// FX: confetti cannons, stage sparks, landing shockwaves, pyro jets. Deterministic CPU sims stepped with the physics.
(function () {
  const T = THREE, R = RIG, B = window.BEAT, D = window.DANCER;
  const SY = 0.42;
  const radial = window.DANCER_TEX.radial;
  const glowTex = radial(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
  const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 40, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); return t; })();
  const flameTex = radial(128, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.7)'], [0.7, 'rgba(255,255,255,0.15)'], [1, 'rgba(255,255,255,0)']]);

  // ---------- Confetti ----------
  const CN = 320;
  const confetti = new T.InstancedMesh(new T.PlaneGeometry(0.07, 0.045), new T.MeshBasicMaterial({ side: T.DoubleSide, fog: true }), CN);
  confetti.frustumCulled = false; confetti.layers.set(1);
  const cp = [], cv = [], cr = [], cs = [], cl = [], csize = [];
  const palette = [0xff2e88, 0x35e6ff, 0xffc94d, 0xffffff, 0x9b5cff, 0xff8fb3];
  for (let i = 0; i < CN; i++) { cp.push(new T.Vector3(0, -100, 0)); cv.push(new T.Vector3()); cr.push(new T.Euler()); cs.push(new T.Vector3()); cl.push(0); csize.push(1); confetti.setColorAt(i, new T.Color(palette[i % palette.length])); }
  confetti.instanceColor.needsUpdate = true; scene.add(confetti);
  let cHead = 0;
  function burst(origin, dir, n, spread, speed) {
    for (let k = 0; k < n; k++) { const i = cHead; cHead = (cHead + 1) % CN;
      cp[i].copy(origin); const r1 = R.hash(i * 1.3 + B.t * 7) - 0.5, r2 = R.hash(i * 2.7 + B.t * 3) - 0.5, r3 = R.hash(i * 4.1 + B.t) - 0.5;
      cv[i].copy(dir).multiplyScalar(speed * (0.6 + R.hash(i * 5.9 + B.t) * 0.8)).add(_v.set(r1, r2, r3).multiplyScalar(spread));
      cs[i].set((R.hash(i * 7.7) - 0.5) * 14, (R.hash(i * 9.1) - 0.5) * 14, (R.hash(i * 3.7) - 0.5) * 14);
      cr[i].set(R.hash(i) * 6, R.hash(i * 2) * 6, R.hash(i * 3) * 6); cl[i] = 4 + R.hash(i * 6.1) * 2.5; csize[i] = 0.7 + R.hash(i * 8.3) * 0.6; }
  }
  const CONF = [ // [time, cannon: -1 left | 1 right | 0 both, count]
    [24.06, 0, 110], [24.2, 0, 60], [7.98, 1, 36], [15.45, -1, 36], [27.8, 0, 70], [29.6, 0, 40],
  ];
  let confIdx = 0;

  // ---------- Sparks ----------
  const SN = 360; const sGeo = new T.BufferGeometry(); sGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 3), 3)); sGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(SN * 3), 3));
  const sparks = new T.Points(sGeo, new T.PointsMaterial({ map: glowTex, size: 0.09, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
  sparks.frustumCulled = false; sparks.layers.set(1); scene.add(sparks);
  const sp = [], sv = [], sl = [], sc = []; for (let i = 0; i < SN; i++) { sp.push(new T.Vector3(0, -100, 0)); sv.push(new T.Vector3()); sl.push(0); sc.push(new T.Color()); }
  let sHead = 0;
  function sparkBurst(pos, n, speed, color, up) { for (let k = 0; k < n; k++) { const i = sHead; sHead = (sHead + 1) % SN; const a = R.hash(i * 1.9 + B.t * 5) * Math.PI * 2; sp[i].copy(pos); sp[i].x += (R.hash(i * 2.3 + B.t) - 0.5) * 0.3; sp[i].z += (R.hash(i * 3.1 + B.t) - 0.5) * 0.3; const s = speed * (0.5 + R.hash(i * 4.4 + B.t) * 0.9); sv[i].set(Math.cos(a) * s * (up ? 0.5 : 1), s * (up ? 1 : 0.9), Math.sin(a) * s * (up ? 0.5 : 1)); sl[i] = 0.6 + R.hash(i * 7.2) * 0.5; sc[i].set(color).offsetHSL(0, 0, (R.hash(i * 9.9) - 0.5) * 0.3); } }

  // ---------- Shockwaves ----------
  const waves = []; for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, color: 0xff9ad8, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.y = SY + 0.012; m.visible = false; m.layers.set(1); scene.add(m); waves.push({ m, t0: -10 }); }
  let wIdx = 0;
  function shockwave(pos) { const w = waves[wIdx]; wIdx = (wIdx + 1) % waves.length; w.t0 = B.t; w.m.position.x = pos.x; w.m.position.z = pos.z; w.m.visible = true; }

  // ---------- Pyro jets ----------
  const pyroGeo = new T.PlaneGeometry(0.55, 1.8); pyroGeo.translate(0, 0.9, 0);
  const pyros = []; for (let i = 0; i < 6; i++) { const m = new T.Mesh(pyroGeo, new T.MeshBasicMaterial({ map: flameTex, color: 0xffb347, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.set(-2.5 + i, SY, -2.25); m.layers.set(1); scene.add(m); pyros.push(m); }
  const PYRO = [[24.06, 0.7], [7.98, 0.3], [19.79, 0.25], [29.62, 0.38], [15.45, 0.3]];
  function pyroEnv(t) { let e = 0; for (const [t0, dur] of PYRO) { const d = t - t0; if (d >= 0 && d < dur) e = Math.max(e, Math.sin(Math.PI * Math.pow(d / dur, 0.6))); } return e; }

  const _v = new T.Vector3(), _m = new T.Matrix4(), _q = new T.Quaternion();
  const FX = {
    // called from the physics sub-step loop (dt small, pose is current)
    step(dt, t) {
      B.set(t);
      while (confIdx < CONF.length && t >= CONF[confIdx][0]) { const [, side, n] = CONF[confIdx];
        for (const s of (side === 0 ? [-1, 1] : [side])) burst(_v.set(s * 2.3, SY + 0.55, 1.7), new T.Vector3(s * 0.55, 0.85, 0.35).normalize(), n, 2.2, 5.5); confIdx++; }
      const last = B.lastKick(t);
      if (last >= 0 && t - last < dt * 1.5 && (B.section === 2 || B.section === 5)) { const a = R.hash(last * 1.7) * Math.PI * 2; sparkBurst(_v.set(Math.cos(a) * 2.3, SY + 0.02, Math.sin(a) * 2.3), 10, 1.6, 0xffc94d, true); }
      for (const [tt, n] of [[24.37, 36], [29.82, 30], [17.92, 20], [27.78, 20]]) if (Math.abs(t - tt) < dt * 0.5) { sparkBurst(D.root.position, n, 2.6, 0xff2e88, true); shockwave(D.root.position); }
      // integrate confetti
      for (let i = 0; i < CN; i++) { if (cl[i] <= 0) continue; cl[i] -= dt; const p = cp[i], v = cv[i];
        v.y -= 4.5 * dt; v.multiplyScalar(0.985); v.x += Math.sin(t * 7 + i) * 0.9 * dt; v.z += Math.cos(t * 6 + i * 1.3) * 0.9 * dt;
        p.addScaledVector(v, dt); cr[i].x += cs[i].x * dt; cr[i].y += cs[i].y * dt; cr[i].z += cs[i].z * dt;
        if (p.y < SY + 0.01 && p.lengthSq() < 9.5) { p.y = SY + 0.01; v.set(0, 0, 0); cs[i].set(0, 0, 0); cr[i].set(-Math.PI / 2, 0, R.hash(i) * 6); cl[i] = Math.min(cl[i], 1.2); }
        if (cl[i] < 0.3) csize[i] = Math.max(0, cl[i] / 0.3) * csize[i]; }
      // integrate sparks
      for (let i = 0; i < SN; i++) { if (sl[i] <= 0) continue; sl[i] -= dt; sv[i].y -= 5.5 * dt; sp[i].addScaledVector(sv[i], dt); if (sp[i].y < SY) { sp[i].y = SY; sv[i].y *= -0.3; } }
    },
    // per frame: write GPU buffers
    update(t) {
      B.set(t);
      for (let i = 0; i < CN; i++) { const alive = cl[i] > 0 && cp[i].y > -50; const s = alive ? csize[i] : 0; _m.compose(cp[i], _q.setFromEuler(cr[i]), _v.set(s, s, s)); confetti.setMatrixAt(i, _m); }
      confetti.instanceMatrix.needsUpdate = true;
      const pa = sGeo.attributes.position.array, ca = sGeo.attributes.color.array;
      for (let i = 0; i < SN; i++) { const a = Math.max(0, sl[i] / 1.1); pa[i * 3] = sp[i].x; pa[i * 3 + 1] = sp[i].y; pa[i * 3 + 2] = sp[i].z; ca[i * 3] = sc[i].r * a; ca[i * 3 + 1] = sc[i].g * a; ca[i * 3 + 2] = sc[i].b * a; if (sl[i] <= 0) pa[i * 3 + 1] = -100; }
      sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
      for (const w of waves) { const d = t - w.t0; if (d >= 0 && d < 0.55 && w.m.visible) { const s = 0.4 + d * 3.4; w.m.scale.set(s, s, 1); w.m.material.opacity = 0.9 * (1 - d / 0.55); w.m.material.color.set(B.section === 5 ? 0xffffff : 0xff9ad8); } else w.m.visible = false; }
      const env = pyroEnv(t); for (let i = 0; i < pyros.length; i++) { const m = pyros[i]; m.visible = env > 0.01; m.scale.set(1 + 0.3 * env, 0.15 + env * 1.1 * (0.8 + 0.2 * Math.sin(t * 40 + i)), 1); m.material.opacity = env * 0.95; m.material.color.setHSL(0.08 - 0.05 * (i % 3) / 2, 1, 0.6); m.quaternion.copy(camera.quaternion); m.rotateZ(Math.sin(t * 30 + i) * 0.08); }
    },
    reset() { confIdx = 0; for (let i = 0; i < CN; i++) { cl[i] = 0; cp[i].set(0, -100, 0); } for (let i = 0; i < SN; i++) { sl[i] = 0; sp[i].set(0, -100, 0); } for (const w of waves) { w.m.visible = false; w.t0 = -10; } },
  };
  window.FX = FX;
})();
