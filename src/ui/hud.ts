import { GALLERY_PRESETS } from '../data/gallery.ts';
import { META_UPGRADES, getMetaUpgradeCost } from '../data/metaUpgrades.ts';
import {
  APP_VERSION,
  BOSS_WAVE_INTERVAL,
  RING_CONFIGS,
  TIER_NAMES,
  TIER_NUMERALS,
} from '../data/palette.ts';
import {
  SPIRIT_DEFS,
  SPIRIT_MAP,
  getSpiritSetWeight,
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
  getWaveDef,
} from '../data/waves.ts';
import { setPlacementGuide } from '../render/canvasRenderer.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import { canAffordAnyMetaUpgrade, countTotalUpgradeLevels } from '../storage/meta.ts';
import {
  clearFollowedPresets,
  clearWishlist,
  loadFollowedPresets,
  loadWishlist,
  removeFollowedPreset,
  toggleWishlistSpirit,
} from '../storage/wishlist.ts';
import type {
  EnemyKind,
  PassiveId,
  RingIndex,
  SlotRef,
  SpiritId,
  SpiritInstance,
} from '../types/game.ts';
import { CodexModalController, type CodexTabId } from './codexModal.ts';
import {
  getFullscreenIconSvg,
  isFullscreenActive,
  isFullscreenSupported,
  onFullscreenChange,
  toggleFullscreen,
} from './fullscreen.ts';
import { LeaderboardModalController } from './leaderboardModal.ts';
import { renderRichText } from './richText.ts';
import { setStructuredTooltip, type TooltipCardData, type TooltipRow } from './tooltip.ts';

type FormationGradeKey = 'ren' | 'di' | 'tian' | 'xian';

const GRADE_META: Record<FormationGradeKey, { char: string; label: string; rank: number }> = {
  ren: { char: '人', label: '人阵', rank: 1 },
  di: { char: '地', label: '地阵', rank: 2 },
  tian: { char: '天', label: '天阵', rank: 3 },
  xian: { char: '仙', label: '仙阵', rank: 4 },
};

function resolveGradeKey(item: {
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

function getPolarityBadge(label?: string): { text: string; tone: 'yang' | 'yin' | 'dual' } | null {
  if (!label) return null;
  if (label.includes('阳')) return { text: '☀ 阳', tone: 'yang' };
  if (label.includes('阴')) return { text: '☽ 阴', tone: 'yin' };
  return { text: '☯ 顺逆', tone: 'dual' };
}
import { SaveModalController } from './saveModal.ts';

function getEnemyMiniGlyphSvg(kind: EnemyKind, color: string): string {
  switch (kind) {
    case 'wisp':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8C10 12 5 12 3 8C5 4 10 4 13 8Z" fill="${color}"/><circle cx="9.2" cy="8" r="1.7" fill="#fbf7ef"/></svg>`;
    case 'spear':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><polygon points="14.5,8 5,12.5 7,8 5,3.5" fill="#272523"/><polygon points="5.5,8 1.5,11.8 3.6,8 1.5,4.2" fill="${color}"/></svg>`;
    case 'ward':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="#272523" stroke="${color}" stroke-width="1.6"/><rect x="5.5" y="5.5" width="5" height="5" rx="0.8" fill="none" stroke="#f5efe4" stroke-width="1.2"/></svg>`;
    case 'splitter':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,1.5 14.5,8 8,14.5 1.5,8" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="1.5"/><circle cx="6" cy="8" r="1.8" fill="${color}"/><circle cx="10.2" cy="8" r="1.8" fill="${color}"/></svg>`;
    case 'healer':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.8" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="1.5"/><path d="M8 4.4V11.6M4.4 8H11.6" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'shielder':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8L13.5 4.2V8.2C13.5 11.4 11 13.5 8 14.5C5 13.5 2.5 11.4 2.5 8.2V4.2L8 1.8Z" fill="#272523" stroke="${color}" stroke-width="1.7"/><circle cx="8" cy="7.8" r="2" fill="${color}"/></svg>`;
    case 'blinker':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><polygon points="12.5,2 10,8.5 13.5,8.5 4.5,14.5 6.8,8 3.2,8" fill="${color}"/></svg>`;
    case 'bomber':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,1.2 9.8,5.4 14.5,5.5 10.8,8.5 12.2,13.2 8,10.5 3.8,13.2 5.2,8.5 1.5,5.5 6.2,5.4" fill="${color}"/><circle cx="8" cy="8" r="2" fill="#fff7e6"/></svg>`;
    case 'treasure':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="4" width="12" height="9" rx="2" fill="${color}" stroke="#7a4c0b" stroke-width="1.2"/><path d="M2 7.5H14" stroke="#fff9e6" stroke-width="1.4"/><rect x="6.6" y="6.2" width="2.8" height="3.2" rx="0.8" fill="#fff9e6"/></svg>`;
    case 'boss':
      return `<svg class="wave-glyph-svg" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.8" y="1.8" width="12.4" height="12.4" rx="2.4" fill="${color}"/><rect x="3.8" y="3.8" width="8.4" height="8.4" rx="1" fill="none" stroke="#fbf7ef" stroke-width="1.2"/><text x="8" y="10.8" text-anchor="middle" font-size="7.5" font-weight="700" fill="#fbf7ef" font-family="serif">印</text></svg>`;
  }
}

export interface HudCallbacks {
  onBenchPointerDown: (benchIndex: number, ev: PointerEvent) => void;
  onBenchClick: (benchIndex: number) => void;
  onBenchHover: (benchIndex: number | null) => void;
  onOverflowPointerDown: (overflowIndex: number, ev: PointerEvent) => void;
  onOverflowClick: (overflowIndex: number) => void;
  onOverflowHover: (overflowIndex: number | null) => void;
}

export interface DragSellState {
  spirit: SpiritInstance;
  from: SlotRef;
  hovering: boolean;
}

export class HudController {
  private readonly engine: AuraArrayEngine;
  private readonly callbacks: HudCallbacks;

  private lastUiVersion = -1;
  private lastLiveTickMs = 0;
  private helpOpen = false;
  private metaOpen = false;
  private restartConfirmOpen = false;
  private codexOpen = false;
  private leaderboardOpen = false;
  private saveOpen = false;
  private moreMenuOpen = false;
  private pausedByCodex = false;
  private readonly codexModal: CodexModalController;
  private readonly leaderboardModal: LeaderboardModalController;
  private readonly saveModal: SaveModalController;
  private lastHpText = '';
  private lastEssenceVal = -1;
  private lastCtaText = '';
  private lastCtaSubText = '';
  private hoveredShopDefId: SpiritId | null = null;
  private elShopCapPill: HTMLSpanElement | null = null;
  private activeMobileTab: 'shop' | 'synergy' | 'rings' = 'shop';
  private lastTutorialStepForMobileTab = 0;
  private toastTimerId: number | null = null;
  private lastDragSellKey = '';

  // Static DOM references
  private readonly elStageWrap = document.getElementById('stage-wrap')!;
  private readonly elHudToast = document.getElementById('hud-toast')!;
  private readonly elMobileSellDropzone = document.getElementById('mobile-sell-dropzone')!;
  private readonly elMobileTabBar = document.getElementById('mobile-tab-bar')!;
  private readonly elMobileTabSynergyBadge = document.getElementById('mobile-tab-synergy-badge')!;
  private readonly elMobileTabRingsDot = document.getElementById('mobile-tab-rings-dot')!;
  private readonly elTopBar = document.getElementById('top-bar')!;
  private readonly elSideLeft = document.getElementById('side-left')!;
  private readonly elSideRight = document.getElementById('side-right')!;
  private readonly elTitleHub = document.getElementById('title-hub')!;
  private readonly elBossHpBar = document.getElementById('boss-hp-bar')!;
  private readonly elBossHpName = document.getElementById('boss-hp-name')!;
  private readonly elBossHpVal = document.getElementById('boss-hp-val')!;
  private readonly elBossHpFill = document.getElementById('boss-hp-fill')!;
  private readonly elWavePreviewBar = document.getElementById('wave-preview-bar')!;

  private readonly elBtnHome = document.getElementById('btn-home') as HTMLButtonElement;
  private readonly elVersionBadge = document.getElementById('app-version-badge')!;
  private readonly elTopRightControls = document.getElementById('top-right-controls')!;

  private readonly elTopStatusBar = document.getElementById('top-status-bar')!;
  private readonly elWaveText = document.getElementById('hud-wave-text')!;
  private readonly elWaveTitle = document.getElementById('hud-wave-title')!;
  private readonly elHpPill = document.getElementById('stat-hp-pill')!;
  private readonly elHpText = document.getElementById('hud-hp-text')!;
  private readonly elHpFill = document.getElementById('hud-hp-fill')!;
  private readonly elEssencePill = document.getElementById('stat-essence-pill')!;
  private readonly elEssenceText = document.getElementById('hud-essence-text')!;

  private readonly elBtnSpeed = document.getElementById('btn-speed') as HTMLButtonElement;
  private readonly elBtnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  private readonly elBtnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private readonly elBtnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement | null;
  private readonly elBtnMobSpeed = document.getElementById('btn-mob-speed') as HTMLButtonElement;
  private readonly elBtnMobPause = document.getElementById('btn-mob-pause') as HTMLButtonElement;
  private readonly elBtnMobMute = document.getElementById('btn-mob-mute') as HTMLButtonElement;
  private readonly elBtnMobFullscreen = document.getElementById('btn-mob-fullscreen') as HTMLButtonElement | null;
  private readonly elBtnMobFullscreenLabel = document.getElementById('btn-mob-fullscreen-label');
  private readonly elTopMoreWrap = document.getElementById('top-more-wrap')!;
  private readonly elBtnTopMore = document.getElementById('btn-top-more') as HTMLButtonElement;
  private readonly elTopMoreMenu = document.getElementById('top-more-menu')!;
  private readonly elBtnTopLeaderboard = document.getElementById('btn-top-leaderboard') as HTMLButtonElement;
  private readonly elBtnTopSave = document.getElementById('btn-top-save') as HTMLButtonElement;
  private readonly elBtnExport = document.getElementById('btn-export') as HTMLButtonElement;
  private readonly elBtnCodex = document.getElementById('btn-codex') as HTMLButtonElement;
  private readonly elBtnMobCodex = document.getElementById('btn-mob-codex') as HTMLButtonElement | null;
  private readonly elBtnTutorial = document.getElementById('btn-tutorial') as HTMLButtonElement;
  private readonly elBtnHelp = document.getElementById('btn-help') as HTMLButtonElement;
  private readonly elBtnRestart = document.getElementById('btn-restart') as HTMLButtonElement;

  private readonly elRingDirControls = document.getElementById('ring-dir-controls')!;
  private readonly elSynergyBadges = document.getElementById('synergy-badges')!;
  private readonly elSynergyAmpHint = document.getElementById('synergy-amp-hint')!;
  private readonly elPassivesCard = document.getElementById('passives-card')!;
  private readonly elPassiveTags = document.getElementById('passive-tags')!;
  private readonly elInspectorCard = document.getElementById('inspector-card')!;

  private readonly elPlayDock = document.getElementById('play-dock')!;
  private readonly elDockBenchCard = document.getElementById('dock-bench-card')!;
  private readonly elBenchTip = document.getElementById('bench-tip')!;
  private readonly elBenchRuleHint = document.getElementById('bench-rule-hint')!;
  private readonly elBenchSlots = document.getElementById('bench-slots')!;
  private readonly elDockOverflowCard = document.getElementById('dock-overflow-card')!;
  private readonly elOverflowCountPill = document.getElementById('overflow-count-pill')!;
  private readonly elOverflowSlots = document.getElementById('overflow-slots')!;
  private readonly elDockShopCard = document.getElementById('dock-shop-card')!;
  private readonly elShopSellOverlay = document.getElementById('shop-sell-overlay')!;
  private readonly elShopOffers = document.getElementById('shop-offers')!;
  private readonly elShopWishlistBar = document.getElementById('shop-wishlist-bar')!;
  private readonly elBtnMerge = document.getElementById('btn-merge') as HTMLButtonElement;
  private readonly elBtnAutoMerge = document.getElementById('btn-automerge') as HTMLButtonElement;
  private readonly elBtnReroll = document.getElementById('btn-reroll') as HTMLButtonElement;
  private readonly elBtnStartWave = document.getElementById('btn-start-wave') as HTMLButtonElement;
  private readonly elCtaSub = document.getElementById('cta-sub-text')!;

  private readonly elModalBackdrop = document.getElementById('modal-backdrop')!;
  private readonly elModalContent = document.getElementById('modal-content')!;

  constructor(engine: AuraArrayEngine, callbacks: HudCallbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.codexModal = new CodexModalController(
      () => this.closeCodex(),
      () => this.engine.audio.playClick(),
      () => {
        this.updateCanvasPlacementGuide();
        this.syncRingDirControls();
        this.syncShopAndMerge();
      }
    );
    this.leaderboardModal = new LeaderboardModalController(
      () => this.closeLeaderboard(),
      () => this.engine.audio.playClick()
    );
    this.saveModal = new SaveModalController(
      () => this.closeSaveModal(),
      () => this.engine.audio.playClick(),
      () => {
        this.engine.reloadPersistentProfile();
        this.engine.audio.playMetaUpgrade();
        this.sync(true);
      }
    );
    this.elVersionBadge.textContent = `v${APP_VERSION}`;
    renderRichText(
      this.elBenchRuleHint,
      '凑 {3} 个同名免费 [三合一]（省灵石且返 {+1} 石）· 或选中花 [灵石] 直升'
    );
    this.bindStaticEvents();
    this.updateCanvasPlacementGuide();
    this.sync(true);
  }

  private updateCanvasPlacementGuide(): void {
    setPlacementGuide({
      followedPresetIds: loadFollowedPresets(),
      activeDefId: this.hoveredShopDefId,
      dragPos: null,
    });
  }

  private openCodex(tab: CodexTabId = 'formations'): void {
    this.helpOpen = false;
    this.metaOpen = false;
    this.restartConfirmOpen = false;
    this.leaderboardOpen = false;
    this.saveOpen = false;
    this.leaderboardModal.cleanup();
    if (!this.codexOpen) {
      if (this.engine.state.mode === 'play' && !this.engine.state.paused) {
        this.engine.state.paused = true;
        this.pausedByCodex = true;
      } else if (!this.pausedByCodex) {
        this.pausedByCodex = false;
      }
      this.codexOpen = true;
    }
    this.codexModal.setInitialTab(tab);
    this.syncTopControls();
    this.syncModal();
  }

  private closeCodex(): void {
    if (!this.codexOpen) return;
    this.codexOpen = false;
    this.codexModal.stopPreview();
    if (this.pausedByCodex && !this.leaderboardOpen && !this.saveOpen) {
      this.pausedByCodex = false;
      if (this.engine.state.mode === 'play') {
        this.engine.state.paused = false;
      }
    }
    this.syncTopControls();
    this.syncModal();
  }

  private openLeaderboard(focusEntryId: string | null = null): void {
    this.helpOpen = false;
    this.metaOpen = false;
    this.restartConfirmOpen = false;
    this.saveOpen = false;
    if (this.codexOpen) {
      this.codexOpen = false;
      this.codexModal.stopPreview();
    }
    if (!this.leaderboardOpen) {
      if (this.engine.state.mode === 'play' && !this.engine.state.paused) {
        this.engine.state.paused = true;
        this.pausedByCodex = true;
      } else if (!this.pausedByCodex) {
        this.pausedByCodex = false;
      }
      this.leaderboardOpen = true;
    }
    this.leaderboardModal.focusEntry(focusEntryId);
    this.syncTopControls();
    this.syncModal();
  }

  private closeLeaderboard(): void {
    if (!this.leaderboardOpen) return;
    this.leaderboardOpen = false;
    this.leaderboardModal.cleanup();
    if (this.pausedByCodex && !this.codexOpen && !this.saveOpen) {
      this.pausedByCodex = false;
      if (this.engine.state.mode === 'play') {
        this.engine.state.paused = false;
      }
    }
    this.syncTopControls();
    this.syncModal();
  }

  private openSaveModal(): void {
    this.helpOpen = false;
    this.metaOpen = false;
    this.restartConfirmOpen = false;
    if (this.codexOpen) {
      this.codexOpen = false;
      this.codexModal.stopPreview();
    }
    if (this.leaderboardOpen) {
      this.leaderboardOpen = false;
      this.leaderboardModal.cleanup();
    }
    if (!this.saveOpen) {
      if (this.engine.state.mode === 'play' && !this.engine.state.paused) {
        this.engine.state.paused = true;
        this.pausedByCodex = true;
      } else if (!this.pausedByCodex) {
        this.pausedByCodex = false;
      }
      this.saveOpen = true;
    }
    this.saveModal.resetSession();
    this.syncTopControls();
    this.syncModal();
  }

  private closeSaveModal(): void {
    if (!this.saveOpen) return;
    this.saveOpen = false;
    if (this.pausedByCodex && !this.codexOpen && !this.leaderboardOpen) {
      this.pausedByCodex = false;
      if (this.engine.state.mode === 'play') {
        this.engine.state.paused = false;
      }
    }
    this.syncTopControls();
    this.syncModal();
  }

  private setMoreMenuOpen(open: boolean): void {
    this.moreMenuOpen = open;
    this.elTopMoreMenu.classList.toggle('is-hidden', !open);
    this.elBtnTopMore.classList.toggle('is-open', open);
    this.elBtnTopMore.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  private bindStaticEvents(): void {
    this.elBtnTopMore.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.engine.audio.playClick();
      this.setMoreMenuOpen(!this.moreMenuOpen);
    });

    document.addEventListener('pointerdown', (ev) => {
      if (this.moreMenuOpen && !this.elTopMoreWrap.contains(ev.target as Node)) {
        this.setMoreMenuOpen(false);
      }
    });

    this.elBtnHome.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.setMoreMenuOpen(false);
      this.closeCodex();
      this.closeLeaderboard();
      this.closeSaveModal();
      this.helpOpen = false;
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.engine.enterTitleHub(true);
      this.sync();
    });

    this.elBtnTopLeaderboard.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.openLeaderboard();
    });

    this.elBtnTopSave.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.openSaveModal();
    });

    this.elBtnSpeed.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.toggleSpeed();
      this.sync();
    });
    this.elBtnPause.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.togglePause();
      this.sync();
    });
    this.elBtnMute.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.toggleMute();
      this.syncTopControls();
    });
    this.elBtnFullscreen?.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      void toggleFullscreen();
    });
    this.elBtnMobSpeed.addEventListener('click', () => {
      this.engine.toggleSpeed();
      this.sync();
    });
    this.elBtnMobPause.addEventListener('click', () => {
      this.engine.togglePause();
      this.sync();
    });
    this.elBtnMobMute.addEventListener('click', () => {
      this.engine.audio.toggleMute();
      this.syncTopControls();
    });
    this.elBtnMobFullscreen?.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      void toggleFullscreen();
    });
    onFullscreenChange(() => this.syncFullscreenControls());
    this.syncFullscreenControls();

    // Mobile 3-tab bottom drawer switcher
    this.elMobileTabBar.querySelectorAll<HTMLButtonElement>('[data-mobile-tab-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.mobileTabTarget as 'shop' | 'synergy' | 'rings' | undefined;
        if (!target || target === this.activeMobileTab) return;
        this.engine.audio.playClick();
        this.setMobileTab(target);
      });
    });
    this.elBtnExport.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      exportFormationPoster(this.engine.state);
    });
    this.elBtnCodex.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.openCodex('formations');
    });
    this.elBtnMobCodex?.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.openCodex('formations');
    });
    this.elBtnTutorial.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.closeCodex();
      this.helpOpen = false;
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.engine.restartTutorial();
      this.sync();
    });
    this.elBtnHelp.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.closeCodex();
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.helpOpen = !this.helpOpen;
      this.syncModal();
    });
    this.elBtnRestart.addEventListener('click', () => {
      this.setMoreMenuOpen(false);
      this.engine.audio.playClick();
      this.closeCodex();
      this.helpOpen = false;
      this.metaOpen = false;
      this.restartConfirmOpen = true;
      this.syncModal();
    });

    this.elBtnMerge.addEventListener('click', () => {
      this.engine.performAllMerges();
      this.sync();
    });
    this.elBtnAutoMerge.addEventListener('click', () => {
      this.engine.toggleAutoMerge();
      this.sync();
    });
    this.elBtnReroll.addEventListener('click', () => {
      this.engine.refreshShopOffers(true);
      this.sync();
    });
    this.elBtnStartWave.addEventListener('click', () => {
      if (this.engine.state.phase === 'prep') {
        this.engine.startWave();
      } else if (this.engine.state.phase === 'combat') {
        this.engine.castThunderStrike();
      }
      this.sync();
    });

    this.elModalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.elModalBackdrop) {
        if (this.codexOpen) {
          this.closeCodex();
          return;
        }
        if (this.leaderboardOpen) {
          this.closeLeaderboard();
          return;
        }
        if (this.saveOpen) {
          this.closeSaveModal();
          return;
        }
        if (this.helpOpen || this.metaOpen || this.restartConfirmOpen) {
          this.helpOpen = false;
          this.metaOpen = false;
          this.restartConfirmOpen = false;
          this.syncModal();
        }
      }
    });
  }

  handleEscape(): boolean {
    if (this.moreMenuOpen) {
      this.setMoreMenuOpen(false);
      return true;
    }
    if (this.codexOpen) {
      this.closeCodex();
      return true;
    }
    if (this.leaderboardOpen) {
      this.closeLeaderboard();
      return true;
    }
    if (this.saveOpen) {
      this.closeSaveModal();
      return true;
    }
    if (this.restartConfirmOpen || this.helpOpen || this.metaOpen) {
      this.restartConfirmOpen = false;
      this.helpOpen = false;
      this.metaOpen = false;
      this.syncModal();
      return true;
    }
    return false;
  }

  showToast(text: string, tone: 'info' | 'gold' | 'sell' | 'warn' = 'info'): void {
    this.elHudToast.textContent = text;
    this.elHudToast.className = `hud-toast is-${tone}`;
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastTimerId = window.setTimeout(() => {
      this.elHudToast.classList.add('is-hidden');
      this.toastTimerId = null;
    }, 2400);
  }

  private isShopSellOverlayVisibleOnScreen(): boolean {
    const rect = this.elDockShopCard.getBoundingClientRect();
    return (
      rect.width > 40 &&
      rect.height > 40 &&
      rect.top < window.innerHeight - 36 &&
      rect.bottom > 48
    );
  }

  setDragSellState(drag: DragSellState | null): void {
    if (!drag || this.engine.state.mode !== 'play') {
      if (this.lastDragSellKey !== '') {
        this.lastDragSellKey = '';
        this.elShopSellOverlay.classList.add('is-hidden');
        this.elShopSellOverlay.classList.remove('is-hovering', 'is-blocked');
        this.elDockShopCard.classList.remove('is-sell-active', 'is-sell-hovering');
        this.elMobileSellDropzone.classList.add('is-hidden');
        this.elMobileSellDropzone.classList.remove('is-hovering', 'is-blocked');
      }
      return;
    }

    const canSell = this.engine.canSellSlot(drag.from);
    const refund = this.engine.getSellRefund(drag.spirit);
    const def = SPIRIT_MAP[drag.spirit.defId];
    const shopVisible = this.isShopSellOverlayVisibleOnScreen();
    const key = `${drag.spirit.uid}:${canSell ? 1 : 0}:${drag.hovering ? 1 : 0}:${shopVisible ? 1 : 0}`;
    if (key === this.lastDragSellKey) return;
    this.lastDragSellKey = key;

    const mainTitle = !canSell
      ? '至少保留 1 枚器灵护阵'
      : drag.hovering
        ? `松手立即出售 · +${refund} 灵石`
        : '拖至此分解出售';
    const subLine = !canSell
      ? `${def.name} 为场上最后一枚器灵，无法出售`
      : drag.hovering
        ? `分解「${def.name}（${TIER_NAMES[drag.spirit.tier]}）」即刻入账`
        : `返还 +${refund} 灵石 · ${def.name}（${TIER_NAMES[drag.spirit.tier]}）`;

    if (shopVisible) {
      this.elShopSellOverlay.innerHTML = `
        <span class="sell-zone-seal" aria-hidden="true">${drag.hovering && canSell ? '售' : '❖'}</span>
        <strong class="sell-zone-title">${mainTitle}</strong>
        <span class="sell-zone-sub">${subLine}</span>
      `;
      this.elShopSellOverlay.classList.remove('is-hidden');
      this.elShopSellOverlay.classList.toggle('is-hovering', drag.hovering && canSell);
      this.elShopSellOverlay.classList.toggle('is-blocked', !canSell);
      this.elDockShopCard.classList.add('is-sell-active');
      this.elDockShopCard.classList.toggle('is-sell-hovering', drag.hovering && canSell);
      this.elMobileSellDropzone.classList.add('is-hidden');
    } else {
      // Mobile fallback when player drags from canvas while Synergy or Rings tab is open
      this.elShopSellOverlay.classList.add('is-hidden');
      this.elDockShopCard.classList.remove('is-sell-active', 'is-sell-hovering');
      this.elMobileSellDropzone.innerHTML = `
        <span class="sell-zone-seal is-mini" aria-hidden="true">售</span>
        <span class="mobile-sell-text"><strong>${mainTitle}</strong><em>${canSell ? `返还 +${refund} 灵石` : '无法出售'}</em></span>
      `;
      this.elMobileSellDropzone.classList.remove('is-hidden');
      this.elMobileSellDropzone.classList.toggle('is-hovering', drag.hovering && canSell);
      this.elMobileSellDropzone.classList.toggle('is-blocked', !canSell);
    }
  }

  hitTestSellZone(clientX: number, clientY: number): boolean {
    if (!this.elShopSellOverlay.classList.contains('is-hidden')) {
      const r = this.elDockShopCard.getBoundingClientRect();
      if (
        r.width > 0 &&
        r.height > 0 &&
        clientX >= r.left &&
        clientX <= r.right &&
        clientY >= r.top &&
        clientY <= r.bottom
      ) {
        return true;
      }
    }
    if (!this.elMobileSellDropzone.classList.contains('is-hidden')) {
      const r = this.elMobileSellDropzone.getBoundingClientRect();
      if (
        r.width > 0 &&
        r.height > 0 &&
        clientX >= r.left &&
        clientX <= r.right &&
        clientY >= r.top &&
        clientY <= r.bottom
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Called from main animation loop.
   * Rebuilds DOM panels strictly when state.uiVersion changes;
   * only updates lightweight textContent values during live combat at throttled cadence.
   */
  sync(force = false): void {
    const s = this.engine.state;
    const now = performance.now();

    if (force || s.uiVersion !== this.lastUiVersion) {
      this.lastUiVersion = s.uiVersion;
      this.syncTitleHub();
      this.syncTopControls();
      this.syncWavePreview();
      this.syncRingDirControls();
      this.syncSynergyBadges();
      this.syncPassives();
      this.syncTutorial();
      this.syncInspector();
      this.syncBench();
      this.syncOverflowBench();
      this.syncShopAndMerge();
      this.syncModal();
      this.syncLiveReadouts();
      this.lastLiveTickMs = now;
      return;
    }

    if (now - this.lastLiveTickMs > 120) {
      this.lastLiveTickMs = now;
      this.syncLiveReadouts();
    }
  }

  private setMobileTab(tab: 'shop' | 'synergy' | 'rings'): void {
    this.activeMobileTab = tab;
    this.elStageWrap.dataset.mobileTab = tab;
    this.elMobileTabBar
      .querySelectorAll<HTMLButtonElement>('[data-mobile-tab-target]')
      .forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.mobileTabTarget === tab);
      });
  }

  private syncTitleHub(): void {
    const s = this.engine.state;
    const isTitle = s.mode === 'title';

    this.elTitleHub.classList.toggle('is-hidden', !isTitle);
    this.elStageWrap.classList.toggle('is-title-mode', isTitle);
    this.elTopBar.classList.toggle('is-hidden', isTitle);
    this.elSideLeft.classList.toggle('is-hidden', isTitle);
    this.elSideRight.classList.toggle('is-hidden', isTitle);
    this.elMobileTabBar.classList.toggle('is-hidden', isTitle);

    if (!isTitle) {
      return;
    }

    const meta = this.engine.meta;
    const affordable = canAffordAnyMetaUpgrade(meta);
    const hasActive = this.engine.hasActiveRun();
    const activeWave = this.engine.getActiveRunWave();
    const lvInfo = countTotalUpgradeLevels(meta);

    this.elTitleHub.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'title-hub-card';

    // Top emblem + title + subtitle
    const hero = document.createElement('div');
    hero.className = 'title-hero';

    const sealWrap = document.createElement('div');
    sealWrap.className = 'title-seal-row';
    sealWrap.innerHTML = `
      <span class="title-seal">阵</span>
      <span class="title-ver-pill">v${APP_VERSION}</span>
    `;
    if (isFullscreenSupported()) {
      const fsActive = isFullscreenActive();
      const titleFsBtn = document.createElement('button');
      titleFsBtn.type = 'button';
      titleFsBtn.id = 'btn-title-fullscreen';
      titleFsBtn.className = `title-fs-btn${fsActive ? ' is-on' : ''}`;
      titleFsBtn.setAttribute('aria-label', fsActive ? '退出全屏' : '全屏');
      titleFsBtn.innerHTML = `${getFullscreenIconSvg(fsActive)}<span>${fsActive ? '退出全屏' : '全屏'}</span>`;
      titleFsBtn.addEventListener('click', () => {
        this.engine.audio.playClick();
        void toggleFullscreen();
      });
      sealWrap.appendChild(titleFsBtn);
    }

    const h1 = document.createElement('h1');
    h1.className = 'title-main';
    h1.textContent = '器灵布阵';

    const en = document.createElement('div');
    en.className = 'title-en';
    en.textContent = 'AURA ARRAY';

    const sub = document.createElement('p');
    sub.className = 'title-tagline';
    sub.textContent = '无尽推演 · 聚十重共鸣 · 破万墨妖潮';

    hero.append(sealWrap, h1, en, sub);

    // Persistent Meta Stats Strip
    const statsStrip = document.createElement('div');
    statsStrip.className = 'title-meta-strip';
    statsStrip.innerHTML = `
      <div class="title-meta-item is-gold">
        <span class="title-meta-label">当前道韵</span>
        <strong>${meta.daoEssence}</strong>
      </div>
      <div class="title-meta-item">
        <span class="title-meta-label">最高推进</span>
        <strong>${meta.highestWave > 0 ? `第 ${meta.highestWave} 波` : '尚未出阵'}</strong>
      </div>
      <div class="title-meta-item">
        <span class="title-meta-label">历练 / 修行</span>
        <strong>${meta.totalRuns} 局 · ${lvInfo.current}/${lvInfo.max}</strong>
      </div>
    `;

    // Primary CTA row
    const primaryRow = document.createElement('div');
    primaryRow.className = 'title-primary-row';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.id = 'btn-title-start';
    playBtn.className = 'title-primary-cta';
    playBtn.textContent = hasActive ? `继续当前演阵（第 ${activeWave} 波）` : '开始演阵';
    playBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      if (hasActive) {
        this.engine.resumeActiveRun();
      } else {
        this.engine.setupNewRun();
      }
      this.sync();
    });
    primaryRow.appendChild(playBtn);

    if (hasActive) {
      const freshBtn = document.createElement('button');
      freshBtn.type = 'button';
      freshBtn.id = 'btn-title-new-run';
      freshBtn.className = 'title-restart-cta';
      freshBtn.textContent = '重新开局';
      freshBtn.addEventListener('click', () => {
        this.engine.audio.playClick();
        this.helpOpen = false;
        this.metaOpen = false;
        this.engine.setupNewRun();
        this.sync();
      });
      primaryRow.appendChild(freshBtn);
    }

    // Secondary Hub Buttons: 道韵修行 / 阵图图鉴 / 玩法要诀
    const secondaryRow = document.createElement('div');
    secondaryRow.className = 'title-secondary-row';

    const metaBtn = document.createElement('button');
    metaBtn.type = 'button';
    metaBtn.id = 'btn-title-meta';
    metaBtn.className = `title-hub-btn${affordable ? ' has-badge' : ''}`;
    metaBtn.innerHTML = `
      <span class="hub-btn-title">道韵修行${affordable ? '<em class="hub-alert-pill">可突破</em>' : ''}</span>
      <span class="hub-btn-sub">永久强化灵脉与器灵</span>
    `;
    metaBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = true;
      this.syncModal();
    });

    const galleryBtn = document.createElement('button');
    galleryBtn.type = 'button';
    galleryBtn.id = 'btn-title-gallery';
    galleryBtn.className = 'title-hub-btn';
    galleryBtn.innerHTML = `
      <span class="hub-btn-title">阵图图鉴</span>
      <span class="hub-btn-sub">器灵、妖潮与仙阵百科</span>
    `;
    galleryBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.openCodex('formations');
    });

    const lbBtn = document.createElement('button');
    lbBtn.type = 'button';
    lbBtn.id = 'btn-title-leaderboard';
    lbBtn.className = 'title-hub-btn';
    lbBtn.innerHTML = `
      <span class="hub-btn-title">仙阵榜</span>
      <span class="hub-btn-sub">Top 50 复盘与分享海报</span>
    `;
    lbBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.openLeaderboard();
    });

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.id = 'btn-title-help';
    helpBtn.className = 'title-hub-btn';
    helpBtn.innerHTML = `
      <span class="hub-btn-title">玩法要诀</span>
      <span class="hub-btn-sub">套装与天雷说明</span>
    `;
    helpBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.helpOpen = true;
      this.syncModal();
    });

    secondaryRow.append(metaBtn, galleryBtn, lbBtn, helpBtn);

    // Compact Save Transfer Bar (balanced beneath the 4-button secondary row)
    const saveBarBtn = document.createElement('button');
    saveBarBtn.type = 'button';
    saveBarBtn.id = 'btn-title-save';
    saveBarBtn.className = 'title-save-btn';
    saveBarBtn.innerHTML = `
      <span class="title-save-left">
        <span class="title-save-seal" aria-hidden="true">档</span>
        <strong>存档管理</strong>
      </span>
      <span class="title-save-sub">复制存档码 · 导出 / 导入文件（跨浏览器与手机端迁移）</span>
    `;
    saveBarBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.openSaveModal();
    });

    // Subtle poetic progression motif
    const loopStrip = document.createElement('div');
    loopStrip.className = 'title-loop-strip';
    loopStrip.innerHTML = `
      <span><strong>排布三环</strong></span>
      <i aria-hidden="true">→</i>
      <span><strong>天雷破妖</strong></span>
      <i aria-hidden="true">→</i>
      <span><strong>道韵永存</strong></span>
    `;

    const authorCredit = document.createElement('div');
    authorCredit.className = 'title-author-credit';
    authorCredit.textContent = 'by Romantic-White';

    card.append(hero, statsStrip, primaryRow, secondaryRow, saveBarBtn, loopStrip, authorCredit);
    this.elTitleHub.appendChild(card);
  }

  private syncLiveReadouts(): void {
    const s = this.engine.state;
    if (s.mode === 'play') {
      if (s.essence !== this.lastEssenceVal) {
        this.lastEssenceVal = s.essence;
        this.elEssenceText.textContent = `${s.essence}`;
      }
      this.elEssencePill.classList.toggle('is-essence-flash', s.essenceGainFlash > 0.02);

      const hpStr =
        s.coreShield > 0
          ? `${Math.ceil(s.coreHp)}/${s.coreMaxHp} +${Math.ceil(s.coreShield)}盾`
          : `${Math.ceil(s.coreHp)} / ${s.coreMaxHp}`;
      if (hpStr !== this.lastHpText) {
        this.lastHpText = hpStr;
        this.elHpText.textContent = hpStr;
      }
      const hpPct = Math.max(0, Math.min(100, (s.coreHp / Math.max(1, s.coreMaxHp)) * 100));
      this.elHpFill.style.width = `${hpPct.toFixed(1)}%`;
      this.elHpPill.classList.toggle('is-low-hp', hpPct <= 35);

      let ctaText = '';
      let ctaSub = '';
      let ctaDisabled = false;
      let isThunderReady = false;
      let isThunderCharging = false;

      if (s.phase === 'prep') {
        ctaText = '开启演阵';
        ctaDisabled = this.engine.countBoardSpirits() === 0;
        ctaSub = ctaDisabled ? '请先从器灵囊放置器灵入阵' : '布阵期 · 调位、升阶或切换环向';
      } else if (s.phase === 'combat') {
        if (s.thunderCooldown <= 0.01 && !s.paused) {
          ctaText = '⚡ 阵眼天雷（就绪）';
          ctaSub = `点击阵面或按 Space 落雷 · ${s.waveDefeatedEnemies}/${s.waveTotalEnemies}`;
          ctaDisabled = false;
          isThunderReady = true;
        } else {
          ctaText = `⚡ 天雷蓄势 ${s.thunderCooldown.toFixed(1)}s`;
          ctaSub = `演阵中 ${s.waveDefeatedEnemies}/${s.waveTotalEnemies} · 可买商店、三合一与调转向`;
          ctaDisabled = true;
          isThunderCharging = true;
        }
      } else if (s.phase === 'draft') {
        ctaText = '选取波次赏赐';
        ctaSub = '从三张签文中择一强化大阵';
        ctaDisabled = true;
      } else if (s.phase === 'victory') {
        ctaText = '破阵功成';
        ctaSub = '已结算本局道韵';
        ctaDisabled = true;
      } else {
        ctaText = '阵眼崩解';
        ctaSub = '已结算本局道韵';
        ctaDisabled = true;
      }

      if (ctaText !== this.lastCtaText) {
        this.lastCtaText = ctaText;
        this.elBtnStartWave.textContent = ctaText;
      }
      if (ctaSub !== this.lastCtaSubText) {
        this.lastCtaSubText = ctaSub;
        this.elCtaSub.textContent = ctaSub;
      }
      this.elBtnStartWave.disabled = ctaDisabled;
      this.elBtnStartWave.classList.toggle('is-thunder-ready', isThunderReady);
      this.elBtnStartWave.classList.toggle('is-thunder-charging', isThunderCharging);

      // Top-Center Boss HP Bar (visible whenever a live Ink Boss is on the battlefield!)
      const activeBosses = s.enemies.filter((e) => e.kind === 'boss' && e.hp > 0);
      if (s.phase === 'combat' && activeBosses.length > 0) {
        const curHp = activeBosses.reduce((sum, b) => sum + Math.max(0, b.hp), 0);
        const maxHp = activeBosses.reduce((sum, b) => sum + b.maxHp, 0);
        const ratio = Math.max(0, Math.min(1, curHp / Math.max(1, maxHp)));
        const waveDef = getWaveDef(s.wave);
        const label =
          activeBosses.length > 1
            ? `${waveDef.bossName ?? '墨印首领'} ×${activeBosses.length}`
            : `${waveDef.bossName ?? '墨印首领'} · 第 ${s.wave} 波首领`;
        this.elBossHpName.textContent = label;
        this.elBossHpVal.textContent = `${Math.ceil(curHp)} / ${Math.ceil(maxHp)}`;
        this.elBossHpFill.style.width = `${(ratio * 100).toFixed(1)}%`;
        this.elBossHpBar.classList.remove('is-hidden');
      } else {
        this.elBossHpBar.classList.add('is-hidden');
      }
    } else {
      this.elBossHpBar.classList.add('is-hidden');
    }

    // Lightweight in-place text update for live inspected spirit damage & Taiji phase
    const dmgEl = document.getElementById('inspector-dmg-val');
    if (dmgEl) {
      const inspectRef = s.selectedSlot ?? s.hoveredSlot;
      const spirit = inspectRef ? this.engine.getSlotContent(inspectRef) : null;
      if (spirit) {
        const dmgText = `${Math.round(spirit.totalDamage)}`;
        if (dmgEl.textContent !== dmgText) dmgEl.textContent = dmgText;
      }
    }
    if (s.synergy.taijiActive) {
      const taijiMeta = this.elSynergyBadges.querySelector<HTMLElement>('[data-synergy-meta="taiji"]');
      if (taijiMeta) {
        const nextText = s.synergy.taijiPhase === 'yin' ? '太阴流转' : '太阳震荡';
        if (taijiMeta.textContent !== nextText) taijiMeta.textContent = nextText;
      }
    }
  }

  private syncTopControls(): void {
    const s = this.engine.state;
    const isTitle = s.mode === 'title';
    const isPlay = s.mode === 'play';

    this.elBtnHome.classList.toggle('is-hidden', !isPlay);
    this.elTopRightControls.classList.toggle('is-hidden', !isPlay);
    this.elTopStatusBar.classList.toggle('is-hidden', !isPlay);
    this.elPlayDock.classList.toggle('is-hidden', !isPlay);

    if (isTitle) return;

    if (isPlay) {
      const rem = BOSS_WAVE_INTERVAL - (s.wave % BOSS_WAVE_INTERVAL);
      const isBossWave = s.wave % BOSS_WAVE_INTERVAL === 0;
      this.elWaveText.textContent = `第 ${s.wave} 波`;
      this.elWaveTitle.textContent = isBossWave ? '首领降临！' : `距首领 ${rem} 波`;
      this.elWaveTitle.classList.toggle('is-boss-alert', isBossWave);
      this.elEssenceText.textContent = `${s.essence}`;
    }

    this.elBtnSpeed.textContent = `${s.speedMultiplier}×`;
    this.elBtnSpeed.classList.toggle('is-on', s.speedMultiplier === 2);
    this.elBtnMobSpeed.textContent = `${s.speedMultiplier}×`;
    this.elBtnMobSpeed.classList.toggle('is-on', s.speedMultiplier === 2);

    this.elBtnPause.textContent = s.paused ? '继续' : '暂停';
    this.elBtnPause.classList.toggle('is-on', s.paused);
    this.elBtnMobPause.textContent = s.paused ? '继续' : '暂停';
    this.elBtnMobPause.classList.toggle('is-on', s.paused);

    const muted = this.engine.audio.isMuted();
    this.elBtnMute.textContent = muted ? '🔇' : '🔊';
    this.elBtnMute.classList.toggle('is-muted', muted);
    this.elBtnMute.classList.toggle('is-on', !muted);
    this.elBtnMute.dataset.tip = muted ? '当前已静音 · 点击开启音效 (快捷键 M)' : '当前音效开启 · 点击静音 (快捷键 M)';
    this.elBtnMobMute.textContent = muted ? '🔇' : '🔊';
    this.elBtnMobMute.classList.toggle('is-muted', muted);
    this.elBtnMobMute.classList.toggle('is-on', !muted);

    this.syncFullscreenControls();
  }

  private syncFullscreenControls(): void {
    const supported = isFullscreenSupported();
    const active = supported && isFullscreenActive();
    const label = active ? '退出全屏' : '全屏';

    if (this.elBtnFullscreen) {
      this.elBtnFullscreen.classList.toggle('is-hidden', !supported);
      if (supported) {
        this.elBtnFullscreen.innerHTML = `${getFullscreenIconSvg(active)}<span>${label}</span>`;
        this.elBtnFullscreen.classList.toggle('is-on', active);
        this.elBtnFullscreen.setAttribute('aria-label', label);
        this.elBtnFullscreen.dataset.tip = active ? '退出全屏显示' : '一键切换全屏沉浸模式';
      }
    }

    if (this.elBtnMobFullscreen) {
      this.elBtnMobFullscreen.classList.toggle('is-hidden', !supported);
      this.elBtnMobFullscreen.classList.toggle('is-on', active);
      if (this.elBtnMobFullscreenLabel) {
        this.elBtnMobFullscreenLabel.textContent = label;
      }
    }

    const titleFsBtn = document.getElementById('btn-title-fullscreen') as HTMLButtonElement | null;
    if (titleFsBtn) {
      titleFsBtn.classList.toggle('is-hidden', !supported);
      if (supported) {
        titleFsBtn.innerHTML = `${getFullscreenIconSvg(active)}<span>${label}</span>`;
        titleFsBtn.classList.toggle('is-on', active);
        titleFsBtn.setAttribute('aria-label', label);
      }
    }
  }

  private syncWavePreview(): void {
    const s = this.engine.state;
    const shouldShow = s.mode === 'play' && s.phase === 'prep';
    this.elWavePreviewBar.classList.toggle('is-hidden', !shouldShow);
    if (!shouldShow) return;

    const waveDef = getWaveDef(s.wave);
    const counts = new Map<EnemyKind, number>();
    let bossArchetype = waveDef.bossArchetype;
    for (const grp of waveDef.groups) {
      counts.set(grp.kind, (counts.get(grp.kind) ?? 0) + grp.count);
      if (grp.kind === 'boss' && grp.bossArchetype) {
        bossArchetype = grp.bossArchetype;
      }
    }

    this.elWavePreviewBar.innerHTML = '';

    const lead = document.createElement('span');
    lead.className = `wave-preview-lead${waveDef.isBossWave ? ' is-boss' : ''}`;
    lead.textContent = waveDef.isBossWave ? `第 ${s.wave} 波·首领` : `下波 · 第 ${s.wave} 波`;
    setStructuredTooltip(
      lead,
      {
        title: `第 ${s.wave} 波 · ${waveDef.title}`,
        accentColor: waveDef.isBossWave ? '#a8281c' : '#c59032',
        badges: waveDef.isBossWave
          ? [{ text: '首领波次', tone: 'warn' }]
          : [{ text: `清波赏 +${waveDef.clearBonus} 石`, tone: 'gold' }],
        rows: [{ badge: '预告', text: waveDef.subtitle }],
      },
      { tapToOpen: true }
    );
    this.elWavePreviewBar.appendChild(lead);

    // Order: boss -> treasure -> special mechanics -> standard
    const order: EnemyKind[] = [
      'boss',
      'treasure',
      'bomber',
      'shielder',
      'healer',
      'blinker',
      'splitter',
      'ward',
      'spear',
      'wisp',
    ];
    for (const kind of order) {
      const cnt = counts.get(kind);
      if (!cnt) continue;
      const def = ENEMY_DEFS[kind];
      const bossDef = kind === 'boss' && bossArchetype ? BOSS_ARCHETYPE_DEFS[bossArchetype] : null;
      const accent = bossDef ? bossDef.accentColor : def.accentColor;

      const chip = document.createElement('span');
      chip.className = `wave-preview-chip${kind === 'boss' ? ' is-boss' : kind === 'treasure' ? ' is-treasure' : ''}`;
      chip.innerHTML = `${getEnemyMiniGlyphSvg(kind, accent)}<strong class="wave-chip-count">×${cnt}</strong>`;

      const enemyCard: TooltipCardData = bossDef
        ? {
            title: bossDef.name,
            subtitle: `本波首领 ×${cnt}`,
            accentColor: bossDef.accentColor,
            badges: [
              { text: bossDef.tag, tone: 'warn' },
              { text: `+${def.reward} 灵石`, tone: 'gold' },
              { text: '+6 永久道韵', tone: 'active' },
            ],
            rows: [
              { badge: '机制', text: bossDef.summary, tone: 'accent' },
              { badge: '克制', text: bossDef.counterTip, tone: 'counter' },
            ],
          }
        : {
            title: def.name,
            subtitle: `本波出现 ×${cnt}`,
            accentColor: def.accentColor,
            badges: [
              { text: def.tag, tone: 'muted' },
              { text: `赏 +${def.reward} 石`, tone: 'gold' },
            ],
            rows: [
              { badge: '机制', text: def.summary, tone: 'accent' },
              { badge: '克制', text: def.counterTip, tone: 'counter' },
            ],
          };
      setStructuredTooltip(chip, enemyCard, { tapToOpen: true });

      this.elWavePreviewBar.appendChild(chip);
    }
  }

  private syncRingDirControls(): void {
    const s = this.engine.state;
    const followedPresets = loadFollowedPresets();

    // Check if any followed preset requires a specific ring direction that currently mismatches
    const ringDirNeed = new Map<RingIndex, { reqDir: 1 | -1; presetName: string }>();
    for (const pid of followedPresets) {
      const preset = GALLERY_PRESETS.find((p) => p.id === pid);
      const reqDirs = (preset as { requiredRingDirs?: Partial<Record<0 | 1 | 2, 1 | -1>> } | undefined)
        ?.requiredRingDirs;
      if (!preset || !reqDirs) continue;
      for (const rIdx of [0, 1, 2] as RingIndex[]) {
        const req = reqDirs[rIdx];
        if (req && s.rings[rIdx].dir !== req && !ringDirNeed.has(rIdx)) {
          ringDirNeed.set(rIdx, {
            reqDir: req,
            presetName: preset.shortName || preset.name,
          });
        }
      }
    }

    // Mobile Tab 3 red/gold pulse dot whenever a followed formation needs a ring direction flip
    this.elMobileTabRingsDot.classList.toggle('is-hidden', ringDirNeed.size === 0);

    this.elRingDirControls.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const rIdx = i as RingIndex;
      const cfg = RING_CONFIGS[rIdx];
      const ring = s.rings[rIdx];
      const count = ring.slots.filter((x) => x !== null).length;
      const need = ringDirNeed.get(rIdx);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ring-dir-btn${need ? ' needs-dir-flip' : ''}`;
      if (s.mode === 'play' && s.tutorialStep === 3 && rIdx === 0) {
        btn.classList.add('tutorial-spotlight');
      }
      btn.dataset.tip = need
        ? `已关注「${need.presetName}」需将${cfg.name}切为${need.reqDir === 1 ? '顺时针 ↻' : '逆时针 ↺'}方可激发专属绝技！`
        : `点击切换${cfg.name}旋转方向（逆向触发快交爆发，同向触发锁轨集火）`;

      const left = document.createElement('span');
      left.textContent = `${cfg.name} (${count}/${cfg.slotCount})`;

      const rightWrap = document.createElement('span');
      rightWrap.className = 'ring-dir-right';

      if (need) {
        const flipPill = document.createElement('span');
        flipPill.className = `ring-need-pill ${need.reqDir === 1 ? 'is-yang' : 'is-yin'}`;
        flipPill.textContent = need.reqDir === 1 ? '需顺↻' : '需逆↺';
        rightWrap.appendChild(flipPill);
      }

      const right = document.createElement('span');
      right.className = `ring-dir-badge ${ring.dir === 1 ? 'cw' : 'ccw'}`;
      right.textContent = ring.dir === 1 ? '顺时针 ↻' : '逆时针 ↺';
      rightWrap.appendChild(right);

      btn.append(left, rightWrap);
      btn.addEventListener('click', () => {
        this.engine.toggleRingDirection(rIdx);
        this.sync();
      });
      this.elRingDirControls.appendChild(btn);

      // Minimal relationship badge between Ring 0<->1 and Ring 1<->2
      if (i < 2) {
        const nextRing = s.rings[(i + 1) as RingIndex];
        const isFast = ring.dir !== nextRing.dir;
        const relRow = document.createElement('div');
        relRow.className = 'ring-rel-row';

        const pill = document.createElement('span');
        pill.className = `ring-rel-pill ${isFast ? 'is-fast' : 'is-lock'}`;
        pill.textContent = isFast
          ? `${cfg.name}↔${RING_CONFIGS[i + 1].name} · ⚡快交`
          : `${cfg.name}↔${RING_CONFIGS[i + 1].name} · ∞锁轨`;
        pill.dataset.tip = isFast
          ? `${cfg.name}与${RING_CONFIGS[i + 1].name}反向旋转：擦肩同径高频触发双环瞬交爆发（10组反应）。`
          : `${cfg.name}与${RING_CONFIGS[i + 1].name}同向旋转：并肩对齐进入 1.5~2.4s 锁轨光桥持续集火或撑盾。`;

        relRow.appendChild(pill);
        this.elRingDirControls.appendChild(relRow);
      }
    }
  }

  private collectOwnedSpiritSets(): { deployed: Set<SpiritId>; benched: Set<SpiritId> } {
    const s = this.engine.state;
    const deployed = new Set<SpiritId>();
    const benched = new Set<SpiritId>();
    for (const ring of s.rings) {
      for (const sp of ring.slots) {
        if (sp) deployed.add(sp.defId);
      }
    }
    for (const sp of s.bench) {
      if (sp) benched.add(sp.defId);
    }
    for (const sp of s.overflowBench) {
      if (sp) benched.add(sp.defId);
    }
    return { deployed, benched };
  }

  private buildTraitTooltipCard(
    name: string,
    shortTag: string,
    color: string,
    count: number,
    activeTier: 0 | 2 | 3 | 4 | 5,
    tiers: readonly { tier: number; name: string; detail: string }[],
    memberDefs: readonly { id: SpiritId; name: string }[],
    owned: { deployed: Set<SpiritId>; benched: Set<SpiritId> }
  ): TooltipCardData {
    return {
      title: name,
      subtitle: shortTag,
      accentColor: color,
      badges: [
        activeTier >= 2
          ? { text: `已激活 ${activeTier}件 · 当前 ${count}件`, tone: 'active' }
          : { text: count > 0 ? `当前 ${count}/2件` : '未激活', tone: 'muted' },
        { text: 'Ⅰ/Ⅱ阶=1件 · Ⅲ阶=2件', tone: 'gold' },
      ],
      membersLabel: '成员',
      members: memberDefs.map((m) => ({
        name: m.name,
        deployed: owned.deployed.has(m.id),
        benched: !owned.deployed.has(m.id) && owned.benched.has(m.id),
      })),
      rows: tiers.map((t) => ({
        badge: `${t.tier}件`,
        title: t.name,
        text: t.detail,
        active: count >= t.tier,
        current: activeTier === t.tier,
      })),
    };
  }

  private syncSynergyBadges(): void {
    const s = this.engine.state;
    const syn = s.synergy;
    const ampPct = Math.round(syn.triAmpMultiplier * 100);
    const ownedSpirits = this.collectOwnedSpiritSets();

    const TIER_LEVELS: Array<2 | 3 | 4 | 5> = [2, 3, 4, 5];

    const activeGeoCount = GEO_FORMATION_ORDER.filter((id) => syn.geo[id].tier > 0).length;
    const activeTraitCount =
      SCHOOL_ORDER.filter((id) => syn.schools[id].tier >= 2).length +
      ROLE_ORDER.filter((id) => syn.roles[id].tier >= 2).length;
    const activeImmortals = [...(syn.immortalFormations ?? [])].sort(
      (a, b) =>
        GRADE_META[resolveGradeKey(b as { grade?: FormationGradeKey; requiredCount?: number })].rank -
        GRADE_META[resolveGradeKey(a as { grade?: FormationGradeKey; requiredCount?: number })].rank
    );

    const totalActiveMobile = activeImmortals.length + activeGeoCount + activeTraitCount;
    this.elMobileTabSynergyBadge.textContent = `${totalActiveMobile}`;
    this.elMobileTabSynergyBadge.classList.toggle('is-hidden', totalActiveMobile === 0);

    const baseSummary =
      activeImmortals.length > 0
        ? `品${activeImmortals.length} · 阵${activeGeoCount}/6 · 套${activeTraitCount}/10`
        : `阵${activeGeoCount}/6 · 套${activeTraitCount}/10`;
    this.elSynergyAmpHint.textContent =
      ampPct > 100 ? `${baseSummary} · ${ampPct}%` : baseSummary;

    this.elSynergyBadges.innerHTML = '';

    // 0. Active Graded Formations (仙 → 天 → 地 → 人, stackable!) at the very top!
    if (activeImmortals.length > 0) {
      const immGrp = document.createElement('div');
      immGrp.className = 'synergy-group-label is-immortal-label';
      immGrp.textContent = `已启品阶阵法（${activeImmortals.length} 阵叠加）`;
      this.elSynergyBadges.appendChild(immGrp);

      for (const imm of activeImmortals) {
        const gKey = resolveGradeKey(imm as { grade?: FormationGradeKey; requiredCount?: number });
        const gMeta = GRADE_META[gKey];
        const polarityLabel = (imm as { polarityLabel?: string }).polarityLabel;
        const polBadge = getPolarityBadge(polarityLabel);

        const card = document.createElement('div');
        card.className = `synergy-item is-active is-immortal is-grade-${gKey}`;
        card.style.setProperty('--syn-color', imm.accentColor);
        setStructuredTooltip(
          card,
          {
            title: imm.name,
            subtitle: imm.effectTitle,
            accentColor: imm.accentColor,
            badges: [
              { text: gMeta.label, tone: 'active' },
              ...(polarityLabel ? [{ text: polarityLabel, tone: 'gold' as const }] : []),
              { text: `核心 ${imm.requiredCount} 子`, tone: 'muted' },
            ],
            rows: [
              {
                badge: '绝技',
                title: imm.effectTitle,
                text: imm.effectSummary,
                active: true,
                current: true,
              },
              {
                badge: '规则',
                text: `可多阵同时叠加；保留全部 {${imm.requiredCount}} 枚核心器灵即可维持，余位再增他器不变。`,
              },
            ],
          },
          { tapToOpen: true }
        );

        const top = document.createElement('div');
        top.className = 'synergy-row-top';

        const left = document.createElement('span');
        left.className = 'immortal-title-wrap';

        const seal = document.createElement('span');
        seal.className = `grade-seal grade-${gKey}`;
        seal.textContent = gMeta.char;

        const name = document.createElement('span');
        name.className = 'synergy-name';
        name.textContent = imm.shortName || imm.name;
        name.style.color = imm.accentColor;

        left.append(seal, name);
        if (polBadge) {
          const polEl = document.createElement('span');
          polEl.className = `polarity-pill is-${polBadge.tone} is-xs`;
          polEl.textContent = polBadge.text;
          left.appendChild(polEl);
        }

        const effTag = document.createElement('span');
        effTag.className = 'immortal-effect-pill';
        effTag.textContent = imm.effectTitle;

        top.append(left, effTag);

        const sub = document.createElement('div');
        sub.className = 'synergy-sub';
        renderRichText(sub, imm.effectSummary);

        card.append(top, sub);
        this.elSynergyBadges.appendChild(card);
      }
    }

    interface TraitCardData {
      kind: 'school' | 'role';
      id: string;
      name: string;
      color: string;
      shortTag: string;
      count: number;
      tier: 0 | 2 | 3 | 4 | 5;
      nextThreshold: 0 | 2 | 3 | 4 | 5 | null;
      oneAway: boolean;
      summary: string;
      tooltipCard: TooltipCardData;
      priority: number;
    }

    const traitCards: TraitCardData[] = [];

    for (const sid of SCHOOL_ORDER) {
      const def = SCHOOL_SET_DEFS[sid];
      const st = syn.schools[sid];
      const members = SPIRIT_DEFS.filter((d) => d.school === sid).map((d) => ({ id: d.id, name: d.name }));
      const oneAway = st.nextThreshold !== null && st.nextThreshold - st.count === 1;
      const activeDef = st.tier >= 2 ? def.tiers.find((t) => t.tier === st.tier) : null;
      const nextDef = st.nextThreshold ? def.tiers.find((t) => t.tier === st.nextThreshold) : null;
      traitCards.push({
        kind: 'school',
        id: sid,
        name: def.name,
        color: def.color,
        shortTag: def.shortTag,
        count: st.count,
        tier: st.tier,
        nextThreshold: st.nextThreshold,
        oneAway,
        summary: activeDef ? activeDef.summary : nextDef ? `再加 {1} 件激活：${nextDef.summary}` : def.shortTag,
        tooltipCard: this.buildTraitTooltipCard(
          def.name,
          def.shortTag,
          def.color,
          st.count,
          st.tier,
          def.tiers,
          members,
          ownedSpirits
        ),
        priority: (st.tier >= 2 ? 100 + st.tier * 10 : oneAway ? 50 : 0) + st.count,
      });
    }

    for (const rid of ROLE_ORDER) {
      const def = ROLE_SET_DEFS[rid];
      const st = syn.roles[rid];
      const members = SPIRIT_DEFS.filter((d) => d.role === rid).map((d) => ({ id: d.id, name: d.name }));
      const oneAway = st.nextThreshold !== null && st.nextThreshold - st.count === 1;
      const activeDef = st.tier >= 2 ? def.tiers.find((t) => t.tier === st.tier) : null;
      const nextDef = st.nextThreshold ? def.tiers.find((t) => t.tier === st.nextThreshold) : null;
      traitCards.push({
        kind: 'role',
        id: rid,
        name: def.name,
        color: def.color,
        shortTag: def.shortTag,
        count: st.count,
        tier: st.tier,
        nextThreshold: st.nextThreshold,
        oneAway,
        summary: activeDef ? activeDef.summary : nextDef ? `再加 {1} 件激活：${nextDef.summary}` : def.shortTag,
        tooltipCard: this.buildTraitTooltipCard(
          def.name,
          def.shortTag,
          def.color,
          st.count,
          st.tier,
          def.tiers,
          members,
          ownedSpirits
        ),
        priority: (st.tier >= 2 ? 92 + st.tier * 10 : oneAway ? 44 : 0) + st.count,
      });
    }

    traitCards.sort((a, b) => b.priority - a.priority);

    const activeOrNearTraits = traitCards.filter((c) => c.tier >= 2 || c.oneAway);
    const dormantTraits = traitCards.filter((c) => c.tier === 0 && !c.oneAway);

    const geoEntries = GEO_FORMATION_ORDER.map((gid) => {
      const def = GEO_FORMATION_DEFS[gid];
      const st = syn.geo[gid];
      const activeTierDef = st.tier > 0 ? def.tiers.find((t) => t.tier === st.tier) : null;
      const tooltipCard: TooltipCardData = {
        title: def.name,
        subtitle: def.shortRule,
        accentColor: def.color,
        badges: [
          activeTierDef
            ? { text: `已激活 ${activeTierDef.badge}阵 · ${activeTierDef.name}`, tone: 'active' }
            : { text: '未激活', tone: 'muted' },
          { text: '几何阵法', tone: 'gold' },
        ],
        rows: def.tiers.map((t) => ({
          badge: `${t.badge}阵`,
          title: t.name,
          condition: t.condition,
          text: t.detail,
          active: st.tier >= t.tier,
          current: st.tier === t.tier,
        })),
      };
      return {
        id: gid,
        def,
        state: st,
        tooltipCard,
      };
    });

    const activeGeos = geoEntries.filter((g) => g.state.tier > 0).sort((a, b) => b.state.tier - a.state.tier);
    const dormantGeos = geoEntries.filter((g) => g.state.tier === 0);

    // 1. Active Geometric Formations ([小] [大] [满])
    if (activeGeos.length > 0) {
      const grp = document.createElement('div');
      grp.className = 'synergy-group-label';
      grp.textContent = '已激活几何阵法';
      this.elSynergyBadges.appendChild(grp);

      for (const g of activeGeos) {
        const card = document.createElement('div');
        card.className = `synergy-item is-active is-geo-tier-${g.state.tier}`;
        card.style.setProperty('--syn-color', g.def.color);
        setStructuredTooltip(card, g.tooltipCard, { tapToOpen: true });

        const top = document.createElement('div');
        top.className = 'synergy-row-top';

        const name = document.createElement('span');
        name.className = 'synergy-name';
        name.textContent = g.def.name;

        const seals = document.createElement('span');
        seals.className = 'geo-seal-strip';
        for (const t of g.def.tiers) {
          const badge = document.createElement('span');
          const lit = g.state.tier >= t.tier;
          const current = g.state.tier === t.tier;
          badge.className = `geo-seal-pip tier-${t.tier}${lit ? ' is-lit' : ''}${current ? ' is-current' : ''}`;
          badge.textContent = t.badge;
          seals.appendChild(badge);
        }

        top.append(name, seals);

        const sub = document.createElement('div');
        sub.className = 'synergy-sub';
        sub.textContent = g.state.detail;

        card.append(top, sub);
        this.elSynergyBadges.appendChild(card);
      }
    }

    // 2. Active & 1-Step-Away Tiered Sets (2 / 3 / 4 / 5)
    if (activeOrNearTraits.length > 0) {
      const grp = document.createElement('div');
      grp.className = 'synergy-group-label';
      grp.textContent = '流派 · 职能套装（Ⅲ阶计2件）';
      this.elSynergyBadges.appendChild(grp);

      for (const item of activeOrNearTraits) {
        const isActive = item.tier >= 2;
        const card = document.createElement('div');
        card.className = `synergy-item ${isActive ? 'is-active' : 'is-one-away'}${item.oneAway ? ' is-near-upgrade' : ''}`;
        card.style.setProperty('--syn-color', item.color);
        setStructuredTooltip(card, item.tooltipCard, { tapToOpen: true });

        const top = document.createElement('div');
        top.className = 'synergy-row-top';

        const leftWrap = document.createElement('span');
        leftWrap.className = 'trait-title-wrap';

        const name = document.createElement('span');
        name.className = 'synergy-name';
        name.textContent = item.name;
        name.style.color = isActive ? item.color : '';

        const countPill = document.createElement('span');
        countPill.className = 'trait-count-pill';
        countPill.textContent = `${item.count}`;

        leftWrap.append(name, countPill);

        const beads = document.createElement('span');
        beads.className = 'trait-tier-beads';
        for (const lvl of TIER_LEVELS) {
          const bead = document.createElement('span');
          const lit = item.count >= lvl;
          const next = item.oneAway && item.nextThreshold === lvl;
          bead.className = `trait-bead${lit ? ' is-lit' : ''}${next ? ' is-next' : ''}`;
          bead.textContent = String(lvl);
          beads.appendChild(bead);
        }

        top.append(leftWrap, beads);

        const sub = document.createElement('div');
        sub.className = 'synergy-sub';
        if (item.oneAway && item.nextThreshold) {
          const nearTag = document.createElement('span');
          nearTag.className = 'synergy-need-pill';
          nearTag.textContent = `差1升${item.nextThreshold}`;
          sub.appendChild(nearTag);
        }
        const summarySpan = document.createElement('span');
        renderRichText(summarySpan, item.summary);
        sub.appendChild(summarySpan);

        card.append(top, sub);
        this.elSynergyBadges.appendChild(card);
      }
    }

    // 3. Collapsed Compact Micro-Chip Shelf for Dormant Formations & Sets
    if (dormantGeos.length > 0 || dormantTraits.length > 0) {
      const grp = document.createElement('div');
      grp.className = 'synergy-group-label';
      grp.textContent = '未激活（悬停/点击看条件）';
      this.elSynergyBadges.appendChild(grp);

      const grid = document.createElement('div');
      grid.className = 'synergy-mini-grid';

      for (const g of dormantGeos) {
        const chip = document.createElement('span');
        chip.className = 'synergy-mini-chip is-geo-chip';
        chip.textContent = g.def.name;
        setStructuredTooltip(chip, g.tooltipCard, { tapToOpen: true });
        grid.appendChild(chip);
      }

      for (const t of dormantTraits) {
        const chip = document.createElement('span');
        chip.className = 'synergy-mini-chip';
        chip.textContent = t.count > 0 ? `${t.name} ${t.count}/2` : t.name;
        setStructuredTooltip(chip, t.tooltipCard, { tapToOpen: true });
        grid.appendChild(chip);
      }
      this.elSynergyBadges.appendChild(grid);
    }
  }

  isModalOpen(): boolean {
    return !this.elModalBackdrop.classList.contains('is-hidden');
  }

  private syncTutorial(): void {
    const s = this.engine.state;
    const step = s.mode === 'play' && s.phase === 'prep' ? s.tutorialStep : 0;
    this.elBtnStartWave.classList.toggle('tutorial-spotlight-cta', step === 4);

    // On narrow mobile screens, auto-focus the drawer tab referenced by the active tutorial step
    if (step !== this.lastTutorialStepForMobileTab) {
      this.lastTutorialStepForMobileTab = step;
      if (window.innerWidth <= 960) {
        if (step === 3) this.setMobileTab('rings');
        else if (step === 1 || step === 2 || step === 4) this.setMobileTab('shop');
      }
    }
  }

  private syncPassives(): void {
    const entries = Object.entries(this.engine.state.passives).filter(([, v]) => (v ?? 0) > 0) as Array<
      [PassiveId, number]
    >;
    this.elPassivesCard.classList.toggle('is-hidden', entries.length === 0);
    if (entries.length === 0) return;

    this.elPassiveTags.innerHTML = '';
    for (const [id, stacks] of entries) {
      const def = PASSIVE_DEFS[id];
      const chip = document.createElement('span');
      chip.className = 'passive-chip';
      setStructuredTooltip(
        chip,
        {
          title: def.name,
          badges: stacks > 1 ? [{ text: `已叠 ×${stacks}`, tone: 'gold' }] : [{ text: '波次赏赐', tone: 'gold' }],
          rows: [{ badge: '效果', text: def.description, active: true }],
        },
        { tapToOpen: true }
      );
      chip.textContent = stacks > 1 ? `${def.name} ×${stacks}` : def.name;
      this.elPassiveTags.appendChild(chip);
    }
  }

  syncInspectorOnly(): void {
    this.syncInspector();
  }

  private syncInspector(): void {
    const s = this.engine.state;
    // Only show inline right-panel inspector when a spirit is explicitly selected (hover uses Xuan-paper tooltip!)
    const inspectRef: SlotRef | null = s.selectedSlot;
    const spirit: SpiritInstance | null = inspectRef ? this.engine.getSlotContent(inspectRef) : null;

    if (s.mode !== 'play' || !inspectRef || !spirit) {
      this.elInspectorCard.classList.add('is-hidden');
      return;
    }

    const def = SPIRIT_MAP[spirit.defId];
    const schoolDef = SCHOOL_SET_DEFS[def.school];
    const roleDef = ROLE_SET_DEFS[def.role];
    const setWeight = getSpiritSetWeight(spirit.tier);
    const power = Math.round(def.basePower * getTierPowerScale(spirit.tier));
    const cd = spirit.maxCooldown.toFixed(2);
    const upgradeCost = this.engine.getDirectUpgradeCost(spirit);
    const sellRefund = this.engine.getSellRefund(spirit);

    this.elInspectorCard.classList.remove('is-hidden');
    this.elInspectorCard.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'inspector-head';

    const img = document.createElement('img');
    img.className = 'inspector-icon';
    img.src = getSpiritIconDataUrl(spirit.defId, spirit.tier);
    img.alt = def.name;

    const headText = document.createElement('div');
    headText.className = 'inspector-head-text';
    const nameEl = document.createElement('div');
    nameEl.className = 'inspector-name';
    nameEl.textContent = `${def.name} · ${TIER_NAMES[spirit.tier]}`;
    nameEl.style.color = def.visual.primary;

    const tagRow = document.createElement('div');
    tagRow.className = 'dual-trait-row';

    const schoolPill = document.createElement('span');
    schoolPill.className = 'mini-trait-pill';
    schoolPill.textContent = schoolDef.name;
    schoolPill.style.color = schoolDef.color;
    schoolPill.style.borderColor = `${schoolDef.color}66`;

    const rolePill = document.createElement('span');
    rolePill.className = 'mini-trait-pill';
    rolePill.textContent = roleDef.name;
    rolePill.style.color = roleDef.color;
    rolePill.style.borderColor = `${roleDef.color}66`;

    const weightPill = document.createElement('span');
    weightPill.className = 'mini-weight-pill';
    weightPill.textContent = `计 ${setWeight} 件`;
    weightPill.dataset.tip = '套装计件规则：Ⅰ/Ⅱ阶 计 1 件，Ⅲ阶仙器 计 2 件';

    tagRow.append(schoolPill, rolePill, weightPill);

    const subEl = document.createElement('div');
    subEl.className = 'inspector-sub';
    renderRichText(subEl, def.shortRole);

    headText.append(nameEl, tagRow, subEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'inspector-close-btn';
    closeBtn.textContent = '×';
    closeBtn.dataset.tip = '取消选中 (Esc)';
    closeBtn.addEventListener('click', () => {
      this.engine.state.selectedSlot = null;
      this.engine.state.uiVersion += 1;
      this.sync();
    });

    head.append(img, headText, closeBtn);

    const stats = document.createElement('div');
    stats.className = 'inspector-stats';
    stats.innerHTML = `
      <span>威力 <strong>${power}</strong></span>
      <span>间隔 <strong>${cd}s</strong></span>
      <span>输出 <strong id="inspector-dmg-val">${Math.round(spirit.totalDamage)}</strong></span>
    `;

    this.elInspectorCard.append(head, stats);

    // Clear next-tier upgrade delta preview + economy hint!
    if (spirit.tier < 3 && upgradeCost !== null) {
      const nextTier = (spirit.tier + 1) as 2 | 3;
      const nextPower = Math.round(def.basePower * getTierPowerScale(nextTier));
      const nextCd = (def.cooldown * getTierCooldownScale(nextTier)).toFixed(2);
      const preview = document.createElement('div');
      preview.className = 'inspector-upgrade-preview';

      const line1 = document.createElement('div');
      renderRichText(
        line1,
        `升至 [${nextTier === 2 ? '二阶' : '三阶仙器'}]：威力 {${power}} → {${nextPower}} · 间隔 {${cd}s} → {${nextCd}s}`
      );

      const line2 = document.createElement('div');
      line2.className = 'inspector-upgrade-note';
      renderRichText(line2, def.tierNote);

      const line3 = document.createElement('div');
      line3.className = 'inspector-econ-tip';
      renderRichText(
        line3,
        `提示：凑齐 {3} 个同名 [三合一] 免费升阶且返 {+1} 石，比直升更省 [灵石]`
      );

      preview.append(line1, line2, line3);
      this.elInspectorCard.appendChild(preview);
    } else {
      const maxBadge = document.createElement('div');
      maxBadge.className = 'inspector-note';
      renderRichText(maxBadge, `已臻 [三阶仙器] 圆满 · ${def.tierNote}`);
      this.elInspectorCard.appendChild(maxBadge);
    }

    const canUpgradeThis = this.engine.canUpgradeSlot(inspectRef);
    const canSellThis = this.engine.canSellSlot(inspectRef);
    const canManageThis =
      inspectRef.kind === 'ring'
        ? this.engine.canEditFormation()
        : this.engine.canUseShopAndBench();

    if (canManageThis) {
      const moveHint = document.createElement('div');
      moveHint.className = 'inspector-move-hint';
      moveHint.textContent =
        inspectRef.kind === 'ring'
          ? '点阵环空位免费移动 · 拖至商坊区松手即卖'
          : this.engine.canEditFormation()
            ? '点阵环空位直接落子 · 拖至商坊区松手即卖'
            : '演阵中可整理器灵囊、升阶或拖至商坊出售';
      this.elInspectorCard.appendChild(moveHint);

      const actions = document.createElement('div');
      actions.className = 'inspector-actions';

      if (upgradeCost !== null) {
        const canAfford = canUpgradeThis && s.essence >= upgradeCost;
        const diff = upgradeCost - s.essence;
        const upgBtn = document.createElement('button');
        upgBtn.type = 'button';
        upgBtn.id = 'btn-inspector-upgrade';
        upgBtn.className = `inspector-upg-btn${canAfford ? ' is-ready' : ''}`;
        upgBtn.disabled = !canAfford;
        upgBtn.textContent = canAfford
          ? `升至${spirit.tier === 1 ? '二阶' : '三阶'} (-${upgradeCost}灵石)`
          : `升阶需 ${upgradeCost} 灵石 (差${diff})`;
        upgBtn.dataset.tip = `直接花费 ${upgradeCost} 灵石将此器灵升至${spirit.tier === 1 ? '二阶' : '三阶仙器'}（也可凑齐 3 个同名免费合成）`;
        upgBtn.addEventListener('click', () => {
          this.engine.upgradeSpiritAt(inspectRef);
          this.sync();
        });
        actions.appendChild(upgBtn);
      }

      const sellBtn = document.createElement('button');
      sellBtn.type = 'button';
      sellBtn.className = 'mini-btn is-danger inspector-sell-btn';
      sellBtn.textContent = `出售 (+${sellRefund}石)`;
      sellBtn.disabled = !canSellThis;
      sellBtn.dataset.tip = `撤回并出售此器灵，返还 ${sellRefund} 灵石`;
      sellBtn.addEventListener('click', () => {
        if (this.engine.sellSpiritAt(inspectRef)) {
          this.showToast(`已分解出售 ${def.name} · 返还 +${sellRefund} 灵石`, 'sell');
        }
        this.sync();
      });
      actions.appendChild(sellBtn);
      this.elInspectorCard.appendChild(actions);
    } else if (s.phase === 'combat' && inspectRef.kind === 'ring') {
      const lockHint = document.createElement('div');
      lockHint.className = 'inspector-move-hint';
      lockHint.textContent = '演阵中阵上器灵已锁定 · 商店买满三合一可原地升阶';
      this.elInspectorCard.appendChild(lockHint);
    }
  }

  private syncBench(): void {
    const s = this.engine.state;
    this.elBenchSlots.innerHTML = '';

    const hasUnplacedInPrep =
      s.mode === 'play' && s.phase === 'prep' && s.bench.some((item) => item !== null);
    this.elDockBenchCard.classList.toggle('has-unplaced', hasUnplacedInPrep);
    this.elBenchTip.textContent =
      s.mode === 'play' && s.phase === 'combat'
        ? '演阵中可整理/三合一/拖至商坊出售'
        : '拖或点选布阵 · 拖至商坊即卖';

    const firstBenchIdx = s.bench.findIndex((item) => item !== null);

    s.bench.forEach((sp, index) => {
      const slotEl = document.createElement('div');
      slotEl.className = 'bench-slot';
      slotEl.dataset.benchIndex = String(index);

      const isSelected = s.selectedSlot?.kind === 'bench' && s.selectedSlot.index === index;
      if (sp) slotEl.classList.add('has-spirit');
      if (sp && hasUnplacedInPrep) slotEl.classList.add('is-ready-prep');
      if (isSelected) slotEl.classList.add('is-selected');
      if (s.mode === 'play' && s.phase === 'prep' && s.tutorialStep === 1 && index === firstBenchIdx && sp) {
        slotEl.classList.add('tutorial-spotlight');
      }

      if (sp) {
        const def = SPIRIT_MAP[sp.defId];
        const schoolDef = SCHOOL_SET_DEFS[def.school];
        const roleDef = ROLE_SET_DEFS[def.role];
        setStructuredTooltip(slotEl, {
          title: def.name,
          subtitle: TIER_NAMES[sp.tier],
          accentColor: def.visual.primary,
          badges: [
            { text: schoolDef.name, color: schoolDef.color },
            { text: roleDef.name, color: roleDef.color },
            { text: `计 ${getSpiritSetWeight(sp.tier)} 件`, tone: 'gold' },
          ],
          rows: [
            { badge: '机制', text: def.description, tone: 'accent' },
            { badge: '升阶', text: def.tierNote },
          ],
          footer: '拖至阵环落子 · 拖至商坊区松手即卖',
        });
        const img = document.createElement('img');
        img.src = getSpiritIconDataUrl(sp.defId, sp.tier);
        img.alt = def.name;
        img.draggable = false;

        const name = document.createElement('span');
        name.className = 'bench-slot-name';
        name.textContent = def.name;

        slotEl.append(img, name);

        if (sp.tier >= 2) {
          const pill = document.createElement('span');
          pill.className = 'tier-pill';
          pill.textContent = TIER_NUMERALS[sp.tier];
          slotEl.appendChild(pill);
        }
      }

      slotEl.addEventListener('pointerdown', (ev) => {
        this.callbacks.onBenchPointerDown(index, ev);
      });
      slotEl.addEventListener('click', () => {
        this.callbacks.onBenchClick(index);
      });
      slotEl.addEventListener('mouseenter', () => {
        this.callbacks.onBenchHover(index);
      });
      slotEl.addEventListener('mouseleave', () => {
        this.callbacks.onBenchHover(null);
      });

      this.elBenchSlots.appendChild(slotEl);
    });
  }

  private syncOverflowBench(): void {
    const s = this.engine.state;
    const list = s.overflowBench;
    const show = s.mode === 'play' && list.length > 0;
    this.elDockOverflowCard.classList.toggle('is-hidden', !show);
    if (!show) return;

    this.elOverflowCountPill.textContent = `${list.length} 枚暂存 · 可拖出/直卖`;
    this.elOverflowSlots.innerHTML = '';

    list.forEach((sp, index) => {
      const def = SPIRIT_MAP[sp.defId];
      const slotEl = document.createElement('div');
      slotEl.className = 'bench-slot overflow-slot has-spirit';
      slotEl.dataset.overflowIndex = String(index);

      const isSelected =
        s.selectedSlot?.kind === 'overflow' && s.selectedSlot.index === index;
      if (isSelected) slotEl.classList.add('is-selected');

      const schoolDef = SCHOOL_SET_DEFS[def.school];
      const roleDef = ROLE_SET_DEFS[def.role];
      setStructuredTooltip(slotEl, {
        title: def.name,
        subtitle: `暂存灵匣 · ${TIER_NAMES[sp.tier]}`,
        accentColor: def.visual.primary,
        badges: [
          { text: schoolDef.name, color: schoolDef.color },
          { text: roleDef.name, color: roleDef.color },
          { text: `计 ${getSpiritSetWeight(sp.tier)} 件`, tone: 'gold' },
        ],
        rows: [
          { badge: '机制', text: def.description, tone: 'accent' },
          { badge: '升阶', text: def.tierNote },
        ],
        footer: '可拖至阵环、器灵囊或商坊出售，且参与 [三合一]',
      });

      const img = document.createElement('img');
      img.src = getSpiritIconDataUrl(sp.defId, sp.tier);
      img.alt = def.name;
      img.draggable = false;

      const name = document.createElement('span');
      name.className = 'bench-slot-name';
      name.textContent = def.name;

      slotEl.append(img, name);

      if (sp.tier >= 2) {
        const pill = document.createElement('span');
        pill.className = 'tier-pill';
        pill.textContent = TIER_NUMERALS[sp.tier];
        slotEl.appendChild(pill);
      }

      slotEl.addEventListener('pointerdown', (ev) => {
        this.callbacks.onOverflowPointerDown(index, ev);
      });
      slotEl.addEventListener('click', () => {
        this.callbacks.onOverflowClick(index);
      });
      slotEl.addEventListener('mouseenter', () => {
        this.callbacks.onOverflowHover(index);
      });
      slotEl.addEventListener('mouseleave', () => {
        this.callbacks.onOverflowHover(null);
      });

      this.elOverflowSlots.appendChild(slotEl);
    });
  }

  private getShopOfferComboHint(defId: SpiritInstance['defId'], tier: 1 | 2 | 3): string | null {
    const s = this.engine.state;
    const syn = s.synergy;
    const def = SPIRIT_MAP[defId];
    const weight = getSpiritSetWeight(tier);

    // 1. Completing a 3-of-a-kind merge is always highest priority (across board + bench + overflow!)
    if (this.engine.canPurchaseTriggerMerge(defId, tier)) {
      return this.engine.findEmptyBenchIndex() === -1 ? '✦ 满囊直合' : '✦ 直合升阶';
    }

    // 2. Check if adding this spirit crosses a School set threshold (2 / 3 / 4 / 5)
    const schoolState = syn.schools[def.school];
    if (schoolState.nextThreshold && schoolState.count + weight >= schoolState.nextThreshold) {
      const sDef = SCHOOL_SET_DEFS[def.school];
      return schoolState.tier === 0
        ? `✦ 激活${sDef.name}${schoolState.nextThreshold}件`
        : `✦ 升${sDef.name}${schoolState.nextThreshold}件`;
    }

    // 3. Check if adding this spirit crosses a Role set threshold (2 / 3 / 4 / 5)
    const roleState = syn.roles[def.role];
    if (roleState.nextThreshold && roleState.count + weight >= roleState.nextThreshold) {
      const rDef = ROLE_SET_DEFS[def.role];
      return roleState.tier === 0
        ? `✦ 激活${rDef.name}${roleState.nextThreshold}件`
        : `✦ 升${rDef.name}${roleState.nextThreshold}件`;
    }

    return null;
  }

  private syncShopAndMerge(): void {
    const s = this.engine.state;
    const canShop = this.engine.canUseShopAndBench();
    const mergeCandidates = this.engine.findMergeCandidates();
    const rerollCost = this.engine.getRerollCost();

    this.elBtnMerge.textContent =
      mergeCandidates.length > 0 ? `三合一 (${mergeCandidates.length})` : '三合一';
    this.elBtnMerge.disabled = !canShop || mergeCandidates.length === 0;
    this.elBtnMerge.classList.toggle('is-hidden', mergeCandidates.length === 0);
    this.elBtnMerge.classList.toggle('is-ready', canShop && mergeCandidates.length > 0);

    this.elBtnAutoMerge.textContent = s.autoMerge ? '自动三合一：开' : '自动三合一：关';
    this.elBtnAutoMerge.classList.toggle('is-on', s.autoMerge);

    this.elBtnReroll.textContent = `换一批 (-${rerollCost})`;
    this.elBtnReroll.disabled = !canShop || s.essence < rerollCost;

    // Shop 3~6 dynamic capacity pill + adaptive 1-col (<=3) vs 2-col (4~6) layout
    const shopCap =
      typeof this.engine.getShopSlotCount === 'function'
        ? this.engine.getShopSlotCount()
        : Math.max(3, s.shop.length);
    if (!this.elShopCapPill) {
      const shopTitleEl = document.querySelector<HTMLElement>('.dock-shop .dock-title');
      if (shopTitleEl) {
        const pill = document.createElement('span');
        pill.className = 'shop-cap-pill';
        shopTitleEl.appendChild(pill);
        this.elShopCapPill = pill;
      }
    }
    if (this.elShopCapPill) {
      this.elShopCapPill.textContent = `${shopCap}/6格`;
      this.elShopCapPill.dataset.tip = `当前招募商坊共有 ${shopCap} 个摊位（布阵期与演阵中皆可随时招募、刷新与三合一）`;
    }

    const isExpandedShop = s.shop.length >= 4;
    this.elShopOffers.classList.toggle('is-expanded', isExpandedShop);

    this.elShopOffers.innerHTML = '';
    const wishlist = loadWishlist();
    const followedPresets = loadFollowedPresets();
    const wishSet = new Set(wishlist);
    const isBenchFull = this.engine.findEmptyBenchIndex() === -1;

    let highlightedShop = false;
    for (const offer of s.shop) {
      const def = SPIRIT_MAP[offer.defId];
      const isWished = !offer.purchased && wishSet.has(offer.defId);
      const buyState = this.engine.getShopOfferBuyState(offer);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-card${offer.tier >= 2 && !offer.purchased ? ' is-tier2' : ''}${isWished ? ' is-wishlisted' : ''}${buyState.directMerge && !offer.purchased ? ' is-direct-merge' : ''}${isExpandedShop ? ' is-compact' : ''}`;
      btn.disabled = !buyState.canBuy;
      if (buyState.canBuy && s.mode === 'play' && s.tutorialStep === 2 && !highlightedShop) {
        btn.classList.add('tutorial-spotlight');
        highlightedShop = true;
      }
      const schoolDef = SCHOOL_SET_DEFS[def.school];
      const roleDef = ROLE_SET_DEFS[def.role];
      const nextUpgCost = Math.ceil(def.cost * (offer.tier === 1 ? 3.0 : 6.5));
      const shopRows: TooltipRow[] = [];
      if (buyState.directMerge) {
        shopRows.push({
          badge: isBenchFull ? '满囊直合' : '直合升阶',
          text: isBenchFull
            ? '器灵囊已满仍可直接购入，立即触发 [三合一] 升阶返 {+1} 石！'
            : '已持有 {2} 枚同名同阶，购入立即触发 [三合一] 升阶返 {+1} 石！',
          active: true,
          tone: 'gold',
        });
      } else if (buyState.fullBlocked) {
        shopRows.push({
          badge: '囊满',
          text: '器灵囊已满：请先布阵或出售腾位，或购买可直合升阶的器灵。',
          tone: 'warn',
        });
      }
      shopRows.push(
        { badge: '机制', text: def.description, tone: 'accent' },
        { badge: '升阶', text: def.tierNote },
        {
          badge: '合成',
          text: `凑 {3} 同名免费 [三合一] 返 {+1} 石 · 或花 {${nextUpgCost}} [灵石] 直升`,
        }
      );
      setStructuredTooltip(btn, {
        title: `${isWished ? '★ ' : ''}${def.name}`,
        subtitle: offer.tier >= 2 ? '二阶器灵' : def.title,
        accentColor: def.visual.primary,
        badges: [
          { text: schoolDef.name, color: schoolDef.color },
          { text: roleDef.name, color: roleDef.color },
          { text: `◆${offer.cost} 灵石`, tone: 'gold' },
          { text: `计 ${getSpiritSetWeight(offer.tier)} 件`, tone: 'muted' },
        ],
        rows: shopRows,
      });

      const img = document.createElement('img');
      img.src = getSpiritIconDataUrl(offer.defId, offer.tier);
      img.alt = def.name;

      const info = document.createElement('div');
      info.className = 'shop-card-info';

      const topLine = document.createElement('div');
      topLine.className = 'shop-card-top';

      const name = document.createElement('span');
      name.className = 'shop-card-name';
      name.textContent = offer.purchased ? '已招募' : def.name;

      topLine.appendChild(name);
      if (!offer.purchased) {
        const schoolTag = document.createElement('span');
        schoolTag.className = 'mini-trait-pill';
        schoolTag.textContent = schoolDef.name;
        schoolTag.style.color = schoolDef.color;
        schoolTag.style.borderColor = `${schoolDef.color}66`;

        const roleTag = document.createElement('span');
        roleTag.className = 'mini-trait-pill';
        roleTag.textContent = roleDef.name;
        roleTag.style.color = roleDef.color;
        roleTag.style.borderColor = `${roleDef.color}66`;

        topLine.append(schoolTag, roleTag);
        if (offer.tier >= 2) {
          const t2Tag = document.createElement('span');
          t2Tag.className = 'shop-card-cat';
          t2Tag.textContent = '二阶';
          t2Tag.style.color = '#8c5a10';
          topLine.appendChild(t2Tag);
        }
      }

      const roleLine = document.createElement('div');
      roleLine.className = 'shop-card-role';
      const comboHint = !offer.purchased ? this.getShopOfferComboHint(offer.defId, offer.tier) : null;
      if (offer.purchased) {
        roleLine.textContent = '已收入阵囊';
      } else {
        if (buyState.directMerge) {
          const mergeBadge = document.createElement('em');
          mergeBadge.className = 'shop-direct-merge-badge';
          mergeBadge.textContent = '✦ 直合升阶';
          roleLine.appendChild(mergeBadge);
        }
        if (isWished) {
          const wishBadge = document.createElement('em');
          wishBadge.className = 'shop-wish-badge';
          wishBadge.textContent = isExpandedShop ? '★ 关注' : '★ 已关注';
          roleLine.appendChild(wishBadge);
        }
        if (!isExpandedShop || (!comboHint && !buyState.directMerge)) {
          const roleSpan = document.createElement('span');
          renderRichText(roleSpan, def.shortRole);
          roleLine.appendChild(roleSpan);
        }
        if (comboHint && !buyState.directMerge) {
          const comboEl = document.createElement('em');
          comboEl.className = 'shop-combo-tag';
          comboEl.textContent = comboHint;
          roleLine.appendChild(comboEl);
        }
      }

      info.append(topLine, roleLine);

      const priceCol = document.createElement('div');
      priceCol.className = `shop-price-col${buyState.shortage > 0 || buyState.fullBlocked ? ' is-short' : ''}${buyState.directMerge && buyState.canBuy ? ' is-merge-buy' : ''}`;
      if (offer.purchased) {
        priceCol.innerHTML = `<span class="shop-card-cost">—</span>`;
      } else if (buyState.shortage > 0) {
        priceCol.innerHTML = `<span class="shop-card-cost">◆${offer.cost}</span><span class="shop-short-tag">差${buyState.shortage}</span>`;
      } else if (buyState.fullBlocked) {
        priceCol.innerHTML = `<span class="shop-card-cost">◆${offer.cost}</span><span class="shop-short-tag">囊满</span>`;
      } else if (buyState.directMerge) {
        priceCol.innerHTML = `<span class="shop-card-cost">◆${offer.cost}</span><span class="shop-buy-label">直合</span>`;
      } else {
        priceCol.innerHTML = `<span class="shop-card-cost">◆${offer.cost}</span><span class="shop-buy-label">招募</span>`;
      }

      btn.append(img, info, priceCol);

      if (!offer.purchased) {
        btn.addEventListener('pointerenter', () => {
          this.hoveredShopDefId = offer.defId;
          this.updateCanvasPlacementGuide();
        });
        btn.addEventListener('pointerleave', () => {
          if (this.hoveredShopDefId === offer.defId) {
            this.hoveredShopDefId = null;
            this.updateCanvasPlacementGuide();
          }
        });
      }

      btn.addEventListener('click', () => {
        this.hoveredShopDefId = null;
        this.updateCanvasPlacementGuide();
        const wasFullMerge = buyState.directMerge && this.engine.findEmptyBenchIndex() === -1;
        if (this.engine.buyShopOffer(offer.id) && wasFullMerge) {
          this.showToast(`✦ 满囊直合 · ${def.name} 三合一升阶 (+1 灵石)`, 'gold');
        }
        this.sync();
      });
      this.elShopOffers.appendChild(btn);
    }

    // Bottom Follow Bar (#shop-wishlist-bar): Followed Graded Formations (with progress & polarity hint) + Spirits
    const hasAnyFollowed = followedPresets.length > 0 || wishlist.length > 0;
    this.elShopWishlistBar.classList.toggle('is-hidden', !hasAnyFollowed);
    this.elShopWishlistBar.innerHTML = '';
    if (hasAnyFollowed) {
      const activeImmortalSet = new Set((s.synergy.immortalFormations ?? []).map((x) => x.presetId));

      if (followedPresets.length > 0) {
        const presetsRow = document.createElement('div');
        presetsRow.className = 'wish-presets-row';

        for (const pid of followedPresets) {
          const preset = GALLERY_PRESETS.find((p) => p.id === pid);
          if (!preset) continue;
          const gKey = resolveGradeKey(
            preset as { grade?: FormationGradeKey; placements: readonly unknown[] }
          );
          const gMeta = GRADE_META[gKey];
          const total = preset.placements.length;
          let matched = 0;
          const missingDesc: string[] = [];
          for (const pl of preset.placements) {
            const cur = s.rings[pl.ring].slots[pl.slot];
            if (cur && cur.defId === pl.defId) {
              matched += 1;
            } else {
              missingDesc.push(`${RING_CONFIGS[pl.ring].name}${pl.slot + 1}位:${SPIRIT_MAP[pl.defId].name}`);
            }
          }

          const reqDirs = (preset as { requiredRingDirs?: Partial<Record<0 | 1 | 2, 1 | -1>> })
            .requiredRingDirs;
          const wrongDirs: string[] = [];
          if (reqDirs) {
            for (const rIdx of [0, 1, 2] as RingIndex[]) {
              const req = reqDirs[rIdx];
              if (req && s.rings[rIdx].dir !== req) {
                wrongDirs.push(`${RING_CONFIGS[rIdx].name}需${req === 1 ? '顺↻' : '逆↺'}`);
              }
            }
          }

          const isLit = activeImmortalSet.has(pid) || (matched === total && wrongDirs.length === 0);
          const needsDirOnly = !isLit && matched === total && wrongDirs.length > 0;

          const pillBtn = document.createElement('button');
          pillBtn.type = 'button';
          pillBtn.className = `wish-preset-pill is-grade-${gKey}${isLit ? ' is-complete' : needsDirOnly ? ' is-need-dir' : ''}`;
          pillBtn.dataset.followedPresetId = pid;
          const pillRows: TooltipRow[] = [];
          if (isLit) {
            pillRows.push({
              badge: '状态',
              text: `${preset.effectTitle} 已启阵生效！`,
              active: true,
              tone: 'gold',
            });
          } else {
            if (missingDesc.length > 0) {
              pillRows.push({
                badge: '仍缺',
                text: `${missingDesc.slice(0, 6).join(' · ')}${missingDesc.length > 6 ? ' …' : ''}`,
              });
            }
            if (wrongDirs.length > 0) {
              pillRows.push({
                badge: '转向',
                text: `左上角切换：${wrongDirs.join(' · ')}`,
                tone: 'warn',
              });
            }
          }
          setStructuredTooltip(pillBtn, {
            title: preset.name,
            subtitle: preset.effectTitle,
            accentColor: preset.accentColor,
            badges: [
              { text: gMeta.label, tone: isLit ? 'active' : 'gold' },
              { text: isLit ? '已启阵' : `进度 ${matched}/${total}`, tone: isLit ? 'active' : 'muted' },
            ],
            rows: pillRows,
            footer: '点击取消关注该阵法',
          });

          const seal = document.createElement('span');
          seal.className = `grade-seal grade-${gKey} is-xs`;
          seal.textContent = gMeta.char;

          const text = document.createElement('span');
          text.textContent = isLit
            ? `${preset.shortName} 已启`
            : needsDirOnly
              ? `${preset.shortName} 摆齐·切转向`
              : `${preset.shortName} ${matched}/${total}`;

          const closeX = document.createElement('span');
          closeX.className = 'wish-preset-x';
          closeX.textContent = '×';

          pillBtn.append(seal, text, closeX);
          pillBtn.addEventListener('click', () => {
            this.engine.audio.playClick();
            removeFollowedPreset(pid);
            this.updateCanvasPlacementGuide();
            this.syncRingDirControls();
            this.syncShopAndMerge();
          });
          presetsRow.appendChild(pillBtn);
        }
        this.elShopWishlistBar.appendChild(presetsRow);
      }

      const spiritsRow = document.createElement('div');
      spiritsRow.className = 'wish-spirits-row';

      const label = document.createElement('span');
      label.className = 'wish-bar-label';
      label.textContent = '★ 关注';
      label.dataset.tip = '已关注器灵：商坊刷出时会鎏金高亮，点击小图标可立刻取消关注';

      const iconsWrap = document.createElement('div');
      iconsWrap.className = 'wish-bar-icons';
      for (const spId of wishlist) {
        const spDef = SPIRIT_MAP[spId];
        const chipBtn = document.createElement('button');
        chipBtn.type = 'button';
        chipBtn.className = 'wish-mini-icon';
        chipBtn.dataset.wishSpiritId = spId;
        chipBtn.dataset.tip = `点击取消关注：${spDef.name}`;

        const img = document.createElement('img');
        img.src = getSpiritIconDataUrl(spId, 1);
        img.alt = spDef.name;

        const closeDot = document.createElement('span');
        closeDot.className = 'wish-mini-x';
        closeDot.textContent = '×';

        chipBtn.append(img, closeDot);
        chipBtn.addEventListener('click', () => {
          this.engine.audio.playClick();
          toggleWishlistSpirit(spId);
          this.updateCanvasPlacementGuide();
          this.syncShopAndMerge();
        });
        iconsWrap.appendChild(chipBtn);
      }

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.id = 'btn-wishlist-clear';
      clearBtn.className = 'wish-clear-btn';
      clearBtn.textContent = '清空';
      clearBtn.dataset.tip = '一键清空全部已关注的阵法与器灵';
      clearBtn.addEventListener('click', () => {
        this.engine.audio.playClick();
        clearWishlist();
        clearFollowedPresets();
        this.updateCanvasPlacementGuide();
        this.syncRingDirControls();
        this.syncShopAndMerge();
      });

      spiritsRow.append(label, iconsWrap, clearBtn);
      this.elShopWishlistBar.appendChild(spiritsRow);
    }
  }

  private syncModal(): void {
    const s = this.engine.state;
    if (!this.codexOpen) {
      this.codexModal.stopPreview();
    }
    if (!this.leaderboardOpen) {
      this.leaderboardModal.cleanup();
    }
    this.elModalContent.innerHTML = '';
    this.elModalContent.classList.remove(
      'modal-panel-wide',
      'modal-panel-compact',
      'modal-panel-codex',
      'modal-panel-leaderboard',
      'modal-panel-save'
    );

    if (this.codexOpen) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.codexModal.renderInto(this.elModalContent);
      return;
    }

    if (this.leaderboardOpen) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.leaderboardModal.renderInto(this.elModalContent);
      return;
    }

    if (this.saveOpen) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.saveModal.renderInto(this.elModalContent);
      return;
    }

    if (this.restartConfirmOpen) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.renderRestartConfirmModal();
      return;
    }

    if (this.metaOpen) {
      this.elModalContent.classList.add('modal-panel-wide');
      this.elModalBackdrop.classList.remove('is-hidden');
      this.renderMetaModal();
      return;
    }

    if (this.helpOpen) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.renderHelpModal();
      return;
    }

    if (s.mode === 'play' && s.phase === 'draft') {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.renderDraftModal();
      return;
    }

    if (s.mode === 'play' && (s.phase === 'victory' || s.phase === 'defeat')) {
      this.elModalBackdrop.classList.remove('is-hidden');
      this.renderEndModal(s.phase === 'victory');
      return;
    }

    this.elModalBackdrop.classList.add('is-hidden');
  }

  private renderMetaModal(): void {
    const meta = this.engine.meta;
    const lvInfo = countTotalUpgradeLevels(meta);

    const header = document.createElement('div');
    header.className = 'meta-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'modal-title meta-modal-title';
    title.textContent = '道韵修行';

    const sub = document.createElement('p');
    sub.className = 'modal-sub meta-modal-sub';
    sub.textContent = '以历练所得道韵温养灵脉、淬炼器灵，永久生效。';
    titleWrap.append(title, sub);

    const headerRight = document.createElement('div');
    headerRight.className = 'meta-header-right';

    const wallet = document.createElement('div');
    wallet.className = 'meta-wallet';
    wallet.innerHTML = `
      <span class="meta-wallet-label">道韵余额</span>
      <strong id="meta-dao-balance">${meta.daoEssence}</strong>
      <span class="meta-wallet-sub">已修 ${lvInfo.current} / ${lvInfo.max} 重</span>
    `;

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.className = 'meta-close-x';
    closeX.id = 'btn-meta-close-x';
    closeX.textContent = '×';
    closeX.dataset.tip = '关闭道韵修行并返回';
    closeX.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.sync(true);
    });

    headerRight.append(wallet, closeX);
    header.append(titleWrap, headerRight);

    const grid = document.createElement('div');
    grid.className = 'meta-grid';

    for (const def of META_UPGRADES) {
      const lv = meta.upgrades[def.id] ?? 0;
      const cost = getMetaUpgradeCost(def, lv);
      const isMax = cost === null;
      const canBuy = !isMax && meta.daoEssence >= cost;

      const node = document.createElement('div');
      node.className = `meta-node${isMax ? ' is-max' : canBuy ? ' is-affordable' : ''}`;
      node.style.setProperty('--node-accent', def.accent);
      node.dataset.upgradeId = def.id;

      const nodeTop = document.createElement('div');
      nodeTop.className = 'meta-node-top';

      const seal = document.createElement('span');
      seal.className = 'meta-node-seal';
      seal.textContent = def.seal;

      const headInfo = document.createElement('div');
      headInfo.className = 'meta-node-head';

      const nameRow = document.createElement('div');
      nameRow.className = 'meta-node-name-row';
      nameRow.innerHTML = `
        <strong>${def.name}</strong>
        <span class="meta-node-cat">${def.category}</span>
        <span class="meta-node-lv">Lv ${lv}/${def.maxLevel}</span>
      `;

      const pips = document.createElement('div');
      pips.className = 'meta-pips';
      for (let i = 0; i < def.maxLevel; i++) {
        const pip = document.createElement('i');
        pip.className = `meta-pip${i < lv ? ' is-filled' : ''}`;
        pips.appendChild(pip);
      }

      headInfo.append(nameRow, pips);
      nodeTop.append(seal, headInfo);

      const desc = document.createElement('p');
      desc.className = 'meta-node-desc';
      renderRichText(desc, def.summary);

      const foot = document.createElement('div');
      foot.className = 'meta-node-foot';

      const curText = document.createElement('span');
      curText.className = 'meta-node-cur';
      renderRichText(curText, def.effectText(lv));

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = `meta-buy-btn${canBuy ? ' is-ready' : ''}`;
      buyBtn.disabled = !canBuy;
      buyBtn.textContent = isMax ? '已臻圆满' : `突破 · ${cost} 道韵`;
      buyBtn.addEventListener('click', () => {
        if (this.engine.buyMetaUpgrade(def.id)) {
          this.sync(true);
        }
      });

      foot.append(curText, buyBtn);
      node.append(nodeTop, desc, foot);
      grid.appendChild(node);
    }

    const row = document.createElement('div');
    row.className = 'modal-btn-row meta-footer-row';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-meta-back';
    closeBtn.className = 'meta-back-btn';
    closeBtn.textContent = this.engine.state.mode === 'title' ? '← 返回首页大厅' : '← 返回上一页';
    closeBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.sync(true);
    });
    row.appendChild(closeBtn);

    if (this.engine.state.mode === 'title') {
      const hasActive = this.engine.hasActiveRun();
      const activeWave = this.engine.getActiveRunWave();
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'primary-cta cta-compact';
      startBtn.textContent = hasActive
        ? `带着新修为 · 继续第 ${activeWave} 波`
        : '带着新修为 · 开始演阵';
      startBtn.addEventListener('click', () => {
        this.metaOpen = false;
        this.engine.audio.playClick();
        if (hasActive) {
          this.engine.resumeActiveRun();
        } else {
          this.engine.setupNewRun();
        }
        this.sync();
      });
      row.appendChild(startBtn);
    } else if (this.engine.state.phase === 'victory' || this.engine.state.phase === 'defeat') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'primary-cta cta-compact';
      retryBtn.textContent = '带着新修为 · 再开一局';
      retryBtn.addEventListener('click', () => {
        this.metaOpen = false;
        this.engine.audio.playClick();
        this.engine.setupNewRun();
        this.sync();
      });
      row.appendChild(retryBtn);
    }

    this.elModalContent.append(header, grid, row);
  }

  private renderDraftModal(): void {
    const s = this.engine.state;
    const waveDef = getWaveDef(s.wave);

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = `第 ${s.wave} 波告捷 · 择一赏赐`;

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `已破「${waveDef.title}」并结算灵石，从下方三张签文中择一纳入大阵。`;

    // Wave Honor Highlights strip (maxStreak / shieldsBroken / bombersDetonated / treasuresSlain / bossesSlain)
    const hl = s.waveHighlights;
    const honorBadges: Array<{ label: string; cls: string }> = [];
    if (hl.bossesSlain > 0) {
      honorBadges.push({ label: `✦ 斩首墨印首领 ×${hl.bossesSlain}`, cls: 'is-boss' });
    }
    if (hl.maxStreak >= 5) {
      honorBadges.push({ label: `最高 ${hl.maxStreak} 连斩`, cls: 'is-streak' });
    }
    if (hl.treasuresSlain > 0) {
      honorBadges.push({ label: `擒获藏宝匣 ×${hl.treasuresSlain}`, cls: 'is-gold' });
    }
    if (hl.shieldsBroken > 0) {
      honorBadges.push({ label: `击破金钟 ×${hl.shieldsBroken}`, cls: 'is-gold' });
    }
    if (hl.bombersDetonated > 0) {
      honorBadges.push({ label: `引爆赤煞 ×${hl.bombersDetonated}`, cls: 'is-fire' });
    }

    let honorsRow: HTMLElement | null = null;
    if (honorBadges.length > 0) {
      honorsRow = document.createElement('div');
      honorsRow.className = 'draft-honors-row';
      for (const b of honorBadges) {
        const pill = document.createElement('span');
        pill.className = `draft-honor-pill ${b.cls}`;
        pill.textContent = b.label;
        honorsRow.appendChild(pill);
      }
    }

    const grid = document.createElement('div');
    grid.className = 'draft-grid';

    for (const opt of s.draftOptions) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'draft-card';
      card.style.setProperty('--card-accent', opt.accent);

      if (opt.kind === 'spirit') {
        const img = document.createElement('img');
        img.src = getSpiritIconDataUrl(opt.spiritId, opt.tier);
        img.alt = opt.title;
        card.appendChild(img);
      } else {
        const badge = document.createElement('div');
        badge.className = 'draft-badge';
        badge.textContent = opt.kind === 'essence' ? '石' : '诀';
        card.appendChild(badge);
      }

      const cTitle = document.createElement('div');
      cTitle.className = 'draft-card-title';
      cTitle.textContent = opt.title;

      const cSub = document.createElement('div');
      cSub.className = 'draft-card-sub';
      cSub.textContent = opt.subtitle;

      const cDesc = document.createElement('div');
      cDesc.className = 'draft-card-desc';
      renderRichText(cDesc, opt.description);

      card.append(cTitle, cSub, cDesc);

      if (opt.kind === 'spirit') {
        const benchFull = this.engine.findEmptyBenchIndex() === -1;
        const outcome = this.engine.getDraftSpiritPlacementOutcome(opt.spiritId, opt.tier);
        if (outcome === 'merge') {
          const tag = document.createElement('div');
          tag.className = 'draft-storage-tag is-merge';
          tag.textContent = benchFull ? '✦ 满囊直合' : '✦ 凑三合一升阶';
          card.appendChild(tag);
        } else if (outcome === 'overflow') {
          const tag = document.createElement('div');
          tag.className = 'draft-storage-tag is-overflow';
          tag.textContent = '📦 存入暂存灵匣';
          card.appendChild(tag);
        }
      }

      card.addEventListener('click', () => {
        const spiritOutcome =
          opt.kind === 'spirit'
            ? this.engine.getDraftSpiritPlacementOutcome(opt.spiritId, opt.tier)
            : null;
        const spiritName = opt.kind === 'spirit' ? SPIRIT_MAP[opt.spiritId].name : '';
        this.engine.pickDraftOption(opt.id);
        if (spiritOutcome === 'overflow') {
          this.showToast(`📦 器灵囊已满，${spiritName} 已安全存入「暂存灵匣」`, 'gold');
        } else if (spiritOutcome === 'merge') {
          this.showToast(`✦ 满囊直合 · ${spiritName} 立即三合一升阶 (+1 灵石)`, 'gold');
        }
        this.sync();
      });
      grid.appendChild(card);
    }

    if (honorsRow) {
      this.elModalContent.append(title, sub, honorsRow, grid);
    } else {
      this.elModalContent.append(title, sub, grid);
    }
  }

  private renderEndModal(victory: boolean): void {
    const s = this.engine.state;
    const summary = s.lastRunSummary;
    const meta = this.engine.meta;
    const canUpgrade = canAffordAnyMetaUpgrade(meta);

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = victory ? '破阵功成 · 阵道大成' : '历练结算 · 阵道精进';

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = `本局无尽推进至第 ${summary?.waveReached ?? s.wave} 波，已将历练化作永久「道韵」，前往道韵修行突破境界后再冲更高波次！`;

    const daoBanner = document.createElement('div');
    daoBanner.className = 'settlement-dao-banner';
    daoBanner.innerHTML = `
      <div class="settlement-dao-left">
        <span class="settlement-dao-seal">道</span>
        <div>
          <div class="settlement-dao-label">本局收获永久道韵${summary?.isNewRecord ? ' · 新波次纪录！' : ''}</div>
          <div class="settlement-dao-sub">当前总余额：${meta.daoEssence} 道韵（已自动存档）</div>
        </div>
      </div>
      <strong class="settlement-dao-amount">+${summary?.daoEarned ?? 14}</strong>
    `;

    const stats = document.createElement('div');
    stats.className = 'summary-stats';
    stats.innerHTML = `
      <div class="summary-box"><span>抵达波次</span><strong>第 ${summary?.waveReached ?? s.wave} 波</strong></div>
      <div class="summary-box"><span>伏妖总数</span><strong>${summary?.totalKills ?? s.totalKills}</strong></div>
      <div class="summary-box"><span>巅峰共鸣</span><strong>${summary?.peakSynergies ?? s.peakSynergies} / 10</strong></div>
    `;

    const row = document.createElement('div');
    row.className = 'modal-btn-row';

    const metaBtn = document.createElement('button');
    metaBtn.type = 'button';
    metaBtn.id = 'btn-settlement-meta';
    metaBtn.className = canUpgrade ? 'primary-cta cta-compact is-meta-highlight' : 'icon-btn btn-accent-gold';
    metaBtn.textContent = canUpgrade ? '前往道韵修行（可突破！）' : '前往道韵修行';
    metaBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = true;
      this.syncModal();
    });
    row.appendChild(metaBtn);

    if (victory) {
      const endlessBtn = document.createElement('button');
      endlessBtn.type = 'button';
      endlessBtn.className = 'icon-btn btn-accent-gold';
      endlessBtn.textContent = '继续无尽演阵';
      endlessBtn.addEventListener('click', () => {
        this.engine.continueEndless();
        this.sync();
      });
      row.appendChild(endlessBtn);
    }

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = canUpgrade ? 'icon-btn' : 'primary-cta cta-compact';
    retryBtn.textContent = '再开一局';
    retryBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.engine.setupNewRun();
      this.sync();
    });
    row.appendChild(retryBtn);

    const lbBtn = document.createElement('button');
    lbBtn.type = 'button';
    lbBtn.id = 'btn-settlement-leaderboard';
    lbBtn.className = 'icon-btn btn-accent-gold';
    lbBtn.textContent = '查看仙阵榜';
    lbBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.openLeaderboard(s.lastLeaderboardEntry?.id ?? null);
    });
    row.appendChild(lbBtn);

    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'icon-btn';
    homeBtn.textContent = '返回首页';
    homeBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.engine.enterTitleHub(false);
      this.sync();
    });
    row.appendChild(homeBtn);

    this.elModalContent.append(title, sub, daoBanner, stats, row);
  }

  private renderRestartConfirmModal(): void {
    const s = this.engine.state;
    this.elModalContent.classList.add('modal-panel-compact');

    const seal = document.createElement('div');
    seal.className = 'confirm-seal';
    seal.textContent = '重';

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = '确认重新开始一局？';

    const sub = document.createElement('p');
    sub.className = 'modal-sub confirm-sub';
    renderRichText(
      sub,
      `当前第 {${s.wave}} 波进度与场上布阵将会清空。若想带走本局 [道韵]，可先在「要诀」中提前结算。`
    );

    const row = document.createElement('div');
    row.className = 'modal-btn-row';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.id = 'btn-restart-cancel';
    cancelBtn.className = 'icon-btn btn-confirm-safe';
    cancelBtn.textContent = '继续本局';
    cancelBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.restartConfirmOpen = false;
      this.syncModal();
    });

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.id = 'btn-restart-confirm';
    confirmBtn.className = 'primary-cta cta-compact';
    confirmBtn.textContent = '确认重开';
    confirmBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.restartConfirmOpen = false;
      this.engine.setupNewRun();
      this.sync();
    });

    row.append(cancelBtn, confirmBtn);
    this.elModalContent.append(seal, title, sub, row);
  }

  private renderHelpModal(): void {
    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = '器灵布阵 · 阵法要诀';

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    renderRichText(sub, '三环运转驱使器灵，激活十重 [共鸣] 并唤 [阵眼天雷] 破万墨妖潮。');

    const grid = document.createElement('div');
    grid.className = 'help-grid';

    const makeHelpBox = (heading: string, bullets: string[]): HTMLElement => {
      const box = document.createElement('div');
      box.className = 'help-box';
      const h4 = document.createElement('h4');
      h4.textContent = heading;
      box.appendChild(h4);

      const list = document.createElement('ul');
      list.className = 'help-list';
      for (const b of bullets) {
        const li = document.createElement('li');
        renderRichText(li, b);
        list.appendChild(li);
      }
      box.appendChild(list);
      return box;
    };

    const leftBox = makeHelpBox('布阵、升阶与天雷', [
      '点选或拖拽器灵免费移位/互换，悬停空位即预览可激活的 [共鸣]。',
      '凑齐 {3} 个同名同阶自动免费 [三合一]（省 [灵石] 且返 {+1} 石），也可选中直接花灵石 [升阶]。',
      '战斗中充能就绪，点击阵面或按 {Space} 释放 [阵眼天雷]，重创敌群并给附近器灵 [提速]。',
      '每局结算自动发放永久 [道韵]，在 [道韵] 修行中永久强化全阵。',
      '快捷键：{Space} 开波/天雷 · {P} 暂停 · {1}/{2} 倍速 · {M} 静音 · {Esc} 取消。',
    ]);

    const rightBox = makeHelpBox('十重几何与元素共鸣', [
      '[对角连携]（同环 {180°}）：双灵拉出 [激光] 切割一切穿行墨妖。',
      '[三才三角]（中环隔位 {3} 枚）：等边阵域持续群伤并赐 [阵眼护盾]。',
      '[四象方阵]（内环 {4/4} 或外环 {90°} 四位）：周期爆发 [四方震波]。',
      '[六合星芒]（中环 {6/6}）· [八卦周天]（外环 {8/8}）：齐射 [星芒飞剑] / 全阵 [提速] {+30%}。',
      '[三环交汇] [阴阳合璧] [万剑归宗] [冰雷交织] [流火护天]：多元流派自由叠加！',
    ]);

    grid.append(leftBox, rightBox);

    const row = document.createElement('div');
    row.className = 'modal-btn-row';
    if (this.engine.state.mode === 'play') {
      const replayBtn = document.createElement('button');
      replayBtn.type = 'button';
      replayBtn.className = 'icon-btn btn-accent-gold';
      replayBtn.textContent = '重播新手引导';
      replayBtn.addEventListener('click', () => {
        this.helpOpen = false;
        this.engine.restartTutorial();
        this.sync();
      });
      row.appendChild(replayBtn);

      if (this.engine.state.phase !== 'victory' && this.engine.state.phase !== 'defeat') {
        const settleBtn = document.createElement('button');
        settleBtn.type = 'button';
        settleBtn.id = 'btn-abandon-settle';
        settleBtn.className = 'icon-btn';
        settleBtn.textContent = '提前结算本局（领道韵）';
        settleBtn.addEventListener('click', () => {
          this.helpOpen = false;
          this.engine.abandonAndSettleRun();
          this.sync();
        });
        row.appendChild(settleBtn);
      }
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'primary-cta cta-compact';
    closeBtn.textContent = '明了，归阵';
    closeBtn.addEventListener('click', () => {
      this.helpOpen = false;
      this.syncModal();
    });
    row.appendChild(closeBtn);

    this.elModalContent.append(title, sub, grid, row);
  }
}
