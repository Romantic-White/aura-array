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
  PlacementHint,
  PreviewSynergyVisual,
  QuadrantFormation,
  RingIndex,
  RingState,
  SlotRef,
  SpiritInstance,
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

export function getSlotPosition(
  ring: RingState,
  slotIndex: number
): { x: number; y: number; angle: number } {
  const angle = getSlotAngle(ring, slotIndex);
  const r = getRingRadius(ring.index);
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    angle,
  };
}

export function computeSlotHaste(
  state: GameState,
  ringIndex: RingIndex,
  slotIndex: number
): number {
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
  if (state.synergy.baguaActive) {
    bonus += state.synergy.baguaHasteBonus;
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

  // 3. 四象方阵 (Inner ring 4/4 full OR Outer ring 90° 4-slot square [0,2,4,6] / [1,3,5,7])
  const quadrants: QuadrantFormation[] = [];
  const innerRing = state.rings[0];
  if (innerRing.slots.every((s) => s !== null)) {
    const pts = [0, 1, 2, 3].map((idx) => {
      const p = getSlotPosition(innerRing, idx);
      return { x: p.x, y: p.y };
    });
    const avg =
      innerRing.slots.reduce((acc, sp) => acc + (sp ? getTierPowerScale(sp.tier) : 0), 0) / 4;
    quadrants.push({
      ring: 0,
      slots: [0, 1, 2, 3],
      points: pts,
      color: PALETTE.amber,
      power: 28 * avg * triAmp,
    });
  }
  const outerRing = state.rings[2];
  const outerQuadSets: Array<[number, number, number, number]> = [
    [0, 2, 4, 6],
    [1, 3, 5, 7],
  ];
  for (const set of outerQuadSets) {
    if (set.every((idx) => outerRing.slots[idx] !== null)) {
      const pts = set.map((idx) => {
        const p = getSlotPosition(outerRing, idx);
        return { x: p.x, y: p.y };
      });
      const avg =
        set.reduce((acc, idx) => {
          const sp = outerRing.slots[idx];
          return acc + (sp ? getTierPowerScale(sp.tier) : 0);
        }, 0) / 4;
      quadrants.push({
        ring: 2,
        slots: set,
        points: pts,
        color: set[0] === 0 ? PALETTE.gold : PALETTE.amber,
        power: 32 * avg * triAmp,
      });
    }
  }

  // 4. 六合星芒 (Middle ring 6/6 full)
  const hexagramActive = midRing.slots.every((s) => s !== null);
  const hexagramPoints = hexagramActive
    ? [0, 1, 2, 3, 4, 5].map((idx) => {
        const p = getSlotPosition(midRing, idx);
        return { x: p.x, y: p.y };
      })
    : [];
  const hexagramAvg = hexagramActive
    ? midRing.slots.reduce((acc, sp) => acc + (sp ? getTierPowerScale(sp.tier) : 0), 0) / 6
    : 0;
  const hexagramPower = hexagramActive ? 30 * hexagramAvg * triAmp : 0;

  // 5. 八卦周天 (Outer ring 8/8 full)
  const baguaActive = outerRing.slots.every((s) => s !== null);
  const baguaHasteBonus = baguaActive ? 0.3 : 0;
  const baguaDmgBonus = baguaActive ? 0.28 : 0;

  // Elemental & Archetype Counts across all 3 rings
  let yinBest = 0;
  let yangBest = 0;
  let attackCount = 0;
  let swordCount = 0;
  let attackBest = 0;
  let frostBest = 0;
  let thunderBest = 0;
  let fireBest = 0;
  let guardBest = 0;

  for (const ring of state.rings) {
    for (const s of ring.slots) {
      if (!s) continue;
      const def = SPIRIT_MAP[s.defId];
      const scale = getTierPowerScale(s.tier);
      if (def.category === 'attack') {
        attackCount += 1;
        attackBest = Math.max(attackBest, scale);
      }
      if (s.defId === 'celadon_sword') {
        swordCount += 1;
        attackBest = Math.max(attackBest, scale);
      }
      if (s.defId === 'taiji_yin') yinBest = Math.max(yinBest, scale);
      if (s.defId === 'taiji_yang') yangBest = Math.max(yangBest, scale);
      if (s.defId === 'frost_halo') frostBest = Math.max(frostBest, scale);
      if (s.defId === 'violet_thunder') thunderBest = Math.max(thunderBest, scale);
      if (s.defId === 'flame_wheel' || s.defId === 'cinnabar_spring') {
        fireBest = Math.max(fireBest, scale);
      }
      if (s.defId === 'aegis_seal' || s.defId === 'lotus_plate') {
        guardBest = Math.max(guardBest, scale);
      }
    }
  }

  // 6. 阴阳合璧 (Taiji Harmony)
  const taijiActive = yinBest > 0 && yangBest > 0;
  const taijiPower = taijiActive ? 26 * ((yinBest + yangBest) * 0.5) * triAmp * taijiPassive : 0;

  // 7. 万剑归宗 (>=3 attack spirits OR >=2 celadon_sword)
  const swordArrayActive = attackCount >= 3 || swordCount >= 2;
  const swordArrayCount = swordArrayActive
    ? Math.min(10, 6 + Math.max(0, attackCount - 2) + (swordCount >= 3 ? 2 : 0))
    : 0;
  const swordArrayPower = swordArrayActive ? 22 * Math.max(1, attackBest) * triAmp : 0;

  // 8. 冰雷交织 (frost_halo + violet_thunder)
  const frostThunderActive = frostBest > 0 && thunderBest > 0;
  const frostThunderPower = frostThunderActive
    ? 28 * ((frostBest + thunderBest) * 0.5) * triAmp
    : 0;

  // 9. 流火护天 (fire + guard)
  const flameGuardActive = fireBest > 0 && guardBest > 0;
  const flameGuardPower = flameGuardActive ? 20 * ((fireBest + guardBest) * 0.5) * triAmp : 0;

  // 10. 三环交汇 (Radial Alignment previews & potential count)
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

  const syn = state.synergy;
  syn.oppositions = oppositions;
  syn.triads = triads;
  syn.quadrants = quadrants;
  syn.hexagramActive = hexagramActive;
  syn.hexagramPower = hexagramPower;
  syn.hexagramPoints = hexagramPoints;
  syn.baguaActive = baguaActive;
  syn.baguaHasteBonus = baguaHasteBonus;
  syn.baguaDmgBonus = baguaDmgBonus;
  syn.taijiActive = taijiActive;
  syn.taijiPower = taijiPower;
  syn.alignmentPreviews = alignmentPreviews;
  syn.alignmentCount = canAlign
    ? Math.min(innerOccupied.length, midOccupied.length, outerOccupied.length)
    : 0;
  syn.swordArrayActive = swordArrayActive;
  syn.swordArrayCount = swordArrayCount;
  syn.swordArrayPower = swordArrayPower;
  syn.frostThunderActive = frostThunderActive;
  syn.frostThunderPower = frostThunderPower;
  syn.flameGuardActive = flameGuardActive;
  syn.flameGuardPower = flameGuardPower;
  syn.triAmpMultiplier = triAmp;
  syn.attackCount = attackCount;
  syn.swordCount = swordCount;
  syn.hasFrost = frostBest > 0;
  syn.hasThunder = thunderBest > 0;
  syn.hasFire = fireBest > 0;
  syn.hasGuard = guardBest > 0;
  syn.hasYin = yinBest > 0;
  syn.hasYang = yangBest > 0;
}

/**
 * Computes live placement hints for every empty ring slot showing which geometric/elemental
 * synergy would immediately activate or upgrade if `candidate` were placed there.
 */
export function computePlacementHints(
  state: GameState,
  candidate: SpiritInstance,
  excludeFrom?: SlotRef | null
): PlacementHint[] {
  const hints: PlacementHint[] = [];
  const def = SPIRIT_MAP[candidate.defId];

  // Build occupancy snapshot excluding the dragged/selected ring slot (if moving from ring)
  const occ: [Array<SpiritInstance | null>, Array<SpiritInstance | null>, Array<SpiritInstance | null>] = [
    state.rings[0].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 0 && excludeFrom.slot === idx ? null : s
    ),
    state.rings[1].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 1 && excludeFrom.slot === idx ? null : s
    ),
    state.rings[2].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 2 && excludeFrom.slot === idx ? null : s
    ),
  ];

  // Check board-wide elemental synergy triggers if candidate is coming from bench
  const fromBench = !excludeFrom || excludeFrom.kind === 'bench';
  let globalHint: { label: string; color: string; priority: number; kind: PlacementHint['synergyKind'] } | null = null;
  if (fromBench) {
    if (
      (candidate.defId === 'taiji_yin' && state.synergy.hasYang && !state.synergy.taijiActive) ||
      (candidate.defId === 'taiji_yang' && state.synergy.hasYin && !state.synergy.taijiActive)
    ) {
      globalHint = { label: '成阴阳', color: PALETTE.violet, priority: 95, kind: 'taiji' };
    } else if (
      (candidate.defId === 'frost_halo' && state.synergy.hasThunder && !state.synergy.frostThunderActive) ||
      (candidate.defId === 'violet_thunder' && state.synergy.hasFrost && !state.synergy.frostThunderActive)
    ) {
      globalHint = { label: '成冰雷', color: PALETTE.frost, priority: 92, kind: 'frost_thunder' };
    } else if (
      ((candidate.defId === 'flame_wheel' || candidate.defId === 'cinnabar_spring') &&
        state.synergy.hasGuard &&
        !state.synergy.flameGuardActive) ||
      ((candidate.defId === 'aegis_seal' || candidate.defId === 'lotus_plate') &&
        state.synergy.hasFire &&
        !state.synergy.flameGuardActive)
    ) {
      globalHint = { label: '成流火', color: '#cf572c', priority: 88, kind: 'flame_guard' };
    } else if (
      !state.synergy.swordArrayActive &&
      ((candidate.defId === 'celadon_sword' && state.synergy.swordCount === 1) ||
        (def.category === 'attack' && state.synergy.attackCount === 2))
    ) {
      globalHint = { label: '成万剑', color: PALETTE.jade, priority: 78, kind: 'sword_array' };
    }
  }

  for (let r = 0; r < 3; r++) {
    const rIdx = r as RingIndex;
    const slots = occ[rIdx];
    const n = slots.length;
    const half = n / 2;
    const filledCount = slots.filter((x) => x !== null).length;

    for (let i = 0; i < n; i++) {
      if (slots[i] !== null) continue;
      type HintCandidate = {
        label: string;
        color: string;
        priority: number;
        kind: PlacementHint['synergyKind'];
      };
      let best: HintCandidate | null = null;
      const pick = (label: string, color: string, priority: number, kind: PlacementHint['synergyKind']) => {
        if (!best || priority > best.priority) {
          best = { label, color, priority, kind };
        }
      };

      // Ring completion synergies
      if (rIdx === 2 && filledCount === 7) {
        pick('成八卦', '#2d7a70', 100, 'bagua');
      }
      if (rIdx === 1 && filledCount === 5) {
        pick('成六合', PALETTE.gold, 98, 'hexagram');
      }
      if (rIdx === 0 && filledCount === 3) {
        pick('成四象', PALETTE.amber, 94, 'quadrant');
      }

      // Outer 90° square
      if (rIdx === 2) {
        const quadSet = i % 2 === 0 ? [0, 2, 4, 6] : [1, 3, 5, 7];
        if (quadSet.every((idx) => idx === i || slots[idx] !== null)) {
          pick('成四象', PALETTE.amber, 90, 'quadrant');
        }
      }

      // Middle 120° triad
      if (rIdx === 1) {
        const triadSet = i % 2 === 0 ? [0, 2, 4] : [1, 3, 5];
        if (triadSet.every((idx) => idx === i || slots[idx] !== null)) {
          pick('成三角', PALETTE.celadon, 86, 'triad');
        }
      }

      // 180° Opposition
      const oppIdx = (i + half) % n;
      if (slots[oppIdx] !== null) {
        pick('成对角', PALETTE.cinnabar, 82, 'opposition');
      }

      // Radial alignment preview (if placing completes a radial line with other two rings)
      const angle = getSlotAngle(state.rings[rIdx], i);
      const otherRings = ([0, 1, 2] as RingIndex[]).filter((x) => x !== rIdx);
      const alignsAll = otherRings.every((or) =>
        occ[or].some(
          (sp, sIdx) =>
            sp !== null && angleDiff(angle, getSlotAngle(state.rings[or], sIdx)) <= ALIGN_PREVIEW_TOLERANCE
        )
      );
      if (alignsAll) {
        pick('成交汇', PALETTE.gold, 80, 'alignment');
      }

      const chosen = best as HintCandidate | null;
      if (chosen) {
        hints.push({
          ring: rIdx,
          slot: i,
          label: chosen.label,
          color: chosen.color,
          priority: chosen.priority,
          synergyKind: chosen.kind,
        });
      }
    }
  }

  // If no position-specific geometric hints exist, surface the board-wide elemental synergy
  // on up to 2 best empty slots instead of cluttering every single empty slot.
  if (hints.length === 0 && globalHint) {
    outerLoop: for (let r = 0; r < 3; r++) {
      const rIdx = r as RingIndex;
      for (let i = 0; i < occ[rIdx].length; i++) {
        if (occ[rIdx][i] === null) {
          hints.push({
            ring: rIdx,
            slot: i,
            label: globalHint.label,
            color: globalHint.color,
            priority: globalHint.priority,
            synergyKind: globalHint.kind,
          });
          if (hints.length >= 2) break outerLoop;
        }
      }
    }
  }

  return hints;
}

/**
 * Computes live preview lines/polygons & clear Chinese badge when hovering a specific ring slot
 * while moving or placing `candidate`.
 */
export function computeSlotPreviewVisual(
  state: GameState,
  candidate: SpiritInstance,
  targetRing: RingIndex,
  targetSlot: number,
  excludeFrom?: SlotRef | null
): PreviewSynergyVisual | null {
  const ring = state.rings[targetRing];
  const targetPos = getSlotPosition(ring, targetSlot);
  const def = SPIRIT_MAP[candidate.defId];

  // Build board occupancy snapshot excluding source if moving from ring
  const occ: [Array<SpiritInstance | null>, Array<SpiritInstance | null>, Array<SpiritInstance | null>] = [
    state.rings[0].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 0 && excludeFrom.slot === idx ? null : s
    ),
    state.rings[1].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 1 && excludeFrom.slot === idx ? null : s
    ),
    state.rings[2].slots.map((s, idx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === 2 && excludeFrom.slot === idx ? null : s
    ),
  ];

  // If hovering an occupied slot (swap), still preview geometric lines at target position cleanly
  const slots = occ[targetRing];
  const n = slots.length;
  const half = n / 2;
  const filledWithoutTarget = slots.filter((x, i) => i !== targetSlot && x !== null).length;

  const labels: string[] = [];
  const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  let polygon: Array<{ x: number; y: number }> | undefined;
  let rayAngle: number | undefined;
  let primaryColor: string = def.visual.primary;

  // 1. Ring full synergies
  if (targetRing === 2 && filledWithoutTarget === 7) {
    labels.push('八卦周天');
    primaryColor = '#2d7a70';
  } else if (targetRing === 1 && filledWithoutTarget === 5) {
    labels.push('六合星芒');
    primaryColor = PALETTE.gold;
    polygon = Array.from({ length: 6 }, (_, i) => getSlotPosition(state.rings[1], i));
  } else if (targetRing === 0 && filledWithoutTarget === 3) {
    labels.push('四象方阵');
    primaryColor = PALETTE.amber;
    polygon = Array.from({ length: 4 }, (_, i) => getSlotPosition(state.rings[0], i));
  }

  // 2. Outer 90° square
  if (targetRing === 2 && !polygon) {
    const quadSet = targetSlot % 2 === 0 ? [0, 2, 4, 6] : [1, 3, 5, 7];
    if (quadSet.every((idx) => idx === targetSlot || slots[idx] !== null)) {
      labels.push('四象方阵');
      primaryColor = PALETTE.amber;
      polygon = quadSet.map((idx) => getSlotPosition(state.rings[2], idx));
    }
  }

  // 3. Middle 120° triad
  if (targetRing === 1 && !polygon) {
    const triadSet = targetSlot % 2 === 0 ? [0, 2, 4] : [1, 3, 5];
    if (triadSet.every((idx) => idx === targetSlot || slots[idx] !== null)) {
      labels.push('三才三角');
      primaryColor = PALETTE.celadon;
      polygon = triadSet.map((idx) => getSlotPosition(state.rings[1], idx));
    }
  }

  // 4. 180° Opposition tether
  const oppIdx = (targetSlot + half) % n;
  if (slots[oppIdx] !== null) {
    const oppPos = getSlotPosition(ring, oppIdx);
    lines.push({ x1: targetPos.x, y1: targetPos.y, x2: oppPos.x, y2: oppPos.y });
    if (!labels.includes('对角连携')) labels.push('对角连携');
    if (labels.length === 1) primaryColor = PALETTE.cinnabar;
  }

  // 5. Radial alignment preview
  const angle = getSlotAngle(ring, targetSlot);
  const otherRings = ([0, 1, 2] as RingIndex[]).filter((x) => x !== targetRing);
  const alignsAll = otherRings.every((or) =>
    occ[or].some(
      (sp, sIdx) =>
        sp !== null && angleDiff(angle, getSlotAngle(state.rings[or], sIdx)) <= ALIGN_PREVIEW_TOLERANCE
    )
  );
  if (alignsAll) {
    rayAngle = angle;
    labels.push('三环交汇');
    if (labels.length === 1) primaryColor = PALETTE.gold;
  }

  // 6. Elemental / Archetype partner lines when bringing in from bench
  const fromBench = !excludeFrom || excludeFrom.kind === 'bench';
  if (fromBench) {
    const findPartnerPos = (pred: (sp: SpiritInstance) => boolean): { x: number; y: number } | null => {
      for (let r = 0; r < 3; r++) {
        const rIdx = r as RingIndex;
        for (let i = 0; i < occ[rIdx].length; i++) {
          const sp = occ[rIdx][i];
          if (sp && pred(sp)) {
            return getSlotPosition(state.rings[rIdx], i);
          }
        }
      }
      return null;
    };

    if (
      (candidate.defId === 'frost_halo' && state.synergy.hasThunder && !state.synergy.frostThunderActive) ||
      (candidate.defId === 'violet_thunder' && state.synergy.hasFrost && !state.synergy.frostThunderActive)
    ) {
      const partner = findPartnerPos((sp) =>
        candidate.defId === 'frost_halo' ? sp.defId === 'violet_thunder' : sp.defId === 'frost_halo'
      );
      if (partner) lines.push({ x1: targetPos.x, y1: targetPos.y, x2: partner.x, y2: partner.y });
      labels.push('冰雷交织');
      primaryColor = PALETTE.frost;
    }

    if (
      (candidate.defId === 'taiji_yin' && state.synergy.hasYang && !state.synergy.taijiActive) ||
      (candidate.defId === 'taiji_yang' && state.synergy.hasYin && !state.synergy.taijiActive)
    ) {
      const partner = findPartnerPos((sp) =>
        candidate.defId === 'taiji_yin' ? sp.defId === 'taiji_yang' : sp.defId === 'taiji_yin'
      );
      if (partner) lines.push({ x1: targetPos.x, y1: targetPos.y, x2: partner.x, y2: partner.y });
      labels.push('阴阳合璧');
      primaryColor = PALETTE.violet;
    }

    if (
      ((candidate.defId === 'flame_wheel' || candidate.defId === 'cinnabar_spring') &&
        state.synergy.hasGuard &&
        !state.synergy.flameGuardActive) ||
      ((candidate.defId === 'aegis_seal' || candidate.defId === 'lotus_plate') &&
        state.synergy.hasFire &&
        !state.synergy.flameGuardActive)
    ) {
      const partner = findPartnerPos((sp) =>
        candidate.defId === 'flame_wheel' || candidate.defId === 'cinnabar_spring'
          ? sp.defId === 'aegis_seal' || sp.defId === 'lotus_plate'
          : sp.defId === 'flame_wheel' || sp.defId === 'cinnabar_spring'
      );
      if (partner) lines.push({ x1: targetPos.x, y1: targetPos.y, x2: partner.x, y2: partner.y });
      labels.push('流火护天');
      primaryColor = '#cf572c';
    }

    if (
      !state.synergy.swordArrayActive &&
      ((candidate.defId === 'celadon_sword' && state.synergy.swordCount === 1) ||
        (def.category === 'attack' && state.synergy.attackCount === 2))
    ) {
      labels.push('万剑归宗');
      if (labels.length === 1) primaryColor = PALETTE.jade;
    }
  }

  if (labels.length === 0) return null;

  return {
    label: `放此处激活：${labels.slice(0, 2).join(' + ')}`,
    color: primaryColor,
    lines,
    polygon,
    rayAngle,
  };
}
