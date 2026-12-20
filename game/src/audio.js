// audio.js — generated WebAudio sound, no files: radial-engine thrum pitched
// by throttle, wind rush by speed, ring chimes, cargo splash, stall warning
// and a postmaster fanfare. Starts on first input (browser autoplay rules).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      const ctx = new window.AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(ctx.destination);
      // Engine: sawtooth fundamental + sub oscillator through a lowpass.
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
      this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
      this.subOsc = ctx.createOscillator(); this.subOsc.type = 'square';
      this.engineOsc.connect(filter); this.subOsc.connect(filter);
      filter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engineOsc.start(); this.subOsc.start();
      // Wind: looped filtered noise.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 2147483647 - 0.5; }
      const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
      const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900;
      this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
      noise.connect(band); band.connect(this.windGain); this.windGain.connect(this.master);
      noise.start();
      this.noiseBuffer = buffer;
    } catch { this.ctx = null; }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 42 + plane.throttle * 78 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + plane.throttle * 0.09 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, plane.speed / 520) : 0, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  chime(combo = 0) { // mail-ring chime, climbs with the combo
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.28, 'triangle', 0.2);
    this.tone(base * 1.5, 0.36, 'triangle', 0.16, 0.07);
  }

  splash(big = false) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 1600 : 900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.3 : 0.16, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(); src.stop(ctx.currentTime + 0.6);
  }

  warning() { this.tone(1180, 0.12, 'square', 0.05); }
  thud() { this.tone(90, 0.4, 'sine', 0.32, 0, 42); this.splash(true); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.2, i * 0.13)); }
  dropWhistle() { this.tone(1400, 0.7, 'sine', 0.05, 0, 500); }
}
