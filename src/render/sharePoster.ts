import {
  APP_SUBTITLE,
  APP_TITLE,
  APP_VERSION,
  CORE_RADIUS,
  PALETTE,
  RING_CONFIGS,
  TIER_NUMERALS,
  WORLD_RADIUS,
} from '../data/palette.ts';
import { SPIRIT_MAP, getSpiritSetWeight } from '../data/spirits.ts';
import type { LeaderboardRunEntry, SnapshotRingState } from '../storage/leaderboard.ts';
import type { RingIndex } from '../types/game.ts';
import { getPaperTextureTile } from './paperTexture.ts';
import { drawSpiritGlyph } from './spiritGlyphs.ts';

const TAU = Math.PI * 2;
const SNAPSHOT_START_ANGLE = -Math.PI / 2;

function getSnapRingRadius(ringIndex: RingIndex): number {
  return WORLD_RADIUS * RING_CONFIGS[ringIndex].radiusRatio;
}

function getSnapSlotPos(
  ringIndex: RingIndex,
  slotCount: number,
  slotIndex: number
): { x: number; y: number; angle: number } {
  const angle = SNAPSHOT_START_ANGLE + (slotIndex / slotCount) * TAU;
  const r = getSnapRingRadius(ringIndex);
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r, angle };
}

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function drawCornerFret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  size = 28
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.moveTo(8, size * 0.72);
  ctx.lineTo(8, 8);
  ctx.lineTo(size * 0.72, 8);
  ctx.stroke();
  ctx.restore();
}

function drawVermilionSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  chars: [string, string, string, string]
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = PALETTE.cinnabar;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, 5);
  ctx.fill();

  ctx.strokeStyle = PALETTE.paperLight;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(-size / 2 + 5, -size / 2 + 5, size - 10, size - 10);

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

/**
 * Synchronously renders a complete 3-ring formation snapshot (Xuan paper, compass dial,
 * active geometric formation overlays, Array Core, and all spirit glyphs) onto any canvas.
 * Shared by both the Leaderboard replay preview and the HD share poster exporter.
 */
export function renderFormationSnapshotToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rings: readonly SnapshotRingState[]
): void {
  ctx.save();

  // 1. Warm Xuan-paper textured base
  const tile = getPaperTextureTile();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(0, 0, w, h);
  }

  const cx = w / 2;
  const cy = h / 2;
  const minDim = Math.min(w, h);
  const scale = (minDim * 0.455) / WORLD_RADIUS;

  const vig = ctx.createRadialGradient(cx, cy, minDim * 0.12, cx, cy, minDim * 0.65);
  vig.addColorStop(0, 'rgba(255, 252, 246, 0.24)');
  vig.addColorStop(1, 'rgba(176, 158, 128, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 2. Outer celestial degree compass dial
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
    const len = major ? 11 : mid ? 6.5 : 3;
    ctx.strokeStyle = major ? 'rgba(39, 37, 35, 0.36)' : 'rgba(39, 37, 35, 0.13)';
    ctx.lineWidth = major ? 1.3 : 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * (outerDialR - len), Math.sin(rad) * (outerDialR - len));
    ctx.lineTo(Math.cos(rad) * outerDialR, Math.sin(rad) * outerDialR);
    ctx.stroke();
  }

  const cardinals: Array<[string, number]> = [
    ['子', -Math.PI / 2],
    ['卯', 0],
    ['午', Math.PI / 2],
    ['酉', Math.PI],
  ];
  ctx.fillStyle = 'rgba(39, 37, 35, 0.42)';
  ctx.font = '600 13px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, a] of cardinals) {
    ctx.fillText(label, Math.cos(a) * (outerDialR + 17), Math.sin(a) * (outerDialR + 17));
  }

  // Normalize rings safely by index 0..2
  const ringMap: [SnapshotRingState, SnapshotRingState, SnapshotRingState] = [
    rings.find((r) => r.index === 0) ?? { index: 0, dir: 1, slots: Array(4).fill(null) },
    rings.find((r) => r.index === 1) ?? { index: 1, dir: -1, slots: Array(6).fill(null) },
    rings.find((r) => r.index === 2) ?? { index: 2, dir: 1, slots: Array(8).fill(null) },
  ];

  // 3. Geometric Formation Overlays (Triad / Hexagram, Quadrants, Opposition tethers, Adjacency)
  const midRing = ringMap[1];
  const midOccupied = midRing.slots
    .map((s, idx) => (s ? idx : -1))
    .filter((idx) => idx >= 0);

  if (midOccupied.length >= 6) {
    // Hexagram: two interlocking equilateral triangles
    for (const set of [
      [0, 2, 4],
      [1, 3, 5],
    ]) {
      const pts = set.map((idx) => getSnapSlotPos(1, 6, idx));
      ctx.save();
      ctx.fillStyle = 'rgba(197, 144, 50, 0.08)';
      ctx.strokeStyle = set[0] === 0 ? PALETTE.celadon : PALETTE.gold;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (midOccupied.length >= 3) {
    const eqSets: Array<[number, number, number]> = [
      [0, 2, 4],
      [1, 3, 5],
    ];
    const eqFound = eqSets.filter((set) => set.every((idx) => midRing.slots[idx] !== null));
    const drawSets =
      eqFound.length > 0 ? eqFound : [[midOccupied[0], midOccupied[1], midOccupied[2]]];
    for (const set of drawSets) {
      const pts = set.map((idx) => getSnapSlotPos(1, 6, idx));
      ctx.save();
      ctx.fillStyle = 'rgba(60, 148, 135, 0.1)';
      ctx.strokeStyle = PALETTE.celadon;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Quadrants (inner 0,1,2,3 and outer 0,2,4,6 / 1,3,5,7)
  const quadGroups: Array<{ ring: RingIndex; slots: number[] }> = [
    { ring: 0, slots: [0, 1, 2, 3] },
    { ring: 2, slots: [0, 2, 4, 6] },
    { ring: 2, slots: [1, 3, 5, 7] },
  ];
  for (const grp of quadGroups) {
    const rState = ringMap[grp.ring];
    const present = grp.slots.filter((idx) => rState.slots[idx] !== null);
    if (present.length >= 3) {
      const pts = grp.slots.map((idx) => getSnapSlotPos(grp.ring, rState.slots.length, idx));
      ctx.save();
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = present.length === 4 ? 2.0 : 1.4;
      if (present.length === 3) ctx.setLineDash([6, 5]);
      else {
        ctx.fillStyle = 'rgba(212, 122, 46, 0.06)';
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      if (present.length === 4) ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Opposition 180° laser tethers & adjacency glints
  for (const rState of ringMap) {
    const n = rState.slots.length;
    const half = n / 2;
    for (let i = 0; i < half; i++) {
      const a = rState.slots[i];
      const b = rState.slots[i + half];
      if (!a || !b) continue;
      const pA = getSnapSlotPos(rState.index, n, i);
      const pB = getSnapSlotPos(rState.index, n, i + half);
      const col =
        a.tier >= b.tier
          ? SPIRIT_MAP[a.defId].visual.primary
          : SPIRIT_MAP[b.defId].visual.primary;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Concentric Orbital Rings & Direction Chevrons
  for (let rIdx = 0; rIdx < 3; rIdx++) {
    const r = getSnapRingRadius(rIdx as RingIndex);
    const dir = ringMap[rIdx].dir;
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

    // Direction chevrons
    ctx.strokeStyle = dir === 1 ? 'rgba(60, 148, 135, 0.55)' : 'rgba(197, 144, 50, 0.6)';
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 4; c++) {
      const a = SNAPSHOT_START_ANGLE + (c / 4) * TAU + Math.PI / ringMap[rIdx].slots.length;
      const tangent = a + (dir === 1 ? Math.PI / 2 : -Math.PI / 2);
      ctx.save();
      ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
      ctx.rotate(tangent);
      ctx.beginPath();
      ctx.moveTo(-4, -3.5);
      ctx.lineTo(2.5, 0);
      ctx.lineTo(-4, 3.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Center Array Core (+ Taiji Emblem if Taiji Harmony active)
  let hasYin = false;
  let hasYang = false;
  let taijiWeight = 0;
  for (const rState of ringMap) {
    for (const sp of rState.slots) {
      if (!sp) continue;
      if (sp.defId === 'taiji_yin') hasYin = true;
      if (sp.defId === 'taiji_yang') hasYang = true;
      if (SPIRIT_MAP[sp.defId].school === 'taiji') {
        taijiWeight += getSpiritSetWeight(sp.tier);
      }
    }
  }
  if ((hasYin && hasYang) || taijiWeight >= 3) {
    const tr = CORE_RADIUS + 18;
    ctx.save();
    ctx.fillStyle = 'rgba(45, 75, 106, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
    ctx.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
    ctx.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
    ctx.fill();
    ctx.strokeStyle = 'rgba(122, 87, 163, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, tr, 0, TAU);
    ctx.stroke();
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
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS - 6, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 18px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('阵眼', 0, 1);

  // 6. Spirit Glyphs on All 18 Slots (synchronous vector drawing!)
  for (const rState of ringMap) {
    const n = rState.slots.length;
    rState.slots.forEach((slot, idx) => {
      const pos = getSnapSlotPos(rState.index, n, idx);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (slot && SPIRIT_MAP[slot.defId]) {
        const def = SPIRIT_MAP[slot.defId];
        drawSpiritGlyph(ctx, def, slot.tier, 22, 0.5, 0);
        if (slot.tier >= 2) {
          ctx.fillStyle = slot.tier === 3 ? PALETTE.gold : def.visual.primary;
          ctx.beginPath();
          ctx.arc(16, -16, 8, 0, TAU);
          ctx.fill();
          ctx.fillStyle = PALETTE.paperWhite;
          ctx.font = '700 10px "Georgia", serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(TIER_NUMERALS[slot.tier], 16, -15.5);
        }
      } else {
        ctx.fillStyle = PALETTE.paperLight;
        ctx.strokeStyle = 'rgba(39, 37, 35, 0.26)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  ctx.restore();
}

function drawPillGroup(
  ctx: CanvasRenderingContext2D,
  items: Array<{ text: string; color: string; featured?: boolean }>,
  startX: number,
  startY: number,
  maxWidth: number,
  maxRows: number
): number {
  ctx.save();
  ctx.font = '600 14px "Noto Serif SC", "Songti SC", "Microsoft YaHei", sans-serif';
  let cx = startX;
  let cy = startY;
  let row = 0;
  const pillH = 26;
  const gapX = 8;
  const gapY = 8;

  for (const item of items) {
    const tw = ctx.measureText(item.text).width;
    const pw = Math.min(maxWidth, tw + 20);
    if (cx + pw > startX + maxWidth) {
      row += 1;
      if (row >= maxRows) break;
      cx = startX;
      cy += pillH + gapY;
    }

    ctx.fillStyle = item.featured ? 'rgba(201, 74, 56, 0.14)' : 'rgba(251, 247, 239, 0.92)';
    ctx.strokeStyle = item.color;
    ctx.lineWidth = item.featured ? 1.8 : 1.4;
    ctx.beginPath();
    ctx.roundRect(cx, cy, pw, pillH, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.text, cx + 10, cy + pillH / 2 + 0.5);

    cx += pw + gapX;
  }

  ctx.restore();
  return cy + pillH;
}

/**
 * Generates a crisp 1200×760 Xuan-paper battle report share poster PNG,
 * triggers browser download, and returns the PNG data URL.
 */
export function exportRunSharePoster(entry: LeaderboardRunEntry, rank?: number): string {
  const W = 1200;
  const H = 760;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Xuan-paper textured scroll backdrop
  const tile = getPaperTextureTile();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(0, 0, W, H);
  }

  const vig = ctx.createRadialGradient(W * 0.45, H * 0.5, 180, W * 0.5, H * 0.5, 760);
  vig.addColorStop(0, 'rgba(255, 252, 246, 0.12)');
  vig.addColorStop(1, 'rgba(176, 158, 128, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Double ink scroll frame & corner frets
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  drawCornerFret(ctx, 36, 36, 1, 1);
  drawCornerFret(ctx, W - 36, 36, -1, 1);
  drawCornerFret(ctx, 36, H - 36, 1, -1);
  drawCornerFret(ctx, W - 36, H - 36, -1, -1);

  // 2. Left Hero: 660×660 Crisp Three-Ring Formation Snapshot
  const mapX = 48;
  const mapY = 50;
  const mapSize = 660;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapSize, mapSize, 12);
  ctx.clip();
  ctx.translate(mapX, mapY);
  renderFormationSnapshotToCanvas(ctx, mapSize, mapSize, entry.rings);
  ctx.restore();

  ctx.strokeStyle = 'rgba(39, 37, 35, 0.26)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapSize, mapSize, 12);
  ctx.stroke();

  // Ring direction legend inside bottom of formation frame
  const dirSummary = entry.rings
    .map((r) => `${RING_CONFIGS[r.index].name}${r.dir === 1 ? '顺↻' : '逆↺'}`)
    .join('  ·  ');
  ctx.fillStyle = 'rgba(90, 83, 74, 0.85)';
  ctx.font = '500 13px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(dirSummary, mapX + mapSize / 2, mapY + mapSize - 14);

  // 3. Right Panel: Title, Rank Badge, 4 Core Stats, Active Synergies, Passives, Signature
  const rx = 740;
  const rw = 412;

  // Title & Subtitle
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 40px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.fillText(APP_TITLE, rx, 94);

  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = '500 14px "Georgia", serif';
  ctx.fillText(`${APP_SUBTITLE.toUpperCase()}  ·  v${APP_VERSION}  ·  仙阵战报`, rx, 120);

  // Optional Rank Badge
  if (rank !== undefined && rank >= 1) {
    const badgeText = rank <= 3 ? `仙阵榜 第 ${rank} 名` : `榜单 #${rank}`;
    ctx.save();
    ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
    const bw = ctx.measureText(badgeText).width + 26;
    const bx = rx + rw - bw;
    const by = 60;
    ctx.fillStyle = rank <= 3 ? PALETTE.cinnabar : PALETTE.gold;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 32, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.paperLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + bw / 2, by + 16.5);
    ctx.restore();
  }

  // Ink divider with diamond
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rx, 138);
  ctx.lineTo(rx + rw, 138);
  ctx.stroke();

  // 4 Core Stat Boxes (2×2 Grid)
  const stats = [
    { label: '抵达波次', value: `第 ${entry.wave} 波`, color: PALETTE.cinnabar },
    { label: '战斗时长', value: formatDuration(entry.durationSec), color: PALETTE.ink },
    { label: '伏妖总数', value: `${entry.totalKills} 只`, color: PALETTE.celadon },
    { label: '巅峰共鸣', value: `${entry.peakSynergies} 重`, color: PALETTE.gold },
  ];

  const cardW = (rw - 14) / 2;
  const cardH = 74;
  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = rx + col * (cardW + 14);
    const sy = 156 + row * (cardH + 12);

    ctx.fillStyle = 'rgba(251, 247, 239, 0.88)';
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, cardW, cardH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = '500 13px "Noto Serif SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(st.label, sx + 14, sy + 12);

    ctx.fillStyle = st.color;
    ctx.font = '700 24px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText(st.value, sx + 14, sy + 34);
  });

  // Active Geometric Formations & Traits Section
  let cursorY = 334;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('已启阵法与套装', rx, cursorY);
  cursorY += 12;

  const getFormationBadgeStyle = (
    text: string
  ): { color: string; featured: boolean; priority: number } => {
    if (text.startsWith('★仙阵')) return { color: '#9e2b1d', featured: true, priority: 4 };
    if (text.startsWith('★天阵')) return { color: '#b87a1c', featured: true, priority: 3 };
    if (text.startsWith('★地阵')) return { color: '#644899', featured: true, priority: 2 };
    if (text.startsWith('★人阵')) return { color: '#2b7d72', featured: true, priority: 1 };
    return { color: PALETTE.cinnabar, featured: false, priority: 0 };
  };

  const geoBadges = entry.activeGeoNames
    .map((n) => {
      const style = getFormationBadgeStyle(n);
      return { text: n, color: style.color, featured: style.featured, priority: style.priority };
    })
    .sort((a, b) => b.priority - a.priority);

  const badgeItems: Array<{ text: string; color: string; featured?: boolean }> = [
    ...geoBadges.map(({ text, color, featured }) => ({ text, color, featured })),
    ...entry.activeTraitNames.map((n) => ({ text: n, color: PALETTE.celadon })),
  ];
  if (badgeItems.length === 0) {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = '500 13px "Noto Serif SC", sans-serif';
    ctx.fillText('初入阵道，尚无成套共鸣', rx, cursorY + 16);
    cursorY += 36;
  } else {
    cursorY = drawPillGroup(ctx, badgeItems.slice(0, 9), rx, cursorY, rw, 3) + 18;
  }

  // Passives / Endless Seals Section
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('阵道秘印与圣物', rx, cursorY + 6);
  cursorY += 18;

  if (entry.passives.length === 0) {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = '500 13px "Noto Serif SC", sans-serif';
    ctx.fillText('无额外圣物', rx, cursorY + 14);
  } else {
    const passiveItems = entry.passives.slice(0, 8).map((p) => ({
      text: p.stacks > 1 ? `${p.name} ×${p.stacks}` : p.name,
      color: PALETTE.gold,
    }));
    drawPillGroup(ctx, passiveItems, rx, cursorY, rw, 3);
  }

  // Bottom Footer: Date, Dao Reward, Vermilion Seal, and "by Romantic-White"
  ctx.strokeStyle = 'rgba(39, 37, 35, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rx, H - 116);
  ctx.lineTo(rx + rw, H - 116);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = '500 13px "Georgia", serif';
  ctx.fillText(`${formatDate(entry.timestamp)}  ·  获道韵 +${entry.daoEarned}`, rx, H - 84);

  ctx.fillStyle = PALETTE.cinnabar;
  ctx.font = '700 17px "Georgia", "Noto Serif SC", serif';
  ctx.fillText('by Romantic-White', rx, H - 54);

  drawVermilionSeal(ctx, rx + rw - 38, H - 74, 64, ['仙', '阵', '留', '影']);

  // Trigger download & return dataURL
  const dataUrl = canvas.toDataURL('image/png');
  try {
    const link = document.createElement('a');
    link.download = `aura-array-wave-${entry.wave}-v${APP_VERSION}.png`;
    link.href = dataUrl;
    link.click();
  } catch {
    // Ignore automated/headless download blocks
  }
  return dataUrl;
}
