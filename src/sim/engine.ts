import { AudioSynth } from '../audio/synth.ts';
import { GALLERY_PRESETS } from '../data/gallery.ts';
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
import { ENEMY_DEFS, PASSIVE_DEFS, PASSIVE_LIST, getWaveDef } from '../data/waves.ts';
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
  DraftOption,
  EnemyEntity,
  EnemyKind,
  GameMode,
  GamePhase,
  GameState,
  MergeCandidate,
  PassiveId,
  ProjectileEntity,
  RingDirection,
  RingIndex,
  RingState,
  ShopOffer,
  SlotRef,
  SpiritId,
  SpiritInstance,
  SpiritTier,
  TutorialStep,
} from '../types/game.ts';
import {
  TAU,
  computeSlotHaste,
  distancePointToSegment,
  evaluateSynergies,
  getRingRadius,
  getSlotPosition,
  isPointInTriangle,
} from './synergy.ts';

const TUTORIAL_STORAGE_KEY = 'aura_array_tutorial_done_v1';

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
  thunderCooldown: number;
  thunderMaxCooldown: number;
  rings: [RingState, RingState, RingState];
  bench: Array<SpiritInstance | null>;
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

  constructor(audio: AudioSynth) {
    this.audio = audio;
    this.meta = loadMetaProfile();
    this.state = this.createInitialState();
    this.enterTitleHub(false);
  }

  getMetaBonuses(): ComputedMetaBonuses {
    return computeMetaBonuses(this.meta);
  }

  hasActiveRun(): boolean {
    if (this.state.mode === 'play') {
      return this.state.phase === 'prep' || this.state.phase === 'combat' || this.state.phase === 'draft';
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

  buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const ok = purchaseMetaUpgrade(this.meta, id);
    if (!ok) return false;
    this.audio.playMetaUpgrade();
    this.bumpUi();
    return true;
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

      thunderCooldown: 0,
      thunderMaxCooldown: bonuses.thunderCooldown,
      thunderFlash: 0,
      screenShake: 0,

      runSettled: false,
      lastRunSummary: null,

      rings: [
        { index: 0, angle: -Math.PI / 2, dir: RING_CONFIGS[0].defaultDir, slots: Array(4).fill(null) },
        { index: 1, angle: -Math.PI / 2, dir: RING_CONFIGS[1].defaultDir, slots: Array(6).fill(null) },
        { index: 2, angle: -Math.PI / 2, dir: RING_CONFIGS[2].defaultDir, slots: Array(8).fill(null) },
      ],
      bench: Array(BENCH_SIZE).fill(null),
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

      synergy: {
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
      },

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

      uiVersion: 1,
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
        thunderCooldown: s.thunderCooldown,
        thunderMaxCooldown: s.thunderMaxCooldown,
        rings: [s.rings[0], s.rings[1], s.rings[2]],
        bench: [...s.bench],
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

    // Load an iconic, serene rotating geometric cultivation formation as live backdrop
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

    evaluateSynergies(s);
    this.syncShieldArcs();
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
    s.thunderCooldown = saved.thunderCooldown;
    s.thunderMaxCooldown = saved.thunderMaxCooldown;
    s.rings = saved.rings;
    s.bench = saved.bench;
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

    evaluateSynergies(s);
    this.syncShieldArcs();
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
    s.thunderCooldown = 0;
    s.thunderMaxCooldown = bonuses.thunderCooldown;
    s.thunderFlash = 0;
    s.screenShake = 0;
    s.runSettled = false;
    s.lastRunSummary = null;
    s.passives = {};
    s.draftOptions = [];
    s.selectedSlot = null;
    s.hoveredSlot = null;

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

    // Give a balanced, immediately satisfying starter formation so player sees synergy right away
    const starterSwordTier: SpiritTier = bonuses.openingRelicLevel >= 2 ? 2 : 1;
    s.rings[0].slots[0] = this.createSpirit('celadon_sword', starterSwordTier);
    s.rings[1].slots[0] = this.createSpirit('cinnabar_spring', 1);
    s.rings[2].slots[0] = this.createSpirit('frost_halo', 1);
    s.bench[0] = this.createSpirit('celadon_sword', 1);

    // Opening Relic meta upgrade grants starter relics!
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

    this.refreshShopOffers(false);
    evaluateSynergies(s);
    this.trackPeakSynergies();
    this.syncShieldArcs();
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
    s.pendingSpawns = [];
    s.synergy.alignmentRays = [];
    s.alignmentCooldowns.clear();
    s.waveTotalEnemies = 0;
    s.waveSpawnedEnemies = 0;
    s.waveDefeatedEnemies = 0;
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

    for (const p of preset.placements) {
      const ring = s.rings[p.ring];
      if (p.slot >= 0 && p.slot < ring.slots.length) {
        ring.slots[p.slot] = this.createSpirit(p.defId, p.tier);
      }
    }

    evaluateSynergies(s);
    this.syncShieldArcs();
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
    const ring = this.state.rings[ringIndex];
    ring.dir = (ring.dir === 1 ? -1 : 1) as RingDirection;
    this.audio.playSwap();
    if (this.state.mode === 'play' && this.state.tutorialStep === 3) {
      this.state.tutorialStep = 4;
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
    return this.state.rings[ref.ring].slots[ref.slot] ?? null;
  }

  private setSlotContent(ref: SlotRef, spirit: SpiritInstance | null): void {
    if (ref.kind === 'bench') {
      this.state.bench[ref.index] = spirit;
    } else {
      this.state.rings[ref.ring].slots[ref.slot] = spirit;
    }
  }

  canEditFormation(): boolean {
    return this.state.mode === 'play' && this.state.phase === 'prep';
  }

  selectOrMoveSlot(target: SlotRef): boolean {
    const s = this.state;
    const targetSpirit = this.getSlotContent(target);

    if (!this.canEditFormation()) {
      // Outside prep phase, clicking inspects the spirit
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

    const moved = this.moveOrSwapSlots(s.selectedSlot, target);
    s.selectedSlot = null;
    this.bumpUi();
    return moved;
  }

  moveOrSwapSlots(from: SlotRef, to: SlotRef): boolean {
    if (!this.canEditFormation()) return false;
    if (this.sameSlot(from, to)) return false;

    const src = this.getSlotContent(from);
    if (!src) return false;
    const dst = this.getSlotContent(to);

    this.setSlotContent(to, src);
    this.setSlotContent(from, dst);

    if (to.kind === 'ring') {
      this.audio.playPlace(to.ring);
      const pos = getSlotPosition(this.state.rings[to.ring], to.slot);
      this.spawnBurstParticles(pos.x, pos.y, SPIRIT_MAP[src.defId].visual.primary, 10);
    } else {
      this.audio.playSwap();
    }

    evaluateSynergies(this.state);
    this.syncShieldArcs();
    if (this.state.autoMerge) {
      this.performAllMerges();
    }
    // Step 1 tutorial completion: placing a spirit onto a ring slot (ideally forming 对角连携)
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
    if (!this.canEditFormation()) return false;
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

    evaluateSynergies(this.state);
    this.trackPeakSynergies();
    this.syncShieldArcs();
    if (this.state.autoMerge) {
      this.performAllMerges();
    }
    this.bumpUi();
    return true;
  }

  sellSpiritAt(ref: SlotRef): boolean {
    if (!this.canEditFormation()) return false;
    const spirit = this.getSlotContent(ref);
    if (!spirit) return false;

    // Prevent selling the very last spirit on board + bench
    const totalCount = this.countAllSpirits();
    if (totalCount <= 1) return false;

    const def = SPIRIT_MAP[spirit.defId];
    const refund = Math.max(2, Math.round(def.cost * (spirit.tier === 1 ? 0.6 : spirit.tier === 2 ? 1.5 : 3.2)));
    this.setSlotContent(ref, null);
    this.state.essence += refund;
    if (this.state.selectedSlot && this.sameSlot(this.state.selectedSlot, ref)) {
      this.state.selectedSlot = null;
    }
    this.audio.playSwap();
    evaluateSynergies(this.state);
    this.syncShieldArcs();
    this.bumpUi();
    return true;
  }

  sameSlot(a: SlotRef, b: SlotRef): boolean {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'bench' && b.kind === 'bench') return a.index === b.index;
    if (a.kind === 'ring' && b.kind === 'ring') return a.ring === b.ring && a.slot === b.slot;
    return false;
  }

  countAllSpirits(): number {
    let count = 0;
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

  addSpiritToBenchOrRing(defId: SpiritId, tier: SpiritTier = 1): SlotRef | null {
    const emptyBench = this.findEmptyBenchIndex();
    if (emptyBench !== -1) {
      this.state.bench[emptyBench] = this.createSpirit(defId, tier);
      if (this.state.autoMerge) this.performAllMerges();
      this.bumpUi();
      return { kind: 'bench', index: emptyBench };
    }
    // Fallback to an open ring slot
    for (const ring of this.state.rings) {
      const idx = ring.slots.findIndex((s) => s === null);
      if (idx !== -1) {
        ring.slots[idx] = this.createSpirit(defId, tier);
        evaluateSynergies(this.state);
        this.syncShieldArcs();
        if (this.state.autoMerge) this.performAllMerges();
        this.bumpUi();
        return { kind: 'ring', ring: ring.index, slot: idx };
      }
    }
    return null;
  }

  findMergeCandidates(): MergeCandidate[] {
    const groups = new Map<string, { defId: SpiritId; tier: SpiritTier; locations: SlotRef[] }>();

    // Prefer keeping ring placements first so merged unit stays on board!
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

      const upgraded = this.createSpirit(c.defId, nextTier);
      upgraded.castFlash = 1.0;

      this.setSlotContent(keepRef, upgraded);
      this.setSlotContent(consumeA, null);
      this.setSlotContent(consumeB, null);

      this.state.totalMerges += 1;
      this.state.essence += 1; // 3-of-a-kind merge rebate bonus!
      mergedCount += 1;
      this.audio.playMerge(nextTier);

      if (keepRef.kind === 'ring') {
        const pos = getSlotPosition(this.state.rings[keepRef.ring], keepRef.slot);
        const color = SPIRIT_MAP[c.defId].visual.primary;
        this.state.ripples.push({
          x: pos.x,
          y: pos.y,
          radius: 10,
          maxRadius: 76,
          color,
          life: 0.72,
          maxLife: 0.72,
          style: 'merge',
        });
        this.spawnBurstParticles(pos.x, pos.y, PALETTE.gold, 24);
        this.pushSealCallout(
          pos.x,
          pos.y - 18,
          `${SPIRIT_MAP[c.defId].name} 三合一升${nextTier}阶 (+1石)`,
          PALETTE.gold,
          13.5,
          1.4
        );
      }
    }
    if (mergedCount > 0) {
      evaluateSynergies(this.state);
      this.syncShieldArcs();
      this.bumpUi();
    }
    return mergedCount;
  }

  getRerollCost(): number {
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);
    return Math.max(1, s.rerollCost - (s.passives.essence_flow ?? 0) - bonuses.shopRerollDiscount);
  }

  refreshShopOffers(chargeCost: boolean): boolean {
    const s = this.state;
    const bonuses = computeMetaBonuses(this.meta);
    const cost = this.getRerollCost();
    if (chargeCost) {
      if (!this.canEditFormation() || s.essence < cost) return false;
      s.essence -= cost;
      this.audio.playSwap();
    }
    const offers: ShopOffer[] = [];
    const pool = [...SPIRIT_DEFS];
    for (let i = 0; i < 3; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const def = pool.splice(idx, 1)[0] ?? pickRandom(SPIRIT_DEFS);
      const isTier2 =
        bonuses.shopTier2Chance > 0 &&
        s.wave >= 1 &&
        Math.random() < bonuses.shopTier2Chance;
      const tier: SpiritTier = isTier2 ? 2 : 1;
      offers.push({
        id: nextUid('shop'),
        defId: def.id,
        tier,
        cost: isTier2 ? Math.round(def.cost * 1.9) : def.cost,
        purchased: false,
      });
    }
    s.shop = offers;
    this.bumpUi();
    return true;
  }

  buyShopOffer(offerId: string): boolean {
    if (!this.canEditFormation()) return false;
    const s = this.state;
    const offer = s.shop.find((o) => o.id === offerId);
    if (!offer || offer.purchased || s.essence < offer.cost) return false;

    // Check if there is space OR if buying will immediately auto-merge when 2 copies already exist
    const hasSpace =
      this.findEmptyBenchIndex() !== -1 ||
      s.rings.some((r) => r.slots.some((slot) => slot === null));
    if (!hasSpace) return false;

    s.essence -= offer.cost;
    offer.purchased = true;
    this.addSpiritToBenchOrRing(offer.defId, offer.tier);
    this.audio.playPlace(offer.tier === 2 ? 0 : 1);
    if (s.tutorialStep === 2) {
      s.tutorialStep = 3;
    }
    this.bumpUi();
    return true;
  }

  startWave(): boolean {
    const s = this.state;
    if (s.mode !== 'play' || s.phase !== 'prep') return false;
    if (this.countBoardSpirits() === 0) return false;

    s.phase = 'combat';
    s.selectedSlot = null;
    s.thunderCooldown = 0;
    s.thunderMaxCooldown = computeMetaBonuses(this.meta).thunderCooldown;
    if (s.tutorialStep > 0) {
      s.tutorialStep = 0;
      writeTutorialDone(true);
    }
    s.waveElapsed = 0;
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
        });
      }
    }
    queue.sort((a, b) => a.time - b.time);
    s.pendingSpawns = queue;
    s.waveTotalEnemies = queue.length;
    s.waveSpawnedEnemies = 0;
    s.waveDefeatedEnemies = 0;

    // Reset spirit cooldowns slightly staggered for lively start
    for (const ring of s.rings) {
      ring.slots.forEach((sp, idx) => {
        if (!sp) return;
        const def = SPIRIT_MAP[sp.defId];
        sp.maxCooldown = def.cooldown * getTierCooldownScale(sp.tier);
        sp.cooldown = 0.15 + (idx % 3) * 0.12;
      });
    }

    evaluateSynergies(s);
    this.syncShieldArcs();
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
    });

    this.bumpUi();
    return true;
  }

  private generateDraftOptions(): DraftOption[] {
    const s = this.state;
    const options: DraftOption[] = [];

    // Card 1: Spirit Artifact (higher waves can offer Tier 2 spirits!)
    const spiritDef = pickRandom(SPIRIT_DEFS);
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

    // Card 2: Build-defining Array Relic (阵道奇遇) prioritized over standard passives
    const availablePassives = PASSIVE_LIST.filter(
      (p) => (s.passives[p.id] ?? 0) < p.maxStacks
    );
    const featuredIds: PassiveId[] = [
      'sword_split',
      'triple_echo',
      'bounty_kill',
      'thunder_chain',
      'shield_thorns',
    ];
    const featuredAvailable = availablePassives.filter((p) => featuredIds.includes(p.id));
    if (availablePassives.length > 0) {
      const pool =
        featuredAvailable.length > 0 && Math.random() < 0.65
          ? featuredAvailable
          : availablePassives;
      const p = pickRandom(pool);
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

    // Card 3: Spiritual Essence & Core Mending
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
      const placed = this.addSpiritToBenchOrRing(opt.spiritId, opt.tier);
      if (!placed) {
        // Full board + bench fallback converts into generous essence
        s.essence += SPIRIT_MAP[opt.spiritId].cost * (opt.tier === 2 ? 2 : 1);
      }
      this.audio.playPlace(0);
    } else if (opt.kind === 'essence') {
      s.essence += opt.amount;
      s.coreHp = Math.min(s.coreMaxHp, s.coreHp + opt.healAmount);
      s.coreHealFlash = 0.8;
      this.audio.playWaveClear();
    } else if (opt.kind === 'passive') {
      this.applyPassive(opt.passiveId);
      this.audio.playMerge(2);
    }

    s.draftOptions = [];
    s.wave += 1;
    s.phase = 'prep';
    this.refreshShopOffers(false);
    evaluateSynergies(s);
    this.syncShieldArcs();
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
      s.coreHp = Math.min(s.coreMaxHp, s.coreHp + 35);
      s.coreShield += 20;
      s.coreHealFlash = 1.0;
    }
  }

  private countActiveSynergies(): number {
    const syn = this.state.synergy;
    let count = 0;
    if (syn.oppositions.length > 0) count += 1;
    if (syn.triads.length > 0) count += 1;
    if (syn.quadrants.length > 0) count += 1;
    if (syn.hexagramActive) count += 1;
    if (syn.baguaActive) count += 1;
    if (syn.alignmentCount > 0) count += 1;
    if (syn.taijiActive) count += 1;
    if (syn.swordArrayActive) count += 1;
    if (syn.frostThunderActive) count += 1;
    if (syn.flameGuardActive) count += 1;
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
    // Find densest enemy cluster (bias slightly toward enemies closer to the Core)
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
        ? { x: clamp(worldX, -WORLD_RADIUS, WORLD_RADIUS), y: clamp(worldY, -WORLD_RADIUS, WORLD_RADIUS) }
        : this.pickAutoThunderTarget();

    s.thunderMaxCooldown = bonuses.thunderCooldown;
    s.thunderCooldown = s.thunderMaxCooldown;
    s.thunderFlash = 1.0;
    s.screenShake = Math.max(s.screenShake, 7.5);
    this.audio.playThunderStrike();

    const radius = bonuses.thunderRadius;
    const damage = (58 + s.wave * 11) * bonuses.thunderDamageMult;

    this.applyThunderImpact(target.x, target.y, radius, damage, true);

    // Energize nearby spirits so they immediately follow up!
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

    // 雷击连环 relic: chain extra secondary thunder strikes onto nearby enemies!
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

    // Dramatic gilded-jade calligraphy lightning bolts from above & from Core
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
        this.damageEnemy(e, damage);
        e.vulnTimer = Math.max(e.vulnTimer, 2.8);
        e.vulnAmp = Math.max(e.vulnAmp, 1.3);
        const outAngle = Math.atan2(e.y, e.x);
        const push = (e.kind === 'boss' ? 18 : 48) * (1 - e.knockbackResist * 0.65);
        e.x += Math.cos(outAngle) * push;
        e.y += Math.sin(outAngle) * push;
        if (hits < 4 && s.callouts.length < 14) {
          s.callouts.push({
            x: e.x + (Math.random() - 0.5) * 14,
            y: e.y - 10,
            vy: -38,
            text: `-${Math.round(damage)}`,
            color: PALETTE.cinnabar,
            life: 0.72,
            maxLife: 0.72,
            size: 13,
          });
        }
        hits += 1;
      }
    }

    if (primary && s.callouts.length < 14) {
      s.callouts.push({
        x: tx,
        y: ty - 24,
        vy: -28,
        text: hits > 0 ? `天雷落阵 · 破 ${hits}` : '天雷落阵！',
        color: PALETTE.gold,
        life: 1.05,
        maxLife: 1.05,
        size: 15,
      });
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

  step(rawDt: number): void {
    const s = this.state;
    const clampedDt = Math.min(0.05, Math.max(0, rawDt));
    if (s.paused) return;

    const dt = clampedDt * (s.phase === 'combat' || s.mode === 'gallery' ? s.speedMultiplier : 1);
    s.time += dt;

    // Visual flashes & screen shake decay smoothly in all phases
    s.coreHitFlash = Math.max(0, s.coreHitFlash - clampedDt * 2.8);
    s.coreHealFlash = Math.max(0, s.coreHealFlash - clampedDt * 2.2);
    s.thunderFlash = Math.max(0, s.thunderFlash - clampedDt * 2.4);
    s.screenShake = Math.max(0, s.screenShake - clampedDt * 38);

    // Title Hub: serene rotating living cultivation array backdrop (no enemies)
    if (s.mode === 'title') {
      for (const ring of s.rings) {
        const cfg = RING_CONFIGS[ring.index];
        ring.angle = (ring.angle + cfg.baseSpeed * ring.dir * 0.48 * clampedDt + TAU) % TAU;
      }
      evaluateSynergies(s);
      this.syncShieldArcs();
      this.stepVfx(clampedDt);
      return;
    }

    const bonuses = computeMetaBonuses(this.meta);
    const isLive = s.mode === 'gallery' || s.phase === 'combat';

    if (isLive) {
      if (s.mode === 'play' && s.thunderCooldown > 0) {
        s.thunderCooldown = Math.max(0, s.thunderCooldown - dt);
      }
      const hasteRot = (1 + (s.passives.haste_all ?? 0) * 0.08) * (s.mode === 'play' ? bonuses.ringSpeedMult : 1);
      for (const ring of s.rings) {
        const cfg = RING_CONFIGS[ring.index];
        ring.angle = (ring.angle + cfg.baseSpeed * ring.dir * hasteRot * dt + TAU) % TAU;
      }
    }

    evaluateSynergies(s);
    this.trackPeakSynergies();
    this.syncShieldArcs();

    // Update spirits castFlash decay
    for (const ring of s.rings) {
      for (const sp of ring.slots) {
        if (sp && sp.castFlash > 0) {
          sp.castFlash = Math.max(0, sp.castFlash - dt * 2.6);
        }
      }
    }

    if (isLive) {
      this.stepSpawning(dt);
      this.stepSpirits(dt);
      this.stepSynergyEffects(dt);
      this.stepProjectiles(dt);
      this.stepEnemies(dt);
      this.checkWaveCompletion();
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
        const kind: EnemyKind = roll < 0.52 ? 'wisp' : roll < 0.8 ? 'spear' : 'ward';
        this.spawnEnemy(kind, 2.2, 0.92);
      }
      return;
    }

    s.waveElapsed += dt;
    while (s.pendingSpawns.length > 0 && s.pendingSpawns[0].time <= s.waveElapsed) {
      const next = s.pendingSpawns.shift()!;
      this.spawnEnemy(next.kind, next.hpScale, next.speedScale);
      s.waveSpawnedEnemies += 1;
    }
  }

  private spawnEnemy(kind: EnemyKind, hpScale: number, speedScale: number): void {
    const def = ENEMY_DEFS[kind];
    const angle = Math.random() * TAU;
    const spawnDist = WORLD_RADIUS + 26 + Math.random() * 18;
    const maxHp = Math.round(def.baseHp * hpScale);
    const enemy: EnemyEntity = {
      id: nextUid('en'),
      kind,
      x: Math.cos(angle) * spawnDist,
      y: Math.sin(angle) * spawnDist,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius: def.radius,
      speed: def.speed * speedScale,
      damage: def.damage,
      reward: def.reward,
      armor: def.armor,
      knockbackResist: def.knockbackResist,
      angle: angle + Math.PI,
      slowTimer: 0,
      slowFactor: 1,
      vulnTimer: 0,
      vulnAmp: 1,
      dashTimer: 2.2 + Math.random() * 1.4,
      dashActive: 0,
      hitFlash: 0,
      bossSummonTimer: 4.5,
      age: 0,
    };
    if (kind === 'boss' && this.state.mode === 'play') {
      const waveDef = getWaveDef(this.state.wave);
      this.state.screenShake = Math.max(this.state.screenShake, 6.5);
      this.pushSealCallout(
        0,
        -CORE_RADIUS - 42,
        `❖ 首领降临 · ${waveDef.bossName ?? '墨印首领'}`,
        PALETTE.cinnabar,
        15
      );
    }
    this.state.enemies.push(enemy);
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

  private pushDamageNumber(x: number, y: number, amount: number, color: string): void {
    const s = this.state;
    if (s.mode === 'title') return;
    const dmgCount = s.callouts.reduce((acc, c) => acc + (c.kind === 'damage' ? 1 : 0), 0);
    if (dmgCount >= 10) return;
    s.callouts.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y - 10,
      vy: -38,
      text: `-${Math.round(amount)}`,
      color,
      life: 0.62,
      maxLife: 0.62,
      size: amount >= 45 ? 14 : 11.5,
      kind: 'damage',
    });
  }

  private syncShieldArcs(): void {
    const s = this.state;
    const arcs: GameState['shieldArcs'] = [];
    for (const ring of s.rings) {
      const r = getRingRadius(ring.index);
      ring.slots.forEach((sp, slot) => {
        if (!sp || sp.defId !== 'aegis_seal') return;
        const pos = getSlotPosition(ring, slot);
        const span = sp.tier === 1 ? 0.56 : sp.tier === 2 ? 0.8 : 1.06;
        arcs.push({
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
      });
    }
    s.shieldArcs = arcs;
  }

  private stepSpirits(dt: number): void {
    const s = this.state;
    const bonuses = s.mode === 'play' ? computeMetaBonuses(this.meta) : null;
    const dmgPassive =
      (1 + (s.passives.crit_resonance ?? 0) * 0.18) *
      (1 + s.synergy.baguaDmgBonus) *
      (bonuses ? bonuses.spiritDamageMult : 1);
    const metaHaste = bonuses ? bonuses.spiritHasteBonus : 0;

    for (const ring of s.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        if (!sp) return;
        const def = SPIRIT_MAP[sp.defId];
        const haste = computeSlotHaste(s, ring.index, slotIdx) + metaHaste;
        sp.maxCooldown = (def.cooldown * getTierCooldownScale(sp.tier)) / haste;
        sp.cooldown -= dt * haste;

        if (sp.cooldown > 0) return;

        const pos = getSlotPosition(ring, slotIdx);
        const power = def.basePower * getTierPowerScale(sp.tier) * dmgPassive;

        // In pure gallery showcase (no targets), let spirits still fire graceful rhythmic patterns!
        const hasTarget = s.enemies.length > 0;
        const shouldFireEmptyGallery = s.mode === 'gallery' && !s.galleryTargets;
        if (!hasTarget && !shouldFireEmptyGallery && sp.defId !== 'lotus_plate' && sp.defId !== 'aegis_seal') {
          sp.cooldown = 0.25;
          return;
        }

        const fired = this.castSpirit(sp, pos.x, pos.y, pos.angle, power);
        if (fired) {
          sp.cooldown = def.cooldown * getTierCooldownScale(sp.tier);
          sp.castFlash = 1.0;
        } else {
          sp.cooldown = 0.22;
        }
      });
    }
  }

  private findNearestEnemy(x: number, y: number, maxRange: number, exclude?: Set<string>): EnemyEntity | null {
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
    x: number,
    y: number,
    slotAngle: number,
    power: number
  ): boolean {
    const s = this.state;
    const def = SPIRIT_MAP[sp.defId];
    const projSpeedScale = 1 + (s.passives.crit_resonance ?? 0) * 0.1;

    switch (sp.defId) {
      case 'celadon_sword': {
        const target = this.findNearestEnemy(x, y, def.range);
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
            pierce: sp.tier,
            targetId: target ? target.id : null,
            turnRate: 4.8,
            aoeRadius: 0,
            angle: a,
            spin: 0,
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
        const target = this.findNearestEnemy(x, y, def.range);
        const count = sp.tier === 3 ? 2 : 1;
        const aim = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        for (let i = 0; i < count; i++) {
          const arcOffset = (i === 0 ? 1 : -1) * 0.65;
          const launchAngle = aim + arcOffset;
          const speed = 265 * projSpeedScale;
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
            aoeRadius: sp.tier === 1 ? 46 : sp.tier === 2 ? 62 : 78,
            angle: launchAngle,
            spin: 6,
          });
        }
        return true;
      }

      case 'flame_wheel': {
        const target = this.findNearestEnemy(x, y, def.range);
        const baseAngle = target ? Math.atan2(target.y - y, target.x - x) : slotAngle;
        const count = sp.tier === 3 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i === 0 ? 0 : Math.PI * 0.16);
          const speed = 250 * projSpeedScale;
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
            radius: sp.tier === 1 ? 19 : sp.tier === 2 ? 25 : 30,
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
            this.damageEnemy(e, power, sp);
            e.slowTimer = Math.max(e.slowTimer, slowDur);
            e.slowFactor = Math.min(e.slowFactor, slowFactor);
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
            this.damageEnemy(e, power, sp);
            const pull = (32 + sp.tier * 14) * (1 - e.knockbackResist);
            e.x += (dx / dist) * pull * 0.55;
            e.y += (dy / dist) * pull * 0.55;
            e.slowTimer = Math.max(e.slowTimer, 2.2);
            e.slowFactor = Math.min(e.slowFactor, 0.56);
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
          const dx = e.x - x;
          const dy = e.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist <= maxR + e.radius) {
            this.damageEnemy(e, power, sp);
            const outAngle = Math.atan2(e.y, e.x);
            const push = (40 + sp.tier * 16) * (1 - e.knockbackResist);
            e.x += Math.cos(outAngle) * push * 0.55;
            e.y += Math.sin(outAngle) * push * 0.55;
            e.vulnTimer = Math.max(e.vulnTimer, 3.4);
            e.vulnAmp = Math.max(e.vulnAmp, vulnAmp);
          }
        }
        return true;
      }

      case 'violet_thunder': {
        const first = this.findNearestEnemy(x, y, def.range);
        if (!first && !(s.mode === 'gallery' && !s.galleryTargets)) return false;

        if (!first) {
          // Pure showcase jagged bolt outward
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

        const jumps = sp.tier === 1 ? 3 : sp.tier === 2 ? 5 : 7;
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
          this.damageEnemy(currentTarget, dmg, sp);
          this.spawnBurstParticles(currentTarget.x, currentTarget.y, def.visual.secondary, 4);
          // 冰雷交织: chilled demon struck by thunder triggers Shatter-Arc chain explosion!
          if (s.synergy.frostThunderActive && currentTarget.slowTimer > 0) {
            this.triggerFrostThunderShatter(currentTarget, s.synergy.frostThunderPower, sp);
          }
          curX = currentTarget.x;
          curY = currentTarget.y;
          dmg *= 0.88;
          currentTarget = this.findNearestEnemy(curX, curY, 155, visited);
        }
        return true;
      }

      case 'star_wing': {
        const target = this.findNearestEnemy(x, y, def.range);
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
            pierce: sp.tier >= 2 ? 1 : 0,
            targetId: target ? target.id : null,
            turnRate: 2.5,
            aoeRadius: 0,
            angle: a,
            spin: 0,
          });
        }
        return true;
      }

      case 'aegis_seal': {
        const shieldGain = sp.tier === 1 ? 5 : sp.tier === 2 ? 10 : 18;
        const maxShield = 45 + sp.tier * 25;
        s.coreShield = Math.min(maxShield, s.coreShield + shieldGain);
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

      case 'lotus_plate': {
        const heal = sp.tier === 1 ? 3 : sp.tier === 2 ? 6 : 11;
        if (s.coreHp < s.coreMaxHp) {
          s.coreHp = Math.min(s.coreMaxHp, s.coreHp + heal);
          s.coreHealFlash = 0.55;
        }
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
            this.damageEnemy(e, power, sp);
          }
        }
        return true;
      }

      case 'tri_instrument': {
        const target = this.findNearestEnemy(x, y, def.range);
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

  private stepSynergyEffects(dt: number): void {
    const s = this.state;
    const synMetaMult = s.mode === 'play' ? computeMetaBonuses(this.meta).synergyPowerMult : 1;

    // 1. Decay alignment cooldowns & rays
    for (const [key, cd] of s.alignmentCooldowns.entries()) {
      if (cd - dt <= 0) s.alignmentCooldowns.delete(key);
      else s.alignmentCooldowns.set(key, cd - dt);
    }
    for (let i = s.synergy.alignmentRays.length - 1; i >= 0; i--) {
      s.synergy.alignmentRays[i].life -= dt;
      if (s.synergy.alignmentRays[i].life <= 0) {
        s.synergy.alignmentRays.splice(i, 1);
      }
    }

    // Trigger 三环交汇 (Radial Alignment Burst)
    const alignEcho = s.passives.alignment_echo ?? 0;
    const alignCooldown = Math.max(1.0, 2.35 * Math.pow(0.8, alignEcho));
    for (const prev of s.synergy.alignmentPreviews) {
      const key = `${prev.innerSlot}-${prev.midSlot}-${prev.outerSlot}`;
      if (s.alignmentCooldowns.has(key)) continue;
      s.alignmentCooldowns.set(key, alignCooldown);
      this.triggerAlignmentBurst(prev.angle, prev.innerSlot, prev.midSlot, prev.outerSlot);
    }

    // 2. 对角连携 (180° Opposition tether damage ticks)
    s.oppositionTickTimer -= dt;
    if (s.oppositionTickTimer <= 0 && s.synergy.oppositions.length > 0) {
      s.oppositionTickTimer = 0.18;
      const slowFromPassive = (s.passives.opposition_edge ?? 0) > 0;
      for (const link of s.synergy.oppositions) {
        for (const e of s.enemies) {
          if (e.hp <= 0) continue;
          const dist = distancePointToSegment(e.x, e.y, link.x1, link.y1, link.x2, link.y2);
          if (dist <= e.radius + 7) {
            this.damageEnemy(e, link.power * 0.45 * synMetaMult);
            if (slowFromPassive) {
              e.slowTimer = Math.max(e.slowTimer, 1.0);
              e.slowFactor = Math.min(e.slowFactor, 0.72);
            }
            if (Math.random() < 0.5) {
              this.spawnBurstParticles(e.x, e.y, link.color, 3);
            }
            this.pushSealCallout(e.x, e.y - 20, '✦ 对角连携', link.color, 12.5, 0.95);
          }
        }
      }
    }

    // 3. 三才三角 (120° Tri-Formation periodic pulse & core shield)
    s.triadPulseTimer -= dt;
    if (s.triadPulseTimer <= 0 && s.synergy.triads.length > 0) {
      s.triadPulseTimer = 1.65;
      const taijiPassive = 1 + (s.passives.taiji_flux ?? 0) * 0.4;
      for (const tri of s.synergy.triads) {
        const [a, b, c] = tri.points;
        const shieldGain = Math.round(5 * taijiPassive * synMetaMult);
        s.coreShield = Math.min(80, s.coreShield + shieldGain);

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
            this.damageEnemy(e, tri.power * synMetaMult);
            triadHits += 1;
          }
        }
        if (triadHits > 0) {
          this.pushSealCallout(0, -getRingRadius(1) * 0.65, '△ 三才护阵', tri.color, 13, 1.0);
        }
      }
    }

    // 4. 阴阳合璧 (Taiji Harmony alternating Yin pull & Yang solar burst at core)
    if (s.synergy.taijiActive) {
      s.synergy.taijiTimer -= dt;
      if (s.synergy.taijiTimer <= 0) {
        s.synergy.taijiTimer = 2.9;
        const phase = s.synergy.taijiPhase;
        s.synergy.taijiPhase = phase === 'yin' ? 'yang' : 'yin';
        const maxR = getRingRadius(1) + 55;
        if (phase === 'yin') {
          this.pushSealCallout(0, -CORE_RADIUS - 28, '☯ 太阴聚涡', '#2d4b6a', 13, 1.0);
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
            const dist = Math.hypot(e.x, e.y);
            if (dist <= maxR + e.radius) {
              this.damageEnemy(e, s.synergy.taijiPower * 0.85 * synMetaMult);
              e.slowTimer = Math.max(e.slowTimer, 2.5);
              e.slowFactor = Math.min(e.slowFactor, 0.5);
            }
          }
        } else {
          this.pushSealCallout(0, -CORE_RADIUS - 28, '☯ 太阳震爆', PALETTE.gold, 13, 1.0);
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
            const dist = Math.hypot(e.x, e.y);
            if (dist <= maxR + 30 + e.radius && dist > 1) {
              this.damageEnemy(e, s.synergy.taijiPower * 1.15 * synMetaMult);
              const push = 38 * (1 - e.knockbackResist);
              e.x += (e.x / dist) * push;
              e.y += (e.y / dist) * push;
              e.vulnTimer = Math.max(e.vulnTimer, 3.2);
              e.vulnAmp = Math.max(e.vulnAmp, 1.38);
            }
          }
        }
      }
    }

    // 5. 四象方阵 (Quadrant Sacred Square: 4-way cardinal shockwaves)
    s.quadrantPulseTimer -= dt;
    if (s.quadrantPulseTimer <= 0 && s.synergy.quadrants.length > 0) {
      s.quadrantPulseTimer = 2.35;
      for (const q of s.synergy.quadrants) {
        const ringR = getRingRadius(q.ring);
        s.ripples.push({
          x: 0,
          y: 0,
          radius: ringR * 0.42,
          maxRadius: ringR + 95,
          color: q.color,
          life: 0.72,
          maxLife: 0.72,
          style: 'quadrant',
          sides: 4,
        });
        // Four cardinal shock bursts from each vertex
        let qHits = 0;
        for (const pt of q.points) {
          this.spawnBurstParticles(pt.x, pt.y, q.color, 8);
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - pt.x, e.y - pt.y) <= 105 + e.radius) {
              this.damageEnemy(e, q.power * synMetaMult);
              qHits += 1;
            }
          }
        }
        if (qHits > 0) {
          this.pushSealCallout(0, ringR * 0.55, '❖ 四象震波', q.color, 13.5, 1.05);
        }
      }
    }

    // 6. 六合星芒 (Hexagram Star: periodic 6-way star-sword barrage!)
    s.hexagramPulseTimer -= dt;
    if (
      s.hexagramPulseTimer <= 0 &&
      s.synergy.hexagramActive &&
      (s.enemies.length > 0 || (s.mode === 'gallery' && !s.galleryTargets))
    ) {
      s.hexagramPulseTimer = 2.15;
      this.pushSealCallout(0, -getRingRadius(1) - 18, '✡ 六合星芒', PALETTE.gold, 13.5, 1.05);
      const pts = s.synergy.hexagramPoints;
      const speed = 345;
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const a = Math.atan2(pt.y, pt.x);
        const target = this.findNearestEnemy(pt.x, pt.y, 380);
        const launchA = target ? Math.atan2(target.y - pt.y, target.x - pt.x) : a;
        this.spawnProjectile({
          kind: 'star_sword',
          sourceSpiritId: 'synergy',
          x: pt.x,
          y: pt.y,
          vx: Math.cos(launchA) * speed,
          vy: Math.sin(launchA) * speed,
          speed,
          damage: s.synergy.hexagramPower * 0.9 * synMetaMult,
          radius: 10,
          color: PALETTE.gold,
          secondaryColor: PALETTE.celadon,
          life: 1.75,
          pierce: 2,
          targetId: target ? target.id : null,
          turnRate: 4.5,
          aoeRadius: 0,
          angle: launchA,
          spin: 0,
        });
        this.spawnBurstParticles(pt.x, pt.y, PALETTE.gold, 5);
      }
    }

    // 7. 万剑归宗 (Phantom Celadon Sword Halo materializing around Core then launching!)
    s.swordArrayTimer -= dt;
    if (
      s.swordArrayTimer <= 0 &&
      s.synergy.swordArrayActive &&
      (s.enemies.length > 0 || (s.mode === 'gallery' && !s.galleryTargets))
    ) {
      s.swordArrayTimer = 2.85;
      this.pushSealCallout(0, -CORE_RADIUS - 34, '✦ 万剑归宗', PALETTE.celadon, 13.5, 1.05);
      const count = s.synergy.swordArrayCount;
      for (let i = 0; i < count; i++) {
        s.phantomSwords.push({
          angle: (i / count) * TAU,
          radius: CORE_RADIUS + 26 + (i % 2) * 8,
          life: 0.78 + i * 0.06,
          maxLife: 0.78 + i * 0.06,
          power: s.synergy.swordArrayPower * synMetaMult,
          launched: false,
        });
      }
    }

    // Update orbiting phantom swords and launch into homing celadon sword projectiles
    for (let i = s.phantomSwords.length - 1; i >= 0; i--) {
      const ps = s.phantomSwords[i];
      ps.angle = (ps.angle + dt * 3.4) % TAU;
      ps.life -= dt;
      if (ps.life <= 0) {
        const sx = Math.cos(ps.angle) * ps.radius;
        const sy = Math.sin(ps.angle) * ps.radius;
        const target = this.findNearestEnemy(sx, sy, 460);
        const launchA = target ? Math.atan2(target.y - sy, target.x - sx) : ps.angle;
        const speed = 365;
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
          color: PALETTE.jade,
          secondaryColor: PALETTE.gold,
          life: 1.65,
          pierce: 2,
          targetId: target ? target.id : null,
          turnRate: 5.8,
          aoeRadius: 0,
          angle: launchA,
          spin: 0,
        });
        s.phantomSwords.splice(i, 1);
      }
    }

    // 8. 流火护天 (Periodic warm Core HP restoration + ember petals)
    if (s.synergy.flameGuardActive) {
      s.flameGuardHealTimer -= dt;
      if (s.flameGuardHealTimer <= 0) {
        s.flameGuardHealTimer = 2.6;
        if (s.coreHp < s.coreMaxHp) {
          s.coreHp = Math.min(s.coreMaxHp, s.coreHp + 2.5);
          s.coreHealFlash = Math.max(s.coreHealFlash, 0.45);
          this.pushSealCallout(0, CORE_RADIUS + 24, '✦ 流火温养', PALETTE.cinnabar, 12, 0.95);
        }
        this.spawnBurstParticles(0, 0, PALETTE.cinnabar, 7);
      }
    }
  }

  private triggerFrostThunderShatter(
    origin: EnemyEntity,
    power: number,
    source?: SpiritInstance
  ): void {
    const s = this.state;
    const synMetaMult = s.mode === 'play' ? computeMetaBonuses(this.meta).synergyPowerMult : 1;
    const finalPower = power * synMetaMult;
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
        this.damageEnemy(other, finalPower, source);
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
    this.damageEnemy(origin, finalPower * 0.55, source);
  }

  private triggerAlignmentBurst(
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

    const avgScale =
      (getTierPowerScale(spIn.tier) + getTierPowerScale(spMid.tier) + getTierPowerScale(spOut.tier)) / 3;
    const synMetaMult = s.mode === 'play' ? computeMetaBonuses(this.meta).synergyPowerMult : 1;
    const power = 32 * avgScale * s.synergy.triAmpMultiplier * synMetaMult;

    s.synergy.alignmentRays.push({
      angle,
      life: 0.75,
      maxLife: 0.75,
      power,
    });
    s.totalAlignments += 1;
    spIn.castFlash = 1.0;
    spMid.castFlash = 1.0;
    spOut.castFlash = 1.0;
    this.audio.playAlignment();

    // Direct ray damage along the golden line
    const x2 = Math.cos(angle) * (WORLD_RADIUS + 18);
    const y2 = Math.sin(angle) * (WORLD_RADIUS + 18);
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (distancePointToSegment(e.x, e.y, 0, 0, x2, y2) <= e.radius + 18) {
        this.damageEnemy(e, power * 1.15);
      }
    }

    // Unleash 能量涌泉 / 流星雨齐射 from outer aligned point
    const outerPos = getSlotPosition(s.rings[2], outerSlot);
    const tripleEcho = s.passives.triple_echo ?? 0;
    const meteorCount = 5 + (s.passives.alignment_echo ?? 0) * 3 + tripleEcho * 4;
    if (tripleEcho > 0 && s.mode === 'play') {
      s.coreHp = Math.min(s.coreMaxHp, s.coreHp + tripleEcho * 8);
      s.coreHealFlash = Math.max(s.coreHealFlash, 0.72);
    }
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

    this.spawnBurstParticles(outerPos.x, outerPos.y, PALETTE.gold, 18);
    const calloutR = WORLD_RADIUS * 0.58;
    const sideOffset = angle < 0 ? 48 : -48;
    const tx = -Math.sin(angle) * sideOffset;
    const ty = Math.cos(angle) * sideOffset;
    this.pushSealCallout(
      Math.cos(angle) * calloutR + tx,
      Math.sin(angle) * calloutR + ty,
      '☀ 三环齐射',
      PALETTE.gold,
      14,
      1.15
    );
  }

  private spawnProjectile(
    cfg: Omit<ProjectileEntity, 'id' | 'maxLife' | 'hitIds' | 'trail'>
  ): void {
    if (this.state.projectiles.length > 260) {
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
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const p = s.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        s.projectiles.splice(i, 1);
        continue;
      }

      // Homing / curving steering
      if (p.turnRate > 0) {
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
          let delta = Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
          const maxTurn = p.turnRate * dt;
          delta = clamp(delta, -maxTurn, maxTurn);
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

      // Out of arena bounds check
      if (Math.hypot(p.x, p.y) > WORLD_RADIUS + 90) {
        s.projectiles.splice(i, 1);
        continue;
      }

      // Collision with enemies
      let consumed = false;
      for (const e of s.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const dist = Math.hypot(e.x - p.x, e.y - p.y);
        if (dist <= e.radius + p.radius) {
          p.hitIds.add(e.id);
          const srcSpirit = this.findSpiritByUid(p.sourceSpiritUid);
          if (p.aoeRadius > 0) {
            for (const other of s.enemies) {
              if (other.hp <= 0) continue;
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.aoeRadius + other.radius) {
                this.damageEnemy(other, p.damage, srcSpirit);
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
              style: 'yang',
            });
          } else {
            this.damageEnemy(e, p.damage, srcSpirit);
            this.spawnBurstParticles(p.x, p.y, p.color, 4);
          }

          // 剑意分裂 relic: attack projectiles split homing mini celadon swords on first hit!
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
      e.hitFlash = Math.max(0, e.hitFlash - dt * 4.5);

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }
      if (e.vulnTimer > 0) {
        e.vulnTimer -= dt;
        if (e.vulnTimer <= 0) e.vulnAmp = 1;
      }

      const distToCore = Math.hypot(e.x, e.y) || 0.001;
      const toCoreX = -e.x / distToCore;
      const toCoreY = -e.y / distToCore;
      e.angle = Math.atan2(toCoreY, toCoreX);

      let speedMul = e.slowFactor;

      // Spear periodic dash
      if (e.kind === 'spear') {
        e.dashTimer -= dt;
        if (e.dashTimer <= 0) {
          e.dashTimer = 3.1;
          e.dashActive = 0.52;
        }
        if (e.dashActive > 0) {
          e.dashActive -= dt;
          speedMul *= 2.15;
        }
      }

      // Boss summons ink wisps & radiates pressure
      if (e.kind === 'boss') {
        e.bossSummonTimer -= dt;
        if (e.bossSummonTimer <= 0) {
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
            const offsetA = e.angle + (k === 0 ? 0.9 : -0.9);
            const wispDef = ENEMY_DEFS.wisp;
            const hp = Math.round(wispDef.baseHp * (1 + s.wave * 0.14));
            s.enemies.push({
              id: nextUid('en'),
              kind: 'wisp',
              x: e.x + Math.cos(offsetA) * 32,
              y: e.y + Math.sin(offsetA) * 32,
              vx: 0,
              vy: 0,
              hp,
              maxHp: hp,
              radius: wispDef.radius,
              speed: wispDef.speed * 1.08,
              damage: wispDef.damage,
              reward: 0,
              armor: 0,
              knockbackResist: 0.1,
              angle: e.angle,
              slowTimer: 0,
              slowFactor: 1,
              vulnTimer: 0,
              vulnAmp: 1,
              dashTimer: 2,
              dashActive: 0,
              hitFlash: 0,
              bossSummonTimer: 9,
              age: 0,
            });
          }
        }
      }

      // Gentle spiral drift for wisps so ink tide looks organic
      const wobble = e.kind === 'wisp' ? Math.sin(e.age * 3.6 + i) * 0.25 : 0;
      const moveX = toCoreX * Math.cos(wobble) - toCoreY * Math.sin(wobble);
      const moveY = toCoreX * Math.sin(wobble) + toCoreY * Math.cos(wobble);

      e.vx = moveX * e.speed * speedMul;
      e.vy = moveY * e.speed * speedMul;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Check collision with rotating 玄盾法印 shield arcs
      for (const arc of s.shieldArcs) {
        const dRing = Math.abs(distToCore - arc.radius);
        if (dRing <= e.radius + 11) {
          const eAngle = Math.atan2(e.y, e.x);
          const diff = Math.abs(Math.atan2(Math.sin(eAngle - arc.angle), Math.cos(eAngle - arc.angle)));
          if (diff <= arc.arcSpan * 0.54) {
            this.damageEnemy(e, arc.damage * dt * 3.4);
            const push = 115 * dt * (1 - e.knockbackResist * 0.6);
            e.x += (e.x / distToCore) * push;
            e.y += (e.y / distToCore) * push;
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

      // Check collision with Center Array Core (阵眼)
      if (Math.hypot(e.x, e.y) <= CORE_RADIUS + e.radius - 2) {
        if (s.mode === 'gallery') {
          this.spawnBurstParticles(e.x, e.y, PALETTE.inkSoft, 8);
          s.enemies.splice(i, 1);
          continue;
        }
        this.damageCore(e.damage);
        this.spawnBurstParticles(e.x, e.y, PALETTE.cinnabar, 12);
        s.enemies.splice(i, 1);
        s.waveDefeatedEnemies += 1;
        this.bumpUi();
      }
    }
  }

  private findSpiritByUid(uid?: string): SpiritInstance | undefined {
    if (!uid) return undefined;
    for (const ring of this.state.rings) {
      for (const sp of ring.slots) {
        if (sp && sp.uid === uid) return sp;
      }
    }
    return undefined;
  }

  private damageEnemy(e: EnemyEntity, rawDamage: number, source?: SpiritInstance): void {
    const s = this.state;
    const frostBite = (s.passives.frost_bite ?? 0) * 0.22;
    const debuffed = e.slowTimer > 0 || e.vulnTimer > 0;
    const statusAmp = e.vulnAmp * (debuffed ? 1 + frostBite : 1);
    const effective = Math.max(2, rawDamage * statusAmp - e.armor * 0.5);
    e.hp -= effective;
    e.hitFlash = 1.0;
    if (source) {
      source.totalDamage += effective;
    }
    if (effective >= 18 || e.kind === 'boss') {
      const col = source ? SPIRIT_MAP[source.defId].visual.primary : PALETTE.cinnabar;
      this.pushDamageNumber(e.x, e.y, effective, col);
    }
  }

  private onEnemyDefeated(e: EnemyEntity): void {
    const s = this.state;
    this.spawnBurstParticles(
      e.x,
      e.y,
      e.kind === 'boss' ? PALETTE.cinnabar : PALETTE.ink,
      e.kind === 'boss' ? 30 : 9
    );

    // Bloom an organic watercolor ink splatter onto the Xuan paper
    if (s.inkSplatters.length > 42) {
      s.inkSplatters.shift();
    }
    const baseR = e.kind === 'boss' ? 38 : e.kind === 'ward' ? 22 : 14;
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
      color: e.kind === 'boss' ? '#6b271e' : PALETTE.ink,
      rotation: Math.random() * TAU,
      lobes,
    });

    if (s.mode === 'gallery') return;

    s.totalKills += 1;
    if (e.kind === 'ward' || e.kind === 'boss') {
      s.elitesSlain += 1;
    }
    s.waveDefeatedEnemies += 1;
    let gainedEssence = e.reward;

    // 击破生灵石 relic: every 5 kills spawns bonus essence!
    const bountyStacks = s.passives.bounty_kill ?? 0;
    if (bountyStacks > 0 && s.totalKills % 5 === 0) {
      const bounty = bountyStacks * 2;
      gainedEssence += bounty;
      if (s.callouts.length < 12) {
        s.callouts.push({
          x: e.x,
          y: e.y - 10,
          vy: -30,
          text: `+${bounty} 灵石`,
          color: PALETTE.gold,
          life: 0.9,
          maxLife: 0.9,
          size: 12,
        });
      }
    }

    if (gainedEssence > 0) {
      s.essence += gainedEssence;
      this.bumpUi();
    }
  }

  private damageCore(amount: number): void {
    const s = this.state;
    s.coreHitFlash = 1.0;
    s.screenShake = Math.max(s.screenShake, 5.5);
    this.audio.playCoreHit();

    // 护盾反震 relic: erupt golden shockwave blasting nearby demons back on core/shield hit!
    const thornsStacks = s.passives.shield_thorns ?? 0;
    if (thornsStacks > 0) {
      const shockDmg = 34 * thornsStacks * (1 + s.wave * 0.12);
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
        const d = Math.hypot(e.x, e.y) || 1;
        if (d <= 195 + e.radius) {
          this.damageEnemy(e, shockDmg);
          const push = 52 * (1 - e.knockbackResist * 0.6);
          e.x += (e.x / d) * push;
          e.y += (e.y / d) * push;
        }
      }
    }

    let remain = amount;
    if (s.coreShield > 0) {
      const absorbed = Math.min(s.coreShield, remain);
      s.coreShield -= absorbed;
      remain -= absorbed;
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

    const bonuses = computeMetaBonuses(this.meta);
    const waveDef = getWaveDef(s.wave);
    const bonus = waveDef.clearBonus + (s.passives.essence_flow ?? 0) * 4;
    s.essence += bonus;
    if (bonuses.waveEndHeal > 0 && s.coreHp < s.coreMaxHp) {
      s.coreHp = Math.min(s.coreMaxHp, s.coreHp + bonuses.waveEndHeal);
      s.coreHealFlash = Math.max(s.coreHealFlash, 0.7);
    }
    s.coreShield = Math.round(s.coreShield * 0.5);
    s.projectiles = [];
    s.bolts = [];

    // Pure endless progression: every cleared wave advances into 3-choice Draft!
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
