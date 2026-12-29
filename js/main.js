// Main loop. Everything is a pure function of the song time t (0..30 loop) plus the physics state,
// which is stepped deterministically from the loop start, so draw(t) can be called directly for frame capture.
(function () {
  const W = window.STAGE_W, H = window.STAGE_H, opt = window.OPT;
  const pose = window.CHOREO.pose;
  PHYS.init(window.STAGE_Y);
  POST.init(W * opt.pr, H * opt.pr, opt.ss);
  STAGE.sizeMirror(W * opt.pr * opt.ss, H * opt.pr * opt.ss);
  let lastT = -1, frames = 0, timeSum = 0;
  if (opt.hide) { const hs = opt.hide.split(','); scene.traverse((o) => { if (hs.includes(o.name)) o.visible = false; }); }
  window.renderFrame = function (t) {
    t = ((t % BEAT.DUR) + BEAT.DUR) % BEAT.DUR;
    const dt = lastT < 0 ? 1 / 60 : Math.min(0.1, Math.abs(t - lastT));
    BEAT.set(t);
    PHYS.advance(t, pose);            // hair / skirt / particles, fixed sub-steps
    pose(t); DANCER.update(); PHYS.sync();
    STAGE.update(t, dt, DANCER);
    CAMERA.update(t);
    FX.update(t); BACKDROP.update(t, dt);
    if (window.OPT.nopost) { STAGE.renderMirror(camera); renderer.setRenderTarget(null); renderer.render(scene, camera); } else POST.render(scene, camera, t);
    lastT = t;
  };
  window.draw = window.renderFrame;
  window.SEEK = function (t) { PHYS.reset(); lastT = -1; window.renderFrame(t); return t; };  // deterministic: re-simulate from the loop start, then draw frame t
  window.renderStats = function () { return { fps: frames ? Math.round(frames / timeSum) : 0, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
  window.__stats = function () { const r = Object.assign(window.renderStats(), { physT: PHYS.t, section: BEAT.section, bands: Array.from(BEAT.bands).map((x) => +x.toFixed(2)), level: +BEAT.level.toFixed(2), hit: +BEAT.hit.toFixed(2) });
    try { const px = new Uint8Array(4); const gl = renderer.getContext(); gl.readPixels(360, 640, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); r.screen = Array.from(px); } catch (e) { r.screen = String(e); }
    try { const rt = POST.uFinal.tColor.value; const p2 = new Uint16Array(4); renderer.readRenderTargetPixels(rt, 360, 640, 1, 1, p2); r.rtHalf = Array.from(p2); } catch (e) { r.rt = String(e).slice(0, 80); }
    return r; };
  // Live loop: song clock when playing, otherwise a silent clock.
  const t0 = performance.now();
  let lastNow = performance.now();
  function loop() {
    const now = performance.now(); frames++; timeSum += (now - lastNow) / 1000; lastNow = now;
    if (timeSum > 2) { frames = 0; timeSum = 0; }
    const st = window.songTime ? window.songTime() : null;
    window.renderFrame(st !== null ? st : ((now - t0) / 1000) % BEAT.DUR);
    requestAnimationFrame(loop);
  }
  if (!opt.still) loop();
})();
