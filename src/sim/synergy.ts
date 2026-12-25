import { PALETTE, RING_CONFIGS, WORLD_RADIUS } from '../data/palette.ts';
import {
  SPIRIT_MAP,
  getStarWingHaste,
  getTierPowerScale,
  getTriInstrumentAmp,
} from '../data/spirits.ts';
import type {
  AlignmentPreview,
  GameState,
  OppositionLink,
  RingIndex,
  RingState,
  TriadFormation,
} from '../types/game.ts';

export const TAU = Math.PI * 2;
export const ALIGN_TRIGGER_TOLERANCE = 0.165; // ~9.5 degrees
export const ALIGN_PREVIEW_TOLERANCE = 0.24; // ~13.7 degrees

export function normalizeAngle(angle: number): number {
  let a = angle % TAU;
  if (a < 0) a += TAU;
  return a;
}

export function angleDiff(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

export function meanAngle(angles: number[]): number {
  let sx = 0;
  let sy = 0;
  for (const a of angles) {
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  return Math.atan2(sy, sx);
}

export function getRingRadius(ringIndex: RingIndex): number {
  return WORLD_RADIUS * RING_CONFIGS[ringIndex].radiusRatio;
}

export function getSlotAngle(ring: RingState, slotIndex: number): number {
  return normalizeAngle(ring.angle + (slotIndex / ring.slots.length) * TAU);
}

export function getSlotPosition(ring: RingState, slotIndex: number): { x: number; y: number; angle: number } {
  const angle = getSlotAngle(ring, slotIndex);
  const r = getRingRadius(ring.index);
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    angle,
  };
}

export function computeSlotHaste(state: GameState, ringIndex: RingIndex, slotIndex: number): number {
  const ring = state.rings[ringIndex];
  const n = ring.slots.length;
  const left = ring.slots[(slotIndex - 1 + n) % n];
  const right = ring.slots[(slotIndex + 1) % n];

  let bonus = (state.passives.haste_all ?? 0) * 0.14;
  if (left && left.defId === 'star_wing') {
    bonus += getStarWingHaste(left.tier);
  }
  if (right && right.defId === 'star_wing') {
    bonus += getStarWingHaste(right.tier);
  }
  return 1 + bonus;
}

export function computeSynergyAmp(state: GameState): number {
  let bonus = 0;
  for (const ring of state.rings) {
    for (const s of ring.slots) {
      if (s && s.defId === 'tri_instrument') {
        bonus += getTriInstrumentAmp(s.tier);
      }
    }
  }
  return 1 + Math.min(2.6, bonus);
}

export function distancePointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function isPointInTriangle(
  px: number,
  py: number,
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
): boolean {
  const d1 = (px - b.x) * (a.y - b.y) - (a.x - b.x) * (py - b.y);
  const d2 = (px - c.x) * (b.y - c.y) - (b.x - c.x) * (py - c.y);
  const d3 = (px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

export function evaluateSynergies(state: GameState): void {
  const triAmp = computeSynergyAmp(state);
  const oppPassive = 1 + (state.passives.opposition_edge ?? 0) * 0.45;
  const taijiPassive = 1 + (state.passives.taiji_flux ?? 0) * 0.4;

  // 1. 对角连携 (180° Opposition on same ring)
  const oppositions: OppositionLink[] = [];
  for (const ring of state.rings) {
    const half = ring.slots.length / 2;
    for (let i = 0; i < half; i++) {
      const a = ring.slots[i];
      const b = ring.slots[i + half];
      if (!a || !b) continue;
      const posA = getSlotPosition(ring, i);
      const posB = getSlotPosition(ring, i + half);
      const tierPower = (getTierPowerScale(a.tier) + getTierPowerScale(b.tier)) * 0.5;
      const color =
        a.tier >= b.tier
          ? SPIRIT_MAP[a.defId].visual.primary
          : SPIRIT_MAP[b.defId].visual.primary;
      oppositions.push({
        ring: ring.index,
        slotA: i,
        slotB: i + half,
        x1: posA.x,
        y1: posA.y,
        x2: posB.x,
        y2: posB.y,
        color,
        power: 14 * tierPower * triAmp * oppPassive,
      });
    }
  }

  // 2. 三才三角 (120° Tri-Formation on middle ring: [0,2,4] or [1,3,5])
  const triads: TriadFormation[] = [];
  const midRing = state.rings[1];
  const triadSets: Array<[number, number, number]> = [
    [0, 2, 4],
    [1, 3, 5],
  ];
  for (const set of triadSets) {
    const s0 = midRing.slots[set[0]];
    const s1 = midRing.slots[set[1]];
    const s2 = midRing.slots[set[2]];
    if (!s0 || !s1 || !s2) continue;
    const p0 = getSlotPosition(midRing, set[0]);
    const p1 = getSlotPosition(midRing, set[1]);
    const p2 = getSlotPosition(midRing, set[2]);
    const avgTierScale =
      (getTierPowerScale(s0.tier) + getTierPowerScale(s1.tier) + getTierPowerScale(s2.tier)) / 3;
    triads.push({
      ring: 1,
      slots: set,
      points: [
        { x: p0.x, y: p0.y },
        { x: p1.x, y: p1.y },
        { x: p2.x, y: p2.y },
      ],
      color: set[0] === 0 ? PALETTE.celadon : PALETTE.gold,
      power: 24 * avgTierScale * triAmp * taijiPassive,
    });
  }

  // 3. 阴阳合璧 (Taiji Harmony)
  let yinBest = 0;
  let yangBest = 0;
  for (const ring of state.rings) {
    for (const s of ring.slots) {
      if (!s) continue;
      if (s.defId === 'taiji_yin') yinBest = Math.max(yinBest, getTierPowerScale(s.tier));
      if (s.defId === 'taiji_yang') yangBest = Math.max(yangBest, getTierPowerScale(s.tier));
    }
  }
  const taijiActive = yinBest > 0 && yangBest > 0;
  const taijiPower = taijiActive ? 26 * ((yinBest + yangBest) * 0.5) * triAmp * taijiPassive : 0;

  // 4. 三环交汇 (Radial Alignment previews & potential count)
  const innerOccupied: Array<{ slot: number; angle: number }> = [];
  const midOccupied: Array<{ slot: number; angle: number }> = [];
  const outerOccupied: Array<{ slot: number; angle: number }> = [];

  state.rings[0].slots.forEach((s, idx) => {
    if (s) innerOccupied.push({ slot: idx, angle: getSlotAngle(state.rings[0], idx) });
  });
  state.rings[1].slots.forEach((s, idx) => {
    if (s) midOccupied.push({ slot: idx, angle: getSlotAngle(state.rings[1], idx) });
  });
  state.rings[2].slots.forEach((s, idx) => {
    if (s) outerOccupied.push({ slot: idx, angle: getSlotAngle(state.rings[2], idx) });
  });

  const alignmentPreviews: AlignmentPreview[] = [];
  const tol = state.phase === 'prep' ? ALIGN_PREVIEW_TOLERANCE : ALIGN_TRIGGER_TOLERANCE;
  for (const i of innerOccupied) {
    for (const m of midOccupied) {
      if (angleDiff(i.angle, m.angle) > tol) continue;
      for (const o of outerOccupied) {
        if (angleDiff(m.angle, o.angle) <= tol && angleDiff(i.angle, o.angle) <= tol * 1.15) {
          alignmentPreviews.push({
            angle: meanAngle([i.angle, m.angle, o.angle]),
            innerSlot: i.slot,
            midSlot: m.slot,
            outerSlot: o.slot,
          });
        }
      }
    }
  }

  const canAlign = innerOccupied.length > 0 && midOccupied.length > 0 && outerOccupied.length > 0;

  state.synergy.oppositions = oppositions;
  state.synergy.triads = triads;
  state.synergy.taijiActive = taijiActive;
  state.synergy.taijiPower = taijiPower;
  state.synergy.alignmentPreviews = alignmentPreviews;
  state.synergy.alignmentCount = canAlign
    ? Math.min(innerOccupied.length, midOccupied.length, outerOccupied.length)
    : 0;
  state.synergy.triAmpMultiplier = triAmp;
}
