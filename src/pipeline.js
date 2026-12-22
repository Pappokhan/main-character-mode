// Camera in, processed video out. Runs in the page; the tracking itself runs in the
// extension's own hidden frame (engine/), so nothing here needs special page permissions.
(() => {
  const M = (globalThis.__MCM__ = globalThis.__MCM__ || {});
  const { clamp } = M;
  const mk = (w, h, opt) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d', opt) }; };
  const now = () => performance.now();

  // One tracker per page. connect(port) hands the engine frame one end of a MessageChannel.
  M.Tracker = class {
    constructor(connect) {
      this.connect = connect; this.state = 'off'; this.users = new Set(); this.wait = null; this.id = 0; this.lastTick = 0; this.onstate = () => {};
    }
    start() {
      if (this.state !== 'off') return;
      this.set('loading');
      const ch = new MessageChannel();
      this.port = ch.port1;
      this.port.onmessage = (e) => this.msg(e.data);
      this.connect(ch.port2);
      this.boot = setTimeout(() => { if (this.state === 'loading') this.set('error', 'Hand tracking took too long to load. Reload the page to try again.'); }, 45000);
      // If the engine's clock is missing, keep the video moving anyway.
      setInterval(() => { if (now() - this.lastTick > 1500) this.tick(); }, 33);
    }
    set(s, why) { this.state = s; this.why = why; this.onstate(s, why); }
    msg(d) {
      if (d.t === 'tick') { this.lastTick = now(); this.tick(); this.lastTick = now(); this.port.postMessage({ t: 'tock' }); }
      else if (d.t === 'ready') { clearTimeout(this.boot); this.set('ready'); }
      else if (d.t === 'error') { clearTimeout(this.boot); this.set('error', d.msg); this.finish(null); }
      else if (d.t === 'res' && this.wait && this.wait.id === d.id) this.finish(d);
    }
    finish(d) { const w = this.wait; this.wait = null; if (w) w.cb(d); }
    tick() { for (const u of this.users) { try { u.tick(); } catch (e) { u.fail(e); } } }
    get lead() { return [...this.users].at(-1); }
    get busy() { if (this.wait && now() - this.wait.at > 20000) this.finish(null); return !!this.wait; }
    async send(src, w, h, need, cb) {
      this.wait = { cb, at: now() };
      const mine = this.wait;
      try {
        const bmp = await createImageBitmap(src, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' });
        mine.id = ++this.id;
        this.port.postMessage({ t: 'frame', id: mine.id, bmp, need, ts: now() }, [bmp]);
      } catch (e) { if (this.wait === mine) this.finish(null); }
    }
    add(u) { this.users.add(u); this.start(); this.port.postMessage({ t: 'run', on: true }); }
    remove(u) { this.users.delete(u); if (!this.users.size && this.port) this.port.postMessage({ t: 'run', on: false }); }
  };

  // Settings shared by every camera stream on the page.
  M.settings = { gestures: true, vanish: true, hold: 1, back: 0, off: [] };
  M.plates = null;                            // the clean background lives in memory only

  // Builds an empty room out of the live picture: remembers every bit of wall it has seen with
  // nobody in front of it, and paints over the part that is still hidden behind you.
  M.AutoRoom = class {
    constructor(w, h) { this.known = mk(w, h); this.tmp = mk(w, h); this.looks = 0; this.asp = w / h; }
    see(frame, mask) {
      const { data, w, h } = mask, W = this.known.c.width, H = this.known.c.height;
      if (!this.inv || this.inv.c.width !== w || this.inv.c.height !== h) { this.inv = mk(w, h); this.im = this.inv.g.createImageData(w, h); this.a = new Uint8Array(w * h); this.b = new Uint8Array(w * h); }
      // grow the person a little, so no fringe of hair or sleeve is remembered as wall
      const r = Math.max(3, Math.round(w / 55)), { a, b } = this;
      for (let y = 0; y < h; y++) for (let x = 0, last = -99; x < w; x++) { const i = y * w + x; if (data[i] > 30) last = x; a[i] = x - last <= r ? 1 : 0; }
      for (let y = 0; y < h; y++) for (let x = w - 1, last = 1e5; x >= 0; x--) { const i = y * w + x; if (data[i] > 30) last = x; if (last - x <= r) a[i] = 1; }
      for (let x = 0; x < w; x++) { let last = -99; for (let y = 0; y < h; y++) { const i = y * w + x; if (a[i]) last = y; b[i] = y - last <= r ? 1 : 0; } last = 1e5; for (let y = h - 1; y >= 0; y--) { const i = y * w + x; if (a[i]) last = y; if (last - y <= r) b[i] = 1; } }
      const px = this.im.data; for (let i = 0; i < b.length; i++) px[i * 4 + 3] = b[i] ? 0 : 255;
      this.inv.g.putImageData(this.im, 0, 0);
      const t = this.tmp.g; t.globalCompositeOperation = 'copy'; t.drawImage(frame, 0, 0, W, H); t.globalCompositeOperation = 'destination-in'; t.drawImage(this.inv.c, 0, 0, W, H);
      this.known.g.drawImage(this.tmp.c, 0, 0); this.looks++;
    }
    build() {
      // Rooms are mostly level lines (floor, skirting, shelves), so carry each row across the hole
      // from its left edge to its right edge, then soften the result up and down.
      const W = this.known.c.width, H = this.known.c.height, w = 320, h = Math.round(320 * H / W), s = mk(w, h, { willReadFrequently: true });
      s.g.imageSmoothingQuality = 'high'; s.g.drawImage(this.known.c, 0, 0, w, h);
      const im = s.g.getImageData(0, 0, w, h), px = im.data, f = new Float32Array(w * h * 3), hole = new Uint8Array(w * h), empty = [];
      for (let i = 0; i < w * h; i++) { hole[i] = px[i * 4 + 3] < 250 ? 1 : 0; for (let c = 0; c < 3; c++) f[i * 3 + c] = px[i * 4 + c]; }
      const side = (y, x, d) => { const m = [0, 0, 0]; let n = 0; for (let k = 0; k < 5; k++) { const q = x + d * k; if (q < 0 || q >= w || hole[y * w + q]) break; for (let c = 0; c < 3; c++) m[c] += f[(y * w + q) * 3 + c]; n++; } return n ? m.map((v) => v / n) : null; };
      for (let y = 0; y < h; y++) {
        let x = 0, any = false;
        while (x < w) {
          if (!hole[y * w + x]) { any = true; x++; continue; }
          let e = x; while (e < w && hole[y * w + e]) e++;
          const L = side(y, x - 1, -1), R = side(y, e, 1);
          if (L || R) for (let q = x; q < e; q++) { const t = L && R ? M.ease((q - x + 1) / (e - x + 1)) : L ? 0 : 1; for (let c = 0; c < 3; c++) f[(y * w + q) * 3 + c] = (L ? L[c] : 0) * (1 - t) + (R ? R[c] : 0) * t; any = true; }
          x = e;
        }
        if (!any) empty.push(y);
      }
      for (const y of empty) { let k = 1; while (k < h && (y - k < 0 || empty.includes(y - k)) && (y + k >= h || empty.includes(y + k))) k++; const from = y - k >= 0 && !empty.includes(y - k) ? y - k : y + k; if (from >= 0 && from < h) f.copyWithin(y * w * 3, from * w * 3, (from + 1) * w * 3); }
      for (let pass = 0; pass < 2; pass++) { const o = f.slice(); for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (hole[i]) for (let c = 0; c < 3; c++) f[i * 3 + c] = (o[(i - w) * 3 + c] + 2 * o[i * 3 + c] + o[(i + w) * 3 + c]) / 4; } }
      for (let i = 0; i < w * h; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = f[i * 3 + c]; px[i * 4 + 3] = 255; }
      s.g.putImageData(im, 0, 0);
      const out = mk(W, H, { alpha: false }); out.g.imageSmoothingQuality = 'high'; out.g.drawImage(s.c, 0, 0, W, H); out.g.drawImage(this.known.c, 0, 0);
      return out.c;
    }
  };

  M.Stage = class {
    constructor(raw, tracker, emit) {
      this.raw = raw; this.tracker = tracker;
      this.emit = (m) => { if (tracker.lead === this || !this.live) emit(m); };
      this.det = new M.GestureDetector();
      this.phase = 'idle'; this.power = -1; this.c = 0; this.v = 0; this.t0 = 0; this.gone = false;
      this.hand = { x: 0.5, y: 0.4 }; this.aim = { x: 1, y: 0.2 };
      this.lastT = now(); this.trackAt = 0; this.handsAt = 0; this.lag = 0; this.live = true;
    }
    async open() {
      const v = (this.video = document.createElement('video'));
      v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([this.raw]);
      const first = new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 6000, new Error('camera gave no picture')); });
      v.play().catch(() => {});
      await first;
      const w = v.videoWidth, h = v.videoHeight;
      this.out = mk(w, h, { alpha: false });
      this.cur = mk(w, h, { alpha: false }); this.pend = mk(w, h, { alpha: false });
      this.fx = new M.Effects(); this.auto = new M.AutoRoom(w, h);
      if (M.plates) this.usePlate(M.plates);
      this.out.g.drawImage(v, 0, 0, w, h);
      this.tracker.add(this);
      return this;
    }
    usePlate(p) { const a = p.width / p.height, b = this.out.c.width / this.out.c.height; if (Math.abs(a - b) < 0.02) { this.fx.setPlate(p); this.fx.gainSet = false; this.clean = true; } }
    get others() { return [...this.tracker.users].filter((u) => u !== this && u.live && !u.failed); }
    // no clean capture? use the room worked out from the live picture
    autoPlate() { const a = this.auto.looks ? this.auto : (this.tracker.lead || this).auto; if (!a || !a.looks || Math.abs(a.asp - this.asp) > 0.02) return false; this.fx.setPlate(a.build()); this.fx.gain = [1, 1, 1]; this.clean = false; return true; }
    get hasPlate() { return !!(this.clean && this.fx.plate); }
    get W() { return this.out.c.width; } get H() { return this.out.c.height; } get asp() { return this.W / this.H; }
    fail(e) { if (!this.failed) { this.failed = true; console.warn('[Main Character Mode]', e); this.emit({ type: 'toast', text: 'The effects stopped working, so your normal camera is showing. Reload the page to try again.' }); } this.plain(); }
    plain() { if (this.video.videoWidth) this.out.g.drawImage(this.video, 0, 0, this.W, this.H); }

    tick() {
      if (!this.live) return;
      const t = now(), dt = t - this.lastT; if (dt < 12) return; this.lastT = t;
      const v = this.video;
      if (v.paused && this.raw.readyState === 'live') v.play().catch(() => {});
      if (v.videoWidth && (v.videoWidth !== this.W || v.videoHeight !== this.H)) {
        for (const k of [this.out, this.cur, this.pend]) { k.c.width = v.videoWidth; k.c.height = v.videoHeight; }
        this.synced = false; this.auto = new M.AutoRoom(v.videoWidth, v.videoHeight);
        if (this.clean && this.fx.plate && Math.abs(this.fx.plate.width / this.fx.plate.height - this.asp) > 0.02) { this.fx.plate = null; this.clean = false; M.plates = null; this.reset(); this.emit({ type: 'plate', ok: false }); }
      }
      if (this.failed) return this.plain();
      this.track(t);
      this.advance(t);
      this.capStep(t);
      if (this.phase === 'idle') return this.plain();
      // Struggling? Draw the effects at a lower resolution rather than stutter.
      this.pace = (this.pace || 33) * 0.9 + Math.min(dt, 250) * 0.1;
      if (this.pace > 58 && this.fx.q > 0.5) { this.fx.q = Math.max(0.5, this.fx.q - 0.25); this.pace = 33; }
      // Draw the frame the landmarks belong to, so masks sit still on a moving face.
      const fresh = this.synced && t - this.resAt < 220;
      this.fx.render({
        power: this.phase === 'gone' ? -1 : this.power, c: this.c, v: this.v, t: t / 1000, dt: dt / 1000,
        live: fresh ? this.cur.c : v, face: this.face, asp: this.asp, hand: this.hand, aim: this.aim, back: this.phase === 'return'
      }, this.out.g, this.W, this.H);
    }

    // ---- tracking
    track(t) {
      const tr = this.tracker;
      if (tr.state !== 'ready' || tr.lead !== this || tr.busy) return;
      const active = this.phase !== 'idle' && this.phase !== 'gone', cap = !!this.cap;
      const handsNear = t - this.handsAt < 1500;
      if (!active && !cap && !handsNear && t - this.trackAt < (M.settings.gestures ? 85 : 600)) return;    // idle: ~10 looks a second
      const look = this.phase === 'idle' && !cap && t - (this.lookAt || 0) > (this.auto.looks < 6 ? 250 : 700);
      this.trackAt = t; this.n = (this.n || 0) + 1;
      const need = { hands: !cap && (M.settings.gestures || !!this.watch), face: active || cap || look || handsNear || this.n % 4 === 0, seg: active || cap || look };
      if (look) this.lookAt = t;
      this.pend.g.drawImage(this.video, 0, 0, this.W, this.H);
      const k = 640 / Math.max(this.W, this.H);
      tr.send(this.pend.c, Math.round(this.W * k), Math.round(this.H * k), need, (d) => d && this.live && this.result(d, need));
    }
    result(d, need) {
      const t = now(); this.lag = this.lag * 0.8 + (t - this.trackAt) * 0.2;
      [this.cur, this.pend] = [this.pend, this.cur]; this.resAt = t; this.synced = true;
      if (need.face) { if (d.face) { this.rawFace = d.face; this.faceAt = t; this.face = this.smooth(M.faceInfo(d.face, this.asp)); } else if (t - this.faceAt > 700) { this.rawFace = null; } }
      if (d.mask) {
        if ((this.phase === 'idle' || this.phase === 'cast') && !this.cap) this.auto.see(this.cur.c, d.mask);
        this.fx.setMask(d.mask);
        if (this.phase === 'cast' && this.willVanish && this.hasPlate) {
          const err = this.fx.matchLight(this.cur.c);
          // the saved background shows the same person in the same place: it was taken with them in it
          if (this.fx.personInPlate(this.cur.c)) { M.plates = null; this.fx.plate = null; this.clean = false; for (const u of this.others) u.clean = false; this.emit({ type: 'plate', ok: false }); this.emit({ type: 'toast', text: 'You were in the saved background, so it was replaced automatically.' }); }
          else if (err > 30 && !this.warned) { this.warned = true; this.emit({ type: 'toast', text: 'Your camera or room has changed. Capture the background again for a clean vanish.' }); } }
      }
      for (const u of this.others) u.follow(d);
      if (need.hands) {
        if (d.hands.length) this.handsAt = t;
        const r = this.det.update({ hands: d.hands, face: this.rawFace }, this.asp, t, M.settings);
        this.charge(r.progress);
        if (this.watch) this.watch({ hands: d.hands, face: this.rawFace, progress: r.progress, lag: this.lag });
        if (r.fired && M.settings.gestures) this.cast(r.fired, r.anchor, true);
      }
    }
    // tell the interface which gesture is building up, so only you see it charge
    charge(p) {
      let id = null, best = 0.2; if (M.settings.gestures && !this.cap && (this.phase === 'idle' || this.phase === 'gone')) for (const k in p) if (p[k] > best) { best = p[k]; id = k; }
      const v = id ? Math.round(best * 20) / 20 : 0, key = id + v; if (key !== this.said) { this.said = key; this.emit({ type: 'charge', id, v }); }
    }
    // Meet can hold two camera streams at once; the others borrow this one's tracking
    follow(d) { if (d.face) this.face = M.faceInfo(d.face, this.asp); if (d.mask) this.fx.setMask({ ...d.mask, data: d.mask.data.slice() }); this.synced = false; }
    smooth(f) {
      const o = this.face; if (!o || Math.hypot(o.center.x - f.center.x, o.center.y - f.center.y) > f.w * 0.5) return f;
      const k = 0.55, m = (a, b) => typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((q, i) => m(q, b[i])) : Object.fromEntries(Object.keys(a).map((q) => [q, m(a[q], b[q])]));
      return m(o, f);
    }

    // ---- show control: idle > cast > vanish > gone > return > settle > idle
    cast(id, anchor, byHand) {
      const i = M.POWERS.findIndex((p) => p.id === id); if (i < 0 || this.failed) return;
      if (this.cap) return;
      if (this.phase !== 'idle' && this.phase !== 'gone') return;
      const f = this.face, asp = this.asp;
      this.power = i; this.warned = false; this.fx.parts = [];
      const ec = f ? { x: f.eyes.x / asp, y: f.eyes.y } : { x: 0.5, y: 0.35 };
      this.hand = anchor || (id === 'telepath' && f ? { x: f.temples[1].x / asp, y: f.temples[1].y } : id === 'snap' ? { x: 0.68, y: 0.55 } : { x: ec.x, y: 0.5 });
      const side = f && Math.abs(f.yaw) > 0.12 ? Math.sign(f.yaw) : (ec.x > 0.5 ? -1 : 1);
      this.aim = id === 'claws' && anchor ? { x: anchor.x > ec.x ? -1 : 1, y: 1 } : { x: side, y: 0.26 };
      const back = this.phase === 'gone';
      this.willVanish = !back && M.settings.vanish;
      if (this.tracker.lead === this) for (const u of this.others) u.cast(id, anchor);
      if (back) { this.c = 1; this.v = 1; this.go('return'); this.fx.prepare(id, f, asp, this.aim.x); }
      else { this.c = 0; this.v = 0; if (this.willVanish && !this.hasPlate) this.autoPlate(); this.go('cast'); }
      this.emit({ type: 'cast', id, back, byHand: !!byHand });
    }
    go(phase) { this.phase = phase; this.t0 = now(); if (phase === 'idle') { this.power = -1; this.c = this.v = 0; if (!this.clean) this.fx.plate = null; } this.emit({ type: 'phase', phase, power: this.power >= 0 ? M.POWERS[this.power].id : null }); }
    reset() { if (this.tracker.lead === this) for (const u of this.others) u.reset(); this.cap = null; this.fx.parts = []; this.go('idle'); }
    advance(t) {
      if (this.phase === 'gone' && M.settings.back > 0 && t - this.t0 > M.settings.back * 1000) this.cast(M.POWERS[this.power].id);
      if (this.phase === 'idle' || this.phase === 'gone') return;
      const P = M.POWERS[this.power], e = t - this.t0;
      if (this.phase === 'cast') {
        this.c = clamp(e / P.cast);
        if (this.willVanish && e > P.cast * (P.id === 'mask' ? 1 : 0.92)) {
          if (!this.hasPlate && !this.autoPlate()) {
            if (e > P.cast + 12000) { this.willVanish = false; this.emit({ type: 'toast', text: 'Hand tracking is still loading, so there is no background to vanish into yet. Try again in a moment.' }); }
            return;
          }
          // Without a person mask the vanish still works: it just covers the whole frame.
          if (!this.fx.mask) { this.fx.setMask({ data: new Uint8Array(64 * 36).fill(255), w: 64, h: 36 }); }
          this.fx.prepare(P.id, this.face, this.asp, this.aim.x); this.c = 1; this.go('vanish');
        } else if (!this.willVanish && e > P.cast + 900) this.go('settle');
      } else if (this.phase === 'vanish') { if (!this.fx.plate && !this.autoPlate()) return this.go('settle'); const k = clamp(e / P.vanish); this.v = P.id === 'snap' ? k : k * 0.5 + M.ease(k) * 0.5; if (k >= 1 && !(P.id === 'snap' && e < P.vanish + 250)) this.go('gone'); }
      else if (this.phase === 'return') { const k = clamp(e / (P.vanish * 0.75)); this.v = 1 - (k * 0.5 + M.ease(k) * 0.5); if (this.v <= 0) this.go('settle'); }
      else if (this.phase === 'settle') { this.c = 1 - clamp(e / 600); if (this.c <= 0) this.go('idle'); }
    }

    // ---- clean background
    capture() { if (this.phase !== 'idle') this.reset(); this.fx.setMask(null); this.cap = { t0: now(), clear: 0, stage: 'count' }; }
    captureAnyway() { if (this.cap) this.cap.force = true; }
    cancelCapture() { if (this.cap) { this.cap = null; this.emit({ type: 'capture', stage: 'cancelled' }); } }
    capStep(t) {
      const c = this.cap; if (!c) return;
      const say = (stage, extra) => { const k = stage + JSON.stringify(extra || ''); if (c.said !== k) { c.said = k; this.emit({ type: 'capture', stage, ...extra }); } };
      const e = t - c.t0, seg = this.tracker.state !== 'error' && this.tracker.lead === this;
      const empty = seg ? !!this.fx.mask && t - this.resAt < 2500 && this.fx.coverage < 0.012 && !(this.rawFace && t - this.faceAt < 1200) : t - (c.w0 || t) > 3000;
      if (c.stage === 'count') {
        const left = Math.ceil((4000 - e) / 1000);
        if (left > 0) return say('count', { left });
        c.stage = 'wait'; c.w0 = t;
      }
      if (c.stage === 'wait') {
        if (empty) c.clear = c.clear || t; else c.clear = 0;
        if (c.force || (c.clear && t - c.clear > 700)) { c.stage = 'shoot'; c.n = 0; c.p = mk(this.W, this.H, { alpha: false }); say('shoot'); }
        else return say('wait', { slow: t - c.w0 > 9000 });
      }
      // Someone walked back in while shooting: throw it away and wait again.
      if (seg && !c.force && !empty) { c.stage = 'wait'; c.clear = 0; c.w0 = t; return; }
      if (c.n >= 10) {
        // Accept only once a look taken after the last frame is empty too.
        if (seg && !c.force && this.resAt < c.last + this.lag) return;
        // Told to go ahead with someone still there: keep the room, paint the person out.
        const seen = c.force && this.rawFace && t - this.faceAt < 3000 && this.fx.mask, made = seen ? (this.auto.see(c.p.c, this.fx.mask), this.auto.build()) : c.p.c;
        this.cap = null; M.plates = made; for (const u of [this, ...this.others]) { u.fx.gain = [1, 1, 1]; u.usePlate(made); } this.fx.setMask(null); this.emit({ type: 'capture', stage: 'done' }); this.emit({ type: 'plate', ok: true });
        return;
      }
      // average several frames to take the sensor noise out
      if (!c.last || t - c.last > 60) {
        c.last = t; c.n++; c.p.g.globalAlpha = 1 / c.n; c.p.g.drawImage(this.video, 0, 0, this.W, this.H);
      }
    }
    close() { this.live = false; this.tracker.remove(this); this.video.srcObject = null; const x = this.fx && this.fx.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  };
})();
