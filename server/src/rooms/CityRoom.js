import { Room } from 'colyseus';
import { schema } from '@colyseus/schema';

const Player = schema({
  name: 'string', x: 'number', y: 'number', z: 'number', yaw: 'number',
  color: 'string', vehicleId: 'string', cash: 'number', health: 'number',
  wanted: 'number', wantedSeconds: 'number', mission: 'string', missionSeconds: 'number',
  goalX: 'number', goalZ: 'number', speed: 'number'
});

const Vehicle = schema({
  kind: 'string', x: 'number', z: 'number', yaw: 'number', speed: 'number', driver: 'string'
});

const CityState = schema({
  players: { map: Player, default: new Map() },
  vehicles: { map: Vehicle, default: new Map() },
  cityTime: 'number'
});

const PLAYER_COLORS = ['#d8f36a', '#71c9df', '#e39b78', '#b9a3e8', '#e4d18b', '#83c6a0', '#de8caa', '#a8b7c1'];
const VEHICLE_SPAWNS = [
  { id: 'sedan-01', kind: 'sedan', x: -250, z: -95, yaw: 0 },
  { id: 'sports-01', kind: 'sports', x: -125, z: 90, yaw: Math.PI },
  { id: 'suv-01', kind: 'suv', x: 125, z: -110, yaw: 0 },
  { id: 'pickup-01', kind: 'pickup', x: 250, z: 90, yaw: Math.PI },
  { id: 'moto-01', kind: 'motorcycle', x: 0, z: 245, yaw: Math.PI / 2 }
];

const BUILDING_BLOCKS = [-187.5, -62.5, 62.5, 187.5];
const BUILDING_PLACEMENTS = [
  [-25, -24, 42, 38], [26, -23, 37, 42], [-25, 27, 35, 34], [25, 27, 40, 32]
];
const OBSTACLES = [];
BUILDING_BLOCKS.forEach((cx, ix) => BUILDING_BLOCKS.forEach((cz, iz) => {
  const n = (ix * 3 + iz * 5) % 4;
  const count = n === 0 ? 3 : 4;
  for (let i = 0; i < count; i++) {
    const [ox, oz, w, d] = BUILDING_PLACEMENTS[i];
    OBSTACLES.push({ x: cx + ox, z: cz + oz, hx: w / 2 + 1.8, hz: d / 2 + 1.8 });
  }
}));

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function distance(x1, z1, x2, z2) { return Math.hypot(x1 - x2, z1 - z2); }
function blocked(x, z, radius = 0) {
  if (x < -328 || x > 328 || z < -328 || z > 328) return true;
  return OBSTACLES.some((o) => Math.abs(x - o.x) < o.hx + radius && Math.abs(z - o.z) < o.hz + radius);
}
function cleanText(value, max = 16) {
  return String(value ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export class CityRoom extends Room {
  maxClients = 8;
  patchRate = 50;

  onCreate() {
    this.setState(new CityState());
    this.inputs = new Map();
    this.jumpVelocity = new Map();
    this.lastChatAt = new Map();
    this.state.cityTime = 17.3;

    for (const item of VEHICLE_SPAWNS) {
      const vehicle = new Vehicle();
      vehicle.kind = item.kind;
      vehicle.x = item.x; vehicle.z = item.z; vehicle.yaw = item.yaw;
      vehicle.speed = 0; vehicle.driver = '';
      this.state.vehicles.set(item.id, vehicle);
    }

    this.onMessage('input', (client, payload = {}) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !payload || typeof payload !== 'object') return;
      this.inputs.set(client.sessionId, {
        forward: clamp(Number(payload.forward) || 0, -1, 1),
        strafe: clamp(Number(payload.strafe) || 0, -1, 1),
        yaw: Number.isFinite(payload.yaw) ? payload.yaw : p.yaw,
        steer: clamp(Number(payload.steer) || 0, -1, 1),
        sprint: Boolean(payload.sprint),
        brake: Boolean(payload.brake),
        jump: Boolean(payload.jump),
        at: Date.now()
      });
    });

    this.onMessage('vehicleToggle', (client) => this.toggleVehicle(client));
    this.onMessage('crime', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.wanted = Math.max(2, p.wanted);
      p.wantedSeconds = Math.max(42, p.wantedSeconds);
      client.send('toast', { message: 'WANTED LEVEL RAISED · POLICE ARE SEARCHING', type: 'warn' });
    });
    this.onMessage('startMission', (client, data = {}) => this.startMission(client, data.type));
    this.onMessage('interact', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      client.send('toast', { message: p.vehicleId ? 'Press F to leave your vehicle.' : 'Use the AVAILABLE WORK panel to start a city job.' });
    });
    this.onMessage('chat', (client, data = {}) => {
      const p = this.state.players.get(client.sessionId);
      const text = cleanText(data.text, 110);
      const now = Date.now();
      if (!p || !text || now - (this.lastChatAt.get(client.sessionId) || 0) < 650) return;
      this.lastChatAt.set(client.sessionId, now);
      this.broadcast('chat', { name: p.name, text });
    });

    this.setSimulationInterval((delta) => this.simulate(delta), 50);
  }

  onJoin(client, options = {}) {
    const p = new Player();
    const index = this.state.players.size % PLAYER_COLORS.length;
    p.name = cleanText(options.name, 16) || `Player${this.state.players.size + 1}`;
    p.x = ((this.state.players.size % 4) - 1.5) * 3.2;
    p.y = 0;
    p.z = 16 + Math.floor(this.state.players.size / 4) * 4;
    p.yaw = 0;
    p.color = PLAYER_COLORS[index];
    p.vehicleId = '';
    p.cash = 1000;
    p.health = 100;
    p.wanted = 0;
    p.wantedSeconds = 0;
    p.mission = '';
    p.missionSeconds = 0;
    p.goalX = 0; p.goalZ = 0; p.speed = 0;
    this.state.players.set(client.sessionId, p);
    this.inputs.set(client.sessionId, { forward: 0, strafe: 0, yaw: 0, steer: 0, sprint: false, brake: false, jump: false });
    client.send('toast', { message: `Welcome to Twin City. ${this.state.players.size}/8 players online.` });
    this.broadcast('chat', { name: 'CITY', text: `${p.name} joined the district.` });
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    if (p?.vehicleId) {
      const v = this.state.vehicles.get(p.vehicleId);
      if (v && v.driver === client.sessionId) { v.driver = ''; v.speed *= .35; }
    }
    if (p) this.broadcast('chat', { name: 'CITY', text: `${p.name} left the district.` });
    this.state.players.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    this.jumpVelocity.delete(client.sessionId);
    this.lastChatAt.delete(client.sessionId);
  }

  toggleVehicle(client) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    if (p.vehicleId) {
      const vehicle = this.state.vehicles.get(p.vehicleId);
      if (vehicle && vehicle.driver === client.sessionId) {
        vehicle.driver = '';
        vehicle.speed *= .2;
        p.x = vehicle.x + Math.cos(vehicle.yaw) * 3.5;
        p.z = vehicle.z + Math.sin(vehicle.yaw) * 3.5;
        p.vehicleId = '';
        p.speed = 0;
        client.send('toast', { message: 'Exited vehicle.' });
      }
      return;
    }
    let nearest = null;
    let nearestDistance = 12;
    this.state.vehicles.forEach((vehicle, id) => {
      if (vehicle.driver) return;
      const d = distance(p.x, p.z, vehicle.x, vehicle.z);
      if (d < nearestDistance) { nearestDistance = d; nearest = { id, vehicle }; }
    });
    if (!nearest) {
      client.send('toast', { message: 'No available vehicle nearby. Find a parked car.' });
      return;
    }
    nearest.vehicle.driver = client.sessionId;
    nearest.vehicle.speed = 0;
    p.vehicleId = nearest.id;
    p.x = nearest.vehicle.x; p.z = nearest.vehicle.z; p.yaw = nearest.vehicle.yaw;
    p.wanted = Math.max(1, p.wanted);
    p.wantedSeconds = Math.max(8, p.wantedSeconds);
    client.send('toast', { message: `Entered ${nearest.vehicle.kind.toUpperCase()}. Press F to exit.` });
  }

  startMission(client, type) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    if (p.mission) {
      client.send('toast', { message: 'Finish or abandon your current job first.' });
      return;
    }
    if (type === 'delivery') {
      p.mission = 'delivery'; p.goalX = 250; p.goalZ = -250; p.missionSeconds = 0;
      client.send('toast', { message: 'CITY DELIVERY STARTED · Follow the green marker.' });
    } else if (type === 'race') {
      p.mission = 'race'; p.goalX = -250; p.goalZ = 250; p.missionSeconds = 0;
      client.send('toast', { message: 'STREET RACE STARTED · Reach the blue checkpoint.' });
    } else if (type === 'escape') {
      p.mission = 'escape'; p.missionSeconds = 38;
      p.wanted = Math.max(2, p.wanted); p.wantedSeconds = 38;
      client.send('toast', { message: 'POLICE ESCAPE STARTED · Stay free until the timer ends.', type: 'warn' });
    } else {
      client.send('toast', { message: 'Unknown mission.' });
    }
  }

  simulate(deltaMs) {
    const dt = Math.min(deltaMs / 1000, .1);
    this.state.cityTime = (this.state.cityTime + dt * .08) % 24;

    this.state.players.forEach((p, id) => {
      const rawInput = this.inputs.get(id) || {};
      const input = Date.now() - (rawInput.at || 0) > 300 ? {} : rawInput;
      if (p.vehicleId) {
        const vehicle = this.state.vehicles.get(p.vehicleId);
        if (vehicle && vehicle.driver === id) {
          const forward = input.forward || 0;
          if (input.brake) vehicle.speed *= Math.pow(.10, dt);
          else if (forward !== 0) {
            const accel = forward > 0 ? 13 : 9;
            vehicle.speed += forward * accel * dt;
          } else {
            vehicle.speed *= Math.pow(.82, dt * 5);
          }
          vehicle.speed = clamp(vehicle.speed, -8, vehicle.kind === 'sports' ? 26 : 21);
          if (Math.abs(vehicle.speed) < .06) vehicle.speed = 0;
          const steer = input.steer || 0;
          if (Math.abs(vehicle.speed) > .3) vehicle.yaw += steer * dt * (.85 + Math.min(1, Math.abs(vehicle.speed) / 12) * .9) * Math.sign(vehicle.speed);
          const nextX = vehicle.x + Math.sin(vehicle.yaw) * vehicle.speed * dt;
          const nextZ = vehicle.z - Math.cos(vehicle.yaw) * vehicle.speed * dt;
          if (!blocked(nextX, nextZ, vehicle.kind === 'motorcycle' ? 1.2 : 2.2)) {
            vehicle.x = nextX; vehicle.z = nextZ;
          } else {
            vehicle.speed *= -.16;
          }
          p.x = vehicle.x; p.z = vehicle.z; p.yaw = vehicle.yaw; p.speed = vehicle.speed;
        } else {
          p.vehicleId = ''; p.speed = 0;
        }
      } else {
        const forward = input.forward || 0;
        const strafe = input.strafe || 0;
        let dx = Math.sin(input.yaw || 0) * forward + Math.cos(input.yaw || 0) * strafe;
        let dz = -Math.cos(input.yaw || 0) * forward + Math.sin(input.yaw || 0) * strafe;
        const length = Math.hypot(dx, dz);
        if (length > 1) { dx /= length; dz /= length; }
        const speed = input.sprint ? 8.4 : 5.4;
        const nextX = p.x + dx * speed * dt;
        const nextZ = p.z + dz * speed * dt;
        if (!blocked(nextX, nextZ, .8)) { p.x = nextX; p.z = nextZ; }
        if (length > .05) p.yaw = Math.atan2(dx, -dz);
        p.speed = length * speed;
        let jump = this.jumpVelocity.get(id) || 0;
        if (input.jump && p.y <= .02 && jump <= 0) jump = 5.3;
        if (p.y > 0 || jump > 0) {
          jump -= 13 * dt;
          p.y = Math.max(0, p.y + Math.max(0, jump) * dt);
          if (p.y === 0) jump = 0;
          this.jumpVelocity.set(id, jump);
        }
      }

      if (p.wantedSeconds > 0) {
        p.wantedSeconds = Math.max(0, p.wantedSeconds - dt);
        if (p.wantedSeconds <= 0) p.wanted = 0;
      }

      if (p.mission === 'delivery' || p.mission === 'race') {
        if (distance(p.x, p.z, p.goalX, p.goalZ) < 11) {
          const reward = p.mission === 'delivery' ? 500 : 1000;
          const name = p.mission === 'delivery' ? 'CITY DELIVERY' : 'STREET RACE';
          p.cash += reward; p.mission = ''; p.missionSeconds = 0;
          const client = this.clients.find((c) => c.sessionId === id);
          client?.send('missionResult', { message: `${name} COMPLETE`, reward });
        }
      } else if (p.mission === 'escape') {
        p.missionSeconds = Math.max(0, p.missionSeconds - dt);
        if (p.missionSeconds <= 0) {
          p.cash += 750; p.mission = ''; p.wanted = 0; p.wantedSeconds = 0;
          const client = this.clients.find((c) => c.sessionId === id);
          client?.send('missionResult', { message: 'POLICE ESCAPE COMPLETE', reward: 750 });
        }
      }
    });
  }
}
