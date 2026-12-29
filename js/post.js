// Post-processing: HDR scene target -> bloom -> depth-of-field blur -> final composite
// (tone map, colour grade, vignette, grain, chromatic aberration, flash, titles, loop fade).
(function () {
  const T = THREE, R = RIG, B = window.BEAT;
  const quadScene = new T.Scene(), quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial()); quad.frustumCulled = false; quadScene.add(quad);
  let sceneRT = null, rtA = null, rtB = null, bloom = null, W = 0, H = 0;
  const uBlur = { tColor: { value: null }, tDepth: { value: null }, uDir: { value: new T.Vector2(1, 0) }, uTexel: { value: new T.Vector2() }, uNear: { value: 0.05 }, uFar: { value: 70 }, uFocus: { value: 3 }, uAperture: { value: 0.5 } };
  const uFinal = { tColor: { value: null }, tDepth: { value: null }, tBlur: { value: null }, tTitles: { value: null }, uNear: { value: 0.05 }, uFar: { value: 70 }, uFocus: { value: 3 }, uAperture: { value: 0.5 }, uRes: { value: new T.Vector2() },
    uTime: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uGrain: { value: 0.045 }, uVignette: { value: 0.55 }, uCA: { value: 0.012 }, uTitleA: { value: 0 }, uTitleB: { value: 0 }, uLens: { value: 1 } };
  const blurMat = new T.ShaderMaterial({
    uniforms: uBlur, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tColor, tDepth; uniform vec2 uDir, uTexel; uniform float uNear, uFar, uFocus, uAperture;
      varying vec2 vUv;
#include <packing>
      float cocAt(vec2 uv){ float dist = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); return smoothstep(0.0, 1.0, abs(dist - uFocus) / (max(0.08, uFocus * 0.22) / uAperture)); }
      void main(){
        float c0 = cocAt(vUv); vec3 sum = texture2D(tColor, vUv).rgb * (0.08 + c0); float wsum = 0.08 + c0;
        for (int i = 1; i <= 8; i++) { float w = exp(-float(i) * float(i) / 20.0); for (int s = -1; s <= 1; s += 2) { vec2 uv = vUv + uDir * uTexel * float(i) * 1.35 * float(s); float c = cocAt(uv); float ww = w * (0.08 + c); sum += texture2D(tColor, uv).rgb * ww; wsum += ww; } }
        gl_FragColor = vec4(sum / wsum, 1.0);
      }`,
  });
  const finalMat = new T.ShaderMaterial({
    uniforms: uFinal, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tColor, tDepth, tBlur, tTitles; uniform vec2 uRes; uniform float uNear, uFar, uFocus, uAperture, uTime, uFlash, uFade, uGrain, uVignette, uCA, uTitleA, uTitleB, uLens;
      varying vec2 vUv;
#include <packing>
#include <common>
      float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main(){
        vec2 c = vUv - 0.5; float r2 = dot(c, c);
        vec2 uv = 0.5 + c * (1.0 + 0.035 * r2 * uLens);             // gentle barrel
        float ca = uCA * (0.3 + r2 * 2.5);
        vec3 col; col.r = texture2D(tColor, uv + c * ca).r; col.g = texture2D(tColor, uv).g; col.b = texture2D(tColor, uv - c * ca).b;
        vec3 blur; blur.r = texture2D(tBlur, uv + c * ca * 1.6).r; blur.g = texture2D(tBlur, uv).g; blur.b = texture2D(tBlur, uv - c * ca * 1.6).b;
        float dist = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
        float coc = smoothstep(0.0, 1.0, abs(dist - uFocus) / (max(0.08, uFocus * 0.22) / uAperture));
        float amt = smoothstep(0.04, 0.55, coc);
        col = mix(col, blur, amt);
        col += max(blur - 1.2, 0.0) * 0.45 * amt;                    // bokeh glow on bright highlights
        col += vec3(1.0, 0.95, 1.0) * uFlash * 0.9;
        gl_FragColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
        vec3 dc = gl_FragColor.rgb;
        float l = dot(dc, vec3(0.299, 0.587, 0.114));
        dc = mix(vec3(l), dc, 1.1);                                   // saturation
        dc = pow(max(dc, 0.0), vec3(0.97, 0.99, 1.03));               // cool shadows, warm highlights
        dc = (dc - 0.5) * 1.06 + 0.5 + 0.012;                         // contrast + lifted blacks
        dc *= 1.0 - uVignette * smoothstep(0.18, 1.1, r2 * 1.9);      // vignette
        dc += (hash12(vUv * uRes + fract(uTime) * 173.0) - 0.5) * uGrain; // film grain
        vec4 ti = texture2D(tTitles, vUv);
        dc = mix(dc, ti.rgb, ti.a * max(uTitleA, uTitleB));
        dc *= 1.0 - uFade;
        gl_FragColor = vec4(dc, 1.0);
      }`,
  });
  // Titles texture: intro wordmark (top) + outro credit (bottom), white on transparent.
  function makeTitles(w, h) {
    const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    const s = c.width / 720;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(255,46,136,0.9)'; x.shadowBlur = 30 * s;
    x.fillStyle = '#ffffff'; x.font = `900 ${86 * s}px system-ui, "Segoe UI", Roboto, "DejaVu Sans", sans-serif`;
    x.fillText('VEVO', c.width / 2, c.height * 0.17);
    x.shadowColor = 'rgba(53,230,255,0.9)'; x.fillStyle = '#ffd166'; x.font = `800 ${40 * s}px system-ui, "Segoe UI", Roboto, "DejaVu Sans", sans-serif`;
    x.fillText('D A N C E', c.width / 2, c.height * 0.17 + 66 * s);
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,0.85)'; x.font = `600 ${22 * s}px system-ui, "Segoe UI", Roboto, "DejaVu Sans", sans-serif`;
    x.fillText('Renu Debnath  ·  30s loop', c.width / 2, c.height * 0.17 + 112 * s);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  let titlesA = null, titlesB = null;
  const POST = {
    uFinal, uBlur,
    init(w, h, ss) { W = Math.round(w * ss); H = Math.round(h * ss);
      sceneRT = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
      rtA = new T.WebGLRenderTarget(W >> 1, H >> 1, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      rtB = rtA.clone();
      bloom = new T.UnrealBloomPass(new T.Vector2(W, H), 0.28, 0.4, 1.0);   // threshold in linear HDR: only true highlights bloom
      this.resize(W, H);
      if (!titlesA) { titlesA = makeTitles(W, H); }  // rendered at the real output resolution
      uFinal.tTitles.value = titlesA; return this; },
    resize(w, h) { W = w; H = h; if (sceneRT) { sceneRT.setSize(W, H); rtA.setSize(W >> 1, H >> 1); rtB.setSize(W >> 1, H >> 1); bloom.setSize(W, H); }
      uBlur.uTexel.value.set(1 / (W >> 1), 1 / (H >> 1)); uFinal.uRes.value.set(W, H); },
    render(scene, camera, t) {
      B.set(t);
      if (window.STAGE) STAGE.renderMirror(camera);
      renderer.setRenderTarget(sceneRT); renderer.clear(); renderer.render(scene, camera);
      if (!window.OPT.nobloom) bloom.render(renderer, null, sceneRT, 0, false);  // additive bloom into the HDR target
      const st = window.CAMERA ? CAMERA.state : { focus: 3, aperture: 0.5 };
      uBlur.tColor.value = sceneRT.texture; uBlur.tDepth.value = sceneRT.depthTexture; uBlur.uNear.value = camera.near; uBlur.uFar.value = camera.far; uBlur.uFocus.value = st.focus; uBlur.uAperture.value = window.OPT.nodof ? 0.0001 : st.aperture;
      uBlur.uDir.value.set(1, 0); quad.material = blurMat; renderer.setRenderTarget(rtA); renderer.render(quadScene, quadCam);
      uBlur.tColor.value = rtA.texture; uBlur.uDir.value.set(0, 1); renderer.setRenderTarget(rtB); renderer.render(quadScene, quadCam);
      uFinal.uNear.value = camera.near; uFinal.uFar.value = camera.far; uFinal.uFocus.value = st.focus; uFinal.uAperture.value = window.OPT.nodof ? 0.0001 : st.aperture; uFinal.uTime.value = t;
      const sec = B.section;
      uFinal.uFlash.value = Math.max(0, B.hitAt(t, 0.22) * (sec === 5 ? 0.35 : 0.08) + (t >= 24.05 && t < 24.3 ? 0.6 * (1 - (t - 24.05) / 0.25) : 0));
      uFinal.uFade.value = Math.max(t < 0.35 ? 1 - t / 0.35 : 0, t > 29.72 ? (t - 29.72) / 0.28 : 0);
      const a = t > 0.55 && t < 3.8 ? Math.min(1, (t - 0.55) / 0.6) * Math.min(1, (3.8 - t) / 0.6) : 0;
      uFinal.uTitleA.value = a; uFinal.uTitleB.value = 0;
      quad.material = finalMat; uFinal.tColor.value = sceneRT.texture; uFinal.tDepth.value = sceneRT.depthTexture; uFinal.tBlur.value = rtB.texture;
      renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    },
  };
  window.POST = POST;
})();
