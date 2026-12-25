import { store } from './util.js';

/* Allt ljud skapas med Web Audio API. Inga ljudfiler. */
export const sound = {
  ctx: null, out: null, on: store.get('ljud') !== 'av',
  // Webbläsaren tillåter ljud först efter ett klick eller en tangent
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  // En ton som startar på from Hz och glider till to Hz
  tone(from, { to = from, len = 0.15, vol = 0.3, type = 'triangle', at = 0 } = {}) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + at, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(g).connect(this.out);
    osc.start(t); osc.stop(t + len + 0.03);
  },
  // Filtrerat brus, låter som snö som yr
  noise(len, vol, freq) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime, n = Math.floor(this.ctx.sampleRate * len);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
  },
  // Poängljudet klättrar i en pentatonisk skala när sviten växer
  score(streak) { const s = [0, 2, 4, 7, 9, 12, 14, 16, 19], f = 523 * 2 ** (s[Math.min(streak - 1, 8)] / 12);
    this.tone(f, { len: 0.12 }); this.tone(f * 1.5, { len: 0.22, at: 0.07 }); },
  streak() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, { at: 0.1 + i * 0.07, len: 0.2, vol: 0.22 })); },
  crash() { this.noise(0.45, 0.9, 900); this.tone(190, { to: 55, len: 0.35, type: 'sawtooth', vol: 0.22 }); },
  heart() { [784, 1175].forEach((f, i) => this.tone(f, { at: i * 0.1, len: 0.25, vol: 0.26 })); },
  level() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, { at: i * 0.09, len: 0.24, vol: 0.24 })); },
  jump() { this.tone(330, { to: 620, len: 0.16, type: 'sine', vol: 0.16 }); },
  step() { this.noise(0.09, 0.22, 2400); },
  tick() { this.tone(660, { len: 0.12, type: 'square', vol: 0.1 }); },
  go() { this.tone(988, { len: 0.4, type: 'square', vol: 0.12 }); },
  end() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, { at: i * 0.13, len: 0.35, vol: 0.28 })); },
};
