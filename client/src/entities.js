import * as THREE from 'three';

const standard = (color, roughness = .82, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function createAvatar(name, color = '#b5d96a') {
  const root = new THREE.Group();
  const cloth = standard(color, .88);
  const darkCloth = standard('#27343a', .9);
  const skin = standard('#b98667', .9);
  const shoe = standard('#172027', .75);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.46, .85, 4, 8), cloth);
  body.position.y = 1.38; body.castShadow = true; root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.33, 12, 10), skin);
  head.position.y = 2.28; head.castShadow = true; root.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * .55), standard('#20292b'));
  hair.position.y = 2.39; root.add(hair);
  const armGeo = new THREE.CapsuleGeometry(.14, .63, 3, 6);
  const leftArm = new THREE.Group(); leftArm.position.set(-.53, 1.65, 0); root.add(leftArm);
  const leftArmMesh = new THREE.Mesh(armGeo, cloth); leftArmMesh.position.y = -.33; leftArmMesh.rotation.z = -.12; leftArm.add(leftArmMesh);
  const rightArm = new THREE.Group(); rightArm.position.set(.53, 1.65, 0); root.add(rightArm);
  const rightArmMesh = new THREE.Mesh(armGeo, cloth); rightArmMesh.position.y = -.33; rightArmMesh.rotation.z = .12; rightArm.add(rightArmMesh);
  const legGeo = new THREE.CapsuleGeometry(.18, .62, 3, 6);
  const leftLeg = new THREE.Group(); leftLeg.position.set(-.22, .72, 0); root.add(leftLeg);
  const leftLegMesh = new THREE.Mesh(legGeo, darkCloth); leftLegMesh.position.y = -.35; leftLeg.add(leftLegMesh);
  const rightLeg = new THREE.Group(); rightLeg.position.set(.22, .72, 0); root.add(rightLeg);
  const rightLegMesh = new THREE.Mesh(legGeo, darkCloth); rightLegMesh.position.y = -.35; rightLeg.add(rightLegMesh);
  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(.32, .16, .48), shoe); leftShoe.position.set(0, -.71, -.08); leftLeg.add(leftShoe);
  const rightShoe = leftShoe.clone(); rightLeg.add(rightShoe);
  root.userData = { name, leftArm, rightArm, leftLeg, rightLeg, body, walkTime: 0, nameSprite: makeNameSprite(name) };
  root.userData.nameSprite.position.set(0, 3.05, 0);
  root.add(root.userData.nameSprite);
  return root;
}

function makeNameSprite(name) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(5,12,16,.72)'; ctx.fillRect(0, 12, 512, 100);
  ctx.strokeStyle = 'rgba(216,243,106,.75)'; ctx.lineWidth = 3; ctx.strokeRect(1, 13, 510, 98);
  ctx.fillStyle = '#edf3ec'; ctx.font = '700 42px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(name).slice(0, 16).toUpperCase(), 256, 63);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(4.2, 1.05, 1); return sprite;
}

export function animateAvatar(avatar, moving, delta, speed = 1) {
  const data = avatar.userData;
  data.walkTime += delta * (moving ? 9 * speed : 2);
  const swing = moving ? Math.sin(data.walkTime) * .5 : Math.sin(data.walkTime) * .025;
  data.leftLeg.rotation.x = swing;
  data.rightLeg.rotation.x = -swing;
  data.leftArm.rotation.x = -swing * .7;
  data.rightArm.rotation.x = swing * .7;
  data.body.position.y = 1.38 + (moving ? Math.abs(Math.sin(data.walkTime * 2)) * .045 : 0);
}

const vehicleSpecs = {
  sedan: { name: 'CITY SEDAN', color: '#687b83', width: 2.05, length: 4.6, height: 1.1, cabin: 1.35 },
  sports: { name: 'SPORTS COUPE', color: '#b84d3c', width: 2.05, length: 4.35, height: .75, cabin: 1.0 },
  suv: { name: 'URBAN SUV', color: '#3e4c4e', width: 2.25, length: 4.8, height: 1.35, cabin: 1.5 },
  pickup: { name: 'PICKUP', color: '#a68c61', width: 2.15, length: 5.0, height: 1.1, cabin: 1.25 },
  motorcycle: { name: 'MOTORCYCLE', color: '#bdc5c3', width: 1.05, length: 2.3, height: .8, cabin: .8 }
};

export function createVehicle(kind, id) {
  const spec = vehicleSpecs[kind] || vehicleSpecs.sedan;
  const group = new THREE.Group();
  group.userData = { id, kind, name: spec.name, wheels: [], damaged: false };
  const paint = new THREE.MeshStandardMaterial({ color: spec.color, roughness: .36, metalness: .52 });
  const glass = standard('#1c3038', .19, .4);
  const rubber = standard('#111719', .96);
  const rim = new THREE.MeshStandardMaterial({ color: '#9aa2a0', metalness: .8, roughness: .28 });
  if (kind === 'motorcycle') {
    const wheelGeo = new THREE.CylinderGeometry(.38, .38, .16, 16); wheelGeo.rotateZ(Math.PI / 2);
    [-.78, .78].forEach(z => { const wheel = new THREE.Mesh(wheelGeo, rubber); wheel.position.set(0, .42, z); group.add(wheel); group.userData.wheels.push(wheel); });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.42, .38, 1.45), paint); frame.position.set(0, .9, 0); group.add(frame);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(.43, 12, 8), paint); tank.scale.set(.8, .75, 1.2); tank.position.set(0, 1.14, -.1); group.add(tank);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(.55, .16, .74), rubber); seat.position.set(0, 1.3, .45); group.add(seat);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(1.1, .08, .12), rim); handle.position.set(0, 1.55, -.75); group.add(handle);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.18, 10, 8), standard('#d8e4d2', .25, .3)); head.position.set(0, 1.16, -1.03); group.add(head);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(spec.width, spec.height, spec.length), paint);
    body.position.y = .9; body.castShadow = true; group.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.width * .79, spec.cabin, spec.length * .48), paint);
    cabin.position.set(0, .9 + spec.height * .5 + spec.cabin * .4, -.22); cabin.castShadow = true; group.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(spec.width * .73, spec.cabin * .62, .07), glass);
    windshield.position.set(0, 1.68, -1.23); windshield.rotation.x = -.18; group.add(windshield);
    const rearWindow = windshield.clone(); rearWindow.position.z = .77; rearWindow.rotation.x = .18; group.add(rearWindow);
    for (const side of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(.07, spec.cabin * .62, spec.length * .42), glass);
      sideWindow.position.set(side * spec.width * .405, 1.68, -.22); group.add(sideWindow);
      const headlight = new THREE.Mesh(new THREE.BoxGeometry(.48, .2, .08), standard('#f2e6be', .25, .1));
      headlight.position.set(side * spec.width * .34, .9, -spec.length / 2 - .05); group.add(headlight);
      const taillight = new THREE.Mesh(new THREE.BoxGeometry(.36, .2, .08), standard('#9e3028', .35));
      taillight.position.set(side * spec.width * .34, .9, spec.length / 2 + .05); group.add(taillight);
    }
    const wheelGeo = new THREE.CylinderGeometry(.43, .43, .22, 16); wheelGeo.rotateZ(Math.PI / 2);
    for (const x of [-spec.width * .52, spec.width * .52]) for (const z of [-spec.length * .32, spec.length * .32]) {
      const wheel = new THREE.Mesh(wheelGeo, rubber); wheel.position.set(x, .45, z); group.add(wheel); group.userData.wheels.push(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, .235, 12), rim); hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); group.add(hub);
    }
    if (kind === 'pickup') {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(spec.width * .86, .12, 1.35), standard('#303b3e', .9)); bed.position.set(0, 1.5, 1.48); group.add(bed);
    }
  }
  return group;
}

export function createMissionMarker(scene, color = '#d8f36a') {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, .16, 8, 36), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = .25; group.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 10, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .12 })); beam.position.y = 5; group.add(beam);
  const top = new THREE.Mesh(new THREE.OctahedronGeometry(.75), new THREE.MeshBasicMaterial({ color })); top.position.y = 10.5; group.add(top);
  group.userData.ring = ring; return group;
}
