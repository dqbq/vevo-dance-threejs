// Environment: arena dome, hanging lights, dust motes in the beams, fireworks.
(function () {
  const T = THREE, R = RIG, B = window.BEAT;
  const radial = window.DANCER_TEX.radial;
  const glowTex = radial(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
  // Hall: a big inverted cylinder + a dark dome with a subtle gradient
  { const g = new T.CylinderGeometry(17, 17, 14, 48, 1, true); g.translate(0, 7, 0);
    const m = new T.ShaderMaterial({ side: T.BackSide, fog: true, uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uT: { value: 0 }, uLevel: { value: 0 } }]),
      vertexShader: `varying vec3 vW;
#include <common>
#include <fog_pars_vertex>
 void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
 }`,
      fragmentShader: `uniform float uT, uLevel; varying vec3 vW;
#include <common>
#include <fog_pars_fragment>
        void main(){ float h = clamp(vW.y / 14.0, 0.0, 1.0); vec3 col = mix(vec3(0.02, 0.012, 0.04), vec3(0.0, 0.0, 0.0), h);
          float stripes = pow(max(0.0, sin(atan(vW.z, vW.x) * 24.0)), 30.0) * (0.08 + 0.1 * uLevel) * smoothstep(0.0, 0.3, h);
          col += vec3(0.5, 0.25, 0.7) * stripes; gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
#include <fog_fragment>
 }` });
    m.uniforms.uT = m.uniforms.uT; scene.add(new T.Mesh(g, m)); window.BACKDROP = { hallMat: m }; }
  // Hanging lights (depth cues) — small glowing spheres on thin wires
  const hangs = [];
  for (let i = 0; i < 26; i++) { const a = R.hash(i * 1.9) * Math.PI * 2, r = 6 + R.hash(i * 3.3) * 8, y = 4.2 + R.hash(i * 7.7) * 3.5;
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: new T.Color().setHSL(R.hash(i) * 0.2 + 0.75, 0.8, 0.6), transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); s.scale.set(0.22, 0.22, 1); s.name = 'hang'; scene.add(s); hangs.push({ s, seed: i }); }
  // Dust motes drifting in the beams
  const DN = 180, dGeo = new T.BufferGeometry(); dGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(DN * 3), 3));
  const dust = new T.Points(dGeo, new T.PointsMaterial({ map: glowTex, color: 0xbfa8ff, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
  dust.frustumCulled = false; dust.name = 'dust'; scene.add(dust);
  // Fireworks (stateless: bursts keyed on absolute times)
  const FW = [{ t: 28.25, p: [-1.6, 5.3, -4.2], c: 0xff2e88 }, { t: 28.85, p: [1.5, 5.7, -4.4], c: 0x35e6ff }, { t: 29.45, p: [0.2, 6.1, -4.6], c: 0xffc94d }, { t: 24.1, p: [-0.8, 5.2, -4.3], c: 0xff2e88 }, { t: 24.1, p: [0.9, 5.5, -4.3], c: 0x35e6ff }];
  const FN = 110, fwGeo = new T.BufferGeometry(); fwGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(FW.length * FN * 3), 3)); fwGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(FW.length * FN * 3), 3));
  const fw = new T.Points(fwGeo, new T.PointsMaterial({ map: glowTex, size: 0.12, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
  fw.frustumCulled = false; fw.name = 'fw'; scene.add(fw);
  window.BACKDROP.update = function (t, dt) {
    B.set(t);
    window.BACKDROP.hallMat.uniforms.uT.value = t; window.BACKDROP.hallMat.uniforms.uLevel.value = B.level;
    const pa = dGeo.attributes.position.array;
    for (let i = 0; i < DN; i++) { const s = i * 1.37; pa[i * 3] = Math.sin(t * 0.11 + s) * 3.6 + Math.sin(t * 0.7 + s * 2) * 0.15; pa[i * 3 + 1] = 0.6 + (R.hash(i * 2.1) * 3.4 + t * 0.05) % 3.6; pa[i * 3 + 2] = Math.cos(t * 0.09 + s * 1.7) * 2.2; }
    dGeo.attributes.position.needsUpdate = true; dust.material.opacity = 0.25 + 0.45 * B.hat;
    for (const h of hangs) h.s.material.opacity = 0.5 + 0.35 * Math.sin(t * 2 + h.seed) * 0.5 + 0.2 * B.hit;
    // fireworks
    const fp = fwGeo.attributes.position.array, fc = fwGeo.attributes.color.array; let k = 0;
    for (const b of FW) { const d = t - b.t; const col = new T.Color(b.c); const alive = d >= 0 && d < 1.8;
      for (let i = 0; i < FN; i++) { const a = R.hash(i * 1.3 + b.t) * Math.PI * 2, e = Math.acos(2 * R.hash(i * 2.9 + b.t) - 1), sp = 2.2 + R.hash(i * 4.7 + b.t) * 2.0;
        const fade = alive ? Math.max(0, 1 - d / 1.8) : 0;
        if (alive) { const dx = Math.sin(e) * Math.cos(a), dy = Math.cos(e), dz = Math.sin(e) * Math.sin(a);
          fp[k] = b.p[0] + dx * sp * d; fp[k + 1] = b.p[1] + dy * sp * d - 1.6 * d * d; fp[k + 2] = b.p[2] + dz * sp * d; } else { fp[k] = fp[k + 1] = fp[k + 2] = 0; }
        fc[k] = col.r * fade; fc[k + 1] = col.g * fade; fc[k + 2] = col.b * fade; k += 3; } }
    fwGeo.attributes.position.needsUpdate = true; fwGeo.attributes.color.needsUpdate = true;
  };
})();
