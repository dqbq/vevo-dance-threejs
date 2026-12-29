// Renderer, scene, camera, key lights and the audio-sync (BEAT) helper.
(function () {
  const T = THREE, R = RIG;
  const q = new URLSearchParams(location.search);
  // Stage design size: 9:16 portrait (the page scales the canvas to fit).
  const W = 720, H = 1280;
  const opt = {
    pr: +(q.get('pr') || Math.min(window.devicePixelRatio || 1, 1.5)),   // canvas pixel scale
    ss: +(q.get('ss') || 1),                                            // extra supersample of the scene pass
    clean: q.has('clean'),                                              // hide DOM overlays
    still: q.has('still') || q.has('hoot'),                             // no live loop: frames come only from draw(t)/SEEK(t) (render capture)
    debug: q.get('debug') || '', hide: q.get('hide') || '', nopost: q.has('nopost'), nodof: q.has('nodof'), nobloom: q.has('nobloom'), nobeams: q.has('nobeams'),
  };
  window.OPT = opt;
  window.STAGE_W = W; window.STAGE_H = H;

  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(W * opt.pr, H * opt.pr, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x05020c, 1);
  renderer.domElement.id = 'stage';
  document.body.appendChild(renderer.domElement);
  window.renderer = renderer;
  if (q.has('dbg')) { // diagnose invalid programs
    const gl = renderer.getContext(); const orig = gl.useProgram.bind(gl); const seen = new Set();
    gl.useProgram = (p) => { if (p && !seen.has(p)) { seen.add(p); const ok = gl.getProgramParameter(p, gl.LINK_STATUS); if (!ok) console.log('[dbg] INVALID PROGRAM: ' + gl.getProgramInfoLog(p).slice(0, 600)); } orig(p); };
  }

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x06030f, 0.03);
  window.scene = scene;

  // Camera: cinematic 9:16 portrait. Shots are driven from camera.js.
  const camera = new T.PerspectiveCamera(36, W / H, 0.05, 70);
  camera.position.set(0, 1.6, 7);
  camera.layers.enable(1); // layer 1: seen by the main camera only (not by the floor reflection)
  window.camera = camera;

  // Environment for the PBR props (truss, speakers, boots): neutral studio room.
  {
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();
  }

  // ---- Key lights for the toon shading ----
  const key = new T.DirectionalLight(0xfff1e6, 1.5); key.position.set(2.6, 4.2, 3.6); scene.add(key); scene.add(key.target); key.target.position.set(0, 1.2, 0);
  const fill = new T.DirectionalLight(0x8f9bff, 0.55); fill.position.set(-3.2, 1.8, 2.4); scene.add(fill);
  const rim = new T.DirectionalLight(0xff4fb0, 1.3); rim.position.set(-1.4, 3.2, -4); scene.add(rim);
  const rim2 = new T.DirectionalLight(0x5ff2ff, 0.7); rim2.position.set(2.6, 2.0, -3.2); scene.add(rim2);
  const ambient = new T.AmbientLight(0x3a2f66, 0.95); scene.add(ambient);
  const hemi = new T.HemisphereLight(0xff9ad9, 0x140a2e, 0.3); scene.add(hemi);
  window.LIGHTS = { key, fill, rim, rim2, ambient, hemi };
  // Top spot for the glossy props (physical units, decay 2 — keeps the toon skin below the bloom threshold).
  const top = new T.SpotLight(0xffffff, 12, 14, 0.6, 0.5, 2); top.position.set(0, 6.5, 1.2); top.target.position.set(0, 0.5, 0); scene.add(top); scene.add(top.target);
  window.LIGHTS.top = top;

  // ---- Audio sync helper ----
  const S = window.SYNC || {};
  const b64 = (s, n) => { const bin = atob(s); const a = new Float32Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i) / 255; return a; };
  const FPS = S.fps || 60, DUR = S.duration || 30, NB = S.nbands || 16;
  const BANDS = S.bands ? b64(S.bands) : null, KICK = S.kick ? b64(S.kick) : null, SNARE = S.snare ? b64(S.snare) : null, HAT = S.hat ? b64(S.hat) : null;
  const onsets = S.onsets || [];
  const LEVELS = S.levels || [];
  const wrap = (t) => ((t % DUR) + DUR) % DUR;
  const samp = (a, t, stride, off) => {
    if (!a) return 0;
    const x = wrap(t) * FPS; let i = Math.floor(x); const f = x - i;
    const n = a.length / stride; i = Math.min(n - 1, i); const j = Math.min(n - 1, i + 1);
    return a[i * stride + off] * (1 - f) + a[j * stride + off] * f;
  };
  // kick transient times (peaks of the kick envelope)
  const kickTimes = [];
  if (KICK) for (let i = 1; i < KICK.length - 1; i++) if (KICK[i] > 0.62 && KICK[i] >= KICK[i - 1] && KICK[i] > KICK[i + 1]) { if (!kickTimes.length || i / FPS - kickTimes[kickTimes.length - 1] > 0.2) kickTimes.push(i / FPS); }
  // structural sections of the 30s loop (from the loudness envelope)
  const SECTIONS = [
    { t: 0.0, name: 'intro' },
    { t: 0.5, name: 'groove' },
    { t: 8.0, name: 'hats' },
    { t: 15.4, name: 'build' },
    { t: 19.8, name: 'breakdown' },
    { t: 24.1, name: 'drop' },
    { t: 29.3, name: 'outro' },
  ];
  const BEAT = {
    DUR, FPS, NB, BANDS, KICK, SNARE, HAT, onsets, kickTimes, SECTIONS,
    bpm: S.bpm, beat: S.beat, phase: S.phase,
    bands: new Float32Array(NB), level: 0, kick: 0, snare: 0, hat: 0, pulse: 0, hit: 0, section: 0, sectionT: 0, t: 0,
    set(t) {
      t = wrap(t); this.t = t;
      for (let b = 0; b < NB; b++) this.bands[b] = BANDS ? samp(BANDS, t, NB, b) : 0;
      this.level = LEVELS.length ? samp(LEVELS, t * 10 / FPS, 1, 0) : 0; // levels are stored at 10 Hz
      this.kick = samp(KICK, t, 1, 0); this.snare = samp(SNARE, t, 1, 0); this.hat = samp(HAT, t, 1, 0);
      this.pulse = this.pulseAt(t); this.hit = this.hitAt(t);
      let s = 0; for (let i = 0; i < SECTIONS.length; i++) if (t >= SECTIONS[i].t) s = i;
      this.section = s; this.sectionT = t - SECTIONS[s].t;
      return this;
    },
    // Decaying pulse from the last onset (fast attack, ~0.4s decay)
    pulseAt(t) { t = wrap(t); let p = 0; for (let i = onsets.length - 1; i >= 0; i--) { const d = t - onsets[i]; if (d < 0) continue; if (d < 0.5) p = Math.exp(-d * 9); break; } return p; },
    // Kick hit: 1 right at the kick, decays with tau
    hitAt(t, tau) { tau = tau || 0.16; t = wrap(t); let h = 0; for (let i = kickTimes.length - 1; i >= 0; i--) { const d = t - kickTimes[i]; if (d < 0) continue; h = Math.exp(-d / tau); break; } return h; },
    lastKick(t) { t = wrap(t); for (let i = kickTimes.length - 1; i >= 0; i--) if (kickTimes[i] <= t) return kickTimes[i]; return -1; },
    snap(t, win) { // snap a time to the nearest detected onset within +-win
      win = win || 0.1; let best = t, bd = win;
      for (let i = 0; i < onsets.length; i++) { const d = Math.abs(onsets[i] - t); if (d < bd) { bd = d; best = onsets[i]; } }
      return best;
    },
    beatTime(i) { return this.phase + i * this.beat; }, // beat index -> seconds
  };
  window.BEAT = BEAT;
  window.resize = function () {};
})();
