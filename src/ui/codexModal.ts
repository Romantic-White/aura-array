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
import { CanvasRenderer } from '../render/canvasRenderer.ts';
import { exportFormationPoster } from '../render/posterExporter.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import { AuraArrayEngine } from '../sim/engine.ts';
import type { RoleTrait, SchoolTrait, SpiritId, SpiritTier } from '../types/game.ts';
import { renderRichText } from './richText.ts';

export type CodexTabId = 'formations' | 'spirits' | 'glossary';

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

export class CodexModalController {
  private activeTab: CodexTabId = 'formations';
  private activePresetId: string = GALLERY_PRESETS[0].id;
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
        <div class="codex-sub">仙阵演武、二十器灵三阶成长、阶梯套装与跨环交会速查</div>
      </div>
    `;

    const tabBar = document.createElement('div');
    tabBar.className = 'codex-tabs';
    const tabs: Array<{ id: CodexTabId; label: string }> = [
      { id: 'formations', label: `仙阵观摩 (${GALLERY_PRESETS.length})` },
      { id: 'spirits', label: `器灵图鉴 (${SPIRIT_DEFS.length})` },
      { id: 'glossary', label: '套装 · 阵法 · 词条' },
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
    } else {
      this.renderGlossaryTab(body);
    }

    const footer = document.createElement('div');
    footer.className = 'codex-footer';

    const footHint = document.createElement('span');
    footHint.className = 'codex-footer-hint';
    footHint.textContent =
      this.activeTab === 'formations'
        ? '提示：关闭演武靶标可静止悬停查看每枚器灵双标签，点击可直跳档案；按 Esc 关闭图鉴'
        : this.activeTab === 'spirits'
          ? '提示：套装计件规则为 Ⅰ/Ⅱ阶计 1 件、Ⅲ阶仙器计 2 件；按职能或流派可组合筛选'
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

    // Left preset list (all 8 iconic formations)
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
    renderRichText(descBody, activePreset.description);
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

    this.populatePreviewSynergyStrip(synStrip, prevEngine);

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
    costPill.textContent = `招募 ◆ ${def.cost} 灵石`;

    nameRow.append(nameEl, schoolPill, rolePill, costPill);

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

    // Recommended Synergy Combos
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
        renderRichText(txt, `${t.name}（${t.condition}）：${t.detail}`);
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
      bead.textContent = TIER_CIRCLES[t.tier];
      const txt = document.createElement('span');
      renderRichText(txt, `${t.name}：${t.detail}`);
      row.append(bead, txt);
      rows.appendChild(row);
    }

    card.append(top, rows);
    return card;
  }
}
