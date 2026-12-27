import { AudioSynth } from '../audio/synth.ts';
import { GLOSSARY_ENTRIES, SPIRIT_CODEX_META } from '../data/codex.ts';
import { GALLERY_PRESETS } from '../data/gallery.ts';
import {
  GRAND_CONJUNCTIONS,
  GRAND_CONJUNCTION_ORDER,
  TWO_RING_REACTIONS,
  TWO_RING_REACTION_ORDER,
} from '../data/intersections.ts';
import { RING_CONFIGS, TIER_NAMES } from '../data/palette.ts';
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
import { BOSS_ARCHETYPE_CYCLE, BOSS_ARCHETYPE_DEFS, ENEMY_DEFS } from '../data/waves.ts';
import { CanvasRenderer, drawEnemyPortrait } from '../render/canvasRenderer.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import {
  loadFollowedPresets,
  loadWishlist,
  toggleFollowPreset,
  toggleWishlistSpirit,
} from '../storage/wishlist.ts';
import type {
  BossArchetype,
  EnemyKind,
  RoleTrait,
  SchoolTrait,
  SpiritId,
  SpiritTier,
} from '../types/game.ts';
import { renderRichText } from './richText.ts';

export type CodexTabId = 'formations' | 'spirits' | 'glossary' | 'enemies';

type FormationGradeKey = 'ren' | 'di' | 'tian' | 'xian';

const GRADE_BADGE_META: Record<FormationGradeKey, { char: string; label: string; countHint: string }> = {
  ren: { char: '人', label: '人阵', countHint: '2~3子' },
  di: { char: '地', label: '地阵', countHint: '4子' },
  tian: { char: '天', label: '天阵', countHint: '9~11子' },
  xian: { char: '仙', label: '仙阵', countHint: '12~18子' },
};

function getPolarityTone(label?: string): 'yang' | 'yin' | 'dual' | null {
  if (!label) return null;
  if (label.includes('阳')) return 'yang';
  if (label.includes('阴')) return 'yin';
  return 'dual';
}

function resolveFormationGrade(preset: { grade?: FormationGradeKey; placements: readonly unknown[] }): FormationGradeKey {
  if (
    preset.grade === 'ren' ||
    preset.grade === 'di' ||
    preset.grade === 'tian' ||
    preset.grade === 'xian'
  ) {
    return preset.grade;
  }
  const n = preset.placements.length;
  if (n <= 3) return 'ren';
  if (n <= 5) return 'di';
  if (n <= 11) return 'tian';
  return 'xian';
}

const TIER_CIRCLES: Record<2 | 3 | 4 | 5, string> = {
  2: '②',
  3: '③',
  4: '④',
  5: '⑤',
};

const GEO_BADGES: Record<1 | 2 | 3, string> = {
  1: '小',
  2: '大',
  3: '满',
};

const ENEMY_CODEX_ORDER: EnemyKind[] = [
  'wisp',
  'spear',
  'ward',
  'splitter',
  'healer',
  'shielder',
  'blinker',
  'bomber',
  'treasure',
  'boss',
];

function renderEnemyPortraitCanvas(kind: EnemyKind, bossArchetype?: BossArchetype): HTMLCanvasElement {
  const size = 56;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.className = 'codex-enemy-portrait';
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const visualR = kind === 'boss' ? 16.5 : kind === 'treasure' ? 14.5 : 13.5;
    drawEnemyPortrait(ctx, kind, size / 2, size / 2, visualR, 0.75, bossArchetype, {
      angle: kind === 'spear' || kind === 'blinker' || kind === 'wisp' ? -0.35 : 0,
      shieldRatio: kind === 'shielder' || bossArchetype === 'abyssal_sovereign' ? 1 : 0,
    });
  }
  return canvas;
}

export class CodexModalController {
  private activeTab: CodexTabId = 'formations';
  private activePresetId: string = GALLERY_PRESETS[0].id;
  private activeGradeFilter: 'all' | FormationGradeKey = 'all';
  private activeSpiritId: SpiritId = SPIRIT_DEFS[0].id;
  private activeRole: 'all' | RoleTrait = 'all';
  private activeSchool: 'all' | SchoolTrait = 'all';
  private previewTargets = true;

  private previewEngine: AuraArrayEngine | null = null;
  private previewRenderer: CanvasRenderer | null = null;
  private previewRafId: number | null = null;
  private previewResizeObserver: ResizeObserver | null = null;
  private lastFrameTs = 0;

  private readonly onClose: () => void;
  private readonly playClick: () => void;
  private readonly onWishlistChange: () => void;

  constructor(
    onClose: () => void,
    playClick: () => void,
    onWishlistChange: () => void = () => {}
  ) {
    this.onClose = onClose;
    this.playClick = playClick;
    this.onWishlistChange = onWishlistChange;
  }

  setInitialTab(tab: CodexTabId): void {
    this.activeTab = tab;
  }

  stopPreview(): void {
    if (this.previewRafId !== null) {
      window.cancelAnimationFrame(this.previewRafId);
      this.previewRafId = null;
    }
    if (this.previewResizeObserver) {
      this.previewResizeObserver.disconnect();
      this.previewResizeObserver = null;
    }
    this.previewRenderer = null;
    this.previewEngine = null;
  }

  renderInto(container: HTMLElement): void {
    this.stopPreview();
    container.innerHTML = '';
    container.classList.add('modal-panel-codex');

    // Header bar: seal + title + 4 Tabs + Close X
    const header = document.createElement('div');
    header.className = 'codex-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'codex-title-group';
    titleGroup.innerHTML = `
      <span class="codex-seal" aria-hidden="true">典</span>
      <div>
        <h2 class="codex-title">器灵图鉴 · 阵道百科</h2>
        <div class="codex-sub">仙阵演武、二十器灵三阶成长、十类妖潮与套装交会速查</div>
      </div>
    `;

    const tabBar = document.createElement('div');
    tabBar.className = 'codex-tabs';
    const tabs: Array<{ id: CodexTabId; label: string }> = [
      { id: 'formations', label: `阵图观摩 (${GALLERY_PRESETS.length})` },
      { id: 'spirits', label: `器灵图鉴 (${SPIRIT_DEFS.length})` },
      { id: 'glossary', label: '套装与词条' },
      { id: 'enemies', label: `妖潮图鉴 (${ENEMY_CODEX_ORDER.length})` },
    ];
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `codex-tab-${tab.id}`;
      btn.className = `codex-tab-btn${this.activeTab === tab.id ? ' is-active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        if (this.activeTab === tab.id) return;
        this.playClick();
        this.activeTab = tab.id;
        this.renderInto(container);
      });
      tabBar.appendChild(btn);
    }

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.id = 'btn-codex-close-x';
    closeX.className = 'codex-close-x';
    closeX.textContent = '×';
    closeX.setAttribute('aria-label', '关闭图鉴');
    closeX.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    header.append(titleGroup, tabBar, closeX);

    const body = document.createElement('div');
    body.className = 'codex-body';

    if (this.activeTab === 'formations') {
      this.renderFormationsTab(body, container);
    } else if (this.activeTab === 'spirits') {
      this.renderSpiritsTab(body, container);
    } else if (this.activeTab === 'enemies') {
      this.renderEnemiesTab(body);
    } else {
      this.renderGlossaryTab(body);
    }

    const footer = document.createElement('div');
    footer.className = 'codex-footer';

    const footHint = document.createElement('span');
    footHint.className = 'codex-footer-hint';
    footHint.textContent =
      this.activeTab === 'formations'
        ? '提示：支持同时关注多座人/地/天/仙阵，商坊高亮所需器灵并在布阵期提示精准落位'
        : this.activeTab === 'spirits'
          ? '提示：点「☆ 关注器灵」即可在招募商坊鎏金高亮该器灵，并在商坊底部一键取消关注'
          : this.activeTab === 'enemies'
            ? '提示：每 3 波轮换一尊巨型墨印首领，破印额外赏 +6 永久道韵；藏宝匣及时集火爆灵石雨'
            : '提示：按 Esc 或点击「返回」立即回到先前画面，实战中打开会自动暂停';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.id = 'btn-codex-close';
    backBtn.className = 'icon-btn btn-confirm-safe';
    backBtn.textContent = '返回';
    backBtn.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    footer.append(footHint, backBtn);
    container.append(header, body, footer);
  }

  private renderFormationsTab(body: HTMLElement, modalRoot: HTMLElement): void {
    const layout = document.createElement('div');
    layout.className = 'codex-formations-layout';

    // Left column: 5 grade filter pills (全部 / 人阵 / 地阵 / 天阵 / 仙阵) + scrollable preset list
    const leftWrap = document.createElement('div');
    leftWrap.className = 'codex-preset-col';

    const gradeFilterBar = document.createElement('div');
    gradeFilterBar.className = 'codex-grade-filters';
    const gradeOptions: Array<{ id: 'all' | FormationGradeKey; label: string }> = [
      { id: 'all', label: '全部' },
      { id: 'ren', label: '人阵' },
      { id: 'di', label: '地阵' },
      { id: 'tian', label: '天阵' },
      { id: 'xian', label: '仙阵' },
    ];
    for (const opt of gradeOptions) {
      const fBtn = document.createElement('button');
      fBtn.type = 'button';
      fBtn.className = `codex-grade-btn${opt.id !== 'all' ? ` is-grade-${opt.id}` : ''}${this.activeGradeFilter === opt.id ? ' is-active' : ''}`;
      fBtn.textContent = opt.label;
      fBtn.addEventListener('click', () => {
        if (this.activeGradeFilter === opt.id) return;
        this.playClick();
        this.activeGradeFilter = opt.id;
        const visible = GALLERY_PRESETS.filter(
          (p) =>
            this.activeGradeFilter === 'all' ||
            resolveFormationGrade(p as { grade?: FormationGradeKey; placements: readonly unknown[] }) ===
              this.activeGradeFilter
        );
        if (visible.length > 0 && !visible.some((p) => p.id === this.activePresetId)) {
          this.activePresetId = visible[0].id;
        }
        this.renderInto(modalRoot);
      });
      gradeFilterBar.appendChild(fBtn);
    }

    const listCol = document.createElement('div');
    listCol.className = 'codex-preset-list';

    const visiblePresets = GALLERY_PRESETS.filter(
      (p) =>
        this.activeGradeFilter === 'all' ||
        resolveFormationGrade(p as { grade?: FormationGradeKey; placements: readonly unknown[] }) ===
          this.activeGradeFilter
    );
    const activePreset =
      visiblePresets.find((p) => p.id === this.activePresetId) ??
      GALLERY_PRESETS.find((p) => p.id === this.activePresetId) ??
      visiblePresets[0] ??
      GALLERY_PRESETS[0];
    const followedSet = new Set(loadFollowedPresets());

    for (const preset of visiblePresets) {
      const pGrade = resolveFormationGrade(
        preset as { grade?: FormationGradeKey; placements: readonly unknown[] }
      );
      const gMeta = GRADE_BADGE_META[pGrade];
      const isFollowed = followedSet.has(preset.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-preset-card${preset.id === activePreset.id ? ' is-active' : ''}${isFollowed ? ' is-followed' : ''}`;
      btn.dataset.presetId = preset.id;

      const topRow = document.createElement('div');
      topRow.className = 'codex-preset-top';

      const gradeSeal = document.createElement('span');
      gradeSeal.className = `grade-seal grade-${pGrade}`;
      gradeSeal.textContent = gMeta.char;

      const name = document.createElement('div');
      name.className = 'codex-preset-name';
      name.textContent = isFollowed ? `★ ${preset.name}` : preset.name;

      const countTag = document.createElement('span');
      countTag.className = 'codex-preset-count';
      countTag.textContent = `${preset.placements.length}子`;

      topRow.append(gradeSeal, name, countTag);

      const sub = document.createElement('div');
      sub.className = 'codex-preset-sub';
      const polarityLabel = (preset as { polarityLabel?: string }).polarityLabel;
      const pTone = getPolarityTone(polarityLabel);
      if (polarityLabel && pTone) {
        const polSpan = document.createElement('span');
        polSpan.className = `polarity-pill is-${pTone}`;
        polSpan.textContent = polarityLabel;
        const txtSpan = document.createElement('span');
        txtSpan.textContent = ` ${preset.effectTitle}`;
        sub.append(polSpan, txtSpan);
      } else {
        sub.textContent = `${preset.effectTitle} · ${preset.subtitle}`;
      }

      btn.append(topRow, sub);
      btn.addEventListener('click', () => {
        if (this.activePresetId === preset.id) return;
        this.playClick();
        this.activePresetId = preset.id;
        this.renderInto(modalRoot);
      });
      listCol.appendChild(btn);
    }

    leftWrap.append(gradeFilterBar, listCol);

    // Right live animated canvas stage + description + controls
    const stageCol = document.createElement('div');
    stageCol.className = 'codex-stage-col';

    const canvasFrame = document.createElement('div');
    canvasFrame.className = 'codex-canvas-frame';

    const canvas = document.createElement('canvas');
    canvas.className = 'codex-preview-canvas';
    canvas.id = 'codex-preview-canvas';

    const livePill = document.createElement('span');
    livePill.className = `codex-live-pill${this.previewTargets ? '' : ' is-static'}`;
    livePill.textContent = this.previewTargets
      ? '实时旋转演武 · 悬停查器灵'
      : '已静止检视 · 悬停查器灵';

    const synStrip = document.createElement('div');
    synStrip.className = 'codex-stage-synergies';

    const hoverTip = document.createElement('div');
    hoverTip.className = 'codex-hover-tip is-hidden';
    hoverTip.id = 'codex-hover-tip';

    canvasFrame.append(canvas, livePill, synStrip, hoverTip);

    // Info + Graded Formation Ultimate Effect + Controls strip beneath canvas
    const infoBar = document.createElement('div');
    infoBar.className = 'codex-stage-info';

    const activeGrade = resolveFormationGrade(
      activePreset as { grade?: FormationGradeKey; placements: readonly unknown[] }
    );
    const activeGradeMeta = GRADE_BADGE_META[activeGrade];

    const descBox = document.createElement('div');
    descBox.className = 'codex-stage-desc';

    const effectBanner = document.createElement('div');
    effectBanner.className = `codex-effect-banner is-grade-${activeGrade}`;
    effectBanner.style.setProperty('--imm-accent', activePreset.accentColor);

    const activePolarity = (activePreset as { polarityLabel?: string }).polarityLabel;
    const activePolTone = getPolarityTone(activePolarity);
    const effHead = document.createElement('div');
    effHead.className = 'codex-effect-head';
    effHead.innerHTML = `
      <span class="grade-seal grade-${activeGrade}">${activeGradeMeta.char}</span>
      <strong>${activeGradeMeta.label}绝技 · ${activePreset.effectTitle}</strong>
      ${activePolarity && activePolTone ? `<span class="polarity-pill is-${activePolTone}">${activePolarity}</span>` : ''}
      <span class="codex-effect-rule">按此摆出即可激发专属特效 · 多阵可叠加 · 余位可增补</span>
    `;

    const effBody = document.createElement('div');
    effBody.className = 'codex-effect-body';
    renderRichText(effBody, activePreset.effectSummary);
    effectBanner.append(effHead, effBody);

    const descBody = document.createElement('div');
    descBody.className = 'codex-stage-desc-body';
    renderRichText(descBody, activePreset.description);
    descBox.append(effectBanner, descBody);

    const actions = document.createElement('div');
    actions.className = 'codex-stage-actions';

    const freezePreviewFormation = (engine: AuraArrayEngine): void => {
      const st = engine.state;
      st.enemies = [];
      st.projectiles = [];
      st.bolts = [];
      st.ripples = [];
      st.inkSplatters = [];
      st.phantomSwords = [];
      st.particles = [];
      st.callouts = [];
      st.synergy.alignmentRays = [];
      st.synergy.twoRingRays = [];
      for (const ring of st.rings) {
        for (const sp of ring.slots) {
          if (sp) sp.castFlash = 0;
        }
      }
    };

    const targetBtn = document.createElement('button');
    targetBtn.type = 'button';
    targetBtn.id = 'btn-codex-targets';
    targetBtn.className = `icon-btn${this.previewTargets ? ' is-on' : ''}`;
    targetBtn.textContent = this.previewTargets ? '演武靶标：开' : '演武靶标：关';
    targetBtn.dataset.tip = '关闭靶标后将停止旋转与发射，方便悬停查看阵中每枚器灵';
    targetBtn.addEventListener('click', () => {
      this.playClick();
      this.previewTargets = !this.previewTargets;
      if (this.previewEngine) {
        this.previewEngine.state.galleryTargets = this.previewTargets;
        if (!this.previewTargets) {
          freezePreviewFormation(this.previewEngine);
        }
      }
      targetBtn.textContent = this.previewTargets ? '演武靶标：开' : '演武靶标：关';
      targetBtn.classList.toggle('is-on', this.previewTargets);
      livePill.textContent = this.previewTargets
        ? '实时旋转演武 · 悬停查器灵'
        : '已静止检视 · 悬停查器灵';
      livePill.classList.toggle('is-static', !this.previewTargets);
    });

    // Follow Formation Entry A: Multi-follow supported across 人/地/天/仙 grades!
    const presetSpiritIds = Array.from(new Set(activePreset.placements.map((p) => p.defId)));
    const updateTrackBtnVisual = (btn: HTMLButtonElement): void => {
      const isFollowed = loadFollowedPresets().includes(activePreset.id);
      btn.textContent = isFollowed ? '✓ 已关注本阵' : '★ 关注本阵';
      btn.classList.toggle('is-wish-active', isFollowed);
      btn.dataset.tip = isFollowed
        ? `已关注「${activePreset.name}」：商坊将高亮所需器灵并在布阵期提示精准落位（支持同时关注多阵）；再点取消关注`
        : `关注「${activePreset.name}」全部 ${presetSpiritIds.length} 种器灵（${presetSpiritIds.map((id) => SPIRIT_MAP[id].name).join('、')}），商坊高亮并在阵盘提示落位！`;
    };

    const trackBtn = document.createElement('button');
    trackBtn.type = 'button';
    trackBtn.id = 'btn-codex-track-preset';
    trackBtn.className = 'icon-btn codex-wish-btn';
    updateTrackBtnVisual(trackBtn);
    trackBtn.addEventListener('click', () => {
      this.playClick();
      toggleFollowPreset(activePreset.id);
      this.onWishlistChange();
      this.renderInto(modalRoot);
    });

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'icon-btn btn-accent-gold';
    exportBtn.textContent = '导出阵图';
    exportBtn.dataset.tip = '导出当前预览仙阵的高清宣纸 PNG 海报';
    exportBtn.addEventListener('click', () => {
      this.playClick();
      if (this.previewEngine) {
        exportFormationPoster(this.previewEngine.state);
      }
    });

    actions.append(targetBtn, trackBtn, exportBtn);
    infoBar.append(descBox, actions);

    stageCol.append(canvasFrame, infoBar);
    layout.append(leftWrap, stageCol);
    body.appendChild(layout);

    // Boot isolated silent preview engine + CanvasRenderer
    const silentAudio = new AudioSynth();
    silentAudio.setMuted(true);
    const prevEngine = new AuraArrayEngine(silentAudio);
    prevEngine.loadGalleryPreset(activePreset.id);
    prevEngine.state.galleryTargets = this.previewTargets;
    if (!this.previewTargets) {
      freezePreviewFormation(prevEngine);
    }
    this.previewEngine = prevEngine;

    this.populatePreviewSynergyStrip(synStrip, prevEngine);

    this.previewRenderer = new CanvasRenderer(canvas);
    this.previewResizeObserver = new ResizeObserver(() => {
      this.previewRenderer?.resize();
    });
    this.previewResizeObserver.observe(canvasFrame);

    let lastHoverKey = '';
    const hideHoverTip = (): void => {
      lastHoverKey = '';
      if (this.previewEngine) {
        this.previewEngine.state.hoveredSlot = null;
      }
      canvas.style.cursor = 'default';
      hoverTip.classList.add('is-hidden');
    };

    const updateHoverAt = (clientX: number, clientY: number): void => {
      if (!this.previewEngine || !this.previewRenderer) return;
      const world = this.previewRenderer.clientToWorld(clientX, clientY);
      const hit = this.previewRenderer.hitTestRingSlot(this.previewEngine.state, world.x, world.y);
      const spirit = hit ? this.previewEngine.getSlotContent(hit) : null;
      if (!hit || hit.kind !== 'ring' || !spirit) {
        hideHoverTip();
        return;
      }

      this.previewEngine.state.hoveredSlot = hit;
      canvas.style.cursor = 'pointer';

      const def = SPIRIT_MAP[spirit.defId];
      const schoolDef = SCHOOL_SET_DEFS[def.school];
      const roleDef = ROLE_SET_DEFS[def.role];
      const key = `${hit.ring}_${hit.slot}_${spirit.defId}_${spirit.tier}`;
      if (key !== lastHoverKey) {
        lastHoverKey = key;
        hoverTip.innerHTML = '';

        const head = document.createElement('div');
        head.className = 'codex-hover-head';

        const icon = document.createElement('img');
        icon.className = 'codex-hover-icon';
        icon.src = getSpiritIconDataUrl(spirit.defId, spirit.tier);
        icon.alt = def.name;

        const titles = document.createElement('div');
        titles.className = 'codex-hover-titles';
        const nameRow = document.createElement('div');
        nameRow.className = 'codex-hover-name';
        nameRow.textContent = `${def.name} · ${TIER_NAMES[spirit.tier]}`;

        const metaRow = document.createElement('div');
        metaRow.className = 'codex-hover-meta';
        metaRow.textContent = `${schoolDef.name}·${roleDef.name} · ${RING_CONFIGS[hit.ring].name} · 计${getSpiritSetWeight(spirit.tier)}件`;
        titles.append(nameRow, metaRow);
        head.append(icon, titles);

        const roleEl = document.createElement('div');
        roleEl.className = 'codex-hover-role';
        renderRichText(roleEl, def.shortRole);

        const footEl = document.createElement('div');
        footEl.className = 'codex-hover-foot';
        footEl.textContent = '点击查看该器灵完整档案 →';

        hoverTip.append(head, roleEl, footEl);
        hoverTip.classList.remove('is-hidden');
      }

      const frameRect = canvasFrame.getBoundingClientRect();
      const tipW = hoverTip.offsetWidth || 236;
      const tipH = hoverTip.offsetHeight || 100;
      const pad = 10;
      let left = clientX - frameRect.left + 16;
      let top = clientY - frameRect.top - tipH * 0.5;
      if (left + tipW + pad > frameRect.width) {
        left = clientX - frameRect.left - tipW - 16;
      }
      left = Math.max(pad, Math.min(frameRect.width - tipW - pad, left));
      top = Math.max(40, Math.min(frameRect.height - tipH - pad, top));
      hoverTip.style.left = `${Math.round(left)}px`;
      hoverTip.style.top = `${Math.round(top)}px`;
    };

    canvas.addEventListener('pointermove', (ev) => {
      updateHoverAt(ev.clientX, ev.clientY);
    });
    canvas.addEventListener('pointerleave', hideHoverTip);
    canvas.addEventListener('click', (ev) => {
      if (!this.previewEngine || !this.previewRenderer) return;
      const world = this.previewRenderer.clientToWorld(ev.clientX, ev.clientY);
      const hit = this.previewRenderer.hitTestRingSlot(this.previewEngine.state, world.x, world.y);
      const spirit = hit ? this.previewEngine.getSlotContent(hit) : null;
      if (!spirit) return;
      this.playClick();
      this.activeTab = 'spirits';
      this.activeRole = 'all';
      this.activeSchool = 'all';
      this.activeSpiritId = spirit.defId;
      this.renderInto(modalRoot);
    });

    this.lastFrameTs = performance.now();
    const tick = (ts: number): void => {
      if (!this.previewEngine || !this.previewRenderer) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
      this.lastFrameTs = ts;
      if (this.previewTargets) {
        this.previewEngine.step(dt);
      }
      this.previewRenderer.render(this.previewEngine.state, null);
      this.previewRafId = window.requestAnimationFrame(tick);
    };
    this.previewRenderer.resize();
    this.previewRenderer.render(prevEngine.state, null);
    this.previewRafId = window.requestAnimationFrame(tick);
  }

  private populatePreviewSynergyStrip(strip: HTMLElement, engine: AuraArrayEngine): void {
    const syn = engine.state.synergy;
    const pills: Array<{ label: string; color?: string }> = [];

    for (const gid of GEO_FORMATION_ORDER) {
      const g = syn.geo[gid];
      if (g.tier > 0) {
        const def = GEO_FORMATION_DEFS[gid];
        pills.push({
          label: `${def.name}[${GEO_BADGES[g.tier as 1 | 2 | 3]}]`,
          color: def.color,
        });
      }
    }

    for (const sid of SCHOOL_ORDER) {
      const st = syn.schools[sid];
      if (st.tier >= 2) {
        const def = SCHOOL_SET_DEFS[sid];
        pills.push({
          label: `${def.name}${TIER_CIRCLES[st.tier as 2 | 3 | 4 | 5]}`,
          color: def.color,
        });
      }
    }

    strip.innerHTML = '';
    for (const item of pills.slice(0, 7)) {
      const chip = document.createElement('span');
      chip.className = 'codex-stage-syn-pill';
      chip.textContent = item.label;
      if (item.color) {
        chip.style.borderColor = `${item.color}88`;
        chip.style.color = item.color;
      }
      strip.appendChild(chip);
    }
  }

  private renderSpiritsTab(body: HTMLElement, modalRoot: HTMLElement): void {
    const layout = document.createElement('div');
    layout.className = 'codex-spirits-layout';

    const wishSet = new Set(loadWishlist());

    // Left column: Role filter row + School filter row + 20 spirit tiles
    const leftCol = document.createElement('div');
    leftCol.className = 'codex-spirit-list-col';

    const roleFilters = document.createElement('div');
    roleFilters.className = 'codex-role-filters';
    const roleItems: Array<{ id: 'all' | RoleTrait; label: string }> = [
      { id: 'all', label: `全部(${SPIRIT_DEFS.length})` },
      ...ROLE_ORDER.map((r) => ({
        id: r as RoleTrait,
        label: `${ROLE_SET_DEFS[r].name}(${SPIRIT_DEFS.filter((d) => d.role === r).length})`,
      })),
    ];
    for (const f of roleItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-filter-btn${this.activeRole === f.id ? ' is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        if (this.activeRole === f.id) return;
        this.playClick();
        this.activeRole = f.id;
        this.ensureActiveSpiritVisible();
        this.renderInto(modalRoot);
      });
      roleFilters.appendChild(btn);
    }

    const schoolFilters = document.createElement('div');
    schoolFilters.className = 'codex-school-filters';
    const schoolItems: Array<{ id: 'all' | SchoolTrait; label: string; color?: string }> = [
      { id: 'all', label: '全流派' },
      ...SCHOOL_ORDER.map((s) => ({
        id: s as SchoolTrait,
        label: SCHOOL_SET_DEFS[s].name,
        color: SCHOOL_SET_DEFS[s].color,
      })),
    ];
    for (const sf of schoolItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-school-pill${this.activeSchool === sf.id ? ' is-active' : ''}`;
      btn.textContent = sf.label;
      if (sf.color && this.activeSchool !== sf.id) {
        btn.style.color = sf.color;
      }
      btn.addEventListener('click', () => {
        if (this.activeSchool === sf.id) return;
        this.playClick();
        this.activeSchool = sf.id;
        this.ensureActiveSpiritVisible();
        this.renderInto(modalRoot);
      });
      schoolFilters.appendChild(btn);
    }

    const listGrid = document.createElement('div');
    listGrid.className = 'codex-spirit-grid';

    const filtered = this.getFilteredSpirits();
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'codex-empty-note';
      empty.textContent = '当前流派与职能组合暂无器灵，请切换筛选条件。';
      listGrid.appendChild(empty);
    } else {
      for (const def of filtered) {
        const sDef = SCHOOL_SET_DEFS[def.school];
        const rDef = ROLE_SET_DEFS[def.role];
        const isWished = wishSet.has(def.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `codex-spirit-tile${def.id === this.activeSpiritId ? ' is-active' : ''}${isWished ? ' is-wished' : ''}`;
        card.dataset.spiritId = def.id;

        const img = document.createElement('img');
        img.src = getSpiritIconDataUrl(def.id, 1);
        img.alt = def.name;

        const info = document.createElement('div');
        info.className = 'codex-spirit-tile-info';
        info.innerHTML = `
          <div class="codex-spirit-tile-name">${def.name}${isWished ? '<span class="codex-tile-star" aria-label="已关注">★</span>' : ''}</div>
          <div class="codex-spirit-tile-meta">
            <span><b style="color:${sDef.color}">${sDef.name}</b>·<b style="color:${rDef.color}">${rDef.name}</b></span>
            <strong>◆${def.cost}</strong>
          </div>
        `;

        card.append(img, info);
        card.addEventListener('click', () => {
          if (this.activeSpiritId === def.id) return;
          this.playClick();
          this.activeSpiritId = def.id;
          this.renderInto(modalRoot);
        });
        listGrid.appendChild(card);
      }
    }

    leftCol.append(roleFilters, schoolFilters, listGrid);

    // Right column: complete 3-tier dossier for activeSpiritId
    const detailCol = document.createElement('div');
    detailCol.className = 'codex-spirit-detail';

    const def = SPIRIT_MAP[this.activeSpiritId] ?? SPIRIT_DEFS[0];
    const meta = SPIRIT_CODEX_META[def.id];
    const schoolDef = SCHOOL_SET_DEFS[def.school];
    const roleDef = ROLE_SET_DEFS[def.role];
    const upg2Cost = Math.ceil(def.cost * 3.0);
    const upg3Cost = Math.ceil(def.cost * 6.5);
    const isActiveWished = wishSet.has(def.id);

    const hero = document.createElement('div');
    hero.className = 'codex-detail-hero';

    const heroIcon = document.createElement('img');
    heroIcon.className = 'codex-detail-icon';
    heroIcon.src = getSpiritIconDataUrl(def.id, 3);
    heroIcon.alt = def.name;

    const heroText = document.createElement('div');
    heroText.className = 'codex-detail-hero-text';

    const nameRow = document.createElement('div');
    nameRow.className = 'codex-detail-name-row';
    const nameEl = document.createElement('h3');
    nameEl.textContent = def.name;
    nameEl.style.color = def.visual.primary;

    const schoolPill = document.createElement('span');
    schoolPill.className = 'codex-detail-cat';
    schoolPill.textContent = `${schoolDef.name}流派`;
    schoolPill.style.color = schoolDef.color;
    schoolPill.style.borderColor = `${schoolDef.color}66`;

    const rolePill = document.createElement('span');
    rolePill.className = 'codex-detail-cat';
    rolePill.textContent = `${roleDef.name}职能`;
    rolePill.style.color = roleDef.color;
    rolePill.style.borderColor = `${roleDef.color}66`;

    const costPill = document.createElement('span');
    costPill.className = 'codex-detail-cost';
    costPill.textContent = `招募 ◆ ${def.cost}`;

    // Wishlist Entry B: Star / Unstar button in spirit dossier header
    const wishBtn = document.createElement('button');
    wishBtn.type = 'button';
    wishBtn.id = 'btn-codex-wish-spirit';
    wishBtn.className = `codex-wish-btn${isActiveWished ? ' is-wish-active' : ''}`;
    wishBtn.textContent = isActiveWished ? '★ 已关注' : '☆ 关注器灵';
    wishBtn.dataset.tip = isActiveWished
      ? '已关注该器灵，招募商坊刷出时将鎏金高亮；点击取消关注'
      : '关注后，招募商坊刷出该器灵将鎏金高亮提醒';
    wishBtn.addEventListener('click', () => {
      this.playClick();
      toggleWishlistSpirit(def.id);
      this.onWishlistChange();
      this.renderInto(modalRoot);
    });

    nameRow.append(nameEl, schoolPill, rolePill, costPill, wishBtn);

    const roleEl = document.createElement('div');
    roleEl.className = 'codex-detail-role';
    renderRichText(
      roleEl,
      `核心定位：${def.shortRole} · 射程 {${def.range}} · 套装计件：Ⅰ/Ⅱ阶 {1} 件 · Ⅲ阶 {2} 件`
    );

    const descEl = document.createElement('p');
    descEl.className = 'codex-detail-desc';
    renderRichText(descEl, def.description);

    heroText.append(nameRow, roleEl, descEl);
    hero.append(heroIcon, heroText);

    const tierHeading = document.createElement('div');
    tierHeading.className = 'codex-section-label';
    renderRichText(
      tierHeading,
      `三阶形态与成长数据（凑 {3} 同名免费 [三合一] 更省，直升花费 {${upg2Cost}} / {${upg3Cost}} [灵石]）`
    );

    const tierGrid = document.createElement('div');
    tierGrid.className = 'codex-tier-grid';

    const tiers: SpiritTier[] = [1, 2, 3];
    for (const t of tiers) {
      const tCard = document.createElement('div');
      tCard.className = `codex-tier-card is-tier-${t}`;

      const tHead = document.createElement('div');
      tHead.className = 'codex-tier-head';

      const tImg = document.createElement('img');
      tImg.src = getSpiritIconDataUrl(def.id, t);
      tImg.alt = `${def.name} ${TIER_NAMES[t]}`;

      const tTitleWrap = document.createElement('div');
      tTitleWrap.className = 'codex-tier-title-wrap';
      const tLabel = document.createElement('div');
      tLabel.className = 'codex-tier-title';
      tLabel.textContent = TIER_NAMES[t];
      const tWeight = document.createElement('span');
      tWeight.className = 'codex-tier-weight';
      tWeight.textContent = `套装计 ${getSpiritSetWeight(t)} 件`;
      tTitleWrap.append(tLabel, tWeight);

      tHead.append(tImg, tTitleWrap);

      const power = Math.round(def.basePower * getTierPowerScale(t));
      const cd = (def.cooldown * getTierCooldownScale(t)).toFixed(2);
      const tStats = document.createElement('div');
      tStats.className = 'codex-tier-stats';
      renderRichText(tStats, `威力 {${power}} · 间隔 {${cd}s}`);

      const tDesc = document.createElement('div');
      tDesc.className = 'codex-tier-desc';
      renderRichText(tDesc, meta.tierDetails[t - 1]);

      tCard.append(tHead, tStats, tDesc);
      tierGrid.appendChild(tCard);
    }

    const comboBox = document.createElement('div');
    comboBox.className = 'codex-combo-box';
    const comboHeading = document.createElement('div');
    comboHeading.className = 'codex-section-label';
    comboHeading.textContent = '推荐搭配与构筑思路';

    const comboList = document.createElement('ul');
    comboList.className = 'codex-combo-list';
    for (const line of meta.recommendedCombos) {
      const li = document.createElement('li');
      renderRichText(li, line);
      comboList.appendChild(li);
    }
    comboBox.append(comboHeading, comboList);

    detailCol.append(hero, tierHeading, tierGrid, comboBox);
    layout.append(leftCol, detailCol);
    body.appendChild(layout);
  }

  private renderEnemiesTab(body: HTMLElement): void {
    const wrap = document.createElement('div');
    wrap.className = 'codex-glossary-scroll';

    // Section 1: 10 Ink Demon Archetypes
    const enemyHeading = document.createElement('div');
    enemyHeading.className = 'codex-group-heading';
    enemyHeading.innerHTML =
      '<h3>一、水墨妖潮图鉴 (10 类机制妖物)</h3><span>摸清每种妖物的独特行为与破绽，精准克制爆出高额赏赐</span>';

    const enemyGrid = document.createElement('div');
    enemyGrid.className = 'codex-enemies-grid';

    for (const kind of ENEMY_CODEX_ORDER) {
      const def = ENEMY_DEFS[kind];
      const card = document.createElement('div');
      card.className = 'codex-enemy-card';
      card.style.setProperty('--enemy-accent', def.accentColor);

      const portrait = renderEnemyPortraitCanvas(kind, kind === 'boss' ? 'seal_warden' : undefined);

      const content = document.createElement('div');
      content.className = 'codex-enemy-info';

      const top = document.createElement('div');
      top.className = 'codex-enemy-top';
      top.innerHTML = `
        <strong style="color:${def.accentColor}">${def.name}</strong>
        <span class="codex-enemy-tag">${def.tag}</span>
        <span class="codex-enemy-reward">◆ +${def.reward} 石</span>
      `;

      const stats = document.createElement('div');
      stats.className = 'codex-enemy-stats';
      const statParts = [`血 ${def.baseHp}`];
      if (def.baseShield && def.baseShield > 0) statParts.push(`盾 ${def.baseShield}`);
      if (def.armor > 0) statParts.push(`甲 ${def.armor}`);
      statParts.push(`速 ${def.speed}`);
      stats.textContent = statParts.join(' · ');

      const summary = document.createElement('div');
      summary.className = 'codex-enemy-summary';
      renderRichText(summary, def.summary);

      const counter = document.createElement('div');
      counter.className = 'codex-enemy-counter';
      renderRichText(counter, `克制：${def.counterTip}`);

      content.append(top, stats, summary, counter);
      card.append(portrait, content);
      enemyGrid.appendChild(card);
    }

    // Section 2: 3 Rotating Boss Archetypes
    const bossHeading = document.createElement('div');
    bossHeading.className = 'codex-group-heading codex-group-heading-spaced';
    bossHeading.innerHTML =
      '<h3>二、三大巨型墨印首领（每 3 波轮换降临）</h3><span>破印除高额灵石外，每尊额外奖赏 +6 永久道韵！</span>';

    const bossGrid = document.createElement('div');
    bossGrid.className = 'codex-boss-grid';

    for (const arch of BOSS_ARCHETYPE_CYCLE) {
      const bDef = BOSS_ARCHETYPE_DEFS[arch];
      const card = document.createElement('div');
      card.className = 'codex-enemy-card is-boss-card';
      card.style.setProperty('--enemy-accent', bDef.accentColor);

      const portrait = renderEnemyPortraitCanvas('boss', arch);

      const content = document.createElement('div');
      content.className = 'codex-enemy-info';

      const top = document.createElement('div');
      top.className = 'codex-enemy-top';
      top.innerHTML = `
        <strong style="color:${bDef.accentColor}">${bDef.name}</strong>
        <span class="codex-enemy-tag">${bDef.tag}</span>
        <span class="codex-enemy-reward is-dao">+6 道韵</span>
      `;

      const summary = document.createElement('div');
      summary.className = 'codex-enemy-summary';
      renderRichText(summary, bDef.summary);

      const counter = document.createElement('div');
      counter.className = 'codex-enemy-counter';
      renderRichText(counter, `克制：${bDef.counterTip}`);

      content.append(top, summary, counter);
      card.append(portrait, content);
      bossGrid.appendChild(card);
    }

    wrap.append(enemyHeading, enemyGrid, bossHeading, bossGrid);
    body.appendChild(wrap);
  }

  private getFilteredSpirits() {
    return SPIRIT_DEFS.filter(
      (d) =>
        (this.activeRole === 'all' || d.role === this.activeRole) &&
        (this.activeSchool === 'all' || d.school === this.activeSchool)
    );
  }

  private ensureActiveSpiritVisible(): void {
    const visible = this.getFilteredSpirits();
    if (visible.length > 0 && !visible.some((d) => d.id === this.activeSpiritId)) {
      this.activeSpiritId = visible[0].id;
    }
  }

  private renderGlossaryTab(body: HTMLElement): void {
    const wrap = document.createElement('div');
    wrap.className = 'codex-glossary-scroll';

    // Section 1: 6 Modular 3-Tier Geometric Formations
    const geoHeading = document.createElement('div');
    geoHeading.className = 'codex-group-heading';
    geoHeading.innerHTML =
      '<h3>一、六大可拆拼几何阵法</h3><span>[小] 2~3枚即亮 · [大] 中期跃升 · [满] 圆满奇观</span>';

    const geoGrid = document.createElement('div');
    geoGrid.className = 'codex-tiered-grid';
    for (const gid of GEO_FORMATION_ORDER) {
      const def = GEO_FORMATION_DEFS[gid];
      const card = document.createElement('div');
      card.className = 'codex-syn-card';
      card.style.setProperty('--syn-accent', def.color);

      const top = document.createElement('div');
      top.className = 'codex-syn-top';
      const name = document.createElement('strong');
      name.textContent = def.name;
      name.style.color = def.color;
      const rule = document.createElement('span');
      rule.className = 'codex-syn-rule';
      rule.textContent = def.shortRule;
      top.append(name, rule);

      const rows = document.createElement('div');
      rows.className = 'codex-tier-rows';
      for (const t of def.tiers) {
        const row = document.createElement('div');
        row.className = 'codex-tier-row';
        const pip = document.createElement('span');
        pip.className = `geo-seal-pip tier-${t.tier} is-lit`;
        pip.textContent = t.badge;
        const txt = document.createElement('span');
        const titleStrong = document.createElement('strong');
        titleStrong.textContent = `${t.name} `;
        const condSpan = document.createElement('span');
        condSpan.className = 'codex-tier-cond';
        renderRichText(condSpan, `（${t.condition}）`);
        const sep = document.createTextNode('：');
        const detailSpan = document.createElement('span');
        renderRichText(detailSpan, t.detail);
        txt.append(titleStrong, condSpan, sep, detailSpan);
        row.append(pip, txt);
        rows.appendChild(row);
      }

      card.append(top, rows);
      geoGrid.appendChild(card);
    }

    // Section 2: 6 School + 4 Role Tiered Sets
    const setHeading = document.createElement('div');
    setHeading.className = 'codex-group-heading codex-group-heading-spaced';
    setHeading.innerHTML =
      '<h3>二、六大流派 & 四大职能阶梯套装</h3><span>跨环计件：Ⅰ/Ⅱ阶计 1 件 · Ⅲ阶计 2 件（②/③/④/⑤ 递增）</span>';

    const schoolSub = document.createElement('div');
    schoolSub.className = 'codex-sub-label';
    schoolSub.textContent = '六大流派套装';

    const schoolGrid = document.createElement('div');
    schoolGrid.className = 'codex-tiered-grid';
    for (const sid of SCHOOL_ORDER) {
      const def = SCHOOL_SET_DEFS[sid];
      schoolGrid.appendChild(this.createTraitSetCard(def.name, def.shortTag, def.color, def.tiers));
    }

    const roleSub = document.createElement('div');
    roleSub.className = 'codex-sub-label';
    roleSub.textContent = '四大职能套装（混搭自动触发）';

    const roleGrid = document.createElement('div');
    roleGrid.className = 'codex-tiered-grid';
    for (const rid of ROLE_ORDER) {
      const def = ROLE_SET_DEFS[rid];
      roleGrid.appendChild(this.createTraitSetCard(def.name, def.shortTag, def.color, def.tiers));
    }

    // Section 3: Cross-Ring Intersections (10 Dual-Ring + 6 Grand Conjunctions)
    const interHeading = document.createElement('div');
    interHeading.className = 'codex-group-heading codex-group-heading-spaced';
    interHeading.innerHTML =
      '<h3>三、跨环交会图谱</h3><span>逆向旋转触发 [快交] · 同向旋转触发 [锁轨] · 三环对齐绽放终极法术</span>';

    const twoSub = document.createElement('div');
    twoSub.className = 'codex-sub-label';
    twoSub.textContent = '10 组双环配对反应（100% 覆盖全部 20×20 组合）';

    const twoGrid = document.createElement('div');
    twoGrid.className = 'codex-synergy-grid';
    for (const rid of TWO_RING_REACTION_ORDER) {
      const def = TWO_RING_REACTIONS[rid];
      const card = document.createElement('div');
      card.className = 'codex-syn-card';
      card.style.setProperty('--syn-accent', def.color);

      const top = document.createElement('div');
      top.className = 'codex-syn-top';
      const name = document.createElement('strong');
      name.textContent = def.name;
      name.style.color = def.color;
      const rule = document.createElement('span');
      rule.className = 'codex-syn-rule';
      renderRichText(rule, def.pairRule);
      top.append(name, rule);

      const fastLine = document.createElement('div');
      fastLine.className = 'codex-syn-desc';
      renderRichText(fastLine, def.fastDesc);

      const lockLine = document.createElement('div');
      lockLine.className = 'codex-syn-desc';
      renderRichText(lockLine, def.lockDesc);

      card.append(top, fastLine, lockLine);
      twoGrid.appendChild(card);
    }

    const threeSub = document.createElement('div');
    threeSub.className = 'codex-sub-label';
    threeSub.textContent = '6 大三环终极法术（三环同径对齐触发）';

    const threeGrid = document.createElement('div');
    threeGrid.className = 'codex-synergy-grid';
    for (const cid of GRAND_CONJUNCTION_ORDER) {
      const def = GRAND_CONJUNCTIONS[cid];
      const card = document.createElement('div');
      card.className = 'codex-syn-card';
      card.style.setProperty('--syn-accent', def.color);

      const top = document.createElement('div');
      top.className = 'codex-syn-top';
      const name = document.createElement('strong');
      name.textContent = def.name;
      name.style.color = def.color;
      const rule = document.createElement('span');
      rule.className = 'codex-syn-rule';
      renderRichText(rule, def.rule);
      top.append(name, rule);

      const desc = document.createElement('div');
      desc.className = 'codex-syn-desc';
      renderRichText(desc, def.description);

      card.append(top, desc);
      threeGrid.appendChild(card);
    }

    // Section 4: Full Keyword Glossary
    const glossHeading = document.createElement('div');
    glossHeading.className = 'codex-group-heading codex-group-heading-spaced';
    glossHeading.innerHTML = '<h3>四、全词条说明百科</h3><span>所有彩色词条机制一句话看懂</span>';

    const glossGrid = document.createElement('div');
    glossGrid.className = 'codex-glossary-grid';
    for (const entry of GLOSSARY_ENTRIES) {
      const card = document.createElement('div');
      card.className = 'codex-glossary-card';

      const head = document.createElement('div');
      head.className = 'codex-glossary-head';
      renderRichText(head, `[${entry.keyword}]`);

      const desc = document.createElement('div');
      desc.className = 'codex-glossary-desc';
      renderRichText(desc, entry.desc);

      card.append(head, desc);
      glossGrid.appendChild(card);
    }

    wrap.append(
      geoHeading,
      geoGrid,
      setHeading,
      schoolSub,
      schoolGrid,
      roleSub,
      roleGrid,
      interHeading,
      twoSub,
      twoGrid,
      threeSub,
      threeGrid,
      glossHeading,
      glossGrid
    );
    body.appendChild(wrap);
  }

  private createTraitSetCard(
    name: string,
    shortTag: string,
    color: string,
    tiers: readonly { tier: 2 | 3 | 4 | 5; name: string; detail: string }[]
  ): HTMLElement {
    const card = document.createElement('div');
    card.className = 'codex-syn-card';
    card.style.setProperty('--syn-accent', color);

    const top = document.createElement('div');
    top.className = 'codex-syn-top';
    const title = document.createElement('strong');
    title.textContent = name;
    title.style.color = color;
    const tag = document.createElement('span');
    tag.className = 'codex-syn-rule';
    tag.textContent = shortTag;
    top.append(title, tag);

    const rows = document.createElement('div');
    rows.className = 'codex-tier-rows';
    for (const t of tiers) {
      const row = document.createElement('div');
      row.className = 'codex-tier-row';
      const bead = document.createElement('span');
      bead.className = 'trait-bead is-lit';
      bead.style.setProperty('--syn-color', color);
      bead.textContent = String(t.tier);
      const txt = document.createElement('span');
      const titleStrong = document.createElement('strong');
      titleStrong.textContent = `${t.name}：`;
      const detailSpan = document.createElement('span');
      renderRichText(detailSpan, t.detail);
      txt.append(titleStrong, detailSpan);
      row.append(bead, txt);
      rows.appendChild(row);
    }

    card.append(top, rows);
    return card;
  }
}
