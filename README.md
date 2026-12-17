# Voxel Zoo

A first-person, block-building zoo game that runs in the browser. Build enclosures
one block at a time, buy animals, keep them happy, and lay paths so guests can
walk around and pay to see them.

All art is generated in code (pixel textures on a canvas, animals built from boxes),
so there are no image or sound assets.

## Run it

The game uses ES modules, so it needs to be served over HTTP rather than opened as a file.
From the repository folder:

```sh
python3 -m http.server 8000
# or: npx serve .
```

Then open <http://localhost:8000>. There is no build step and nothing to install; Three.js
is vendored in `vendor/three`.

## Controls

| Input | Action |
| --- | --- |
| WASD / mouse | Move and look |
| Space / Shift | Jump / run |
| F | Toggle flying (Space up, Shift down) |
| Left click | Remove the block you are looking at |
| Right click | Place the selected block, or the animal you bought |
| 1–0, mouse wheel | Pick a block from the hotbar |
| B | Open the animal shop |
| X | Sell the animal you are looking at (half price back) |
| Esc / H | Pause and show help |

## How the zoo works

- **Enclosures.** An animal is enclosed when it cannot walk out: any closed ring of fence,
  hedge, rock or other solid blocks works, and so does a ditch. Enclosures are checked
  automatically whenever you build.
- **Happiness** (0–100) comes from space per animal, the ground underfoot, water in or next
  to the enclosure, friends of the same species, and trees or rocks for species that like them.
  Look at an animal to see the breakdown and what it is missing. Prey animals are terrified
  if a lion shares their enclosure.
- **Guests** arrive at the entrance arch and wander along **path** blocks. They pay a ticket on
  arrival (higher with a better rating) and donate on the way out based on how happy the
  animals they saw were. More, happier, more exciting animals bring more guests.
- **Days** last two minutes. Animal upkeep is paid at the end of each day.
- The zoo saves to your browser automatically. "Start a new zoo" in the pause menu resets it.

## Animals

| Animal | Cost | Wants |
| --- | --- | --- |
| Capybara | $120 | Grass, water (swims), a friend |
| Penguin | $160 | Snow, water (swims), friends, rocks |
| Zebra | $220 | Grassland, water, a herd |
| Monkey | $260 | Grass, trees or hedges, a troop of friends |
| Lion | $420 | Sand, rocks, lots of room; scares prey |
| Giraffe | $460 | Grass, trees or hedges, room |
| Elephant | $650 | A big yard, water, trees |
| Dolphin | $700 | A big pool at least two blocks deep, a friend; lives only in water |

## Code layout

| File | What it does |
| --- | --- |
| `src/main.js` | Scene setup, input, game loop, economy, HUD, shop, save/load |
| `src/world.js` | Voxel storage, terrain generation, chunk meshing, ray casting |
| `src/blocks.js` | Block types, costs and the hotbar |
| `src/textures.js` | Procedural pixel-art texture atlas |
| `src/player.js` | First-person movement and collision |
| `src/zoo.js` | Species data, enclosure detection, happiness scoring |
| `src/animals.js` | Animal models, animation and wandering |
| `src/visitors.js` | Guests walking the paths |

In the browser console, `window.zoo` exposes the game state and helpers for testing.

## Credits

Built with [Three.js](https://threejs.org) (MIT license, see `vendor/three/LICENSE`).
