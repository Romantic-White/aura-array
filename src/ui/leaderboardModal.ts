import { RING_CONFIGS, TIER_NAMES, WORLD_RADIUS } from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import { ROLE_SET_DEFS, SCHOOL_SET_DEFS } from '../data/synergies.ts';
import {
  exportRunSharePoster,
  renderFormationSnapshotToCanvas,
} from '../render/sharePoster.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import {
  loadLeaderboard,
  sortLeaderboard,
  type LeaderboardRunEntry,
  type LeaderboardSortKey,
} from '../storage/leaderboard.ts';
import type { RingIndex } from '../types/game.ts';

const TAU = Math.PI * 2;
const SNAPSHOT_START_ANGLE = -Math.PI / 2;

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

export class LeaderboardModalController {
  private sortBy: LeaderboardSortKey = 'wave';
  private selectedId: string | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private readonly onClose: () => void;
  private readonly playClick: () => void;

  constructor(onClose: () => void, playClick: () => void) {
    this.onClose = onClose;
    this.playClick = playClick;
  }

  cleanup(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  focusEntry(entryId: string | null): void {
    this.selectedId = entryId;
  }

  renderInto(container: HTMLElement): void {
    this.cleanup();
    container.innerHTML = '';
    container.classList.add('modal-panel-codex', 'modal-panel-leaderboard');

    const rawEntries = loadLeaderboard();
    const sorted = sortLeaderboard(rawEntries, this.sortBy);

    // Compute canonical wave rank for medal/poster display
    const canonical = sortLeaderboard(rawEntries, 'wave');
    const canonicalRankMap = new Map<string, number>();
    canonical.forEach((e, idx) => canonicalRankMap.set(e.id, idx + 1));

    if (sorted.length > 0 && (!this.selectedId || !sorted.some((e) => e.id === this.selectedId))) {
      this.selectedId = sorted[0].id;
    }
    const selected = sorted.find((e) => e.id === this.selectedId) ?? sorted[0] ?? null;

    // Header bar
    const header = document.createElement('div');
    header.className = 'codex-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'codex-title-group';
    titleGroup.innerHTML = `
      <span class="codex-seal lb-seal" aria-hidden="true">榜</span>
      <div>
        <h2 class="codex-title">仙阵荣耀榜 · Top 50 复盘</h2>
        <div class="codex-sub">自动拓印每局终阵快照 · 支持历史阵型复盘与一键生成宣纸分享海报</div>
      </div>
    `;

    const sortBar = document.createElement('div');
    sortBar.className = 'codex-tabs';
    const sortOptions: Array<{ key: LeaderboardSortKey; label: string }> = [
      { key: 'wave', label: '按最高波次' },
      { key: 'kills', label: '按伏妖数' },
      { key: 'duration', label: '按耗时' },
      { key: 'date', label: '按日期' },
    ];
    for (const opt of sortOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `codex-tab-btn lb-sort-btn${this.sortBy === opt.key ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (this.sortBy === opt.key) return;
        this.playClick();
        this.sortBy = opt.key;
        this.renderInto(container);
      });
      sortBar.appendChild(btn);
    }

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.id = 'btn-lb-close-x';
    closeX.className = 'codex-close-x';
    closeX.textContent = '×';
    closeX.setAttribute('aria-label', '关闭仙阵榜');
    closeX.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    header.append(titleGroup, sortBar, closeX);

    // Body
    const body = document.createElement('div');
    body.className = 'codex-body';

    if (sorted.length === 0 || !selected) {
      const empty = document.createElement('div');
      empty.className = 'lb-empty-state';
      empty.innerHTML = `
        <div class="lb-empty-seal">榜</div>
        <h3>尚无入榜战绩</h3>
        <p>完成一局演阵（或提前结算）后，系统将自动在此保存您的历史阵型快照、波次排名与宣纸海报。</p>
      `;
      body.appendChild(empty);
    } else {
      const layout = document.createElement('div');
      layout.className = 'lb-layout';

      // Left column: Top 50 list
      const listCol = document.createElement('div');
      listCol.className = 'lb-list-col';

      sorted.forEach((entry, idx) => {
        const displayRank = idx + 1;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `lb-row${entry.id === selected.id ? ' is-active' : ''}`;
        row.dataset.runId = entry.id;

        const seal = document.createElement('span');
        seal.className = `lb-rank-seal${displayRank === 1 ? ' is-gold' : displayRank === 2 ? ' is-silver' : displayRank === 3 ? ' is-bronze' : ''}`;
        seal.textContent = `${displayRank}`;

        const info = document.createElement('div');
        info.className = 'lb-row-info';

        const topLine = document.createElement('div');
        topLine.className = 'lb-row-top';
        topLine.innerHTML = `
          <strong>第 ${entry.wave} 波</strong>
          <span class="lb-row-date">${formatShortDate(entry.timestamp)}</span>
        `;

        const subLine = document.createElement('div');
        subLine.className = 'lb-row-sub';
        subLine.textContent = `伏妖 ${entry.totalKills} · 耗时 ${formatDuration(entry.durationSec)} · +${entry.daoEarned} 道韵`;

        info.append(topLine, subLine);
        row.append(seal, info);

        row.addEventListener('click', () => {
          if (this.selectedId === entry.id) return;
          this.playClick();
          this.selectedId = entry.id;
          this.renderInto(container);
        });
        listCol.appendChild(row);
      });

      // Right column: Formation Replay Canvas + Synergies + Poster Export
      const replayCol = document.createElement('div');
      replayCol.className = 'lb-replay-col';
      const canonicalRank = canonicalRankMap.get(selected.id);
      this.renderReplayPane(replayCol, selected, canonicalRank);

      layout.append(listCol, replayCol);
      body.appendChild(layout);
    }

    // Footer
    const footer = document.createElement('div');
    footer.className = 'codex-footer';

    const hint = document.createElement('span');
    hint.className = 'codex-footer-hint';
    hint.textContent = `已收录 ${sorted.length} / 50 条本地历史战绩 · 悬停复盘阵图可查看每枚器灵详情`;

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.id = 'btn-lb-close';
    backBtn.className = 'icon-btn btn-confirm-safe';
    backBtn.textContent = '返回';
    backBtn.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    footer.append(hint, backBtn);
    container.append(header, body, footer);
  }

  private renderReplayPane(
    pane: HTMLElement,
    entry: LeaderboardRunEntry,
    rank?: number
  ): void {
    const topStrip = document.createElement('div');
    topStrip.className = 'lb-replay-head';
    topStrip.innerHTML = `
      <div class="lb-replay-metrics">
        <span class="lb-metric-pill is-wave">第 <strong>${entry.wave}</strong> 波${rank ? ` · 第 ${rank} 名` : ''}</span>
        <span class="lb-metric-pill">伏妖 <strong>${entry.totalKills}</strong></span>
        <span class="lb-metric-pill">耗时 <strong>${formatDuration(entry.durationSec)}</strong></span>
        <span class="lb-metric-pill is-gold">道韵 <strong>+${entry.daoEarned}</strong></span>
      </div>
    `;

    const posterBtn = document.createElement('button');
    posterBtn.type = 'button';
    posterBtn.id = 'btn-lb-export-poster';
    posterBtn.className = 'icon-btn lb-poster-btn';
    posterBtn.textContent = '保存战绩图';
    posterBtn.dataset.tip = '将本局终阵复盘导出为宣纸战绩图 (PNG)';
    posterBtn.addEventListener('click', () => {
      this.playClick();
      exportRunSharePoster(entry, rank);
    });
    topStrip.appendChild(posterBtn);

    // 1:1 Snapshot Canvas Preview + Hover Inspector
    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'lb-canvas-wrap';

    const canvas = document.createElement('canvas');
    canvas.className = 'lb-replay-canvas';
    canvas.id = 'lb-replay-canvas';

    const hoverTip = document.createElement('div');
    hoverTip.className = 'codex-hover-tip is-hidden';

    const cornerBadge = document.createElement('span');
    cornerBadge.className = 'codex-live-pill is-static';
    cornerBadge.textContent = `历史终阵复盘 · ${formatShortDate(entry.timestamp)}`;

    canvasWrap.append(canvas, cornerBadge, hoverTip);

    const redrawSnapshot = (): void => {
      const rect = canvasWrap.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderFormationSnapshotToCanvas(ctx, w, h, entry.rings);
      ctx.restore();
    };

    this.resizeObserver = new ResizeObserver(() => redrawSnapshot());
    this.resizeObserver.observe(canvasWrap);
    window.requestAnimationFrame(() => redrawSnapshot());

    // Hover hit-test matching renderFormationSnapshotToCanvas exact projection
    let lastKey = '';
    const hideTip = (): void => {
      lastKey = '';
      hoverTip.classList.add('is-hidden');
    };

    canvas.addEventListener('pointermove', (ev) => {
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const scale = (Math.min(w, h) * 0.455) / WORLD_RADIUS;
      const wx = (sx - cx) / scale;
      const wy = (sy - cy) / scale;

      let hit: { ring: RingIndex; slot: number; defId: keyof typeof SPIRIT_MAP; tier: 1 | 2 | 3 } | null = null;
      let bestDist = 30;
      for (const ring of entry.rings) {
        const ringRadius = WORLD_RADIUS * RING_CONFIGS[ring.index].radiusRatio;
        const count = ring.slots.length;
        for (let i = 0; i < count; i++) {
          const item = ring.slots[i];
          if (!item) continue;
          const angle = SNAPSHOT_START_ANGLE + (i / count) * TAU;
          const px = Math.cos(angle) * ringRadius;
          const py = Math.sin(angle) * ringRadius;
          const d = Math.hypot(wx - px, wy - py);
          if (d < bestDist) {
            bestDist = d;
            hit = { ring: ring.index, slot: i, defId: item.defId, tier: item.tier };
          }
        }
      }

      if (!hit) {
        hideTip();
        return;
      }

      const key = `${hit.ring}_${hit.slot}_${hit.defId}_${hit.tier}`;
      if (key !== lastKey) {
        lastKey = key;
        const def = SPIRIT_MAP[hit.defId];
        const sDef = SCHOOL_SET_DEFS[def.school];
        const rDef = ROLE_SET_DEFS[def.role];
        hoverTip.innerHTML = '';

        const head = document.createElement('div');
        head.className = 'codex-hover-head';
        const icon = document.createElement('img');
        icon.className = 'codex-hover-icon';
        icon.src = getSpiritIconDataUrl(hit.defId, hit.tier);
        icon.alt = def.name;

        const titles = document.createElement('div');
        titles.className = 'codex-hover-titles';
        titles.innerHTML = `
          <div class="codex-hover-name">${def.name} · ${TIER_NAMES[hit.tier]}</div>
          <div class="codex-hover-meta">${sDef.name}·${rDef.name} · ${RING_CONFIGS[hit.ring].name}</div>
        `;
        head.append(icon, titles);
        hoverTip.appendChild(head);
        hoverTip.classList.remove('is-hidden');
      }

      const tipW = hoverTip.offsetWidth || 210;
      const tipH = hoverTip.offsetHeight || 64;
      let left = sx + 14;
      let top = sy - tipH * 0.5;
      if (left + tipW + 10 > w) left = sx - tipW - 14;
      left = Math.max(8, Math.min(w - tipW - 8, left));
      top = Math.max(36, Math.min(h - tipH - 8, top));
      hoverTip.style.left = `${Math.round(left)}px`;
      hoverTip.style.top = `${Math.round(top)}px`;
    });
    canvas.addEventListener('pointerleave', hideTip);

    // Bottom tags: Active Geo / Traits / Passives
    const tagsBox = document.createElement('div');
    tagsBox.className = 'lb-meta-tags';

    const addGroup = (label: string, items: string[], cls: string) => {
      if (items.length === 0) return;
      const row = document.createElement('div');
      row.className = 'lb-tag-row';
      const title = document.createElement('span');
      title.className = 'lb-tag-label';
      title.textContent = label;
      row.appendChild(title);
      for (const txt of items) {
        const chip = document.createElement('span');
        chip.className = `lb-tag-chip ${cls}`;
        chip.textContent = txt;
        row.appendChild(chip);
      }
      tagsBox.appendChild(row);
    };

    addGroup('阵法', entry.activeGeoNames ?? [], 'is-geo');
    addGroup('套装', entry.activeTraitNames ?? [], 'is-trait');
    addGroup(
      '圣物',
      (entry.passives ?? []).map((p) => (p.stacks > 1 ? `${p.name} ×${p.stacks}` : p.name)),
      'is-passive'
    );

    if (tagsBox.children.length === 0) {
      const emptyTag = document.createElement('div');
      emptyTag.className = 'lb-tag-label';
      emptyTag.textContent = '本局未激活额外阵法或圣物印章。';
      tagsBox.appendChild(emptyTag);
    }

    pane.append(topStrip, canvasWrap, tagsBox);
  }
}
