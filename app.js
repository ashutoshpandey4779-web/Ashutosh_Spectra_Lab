/* Ashutosh Spectra Lab — UI controller */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AVATARS = ['🧪', '🔬', '⚛️', '💎', '🧬', '🌋', '🔭', '⚗️', '🧲', '🌈', '🦊', '🐼', '🚀', '🎧', '😎', '🔥'];
  const COLORS = ['#e50914', '#ff7a00', '#f5c518', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#64748b'];
  const AUTO_LOCK_MIN = 20;
  const IN_FRAME = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

  const S = { profile: null, key: null, data: null, mode: 'XRD', cur: null, tab: 'samples', peaks: {}, cache: {}, open: {}, placing: null, dragmode: 'zoom' };

  // ---------------- utilities ----------------
  function toast(msg, bad) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), 2800);
  }
  function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setP = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
  const avatarHtml = (p, cls = '') => `<span class="avatar ${cls}" style="background:${p.color}">${p.avatar}</span>`;
  function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function downloadText(txt, name, type = 'text/plain') { const u = URL.createObjectURL(new Blob([txt], { type })); download(u, name); setTimeout(() => URL.revokeObjectURL(u), 3000); if (IN_FRAME) textFallback(txt, name); }
  const safeName = s => (s || 'graph').replace(/[^\w\- .]+/g, '_').trim() || 'graph';
  const clone = o => JSON.parse(JSON.stringify(o));
  const fmt = v => (Math.abs(v) >= 100 ? (+v).toFixed(0) : (+v).toFixed(2));

  // ---------------- modal ----------------
  function modal(html, wide) {
    $('#modal').className = 'modal' + (wide ? ' wide' : '');
    $('#modal').innerHTML = html; $('#modal-root').classList.remove('hidden');
    const first = $('#modal').querySelector('input:not([type=checkbox]),textarea'); if (first) setTimeout(() => first.focus(), 50);
    return $('#modal');
  }
  function closeModal() { $('#modal-root').classList.add('hidden'); $('#modal').innerHTML = ''; S.pinKeys = null; }
  $('#modal-root').addEventListener('mousedown', e => { if (e.target.id === 'modal-root') closeModal(); });
  function confirmInline(btn) {
    if (btn.dataset.armed) return true;
    const t = btn.innerHTML; btn.dataset.armed = 1; btn.textContent = 'Sure?';
    setTimeout(() => { delete btn.dataset.armed; btn.innerHTML = t; }, 2500);
    return false;
  }

  // ================= PROFILES =================
  let manage = false;
  function renderProfiles() {
    const list = Store.profiles();
    const g = $('#profile-grid');
    g.classList.toggle('manage', manage);
    $('#profiles-heading').textContent = manage ? 'Manage Profiles' : (list.length ? "Who's analyzing?" : 'Create your first profile');
    g.innerHTML = list.map(p => `<button class="profile" data-id="${p.id}">${avatarHtml(p)}<span class="edit-badge">✎</span>
      <span class="pname">${esc(p.name)}</span><span class="lock">🔒 PIN</span></button>`).join('') +
      (list.length < 12 && !manage ? `<button class="profile add" id="add-prof"><span class="avatar">＋</span><span class="pname">Add Profile</span></button>` : '');
    $('#btn-manage').textContent = manage ? 'Done' : 'Manage Profiles';
    $('#btn-manage').classList.toggle('hidden', !list.length);
  }
  $('#profile-grid').addEventListener('click', e => {
    const b = e.target.closest('.profile'); if (!b) return;
    if (b.id === 'add-prof') return profileForm();
    const p = Store.profiles().find(x => x.id === b.dataset.id);
    if (manage) profileForm(p); else pinModal(p);
  });
  $('#btn-manage').onclick = () => { manage = !manage; renderProfiles(); };

  function profileForm(existing) {
    let av = existing ? existing.avatar : AVATARS[Math.floor(Math.random() * AVATARS.length)];
    let col = existing ? existing.color : COLORS[Store.profiles().length % COLORS.length];
    const m = modal(`
      <h2>${existing ? 'Edit profile' : 'Add profile'}</h2>
      <p class="sub">${existing ? 'Enter the current PIN to save changes.' : 'Each profile gets its own private, PIN-locked workspace.'}</p>
      <div class="field"><label>Name</label><input class="inp" id="pf-name" maxlength="20" value="${existing ? esc(existing.name) : ''}" placeholder="e.g. Ashutosh"/></div>
      <div class="field"><label>Avatar</label><div class="av-pick" id="pf-av">${AVATARS.map(a => `<button data-a="${a}" style="background:${col}" class="${a === av ? 'on' : ''}">${a}</button>`).join('')}</div></div>
      <div class="field"><label>Colour</label><div class="col-pick" id="pf-col">${COLORS.map(c => `<button data-c="${c}" style="background:${c}" class="${c === col ? 'on' : ''}"></button>`).join('')}</div></div>
      ${existing ? `<div class="field"><label>Current PIN</label><input class="inp" id="pf-pin" type="password" inputmode="numeric" maxlength="6" placeholder="••••"/></div>`
        : `<div class="two"><div class="field"><label>PIN (4–6 digits)</label><input class="inp" id="pf-pin" type="password" inputmode="numeric" maxlength="6" placeholder="••••"/></div>
           <div class="field"><label>Confirm PIN</label><input class="inp" id="pf-pin2" type="password" inputmode="numeric" maxlength="6" placeholder="••••"/></div></div>`}
      <div class="err" id="pf-err"></div>
      <div class="actions">${existing ? '<button class="btn danger" id="pf-del" style="margin-right:auto">Delete profile</button>' : ''}
        <button class="btn" id="pf-cancel">Cancel</button><button class="btn primary" id="pf-ok">${existing ? 'Save' : 'Create profile'}</button></div>`);
    m.querySelector('#pf-av').onclick = e => { const b = e.target.closest('button'); if (!b) return; av = b.dataset.a; m.querySelectorAll('#pf-av button').forEach(x => x.classList.toggle('on', x === b)); };
    m.querySelector('#pf-col').onclick = e => { const b = e.target.closest('button'); if (!b) return; col = b.dataset.c;
      m.querySelectorAll('#pf-col button').forEach(x => x.classList.toggle('on', x === b)); m.querySelectorAll('#pf-av button').forEach(x => (x.style.background = col)); };
    m.querySelector('#pf-cancel').onclick = closeModal;
    const err = t => (m.querySelector('#pf-err').textContent = t);
    m.querySelector('#pf-ok').onclick = async () => {
      const name = m.querySelector('#pf-name').value.trim(), pin = m.querySelector('#pf-pin').value;
      if (!name) return err('Please enter a name');
      if (!/^\d{4,6}$/.test(pin)) return err('PIN must be 4–6 digits');
      const btn = m.querySelector('#pf-ok'); btn.disabled = true; btn.textContent = 'Working…';
      try {
        if (existing) { await Store.unlock(existing.id, pin); Store.updateProfileMeta(existing.id, { name, avatar: av, color: col }); toast('Profile updated'); }
        else {
          if (pin !== m.querySelector('#pf-pin2').value) throw new Error('PINs do not match');
          if (Store.profiles().some(p => p.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is already taken');
          const p = await Store.createProfile({ name, avatar: av, color: col, pin });
          Store.updateProfileMeta(p.id, { pinLength: pin.length });
          toast(`Welcome, ${name}!`);
        }
        closeModal(); renderProfiles();
      } catch (e) { err(e.message); btn.disabled = false; btn.textContent = existing ? 'Save' : 'Create profile'; }
    };
    if (existing) m.querySelector('#pf-del').onclick = async () => {
      const pin = m.querySelector('#pf-pin').value;
      if (!/^\d{4,6}$/.test(pin)) return err('Enter the PIN to delete this profile');
      if (!confirmInline(m.querySelector('#pf-del'))) return;
      try { await Store.deleteProfile(existing.id, pin); closeModal(); toast('Profile deleted'); renderProfiles(); } catch (e) { err(e.message); }
    };
  }

  function pinModal(p) {
    const len = p.pinLength || 4; let pin = '';
    const m = modal(`<div class="pin-head">${avatarHtml(p)}<h2>${esc(p.name)}</h2><p class="sub" style="margin:0">Enter your PIN</p></div>
      <div class="pin-dots" id="dots">${'<i></i>'.repeat(len)}</div><div class="err" id="pin-err" style="text-align:center"></div>
      <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-d="${d}">${d}</button>`).join('')}
      <button data-d="x" title="Cancel">✕</button><button data-d="0">0</button><button data-d="b" title="Delete">⌫</button></div>`);
    const dots = () => m.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('f', i < pin.length));
    let busy = false;
    const press = async d => {
      if (busy) return;
      if (d === 'x') return closeModal();
      if (d === 'b') pin = pin.slice(0, -1); else if (pin.length < len) pin += d;
      dots();
      if (pin.length === len) {
        busy = true; m.querySelector('#pin-err').textContent = 'Unlocking…';
        try { const s = await Store.unlock(p.id, pin); closeModal(); enter(s); }
        catch (e) { m.querySelector('#pin-err').textContent = e.message; const D = m.querySelector('#dots'); D.classList.remove('shake'); void D.offsetWidth; D.classList.add('shake'); pin = ''; dots(); }
        busy = false;
      }
    };
    m.querySelector('.pinpad').onclick = e => { const b = e.target.closest('button'); if (b) press(b.dataset.d); };
    S.pinKeys = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('b'); else if (e.key === 'Escape') press('x'); };
  }

  // ================= SESSION =================
  function enter(s) {
    S.profile = s.profile; S.key = s.key; S.data = s.data;
    S.data.projects ||= []; S.data.templates ||= []; S.data.prefs ||= {};
    S.cache = {};
    S.data.projects.forEach(prepProject);
    S.cur = null;
    $('#mode-name').textContent = S.profile.name;
    $('#mode-user').innerHTML = `${avatarHtml(S.profile, 'sm')}<span>${esc(S.profile.name)}</span><span style="color:#888;font-size:12px">· switch</span>`;
    show('screen-mode'); bumpActivity();
  }
  function prepProject(p) {
    p.settings = PlotBuilder.upgrade(p.settings || {}, p.mode);
    p.marks ||= []; p.drawn ||= []; p.peakLabels ||= {}; p.peakHidden ||= {}; p.peakPos ||= {};
    p.samples.forEach(s => {
      if (!s.cols) { s.cols = [s.x, s.y]; s.headers = ['X', 'Y']; s.xc = 0; s.yc = 1; } // migrate v1 data
      s.ec ??= -1; S.cache[s.id] = { cols: s.cols };
      remap(s, true);
    });
  }
  function lock(msg) {
    flushSave(); S.profile = S.key = S.data = S.cur = null; S.cache = {}; H.pid = null;
    try { Plotly.purge('plot'); } catch (e) {}
    manage = false; renderProfiles(); show('screen-profiles'); closeModal();
    if (msg) toast(msg);
  }
  $('#mode-user').onclick = () => lock();
  $$('.mode-card').forEach(c => (c.onclick = () => openWorkspace(c.dataset.mode)));

  let actT;
  function bumpActivity() { clearTimeout(actT); if (S.key) actT = setTimeout(() => lock('Locked after inactivity'), AUTO_LOCK_MIN * 60000); }
  ['mousemove', 'keydown', 'click'].forEach(ev => document.addEventListener(ev, () => S.key && bumpActivity(), { passive: true }));

  let saveT, saving = Promise.resolve();
  function save() { if (!S.key) return; clearTimeout(saveT); saveT = setTimeout(flushSave, 500); }
  function flushSave() {
    clearTimeout(saveT);
    if (!S.key || !S.profile) return;
    const id = S.profile.id, key = S.key;
    const data = { ...S.data, projects: S.data.projects.filter(p => p.samples.length).map(p => ({ ...p, samples: p.samples.map(({ x, y, e, ...r }) => r) })) };
    saving = saving.then(() => Store.save(id, key, data)).catch(e => toast('Could not save: ' + e.message, true));
  }

  // ================= UNDO / REDO =================
  const H = { pid: null, stack: [], i: -1, t: null };
  const snap = p => JSON.stringify({ ...p, samples: p.samples.map(({ cols, x, y, e, ...r }) => r) });
  function histReset(p) { H.pid = p.id; H.stack = [snap(p)]; H.i = 0; updUndo(); }
  function histPush() {
    clearTimeout(H.t);
    H.t = setTimeout(() => {
      const p = project(); if (!p) return; if (H.pid !== p.id) return histReset(p);
      const s = snap(p); if (s === H.stack[H.i]) return;
      H.stack = H.stack.slice(0, H.i + 1); H.stack.push(s); if (H.stack.length > 80) H.stack.shift(); H.i = H.stack.length - 1; updUndo();
    }, 350);
  }
  function histGo(d) {
    clearTimeout(H.t);
    const j = H.i + d; if (j < 0 || j >= H.stack.length) return;
    H.i = j; const obj = JSON.parse(H.stack[j]);
    obj.samples.forEach(s => { s.cols = (S.cache[s.id] || {}).cols; remap(s, true); });
    const k = S.data.projects.findIndex(p => p.id === obj.id); if (k < 0) return;
    S.data.projects[k] = obj; save(); updUndo(); renderWorkspace(true);
    toast(d < 0 ? 'Undone' : 'Redone');
  }
  function updUndo() { $('#btn-undo').disabled = H.i <= 0; $('#btn-redo').disabled = H.i >= H.stack.length - 1; }
  $('#btn-undo').onclick = () => histGo(-1); $('#btn-redo').onclick = () => histGo(1);
  function commit() { const p = project(); if (p) p.updated = Date.now(); save(); histPush(); }

  document.addEventListener('keydown', e => {
    if (S.pinKeys) return S.pinKeys(e);
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (e.key === 'Escape' && S.placing) { S.placing = null; $('#plot').classList.remove('placing'); renderPanel(); return; }
    if (!S.key || !$('#screen-work').classList.contains('active') || typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); histGo(e.shiftKey ? 1 : -1); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); histGo(1); }
  });

  // ================= WORKSPACE =================
  const project = () => S.data && S.data.projects.find(p => p.id === S.cur);
  function newProject(mode = S.mode) {
    let p = S.data.projects.find(x => x.mode === mode && !x.samples.length);
    if (!p) {
      p = { id: Store.uid(), mode, title: `Untitled ${mode} analysis`, created: Date.now(), updated: Date.now(),
        samples: [], settings: PlotBuilder.defaults(mode), palette: 'Origin classic', peakLabels: {}, peakHidden: {}, peakPos: {}, marks: [], drawn: [] };
      S.data.projects.unshift(p);
    }
    S.cur = p.id; return p;
  }
  function openWorkspace(mode) {
    S.mode = mode;
    const recent = S.data.projects.filter(p => p.mode === mode && p.samples.length).sort((a, b) => b.updated - a.updated)[0];
    if (recent) S.cur = recent.id; else newProject(mode);
    show('screen-work'); renderWorkspace();
  }
  function setMode(mode) {
    $('#screen-work').classList.toggle('ftir', mode === 'FTIR');
    $$('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('#mode-badge').textContent = mode; $$('.dz-mode').forEach(e => (e.textContent = mode));
  }
  function renderWorkspace(keepHist) {
    const p = project(); if (!p) return;
    S.mode = p.mode; setMode(p.mode);
    $('#sb-avatar').outerHTML = `<span class="avatar sm" id="sb-avatar" style="background:${S.profile.color}">${S.profile.avatar}</span>`;
    $('#sb-name').textContent = S.profile.name;
    $('#proj-title').value = p.title;
    const has = p.samples.length > 0;
    $('#dropzone').classList.toggle('hidden', has);
    $('#plot-area').classList.toggle('hidden', !has);
    $('#panel').classList.toggle('hidden', !has);
    $$('.top-actions .btn.need').forEach(b => { b.disabled = !has; });
    if (!keepHist && H.pid !== p.id) histReset(p);
    renderRecents();
    if (has) { renderPanel(); redraw(); }
  }

  function renderRecents() {
    const q = $('#search').value.trim().toLowerCase();
    const list = S.data.projects.filter(p => p.mode === S.mode && (p.samples.length || p.id === S.cur) && (!q || p.title.toLowerCase().includes(q) || p.samples.some(s => s.name.toLowerCase().includes(q))))
      .sort((a, b) => b.updated - a.updated);
    const day = 864e5, now = Date.now();
    const grp = p => (now - p.updated < day ? 'Today' : now - p.updated < 7 * day ? 'Previous 7 days' : now - p.updated < 30 * day ? 'Previous 30 days' : 'Older');
    let last = '', html = '';
    list.forEach(p => {
      const g = grp(p); if (g !== last) { html += `<div class="rec-group">${g}</div>`; last = g; }
      html += `<div class="rec ${p.id === S.cur ? 'on' : ''}" data-id="${p.id}" role="button" tabindex="0"><span class="dot"></span><span class="rt">${esc(p.title)}</span><button class="rm" data-id="${p.id}" title="Options">⋯</button></div>`;
    });
    $('#recents').innerHTML = html || `<div class="rec-empty">No ${S.mode} analyses yet. Drop some files to start!</div>`;
  }
  $('#recents').addEventListener('click', e => {
    const rm = e.target.closest('.rm');
    if (rm) { e.stopPropagation(); return recMenu(rm); }
    const r = e.target.closest('.rec'); if (!r) return;
    S.cur = r.dataset.id; renderWorkspace();
  });
  function recMenu(btn) {
    closeMenus();
    const id = btn.dataset.id, r = btn.getBoundingClientRect();
    const m = document.createElement('div'); m.className = 'menu floating-menu';
    m.style.cssText = `position:fixed;left:${r.right - 10}px;top:${r.top}px`;
    m.innerHTML = `<button data-a="rename">✎ Rename</button><button data-a="dup">⧉ Duplicate</button><button data-a="del" class="danger">🗑 Delete</button>`;
    document.body.appendChild(m);
    m.onclick = e => {
      const b = e.target.closest('button'); const a = b?.dataset.a; if (!a) return;
      const p = S.data.projects.find(x => x.id === id);
      if (a === 'rename') { S.cur = id; renderWorkspace(); $('#proj-title').focus(); $('#proj-title').select(); }
      if (a === 'dup') {
        const c = clone({ ...p, samples: p.samples.map(({ x, y, e, ...r }) => r) });
        c.id = Store.uid(); c.title = p.title + ' (copy)'; c.updated = Date.now();
        c.samples.forEach(s => { s.id = Store.uid(); S.cache[s.id] = { cols: s.cols }; remap(s, true); });
        S.data.projects.unshift(c); S.cur = c.id; save(); renderWorkspace();
      }
      if (a === 'del') {
        if (!confirmInline(b)) return;
        S.data.projects = S.data.projects.filter(x => x.id !== id);
        if (S.cur === id) { const nx = S.data.projects.filter(x => x.mode === S.mode && x.samples.length)[0]; if (nx) S.cur = nx.id; else newProject(); }
        save(); renderWorkspace(); toast('Analysis deleted');
      }
      closeMenus();
    };
  }
  function closeMenus() { $$('.floating-menu').forEach(m => m.remove()); $('#user-menu').classList.add('hidden'); }
  document.addEventListener('mousedown', e => { if (!e.target.closest('.menu') && !e.target.closest('.rm') && !e.target.closest('#user-menu-btn')) closeMenus(); });

  $('#search').oninput = renderRecents;
  $('#btn-new').onclick = () => { S.cur = null; newProject(S.mode); renderWorkspace(); };
  $('#mode-seg').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.mode !== S.mode) openWorkspace(b.dataset.mode); };
  $('#btn-collapse').onclick = () => { $('#sidebar').classList.add('collapsed'); $('#btn-expand').classList.remove('hidden'); setTimeout(resizePlot, 280); };
  $('#btn-expand').onclick = () => { $('#sidebar').classList.remove('collapsed'); $('#btn-expand').classList.add('hidden'); setTimeout(resizePlot, 280); };
  $('#proj-title').oninput = e => { const p = project(); if (!p) return; p.title = e.target.value || 'Untitled'; commit(); renderRecents(); };
  $('#user-menu-btn').onclick = () => $('#user-menu').classList.toggle('hidden');
  $('#user-menu').onclick = e => {
    const a = e.target.closest('button')?.dataset.act; if (!a) return; closeMenus();
    if (a === 'switch' || a === 'lock') lock();
    if (a === 'mode') { flushSave(); show('screen-mode'); }
    if (a === 'pin') changePinModal();
    if (a === 'export') exportBackup();
    if (a === 'import') $('#backup-input').click();
    if (a === 'help') helpModal();
  };

  // ================= SAMPLES: column mapping & formulas =================
  const MATH = ['abs', 'sqrt', 'cbrt', 'exp', 'log', 'log10', 'log2', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'pow', 'min', 'max', 'round', 'floor', 'ceil', 'sign', 'PI', 'E'];
  const fcache = {};
  function compile(expr) {
    if (!expr || !expr.trim()) return null;
    if (fcache[expr]) return fcache[expr];
    const body = expr.replace(/\^/g, '**').replace(/\bln\(/g, 'log(');
    // eslint-disable-next-line no-new-func
    const f = new Function('x', 'y', 'c', 'i', `const {${MATH.join(',')}} = Math; return (${body});`);
    f(1, 1, [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 0); // syntax/reference check
    return (fcache[expr] = f);
  }
  /** rebuild s.x / s.y / s.e from the stored columns + mapping + formulas */
  function remap(s, quiet) {
    const cols = s.cols || []; const n = cols[0] ? cols[0].length : 0;
    try {
      const X = s.xc < 0 || !cols[s.xc] ? cols[0].map((_, i) => i + 1) : cols[s.xc];
      const Y = cols[s.yc] || cols[cols.length - 1];
      const E = s.ec >= 0 && cols[s.ec] ? cols[s.ec] : null;
      const fx = compile(s.xf), fy = compile(s.yf);
      const xs = [], ys = [], es = [];
      for (let i = 0; i < n; i++) {
        let x = X[i], y = Y[i];
        if (fx || fy) { const c = [undefined, ...cols.map(col => col[i])]; const x0 = x, y0 = y; if (fx) x = fx(x0, y0, c, i); if (fy) y = fy(x0, y0, c, i); }
        if (Number.isFinite(x) && Number.isFinite(y)) { xs.push(x); ys.push(y); es.push(E ? E[i] : 0); }
      }
      const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
      s.x = idx.map(i => xs[i]); s.y = idx.map(i => ys[i]); s.e = E ? idx.map(i => es[i]) : null;
      if (s.x.length < 2) throw new Error('fewer than 2 valid points');
      s._err = null; return true;
    } catch (e) {
      s._err = e.message; if (!s.x) { s.x = [0, 1]; s.y = [0, 0]; }
      if (!quiet) toast(`${s.name}: ${e.message}`, true); return false;
    }
  }

  $('#btn-browse').onclick = $('#btn-add-files').onclick = () => $('#file-input').click();
  $('#file-input').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
  async function addFiles(files) {
    if (!files.length) return;
    const tables = [], errs = [];
    for (const f of files) { try { tables.push(...await Parsers.parseFile(f)); } catch (e) { errs.push(`${f.name}: ${e.message}`); } }
    if (errs.length) toast('Could not read: ' + errs.join(' · '), true);
    if (tables.length) mappingModal(tables);
  }

  function mappingModal(tables) {
    const simple = tables.every(t => t.cols.length === 2);
    if (simple && S.data.prefs.skipSimple) return importTables(tables, tables.map(() => ({ xc: 0, ys: [1], ec: -1 })));
    const same = tables.every(t => t.cols.length === tables[0].cols.length);
    const card = (t, k) => {
      const nc = t.cols.length, xDef = nc === 1 ? -1 : 0;
      const prev = Array.from({ length: Math.min(6, t.cols[0].length) }, (_, r) => `<tr>${t.cols.map(c => `<td>${esc(+c[r].toPrecision(6))}</td>`).join('')}</tr>`).join('');
      return `<div class="map-card" data-k="${k}" ${k && same ? 'data-follow="1"' : ''}>
        <div class="map-head"><b>${esc(t.name)}</b><span class="hint">${t.cols[0].length} rows · ${nc} column${nc > 1 ? 's' : ''}</span></div>
        <div class="map-prev"><table class="pk"><tr>${t.headers.map((h, c) => `<th>${esc(h)}</th>`).join('')}</tr>${prev}</table></div>
        <div class="row"><label>X axis column</label><div class="f"><select class="sel m-x">${['<option value="-1">Row number (1, 2, 3…)</option>', ...t.headers.map((h, c) => `<option value="${c}" ${c === xDef ? 'selected' : ''}>${esc(h)}</option>`)].join('')}</select></div></div>
        <div class="row" style="align-items:flex-start"><label>Y axis column(s)</label><div class="f m-ys">${t.headers.map((h, c) => `<label class="ck"><input type="checkbox" value="${c}" ${c !== xDef ? 'checked' : ''}/> ${esc(h)}</label>`).join('')}</div></div>
        <div class="row"><label>Error bars</label><div class="f"><select class="sel m-e"><option value="-1">None</option>${t.headers.map((h, c) => `<option value="${c}">${esc(h)}</option>`).join('')}</select></div></div>
      </div>`;
    };
    const m = modal(`<h2>Choose your axes</h2><p class="sub">Pick which column goes on the X axis and which column(s) go on the Y axis. Each Y column becomes one sample (one curve).</p>
      ${tables.length > 1 && same ? `<label class="ck" style="margin-bottom:12px"><input type="checkbox" id="m-same" checked/> Use the first file's choice for all ${tables.length} files</label>` : ''}
      <div class="map-list">${tables.map(card).join('')}</div>
      ${simple ? `<label class="ck" style="margin-top:10px"><input type="checkbox" id="m-skip"/> Don't ask again for simple 2-column files (you can still change columns later in Samples ⚙)</label>` : ''}
      <div class="actions"><button class="btn" id="m-c">Cancel</button><button class="btn primary" id="m-ok">Import ${tables.length > 1 ? tables.length + ' files' : ''}</button></div>`, true);
    const sync = () => { const on = m.querySelector('#m-same')?.checked; m.querySelectorAll('[data-follow]').forEach(c => c.classList.toggle('dim', !!on)); };
    m.querySelector('#m-same')?.addEventListener('change', sync); sync();
    m.addEventListener('change', e => { // keep X unticked in Y list
      if (e.target.classList.contains('m-x')) { const c = e.target.closest('.map-card'); c.querySelectorAll('.m-ys input').forEach(i => { if (i.value === e.target.value) i.checked = false; }); }
    });
    m.querySelector('#m-c').onclick = closeModal;
    m.querySelector('#m-ok').onclick = () => {
      const cards = [...m.querySelectorAll('.map-card')];
      const read = c => ({ xc: +c.querySelector('.m-x').value, ys: [...c.querySelectorAll('.m-ys input:checked')].map(i => +i.value), ec: +c.querySelector('.m-e').value });
      const first = read(cards[0]); const useSame = m.querySelector('#m-same')?.checked;
      const maps = cards.map((c, k) => (useSame && k ? first : read(c)));
      if (maps.some(mp => !mp.ys.length)) return toast('Tick at least one Y column for every file', true);
      if (m.querySelector('#m-skip')?.checked) { S.data.prefs.skipSimple = true; }
      closeModal(); importTables(tables, maps);
    };
  }

  function importTables(tables, maps) {
    const p = project() || newProject(); const before = p.samples.length;
    const pal = PlotBuilder.PALETTES[p.palette] || PlotBuilder.PALETTES['Origin classic'];
    let added = 0;
    tables.forEach((t, k) => {
      const mp = maps[k];
      mp.ys.forEach(yc => {
        const s = { id: Store.uid(), name: mp.ys.length === 1 ? t.name : (t.named ? t.headers[yc] : `${t.name} · ${t.headers[yc]}`),
          source: t.source, headers: t.headers, cols: t.cols, xc: mp.xc, yc, ec: mp.ec, xf: '', yf: '',
          color: pal[p.samples.length % pal.length], visible: true };
        S.cache[s.id] = { cols: s.cols };
        if (remap(s)) { p.samples.push(s); added++; }
      });
      if (!before && k === 0 && t.yLabel) p.settings.axes.yLabel = t.yLabel;
    });
    if (!added) return;
    if (!before) {
      if (p.title.startsWith('Untitled')) p.title = tables[0].name + (tables.length > 1 ? ` + ${tables.length - 1} more` : '');
      if (p.mode === 'FTIR' && Proc.max(p.samples[0].y) < 5 && !tables[0].yLabel) { p.settings.axes.yLabel = 'Absorbance (a.u.)'; p.settings.peaks.dips = false; }
    }
    if (p.samples.length > 1 && before < 2 && !p.layoutSet) p.settings.process.layout = 'panels';
    commit(); renderWorkspace(true);
    toast(`Added ${added} sample${added > 1 ? 's' : ''}`);
  }

  // drag & drop
  let dragN = 0;
  const inWork = () => S.key && $('#screen-work').classList.contains('active');
  window.addEventListener('dragenter', e => { if (!inWork()) return; e.preventDefault(); dragN++; $('#drag-overlay').classList.remove('hidden'); });
  window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drag-overlay').classList.add('hidden'); } });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drag-overlay').classList.add('hidden'); if (inWork()) addFiles([...e.dataTransfer.files]); });

  $('#btn-paste').onclick = () => {
    const m = modal(`<h2>Paste data</h2><p class="sub">Paste columns copied from Excel, Origin or a text file. You'll choose the X and Y columns next.</p>
      <div class="field"><label>Name</label><input class="inp" id="ps-name" value="Pasted sample"/></div>
      <div class="field"><textarea class="inp" id="ps-txt" placeholder="2Theta\tIntensity\n10.00\t120\n10.02\t118\n…"></textarea></div>
      <div class="err" id="ps-err"></div><div class="actions"><button class="btn" id="ps-c">Cancel</button><button class="btn primary" id="ps-ok">Next</button></div>`, true);
    m.querySelector('#ps-c').onclick = closeModal;
    m.querySelector('#ps-ok').onclick = () => {
      try {
        const name = m.querySelector('#ps-name').value.trim() || 'Pasted sample';
        const ts = Parsers.parseText(m.querySelector('#ps-txt').value, name); ts.forEach(t => (t.name = name));
        closeModal(); mappingModal(ts);
      } catch (e) { m.querySelector('#ps-err').textContent = e.message; }
    };
  };

  $('#btn-demo').onclick = () => {
    const p = project() || newProject();
    const ds = p.mode === 'XRD' ? demoXRD() : demoFTIR();
    importTables(ds.map(d => ({ name: d.name, headers: p.mode === 'XRD' ? ['2θ (°)', 'Intensity'] : ['Wavenumber', '%T'], cols: [d.x, d.y], source: 'demo', named: true })), ds.map(() => ({ xc: 0, ys: [1], ec: -1 })));
  };
  function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function demoXRD() {
    const peaks = [[31.77, 57, .22], [34.42, 44, .2], [36.25, 100, .22], [47.54, 23, .26], [56.6, 32, .28], [62.86, 29, .3], [67.96, 23, .32], [69.1, 11, .3]];
    return ['ZnO pure', 'ZnO 2% Cu', 'ZnO 5% Cu'].map((name, k) => {
      const r = rnd(7 + k), x = [], y = [];
      for (let t = 20; t <= 80.0001; t += 0.02) {
        let v = 60 + 30 * Math.exp(-(t - 20) / 15) + (r() - .5) * 14;
        peaks.forEach(([c, h, w]) => { const W = w * (1 + k * .25), d = (t - c - k * .03) / W; v += h * 18 * (1 - k * .15) / (1 + d * d); });
        if (k === 2) { const d = (t - 35.6) / .3; v += 120 / (1 + d * d); }
        x.push(+t.toFixed(2)); y.push(Math.round(v));
      }
      return { name, x, y };
    });
  }
  function demoFTIR() {
    const bands = [[3420, 9, 180], [2920, 2, 25], [1730, 6, 15], [1632, 5, 35], [1384, 3, 15], [1130, 8, 60], [870, 4, 20], [580, 18, 70]];
    return ['UBiochar', 'Biochar'].map((name, k) => {
      const r = rnd(11 + k), x = [], y = [];
      for (let w = 400; w <= 4000; w += 2) {
        let v = 99 - k * 1.5 - 6 * Math.exp(-(((w - 1200) / 500) ** 2)) + (r() - .5) * .35;
        bands.forEach(([c, d, wd], j) => { const dd = (w - c) / wd; v -= d * (k && j % 2 ? .7 : 1) * Math.exp(-dd * dd); });
        x.push(w); y.push(+v.toFixed(3));
      }
      return { name, x, y };
    });
  }

  // ================= PLOT =================
  let drawT;
  function redraw() { clearTimeout(drawT); drawT = setTimeout(draw, 30); }
  function draw() {
    const p = project(); if (!p || !p.samples.length) return;
    S.peaks = {};
    const fig = PlotBuilder.build(p, { peaks: S.peaks, dragmode: S.dragmode });
    const gd = $('#plot');
    Plotly.react(gd, fig.data, fig.layout, {
      responsive: true, displaylogo: false, scrollZoom: false, doubleClick: 'reset',
      modeBarButtonsToRemove: ['toImage', 'lasso2d', 'select2d'],
      modeBarButtonsToAdd: ['drawline', 'drawopenpath', 'drawrect', 'drawcircle', 'eraseshape'],
      edits: { shapePosition: true, annotationPosition: true, annotationTail: true },
    });
    if (!gd._asl) { gd._asl = 1; gd.on('plotly_relayout', onRelayout); gd.addEventListener('click', onPlotClick, true); }
    if (S.tab === 'peaks') renderPeakTable();
  }
  function resizePlot() { try { Plotly.Plots.resize('plot'); } catch (e) {} }
  window.addEventListener('resize', () => setTimeout(resizePlot, 50));

  function onRelayout(ev) {
    const p = project(); if (!p) return;
    const keys = Object.keys(ev); let changed = false;
    if ('dragmode' in ev) { S.dragmode = ev.dragmode; if (S.tab === 'mark') renderPanel(); }
    if (keys.some(k => k === 'shapes' || k.startsWith('shapes['))) {
      const shapes = $('#plot').layout.shapes || [];
      const seen = new Set(); const drawn = [];
      shapes.forEach(sh => {
        if (sh.name && sh.name.startsWith('mark|')) {
          const m = p.marks.find(x => x.id === sh.name.slice(5)); if (!m) return; seen.add(m.id);
          if (m.type === 'vline') m.x = (+sh.x0 + +sh.x1) / 2;
          if (m.type === 'region') { m.x = Math.min(+sh.x0, +sh.x1); m.x2 = Math.max(+sh.x0, +sh.x1); }
          if (m.type === 'hline') m.y = (+sh.y0 + +sh.y1) / 2;
        } else {
          const { name, ...rest } = sh; drawn.push(clone(rest));
        }
      });
      if ('shapes' in ev) p.marks = p.marks.filter(m => !['vline', 'hline', 'region'].includes(m.type) || seen.has(m.id));
      p.drawn = drawn; changed = true;
    }
    keys.filter(k => k.startsWith('annotations[')).forEach(k => {
      const i = +k.match(/\[(\d+)\]/)[1], a = ($('#plot').layout.annotations || [])[i]; if (!a || !a.name) return;
      if (a.name.startsWith('mark|')) {
        const m = p.marks.find(x => x.id === a.name.slice(5)); if (!m) return;
        m.x = a.x; m.y = a.y; if (/\.a[xy]$/.test(k)) { m.ax = a.ax; m.ay = a.ay; } changed = true;
      } else if (a.name.startsWith('peak|')) {
        const [, sid, key] = a.name.split('|');
        (p.peakPos[sid] ||= {})[key] = { x: a.x, y: a.y, ...(a.showarrow ? { ax: a.ax, ay: a.ay } : {}) }; changed = true;
      }
    });
    if (changed) { commit(); redraw(); if (S.tab === 'mark') renderPanel(); }
  }

  // click-to-place for marks
  function plotCoords(e) {
    const gd = $('#plot'), fl = gd._fullLayout; if (!fl) return null;
    const r = gd.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const yKeys = Object.keys(fl).filter(k => /^yaxis\d*$/.test(k) && !fl[k].overlaying);
    for (const yk of yKeys) {
      const ya = fl[yk]; if (py < ya._offset || py > ya._offset + ya._length) continue;
      const xk = 'xaxis' + (ya.anchor || 'x').slice(1), xa = fl[xk] || fl.xaxis;
      if (px < xa._offset || px > xa._offset + xa._length) return null;
      let y = ya.p2l(py - ya._offset); if (ya.type === 'log') y = Math.pow(10, y);
      const pi = yk === 'yaxis' ? 0 : +yk.slice(5) - 1;
      return { x: xa.p2l(px - xa._offset), y, panel: pi };
    }
    return null;
  }
  function onPlotClick(e) {
    if (!S.placing) return;
    const c = plotCoords(e); if (!c) return;
    e.stopPropagation(); e.preventDefault();
    const p = project(), ms = p.settings.markStyle, panels = p.settings.process.layout === 'panels' && p.samples.filter(s => s.visible).length > 1;
    const xs = p.samples.flatMap(s => [s.x[0], s.x[s.x.length - 1]]), span = Math.max(...xs) - Math.min(...xs);
    const m = { id: Store.uid(), type: S.placing, color: ms.color, width: ms.width, dash: ms.dash, fontSize: ms.fontSize,
      x: +c.x.toPrecision(6), y: +c.y.toPrecision(6), panel: panels ? c.panel : 0, labelPos: 'bottom' };
    if (m.type === 'vline') { m.panel = panels ? 'all' : 0; m.label = ''; }
    if (m.type === 'region') { m.x2 = +(c.x + span * 0.03).toPrecision(6); m.label = ''; m.opacity = 0.18; m.labelPos = 'top'; }
    if (m.type === 'text') m.label = 'Text';
    if (m.type === 'arrow') { m.label = ''; m.ax = -50; m.ay = -50; }
    if (m.type === 'hline') m.label = '';
    p.marks.push(m); S.placing = null; $('#plot').classList.remove('placing');
    S.tab = 'mark'; S.open['m' + m.id] = true; commit(); renderPanel(); redraw();
    toast('Added — edit its label and style in the Mark tab, or drag it on the graph');
  }

  // ================= PANEL =================
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.tab = b.dataset.tab; renderPanel(); };
  const V = path => getP(project().settings, path);
  const lbl = (t, inner) => `<div class="row"><label>${t}</label><div class="f">${inner}</div></div>`;
  const txt = (t, p, ph = '') => lbl(t, `<input class="inp" data-p="${p}" value="${esc(V(p) ?? '')}" placeholder="${ph}"/>`);
  const num = (t, p, step = 1, ph = 'auto') => lbl(t, `<input class="inp num" type="number" step="${step}" data-p="${p}" data-t="num" value="${V(p) ?? ''}" placeholder="${ph}"/>`);
  const sel = (t, p, opts) => lbl(t, `<select class="sel" data-p="${p}" ${typeof V(p) === 'number' ? 'data-t="num"' : ''}>${opts.map(([v, n]) => `<option value="${v}" ${String(V(p)) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
  const chk = (t, p) => `<div class="row"><label style="flex:1">${t}</label><label class="sw"><input type="checkbox" data-p="${p}" data-t="bool" ${V(p) ? 'checked' : ''}/><span></span></label></div>`;
  const col = (t, p) => `<div class="row"><label style="flex:1">${t}</label><input type="color" data-p="${p}" value="${V(p)}"/></div>`;
  const rng = (t, p, a, b, s) => lbl(`${t} <b class="rv">${V(p)}</b>`, `<input type="range" min="${a}" max="${b}" step="${s}" data-p="${p}" data-t="num" value="${V(p)}"/>`);
  const grp = (t, inner) => `<div class="grp"><h4>${t}</h4>${inner}</div>`;
  const DASH = [['solid', 'Solid ───'], ['dash', 'Dash – – –'], ['dot', 'Dot ·····'], ['dashdot', 'Dash-dot –·–'], ['longdash', 'Long dash']];
  const opt = (list, cur) => list.map(([v, n]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${n}</option>`).join('');

  function renderPanel() {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
    const p = project(); if (!p) return; const x = p.mode === 'XRD';
    const nVis = p.samples.filter(s => s.visible).length, panels = V('process.layout') === 'panels' && nVis > 1;
    let h = '';
    if (S.tab === 'samples') {
      h = grp(`Samples (${p.samples.length})`, p.samples.map((s, i) => sampleCard(s, i, p)).join('')) +
        `<div class="row"><button class="btn" id="add-more" style="flex:1">＋ Add more files</button><button class="btn" id="paste-more">Paste</button></div>
         <p class="hint">⚙ opens each sample's settings: which columns are X / Y, formulas, plot type, symbols, Y offset… In Stacked panels the first sample is the top panel.</p>`;
    }
    if (S.tab === 'style') {
      const tpl = S.data.templates.filter(t => t.mode === p.mode);
      h = grp('Graph templates', `<div class="row"><select class="sel" id="tpl-sel" style="flex:1">${tpl.length ? tpl.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('') : '<option value="">No templates yet</option>'}</select>
          <button class="btn sm" id="tpl-apply" ${tpl.length ? '' : 'disabled'}>Apply</button><button class="mini" id="tpl-del" title="Delete template" ${tpl.length ? '' : 'disabled'}>🗑</button></div>
          <div class="row"><input class="inp" id="tpl-name" placeholder="Template name" style="flex:1"/><button class="btn sm" id="tpl-save">Save current</button></div>
          <p class="hint">Save this graph's look (fonts, axes, layout, peaks…) and apply it to other analyses in one click.</p>`) +
        grp('Colour palette', `<div class="palettes">${Object.entries(PlotBuilder.PALETTES).map(([n, c]) => `<button class="pal" data-pal="${n}">${n}<div class="sw-row">${c.slice(0, 6).map(k => `<i style="background:${k}"></i>`).join('')}</div></button>`).join('')}</div>`) +
        grp('Lines (all samples)', rng('Line width', 'style.lineWidth', 0.5, 5, 0.1) + sel('Line style', 'style.dash', DASH) +
          chk('Show data points', 'style.markers') + (V('style.markers') ? rng('Point size', 'style.markerSize', 2, 14, 1) : '')) +
        grp('Title & text', txt('Graph title', 'style.title', 'optional') +
          sel('Font', 'style.font', PlotBuilder.FONTS.map(f => [f, f])) + rng('Tick label size', 'style.fontSize', 8, 32, 1) + rng('Axis title size', 'style.axisTitleSize', 8, 40, 1) + rng('Title size', 'style.titleSize', 10, 44, 1) +
          col('Text & axis colour', 'style.textColor')) +
        grp('Frame', chk('Box frame (Origin style)', 'style.frame') + sel('Tick marks', 'style.ticks', [['inside', 'Inside'], ['outside', 'Outside'], ['', 'None']]) +
          rng('Axis line width', 'style.axisWidth', 0.5, 4, 0.5) + chk('Grid lines', 'style.grid') + (V('style.grid') ? col('Grid colour', 'style.gridColor') : '') +
          col('Plot background', 'style.bg') + col('Page background', 'style.paper') + chk('Crosshair (read values)', 'style.spikes')) +
        grp('Legend', chk('Show legend', 'style.legend') + sel('Position', 'style.legendPos', [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right'], ['top', 'Above plot'], ['out', 'Outside right']]) +
          chk('Legend box', 'style.legendBox') + chk('Label curves directly', 'style.directLabels'));
    }
    if (S.tab === 'axes') {
      const xPre = x ? ['2θ (degree)', '2θ (°)', '2Theta (deg)'] : ['Wavenumber (cm⁻¹)', 'Wavelength (cm-1)', 'Wavenumber (cm<sup>-1</sup>)'];
      const yPre = x ? ['Intensity (a.u.)', 'Intensity (counts)', 'Normalized intensity'] : ['%Transmittance', 'Transmittance (%)', 'Absorbance (a.u.)'];
      const right = p.samples.some(s => s.side === 'right');
      h = grp('Axis titles', txt('X-axis title', 'axes.xLabel') + `<div class="row" style="flex-wrap:wrap">${xPre.map(v => `<button class="btn sm preset" data-k="axes.xLabel" data-v="${esc(v)}">${esc(v.replace(/<[^>]+>/g, ''))}</button>`).join('')}</div>` +
        txt('Y-axis title', 'axes.yLabel') + `<div class="row" style="flex-wrap:wrap">${yPre.map(v => `<button class="btn sm preset" data-k="axes.yLabel" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` +
        (right ? txt('Right Y title', 'axes.y2Label', 'same as left') : '') +
        `<p class="hint">Use &lt;sup&gt;, &lt;sub&gt;, &lt;i&gt;, &lt;b&gt; e.g. cm&lt;sup&gt;-1&lt;/sup&gt;. Swap what's on X/Y in Samples → ⚙.</p>`) +
        grp('X axis', `<div class="two">${num('From', 'axes.xMin', 'any')}${num('To', 'axes.xMax', 'any')}</div>` + num('Major tick step', 'axes.xDtick', 'any') +
          sel('Number format', 'axes.xFormat', [['', 'Auto'], ['.0f', '0'], ['.1f', '0.0'], ['.2f', '0.00'], ['.2e', 'Scientific']]) +
          chk('Reverse X (high → low)', 'axes.reverseX') + chk('Minor ticks', 'axes.minorTicks')) +
        grp('Y axis', `<div class="two">${num('From', 'axes.yMin', 'any')}${num('To', 'axes.yMax', 'any')}</div>` + rng('Max number of ticks', 'axes.yNticks', 2, 12, 1) +
          sel('Number format', 'axes.yFormat', [['', 'Auto'], ['.0f', '0'], ['.1f', '0.0'], ['.2f', '0.00'], ['.2e', 'Scientific']]) +
          chk('Hide Y tick numbers', 'axes.hideYTicks') + chk('Log scale', 'axes.logY')) +
        `<button class="btn" id="reset-range" style="width:100%">Reset ranges to auto</button>`;
    }
    if (S.tab === 'process') {
      const lay = V('process.layout');
      h = grp('Compare samples', `<div class="lay-pick">${[['panels', 'Stacked panels', 'Origin style'], ['overlay', 'Overlay', 'one graph'], ['offset', 'Offset', 'waterfall']].map(([v, n, d]) =>
          `<button class="lay ${lay === v ? 'on' : ''}" data-lay="${v}">${layIcon(v)}<b>${n}</b><span>${d}</span></button>`).join('')}</div>` +
        (lay === 'panels' ? rng('Gap between panels %', 'process.panelGap', 0, 10, 0.5) + chk('Alternate Y axis left / right', 'process.altY') + chk('Y title on every panel', 'process.panelYTitles') + chk('X numbers on top panel too', 'process.topXLabels') : '') +
        (lay === 'offset' ? rng('Vertical offset %', 'process.offset', 0, 200, 1) : '') +
        (lay === 'overlay' ? `<p class="hint">Double-Y: set a sample's "Y axis side" to Right in Samples → ⚙.</p>` : '')) +
        (x ? '' : grp('Y conversion', sel('Convert', 'process.convert', [['none', 'None (as recorded)'], ['T2A', '%T → Absorbance'], ['A2T', 'Absorbance → %T'], ['F2P', 'Fraction T → %T']]))) +
        grp('Smoothing', sel('Method', 'process.smooth', [['none', 'None'], ['sg', 'Savitzky–Golay'], ['ma', 'Moving average']]) +
          (V('process.smooth') !== 'none' ? rng('Window (points)', 'process.smoothW', 3, 51, 2) : '')) +
        grp('Baseline, normalise & maths', sel('Baseline', 'process.baseline', [['none', 'None'], ['min', 'Subtract minimum'], ['linear', 'Linear (end points)']]) +
          sel('Normalise', 'process.normalize', [['none', 'None'], ['max1', 'Min–max → 0–1'], ['max100', 'Min–max → 0–100'], ['area', 'Unit area']]) +
          chk('1st derivative (dy/dx)', 'process.derivative') + num('Multiply Y by', 'process.scale', 'any', '1')) +
        `<p class="hint">Your original data is never changed. Order: column formulas → conversion → smoothing → derivative → baseline → normalise.</p>`;
    }
    if (S.tab === 'mark') h = markPanel(p, panels);
    if (S.tab === 'peaks') {
      h = grp('Peak detection', chk(x ? 'Find peaks' : 'Find bands', 'peaks.on') +
        (V('peaks.on') ? (x ? '' : chk('Bands point down (transmittance)', 'peaks.dips')) + rng('Min prominence %', 'peaks.prominence', 0.5, 50, 0.5) +
          num(`Min separation (${x ? '°2θ' : 'cm⁻¹'})`, 'peaks.minDist', 'any', '0') + num('Max peaks / sample', 'peaks.maxPeaks', 1, '30') +
          chk('Show labels', 'peaks.labels') + chk('Show markers', 'peaks.markers') + chk('Arrow-style labels', 'peaks.arrows') +
          rng('Label size', 'peaks.labelSize', 8, 24, 1) + sel('Decimals', 'peaks.decimals', [[0, '0'], [1, '1'], [2, '2'], [3, '3']]) +
          `<button class="btn sm" id="pk-reset" style="margin-bottom:8px">Reset dragged label positions</button>` +
          (x ? grp('Crystallite size (Scherrer)', num('λ (Å)', 'peaks.lambda', 'any') + `<div class="row" style="flex-wrap:wrap">${[['Cu Kα', 1.5406], ['Co Kα', 1.7889], ['Mo Kα', 0.7093], ['Cr Kα', 2.2897]].map(([n, v]) => `<button class="btn sm preset" data-k="peaks.lambda" data-v="${v}">${n}</button>`).join('')}</div>` + num('Shape factor K', 'peaks.K', 'any')) : '')
          : `<p class="hint">Turn on to auto-detect ${x ? 'diffraction peaks, d-spacing, FWHM and crystallite size' : 'IR bands'} for every sample. Labels can be renamed and dragged on the graph.</p>`)) +
        `<div id="peak-table"></div>`;
    }
    if (S.tab === 'export') {
      h = grp('Image size', `<div class="two">${num('Width px', 'export.width', 10)}${num('Height px', 'export.height', 10)}</div>` +
        `<div class="row" style="flex-wrap:wrap">${[['Origin 4:3', 1400, 1000], ['Wide', 1600, 900], ['Square', 1000, 1000], ['Tall (3+ panels)', 1000, 1400]].map(([n, w, hh]) => `<button class="btn sm size-pre" data-w="${w}" data-h="${hh}">${n}</button>`).join('')}</div>` +
        sel('Resolution', 'export.scale', [[1, '1× (screen)'], [2, '2× (~200 dpi)'], [3, '3× (~300 dpi)'], [4, '4× (~400 dpi)'], [6, '6× (~600 dpi)']]) + chk('Transparent background (PNG)', 'export.transparent') +
        txt('File name', 'export.name', safeName(p.title))) +
        grp('Download', `<div class="two"><button class="btn primary" data-dl="png">PNG</button><button class="btn primary" data-dl="pdf">PDF</button><button class="btn" data-dl="svg">SVG (vector)</button><button class="btn" data-dl="jpeg">JPG</button></div>
          <div class="row" style="margin-top:8px"><button class="btn" data-dl="csv" style="flex:1">Processed data (CSV)</button></div>
          <p class="hint">Exports use the exact size above. Use SVG/PDF for journals; PNG at 3–6× for Word/PowerPoint.</p>`);
    }
    $('#tab-body').innerHTML = h;
    if (S.tab === 'peaks') renderPeakTable();
  }
  const layIcon = v => `<svg viewBox="0 0 40 30" width="40" height="30">${v === 'panels' ? '<rect x="2" y="2" width="36" height="13" fill="none" stroke="currentColor"/><rect x="2" y="15" width="36" height="13" fill="none" stroke="currentColor"/><path d="M4 11 L12 10 L15 4 L18 10 L38 9" stroke="#4f7cff" fill="none"/><path d="M4 25 L12 24 L15 18 L18 24 L38 23" stroke="#ff4d4d" fill="none"/>'
    : v === 'overlay' ? '<rect x="2" y="2" width="36" height="26" fill="none" stroke="currentColor"/><path d="M4 24 L12 22 L15 8 L18 22 L38 21" stroke="#4f7cff" fill="none"/><path d="M4 25 L14 24 L17 12 L20 24 L38 24" stroke="#ff4d4d" fill="none"/>'
    : '<rect x="2" y="2" width="36" height="26" fill="none" stroke="currentColor"/><path d="M4 14 L12 13 L15 5 L18 13 L38 12" stroke="#4f7cff" fill="none"/><path d="M4 25 L12 24 L15 16 L18 24 L38 23" stroke="#ff4d4d" fill="none"/>'}</svg>`;

  function sampleCard(s, i, p) {
    const open = S.open[s.id]; const hd = s.headers || [];
    const colOpts = (cur, withRow) => (withRow ? `<option value="-1" ${cur < 0 ? 'selected' : ''}>Row number</option>` : '') + hd.map((h, c) => `<option value="${c}" ${c === cur ? 'selected' : ''}>${esc(h)}</option>`).join('');
    const sp = (t, inner) => `<div class="row"><label>${t}</label><div class="f">${inner}</div></div>`;
    return `<div class="sample ${s.visible ? '' : 'off'} ${open ? 'open' : ''}" data-sid="${s.id}">
      <div class="top"><input type="color" class="s-col" value="${s.color}"/><input class="nm s-name" value="${esc(s.name)}"/>
        <button class="mini s-vis" title="Show/hide">${s.visible ? '👁' : '◌'}</button>
        <button class="mini s-up" title="Move up" ${i ? '' : 'disabled'}>↑</button><button class="mini s-dn" title="Move down" ${i < p.samples.length - 1 ? '' : 'disabled'}>↓</button>
        <button class="mini s-gear ${open ? 'on' : ''}" title="Sample settings">⚙</button><button class="mini s-del" title="Remove">✕</button></div>
      <div class="meta"><span>X: ${esc(s.xc < 0 ? 'Row #' : hd[s.xc] || '?')} · Y: ${esc(hd[s.yc] || '?')} · ${s.x.length} pts · ${fmt(s.x[0])}–${fmt(s.x[s.x.length - 1])}</span></div>
      ${s._err ? `<div class="err">⚠ ${esc(s._err)}</div>` : ''}
      ${open ? `<div class="s-set">
        <div class="sub-h">Columns</div>
        ${sp('X axis', `<select class="sel" data-sp="xc" data-t="num">${colOpts(s.xc, true)}</select>`)}
        ${sp('Y axis', `<select class="sel" data-sp="yc" data-t="num">${colOpts(s.yc)}</select>`)}
        ${sp('Error bars', `<select class="sel" data-sp="ec" data-t="num"><option value="-1">None</option>${colOpts(s.ec ?? -1)}</select>`)}
        <div class="row"><button class="btn sm s-swap" style="flex:1">⇄ Swap X and Y</button><button class="btn sm s-data" style="flex:1">▦ View data</button></div>
        ${sp('X formula', `<input class="inp" data-sp="xf" value="${esc(s.xf || '')}" placeholder="e.g. 10000/x"/>`)}
        ${sp('Y formula', `<input class="inp" data-sp="yf" value="${esc(s.yf || '')}" placeholder="e.g. y*100 or log10(y)"/>`)}
        <p class="hint">Use x, y, c[1], c[2]… (column 1, 2…), and sqrt, log10, ln, exp, sin, ^ … Press Enter to apply.</p>
        <div class="sub-h">Appearance</div>
        ${sp('Plot type', `<select class="sel" data-sp="kind">${opt([['', 'Default (line)'], ['line', 'Line'], ['scatter', 'Scatter (symbols)'], ['linesym', 'Line + symbols'], ['area', 'Filled area'], ['sticks', 'Sticks (drop lines)']], s.kind || '')}</select>`)}
        ${sp('Line width', `<input class="inp num" type="number" step="0.1" min="0.1" data-sp="width" data-t="num" value="${s.width ?? ''}" placeholder="global"/>`)}
        ${sp('Line style', `<select class="sel" data-sp="dash"><option value="">Global</option>${opt(DASH, s.dash)}</select>`)}
        ${sp('Symbol', `<select class="sel" data-sp="symbol">${opt(PlotBuilder.SYMBOLS, s.symbol || 'circle')}</select>`)}
        ${sp('Symbol size', `<input class="inp num" type="number" step="1" min="1" data-sp="symbolSize" data-t="num" value="${s.symbolSize ?? ''}" placeholder="global"/>`)}
        ${sp('Opacity', `<input type="range" min="0.1" max="1" step="0.05" data-sp="opacity" data-t="num" value="${s.opacity ?? 1}"/>`)}
        <div class="row"><label style="flex:1">Smooth curve (spline)</label><label class="sw"><input type="checkbox" data-sp="spline" data-t="bool" ${s.spline ? 'checked' : ''}/><span></span></label></div>
        <div class="sub-h">Position</div>
        ${sp('Y multiply', `<input class="inp num" type="number" step="any" data-sp="yScale" data-t="num" value="${s.yScale ?? 1}"/>`)}
        ${sp('Y shift (+/−)', `<input class="inp num" type="number" step="any" data-sp="yShift" data-t="num" value="${s.yShift ?? 0}"/>`)}
        ${sp('Y axis side', `<select class="sel" data-sp="side">${opt([['left', 'Left'], ['right', 'Right (double-Y, overlay only)']], s.side || 'left')}</select>`)}
        <div class="row"><button class="btn sm s-dup" style="flex:1">⧉ Duplicate sample</button></div>
      </div>` : ''}
    </div>`;
  }

  function markPanel(p, panels) {
    const vis = p.samples.filter(s => s.visible);
    const tool = (t, ic, n) => `<button class="tool ${S.placing === t ? 'on' : ''}" data-place="${t}">${ic}<span>${n}</span></button>`;
    const draw = (m, ic, n) => `<button class="tool ${S.dragmode === m ? 'on' : ''}" data-draw="${m}">${ic}<span>${n}</span></button>`;
    const MT = { vline: 'Vertical line', hline: 'Horizontal line', region: 'Shaded band', text: 'Text', arrow: 'Arrow' };
    const panelSel = (m, allowAll) => panels ? `<div class="row"><label>Panel</label><div class="f"><select class="sel" data-mp="panel">${allowAll ? `<option value="all" ${m.panel === 'all' ? 'selected' : ''}>All panels</option>` : ''}${vis.map((s, k) => `<option value="${k}" ${String(m.panel) === String(k) ? 'selected' : ''}>Panel ${k + 1} · ${esc(s.name)}</option>`).join('')}</select></div></div>` : '';
    const mrow = (t, inner) => `<div class="row"><label>${t}</label><div class="f">${inner}</div></div>`;
    const card = m => {
      const open = S.open['m' + m.id];
      return `<div class="sample mark ${open ? 'open' : ''}" data-mid="${m.id}">
        <div class="top"><input type="color" data-mp="color" value="${m.color}"/><span class="mk-t">${MT[m.type]}</span>
          <input class="nm" data-mp="label" value="${esc(m.label || '')}" placeholder="label…"/>
          <button class="mini m-gear ${open ? 'on' : ''}" title="Edit">⚙</button><button class="mini m-dup" title="Duplicate">⧉</button><button class="mini m-del" title="Delete">✕</button></div>
        ${open ? `<div class="s-set">
          ${m.type === 'text' || m.type === 'arrow' ? mrow('Text', `<textarea class="inp" data-mp="label" rows="2" placeholder="Supports <sup>, <sub>, new lines">${esc(m.label || '')}</textarea>`) : ''}
          ${['vline', 'region', 'text', 'arrow'].includes(m.type) ? mrow(m.type === 'region' ? 'From X' : 'X', `<input class="inp num" type="number" step="any" data-mp="x" data-t="num" value="${m.x}"/>`) : ''}
          ${m.type === 'region' ? mrow('To X', `<input class="inp num" type="number" step="any" data-mp="x2" data-t="num" value="${m.x2}"/>`) : ''}
          ${['hline', 'text', 'arrow'].includes(m.type) ? mrow('Y', `<input class="inp num" type="number" step="any" data-mp="y" data-t="num" value="${m.y}"/>`) : ''}
          ${panelSel(m, m.type === 'vline' || m.type === 'region')}
          ${m.type !== 'text' ? mrow(m.type === 'region' ? 'Opacity' : 'Line width', m.type === 'region' ? `<input type="range" min="0.05" max="0.8" step="0.05" data-mp="opacity" data-t="num" value="${m.opacity ?? 0.18}"/>` : `<input class="inp num" type="number" step="0.5" min="0.5" data-mp="width" data-t="num" value="${m.width ?? 1.5}"/>`) : ''}
          ${m.type === 'vline' || m.type === 'hline' ? mrow('Line style', `<select class="sel" data-mp="dash">${opt(DASH, m.dash || 'solid')}</select>`) : ''}
          ${m.type === 'vline' || m.type === 'region' ? mrow('Label at', `<select class="sel" data-mp="labelPos">${opt([['bottom', 'Bottom'], ['top', 'Top']], m.labelPos || 'bottom')}</select>`) : ''}
          ${mrow('Font size', `<input class="inp num" type="number" step="1" min="6" data-mp="fontSize" data-t="num" value="${m.fontSize || 14}"/>`)}
          <div class="row"><label style="flex:1">Label colour</label><input type="color" data-mp="labelColor" value="${m.labelColor || (m.type === 'text' || m.type === 'arrow' ? m.color : p.settings.style.textColor)}"/></div>
          ${m.type === 'text' || m.type === 'arrow' ? `<div class="row"><label style="flex:1">Box around text</label><label class="sw"><input type="checkbox" data-mp="box" data-t="bool" ${m.box ? 'checked' : ''}/><span></span></label></div>` : ''}
        </div>` : ''}</div>`;
    };
    return grp('Add a mark — click a tool, then click on the graph', `<div class="tools">
        ${tool('vline', '│', 'Vertical line')}${tool('hline', '─', 'Horizontal line')}${tool('region', '▥', 'Shaded band')}${tool('text', 'T', 'Text')}${tool('arrow', '↗', 'Arrow')}</div>
        ${S.placing ? `<p class="hint" style="color:var(--mode)">Now click on the graph to place the ${MT[S.placing].toLowerCase()} · Esc to cancel</p>` : ''}`) +
      grp('Draw freely on the graph', `<div class="tools">${draw('drawline', '╱', 'Line')}${draw('drawopenpath', '✎', 'Freehand')}${draw('drawrect', '▭', 'Rectangle')}${draw('drawcircle', '◯', 'Circle')}${draw('zoom', '⌕', 'Zoom (stop)')}</div>
        <p class="hint">Drag on the graph to draw. Click a drawn shape to select it, drag to move, then use the eraser in the graph toolbar to delete. ${p.drawn.length ? `${p.drawn.length} drawing(s).` : ''}</p>
        ${p.drawn.length ? '<button class="btn sm danger" id="clear-drawn">Clear all drawings</button>' : ''}`) +
      grp('Style for new marks & drawings', `<div class="row"><label style="flex:1">Colour</label><input type="color" data-p="markStyle.color" value="${V('markStyle.color')}"/></div>` +
        rng('Width', 'markStyle.width', 0.5, 6, 0.5) + sel('Line style', 'markStyle.dash', DASH) + rng('Font size', 'markStyle.fontSize', 8, 28, 1)) +
      grp(`Marks (${p.marks.length})`, p.marks.length ? p.marks.map(card).join('') : '<p class="hint">No marks yet. Vertical lines with labels (e.g. "PMMA") span all panels by default. Drag any mark on the graph to move it.</p>');
  }

  function renderPeakTable() {
    const box = $('#peak-table'); const p = project(); if (!box || !p) return;
    if (!p.settings.peaks.on) { box.innerHTML = ''; return; }
    const x = p.mode === 'XRD', pk = p.settings.peaks;
    let h = '';
    p.samples.filter(s => s.visible).forEach(s => {
      const list = S.peaks[s.id] || []; const lab = p.peakLabels[s.id] || {}; const hid = p.peakHidden[s.id] || {};
      h += `<div class="pk-sample"><i style="background:${s.color}"></i>${esc(s.name)} <span class="hint" style="margin:0 0 0 auto">${list.length} found</span></div>`;
      if (!list.length) { h += `<p class="hint">No peaks above the prominence threshold.</p>`; return; }
      h += `<table class="pk"><tr><th>✓</th><th>${x ? '2θ' : 'cm⁻¹'}</th>${x ? '<th>d (Å)</th><th>FWHM</th><th>D (nm)</th>' : '<th>Y</th>'}<th>Label</th></tr>`;
      list.forEach(f => {
        const k = f.x.toFixed(3); let extra;
        if (x) { const m = Proc.xrdMetrics(f.x, f.fwhm, pk.lambda, pk.K); extra = `<td>${m.d.toFixed(3)}</td><td>${f.fwhm.toFixed(3)}</td><td>${isFinite(m.D) ? m.D.toFixed(1) : '–'}</td>`; }
        else extra = `<td>${f.y.toFixed(2)}</td>`;
        h += `<tr><td><input type="checkbox" class="pk-show" data-s="${s.id}" data-k="${k}" ${hid[k] ? '' : 'checked'} style="width:auto"/></td><td>${f.x.toFixed(x ? 2 : 0)}</td>${extra}
          <td><input class="pk-lab" data-s="${s.id}" data-k="${k}" value="${esc(lab[k] || '')}" placeholder="${x ? '(hkl)' : 'e.g. O–H'}"/></td></tr>`;
      });
      h += '</table>';
    });
    h += `<div class="row" style="margin-top:10px"><button class="btn" id="pk-csv" style="flex:1">Download peak table (CSV)</button></div>`;
    if (x) h += `<p class="hint">D = Kλ / (β cos θ), β = FWHM in radians. Instrumental broadening is not subtracted, so treat sizes as estimates.</p>`;
    const act = document.activeElement; const focusKey = act && act.classList.contains('pk-lab') ? act.dataset.s + act.dataset.k : null;
    const pos = act && act.selectionStart;
    box.innerHTML = h;
    if (focusKey) { const e = [...box.querySelectorAll('.pk-lab')].find(i => i.dataset.s + i.dataset.k === focusKey); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (er) {} } }
  }

  // ---------- panel events ----------
  const val = t => { let v = t.dataset.t === 'bool' ? t.checked : t.value; if (t.dataset.t === 'num') v = v === '' ? '' : +v; return v; };
  function applyInput(t) {
    const p = project(); const path = t.dataset.p; if (!path) return false;
    const v = val(t);
    setP(p.settings, path, v);
    if (path === 'process.convert') {
      if (v === 'T2A') { p.settings.axes.yLabel = 'Absorbance (a.u.)'; p.settings.peaks.dips = false; }
      if (v === 'A2T' || v === 'F2P') { p.settings.axes.yLabel = '%Transmittance'; p.settings.peaks.dips = true; }
    }
    if (path === 'process.smoothW' && p.settings.process.smooth === 'sg' && v < 5) setP(p.settings, path, 5);
    const rv = t.closest('.row')?.querySelector('.rv'); if (rv) rv.textContent = v;
    commit(); redraw();
    return true;
  }
  const sampleOf = el => project().samples.find(s => s.id === el.closest('[data-sid]')?.dataset.sid);
  const markOf = el => project().marks.find(m => m.id === el.closest('[data-mid]')?.dataset.mid);
  const REMAP = ['xc', 'yc', 'ec', 'xf', 'yf'];
  function applySample(t, final) {
    const s = sampleOf(t), k = t.dataset.sp; let v = val(t);
    if (['width', 'symbolSize'].includes(k) && v === '') v = undefined;
    if (k === 'xf' || k === 'yf') { if (!final) return; }
    const old = s[k]; s[k] = v;
    if (REMAP.includes(k)) {
      if (!remap(s)) { s[k] = old; remap(s, true); renderPanel(); return; }
      renderPanel();
    }
    commit(); redraw();
  }
  function applyMark(t) {
    const m = markOf(t), k = t.dataset.mp; let v = val(t);
    if (k === 'panel') v = v === 'all' ? 'all' : +v;
    m[k] = v;
    if (k === 'label') $$(`[data-mid="${m.id}"] [data-mp="label"]`).forEach(i => i !== t && (i.value = v));
    commit(); redraw();
  }
  $('#tab-body').addEventListener('input', e => {
    const t = e.target, p = project();
    if (t.classList.contains('s-name')) { sampleOf(t).name = t.value; commit(); redraw(); return; }
    if (t.classList.contains('s-col')) { sampleOf(t).color = t.value; commit(); redraw(); return; }
    if (t.classList.contains('pk-lab')) { (p.peakLabels[t.dataset.s] ||= {})[t.dataset.k] = t.value; commit(); redraw(); return; }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
    if (t.dataset.sp) return applySample(t, false);
    if (t.dataset.mp) return applyMark(t);
    applyInput(t);
  });
  $('#tab-body').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.sp) applySample(e.target, true); });
  $('#tab-body').addEventListener('focusout', e => { if (e.target.dataset.sp === 'xf' || e.target.dataset.sp === 'yf') { const s = sampleOf(e.target); if (s && (s[e.target.dataset.sp] || '') !== e.target.value) applySample(e.target, true); } });
  $('#tab-body').addEventListener('change', e => {
    const t = e.target, p = project();
    if (t.classList.contains('pk-show')) { (p.peakHidden[t.dataset.s] ||= {})[t.dataset.k] = !t.checked; commit(); redraw(); return; }
    if (t.dataset.sp && (t.type === 'checkbox' || t.tagName === 'SELECT')) return applySample(t, true);
    if (t.dataset.mp && (t.type === 'checkbox' || t.tagName === 'SELECT')) { applyMark(t); return renderPanel(); }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') { if (applyInput(t)) renderPanel(); }
  });
  $('#tab-body').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const p = project();
    if (b.id === 'add-more') return $('#file-input').click();
    if (b.id === 'paste-more') return $('#btn-paste').click();
    const s = b.closest('[data-sid]') ? sampleOf(b) : null;
    if (b.classList.contains('s-vis')) s.visible = !s.visible;
    else if (b.classList.contains('s-gear')) { S.open[s.id] = !S.open[s.id]; return renderPanel(); }
    else if (b.classList.contains('s-del')) { if (!confirmInline(b)) return; p.samples = p.samples.filter(x => x !== s); if (!p.samples.length) { commit(); return renderWorkspace(true); } }
    else if (b.classList.contains('s-up') || b.classList.contains('s-dn')) {
      const i = p.samples.indexOf(s), j = i + (b.classList.contains('s-up') ? -1 : 1);
      [p.samples[i], p.samples[j]] = [p.samples[j], p.samples[i]];
    }
    else if (b.classList.contains('s-swap')) { if (s.xc < 0) return toast('X is the row number — pick an X column first', true); [s.xc, s.yc] = [s.yc, s.xc]; remap(s); toast('Swapped X and Y — check your axis titles in the Axes tab'); }
    else if (b.classList.contains('s-data')) return dataModal(s);
    else if (b.classList.contains('s-dup')) {
      const { x, y, e: _e, cols, ...meta } = s; const c = { ...clone(meta), cols, id: Store.uid(), name: s.name + ' (copy)' };
      S.cache[c.id] = { cols }; remap(c, true); p.samples.splice(p.samples.indexOf(s) + 1, 0, c);
    }
    else if (b.dataset.lay) { p.settings.process.layout = b.dataset.lay; p.layoutSet = true; }
    else if (b.dataset.pal) { p.palette = b.dataset.pal; const c = PlotBuilder.PALETTES[p.palette]; p.samples.forEach((x, i) => (x.color = c[i % c.length])); toast(`Applied ${p.palette} palette`); }
    else if (b.classList.contains('preset')) { const v = b.dataset.v; setP(p.settings, b.dataset.k, isNaN(+v) ? v : +v); }
    else if (b.id === 'reset-range') Object.assign(p.settings.axes, { xMin: '', xMax: '', yMin: '', yMax: '', xDtick: '' });
    else if (b.classList.contains('size-pre')) { p.settings.export.width = +b.dataset.w; p.settings.export.height = +b.dataset.h; }
    else if (b.dataset.dl) return exportAs(b.dataset.dl);
    else if (b.id === 'pk-csv') return peakCSV();
    else if (b.id === 'pk-reset') p.peakPos = {};
    else if (b.dataset.place) { S.placing = S.placing === b.dataset.place ? null : b.dataset.place; S.dragmode = 'zoom'; $('#plot').classList.toggle('placing', !!S.placing); renderPanel(); return redraw(); }
    else if (b.dataset.draw) { S.dragmode = b.dataset.draw; S.placing = null; $('#plot').classList.remove('placing'); renderPanel(); if (S.dragmode !== 'zoom') toast('Drag on the graph to draw'); return redraw(); }
    else if (b.id === 'clear-drawn') { if (!confirmInline(b)) return; p.drawn = []; }
    else if (b.classList.contains('m-gear')) { const m = markOf(b); S.open['m' + m.id] = !S.open['m' + m.id]; return renderPanel(); }
    else if (b.classList.contains('m-del')) { const m = markOf(b); p.marks = p.marks.filter(x => x !== m); }
    else if (b.classList.contains('m-dup')) { const m = markOf(b); const c = { ...clone(m), id: Store.uid() }; if ('x' in c) c.x = +(c.x + (c.x2 ? c.x2 - c.x : 20) * 0.5).toPrecision(6); if (c.x2 !== undefined) c.x2 = +(c.x2 + (m.x2 - m.x) * 0.5).toPrecision(6); p.marks.push(c); }
    else if (b.id === 'tpl-save') {
      const name = $('#tpl-name').value.trim() || `${p.mode} template ${S.data.templates.length + 1}`;
      const st = clone(p.settings); st.export.name = '';
      S.data.templates.push({ id: Store.uid(), name, mode: p.mode, settings: st, palette: p.palette }); toast(`Saved template "${name}"`); save(); return renderPanel();
    }
    else if (b.id === 'tpl-apply') {
      const t = S.data.templates.find(x => x.id === $('#tpl-sel').value); if (!t) return;
      p.settings = PlotBuilder.upgrade(clone(t.settings), p.mode); if (t.palette) { p.palette = t.palette; const c = PlotBuilder.PALETTES[p.palette]; if (c) p.samples.forEach((x, i) => (x.color = c[i % c.length])); }
      toast(`Applied "${t.name}"`);
    }
    else if (b.id === 'tpl-del') { if (!confirmInline(b)) return; S.data.templates = S.data.templates.filter(x => x.id !== $('#tpl-sel').value); save(); return renderPanel(); }
    else return;
    commit(); renderPanel(); redraw();
  });

  function dataModal(s) {
    const n = s.cols[0].length, lim = Math.min(n, 500);
    const rows = Array.from({ length: lim }, (_, r) => `<tr><td>${r + 1}</td>${s.cols.map(c => `<td>${esc(c[r])}</td>`).join('')}</tr>`).join('');
    const m = modal(`<h2>${esc(s.name)}</h2><p class="sub">${esc(s.source || '')} · ${n} rows${n > lim ? ` (showing first ${lim})` : ''}</p>
      <div class="map-prev" style="max-height:55vh"><table class="pk"><tr><th>#</th>${s.headers.map((h, c) => `<th>${esc(h)}${c === s.xc ? ' <b style="color:var(--mode)">X</b>' : ''}${c === s.yc ? ' <b style="color:var(--mode)">Y</b>' : ''}</th>`).join('')}</tr>${rows}</table></div>
      <div class="actions"><button class="btn" id="dm-copy">Copy all as TSV</button><button class="btn primary" id="dm-ok">Close</button></div>`, true);
    m.querySelector('#dm-ok').onclick = closeModal;
    m.querySelector('#dm-copy').onclick = async () => {
      const tsv = [s.headers.join('\t'), ...Array.from({ length: n }, (_, r) => s.cols.map(c => c[r]).join('\t'))].join('\n');
      try { await navigator.clipboard.writeText(tsv); toast('Copied — paste into Excel'); } catch (e) { toast('Copy not allowed here', true); }
    };
  }

  // ================= EXPORT =================
  ['png', 'pdf', 'svg', 'csv'].forEach(k => ($('#dl-' + k).onclick = () => exportAs(k)));
  async function exportAs(kind) {
    const p = project(); if (!p || !p.samples.length) return;
    const ex = p.settings.export, name = safeName(ex.name || p.title);
    if (kind === 'csv') return dataCSV(p, name);
    const fig = PlotBuilder.build(p);
    if (ex.transparent && kind === 'png') { fig.layout.paper_bgcolor = 'rgba(0,0,0,0)'; fig.layout.plot_bgcolor = 'rgba(0,0,0,0)'; }
    fig.data.forEach(t => (t.type === 'scattergl' ? (t.type = 'scatter') : 0));
    const W = +ex.width || 1400, Hh = +ex.height || 1000, sc = +ex.scale || 3;
    try {
      toast('Rendering…');
      let url;
      if (kind === 'svg') { url = await Plotly.toImage(fig, { format: 'svg', width: W, height: Hh }); download(url, name + '.svg'); }
      else if (kind === 'png' || kind === 'jpeg') { url = await Plotly.toImage(fig, { format: kind, width: W, height: Hh, scale: sc }); download(url, `${name}.${kind === 'jpeg' ? 'jpg' : 'png'}`); }
      else if (kind === 'pdf') {
        url = await Plotly.toImage(fig, { format: 'png', width: W, height: Hh, scale: Math.max(sc, 3) });
        const { jsPDF } = window.jspdf; const wPt = W * 0.75, hPt = Hh * 0.75;
        const doc = new jsPDF({ orientation: W >= Hh ? 'landscape' : 'portrait', unit: 'pt', format: [wPt, hPt] });
        doc.addImage(url, 'PNG', 0, 0, wPt, hPt, undefined, 'FAST'); doc.setProperties({ title: p.title, creator: 'Ashutosh Spectra Lab' });
        doc.save(name + '.pdf');
      }
      toast(`Downloaded ${kind.toUpperCase()}`);
      if (IN_FRAME) imageFallback(url, kind);
    } catch (e) { toast('Export failed: ' + e.message, true); }
  }
  // in embedded previews downloads may be blocked: show the image so it can be saved with right-click
  function imageFallback(url, kind) {
    const m = modal(`<h2>Your graph</h2><p class="sub">If the download didn't start (some previews block downloads), right-click the image → <b>Save image as…</b>${kind === 'pdf' ? ' (PDF needs the hosted site; this is the same graph as PNG)' : ''}.</p>
      <img src="${url}" style="width:100%;border-radius:8px;background:#fff"/><div class="actions"><button class="btn primary" id="if-ok">Close</button></div>`, true);
    m.querySelector('#if-ok').onclick = closeModal;
  }
  function textFallback(txt, name) {
    const m = modal(`<h2>${esc(name)}</h2><p class="sub">If the download didn't start, copy this text into a file.</p><textarea class="inp" readonly style="min-height:240px">${esc(txt.slice(0, 200000))}</textarea><div class="actions"><button class="btn primary" id="tf-ok">Close</button></div>`, true);
    m.querySelector('#tf-ok').onclick = closeModal;
  }
  function dataCSV(p, name) {
    const vis = p.samples.filter(s => s.visible);
    const ys = vis.map(s => Proc.processY(s, p.settings.process, p.mode));
    const head = vis.flatMap(s => [`"${s.name} X"`, `"${s.name} Y"`]).join(',');
    const n = Math.max(...vis.map(s => s.x.length)); const rows = [head];
    for (let i = 0; i < n; i++) rows.push(vis.flatMap((s, k) => (i < s.x.length ? [s.x[i], ys[k][i]] : ['', ''])).join(','));
    downloadText(rows.join('\n'), name + '_processed.csv', 'text/csv'); toast('Downloaded CSV');
  }
  function peakCSV() {
    const p = project(), x = p.mode === 'XRD', pk = p.settings.peaks;
    const rows = [x ? 'Sample,2theta (deg),d (A),FWHM (deg),Crystallite size D (nm),Intensity,Label' : 'Sample,Wavenumber (cm-1),Y,Label'];
    p.samples.filter(s => s.visible).forEach(s => (S.peaks[s.id] || []).forEach(f => {
      const lab = ((p.peakLabels[s.id] || {})[f.x.toFixed(3)] || '').replace(/"/g, "'");
      if (x) { const m = Proc.xrdMetrics(f.x, f.fwhm, pk.lambda, pk.K); rows.push(`"${s.name}",${f.x.toFixed(4)},${m.d.toFixed(4)},${f.fwhm.toFixed(4)},${isFinite(m.D) ? m.D.toFixed(2) : ''},${f.y},"${lab}"`); }
      else rows.push(`"${s.name}",${f.x.toFixed(2)},${f.y},"${lab}"`);
    }));
    downloadText(rows.join('\n'), safeName(p.title) + '_peaks.csv', 'text/csv');
  }

  // ================= ACCOUNT ACTIONS =================
  function changePinModal() {
    const m = modal(`<h2>Change PIN</h2><p class="sub">Your data is re-encrypted with the new PIN.</p>
      <div class="field"><label>Current PIN</label><input class="inp" id="cp-old" type="password" inputmode="numeric" maxlength="6"/></div>
      <div class="two"><div class="field"><label>New PIN</label><input class="inp" id="cp-new" type="password" inputmode="numeric" maxlength="6"/></div>
      <div class="field"><label>Confirm</label><input class="inp" id="cp-new2" type="password" inputmode="numeric" maxlength="6"/></div></div>
      <div class="err" id="cp-err"></div><div class="actions"><button class="btn" id="cp-c">Cancel</button><button class="btn primary" id="cp-ok">Change PIN</button></div>`);
    m.querySelector('#cp-c').onclick = closeModal;
    m.querySelector('#cp-ok').onclick = async () => {
      const o = m.querySelector('#cp-old').value, n = m.querySelector('#cp-new').value;
      const err = t => (m.querySelector('#cp-err').textContent = t);
      if (!/^\d{4,6}$/.test(n)) return err('New PIN must be 4–6 digits');
      if (n !== m.querySelector('#cp-new2').value) return err('PINs do not match');
      try { flushSave(); await saving; S.key = await Store.changePin(S.profile.id, o, n); Store.updateProfileMeta(S.profile.id, { pinLength: n.length }); S.profile = Store.profiles().find(x => x.id === S.profile.id); closeModal(); toast('PIN changed'); }
      catch (e) { err(e.message); }
    };
  }
  async function exportBackup() {
    flushSave(); await saving;
    const b = await Store.exportBackup(S.profile.id);
    downloadText(JSON.stringify(b), `SpectraLab_${safeName(S.profile.name)}_backup.json`, 'application/json');
    toast('Backup downloaded (still encrypted with your PIN)');
  }
  $('#backup-input').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let obj; try { obj = JSON.parse(await f.text()); } catch { return toast('Not a valid backup file', true); }
    const m = modal(`<h2>Import backup</h2><p class="sub">Restores profile <b>${esc(obj?.profile?.name || '?')}</b> on this device. Enter that profile's PIN.</p>
      <div class="field"><label>PIN</label><input class="inp" id="ib-pin" type="password" inputmode="numeric" maxlength="6"/></div>
      <div class="err" id="ib-err"></div><div class="actions"><button class="btn" id="ib-c">Cancel</button><button class="btn primary" id="ib-ok">Import</button></div>`);
    m.querySelector('#ib-c').onclick = closeModal;
    m.querySelector('#ib-ok').onclick = async () => {
      try { const pr = await Store.importBackup(obj, m.querySelector('#ib-pin').value); closeModal(); toast(`Imported ${pr.name}. Sign in to open it.`); lock(); }
      catch (er) { m.querySelector('#ib-err').textContent = er.message; }
    };
  };
  document.addEventListener('keydown', e => { if (e.shiftKey && e.key === 'I' && $('#screen-profiles').classList.contains('active') && $('#modal-root').classList.contains('hidden')) $('#backup-input').click(); });

  function helpModal() {
    const m = modal(`<div class="help"><h2>Help</h2>
      <h3>Files</h3><ul>
      <li><code>.csv .tsv .txt .xy .dat .asc</code>, Excel <code>.xlsx .xls .ods</code>, <code>.xrdml</code>, JCAMP-DX <code>.jdx .dx</code>. Headers and comment lines are skipped automatically.</li>
      <li>After choosing files you pick <b>which column is X and which column(s) are Y</b>. You can change it later in Samples → ⚙, add error bars, or write formulas like <code>10000/x</code> or <code>log10(y)</code>.</li>
      <li>Binary instrument files (Bruker <code>.raw</code>, Thermo <code>.spa</code>) must be exported as CSV/TXT first.</li></ul>
      <h3>Comparing samples</h3><p><b>Process → Stacked panels</b> gives the Origin layout: panels touching, shared X axis, alternating left/right Y axes, a legend in each panel. Also Overlay (with optional double-Y) and Offset (waterfall).</p>
      <h3>Marking the graph</h3><p><b>Mark</b> tab: vertical/horizontal lines with labels (e.g. PMMA, PS), shaded bands, text and arrows — click a tool then click the graph. Drag them to move. Draw freehand lines, rectangles and circles too.</p>
      <h3>Peaks</h3><p>2θ, d-spacing, FWHM, Scherrer size for XRD; band positions for FTIR. Rename labels like <code>(101)</code> or <code>C=O</code> and drag them.</p>
      <h3>Undo & templates</h3><p>Ctrl+Z / Ctrl+Y undo/redo. Save your favourite look as a template in the Style tab.</p>
      <h3>Privacy</h3><p>Files never leave your browser. Each profile is encrypted with its PIN. Data stays on this device — use Export/Import backup to move it. Clearing browser data deletes it.</p>
      <div class="actions"><button class="btn primary" id="h-ok">Got it</button></div></div>`, true);
    m.querySelector('#h-ok').onclick = closeModal;
  }

  // ---------------- boot ----------------
  if (!window.crypto || !crypto.subtle) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif;color:#fff">This site needs a secure context. Open it via https:// (e.g. GitHub Pages) or http://localhost.</div>';
    return;
  }
  renderProfiles();
})();
