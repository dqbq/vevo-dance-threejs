// dancer
function mat(c,e){return new THREE.MeshStandardMaterial({color:c,emissive:e||0x000000,roughness:0.45,metalness:0.15});}
function limb(len,r,c){const g=new THREE.Group();const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,len,6,14),mat(c));m.position.y=-len/2;g.add(m);const end=new THREE.Group();end.position.y=-len;g.add(end);g.userData.end=end;return g;}
const dancer=new THREE.Group();scene.add(dancer);
const hips=new THREE.Group();hips.position.y=-0.55;dancer.add(hips);
const pelvis=new THREE.Mesh(new THREE.SphereGeometry(0.52,24,18),mat(0x22224d));pelvis.scale.set(1.15,0.75,0.8);hips.add(pelvis);
const torsoG=new THREE.Group();torsoG.position.y=0.18;hips.add(torsoG);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.5,0.85,8,20),mat(0xff2e88,0x440022));torso.position.y=0.72;torso.scale.set(1.05,1,0.78);torsoG.add(torso);
const belt=new THREE.Mesh(new THREE.TorusGeometry(0.52,0.09,10,32),new THREE.MeshBasicMaterial({color:0xffd166}));belt.rotation.x=Math.PI/2;belt.position.y=0.12;torsoG.add(belt);
const headG=new THREE.Group();headG.position.y=1.62;torsoG.add(headG);
const head=new THREE.Mesh(new THREE.SphereGeometry(0.46,28,22),mat(0xf2c29b));head.position.y=0.42;headG.add(head);
const hair=new THREE.Mesh(new THREE.SphereGeometry(0.5,28,22),mat(0x1a1026));hair.position.set(0,0.56,-0.1);hair.scale.set(1,0.92,1);headG.add(hair);
const bun=new THREE.Mesh(new THREE.SphereGeometry(0.24,18,14),mat(0x1a1026));bun.position.set(0,1.02,-0.22);headG.add(bun);
const pony=limb(0.95,0.13,0x1a1026);pony.position.set(0,0.95,-0.3);headG.add(pony);
[-0.16,0.16].forEach(x=>{const e=new THREE.Mesh(new THREE.SphereGeometry(0.055,12,10),new THREE.MeshBasicMaterial({color:0x14081f}));e.position.set(x,0.46,0.43);headG.add(e);});
const smile=new THREE.Mesh(new THREE.TorusGeometry(0.14,0.028,8,24,Math.PI),new THREE.MeshBasicMaterial({color:0x8a2b4a}));smile.position.set(0,0.3,0.43);smile.rotation.z=Math.PI;headG.add(smile);
[-0.3,0.3].forEach(x=>{const bl=new THREE.Mesh(new THREE.SphereGeometry(0.09,12,10),new THREE.MeshBasicMaterial({color:0xff8fb3,transparent:true,opacity:0.75}));bl.position.set(x,0.32,0.4);bl.scale.z=0.4;headG.add(bl);});
function arm(side){const sh=new THREE.Group();sh.position.set(side*0.58,1.28,0);torsoG.add(sh);
 const up=limb(0.72,0.16,0xf2c29b);sh.add(up);
 const sleeve=new THREE.Mesh(new THREE.SphereGeometry(0.24,16,12),mat(0xff2e88));sleeve.position.y=-0.12;up.add(sleeve);
 const fo=limb(0.66,0.13,0xf2c29b);up.userData.end.add(fo);
 const hand=new THREE.Mesh(new THREE.SphereGeometry(0.16,14,12),mat(0xf2c29b));hand.position.y=-0.72;fo.add(hand);
 return {sh,up,fo};}
const armL=arm(-1),armR=arm(1);
function leg(side){const hip=new THREE.Group();hip.position.set(side*0.3,-0.18,0);hips.add(hip);
 const th=limb(0.95,0.21,0x2b2b66);hip.add(th);
 const sh=limb(0.92,0.16,0xf2c29b);th.userData.end.add(sh);
 const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.16,0.62),mat(0xffffff,0x331133));shoe.position.set(0,-0.98,0.14);sh.add(shoe);
 const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.07,0.64),new THREE.MeshBasicMaterial({color:0xff2e88}));stripe.position.set(0,-1.03,0.14);sh.add(stripe);
 return {hip,th,sh};}
const legL=leg(-1),legR=leg(1);
// skirt cone
const skirt=new THREE.Mesh(new THREE.ConeGeometry(0.95,0.75,36,1,true),new THREE.MeshStandardMaterial({color:0xb388ff,emissive:0x2a1155,side:THREE.DoubleSide,roughness:0.5}));
skirt.position.y=-0.28;hips.add(skirt);
