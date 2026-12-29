// Choreography: beat-synced dance on the IK/FK rig.
// Authoring: keys on a beat grid (snapped to detected onsets), foot "step" events, pose presets.
(function () {
  const T = THREE, R = RIG, D = window.DANCER, B = window.BEAT;
  const STAGE_Y = 0.42, ANK = 0.08, HIP_BASE = 0.78, L1 = 0.38, L2 = 0.30;
  const bt = (i) => B.snap(B.phase + i * B.beat, 0.1);
  const KEYS = {}, steps = { L: [], R: [] };
  const addKey = (ch, t, v, e) => { (KEYS[ch] || (KEYS[ch] = [])).push([t, v, e]); };
  // K(beatIndex, {channel: value}, ease) — snap to the nearest onset of the beat grid
  function K(beat, obj, ease) { const t = bt(beat); for (const ch in obj) addKey(ch, t, obj[ch], ease); }
  function KT(t, obj, ease) { for (const ch in obj) addKey(ch, t, obj[ch], ease); }
  // Step event: foot moves from its current spot to (x,z) in the facing frame, landing at `beat`.
  function S(beat, foot, x, z, o) {
    o = o || {};
    steps[foot].push({ t: bt(beat), x, z, lift: o.lift === undefined ? 0.05 : o.lift, dur: (o.dur || 0.5) * B.beat, pitch: o.pitch || 0, air: o.air || 0, imp: o.imp === undefined ? 1 : o.imp });
  }
  function J(beat, dur, x, z, h, o) { S(beat, 'L', x - 0.1, z, Object.assign({ lift: h, dur, imp: 2.2 }, o)); S(beat, 'R', x + 0.1, z, Object.assign({ lift: h, dur, imp: 2.2 }, o)); }
  const both = (beat, xL, zL, xR, zR, o) => { S(beat, 'L', xL, zL, o); S(beat, 'R', xR, zR, o); };

  // ---------- Pose presets (same convention both arms: az outward+, el forward+, twist, elbow) ----------
  const P = {
    down: [0.3, 0.15, 0.1, 0.45], hip: [0.7, -0.1, 0.35, 1.55], up: [2.05, 0.3, 0.3, 0.35], T: [1.6, 0.0, 0.0, 0.1],
    pump: [0.55, 0.9, 0.0, 1.9], point: [0.2, 1.55, 0.0, 0.05], wrap: [0.8, 0.55, 0.3, 1.95], cheer: [1.95, 0.45, 0.2, 1.1],
    wave: [1.9, 0.2, 0.25, 1.2], vUp: [1.7, 0.4, 0.2, 0.6], cross: [0.45, 0.95, 0.6, 1.7], upBack: [1.1, -0.7, 0.2, 0.4],
  };
  const arms = (b, l, r, e) => K(b, { armL: P[l], armR: P[r] }, e || 'io');
  const hand = (b, l, r, e) => K(b, { handL: l, handR: r }, e || 'io');
  const open = [0.18, 0], fist = [0.85, 0], pointH = [0.8, 1];
  // IK hand targets in the hips frame [w, x, y, z] (hip-hand) and in the root frame (clap)
  const HIP_HAND = (s) => [1, s * 0.2, 0.1, 0.07], OFF = [0, 0, 0, 0];

  // ---------- Moves ----------
  function stepTouch(b0, n, side, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const s = (i % 2 ? -1 : 1) * side, b = b0 + i, f = s > 0 ? 'R' : 'L', g = s > 0 ? 'L' : 'R';
      S(b, f, s * 0.28, 0, { lift: 0.06 }); S(b + 0.5, g, s * 0.14, 0, { lift: 0.05, dur: 0.45 });
      K(b, { sway: [s * 0.09, 0], hipsRot: [0.04, -s * 0.3, s * 0.12], chest: [0, s * 0.22, -s * 0.12], head: [0, -s * 0.1, s * 0.18] }, 'sine');
      K(b, { hipsY: o.low ? -0.1 : -0.05 }, 'out'); K(b + 0.45, { hipsY: o.low ? -0.06 : 0 }, 'sine');
      if (i % 2 === 0) { arms(b, 'up', 'hip'); hand(b, open, [0.5, 0]); K(b, { ikR: HIP_HAND(1) }, 'io'); }
      else { arms(b, 'hip', 'up'); hand(b, [0.5, 0], open); K(b, { ikL: HIP_HAND(-1), ikR: OFF }, 'io'); }
      K(b + 0.5, { armL: [P.up[0], P.up[1] + 0.25, P.up[2], P.up[3]], armR: [P.up[0], P.up[1] + 0.25, P.up[2], P.up[3]] }, 'sine');
      if (i % 2 === 0) K(b + 0.5, { armR: P.hip }, 'sine'); else K(b + 0.5, { armL: P.hip }, 'sine');
    }
  }
  function bounce(b0, n, o) {
    o = o || {};
    if (o.wide) both(b0, -0.24, 0, 0.24, 0, { lift: 0.04, dur: 0.4 });
    for (let i = 0; i < n; i++) {
      const b = b0 + i, s = i % 2 ? -1 : 1;
      K(b, { hipsY: -0.1, hipsRot: [0.08, s * 0.32, s * 0.14], chest: [-0.04, -s * 0.25, -s * 0.1], head: [0.14, s * 0.1, s * 0.12], sway: [s * 0.05, 0] }, 'sine');
      K(b + 0.5, { hipsY: 0.0, hipsRot: [-0.02, -s * 0.2, -s * 0.1], chest: [0, s * 0.2, s * 0.08], head: [-0.06, -s * 0.1, -s * 0.1], sway: [-s * 0.04, 0] }, 'sine');
      if (o.cheer) { K(b, { armL: [1.8, 0.4, 0.2, 1.3], armR: [1.8, 0.4, -0.2, 1.3] }, 'sine'); K(b + 0.5, { armL: [2.2, 0.35, 0.2, 0.3], armR: [2.2, 0.35, -0.2, 0.3] }, 'sine'); }
      else if (o.pointCam) { K(b, { armL: s > 0 ? P.point : P.pump, armR: s > 0 ? P.pump : P.point }, 'sine'); K(b + 0.5, { armL: P.pump, armR: P.pump }, 'sine'); }
      else { K(b, { armL: [0.7, 0.55, 0, 1.6], armR: [0.6, 0.2, 0, 1.6] }, 'sine'); K(b + 0.5, { armL: [0.6, 0.2, 0, 1.6], armR: [0.7, 0.55, 0, 1.6] }, 'sine'); }
    }
  }
  function grapevine(b0, side) {
    const f = side > 0 ? 'R' : 'L', g = side > 0 ? 'L' : 'R';
    S(b0, f, side * 0.32, 0, { lift: 0.06 }); S(b0 + 1, g, side * 0.1, -0.22, { lift: 0.07, pitch: 0 });
    S(b0 + 2, f, side * 0.44, 0, { lift: 0.06 }); S(b0 + 3, g, side * 0.26, 0.2, { lift: 0.08, pitch: 0.5 });
    for (let i = 0; i < 4; i++) {
      const b = b0 + i, s = i % 2 ? -1 : 1;
      K(b, { sway: [side * 0.06, 0], hipsY: -0.05 }, 'sine'); K(b + 0.5, { hipsY: 0 }, 'sine');
      K(b, { hipsRot: [0.03, s * side * 0.35, side * 0.12], spine: [0, s * side * 0.2, side * 0.1], head: [0, -side * 0.25, -side * 0.1], lookW: 1, lookP: [side * 0.8, 0.3, 1] }, 'sine');
      K(b, { armL: s > 0 ? [0.9, 0.8, 0, 0.9] : [1.2, -0.3, 0.2, 0.6], armR: s > 0 ? [1.2, -0.3, 0.2, 0.6] : [0.9, 0.8, 0, 0.9] }, 'sine');
      hand(b, open, open, 'sine');
    }
    K(b0 + 4, { lookW: 0, lookP: [0, 0, 0] }, 'io');
  }
  function spin(b0, dur, dir, o) {
    o = o || {};
    const y0 = YAW_AT(bt(b0)), n = Math.round(dur * 2);
    K(b0, { yaw: y0, hipsY: -0.05 }, 'io'); K(b0 + dur, { yaw: y0 + dir * Math.PI * 2 }, 'sine');
    for (let k = 1; k <= n; k++) S(b0 + k * 0.5, k % 2 ? 'R' : 'L', (k % 2 ? 1 : -1) * 0.1, 0, { lift: 0.07, dur: 0.5 });
    K(b0, { armL: o.T ? P.T : P.wrap, armR: o.T ? P.T : P.wrap, lookW: 0.25, neck: [0.08, 0, 0], head: [0.05, 0, 0] }, 'io');
    K(b0 + dur, { lookW: 1, head: [0, 0, 0.05], neck: [0, 0, 0] }, 'io');
    K(b0, { hipsRot: [0, 0, 0], chest: [0, 0, 0], spine: [0, 0, 0], sway: [0, 0] }, 'io');
    hand(b0, fist, fist, 'io');
  }
  function kick(b0, foot) {
    const s = foot === 'R' ? 1 : -1, f = foot, g = foot === 'R' ? 'L' : 'R';
    const home = foot === 'R' ? [0.12, 0] : [-0.12, 0];
    S(b0, f, home[0], home[1] + 0.34, { lift: 0.2, dur: 0.5, pitch: -0.5 });   // kick forward
    S(b0 + 0.5, f, home[0] - s * 0.1, -0.15, { lift: 0.06, dur: 0.45 });     // plant back
    S(b0 + 0.75, g, home[0] - s * 0.3, 0.05, { lift: 0.05, dur: 0.45 });      // ball change
    K(b0, { hipsY: -0.02, spine: [-0.28, 0, 0], chest: [-0.15, s * 0.15, 0], hipsRot: [-0.1, s * 0.2, 0], head: [-0.1, s * 0.2, 0], sway: [0, -0.04] }, 'out');
    K(b0 + 0.5, { spine: [0.1, 0, 0], chest: [0, 0, 0], hipsRot: [0.1, 0, 0], head: [0, 0, 0], sway: [0, 0] }, 'sine');
    K(b0, { armL: s > 0 ? P.upBack : P.point, armR: s > 0 ? P.point : P.upBack, handL: s > 0 ? fist : pointH, handR: s > 0 ? pointH : fist }, 'out');
    K(b0 + 0.5, { armL: P.pump, armR: P.pump, handL: open, handR: open }, 'io');
    K(b0 + 0.75, { hipsY: -0.04 }, 'out'); K(b0 + 1.0, { hipsY: 0 }, 'sine');
  }
  function bodyWave(b0, dur) {
    const seg = dur / 4;
    K(b0, { hipsRot: [0.32, 0, 0], hipsY: -0.08, spine: [-0.2, 0, 0], chest: [-0.1, 0, 0], head: [-0.15, 0, 0], armL: P.down, armR: P.down }, 'sine');
    K(b0 + seg, { hipsRot: [-0.15, 0, 0], spine: [0.2, 0, 0], chest: [-0.2, 0, 0], armL: [0.9, 0.2, 0.1, 0.6], armR: P.down }, 'sine');
    K(b0 + 2 * seg, { spine: [-0.1, 0, 0], chest: [0.25, 0, 0], head: [-0.25, 0, 0], armL: P.up, armR: [0.9, 0.2, -0.1, 0.6] }, 'sine');
    K(b0 + 3 * seg, { chest: [0.05, 0, 0], head: [0.2, 0, 0], armL: P.up, armR: P.up }, 'sine');
    K(b0 + dur, { hipsRot: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], hipsY: 0, armL: P.up, armR: P.up }, 'sine');
    hand(b0, open, open, 'sine');
  }
  function hipHop(b0, n) {
    both(b0, -0.26, 0, 0.26, 0, { lift: 0.05, dur: 0.5 });
    for (let i = 0; i < n; i++) {
      const b = b0 + i, s = i % 2 ? -1 : 1;
      K(b, { hipsY: -0.13, hipsRot: [0.28, s * 0.25, s * 0.08], spine: [-0.15, -s * 0.15, 0], chest: [-0.1, -s * 0.2, -s * 0.05], head: [0.15, -s * 0.25, s * 0.15], smile: 0.35, squint: 0.2 }, 'out');
      K(b + 0.5, { hipsRot: [0.18, -s * 0.2, -s * 0.06], chest: [-0.05, s * 0.15, 0], head: [0.1, s * 0.2, -s * 0.1] }, 'sine');
      if (s > 0) { K(b, { ikL: HIP_HAND(-1), ikR: OFF, armR: P.point, handR: pointH, handL: [0.5, 0], ikPointR: 1 }, 'io'); }
      else { K(b, { ikR: HIP_HAND(1), ikL: OFF, armL: P.point, handL: pointH, handR: [0.5, 0], ikPointL: 1 }, 'io'); }
    }
    K(b0 + n, { ikL: OFF, ikR: OFF, ikPointL: 0, ikPointR: 0, smile: 0.6, squint: 0, hipsY: 0 }, 'io');
  }
  function slowSweep(b0, dur) {
    K(b0, { armL: [0.2, 0.3, 0.2, 1.3], armR: [0.25, 0.2, -0.2, 1.4], hipsY: -0.03, happy: 1, smile: 0.9, head: [-0.1, 0.3, 0.1], neck: [0, 0.1, 0] }, 'sine');
    K(b0 + dur * 0.5, { armL: [1.0, 0.9, 0.3, 1.2], armR: [1.6, 0.4, -0.2, 0.9], head: [0.05, -0.3, -0.15], hipsRot: [0, -0.2, 0.1], chest: [0, 0.1, 0] }, 'sine');
    K(b0 + dur, { armL: [1.6, 0.5, 0.3, 0.5], armR: [1.0, 0.8, -0.2, 1.1], head: [0, 0.1, 0.12], hipsRot: [0, 0.15, -0.08], chest: [0, -0.1, 0], happy: 0 }, 'sine');
    hand(b0, open, open, 'sine');
  }
  function dropLow(b0, dur) {
    // slow squat with a hand to the floor, then rise with a hair whip
    both(b0, -0.3, 0.05, 0.3, 0.05, { lift: 0.05, dur: 0.6 });
    K(b0, { hipsY: 0 }, 'sine');
    K(b0 + dur * 0.75, { hipsY: -0.34, spine: [0.35, 0.25, 0.1], chest: [0.15, 0.2, 0], head: [0.25, -0.2, 0], lookW: 1, lookP: [0.4, -0.6, 1.2], armR: [1.35, 0.6, 0.3, 0.3], handR: open, armL: P.hip, handL: [0.5, 0], ikL: HIP_HAND(-1), ikR: OFF, ikFloorR: 1, hipsRot: [0.1, 0, -0.1], happy: 0, smile: 0.3, squint: 0.5 }, 'io');
    K(b0 + dur, { hipsY: -0.1, spine: [0.05, 0, 0], chest: [0, 0, 0], head: [-0.12, 0.9, 0.1], lookW: 1, lookP: [0, 0.2, 1], ikFloorR: 0, ikR: HIP_HAND(1), handR: [0.5, 0], armR: P.hip, armL: P.vUp, handL: fist, hipsRot: [0, -0.3, 0.08], smile: 0.8, happy: 0 }, 'out');
    KT(bt(b0 + dur) + 0.12, { head: [-0.12, -0.9, -0.1], hipsRot: [0, 0.25, -0.05] }, 'out');
    KT(bt(b0 + dur) + 0.3, { head: [-0.05, 0, 0], hipsRot: [0, 0, 0], lookW: 0 }, 'io');
  }
  function jump(b0, h) {
    const dur = 0.5;
    K(b0 - 0.3, { hipsY: -0.12, spine: [0.2, 0, 0], armL: [0.4, -0.5, 0, 0.5], armR: [0.4, -0.5, 0, 0.5] }, 'io'); // anticipation
    J(b0 + dur, dur, 0, 0.1, h);
    K(b0 + dur * 0.5, { hipsY: h * 0.95, spine: [-0.08, 0, 0], armL: [2.25, 0.35, 0.3, 0.25], armR: [2.25, 0.35, -0.3, 0.25], handL: fist, handR: fist, mouth: 0.9, happy: 0, smile: 1, head: [-0.2, 0, 0] }, 'out');
    K(b0 + dur, { hipsY: -0.14, spine: [0.25, 0, 0], armL: [0.5, 0.4, 0, 1.2], armR: [0.5, 0.4, 0, 1.2], head: [0.2, 0, 0], mouth: 0 }, 'in');
    K(b0 + dur + 0.5, { hipsY: 0, spine: [0, 0, 0], armL: P.cheer, armR: P.cheer, head: [0, 0, 0] }, 'sine');
  }
  function finalPose(b) {
    K(b, { armL: P.hip, armR: [2.3, 0.35, 0.3, 0.15], handL: [0.5, 0], handR: pointH, ikL: HIP_HAND(-1), ikR: OFF, ikPointR: 0, hipsY: 0, hipsRot: [0, -0.15, -0.08], chest: [0, 0.12, 0.05], head: [0, 0.18, 0.12], smile: 0.95, mouth: 0, happy: 0, squint: 0.3, sway: [0, 0], spine: [0, 0, 0], neck: [0, 0, 0] }, 'io');
  }

  // ---------- Track: 30 s loop, 48 beats ----------
  // initial stance & pose (also the final pose so the loop is seamless)
  S(-2, 'L', -0.12, 0, { lift: 0, dur: 0.01, imp: 0 }); S(-2, 'R', 0.12, 0, { lift: 0, dur: 0.01, imp: 0 });
  finalPose(0); K(0, { yaw: 0, lookW: 0, lookP: [0, 0, 0] }, 'io');
  stepTouch(0, 4, 1); stepTouch(4, 4, -1);
  bounce(8, 4); hipHop(12, 4);
  kick(16, 'R'); kick(17, 'L'); spin(18, 2, 1, { T: true });
  grapevine(20, 1); bodyWave(24, 2); bounce(26, 2, { cheer: true });
  spin(28, 2, 1);                                   // 28..30
  slowSweep(31, 2);                                 // breakdown: slow
  dropLow(33, 3);                                   // 33..36
  K(37, { armL: [0.3, -0.6, 0, 0.5], armR: [0.3, -0.6, 0, 0.5], ikL: OFF, ikR: OFF, handL: open, handR: open, smile: 0.5, head: [0.1, 0, 0], lookW: 0 }, 'io');
  jump(38, 0.32);                                   // THE DROP (24.1 s)
  bounce(39, 3, { cheer: true, wide: true });        // 39..42
  spin(42, 2, -1, { T: true });                     // 42..44
  stepTouch(44, 2, 1);                              // 44..46
  both(46, -0.12, 0, 0.12, 0, { lift: 0.05, dur: 0.5 });
  K(46, { ikL: OFF, ikR: OFF, hipsRot: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], armL: P.down, armR: P.down, handL: open, handR: open }, 'io');
  finalPose(47);
  K(46.9, { yaw: YAW_AT(bt(44)) }, 'io');
  // IK resets where not set by moves
  K(0, { ikPointL: 0, ikPointR: 0, ikFloorR: 0, happy: 0, mouth: 0, squint: 0, smile: 0.6, browIn: 0, sad: 0 }, 'io');
  K(31, { ikPointL: 0, ikPointR: 0 }, 'io'); K(39, { ikFloorR: 0, ikL: OFF, ikR: OFF, happy: 0, squint: 0, smile: 1 }, 'io');
  K(44, { happy: 0, squint: 0, smile: 0.7, ikPointL: 0, ikPointR: 0 }, 'io');

  // ---------- Build tracks ----------
  const HOLD = { happy: 1, squint: 1, smile: 1, browIn: 1, sad: 1, mouth: 1, ikL: 1, ikR: 1, ikPointL: 1, ikPointR: 1, ikFloorR: 1, lookW: 1, lookP: 1, handL: 1, handR: 1 };
  const TR = {}; for (const ch in KEYS) TR[ch] = new R.Track(KEYS[ch], 'io', HOLD[ch]);
  function YAW_AT(t) { const k = KEYS.yaw || []; let v = 0; for (const kk of k) if (kk[0] <= t) v = kk[1]; return v; }
  const path = (t) => [0, 0];
  // foot events: world targets
  const yawAt = (t) => (TR.yaw ? TR.yaw.get(t) : 0);
  for (const f of ['L', 'R']) {
    steps[f].sort((a, b) => a.t - b.t);
    for (const e of steps[f]) { const y = yawAt(e.t), c = Math.cos(y), s = Math.sin(y); e.wx = e.x * c + e.z * s; e.wz = -e.x * s + e.z * c; }
  }
  // ---------- Foot evaluation ----------
  const _v = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _pole = new T.Vector3(), _cam = new T.Vector3();
  function foot(f, t, out) {
    const ev = steps[f]; let base = ev[0], next = null;
    for (let i = 0; i < ev.length; i++) { if (ev[i].t <= t) base = ev[i]; else { next = ev[i]; break; } }
    let lift = 0, pitch = base.pitch, s = 1;
    out.set(base.wx, 0, base.wz);
    if (next) {
      const t0 = next.t - next.dur;
      if (t >= t0) { s = R.clamp((t - t0) / next.dur, 0, 1); const e = R.ease.sine(s); out.set(base.wx + (next.wx - base.wx) * e, 0, base.wz + (next.wz - base.wz) * e); lift = next.lift * Math.pow(Math.sin(Math.PI * s), 0.8); pitch = base.pitch + (next.pitch - base.pitch) * R.smooth(R.clamp(s * 1.6, 0, 1)) + (next.air ? 0 : 0.3 * Math.sin(Math.PI * s)); }
    }
    return { lift, pitch, s, land: base.t, imp: base.imp, next };
  }

  // ---------- Face helpers ----------
  const blinkTimes = []; for (let k = 0; k < 14; k++) blinkTimes.push(0.7 + k * 2.3 + R.hash(k * 7.1) * 1.4);
  const winks = [[bt(12), 0.35], [bt(47), 0.5]];
  function blinkAt(t) { let b = 0; for (const bt0 of blinkTimes) { const d = t - bt0; if (d >= 0 && d < 0.16) b = Math.max(b, Math.sin(Math.PI * d / 0.16)); } return b; }
  function winkAt(t) { let w = 0; for (const [t0, dur] of winks) { const d = t - t0; if (d >= 0 && d < dur) w = Math.max(w, Math.sin(Math.PI * d / dur)); } return w; }
  const singSections = { 1: 0.45, 2: 0.5, 5: 0.55 };

  // ---------- Pose evaluation ----------
  const _q = new T.Quaternion();
  const _h = new T.Vector3(), _ank = new T.Vector3(), _ank2 = new T.Vector3(), _fo = { L: new T.Vector3(), R: new T.Vector3() };
    function pose(t) {
    const g = (ch) => (TR[ch] ? TR[ch].get(t) : 0);
    B.set(t);
    const yaw = g('yaw'), c = Math.cos(yaw), s = Math.sin(yaw);
    const sway = g('sway'), path = [0, 0];
    D.root.position.set(path[0] + sway[0] * c + sway[1] * s, STAGE_Y, path[1] - sway[0] * s + sway[1] * c);
    D.root.rotation.set(0, yaw, 0);
    // hips: authored + kick pop + landing dips
    let hy = HIP_BASE + g('hipsY') + 0.02 * Math.sin(Math.PI * (1 - B.hit));
    let land = 0;
    for (const f of ['L', 'R']) { const st = foot(f, t, _v); const d = t - st.land; if (d >= 0) { land += st.imp * Math.exp(-d / 0.1) * (st.next ? 1 : 1); } }
    hy -= 0.025 * land;
    D.hips.position.y = hy;
    const hr = g('hipsRot'); D.hips.rotation.set(hr[0], hr[2], hr[1], 'YXZ');
    D.torso(g('spine'), g('chest'), g('neck'), g('head'));
    D.shoulders([0, 0.04], [0, -0.04]);
    const aL = g('armL'), aR = g('armR');
    D.armFK(-1, aL[0], aL[1], aL[2], aL[3]); D.armFK(1, aR[0], aR[1], aR[2], aR[3]);
    const hL = g('handL'), hR = g('handR');
    D.hand(-1, hL[0], hL[1]); D.hand(1, hR[0], hR[1]);
    D.update();
    // legs IK with reach clamp
    const yaws = yawAt(Math.max(0, t - 0.16));
    for (let it = 0; it < 2; it++) {
      for (const [f, sd] of [['L', -1], ['R', 1]]) {
        const st = foot(f, t, _v);
        _ank.set(_v.x, STAGE_Y + ANK + st.lift + Math.abs(Math.sin(st.pitch)) * 0.1, _v.z);
        // reach clamp: hips may not be higher than the straight-leg limit allows
        D.worldPos(D.hips, _h); _v2.set(sd * 0.09, -0.06, 0).applyQuaternion(D.worldQuat(D.hips, _q)).add(_h);
        const hd = Math.hypot(_ank.x - _v2.x, _ank.z - _v2.z);
        const maxUp = Math.sqrt(Math.max(0, (L1 + L2 - 0.02) ** 2 - hd * hd));
        const lim = _ank.y + maxUp + 0.06 - STAGE_Y;
        if (D.hips.position.y > lim) { D.hips.position.y = lim; D.update(); }
        _pole.set(s * 0.9, 0, c).multiplyScalar(0.85).add(_v3.set(c * sd * 0.15, 0, -s * sd * 0.15));
        D.legIK(sd, _ank, yaws + sd * 0.08, st.pitch, 0, _pole.normalize());
        _fo[f].copy(_ank);
      }
    }
    D.update();
    // arms IK: hand-on-hip (hips frame), point-at-camera, floor touch
    for (const [sd, key] of [[-1, 'L'], [1, 'R']]) {
      const ik = g('ik' + key), pt = g('ikPoint' + key), fl = sd > 0 ? g('ikFloorR') : 0;
      if (ik[0] > 0.001) {
        D.worldPos(D.hips, _h); D.worldQuat(D.hips, _q);
        _v.set(ik[1], ik[2], ik[3]).applyQuaternion(_q).add(_h);
        const handQ = new T.Quaternion().setFromEuler(new T.Euler(0.3, 0, -sd * 1.25, 'ZXY'));
        D.armIK(sd, _v, _v2.set(sd * 0.6, 0.3, -1).normalize(), ik[0], handQ);
      }
      if (pt > 0.001) {
        D.worldPos(sd < 0 ? D.shL : D.shR, _h);
        _v.copy(camera.position).sub(_h).normalize().multiplyScalar(0.46).add(_h);
        D.armIK(sd, _v, _v2.set(sd * 0.5, -0.3, -1).normalize(), pt * 0.9, null);
        D.handAim(sd, _v3.copy(camera.position).sub(_h).normalize());
      }
      if (fl > 0.001) {
        D.worldPos(D.hips, _h); D.worldQuat(D.hips, _q);
        _v.set(0.3, -0.62, 0.25).applyQuaternion(_q).add(_h);
        D.armIK(sd, _v, _v2.set(sd * 0.8, -0.2, -0.6).normalize(), fl, null);
      }
    }
    D.update();
    // look-at (camera by default) + face
    const lw = g('lookW'), lp = g('lookP');
    D.worldPos(D.head, _h).add(_v.set(0, 0.13, 0).applyQuaternion(D.worldQuat(D.head, _q)));
    if (lw > 0.001) { _v.set(lp[0], lp[1], lp[2]); _v.applyAxisAngle(_v2.set(0, 1, 0), yaw).add(_h).y += lp[1]; _cam.copy(_h).lerp(_v, lw); D.lookAt(_cam, 1, 1); }
    else D.lookAt(window.CAMERA ? (CAMERA.update(t), camera.position) : camera.position, 1, 1);  // camera at THIS time (keeps the pose a pure function of t)
    D.update();
    // face
    const sing = singSections[B.section] || 0;
    const mouth = Math.max(g('mouth'), sing * B.pulse * (1 - g('happy')));
    const sm = g('smile');
    D.face({ smile: sm, mouth, blink: blinkAt(t), winkR: winkAt(t), squint: g('squint') + sm * 0.3 * 0, happyEyes: g('happy'), browUp: 0.35 * B.hit, browIn: B.section === 2 ? 0.35 : 0, sad: g('sad') });
    D.update();
  }

  // feet helpers for camera / fx
  window.CHOREO = { TR, pose, steps, bt, footAnkle: (f, out) => out.copy(_fo[f]), lastLand: (t) => land,
    debugFace: (t) => ({ blink: blinkAt(t), winkR: winkAt(t), happy: TR.happy ? TR.happy.get(t) : 0, squint: TR.squint ? TR.squint.get(t) : 0, smile: TR.smile ? TR.smile.get(t) : 0, blinks: blinkTimes.map((x) => +x.toFixed(2)) }) };
})();
