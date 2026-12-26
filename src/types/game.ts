import type { LeaderboardRunEntry } from '../storage/leaderboard.ts';

export type SpiritCategory = 'attack' | 'control' | 'support';

export type SpiritTier = 1 | 2 | 3;

export type SpiritId =
  | 'celadon_sword'
  | 'cinnabar_spring'
  | 'meteor_pivot'
  | 'flame_wheel'
  | 'frost_halo'
  | 'taiji_yin'
  | 'taiji_yang'
  | 'violet_thunder'
  | 'star_wing'
  | 'aegis_seal'
  | 'lotus_plate'
  | 'tri_instrument'
  // 8 new expansion spirits (12 -> 20)
  | 'return_talisman'
  | 'ink_lotus'
  | 'bamboo_ward'
  | 'thunder_pillar'
  | 'frost_prism'
  | 'spirit_bell'
  | 'flame_phoenix'
  | 'mirror_phantom';

export type SchoolTrait = 'sword' | 'flame' | 'frost' | 'thunder' | 'taiji' | 'wood';
export type RoleTrait = 'offense' | 'control' | 'guard' | 'pivot';
export type TraitTier = 0 | 2 | 3 | 4 | 5;

export type GeoFormationId =
  | 'adjacency'
  | 'opposition'
  | 'triad_hexagram'
  | 'quadrant'
  | 'bagua'
  | 'alignment';

export type FormationTier = 0 | 1 | 2 | 3;

export interface TraitActiveState {
  count: number;
  tier: TraitTier;
  nextThreshold: TraitTier | null;
}

export interface GeoActiveState {
  id: GeoFormationId;
  tier: FormationTier;
  count: number;
  detail: string;
  nextHint: string | null;
}

export type TwoRingReactionId =
  | 'twin_echo'
  | 'frost_thunder_arc'
  | 'flame_sword_wave'
  | 'taiji_shockwave'
  | 'frost_flame_steam'
  | 'thunder_sword_arc'
  | 'blade_aegis_pulse'
  | 'pivot_amp_surge'
  | 'swift_shadow_flash'
  | 'starfire_barrage';

export type GrandConjunctionKind =
  | 'taiji_annihilation'
  | 'frost_thunder_tribulation'
  | 'myriad_swords_pierce'
  | 'crimson_meteor_fall'
  | 'golden_bell_bastion'
  | 'triad_celestial_beam';

export interface TwoRingPreview {
  pairKey: string;
  ringA: RingIndex;
  slotA: number;
  ringB: RingIndex;
  slotB: number;
  angle: number;
  reactionId: TwoRingReactionId;
  mode: 'fast' | 'lock';
  color: string;
  secondaryColor: string;
}

export interface TwoRingRay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  reactionId: TwoRingReactionId;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  power: number;
}

export interface OrbitalLock {
  pairKey: string;
  ringA: RingIndex;
  slotA: number;
  ringB: RingIndex;
  slotB: number;
  spiritAUid: string;
  spiritBUid: string;
  reactionId: TwoRingReactionId;
  color: string;
  secondaryColor: string;
  angle: number;
  elapsed: number;
  duration: number;
  tickTimer: number;
}

export interface PhoenixOrbiter {
  ownerUid: string;
  ring: RingIndex;
  angle: number;
  radius: number;
  tier: SpiritTier;
  trail: Array<{ x: number; y: number }>;
  nirvanaCooldown: number;
  hasteTickMap: Record<string, number>;
}

export interface PrismArc {
  ownerUid: string;
  ring: RingIndex;
  slot: number;
  angle: number;
  radius: number;
  arcSpan: number;
  tier: SpiritTier;
  flash: number;
}

export interface BambooArc {
  ownerUid: string;
  ring: RingIndex;
  slot: number;
  angle: number;
  radius: number;
  arcSpan: number;
  tier: SpiritTier;
  hp: number;
  maxHp: number;
  thornsDamage: number;
  pulse: number;
}

export interface DelayedEchoEvent {
  id: string;
  delay: number;
  kind:
    | 'taiji_burst'
    | 'bell_toll'
    | 'lotus_bloom'
    | 'sword_volley'
    | 'grand_conjunction'
    | 'flame_wave';
  x: number;
  y: number;
  radius: number;
  power: number;
  color: string;
  secondaryColor?: string;
  sourceUid?: string;
  angle?: number;
  stacks?: number;
  tier?: SpiritTier;
}

export type RingIndex = 0 | 1 | 2;
export type RingDirection = 1 | -1;

export type GameMode = 'title' | 'play' | 'gallery';
export type GamePhase = 'prep' | 'combat' | 'draft' | 'victory' | 'defeat';

export type EnemyKind =
  | 'wisp'
  | 'spear'
  | 'ward'
  | 'splitter'
  | 'healer'
  | 'shielder'
  | 'blinker'
  | 'bomber'
  | 'treasure'
  | 'boss';

export type BossArchetype = 'seal_warden' | 'crimson_tyrant' | 'abyssal_sovereign';

export type SynergyKind =
  | 'opposition'
  | 'triad'
  | 'quadrant'
  | 'hexagram'
  | 'bagua'
  | 'alignment'
  | 'taiji'
  | 'sword_array'
  | 'frost_thunder'
  | 'flame_guard';

export type TutorialStep = 0 | 1 | 2 | 3 | 4;

export type PassiveId =
  | 'haste_all'
  | 'opposition_edge'
  | 'core_fortify'
  | 'alignment_echo'
  | 'essence_flow'
  | 'taiji_flux'
  | 'frost_bite'
  | 'crit_resonance'
  | 'sword_split'
  | 'triple_echo'
  | 'bounty_kill'
  | 'thunder_chain'
  | 'shield_thorns'
  | 'shop_expand'
  // 5 infinite endless array seals (maxStacks: 999)
  | 'endless_power'
  | 'endless_haste'
  | 'endless_synergy'
  | 'endless_core'
  | 'endless_fortune';

export interface SpiritVisualSpec {
  primary: string;
  secondary: string;
  petals: number;
  motif: SpiritId;
}

export interface SpiritDef {
  id: SpiritId;
  name: string;
  title: string;
  shortRole: string;
  category: SpiritCategory;
  school: SchoolTrait;
  role: RoleTrait;
  cost: number;
  cooldown: number;
  basePower: number;
  range: number;
  description: string;
  tierNote: string;
  visual: SpiritVisualSpec;
}

export interface SpiritInstance {
  uid: string;
  defId: SpiritId;
  tier: SpiritTier;
  cooldown: number;
  maxCooldown: number;
  castFlash: number;
  phaseOffset: number;
  totalDamage: number;
}

export interface RingConfig {
  index: RingIndex;
  name: string;
  slotCount: number;
  radiusRatio: number;
  baseSpeed: number;
  defaultDir: RingDirection;
}

export interface RingState {
  index: RingIndex;
  angle: number;
  dir: RingDirection;
  slots: Array<SpiritInstance | null>;
}

export type SlotRef =
  | { kind: 'ring'; ring: RingIndex; slot: number }
  | { kind: 'bench'; index: number }
  | { kind: 'overflow'; index: number };

export interface SynergyDef {
  kind: SynergyKind;
  name: string;
  shortRule: string;
  description: string;
  color: string;
}

export interface OppositionLink {
  ring: RingIndex;
  slotA: number;
  slotB: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  power: number;
}

export interface TriadFormation {
  ring: RingIndex;
  slots: [number, number, number];
  points: Array<{ x: number; y: number }>;
  color: string;
  power: number;
}

export interface QuadrantFormation {
  ring: RingIndex;
  slots: [number, number, number, number];
  points: Array<{ x: number; y: number }>;
  color: string;
  power: number;
}

export interface AlignmentPreview {
  angle: number;
  innerSlot: number;
  midSlot: number;
  outerSlot: number;
}

export interface AlignmentRay {
  angle: number;
  life: number;
  maxLife: number;
  power: number;
  conjunctionKind?: GrandConjunctionKind;
  color?: string;
}

export interface PlacementHint {
  ring: RingIndex;
  slot: number;
  label: string;
  color: string;
  priority: number;
  synergyKind: SynergyKind;
  deltaDetail?: string;
}

export interface PreviewSynergyVisual {
  label: string;
  color: string;
  lines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  polygon?: Array<{ x: number; y: number }>;
  rayAngle?: number;
  missingPoint?: { x: number; y: number };
  deltaBadges?: string[];
}

export type FormationGrade = 'ren' | 'di' | 'tian' | 'xian';

export interface ActiveImmortalFormation {
  presetId: string;
  grade: FormationGrade;
  name: string;
  shortName: string;
  effectTitle: string;
  effectSummary: string;
  accentColor: string;
  requiredCount: number;
  polarityLabel?: string;
}

export interface ActiveSynergySnapshot {
  // New tiered school/role sets + modular geometric formations + dual-ring intersections
  schools: Record<SchoolTrait, TraitActiveState>;
  roles: Record<RoleTrait, TraitActiveState>;
  geo: Record<GeoFormationId, GeoActiveState>;
  immortalFormations?: ActiveImmortalFormation[];
  adjacencyPairs: Array<{ ring: RingIndex; slotA: number; slotB: number }>;
  incompleteQuadrants: Array<{ ring: RingIndex; slots: number[]; missingSlot: number }>;
  twoRingPreviews: TwoRingPreview[];
  twoRingRays: TwoRingRay[];
  orbitalLocks: OrbitalLock[];

  // Legacy fields preserved for full backward compatibility
  oppositions: OppositionLink[];
  triads: TriadFormation[];
  quadrants: QuadrantFormation[];
  hexagramActive: boolean;
  hexagramPower: number;
  hexagramPoints: Array<{ x: number; y: number }>;
  baguaActive: boolean;
  baguaHasteBonus: number;
  baguaDmgBonus: number;
  taijiActive: boolean;
  taijiPhase: 'yin' | 'yang';
  taijiTimer: number;
  taijiPower: number;
  alignmentCount: number;
  alignmentPreviews: AlignmentPreview[];
  alignmentRays: AlignmentRay[];
  swordArrayActive: boolean;
  swordArrayCount: number;
  swordArrayPower: number;
  frostThunderActive: boolean;
  frostThunderPower: number;
  flameGuardActive: boolean;
  flameGuardPower: number;
  triAmpMultiplier: number;
  // Counts for UI progress badges
  attackCount: number;
  swordCount: number;
  hasFrost: boolean;
  hasThunder: boolean;
  hasFire: boolean;
  hasGuard: boolean;
  hasYin: boolean;
  hasYang: boolean;
}

export type SynergySummary = ActiveSynergySnapshot & {
  immortalFormations: ActiveImmortalFormation[];
};

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  tag: string;
  accentColor: string;
  summary: string;
  counterTip: string;
  baseHp: number;
  baseShield?: number;
  speed: number;
  radius: number;
  damage: number;
  reward: number;
  armor: number;
  knockbackResist: number;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  radius: number;
  speed: number;
  damage: number;
  reward: number;
  armor: number;
  knockbackResist: number;
  angle: number;
  slowTimer: number;
  slowFactor: number;
  vulnTimer: number;
  vulnAmp: number;
  dashTimer: number;
  dashActive: number;
  chargeTimer: number;
  abilityTimer: number;
  hitFlash: number;
  hitSquash: number;
  hitDirX: number;
  hitDirY: number;
  bossSummonTimer: number;
  bossArchetype?: BossArchetype;
  bossPhaseTriggered?: number;
  isSplitChild?: boolean;
  orbitAngle?: number;
  orbitDir?: 1 | -1;
  escapeTimer?: number;
  age: number;
  // Expanded elemental & debuff states
  poisonStacks: number;
  poisonTimer: number;
  poisonDps: number;
  armorShred: number;
  stunTimer: number;
  burnTimer: number;
  burnDps: number;
  freezeTimer: number;
  shockTimer: number;
}

export interface WaveSpawnGroup {
  kind: EnemyKind;
  count: number;
  interval: number;
  delay: number;
  hpScale: number;
  speedScale: number;
  bossArchetype?: BossArchetype;
}

export interface WaveDef {
  wave: number;
  title: string;
  subtitle: string;
  isBossWave: boolean;
  bossName?: string;
  bossArchetype?: BossArchetype;
  clearBonus: number;
  groups: WaveSpawnGroup[];
}

export type ProjectileKind =
  | 'sword'
  | 'spark'
  | 'meteor'
  | 'crescent'
  | 'feather'
  | 'orb'
  | 'alignment_meteor'
  | 'star_sword'
  | 'talisman'
  | 'lotus_petal'
  | 'prism_beam'
  | 'phoenix_feather';

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
  sourceSpiritId: SpiritId | 'synergy';
  sourceSpiritUid?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  damage: number;
  radius: number;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<string>;
  targetId: string | null;
  turnRate: number;
  aoeRadius: number;
  angle: number;
  spin: number;
  trail: Array<{ x: number; y: number }>;
  refracted?: boolean;
  boomerang?: {
    ownerUid: string;
    splitCount: number;
    returning: boolean;
    originX: number;
    originY: number;
    maxDist: number;
    traveled: number;
  };
}

export interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface RippleEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  style:
    | 'frost'
    | 'yin'
    | 'yang'
    | 'lotus'
    | 'triad'
    | 'quadrant'
    | 'merge'
    | 'boss'
    | 'shatter'
    | 'thunder'
    | 'poison'
    | 'bell'
    | 'flame'
    | 'bamboo'
    | 'prism'
    | 'freeze'
    | 'echo'
    | 'heal'
    | 'shield_break'
    | 'bomber'
    | 'treasure'
    | 'blink';
  sides?: number;
}

export interface ShieldArc {
  ring: RingIndex;
  slot: number;
  angle: number;
  radius: number;
  arcSpan: number;
  damage: number;
  color: string;
  tier: SpiritTier;
  pulse: number;
  flaming?: boolean;
}

export interface InkSplatter {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  lobes: Array<{ angle: number; dist: number; r: number }>;
}

export interface PhantomSword {
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  power: number;
  launched: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'dot' | 'diamond' | 'stroke';
  angle: number;
  spin: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
  kind?: 'seal' | 'damage';
  isCrit?: boolean;
  scale?: number;
}

export interface EssenceOrb {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  value: number;
  age: number;
  bounceDuration: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

export interface WaveHighlights {
  maxStreak: number;
  treasuresSlain: number;
  shieldsBroken: number;
  bombersDetonated: number;
  bossesSlain: number;
}

export interface ShopOffer {
  id: string;
  defId: SpiritId;
  tier: SpiritTier;
  cost: number;
  purchased: boolean;
}

export interface RunSummary {
  victory: boolean;
  waveReached: number;
  wavesCleared: number;
  totalKills: number;
  elitesSlain: number;
  peakSynergies: number;
  daoEarned: number;
  isNewRecord: boolean;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  accent: string;
  maxStacks: number;
  infinite?: boolean;
}

export type DraftOption =
  | {
      id: string;
      kind: 'spirit';
      spiritId: SpiritId;
      tier: SpiritTier;
      title: string;
      subtitle: string;
      description: string;
      accent: string;
    }
  | {
      id: string;
      kind: 'passive';
      passiveId: PassiveId;
      title: string;
      subtitle: string;
      description: string;
      accent: string;
    }
  | {
      id: string;
      kind: 'essence';
      amount: number;
      healAmount: number;
      title: string;
      subtitle: string;
      description: string;
      accent: string;
    };

export interface GalleryPlacement {
  ring: RingIndex;
  slot: number;
  defId: SpiritId;
  tier: SpiritTier;
}

export interface GalleryPreset {
  id: string;
  grade: FormationGrade;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  effectTitle: string;
  effectSummary: string;
  accentColor: string;
  ringDirs: [RingDirection, RingDirection, RingDirection];
  /** Optional required rotation direction per ring (1 = 顺时针, -1 = 逆时针). Omitted rings accept either direction. */
  requiredRingDirs?: Partial<Record<0 | 1 | 2, 1 | -1>>;
  /** Optional concise polarity badge, e.g. '☀ 阳阵 · 内顺↻' or '☽ 阴阵 · 内逆↺' */
  polarityLabel?: string;
  placements: GalleryPlacement[];
}

export interface MergeCandidate {
  defId: SpiritId;
  tier: SpiritTier;
  locations: SlotRef[];
}

export interface GameState {
  mode: GameMode;
  phase: GamePhase;
  wave: number;
  endless: boolean;
  speedMultiplier: 1 | 2;
  paused: boolean;
  autoMerge: boolean;
  galleryTargets: boolean;
  activeGalleryId: string;
  tutorialStep: TutorialStep;

  coreHp: number;
  coreMaxHp: number;
  coreShield: number;
  coreHitFlash: number;
  coreHealFlash: number;

  essence: number;
  rerollCost: number;
  totalKills: number;
  elitesSlain: number;
  peakSynergies: number;
  totalAlignments: number;
  totalMerges: number;
  time: number;
  waveElapsed: number;
  runElapsedSec: number;

  // Active combat ability: 阵眼天雷 & impact feel
  thunderCooldown: number;
  thunderMaxCooldown: number;
  thunderFlash: number;
  screenShake: number;
  hitstopTimer: number;
  essenceOrbs: EssenceOrb[];
  essenceGainFlash: number;
  killStreak: number;
  killStreakTimer: number;
  waveHighlights: WaveHighlights;
  bossDaoBonus: number;

  // End-of-run settlement
  runSettled: boolean;
  lastRunSummary: RunSummary | null;
  lastLeaderboardEntry: LeaderboardRunEntry | null;

  rings: [RingState, RingState, RingState];
  bench: Array<SpiritInstance | null>;
  overflowBench: SpiritInstance[];
  shop: ShopOffer[];
  passives: Partial<Record<PassiveId, number>>;
  draftOptions: DraftOption[];

  selectedSlot: SlotRef | null;
  hoveredSlot: SlotRef | null;

  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  bolts: LightningBolt[];
  ripples: RippleEffect[];
  shieldArcs: ShieldArc[];
  inkSplatters: InkSplatter[];
  phantomSwords: PhantomSword[];
  particles: Particle[];
  callouts: FloatingCallout[];

  synergy: SynergySummary;

  pendingSpawns: Array<{
    time: number;
    kind: EnemyKind;
    hpScale: number;
    speedScale: number;
    bossArchetype?: BossArchetype;
  }>;
  waveTotalEnemies: number;
  waveSpawnedEnemies: number;
  waveDefeatedEnemies: number;

  alignmentCooldowns: Map<string, number>;
  triadPulseTimer: number;
  quadrantPulseTimer: number;
  hexagramPulseTimer: number;
  swordArrayTimer: number;
  flameGuardHealTimer: number;
  oppositionTickTimer: number;
  gallerySpawnTimer: number;

  // Dual/Triple-ring intersection guard rails & orbital locks
  twoRingPairCooldowns: Map<string, number>;
  spiritCrossCooldowns: Map<string, number>;
  bandThrottleCooldowns: Record<'0-1' | '1-2', number>;
  ringFlipCooldowns: [number, number, number];
  twoRingLastSignedDiff: Map<string, number>;
  orbitalLocks: OrbitalLock[];

  // New spirit & tiered-set runtime states
  phoenixOrbiters: PhoenixOrbiter[];
  prismArcs: PrismArc[];
  bambooArcs: BambooArc[];
  delayedEchoes: DelayedEchoEvent[];
  bellChargeMap: Map<string, number>;
  thunderHitCounter: number;
  schoolTimers: {
    swordVolley: number;
    flameWave: number;
    frostNova: number;
    thunderField: number;
    woodWave: number;
    guardBreakCooldown: number;
    adjacencyWave: number;
    baguaThunder: number;
  };

  uiVersion: number;
}
