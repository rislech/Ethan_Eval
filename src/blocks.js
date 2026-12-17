import { T } from './textures.js';

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WATER: 5, PATH: 6, FENCE: 7,
  PLANK: 8, LEAVES: 9, LOG: 10, SNOW: 11, HEDGE: 12, GLASS: 13, BEDROCK: 14,
};

// kind: 'air' | 'opaque' | 'cutout' (alpha-tested) | 'water'
export const BLOCKS = [];

function def(id, name, kind, tiles, cost, extra = {}) {
  const t = typeof tiles === 'number' ? { top: tiles, side: tiles, bottom: tiles } : tiles;
  BLOCKS[id] = {
    id, name, kind, cost,
    tiles: t,
    icon: extra.icon ?? t.side,
    solid: kind === 'opaque' || kind === 'cutout',
    opaque: kind === 'opaque',
    ...extra,
  };
}

def(B.AIR, 'Air', 'air', 0, 0);
def(B.GRASS, 'Grass', 'opaque', { top: T.GRASS_TOP, side: T.GRASS_SIDE, bottom: T.DIRT }, 1, { icon: T.GRASS_TOP });
def(B.DIRT, 'Dirt', 'opaque', T.DIRT, 1);
def(B.STONE, 'Rock', 'opaque', T.STONE, 2);
def(B.SAND, 'Sand', 'opaque', T.SAND, 1);
def(B.WATER, 'Water', 'water', T.WATER, 3);
def(B.PATH, 'Path', 'opaque', { top: T.PATH, side: T.DIRT, bottom: T.DIRT }, 2, { icon: T.PATH });
def(B.FENCE, 'Fence', 'cutout', T.FENCE, 4);
def(B.PLANK, 'Planks', 'opaque', T.PLANK, 2);
def(B.LEAVES, 'Leaves', 'cutout', T.LEAVES, 1);
def(B.LOG, 'Log', 'opaque', { top: T.LOG_TOP, side: T.LOG_SIDE, bottom: T.LOG_TOP }, 3);
def(B.SNOW, 'Snow', 'opaque', T.SNOW, 2);
def(B.HEDGE, 'Hedge', 'opaque', T.HEDGE, 3);
def(B.GLASS, 'Glass', 'cutout', T.GLASS, 5);
def(B.BEDROCK, 'Bedrock', 'opaque', T.BEDROCK, 0);

// Order shown in the hotbar. Keys 1-9 and 0 pick the first ten; the mouse wheel reaches all.
export const HOTBAR = [
  B.FENCE, B.PATH, B.GRASS, B.WATER, B.SAND, B.SNOW, B.STONE, B.HEDGE,
  B.PLANK, B.GLASS, B.LOG, B.LEAVES, B.DIRT,
];

// Blocks that count as trees / rocks for animals that like them.
export const TREE_BLOCKS = new Set([B.LOG, B.LEAVES, B.HEDGE]);
export const ROCK_BLOCKS = new Set([B.STONE]);
