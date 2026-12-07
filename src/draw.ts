import {
  COMPOST_REACH,
  COMPOST_S,
  GROUND_Y,
  MULCH_REACH,
  MULCH_S,
  H,
  SEASON_S,
  W,
  heightOf,
  mulberry32,
  moodOf,
  rainIntensity,
  seasonAt,
  type Garden,
  type Mood,
  type Plant,
  type Season,
} from './life.ts';

interface Palette {
  skyTop: string;
  skyBottom: string;
  ground: string;
  leaf: string;
  leafDark: string;
  accent: string;
}

const PALETTE: Record<Season, Palette> = {
  spring: { skyTop: '#e4f3e0', skyBottom: '#fbfaf0', ground: '#b5d99c', leaf: '#6cc26a', leafDark: '#3f8f4a', accent: '#f4a7c1' },
  summer: { skyTop: '#c9e7f5', skyBottom: '#f2fbf6', ground: '#8fc778', leaf: '#2f9e44', leafDark: '#1b6b30', accent: '#f2c14e' },
  autumn: { skyTop: '#f3d9b3', skyBottom: '#fbf4e6', ground: '#c9a46a', leaf: '#e8772e', leafDark: '#a24b1a', accent: '#f2b134' },
  winter: { skyTop: '#d9e4ec', skyBottom: '#f7fafc', ground: '#e9f0f4', leaf: '#8aa39a', leafDark: '#56705f', accent: '#b9d3e3' },
};

// Ferns are a deeper green in spring and summer, so they stand out from the lighter hills.
const FERN_GREEN: Record<Season, string> = { spring: '#3f8a47', summer: '#1f7434', autumn: '#e8772e', winter: '#6f8f80' };
// The four moods, as clear icons: a smile, a water tank (fine), a broken heart (thirsty) and a dying rose.
const MOOD: Record<Mood, string> = { happy: '😊', ok: '🚰', sad: '💔', dying: '🥀' };
const TRUNK = '#6b4f36';

function emoji(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, alpha = 1): void {
  // The fill colour tints the glyph, so reset it: a white disc left set would wash the emoji out.
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = alpha;
  ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.globalAlpha = 1;
}

// A generated tree. Its shape comes from the tuple (world seed, x position, age stage): the same tree in the
// same garden always looks the same, and it grows new branches as it ages. Each tree gets its own shade of
// green or bark, and bark streaks and leaf dots give it texture.
function treeHash(worldSeed: number, x: number, stage: number): number {
  return (Math.imul(worldSeed, 0x9e3779b1) ^ Math.imul(Math.round(x), 0x85ebca6b) ^ Math.imul(stage, 0xc2b2ae35)) >>> 0;
}

// Shade a #rrggbb colour: amt above 0 lightens it, below 0 darkens it.
function tint(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  return `rgb(${ch((n >> 16) & 255)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

function tree(ctx: CanvasRenderingContext2D, p: Plant, pal: Palette, season: Season, worldSeed: number, time: number): void {
  const stage = Math.min(4, Math.floor(p.age / 40)); // a new stage every 40 seconds of age
  const rnd = mulberry32(treeHash(worldSeed, p.x, stage));
  const trunk = heightOf(p) * 0.26;
  const depthMax = 4 + Math.min(stage, 2); // 4 to 6 levels of branching
  const tone = (rnd() - 0.5) * 0.5; // this tree's own shade
  const greens = [tint(pal.leaf, tone), tint(pal.leafDark, tone)];
  const colors = season === 'autumn' ? [...greens, pal.accent] : greens;
  const barkTone = (rnd() - 0.5) * 0.3;
  const bark = tint(TRUNK, barkTone);
  const tipSize = (5 + rnd() * 3) * p.size * Math.min(1, p.grow * 1.5);

  // Each branch is a chain of cells. A cell swells and shrinks over time, and each one curls a little, so the
  // branch bends and stretches. Child branches start where their parent's last cell ends, so every move of a
  // lower cell carries everything above it: the branches, the crown and the leaves.
  const CELLS = 4;
  const branch = (x: number, y: number, len: number, ang: number, depth: number): void => {
    const path: number[] = [x, y];
    let cx = x;
    let cy = y;
    let ca = ang;
    const joints: number[] = [];
    const jointAngles: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const phase = rnd() * Math.PI * 2;
      const curl = (rnd() - 0.5) * 0.25; // this cell's fixed curl
      const pulse = Math.sin(time * 0.9 + phase + depth * 0.7); // swelling and shrinking
      const sway = 0.08 * Math.sin(time * 0.6 + phase); // the sway travels up the chain
      ca += curl + sway * 0.3;
      const cl = (len / CELLS) * (1 + 0.18 * pulse);
      cx += Math.sin(ca) * cl;
      cy -= Math.cos(ca) * cl;
      path.push(cx, cy);
      joints.push(cx, cy);
      jointAngles.push(ca);
    }
    ctx.strokeStyle = depth === 0 ? bark : TRUNK;
    ctx.lineWidth = Math.max(1, (4 - depth) * 2.2 * p.size);
    ctx.beginPath();
    ctx.moveTo(path[0] ?? x, path[1] ?? y);
    for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i] ?? cx, path[i + 1] ?? cy);
    ctx.stroke();
    if (depth <= 1) {
      // The cell joints of the thick branches, as small dots.
      ctx.fillStyle = tint(TRUNK, -0.25);
      for (let i = 0; i < joints.length; i += 2) {
        ctx.beginPath();
        ctx.arc(joints[i] ?? cx, joints[i + 1] ?? cy, ctx.lineWidth * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (depth === depthMax) {
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)] ?? pal.leaf;
      ctx.beginPath();
      ctx.arc(cx, cy, tipSize, 0, Math.PI * 2);
      ctx.fill();
      // Leaf texture: a few darker dots on each crown tip.
      ctx.fillStyle = tint(pal.leafDark, -0.35);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(cx + (rnd() - 0.5) * tipSize, cy + (rnd() - 0.5) * tipSize, 1 + rnd(), 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    // The branch carries on from its end, and sometimes it forks into three there. Every child gets its own
    // angle and length, so no two forks repeat each other.
    const spread = (0.2 + rnd() * 0.45) * (1 + 1.6 * p.grow);
    const k = 0.6 + rnd() * 0.2;
    const forks = depth < 2 && rnd() < 0.3 ? 3 : 2;
    for (let f = 0; f < forks; f++) {
      const side = forks === 2 ? (f === 0 ? -1 : 1) : f - 1; // -1, 0 or 1
      branch(cx, cy, len * k * (0.85 + rnd() * 0.3), ca + side * spread + (rnd() - 0.5) * 0.25, depth + 1);
    }
    // Side sprouts: a new branch can grow out of the middle of this one, and this one keeps going.
    if (depth <= depthMax - 2) {
      for (let idx = 0; idx < CELLS - 1; idx++) {
        if (rnd() >= 0.3) continue;
        const sx = joints[idx * 2] ?? cx;
        const sy = joints[idx * 2 + 1] ?? cy;
        const sa = jointAngles[idx] ?? ca;
        branch(sx, sy, len * 0.35 * (0.8 + rnd() * 0.4), sa + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), depth + 1);
      }
    }
  };
  // Bark texture: short darker streaks up the trunk.
  ctx.strokeStyle = tint(bark, -0.3);
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const y = GROUND_Y - rnd() * trunk;
    const x = p.x + (rnd() - 0.5) * 4 * p.size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 2, y - 4 - rnd() * 6);
    ctx.stroke();
  }
  branch(p.x, GROUND_Y, trunk, 0, 0);
}

// The same cell mechanics for every plant: a plant is a chain of cells, each one swelling and shrinking and curling
// a little, so the movement travels up the chain to whatever sits on it (fronds, leaflets, caps).
const FROND_CELLS = 5;

function fern(ctx: CanvasRenderingContext2D, p: Plant, pal: Palette, season: Season, time: number): void {
  const rnd = mulberry32(p.seed);
  const h = heightOf(p);
  const n = 11;
  ctx.strokeStyle = season === 'autumn' ? pal.accent : FERN_GREEN[season];
  ctx.lineWidth = Math.max(1.2, 2 * p.size);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.7 + (rnd() - 0.5) * 0.12;
    const len = h * (0.75 + rnd() * 0.25);
    const phase = rnd() * Math.PI * 2;
    const droop = Math.sign(Math.cos(a)) * 0.05; // each frond arches outward a little more along its length
    let x = p.x;
    let y = GROUND_Y;
    let ca = a;
    const path: number[] = [x, y];
    const joints: { x: number; y: number; a: number }[] = [];
    for (let c = 0; c < FROND_CELLS; c++) {
      ca += droop + 0.05 * Math.sin(time * 0.7 + phase + c * 0.6); // the sway travels up the frond
      const cl = (len / FROND_CELLS) * (1 + 0.16 * Math.sin(time * 0.9 + phase + c));
      x += Math.cos(ca) * cl;
      y += Math.sin(ca) * cl;
      path.push(x, y);
      joints.push({ x, y, a: ca });
    }
    ctx.beginPath();
    ctx.moveTo(path[0] ?? p.x, path[1] ?? GROUND_Y);
    for (let k = 2; k < path.length; k += 2) ctx.lineTo(path[k] ?? x, path[k + 1] ?? y);
    ctx.stroke();
    // Leaflets sit on the joints and turn with them.
    joints.forEach((j, idx) => {
      const L = len * 0.12 * (1 - (idx / FROND_CELLS) * 0.5);
      for (const s of [-1, 1]) {
        const la = j.a + s * 1.1;
        ctx.beginPath();
        ctx.moveTo(j.x, j.y);
        ctx.lineTo(j.x + Math.cos(la) * L, j.y + Math.sin(la) * L);
        ctx.stroke();
      }
    });
  }
}

function slime(ctx: CanvasRenderingContext2D, p: Plant, time: number): void {
  const R = Math.max(4, heightOf(p) * 0.5 + 3);
  const cy = GROUND_Y - R * 0.8;
  const phase = (p.seed % 1000) / 160;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const th = (i / 32) * Math.PI * 2;
    // A pulse starts at the ground and rolls up over the blob: each part of the outline is a cell, and it lags the one below.
    const wave = 0.07 * Math.sin(time * 1.5 - (1 - Math.sin(th)) * 3 + phase);
    const r = R * (1 + 0.1 * Math.sin(3 * th + time * 2.4 + phase) + 0.05 * Math.sin(5 * th - time * 1.7) + wave);
    const x = p.x + Math.cos(th) * r * 1.2;
    const y = cy + Math.sin(th) * r * 0.8;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = `rgba(140, 226, 120, ${0.35 + 0.5 * p.energy})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60, 130, 60, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(40, 100, 50, 0.5)';
  ctx.beginPath();
  ctx.arc(p.x, cy, R * 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function mushroom(ctx: CanvasRenderingContext2D, p: Plant, season: Season, time: number): void {
  const h = heightOf(p);
  const stemH = h * 0.62;
  const capR = Math.max(3, h * 0.36);
  const phase = (p.seed % 1000) / 160;
  // The stem is three cells. They lean and stretch a little, and the cap rides on the top cell.
  let x = p.x;
  let y = GROUND_Y;
  let a = -Math.PI / 2;
  ctx.strokeStyle = '#f2e8d5';
  ctx.lineWidth = Math.max(2, capR * 0.44);
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let c = 0; c < 3; c++) {
    a += 0.05 * Math.sin(time * 0.8 + phase + c);
    const cl = (stemH / 3) * (1 + 0.08 * Math.sin(time * 1.1 + phase + c * 0.7));
    x += Math.cos(a) * cl;
    y += Math.sin(a) * cl;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a + Math.PI / 2);
  ctx.fillStyle = season === 'autumn' ? '#e0743c' : '#d1495b';
  ctx.beginPath();
  ctx.ellipse(0, 0, capR, capR * 0.65, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (p.grow > 0.5) {
    ctx.fillStyle = '#fff7ea';
    for (const [dx, dy] of [[-0.45, -0.1], [0.2, -0.3], [0.5, 0.05]] as const) {
      ctx.beginPath();
      ctx.arc(dx * capR, dy * capR, capR * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlant(ctx: CanvasRenderingContext2D, p: Plant, time: number, season: Season, worldSeed: number): void {
  const pal = PALETTE[season];
  if (p.pulse > 0) {
    ctx.strokeStyle = `rgba(70, 140, 200, ${p.pulse * 0.6})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, GROUND_Y, 14 + (1 - p.pulse) * 30, (14 + (1 - p.pulse) * 30) * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.grow < 0.05) {
    ctx.fillStyle = TRUNK;
    ctx.beginPath();
    ctx.ellipse(p.x, GROUND_Y - 2, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  switch (p.species) {
    case 'tree':
      tree(ctx, p, pal, season, worldSeed, time);
      break;
    case 'fern':
      fern(ctx, p, pal, season, time);
      break;
    case 'slime':
      slime(ctx, p, time);
      break;
    case 'mushroom':
      mushroom(ctx, p, season, time);
      break;
  }
}

// Layered scenery: a sky with a sun that travels across each season, drifting clouds,
// three ranges of hills, and a lit ground. Everything is a function of the game clock, so it needs no state.
const HILLS: Record<Season, [string, string, string]> = {
  spring: ['#d6ecc9', '#aed8a0', '#8cc57f'],
  summer: ['#b5dcc8', '#78bb70', '#4f9d55'],
  autumn: ['#f0d2a4', '#d9a466', '#b7783f'],
  winter: ['#eef4f8', '#d3e1eb', '#b9cddb'],
};
const SUN: Record<Season, string> = { spring: '255, 243, 176', summer: '255, 246, 200', autumn: '255, 194, 122', winter: '244, 248, 255' };

function frac(x: number): number {
  return x - Math.floor(x);
}

function hillRange(ctx: CanvasRenderingContext2D, base: number, amp: number, freq: number, phase: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    const y = base - amp * (Math.sin(x * freq + phase) * 0.6 + Math.sin(x * freq * 2.3 + phase * 1.7) * 0.4);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

// North, east, south and west each get a colour.
const SIDE_COLOR = ['#6fa8ff', '#ffb347', '#3fbf6a', '#b57bff'];

function backdrop(ctx: CanvasRenderingContext2D, g: Garden, season: Season, pal: Palette): void {
  const t = g.time;
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND_Y);

  // The sun crosses the sky once per season, with a soft bloom around it.
  const f = ((t - Math.floor(t / SEASON_S) * SEASON_S) / SEASON_S + g.scene.sunStart) % 1;
  const sx = W * (0.1 + 0.8 * f);
  const sy = GROUND_Y * (0.5 - 0.36 * Math.sin(Math.PI * f));
  const sunRgb = SUN[season];
  const bloom = ctx.createRadialGradient(sx, sy, 0, sx, sy, 190);
  bloom.addColorStop(0, `rgba(${sunRgb}, 0.7)`);
  bloom.addColorStop(0.35, `rgba(${sunRgb}, 0.25)`);
  bloom.addColorStop(1, `rgba(${sunRgb}, 0)`);
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, W, GROUND_Y);
  ctx.fillStyle = `rgb(${sunRgb})`;
  ctx.beginPath();
  ctx.arc(sx, sy, 24, 0, Math.PI * 2);
  ctx.fill();

  // Clouds drift slowly, each a few overlapping soft blobs.
  ctx.fillStyle = season === 'winter' ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.55)';
  for (let i = 0; i < 5; i++) {
    const cx = (((g.scene.clouds[i] ?? 0) + t * (5 + i * 2)) % (W + 240)) - 120;
    const cy = 50 + ((i * 47) % 110);
    for (const [dx, dy, r] of [[0, 0, 26], [28, -8, 22], [-26, 4, 18], [50, 4, 16]] as const) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The three hill ranges take their shape from the seed; the season only sets their colours.
  const colors = HILLS[season];
  const bases = [150, 80, 16];
  g.scene.hills.forEach((h, i) => {
    const baseY = GROUND_Y - (bases[i] ?? 0) + h.lift;
    hillRange(ctx, baseY, h.amp, h.freq, h.phase, colors[i] ?? colors[0]);
  });

  // The ground: lit from above, darker towards the front.
  const ground = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  ground.addColorStop(0, pal.ground);
  ground.addColorStop(1, 'rgba(20, 40, 25, 0.35)');
  ctx.fillStyle = ground;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

  // Each side of the world has its own colour cast over the whole land: overlay blends it into the greens and blues.
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = SIDE_COLOR[g.scene.side] ?? '#888';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// Floating motes in front of the plants: pollen in spring, glowing fireflies in summer.
function motes(ctx: CanvasRenderingContext2D, g: Garden, season: Season): void {
  const t = g.time;
  if (season === 'spring') {
    ctx.fillStyle = 'rgba(255, 244, 252, 0.85)';
    for (let i = 0; i < 36; i++) {
      const x = (i * 97.3 + t * (8 + (i % 5) * 3)) % W;
      const y = GROUND_Y * (0.15 + 0.7 * frac(i * 0.618)) + Math.sin(t * 1.1 + i) * 10;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (season === 'summer') {
    for (let i = 0; i < 30; i++) {
      const x = (i * 131.7 + Math.sin(t * 0.3 + i) * 40 + W) % W;
      const y = GROUND_Y * (0.3 + 0.6 * frac(i * 0.37)) + Math.sin(t * 0.9 + i * 2) * 12;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 12);
      glow.addColorStop(0, `rgba(255, 236, 140, ${0.6 * pulse})`);
      glow.addColorStop(1, 'rgba(255, 236, 140, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 12, y - 12, 24, 24);
      ctx.fillStyle = `rgba(255, 252, 214, ${0.4 + 0.6 * pulse})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Rain: a grey wash over the land and slanted streaks falling across it, fading in and out with the shower.
function drawRain(ctx: CanvasRenderingContext2D, g: Garden): void {
  const rain = rainIntensity(g);
  if (rain <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(70, 95, 120, ${0.16 * rain})`;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = `rgba(200, 225, 245, ${0.5 * rain})`;
  ctx.lineWidth = 1.2;
  const t = g.time;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = (i * 73.7 + t * 260) % W;
    const y = (i * 47.3 + t * 420) % (GROUND_Y + 40);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y - 14);
  }
  ctx.stroke();
  ctx.restore();
}

// A soft darkening towards the corners, like a lens, to pull the eye to the middle.
function vignette(ctx: CanvasRenderingContext2D): void {
  const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.75);
  v.addColorStop(0, 'rgba(20, 30, 20, 0)');
  v.addColorStop(1, 'rgba(20, 30, 20, 0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

export function draw(ctx: CanvasRenderingContext2D, g: Garden): void {
  const season = seasonAt(g.time);
  const pal = PALETTE[season];
  ctx.clearRect(0, 0, W, H);

  backdrop(ctx, g, season, pal);

  // Mulch: a strip of brown lignin chips on the ground. It fades as the chips break down.
  for (const m of g.mulch) {
    const strength = Math.max(0, 1 - m.t / MULCH_S);
    // Fed mulch is greener: it has turned into fertilizer.
    ctx.fillStyle = m.fed ? `rgba(110, 150, 60, ${0.9 * strength})` : `rgba(150, 102, 56, ${0.85 * strength})`;
    for (let i = -MULCH_REACH; i <= MULCH_REACH; i += 9) {
      const j = Math.sin(i * 12.9898 + m.x) * 0.5 + 0.5; // a fixed scatter per patch
      ctx.fillRect(m.x + i, GROUND_Y + 4 + j * 8, 5, 2.5);
    }
  }

  // Compost: a dark patch of rich soil that fades as it rots, with a grave for the first few seconds.
  for (const c of g.compost) {
    const strength = Math.max(0, 1 - c.t / COMPOST_S);
    ctx.fillStyle = `rgba(92, 64, 40, ${0.45 * strength})`;
    ctx.beginPath();
    ctx.ellipse(c.x, GROUND_Y + 6, COMPOST_REACH * 0.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    if (c.t < 6) emoji(ctx, '🪦', c.x, GROUND_Y - 6, 22, 1 - c.t / 6);
  }

  // 2.5D: each plant has a depth from its seed. Far plants stand a little higher on the ground, look a little
  // smaller and hazier, and are drawn first, so near plants overlap them. Sunlight comes from the left, so
  // every plant casts a shadow to the right.
  const depthOf = (p: Plant): number => mulberry32(p.seed ^ 0x2d5)();
  const ordered = [...g.plants].sort((x, y) => depthOf(y) - depthOf(x));
  for (const p of ordered) {
    const d = depthOf(p);
    const lift = d * 16;
    const scale = 1 - 0.18 * d;
    const h = heightOf(p);
    const ground = GROUND_Y - lift;
    // Cast shadow on the ground, stretched to the right and longer for taller plants.
    ctx.fillStyle = 'rgba(20, 35, 25, 0.2)';
    ctx.beginPath();
    ctx.ellipse(p.x + 4 + h * 0.16, ground + 2, 6 + h * 0.3, 3.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 1 - 0.2 * d;
    ctx.translate(0, -lift);
    ctx.translate(p.x, GROUND_Y);
    ctx.scale(scale, scale);
    ctx.translate(-p.x, -GROUND_Y);
    drawPlant(ctx, p, g.time, season, g.worldSeed);
    ctx.restore();
  }

  // Flame thrower bursts: a flame that flickers and fades in about a second and a half.
  for (const f of g.fires) {
    const life = 1 - f.t / 1.5;
    emoji(ctx, '🔥', f.x, GROUND_Y - 14, 30, Math.max(0, life));
  }

  // Mice on the ground, squirrels climbing and sitting in the trees. Drawn above the plants, below the mood icons.
  for (const a of g.animals) {
    const fade = Math.min(1, a.t / 1, (a.kind === 'mouse' ? 25 : 18) - a.t);
    emoji(ctx, a.kind === 'mouse' ? '🐭' : '🐿️', a.x, a.y, 22, Math.max(0, fade));
  }

  // Mood icons go last, so no plant can paint over them. They are bare emoji, with a soft light glow so they
  // read on any sky. In a crowded garden they get smaller, and seedlings get none.
  const count = g.plants.length;
  const size = count > 18 ? 16 : count > 10 ? 20 : 24;
  for (const p of g.plants) {
    if (p.grow < 0.12) continue;
    const my = GROUND_Y - heightOf(p) - 18;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
    ctx.shadowBlur = 5;
    emoji(ctx, MOOD[moodOf(p)], p.x, my, size);
    ctx.restore();
  }

  for (const l of g.leaves) {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.rot);
    emoji(ctx, l.emoji, 0, 0, 18);
    ctx.restore();
  }

  ctx.fillStyle = '#ffffff';
  for (const f of g.flakes) {
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  motes(ctx, g, season);
  drawRain(ctx, g);
  vignette(ctx);
}
