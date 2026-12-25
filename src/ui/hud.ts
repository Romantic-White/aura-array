import { GALLERY_PRESETS } from '../data/gallery.ts';
import { META_UPGRADES, getMetaUpgradeCost } from '../data/metaUpgrades.ts';
import {
  APP_VERSION,
  BOSS_WAVE_INTERVAL,
  CATEGORY_LABELS,
  RING_CONFIGS,
  TIER_NAMES,
  TIER_NUMERALS,
} from '../data/palette.ts';
import { SPIRIT_MAP, getTierCooldownScale, getTierPowerScale } from '../data/spirits.ts';
import { SYNERGY_DEFS, SYNERGY_ORDER } from '../data/synergies.ts';
import { PASSIVE_DEFS, getWaveDef } from '../data/waves.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import { canAffordAnyMetaUpgrade, countTotalUpgradeLevels } from '../storage/meta.ts';
import type { PassiveId, RingIndex, SlotRef, SpiritInstance } from '../types/game.ts';
import { renderRichText } from './richText.ts';

export interface HudCallbacks {
  onBenchPointerDown: (benchIndex: number, ev: PointerEvent) => void;
  onBenchClick: (benchIndex: number) => void;
  onBenchHover: (benchIndex: number | null) => void;
}

export class HudController {
  private readonly engine: AuraArrayEngine;
  private readonly callbacks: HudCallbacks;

  private lastUiVersion = -1;
  private lastLiveTickMs = 0;
  private helpOpen = false;
  private metaOpen = false;
  private restartConfirmOpen = false;
  private lastHpText = '';
  private lastCtaText = '';
  private lastCtaSubText = '';

  // Static DOM references
  private readonly elTopBar = document.getElementById('top-bar')!;
  private readonly elSideLeft = document.getElementById('side-left')!;
  private readonly elSideRight = document.getElementById('side-right')!;
  private readonly elTitleHub = document.getElementById('title-hub')!;
  private readonly elBossHpBar = document.getElementById('boss-hp-bar')!;
  private readonly elBossHpName = document.getElementById('boss-hp-name')!;
  private readonly elBossHpVal = document.getElementById('boss-hp-val')!;
  private readonly elBossHpFill = document.getElementById('boss-hp-fill')!;

  private readonly elBtnHome = document.getElementById('btn-home') as HTMLButtonElement;
  private readonly elVersionBadge = document.getElementById('app-version-badge')!;
  private readonly elTopModeSwitch = document.getElementById('top-mode-switch')!;
  private readonly elTopRightControls = document.getElementById('top-right-controls')!;
  private readonly elBtnModePlay = document.getElementById('btn-mode-play') as HTMLButtonElement;
  private readonly elBtnModeGallery = document.getElementById('btn-mode-gallery') as HTMLButtonElement;

  private readonly elTopStatusBar = document.getElementById('top-status-bar')!;
  private readonly elTopGalleryBanner = document.getElementById('top-gallery-banner')!;
  private readonly elWaveText = document.getElementById('hud-wave-text')!;
  private readonly elWaveTitle = document.getElementById('hud-wave-title')!;
  private readonly elHpPill = document.getElementById('stat-hp-pill')!;
  private readonly elHpText = document.getElementById('hud-hp-text')!;
  private readonly elHpFill = document.getElementById('hud-hp-fill')!;
  private readonly elEssenceText = document.getElementById('hud-essence-text')!;
  private readonly elGalleryName = document.getElementById('hud-gallery-name')!;
  private readonly elGallerySub = document.getElementById('hud-gallery-sub')!;

  private readonly elBtnSpeed = document.getElementById('btn-speed') as HTMLButtonElement;
  private readonly elBtnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  private readonly elBtnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private readonly elBtnExport = document.getElementById('btn-export') as HTMLButtonElement;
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
  private readonly elGalleryDock = document.getElementById('gallery-dock')!;
  private readonly elDockBenchCard = document.getElementById('dock-bench-card')!;
  private readonly elBenchRuleHint = document.getElementById('bench-rule-hint')!;
  private readonly elBenchSlots = document.getElementById('bench-slots')!;
  private readonly elShopOffers = document.getElementById('shop-offers')!;
  private readonly elBtnMerge = document.getElementById('btn-merge') as HTMLButtonElement;
  private readonly elBtnAutoMerge = document.getElementById('btn-automerge') as HTMLButtonElement;
  private readonly elBtnReroll = document.getElementById('btn-reroll') as HTMLButtonElement;
  private readonly elBtnStartWave = document.getElementById('btn-start-wave') as HTMLButtonElement;
  private readonly elCtaSub = document.getElementById('cta-sub-text')!;

  private readonly elGalleryPresets = document.getElementById('gallery-presets')!;
  private readonly elBtnGalleryTargets = document.getElementById('btn-gallery-targets') as HTMLButtonElement;
  private readonly elBtnGalleryExport = document.getElementById('btn-gallery-export') as HTMLButtonElement;
  private readonly elBtnGalleryHome = document.getElementById('btn-gallery-home') as HTMLButtonElement;

  private readonly elModalBackdrop = document.getElementById('modal-backdrop')!;
  private readonly elModalContent = document.getElementById('modal-content')!;

  constructor(engine: AuraArrayEngine, callbacks: HudCallbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.elVersionBadge.textContent = `v${APP_VERSION}`;
    renderRichText(
      this.elBenchRuleHint,
      '凑 {3} 个同名免费 [三合一]（省灵石且返 {+1} 石）· 或选中花 [灵石] 直升'
    );
    this.bindStaticEvents();
    this.buildGalleryCards();
    this.sync(true);
  }

  private bindStaticEvents(): void {
    this.elBtnHome.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.engine.enterTitleHub(true);
      this.sync();
    });

    this.elBtnModePlay.addEventListener('click', () => {
      this.engine.setMode('play');
      this.sync();
    });
    this.elBtnModeGallery.addEventListener('click', () => {
      this.engine.setMode('gallery');
      this.sync();
    });

    this.elBtnSpeed.addEventListener('click', () => {
      this.engine.toggleSpeed();
      this.sync();
    });
    this.elBtnPause.addEventListener('click', () => {
      this.engine.togglePause();
      this.sync();
    });
    this.elBtnMute.addEventListener('click', () => {
      this.engine.audio.toggleMute();
      this.syncTopControls();
    });
    this.elBtnExport.addEventListener('click', () => {
      this.engine.audio.playClick();
      exportFormationPoster(this.engine.state);
    });
    this.elBtnGalleryExport.addEventListener('click', () => {
      this.engine.audio.playClick();
      exportFormationPoster(this.engine.state);
    });
    this.elBtnGalleryHome.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.engine.enterTitleHub(true);
      this.sync();
    });
    this.elBtnTutorial.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.engine.restartTutorial();
      this.sync();
    });
    this.elBtnHelp.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.restartConfirmOpen = false;
      this.helpOpen = !this.helpOpen;
      this.syncModal();
    });
    this.elBtnRestart.addEventListener('click', () => {
      this.engine.audio.playClick();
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
    this.elBtnGalleryTargets.addEventListener('click', () => {
      this.engine.toggleGalleryTargets();
      this.sync();
    });

    this.elModalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.elModalBackdrop && (this.helpOpen || this.metaOpen || this.restartConfirmOpen)) {
        this.helpOpen = false;
        this.metaOpen = false;
        this.restartConfirmOpen = false;
        this.syncModal();
      }
    });
  }

  handleEscape(): boolean {
    if (this.restartConfirmOpen || this.helpOpen || this.metaOpen) {
      this.restartConfirmOpen = false;
      this.helpOpen = false;
      this.metaOpen = false;
      this.syncModal();
      return true;
    }
    return false;
  }

  private buildGalleryCards(): void {
    this.elGalleryPresets.innerHTML = '';
    for (const preset of GALLERY_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-card';
      btn.dataset.presetId = preset.id;
      btn.dataset.tip = `${preset.name}：${preset.description}`;

      const name = document.createElement('div');
      name.className = 'gallery-card-name';
      name.textContent = preset.name;

      const sub = document.createElement('div');
      sub.className = 'gallery-card-sub';
      sub.textContent = preset.subtitle;

      btn.append(name, sub);
      btn.addEventListener('click', () => {
        this.engine.audio.playClick();
        this.engine.loadGalleryPreset(preset.id);
        this.sync();
      });
      this.elGalleryPresets.appendChild(btn);
    }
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
      this.syncRingDirControls();
      this.syncSynergyBadges();
      this.syncPassives();
      this.syncTutorial();
      this.syncInspector();
      this.syncBench();
      this.syncShopAndMerge();
      this.syncGallerySelection();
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

  private syncTitleHub(): void {
    const s = this.engine.state;
    const isTitle = s.mode === 'title';

    this.elTitleHub.classList.toggle('is-hidden', !isTitle);
    this.elTopBar.classList.toggle('is-hidden', isTitle);
    this.elSideLeft.classList.toggle('is-hidden', isTitle);
    this.elSideRight.classList.toggle('is-hidden', isTitle);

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
      <span class="hub-btn-sub">赏玩六套高阶仙阵</span>
    `;
    galleryBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.engine.setMode('gallery');
      this.sync();
    });

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.id = 'btn-title-help';
    helpBtn.className = 'title-hub-btn';
    helpBtn.innerHTML = `
      <span class="hub-btn-title">玩法要诀</span>
      <span class="hub-btn-sub">共鸣与天雷说明</span>
    `;
    helpBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.helpOpen = true;
      this.syncModal();
    });

    secondaryRow.append(metaBtn, galleryBtn, helpBtn);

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

    card.append(hero, statsStrip, primaryRow, secondaryRow, loopStrip);
    this.elTitleHub.appendChild(card);
  }

  private syncLiveReadouts(): void {
    const s = this.engine.state;
    if (s.mode === 'play') {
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
          ctaSub = `演阵中 ${s.waveDefeatedEnemies}/${s.waveTotalEnemies} · 随时调三环转向`;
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
    const isGallery = s.mode === 'gallery';
    const showGallerySwitch = isPlay || (isGallery && this.engine.getGalleryOrigin() === 'play');

    this.elBtnHome.classList.toggle('is-hidden', isGallery);
    this.elTopModeSwitch.classList.toggle('is-hidden', !showGallerySwitch);
    this.elTopRightControls.classList.toggle('is-hidden', !isPlay);

    this.elBtnModePlay.classList.toggle('is-active', isPlay);
    this.elBtnModeGallery.classList.toggle('is-active', isGallery);

    this.elTopStatusBar.classList.toggle('is-hidden', !isPlay);
    this.elTopGalleryBanner.classList.toggle('is-hidden', !isGallery);
    this.elPlayDock.classList.toggle('is-hidden', !isPlay);
    this.elGalleryDock.classList.toggle('is-hidden', !isGallery);

    if (isTitle) return;

    if (isPlay) {
      const rem = BOSS_WAVE_INTERVAL - (s.wave % BOSS_WAVE_INTERVAL);
      const isBossWave = s.wave % BOSS_WAVE_INTERVAL === 0;
      this.elWaveText.textContent = `第 ${s.wave} 波`;
      this.elWaveTitle.textContent = isBossWave ? '首领降临！' : `距首领 ${rem} 波`;
      this.elWaveTitle.classList.toggle('is-boss-alert', isBossWave);
      this.elEssenceText.textContent = `${s.essence}`;
    } else {
      const preset = GALLERY_PRESETS.find((p) => p.id === s.activeGalleryId) ?? GALLERY_PRESETS[0];
      this.elGalleryName.textContent = preset.name;
      this.elGallerySub.textContent = preset.subtitle;
      this.elBtnGalleryTargets.textContent = s.galleryTargets ? '演武靶标：开' : '纯净观阵：开';
    }

    this.elBtnSpeed.textContent = `${s.speedMultiplier}×`;
    this.elBtnSpeed.classList.toggle('is-on', s.speedMultiplier === 2);

    this.elBtnPause.textContent = s.paused ? '继续' : '暂停';
    this.elBtnPause.classList.toggle('is-on', s.paused);

    const muted = this.engine.audio.isMuted();
    this.elBtnMute.textContent = muted ? '🔇 静音' : '🔊 音效';
    this.elBtnMute.classList.toggle('is-on', !muted);
  }

  private syncRingDirControls(): void {
    const s = this.engine.state;
    this.elRingDirControls.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const rIdx = i as RingIndex;
      const cfg = RING_CONFIGS[rIdx];
      const ring = s.rings[rIdx];
      const count = ring.slots.filter((x) => x !== null).length;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ring-dir-btn';
      if (s.mode === 'play' && s.tutorialStep === 3 && rIdx === 0) {
        btn.classList.add('tutorial-spotlight');
      }
      btn.dataset.tip = `点击切换${cfg.name}旋转方向`;

      const left = document.createElement('span');
      left.textContent = `${cfg.name} (${count}/${cfg.slotCount})`;

      const right = document.createElement('span');
      right.className = `ring-dir-badge ${ring.dir === 1 ? 'cw' : 'ccw'}`;
      right.textContent = ring.dir === 1 ? '顺时针 ↻' : '逆时针 ↺';

      btn.append(left, right);
      btn.addEventListener('click', () => {
        this.engine.toggleRingDirection(rIdx);
        this.sync();
      });
      this.elRingDirControls.appendChild(btn);
    }
  }

  private syncSynergyBadges(): void {
    const s = this.engine.state;
    const syn = s.synergy;
    const ampPct = Math.round(syn.triAmpMultiplier * 100);
    const innerCount = s.rings[0].slots.filter((x) => x !== null).length;
    const midCount = s.rings[1].slots.filter((x) => x !== null).length;
    const outerCount = s.rings[2].slots.filter((x) => x !== null).length;

    const midEven = [0, 2, 4].filter((i) => s.rings[1].slots[i] !== null).length;
    const midOdd = [1, 3, 5].filter((i) => s.rings[1].slots[i] !== null).length;
    const outerEven = [0, 2, 4, 6].filter((i) => s.rings[2].slots[i] !== null).length;
    const outerOdd = [1, 3, 5, 7].filter((i) => s.rings[2].slots[i] !== null).length;
    const occupiedRingKinds = (innerCount > 0 ? 1 : 0) + (midCount > 0 ? 1 : 0) + (outerCount > 0 ? 1 : 0);

    interface SynergyEntry {
      kind: (typeof SYNERGY_ORDER)[number];
      def: (typeof SYNERGY_DEFS)[(typeof SYNERGY_ORDER)[number]];
      active: boolean;
      oneAway: boolean;
      status: string;
      needHint: string;
      benefit: string;
      orderIdx: number;
    }

    const entries: SynergyEntry[] = SYNERGY_ORDER.map((kind, orderIdx) => {
      const def = SYNERGY_DEFS[kind];
      let active = false;
      let oneAway = false;
      let status = def.shortRule;
      let needHint = def.shortRule;
      let benefit = '';

      switch (kind) {
        case 'opposition':
          active = syn.oppositions.length > 0;
          oneAway = !active && (innerCount > 0 || midCount > 0 || outerCount > 0);
          status = active ? `×${syn.oppositions.length} 道激光` : '180° 对角';
          needHint = '同环对面再放 {1} 枚';
          benefit = '双灵拉出 [激光] 切割妖潮';
          break;
        case 'triad':
          active = syn.triads.length > 0;
          oneAway = !active && (midEven === 2 || midOdd === 2);
          status = active ? `×${syn.triads.length} 阵域` : '中环隔位3枚';
          needHint = '中环隔位再放 {1} 枚';
          benefit = '持续群伤并赐 [阵眼护盾]';
          break;
        case 'quadrant':
          active = syn.quadrants.length > 0;
          oneAway = !active && (innerCount === 3 || outerEven === 3 || outerOdd === 3);
          status = active ? `×${syn.quadrants.length} 圣方` : '内环4/外环4';
          needHint = innerCount === 3 ? '内环放满最后 {1} 枚' : '外环 {90°} 再放 {1} 枚';
          benefit = '周期爆发 [四方震波] 清场';
          break;
        case 'hexagram':
          active = syn.hexagramActive;
          oneAway = !active && midCount === 5;
          status = active ? '星芒齐射' : `中环 ${midCount}/6`;
          needHint = '中环再放满 {1} 枚';
          benefit = '六芒星阵 [齐射] [星芒飞剑]';
          break;
        case 'bagua':
          active = syn.baguaActive;
          oneAway = !active && outerCount === 7;
          status = active ? '全阵增幅' : `外环 ${outerCount}/8`;
          needHint = '外环再放满 {1} 枚';
          benefit = '全阵 [提速] {+30%} · 伤害 {+28%}';
          break;
        case 'alignment':
          active = syn.alignmentCount > 0;
          oneAway = !active && occupiedRingKinds === 2;
          status = active ? `${syn.alignmentCount} 重交汇` : '三环各有器灵';
          needHint =
            innerCount === 0
              ? '内环再放 {1} 枚'
              : midCount === 0
                ? '中环再放 {1} 枚'
                : '外环再放 {1} 枚';
          benefit = '三环对齐 [齐射] 鎏金 [流星]';
          break;
        case 'taiji':
          active = syn.taijiActive;
          oneAway = !active && (syn.hasYin || syn.hasYang);
          status = active ? (syn.taijiPhase === 'yin' ? '太阴流转' : '太阳震荡') : '阴核 + 阳核';
          needHint = syn.hasYin ? '再上 [太极阳核]' : '再上 [太极阴核]';
          benefit = '[阵眼] 太极交替 [牵引] 与 [震荡]';
          break;
        case 'sword_array':
          active = syn.swordArrayActive;
          oneAway = !active && (syn.swordCount === 1 || syn.attackCount === 2);
          status = active ? `${syn.swordArrayCount} 剑齐发` : '3攻伐 / 2飞剑';
          needHint = syn.swordCount === 1 ? '再上 {1} 枚 [青瓷飞剑]' : '再上 {1} 枚 [攻伐] 器灵';
          benefit = '[阵眼] 定期齐发 [追踪] [飞剑]';
          break;
        case 'frost_thunder':
          active = syn.frostThunderActive;
          oneAway = !active && (syn.hasFrost || syn.hasThunder);
          status = active ? '碎霜链雷' : '玄冰 + 紫霄';
          needHint = syn.hasFrost ? '再上 [紫霄雷印]' : '再上 [玄冰光环]';
          benefit = '[紫霄雷] 命中 [减速] 怪 [引爆] [链雷]';
          break;
        case 'flame_guard':
          active = syn.flameGuardActive;
          oneAway = !active && (syn.hasFire || syn.hasGuard);
          status = active ? '烈焰回灵' : '火系 + 护体';
          needHint = syn.hasFire ? '再上 [玄盾法印] 或 [青莲阵盘]' : '再上 [朱砂涌泉] 或 [炽焰星轮]';
          benefit = '[护盾] 附 [流火] 且周期 [回血]';
          break;
      }

      return { kind, def, active, oneAway, status, needHint, benefit, orderIdx };
    });

    const activeItems = entries.filter((e) => e.active);
    const oneAwayItems = entries.filter((e) => !e.active && e.oneAway);
    const restItems = entries.filter((e) => !e.active && !e.oneAway);

    this.elSynergyAmpHint.textContent =
      ampPct > 100
        ? `已激活 ${activeItems.length}/10 · 增幅 ${ampPct}%`
        : `已激活 ${activeItems.length} / 10`;

    this.elSynergyBadges.innerHTML = '';

    // 1. Active synergies (prominent glowing cards at top!)
    if (activeItems.length > 0) {
      for (const item of activeItems) {
        const card = document.createElement('div');
        card.className = 'synergy-item is-active';
        card.style.setProperty('--syn-color', item.def.color);
        card.dataset.tip = `${item.def.name}（${item.def.shortRule}）：${item.def.description}`;

        const top = document.createElement('div');
        top.className = 'synergy-row-top';

        const name = document.createElement('span');
        name.className = 'synergy-name';
        name.textContent = item.def.name;

        const meta = document.createElement('span');
        meta.className = 'synergy-meta';
        meta.dataset.synergyMeta = item.kind;
        meta.textContent = item.status;

        top.append(name, meta);

        const sub = document.createElement('div');
        sub.className = 'synergy-sub';
        renderRichText(sub, item.benefit);

        card.append(top, sub);
        this.elSynergyBadges.appendChild(card);
      }
    }

    // 2. One-step-away combos (highlighted with 「差1个」 + exact missing piece!)
    if (oneAwayItems.length > 0) {
      const grpLabel = document.createElement('div');
      grpLabel.className = 'synergy-group-label';
      grpLabel.textContent = '差 1 步即可激活';
      this.elSynergyBadges.appendChild(grpLabel);

      for (const item of oneAwayItems.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'synergy-item is-one-away';
        row.style.setProperty('--syn-color', item.def.color);
        row.dataset.tip = `${item.def.name}（${item.def.shortRule}）：${item.def.description}`;

        const top = document.createElement('div');
        top.className = 'synergy-row-top';

        const name = document.createElement('span');
        name.className = 'synergy-name';
        name.textContent = item.def.name;

        const badge = document.createElement('span');
        badge.className = 'synergy-need-pill';
        badge.textContent = '差1个';

        top.append(name, badge);

        const need = document.createElement('div');
        need.className = 'synergy-sub';
        renderRichText(need, item.needHint);

        row.append(top, need);
        this.elSynergyBadges.appendChild(row);
      }
    }

    // 3. Remaining inactive combos: ultra-compact 2-column chip shelf (hover for full Xuan-paper tooltip!)
    const compactRest = [...oneAwayItems.slice(4), ...restItems];
    if (compactRest.length > 0) {
      const grpLabel = document.createElement('div');
      grpLabel.className = 'synergy-group-label';
      grpLabel.textContent = '其他组合（悬停看条件）';
      this.elSynergyBadges.appendChild(grpLabel);

      const grid = document.createElement('div');
      grid.className = 'synergy-mini-grid';
      for (const item of compactRest) {
        const chip = document.createElement('span');
        chip.className = 'synergy-mini-chip';
        chip.textContent = item.def.name;
        chip.dataset.tip = `${item.def.name}（${item.def.shortRule}）：${item.def.description}`;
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
      chip.dataset.tip = `${def.name}：${def.description}`;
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
    const cat = CATEGORY_LABELS[def.category];
    const power = Math.round(def.basePower * getTierPowerScale(spirit.tier));
    const cd = spirit.maxCooldown.toFixed(2);
    const upgradeCost = this.engine.getDirectUpgradeCost(spirit);
    const sellRefund = Math.max(
      2,
      Math.round(def.cost * (spirit.tier === 1 ? 0.6 : spirit.tier === 2 ? 1.5 : 3.2))
    );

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

    const subEl = document.createElement('div');
    subEl.className = 'inspector-sub';
    renderRichText(subEl, `${cat.name} · ${def.shortRole}`);

    headText.append(nameEl, subEl);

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

    if (this.engine.canEditFormation()) {
      const moveHint = document.createElement('div');
      moveHint.className = 'inspector-move-hint';
      moveHint.textContent =
        inspectRef.kind === 'ring'
          ? '点阵环空位免费移动 · 点其他器灵互换位置'
          : '点阵环空位直接落子 · 也可直接拖入阵环';
      this.elInspectorCard.appendChild(moveHint);

      const actions = document.createElement('div');
      actions.className = 'inspector-actions';

      if (upgradeCost !== null) {
        const canAfford = s.essence >= upgradeCost;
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
      sellBtn.disabled = this.engine.countAllSpirits() <= 1;
      sellBtn.dataset.tip = `撤回并出售此器灵，返还 ${sellRefund} 灵石`;
      sellBtn.addEventListener('click', () => {
        this.engine.sellSpiritAt(inspectRef);
        this.sync();
      });
      actions.appendChild(sellBtn);
      this.elInspectorCard.appendChild(actions);
    }
  }

  private syncBench(): void {
    const s = this.engine.state;
    this.elBenchSlots.innerHTML = '';

    const hasUnplacedInPrep =
      s.mode === 'play' && s.phase === 'prep' && s.bench.some((item) => item !== null);
    this.elDockBenchCard.classList.toggle('has-unplaced', hasUnplacedInPrep);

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
        slotEl.dataset.tip = `${def.name}${sp.tier >= 2 ? `（${TIER_NAMES[sp.tier]}）` : ''}：${def.description}`;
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

  private getShopOfferComboHint(defId: SpiritInstance['defId'], tier: 1 | 2 | 3): string | null {
    const s = this.engine.state;
    const syn = s.synergy;
    const def = SPIRIT_MAP[defId];

    // Check if buying immediately completes a 3-of-a-kind merge!
    let sameCount = 0;
    for (const r of s.rings) {
      for (const sp of r.slots) if (sp && sp.defId === defId && sp.tier === tier) sameCount += 1;
    }
    for (const sp of s.bench) {
      if (sp && sp.defId === defId && sp.tier === tier) sameCount += 1;
    }
    if (sameCount >= 2 && tier < 3) return '✦ 凑三合一升阶';

    if ((defId === 'frost_halo' && syn.hasThunder && !syn.frostThunderActive) ||
        (defId === 'violet_thunder' && syn.hasFrost && !syn.frostThunderActive)) {
      return '✦ 激活冰雷交织';
    }
    if ((defId === 'taiji_yin' && syn.hasYang && !syn.taijiActive) ||
        (defId === 'taiji_yang' && syn.hasYin && !syn.taijiActive)) {
      return '✦ 激活阴阳合璧';
    }
    if (((defId === 'flame_wheel' || defId === 'cinnabar_spring') && syn.hasGuard && !syn.flameGuardActive) ||
        ((defId === 'aegis_seal' || defId === 'lotus_plate') && syn.hasFire && !syn.flameGuardActive)) {
      return '✦ 激活流火护天';
    }
    if (!syn.swordArrayActive &&
        ((defId === 'celadon_sword' && syn.swordCount === 1) ||
         (def.category === 'attack' && syn.attackCount === 2))) {
      return '✦ 激活万剑归宗';
    }
    return null;
  }

  private syncShopAndMerge(): void {
    const s = this.engine.state;
    const canEdit = this.engine.canEditFormation();
    const mergeCandidates = this.engine.findMergeCandidates();
    const rerollCost = this.engine.getRerollCost();

    this.elBtnMerge.textContent =
      mergeCandidates.length > 0 ? `三合一 (${mergeCandidates.length})` : '三合一';
    this.elBtnMerge.disabled = !canEdit || mergeCandidates.length === 0;
    this.elBtnMerge.classList.toggle('is-hidden', mergeCandidates.length === 0);
    this.elBtnMerge.classList.toggle('is-ready', canEdit && mergeCandidates.length > 0);

    this.elBtnAutoMerge.textContent = s.autoMerge ? '自动三合一：开' : '自动三合一：关';
    this.elBtnAutoMerge.classList.toggle('is-on', s.autoMerge);

    this.elBtnReroll.textContent = `换一批 (-${rerollCost})`;
    this.elBtnReroll.disabled = !canEdit || s.essence < rerollCost;

    this.elShopOffers.innerHTML = '';
    let highlightedShop = false;
    for (const offer of s.shop) {
      const def = SPIRIT_MAP[offer.defId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-card${offer.tier >= 2 && !offer.purchased ? ' is-tier2' : ''}`;
      const affordable = canEdit && !offer.purchased && s.essence >= offer.cost;
      const shortage = !offer.purchased && s.essence < offer.cost ? offer.cost - s.essence : 0;
      btn.disabled = !affordable;
      if (affordable && s.mode === 'play' && s.tutorialStep === 2 && !highlightedShop) {
        btn.classList.add('tutorial-spotlight');
        highlightedShop = true;
      }
      const nextUpgCost = Math.ceil(def.cost * (offer.tier === 1 ? 3.0 : 6.5));
      btn.dataset.tip = `${def.name}${offer.tier >= 2 ? '（二阶）' : ''}（${CATEGORY_LABELS[def.category].name}）：${def.description} 招募花费 {${offer.cost}} [灵石]；凑 {3} 同名免费 [三合一] 更省钱（还返 {+1} 石），或花费 {${nextUpgCost}} [灵石] 直接升阶。`;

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

      const cat = CATEGORY_LABELS[def.category];
      topLine.appendChild(name);
      if (!offer.purchased) {
        const tag = document.createElement('span');
        tag.className = 'shop-card-cat';
        tag.textContent = offer.tier >= 2 ? '二阶' : cat.name === '护体增幅' ? '护体' : cat.name;
        tag.style.color = offer.tier >= 2 ? '#8c5a10' : cat.color;
        topLine.appendChild(tag);
      }

      const roleLine = document.createElement('div');
      roleLine.className = 'shop-card-role';
      const comboHint = !offer.purchased ? this.getShopOfferComboHint(offer.defId, offer.tier) : null;
      if (offer.purchased) {
        roleLine.textContent = '已收入器灵囊';
      } else {
        const roleSpan = document.createElement('span');
        renderRichText(roleSpan, def.shortRole);
        roleLine.appendChild(roleSpan);
        if (comboHint) {
          const comboEl = document.createElement('em');
          comboEl.className = 'shop-combo-tag';
          comboEl.textContent = comboHint;
          roleLine.appendChild(comboEl);
        }
      }

      info.append(topLine, roleLine);

      const priceCol = document.createElement('div');
      priceCol.className = `shop-price-col${shortage > 0 ? ' is-short' : ''}`;
      if (offer.purchased) {
        priceCol.innerHTML = `<span class="shop-card-cost">—</span>`;
      } else if (shortage > 0) {
        priceCol.innerHTML = `<span class="shop-card-cost">◆ ${offer.cost}</span><span class="shop-short-tag">差${shortage}石</span>`;
      } else {
        priceCol.innerHTML = `<span class="shop-card-cost">◆ ${offer.cost}</span><span class="shop-buy-label">招募</span>`;
      }

      btn.append(img, info, priceCol);
      btn.addEventListener('click', () => {
        this.engine.buyShopOffer(offer.id);
        this.sync();
      });
      this.elShopOffers.appendChild(btn);
    }
  }

  private syncGallerySelection(): void {
    const activeId = this.engine.state.activeGalleryId;
    const cards = this.elGalleryPresets.querySelectorAll<HTMLButtonElement>('.gallery-card');
    cards.forEach((card) => {
      card.classList.toggle('is-active', card.dataset.presetId === activeId);
    });
  }

  private syncModal(): void {
    const s = this.engine.state;
    this.elModalContent.innerHTML = '';
    this.elModalContent.classList.remove('modal-panel-wide', 'modal-panel-compact');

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
      card.addEventListener('click', () => {
        this.engine.pickDraftOption(opt.id);
        this.sync();
      });
      grid.appendChild(card);
    }

    this.elModalContent.append(title, sub, grid);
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

    if (victory) {
      const posterBtn = document.createElement('button');
      posterBtn.type = 'button';
      posterBtn.className = 'icon-btn';
      posterBtn.textContent = '导出阵图海报 PNG';
      posterBtn.addEventListener('click', () => exportFormationPoster(this.engine.state));
      row.appendChild(posterBtn);
    }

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
