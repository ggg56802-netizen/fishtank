// Web Audio API 合成音效：不需要任何音檔
class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem('aq_muted') === '1';
    } catch { /* 無痕模式等情況 */ }
  }

  // 瀏覽器規定必須在使用者手勢中才能啟動音訊
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('aq_muted', m ? '1' : '0'); } catch { /* ignore */ }
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  _ok() {
    return this.ctx && !this.muted && this.ctx.state === 'running';
  }

  _tone({ type = 'sine', f0, f1, dur = 0.2, vol = 0.3, delay = 0 }) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise({ dur = 0.15, vol = 0.3, freq = 800, q = 1, type = 'bandpass', delay = 0 }) {
    const c = this.ctx;
    const t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
  }

  bubble(vol = 0.12) {
    if (!this._ok()) return;
    const f = 300 + Math.random() * 500;
    this._tone({ f0: f, f1: f * 2.6, dur: 0.12, vol });
  }

  feed() {
    if (!this._ok()) return;
    for (let i = 0; i < 3; i++) {
      this._tone({ f0: 520 + i * 90, f1: 260, dur: 0.09, vol: 0.14, delay: i * 0.07 });
    }
    this._noise({ dur: 0.12, vol: 0.08, freq: 1800, q: 2 });
  }

  tap() {
    if (!this._ok()) return;
    this._tone({ type: 'triangle', f0: 1450, f1: 900, dur: 0.18, vol: 0.22 });
    this._noise({ dur: 0.06, vol: 0.25, freq: 3200, q: 4 });
  }

  coin() {
    if (!this._ok()) return;
    this._tone({ type: 'square', f0: 988, dur: 0.08, vol: 0.08 });
    this._tone({ type: 'square', f0: 1319, dur: 0.22, vol: 0.08, delay: 0.07 });
  }

  pearl() {
    if (!this._ok()) return;
    [1047, 1319, 1568, 2093].forEach((f, i) =>
      this._tone({ type: 'sine', f0: f, dur: 0.3, vol: 0.12, delay: i * 0.06 }),
    );
  }

  scrub() {
    if (!this._ok()) return;
    this._noise({ dur: 0.09, vol: 0.06, freq: 2400 + Math.random() * 800, q: 0.8, type: 'highpass' });
  }

  buy() {
    if (!this._ok()) return;
    [660, 880, 1100].forEach((f, i) => this._tone({ type: 'triangle', f0: f, dur: 0.16, vol: 0.14, delay: i * 0.08 }));
  }

  pop() {
    if (!this._ok()) return;
    this._tone({ f0: 700, f1: 1400, dur: 0.1, vol: 0.12 });
  }

  // 小丑喇叭（化妝用）
  honk() {
    if (!this._ok()) return;
    this._tone({ type: 'square', f0: 420, f1: 300, dur: 0.16, vol: 0.12 });
    this._tone({ type: 'square', f0: 560, f1: 380, dur: 0.22, vol: 0.12, delay: 0.17 });
  }

  // 彈珠冒險：碰釘子音階越碰越高（五聲音階）
  peg(n = 1) {
    if (!this._ok()) return;
    const now = performance.now();
    if (now - (this._pegT || 0) < 28) return;
    this._pegT = now;
    const scale = [0, 2, 4, 7, 9];
    const i = Math.min(n - 1, 24);
    const semi = scale[i % 5] + 12 * Math.floor(i / 5);
    const f = 392 * Math.pow(2, semi / 12);
    this._tone({ type: 'sine', f0: f, f1: f * 1.02, dur: 0.14, vol: 0.09 });
  }

  bump(n = 1) {
    if (!this._ok()) return;
    const f = 220 + Math.min(n, 40) * 12;
    this._tone({ type: 'triangle', f0: f, f1: f * 2.2, dur: 0.12, vol: 0.13 });
  }

  boom() {
    if (!this._ok()) return;
    this._noise({ dur: 0.35, vol: 0.3, freq: 300, q: 0.7, type: 'lowpass' });
    this._tone({ type: 'sine', f0: 140, f1: 40, dur: 0.35, vol: 0.25 });
  }

  combo(mult = 1.2) {
    if (!this._ok()) return;
    const base = mult >= 2 ? 784 : mult >= 1.5 ? 659 : 523;
    [0, 4, 7, 12].forEach((s, i) => this._tone({ type: 'square', f0: base * Math.pow(2, s / 12), dur: 0.12, vol: 0.06, delay: i * 0.05 }));
  }

  tide() {
    if (!this._ok()) return;
    this._noise({ dur: 0.8, vol: 0.12, freq: 900, q: 0.5, type: 'bandpass' });
    [523, 659, 784, 1047].forEach((f, i) => this._tone({ f0: f, dur: 0.4, vol: 0.08, delay: 0.1 + i * 0.07 }));
  }

  roar() {
    if (!this._ok()) return;
    this._tone({ type: 'sawtooth', f0: 110, f1: 70, dur: 0.6, vol: 0.14 });
    this._noise({ dur: 0.5, vol: 0.15, freq: 500, q: 1, type: 'lowpass' });
  }

  // 大富翁：骰子、走路、抽卡、警笛
  dice() {
    if (!this._ok()) return;
    this._noise({ dur: 0.04, vol: 0.12, freq: 2200 + Math.random() * 1200, q: 3 });
  }

  step(n = 1) {
    if (!this._ok()) return;
    const f = 520 + (n % 8) * 40;
    this._tone({ type: 'triangle', f0: f, f1: f * 1.3, dur: 0.07, vol: 0.08 });
  }

  card() {
    if (!this._ok()) return;
    this._noise({ dur: 0.18, vol: 0.08, freq: 3000, q: 1, type: 'highpass' });
    [659, 880].forEach((f, i) => this._tone({ f0: f, dur: 0.25, vol: 0.09, delay: 0.12 + i * 0.09 }));
  }

  siren() {
    if (!this._ok()) return;
    [0, 0.22].forEach((d) => this._tone({ type: 'square', f0: 880, f1: 620, dur: 0.2, vol: 0.07, delay: d }));
  }

  chime() {
    if (!this._ok()) return;
    [784, 988, 1175].forEach((f, i) => this._tone({ f0: f, dur: 0.5, vol: 0.1, delay: i * 0.1 }));
  }
}

export const sfx = new Sfx();
