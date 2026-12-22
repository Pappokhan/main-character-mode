(() => {
  const M = globalThis.__MCM__, $ = (id) => document.getElementById(id);
  let frame, stage, plate = false, engine = 'off', why = '', phase = 'idle', note = '', noteT;
  const tracker = new M.Tracker((port) => {
    frame = document.createElement('iframe'); frame.src = '../engine/engine.html'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:2px;height:2px;border:0;opacity:0;left:0;top:0';
    addEventListener('message', (e) => { if (e.source === frame.contentWindow && e.data === 'mcm-engine-up') frame.contentWindow.postMessage('mcm-port', location.origin, [port]); });
    document.body.append(frame);
  });
  tracker.onstate = (s, w) => { engine = s; why = w || ''; paint(); };

  const rows = M.POWERS.map((p, i) => {
    const b = document.createElement('button'), t = document.createElement('span'), mk = (n, c, x) => { const e = document.createElement(n); e.className = c; e.textContent = x; return e; };
    t.append(mk('strong', '', p.name), mk('span', '', p.gesture), mk('span', 'exit', p.exit));
    b.meter = mk('i', 'meter', ''); b.append(M.art(p.id, 62), t, mk('kbd', '', i + 1));
    b.use = document.createElement('input'); b.use.type = 'checkbox'; b.use.setAttribute('aria-label', `Use the ${p.name} gesture`);
    b.use.onchange = () => { const off = M.settings.off.filter((q) => q !== p.id); if (!b.use.checked) off.push(p.id); set({ off }); };
    b.onclick = () => (stage ? stage.cast(p.id) : say('Turn on the camera first.'));
    const li = document.createElement('li'); li.append(b, b.use, b.meter); b.li = li; $('list').append(li); return b;
  });

  const say = (x) => { note = x; clearTimeout(noteT); noteT = setTimeout(() => { note = ''; paint(); }, 4500); paint(); };
  const paint = () => {
    const c = $('caption'), names = { cast: 'gesture', vanish: 'exit' }, p = stage && stage.power >= 0 ? M.POWERS[stage.power] : null;
    c.hidden = !stage || !$('count').hidden;
    c.textContent = note || (phase === 'gone' ? 'You have vanished. Use any power to come back.' : p && names[phase] ? p.name : engine === 'error' ? why : engine !== 'ready' ? 'Loading hand tracking. You can click powers already.' : !plate ? 'Ready. Capturing an empty room makes the vanish sharper.' : 'Ready. Try a gesture.');
    c.style.setProperty('--dot', engine === 'error' ? '#ff5a4f' : engine === 'ready' ? '#35c46a' : '#f5b700');
    $('capture').textContent = plate ? 'Capture background again' : 'Capture clean background';
    rows.forEach((b, i) => b.li.classList.toggle('on', !!p && phase !== 'gone' && i === stage.power));
  };
  const count = (m) => {
    const box = $('count'), btn = (t, f, q) => { const b = document.createElement('button'); b.textContent = t; b.className = q || ''; b.onclick = f; return b; };
    const big = (n, x) => { const e = document.createElement(n); e.textContent = x; return e; }, wrap = (...k) => { const d = document.createElement('div'); d.append(...k); return d; };
    const cancel = btn('Cancel', () => stage.cancelCapture(), '');
    box.hidden = m.stage === 'done' || m.stage === 'cancelled';
    if (m.stage === 'count') box.replaceChildren(big('b', 'Step out of the picture'), big('i', m.left), wrap(cancel));
    if (m.stage === 'wait') box.replaceChildren(big('b', m.slow ? 'Still seeing someone' : 'Waiting for an empty room'), m.slow ? 'Something in the picture looks like a person. Move further out, or capture it as it is.' : 'Stay out of view. This takes the picture by itself.', wrap(cancel, btn('Capture it as it is', () => stage.captureAnyway(), '')));
    if (m.stage === 'shoot') box.replaceChildren(big('b', 'Hold on, capturing'));
    if (m.stage === 'done') say('Background captured. Step back in.');
    paint();
  };
  const emit = (m) => {
    if (m.type === 'toast') say(m.text); else if (m.type === 'plate') { plate = m.ok; paint(); }
    else if (m.type === 'capture') count(m); else if (m.type === 'phase') { phase = m.phase; paint(); }
  };

  const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17, 0], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  const watch = (r) => {
    rows.forEach((b, i) => { b.meter.style.transform = `scaleX(${(r.progress[M.POWERS[i].id] || 0).toFixed(2)})`; });
    if (!$('lines').checked) return;
    const c = $('skeleton'), W = (c.width = stage.W), H = (c.height = stage.H), g = c.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    for (const h of r.hands) for (const [w, col] of [[H * 0.010, 'rgba(12,20,40,.75)'], [H * 0.004, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = col; for (const l of LINKS) { g.beginPath(); l.forEach((i) => g.lineTo(h[i * 3] * W, h[i * 3 + 1] * H)); g.stroke(); } }
    if (r.face) { g.fillStyle = '#ffffff'; for (const i of [127, 356, 33, 263, 10, 152]) { g.beginPath(); g.arc(r.face[i * 3] * W, r.face[i * 3 + 1] * H, H * 0.006, 0, 7); g.fill(); } }
  };

  $('go').onclick = async () => {
    $('go').disabled = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      stage = await new M.Stage(s.getVideoTracks()[0], tracker, emit).open();
      stage.watch = watch; $('stage').prepend(stage.out.c); $('start').hidden = true;
      $('capture').disabled = $('normal').disabled = false; engine = tracker.state; paint();
    } catch (e) {
      $('go').disabled = false; $('go').textContent = 'Try again';
      $('startText').textContent = e.name === 'NotAllowedError' ? 'Chrome is blocking the camera for this page. Click the camera icon in the address bar, allow it, then try again.' : e.name === 'NotFoundError' ? 'No camera found. Plug one in, then try again.' : e.name === 'NotReadableError' ? 'Another app is using your camera. Close it, then try again.' : 'The effects could not start: ' + e.message;
    }
  };
  $('capture').onclick = () => stage.capture();
  $('normal').onclick = () => stage.reset();
  $('lines').onchange = () => { $('skeleton').hidden = !$('lines').checked; };
  // settings are shared with Meet through the extension's own storage
  const show = () => { $('vanish').checked = M.settings.vanish; $('back').value = M.settings.back; $('hold').value = M.settings.hold; rows.forEach((b, i) => { const off = M.settings.off.includes(M.POWERS[i].id); b.use.checked = !off; b.li.classList.toggle('off', off); }); };
  const set = (o) => { Object.assign(M.settings, o); chrome.storage.local.set({ settings: { ...M.settings, gestures: inMeet } }); show(); };
  let inMeet = true;                          // the gestures on/off switch belongs to Meet; practice always listens
  const take = (s) => { if (s) { if ('gestures' in s) inMeet = s.gestures; Object.assign(M.settings, s, { gestures: true }); } show(); };
  chrome.storage.local.get('settings').then((o) => take(o.settings));
  chrome.storage.onChanged.addListener((c) => { if (c.settings) take(c.settings.newValue); });
  $('vanish').onchange = () => set({ vanish: $('vanish').checked });
  $('back').onchange = () => set({ back: +$('back').value });
  $('hold').onchange = () => set({ hold: +$('hold').value });
  addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey || !stage) return;
    const n = /^(?:Digit|Numpad)([0-8])$/.exec(e.code);
    if (n) { e.preventDefault(); +n[1] ? stage.cast(M.POWERS[n[1] - 1].id) : stage.reset(); } else if (e.code === 'KeyB') { e.preventDefault(); stage.capture(); }
  });
  globalThis.__stage = () => stage;
})();
