// The garden's rules: what grows, what drinks, what dies, and what the seasons do.
// Nothing here draws or touches the page, so the rules can be run and checked in Node.

export type Species = 'tree' | 'fern' | 'slime' | 'mushroom';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Mood = 'happy' | 'ok' | 'sad' | 'dying';

export const SPECIES: readonly Species[] = ['tree', 'fern', 'slime', 'mushroom'];
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export const SPECIES_NAME: Record<Species, string> = {
  tree: 'Tree',
  fern: 'Fern',
  slime: 'Slime mould',
  mushroom: 'Mushroom',
};
export const SPECIES_EMOJI: Record<Species, string> = {
  tree: '🌳',
  fern: '🌿',
  slime: '🦠',
  mushroom: '🍄',
};

export const W = 800;
export const H = 600;
export const GROUND_Y = H * 0.84;
export const SEASON_S = 40; // seconds per season; a year is four seasons
export const MAX_PLANTS = 100;
export const WATER = 0.35; // what one watering gives
export const COMPOST_S = 30; // how long a compost patch takes to rot away
export const COMPOST_REACH = 90; // how far from the patch its richness reaches, in pixels
export const MULCH_S = 60; // how long a layer of mulch lasts
export const MULCH_REACH = 70; // how far it keeps the ground warm, in pixels
export const MAX_MULCH = 40;
const MULCH_WINTER_GROWTH = 0.12; // growth per second under mulch in winter (elsewhere winter stops growth)
const MULCH_THIRST = 0.7; // share of thirst mulch saves
const COMPOST_GROWTH = 0.6; // extra growth speed on rich ground (at the patch itself)
const COMPOST_THIRST = 0.4; // water saved on rich ground

// Seconds to full size, the tallest a plant gets, and how long it lives on its own (water extends it).
const MATURE_S: Record<Species, number> = { tree: 46, fern: 20, slime: 12, mushroom: 24 };
const HEIGHT: Record<Species, number> = { tree: 330, fern: 96, slime: 46, mushroom: 84 };
const LIFE_S: Record<Species, number> = { tree: 160, fern: 120, slime: 80, mushroom: 100 };
// Trees live longer in company: each other plant within COMPANION_REACH adds to their life, up to a full set.
const COMPANION_REACH = 130;
const COMPANION_COUNT = 4; // this many neighbours give the full bonus
const COMPANION_BONUS = 0.8; // a tree with full company lives this much longer (1.8x)
const SIZE_BONUS = 1.5; // a full-grown tree lives this much longer again (2.5x), so big trees last longest

export function companionsOf(g: Garden, p: Plant): number {
  let n = 0;
  for (const q of g.plants) if (q !== p && Math.abs(q.x - p.x) <= COMPANION_REACH) n++;
  return n;
}

// How long this plant may live, in seconds. Only trees gain from company.
export function lifeOf(g: Garden, p: Plant): number {
  if (p.species !== 'tree') return LIFE_S[p.species];
  const size = 1 + SIZE_BONUS * p.grow;
  const company = 1 + COMPANION_BONUS * Math.min(1, companionsOf(g, p) / COMPANION_COUNT);
  return LIFE_S.tree * size * company;
}

// Spring grows fast, winter stops growing. Thirst is how fast water runs out, per season.
const GROWTH: Record<Season, number> = { spring: 1.3, summer: 1, autumn: 0.4, winter: 0 };
const THIRST: Record<Season, number> = { spring: 0.8, summer: 1.5, autumn: 1, winter: 0.3 };

const LEAVES = ['🍂', '🍁', '🍃'];

export interface Plant {
  id: number;
  species: Species;
  x: number;
  age: number; // seconds alive
  grow: number; // 0 (seed) to 1 (full size)
  energy: number; // water, 0 to 1; at 0 the plant dies
  seed: number; // fixes this plant's shape
  size: number; // 0.8 to 1.2, so no two plants are the same size
  pulse: number; // 1 right after watering, fades to 0
}

export interface Mulch {
  x: number;
  t: number; // seconds since it was laid; it is gone after MULCH_S
  fed: boolean; // watered with the can: in spring, summer and autumn it then works as fertilizer
}

// A dead plant becomes a compost patch. Living plants near it grow faster and drink less,
// until the patch has rotted away.
export interface Compost {
  x: number;
  t: number; // seconds since the death; the patch is gone after COMPOST_S
}

export interface Leaf {
  x: number;
  y: number;
  vy: number;
  rot: number;
  vr: number;
  t: number;
  emoji: string;
}

export interface Flake {
  x: number;
  y: number;
  vy: number;
  phase: number;
}

export interface Garden {
  worldSeed: number; // the seed of this garden: it shapes the trees and the land
  time: number;
  nextId: number;
  rng: () => number;
  plants: Plant[];
  compost: Compost[];
  bag: number; // compost the gardener is carrying
  scene: Scene; // the look of the land, drawn from the seed
  mulch: Mulch[];
  leaves: Leaf[];
  flakes: Flake[];
  born: number;
  died: number;
  rainDrops: number; // fraction of the next raindrop, so drops fall at a steady rate
  animals: Animal[]; // mice on the ground and squirrels in the trees
  fires: { x: number; t: number }[]; // flame thrower bursts, shown for a moment
  easy: boolean; // easy: plants spread naturally (wind and falling seeds); hard: they only grow where planted
}

export interface Animal {
  id: number;
  kind: 'mouse' | 'squirrel';
  x: number;
  y: number;
  dir: number; // -1 left, 1 right (mice)
  t: number; // seconds since it came
  tree: number; // squirrels: the id of the tree it climbs
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function seasonAt(time: number): Season {
  return SEASONS[Math.floor(time / SEASON_S) % SEASONS.length] ?? 'spring';
}

export function yearAt(time: number): number {
  return Math.floor(time / (SEASON_S * SEASONS.length)) + 1;
}

export function secondsIntoSeason(time: number): number {
  return time - Math.floor(time / SEASON_S) * SEASON_S;
}

export function heightOf(p: Plant): number {
  return HEIGHT[p.species] * p.grow * p.size;
}

export function moodOf(p: Plant): Mood {
  if (p.energy > 0.6) return 'happy';
  if (p.energy > 0.3) return 'ok';
  if (p.energy > 0.1) return 'sad';
  return 'dying';
}

// The look of the land, generated from the seed: where the sun starts, where the clouds are,
// and the shape of the three hill ranges. The same seed always gives the same land.
export interface HillLayer {
  amp: number;
  freq: number;
  phase: number;
  lift: number; // moves the whole range up or down a little, in pixels
}

export interface Scene {
  sunStart: number; // 0 to 1: where in its arc the sun starts each season
  clouds: number[]; // starting x of each of the five clouds
  hills: HillLayer[]; // far, middle, near
  side: number; // 0 north, 1 east, 2 south, 3 west: which side of the world this land lies on
  rainSalt: number; // makes this land's rain fall at its own times
}

const HILL_AMP = [34, 26, 12];
const HILL_FREQ = [0.011, 0.017, 0.028];

export function sceneFor(seed: number): Scene {
  const r = mulberry32(Math.imul(Math.floor(seed), 0x9e3779b1) ^ 0x5bd1e995);
  return {
    sunStart: r(),
    clouds: Array.from({ length: 5 }, () => r() * (W + 240)),
    hills: HILL_AMP.map((amp, i) => ({
      amp: amp * (0.8 + r() * 0.45),
      freq: (HILL_FREQ[i] ?? 0.02) * (0.8 + r() * 0.45),
      phase: r() * Math.PI * 2,
      lift: (r() - 0.5) * 14,
    })),
    side: Math.floor(r() * 4),
    rainSalt: Math.floor(r() * 0x7fffffff),
  };
}

// A slot of the composed opening scene: the seed moves the plant a little and changes its size a little,
// so every seed gets its own garden with the same overall arrangement.
function slot(g: Garden, species: Species, x: number, grow: number): void {
  sow(g, species, x + (g.rng() - 0.5) * 36, grow * (0.9 + g.rng() * 0.2));
}

export function newGarden(seed: number): Garden {
  const g: Garden = {
    worldSeed: seed,
    time: 0,
    nextId: 1,
    rng: mulberry32(seed),
    plants: [],
    compost: [],
    bag: 0,
    scene: sceneFor(seed),
    mulch: [],
    leaves: [],
    flakes: [],
    born: 0,
    died: 0,
    rainDrops: 0,
    animals: [],
    easy: true,
    fires: [],
  };
  // A random opening garden, drawn from the seed in this order:
  // 1. how many plants there are to start with (6 to 20);
  // 2. how many of each species: the most numerous species takes 0 to 100% of what is left, then the next most,
  //    then the third, and the last species gets whatever remains. The species are ranked by count, most first;
  // 3. where each plant stands: the first plant gets a random place on the map, then the next, and so on.
  const total = 6 + Math.floor(g.rng() * 15);
  const order = [...SPECIES].sort(() => g.rng() - 0.5);
  const counts: number[] = [];
  let left = total;
  for (let i = 0; i < order.length - 1; i++) {
    const n = Math.floor(g.rng() * (left + 1));
    counts.push(n);
    left -= n;
  }
  counts.push(left);
  counts.sort((a, b) => b - a);
  const margin = 30;
  order.forEach((species, i) => {
    for (let k = 0; k < (counts[i] ?? 0); k++) {
      const x = margin + g.rng() * (W - 2 * margin);
      sow(g, species, x, 0.5 + g.rng() * 0.5);
    }
  });
  return g;
}

// Plant a new seed at x. Returns false when the garden is full.
export function sow(g: Garden, species: Species, x: number, grow = 0): boolean {
  if (g.plants.length >= MAX_PLANTS) return false;
  g.plants.push({
    id: g.nextId++,
    species,
    x: clamp(x, 16, W - 16),
    age: 0,
    grow,
    energy: 1,
    seed: Math.floor(g.rng() * 0x7fffffff),
    size: 0.8 + g.rng() * 0.4,
    pulse: 1,
  });
  g.born++;
  return true;
}

export function water(g: Garden, id: number): void {
  const p = g.plants.find((plant) => plant.id === id);
  if (p === undefined) return;
  p.energy = Math.min(1, p.energy + WATER);
  p.pulse = 1;
}

// The watering can: every plant within reach of x gets a share of water. Returns how many were watered.
export function waterNear(g: Garden, x: number, reach: number, amount: number): number {
  let count = 0;
  for (const p of g.plants) {
    if (Math.abs(p.x - x) > reach) continue;
    p.energy = Math.min(1, p.energy + amount);
    p.pulse = 1;
    count++;
  }
  // Water on mulch turns it into fertilizer.
  for (const m of g.mulch) {
    if (Math.abs(m.x - x) <= reach) m.fed = true;
  }
  return count;
}

// 1 when fertilized mulch lies close enough to x to feed the plant there, outside winter; otherwise 0.
export function fertilizedAt(g: Garden, x: number): number {
  if (seasonAt(g.time) === 'winter') return 0;
  return g.mulch.some((m) => m.fed && Math.abs(m.x - x) <= MULCH_REACH) ? 1 : 0;
}

// The plant under a point on the ground, or the nearest one by its trunk. Undefined when there is none.
export function nearestPlant(g: Garden, x: number, y: number): Plant | undefined {
  let best: Plant | undefined;
  let bestDx = Infinity;
  for (const p of g.plants) {
    const h = Math.max(16, heightOf(p));
    const dx = Math.abs(p.x - x);
    const inside = y <= GROUND_Y + 10 && y >= GROUND_Y - h - 10;
    if (dx > 34 || !inside) continue;
    if (dx < bestDx) {
      best = p;
      bestDx = dx;
    }
  }
  return best;
}

function shed(g: Garden, p: Plant): void {
  const h = heightOf(p);
  g.leaves.push({
    x: p.x + (g.rng() - 0.5) * 50,
    y: GROUND_Y - h * (0.5 + g.rng() * 0.5),
    vy: 18 + g.rng() * 14,
    rot: g.rng() * 6.28,
    vr: (g.rng() - 0.5) * 3,
    t: 0,
    emoji: LEAVES[Math.floor(g.rng() * LEAVES.length)] ?? '🍂',
  });
}

// Mulch: a layer of lignin chips laid on the ground. It keeps the soil warm for a while.
// Gardener's bag: take a compost patch into the bag, or spread one from the bag onto the ground.
export const BAG_MAX = 9;
const COLLECT_REACH = 40;

export function collectCompost(g: Garden, x: number): boolean {
  if (g.bag >= BAG_MAX) return false;
  const i = g.compost.findIndex((c) => Math.abs(c.x - x) <= COLLECT_REACH);
  if (i < 0) return false;
  g.compost.splice(i, 1);
  g.bag++;
  return true;
}

export function spreadCompost(g: Garden, x: number): boolean {
  if (g.bag <= 0) return false;
  g.bag--;
  g.compost.push({ x: clamp(x, 16, W - 16), t: 0 });
  return true;
}

export function layMulch(g: Garden, x: number): boolean {
  if (g.mulch.length >= MAX_MULCH) return false;
  g.mulch.push({ x: clamp(x, 16, W - 16), t: 0, fed: false });
  return true;
}

export function mulchAt(g: Garden, x: number): boolean {
  return g.mulch.some((m) => Math.abs(m.x - x) <= MULCH_REACH);
}

// How rich the ground is at x: 0 for none, up to 1 right on a fresh patch.
export function richnessAt(g: Garden, x: number): number {
  let best = 0;
  for (const c of g.compost) {
    if (Math.abs(c.x - x) > COMPOST_REACH) continue;
    best = Math.max(best, 1 - c.t / COMPOST_S);
  }
  return best;
}

// Rain: every 50 seconds there may be a shower of up to 14 seconds. Whether it rains is fixed by the seed,
// so the same garden always has the same weather. No rain in winter (there is snow instead).
const RAIN_CYCLE_S = 50;
const RAIN_LENGTH_S = 14;
const RAIN_CHANCE = 0.55; // a cycle rains when its roll is below this
// Each raindrop waters the plants within RAIN_REACH of where it lands, like one pass of the watering can.
const RAIN_DROPS_PER_S = 4; // drops per second at full rain
const RAIN_DROP = 0.06; // water a drop gives each plant in reach
const RAIN_REACH = 60;

// How hard it is raining now, from 0 (dry) to 1 (full rain), with a soft start and end.
export function rainIntensity(g: Garden): number {
  if (seasonAt(g.time) === 'winter') return 0;
  const cycle = Math.floor(g.time / RAIN_CYCLE_S);
  const into = g.time - cycle * RAIN_CYCLE_S;
  if (into >= RAIN_LENGTH_S) return 0;
  const roll = mulberry32(Math.imul(cycle, 0x85ebca6b) ^ g.scene.rainSalt)();
  if (roll > RAIN_CHANCE) return 0;
  return Math.max(0, Math.min(1, into / 2, (RAIN_LENGTH_S - into) / 2));
}

// The flame thrower appears once the garden is full. It burns every plant in reach, and the ash becomes compost.
export const FLAME_REACH = 60;

export function flameReady(g: Garden): boolean {
  return g.plants.length >= MAX_PLANTS;
}

export function burnNear(g: Garden, x: number, reach = FLAME_REACH): number {
  const burned = g.plants.filter((p) => Math.abs(p.x - x) <= reach);
  if (burned.length === 0) return 0;
  g.plants = g.plants.filter((p) => !burned.includes(p));
  g.died += burned.length;
  for (const p of burned) g.compost.push({ x: p.x, t: 0 });
  g.fires.push({ x, t: 0 });
  return burned.length;
}

export function tick(g: Garden, dt: number): void {
  g.time += dt;
  const season = seasonAt(g.time);
  const growth = GROWTH[season];
  const thirst = THIRST[season];
  const rain = rainIntensity(g);

  if (rain > 0) {
    g.rainDrops += rain * RAIN_DROPS_PER_S * dt;
    while (g.rainDrops >= 1) {
      g.rainDrops -= 1;
      waterNear(g, g.rng() * W, RAIN_REACH, RAIN_DROP);
    }
  }

  for (const p of g.plants) {
    const rich = Math.max(richnessAt(g, p.x), fertilizedAt(g, p.x));
    const warm = mulchAt(g, p.x);
    // Under mulch, winter still lets a plant grow a little, and it loses less water.
    const seasonGrowth = growth + (warm && season === 'winter' ? MULCH_WINTER_GROWTH : 0);
    p.age += dt;
    p.pulse = Math.max(0, p.pulse - dt * 2);
    p.grow = Math.min(1, p.grow + (dt * seasonGrowth * (1 + COMPOST_GROWTH * rich)) / MATURE_S[p.species]);
    const warmth = warm ? 1 - MULCH_THIRST : 1;
    p.energy = Math.max(0, p.energy - (dt * thirst * warmth * (1 - COMPOST_THIRST * rich)) / LIFE_S[p.species]);
    const sheds = p.species === 'tree' || p.species === 'fern';
    if (season === 'autumn' && sheds && p.grow > 0.5 && g.rng() < dt * 0.5) shed(g, p);
  }

  // Death: thirst or old age. A dead plant turns into compost and may drop a seed nearby.
  const gone = g.plants.filter((p) => p.energy <= 0 || p.age >= lifeOf(g, p));
  if (gone.length > 0) {
    g.plants = g.plants.filter((p) => !gone.includes(p));
    g.died += gone.length;
    for (const p of gone) {
      g.compost.push({ x: p.x, t: 0 });
      if (g.easy && g.rng() < 0.6) sow(g, p.species, p.x + (g.rng() - 0.5) * 120);
    }
  }

  // Grown trees spread sideways in easy mode: now and then a full-grown tree drops a seedling a little to one side.
  if (g.easy && season !== 'winter') {
    for (const p of [...g.plants]) {
      if (p.species === 'tree' && p.grow > 0.8 && g.rng() < dt * 0.02) {
        const side = g.rng() < 0.5 ? -1 : 1;
        sow(g, 'tree', p.x + side * (40 + g.rng() * 70), 0.05);
      }
    }
  }

  // Animals: squirrels climb trees (most of them), and the odd mouse runs along the ground. They come in spring, summer and autumn,
  // and sleep through winter. Nothing comes before the first minute, so the garden can get going.
  if (season === 'winter') {
    g.animals = [];
  } else if (g.time > 60) {
    const mice = g.animals.filter((a) => a.kind === 'mouse').length;
    const squirrels = g.animals.filter((a) => a.kind === 'squirrel').length;
    if (mice < 1 && g.plants.length > 0 && g.rng() < dt * 0.01) {
      g.animals.push({ id: g.nextId++, kind: 'mouse', x: 40 + g.rng() * (W - 80), y: GROUND_Y - 4, dir: g.rng() < 0.5 ? -1 : 1, t: 0, tree: 0 });
    }
    const trees = g.plants.filter((p) => p.species === 'tree' && p.grow > 0.6);
    const tree = trees[Math.floor(g.rng() * trees.length)];
    if (squirrels < 5 && tree !== undefined && g.rng() < dt * 0.06) {
      g.animals.push({ id: g.nextId++, kind: 'squirrel', x: tree.x, y: GROUND_Y - 4, dir: 1, t: 0, tree: tree.id });
    }
  }
  for (const a of g.animals) {
    a.t += dt;
    if (a.kind === 'mouse') {
      a.x += a.dir * 26 * dt;
      if (a.x < 20 || a.x > W - 20) a.dir = -a.dir;
      if (g.rng() < dt * 0.3) a.dir = -a.dir;
    } else {
      const tree = g.plants.find((p) => p.id === a.tree);
      if (tree !== undefined) {
        // Climb the trunk over three seconds, then sit in the crown.
        const top = GROUND_Y - heightOf(tree) * 0.85;
        a.x = tree.x + 4;
        a.y = GROUND_Y - 4 - (GROUND_Y - 4 - top) * Math.min(1, a.t / 3);
      } else {
        a.t = Infinity; // its tree is gone, so it leaves
      }
    }
  }
  g.animals = g.animals.filter((a) => a.t < (a.kind === 'mouse' ? 25 : 18));

  // Wind carries a seed now and then, so a garden with no one watching does not die out at once.
  const parent = g.plants[Math.floor(g.rng() * g.plants.length)];
  if (parent !== undefined && season !== 'winter' && g.easy && g.rng() < dt * 0.15) {
    const species = SPECIES[Math.floor(g.rng() * SPECIES.length)] ?? 'tree';
    sow(g, species, parent.x + (g.rng() - 0.5) * 300);
  }

  for (const f of g.fires) f.t += dt;
  g.fires = g.fires.filter((f) => f.t < 1.5);
  for (const c of g.compost) c.t += dt;
  g.compost = g.compost.filter((c) => c.t < COMPOST_S);
  for (const m of g.mulch) m.t += dt;
  g.mulch = g.mulch.filter((m) => m.t < MULCH_S);

  for (const l of g.leaves) {
    l.t += dt;
    l.x += Math.sin(l.t * 1.7 + l.rot) * 22 * dt;
    l.y += l.vy * dt;
    l.rot += l.vr * dt;
  }
  g.leaves = g.leaves.filter((l) => l.y < GROUND_Y + 6 && l.t < 14);

  if (season === 'winter' && g.flakes.length < 160 && g.rng() < dt * 16) {
    g.flakes.push({ x: g.rng() * W, y: -8, vy: 30 + g.rng() * 30, phase: g.rng() * 6.28 });
  }
  for (const f of g.flakes) {
    f.y += f.vy * dt;
    f.x += Math.sin(g.time * 1.3 + f.phase) * 14 * dt;
  }
  g.flakes = g.flakes.filter((f) => f.y < GROUND_Y);
}
