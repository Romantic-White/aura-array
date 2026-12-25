import { CORE_RADIUS, PALETTE, TIER_NUMERALS, WORLD_RADIUS } from '../data/palette.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import { TAU, getRingRadius, getSlotPosition } from '../sim/synergy.ts';
import type {
  EnemyEntity,
  GameState,
  ProjectileEntity,
  RingIndex,
  SlotRef,
  SpiritInstance,
} from '../types/game.ts';
import { getPaperTextureTile } from './paperTexture.ts';
import { drawSpiritGlyph } from './spiritGlyphs.ts';

export interface DragVisualState {
  spirit: SpiritInstance;
  from: SlotRef;
  worldX: number;
  worldY: number;
}

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private paperPattern: CanvasPattern | null = null;

  private cssWidth = 800;
  private cssHeight = 600;
  private dpr = 1;
  private centerX = 400;
  private centerY = 300;
  private worldScale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas2D context unavailable');
    }
    this.ctx = ctx;
    const tile = getPaperTextureTile();
    this.paperPattern = this.ctx.createPattern(tile, 'repeat');
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(320, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    if (w !== this.cssWidth || h !== this.cssHeight || dpr !== this.dpr) {
      this.cssWidth = w;
      this.cssHeight = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }

    this.centerX = this.cssWidth / 2;
    this.centerY = this.cssHeight / 2;
    const minSide = Math.min(this.cssWidth, this.cssHeight);
    this.worldScale = (minSide * 0.436) / WORLD_RADIUS;
  }

  clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.centerX) / this.worldScale,
      y: (sy - this.centerY) / this.worldScale,
    };
  }

  hitTestRingSlot(state: GameState, worldX: number, worldY: number): SlotRef | null {
    const hitRadius = 29;
    let best: SlotRef | null = null;
    let bestDist = hitRadius;

    for (const ring of state.rings) {
      for (let i = 0; i < ring.slots.length; i++) {
        const pos = getSlotPosition(ring, i);
        const d = Math.hypot(worldX - pos.x, worldY - pos.y);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: 'ring', ring: ring.index, slot: i };
        }
      }
    }
    return best;
  }

  render(state: GameState, dragVisual: DragVisualState | null): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Cached Xuan-paper tiled background
    this.drawPaperBackground(ctx);

    // 2. Transform into centered world space
    ctx.translate(this.centerX, this.centerY);
    ctx.scale(this.worldScale, this.worldScale);

    // 3. Outer ink compass & geometric degree dial
    this.drawCompassDial(ctx, state);

    // 4. Concentric orbital rings & directional indicators
    this.drawOrbitalRings(ctx, state);

    // 5. Synergy geometry (Triads, Opposition beams, Alignment rays/previews, Star-Wing links)
    this.drawSynergies(ctx, state);

    // 6. Expanding/contracting geometric ripples
    this.drawRipples(ctx, state);

    // 7. Rotating 玄盾法印 shield arcs
    this.drawShieldArcs(ctx, state);

    // 8. Center Array Core (阵眼 + live Taiji emblem)
    this.drawArrayCore(ctx, state);

    // 9. Orbital slots & Spirit Glyphs
    this.drawOrbitalSlots(ctx, state, dragVisual);

    // 10. Ink Demons (水墨妖潮)
    for (const enemy of state.enemies) {
      this.drawEnemy(ctx, enemy, state.time);
    }

    // 11. Projectiles & curved trails
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj);
    }

    // 12. Violet chain lightning bolts
    this.drawLightningBolts(ctx, state);

    // 13. Particles & floating callouts
    this.drawParticles(ctx, state);
    this.drawCallouts(ctx, state);

    // 14. Active drag ghost
    if (dragVisual) {
      ctx.save();
      ctx.translate(dragVisual.worldX, dragVisual.worldY);
      ctx.globalAlpha = 0.92;
      drawSpiritGlyph(ctx, SPIRIT_MAP[dragVisual.spirit.defId], dragVisual.spirit.tier, 24, state.time, 0.35);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPaperBackground(ctx: CanvasRenderingContext2D): void {
    if (this.paperPattern) {
      ctx.fillStyle = this.paperPattern;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    } else {
      ctx.fillStyle = PALETTE.paperLight;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    }

    // Gentle warm parchment radial vignette
    const maxDim = Math.max(this.cssWidth, this.cssHeight);
    const vig = ctx.createRadialGradient(
      this.centerX,
      this.centerY,
      maxDim * 0.18,
      this.centerX,
      this.centerY,
      maxDim * 0.68
    );
    vig.addColorStop(0, 'rgba(251, 247, 239, 0.14)');
    vig.addColorStop(0.7, 'rgba(238, 229, 213, 0.08)');
    vig.addColorStop(1, 'rgba(186, 168, 139, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
  }

  private drawCompassDial(ctx: CanvasRenderingContext2D, state: GameState): void {
    const outerR = WORLD_RADIUS * 0.96;

    // Faint ink-wash arena border circle
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(39, 37, 35, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 10, 0, TAU);
    ctx.stroke();

    // Fine celestial degree tick marks
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const mid = deg % 15 === 0;
      const len = major ? 11 : mid ? 6.5 : 3;
      ctx.strokeStyle = major ? 'rgba(39, 37, 35, 0.34)' : 'rgba(39, 37, 35, 0.12)';
      ctx.lineWidth = major ? 1.3 : 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * (outerR - len), Math.sin(rad) * (outerR - len));
      ctx.lineTo(Math.cos(rad) * outerR, Math.sin(rad) * outerR);
      ctx.stroke();
    }

    // Subtle 12-direction compass hairlines
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.065)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -outerR, Math.sin(a) * -outerR);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }

    // Cardinal Chinese compass glyphs (子 卯 午 酉)
    const cardinals: Array<[string, number]> = [
      ['子', -Math.PI / 2],
      ['卯', 0],
      ['午', Math.PI / 2],
      ['酉', Math.PI],
    ];
    ctx.fillStyle = 'rgba(39, 37, 35, 0.36)';
    ctx.font = '600 13px "Noto Serif SC", "Songti SC", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [label, a] of cardinals) {
      ctx.fillText(label, Math.cos(a) * (outerR + 18), Math.sin(a) * (outerR + 18));
    }

    // Subtle prep-phase pulse hint ring
    if (state.phase === 'prep' && state.mode === 'play') {
      const pulse = 0.08 + Math.sin(state.time * 2.4) * 0.04;
      ctx.strokeStyle = `rgba(60, 148, 135, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 14, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawOrbitalRings(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (let i = 0; i < 3; i++) {
      const ring = state.rings[i as RingIndex];
      const r = getRingRadius(ring.index);

      // Main crisp ink orbital circle
      ctx.strokeStyle = 'rgba(39, 37, 35, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();

      // Secondary delicate inner dashed orbit track
      ctx.strokeStyle = 'rgba(39, 37, 35, 0.1)';
      ctx.lineWidth = 0.9;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 6, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small directional chevrons on the ring showing CW / CCW rotation
      const chevronCount = 4;
      ctx.strokeStyle = ring.dir === 1 ? 'rgba(60, 148, 135, 0.45)' : 'rgba(197, 144, 50, 0.5)';
      ctx.lineWidth = 1.4;
      for (let c = 0; c < chevronCount; c++) {
        const a = ring.angle + (c / chevronCount) * TAU + Math.PI / ring.slots.length;
        const cx = Math.cos(a) * r;
        const cy = Math.sin(a) * r;
        const tangent = a + (ring.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tangent);
        ctx.beginPath();
        ctx.moveTo(-4, -3.5);
        ctx.lineTo(2.5, 0);
        ctx.lineTo(-4, 3.5);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSynergies(ctx: CanvasRenderingContext2D, state: GameState): void {
    const syn = state.synergy;

    // 1. 三才三角 (120° Tri-Formation glowing equilateral triangles)
    for (const tri of syn.triads) {
      const [p0, p1, p2] = tri.points;
      const pulse = 0.08 + Math.sin(state.time * 3.0) * 0.03;
      ctx.save();
      ctx.fillStyle = tri.color === PALETTE.celadon ? `rgba(60, 148, 135, ${pulse})` : `rgba(197, 144, 50, ${pulse})`;
      ctx.strokeStyle = tri.color;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate inner inscribed lines to core
      ctx.strokeStyle = tri.color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (const p of tri.points) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 星轨光翼 neighbor haste arcs
    for (const ring of state.rings) {
      const r = getRingRadius(ring.index);
      const n = ring.slots.length;
      ring.slots.forEach((sp, idx) => {
        if (!sp || sp.defId !== 'star_wing') return;
        const pos = getSlotPosition(ring, idx);
        for (const offset of [-1, 1]) {
          const nIdx = (idx + offset + n) % n;
          if (!ring.slots[nIdx]) continue;
          const step = (offset * TAU) / n;
          ctx.save();
          ctx.strokeStyle = 'rgba(60, 148, 135, 0.42)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          if (offset > 0) {
            ctx.arc(0, 0, r, pos.angle + 0.12, pos.angle + step - 0.12, false);
          } else {
            ctx.arc(0, 0, r, pos.angle - 0.12, pos.angle + step + 0.12, true);
          }
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // 3. 对角连携 (180° Opposition tether beams)
    for (const link of syn.oppositions) {
      const shimmer = 0.65 + Math.sin(state.time * 7.5 + link.slotA) * 0.2;
      ctx.save();
      ctx.strokeStyle = link.color;
      ctx.globalAlpha = 0.28 * shimmer;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(link.x1, link.y1);
      ctx.lineTo(link.x2, link.y2);
      ctx.stroke();

      ctx.globalAlpha = 0.78 * shimmer;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }

    // 4. 三环交汇 live preview rays during Prep Phase
    if (state.phase === 'prep' && syn.alignmentPreviews.length > 0) {
      for (const prev of syn.alignmentPreviews) {
        const endR = WORLD_RADIUS * 0.94;
        ctx.save();
        ctx.strokeStyle = PALETTE.gold;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(prev.angle) * endR, Math.sin(prev.angle) * endR);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Active gilded Radial Alignment Burst rays
    for (const ray of syn.alignmentRays) {
      const alpha = Math.max(0, ray.life / ray.maxLife);
      const endR = WORLD_RADIUS * 1.04;
      const x2 = Math.cos(ray.angle) * endR;
      const y2 = Math.sin(ray.angle) * endR;
      ctx.save();
      ctx.strokeStyle = PALETTE.gold;
      ctx.globalAlpha = alpha * 0.32;
      ctx.lineWidth = 18 * alpha + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 4 * alpha + 1.2;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRipples(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const r of state.ripples) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = r.style === 'frost' ? 2.2 : 1.9;

      if (r.sides && r.sides >= 3) {
        ctx.rotate(state.time * 0.7);
        ctx.beginPath();
        for (let i = 0; i < r.sides; i++) {
          const a = (i / r.sides) * TAU;
          const x = Math.cos(a) * r.radius;
          const y = Math.sin(a) * r.radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, r.radius), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawShieldArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const arc of state.shieldArcs) {
      ctx.save();
      ctx.strokeStyle = arc.color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius, arc.angle - arc.arcSpan / 2, arc.angle + arc.arcSpan / 2);
      ctx.stroke();

      ctx.globalAlpha = 0.88;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.gold;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, arc.radius + 3.5, arc.angle - arc.arcSpan * 0.44, arc.angle + arc.arcSpan * 0.44);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawArrayCore(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();

    // Live rotating Taiji Harmony emblem around the core when active
    if (state.synergy.taijiActive) {
      ctx.save();
      ctx.rotate(state.time * 0.7);
      const tr = CORE_RADIUS + 20;

      ctx.fillStyle = 'rgba(251, 247, 239, 0.75)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, TAU);
      ctx.fill();

      // Yin half
      ctx.fillStyle = 'rgba(45, 75, 106, 0.26)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      // Yang tint
      ctx.fillStyle = 'rgba(197, 144, 50, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.arc(0, -tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, true);
      ctx.arc(0, tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      // Taiji eyes
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(0, -tr / 2, 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2d4b6a';
      ctx.beginPath();
      ctx.arc(0, tr / 2, 4.2, 0, TAU);
      ctx.fill();

      ctx.strokeStyle =
        state.synergy.taijiPhase === 'yin'
          ? 'rgba(70, 119, 168, 0.68)'
          : 'rgba(197, 144, 50, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Core hit / heal aura
    if (state.coreHitFlash > 0.02) {
      ctx.fillStyle = `rgba(201, 74, 56, ${(state.coreHitFlash * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 14, 0, TAU);
      ctx.fill();
    } else if (state.coreHealFlash > 0.02) {
      ctx.fillStyle = `rgba(60, 148, 135, ${(state.coreHealFlash * 0.26).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 12, 0, TAU);
      ctx.fill();
    }

    // Core octagon frame
    ctx.fillStyle = PALETTE.paperWhite;
    ctx.strokeStyle = state.coreHitFlash > 0.1 ? PALETTE.cinnabar : PALETTE.ink;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // HP circular progress ring
    const hpRatio = Math.max(0, Math.min(1, state.coreHp / Math.max(1, state.coreMaxHp)));
    ctx.strokeStyle = 'rgba(39, 37, 35, 0.12)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS - 6, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = hpRatio > 0.35 ? PALETTE.celadon : PALETTE.cinnabar;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, CORE_RADIUS - 6, -Math.PI / 2, -Math.PI / 2 + hpRatio * TAU);
    ctx.stroke();

    // Shield outer ring if present
    if (state.coreShield > 0) {
      const shieldRatio = Math.min(1, state.coreShield / 60);
      ctx.strokeStyle = PALETTE.frost;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, CORE_RADIUS + 4.5, -Math.PI / 2, -Math.PI / 2 + shieldRatio * TAU);
      ctx.stroke();
    }

    // Center calligraphy glyph & HP readout
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 15px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('阵眼', 0, -4);

    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = '600 10px "Georgia", serif';
    const hpText =
      state.mode === 'gallery'
        ? '观阵'
        : state.coreShield > 0
          ? `${Math.ceil(state.coreHp)}+${Math.ceil(state.coreShield)}`
          : `${Math.ceil(state.coreHp)}`;
    ctx.fillText(hpText, 0, 13);

    ctx.restore();
  }

  private drawOrbitalSlots(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    dragVisual: DragVisualState | null
  ): void {
    const isEditing = state.mode === 'play' && state.phase === 'prep';
    const hasSelection = state.selectedSlot !== null || dragVisual !== null;

    for (const ring of state.rings) {
      ring.slots.forEach((sp, slotIdx) => {
        const pos = getSlotPosition(ring, slotIdx);
        const ref: SlotRef = { kind: 'ring', ring: ring.index, slot: slotIdx };
        const isSelected =
          state.selectedSlot?.kind === 'ring' &&
          state.selectedSlot.ring === ring.index &&
          state.selectedSlot.slot === slotIdx;
        const isHovered =
          state.hoveredSlot?.kind === 'ring' &&
          state.hoveredSlot.ring === ring.index &&
          state.hoveredSlot.slot === slotIdx;
        const isDragSource =
          dragVisual?.from.kind === 'ring' &&
          dragVisual.from.ring === ring.index &&
          dragVisual.from.slot === slotIdx;

        ctx.save();
        ctx.translate(pos.x, pos.y);

        // Drop target / selection ring highlight
        if (isSelected || (isHovered && isEditing)) {
          ctx.strokeStyle = isSelected ? PALETTE.cinnabar : PALETTE.celadon;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (isEditing && hasSelection && !sp) {
          ctx.strokeStyle = 'rgba(60, 148, 135, 0.42)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, TAU);
          ctx.stroke();
        }

        if (!sp || isDragSource) {
          // Empty slot socket
          ctx.fillStyle = isHovered && isEditing ? 'rgba(60, 148, 135, 0.14)' : PALETTE.paperLight;
          ctx.strokeStyle = isHovered && isEditing ? PALETTE.celadon : 'rgba(39, 37, 35, 0.28)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, TAU);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'rgba(39, 37, 35, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 2.5, 0, TAU);
          ctx.fill();
        } else {
          const def = SPIRIT_MAP[sp.defId];
          drawSpiritGlyph(ctx, def, sp.tier, 20, state.time + sp.phaseOffset, sp.castFlash);

          // Subtle cooldown progress arc in combat
          if (state.phase === 'combat' && sp.maxCooldown > 0.05) {
            const ready = 1 - Math.max(0, Math.min(1, sp.cooldown / sp.maxCooldown));
            ctx.strokeStyle = def.visual.primary;
            ctx.globalAlpha = 0.38;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 23.5, -Math.PI / 2, -Math.PI / 2 + ready * TAU);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Compact tier roman numeral seal badge
          if (sp.tier >= 2) {
            ctx.fillStyle = sp.tier === 3 ? PALETTE.gold : def.visual.primary;
            ctx.beginPath();
            ctx.arc(15, -15, 7.5, 0, TAU);
            ctx.fill();
            ctx.fillStyle = PALETTE.paperWhite;
            ctx.font = '700 9px "Georgia", serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(TIER_NUMERALS[sp.tier], 15, -14.5);
          }
        }

        // Prevent unused variable warning on ref
        void ref;
        ctx.restore();
      });
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
    ctx.save();
    ctx.translate(e.x, e.y);

    // Subtle watercolor ink bleed halo beneath each demon
    const haloR = e.radius * 1.42;
    const g = ctx.createRadialGradient(0, 0, e.radius * 0.25, 0, 0, haloR);
    g.addColorStop(0, e.hitFlash > 0.2 ? 'rgba(201, 74, 56, 0.34)' : 'rgba(39, 37, 35, 0.22)');
    g.addColorStop(1, 'rgba(39, 37, 35, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, TAU);
    ctx.fill();

    // Status indicators: slow frost ring / vulnerability golden mark
    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(70, 119, 168, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 4.5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (e.vulnTimer > 0) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 7);
      ctx.lineTo(e.radius + 7, 0);
      ctx.lineTo(0, e.radius + 7);
      ctx.lineTo(-e.radius - 7, 0);
      ctx.closePath();
      ctx.stroke();
    }

    const inkFill = e.hitFlash > 0.2 ? '#7c3329' : PALETTE.ink;

    if (e.kind === 'wisp') {
      // 墨点: sleek geometric ink droplet oriented toward core
      ctx.rotate(e.angle);
      ctx.fillStyle = inkFill;
      ctx.beginPath();
      ctx.moveTo(e.radius * 1.15, 0);
      ctx.quadraticCurveTo(0, e.radius * 0.92, -e.radius * 0.95, 0);
      ctx.quadraticCurveTo(0, -e.radius * 0.92, e.radius * 1.15, 0);
      ctx.fill();

      ctx.fillStyle = PALETTE.paperLight;
      ctx.beginPath();
      ctx.arc(e.radius * 0.22, 0, 2.3, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'spear') {
      // 冲锋墨箭: elongated razor arrowhead with red dash edge
      ctx.rotate(e.angle);
      ctx.fillStyle = e.dashActive > 0 ? '#4d1f1a' : inkFill;
      ctx.beginPath();
      ctx.moveTo(e.radius * 1.45, 0);
      ctx.lineTo(-e.radius * 0.95, e.radius * 0.74);
      ctx.lineTo(-e.radius * 0.45, 0);
      ctx.lineTo(-e.radius * 0.95, -e.radius * 0.74);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = e.dashActive > 0 ? PALETTE.cinnabar : PALETTE.paperLight;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-e.radius * 0.4, 0);
      ctx.lineTo(e.radius * 0.95, 0);
      ctx.stroke();
    } else if (e.kind === 'ward') {
      // 玄甲墨方: rotating double-layered armored ink square
      ctx.rotate(time * 0.9 + e.age);
      const s = e.radius * 0.92;
      ctx.fillStyle = inkFill;
      ctx.fillRect(-s, -s, s * 2, s * 2);

      ctx.strokeStyle = PALETTE.paperLight;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-s * 0.66, -s * 0.66, s * 1.32, s * 1.32);

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-s * 0.4, 0);
      ctx.lineTo(s * 0.4, 0);
      ctx.moveTo(0, -s * 0.4);
      ctx.lineTo(0, s * 0.4);
      ctx.stroke();
    } else {
      // 墨印首领 (Boss): ornate layered traditional ink seal stamp
      ctx.save();
      ctx.rotate(time * 0.35);
      const s = e.radius * 0.92;
      ctx.fillStyle = inkFill;
      ctx.beginPath();
      ctx.roundRect(-s, -s, s * 2, s * 2, 5);
      ctx.fill();

      ctx.strokeStyle = PALETTE.cinnabar;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-s + 4, -s + 4, (s - 4) * 2, (s - 4) * 2);

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-s * 0.56, -s * 0.56, s * 1.12, s * 1.12);
      ctx.restore();

      ctx.fillStyle = PALETTE.paperLight;
      ctx.font = '700 16px "Noto Serif SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('印', 0, 1);
    }

    // Crisp HP bar for damaged wards, bosses, or multi-hit foes
    if (e.hp < e.maxHp && (e.kind === 'boss' || e.kind === 'ward' || e.maxHp > 50)) {
      const ratio = Math.max(0, e.hp / e.maxHp);
      const bw = e.kind === 'boss' ? 48 : 24;
      const by = -e.radius - 10;
      ctx.fillStyle = 'rgba(39, 37, 35, 0.25)';
      ctx.fillRect(-bw / 2, by, bw, 3.6);
      ctx.fillStyle = e.kind === 'boss' ? PALETTE.cinnabar : PALETTE.ink;
      ctx.fillRect(-bw / 2, by, bw * ratio, 3.6);
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileEntity): void {
    // Trail
    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a = i / p.trail.length;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = a * 0.45;
        ctx.lineWidth = Math.max(1, p.radius * 0.48 * a);
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'sword' || p.kind === 'feather') {
      const len = p.kind === 'sword' ? 13 : 9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-len * 0.4, 4.2);
      ctx.lineTo(-len * 0.75, 0);
      ctx.lineTo(-len * 0.4, -4.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-len * 0.4, 0);
      ctx.lineTo(len * 0.8, 0);
      ctx.stroke();
    } else if (p.kind === 'crescent') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-p.radius * 0.35, 0, p.radius * 0.85, -0.95, 0.95);
      ctx.stroke();

      ctx.strokeStyle = p.secondaryColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.25, 0, p.radius * 0.82, -0.78, 0.78);
      ctx.stroke();
    } else if (p.kind === 'meteor' || p.kind === 'alignment_meteor') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(-10, 0);
      ctx.lineTo(0, -5.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.paperWhite;
      ctx.beginPath();
      ctx.arc(1.5, 0, 2.5, 0, TAU);
      ctx.fill();
    } else {
      // spark / orb
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.65, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = p.secondaryColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.95, 0, TAU);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const bolt of state.bolts) {
      if (bolt.points.length < 2) continue;
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'round';

      ctx.strokeStyle = bolt.color;
      ctx.globalAlpha = alpha * 0.35;
      ctx.lineWidth = bolt.width * 2.6;
      ctx.beginPath();
      bolt.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.95;
      ctx.lineWidth = bolt.width;
      ctx.stroke();

      ctx.strokeStyle = PALETTE.paperWhite;
      ctx.globalAlpha = alpha * 0.8;
      ctx.lineWidth = Math.max(0.8, bolt.width * 0.4);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = alpha * 0.82;
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.7, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const c of state.callouts) {
      const alpha = Math.min(1, (c.life / c.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${c.size}px "Noto Serif SC", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const textW = ctx.measureText(c.text).width;
      const padX = c.size >= 15 ? 12 : 9;
      const pillH = c.size + 9;
      const pillW = textW + padX * 2;
      ctx.fillStyle = 'rgba(251, 247, 239, 0.92)';
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(c.x - pillW / 2, c.y - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.55;
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y + 0.5);
      ctx.restore();
    }
  }
}
