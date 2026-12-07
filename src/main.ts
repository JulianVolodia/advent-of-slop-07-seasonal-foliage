import {
  H,
  MAX_PLANTS,
  SEASON_S,
  SPECIES,
  SPECIES_EMOJI,
  SPECIES_NAME,
  W,
  moodOf,
  nearestPlant,
  newGarden,
  secondsIntoSeason,
  seasonAt,
  sow,
  tick,
  water,
  waterNear,
  yearAt,
  type Garden,
  type Plant,
  type Season,
  type Species,
} from './life.ts';
import { draw } from './draw.ts';

const FIXED_STEP = 1 / 30;
const SEASON_LABEL: Record<Season, string> = {
  spring: '🌸 Spring',
  summer: '☀️ Summer',
  autumn: '🍂 Autumn',
  winter: '❄️ Winter',
};
const MOOD_WORDS = { happy: 'happy', ok: 'fine', sad: 'thirsty', dying: 'dying' } as const;

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`Missing #${id} in index.html`);
  return e as T;
}

const canvas = el<HTMLCanvasElement>('canvas');
const context = canvas.getContext('2d');
if (context === null) throw new Error('No 2D canvas');
const ctx: CanvasRenderingContext2D = context;
const dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

// ?seed=N gives the same garden every visit. Without it, each visit gets a new one.
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
const seed = params.has('seed') && Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 1e9);
const g: Garden = newGarden(seed);

// The tool in hand: a species to plant, or the watering can.
let species: Species = 'tree';
let canOut = false;
const speciesButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-species]'));
const canButton = el<HTMLButtonElement>('can');

function sync(): void {
  for (const b of speciesButtons) b.setAttribute('aria-pressed', String(!canOut && b.dataset['species'] === species));
  canButton.setAttribute('aria-pressed', String(canOut));
}

function choose(s: Species): void {
  species = s;
  canOut = false;
  sync();
}

function pickCan(): void {
  canOut = true;
  sync();
}

for (const b of speciesButtons) {
  b.addEventListener('click', () => {
    const s = SPECIES.find((name) => name === b.dataset['species']);
    if (s !== undefined) choose(s);
  });
}
canButton.addEventListener('click', pickCan);

window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'w') {
    pickCan();
    return;
  }
  const i = Number(e.key) - 1;
  const s = SPECIES[i];
  if (s !== undefined && Number.isInteger(i)) choose(s);
});

const seasonLine = el<HTMLParagraphElement>('season');
const statsLine = el<HTMLParagraphElement>('stats');
const hoverLine = el<HTMLParagraphElement>('hover');
const noteLine = el<HTMLParagraphElement>('note');
let noteTimer = 0;

function note(text: string): void {
  noteLine.textContent = text;
  window.clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => {
    noteLine.textContent = '';
  }, 2200);
}

function toWorld(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

function describe(p: Plant): string {
  return `${SPECIES_EMOJI[p.species]} ${SPECIES_NAME[p.species]} · ${Math.round(p.age)} s old · ${Math.round(p.energy * 100)}% water · ${MOOD_WORDS[moodOf(p)]}`;
}

canvas.addEventListener('pointermove', (e) => {
  const { x, y } = toWorld(e);
  if (canOut) {
    if (pouring) pour(x, CAN_DRAG);
    hoverLine.textContent = '';
    return;
  }
  const p = nearestPlant(g, x, y);
  hoverLine.textContent = p === undefined ? '' : describe(p);
});

// Watering can: a click gives a full drink, and dragging keeps pouring while the pointer moves.
const CAN_REACH = 60;
const CAN_CLICK = 0.35;
const CAN_DRAG = 0.03;
let pouring = false;

function pour(x: number, amount: number): void {
  const n = waterNear(g, x, CAN_REACH, amount);
  if (n > 0) note(`Watered ${n} ${n === 1 ? 'plant' : 'plants'}`);
  else if (amount === CAN_CLICK) note('Nothing in reach. Move the can over a plant.');
}

canvas.addEventListener('pointerdown', (e) => {
  const { x, y } = toWorld(e);
  if (canOut) {
    pouring = true;
    pour(x, CAN_CLICK);
    hoverLine.textContent = '';
    return;
  }
  const p = nearestPlant(g, x, y);
  if (p !== undefined) {
    water(g, p.id);
    note(`Watered: ${SPECIES_NAME[p.species]}`);
  } else if (sow(g, species, x)) {
    note(`Planted a ${SPECIES_NAME[species]}`);
  } else {
    note(`The garden is full (${MAX_PLANTS} plants). Wait for one to die.`);
  }
  hoverLine.textContent = '';
});

window.addEventListener('pointerup', () => {
  pouring = false;
});

function updateHud(): void {
  const season = seasonAt(g.time);
  const left = Math.ceil(SEASON_S - secondsIntoSeason(g.time));
  seasonLine.textContent = `Year ${yearAt(g.time)} · ${SEASON_LABEL[season]} · next in ${left} s`;
  // How many plants are in each mood, so you can see at a glance how the garden is doing.
  const moods = { happy: 0, ok: 0, sad: 0, dying: 0 };
  for (const p of g.plants) moods[moodOf(p)]++;
  statsLine.textContent = `Alive ${g.plants.length} · 😊 ${moods.happy} · 😐 ${moods.ok} · 😟 ${moods.sad} · 🥀 ${moods.dying} · Born ${g.born} · Died ${g.died} · Compost ${g.remains.length}`;
  // Read by the browser test, and handy in the console.
  (window as Window & { __garden?: unknown }).__garden = {
    time: g.time,
    season,
    alive: g.plants.length,
    born: g.born,
    died: g.died,
    plants: g.plants.map((p) => ({ species: p.species, grow: p.grow, energy: p.energy, age: p.age })),
  };
}

choose('tree');

let acc = 0;
let last = performance.now();
let hudAt = 0;

function frame(now: number): void {
  acc = Math.min(0.1, acc + (now - last) / 1000);
  last = now;
  while (acc >= FIXED_STEP) {
    tick(g, FIXED_STEP);
    acc -= FIXED_STEP;
  }
  draw(ctx, g);
  if (now - hudAt > 250) {
    hudAt = now;
    updateHud();
  }
  requestAnimationFrame(frame);
}

updateHud();
requestAnimationFrame(frame);
