/**
 * 100% Procedural Web Audio API Tactile ASMR & Cozy Sound Engine.
 * Synthesizes wood "TAK!", paper slide friction, kraft tape rip,
 * pentatonic kalimba combos, ladder detents, and panorama bloom chords
 * with zero external audio files.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Kraft packing tape rip ("찌이이익—") */
  public playTapeRip(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.24);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.3);
  }

  /** Finger riffling over book spines ("스르르륵—") */
  public playRiffle(step = 0, mismatch = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = mismatch ? 'triangle' : 'sine';
    const baseFreq = mismatch ? 155 : 420 + (step % 8) * 38;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.6, now + 0.045);

    gain.gain.setValueAtTime(mismatch ? 0.11 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Soft paper pickup */
  public playPickup(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.09);
  }

  /**
   * Signature 3-layer tactile book placement:
   * 1) Friction slide ("스으윽")
   * 2) 180Hz wooden backplate impact ("탁!")
   * 3) Pentatonic kalimba chime rising with combo
   */
  public playSlideAndTak(combo = 0, perfectFit = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Layer 1: paper friction slide
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.09);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.05, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      src.connect(bp).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.11);
    }

    // Layer 2: 180Hz crisp wooden "TAK!" impact at +0.06s
    const impactAt = now + 0.06;
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(perfectFit ? 210 : 180, impactAt);
    thud.frequency.exponentialRampToValueAtTime(62, impactAt + 0.085);
    thudGain.gain.setValueAtTime(0.26, impactAt);
    thudGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.095);
    thud.connect(thudGain).connect(ctx.destination);
    thud.start(impactAt);
    thud.stop(impactAt + 0.1);

    // Layer 3: pentatonic kalimba note
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const freq = pentatonic[combo % pentatonic.length];
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(freq, impactAt);
    chimeGain.gain.setValueAtTime(perfectFit ? 0.14 : 0.095, impactAt);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.34);
    chime.connect(chimeGain).connect(ctx.destination);
    chime.start(impactAt);
    chime.stop(impactAt + 0.36);

    if (perfectFit) {
      const fifth = ctx.createOscillator();
      const fg = ctx.createGain();
      fifth.type = 'sine';
      fifth.frequency.setValueAtTime(freq * 1.5, impactAt + 0.03);
      fg.gain.setValueAtTime(0.075, impactAt + 0.03);
      fg.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.32);
      fifth.connect(fg).connect(ctx.destination);
      fifth.start(impactAt + 0.03);
      fifth.stop(impactAt + 0.35);
    }
  }

  /** Width mismatch elastic reject ("턱-턱") */
  public playReject(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.065]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now + offset);
      osc.frequency.exponentialRampToValueAtTime(80, now + offset + 0.05);
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    }
  }

  /** 180-degree Doom pivot swoosh ("스윽—탁") */
  public playPivot(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(1250, now + 0.12);
    lp.frequency.exponentialRampToValueAtTime(360, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(lp).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.25);
  }

  /** Ladder step detent */
  public playLadderStep(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Brass desk bell ("땡!") */
  public playBell(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [mult, amp] of [
      [1, 0.14],
      [2.76, 0.06],
      [5.4, 0.03],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180 * mult, now);
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    }
  }

  /** Living Spine Panorama bloom arpeggio chord */
  public playPanoramaBloom(unified: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = unified
      ? [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99]
      : [261.63, 329.63, 392.0, 523.25, 659.25];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.4);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
