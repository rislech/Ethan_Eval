// Procedural pixel-art texture atlas. Every tile is generated in code,
// so the game ships with no image assets.
import * as THREE from 'three';

export const TILE = 16;
export const ATLAS_COLS = 4;

export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3,
  SAND: 4, WATER: 5, PATH: 6, FENCE: 7,
  PLANK: 8, LEAVES: 9, LOG_SIDE: 10, LOG_TOP: 11,
  SNOW: 12, HEDGE: 13, GLASS: 14, BEDROCK: 15,
};

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const vary = (c, r, amt) => {
  const k = 1 + (r() - 0.5) * amt;
  return [c[0] * k, c[1] * k, c[2] * k, 255];
};

const painters = {
  [T.GRASS_TOP]: (x, y, r) => (r() < 0.12 ? vary([130, 196, 92], r, 0.2) : vary([92, 164, 70], r, 0.25)),
  [T.GRASS_SIDE]: (x, y, r) => {
    const edge = 3 + ((x * 7 + 3) % 3 === 0 ? 1 : 0);
    return y < edge ? vary([92, 164, 70], r, 0.25) : vary([128, 92, 62], r, 0.3);
  },
  [T.DIRT]: (x, y, r) => vary([128, 92, 62], r, 0.3),
  [T.STONE]: (x, y, r) => {
    const blot = ((x >> 2) * 3 + (y >> 2) * 5) % 4 === 0;
    return vary(blot ? [112, 112, 118] : [136, 136, 140], r, 0.2);
  },
  [T.SAND]: (x, y, r) => vary([222, 206, 152], r, 0.12),
  [T.WATER]: (x, y, r) => ((x + y * 3) % 9 === 0 ? [120, 180, 235, 255] : vary([52, 112, 196], r, 0.12)),
  [T.PATH]: (x, y, r) => (r() < 0.18 ? vary([140, 124, 100], r, 0.2) : vary([190, 172, 138], r, 0.12)),
  [T.FENCE]: (x, y) => {
    const post = x === 1 || x === 2 || x === 13 || x === 14;
    const rail = y === 3 || y === 4 || y === 10 || y === 11;
    if (post) return [128, 90, 54, 255];
    if (rail) return y === 3 || y === 10 ? [168, 124, 80, 255] : [148, 106, 66, 255];
    return [0, 0, 0, 0];
  },
  [T.PLANK]: (x, y, r) => {
    const seam = y % 4 === 3 || (x === ((y >> 2) * 5 + 3) % 16);
    return vary(seam ? [130, 94, 58] : [186, 142, 92], r, 0.1);
  },
  [T.LEAVES]: (x, y, r) => (r() < 0.16 ? [0, 0, 0, 0] : vary([62, 132, 52], r, 0.35)),
  [T.LOG_SIDE]: (x, y, r) => vary(x % 4 === 0 ? [84, 60, 38] : [112, 82, 52], r, 0.15),
  [T.LOG_TOP]: (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 6.5) return vary([100, 74, 46], r, 0.15);
    return vary(Math.floor(d) % 2 ? [176, 136, 88] : [154, 116, 72], r, 0.08);
  },
  [T.SNOW]: (x, y, r) => vary([238, 244, 252], r, 0.06),
  [T.HEDGE]: (x, y, r) => (r() < 0.25 ? vary([36, 86, 34], r, 0.3) : vary([56, 116, 46], r, 0.3)),
  [T.GLASS]: (x, y) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    const shine = (x === y + 2 || x === y + 3) && x > 3 && x < 9;
    if (border) return [196, 226, 238, 255];
    if (shine) return [230, 246, 255, 255];
    return [0, 0, 0, 0];
  },
  [T.BEDROCK]: (x, y, r) => vary(r() < 0.4 ? [40, 40, 44] : [76, 76, 80], r, 0.2),
};

export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE * ATLAS_COLS;
  const ctx = canvas.getContext('2d');
  for (const [idxStr, fn] of Object.entries(painters)) {
    const idx = Number(idxStr);
    const r = rng(1234 + idx * 977);
    const img = ctx.createImageData(TILE, TILE);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const c = fn(x, y, r);
        const o = (y * TILE + x) * 4;
        img.data[o] = Math.max(0, Math.min(255, c[0]));
        img.data[o + 1] = Math.max(0, Math.min(255, c[1]));
        img.data[o + 2] = Math.max(0, Math.min(255, c[2]));
        img.data[o + 3] = c[3];
      }
    }
    ctx.putImageData(img, (idx % ATLAS_COLS) * TILE, Math.floor(idx / ATLAS_COLS) * TILE);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture };
}

// UV rectangle of a tile, inset slightly to avoid bleeding.
export function tileUV(idx) {
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  const e = 0.0015;
  const u0 = col / ATLAS_COLS + e;
  const u1 = (col + 1) / ATLAS_COLS - e;
  const v1 = 1 - row / ATLAS_COLS - e;
  const v0 = 1 - (row + 1) / ATLAS_COLS + e;
  return [u0, v0, u1, v1];
}

export function drawTileIcon(atlasCanvas, idx, target) {
  const ctx = target.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(
    atlasCanvas,
    (idx % ATLAS_COLS) * TILE, Math.floor(idx / ATLAS_COLS) * TILE, TILE, TILE,
    0, 0, target.width, target.height,
  );
}
