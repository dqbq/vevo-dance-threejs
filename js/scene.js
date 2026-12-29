// Renderer, scene, camera and lights.
const W=720,H=1280;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(W,H);document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x0a0618,0.04);
const camera=new THREE.PerspectiveCamera(55,W/H,0.1,100);camera.position.set(0,1.2,11.5);
scene.add(new THREE.AmbientLight(0x9988ff,1.2));
const l1=new THREE.PointLight(0xff2e88,70,45);l1.position.set(5,6,7);scene.add(l1);
const l2=new THREE.PointLight(0x00e5ff,55,45);l2.position.set(-6,2,7);scene.add(l2);
const l3=new THREE.PointLight(0xffd166,35,35);l3.position.set(0,-3,6);scene.add(l3);
