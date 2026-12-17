import * as THREE from 'three';
import { B, BLOCKS, HOTBAR } from './blocks.js';
import { createAtlas, drawTileIcon } from './textures.js';
import { World, WorldRenderer, raycast, ZOO, H, GROUND } from './world.js';
import { Player } from './player.js';
import { Animal, buildModel } from './animals.js';
import { SPECIES, analyzeEnclosure, scoreHappiness, cellKey } from './zoo.js';
import { Visitor } from './visitors.js';

const SAVE_KEY = 'voxel-zoo-save-v1';
const DAY_LENGTH = 120; // seconds
const START_MONEY = 1500;
const REACH = 7;

// ---------- Three.js setup ----------
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color(0x9fd3ff);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 45, 115);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 300);
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6a7a50, 1.6));
const sun = new THREE.DirectionalLight(0xfff4e0, 1.6);
sun.position.set(0.6, 1, 0.35);
scene.add(sun);

const { canvas: atlasCanvas, texture: atlasTexture } = createAtlas();
const world = new World();
const worldRenderer = new WorldRenderer(world, scene, atlasTexture);
const player = new Player(world, camera);

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.6 }),
);
scene.add(highlight);
const ghost = new THREE.Mesh(
  new THREE.BoxGeometry(0.9, 0.06, 0.9),
  new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.7 }),
);
scene.add(ghost);

// ---------- Game state ----------
const state = {
  money: START_MONEY,
  time: 0,
  slot: 0,
  placing: null,        // species id while placing an animal
  animals: [],
  visitors: [],
  spawnTimer: 3,
  rating: 0,
  attraction: 0,
  day: { tickets: 0, donations: 0, guests: 0 },
  analyzedVersion: -1,
  analyzeTimer: 0,
  paused: true,
  hoverAnimal: null,
  target: null,
};

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const ui = {
  money: $('money'), day: $('day'), rating: $('rating'), guests: $('guests'), animals: $('animals'),
  dayfill: $('dayfill'), mode: $('mode'), tooltip: $('tooltip'), log: $('log'), hotbar: $('hotbar'),
  menu: $('menu'), shop: $('shop'), shopcards: $('shopcards'),
};

function log(text, kind = '') {
  const el = document.createElement('div');
  el.className = 'msg ' + kind;
  el.textContent = text;
  ui.log.prepend(el);
  while (ui.log.children.length > 6) ui.log.lastChild.remove();
  setTimeout(() => el.classList.add('fade'), 4500);
  setTimeout(() => el.remove(), 5200);
}

const slotEls = [];
HOTBAR.forEach((id, i) => {
  const blk = BLOCKS[id];
  const el = document.createElement('div');
  el.className = 'slot';
  const icon = document.createElement('canvas');
  icon.width = icon.height = 32;
  drawTileIcon(atlasCanvas, blk.icon, icon);
  el.innerHTML = `<span class="key">${i < 10 ? (i + 1) % 10 : ''}</span>`;
  el.appendChild(icon);
  const price = document.createElement('span');
  price.className = 'price';
  price.textContent = `${blk.name} $${blk.cost}`;
  el.appendChild(price);
  el.title = blk.name;
  ui.hotbar.appendChild(el);
  slotEls.push(el);
});

function selectSlot(i) {
  state.slot = (i + HOTBAR.length) % HOTBAR.length;
  state.placing = null;
  slotEls.forEach((el, j) => el.classList.toggle('active', j === state.slot));
  updateMode();
}

function updateMode() {
  if (state.placing) {
    const s = SPECIES[state.placing];
    ui.mode.textContent = `Placing ${s.name} ($${s.cost}): right-click inside an enclosure. Press a number key to go back to blocks.`;
    ui.mode.className = 'animal';
  } else {
    const b = BLOCKS[HOTBAR[state.slot]];
    ui.mode.textContent = `${b.name}  ·  $${b.cost} per block`;
    ui.mode.className = '';
  }
}

function fmtMoney(n) { return (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString(); }

function updateHud() {
  ui.money.textContent = fmtMoney(state.money);
  ui.money.classList.toggle('neg', state.money < 0);
  ui.day.textContent = Math.floor(state.time / DAY_LENGTH) + 1;
  const full = Math.round(state.rating);
  ui.rating.textContent = '★'.repeat(full) + '☆'.repeat(5 - full);
  ui.rating.title = state.rating.toFixed(1) + ' / 5';
  ui.guests.textContent = state.visitors.length;
  const loose = state.animals.filter((a) => !a.enc || a.enc.escaped).length;
  ui.animals.textContent = state.animals.length + (loose ? ` (${loose}!)` : '');
  ui.dayfill.style.width = ((state.time % DAY_LENGTH) / DAY_LENGTH) * 100 + '%';
}

function happyColor(s) { return s >= 70 ? '#6fdc6f' : s >= 40 ? '#ffd54a' : '#ff6b6b'; }

function showTooltip(a) {
  if (!a) { ui.tooltip.classList.add('hidden'); return; }
  const h = a.happy;
  const parts = h.parts.map(([n, v, m]) => `<span>${n}</span><span>${v}/${m}</span>`).join('');
  const issues = h.issues.slice(0, 4).map((t) => `<li>${t}</li>`).join('');
  ui.tooltip.innerHTML = `
    <h3><span>${a.spec.name}</span><span style="color:${happyColor(h.score)}">${h.score}%</span></h3>
    <div class="bar"><div style="width:${h.score}%;background:${happyColor(h.score)}"></div></div>
    <div class="parts">${parts}</div>
    ${issues ? `<ul>${issues}</ul>` : '<div style="margin-top:6px;color:#9be59b">Happy and healthy!</div>'}
    <div class="sell">Press X to sell for ${fmtMoney(Math.round(a.spec.cost / 2))}</div>`;
  ui.tooltip.classList.remove('hidden');
}

// ---------- Shop ----------
let shopBuilt = false;
function buildShop() {
  if (shopBuilt) return;
  shopBuilt = true;
  const pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  pr.setSize(240, 150);
  const ps = new THREE.Scene();
  ps.add(new THREE.HemisphereLight(0xffffff, 0x777766, 2));
  const dl = new THREE.DirectionalLight(0xffffff, 1.5); dl.position.set(1, 2, 2); ps.add(dl);
  const pc = new THREE.PerspectiveCamera(35, 240 / 150, 0.1, 50);
  for (const spec of Object.values(SPECIES)) {
    const { group, rig } = buildModel(spec.id);
    group.rotation.y = 0.7;
    ps.add(group);
    const h = rig.height;
    const dist = 1.6 + h * 1.25;
    pc.position.set(dist * 0.55, h * 0.75 + 0.4, dist);
    pc.lookAt(0, h * 0.45, 0);
    pr.render(ps, pc);
    ps.remove(group);

    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.species = spec.id;
    const img = document.createElement('canvas');
    img.width = 240; img.height = 150;
    img.getContext('2d').drawImage(pr.domElement, 0, 0);
    card.appendChild(img);
    const needs = [
      Object.entries(spec.ground).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id).map((id) => BLOCKS[id].name).join(' / '),
      `${spec.space}+ blocks each`,
      spec.needsWater ? 'water' : null,
      spec.social ? 'friends' : null,
      spec.likes,
    ].filter(Boolean).join(' · ');
    card.insertAdjacentHTML('beforeend', `
      <div class="row"><span class="name">${spec.name}</span><span class="cost">$${spec.cost}</span></div>
      <div class="blurb">${spec.blurb}</div>
      <div class="needs">Needs: ${needs}</div>`);
    card.addEventListener('click', () => {
      if (state.money < spec.cost) { log(`Not enough money for a ${spec.name}.`, 'bad'); return; }
      state.placing = spec.id;
      slotEls.forEach((el) => el.classList.remove('active'));
      updateMode();
      closeShop();
      lockPointer();
    });
    ui.shopcards.appendChild(card);
  }
  pr.dispose();
}

function refreshShop() {
  for (const card of ui.shopcards.children) {
    card.classList.toggle('locked', state.money < SPECIES[card.dataset.species].cost);
  }
}

let shopOpen = false;
function openShop() {
  shopOpen = true;
  buildShop();
  refreshShop();
  ui.shop.classList.remove('hidden');
  ui.menu.classList.add('hidden');
  state.paused = true;
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeShop() {
  shopOpen = false;
  ui.shop.classList.add('hidden');
}

// ---------- Pointer lock & menu ----------
function lockPointer() {
  const req = renderer.domElement.requestPointerLock?.();
  if (req && req.catch) req.catch(() => {});
}
function showMenu() {
  ui.menu.classList.remove('hidden');
  state.paused = true;
  player.keys.clear();
}
$('play').addEventListener('click', () => {
  ui.menu.classList.add('hidden');
  state.paused = false;
  lockPointer();
});
const newBtn = $('newgame');
newBtn.addEventListener('click', () => {
  if (!newBtn.classList.contains('armed')) {
    newBtn.classList.add('armed');
    newBtn.textContent = 'Click again to erase your zoo';
    setTimeout(() => { newBtn.classList.remove('armed'); newBtn.textContent = 'Start a new zoo'; }, 3000);
    return;
  }
  localStorage.removeItem(SAVE_KEY);
  newGame();
  newBtn.classList.remove('armed');
  newBtn.textContent = 'Start a new zoo';
  log('A fresh patch of land awaits. Good luck!', 'good');
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === renderer.domElement) {
    ui.menu.classList.add('hidden');
    state.paused = false;
  } else if (!shopOpen) {
    showMenu();
  }
});
renderer.domElement.addEventListener('click', () => {
  if (!document.pointerLockElement && !shopOpen) lockPointer();
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === renderer.domElement) player.look(e.movementX, e.movementY);
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (e.button === 0) breakTarget();
  else if (e.button === 2) useTarget();
});
document.addEventListener('wheel', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  selectSlot(state.slot + Math.sign(e.deltaY));
});
document.addEventListener('keydown', (e) => {
  if (shopOpen) {
    if (e.code === 'Escape' || e.code === 'KeyB') { closeShop(); showMenu(); }
    return;
  }
  if (state.paused) return;
  player.keys.add(e.code);
  if (e.code.startsWith('Digit')) {
    const n = Number(e.code.slice(5));
    selectSlot(n === 0 ? 9 : n - 1);
  } else if (e.code === 'KeyB') openShop();
  else if (e.code === 'KeyF') { player.flying = !player.flying; log(player.flying ? 'Flying on (Space up, Shift down).' : 'Flying off.'); }
  else if (e.code === 'KeyX') sellHovered();
  else if (e.code === 'KeyH') { if (document.pointerLockElement) document.exitPointerLock(); else showMenu(); }
  if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
});
document.addEventListener('keyup', (e) => player.keys.delete(e.code));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Building ----------
const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _ray = new THREE.Ray(), _box = new THREE.Box3(), _hit = new THREE.Vector3();

function updateTarget() {
  player.eyePosition(_eye);
  player.lookDirection(_dir);
  const hit = raycast(world, _eye, _dir, REACH);
  _ray.set(_eye, _dir);
  let best = null, bestD = hit ? hit.dist : REACH;
  for (const a of state.animals) {
    if (_ray.intersectBox(a.hitBox(_box), _hit)) {
      const d = _hit.distanceTo(_eye);
      if (d < bestD + 0.3) { best = a; bestD = d; }
    }
  }
  state.target = hit;
  state.hoverAnimal = best;
}

function placeCellFor(hit, blockId) {
  if (hit.id === B.WATER && blockId !== B.WATER) return [hit.x, hit.y, hit.z];
  return [hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz];
}

function breakTarget() {
  const t = state.target;
  if (!t || state.hoverAnimal) return;
  removeBlock(t.x, t.y, t.z);
}

function removeBlock(x, y, z) {
  const id = world.get(x, y, z);
  if (id === B.AIR || id === B.BEDROCK || y <= 0) return false;
  world.set(x, y, z, B.AIR);
  return true;
}

function useTarget() {
  const t = state.target;
  if (!t) return;
  if (state.placing) {
    const [x, y, z] = [t.x + t.nx, t.y + t.ny, t.z + t.nz];
    const spot = t.id === B.WATER && t.ny === 1 ? [t.x, t.y, t.z] : [x, y, z];
    buyAnimal(state.placing, ...spot);
    return;
  }
  const id = HOTBAR[state.slot];
  placeBlock(...placeCellFor(t, id), id);
}

function placeBlock(x, y, z, id) {
  if (!world.inBounds(x, y, z) || y >= H - 1) return false;
  const cur = world.get(x, y, z);
  if (cur !== B.AIR && !(cur === B.WATER && id !== B.WATER)) return false;
  const cost = BLOCKS[id].cost;
  if (state.money < cost) { log(`Not enough money for ${BLOCKS[id].name}.`, 'bad'); return false; }
  if (BLOCKS[id].solid) {
    if (player.overlapsBlock(x, y, z)) return false;
    for (const a of state.animals) {
      if (a.cellX === x && a.cellZ === z && y >= a.level && y < a.level + Math.ceil(a.rig.height)) {
        log('An animal is standing there.', 'bad');
        return false;
      }
    }
  }
  world.set(x, y, z, id);
  state.money -= cost;
  return true;
}

function buyAnimal(speciesId, x, y, z) {
  const spec = SPECIES[speciesId];
  if (state.money < spec.cost) { log(`Not enough money for a ${spec.name}.`, 'bad'); state.placing = null; selectSlot(state.slot); return null; }
  const enc = analyzeEnclosure(world, x, y, z, spec);
  if (!enc) { log(spec.aquatic ? `A ${spec.name} has to go in water.` : `A ${spec.name} can't stand there.`, 'bad'); return null; }
  const a = new Animal(speciesId, x, y, z);
  a.enc = enc;
  state.animals.push(a);
  scene.add(a.group);
  state.money -= spec.cost;
  state.analyzedVersion = -1;
  log(`Welcome, ${spec.name}! ${enc.escaped ? 'It is not fenced in yet!' : ''}`, enc.escaped ? 'bad' : 'good');
  if (state.money < spec.cost) { state.placing = null; selectSlot(state.slot); }
  return a;
}

function removeAnimal(a) {
  scene.remove(a.group);
  state.animals = state.animals.filter((o) => o !== a);
  state.analyzedVersion = -1;
}

function sellHovered() {
  const a = state.hoverAnimal;
  if (!a) return;
  const refund = Math.round(a.spec.cost / 2);
  state.money += refund;
  removeAnimal(a);
  log(`Sold a ${a.spec.name} for ${fmtMoney(refund)}.`);
}

// ---------- Simulation ----------
function settleAnimal(a) {
  const x = a.cellX, z = a.cellZ;
  for (let y = H - 1; y >= 0; y--) {
    if (world.get(x, y, z) !== B.AIR) { a.level = y + 1; return; }
  }
}

function analyzeAnimals() {
  for (const a of state.animals) {
    let enc = analyzeEnclosure(world, a.cellX, a.level, a.cellZ, a.spec);
    if (!enc) {
      settleAnimal(a);
      enc = analyzeEnclosure(world, a.cellX, a.level, a.cellZ, a.spec);
    }
    a.enc = enc;
  }
  for (const a of state.animals) {
    let same = 0, total = 0, predator = false;
    if (a.enc && !a.enc.escaped) {
      for (const b of state.animals) {
        if (b.level !== a.level || !a.enc.set.has(cellKey(b.cellX, b.cellZ))) continue;
        total++;
        if (b.spec.id === a.spec.id) same++;
        if (b.spec.predator && b.spec.id !== a.spec.id && a.spec.prey) predator = true;
      }
    }
    const before = a.happy.score;
    a.happy = scoreHappiness(a.spec, a.enc, same, predator, Math.max(1, total));
    if (a.enc && a.enc.escaped && before > 10) log(`A ${a.spec.name} is not fenced in!`, 'bad');
  }
  // Zoo rating and how strongly it pulls in guests.
  if (state.animals.length === 0) { state.rating = 0; state.attraction = 0; return; }
  const avg = state.animals.reduce((s, a) => s + a.happy.score, 0) / state.animals.length;
  const variety = new Set(state.animals.map((a) => a.spec.id)).size;
  const loose = state.animals.filter((a) => !a.enc || a.enc.escaped).length;
  state.rating = Math.max(0, Math.min(5, (avg / 100) * 3.5 + (Math.min(variety, 6) / 6) * 1.5 - loose * 0.5));
  state.attraction = state.animals.reduce((s, a) => s + (a.happy.score / 100) * a.spec.appeal, 0);
}

function tick(dt) {
  const prevDay = Math.floor(state.time / DAY_LENGTH);
  state.time += dt;
  if (Math.floor(state.time / DAY_LENGTH) !== prevDay) endOfDay(prevDay + 1);

  // Re-check enclosures every 2 s, or soon after the world changes.
  state.analyzeTimer -= dt;
  state.sinceAnalyze = (state.sinceAnalyze || 0) + dt;
  if ((state.analyzedVersion !== world.version && state.sinceAnalyze > 0.25) || state.analyzeTimer <= 0) {
    analyzeAnimals();
    state.analyzedVersion = world.version;
    state.analyzeTimer = 2;
    state.sinceAnalyze = 0;
  }
  for (const a of state.animals) a.update(dt, world);

  // Guests
  if (state.animals.length) {
    state.spawnTimer -= dt;
    const cap = Math.min(60, 8 + Math.round(state.attraction * 5));
    if (state.spawnTimer <= 0) {
      state.spawnTimer = Math.max(1.2, Math.min(25, 12 / (0.3 + state.attraction)));
      if (state.visitors.length < cap) spawnVisitor();
    }
  }
  for (const v of state.visitors) v.update(dt, state.animals);
  const leaving = state.visitors.filter((v) => v.done);
  for (const v of leaving) {
    const tip = v.donation();
    state.money += tip;
    state.day.donations += tip;
    scene.remove(v.group);
  }
  if (leaving.length) state.visitors = state.visitors.filter((v) => !v.done);
}

function ticketPrice() { return 6 + Math.round(state.rating * 2); }

function spawnVisitor() {
  const v = new Visitor(world);
  state.visitors.push(v);
  scene.add(v.group);
  const t = ticketPrice();
  state.money += t;
  state.day.tickets += t;
  state.day.guests++;
}

function endOfDay(dayNum) {
  const upkeep = state.animals.reduce((s, a) => s + a.spec.upkeep, 0);
  state.money -= upkeep;
  const d = state.day;
  log(`Day ${dayNum} done: ${d.guests} guests, tickets ${fmtMoney(d.tickets)}, donations ${fmtMoney(d.donations)}, upkeep -${fmtMoney(upkeep)}.`, d.tickets + d.donations >= upkeep ? 'good' : 'bad');
  state.day = { tickets: 0, donations: 0, guests: 0 };
  save();
}

// ---------- Save / load ----------
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1,
      money: state.money,
      time: state.time,
      world: world.serialize(),
      animals: state.animals.map((a) => [a.spec.id, a.cellX, a.level, a.cellZ]),
      player: [player.pos.x, player.pos.y, player.pos.z, player.yaw],
    }));
  } catch (err) {
    console.warn('Could not save', err);
  }
}

function clearZoo() {
  for (const a of state.animals) scene.remove(a.group);
  for (const v of state.visitors) scene.remove(v.group);
  state.animals = [];
  state.visitors = [];
  state.analyzedVersion = -1;
  state.day = { tickets: 0, donations: 0, guests: 0 };
}

function newGame() {
  clearZoo();
  world.data.fill(0);
  world.generate(7);
  state.money = START_MONEY;
  state.time = 0;
  state.spawnTimer = 3;
  player.spawnAt(ZOO.spawn.x, ZOO.spawn.y, ZOO.spawn.z, 0);
  // Two starter capybaras in the ready-made enclosure.
  for (const [x, z] of [[54, 60], [58, 61]]) {
    const a = new Animal('capybara', x, GROUND + 1, z);
    state.animals.push(a);
    scene.add(a.group);
  }
  analyzeAnimals();
  save();
}

function load() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return false;
  try {
    const s = JSON.parse(raw);
    clearZoo();
    world.data.fill(0);
    world.deserialize(s.world);
    state.money = s.money;
    state.time = s.time;
    for (const [id, x, y, z] of s.animals) {
      if (!SPECIES[id]) continue;
      const a = new Animal(id, x, y, z);
      state.animals.push(a);
      scene.add(a.group);
    }
    const [px, py, pz, yaw] = s.player;
    player.spawnAt(px, py, pz, yaw);
    return true;
  } catch (err) {
    console.warn('Save was unreadable, starting fresh', err);
    return false;
  }
}

if (!load()) newGame();
else log('Welcome back to your zoo!', 'good');
selectSlot(0);
analyzeAnimals();
setInterval(() => { if (!state.paused) save(); }, 20000);
window.addEventListener('beforeunload', save);

// ---------- Main loop ----------
let last = performance.now();
let hudTimer = 0;
function step(dt) {
  if (!state.paused) {
    player.update(dt);
    tick(dt);
  } else {
    player.update(0);
  }
  worldRenderer.update();
  updateTarget();
  const t = state.target;
  highlight.visible = !!t && !state.placing && !state.hoverAnimal;
  if (t) highlight.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
  ghost.visible = !!t && !!state.placing;
  if (ghost.visible) {
    const top = t.id === B.WATER && t.ny === 1;
    ghost.position.set(t.x + t.nx + 0.5, (top ? t.y : t.y + t.ny) + 0.04, t.z + t.nz + 0.5);
  }
  hudTimer -= dt;
  if (hudTimer <= 0) {
    hudTimer = 0.2;
    updateHud();
    showTooltip(state.hoverAnimal);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy hooks for automated tests and the browser console.
window.zoo = {
  THREE, world, state, player, camera, renderer, scene, SPECIES, B,
  step, render: () => renderer.render(scene, camera),
  placeBlock, removeBlock, buyAnimal, openShop, closeShop, newGame, save, load, spawnVisitor, analyzeAnimals,
  start: () => { ui.menu.classList.add('hidden'); state.paused = false; },
};
