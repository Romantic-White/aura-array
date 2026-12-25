export type RingIndex = 0 | 1 | 2;
export type RingDirection = 1 | -1;

export type SpiritCategory = 'attack' | 'control' | 'support';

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
  | 'tri_instrument';

export type SpiritTier = 1 | 2 | 3;

export type SynergyKind = 'opposition' | 'triad' | 'taiji' | 'alignment';

export type EnemyKind = 'wisp' | 'spear' | 'ward' | 'boss';

export type PassiveId =
  | 'haste_all'
  | 'opposition_edge'
  | 'core_fortify'
  | 'alignment_echo'
  | 'essence_flow'
  | 'taiji_flux'
  | 'frost_bite'
  | 'crit_resonance';

export type GameMode = 'play' | 'gallery';

export type GamePhase = 'prep' | 'combat' | 'draft' | 'victory' | 'defeat';

export interface RingConfig {
  index: RingIndex;
  name: string;
  slotCount: number;
  radiusRatio: number;
  baseSpeed: number; // radians per second
  defaultDir: RingDirection;
}

export interface RingState {
  index: RingIndex;
  angle: number;
  dir: RingDirection;
  slots: Array<SpiritInstance | null>;
}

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
  category: SpiritCategory;
  cost: number;
  cooldown: number; // base seconds at tier 1
  basePower: number;
  range: number; // normalized world units (arena radius ~ 380)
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

export type SlotRef =
  | { kind: 'ring'; ring: RingIndex; slot: number }
  | { kind: 'bench'; index: number };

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
}

export interface ActiveSynergySnapshot {
  oppositions: OppositionLink[];
  triads: TriadFormation[];
  taijiActive: boolean;
  taijiPhase: 'yin' | 'yang';
  taijiTimer: number;
  taijiPower: number;
  alignmentCount: number;
  alignmentPreviews: AlignmentPreview[];
  alignmentRays: AlignmentRay[];
  triAmpMultiplier: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  baseHp: number;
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
  hitFlash: number;
  bossSummonTimer: number;
  age: number;
}

export interface WaveSpawnGroup {
  kind: EnemyKind;
  count: number;
  interval: number;
  delay: number;
  hpScale: number;
  speedScale: number;
}

export interface WaveDef {
  wave: number;
  title: string;
  subtitle: string;
  isBossWave: boolean;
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
  | 'alignment_meteor';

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
  trail: Array<{ x: number; y: number }>;
  angle: number;
  spin: number;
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
  style: 'frost' | 'yin' | 'yang' | 'lotus' | 'triad' | 'boss' | 'merge';
  sides?: number;
}

export interface ShieldArcEffect {
  ring: RingIndex;
  slot: number;
  angle: number;
  radius: number;
  arcSpan: number;
  damage: number;
  color: string;
  tier: SpiritTier;
  pulse: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'dot' | 'diamond' | 'petal' | 'ring';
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
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  accent: string;
  maxStacks: number;
}

export interface ShopOffer {
  id: string;
  defId: SpiritId;
  cost: number;
  purchased: boolean;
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
      kind: 'essence';
      amount: number;
      healAmount: number;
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
    };

export interface GalleryPlacement {
  ring: RingIndex;
  slot: number;
  defId: SpiritId;
  tier: SpiritTier;
}

export interface GalleryPreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  ringDirs: [RingDirection, RingDirection, RingDirection];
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

  coreHp: number;
  coreMaxHp: number;
  coreShield: number;
  coreHitFlash: number;
  coreHealFlash: number;

  essence: number;
  rerollCost: number;
  totalKills: number;
  totalAlignments: number;
  totalMerges: number;
  time: number;
  waveElapsed: number;

  rings: [RingState, RingState, RingState];
  bench: Array<SpiritInstance | null>;
  shop: ShopOffer[];
  passives: Partial<Record<PassiveId, number>>;
  draftOptions: DraftOption[];

  selectedSlot: SlotRef | null;
  hoveredSlot: SlotRef | null;

  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  bolts: LightningBolt[];
  ripples: RippleEffect[];
  shieldArcs: ShieldArcEffect[];
  particles: ParticleEntity[];
  callouts: FloatingCallout[];

  synergy: ActiveSynergySnapshot;

  // Wave spawn queue tracking
  pendingSpawns: Array<{
    time: number;
    kind: EnemyKind;
    hpScale: number;
    speedScale: number;
  }>;
  waveTotalEnemies: number;
  waveSpawnedEnemies: number;
  waveDefeatedEnemies: number;

  // Cooldown maps for runtime synergy triggers
  alignmentCooldowns: Map<string, number>;
  triadPulseTimer: number;
  oppositionTickTimer: number;
  gallerySpawnTimer: number;

  // UI invalidation revision
  uiVersion: number;
}
