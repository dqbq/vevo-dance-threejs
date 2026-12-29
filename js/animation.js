// Choreography: beat-synced draw(t), t in seconds (0-30 loop).
function level(t){return SYNC.levels[Math.min(SYNC.levels.length-1,Math.floor(t*10))];}
function pulse(t){let p=0;for(const o of SYNC.onsets){const d=t-o;if(d>=0&&d<0.45)p=Math.max(p,Math.exp(-d*9));}return p;}
function beatIdx(t){let n=0;for(const o of SYNC.onsets)if(o<=t)n++;return n;}
window.draw=function(t){
 const lv=level(t),pu=pulse(t),bi=beatIdx(t);
 const bounce=Math.abs(Math.sin(t*6.4))*0.16+pu*0.3;
 const phase=Math.floor(t/3.75)%4; // choreo sections
 dancer.position.y=-0.55+bounce;
 dancer.position.x=Math.sin(t*1.7)*0.55;
 dancer.rotation.y=(phase===2?Math.sin(t*2.6)*1.15:Math.sin(t*1.35)*0.5);
 hips.rotation.z=Math.sin(t*6.4)*0.13;hips.rotation.y=Math.sin(t*3.2)*0.28;
 torsoG.rotation.z=Math.sin(t*6.4+0.7)*0.11;torsoG.rotation.x=0.06+pu*0.1;
 headG.rotation.z=Math.sin(t*3.2)*0.2;headG.rotation.y=Math.sin(t*1.9)*0.4;headG.position.y=1.62+Math.abs(Math.sin(t*6.4))*0.07;
 pony.rotation.x=0.5+Math.sin(t*6.4)*0.45;pony.rotation.z=Math.sin(t*3.2)*0.5;
 const wave=Math.sin(t*7.5),wave2=Math.sin(t*7.5+Math.PI);
 if(phase===0){ // both arms up wave
  armL.sh.rotation.z=2.55+wave*0.4;armR.sh.rotation.z=-2.55+wave2*0.4;
  armL.fo.rotation.z=wave*0.55;armR.fo.rotation.z=wave2*0.55;
 }else if(phase===1){ // point + hip
  armL.sh.rotation.z=0.45;armL.fo.rotation.z=-0.4;
  armR.sh.rotation.z=-2.9+pu*0.35;armR.fo.rotation.z=Math.sin(t*10)*0.5;
 }else if(phase===2){ // spin arms out
  armL.sh.rotation.z=1.5+pu*0.3;armR.sh.rotation.z=-1.5-pu*0.3;
  armL.fo.rotation.z=0.25;armR.fo.rotation.z=-0.25;
 }else{ // clap-ish cross
  armL.sh.rotation.z=1.05+wave*0.55;armR.sh.rotation.z=-1.05-wave*0.55;
  armL.fo.rotation.z=-0.85+wave*0.4;armR.fo.rotation.z=0.85-wave*0.4;
 }
 armL.sh.rotation.x=Math.sin(t*3.2)*0.4;armR.sh.rotation.x=-Math.sin(t*3.2)*0.4;
 const step=Math.sin(t*6.4);
 legL.hip.rotation.x=step*0.55;legR.hip.rotation.x=-step*0.55;
 legL.sh.rotation.x=Math.max(0,-step)*0.9+pu*0.25;legR.sh.rotation.x=Math.max(0,step)*0.9+pu*0.25;
 legL.hip.rotation.z=0.14+Math.max(0,step)*0.18;legR.hip.rotation.z=-0.14-Math.max(0,-step)*0.18;
 skirt.rotation.y=t*2.4;const ss=1+pu*0.22;skirt.scale.set(ss,1,ss);
 bars.forEach((b,i)=>{const h=0.4+Math.abs(Math.sin(i*0.8+t*4))*1.6+lv*3.4+pu*(i%3===0?2.2:0.7);b.scale.y=h;b.position.y=-3.5+h/2;});
 const rs=1+pu*0.09;ring.scale.set(rs,rs,1);
 grid.position.z=(t*2.6)%1;
 camera.position.x=Math.sin(t*0.55)*1.5;camera.position.y=1.2+Math.sin(t*0.85)*0.55-pu*0.1;
 camera.lookAt(0,0.15,0);
 l1.intensity=55+pu*95;l2.intensity=42+lv*60;
 renderer.render(scene,camera);
};
