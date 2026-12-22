// Turns MediaPipe hand and face landmarks into the eight gestures.
// All distances are relative to palm size or face width, so it works near or far.
(() => {
  const M = (globalThis.__MCM__ = globalThis.__MCM__ || {});
  const TIPS = [8, 12, 16, 20], PIPS = [6, 10, 14, 18], DIPS = [7, 11, 15, 19], MCPS = [5, 9, 13, 17];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  // flat: Float32Array [x,y,z,...] normalised; returns points in units of frame height
  const pts = (flat, asp) => {
    const out = [];
    for (let i = 0; i < flat.length; i += 3) out.push({ x: flat[i] * asp, y: flat[i + 1], z: flat[i + 2] * asp });
    return out;
  };

  M.faceInfo = (flat, asp) => {
    if (!flat) return null;
    const p = pts(flat, asp), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const eyeA = mid(p[33], p[133]), eyeB = mid(p[263], p[362]);
    const w = Math.max(dist(p[234], p[454]), dist(p[10], p[152]) * 0.72);
    const c = mid(p[10], p[152]);
    return {
      w, center: c, eyeA, eyeB, eyes: mid(eyeA, eyeB), top: p[10], chin: p[152],
      temples: [p[127], p[356]], sides: [p[234], p[454]],
      roll: Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x),
      yaw: M.clamp((p[1].x - mid(p[234], p[454]).x) / (w * 0.5), -1, 1),
      h: dist(p[10], p[152])
    };
  };

  M.handInfo = (flat, asp) => {
    const p = pts(flat, asp);
    const palm = Math.max(dist3(p[0], p[9]), dist3(p[5], p[17]) * 1.25, 1e-4);
    const ext = TIPS.map((t, i) => {
      const chain = dist3(p[MCPS[i]], p[PIPS[i]]) + dist3(p[PIPS[i]], p[DIPS[i]]) + dist3(p[DIPS[i]], p[t]);
      const straight = dist3(p[MCPS[i]], p[t]) / (chain || 1);
      return straight > 0.86 && dist3(p[t], p[0]) > dist3(p[PIPS[i]], p[0]) * 1.08;
    });
    const curl = TIPS.map((t, i) => dist3(p[t], p[0]) < dist3(p[PIPS[i]], p[0]) * 1.06);
    const v = (a, b) => [p[b].x - p[a].x, p[b].y - p[a].y];
    const [ax, ay] = v(5, 8), [bx, by] = v(9, 12);
    const spread = Math.acos(M.clamp((ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1), -1, 1)) * 57.3;
    const upright = p[9].y < p[0].y;
    return {
      p, palm, ext, curl, spread, upright,
      lean: Math.abs(Math.atan2(p[9].x - p[0].x, p[0].y - p[9].y)) * 57.3,
      center: { x: (p[0].x + p[9].x) / 2, y: (p[0].y + p[9].y) / 2 },
      fist: curl.every(Boolean),
      open: ext.every(Boolean) && upright
    };
  };

  // How long a pose must be held (ms). Dynamic gestures (portal, claws, snap) manage themselves.
  const HOLD = { optic: 380, mask: 480, telepath: 480, bifrost: 520, rings: 560 };

  M.GestureDetector = class {
    constructor() { this.reset(); }
    reset() {
      this.prog = Object.fromEntries(M.POWERS.map((p) => [p.id, 0]));
      this.latched = {};
      this.last = 0;
      this.quietUntil = 0;
      this.trail = []; this.trailGap = 0;
      this.claw = { armed: 0, path: [] };
      this.snap = [];
      this.anchor = null;
    }

    // Returns { fired: id|null, progress: {id: 0..1}, anchor: {x,y} in uv }
    // opt.hold stretches or shortens every gesture; opt.off lists powers that ignore hands
    update(res, asp, t, opt = {}) {
      const hold = (this.hold = opt.hold || 1), off = opt.off || [];
      const dt = this.last ? Math.min(120, t - this.last) : 0;
      this.last = t;
      const hands = res.hands.map((h) => M.handInfo(h, asp));
      const face = M.faceInfo(res.face, asp);
      const hit = this.poses(hands, face);
      let fired = null;

      for (const id of Object.keys(HOLD)) {
        const at = hit[id];
        this.prog[id] = M.clamp(this.prog[id] + (at && !off.includes(id) ? dt / (HOLD[id] * hold) : -dt / 260));
        if (this.prog[id] === 0) this.latched[id] = false;
        if (this.prog[id] >= 1 && !this.latched[id]) {
          this.latched[id] = true;
          if (at && !fired) { fired = id; this.anchor = at; }
        }
      }
      const dyn = this.circle(hands, face, t) || this.swipe(hands, t) || this.snapped(hands, t);
      for (const id of off) this.prog[id] = 0;
      if (dyn && !fired && !off.includes(dyn.id)) { fired = dyn.id; this.anchor = dyn.at; }

      if (fired && t < this.quietUntil) fired = null;
      if (fired) this.quietUntil = t + 1300;
      return { fired, progress: { ...this.prog }, anchor: this.anchor && { x: this.anchor.x / asp, y: this.anchor.y } };
    }

    poses(hands, face) {
      const hit = {};
      const opens = hands.filter((h) => h.open && h.lean < 42), fists = hands.filter((h) => h.fist);
      if (opens.length >= 2 && Math.abs(opens[0].center.x - opens[1].center.x) > opens[0].palm * 1.3) hit.rings = { x: (opens[0].center.x + opens[1].center.x) / 2, y: (opens[0].center.y + opens[1].center.y) / 2 };
      if (fists.length >= 2) {
        const [a, b] = fists, size = Math.max(a.palm, b.palm);
        if (dist(a.center, b.center) < size * 4.5 && Math.abs(a.center.y - b.center.y) < size * 1.6)
          hit.mask = { x: (a.center.x + b.center.x) / 2, y: (a.center.y + b.center.y) / 2 };
      }
      if (!face) return hit;
      if (opens.length === 1 && !hit.rings) {
        const h = opens[0];
        if (h.p[9].y < face.eyes.y && h.p[12].y < face.top.y + face.h * 0.05) hit.bifrost = h.p[9];
      }
      for (const h of hands) {
        const [i, m] = h.ext, low = h.curl[2] && h.curl[3];
        if (!i || !low) continue;
        const vee = m && h.spread > 13;
        const mid = { x: (h.p[8].x + h.p[12].x) / 2, y: (h.p[8].y + h.p[12].y) / 2 };
        if (vee && Math.abs(mid.x - face.eyes.x) < face.w * 1.7 && mid.y > face.top.y - face.h * 0.55 && h.p[6].y < face.chin.y + face.h * 0.15)
          hit.optic = mid;
        if (!vee) {
          const near = Math.min(...face.temples.map((q) => Math.min(dist(q, h.p[8]), m ? dist(q, h.p[12]) : 9)));
          if (near < face.w * 0.3) hit.telepath = h.p[8];
        }
      }
      return hit;
    }

    circle(hands, face, t) {
      const h = hands.find((k) => k.ext[0] && !k.ext[1] && !k.ext[2] && !k.ext[3]);
      if (h) { this.trail.push({ x: h.p[8].x, y: h.p[8].y, t, palm: h.palm }); this.trailGap = t; }
      else if (t - this.trailGap > 260) this.trail = [];
      this.trail = this.trail.filter((q) => t - q.t < 2200);
      const tr = this.trail;
      let best = 0;
      if (tr.length >= 8) {
        // Try windows ending now, so a slow start does not spoil the circle.
        for (let s = 0; s <= tr.length - 8; s += Math.max(1, tr.length >> 3)) {
          const w = tr.slice(s), n = w.length;
          // centre from the bounding box: unbiased while speed varies round the loop
          const xs = w.map((q) => q.x), ys = w.map((q) => q.y);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          const r = w.map((q) => Math.hypot(q.x - cx, q.y - cy)), mean = r.reduce((a, b) => a + b) / n;
          const dev = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / n) / (mean || 1);
          if (mean < w[n - 1].palm * 0.45 || dev > 0.34) continue;
          let turn = 0;
          for (let i = 1; i < n; i++) {
            let d = Math.atan2(w[i].y - cy, w[i].x - cx) - Math.atan2(w[i - 1].y - cy, w[i - 1].x - cx);
            if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
            turn += d;
          }
          const p = Math.abs(turn) / (Math.PI * (1.45 + 0.35 * this.hold));
          if (p > best) { best = p; if (p >= 1) { this.trail = []; this.prog.portal = 0; return { id: 'portal', at: { x: cx, y: cy } }; } }
        }
      }
      this.prog.portal = M.clamp(best);
      return null;
    }

    swipe(hands, t) {
      const c = this.claw;
      const h = hands.find((k) => k.ext[0] && k.ext[1] && k.ext[2] && !k.ext[3] && k.upright);
      if (h) c.armed = t;
      const live = t - c.armed < 450;
      if (!live) { c.path = []; this.prog.claws = 0; return null; }
      const cand = h || (c.path.length ? hands.slice().sort((a, b) => dist(a.p[9], c.path.at(-1)) - dist(b.p[9], c.path.at(-1)))[0] : null);
      if (cand) c.path.push({ x: cand.p[9].x, y: cand.p[9].y, t, palm: cand.palm });
      c.path = c.path.filter((q) => t - q.t < 420);
      if (c.path.length < 2) { this.prog.claws = 0.4; return null; }
      const a = c.path[0], b = c.path.at(-1), go = dist(a, b) / (b.palm * (1.1 + 0.6 * this.hold));
      this.prog.claws = M.clamp(0.4 + 0.6 * go);
      if (go >= 1) { c.path = []; c.armed = -1e9; this.prog.claws = 0; return { id: 'claws', at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; }
      return null;
    }

    snapped(hands, t) {
      // Thumb pressed to the middle fingertip, then the middle finger drops into the palm fast.
      let pressed = false;
      for (const h of hands) {
        const gap = dist3(h.p[4], h.p[12]) / h.palm;
        const drop = dist3(h.p[12], h.p[0]) / h.palm;
        const notPinch = dist3(h.p[4], h.p[8]) / h.palm > 0.28;
        const here = h.p[9];
        const near = this.snap.filter((q) => t - q.t < 290 && Math.hypot(q.x - here.x, q.y - here.y) < h.palm * 1.4);
        // a snap releases from a steady press; a hand slowly closing does not
        const old = near.slice(0, Math.max(1, near.length >> 1)), av = (a) => a.reduce((n, q) => n + q.drop, 0) / (a.length || 1);
        const held = near.length >= 2 && av(old) - av(near.slice(-old.length)) < 0.10 && near.at(-1).t - near[0].t >= 45;
        if (gap < 0.36 && drop > 1.05 && notPinch) { pressed = true; this.snap.push({ t, drop, x: here.x, y: here.y }); }
        else if (held && drop < Math.max(...near.map((q) => q.drop)) - 0.38) {
          this.snap = []; this.prog.snap = 0;
          return { id: 'snap', at: here };
        }
      }
      this.snap = this.snap.filter((q) => t - q.t < 700);
      this.prog.snap = pressed ? Math.min(0.75, this.prog.snap + 0.15) : Math.max(0, this.prog.snap - 0.08);
      return null;
    }
  };
})();
