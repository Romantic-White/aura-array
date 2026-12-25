import { GALLERY_PRESETS } from '../data/gallery.ts';
import {
  APP_VERSION,
  CATEGORY_LABELS,
  MAX_STANDARD_WAVE,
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
  private lastHpText = '';
  private lastCtaText = '';

  // Static DOM references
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
  private readonly elTutorialCard = document.getElementById('tutorial-card')!;
  private readonly elInspectorCard = document.getElementById('inspector-card')!;

  private readonly elPlayDock = document.getElementById('play-dock')!;
  private readonly elGalleryDock = document.getElementById('gallery-dock')!;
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
      this.engine.restartTutorial();
      this.sync();
    });
    this.elBtnHelp.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = !this.helpOpen;
      this.syncModal();
    });
    this.elBtnRestart.addEventListener('click', () => {
      this.engine.audio.playClick();
      this.helpOpen = false;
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
      this.engine.startWave();
      this.sync();
    });
    this.elBtnGalleryTargets.addEventListener('click', () => {
      this.engine.toggleGalleryTargets();
      this.sync();
    });

    this.elModalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.elModalBackdrop && this.helpOpen) {
        this.helpOpen = false;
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
      btn.title = preset.description;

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

    if (now - this.lastLiveTickMs > 160) {
      this.lastLiveTickMs = now;
      this.syncLiveReadouts();
    }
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

      const ctaText =
        s.phase === 'prep'
          ? '开启演阵'
          : s.phase === 'combat'
            ? `演阵中 ${s.waveDefeatedEnemies}/${s.waveTotalEnemies}`
            : s.phase === 'draft'
              ? '选取波次赏赐'
              : s.phase === 'victory'
                ? '破阵功成'
                : '阵眼崩解';

      if (ctaText !== this.lastCtaText) {
        this.lastCtaText = ctaText;
        this.elBtnStartWave.textContent = ctaText;
      }
      this.elBtnStartWave.disabled = s.phase !== 'prep' || this.engine.countBoardSpirits() === 0;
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
    const isPlay = s.mode === 'play';

    this.elBtnModePlay.classList.toggle('is-active', isPlay);
    this.elBtnModeGallery.classList.toggle('is-active', !isPlay);

    this.elTopStatusBar.classList.toggle('is-hidden', !isPlay);
    this.elTopGalleryBanner.classList.toggle('is-hidden', isPlay);
    this.elPlayDock.classList.toggle('is-hidden', !isPlay);
    this.elGalleryDock.classList.toggle('is-hidden', isPlay);

    if (isPlay) {
      const waveDef = getWaveDef(s.wave);
      this.elWaveText.textContent = s.endless ? `无尽 ${s.wave}` : `${s.wave} / ${MAX_STANDARD_WAVE}`;
      this.elWaveTitle.textContent = waveDef.title;
      this.elEssenceText.textContent = `${s.essence}`;
      this.elCtaSub.textContent =
        s.phase === 'prep'
          ? this.engine.countBoardSpirits() === 0
            ? '请先从器灵囊放置器灵入阵'
            : '布阵期 · 调位、升阶或切换环向'
          : '演阵进行中 · 仍可实时切换三环转向';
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
      btn.title = `点击切换${cfg.name}旋转方向`;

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

    const entries = SYNERGY_ORDER.map((kind, orderIdx) => {
      const def = SYNERGY_DEFS[kind];
      let active = false;
      let status = def.shortRule;

      switch (kind) {
        case 'opposition':
          active = syn.oppositions.length > 0;
          status = active ? `已激活 ×${syn.oppositions.length}` : '0 对';
          break;
        case 'triad':
          active = syn.triads.length > 0;
          status = active ? `已激活 ×${syn.triads.length}` : `中环隔位`;
          break;
        case 'quadrant':
          active = syn.quadrants.length > 0;
          status = active ? `已激活 ×${syn.quadrants.length}` : `内${innerCount}/4`;
          break;
        case 'hexagram':
          active = syn.hexagramActive;
          status = active ? '六芒齐射' : `中环 ${midCount}/6`;
          break;
        case 'bagua':
          active = syn.baguaActive;
          status = active ? '速+30% 伤+28%' : `外环 ${outerCount}/8`;
          break;
        case 'alignment':
          active = syn.alignmentCount > 0;
          status = active ? `可交汇 ${syn.alignmentCount} 重` : '需三环各1';
          break;
        case 'taiji':
          active = syn.taijiActive;
          status = active ? (syn.taijiPhase === 'yin' ? '太阴流转' : '太阳震荡') : '阴+阳双核';
          break;
        case 'sword_array':
          active = syn.swordArrayActive;
          status = active ? `${syn.swordArrayCount} 剑齐发` : `攻伐 ${syn.attackCount}/3`;
          break;
        case 'frost_thunder':
          active = syn.frostThunderActive;
          status = active ? '碎霜链雷' : '玄冰+紫霄';
          break;
        case 'flame_guard':
          active = syn.flameGuardActive;
          status = active ? '烈焰回灵' : '火系+护体';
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
      row.title = `${item.def.name}（${item.def.shortRule}）：${item.def.description}`;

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

  private syncTutorial(): void {
    const s = this.engine.state;
    const step = s.mode === 'play' && s.phase === 'prep' ? s.tutorialStep : 0;

    this.elBtnStartWave.classList.toggle('tutorial-spotlight-cta', step === 4);

    if (step === 0) {
      this.elTutorialCard.classList.add('is-hidden');
      this.elTutorialCard.innerHTML = '';
      return;
    }

    const stepCopy: Record<1 | 2 | 3 | 4, { title: string; body: string }> = {
      1: {
        title: '① 落子成阵 · 激活共鸣',
        body: '守护中央阵眼！先点底部发光器灵，再点轨道上的金色亮圈落子，立刻连出【对角连携】光线。',
      },
      2: {
        title: '② 招募器灵 · 三合一升阶',
        body: '用灵石招募更多器灵，3 枚同名器灵可【三合一升阶】，阵纹光效与威力都会大幅进化。',
      },
      3: {
        title: '③ 调转三环 · 寻三环交汇',
        body: '调顺/逆时针能让内、中、外三环器灵对准同一直线，触发【三环交汇】鎏金流星齐射。',
      },
      4: {
        title: '④ 开启演阵 · 自动退敌',
        body: '大阵已成！点击右下角【开启演阵】，观赏你的几何法阵自动退敌。',
      },
    };

    const info = stepCopy[step];
    this.elTutorialCard.classList.remove('is-hidden');
    this.elTutorialCard.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'tutorial-head';

    const title = document.createElement('span');
    title.className = 'tutorial-title';
    title.textContent = info.title;

    const dots = document.createElement('span');
    dots.className = 'tutorial-dots';
    for (let i = 1; i <= 4; i++) {
      const dot = document.createElement('i');
      dot.className = `tutorial-dot${i === step ? ' is-current' : i < step ? ' is-done' : ''}`;
      dots.appendChild(dot);
    }
    head.append(title, dots);

    const body = document.createElement('p');
    body.className = 'tutorial-body';
    body.textContent = info.body;

    const actions = document.createElement('div');
    actions.className = 'tutorial-actions';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'mini-btn';
    skipBtn.textContent = '跳过引导';
    skipBtn.addEventListener('click', () => {
      this.engine.skipTutorial();
      this.sync();
    });
    actions.appendChild(skipBtn);

    if (step === 2 || step === 3) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'mini-btn is-ready';
      nextBtn.textContent = '下一步';
      nextBtn.addEventListener('click', () => {
        this.engine.advanceTutorialStep();
        this.sync();
      });
      actions.appendChild(nextBtn);
    }

    this.elTutorialCard.append(head, body, actions);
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
      chip.title = def.description;
      chip.textContent = stacks > 1 ? `${def.name} ×${stacks}` : def.name;
      this.elPassiveTags.appendChild(chip);
    }
  }

  syncInspectorOnly(): void {
    this.syncInspector();
  }

  private syncInspector(): void {
    const s = this.engine.state;
    const inspectRef: SlotRef | null = s.selectedSlot ?? s.hoveredSlot;
    const spirit: SpiritInstance | null = inspectRef ? this.engine.getSlotContent(inspectRef) : null;

    if (!inspectRef || !spirit) {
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

    s.bench.forEach((sp, index) => {
      const slotEl = document.createElement('div');
      slotEl.className = 'bench-slot';
      slotEl.dataset.benchIndex = String(index);

      const isSelected = s.selectedSlot?.kind === 'bench' && s.selectedSlot.index === index;
      if (sp) slotEl.classList.add('has-spirit');
      if (isSelected) slotEl.classList.add('is-selected');
      if (s.mode === 'play' && s.phase === 'prep' && s.tutorialStep === 1 && index === 0 && sp) {
        slotEl.classList.add('tutorial-spotlight');
      }

      if (sp) {
        const def = SPIRIT_MAP[sp.defId];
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
    const rerollCost = Math.max(1, s.rerollCost - (s.passives.essence_flow ?? 0));

    this.elBtnMerge.textContent =
      mergeCandidates.length > 0 ? `三合一升阶 (${mergeCandidates.length})` : '三合一升阶';
    this.elBtnMerge.disabled = !canEdit || mergeCandidates.length === 0;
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
      btn.className = 'shop-card';
      const affordable = canEdit && !offer.purchased && s.essence >= offer.cost;
      btn.disabled = !affordable;
      if (affordable && s.mode === 'play' && s.tutorialStep === 2 && !highlightedShop) {
        btn.classList.add('tutorial-spotlight');
        highlightedShop = true;
      }
      btn.title = `${def.name}（${CATEGORY_LABELS[def.category].name}）：${def.description}`;

      const img = document.createElement('img');
      img.src = getSpiritIconDataUrl(offer.defId, 1);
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
        tag.textContent = cat.name === '护体增幅' ? '护体' : cat.name;
        tag.style.color = cat.color;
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

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = victory ? '破阵功成 · 阵道大成' : '阵眼崩解 · 功亏一篑';

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = victory
      ? '十五重水墨妖潮已尽数伏诛，可继续挑战无尽演阵或导出终阵宣纸海报留念。'
      : `止步于第 ${s.wave} 波，调转环向与几何共鸣后再试锋芒。`;

    const stats = document.createElement('div');
    stats.className = 'summary-stats';
    stats.innerHTML = `
      <div class="summary-box"><span>通关波次</span><strong>第 ${s.wave} 波</strong></div>
      <div class="summary-box"><span>伏妖总数</span><strong>${s.totalKills}</strong></div>
      <div class="summary-box"><span>三环交汇 / 升阶</span><strong>${s.totalAlignments} / ${s.totalMerges}</strong></div>
    `;

    const row = document.createElement('div');
    row.className = 'modal-btn-row';

    if (victory) {
      const endlessBtn = document.createElement('button');
      endlessBtn.type = 'button';
      endlessBtn.className = 'primary-cta cta-compact';
      endlessBtn.textContent = '继续无尽演阵';
      endlessBtn.addEventListener('click', () => {
        this.engine.continueEndless();
        this.sync();
      });
      row.appendChild(endlessBtn);
    }

    const posterBtn = document.createElement('button');
    posterBtn.type = 'button';
    posterBtn.className = 'icon-btn btn-accent-gold';
    posterBtn.textContent = '导出阵图海报 PNG';
    posterBtn.addEventListener('click', () => exportFormationPoster(this.engine.state));
    row.appendChild(posterBtn);

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'icon-btn';
    retryBtn.textContent = '重开一局';
    retryBtn.addEventListener('click', () => {
      this.engine.setupNewRun();
      this.sync();
    });
    row.appendChild(retryBtn);

    this.elModalContent.append(title, sub, stats, row);
  }

  private renderHelpModal(): void {
    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = '器灵布阵 · 阵法要诀';

    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = '以三环几何运转驱使器灵，共鸣借势，御水墨妖潮于宣纸之上。';

    const grid = document.createElement('div');
    grid.className = 'help-grid';
    grid.innerHTML = `
      <div class="help-box">
        <h4>布阵与操作</h4>
        • 布阵期可<strong>拖拽</strong>或<strong>点选再点目标槽</strong>，空槽会自动亮起金色共鸣提示（如成对角、成三角、成四象）。<br/>
        • 随时点击左侧「三环转向」切换内/中/外环顺逆时针，精确微调交汇节奏。<br/>
        • 凑齐 3 枚同名同阶器灵可<strong>三合一升阶</strong>（一阶 → 二阶 → 三阶仙器），外观与威力跃升。<br/>
        • 快捷键：<code>Space</code> 开波/暂停，<code>1</code>/<code>2</code> 倍速，<code>M</code> 静音，<code>Esc</code> 取消选中。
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
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'icon-btn btn-accent-gold';
    replayBtn.textContent = '重播新手引导';
    replayBtn.addEventListener('click', () => {
      this.helpOpen = false;
      this.engine.restartTutorial();
      this.sync();
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'primary-cta cta-compact';
    closeBtn.textContent = '明了，归阵';
    closeBtn.addEventListener('click', () => {
      this.helpOpen = false;
      this.syncModal();
    });
    row.append(replayBtn, closeBtn);

    this.elModalContent.append(title, sub, grid, row);
  }
}
