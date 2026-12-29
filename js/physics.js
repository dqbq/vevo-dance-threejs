// Physics: verlet hair chains (ponytail, side locks) and a pleated skirt cloth.
// Stateful by design; stepping is deterministic given the rig poses (fixed sub-steps).
(function () {
  const T = THREE, R = RIG, D = window.DANCER;
  const V = () => new T.Vector3();
  const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = new T.Quaternion(), _m = new T.Matrix4(), _inv = new T.Matrix4();
  const GRAV = -9.8;
  const HAIR = new T.Color(0x2a1b4e), PINK = new T.Color(0xff5fb0);

  // ---------- Collision world (rebuilt each sub-step from the rig) ----------
  const spheres = [], capsules = [];
  function gatherColliders() {
    spheres.length = 0; capsules.length = 0;
    D.worldPos(D.head, _a); D.worldQuat(D.head, _q);
    spheres.push({ c: _e.set(0, 0.13, 0).applyQuaternion(_q).add(_a).clone(), r: 0.242 });
    D.worldPos(D.chest, _a); D.worldPos(D.neck, _b); capsules.push({ a: _a.clone(), b: _b.clone(), r: 0.19 });
    D.worldPos(D.thL, _a); D.worldPos(D.snL, _b); capsules.push({ a: _a.clone(), b: _b.clone(), r: 0.095 });
    D.worldPos(D.thR, _a); D.worldPos(D.snR, _b); capsules.push({ a: _a.clone(), b: _b.clone(), r: 0.095 });
    D.worldPos(D.snL, _a); D.worldPos(D.ftL, _b); capsules.push({ a: _a.clone(), b: _b.clone(), r: 0.075 });
    D.worldPos(D.snR, _a); D.worldPos(D.ftR, _b); capsules.push({ a: _a.clone(), b: _b.clone(), r: 0.075 });
  }
  function pushOutSphere(p, c, r) { _c.subVectors(p, c); const l = _c.length(); if (l < r && l > 1e-6) p.addScaledVector(_c, (r - l) / l); }
  function pushOutCapsule(p, c, grow) {
    _c.subVectors(c.b, c.a); const l2 = _c.lengthSq();
    const t = l2 > 1e-8 ? R.clamp(_d.subVectors(p, c.a).dot(_c) / l2, 0, 1) : 0;
    _c.copy(c.a).lerp(c.b, t);
    _d.subVectors(p, _c); const l = _d.length(); const r = c.r + (grow || 0);
    if (l < r && l > 1e-6) p.addScaledVector(_d, (r - l) / l);
  }

  // ---------- Hair chain ----------
  const SEG = 10;
  function makeTube(n, rad, ringColors, mat) {
    const pos = new Float32Array(n * SEG * 3), nor = new Float32Array(n * SEG * 3);
    const idx = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j, b = i * SEG + (j + 1) % SEG, c = (i + 1) * SEG + j, d = (i + 1) * SEG + (j + 1) % SEG;
      idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx);
    if (ringColors) { const col = new Float32Array(n * SEG * 3); for (let i = 0; i < n; i++) for (let j = 0; j < SEG; j++) { const o = (i * SEG + j) * 3, c = ringColors(i / (n - 1)); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(col, 3)); }
    const m = new T.Mesh(g, mat); m.frustumCulled = false; return m;
  }
  const hairMat = () => new T.MeshToonMaterial({ color: 0xffffff, gradientMap: DANCER_MAT.hair.gradientMap, vertexColors: true });
  const outlineMat = () => DANCER_TEX.outline(0);
  const _t1 = V(), _n1 = V(), _b1 = V(), _up = V();
  function updateTube(mesh, pts, rad) {
    const n = pts.length, pos = mesh.geometry.attributes.position.array, nor = mesh.geometry.attributes.normal.array;
    _up.set(0, 0, 1);
    for (let i = 0; i < n; i++) {
      _t1.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      // parallel transport: project the previous normal perpendicular to the new tangent
      _n1.copy(_up).addScaledVector(_t1, -_up.dot(_t1));
      if (_n1.lengthSq() < 1e-6) _n1.crossVectors(_t1, _e.set(1, 0, 0).sub(_t1).cross(_t1));
      if (_n1.lengthSq() < 1e-6) _n1.set(0, 0, 1).addScaledVector(_t1, -_t1.z);
      _n1.normalize();
      _b1.crossVectors(_t1, _n1).normalize(); _up.copy(_n1);
      const r = rad[i];
      for (let j = 0; j < SEG; j++) {
        const ang = j / SEG * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        const nx = _n1.x * ca + _b1.x * sa, ny = _n1.y * ca + _b1.y * sa, nz = _n1.z * ca + _b1.z * sa, o = (i * SEG + j) * 3;
        pos[o] = pts[i].x + nx * r; pos[o + 1] = pts[i].y + ny * r; pos[o + 2] = pts[i].z + nz * r;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.attributes.normal.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }
  class Chain {
    constructor(n, segLen, r0, r1, stiff, ringColors) {
      this.n = n; this.L = segLen; this.stiff = stiff;
      this.p = []; this.prev = []; this.rad = []; this._anchor = V(); this._dir = V();
      for (let i = 0; i < n; i++) { this.p.push(V()); this.prev.push(V()); this.rad.push(r0 + (r1 - r0) * i / (n - 1)); }
      this.mesh = makeTube(n, this.rad, ringColors || (() => HAIR), hairMat()); scene.add(this.mesh);
      this.hull = makeTube(n, this.rad.map((r) => r + 0.011), null, outlineMat()); scene.add(this.hull);
    }
    reset(anchorW, dirW) { for (let i = 0; i < this.n; i++) { this.p[i].copy(anchorW).addScaledVector(dirW, this.L * i); this.prev[i].copy(this.p[i]); } }
    step(dt, anchorW, restDirW, groundY, damping, bend) {
      const n = this.n, dt2 = dt * dt, k = this.stiff * (dt * 120), pts = this.p, pr = this.prev;
      this._anchor.copy(anchorW); this._dir.copy(restDirW); anchorW = this._anchor; restDirW = this._dir; // keep safe from scratch reuse
      for (let i = 1; i < n; i++) {
        _a.subVectors(pts[i], pr[i]).multiplyScalar(damping); pr[i].copy(pts[i]);
        pts[i].add(_a); pts[i].y += GRAV * dt2;
        if (bend) _b.copy(restDirW).applyAxisAngle(bend.axis, bend.ang[i]); else _b.copy(restDirW);   // optional per-segment rest curl
        _b.multiplyScalar(this.L).add(pts[i - 1]);
        pts[i].lerp(_b, k * Math.pow(1 - i / n, 2));
      }
      pts[0].copy(anchorW);
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < n - 1; i++) {
          _c.subVectors(pts[i + 1], pts[i]); const l = _c.length() || 1e-6, corr = (l - this.L) / l;
          if (i === 0) pts[i + 1].addScaledVector(_c, -corr); else { pts[i].addScaledVector(_c, corr * 0.5); pts[i + 1].addScaledVector(_c, -corr * 0.5); }
        }
        for (let i = 1; i < n; i++) {
          const p = pts[i], r = this.rad[i];
          if (i > 1) pushOutSphere(p, spheres[0].c, spheres[0].r + r * 0.5);
          for (const c of capsules) pushOutCapsule(p, c, r * 0.5);
          if (p.y < groundY + r) p.y = groundY + r;
        }
        pts[0].copy(anchorW);
      }
    }
    sync() { updateTube(this.mesh, this.p, this.rad); updateTube(this.hull, this.p, this.rad.map((r) => r + 0.011)); }
  }

  // ---------- Skirt cloth ----------
  class Skirt {
    constructor(cols, rows) {
      this.cols = cols; this.rows = rows; this.n = cols * rows;
      this.rRow = [0.215, 0.235, 0.255, 0.285, 0.315, 0.345]; this.y0 = 0.14; this.dy = 0.065;
      this.p = []; this.prev = []; this.local = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const a = c / cols * Math.PI * 2, rr = this.rRow[r], zs = 0.8 + 0.2 * r / (rows - 1); // elliptical waist -> round hem
        this.local.push(new T.Vector3(Math.cos(a) * rr, this.y0 - r * this.dy, Math.sin(a) * rr * zs));
        this.p.push(V()); this.prev.push(V());
      }
      const id = (c, r) => r * cols + ((c % cols) + cols) % cols;
      this.links = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (r < rows - 1) this.links.push([id(c, r), id(c, r + 1), this.local[id(c, r)].distanceTo(this.local[id(c, r + 1)]), 1]);
        if (r > 0) this.links.push([id(c, r), id(c + 1, r), this.local[id(c, r)].distanceTo(this.local[id(c + 1, r)]), 1]);
        if (r < rows - 1) { this.links.push([id(c, r), id(c + 1, r + 1), this.local[id(c, r)].distanceTo(this.local[id(c + 1, r + 1)]), 0.55]); this.links.push([id(c + 1, r), id(c, r + 1), this.local[id(c + 1, r)].distanceTo(this.local[id(c, r + 1)]), 0.55]); }
      }
      this.build();
    }
    build() {
      const cols = this.cols, rows = this.rows, vps = rows * 2;
      const pos = new Float32Array(cols * vps * 3), col = new Float32Array(cols * vps * 3), idx = [];
      const cA = new T.Color(0x8a64f0), cB = new T.Color(0x6a44d6);
      for (let c = 0; c < cols; c++) {
        const cc = c % 2 ? cB : cA;
        for (let k = 0; k < vps; k++) { const o = (c * vps + k) * 3; col[o] = cc.r; col[o + 1] = cc.g; col[o + 2] = cc.b; }
        for (let r = 0; r < rows - 1; r++) { const a = c * vps + r, b = c * vps + r + 1, d = c * vps + rows + r, e = c * vps + rows + r + 1; idx.push(a, d, b, b, d, e); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array(cols * vps * 3), 3)); g.setIndex(idx);
      this.geo = g; this.vps = vps;
      this.mesh = new T.Mesh(g, DANCER_MAT.skirt); this.mesh.frustumCulled = false; this.mesh.name = 'skirt'; scene.add(this.mesh);
    }
    reset() { for (let i = 0; i < this.n; i++) { this.p[i].copy(this.local[i]).applyMatrix4(D.hips.matrixWorld); this.prev[i].copy(this.p[i]); } }
    step(dt, groundY) {
      const cols = this.cols, rows = this.rows, pts = this.p, pr = this.prev, dt2 = dt * dt;
      for (let i = cols; i < this.n; i++) {
        _a.subVectors(pts[i], pr[i]).multiplyScalar(0.965); pr[i].copy(pts[i]);
        pts[i].add(_a); pts[i].y += GRAV * dt2;
        _b.copy(this.local[i]).applyMatrix4(D.hips.matrixWorld);           // rest pose in world: shape memory
        pts[i].lerp(_b, 0.03 * (dt * 120) * (0.35 + (i / cols | 0) / rows));
      }
      _inv.copy(D.hips.matrixWorld).invert();
      for (let it = 0; it < 3; it++) {
        for (let c = 0; c < cols; c++) pts[c].copy(this.local[c]).applyMatrix4(D.hips.matrixWorld);
        for (const [a, b, len, w] of this.links) {
          _c.subVectors(pts[b], pts[a]); const l = _c.length() || 1e-6, corr = (l - len) / l * 0.5 * w;
          if (a < cols) pts[b].addScaledVector(_c, -corr * 2); else { pts[a].addScaledVector(_c, corr); pts[b].addScaledVector(_c, -corr); }
        }
        for (let i = cols; i < this.n; i++) {
          const p = pts[i];
          for (const c of capsules) pushOutCapsule(p, c, 0.0);
          _d.copy(p).applyMatrix4(_inv);
          if (_d.y > -0.24) { const minR = 0.2 * R.smooth(R.clamp((_d.y + 0.34) / 0.34, 0, 1)); const hr = Math.hypot(_d.x, _d.z * 1.25); if (hr < minR && hr > 1e-5) { const s = minR / hr; _d.x *= s; _d.z *= s; p.copy(_d).applyMatrix4(D.hips.matrixWorld); } }
          if (p.y < groundY + 0.015) p.y = groundY + 0.015;
        }
      }
      for (let c = 0; c < cols; c++) pts[c].copy(this.local[c]).applyMatrix4(D.hips.matrixWorld);
    }
    sync() {
      const cols = this.cols, rows = this.rows, vps = this.vps, pos = this.geo.attributes.position.array;
      for (let c = 0; c < cols; c++) for (let k = 0; k < vps; k++) {
        const idx = k < rows ? k * cols + c : (k - rows) * cols + (c + 1) % cols, p = this.p[idx], o = (c * vps + k) * 3;
        pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z;
      }
      this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
    }
  }

  // ---------- Public ----------
  const P = { chains: [], skirt: null, t: -1, dt: 1 / 120, groundY: 0 };
  const anchorW = V(), dirW = V(), headQ = new T.Quaternion();
  function anchors() { D.worldQuat(D.head, headQ); }
  P.init = function (groundY) {
    P.groundY = groundY || 0;
    const ponyColors = (t) => (t > 0.75 ? HAIR.clone().lerp(PINK, (t - 0.75) / 0.25) : HAIR);
    const pony = new Chain(11, 0.08, 0.07, 0.028, 0.02, ponyColors), lockL = new Chain(7, 0.062, 0.038, 0.016, 0.09), lockR = new Chain(7, 0.062, 0.038, 0.016, 0.09);
    // side locks curl toward the cheek at the top and flare out at the bottom (rest angles around the head's forward axis)
    const lockDir = new T.Vector3(0, -1, 0.15).normalize(), lockBend = (sd) => ({ axis: new T.Vector3(), ang: new Float32Array([0, 0.35, 0.3, 0.15, -0.05, -0.2, -0.3]).map((a) => a * -Math.sign(sd)) });
    P.chains = [{ c: pony, a: D.ponyAnchor, d: D.PONY_DIR }, { c: lockL, a: D.lockAnchor[0], d: lockDir, bend: lockBend(D.lockAnchor[0].position.x) }, { c: lockR, a: D.lockAnchor[1], d: lockDir, bend: lockBend(D.lockAnchor[1].position.x) }];
    P.skirt = new Skirt(24, 6);
    P.reset();
  };
  P.reset = function () {
    gatherColliders(); anchors();
    for (const ch of P.chains) { D.worldPos(ch.a, _a); _b.copy(ch.d).applyQuaternion(headQ); ch.c.reset(_a, _b); }
    P.skirt.reset(); P.t = -1; P.sync(); if (window.FX) FX.reset();
  };
  // Advance from the last stepped time to t; the rig is posed through `pose(t)` at each sub-step.
  P.advance = function (t, pose) {
    if (P.t < 0 || t < P.t - 1e-4) { pose(0); P.reset(); P.t = 0; }
    let guard = 0;
    while (P.t < t - 1e-6 && guard++ < 4000) {
      const dt = Math.min(P.dt, t - P.t);
      pose(P.t); gatherColliders(); anchors();
      for (const ch of P.chains) { D.worldPos(ch.a, _a); _b.copy(ch.d).applyQuaternion(headQ); if (ch.bend) ch.bend.axis.set(0, 0, 1).applyQuaternion(headQ); ch.c.step(dt, _a, _b, P.groundY, 0.975, ch.bend); }
      P.skirt.step(dt, P.groundY);
      if (window.FX) FX.step(dt, P.t);
      P.t += dt;
    }
    P.t = t;
  };
  P.sync = function () { for (const ch of P.chains) ch.c.sync(); P.skirt.sync(); };
  window.PHYS = P;
})();
