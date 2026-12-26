import { AudioSynth } from '../audio/synth.ts';
import { GALLERY_PRESETS } from '../data/gallery.ts';
import {
  resolveGrandConjunction,
  resolveTwoRingReaction,
  type GrandConjunctionDef,
  type TwoRingReactionDef,
} from '../data/intersections.ts';
import type { MetaUpgradeId } from '../data/metaUpgrades.ts';
import {
  BENCH_SIZE,
  CORE_RADIUS,
  PALETTE,
  RING_CONFIGS,
  WORLD_RADIUS,
} from '../data/palette.ts';
import {
  SPIRIT_DEFS,
  SPIRIT_MAP,
  getTierCooldownScale,
  getTierPowerScale,
} from '../data/spirits.ts';
import {
  GEO_FORMATION_DEFS,
  GEO_FORMATION_ORDER,
  ROLE_ORDER,
  ROLE_SET_DEFS,
  SCHOOL_ORDER,
  SCHOOL_SET_DEFS,
} from '../data/synergies.ts';
import {
  BOSS_ARCHETYPE_DEFS,
  ENEMY_DEFS,
  PASSIVE_DEFS,
  PASSIVE_LIST,
  getWaveDef,
} from '../data/waves.ts';
import {
  recordLeaderboardRun,
  type LeaderboardRunEntry,
  type SnapshotRingState,
} from '../storage/leaderboard.ts';
import {
  calculateRunDaoReward,
  computeMetaBonuses,
  loadMetaProfile,
  purchaseMetaUpgrade,
  saveMetaProfile,
  type ComputedMetaBonuses,
  type MetaProfile,
} from '../storage/meta.ts';
import type {
  ActiveImmortalFormation,
  BambooArc,
  BossArchetype,
  DraftOption,
  EnemyEntity,
  EnemyKind,
  EssenceOrb,
  FormationGrade,
  GameMode,
  GamePhase,
  GameState,
  MergeCandidate,
  OrbitalLock,
  PassiveId,
  PhoenixOrbiter,
  PrismArc,
  ProjectileEntity,
  RingDirection,
  RingIndex,
  RingState,
  ShopOffer,
  SlotRef,
  SpiritDef,
  SpiritId,
  SpiritInstance,
  SpiritTier,
  TutorialStep,
  WaveHighlights,
} from '../types/game.ts';
import {
  TAU,
  angleDiff,
  computeSlotHaste,
  createEmptySynergySnapshot,
  distancePointToSegment,
  evaluateSynergies,
  getRingRadius,
  getSlotAngle,
  getSlotPosition,
  isPointInTriangle,
  meanAngle,
  signedAngleDiff,
} from './synergy.ts';

const TUTORIAL_STORAGE_KEY = 'aura_array_tutorial_done_v1';

export const MAX_SHOP_SLOTS = 6;

const FORMATION_GRADE_ORDER: Record<FormationGrade, number> = {
  xian: 4,
  tian: 3,
  di: 2,
  ren: 1,
};

const FORMATION_GRADE_LABEL: Record<FormationGrade, string> = {
  xian: '仙',
  tian: '天',
  di: '地',
  ren: '人',
};

// Dual-ring intersection & orbital lock constants (5 guard rails)
const SWEEP_TRIGGER_TOL = 0.12;
const SWEEP_RESET_TOL = 0.24;
const LOCK_ENTER_TOL = 0.19;
const LOCK_EXIT_TOL = 0.26;
const PAIR_INTERSECTION_CD = 3.2;
const SPIRIT_INTERSECTION_ICD = 1.15;
const BAND_THROTTLE_CD = 0.65;
const RING_FLIP_GRACE = 0.8;
const MAX_ORBITAL_LOCKS = 4;
const ORBITAL_LOCK_DURATION = 3.2;
const ORBITAL_LOCK_PULSE = 0.42;
const ORBITAL_LOCK_REENTER_CD = 2.5;

type DamageTag = 'normal' | 'thunder' | 'synergy' | 'flame' | 'frost' | 'poison';

let uidSeq = 1;
function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${uidSeq}`;
}

function readTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeTutorialDone(done: boolean): void {
  try {
    if (done) {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(TUTORIAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

interface StashedPlayRun {
  phase: GamePhase;
  wave: number;
  endless: boolean;
  coreHp: number;
  coreMaxHp: number;
  coreShield: number;
  essence: number;
  rerollCost: number;
  totalKills: number;
  elitesSlain: number;
  peakSynergies: number;
  totalAlignments: number;
  totalMerges: number;
  waveElapsed: number;
  runElapsedSec: number;
  thunderCooldown: number;
  thunderMaxCooldown: number;
  rings: [RingState, RingState, RingState];
  bench: Array<SpiritInstance | null>;
  overflowBench: SpiritInstance[];
  shop: ShopOffer[];
  passives: Partial<Record<PassiveId, number>>;
  draftOptions: DraftOption[];
  tutorialStep: TutorialStep;
  enemies: EnemyEntity[];
  pendingSpawns: GameState['pendingSpawns'];
  waveTotalEnemies: number;
  waveSpawnedEnemies: number;
  waveDefeatedEnemies: number;
}

export class AuraArrayEngine {
  readonly state: GameState;
  readonly audio: AudioSynth;
  meta: MetaProfile;
  private stashedRun: StashedPlayRun | null = null;
  private galleryOrigin: 'title' | 'play' = 'title';

  // Internal combat-only trackers (do not require extending shared GameState contract)
  private pillarRetaliateCooldowns = new Map<string, number>();
  private lockBreakCooldowns = new Map<string, number>();
  private sweepArmed = new Map<string, boolean>();
  private phoenixLapProgress = new Map<string, number>();
  private phoenixWaveNirvanaUsed = false;
  private taijiChargeTimer = 0;
  private grandSpotlightTimer = 0;
  private ringFlipFlash: [number, number, number] = [0, 0, 0];
  private swordCastCounter = 0;
  private woodThornCooldown = 0;
  private guardReflectCooldown = 0;
  private guardLotusRingTimer = 0.55;
  private offenseBarrageTimer = 3.2;
  private adjacencyTickTimer = 0.45;
  private oppositionBeamTimer = 3.2;
  private activeFormationIds = new Set<string>();
  private immortalTimers = new Map<string, number>();

  constructor(audio: AudioSynth) {
    this.audio = audio;
    this.meta = loadMetaProfile();
    this.state = this.createInitialState();
    this.enterTitleHub(false);
  }

  getMetaBonuses(): ComputedMetaBonuses {
    return computeMetaBonuses(this.meta);
  }

  getGrandSpotlightTimer(): number {
    return this.grandSpotlightTimer;
  }

  getRingFlipFlash(ring: RingIndex): number {
    return this.ringFlipFlash[ring];
  }

  hasActiveRun(): boolean {
    if (this.state.mode === 'play') {
      return (
        this.state.phase === 'prep' ||
        this.state.phase === 'combat' ||
        this.state.phase === 'draft'
      );
    }
    return this.stashedRun !== null;
  }

  getActiveRunWave(): number {
    if (this.state.mode === 'play') return this.state.wave;
    return this.stashedRun?.wave ?? 1;
  }

  getGalleryOrigin(): 'title' | 'play' {
    return this.galleryOrigin;
  }

  getShopSlotCount(): number {
    const bonuses = computeMetaBonuses(this.meta);
    return Math.min(
      MAX_SHOP_SLOTS,
      3 + bonuses.shopSlotsBonus + (this.state.passives.shop_expand ?? 0)
    );
  }

  buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const ok = purchaseMetaUpgrade(this.meta, id);
    if (!ok) return false;
    if (id === 'shop_slots') {
      this.topUpShopOffers();
    }
    this.audio.playMetaUpgrade();
    this.bumpUi();
    return true;
  }

  /**
   * Reloads persistent localStorage state immediately after a save import,
   * updating live meta bonuses, thunder cooldown cap, tutorial flag, and HUD revision.
   */
  reloadPersistentProfile(): void {
    this.meta = loadMetaProfile();
    const s = this.state;
    s.thunderMaxCooldown = this.getEffectiveThunderMaxCooldown();
    if (readTutorialDone() && s.tutorialStep > 0) {
      s.tutorialStep = 0;
    }
    this.topUpShopOffers();
    this.recomputeSynergies(false);
    this.bumpUi();
  }

  private createInitialState(): GameState {
    const bonuses = computeMetaBonuses(this.meta);
    return {
      mode: 'title',
      phase: 'prep',
      wave: 1,
      endless: true,
      speedMultiplier: 1,
      paused: false,
      autoMerge: true,
      galleryTargets: true,
      activeGalleryId: GALLERY_PRESETS[0].id,
      tutorialStep: 0,

      coreHp: 120 + bonuses.coreMaxHpBonus,
      coreMaxHp: 120 + bonuses.coreMaxHpBonus,
      coreShield: 0,
      coreHitFlash: 0,
      coreHealFlash: 0,

      essence: 14 + bonuses.startEssenceBonus,
      rerollCost: 2,
      totalKills: 0,
      elitesSlain: 0,
      peakSynergies: 0,
      totalAlignments: 0,
      totalMerges: 0,
      time: 0,
      waveElapsed: 0,
      runElapsedSec: 0,

      thunderCooldown: 0,
      thunderMaxCooldown: bonuses.thunderCooldown,
      thunderFlash: 0,
      screenShake: 0,
      hitstopTimer: 0,
      essenceOrbs: [],
      essenceGainFlash: 0,
      killStreak: 0,
      killStreakTimer: 0,
      waveHighlights: this.createEmptyWaveHighlights(),
      bossDaoBonus: 0,

      runSettled: false,
      lastRunSummary: null,
      lastLeaderboardEntry: null,

      rings: [
        {
          index: 0,
          angle: -Math.PI / 2,
          dir: RING_CONFIGS[0].defaultDir,
          slots: Array(4).fill(null),
        },
        {
          index: 1,
          angle: -Math.PI / 2,
          dir: RING_CONFIGS[1].defaultDir,
          slots: Array(6).fill(null),
        },
        {
          index: 2,
          angle: -Math.PI / 2,
          dir: RING_CONFIGS[2].defaultDir,
          slots: Array(8).fill(null),
        },
      ],
      bench: Array(BENCH_SIZE).fill(null),
      overflowBench: [],
      shop: [],
      passives: {},
      draftOptions: [],

      selectedSlot: null,
      hoveredSlot: null,

      enemies: [],
      projectiles: [],
      bolts: [],
      ripples: [],
      shieldArcs: [],
      inkSplatters: [],
      phantomSwords: [],
      particles: [],
      callouts: [],

      synergy: { ...createEmptySynergySnapshot(), immortalFormations: [] },

      pendingSpawns: [],
      waveTotalEnemies: 0,
      waveSpawnedEnemies: 0,
      waveDefeatedEnemies: 0,

      alignmentCooldowns: new Map(),
      triadPulseTimer: 1.3,
      quadrantPulseTimer: 1.6,
      hexagramPulseTimer: 1.4,
      swordArrayTimer: 1.8,
      flameGuardHealTimer: 2.2,
      oppositionTickTimer: 0.16,
      gallerySpawnTimer: 0.6,

      twoRingPairCooldowns: new Map(),
      spiritCrossCooldowns: new Map(),
      bandThrottleCooldowns: { '0-1': 0, '1-2': 0 },
      ringFlipCooldowns: [0, 0, 0],
      twoRingLastSignedDiff: new Map(),
      orbitalLocks: [],

      phoenixOrbiters: [],
      prismArcs: [],
      bambooArcs: [],
      delayedEchoes: [],
      bellChargeMap: new Map(),
      thunderHitCounter: 0,
      schoolTimers: {
        swordVolley: 2.4,
        flameWave: 3.4,
        frostNova: 3.2,
        thunderField: 2.6,
        woodWave: 1.0,
        guardBreakCooldown: 0,
        adjacencyWave: 3.4,
        baguaThunder: 2.8,
      },

      uiVersion: 1,
    };
  }

  private createEmptyWaveHighlights(): WaveHighlights {
    return {
      maxStreak: 0,
      treasuresSlain: 0,
      shieldsBroken: 0,
      bombersDetonated: 0,
      bossesSlain: 0,
    };
  }

  private bumpUi(): void {
    this.state.uiVersion += 1;
  }

  createSpirit(defId: SpiritId, tier: SpiritTier = 1): SpiritInstance {
    const def = SPIRIT_MAP[defId];
    const maxCd = def.cooldown * getTierCooldownScale(tier);
    return {
      uid: nextUid('sp'),
      defId,
      tier,
      cooldown: Math.random() * 0.35 * maxCd,
      maxCooldown: maxCd,
      castFlash: 0,
      phaseOffset: Math.random() * TAU,
      totalDamage: 0,
    };
  }

  private stashCurrentPlayRunIfActive(): void {
    const s = this.state;
    if (
      s.mode === 'play' &&
      (s.phase === 'prep' || s.phase === 'combat' || s.phase === 'draft')
    ) {
      this.stashedRun = {
        phase: s.phase,
        wave: s.wave,
        endless: s.endless,
        coreHp: s.coreHp,
        coreMaxHp: s.coreMaxHp,
        coreShield: s.coreShield,
        essence: s.essence,
        rerollCost: s.rerollCost,
        totalKills: s.totalKills,
        elitesSlain: s.elitesSlain,
        peakSynergies: s.peakSynergies,
        totalAlignments: s.totalAlignments,
        totalMerges: s.totalMerges,
        waveElapsed: s.waveElapsed,
        runElapsedSec: s.runElapsedSec,
        thunderCooldown: s.thunderCooldown,
        thunderMaxCooldown: s.thunderMaxCooldown,
        rings: [s.rings[0], s.rings[1], s.rings[2]],
        bench: [...s.bench],
        overflowBench: [...s.overflowBench],
        shop: [...s.shop],
        passives: { ...s.passives },
        draftOptions: [...s.draftOptions],
        tutorialStep: s.tutorialStep,
        enemies: s.enemies,
        pendingSpawns: s.pendingSpawns,
        waveTotalEnemies: s.waveTotalEnemies,
        waveSpawnedEnemies: s.waveSpawnedEnemies,
        waveDefeatedEnemies: s.waveDefeatedEnemies,
      };
    }
  }

  private hasFormation(presetId: string): boolean {
    return this.activeFormationIds.has(presetId);
  }

  private recomputeSynergies(notifyNew = false): void {
    const s = this.state;
    evaluateSynergies(s);

    const matched: ActiveImmortalFormation[] = [];
    for (const preset of GALLERY_PRESETS) {
      let ok = true;
      for (const p of preset.placements) {
        const sp = s.rings[p.ring]?.slots[p.slot];
        if (!sp || sp.defId !== p.defId) {
          ok = false;
          break;
        }
      }
      if (ok && preset.requiredRingDirs) {
        for (const [ringKey, reqDir] of Object.entries(preset.requiredRingDirs)) {
          if (reqDir !== undefined && s.rings[Number(ringKey) as RingIndex].dir !== reqDir) {
            ok = false;
            break;
          }
        }
      }
      if (ok) {
        matched.push({
          presetId: preset.id,
          grade: preset.grade,
          name: preset.name,
          shortName: preset.shortName,
          effectTitle: preset.effectTitle,
          effectSummary: preset.effectSummary,
          accentColor: preset.accentColor,
          requiredCount: preset.placements.length,
          polarityLabel: preset.polarityLabel,
        });
      }
    }

    matched.sort(
      (a, b) =>
        FORMATION_GRADE_ORDER[b.grade] - FORMATION_GRADE_ORDER[a.grade] ||
        b.requiredCount - a.requiredCount
    );

    const nextIds = new Set<string>(matched.map((m) => m.presetId));
    if (notifyNew && s.mode === 'play') {
      let announced = 0;
      for (const f of matched) {
        if (!this.activeFormationIds.has(f.presetId)) {
          const gradeChar = FORMATION_GRADE_LABEL[f.grade];
          const text = `★ ${gradeChar}阵已成 · ${f.shortName}`;
          this.pushSealCallout(
            0,
            -CORE_RADIUS - 34 - announced * 24,
            text,
            f.accentColor,
            f.grade === 'xian' || f.grade === 'tian' ? 15.5 : 14,
            1.6
          );
          if (announced === 0) {
            this.audio.playMerge(f.grade === 'xian' || f.grade === 'tian' ? 3 : 2);
            s.ripples.push({
              x: 0,
              y: 0,
              radius: CORE_RADIUS,
              maxRadius: WORLD_RADIUS * 0.78,
              color: f.accentColor,
              life: 0.72,
              maxLife: 0.72,
              style: 'merge',
            });
            this.spawnBurstParticles(0, 0, f.accentColor, 18);
          }
          announced += 1;
        }
      }
    }

    // Clear timers for formations that deactivated so re-forming restarts cleanly
    for (const presetId of this.immortalTimers.keys()) {
      if (!nextIds.has(presetId)) {
        this.immortalTimers.delete(presetId);
      }
    }

    this.activeFormationIds = nextIds;
    s.synergy.immortalFormations = matched;
  }

  enterTitleHub(preserveActiveRun = true): void {
    if (preserveActiveRun) {
      this.stashCurrentPlayRunIfActive();
    } else {
      this.stashedRun = null;
    }

    const s = this.state;
    s.mode = 'title';
    s.phase = 'combat';
    s.paused = false;
    s.selectedSlot = null;
    s.hoveredSlot = null;
    s.coreMaxHp = 120;
    s.coreHp = 120;
    s.coreShield = 30;
    s.screenShake = 0;
    this.clearCombatEntities();
    this.activeFormationIds.clear();

    const showcase = GALLERY_PRESETS[2] ?? GALLERY_PRESETS[0];
    s.rings = [
      { index: 0, angle: -Math.PI / 2, dir: showcase.ringDirs[0], slots: Array(4).fill(null) },
      { index: 1, angle: -Math.PI / 2, dir: showcase.ringDirs[1], slots: Array(6).fill(null) },
      { index: 2, angle: -Math.PI / 2, dir: showcase.ringDirs[2], slots: Array(8).fill(null) },
    ];
    for (const p of showcase.placements) {
      const ring = s.rings[p.ring];
      if (p.slot >= 0 && p.slot < ring.slots.length) {
        ring.slots[p.slot] = this.createSpirit(p.defId, p.tier);
      }
    }

    this.recomputeSynergies(false);
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    this.bumpUi();
  }

  resumeActiveRun(): boolean {
    if (!this.stashedRun) {
      this.setupNewRun();
      return true;
    }
    const saved = this.stashedRun;
    this.stashedRun = null;

    const s = this.state;
    this.clearCombatEntities();
    s.mode = 'play';
    s.phase = saved.phase;
    s.wave = saved.wave;
    s.endless = saved.endless;
    s.paused = false;
    s.coreHp = saved.coreHp;
    s.coreMaxHp = saved.coreMaxHp;
    s.coreShield = saved.coreShield;
    s.essence = saved.essence;
    s.rerollCost = saved.rerollCost;
    s.totalKills = saved.totalKills;
    s.elitesSlain = saved.elitesSlain;
    s.peakSynergies = saved.peakSynergies;
    s.totalAlignments = saved.totalAlignments;
    s.totalMerges = saved.totalMerges;
    s.waveElapsed = saved.waveElapsed;
    s.runElapsedSec = saved.runElapsedSec;
    s.thunderCooldown = saved.thunderCooldown;
    s.thunderMaxCooldown = saved.thunderMaxCooldown;
    s.rings = saved.rings;
    s.bench = saved.bench;
    s.overflowBench = saved.overflowBench;
    s.shop = saved.shop;
    s.passives = saved.passives;
    s.draftOptions = saved.draftOptions;
    s.tutorialStep = saved.tutorialStep;
    s.enemies = saved.enemies;
    s.pendingSpawns = saved.pendingSpawns;
    s.waveTotalEnemies = saved.waveTotalEnemies;
    s.waveSpawnedEnemies = saved.waveSpawnedEnemies;
    s.waveDefeatedEnemies = saved.waveDefeatedEnemies;
    s.selectedSlot = null;
    s.hoveredSlot = null;
    s.runSettled = false;
    s.lastRunSummary = null;
    s.lastLeaderboardEntry = null;

    this.activeFormationIds.clear();
    this.recomputeSynergies(false);
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    this.bumpUi();
    return true;
  }

  setupNewRun(): void {
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);
    this.stashedRun = null;

    s.mode = 'play';
    s.phase = 'prep';
    s.wave = 1;
    s.endless = true;
    s.paused = false;
    s.coreMaxHp = 120 + bonuses.coreMaxHpBonus;
    s.coreHp = s.coreMaxHp;
    s.coreShield = 0;
    s.coreHitFlash = 0;
    s.coreHealFlash = 0;
    s.essence = 14 + bonuses.startEssenceBonus;
    s.rerollCost = 2;
    s.totalKills = 0;
    s.elitesSlain = 0;
    s.peakSynergies = 0;
    s.totalAlignments = 0;
    s.totalMerges = 0;
    s.waveElapsed = 0;
    s.runElapsedSec = 0;
    s.thunderCooldown = 0;
    s.thunderMaxCooldown = bonuses.thunderCooldown;
    s.thunderFlash = 0;
    s.screenShake = 0;
    s.hitstopTimer = 0;
    s.essenceOrbs = [];
    s.essenceGainFlash = 0;
    s.killStreak = 0;
    s.killStreakTimer = 0;
    s.waveHighlights = this.createEmptyWaveHighlights();
    s.bossDaoBonus = 0;
    s.runSettled = false;
    s.lastRunSummary = null;
    s.lastLeaderboardEntry = null;
    s.passives = {};
    s.draftOptions = [];
    s.selectedSlot = null;
    s.hoveredSlot = null;
    s.thunderHitCounter = 0;

    this.clearCombatEntities();

    s.rings = [
      {
        index: 0,
        angle: -Math.PI / 2,
        dir: RING_CONFIGS[0].defaultDir,
        slots: Array(4).fill(null),
      },
      {
        index: 1,
        angle: -Math.PI / 2,
        dir: RING_CONFIGS[1].defaultDir,
        slots: Array(6).fill(null),
      },
      {
        index: 2,
        angle: -Math.PI / 2,
        dir: RING_CONFIGS[2].defaultDir,
        slots: Array(8).fill(null),
      },
    ];
    s.bench = Array(BENCH_SIZE).fill(null);
    s.overflowBench = [];

    const starterSwordTier: SpiritTier = bonuses.openingRelicLevel >= 2 ? 2 : 1;
    s.rings[0].slots[0] = this.createSpirit('celadon_sword', starterSwordTier);
    s.rings[1].slots[0] = this.createSpirit('cinnabar_spring', 1);
    s.rings[2].slots[0] = this.createSpirit('frost_halo', 1);
    s.bench[0] = this.createSpirit('celadon_sword', 1);

    if (bonuses.openingRelicLevel >= 1) {
      const starterRelicPool: PassiveId[] = [
        'sword_split',
        'bounty_kill',
        'thunder_chain',
        'haste_all',
        'crit_resonance',
      ];
      const firstRelic = pickRandom(starterRelicPool);
      this.applyPassive(firstRelic);
      if (bonuses.openingRelicLevel >= 3) {
        const secondRelic = pickRandom(starterRelicPool.filter((id) => id !== firstRelic));
        this.applyPassive(secondRelic);
      }
    }

    s.tutorialStep = readTutorialDone() ? 0 : 1;

    this.activeFormationIds.clear();
    this.refreshShopOffers(false);
    this.recomputeSynergies(false);
    this.trackPeakSynergies();
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    this.bumpUi();
  }

  skipTutorial(): void {
    this.state.tutorialStep = 0;
    writeTutorialDone(true);
    this.audio.playClick();
    this.bumpUi();
  }

  advanceTutorialStep(): void {
    const s = this.state;
    if (s.tutorialStep === 0) return;
    if (s.tutorialStep < 4) {
      s.tutorialStep = (s.tutorialStep + 1) as 1 | 2 | 3 | 4;
    } else {
      s.tutorialStep = 0;
      writeTutorialDone(true);
    }
    this.audio.playClick();
    this.bumpUi();
  }

  restartTutorial(): void {
    writeTutorialDone(false);
    this.setupNewRun();
  }

  private clearCombatEntities(): void {
    const s = this.state;
    s.enemies = [];
    s.projectiles = [];
    s.bolts = [];
    s.ripples = [];
    s.inkSplatters = [];
    s.phantomSwords = [];
    s.particles = [];
    s.callouts = [];
    s.essenceOrbs = [];
    s.pendingSpawns = [];
    s.hitstopTimer = 0;
    s.killStreak = 0;
    s.killStreakTimer = 0;
    s.synergy.alignmentRays = [];
    s.synergy.twoRingRays = [];
    s.alignmentCooldowns.clear();
    s.twoRingPairCooldowns.clear();
    s.spiritCrossCooldowns.clear();
    s.bandThrottleCooldowns = { '0-1': 0, '1-2': 0 };
    s.ringFlipCooldowns = [0, 0, 0];
    s.twoRingLastSignedDiff.clear();
    s.orbitalLocks = [];
    s.synergy.orbitalLocks = s.orbitalLocks;
    s.delayedEchoes = [];
    s.bellChargeMap.clear();
    s.phoenixOrbiters = [];
    s.waveTotalEnemies = 0;
    s.waveSpawnedEnemies = 0;
    s.waveDefeatedEnemies = 0;

    this.pillarRetaliateCooldowns.clear();
    this.lockBreakCooldowns.clear();
    this.sweepArmed.clear();
    this.phoenixLapProgress.clear();
    this.phoenixWaveNirvanaUsed = false;
    this.taijiChargeTimer = 0;
    this.grandSpotlightTimer = 0;
    this.ringFlipFlash = [0, 0, 0];
    this.swordCastCounter = 0;
    this.woodThornCooldown = 0;
    this.guardReflectCooldown = 0;
    this.immortalTimers.clear();
  }

  setMode(mode: GameMode): void {
    if (this.state.mode === mode) return;
    this.audio.playClick();
    if (mode === 'title') {
      this.enterTitleHub(true);
    } else if (mode === 'gallery') {
      this.galleryOrigin = this.state.mode === 'play' ? 'play' : 'title';
      this.stashCurrentPlayRunIfActive();
      this.state.mode = 'gallery';
      this.loadGalleryPreset(this.state.activeGalleryId);
    } else {
      if (this.stashedRun) {
        this.resumeActiveRun();
      } else {
        this.setupNewRun();
      }
    }
  }

  loadGalleryPreset(presetId: string): void {
    const preset = GALLERY_PRESETS.find((p) => p.id === presetId) ?? GALLERY_PRESETS[0];
    const s = this.state;
    s.mode = 'gallery';
    s.phase = 'combat';
    s.paused = false;
    s.activeGalleryId = preset.id;
    s.selectedSlot = null;
    s.coreHp = s.coreMaxHp;
    s.coreShield = 40;
    this.clearCombatEntities();

    s.rings = [
      { index: 0, angle: -Math.PI / 2, dir: preset.ringDirs[0], slots: Array(4).fill(null) },
      { index: 1, angle: -Math.PI / 2, dir: preset.ringDirs[1], slots: Array(6).fill(null) },
      { index: 2, angle: -Math.PI / 2, dir: preset.ringDirs[2], slots: Array(8).fill(null) },
    ];
    s.bench = Array(BENCH_SIZE).fill(null);
    s.overflowBench = [];

    for (const p of preset.placements) {
      const ring = s.rings[p.ring];
      if (p.slot >= 0 && p.slot < ring.slots.length) {
        ring.slots[p.slot] = this.createSpirit(p.defId, p.tier);
      }
    }

    this.activeFormationIds.clear();
    this.recomputeSynergies(false);
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    s.gallerySpawnTimer = 0.25;
    this.bumpUi();
  }

  toggleGalleryTargets(): void {
    this.state.galleryTargets = !this.state.galleryTargets;
    if (!this.state.galleryTargets) {
      this.state.enemies = [];
    }
    this.audio.playClick();
    this.bumpUi();
  }

  toggleRingDirection(ringIndex: RingIndex): void {
    const s = this.state;
    const ring = s.rings[ringIndex];
    ring.dir = (ring.dir === 1 ? -1 : 1) as RingDirection;
    s.ringFlipCooldowns[ringIndex] = RING_FLIP_GRACE;
    this.ringFlipFlash[ringIndex] = 0.45;
    this.audio.playRingFlip(ring.dir);

    // Clear orbital locks involving the flipped ring cleanly
    for (let i = s.orbitalLocks.length - 1; i >= 0; i--) {
      const lock = s.orbitalLocks[i];
      if (lock.ringA === ringIndex || lock.ringB === ringIndex) {
        s.orbitalLocks.splice(i, 1);
      }
    }

    this.recomputeSynergies(true);

    if (s.mode === 'play' && s.tutorialStep === 3) {
      s.tutorialStep = 4;
    }
    this.bumpUi();
  }

  toggleSpeed(): void {
    this.state.speedMultiplier = this.state.speedMultiplier === 1 ? 2 : 1;
    this.audio.playClick();
    this.bumpUi();
  }

  togglePause(): void {
    this.state.paused = !this.state.paused;
    this.audio.playClick();
    this.bumpUi();
  }

  toggleAutoMerge(): void {
    this.state.autoMerge = !this.state.autoMerge;
    this.audio.playClick();
    if (this.state.autoMerge) {
      this.performAllMerges();
    }
    this.bumpUi();
  }

  getSlotContent(ref: SlotRef): SpiritInstance | null {
    if (ref.kind === 'bench') {
      return this.state.bench[ref.index] ?? null;
    }
    if (ref.kind === 'overflow') {
      return this.state.overflowBench[ref.index] ?? null;
    }
    return this.state.rings[ref.ring].slots[ref.slot] ?? null;
  }

  private setSlotContent(ref: SlotRef, spirit: SpiritInstance | null): void {
    if (ref.kind === 'bench') {
      this.state.bench[ref.index] = spirit;
    } else if (ref.kind === 'overflow') {
      if (spirit === null) {
        if (ref.index >= 0 && ref.index < this.state.overflowBench.length) {
          this.state.overflowBench.splice(ref.index, 1);
        }
      } else if (ref.index >= 0 && ref.index < this.state.overflowBench.length) {
        this.state.overflowBench[ref.index] = spirit;
      } else {
        this.state.overflowBench.push(spirit);
      }
    } else {
      this.state.rings[ref.ring].slots[ref.slot] = spirit;
    }
  }

  canEditFormation(): boolean {
    return this.state.mode === 'play' && this.state.phase === 'prep';
  }

  canUseShopAndBench(): boolean {
    return (
      this.state.mode === 'play' &&
      (this.state.phase === 'prep' || this.state.phase === 'combat')
    );
  }

  canDragSlot(ref: SlotRef): boolean {
    if (!this.getSlotContent(ref)) return false;
    return ref.kind === 'ring' ? this.canEditFormation() : this.canUseShopAndBench();
  }

  canUpgradeSlot(ref: SlotRef): boolean {
    const sp = this.getSlotContent(ref);
    if (!sp || sp.tier >= 3) return false;
    return ref.kind === 'ring' ? this.canEditFormation() : this.canUseShopAndBench();
  }

  canSellSlot(ref: SlotRef): boolean {
    if (!this.getSlotContent(ref)) return false;
    if (this.countAllSpirits() <= 1) return false;
    return ref.kind === 'ring' ? this.canEditFormation() : this.canUseShopAndBench();
  }

  getSellRefund(spirit: SpiritInstance): number {
    const def = SPIRIT_MAP[spirit.defId];
    return Math.max(
      2,
      Math.round(def.cost * (spirit.tier === 1 ? 0.6 : spirit.tier === 2 ? 1.5 : 3.2))
    );
  }

  selectOrMoveSlot(target: SlotRef): boolean {
    const s = this.state;
    const targetSpirit = this.getSlotContent(target);

    if (!this.canUseShopAndBench()) {
      s.selectedSlot = targetSpirit ? target : null;
      this.bumpUi();
      return false;
    }

    if (!s.selectedSlot) {
      if (targetSpirit) {
        s.selectedSlot = target;
        this.audio.playClick();
        this.bumpUi();
        return true;
      }
      return false;
    }

    if (this.sameSlot(s.selectedSlot, target)) {
      s.selectedSlot = null;
      this.bumpUi();
      return false;
    }

    // During combat, active on-board ring slots cannot be moved/swapped; allow inspecting them instead
    if (!this.canEditFormation() && (s.selectedSlot.kind === 'ring' || target.kind === 'ring')) {
      s.selectedSlot = targetSpirit ? target : null;
      if (targetSpirit) this.audio.playClick();
      this.bumpUi();
      return false;
    }

    const moved = this.moveOrSwapSlots(s.selectedSlot, target);
    s.selectedSlot = null;
    this.bumpUi();
    return moved;
  }

  moveOrSwapSlots(from: SlotRef, to: SlotRef): boolean {
    if (this.sameSlot(from, to)) return false;
    const touchesBoard = from.kind === 'ring' || to.kind === 'ring';
    if (touchesBoard) {
      if (!this.canEditFormation()) return false;
    } else if (!this.canUseShopAndBench()) {
      return false;
    }

    const src = this.getSlotContent(from);
    if (!src) return false;
    const dst = this.getSlotContent(to);

    if (from.kind === 'overflow' && to.kind === 'overflow') {
      if (!dst) return false;
      this.state.overflowBench[to.index] = src;
      this.state.overflowBench[from.index] = dst;
    } else if (from.kind === 'overflow') {
      if (dst === null) {
        // Move out of overflow into an empty bench or ring slot and shrink overflow cleanly
        this.setSlotContent(to, src);
        this.state.overflowBench.splice(from.index, 1);
      } else {
        // Swap overflow spirit with occupied bench or ring slot
        this.setSlotContent(to, src);
        this.state.overflowBench[from.index] = dst;
      }
    } else if (to.kind === 'overflow') {
      if (dst === null) return false;
      this.state.overflowBench[to.index] = src;
      this.setSlotContent(from, dst);
    } else {
      this.setSlotContent(to, src);
      this.setSlotContent(from, dst);
    }

    if (to.kind === 'ring') {
      this.audio.playPlace(to.ring);
      const pos = getSlotPosition(this.state.rings[to.ring], to.slot);
      this.spawnBurstParticles(pos.x, pos.y, SPIRIT_MAP[src.defId].visual.primary, 10);
    } else {
      this.audio.playSwap();
    }

    if (touchesBoard) {
      this.recomputeSynergies(true);
      this.syncShieldArcs();
      this.syncPhoenixOrbiters(0);
    }
    if (this.state.autoMerge) {
      this.performAllMerges();
    }
    if (this.state.tutorialStep === 1 && to.kind === 'ring') {
      if (this.state.synergy.oppositions.length > 0) {
        this.audio.playMerge(2);
        const pos = getSlotPosition(this.state.rings[to.ring], to.slot);
        this.spawnBurstParticles(pos.x, pos.y, PALETTE.gold, 16);
        this.state.callouts.push({
          x: 0,
          y: -CORE_RADIUS - 32,
          vy: -16,
          text: '对角连携已成！',
          color: PALETTE.cinnabar,
          life: 1.45,
          maxLife: 1.45,
          size: 14,
          kind: 'seal',
        });
      }
      this.state.tutorialStep = 2;
    }
    this.bumpUi();
    return true;
  }

  getDirectUpgradeCost(spirit: SpiritInstance): number | null {
    if (spirit.tier >= 3) return null;
    const def = SPIRIT_MAP[spirit.defId];
    return spirit.tier === 1 ? Math.ceil(def.cost * 3.0) : Math.ceil(def.cost * 6.5);
  }

  upgradeSpiritAt(ref: SlotRef): boolean {
    if (!this.canUpgradeSlot(ref)) return false;
    const spirit = this.getSlotContent(ref);
    if (!spirit || spirit.tier >= 3) return false;
    const cost = this.getDirectUpgradeCost(spirit);
    if (cost === null || this.state.essence < cost) return false;

    const nextTier = (spirit.tier + 1) as 2 | 3;
    const def = SPIRIT_MAP[spirit.defId];
    this.state.essence -= cost;
    spirit.tier = nextTier;
    spirit.maxCooldown = def.cooldown * getTierCooldownScale(nextTier);
    spirit.cooldown = Math.min(spirit.cooldown, spirit.maxCooldown);
    spirit.castFlash = 1.0;
    this.state.totalMerges += 1;
    this.audio.playMerge(nextTier);

    if (ref.kind === 'ring') {
      const pos = getSlotPosition(this.state.rings[ref.ring], ref.slot);
      this.state.ripples.push({
        x: pos.x,
        y: pos.y,
        radius: 10,
        maxRadius: 76,
        color: def.visual.primary,
        life: 0.72,
        maxLife: 0.72,
        style: 'merge',
      });
      this.spawnBurstParticles(pos.x, pos.y, PALETTE.gold, 22);
      this.pushSealCallout(pos.x, pos.y - 22, `${def.name} 升至${nextTier}阶！`, PALETTE.gold, 14, 1.35);
    }

    this.recomputeSynergies(true);
    this.trackPeakSynergies();
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    if (this.state.autoMerge) {
      this.performAllMerges();
    }
    this.bumpUi();
    return true;
  }

  sellSpiritAt(ref: SlotRef): boolean {
    if (!this.canSellSlot(ref)) return false;
    const spirit = this.getSlotContent(ref);
    if (!spirit) return false;

    const refund = this.getSellRefund(spirit);
    this.setSlotContent(ref, null);
    this.state.essence += refund;
    this.state.essenceGainFlash = 1.0;
    if (this.state.selectedSlot) {
      if (this.sameSlot(this.state.selectedSlot, ref)) {
        this.state.selectedSlot = null;
      } else if (
        ref.kind === 'overflow' &&
        this.state.selectedSlot.kind === 'overflow' &&
        this.state.selectedSlot.index > ref.index
      ) {
        this.state.selectedSlot = { kind: 'overflow', index: this.state.selectedSlot.index - 1 };
      }
    }
    this.audio.playEssenceCollect();
    if (ref.kind === 'ring') {
      this.recomputeSynergies(true);
      this.syncShieldArcs();
      this.syncPhoenixOrbiters(0);
    }
    this.bumpUi();
    return true;
  }

  sameSlot(a: SlotRef, b: SlotRef): boolean {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'bench' && b.kind === 'bench') return a.index === b.index;
    if (a.kind === 'overflow' && b.kind === 'overflow') return a.index === b.index;
    if (a.kind === 'ring' && b.kind === 'ring') return a.ring === b.ring && a.slot === b.slot;
    return false;
  }

  countAllSpirits(): number {
    let count = this.state.overflowBench.length;
    for (const r of this.state.rings) {
      for (const sp of r.slots) if (sp) count += 1;
    }
    for (const sp of this.state.bench) if (sp) count += 1;
    return count;
  }

  countBoardSpirits(): number {
    let count = 0;
    for (const r of this.state.rings) {
      for (const sp of r.slots) if (sp) count += 1;
    }
    return count;
  }

  findEmptyBenchIndex(): number {
    return this.state.bench.findIndex((s) => s === null);
  }

  private findMatchingSpiritRefs(defId: SpiritId, tier: SpiritTier): SlotRef[] {
    const refs: SlotRef[] = [];
    // Priority: board (ring) > bench > overflowBench so on-board units stay upgraded in-place!
    for (const ring of this.state.rings) {
      ring.slots.forEach((sp, slot) => {
        if (sp && sp.defId === defId && sp.tier === tier) {
          refs.push({ kind: 'ring', ring: ring.index, slot });
        }
      });
    }
    this.state.bench.forEach((sp, index) => {
      if (sp && sp.defId === defId && sp.tier === tier) {
        refs.push({ kind: 'bench', index });
      }
    });
    this.state.overflowBench.forEach((sp, index) => {
      if (sp && sp.defId === defId && sp.tier === tier) {
        refs.push({ kind: 'overflow', index });
      }
    });
    return refs;
  }

  canPurchaseTriggerMerge(defId: SpiritId, tier: SpiritTier = 1): boolean {
    if (tier >= 3) return false;
    return this.findMatchingSpiritRefs(defId, tier).length >= 2;
  }

  getDraftSpiritPlacementOutcome(
    defId: SpiritId,
    tier: SpiritTier = 1
  ): 'merge' | 'bench' | 'overflow' {
    if (this.canPurchaseTriggerMerge(defId, tier)) return 'merge';
    if (this.findEmptyBenchIndex() !== -1) return 'bench';
    return 'overflow';
  }

  getShopOfferBuyState(offer: ShopOffer): {
    canBuy: boolean;
    directMerge: boolean;
    fullBlocked: boolean;
    shortage: number;
  } {
    const s = this.state;
    if (offer.purchased) {
      return { canBuy: false, directMerge: false, fullBlocked: false, shortage: 0 };
    }
    const canShop = this.canUseShopAndBench();
    const directMerge = this.canPurchaseTriggerMerge(offer.defId, offer.tier);
    const hasBenchSpace = this.findEmptyBenchIndex() !== -1;
    const hasPrepBoardSpace =
      this.canEditFormation() && s.rings.some((r) => r.slots.some((slot) => slot === null));
    const hasRoomOrMerge = directMerge || hasBenchSpace || hasPrepBoardSpace;
    const shortage = Math.max(0, offer.cost - s.essence);
    const canBuy = canShop && shortage === 0 && hasRoomOrMerge;
    const fullBlocked = canShop && shortage === 0 && !hasRoomOrMerge;
    return { canBuy, directMerge, fullBlocked, shortage };
  }

  private emitMergeCelebration(
    keepRef: SlotRef,
    defId: SpiritId,
    nextTier: 2 | 3,
    isDirectFullBench = false
  ): void {
    const def = SPIRIT_MAP[defId];
    const prefix = isDirectFullBench ? '✦ 满囊直合 · ' : '';
    const msg = `${prefix}${def.name} 三合一升${nextTier}阶 (+1石)`;
    if (keepRef.kind === 'ring') {
      const pos = getSlotPosition(this.state.rings[keepRef.ring], keepRef.slot);
      this.state.ripples.push({
        x: pos.x,
        y: pos.y,
        radius: 10,
        maxRadius: 82,
        color: def.visual.primary,
        life: 0.72,
        maxLife: 0.72,
        style: 'merge',
      });
      this.spawnBurstParticles(pos.x, pos.y, PALETTE.gold, 24);
      this.pushSealCallout(pos.x, pos.y - 18, msg, PALETTE.gold, 14, 1.45);
    } else {
      this.state.ripples.push({
        x: 0,
        y: 0,
        radius: CORE_RADIUS,
        maxRadius: WORLD_RADIUS * 0.52,
        color: def.visual.primary,
        life: 0.62,
        maxLife: 0.62,
        style: 'merge',
      });
      this.spawnBurstParticles(0, -CORE_RADIUS - 18, PALETTE.gold, 18);
      this.pushSealCallout(0, -CORE_RADIUS - 32, msg, PALETTE.gold, 14, 1.45);
    }
  }

  private upgradeSpiritInPlace(spirit: SpiritInstance, nextTier: 2 | 3): void {
    const def = SPIRIT_MAP[spirit.defId];
    spirit.tier = nextTier;
    spirit.maxCooldown = def.cooldown * getTierCooldownScale(nextTier);
    spirit.cooldown = Math.min(spirit.cooldown, spirit.maxCooldown);
    spirit.castFlash = 1.0;
  }

  private removeConsumedSlots(refs: SlotRef[]): void {
    // Splice overflow slots from highest index downward so indices never shift under us
    const overflowIndices = refs
      .filter((r): r is { kind: 'overflow'; index: number } => r.kind === 'overflow')
      .map((r) => r.index)
      .sort((a, b) => b - a);
    for (const r of refs) {
      if (r.kind !== 'overflow') {
        this.setSlotContent(r, null);
      }
      if (this.state.selectedSlot && this.sameSlot(this.state.selectedSlot, r)) {
        this.state.selectedSlot = null;
      }
    }
    for (const idx of overflowIndices) {
      if (idx >= 0 && idx < this.state.overflowBench.length) {
        this.state.overflowBench.splice(idx, 1);
      }
    }
  }

  private mergeDirectIncoming(
    defId: SpiritId,
    tier: SpiritTier,
    isDirectFullBench = true
  ): boolean {
    if (tier >= 3) return false;
    const matches = this.findMatchingSpiritRefs(defId, tier);
    if (matches.length < 2) return false;

    const keepRef = matches[0];
    const consumeRef = matches[1];
    const keepSpirit = this.getSlotContent(keepRef);
    if (!keepSpirit) return false;

    const nextTier = (tier + 1) as 2 | 3;
    this.upgradeSpiritInPlace(keepSpirit, nextTier);
    this.removeConsumedSlots([consumeRef]);

    this.state.totalMerges += 1;
    this.state.essence += 1;
    this.state.essenceGainFlash = 1.0;
    this.audio.playMerge(nextTier);
    this.emitMergeCelebration(keepRef, defId, nextTier, isDirectFullBench);

    this.recomputeSynergies(true);
    this.trackPeakSynergies();
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);

    // Chain-merge if this Lv.2 completes a Lv.3!
    this.performAllMerges();
    this.bumpUi();
    return true;
  }

  addSpiritToBenchOrRing(defId: SpiritId, tier: SpiritTier = 1): SlotRef | null {
    const emptyBench = this.findEmptyBenchIndex();
    if (emptyBench !== -1) {
      this.state.bench[emptyBench] = this.createSpirit(defId, tier);
      if (this.state.autoMerge) this.performAllMerges();
      this.bumpUi();
      return { kind: 'bench', index: emptyBench };
    }
    if (this.canEditFormation()) {
      for (const ring of this.state.rings) {
        const idx = ring.slots.findIndex((s) => s === null);
        if (idx !== -1) {
          ring.slots[idx] = this.createSpirit(defId, tier);
          this.recomputeSynergies(true);
          this.syncShieldArcs();
          this.syncPhoenixOrbiters(0);
          if (this.state.autoMerge) this.performAllMerges();
          this.bumpUi();
          return { kind: 'ring', ring: ring.index, slot: idx };
        }
      }
    }
    return null;
  }

  findMergeCandidates(): MergeCandidate[] {
    const groups = new Map<string, { defId: SpiritId; tier: SpiritTier; locations: SlotRef[] }>();

    // Priority order: ring > bench > overflow so board units always stay on the board when merging!
    for (const ring of this.state.rings) {
      ring.slots.forEach((sp, slot) => {
        if (!sp || sp.tier >= 3) return;
        const key = `${sp.defId}:${sp.tier}`;
        const entry = groups.get(key) ?? { defId: sp.defId, tier: sp.tier, locations: [] };
        entry.locations.push({ kind: 'ring', ring: ring.index, slot });
        groups.set(key, entry);
      });
    }
    this.state.bench.forEach((sp, index) => {
      if (!sp || sp.tier >= 3) return;
      const key = `${sp.defId}:${sp.tier}`;
      const entry = groups.get(key) ?? { defId: sp.defId, tier: sp.tier, locations: [] };
      entry.locations.push({ kind: 'bench', index });
      groups.set(key, entry);
    });
    this.state.overflowBench.forEach((sp, index) => {
      if (!sp || sp.tier >= 3) return;
      const key = `${sp.defId}:${sp.tier}`;
      const entry = groups.get(key) ?? { defId: sp.defId, tier: sp.tier, locations: [] };
      entry.locations.push({ kind: 'overflow', index });
      groups.set(key, entry);
    });

    const result: MergeCandidate[] = [];
    for (const g of groups.values()) {
      if (g.locations.length >= 3) {
        result.push({
          defId: g.defId,
          tier: g.tier,
          locations: g.locations.slice(0, 3),
        });
      }
    }
    return result;
  }

  performAllMerges(): number {
    if (this.state.mode !== 'play') return 0;
    let mergedCount = 0;
    while (true) {
      const candidates = this.findMergeCandidates();
      if (candidates.length === 0) break;
      const c = candidates[0];
      const keepRef = c.locations[0];
      const consumeA = c.locations[1];
      const consumeB = c.locations[2];
      const nextTier = (c.tier + 1) as 2 | 3;

      const keepSpirit = this.getSlotContent(keepRef);
      if (!keepSpirit) break;

      // Upgrade in-place so active combat units keep their uid & projectiles seamlessly!
      this.upgradeSpiritInPlace(keepSpirit, nextTier);
      this.removeConsumedSlots([consumeA, consumeB]);

      this.state.totalMerges += 1;
      this.state.essence += 1;
      this.state.essenceGainFlash = 1.0;
      mergedCount += 1;
      this.audio.playMerge(nextTier);
      this.emitMergeCelebration(keepRef, c.defId, nextTier, false);
    }
    if (mergedCount > 0) {
      this.recomputeSynergies(true);
      this.trackPeakSynergies();
      this.syncShieldArcs();
      this.syncPhoenixOrbiters(0);
      this.bumpUi();
    }
    return mergedCount;
  }

  getRerollCost(): number {
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);
    return Math.max(1, s.rerollCost - (s.passives.essence_flow ?? 0) - bonuses.shopRerollDiscount);
  }

  private getShopWeightForSpirit(def: SpiritDef, wave: number): number {
    if (wave <= 3) {
      if (def.cost <= 3) return 4.2;
      if (def.cost === 4) return 3.2;
      if (def.cost === 5) return 1.1;
      return 0.35;
    }
    if (wave <= 6) {
      if (def.cost <= 3) return 2.2;
      if (def.cost === 4) return 2.8;
      if (def.cost === 5) return 2.4;
      return 1.15;
    }
    if (def.cost <= 3) return 1.2;
    if (def.cost === 4) return 2.0;
    if (def.cost === 5) return 3.0;
    return 2.45;
  }

  private pickWeightedSpirit(pool: SpiritDef[], wave: number): SpiritDef {
    let total = 0;
    for (const d of pool) {
      total += this.getShopWeightForSpirit(d, wave);
    }
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= this.getShopWeightForSpirit(pool[i], wave);
      if (roll <= 0) {
        return pool.splice(i, 1)[0];
      }
    }
    return pool.pop() ?? pickRandom(SPIRIT_DEFS);
  }

  private createShopOffer(pool: SpiritDef[], bonuses: ComputedMetaBonuses): ShopOffer {
    const def = this.pickWeightedSpirit(pool, this.state.wave);
    const isTier2 =
      bonuses.shopTier2Chance > 0 &&
      this.state.wave >= 1 &&
      Math.random() < bonuses.shopTier2Chance;
    const tier: SpiritTier = isTier2 ? 2 : 1;
    return {
      id: nextUid('shop'),
      defId: def.id,
      tier,
      cost: isTier2 ? Math.round(def.cost * 1.9) : def.cost,
      purchased: false,
    };
  }

  private topUpShopOffers(): void {
    const s = this.state;
    if (!this.canUseShopAndBench()) return;
    const targetCount = this.getShopSlotCount();
    if (s.shop.length >= targetCount) return;

    const bonuses = computeMetaBonuses(this.meta);
    const existingIds = new Set(s.shop.map((o) => o.defId));
    let pool = SPIRIT_DEFS.filter((d) => !existingIds.has(d.id));
    if (pool.length === 0) pool = [...SPIRIT_DEFS];

    while (s.shop.length < targetCount) {
      if (pool.length === 0) pool = [...SPIRIT_DEFS];
      s.shop.push(this.createShopOffer(pool, bonuses));
    }
  }

  refreshShopOffers(chargeCost: boolean): boolean {
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);
    const cost = this.getRerollCost();
    if (chargeCost) {
      if (!this.canUseShopAndBench() || s.essence < cost) return false;
      s.essence -= cost;
      this.audio.playSwap();
    }
    const slotCount = this.getShopSlotCount();
    const offers: ShopOffer[] = [];
    const pool = [...SPIRIT_DEFS];
    for (let i = 0; i < slotCount; i++) {
      offers.push(this.createShopOffer(pool, bonuses));
    }
    s.shop = offers;
    this.bumpUi();
    return true;
  }

  buyShopOffer(offerId: string): boolean {
    if (!this.canUseShopAndBench()) return false;
    const s = this.state;
    const offer = s.shop.find((o) => o.id === offerId);
    if (!offer) return false;

    const buyState = this.getShopOfferBuyState(offer);
    if (!buyState.canBuy) return false;

    s.essence -= offer.cost;
    offer.purchased = true;

    const benchFull = this.findEmptyBenchIndex() === -1;
    if (buyState.directMerge && (benchFull || s.autoMerge)) {
      this.mergeDirectIncoming(offer.defId, offer.tier, benchFull);
    } else {
      const placed = this.addSpiritToBenchOrRing(offer.defId, offer.tier);
      if (!placed && buyState.directMerge) {
        this.mergeDirectIncoming(offer.defId, offer.tier, true);
      } else {
        this.audio.playPlace(offer.tier === 2 ? 0 : 1);
      }
    }

    if (s.tutorialStep === 2) {
      s.tutorialStep = 3;
    }
    this.bumpUi();
    return true;
  }

  private getEffectiveThunderMaxCooldown(): number {
    const base = computeMetaBonuses(this.meta).thunderCooldown;
    const thunderTier = this.state.synergy.schools.thunder.tier;
    return thunderTier >= 3 ? base * 0.75 : base;
  }

  startWave(): boolean {
    const s = this.state;
    if (s.mode !== 'play' || s.phase !== 'prep') return false;
    if (this.countBoardSpirits() === 0) return false;

    s.phase = 'combat';
    s.selectedSlot = null;
    s.thunderCooldown = 0;
    if (s.tutorialStep > 0) {
      s.tutorialStep = 0;
      writeTutorialDone(true);
    }
    s.waveElapsed = 0;
    s.waveHighlights = this.createEmptyWaveHighlights();
    this.clearCombatEntities();

    const waveDef = getWaveDef(s.wave);
    const queue: GameState['pendingSpawns'] = [];
    for (const grp of waveDef.groups) {
      for (let i = 0; i < grp.count; i++) {
        queue.push({
          time: grp.delay + i * grp.interval,
          kind: grp.kind,
          hpScale: grp.hpScale,
          speedScale: grp.speedScale,
          bossArchetype: grp.bossArchetype,
        });
      }
    }
    queue.sort((a, b) => a.time - b.time);
    s.pendingSpawns = queue;
    s.waveTotalEnemies = queue.length;
    s.waveSpawnedEnemies = 0;
    s.waveDefeatedEnemies = 0;

    for (const ring of s.rings) {
      ring.slots.forEach((sp, idx) => {
        if (!sp) return;
        const def = SPIRIT_MAP[sp.defId];
        sp.maxCooldown = def.cooldown * getTierCooldownScale(sp.tier);
        sp.cooldown = 0.15 + (idx % 3) * 0.12;
      });
    }

    this.recomputeSynergies(false);
    s.thunderMaxCooldown = this.getEffectiveThunderMaxCooldown();
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);

    // 青木② 开波护盾 (+15)
    if (s.synergy.schools.wood.tier >= 2) {
      this.grantCoreShield(15, true);
    }

    this.audio.playWaveStart(waveDef.isBossWave);

    s.callouts.push({
      x: 0,
      y: -CORE_RADIUS - 26,
      vy: -16,
      text: `第 ${s.wave} 波 · ${waveDef.title}`,
      color: waveDef.isBossWave ? PALETTE.cinnabar : PALETTE.ink,
      life: 1.9,
      maxLife: 1.9,
      size: 16,
      kind: 'seal',
    });

    this.bumpUi();
    return true;
  }

  private generateDraftOptions(): DraftOption[] {
    const s = this.state;
    const options: DraftOption[] = [];

    const pool = [...SPIRIT_DEFS];
    const spiritDef = this.pickWeightedSpirit(pool, s.wave + 1);
    const offerTier2 = s.wave >= 7 && Math.random() < 0.28;
    const tier: SpiritTier = offerTier2 ? 2 : 1;
    options.push({
      id: nextUid('draft'),
      kind: 'spirit',
      spiritId: spiritDef.id,
      tier,
      title: `${spiritDef.name}${tier === 2 ? ' · 二阶' : ''}`,
      subtitle: spiritDef.title,
      description: spiritDef.description,
      accent: spiritDef.visual.primary,
    });

    const finiteAvailable = PASSIVE_LIST.filter(
      (p) =>
        !p.infinite &&
        (s.passives[p.id] ?? 0) < p.maxStacks &&
        (p.id !== 'shop_expand' || this.getShopSlotCount() < MAX_SHOP_SLOTS)
    );
    const infinitePool = PASSIVE_LIST.filter((p) => p.infinite);
    const featuredIds: PassiveId[] = [
      'sword_split',
      'triple_echo',
      'bounty_kill',
      'thunder_chain',
      'shield_thorns',
    ];
    const featuredAvailable = finiteAvailable.filter((p) => featuredIds.includes(p.id));
    const preferInfinite =
      finiteAvailable.length === 0 || (s.wave >= 8 && Math.random() < 0.35);

    if (preferInfinite && infinitePool.length > 0) {
      const p = pickRandom(infinitePool);
      const curStacks = s.passives[p.id] ?? 0;
      options.push({
        id: nextUid('draft'),
        kind: 'passive',
        passiveId: p.id,
        title: p.name,
        subtitle: curStacks > 0 ? `无极秘印（已叠 ×${curStacks}）` : '无极秘印 · 无限叠加',
        description: p.description,
        accent: p.accent,
      });
    } else if (finiteAvailable.length > 0) {
      const pPool =
        featuredAvailable.length > 0 && Math.random() < 0.65
          ? featuredAvailable
          : finiteAvailable;
      const p = pickRandom(pPool);
      const curStacks = s.passives[p.id] ?? 0;
      const isRelic = featuredIds.includes(p.id);
      options.push({
        id: nextUid('draft'),
        kind: 'passive',
        passiveId: p.id,
        title: p.name,
        subtitle: `${isRelic ? '阵道奇遇' : '阵道真言'} (${curStacks}/${p.maxStacks})`,
        description: p.description,
        accent: p.accent,
      });
    } else {
      const altDef = pickRandom(SPIRIT_DEFS.filter((d) => d.id !== spiritDef.id));
      options.push({
        id: nextUid('draft'),
        kind: 'spirit',
        spiritId: altDef.id,
        tier: 1,
        title: altDef.name,
        subtitle: altDef.title,
        description: altDef.description,
        accent: altDef.visual.primary,
      });
    }

    const essenceAmount = 7 + Math.floor(s.wave * 0.7);
    const healAmount = 22;
    options.push({
      id: nextUid('draft'),
      kind: 'essence',
      amount: essenceAmount,
      healAmount,
      title: `灵石锦囊 +${essenceAmount}`,
      subtitle: `兼修阵眼 +${healAmount} 血量`,
      description: `立刻获得 {+${essenceAmount}} [灵石] 招募刷新，并为 [阵眼] [回血] {+${healAmount}}。`,
      accent: PALETTE.gold,
    });

    return options;
  }

  pickDraftOption(optionId: string): boolean {
    const s = this.state;
    if (s.phase !== 'draft') return false;
    const opt = s.draftOptions.find((o) => o.id === optionId);
    if (!opt) return false;

    if (opt.kind === 'spirit') {
      const outcome = this.getDraftSpiritPlacementOutcome(opt.spiritId, opt.tier);
      const def = SPIRIT_MAP[opt.spiritId];
      if (outcome === 'merge') {
        this.mergeDirectIncoming(opt.spiritId, opt.tier, this.findEmptyBenchIndex() === -1);
      } else if (outcome === 'bench') {
        const emptyBench = this.findEmptyBenchIndex();
        if (emptyBench !== -1) {
          s.bench[emptyBench] = this.createSpirit(opt.spiritId, opt.tier);
          if (s.autoMerge) this.performAllMerges();
        }
        this.audio.playPlace(0);
      } else {
        // Zero-loss overflow tray: NEVER drop or silently auto-sell the reward!
        s.overflowBench.push(this.createSpirit(opt.spiritId, opt.tier));
        this.audio.playPlace(1);
        this.pushSealCallout(
          0,
          -CORE_RADIUS - 32,
          `📦 ${def.name} 已存入暂存灵匣`,
          PALETTE.gold,
          14,
          1.6
        );
      }
    } else if (opt.kind === 'essence') {
      s.essence += opt.amount;
      this.healCore(opt.healAmount, false);
      this.audio.playWaveClear();
    } else if (opt.kind === 'passive') {
      this.applyPassive(opt.passiveId);
      this.audio.playMerge(2);
    }

    s.draftOptions = [];
    s.wave += 1;
    s.phase = 'prep';
    this.refreshShopOffers(false);
    this.recomputeSynergies(false);
    this.syncShieldArcs();
    this.syncPhoenixOrbiters(0);
    this.bumpUi();
    return true;
  }

  private applyPassive(id: PassiveId): void {
    const s = this.state;
    const def = PASSIVE_DEFS[id];
    const current = s.passives[id] ?? 0;
    if (current >= def.maxStacks) return;
    s.passives[id] = current + 1;

    if (id === 'core_fortify') {
      s.coreMaxHp += 30;
      this.healCore(35, false);
      this.grantCoreShield(20, false);
    } else if (id === 'endless_core') {
      s.coreMaxHp += 30;
      this.healCore(40, false);
      this.grantCoreShield(25, false);
    } else if (id === 'endless_fortune') {
      s.essence += 10;
    } else if (id === 'shop_expand') {
      s.essence += 3;
      this.topUpShopOffers();
    }
  }

  private countActiveSynergies(): number {
    const syn = this.state.synergy;
    let count = syn.immortalFormations.length;
    for (const k of Object.keys(syn.schools) as Array<keyof typeof syn.schools>) {
      if (syn.schools[k].tier >= 2) count += 1;
    }
    for (const k of Object.keys(syn.roles) as Array<keyof typeof syn.roles>) {
      if (syn.roles[k].tier >= 2) count += 1;
    }
    for (const k of Object.keys(syn.geo) as Array<keyof typeof syn.geo>) {
      if (syn.geo[k].tier >= 1) count += 1;
    }
    return count;
  }

  private trackPeakSynergies(): void {
    if (this.state.mode !== 'play') return;
    const active = this.countActiveSynergies();
    if (active > this.state.peakSynergies) {
      this.state.peakSynergies = active;
    }
  }

  private settleCurrentRun(victory: boolean): void {
    const s = this.state;
    if (s.runSettled) return;
    s.runSettled = true;
    this.trackPeakSynergies();
    this.stashedRun = null;

    const wavesCleared = victory ? s.wave : Math.max(0, s.wave - 1);
    const daoEarned = calculateRunDaoReward({
      waveReached: s.wave,
      wavesCleared,
      totalKills: s.totalKills,
      elitesSlain: s.elitesSlain,
      peakSynergies: s.peakSynergies,
      victory,
    });

    const isNewRecord = s.wave > this.meta.highestWave;
    this.meta.daoEssence += daoEarned;
    this.meta.totalEarnedDao += daoEarned;
    this.meta.totalRuns += 1;
    if (victory) this.meta.totalVictories += 1;
    if (isNewRecord) this.meta.highestWave = s.wave;
    saveMetaProfile(this.meta);

    s.lastRunSummary = {
      victory,
      waveReached: s.wave,
      wavesCleared,
      totalKills: s.totalKills,
      elitesSlain: s.elitesSlain,
      peakSynergies: s.peakSynergies,
      daoEarned,
      isNewRecord,
    };

    // Snapshot the full 3-ring 18-slot formation and record into Top 50 Leaderboard
    const snapshotRings = s.rings.map((ring) => ({
      index: ring.index,
      dir: ring.dir,
      slots: ring.slots.map((sp) => (sp ? { defId: sp.defId, tier: sp.tier } : null)),
    })) as [SnapshotRingState, SnapshotRingState, SnapshotRingState];

    const geoBadgeLabel: Record<1 | 2 | 3, string> = { 1: '小阵', 2: '大阵', 3: '满阵' };
    const activeGeoNames: string[] = [];
    for (const imm of s.synergy.immortalFormations) {
      const gradeChar = FORMATION_GRADE_LABEL[imm.grade];
      activeGeoNames.push(`★${gradeChar}阵·${imm.shortName}`);
    }
    for (const geoId of GEO_FORMATION_ORDER) {
      const g = s.synergy.geo[geoId];
      if (g.tier >= 1) {
        activeGeoNames.push(
          `${GEO_FORMATION_DEFS[geoId].name}·${geoBadgeLabel[g.tier as 1 | 2 | 3]}`
        );
      }
    }

    const tierCircle: Record<2 | 3 | 4 | 5, string> = { 2: '②', 3: '③', 4: '④', 5: '⑤' };
    const activeTraitNames: string[] = [];
    for (const schoolId of SCHOOL_ORDER) {
      const st = s.synergy.schools[schoolId];
      if (st.tier >= 2) {
        activeTraitNames.push(
          `${SCHOOL_SET_DEFS[schoolId].name}${tierCircle[st.tier as 2 | 3 | 4 | 5]}`
        );
      }
    }
    for (const roleId of ROLE_ORDER) {
      const rt = s.synergy.roles[roleId];
      if (rt.tier >= 2) {
        activeTraitNames.push(
          `${ROLE_SET_DEFS[roleId].name}${tierCircle[rt.tier as 2 | 3 | 4 | 5]}`
        );
      }
    }

    const passivesList = (Object.entries(s.passives) as Array<[PassiveId, number]>)
      .filter(([, stacks]) => stacks > 0)
      .map(([id, stacks]) => ({
        id,
        name: PASSIVE_DEFS[id].name,
        stacks,
      }));

    const payload = {
      wave: s.wave,
      durationSec: Math.max(0, Math.round(s.runElapsedSec)),
      totalKills: s.totalKills,
      peakSynergies: s.peakSynergies,
      daoEarned: daoEarned + s.bossDaoBonus,
      activeGeoNames,
      activeTraitNames,
      passives: passivesList,
      rings: snapshotRings,
      victory,
    };

    const board = recordLeaderboardRun(payload);
    const matched = board.find(
      (item) =>
        item.wave === payload.wave &&
        item.totalKills === payload.totalKills &&
        item.durationSec === payload.durationSec &&
        item.daoEarned === payload.daoEarned
    );
    const fallbackEntry: LeaderboardRunEntry = {
      ...payload,
      id: `run_local_${Date.now()}`,
      timestamp: Date.now(),
    };
    s.lastLeaderboardEntry = matched ?? fallbackEntry;
  }

  canCastThunderStrike(): boolean {
    const s = this.state;
    return s.mode === 'play' && s.phase === 'combat' && !s.paused && s.thunderCooldown <= 0;
  }

  private pickAutoThunderTarget(): { x: number; y: number } {
    const enemies = this.state.enemies.filter((e) => e.hp > 0);
    if (enemies.length === 0) {
      return { x: 0, y: -120 };
    }
    let best = enemies[0];
    let bestScore = -1;
    for (const cand of enemies) {
      let neighbors = 0;
      for (const other of enemies) {
        if (Math.hypot(other.x - cand.x, other.y - cand.y) <= 105) {
          neighbors += other.kind === 'boss' ? 3 : other.kind === 'ward' ? 1.8 : 1;
        }
      }
      const dist = Math.hypot(cand.x, cand.y);
      const urgency = Math.max(0.4, 1.8 - dist / WORLD_RADIUS);
      const score = neighbors * urgency;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return { x: best.x, y: best.y };
  }

  castThunderStrike(worldX?: number, worldY?: number): boolean {
    if (!this.canCastThunderStrike()) return false;
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);

    const target =
      worldX !== undefined && worldY !== undefined
        ? {
            x: clamp(worldX, -WORLD_RADIUS, WORLD_RADIUS),
            y: clamp(worldY, -WORLD_RADIUS, WORLD_RADIUS),
          }
        : this.pickAutoThunderTarget();

    s.thunderMaxCooldown = this.getEffectiveThunderMaxCooldown();
    s.thunderCooldown = s.thunderMaxCooldown;
    s.thunderFlash = 1.0;
    s.screenShake = Math.max(s.screenShake, 7.5);
    this.audio.playThunderStrike();

    const radius = bonuses.thunderRadius;
    const damage = (58 + s.wave * 11) * bonuses.thunderDamageMult;

    this.applyThunderImpact(target.x, target.y, radius, damage, true);

    for (const ring of s.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        if (!sp) return;
        const pos = getSlotPosition(ring, slotIdx);
        if (Math.hypot(pos.x - target.x, pos.y - target.y) <= radius + 68) {
          sp.cooldown *= 0.55;
          sp.castFlash = Math.max(sp.castFlash, 0.85);
        }
      });
    }

    const chainStacks = s.passives.thunder_chain ?? 0;
    if (chainStacks > 0) {
      const chainCount = chainStacks * 2;
      const candidates = s.enemies
        .filter((e) => e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) > 26)
        .sort(
          (a, b) =>
            Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)
        );
      for (let i = 0; i < Math.min(chainCount, candidates.length); i++) {
        const sub = candidates[i];
        s.bolts.push({
          points: this.buildJaggedPath(target.x, target.y, sub.x, sub.y, 5),
          color: PALETTE.violet,
          life: 0.42,
          maxLife: 0.42,
          width: 2.8,
        });
        this.applyThunderImpact(sub.x, sub.y, radius * 0.62, damage * 0.56, false);
      }
    }

    this.bumpUi();
    return true;
  }

  private applyThunderImpact(
    tx: number,
    ty: number,
    radius: number,
    damage: number,
    primary: boolean
  ): void {
    const s = this.state;

    const skyY = ty - (primary ? 260 : 170);
    s.bolts.push({
      points: this.buildJaggedPath(tx + (Math.random() - 0.5) * 32, skyY, tx, ty, 6),
      color: PALETTE.gold,
      life: primary ? 0.52 : 0.36,
      maxLife: primary ? 0.52 : 0.36,
      width: primary ? 5.2 : 3.0,
    });
    if (primary) {
      s.bolts.push({
        points: this.buildJaggedPath(tx + (Math.random() - 0.5) * 24, skyY + 12, tx, ty, 5),
        color: PALETTE.paperWhite,
        life: 0.42,
        maxLife: 0.42,
        width: 2.2,
      });
      s.bolts.push({
        points: this.buildJaggedPath(0, 0, tx, ty, 5),
        color: PALETTE.celadon,
        life: 0.44,
        maxLife: 0.44,
        width: 2.8,
      });
    }

    s.ripples.push({
      x: tx,
      y: ty,
      radius: 12,
      maxRadius: radius,
      color: primary ? PALETTE.gold : PALETTE.violet,
      life: primary ? 0.58 : 0.42,
      maxLife: primary ? 0.58 : 0.42,
      style: 'thunder',
      sides: 6,
    });
    this.spawnBurstParticles(tx, ty, PALETTE.gold, primary ? 18 : 9);
    this.spawnBurstParticles(tx, ty, PALETTE.celadon, primary ? 10 : 5);

    let hits = 0;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const dist = Math.hypot(e.x - tx, e.y - ty);
      if (dist <= radius + e.radius) {
        this.damageEnemy(e, damage, undefined, 'thunder');
        this.applyVuln(e, 2.8, 1.3);
        e.shockTimer = Math.max(e.shockTimer, 2.4);
        this.pushEnemyOutward(e, e.kind === 'boss' ? 18 : 48, 0.65);
        hits += 1;
      }
    }

    if (primary) {
      this.pushSealCallout(
        tx,
        ty - 24,
        hits > 0 ? `天雷落阵 · 破 ${hits}` : '天雷落阵！',
        PALETTE.gold,
        15,
        1.05
      );
    }
  }

  continueEndless(): void {
    const s = this.state;
    if (s.phase !== 'victory') return;
    s.endless = true;
    s.runSettled = false;
    s.phase = 'draft';
    s.draftOptions = this.generateDraftOptions();
    this.audio.playWaveClear();
    this.bumpUi();
  }

  abandonAndSettleRun(): void {
    const s = this.state;
    if (s.mode !== 'play') return;
    if (s.phase === 'victory' || s.phase === 'defeat') return;
    s.phase = 'defeat';
    s.projectiles = [];
    s.bolts = [];
    this.settleCurrentRun(false);
    this.audio.playCoreHit();
    this.bumpUi();
  }

  // ==================== Core Helpers (Shield, Heal, Debuffs, Knockback) ====================

  private getShieldHealMultiplier(): number {
    const s = this.state;
    let mult = 1;
    const woodTier = s.synergy.schools.wood.tier;
    if (woodTier >= 5) mult += 0.5;
    else if (woodTier >= 2) mult += 0.25;

    const guardTier = s.synergy.roles.guard.tier;
    if (guardTier >= 5) mult += 0.45;
    else if (guardTier >= 2) mult += 0.18;

    if (this.hasFormation('grand_complete')) mult += 0.5;
    if (this.hasFormation('taiji_flame')) mult += 0.4;
    if (this.hasFormation('di_yin_frost_thunder')) mult += 0.25;

    return mult;
  }

  private getMaxCoreShield(): number {
    const base = 85;
    const guardBonus = this.state.synergy.roles.guard.tier >= 2 ? 25 : 0;
    const woodBonus = this.state.synergy.schools.wood.tier >= 4 ? 20 : 0;
    return base + guardBonus + woodBonus;
  }

  private grantCoreShield(rawAmount: number, triggerWoodThorns = true): void {
    const s = this.state;
    const amount = rawAmount * this.getShieldHealMultiplier();
    const cap = this.getMaxCoreShield();
    const before = s.coreShield;
    const next = before + amount;
    if (next > cap) {
      const overflow = next - cap;
      s.coreShield = cap;
      // 青木④ 枯荣化脉: 溢出护盾转化为回血
      if (s.synergy.schools.wood.tier >= 4 && overflow > 0.5) {
        s.coreHp = Math.min(s.coreMaxHp, s.coreHp + overflow * 0.45);
        s.coreHealFlash = Math.max(s.coreHealFlash, 0.45);
      }
    } else {
      s.coreShield = next;
    }

    if (triggerWoodThorns && amount >= 2) {
      this.tryTriggerWoodThorns();
    }
  }

  private healCore(rawAmount: number, triggerWoodThorns = true): void {
    const s = this.state;
    const amount = rawAmount * this.getShieldHealMultiplier();
    if (s.coreHp < s.coreMaxHp) {
      s.coreHp = Math.min(s.coreMaxHp, s.coreHp + amount);
      s.coreHealFlash = Math.max(s.coreHealFlash, 0.55);
    }
    if (triggerWoodThorns && amount >= 1.5) {
      this.tryTriggerWoodThorns();
    }
  }

  private tryTriggerWoodThorns(): void {
    const s = this.state;
    if (s.synergy.schools.wood.tier < 3) return;
    if (this.woodThornCooldown > 0 || s.enemies.length === 0) return;
    this.woodThornCooldown = 0.48;

    const dmg = 16 * (1 + s.wave * 0.12) * s.synergy.triAmpMultiplier;
    const targets = s.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
      .slice(0, 2);

    for (const target of targets) {
      const a = Math.atan2(target.y, target.x);
      const speed = 330;
      this.spawnProjectile({
        kind: 'lotus_petal',
        sourceSpiritId: 'synergy',
        x: Math.cos(a) * CORE_RADIUS,
        y: Math.sin(a) * CORE_RADIUS,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        speed,
        damage: dmg,
        radius: 6.5,
        color: '#3f8c66',
        secondaryColor: '#9ad0a4',
        life: 1.4,
        pierce: 0,
        targetId: target.id,
        turnRate: 5.5,
        aoeRadius: 0,
        angle: a,
        spin: 4,
      });
    }
  }

  private getDebuffDurationMult(isFrost = false): number {
    const s = this.state;
    let m = 1;
    if (s.synergy.roles.control.tier >= 2) m += 0.2;
    if (isFrost && s.synergy.schools.frost.tier >= 2) m += 0.35;
    if (isFrost && this.hasFormation('di_yin_frost_thunder')) m += 0.45;
    return m;
  }

  private applySlow(e: EnemyEntity, baseDur: number, factor: number, isFrost = true): void {
    const dur = baseDur * this.getDebuffDurationMult(isFrost);
    e.slowTimer = Math.max(e.slowTimer, dur);
    e.slowFactor = Math.min(e.slowFactor, factor);
  }

  private applyVuln(e: EnemyEntity, baseDur: number, amp: number): void {
    const dur = baseDur * this.getDebuffDurationMult(false);
    e.vulnTimer = Math.max(e.vulnTimer, dur);
    e.vulnAmp = Math.max(e.vulnAmp, amp);
  }

  private applyBurn(e: EnemyEntity, baseDur: number, baseDps: number): void {
    const s = this.state;
    const dur = baseDur * this.getDebuffDurationMult(false);
    const flameTier = s.synergy.schools.flame.tier;
    const dps = baseDps * (flameTier >= 4 ? 2.0 : 1.0);
    e.burnTimer = Math.max(e.burnTimer, dur);
    e.burnDps = Math.max(e.burnDps, dps);
  }

  private applyPoison(
    e: EnemyEntity,
    stacksToAdd: number,
    baseDpsPerStack: number,
    baseDur: number,
    tier: SpiritTier
  ): void {
    const s = this.state;
    const woodTier = s.synergy.schools.wood.tier;
    const maxStacks = (tier === 1 ? 4 : tier === 2 ? 5 : 6) + (woodTier >= 4 ? 2 : 0);
    const dpsBoost = woodTier >= 2 ? 1.25 : 1.0;
    const shredPerStack = (tier === 1 ? 1.4 : tier === 2 ? 2.1 : 3.0) * (woodTier >= 4 ? 2.0 : 1.0);

    e.poisonStacks = Math.min(maxStacks, e.poisonStacks + stacksToAdd);
    e.poisonTimer = Math.max(e.poisonTimer, baseDur * this.getDebuffDurationMult(false));
    e.poisonDps = Math.max(e.poisonDps, baseDpsPerStack * dpsBoost);
    e.armorShred = Math.max(e.armorShred, e.poisonStacks * shredPerStack);
  }

  private pushEnemyOutward(e: EnemyEntity, strength: number, resistScale = 1): void {
    const d = Math.hypot(e.x, e.y) || 1;
    const controlBossReduction =
      e.kind === 'boss' && this.state.synergy.roles.control.tier >= 5 ? 0.6 : 1;
    const resist = clamp(e.knockbackResist * resistScale * controlBossReduction, 0, 0.92);
    const push = strength * (1 - resist);
    e.x += (e.x / d) * push;
    e.y += (e.y / d) * push;
  }

  private maybeLeaveControlInkZone(x: number, y: number): void {
    const s = this.state;
    if (s.synergy.roles.control.tier < 4) return;
    if (Math.random() > 0.25) return;
    s.ripples.push({
      x,
      y,
      radius: 10,
      maxRadius: 72,
      color: PALETTE.frost,
      life: 0.6,
      maxLife: 0.6,
      style: 'frost',
      sides: 6,
    });
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= 72 + e.radius) {
        this.applySlow(e, 1.8, 0.58, true);
      }
    }
  }

  private findSpiritSlotPosition(uid: string): {
    x: number;
    y: number;
    angle: number;
    ring: RingIndex;
    slot: number;
    spirit: SpiritInstance;
  } | null {
    for (const ring of this.state.rings) {
      for (let i = 0; i < ring.slots.length; i++) {
        const sp = ring.slots[i];
        if (sp && sp.uid === uid) {
          const pos = getSlotPosition(ring, i);
          return { ...pos, ring: ring.index, slot: i, spirit: sp };
        }
      }
    }
    return null;
  }

  // ==================== Main Simulation Step ====================

  step(rawDt: number): void {
    const s = this.state;
    const clampedDt = Math.min(0.05, Math.max(0, rawDt));
    if (s.paused) return;

    // Crisp micro-hitstop freeze-frame (keeps subtle spark glow alive while freezing combat)
    if (s.hitstopTimer > 0) {
      s.hitstopTimer = Math.max(0, s.hitstopTimer - clampedDt);
      s.screenShake = Math.max(0, s.screenShake - clampedDt * 24);
      s.coreHitFlash = Math.max(0, s.coreHitFlash - clampedDt * 2.4);
      s.thunderFlash = Math.max(0, s.thunderFlash - clampedDt * 2.2);
      s.essenceGainFlash = Math.max(0, s.essenceGainFlash - clampedDt * 2.4);
      this.stepVfx(clampedDt * 0.25);
      return;
    }

    const dt = clampedDt * (s.phase === 'combat' || s.mode === 'gallery' ? s.speedMultiplier : 1);
    s.time += dt;

    s.coreHitFlash = Math.max(0, s.coreHitFlash - clampedDt * 2.8);
    s.coreHealFlash = Math.max(0, s.coreHealFlash - clampedDt * 2.2);
    s.thunderFlash = Math.max(0, s.thunderFlash - clampedDt * 2.4);
    s.essenceGainFlash = Math.max(0, s.essenceGainFlash - clampedDt * 2.8);
    s.screenShake = Math.max(0, s.screenShake - clampedDt * 38);
    this.grandSpotlightTimer = Math.max(0, this.grandSpotlightTimer - clampedDt);
    for (let r = 0; r < 3; r++) {
      this.ringFlipFlash[r] = Math.max(0, this.ringFlipFlash[r] - clampedDt);
    }

    if (s.killStreak > 0) {
      s.killStreakTimer -= dt;
      if (s.killStreakTimer <= 0) {
        s.killStreak = 0;
        s.killStreakTimer = 0;
      }
    }

    if (s.mode === 'title') {
      for (const ring of s.rings) {
        const cfg = RING_CONFIGS[ring.index];
        ring.angle = (ring.angle + cfg.baseSpeed * ring.dir * 0.48 * clampedDt + TAU) % TAU;
      }
      this.recomputeSynergies(false);
      this.syncShieldArcs();
      this.syncPhoenixOrbiters(clampedDt * 0.5);
      this.stepVfx(clampedDt);
      return;
    }

    const bonuses = computeMetaBonuses(this.meta);
    const isLive = s.mode === 'gallery' || s.phase === 'combat';

    if (isLive) {
      if (s.mode === 'play' && s.phase === 'combat') {
        s.runElapsedSec += dt;
      }
      if (s.mode === 'play' && s.thunderCooldown > 0) {
        s.thunderCooldown = Math.max(0, s.thunderCooldown - dt);
      }
      const hasteRot =
        (1 + (s.passives.haste_all ?? 0) * 0.08) *
        (s.mode === 'play' ? bonuses.ringSpeedMult : 1);
      for (const ring of s.rings) {
        const cfg = RING_CONFIGS[ring.index];
        ring.angle = (ring.angle + cfg.baseSpeed * ring.dir * hasteRot * dt + TAU) % TAU;
      }
    }

    this.recomputeSynergies(false);
    this.trackPeakSynergies();
    this.syncShieldArcs();

    for (const ring of s.rings) {
      for (const sp of ring.slots) {
        if (sp && sp.castFlash > 0) {
          sp.castFlash = Math.max(0, sp.castFlash - dt * 2.6);
        }
      }
    }

    if (isLive) {
      this.taijiChargeTimer = Math.max(0, this.taijiChargeTimer - dt);
      this.woodThornCooldown = Math.max(0, this.woodThornCooldown - dt);
      this.guardReflectCooldown = Math.max(0, this.guardReflectCooldown - dt);
      s.schoolTimers.guardBreakCooldown = Math.max(0, s.schoolTimers.guardBreakCooldown - dt);

      for (const [uid, cd] of this.pillarRetaliateCooldowns.entries()) {
        if (cd - dt <= 0) this.pillarRetaliateCooldowns.delete(uid);
        else this.pillarRetaliateCooldowns.set(uid, cd - dt);
      }

      this.stepSpawning(dt);
      this.syncPhoenixOrbiters(dt);
      this.stepSpirits(dt);
      this.stepSynergyEffects(dt);
      this.stepSchoolAndRoleEffects(dt);
      this.stepImmortalFormationSpells(dt);
      this.stepDelayedEchoes(dt);
      this.stepProjectiles(dt);
      this.stepEnemies(dt);
      this.stepEssenceOrbs(dt);
      this.checkWaveCompletion();
    } else {
      this.syncPhoenixOrbiters(0);
    }

    this.stepVfx(dt);
  }

  private stepSpawning(dt: number): void {
    const s = this.state;
    if (s.mode === 'gallery') {
      if (!s.galleryTargets) return;
      s.gallerySpawnTimer -= dt;
      if (s.gallerySpawnTimer <= 0 && s.enemies.length < 18) {
        s.gallerySpawnTimer = 0.65;
        const roll = Math.random();
        const kind: EnemyKind =
          roll < 0.34
            ? 'wisp'
            : roll < 0.48
              ? 'spear'
              : roll < 0.6
                ? 'ward'
                : roll < 0.7
                  ? 'splitter'
                  : roll < 0.8
                    ? 'shielder'
                    : roll < 0.88
                      ? 'blinker'
                      : roll < 0.95
                        ? 'bomber'
                        : 'healer';
        this.spawnEnemy(kind, 2.2, 0.92);
      }
      return;
    }

    s.waveElapsed += dt;
    while (s.pendingSpawns.length > 0 && s.pendingSpawns[0].time <= s.waveElapsed) {
      const next = s.pendingSpawns.shift()!;
      this.spawnEnemy(next.kind, next.hpScale, next.speedScale, next.bossArchetype);
      s.waveSpawnedEnemies += 1;
    }
  }

  private spawnEnemy(
    kind: EnemyKind,
    hpScale: number,
    speedScale: number,
    bossArchetype?: BossArchetype,
    customPos?: { x: number; y: number; isSplitChild?: boolean; rewardOverride?: number }
  ): EnemyEntity {
    const def = ENEMY_DEFS[kind];
    const angle = Math.random() * TAU;
    const isTreasure = kind === 'treasure';
    const spawnDist = isTreasure ? WORLD_RADIUS * 0.82 : WORLD_RADIUS + 26 + Math.random() * 18;
    const maxHp = Math.max(12, Math.round(def.baseHp * hpScale));

    const resolvedArchetype: BossArchetype | undefined =
      kind === 'boss'
        ? bossArchetype ?? getWaveDef(this.state.wave).bossArchetype ?? 'seal_warden'
        : undefined;

    let maxShield = 0;
    if (def.baseShield && def.baseShield > 0) {
      maxShield = Math.max(14, Math.round(def.baseShield * hpScale));
    } else if (kind === 'boss' && resolvedArchetype === 'abyssal_sovereign') {
      maxShield = Math.round(maxHp * BOSS_ARCHETYPE_DEFS.abyssal_sovereign.baseShieldRatio);
    }

    const x = customPos ? customPos.x : Math.cos(angle) * spawnDist;
    const y = customPos ? customPos.y : Math.sin(angle) * spawnDist;

    const enemy: EnemyEntity = {
      id: nextUid('en'),
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      radius: customPos?.isSplitChild ? 7.5 : def.radius,
      speed: def.speed * speedScale,
      damage: def.damage,
      reward: customPos?.rewardOverride ?? def.reward,
      armor: def.armor,
      knockbackResist: def.knockbackResist,
      angle: Math.atan2(-y, -x),
      slowTimer: 0,
      slowFactor: 1,
      vulnTimer: 0,
      vulnAmp: 1,
      dashTimer: kind === 'spear' ? 1.4 + Math.random() * 1.1 : 2.5,
      dashActive: 0,
      chargeTimer: 0,
      abilityTimer:
        kind === 'healer'
          ? 2.0 + Math.random() * 0.8
          : kind === 'blinker'
            ? 2.2 + Math.random() * 0.9
            : kind === 'boss'
              ? 4.0
              : 0,
      hitFlash: 0,
      hitSquash: 0,
      hitDirX: 0,
      hitDirY: 0,
      bossSummonTimer: 4.5,
      bossArchetype: resolvedArchetype,
      bossPhaseTriggered: 0,
      isSplitChild: customPos?.isSplitChild,
      orbitAngle: isTreasure ? angle : undefined,
      orbitDir: isTreasure ? (Math.random() < 0.5 ? 1 : -1) : undefined,
      escapeTimer: isTreasure ? 11.5 : undefined,
      age: 0,
      poisonStacks: 0,
      poisonTimer: 0,
      poisonDps: 0,
      armorShred: 0,
      stunTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      freezeTimer: 0,
      shockTimer: 0,
    };

    if (kind === 'boss' && this.state.mode === 'play') {
      const waveDef = getWaveDef(this.state.wave);
      const bossLabel =
        resolvedArchetype ? BOSS_ARCHETYPE_DEFS[resolvedArchetype].name : waveDef.bossName ?? '墨印首领';
      this.state.screenShake = Math.max(this.state.screenShake, 6.5);
      this.pushSealCallout(0, -CORE_RADIUS - 42, `❖ 首领降临 · ${bossLabel}`, PALETTE.cinnabar, 15.5, 1.45);
    } else if (kind === 'treasure' && this.state.mode === 'play') {
      this.pushSealCallout(x * 0.72, y * 0.72 - 18, '❖ 鎏金藏宝匣现身！', PALETTE.gold, 14, 1.45);
      this.spawnBurstParticles(x, y, PALETTE.gold, 14);
    }

    this.state.enemies.push(enemy);
    return enemy;
  }

  private pushSealCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    size = 13,
    life = 1.15
  ): void {
    const s = this.state;
    const prefix = text.slice(0, 6);
    if (s.callouts.some((c) => c.kind !== 'damage' && c.text.startsWith(prefix))) {
      return;
    }
    if (s.callouts.length >= 16) {
      const dmgIdx = s.callouts.findIndex((c) => c.kind === 'damage');
      if (dmgIdx >= 0) s.callouts.splice(dmgIdx, 1);
      else s.callouts.shift();
    }
    s.callouts.push({
      x,
      y,
      vy: -22,
      text,
      color,
      life,
      maxLife: life,
      size,
      kind: 'seal',
    });
  }

  /**
   * Guard Rail 5: At most 2 active intersection callouts (`◈ `) on screen simultaneously.
   */
  private pushIntersectionCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    size = 13,
    life = 1.05
  ): void {
    const s = this.state;
    const activeCount = s.callouts.reduce(
      (acc, c) => acc + (c.text.startsWith('◈ ') ? 1 : 0),
      0
    );
    if (activeCount >= 2) return;
    this.pushSealCallout(x, y, `◈ ${text}`, color, size, life);
  }

  private pushDamageNumber(
    x: number,
    y: number,
    amount: number,
    color: string,
    isCrit = false,
    scale = 1
  ): void {
    const s = this.state;
    if (s.mode === 'title') return;
    const dmgCount = s.callouts.reduce((acc, c) => acc + (c.kind === 'damage' ? 1 : 0), 0);
    if (dmgCount >= (isCrit ? 13 : 8)) return;
    s.callouts.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - (isCrit ? 16 : 10),
      vy: isCrit ? -48 : -34,
      text: isCrit ? `${Math.round(amount)}!` : `-${Math.round(amount)}`,
      color,
      life: isCrit ? 0.78 : 0.54,
      maxLife: isCrit ? 0.78 : 0.54,
      size: isCrit ? 15.5 : amount >= 45 ? 13 : 10.5,
      kind: 'damage',
      isCrit,
      scale,
    });
  }

  private spawnEssenceOrbs(x: number, y: number, totalValue: number, orbCount: number): void {
    const s = this.state;
    if (totalValue <= 0 || s.mode !== 'play') return;
    const count = clamp(Math.round(orbCount), 1, 14);
    const baseVal = Math.floor(totalValue / count);
    let rem = totalValue - baseVal * count;

    for (let i = 0; i < count; i++) {
      if (s.essenceOrbs.length >= 64) {
        const oldest = s.essenceOrbs.shift()!;
        s.essence += oldest.value;
      }
      const val = baseVal + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      if (val <= 0) continue;

      const a = (i / count) * TAU + (Math.random() - 0.5) * 0.55;
      const spd = 75 + Math.random() * 95;
      const orb: EssenceOrb = {
        id: nextUid('orb'),
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        targetX: (Math.random() - 0.5) * 44,
        targetY: -WORLD_RADIUS * 1.06,
        value: val,
        age: 0,
        bounceDuration: 0.24 + Math.random() * 0.1,
        life: 1.65,
        maxLife: 1.65,
        color: val >= 2 ? '#e6ac32' : PALETTE.gold,
        radius: val >= 2 ? 5.6 : 4.4,
      };
      s.essenceOrbs.push(orb);
    }
  }

  private stepEssenceOrbs(dt: number): void {
    const s = this.state;
    if (s.essenceOrbs.length === 0) return;

    let collectedAny = false;
    for (let i = s.essenceOrbs.length - 1; i >= 0; i--) {
      const orb = s.essenceOrbs[i];
      orb.age += dt;
      orb.life -= dt;

      if (orb.age < orb.bounceDuration) {
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
        orb.vx *= 0.91;
        orb.vy *= 0.91;
      } else {
        const dx = orb.targetX - orb.x;
        const dy = orb.targetY - orb.y;
        const dist = Math.hypot(dx, dy) || 1;
        const flySpeed = 480 + (orb.age - orb.bounceDuration) * 620;
        orb.vx = (dx / dist) * flySpeed;
        orb.vy = (dy / dist) * flySpeed;
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;

        if (dist <= 26 || orb.life <= 0) {
          s.essence += orb.value;
          s.essenceGainFlash = 1.0;
          collectedAny = true;
          this.audio.playEssenceCollect();
          s.essenceOrbs.splice(i, 1);
          continue;
        }
      }
    }

    if (collectedAny) {
      this.bumpUi();
    }
  }

  private recordKillStreak(x: number, y: number): void {
    const s = this.state;
    if (s.mode !== 'play') return;
    s.killStreak += 1;
    s.killStreakTimer = 2.4;
    if (s.killStreak > s.waveHighlights.maxStreak) {
      s.waveHighlights.maxStreak = s.killStreak;
    }

    const k = s.killStreak;
    let label: string | null = null;
    let tier = 0;
    if (k === 5) {
      label = '五连斩！';
      tier = 1;
    } else if (k === 10) {
      label = '十连斩！';
      tier = 2;
    } else if (k === 20) {
      label = '廿连破阵！';
      tier = 3;
    } else if (k === 35) {
      label = '三十五连斩！';
      tier = 4;
    } else if (k === 50) {
      label = '五十无双！';
      tier = 5;
    } else if (k > 50 && k % 25 === 0) {
      label = `${k} 连无双！`;
      tier = 5;
    }

    if (label) {
      const col = tier >= 4 ? PALETTE.cinnabar : tier >= 2 ? PALETTE.gold : PALETTE.celadon;
      this.pushSealCallout(
        clamp(x, -WORLD_RADIUS * 0.65, WORLD_RADIUS * 0.65),
        clamp(y - 26, -WORLD_RADIUS * 0.72, WORLD_RADIUS * 0.65),
        `✦ ${label}`,
        col,
        tier >= 3 ? 16 : 14,
        1.25
      );
      this.audio.playKillStreak(tier);
    }
  }

  // ==================== Orbital Arcs & Phoenix Orbiters ====================

  private syncShieldArcs(): void {
    const s = this.state;
    const prevPrismFlash = new Map<string, number>();
    for (const pa of s.prismArcs) {
      prevPrismFlash.set(pa.ownerUid, pa.flash);
    }
    const prevBambooHp = new Map<string, { hp: number; pulse: number }>();
    for (const ba of s.bambooArcs) {
      prevBambooHp.set(ba.ownerUid, { hp: ba.hp, pulse: ba.pulse });
    }

    const shieldArcs: GameState['shieldArcs'] = [];
    const prismArcs: PrismArc[] = [];
    const bambooArcs: BambooArc[] = [];

    for (const ring of s.rings) {
      const r = getRingRadius(ring.index);
      ring.slots.forEach((sp, slot) => {
        if (!sp) return;
        const pos = getSlotPosition(ring, slot);

        if (sp.defId === 'aegis_seal') {
          const span = sp.tier === 1 ? 0.56 : sp.tier === 2 ? 0.8 : 1.06;
          shieldArcs.push({
            ring: ring.index,
            slot,
            angle: pos.angle,
            radius: r + 24,
            arcSpan: span,
            damage: 22 * getTierPowerScale(sp.tier) * (s.synergy.flameGuardActive ? 1.38 : 1),
            color: SPIRIT_MAP.aegis_seal.visual.primary,
            tier: sp.tier,
            pulse: sp.castFlash,
            flaming: s.synergy.flameGuardActive,
          });
        } else if (sp.defId === 'frost_prism') {
          const span = sp.tier === 1 ? 0.62 : sp.tier === 2 ? 0.84 : 1.1;
          prismArcs.push({
            ownerUid: sp.uid,
            ring: ring.index,
            slot,
            angle: pos.angle,
            radius: r + 28,
            arcSpan: span,
            tier: sp.tier,
            flash: Math.max(0, (prevPrismFlash.get(sp.uid) ?? 0) - 0.04),
          });
        } else if (sp.defId === 'bamboo_ward') {
          const span = sp.tier === 1 ? 0.62 : sp.tier === 2 ? 0.86 : 1.12;
          const maxHp = Math.round(60 * getTierPowerScale(sp.tier));
          const prev = prevBambooHp.get(sp.uid);
          bambooArcs.push({
            ownerUid: sp.uid,
            ring: ring.index,
            slot,
            angle: pos.angle,
            radius: r + 22,
            arcSpan: span,
            tier: sp.tier,
            hp: prev ? Math.min(maxHp, prev.hp) : maxHp,
            maxHp,
            thornsDamage:
              sp.tier === 3
                ? 28 * getTierPowerScale(sp.tier)
                : 11 * getTierPowerScale(sp.tier),
            pulse: Math.max(sp.castFlash, (prev?.pulse ?? 0) * 0.92),
          });
        }
      });
    }

    s.shieldArcs = shieldArcs;
    s.prismArcs = prismArcs;
    s.bambooArcs = bambooArcs;
  }

  private syncPhoenixOrbiters(dt: number): void {
    const s = this.state;
    const existingByKey = new Map<string, PhoenixOrbiter>();
    for (const orb of s.phoenixOrbiters) {
      existingByKey.set(orb.ownerUid, orb);
    }

    const nextOrbiters: PhoenixOrbiter[] = [];
    let bestPhoenixTier: SpiritTier | 0 = 0;

    for (const ring of s.rings) {
      const r = getRingRadius(ring.index);
      ring.slots.forEach((sp, slotIdx) => {
        if (!sp || sp.defId !== 'flame_phoenix') return;
        if (sp.tier > bestPhoenixTier) bestPhoenixTier = sp.tier;
        const pos = getSlotPosition(ring, slotIdx);
        const count = sp.tier === 3 ? 2 : 1;

        for (let copy = 0; copy < count; copy++) {
          const key = copy === 0 ? sp.uid : `${sp.uid}#2`;
          const prev = existingByKey.get(key);
          const orb: PhoenixOrbiter = prev
            ? { ...prev, ring: ring.index, radius: r, tier: sp.tier }
            : {
                ownerUid: key,
                ring: ring.index,
                angle: pos.angle + copy * Math.PI,
                radius: r,
                tier: sp.tier,
                trail: [],
                nirvanaCooldown: 0,
                hasteTickMap: {},
              };

          if (dt > 0) {
            const angularStep = 1.55 * dt;
            orb.angle = (orb.angle - ring.dir * angularStep + TAU) % TAU;
            const ox = Math.cos(orb.angle) * orb.radius;
            const oy = Math.sin(orb.angle) * orb.radius;

            const lastPt = orb.trail[orb.trail.length - 1];
            if (!lastPt || Math.hypot(ox - lastPt.x, oy - lastPt.y) > 7) {
              orb.trail.push({ x: ox, y: oy });
              if (orb.trail.length > 14) orb.trail.shift();
            }

            // Decay friend-haste ICD map
            for (const fUid of Object.keys(orb.hasteTickMap)) {
              orb.hasteTickMap[fUid] -= dt;
              if (orb.hasteTickMap[fUid] <= 0) {
                delete orb.hasteTickMap[fUid];
              }
            }

            // Sweeping past same-ring friendly spirits reduces their cooldown
            const cdReduction = sp.tier === 1 ? 0.25 : sp.tier === 2 ? 0.4 : 0.6;
            ring.slots.forEach((ally, allyIdx) => {
              if (!ally || ally.uid === sp.uid) return;
              if (orb.hasteTickMap[ally.uid]) return;
              const allyAngle = getSlotAngle(ring, allyIdx);
              if (angleDiff(orb.angle, allyAngle) <= 0.2) {
                ally.cooldown = Math.max(0.05, ally.cooldown - cdReduction);
                ally.castFlash = Math.max(ally.castFlash, 0.55);
                orb.hasteTickMap[ally.uid] = 1.35;
              }
            });

            // Burn enemies along phoenix flight path
            const burnRadius = 36 + sp.tier * 8;
            const burnTickDmg = 24 * getTierPowerScale(sp.tier) * dt * 2.2;
            for (const e of s.enemies) {
              if (e.hp <= 0) continue;
              if (Math.hypot(e.x - ox, e.y - oy) <= burnRadius + e.radius) {
                this.damageEnemy(e, burnTickDmg, sp, 'flame');
                this.applyBurn(e, 3.0, 10 * getTierPowerScale(sp.tier));
                if (Math.random() < 0.28) {
                  this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 2);
                }
              }
            }

            // Every half revolution: grant shield (+ T2/T3 homing phoenix feather)
            const prevLap = this.phoenixLapProgress.get(key) ?? 0;
            const nextLap = prevLap + angularStep;
            if (nextLap >= Math.PI) {
              this.phoenixLapProgress.set(key, nextLap - Math.PI);
              this.grantCoreShield(sp.tier === 1 ? 4 : sp.tier === 2 ? 7 : 12, true);
              if (sp.tier >= 2 && s.enemies.length > 0) {
                const target = this.findNearestEnemy(ox, oy, 380);
                if (target) {
                  const a = Math.atan2(target.y - oy, target.x - ox);
                  const speed = 320;
                  this.spawnProjectile({
                    kind: 'phoenix_feather',
                    sourceSpiritId: 'flame_phoenix',
                    sourceSpiritUid: sp.uid,
                    x: ox,
                    y: oy,
                    vx: Math.cos(a) * speed,
                    vy: Math.sin(a) * speed,
                    speed,
                    damage: 24 * getTierPowerScale(sp.tier),
                    radius: 8,
                    color: '#d4482f',
                    secondaryColor: '#f2b84b',
                    life: 1.55,
                    pierce: sp.tier === 3 ? 2 : 1,
                    targetId: target.id,
                    turnRate: 5.0,
                    aoeRadius: 34,
                    angle: a,
                    spin: 0,
                  });
                }
              }
            } else {
              this.phoenixLapProgress.set(key, nextLap);
            }
          }

          nextOrbiters.push(orb);
        }
      });
    }

    s.phoenixOrbiters = nextOrbiters;

    // 离火玄凰: 浴火涅槃 (core HP < 40%, once per wave)
    if (
      dt > 0 &&
      bestPhoenixTier > 0 &&
      s.mode === 'play' &&
      !this.phoenixWaveNirvanaUsed &&
      s.coreHp > 0 &&
      s.coreHp < s.coreMaxHp * 0.4
    ) {
      this.phoenixWaveNirvanaUsed = true;
      this.triggerPhoenixNirvana(bestPhoenixTier as SpiritTier);
    }
  }

  private triggerPhoenixNirvana(tier: SpiritTier): void {
    const s = this.state;
    const heal = 18 + tier * 8;
    this.healCore(heal, true);
    this.grantCoreShield(20 + tier * 6, false);
    s.screenShake = Math.max(s.screenShake, 8);
    this.audio.playGrandConjunction('crimson_meteor_fall');
    this.pushSealCallout(0, -CORE_RADIUS - 38, '❖ 离火涅槃 · 浴火清场', '#d4482f', 15.5, 1.5);

    s.ripples.push({
      x: 0,
      y: 0,
      radius: CORE_RADIUS,
      maxRadius: WORLD_RADIUS + 20,
      color: '#d4482f',
      life: 0.9,
      maxLife: 0.9,
      style: 'flame',
    });
    this.spawnBurstParticles(0, 0, '#f2b84b', 28);

    const dmg = (90 + s.wave * 18) * getTierPowerScale(tier) * 0.7;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      this.damageEnemy(e, dmg, undefined, 'flame');
      this.applyBurn(e, 4.5, 16 * getTierPowerScale(tier));
      this.pushEnemyOutward(e, e.kind === 'boss' ? 35 : 95, 0.7);
    }
  }

  // ==================== Spirit Stepping & Casting (All 20 Spirits) ====================

  private getSynergyPowerMultiplier(): number {
    const s = this.state;
    const metaMult = s.mode === 'play' ? computeMetaBonuses(this.meta).synergyPowerMult : 1;
    const endlessMult = 1 + (s.passives.endless_synergy ?? 0) * 0.18;
    return metaMult * endlessMult;
  }

  private getGlobalDamageMultiplier(def: SpiritDef): number {
    const s = this.state;
    const bonuses = s.mode === 'play' ? computeMetaBonuses(this.meta) : null;
    let mult =
      (1 + (s.passives.crit_resonance ?? 0) * 0.18) *
      (1 + (s.passives.endless_power ?? 0) * 0.12) *
      (1 + s.synergy.baguaDmgBonus) *
      (bonuses ? bonuses.spiritDamageMult : 1);

    // 攻伐职能阶梯增伤
    if (def.role === 'offense') {
      const offTier = s.synergy.roles.offense.tier;
      if (offTier >= 5) mult *= 1.52;
      else if (offTier >= 4) mult *= 1.34;
      else if (offTier >= 3) mult *= 1.28;
      else if (offTier >= 2) mult *= 1.14;
    }

    // 护体③ 带盾蓄势: 有盾时全阵增伤 +15%
    if (s.synergy.roles.guard.tier >= 3 && s.coreShield > 0) {
      mult *= 1.15;
    }

    // 4-grade exact formation passive damage amplifiers (all stackable!)
    if (this.hasFormation('grand_complete')) mult *= 1.6;
    if (this.hasFormation('ren_yin_yang_yang')) mult *= 1.18;
    if (this.hasFormation('prism_sword_rain') && (def.school === 'sword' || def.school === 'frost')) {
      mult *= 1.35;
    }
    if (this.hasFormation('di_sword_mirror') && def.school === 'sword') {
      mult *= 1.26;
    }
    if (this.hasFormation('ren_twin_sword') && def.school === 'sword') {
      mult *= 1.18;
    }

    return mult;
  }

  private getEffectiveRange(baseRange: number): number {
    // 八卦② 六爻灵轮: 射程 +15%
    const baguaRangeMult = this.state.synergy.geo.bagua.tier >= 2 ? 1.15 : 1;
    return baseRange * baguaRangeMult;
  }

  private stepSpirits(dt: number): void {
    const s = this.state;
    const bonuses = s.mode === 'play' ? computeMetaBonuses(this.meta) : null;
    const metaHaste =
      (bonuses ? bonuses.spiritHasteBonus : 0) +
      (s.passives.endless_haste ?? 0) * 0.08 +
      (this.hasFormation('grand_complete') ? 0.35 : 0) +
      (this.hasFormation('hexagram_sword') ? 0.28 : 0) +
      (this.hasFormation('ren_flame_wing') ? 0.14 : 0);
    const taijiHasteBonus = this.taijiChargeTimer > 0 ? 0.35 : 0;

    for (const ring of s.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        if (!sp) return;
        const def = SPIRIT_MAP[sp.defId];
        const haste = computeSlotHaste(s, ring.index, slotIdx) + metaHaste + taijiHasteBonus;
        sp.maxCooldown = (def.cooldown * getTierCooldownScale(sp.tier)) / haste;
        sp.cooldown -= dt * haste;

        // 伏雷镇杵警戒圈反劈检测 (independent of main cast cooldown)
        if (sp.defId === 'thunder_pillar' && !this.pillarRetaliateCooldowns.has(sp.uid)) {
          const pos = getSlotPosition(ring, slotIdx);
          const intruder = this.findNearestEnemy(pos.x, pos.y, 138);
          if (intruder) {
            this.triggerThunderPillarRetaliation(sp, pos.x, pos.y, intruder);
          }
        }

        if (sp.cooldown > 0) return;

        const pos = getSlotPosition(ring, slotIdx);
        const power = def.basePower * getTierPowerScale(sp.tier) * this.getGlobalDamageMultiplier(def);

        const hasTarget = s.enemies.length > 0;
        const shouldFireEmptyGallery = s.mode === 'gallery' && !s.galleryTargets;
        const isSelfSupport =
          sp.defId === 'lotus_plate' ||
          sp.defId === 'aegis_seal' ||
          sp.defId === 'bamboo_ward' ||
          sp.defId === 'thunder_pillar';

        if (!hasTarget && !shouldFireEmptyGallery && !isSelfSupport) {
          sp.cooldown = 0.25;
          return;
        }

        const fired = this.castSpirit(sp, ring.index, slotIdx, pos.x, pos.y, pos.angle, power, true);
        if (fired) {
          sp.cooldown = def.cooldown * getTierCooldownScale(sp.tier);
          sp.castFlash = 1.0;

          // 灵枢③ 枢机传灵: 灵枢施法为同环左右邻位缩减 0.35s 冷却
          if (def.role === 'pivot' && s.synergy.roles.pivot.tier >= 3) {
            const n = ring.slots.length;
            for (const offset of [-1, 1]) {
              const ally = ring.slots[(slotIdx + offset + n) % n];
              if (ally) {
                ally.cooldown = Math.max(0.05, ally.cooldown - 0.35);
              }
            }
          }

          // 剑宗③ 双影御剑: 剑宗每施法 2 次追发 2 柄追踪青瓷剑影
          if (def.school === 'sword' && s.synergy.schools.sword.tier >= 3) {
            this.swordCastCounter += 1;
            if (this.swordCastCounter % 2 === 0) {
              this.spawnBonusSwordPair(pos.x, pos.y, pos.angle, power * 0.72, sp);
            }
          }
        } else {
          sp.cooldown = 0.22;
        }
      });
    }
  }

  private spawnBonusSwordPair(
    x: number,
    y: number,
    fallbackAngle: number,
    damage: number,
    source: SpiritInstance
  ): void {
    const target = this.findNearestEnemy(x, y, 420);
    const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : fallbackAngle;
    const speed = 355;
    for (const spread of [-0.22, 0.22]) {
      const a = baseAngle + spread;
      this.spawnProjectile({
        kind: 'sword',
        sourceSpiritId: 'celadon_sword',
        sourceSpiritUid: source.uid,
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        speed,
        damage,
        radius: 8,
        color: PALETTE.celadon,
        secondaryColor: PALETTE.gold,
        life: 1.5,
        pierce: 2,
        targetId: target ? target.id : null,
        turnRate: 5.5,
        aoeRadius: 0,
        angle: a,
        spin: 0,
      });
    }
  }

  private triggerThunderPillarRetaliation(
    sp: SpiritInstance,
    x: number,
    y: number,
    firstTarget: EnemyEntity | null
  ): void {
    const s = this.state;
    const icd = sp.tier === 1 ? 1.1 : sp.tier === 2 ? 0.85 : 0.65;
    this.pillarRetaliateCooldowns.set(sp.uid, icd);

    const first = firstTarget ?? this.findNearestEnemy(x, y, 270);
    if (!first) return;

    sp.castFlash = 1.0;
    const def = SPIRIT_MAP.thunder_pillar;
    const basePower =
      def.basePower *
      getTierPowerScale(sp.tier) *
      this.getGlobalDamageMultiplier(def) *
      (this.hasFormation('ren_bamboo_ward') ? 1.3 : 1);
    const thunderTier = s.synergy.schools.thunder.tier;
    const jumps = (sp.tier === 1 ? 3 : sp.tier === 2 ? 5 : 7) + (thunderTier >= 2 ? 1 : 0);
    const bounceDecay = thunderTier >= 3 ? 0.94 : 0.88;
    const stunDur = sp.tier === 1 ? 0.45 : sp.tier === 2 ? 0.62 : 0.82;

    const visited = new Set<string>();
    let curX = x;
    let curY = y;
    let curTarget: EnemyEntity | null = first;
    let dmg = basePower;

    for (let step = 0; step < jumps && curTarget; step++) {
      visited.add(curTarget.id);
      s.bolts.push({
        points: this.buildJaggedPath(curX, curY, curTarget.x, curTarget.y, 4),
        color: step === 0 ? PALETTE.gold : def.visual.primary,
        life: 0.34,
        maxLife: 0.34,
        width: Math.max(1.6, 3.0 - step * 0.25),
      });
      this.damageEnemy(curTarget, dmg, sp, 'thunder');
      curTarget.stunTimer = Math.max(curTarget.stunTimer, stunDur * (curTarget.kind === 'boss' ? 0.45 : 1));
      curTarget.shockTimer = Math.max(curTarget.shockTimer, 2.2);
      if ((s.synergy.frostThunderActive || thunderTier >= 2) && curTarget.slowTimer > 0) {
        this.triggerFrostThunderShatter(
          curTarget,
          Math.max(24, s.synergy.frostThunderPower),
          sp
        );
      }
      curX = curTarget.x;
      curY = curTarget.y;
      dmg *= bounceDecay;
      curTarget = this.findNearestEnemy(curX, curY, 165, visited);
    }

    // T3 伏雷镇杵: 附带近身震退
    if (sp.tier === 3) {
      s.ripples.push({
        x,
        y,
        radius: 14,
        maxRadius: 115,
        color: PALETTE.gold,
        life: 0.42,
        maxLife: 0.42,
        style: 'thunder',
        sides: 6,
      });
      for (const e of s.enemies) {
        if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= 115 + e.radius) {
          this.pushEnemyOutward(e, 46, 0.7);
        }
      }
    }
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxRange: number,
    exclude?: Set<string>
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const e of this.state.enemies) {
      if (e.hp <= 0) continue;
      if (exclude && exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private castSpirit(
    sp: SpiritInstance,
    ringIndex: RingIndex,
    slotIdx: number,
    x: number,
    y: number,
    slotAngle: number,
    power: number,
    allowMirror: boolean
  ): boolean {
    const s = this.state;
    const def = SPIRIT_MAP[sp.defId];
    const range = this.getEffectiveRange(def.range);
    const offenseSpeedBoost = s.synergy.roles.offense.tier >= 3 ? 0.15 : 0;
    const projSpeedScale = 1 + (s.passives.crit_resonance ?? 0) * 0.1 + offenseSpeedBoost;
    const swordPierceBonus =
      def.school === 'sword' && s.synergy.schools.sword.tier >= 2 ? 1 : 0;
    const flameAoeScale =
      def.school === 'flame' && s.synergy.schools.flame.tier >= 4 ? 1.28 : 1;

    switch (sp.defId) {
      case 'celadon_sword': {
        const target = this.findNearestEnemy(x, y, range);
        const count = sp.tier === 1 ? 1 : sp.tier === 2 ? 2 : 3;
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.26;
          const a = baseAngle + spread;
          const speed = 320 * projSpeedScale;
          this.spawnProjectile({
            kind: 'sword',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 9,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.75,
            pierce: sp.tier + swordPierceBonus,
            targetId: target ? target.id : null,
            turnRate: 4.8,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        return true;
      }

      case 'return_talisman': {
        const target = this.findNearestEnemy(x, y, range);
        const throwCount = sp.tier === 3 ? 2 : 1;
        const splitCount = sp.tier === 1 ? 2 : sp.tier === 2 ? 3 : 6;
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const speed = 290 * projSpeedScale;
        const maxDist = 205 + sp.tier * 28;
        for (let i = 0; i < throwCount; i++) {
          const a = baseAngle + (throwCount === 2 ? (i === 0 ? -0.22 : 0.22) : 0);
          this.spawnProjectile({
            kind: 'talisman',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 10,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 2.3,
            pierce: 4 + sp.tier + swordPierceBonus,
            targetId: null,
            turnRate: 0,
            aoeRadius: 0,
            angle: a,
            spin: 9,
            boomerang: {
              ownerUid: sp.uid,
              splitCount,
              returning: false,
              originX: x,
              originY: y,
              maxDist,
              traveled: 0,
            },
          });
        }
        return true;
      }

      case 'cinnabar_spring': {
        const count = sp.tier === 1 ? 6 : sp.tier === 2 ? 9 : 12;
        const speed = 225 * projSpeedScale;
        for (let i = 0; i < count; i++) {
          const a = slotAngle + (i / count) * TAU;
          this.spawnProjectile({
            kind: 'spark',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 6,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.2,
            pierce: 0,
            targetId: null,
            turnRate: 0,
            aoeRadius: 0,
            angle: a,
            spin: 5,
          });
        }
        this.spawnBurstParticles(x, y, def.visual.primary, 6);
        return true;
      }

      case 'meteor_pivot': {
        const target = this.findNearestEnemy(x, y, range);
        const count = sp.tier === 3 ? 2 : 1;
        const aim = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        for (let i = 0; i < count; i++) {
          const arcOffset = (i === 0 ? 1 : -1) * 0.65;
          const launchAngle = aim + arcOffset;
          const speed = 265 * projSpeedScale;
          const baseAoe = sp.tier === 1 ? 46 : sp.tier === 2 ? 62 : 78;
          this.spawnProjectile({
            kind: 'meteor',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(launchAngle) * speed,
            vy: Math.sin(launchAngle) * speed,
            speed,
            damage: power,
            radius: 10,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 2.0,
            pierce: 0,
            targetId: target ? target.id : null,
            turnRate: 4.2,
            aoeRadius: baseAoe * flameAoeScale,
            angle: launchAngle,
            spin: 6,
          });
        }
        return true;
      }

      case 'flame_wheel': {
        const target = this.findNearestEnemy(x, y, range);
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const count = sp.tier === 3 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i === 0 ? 0 : Math.PI * 0.16);
          const speed = 250 * projSpeedScale;
          const rad = (sp.tier === 1 ? 19 : sp.tier === 2 ? 25 : 30) * flameAoeScale;
          this.spawnProjectile({
            kind: 'crescent',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: rad,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.45,
            pierce: 4 + sp.tier * 2,
            targetId: null,
            turnRate: 0,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        return true;
      }

      case 'ink_lotus': {
        const count = sp.tier === 1 ? 2 : sp.tier === 2 ? 3 : 4;
        const used = new Set<string>();
        const speed = 295 * projSpeedScale;
        for (let i = 0; i < count; i++) {
          let target = this.findNearestEnemy(x, y, range, used);
          if (!target) target = this.findNearestEnemy(x, y, range);
          if (target) used.add(target.id);
          const a = target
            ? Math.atan2(target.y - y, target.x - x) + (i - (count - 1) / 2) * 0.14
            : slotAngle + (i - (count - 1) / 2) * 0.32;
          this.spawnProjectile({
            kind: 'lotus_petal',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 7.5,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.65,
            pierce: 0,
            targetId: target ? target.id : null,
            turnRate: 5.2,
            aoeRadius: 0,
            angle: a,
            spin: 4,
          });
        }
        return true;
      }

      case 'frost_halo': {
        const maxR = sp.tier === 1 ? 135 : sp.tier === 2 ? 170 : 210;
        const slowFactor = sp.tier === 1 ? 0.58 : sp.tier === 2 ? 0.46 : 0.36;
        const slowDur = sp.tier === 1 ? 2.4 : sp.tier === 2 ? 3.0 : 3.8;
        s.ripples.push({
          x,
          y,
          radius: 14,
          maxRadius: maxR,
          color: def.visual.primary,
          life: 0.65,
          maxLife: 0.65,
          style: 'frost',
          sides: 6,
        });
        for (const e of s.enemies) {
          const dist = Math.hypot(e.x - x, e.y - y);
          if (dist <= maxR + e.radius) {
            this.damageEnemy(e, power, sp, 'frost');
            this.applySlow(e, slowDur, slowFactor, true);
            this.maybeLeaveControlInkZone(e.x, e.y);
          }
        }
        return true;
      }

      case 'taiji_yin': {
        const maxR = sp.tier === 1 ? 155 : sp.tier === 2 ? 190 : 225;
        s.ripples.push({
          x,
          y,
          radius: maxR * 0.9,
          maxRadius: 12,
          color: def.visual.primary,
          life: 0.7,
          maxLife: 0.7,
          style: 'yin',
        });
        for (const e of s.enemies) {
          const dx = x - e.x;
          const dy = y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= maxR + e.radius && dist > 1) {
            this.damageEnemy(e, power, sp, 'normal');
            const controlRed =
              e.kind === 'boss' && s.synergy.roles.control.tier >= 5 ? 0.6 : 1;
            const pull = (32 + sp.tier * 14) * (1 - e.knockbackResist * controlRed);
            e.x += (dx / dist) * pull * 0.55;
            e.y += (dy / dist) * pull * 0.55;
            this.applySlow(e, 2.2, 0.56, false);
            this.maybeLeaveControlInkZone(e.x, e.y);
          }
        }
        return true;
      }

      case 'taiji_yang': {
        const maxR = sp.tier === 1 ? 155 : sp.tier === 2 ? 190 : 225;
        const vulnAmp = sp.tier === 1 ? 1.28 : sp.tier === 2 ? 1.42 : 1.58;
        s.ripples.push({
          x,
          y,
          radius: 14,
          maxRadius: maxR,
          color: def.visual.primary,
          life: 0.65,
          maxLife: 0.65,
          style: 'yang',
        });
        for (const e of s.enemies) {
          const dist = Math.hypot(e.x - x, e.y - y);
          if (dist <= maxR + e.radius) {
            this.damageEnemy(e, power, sp, 'normal');
            this.pushEnemyOutward(e, (40 + sp.tier * 16) * 0.55, 1);
            this.applyVuln(e, 3.4, vulnAmp);
            this.maybeLeaveControlInkZone(e.x, e.y);
          }
        }
        return true;
      }

      case 'violet_thunder': {
        const first = this.findNearestEnemy(x, y, range);
        if (!first && !(s.mode === 'gallery' && !s.galleryTargets)) return false;

        if (!first) {
          const endX = x + Math.cos(slotAngle) * 140;
          const endY = y + Math.sin(slotAngle) * 140;
          s.bolts.push({
            points: this.buildJaggedPath(x, y, endX, endY, 5),
            color: def.visual.primary,
            life: 0.34,
            maxLife: 0.34,
            width: 2.2,
          });
          return true;
        }

        const thunderTier = s.synergy.schools.thunder.tier;
        const jumps = (sp.tier === 1 ? 3 : sp.tier === 2 ? 5 : 7) + (thunderTier >= 2 ? 1 : 0);
        const decay = thunderTier >= 3 ? 0.94 : 0.88;
        const visited = new Set<string>();
        let curX = x;
        let curY = y;
        let currentTarget: EnemyEntity | null = first;
        let dmg = power;

        for (let step = 0; step < jumps && currentTarget; step++) {
          visited.add(currentTarget.id);
          s.bolts.push({
            points: this.buildJaggedPath(curX, curY, currentTarget.x, currentTarget.y, 4),
            color: def.visual.primary,
            life: 0.32,
            maxLife: 0.32,
            width: Math.max(1.5, 2.8 - step * 0.25),
          });
          this.damageEnemy(currentTarget, dmg, sp, 'thunder');
          this.spawnBurstParticles(currentTarget.x, currentTarget.y, def.visual.secondary, 4);
          if ((s.synergy.frostThunderActive || thunderTier >= 2) && currentTarget.slowTimer > 0) {
            this.triggerFrostThunderShatter(
              currentTarget,
              Math.max(24, s.synergy.frostThunderPower),
              sp
            );
          }
          curX = currentTarget.x;
          curY = currentTarget.y;
          dmg *= decay;
          currentTarget = this.findNearestEnemy(curX, curY, 155, visited);
        }
        return true;
      }

      case 'bamboo_ward': {
        const shieldGain = sp.tier === 1 ? 6 : sp.tier === 2 ? 11 : 18;
        const healGain = sp.tier === 1 ? 2 : sp.tier === 2 ? 4 : 7;
        this.grantCoreShield(shieldGain, true);
        this.healCore(healGain, false);

        // Repair bamboo fence HP
        const ba = s.bambooArcs.find((b) => b.ownerUid === sp.uid);
        if (ba) {
          ba.hp = ba.maxHp;
          ba.pulse = 1;
        }

        s.ripples.push({
          x,
          y,
          radius: 12,
          maxRadius: 68,
          color: def.visual.primary,
          life: 0.5,
          maxLife: 0.5,
          style: 'bamboo',
          sides: 6,
        });
        return true;
      }

      case 'aegis_seal': {
        const shieldGain = sp.tier === 1 ? 5 : sp.tier === 2 ? 10 : 18;
        this.grantCoreShield(shieldGain, true);
        s.ripples.push({
          x,
          y,
          radius: 12,
          maxRadius: 56,
          color: def.visual.primary,
          life: 0.45,
          maxLife: 0.45,
          style: 'triad',
          sides: 6,
        });
        return true;
      }

      case 'thunder_pillar': {
        const shieldGain = sp.tier === 1 ? 7 : sp.tier === 2 ? 13 : 21;
        this.grantCoreShield(shieldGain, true);
        s.ripples.push({
          x,
          y,
          radius: 12,
          maxRadius: 64,
          color: def.visual.primary,
          life: 0.48,
          maxLife: 0.48,
          style: 'thunder',
          sides: 4,
        });
        // Also zap nearby threat if ready
        if (!this.pillarRetaliateCooldowns.has(sp.uid) && s.enemies.length > 0) {
          const nearby = this.findNearestEnemy(x, y, range);
          if (nearby) {
            this.triggerThunderPillarRetaliation(sp, x, y, nearby);
          }
        }
        return true;
      }

      case 'lotus_plate': {
        const heal = sp.tier === 1 ? 3 : sp.tier === 2 ? 6 : 11;
        this.healCore(heal, true);
        const maxR = sp.tier === 1 ? 125 : sp.tier === 2 ? 160 : 200;
        s.ripples.push({
          x,
          y,
          radius: 12,
          maxRadius: maxR,
          color: def.visual.primary,
          life: 0.72,
          maxLife: 0.72,
          style: 'lotus',
        });
        for (const e of s.enemies) {
          if (Math.hypot(e.x - x, e.y - y) <= maxR + e.radius) {
            this.damageEnemy(e, power, sp, 'normal');
          }
        }
        return true;
      }

      case 'flame_phoenix': {
        const target = this.findNearestEnemy(x, y, range);
        const count = sp.tier;
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const speed = 315 * projSpeedScale;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i - (count - 1) / 2) * 0.24;
          this.spawnProjectile({
            kind: 'phoenix_feather',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.8,
            radius: 8,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.65,
            pierce: 1,
            targetId: target ? target.id : null,
            turnRate: 4.6,
            aoeRadius: 34 * flameAoeScale,
            angle: a,
            spin: 0,
          });
        }
        return true;
      }

      case 'star_wing': {
        const target = this.findNearestEnemy(x, y, range);
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const speed = 340 * projSpeedScale;
        for (const offset of [-0.14, 0.14]) {
          const a = baseAngle + offset;
          this.spawnProjectile({
            kind: 'feather',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 6,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.3,
            pierce: (sp.tier >= 2 ? 1 : 0) + swordPierceBonus,
            targetId: target ? target.id : null,
            turnRate: 2.5,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        return true;
      }

      case 'frost_prism': {
        const target = this.findNearestEnemy(x, y, range);
        const a = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const speed = 365 * projSpeedScale;
        this.spawnProjectile({
          kind: 'prism_beam',
          sourceSpiritId: sp.defId,
          sourceSpiritUid: sp.uid,
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          speed,
          damage: power * 1.1,
          radius: 8,
          color: def.visual.primary,
          secondaryColor: def.visual.secondary,
          life: 1.4,
          pierce: 2 + sp.tier,
          targetId: null,
          turnRate: 0,
          aoeRadius: 0,
          angle: a,
          spin: 0,
          refracted: true, // Strictly prevent self-refraction loop
        });
        return true;
      }

      case 'spirit_bell': {
        const stored = s.bellChargeMap.get(sp.uid) ?? 0;
        s.bellChargeMap.set(sp.uid, 0);
        const ratio = sp.tier === 1 ? 0.24 : sp.tier === 2 ? 0.36 : 0.5;
        const totalBurst = power + stored * ratio;
        const maxR = sp.tier === 1 ? 175 : sp.tier === 2 ? 215 : 260;

        this.triggerBellWave(x, y, maxR, totalBurst, def.visual.primary, sp);

        // T2 二段、T3 三叠连响 via frame-synced delayedEchoes
        if (sp.tier >= 2) {
          s.delayedEchoes.push({
            id: nextUid('echo'),
            delay: 0.28,
            kind: 'bell_toll',
            x,
            y,
            radius: maxR * 1.06,
            power: totalBurst * 0.62,
            color: def.visual.secondary,
            sourceUid: sp.uid,
            tier: sp.tier,
          });
        }
        if (sp.tier >= 3) {
          s.delayedEchoes.push({
            id: nextUid('echo'),
            delay: 0.56,
            kind: 'bell_toll',
            x,
            y,
            radius: maxR * 1.14,
            power: totalBurst * 0.52,
            color: PALETTE.gold,
            sourceUid: sp.uid,
            tier: sp.tier,
          });
        }
        return true;
      }

      case 'tri_instrument': {
        const target = this.findNearestEnemy(x, y, range);
        const count = sp.tier;
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const speed = 260 * projSpeedScale;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i - (count - 1) / 2) * 0.34;
          this.spawnProjectile({
            kind: 'orb',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 7,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.55,
            pierce: 1,
            targetId: target ? target.id : null,
            turnRate: 3.4,
            aoeRadius: 28,
            angle: a,
            spin: 4,
          });
        }
        return true;
      }

      case 'mirror_phantom': {
        // Strict recursion guard
        if (!allowMirror) return false;
        const ring = s.rings[ringIndex];
        const n = ring.slots.length;
        const oppIdx = (slotIdx + n / 2) % n;
        let sourceTarget = ring.slots[oppIdx];

        if (!sourceTarget || sourceTarget.defId === 'mirror_phantom') {
          // Fallback: highest-tier non-mirror spirit across the board
          let bestSp: SpiritInstance | null = null;
          let bestScore = -1;
          for (const r of s.rings) {
            for (const cand of r.slots) {
              if (!cand || cand.defId === 'mirror_phantom') continue;
              const score = cand.tier * 100 + SPIRIT_MAP[cand.defId].cost;
              if (score > bestScore) {
                bestScore = score;
                bestSp = cand;
              }
            }
          }
          sourceTarget = bestSp;
        }

        if (!sourceTarget) {
          // Solo fallback orb
          const enemy = this.findNearestEnemy(x, y, range);
          const a = enemy ? Math.atan2(enemy.y - y, enemy.x - x) : slotAngle;
          const speed = 280 * projSpeedScale;
          this.spawnProjectile({
            kind: 'orb',
            sourceSpiritId: sp.defId,
            sourceSpiritUid: sp.uid,
            x,
            y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power,
            radius: 7,
            color: def.visual.primary,
            secondaryColor: def.visual.secondary,
            life: 1.5,
            pierce: 1,
            targetId: enemy ? enemy.id : null,
            turnRate: 3.5,
            aoeRadius: 24,
            angle: a,
            spin: 5,
          });
          return true;
        }

        const primaryScale = sp.tier === 1 ? 0.7 : sp.tier === 2 ? 0.95 : 1.2;
        const targetDef = SPIRIT_MAP[sourceTarget.defId];
        const mirroredPower =
          targetDef.basePower *
          getTierPowerScale(sourceTarget.tier) *
          this.getGlobalDamageMultiplier(targetDef) *
          primaryScale;

        const virtualPrimary: SpiritInstance = {
          ...sp,
          defId: sourceTarget.defId,
          tier: sp.tier,
        };
        const didPrimary = this.castSpirit(
          virtualPrimary,
          ringIndex,
          slotIdx,
          x,
          y,
          slotAngle,
          mirroredPower,
          false
        );

        // T3 兼映同环右侧副影 (60% 威力)
        if (sp.tier === 3) {
          const rightSp = ring.slots[(slotIdx + 1) % n];
          if (rightSp && rightSp.defId !== 'mirror_phantom') {
            const rightDef = SPIRIT_MAP[rightSp.defId];
            const subPower =
              rightDef.basePower *
              getTierPowerScale(rightSp.tier) *
              this.getGlobalDamageMultiplier(rightDef) *
              0.6;
            const virtualSub: SpiritInstance = {
              ...sp,
              defId: rightSp.defId,
              tier: rightSp.tier,
            };
            this.castSpirit(virtualSub, ringIndex, slotIdx, x, y, slotAngle, subPower, false);
          }
        }

        s.ripples.push({
          x,
          y,
          radius: 10,
          maxRadius: 48,
          color: def.visual.secondary,
          life: 0.35,
          maxLife: 0.35,
          style: 'echo',
          sides: 8,
        });
        return didPrimary;
      }
    }
  }

  private triggerBellWave(
    x: number,
    y: number,
    radius: number,
    damage: number,
    color: string,
    source?: SpiritInstance
  ): void {
    const s = this.state;
    s.ripples.push({
      x,
      y,
      radius: 14,
      maxRadius: radius,
      color,
      life: 0.62,
      maxLife: 0.62,
      style: 'bell',
    });
    this.spawnBurstParticles(x, y, PALETTE.gold, 10);

    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius) {
        this.damageEnemy(e, damage, source, 'thunder');
        e.stunTimer = Math.max(e.stunTimer, e.kind === 'boss' ? 0.25 : 0.55);
        e.shockTimer = Math.max(e.shockTimer, 2.4);
      }
    }
  }

  private buildJaggedPath(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    segments: number
  ): Array<{ x: number; y: number }> {
    const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * Math.min(26, len * 0.16);
      pts.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter,
      });
    }
    pts.push({ x: x2, y: y2 });
    return pts;
  }

  // ==================== 4-Grade Exact Formation Periodic Spells (All 20 Presets, Stackable) ====================

  private getFormationSpellInterval(presetId: string): number {
    switch (presetId) {
      case 'grand_complete':
        return 2.2;
      case 'hexagram_sword':
        return 2.5;
      case 'prism_sword_rain':
      case 'fountain_meteor':
        return 2.8;
      case 'quadrant_frost_thunder':
      case 'flame_opposition':
        return 3.0;
      case 'taiji_flame':
        return 3.2;
      case 'phoenix_mirror_taiji':
      case 'di_sword_mirror':
        return 3.5;
      case 'di_four_frost_thunder':
      case 'di_yin_frost_thunder':
      case 'di_twin_phoenix':
      case 'ren_yin_yang_yang':
        return 3.6;
      case 'di_lotus_poison':
      case 'ren_twin_sword':
      case 'ren_yin_yang_yin':
        return 3.8;
      case 'ren_frost_thunder':
        return 4.0;
      case 'ren_outer_meteor':
        return 4.2;
      default:
        return 0;
    }
  }

  private fireFormationChainThunder(
    jumps: number,
    damage: number,
    color: string,
    freezeSec = 0
  ): void {
    const s = this.state;
    const alive = s.enemies.filter((e) => e.hp > 0);
    if (alive.length === 0) return;
    // Target highest-HP enemy first (focusing elites & bosses)
    alive.sort((a, b) => b.hp - a.hp);
    const visited = new Set<string>();
    let cur: EnemyEntity | null = alive[0];
    let curX = cur.x;
    let curY = cur.y - 190;
    let dmg = damage;

    for (let step = 0; step < jumps && cur; step++) {
      visited.add(cur.id);
      s.bolts.push({
        points: this.buildJaggedPath(curX, curY, cur.x, cur.y, 5),
        color,
        life: 0.42,
        maxLife: 0.42,
        width: Math.max(2.0, 4.0 - step * 0.45),
      });
      this.damageEnemy(cur, dmg, undefined, 'thunder');
      cur.shockTimer = Math.max(cur.shockTimer, 2.4);
      if (freezeSec > 0) {
        cur.freezeTimer = Math.max(
          cur.freezeTimer,
          cur.kind === 'boss' ? freezeSec * 0.4 : freezeSec
        );
        this.applySlow(cur, 3.0, 0.45, true);
      }
      this.spawnBurstParticles(cur.x, cur.y, color, 6);
      curX = cur.x;
      curY = cur.y;
      dmg *= 0.88;
      cur = this.findNearestEnemy(curX, curY, 195, visited);
    }
  }

  private stepImmortalFormationSpells(dt: number): void {
    const s = this.state;
    const formations = s.synergy.immortalFormations;
    if (formations.length === 0) return;

    const hasEnemies = s.enemies.length > 0;
    const allowEmptyGallery = s.mode === 'gallery' && !s.galleryTargets;
    const synMult = this.getSynergyPowerMultiplier();
    const waveScale = 1 + s.wave * 0.16;

    for (const f of formations) {
      const interval = this.getFormationSpellInterval(f.presetId);
      if (interval <= 0) continue;

      let rem = this.immortalTimers.get(f.presetId);
      if (rem === undefined) {
        // Stagger initial cast gently so newly stacked formations fire crisply
        rem = Math.min(1.1, interval * 0.35);
      }
      rem -= dt;
      if (rem > 0) {
        this.immortalTimers.set(f.presetId, rem);
        continue;
      }

      const isSelfSupport =
        f.presetId === 'phoenix_mirror_taiji' ||
        f.presetId === 'di_lotus_poison' ||
        f.presetId === 'ren_yin_yang_yin';
      if (!hasEnemies && !allowEmptyGallery && !isSelfSupport) {
        this.immortalTimers.set(f.presetId, 0.3);
        continue;
      }

      this.immortalTimers.set(f.presetId, interval);

      switch (f.presetId) {
        case 'prism_sword_rain': {
          const dmg = 34 * waveScale * synMult;
          for (let k = 0; k < 8; k++) {
            const a = s.time * 0.6 + (k / 8) * TAU;
            const speed = 365;
            this.spawnProjectile({
              kind: 'star_sword',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * CORE_RADIUS,
              y: Math.sin(a) * CORE_RADIUS,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 9.5,
              color: PALETTE.frost,
              secondaryColor: '#a8d6f0',
              life: 1.55,
              pierce: 4,
              targetId: null,
              turnRate: 2.2,
              aoeRadius: 0,
              angle: a,
              spin: 0,
              refracted: true,
            });
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 寒晶万剑诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'phoenix_mirror_taiji': {
          this.grantCoreShield(6, true);
          const dmg = 42 * waveScale * synMult;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: WORLD_RADIUS + 10,
            color: f.accentColor,
            life: 0.78,
            maxLife: 0.78,
            style: 'flame',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            this.damageEnemy(e, dmg, undefined, 'flame');
            this.applyBurn(e, 3.6, 14 * waveScale);
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 双凰照影诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'flame_opposition': {
          const dmg = 46 * waveScale * synMult;
          const baseA = s.rings[0].angle;
          for (let k = 0; k < 4; k++) {
            const a = baseA + (k * Math.PI) / 4;
            const x1 = -Math.cos(a) * (WORLD_RADIUS + 12);
            const y1 = -Math.sin(a) * (WORLD_RADIUS + 12);
            const x2 = Math.cos(a) * (WORLD_RADIUS + 12);
            const y2 = Math.sin(a) * (WORLD_RADIUS + 12);
            s.synergy.twoRingRays.push({
              x1,
              y1,
              x2,
              y2,
              angle: a,
              reactionId: 'flame_sword_wave',
              color: f.accentColor,
              secondaryColor: PALETTE.gold,
              life: 0.58,
              maxLife: 0.58,
              power: dmg,
            });
          }
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            this.damageEnemy(e, dmg, undefined, 'flame');
            this.applyBurn(e, 3.5, 13 * waveScale);
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 天罗火网诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'grand_complete': {
          const dmg = 64 * waveScale * synMult;
          s.screenShake = Math.max(s.screenShake, 4.2);
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: WORLD_RADIUS + 16,
            color: PALETTE.gold,
            life: 0.72,
            maxLife: 0.72,
            style: 'quadrant',
            sides: 8,
          });
          this.spawnBurstParticles(0, 0, PALETTE.gold, 16);
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            this.damageEnemy(e, dmg, undefined, 'synergy');
            this.pushEnemyOutward(e, e.kind === 'boss' ? 22 : 58, 0.7);
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 周天荡魔诀', PALETTE.gold, 14, 1.0);
          break;
        }

        case 'quadrant_frost_thunder': {
          const dmg = 54 * waveScale * synMult;
          this.fireFormationChainThunder(4, dmg, PALETTE.violet, 0);
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 冰雷天罚诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'hexagram_sword': {
          const dmg = 26 * waveScale * synMult;
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * TAU + s.rings[1].angle;
            const speed = 370;
            const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
            this.spawnProjectile({
              kind: 'star_sword',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * (CORE_RADIUS + 8),
              y: Math.sin(a) * (CORE_RADIUS + 8),
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 8.5,
              color: PALETTE.celadon,
              secondaryColor: PALETTE.gold,
              life: 1.65,
              pierce: 2,
              targetId: target ? target.id : null,
              turnRate: 5.2,
              aoeRadius: 0,
              angle: a,
              spin: 0,
            });
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 万剑归宗诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'taiji_flame': {
          const dmg = 38 * waveScale * synMult;
          const radius = 235;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: radius,
            color: PALETTE.gold,
            life: 0.65,
            maxLife: 0.65,
            style: 'flame',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x, e.y) <= radius + e.radius) {
              this.damageEnemy(e, dmg, undefined, 'flame');
              this.applyBurn(e, 3.2, 12 * waveScale);
              this.pushEnemyOutward(e, e.kind === 'boss' ? 24 : 72, 0.65);
            }
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 流火护天诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'fountain_meteor': {
          const dmg = 40 * waveScale * synMult;
          for (let k = 0; k < 4; k++) {
            const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
            const a = target ? Math.atan2(target.y, target.x) + (k - 1.5) * 0.22 : (k / 4) * TAU;
            const speed = 290;
            this.spawnProjectile({
              kind: 'alignment_meteor',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * (CORE_RADIUS + 10),
              y: Math.sin(a) * (CORE_RADIUS + 10),
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 10,
              color: PALETTE.cinnabar,
              secondaryColor: PALETTE.gold,
              life: 1.75,
              pierce: 0,
              targetId: target ? target.id : null,
              turnRate: 4.5,
              aoeRadius: 60,
              angle: a,
              spin: 7,
            });
          }
          this.pushSealCallout(0, -CORE_RADIUS - 22, '★ 炽星天陨诀', f.accentColor, 13, 0.95);
          break;
        }

        case 'di_four_frost_thunder': {
          const dmg = 40 * waveScale * synMult;
          this.fireFormationChainThunder(3, dmg, f.accentColor, 0);
          break;
        }

        case 'di_yin_frost_thunder': {
          const dmg = 34 * waveScale * synMult;
          this.fireFormationChainThunder(3, dmg, f.accentColor, 1.35);
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: 215,
            color: f.accentColor,
            life: 0.62,
            maxLife: 0.62,
            style: 'freeze',
            sides: 6,
          });
          break;
        }

        case 'di_sword_mirror': {
          const dmg = 26 * waveScale * synMult;
          for (let k = 0; k < 6; k++) {
            const a = s.rings[0].angle + (k / 6) * TAU;
            const speed = 350;
            this.spawnProjectile({
              kind: 'star_sword',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * CORE_RADIUS,
              y: Math.sin(a) * CORE_RADIUS,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 8.5,
              color: '#5c95cc',
              secondaryColor: '#a8d6f0',
              life: 1.5,
              pierce: 3,
              targetId: null,
              turnRate: 2.0,
              aoeRadius: 0,
              angle: a,
              spin: 0,
              refracted: true,
            });
          }
          break;
        }

        case 'di_lotus_poison': {
          this.grantCoreShield(5, true);
          const dmg = 26 * waveScale * synMult;
          const radius = 250;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: radius,
            color: f.accentColor,
            life: 0.68,
            maxLife: 0.68,
            style: 'poison',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x, e.y) <= radius + e.radius) {
              this.damageEnemy(e, dmg, undefined, 'poison');
              this.applyPoison(e, 2, 10 * waveScale, 4.2, 2);
            }
          }
          break;
        }

        case 'di_twin_phoenix': {
          const dmg = 34 * waveScale * synMult;
          const target = this.findNearestEnemy(0, 0, WORLD_RADIUS + 40);
          const cx = target ? target.x : Math.cos(s.rings[1].angle) * 140;
          const cy = target ? target.y : Math.sin(s.rings[1].angle) * 140;
          const radius = 145;
          s.ripples.push({
            x: cx,
            y: cy,
            radius: 16,
            maxRadius: radius,
            color: f.accentColor,
            life: 0.58,
            maxLife: 0.58,
            style: 'flame',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - cx, e.y - cy) <= radius + e.radius) {
              this.damageEnemy(e, dmg, undefined, 'flame');
              this.applyBurn(e, 3.2, 11 * waveScale);
            }
          }
          break;
        }

        case 'ren_twin_sword': {
          const dmg = 22 * waveScale * synMult;
          for (let k = 0; k < 4; k++) {
            const a = s.rings[0].angle + (k / 4) * TAU;
            const speed = 345;
            const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
            this.spawnProjectile({
              kind: 'sword',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * CORE_RADIUS,
              y: Math.sin(a) * CORE_RADIUS,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 8,
              color: PALETTE.celadon,
              secondaryColor: PALETTE.gold,
              life: 1.5,
              pierce: 2,
              targetId: target ? target.id : null,
              turnRate: 4.8,
              aoeRadius: 0,
              angle: a,
              spin: 0,
            });
          }
          break;
        }

        case 'ren_yin_yang_yang': {
          const dmg = 28 * waveScale * synMult;
          const radius = 195;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: radius,
            color: f.accentColor,
            life: 0.58,
            maxLife: 0.58,
            style: 'yang',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x, e.y) <= radius + e.radius) {
              this.damageEnemy(e, dmg, undefined, 'flame');
              this.applyBurn(e, 2.8, 9 * waveScale);
            }
          }
          break;
        }

        case 'ren_yin_yang_yin': {
          this.grantCoreShield(8, true);
          this.healCore(3, false);
          const radius = 210;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: radius,
            maxRadius: CORE_RADIUS,
            color: f.accentColor,
            life: 0.65,
            maxLife: 0.65,
            style: 'yin',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x, e.y) <= radius + e.radius) {
              this.applySlow(e, 2.6, 0.54, true);
            }
          }
          break;
        }

        case 'ren_frost_thunder': {
          const dmg = 28 * waveScale * synMult;
          this.fireFormationChainThunder(2, dmg, f.accentColor, 0);
          break;
        }

        case 'ren_outer_meteor': {
          const dmg = 30 * waveScale * synMult;
          for (let k = 0; k < 2; k++) {
            const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
            const a = target ? Math.atan2(target.y, target.x) + (k === 0 ? -0.25 : 0.25) : k * Math.PI;
            const speed = 280;
            this.spawnProjectile({
              kind: 'meteor',
              sourceSpiritId: 'synergy',
              x: Math.cos(a) * (CORE_RADIUS + 12),
              y: Math.sin(a) * (CORE_RADIUS + 12),
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: dmg,
              radius: 9,
              color: f.accentColor,
              secondaryColor: PALETTE.gold,
              life: 1.7,
              pierce: 0,
              targetId: target ? target.id : null,
              turnRate: 4.2,
              aoeRadius: 48,
              angle: a,
              spin: 6,
            });
          }
          break;
        }
      }
    }
  }

  // ==================== Delayed Echo Queue (Frame-Synced) ====================

  private stepDelayedEchoes(dt: number): void {
    const s = this.state;
    for (let i = s.delayedEchoes.length - 1; i >= 0; i--) {
      const ev = s.delayedEchoes[i];
      ev.delay -= dt;
      if (ev.delay > 0) continue;
      s.delayedEchoes.splice(i, 1);

      const src = this.findSpiritByUid(ev.sourceUid);
      switch (ev.kind) {
        case 'bell_toll': {
          this.triggerBellWave(ev.x, ev.y, ev.radius, ev.power, ev.color, src);
          break;
        }
        case 'taiji_burst': {
          s.ripples.push({
            x: ev.x,
            y: ev.y,
            radius: 14,
            maxRadius: ev.radius,
            color: ev.color,
            life: 0.65,
            maxLife: 0.65,
            style: 'yang',
          });
          this.spawnBurstParticles(ev.x, ev.y, PALETTE.gold, 16);
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - ev.x, e.y - ev.y) <= ev.radius + e.radius) {
              this.damageEnemy(e, ev.power, src, 'synergy');
              this.applyVuln(e, 3.2, 1.48);
              this.pushEnemyOutward(e, 44, 0.75);
            }
          }
          break;
        }
        case 'lotus_bloom': {
          s.ripples.push({
            x: ev.x,
            y: ev.y,
            radius: 10,
            maxRadius: ev.radius,
            color: ev.color,
            life: 0.58,
            maxLife: 0.58,
            style: 'poison',
          });
          this.spawnBurstParticles(ev.x, ev.y, '#2f7a5c', 12);
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - ev.x, e.y - ev.y) <= ev.radius + e.radius) {
              this.damageEnemy(e, ev.power, src, 'poison');
              if ((ev.stacks ?? 0) > 0) {
                this.applyPoison(e, ev.stacks ?? 1, 9, 4.0, ev.tier ?? 3);
              }
            }
          }
          break;
        }
        case 'sword_volley': {
          const count = ev.stacks ?? 4;
          const baseA = ev.angle ?? 0;
          const speed = 355;
          for (let k = 0; k < count; k++) {
            const spread = (k - (count - 1) / 2) * 0.2;
            const a = baseA + spread;
            const target = this.findNearestEnemy(ev.x, ev.y, 440);
            this.spawnProjectile({
              kind: 'star_sword',
              sourceSpiritId: 'synergy',
              x: ev.x,
              y: ev.y,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: ev.power,
              radius: 9,
              color: ev.color,
              secondaryColor: ev.secondaryColor ?? PALETTE.gold,
              life: 1.6,
              pierce: 3,
              targetId: target ? target.id : null,
              turnRate: 4.5,
              aoeRadius: 0,
              angle: a,
              spin: 0,
            });
          }
          break;
        }
        case 'grand_conjunction': {
          // Used for triple_echo delayed second meteor barrage
          const count = ev.stacks ?? 4;
          const baseA = ev.angle ?? 0;
          for (let k = 0; k < count; k++) {
            const spread = (k - (count - 1) / 2) * 0.24;
            const a = baseA + spread;
            const speed = 300 + (k % 2) * 30;
            const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
            this.spawnProjectile({
              kind: 'alignment_meteor',
              sourceSpiritId: 'synergy',
              x: ev.x,
              y: ev.y,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              speed,
              damage: ev.power,
              radius: 8,
              color: ev.color,
              secondaryColor: PALETTE.paperWhite,
              life: 1.7,
              pierce: 0,
              targetId: target ? target.id : null,
              turnRate: 4.8,
              aoeRadius: 40,
              angle: a,
              spin: 7,
            });
          }
          break;
        }
        case 'flame_wave': {
          s.ripples.push({
            x: ev.x,
            y: ev.y,
            radius: CORE_RADIUS,
            maxRadius: ev.radius,
            color: ev.color,
            life: 0.72,
            maxLife: 0.72,
            style: 'flame',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - ev.x, e.y - ev.y) <= ev.radius + e.radius) {
              this.damageEnemy(e, ev.power, src, 'flame');
            }
          }
          break;
        }
      }
    }
  }

  // ==================== Synergy, Dual-Ring & Triple-Ring Intersections ====================

  private stepSynergyEffects(dt: number): void {
    const s = this.state;
    const synMetaMult = this.getSynergyPowerMultiplier();
    // 灵枢④ 周天共振: 共鸣触发频率 +22%
    const resDt = dt * (s.synergy.roles.pivot.tier >= 4 ? 1.22 : 1);

    // 1. Decay all intersection cooldowns, guard rails & rays
    for (const [key, cd] of s.alignmentCooldowns.entries()) {
      if (cd - dt <= 0) s.alignmentCooldowns.delete(key);
      else s.alignmentCooldowns.set(key, cd - dt);
    }
    for (const [key, cd] of s.twoRingPairCooldowns.entries()) {
      if (cd - dt <= 0) s.twoRingPairCooldowns.delete(key);
      else s.twoRingPairCooldowns.set(key, cd - dt);
    }
    for (const [uid, cd] of s.spiritCrossCooldowns.entries()) {
      if (cd - dt <= 0) s.spiritCrossCooldowns.delete(uid);
      else s.spiritCrossCooldowns.set(uid, cd - dt);
    }
    for (const [key, cd] of this.lockBreakCooldowns.entries()) {
      if (cd - dt <= 0) this.lockBreakCooldowns.delete(key);
      else this.lockBreakCooldowns.set(key, cd - dt);
    }
    s.bandThrottleCooldowns['0-1'] = Math.max(0, s.bandThrottleCooldowns['0-1'] - dt);
    s.bandThrottleCooldowns['1-2'] = Math.max(0, s.bandThrottleCooldowns['1-2'] - dt);
    for (let r = 0; r < 3; r++) {
      s.ringFlipCooldowns[r] = Math.max(0, s.ringFlipCooldowns[r] - dt);
    }

    for (let i = s.synergy.alignmentRays.length - 1; i >= 0; i--) {
      s.synergy.alignmentRays[i].life -= dt;
      if (s.synergy.alignmentRays[i].life <= 0) {
        s.synergy.alignmentRays.splice(i, 1);
      }
    }
    for (let i = s.synergy.twoRingRays.length - 1; i >= 0; i--) {
      s.synergy.twoRingRays[i].life -= dt;
      if (s.synergy.twoRingRays[i].life <= 0) {
        s.synergy.twoRingRays.splice(i, 1);
      }
    }

    // 2. FIRST: Triple-Ring Grand Conjunctions (subsumes constituent dual-ring pairs!)
    const anyRingFlipping =
      s.ringFlipCooldowns[0] > 0 || s.ringFlipCooldowns[1] > 0 || s.ringFlipCooldowns[2] > 0;
    const alignEcho = s.passives.alignment_echo ?? 0;
    const alignCooldown = Math.max(1.0, 2.35 * Math.pow(0.8, alignEcho));

    if (!anyRingFlipping) {
      for (const prev of s.synergy.alignmentPreviews) {
        const key = `${prev.innerSlot}-${prev.midSlot}-${prev.outerSlot}`;
        if (s.alignmentCooldowns.has(key)) continue;
        s.alignmentCooldowns.set(key, alignCooldown);
        this.triggerGrandConjunction(prev.angle, prev.innerSlot, prev.midSlot, prev.outerSlot);
      }
    }

    // 3. SECOND: Dual-Ring Intersections (Opposite-direction Fast Sweep / Same-direction Orbital Lock)
    this.stepDualRingIntersections(dt, synMetaMult);

    // 4. 邻位连珠 (Adjacency formation: [小] 弧光斩 / [大] 灼墨流光弦壁 / [满] 击退环波)
    const adjTier = s.synergy.geo.adjacency.tier;
    if (adjTier >= 1 && s.synergy.adjacencyPairs.length > 0) {
      this.adjacencyTickTimer -= resDt;
      if (this.adjacencyTickTimer <= 0) {
        this.adjacencyTickTimer = adjTier >= 2 ? 0.35 : 0.72;
        const adjBase = (adjTier === 1 ? 10 : adjTier === 2 ? 15 : 22) * s.synergy.triAmpMultiplier * synMetaMult;
        for (const pair of s.synergy.adjacencyPairs) {
          const ring = s.rings[pair.ring];
          const pA = getSlotPosition(ring, pair.slotA);
          const pB = getSlotPosition(ring, pair.slotB);
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (distancePointToSegment(e.x, e.y, pA.x, pA.y, pB.x, pB.y) <= e.radius + 10) {
              this.damageEnemy(e, adjBase, undefined, 'synergy');
              if (adjTier >= 2) {
                this.applyBurn(e, 2.6, 8);
              }
            }
          }
        }
      }

      if (adjTier >= 3) {
        s.schoolTimers.adjacencyWave -= resDt;
        if (s.schoolTimers.adjacencyWave <= 0) {
          s.schoolTimers.adjacencyWave = 3.4;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS + 14,
            maxRadius: WORLD_RADIUS * 0.88,
            color: '#d47a2e',
            life: 0.72,
            maxLife: 0.72,
            style: 'yang',
          });
          const waveDmg = 28 * s.synergy.triAmpMultiplier * synMetaMult;
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x, e.y) <= WORLD_RADIUS * 0.88) {
              this.damageEnemy(e, waveDmg, undefined, 'synergy');
              this.pushEnemyOutward(e, 46, 0.75);
            }
          }
          this.pushSealCallout(0, getRingRadius(2) * 0.55, '✦ 周环连珠', '#d47a2e', 13, 1.0);
        }
      }
    }

    // 5. 对角连携 (180° Opposition: [小] 1对 / [大] 2-3对减速火星 / [满] ≥4对冲霄激光破)
    const oppTier = s.synergy.geo.opposition.tier;
    const oppFormationAmp = this.hasFormation('flame_opposition') ? 1.55 : 1;
    s.oppositionTickTimer -= resDt;
    if (s.oppositionTickTimer <= 0 && s.synergy.oppositions.length > 0) {
      s.oppositionTickTimer = 0.18;
      const slowActive = (s.passives.opposition_edge ?? 0) > 0 || oppTier >= 2;
      for (const link of s.synergy.oppositions) {
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          const dist = distancePointToSegment(e.x, e.y, link.x1, link.y1, link.x2, link.y2);
          if (dist <= e.radius + (oppTier >= 3 ? 11 : 7)) {
            this.damageEnemy(e, link.power * 0.45 * synMetaMult * oppFormationAmp, undefined, 'synergy');
            if (slowActive) {
              this.applySlow(e, 1.15, 0.7, false);
            }
            if (Math.random() < (oppTier >= 2 ? 0.65 : 0.4)) {
              this.spawnBurstParticles(e.x, e.y, oppTier >= 2 ? PALETTE.gold : link.color, 3);
            }
          }
        }
      }
    }
    if (oppTier >= 3 && s.synergy.oppositions.length > 0) {
      this.oppositionBeamTimer -= resDt;
      if (this.oppositionBeamTimer <= 0) {
        this.oppositionBeamTimer = 3.1;
        const link = s.synergy.oppositions[Math.floor(Math.random() * s.synergy.oppositions.length)];
        const angle = Math.atan2(link.y2 - link.y1, link.x2 - link.x1);
        const extX1 = Math.cos(angle) * -(WORLD_RADIUS + 10);
        const extY1 = Math.sin(angle) * -(WORLD_RADIUS + 10);
        const extX2 = Math.cos(angle) * (WORLD_RADIUS + 10);
        const extY2 = Math.sin(angle) * (WORLD_RADIUS + 10);
        s.synergy.twoRingRays.push({
          x1: extX1,
          y1: extY1,
          x2: extX2,
          y2: extY2,
          angle,
          reactionId: 'flame_sword_wave',
          color: PALETTE.cinnabar,
          secondaryColor: PALETTE.gold,
          life: 0.55,
          maxLife: 0.55,
          power: link.power * 2.2 * oppFormationAmp,
        });
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (distancePointToSegment(e.x, e.y, extX1, extY1, extX2, extY2) <= e.radius + 18) {
            this.damageEnemy(e, link.power * 2.1 * synMetaMult * oppFormationAmp, undefined, 'synergy');
          }
        }
        this.pushSealCallout(0, -getRingRadius(0) - 24, '✦ 八方天罗破', PALETTE.cinnabar, 13.5, 1.0);
      }
    }

    // 6. 三才六合 ([小] 三才小阵 / [大] 五星拱中+3柄星芒剑 / [满] 六合星芒6剑齐射)
    const triadTier = s.synergy.geo.triad_hexagram.tier;
    s.triadPulseTimer -= resDt;
    if (s.triadPulseTimer <= 0 && s.synergy.triads.length > 0) {
      s.triadPulseTimer = 1.65;
      const taijiPassive = 1 + (s.passives.taiji_flux ?? 0) * 0.4;
      for (const tri of s.synergy.triads) {
        const [a, b, c] = tri.points;
        this.grantCoreShield(5 * taijiPassive * synMetaMult, true);

        s.ripples.push({
          x: 0,
          y: 0,
          radius: getRingRadius(1) * 0.35,
          maxRadius: getRingRadius(1) * 1.15,
          color: tri.color,
          life: 0.65,
          maxLife: 0.65,
          style: 'triad',
          sides: 3,
        });

        let triadHits = 0;
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          const inside = isPointInTriangle(e.x, e.y, a, b, c);
          const nearEdge =
            distancePointToSegment(e.x, e.y, a.x, a.y, b.x, b.y) <= e.radius + 16 ||
            distancePointToSegment(e.x, e.y, b.x, b.y, c.x, c.y) <= e.radius + 16 ||
            distancePointToSegment(e.x, e.y, c.x, c.y, a.x, a.y) <= e.radius + 16;
          if (inside || nearEdge) {
            this.damageEnemy(e, tri.power * synMetaMult, undefined, 'synergy');
            triadHits += 1;
          }
        }
        if (triadHits > 0) {
          this.pushSealCallout(0, -getRingRadius(1) * 0.65, '△ 三才护阵', tri.color, 13, 1.0);
        }
      }
    }

    s.hexagramPulseTimer -= resDt;
    if (
      s.hexagramPulseTimer <= 0 &&
      triadTier >= 2 &&
      (s.enemies.length > 0 || (s.mode === 'gallery' && !s.galleryTargets))
    ) {
      s.hexagramPulseTimer = triadTier >= 3 ? 2.1 : 2.55;
      const midRing = s.rings[1];
      const occupiedPts: Array<{ x: number; y: number }> = [];
      midRing.slots.forEach((sp, idx) => {
        if (sp) occupiedPts.push(getSlotPosition(midRing, idx));
      });

      if (triadTier === 2) {
        // 五星拱中: 全阵加速脉冲 + 3 柄星芒飞剑
        for (const r of s.rings) {
          for (const sp of r.slots) {
            if (sp) sp.cooldown = Math.max(0.05, sp.cooldown - 0.25);
          }
        }
        const swordCount = Math.min(3, occupiedPts.length);
        const dmg = 26 * s.synergy.triAmpMultiplier * synMetaMult;
        for (let i = 0; i < swordCount; i++) {
          const pt = occupiedPts[i];
          const target = this.findNearestEnemy(pt.x, pt.y, 400);
          const a = target ? Math.atan2(target.y - pt.y, target.x - pt.x) : Math.atan2(pt.y, pt.x);
          this.spawnProjectile({
            kind: 'star_sword',
            sourceSpiritId: 'synergy',
            x: pt.x,
            y: pt.y,
            vx: Math.cos(a) * 340,
            vy: Math.sin(a) * 340,
            speed: 340,
            damage: dmg,
            radius: 9,
            color: PALETTE.celadon,
            secondaryColor: PALETTE.gold,
            life: 1.65,
            pierce: 2,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        this.pushSealCallout(0, -getRingRadius(1) - 16, '✦ 五星拱中', PALETTE.celadon, 13, 1.0);
      } else if (s.synergy.hexagramActive) {
        // 六合星芒: 6 柄高伤穿透星芒飞剑
        this.pushSealCallout(0, -getRingRadius(1) - 18, '✡ 六合星芒', PALETTE.gold, 13.5, 1.05);
        const pts = s.synergy.hexagramPoints;
        const speed = 355;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const a = Math.atan2(pt.y, pt.x);
          const target = this.findNearestEnemy(pt.x, pt.y, 400);
          const launchA = target ? Math.atan2(target.y - pt.y, target.x - pt.x) : a;
          this.spawnProjectile({
            kind: 'star_sword',
            sourceSpiritId: 'synergy',
            x: pt.x,
            y: pt.y,
            vx: Math.cos(launchA) * speed,
            vy: Math.sin(launchA) * speed,
            speed,
            damage: s.synergy.hexagramPower * 0.95 * synMetaMult,
            radius: 10,
            color: PALETTE.gold,
            secondaryColor: PALETTE.celadon,
            life: 1.75,
            pierce: 3,
            targetId: target ? target.id : null,
            turnRate: 4.6,
            aoeRadius: 0,
            angle: launchA,
            spin: 0,
          });
          this.spawnBurstParticles(pt.x, pt.y, PALETTE.gold, 5);
        }
      }
    }

    // 7. 四象圣方 ([小] 3/4 残缺四象 65% 震波 / [大] 完整四象 / [满] 双象镇岳 +35%半径 + 易伤)
    const quadTier = s.synergy.geo.quadrant.tier;
    s.quadrantPulseTimer -= resDt;
    if (s.quadrantPulseTimer <= 0 && quadTier >= 1) {
      s.quadrantPulseTimer = 2.35;
      const shockRadius = quadTier >= 3 ? 142 : 105;

      if (s.synergy.quadrants.length > 0) {
        for (const q of s.synergy.quadrants) {
          const ringR = getRingRadius(q.ring);
          s.ripples.push({
            x: 0,
            y: 0,
            radius: ringR * 0.42,
            maxRadius: ringR + (quadTier >= 3 ? 125 : 95),
            color: q.color,
            life: 0.72,
            maxLife: 0.72,
            style: 'quadrant',
            sides: 4,
          });
          let qHits = 0;
          for (const pt of q.points) {
            this.spawnBurstParticles(pt.x, pt.y, q.color, 8);
            for (const e of s.enemies) {
              if (e.hp <= 0) continue;
              if (Math.hypot(e.x - pt.x, e.y - pt.y) <= shockRadius + e.radius) {
                this.damageEnemy(e, q.power * synMetaMult, undefined, 'synergy');
                if (quadTier >= 3) {
                  this.applyVuln(e, 3.0, 1.32);
                }
                qHits += 1;
              }
            }
          }
          if (qHits > 0) {
            this.pushSealCallout(
              0,
              ringR * 0.55,
              quadTier >= 3 ? '❖ 双象镇岳' : '❖ 四象震波',
              q.color,
              13.5,
              1.05
            );
          }
        }
      } else if (s.synergy.incompleteQuadrants.length > 0) {
        // [小] 残缺四象: 3/4 顶点以 65% 威力触发残象震波
        for (const iq of s.synergy.incompleteQuadrants) {
          const ring = s.rings[iq.ring];
          const ringR = getRingRadius(iq.ring);
          const avgTier =
            iq.slots.reduce((acc, idx) => {
              const sp = ring.slots[idx];
              return acc + (sp ? getTierPowerScale(sp.tier) : 0);
            }, 0) / Math.max(1, iq.slots.length);
          const power = 26 * avgTier * s.synergy.triAmpMultiplier * 0.65 * synMetaMult;
          s.ripples.push({
            x: 0,
            y: 0,
            radius: ringR * 0.4,
            maxRadius: ringR + 70,
            color: PALETTE.amber,
            life: 0.6,
            maxLife: 0.6,
            style: 'quadrant',
            sides: 4,
          });
          for (const idx of iq.slots) {
            const pt = getSlotPosition(ring, idx);
            this.spawnBurstParticles(pt.x, pt.y, PALETTE.amber, 5);
            for (const e of s.enemies) {
              if (e.hp <= 0) continue;
              if (Math.hypot(e.x - pt.x, e.y - pt.y) <= 95 + e.radius) {
                this.damageEnemy(e, power, undefined, 'synergy');
              }
            }
          }
        }
      }
    }

    // 8. 八卦周天 ([满] 8/8 周期沿外环降下金雷扫场)
    if (s.synergy.geo.bagua.tier >= 3) {
      s.schoolTimers.baguaThunder -= resDt;
      if (s.schoolTimers.baguaThunder <= 0 && s.enemies.length > 0) {
        s.schoolTimers.baguaThunder = 2.8;
        const outerR = getRingRadius(2);
        const dmg = 34 * s.synergy.triAmpMultiplier * synMetaMult;
        for (let k = 0; k < 4; k++) {
          const a = s.rings[2].angle + (k / 4) * TAU;
          const tx = Math.cos(a) * outerR;
          const ty = Math.sin(a) * outerR;
          const target = this.findNearestEnemy(tx, ty, 170);
          if (target) {
            s.bolts.push({
              points: this.buildJaggedPath(tx, ty, target.x, target.y, 4),
              color: PALETTE.gold,
              life: 0.36,
              maxLife: 0.36,
              width: 2.8,
            });
            this.damageEnemy(target, dmg, undefined, 'thunder');
          }
        }
        this.pushSealCallout(0, -outerR - 18, '☰ 八卦金雷', '#2d7a70', 13.5, 1.0);
      }
    }

    // 9. 太极流派 / 阴阳合璧 (②微太极汐 / ③强力太极图 / ④相变全阵提速 / ⑤混元无极融合)
    const taijiTier = s.synergy.schools.taiji.tier;
    if (s.synergy.taijiActive || taijiTier >= 2) {
      s.synergy.taijiTimer -= resDt;
      if (s.synergy.taijiTimer <= 0) {
        s.synergy.taijiTimer = taijiTier >= 5 ? 2.5 : 2.9;
        const phase = s.synergy.taijiPhase;
        s.synergy.taijiPhase = phase === 'yin' ? 'yang' : 'yin';

        // 太极④ 乾坤充能: 相位切换赐全阵 1.5s +35% 提速
        if (taijiTier >= 4) {
          this.taijiChargeTimer = 1.5;
        }

        const basePower =
          Math.max(18 * s.synergy.triAmpMultiplier, s.synergy.taijiPower) *
          (s.synergy.taijiActive ? 1 : 0.65) *
          synMetaMult;
        const maxR = getRingRadius(1) + 55;

        const doYin = phase === 'yin' || taijiTier >= 5;
        const doYang = phase === 'yang' || taijiTier >= 5;

        if (doYin) {
          s.ripples.push({
            x: 0,
            y: 0,
            radius: maxR,
            maxRadius: CORE_RADIUS,
            color: '#2d4b6a',
            life: 0.85,
            maxLife: 0.85,
            style: 'yin',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            const dist = Math.hypot(e.x, e.y);
            if (dist <= maxR + e.radius) {
              this.damageEnemy(e, basePower * 0.85, undefined, 'synergy');
              this.applySlow(e, 2.5, 0.5, false);
            }
          }
        }
        if (doYang) {
          s.ripples.push({
            x: 0,
            y: 0,
            radius: CORE_RADIUS,
            maxRadius: maxR + 30,
            color: PALETTE.gold,
            life: 0.75,
            maxLife: 0.75,
            style: 'yang',
          });
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            const dist = Math.hypot(e.x, e.y);
            if (dist <= maxR + 30 + e.radius && dist > 1) {
              this.damageEnemy(e, basePower * 1.15, undefined, 'synergy');
              this.pushEnemyOutward(e, 38, 1);
              this.applyVuln(e, 3.2, 1.38);
            }
          }
        }
        this.pushSealCallout(
          0,
          -CORE_RADIUS - 28,
          taijiTier >= 5 ? '☯ 混元无极' : phase === 'yin' ? '☯ 太阴聚涡' : '☯ 太阳震爆',
          taijiTier >= 5 ? PALETTE.gold : phase === 'yin' ? '#2d4b6a' : PALETTE.gold,
          13,
          1.0
        );
      }
    }
  }

  // ==================== 6 Schools & 4 Roles Periodic Combat Effects ====================

  private stepSchoolAndRoleEffects(dt: number): void {
    const s = this.state;
    const synMetaMult = this.getSynergyPowerMultiplier();
    const resDt = dt * (s.synergy.roles.pivot.tier >= 4 ? 1.22 : 1);
    const hasTargets = s.enemies.length > 0 || (s.mode === 'gallery' && !s.galleryTargets);

    // 1. 剑宗④/⑤ 万剑护阵 / 万剑归宗 (also preserves legacy swordArrayActive)
    const swordTier = s.synergy.schools.sword.tier;
    if (s.synergy.swordArrayActive || swordTier >= 4) {
      s.schoolTimers.swordVolley -= resDt;
      if (s.schoolTimers.swordVolley <= 0 && hasTargets) {
        s.schoolTimers.swordVolley = swordTier >= 5 ? 2.4 : 2.8;
        const count = swordTier >= 5 ? 10 : Math.max(6, s.synergy.swordArrayCount);
        const swordPower =
          Math.max(22 * s.synergy.triAmpMultiplier, s.synergy.swordArrayPower) *
          (swordTier >= 5 ? 1.35 : 1) *
          synMetaMult;
        this.pushSealCallout(
          0,
          -CORE_RADIUS - 34,
          swordTier >= 5 ? '✦ 万剑归宗' : '✦ 万剑护阵',
          swordTier >= 5 ? PALETTE.gold : PALETTE.celadon,
          13.5,
          1.05
        );
        for (let i = 0; i < count; i++) {
          s.phantomSwords.push({
            angle: (i / count) * TAU,
            radius: CORE_RADIUS + 26 + (i % 2) * 8,
            life: 0.72 + i * 0.055,
            maxLife: 0.72 + i * 0.055,
            power: swordPower,
            launched: false,
          });
        }
      }
    }

    // Update orbiting phantom swords and launch them
    for (let i = s.phantomSwords.length - 1; i >= 0; i--) {
      const ps = s.phantomSwords[i];
      ps.angle = (ps.angle + dt * 3.4) % TAU;
      ps.life -= dt;
      if (ps.life <= 0) {
        const sx = Math.cos(ps.angle) * ps.radius;
        const sy = Math.sin(ps.angle) * ps.radius;
        const target = this.findNearestEnemy(sx, sy, 460);
        const launchA = target ? Math.atan2(target.y - sy, target.x - sx) : ps.angle;
        const speed = 370;
        this.spawnProjectile({
          kind: 'sword',
          sourceSpiritId: 'synergy',
          x: sx,
          y: sy,
          vx: Math.cos(launchA) * speed,
          vy: Math.sin(launchA) * speed,
          speed,
          damage: ps.power,
          radius: 9,
          color: swordTier >= 5 ? PALETTE.gold : PALETTE.jade,
          secondaryColor: PALETTE.gold,
          life: 1.65,
          pierce: swordTier >= 5 ? 3 : 2,
          targetId: target ? target.id : null,
          turnRate: 5.8,
          aoeRadius: 0,
          angle: launchA,
          spin: 0,
        });
        s.phantomSwords.splice(i, 1);
      }
    }

    // 2. 流火④ 离火温阵回血 / 流火⑤ 焚天朱雀炎浪结算 250% 剩余灼烧
    const flameTier = s.synergy.schools.flame.tier;
    if (s.synergy.flameGuardActive || flameTier >= 4) {
      s.flameGuardHealTimer -= resDt;
      if (s.flameGuardHealTimer <= 0) {
        s.flameGuardHealTimer = 2.6;
        if (s.coreHp < s.coreMaxHp) {
          this.healCore(flameTier >= 4 ? 3.5 : 2.5, true);
        }
        this.spawnBurstParticles(0, 0, PALETTE.cinnabar, 6);
      }
    }
    if (flameTier >= 5) {
      s.schoolTimers.flameWave -= resDt;
      if (s.schoolTimers.flameWave <= 0 && s.enemies.length > 0) {
        s.schoolTimers.flameWave = 3.4;
        s.ripples.push({
          x: 0,
          y: 0,
          radius: CORE_RADIUS,
          maxRadius: WORLD_RADIUS + 10,
          color: '#d4482f',
          life: 0.78,
          maxLife: 0.78,
          style: 'flame',
        });
        let detonated = 0;
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (e.burnTimer > 0 && e.burnDps > 0) {
            const burst = e.burnTimer * e.burnDps * 2.5;
            this.damageEnemy(e, burst, undefined, 'flame');
            e.burnTimer = 0;
            this.spawnBurstParticles(e.x, e.y, '#f2b84b', 6);
            detonated += 1;
          } else {
            this.damageEnemy(e, 18 * synMetaMult, undefined, 'flame');
            this.applyBurn(e, 3.0, 12);
          }
        }
        if (detonated > 0) {
          this.pushSealCallout(0, -CORE_RADIUS - 40, '❖ 焚天朱雀炎浪', '#d4482f', 14, 1.15);
        }
      }
    }

    // 3. 玄冰④ 凛冬结界: 每 3.2s 扩散霜环施加 0.8s 冻结
    if (s.synergy.schools.frost.tier >= 4) {
      s.schoolTimers.frostNova -= resDt;
      if (s.schoolTimers.frostNova <= 0 && s.enemies.length > 0) {
        s.schoolTimers.frostNova = 3.2;
        const maxR = 265;
        s.ripples.push({
          x: 0,
          y: 0,
          radius: CORE_RADIUS,
          maxRadius: maxR,
          color: PALETTE.frost,
          life: 0.72,
          maxLife: 0.72,
          style: 'freeze',
          sides: 6,
        });
        const dmg = 26 * s.synergy.triAmpMultiplier * synMetaMult;
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x, e.y) <= maxR + e.radius) {
            this.damageEnemy(e, dmg, undefined, 'frost');
            e.freezeTimer = Math.max(e.freezeTimer, e.kind === 'boss' ? 0.35 : 0.8);
            this.applySlow(e, 2.6, 0.45, true);
          }
        }
        this.pushSealCallout(0, getRingRadius(0) + 22, '❄ 凛冬结界', PALETTE.frost, 13.5, 1.0);
      }
    }

    // 4. 紫雷④ 九霄雷域: 每 2.6s 劈下 3 道落雷 + 感电
    if (s.synergy.schools.thunder.tier >= 4) {
      s.schoolTimers.thunderField -= resDt;
      if (s.schoolTimers.thunderField <= 0 && s.enemies.length > 0) {
        s.schoolTimers.thunderField = 2.6;
        const targets = s.enemies.filter((e) => e.hp > 0).slice(0, 3);
        const dmg = (32 + s.wave * 5) * s.synergy.triAmpMultiplier * synMetaMult;
        for (const t of targets) {
          s.bolts.push({
            points: this.buildJaggedPath(t.x, t.y - 160, t.x, t.y, 5),
            color: PALETTE.violet,
            life: 0.38,
            maxLife: 0.38,
            width: 3.0,
          });
          this.damageEnemy(t, dmg, undefined, 'thunder');
          t.shockTimer = Math.max(t.shockTimer, 3.0);
          this.applyVuln(t, 2.5, 1.25);
        }
      }
    }

    // 5. 青木⑤ 生生不息: 每秒向所有中毒墨妖齐发净墨青莲震波
    if (s.synergy.schools.wood.tier >= 5) {
      s.schoolTimers.woodWave -= resDt;
      if (s.schoolTimers.woodWave <= 0) {
        s.schoolTimers.woodWave = 1.0;
        let poisonedHits = 0;
        for (const e of s.enemies) {
          if (e.hp <= 0 || e.poisonStacks <= 0) continue;
          const burst = (14 + e.poisonStacks * 8) * synMetaMult;
          this.damageEnemy(e, burst, undefined, 'poison');
          s.ripples.push({
            x: e.x,
            y: e.y,
            radius: 6,
            maxRadius: 42,
            color: '#3f8c66',
            life: 0.38,
            maxLife: 0.38,
            style: 'lotus',
          });
          poisonedHits += 1;
        }
        if (poisonedHits > 0) {
          this.healCore(2, false);
        }
      }
    }

    // 6. 攻伐⑤ 百兵齐鸣: 周期追加赤金剑雨
    if (s.synergy.roles.offense.tier >= 5) {
      this.offenseBarrageTimer -= resDt;
      if (this.offenseBarrageTimer <= 0 && hasTargets) {
        this.offenseBarrageTimer = 3.2;
        const dmg = (30 + s.wave * 4) * synMetaMult;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU + s.time * 0.5;
          const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
          const launchA = target ? Math.atan2(target.y, target.x) + (k - 2) * 0.14 : a;
          this.spawnProjectile({
            kind: 'sword',
            sourceSpiritId: 'synergy',
            x: Math.cos(launchA) * CORE_RADIUS,
            y: Math.sin(launchA) * CORE_RADIUS,
            vx: Math.cos(launchA) * 380,
            vy: Math.sin(launchA) * 380,
            speed: 380,
            damage: dmg,
            radius: 8.5,
            color: PALETTE.cinnabar,
            secondaryColor: PALETTE.gold,
            life: 1.5,
            pierce: 2,
            targetId: target ? target.id : null,
            turnRate: 5.5,
            aoeRadius: 0,
            angle: launchA,
            spin: 0,
          });
        }
      }
    }

    // 7. 护体⑤ 金刚莲台: 阵眼外常驻金莲碾压环
    if (s.synergy.roles.guard.tier >= 5) {
      this.guardLotusRingTimer -= resDt;
      if (this.guardLotusRingTimer <= 0) {
        this.guardLotusRingTimer = 0.5;
        const ringR = CORE_RADIUS + 54;
        const dmg = (24 + s.wave * 3) * synMetaMult;
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x, e.y) <= ringR + e.radius) {
            this.damageEnemy(e, dmg, undefined, 'synergy');
            this.pushEnemyOutward(e, 26, 0.7);
          }
        }
      }
    }
  }

  // ==================== Dual-Ring Fast Sweep & Same-Direction Orbital Locks ====================

  private stepDualRingIntersections(dt: number, synMetaMult: number): void {
    const s = this.state;

    // 1. Update active Orbital Locks
    for (let i = s.orbitalLocks.length - 1; i >= 0; i--) {
      const lock = s.orbitalLocks[i];
      const ringA = s.rings[lock.ringA];
      const ringB = s.rings[lock.ringB];
      const spA = ringA.slots[lock.slotA];
      const spB = ringB.slots[lock.slotB];

      if (
        !spA ||
        !spB ||
        spA.uid !== lock.spiritAUid ||
        spB.uid !== lock.spiritBUid ||
        ringA.dir !== ringB.dir
      ) {
        this.lockBreakCooldowns.set(lock.pairKey, ORBITAL_LOCK_REENTER_CD);
        s.orbitalLocks.splice(i, 1);
        continue;
      }

      const posA = getSlotPosition(ringA, lock.slotA);
      const posB = getSlotPosition(ringB, lock.slotB);
      const diff = angleDiff(posA.angle, posB.angle);
      lock.elapsed += dt;
      lock.angle = meanAngle([posA.angle, posB.angle]);

      if (diff > LOCK_EXIT_TOL || lock.elapsed >= lock.duration) {
        this.lockBreakCooldowns.set(lock.pairKey, ORBITAL_LOCK_REENTER_CD);
        s.orbitalLocks.splice(i, 1);
        continue;
      }

      lock.tickTimer -= dt;
      if (lock.tickTimer <= 0) {
        lock.tickTimer = ORBITAL_LOCK_PULSE;
        const reaction = resolveTwoRingReaction(spA.defId, spB.defId);
        this.executeTwoRingReaction(spA, posA, spB, posB, reaction, true, synMetaMult);
      }
    }

    // 2. Scan both adjacent ring bands: 0↔1 ('0-1') and 1↔2 ('1-2')
    const bands: Array<{ key: '0-1' | '1-2'; rA: RingIndex; rB: RingIndex }> = [
      { key: '0-1', rA: 0, rB: 1 },
      { key: '1-2', rA: 1, rB: 2 },
    ];

    for (const band of bands) {
      const ringA = s.rings[band.rA];
      const ringB = s.rings[band.rB];
      const sameDir = ringA.dir === ringB.dir;
      const flipBlocked =
        s.ringFlipCooldowns[band.rA] > 0 || s.ringFlipCooldowns[band.rB] > 0;
      const bandTriggeredAngles: number[] = [];

      for (let sA = 0; sA < ringA.slots.length; sA++) {
        const spA = ringA.slots[sA];
        if (!spA) continue;
        const posA = getSlotPosition(ringA, sA);

        for (let sB = 0; sB < ringB.slots.length; sB++) {
          const spB = ringB.slots[sB];
          if (!spB) continue;
          const posB = getSlotPosition(ringB, sB);

          const pairKey = `${band.rA}:${sA}-${band.rB}:${sB}`;
          const diff = signedAngleDiff(posA.angle, posB.angle);
          const absDiff = Math.abs(diff);
          const prevDiff = s.twoRingLastSignedDiff.get(pairKey);
          s.twoRingLastSignedDiff.set(pairKey, diff);

          // Hysteresis arming reset once separated past SWEEP_RESET_TOL
          if (absDiff > SWEEP_RESET_TOL) {
            this.sweepArmed.set(pairKey, true);
          }

          if (flipBlocked) continue;

          if (sameDir) {
            // Same-direction Orbital Lock entry
            if (
              absDiff <= LOCK_ENTER_TOL &&
              s.orbitalLocks.length < MAX_ORBITAL_LOCKS &&
              !this.lockBreakCooldowns.has(pairKey) &&
              !s.orbitalLocks.some((l) => l.pairKey === pairKey)
            ) {
              const reaction = resolveTwoRingReaction(spA.defId, spB.defId);
              const lock: OrbitalLock = {
                pairKey,
                ringA: band.rA,
                slotA: sA,
                ringB: band.rB,
                slotB: sB,
                spiritAUid: spA.uid,
                spiritBUid: spB.uid,
                reactionId: reaction.id,
                color: reaction.color,
                secondaryColor: reaction.secondaryColor,
                angle: meanAngle([posA.angle, posB.angle]),
                elapsed: 0,
                duration: ORBITAL_LOCK_DURATION,
                tickTimer: 0.14,
              };
              s.orbitalLocks.push(lock);
              this.audio.playTwoRingIntersection(reaction.id);
              this.pushIntersectionCallout(
                (posA.x + posB.x) * 0.5,
                (posA.y + posB.y) * 0.5 - 16,
                `锁轨 · ${reaction.name}`,
                reaction.color,
                12.5,
                1.0
              );
            }
          } else {
            // Opposite-direction Fast Sweep zero-crossing + hysteresis check
            const armed = this.sweepArmed.get(pairKey) ?? true;
            const crossedZero =
              prevDiff !== undefined &&
              Math.abs(prevDiff) < 1.1 &&
              prevDiff * diff <= 0 &&
              absDiff <= SWEEP_TRIGGER_TOL * 1.45;
            const withinCore = armed && absDiff <= SWEEP_TRIGGER_TOL;

            if (!crossedZero && !withinCore) continue;

            // Guard Rail 1: Per-pair CD (3.2s)
            if ((s.twoRingPairCooldowns.get(pairKey) ?? 0) > 0) continue;
            // Guard Rail 2: Per-spirit ICD (1.15s)
            if (
              (s.spiritCrossCooldowns.get(spA.uid) ?? 0) > 0 ||
              (s.spiritCrossCooldowns.get(spB.uid) ?? 0) > 0
            ) {
              continue;
            }
            // Guard Rail 3: Band throttle (0.65s), allowing 180° symmetric twin flashes on same tick
            const midAngle = meanAngle([posA.angle, posB.angle]);
            const isSymmetricTwin = bandTriggeredAngles.some(
              (prevA) => Math.abs(angleDiff(midAngle, prevA) - Math.PI) <= 0.24
            );
            if (s.bandThrottleCooldowns[band.key] > 0 && !isSymmetricTwin) continue;

            // Fire fast two-ring reaction!
            const reaction = resolveTwoRingReaction(spA.defId, spB.defId);
            this.sweepArmed.set(pairKey, false);
            s.twoRingPairCooldowns.set(pairKey, PAIR_INTERSECTION_CD);
            s.spiritCrossCooldowns.set(spA.uid, SPIRIT_INTERSECTION_ICD);
            s.spiritCrossCooldowns.set(spB.uid, SPIRIT_INTERSECTION_ICD);
            bandTriggeredAngles.push(midAngle);

            spA.castFlash = Math.max(spA.castFlash, 0.9);
            spB.castFlash = Math.max(spB.castFlash, 0.9);

            this.executeTwoRingReaction(spA, posA, spB, posB, reaction, false, synMetaMult);
            this.audio.playTwoRingIntersection(reaction.id);
          }
        }
      }

      if (bandTriggeredAngles.length > 0) {
        s.bandThrottleCooldowns[band.key] = BAND_THROTTLE_CD;
      }
    }

    s.synergy.orbitalLocks = s.orbitalLocks;
  }

  private executeTwoRingReaction(
    spA: SpiritInstance,
    posA: { x: number; y: number; angle: number },
    spB: SpiritInstance,
    posB: { x: number; y: number; angle: number },
    reaction: TwoRingReactionDef,
    isLockPulse: boolean,
    synMetaMult: number
  ): void {
    const s = this.state;
    const avgScale = (getTierPowerScale(spA.tier) + getTierPowerScale(spB.tier)) * 0.5;
    const modeScale = isLockPulse ? 0.44 : 1.0;
    const power = 24 * avgScale * reaction.powerScale * s.synergy.triAmpMultiplier * synMetaMult * modeScale;
    const angle = meanAngle([posA.angle, posB.angle]);
    const midX = (posA.x + posB.x) * 0.5;
    const midY = (posA.y + posB.y) * 0.5;
    const endX = Math.cos(angle) * (WORLD_RADIUS + 14);
    const endY = Math.sin(angle) * (WORLD_RADIUS + 14);

    if (!isLockPulse) {
      s.synergy.twoRingRays.push({
        x1: posA.x,
        y1: posA.y,
        x2: posB.x,
        y2: posB.y,
        angle,
        reactionId: reaction.id,
        color: reaction.color,
        secondaryColor: reaction.secondaryColor,
        life: 0.52,
        maxLife: 0.52,
        power,
      });
      this.spawnBurstParticles(midX, midY, reaction.color, 9);
      this.pushIntersectionCallout(midX, midY - 14, reaction.name, reaction.color, 12.5, 0.98);
    }

    // Light bridge line damage
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (distancePointToSegment(e.x, e.y, posA.x, posA.y, posB.x, posB.y) <= e.radius + 14) {
        this.damageEnemy(e, power * 0.65, undefined, 'synergy');
      }
    }

    switch (reaction.id) {
      case 'twin_echo': {
        if (!isLockPulse) {
          spA.cooldown *= 0.65;
          spB.cooldown *= 0.65;
        }
        const target = this.findNearestEnemy(posB.x, posB.y, 400);
        const aim = target ? Math.atan2(target.y - posB.y, target.x - posB.x) : angle;
        for (const offset of [-0.14, 0.14]) {
          const a = aim + offset;
          this.spawnProjectile({
            kind: 'orb',
            sourceSpiritId: 'synergy',
            x: posB.x,
            y: posB.y,
            vx: Math.cos(a) * 320,
            vy: Math.sin(a) * 320,
            speed: 320,
            damage: power * 0.85,
            radius: 7.5,
            color: reaction.color,
            secondaryColor: reaction.secondaryColor,
            life: 1.45,
            pierce: 1,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 28,
            angle: a,
            spin: 5,
          });
        }
        break;
      }

      case 'frost_thunder_arc': {
        const first = this.findNearestEnemy(posB.x, posB.y, 350);
        if (first) {
          const jumps = isLockPulse ? 2 : 4;
          const visited = new Set<string>();
          let cx = posB.x;
          let cy = posB.y;
          let cur: EnemyEntity | null = first;
          for (let step = 0; step < jumps && cur; step++) {
            visited.add(cur.id);
            s.bolts.push({
              points: this.buildJaggedPath(cx, cy, cur.x, cur.y, 4),
              color: step % 2 === 0 ? PALETTE.frost : PALETTE.violet,
              life: 0.34,
              maxLife: 0.34,
              width: 2.6,
            });
            this.damageEnemy(cur, power * 0.9, undefined, 'thunder');
            this.applySlow(cur, 2.2, 0.52, true);
            cur.stunTimer = Math.max(cur.stunTimer, isLockPulse ? 0.25 : 0.45);
            cx = cur.x;
            cy = cur.y;
            cur = this.findNearestEnemy(cx, cy, 155, visited);
          }
        }
        break;
      }

      case 'flame_sword_wave': {
        const speed = 340;
        const count = isLockPulse ? 1 : 2;
        for (let k = 0; k < count; k++) {
          const a = angle + (count === 2 ? (k === 0 ? -0.1 : 0.1) : 0);
          this.spawnProjectile({
            kind: 'crescent',
            sourceSpiritId: 'synergy',
            x: posB.x,
            y: posB.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 1.05,
            radius: isLockPulse ? 16 : 24,
            color: reaction.color,
            secondaryColor: reaction.secondaryColor,
            life: 1.4,
            pierce: 6,
            targetId: null,
            turnRate: 0,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        for (const e of s.enemies) {
          if (e.hp > 0 && distancePointToSegment(e.x, e.y, posA.x, posA.y, endX, endY) <= e.radius + 20) {
            this.applyBurn(e, 3.0, 10 * avgScale);
          }
        }
        break;
      }

      case 'taiji_shockwave': {
        const radius = isLockPulse ? 95 : 135;
        s.ripples.push({
          x: midX,
          y: midY,
          radius: radius * 0.85,
          maxRadius: 12,
          color: '#2d4b6a',
          life: 0.45,
          maxLife: 0.45,
          style: 'yin',
        });
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          const dx = midX - e.x;
          const dy = midY - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= radius + e.radius && dist > 1) {
            const pull = (isLockPulse ? 16 : 34) * (1 - e.knockbackResist);
            e.x += (dx / dist) * pull;
            e.y += (dy / dist) * pull;
            this.applyVuln(e, 2.8, 1.32);
          }
        }
        if (!isLockPulse) {
          s.delayedEchoes.push({
            id: nextUid('echo'),
            delay: 0.24,
            kind: 'taiji_burst',
            x: midX,
            y: midY,
            radius: 135,
            power: power * 1.15,
            color: PALETTE.gold,
          });
        }
        break;
      }

      case 'frost_flame_steam': {
        const radius = isLockPulse ? 92 : 132;
        s.ripples.push({
          x: posB.x,
          y: posB.y,
          radius: 12,
          maxRadius: radius,
          color: reaction.color,
          life: 0.52,
          maxLife: 0.52,
          style: 'flame',
        });
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - posB.x, e.y - posB.y) <= radius + e.radius) {
            const steamBonus = e.slowTimer > 0 ? 1.45 : 1.0;
            this.damageEnemy(e, power * steamBonus, undefined, 'synergy');
            e.armorShred = Math.max(e.armorShred, 4);
            this.applyBurn(e, 2.5, 9 * avgScale);
          }
        }
        break;
      }

      case 'thunder_sword_arc': {
        const count = isLockPulse ? 1 : 3;
        const speed = 355;
        for (let k = 0; k < count; k++) {
          const a = angle + (k - (count - 1) / 2) * 0.22;
          const target = this.findNearestEnemy(posB.x, posB.y, 400);
          this.spawnProjectile({
            kind: 'sword',
            sourceSpiritId: 'synergy',
            x: posB.x,
            y: posB.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.85,
            radius: 8.5,
            color: reaction.color,
            secondaryColor: reaction.secondaryColor,
            life: 1.5,
            pierce: 2,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        break;
      }

      case 'blade_aegis_pulse': {
        this.grantCoreShield(isLockPulse ? 2 : 6, true);
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (distancePointToSegment(e.x, e.y, posA.x, posA.y, endX, endY) <= e.radius + 24) {
            this.damageEnemy(e, power, undefined, 'synergy');
            this.pushEnemyOutward(e, isLockPulse ? 18 : 42, 0.75);
          }
        }
        break;
      }

      case 'pivot_amp_surge': {
        if (isLockPulse) {
          spA.cooldown = Math.max(0.05, spA.cooldown - 0.22);
          spB.cooldown = Math.max(0.05, spB.cooldown - 0.22);
        } else {
          spA.cooldown *= 0.6;
          spB.cooldown *= 0.6;
        }
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (distancePointToSegment(e.x, e.y, posA.x, posA.y, endX, endY) <= e.radius + 18) {
            this.damageEnemy(e, power, undefined, 'synergy');
          }
        }
        break;
      }

      case 'swift_shadow_flash': {
        const count = isLockPulse ? 1 : 3;
        const speed = 350;
        for (let k = 0; k < count; k++) {
          const a = angle + (k - (count - 1) / 2) * 0.2;
          const target = this.findNearestEnemy(posB.x, posB.y, 380);
          this.spawnProjectile({
            kind: 'lotus_petal',
            sourceSpiritId: 'synergy',
            x: posB.x,
            y: posB.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.78,
            radius: 7,
            color: reaction.color,
            secondaryColor: reaction.secondaryColor,
            life: 1.4,
            pierce: 1,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 0,
            angle: a,
            spin: 5,
          });
        }
        break;
      }

      case 'starfire_barrage': {
        const count = isLockPulse ? 1 : 3;
        const speed = 290;
        for (let k = 0; k < count; k++) {
          const a = angle + (k - (count - 1) / 2) * 0.22;
          const target = this.findNearestEnemy(posB.x, posB.y, 420);
          this.spawnProjectile({
            kind: 'alignment_meteor',
            sourceSpiritId: 'synergy',
            x: posB.x,
            y: posB.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.78,
            radius: 7.5,
            color: reaction.color,
            secondaryColor: reaction.secondaryColor,
            life: 1.55,
            pierce: 0,
            targetId: target ? target.id : null,
            turnRate: 4.4,
            aoeRadius: 34,
            angle: a,
            spin: 6,
          });
        }
        break;
      }
    }
  }

  // ==================== Triple-Ring 6 Grand Conjunctions ====================

  private triggerGrandConjunction(
    angle: number,
    innerSlot: number,
    midSlot: number,
    outerSlot: number
  ): void {
    const s = this.state;
    const spIn = s.rings[0].slots[innerSlot];
    const spMid = s.rings[1].slots[midSlot];
    const spOut = s.rings[2].slots[outerSlot];
    if (!spIn || !spMid || !spOut) return;

    const conjunction: GrandConjunctionDef = resolveGrandConjunction(
      spIn.defId,
      spMid.defId,
      spOut.defId
    );

    // Subsume constituent dual-ring cooldowns & activate spotlight
    s.twoRingPairCooldowns.set(`0:${innerSlot}-1:${midSlot}`, PAIR_INTERSECTION_CD);
    s.twoRingPairCooldowns.set(`1:${midSlot}-2:${outerSlot}`, PAIR_INTERSECTION_CD);
    s.spiritCrossCooldowns.set(spIn.uid, SPIRIT_INTERSECTION_ICD);
    s.spiritCrossCooldowns.set(spMid.uid, SPIRIT_INTERSECTION_ICD);
    s.spiritCrossCooldowns.set(spOut.uid, SPIRIT_INTERSECTION_ICD);
    s.bandThrottleCooldowns['0-1'] = BAND_THROTTLE_CD;
    s.bandThrottleCooldowns['1-2'] = BAND_THROTTLE_CD;
    this.grandSpotlightTimer = 0.35;

    const avgScale =
      (getTierPowerScale(spIn.tier) +
        getTierPowerScale(spMid.tier) +
        getTierPowerScale(spOut.tier)) /
      3;
    const synMetaMult = this.getSynergyPowerMultiplier();
    // 多环交汇[满] 群星共振: +40% 伤 + 全场减 CD
    const alignFullBonus = s.synergy.geo.alignment.tier >= 3 ? 1.4 : 1.0;
    const power =
      34 * avgScale * conjunction.powerScale * s.synergy.triAmpMultiplier * synMetaMult * alignFullBonus;

    s.synergy.alignmentRays.push({
      angle,
      life: 0.85,
      maxLife: 0.85,
      power,
      conjunctionKind: conjunction.kind,
      color: conjunction.color,
    });
    s.totalAlignments += 1;
    spIn.castFlash = 1.0;
    spMid.castFlash = 1.0;
    spOut.castFlash = 1.0;
    this.audio.playGrandConjunction(conjunction.kind);

    // 多环交汇[满] / 灵枢⑤ 天枢归元: 缩减全场冷却
    const pivotFive = s.synergy.roles.pivot.tier >= 5;
    if (s.synergy.geo.alignment.tier >= 3 || pivotFive) {
      for (const r of s.rings) {
        for (const sp of r.slots) {
          if (!sp) continue;
          if (pivotFive) sp.cooldown *= 0.5;
          else sp.cooldown = Math.max(0.05, sp.cooldown - 0.45);
        }
      }
    }

    const x2 = Math.cos(angle) * (WORLD_RADIUS + 20);
    const y2 = Math.sin(angle) * (WORLD_RADIUS + 20);
    const outerPos = getSlotPosition(s.rings[2], outerSlot);

    // Direct piercing ray damage along the golden alignment axis
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (distancePointToSegment(e.x, e.y, 0, 0, x2, y2) <= e.radius + 20) {
        this.damageEnemy(e, power * 1.1, undefined, 'synergy');
      }
    }

    const tripleEcho = s.passives.triple_echo ?? 0;
    if (tripleEcho > 0 && s.mode === 'play') {
      this.healCore(tripleEcho * 8, true);
    }

    switch (conjunction.kind) {
      case 'taiji_annihilation': {
        const midX = Math.cos(angle) * (WORLD_RADIUS * 0.52);
        const midY = Math.sin(angle) * (WORLD_RADIUS * 0.52);
        s.ripples.push({
          x: midX,
          y: midY,
          radius: 170,
          maxRadius: 16,
          color: '#2d4b6a',
          life: 0.5,
          maxLife: 0.5,
          style: 'yin',
        });
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          const dx = midX - e.x;
          const dy = midY - e.y;
          const d = Math.hypot(dx, dy);
          if (d <= 190 + e.radius && d > 1) {
            const pull = 62 * (1 - e.knockbackResist * 0.7);
            e.x += (dx / d) * pull;
            e.y += (dy / d) * pull;
            this.applyVuln(e, 4.0, 1.55);
          }
        }
        s.delayedEchoes.push({
          id: nextUid('echo'),
          delay: 0.24,
          kind: 'taiji_burst',
          x: midX,
          y: midY,
          radius: 185,
          power: power * 1.35,
          color: PALETTE.gold,
        });
        break;
      }

      case 'frost_thunder_tribulation': {
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          if (distancePointToSegment(e.x, e.y, 0, 0, x2, y2) <= e.radius + 54) {
            e.freezeTimer = Math.max(e.freezeTimer, e.kind === 'boss' ? 0.5 : 1.25);
            this.applySlow(e, 3.2, 0.42, true);
          }
        }
        for (let k = 0; k < 5; k++) {
          const frac = 0.28 + k * 0.16;
          const bx = Math.cos(angle) * (WORLD_RADIUS * frac);
          const by = Math.sin(angle) * (WORLD_RADIUS * frac);
          s.bolts.push({
            points: this.buildJaggedPath(bx, by - 190, bx, by, 5),
            color: k % 2 === 0 ? PALETTE.violet : PALETTE.frost,
            life: 0.45,
            maxLife: 0.45,
            width: 3.6,
          });
          s.ripples.push({
            x: bx,
            y: by,
            radius: 10,
            maxRadius: 82,
            color: PALETTE.frost,
            life: 0.48,
            maxLife: 0.48,
            style: 'shatter',
            sides: 6,
          });
          for (const e of s.enemies) {
            if (e.hp > 0 && Math.hypot(e.x - bx, e.y - by) <= 82 + e.radius) {
              this.damageEnemy(e, power * 0.72, undefined, 'thunder');
              e.shockTimer = Math.max(e.shockTimer, 3.0);
            }
          }
        }
        break;
      }

      case 'myriad_swords_pierce': {
        const count = 8;
        const speed = 390;
        for (let k = 0; k < count; k++) {
          const spread = (k - (count - 1) / 2) * 0.14;
          const a = angle + spread;
          const target = this.findNearestEnemy(outerPos.x, outerPos.y, 440);
          this.spawnProjectile({
            kind: 'star_sword',
            sourceSpiritId: 'synergy',
            x: outerPos.x,
            y: outerPos.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.72,
            radius: 11,
            color: PALETTE.celadon,
            secondaryColor: PALETTE.gold,
            life: 1.65,
            pierce: 5,
            targetId: target ? target.id : null,
            turnRate: 3.2,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        spIn.cooldown *= 0.7;
        spMid.cooldown *= 0.7;
        spOut.cooldown *= 0.7;
        break;
      }

      case 'crimson_meteor_fall': {
        const count = 5 + (s.passives.alignment_echo ?? 0);
        for (let k = 0; k < count; k++) {
          const spread = (k - (count - 1) / 2) * 0.2;
          const a = angle + spread;
          const speed = 285 + (k % 2) * 35;
          const target = s.enemies.length > 0 ? s.enemies[k % s.enemies.length] : null;
          this.spawnProjectile({
            kind: 'meteor',
            sourceSpiritId: 'synergy',
            x: outerPos.x,
            y: outerPos.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.85,
            radius: 12,
            color: '#d4482f',
            secondaryColor: PALETTE.gold,
            life: 1.75,
            pierce: 0,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 64,
            angle: a,
            spin: 7,
          });
        }
        break;
      }

      case 'golden_bell_bastion': {
        this.grantCoreShield(22, true);
        this.healCore(14, false);
        s.ripples.push({
          x: 0,
          y: 0,
          radius: CORE_RADIUS,
          maxRadius: WORLD_RADIUS,
          color: PALETTE.gold,
          life: 0.8,
          maxLife: 0.8,
          style: 'bell',
        });
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          this.damageEnemy(e, power * 0.85, undefined, 'synergy');
          this.pushEnemyOutward(e, e.kind === 'boss' ? 32 : 76, 0.7);
          e.stunTimer = Math.max(e.stunTimer, e.kind === 'boss' ? 0.35 : 0.85);
        }
        break;
      }

      case 'triad_celestial_beam': {
        const meteorCount = 5 + (s.passives.alignment_echo ?? 0) * 3;
        for (let i = 0; i < meteorCount; i++) {
          const spread = (i - (meteorCount - 1) / 2) * 0.22;
          const a = angle + spread;
          const speed = 290 + (i % 2) * 35;
          const target = s.enemies.length > 0 ? s.enemies[i % s.enemies.length] : null;
          this.spawnProjectile({
            kind: 'alignment_meteor',
            sourceSpiritId: 'synergy',
            x: outerPos.x,
            y: outerPos.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            speed,
            damage: power * 0.72,
            radius: 8,
            color: i % 2 === 0 ? PALETTE.gold : PALETTE.cinnabar,
            secondaryColor: PALETTE.paperWhite,
            life: 1.7,
            pierce: 0,
            targetId: target ? target.id : null,
            turnRate: 4.5,
            aoeRadius: 38,
            angle: a,
            spin: 7,
          });
        }
        break;
      }
    }

    // triple_echo passive: frame-synced delayed second meteor volley!
    if (tripleEcho > 0) {
      s.delayedEchoes.push({
        id: nextUid('echo'),
        delay: 0.24,
        kind: 'grand_conjunction',
        x: outerPos.x,
        y: outerPos.y,
        radius: 40,
        power: power * 0.68,
        color: conjunction.color,
        angle,
        stacks: tripleEcho * 4,
      });
    }

    this.spawnBurstParticles(outerPos.x, outerPos.y, conjunction.color, 20);
    const calloutR = WORLD_RADIUS * 0.56;
    const sideOffset = angle < 0 ? 48 : -48;
    const tx = -Math.sin(angle) * sideOffset;
    const ty = Math.cos(angle) * sideOffset;
    this.pushSealCallout(
      Math.cos(angle) * calloutR + tx,
      Math.sin(angle) * calloutR + ty,
      `☀ ${conjunction.name}`,
      conjunction.color,
      14.5,
      1.2
    );
  }

  private triggerFrostThunderShatter(
    origin: EnemyEntity,
    power: number,
    source?: SpiritInstance
  ): void {
    const s = this.state;
    const synMetaMult = this.getSynergyPowerMultiplier();
    let formMult = 1;
    if (this.hasFormation('quadrant_frost_thunder')) formMult *= 1.45;
    if (this.hasFormation('di_four_frost_thunder')) formMult *= 1.28;
    if (this.hasFormation('ren_frost_thunder')) formMult *= 1.2;
    const finalPower = power * synMetaMult * formMult;
    this.pushSealCallout(origin.x, origin.y - 24, '⚡ 冰雷碎爆', PALETTE.violet, 13.5, 1.0);
    s.ripples.push({
      x: origin.x,
      y: origin.y,
      radius: 10,
      maxRadius: 104,
      color: PALETTE.frost,
      life: 0.52,
      maxLife: 0.52,
      style: 'shatter',
      sides: 6,
    });
    this.spawnBurstParticles(origin.x, origin.y, '#7da9d1', 12);

    let hits = 0;
    for (const other of s.enemies) {
      if (other.id === origin.id || other.hp <= 0) continue;
      if (Math.hypot(other.x - origin.x, other.y - origin.y) <= 145) {
        this.damageEnemy(other, finalPower, source, 'synergy');
        s.bolts.push({
          points: this.buildJaggedPath(origin.x, origin.y, other.x, other.y, 4),
          color: hits % 2 === 0 ? '#5c95cc' : PALETTE.violet,
          life: 0.42,
          maxLife: 0.42,
          width: 3.1,
        });
        hits += 1;
        if (hits >= 3) break;
      }
    }
    this.damageEnemy(origin, finalPower * 0.55, source, 'synergy');
  }

  // ==================== Projectiles (Boomerang Split & Frost Prism Refraction) ====================

  private spawnProjectile(
    cfg: Omit<ProjectileEntity, 'id' | 'maxLife' | 'hitIds' | 'trail'>
  ): void {
    if (this.state.projectiles.length > 300) {
      this.state.projectiles.shift();
    }
    this.state.projectiles.push({
      ...cfg,
      id: nextUid('pr'),
      maxLife: cfg.life,
      hitIds: new Set(),
      trail: [{ x: cfg.x, y: cfg.y }],
    });
  }

  private stepProjectiles(dt: number): void {
    const s = this.state;
    const swordFive = s.synergy.schools.sword.tier >= 5;

    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const p = s.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        s.projectiles.splice(i, 1);
        continue;
      }

      // Boomerang talisman steering & apex split
      if (p.boomerang) {
        const stepDist = Math.hypot(p.vx * dt, p.vy * dt);
        p.boomerang.traveled += stepDist;

        if (!p.boomerang.returning) {
          if (
            p.boomerang.traveled >= p.boomerang.maxDist ||
            Math.hypot(p.x, p.y) >= WORLD_RADIUS * 0.96
          ) {
            const ownerPos = this.findSpiritSlotPosition(p.boomerang.ownerUid) ?? {
              x: 0,
              y: 0,
            };
            const backAngle = Math.atan2(ownerPos.y - p.y, ownerPos.x - p.x);
            const count = p.boomerang.splitCount;
            const retSpeed = p.speed * 1.08;
            for (let k = 0; k < count; k++) {
              const spread = (k - (count - 1) / 2) * 0.34;
              const a = backAngle + spread;
              this.spawnProjectile({
                kind: 'talisman',
                sourceSpiritId: p.sourceSpiritId,
                sourceSpiritUid: p.sourceSpiritUid,
                x: p.x,
                y: p.y,
                vx: Math.cos(a) * retSpeed,
                vy: Math.sin(a) * retSpeed,
                speed: retSpeed,
                damage: p.damage * 0.72,
                radius: 8,
                color: p.color,
                secondaryColor: p.secondaryColor,
                life: 1.9,
                pierce: Math.max(3, p.pierce),
                targetId: null,
                turnRate: 0,
                aoeRadius: 0,
                angle: a,
                spin: -11,
                refracted: p.refracted,
                boomerang: {
                  ownerUid: p.boomerang.ownerUid,
                  splitCount: 0,
                  returning: true,
                  originX: p.x,
                  originY: p.y,
                  maxDist: 999,
                  traveled: 0,
                },
              });
            }
            this.spawnBurstParticles(p.x, p.y, PALETTE.gold, 8);
            s.projectiles.splice(i, 1);
            continue;
          }
        } else {
          // Returning talisman curves back toward owner's current rotating slot position!
          const ownerPos = this.findSpiritSlotPosition(p.boomerang.ownerUid) ?? {
            x: 0,
            y: 0,
          };
          const dx = ownerPos.x - p.x;
          const dy = ownerPos.y - p.y;
          const distToOwner = Math.hypot(dx, dy);
          if (p.boomerang.traveled > 42 && distToOwner <= 22) {
            this.spawnBurstParticles(ownerPos.x, ownerPos.y, p.color, 3);
            s.projectiles.splice(i, 1);
            continue;
          }
          const desired = Math.atan2(dy, dx);
          const cur = Math.atan2(p.vy, p.vx);
          const delta = clamp(signedAngleDiff(desired, cur), -6.5 * dt, 6.5 * dt);
          const nextA = cur + delta;
          p.vx = Math.cos(nextA) * p.speed;
          p.vy = Math.sin(nextA) * p.speed;
          p.angle += p.spin * dt;
        }
      } else if (p.turnRate > 0) {
        let target: EnemyEntity | null = null;
        if (p.targetId) {
          target = s.enemies.find((e) => e.id === p.targetId && e.hp > 0) ?? null;
        }
        if (!target) {
          target = this.findNearestEnemy(p.x, p.y, 260, p.hitIds);
          p.targetId = target ? target.id : null;
        }
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          const delta = clamp(signedAngleDiff(desired, cur), -p.turnRate * dt, p.turnRate * dt);
          const nextA = cur + delta;
          p.vx = Math.cos(nextA) * p.speed;
          p.vy = Math.sin(nextA) * p.speed;
          p.angle = nextA;
        }
      } else if (p.spin !== 0) {
        p.angle += p.spin * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Record graceful trail
      const last = p.trail[p.trail.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 5) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 9) p.trail.shift();
      }

      if (Math.hypot(p.x, p.y) > WORLD_RADIUS + 95) {
        s.projectiles.splice(i, 1);
        continue;
      }

      // 寒晶折镜 Refraction check (strictly non-recursive via !p.refracted!)
      if (!p.refracted && !p.boomerang?.returning && s.prismArcs.length > 0) {
        const pDist = Math.hypot(p.x, p.y);
        const pAngle = Math.atan2(p.y, p.x);
        let refractedBy: PrismArc | null = null;
        for (const arc of s.prismArcs) {
          if (Math.abs(pDist - arc.radius) <= p.radius + 11) {
            if (angleDiff(pAngle, arc.angle) <= arc.arcSpan * 0.54) {
              refractedBy = arc;
              break;
            }
          }
        }
        if (refractedBy) {
          refractedBy.flash = 1.0;
          const splitN = refractedBy.tier === 3 ? 3 : 2;
          const dmgFactor = refractedBy.tier === 3 ? 0.82 : refractedBy.tier === 2 ? 0.88 : 0.78;
          const velAngle = Math.atan2(p.vy, p.vx);
          const spreadStep = refractedBy.tier === 3 ? 0.28 : 0.26;
          for (let k = 0; k < splitN; k++) {
            const offset = (k - (splitN - 1) / 2) * spreadStep;
            const a = velAngle + offset;
            this.spawnProjectile({
              kind: p.kind,
              sourceSpiritId: p.sourceSpiritId,
              sourceSpiritUid: p.sourceSpiritUid,
              x: p.x,
              y: p.y,
              vx: Math.cos(a) * p.speed * 1.08,
              vy: Math.sin(a) * p.speed * 1.08,
              speed: p.speed * 1.08,
              damage: p.damage * dmgFactor,
              radius: p.radius,
              color: '#5c95cc',
              secondaryColor: '#a8d6f0',
              life: Math.max(0.75, p.life),
              pierce: p.pierce + (refractedBy.tier === 3 ? 1 : 0),
              targetId: p.targetId,
              turnRate: p.turnRate,
              aoeRadius: p.aoeRadius,
              angle: a,
              spin: p.spin,
              refracted: true,
            });
          }
          this.spawnBurstParticles(p.x, p.y, '#a8d6f0', 6);
          s.projectiles.splice(i, 1);
          continue;
        }
      }

      // Collision with enemies
      let consumed = false;
      for (const e of s.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const dist = Math.hypot(e.x - p.x, e.y - p.y);
        if (dist <= e.radius + p.radius) {
          p.hitIds.add(e.id);
          const srcSpirit = this.findSpiritByUid(p.sourceSpiritUid);
          const srcDef = p.sourceSpiritId !== 'synergy' ? SPIRIT_MAP[p.sourceSpiritId] : null;
          const dmgTag: DamageTag =
            p.kind === 'lotus_petal'
              ? 'poison'
              : p.kind === 'prism_beam' || p.refracted
                ? 'frost'
                : srcDef?.school === 'flame' || p.kind === 'phoenix_feather' || p.kind === 'crescent'
                  ? 'flame'
                  : p.sourceSpiritId === 'synergy'
                    ? 'synergy'
                    : 'normal';

          const applyProjectileDebuffs = (targetEnemy: EnemyEntity): void => {
            if (p.kind === 'lotus_petal') {
              const tier = srcSpirit?.tier ?? 1;
              this.applyPoison(targetEnemy, 1, 7 + tier * 3.5, 4.5, tier);
              this.maybeLeaveControlInkZone(targetEnemy.x, targetEnemy.y);
            }
            if (p.refracted || p.kind === 'prism_beam') {
              this.applySlow(targetEnemy, 2.2, 0.58, true);
            }
            if (
              p.kind === 'phoenix_feather' ||
              (srcDef?.school === 'flame' && s.synergy.schools.flame.tier >= 2)
            ) {
              this.applyBurn(targetEnemy, 3.0, 9 * (srcSpirit ? getTierPowerScale(srcSpirit.tier) : 1));
            }
          };

          let projDmg = p.damage;
          if (p.refracted || p.kind === 'prism_beam') {
            if (this.hasFormation('di_sword_mirror')) projDmg *= 1.26;
            if (this.hasFormation('ren_flame_wing')) projDmg *= 1.18;
          }
          if (p.aoeRadius > 0 || p.kind === 'meteor' || p.kind === 'alignment_meteor') {
            if (this.hasFormation('fountain_meteor')) projDmg *= 1.32;
          }
          if (p.kind === 'meteor' || p.kind === 'alignment_meteor') {
            if (this.hasFormation('ren_outer_meteor')) projDmg *= 1.2;
          }

          if (p.aoeRadius > 0) {
            for (const other of s.enemies) {
              if (other.hp <= 0) continue;
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.aoeRadius + other.radius) {
                this.damageEnemy(other, projDmg, srcSpirit, dmgTag, false, p.x, p.y);
                applyProjectileDebuffs(other);
              }
            }
            this.spawnBurstParticles(p.x, p.y, p.color, 9);
            s.ripples.push({
              x: p.x,
              y: p.y,
              radius: 6,
              maxRadius: p.aoeRadius,
              color: p.color,
              life: 0.34,
              maxLife: 0.34,
              style: dmgTag === 'flame' ? 'flame' : 'yang',
            });
          } else {
            this.damageEnemy(e, projDmg, srcSpirit, dmgTag, false, p.x, p.y);
            applyProjectileDebuffs(e);
            this.spawnBurstParticles(p.x, p.y, p.color, 4);
          }

          // 剑宗⑤ 万剑归宗: 剑气命中 30% 裂出副剑并缩减全阵冷却
          if (
            swordFive &&
            (p.kind === 'sword' || p.kind === 'talisman' || p.kind === 'star_sword') &&
            p.sourceSpiritId !== 'synergy' &&
            Math.random() < 0.3
          ) {
            const splitTarget = this.findNearestEnemy(p.x, p.y, 260, p.hitIds);
            const splitA = splitTarget
              ? Math.atan2(splitTarget.y - p.y, splitTarget.x - p.x)
              : p.angle + 0.5;
            this.spawnProjectile({
              kind: 'sword',
              sourceSpiritId: 'synergy',
              sourceSpiritUid: p.sourceSpiritUid,
              x: p.x,
              y: p.y,
              vx: Math.cos(splitA) * 355,
              vy: Math.sin(splitA) * 355,
              speed: 355,
              damage: p.damage * 0.5,
              radius: 7,
              color: PALETTE.gold,
              secondaryColor: PALETTE.celadon,
              life: 1.0,
              pierce: 1,
              targetId: splitTarget ? splitTarget.id : null,
              turnRate: 5.0,
              aoeRadius: 0,
              angle: splitA,
              spin: 0,
              refracted: true,
            });
            for (const r of s.rings) {
              for (const sp of r.slots) {
                if (sp) sp.cooldown = Math.max(0.05, sp.cooldown - 0.08);
              }
            }
          }

          // 剑意分裂 relic
          const splitStacks = s.passives.sword_split ?? 0;
          if (splitStacks > 0 && p.sourceSpiritId !== 'synergy' && p.hitIds.size === 1) {
            for (let k = 0; k < splitStacks; k++) {
              const splitTarget = this.findNearestEnemy(p.x, p.y, 260, p.hitIds);
              const splitA = splitTarget
                ? Math.atan2(splitTarget.y - p.y, splitTarget.x - p.x)
                : p.angle + (k === 0 ? 0.55 : -0.55);
              const splitSpeed = 335;
              this.spawnProjectile({
                kind: 'sword',
                sourceSpiritId: 'synergy',
                sourceSpiritUid: p.sourceSpiritUid,
                x: p.x,
                y: p.y,
                vx: Math.cos(splitA) * splitSpeed,
                vy: Math.sin(splitA) * splitSpeed,
                speed: splitSpeed,
                damage: Math.max(8, p.damage * 0.52),
                radius: 7,
                color: PALETTE.celadon,
                secondaryColor: PALETTE.gold,
                life: 1.05,
                pierce: 0,
                targetId: splitTarget ? splitTarget.id : null,
                turnRate: 5.2,
                aoeRadius: 0,
                angle: splitA,
                spin: 0,
              });
            }
          }

          if (p.pierce > 0) {
            p.pierce -= 1;
          } else {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        s.projectiles.splice(i, 1);
      }
    }
  }

  // ==================== Enemies (10 Archetypes, 3 Bosses, Status DoTs, Impact Feel) ====================

  private stepEnemies(dt: number): void {
    const s = this.state;

    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (e.hp <= 0) {
        this.onEnemyDefeated(e);
        s.enemies.splice(i, 1);
        continue;
      }

      e.age += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.hitSquash = Math.max(0, e.hitSquash - dt * 2.8);

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }
      if (e.vulnTimer > 0) {
        e.vulnTimer -= dt;
        if (e.vulnTimer <= 0) e.vulnAmp = 1;
      }
      if (e.shockTimer > 0) {
        e.shockTimer = Math.max(0, e.shockTimer - dt);
      }
      if (e.freezeTimer > 0) {
        e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      }
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
      }

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this.damageEnemy(e, e.burnDps * dt, undefined, 'flame', true);
        if (Math.random() < 0.14) {
          this.spawnBurstParticles(e.x, e.y, '#d4482f', 1);
        }
        if (e.burnTimer <= 0) e.burnDps = 0;
      }

      // Poison DoT
      if (e.poisonTimer > 0 && e.poisonStacks > 0) {
        e.poisonTimer -= dt;
        this.damageEnemy(e, e.poisonDps * e.poisonStacks * dt, undefined, 'poison', true);
        if (Math.random() < 0.14) {
          this.spawnBurstParticles(e.x, e.y, '#2f7a5c', 1);
        }
        if (e.poisonTimer <= 0) {
          e.poisonStacks = 0;
          e.poisonDps = 0;
          e.armorShred = 0;
        }
      }

      if (e.hp <= 0) {
        this.onEnemyDefeated(e);
        s.enemies.splice(i, 1);
        continue;
      }

      const distToCore = Math.hypot(e.x, e.y) || 0.001;
      const toCoreX = -e.x / distToCore;
      const toCoreY = -e.y / distToCore;
      const immobilized = e.freezeTimer > 0 || e.stunTimer > 0;
      let speedMul = immobilized ? 0 : e.slowFactor;

      // Interrupt charging/dashing spear if frozen or stunned -> 破锋!
      if (e.kind === 'spear' && immobilized && (e.chargeTimer > 0 || e.dashActive > 0)) {
        e.chargeTimer = 0;
        e.dashActive = 0;
        e.dashTimer = 2.6;
        this.pushSealCallout(e.x, e.y - 20, '✦ 破锋！', PALETTE.cinnabar, 13, 0.95);
      }

      // 1. 鎏金藏宝匣: 沿外环限时横穿，绝不伤阵眼
      if (e.kind === 'treasure') {
        e.escapeTimer = (e.escapeTimer ?? 11.5) - dt;
        if (e.escapeTimer <= 0) {
          this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 10);
          this.pushSealCallout(e.x * 0.8, e.y * 0.8, '藏宝匣遁走…', PALETTE.inkSoft, 12.5, 1.0);
          s.enemies.splice(i, 1);
          s.waveDefeatedEnemies += 1;
          continue;
        }
        const orbitR = WORLD_RADIUS * 0.82;
        const dir = e.orbitDir ?? 1;
        e.orbitAngle = ((e.orbitAngle ?? Math.atan2(e.y, e.x)) + dir * 0.42 * speedMul * dt + TAU) % TAU;
        const nx = Math.cos(e.orbitAngle) * orbitR;
        const ny = Math.sin(e.orbitAngle) * orbitR;
        e.vx = (nx - e.x) / Math.max(0.001, dt);
        e.vy = (ny - e.y) / Math.max(0.001, dt);
        e.x = nx;
        e.y = ny;
        e.angle = e.orbitAngle + (dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        if (Math.random() < 0.18) {
          this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 1);
        }
        continue;
      }

      e.angle = Math.atan2(toCoreY, toCoreX);

      // 2. 赤羽墨箭: 近外环蓄力 0.55s → 高速直刺
      if (e.kind === 'spear' && !immobilized) {
        if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          speedMul = 0;
          if (e.chargeTimer <= 0) {
            e.dashActive = 0.58;
            e.dashTimer = 3.2;
            this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 5);
          }
        } else if (e.dashActive > 0) {
          e.dashActive -= dt;
          speedMul *= 2.35;
        } else {
          e.dashTimer -= dt;
          if (distToCore <= WORLD_RADIUS * 0.85 && e.dashTimer <= 0) {
            e.chargeTimer = 0.55;
            speedMul = 0;
          }
        }
      }

      // 3. 青瘴巫灯: 停驻外环附近每 2.8s 释放碧青回血咒波
      let hoverTangential = false;
      if (e.kind === 'healer') {
        if (distToCore <= WORLD_RADIUS * 0.74) {
          hoverTangential = true;
        }
        if (!immobilized) {
          e.abilityTimer -= dt;
          if (e.abilityTimer <= 0) {
            e.abilityTimer = 2.8;
            const healR = 138;
            s.ripples.push({
              x: e.x,
              y: e.y,
              radius: 12,
              maxRadius: healR,
              color: PALETTE.celadon,
              life: 0.65,
              maxLife: 0.65,
              style: 'heal',
            });
            for (const ally of s.enemies) {
              if (ally.hp <= 0 || ally.kind === 'treasure') continue;
              if (Math.hypot(ally.x - e.x, ally.y - e.y) <= healR + ally.radius) {
                ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.16);
              }
            }
          }
        }
      }

      // 4. 影墨折鬼: 蛇形移动，每 3.2s 向前瞬闪 68px 留残影
      if (e.kind === 'blinker' && !immobilized) {
        e.abilityTimer -= dt;
        if (e.abilityTimer <= 0) {
          e.abilityTimer = 3.2;
          s.ripples.push({
            x: e.x,
            y: e.y,
            radius: 6,
            maxRadius: 34,
            color: '#465878',
            life: 0.42,
            maxLife: 0.42,
            style: 'blink',
          });
          this.spawnBurstParticles(e.x, e.y, '#465878', 7);
          const blinkStep = Math.min(68, Math.max(0, distToCore - (CORE_RADIUS + 48)));
          if (blinkStep > 8) {
            e.x += toCoreX * blinkStep;
            e.y += toCoreY * blinkStep;
            this.spawnBurstParticles(e.x, e.y, '#465878', 5);
          }
        }
      }

      // 5. 赤煞自爆符: 高速搏动火花
      if (e.kind === 'bomber' && Math.random() < 0.22) {
        this.spawnBurstParticles(e.x, e.y, '#d4482f', 1);
      }

      // 6. 三大机制首领 (66% / 33% 阶段爆发 + 特色技能循环)
      if (e.kind === 'boss' && !immobilized) {
        this.stepBossBehavior(e, dt);
        if (e.chargeTimer > 0) {
          speedMul = 0;
        } else if (e.dashActive > 0) {
          speedMul *= 2.25;
        }
      }

      // Movement integration
      if (hoverTangential) {
        const tangX = -toCoreY;
        const tangY = toCoreX;
        e.vx = tangX * e.speed * 0.45 * speedMul;
        e.vy = tangY * e.speed * 0.45 * speedMul;
      } else {
        const wobble =
          e.kind === 'blinker'
            ? Math.sin(e.age * 5.2 + i) * 0.58
            : e.kind === 'wisp'
              ? Math.sin(e.age * 3.6 + i) * 0.25
              : 0;
        const moveX = toCoreX * Math.cos(wobble) - toCoreY * Math.sin(wobble);
        const moveY = toCoreX * Math.sin(wobble) + toCoreY * Math.cos(wobble);
        e.vx = moveX * e.speed * speedMul;
        e.vy = moveY * e.speed * speedMul;
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Collision with rotating 玄盾法印 shield arcs
      for (const arc of s.shieldArcs) {
        const dRing = Math.abs(distToCore - arc.radius);
        if (dRing <= e.radius + 11) {
          const eAngle = Math.atan2(e.y, e.x);
          if (angleDiff(eAngle, arc.angle) <= arc.arcSpan * 0.54) {
            this.damageEnemy(e, arc.damage * dt * 3.4, undefined, arc.flaming ? 'flame' : 'normal', true);
            if (arc.flaming) {
              this.applyBurn(e, 2.5, 9);
            }
            this.pushEnemyOutward(e, 115 * dt, 0.6);
            if (Math.random() < (arc.flaming ? 0.55 : 0.25)) {
              this.spawnBurstParticles(
                e.x,
                e.y,
                arc.flaming ? (Math.random() < 0.65 ? PALETTE.cinnabar : PALETTE.gold) : arc.color,
                arc.flaming ? 3 : 2
              );
            }
          }
        }
      }

      // Collision with 翠竹灵障 physical bamboo fences (strong halt, spear deflect, T3 thorns!)
      for (const ba of s.bambooArcs) {
        const dRing = Math.abs(distToCore - ba.radius);
        if (dRing <= e.radius + 12) {
          const eAngle = Math.atan2(e.y, e.x);
          if (angleDiff(eAngle, ba.angle) <= ba.arcSpan * 0.56) {
            ba.pulse = 1.0;
            this.applySlow(e, 1.3, 0.34, false);
            if (e.kind === 'spear' && (e.dashActive > 0 || e.chargeTimer > 0)) {
              e.dashActive = 0;
              e.chargeTimer = 0;
              e.stunTimer = Math.max(e.stunTimer, 0.6);
              this.pushEnemyOutward(e, 76, 0.35);
              this.damageEnemy(
                e,
                ba.thornsDamage * 1.45,
                this.findSpiritByUid(ba.ownerUid),
                'normal',
                false,
                0,
                0
              );
              this.pushSealCallout(e.x, e.y - 20, '✦ 破锋！', PALETTE.celadon, 13.5, 0.95);
              this.spawnBurstParticles(e.x, e.y, '#9ad0a4', 8);
            } else {
              this.pushEnemyOutward(e, 138 * dt, 0.45);
              this.damageEnemy(
                e,
                ba.thornsDamage * dt * (ba.tier >= 3 ? 2.8 : 1.1),
                this.findSpiritByUid(ba.ownerUid),
                'normal',
                true
              );
            }
          }
        }
      }

      // Check collision with Center Array Core (阵眼)
      if (Math.hypot(e.x, e.y) <= CORE_RADIUS + e.radius - 2) {
        if (s.mode === 'gallery') {
          this.spawnBurstParticles(e.x, e.y, PALETTE.inkSoft, 8);
          s.enemies.splice(i, 1);
          continue;
        }
        this.damageCore(e.damage);
        if (e.kind === 'bomber') {
          s.ripples.push({
            x: e.x,
            y: e.y,
            radius: 12,
            maxRadius: 95,
            color: '#d4482f',
            life: 0.48,
            maxLife: 0.48,
            style: 'bomber',
          });
          this.audio.playBomberBlast();
        }
        this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 12);
        s.enemies.splice(i, 1);
        s.waveDefeatedEnemies += 1;
        this.bumpUi();
      }
    }
  }

  private stepBossBehavior(e: EnemyEntity, dt: number): void {
    const s = this.state;
    const arch: BossArchetype = e.bossArchetype ?? 'seal_warden';
    const hpRatio = e.hp / Math.max(1, e.maxHp);
    const phase = e.bossPhaseTriggered ?? 0;

    // 66% & 33% HP phase bursts
    if ((phase < 1 && hpRatio <= 0.66) || (phase < 2 && hpRatio <= 0.33)) {
      const nextPhase = phase < 1 && hpRatio <= 0.66 ? 1 : 2;
      e.bossPhaseTriggered = nextPhase;
      s.screenShake = Math.max(s.screenShake, 5.5);

      if (arch === 'seal_warden') {
        this.pushSealCallout(e.x, e.y - 36, '❖ 镇纸呼卫！', PALETTE.ink, 14.5, 1.2);
        s.ripples.push({
          x: e.x,
          y: e.y,
          radius: 18,
          maxRadius: 110,
          color: PALETTE.ink,
          life: 0.65,
          maxLife: 0.65,
          style: 'boss',
          sides: 4,
        });
        for (let k = 0; k < 2; k++) {
          const oa = e.angle + (k === 0 ? 1.0 : -1.0);
          this.spawnEnemy('wisp', 0.8 + s.wave * 0.14, 1.08, undefined, {
            x: e.x + Math.cos(oa) * 34,
            y: e.y + Math.sin(oa) * 34,
            rewardOverride: 0,
          });
        }
        this.spawnEnemy('ward', 0.65 + s.wave * 0.12, 1.0, undefined, {
          x: e.x + Math.cos(e.angle) * 36,
          y: e.y + Math.sin(e.angle) * 36,
          rewardOverride: 1,
        });
      } else if (arch === 'crimson_tyrant') {
        this.pushSealCallout(e.x, e.y - 36, '❖ 赤煞狂锋！', PALETTE.cinnabar, 14.5, 1.2);
        e.chargeTimer = 0.65;
        s.ripples.push({
          x: e.x,
          y: e.y,
          radius: 16,
          maxRadius: 105,
          color: PALETTE.cinnabar,
          life: 0.6,
          maxLife: 0.6,
          style: 'bomber',
        });
        for (const side of [-0.65, 0.65]) {
          const oa = e.angle + side;
          this.spawnEnemy('bomber', 0.72 + s.wave * 0.12, 1.04, undefined, {
            x: e.x + Math.cos(oa) * 36,
            y: e.y + Math.sin(oa) * 36,
            rewardOverride: 1,
          });
        }
      } else if (arch === 'abyssal_sovereign') {
        this.pushSealCallout(e.x, e.y - 36, '❖ 幽冥举盾！', PALETTE.violet, 14.5, 1.2);
        const shieldAdd = Math.round(e.maxHp * 0.36);
        e.maxShield = Math.max(e.maxShield, shieldAdd);
        e.shield = Math.min(e.maxShield, e.shield + shieldAdd);
        s.ripples.push({
          x: e.x,
          y: e.y,
          radius: 18,
          maxRadius: 108,
          color: PALETTE.gold,
          life: 0.62,
          maxLife: 0.62,
          style: 'shield_break',
          sides: 6,
        });
        const oa = e.angle + 0.95;
        this.spawnEnemy('healer', 0.72 + s.wave * 0.12, 1.0, undefined, {
          x: e.x + Math.cos(oa) * 42,
          y: e.y + Math.sin(oa) * 42,
          rewardOverride: 2,
        });
        if (nextPhase >= 2) {
          const ob = e.angle - 0.95;
          this.spawnEnemy('blinker', 0.75 + s.wave * 0.12, 1.05, undefined, {
            x: e.x + Math.cos(ob) * 38,
            y: e.y + Math.sin(ob) * 38,
            rewardOverride: 1,
          });
        }
      }
    }

    // Charge / dash tick for crimson_tyrant
    if (e.chargeTimer > 0) {
      e.chargeTimer -= dt;
      if (e.chargeTimer <= 0) {
        e.dashActive = 0.65;
        this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 10);
      }
      return;
    }
    if (e.dashActive > 0) {
      e.dashActive -= dt;
    }

    // Regular periodic boss ability
    e.bossSummonTimer -= dt;
    if (e.bossSummonTimer > 0) return;

    if (arch === 'seal_warden') {
      e.bossSummonTimer = 5.4;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 16,
        maxRadius: 85,
        color: PALETTE.ink,
        life: 0.6,
        maxLife: 0.6,
        style: 'boss',
        sides: 4,
      });
      for (let k = 0; k < 2; k++) {
        const oa = e.angle + (k === 0 ? 0.9 : -0.9);
        this.spawnEnemy('wisp', 0.8 + s.wave * 0.14, 1.08, undefined, {
          x: e.x + Math.cos(oa) * 32,
          y: e.y + Math.sin(oa) * 32,
          rewardOverride: 0,
        });
      }
    } else if (arch === 'crimson_tyrant') {
      e.bossSummonTimer = 4.9;
      e.chargeTimer = 0.58;
      const oa = e.angle + (Math.random() < 0.5 ? 0.55 : -0.55);
      this.spawnEnemy('bomber', 0.7 + s.wave * 0.12, 1.02, undefined, {
        x: e.x + Math.cos(oa) * 34,
        y: e.y + Math.sin(oa) * 34,
        rewardOverride: 1,
      });
    } else {
      e.bossSummonTimer = 5.8;
      if (e.maxShield > 0) {
        e.shield = Math.min(e.maxShield, e.shield + Math.round(e.maxShield * 0.22));
      }
      const aliveHealers = s.enemies.filter((x) => x.kind === 'healer' && x.hp > 0).length;
      const oa = e.angle + (Math.random() < 0.5 ? 0.9 : -0.9);
      this.spawnEnemy(aliveHealers < 2 ? 'healer' : 'blinker', 0.7 + s.wave * 0.12, 1.0, undefined, {
        x: e.x + Math.cos(oa) * 38,
        y: e.y + Math.sin(oa) * 38,
        rewardOverride: 1,
      });
    }
  }

  private findSpiritByUid(uid?: string): SpiritInstance | undefined {
    if (!uid) return undefined;
    const cleanUid = uid.split('#')[0];
    for (const ring of this.state.rings) {
      for (const sp of ring.slots) {
        if (sp && sp.uid === cleanUid) return sp;
      }
    }
    return undefined;
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDamage: number,
    source?: SpiritInstance,
    tag: DamageTag = 'normal',
    isDot = false,
    impactX?: number,
    impactY?: number
  ): void {
    if (e.hp <= 0) return;
    const s = this.state;

    // Status amplifiers
    const frostBite = (s.passives.frost_bite ?? 0) * 0.22;
    const isSlowed = e.slowTimer > 0;
    const isControlled =
      isSlowed || e.freezeTimer > 0 || e.stunTimer > 0 || e.poisonStacks > 0;
    const debuffed = isControlled || e.vulnTimer > 0 || e.shockTimer > 0;

    let statusAmp = e.vulnAmp * (debuffed ? 1 + frostBite : 1);
    if (e.shockTimer > 0) statusAmp *= 1.18;

    // 玄冰② (+15% vs slowed) / 玄冰⑤ (+32% vs controlled)
    const frostTier = s.synergy.schools.frost.tier;
    if (frostTier >= 5 && isControlled) statusAmp *= 1.32;
    else if (frostTier >= 2 && isSlowed) statusAmp *= 1.15;

    // 控场③ (+16% vs controlled) / 控场⑤ (+35% vs controlled)
    const controlTier = s.synergy.roles.control.tier;
    if (controlTier >= 5 && isControlled) statusAmp *= 1.35;
    else if (controlTier >= 3 && isControlled) statusAmp *= 1.16;

    // 4-grade formation elemental multipliers (apply to both hits and DoTs!)
    if (tag === 'flame') {
      if (this.hasFormation('phoenix_mirror_taiji')) statusAmp *= 1.4;
      if (this.hasFormation('di_twin_phoenix')) statusAmp *= 1.3;
    } else if (tag === 'poison') {
      if (this.hasFormation('phoenix_mirror_taiji')) statusAmp *= 1.4;
      if (this.hasFormation('di_lotus_poison')) statusAmp *= 1.32;
    } else if (tag === 'thunder') {
      if (this.hasFormation('quadrant_frost_thunder')) statusAmp *= 1.45;
      if (this.hasFormation('di_four_frost_thunder')) statusAmp *= 1.28;
      if (this.hasFormation('ren_frost_thunder')) statusAmp *= 1.2;
    }

    // 攻伐④ 破阵会心: 18% 暴击 (1.6×)
    let isCrit = false;
    if (!isDot && s.synergy.roles.offense.tier >= 4 && Math.random() < 0.18) {
      statusAmp *= 1.6;
      isCrit = true;
    }

    // Armor reduction from armorShred & control⑤ boss toughness shred
    const bossArmorScale = e.kind === 'boss' && controlTier >= 5 ? 0.6 : 1;
    const effectiveArmor = Math.max(-6, e.armor * bossArmorScale - e.armorShred);
    const shredBonus = effectiveArmor < 0 ? 1 + Math.abs(effectiveArmor) * 0.04 : 1;
    const armorReduction = effectiveArmor > 0 ? effectiveArmor * 0.5 : 0;

    const effective = Math.max(isDot ? 0.4 : 2, rawDamage * statusAmp * shredBonus - armorReduction);

    // Impact squash, white-flash (0.11s), and directional micro-knockback
    if (!isDot) {
      e.hitFlash = 0.11;
      e.hitSquash = Math.min(0.32, e.hitSquash + (isCrit || effective >= 40 ? 0.24 : 0.18));
      const fromX = impactX ?? 0;
      const fromY = impactY ?? 0;
      const dx = e.x - fromX;
      const dy = e.y - fromY;
      const d = Math.hypot(dx, dy) || 1;
      e.hitDirX = dx / d;
      e.hitDirY = dy / d;

      // Crisp physical micro-recoil along hit vector (treasure stays on track)
      if (e.kind !== 'treasure') {
        const controlRed = e.kind === 'boss' && controlTier >= 5 ? 0.6 : 1;
        const resist = clamp(e.knockbackResist * controlRed, 0, 0.94);
        const microPush = (isCrit || effective >= 40 ? 5.2 : 2.8) * (1 - resist);
        e.x += e.hitDirX * microPush;
        e.y += e.hitDirY * microPush;
      }
    }

    // Independent Golden Shield absorption (金钟墨傀 / 幽冥裂阵尊): 60% damage reduction while shielded!
    let dealtToHp = effective;
    let shieldedHit = false;
    if (e.shield > 0) {
      shieldedHit = true;
      const reduced = Math.max(isDot ? 0.25 : 1.5, effective * 0.4);
      if (e.shield > reduced) {
        e.shield -= reduced;
        dealtToHp = 0;
      } else {
        const overflow = (reduced - e.shield) / 0.4;
        e.shield = 0;
        dealtToHp = overflow;

        // 破盾爆发: 42ms 顿帧 + 金屑碎钟 + 3s 2× 易伤!
        s.hitstopTimer = Math.max(s.hitstopTimer, 0.042);
        s.screenShake = Math.max(s.screenShake, 3.6);
        this.applyVuln(e, 3.0, 2.0);
        s.waveHighlights.shieldsBroken += 1;
        s.ripples.push({
          x: e.x,
          y: e.y,
          radius: e.radius * 0.6,
          maxRadius: e.radius + 78,
          color: PALETTE.gold,
          life: 0.56,
          maxLife: 0.56,
          style: 'shield_break',
          sides: 6,
        });
        this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 18);
        this.pushSealCallout(e.x, e.y - 24, '❖ 破盾！2×易伤', PALETTE.gold, 14.5, 1.15);
        this.audio.playShieldShatter();
      }
    }

    if (dealtToHp > 0) {
      e.hp -= dealtToHp;
    }

    if (source) {
      source.totalDamage += effective;
    }

    // Tactile hit audio
    if (!isDot && s.mode === 'play') {
      const heavy = isCrit || tag === 'thunder' || tag === 'synergy' || effective >= 42;
      this.audio.playEnemyHit(heavy);
    }

    // 紫冥灵钟: 蓄录域内雷伤 / 共鸣伤至 bellChargeMap
    const isBellFeedable =
      tag === 'thunder' ||
      tag === 'synergy' ||
      (source && SPIRIT_MAP[source.defId].school === 'thunder');
    if (isBellFeedable) {
      for (const ring of s.rings) {
        ring.slots.forEach((sp, slotIdx) => {
          if (!sp || sp.defId !== 'spirit_bell') return;
          const pos = getSlotPosition(ring, slotIdx);
          const domainR = sp.tier === 1 ? 175 : sp.tier === 2 ? 215 : 260;
          if (Math.hypot(e.x - pos.x, e.y - pos.y) <= domainR + e.radius) {
            const cap = 650 * getTierPowerScale(sp.tier);
            const cur = s.bellChargeMap.get(sp.uid) ?? 0;
            s.bellChargeMap.set(sp.uid, Math.min(cap, cur + effective));
          }
        });
      }
    }

    // 紫雷⑤ 紫霄神罚: 累计 12 次雷击免费降下小天雷
    if (!isDot && tag === 'thunder' && s.synergy.schools.thunder.tier >= 5) {
      s.thunderHitCounter += 1;
      if (s.thunderHitCounter >= 12) {
        s.thunderHitCounter = 0;
        const target = this.pickAutoThunderTarget();
        this.applyThunderImpact(target.x, target.y, 125, 42 + s.wave * 8, false);
        this.pushSealCallout(target.x, target.y - 24, '⚡ 紫霄神罚', PALETTE.violet, 13.5, 1.05);
      }
    }

    // 玄冰③ 极寒脆裂: 受减速/冻结的普通墨妖血量 < 22% 碎冰斩杀 (不对藏宝匣/首领生效)
    if (
      frostTier >= 3 &&
      e.hp > 0 &&
      e.kind !== 'boss' &&
      e.kind !== 'treasure' &&
      e.shield <= 0 &&
      (e.slowTimer > 0 || e.freezeTimer > 0) &&
      e.hp / e.maxHp < 0.22
    ) {
      e.hp = 0;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 6,
        maxRadius: 56,
        color: PALETTE.frost,
        life: 0.42,
        maxLife: 0.42,
        style: 'shatter',
        sides: 6,
      });
      this.spawnBurstParticles(e.x, e.y, '#a8d6f0', 10);

      if (frostTier >= 5) {
        const shardDmg = 24 + s.wave * 3;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU;
          this.spawnProjectile({
            kind: 'prism_beam',
            sourceSpiritId: 'synergy',
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 320,
            vy: Math.sin(a) * 320,
            speed: 320,
            damage: shardDmg,
            radius: 6,
            color: PALETTE.frost,
            secondaryColor: '#a8d6f0',
            life: 0.85,
            pierce: 2,
            targetId: null,
            turnRate: 0,
            aoeRadius: 0,
            angle: a,
            spin: 0,
            refracted: true,
          });
        }
      }
    }

    // Graded floating damage callouts
    if (!isDot) {
      const shownVal = shieldedHit && dealtToHp === 0 ? effective * 0.4 : effective;
      const highImpact = isCrit || e.vulnAmp >= 1.5 || tag === 'synergy' || shownVal >= 48;
      if (highImpact || shownVal >= 22 || e.kind === 'boss' || e.kind === 'treasure') {
        const col = shieldedHit && dealtToHp === 0
          ? PALETTE.gold
          : isCrit
            ? PALETTE.gold
            : e.vulnAmp >= 1.5
              ? PALETTE.cinnabar
              : source
                ? SPIRIT_MAP[source.defId].visual.primary
                : PALETTE.cinnabar;
        this.pushDamageNumber(e.x, e.y, shownVal, col, highImpact, highImpact ? 1.24 : 1);
      }
    }
  }

  private onEnemyDefeated(e: EnemyEntity): void {
    const s = this.state;

    // 1. 赤羽墨箭蓄力/冲锋中被截杀 -> 破锋!
    if (e.kind === 'spear' && (e.chargeTimer > 0 || e.dashActive > 0)) {
      this.pushSealCallout(e.x, e.y - 22, '✦ 破锋！', PALETTE.cinnabar, 13.5, 1.0);
    }

    // 2. 子母墨茧: 击破分裂出 3 只迅捷小墨蛉 (防递归)
    if (e.kind === 'splitter' && !e.isSplitChild) {
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 8,
        maxRadius: 48,
        color: '#6d4fa1',
        life: 0.45,
        maxLife: 0.45,
        style: 'poison',
      });
      this.spawnBurstParticles(e.x, e.y, '#6d4fa1', 12);
      const childScale = Math.max(0.45, (e.maxHp * 0.25) / ENEMY_DEFS.wisp.baseHp);
      for (let k = 0; k < 3; k++) {
        const oa = (k / 3) * TAU + Math.random() * 0.4;
        this.spawnEnemy('wisp', childScale, 1.32, undefined, {
          x: e.x + Math.cos(oa) * 18,
          y: e.y + Math.sin(oa) * 18,
          isSplitChild: true,
          rewardOverride: 0,
        });
      }
    }

    // 3. 青瘴巫灯: 击杀爆出净墨青环反伤友妖!
    if (e.kind === 'healer') {
      const blastR = 128;
      const blastDmg = 36 + s.wave * 9;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 10,
        maxRadius: blastR,
        color: PALETTE.celadon,
        life: 0.58,
        maxLife: 0.58,
        style: 'lotus',
      });
      this.spawnBurstParticles(e.x, e.y, PALETTE.celadon, 14);
      this.pushSealCallout(e.x, e.y - 22, '✦ 净墨反爆！', PALETTE.celadon, 13.5, 1.05);
      for (const other of s.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= blastR + other.radius) {
          this.damageEnemy(other, blastDmg, undefined, 'synergy', false, e.x, e.y);
        }
      }
    }

    // 4. 影墨折鬼: 受控状态下击杀 -> 诛影! (+2 额外灵石)
    let bonusSpecialEssence = 0;
    if (
      e.kind === 'blinker' &&
      (e.slowTimer > 0 || e.freezeTimer > 0 || e.stunTimer > 0 || e.poisonStacks > 0)
    ) {
      bonusSpecialEssence += 2;
      this.pushSealCallout(e.x, e.y - 22, '✦ 诛影！+2石', '#465878', 13.5, 1.05);
    }

    // 5. 赤煞自爆符: 半路击破触发半径 110 巨型殉爆反炸全片妖物 + 38ms 顿帧!
    if (e.kind === 'bomber') {
      const blastR = 110;
      const blastDmg = 46 + s.wave * 13;
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.038);
      s.screenShake = Math.max(s.screenShake, 4.2);
      s.waveHighlights.bombersDetonated += 1;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 12,
        maxRadius: blastR,
        color: '#d4482f',
        life: 0.62,
        maxLife: 0.62,
        style: 'bomber',
      });
      this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 20);
      this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 10);
      this.pushSealCallout(e.x, e.y - 24, '❖ 引爆！', '#d4482f', 15, 1.1);
      this.audio.playBomberBlast();
      for (const other of s.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= blastR + other.radius) {
          this.damageEnemy(other, blastDmg, undefined, 'flame', false, e.x, e.y);
          this.pushEnemyOutward(other, 56, 0.65);
        }
      }
    }

    // 6. 墨毒幽莲: 宿主阵亡时触发墨莲爆破并传染毒层 (T3 触发二次绽放)
    if (e.poisonStacks > 0) {
      const woodMult = s.synergy.schools.wood.tier >= 2 ? 1.25 : 1.0;
      const bloomDmg = (14 + e.poisonStacks * 11) * woodMult;
      const spreadStacks = Math.max(1, Math.ceil(e.poisonStacks * 0.7));
      let hasT3Lotus = false;
      for (const r of s.rings) {
        for (const sp of r.slots) {
          if (sp && sp.defId === 'ink_lotus' && sp.tier === 3) hasT3Lotus = true;
        }
      }

      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 8,
        maxRadius: 96,
        color: '#2f7a5c',
        life: 0.55,
        maxLife: 0.55,
        style: 'poison',
      });
      this.spawnBurstParticles(e.x, e.y, '#6b4c8e', 10);

      for (const other of s.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 96 + other.radius) {
          this.damageEnemy(other, bloomDmg, undefined, 'poison', false, e.x, e.y);
          this.applyPoison(other, spreadStacks, Math.max(8, e.poisonDps), 4.2, hasT3Lotus ? 3 : 2);
        }
      }

      if (hasT3Lotus) {
        s.delayedEchoes.push({
          id: nextUid('echo'),
          delay: 0.28,
          kind: 'lotus_bloom',
          x: e.x,
          y: e.y,
          radius: 112,
          power: bloomDmg * 0.78,
          color: '#6b4c8e',
          stacks: Math.max(1, Math.floor(spreadStacks * 0.6)),
          tier: 3,
        });
      }
    }

    // 7. 流火③ 炎爆殉燃: 灼墨墨妖阵亡时发生烈焰引爆并传染火毒
    if (e.burnTimer > 0 && s.synergy.schools.flame.tier >= 3) {
      const aoeR = s.synergy.schools.flame.tier >= 4 ? 115 : 90;
      const expDmg = (24 + e.burnDps * 1.8) * s.synergy.triAmpMultiplier;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 10,
        maxRadius: aoeR,
        color: '#cf572c',
        life: 0.48,
        maxLife: 0.48,
        style: 'flame',
      });
      this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 10);
      for (const other of s.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= aoeR + other.radius) {
          this.damageEnemy(other, expDmg, undefined, 'flame', false, e.x, e.y);
          this.applyBurn(other, 3.0, Math.max(9, e.burnDps));
        }
      }
    }

    // 8. 鎏金藏宝匣: 60ms 顿帧 + 满载金石雨!
    let treasureTotalEssence = 0;
    if (e.kind === 'treasure') {
      treasureTotalEssence = 8 + Math.min(6, Math.floor(s.wave * 0.6));
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.06);
      s.screenShake = Math.max(s.screenShake, 4.5);
      s.waveHighlights.treasuresSlain += 1;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 12,
        maxRadius: 118,
        color: PALETTE.gold,
        life: 0.72,
        maxLife: 0.72,
        style: 'treasure',
      });
      this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 28);
      this.pushSealCallout(e.x, e.y - 26, `❖ 满载！+${treasureTotalEssence}石`, PALETTE.gold, 16, 1.45);
      this.audio.playTreasureJackpot();
    }

    // 9. 巨型首领破印: 110ms 顿帧 + 强震屏 + +6 永久道韵!
    if (e.kind === 'boss') {
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.11);
      s.screenShake = Math.max(s.screenShake, 7.5);
      s.waveHighlights.bossesSlain += 1;
      s.ripples.push({
        x: e.x,
        y: e.y,
        radius: 20,
        maxRadius: 185,
        color: PALETTE.cinnabar,
        life: 0.9,
        maxLife: 0.9,
        style: 'boss',
        sides: 6,
      });
      this.spawnBurstParticles(e.x, e.y, PALETTE.gold, 24);
      if (s.mode === 'play') {
        this.meta.daoEssence += 6;
        this.meta.totalEarnedDao += 6;
        s.bossDaoBonus += 6;
        saveMetaProfile(this.meta);
        this.pushSealCallout(0, -CORE_RADIUS - 36, '❖ 破印！+6 道韵', PALETTE.cinnabar, 18, 1.8);
      }
      this.audio.playBossSlain();
    }

    const burstColor =
      e.kind === 'boss'
        ? PALETTE.cinnabar
        : e.kind === 'treasure'
          ? PALETTE.gold
          : ENEMY_DEFS[e.kind].accentColor;
    this.spawnBurstParticles(e.x, e.y, burstColor, e.kind === 'boss' ? 30 : 9);

    if (s.inkSplatters.length > 42) {
      s.inkSplatters.shift();
    }
    const baseR = e.kind === 'boss' ? 38 : e.kind === 'ward' || e.kind === 'shielder' ? 22 : 14;
    const lobeCount = e.kind === 'boss' ? 8 : 5;
    const lobes: Array<{ angle: number; dist: number; r: number }> = [];
    for (let k = 0; k < lobeCount; k++) {
      lobes.push({
        angle: (k / lobeCount) * TAU + (Math.random() - 0.5) * 0.6,
        dist: baseR * (0.45 + Math.random() * 0.85),
        r: baseR * (0.22 + Math.random() * 0.34),
      });
    }
    s.inkSplatters.push({
      x: e.x,
      y: e.y,
      radius: baseR,
      life: e.kind === 'boss' ? 7.0 : 4.8,
      maxLife: e.kind === 'boss' ? 7.0 : 4.8,
      color: e.kind === 'boss' ? '#6b271e' : e.kind === 'treasure' ? '#b37d1e' : PALETTE.ink,
      rotation: Math.random() * TAU,
      lobes,
    });

    if (s.mode === 'gallery') return;

    s.totalKills += 1;
    if (
      e.kind === 'ward' ||
      e.kind === 'shielder' ||
      e.kind === 'healer' ||
      e.kind === 'treasure' ||
      e.kind === 'boss'
    ) {
      s.elitesSlain += 1;
    }
    if (!e.isSplitChild) {
      s.waveDefeatedEnemies = Math.min(s.waveTotalEnemies, s.waveDefeatedEnemies + 1);
    }

    this.recordKillStreak(e.x, e.y);

    let gainedEssence = (e.kind === 'treasure' ? treasureTotalEssence : e.reward) + bonusSpecialEssence;

    const bountyStacks = s.passives.bounty_kill ?? 0;
    if (bountyStacks > 0 && s.totalKills % 5 === 0) {
      const bounty = bountyStacks * 2;
      gainedEssence += bounty;
      this.pushSealCallout(e.x, e.y - 12, `+${bounty} 灵石`, PALETTE.gold, 12, 0.9);
    }

    if (gainedEssence > 0) {
      if (e.kind === 'treasure' || e.kind === 'boss' || gainedEssence >= 2) {
        const orbCount =
          e.kind === 'treasure'
            ? 10
            : e.kind === 'boss'
              ? 12
              : Math.min(6, Math.max(2, gainedEssence));
        this.spawnEssenceOrbs(e.x, e.y, gainedEssence, orbCount);
      } else {
        s.essence += gainedEssence;
        this.bumpUi();
      }
    }
  }

  private damageCore(amount: number): void {
    const s = this.state;
    const hadShield = s.coreShield > 0;

    // 4-grade exact formation core damage reduction (stackable!)
    let reducedAmount = amount;
    if (this.hasFormation('taiji_flame')) reducedAmount *= 0.75;
    if (this.hasFormation('ren_yin_yang_yin')) reducedAmount *= 0.85;
    if (this.hasFormation('ren_bamboo_ward')) reducedAmount *= 0.9;

    s.coreHitFlash = 1.0;
    s.screenShake = Math.max(s.screenShake, 5.5);
    this.audio.playCoreHit();

    // 伏雷镇杵: 阵眼或护盾承伤时自动反劈连锁天雷!
    for (const ring of s.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        if (!sp || sp.defId !== 'thunder_pillar') return;
        if (this.pillarRetaliateCooldowns.has(sp.uid)) return;
        const pos = getSlotPosition(ring, slotIdx);
        this.triggerThunderPillarRetaliation(sp, pos.x, pos.y, null);
      });
    }

    // 护盾反震 relic + 护体③ 带盾反震 (+ 竹杵镇心反震增伤 +30%)
    const thornsStacks = s.passives.shield_thorns ?? 0;
    const guardReflect = s.synergy.roles.guard.tier >= 3 && hadShield && this.guardReflectCooldown <= 0;
    if (thornsStacks > 0 || guardReflect) {
      if (guardReflect) this.guardReflectCooldown = 1.2;
      const bambooReflectAmp = this.hasFormation('ren_bamboo_ward') ? 1.3 : 1;
      const shockDmg =
        (34 * thornsStacks + (guardReflect ? 26 : 0)) * (1 + s.wave * 0.12) * bambooReflectAmp;
      s.ripples.push({
        x: 0,
        y: 0,
        radius: CORE_RADIUS,
        maxRadius: 195,
        color: PALETTE.gold,
        life: 0.52,
        maxLife: 0.52,
        style: 'quadrant',
        sides: 6,
      });
      for (const e of s.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x, e.y) <= 195 + e.radius) {
          this.damageEnemy(e, shockDmg, undefined, 'synergy');
          this.pushEnemyOutward(e, 52, 0.6);
        }
      }
    }

    let remain = reducedAmount;
    if (s.coreShield > 0) {
      const absorbed = Math.min(s.coreShield, remain);
      s.coreShield -= absorbed;
      remain -= absorbed;
    }

    // 护体④ 破盾震岳: 护盾击破瞬间全屏鎏金震退 (CD 8s)
    if (
      hadShield &&
      s.coreShield <= 0 &&
      s.synergy.roles.guard.tier >= 4 &&
      s.schoolTimers.guardBreakCooldown <= 0
    ) {
      s.schoolTimers.guardBreakCooldown = 8.0;
      s.screenShake = Math.max(s.screenShake, 7.5);
      s.ripples.push({
        x: 0,
        y: 0,
        radius: CORE_RADIUS,
        maxRadius: WORLD_RADIUS,
        color: PALETTE.gold,
        life: 0.78,
        maxLife: 0.78,
        style: 'quadrant',
        sides: 8,
      });
      for (const e of s.enemies) {
        if (e.hp <= 0) continue;
        this.damageEnemy(e, 45 + s.wave * 8, undefined, 'synergy');
        this.pushEnemyOutward(e, e.kind === 'boss' ? 40 : 110, 0.55);
      }
      this.pushSealCallout(0, -CORE_RADIUS - 36, '❖ 破盾震岳！', PALETTE.gold, 15, 1.25);
    }

    if (remain > 0) {
      s.coreHp = Math.max(0, s.coreHp - remain);
    }

    if (s.coreHp <= 0) {
      s.phase = 'defeat';
      this.settleCurrentRun(false);
      this.bumpUi();
    }
  }

  private checkWaveCompletion(): void {
    const s = this.state;
    if (s.mode !== 'play' || s.phase !== 'combat') return;
    if (s.pendingSpawns.length > 0 || s.enemies.length > 0) return;

    // Bank any remaining flying essence orbs cleanly before transitioning to Draft
    for (const orb of s.essenceOrbs) {
      s.essence += orb.value;
    }
    s.essenceOrbs = [];

    const bonuses = computeMetaBonuses(this.meta);
    const waveDef = getWaveDef(s.wave);
    const bonus =
      waveDef.clearBonus +
      (s.passives.essence_flow ?? 0) * 4 +
      (s.passives.endless_fortune ?? 0) * 2;
    s.essence += bonus;
    if (bonuses.waveEndHeal > 0 && s.coreHp < s.coreMaxHp) {
      this.healCore(bonuses.waveEndHeal, false);
    }
    s.coreShield = Math.round(s.coreShield * 0.5);
    s.projectiles = [];
    s.bolts = [];
    s.delayedEchoes = [];
    s.orbitalLocks = [];
    s.synergy.orbitalLocks = s.orbitalLocks;

    s.phase = 'draft';
    s.draftOptions = this.generateDraftOptions();
    this.audio.playWaveClear();
    this.bumpUi();
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number): void {
    const s = this.state;
    for (let i = 0; i < count; i++) {
      if (s.particles.length > 260) s.particles.shift();
      const a = Math.random() * TAU;
      const spd = 28 + Math.random() * 95;
      const life = 0.35 + Math.random() * 0.42;
      s.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 3.4,
        color,
        life,
        maxLife: life,
        shape: i % 3 === 0 ? 'diamond' : 'dot',
        angle: a,
        spin: (Math.random() - 0.5) * 6,
      });
    }
  }

  private stepVfx(dt: number): void {
    const s = this.state;
    for (let i = s.bolts.length - 1; i >= 0; i--) {
      s.bolts[i].life -= dt;
      if (s.bolts[i].life <= 0) s.bolts.splice(i, 1);
    }
    for (let i = s.ripples.length - 1; i >= 0; i--) {
      const r = s.ripples[i];
      r.life -= dt;
      if (r.life <= 0) {
        s.ripples.splice(i, 1);
        continue;
      }
      const rate = r.style === 'yin' ? 4.8 : 6.5;
      r.radius = r.radius + (r.maxRadius - r.radius) * Math.min(1, dt * rate);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        s.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.angle += p.spin * dt;
    }
    for (let i = s.inkSplatters.length - 1; i >= 0; i--) {
      s.inkSplatters[i].life -= dt;
      if (s.inkSplatters[i].life <= 0) {
        s.inkSplatters.splice(i, 1);
      }
    }
    for (let i = s.callouts.length - 1; i >= 0; i--) {
      const c = s.callouts[i];
      c.life -= dt;
      if (c.life <= 0) {
        s.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= 0.96;
    }
  }
}
