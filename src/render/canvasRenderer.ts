import { GALLERY_PRESETS } from '../data/gallery.ts';
import { CORE_RADIUS, PALETTE, TIER_NUMERALS, WORLD_RADIUS } from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import {
  TAU,
  computePlacementHints,
  computeSlotPreviewVisual,
  getRingRadius,
  getSlotPosition,
} from '../sim/synergy.ts';
import { loadFollowedPresets } from '../storage/wishlist.ts';
import type {
  BossArchetype,
  EnemyEntity,
  EnemyKind,
  GameState,
  PlacementHint,
  ProjectileEntity,
  RingIndex,
  SlotRef,
  SpiritId,
  SpiritInstance,
} from '../types/game.ts';
import { getInkWashBackdrop } from './paperTexture.ts';
import { drawSpiritGlyph } from './spiritGlyphs.ts';

export interface DragVisualState {
  spirit: SpiritInstance;
  from: SlotRef;
  worldX: number;
  worldY: number;
}

export interface PlacementGuideState {
  followedPresetIds: string[];
  activeDefId: SpiritId | null;
  dragPos?: { x: number; y: number } | null;
}

let sharedPlacementGuide: PlacementGuideState | null = null;

export function setPlacementGuide(guide: PlacementGuideState): void {
  sharedPlacementGuide = {
    followedPresetIds: [...guide.followedPresetIds],
    activeDefId: guide.activeDefId,
    dragPos: guide.dragPos ?? null,
  };
}

const BAGUA_TRIGRAMS = ['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷'] as const;
const EARTHLY_BRANCHES = [
  '子',
  '丑',
  '寅',
  '卯',
  '辰',
  '巳',
  '午',
  '未',
  '申',
  '酉',
  '戌',
  '亥',
] as const;

type FormationGradeKey = 'ren' | 'di' | 'tian' | 'xian';

const GRADE_META: Record<FormationGradeKey, { char: string; label: string; color: string }> = {
  ren: { char: '人', label: '人阵', color: '#4e6e62' },
  di: { char: '地', label: '地阵', color: '#2d8a7b' },
  tian: { char: '天', label: '天阵', color: '#4b63a8' },
  xian: { char: '仙', label: '仙阵', color: '#c94a38' },
};

function resolvePresetGrade(item: {
  grade?: FormationGradeKey;
  requiredCount?: number;
  placements?: readonly unknown[];
}): FormationGradeKey {
  if (item.grade === 'ren' || item.grade === 'di' || item.grade === 'tian' || item.grade === 'xian') {
    return item.grade;
  }
  const n = item.requiredCount ?? item.placements?.length ?? 0;
  if (n <= 3) return 'ren';
  if (n <= 5) return 'di';
  if (n <= 11) return 'tian';
  return 'xian';
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(197, 144, 50, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draws any of the 10 distinct Xuan-paper Chinese ink-wash demon archetypes (and 3 Boss variants)
 * centered at (cx, cy) with visual radius `r`. Reused both on the live battlefield and in Codex Tab 4!
 */
export function drawEnemyPortrait(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  cx: number,
  cy: number,
  r: number,
  t: number,
  bossArchetype?: BossArchetype,
  opts?: {
    angle?: number;
    hitFlash?: number;
    dashActive?: number;
    shieldRatio?: number;
  }
): void {
  const angle = opts?.angle ?? 0;
  const hitFlash = opts?.hitFlash ?? 0;
  const dashActive = opts?.dashActive ?? 0;
  const shieldRatio = opts?.shieldRatio ?? (kind === 'shielder' || bossArchetype === 'abyssal_sovereign' ? 1 : 0);
  const inkFill = hitFlash > 0.25 ? '#9e3b28' : PALETTE.ink;

  ctx.save();
  ctx.translate(cx, cy);

  switch (kind) {
    case 'wisp': {
      // 1. 墨点游魂：轻灵水墨蝌蚪滴 + 浅墨尾迹
      ctx.rotate(angle);
      const flick = Math.sin(t * 9) * (r * 0.24);
      ctx.fillStyle = 'rgba(39, 37, 35, 0.34)';
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0);
      ctx.quadraticCurveTo(-r * 1.45, flick, -r * 2.1, -flick * 0.6);
      ctx.quadraticCurveTo(-r * 1.2, -flick * 0.5, -r * 0.45, 0);
      ctx.fill();

      ctx.fillStyle = inkFill;
      ctx.beginPath();
      ctx.moveTo(r * 1.22, 0);
      ctx.quadraticCurveTo(0, r * 0.94, -r * 1.04, 0);
      ctx.quadraticCurveTo(0, -r * 0.94, r * 1.22, 0);
      ctx.fill();

      ctx.fillStyle = hitFlash > 0.2 ? PALETTE.gold : PALETTE.paperLight;
      ctx.beginPath();
      ctx.arc(r * 0.26, 0, Math.max(2, r * 0.24), 0, TAU);
      ctx.fill();
      break;
    }

    case 'spear': {
      // 2. 赤羽墨箭：细长朱红尾羽尖棱墨箭
      ctx.rotate(angle);
      if (dashActive > 0) {
        ctx.strokeStyle = 'rgba(201, 74, 56, 0.62)';
        ctx.lineWidth = Math.max(2.6, r * 0.28);
        ctx.beginPath();
        ctx.moveTo(-r * 2.3, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
      }
      // Twin crimson tail feathers
      ctx.fillStyle = PALETTE.cinnabar;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0);
      ctx.lineTo(-r * 1.38, r * 0.72);
      ctx.lineTo(-r * 0.88, 0);
      ctx.lineTo(-r * 1.38, -r * 0.72);
      ctx.closePath();
      ctx.fill();

      // Sharp ink dart spearhead
      ctx.fillStyle = dashActive > 0 ? '#6e2117' : inkFill;
      ctx.beginPath();
      ctx.moveTo(r * 1.56, 0);
      ctx.lineTo(-r * 0.55, r * 0.62);
      ctx.lineTo(-r * 0.25, 0);
      ctx.lineTo(-r * 0.55, -r * 0.62);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.paperLight;
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, 0);
      ctx.lineTo(r * 1.12, 0);
      ctx.stroke();
      break;
    }

    case 'ward': {
      // 3. 玄甲镇碑：厚重青铜墨方石碑 + 旋转石甲棱框
      ctx.save();
      ctx.rotate(-t * 0.55);
      ctx.strokeStyle = 'rgba(110, 96, 72, 0.68)';
      ctx.lineWidth = Math.max(1.6, r * 0.12);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.PI / 8;
        const px = Math.cos(a) * r * 1.18;
        const py = Math.sin(a) * r * 1.18;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      ctx.rotate(t * 0.42);
      const s = r * 0.92;
      ctx.fillStyle = inkFill;
      ctx.beginPath();
      ctx.roundRect(-s, -s, s * 2, s * 2, Math.max(2.5, r * 0.18));
      ctx.fill();

      ctx.strokeStyle = '#b49a6c';
      ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.strokeRect(-s * 0.72, -s * 0.72, s * 1.44, s * 1.44);

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(1.2, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(-s * 0.44, 0);
      ctx.lineTo(s * 0.44, 0);
      ctx.moveTo(0, -s * 0.44);
      ctx.lineTo(0, s * 0.44);
      ctx.stroke();

      ctx.fillStyle = PALETTE.gold;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * s * 0.78, sy * s * 0.78, Math.max(1.5, r * 0.11), 0, TAU);
          ctx.fill();
        }
      }
      break;
    }

    case 'splitter': {
      // 4. 子母墨茧：饱满紫黑双核墨茧 + 两颗亮紫妖瞳脉动
      const pulse = 1 + Math.sin(t * 5.2) * 0.07;
      ctx.scale(pulse, 1 / pulse);

      // Silky outer violet cocoon aura
      ctx.fillStyle = 'rgba(109, 79, 161, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.98, 0, 0, TAU);
      ctx.fill();

      // Plump dark-violet cocoon body
      ctx.fillStyle = hitFlash > 0.25 ? '#8f3f7a' : '#322347';
      ctx.strokeStyle = '#8b63c2';
      ctx.lineWidth = Math.max(1.5, r * 0.12);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.06, r * 0.86, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Silk thread cross-bands
      ctx.strokeStyle = 'rgba(214, 179, 255, 0.36)';
      ctx.lineWidth = Math.max(1.0, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.55);
      ctx.quadraticCurveTo(0, 0, r * 0.65, r * 0.55);
      ctx.moveTo(-r * 0.65, r * 0.55);
      ctx.quadraticCurveTo(0, 0, r * 0.65, -r * 0.55);
      ctx.stroke();

      // Twin pulsating luminous violet demon eyes
      const eyeGlow = 0.75 + Math.sin(t * 7.5) * 0.25;
      for (const ex of [-r * 0.34, r * 0.34]) {
        ctx.fillStyle = `rgba(218, 178, 255, ${eyeGlow.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, 0, r * 0.26, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fffdf9';
        ctx.beginPath();
        ctx.arc(ex, 0, r * 0.11, 0, TAU);
        ctx.fill();
      }
      break;
    }

    case 'healer': {
      // 5. 青瘴巫灯：悬飘碧青鬼火灯笼 + 外圈旋转碧青咒符环
      const bob = Math.sin(t * 4.2) * (r * 0.12);
      ctx.translate(0, bob);

      // Rotating dotted celadon curse-talisman halo
      ctx.save();
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = 'rgba(60, 148, 135, 0.78)';
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.setLineDash([r * 0.38, r * 0.24]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7cdbc8';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18, Math.max(1.8, r * 0.14), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // Lantern frame & cap
      ctx.fillStyle = hitFlash > 0.25 ? '#489e8c' : '#1f524a';
      ctx.strokeStyle = '#7ad4c4';
      ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.96);
      ctx.quadraticCurveTo(r * 0.78, -r * 0.35, r * 0.56, r * 0.62);
      ctx.lineTo(0, r * 0.94);
      ctx.lineTo(-r * 0.56, r * 0.62);
      ctx.quadraticCurveTo(-r * 0.78, -r * 0.35, 0, -r * 0.96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner glowing jade ghost-flame
      const flameG = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 0.55);
      flameG.addColorStop(0, '#f4fffb');
      flameG.addColorStop(0.55, '#62d4bd');
      flameG.addColorStop(1, 'rgba(60, 148, 135, 0)');
      ctx.fillStyle = flameG;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, TAU);
      ctx.fill();
      break;
    }

    case 'shielder': {
      // 6. 金钟墨傀：古铜金边六角甲傀 + 实心亮金前盾弧
      ctx.save();
      ctx.rotate(angle);
      if (shieldRatio > 0.01) {
        // Bold solid gilded front shield arc facing movement/core
        ctx.strokeStyle = 'rgba(229, 170, 56, 0.38)';
        ctx.lineWidth = Math.max(6, r * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.18, -1.05, 1.05);
        ctx.stroke();

        ctx.strokeStyle = '#e5a832';
        ctx.lineWidth = Math.max(2.6, r * 0.22);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.18, -1.02, 1.02);
        ctx.stroke();

        ctx.strokeStyle = '#fff9df';
        ctx.lineWidth = Math.max(1.1, r * 0.09);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, -0.82, 0.82);
        ctx.stroke();
      }
      ctx.restore();

      // Bronze-ink hexagonal golem body
      ctx.fillStyle = hitFlash > 0.25 ? '#9c6e2a' : '#3a332a';
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(1.9, r * 0.14);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        const px = Math.cos(a) * r * 0.94;
        const py = Math.sin(a) * r * 0.94;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner bronze bell seal
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, TAU);
      ctx.fill();
      break;
    }

    case 'blinker': {
      // 7. 影墨折鬼：诡谲靛紫折纸鬼影 + 残影重影
      ctx.rotate(angle);
      // Translucent trailing ghost afterimages
      for (let gIdx = 2; gIdx >= 1; gIdx--) {
        ctx.save();
        ctx.translate(-gIdx * r * 0.56, Math.sin(t * 7 + gIdx) * r * 0.16);
        ctx.globalAlpha = gIdx === 2 ? 0.2 : 0.38;
        ctx.fillStyle = '#5c4c8e';
        ctx.beginPath();
        ctx.moveTo(r * 1.15, 0);
        ctx.lineTo(-r * 0.25, r * 0.84);
        ctx.lineTo(-r * 0.85, r * 0.22);
        ctx.lineTo(-r * 0.55, 0);
        ctx.lineTo(-r * 0.85, -r * 0.22);
        ctx.lineTo(-r * 0.25, -r * 0.84);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Origami indigo-violet phantom body
      ctx.fillStyle = hitFlash > 0.25 ? '#7554a6' : '#354363';
      ctx.strokeStyle = '#9a84d6';
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(-r * 0.2, r * 0.88);
      ctx.lineTo(-r * 0.85, r * 0.22);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r * 0.85, -r * 0.22);
      ctx.lineTo(-r * 0.2, -r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing fold crease & spectral eye
      ctx.strokeStyle = '#d5c7ff';
      ctx.lineWidth = Math.max(1.1, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, 0);
      ctx.lineTo(r * 0.96, 0);
      ctx.stroke();
      ctx.fillStyle = '#e7ddff';
      ctx.beginPath();
      ctx.arc(r * 0.34, 0, Math.max(1.8, r * 0.16), 0, TAU);
      ctx.fill();
      break;
    }

    case 'bomber': {
      // 8. 赤煞自爆符：剧烈搏动朱砂红煞符球 + 警戒红圈
      const throb = 1 + Math.sin(t * 13) * 0.11;
      // Faint crimson danger radius halo
      ctx.strokeStyle = `rgba(212, 72, 47, ${(0.28 + Math.sin(t * 10) * 0.14).toFixed(3)})`;
      ctx.fillStyle = 'rgba(212, 72, 47, 0.09)';
      ctx.lineWidth = Math.max(1.3, r * 0.1);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.48, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.scale(throb, throb);
      ctx.fillStyle = hitFlash > 0.25 ? '#ff9466' : '#c93c28';
      ctx.strokeStyle = '#f5c049';
      ctx.lineWidth = Math.max(1.8, r * 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Inner calligraphic wrath cross-seal
      ctx.fillStyle = '#fff5e0';
      ctx.font = `700 ${Math.max(10, Math.round(r * 0.95))}px "Noto Serif SC", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('煞', 0, 1);
      break;
    }

    case 'treasure': {
      // 9. 鎏金藏宝匣：闪耀鎏金古币纹玉匣 + 醒目「宝」字金印 + 金光星芒
      const shimmer = 0.72 + Math.sin(t * 6.5) * 0.28;
      // Warm golden halo
      const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.65);
      halo.addColorStop(0, `rgba(245, 198, 72, ${(0.45 * shimmer).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(245, 198, 72, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, TAU);
      ctx.fill();

      // Orbiting gold glints
      ctx.fillStyle = '#fff4c2';
      for (let i = 0; i < 4; i++) {
        const a = t * 2.2 + (i / 4) * TAU;
        const gx = Math.cos(a) * r * 1.24;
        const gy = Math.sin(a) * r * 1.24;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(1.6, r * 0.13), 0, TAU);
        ctx.fill();
      }

      // Ornate gilded treasure chest frame
      const w = r * 1.05;
      const h = r * 0.88;
      const boxGrad = ctx.createLinearGradient(-w, -h, w, h);
      boxGrad.addColorStop(0, '#fff4cc');
      boxGrad.addColorStop(0.45, '#e8ae38');
      boxGrad.addColorStop(1, '#b57414');
      ctx.fillStyle = hitFlash > 0.25 ? '#fff8dd' : boxGrad;
      ctx.strokeStyle = '#7d4a08';
      ctx.lineWidth = Math.max(1.7, r * 0.12);
      ctx.beginPath();
      ctx.roundRect(-w, -h, w * 2, h * 2, Math.max(3, r * 0.22));
      ctx.fill();
      ctx.stroke();

      // Inner coin-notch border
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = Math.max(1.1, r * 0.08);
      ctx.strokeRect(-w * 0.76, -h * 0.72, w * 1.52, h * 1.44);

      // Vermilion 「宝」 imperial stamp
      ctx.fillStyle = '#9e2716';
      ctx.font = `700 ${Math.max(11, Math.round(r * 0.96))}px "Noto Serif SC", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('宝', 0, 1);
      break;
    }

    case 'boss': {
      // 10. 三大首领差异化巨型双层篆刻方印 + 旋转护印光轮
      const arch: BossArchetype = bossArchetype ?? 'seal_warden';
      const primaryColor =
        arch === 'crimson_tyrant'
          ? PALETTE.cinnabar
          : arch === 'abyssal_sovereign'
            ? PALETTE.violet
            : PALETTE.ink;
      const accentColor =
        arch === 'crimson_tyrant'
          ? '#f5b841'
          : arch === 'abyssal_sovereign'
            ? '#b697eb'
            : PALETTE.gold;
      const glyph = arch === 'crimson_tyrant' ? '煞' : arch === 'abyssal_sovereign' ? '尊' : '镇';

      // Rotating outer lotus / ember / rune halo
      ctx.save();
      ctx.rotate(-t * 0.55);
      for (let k = 0; k < 8; k++) {
        ctx.save();
        ctx.rotate((k / 8) * TAU);
        ctx.fillStyle =
          k % 2 === 0 ? hexToRgba(primaryColor, 0.36) : hexToRgba(accentColor, 0.28);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.78);
        ctx.quadraticCurveTo(r * 0.32, -r * 1.24, 0, -r * 1.46);
        ctx.quadraticCurveTo(-r * 0.32, -r * 1.24, 0, -r * 0.78);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Abyssal Sovereign luminous protective shield halo
      if (arch === 'abyssal_sovereign' && shieldRatio > 0.01) {
        ctx.save();
        ctx.rotate(t * 0.7);
        ctx.strokeStyle = 'rgba(229, 170, 56, 0.78)';
        ctx.lineWidth = Math.max(2.6, r * 0.12);
        ctx.setLineDash([r * 0.45, r * 0.2]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Giant double-layered engraved imperial square seal
      ctx.save();
      ctx.rotate(t * 0.32);
      const s = r * 0.94;
      ctx.fillStyle = hitFlash > 0.25 ? '#9e3b28' : arch === 'crimson_tyrant' ? '#5e1a12' : arch === 'abyssal_sovereign' ? '#271e3d' : PALETTE.ink;
      ctx.beginPath();
      ctx.roundRect(-s, -s, s * 2, s * 2, Math.max(4, r * 0.18));
      ctx.fill();

      ctx.strokeStyle = arch === 'seal_warden' ? PALETTE.gold : primaryColor;
      ctx.lineWidth = Math.max(2.4, r * 0.1);
      ctx.strokeRect(-s + 3, -s + 3, (s - 3) * 2, (s - 3) * 2);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(1.4, r * 0.06);
      ctx.strokeRect(-s * 0.58, -s * 0.58, s * 1.16, s * 1.16);
      ctx.restore();

      ctx.fillStyle = arch === 'crimson_tyrant' ? '#ffe7a6' : PALETTE.paperLight;
      ctx.font = `700 ${Math.max(13, Math.round(r * 0.64))}px "Noto Serif SC", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, 0, 1);
      break;
    }
  }

  ctx.restore();
}

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private cssWidth = 800;
  private cssHeight = 600;
  private dpr = 1;
  private centerX = 400;
  private centerY = 300;
  private worldScale = 1;
  private layoutMode: GameState['mode'] = 'title';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas2D context unavailable');
    }
    this.ctx = ctx;
    this.resize();
  }

  setPlacementGuide(guide: PlacementGuideState): void {
    setPlacementGuide(guide);
  }

  private recomputeProjection(): void {
    const vw = typeof window !== 'undefined' ? window.innerWidth : this.cssWidth;
    const vh = typeof window !== 'undefined' ? window.innerHeight : this.cssHeight;
    const isMobileLandscape = vh <= 560 && vw > vh;

    if (this.layoutMode === 'play' && !isMobileLandscape && this.cssWidth >= 961) {
      const leftReserve = this.cssWidth >= 1160 ? 238 : 210;
      const rightReserve = this.cssWidth >= 1160 ? 342 : 286;
      const availW = Math.max(320, this.cssWidth - leftReserve - rightReserve);
      const availH = this.cssHeight;
      this.centerX = leftReserve + availW / 2;
      this.centerY = availH * 0.5;
      const minSide = Math.min(availW, availH);
      this.worldScale = (minSide * 0.452) / WORLD_RADIUS;
    } else if (this.layoutMode === 'play' && isMobileLandscape) {
      // Mobile landscape left-column split: full-size concentric disc centered cleanly below floating HUD pill
      this.centerX = this.cssWidth * 0.5;
      this.centerY = this.cssHeight * 0.545;
      const minSide = Math.min(this.cssWidth, this.cssHeight);
      this.worldScale = (minSide * 0.435) / WORLD_RADIUS;
    } else if (this.layoutMode === 'play') {
      // Mobile portrait / compact tablet: maximize short edge so all 3 rings & 18 slots are large and easy to tap
      this.centerX = this.cssWidth * 0.5;
      this.centerY = this.cssHeight * 0.525;
      const minSide = Math.min(this.cssWidth, this.cssHeight);
      const fillRatio = this.cssWidth < 640 ? 0.488 : 0.48;
      this.worldScale = (minSide * fillRatio) / WORLD_RADIUS;
    } else if (this.layoutMode === 'gallery') {
      // Center and enlarge formation cleanly inside the Codex live-preview frame (~84% height fill)
      this.centerX = this.cssWidth * 0.5;
      this.centerY = this.cssHeight * 0.515;
      const minSide = Math.min(this.cssWidth, this.cssHeight);
      this.worldScale = (minSide * 0.514) / WORLD_RADIUS;
    } else {
      this.centerX = this.cssWidth / 2;
      this.centerY = this.cssHeight * 0.5;
      const minSide = Math.min(this.cssWidth, this.cssHeight);
      this.worldScale = (minSide * 0.446) / WORLD_RADIUS;
    }
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    if (w !== this.cssWidth || h !== this.cssHeight || dpr !== this.dpr) {
      this.cssWidth = w;
      this.cssHeight = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }

    this.recomputeProjection();
  }

  clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.centerX) / this.worldScale,
      y: (sy - this.centerY) / this.worldScale,
    };
  }

  worldToClient(worldX: number, worldY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + this.centerX + worldX * this.worldScale,
      y: rect.top + this.centerY + worldY * this.worldScale,
    };
  }

  getRingSlotClientCenter(
    state: GameState,
    ringIndex: RingIndex,
    slotIndex: number
  ): { x: number; y: number; radius: number } {
    const pos = getSlotPosition(state.rings[ringIndex], slotIndex);
    const pt = this.worldToClient(pos.x, pos.y);
    return {
      x: pt.x,
      y: pt.y,
      radius: 26 * this.worldScale,
    };
  }

  hitTestRingSlot(
    state: GameState,
    worldX: number,
    worldY: number,
    isTouch = false
  ): SlotRef | null {
    const hitRadius = isTouch || this.cssWidth < 961 ? 42 : 31;
    let best: SlotRef | null = null;
    let bestDist = hitRadius;

    for (const ring of state.rings) {
      for (let i = 0; i < ring.slots.length; i++) {
        const pos = getSlotPosition(ring, i);
        const d = Math.hypot(worldX - pos.x, worldY - pos.y);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: 'ring', ring: ring.index, slot: i };
        }
      }
    }
    return best;
  }

  render(state: GameState, dragVisual: DragVisualState | null): void {
    if (this.layoutMode !== state.mode) {
      this.layoutMode = state.mode;
      this.recomputeProjection();
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Cached offscreen Xuan-paper + ink-wash landscape & cloud backdrop
    const backdrop = getInkWashBackdrop(this.cssWidth, this.cssHeight);
    ctx.drawImage(backdrop, 0, 0, this.cssWidth, this.cssHeight);

    // 2. Transform into centered world space (with subtle micro-shake on Thunder Strike / hits)
    const shakeMag = state.screenShake > 0.1 ? state.screenShake : 0;
    const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    ctx.translate(this.centerX + shakeX, this.centerY + shakeY);
    ctx.scale(this.worldScale, this.worldScale);

    // 3. Watercolor ink-wash splatters on Xuan paper (fading below geometry)
    this.drawInkSplatters(ctx, state);

    // 4. Outer celestial astrolabe & Bagua halo
    this.drawCompassDial(ctx, state);

    // 5. Concentric orbital rings & spirit motion ribbon trails
    this.drawOrbitalRings(ctx, state);

    // 5b. Signature Immortal Formation battlefield auras (persistent while required core spirits stay placed)
    this.drawImmortalFormationAuras(ctx, state);

    // 6. All geometric synergy polygons, hexagram, quadrants, triads, tethers & cross-ring intersections
    this.drawSynergies(ctx, state);
    this.drawIntersections(ctx, state);

    // 7. Expanding/contracting geometric ripples
    this.drawRipples(ctx, state);

    // 8. Rotating 玄盾法印 shield arcs, 翠竹灵障 bamboo screens, 寒晶折镜 prism arcs & 听雷域
    this.drawShieldArcs(ctx, state);
    this.drawBambooArcs(ctx, state);
    this.drawPrismArcs(ctx, state);
    this.drawSpiritBellAuras(ctx, state);

    // 9. Center Array Core (lotus mandala + rotating rune rings + live Taiji emblem)
    this.drawArrayCore(ctx, state);

    // 10. Orbiting phantom swords (万剑归宗), Flame Phoenix orbiters & hovered/selected spirit reach preview
    this.drawPhantomSwords(ctx, state);
    this.drawPhoenixOrbiters(ctx, state);
    this.drawSelectedRangePreview(ctx, state);

    // 11. Orbital slots, followed-preset blueprint ghosts, live synergy hints, hover preview & Spirit Artifacts
    this.drawHoverPlacementPreview(ctx, state, dragVisual);
    this.drawFollowedBlueprintGhosts(ctx, state);
    this.drawOrbitalSlots(ctx, state, dragVisual);
    this.drawFollowedActivePlacementGuide(ctx, state, dragVisual);

    // 12. Stylized Ink Demons (水墨妖潮)
    for (const enemy of state.enemies) {
      this.drawEnemy(ctx, enemy, state.time);
    }

    // 13. Projectiles & curved trails
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj);
    }

    // 14. Violet & Frost-Thunder chain lightning bolts
    this.drawLightningBolts(ctx, state);

    // 15. Particles, flying essence orbs & floating callouts
    this.drawParticles(ctx, state);
    this.drawEssenceOrbs(ctx, state);
    this.drawCallouts(ctx, state);

    // 16. Active drag ghost
    if (dragVisual) {
      ctx.save();
      ctx.translate(dragVisual.worldX, dragVisual.worldY);
      ctx.globalAlpha = 0.94;
      drawSpiritGlyph(ctx, SPIRIT_MAP[dragVisual.spirit.defId], dragVisual.spirit.tier, 26, state.time, 0.35);
      ctx.restore();
    }

    ctx.restore();

    // 17. Screen-space kill-streak calligraphy seal (only when streak >= 5 in combat)
    this.drawKillStreakBanner(ctx, state);
  }

  private drawInkSplatters(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const sp of state.inkSplatters) {
      const ratio = Math.max(0, sp.life / sp.maxLife);
      const bloom = Math.min(1, (1 - ratio) * 7 + 0.45);
      const alpha = Math.min(0.22, ratio * 0.28);
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rotation);
      ctx.globalAlpha = alpha;

      // Soft bleeding watercolor halo
      const g = ctx.createRadialGradient(0, 0, sp.radius * 0.1, 0, 0, sp.radius * 1.45 * bloom);
      g.addColorStop(0, sp.color);
      g.addColorStop(0.65, hexToRgba(sp.color, 0.45));
      g.addColorStop(1, 'rgba(39, 37, 35, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, sp.radius * 1.45 * bloom, 0, TAU);
      ctx.fill();

      // Organic splashed satellite ink droplets
      ctx.fillStyle = sp.color;
      for (const lobe of sp.lobes) {
        ctx.beginPath();
        ctx.arc(
          Math.cos(lobe.angle) * lobe.dist * bloom,
          Math.sin(lobe.angle) * lobe.dist * bloom,
          lobe.r * bloom,
          0,
          TAU
        );
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawCompassDial(ctx: CanvasRenderingContext2D, state: GameState): void {
    const outerR = WORLD_RADIUS * 0.95;
    const baguaActive = state.synergy.baguaActive;

    // Subtle luminous arena ground aura
    const arenaGrad = ctx.createRadialGradient(0, 0, CORE_RADIUS, 0, 0, outerR);
    arenaGrad.addColorStop(0, baguaActive ? 'rgba(60, 148, 135, 0.08)' : 'rgba(255, 252, 245, 0.25)');
    arenaGrad.addColorStop(0.7, 'rgba(245, 239, 228, 0.04)');
    arenaGrad.addColorStop(1, baguaActive ? 'rgba(197, 144, 50, 0.09)' : 'rgba(39, 37, 35, 0.03)');
    ctx.fillStyle = arenaGrad;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, TAU);
    ctx.fill();

    // 八卦周天 illuminated rotating outer celestial halo
    if (baguaActive) {
      ctx.save();
      ctx.rotate(state.time * 0.18);
      const pulse = 0.45 + Math.sin(state.time * 3.2) * 0.15;
      ctx.strokeStyle = `rgba(60, 148, 135, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 6, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(197, 144, 50, ${(pulse + 0.15).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 13, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Main double astrolabe border rings (deepened contrast for bright mobile outdoor readability)
    ctx.strokeStyle = baguaActive ? 'rgba(45, 122, 112, 0.56)' : 'rgba(39, 37, 35, 0.34)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = baguaActive ? 'rgba(197, 144, 50, 0.48)' : 'rgba(39, 37, 35, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 14, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(39, 37, 35, 0.12)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 11, 0, TAU);
    ctx.stroke();

    // Fine celestial degree tick marks
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const mid = deg % 15 === 0;
      const len = major ? 13 : mid ? 7.5 : 3.5;
      ctx.strokeStyle = major
        ? baguaActive
          ? 'rgba(197, 144, 50, 0.68)'
          : 'rgba(39, 37, 35, 0.48)'
        : 'rgba(39, 37, 35, 0.21)';
      ctx.lineWidth = major ? 1.55 : 0.9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * (outerR - len), Math.sin(rad) * (outerR - len));
      ctx.lineTo(Math.cos(rad) * outerR, Math.sin(rad) * outerR);
      ctx.stroke();
    }

    // Subtle 12-direction compass hairlines
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.055)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -outerR, Math.sin(a) * -outerR);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }

    // 12 Earthly Branches (子丑寅卯...) around outer rim
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * TAU;
      const isCardinal = i % 3 === 0;
      ctx.fillStyle = isCardinal
        ? baguaActive
          ? PALETTE.gold
          : 'rgba(39, 37, 35, 0.44)'
        : 'rgba(39, 37, 35, 0.22)';
      ctx.font = isCardinal
        ? '700 13px "Noto Serif SC", "Songti SC", "SimSun", serif'
        : '500 10px "Noto Serif SC", "Songti SC", "SimSun", serif';
      ctx.fillText(EARTHLY_BRANCHES[i], Math.cos(a) * (outerR + 20), Math.sin(a) * (outerR + 20));
    }

    // 8 Bagua Trigram glyphs (☰ ☱ ☲ ☳ ☴ ☵ ☶ ☷) progressively lit across Bagua tiers (4 / 6 / 8)
    const baguaTier = state.synergy.geo.bagua.tier;
    const litCount = baguaTier >= 3 ? 8 : baguaTier === 2 ? 6 : baguaTier === 1 ? 4 : 0;
    const baguaRot = baguaActive ? state.time * 0.1 : baguaTier >= 2 ? state.time * 0.04 : 0;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * TAU + Math.PI / 8 + baguaRot;
      const bx = Math.cos(a) * (outerR - 25);
      const by = Math.sin(a) * (outerR - 25);
      const isLit =
        litCount === 8 ||
        (litCount === 6 && i !== 3 && i !== 7) ||
        (litCount === 4 && i % 2 === 0);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a + Math.PI / 2);
      ctx.font = isLit ? (baguaActive ? '700 14px serif' : '700 12.5px serif') : '500 11px serif';
      ctx.fillStyle = isLit
        ? baguaActive
          ? 'rgba(45, 122, 112, 0.9)'
          : 'rgba(197, 144, 50, 0.8)'
        : 'rgba(39, 37, 35, 0.16)';
      ctx.fillText(BAGUA_TRIGRAMS[i], 0, 0);
      ctx.restore();
    }

    // Subtle prep-phase pulse hint ring
    if (state.phase === 'prep' && state.mode === 'play') {
      const pulse = 0.1 + Math.sin(state.time * 2.4) * 0.04;
      ctx.strokeStyle = `rgba(60, 148, 135, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 14, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawOrbitalRings(ctx: CanvasRenderingContext2D, state: GameState): void {
    const isLive = state.mode === 'gallery' || state.mode === 'title' || state.phase === 'combat';

    for (let i = 0; i < 3; i++) {
      const ring = state.rings[i as RingIndex];
      const r = getRingRadius(ring.index);

      // Main crisp ink orbital circle (boosted contrast ~+18% for effortless readability on mobile)
      ctx.strokeStyle = 'rgba(39, 37, 35, 0.46)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();

      // Secondary delicate inner dashed orbit track
      ctx.strokeStyle = 'rgba(39, 37, 35, 0.22)';
      ctx.lineWidth = 1.05;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 6.5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional chevrons showing CW / CCW rotation (golden flash enlarge on ring flip!)
      const flipFlash = Math.min(1, Math.max(0, (state.ringFlipCooldowns?.[ring.index] ?? 0) / 0.8));
      const chevronCount = 4;
      const chevronScale = 1 + flipFlash * 0.48;
      ctx.strokeStyle =
        flipFlash > 0.08
          ? `rgba(218, 134, 38, ${(0.62 + flipFlash * 0.38).toFixed(3)})`
          : ring.dir === 1
            ? 'rgba(46, 132, 120, 0.66)'
            : 'rgba(182, 128, 36, 0.72)';
      ctx.lineWidth = 1.75 + flipFlash * 1.4;
      for (let c = 0; c < chevronCount; c++) {
        const a = ring.angle + (c / chevronCount) * TAU + Math.PI / ring.slots.length;
        const cx = Math.cos(a) * r;
        const cy = Math.sin(a) * r;
        const tangent = a + (ring.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tangent);
        ctx.scale(chevronScale, chevronScale);
        ctx.beginPath();
        ctx.moveTo(-4, -3.5);
        ctx.lineTo(2.8, 0);
        ctx.lineTo(-4, 3.5);
        ctx.stroke();
        ctx.restore();
      }

      // Luminous curved orbital ribbon trails behind moving spirits!
      if (isLive) {
        const trailSpan = ring.index === 0 ? 0.52 : ring.index === 1 ? 0.36 : 0.24;
        ring.slots.forEach((sp, slotIdx) => {
          if (!sp) return;
          const pos = getSlotPosition(ring, slotIdx);
          const def = SPIRIT_MAP[sp.defId];
          const steps = 6;
          ctx.save();
          ctx.lineCap = 'round';
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps;
            const t1 = (s + 1) / steps;
            const a0 = pos.angle - ring.dir * t0 * trailSpan;
            const a1 = pos.angle - ring.dir * t1 * trailSpan;
            const fade = (1 - t0) * (sp.tier === 3 ? 0.52 : sp.tier === 2 ? 0.4 : 0.3);
            ctx.strokeStyle = hexToRgba(def.visual.primary, fade);
            ctx.lineWidth = (1 - t0) * (sp.tier === 3 ? 6.5 : 4.5);
            ctx.beginPath();
            ctx.arc(0, 0, r, a0, a1, ring.dir === 1);
            ctx.stroke();
          }
          ctx.restore();
        });
      }
    }
  }

  /**
   * Renders bespoke Xuan-paper celestial array auras for every active Immortal Formation
   * (`state.synergy.immortalFormations`). Stays solid when extra spirits are added and
   * vanishes cleanly if any required spirit is removed.
   */
  private drawImmortalFormationAuras(ctx: CanvasRenderingContext2D, state: GameState): void {
    const immortals = state.synergy.immortalFormations;
    if (!immortals || immortals.length === 0) return;

    const t = state.time;
    const outerR = WORLD_RADIUS * 0.84;
    const midR = getRingRadius(1);
    const outRingR = getRingRadius(2);

    for (const imm of immortals) {
      const pulse = 0.72 + Math.sin(t * 2.6) * 0.22;
      const grade = resolvePresetGrade(imm as { grade?: FormationGradeKey; requiredCount?: number });
      ctx.save();

      if (grade === 'ren') {
        // 人阵（2~3子）：轻盈局部连线脉冲与淡雅小符印（不抢主视觉，方便多人阵同亮）
        const preset = GALLERY_PRESETS.find((p) => p.id === imm.presetId);
        const col = imm.accentColor || GRADE_META.ren.color;
        if (preset && preset.placements.length >= 2) {
          const pts = preset.placements.map((pl) => getSlotPosition(state.rings[pl.ring], pl.slot));
          ctx.strokeStyle = hexToRgba(col, 0.36 * pulse);
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          if (pts.length >= 3) ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);

          for (const p of pts) {
            ctx.strokeStyle = hexToRgba(col, 0.5 * pulse);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 26 + pulse * 2.5, 0, TAU);
            ctx.stroke();
          }
        }
        ctx.restore();
        continue;
      }

      if (grade === 'di') {
        // 地阵（4子）：中幅流动阵纹光弧 + 四角翡翠灵珠
        const col = imm.accentColor || GRADE_META.di.color;
        ctx.rotate(t * 0.16);
        const diR = midR + 18;
        ctx.strokeStyle = hexToRgba(col, 0.34 * pulse);
        ctx.lineWidth = 3.2;
        ctx.setLineDash([22, 14]);
        ctx.beginPath();
        ctx.arc(0, 0, diR, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = hexToRgba(PALETTE.gold, 0.32 * pulse);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, diR - 7, 0, TAU);
        ctx.stroke();

        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU;
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.72 * pulse;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * diR, Math.sin(a) * diR, 3.6, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      // 天阵（9~11子）与 仙阵（12~18子）：专属星轨结界 / 终极乾坤光环
      switch (imm.presetId) {
        case 'prism_sword_rain': {
          // 寒晶八角星阵：旋转八棱霜星与折射分光射线
          ctx.rotate(t * 0.14);
          ctx.strokeStyle = `rgba(63, 127, 181, ${(0.34 * pulse).toFixed(3)})`;
          ctx.fillStyle = `rgba(168, 214, 240, ${(0.075 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          for (let offset = 0; offset < 2; offset++) {
            ctx.beginPath();
            for (let i = 0; i < 4; i++) {
              const a = (i / 4) * TAU + (offset * Math.PI) / 4;
              const px = Math.cos(a) * outerR;
              const py = Math.sin(a) * outerR;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          // 8 crystalline refraction beams
          ctx.strokeStyle = `rgba(168, 214, 240, ${(0.45 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([10, 8]);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (CORE_RADIUS + 18), Math.sin(a) * (CORE_RADIUS + 18));
            ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          break;
        }

        case 'phoenix_mirror_taiji': {
          // 赤金双凰光翼：中/外环间对称展翼朱金光弧
          ctx.rotate(-t * 0.22);
          const wingR = (midR + outRingR) * 0.5;
          for (let side = 0; side < 2; side++) {
            ctx.save();
            ctx.rotate(side * Math.PI);
            ctx.strokeStyle = `rgba(212, 72, 47, ${(0.38 * pulse).toFixed(3)})`;
            ctx.lineWidth = 7;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(0, 0, wingR, -0.78, 0.78);
            ctx.stroke();

            ctx.strokeStyle = `rgba(242, 184, 75, ${(0.72 * pulse).toFixed(3)})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, wingR + 7, -0.64, 0.64);
            ctx.stroke();

            // Feather plumes at wing tips
            for (const tipA of [-0.72, 0, 0.72]) {
              const fx = Math.cos(tipA) * (wingR + 12);
              const fy = Math.sin(tipA) * (wingR + 12);
              ctx.fillStyle = PALETTE.gold;
              ctx.beginPath();
              ctx.arc(fx, fy, 3.6, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
          }
          break;
        }

        case 'quadrant_frost_thunder': {
          // 紫雷四象结界：旋转靛紫霜青双层方阵符印 + 雷角星芒
          ctx.rotate(t * 0.12);
          const sqR = outerR * 0.92;
          ctx.strokeStyle = `rgba(122, 87, 163, ${(0.42 * pulse).toFixed(3)})`;
          ctx.fillStyle = `rgba(70, 119, 168, ${(0.06 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU + Math.PI / 4;
            const px = Math.cos(a) * sqR;
            const py = Math.sin(a) * sqR;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = `rgba(70, 119, 168, ${(0.38 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, sqR * 0.78, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);

          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU + Math.PI / 4;
            const px = Math.cos(a) * sqR;
            const py = Math.sin(a) * sqR;
            ctx.fillStyle = PALETTE.violet;
            ctx.beginPath();
            ctx.arc(px, py, 5.2, 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#fffdf8';
            ctx.beginPath();
            ctx.arc(px, py, 2.2, 0, TAU);
            ctx.fill();
          }
          break;
        }

        case 'hexagram_sword': {
          // 碧青六芒剑阵：六芒星轨 + 外缘 6 柄巡航剑影
          ctx.rotate(t * 0.16);
          ctx.strokeStyle = `rgba(60, 148, 135, ${(0.38 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          for (let offset = 0; offset < 2; offset++) {
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU + (offset * Math.PI) / 3;
              const px = Math.cos(a) * outerR;
              const py = Math.sin(a) * outerR;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
          // 6 gliding miniature celadon swords along perimeter
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + t * 0.45;
            ctx.save();
            ctx.translate(Math.cos(a) * (outerR - 6), Math.sin(a) * (outerR - 6));
            ctx.rotate(a + Math.PI / 2);
            ctx.fillStyle = `rgba(60, 148, 135, ${(0.68 * pulse).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(11, 0);
            ctx.lineTo(-4, 3.2);
            ctx.lineTo(-7, 0);
            ctx.lineTo(-4, -3.2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          break;
        }

        case 'taiji_flame': {
          // 鎏金太极鱼轮：宽幅淡墨金鱼纹 + 朱砂流火外环
          ctx.rotate(t * 0.14);
          const wheelR = outerR * 0.88;
          ctx.strokeStyle = `rgba(201, 74, 56, ${(0.36 * pulse).toFixed(3)})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, wheelR, 0, TAU);
          ctx.stroke();

          ctx.strokeStyle = `rgba(197, 144, 50, ${(0.44 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, -wheelR * 0.5, wheelR * 0.5, -Math.PI / 2, Math.PI / 2);
          ctx.arc(0, wheelR * 0.5, wheelR * 0.5, -Math.PI / 2, Math.PI / 2, true);
          ctx.stroke();

          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU;
            ctx.fillStyle = i % 2 === 0 ? PALETTE.cinnabar : PALETTE.gold;
            ctx.globalAlpha = 0.55 * pulse;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * (wheelR + 5), Math.sin(a) * (wheelR + 5), 2.5, 0, TAU);
            ctx.fill();
          }
          break;
        }

        case 'fountain_meteor': {
          // 朱砂炽星轨迹：三条交错鎏金朱砂彗星椭圆轨
          for (let k = 0; k < 3; k++) {
            ctx.save();
            ctx.rotate((k / 3) * Math.PI + t * 0.08);
            ctx.strokeStyle = k % 2 === 0
              ? `rgba(201, 74, 56, ${(0.32 * pulse).toFixed(3)})`
              : `rgba(197, 144, 50, ${(0.38 * pulse).toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.ellipse(0, 0, outerR * 0.96, outerR * 0.42, 0, 0, TAU);
            ctx.stroke();

            const starA = t * (1.2 + k * 0.25) + k * 2.1;
            const sx = Math.cos(starA) * outerR * 0.96;
            const sy = Math.sin(starA) * outerR * 0.42;
            ctx.fillStyle = PALETTE.gold;
            ctx.beginPath();
            ctx.arc(sx, sy, 4.2, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          break;
        }

        case 'flame_opposition': {
          // 赤金八方火网：炙热八边形赤金星芒火网
          ctx.rotate(-t * 0.1);
          ctx.strokeStyle = `rgba(207, 87, 44, ${(0.42 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            const px = Math.cos(a) * outerR;
            const py = Math.sin(a) * outerR;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();

          ctx.strokeStyle = `rgba(197, 144, 50, ${(0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          for (let i = 0; i < 4; i++) {
            const a = (i / 8) * TAU;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
            ctx.lineTo(Math.cos(a + Math.PI) * outerR, Math.sin(a + Math.PI) * outerR);
            ctx.stroke();
          }
          break;
        }

        case 'grand_complete': {
          // 八卦周天乾坤纹：双层旋转金碧朱红大乾坤阵轮
          ctx.rotate(t * 0.12);
          ctx.strokeStyle = `rgba(197, 144, 50, ${(0.52 * pulse).toFixed(3)})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, outerR + 6, 0, TAU);
          ctx.stroke();

          ctx.strokeStyle = `rgba(201, 74, 56, ${(0.36 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([14, 7]);
          ctx.beginPath();
          ctx.arc(0, 0, outerR - 4, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);

          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            const px = Math.cos(a) * (outerR + 6);
            const py = Math.sin(a) * (outerR + 6);
            ctx.fillStyle = i % 2 === 0 ? PALETTE.gold : PALETTE.cinnabar;
            ctx.beginPath();
            ctx.moveTo(px, py - 5);
            ctx.lineTo(px + 4, py);
            ctx.lineTo(px, py + 5);
            ctx.lineTo(px - 4, py);
            ctx.closePath();
            ctx.fill();
          }
          break;
        }

        default: {
          if (grade === 'tian') {
            // 天阵通用：醒目三环星轨结界
            const col = imm.accentColor || GRADE_META.tian.color;
            ctx.rotate(-t * 0.13);
            ctx.strokeStyle = hexToRgba(col, 0.4 * pulse);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, outerR * 0.94, 0, TAU);
            ctx.stroke();

            ctx.strokeStyle = hexToRgba(PALETTE.gold, 0.42 * pulse);
            ctx.lineWidth = 1.5;
            ctx.setLineDash([12, 8]);
            ctx.beginPath();
            ctx.arc(0, 0, (midR + outRingR) * 0.5, 0, TAU);
            ctx.stroke();
            ctx.setLineDash([]);

            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU;
              ctx.fillStyle = i % 2 === 0 ? col : PALETTE.gold;
              ctx.globalAlpha = 0.7 * pulse;
              ctx.beginPath();
              ctx.arc(Math.cos(a) * outerR * 0.94, Math.sin(a) * outerR * 0.94, 3.8, 0, TAU);
              ctx.fill();
            }
          } else {
            // 仙阵通用：鎏金朱砂乾坤终极光环
            ctx.rotate(t * 0.12);
            ctx.strokeStyle = hexToRgba(imm.accentColor || PALETTE.cinnabar, 0.48 * pulse);
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(0, 0, outerR + 4, 0, TAU);
            ctx.stroke();

            ctx.strokeStyle = hexToRgba(PALETTE.gold, 0.5 * pulse);
            ctx.lineWidth = 1.8;
            ctx.setLineDash([12, 6]);
            ctx.beginPath();
            ctx.arc(0, 0, outerR - 5, 0, TAU);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          break;
        }
      }

      ctx.restore();
    }

    // Subtle poetic active Formation watermark seal inside lower astrolabe rim (highest grade first!)
    if (state.mode === 'play') {
      const rankWeight: Record<FormationGradeKey, number> = { xian: 4, tian: 3, di: 2, ren: 1 };
      const sorted = [...immortals].sort(
        (a, b) =>
          rankWeight[resolvePresetGrade(b as { grade?: FormationGradeKey; requiredCount?: number })] -
          rankWeight[resolvePresetGrade(a as { grade?: FormationGradeKey; requiredCount?: number })]
      );
      const lead = sorted[0];
      const leadGrade = resolvePresetGrade(lead as { grade?: FormationGradeKey; requiredCount?: number });
      const gradeLabel = GRADE_META[leadGrade].label;
      const badgeText =
        sorted.length > 1
          ? `✦ 已启${gradeLabel} · ${lead.shortName} 等 ${sorted.length} 阵叠加`
          : `✦ 已启${gradeLabel} · ${lead.shortName}（${lead.effectTitle}）`;
      ctx.save();
      ctx.font = '700 11.5px "Noto Serif SC", "Songti SC", serif';
      const tw = ctx.measureText(badgeText).width;
      const pw = tw + 20;
      const ph = 22;
      const by = WORLD_RADIUS * 0.87;
      ctx.fillStyle = 'rgba(254, 249, 238, 0.92)';
      ctx.strokeStyle = hexToRgba(lead.accentColor || GRADE_META[leadGrade].color, 0.76);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-pw / 2, by - ph / 2, pw, ph, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = lead.accentColor || GRADE_META[leadGrade].color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, 0, by + 0.5);
      ctx.restore();
    }
  }

  private drawFlowingBeads(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    time: number,
    seed = 0,
    count = 2
  ): void {
    for (let i = 0; i < count; i++) {
      const t = (time * 0.55 + seed + i / count) % 1;
      const bx = x1 + (x2 - x1) * t;
      const by = y1 + (y2 - y1) * t;
      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(bx, by, 2.7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx, by, 1.5, 0, TAU);
      ctx.fill();
    }
  }

  private drawSynergies(ctx: CanvasRenderingContext2D, state: GameState): void {
    const syn = state.synergy;

    // 1. 四象方阵 (Quadrant Sacred Square: translucent amber-gold fill + gilded double edges)
    for (const q of syn.quadrants) {
      const pts = q.points;
      const pulse = 0.08 + Math.sin(state.time * 2.8 + q.ring) * 0.03;
      ctx.save();
      ctx.fillStyle = hexToRgba(q.color, pulse);
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();

      // Glowing outer aura edge
      ctx.strokeStyle = hexToRgba(q.color, 0.28);
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Crisp gilded edge
      ctx.strokeStyle = q.color;
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Flowing energy beads along all 4 sides
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        this.drawFlowingBeads(ctx, a.x, a.y, b.x, b.y, q.color, state.time, i * 0.25, 1);
      }
      ctx.restore();
    }

    // 1b. 残缺四象 (3/4 Incomplete Quadrants: solid gold lines for 3 present corners + breathing dashed gold lines to missing 4th!)
    for (const iq of syn.incompleteQuadrants) {
      const ring = state.rings[iq.ring];
      const fullGroup =
        iq.ring === 0
          ? [0, 1, 2, 3]
          : iq.missingSlot % 2 === 0
            ? [0, 2, 4, 6]
            : [1, 3, 5, 7];
      const pts = fullGroup.map((idx) => ({
        idx,
        pos: getSlotPosition(ring, idx),
        missing: idx === iq.missingSlot,
      }));
      const breath = 0.55 + Math.sin(state.time * 4.2) * 0.28;

      ctx.save();
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        const isDashed = a.missing || b.missing;
        ctx.strokeStyle = isDashed
          ? `rgba(212, 122, 46, ${(0.58 * breath).toFixed(3)})`
          : 'rgba(197, 144, 50, 0.72)';
        ctx.lineWidth = isDashed ? 1.8 : 2.0;
        if (isDashed) ctx.setLineDash([6, 5]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(a.pos.x, a.pos.y);
        ctx.lineTo(b.pos.x, b.pos.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Breathing golden guide ring around the missing 4th corner
      const missPos = getSlotPosition(ring, iq.missingSlot);
      ctx.strokeStyle = `rgba(212, 122, 46, ${(0.72 * breath).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(missPos.x, missPos.y, 17 + breath * 3, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 1c. 邻位连珠 (Adjacency arcs between neighboring spirits, scaling across 小 / 大 / 满)
    const adjTier = syn.geo.adjacency.tier;
    if (adjTier >= 1 && syn.adjacencyPairs.length > 0) {
      const adjColor = adjTier >= 3 ? PALETTE.gold : adjTier === 2 ? '#d47a2e' : PALETTE.celadon;
      for (const pair of syn.adjacencyPairs) {
        const ring = state.rings[pair.ring];
        const r = getRingRadius(pair.ring);
        const a0 = getSlotPosition(ring, pair.slotA).angle;
        const step = TAU / ring.slots.length;
        ctx.save();
        if (adjTier >= 2) {
          ctx.strokeStyle = hexToRgba(adjColor, adjTier >= 3 ? 0.28 : 0.2);
          ctx.lineWidth = adjTier >= 3 ? 8 : 5.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, r, a0 + 0.14, a0 + step - 0.14, false);
          ctx.stroke();
        }
        ctx.strokeStyle = hexToRgba(adjColor, adjTier >= 2 ? 0.72 : 0.45);
        ctx.lineWidth = adjTier >= 3 ? 2.6 : adjTier === 2 ? 2.0 : 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r, a0 + 0.14, a0 + step - 0.14, false);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. 六合星芒 (Hexagram 6-point Star: two interlaced luminous equilateral triangles!)
    if (syn.hexagramActive && syn.hexagramPoints.length === 6) {
      const pts = syn.hexagramPoints;
      const pulse = 0.1 + Math.sin(state.time * 3.4) * 0.035;
      ctx.save();

      // Outer hexagon soft stained-glass wash
      ctx.fillStyle = `rgba(197, 144, 50, ${(pulse * 0.65).toFixed(3)})`;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();

      // Two interlaced sacred triangles [0,2,4] & [1,3,5]
      const tris: Array<[number, number, number, string]> = [
        [0, 2, 4, PALETTE.gold],
        [1, 3, 5, PALETTE.celadon],
      ];
      for (const [a, b, c, col] of tris) {
        ctx.fillStyle = hexToRgba(col, pulse * 0.8);
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.lineTo(pts[c].x, pts[c].y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hexToRgba(col, 0.3);
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.9;
        ctx.stroke();

        this.drawFlowingBeads(ctx, pts[a].x, pts[a].y, pts[b].x, pts[b].y, col, state.time, 0.1, 1);
        this.drawFlowingBeads(ctx, pts[b].x, pts[b].y, pts[c].x, pts[c].y, col, state.time, 0.4, 1);
        this.drawFlowingBeads(ctx, pts[c].x, pts[c].y, pts[a].x, pts[a].y, col, state.time, 0.7, 1);
      }
      ctx.restore();
    } else if (syn.geo.triad_hexagram.tier === 2) {
      // 2b. 五星拱中 (Mid ring 4–5 occupied: soft translucent celadon-gold polygon)
      const midRing = state.rings[1];
      const occPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < midRing.slots.length; i++) {
        if (midRing.slots[i]) {
          const p = getSlotPosition(midRing, i);
          occPts.push({ x: p.x, y: p.y });
        }
      }
      if (occPts.length >= 4) {
        const pulse = 0.08 + Math.sin(state.time * 3.1) * 0.03;
        ctx.save();
        ctx.fillStyle = hexToRgba(PALETTE.celadon, pulse);
        ctx.beginPath();
        occPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hexToRgba(PALETTE.gold, 0.26);
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = PALETTE.celadon;
        ctx.lineWidth = 1.9;
        ctx.stroke();
        for (let i = 0; i < occPts.length; i++) {
          const a = occPts[i];
          const b = occPts[(i + 1) % occPts.length];
          this.drawFlowingBeads(ctx, a.x, a.y, b.x, b.y, PALETTE.gold, state.time, i * 0.2, 1);
        }
        ctx.restore();
      }
    } else {
      // 3. 三才三角 (120° Tri-Formation glowing equilateral triangles when not upgraded to full Hexagram)
      for (const tri of syn.triads) {
        const [p0, p1, p2] = tri.points;
        const pulse = 0.09 + Math.sin(state.time * 3.0) * 0.03;
        ctx.save();
        ctx.fillStyle = hexToRgba(tri.color, pulse);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hexToRgba(tri.color, 0.28);
        ctx.lineWidth = 5.5;
        ctx.stroke();

        ctx.strokeStyle = tri.color;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        this.drawFlowingBeads(ctx, p0.x, p0.y, p1.x, p1.y, tri.color, state.time, 0, 1);
        this.drawFlowingBeads(ctx, p1.x, p1.y, p2.x, p2.y, tri.color, state.time, 0.33, 1);
        this.drawFlowingBeads(ctx, p2.x, p2.y, p0.x, p0.y, tri.color, state.time, 0.66, 1);

        // Delicate inner inscribed lines to core
        ctx.strokeStyle = tri.color;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        for (const p of tri.points) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. 星轨光翼 neighbor haste arcs
    for (const ring of state.rings) {
      const r = getRingRadius(ring.index);
      const n = ring.slots.length;
      ring.slots.forEach((sp, idx) => {
        if (!sp || sp.defId !== 'star_wing') return;
        const pos = getSlotPosition(ring, idx);
        for (const offset of [-1, 1]) {
          const nIdx = (idx + offset + n) % n;
          if (!ring.slots[nIdx]) continue;
          const step = (offset * TAU) / n;
          ctx.save();
          ctx.strokeStyle = 'rgba(60, 148, 135, 0.48)';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          if (offset > 0) {
            ctx.arc(0, 0, r, pos.angle + 0.14, pos.angle + step - 0.14, false);
          } else {
            ctx.arc(0, 0, r, pos.angle - 0.14, pos.angle + step + 0.14, true);
          }
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // 5. 对角连携 (180° Opposition tether beams with bold luminous aura & flowing beads)
    for (const link of syn.oppositions) {
      const shimmer = 0.78 + Math.sin(state.time * 8.0 + link.slotA) * 0.22;
      ctx.save();
      ctx.strokeStyle = link.color;
      ctx.globalAlpha = 0.34 * shimmer;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(link.x1, link.y1);
      ctx.lineTo(link.x2, link.y2);
      ctx.stroke();

      ctx.globalAlpha = 0.92 * shimmer;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = 0.86;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.globalAlpha = 0.96;
      this.drawFlowingBeads(ctx, link.x1, link.y1, link.x2, link.y2, link.color, state.time, link.slotA * 0.2, 3);
      this.drawFlowingBeads(ctx, link.x2, link.y2, link.x1, link.y1, PALETTE.gold, state.time, link.slotA * 0.2 + 0.5, 2);
      ctx.restore();
    }

    // 6. 三环交汇 live preview rays during Prep Phase
    if (state.phase === 'prep' && syn.alignmentPreviews.length > 0) {
      for (const prev of syn.alignmentPreviews) {
        const endR = WORLD_RADIUS * 0.94;
        ctx.save();
        ctx.strokeStyle = PALETTE.gold;
        ctx.globalAlpha = 0.58;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(prev.angle) * endR, Math.sin(prev.angle) * endR);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Step 1 tutorial preview tether connecting inner slot 0 -> glowing target slot 2
    if (
      state.mode === 'play' &&
      state.phase === 'prep' &&
      state.tutorialStep === 1 &&
      state.rings[0].slots[0] &&
      !state.rings[0].slots[2]
    ) {
      const p0 = getSlotPosition(state.rings[0], 0);
      const p2 = getSlotPosition(state.rings[0], 2);
      const pulse = 0.45 + Math.sin(state.time * 4.5) * 0.25;
      ctx.save();
      ctx.strokeStyle = PALETTE.cinnabar;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 7. Active multi-color Grand Conjunction (三环大交会) full-arena beams
    for (const ray of syn.alignmentRays) {
      const alpha = Math.max(0, ray.life / ray.maxLife);
      const endR = WORLD_RADIUS * 1.01;
      const x2 = Math.cos(ray.angle) * endR;
      const y2 = Math.sin(ray.angle) * endR;
      const rayColor = ray.color ?? PALETTE.gold;
      ctx.save();
      ctx.strokeStyle = rayColor;
      ctx.globalAlpha = alpha * 0.36;
      ctx.lineWidth = 22 * alpha + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = 4.6 * alpha + 1.4;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = alpha * 0.94;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * 4-layer restrained Xuan-paper cross-ring intersection visuals:
   * 1) twoRingPreviews (gossamer dashed gold lines)
   * 2) orbitalLocks (twin slender light-bridge + 2 outward beads + midpoint ripple)
   * 3) twoRingRays (short radial brush-flick flash + midpoint diamond seal)
   */
  private drawIntersections(ctx: CanvasRenderingContext2D, state: GameState): void {
    const syn = state.synergy;

    // Layer 1: Approaching dual-ring gossamer dashed hairlines
    if (syn.twoRingPreviews.length > 0) {
      ctx.save();
      ctx.lineWidth = 1.15;
      ctx.setLineDash([4, 5]);
      for (const prev of syn.twoRingPreviews) {
        const pA = getSlotPosition(state.rings[prev.ringA], prev.slotA);
        const pB = getSlotPosition(state.rings[prev.ringB], prev.slotB);
        ctx.strokeStyle = hexToRgba(prev.color, 0.38);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Layer 2: Same-direction Orbital Locks (twin light bridge + 2 drifting beads + pulse)
    for (const lock of state.orbitalLocks) {
      const pA = getSlotPosition(state.rings[lock.ringA], lock.slotA);
      const pB = getSlotPosition(state.rings[lock.ringB], lock.slotB);
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 2.8;
      const ny = (dx / len) * 2.8;

      ctx.save();
      ctx.lineCap = 'round';
      // Soft halo
      ctx.strokeStyle = hexToRgba(lock.color, 0.22);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();

      // Twin slender light-bridges
      ctx.strokeStyle = lock.color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(pA.x + nx, pA.y + ny);
      ctx.lineTo(pB.x + nx, pB.y + ny);
      ctx.stroke();

      ctx.strokeStyle = lock.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(pA.x - nx, pA.y - ny);
      ctx.lineTo(pB.x - nx, pB.y - ny);
      ctx.stroke();

      // 2 drifting spirit beads moving inner -> outer
      ctx.globalAlpha = 0.96;
      this.drawFlowingBeads(ctx, pA.x, pA.y, pB.x, pB.y, lock.color, state.time * 1.45, 0, 2);

      // Gentle pulsing ripple at midpoint
      const mx = (pA.x + pB.x) * 0.5;
      const my = (pA.y + pB.y) * 0.5;
      const pulse = (state.time * 2.2) % 1;
      ctx.strokeStyle = hexToRgba(lock.color, (1 - pulse) * 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 5 + pulse * 14, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Layer 3: Opposite-direction Fast Cross Rays (short brush-flick +72px + midpoint diamond seal)
    for (const ray of syn.twoRingRays) {
      const alpha = Math.max(0, ray.life / ray.maxLife);
      const dx = ray.x2 - ray.x1;
      const dy = ray.y2 - ray.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const extX = ray.x2 + ux * 72;
      const extY = ray.y2 + uy * 72;
      const mx = (ray.x1 + ray.x2) * 0.5;
      const my = (ray.y1 + ray.y2) * 0.5;

      ctx.save();
      ctx.lineCap = 'round';
      // Brush-stroke soft outer wash
      ctx.strokeStyle = ray.color;
      ctx.globalAlpha = alpha * 0.34;
      ctx.lineWidth = 10 * alpha + 2;
      ctx.beginPath();
      ctx.moveTo(ray.x1, ray.y1);
      ctx.lineTo(extX, extY);
      ctx.stroke();

      // Crisp inner tapered flick
      ctx.globalAlpha = alpha * 0.92;
      ctx.lineWidth = 2.8 * alpha + 1;
      ctx.beginPath();
      ctx.moveTo(ray.x1, ray.y1);
      ctx.lineTo(extX, extY);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Midpoint calligraphic diamond intersection seal
      const dr = 5.5 + (1 - alpha) * 4.5;
      ctx.translate(mx, my);
      ctx.rotate(ray.angle);
      ctx.fillStyle = PALETTE.paperWhite;
      ctx.strokeStyle = ray.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dr, 0);
      ctx.lineTo(0, dr * 0.68);
      ctx.lineTo(-dr, 0);
      ctx.lineTo(0, -dr * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBambooArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const arc of state.bambooArcs) {
      const startA = arc.angle - arc.arcSpan * 0.5;
      const endA = arc.angle + arc.arcSpan * 0.5;
      const segs = arc.tier === 1 ? 2 : arc.tier === 2 ? 3 : 4;
      ctx.save();
      ctx.lineCap = 'round';

      // Soft bamboo aura
      ctx.strokeStyle = 'rgba(63, 140, 102, 0.24)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, startA, endA);
      ctx.stroke();

      // Segmented jade bamboo stalks
      ctx.strokeStyle = '#3f8c66';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, startA, endA);
      ctx.stroke();

      ctx.strokeStyle = '#a8ddb4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius - 1.4, startA + 0.03, endA - 0.03);
      ctx.stroke();

      // Crisp ivory bamboo node joints + T3 thorns
      for (let i = 1; i < segs; i++) {
        const ja = startA + (arc.arcSpan * i) / segs;
        const jx1 = Math.cos(ja) * (arc.radius - 4);
        const jy1 = Math.sin(ja) * (arc.radius - 4);
        const jx2 = Math.cos(ja) * (arc.radius + 4);
        const jy2 = Math.sin(ja) * (arc.radius + 4);
        ctx.strokeStyle = '#fffdf7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(jx1, jy1);
        ctx.lineTo(jx2, jy2);
        ctx.stroke();
      }
      if (arc.tier === 3) {
        ctx.fillStyle = PALETTE.gold;
        for (let i = 0; i <= segs; i++) {
          const ta = startA + (arc.arcSpan * i) / segs;
          ctx.beginPath();
          ctx.arc(Math.cos(ta) * (arc.radius + 5.5), Math.sin(ta) * (arc.radius + 5.5), 2.1, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawPrismArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const arc of state.prismArcs) {
      const startA = arc.angle - arc.arcSpan * 0.5;
      const endA = arc.angle + arc.arcSpan * 0.5;
      const flash = Math.max(0, Math.min(1, arc.flash));
      ctx.save();
      ctx.lineCap = 'butt';

      // Translucent crystalline mirror band
      ctx.strokeStyle = `rgba(168, 214, 240, ${(0.34 + flash * 0.35).toFixed(3)})`;
      ctx.lineWidth = 9 + flash * 4;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, startA, endA);
      ctx.stroke();

      // Faceted frost-blue outer edge
      ctx.strokeStyle = '#3f7fb5';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius + 2.6, startA, endA);
      ctx.stroke();

      // Silver-white specular reflection highlight
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.8 + flash * 0.2;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius - 1.5, startA + 0.02, endA - 0.02);
      ctx.stroke();

      // End crystal diamond caps
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#3f7fb5';
      ctx.lineWidth = 1.2;
      for (const capA of [startA, endA]) {
        const cx = Math.cos(capA) * arc.radius;
        const cy = Math.sin(capA) * arc.radius;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSpiritBellAuras(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const ring of state.rings) {
      ring.slots.forEach((sp, idx) => {
        if (!sp || sp.defId !== 'spirit_bell') return;
        const pos = getSlotPosition(ring, idx);
        const charge = state.bellChargeMap.get(sp.uid) ?? 0;
        const domainR = sp.tier === 1 ? 105 : sp.tier === 2 ? 128 : 150;
        const chargeRatio = Math.min(1, charge / (sp.tier === 1 ? 180 : sp.tier === 2 ? 280 : 400));

        ctx.save();
        ctx.translate(pos.x, pos.y);
        // Subtle listening thunder field perimeter
        ctx.strokeStyle = `rgba(130, 88, 178, ${(0.18 + chargeRatio * 0.24).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, domainR, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        // Gilded charge progress arc around the spirit medallion
        if (chargeRatio > 0.02) {
          ctx.strokeStyle = PALETTE.gold;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, 29.5, -Math.PI / 2, -Math.PI / 2 + chargeRatio * TAU);
          ctx.stroke();
        }
        ctx.restore();
      });
    }
  }

  private drawPhoenixOrbiters(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const ph of state.phoenixOrbiters) {
      // Warm fiery ribbon flame-wall trail
      if (ph.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < ph.trail.length; i++) {
          const t = i / ph.trail.length;
          ctx.strokeStyle = i % 2 === 0 ? '#d4482f' : '#f2b84b';
          ctx.globalAlpha = t * 0.36;
          ctx.lineWidth = (ph.tier === 3 ? 13 : 9.5) * t;
          ctx.beginPath();
          ctx.moveTo(ph.trail[i - 1].x, ph.trail[i - 1].y);
          ctx.lineTo(ph.trail[i].x, ph.trail[i].y);
          ctx.stroke();

          ctx.strokeStyle = '#fff3cf';
          ctx.globalAlpha = t * 0.55;
          ctx.lineWidth = 2.4 * t;
          ctx.stroke();
        }
        ctx.restore();
      }

      const px = Math.cos(ph.angle) * ph.radius;
      const py = Math.sin(ph.angle) * ph.radius;
      const dir = -state.rings[ph.ring].dir;
      const heading = ph.angle + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      const wing = Math.sin(state.time * 10 + ph.angle) * 3.5;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(heading);

      // Fiery ambient halo
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      halo.addColorStop(0, 'rgba(242, 184, 75, 0.52)');
      halo.addColorStop(0.6, 'rgba(212, 72, 47, 0.22)');
      halo.addColorStop(1, 'rgba(212, 72, 47, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.fill();

      // Gliding crimson-gold phoenix silhouette
      ctx.fillStyle = '#d4482f';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.quadraticCurveTo(3, -13 - wing, -11, -15 - wing * 0.6);
      ctx.quadraticCurveTo(-5, -4, -13, 0);
      ctx.quadraticCurveTo(-5, 4, -11, 15 + wing * 0.6);
      ctx.quadraticCurveTo(3, 13 + wing, 15, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#f7cf6b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRipples(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const r of state.ripples) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * (r.style === 'thunder' ? 0.96 : 0.9);
      ctx.lineWidth =
        r.style === 'thunder'
          ? 4.6
          : r.style === 'shatter' || r.style === 'quadrant'
            ? 3.8
            : r.style === 'frost'
              ? 3.2
              : 2.8;

      if (r.style === 'thunder' || r.style === 'treasure') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(10, r.radius));
        g.addColorStop(0, `rgba(255, 250, 232, ${(alpha * 0.62).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(232, 174, 52, ${(alpha * 0.38).toFixed(3)})`);
        g.addColorStop(1, 'rgba(232, 174, 52, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(10, r.radius), 0, TAU);
        ctx.fill();
      } else if (r.style === 'bomber') {
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, Math.max(10, r.radius));
        g.addColorStop(0, `rgba(255, 236, 200, ${(alpha * 0.56).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(212, 72, 47, ${(alpha * 0.36).toFixed(3)})`);
        g.addColorStop(1, 'rgba(212, 72, 47, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(10, r.radius), 0, TAU);
        ctx.fill();
      } else if (r.style === 'shield_break') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(10, r.radius));
        g.addColorStop(0, `rgba(255, 246, 204, ${(alpha * 0.52).toFixed(3)})`);
        g.addColorStop(0.65, `rgba(218, 162, 48, ${(alpha * 0.28).toFixed(3)})`);
        g.addColorStop(1, 'rgba(218, 162, 48, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(10, r.radius), 0, TAU);
        ctx.fill();
      } else if (r.style === 'heal') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(8, r.radius));
        g.addColorStop(0, `rgba(116, 218, 198, ${(alpha * 0.34).toFixed(3)})`);
        g.addColorStop(1, 'rgba(60, 148, 135, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, r.radius), 0, TAU);
        ctx.fill();
      } else if (r.style === 'blink') {
        ctx.setLineDash([6, 4]);
      } else if (r.style === 'frost' || r.style === 'shatter') {
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, Math.max(8, r.radius));
        g.addColorStop(0, `rgba(70, 119, 168, ${(alpha * 0.22).toFixed(3)})`);
        g.addColorStop(0.7, `rgba(125, 169, 209, ${(alpha * 0.14).toFixed(3)})`);
        g.addColorStop(1, 'rgba(70, 119, 168, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, r.radius), 0, TAU);
        ctx.fill();
      } else if (r.style === 'yin' || r.style === 'yang' || r.style === 'lotus') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(8, r.radius));
        g.addColorStop(0, hexToRgba(r.color, alpha * 0.26));
        g.addColorStop(1, hexToRgba(r.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, r.radius), 0, TAU);
        ctx.fill();
      }

      if (r.sides && r.sides >= 3) {
        ctx.rotate(state.time * (r.style === 'quadrant' ? 0.35 : 0.7));
        ctx.beginPath();
        for (let i = 0; i < r.sides; i++) {
          const a = (i / r.sides) * TAU;
          const x = Math.cos(a) * r.radius;
          const y = Math.sin(a) * r.radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Secondary luminous inner polygon for high readability on Xuan paper
        ctx.globalAlpha = alpha * 0.52;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < r.sides; i++) {
          const a = (i / r.sides) * TAU;
          const x = Math.cos(a) * r.radius * 0.84;
          const y = Math.sin(a) * r.radius * 0.84;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        if (r.style === 'shatter' || r.style === 'frost') {
          ctx.strokeStyle = r.style === 'shatter' ? PALETTE.violet : '#7da9d1';
          ctx.globalAlpha = alpha * 0.72;
          ctx.lineWidth = 2.0;
          ctx.rotate(Math.PI / r.sides);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, r.radius), 0, TAU);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.45;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, r.radius), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawShieldArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const arc of state.shieldArcs) {
      ctx.save();
      const baseColor = arc.flaming ? PALETTE.cinnabar : arc.color;
      ctx.strokeStyle = baseColor;
      ctx.globalAlpha = arc.flaming ? 0.34 : 0.25;
      ctx.lineWidth = arc.flaming ? 12 : 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, arc.angle - arc.arcSpan / 2, arc.angle + arc.arcSpan / 2);
      ctx.stroke();

      ctx.strokeStyle = arc.color;
      ctx.globalAlpha = 0.88;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = arc.flaming ? PALETTE.cinnabar : PALETTE.gold;
      ctx.globalAlpha = 0.86;
      ctx.lineWidth = arc.flaming ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius + 3.8, arc.angle - arc.arcSpan * 0.48, arc.angle + arc.arcSpan * 0.48);
      ctx.stroke();

      // Blazing ember nodes along 流火护天 shield arc
      if (arc.flaming) {
        const flicker = Math.sin(state.time * 12 + arc.slot) * 0.08;
        for (let k = -2; k <= 2; k++) {
          const fa = arc.angle + (k / 2.2) * (arc.arcSpan * 0.5) + flicker;
          const fx = Math.cos(fa) * (arc.radius + 4.5);
          const fy = Math.sin(fa) * (arc.radius + 4.5);
          ctx.fillStyle = k % 2 === 0 ? PALETTE.gold : PALETTE.cinnabar;
          ctx.beginPath();
          ctx.arc(fx, fy, 2.5, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawArrayCore(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();

    // 1. Delicate 8-petal breathing sacred lotus geometry behind the Array Core
    const breath = 1 + Math.sin(state.time * 2.0) * 0.04;
    ctx.save();
    ctx.rotate(state.time * 0.14);
    const petalR = (CORE_RADIUS + 26) * breath;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * TAU);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(60, 148, 135, 0.065)' : 'rgba(197, 144, 50, 0.06)';
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(60, 148, 135, 0.2)' : 'rgba(197, 144, 50, 0.2)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -CORE_RADIUS * 0.72);
      ctx.quadraticCurveTo(13, -petalR * 0.72, 0, -petalR);
      ctx.quadraticCurveTo(-13, -petalR * 0.72, 0, -CORE_RADIUS * 0.72);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Counter-rotating fine filigree golden rune ring
    ctx.save();
    ctx.rotate(-state.time * 0.38);
    ctx.strokeStyle = 'rgba(197, 144, 50, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS + 11, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Live rotating Taiji Harmony emblem around the core when active
    if (state.synergy.taijiActive) {
      ctx.save();
      ctx.rotate(state.time * 0.78);
      const tr = CORE_RADIUS + 23;

      ctx.fillStyle = 'rgba(251, 247, 239, 0.82)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, TAU);
      ctx.fill();

      // Yin half
      ctx.fillStyle = 'rgba(45, 75, 106, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      // Yang half
      ctx.fillStyle = 'rgba(197, 144, 50, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.arc(0, -tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, true);
      ctx.arc(0, tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      // Taiji eyes
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, -tr / 2, 4.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2d4b6a';
      ctx.beginPath();
      ctx.arc(0, tr / 2, 4.6, 0, TAU);
      ctx.fill();

      ctx.strokeStyle =
        state.synergy.taijiPhase === 'yin'
          ? 'rgba(70, 119, 168, 0.78)'
          : 'rgba(197, 144, 50, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Core hit / heal aura
    if (state.coreHitFlash > 0.02) {
      ctx.fillStyle = `rgba(201, 74, 56, ${(state.coreHitFlash * 0.3).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 16, 0, TAU);
      ctx.fill();
    } else if (state.coreHealFlash > 0.02) {
      ctx.fillStyle = `rgba(60, 148, 135, ${(state.coreHealFlash * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 14, 0, TAU);
      ctx.fill();
    }

    // Luminous breathing Core medallion
    const coreGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, CORE_RADIUS);
    coreGrad.addColorStop(0, '#fffdf9');
    coreGrad.addColorStop(0.75, PALETTE.paperWhite);
    coreGrad.addColorStop(1, '#e8dfcd');
    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = state.coreHitFlash > 0.1 ? PALETTE.cinnabar : PALETTE.ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // HP circular progress ring
    const hpRatio = Math.max(0, Math.min(1, state.coreHp / Math.max(1, state.coreMaxHp)));
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.12)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS - 6, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = hpRatio > 0.35 ? PALETTE.celadon : PALETTE.cinnabar;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS - 6, -Math.PI / 2, -Math.PI / 2 + hpRatio * TAU);
    ctx.stroke();

    // Shield outer ring if present
    if (state.coreShield > 0) {
      const shieldRatio = Math.min(1, state.coreShield / 60);
      ctx.strokeStyle = state.synergy.flameGuardActive ? PALETTE.cinnabar : PALETTE.frost;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 4.8, -Math.PI / 2, -Math.PI / 2 + shieldRatio * TAU);
      ctx.stroke();
    }

    // Active 「阵眼天雷」 golden charge ring around Core during Combat!
    if (state.mode === 'play' && state.phase === 'combat') {
      const chargeRatio =
        state.thunderMaxCooldown > 0.01
          ? Math.max(0, Math.min(1, 1 - state.thunderCooldown / state.thunderMaxCooldown))
          : 1;
      const isReady = state.thunderCooldown <= 0.01;
      const arcR = CORE_RADIUS + 8.5;

      if (isReady) {
        const pulse = 0.55 + Math.sin(state.time * 6.5) * 0.35;
        ctx.strokeStyle = `rgba(232, 168, 56, ${(0.35 + pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, 0, TAU);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(197, 144, 50, 0.16)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = isReady ? '#e8a838' : '#c59032';
      ctx.lineWidth = isReady ? 3.2 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, arcR, -Math.PI / 2, -Math.PI / 2 + chargeRatio * TAU);
      ctx.stroke();
    }

    // Center calligraphy glyph & HP readout
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('阵眼', 0, -4);

    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = '600 10px "Georgia", serif';
    const hpText =
      state.mode === 'title'
        ? '仙阵'
        : state.mode === 'gallery'
          ? '观阵'
          : state.coreShield > 0
            ? `${Math.ceil(state.coreHp)}+${Math.ceil(state.coreShield)}`
            : `${Math.ceil(state.coreHp)}`;
    ctx.fillText(hpText, 0, 13);

    ctx.restore();
  }

  private drawPhantomSwords(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.phantomSwords.length === 0) return;

    // Soft shimmering celadon halo connecting phantom swords
    ctx.save();
    ctx.strokeStyle = 'rgba(79, 163, 142, 0.3)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS + 28, 0, TAU);
    ctx.stroke();

    for (const ps of state.phantomSwords) {
      const sx = Math.cos(ps.angle) * ps.radius;
      const sy = Math.sin(ps.angle) * ps.radius;
      const tangent = ps.angle + Math.PI / 2;

      // Trailing jade light arc
      ctx.strokeStyle = 'rgba(79, 163, 142, 0.45)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, ps.radius, ps.angle - 0.48, ps.angle);
      ctx.stroke();

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(tangent);
      ctx.fillStyle = PALETTE.jade;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-4, 3.8);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-4, -3.8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSelectedRangePreview(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.mode !== 'play') return;
    // In combat, only show range circle when explicitly selected so an idle cursor doesn't clutter the arena
    const ref = state.phase === 'combat' ? state.selectedSlot : state.selectedSlot ?? state.hoveredSlot;
    if (!ref || ref.kind !== 'ring') return;
    const ring = state.rings[ref.ring];
    const sp = ring.slots[ref.slot];
    if (!sp) return;

    const def = SPIRIT_MAP[sp.defId];
    const pos = getSlotPosition(ring, ref.slot);
    const previewR = Math.min(WORLD_RADIUS * 0.92, def.range);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.fillStyle = hexToRgba(def.visual.primary, 0.055);
    ctx.beginPath();
    ctx.arc(0, 0, previewR, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = hexToRgba(def.visual.primary, 0.45);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, previewR, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private getActivePlacementHints(
    state: GameState,
    dragVisual: DragVisualState | null
  ): Map<string, PlacementHint> {
    const map = new Map<string, PlacementHint>();
    if (state.mode !== 'play' || state.phase !== 'prep') return map;

    let candidate: SpiritInstance | null = null;
    let excludeFrom: SlotRef | null = null;

    if (state.tutorialStep === 1) {
      // Keep Step 1 laser-focused on the single glowing golden target slot (inner ring slot 2 -> 对角连携)
      if (!state.rings[0].slots[2]) {
        map.set('0:2', {
          ring: 0,
          slot: 2,
          label: '落子·成对角',
          color: PALETTE.cinnabar,
          priority: 100,
          synergyKind: 'opposition',
        });
      }
      return map;
    }

    if (dragVisual) {
      candidate = dragVisual.spirit;
      excludeFrom = dragVisual.from;
    } else if (state.selectedSlot) {
      const ref = state.selectedSlot;
      candidate =
        ref.kind === 'bench'
          ? state.bench[ref.index]
          : ref.kind === 'overflow'
            ? (state.overflowBench[ref.index] ?? null)
            : state.rings[ref.ring].slots[ref.slot];
      excludeFrom = ref;
    }

    if (!candidate) return map;

    const hints = computePlacementHints(state, candidate, excludeFrom);
    for (const h of hints) {
      map.set(`${h.ring}:${h.slot}`, h);
    }
    return map;
  }

  private getMovingSpiritInfo(
    state: GameState,
    dragVisual: DragVisualState | null
  ): { spirit: SpiritInstance; from: SlotRef } | null {
    if (state.mode !== 'play' || state.phase !== 'prep') return null;
    if (dragVisual) {
      return { spirit: dragVisual.spirit, from: dragVisual.from };
    }
    if (state.selectedSlot) {
      const ref = state.selectedSlot;
      const spirit =
        ref.kind === 'bench'
          ? state.bench[ref.index]
          : ref.kind === 'overflow'
            ? (state.overflowBench[ref.index] ?? null)
            : state.rings[ref.ring].slots[ref.slot];
      if (spirit) return { spirit, from: ref };
    }
    return null;
  }

  private drawHoverPlacementPreview(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    dragVisual: DragVisualState | null
  ): void {
    const moving = this.getMovingSpiritInfo(state, dragVisual);
    if (!moving) return;
    const hovered = state.hoveredSlot;
    if (!hovered || hovered.kind !== 'ring') return;
    if (
      moving.from.kind === 'ring' &&
      moving.from.ring === hovered.ring &&
      moving.from.slot === hovered.slot
    ) {
      return;
    }

    const preview = computeSlotPreviewVisual(
      state,
      moving.spirit,
      hovered.ring,
      hovered.slot,
      moving.from
    );
    if (!preview) return;

    const targetPos = getSlotPosition(state.rings[hovered.ring], hovered.slot);
    const dashOffset = -state.time * 42;

    ctx.save();
    // Preview polygon (triad / quadrant / hexagram)
    if (preview.polygon && preview.polygon.length >= 3) {
      ctx.fillStyle = hexToRgba(preview.color, 0.14);
      ctx.beginPath();
      preview.polygon.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = preview.color;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = dashOffset;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Preview radial alignment ray
    if (preview.rayAngle !== undefined) {
      const endR = WORLD_RADIUS * 0.94;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 4.2;
      ctx.globalAlpha = 0.78;
      ctx.setLineDash([11, 6]);
      ctx.lineDashOffset = dashOffset;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(preview.rayAngle) * endR, Math.sin(preview.rayAngle) * endR);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Preview connecting tethers (opposition / frost-thunder / taiji / flame-guard)
    for (const line of preview.lines) {
      ctx.strokeStyle = hexToRgba(preview.color, 0.34);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();

      ctx.strokeStyle = preview.color;
      ctx.lineWidth = 3.0;
      ctx.setLineDash([9, 5]);
      ctx.lineDashOffset = dashOffset;
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Highlight missing 4th corner if hovering creates an incomplete quadrant
    if (preview.missingPoint) {
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = dashOffset;
      ctx.beginPath();
      ctx.arc(preview.missingPoint.x, preview.missingPoint.y, 18, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Prominent floating activation preview banner above the hovered slot!
    ctx.font = '700 13px "Noto Serif SC", "Songti SC", sans-serif';
    const tw = ctx.measureText(preview.label).width;
    const bw = tw + 22;
    const bh = 26;
    const bx = Math.max(-WORLD_RADIUS + bw / 2 + 8, Math.min(WORLD_RADIUS - bw / 2 - 8, targetPos.x));
    const by = targetPos.y - 40 < -WORLD_RADIUS + 20 ? targetPos.y + 42 : targetPos.y - 40;

    ctx.shadowColor = 'rgba(32, 24, 16, 0.22)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255, 252, 244, 0.98)';
    ctx.strokeStyle = preview.color;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 13);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    ctx.fillStyle = preview.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(preview.label, bx, by + 0.5);
    ctx.restore();
  }

  private resolveFollowedPresetIds(): string[] {
    return sharedPlacementGuide ? sharedPlacementGuide.followedPresetIds : loadFollowedPresets();
  }

  private resolveActiveGuideTarget(
    state: GameState,
    dragVisual: DragVisualState | null
  ): { defId: SpiritId | null; dragPos: { x: number; y: number } | null; from: SlotRef | null } {
    if (dragVisual) {
      return {
        defId: dragVisual.spirit.defId,
        dragPos: { x: dragVisual.worldX, y: dragVisual.worldY },
        from: dragVisual.from,
      };
    }
    if (state.selectedSlot) {
      const ref = state.selectedSlot;
      const sp =
        ref.kind === 'bench'
          ? state.bench[ref.index]
          : ref.kind === 'overflow'
            ? (state.overflowBench[ref.index] ?? null)
            : state.rings[ref.ring].slots[ref.slot];
      if (sp) {
        return { defId: sp.defId, dragPos: null, from: ref };
      }
    }
    if (sharedPlacementGuide?.activeDefId) {
      return {
        defId: sharedPlacementGuide.activeDefId,
        dragPos: sharedPlacementGuide.dragPos ?? null,
        from: null,
      };
    }
    if (state.hoveredSlot?.kind === 'bench') {
      const sp = state.bench[state.hoveredSlot.index];
      if (sp) {
        return { defId: sp.defId, dragPos: null, from: state.hoveredSlot };
      }
    }
    if (state.hoveredSlot?.kind === 'overflow') {
      const sp = state.overflowBench[state.hoveredSlot.index];
      if (sp) {
        return { defId: sp.defId, dragPos: null, from: state.hoveredSlot };
      }
    }
    return { defId: null, dragPos: null, from: null };
  }

  /**
   * Layer B (always-on subtle blueprint during Prep): for any followed Immortal Formation,
   * draw restrained dashed golden circles + translucent spirit ghost glyphs on empty missing slots.
   */
  private drawFollowedBlueprintGhosts(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.mode !== 'play' || state.phase !== 'prep') return;
    const followedIds = this.resolveFollowedPresetIds();
    if (followedIds.length === 0) return;

    const drawn = new Set<string>();
    for (const pid of followedIds) {
      const preset = GALLERY_PRESETS.find((p) => p.id === pid);
      if (!preset) continue;
      for (const pl of preset.placements) {
        const key = `${pl.ring}:${pl.slot}`;
        if (drawn.has(key)) continue;
        if (state.rings[pl.ring].slots[pl.slot] !== null) continue;
        drawn.add(key);

        const pos = getSlotPosition(state.rings[pl.ring], pl.slot);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.strokeStyle = 'rgba(197, 144, 50, 0.54)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 18.5, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.globalAlpha = 0.32;
        drawSpiritGlyph(ctx, SPIRIT_MAP[pl.defId], 1, 14.5, 0.4, 0);
        ctx.restore();
      }
    }
  }

  /**
   * Layer A (high-priority pinpoint placement guide): when dragging, selecting, or hovering a
   * spirit required by a followed Immortal Formation, spotlight every unsatisfied target (ring, slot)
   * with a breathing gilded-vermilion ring, translucent ghost, pointer callout banner, and curved drag arc.
   */
  private drawFollowedActivePlacementGuide(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    dragVisual: DragVisualState | null
  ): void {
    if (state.mode !== 'play' || state.phase !== 'prep') return;
    const followedIds = this.resolveFollowedPresetIds();
    if (followedIds.length === 0) return;

    const { defId, dragPos, from } = this.resolveActiveGuideTarget(state, dragVisual);
    if (!defId) return;

    interface GuideTarget {
      ring: RingIndex;
      slot: number;
      x: number;
      y: number;
      presetLabel: string;
      occupiedByOther: boolean;
    }

    const targets: GuideTarget[] = [];
    const seen = new Set<string>();

    for (const pid of followedIds) {
      const preset = GALLERY_PRESETS.find((p) => p.id === pid);
      if (!preset) continue;
      const pGrade = resolvePresetGrade(preset as { grade?: FormationGradeKey; placements: readonly unknown[] });
      const gradeLabel = GRADE_META[pGrade].label;
      const shortName = preset.shortName || preset.name.split('·')[0].trim();
      for (const pl of preset.placements) {
        if (pl.defId !== defId) continue;
        const key = `${pl.ring}:${pl.slot}`;
        if (seen.has(key)) continue;

        const current = state.rings[pl.ring].slots[pl.slot];
        const isSameSource =
          from?.kind === 'ring' && from.ring === pl.ring && from.slot === pl.slot;
        // Already satisfied by this exact spirit (and not currently lifted away): skip!
        if (current && current.defId === defId && !isSameSource) continue;
        // If user is simply selecting a spirit already standing in its exact right slot, don't nag it
        if (isSameSource && !dragVisual) continue;

        seen.add(key);
        const pos = getSlotPosition(state.rings[pl.ring], pl.slot);
        targets.push({
          ring: pl.ring,
          slot: pl.slot,
          x: pos.x,
          y: pos.y,
          presetLabel: `${gradeLabel}·${shortName}`,
          occupiedByOther: current !== null && !isSameSource,
        });
      }
    }

    if (targets.length === 0) return;

    const pulse = 0.65 + Math.sin(state.time * 6.0) * 0.35;

    // If actively dragging, draw a graceful curved golden dashed guiding arc to the nearest target slot
    if (dragPos) {
      let nearest = targets[0];
      let bestDist = Math.hypot(nearest.x - dragPos.x, nearest.y - dragPos.y);
      for (let i = 1; i < targets.length; i++) {
        const d = Math.hypot(targets[i].x - dragPos.x, targets[i].y - dragPos.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = targets[i];
        }
      }

      if (bestDist > 26) {
        const mx = (dragPos.x + nearest.x) * 0.5;
        const my = (dragPos.y + nearest.y) * 0.5;
        const dx = nearest.x - dragPos.x;
        const dy = nearest.y - dragPos.y;
        const bend = Math.min(48, bestDist * 0.24);
        const ctrlX = mx - (dy / bestDist) * bend;
        const ctrlY = my + (dx / bestDist) * bend;

        ctx.save();
        ctx.strokeStyle = 'rgba(232, 168, 56, 0.32)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dragPos.x, dragPos.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, nearest.x, nearest.y);
        ctx.stroke();

        ctx.strokeStyle = '#d95338';
        ctx.lineWidth = 2.8;
        ctx.setLineDash([9, 6]);
        ctx.lineDashOffset = -state.time * 52;
        ctx.beginPath();
        ctx.moveTo(dragPos.x, dragPos.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, nearest.x, nearest.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Solid golden arrowhead at target rim
        const endAngle = Math.atan2(nearest.y - ctrlY, nearest.x - ctrlX);
        const tipX = nearest.x - Math.cos(endAngle) * 26;
        const tipY = nearest.y - Math.sin(endAngle) * 26;
        ctx.translate(tipX, tipY);
        ctx.rotate(endAngle);
        ctx.fillStyle = '#d95338';
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-6, 5.2);
        ctx.lineTo(-3.5, 0);
        ctx.lineTo(-6, -5.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw breathing gilded-vermilion spotlight ring + translucent spirit ghost + pointer callout
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      ctx.save();
      ctx.translate(t.x, t.y);

      const haloR = 30 + pulse * 4.5;
      const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, haloR + 10);
      glow.addColorStop(0, `rgba(232, 168, 56, ${(0.42 * pulse).toFixed(3)})`);
      glow.addColorStop(0.65, `rgba(217, 83, 56, ${(0.24 * pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(217, 83, 56, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 10, 0, TAU);
      ctx.fill();

      // Rotating vermilion-gold outer spotlight ring
      ctx.save();
      ctx.rotate(state.time * 1.4);
      ctx.strokeStyle = '#d95338';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Semi-transparent target spirit ghost silhouette on empty slots
      if (!t.occupiedByOther) {
        ctx.save();
        ctx.globalAlpha = 0.56;
        drawSpiritGlyph(ctx, SPIRIT_MAP[defId], 1, 20.5, state.time, 0.25);
        ctx.restore();
      }

      // Floating pointer callout plaque with triangle pointer arrow (show up to 3 plaques to stay crisp)
      if (i < 3) {
        const label = `${t.occupiedByOther ? '互换至此' : '放入此处'} · ${t.presetLabel}`;
        ctx.font = '700 12px "Noto Serif SC", "Songti SC", sans-serif';
        const tw = ctx.measureText(label).width;
        const bw = tw + 18;
        const bh = 23;
        const placeBelow = t.y < -WORLD_RADIUS + 68;
        const by = placeBelow ? 42 : -42;

        ctx.shadowColor = 'rgba(32, 20, 12, 0.22)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = 'rgba(255, 251, 241, 0.98)';
        ctx.strokeStyle = '#d95338';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, by - bh / 2, bw, bh, 11.5);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.stroke();

        // Small triangle arrow pointing directly at the slot
        ctx.fillStyle = '#d95338';
        ctx.beginPath();
        if (placeBelow) {
          ctx.moveTo(0, by - bh / 2 - 6);
          ctx.lineTo(5, by - bh / 2);
          ctx.lineTo(-5, by - bh / 2);
        } else {
          ctx.moveTo(0, by + bh / 2 + 6);
          ctx.lineTo(5, by + bh / 2);
          ctx.lineTo(-5, by + bh / 2);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#a82e1e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, by + 0.5);
      }

      ctx.restore();
    }
  }

  private drawOrbitalSlots(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    dragVisual: DragVisualState | null
  ): void {
    const isEditing = state.mode === 'play' && state.phase === 'prep';
    const moving = this.getMovingSpiritInfo(state, dragVisual);
    const hasSelection = moving !== null;
    const hintMap = this.getActivePlacementHints(state, dragVisual);

    for (const ring of state.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        const pos = getSlotPosition(ring, slotIdx);
        const isSelected =
          state.selectedSlot?.kind === 'ring' &&
          state.selectedSlot.ring === ring.index &&
          state.selectedSlot.slot === slotIdx;
        const isHovered =
          state.hoveredSlot?.kind === 'ring' &&
          state.hoveredSlot.ring === ring.index &&
          state.hoveredSlot.slot === slotIdx;
        const isDragSource =
          dragVisual?.from.kind === 'ring' &&
          dragVisual.from.ring === ring.index &&
          dragVisual.from.slot === slotIdx;

        const hint = hintMap.get(`${ring.index}:${slotIdx}`);
        const isTutorialTarget =
          state.tutorialStep === 1 && ring.index === 0 && slotIdx === 2 && !sp;
        const isSwapCandidate =
          isEditing && hasSelection && sp !== null && !isSelected && !isDragSource && isHovered;

        ctx.save();
        ctx.translate(pos.x, pos.y);

        // Luminous synergy placement highlight on empty slots!
        if ((!sp || isDragSource) && (hint || isTutorialTarget)) {
          const pulse = 0.65 + Math.sin(state.time * 5.2) * 0.35;
          const ringColor = isTutorialTarget ? PALETTE.gold : hint!.color;
          const haloR = isTutorialTarget ? 28 + pulse * 5 : isHovered ? 29 + pulse * 3 : 24 + pulse * 3;

          const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, haloR + 7);
          glow.addColorStop(0, hexToRgba(ringColor, 0.36 * pulse));
          glow.addColorStop(1, 'rgba(245, 239, 228, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, haloR + 7, 0, TAU);
          ctx.fill();

          ctx.strokeStyle = ringColor;
          ctx.lineWidth = isTutorialTarget || isHovered ? 2.8 : 2.1;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, haloR, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Drop target / selection / swap ring highlight
        if (isSelected || (isHovered && isEditing)) {
          ctx.strokeStyle = isSelected ? PALETTE.cinnabar : isSwapCandidate ? PALETTE.gold : PALETTE.celadon;
          ctx.lineWidth = isSwapCandidate ? 2.8 : 2.4;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (isEditing && hasSelection && !sp && !hint) {
          const pulse = 0.55 + Math.sin(state.time * 4.2 + slotIdx) * 0.25;
          ctx.fillStyle = `rgba(60, 148, 135, ${(0.12 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 19, 0, TAU);
          ctx.fill();

          ctx.strokeStyle = `rgba(60, 148, 135, ${(0.62 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, 19, 0, TAU);
          ctx.stroke();
        }

        if (!sp || isDragSource) {
          // Empty slot socket (enlarges clearly when placing/moving, crisp high-contrast rim!)
          const socketR = isEditing && hasSelection ? 16 : 13.5;
          ctx.fillStyle =
            isTutorialTarget
              ? 'rgba(197, 144, 50, 0.26)'
              : isHovered && isEditing
                ? 'rgba(60, 148, 135, 0.24)'
                : isEditing && hasSelection
                  ? 'rgba(255, 253, 248, 0.96)'
                  : '#faf4e8';
          ctx.strokeStyle =
            isTutorialTarget
              ? PALETTE.gold
              : hint
                ? hint.color
                : isHovered && isEditing
                  ? PALETTE.celadon
                  : isEditing && hasSelection
                    ? 'rgba(46, 132, 120, 0.78)'
                    : 'rgba(39, 37, 35, 0.5)';
          ctx.lineWidth = isTutorialTarget || hint || (isEditing && hasSelection) ? 2.1 : 1.65;
          ctx.beginPath();
          ctx.arc(0, 0, socketR, 0, TAU);
          ctx.fill();
          ctx.stroke();

          if (isEditing && hasSelection && !isTutorialTarget) {
            // Crisp '+' drop indicator
            ctx.strokeStyle = hint ? hint.color : PALETTE.celadon;
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            ctx.moveTo(-5, 0);
            ctx.lineTo(5, 0);
            ctx.moveTo(0, -5);
            ctx.lineTo(0, 5);
            ctx.stroke();
          } else {
            ctx.fillStyle = hint || isTutorialTarget ? PALETTE.gold : 'rgba(39, 37, 35, 0.44)';
            ctx.beginPath();
            ctx.arc(0, 0, isTutorialTarget ? 3.6 : 2.9, 0, TAU);
            ctx.fill();
          }

          // Crisp floating synergy mini-badge above hinted slot (skip duplicate badge when hovered preview banner is active or during Step 1 overlay)
          if (hint && !isTutorialTarget && !isHovered) {
            const label = hint.label;
            const badgeColor = hint.color;
            ctx.font = '700 11.5px "Noto Serif SC", "Songti SC", sans-serif';
            const tw = ctx.measureText(label).width;
            const bw = tw + 14;
            const bh = 20;
            const by = -27;
            ctx.fillStyle = 'rgba(255, 253, 248, 0.97)';
            ctx.strokeStyle = badgeColor;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(-bw / 2, by - bh / 2, bw, bh, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = badgeColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, 0, by + 0.5);
          }
        } else {
          const def = SPIRIT_MAP[sp.defId];
          const glyphRadius = sp.tier === 3 ? 25.5 : sp.tier === 2 ? 23.5 : 22;
          drawSpiritGlyph(ctx, def, sp.tier, glyphRadius, state.time + sp.phaseOffset, sp.castFlash);

          // Subtle cooldown progress arc in combat
          if (state.phase === 'combat' && sp.maxCooldown > 0.05) {
            const ready = 1 - Math.max(0, Math.min(1, sp.cooldown / sp.maxCooldown));
            ctx.strokeStyle = def.visual.primary;
            ctx.globalAlpha = 0.42;
            ctx.lineWidth = 2.3;
            ctx.beginPath();
            ctx.arc(0, 0, glyphRadius + 3.5, -Math.PI / 2, -Math.PI / 2 + ready * TAU);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Compact tier roman numeral seal badge
          if (sp.tier >= 2) {
            ctx.fillStyle = sp.tier === 3 ? PALETTE.gold : def.visual.primary;
            ctx.beginPath();
            ctx.arc(17, -17, 8.5, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = PALETTE.paperWhite;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = PALETTE.paperWhite;
            ctx.font = '700 9.5px "Georgia", serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(TIER_NUMERALS[sp.tier], 17, -16.5);
          }

          // Explicit swap badge when hovering another spirit while moving/selecting!
          if (isSwapCandidate) {
            const swapLabel = '⇄ 点击互换';
            ctx.font = '700 11.5px "Noto Serif SC", "Songti SC", sans-serif';
            const tw = ctx.measureText(swapLabel).width;
            const bw = tw + 14;
            const bh = 21;
            const by = -32;
            ctx.fillStyle = 'rgba(255, 252, 244, 0.98)';
            ctx.strokeStyle = PALETTE.gold;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-bw / 2, by - bh / 2, bw, bh, 10.5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#8c5a10';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(swapLabel, 0, by + 0.5);
          }
        }

        ctx.restore();
      });
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
    // Spear charge warning crimson dashed trajectory toward core (drawn in world space before local transform)
    if (e.kind === 'spear' && e.chargeTimer > 0) {
      ctx.save();
      const pulse = 0.55 + Math.sin(time * 24) * 0.35;
      ctx.strokeStyle = `rgba(201, 74, 56, ${(0.72 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);

    // Subtle watercolor ink bleed halo beneath each demon
    const haloR = e.radius * 1.55;
    const g = ctx.createRadialGradient(0, 0, e.radius * 0.2, 0, 0, haloR);
    g.addColorStop(
      0,
      e.hitFlash > 0.15
        ? 'rgba(255, 245, 214, 0.55)'
        : e.kind === 'treasure'
          ? 'rgba(232, 174, 52, 0.36)'
          : 'rgba(39, 37, 35, 0.24)'
    );
    g.addColorStop(1, 'rgba(39, 37, 35, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, TAU);
    ctx.fill();

    // Status indicators: restrained ink-wash poison, burn, freeze, shock, slow & vulnerability
    if (e.freezeTimer > 0) {
      ctx.strokeStyle = 'rgba(116, 178, 224, 0.92)';
      ctx.fillStyle = 'rgba(182, 224, 248, 0.24)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + Math.PI / 6;
        const fx = Math.cos(a) * (e.radius + 6);
        const fy = Math.sin(a) * (e.radius + 6);
        if (k === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(70, 119, 168, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (e.poisonStacks > 0 || e.poisonTimer > 0) {
      ctx.strokeStyle = 'rgba(47, 122, 92, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 3.5, 0, TAU);
      ctx.stroke();
      const dots = Math.min(3, Math.max(1, e.poisonStacks));
      ctx.fillStyle = '#3f966e';
      for (let d = 0; d < dots; d++) {
        const pa = time * 2.4 + (d / dots) * TAU;
        ctx.beginPath();
        ctx.arc(Math.cos(pa) * (e.radius + 5), Math.sin(pa) * (e.radius + 5), 2.1, 0, TAU);
        ctx.fill();
      }
    }

    if (e.burnTimer > 0) {
      ctx.fillStyle = PALETTE.cinnabar;
      for (let b = 0; b < 2; b++) {
        const ba = time * 5.2 + b * Math.PI;
        const bx = Math.cos(ba) * (e.radius + 4);
        const by = Math.sin(ba) * (e.radius + 4) - 2;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, TAU);
        ctx.fill();
      }
    }

    if (e.stunTimer > 0 || e.shockTimer > 0) {
      ctx.strokeStyle = PALETTE.violet;
      ctx.lineWidth = 1.5;
      const sa = time * 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * (e.radius + 2), Math.sin(sa) * (e.radius + 2));
      ctx.lineTo(Math.cos(sa + 0.5) * (e.radius + 8), Math.sin(sa + 0.5) * (e.radius + 8));
      ctx.lineTo(Math.cos(sa + 1.0) * (e.radius + 4), Math.sin(sa + 1.0) * (e.radius + 4));
      ctx.stroke();
    }

    if (e.vulnTimer > 0) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 7.5);
      ctx.lineTo(e.radius + 7.5, 0);
      ctx.lineTo(0, e.radius + 7.5);
      ctx.lineTo(-e.radius - 7.5, 0);
      ctx.closePath();
      ctx.stroke();
    }

    // Elastic directional squash-and-stretch on hit + warm Xuan-paper flash
    ctx.save();
    if (e.hitSquash > 0.01) {
      const sq = Math.min(1, e.hitSquash);
      const hitAngle = Math.atan2(e.hitDirY || 0, e.hitDirX || 1);
      ctx.rotate(hitAngle);
      ctx.scale(1 - sq * 0.24, 1 + sq * 0.22);
      ctx.rotate(-hitAngle);
    }

    const shieldRatio = e.maxShield > 0 ? Math.max(0, e.shield / e.maxShield) : 0;
    drawEnemyPortrait(ctx, e.kind, 0, 0, e.radius, time + e.age * 0.35, e.bossArchetype, {
      angle: e.angle,
      hitFlash: e.hitFlash,
      dashActive: e.dashActive,
      shieldRatio,
    });

    // Warm Xuan-paper ivory/gold hit flash sheen overlay
    if (e.hitFlash > 0.06) {
      ctx.fillStyle = `rgba(255, 250, 232, ${Math.min(0.62, e.hitFlash * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.04, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Treasure chest bottom escape countdown arc
    if (e.kind === 'treasure' && typeof e.escapeTimer === 'number' && e.escapeTimer > 0) {
      const ratio = Math.max(0, Math.min(1, e.escapeTimer / 11));
      ctx.strokeStyle = 'rgba(197, 144, 50, 0.28)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      ctx.strokeStyle = ratio < 0.3 ? PALETTE.cinnabar : '#e8ae38';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 7, Math.PI * 0.15, Math.PI * 0.15 + Math.PI * 0.7 * ratio);
      ctx.stroke();
    }

    // Crisp HP bar + Segmented Golden Shield bar above HP bar
    const showHp =
      e.shield > 0 ||
      (e.hp < e.maxHp &&
        (e.kind === 'boss' ||
          e.kind === 'ward' ||
          e.kind === 'shielder' ||
          e.kind === 'treasure' ||
          e.kind === 'healer' ||
          e.maxHp > 50));

    if (showHp) {
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      const bw = e.kind === 'boss' ? 56 : e.kind === 'shielder' || e.kind === 'treasure' ? 32 : 26;
      const by = -e.radius - 11;

      ctx.fillStyle = 'rgba(39, 37, 35, 0.26)';
      ctx.fillRect(-bw / 2, by, bw, 4);
      ctx.fillStyle =
        e.kind === 'boss'
          ? PALETTE.cinnabar
          : e.kind === 'treasure'
            ? '#d99a26'
            : e.kind === 'healer'
              ? PALETTE.celadon
              : PALETTE.ink;
      ctx.fillRect(-bw / 2, by, bw * ratio, 4);

      if (e.maxShield > 0 && e.shield > 0) {
        const sRatio = Math.max(0, Math.min(1, e.shield / e.maxShield));
        const sby = by - 5.5;
        ctx.fillStyle = 'rgba(39, 37, 35, 0.28)';
        ctx.fillRect(-bw / 2, sby, bw, 4);
        ctx.fillStyle = '#f0b83a';
        ctx.fillRect(-bw / 2, sby, bw * sRatio, 4);
        // Subtle 3-segment dividers on golden shield bar
        ctx.fillStyle = 'rgba(110, 68, 8, 0.65)';
        for (let seg = 1; seg <= 2; seg++) {
          const sx = -bw / 2 + (bw * seg) / 3;
          ctx.fillRect(sx, sby, 1, 4);
        }
      }
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileEntity): void {
    // Bold luminous tapered ribbon trail
    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a = i / p.trail.length;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = a * 0.3;
        ctx.lineWidth = Math.max(3.2, p.radius * 1.45 * a);
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();

        ctx.globalAlpha = a * 0.78;
        ctx.lineWidth = Math.max(1.8, p.radius * 0.72 * a);
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'sword' || p.kind === 'feather' || p.kind === 'star_sword') {
      const len = p.kind === 'star_sword' ? 20 : p.kind === 'sword' ? 18.5 : 13;
      const halfW = p.kind === 'star_sword' ? 6.2 : p.kind === 'sword' ? 5.6 : 4.2;

      // Soft outer glow halo
      ctx.fillStyle = hexToRgba(p.color, 0.28);
      ctx.beginPath();
      ctx.moveTo(len + 4, 0);
      ctx.lineTo(-len * 0.45, halfW + 3);
      ctx.lineTo(-len * 0.9, 0);
      ctx.lineTo(-len * 0.45, -halfW - 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-len * 0.4, halfW);
      ctx.lineTo(-len * 0.8, 0);
      ctx.lineTo(-len * 0.4, -halfW);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.lineTo(len * 0.9, 0);
      ctx.stroke();
    } else if (p.kind === 'crescent') {
      ctx.strokeStyle = hexToRgba(p.color, 0.32);
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-p.radius * 0.35, 0, p.radius * 0.92, -1.06, 1.06);
      ctx.stroke();

      ctx.strokeStyle = p.color;
      ctx.lineWidth = 6.8;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.35, 0, p.radius * 0.9, -1.02, 1.02);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.25, 0, p.radius * 0.86, -0.84, 0.84);
      ctx.stroke();
    } else if (p.kind === 'meteor' || p.kind === 'alignment_meteor') {
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      aura.addColorStop(0, hexToRgba(p.color, 0.46));
      aura.addColorStop(1, hexToRgba(p.color, 0));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, TAU);
      ctx.fill();

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(0, 8.2);
      ctx.lineTo(-14, 0);
      ctx.lineTo(0, -8.2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(2, 0, 3.8, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'talisman') {
      // Spinning celadon-bordered Daoist sword talisman
      const spinRot = p.boomerang?.returning ? p.life * 14 : p.life * 10;
      ctx.rotate(spinRot);
      ctx.fillStyle = '#fff9eb';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-5.5, -10.5, 11, 21, 2.2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = PALETTE.cinnabar;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(2.6, -2);
      ctx.lineTo(-2.6, 2);
      ctx.lineTo(0, 7);
      ctx.stroke();
    } else if (p.kind === 'lotus_petal') {
      // Dark emerald-violet pointed venom lotus petal
      ctx.fillStyle = hexToRgba(p.secondaryColor || '#6b4c8e', 0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 6.2, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.quadraticCurveTo(1, 5.5, -9, 0);
      ctx.quadraticCurveTo(1, -5.5, 11, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#9fe2b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
    } else if (p.kind === 'prism_beam') {
      // Razor-sharp frost-white refracted crystalline spear beam
      ctx.fillStyle = 'rgba(130, 198, 240, 0.34)';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-4, 5.2);
      ctx.lineTo(-16, 0);
      ctx.lineTo(-4, -5.2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#3f7fb5';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-2, 3.2);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-2, -3.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(16, 0);
      ctx.stroke();
    } else if (p.kind === 'phoenix_feather') {
      // Blazing crimson-gold phoenix feather dart
      ctx.fillStyle = 'rgba(242, 184, 75, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 6.5, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#d4482f';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.quadraticCurveTo(2, 5.6, -12, 0);
      ctx.quadraticCurveTo(2, -5.6, 15, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fff1be';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = hexToRgba(p.color, 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.55, 0, TAU);
      ctx.fill();

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.9, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.55, 0, TAU);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const bolt of state.bolts) {
      if (bolt.points.length < 2) continue;
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'round';

      ctx.strokeStyle = bolt.color;
      ctx.globalAlpha = alpha * 0.42;
      ctx.lineWidth = bolt.width * 4.2;
      ctx.beginPath();
      bolt.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.98;
      ctx.lineWidth = bolt.width * 1.35;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = alpha * 0.94;
      ctx.lineWidth = Math.max(1.3, bolt.width * 0.55);
      ctx.stroke();

      // Crackling star flash at impact endpoint
      const tip = bolt.points[bolt.points.length - 1];
      ctx.fillStyle = bolt.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, Math.max(4, bolt.width * 1.8), 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, Math.max(2, bolt.width * 0.85), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.7, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.68, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawEssenceOrbs(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (!state.essenceOrbs || state.essenceOrbs.length === 0) return;
    for (const orb of state.essenceOrbs) {
      const alpha = Math.min(1, (orb.life / Math.max(0.01, orb.maxLife)) * 2.2);
      const r = orb.radius || 5.2;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Soft golden streak behind flying essence stone
      const spd = Math.hypot(orb.vx, orb.vy);
      if (spd > 20) {
        const tx = orb.x - (orb.vx / spd) * Math.min(26, spd * 0.065);
        const ty = orb.y - (orb.vy / spd) * Math.min(26, spd * 0.065);
        const grad = ctx.createLinearGradient(orb.x, orb.y, tx, ty);
        grad.addColorStop(0, 'rgba(245, 198, 72, 0.8)');
        grad.addColorStop(1, 'rgba(245, 198, 72, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = r * 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(orb.x, orb.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      // Outer golden bloom
      ctx.fillStyle = 'rgba(245, 198, 72, 0.34)';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r * 1.9, 0, TAU);
      ctx.fill();

      // Crisp gilded diamond spirit stone
      ctx.translate(orb.x, orb.y);
      ctx.fillStyle = orb.color || '#e5a42d';
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.9, 0);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(-r * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawKillStreakBanner(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.mode !== 'play' || state.phase !== 'combat') return;
    if (state.killStreak < 5 || state.killStreakTimer <= 0) return;

    const streak = state.killStreak;
    const rankLabel =
      streak >= 35
        ? '无双'
        : streak >= 20
          ? '破竹'
          : streak >= 10
            ? '墨飞'
            : '破墨';
    const text = `${streak}连斩 · ${rankLabel}`;
    const accent = streak >= 20 ? PALETTE.cinnabar : streak >= 10 ? '#b57414' : PALETTE.celadon;
    const alpha = Math.min(1, state.killStreakTimer * 1.4);
    const ratio = Math.max(0, Math.min(1, state.killStreakTimer / 2.6));

    // Anchor gracefully in upper-right of the central arena (never overlapping right dock or center Boss bar)
    const rightBound = this.cssWidth >= 1160 ? this.cssWidth - 356 : this.cssWidth - 300;
    const bx = Math.min(rightBound - 86, this.centerX + WORLD_RADIUS * this.worldScale * 0.68);
    const by = 36;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
    const tw = ctx.measureText(text).width;
    const pw = Math.max(122, tw + 28);
    const ph = 34;

    ctx.shadowColor = 'rgba(39, 30, 18, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(253, 249, 240, 0.96)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(bx - pw / 2, by - ph / 2, pw, ph, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Inner vermilion/gold calligraphy text
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx, by - 1.5);

    // Sleek streak timer progress strip at bottom edge
    const barW = pw - 16;
    ctx.fillStyle = 'rgba(39, 37, 35, 0.12)';
    ctx.fillRect(bx - barW / 2, by + ph / 2 - 5, barW, 2.5);
    ctx.fillStyle = accent;
    ctx.fillRect(bx - barW / 2, by + ph / 2 - 5, barW * ratio, 2.5);
    ctx.restore();
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const c of state.callouts) {
      const lifeRatio = Math.max(0, c.life / Math.max(0.01, c.maxLife));
      const alpha = Math.min(1, lifeRatio * 1.65);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const isDamage = c.kind === 'damage' || c.text.startsWith('-');
      if (isDamage) {
        const popScale = c.isCrit
          ? (c.scale ?? 1.28) * (lifeRatio > 0.78 ? 1 + (lifeRatio - 0.78) * 1.6 : 1)
          : (c.scale ?? 1);
        ctx.translate(c.x, c.y);
        ctx.scale(popScale, popScale);
        ctx.font = c.isCrit
          ? `800 ${Math.round(c.size * 1.12)}px "Georgia", "Noto Serif SC", serif`
          : `700 ${c.size}px "Georgia", "PingFang SC", sans-serif`;
        ctx.lineWidth = c.isCrit ? 4.2 : 3.2;
        ctx.strokeStyle = c.isCrit ? 'rgba(255, 250, 234, 0.98)' : 'rgba(251, 247, 239, 0.94)';
        ctx.strokeText(c.text, 0, 0);
        ctx.fillStyle = c.isCrit ? '#c93a24' : c.color;
        ctx.fillText(c.text, 0, 0);
        ctx.restore();
        continue;
      }

      const isIntersectionSeal = (c.kind as string) === 'intersection';
      if (isIntersectionSeal) {
        ctx.font = '700 11.5px "Noto Serif SC", "Songti SC", serif';
        const textW = ctx.measureText(c.text).width;
        const pillW = textW + 14;
        const pillH = 20;
        ctx.fillStyle = 'rgba(254, 250, 242, 0.93)';
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(c.x - pillW / 2, c.y - pillH / 2, pillW, pillH, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y + 0.5);
        ctx.restore();
        continue;
      }

      ctx.font = `700 ${c.size}px "Noto Serif SC", "Songti SC", serif`;
      const textW = ctx.measureText(c.text).width;
      const padX = c.size >= 15 ? 14 : 11;
      const pillH = c.size + 11;
      const pillW = textW + padX * 2;

      ctx.shadowColor = 'rgba(32, 24, 16, 0.16)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = 'rgba(253, 249, 240, 0.96)';
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.roundRect(c.x - pillW / 2, c.y - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();

      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y + 0.5);
      ctx.restore();
    }
  }
}
