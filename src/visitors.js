// Guests who arrive at the gate, stroll along paths, look at animals and pay.
import * as THREE from 'three';
import { B } from './blocks.js';
import { ZOO, H } from './world.js';
import { cellKey } from './zoo.js';

const SHIRTS = [0xd9534f, 0x5bc0de, 0xf0ad4e, 0x5cb85c, 0x9b59b6, 0xe67e22, 0x34495e, 0xf06292];
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const PANTS = [0x2c3e50, 0x4a4a4a, 0x1f4e79, 0x6d4c41];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const geo = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
const m = (c) => { if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c })); return mats.get(c); };
function cube(parent, w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(geo, m(color));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// The level (feet y) of a walkable path cell, or -1.
// Scans down from the sky so paths under arches and roofs still count.
export function pathLevel(world, x, z) {
  for (let y = H - 3; y >= 0; y--) {
    if (world.get(x, y, z) !== B.PATH) continue;
    if (world.get(x, y + 1, z) !== B.AIR || world.isSolid(x, y + 2, z)) continue;
    return y + 1;
  }
  return -1;
}

function neighbors(world, x, z, level) {
  const out = [];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const l = pathLevel(world, x + dx, z + dz);
    if (l >= 0 && Math.abs(l - level) <= 1) out.push([x + dx, z + dz, l]);
  }
  return out;
}

export class Visitor {
  constructor(world) {
    this.world = world;
    const g = new THREE.Group();
    const scale = 0.82 + Math.random() * 0.2;
    g.scale.setScalar(scale);
    const shirt = pick(SHIRTS), skin = pick(SKINS), pants = pick(PANTS);
    this.legs = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.11, 0.7, 0);
      cube(pivot, 0.18, 0.7, 0.2, pants, 0, -0.35, 0);
      g.add(pivot);
      this.legs.push(pivot);
    }
    cube(g, 0.46, 0.6, 0.26, shirt, 0, 1.0, 0);
    cube(g, 0.12, 0.55, 0.14, skin, -0.3, 1.02, 0);
    cube(g, 0.12, 0.55, 0.14, skin, 0.3, 1.02, 0);
    cube(g, 0.36, 0.36, 0.34, skin, 0, 1.5, 0);
    cube(g, 0.38, 0.1, 0.36, pick([0x3b2a1a, 0x1a1a1a, 0xc8a165, 0x8b4513]), 0, 1.7, 0);
    cube(g, 0.05, 0.05, 0.02, 0x111111, -0.08, 1.53, 0.17);
    cube(g, 0.05, 0.05, 0.02, 0x111111, 0.08, 1.53, 0.17);
    this.group = g;

    const gx = ZOO.gate.x, gz = ZOO.gate.z;
    this.cx = gx; this.cz = gz;
    this.level = Math.max(0, pathLevel(world, gx, gz));
    this.pos = new THREE.Vector3(gx + 0.5, this.level, gz + 0.5);
    this.prev = null;
    this.target = null;
    this.heading = Math.PI;
    this.speed = 1.3 + Math.random() * 0.6;
    this.life = 70 + Math.random() * 70;
    this.leaving = false;
    this.route = [];
    this.done = false;
    this.seen = new Map();   // animal id -> happiness when first seen
    this.lookTimer = 0;
    this.pause = 0;
    this.anim = Math.random() * 5;
    g.position.copy(this.pos);
  }

  update(dt, animals) {
    this.anim += dt;
    this.life -= dt;
    if (this.life <= 0 && !this.leaving) {
      this.leaving = true;
      this.route = routeTo(this.world, this.cx, this.cz, ZOO.gate.x, ZOO.gate.z);
      if (this.route.length === 0 && (this.cx !== ZOO.gate.x || this.cz !== ZOO.gate.z)) this.life = -999;
    }
    if (this.life < -60) { this.done = true; return; }

    this.lookTimer -= dt;
    if (this.lookTimer <= 0) {
      this.lookTimer = 1;
      for (const a of animals) {
        if (this.seen.has(a.id)) continue;
        if (a.pos.distanceToSquared(this.pos) < 11 * 11) {
          this.seen.set(a.id, { score: a.happy.score, appeal: a.spec.appeal });
          if (!this.leaving) this.pause = 1.5 + Math.random() * 2;
        }
      }
    }

    let moving = false;
    if (this.pause > 0) {
      this.pause -= dt;
    } else {
      if (!this.target) this.chooseNext();
      if (this.target) {
        const [tx, tz, tl] = this.target;
        const gx = tx + 0.5, gz = tz + 0.5;
        const dx = gx - this.pos.x, dz = gz - this.pos.z;
        const dist = Math.hypot(dx, dz);
        const step = this.speed * dt;
        if (dist <= step) {
          this.pos.x = gx; this.pos.z = gz;
          this.prev = [this.cx, this.cz];
          this.cx = tx; this.cz = tz; this.level = tl;
          this.target = null;
          if (this.leaving && this.cx === ZOO.gate.x && this.cz === ZOO.gate.z) this.done = true;
        } else {
          this.pos.x += (dx / dist) * step;
          this.pos.z += (dz / dist) * step;
          this.heading = Math.atan2(dx, dz);
        }
        moving = true;
        this.pos.y += (tl - this.pos.y) * Math.min(1, dt * 8);
      }
    }
    if (!moving && this.seen.size) {
      // Turn toward the nearest animal while pausing.
      let best = null, bd = Infinity;
      for (const a of animals) { const d = a.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = a; } }
      if (best && bd < 144) this.heading = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    }
    const s = moving ? Math.sin(this.anim * 9) * 0.5 : 0;
    this.legs[0].rotation.x = s; this.legs[1].rotation.x = -s;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
  }

  chooseNext() {
    if (this.leaving) {
      if (this.route.length) {
        const [x, z] = this.route.shift();
        const l = pathLevel(this.world, x, z);
        if (l >= 0) this.target = [x, z, l];
        else this.route = routeTo(this.world, this.cx, this.cz, ZOO.gate.x, ZOO.gate.z);
      } else if (this.cx !== ZOO.gate.x || this.cz !== ZOO.gate.z) {
        this.route = routeTo(this.world, this.cx, this.cz, ZOO.gate.x, ZOO.gate.z);
        if (!this.route.length) this.done = true;
      } else {
        this.done = true;
      }
      return;
    }
    const opts = neighbors(this.world, this.cx, this.cz, this.level);
    if (!opts.length) { this.pause = 1; return; }
    let choices = opts;
    if (this.prev && opts.length > 1) choices = opts.filter(([x, z]) => x !== this.prev[0] || z !== this.prev[1]);
    // Prefer to keep walking straight.
    if (this.prev && Math.random() < 0.7) {
      const sx = this.cx * 2 - this.prev[0], sz = this.cz * 2 - this.prev[1];
      const straight = choices.find(([x, z]) => x === sx && z === sz);
      if (straight) { this.target = straight; return; }
    }
    this.target = pick(choices);
  }

  // What this guest pays in donations on the way out.
  donation() {
    let sum = 0;
    for (const { score, appeal } of this.seen.values()) sum += (score / 100) * appeal * 2.2;
    return Math.round(Math.min(sum, 40));
  }
}

function routeTo(world, sx, sz, tx, tz) {
  const start = cellKey(sx, sz), goal = cellKey(tx, tz);
  if (start === goal) return [];
  const prev = new Map([[start, null]]);
  const queue = [[sx, sz, pathLevel(world, sx, sz)]];
  let head = 0;
  while (head < queue.length && head < 6000) {
    const [x, z, l] = queue[head++];
    for (const n of neighbors(world, x, z, l)) {
      const k = cellKey(n[0], n[1]);
      if (prev.has(k)) continue;
      prev.set(k, [x, z]);
      if (k === goal) {
        const out = [[n[0], n[1]]];
        let c = [x, z];
        while (cellKey(c[0], c[1]) !== start) { out.push(c); c = prev.get(cellKey(c[0], c[1])); }
        return out.reverse();
      }
      queue.push(n);
    }
  }
  return [];
}
