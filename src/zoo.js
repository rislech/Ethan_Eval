// Enclosure detection and animal happiness rules.
import { B, BLOCKS, TREE_BLOCKS, ROCK_BLOCKS } from './blocks.js';
import { W, D } from './world.js';

export const SPECIES = {
  capybara: {
    id: 'capybara', name: 'Capybara', cost: 120, appeal: 1.0, upkeep: 4,
    space: 6, ground: { [B.GRASS]: 1, [B.DIRT]: 0.8, [B.SAND]: 0.6 },
    needsWater: true, social: true, likes: null, swimmer: true, prey: true, speed: 1.1,
    blurb: 'Calm and sociable. Loves grass and a pond to soak in.',
  },
  penguin: {
    id: 'penguin', name: 'Penguin', cost: 160, appeal: 1.4, upkeep: 5,
    space: 5, ground: { [B.SNOW]: 1, [B.STONE]: 0.6 },
    needsWater: true, social: true, likes: 'rocks', swimmer: true, prey: false, speed: 0.9,
    blurb: 'Needs snow, water and friends. Enjoys a few rocks.',
  },
  zebra: {
    id: 'zebra', name: 'Zebra', cost: 220, appeal: 1.5, upkeep: 6,
    space: 14, ground: { [B.GRASS]: 1, [B.DIRT]: 0.8, [B.SAND]: 0.7 },
    needsWater: true, social: true, likes: null, swimmer: false, prey: true, speed: 1.6,
    blurb: 'Herd animal. Wants open grassland and a water hole.',
  },
  monkey: {
    id: 'monkey', name: 'Monkey', cost: 260, appeal: 1.8, upkeep: 6,
    space: 8, ground: { [B.GRASS]: 1, [B.DIRT]: 0.8, [B.SAND]: 0.4 },
    needsWater: false, social: true, likes: 'trees', swimmer: false, prey: true, speed: 1.7,
    blurb: 'Playful troop animal. Loves trees to climb and friends to play with.',
  },
  lion: {
    id: 'lion', name: 'Lion', cost: 420, appeal: 2.6, upkeep: 12,
    space: 20, ground: { [B.SAND]: 1, [B.GRASS]: 0.8, [B.DIRT]: 0.7 },
    needsWater: true, social: false, likes: 'rocks', swimmer: false, predator: true, speed: 1.4,
    blurb: 'Star attraction. Sand, rocks and lots of room. Keep away from prey!',
  },
  giraffe: {
    id: 'giraffe', name: 'Giraffe', cost: 460, appeal: 2.4, upkeep: 11,
    space: 22, ground: { [B.GRASS]: 1, [B.SAND]: 0.8, [B.DIRT]: 0.7 },
    needsWater: true, social: false, likes: 'trees', swimmer: false, prey: true, speed: 1.2,
    blurb: 'Tall browser. Needs trees or hedges to nibble on.',
  },
  elephant: {
    id: 'elephant', name: 'Elephant', cost: 650, appeal: 3.2, upkeep: 16,
    space: 30, ground: { [B.DIRT]: 1, [B.GRASS]: 0.9, [B.SAND]: 0.9 },
    needsWater: true, social: false, likes: 'trees', swimmer: false, prey: false, speed: 0.9,
    blurb: 'Huge crowd-pleaser. Needs a big yard, water and trees.',
  },
  dolphin: {
    id: 'dolphin', name: 'Dolphin', cost: 700, appeal: 3.4, upkeep: 15,
    space: 24, ground: {},
    needsWater: true, social: true, likes: null, swimmer: true, aquatic: true, prey: false, speed: 2.2,
    blurb: 'Lives only in water. Dig a big pool at least two blocks deep and get it a friend.',
  },
};

const LIMIT = 900; // a flood fill bigger than this means the animal is not fenced in

export const cellKey = (x, z) => x + z * W;

// What occupies the cell (x, y, z) for an animal whose feet are at y.
// Returns 'land', 'swim' (water cell usable by swimmers), 'water' (water a non-swimmer won't enter) or null (wall).
function cellKind(world, x, y, z, swimmer) {
  const here = world.get(x, y, z);
  const head = world.get(x, y + 1, z);
  if (BLOCKS[head].solid) return null;
  if (here === B.WATER) return swimmer ? 'swim' : 'water';
  if (here !== B.AIR) return null;
  const floor = world.get(x, y - 1, z);
  if (floor === B.WATER) return swimmer ? 'swim' : 'water';
  if (BLOCKS[floor].solid) return 'land';
  return null; // a hole or drop acts like a moat
}

// Dolphins (aquatic) can only use water cells: dry land acts as a wall for them.
export function analyzeEnclosure(world, sx, sy, sz, spec) {
  const swimmer = spec.swimmer, aquatic = !!spec.aquatic;
  const usable = (k) => k === 'swim' || (k === 'land' && !aquatic);
  const cells = [];
  const set = new Set();
  const floor = {};
  let landCells = 0, waterCells = 0, deepCells = 0, trees = 0, rocks = 0, hasWater = false, escaped = false;
  const startKind = cellKind(world, sx, sy, sz, swimmer);
  if (!usable(startKind)) return null;
  const stack = [[sx, sz]];
  set.add(cellKey(sx, sz));
  const seenWall = new Set();
  while (stack.length) {
    const [x, z] = stack.pop();
    cells.push([x, z]);
    const kind = cellKind(world, x, sy, z, swimmer);
    if (kind === 'swim') {
      waterCells++; hasWater = true;
      if (waterDepth(world, x, sy, z) >= 2) deepCells++;
    }
    else {
      landCells++;
      const f = world.get(x, sy - 1, z);
      floor[f] = (floor[f] || 0) + 1;
    }
    if (cells.length > LIMIT) { escaped = true; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= D) { escaped = true; continue; }
      const k = cellKey(nx, nz);
      if (set.has(k)) continue;
      const nk = cellKind(world, nx, sy, nz, swimmer);
      if (usable(nk)) {
        set.add(k);
        stack.push([nx, nz]);
      } else if (!seenWall.has(k)) {
        seenWall.add(k);
        if (nk === 'water') hasWater = true;
        for (let dy = -1; dy <= 2; dy++) {
          const b = world.get(nx, sy + dy, nz);
          if (TREE_BLOCKS.has(b)) trees++;
          if (ROCK_BLOCKS.has(b) && dy >= 0) rocks++;
        }
      }
    }
  }
  return { cells, set, floor, landCells, waterCells, deepCells, area: cells.length, hasWater, trees, rocks, escaped, level: sy };
}

// How many water blocks are stacked under (and at) an animal's level.
function waterDepth(world, x, y, z) {
  let n = 0;
  for (let yy = y; yy >= 0 && n < 4; yy--) {
    const b = world.get(x, yy, z);
    if (b === B.WATER) n++;
    else if (b !== B.AIR || n > 0) break;
  }
  return n;
}

// Score 0..100 with a breakdown the player can read.
export function scoreHappiness(spec, enc, sameSpeciesCount, predatorNearby, crowdedBy) {
  if (!enc) return { score: 5, parts: [], issues: ['Stuck! Clear the space around it.'] };
  if (enc.escaped) return { score: 10, parts: [], issues: ['Not fenced in! Build a closed fence around it.'] };
  const parts = [];
  const issues = [];

  const areaEach = enc.area / Math.max(1, crowdedBy);
  const space = Math.min(1, areaEach / spec.space);
  parts.push(['Space', Math.round(space * 30), 30]);
  if (space < 1) issues.push(`Needs ${spec.space} blocks of room each (has ${Math.floor(areaEach)}).`);

  if (spec.aquatic) {
    const deep = enc.area ? enc.deepCells / enc.area : 0;
    parts.push(['Deep water', Math.round(deep * 25), 25]);
    if (deep < 0.7) issues.push('Wants water at least two blocks deep.');
  } else {
    let terrain = 0;
    if (enc.landCells > 0) {
      let sum = 0;
      for (const [id, n] of Object.entries(enc.floor)) sum += (spec.ground[id] || 0) * n;
      terrain = sum / enc.landCells;
    }
    parts.push(['Terrain', Math.round(terrain * 25), 25]);
    if (terrain < 0.7) {
      const fav = Object.entries(spec.ground).sort((a, b) => b[1] - a[1])[0][0];
      issues.push(`Prefers ${BLOCKS[fav].name.toLowerCase()} underfoot.`);
    }
  }

  const water = !spec.needsWater || enc.hasWater ? 1 : 0;
  parts.push(['Water', water * 15, 15]);
  if (!water) issues.push('Needs water in or beside the enclosure.');

  let likes = 1;
  if (spec.likes === 'trees') likes = Math.min(1, enc.trees / 3);
  if (spec.likes === 'rocks') likes = Math.min(1, enc.rocks / 3);
  parts.push([spec.likes === 'trees' ? 'Trees' : spec.likes === 'rocks' ? 'Rocks' : 'Comfort', Math.round(likes * 10), 10]);
  if (likes < 1) issues.push(`Would like a few ${spec.likes === 'trees' ? 'trees or hedges' : 'rocks'} nearby.`);

  const social = !spec.social ? 1 : sameSpeciesCount >= 2 ? 1 : 0.3;
  parts.push(['Company', Math.round(social * 20), 20]);
  if (social < 1) issues.push(`Lonely. ${spec.name}s like at least one friend.`);

  let score = parts.reduce((s, p) => s + p[1], 0);
  if (predatorNearby) {
    score -= 45;
    issues.unshift('Terrified! A predator shares its enclosure.');
  }
  return { score: Math.max(0, Math.min(100, Math.round(score))), parts, issues };
}
