import * as THREE from 'three';
import { B, BLOCKS } from './blocks.js';
import { tileUV } from './textures.js';

export const W = 96;   // x size
export const H = 32;   // y size
export const D = 96;   // z size
export const CHUNK = 16;
export const GROUND = 8; // y of the top block of the flat zoo land

export const ZOO = {
  center: { x: 48, z: 48 },
  gate: { x: 47, z: 78 },              // visitors arrive on this path cell
  spawn: { x: 48.5, y: GROUND + 1, z: 72.5 },
};

export class World {
  constructor() {
    this.data = new Uint8Array(W * H * D);
    this.version = 0;
    this.dirtyChunks = new Set();
  }

  inBounds(x, y, z) {
    return x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
  }

  get(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (!this.inBounds(x, y, z)) return B.AIR;
    return this.data[(y * D + z) * W + x];
  }

  set(x, y, z, v) {
    if (!this.inBounds(x, y, z)) return false;
    const i = (y * D + z) * W + x;
    if (this.data[i] === v) return false;
    this.data[i] = v;
    this.version++;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    this.dirtyChunks.add(cx + ',' + cz);
    if (x % CHUNK === 0 && cx > 0) this.dirtyChunks.add((cx - 1) + ',' + cz);
    if (x % CHUNK === CHUNK - 1) this.dirtyChunks.add((cx + 1) + ',' + cz);
    if (z % CHUNK === 0 && cz > 0) this.dirtyChunks.add(cx + ',' + (cz - 1));
    if (z % CHUNK === CHUNK - 1) this.dirtyChunks.add(cx + ',' + (cz + 1));
    return true;
  }

  isSolid(x, y, z) { return BLOCKS[this.get(x, y, z)].solid; }

  topSolid(x, z) {
    for (let y = H - 1; y >= 0; y--) if (BLOCKS[this.get(x, y, z)].solid) return y;
    return -1;
  }

  markAllDirty() {
    for (let cx = 0; cx < W / CHUNK; cx++)
      for (let cz = 0; cz < D / CHUNK; cz++) this.dirtyChunks.add(cx + ',' + cz);
    this.version++;
  }

  generate(seed = 7) {
    const noise = makeNoise(seed);
    const { x: cx, z: cz } = ZOO.center;
    const heights = new Int32Array(W * D);
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
        let h = GROUND;
        if (d > 34) {
          const n = noise(x / 14, z / 14) * 0.7 + noise(x / 5, z / 5) * 0.3;
          h = GROUND + Math.floor(((d - 34) / 14) * (2 + n * 9));
        }
        heights[z * W + x] = Math.min(H - 8, h);
      }
    }
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const h = heights[z * W + x];
        for (let y = 0; y <= h; y++) {
          let b = B.STONE;
          if (y === 0) b = B.BEDROCK;
          else if (y === h) b = h >= GROUND + 7 ? B.SNOW : B.GRASS;
          else if (y >= h - 3) b = B.DIRT;
          this.data[(y * D + z) * W + x] = b;
        }
      }
    }

    // A natural pond on the east side of the flat land.
    this.carvePond(cx + 22, cz - 16, 4.2);

    // Trees on the hills and around the edge of the flat land.
    const r = mulberry(seed * 31 + 5);
    for (let i = 0; i < 260; i++) {
      const x = 2 + Math.floor(r() * (W - 4));
      const z = 2 + Math.floor(r() * (D - 4));
      const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
      if (d < 31) continue;
      if (Math.abs(x - ZOO.gate.x) < 5 && z > cz + 25) continue; // keep the entrance clear
      const y = this.topSolid(x, z);
      if (this.get(x, y, z) !== B.GRASS) continue;
      this.plantTree(x, y + 1, z, 3 + Math.floor(r() * 3));
    }

    this.buildEntrance();
    this.buildStarterEnclosure();
    this.markAllDirty();
  }

  carvePond(px, pz, radius) {
    for (let z = Math.floor(pz - radius - 2); z <= pz + radius + 2; z++) {
      for (let x = Math.floor(px - radius - 2); x <= px + radius + 2; x++) {
        const d = Math.hypot(x - px, z - pz);
        if (d <= radius) {
          this.rawSet(x, GROUND, z, B.WATER);
          this.rawSet(x, GROUND - 1, z, d < radius - 1.5 ? B.WATER : B.SAND);
          this.rawSet(x, GROUND - 2, z, B.SAND);
        } else if (d <= radius + 1.2) {
          this.rawSet(x, GROUND, z, B.SAND);
        }
      }
    }
  }

  plantTree(x, y, z, height) {
    for (let i = 0; i < height; i++) this.rawSet(x, y + i, z, B.LOG);
    const top = y + height;
    for (let dy = -2; dy <= 1; dy++) {
      const rad = dy >= 0 ? 1 : 2;
      for (let dz = -rad; dz <= rad; dz++)
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && dy !== -1) continue;
          if (this.get(x + dx, top + dy, z + dz) === B.AIR) this.rawSet(x + dx, top + dy, z + dz, B.LEAVES);
        }
    }
  }

  buildEntrance() {
    const gx = ZOO.gate.x, gz = ZOO.gate.z;
    // Main path from the gate north to a small plaza.
    for (let z = 56; z <= gz; z++) {
      this.rawSet(gx, GROUND, z, B.PATH);
      this.rawSet(gx + 1, GROUND, z, B.PATH);
    }
    for (let z = 56; z <= 62; z++) for (let x = 44; x <= 51; x++) this.rawSet(x, GROUND, z, B.PATH);
    // Entrance arch.
    for (let y = GROUND + 1; y <= GROUND + 4; y++) {
      this.rawSet(gx - 2, y, gz, B.LOG);
      this.rawSet(gx + 3, y, gz, B.LOG);
    }
    for (let x = gx - 2; x <= gx + 3; x++) this.rawSet(x, GROUND + 5, gz, B.PLANK);
    for (let x = gx - 1; x <= gx + 2; x++) this.rawSet(x, GROUND + 6, gz, B.LEAVES);
  }

  // A small ready-made enclosure next to the plaza so new players see how it works.
  buildStarterEnclosure() {
    const x0 = 52, x1 = 59, z0 = 55, z1 = 63;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        if (edge) this.rawSet(x, GROUND + 1, z, B.FENCE);
      }
    for (let z = 57; z <= 58; z++) for (let x = 56; x <= 57; x++) this.rawSet(x, GROUND, z, B.WATER);
  }

  rawSet(x, y, z, v) {
    if (this.inBounds(x, y, z)) this.data[(y * D + z) * W + x] = v;
  }

  // ---- Persistence (run-length encoding) ----
  serialize() {
    const out = [];
    const d = this.data;
    let i = 0;
    while (i < d.length) {
      const v = d[i];
      let n = 1;
      while (i + n < d.length && d[i + n] === v && n < 255) n++;
      out.push(v, n);
      i += n;
    }
    const bytes = Uint8Array.from(out);
    let bin = '';
    for (let j = 0; j < bytes.length; j += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(j, j + 0x8000));
    return btoa(bin);
  }

  deserialize(str) {
    const bin = atob(str);
    let p = 0;
    for (let j = 0; j + 1 < bin.length; j += 2) {
      const v = bin.charCodeAt(j), n = bin.charCodeAt(j + 1);
      this.data.fill(v, p, p + n);
      p += n;
    }
    this.markAllDirty();
  }
}

// ---------- Meshing ----------
// Corners are listed bottom-left, bottom-right, top-right, top-left as seen from outside.
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tile: 'side' },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tile: 'side' },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tile: 'top' },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tile: 'bottom' },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tile: 'side' },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tile: 'side' },
];
const FACE_SHADE = [0.82, 0.82, 1.0, 0.55, 0.9, 0.9];

function shouldDrawFace(self, other) {
  const a = BLOCKS[self], b = BLOCKS[other];
  if (a.kind === 'water') return b.kind === 'air' || (b.kind === 'cutout');
  if (b.opaque) return false;
  if (a.kind === 'cutout' && other === self) return false;
  return true;
}

function buildChunkGeometry(world, cx, cz) {
  const solid = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const water = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  for (let y = 0; y < H; y++) {
    for (let z = z0; z < z0 + CHUNK; z++) {
      for (let x = x0; x < x0 + CHUNK; x++) {
        const id = world.get(x, y, z);
        if (id === B.AIR) continue;
        const blk = BLOCKS[id];
        const target = blk.kind === 'water' ? water : solid;
        const waterTop = blk.kind === 'water' && world.get(x, y + 1, z) !== B.WATER;
        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nb = world.get(x + face.n[0], y + face.n[1], z + face.n[2]);
          if (!shouldDrawFace(id, nb)) continue;
          const [u0, v0, u1, v1] = tileUV(blk.tiles[face.tile]);
          const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          const base = target.pos.length / 3;
          const s = FACE_SHADE[f];
          for (let k = 0; k < 4; k++) {
            const c = face.c[k];
            let cy = c[1];
            if (waterTop && cy === 1) cy = 0.88;
            target.pos.push(x + c[0], y + cy, z + c[2]);
            target.nor.push(face.n[0], face.n[1], face.n[2]);
            target.uv.push(uvs[k][0], uvs[k][1]);
            target.col.push(s, s, s);
          }
          target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }
  return { solid: toGeometry(solid), water: toGeometry(water) };
}

function toGeometry(g) {
  if (g.idx.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3));
  geo.setIndex(g.idx);
  geo.computeBoundingSphere();
  return geo;
}

export class WorldRenderer {
  constructor(world, scene, texture) {
    this.world = world;
    this.scene = scene;
    this.meshes = new Map();
    this.solidMat = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5, vertexColors: true });
    this.waterMat = new THREE.MeshLambertMaterial({
      map: texture, transparent: true, opacity: 0.72, depthWrite: false, vertexColors: true, side: THREE.DoubleSide,
    });
  }

  update() {
    if (this.world.dirtyChunks.size === 0) return;
    for (const key of this.world.dirtyChunks) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx >= W / CHUNK || cz >= D / CHUNK) continue;
      const old = this.meshes.get(key);
      if (old) {
        for (const m of old) { this.scene.remove(m); m.geometry.dispose(); }
      }
      const geo = buildChunkGeometry(this.world, cx, cz);
      const list = [];
      if (geo.solid) list.push(new THREE.Mesh(geo.solid, this.solidMat));
      if (geo.water) {
        const m = new THREE.Mesh(geo.water, this.waterMat);
        m.renderOrder = 1;
        list.push(m);
      }
      for (const m of list) this.scene.add(m);
      this.meshes.set(key, list);
    }
    this.world.dirtyChunks.clear();
  }
}

// ---------- Raycasting (voxel DDA) ----------
export function raycast(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
  const stepX = Math.sign(dir.x), stepY = Math.sign(dir.y), stepZ = Math.sign(dir.z);
  const tDeltaX = stepX ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = stepY ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = stepZ ? Math.abs(1 / dir.z) : Infinity;
  let tMaxX = stepX > 0 ? (x + 1 - origin.x) * tDeltaX : stepX < 0 ? (origin.x - x) * tDeltaX : Infinity;
  let tMaxY = stepY > 0 ? (y + 1 - origin.y) * tDeltaY : stepY < 0 ? (origin.y - y) * tDeltaY : Infinity;
  let tMaxZ = stepZ > 0 ? (z + 1 - origin.z) * tDeltaZ : stepZ < 0 ? (origin.z - z) * tDeltaZ : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  while (t <= maxDist) {
    const id = world.get(x, y, z);
    if (id !== B.AIR && world.inBounds(x, y, z)) return { x, y, z, id, nx, ny, nz, dist: t };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}

// ---------- Small noise helpers ----------
function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed) {
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = smooth(x - xi), yf = smooth(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
