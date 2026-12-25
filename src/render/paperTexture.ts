import { PALETTE } from '../data/palette.ts';

let cachedTile: HTMLCanvasElement | null = null;
let cachedBackdrop: { w: number; h: number; canvas: HTMLCanvasElement } | null = null;

// Deterministic fast PRNG so paper texture is crisp, reproducible, and computed strictly once
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a pre-rendered offscreen Xuan-paper tile canvas.
 * Computed once and cached globally; never recomputed per frame.
 */
export function getPaperTextureTile(): HTMLCanvasElement {
  if (cachedTile) return cachedTile;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedTile = canvas;
    return canvas;
  }

  const rand = mulberry32(20260409);

  // Warm rice-paper base
  ctx.fillStyle = PALETTE.paperLight;
  ctx.fillRect(0, 0, size, size);

  // Soft cloudy parchment / tea-wash tonal variations (wrapped across edges for seamless tiling)
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 45 + rand() * 110;
    const warm = rand() > 0.45;
    const color = warm ? 'rgba(218, 203, 178, 0.14)' : 'rgba(255, 251, 243, 0.18)';

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(245, 239, 228, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine organic mulberry paper fibers
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 20;
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 6;
    const light = rand() > 0.52;
    ctx.strokeStyle = light ? 'rgba(255, 252, 245, 0.34)' : 'rgba(130, 114, 92, 0.085)';
    ctx.lineWidth = 0.5 + rand() * 0.7;

    const ex = x + Math.cos(angle) * len;
    const ey = y + Math.sin(angle) * len;
    const mx = (x + ex) * 0.5 - Math.sin(angle) * bend;
    const my = (y + ey) * 0.5 + Math.cos(angle) * bend;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // Ultra-subtle mineral speckles
  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 0.7 + rand() * 1.1;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(105, 92, 74, 0.055)' : 'rgba(255, 252, 246, 0.25)';
    ctx.fillRect(x, y, s, s);
  }

  cachedTile = canvas;
  return canvas;
}

function drawInkMountainRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'left' | 'right'
): void {
  ctx.save();
  const isLeft = side === 'left';

  // Far misty celadon-ink ridge
  const g1 = ctx.createLinearGradient(0, h * 0.62, 0, h);
  g1.addColorStop(0, 'rgba(60, 116, 108, 0.095)');
  g1.addColorStop(0.55, 'rgba(54, 72, 68, 0.045)');
  g1.addColorStop(1, 'rgba(39, 37, 35, 0.01)');
  ctx.fillStyle = g1;
  ctx.beginPath();
  if (isLeft) {
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.68);
    ctx.bezierCurveTo(w * 0.06, h * 0.63, w * 0.11, h * 0.72, w * 0.17, h * 0.77);
    ctx.bezierCurveTo(w * 0.22, h * 0.81, w * 0.27, h * 0.88, w * 0.34, h);
  } else {
    ctx.moveTo(w, h);
    ctx.lineTo(w, h * 0.66);
    ctx.bezierCurveTo(w * 0.94, h * 0.6, w * 0.88, h * 0.71, w * 0.82, h * 0.76);
    ctx.bezierCurveTo(w * 0.77, h * 0.82, w * 0.72, h * 0.89, w * 0.65, h);
  }
  ctx.closePath();
  ctx.fill();

  // Near darker ink peak
  const g2 = ctx.createLinearGradient(0, h * 0.74, 0, h);
  g2.addColorStop(0, 'rgba(39, 37, 35, 0.08)');
  g2.addColorStop(1, 'rgba(39, 37, 35, 0.015)');
  ctx.fillStyle = g2;
  ctx.beginPath();
  if (isLeft) {
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.79);
    ctx.bezierCurveTo(w * 0.05, h * 0.74, w * 0.1, h * 0.83, w * 0.15, h * 0.86);
    ctx.bezierCurveTo(w * 0.2, h * 0.89, w * 0.23, h * 0.94, w * 0.28, h);
  } else {
    ctx.moveTo(w, h);
    ctx.lineTo(w, h * 0.77);
    ctx.bezierCurveTo(w * 0.95, h * 0.73, w * 0.89, h * 0.82, w * 0.84, h * 0.86);
    ctx.bezierCurveTo(w * 0.79, h * 0.9, w * 0.76, h * 0.95, w * 0.71, h);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawAuspiciousCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flipX: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * flipX, scale);

  // Soft celadon-gold mist behind cloud
  const mist = ctx.createRadialGradient(0, 0, 8, 0, 0, 90);
  mist.addColorStop(0, 'rgba(197, 144, 50, 0.06)');
  mist.addColorStop(0.55, 'rgba(60, 148, 135, 0.045)');
  mist.addColorStop(1, 'rgba(245, 239, 228, 0)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.arc(0, 0, 90, 0, Math.PI * 2);
  ctx.fill();

  // Traditional cloud scroll filigree line
  ctx.strokeStyle = 'rgba(85, 76, 62, 0.14)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-78, 14);
  ctx.bezierCurveTo(-56, 14, -48, -6, -24, -6);
  ctx.bezierCurveTo(-10, -6, -6, -22, 12, -22);
  ctx.bezierCurveTo(28, -22, 34, -6, 22, 2);
  ctx.bezierCurveTo(14, 7, 6, 1, 10, -5);
  ctx.moveTo(22, 2);
  ctx.bezierCurveTo(42, 2, 54, 14, 76, 12);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(197, 144, 50, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-60, 22);
  ctx.bezierCurveTo(-30, 22, -16, 10, 8, 12);
  ctx.bezierCurveTo(28, 14, 42, 24, 66, 20);
  ctx.stroke();

  ctx.restore();
}

/**
 * Returns an offscreen-cached full-stage Xuan-paper + ink-wash mountain & cloud scroll backdrop.
 * Re-rendered strictly when stage dimensions change, never per frame.
 */
export function getInkWashBackdrop(width: number, height: number): HTMLCanvasElement {
  const w = Math.max(320, Math.floor(width));
  const h = Math.max(320, Math.floor(height));
  if (cachedBackdrop && cachedBackdrop.w === w && cachedBackdrop.h === h) {
    return cachedBackdrop.canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedBackdrop = { w, h, canvas };
    return canvas;
  }

  // 1. Tiled Xuan-paper fiber base
  const tile = getPaperTextureTile();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Soft celadon-gold ambient wash behind the central formation
  const cx = w / 2;
  const cy = h / 2;
  const minDim = Math.min(w, h);
  const centerGlow = ctx.createRadialGradient(cx, cy, minDim * 0.05, cx, cy, minDim * 0.56);
  centerGlow.addColorStop(0, 'rgba(255, 252, 246, 0.45)');
  centerGlow.addColorStop(0.55, 'rgba(246, 239, 226, 0.12)');
  centerGlow.addColorStop(0.85, 'rgba(205, 192, 168, 0.14)');
  centerGlow.addColorStop(1, 'rgba(176, 158, 128, 0.24)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, w, h);

  // 3. Corner ink-wash distant mountain ranges (远山淡墨)
  drawInkMountainRange(ctx, w, h, 'left');
  drawInkMountainRange(ctx, w, h, 'right');

  // 4. Upper-corner auspicious cloud scrolls (祥云纹)
  drawAuspiciousCloud(ctx, w * 0.23, h * 0.15, Math.min(1.05, minDim / 640), 1);
  drawAuspiciousCloud(ctx, w * 0.77, h * 0.16, Math.min(1.0, minDim / 640), -1);
  drawAuspiciousCloud(ctx, w * 0.25, h * 0.85, Math.min(0.88, minDim / 680), -1);
  drawAuspiciousCloud(ctx, w * 0.75, h * 0.84, Math.min(0.88, minDim / 680), 1);

  // 5. Subtle traditional scroll inner border corners
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  cachedBackdrop = { w, h, canvas };
  return canvas;
}
