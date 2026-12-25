import './styles/main.css';
import { AudioSynth } from './audio/synth.ts';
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

const TOUCH_DRAG_Y_OFFSET = 34;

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
  let suppressClickUntil = 0;

  const hud = new HudController(engine, {
    onBenchPointerDown: (benchIndex, ev) => {
      if (ev.button !== 0 || !engine.canEditFormation()) return;
      const sp = engine.state.bench[benchIndex];
      if (!sp) return;
      activeDrag = {
        from: { kind: 'bench', index: benchIndex },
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
      const next: SlotRef | null = benchIndex === null ? null : { kind: 'bench', index: benchIndex };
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
    if (engine.canEditFormation() && sp) {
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
    } else {
      engine.selectOrMoveSlot(hit);
    }
  });

  window.addEventListener('pointermove', (ev) => {
    if (engine.state.mode === 'title') return;
    const isTouch = ev.pointerType === 'touch';

    if (activeDrag) {
      activeDrag.currentX = ev.clientX;
      activeDrag.currentY = ev.clientY;
      if (!activeDrag.dragging && Math.hypot(ev.clientX - activeDrag.startX, ev.clientY - activeDrag.startY) > 7) {
        activeDrag.dragging = true;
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
      if (engine.state.mode === 'play' && engine.state.phase === 'combat' && engine.canCastThunderStrike()) {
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
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;

    if (!drag.dragging) {
      // Treated as a clean click-select or click-move
      if (drag.from.kind === 'ring') {
        engine.selectOrMoveSlot(drag.from);
      }
      return;
    }

    suppressClickUntil = performance.now() + 90;
    // Check if dropped onto a bench slot (raw finger point)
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

    // Check if dropped onto a ring slot on the canvas (apply touch upward offset so drop matches ghost!)
    const isTouch = drag.pointerType === 'touch' || ev.pointerType === 'touch';
    const dropY = isTouch ? ev.clientY - TOUCH_DRAG_Y_OFFSET : ev.clientY;
    const world = renderer.clientToWorld(ev.clientX, dropY);
    const hit = renderer.hitTestRingSlot(engine.state, world.x, world.y, isTouch);
    if (hit) {
      engine.moveOrSwapSlots(drag.from, hit);
      engine.state.selectedSlot = null;
      return;
    }

    // Cancelled drop: clear drag cleanly
    engine.state.uiVersion += 1;
  });

  window.addEventListener('pointercancel', () => {
    if (activeDrag) {
      activeDrag = null;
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

  // Resize observer for crisp HiDPI updates
  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(canvas);
  window.addEventListener('resize', () => renderer.resize());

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
