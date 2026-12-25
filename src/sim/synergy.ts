import { resolveTwoRingReaction } from '../data/intersections.ts';
import { PALETTE, RING_CONFIGS, WORLD_RADIUS } from '../data/palette.ts';
import {
  SPIRIT_MAP,
  getSpiritSetWeight,
  getStarWingHaste,
  getTierPowerScale,
  getTriInstrumentAmp,
} from '../data/spirits.ts';
import {
  GEO_FORMATION_DEFS,
  GEO_FORMATION_ORDER,
  ROLE_ORDER,
  ROLE_SET_DEFS,
  SCHOOL_ORDER,
  SCHOOL_SET_DEFS,
} from '../data/synergies.ts';
import type {
  ActiveSynergySnapshot,
  AlignmentPreview,
  FormationTier,
  GameState,
  GeoActiveState,
  GeoFormationId,
  OppositionLink,
  PlacementHint,
  PreviewSynergyVisual,
  QuadrantFormation,
  RingIndex,
  RingState,
  RoleTrait,
  SchoolTrait,
  SlotRef,
  SpiritInstance,
  SynergyKind,
  TraitActiveState,
  TraitTier,
  TriadFormation,
  TwoRingPreview,
} from '../types/game.ts';

export const TAU = Math.PI * 2;
export const ALIGN_TRIGGER_TOLERANCE = 0.165; // ~9.5 degrees
export const ALIGN_PREVIEW_TOLERANCE = 0.24; // ~13.7 degrees
export const TWO_RING_PREVIEW_TOLERANCE = 0.24; // ~13.7 degrees

export function normalizeAngle(angle: number): number {
  let a = angle % TAU;
  if (a < 0) a += TAU;
  return a;
}

export function signedAngleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

export function angleDiff(a: number, b: number): number {
  return Math.abs(signedAngleDiff(a, b));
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

function toTraitState(count: number): TraitActiveState {
  let tier: TraitTier = 0;
  if (count >= 5) tier = 5;
  else if (count >= 4) tier = 4;
  else if (count >= 3) tier = 3;
  else if (count >= 2) tier = 2;

  const nextThreshold: TraitTier | null =
    count < 2 ? 2 : count < 3 ? 3 : count < 4 ? 4 : count < 5 ? 5 : null;

  return { count, tier, nextThreshold };
}

export interface BoardMatrixResult {
  schools: Record<SchoolTrait, TraitActiveState>;
  roles: Record<RoleTrait, TraitActiveState>;
  geo: Record<GeoFormationId, GeoActiveState>;
  adjacencyPairs: Array<{ ring: RingIndex; slotA: number; slotB: number }>;
  incompleteQuadrants: Array<{ ring: RingIndex; slots: number[]; missingSlot: number }>;
  oppositionPairs: Array<{ ring: RingIndex; slotA: number; slotB: number }>;
  completeQuadrants: Array<{ ring: RingIndex; slots: [number, number, number, number] }>;
  equilateralTriads: Array<[number, number, number]>;
  midOccupiedCount: number;
  outerOccupiedCount: number;
  innerOccupiedCount: number;
}

/**
 * Pure, side-effect-free evaluation of the entire 6-school + 4-role tiered set matrix
 * (using user-mandated weight: T1=1, T2=1, T3=2 via getSpiritSetWeight)
 * and all 6 modular 3-tier geometric formations.
 */
export function evaluateBoardMatrix(
  rings: readonly [RingState, RingState, RingState]
): BoardMatrixResult {
  const schoolCounts: Record<SchoolTrait, number> = {
    sword: 0,
    flame: 0,
    frost: 0,
    thunder: 0,
    taiji: 0,
    wood: 0,
  };
  const roleCounts: Record<RoleTrait, number> = {
    offense: 0,
    control: 0,
    guard: 0,
    pivot: 0,
  };

  for (const ring of rings) {
    for (const sp of ring.slots) {
      if (!sp) continue;
      const def = SPIRIT_MAP[sp.defId];
      const weight = getSpiritSetWeight(sp.tier);
      schoolCounts[def.school] += weight;
      roleCounts[def.role] += weight;
    }
  }

  const schools = {} as Record<SchoolTrait, TraitActiveState>;
  for (const s of SCHOOL_ORDER) {
    schools[s] = toTraitState(schoolCounts[s]);
  }
  const roles = {} as Record<RoleTrait, TraitActiveState>;
  for (const r of ROLE_ORDER) {
    roles[r] = toTraitState(roleCounts[r]);
  }

  // 1. 邻位连珠 (Adjacency)
  const adjacencyPairs: Array<{ ring: RingIndex; slotA: number; slotB: number }> = [];
  let hasThreeInARow = false;
  let hasClosedRing = false;

  for (const ring of rings) {
    const n = ring.slots.length;
    const filled = ring.slots.filter((s) => s !== null).length;
    if (filled === n) hasClosedRing = true;

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      if (ring.slots[i] && ring.slots[next]) {
        adjacencyPairs.push({ ring: ring.index, slotA: i, slotB: next });
      }
      if (ring.slots[i] && ring.slots[next] && ring.slots[(i + 2) % n]) {
        hasThreeInARow = true;
      }
    }
  }

  let adjTier: FormationTier = 0;
  if (hasClosedRing || adjacencyPairs.length >= 6) adjTier = 3;
  else if (hasThreeInARow || adjacencyPairs.length >= 3) adjTier = 2;
  else if (adjacencyPairs.length >= 1) adjTier = 1;

  // 2. 对角连携 (180° Opposition)
  const oppositionPairs: Array<{ ring: RingIndex; slotA: number; slotB: number }> = [];
  for (const ring of rings) {
    const half = ring.slots.length / 2;
    for (let i = 0; i < half; i++) {
      if (ring.slots[i] && ring.slots[i + half]) {
        oppositionPairs.push({ ring: ring.index, slotA: i, slotB: i + half });
      }
    }
  }
  const oppCount = oppositionPairs.length;
  const oppTier: FormationTier = oppCount >= 4 ? 3 : oppCount >= 2 ? 2 : oppCount >= 1 ? 1 : 0;

  // 3. 三才六合 (Middle ring 3 / 4-5 / 6)
  const midRing = rings[1];
  const midOccupiedCount = midRing.slots.filter((s) => s !== null).length;
  const equilateralTriads: Array<[number, number, number]> = [];
  const triadSets: Array<[number, number, number]> = [
    [0, 2, 4],
    [1, 3, 5],
  ];
  for (const set of triadSets) {
    if (set.every((idx) => midRing.slots[idx] !== null)) {
      equilateralTriads.push(set);
    }
  }
  const triadTier: FormationTier =
    midOccupiedCount >= 6 ? 3 : midOccupiedCount >= 4 ? 2 : midOccupiedCount >= 3 ? 1 : 0;

  // 4. 四象圣方 (Inner 4/4 & Outer 90° groups, 3/4 = 小, 1×4/4 = 大, ≥2×4/4 = 满)
  const completeQuadrants: Array<{ ring: RingIndex; slots: [number, number, number, number] }> = [];
  const incompleteQuadrants: Array<{ ring: RingIndex; slots: number[]; missingSlot: number }> = [];
  const quadGroups: Array<{ ring: RingIndex; slots: [number, number, number, number] }> = [
    { ring: 0, slots: [0, 1, 2, 3] },
    { ring: 2, slots: [0, 2, 4, 6] },
    { ring: 2, slots: [1, 3, 5, 7] },
  ];
  for (const group of quadGroups) {
    const ring = rings[group.ring];
    const present = group.slots.filter((idx) => ring.slots[idx] !== null);
    if (present.length === 4) {
      completeQuadrants.push(group);
    } else if (present.length === 3) {
      const missingSlot = group.slots.find((idx) => ring.slots[idx] === null)!;
      incompleteQuadrants.push({ ring: group.ring, slots: present, missingSlot });
    }
  }
  const quadTier: FormationTier =
    completeQuadrants.length >= 2
      ? 3
      : completeQuadrants.length >= 1
        ? 2
        : incompleteQuadrants.length >= 1
          ? 1
          : 0;

  // 5. 八卦周天 (Outer ring 4 / 6 / 8)
  const outerOccupiedCount = rings[2].slots.filter((s) => s !== null).length;
  const baguaTier: FormationTier =
    outerOccupiedCount >= 8 ? 3 : outerOccupiedCount >= 6 ? 2 : outerOccupiedCount >= 4 ? 1 : 0;

  // 6. 多环交汇 (Inner / Mid / Outer occupancy)
  const innerOccupiedCount = rings[0].slots.filter((s) => s !== null).length;
  const hasAdjacentPair =
    (innerOccupiedCount >= 1 && midOccupiedCount >= 1) ||
    (midOccupiedCount >= 1 && outerOccupiedCount >= 1);
  const hasAllThree = innerOccupiedCount >= 1 && midOccupiedCount >= 1 && outerOccupiedCount >= 1;
  const hasTwoEach = innerOccupiedCount >= 2 && midOccupiedCount >= 2 && outerOccupiedCount >= 2;
  const alignTier: FormationTier = hasTwoEach ? 3 : hasAllThree ? 2 : hasAdjacentPair ? 1 : 0;

  const geo: Record<GeoFormationId, GeoActiveState> = {
    adjacency: {
      id: 'adjacency',
      tier: adjTier,
      count: adjacencyPairs.length,
      detail:
        adjTier === 3
          ? '周环连珠：提速 +30% + 击退环波'
          : adjTier === 2
            ? '三星连珠：提速 +20% + 灼伤流光弦壁'
            : adjTier === 1
              ? '邻位双星：相邻提速 +12% + 弧光斩'
              : '同环放 2 枚相邻器灵即亮',
      nextHint:
        adjTier === 0
          ? '差 1 对同环相邻激活 [小]'
          : adjTier === 1
            ? '单环 3 连或 3 对升 [大]'
            : adjTier === 2
              ? '任一环满格或 6 对升 [满]'
              : null,
    },
    opposition: {
      id: 'opposition',
      tier: oppTier,
      count: oppCount,
      detail:
        oppTier === 3
          ? `八方天罗（${oppCount} 对）：金红天罗网 + 贯穿激光破`
          : oppTier === 2
            ? `十字交锋（${oppCount} 对）：激光伤 +35% + 减速火星`
            : oppTier === 1
              ? '一弦破墨（1 对）：1 道激光弦切割墨妖'
              : '同环 180° 相对落子激活',
      nextHint:
        oppTier === 0
          ? '同环相对放 1 对激活 [小]'
          : oppTier === 1
            ? '再凑 1 对升 [大]'
            : oppTier === 2
              ? `再凑 ${4 - oppCount} 对升 [满]`
              : null,
    },
    triad_hexagram: {
      id: 'triad_hexagram',
      tier: triadTier,
      count: midOccupiedCount,
      detail:
        triadTier === 3
          ? '六合星芒（6/6）：双三角六芒星 + 6 剑齐射'
          : triadTier === 2
            ? `五星拱中（${midOccupiedCount}/6）：加速脉冲 + 3 柄星芒剑`
            : triadTier === 1
              ? equilateralTriads.length > 0
                ? '正三才小阵（3/6）：青碧三角群伤+护盾（+25%）'
                : '三才小阵（3/6）：青碧三角群伤+护盾'
              : `中环已放 ${midOccupiedCount}/3 枚`,
      nextHint:
        triadTier === 0
          ? `中环差 ${3 - midOccupiedCount} 枚激活 [小]`
          : triadTier === 1
            ? '中环放第 4 枚升 [大]'
            : triadTier === 2
              ? `中环补满（差 ${6 - midOccupiedCount} 枚）升 [满]`
              : null,
    },
    quadrant: {
      id: 'quadrant',
      tier: quadTier,
      count: completeQuadrants.length,
      detail:
        quadTier === 3
          ? `双象镇岳（${completeQuadrants.length} 组）：震波 +50% 伤 + 易伤`
          : quadTier === 2
            ? '完整四象（1 组）：四顶点齐发鎏金震波'
            : quadTier === 1
              ? '残缺四象（3/4）：虚线补角 + 残象震波'
              : '内环或外环 90° 组 3/4 即亮',
      nextHint:
        quadTier === 0
          ? '内环或外环 90° 凑 3 枚激活 [小]'
          : quadTier === 1
            ? '补齐金色虚线第 4 角升 [大]'
            : quadTier === 2
              ? '再成 1 组完整四象升 [满]'
              : null,
    },
    bagua: {
      id: 'bagua',
      tier: baguaTier,
      count: outerOccupiedCount,
      detail:
        baguaTier === 3
          ? '八卦周天（8/8）：提速 +35% · 全伤 +32% + 金雷扫场'
          : baguaTier === 2
            ? `六爻灵轮（${outerOccupiedCount}/8）：提速 +22% · 全伤 +20% · 射程 +15%`
            : baguaTier === 1
              ? `四卦半阵（${outerOccupiedCount}/8）：提速 +12% · 全伤 +10%`
              : `外环已放 ${outerOccupiedCount}/4 枚`,
      nextHint:
        baguaTier === 0
          ? `外环差 ${4 - outerOccupiedCount} 枚激活 [小]`
          : baguaTier === 1
            ? `外环差 ${6 - outerOccupiedCount} 枚升 [大]`
            : baguaTier === 2
              ? `外环差 ${8 - outerOccupiedCount} 枚升 [满]`
              : null,
    },
    alignment: {
      id: 'alignment',
      tier: alignTier,
      count: Math.min(innerOccupiedCount, midOccupiedCount, outerOccupiedCount),
      detail:
        alignTier === 3
          ? '群星共振：三环终极交会 +40% 伤 + 全场减 CD'
          : alignTier === 2
            ? '三环贯日：三环同径触发 6 大终极法术'
            : alignTier === 1
              ? '双环交汇：逆向快交爆发 / 同向锁轨光桥'
              : '相邻两环各有器灵即亮',
      nextHint:
        alignTier === 0
          ? '在相邻两环各放 1 枚激活 [小]'
          : alignTier === 1
            ? '内·中·外三环均有器灵升 [大]'
            : alignTier === 2
              ? '三环各达 2 枚升 [满]'
              : null,
    },
  };

  return {
    schools,
    roles,
    geo,
    adjacencyPairs,
    incompleteQuadrants,
    oppositionPairs,
    completeQuadrants,
    equilateralTriads,
    midOccupiedCount,
    outerOccupiedCount,
    innerOccupiedCount,
  };
}

export function createEmptySynergySnapshot(): ActiveSynergySnapshot {
  const emptyRings: [RingState, RingState, RingState] = [
    { index: 0, angle: 0, dir: 1, slots: Array(4).fill(null) },
    { index: 1, angle: 0, dir: -1, slots: Array(6).fill(null) },
    { index: 2, angle: 0, dir: 1, slots: Array(8).fill(null) },
  ];
  const matrix = evaluateBoardMatrix(emptyRings);
  return {
    schools: matrix.schools,
    roles: matrix.roles,
    geo: matrix.geo,
    adjacencyPairs: [],
    incompleteQuadrants: [],
    twoRingPreviews: [],
    twoRingRays: [],
    orbitalLocks: [],

    oppositions: [],
    triads: [],
    quadrants: [],
    hexagramActive: false,
    hexagramPower: 0,
    hexagramPoints: [],
    baguaActive: false,
    baguaHasteBonus: 0,
    baguaDmgBonus: 0,
    taijiActive: false,
    taijiPhase: 'yin',
    taijiTimer: 2.2,
    taijiPower: 0,
    alignmentCount: 0,
    alignmentPreviews: [],
    alignmentRays: [],
    swordArrayActive: false,
    swordArrayCount: 0,
    swordArrayPower: 0,
    frostThunderActive: false,
    frostThunderPower: 0,
    flameGuardActive: false,
    flameGuardPower: 0,
    triAmpMultiplier: 1,
    attackCount: 0,
    swordCount: 0,
    hasFrost: false,
    hasThunder: false,
    hasFire: false,
    hasGuard: false,
    hasYin: false,
    hasYang: false,
  };
}

export function computeTwoRingPreviews(state: GameState): TwoRingPreview[] {
  const previews: Array<TwoRingPreview & { diff: number }> = [];
  const tol = state.phase === 'prep' ? TWO_RING_PREVIEW_TOLERANCE : ALIGN_TRIGGER_TOLERANCE * 1.25;
  const bandPairs: Array<[RingIndex, RingIndex]> = [
    [0, 1],
    [1, 2],
  ];

  for (const [rA, rB] of bandPairs) {
    const ringA = state.rings[rA];
    const ringB = state.rings[rB];
    const mode: 'fast' | 'lock' = ringA.dir === ringB.dir ? 'lock' : 'fast';

    for (let sA = 0; sA < ringA.slots.length; sA++) {
      const spA = ringA.slots[sA];
      if (!spA) continue;
      const aA = getSlotAngle(ringA, sA);

      for (let sB = 0; sB < ringB.slots.length; sB++) {
        const spB = ringB.slots[sB];
        if (!spB) continue;
        const aB = getSlotAngle(ringB, sB);
        const diff = angleDiff(aA, aB);
        if (diff > tol) continue;

        const reaction = resolveTwoRingReaction(spA.defId, spB.defId);
        previews.push({
          pairKey: `${rA}:${sA}-${rB}:${sB}`,
          ringA: rA,
          slotA: sA,
          ringB: rB,
          slotB: sB,
          angle: meanAngle([aA, aB]),
          reactionId: reaction.id,
          mode,
          color: reaction.color,
          secondaryColor: reaction.secondaryColor,
          diff,
        });
      }
    }
  }

  previews.sort((a, b) => a.diff - b.diff);
  return previews.slice(0, 6).map(({ diff: _diff, ...rest }) => rest);
}

export function computeSlotHaste(
  state: GameState,
  ringIndex: RingIndex,
  slotIndex: number
): number {
  const ring = state.rings[ringIndex];
  const n = ring.slots.length;
  const self = ring.slots[slotIndex];
  const left = ring.slots[(slotIndex - 1 + n) % n];
  const right = ring.slots[(slotIndex + 1) % n];

  let bonus = (state.passives.haste_all ?? 0) * 0.14;
  if (left && left.defId === 'star_wing') {
    bonus += getStarWingHaste(left.tier);
  }
  if (right && right.defId === 'star_wing') {
    bonus += getStarWingHaste(right.tier);
  }

  // Adjacency formation haste bonus (only for spirits participating in an adjacent pair)
  if (self && (left !== null || right !== null)) {
    const adjTier = state.synergy.geo.adjacency.tier;
    if (adjTier === 1) bonus += 0.12;
    else if (adjTier === 2) bonus += 0.2;
    else if (adjTier === 3) bonus += 0.3;
  }

  // Bagua tiered haste bonus
  bonus += state.synergy.baguaHasteBonus;

  // Pivot role tiered haste bonus
  const pivotTier = state.synergy.roles.pivot.tier;
  if (pivotTier >= 5) bonus += 0.45;
  else if (pivotTier >= 4) bonus += 0.28;
  else if (pivotTier >= 2) bonus += 0.12;

  // Sword school tier 2+ haste bonus for sword spirits
  if (self && SPIRIT_MAP[self.defId].school === 'sword' && state.synergy.schools.sword.tier >= 2) {
    bonus += 0.15;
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
  const taijiTier = state.synergy.schools.taiji.tier;
  if (taijiTier >= 5) bonus += 0.6;
  else if (taijiTier >= 2) bonus += 0.18;

  return 1 + Math.min(3.2, bonus);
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
  const matrix = evaluateBoardMatrix(state.rings);
  // Write new tiered matrices first so computeSynergyAmp sees fresh taiji tier
  const syn = state.synergy;
  syn.schools = matrix.schools;
  syn.roles = matrix.roles;
  syn.geo = matrix.geo;
  syn.adjacencyPairs = matrix.adjacencyPairs;
  syn.incompleteQuadrants = matrix.incompleteQuadrants;

  const triAmp = computeSynergyAmp(state);
  const oppPassive = 1 + (state.passives.opposition_edge ?? 0) * 0.45;
  const taijiPassive = 1 + (state.passives.taiji_flux ?? 0) * 0.4;

  // 1. 对角连携 (180° Opposition on same ring, scaled by tier)
  const oppTierBonus = matrix.geo.opposition.tier >= 3 ? 1.55 : matrix.geo.opposition.tier >= 2 ? 1.35 : 1;
  const oppositions: OppositionLink[] = [];
  for (const pair of matrix.oppositionPairs) {
    const ring = state.rings[pair.ring];
    const a = ring.slots[pair.slotA];
    const b = ring.slots[pair.slotB];
    if (!a || !b) continue;
    const posA = getSlotPosition(ring, pair.slotA);
    const posB = getSlotPosition(ring, pair.slotB);
    const tierPower = (getTierPowerScale(a.tier) + getTierPowerScale(b.tier)) * 0.5;
    const color =
      a.tier >= b.tier
        ? SPIRIT_MAP[a.defId].visual.primary
        : SPIRIT_MAP[b.defId].visual.primary;
    oppositions.push({
      ring: pair.ring,
      slotA: pair.slotA,
      slotB: pair.slotB,
      x1: posA.x,
      y1: posA.y,
      x2: posB.x,
      y2: posB.y,
      color,
      power: 14 * tierPower * triAmp * oppPassive * oppTierBonus,
    });
  }

  // 2. 三才三角 (Middle ring: equilateral 120° gets +25%; any 3+ on mid ring still forms triad!)
  const triads: TriadFormation[] = [];
  const midRing = state.rings[1];
  if (matrix.equilateralTriads.length > 0) {
    for (const set of matrix.equilateralTriads) {
      const s0 = midRing.slots[set[0]]!;
      const s1 = midRing.slots[set[1]]!;
      const s2 = midRing.slots[set[2]]!;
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
        power: 24 * 1.25 * avgTierScale * triAmp * taijiPassive,
      });
    }
  } else if (matrix.midOccupiedCount >= 3) {
    const occupiedIdx: number[] = [];
    for (let i = 0; i < midRing.slots.length; i++) {
      if (midRing.slots[i]) occupiedIdx.push(i);
    }
    const set: [number, number, number] = [occupiedIdx[0], occupiedIdx[1], occupiedIdx[2]];
    const avgTierScale =
      set.reduce((acc, idx) => acc + getTierPowerScale(midRing.slots[idx]!.tier), 0) / 3;
    triads.push({
      ring: 1,
      slots: set,
      points: set.map((idx) => {
        const p = getSlotPosition(midRing, idx);
        return { x: p.x, y: p.y };
      }),
      color: PALETTE.celadon,
      power: 22 * avgTierScale * triAmp * taijiPassive,
    });
  }

  // 3. 四象方阵 (Complete 4/4 quadrants; tier 3 双象镇岳 grants +50% power)
  const quadTierBonus = matrix.geo.quadrant.tier >= 3 ? 1.5 : 1;
  const quadrants: QuadrantFormation[] = [];
  for (const group of matrix.completeQuadrants) {
    const ring = state.rings[group.ring];
    const pts = group.slots.map((idx) => {
      const p = getSlotPosition(ring, idx);
      return { x: p.x, y: p.y };
    });
    const avg =
      group.slots.reduce((acc, idx) => {
        const sp = ring.slots[idx];
        return acc + (sp ? getTierPowerScale(sp.tier) : 0);
      }, 0) / 4;
    quadrants.push({
      ring: group.ring,
      slots: group.slots,
      points: pts,
      color: group.ring === 0 ? PALETTE.amber : group.slots[0] === 0 ? PALETTE.gold : PALETTE.amber,
      power: (group.ring === 0 ? 28 : 32) * avg * triAmp * quadTierBonus,
    });
  }

  // 4. 六合星芒 (Middle ring 6/6 full)
  const hexagramActive = matrix.geo.triad_hexagram.tier >= 3;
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

  // 5. 八卦周天 (Outer ring 4 / 6 / 8 tiered bonus)
  const baguaTier = matrix.geo.bagua.tier;
  const baguaActive = baguaTier >= 3;
  const baguaHasteBonus = baguaTier === 3 ? 0.35 : baguaTier === 2 ? 0.22 : baguaTier === 1 ? 0.12 : 0;
  const baguaDmgBonus = baguaTier === 3 ? 0.32 : baguaTier === 2 ? 0.2 : baguaTier === 1 ? 0.1 : 0;

  // Legacy elemental & archetype metrics (extended to cover all 20 spirits seamlessly)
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
      if (def.role === 'offense') {
        attackCount += 1;
        attackBest = Math.max(attackBest, scale);
      }
      if (def.school === 'sword') {
        swordCount += 1;
        attackBest = Math.max(attackBest, scale);
      }
      if (s.defId === 'taiji_yin') yinBest = Math.max(yinBest, scale);
      if (s.defId === 'taiji_yang') yangBest = Math.max(yangBest, scale);
      if (def.school === 'frost') frostBest = Math.max(frostBest, scale);
      if (def.school === 'thunder') thunderBest = Math.max(thunderBest, scale);
      if (def.school === 'flame') fireBest = Math.max(fireBest, scale);
      if (def.role === 'guard') guardBest = Math.max(guardBest, scale);
    }
  }

  // 6. 阴阳合璧
  const taijiActive = (yinBest > 0 && yangBest > 0) || matrix.schools.taiji.tier >= 3;
  const taijiBaseScale =
    yinBest > 0 && yangBest > 0 ? (yinBest + yangBest) * 0.5 : Math.max(1, yinBest, yangBest);
  const taijiPower = taijiActive ? 26 * taijiBaseScale * triAmp * taijiPassive : 0;

  // 7. 万剑归宗
  const swordTier = matrix.schools.sword.tier;
  const swordArrayActive = swordTier >= 4 || attackCount >= 3 || swordCount >= 2;
  const swordArrayCount = swordArrayActive
    ? swordTier >= 5
      ? 10
      : Math.min(10, 6 + Math.max(0, attackCount - 2) + (swordCount >= 3 ? 2 : 0))
    : 0;
  const swordArrayPower = swordArrayActive ? 22 * Math.max(1, attackBest) * triAmp : 0;

  // 8. 冰雷交织
  const frostThunderActive = frostBest > 0 && thunderBest > 0;
  const frostThunderPower = frostThunderActive
    ? 28 * ((frostBest + thunderBest) * 0.5) * triAmp
    : 0;

  // 9. 流火护天
  const flameGuardActive = (fireBest > 0 && guardBest > 0) || matrix.schools.flame.tier >= 2;
  const flameGuardPower = flameGuardActive
    ? 20 * ((Math.max(1, fireBest) + Math.max(1, guardBest)) * 0.5) * triAmp
    : 0;

  // 10. 多环交汇 (3-ring previews + 2-ring previews)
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

  syn.twoRingPreviews = computeTwoRingPreviews(state);
  syn.orbitalLocks = state.orbitalLocks;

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

// ==================== Delta Diff Placement & Hover Preview ====================

interface MatrixDeltaItem {
  kind: 'geo' | 'school' | 'role';
  upgraded: boolean;
  shortTag: string;
  fullBadge: string;
  color: string;
  priority: number;
  legacySynergyKind: SynergyKind;
}

const TIER_NUM_CIRCLE: Record<2 | 3 | 4 | 5, string> = {
  2: '②',
  3: '③',
  4: '④',
  5: '⑤',
};

const GEO_BADGE: Record<1 | 2 | 3, string> = {
  1: '小',
  2: '大',
  3: '满',
};

function geoToLegacyKind(id: GeoFormationId, tier: FormationTier): SynergyKind {
  switch (id) {
    case 'opposition':
      return 'opposition';
    case 'triad_hexagram':
      return tier >= 3 ? 'hexagram' : 'triad';
    case 'quadrant':
      return 'quadrant';
    case 'bagua':
      return 'bagua';
    case 'alignment':
      return 'alignment';
    case 'adjacency':
      return 'opposition';
  }
}

function schoolToLegacyKind(s: SchoolTrait): SynergyKind {
  switch (s) {
    case 'sword':
      return 'sword_array';
    case 'flame':
      return 'flame_guard';
    case 'frost':
    case 'thunder':
      return 'frost_thunder';
    case 'taiji':
      return 'taiji';
    case 'wood':
      return 'flame_guard';
  }
}

function cloneRingsWithout(
  rings: readonly [RingState, RingState, RingState],
  excludeFrom?: SlotRef | null
): [RingState, RingState, RingState] {
  return [0, 1, 2].map((rIdx) => {
    const ring = rings[rIdx];
    const slots = ring.slots.map((sp, sIdx) =>
      excludeFrom?.kind === 'ring' && excludeFrom.ring === rIdx && excludeFrom.slot === sIdx
        ? null
        : sp
    );
    return { ...ring, slots };
  }) as [RingState, RingState, RingState];
}

function diffBoardMatrices(before: BoardMatrixResult, after: BoardMatrixResult): MatrixDeltaItem[] {
  const items: MatrixDeltaItem[] = [];

  for (const geoId of GEO_FORMATION_ORDER) {
    const b = before.geo[geoId];
    const a = after.geo[geoId];
    const def = GEO_FORMATION_DEFS[geoId];
    if (a.tier > b.tier) {
      const targetTierDef = def.tiers[a.tier - 1];
      const upgraded = b.tier > 0;
      const badge = upgraded
        ? `${def.name} [${GEO_BADGE[b.tier as 1 | 2 | 3]}→${GEO_BADGE[a.tier as 1 | 2 | 3]}]`
        : targetTierDef.name;
      const shortTag = upgraded
        ? `升${def.name.slice(0, 2)}`
        : `成${targetTierDef.name.slice(0, 2)}`;
      const basePrio =
        geoId === 'bagua' && a.tier === 3
          ? 100
          : geoId === 'triad_hexagram' && a.tier === 3
            ? 98
            : geoId === 'quadrant'
              ? 90 + a.tier * 2
              : geoId === 'opposition'
                ? 84 + a.tier * 2
                : geoId === 'triad_hexagram'
                  ? 82 + a.tier * 2
                  : geoId === 'alignment'
                    ? 80 + a.tier * 2
                    : 74 + a.tier * 2;
      items.push({
        kind: 'geo',
        upgraded,
        shortTag,
        fullBadge: badge,
        color: def.color,
        priority: basePrio,
        legacySynergyKind: geoToLegacyKind(geoId, a.tier),
      });
    } else if (geoId === 'opposition' && a.count > b.count) {
      items.push({
        kind: 'geo',
        upgraded: false,
        shortTag: '成对角',
        fullBadge: '对角连携 +1 弦',
        color: def.color,
        priority: 81,
        legacySynergyKind: 'opposition',
      });
    } else if (geoId === 'adjacency' && a.count > b.count && a.tier >= 1) {
      items.push({
        kind: 'geo',
        upgraded: false,
        shortTag: '邻位',
        fullBadge: '邻位连珠',
        color: def.color,
        priority: 64,
        legacySynergyKind: 'opposition',
      });
    }
  }

  for (const sId of SCHOOL_ORDER) {
    const b = before.schools[sId];
    const a = after.schools[sId];
    if (a.tier > b.tier && a.tier >= 2) {
      const def = SCHOOL_SET_DEFS[sId];
      const circle = TIER_NUM_CIRCLE[a.tier as 2 | 3 | 4 | 5];
      items.push({
        kind: 'school',
        upgraded: b.tier > 0,
        shortTag: `${def.name}${circle}`,
        fullBadge: `${def.name} ${circle}`,
        color: def.color,
        priority: 76 + a.tier * 3,
        legacySynergyKind: schoolToLegacyKind(sId),
      });
    }
  }

  for (const rId of ROLE_ORDER) {
    const b = before.roles[rId];
    const a = after.roles[rId];
    if (a.tier > b.tier && a.tier >= 2) {
      const def = ROLE_SET_DEFS[rId];
      const circle = TIER_NUM_CIRCLE[a.tier as 2 | 3 | 4 | 5];
      items.push({
        kind: 'role',
        upgraded: b.tier > 0,
        shortTag: `${def.name}${circle}`,
        fullBadge: `${def.name} ${circle}`,
        color: def.color,
        priority: 70 + a.tier * 2,
        legacySynergyKind: 'sword_array',
      });
    }
  }

  items.sort((x, y) => y.priority - x.priority);
  return items;
}

/**
 * Computes live placement hints for every empty ring slot using unified Before/After
 * evaluateBoardMatrix() Delta Diff.
 */
export function computePlacementHints(
  state: GameState,
  candidate: SpiritInstance,
  excludeFrom?: SlotRef | null
): PlacementHint[] {
  const hints: PlacementHint[] = [];
  const baseRings = cloneRingsWithout(state.rings, excludeFrom);
  const beforeMatrix = evaluateBoardMatrix(baseRings);
  const fromBench = !excludeFrom || excludeFrom.kind === 'bench';

  let bestGlobalTrait: MatrixDeltaItem | null = null;

  for (let r = 0; r < 3; r++) {
    const rIdx = r as RingIndex;
    const slots = baseRings[rIdx].slots;

    for (let i = 0; i < slots.length; i++) {
      if (slots[i] !== null) continue;

      const testRings: [RingState, RingState, RingState] = [
        baseRings[0],
        baseRings[1],
        baseRings[2],
      ];
      const nextSlots = slots.slice();
      nextSlots[i] = candidate;
      testRings[rIdx] = { ...baseRings[rIdx], slots: nextSlots };

      const afterMatrix = evaluateBoardMatrix(testRings);
      const deltas = diffBoardMatrices(beforeMatrix, afterMatrix);

      // Prefer position-specific geometric deltas per slot so we don't spam every empty slot
      const geoDelta = deltas.find((d) => d.kind === 'geo');
      if (!bestGlobalTrait && fromBench) {
        bestGlobalTrait = deltas.find((d) => d.kind !== 'geo') ?? null;
      }

      if (geoDelta) {
        hints.push({
          ring: rIdx,
          slot: i,
          label: geoDelta.shortTag,
          color: geoDelta.color,
          priority: geoDelta.priority,
          synergyKind: geoDelta.legacySynergyKind,
          deltaDetail: geoDelta.fullBadge,
        });
      }
    }
  }

  // If no geometric delta exists yet (e.g. empty board), highlight up to 2 slots for a trait set unlock
  if (hints.length === 0 && bestGlobalTrait) {
    outerLoop: for (let r = 0; r < 3; r++) {
      const rIdx = r as RingIndex;
      for (let i = 0; i < baseRings[rIdx].slots.length; i++) {
        if (baseRings[rIdx].slots[i] === null) {
          hints.push({
            ring: rIdx,
            slot: i,
            label: bestGlobalTrait.shortTag,
            color: bestGlobalTrait.color,
            priority: bestGlobalTrait.priority,
            synergyKind: bestGlobalTrait.legacySynergyKind,
            deltaDetail: bestGlobalTrait.fullBadge,
          });
          if (hints.length >= 2) break outerLoop;
        }
      }
    }
  }

  return hints;
}

/**
 * Computes live hover preview lines/polygons & crisp Delta Diff Chinese badge when hovering
 * a specific ring slot while moving or placing `candidate`.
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

  const baseRings = cloneRingsWithout(state.rings, excludeFrom);
  const beforeMatrix = evaluateBoardMatrix(baseRings);

  // Build "after" rings (supporting empty placement OR swap with existing occupant)
  const afterRings: [RingState, RingState, RingState] = [
    { ...baseRings[0], slots: baseRings[0].slots.slice() },
    { ...baseRings[1], slots: baseRings[1].slots.slice() },
    { ...baseRings[2], slots: baseRings[2].slots.slice() },
  ];
  const displaced = afterRings[targetRing].slots[targetSlot];
  afterRings[targetRing].slots[targetSlot] = candidate;
  if (displaced && excludeFrom?.kind === 'ring') {
    afterRings[excludeFrom.ring].slots[excludeFrom.slot] = displaced;
  }

  const afterMatrix = evaluateBoardMatrix(afterRings);
  const deltas = diffBoardMatrices(beforeMatrix, afterMatrix);

  const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  let polygon: Array<{ x: number; y: number }> | undefined;
  let rayAngle: number | undefined;
  let missingPoint: { x: number; y: number } | undefined;

  const slots = afterRings[targetRing].slots;
  const n = slots.length;
  const half = n / 2;

  // Visual geometry: 180° opposition line
  const oppIdx = (targetSlot + half) % n;
  if (slots[oppIdx] !== null) {
    const oppPos = getSlotPosition(ring, oppIdx);
    lines.push({ x1: targetPos.x, y1: targetPos.y, x2: oppPos.x, y2: oppPos.y });
  }

  // Visual geometry: adjacent tether lines
  for (const adjIdx of [(targetSlot - 1 + n) % n, (targetSlot + 1) % n]) {
    if (slots[adjIdx] !== null) {
      const adjPos = getSlotPosition(ring, adjIdx);
      lines.push({ x1: targetPos.x, y1: targetPos.y, x2: adjPos.x, y2: adjPos.y });
    }
  }

  // Visual geometry: polygon for hexagram / complete quadrant / incomplete quadrant / triad
  if (targetRing === 1 && afterMatrix.midOccupiedCount === 6) {
    polygon = Array.from({ length: 6 }, (_, i) => getSlotPosition(state.rings[1], i));
  } else {
    const completedHere = afterMatrix.completeQuadrants.find(
      (q) => q.ring === targetRing && q.slots.includes(targetSlot)
    );
    if (completedHere) {
      polygon = completedHere.slots.map((idx) => getSlotPosition(ring, idx));
    } else {
      const incompleteHere = afterMatrix.incompleteQuadrants.find(
        (q) => q.ring === targetRing && q.slots.includes(targetSlot)
      );
      if (incompleteHere) {
        const quadGroup =
          targetRing === 0
            ? [0, 1, 2, 3]
            : targetSlot % 2 === 0
              ? [0, 2, 4, 6]
              : [1, 3, 5, 7];
        polygon = quadGroup.map((idx) => getSlotPosition(ring, idx));
        missingPoint = getSlotPosition(ring, incompleteHere.missingSlot);
      } else if (targetRing === 1 && afterMatrix.midOccupiedCount >= 3) {
        const eq = afterMatrix.equilateralTriads.find((set) => set.includes(targetSlot));
        if (eq) {
          polygon = eq.map((idx) => getSlotPosition(state.rings[1], idx));
        } else {
          const occupied = afterRings[1].slots
            .map((sp, idx) => (sp ? idx : -1))
            .filter((idx) => idx >= 0)
            .slice(0, 3);
          if (occupied.length === 3) {
            polygon = occupied.map((idx) => getSlotPosition(state.rings[1], idx));
          }
        }
      }
    }
  }

  // Visual geometry: radial alignment ray preview
  const angle = getSlotAngle(ring, targetSlot);
  const otherRings = ([0, 1, 2] as RingIndex[]).filter((x) => x !== targetRing);
  const alignsAll = otherRings.every((or) =>
    afterRings[or].slots.some(
      (sp, sIdx) =>
        sp !== null &&
        angleDiff(angle, getSlotAngle(state.rings[or], sIdx)) <= ALIGN_PREVIEW_TOLERANCE
    )
  );
  if (alignsAll) {
    rayAngle = angle;
  }

  if (deltas.length === 0) return null;

  const topTwo = deltas.slice(0, 2);
  const anyUpgraded = topTwo[0].upgraded;
  const verb = anyUpgraded ? '放此处升阶' : '放此处激活';
  const deltaBadges = topTwo.map((d) => d.fullBadge);

  return {
    label: `${verb}：${deltaBadges.join(' + ')}`,
    color: topTwo[0].color || def.visual.primary,
    lines,
    polygon,
    rayAngle,
    missingPoint,
    deltaBadges,
  };
}
