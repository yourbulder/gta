import * as THREE from 'three';

const MAT = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const buildingMats = [
  MAT('#87949a', 0.82), MAT('#a7aaa5', 0.82), MAT('#66777c', 0.78),
  MAT('#b4a99a', 0.88), MAT('#65747b', 0.76), MAT('#938e86', 0.85)
];
const glassMats = [MAT('#263d48', .28, .45), MAT('#314b55', .3, .4), MAT('#50636a', .33, .3)];
const concrete = MAT('#8b918d');
const roadMat = MAT('#293137', .96);
const lineMat = MAT('#c9c7ae', .8);
const greenMat = MAT('#455b43');
const trunkMat = MAT('#5b4939');

function box(scene, w, h, d, material, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? true;
  scene.add(mesh);
  return mesh;
}

function makeWindowGeometry(w, d, h, colsX, colsZ, floors, winW, winH) {
  const positions = [];
  const addQuad = (a, b, c, e) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...e);
  };
  for (let floor = 0; floor < floors; floor++) {
    const y = 2.2 + floor * 5.1;
    if (y > h - 1.3) break;
    for (let col = 0; col < colsX; col++) {
      const px = -w / 2 + (col + .5) * w / colsX;
      const zf = d / 2 + .08, zb = -d / 2 - .08;
      addQuad([px-winW/2,y-winH/2,zf],[px+winW/2,y-winH/2,zf],[px+winW/2,y+winH/2,zf],[px-winW/2,y+winH/2,zf]);
      addQuad([px+winW/2,y-winH/2,zb],[px-winW/2,y-winH/2,zb],[px-winW/2,y+winH/2,zb],[px+winW/2,y+winH/2,zb]);
    }
    for (let col = 0; col < colsZ; col++) {
      const pz = -d / 2 + (col + .5) * d / colsZ;
      const xr = w / 2 + .08, xl = -w / 2 - .08, sideW = Math.min(2.2, d / (colsZ * 2));
      addQuad([xr,y-winH/2,pz+sideW/2],[xr,y-winH/2,pz-sideW/2],[xr,y+winH/2,pz-sideW/2],[xr,y+winH/2,pz+sideW/2]);
      addQuad([xl,y-winH/2,pz-sideW/2],[xl,y-winH/2,pz+sideW/2],[xl,y+winH/2,pz+sideW/2],[xl,y+winH/2,pz-sideW/2]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function addBuilding(scene, x, z, w, d, h, index) {
  const material = buildingMats[index % buildingMats.length];
  const base = box(scene, w, h, d, material, x, h / 2, z, { receiveShadow: true });
  base.userData.building = true;
  const windowMat = glassMats[index % glassMats.length];
  windowMat.side = THREE.DoubleSide;
  const colsX = Math.max(2, Math.floor(w / 7));
  const colsZ = Math.max(2, Math.floor(d / 7));
  const floors = Math.max(2, Math.floor(h / 5.2));
  const winW = Math.min(2.1, w / (colsX * 2));
  const geometry = makeWindowGeometry(w, d, h, colsX, colsZ, floors, winW, 2.0);
  const windows = new THREE.Mesh(geometry, windowMat);
  windows.position.set(x, 0, z); scene.add(windows);
  box(scene, w + .8, .7, d + .8, MAT('#6f7879'), x, h + .25, z);
  if (index % 3 === 0) {
    box(scene, w * .28, 2.2, d * .28, MAT('#4d5a5d'), x + w * .19, h + 1.1, z - d * .12);
  }
}

function addInstancedBoxes(scene, items, material) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((item, index) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(item.rx || 0, item.ry || 0, item.rz || 0);
    dummy.scale.set(item.w, item.h, item.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}

function addTree(scene, x, z, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.28 * scale, .42 * scale, 3.4 * scale, 7), trunkMat);
  trunk.position.set(x, 1.7 * scale, z); scene.add(trunk);
  const crownMat = new THREE.MeshStandardMaterial({ color: ['#3e6248', '#4c704e', '#587650'][Math.floor((x + z + 1000) % 3)], roughness: 1 });
  const crown = new THREE.Mesh(new THREE.SphereGeometry(2.0 * scale, 8, 7), crownMat);
  crown.position.set(x, 4.0 * scale, z); crown.scale.set(1, 1.15, 1); crown.castShadow = true; scene.add(crown);
}

function addPalm(scene, x, z, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22 * scale, .38 * scale, 7 * scale, 7), trunkMat);
  trunk.position.set(x, 3.5 * scale, z); trunk.rotation.z = .04; scene.add(trunk);
  const leafMat = MAT('#54714d', 1);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(.55 * scale, 5.2 * scale, 5), leafMat);
    leaf.position.set(x + Math.sin(angle) * 1.55 * scale, 6.1 * scale, z + Math.cos(angle) * 1.55 * scale);
    leaf.rotation.z = Math.cos(angle) * 1.05;
    leaf.rotation.x = Math.sin(angle) * 1.05;
    scene.add(leaf);
  }
}

function addStreetlight(scene, x, z, rot = 0) {
  const poleMat = MAT('#515d60', .55, .6);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.11, .15, 7, 8), poleMat);
  pole.position.set(x, 3.5, z); scene.add(pole);
  const arm = box(scene, 2.2, .12, .12, poleMat, x + Math.cos(rot) * .95, 6.8, z + Math.sin(rot) * .95);
  arm.rotation.y = rot;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.55, .16, .36), MAT('#d5d0a7', .5, .15));
  lamp.position.set(x + Math.cos(rot) * 1.8, 6.72, z + Math.sin(rot) * 1.8); scene.add(lamp);
}

export function createCity(scene) {
  // Ground plane and distant water edge.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), MAT('#667766', 1));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.14; ground.receiveShadow = true; scene.add(ground);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(210, 760), new THREE.MeshStandardMaterial({ color: '#315c67', roughness: .34, metalness: .12 }));
  water.rotation.x = -Math.PI / 2; water.position.set(365, -.04, 0); scene.add(water);
  const seaWall = box(scene, 4, 2.3, 760, MAT('#9a9c91'), 260, .8, 0);

  // City roads: five north-south and five east-west streets.
  const roadPositions = [-250, -125, 0, 125, 250];
  roadPositions.forEach((p) => {
    box(scene, 23, .12, 690, roadMat, p, -.02, 0);
    box(scene, 690, .12, 23, roadMat, 0, -.02, p);
    // Sidewalks on both edges.
    [-1, 1].forEach((side) => {
      box(scene, 4.4, .25, 690, concrete, p + side * 13.7, .08, 0);
      box(scene, 690, .25, 4.4, concrete, 0, .08, p + side * 13.7);
    });
  });

  // Instanced lane dashes and crosswalks keep draw calls manageable.
  const dashItems = [];
  roadPositions.forEach((p) => {
    for (let k = -320; k <= 320; k += 18) {
      dashItems.push({ x: p, y: .055, z: k, w: .22, h: .025, d: 7 });
      dashItems.push({ x: k, y: .055, z: p, w: 7, h: .025, d: .22 });
    }
  });
  addInstancedBoxes(scene, dashItems, lineMat);

  const crosswalkItems = [];
  roadPositions.forEach((x) => roadPositions.forEach((z) => {
    if (Math.abs(x) === 250 || Math.abs(z) === 250) return;
    for (let i = -4; i <= 4; i++) {
      crosswalkItems.push({ x: x + i * 2.2, y: .07, z: z - 15, w: 1.3, h: .035, d: 5.5 });
      crosswalkItems.push({ x: x + 15, y: .07, z: z + i * 2.2, w: 5.5, h: .035, d: 1.3 });
    }
  }));
  addInstancedBoxes(scene, crosswalkItems, lineMat);

  // Buildings within the blocks. Keep footprints clear of roads and intersections.
  let index = 0;
  const centers = [-187.5, -62.5, 62.5, 187.5];
  centers.forEach((cx, ix) => centers.forEach((cz, iz) => {
    const n = (ix * 3 + iz * 5) % 4;
    const placements = [
      [-25, -24, 42, 38], [26, -23, 37, 42], [-25, 27, 35, 34], [25, 27, 40, 32]
    ];
    const count = n === 0 ? 3 : 4;
    for (let i = 0; i < count; i++) {
      const [ox, oz, w, d] = placements[i];
      const height = 20 + ((ix * 19 + iz * 13 + i * 17) % 9) * 5.7;
      addBuilding(scene, cx + ox, cz + oz, w, d, height, index++);
    }
    // Trees and benches on inner courtyards.
    if ((ix + iz) % 2 === 0) {
      addTree(scene, cx, cz + 46, .85);
      addTree(scene, cx - 43, cz + 4, .75);
    }
  }));

  // Beachfront promenade and palms at the east edge.
  box(scene, 54, .22, 690, MAT('#b6a88e'), 294, .10, 0);
  for (let z = -300; z <= 300; z += 38) {
    addPalm(scene, 281, z, .8 + ((z + 320) % 3) * .05);
    box(scene, .45, .06, 2.8, MAT('#59605b'), 302, .4, z + 8);
  }

  // Small plaza at the city center.
  box(scene, 48, .14, 48, MAT('#9c9d92'), 0, .08, 0);
  const fountain = new THREE.Mesh(new THREE.CylinderGeometry(7, 8, .65, 24), MAT('#788984', .5, .1));
  fountain.position.set(0, .48, 0); scene.add(fountain);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, .22, 24), MAT('#477e87', .2, .15));
  pool.position.set(0, .9, 0); scene.add(pool);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(.22, .32, 2.5, 10), MAT('#a7b4ae', .3, .4));
  spout.position.set(0, 2.2, 0); scene.add(spout);

  // Street furniture along selected corners.
  for (let x = -250; x <= 250; x += 125) {
    for (let z = -250; z <= 250; z += 125) {
      addStreetlight(scene, x + 18, z + 18, Math.PI / 4);
    }
  }

  // Simple distant skyline silhouettes beyond the playable district.
  for (let i = 0; i < 18; i++) {
    const x = -330 + i * 38;
    const h = 45 + (i % 5) * 14;
    const far = box(scene, 26, h, 28, buildingMats[i % buildingMats.length], x, h / 2 - .1, -355, { receiveShadow: false });
    far.material = far.material.clone(); far.material.color.multiplyScalar(.78);
  }

  return { roadPositions };
}
