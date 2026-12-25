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
import { SPIRIT_MAP, getTierPowerScale } from '../data/spirits.ts';
import { SYNERGY_DEFS, SYNERGY_ORDER } from '../data/synergies.ts';
import { PASSIVE_DEFS, getWaveDef } from '../data/waves.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import { canAffordAnyMetaUpgrade, countTotalUpgradeLevels } from '../storage/meta.ts';
import type { PassiveId, RingIndex, SlotRef, SpiritInstance } from '../types/game.ts';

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
  private readonly elBtnModePlay = document.getElementById('btn-mode-play') as HTMLButtonElement;
  private readonly elBtnModeGallery = document.getElementById('btn-mode-gallery') as HTMLButtonElement;

  private readonly elTopStatusBar = document.getElementById('top-status-bar')!;
  private readonly elTopGalleryBanner = document.getElementById('top-gallery-banner')!;
  private readonly elWaveText = document.getElementById('hud-wave-text')!;
  private readonly elWaveTitle = document.getElementById('hud-wave-title')!;
  private readonly elHpText = document.getElementById('hud-hp-text')!;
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

  private readonly elModalBackdrop = document.getElementById('modal-backdrop')!;
  private readonly elModalContent = document.getElementById('modal-content')!;

  constructor(engine: AuraArrayEngine, callbacks: HudCallbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.elVersionBadge.textContent = `v${APP_VERSION}`;
    this.bindStaticEvents();
    this.buildGalleryCards();
    this.sync(true);
  }

  private bindStaticEvents(): void {
    this.elBtnHome.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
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
    this.elBtnTutorial.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.engine.restartTutorial();
      this.sync();
    });
    this.elBtnHelp.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.helpOpen = !this.helpOpen;
      this.syncModal();
    });
    this.elBtnRestart.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
      this.metaOpen = false;
      this.engine.setupNewRun();
      this.sync();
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
      if (ev.target === this.elModalBackdrop && (this.helpOpen || this.metaOpen)) {
        this.helpOpen = false;
        this.metaOpen = false;
        this.syncModal();
      }
    });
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
          ? `${Math.ceil(s.coreHp)} / ${s.coreMaxHp} (+${Math.ceil(s.coreShield)}盾)`
          : `${Math.ceil(s.coreHp)} / ${s.coreMaxHp}`;
      if (hpStr !== this.lastHpText) {
        this.lastHpText = hpStr;
        this.elHpText.textContent = hpStr;
      }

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
      this.elWaveTitle.textContent = isBossWave ? '首领降临！' : `距首领还剩 ${rem} 波`;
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
    this.elBtnMute.textContent = muted ? '静音' : '清音';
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
    const midCount = s.rings[1].slots.filter((x) => x !== null).length;
    const outerCount = s.rings[2].slots.filter((x) => x !== null).length;

    const entries = SYNERGY_ORDER.map((kind, orderIdx) => {
      const def = SYNERGY_DEFS[kind];
      let active = false;
      let status = def.shortRule;

      switch (kind) {
        case 'opposition':
          active = syn.oppositions.length > 0;
          status = active ? `已激活 ×${syn.oppositions.length}` : '180° 对角';
          break;
        case 'triad':
          active = syn.triads.length > 0;
          status = active ? `已激活 ×${syn.triads.length}` : '中环 120°';
          break;
        case 'quadrant':
          active = syn.quadrants.length > 0;
          status = active ? `已激活 ×${syn.quadrants.length}` : '内4 / 外4';
          break;
        case 'hexagram':
          active = syn.hexagramActive;
          status = active ? '六芒齐射' : `中环 ${midCount}/6`;
          break;
        case 'bagua':
          active = syn.baguaActive;
          status = active ? '全阵增幅' : `外环 ${outerCount}/8`;
          break;
        case 'alignment':
          active = syn.alignmentCount > 0;
          status = active ? `可交汇 ${syn.alignmentCount} 重` : '三环对齐';
          break;
        case 'taiji':
          active = syn.taijiActive;
          status = active ? (syn.taijiPhase === 'yin' ? '太阴流转' : '太阳震荡') : '阴 + 阳';
          break;
        case 'sword_array':
          active = syn.swordArrayActive;
          status = active ? `${syn.swordArrayCount} 剑齐发` : '3攻 / 2剑';
          break;
        case 'frost_thunder':
          active = syn.frostThunderActive;
          status = active ? '碎霜链雷' : '玄冰 + 紫霄';
          break;
        case 'flame_guard':
          active = syn.flameGuardActive;
          status = active ? '烈焰回灵' : '火系 + 护体';
          break;
      }

      return { kind, def, active, status, orderIdx };
    });

    // Sort active synergies glowing to the top while preserving logical order within each group
    entries.sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.orderIdx - b.orderIdx;
    });

    const activeCount = entries.filter((e) => e.active).length;
    this.elSynergyAmpHint.textContent =
      ampPct > 100 ? `激活 ${activeCount}/10 · 增幅 ${ampPct}%` : `已激活 ${activeCount} / 10`;

    this.elSynergyBadges.innerHTML = '';
    for (const item of entries) {
      const row = document.createElement('div');
      row.className = `synergy-item${item.active ? ' is-active' : ''}`;
      row.style.setProperty('--syn-color', item.def.color);
      row.dataset.tip = `${item.def.name}（${item.def.shortRule}）：${item.def.description}`;

      const name = document.createElement('span');
      name.className = 'synergy-name';
      name.textContent = item.def.name;

      const meta = document.createElement('span');
      meta.className = 'synergy-meta';
      meta.dataset.synergyMeta = item.kind;
      meta.textContent = item.status;

      row.append(name, meta);
      this.elSynergyBadges.appendChild(row);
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
    const nameEl = document.createElement('div');
    nameEl.className = 'inspector-name';
    nameEl.textContent = def.name;
    nameEl.style.color = def.visual.primary;

    const subEl = document.createElement('div');
    subEl.className = 'inspector-sub';
    subEl.textContent = `${cat.name} · ${TIER_NAMES[spirit.tier]}`;

    headText.append(nameEl, subEl);
    head.append(img, headText);

    const desc = document.createElement('p');
    desc.className = 'inspector-desc';
    desc.textContent = def.description;

    const stats = document.createElement('div');
    stats.className = 'inspector-stats';
    stats.innerHTML = `
      <span>基础威力：<strong>${power}</strong></span>
      <span>施法间隔：<strong>${cd}s</strong></span>
      <span>类别：<strong>${cat.name}</strong></span>
      <span>累计输出：<strong id="inspector-dmg-val">${Math.round(spirit.totalDamage)}</strong></span>
    `;

    const note = document.createElement('div');
    note.className = 'inspector-note';
    note.textContent = def.tierNote;

    this.elInspectorCard.append(head, desc, stats, note);

    if (this.engine.canEditFormation()) {
      const actions = document.createElement('div');
      actions.className = 'inspector-actions';

      const sellBtn = document.createElement('button');
      sellBtn.type = 'button';
      sellBtn.className = 'mini-btn is-danger';
      sellBtn.textContent = `化灵回收 (+${sellRefund}灵石)`;
      sellBtn.disabled = this.engine.countAllSpirits() <= 1;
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

    this.elBtnAutoMerge.textContent = s.autoMerge ? '自动升阶：开' : '自动升阶：关';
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
      btn.disabled = !affordable;
      if (affordable && s.mode === 'play' && s.tutorialStep === 2 && !highlightedShop) {
        btn.classList.add('tutorial-spotlight');
        highlightedShop = true;
      }
      btn.dataset.tip = `${def.name}${offer.tier >= 2 ? '（二阶）' : ''}（${CATEGORY_LABELS[def.category].name}）：${def.description}`;

      const img = document.createElement('img');
      img.src = getSpiritIconDataUrl(offer.defId, offer.tier);
      img.alt = def.name;

      const info = document.createElement('div');
      info.className = 'shop-card-info';

      const name = document.createElement('span');
      name.className = 'shop-card-name';
      name.textContent = offer.purchased ? '已招募' : def.name;

      const cat = CATEGORY_LABELS[def.category];
      const metaRow = document.createElement('div');
      metaRow.className = 'shop-card-meta';

      const cost = document.createElement('span');
      cost.className = 'shop-card-cost';
      cost.textContent = offer.purchased ? '—' : `${offer.cost} 灵石`;

      metaRow.appendChild(cost);
      if (!offer.purchased) {
        const tag = document.createElement('span');
        tag.className = 'shop-card-cat';
        tag.textContent = offer.tier >= 2 ? '二阶' : cat.name === '护体增幅' ? '护体' : cat.name;
        tag.style.color = offer.tier >= 2 ? '#8c5a10' : cat.color;
        metaRow.appendChild(tag);
      }

      info.append(name, metaRow);
      btn.append(img, info);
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
    this.elModalContent.classList.remove('modal-panel-wide');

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

    const wallet = document.createElement('div');
    wallet.className = 'meta-wallet';
    wallet.innerHTML = `
      <span class="meta-wallet-label">道韵余额</span>
      <strong id="meta-dao-balance">${meta.daoEssence}</strong>
      <span class="meta-wallet-sub">已修 ${lvInfo.current} / ${lvInfo.max} 重</span>
    `;

    header.append(titleWrap, wallet);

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
      desc.textContent = def.summary;

      const foot = document.createElement('div');
      foot.className = 'meta-node-foot';

      const curText = document.createElement('span');
      curText.className = 'meta-node-cur';
      curText.textContent = def.effectText(lv);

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

    if (this.engine.state.mode === 'title') {
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'primary-cta cta-compact';
      startBtn.textContent = '带着新修为 · 开始演阵';
      startBtn.addEventListener('click', () => {
        this.metaOpen = false;
        this.engine.audio.playClick();
        this.engine.setupNewRun();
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

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.textContent = '返回';
    closeBtn.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.metaOpen = false;
      this.sync(true);
    });
    row.appendChild(closeBtn);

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
      cDesc.textContent = opt.description;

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

  private renderHelpModal(): void {
    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = '器灵布阵 · 阵法要诀';

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = '以三环几何运转驱使器灵，共鸣借势，主动落雷，御水墨妖潮于宣纸之上。';

    const grid = document.createElement('div');
    grid.className = 'help-grid';
    grid.innerHTML = `
      <div class="help-box">
        <h4>布阵、天雷与局外修行</h4>
        • <strong>布阵落子</strong>：布阵期拖拽或点选落子，空槽亮起金色共鸣提示；凑齐 3 枚同名同阶可<strong>三合一升阶</strong>。<br/>
        • <strong>主动技「阵眼天雷」</strong>：演阵战斗中充能满后，<strong>点击画布任意位置</strong>或按 <code>Space</code> 召唤天雷重创墨妖并加速附近器灵！<br/>
        • <strong>道韵修行</strong>：每局无论胜败皆可结算永久<strong>道韵</strong>，在首页或结算界面永久强化 8 大仙道节点。<br/>
        • 快捷键：<code>Space</code> 开波/放天雷，<code>P</code> 暂停，<code>1</code>/<code>2</code> 倍速，<code>M</code> 静音，<code>Esc</code> 取消选中。
      </div>
      <div class="help-box">
        <h4>十重几何与元素共鸣</h4>
        • <strong>对角连携</strong>（180°相对）：织出流光丝线切割穿行墨妖。<br/>
        • <strong>三才三角</strong>（中环隔位3位）：等边阵域持续群伤+阵眼护盾。<br/>
        • <strong>四象方阵</strong>（内环4/4或外环90°4位）：四方震波清场。<br/>
        • <strong>六合星芒</strong>（中环6/6）· <strong>八卦周天</strong>（外环8/8）：星芒剑雨 / 全阵提速增伤。<br/>
        • <strong>三环交汇</strong> · <strong>阴阳合璧</strong> · <strong>万剑归宗</strong> · <strong>冰雷交织</strong> · <strong>流火护天</strong>：多重几何与元素联动！
      </div>
    `;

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
