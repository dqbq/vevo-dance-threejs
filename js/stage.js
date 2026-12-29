// Stage: reflective deck (planar mirror), LED skirt, LED video wall + side columns,
// truss with moving-head lights (volumetric beams + floor pools), lasers, speakers, crowd, haze.
(function () {
  const T = THREE, R = RIG;
  const STAGE_Y = 0.42, STAGE_R = 2.6;
  window.STAGE_Y = STAGE_Y; window.STAGE_R = STAGE_R;
  const B = window.BEAT;
  const radial = window.DANCER_TEX.radial;

  // ---------- common textures ----------
  const glowTex = radial(128, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
  const softTex = radial(128, [[0, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
  const darkMetal = new T.MeshStandardMaterial({ color: 0x1a1c24, roughness: 0.32, metalness: 0.85 });
  const blackMatte = new T.MeshStandardMaterial({ color: 0x0b0a12, roughness: 0.8, metalness: 0.1 });
  const steel = new T.MeshStandardMaterial({ color: 0x9aa0ad, roughness: 0.28, metalness: 0.95 });

  // ---------- Arena floor ----------
  { const g = new T.CircleGeometry(18, 48); const m = new T.MeshStandardMaterial({ color: 0x0a0812, roughness: 0.28, metalness: 0.6, envMapIntensity: 0.5 });
    const fl = new T.Mesh(g, m); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.01; scene.add(fl); }

  // ---------- Reflective stage deck ----------
  const M = { rt: null, vcam: new T.PerspectiveCamera(), tex: new T.Matrix4(), mesh: null, mat: null };
  const mirrorUniforms = {
    tRefl: { value: null }, uMatrix: { value: new T.Matrix4() }, uTime: { value: 0 }, uKick: { value: 0 }, uLevel: { value: 0 },
    uBlob: { value: new T.Vector4(0, 0, 0.55, 0.55) }, uRim: { value: new T.Color(0xff2e88) }, uAccent: { value: new T.Color(0x35e6ff) },
    uFlash: { value: 0 },
  };
  {
    const mat = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, mirrorUniforms]), fog: true,
      vertexShader: `
        uniform mat4 uMatrix; varying vec4 vRefl; varying vec3 vWorld; varying vec3 vView;
#include <common>
#include <fog_pars_vertex>
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vRefl = uMatrix * wp;
          vec4 mvPosition = viewMatrix * wp; vView = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
        }`,
      fragmentShader: `
        uniform sampler2D tRefl; uniform float uTime, uKick, uLevel, uFlash; uniform vec4 uBlob; uniform vec3 uRim, uAccent;
        varying vec4 vRefl; varying vec3 vWorld; varying vec3 vView;
#include <common>
#include <fog_pars_fragment>
        void main() {
          vec2 suv = vRefl.xy / max(vRefl.w, 1e-4);
          float d = length(vWorld.xz);
          // wobble + anisotropic stretch for a glossy (not mirror-perfect) surface
          vec2 wob = vec2(sin(vWorld.z * 9.0 + uTime * 2.0), cos(vWorld.x * 7.0 - uTime * 1.7)) * 0.0015;
          vec3 refl = texture2D(tRefl, suv + wob).rgb * 0.3;
          refl += texture2D(tRefl, suv + wob + vec2(0.0, 0.012)).rgb * 0.22;
          refl += texture2D(tRefl, suv + wob - vec2(0.0, 0.012)).rgb * 0.22;
          float fres = 0.22 + 0.78 * pow(1.0 - clamp(vView.y, 0.0, 1.0), 2.0);
          vec3 base = vec3(0.035, 0.02, 0.07);
          float rings = smoothstep(0.02, 0.0, abs(fract(d * 2.2 - uTime * 0.25) - 0.5) - 0.46) * 0.12;
          float spokes = smoothstep(0.5, 0.0, abs(fract(atan(vWorld.z, vWorld.x) / 6.2831853 * 16.0) - 0.5)) * 0.05;
          vec3 col = base + vec3(0.5, 0.3, 0.8) * (rings * (0.4 + uLevel) + spokes);
          col += refl * fres;
          // blob shadow under the dancer
          float sd = length(vWorld.xz - uBlob.xy) / uBlob.z;
          float sh = smoothstep(1.0, 0.25, sd) * uBlob.w;
          col *= 1.0 - sh;
          // neon rim + inner accent ring, pulsing with the kick
          float rim = smoothstep(${STAGE_R} - 0.14, ${STAGE_R} - 0.04, d);
          float ring2 = smoothstep(0.03, 0.0, abs(d - 1.55)) + smoothstep(0.025, 0.0, abs(d - 1.55));
          col += uRim * rim * (1.1 + uKick * 1.1) + uAccent * ring2 * 0.2 * (0.4 + uLevel);
          col += uRim * uFlash * 0.35 * smoothstep(${STAGE_R}, 0.0, d);
          gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
#include <fog_fragment>
        }`,
    });
    mat.uniforms.tRefl.value = null; // replaced after target creation
    M.mat = mat;
    // fog uniforms got merged; restore our object refs so updates propagate
    for (const k in mirrorUniforms) if (k !== 'tRefl') mat.uniforms[k] = mirrorUniforms[k];
    const geo = new T.CircleGeometry(STAGE_R, 96);
    M.mesh = new T.Mesh(geo, mat); M.mesh.rotation.x = -Math.PI / 2; M.mesh.position.y = STAGE_Y; M.mesh.name = 'mirror'; scene.add(M.mesh);
  }
  function sizeMirror(w, h) {
    if (M.rt) M.rt.dispose();
    M.rt = new T.WebGLRenderTarget(Math.max(8, w >> 1), Math.max(8, h >> 1), { type: T.HalfFloatType, depthBuffer: true });
    M.rt.texture.name = 'mirror';
    mirrorUniforms.tRefl.value = M.rt.texture; M.mat.uniforms.tRefl.value = M.rt.texture;
  }
  // Planar reflection: reflect the main camera across the deck plane (oblique near-plane clipping).
  const _plane = new T.Plane(), _n = new T.Vector3(0, 1, 0), _p = new T.Vector3(0, STAGE_Y, 0), _camPos = new T.Vector3(), _rot = new T.Matrix4(), _look = new T.Vector3(), _view = new T.Vector3(), _target = new T.Vector3(), _clip = new T.Vector4(), _q = new T.Vector4(), _up = new T.Vector3();
  function renderMirror(cam) {
    if (!M.rt) return;
    const v = M.vcam;
    _camPos.setFromMatrixPosition(cam.matrixWorld);
    _rot.extractRotation(cam.matrixWorld); _look.set(0, 0, -1).applyMatrix4(_rot).add(_camPos);
    _up.set(0, 1, 0).applyMatrix4(_rot);
    _view.set(_camPos.x, 2 * STAGE_Y - _camPos.y, _camPos.z);
    _target.set(_look.x, 2 * STAGE_Y - _look.y, _look.z);
    v.position.copy(_view); v.up.copy(_up).reflect(_n); v.lookAt(_target); v.near = cam.near; v.far = cam.far; v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix);
    M.tex.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    M.tex.multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    mirrorUniforms.uMatrix.value.copy(M.tex);
    // oblique clipping plane at the deck surface
    _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(v.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pe = v.projectionMatrix.elements;
    _q.x = (Math.sign(_clip.x) + pe[8]) / pe[0]; _q.y = (Math.sign(_clip.y) + pe[9]) / pe[5]; _q.z = -1; _q.w = (1 + pe[10]) / pe[14];
    _clip.multiplyScalar(2 / _clip.dot(_q));
    pe[2] = _clip.x; pe[6] = _clip.y; pe[10] = _clip.z + 1; pe[14] = _clip.w;
    M.mesh.visible = false; LIGHTS.poolGroup && (LIGHTS.poolGroup.visible = false);
    const prevTarget = renderer.getRenderTarget(); renderer.setRenderTarget(M.rt); renderer.clear(); renderer.render(scene, v); renderer.setRenderTarget(prevTarget);
    M.mesh.visible = true; LIGHTS.poolGroup && (LIGHTS.poolGroup.visible = true);
  }

  // ---------- Stage drum (LED skirt) ----------
  const ledUniforms = { uT: { value: 0 }, uLevel: { value: 0 }, uKick: { value: 0 }, uHat: { value: 0 }, uColA: { value: new T.Color(0xff2e88) }, uColB: { value: new T.Color(0x35e6ff) }, uDim: { value: 1 } };
  {
    const mat = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, ledUniforms]), fog: true,
      vertexShader: `varying vec2 vUv; varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWorld = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
 }`,
      fragmentShader: `uniform float uT, uLevel, uKick, uHat, uDim; uniform vec3 uColA, uColB; varying vec2 vUv; varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
        void main(){
          vec2 cells = vec2(96.0, 3.0); vec2 cell = floor(vUv * cells); vec2 f = fract(vUv * cells);
          float led = step(0.12, f.x) * step(0.14, f.y) * step(f.x, 0.88) * step(f.y, 0.86);
          float x = cell.x / cells.x; float row = cell.y;
          float chase = fract(x * 6.0 - uT * 1.2);
          float band = row == 0.0 ? 0.35 + uLevel * 0.5 : row == 1.0 ? pow(1.0 - chase, 4.0) * (0.5 + uKick) : pow(fract(x * 3.0 + uT * 0.4), 3.0) * (0.3 + uHat * 0.8);
          vec3 col = mix(uColA, uColB, fract(x * 2.0 + uT * 0.1)) * band * uDim * led;
          col += vec3(0.02, 0.015, 0.04) * (1.0 - led);
          gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
#include <fog_fragment>
        }`,
    });
    for (const k in ledUniforms) mat.uniforms[k] = ledUniforms[k];
    const drum = new T.Mesh(new T.CylinderGeometry(STAGE_R, STAGE_R, STAGE_Y, 96, 1, true), mat); drum.position.y = STAGE_Y / 2; drum.name = 'drum'; scene.add(drum);
    const rim = new T.Mesh(new T.TorusGeometry(STAGE_R - 0.02, 0.035, 10, 128), new T.MeshBasicMaterial({ color: 0xff2e88 })); rim.rotation.x = Math.PI / 2; rim.position.y = STAGE_Y + 0.005; scene.add(rim);
    const rimLow = new T.Mesh(new T.TorusGeometry(STAGE_R, 0.02, 8, 128), new T.MeshBasicMaterial({ color: 0x35e6ff })); rimLow.rotation.x = Math.PI / 2; rimLow.position.y = 0.03; scene.add(rimLow);
  }

  // ---------- LED wall + columns ----------
  const logo = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.font = '900 150px system-ui, "Segoe UI", Roboto, "DejaVu Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.translate(512, 100); x.scale(1.0, 1.0); x.fillText('V E V O', 0, 0); x.restore();
    x.font = '700 70px system-ui, "Segoe UI", Roboto, "DejaVu Sans", sans-serif'; x.fillText('D A N C E', 512, 212);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  function ledMaterial(mode, cells) {
    const u = { uT: { value: 0 }, uLevel: { value: 0 }, uKick: { value: 0 }, uHat: { value: 0 }, uSnare: { value: 0 }, uDim: { value: 1 }, uMode: { value: mode }, uCells: { value: new T.Vector2(cells[0], cells[1]) }, uLogo: { value: logo }, uBands: { value: new Float32Array(16) }, uColA: { value: new T.Color(0xff2e88) }, uColB: { value: new T.Color(0x35e6ff) } };
    const mat = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, u]), fog: true,
      vertexShader: `varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
 }`,
      fragmentShader: `
        uniform float uT, uLevel, uKick, uHat, uSnare, uDim, uMode; uniform vec2 uCells; uniform sampler2D uLogo; uniform float uBands[16]; uniform vec3 uColA, uColB;
        varying vec2 vUv;
#include <common>
#include <fog_pars_fragment>
        vec3 rainbow(float t){ return mix(mix(vec3(1.0,0.18,0.53), vec3(0.2,0.9,1.0), smoothstep(0.0,0.5,t)), vec3(1.0,0.8,0.35), smoothstep(0.5,1.0,t)); }
        void main(){
          vec2 cell = floor(vUv * uCells); vec2 f = fract(vUv * uCells);
          float led = step(0.1, f.x) * step(0.1, f.y) * step(f.x, 0.9) * step(f.y, 0.9);
          vec2 cuv = cell / uCells;
          vec3 col = vec3(0.02, 0.01, 0.05);
          if (uMode < 0.5) {
            // wall: gradient backdrop + sunburst + mirrored equaliser + logo + scan sweep
            col += vec3(0.25, 0.05, 0.45) * (1.0 - cuv.y) * (0.5 + uLevel * 0.6);
            float r = length((cuv - vec2(0.5, 0.55)) * vec2(1.0, 1.6));
            float burst = pow(max(0.0, sin(atan(cuv.y - 0.55, cuv.x - 0.5) * 9.0 + uT * 0.6)), 6.0) * smoothstep(0.9, 0.1, r);
            col += uColB * burst * (0.1 + uKick * 0.3);
            float bx = abs(cuv.x - 0.5) * 2.0; int bi = int(min(15.0, floor(bx * 16.0)));
            float h = 0.06; for (int i = 0; i < 16; i++) if (i == bi) h = uBands[i] * 0.42 + 0.06;
            if (cuv.y < h) { col += rainbow(bx) * (0.45 + uLevel * 0.4); if (h - cuv.y < 0.03) col += vec3(0.45); }
            if (cuv.y < 0.04) col += rainbow(bx) * uLevel * 0.6;
            // waveform line
            float wy = 0.72 + 0.07 * sin(cuv.x * 18.0 + uT * 4.0) * (0.3 + uLevel) + 0.04 * sin(cuv.x * 41.0 - uT * 7.0);
            if (abs(cuv.y - wy) < 0.012) col += vec3(1.0, 1.0, 1.0) * (0.5 + uSnare * 0.6);
            // logo
            vec2 lu = (cuv - vec2(0.5, 0.83)) * vec2(2.4, 2.4) + 0.5;
            if (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) { float a = texture2D(uLogo, vec2(lu.x, lu.y)).a; col += mix(vec3(1.0), uColA, 0.35) * a * (1.1 + uKick * 0.9); }
            float sweep = smoothstep(0.03, 0.0, abs(fract(cuv.y + uT * 0.12) - 0.5) - 0.48); col += uColB * sweep * 0.3;
          } else {
            // column: vertical equaliser with a travelling pulse
            int bi = int(min(15.0, floor((1.0 - cuv.y) * 16.0))); float v = 0.0;
            for (int i = 0; i < 16; i++) if (i == bi) v = uBands[i];
            float w = v * 0.9 + 0.08; if (abs(cuv.x - 0.5) < w * 0.5) col += rainbow(cuv.y) * (0.35 + v * 0.6);
            float pulse = smoothstep(0.08, 0.0, abs(fract(cuv.y - uT * 0.5) - 0.5)); col += vec3(1.0) * pulse * (0.15 + uKick * 0.45);
          }
          col *= uDim * led; col += vec3(0.015, 0.01, 0.03) * (1.0 - led);
          gl_FragColor = vec4(col, 1.0);
#include <colorspace_fragment>
#include <fog_fragment>
        }`,
    });
    for (const k in u) mat.uniforms[k] = u[k]; return { mat, u };
  }
  const wall = ledMaterial(0, [64, 32]);
  { const m = new T.Mesh(new T.PlaneGeometry(7.6, 3.9), wall.mat); m.position.set(0, 2.05, -3.4); m.name = 'wall'; scene.add(m);
    const frame = new T.Mesh(new T.BoxGeometry(7.9, 4.2, 0.3), blackMatte); frame.position.set(0, 2.05, -3.6); scene.add(frame); }
  const cols = [ledMaterial(1, [6, 48]), ledMaterial(1, [6, 48])];
  [-4.3, 4.3].forEach((x, i) => { const m = new T.Mesh(new T.PlaneGeometry(0.62, 4.4), cols[i].mat); m.position.set(x, 2.2, -3.2); m.name = 'col'; scene.add(m);
    const frame = new T.Mesh(new T.BoxGeometry(0.74, 4.6, 0.3), blackMatte); frame.position.set(x, 2.2, -3.4); scene.add(frame); });

  // ---------- Truss ----------
  function truss(len, r) { const g = []; const N = 4, rad = r;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + Math.PI / 4; const c = new T.CylinderGeometry(0.02, 0.02, len, 6); c.translate(0, 0, 0); c.rotateZ(Math.PI / 2); c.translate(0, Math.cos(a) * rad, Math.sin(a) * rad); g.push(c); }
    const n = Math.floor(len / 0.35); for (let i = 0; i < n; i++) { const d = new T.CylinderGeometry(0.012, 0.012, rad * 2, 5); d.rotateX(i % 2 ? 0.8 : -0.8); d.translate(-len / 2 + (i + 0.5) * 0.35, 0, 0); g.push(d); }
    return T.BufferGeometryUtils.mergeGeometries(g.map((x) => x.toNonIndexed()), false); }
  { const m = new T.Mesh(truss(10, 0.16), steel); m.position.set(0, 4.35, -1.0); scene.add(m);
    [-5, 5].forEach((x) => { const t = new T.Mesh(truss(4.35, 0.14), steel); t.rotation.z = Math.PI / 2; t.position.set(x, 2.175, -1.0); scene.add(t); }); }

  // ---------- Moving heads: beams + lens + floor pools ----------
  // unit cone: apex at the origin, opening along +Y with length 1 (scaled per light)
  const coneGeo = (() => { const g = new T.ConeGeometry(1, 1, 28, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI); g.translate(0, 1, 0); return g; })();
  function beamMaterial() { return new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
    uniforms: { uColor: { value: new T.Color(0xffffff) }, uIntensity: { value: 1 }, uNoise: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY = uv.y; vec4 wp = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uIntensity; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float fall = pow(1.0 - clamp(vY, 0.0, 1.0), 1.4) * smoothstep(0.0, 0.05, vY); float flick = 0.9 + 0.1 * sin(vY * 40.0); gl_FragColor = vec4(uColor * edge * fall * uIntensity * flick, 1.0); }` }); }
  const heads = [];
  const poolGroup = new T.Group(); poolGroup.name = 'pools'; scene.add(poolGroup); LIGHTS.poolGroup = poolGroup;
  for (let i = 0; i < 8; i++) {
    const x = -4.2 + i * 1.2, rig = new T.Group(); rig.position.set(x, 4.2, -1.0); scene.add(rig);
    const base = new T.Mesh(new T.BoxGeometry(0.22, 0.12, 0.22), blackMatte); rig.add(base);
    const pan = new T.Group(); pan.position.y = -0.08; rig.add(pan);
    [-0.1, 0.1].forEach((z) => { const arm = new T.Mesh(new T.BoxGeometry(0.03, 0.26, 0.03), darkMetal); arm.position.set(0, -0.12, z); pan.add(arm); });
    const tilt = new T.Group(); tilt.position.y = -0.22; pan.add(tilt);
    const head = new T.Mesh(new T.CylinderGeometry(0.07, 0.08, 0.24, 14), darkMetal); head.rotation.x = Math.PI / 2; head.position.y = 0.12; tilt.add(head);
    const lens = new T.Mesh(new T.CircleGeometry(0.065, 16), new T.MeshBasicMaterial({ color: 0xffffff })); lens.position.y = 0.241; lens.rotation.x = -Math.PI / 2; tilt.add(lens);
    const bm = beamMaterial(); const beam = new T.Mesh(coneGeo, bm); beam.frustumCulled = false; beam.name = 'beam'; tilt.add(beam); beam.layers.set(1);
    const pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = STAGE_Y + 0.006; pool.layers.set(1); poolGroup.add(pool);
    heads.push({ rig, pan, tilt, lens, beam, bm, pool, seed: i * 1.7, color: new T.Color(), targets: [] });
  }
  // per-head aim schedule over the loop: one new target on some kicks (hash-selected), so the rig is a pure function of t
  for (const h of heads) for (const kt of B.kickTimes) if (R.hash(kt * 3.3 + h.seed) > 0.45) h.targets.push({ t: kt, pan: (R.hash(kt + h.seed) - 0.5) * 2.4, tilt: 0.35 + R.hash(kt * 1.7 + h.seed) * 0.6 });
  // Lasers
  const lasers = [];
  for (let i = 0; i < 6; i++) {
    const pivot = new T.Group(); pivot.position.set(-3.3 + i * 1.32, 4.3, -0.95); scene.add(pivot);
    const core = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 9, 6, 1, true), new T.MeshBasicMaterial({ color: 0x60ffd0, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    core.position.y = -4.5; core.layers.set(1); pivot.add(core);
    const glow = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 9, 6, 1, true), new T.MeshBasicMaterial({ color: 0x60ffd0, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.08, fog: false }));
    glow.position.y = -4.5; glow.layers.set(1); pivot.add(glow);
    lasers.push({ pivot, core, glow, seed: i * 2.3 });
  }
  // Speakers
  const speakers = [];
  [-3.7, 3.7].forEach((x, i) => {
    const g = new T.Group(); g.position.set(x, 0, -1.5); scene.add(g);
    for (let k = 0; k < 3; k++) { const b = new T.Mesh(new T.RoundedBoxGeometry(0.8, 0.52, 0.62, 3, 0.04), new T.MeshStandardMaterial({ color: 0x0e0e14, roughness: 0.45, metalness: 0.5 })); b.position.y = 0.27 + k * 0.53; g.add(b);
      const w = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.03, 24), new T.MeshStandardMaterial({ color: 0x05050a, roughness: 0.9 })); w.rotation.x = Math.PI / 2; w.position.set(0, 0.27 + k * 0.53, 0.33); g.add(w);
      const dot = new T.Mesh(new T.CircleGeometry(0.05, 12), new T.MeshStandardMaterial({ color: 0x202030, roughness: 0.5, metalness: 0.6 })); dot.position.set(0, 0.27 + k * 0.53, 0.35); g.add(dot); }
    const strip = new T.Mesh(new T.BoxGeometry(0.06, 1.55, 0.02), new T.MeshBasicMaterial({ color: 0x35e6ff })); strip.position.set(0.3, 0.8, 0.33); g.add(strip);
    speakers.push(g);
  });
  // Confetti cannons (cosmetic)
  const cannons = [];
  [[-2.3, 1.7, -0.5], [2.3, 1.7, 0.5]].forEach((c) => { const m = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.55, 12), darkMetal); m.position.set(c[0], STAGE_Y + 0.3, c[1]); m.rotation.set(-0.9, 0, c[2] * 1.2); scene.add(m); cannons.push(m); });
  // Disco ball
  const ball = new T.Mesh(new T.IcosahedronGeometry(0.34, 2), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 1.0, envMapIntensity: 1.4, flatShading: true })); ball.position.set(0, 4.75, 0.2); scene.add(ball);
  const ballWire = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.9, 4), steel); ballWire.position.set(0, 5.3, 0.2); scene.add(ballWire);

  // ---------- Crowd silhouettes (foreground) ----------
  const crowd = { n: 54, body: null, hands: null, phones: null, seeds: [] };
  {
    const head = new T.SphereGeometry(0.13, 12, 10); head.translate(0, 1.62, 0);
    const torso = new T.CapsuleGeometry(0.22, 0.7, 4, 10); torso.translate(0, 1.0, 0); torso.scale(1, 1, 0.7);
    const body = T.BufferGeometryUtils.mergeGeometries([head.toNonIndexed(), torso.toNonIndexed()], false);
    const mat = new T.MeshStandardMaterial({ color: 0x05040b, roughness: 0.95, metalness: 0 });
    crowd.body = new T.InstancedMesh(body, mat, crowd.n); crowd.body.frustumCulled = false; crowd.body.name = 'crowd'; scene.add(crowd.body);
    const armGeo = new T.CapsuleGeometry(0.04, 0.55, 3, 6); armGeo.translate(0, 0.3, 0);
    crowd.hands = new T.InstancedMesh(armGeo, mat, crowd.n); crowd.hands.frustumCulled = false; crowd.hands.name = 'crowd'; scene.add(crowd.hands);
    const phoneGeo = new T.PlaneGeometry(0.07, 0.12);
    crowd.phones = new T.InstancedMesh(phoneGeo, new T.MeshBasicMaterial({ color: 0xcdf6ff, blending: T.AdditiveBlending, transparent: true, opacity: 0.9, depthWrite: false, fog: false }), crowd.n); crowd.phones.frustumCulled = false; crowd.phones.name = 'crowd'; scene.add(crowd.phones);
    for (let i = 0; i < crowd.n; i++) { const row = Math.floor(i / 18), col = i % 18;
      crowd.seeds.push({ x: -5.2 + col * (10.4 / 17) + (R.hash(i * 3.1) - 0.5) * 0.5, z: 6.4 + row * 1.4 + R.hash(i * 1.7) * 0.7, s: 0.85 + R.hash(i * 5.3) * 0.3, ph: R.hash(i * 9.9) * 6.28, arm: R.hash(i * 2.7) > 0.45, sx: R.hash(i * 4.1) > 0.5 ? 1 : -1 }); }
  }
  // ---------- Haze sprites ----------
  const haze = [];
  for (let i = 0; i < 9; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: softTex, color: 0x6f5cff, transparent: true, opacity: 0.035, depthWrite: false, fog: false })); s.layers.set(1); s.name = 'haze'; s.scale.set(4 + R.hash(i) * 3, 4 + R.hash(i) * 3, 1); scene.add(s); haze.push({ s, seed: i * 1.3 }); }

  // ---------- Palette per section ----------
  const PAL = [
    { a: 0xff2e88, b: 0x35e6ff }, { a: 0xff2e88, b: 0x35e6ff }, { a: 0xffb347, b: 0x35e6ff }, { a: 0xff2e88, b: 0x9b5cff },
    { a: 0x7b4fff, b: 0xff2e88 }, { a: 0xffffff, b: 0xff2e88 }, { a: 0xff2e88, b: 0x35e6ff },
  ];
  const _v = new T.Vector3(), _v2 = new T.Vector3(), _qq = new T.Quaternion(), _m = new T.Matrix4(), _e = new T.Euler();
  const STAGE = {
    heads, lasers, speakers, cannons, renderMirror, sizeMirror, mirrorUniforms, ledUniforms, wall, cols, ball, crowd, haze, STAGE_Y, STAGE_R,
    // per-frame update
    update(t, dt, dancer) {
      B.set(t);
      const sec = B.section, pal = PAL[sec] || PAL[0], dim = sec === 4 ? 0.35 : 1;
      const colA = new T.Color(pal.a), colB = new T.Color(pal.b);
      // LED uniforms
      for (const L of [wall, ...cols]) { L.u.uT.value = t; L.u.uLevel.value = B.level * 1.3; L.u.uKick.value = B.hit; L.u.uHat.value = B.hat; L.u.uSnare.value = B.snare; L.u.uDim.value = dim * (1 + 0.25 * B.hit); L.u.uColA.value.copy(colA); L.u.uColB.value.copy(colB); L.u.uBands.value.set(B.bands); }
      for (const k in ledUniforms) { if (k === 'uT') ledUniforms[k].value = t; }
      ledUniforms.uLevel.value = B.level * 1.3; ledUniforms.uKick.value = B.hit; ledUniforms.uHat.value = B.hat; ledUniforms.uDim.value = dim; ledUniforms.uColA.value.copy(colA); ledUniforms.uColB.value.copy(colB);
      const mu = mirrorUniforms; mu.uTime.value = t; mu.uKick.value = B.hit; mu.uLevel.value = B.level; mu.uRim.value.copy(colA); mu.uAccent.value.copy(colB);
      mu.uFlash.value = Math.max(0, B.hitAt(t, 0.5) * (sec === 5 ? 1 : 0));
      if (dancer) { DANCER.worldPos(DANCER.hips, _v); const h = Math.max(0, _v.y - 1.2); mu.uBlob.value.set(_v.x, _v.z, 0.55 + h * 0.5, 0.55 * Math.max(0.2, 1 - h * 1.5)); }
      // moving heads: aim targets snap on kicks (deterministic per kick time), eased between snaps — stateless in t
      for (const h of heads) {
        const L = h.targets; let pan, tilt;
        if (!L.length) { pan = 0; tilt = 0.5; }
        else { let i = L.length - 1; while (i > 0 && L[i].t > t) i--; const off = L[i].t > t ? -BEAT.DUR : 0;  // before the first snap: continue from the loop's last target
          const k = R.smooth(R.clamp((t - (L[i].t + off)) / 0.3, 0, 1)), prev = L[(i - 1 + L.length) % L.length];
          pan = prev.pan + (L[i].pan - prev.pan) * k; tilt = prev.tilt + (L[i].tilt - prev.tilt) * k; }
        const sweep = Math.sin(t * 0.55 + h.seed) * 0.5;
        h.pan.rotation.y = pan * 0.7 + sweep * 0.3; h.tilt.rotation.x = tilt;
        h.color.copy(colA).lerp(colB, (Math.sin(h.seed * 3) + 1) / 2 * (sec === 5 ? 1 : 0.6));
        const inten = OPT.nobeams ? 0 : (sec === 4 ? 0.35 : 1) * (0.22 + 0.18 * B.hit);
        h.bm.uniforms.uColor.value.copy(h.color); h.bm.uniforms.uIntensity.value = inten;
        h.lens.material.color.copy(h.color).multiplyScalar(2.0); h.lens.material.color.r = Math.min(3, h.lens.material.color.r + 0.8);
        const len = 9; h.beam.scale.set(Math.tan(0.17) * len, len, Math.tan(0.17) * len);
        // floor pool where the beam hits the deck
        _v.set(0, 1, 0).applyQuaternion(h.tilt.getWorldQuaternion(_qq)); h.tilt.getWorldPosition(_v2);
        const s2 = (STAGE_Y + 0.01 - _v2.y) / Math.min(-0.05, _v.y); const px = _v2.x + _v.x * s2, pz = _v2.z + _v.z * s2;
        const r = Math.hypot(px, pz), on = r < STAGE_R - 0.1 && s2 > 0 && s2 < 30;
        h.pool.visible = on; if (on) { const rad = 0.45 + s2 * 0.085; h.pool.position.x = px; h.pool.position.z = pz; h.pool.scale.set(rad * 2, rad * 2, 1); h.pool.material.color.copy(h.color).multiplyScalar(inten * 1.5); }
      }
      // lasers
      for (const l of lasers) { const ph = t * 1.3 + l.seed; const fan = sec === 5 ? 1 : 0.45;
        l.pivot.rotation.set(0.55 + 0.35 * Math.sin(ph), Math.sin(ph * 0.7 + l.seed) * 1.1, 0); l.pivot.rotation.z = (l.seed - 6) * 0.08 * fan + Math.sin(t * 0.9 + l.seed) * 0.25;
        const c = (Math.floor(l.seed) % 2) ? colB : new T.Color(0x60ffd0); l.core.material.color.copy(c).multiplyScalar(2.2); l.glow.material.color.copy(c);
        l.core.visible = l.glow.visible = sec !== 4; }
      for (const s of speakers) { const p = 1 + 0.025 * B.hit; s.scale.set(1, p, 1); }
      ball.rotation.y = t * 0.4; ball.rotation.x = 0.2;
      // haze drift
      for (const h of haze) { h.s.position.set(Math.sin(t * 0.21 + h.seed) * 3.2, 1.2 + Math.sin(t * 0.33 + h.seed * 2) * 0.8 + 0.6, Math.cos(t * 0.17 + h.seed) * 2.6 - 0.6); }
      // crowd bounce
      const hit = B.hit, level = B.level;
      for (let i = 0; i < crowd.n; i++) { const c = crowd.seeds[i]; const bob = Math.max(0, Math.sin(t * 6.1 + c.ph)) * 0.09 * (0.3 + hit) + level * 0.03;
        _m.compose(_v.set(c.x, bob, c.z), _qq.setFromEuler(_e.set(0, c.sx * 0.25, c.sx * 0.08 + Math.sin(t * 2 + c.ph) * 0.06)), _v2.set(c.s, c.s, c.s)); crowd.body.setMatrixAt(i, _m);
        const up = c.arm ? 1 : 0.2, sway = Math.sin(t * 3 + c.ph) * 0.35;
        _m.compose(_v.set(c.x + c.sx * 0.28 * c.s, 1.35 * c.s + bob, c.z), _qq.setFromEuler(_e.set(sway * 0.5, 0, c.sx * (1.2 - up * 0.9 + sway * 0.3))), _v2.set(1, 1, 1)); crowd.hands.setMatrixAt(i, _m);
        _m.compose(_v.set(c.x + c.sx * 0.62 * c.s, 1.95 * c.s * up + bob + 0.35 * (1 - up), c.z + 0.02), _qq.setFromEuler(_e.set(0, Math.sin(t * 1.7 + c.ph) * 0.5, 0.3 + sway * 0.4)), _v2.set(1, 1, 1)); crowd.phones.setMatrixAt(i, _m); }
      crowd.body.instanceMatrix.needsUpdate = true; crowd.hands.instanceMatrix.needsUpdate = true; crowd.phones.instanceMatrix.needsUpdate = true;
      LIGHTS.rim.color.copy(colB); LIGHTS.rim2.color.copy(colA);
    },
  };
  window.STAGE = STAGE;
})();
