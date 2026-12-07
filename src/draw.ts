import {
  COMPOST_REACH,
  COMPOST_S,
  GROUND_Y,
  MULCH_REACH,
  MULCH_S,
  H,
  W,
  heightOf,
  mulberry32,
  moodOf,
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

const MOOD: Record<Mood, string> = { happy: '😊', ok: '😐', sad: '😟', dying: '🥀' };
const TRUNK = '#6b4f36';

function emoji(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.globalAlpha = 1;
}

function tree(ctx: CanvasRenderingContext2D, p: Plant, pal: Palette, season: Season): void {
  const rnd = mulberry32(p.seed);
  const trunk = heightOf(p) * 0.26;
  const colors = season === 'autumn' ? [pal.leaf, pal.leafDark, pal.accent] : [pal.leaf, pal.leafDark];
  const tipSize = (4 + rnd() * 3) * p.size * Math.min(1, p.grow * 1.5);

  const branch = (x: number, y: number, len: number, ang: number, depth: number): void => {
    const x2 = x + Math.sin(ang) * len;
    const y2 = y - Math.cos(ang) * len;
    ctx.strokeStyle = TRUNK;
    ctx.lineWidth = Math.max(1, (4 - depth) * 2.2 * p.size);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (depth === 4) {
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)] ?? pal.leaf;
      ctx.beginPath();
      ctx.arc(x2, y2, tipSize, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const spread = 0.3 + rnd() * 0.25;
    const k = 0.66 + rnd() * 0.1;
    branch(x2, y2, len * k, ang - spread, depth + 1);
    branch(x2, y2, len * k, ang + spread, depth + 1);
  };
  branch(p.x, GROUND_Y, trunk, 0, 0);
}

function fern(ctx: CanvasRenderingContext2D, p: Plant, pal: Palette, season: Season): void {
  const rnd = mulberry32(p.seed);
  const h = heightOf(p);
  const n = 11;
  ctx.strokeStyle = season === 'autumn' ? pal.accent : pal.leaf;
  ctx.lineWidth = Math.max(1.2, 2 * p.size);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.7 + (rnd() - 0.5) * 0.12;
    const len = h * (0.75 + rnd() * 0.25);
    const bx = p.x;
    const by = GROUND_Y;
    const tx = bx + Math.cos(a) * len;
    const ty = by + Math.sin(a) * len;
    const cx = bx + Math.cos(a) * len * 0.55;
    const cy = by + Math.sin(a) * len * 0.85;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();
    for (let k = 1; k <= 6; k++) {
      const t = k / 7;
      const px = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cx + t * t * tx;
      const py = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * cy + t * t * ty;
      const L = len * 0.12 * (1 - t * 0.5);
      for (const s of [-1, 1]) {
        const la = a + s * 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(la) * L, py + Math.sin(la) * L);
        ctx.stroke();
      }
    }
  }
}

function slime(ctx: CanvasRenderingContext2D, p: Plant, time: number): void {
  const R = Math.max(4, heightOf(p) * 0.5 + 3);
  const cy = GROUND_Y - R * 0.8;
  const phase = (p.seed % 1000) / 160;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const th = (i / 32) * Math.PI * 2;
    const r = R * (1 + 0.1 * Math.sin(3 * th + time * 2.4 + phase) + 0.05 * Math.sin(5 * th - time * 1.7));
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

function mushroom(ctx: CanvasRenderingContext2D, p: Plant, season: Season): void {
  const h = heightOf(p);
  const stemH = h * 0.62;
  const capR = Math.max(3, h * 0.36);
  const capY = GROUND_Y - stemH;
  ctx.fillStyle = '#f2e8d5';
  ctx.fillRect(p.x - capR * 0.22, capY, capR * 0.44, stemH);
  ctx.fillStyle = season === 'autumn' ? '#e0743c' : '#d1495b';
  ctx.beginPath();
  ctx.ellipse(p.x, capY, capR, capR * 0.65, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (p.grow > 0.5) {
    ctx.fillStyle = '#fff7ea';
    for (const [dx, dy] of [[-0.45, -0.1], [0.2, -0.3], [0.5, 0.05]] as const) {
      ctx.beginPath();
      ctx.arc(p.x + dx * capR, capY + dy * capR, capR * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlant(ctx: CanvasRenderingContext2D, p: Plant, time: number, season: Season): void {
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
      tree(ctx, p, pal, season);
      break;
    case 'fern':
      fern(ctx, p, pal, season);
      break;
    case 'slime':
      slime(ctx, p, time);
      break;
    case 'mushroom':
      mushroom(ctx, p, season);
      break;
  }
}

export function draw(ctx: CanvasRenderingContext2D, g: Garden): void {
  const season = seasonAt(g.time);
  const pal = PALETTE[season];
  ctx.clearRect(0, 0, W, H);

  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND_Y);
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

  // Mulch: a strip of brown lignin chips on the ground. It fades as the chips break down.
  for (const m of g.mulch) {
    const strength = Math.max(0, 1 - m.t / MULCH_S);
    ctx.fillStyle = `rgba(150, 102, 56, ${0.85 * strength})`;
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

  for (const p of g.plants) {
    drawPlant(ctx, p, g.time, season);
    emoji(ctx, MOOD[moodOf(p)], p.x, GROUND_Y - heightOf(p) - 18, 16);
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
}
