// Extension side of the Meet tab: the hidden tracking frame, the floating button and the shortcuts.
(() => {
  if (window.top !== window) return;
  const M = globalThis.__MCM__;
  const origin = new URL(chrome.runtime.getURL('')).origin;
  const page = (m) => window.postMessage({ mcm: 'to-page', ...m }, location.origin);
  const alive = () => !!(chrome.runtime && chrome.runtime.id);
  const save = (o) => { if (alive()) chrome.storage.local.set(o).catch(() => {}); };
  let settings = { gestures: true, vanish: true, hold: 1, back: 0, off: [] };
  let camera = false, plate = false, engine = 'off', engineWhy = '', phase = 'idle', capStage = null;

  const whenBody = (fn) => { if (document.body) fn(); else new MutationObserver((_, o) => { if (document.body) { o.disconnect(); fn(); } }).observe(document.documentElement || document, { childList: true, subtree: true }); };

  // --- tracking frame
  let frame, up = false, waiting = null;
  const plug = () => { if (up && waiting) { frame.contentWindow.postMessage('mcm-port', origin, [waiting]); waiting = null; } };
  const openEngine = (port) => {
    waiting = port;
    if (frame) return plug();
    whenBody(() => {
      frame = document.createElement('iframe');
      frame.src = chrome.runtime.getURL('engine/engine.html');
      frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;border:0;opacity:0;pointer-events:none;z-index:-1';
      document.documentElement.append(frame);
    });
  };

  window.addEventListener('message', (e) => {
    if (frame && e.source === frame.contentWindow && e.data === 'mcm-engine-up') { up = true; plug(); return; }
    if (e.source !== window || !e.data) return;
    if (e.data.mcm === 'engine' && e.ports[0]) openEngine(e.ports[0]);
    else if (e.data.mcm === 'to-ui') hear(e.data.m);
  });

  // --- interface
  const h = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const k in props) { if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else if (k in n && k !== 'role') n[k] = props[k]; else n.setAttribute(k, props[k]); } n.append(...kids); return n; };
  const host = h('main-character-mode'); host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;left:0;top:0';
  const root = host.attachShadow({ mode: 'closed' });
  const css = new CSSStyleSheet();
  css.replaceSync(`
    :host{--ink:#14213d;--soft:#55607a;--line:#dbe0ea;--blue:#2447d8;--gold:#f5b700}
    *{box-sizing:border-box;margin:0;font-family:"Google Sans Text","Google Sans",Roboto,system-ui,sans-serif}
    [hidden]{display:none!important}
    button,select{font:inherit;color:inherit;cursor:pointer}
    :focus-visible{outline:3px solid var(--gold);outline-offset:2px}
    .fab{position:fixed;width:56px;height:56px;border:0;border-radius:50%;background:#fff;padding:0;touch-action:none;box-shadow:0 2px 10px rgba(0,0,0,.35)}
    .fab svg{display:block;position:absolute;inset:0}.fab.off .mk{opacity:.45}
    .ring{fill:none;stroke:var(--blue);stroke-width:4;stroke-linecap:round;transform:rotate(-90deg);transform-origin:28px 28px;transition:stroke-dashoffset .09s linear}
    .tag{position:fixed;background:rgba(20,33,61,.94);color:#fff;border-radius:8px;padding:6px 11px;font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none}
    .panel{position:fixed;width:336px;max-height:min(700px,calc(100vh - 24px));display:flex;flex-direction:column;overflow:hidden;background:#fff;color:var(--ink);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.42);font-size:14px;line-height:1.35}
    header{display:flex;align-items:center;justify-content:space-between;padding:12px 8px 0 18px}
    h2{font-size:16px;font-weight:700;letter-spacing:-.01em}
    .x{border:0;background:none;width:40px;height:40px;font-size:22px;line-height:1;border-radius:50%;color:var(--soft)}.x:hover{background:#eef1f6}
    .body{overflow:auto;padding:0 18px 16px;scrollbar-width:thin}
    .status{display:flex;gap:8px;align-items:baseline;color:var(--soft);padding-bottom:12px}
    .status::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--dot,#a9b3c6)}
    .bg{width:100%;border:1px solid var(--blue);background:var(--blue);color:#fff;border-radius:8px;padding:10px;font-weight:600}
    .bg.done,.row button{border:1px solid #b6bfd0;background:#fff;color:var(--ink)}.bg.done:hover,.row button:hover{border-color:var(--ink)}
    ul{list-style:none;padding:0;margin:10px -18px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
    .pw{display:grid;grid-template-columns:42px 1fr auto;gap:12px;align-items:center;width:100%;text-align:left;border:0;background:none;padding:6px 18px}
    .pw:hover{background:#f3f5fa}.pw.on{background:#e6ecff}.pw:focus-visible{outline-offset:-3px}
    .pw b{display:block;font-size:14px;font-weight:600}.pw small{font-size:12.5px;display:block;color:var(--soft)}
    kbd{color:var(--soft);font-size:12px;font-weight:600;border:1px solid var(--line);border-radius:5px;padding:1px 7px}
    label{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:36px;cursor:pointer}
    select{border:1px solid #b6bfd0;border-radius:7px;background:#fff;padding:5px 8px}
    input{appearance:none;flex:none;margin:0;width:36px;height:22px;border-radius:11px;background:#a9b3c6;position:relative;cursor:pointer;transition:background .15s}
    input::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
    input:checked{background:var(--blue)}input:checked::after{transform:translateX(14px)}
    .keys{font-size:12.5px;color:var(--soft);padding:8px 0}
    .row{display:flex;gap:8px;margin-top:4px}.row button{flex:1;border-radius:8px;padding:9px;font-weight:600}
    .toast{position:fixed;left:50%;top:22px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;width:max-content;max-width:min(480px,90vw);background:#14213d;color:#fff;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.4);padding:12px 16px;font-size:14px;line-height:1.4}
    .toast button{flex:none;border:0;background:#fff;color:var(--ink);border-radius:7px;padding:7px 12px;font-weight:600}
    .card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,92vw);background:#fff;color:var(--ink);border-radius:16px;padding:30px;text-align:center;font-size:15px;line-height:1.45;box-shadow:0 18px 60px rgba(0,0,0,.55)}
    .card strong{display:block;font-size:24px;line-height:1.2;margin-bottom:8px}.card .n{font-size:88px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
    .card .row{margin-top:20px}
    @media(prefers-reduced-motion:reduce){*{transition:none!important}}`);
  root.adoptedStyleSheets = [css];

  const s = M.svg;
  const ring = s('circle', { cx: 28, cy: 28, r: 25.5, class: 'ring', pathLength: 100, 'stroke-dasharray': '100 100', 'stroke-dashoffset': 100, visibility: 'hidden' });
  const fab = h('button', { className: 'fab off', title: 'Main Character Mode (Alt+Shift+M)' }, s('svg', { viewBox: '0 0 56 56', width: 56, height: 56 },
    s('g', { class: 'mk' }, s('circle', { cx: 28, cy: 28, r: 21, fill: '#f5b700' }),
      s('path', { d: 'M13.500 24.500 Q20.500 20 28 24 Q35.500 20 42.500 24.500 Q42.500 35 35 35 Q30.500 35 28 30 Q25.500 35 21 35 Q13.500 35 13.500 24.500 Z', fill: '#14213d' }),
      s('path', { d: 'M17.500 26.500 L25 28.300 L20.800 31.200 Z M38.500 26.500 L31 28.300 L35.200 31.200 Z', fill: '#fff' })), ring));
  const tag = h('div', { className: 'tag', hidden: true });
  const charge = (id, v) => { const p = id && M.POWERS.find((q) => q.id === id); ring.setAttribute('visibility', p ? 'visible' : 'hidden'); ring.setAttribute('stroke-dashoffset', 100 - v * 100); tag.hidden = !p; if (p) { tag.textContent = p.name; tag.style.top = pos.y + 14 + 'px'; if (pos.x > innerWidth / 2) { tag.style.left = 'auto'; tag.style.right = innerWidth - pos.x + 8 + 'px'; } else { tag.style.right = 'auto'; tag.style.left = pos.x + 66 + 'px'; } if (!panel.hidden) tag.hidden = true; } };
  fab.setAttribute('aria-label', 'Main Character Mode powers'); fab.setAttribute('aria-expanded', 'false');
  const status = h('p', { className: 'status', role: 'status' });
  const bg = h('button', { className: 'bg', onclick: () => page({ do: 'capture' }) }, 'Capture clean background');
  const items = M.POWERS.map((p, i) => h('button', { className: 'pw', onclick: () => page({ do: 'cast', id: p.id }) }, M.art(p.id, 42), h('span', {}, h('b', {}, p.name), h('small', {}, p.gesture)), h('kbd', {}, String(i + 1))));
  const check = (key, text) => { const c = h('input', { type: 'checkbox', onchange: () => { settings[key] = c.checked; push(); } }); c.sync = () => { c.checked = settings[key]; }; checks.push(c); return h('label', {}, text, c); };
  const pick = (key, text, opts) => { const c = h('select', { onchange: () => { settings[key] = +c.value; push(); } }, ...opts.map(([v, t]) => h('option', { value: v }, t))); c.sync = () => { c.value = settings[key]; }; checks.push(c); return h('label', {}, text, c); };
  const checks = [];
  const panel = h('section', { className: 'panel', hidden: true, 'aria-label': 'Main Character Mode' },
    h('header', {}, h('h2', {}, 'Main Character Mode'), h('button', { className: 'x', 'aria-label': 'Close', onclick: () => toggle(false) }, '\u00d7')),
    h('div', { className: 'body' }, status, bg, h('ul', {}, ...items.map((b) => h('li', {}, b))),
      check('gestures', 'Respond to hand gestures'), check('vanish', 'Vanish after each power'),
      pick('back', 'Come back', [[0, 'When I use a power'], [3, 'After 3 seconds'], [6, 'After 6 seconds'], [12, 'After 12 seconds']]),
      pick('hold', 'Gesture hold', [[0.7, 'Quick'], [1, 'Normal'], [1.6, 'Deliberate']]),
      h('p', { className: 'keys' }, 'Alt+Shift with 1 to 8 plays a power, B captures the background, 0 returns your normal camera, M opens this panel.'),
      h('div', { className: 'row' }, h('button', { onclick: () => page({ do: 'reset' }) }, 'Back to normal'), h('button', { onclick: () => alive() ? chrome.runtime.sendMessage('practice') : toast('The extension was updated. Reload this page.') }, 'Practice page'))));
  const toastBox = h('div', { className: 'toast', role: 'status', hidden: true });
  const card = h('div', { className: 'card', role: 'status', hidden: true });
  root.append(fab, tag, panel, toastBox, card);

  let toastT;
  const toast = (text, need) => {
    toastBox.replaceChildren(text); if (need === 'plate') toastBox.append(h('button', { onclick: () => { toastBox.hidden = true; page({ do: 'capture' }); } }, 'Capture now'));
    toastBox.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastBox.hidden = true; }, need ? 7000 : 5000);
  };
  const showCap = (m) => {
    capStage = m.stage;
    const btn = (t, d) => h('button', { onclick: () => page({ do: d }) }, t);
    if (m.stage === 'done' || m.stage === 'cancelled') { card.hidden = true; if (m.stage === 'done') toast('Background captured. Step back in and try a power.'); return; }
    card.hidden = false;
    if (m.stage === 'count') card.replaceChildren(h('strong', {}, 'Step out of the picture'), h('div', { className: 'n' }, String(m.left)), h('div', { className: 'row' }, btn('Cancel', 'capture-cancel')));
    if (m.stage === 'wait') card.replaceChildren(h('strong', {}, m.slow ? 'Still seeing someone' : 'Waiting for an empty room'), m.slow ? 'Something in the picture looks like a person. Move further out, or capture it as it is.' : 'Stay out of view. This takes the picture by itself.', h('div', { className: 'row' }, btn('Cancel', 'capture-cancel'), btn('Capture it as it is', 'capture-anyway')));
    if (m.stage === 'shoot') card.replaceChildren(h('strong', {}, 'Hold on, capturing'));
  };

  const paint = () => {
    fab.classList.toggle('off', !camera);
    status.textContent = !camera ? 'Turn your camera on to use your powers.' : engine === 'error' ? engineWhy : engine !== 'ready' ? 'Loading hand tracking. Buttons already work.' : phase === 'gone' ? 'You have vanished. Use any power to come back.' : settings.gestures ? plate ? 'Ready. Make a gesture or pick a power.' : 'Ready. Capturing an empty room makes the vanish sharper.' : 'Ready. Gestures are off, so pick a power.';
    bg.textContent = plate ? 'Capture background again' : 'Capture clean background'; bg.classList.toggle('done', plate);
    status.style.setProperty('--dot', !camera ? '#a9b3c6' : engine === 'error' ? '#e5372b' : engine === 'ready' ? '#1fa855' : '#f5b700');
    checks.forEach((c) => c.sync());
  };
  const hear = (m) => {
    if (m.type === 'charge') return charge(m.id, m.v);
    if (m.type === 'engine') { engine = m.state; engineWhy = m.why || ''; }
    else if (m.type === 'camera') { camera = m.on; if (m.on) plate = !!m.plate; else { card.hidden = true; phase = 'idle'; } if (m.on) push(); }
    else if (m.type === 'plate') plate = m.ok;
    else if (m.type === 'capture') showCap(m);
    else if (m.type === 'toast') toast(m.text, m.need);
    else if (m.type === 'phase') { phase = m.phase; items.forEach((b, i) => b.classList.toggle('on', M.POWERS[i].id === m.power && phase !== 'gone')); }
    paint();
  };
  const push = () => { page({ do: 'settings', settings }); save({ settings }); paint(); };

  // --- floating button: drag to move, click to open
  let pos = { x: 20, y: innerHeight - 170 };
  const place = () => {
    pos.x = Math.min(Math.max(6, pos.x), innerWidth - 64); pos.y = Math.min(Math.max(6, pos.y), innerHeight - 64);
    fab.style.left = pos.x + 'px'; fab.style.top = pos.y + 'px';
    if (panel.hidden) return;
    const H = panel.offsetHeight, left = pos.x + 66 + 336 < innerWidth ? pos.x + 66 : pos.x - 346;
    panel.style.left = Math.max(6, left) + 'px'; panel.style.top = Math.min(Math.max(12, pos.y + 58 - H), Math.max(12, innerHeight - H - 12)) + 'px';
  };
  const toggle = (on = panel.hidden) => { panel.hidden = !on; fab.setAttribute('aria-expanded', String(on)); place(); };
  let drag = null;
  fab.addEventListener('pointerdown', (e) => { drag = { x: e.clientX - pos.x, y: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false }; fab.setPointerCapture(e.pointerId); });
  fab.addEventListener('pointermove', (e) => { if (!drag) return; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true; if (drag.moved) { pos = { x: e.clientX - drag.x, y: e.clientY - drag.y }; place(); } });
  fab.addEventListener('pointerup', () => { if (drag && drag.moved) { save({ pos }); fab.dataset.dragged = '1'; } drag = null; });
  fab.addEventListener('click', () => { if (fab.dataset.dragged) { delete fab.dataset.dragged; return; } toggle(); });
  addEventListener('resize', place);

  addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) { if (e.key === 'Escape' && capStage && !card.hidden) page({ do: 'capture-cancel' }); return; }
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    const act = n && n[1] === '0' ? () => page({ do: 'reset' }) : n && +n[1] <= 8 ? () => page({ do: 'cast', id: M.POWERS[n[1] - 1].id }) : e.code === 'KeyB' ? () => page({ do: 'capture' }) : e.code === 'KeyM' ? () => toggle() : null;
    if (!act) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) act();
  }, true);

  whenBody(async () => {
    document.documentElement.append(host); place(); paint();
    try { const o = await chrome.storage.local.get(['settings', 'pos']); if (o.settings) Object.assign(settings, o.settings); if (o.pos) pos = o.pos; } catch {}
    chrome.storage.onChanged.addListener((c) => { if (c.settings && c.settings.newValue) { Object.assign(settings, c.settings.newValue); page({ do: 'settings', settings }); paint(); } });
    page({ do: 'settings', settings }); page({ do: 'hello' }); place(); paint();
  });
})();
