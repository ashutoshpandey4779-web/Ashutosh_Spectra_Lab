/* SpectraLab — file parsers
 * Every parser returns an array of tables: { name, headers:[], cols:[[...]], source }.
 * The user then chooses which column is X and which column(s) are Y.
 */
const Parsers = (() => {
  const baseName = f => f.replace(/\.[^.]+$/, '');
  const isNum = s => s !== '' && /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s);

  function sortXY(x, y) {
    const idx = x.map((_, i) => i).filter(i => Number.isFinite(x[i]) && Number.isFinite(y[i]));
    idx.sort((a, b) => x[a] - x[b]);
    return { x: idx.map(i => x[i]), y: idx.map(i => y[i]) };
  }

  // ---------- generic delimited text ----------
  function parseDelimited(text, fileName) {
    text = text.replace(/^﻿/, '');
    const lines = text.split(/\r?\n/);
    const sample = lines.filter(l => /\d/.test(l)).slice(0, 60).join('\n');
    const count = re => (sample.match(re) || []).length;
    let delim;
    if (count(/\t/g) >= 5) delim = /\t/;
    else if (count(/;/g) >= 5) delim = /;/;
    else if (count(/,/g) >= 5 && !/\d,\d+[ \t]+\d/.test(sample)) delim = /,/;
    else delim = /[\s,;]+/;
    const decimalComma = delim.source === ';' || (delim.source === '\\t' && /\d,\d/.test(sample) && !/\d\.\d/.test(sample));

    const rows = []; let header = null, lastText = null;
    for (let raw of lines) {
      const line = raw.trim();
      if (!line || /^[#;!*%]/.test(line) && !isNum(line.split(delim)[0])) { if (line) lastText = line.replace(/^[#;!*%]+\s*/, ''); continue; }
      let toks = line.split(delim).map(t => t.trim().replace(/^"|"$/g, ''));
      if (delim.source !== '[\\s,;]+') toks = toks.filter((t, i) => t !== '' || i < toks.length - 1);
      const conv = toks.map(t => decimalComma ? t.replace(',', '.') : t);
      const nums = conv.filter(t => t !== '');
      if (nums.length >= 1 && nums.every(isNum)) {
        if (!rows.length && lastText) header = lastText;
        rows.push(conv.map(t => (t === '' ? NaN : parseFloat(t))));
      } else {
        lastText = line;
        if (rows.length > 20) break; // trailing footer
      }
    }
    if (!rows.length) throw new Error('No numeric data found');
    // most common column count
    const freq = {}; rows.forEach(r => (freq[r.length] = (freq[r.length] || 0) + 1));
    const ncol = +Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
    const data = rows.filter(r => r.length === ncol);
    if (data.length < 3) throw new Error('Too few data points');

    let names = null;
    if (header) {
      const h = header.split(delim).map(t => t.trim().replace(/^"|"$/g, '')).filter(Boolean);
      if (h.length === ncol) names = h;
    }
    const headers = names || Array.from({ length: ncol }, (_, c) => `Column ${String.fromCharCode(65 + c)}`);
    const cols = headers.map((_, c) => data.map(r => r[c]));
    return [{ name: baseName(fileName), headers, cols, source: fileName, named: !!names }];
  }

  // ---------- PANalytical XRDML ----------
  function parseXRDML(text, fileName) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const scans = [...doc.getElementsByTagName('scan')];
    const out = [];
    scans.forEach((scan, si) => {
      const dp = scan.getElementsByTagName('dataPoints')[0]; if (!dp) return;
      const node = dp.getElementsByTagName('intensities')[0] || dp.getElementsByTagName('counts')[0];
      if (!node) return;
      let y = node.textContent.trim().split(/\s+/).map(Number);
      const ctNode = dp.getElementsByTagName('commonCountingTime')[0];
      let x = null;
      for (const pos of dp.getElementsByTagName('positions')) {
        const ax = pos.getAttribute('axis');
        if (ax === '2Theta' || ax === '2theta' || !x) {
          const list = pos.getElementsByTagName('listPositions')[0];
          if (list) x = list.textContent.trim().split(/\s+/).map(Number);
          else {
            const s = +pos.getElementsByTagName('startPosition')[0].textContent;
            const e = +pos.getElementsByTagName('endPosition')[0].textContent;
            x = y.map((_, i) => s + (e - s) * i / (y.length - 1));
          }
          if (ax === '2Theta') break;
        }
      }
      if (!x) return;
      out.push({ name: baseName(fileName) + (scans.length > 1 ? ` · scan ${si + 1}` : ''), headers: ['2θ (°)', 'Intensity'], cols: [x, y], source: fileName, named: true });
    });
    if (!out.length) throw new Error('No scans found in XRDML');
    return out;
  }

  // ---------- JCAMP-DX (AFFN / simple XYDATA & XYPOINTS) ----------
  function parseJCAMP(text, fileName) {
    const get = k => { const m = text.match(new RegExp('##' + k + '=\\s*([^\\r\\n]*)', 'i')); return m ? m[1].trim() : null; };
    const title = get('TITLE') || baseName(fileName);
    const xf = parseFloat(get('XFACTOR')) || 1, yf = parseFloat(get('YFACTOR')) || 1;
    const firstx = parseFloat(get('FIRSTX')), lastx = parseFloat(get('LASTX')), npts = parseInt(get('NPOINTS'));
    const yunits = (get('YUNITS') || '').toUpperCase();
    const x = [], y = [];
    const lines = text.split(/\r?\n/);
    let mode = null;
    for (const l of lines) {
      if (/^##XYDATA=/i.test(l)) { mode = 'xy'; continue; }
      if (/^##(XYPOINTS|PEAK TABLE)=/i.test(l)) { mode = 'pts'; continue; }
      if (/^##/.test(l)) { if (mode) mode = /^##END/i.test(l) ? null : mode; if (/^##END/i.test(l)) break; continue; }
      if (!mode) continue;
      if (mode === 'xy') {
        const t = l.trim().replace(/([0-9])([+-])/g, '$1 $2').split(/[\s,]+/).filter(Boolean).map(Number);
        if (t.length < 2 || t.some(isNaN)) { if (l.trim()) throw new Error('Compressed JCAMP (SQZ/DIF) not supported — export as CSV/AFFN'); continue; }
        const x0 = t[0] * xf; for (let i = 1; i < t.length; i++) { x.push(x0); y.push(t[i] * yf); }
      } else {
        const pts = l.trim().split(/[;\s]+/).filter(Boolean);
        pts.forEach(p => { const [a, b] = p.split(',').map(Number); if (!isNaN(a) && !isNaN(b)) { x.push(a * xf); y.push(b * yf); } });
      }
    }
    // fix x spacing for XYDATA lines with multiple y values
    if (x.length && Number.isFinite(firstx) && Number.isFinite(lastx)) {
      const n = Number.isFinite(npts) ? npts : x.length;
      for (let i = 0; i < x.length; i++) x[i] = firstx + (lastx - firstx) * i / (n - 1);
    }
    if (x.length < 3) throw new Error('No data in JCAMP file');
    return [{ name: title, headers: [get('XUNITS') || 'X', get('YUNITS') || 'Y'], cols: [x, y], source: fileName, named: true,
      yLabel: yunits.includes('TRANS') ? '%Transmittance' : yunits.includes('ABS') ? 'Absorbance (a.u.)' : null }];
  }

  // ---------- Excel / ODS ----------
  function parseExcel(buf, fileName) {
    if (typeof XLSX === 'undefined') throw new Error('Excel reader not loaded');
    const wb = XLSX.read(buf, { type: 'array' });
    const out = [];
    wb.SheetNames.forEach(sn => {
      const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sn], { FS: '\t', blankrows: false });
      try {
        const ds = parseDelimited(csv, wb.SheetNames.length > 1 ? `${baseName(fileName)} · ${sn}.x` : fileName);
        ds.forEach(d => (d.source = fileName)); out.push(...ds);
      } catch (e) { /* skip empty sheets */ }
    });
    if (!out.length) throw new Error('No numeric data in workbook');
    return out;
  }

  async function parseFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['xlsx', 'xls', 'ods', 'xlsm'].includes(ext)) return parseExcel(await file.arrayBuffer(), file.name);
    const text = await file.text();
    return parseText(text, file.name);
  }
  function parseText(text, name = 'Pasted data') {
    if (/<xrdMeasurements|\.xrdml/i.test(text.slice(0, 2000)) || /<dataPoints>/.test(text)) return parseXRDML(text, name);
    if (/^\s*##(TITLE|JCAMP)/im.test(text.slice(0, 500))) return parseJCAMP(text, name);
    return parseDelimited(text, name);
  }
  return { parseFile, parseText, sortXY };
})();
