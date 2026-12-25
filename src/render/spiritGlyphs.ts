import { PALETTE } from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import type { SpiritDef, SpiritId, SpiritTier } from '../types/game.ts';

const TAU = Math.PI * 2;
const iconUrlCache = new Map<string, string>();

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  rotation = 0
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * TAU;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.75, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.75, y);
  ctx.closePath();
}

/**
 * Draws a crisp procedural Chinese geometric Spirit Artifact emblem centered at (0, 0).
 * Visibly evolves across Tier 1 -> Tier 2 -> Tier 3 with double halos, petals, and rune rings.
 */
export function drawSpiritGlyph(
  ctx: CanvasRenderingContext2D,
  def: SpiritDef,
  tier: SpiritTier,
  radius: number,
  time: number,
  castFlash = 0
): void {
  const { primary, secondary } = def.visual;

  ctx.save();

  // Soft cast / Tier 3 radiant paper halo
  if (tier === 3 || castFlash > 0.05) {
    const glowR = radius * (1.35 + castFlash * 0.35);
    const g = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, glowR);
    g.addColorStop(0, tier === 3 ? 'rgba(197, 144, 50, 0.24)' : 'rgba(197, 144, 50, 0.14)');
    g.addColorStop(1, 'rgba(245, 239, 228, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, TAU);
    ctx.fill();
  }

  // Tier 3 rotating gilded outer rune ring
  if (tier === 3) {
    ctx.save();
    ctx.rotate(time * 0.55);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(1.1, radius * 0.065);
    ctx.setLineDash([radius * 0.26, radius * 0.16]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.18, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // 6 outer star ticks
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.gold : primary;
      drawDiamond(ctx, Math.cos(a) * radius * 1.18, Math.sin(a) * radius * 1.18, radius * 0.13);
      ctx.fill();
    }
    ctx.restore();
  }

  // Paper medallion base so glyph pops crisply against orbital rings
  ctx.fillStyle = PALETTE.paperWhite;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, TAU);
  ctx.fill();

  // Outer ring(s) evolving by tier
  ctx.strokeStyle = primary;
  ctx.lineWidth = Math.max(1.3, radius * (tier === 3 ? 0.095 : 0.08));
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, TAU);
  ctx.stroke();

  if (tier >= 2) {
    ctx.strokeStyle = tier === 3 ? PALETTE.gold : secondary;
    ctx.lineWidth = Math.max(0.95, radius * 0.055);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.8, 0, TAU);
    ctx.stroke();

    // 4 cardinal diamonds at Tier 2+
    ctx.save();
    ctx.rotate(-time * 0.4);
    ctx.fillStyle = tier === 3 ? PALETTE.gold : primary;
    const count = tier === 3 ? 8 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      drawDiamond(ctx, Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96, radius * 0.11);
      ctx.fill();
    }
    ctx.restore();
  }

  // Spirit-specific inner geometric motif
  const r = radius * 0.72;
  switch (def.id) {
    case 'celadon_sword': {
      ctx.save();
      ctx.rotate(Math.sin(time * 2.1) * 0.12 - Math.PI / 4);
      // Sweeping celadon arc
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, -Math.PI * 0.85, Math.PI * 0.35);
      ctx.stroke();

      // Main geometric flying sword
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.24, r * 0.15);
      ctx.lineTo(0, r * 0.42);
      ctx.lineTo(-r * 0.24, r * 0.15);
      ctx.closePath();
      ctx.fill();

      // Sword ridge & guard
      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.lineWidth = Math.max(0.9, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.75);
      ctx.lineTo(0, r * 0.3);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(1.3, r * 0.13);
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, r * 0.35);
      ctx.lineTo(r * 0.34, r * 0.35);
      ctx.stroke();

      // Extra flanking mini-blades at T2/T3
      if (tier >= 2) {
        ctx.fillStyle = secondary;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * r * 0.48, -r * 0.08);
          ctx.rotate(side * 0.22);
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.42);
          ctx.lineTo(r * 0.12, r * 0.14);
          ctx.lineTo(0, r * 0.28);
          ctx.lineTo(-r * 0.12, r * 0.14);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
      break;
    }

    case 'cinnabar_spring': {
      ctx.save();
      ctx.rotate(time * 0.7);
      const petals = tier === 1 ? 6 : tier === 2 ? 8 : 10;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * TAU;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.22);
        ctx.quadraticCurveTo(r * 0.22, -r * 0.56, 0, -r * 0.92);
        ctx.quadraticCurveTo(-r * 0.22, -r * 0.56, 0, -r * 0.22);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, TAU);
      ctx.fill();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'meteor_pivot': {
      ctx.save();
      ctx.rotate(-time * 0.85);
      // Curved comet tail arc
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.5, r * 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0.2, Math.PI * 1.35);
      ctx.stroke();

      // 4-point gilded star pivot
      ctx.fillStyle = primary;
      ctx.beginPath();
      const spikes = tier === 3 ? 8 : 4;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU;
        const dist = i % 2 === 0 ? r * 0.88 : r * 0.28;
        const x = Math.cos(a) * dist;
        const y = Math.sin(a) * dist;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'flame_wheel': {
      ctx.save();
      ctx.rotate(time * 1.35);
      const blades = tier === 1 ? 3 : tier === 2 ? 4 : 5;
      for (let i = 0; i < blades; i++) {
        ctx.save();
        ctx.rotate((i / blades) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.88, -0.35, 0.75);
        ctx.quadraticCurveTo(r * 0.28, r * 0.2, r * 0.36, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.3, r * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'frost_halo': {
      ctx.save();
      ctx.rotate(time * 0.45);
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.3, r * 0.11);
      drawPolygon(ctx, 6, r * 0.78, 0);
      ctx.stroke();
      if (tier >= 2) {
        ctx.strokeStyle = secondary;
        drawPolygon(ctx, 6, r * 0.52, Math.PI / 6);
        ctx.stroke();
      }
      // 6 snowflake spokes
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'taiji_yin': {
      ctx.save();
      ctx.rotate(-time * 0.9);
      // Dark indigo crescent moon / yin fish
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, TAU);
      ctx.fill();

      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(r * 0.28, -r * 0.12, r * 0.56, 0, TAU);
      ctx.fill();

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 0.16, r * 0.18, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, Math.PI * 0.4, Math.PI * 1.6);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'taiji_yang': {
      ctx.save();
      ctx.rotate(time * 0.9);
      const rays = tier === 1 ? 8 : 12;
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54);
        ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
        ctx.stroke();
      }
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.52, 0, TAU);
      ctx.fill();

      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.14, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'violet_thunder': {
      ctx.save();
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      drawPolygon(ctx, 8, r * 0.84, Math.PI / 8 + time * 0.3);
      ctx.stroke();

      // Crisp geometric thunderbolt glyph
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -r * 0.82);
      ctx.lineTo(-r * 0.34, r * 0.04);
      ctx.lineTo(r * 0.04, r * 0.04);
      ctx.lineTo(-r * 0.16, r * 0.82);
      ctx.lineTo(r * 0.36, -r * 0.08);
      ctx.lineTo(-r * 0.02, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'star_wing': {
      ctx.save();
      const flap = Math.sin(time * 3.0) * 0.12;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(flap);
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(r * 0.12, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.72, r * 0.94, -r * 0.25);
        ctx.quadraticCurveTo(r * 0.62, r * 0.04, r * 0.82, r * 0.32);
        ctx.quadraticCurveTo(r * 0.42, r * 0.26, r * 0.12, r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = secondary;
      drawDiamond(ctx, 0, 0, r * 0.34);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'aegis_seal': {
      ctx.save();
      ctx.fillStyle = 'rgba(70, 119, 168, 0.16)';
      drawPolygon(ctx, 6, r * 0.82, -Math.PI / 2);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.6, r * 0.13);
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      drawPolygon(ctx, 6, r * 0.46, -Math.PI / 2 + time * 0.4);
      ctx.stroke();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'lotus_plate': {
      ctx.save();
      ctx.rotate(Math.sin(time * 1.1) * 0.08);
      const count = tier === 1 ? 6 : 8;
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate((i / count) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.15);
        ctx.quadraticCurveTo(r * 0.32, -r * 0.5, 0, -r * 0.88);
        ctx.quadraticCurveTo(-r * 0.32, -r * 0.5, 0, -r * 0.15);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'tri_instrument': {
      ctx.save();
      ctx.rotate(time * 0.6);
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.3, r * 0.11);
      drawPolygon(ctx, 3, r * 0.84, -Math.PI / 2);
      ctx.stroke();

      ctx.rotate(-time * 1.2);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      drawPolygon(ctx, 3, r * 0.64, Math.PI / 2);
      ctx.stroke();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}

/**
 * Generates and caches a HiDPI PNG data URL of a spirit glyph for crisp DOM cards/bench slots.
 */
export function getSpiritIconDataUrl(defId: SpiritId, tier: SpiritTier = 1): string {
  const key = `${defId}_${tier}`;
  const cached = iconUrlCache.get(key);
  if (cached) return cached;

  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.translate(size / 2, size / 2);
    drawSpiritGlyph(ctx, SPIRIT_MAP[defId], tier, size * 0.36, 0.4, 0);
  }
  const url = canvas.toDataURL('image/png');
  iconUrlCache.set(key, url);
  return url;
}
