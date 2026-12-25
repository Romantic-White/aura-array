// Procedural Web Audio API Chinese pentatonic guzheng / jade chime synthesizer.

const PENTATONIC_HZ = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66 // D6
];

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastEventTime = new Map<string, number>();

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private throttle(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.lastEventTime.get(key) ?? 0;
    if (now - prev < minMs) return false;
    this.lastEventTime.set(key, now);
    return true;
  }

  private pluck(
    ctx: AudioContext,
    freq: number,
    startOffset: number,
    duration: number,
    volume: number,
    bright = 1.0
  ): void {
    const now = ctx.currentTime + startOffset;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * (3.2 * bright), now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.15, now + duration * 0.85);
    filter.Q.value = 2.0;

    // Fundamental triangle + gentle overtone sine emulate a plucked guzheng string / jade chime
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.26 * bright, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.01, now + duration * 0.55);

    osc1.connect(filter);
    osc2.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
  }

  private gong(ctx: AudioContext, freq: number, duration: number, volume: number): void {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + duration);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.503, now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.22, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.7);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  playClick(): void {
    if (!this.throttle('click', 40)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pluck(ctx, PENTATONIC_HZ[7], 0, 0.14, 0.05, 0.8);
  }

  playPlace(ringIndex: number): void {
    if (!this.throttle('place', 45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const idx = Math.max(0, Math.min(2, ringIndex));
    const baseNote = [8, 6, 5][idx];
    this.pluck(ctx, PENTATONIC_HZ[baseNote], 0, 0.38, 0.11, 1.1);
    this.pluck(ctx, PENTATONIC_HZ[baseNote + 2], 0.035, 0.28, 0.05, 1.2);
  }

  playSwap(): void {
    if (!this.throttle('swap', 50)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pluck(ctx, PENTATONIC_HZ[6], 0, 0.22, 0.08, 0.9);
    this.pluck(ctx, PENTATONIC_HZ[8], 0.05, 0.25, 0.07, 1.0);
  }

  playMerge(newTier: 2 | 3): void {
    if (!this.throttle('merge', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = newTier === 3 ? [5, 7, 8, 10, 11] : [5, 7, 8, 10];
    notes.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.065, 0.65, 0.12, 1.35);
    });
  }

  playAlignment(): void {
    if (!this.throttle('alignment', 320)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pluck(ctx, PENTATONIC_HZ[8], 0, 0.72, 0.095, 1.4);
    this.pluck(ctx, PENTATONIC_HZ[10], 0.04, 0.8, 0.09, 1.5);
    this.pluck(ctx, PENTATONIC_HZ[5], 0.01, 0.65, 0.06, 1.0);
  }

  playWaveStart(isBoss: boolean): void {
    if (!this.throttle('waveStart', 200)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (isBoss) {
      this.gong(ctx, 130.81, 1.6, 0.16);
      this.pluck(ctx, PENTATONIC_HZ[4], 0.18, 0.85, 0.09, 0.9);
    } else {
      this.gong(ctx, 196.0, 0.95, 0.1);
      this.pluck(ctx, PENTATONIC_HZ[5], 0.08, 0.5, 0.08, 1.0);
      this.pluck(ctx, PENTATONIC_HZ[7], 0.16, 0.55, 0.08, 1.1);
    }
  }

  playWaveClear(): void {
    if (!this.throttle('waveClear', 250)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const motif = [5, 6, 8, 10];
    motif.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.095, 0.75, 0.11, 1.2);
    });
  }

  playCoreHit(): void {
    if (!this.throttle('coreHit', 140)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.gong(ctx, 110, 0.34, 0.13);
  }

  playVictory(): void {
    if (!this.throttle('victory', 300)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const cascade = [5, 7, 8, 9, 10, 11];
    cascade.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.085, 1.05, 0.11, 1.35);
    });
  }

  playThunderStrike(): void {
    if (!this.throttle('thunder', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.gong(ctx, 146.83, 0.72, 0.16);
    this.pluck(ctx, PENTATONIC_HZ[11], 0, 0.28, 0.11, 1.5);
    this.pluck(ctx, PENTATONIC_HZ[9], 0.045, 0.34, 0.1, 1.4);
    this.pluck(ctx, PENTATONIC_HZ[7], 0.09, 0.42, 0.09, 1.2);
  }

  playMetaUpgrade(): void {
    if (!this.throttle('metaUpgrade', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [6, 8, 10, 11];
    notes.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.055, 0.52, 0.1, 1.3);
    });
  }

  playRingFlip(dir: 1 | -1): void {
    if (!this.throttle('ringFlip', 85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = dir === 1 ? [5, 7, 8] : [8, 7, 5];
    notes.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.036, 0.24, 0.058, 1.05);
    });
  }

  playTwoRingIntersection(family: string): void {
    if (!this.throttle('twoRingCross', 190)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (family === 'frost_thunder_arc' || family === 'thunder_sword_arc') {
      this.pluck(ctx, PENTATONIC_HZ[8], 0, 0.36, 0.062, 1.35);
      this.pluck(ctx, PENTATONIC_HZ[10], 0.035, 0.42, 0.055, 1.45);
      return;
    }
    if (
      family === 'flame_sword_wave' ||
      family === 'frost_flame_steam' ||
      family === 'starfire_barrage'
    ) {
      this.pluck(ctx, PENTATONIC_HZ[6], 0, 0.4, 0.068, 1.15);
      this.pluck(ctx, PENTATONIC_HZ[9], 0.04, 0.38, 0.056, 1.25);
      return;
    }
    if (family === 'taiji_shockwave' || family === 'pivot_amp_surge' || family === 'twin_echo') {
      this.pluck(ctx, PENTATONIC_HZ[5], 0, 0.44, 0.06, 1.0);
      this.pluck(ctx, PENTATONIC_HZ[8], 0.032, 0.48, 0.058, 1.3);
      return;
    }
    // Guard / wood / default jade chime
    this.pluck(ctx, PENTATONIC_HZ[5], 0, 0.35, 0.06, 1.1);
    this.pluck(ctx, PENTATONIC_HZ[7], 0.038, 0.38, 0.052, 1.2);
  }

  playGrandConjunction(kind: string): void {
    if (!this.throttle('grandConjunction', 360)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (kind === 'taiji_annihilation') {
      this.gong(ctx, 164.81, 0.9, 0.11);
      [5, 8, 10].forEach((n, i) => {
        this.pluck(ctx, PENTATONIC_HZ[n], i * 0.05, 0.72, 0.075, 1.35);
      });
      return;
    }
    if (kind === 'frost_thunder_tribulation') {
      this.gong(ctx, 196.0, 0.72, 0.095);
      [7, 9, 11].forEach((n, i) => {
        this.pluck(ctx, PENTATONIC_HZ[n], i * 0.042, 0.65, 0.075, 1.5);
      });
      return;
    }
    if (kind === 'myriad_swords_pierce') {
      [6, 8, 10, 11].forEach((n, i) => {
        this.pluck(ctx, PENTATONIC_HZ[n], i * 0.038, 0.62, 0.072, 1.45);
      });
      return;
    }
    if (kind === 'crimson_meteor_fall') {
      this.gong(ctx, 146.83, 0.85, 0.115);
      [5, 7, 9].forEach((n, i) => {
        this.pluck(ctx, PENTATONIC_HZ[n], i * 0.048, 0.66, 0.072, 1.2);
      });
      return;
    }
    if (kind === 'golden_bell_bastion') {
      this.gong(ctx, 196.0, 1.1, 0.125);
      this.pluck(ctx, PENTATONIC_HZ[5], 0.04, 0.78, 0.075, 1.2);
      this.pluck(ctx, PENTATONIC_HZ[8], 0.09, 0.82, 0.072, 1.3);
      return;
    }
    // triad_celestial_beam & fallback
    this.gong(ctx, 174.61, 0.78, 0.1);
    [5, 7, 8, 10].forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.042, 0.7, 0.072, 1.35);
    });
  }

  // ==================== Impact & Achievement Audio ====================

  playEnemyHit(heavy: boolean): void {
    if (!this.throttle(heavy ? 'hitHeavy' : 'hitLight', heavy ? 70 : 58)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const osc = ctx.createOscillator();

    if (heavy) {
      // Crisp punchy wood-drum + bright jade harmonic transient
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.072, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(86, now + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);

      this.pluck(ctx, PENTATONIC_HZ[9], 0.006, 0.16, 0.045, 1.35);
    } else {
      // Subtle crisp bamboo/wood tap that gives tactile hit feedback without fatigue
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.032, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420 + Math.random() * 70, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }
  }

  playShieldShatter(): void {
    if (!this.throttle('shieldShatter', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Metallic bronze-bell fracture + high crystal pentatonic cascade
    this.gong(ctx, 293.66, 0.45, 0.11);
    const notes = [11, 10, 8, 9];
    notes.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n] * (i === 0 ? 1.25 : 1), i * 0.032, 0.34, 0.085, 1.65);
    });
  }

  playBomberBlast(): void {
    if (!this.throttle('bomberBlast', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep ink-thunder drum boom
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.38);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(44, now + 0.32);

    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.55, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    sub.connect(subG);
    subG.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.48);
    sub.stop(now + 0.48);

    // Fiery spark accent
    this.pluck(ctx, PENTATONIC_HZ[7], 0.02, 0.28, 0.065, 1.4);
  }

  playTreasureJackpot(): void {
    if (!this.throttle('treasureJackpot', 220)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Sparkling ascending 5-note pentatonic golden jade rain
    const cascade = [6, 7, 8, 10, 11];
    cascade.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], i * 0.052, 0.56, 0.095, 1.5);
    });
    this.pluck(ctx, PENTATONIC_HZ[11] * 1.12, 0.27, 0.7, 0.08, 1.6);
  }

  playEssenceCollect(): void {
    if (!this.throttle('essenceCollect', 62)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const pick = Math.random() > 0.5 ? 10 : 8;
    this.pluck(ctx, PENTATONIC_HZ[pick], 0, 0.22, 0.042, 1.35);
  }

  playKillStreak(tier: number): void {
    if (!this.throttle('killStreak', 260)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = Math.min(7, 4 + Math.max(0, tier));
    this.pluck(ctx, PENTATONIC_HZ[base], 0, 0.42, 0.08, 1.25);
    this.pluck(ctx, PENTATONIC_HZ[Math.min(11, base + 2)], 0.055, 0.52, 0.09, 1.45);
    if (tier >= 3) {
      this.pluck(ctx, PENTATONIC_HZ[11], 0.11, 0.65, 0.085, 1.55);
    }
  }

  playBossSlain(): void {
    if (!this.throttle('bossSlain', 400)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Deep temple gong + sweeping triumphant jade chord
    this.gong(ctx, 116.54, 1.55, 0.18);
    this.gong(ctx, 174.61, 1.15, 0.1);
    const notes = [5, 7, 8, 10, 11];
    notes.forEach((n, i) => {
      this.pluck(ctx, PENTATONIC_HZ[n], 0.06 + i * 0.075, 1.0, 0.105, 1.45);
    });
  }
}
