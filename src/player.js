import * as THREE from 'three';
import { B } from './blocks.js';
import { W, D } from './world.js';

const HALF = 0.3;
const HEIGHT = 1.8;
const EYE = 1.62;

export class Player {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.flying = false;
    this.keys = new Set();
  }

  spawnAt(x, y, z, yaw = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.15;
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0025;
    this.pitch -= dy * 0.0025;
    this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
  }

  eyePosition(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + EYE, this.pos.z);
  }

  lookDirection(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  inWater() {
    const x = Math.floor(this.pos.x), z = Math.floor(this.pos.z);
    return this.world.get(x, Math.floor(this.pos.y + 0.4), z) === B.WATER;
  }

  update(dt) {
    const k = this.keys;
    let fx = 0, fz = 0;
    if (k.has('KeyW')) fz -= 1;
    if (k.has('KeyS')) fz += 1;
    if (k.has('KeyA')) fx -= 1;
    if (k.has('KeyD')) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = fx * cos + fz * sin;
    const wz = -fx * sin + fz * cos;
    const swimming = this.inWater();

    if (this.flying) {
      const speed = k.has('ControlLeft') ? 22 : 11;
      this.vel.x = wx * speed;
      this.vel.z = wz * speed;
      this.vel.y = ((k.has('Space') ? 1 : 0) - (k.has('ShiftLeft') || k.has('KeyC') ? 1 : 0)) * speed * 0.8;
    } else {
      const speed = (k.has('ShiftLeft') ? 7.5 : 4.6) * (swimming ? 0.55 : 1);
      this.vel.x = wx * speed;
      this.vel.z = wz * speed;
      if (swimming) {
        this.vel.y -= 9 * dt;
        this.vel.y = Math.max(this.vel.y, -2.5);
        if (k.has('Space')) this.vel.y = 3.2;
      } else {
        this.vel.y -= 28 * dt;
        this.vel.y = Math.max(this.vel.y, -40);
        if (k.has('Space') && this.onGround) this.vel.y = 8.6;
      }
    }

    const steps = Math.max(1, Math.ceil((Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt) / 0.35));
    const sdt = dt / steps;
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      this.moveAxis(0, this.vel.x * sdt);
      this.moveAxis(2, this.vel.z * sdt);
      if (this.moveAxis(1, this.vel.y * sdt)) {
        if (this.vel.y < 0) this.onGround = true;
        this.vel.y = 0;
      }
    }

    this.pos.x = Math.max(HALF, Math.min(W - HALF, this.pos.x));
    this.pos.z = Math.max(HALF, Math.min(D - HALF, this.pos.z));
    if (this.pos.y < -10) this.pos.y = 40;

    this.camera.position.set(this.pos.x, this.pos.y + EYE, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  // Moves along one axis and pushes out of any solid block. Returns true on collision.
  moveAxis(axis, d) {
    if (d === 0) return false;
    const p = this.pos;
    if (axis === 0) p.x += d; else if (axis === 1) p.y += d; else p.z += d;
    const minX = p.x - HALF, maxX = p.x + HALF;
    const minY = p.y, maxY = p.y + HEIGHT;
    const minZ = p.z - HALF, maxZ = p.z + HALF;
    let hit = false;
    let best = d > 0 ? Infinity : -Infinity;
    for (let y = Math.floor(minY); y < Math.ceil(maxY); y++)
      for (let z = Math.floor(minZ); z < Math.ceil(maxZ); z++)
        for (let x = Math.floor(minX); x < Math.ceil(maxX); x++) {
          if (!this.world.isSolid(x, y, z)) continue;
          hit = true;
          const c = axis === 0 ? x : axis === 1 ? y : z;
          best = d > 0 ? Math.min(best, c) : Math.max(best, c);
        }
    if (!hit) return false;
    const eps = 1e-4;
    if (axis === 0) p.x = d > 0 ? best - HALF - eps : best + 1 + HALF + eps;
    else if (axis === 1) p.y = d > 0 ? best - HEIGHT - eps : best + 1 + eps;
    else p.z = d > 0 ? best - HALF - eps : best + 1 + HALF + eps;
    return true;
  }

  // Would a block at (x,y,z) overlap the player?
  overlapsBlock(x, y, z) {
    const p = this.pos;
    return p.x + HALF > x && p.x - HALF < x + 1 && p.y + HEIGHT > y && p.y < y + 1 && p.z + HALF > z && p.z - HALF < z + 1;
  }
}
