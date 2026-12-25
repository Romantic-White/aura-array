import { SPIRIT_MAP } from '../data/spirits.ts';
import type { CanvasRenderer } from '../render/canvasRenderer.ts';
import { getSpiritIconDataUrl } from '../render/spiritGlyphs.ts';
import type { AuraArrayEngine } from '../sim/engine.ts';
import type { GameState, RingIndex, TutorialStep } from '../types/game.ts';

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
  cx: number;
  cy: number;
}

interface Point {
  x: number;
  y: number;
}

interface StepMeta {
  step: 1 | 2 | 3 | 4;
  badge: string;
  title: string;
  bodyHtml: string;
  showNext: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const STEP_COPY: Record<1 | 2 | 3 | 4, StepMeta> = {
  1: {
    step: 1,
    badge: '第 1 步 · 布阵落子',
    title: '把「青瓷飞剑」拖到金色圆圈',
    bodyHtml:
      '从下方亮框里的<strong>器灵囊</strong>拖动「青瓷飞剑」至阵环金色圆圈（或先点它再点圆圈）。<br/>与对面飞剑 <strong>180° 对称落子</strong>，立刻连出<strong>【对角连携】</strong>激光切妖！',
    showNext: false,
  },
  2: {
    step: 2,
    badge: '第 2 步 · 招募升阶',
    title: '用灵石招募新器灵入阵',
    bodyHtml:
      '点击下方亮框中的器灵卡片即可招募入囊。<br/>凑齐 <strong>3 枚同名器灵</strong>即可<strong>【三合一升阶】</strong>，阵纹光效与威力大幅进化！',
    showNext: true,
  },
  3: {
    step: 3,
    badge: '第 3 步 · 调控转向',
    title: '切换三环转向 · 寻三环交汇',
    bodyHtml:
      '点击左侧亮框按钮切换<strong>内环顺/逆时针</strong>。<br/>当内、中、外三环器灵转到同一直线，立刻爆发<strong>【三环交汇】</strong>鎏金流星齐射！',
    showNext: true,
  },
  4: {
    step: 4,
    badge: '第 4 步 · 开启演阵',
    title: '大阵已成 · 点击开启演阵',
    bodyHtml:
      '点击右下角亮框内的<strong>【开启演阵】</strong>放出首波墨妖，观赏你的几何法阵自动运转、联手退敌！',
    showNext: false,
  },
};

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
  }
  return el;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function quadPoint(p0: Point, cp: Point, p1: Point, t: number): Point {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p1.x,
    y: mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p1.y,
  };
}

function quadTangent(p0: Point, cp: Point, p1: Point, t: number): Point {
  return {
    x: 2 * (1 - t) * (cp.x - p0.x) + 2 * t * (p1.x - cp.x),
    y: 2 * (1 - t) * (cp.y - p0.y) + 2 * t * (p1.y - cp.y),
  };
}

function makeRectBox(rect: DOMRect, pad = 6, rx = 12): RectBox {
  const x = rect.left - pad;
  const y = rect.top - pad;
  const w = rect.width + pad * 2;
  const h = rect.height + pad * 2;
  return { x, y, w, h, rx, cx: x + w / 2, cy: y + h / 2 };
}

function buildCornerBracketPath(b: RectBox, len: number, inset = 0): string {
  const x0 = b.x - inset;
  const y0 = b.y - inset;
  const x1 = b.x + b.w + inset;
  const y1 = b.y + b.h + inset;
  const l = Math.min(len, b.w * 0.36, b.h * 0.36);
  return [
    `M ${x0} ${y0 + l} L ${x0} ${y0} L ${x0 + l} ${y0}`,
    `M ${x1 - l} ${y0} L ${x1} ${y0} L ${x1} ${y0 + l}`,
    `M ${x1} ${y1 - l} L ${x1} ${y1} L ${x1 - l} ${y1}`,
    `M ${x0 + l} ${y1} L ${x0} ${y1} L ${x0} ${y1 - l}`,
  ].join(' ');
}

function buildArrowHeadPoints(tip: Point, dx: number, dy: number, length = 22, halfWidth = 11): string {
  const mag = Math.hypot(dx, dy) || 1;
  const ux = dx / mag;
  const uy = dy / mag;
  const px = -uy;
  const py = ux;

  const baseX = tip.x - ux * length;
  const baseY = tip.y - uy * length;
  const notchX = tip.x - ux * (length * 0.78);
  const notchY = tip.y - uy * (length * 0.78);

  const leftX = baseX + px * halfWidth;
  const leftY = baseY + py * halfWidth;
  const rightX = baseX - px * halfWidth;
  const rightY = baseY - py * halfWidth;

  return `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${notchX.toFixed(1)},${notchY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`;
}

interface SpotlightSvgGroup {
  cutout: SVGRectElement;
  glow: SVGRectElement;
  border: SVGRectElement;
  brackets: SVGPathElement;
  tagWrap: SVGGElement;
  tagBg: SVGRectElement;
  tagText: SVGTextElement;
}

export class TutorialOverlay {
  private readonly engine: AuraArrayEngine;
  private readonly renderer: CanvasRenderer;
  private readonly onHudSync: () => void;

  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly scrimRect: SVGRectElement;
  private readonly maskBgRect: SVGRectElement;
  private readonly spotA: SpotlightSvgGroup;
  private readonly spotB: SpotlightSvgGroup;

  private readonly arrowGroup: SVGGElement;
  private readonly arrowGlowPath: SVGPathElement;
  private readonly arrowDashPath: SVGPathElement;
  private readonly arrowHeadPoly: SVGPolygonElement;

  private readonly rippleStartA: SVGCircleElement;
  private readonly rippleStartB: SVGCircleElement;
  private readonly rippleEndA: SVGCircleElement;
  private readonly rippleEndB: SVGCircleElement;

  private readonly demoLayer: HTMLDivElement;
  private readonly ghostEl: HTMLDivElement;
  private readonly ghostImg: HTMLImageElement;
  private readonly pointerEl: HTMLDivElement;

  private readonly calloutEl: HTMLElement;

  private renderedStep: TutorialStep = 0;
  private isVisible = false;
  private ghostDefKey = '';
  private stepStartMs = performance.now();

  constructor(engine: AuraArrayEngine, renderer: CanvasRenderer, onHudSync: () => void) {
    this.engine = engine;
    this.renderer = renderer;
    this.onHudSync = onHudSync;

    const existing = document.getElementById('tutorial-overlay');
    if (!existing) {
      throw new Error('Missing #tutorial-overlay element');
    }
    this.root = existing;
    this.root.innerHTML = '';

    // 1. Full-viewport SVG for dimmed spotlight cutouts, golden boxes, sweeping arrow & ripples
    this.svg = createSvgEl('svg', {
      class: 'tutorial-svg',
      'aria-hidden': 'true',
    });

    const defs = createSvgEl('defs');

    const grad = createSvgEl('linearGradient', {
      id: 'tut-arrow-grad',
      x1: '0%',
      y1: '100%',
      x2: '100%',
      y2: '0%',
    });
    grad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#d95338' }),
      createSvgEl('stop', { offset: '55%', 'stop-color': '#e8962e' }),
      createSvgEl('stop', { offset: '100%', 'stop-color': '#f5c249' })
    );
    defs.appendChild(grad);

    const glowFilter = createSvgEl('filter', {
      id: 'tut-soft-glow',
      x: '-25%',
      y: '-25%',
      width: '150%',
      height: '150%',
    });
    const blur = createSvgEl('feGaussianBlur', { stdDeviation: '3.2', result: 'blur' });
    const merge = createSvgEl('feMerge');
    merge.append(createSvgEl('feMergeNode', { in: 'blur' }), createSvgEl('feMergeNode', { in: 'SourceGraphic' }));
    glowFilter.append(blur, merge);
    defs.appendChild(glowFilter);

    const mask = createSvgEl('mask', { id: 'tut-spotlight-mask' });
    this.maskBgRect = createSvgEl('rect', { x: 0, y: 0, width: 1280, height: 800, fill: '#ffffff' });
    mask.appendChild(this.maskBgRect);
    defs.appendChild(mask);
    this.svg.appendChild(defs);

    this.scrimRect = createSvgEl('rect', {
      x: 0,
      y: 0,
      width: 1280,
      height: 800,
      fill: 'rgba(26, 20, 14, 0.42)',
      mask: 'url(#tut-spotlight-mask)',
    });
    this.svg.appendChild(this.scrimRect);

    this.spotA = this.createSpotlightGroup(mask);
    this.spotB = this.createSpotlightGroup(mask);

    // Sweeping curved dashed arrow
    this.arrowGroup = createSvgEl('g', { class: 'tutorial-arrow-group' });
    this.arrowGlowPath = createSvgEl('path', {
      fill: 'none',
      stroke: 'rgba(245, 194, 73, 0.38)',
      'stroke-width': 11,
      'stroke-linecap': 'round',
      filter: 'url(#tut-soft-glow)',
    });
    this.arrowDashPath = createSvgEl('path', {
      fill: 'none',
      stroke: 'url(#tut-arrow-grad)',
      'stroke-width': 4.8,
      'stroke-linecap': 'round',
      'stroke-dasharray': '14 9',
    });
    this.arrowHeadPoly = createSvgEl('polygon', {
      fill: '#d95338',
      stroke: '#fff8ec',
      'stroke-width': 1.8,
      'stroke-linejoin': 'round',
      filter: 'url(#tut-soft-glow)',
    });
    this.arrowGroup.append(this.arrowGlowPath, this.arrowDashPath, this.arrowHeadPoly);
    this.svg.appendChild(this.arrowGroup);

    // Click & drop expanding ripples
    this.rippleStartA = createSvgEl('circle', {
      fill: 'none',
      stroke: '#f5c249',
      'stroke-width': 3.2,
      opacity: 0,
    });
    this.rippleStartB = createSvgEl('circle', {
      fill: 'none',
      stroke: '#d95338',
      'stroke-width': 2.2,
      opacity: 0,
    });
    this.rippleEndA = createSvgEl('circle', {
      fill: 'none',
      stroke: '#f5c249',
      'stroke-width': 3.6,
      opacity: 0,
    });
    this.rippleEndB = createSvgEl('circle', {
      fill: 'none',
      stroke: '#d95338',
      'stroke-width': 2.4,
      opacity: 0,
    });
    this.svg.append(this.rippleStartA, this.rippleStartB, this.rippleEndA, this.rippleEndB);

    // 2. Animated Drag Ghost + Pointer Cursor Layer (pure visual, pointer-events: none)
    this.demoLayer = document.createElement('div');
    this.demoLayer.className = 'tutorial-demo-layer';

    this.ghostEl = document.createElement('div');
    this.ghostEl.className = 'tutorial-drag-ghost';
    this.ghostImg = document.createElement('img');
    this.ghostImg.alt = '';
    this.ghostImg.draggable = false;
    this.ghostEl.appendChild(this.ghostImg);

    this.pointerEl = document.createElement('div');
    this.pointerEl.className = 'tutorial-pointer';
    this.pointerEl.innerHTML = `
      <svg viewBox="0 0 36 42" width="34" height="40" aria-hidden="true">
        <defs>
          <filter id="tut-ptr-shadow" x="-30%" y="-20%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" flood-color="rgba(26,20,14,0.42)" />
          </filter>
        </defs>
        <path
          d="M 6 3 L 6 30 L 13 23.5 L 18 35.5 L 22.8 33.4 L 17.8 21.5 L 27.5 21.5 Z"
          fill="#fffdf8"
          stroke="#272523"
          stroke-width="2.4"
          stroke-linejoin="round"
          filter="url(#tut-ptr-shadow)"
        />
        <circle cx="9.5" cy="9.5" r="2.2" fill="#d95338" />
      </svg>
    `;

    this.demoLayer.append(this.ghostEl, this.pointerEl);

    // 3. Large Anchored Callout Banner (pointer-events: auto so buttons work)
    this.calloutEl = document.createElement('section');
    this.calloutEl.className = 'tutorial-callout';

    this.root.append(this.svg, this.demoLayer, this.calloutEl);
  }

  private createSpotlightGroup(mask: SVGMaskElement): SpotlightSvgGroup {
    const cutout = createSvgEl('rect', { x: 0, y: 0, width: 0, height: 0, rx: 12, fill: '#000000' });
    mask.appendChild(cutout);

    const glow = createSvgEl('rect', {
      fill: 'none',
      stroke: 'rgba(245, 194, 73, 0.55)',
      'stroke-width': 8,
      filter: 'url(#tut-soft-glow)',
      opacity: 0,
    });
    const border = createSvgEl('rect', {
      fill: 'none',
      stroke: '#f0b238',
      'stroke-width': 2.8,
      opacity: 0,
    });
    const brackets = createSvgEl('path', {
      fill: 'none',
      stroke: '#d95338',
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    });

    const tagWrap = createSvgEl('g', { opacity: 0 });
    const tagBg = createSvgEl('rect', {
      height: 24,
      rx: 12,
      fill: '#2b221a',
      stroke: '#f0b238',
      'stroke-width': 1.5,
    });
    const tagText = createSvgEl('text', {
      fill: '#fff9ee',
      'font-size': 12,
      'font-weight': 700,
      'font-family': '"PingFang SC", "Microsoft YaHei", sans-serif',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    tagWrap.append(tagBg, tagText);

    this.svg.append(glow, border, brackets, tagWrap);
    return { cutout, glow, border, brackets, tagWrap, tagBg, tagText };
  }

  private setSpotlight(
    group: SpotlightSvgGroup,
    box: RectBox | null,
    pulse: number,
    tag?: { label: string; position: 'top' | 'bottom' | 'right' }
  ): void {
    if (!box) {
      group.cutout.setAttribute('width', '0');
      group.cutout.setAttribute('height', '0');
      group.glow.setAttribute('opacity', '0');
      group.border.setAttribute('opacity', '0');
      group.brackets.setAttribute('opacity', '0');
      group.tagWrap.setAttribute('opacity', '0');
      return;
    }

    group.cutout.setAttribute('x', box.x.toFixed(1));
    group.cutout.setAttribute('y', box.y.toFixed(1));
    group.cutout.setAttribute('width', box.w.toFixed(1));
    group.cutout.setAttribute('height', box.h.toFixed(1));
    group.cutout.setAttribute('rx', box.rx.toFixed(1));

    group.glow.setAttribute('x', box.x.toFixed(1));
    group.glow.setAttribute('y', box.y.toFixed(1));
    group.glow.setAttribute('width', box.w.toFixed(1));
    group.glow.setAttribute('height', box.h.toFixed(1));
    group.glow.setAttribute('rx', box.rx.toFixed(1));
    group.glow.setAttribute('opacity', (0.45 + pulse * 0.4).toFixed(3));

    group.border.setAttribute('x', box.x.toFixed(1));
    group.border.setAttribute('y', box.y.toFixed(1));
    group.border.setAttribute('width', box.w.toFixed(1));
    group.border.setAttribute('height', box.h.toFixed(1));
    group.border.setAttribute('rx', box.rx.toFixed(1));
    group.border.setAttribute('opacity', '1');

    const expand = 3 + pulse * 4.5;
    group.brackets.setAttribute('d', buildCornerBracketPath(box, 16, expand));
    group.brackets.setAttribute('opacity', '1');

    if (tag) {
      const approxW = Math.max(92, tag.label.length * 13 + 24);
      let tx: number;
      let ty: number;
      if (tag.position === 'right') {
        tx = clamp(box.x + box.w + approxW / 2 + 14, approxW / 2 + 10, window.innerWidth - approxW / 2 - 10);
        ty = clamp(box.cy, 20, window.innerHeight - 18);
      } else {
        tx = clamp(box.cx, approxW / 2 + 10, window.innerWidth - approxW / 2 - 10);
        ty =
          tag.position === 'top'
            ? Math.max(20, box.y - 20)
            : Math.min(window.innerHeight - 18, box.y + box.h + 22);
      }

      group.tagBg.setAttribute('x', (tx - approxW / 2).toFixed(1));
      group.tagBg.setAttribute('y', (ty - 12).toFixed(1));
      group.tagBg.setAttribute('width', approxW.toFixed(1));
      group.tagText.setAttribute('x', tx.toFixed(1));
      group.tagText.setAttribute('y', ty.toFixed(1));
      group.tagText.textContent = tag.label;
      group.tagWrap.setAttribute('opacity', '1');
    } else {
      group.tagWrap.setAttribute('opacity', '0');
    }
  }

  private renderCalloutDom(step: 1 | 2 | 3 | 4): void {
    const info = STEP_COPY[step];
    this.calloutEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'tutorial-callout-top';

    const stepGroup = document.createElement('div');
    stepGroup.className = 'tutorial-step-group';

    const badge = document.createElement('span');
    badge.className = 'tutorial-step-pill';
    badge.textContent = `${step} / 4`;

    const tag = document.createElement('span');
    tag.className = 'tutorial-step-label';
    tag.textContent = info.badge;

    const dots = document.createElement('span');
    dots.className = 'tutorial-dots';
    for (let i = 1; i <= 4; i++) {
      const dot = document.createElement('i');
      dot.className = `tutorial-dot${i === step ? ' is-current' : i < step ? ' is-done' : ''}`;
      dots.appendChild(dot);
    }
    stepGroup.append(badge, tag);

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'tutorial-skip-btn';
    skipBtn.textContent = '跳过引导';
    skipBtn.addEventListener('click', () => {
      this.engine.skipTutorial();
      this.onHudSync();
    });

    topRow.append(stepGroup, skipBtn);

    const title = document.createElement('h3');
    title.className = 'tutorial-callout-title';
    title.textContent = info.title;

    const body = document.createElement('p');
    body.className = 'tutorial-callout-body';
    body.innerHTML = info.bodyHtml;

    const footer = document.createElement('div');
    footer.className = 'tutorial-callout-footer';
    footer.appendChild(dots);

    if (info.showNext) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'tutorial-next-btn';
      nextBtn.textContent = '下一步 →';
      nextBtn.addEventListener('click', () => {
        this.engine.advanceTutorialStep();
        this.onHudSync();
      });
      footer.appendChild(nextBtn);
    } else {
      const hint = document.createElement('span');
      hint.className = 'tutorial-action-hint';
      hint.textContent = step === 1 ? '直接拖动或点击即可继续' : '点击亮框按钮即开始演阵';
      footer.appendChild(hint);
    }

    this.calloutEl.append(topRow, title, body, footer);
  }

  private positionCallout(left: number, top: number): DOMRect {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = this.calloutEl.offsetWidth || 384;
    const h = this.calloutEl.offsetHeight || 168;
    const clampedLeft = clamp(left, 16, Math.max(16, vw - w - 16));
    const clampedTop = clamp(top, 64, Math.max(64, vh - h - 16));
    this.calloutEl.style.left = `${Math.round(clampedLeft)}px`;
    this.calloutEl.style.top = `${Math.round(clampedTop)}px`;
    return new DOMRect(clampedLeft, clampedTop, w, h);
  }

  private setArrow(p0: Point, cp: Point, p1: Point, nowSec: number): void {
    const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} Q ${cp.x.toFixed(1)} ${cp.y.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    this.arrowGlowPath.setAttribute('d', d);
    this.arrowDashPath.setAttribute('d', d);
    this.arrowDashPath.setAttribute('stroke-dashoffset', (-nowSec * 52).toFixed(1));

    const tan = quadTangent(p0, cp, p1, 0.98);
    this.arrowHeadPoly.setAttribute('points', buildArrowHeadPoints(p1, tan.x, tan.y, 22, 11.5));
    this.arrowGroup.setAttribute('opacity', '1');
  }

  private hideArrow(): void {
    this.arrowGroup.setAttribute('opacity', '0');
  }

  private setRipple(
    el: SVGCircleElement,
    cx: number,
    cy: number,
    progress: number,
    minR: number,
    maxR: number
  ): void {
    if (progress <= 0 || progress >= 1) {
      el.setAttribute('opacity', '0');
      return;
    }
    const eased = 1 - Math.pow(1 - progress, 2);
    const r = minR + (maxR - minR) * eased;
    const alpha = Math.max(0, (1 - progress) * 0.92);
    el.setAttribute('cx', cx.toFixed(1));
    el.setAttribute('cy', cy.toFixed(1));
    el.setAttribute('r', r.toFixed(1));
    el.setAttribute('opacity', alpha.toFixed(3));
  }

  private hideAllRipples(): void {
    this.rippleStartA.setAttribute('opacity', '0');
    this.rippleStartB.setAttribute('opacity', '0');
    this.rippleEndA.setAttribute('opacity', '0');
    this.rippleEndB.setAttribute('opacity', '0');
  }

  update(state: GameState, isUserDragging: boolean, modalOpen: boolean): void {
    const step: TutorialStep =
      state.mode === 'play' && state.phase === 'prep' && !modalOpen ? state.tutorialStep : 0;

    if (step === 0) {
      if (this.isVisible) {
        this.isVisible = false;
        this.renderedStep = 0;
        this.root.classList.add('is-hidden');
      }
      return;
    }

    if (!this.isVisible) {
      this.isVisible = true;
      this.root.classList.remove('is-hidden');
    }

    if (this.renderedStep !== step) {
      this.renderedStep = step;
      this.stepStartMs = performance.now();
      this.renderCalloutDom(step);
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    this.maskBgRect.setAttribute('width', String(vw));
    this.maskBgRect.setAttribute('height', String(vh));
    this.scrimRect.setAttribute('width', String(vw));
    this.scrimRect.setAttribute('height', String(vh));

    const nowMs = performance.now();
    const nowSec = nowMs / 1000;
    const elapsedSec = (nowMs - this.stepStartMs) / 1000;
    const pulse = 0.5 + Math.sin(nowSec * 4.2) * 0.5;

    this.hideAllRipples();

    if (step === 1) {
      this.updateStep1Drag(state, isUserDragging, nowSec, elapsedSec, pulse);
    } else if (step === 2) {
      this.updateStep2Shop(nowSec, elapsedSec, pulse);
    } else if (step === 3) {
      this.updateStep3RingDir(nowSec, elapsedSec, pulse);
    } else if (step === 4) {
      this.updateStep4StartWave(nowSec, elapsedSec, pulse);
    }
  }

  private updateStep1Drag(
    state: GameState,
    isUserDragging: boolean,
    nowSec: number,
    elapsedSec: number,
    pulse: number
  ): void {
    const vw = window.innerWidth;

    // Locate starter spirit tile in bench (default index 0, fallback to first occupied bench slot)
    let benchIdx = state.bench.findIndex((sp) => sp !== null);
    if (benchIdx < 0) benchIdx = 0;
    const benchSpirit = state.bench[benchIdx];
    const benchSlotEl = document.querySelector<HTMLElement>(
      `#bench-slots .bench-slot[data-bench-index="${benchIdx}"]`
    );

    // Locate inner-ring opposite target slot (ring 0 slot 2, fallback to first empty inner slot)
    let targetRing: RingIndex = 0;
    let targetSlot = 2;
    if (state.rings[0].slots[2] !== null) {
      const openIdx = state.rings[0].slots.findIndex((s) => s === null);
      if (openIdx >= 0) targetSlot = openIdx;
    }

    const slotScreen = this.renderer.getRingSlotClientCenter(state, targetRing, targetSlot);
    const dstRadius = Math.max(32, slotScreen.radius + 8);
    const dstBox: RectBox = {
      x: slotScreen.x - dstRadius,
      y: slotScreen.y - dstRadius,
      w: dstRadius * 2,
      h: dstRadius * 2,
      rx: dstRadius,
      cx: slotScreen.x,
      cy: slotScreen.y,
    };

    const srcBox = benchSlotEl ? makeRectBox(benchSlotEl.getBoundingClientRect(), 6, 12) : null;

    this.setSpotlight(this.spotA, srcBox, pulse, {
      label: '◀ ① 按住拖动（或点击）',
      position: 'right',
    });
    this.setSpotlight(this.spotB, dstBox, pulse, {
      label: '② 放到此金色圆圈',
      position: 'bottom',
    });

    // Position large callout banner cleanly to the center-right of the orbital array
    const calloutW = this.calloutEl.offsetWidth || 384;
    const calloutH = this.calloutEl.offsetHeight || 176;
    const desiredLeft = Math.min(vw - calloutW - 22, Math.max(dstBox.cx + 180, vw * 0.655));
    const desiredTop = clamp(dstBox.cy - calloutH * 0.85, 76, window.innerHeight - 155 - calloutH);
    this.positionCallout(desiredLeft, desiredTop);

    if (!srcBox) {
      this.hideArrow();
      this.demoLayer.style.opacity = '0';
      return;
    }

    // Sweeping curved dashed arrow from top edge of starter tile -> bottom-left edge of golden target slot
    const startPt: Point = { x: srcBox.cx - 2, y: srcBox.y - 6 };
    const endPt: Point = {
      x: dstBox.cx - dstRadius * 0.72,
      y: dstBox.cy + dstRadius * 0.66,
    };
    const ctrlPt: Point = {
      x: Math.min(startPt.x, endPt.x) - 64,
      y: (startPt.y + endPt.y) * 0.52,
    };

    this.setArrow(startPt, ctrlPt, endPt, nowSec);

    // Update ghost spirit icon once per spirit def/tier
    const ghostDefId = benchSpirit?.defId ?? 'celadon_sword';
    const ghostTier = benchSpirit?.tier ?? 1;
    const ghostKey = `${ghostDefId}:${ghostTier}`;
    if (this.ghostDefKey !== ghostKey) {
      this.ghostDefKey = ghostKey;
      this.ghostImg.src = getSpiritIconDataUrl(ghostDefId, ghostTier);
      this.ghostImg.alt = SPIRIT_MAP[ghostDefId].name;
    }

    // Fade down the demo hand slightly while the user is actively dragging their real cursor
    this.demoLayer.style.opacity = isUserDragging ? '0.14' : '1';

    // Continuous 2.8s drag loop along the exact curve from tile center -> slot center
    const p0: Point = { x: srcBox.cx, y: srcBox.cy };
    const p1: Point = { x: dstBox.cx, y: dstBox.cy };
    const cp: Point = {
      x: Math.min(p0.x, p1.x) - 68,
      y: (p0.y + p1.y) * 0.52,
    };

    const cycle = (elapsedSec % 2.8) / 2.8;
    let cursorPt: Point = p0;
    let ptrScale = 1;
    let ptrOpacity = 1;
    let ghostOpacity = 0;
    let ghostScale = 1;

    if (cycle < 0.14) {
      // Approach and press down on starter tile
      const k = cycle / 0.14;
      const press = k > 0.42 ? (k - 0.42) / 0.58 : 0;
      cursorPt = {
        x: p0.x + (1 - Math.min(1, k * 2.1)) * 20,
        y: p0.y + (1 - Math.min(1, k * 2.1)) * 18,
      };
      ptrScale = 1 - press * 0.16;
      ghostOpacity = press * 0.94;
      ghostScale = 0.86 + press * 0.16;
      if (press > 0) {
        this.setRipple(this.rippleStartA, p0.x, p0.y, press, 14, 48);
        this.setRipple(this.rippleStartB, p0.x, p0.y, Math.max(0, press - 0.2), 10, 34);
      }
    } else if (cycle < 0.74) {
      // Smooth glide along curved path carrying translucent ghost of 青瓷飞剑
      const k = easeInOutCubic((cycle - 0.14) / 0.6);
      cursorPt = quadPoint(p0, cp, p1, k);
      ptrScale = 0.86;
      ghostOpacity = 0.94;
      ghostScale = 1.05;
    } else if (cycle < 0.91) {
      // Release onto target ring slot with golden burst ripple
      const k = (cycle - 0.74) / 0.17;
      cursorPt = { x: p1.x + k * 8, y: p1.y + k * 8 };
      ptrScale = 0.86 + Math.min(1, k * 2) * 0.14;
      ptrOpacity = 1 - Math.max(0, (k - 0.45) / 0.55);
      ghostOpacity = Math.max(0, (1 - k * 1.35) * 0.88);
      ghostScale = 1.05 + k * 0.22;
      this.setRipple(this.rippleEndA, p1.x, p1.y, k, 18, 64);
      this.setRipple(this.rippleEndB, p1.x, p1.y, Math.max(0, k - 0.16) / 0.84, 12, 46);
    } else {
      // Brief clean pause before looping
      const k = (cycle - 0.91) / 0.09;
      cursorPt = { x: p0.x + 20, y: p0.y + 18 };
      ptrOpacity = k > 0.45 ? (k - 0.45) / 0.55 : 0;
      ghostOpacity = 0;
    }

    this.ghostEl.style.opacity = ghostOpacity.toFixed(3);
    this.ghostEl.style.transform = `translate3d(${(cursorPt.x - 26).toFixed(1)}px, ${(cursorPt.y - 26).toFixed(1)}px, 0) scale(${ghostScale.toFixed(3)})`;

    this.pointerEl.style.opacity = ptrOpacity.toFixed(3);
    this.pointerEl.style.transform = `translate3d(${(cursorPt.x - 6).toFixed(1)}px, ${(cursorPt.y - 4).toFixed(1)}px, 0) scale(${ptrScale.toFixed(3)})`;
  }

  private updateSingleTargetClickStep(
    targetEl: HTMLElement | null,
    tag: { label: string; position: 'top' | 'bottom' | 'right' } | undefined,
    calloutPlacement: 'above-left' | 'right' | 'above-right',
    nowSec: number,
    elapsedSec: number,
    pulse: number
  ): void {
    this.ghostEl.style.opacity = '0';
    this.setSpotlight(this.spotB, null, pulse);

    if (!targetEl) {
      this.setSpotlight(this.spotA, null, pulse);
      this.hideArrow();
      this.demoLayer.style.opacity = '0';
      return;
    }

    const box = makeRectBox(targetEl.getBoundingClientRect(), 6, 12);
    this.setSpotlight(this.spotA, box, pulse, tag);

    const calloutW = this.calloutEl.offsetWidth || 384;
    const calloutH = this.calloutEl.offsetHeight || 168;
    let calloutRect: DOMRect;

    if (calloutPlacement === 'above-left') {
      calloutRect = this.positionCallout(Math.max(24, box.x), box.y - calloutH - 86);
    } else if (calloutPlacement === 'right') {
      calloutRect = this.positionCallout(box.x + box.w + 84, box.y - 10);
    } else {
      calloutRect = this.positionCallout(box.x + box.w - calloutW, box.y - calloutH - 88);
    }

    // Sweeping arrow from callout edge straight to spotlight box
    let p0: Point;
    let p1: Point;
    let cp: Point;
    if (calloutPlacement === 'right') {
      p0 = { x: calloutRect.left - 8, y: calloutRect.top + calloutRect.height * 0.42 };
      p1 = { x: box.x + box.w + 8, y: box.cy };
      cp = { x: (p0.x + p1.x) * 0.5, y: Math.min(p0.y, p1.y) - 24 };
    } else {
      p0 = {
        x: clamp(box.cx + (calloutPlacement === 'above-left' ? 46 : -44), calloutRect.left + 44, calloutRect.right - 44),
        y: calloutRect.bottom + 8,
      };
      p1 = { x: box.cx, y: box.y - 10 };
      cp = {
        x: (p0.x + p1.x) * 0.5 + (calloutPlacement === 'above-left' ? 24 : -24),
        y: (p0.y + p1.y) * 0.5,
      };
    }
    this.setArrow(p0, cp, p1, nowSec);

    // Looping mouse-click cursor + expanding click ripples right on the target button
    this.demoLayer.style.opacity = '1';
    const cycle = (elapsedSec % 1.65) / 1.65;
    const clickX = box.cx + Math.min(18, box.w * 0.14);
    const clickY = box.cy + 4;
    let ptrX = clickX;
    let ptrY = clickY;
    let ptrScale = 1;

    if (cycle < 0.25) {
      const k = easeInOutCubic(cycle / 0.25);
      ptrX = clickX + (1 - k) * 20;
      ptrY = clickY + (1 - k) * 18;
      ptrScale = 1;
    } else if (cycle < 0.45) {
      const k = (cycle - 0.25) / 0.2;
      ptrScale = 1 - Math.sin(k * Math.PI) * 0.2;
      this.setRipple(this.rippleStartA, clickX, clickY, k, 8, 42);
    } else if (cycle < 0.85) {
      const k = (cycle - 0.45) / 0.4;
      ptrScale = 1;
      this.setRipple(this.rippleStartA, clickX, clickY, 0.5 + k * 0.5, 8, 46);
      this.setRipple(this.rippleStartB, clickX, clickY, k, 6, 36);
    } else {
      const k = (cycle - 0.85) / 0.15;
      ptrX = clickX + k * 20;
      ptrY = clickY + k * 18;
      ptrScale = 1;
    }

    this.pointerEl.style.opacity = '1';
    this.pointerEl.style.transform = `translate3d(${(ptrX - 6).toFixed(1)}px, ${(ptrY - 4).toFixed(1)}px, 0) scale(${ptrScale.toFixed(3)})`;
  }

  private updateStep2Shop(nowSec: number, elapsedSec: number, pulse: number): void {
    const target =
      document.querySelector<HTMLElement>('#shop-offers .shop-card:not(:disabled)') ??
      document.querySelector<HTMLElement>('#shop-offers .shop-card');
    this.updateSingleTargetClickStep(target, undefined, 'above-left', nowSec, elapsedSec, pulse);
  }

  private updateStep3RingDir(nowSec: number, elapsedSec: number, pulse: number): void {
    const target = document.querySelector<HTMLElement>('#ring-dir-controls .ring-dir-btn');
    this.updateSingleTargetClickStep(target, undefined, 'right', nowSec, elapsedSec, pulse);
  }

  private updateStep4StartWave(nowSec: number, elapsedSec: number, pulse: number): void {
    const target = document.getElementById('btn-start-wave');
    this.updateSingleTargetClickStep(target, undefined, 'above-right', nowSec, elapsedSec, pulse);
  }
}
