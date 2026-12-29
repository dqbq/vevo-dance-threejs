// Dancer: a stylised cartoon performer on a real bone hierarchy.
// Skinned toon mesh (+ inverted-hull outline), FK/IK helpers, face rig, hair anchors.
(function () {
  const T = THREE, R = RIG;
  const BG = T.BufferGeometryUtils;

  // ---------- Toon materials ----------
  const grad = new T.DataTexture(new Uint8Array([115, 190, 240, 255]), 4, 1, T.RedFormat);
  grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true;
  const toon = (color, o) => new T.MeshToonMaterial(Object.assign({ color, gradientMap: grad }, o || {}));
  const outline = (w) => {
    const m = new T.MeshToonMaterial({ color: 0x120a24, gradientMap: grad, side: T.BackSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.outlineW = { value: w };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float outlineW;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 onrm = objectNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += onrm * outlineW;');
    };
    m.customProgramCacheKey = () => 'outline';
    return m;
  };
  const MAT = {
    skin: toon(0xf3b893), hair: toon(0x2a1b4e), jacket: toon(0xff2e88, { emissive: 0x3a0022, emissiveIntensity: 0.25 }),
    trim: toon(0x35e6ff, { emissive: 0x0a6d80, emissiveIntensity: 0.6 }), shorts: toon(0x1a1333, { emissive: 0x05030c }),
    boots: toon(0xf4f0ff), sole: toon(0xff2e88), skirt: toon(0x7a56e6, { side: T.DoubleSide, vertexColors: true }),
    gold: toon(0xffc94d, { emissive: 0x7a4a00, emissiveIntensity: 0.5 }), pink: toon(0xff5fb0),
  };

  // ---------- Skeleton (rest pose, root space; character faces +Z) ----------
  const root = new T.Group(); root.name = 'dancer'; scene.add(root);
  const b = R.bone;
  const hips = b(root, 0, 0.82, 0);
  const spine = b(hips, 0, 0.10, 0);
  const chest = b(spine, 0, 0.18, 0);
  const neck = b(chest, 0, 0.15, 0);
  const head = b(neck, 0, 0.11, 0);              // pivot at the neck top; head centre at +0.13
  const shL = b(chest, -0.14, 0.12, 0), shR = b(chest, 0.14, 0.12, 0);
  const upL = b(shL, 0, 0, 0), upR = b(shR, 0, 0, 0);
  const foL = b(upL, 0, -0.26, 0), foR = b(upR, 0, -0.26, 0);
  const haL = b(foL, 0, -0.22, 0), haR = b(foR, 0, -0.22, 0);
  const thL = b(hips, -0.09, -0.06, 0), thR = b(hips, 0.09, -0.06, 0);
  const snL = b(thL, 0, -0.38, 0), snR = b(thR, 0, -0.38, 0);
  const ftL = b(snL, 0, -0.30, 0), ftR = b(snR, 0, -0.30, 0);
  const bones = [hips, spine, chest, neck, head, shL, upL, foL, haL, shR, upR, foR, haR, thL, snL, ftL, thR, snR, ftR];
  const BI = (n) => bones.indexOf(n);
  const LEN = { thigh: 0.38, shin: 0.30, upper: 0.26, fore: 0.22, hand: 0.09, ankle: 0.08 };

  // ---------- Skin weights ----------
  const _w = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const put = (geo, fn) => {
    const pos = geo.attributes.position, n = pos.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      _w[0][1] = _w[1][1] = _w[2][1] = _w[3][1] = 0;
      fn(pos.getX(i), pos.getY(i), pos.getZ(i), _w);
      let s = 0; for (let k = 0; k < 4; k++) s += _w[k][1];
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = _w[k][0]; sw[i * 4 + k] = s > 0 ? _w[k][1] / s : 0; }
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
    return geo;
  };
  const fixed = (bone) => () => { _w[0][0] = BI(bone); _w[1][0] = BI(bone); _w[0][1] = 1; };
  // Along a limb: blend toward the parent near A and toward the child near B (s = axial param 0..1).
  const limb = (self, parent, child, A, B) => (x, y, z) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L2 = dx * dx + dy * dy + dz * dz;
    const s = ((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / L2;
    _w[0][0] = BI(self); _w[0][1] = 1;
    if (parent && s < 0.34) { _w[1][0] = BI(parent); _w[1][1] = 0.55 * (1 - s / 0.34); }
    if (child && s > 0.66) { _w[2][0] = BI(child); _w[2][1] = 0.55 * ((s - 0.66) / 0.34); }
  };
  // By height: [[endY, bone], ...] soft boundary of width bw before each endY.
  const bands = (B, bw) => (x, y) => {
    if (y <= B[0][0] - bw) { _w[0][0] = BI(B[0][1]); _w[0][1] = 1; return; }
    for (let i = 1; i < B.length; i++) if (y < B[i][0]) {
      const f = R.smooth(R.clamp((y - (B[i][0] - bw)) / bw, 0, 1));
      _w[0][0] = BI(B[i - 1][1]); _w[0][1] = 1 - f; _w[1][0] = BI(B[i][1]); _w[1][1] = f; return;
    }
    const l = B[B.length - 1]; _w[0][0] = BI(l[1]); _w[0][1] = 1;
  };
  const torsoW = bands([[0.97, hips], [1.15, spine], [1.30, chest], [1.41, neck]], 0.08);

  // ---------- Geometry helpers (all parts in root space) ----------
  const SIDES = [-1, 1];
  const prepare = (g, fn) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); put(g, fn); return g; };
  const lathe = (pts, seg, sz) => { const g = new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg); g.scale(1, 1, sz || 0.8); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = BG.mergeVertices(g); m.computeVertexNormals(); return m; };

  const body = [], jacket = [], shorts = [], boots = [], soles = [], trims = [];
  // neck skin
  body.push(prepare(lathe([[0.064, 1.23], [0.066, 1.30], [0.066, 1.36], [0.06, 1.43], [0.0, 1.44]], 20, 0.85), torsoW));
  SIDES.forEach((sd) => {
    const th = sd < 0 ? thL : thR, sn = sd < 0 ? snL : snR, ft = sd < 0 ? ftL : ftR, hx = sd * 0.09;
    // legs
    let g = new T.CapsuleGeometry(0.07, 0.26, 6, 14); g.scale(1, 1, 0.95); g.translate(hx, 0.57, 0);
    body.push(prepare(g, limb(th, hips, sn, [hx, 0.76, 0], [hx, 0.38, 0])));
    g = new T.CapsuleGeometry(0.056, 0.20, 6, 14); g.scale(1, 1, 0.95); g.translate(hx, 0.23, 0);
    body.push(prepare(g, limb(sn, th, ft, [hx, 0.38, 0], [hx, 0.08, 0])));
    g = new T.SphereGeometry(0.06, 14, 10); g.translate(hx, 0.38, 0); body.push(prepare(g, fixed(sn)));
    // boots
    g = new T.CylinderGeometry(0.066, 0.058, 0.34, 16, 1); g.translate(hx, 0.25, 0);
    boots.push(prepare(g, limb(sn, null, ft, [hx, 0.40, 0], [hx, 0.08, 0])));
    g = new T.SphereGeometry(0.066, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(hx, 0.42, 0); boots.push(prepare(g, fixed(sn)));
    g = new T.SphereGeometry(0.062, 16, 8); g.scale(1, 0.8, 1.1); g.translate(hx, 0.085, 0.01); boots.push(prepare(g, fixed(ft)));
    g = new T.RoundedBoxGeometry(0.096, 0.075, 0.21, 3, 0.03); g.translate(hx, 0.055, 0.055); boots.push(prepare(g, fixed(ft)));
    g = new T.RoundedBoxGeometry(0.104, 0.035, 0.225, 2, 0.012); g.translate(hx, 0.0175, 0.052); soles.push(prepare(g, fixed(ft)));
    g = new T.TorusGeometry(0.064, 0.012, 8, 20); g.rotateX(Math.PI / 2); g.translate(hx, 0.415, 0); trims.push(prepare(g, fixed(sn)));
    g = new T.CircleGeometry(0.022, 10); g.rotateY(sd > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(hx + sd * 0.066, 0.24, 0.02); trims.push(prepare(g, fixed(sn)));
    // shorts leg
    g = new T.CylinderGeometry(0.085, 0.08, 0.14, 14, 1); g.translate(hx, 0.70, 0);
    shorts.push(prepare(g, limb(th, hips, null, [hx, 0.76, 0], [hx, 0.38, 0])));
    g = new T.TorusGeometry(0.082, 0.012, 8, 16); g.rotateX(Math.PI / 2); g.translate(hx, 0.635, 0); trims.push(prepare(g, fixed(th)));
    // sleeves
    const sh = sd < 0 ? shL : shR, up = sd < 0 ? upL : upR, fo = sd < 0 ? foL : foR, ha = sd < 0 ? haL : haR, sx = sd * 0.14;
    g = new T.SphereGeometry(0.082, 18, 14); g.scale(1, 0.95, 1); g.translate(sd * 0.145, 1.21, 0);
    jacket.push(prepare(g, limb(up, chest, null, [sx, 1.22, 0], [sx, 0.96, 0])));
    g = new T.CapsuleGeometry(0.058, 0.16, 6, 14); g.translate(sx, 1.09, 0);
    jacket.push(prepare(g, limb(up, chest, fo, [sx, 1.22, 0], [sx, 0.96, 0])));
    g = new T.CapsuleGeometry(0.05, 0.14, 6, 14); g.translate(sx, 0.85, 0);
    jacket.push(prepare(g, limb(fo, up, ha, [sx, 0.96, 0], [sx, 0.74, 0])));
    g = new T.SphereGeometry(0.052, 14, 10); g.translate(sx, 0.96, 0); jacket.push(prepare(g, fixed(fo)));
    g = new T.TorusGeometry(0.05, 0.012, 8, 18); g.rotateX(Math.PI / 2); g.translate(sx, 0.755, 0); trims.push(prepare(g, fixed(fo)));
    g = new T.CylinderGeometry(0.03, 0.032, 0.045, 10); g.translate(sx, 0.742, 0); body.push(prepare(g, fixed(fo)));
  });
  // shorts hip shell
  shorts.push(prepare(lathe([[0.0, 0.76], [0.11, 0.765], [0.17, 0.79], [0.185, 0.83], [0.18, 0.88], [0.155, 0.93], [0.0, 0.93]], 24, 0.8), torsoW));
  // jacket shell + hood + stripes
  jacket.push(prepare(lathe([[0.0, 0.86], [0.15, 0.865], [0.176, 0.89], [0.172, 0.93], [0.155, 0.98], [0.15, 1.03], [0.165, 1.08], [0.178, 1.13], [0.175, 1.17], [0.16, 1.21], [0.125, 1.25], [0.095, 1.27], [0.0, 1.275]], 28, 0.76), torsoW));
  { const g = new T.SphereGeometry(0.09, 16, 12); g.scale(1.15, 0.7, 0.9); g.translate(0, 1.245, -0.105); jacket.push(prepare(g, torsoW)); }
  { const g = new T.TorusGeometry(0.163, 0.011, 8, 30); g.rotateX(Math.PI / 2); g.scale(1, 1, 0.76); g.translate(0, 1.0, 0); trims.push(prepare(g, torsoW)); }
  { const g = new T.TorusGeometry(0.102, 0.009, 8, 24); g.rotateX(Math.PI / 2); g.scale(1, 1, 0.8); g.translate(0, 1.25, 0.0); trims.push(prepare(g, torsoW)); }

  // Merge -> skinned meshes (+ outline hulls sharing the geometry)
  const skeleton = new T.Skeleton(bones);
  const skinned = [];
  const mk = (parts, mat, ow, name) => {
    const geo = BG.mergeGeometries(parts, false);
    const mesh = new T.SkinnedMesh(geo, mat); mesh.frustumCulled = false; mesh.name = name; root.add(mesh); skinned.push(mesh);
    if (ow > 0) { const hull = new T.SkinnedMesh(geo, outline(ow)); hull.frustumCulled = false; hull.name = 'hull_' + name; root.add(hull); skinned.push(hull); }
    return mesh;
  };
  mk(body, MAT.skin, 0.011, 'skin'); mk(jacket, MAT.jacket, 0.012, 'jacket'); mk(shorts, MAT.shorts, 0.01, 'shorts');
  mk(boots, MAT.boots, 0.011, 'boots'); mk(soles, MAT.sole, 0.008, 'soles'); mk(trims, MAT.trim, 0, 'trim');
  root.updateMatrixWorld(true);
  skinned.forEach((m) => m.bind(skeleton));

  // ---------- Head (rigid children of the head bone) ----------
  const HY = 1.36; // head pivot height (root space)
  const basic = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  function add(parent, geo, mat, x, y, z, ow, scl) {
    const m = new T.Mesh(geo, mat); m.position.set(x, y - HY, z); if (scl) m.scale.set(scl[0], scl[1], scl[2]); parent.add(m);
    if (ow) { const h = new T.Mesh(geo, outline(ow)); h.position.copy(m.position); h.scale.copy(m.scale); parent.add(h); }
    return m;
  }
  add(head, new T.SphereGeometry(0.23, 36, 28), MAT.skin, 0, 1.49, 0, 0.012, [1, 0.96, 0.99]);
  // hair helmet with a face opening
  { const a = 0.78;
    add(head, new T.SphereGeometry(0.243, 40, 28, Math.PI / 2 + a, Math.PI * 2 - 2 * a, 0, Math.PI * 0.80), MAT.hair, 0, 1.505, -0.03, 0.012, [1.02, 1.0, 1.05]);
    for (let i = 0; i < 5; i++) { // bubble fringe
      const f = (i - 2) / 2, ang = f * 0.62;
      const m = add(head, new T.SphereGeometry(0.072, 16, 12), MAT.hair, Math.sin(ang) * 0.205, 1.652 - Math.abs(f) * 0.012, Math.cos(ang) * 0.175 + 0.005, 0.01, [0.88, 0.8, 0.55]);
      m.rotation.set(0.42, -ang, 0, 'YXZ');
    }
    SIDES.forEach((sd) => { const m = add(head, new T.SphereGeometry(0.07, 16, 12), MAT.hair, sd * 0.21, 1.46, 0.02, 0.01, [0.55, 1.15, 0.8]); m.rotation.z = -sd * 0.25; });
    const m = add(head, new T.SphereGeometry(0.073, 16, 12), MAT.pink, 0.125, 1.66, 0.15, 0, [0.36, 0.72, 0.5]); m.rotation.set(0.42, -0.4, 0, 'YXZ');
  }
  // ponytail anchor + scrunchie
  const ponyAnchor = new T.Object3D(); ponyAnchor.position.set(0, 1.635 - HY, -0.235); head.add(ponyAnchor);
  const PONY_DIR = new T.Vector3(0, 0.55, -1).normalize();
  { const g = new T.TorusGeometry(0.055, 0.022, 10, 22), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), PONY_DIR);
    const m = new T.Mesh(g, MAT.gold); m.position.copy(ponyAnchor.position); m.quaternion.copy(q); head.add(m);
    const h = new T.Mesh(g, outline(0.008)); h.position.copy(m.position); h.quaternion.copy(q); head.add(h); }
  const lockAnchor = SIDES.map((sd) => { const o = new T.Object3D(); o.position.set(sd * 0.245, 1.44 - HY, 0.06); head.add(o); return o; });

  // ---- Face ----
  const F = {};
  SIDES.forEach((sd) => {
    const key = sd < 0 ? 'L' : 'R';
    const eye = new T.Group(); eye.position.set(sd * 0.085, 1.505 - HY, 0.192);
    eye.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(sd * 0.26, 0.04, 1).normalize()); head.add(eye);
    const sclera = new T.Mesh(new T.SphereGeometry(0.075, 20, 14), basic(0xffffff)); sclera.scale.set(0.85, 0.95, 0.5); eye.add(sclera);
    const ball = new T.Group(); eye.add(ball); // iris stack hugs the sclera surface and tilts with the gaze
    const cap = (r, ang, col, z) => { const m = new T.Mesh(new T.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, ang), basic(col)); m.rotation.x = Math.PI / 2; m.position.z = z || 0; return m; };
    ball.add(cap(0.0762, 0.70, 0x0b4f66)); ball.add(cap(0.0775, 0.62, 0x1cc8dc)); ball.add(cap(0.079, 0.30, 0x0b0a18));
    const hl = (r, x, y) => { const m = new T.Mesh(new T.SphereGeometry(r, 10, 8), basic(0xffffff)); m.position.set(x, y, 0.034); return m; };
    ball.add(hl(0.014, -0.014, 0.016)); ball.add(hl(0.006, 0.016, -0.014));
    const lash = new T.Mesh(new T.TorusGeometry(0.077, 0.008, 8, 24, Math.PI * 0.8), basic(0x1a1030)); lash.rotation.z = Math.PI * 0.1; lash.scale.set(0.85, 0.95, 1); lash.position.z = 0.012; eye.add(lash);
    const lower = new T.Mesh(new T.CircleGeometry(0.072, 20), MAT.skin); lower.scale.set(0.92, 0.3, 1); lower.position.set(0, -0.062, 0.0385); eye.add(lower);
    const brow = new T.Mesh(new T.TorusGeometry(0.04, 0.009, 8, 18, 1.7), MAT.hair);
    brow.position.set(sd * 0.086, 1.572 - HY, 0.205);
    brow.userData.qFace = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(sd * 0.26, 0.04, 1).normalize()); head.add(brow);
    F['eye' + key] = eye; F['sclera' + key] = sclera; F['ball' + key] = ball; F['lash' + key] = lash; F['lower' + key] = lower; F['brow' + key] = brow;
  });
  add(head, new T.SphereGeometry(0.016, 10, 8), toon(0xf1b591), 0, 1.445, 0.225, 0);
  const mouth = new T.Group(); mouth.position.set(0, 1.395 - HY, 0.212); head.add(mouth);
  F.mouthOpen = new T.Mesh(new T.SphereGeometry(0.03, 18, 12), basic(0x6e1a36)); mouth.add(F.mouthOpen);
  F.teeth = new T.Mesh(new T.BoxGeometry(0.036, 0.009, 0.012), basic(0xffffff)); mouth.add(F.teeth);
  F.tongue = new T.Mesh(new T.SphereGeometry(0.016, 12, 8), basic(0xff7a9c)); mouth.add(F.tongue);
  F.smile = new T.Mesh(new T.TorusGeometry(0.032, 0.007, 8, 20, 1.9), basic(0x8a2b4a)); F.smile.rotation.z = 3.76; mouth.add(F.smile);
  // blush
  const blushTex = makeRadialTex(64, [[0, 'rgba(255,110,160,0.75)'], [0.5, 'rgba(255,110,160,0.35)'], [1, 'rgba(255,110,160,0)']]);
  SIDES.forEach((sd) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: blushTex, transparent: true, depthWrite: false, opacity: 0.5 })); sp.position.set(sd * 0.15, 1.43 - HY, 0.17); sp.scale.set(0.085, 0.05, 1); head.add(sp); });
  // headset mic
  { const curve = new T.QuadraticBezierCurve3(new T.Vector3(-0.215, 1.47 - HY, 0.02), new T.Vector3(-0.2, 1.36 - HY, 0.15), new T.Vector3(-0.075, 1.365 - HY, 0.2));
    head.add(new T.Mesh(new T.TubeGeometry(curve, 16, 0.005, 6, false), basic(0x20162c)));
    const mic = new T.Mesh(new T.SphereGeometry(0.013, 10, 8), basic(0x0e0a16)); mic.position.set(-0.08, 1.367 - HY, 0.21); head.add(mic);
    const ear = new T.Mesh(new T.SphereGeometry(0.028, 10, 8), basic(0xff2e88)); ear.position.set(-0.225, 1.47 - HY, 0.02); ear.scale.set(0.5, 1, 1); head.add(ear); }

  // ---------- Hands (rigid groups on the hand bones; right-hand geometry, mirrored for the left) ----------
  function buildHand(sd) {
    const g = new T.Group(); (sd < 0 ? haL : haR).add(g); if (sd < 0) g.scale.x = -1;
    const pair = (geo, mat, x, y, z, parent, ow) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); if (ow) { const o = new T.Mesh(geo, outline(ow)); o.position.copy(m.position); parent.add(o); } return m; };
    const palmGeo = new T.RoundedBoxGeometry(0.03, 0.085, 0.066, 2, 0.012); pair(palmGeo, MAT.skin, -0.008, -0.045, 0, g, 0.01);
    const finger = (parent, x, y, z, r, len) => { const geo = new T.CapsuleGeometry(r, len, 4, 8); pair(geo, MAT.skin, x, y, z, parent, 0.008); };
    const index = new T.Group(); index.position.set(0, -0.088, 0.026); g.add(index); finger(index, 0, -0.034, 0, 0.014, 0.042);
    const rest = new T.Group(); rest.position.set(0, -0.088, 0.0); g.add(rest); [-0.026, -0.009, 0.008].forEach((z) => finger(rest, 0, -0.027, z, 0.011, 0.032));
    const thumb = new T.Group(); thumb.position.set(0, -0.03, 0.03); thumb.rotation.x = -0.6; g.add(thumb); finger(thumb, 0, -0.028, 0, 0.013, 0.028);
    return { index, rest, thumb };
  }
  const HAND = { L: buildHand(-1), R: buildHand(1) };

  function makeRadialTex(size, stops) {
    const c = document.createElement('canvas'); c.width = c.height = size; const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach((s) => g.addColorStop(s[0], s[1])); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }

  // ---------- Rig API ----------
  const _qa = new T.Quaternion(), _qb = new T.Quaternion(), _q = new T.Quaternion(), _q2 = new T.Quaternion();
  const _v = new T.Vector3(), _v2 = new T.Vector3(), _m = new T.Matrix4(), _e = new T.Euler();
  const D = {
    root, bones, LEN, MAT, F, HAND, ponyAnchor, lockAnchor, PONY_DIR, HY,
    head, hips, chest, neck, spine, shL, upL, foL, haL, shR, upR, foR, haR, thL, snL, ftL, thR, snR, ftR,
    update() { root.updateMatrixWorld(true); },
    worldQuat(obj, out) { return out.setFromRotationMatrix(_m.extractRotation(obj.matrixWorld)); },
    worldPos(obj, out) { return out.setFromMatrixPosition(obj.matrixWorld); },
    // FK arm: az = abduction (outward), el = forward swing, twist about the arm axis, elbow bend (rad).
    armFK(side, az, el, twist, elbow) {
      const up = side < 0 ? D.upL : D.upR, fo = side < 0 ? D.foL : D.foR;
      up.quaternion.setFromEuler(_e.set(-el, -side * twist, side * az, 'ZXY'));
      fo.quaternion.set(Math.sin(-elbow / 2), 0, 0, Math.cos(-elbow / 2));
      (side < 0 ? D.haL : D.haR).quaternion.identity();
    },
    // Leg IK: ankle target (world), foot yaw/pitch/roll (world), knee pole direction (world).
    legIK(side, ankleW, yaw, pitch, roll, poleW) {
      const th = side < 0 ? D.thL : D.thR, sn = side < 0 ? D.snL : D.snR, ft = side < 0 ? D.ftL : D.ftR;
      _m.copy(D.hips.matrixWorld).invert(); _v.copy(ankleW).applyMatrix4(_m);
      D.worldQuat(D.hips, _q2).invert(); _v2.copy(poleW).applyQuaternion(_q2);
      R.twoBoneIK(LEN.thigh, LEN.shin, th.position, _v, _v2, th.quaternion, sn.quaternion);
      _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
      ft.quaternion.copy(D.worldQuat(D.hips, _q2)).multiply(th.quaternion).multiply(sn.quaternion).invert().multiply(_q);
    },
    // Arm IK blended with the current FK pose (w in 0..1). Optional hand local quaternion.
    armIK(side, targetW, poleW, w, handLocalQ) {
      if (w <= 0) return;
      const sh = side < 0 ? D.shL : D.shR, up = side < 0 ? D.upL : D.upR, fo = side < 0 ? D.foL : D.foR, ha = side < 0 ? D.haL : D.haR;
      _m.copy(sh.matrixWorld).invert(); _v.copy(targetW).applyMatrix4(_m);
      D.worldQuat(sh, _q2).invert(); _v2.copy(poleW).applyQuaternion(_q2);
      R.twoBoneIK(LEN.upper, LEN.fore, up.position, _v, _v2, _qa, _qb);
      up.quaternion.slerp(_qa, w); fo.quaternion.slerp(_qb, w);
      if (handLocalQ) ha.quaternion.slerp(handLocalQ, w);
    },
    // Point the hand (its -Y axis) along a world direction, using the current arm chain (no matrix update needed).
    handAim(side, dirW) {
      const sh = side < 0 ? D.shL : D.shR, up = side < 0 ? D.upL : D.upR, fo = side < 0 ? D.foL : D.foR, ha = side < 0 ? D.haL : D.haR;
      D.worldQuat(sh, _q2).multiply(up.quaternion).multiply(fo.quaternion).invert();
      _v.copy(dirW).applyQuaternion(_q2).negate().normalize();
      R.aimMinusY(_v, _v2.set(0, 0, 1), ha.quaternion);
    },
    // Hand pose: curl 0 (open) .. 1 (fist); point = index extended, others curled.
    hand(side, curl, point) {
      const h = side < 0 ? HAND.L : HAND.R; const c = curl * 1.55;
      h.index.rotation.z = -(point ? 0 : c); h.rest.rotation.z = -(point ? 1.9 : c); h.thumb.rotation.z = -curl * 0.6;
    },
    // Bend values (x = lean fwd, z = side, y = twist) for spine, chest, neck, head.
    torso(sp, ch, nk, hd) {
      D.spine.rotation.set(sp[0], sp[2], sp[1], 'YXZ'); D.chest.rotation.set(ch[0], ch[2], ch[1], 'YXZ');
      D.neck.rotation.set(nk[0], nk[2], nk[1], 'YXZ'); D.head.rotation.set(hd[0], hd[2], hd[1], 'YXZ');
    },
    shoulders(l, r) { D.shL.rotation.set(l[0] || 0, 0, l[1] || 0); D.shR.rotation.set(r[0] || 0, 0, r[1] || 0); },
    // Add look-at toward a world point (clamped yaw/pitch), split neck/head, eyes follow.
    lookAt(targetW, wYaw, wPitch) {
      D.worldPos(head, _v); _v2.copy(targetW).sub(_v);
      D.worldQuat(chest, _q2).invert(); _v2.applyQuaternion(_q2);
      const yaw = R.clamp(Math.atan2(_v2.x, _v2.z), -0.9, 0.9) * wYaw;
      const pitch = R.clamp(-Math.atan2(_v2.y, Math.hypot(_v2.x, _v2.z)), -0.6, 0.5) * wPitch;
      D.neck.rotation.y += yaw * 0.4; D.head.rotation.y += yaw * 0.6;
      D.neck.rotation.x += pitch * 0.4; D.head.rotation.x += pitch * 0.6;
      D.eyesAim(yaw, pitch);
    },
    eyesAim(yaw, pitch) {
      F.ballL.rotation.set(pitch * 0.5, yaw * 0.5, 0, 'YXZ'); F.ballR.rotation.set(pitch * 0.5, yaw * 0.5, 0, 'YXZ');
    },
    // Face: smile 0..1, mouth 0..1, blink 0..1, winkL/winkR 0..1, squint 0..1, browUp, browIn, sad, happyEyes (closed smile arcs)
    face(f) {
      const open = R.clamp(f.mouth || 0, 0, 1), sm = f.smile === undefined ? 0.55 : R.clamp(f.smile, 0, 1);
      const w = 0.9 + sm * 0.6 - open * 0.3;
      F.mouthOpen.visible = open > 0.03; F.teeth.visible = F.tongue.visible = open > 0.08;
      F.mouthOpen.scale.set(1.5 * w, open * 1.1 + 0.001, 0.55); F.mouthOpen.position.y = -open * 0.012;
      F.teeth.position.set(0, open * 0.027 - 0.014, 0.012); F.teeth.scale.set(w, 1, 1);
      F.tongue.position.set(0, -open * 0.025 + 0.004, 0.006); F.tongue.scale.set(1.2, 0.6 * open + 0.1, 0.8);
      F.smile.visible = open < 0.5; F.smile.scale.set(0.6 + sm * 0.8, 0.4 + sm * 0.6, 1); F.smile.position.y = 0.004 - sm * 0.012;
      const bl = R.clamp(f.blink || 0, 0, 1), sq = R.clamp(f.squint || 0, 0, 1), happy = f.happyEyes || 0;
      ['L', 'R'].forEach((k) => {
        const c = R.clamp(bl + (f['wink' + k] || 0) + happy, 0, 1);
        const sc = F['sclera' + k], la = F['lash' + k], lo = F['lower' + k];
        sc.visible = c < 0.98; F['ball' + k].visible = c < 0.6;
        sc.scale.set(0.85, 0.95 * (1 - c) * (1 - sq * 0.3) + 0.001, 0.5);
        la.scale.set(0.85, 0.95 * (1 - 0.65 * c), 1); la.position.y = 0.0; la.position.z = 0.012 + c * 0.012;
        lo.visible = c < 0.9; lo.position.y = -0.062 + sq * 0.03 + c * 0.012;
      });
      const bu = f.browUp || 0, bi = f.browIn || 0, sd = f.sad || 0;
      F.browL.position.y = 1.572 - HY + bu * 0.018; F.browR.position.y = F.browL.position.y;
      F.browL.quaternion.copy(F.browL.userData.qFace).multiply(_qa.setFromAxisAngle(_v.set(0, 0, 1), 0.72 - sd * 0.22 - bi * 0.3 + sd * 0.28));
      F.browR.quaternion.copy(F.browR.userData.qFace).multiply(_qa.setFromAxisAngle(_v.set(0, 0, 1), 0.72 - sd * 0.22 + bi * 0.3 - sd * 0.28));
    },
  };
  D.update();
  window.DANCER = D; window.DANCER_MAT = MAT; window.DANCER_TEX = { radial: makeRadialTex, outline, toon };
})();
