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
}
