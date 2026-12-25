import { PALETTE } from '../data/palette.ts';

let cachedTile: HTMLCanvasElement | null = null;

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
