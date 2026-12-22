// Runs inside Meet's page before Meet does. Hands Meet the processed camera instead of the raw one.
(() => {
  const M = globalThis.__MCM__; delete globalThis.__MCM__;
  if (!navigator.mediaDevices || !window.MediaDevices) return;
  const proto = MediaDevices.prototype, native = proto.getUserMedia;
  const tell = (m) => window.postMessage({ mcm: 'to-ui', m }, location.origin);
  const tracker = new M.Tracker((port) => window.postMessage({ mcm: 'engine' }, location.origin, [port]));
  tracker.onstate = (state, why) => { tell({ type: 'engine', state, why }); };
  const lead = () => tracker.lead;

  // Make the canvas track answer Meet's questions the way the real camera would.
  const dress = (out, raw, group) => {
    group.open++;
    let stopped = false;
    const stop = out.stop.bind(out), clone = out.clone.bind(out);
    const done = () => { if (stopped) return; stopped = true; if (--group.open === 0) group.shut(); };
    const own = (k, v) => Object.defineProperty(out, k, { value: v, configurable: true, writable: true });
    own('stop', () => { stop(); done(); });
    own('clone', () => { const c = clone(); dress(c, raw, group); return c; });
    own('getSettings', () => raw.getSettings());
    own('getCapabilities', () => (raw.getCapabilities ? raw.getCapabilities() : {}));
    own('getConstraints', () => raw.getConstraints());
    own('applyConstraints', (c) => raw.applyConstraints(c));
    Object.defineProperty(out, 'label', { get: () => raw.label, configurable: true });
    raw.addEventListener('ended', () => { if (!stopped) { stop(); done(); out.dispatchEvent(new Event('ended')); } });
  };

  async function getUserMedia(constraints) {
    const stream = await native.call(this, constraints);
    const raw = stream.getVideoTracks()[0];
    if (!constraints || !constraints.video || !raw) return stream;
    try {
      const stage = await new M.Stage(raw, tracker, tell).open();
      const track = stage.out.c.captureStream(30).getVideoTracks()[0];
      try { track.contentHint = raw.contentHint || 'motion'; } catch {}
      dress(track, raw, { open: 0, shut: () => { stage.close(); raw.stop(); tell({ type: 'camera', on: tracker.users.size > 0 }); } });
      tell({ type: 'camera', on: true, plate: stage.hasPlate });
      return new MediaStream([...stream.getAudioTracks(), track]);
    } catch (e) {
      console.warn('[Main Character Mode] using the normal camera:', e);
      tell({ type: 'toast', text: 'Effects could not start, so Meet is using your normal camera.' });
      return stream;
    }
  }
  Object.defineProperty(proto, 'getUserMedia', { value: getUserMedia, configurable: true, writable: true, enumerable: true });

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.mcm !== 'to-page') return;
    const { do: act, id, settings } = e.data, s = lead();
    if (act === 'settings') Object.assign(M.settings, settings);
    else if (act === 'hello') { tell({ type: 'engine', state: tracker.state, why: tracker.why }); tell({ type: 'camera', on: !!s, plate: !!(s && s.hasPlate) }); }
    else if (!s) tell({ type: 'toast', text: 'Turn your camera on first.' });
    else if (act === 'cast') s.cast(id);
    else if (act === 'reset') s.reset();
    else if (act === 'capture') s.capture();
    else if (act === 'capture-anyway') s.captureAnyway();
    else if (act === 'capture-cancel') s.cancelCapture();
  });
})();
