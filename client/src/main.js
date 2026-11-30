import * as THREE from 'three';
import { Client } from 'colyseus.js';
import { createCity } from './city.js';
import { animateAvatar, createAvatar, createMissionMarker, createVehicle } from './entities.js';
import './style.css';

const SERVER_URL = (window.TWIN_CITY_SERVER_URL || import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? 'http://localhost:2567' : '')).replace(/\/+$/, '');
const $ = (id) => document.getElementById(id);
const app = $('app');
const loadingScreen = $('loading-screen');
const menuScreen = $('menu-screen');
const hud = $('hud');
const fatal = $('fatal-error');
const toastStack = $('toast-stack');
const chatLog = $('chat-log');
const activeMission = $('active-mission');
const missionPanel = $('mission-panel');
const missionMarkers = new Map();
const playerObjects = new Map();
const vehicleObjects = new Map();
const keys = new Set();
const mobileKeys = new Set();

let renderer, scene, camera, clock;
let room = null;
let sessionId = null;
let playerName = 'Rookie';
let gameStarted = false;
let paused = false;
let chatOpen = false;
let inputTimer = 0;
let cameraYaw = 0;
let cameraPitch = 0.16;
let localStamina = 100;
let lastState = null;
let lastToast = 0;
let currentVehicleId = '';
let localPolice = null;
let traffic = [];
let pedestrians = [];
let missionPulse = 0;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function showFatal(title, message) {
  fatal.classList.remove('hidden');
  fatal.innerHTML = `<div class="eyebrow">TWIN CITY · SYSTEM ERROR</div><h2>${title}</h2><p>${message}</p><button id="fatal-back" class="primary-button" style="max-width:230px;margin-top:20px">BACK TO MENU <b>↗</b></button>`;
  $('fatal-back')?.addEventListener('click', () => location.reload());
}

function initGraphics() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#91a7aa');
  scene.fog = new THREE.FogExp2('#9aa9a4', 0.00185);
  camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, .1, 1200);
  camera.position.set(0, 7, 12);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.id = 'game-canvas';
  $('game-root').appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight('#dce7e2', '#59645a', 1.65); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.15);
  sun.position.set(-165, 230, 120); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -360; sun.shadow.camera.right = 360; sun.shadow.camera.top = 360; sun.shadow.camera.bottom = -360;
  sun.shadow.bias = -.0002; sun.shadow.normalBias = .035; scene.add(sun);
  const fill = new THREE.DirectionalLight('#b8d4e3', .45); fill.position.set(180, 80, -180); scene.add(fill);

  createCity(scene);
  createMissionMarkers();
  createTraffic();
  createPedestrians();
  clock = new THREE.Clock();
  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('click', () => {
    if (gameStarted && !paused && !chatOpen && document.pointerLockElement !== renderer.domElement && matchMedia('(pointer:fine)').matches) {
      renderer.domElement.requestPointerLock?.();
    }
  });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', () => {});
  requestAnimationFrame(animate);
}

function createMissionMarkers() {
  const points = [
    ['delivery', new THREE.Vector3(250, 0, -250), '#d8f36a'],
    ['race', new THREE.Vector3(-250, 0, 250), '#78d8ed'],
    ['escape', new THREE.Vector3(0, 0, -240), '#ff9b65']
  ];
  for (const [type, pos, color] of points) {
    const marker = createMissionMarker(scene, color);
    marker.position.copy(pos); marker.visible = false; scene.add(marker);
    missionMarkers.set(type, marker);
  }
}

function createTraffic() {
  const lanes = [
    { x: -250, z: -315, axis: 'z', dir: 1, speed: 8 },
    { x: -125, z: 315, axis: 'z', dir: -1, speed: 10 },
    { x: 125, z: -315, axis: 'z', dir: 1, speed: 11 },
    { x: 250, z: 315, axis: 'z', dir: -1, speed: 7 },
    { x: -315, z: -125, axis: 'x', dir: 1, speed: 9 },
    { x: 315, z: 125, axis: 'x', dir: -1, speed: 8 }
  ];
  lanes.forEach((lane, i) => {
    const car = createVehicle(i % 3 === 0 ? 'suv' : 'sedan', `traffic-${i}`);
    car.scale.setScalar(.88); car.position.set(lane.x, 0, lane.z);
    if (lane.axis === 'z') car.rotation.y = lane.dir > 0 ? Math.PI : 0;
    else car.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(car); traffic.push({ mesh: car, ...lane, offset: i * 67 });
  });
}

function createPedestrians() {
  const palette = ['#b7a28b', '#718b94', '#c4c5b1', '#856e68', '#78815d'];
  for (let i = 0; i < 12; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .52, 3, 6), new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: .9 }));
    body.position.y = .8; group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 7), new THREE.MeshStandardMaterial({ color: '#b98b6b', roughness: .95 }));
    head.position.y = 1.48; group.add(head);
    const route = i % 4;
    const path = route === 0 ? { x: -235, z: -300 + i * 11, axis: 'z' } : route === 1 ? { x: 135, z: -300 + i * 12, axis: 'z' } : route === 2 ? { x: -300 + i * 12, z: 140, axis: 'x' } : { x: -300 + i * 10, z: -135, axis: 'x' };
    group.position.set(path.x, 0, path.z); scene.add(group);
    pedestrians.push({ group, ...path, phase: i * 42, speed: 1.5 + (i % 3) * .25 });
  }
}

function onResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
}

function onMouseMove(event) {
  if (!gameStarted || paused || chatOpen) return;
  if (document.pointerLockElement === renderer.domElement) {
    cameraYaw -= event.movementX * .0023;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + event.movementY * .0015, -.05, .62);
  }
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type === 'warn' ? 'warn' : ''}`;
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function addChat(name, message) {
  const line = document.createElement('div'); line.className = 'chat-line';
  const label = document.createElement('b'); label.textContent = `${name}:`;
  const content = document.createElement('span'); content.textContent = message;
  line.append(label, content); chatLog.appendChild(line);
  while (chatLog.children.length > 5) chatLog.firstElementChild.remove();
  setTimeout(() => { if (!chatOpen) line.style.opacity = '.45'; }, 12000);
}

function setConnectionStatus(message, color = '') {
  const status = $('connect-status'); status.textContent = message;
  status.style.color = color || '';
}

async function joinCity() {
  if (!SERVER_URL) {
    setConnectionStatus('SERVER URL NOT CONFIGURED', '#ff9b65');
    toast('Set window.TWIN_CITY_SERVER_URL in client/public/config.js to your multiplayer server HTTPS URL, then push to GitHub.', 'warn');
    return;
  }
  const enteredName = $('player-name').value.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 16);
  playerName = enteredName || 'Rookie';
  $('play-button').disabled = true;
  $('play-button').style.opacity = '.65';
  setConnectionStatus('CONTACTING CITY SERVER…');
  try {
    const client = new Client(SERVER_URL);
    room = await client.joinOrCreate('city', { name: playerName, region: 'public-01' });
    sessionId = room.sessionId;
    gameStarted = true;
    paused = false;
    menuScreen.classList.remove('active');
    menuScreen.style.display = 'none';
    loadingScreen.classList.remove('active');
    loadingScreen.style.display = 'none';
    hud.classList.remove('hidden');
    $('hud-player-name').textContent = playerName.toUpperCase();
    $('avatar-chip').textContent = playerName.slice(0, 1).toUpperCase();
    $('server-label').textContent = 'CITY ONLINE';
    setConnectionStatus('CONNECTED');
    toast(`Welcome to Twin City, ${playerName}.`);
    bindRoomEvents();
    if (matchMedia('(pointer:fine)').matches) renderer.domElement.requestPointerLock?.();
  } catch (error) {
    console.error(error);
    setConnectionStatus('SERVER UNAVAILABLE · CHECK SERVER URL', '#ff9b65');
    toast('Could not connect. Check the server URL in client/public/config.js and confirm the server is online.', 'warn');
  } finally {
    $('play-button').disabled = false;
    $('play-button').style.opacity = '';
  }
}

function bindRoomEvents() {
  room.onMessage('toast', (data) => toast(data.message || String(data)));
  room.onMessage('chat', (data) => addChat(data.name || 'Player', data.text || ''));
  room.onMessage('missionResult', (data) => {
    toast(data.message || 'Mission complete');
    if (data.reward) toast(`+$${data.reward} added to your wallet.`);
  });
  room.onLeave((code) => {
    if (gameStarted) {
      $('server-label').textContent = 'DISCONNECTED';
      toast(`Connection closed (${code}). Return to menu and reconnect.`, 'warn');
    }
  });
  room.onError((code, message) => toast(`Network error: ${message || code}`, 'warn'));
}

function getKey(name) { return keys.has(name) || mobileKeys.has(name); }
function keyDown(key) { return getKey(key.toLowerCase()); }

function bindControls() {
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', ' ', 'shift'].includes(key)) event.preventDefault();
    if (chatOpen) {
      if (key === 'escape') closeChat();
      return;
    }
    if (key === 'enter' && gameStarted && !paused) { openChat(); return; }
    if (key === 'escape' && gameStarted) { togglePause(!paused); return; }
    if (!gameStarted || paused) return;
    if (key === 'f') room?.send('vehicleToggle');
    if (key === 'h') room?.send('crime');
    if (key === 'e') tryInteract();
    if (key === '1') startMission('delivery');
    if (key === '2') startMission('race');
    if (key === '3') startMission('escape');
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  document.querySelectorAll('[data-key]').forEach((button) => {
    const key = button.dataset.key;
    const down = (event) => {
      event.preventDefault();
      mobileKeys.add(key);
      if (key === 'f' && room && gameStarted && !paused) room.send('vehicleToggle');
    };
    const up = (event) => { event.preventDefault(); mobileKeys.delete(key); };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  });
  $('play-button').addEventListener('click', joinCity);
  $('howto-button').addEventListener('click', () => $('help-modal').classList.remove('hidden'));
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(button.dataset.close).classList.add('hidden')));
  $('mission-toggle').addEventListener('click', () => missionPanel.classList.toggle('collapsed'));
  document.querySelectorAll('[data-mission]').forEach((button) => button.addEventListener('click', () => startMission(button.dataset.mission)));
  $('resume-button').addEventListener('click', () => togglePause(false));
  $('leave-button').addEventListener('click', leaveCity);
  $('chat-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = $('chat-input').value.trim();
    if (text && room) room.send('chat', { text });
    $('chat-input').value = '';
    closeChat();
  });
}

function sendNeutralInput() {
  room?.send('input', { forward: 0, strafe: 0, yaw: cameraYaw, steer: 0, sprint: false, brake: false, jump: false });
}

function openChat() {
  sendNeutralInput();
  chatOpen = true;
  $('chat-form').classList.remove('hidden');
  $('chat-input').focus();
  document.exitPointerLock?.();
}
function closeChat() {
  chatOpen = false;
  $('chat-form').classList.add('hidden');
  $('chat-input').blur();
  if (matchMedia('(pointer:fine)').matches && gameStarted && !paused) renderer.domElement.requestPointerLock?.();
}
function togglePause(value) {
  if (value) sendNeutralInput();
  paused = value;
  $('pause-panel').classList.toggle('hidden', !paused);
  if (paused) document.exitPointerLock?.();
  else if (matchMedia('(pointer:fine)').matches) renderer.domElement.requestPointerLock?.();
}
async function leaveCity() {
  gameStarted = false;
  paused = false;
  document.exitPointerLock?.();
  try { await room?.leave(); } catch {}
  room = null; sessionId = null;
  hud.classList.add('hidden');
  $('pause-panel').classList.add('hidden');
  menuScreen.style.display = 'flex'; menuScreen.classList.add('active');
  $('server-label').textContent = 'OFFLINE';
  // Re-entering after leaving reloads the world state cleanly.
  toastStack.innerHTML = '';
  setTimeout(() => location.reload(), 100);
}

function startMission(type) {
  if (!room) return;
  room.send('startMission', { type });
  missionPanel.classList.remove('collapsed');
}

function tryInteract() {
  if (!room) return;
  room.send('interact');
}

function makePlayerObject(id, state) {
  const avatar = createAvatar(state.name || 'Player', state.color || '#b5d96a');
  avatar.userData.sessionId = id;
  scene.add(avatar);
  playerObjects.set(id, avatar);
  return avatar;
}

function ensureVehicleObject(id, state) {
  let vehicle = vehicleObjects.get(id);
  if (!vehicle) {
    vehicle = createVehicle(state.kind || 'sedan', id);
    scene.add(vehicle);
    vehicleObjects.set(id, vehicle);
  }
  return vehicle;
}

function removeAbsentEntities() {
  if (!room?.state) return;
  const playerIds = new Set();
  room.state.players.forEach((p, id) => playerIds.add(id));
  for (const [id, object] of playerObjects) {
    if (!playerIds.has(id)) { scene.remove(object); playerObjects.delete(id); }
  }
  const vehicleIds = new Set();
  room.state.vehicles.forEach((v, id) => vehicleIds.add(id));
  for (const [id, object] of vehicleObjects) {
    if (!vehicleIds.has(id)) { scene.remove(object); vehicleObjects.delete(id); }
  }
}

function updateNetworkVisuals(delta) {
  if (!room?.state) return;
  removeAbsentEntities();
  let me = null;
  const players = [];
  room.state.players.forEach((p, id) => {
    let avatar = playerObjects.get(id);
    if (!avatar) avatar = makePlayerObject(id, p);
    avatar.userData.nameSprite.visible = id !== sessionId;
    const isDriving = Boolean(p.vehicleId);
    avatar.visible = !isDriving;
    if (id === sessionId) me = p;
    const target = v3(p.x, p.y || 0, p.z);
    avatar.position.lerp(target, id === sessionId ? .5 : .24);
    avatar.rotation.y = lerpAngle(avatar.rotation.y, p.yaw || 0, .22);
    animateAvatar(avatar, Math.abs(p.speed || 0) > .15 || (id === sessionId && (keyDown('w') || keyDown('a') || keyDown('s') || keyDown('d'))), delta, p.vehicleId ? 1.3 : 1);
    players.push({ id, p, avatar });
  });

  room.state.vehicles.forEach((v, id) => {
    const vehicle = ensureVehicleObject(id, v);
    vehicle.position.lerp(v3(v.x, 0, v.z), .32);
    vehicle.rotation.y = lerpAngle(vehicle.rotation.y, v.yaw || 0, .32);
    vehicle.userData.speed = v.speed || 0;
    vehicle.userData.driver = v.driver || '';
    vehicle.userData.name = v.name || vehicle.userData.name;
    vehicle.visible = true;
    vehicle.userData.wheels?.forEach((wheel) => { wheel.rotation.x -= (v.speed || 0) * delta * .6; });
  });

  if (me) {
    lastState = me;
    currentVehicleId = me.vehicleId || '';
    updateInteractionPrompt(me);
    $('cash-value').textContent = Math.max(0, me.cash || 0).toLocaleString('en-IN');
    $('health-value').textContent = Math.max(0, Math.round(me.health ?? 100));
    $('health-fill').style.width = `${Math.max(0, me.health ?? 100)}%`;
    $('wanted-stars').textContent = me.wanted > 0 ? '★ '.repeat(me.wanted).trim() : '— — —';
    $('speed-value').textContent = String(Math.round(Math.abs(me.speed || 0) * 4.2)).padStart(3, '0');
    $('vehicle-display').classList.toggle('hidden', !me.vehicleId);
    if (me.vehicleId) {
      const vehicle = room.state.vehicles.get(me.vehicleId);
      $('vehicle-name').textContent = vehicle?.kind ? vehicle.kind.toUpperCase() : 'VEHICLE';
    }
    $('wanted-row').style.opacity = me.wanted > 0 ? '1' : '.55';
    $('stamina-fill').style.width = `${localStamina}%`;
    $('stamina-value').textContent = String(Math.round(localStamina));
    const missionName = me.mission || '';
    activeMission.classList.toggle('hidden', !missionName);
    if (missionName) {
      activeMission.textContent = missionName === 'escape' ? `LOSE THE PURSUIT · ${Math.max(0, Math.ceil(me.missionSeconds || 0))}s` : `${missionName === 'delivery' ? 'DELIVER THE PACKAGE' : 'REACH THE RACE CHECKPOINT'} · MARKER ON MAP`;
      for (const [type, marker] of missionMarkers) marker.visible = type === missionName && type !== 'escape';
    } else {
      for (const marker of missionMarkers.values()) marker.visible = false;
    }
    if (me.vehicleId) {
      const v = vehicleObjects.get(me.vehicleId);
      if (v) setCameraTarget(v.position, me.yaw || 0, true);
    } else {
      const localAvatar = playerObjects.get(sessionId);
      if (localAvatar) setCameraTarget(localAvatar.position, me.yaw || 0, false);
    }
  }
  $('server-label').textContent = `${room.state.players.size || 1} IN CITY`;
  drawMinimap(players);
}

function updateInteractionPrompt(me) {
  const prompt = $('interaction-prompt');
  if (!prompt) return;
  if (me.vehicleId) {
    prompt.innerHTML = '<kbd>F</kbd> EXIT VEHICLE';
    prompt.classList.remove('hidden');
    return;
  }
  let nearest = 999;
  room?.state?.vehicles?.forEach((vehicle) => {
    if (vehicle.driver) return;
    nearest = Math.min(nearest, Math.hypot(me.x - vehicle.x, me.z - vehicle.z));
  });
  if (nearest < 13) {
    prompt.innerHTML = '<kbd>F</kbd> ENTER VEHICLE <span>·</span> <kbd>E</kbd> INTERACT';
    prompt.classList.remove('hidden');
  } else {
    prompt.classList.add('hidden');
  }
}

function lerpAngle(a, b, t) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

const cameraTarget = new THREE.Vector3();
const cameraDesired = new THREE.Vector3();
function setCameraTarget(position, yaw, driving) {
  cameraTarget.copy(position);
  const distance = driving ? 10.5 : 7.2;
  const height = driving ? 4.2 : 4.8 + cameraPitch * 5;
  cameraDesired.set(
    position.x + Math.sin(cameraYaw) * distance,
    position.y + height,
    position.z + Math.cos(cameraYaw) * distance
  );
  camera.position.lerp(cameraDesired, .11);
  const look = position.clone(); look.y += driving ? 1.5 : 1.55;
  camera.lookAt(look);
}

function sendInputs() {
  if (!room || !gameStarted || paused || chatOpen) return;
  const forward = (keyDown('w') ? 1 : 0) - (keyDown('s') ? 1 : 0);
  const strafe = (keyDown('d') ? 1 : 0) - (keyDown('a') ? 1 : 0);
  const sprint = keyDown('shift');
  const steer = (keyDown('d') ? 1 : 0) - (keyDown('a') ? 1 : 0);
  if (sprint && forward > 0 && !currentVehicleId) localStamina = Math.max(0, localStamina - 0.8);
  else localStamina = Math.min(100, localStamina + .35);
  const jumpOrBrake = keyDown(' ') || keyDown('space');
  room.send('input', { forward, strafe, yaw: cameraYaw, steer, sprint: sprint && localStamina > 1, brake: jumpOrBrake, jump: jumpOrBrake && !currentVehicleId });
}

function updateTraffic(delta, elapsed) {
  for (const t of traffic) {
    const travel = ((t.dir * (elapsed * t.speed * .001 + t.offset)) % 650 + 650) % 650 - 325;
    const pos = travel;
    if (t.axis === 'z') t.mesh.position.z = pos;
    else t.mesh.position.x = pos;
  }
  for (const p of pedestrians) {
    const travel = (elapsed * p.speed * .02 + p.phase) % 120 - 60;
    if (p.axis === 'z') p.group.position.z = p.z + travel;
    else p.group.position.x = p.x + travel;
    p.group.rotation.y = p.axis === 'z' ? (travel > 0 ? Math.PI : 0) : (travel > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
}

function updateMissionMarkers(delta) {
  missionPulse += delta;
  for (const marker of missionMarkers.values()) {
    if (!marker.visible) continue;
    marker.userData.ring.rotation.z += delta * .35;
    marker.children[2].position.y = 10.2 + Math.sin(missionPulse * 2) * .45;
  }
}

function updatePolice(delta) {
  const wanted = lastState?.wanted || 0;
  const localAvatar = currentVehicleId ? vehicleObjects.get(currentVehicleId) : playerObjects.get(sessionId);
  if (wanted > 0 && localAvatar) {
    if (!localPolice) {
      localPolice = createVehicle('suv', 'local-police');
      localPolice.scale.setScalar(1.02);
      const red = new THREE.Mesh(new THREE.BoxGeometry(.35, .16, .22), new THREE.MeshBasicMaterial({ color: '#e84032' }));
      const blue = new THREE.Mesh(new THREE.BoxGeometry(.35, .16, .22), new THREE.MeshBasicMaterial({ color: '#367eea' }));
      red.position.set(-.48, 2.12, -.15); blue.position.set(.48, 2.12, -.15); localPolice.add(red, blue);
      scene.add(localPolice);
    }
    const targetPos = localAvatar.position;
    const angle = Math.atan2(localPolice.position.x - targetPos.x, localPolice.position.z - targetPos.z);
    const dest = targetPos.clone().add(new THREE.Vector3(Math.sin(angle) * 17, 0, Math.cos(angle) * 17));
    localPolice.position.lerp(dest, Math.min(1, delta * (wanted > 1 ? .6 : .3)));
    localPolice.rotation.y = Math.atan2(targetPos.x - localPolice.position.x, -(targetPos.z - localPolice.position.z));
    localPolice.visible = true;
  } else if (localPolice) {
    localPolice.visible = false;
  }
}

function drawMinimap(players) {
  const canvas = $('minimap'); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(13,27,32,.88)'; ctx.fillRect(0, 0, w, h);
  const scale = w / 700;
  ctx.strokeStyle = 'rgba(189,203,195,.35)'; ctx.lineWidth = 13 * scale;
  [-250, -125, 0, 125, 250].forEach((p) => {
    const x = w / 2 + p * scale, y = h / 2 + p * scale;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  });
  ctx.fillStyle = 'rgba(77,131,143,.7)'; ctx.fillRect(w * .87, 0, w * .13, h);
  const me = lastState;
  if (me?.mission === 'delivery' || me?.mission === 'race') {
    const mx = w / 2 + me.goalX * scale, my = h / 2 + me.goalZ * scale;
    ctx.fillStyle = me.mission === 'delivery' ? '#d8f36a' : '#78d8ed';
    ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (me) {
    players.forEach(({ id, p }) => {
      const x = w / 2 + p.x * scale; const y = h / 2 + p.z * scale;
      ctx.fillStyle = id === sessionId ? '#d8f36a' : '#7bcde0';
      ctx.beginPath(); ctx.arc(x, y, id === sessionId ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = '#d8f36a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2 + me.x * scale, h / 2 + me.z * scale, 10, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#eef4e9'; ctx.font = 'bold 13px Inter'; ctx.fillText('N', w - 18, 18);
}

function animate() {
  requestAnimationFrame(animate);
  if (!renderer || !scene) return;
  const delta = Math.min(clock?.getDelta?.() || .016, .05);
  const elapsed = performance.now();
  if (gameStarted && !paused && !chatOpen) {
    inputTimer += delta;
    if (inputTimer >= .05) { inputTimer = 0; sendInputs(); }
  }
  updateNetworkVisuals(delta);
  updateTraffic(delta, elapsed);
  updateMissionMarkers(delta);
  updatePolice(delta);
  renderer.render(scene, camera);
}

initGraphics();
bindControls();
loadingScreen.classList.remove('active');
loadingScreen.style.display = 'none';
menuScreen.classList.add('active');
