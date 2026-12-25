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
  | 'tri_instrument';

export type RingIndex = 0 | 1 | 2;
export type RingDirection = 1 | -1;

export type GameMode = 'title' | 'play' | 'gallery';
export type GamePhase = 'prep' | 'combat' | 'draft' | 'victory' | 'defeat';

export type EnemyKind = 'wisp' | 'spear' | 'ward' | 'boss';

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
  | 'shield_thorns';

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
}

export interface PlacementHint {
  ring: RingIndex;
  slot: number;
  label: string;
  color: string;
  priority: number;
  synergyKind: SynergyKind;
}

export interface PreviewSynergyVisual {
  label: string;
  color: string;
  lines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  polygon?: Array<{ x: number; y: number }>;
  rayAngle?: number;
}

export interface ActiveSynergySnapshot {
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
  bossName?: string;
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
  | 'star_sword';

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
    | 'thunder';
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

  // Active combat ability: 阵眼天雷
  thunderCooldown: number;
  thunderMaxCooldown: number;
  thunderFlash: number;
  screenShake: number;

  // End-of-run settlement
  runSettled: boolean;
  lastRunSummary: RunSummary | null;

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
  shieldArcs: ShieldArc[];
  inkSplatters: InkSplatter[];
  phantomSwords: PhantomSword[];
  particles: Particle[];
  callouts: FloatingCallout[];

  synergy: ActiveSynergySnapshot;

  pendingSpawns: Array<{
    time: number;
    kind: EnemyKind;
    hpScale: number;
    speedScale: number;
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

  uiVersion: number;
}
