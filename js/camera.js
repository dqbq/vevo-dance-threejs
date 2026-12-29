// Cinematic camera: shot list keyed to the song, tracking targets on the dancer, handheld shake, focus pulls.
(function () {
  const T = THREE, R = RIG, D = window.DANCER, B = window.BEAT;
  // look targets: 'hips' | 'chest' | 'head' | fixed world point
  const SHOTS = [
    { t0: 0.0, t1: 3.75, from: [1.7, 2.75, 10.6, 34], to: [0.7, 2.45, 8.2, 30], look: 'chest', aperture: 0.3, shake: 0.4, ease: 'sine' },
    { t0: 3.75, t1: 7.95, from: [1.95, 0.95, 3.6, 32], to: [-1.55, 1.15, 3.2, 31], look: 'chest', aperture: 0.3, shake: 0.8, ease: 'sine' },
    { t0: 7.95, t1: 11.7, rel: 'head', from: [0.55, -0.05, 1.7, 27], to: [0.3, -0.08, 1.45, 25], look: 'head', lookY: 0.0, aperture: 1.0, shake: 0.6, ease: 'sine' },
    { t0: 11.7, t1: 15.45, from: [-3.5, 1.55, 1.0, 34], to: [-3.0, 1.65, -0.4, 34], look: 'chest', aperture: 0.45, shake: 0.7, ease: 'sine' },
    { t0: 15.45, t1: 19.15, from: [0.7, 4.4, 3.7, 38], to: [-0.5, 3.7, 3.0, 38], look: 'hips', aperture: 0.3, shake: 0.5, ease: 'sine' },
    { t0: 19.15, t1: 20.4, rel: 'chest', relYaw: true, from: [-1.25, 0.35, 3.0, 32], to: [-1.05, 0.3, 2.7, 32], look: 'chest', aperture: 0.5, shake: 1.0, roll: 0.2, ease: 'lin' },   // she gazes up-left here: shoot from her front-left, slightly high
    { t0: 20.4, t1: 24.05, rel: 'hips', relYaw: true, from: [0.9, 1.05, 3.0, 30], to: [-0.7, 0.95, 2.8, 30], look: 'head', aperture: 0.9, shake: 0.35, ease: 'sine', rack: [[22.3, 22.9, 'wall']] },   // drop-low: she looks at the floor, so shoot from above
    { t0: 24.05, t1: 26.6, from: [0.3, 1.55, 5.4, 38], to: [0.0, 2.0, 4.0, 38], look: 'chest', aperture: 0.35, shake: 1.2, ease: 'out', punch: 1 },
    { t0: 26.6, t1: 29.0, orbit: { r: 2.9, h0: 1.25, h1: 1.6, a0: -1.0, a1: 1.2 }, look: 'chest', aperture: 0.5, shake: 0.8, ease: 'lin', punch: 0.6 },
    { t0: 29.0, t1: 30.05, rel: 'head', from: [0.45, 0.0, 1.7, 28], to: [0.25, -0.02, 1.5, 27], look: 'head', lookY: 0.0, aperture: 0.8, shake: 0.3, ease: 'sine' },
  ];
  const _p = new T.Vector3(), _l = new T.Vector3(), _f = new T.Vector3(), _w = new T.Vector3(0, 2.2, -3.4);
  const state = { focus: 3, aperture: 0.5, shot: 0, roll: 0, cut: 0, lastShot: -1 };
  const CAMERA = {
    shots: SHOTS, state,
    update(t) {
      B.set(t);
      let sh = SHOTS[0]; for (const s of SHOTS) if (t >= s.t0) sh = s;
      const s = R.clamp((t - sh.t0) / (sh.t1 - sh.t0), 0, 1), e = R.ease[sh.ease || 'io'](s);
      if (sh.orbit) { const o = sh.orbit, a = o.a0 + (o.a1 - o.a0) * e; D.worldPos(D.hips, _f); camera.position.set(_f.x + Math.sin(a) * o.r, o.h0 + (o.h1 - o.h0) * e, _f.z + Math.cos(a) * o.r); }
      else if (sh.rel) { // close-ups ride with the dancer: from/to are offsets from the tracked bone
        D.worldPos(sh.rel === 'head' ? D.head : sh.rel === 'hips' ? D.hips : D.chest, _p);
        let ox = sh.from[0] + (sh.to[0] - sh.from[0]) * e, oy = sh.from[1] + (sh.to[1] - sh.from[1]) * e, oz = sh.from[2] + (sh.to[2] - sh.from[2]) * e;
        if (sh.relYaw) { const c = Math.cos(D.root.rotation.y), sn = Math.sin(D.root.rotation.y); const rx = ox * c + oz * sn; oz = -ox * sn + oz * c; ox = rx; }  // ride with the dancer's facing
        camera.position.set(_p.x + ox, _p.y + oy, _p.z + oz); }
      else camera.position.set(sh.from[0] + (sh.to[0] - sh.from[0]) * e, sh.from[1] + (sh.to[1] - sh.from[1]) * e, sh.from[2] + (sh.to[2] - sh.from[2]) * e);
      const fov = sh.orbit ? 32 : sh.from[3] + (sh.to[3] - sh.from[3]) * e;
      // tracking target
      const bone = sh.look === 'head' ? D.head : sh.look === 'hips' ? D.hips : D.chest;
      D.worldPos(bone, _l); _l.y += sh.lookY !== undefined ? sh.lookY : sh.look === 'head' ? 0.1 : sh.look === 'chest' ? 0.05 : 0;
      // handheld shake (deterministic noise), stronger on kicks
      const amp = 0.012 * (sh.shake || 0.5) * (1 + 0.6 * B.hit);
      camera.position.x += R.noise1(t * 0.9) * amp; camera.position.y += R.noise1(t * 1.1 + 7) * amp * 0.8; camera.position.z += R.noise1(t * 0.7 + 3) * amp * 0.5;
      camera.up.set(Math.sin((sh.roll || 0) + R.noise1(t * 0.5 + 11) * 0.01), Math.cos((sh.roll || 0) + R.noise1(t * 0.5 + 11) * 0.01), 0);
      camera.lookAt(_l);
      // punch-in on kicks (drop / finale)
      camera.fov = fov - (sh.punch || 0) * 1.6 * B.hit; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      // focus + rack focus
      let focusPt = _l, ap = sh.aperture;
      // rack focus: ease to the wall over 0.3s, hold for [a, b], ease back to the dancer
      if (sh.rack) for (const [a, b] of sh.rack) if (t >= a - 0.3 && t < b + 0.3) { const k = R.smooth(R.clamp((t - (a - 0.3)) / 0.3, 0, 1)) * (1 - R.smooth(R.clamp((t - b) / 0.3, 0, 1))); focusPt = _f.copy(_l).lerp(_w, k); }
      state.focus = camera.position.distanceTo(focusPt); state.aperture = ap; state.shot = SHOTS.indexOf(sh); state.roll = sh.roll || 0;
      state.cut = Math.max(0, 1 - (t - sh.t0) / 0.08);
      return state;
    },
  };
  window.CAMERA = CAMERA;
})();
