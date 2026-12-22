// Little drawings of each gesture, built as SVG elements (no markup strings, so any page policy is happy).
(() => {
  const M = (globalThis.__MCM__ = globalThis.__MCM__ || {});
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a, ...kids) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  M.svg = el;
  const INK = '#14213d', SKIN = '#fff';
  // f: [thumb, index, middle, ring, pinky], 0 curled .. 1 straight; fan: degrees between fingers
  const hand = (x, y, s, rot, f, fan = 5, flip = 1) => {
    const lines = [];
    const add = (x1, y1, x2, y2, w) => lines.push([x1, y1, x2, y2, w]);
    [[-9.5, 20], [-3.2, 23], [3.2, 21], [9.3, 16]].forEach(([bx, len], i) => {
      const k = f[i + 1], a = (i - 1.5) * fan * Math.PI / 180, L = 4 + len * k;
      add(bx, -6, bx + Math.sin(a) * L, -6 - Math.cos(a) * L, 6);
    });
    if (f[0] > 0) add(-9, 6, -9 - 13 * f[0], 6 - 12 * f[0], 6.4);
    const g = el('g', { transform: `translate(${x} ${y}) rotate(${rot}) scale(${s * flip} ${s})`, 'stroke-linecap': 'round' });
    const draw = (col, grow) => {
      g.append(el('rect', { x: -12.6 - grow, y: -9 - grow, width: 25.2 + grow * 2, height: 24 + grow * 2, rx: 8, fill: col }));
      g.append(el('line', { x1: 0, y1: 13, x2: 0, y2: 21, stroke: col, 'stroke-width': 15 + grow * 2, 'stroke-linecap': 'butt' }));
      for (const [a, b, c, d, w] of lines) g.append(el('line', { x1: a, y1: b, x2: c, y2: d, stroke: col, 'stroke-width': w + grow * 2 }));
    };
    draw(INK, 1.7); draw(SKIN, 0);
    [-3.2, 3.2].forEach((q, i) => { if (f[i + 1] < 0.5 || f[i + 2] < 0.5) g.append(el('line', { x1: q * 2 - 3.2 * Math.sign(q) , y1: -8, x2: q * 2 - 3.2 * Math.sign(q), y2: -3, stroke: INK, 'stroke-width': 1.5 })); });
    if (f[0] === 0) { g.append(el('line', { x1: -10, y1: 5, x2: 3, y2: 2, stroke: INK, 'stroke-width': 8.8 }), el('line', { x1: -10, y1: 5, x2: 3, y2: 2, stroke: SKIN, 'stroke-width': 5.6 })); }
    return g;
  };
  const head = (x, y, s = 1) => el('g', { transform: `translate(${x} ${y}) scale(${s})`, stroke: INK, 'stroke-width': 1.7, fill: SKIN, 'stroke-linejoin': 'round' },
    el('path', { d: 'M-18 34 C-18 22 -8 21 -6 18 L6 18 C8 21 18 22 18 34 Z' }),
    el('ellipse', { cx: 0, cy: 0, rx: 13, ry: 16.5 }),
    el('circle', { cx: -5, cy: -1, r: 1.5, fill: INK, stroke: 'none' }), el('circle', { cx: 5, cy: -1, r: 1.5, fill: INK, stroke: 'none' }),
    el('path', { d: 'M-4 8 Q0 10.5 4 8', fill: 'none', 'stroke-width': 1.8 }));
  const mark = (d, w = 2) => el('path', { d, fill: 'none', stroke: INK, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const ART = {
    optic: () => [head(24, 32), hand(50, 35, 0.62, 8, [0, 1, 1, 0, 0], 20, 1)],
    mask: () => [hand(18, 34, 0.86, 0, [0, 0, 0, 0, 0], 0, 1), hand(46, 34, 0.86, 0, [0, 0, 0, 0, 0], 0, -1)],
    portal: () => [mark('M42 8.500 A20 20 0 1 0 47 28'), mark('M34.500 9.500 L42.500 8.500 L41 1.500'), hand(45, 47, 0.66, 0, [0, 1, 0, 0, 0], 0, 1)],
    telepath: () => [head(26, 32), hand(51, 41, 0.6, -38, [0, 1, 0, 0, 0], 0, 1)],
    claws: () => [hand(38, 41, 0.82, 12, [0, 1, 1, 1, 0], 9, 1), mark('M4 18 L15 25'), mark('M3 29 L15 34'), mark('M4 41 L15 43')],
    bifrost: () => [head(22, 40, 0.8), hand(48, 27, 0.68, 4, [1, 1, 1, 1, 1], 8, 1)],
    snap: () => [hand(30, 42, 0.86, 6, [0, 0.9, 0.25, 0, 0], 0, 1), mark('M44 14 L51 6 M48 21 L58 17 M49 29 L59 31')],
    rings: () => [hand(17, 38, 0.74, -6, [1, 1, 1, 1, 1], 8, -1), hand(47, 38, 0.74, 6, [1, 1, 1, 1, 1], 8, 1)]
  };
  M.art = (id, size) => el('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true' }, ...ART[id]());
})();
