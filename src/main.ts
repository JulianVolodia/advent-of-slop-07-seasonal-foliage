import {
  BAG_MAX,
  COMPOST_S,
  H,
  MAX_PLANTS,
  collectCompost,
  layMulch,
  spreadCompost,
  SEASON_S,
  SPECIES,
  SPECIES_EMOJI,
  SPECIES_NAME,
  W,
  burnNear,
  flameReady,
  moodOf,
  nearestPlant,
  rainIntensity,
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
// Render at up to 3x so the picture stays sharp on 4K and 8K screens too.
const dpr = Math.min(3, window.devicePixelRatio || 1);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

// ?seed=N gives that garden. Without it, the first visit in a tab starts at seed 1, and every reload after that
// draws a new random seed. The address bar stays plain.
const FIRST_VISIT_KEY = 'seasonal-foliage.first-visit';
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
function defaultSeed(): number {
  try {
    if (sessionStorage.getItem(FIRST_VISIT_KEY) === null) {
      sessionStorage.setItem(FIRST_VISIT_KEY, '1');
      return 1;
    }
  } catch {
    return 1; // storage refused: always start at seed 1
  }
  return Math.floor(Math.random() * 1e9);
}
const seed = params.has('seed') && Number.isFinite(seedParam) ? seedParam : defaultSeed();
const g: Garden = newGarden(seed);

// The link on the left opens this same garden again, so a nice one can be shared or restarted.
const seedLink = el<HTMLAnchorElement>('seed-link');
seedLink.href = `?seed=${seed}`;
seedLink.textContent = String(seed);

// Every seed visited is remembered in this browser, newest first, so any garden can be opened again.
const HISTORY_KEY = 'seasonal-foliage.seeds';
const HISTORY_MAX = 60;

function loadHistory(): number[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  } catch {
    return [];
  }
}

function saveHistory(list: number[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    // Private browsing may refuse storage: the list then lasts for this visit only.
  }
}

const seeds = [seed, ...loadHistory().filter((s) => s !== seed)].slice(0, HISTORY_MAX);
saveHistory(seeds);

const historyList = el<HTMLOListElement>('history');
historyList.replaceChildren(
  ...seeds.map((s) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `?seed=${s}`;
    link.textContent = String(s);
    if (s === seed) link.setAttribute('aria-current', 'true');
    item.append(link);
    return item;
  }),
);

// The tool in hand: a species to plant, the watering can, or mulch.
type Tool = 'plant' | 'can' | 'mulch' | 'collect' | 'spread' | 'flame';
let species: Species = 'tree';
let tool: Tool = 'plant';
const speciesButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-species]'));
const flameButton = el<HTMLButtonElement>('flame');
const toolButtons: [HTMLButtonElement, Tool][] = [
  [el<HTMLButtonElement>('can'), 'can'],
  [el<HTMLButtonElement>('mulch'), 'mulch'],
  [el<HTMLButtonElement>('collect'), 'collect'],
  [el<HTMLButtonElement>('spread'), 'spread'],
  [el<HTMLButtonElement>('flame'), 'flame'],
];

function sync(): void {
  for (const b of speciesButtons) b.setAttribute('aria-pressed', String(tool === 'plant' && b.dataset['species'] === species));
  for (const [b, t] of toolButtons) b.setAttribute('aria-pressed', String(tool === t));
}

function choose(s: Species): void {
  species = s;
  tool = 'plant';
  sync();
}

function pickTool(t: Tool): void {
  tool = t;
  sync();
}

for (const b of speciesButtons) {
  b.addEventListener('click', () => {
    const s = SPECIES.find((name) => name === b.dataset['species']);
    if (s !== undefined) choose(s);
  });
}
for (const [b, t] of toolButtons) b.addEventListener('click', () => pickTool(t));

const KEY_TOOLS: Record<string, Tool> = { w: 'can', m: 'mulch', c: 'collect', s: 'spread', f: 'flame' };

window.addEventListener('keydown', (e) => {
  const t = KEY_TOOLS[e.key.toLowerCase()];
  if (t !== undefined) {
    if (t === 'flame' && !flameReady(g)) return;
    pickTool(t);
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
  if (tool === 'can') {
    if (pouring) pour(x, CAN_DRAG);
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'mulch') {
    if (pouring && Math.abs(x - lastMulchX) >= MULCH_STEP) lay(x);
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'collect' || tool === 'spread') {
    hoverLine.textContent = '';
    return;
  }
  const p = nearestPlant(g, x, y);
  hoverLine.textContent = p === undefined ? '' : describe(p);
});

// The flame thrower is usable, but it ends the game: the whole garden burns and the game is over.
let over = false;
const overLayer = el<HTMLDivElement>('over');
el<HTMLButtonElement>('restart').addEventListener('click', () => {
  location.href = location.pathname; // a plain address starts a new random garden
});

function gameOver(): void {
  over = true;
  burnNear(g, W / 2, W);
  overLayer.hidden = false;
  noteLine.textContent = '';
}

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

// Mulch: a click lays a patch, and dragging lays more along the ground.
const MULCH_STEP = 40;
let lastMulchX = -Infinity;

function lay(x: number): void {
  if (layMulch(g, x)) {
    lastMulchX = x;
    note('Mulch laid: the ground stays warm for a while');
  } else {
    note('Too much mulch already. It will break down soon.');
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (over) return;
  const { x, y } = toWorld(e);
  if (tool === 'flame') {
    gameOver();
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'can') {
    pouring = true;
    pour(x, CAN_CLICK);
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'mulch') {
    pouring = true;
    lay(x);
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'collect') {
    if (collectCompost(g, x)) note(`Collected compost: ${g.bag} in the bag`);
    else if (g.bag >= BAG_MAX) note(`The bag is full (${BAG_MAX}).`);
    else note('No compost patch here. Click on one.');
    hoverLine.textContent = '';
    return;
  }
  if (tool === 'spread') {
    if (spreadCompost(g, x)) note(`Spread compost: ${g.bag} left in the bag`);
    else note('The bag is empty. Collect compost first.');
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
  const raining = rainIntensity(g) > 0.5 ? ' · 🌧 raining' : '';
  seasonLine.textContent = `Year ${yearAt(g.time)} · ${SEASON_LABEL[season]} · next in ${left} s${raining}${speed > 1 ? ` · ×${speed}` : ''}`;
  // The flame thrower shows once the garden is full.
  flameButton.hidden = !flameReady(g);
  // How many plants are in each mood, so you can see at a glance how the garden is doing.
  const moods = { happy: 0, ok: 0, sad: 0, dying: 0 };
  for (const p of g.plants) moods[moodOf(p)]++;
  statsLine.textContent = `Alive ${g.plants.length} · 😊 ${moods.happy} · 🚰 ${moods.ok} · 💔 ${moods.sad} · 🥀 ${moods.dying} · Born ${g.born} · Died ${g.died} · Compost ${g.compost.length} (feeds nearby plants) · Bag ${g.bag}/${BAG_MAX} · Mulch ${g.mulch.length}`;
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

// Speed: more game seconds per real second. The rules still run in fixed steps, so faster means more steps.
let speed = 1;
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-speed]'));

function setSpeed(s: number): void {
  speed = s;
  for (const b of speedButtons) b.setAttribute('aria-pressed', String(Number(b.dataset['speed']) === s));
}

for (const b of speedButtons) {
  b.addEventListener('click', () => setSpeed(Number(b.dataset['speed'])));
}

// Easy: plants spread naturally. Hard: they only grow where they are planted.
const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'));

function setMode(easy: boolean): void {
  g.easy = easy;
  for (const b of modeButtons) b.setAttribute('aria-pressed', String((b.dataset['mode'] === 'easy') === easy));
}

for (const b of modeButtons) {
  b.addEventListener('click', () => setMode(b.dataset['mode'] === 'easy'));
}

window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 't') return;
  const order = [1, 2, 4, 8];
  setSpeed(order[(order.indexOf(speed) + 1) % order.length] ?? 1);
});

let acc = 0;
let last = performance.now();
let hudAt = 0;

function frame(now: number): void {
  if (over) {
    draw(ctx, g);
    updateHud();
    requestAnimationFrame(frame);
    return;
  }
  acc = Math.min(0.1 * speed, acc + ((now - last) / 1000) * speed);
  last = now;
  while (acc >= FIXED_STEP) {
    const diedBefore = g.died;
    tick(g, FIXED_STEP);
    acc -= FIXED_STEP;
    if (g.died > diedBefore) {
      note(`A plant died. Its compost feeds the plants nearby for ${COMPOST_S} s.`);
    }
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
