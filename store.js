/* SpectraLab — storage & security
 * Profiles list (name, avatar, salt, PIN verifier) lives in localStorage.
 * Each profile's analyses are AES-GCM encrypted with a key derived from its PIN
 * (PBKDF2-SHA256) and stored in IndexedDB. Without the PIN the data can't be read.
 */
const Store = (() => {
  const PKEY = 'spectralab.profiles.v1';
  const DB_NAME = 'spectralab', DB_STORE = 'vaults';
  const ITER = 200000;
  const enc = new TextEncoder(), dec = new TextDecoder();

  const b64 = buf => {
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  // ---------- IndexedDB ----------
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(DB_STORE, mode);
      const req = fn(tx.objectStore(DB_STORE));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
    });
  }
  const vaultGet = id => idb('readonly', s => s.get(id));
  const vaultPut = (id, v) => idb('readwrite', s => s.put(v, id));
  const vaultDel = id => idb('readwrite', s => s.delete(id));

  // ---------- crypto ----------
  async function derive(pin, saltB64) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: ITER }, base, 512);
    const verifier = hex(await crypto.subtle.digest('SHA-256', bits.slice(0, 32)));
    const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { verifier, key };
  }
  async function encrypt(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function decrypt(key, blob) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, key, unb64(blob.ct));
    return JSON.parse(dec.decode(pt));
  }

  // ---------- profiles ----------
  function profiles() { try { return JSON.parse(localStorage.getItem(PKEY)) || []; } catch { return []; } }
  function saveProfiles(list) { localStorage.setItem(PKEY, JSON.stringify(list)); }

  async function createProfile({ name, avatar, color, pin }) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const { verifier, key } = await derive(pin, salt);
    const p = { id: uid(), name, avatar, color, salt, verifier, created: Date.now() };
    const list = profiles(); list.push(p); saveProfiles(list);
    await vaultPut(p.id, await encrypt(key, { projects: [] }));
    return p;
  }
  function updateProfileMeta(id, patch) {
    const list = profiles(); const p = list.find(x => x.id === id);
    if (p) Object.assign(p, patch); saveProfiles(list); return p;
  }

  // brute-force slowdown: after 5 wrong tries, lock for 30 s (doubles each time)
  const LKEY = id => 'spectralab.lock.' + id;
  function lockState(id) { try { return JSON.parse(localStorage.getItem(LKEY(id))) || { fails: 0, until: 0 }; } catch { return { fails: 0, until: 0 }; } }
  async function unlock(id, pin) {
    const p = profiles().find(x => x.id === id);
    if (!p) throw new Error('Profile not found');
    const ls = lockState(id);
    if (ls.until > Date.now()) throw new Error(`Too many attempts. Try again in ${Math.ceil((ls.until - Date.now()) / 1000)} s`);
    const { verifier, key } = await derive(pin, p.salt);
    if (verifier !== p.verifier) {
      ls.fails++;
      if (ls.fails >= 5) ls.until = Date.now() + 30000 * Math.pow(2, Math.floor(ls.fails / 5) - 1);
      localStorage.setItem(LKEY(id), JSON.stringify(ls));
      throw new Error('Wrong PIN');
    }
    localStorage.removeItem(LKEY(id));
    const blob = await vaultGet(id);
    const data = blob ? await decrypt(key, blob) : { projects: [] };
    return { profile: p, key, data };
  }
  async function save(id, key, data) { await vaultPut(id, await encrypt(key, data)); }

  async function changePin(id, oldPin, newPin) {
    const s = await unlock(id, oldPin);
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const { verifier, key } = await derive(newPin, salt);
    await vaultPut(id, await encrypt(key, s.data));
    updateProfileMeta(id, { salt, verifier });
    return key;
  }
  async function deleteProfile(id, pin) {
    await unlock(id, pin);
    saveProfiles(profiles().filter(p => p.id !== id));
    await vaultDel(id);
    localStorage.removeItem(LKEY(id));
  }

  // backup = profile meta + still-encrypted vault (safe to share/move)
  async function exportBackup(id) {
    const p = profiles().find(x => x.id === id);
    return { app: 'SpectraLab', version: 1, exported: new Date().toISOString(), profile: p, vault: await vaultGet(id) };
  }
  async function importBackup(obj, pin) {
    if (!obj || obj.app !== 'SpectraLab' || !obj.profile || !obj.vault) throw new Error('Not a SpectraLab backup file');
    const { verifier, key } = await derive(pin, obj.profile.salt);
    if (verifier !== obj.profile.verifier) throw new Error('Wrong PIN for this backup');
    await decrypt(key, obj.vault); // verify integrity
    const list = profiles().filter(p => p.id !== obj.profile.id);
    list.push(obj.profile); saveProfiles(list);
    await vaultPut(obj.profile.id, obj.vault);
    return obj.profile;
  }

  return { profiles, createProfile, updateProfileMeta, unlock, save, changePin, deleteProfile, exportBackup, importBackup, uid };
})();
