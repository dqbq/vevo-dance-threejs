// stage
const floor=new THREE.Mesh(new THREE.CircleGeometry(5.4,48),new THREE.MeshStandardMaterial({color:0x1b0f38,roughness:0.35,metalness:0.5}));
floor.rotation.x=-Math.PI/2;floor.position.y=-3.55;scene.add(floor);
const ring=new THREE.Mesh(new THREE.TorusGeometry(5.4,0.06,10,90),new THREE.MeshBasicMaterial({color:0xff2e88}));
ring.rotation.x=Math.PI/2;ring.position.y=-3.53;scene.add(ring);
const grid=new THREE.GridHelper(44,44,0x5522aa,0x1c0f40);grid.position.y=-3.58;scene.add(grid);
