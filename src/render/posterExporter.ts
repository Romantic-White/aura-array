import { GALLERY_PRESETS } from '../data/gallery.ts';
import {
  APP_SUBTITLE,
  APP_TITLE,
  APP_VERSION,
  CORE_RADIUS,
  PALETTE,
  RING_CONFIGS,
  WORLD_RADIUS,
} from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import { SYNERGY_DEFS } from '../data/synergies.ts';
import { getWaveDef } from '../data/waves.ts';
import { TAU, getRingRadius, getSlotPosition } from '../sim/synergy.ts';
import type { GameState, RingIndex } from '../types/game.ts';
import { getPaperTextureTile } from './paperTexture.ts';
import { drawSpiritGlyph } from './spiritGlyphs.ts';

function drawTraditionalSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  chars: [string, string, string, string]
): void {
  ctx.save();
  ctx.translate(x, y);

  // Vermilion stamp block
  ctx.fillStyle = PALETTE.cinnabar;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, 6);
  ctx.fill();

  // Inner white frame
  ctx.strokeStyle = PALETTE.paperLight;
  ctx.lineWidth = 3;
  ctx.strokeRect(-size / 2 + 7, -size / 2 + 7, size - 14, size - 14);

  // Subtle cross hairline
  ctx.strokeStyle = 'rgba(245, 239, 228, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -size / 2 + 10);
  ctx.lineTo(0, size / 2 - 10);
  ctx.moveTo(-size / 2 + 10, 0);
  ctx.lineTo(size / 2 - 10, 0);
  ctx.stroke();

  // 4 seal characters (traditional right-to-left top-to-bottom order)
  ctx.fillStyle = PALETTE.paperLight;
  ctx.font = `700 ${Math.round(size * 0.34)}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const q = size * 0.21;
  ctx.fillText(chars[0], q, -q + 1);
  ctx.fillText(chars[1], q, q + 1);
  ctx.fillText(chars[2], -q, -q + 1);
  ctx.fillText(chars[3], -q, q + 1);

  ctx.restore();
}

function drawCornerFret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.lineTo(0, 0);
  ctx.lineTo(42, 0);
  ctx.moveTo(12, 32);
  ctx.lineTo(12, 12);
  ctx.lineTo(32, 12);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders a crisp 1600x2000 high-resolution Xuan-paper poster of the current formation
 * and downloads it as PNG.
 */
export function exportFormationPoster(state: GameState): void {
  const W = 1600;
  const H = 2000;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Tiled Xuan-paper texture background
  const tile = getPaperTextureTile();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(0, 0, W, H);
  }

  // Warm parchment edge vignette
  const vig = ctx.createRadialGradient(W / 2, H * 0.48, 300, W / 2, H * 0.48, 1200);
  vig.addColorStop(0, 'rgba(245, 239, 228, 0)');
  vig.addColorStop(1, 'rgba(182, 161, 130, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // 2. Double ink scroll frame & corner frets
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 52, W - 104, H - 104);
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(68, 68, W - 136, H - 136);

  drawCornerFret(ctx, 84, 84, 1, 1);
  drawCornerFret(ctx, W - 84, 84, -1, 1);
  drawCornerFret(ctx, 84, H - 84, 1, -1);
  drawCornerFret(ctx, W - 84, H - 84, -1, -1);

  // 3. Top Header
  const subtitle =
    state.mode === 'gallery'
      ? GALLERY_PRESETS.find((p) => p.id === state.activeGalleryId)?.name ?? '阵图图鉴'
      : `第 ${state.wave} 波 · ${getWaveDef(state.wave).title}`;

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 72px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  ctx.fillText(APP_TITLE, W / 2, 185);

  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = '500 22px "Georgia", serif';
  ctx.fillText(`${APP_SUBTITLE.toUpperCase()}  ·  v${APP_VERSION}`, W / 2, 232);

  // Subtle decorative divider with central vermilion diamond
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 266);
  ctx.lineTo(W / 2 - 24, 266);
  ctx.moveTo(W / 2 + 24, 266);
  ctx.lineTo(W / 2 + 260, 266);
  ctx.stroke();

  ctx.fillStyle = PALETTE.cinnabar;
  ctx.beginPath();
  ctx.moveTo(W / 2, 256);
  ctx.lineTo(W / 2 + 10, 266);
  ctx.lineTo(W / 2, 276);
  ctx.lineTo(W / 2 - 10, 266);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '600 34px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.fillText(subtitle, W / 2, 326);

  // 4. Center Hero: Full Vector Formation Render
  ctx.save();
  const centerX = W / 2;
  const centerY = 980;
  const scale = 1.46;
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  // Outer celestial compass dial
  const outerDialR = WORLD_RADIUS * 0.94;
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, outerDialR, 0, TAU);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const major = deg % 30 === 0;
    const mid = deg % 15 === 0;
    const len = major ? 12 : mid ? 7 : 3.5;
    ctx.strokeStyle = major ? 'rgba(39, 37, 35, 0.42)' : 'rgba(39, 37, 35, 0.16)';
    ctx.lineWidth = major ? 1.4 : 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * (outerDialR - len), Math.sin(rad) * (outerDialR - len));
    ctx.lineTo(Math.cos(rad) * outerDialR, Math.sin(rad) * outerDialR);
    ctx.stroke();
  }

  // Cardinal compass labels
  const cardinals: Array<[string, number]> = [
    ['子', -Math.PI / 2],
    ['卯', 0],
    ['午', Math.PI / 2],
    ['酉', Math.PI],
  ];
  ctx.fillStyle = 'rgba(39, 37, 35, 0.48)';
  ctx.font = '600 14px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, a] of cardinals) {
    ctx.fillText(label, Math.cos(a) * (outerDialR + 16), Math.sin(a) * (outerDialR + 16));
  }

  // Faint radial guide cross
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -outerDialR, Math.sin(a) * -outerDialR);
    ctx.lineTo(Math.cos(a) * outerDialR, Math.sin(a) * outerDialR);
    ctx.stroke();
  }

  // Quadrants (四象方阵)
  for (const q of state.synergy.quadrants) {
    ctx.save();
    ctx.fillStyle = 'rgba(212, 122, 46, 0.1)';
    ctx.strokeStyle = q.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    q.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Hexagram (六合星芒) or Tri-Formation sacred triangles
  if (state.synergy.hexagramActive && state.synergy.hexagramPoints.length === 6) {
    const pts = state.synergy.hexagramPoints;
    const tris: Array<[number, number, number, string]> = [
      [0, 2, 4, PALETTE.gold],
      [1, 3, 5, PALETTE.celadon],
    ];
    for (const [a, b, c, col] of tris) {
      ctx.save();
      ctx.fillStyle = col === PALETTE.gold ? 'rgba(197, 144, 50, 0.1)' : 'rgba(60, 148, 135, 0.1)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.lineTo(pts[c].x, pts[c].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    for (const tri of state.synergy.triads) {
      ctx.save();
      ctx.fillStyle = 'rgba(60, 148, 135, 0.1)';
      ctx.strokeStyle = tri.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tri.points[0].x, tri.points[0].y);
      ctx.lineTo(tri.points[1].x, tri.points[1].y);
      ctx.lineTo(tri.points[2].x, tri.points[2].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Opposition 180° tethers
  for (const link of state.synergy.oppositions) {
    ctx.save();
    ctx.strokeStyle = link.color;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(link.x1, link.y1);
    ctx.lineTo(link.x2, link.y2);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Radial alignment previews/rays
  for (const prev of state.synergy.alignmentPreviews) {
    ctx.save();
    ctx.strokeStyle = PALETTE.gold;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(prev.angle) * outerDialR, Math.sin(prev.angle) * outerDialR);
    ctx.stroke();
    ctx.restore();
  }

  // Concentric orbital rings
  for (let rIdx = 0; rIdx < 3; rIdx++) {
    const r = getRingRadius(rIdx as RingIndex);
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(39, 37, 35, 0.1)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Center Array Core + Taiji Harmony
  if (state.synergy.taijiActive) {
    ctx.save();
    ctx.rotate(state.time * 0.45);
    const tr = CORE_RADIUS + 20;
    ctx.strokeStyle = 'rgba(122, 87, 163, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, tr, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(45, 75, 106, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
    ctx.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = PALETTE.paperWhite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = PALETTE.celadon;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS - 6, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 18px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('阵眼', 0, 1);

  // Orbital Slots & Spirit Glyphs
  for (const ring of state.rings) {
    ring.slots.forEach((sp, slotIdx) => {
      const pos = getSlotPosition(ring, slotIdx);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (sp) {
        drawSpiritGlyph(ctx, SPIRIT_MAP[sp.defId], sp.tier, 22, state.time, 0);
      } else {
        ctx.fillStyle = PALETTE.paperLight;
        ctx.strokeStyle = 'rgba(39, 37, 35, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  ctx.restore();

  // 5. Bottom Metadata & Active Synergy Badges (supports all 10 synergies)
  const syn = state.synergy;
  const activeSynergies: Array<{ label: string; color: string }> = [];
  if (syn.baguaActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.bagua.name, color: SYNERGY_DEFS.bagua.color });
  }
  if (syn.hexagramActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.hexagram.name, color: SYNERGY_DEFS.hexagram.color });
  }
  if (syn.quadrants.length > 0) {
    activeSynergies.push({
      label: `${SYNERGY_DEFS.quadrant.name} ×${syn.quadrants.length}`,
      color: SYNERGY_DEFS.quadrant.color,
    });
  }
  if (syn.oppositions.length > 0) {
    activeSynergies.push({
      label: `${SYNERGY_DEFS.opposition.name} ×${syn.oppositions.length}`,
      color: SYNERGY_DEFS.opposition.color,
    });
  }
  if (syn.triads.length > 0) {
    activeSynergies.push({
      label: `${SYNERGY_DEFS.triad.name} ×${syn.triads.length}`,
      color: SYNERGY_DEFS.triad.color,
    });
  }
  if (syn.taijiActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.taiji.name, color: SYNERGY_DEFS.taiji.color });
  }
  if (syn.swordArrayActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.sword_array.name, color: SYNERGY_DEFS.sword_array.color });
  }
  if (syn.frostThunderActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.frost_thunder.name, color: SYNERGY_DEFS.frost_thunder.color });
  }
  if (syn.flameGuardActive) {
    activeSynergies.push({ label: SYNERGY_DEFS.flame_guard.name, color: SYNERGY_DEFS.flame_guard.color });
  }
  if (syn.alignmentCount > 0) {
    activeSynergies.push({
      label: `${SYNERGY_DEFS.alignment.name} · ${syn.alignmentCount}重`,
      color: SYNERGY_DEFS.alignment.color,
    });
  }

  // Horizontal ink divider above footer
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(130, 1620);
  ctx.lineTo(W - 130, 1620);
  ctx.stroke();

  // Left footer details: counts + ring directions
  let spiritCount = 0;
  let totalTiers = 0;
  for (const ring of state.rings) {
    for (const sp of ring.slots) {
      if (sp) {
        spiritCount += 1;
        totalTiers += sp.tier;
      }
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '600 28px "Noto Serif SC", "Songti SC", serif';
  ctx.fillText(`布阵器灵：${spiritCount} 枚  ·  总阶位：${totalTiers} 阶`, 140, 1686);

  const dirText = state.rings
    .map((r) => `${RING_CONFIGS[r.index].name}${r.dir === 1 ? '顺转↻' : '逆转↺'}`)
    .join('   ');
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = '500 23px "Noto Serif SC", "Songti SC", serif';
  ctx.fillText(dirText, 140, 1732);

  // Render active synergy pill badges (wrapping cleanly across 2 rows if many are active)
  let badgeX = 140;
  let badgeY = 1790;
  const maxBadgeRight = W - 310;
  ctx.font = '600 20px "Noto Serif SC", "Songti SC", serif';
  if (activeSynergies.length === 0) {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('尚无几何共鸣', badgeX, badgeY);
  } else {
    for (const badge of activeSynergies) {
      const tw = ctx.measureText(badge.label).width;
      const bw = tw + 28;
      const bh = 36;
      if (badgeX + bw > maxBadgeRight) {
        badgeX = 140;
        badgeY += 46;
      }
      ctx.fillStyle = 'rgba(251, 247, 239, 0.92)';
      ctx.strokeStyle = badge.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY - 26, bw, bh, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = badge.color;
      ctx.fillText(badge.label, badgeX + 14, badgeY - 1);
      badgeX += bw + 12;
    }
  }

  // Date & signature
  const today = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = 'rgba(90, 83, 74, 0.72)';
  ctx.font = '400 20px "Georgia", serif';
  ctx.fillText(`AURA ARRAY v${APP_VERSION}  ·  ${today}`, 140, 1906);

  // Traditional Vermilion Seal Stamp (bottom right)
  drawTraditionalSeal(ctx, W - 210, 1765, 134, ['器', '灵', '阵', '图']);

  // Trigger download
  const link = document.createElement('a');
  const slug =
    state.mode === 'gallery' ? state.activeGalleryId : `wave-${state.wave}`;
  link.download = `aura-array-${slug}-v${APP_VERSION}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
