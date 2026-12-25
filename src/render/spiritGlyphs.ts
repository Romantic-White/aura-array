import { PALETTE } from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import type { SpiritDef, SpiritId, SpiritTier } from '../types/game.ts';

const TAU = Math.PI * 2;
const iconUrlCache = new Map<string, string>();

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(197, 144, 50, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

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
  ctx.lineTo(x + r * 0.72, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.72, y);
  ctx.closePath();
}

function drawMiniBlade(ctx: CanvasRenderingContext2D, len: number, width: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -len);
  ctx.lineTo(width, len * 0.25);
  ctx.lineTo(0, len * 0.6);
  ctx.lineTo(-width, len * 0.25);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws a rich, luminous, multi-layered Chinese cultivation Spirit Artifact centered at (0, 0).
 * Visibly evolves across Tier 1 -> Tier 2 -> Tier 3 with floating ambient aura,
 * orbiting satellite runes/blades, double filigree frames, and vivid elemental geometry.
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

  // 1. Ambient colored cultivation aura halo (subtle on T1, radiant on T2/T3 & cast)
  const auraR = radius * (tier === 3 ? 1.72 : tier === 2 ? 1.52 : 1.38) + castFlash * radius * 0.35;
  const aura = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, auraR);
  aura.addColorStop(0, hexToRgba(primary, tier === 3 ? 0.3 : 0.18 + castFlash * 0.18));
  aura.addColorStop(0.55, hexToRgba(secondary, tier === 3 ? 0.14 : 0.08));
  aura.addColorStop(1, 'rgba(245, 239, 228, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, TAU);
  ctx.fill();

  // 2. Tier 2 / Tier 3 orbiting floating satellite runes outside the medallion
  if (tier >= 2) {
    ctx.save();
    const orbitR = radius * (tier === 3 ? 1.28 : 1.15);
    const satCount = tier === 3 ? 4 : 2;
    const speed = tier === 3 ? 1.15 : 0.85;
    for (let i = 0; i < satCount; i++) {
      const a = time * speed + (i / satCount) * TAU;
      // Curved micro-trail behind each satellite
      ctx.strokeStyle = hexToRgba(tier === 3 ? PALETTE.gold : primary, 0.34);
      ctx.lineWidth = Math.max(1.1, radius * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, orbitR, a - 0.52, a);
      ctx.stroke();

      const sx = Math.cos(a) * orbitR;
      const sy = Math.sin(a) * orbitR;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.gold : primary;
      drawDiamond(ctx, sx, sy, radius * (tier === 3 ? 0.15 : 0.12));
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Tier 3 rotating gilded celestial rune ring
  if (tier === 3) {
    ctx.save();
    ctx.rotate(-time * 0.55);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(1.1, radius * 0.065);
    ctx.setLineDash([radius * 0.28, radius * 0.15]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.15, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 4. Soft grounded drop shadow so spirit floats dimensionally above the Xuan paper
  ctx.save();
  ctx.fillStyle = 'rgba(39, 37, 35, 0.11)';
  ctx.beginPath();
  ctx.arc(0, radius * 0.1, radius * 0.98, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 5. Luminous jade/ivory medallion base with subtle radial tint
  const medGrad = ctx.createRadialGradient(-radius * 0.22, -radius * 0.24, radius * 0.08, 0, 0, radius * 0.98);
  medGrad.addColorStop(0, '#fffdf9');
  medGrad.addColorStop(0.75, PALETTE.paperWhite);
  medGrad.addColorStop(1, hexToRgba(primary, 0.14));
  ctx.fillStyle = medGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, TAU);
  ctx.fill();

  // Crisp outer filigree ring
  ctx.strokeStyle = primary;
  ctx.lineWidth = Math.max(1.4, radius * (tier === 3 ? 0.095 : 0.08));
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, TAU);
  ctx.stroke();

  // Delicate inner hairline ring on all tiers, gilded double ring on T2+
  ctx.strokeStyle = tier >= 2 ? (tier === 3 ? PALETTE.gold : secondary) : hexToRgba(primary, 0.32);
  ctx.lineWidth = Math.max(0.85, radius * (tier >= 2 ? 0.055 : 0.04));
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.81, 0, TAU);
  ctx.stroke();

  if (tier >= 2) {
    ctx.save();
    ctx.rotate(-time * 0.45);
    ctx.fillStyle = tier === 3 ? PALETTE.gold : primary;
    const count = tier === 3 ? 8 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      drawDiamond(ctx, Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96, radius * 0.1);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Spirit-specific lush multi-layered artifact motif
  const r = radius * 0.74;
  switch (def.id) {
    case 'celadon_sword': {
      // Orbiting miniature flying sword shards with curved celadon trails
      ctx.save();
      const orbitCount = tier === 1 ? 2 : tier === 2 ? 3 : 4;
      for (let i = 0; i < orbitCount; i++) {
        const a = time * 1.9 + (i / orbitCount) * TAU;
        ctx.strokeStyle = hexToRgba(secondary, 0.45);
        ctx.lineWidth = Math.max(1.0, r * 0.09);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.76, a - 0.65, a);
        ctx.stroke();
        ctx.save();
        ctx.translate(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76);
        ctx.rotate(a + Math.PI / 2);
        drawMiniBlade(ctx, r * 0.24, r * 0.08, secondary);
        ctx.restore();
      }
      ctx.restore();

      // Main floating celadon flying sword
      ctx.save();
      ctx.rotate(Math.sin(time * 2.2) * 0.1 - Math.PI / 4);
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.24, r * 0.12);
      ctx.lineTo(0, r * 0.44);
      ctx.lineTo(-r * 0.24, r * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = Math.max(1.0, r * 0.075);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.lineTo(0, r * 0.34);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(1.4, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, r * 0.34);
      ctx.lineTo(r * 0.36, r * 0.34);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'cinnabar_spring': {
      ctx.save();
      ctx.rotate(time * 0.75);
      const petals = tier === 1 ? 6 : tier === 2 ? 8 : 10;
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i / petals) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.2);
        ctx.quadraticCurveTo(r * 0.24, -r * 0.56, 0, -r * 0.96);
        ctx.quadraticCurveTo(-r * 0.24, -r * 0.56, 0, -r * 0.2);
        ctx.fill();
        ctx.restore();
      }
      // Counter-rotating gilded spark crown
      ctx.rotate(-time * 1.5);
      ctx.fillStyle = PALETTE.gold;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.075, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, TAU);
      ctx.fill();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'meteor_pivot': {
      ctx.save();
      ctx.rotate(-time * 0.9);
      // Twin sweeping comet arcs
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.5, r * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0.15, Math.PI * 1.15);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.cinnabar;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

      // Multi-pointed gilded star pivot
      ctx.fillStyle = primary;
      ctx.beginPath();
      const spikes = tier === 3 ? 8 : 4;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU;
        const dist = i % 2 === 0 ? r * 0.92 : r * 0.28;
        const x = Math.cos(a) * dist;
        const y = Math.sin(a) * dist;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.21, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'flame_wheel': {
      ctx.save();
      ctx.rotate(time * 1.55);
      const blades = tier === 1 ? 3 : tier === 2 ? 4 : 5;
      for (let i = 0; i < blades; i++) {
        ctx.save();
        ctx.rotate((i / blades) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : PALETTE.cinnabar;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, -0.38, 0.8);
        ctx.quadraticCurveTo(r * 0.28, r * 0.22, r * 0.36, -r * 0.22);
        ctx.closePath();
        ctx.fill();
        // Gilded inner flame tongue
        ctx.strokeStyle = secondary;
        ctx.lineWidth = Math.max(1.0, r * 0.085);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, -0.15, 0.55);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.3, r * 0.12);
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
      ctx.rotate(time * 0.5);
      // Translucent ice crystal fill
      ctx.fillStyle = hexToRgba(secondary, 0.22);
      drawPolygon(ctx, 6, r * 0.84, 0);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.stroke();

      // Inner counter-rotating hex star
      ctx.save();
      ctx.rotate(-time * 0.9);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.0, r * 0.085);
      drawPolygon(ctx, 6, r * 0.54, Math.PI / 6);
      ctx.stroke();
      ctx.restore();

      // 6 crystal snowflake spokes + tips
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        ctx.stroke();
        ctx.fillStyle = '#fffdf9';
        drawDiamond(ctx, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.11);
        ctx.fill();
      }
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.0, r * 0.08);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'taiji_yin': {
      ctx.save();
      ctx.rotate(-time * 1.0);
      // Swirling twin-arc indigo vortex
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(r * 0.26, -r * 0.12, r * 0.56, 0, TAU);
      ctx.fill();

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 0.16, r * 0.2, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.1);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, Math.PI * 0.35, Math.PI * 1.55);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'taiji_yang': {
      ctx.save();
      ctx.rotate(time * 1.05);
      const rays = tier === 1 ? 8 : 12;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU;
        ctx.strokeStyle = i % 2 === 0 ? primary : secondary;
        ctx.lineWidth = Math.max(1.2, r * (i % 2 === 0 ? 0.11 : 0.08));
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
        ctx.lineTo(Math.cos(a) * r * (i % 2 === 0 ? 0.96 : 0.8), Math.sin(a) * r * (i % 2 === 0 ? 0.96 : 0.8));
        ctx.stroke();
      }
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.54, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.14, r * 0.18, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'violet_thunder': {
      ctx.save();
      ctx.fillStyle = hexToRgba(secondary, 0.16);
      drawPolygon(ctx, 8, r * 0.86, Math.PI / 8 + time * 0.35);
      ctx.fill();
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      ctx.stroke();

      // Crackling micro-sparks around the talisman rim
      const sparkA = time * 4.5;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(0.9, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, sparkA, sparkA + 0.7);
      ctx.stroke();

      // Crisp geometric thunderbolt glyph
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(r * 0.14, -r * 0.84);
      ctx.lineTo(-r * 0.36, r * 0.04);
      ctx.lineTo(r * 0.05, r * 0.04);
      ctx.lineTo(-r * 0.18, r * 0.84);
      ctx.lineTo(r * 0.38, -r * 0.08);
      ctx.lineTo(-r * 0.02, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'star_wing': {
      ctx.save();
      const flap = Math.sin(time * 3.4) * 0.14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(flap);
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(r * 0.1, 0);
        ctx.quadraticCurveTo(r * 0.56, -r * 0.78, r * 0.96, -r * 0.24);
        ctx.quadraticCurveTo(r * 0.64, r * 0.04, r * 0.84, r * 0.34);
        ctx.quadraticCurveTo(r * 0.42, r * 0.28, r * 0.1, r * 0.18);
        ctx.closePath();
        ctx.fill();
        // Gilded feather vein
        ctx.strokeStyle = secondary;
        ctx.lineWidth = Math.max(0.9, r * 0.07);
        ctx.beginPath();
        ctx.moveTo(r * 0.18, 0);
        ctx.quadraticCurveTo(r * 0.52, -r * 0.34, r * 0.8, -r * 0.14);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = secondary;
      drawDiamond(ctx, 0, 0, r * 0.36);
      ctx.fill();
      ctx.fillStyle = '#fffdf9';
      drawDiamond(ctx, 0, 0, r * 0.16);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'aegis_seal': {
      ctx.save();
      ctx.fillStyle = 'rgba(70, 119, 168, 0.2)';
      drawPolygon(ctx, 6, r * 0.86, -Math.PI / 2);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.7, r * 0.13);
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      drawPolygon(ctx, 6, r * 0.5, -Math.PI / 2 + time * 0.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.gold;
      drawDiamond(ctx, 0, 0, r * 0.26);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'lotus_plate': {
      ctx.save();
      ctx.rotate(Math.sin(time * 1.2) * 0.08);
      const count = tier === 1 ? 6 : 8;
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate((i / count) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.14);
        ctx.quadraticCurveTo(r * 0.34, -r * 0.52, 0, -r * 0.92);
        ctx.quadraticCurveTo(-r * 0.34, -r * 0.52, 0, -r * 0.14);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.1, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'tri_instrument': {
      ctx.save();
      ctx.rotate(time * 0.65);
      ctx.fillStyle = hexToRgba(primary, 0.14);
      drawPolygon(ctx, 3, r * 0.86, -Math.PI / 2);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.stroke();

      ctx.rotate(-time * 1.3);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      drawPolygon(ctx, 3, r * 0.72, Math.PI / 2);
      ctx.stroke();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.1, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    // ==================== 8 枚新器灵专属矿彩几何纹样 ====================
    case 'return_talisman': {
      // 符箓 + 双向回旋剑弧
      ctx.save();
      ctx.rotate(time * 1.15);
      // Twin boomerang return arcs
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.3, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, -0.45, 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, Math.PI - 0.45, Math.PI + 0.85);
      ctx.stroke();
      // Arrow tips on return arcs
      const tipCount = tier === 3 ? 4 : 2;
      for (let i = 0; i < tipCount; i++) {
        const a = (i / tipCount) * TAU + 0.85;
        ctx.save();
        ctx.translate(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
        ctx.rotate(a + Math.PI / 2);
        drawMiniBlade(ctx, r * 0.22, r * 0.085, primary);
        ctx.restore();
      }
      ctx.restore();

      // Central slanted Daoist sword talisman scroll
      ctx.save();
      ctx.rotate(-0.22 + Math.sin(time * 2.4) * 0.06);
      ctx.fillStyle = '#fff9eb';
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.3, r * 0.1);
      ctx.beginPath();
      ctx.roundRect(-r * 0.34, -r * 0.68, r * 0.68, r * 1.36, r * 0.12);
      ctx.fill();
      ctx.stroke();

      // Vermilion/gold calligraphic zig-zag rune inside talisman
      ctx.strokeStyle = tier >= 2 ? PALETTE.cinnabar : primary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.46);
      ctx.lineTo(r * 0.18, -r * 0.14);
      ctx.lineTo(-r * 0.18, r * 0.1);
      ctx.lineTo(0, r * 0.46);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'ink_lotus': {
      // 尖瓣墨毒幽莲（翠墨外瓣 + 幽紫内芯 + 毒珠）
      ctx.save();
      ctx.rotate(time * 0.45);
      const outerPetals = tier === 1 ? 5 : tier === 2 ? 6 : 8;
      for (let i = 0; i < outerPetals; i++) {
        ctx.save();
        ctx.rotate((i / outerPetals) * TAU);
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.16);
        ctx.quadraticCurveTo(r * 0.26, -r * 0.48, 0, -r * 0.94);
        ctx.quadraticCurveTo(-r * 0.26, -r * 0.48, 0, -r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Floating poison spores on T2+
      if (tier >= 2) {
        ctx.rotate(-time * 1.1);
        ctx.fillStyle = secondary;
        const spores = tier === 3 ? 6 : 3;
        for (let i = 0; i < spores; i++) {
          const a = (i / spores) * TAU;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.09, 0, TAU);
          ctx.fill();
        }
      }
      // Dark ink calyx center
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#9fe2b8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'bamboo_ward': {
      // 三节翠竹灵障（立竹节 + 竹叶 + 拱形灵篱）
      ctx.save();
      // Protective jade barrier arc behind bamboo
      ctx.strokeStyle = hexToRgba(primary, 0.55);
      ctx.lineWidth = Math.max(1.8, r * 0.15);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.8, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();

      const stalks = tier === 1 ? 2 : 3;
      const xs = stalks === 2 ? [-r * 0.22, r * 0.22] : [-r * 0.34, 0, r * 0.34];
      for (let i = 0; i < xs.length; i++) {
        const sx = xs[i];
        const h = i === 1 && stalks === 3 ? r * 0.78 : r * 0.64;
        ctx.strokeStyle = i === 1 ? primary : '#2e7251';
        ctx.lineWidth = Math.max(2.1, r * 0.19);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(sx, h);
        ctx.lineTo(sx, -h);
        ctx.stroke();

        // Crisp bamboo node joints
        ctx.strokeStyle = '#fffdf9';
        ctx.lineWidth = Math.max(1.0, r * 0.08);
        for (const jy of [-h * 0.35, h * 0.28]) {
          ctx.beginPath();
          ctx.moveTo(sx - r * 0.12, jy);
          ctx.lineTo(sx + r * 0.12, jy);
          ctx.stroke();
        }
      }

      // Twin bamboo leaves on upper right
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.ellipse(r * 0.42, -r * 0.42, r * 0.28, r * 0.09, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, -r * 0.24, r * 0.25, r * 0.08, 0.55, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'thunder_pillar': {
      // 金刚伏雷镇杵（竖杵 + 金刚棱冠 + 环绕紫电护铠）
      ctx.save();
      // Crackling electric armor ring
      ctx.save();
      ctx.rotate(time * 2.1);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      ctx.setLineDash([r * 0.28, r * 0.18]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Central Vajra thunder pestle (symmetric top & bottom prongs)
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.34, -r * 0.38);
      ctx.lineTo(r * 0.14, -r * 0.22);
      ctx.lineTo(r * 0.14, r * 0.22);
      ctx.lineTo(r * 0.34, r * 0.38);
      ctx.lineTo(0, r * 0.92);
      ctx.lineTo(-r * 0.34, r * 0.38);
      ctx.lineTo(-r * 0.14, r * 0.22);
      ctx.lineTo(-r * 0.14, -r * 0.22);
      ctx.lineTo(-r * 0.34, -r * 0.38);
      ctx.closePath();
      ctx.fill();

      // Gilded center band & core gem
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.4, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, 0);
      ctx.lineTo(r * 0.32, 0);
      ctx.stroke();

      ctx.fillStyle = '#fffdf9';
      drawDiamond(ctx, 0, 0, r * 0.2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'frost_prism': {
      // 八棱寒晶折镜（双折射冰棱 + 分光三射线）
      ctx.save();
      // Refracted beam rays fanning out to the right
      const beamCount = tier === 3 ? 3 : 2;
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.095);
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, 0);
      ctx.lineTo(-r * 0.26, 0);
      ctx.stroke();
      for (let i = 0; i < beamCount; i++) {
        const spread = beamCount === 2 ? (i === 0 ? -0.45 : 0.45) : (i - 1) * 0.48;
        ctx.strokeStyle = i === 1 && beamCount === 3 ? '#fffdf9' : primary;
        ctx.lineWidth = Math.max(1.2, r * 0.09);
        ctx.beginPath();
        ctx.moveTo(r * 0.24, 0);
        ctx.lineTo(Math.cos(spread) * r * 0.9, Math.sin(spread) * r * 0.9);
        ctx.stroke();
      }

      // Faceted ice crystal prism body
      ctx.rotate(Math.sin(time * 1.4) * 0.08);
      ctx.fillStyle = hexToRgba(secondary, 0.42);
      drawPolygon(ctx, tier === 3 ? 8 : 6, r * 0.62, Math.PI / 6);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.6, r * 0.12);
      ctx.stroke();

      // Bright specular crystal ridge
      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = Math.max(1.1, r * 0.085);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.56);
      ctx.lineTo(0, r * 0.56);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'spirit_bell': {
      // 古朴紫冥编钟（钟钮 + 梯形紫金钟体 + 扩散音波弧）
      ctx.save();
      const sway = Math.sin(time * 2.6) * 0.1;
      ctx.rotate(sway);

      // Resonance soundwave arcs on both flanks
      const wavePulse = 0.45 + Math.sin(time * 4.2) * 0.35;
      ctx.strokeStyle = hexToRgba(secondary, wavePulse);
      ctx.lineWidth = Math.max(1.1, r * 0.09);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * r * 0.18, r * 0.08, r * 0.72, side > 0 ? -0.5 : Math.PI - 0.5, side > 0 ? 0.5 : Math.PI + 0.5);
        ctx.stroke();
      }

      // Bell suspension knob
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.4, r * 0.12);
      ctx.beginPath();
      ctx.arc(0, -r * 0.66, r * 0.16, Math.PI, TAU);
      ctx.stroke();

      // Bronze-violet bell body
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, -r * 0.54);
      ctx.lineTo(r * 0.34, -r * 0.54);
      ctx.quadraticCurveTo(r * 0.44, r * 0.12, r * 0.6, r * 0.52);
      ctx.quadraticCurveTo(0, r * 0.36, -r * 0.6, r * 0.52);
      ctx.quadraticCurveTo(-r * 0.44, r * 0.12, -r * 0.34, -r * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.2, r * 0.09);
      ctx.stroke();

      // Decorative gilded bell studs (枚)
      ctx.fillStyle = secondary;
      for (const bx of [-r * 0.22, 0, r * 0.22]) {
        ctx.beginPath();
        ctx.arc(bx, -r * 0.16, r * 0.065, 0, TAU);
        ctx.fill();
      }
      // Bell clapper bead
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, r * 0.62, r * 0.15, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'flame_phoenix': {
      // 展翼离火玄凰（赤金双翼 + 凤冠尾羽）
      ctx.save();
      const wingBeat = Math.sin(time * 3.8) * 0.14;
      // Flame halo behind wings
      ctx.fillStyle = hexToRgba(secondary, 0.22);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, TAU);
      ctx.fill();

      // Sweeping twin phoenix wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(wingBeat);
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(0, r * 0.14);
        ctx.quadraticCurveTo(r * 0.58, -r * 0.88, r * 0.96, -r * 0.32);
        ctx.quadraticCurveTo(r * 0.72, 0.04, r * 0.82, r * 0.26);
        ctx.quadraticCurveTo(r * 0.42, r * 0.18, 0, r * 0.36);
        ctx.closePath();
        ctx.fill();

        // Gilded feather highlight
        ctx.strokeStyle = secondary;
        ctx.lineWidth = Math.max(1.1, r * 0.085);
        ctx.beginPath();
        ctx.moveTo(r * 0.14, r * 0.06);
        ctx.quadraticCurveTo(r * 0.54, -r * 0.4, r * 0.82, -r * 0.22);
        ctx.stroke();
        ctx.restore();
      }

      // Crest & trailing tail flame
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.86);
      ctx.lineTo(r * 0.16, -r * 0.24);
      ctx.lineTo(0, r * 0.78);
      ctx.lineTo(-r * 0.16, -r * 0.24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fffdf9';
      ctx.beginPath();
      ctx.arc(0, -r * 0.12, r * 0.15, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'mirror_phantom': {
      // 八卦水银铜镜（鎏金八角镜框 + 水银幻影双弧）
      ctx.save();
      ctx.rotate(time * 0.4);
      ctx.fillStyle = hexToRgba(primary, 0.2);
      drawPolygon(ctx, 8, r * 0.88, Math.PI / 8);
      ctx.fill();
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(1.6, r * 0.125);
      ctx.stroke();
      ctx.restore();

      // Mercury reflective mirror core
      const mirGrad = ctx.createLinearGradient(-r * 0.55, -r * 0.55, r * 0.55, r * 0.55);
      mirGrad.addColorStop(0, '#ffffff');
      mirGrad.addColorStop(0.45, '#d6e3ef');
      mirGrad.addColorStop(1, primary);
      ctx.fillStyle = mirGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(1.1, r * 0.085);
      ctx.stroke();

      // Twin phantom reflection crescents inside the mirror
      ctx.save();
      ctx.rotate(-time * 0.9);
      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, -0.9, 0.45);
      ctx.stroke();
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, Math.PI - 0.9, Math.PI + 0.45);
      ctx.stroke();
      ctx.restore();

      // Phantom diamond center
      ctx.fillStyle = PALETTE.gold;
      drawDiamond(ctx, 0, 0, r * 0.16);
      ctx.fill();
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
    drawSpiritGlyph(ctx, SPIRIT_MAP[defId], tier, size * 0.35, 0.4, 0);
  }
  const url = canvas.toDataURL('image/png');
  iconUrlCache.set(key, url);
  return url;
}
