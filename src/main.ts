import './styles/main.css';
import { AudioSynth } from './audio/synth.ts';
import { SPIRIT_MAP } from './data/spirits.ts';
import { CanvasRenderer, type DragVisualState } from './render/canvasRenderer.ts';
import { AuraArrayEngine } from './sim/engine.ts';
import type { SlotRef, SpiritInstance } from './types/game.ts';
import { HudController } from './ui/hud.ts';
import { initGameTooltip } from './ui/tooltip.ts';
import { TutorialOverlay } from './ui/tutorialOverlay.ts';

interface ActivePointerDrag {
  from: SlotRef;
  spirit: SpiritInstance;
  pointerType: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  dragging: boolean;
}

interface LockedBoardAttempt {
  from: SlotRef;
  startX: number;
  startY: number;
  toasted: boolean;
}

const TOUCH_DRAG_Y_OFFSET = 34;
const COMBAT_BOARD_LOCKED_MSG =
  '演阵中阵上器灵已锁定，可继续买商店、三合一与整理器灵囊';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  const audio = new AudioSynth();
  const engine = new AuraArrayEngine(audio);
  const renderer = new CanvasRenderer(canvas);
  initGameTooltip();

  let activeDrag: ActivePointerDrag | null = null;
  let lockedBoardAttempt: LockedBoardAttempt | null = null;
  let suppressClickUntil = 0;

  const hud = new HudController(engine, {
    onBenchPointerDown: (benchIndex, ev) => {
      if (ev.button !== 0) return;
      const ref: SlotRef = { kind: 'bench', index: benchIndex };
      if (!engine.canDragSlot(ref)) return;
      const sp = engine.getSlotContent(ref);
      if (!sp) return;
      activeDrag = {
        from: ref,
        spirit: sp,
        pointerType: ev.pointerType,
        startX: ev.clientX,
        startY: ev.clientY,
        currentX: ev.clientX,
        currentY: ev.clientY,
        dragging: false,
      };
    },
    onBenchClick: (benchIndex) => {
      if (performance.now() < suppressClickUntil) {
        return;
      }
      engine.selectOrMoveSlot({ kind: 'bench', index: benchIndex });
    },
    onBenchHover: (benchIndex) => {
      const next: SlotRef | null =
        benchIndex === null ? null : { kind: 'bench', index: benchIndex };
      if (!sameOptionalSlot(engine.state.hoveredSlot, next)) {
        engine.state.hoveredSlot = next;
        hud.syncInspectorOnly();
      }
    },
    onOverflowPointerDown: (overflowIndex, ev) => {
      if (ev.button !== 0) return;
      const ref: SlotRef = { kind: 'overflow', index: overflowIndex };
      if (!engine.canDragSlot(ref)) return;
      const sp = engine.getSlotContent(ref);
      if (!sp) return;
      activeDrag = {
        from: ref,
        spirit: sp,
        pointerType: ev.pointerType,
        startX: ev.clientX,
        startY: ev.clientY,
        currentX: ev.clientX,
        currentY: ev.clientY,
        dragging: false,
      };
    },
    onOverflowClick: (overflowIndex) => {
      if (performance.now() < suppressClickUntil) {
        return;
      }
      engine.selectOrMoveSlot({ kind: 'overflow', index: overflowIndex });
    },
    onOverflowHover: (overflowIndex) => {
      const next: SlotRef | null =
        overflowIndex === null ? null : { kind: 'overflow', index: overflowIndex };
      if (!sameOptionalSlot(engine.state.hoveredSlot, next)) {
        engine.state.hoveredSlot = next;
        hud.syncInspectorOnly();
      }
    },
  });

  const tutorialOverlay = new TutorialOverlay(engine, renderer, () => hud.sync());

  function sameOptionalSlot(a: SlotRef | null, b: SlotRef | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return engine.sameSlot(a, b);
  }

  // Canvas pointer interactions (click-select-then-click-slot, smooth drag-and-drop, AND combat Thunder Strike!)
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    if (engine.state.mode === 'title') return;

    const isTouch = ev.pointerType === 'touch';
    const world = renderer.clientToWorld(ev.clientX, ev.clientY);

    // Active combat skill: click anywhere on the battlefield when charged to call down 阵眼天雷!
    if (engine.state.mode === 'play' && engine.state.phase === 'combat') {
      if (engine.canCastThunderStrike()) {
        engine.castThunderStrike(world.x, world.y);
        hud.sync();
        return;
      }
    }

    const hit = renderer.hitTestRingSlot(engine.state, world.x, world.y, isTouch);
    if (!hit) {
      if (engine.state.selectedSlot) {
        engine.state.selectedSlot = null;
        engine.state.uiVersion += 1;
      }
      return;
    }

    const sp = engine.getSlotContent(hit);
    if (engine.canDragSlot(hit) && sp) {
      activeDrag = {
        from: hit,
        spirit: sp,
        pointerType: ev.pointerType,
        startX: ev.clientX,
        startY: ev.clientY,
        currentX: ev.clientX,
        currentY: ev.clientY,
        dragging: false,
      };
    } else if (
      engine.state.mode === 'play' &&
      engine.state.phase === 'combat' &&
      sp
    ) {
      // Track drag attempt on locked board spirit during combat to show a helpful toast
      lockedBoardAttempt = {
        from: hit,
        startX: ev.clientX,
        startY: ev.clientY,
        toasted: false,
      };
    } else {
      if (
        engine.state.mode === 'play' &&
        engine.state.phase === 'combat' &&
        engine.state.selectedSlot &&
        engine.state.selectedSlot.kind !== 'ring'
      ) {
        hud.showToast(COMBAT_BOARD_LOCKED_MSG, 'info');
      }
      engine.selectOrMoveSlot(hit);
    }
  });

  window.addEventListener('pointermove', (ev) => {
    if (engine.state.mode === 'title') return;
    const isTouch = ev.pointerType === 'touch';

    if (lockedBoardAttempt && !lockedBoardAttempt.toasted) {
      if (
        Math.hypot(
          ev.clientX - lockedBoardAttempt.startX,
          ev.clientY - lockedBoardAttempt.startY
        ) > 7
      ) {
        lockedBoardAttempt.toasted = true;
        hud.showToast(COMBAT_BOARD_LOCKED_MSG, 'info');
      }
    }

    if (activeDrag) {
      activeDrag.currentX = ev.clientX;
      activeDrag.currentY = ev.clientY;
      if (
        !activeDrag.dragging &&
        Math.hypot(ev.clientX - activeDrag.startX, ev.clientY - activeDrag.startY) > 7
      ) {
        activeDrag.dragging = true;
      }
      if (activeDrag.dragging) {
        const hoveringSell = hud.hitTestSellZone(ev.clientX, ev.clientY);
        hud.setDragSellState({
          spirit: activeDrag.spirit,
          from: activeDrag.from,
          hovering: hoveringSell,
        });
      }
    }

    const effectiveY =
      activeDrag?.dragging && activeDrag.pointerType === 'touch'
        ? ev.clientY - TOUCH_DRAG_Y_OFFSET
        : ev.clientY;
    const world = renderer.clientToWorld(ev.clientX, effectiveY);
    const hit = renderer.hitTestRingSlot(engine.state, world.x, world.y, isTouch);

    if (ev.target === canvas || activeDrag?.dragging) {
      if (!sameOptionalSlot(engine.state.hoveredSlot, hit)) {
        engine.state.hoveredSlot = hit;
        hud.syncInspectorOnly();
      }
      if (
        engine.state.mode === 'play' &&
        engine.state.phase === 'combat' &&
        engine.canCastThunderStrike()
      ) {
        canvas.style.cursor = 'crosshair';
      } else {
        canvas.style.cursor = hit
          ? engine.canEditFormation()
            ? 'grab'
            : 'pointer'
          : 'default';
      }
    }
  });

  window.addEventListener('pointerup', (ev) => {
    if (lockedBoardAttempt) {
      const attempt = lockedBoardAttempt;
      lockedBoardAttempt = null;
      if (!attempt.toasted) {
        engine.selectOrMoveSlot(attempt.from);
      }
    }

    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;

    const droppedInSellZone = drag.dragging && hud.hitTestSellZone(ev.clientX, ev.clientY);
    hud.setDragSellState(null);

    if (!drag.dragging) {
      // Treated as a clean click-select or click-move
      if (drag.from.kind === 'ring') {
        engine.selectOrMoveSlot(drag.from);
      }
      return;
    }

    suppressClickUntil = performance.now() + 90;

    // 1. TFT-style Drag-to-Sell drop zone check (highest priority when hovering sell overlay!)
    if (droppedInSellZone) {
      if (engine.canSellSlot(drag.from)) {
        const refund = engine.getSellRefund(drag.spirit);
        const name = SPIRIT_MAP[drag.spirit.defId].name;
        if (engine.sellSpiritAt(drag.from)) {
          hud.showToast(`已分解出售 ${name} · 返还 +${refund} 灵石`, 'sell');
        }
      } else if (engine.countAllSpirits() <= 1) {
        hud.showToast('至少需保留 1 枚器灵护阵，无法出售最后一枚', 'warn');
      } else {
        hud.showToast(COMBAT_BOARD_LOCKED_MSG, 'info');
      }
      engine.state.selectedSlot = null;
      hud.sync();
      return;
    }

    // 2. Check if dropped onto a bench slot or overflow slot (raw pointer coordinates)
    const elUnder = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
    const benchEl = elUnder?.closest<HTMLElement>('.bench-slot');
    if (benchEl && benchEl.dataset.benchIndex !== undefined) {
      const idx = Number(benchEl.dataset.benchIndex);
      if (!Number.isNaN(idx)) {
        engine.moveOrSwapSlots(drag.from, { kind: 'bench', index: idx });
        engine.state.selectedSlot = null;
        return;
      }
    }

    const overflowEl = elUnder?.closest<HTMLElement>('.overflow-slot');
    if (overflowEl && overflowEl.dataset.overflowIndex !== undefined) {
      const idx = Number(overflowEl.dataset.overflowIndex);
      if (!Number.isNaN(idx)) {
        engine.moveOrSwapSlots(drag.from, { kind: 'overflow', index: idx });
        engine.state.selectedSlot = null;
        return;
      }
    }

    // 3. Check if dropped onto a ring slot on the canvas (apply touch upward offset so drop matches ghost!)
    const isTouch = drag.pointerType === 'touch' || ev.pointerType === 'touch';
    const dropY = isTouch ? ev.clientY - TOUCH_DRAG_Y_OFFSET : ev.clientY;
    const world = renderer.clientToWorld(ev.clientX, dropY);
    const hit = renderer.hitTestRingSlot(engine.state, world.x, world.y, isTouch);
    if (hit) {
      if (engine.canEditFormation()) {
        engine.moveOrSwapSlots(drag.from, hit);
        engine.state.selectedSlot = null;
      } else if (engine.state.mode === 'play' && engine.state.phase === 'combat') {
        hud.showToast(COMBAT_BOARD_LOCKED_MSG, 'info');
      }
      return;
    }

    // Cancelled drop: clear drag cleanly
    engine.state.uiVersion += 1;
  });

  window.addEventListener('pointercancel', () => {
    lockedBoardAttempt = null;
    if (activeDrag) {
      activeDrag = null;
      hud.setDragSellState(null);
      engine.state.uiVersion += 1;
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    if (ev.key === 'Escape') {
      if (hud.handleEscape()) {
        return;
      }
      if (engine.state.selectedSlot) {
        engine.state.selectedSlot = null;
        engine.state.uiVersion += 1;
      }
      return;
    }
    if (engine.state.mode === 'title') return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      if (engine.state.mode === 'play' && engine.state.phase === 'prep') {
        engine.startWave();
      } else if (engine.state.mode === 'play' && engine.state.phase === 'combat') {
        engine.castThunderStrike();
      } else {
        engine.togglePause();
      }
      hud.sync();
    } else if (ev.key === 'p' || ev.key === 'P') {
      engine.togglePause();
      hud.sync();
    } else if (ev.key === '1') {
      if (engine.state.speedMultiplier !== 1) engine.toggleSpeed();
    } else if (ev.key === '2') {
      if (engine.state.speedMultiplier !== 2) engine.toggleSpeed();
    } else if (ev.key === 'm' || ev.key === 'M') {
      audio.toggleMute();
      engine.state.uiVersion += 1;
    }
  });

  // Resize observer for crisp HiDPI updates (including mobile portrait <-> landscape switches)
  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(canvas);
  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('orientationchange', () => {
    window.requestAnimationFrame(() => renderer.resize());
    window.setTimeout(() => renderer.resize(), 180);
  });

  // Main animation loop
  let prevTs = performance.now();
  function frame(ts: number): void {
    const dt = (ts - prevTs) / 1000;
    prevTs = ts;

    engine.step(dt);

    let dragVisual: DragVisualState | null = null;
    if (activeDrag?.dragging) {
      const visualY =
        activeDrag.pointerType === 'touch'
          ? activeDrag.currentY - TOUCH_DRAG_Y_OFFSET
          : activeDrag.currentY;
      const w = renderer.clientToWorld(activeDrag.currentX, visualY);
      dragVisual = {
        spirit: activeDrag.spirit,
        from: activeDrag.from,
        worldX: w.x,
        worldY: w.y,
      };
    }

    renderer.render(engine.state, dragVisual);
    hud.sync();
    tutorialOverlay.update(engine.state, Boolean(activeDrag?.dragging), hud.isModalOpen());
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
