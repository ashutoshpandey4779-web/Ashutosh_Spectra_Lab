/* Ashutosh Spectra Lab — builds the Plotly figure from a project */
const PlotBuilder = (() => {
  const PALETTES = {
    'Origin classic': ['#0000ff', '#ff0000', '#008000', '#ff00ff', '#000000', '#00b5c8', '#a05000', '#808000', '#7b00b4', '#ff8000'],
    'Origin black first': ['#000000', '#e41a1c', '#1f4ef0', '#00a000', '#ff00ff', '#00b5c8', '#a05000', '#808000', '#7b00b4', '#ff8000'],
    'Vivid': ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'],
    'Nature': ['#e64b35', '#4dbbd5', '#00a087', '#3c5488', '#f39b7f', '#8491b4', '#91d1c2', '#dc0000', '#7e6148', '#b09c85'],
    'Viridis': ['#440154', '#482878', '#3e4989', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'],
    'Monochrome': ['#000000', '#333333', '#555555', '#777777', '#999999', '#222222', '#444444', '#666666', '#888888', '#aaaaaa'],
  };
  const FONTS = ['Arial', 'Times New Roman', 'Helvetica', 'Calibri', 'Georgia', 'Verdana', 'Courier New', 'Inter'];
  const SYMBOLS = [['circle', '● Circle'], ['square', '■ Square'], ['diamond', '◆ Diamond'], ['triangle-up', '▲ Triangle'], ['triangle-down', '▼ Triangle down'], ['cross', '✚ Cross'], ['x', '✖ X'], ['star', '★ Star'], ['circle-open', '○ Open circle'], ['square-open', '□ Open square']];

  function defaults(mode) {
    const x = mode === 'XRD';
    return {
      style: { title: '', font: 'Arial', fontSize: 16, axisTitleSize: 20, titleSize: 22, lineWidth: 1.5, dash: 'solid', markers: false, markerSize: 5,
        bg: '#ffffff', paper: '#ffffff', textColor: '#000000', frame: true, ticks: 'inside', grid: false, gridColor: '#e5e5e5',
        legend: true, legendPos: 'tl', legendBox: true, directLabels: false, axisWidth: 1.5, spikes: false },
      axes: { xLabel: x ? '2θ (degree)' : 'Wavenumber (cm⁻¹)', yLabel: x ? 'Intensity (a.u.)' : '%Transmittance', y2Label: '',
        xMin: '', xMax: '', yMin: '', yMax: '', reverseX: false, hideYTicks: false, logY: false, xDtick: '', minorTicks: true,
        yNticks: 5, xFormat: '', yFormat: '' },
      process: { convert: 'none', smooth: 'none', smoothW: 7, baseline: 'none', normalize: 'none', derivative: false, scale: 1,
        layout: 'overlay', offset: 100, panelGap: 0, altY: true, panelYTitles: true, topXLabels: true },
      peaks: { on: false, prominence: x ? 8 : 5, minDist: x ? 0.5 : 20, dips: !x, labels: true, markers: true, decimals: x ? 2 : 0,
        arrows: false, labelSize: 12, lambda: 1.5406, K: 0.9, maxPeaks: 30 },
      export: { width: 1400, height: 1000, scale: 3, transparent: false, name: '' },
      markStyle: { color: '#ff00ff', width: 1.5, dash: 'solid', fontSize: 14 },
    };
  }
  // fill in keys added in newer versions
  function upgrade(settings, mode) {
    const d = defaults(mode);
    for (const g in d) { settings[g] = settings[g] || {}; for (const k in d[g]) if (!(k in settings[g])) settings[g][k] = d[g][k]; }
    return settings;
  }

  const legendXY = (pos, top = 1, bottom = 0) => {
    const t = top - 0.012, b = bottom + 0.012;
    return {
      tr: { x: 0.99, y: t, xanchor: 'right', yanchor: 'top' }, tl: { x: 0.01, y: t, xanchor: 'left', yanchor: 'top' },
      br: { x: 0.99, y: b, xanchor: 'right', yanchor: 'bottom' }, bl: { x: 0.01, y: b, xanchor: 'left', yanchor: 'bottom' },
      out: { x: 1.02, y: top, xanchor: 'left', yanchor: 'top' }, top: { x: 0.5, y: 1.02, xanchor: 'center', yanchor: 'bottom', orientation: 'h' },
    }[pos] || {};
  };
  const ax_ = (c, i) => (i === 0 ? c : c + (i + 1)); // 'x','x2'... / 'y','y2'...

  /** returns {data, layout} */
  function build(project, opts = {}) {
    const S = project.settings, st = S.style, ax = S.axes, pr = S.process, pk = S.peaks;
    const vis = project.samples.filter(s => s.visible);
    const n = vis.length;
    const panels = pr.layout === 'panels' && n > 1;
    const offsetMode = pr.layout === 'offset' && !panels;
    const data = [], annotations = [], shapes = [], ext = {};
    const font = { family: st.font, size: st.fontSize, color: st.textColor };
    const tfont = { family: st.font, size: st.axisTitleSize, color: st.textColor };
    const num = v => (v === '' || v === null || v === undefined || isNaN(+v) ? null : +v);

    const proc = vis.map(s => {
      let y = Proc.processY(s, pr, project.mode);
      const sc = s.yScale ?? 1, sh = s.yShift ?? 0;
      if (sc !== 1 || sh) y = y.map(v => v * sc + sh);
      return { s, y };
    });
    let globalRange = 0;
    proc.forEach(p => { globalRange = Math.max(globalRange, Proc.max(p.y) - Proc.min(p.y)); });
    const step = offsetMode ? (pr.offset / 100) * (globalRange || 1) : 0;
    const rightUsed = !panels && !offsetMode && vis.some(s => s.side === 'right');

    // panel domains: first sample on TOP (reading order, like Origin)
    const gap = panels ? Math.max(0, pr.panelGap || 0) / 100 : 0;
    const h = panels ? (1 - gap * (n - 1)) / n : 1;
    const dom = i => { const top = 1 - i * (h + gap); return [Math.max(0, top - h), Math.min(1, top)]; };
    const panelOf = i => (panels ? i : 0);

    proc.forEach((p, i) => {
      const s = p.s, pi = panelOf(i);
      const xa = ax_('x', pi), ya = panels ? ax_('y', pi) : (rightUsed && s.side === 'right' ? 'y2' : 'y');
      const off = offsetMode ? step * i - Proc.min(p.y) : 0;
      const yy = off ? p.y.map(v => v + off) : p.y;
      ext[ya] = ext[ya] || [Infinity, -Infinity];
      ext[ya][0] = Math.min(ext[ya][0], Proc.min(yy)); ext[ya][1] = Math.max(ext[ya][1], Proc.max(yy));
      const kind = s.kind || (st.markers ? 'linesym' : 'line');
      const lw = s.width || st.lineWidth, dash = s.dash || st.dash, color = s.color;
      const base = { name: s.name, xaxis: xa, yaxis: ya, opacity: s.opacity ?? 1, legend: panels ? ax_('legend', pi) : 'legend',
        hovertemplate: `<b>${escapeHtml(s.name)}</b><br>x=%{x:.5g}<br>y=%{customdata:.5g}<extra></extra>` };
      if (kind === 'sticks') {
        const bx = [], by = [], cd = [], b0 = off + (Proc.min(p.y) > 0 ? 0 : Proc.min(p.y));
        s.x.forEach((xv, k) => { bx.push(xv, xv, null); by.push(b0, yy[k], null); cd.push(p.y[k], p.y[k], null); });
        data.push({ ...base, type: 'scatter', mode: 'lines', x: bx, y: by, customdata: cd, line: { color, width: lw } });
      } else {
        const tr = { ...base, type: s.x.length > 4000 && kind !== 'area' ? 'scattergl' : 'scatter', x: s.x, y: yy, customdata: p.y,
          mode: kind === 'scatter' ? 'markers' : kind === 'linesym' ? 'lines+markers' : 'lines',
          line: { color, width: lw, dash, shape: s.spline ? 'spline' : 'linear' },
          marker: { size: s.symbolSize || st.markerSize, color, symbol: s.symbol || 'circle' } };
        if (kind === 'area') { tr.fill = off ? 'tonexty' : 'tozeroy'; tr.fillcolor = hexA(color, 0.25); }
        if (s.e && s.e.length) tr.error_y = { type: 'data', array: s.e, visible: true, color, thickness: 1, width: 3 };
        if (kind === 'area' && off) data.push({ type: 'scatter', x: [s.x[0], s.x[s.x.length - 1]], y: [off + Proc.min(p.y), off + Proc.min(p.y)], xaxis: xa, yaxis: ya, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' });
        data.push(tr);
      }
      if (st.directLabels && !panels) {
        const k = ax.reverseX ? 0 : s.x.length - 1;
        annotations.push({ x: s.x[k], y: yy[k], xref: xa, yref: ya, text: escapeHtml(s.name), showarrow: false, xanchor: ax.reverseX ? 'right' : 'left',
          xshift: ax.reverseX ? -6 : 6, font: { ...font, color, size: st.fontSize - 2 } });
      }
      if (pk.on) {
        const found = Proc.findPeaks(s.x, p.y, pk);
        if (opts.peaks) opts.peaks[s.id] = found;
        const labels = (project.peakLabels || {})[s.id] || {};
        const hidden = (project.peakHidden || {})[s.id] || {};
        const pos = (project.peakPos || {})[s.id] || {};
        const shown = found.filter(f => !hidden[f.x.toFixed(3)]);
        if (pk.markers) data.push({ type: 'scatter', mode: 'markers', x: shown.map(f => f.x), y: shown.map(f => f.y + off), xaxis: xa, yaxis: ya, showlegend: false, hoverinfo: 'skip',
          marker: { symbol: pk.dips ? 'triangle-up' : 'triangle-down', size: 8, color } });
        if (pk.labels) shown.forEach(f => {
          const key = f.x.toFixed(3), custom = labels[key], ps = pos[key];
          const a = { name: `peak|${s.id}|${key}`, x: f.x, y: f.y + off, xref: xa, yref: ya, text: escapeHtml(custom || f.x.toFixed(pk.decimals)),
            showarrow: pk.arrows, arrowhead: 0, arrowcolor: color, ax: 0, ay: pk.dips ? 26 : -26,
            yshift: pk.arrows ? 0 : (pk.dips ? -12 : 12), textangle: pk.arrows ? 0 : -90,
            xanchor: 'center', yanchor: pk.arrows ? 'auto' : (pk.dips ? 'top' : 'bottom'),
            font: { family: st.font, size: pk.labelSize, color } };
          if (ps) { a.x = ps.x; a.y = ps.y; a.yshift = 0; if (ps.ax !== undefined) { a.ax = ps.ax; a.ay = ps.ay; } }
          annotations.push(a);
        });
      }
    });

    // ---------- X range ----------
    let xr = [num(ax.xMin), num(ax.xMax)];
    if ((xr[0] === null || xr[1] === null) && proc.length) {
      const xs = proc.flatMap(p => [p.s.x[0], p.s.x[p.s.x.length - 1]]);
      xr = [xr[0] ?? Math.min(...xs), xr[1] ?? Math.max(...xs)];
    }
    if (ax.reverseX) xr = [xr[1], xr[0]];

    const axisBase = {
      showline: true, linecolor: st.textColor, linewidth: st.axisWidth, mirror: st.frame ? 'ticks' : false,
      ticks: st.ticks, ticklen: 7, tickwidth: st.axisWidth, tickcolor: st.textColor,
      showgrid: st.grid, gridcolor: st.gridColor, zeroline: false, tickfont: font,
      minor: ax.minorTicks ? { ticks: st.ticks, ticklen: 4, tickcolor: st.textColor, showgrid: false } : undefined,
      showspikes: st.spikes, spikemode: 'across', spikethickness: 1, spikecolor: '#888', spikedash: 'dot',
    };
    const legendCommon = { font, bgcolor: st.legendBox ? st.bg : 'rgba(0,0,0,0)', bordercolor: st.textColor, borderwidth: st.legendBox ? 1 : 0, tracegroupgap: 2 };
    const yRange = (num(ax.yMin) !== null && num(ax.yMax) !== null) ? [num(ax.yMin), num(ax.yMax)] : undefined;
    const autoR = k => {
      if (yRange || ax.logY || !ext[k]) return {};
      const [lo, hi] = ext[k], span = (hi - lo) || 1, lab = pk.on && pk.labels ? 0.16 : 0;
      return { range: [lo - span * (0.05 + (pk.dips ? lab : 0)), hi + span * (0.07 + (pk.dips ? 0 : lab))], autorange: false };
    };
    const yBase = { ...axisBase, showticklabels: !ax.hideYTicks, type: ax.logY ? 'log' : 'linear', range: yRange, autorange: yRange ? false : true,
      nticks: +ax.yNticks || undefined, tickformat: ax.yFormat || undefined, automargin: true };
    const xBase = { ...axisBase, range: xr, autorange: false, dtick: num(ax.xDtick) || undefined, tickformat: ax.xFormat || undefined, automargin: true };

    const layout = {
      font, paper_bgcolor: st.paper, plot_bgcolor: st.bg,
      title: st.title ? { text: st.title, font: { ...font, size: st.titleSize }, x: 0.5, xanchor: 'center' } : undefined,
      margin: { l: 80, r: (st.legend && st.legendPos === 'out' && !panels) ? 170 : (st.directLabels || rightUsed || (panels && pr.altY) ? 90 : 30),
        t: (st.title ? 60 : 24) + (panels && pr.topXLabels ? 40 : 0) + (st.legend && st.legendPos === 'top' && !panels ? 30 : 0), b: 70 },
      showlegend: st.legend && n > 0,
      annotations, shapes, hovermode: 'closest', dragmode: opts.dragmode || 'zoom',
      uirevision: project.id, editrevision: project.id,
      newshape: { line: { color: S.markStyle.color, width: S.markStyle.width, dash: S.markStyle.dash }, fillcolor: 'rgba(0,0,0,0)', opacity: 1, layer: 'above' },
    };

    if (panels) {
      proc.forEach((p, i) => {
        const [lo, hi] = dom(i), yk = ax_('y', i), xk = ax_('x', i);
        const right = pr.altY && i % 2 === 1, isTop = i === 0, isBottom = i === n - 1;
        layout[ax_('xaxis', i)] = { ...xBase, anchor: yk, matches: i ? 'x' : undefined,
          showticklabels: isBottom || (isTop && pr.topXLabels), side: isTop && pr.topXLabels ? 'top' : 'bottom',
          title: isBottom ? { text: ax.xLabel, font: tfont, standoff: 10 } : undefined };
        layout[ax_('yaxis', i)] = { ...yBase, ...autoR(yk), domain: [lo, hi], anchor: xk, side: right ? 'right' : 'left',
          title: pr.panelYTitles ? { text: ax.yLabel, font: tfont, standoff: 8 } : undefined };
        layout[ax_('legend', i)] = { ...legendCommon, ...legendXY(st.legendPos === 'tr' || st.legendPos === 'br' ? (st.legendPos === 'br' ? 'br' : 'tr') : (st.legendPos === 'bl' ? 'bl' : 'tl'), hi, lo), visible: st.legend };
      });
      if (!pr.panelYTitles) annotations.push({ xref: 'paper', yref: 'paper', x: -0.075, y: 0.5, text: ax.yLabel, textangle: -90, showarrow: false, font: tfont, xanchor: 'center' });
    } else {
      layout.xaxis = { ...xBase, title: { text: ax.xLabel, font: tfont, standoff: 10 } };
      layout.yaxis = { ...yBase, ...autoR('y'), title: { text: ax.yLabel, font: tfont, standoff: 8 } };
      if (rightUsed) layout.yaxis2 = { ...yBase, ...autoR('y2'), overlaying: 'y', side: 'right', mirror: false, title: { text: ax.y2Label || ax.yLabel, font: tfont, standoff: 8 } };
      layout.legend = { ...legendCommon, ...legendXY(st.legendPos) };
    }

    // ---------- user marks ----------
    const nP = panels ? n : 1;
    const yDomRef = k => (ax_('y', k) + ' domain');
    (project.marks || []).forEach(m => {
      const color = m.color, line = { color, width: m.width ?? 1.5, dash: m.dash || 'solid' };
      const lfont = { family: st.font, size: m.fontSize || 14, color: m.labelColor || st.textColor };
      const scope = m.panel === 'all' || m.panel === undefined ? [...Array(nP).keys()] : [Math.min(+m.panel, nP - 1)];
      const label = (k, x, anchorX = 'left') => m.label && annotations.push({ x, xref: 'x', yref: panels ? yDomRef(k) : 'paper',
        y: m.labelPos === 'top' ? 0.97 : 0.03, yanchor: m.labelPos === 'top' ? 'top' : 'bottom', xanchor: anchorX, xshift: anchorX === 'left' ? 4 : 0,
        text: escapeHtml(m.label).replace(/\n/g, '<br>'), showarrow: false, align: 'left', font: lfont });
      if (m.type === 'vline' || m.type === 'region') {
        const isAll = m.panel === 'all' || !panels;
        const shp = { name: 'mark|' + m.id, xref: 'x', layer: m.type === 'region' ? 'below' : 'above' };
        if (isAll) Object.assign(shp, { yref: 'paper', y0: 0, y1: 1 }); else Object.assign(shp, { yref: yDomRef(scope[0]), y0: 0, y1: 1 });
        if (m.type === 'vline') shapes.push({ ...shp, type: 'line', x0: m.x, x1: m.x, line });
        else shapes.push({ ...shp, type: 'rect', x0: m.x, x1: m.x2, fillcolor: color, opacity: m.opacity ?? 0.18, line: { width: 0 } });
        scope.forEach(k => label(k, m.type === 'region' ? (m.x + m.x2) / 2 : m.x, m.type === 'region' ? 'center' : 'left'));
      } else if (m.type === 'hline') {
        const k = scope[0], yr = panels ? ax_('y', k) : 'y';
        shapes.push({ name: 'mark|' + m.id, type: 'line', xref: 'paper', x0: 0, x1: 1, yref: yr, y0: m.y, y1: m.y, line });
        if (m.label) annotations.push({ xref: 'paper', x: 0.99, xanchor: 'right', yref: yr, y: m.y, yanchor: 'bottom', text: escapeHtml(m.label), showarrow: false, font: lfont });
      } else if (m.type === 'text' || m.type === 'arrow') {
        const k = scope[0];
        annotations.push({ name: 'mark|' + m.id, x: m.x, y: m.y, xref: ax_('x', panels ? k : 0), yref: panels ? ax_('y', k) : 'y',
          text: escapeHtml(m.label || (m.type === 'text' ? 'Text' : '')).replace(/\n/g, '<br>'), showarrow: m.type === 'arrow',
          ax: m.ax ?? -50, ay: m.ay ?? -50, arrowhead: 2, arrowsize: 1.2, arrowwidth: m.width ?? 1.5, arrowcolor: color,
          font: { ...lfont, color: m.labelColor || color }, align: 'left',
          bgcolor: m.box ? 'rgba(255,255,255,0.9)' : undefined, bordercolor: m.box ? color : undefined, borderwidth: m.box ? 1 : 0, borderpad: 3 });
      }
    });
    (project.drawn || []).forEach(d => shapes.push({ ...d, name: 'drawn' }));
    return { data, layout };
  }

  function hexA(hex, a) { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex; }
  function escapeHtml(s) {
    // allow simple formatting tags users type in labels (sup/sub/b/i/br)
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
      .replace(/&lt;(\/?)(sup|sub|b|i|br)&gt;/g, '<$1$2>');
  }
  return { build, defaults, upgrade, PALETTES, FONTS, SYMBOLS, escapeHtml };
})();
