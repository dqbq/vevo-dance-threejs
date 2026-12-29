draw(0);
const t0 = performance.now();
function loop() {
  const st = window.songTime ? window.songTime() : null;
  draw(st !== null ? st : ((performance.now() - t0) / 1000) % 30);
  requestAnimationFrame(loop);
}
loop();
