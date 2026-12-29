// backdrop bars
const bars=[];
for(let i=0;i<36;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(0.22,1,0.22),new THREE.MeshBasicMaterial({color:new THREE.Color().setHSL(0.88-i/36*0.6,1,0.6)}));b.position.set(-7+i*0.4,-3.5,-4.5);scene.add(b);bars.push(b);}
// particles
const pn=500,pp=new Float32Array(pn*3);
for(let i=0;i<pn;i++){pp[i*3]=(Math.random()-0.5)*20;pp[i*3+1]=(Math.random()-0.5)*26;pp[i*3+2]=-3-Math.random()*8;}
const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
scene.add(new THREE.Points(pg,new THREE.PointsMaterial({color:0xffc4e1,size:0.06,transparent:true,opacity:0.8})));
