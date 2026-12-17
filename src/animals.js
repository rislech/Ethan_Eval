// Blocky animal models, built from boxes, and their wandering behaviour.
import * as THREE from 'three';
import { B } from './blocks.js';
import { SPECIES, cellKey } from './zoo.js';
import { W } from './world.js';

const geoCache = new Map();
const matCache = new Map();
function box(w, h, d) {
  const k = `${w},${h},${d}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}
function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
// Adds a box whose center is at (x, y, z) to parent.
function part(parent, w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(box(w, h, d), mat(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// A leg that swings from its hip. Returns the pivot group.
function leg(parent, w, h, color, x, hipY, z, hoof) {
  const g = new THREE.Group();
  g.position.set(x, hipY, z);
  part(g, w, h, w, color, 0, -h / 2, 0);
  if (hoof) part(g, w * 1.05, h * 0.15, w * 1.05, hoof, 0, -h + h * 0.075, 0);
  parent.add(g);
  return g;
}
function eyes(parent, y, z, spread, size = 0.06) {
  part(parent, size, size, 0.02, 0x141414, -spread, y, z);
  part(parent, size, size, 0.02, 0x141414, spread, y, z);
}

const BUILDERS = {
  capybara(g) {
    const fur = 0x9a6b42, dark = 0x6e4a2c;
    part(g, 0.6, 0.42, 0.9, fur, 0, 0.46, 0);
    const head = new THREE.Group(); head.position.set(0, 0.62, 0.5); g.add(head);
    part(head, 0.42, 0.36, 0.42, fur, 0, 0, 0.08);
    part(head, 0.34, 0.24, 0.12, dark, 0, -0.05, 0.33);
    part(head, 0.08, 0.08, 0.06, dark, -0.15, 0.2, -0.02);
    part(head, 0.08, 0.08, 0.06, dark, 0.15, 0.2, -0.02);
    eyes(head, 0.06, 0.3, 0.13);
    const legs = [
      leg(g, 0.13, 0.28, dark, -0.2, 0.28, 0.3), leg(g, 0.13, 0.28, dark, 0.2, 0.28, -0.3),
      leg(g, 0.13, 0.28, dark, 0.2, 0.28, 0.3), leg(g, 0.13, 0.28, dark, -0.2, 0.28, -0.3),
    ];
    return { legs, head, height: 0.85, radius: 0.5 };
  },
  penguin(g) {
    const body = new THREE.Group(); g.add(body);
    part(body, 0.44, 0.62, 0.38, 0x1c2230, 0, 0.42, 0);
    part(body, 0.34, 0.5, 0.04, 0xf4f1e8, 0, 0.4, 0.2);
    const head = new THREE.Group(); head.position.set(0, 0.86, 0); body.add(head);
    part(head, 0.36, 0.3, 0.34, 0x1c2230, 0, 0, 0);
    part(head, 0.22, 0.12, 0.02, 0xf4f1e8, 0, -0.02, 0.17);
    part(head, 0.1, 0.07, 0.16, 0xf0a020, 0, -0.04, 0.24);
    eyes(head, 0.05, 0.175, 0.09, 0.05);
    part(body, 0.06, 0.4, 0.22, 0x1c2230, -0.25, 0.48, 0);
    part(body, 0.06, 0.4, 0.22, 0x1c2230, 0.25, 0.48, 0);
    const legs = [
      leg(g, 0.12, 0.1, 0xf0a020, -0.11, 0.1, 0.06), leg(g, 0.12, 0.1, 0xf0a020, 0.11, 0.1, 0.06),
    ];
    return { legs, head, body, waddle: true, height: 1.05, radius: 0.3 };
  },
  zebra(g) {
    const white = 0xf2f2ee, black = 0x1a1a1a;
    part(g, 0.5, 0.48, 1.1, white, 0, 0.98, 0);
    for (let i = -2; i <= 2; i++) part(g, 0.52, 0.5, 0.07, black, 0, 0.98, i * 0.2);
    const head = new THREE.Group(); head.position.set(0, 1.2, 0.5); g.add(head);
    part(head, 0.24, 0.5, 0.26, white, 0, 0.2, 0.05);
    part(head, 0.06, 0.5, 0.2, black, 0, 0.28, -0.04);
    part(head, 0.25, 0.26, 0.48, white, 0, 0.46, 0.25);
    part(head, 0.26, 0.06, 0.49, black, 0, 0.5, 0.25);
    part(head, 0.2, 0.16, 0.12, 0x333333, 0, 0.4, 0.5);
    eyes(head, 0.53, 0.42, 0.13, 0.05);
    part(g, 0.06, 0.4, 0.06, black, 0, 0.85, -0.6);
    const legs = [
      leg(g, 0.13, 0.75, white, -0.16, 0.76, 0.4, black), leg(g, 0.13, 0.75, white, 0.16, 0.76, -0.4, black),
      leg(g, 0.13, 0.75, white, 0.16, 0.76, 0.4, black), leg(g, 0.13, 0.75, white, -0.16, 0.76, -0.4, black),
    ];
    return { legs, head, height: 1.9, radius: 0.6 };
  },
  monkey(g) {
    const fur = 0x6b4426, face = 0xd9b48a;
    part(g, 0.4, 0.46, 0.36, fur, 0, 0.62, 0);
    part(g, 0.28, 0.3, 0.04, face, 0, 0.6, 0.18);
    const head = new THREE.Group(); head.position.set(0, 0.98, 0.04); g.add(head);
    part(head, 0.36, 0.32, 0.32, fur, 0, 0, 0);
    part(head, 0.26, 0.22, 0.04, face, 0, -0.02, 0.17);
    part(head, 0.14, 0.08, 0.08, face, 0, -0.08, 0.2);
    part(head, 0.08, 0.12, 0.06, face, -0.21, 0.02, 0);
    part(head, 0.08, 0.12, 0.06, face, 0.21, 0.02, 0);
    eyes(head, 0.03, 0.195, 0.06, 0.05);
    const tail = new THREE.Group(); tail.position.set(0, 0.48, -0.18); g.add(tail);
    part(tail, 0.06, 0.06, 0.4, fur, 0, 0, -0.2);
    part(tail, 0.06, 0.34, 0.06, fur, 0, 0.17, -0.4);
    part(tail, 0.06, 0.06, 0.14, fur, 0, 0.34, -0.33);
    const legs = [
      leg(g, 0.11, 0.62, fur, -0.26, 0.82, 0.04), leg(g, 0.13, 0.4, fur, 0.1, 0.4, 0),
      leg(g, 0.11, 0.62, fur, 0.26, 0.82, 0.04), leg(g, 0.13, 0.4, fur, -0.1, 0.4, 0),
    ];
    return { legs, head, tail, height: 1.2, radius: 0.35 };
  },
  dolphin(g) {
    const back = 0x5f7e99, belly = 0xd6e2ea, dark = 0x4a6680;
    const body = new THREE.Group(); g.add(body);
    part(body, 0.42, 0.4, 1.0, back, 0, 0.2, 0);
    part(body, 0.34, 0.12, 0.9, belly, 0, 0.04, 0.02);
    part(body, 0.34, 0.32, 0.3, back, 0, 0.2, 0.62);
    part(body, 0.14, 0.1, 0.24, belly, 0, 0.1, 0.86);
    part(body, 0.02, 0.05, 0.06, 0x141414, -0.175, 0.26, 0.64);
    part(body, 0.02, 0.05, 0.06, 0x141414, 0.175, 0.26, 0.64);
    part(body, 0.06, 0.3, 0.24, dark, 0, 0.5, -0.05).rotation.x = -0.5;
    part(body, 0.34, 0.05, 0.14, dark, -0.28, 0.08, 0.2).rotation.y = 0.5;
    part(body, 0.34, 0.05, 0.14, dark, 0.28, 0.08, 0.2).rotation.y = -0.5;
    const tail = new THREE.Group(); tail.position.set(0, 0.2, -0.5); body.add(tail);
    part(tail, 0.26, 0.26, 0.4, back, 0, 0, -0.18);
    part(tail, 0.6, 0.06, 0.2, dark, 0, 0, -0.42);
    return { legs: [], head: null, tail, body, flukes: true, leaps: true, height: 0.8, radius: 0.55 };
  },
  lion(g) {
    const fur = 0xd29a4a, mane = 0x7a4a1c;
    part(g, 0.58, 0.52, 1.1, fur, 0, 0.78, 0);
    const head = new THREE.Group(); head.position.set(0, 1.0, 0.6); g.add(head);
    part(head, 0.78, 0.74, 0.34, mane, 0, 0.04, -0.06);
    part(head, 0.46, 0.44, 0.4, fur, 0, 0, 0.14);
    part(head, 0.26, 0.18, 0.12, 0xe8c08a, 0, -0.1, 0.36);
    part(head, 0.08, 0.06, 0.04, 0x3a2618, 0, -0.02, 0.43);
    eyes(head, 0.08, 0.345, 0.12);
    const tail = new THREE.Group(); tail.position.set(0, 0.95, -0.55); g.add(tail);
    part(tail, 0.07, 0.07, 0.5, fur, 0, -0.12, -0.2).rotation.x = -0.6;
    part(tail, 0.14, 0.14, 0.14, mane, 0, -0.27, -0.42);
    const legs = [
      leg(g, 0.18, 0.55, fur, -0.18, 0.56, 0.38), leg(g, 0.18, 0.55, fur, 0.18, 0.56, -0.38),
      leg(g, 0.18, 0.55, fur, 0.18, 0.56, 0.38), leg(g, 0.18, 0.55, fur, -0.18, 0.56, -0.38),
    ];
    return { legs, head, tail, height: 1.4, radius: 0.65 };
  },
  giraffe(g) {
    const hide = 0xe6b866, spot = 0x8a5226;
    part(g, 0.6, 0.6, 1.0, hide, 0, 1.55, 0);
    const spots = [[0.31, 1.6, 0.2], [0.31, 1.45, -0.25], [-0.31, 1.62, -0.1], [-0.31, 1.45, 0.3], [0, 1.86, 0.1], [0, 1.86, -0.3]];
    for (const [x, y, z] of spots) part(g, x ? 0.02 : 0.18, x ? 0.16 : 0.02, 0.18, spot, x, y, z);
    const head = new THREE.Group(); head.position.set(0, 1.7, 0.42); g.add(head);
    part(head, 0.24, 1.4, 0.24, hide, 0, 0.75, 0);
    part(head, 0.25, 0.14, 0.02, spot, 0, 0.6, 0.12);
    part(head, 0.25, 0.14, 0.02, spot, 0, 1.0, 0.12);
    part(head, 0.06, 1.1, 0.06, spot, 0, 0.8, -0.14);
    part(head, 0.3, 0.3, 0.52, hide, 0, 1.55, 0.14);
    part(head, 0.22, 0.18, 0.14, 0xcaa070, 0, 1.48, 0.44);
    part(head, 0.06, 0.18, 0.06, spot, -0.08, 1.78, 0.02);
    part(head, 0.06, 0.18, 0.06, spot, 0.08, 1.78, 0.02);
    eyes(head, 1.6, 0.4, 0.155, 0.05);
    const legs = [
      leg(g, 0.15, 1.25, hide, -0.2, 1.26, 0.36, spot), leg(g, 0.15, 1.25, hide, 0.2, 1.26, -0.36, spot),
      leg(g, 0.15, 1.25, hide, 0.2, 1.26, 0.36, spot), leg(g, 0.15, 1.25, hide, -0.2, 1.26, -0.36, spot),
    ];
    return { legs, head, height: 3.4, radius: 0.6 };
  },
  elephant(g) {
    const skin = 0x8c8f98, dark = 0x6f727a;
    part(g, 1.1, 1.0, 1.6, skin, 0, 1.45, 0);
    const head = new THREE.Group(); head.position.set(0, 1.6, 0.85); g.add(head);
    part(head, 0.8, 0.8, 0.6, skin, 0, 0.1, 0.15);
    part(head, 0.1, 0.8, 0.7, dark, -0.48, 0.1, 0.0).rotation.y = 0.35;
    part(head, 0.1, 0.8, 0.7, dark, 0.48, 0.1, 0.0).rotation.y = -0.35;
    const trunk = new THREE.Group(); trunk.position.set(0, -0.15, 0.45); head.add(trunk);
    part(trunk, 0.24, 0.5, 0.24, skin, 0, -0.2, 0.05);
    part(trunk, 0.2, 0.45, 0.2, skin, 0, -0.62, 0.1);
    part(head, 0.07, 0.07, 0.4, 0xf6f0e0, -0.24, -0.25, 0.55);
    part(head, 0.07, 0.07, 0.4, 0xf6f0e0, 0.24, -0.25, 0.55);
    eyes(head, 0.25, 0.46, 0.26, 0.07);
    part(g, 0.06, 0.5, 0.06, dark, 0, 1.4, -0.83);
    const legs = [
      leg(g, 0.36, 0.95, skin, -0.32, 0.96, 0.5), leg(g, 0.36, 0.95, skin, 0.32, 0.96, -0.5),
      leg(g, 0.36, 0.95, skin, 0.32, 0.96, 0.5), leg(g, 0.36, 0.95, skin, -0.32, 0.96, -0.5),
    ];
    return { legs, head, trunk, height: 2.4, radius: 0.95 };
  },
};

export function buildModel(speciesId) {
  const g = new THREE.Group();
  const rig = BUILDERS[speciesId](g);
  return { group: g, rig };
}

let nextId = 1;

export class Animal {
  constructor(speciesId, x, y, z) {
    this.id = nextId++;
    this.spec = SPECIES[speciesId];
    const { group, rig } = buildModel(speciesId);
    this.group = group;
    this.rig = rig;
    this.pos = new THREE.Vector3(x + 0.5, y, z + 0.5);
    this.level = y;
    this.heading = Math.random() * Math.PI * 2;
    this.path = [];
    this.idle = Math.random() * 2;
    this.anim = Math.random() * 10;
    this.enc = null;
    this.happy = { score: 50, parts: [], issues: [] };
    this.group.position.copy(this.pos);
  }

  get cellX() { return Math.floor(this.pos.x); }
  get cellZ() { return Math.floor(this.pos.z); }

  update(dt, world) {
    this.anim += dt;
    let moving = false;
    if (this.idle > 0) {
      this.idle -= dt;
    } else if (this.path.length === 0) {
      this.pickDestination();
    } else {
      const [tx, tz] = this.path[0];
      if (this.enc && !this.enc.set.has(cellKey(tx, tz))) {
        this.path = [];
      } else {
        const gx = tx + 0.5, gz = tz + 0.5;
        const dx = gx - this.pos.x, dz = gz - this.pos.z;
        const dist = Math.hypot(dx, dz);
        const step = this.spec.speed * dt;
        if (dist <= step) {
          this.pos.x = gx; this.pos.z = gz;
          this.path.shift();
          if (this.path.length === 0) this.idle = 1.5 + Math.random() * 4;
        } else {
          this.pos.x += (dx / dist) * step;
          this.pos.z += (dz / dist) * step;
          const target = Math.atan2(dx, dz);
          let diff = target - this.heading;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.heading += diff * Math.min(1, dt * 8);
        }
        moving = true;
      }
    }

    // Sit lower when swimming.
    const x = this.cellX, z = this.cellZ;
    let y = this.level;
    if (world.get(x, this.level, z) === B.WATER) y = this.level + 0.3;
    else if (world.get(x, this.level - 1, z) === B.WATER) y = this.level - 0.5;
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * 6);

    const swing = moving ? Math.sin(this.anim * this.spec.speed * 7) * 0.55 : 0;
    this.rig.legs.forEach((l, i) => { l.rotation.x = i % 2 ? -swing : swing; });
    if (this.rig.waddle) this.rig.body.rotation.z = moving ? Math.sin(this.anim * 9) * 0.15 : 0;
    if (this.rig.flukes) this.rig.tail.rotation.x = Math.sin(this.anim * (moving ? 6 : 2)) * 0.35;
    else if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(this.anim * 2) * 0.4;
    if (this.rig.trunk) this.rig.trunk.rotation.x = Math.sin(this.anim * 1.3) * 0.25;
    if (this.rig.head && !moving) this.rig.head.rotation.x = Math.sin(this.anim * 0.7) * 0.08;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;

    // Dolphins now and then leap out of the water while swimming.
    if (this.rig.leaps) {
      if (this.leapT > 0) this.leapT -= dt;
      else if (moving && Math.random() < dt * 0.2) this.leapT = 1.2;
      const k = this.leapT > 0 ? 1 - this.leapT / 1.2 : 0;
      this.group.position.y += Math.sin(Math.PI * k) * 1.5;
      this.rig.body.rotation.x = this.leapT > 0 ? -Math.cos(Math.PI * k) * 0.7 : 0;
    }
  }

  pickDestination() {
    if (!this.enc || this.enc.cells.length < 2) { this.idle = 2; return; }
    const [tx, tz] = this.enc.cells[Math.floor(Math.random() * this.enc.cells.length)];
    this.path = bfsPath(this.cellX, this.cellZ, tx, tz, this.enc.set);
    if (this.path.length === 0) this.idle = 1;
  }

  // Axis-aligned box used for "what am I looking at" checks.
  hitBox(out = new THREE.Box3()) {
    const r = this.rig.radius;
    out.min.set(this.pos.x - r, this.pos.y, this.pos.z - r);
    out.max.set(this.pos.x + r, this.pos.y + this.rig.height, this.pos.z + r);
    return out;
  }
}

// Shortest 4-way path between two cells inside an enclosure.
export function bfsPath(sx, sz, tx, tz, allowed, maxNodes = 2000) {
  const start = cellKey(sx, sz), goal = cellKey(tx, tz);
  if (start === goal) return [];
  const prev = new Map([[start, -1]]);
  const queue = [[sx, sz]];
  let head = 0;
  while (head < queue.length && head < maxNodes) {
    const [x, z] = queue[head++];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, k = cellKey(nx, nz);
      if (prev.has(k) || !allowed.has(k)) continue;
      prev.set(k, cellKey(x, z));
      if (k === goal) {
        const out = [];
        let c = k;
        while (c !== start) { out.push(c); c = prev.get(c); }
        return out.reverse().map((key) => [key % W, Math.floor(key / W)]);
      }
      queue.push([nx, nz]);
    }
  }
  return [];
}
