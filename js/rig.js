// Rig toolkit: easing, deterministic noise, keyframe tracks, bones and the two-bone IK solver.
(function () {
  const T = THREE;
  const RIG = {};
  RIG.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  RIG.lerp = (a, b, t) => a + (b - a) * t;
  RIG.smooth = (t) => t * t * (3 - 2 * t);
  RIG.TAU = Math.PI * 2;
  // Easing curves (segment ease is taken from the destination key).
  RIG.ease = {
    lin: (t) => t,
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    in: (t) => t * t * t,
    out: (t) => 1 - Math.pow(1 - t, 3),
    sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
    outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
    outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (RIG.TAU / 3)) + 1),
    step: () => 0,
    hold: () => 0,
  };
  // Deterministic PRNG (mulberry32) and hash noise.
  RIG.rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  RIG.hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  RIG.noise1 = (x) => Math.sin(x * 1.3 + 1.7) * 0.5 + Math.sin(x * 2.9 + 0.4) * 0.3 + Math.sin(x * 5.3 + 2.2) * 0.2;
  RIG.frand = (seed, i) => RIG.hash(seed * 17.13 + i * 3.7);

  // ---------- Keyframe track ----------
  // keys: [[time, value, ease?], ...] sorted by time. Values may be numbers or arrays.
  class Track {
    constructor(keys, defaultEase, hold) {
      this.hold = !!hold; // hold: always hold-then-move, even with continuous eases (state channels)
      this.keys = (keys || []).map((k) => ({ t: k[0], v: k[1], e: k[2] || defaultEase || 'io', d: k[3] })).sort((a, b) => a.t - b.t);
      this._i = 0;
      this.vec = this.keys.length && Array.isArray(this.keys[0].v);
    }
    get(t) {
      const K = this.keys, n = K.length;
      if (!n) return 0;
      if (t <= K[0].t) { this._i = 0; return K[0].v; }
      if (t >= K[n - 1].t) { this._i = n - 1; return K[n - 1].v; }
      let i = this._i;
      if (i < 0 || i >= n - 1 || t < K[i].t || t >= K[i + 1].t) {
        i = 0; let hi = n - 1;
        while (hi - i > 1) { const m = (i + hi) >> 1; if (K[m].t <= t) i = m; else hi = m; }
      }
      this._i = i;
      const a = K[i], b = K[i + 1];
      // hold-then-move: pose keys hold the previous value, then transition over `trans` ending at the key
      const segLen = Math.max(1e-6, b.t - a.t);
      const cont = !this.hold && (b.e === 'sine' || b.e === 'lin' || b.e === 'cr');
      const trans = cont ? segLen : Math.min(segLen, b.d || 0.2);
      let s = RIG.clamp((t - (b.t - trans)) / trans, 0, 1);
      if (b.e === 'cr') return cr(a, b, s, i, K);
      s = RIG.ease[b.e](s);
      if (this.vec) { const out = []; for (let k = 0; k < a.v.length; k++) out.push(a.v[k] + (b.v[k] - a.v[k]) * s); return out; }
      return a.v + (b.v - a.v) * s;
    }
    reset() { this._i = 0; }
  }
  // Catmull-Rom Hermite segment between keys a,b (s in 0..1 after 'lin' mapping).
  function cr(a, b, s, i, K) {
    s = RIG.ease.lin(s);
    const h = b.t - a.t;
    const p0 = K[i - 1], p3 = K[i + 2];
    const lerp = RIG.lerp;
    const mix = (p, q, f) => (Array.isArray(p) ? p.map((v, k) => lerp(v, q[k], f)) : lerp(p, q, f));
    // tangents scaled to this segment's time
    const m0 = p0 ? (a.t - p0.t) > 0 ? mix(p0.v, b.v, h / (b.t - p0.t)) : b.v : b.v;
    const m1 = p3 ? (p3.t - b.t) > 0 ? mix(a.v, p3.v, h / (p3.t - a.t)) : a.v : a.v;
    const s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    const vm = (p, m, hA, hB) => (Array.isArray(p) ? p.map((v, k) => hA * v + hB * m[k]) : hA * p + hB * m);
    const A = vm(a.v, m0, h00, h10), B = vm(b.v, m1, h01, h11);
    return Array.isArray(A) ? A.map((v, k) => v + B[k]) : A + B;
  }
  RIG.Track = Track;
  RIG.track = (keys, e) => new Track(keys, e);

  // ---------- Small math helpers ----------
  const _v = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  RIG.tmp = _v;
  RIG.bone = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  RIG.deg = (d) => d * Math.PI / 180;

  // Quaternion that maps `from` (unit, object space) onto `to` (unit, same space); shortest arc.
  RIG.quatFromTo = (from, to, out) => {
    let d = from.dot(to);
    if (d > 0.999999) return out.identity();
    if (d < -0.999999) { // opposite: pick any perpendicular axis
      const ax = Math.abs(from.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
      ax.cross(from).normalize();
      return out.set(ax.x, ax.y, ax.z, 0);
    }
    const c = _v[0].crossVectors(from, to);
    return out.set(c.x, c.y, c.z, 1 + d).normalize();
  };

  // ---------- Two-bone IK (analytic) ----------
  // Solves in the parent space of the first bone. joint: position of bone A in parent space (rest offset).
  // target: wanted end position in parent space. pole: direction the middle joint bends toward (parent space).
  // outA/outB: quaternions for bone A (world-ish, in parent space) and bone B (local to A).
  const _d = new T.Vector3(), _n = new T.Vector3(), _p = new T.Vector3(), _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3();
  const _m = new T.Matrix4();
  RIG.twoBoneIK = function (L1, L2, joint, target, pole, outA, outB) {
    _d.subVectors(target, joint);
    let dist = _d.length();
    const maxD = L1 + L2 - 0.004, minD = Math.abs(L1 - L2) + 0.004;
    const d = RIG.clamp(dist || 1e-5, minD, maxD);
    _d.multiplyScalar(1 / (dist || 1e-5));
    // interior angle at the middle joint
    const cosK = RIG.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const bend = Math.PI - Math.acos(cosK);
    const alpha = Math.acos(RIG.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    // bend axis n = cross(dir, pole); frame with X=-n, Y=-dir (rest direction), Z = pole perp
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_p.lengthSq() < 1e-8) _p.set(1, 0, 0).addScaledVector(_d, -_d.x); // degenerate pole
    _p.normalize();
    _n.crossVectors(_d, _p);
    _x.copy(_n).multiplyScalar(-1); _y.copy(_d).multiplyScalar(-1); _z.crossVectors(_n, _d);
    _m.makeBasis(_x, _y, _z);
    outA.setFromRotationMatrix(_m);
    // tilt toward the pole by alpha around local X (negative) then bend back by `bend`
    outB.set(Math.sin(-alpha / 2), 0, 0, Math.cos(-alpha / 2));
    outA.multiply(outB);
    outB.setFromAxisAngle(_v[1].set(1, 0, 0), bend);
    return dist > maxD ? 'over' : dist < minD ? 'under' : 'ok';
  };

  // Orient a bone so its local -Y points along world-space `dir` expressed in the parent's frame,
  // keeping a stable up reference (used for hands/head look-at).
  RIG.aimMinusY = (dir, up, out) => {
    _y.copy(dir).multiplyScalar(-1).normalize();
    _x.crossVectors(up || _v[2].set(0, 0, 1), _y);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
    _x.normalize();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z);
    return out.setFromRotationMatrix(_m);
  };

  // Damped-spring stepper for scalar secondary motion (deterministic).
  RIG.Spring = class { constructor(k, d, v) { this.k = k; this.d = d; this.x = v || 0; this.v = 0; this.t = v || 0; }
    step(dt, target) { this.t = target; const a = (target - this.x) * this.k - this.v * this.d; this.v += a * dt; this.x += this.v * dt; return this.x; } };

  // RGB helpers
  RIG.col = (hex) => new T.Color(hex);
  window.RIG = RIG;
})();
