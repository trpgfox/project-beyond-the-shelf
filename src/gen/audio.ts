/**
 * 절차적 사운드 — Web Audio 합성만 사용 (오디오 파일 0개).
 * 목재 '탁', 종이 마찰, 테이프 찢기, 펜타토닉 콤보, 황동 종, 풍경 개화 화음.
 */
import { Rng } from '../core/rng';
import type { SfxName } from '../sim/sim';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;

  /** 브라우저 정책상 첫 사용자 입력에서만 시작할 수 있다. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      const rng = new Rng(0x5eed);
      for (let i = 0; i < len; i++) data[i] = rng.next() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(name: SfxName, n = 0, flag = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'pickup':
        this.noiseBurst(t, 0.09, 'highpass', 1800, 1800, 0.07, 0.8);
        this.tone(t + 0.02, 'sine', 620, 880, 0.05, 0.09);
        break;
      case 'drop':
        this.tone(t, 'triangle', 150, 70, 0.12, 0.1);
        this.noiseBurst(t, 0.06, 'lowpass', 900, 500, 0.06, 0.7);
        break;
      case 'tak': {
        // 종이 '스으윽' → 목재 '탁!' → 콤보 음
        this.noiseBurst(t, 0.1, 'bandpass', 1100, 2400, 0.05, 1.6);
        const hit = t + 0.06;
        this.tone(hit, 'triangle', flag ? 210 : 180, 62, 0.26, 0.095);
        const note = PENTATONIC[n % PENTATONIC.length];
        this.tone(hit, 'sine', note, note, flag ? 0.13 : 0.09, 0.36);
        if (flag) this.tone(hit + 0.03, 'sine', note * 1.5, note * 1.5, 0.07, 0.32);
        break;
      }
      case 'reject':
        for (const d of [0, 0.07]) this.tone(t + d, 'sawtooth', 125, 80, 0.08, 0.055);
        break;
      case 'whoosh':
        this.noiseBurst(t, 0.24, 'bandpass', 480, 1250, 0.08, 0.9);
        break;
      case 'step':
        this.tone(t, 'triangle', 140, 75, 0.13, 0.07);
        break;
      case 'bell':
        for (const [mul, gain] of [[1, 0.13], [2.76, 0.055], [5.4, 0.028]] as const) {
          this.tone(t, 'sine', 1180 * mul, 1180 * mul, gain, 0.95);
        }
        break;
      case 'tape':
        this.noiseBurst(t, 0.3, 'bandpass', 1400, 3400, 0.17, 3.2);
        break;
      case 'riffle':
        for (let i = 0; i < Math.min(5, 2 + n); i++) {
          this.tone(t + i * 0.028, 'sine', 420 + i * 40, 300 + i * 30, 0.045, 0.05);
        }
        break;
      case 'bloom': {
        const chord = flag
          ? [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99]
          : [261.63, 329.63, 392.0, 523.25, 659.25];
        chord.forEach((freq, i) => {
          const at = t + i * 0.095;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, at);
          gain.gain.setValueAtTime(0.001, at);
          gain.gain.linearRampToValueAtTime(0.1, at + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, at + 1.4);
          osc.connect(gain).connect(this.master as GainNode);
          osc.start(at);
          osc.stop(at + 1.45);
        });
        this.noiseBurst(t, 1.2, 'highpass', 5000, 9000, 0.02, 0.5);
        break;
      }
    }
  }

  dispose(): void {
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
  }

  private tone(at: number, type: OscillatorType, from: number, to: number, gain: number, dur: number): void {
    const ctx = this.ctx as AudioContext;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur * 0.9);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    osc.connect(g).connect(this.master as GainNode);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private noiseBurst(
    at: number,
    dur: number,
    type: BiquadFilterType,
    from: number,
    to: number,
    gain: number,
    q: number,
  ): void {
    const ctx = this.ctx as AudioContext;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, at + dur * 0.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    src.connect(filter).connect(g).connect(this.master as GainNode);
    src.start(at, (at * 0.37) % 0.5);
    src.stop(at + dur + 0.02);
  }
}
