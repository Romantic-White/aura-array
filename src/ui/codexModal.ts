import { AudioSynth } from '../audio/synth.ts';
import {
  ELEMENTAL_SYNERGY_KINDS,
  GEOMETRIC_SYNERGY_KINDS,
  GLOSSARY_ENTRIES,
  SPIRIT_CODEX_META,
  SYNERGY_CODEX_RICH_DESC,
} from '../data/codex.ts';
import { GALLERY_PRESETS } from '../data/gallery.ts';
import { CATEGORY_LABELS, RING_CONFIGS, TIER_NAMES } from '../data/palette.ts';
import {
  SPIRIT_DEFS,
  SPIRIT_MAP,
  getTierCooldownScale,
  getTierPowerScale,
} from '../data/spirits.ts';
import { SYNERGY_DEFS } from '../data/synergies.ts';
import { CanvasRenderer } from '../render/canvasRenderer.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import type { SpiritCategory, SpiritId, SpiritTier } from '../types/game.ts';
import { renderRichText } from './richText.ts';

export type CodexTabId = 'formations' | 'spirits' | 'glossary';

export class CodexModalController {
  private activeTab: CodexTabId = 'formations';
  private activePresetId: string = GALLERY_PRESETS[0].id;
  private activeSpiritId: SpiritId = SPIRIT_DEFS[0].id;
  private activeCategory: 'all' | SpiritCategory = 'all';
  private previewTargets = true;

  private previewEngine: AuraArrayEngine | null = null;
  private previewRenderer: CanvasRenderer | null = null;
  private previewRafId: number | null = null;
  private previewResizeObserver: ResizeObserver | null = null;
  private lastFrameTs = 0;

  private readonly onClose: () => void;
  private readonly playClick: () => void;

  constructor(onClose: () => void, playClick: () => void) {
    this.onClose = onClose;
    this.playClick = playClick;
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

    // Header bar: seal + title + 3 Tabs + Close X
    const header = document.createElement('div');
    header.className = 'codex-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'codex-title-group';
    titleGroup.innerHTML = `
      <span class="codex-seal" aria-hidden="true">典</span>
      <div>
        <h2 class="codex-title">器灵图鉴 · 阵道百科</h2>
        <div class="codex-sub">随时翻阅仙阵演武、十二器灵三阶成长与十重共鸣词条</div>
      </div>
    `;

    const tabBar = document.createElement('div');
    tabBar.className = 'codex-tabs';
    tabBar.setAttribute('role', 'tablist');

    const tabs: Array<{ id: CodexTabId; label: string }> = [
      { id: 'formations', label: '仙阵观摩' },
      { id: 'spirits', label: '器灵图鉴' },
      { id: 'glossary', label: '共鸣与词条' },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-tab-btn${this.activeTab === t.id ? ' is-active' : ''}`;
      btn.dataset.codexTab = t.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(this.activeTab === t.id));
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        if (this.activeTab === t.id) return;
        this.playClick();
        this.activeTab = t.id;
        this.renderInto(container);
      });
      tabBar.appendChild(btn);
    }

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.id = 'btn-codex-close-x';
    closeX.className = 'codex-close-x';
    closeX.textContent = '×';
    closeX.dataset.tip = '关闭图鉴 (Esc)';
    closeX.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    header.append(titleGroup, tabBar, closeX);

    // Body pane
    const body = document.createElement('div');
    body.className = 'codex-body';

    if (this.activeTab === 'formations') {
      this.renderFormationsTab(body, container);
    } else if (this.activeTab === 'spirits') {
      this.renderSpiritsTab(body, container);
    } else {
      this.renderGlossaryTab(body);
    }

    // Footer bar
    const footer = document.createElement('div');
    footer.className = 'codex-footer';

    const footHint = document.createElement('span');
    footHint.className = 'codex-footer-hint';
    footHint.textContent = '演阵中打开图鉴会自动暂停战局，关闭后无缝恢复。';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-codex-return';
    closeBtn.className = 'primary-cta cta-compact';
    closeBtn.textContent = '返回';
    closeBtn.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    footer.append(footHint, closeBtn);
    container.append(header, body, footer);
  }

  private renderFormationsTab(body: HTMLElement, modalRoot: HTMLElement): void {
    const layout = document.createElement('div');
    layout.className = 'codex-formations-layout';

    // Left preset list (6 iconic formations)
    const listCol = document.createElement('div');
    listCol.className = 'codex-preset-list';

    const activePreset =
      GALLERY_PRESETS.find((p) => p.id === this.activePresetId) ?? GALLERY_PRESETS[0];

    for (const preset of GALLERY_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-preset-card${preset.id === activePreset.id ? ' is-active' : ''}`;
      btn.dataset.presetId = preset.id;

      const name = document.createElement('div');
      name.className = 'codex-preset-name';
      name.textContent = preset.name;

      const sub = document.createElement('div');
      sub.className = 'codex-preset-sub';
      sub.textContent = preset.subtitle;

      btn.append(name, sub);
      btn.addEventListener('click', () => {
        if (this.activePresetId === preset.id) return;
        this.playClick();
        this.activePresetId = preset.id;
        this.renderInto(modalRoot);
      });
      listCol.appendChild(btn);
    }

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

    // Info + controls strip beneath canvas
    const infoBar = document.createElement('div');
    infoBar.className = 'codex-stage-info';

    const descBox = document.createElement('div');
    descBox.className = 'codex-stage-desc';
    const descTitle = document.createElement('div');
    descTitle.className = 'codex-stage-desc-title';
    descTitle.textContent = `${activePreset.name} · 阵型思路`;
    const descBody = document.createElement('div');
    descBody.className = 'codex-stage-desc-body';
    renderRichText(descBody, this.formatPresetRichDesc(activePreset.id, activePreset.description));
    descBox.append(descTitle, descBody);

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
    targetBtn.textContent = this.previewTargets ? '演武靶标：开' : '演武靶标：关（已静止）';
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
      targetBtn.textContent = this.previewTargets ? '演武靶标：开' : '演武靶标：关（已静止）';
      targetBtn.classList.toggle('is-on', this.previewTargets);
      livePill.textContent = this.previewTargets
        ? '实时旋转演武 · 悬停查器灵'
        : '已静止检视 · 悬停查器灵';
      livePill.classList.toggle('is-static', !this.previewTargets);
    });

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'icon-btn btn-accent-gold';
    exportBtn.textContent = '导出阵图 PNG';
    exportBtn.addEventListener('click', () => {
      this.playClick();
      if (this.previewEngine) {
        exportFormationPoster(this.previewEngine.state);
      }
    });

    actions.append(targetBtn, exportBtn);
    infoBar.append(descBox, actions);

    stageCol.append(canvasFrame, infoBar);
    layout.append(listCol, stageCol);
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

    // Render active synergy badges into synStrip
    this.populatePreviewSynergyStrip(synStrip, prevEngine);

    // Defer 1 tick until modal layout size is computed, then start smooth RAF loop
    this.previewRenderer = new CanvasRenderer(canvas);
    this.previewResizeObserver = new ResizeObserver(() => {
      this.previewRenderer?.resize();
    });
    this.previewResizeObserver.observe(canvasFrame);

    // Pointer hover & click inspection for every placed spirit in the preview array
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
        metaRow.textContent = `${CATEGORY_LABELS[def.category].name} · ${RING_CONFIGS[hit.ring].name} · 招募 ${def.cost} 灵石`;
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

      // Position card cleanly inside canvasFrame without clipping
      const frameRect = canvasFrame.getBoundingClientRect();
      const tipW = hoverTip.offsetWidth || 226;
      const tipH = hoverTip.offsetHeight || 96;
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
      this.activeCategory = 'all';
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

  private formatPresetRichDesc(id: string, fallback: string): string {
    switch (id) {
      case 'quadrant_frost_thunder':
        return '内环 {4/4} 激活 [四象方阵]，[玄冰光环] 配合 [紫霄雷印] 持续引爆 [冰雷交织] 链雷。';
      case 'hexagram_sword':
        return '中环 {6/6} 绽放 [六合星芒]，[青瓷飞剑] 配 [邻位提速] 触发满屏 [万剑归宗] 剑潮。';
      case 'taiji_flame':
        return '阴阳双核驱动 [阴阳合璧]，中环结 [三才三角] 护阵，[炽焰星轮] 配 [玄盾法印] 引燃 [流火护天]。';
      case 'fountain_meteor':
        return '内外顺转、中环逆转，高频触发 [三环交汇] 鎏金 [流星雨]，配 [聚灵三仪] 倍增 [共鸣] 爆发。';
      case 'flame_opposition':
        return '三环全对角布阵织出 {9} 重 [对角连携] [激光] 网，兼得 [四象方阵] 与宽幅 [月刃] 绞杀妖潮。';
      case 'grand_complete':
        return '{18} 枚 [三阶仙器] 满编终阵，[八卦周天] [六合星芒] [四象方阵] [阴阳合璧] 与 [冰雷交织] 齐开！';
      default:
        return fallback;
    }
  }

  private populatePreviewSynergyStrip(strip: HTMLElement, engine: AuraArrayEngine): void {
    const syn = engine.state.synergy;
    const activeNames: string[] = [];
    if (syn.baguaActive) activeNames.push('八卦周天');
    if (syn.hexagramActive) activeNames.push('六合星芒');
    if (syn.quadrants.length > 0) activeNames.push('四象方阵');
    if (syn.triads.length > 0) activeNames.push('三才三角');
    if (syn.oppositions.length > 0) activeNames.push('对角连携');
    if (syn.alignmentCount > 0) activeNames.push('三环交汇');
    if (syn.taijiActive) activeNames.push('阴阳合璧');
    if (syn.swordArrayActive) activeNames.push('万剑归宗');
    if (syn.frostThunderActive) activeNames.push('冰雷交织');
    if (syn.flameGuardActive) activeNames.push('流火护天');

    strip.innerHTML = '';
    for (const label of activeNames.slice(0, 6)) {
      const chip = document.createElement('span');
      chip.className = 'codex-stage-syn-pill';
      chip.textContent = label;
      strip.appendChild(chip);
    }
  }

  private renderSpiritsTab(body: HTMLElement, modalRoot: HTMLElement): void {
    const layout = document.createElement('div');
    layout.className = 'codex-spirits-layout';

    // Left column: category filter pills + 12 spirit cards
    const leftCol = document.createElement('div');
    leftCol.className = 'codex-spirit-list-col';

    const filters = document.createElement('div');
    filters.className = 'codex-cat-filters';
    const filterItems: Array<{ id: 'all' | SpiritCategory; label: string }> = [
      { id: 'all', label: '全部 (12)' },
      { id: 'attack', label: '攻伐 (4)' },
      { id: 'control', label: '控场 (4)' },
      { id: 'support', label: '护体 (4)' },
    ];
    for (const f of filterItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-filter-btn${this.activeCategory === f.id ? ' is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        if (this.activeCategory === f.id) return;
        this.playClick();
        this.activeCategory = f.id;
        const visible = SPIRIT_DEFS.filter(
          (d) => this.activeCategory === 'all' || d.category === this.activeCategory
        );
        if (!visible.some((d) => d.id === this.activeSpiritId) && visible[0]) {
          this.activeSpiritId = visible[0].id;
        }
        this.renderInto(modalRoot);
      });
      filters.appendChild(btn);
    }

    const listGrid = document.createElement('div');
    listGrid.className = 'codex-spirit-grid';

    const filtered = SPIRIT_DEFS.filter(
      (d) => this.activeCategory === 'all' || d.category === this.activeCategory
    );
    for (const def of filtered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `codex-spirit-tile${def.id === this.activeSpiritId ? ' is-active' : ''}`;
      card.dataset.spiritId = def.id;

      const img = document.createElement('img');
      img.src = getSpiritIconDataUrl(def.id, 1);
      img.alt = def.name;

      const info = document.createElement('div');
      info.className = 'codex-spirit-tile-info';
      info.innerHTML = `
        <div class="codex-spirit-tile-name">${def.name}</div>
        <div class="codex-spirit-tile-meta">
          <span style="color:${CATEGORY_LABELS[def.category].color}">${CATEGORY_LABELS[def.category].name === '护体增幅' ? '护体' : CATEGORY_LABELS[def.category].name}</span>
          <strong>◆ ${def.cost}</strong>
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

    leftCol.append(filters, listGrid);

    // Right column: complete 3-tier dossier for activeSpiritId
    const detailCol = document.createElement('div');
    detailCol.className = 'codex-spirit-detail';

    const def = SPIRIT_MAP[this.activeSpiritId] ?? SPIRIT_DEFS[0];
    const meta = SPIRIT_CODEX_META[def.id];
    const cat = CATEGORY_LABELS[def.category];
    const upg2Cost = Math.ceil(def.cost * 3.0);
    const upg3Cost = Math.ceil(def.cost * 6.5);

    // Hero block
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

    const catPill = document.createElement('span');
    catPill.className = 'codex-detail-cat';
    catPill.textContent = cat.name;
    catPill.style.color = cat.color;

    const costPill = document.createElement('span');
    costPill.className = 'codex-detail-cost';
    costPill.textContent = `招募 ◆ ${def.cost} 灵石`;

    nameRow.append(nameEl, catPill, costPill);

    const roleEl = document.createElement('div');
    roleEl.className = 'codex-detail-role';
    renderRichText(roleEl, `核心定位：${def.shortRole} · 射程 {${def.range}}`);

    const descEl = document.createElement('p');
    descEl.className = 'codex-detail-desc';
    renderRichText(descEl, def.description);

    heroText.append(nameRow, roleEl, descEl);
    hero.append(heroIcon, heroText);

    // 3-Tier Growth Side-by-Side Comparison Cards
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

      const tLabel = document.createElement('div');
      tLabel.className = 'codex-tier-title';
      tLabel.textContent = TIER_NAMES[t];

      tHead.append(tImg, tLabel);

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

    // Recommended Synergy Combos
    const comboBox = document.createElement('div');
    comboBox.className = 'codex-combo-box';
    const comboHeading = document.createElement('div');
    comboHeading.className = 'codex-section-label';
    comboHeading.textContent = '推荐搭配与共鸣思路';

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

  private renderGlossaryTab(body: HTMLElement): void {
    const wrap = document.createElement('div');
    wrap.className = 'codex-glossary-scroll';

    // Section 1: 10 Synergies grouped cleanly into Geometric (6) & Elemental (4)
    const synHeading = document.createElement('div');
    synHeading.className = 'codex-group-heading';
    synHeading.innerHTML = '<h3>十重共鸣速查</h3><span>几何阵位共鸣 ×6 · 元素流派共鸣 ×4</span>';

    const geoLabel = document.createElement('div');
    geoLabel.className = 'codex-sub-label';
    geoLabel.textContent = '几何阵型共鸣（看阵位排布）';

    const geoGrid = document.createElement('div');
    geoGrid.className = 'codex-synergy-grid';
    for (const kind of GEOMETRIC_SYNERGY_KINDS) {
      geoGrid.appendChild(this.createSynergyCard(kind));
    }

    const elemLabel = document.createElement('div');
    elemLabel.className = 'codex-sub-label';
    elemLabel.textContent = '元素流派共鸣（看器灵组合）';

    const elemGrid = document.createElement('div');
    elemGrid.className = 'codex-synergy-grid';
    for (const kind of ELEMENTAL_SYNERGY_KINDS) {
      elemGrid.appendChild(this.createSynergyCard(kind));
    }

    // Section 2: Full Keyword Glossary
    const glossHeading = document.createElement('div');
    glossHeading.className = 'codex-group-heading codex-group-heading-spaced';
    glossHeading.innerHTML = '<h3>全词条说明百科</h3><span>所有彩色词条机制一句话看懂</span>';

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

    wrap.append(synHeading, geoLabel, geoGrid, elemLabel, elemGrid, glossHeading, glossGrid);
    body.appendChild(wrap);
  }

  private createSynergyCard(kind: (typeof GEOMETRIC_SYNERGY_KINDS)[number]): HTMLElement {
    const def = SYNERGY_DEFS[kind];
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

    const desc = document.createElement('div');
    desc.className = 'codex-syn-desc';
    renderRichText(desc, SYNERGY_CODEX_RICH_DESC[kind]);

    card.append(top, desc);
    return card;
  }
}
