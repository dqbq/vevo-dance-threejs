draw(0);
const t0=performance.now();
function loop(){draw(((performance.now()-t0)/1000)%30);requestAnimationFrame(loop);}
loop();
