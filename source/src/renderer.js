// =========================================================
// Canvas 2D 繪圖引擎：水、光線、沙地、裝飾、魚、飼料、金幣、水藻、
// 游標、表情與特效。所有座標都是邏輯世界座標（1200×700）。
// =========================================================
import { WORLD, SPECIES, LIGHTS, STAGE_SCALE, STAGE_NAMES, ACCESSORIES } from './constants.js';

const { W, H, SURFACE, SAND } = WORLD;
const TAU = Math.PI * 2;
const CUSTOM = new Set(['jelly', 'seahorse', 'crab', 'starfish', 'shrimp', 'snail', 'octopus', 'ray', 'turtle']);

// 由字串產生穩定的亂數（讓每隻魚的擺尾節奏不同）
function hashNum(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h % 1000) / 1000;
}
function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return `rgb(${r},${g},${b})`;
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // 手機：關掉最吃效能的陰影光暈
    this.lowFx = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    if (this.lowFx) Object.defineProperty(this.ctx, 'shadowBlur', { get: () => 0, set: () => {} });
    this.panX = 0.5;  // 直式手機時可以左右平移
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.disp = new Map();   // 魚的平滑顯示位置
    this.dispD = new Map();  // 金幣
    this.dispC = new Map();  // 游標
    this.bubbles = [];
    this.ripples = [];
    this.floaters = [];      // 表情、+金幣文字、愛心
    this.sparkles = [];
    this.pebbles = this._makePebbles();
    this.zoom = 1;                 // 觀察模式的鏡頭
    this.cam = { x: W / 2, y: H / 2 };
    this.reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  resize(cssW, cssH, dpr = 1) {
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.dpr = dpr;
    this.cssW = cssW;
    this.cssH = cssH;
    const fit = Math.min(cssW / W, cssH / H);
    // 直式畫面：放大填滿高度（最多放大到寬度的 3 倍），左右滑動觀看
    this.scale = cssW < cssH ? Math.min(cssH / H, (cssW / W) * 3) : fit;
    this.canPan = W * this.scale > cssW + 2;
    this.oy = (cssH - H * this.scale) / 2;
    this._applyPan();
  }

  _applyPan() {
    this.panX = Math.max(0, Math.min(1, this.panX));
    this.ox = this.canPan ? -(W * this.scale - this.cssW) * this.panX : (this.cssW - W * this.scale) / 2;
  }

  // 以螢幕像素平移
  panBy(dxPx) {
    if (!this.canPan) return;
    this.panX -= dxPx / (W * this.scale - this.cssW);
    this._applyPan();
  }

  toWorld(px, py) {
    const wx = (px - this.ox) / this.scale;
    const wy = (py - this.oy) / this.scale;
    return { x: (wx - W / 2) / this.zoom + this.cam.x, y: (wy - H / 2) / this.zoom + this.cam.y };
  }

  // 觀察模式：鏡頭平滑放大並跟著選中的生物
  _camera(ctx, view, dt) {
    const target = view.focus ? this.disp.get(view.focus) : null;
    const zt = target ? 2.3 : 1;
    const k = this.reduced ? 1 : Math.min(1, dt * 5);
    this.zoom += (zt - this.zoom) * k;
    if (Math.abs(this.zoom - zt) < 0.002) this.zoom = zt;
    const tx = target ? target.x : W / 2;
    const ty = target ? target.y : H / 2;
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const hw = W / (2 * this.zoom), hh = H / (2 * this.zoom);
    this.cam.x = Math.max(hw, Math.min(W - hw, this.cam.x));
    this.cam.y = Math.max(hh, Math.min(H - hh, this.cam.y));
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);
  }

  _makePebbles() {
    const r = seeded(4242);
    return Array.from({ length: 90 }, () => ({
      x: r() * W, y: SAND + 8 + r() * (H - SAND - 10), rx: 2 + r() * 6, ry: 1.5 + r() * 3.5, c: r(),
    }));
  }

  // ---------- 特效入口 ----------
  addRipple(x, y, color = '#ffffff', big = false) {
    this.ripples.push({ x, y, t: 0, life: big ? 1.3 : 0.9, max: big ? 120 : 70, color });
    if (big) this.ripples.push({ x, y, t: -0.18, life: 1.2, max: 80, color });
  }
  addFloater(x, y, text, opts = {}) {
    this.floaters.push({ x, y, text, t: 0, life: opts.life || 1.6, color: opts.color || '#fff', size: opts.size || 22, rise: opts.rise ?? 50 });
  }
  addSparkle(x, y, n = 14, color = '#fff6b0') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = 40 + Math.random() * 90;
      this.sparkles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.8 + Math.random() * 0.5, color });
    }
  }
  addSplash(x, y) {
    for (let i = 0; i < 12; i++) this.bubbles.push(this._bubble(x + (Math.random() - 0.5) * 40, y + Math.random() * 60, 2 + Math.random() * 4));
    this.addRipple(x, SURFACE, '#ffffff', true);
  }
  _bubble(x, y, r) {
    return { x, y, r, ph: Math.random() * TAU, vy: 30 + r * 10 };
  }

  // ---------- 主繪製 ----------
  render(state, view, dt) {
    const ctx = this.ctx;
    const now = view.now;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // 外框（水族箱機身）
    ctx.fillStyle = state.night ? '#050b14' : '#0b2233';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.scale, this.scale);
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 18);
    ctx.clip();
    this._camera(ctx, view, dt);

    const L = LIGHTS[state.light] || LIGHTS.classic;
    this._water(ctx, state, L, now);
    this._sand(ctx, state);
    for (const d of state.decor) this._decor(ctx, d, now, state.night);
    this._ambient(ctx, state, dt);
    this._food(ctx, state);
    this._fish(ctx, state, now, dt);
    this._drops(ctx, state, now, view.hiddenDrops);
    if (state.night) this._nightOverlay(ctx, L);
    if (state.water < 80) {
      ctx.fillStyle = `rgba(70,105,40,${((80 - state.water) / 80) * 0.38})`;
      ctx.fillRect(0, 0, W, H);
    }
    this._algae(ctx, state);
    this._glass(ctx);
    this._ripples(ctx, dt);
    this._sparkles(ctx, dt);
    if (view.focus) this._focusRing(ctx, view.focus, now);
    else if (view.hover) this._hoverCard(ctx, state, view.hover);
    this._cursors(ctx, view, now);
    this._floaters(ctx, dt);
    ctx.restore();

    // 外框描邊
    ctx.lineWidth = 6;
    ctx.strokeStyle = state.night ? '#1d2c3f' : '#2a4a5e';
    roundRect(ctx, 0, 0, W, H, 18);
    ctx.stroke();
  }

  _water(ctx, state, L, now) {
    const cols = state.night ? L.night : L.day;
    const g = ctx.createLinearGradient(0, SURFACE, 0, SAND);
    g.addColorStop(0, cols[0]);
    g.addColorStop(0.55, cols[1]);
    g.addColorStop(1, cols[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 水面上方的空氣層
    ctx.fillStyle = state.night ? 'rgba(10,20,40,0.85)' : 'rgba(225,246,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, SURFACE);
    for (let x = W; x >= 0; x -= 20) ctx.lineTo(x, SURFACE + Math.sin(x * 0.02 + now * 1.6) * 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = state.night ? rgba(L.glow, 0.5) : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 20) {
      const y = SURFACE + Math.sin(x * 0.02 + now * 1.6) * 3;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 白天：光束
    if (!state.night) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const bx = (i + 0.5) * (W / 6) + Math.sin(now * 0.3 + i) * 40;
        const wTop = 30 + (i % 3) * 14;
        const lg = ctx.createLinearGradient(0, SURFACE, 0, SAND);
        const a = 0.09 + 0.04 * Math.sin(now * 0.7 + i * 1.7);
        lg.addColorStop(0, `rgba(255,255,240,${a})`);
        lg.addColorStop(1, 'rgba(255,255,240,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(bx - wTop / 2, SURFACE);
        ctx.lineTo(bx + wTop / 2, SURFACE);
        ctx.lineTo(bx + wTop * 1.8 + 60, SAND);
        ctx.lineTo(bx - wTop * 0.6 + 60, SAND);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _sand(ctx, state) {
    const g = ctx.createLinearGradient(0, SAND - 10, 0, H);
    if (state.night) { g.addColorStop(0, '#3b4257'); g.addColorStop(1, '#1d2233'); }
    else { g.addColorStop(0, '#f1dca8'); g.addColorStop(1, '#c79f62'); }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, SAND + Math.sin(x * 0.013) * 7 + Math.sin(x * 0.041) * 3);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    for (const p of this.pebbles) {
      ctx.fillStyle = state.night
        ? `rgba(${90 + p.c * 50},${95 + p.c * 50},${120 + p.c * 40},0.8)`
        : `rgba(${150 + p.c * 80},${120 + p.c * 70},${80 + p.c * 60},0.85)`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU);
      ctx.fill();
    }
  }

  _decor(ctx, d, now, night) {
    const s = d.s || 1;
    const base = SAND + 6;
    ctx.save();
    ctx.translate(d.x, base);
    ctx.scale(s, s);
    const dim = night ? -50 : 0;
    switch (d.type) {
      case 'kelp': {
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const h = 150 + ((i * 37) % 80);
          const off = (i - 2) * 9;
          const sway = Math.sin(now * 0.9 + i * 0.8 + d.x) * 16;
          ctx.strokeStyle = shade(i % 2 ? '#3fae5a' : '#2f8f4a', dim);
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(off, 0);
          ctx.bezierCurveTo(off + sway * 0.3, -h * 0.35, off - sway * 0.6, -h * 0.7, off + sway, -h);
          ctx.stroke();
          ctx.fillStyle = shade('#5cc46f', dim);
          for (let k = 1; k < 5; k++) {
            const tt = k / 5;
            const lx = off + sway * tt * tt;
            const ly = -h * tt;
            ctx.beginPath();
            ctx.ellipse(lx + (k % 2 ? 7 : -7), ly, 9, 4, k % 2 ? -0.5 : 0.5, 0, TAU);
            ctx.fill();
          }
        }
        break;
      }
      case 'fern': {
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const ang = -Math.PI / 2 + (i - 3) * 0.28 + Math.sin(now * 0.8 + i) * 0.04;
          const len = 70 + (i % 3) * 18;
          const ex = Math.cos(ang) * len;
          const ey = Math.sin(ang) * len;
          ctx.strokeStyle = shade('#1f6b3a', dim);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(ex * 0.4, ey * 0.6, ex, ey);
          ctx.stroke();
          ctx.strokeStyle = shade('#3c9a58', dim);
          ctx.lineWidth = 3;
          for (let k = 2; k < 7; k++) {
            const tt = k / 7;
            const px = ex * tt;
            const py = ey * tt;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + Math.cos(ang - 1) * 14 * (1 - tt * 0.5), py + Math.sin(ang - 1) * 14 * (1 - tt * 0.5));
            ctx.moveTo(px, py);
            ctx.lineTo(px + Math.cos(ang + 1) * 14 * (1 - tt * 0.5), py + Math.sin(ang + 1) * 14 * (1 - tt * 0.5));
            ctx.stroke();
          }
        }
        break;
      }
      case 'rock': {
        ctx.fillStyle = shade('#7d8794', dim);
        ctx.beginPath(); ctx.ellipse(-18, -18, 46, 30, -0.1, 0, TAU); ctx.fill();
        ctx.fillStyle = shade('#9aa4b0', dim);
        ctx.beginPath(); ctx.ellipse(26, -14, 32, 22, 0.2, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.ellipse(-28, -34, 18, 7, -0.3, 0, TAU); ctx.fill();
        break;
      }
      case 'driftwood': {
        ctx.lineCap = 'round';
        ctx.strokeStyle = shade('#6b4423', dim);
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(-90, -6);
        ctx.quadraticCurveTo(-20, -30, 40, -70);
        ctx.quadraticCurveTo(70, -95, 95, -140);
        ctx.stroke();
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(10, -50); ctx.quadraticCurveTo(-10, -90, -40, -110);
        ctx.moveTo(60, -88); ctx.lineTo(110, -100);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,220,170,0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-80, -10); ctx.quadraticCurveTo(-20, -32, 38, -72); ctx.stroke();
        break;
      }
      case 'coral': {
        const branch = (x, y, ang, len, depth) => {
          const ex = x + Math.cos(ang) * len;
          const ey = y + Math.sin(ang) * len;
          ctx.strokeStyle = shade('#ff7fa3', dim - depth * 6);
          ctx.lineWidth = 9 - depth * 2;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
          if (depth < 3) {
            branch(ex, ey, ang - 0.45 + Math.sin(now * 0.6 + depth) * 0.03, len * 0.72, depth + 1);
            branch(ex, ey, ang + 0.4, len * 0.7, depth + 1);
          } else {
            ctx.fillStyle = shade('#ffd1dc', dim);
            ctx.beginPath(); ctx.arc(ex, ey, 4, 0, TAU); ctx.fill();
          }
        };
        ctx.lineCap = 'round';
        branch(0, 0, -Math.PI / 2, 45, 0);
        branch(-10, 0, -Math.PI / 2 - 0.5, 34, 1);
        branch(10, 0, -Math.PI / 2 + 0.5, 34, 1);
        break;
      }
      case 'anemone': {
        ctx.lineCap = 'round';
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI / 2 + (i - 6.5) * 0.17;
          const len = 42 + (i % 3) * 8;
          const sway = Math.sin(now * 1.4 + i * 0.6 + d.x) * 0.18;
          ctx.strokeStyle = shade(i % 2 ? '#ff7eb6' : '#ff9ccb', dim);
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(0, -14);
          ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, -14 + Math.sin(a) * len * 0.5, Math.cos(a + sway) * len, -14 + Math.sin(a + sway) * len);
          ctx.stroke();
          ctx.fillStyle = shade('#ffe0ef', dim);
          ctx.beginPath(); ctx.arc(Math.cos(a + sway) * len, -14 + Math.sin(a + sway) * len, 3.5, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = shade('#d94f8f', dim);
        ctx.beginPath(); ctx.ellipse(0, -8, 26, 14, 0, 0, TAU); ctx.fill();
        break;
      }
      case 'chest': {
        // 寶箱：每隔幾秒打開冒出泡泡
        const open = Math.max(0, Math.sin(now * 0.5 + d.x)) ** 6;
        ctx.fillStyle = shade('#8b5a2b', dim);
        ctx.fillRect(-38, -40, 76, 40);
        ctx.fillStyle = shade('#e0b03a', dim);
        ctx.fillRect(-38, -24, 76, 6);
        ctx.fillRect(-6, -30, 12, 14);
        ctx.save();
        ctx.translate(-38, -40);
        ctx.rotate(-open * 0.7);
        ctx.fillStyle = shade('#a06a33', dim);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(76, 0); ctx.quadraticCurveTo(76, -22, 38, -24); ctx.quadraticCurveTo(0, -22, 0, 0); ctx.fill();
        ctx.fillStyle = shade('#e0b03a', dim);
        ctx.fillRect(0, -5, 76, 5);
        ctx.restore();
        if (open > 0.3) {
          ctx.fillStyle = `rgba(255,215,64,${open * 0.6})`;
          ctx.beginPath(); ctx.ellipse(0, -42, 30, 10, 0, 0, TAU); ctx.fill();
          if (Math.random() < open * 0.3 && this.bubbles.length < 90) this.bubbles.push(this._bubble(d.x + (Math.random() - 0.5) * 40, SAND - 40, 2 + Math.random() * 3));
        }
        break;
      }
      case 'crystal': {
        ctx.save();
        if (night) { ctx.shadowColor = '#5fe3ff'; ctx.shadowBlur = 24; }
        const glow = 0.7 + Math.sin(now * 2 + d.x) * 0.2;
        for (const [cx, h, w, a] of [[-22, 60, 14, -0.25], [0, 86, 18, 0], [20, 52, 13, 0.3], [-6, 40, 11, -0.1]]) {
          ctx.save();
          ctx.translate(cx, 0);
          ctx.rotate(a);
          ctx.fillStyle = `rgba(95,227,255,${glow})`;
          ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -h * 0.75); ctx.lineTo(0, -h); ctx.lineTo(w / 2, -h * 0.75); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(230,252,255,0.7)';
          ctx.beginPath(); ctx.moveTo(-w / 2 + 2, -4); ctx.lineTo(-w / 2 + 2, -h * 0.72); ctx.lineTo(0, -h + 4); ctx.lineTo(-1, -4); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        ctx.fillStyle = shade('#5b6678', dim);
        ctx.beginPath(); ctx.ellipse(0, -4, 40, 12, 0, 0, TAU); ctx.fill();
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  _ambient(ctx, state, dt) {
    if (!this.reduced && Math.random() < dt * 2.2 && this.bubbles.length < (this.lowFx ? 35 : 80)) {
      const src = state.decor.length ? state.decor[Math.floor(Math.random() * state.decor.length)].x : Math.random() * W;
      this.bubbles.push(this._bubble(src + (Math.random() - 0.5) * 30, SAND - 5, 1.5 + Math.random() * 4));
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y -= b.vy * dt;
      b.ph += dt * 3;
      const x = b.x + Math.sin(b.ph) * 3;
      if (b.y < SURFACE + 4) { this.bubbles.splice(i, 1); continue; }
      ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU); ctx.fill();
    }
  }

  _food(ctx, state) {
    for (const p of state.food) {
      if (p.pr) {
        ctx.fillStyle = 'rgba(255,214,80,0.35)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffcf40';
      } else ctx.fillStyle = '#9a6233';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, TAU); ctx.fill();
    }
  }

  _smooth(id, x, y, dt, map = this.disp) {
    let d = map.get(id);
    if (!d) { d = { x, y }; map.set(id, d); return d; }
    const k = Math.min(1, dt * 10);
    // 距離太遠（例如主機交接）直接跳過去
    if (Math.abs(d.x - x) > 200 || Math.abs(d.y - y) > 200) { d.x = x; d.y = y; }
    else { d.x += (x - d.x) * k; d.y += (y - d.y) * k; }
    return d;
  }

  _fish(ctx, state, now, dt) {
    const alive = new Set();
    for (const f of state.fish) {
      alive.add(f.id);
      const p = this._smooth(f.id, f.x, f.y, dt);
      this._drawFish(ctx, f, p.x, p.y, now, state.night);
      if (f.mk) this._drawMakeup(ctx, f, p.x, p.y, now);
      if (f.acc && ACCESSORIES[f.acc]) this._drawAcc(ctx, f, p.x, p.y, now);
      if (f.ready) this._readyIcon(ctx, f, p.x, p.y, now);
    }
    for (const id of this.disp.keys()) if (!alive.has(id)) this.disp.delete(id);
  }

  _drawFish(ctx, f, x, y, now, night) {
    const S = SPECIES[f.sp];
    const L = S.size * STAGE_SCALE[f.stage];
    const dir = f.vx >= 0 ? 1 : -1;
    const ph = hashNum(f.id) * TAU;
    const wag = Math.sin(now * (6 + Math.hypot(f.vx, f.vy) * 0.04) + ph) * 0.35;
    const tilt = Math.max(-0.35, Math.min(0.35, (f.vy / (Math.abs(f.vx) + 20)) * 0.6));
    const mutant = f.stage === 2;
    let body = S.body;
    let fin = S.fin;
    let bodyCss = shade(body, f.hue);
    if (mutant) {
      bodyCss = `hsl(${(f.hue + now * 50) % 360},85%,66%)`;
    }
    if (CUSTOM.has(S.shape)) {
      this._drawCreature(ctx, f, S, L, x, y, now, night, dir, ph, mutant, bodyCss);
      this._hungry(ctx, f, x, y, L, dir, ph, now);
      return;
    }
    const shark = S.shape === 'shark';
    const rx = S.long || shark ? L * 1.35 : L;
    const ry = S.tall ? L * 0.62 : S.round ? L * 0.85 : S.long ? L * 0.42 : shark ? L * 0.36 : S.shape === 'tang' ? L * 0.6 : L * 0.52;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(tilt * dir);

    if (mutant || night) {
      ctx.shadowColor = mutant ? `hsla(${(f.hue + now * 50) % 360},90%,70%,0.9)` : 'rgba(120,200,255,0.5)';
      ctx.shadowBlur = mutant ? 18 : 8;
    }

    // 尾鰭
    ctx.save();
    ctx.translate(-rx * 0.85, 0);
    ctx.rotate(wag);
    ctx.fillStyle = mutant ? `hsl(${(f.hue + now * 50 + 60) % 360},85%,62%)` : fin;
    ctx.beginPath();
    if (S.shape === 'betta') {
      // 鬥魚：飄逸的大尾巴
      const tl = L * 1.5;
      ctx.globalAlpha = 0.9;
      ctx.moveTo(0, -ry * 0.4);
      ctx.bezierCurveTo(-tl * 0.4, -ry * 2.6, -tl, -ry * 2.2 + wag * 10, -tl * 1.05, 0);
      ctx.bezierCurveTo(-tl, ry * 2.2 - wag * 10, -tl * 0.4, ry * 2.6, 0, ry * 0.4);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (shark) {
      const tl = L * 0.8;
      ctx.moveTo(0, 0);
      ctx.lineTo(-tl, -ry * 2.2);
      ctx.quadraticCurveTo(-tl * 0.55, 0, -tl * 0.8, ry * 1.4);
      ctx.closePath();
      ctx.fill();
    } else {
      const tl = S.long ? L * 0.9 : L * 0.75;
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-tl * 0.6, -ry * 1.1, -tl, -ry * 1.05);
      ctx.quadraticCurveTo(-tl * 0.7, 0, -tl, ry * 1.05);
      ctx.quadraticCurveTo(-tl * 0.6, ry * 1.1, 0, 0);
      ctx.fill();
    }
    ctx.restore();

    // 背鰭／腹鰭
    ctx.fillStyle = mutant ? `hsl(${(f.hue + now * 50 + 120) % 360},80%,60%)` : fin;
    ctx.beginPath();
    if (shark) {
      ctx.moveTo(-rx * 0.25, -ry * 0.85); ctx.lineTo(-rx * 0.05, -ry * 2.3); ctx.lineTo(rx * 0.25, -ry * 0.85);
      ctx.moveTo(rx * 0.1, ry * 0.7); ctx.lineTo(-rx * 0.15, ry * 1.9); ctx.lineTo(rx * 0.35, ry * 0.75);
    } else if (S.shape === 'betta') {
      ctx.moveTo(-rx * 0.5, -ry * 0.7);
      ctx.quadraticCurveTo(-rx * 0.2, -ry * 2.6 - wag * 6, rx * 0.4, -ry * 0.8);
      ctx.moveTo(-rx * 0.5, ry * 0.6);
      ctx.quadraticCurveTo(-rx * 0.1, ry * 2.6 + wag * 6, rx * 0.3, ry * 0.7);
    } else if (S.tall) {
      ctx.moveTo(-rx * 0.2, -ry * 0.8); ctx.lineTo(rx * 0.1, -ry * 2.0); ctx.lineTo(rx * 0.45, -ry * 0.75);
      ctx.moveTo(-rx * 0.2, ry * 0.8); ctx.lineTo(rx * 0.1, ry * 2.0); ctx.lineTo(rx * 0.45, ry * 0.75);
    } else {
      ctx.moveTo(-rx * 0.35, -ry * 0.8);
      ctx.quadraticCurveTo(0, -ry * 1.55, rx * 0.35, -ry * 0.85);
    }
    ctx.fill();

    // 身體
    const bg = ctx.createLinearGradient(0, -ry, 0, ry);
    bg.addColorStop(0, mutant ? bodyCss : shade(body, f.hue + 25));
    bg.addColorStop(1, mutant ? bodyCss : shade(body, f.hue - 35));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 物種花紋
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.clip();
    if (f.sp === 'clown') {
      ctx.fillStyle = '#ffffff';
      for (const bx of [rx * 0.45, -rx * 0.1, -rx * 0.65]) ctx.fillRect(bx - L * 0.09, -ry, L * 0.18, ry * 2);
      ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.5;
      for (const bx of [rx * 0.45, -rx * 0.1, -rx * 0.65]) ctx.strokeRect(bx - L * 0.09, -ry, L * 0.18, ry * 2);
    } else if (f.sp === 'neon') {
      ctx.fillStyle = '#1fe2ff';
      ctx.fillRect(-rx, -ry * 0.35, rx * 2, ry * 0.32);
      ctx.fillStyle = '#ff3b5c';
      ctx.fillRect(-rx, ry * 0.05, rx * 1.1, ry);
    } else if (f.sp === 'angel') {
      ctx.fillStyle = 'rgba(40,50,70,0.65)';
      for (const bx of [rx * 0.35, -rx * 0.2]) ctx.fillRect(bx - L * 0.06, -ry, L * 0.12, ry * 2);
    } else if (f.sp === 'puffer') {
      ctx.fillStyle = 'rgba(90,70,20,0.5)';
      for (let i = 0; i < 8; i++) {
        const a = i * 1.3;
        ctx.beginPath(); ctx.arc(Math.cos(a) * rx * 0.5, Math.sin(a) * ry * 0.45 - ry * 0.2, L * 0.07, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,240,0.8)';
      ctx.beginPath(); ctx.ellipse(0, ry * 0.55, rx * 0.8, ry * 0.45, 0, 0, TAU); ctx.fill();
    } else if (f.sp === 'koi') {
      ctx.fillStyle = mutant ? 'rgba(255,255,255,0.4)' : '#ff4b2b';
      ctx.beginPath(); ctx.ellipse(rx * 0.35, -ry * 0.3, rx * 0.32, ry * 0.6, 0.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-rx * 0.35, ry * 0.05, rx * 0.25, ry * 0.5, -0.2, 0, TAU); ctx.fill();
    } else if (f.sp === 'tang') {
      ctx.fillStyle = mutant ? 'rgba(0,0,0,0.25)' : '#0b1a3a';
      ctx.beginPath();
      ctx.moveTo(rx * 0.5, -ry * 0.55);
      ctx.quadraticCurveTo(-rx * 0.2, -ry * 0.9, -rx * 0.9, -ry * 0.1);
      ctx.quadraticCurveTo(-rx * 0.2, -ry * 0.2, rx * 0.1, ry * 0.15);
      ctx.quadraticCurveTo(-rx * 0.1, -ry * 0.45, rx * 0.5, -ry * 0.55);
      ctx.fill();
    } else if (f.sp === 'shark') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(rx * 0.05, ry * 0.6, rx * 0.95, ry * 0.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(40,50,65,0.5)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(rx * (0.32 - i * 0.08), -ry * 0.3); ctx.lineTo(rx * (0.28 - i * 0.08), ry * 0.25); ctx.stroke(); }
    } else if (f.sp === 'betta') {
      ctx.fillStyle = 'rgba(120,200,255,0.35)';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-rx * 0.5 + i * rx * 0.2, Math.sin(i * 2) * ry * 0.4, L * 0.07, 0, TAU); ctx.fill(); }
    } else if (f.sp === 'guppy') {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.ellipse(rx * 0.1, -ry * 0.35, rx * 0.6, ry * 0.25, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // 眼睛
    const ex = rx * 0.55;
    const ey = -ry * 0.18;
    const er = Math.max(2.4, L * 0.16);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
    ctx.fillStyle = '#10202c';
    ctx.beginPath(); ctx.arc(ex + er * 0.25, ey, er * 0.58, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex + er * 0.45, ey - er * 0.3, er * 0.22, 0, TAU); ctx.fill();
    // 腮紅（心情好時）
    if (f.mood > 70) {
      ctx.fillStyle = 'rgba(255,120,140,0.45)';
      ctx.beginPath(); ctx.ellipse(ex - er * 0.3, ey + er * 1.4, er * 0.7, er * 0.4, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();

    this._hungry(ctx, f, x, y, L, dir, ph, now);
  }

  // 肚子餓的小泡泡
  _hungry(ctx, f, x, y, L, dir, ph, now) {
    if (f.full >= 25) return;
    const bob = Math.sin(now * 3 + ph) * 2;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x + dir * L * 0.6, y - L - 14 + bob, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9a6233';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + dir * L * 0.6 + i * 3.5, y - L - 14 + bob, 1.6, 0, TAU); ctx.fill(); }
  }

  _eye(ctx, x, y, r) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#10202c';
    ctx.beginPath(); ctx.arc(x + r * 0.2, y, r * 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + r * 0.4, y - r * 0.3, r * 0.22, 0, TAU); ctx.fill();
  }

  // ---------- 其他海洋生物 ----------
  _drawCreature(ctx, f, S, L, x, y, now, night, dir, ph, mutant, bodyCss) {
    const col = mutant ? bodyCss : shade(S.body, f.hue);
    const col2 = mutant ? `hsl(${(f.hue + now * 50 + 90) % 360},85%,72%)` : S.fin;
    const moving = Math.min(1, Math.hypot(f.vx, f.vy) / (S.speed + 1));
    ctx.save();
    ctx.translate(x, y);
    if (mutant || (night && S.shape === 'jelly')) {
      ctx.shadowColor = mutant ? `hsla(${(f.hue + now * 50) % 360},90%,70%,0.9)` : rgba(S.body, 0.9);
      ctx.shadowBlur = mutant ? 18 : 22;
    }
    switch (S.shape) {
      case 'jelly': {
        const p = Math.sin(now * 1.6 + f.hue);
        const sx = 1 - p * 0.08, sy = 1 + p * 0.12;
        // 觸手
        ctx.strokeStyle = rgba(S.fin, 0.75);
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const tx = (i - 2.5) * L * 0.22;
          ctx.beginPath();
          ctx.moveTo(tx, 0);
          for (let k = 1; k <= 6; k++) {
            const yy = k * L * 0.28;
            ctx.lineTo(tx + Math.sin(now * 2.5 + i + k * 0.7) * L * 0.12, yy);
          }
          ctx.stroke();
        }
        // 傘
        ctx.save();
        ctx.scale(sx, sy);
        const g = ctx.createRadialGradient(0, -L * 0.4, 2, 0, -L * 0.2, L);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(0.5, mutant ? col : rgba(S.body, 0.75));
        g.addColorStop(1, mutant ? col : rgba(S.body, 0.45));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, L, Math.PI, 0);
        for (let i = 0; i <= 6; i++) ctx.quadraticCurveTo(L - (i + 0.5) * (L / 3.5), L * 0.25, L - (i + 1) * (L / 3.5), 0);
        ctx.fill();
        ctx.restore();
        ctx.shadowBlur = 0;
        this._eye(ctx, -L * 0.3, -L * 0.35, L * 0.12);
        this._eye(ctx, L * 0.3, -L * 0.35, L * 0.12);
        break;
      }
      case 'seahorse': {
        ctx.scale(dir, 1);
        const bob = Math.sin(now * 2 + ph) * 2;
        ctx.translate(0, bob);
        ctx.lineCap = 'round';
        ctx.strokeStyle = col;
        // 尾巴捲起
        ctx.lineWidth = L * 0.28;
        ctx.beginPath();
        ctx.moveTo(-L * 0.1, L * 0.3);
        ctx.quadraticCurveTo(-L * 0.3, L * 1.0, L * 0.05, L * 1.15);
        ctx.quadraticCurveTo(L * 0.35, L * 1.1, L * 0.2, L * 0.85);
        ctx.stroke();
        // 身體
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(0, 0, L * 0.32, L * 0.55, 0.15, 0, TAU); ctx.fill();
        // 背鰭
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.ellipse(-L * 0.34, L * 0.05, L * 0.12 + Math.sin(now * 12) * 2, L * 0.22, 0, 0, TAU);
        ctx.fill();
        // 頭與吻
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(L * 0.1, -L * 0.6, L * 0.25, L * 0.22, 0.3, 0, TAU); ctx.fill();
        ctx.lineWidth = L * 0.14;
        ctx.beginPath(); ctx.moveTo(L * 0.25, -L * 0.58); ctx.lineTo(L * 0.62, -L * 0.5); ctx.stroke();
        // 肚子的紋
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(L * 0.05, -L * 0.2 + i * L * 0.16); ctx.lineTo(L * 0.3, -L * 0.18 + i * L * 0.16); ctx.stroke(); }
        ctx.shadowBlur = 0;
        this._eye(ctx, L * 0.15, -L * 0.66, L * 0.09);
        break;
      }
      case 'crab': {
        const step = Math.sin(now * 14 * moving + ph);
        ctx.strokeStyle = shade(S.body, f.hue - 30);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const lx = side * L * (0.45 + i * 0.12);
            const kick = (i % 2 ? step : -step) * 3;
            ctx.beginPath();
            ctx.moveTo(side * L * 0.4, L * 0.05 + i * 3);
            ctx.lineTo(lx + side * L * 0.25, L * 0.1 + kick);
            ctx.lineTo(lx + side * L * 0.35, L * 0.42);
            ctx.stroke();
          }
        }
        // 螯
        const snap = Math.max(0, Math.sin(now * 3 + ph)) * 0.5;
        for (const side of [-1, 1]) {
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(side * L * 0.4, -L * 0.1); ctx.lineTo(side * L * 0.75, -L * 0.45); ctx.stroke();
          ctx.fillStyle = col;
          ctx.save();
          ctx.translate(side * L * 0.8, -L * 0.55);
          ctx.rotate(side * snap);
          ctx.beginPath(); ctx.ellipse(0, 0, L * 0.2, L * 0.15, side * 0.4, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(0, 0, L * 0.6, L * 0.38, 0, Math.PI, 0); ctx.quadraticCurveTo(0, L * 0.35, -L * 0.6, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.ellipse(-L * 0.15, -L * 0.2, L * 0.2, L * 0.08, -0.2, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = col; ctx.lineWidth = 2.5;
        for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * L * 0.15, -L * 0.3); ctx.lineTo(side * L * 0.2, -L * 0.55); ctx.stroke(); }
        this._eye(ctx, -L * 0.2, -L * 0.58, L * 0.1);
        this._eye(ctx, L * 0.2, -L * 0.58, L * 0.1);
        break;
      }
      case 'starfish': {
        ctx.rotate(Math.sin(now * 0.3 + ph) * 0.15 + f.x * 0.01);
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? L * 0.38 : L;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(a) * r, py = Math.sin(a) * r;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.lineWidth = L * 0.2;
        ctx.strokeStyle = col;
        ctx.stroke();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = col2;
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * TAU) / 5;
          for (let k = 1; k <= 2; k++) { ctx.beginPath(); ctx.arc(Math.cos(a) * L * 0.3 * k, Math.sin(a) * L * 0.3 * k, 2, 0, TAU); ctx.fill(); }
        }
        this._eye(ctx, -L * 0.12, -L * 0.05, L * 0.09);
        this._eye(ctx, L * 0.12, -L * 0.05, L * 0.09);
        break;
      }
      case 'shrimp': {
        ctx.scale(dir, 1);
        const flick = Math.sin(now * 10 * moving + ph) * 0.2;
        // 觸鬚
        ctx.strokeStyle = rgba(S.body, 0.8);
        ctx.lineWidth = 1.2;
        for (const k of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(L * 0.55, -L * 0.2);
          ctx.quadraticCurveTo(L * 1.2, -L * (0.9 + k * 0.2) + Math.sin(now * 3 + k) * 4, L * 1.7, -L * (0.3 + k * 0.3));
          ctx.stroke();
        }
        // 腳
        ctx.strokeStyle = col; ctx.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          const lx = L * 0.3 - i * L * 0.18;
          ctx.beginPath(); ctx.moveTo(lx, L * 0.1); ctx.lineTo(lx + Math.sin(now * 12 + i) * 3 * moving, L * 0.38); ctx.stroke();
        }
        // 身體節（紅白相間）
        for (let i = 0; i < 5; i++) {
          const sx = L * 0.35 - i * L * 0.22;
          const sy = -L * 0.05 + Math.pow(i / 4, 2) * L * 0.25;
          ctx.fillStyle = i % 2 ? (mutant ? '#fff' : S.fin) : col;
          ctx.beginPath(); ctx.ellipse(sx, sy, L * (0.26 - i * 0.03), L * (0.24 - i * 0.03), 0, 0, TAU); ctx.fill();
        }
        // 尾扇
        ctx.save();
        ctx.translate(-L * 0.62, L * 0.2);
        ctx.rotate(0.6 + flick);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.3, -L * 0.18); ctx.lineTo(-L * 0.3, L * 0.18); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.shadowBlur = 0;
        this._eye(ctx, L * 0.5, -L * 0.22, L * 0.08);
        break;
      }
      case 'snail': {
        const ang = Math.atan2(f.vy, f.vx);
        ctx.rotate(ang);
        const stretch = 1 + Math.sin(now * 3 + ph) * 0.06 * moving;
        // 身體（腳）
        ctx.fillStyle = mutant ? col2 : '#e8c9a0';
        ctx.beginPath(); ctx.ellipse(L * 0.1, L * 0.25, L * 0.9 * stretch, L * 0.28, 0, 0, TAU); ctx.fill();
        // 觸角
        ctx.strokeStyle = mutant ? col2 : '#d6b088'; ctx.lineWidth = 2;
        for (const k of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(L * 0.75, L * 0.1); ctx.lineTo(L * 1.05, -L * 0.2 + k * L * 0.15); ctx.stroke();
          ctx.fillStyle = '#10202c';
          ctx.beginPath(); ctx.arc(L * 1.05, -L * 0.2 + k * L * 0.15, 2, 0, TAU); ctx.fill();
        }
        // 殼與螺旋
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(-L * 0.05, -L * 0.15, L * 0.6, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = S.fin; ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 40; i++) {
          const a = i * 0.35;
          const r = L * 0.52 * (1 - i / 44);
          const px = -L * 0.05 + Math.cos(a) * r, py = -L * 0.15 + Math.sin(a) * r;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
        break;
      }
      case 'octopus': {
        // 章魚會慢慢變色
        const hue = (now * 12 + f.hue * 7) % 360;
        const c = mutant ? col : `hsl(${(275 + Math.sin(hue * 0.0174) * 35 + 360) % 360},55%,58%)`;
        ctx.strokeStyle = c;
        ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          const base = (i - 3.5) * L * 0.16;
          ctx.lineWidth = L * 0.16;
          ctx.beginPath();
          ctx.moveTo(base, -L * 0.1);
          for (let k = 1; k <= 5; k++) {
            const t = k / 5;
            ctx.lineTo(base * (1 + t * 1.6) + Math.sin(now * 2.5 + i * 1.3 + k) * L * 0.1, -L * 0.1 + t * L * 0.5 - Math.sin(t * Math.PI) * L * 0.1);
          }
          ctx.stroke();
        }
        ctx.fillStyle = c;
        const puff = 1 + Math.sin(now * 1.5 + ph) * 0.05;
        ctx.beginPath(); ctx.ellipse(0, -L * 0.55, L * 0.55 * puff, L * 0.62 * puff, 0, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.ellipse(-L * 0.18, -L * 0.85, L * 0.16, L * 0.1, -0.4, 0, TAU); ctx.fill();
        this._eye(ctx, -L * 0.2, -L * 0.4, L * 0.12);
        this._eye(ctx, L * 0.2, -L * 0.4, L * 0.12);
        break;
      }
      case 'ray': {
        ctx.scale(dir, 1);
        const flap = Math.sin(now * 2.6 + ph);
        // 尾巴
        ctx.strokeStyle = col; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-L * 0.5, 0); ctx.quadraticCurveTo(-L * 1.2, flap * 6, -L * 1.7, flap * -4); ctx.stroke();
        // 身體（側視：扁平的菱形，翅膀上下拍）
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(L * 0.7, 0);
        ctx.quadraticCurveTo(L * 0.2, -L * (0.2 + flap * 0.45), -L * 0.1, -L * (0.35 + flap * 0.4));
        ctx.quadraticCurveTo(-L * 0.3, -L * 0.1, -L * 0.6, 0);
        ctx.quadraticCurveTo(-L * 0.1, L * 0.22, L * 0.7, 0);
        ctx.fill();
        ctx.fillStyle = mutant ? col2 : rgba(S.fin, 0.85);
        ctx.beginPath(); ctx.ellipse(L * 0.05, L * 0.08, L * 0.5, L * 0.08, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-L * 0.3 + i * L * 0.15, -L * 0.08 - flap * 2, 1.6, 0, TAU); ctx.fill(); }
        ctx.shadowBlur = 0;
        this._eye(ctx, L * 0.42, -L * 0.07, L * 0.07);
        break;
      }
      case 'turtle': {
        ctx.scale(dir, 1);
        const paddle = Math.sin(now * 2.2 + ph);
        ctx.fillStyle = mutant ? col2 : '#9bcf8a';
        // 鰭狀肢
        for (const [fx, fy, a] of [[L * 0.35, L * 0.25, 0.9], [-L * 0.45, L * 0.25, 0.6]]) {
          ctx.save(); ctx.translate(fx, fy); ctx.rotate(a + paddle * 0.5);
          ctx.beginPath(); ctx.ellipse(0, L * 0.25, L * 0.12, L * 0.32, 0, 0, TAU); ctx.fill(); ctx.restore();
        }
        ctx.save(); ctx.translate(L * 0.3, -L * 0.1); ctx.rotate(-0.5 - paddle * 0.4);
        ctx.beginPath(); ctx.ellipse(0, -L * 0.25, L * 0.1, L * 0.28, 0, 0, TAU); ctx.fill(); ctx.restore();
        // 頭
        ctx.beginPath(); ctx.ellipse(L * 0.85, -L * 0.02, L * 0.24, L * 0.18, 0.1, 0, TAU); ctx.fill();
        // 殼
        const g = ctx.createLinearGradient(0, -L * 0.5, 0, L * 0.3);
        g.addColorStop(0, mutant ? col : shade(S.body, f.hue + 20));
        g.addColorStop(1, mutant ? col : shade(S.body, f.hue - 40));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, L * 0.7, L * 0.45, 0, Math.PI, 0); ctx.quadraticCurveTo(0, L * 0.3, -L * 0.7, 0); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(60,45,20,0.45)'; ctx.lineWidth = 2;
        for (const hx of [-L * 0.35, 0, L * 0.35]) {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * TAU) / 6;
            const px = hx + Math.cos(a) * L * 0.15, py = -L * 0.18 + Math.sin(a) * L * 0.13;
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.closePath(); ctx.stroke();
        }
        this._eye(ctx, L * 0.92, -L * 0.07, L * 0.07);
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  _drops(ctx, state, now, hidden) {
    if (this.dispD.size > 200) this.dispD.clear();
    for (const d of state.drops) {
      if (hidden && hidden.has(d.id)) continue;
      if (d.ttl < 5 && Math.floor(now * 6) % 2 === 0) continue;
      const p = this._smooth(d.id, d.x, d.y, 1 / 60, this.dispD);
      const y = p.y + Math.sin(now * 2.5 + d.x) * 2;
      this._dropIcon(ctx, d.k, p.x, y, now, d.x);
    }
  }

  // ---------- 飾品 ----------
  // 每種造型的頭頂、眼睛、脖子位置（以身長 L 為單位，面向右邊）
  _anchors(S) {
    const A = {
      jelly:    { hat: [0, -1.0], face: [0, -0.35], neck: [0, 0.08] },
      seahorse: { hat: [0.1, -0.86], face: [0.15, -0.66], neck: [0.02, -0.35] },
      crab:     { hat: [0, -0.5], face: [0, -0.58], neck: [0, -0.02] },
      starfish: { hat: [0, -0.45], face: [0, -0.05], neck: [0, 0.22] },
      shrimp:   { hat: [0.42, -0.45], face: [0.5, -0.22], neck: [0.2, 0.05] },
      snail:    { hat: [-0.05, -0.8], face: [0.95, -0.15], neck: [0.6, 0.15] },
      octopus:  { hat: [0, -1.15], face: [0, -0.4], neck: [0, -0.05] },
      ray:      { hat: [0.4, -0.22], face: [0.42, -0.07], neck: [0.2, 0.06] },
      turtle:   { hat: [0.85, -0.22], face: [0.92, -0.07], neck: [0.65, 0.08] },
      shark:    { hat: [0.6, -0.42], face: [0.74, -0.07], neck: [0.4, 0.3] },
    }[S.shape];
    if (A) return A;
    const rx = S.long ? 1.35 : 1;
    const ry = S.tall ? 0.62 : S.round ? 0.85 : S.long ? 0.42 : S.shape === 'tang' ? 0.6 : 0.52;
    return { hat: [rx * 0.45, -ry * 1.0], face: [rx * 0.55, -ry * 0.18], neck: [rx * 0.2, ry * 0.55] };
  }

  // ---------- 搞笑化妝 ----------
  // 以眼睛為中心、以「身長 24」為基準單位繪製；側面的魚只畫一隻眼，正面的生物畫兩隻
  _drawMakeup(ctx, f, x, y, now) {
    const S = SPECIES[f.sp];
    const L = S.size * STAGE_SCALE[f.stage];
    const front = { jelly: 0.3, crab: 0.2, starfish: 0.12, octopus: 0.2 }[S.shape];
    const dir = front ? 1 : f.vx >= 0 ? 1 : -1;
    const [fx, fy] = this._anchors(S).face;
    const u = L / 24;
    const mk = f.mk;
    const ph = hashNum(f.id) * TAU;
    ctx.save();
    ctx.translate(x + fx * L * dir, y + fy * L);
    ctx.scale(dir * u, u);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const eyes = front ? [[-front * 24, 0], [front * 24, 0]] : [[0, 0]];
    const cx = front ? 0 : 6;      // 臉中心（側面時往前一點）
    const spread = front ? front * 24 : 0;

    // 臉頰
    if (mk.cheek === 'monkey') {
      ctx.fillStyle = 'rgba(255,40,60,0.75)';
      for (const sx of front ? [-1, 1] : [1]) { ctx.beginPath(); ctx.ellipse(cx + sx * (spread + 4) - (front ? 0 : 7), 8, 7, 5, 0, 0, TAU); ctx.fill(); }
    } else if (mk.cheek === 'freckle') {
      ctx.fillStyle = '#8b4a2b';
      for (const sx of front ? [-1, 1] : [1]) for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(cx + sx * (spread + 2) - (front ? 0 : 7) + (i % 3) * 3 - 3, 7 + Math.floor(i / 3) * 3, 1, 0, TAU); ctx.fill(); }
    } else if (mk.cheek === 'spiral') {
      ctx.strokeStyle = '#ff4f9a'; ctx.lineWidth = 1.4;
      for (const sx of front ? [-1, 1] : [1]) {
        const ox = cx + sx * (spread + 3) - (front ? 0 : 7), oy = 8;
        ctx.beginPath();
        for (let i = 0; i < 22; i++) { const a = i * 0.55 + now * 3, r = i * 0.25; const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.stroke();
      }
    } else if (mk.cheek === 'whisker') {
      ctx.strokeStyle = '#1b1b24'; ctx.lineWidth = 1.2;
      for (const sx of front ? [-1, 1] : [1]) for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + sx * (spread + 3), 9 + i * 2); ctx.lineTo(cx + sx * (spread + 16), 7 + i * 4); ctx.stroke(); }
    }

    // 眼睛
    for (const [ex, ey] of eyes) {
      if (mk.eye === 'googly' || mk.eye === 'cross') {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(ex, ey, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
        let px, py;
        if (mk.eye === 'googly') { px = Math.sin(now * 9 + ph + ex) * 2.6; py = 2 + Math.cos(now * 7 + ph) * 1.4; }
        else { px = front ? (ex < 0 ? 3.2 : -3.2) : 3.4; py = 1.2; }
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + px, ey + py, 3, 0, TAU); ctx.fill();
      } else if (mk.eye === 'lash') {
        ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4;
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(ex + i * 1.6, ey - 3.5); ctx.quadraticCurveTo(ex + i * 3.5, ey - 10, ex + i * 5 + 2, ey - 13 - Math.abs(Math.sin(now * 2)) * 2); ctx.stroke(); }
      } else if (mk.eye === 'panda') {
        ctx.fillStyle = 'rgba(25,20,35,0.78)';
        ctx.beginPath(); ctx.ellipse(ex, ey + 1, 7.5, 6, -0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + 1, ey, 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + 1.4, ey, 1.4, 0, TAU); ctx.fill();
      } else if (mk.eye === 'heart') {
        const b = 1 + Math.sin(now * 6) * 0.15;
        ctx.fillStyle = '#ff2d6f';
        ctx.save(); ctx.translate(ex, ey); ctx.scale(b, b);
        ctx.beginPath(); ctx.moveTo(0, 4); ctx.bezierCurveTo(-8, -2, -4, -8, 0, -3); ctx.bezierCurveTo(4, -8, 8, -2, 0, 4); ctx.fill();
        ctx.restore();
      }
    }

    // 眉毛
    if (mk.brow) {
      ctx.strokeStyle = '#1b1b24';
      ctx.fillStyle = '#1b1b24';
      if (mk.brow === 'uni') {
        ctx.lineWidth = 3;
        const x0 = front ? -spread - 7 : -7, x1 = front ? spread + 7 : 8;
        ctx.beginPath(); ctx.moveTo(x0, -8); ctx.quadraticCurveTo((x0 + x1) / 2, -11, x1, -8); ctx.stroke();
      } else {
        for (const [ex] of eyes) {
          const inner = front ? (ex < 0 ? 1 : -1) : 1; // 內側方向（靠近鼻子）
          ctx.save(); ctx.translate(ex, -8);
          if (mk.brow === 'angry') { ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-6 * inner, -3); ctx.lineTo(5 * inner, 2); ctx.stroke(); }
          else if (mk.brow === 'worried') { ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-6 * inner, 2); ctx.lineTo(5 * inner, -3); ctx.stroke(); }
          else if (mk.brow === 'thick') { ctx.beginPath(); ctx.ellipse(0, -1 + Math.sin(now * 4 + ph) * 1.2, 7, 3, 0, 0, TAU); ctx.fill(); }
          ctx.restore();
        }
      }
    }

    // 鼻子
    const nx = front ? 0 : 11, ny = front ? 6 : 4;
    if (mk.nose === 'clown') {
      ctx.fillStyle = '#ff1f3d';
      ctx.beginPath(); ctx.arc(nx, ny, 4.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(nx - 1.5, ny - 1.5, 1.3, 0, TAU); ctx.fill();
    } else if (mk.nose === 'pig') {
      ctx.fillStyle = '#ffb3c6'; ctx.strokeStyle = '#e0708f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(nx, ny, 5, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b84a6a';
      ctx.beginPath(); ctx.ellipse(nx - 1.8, ny, 0.9, 1.5, 0, 0, TAU); ctx.ellipse(nx + 1.8, ny, 0.9, 1.5, 0, 0, TAU); ctx.fill();
    } else if (mk.nose === 'snot') {
      const r = 2 + (Math.sin(now * 1.5 + ph) * 0.5 + 0.5) * 6;
      ctx.fillStyle = 'rgba(190,255,190,0.55)'; ctx.strokeStyle = 'rgba(120,200,120,0.9)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(nx + (front ? 0 : r * 0.6), ny + r * 0.6, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(nx + (front ? 0 : r * 0.6) - r * 0.35, ny + r * 0.3, r * 0.22, 0, TAU); ctx.fill();
    }

    // 嘴巴
    const mx = front ? 0 : 9, my = front ? 12 : 9;
    if (mk.mouth === 'sausage') {
      ctx.fillStyle = '#ff3f6c';
      ctx.beginPath(); ctx.ellipse(mx, my - 1.8, 6.5, 2.8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(mx, my + 2, 6.5, 3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(mx - 3, my - 3.5, 3, 1);
    } else if (mk.mouth === 'grin') {
      ctx.fillStyle = '#d4002a';
      ctx.beginPath(); ctx.moveTo(mx - 9, my - 2); ctx.quadraticCurveTo(mx, my + 12, mx + 9, my - 2); ctx.quadraticCurveTo(mx, my + 3, mx - 9, my - 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(mx - 4, my, 8, 2);
    } else if (mk.mouth === 'tongue') {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(mx - 4, my); ctx.lineTo(mx + 4, my); ctx.stroke();
      ctx.fillStyle = '#ff6f91';
      const wag = Math.sin(now * 8 + ph) * 1.5;
      ctx.beginPath(); ctx.ellipse(mx + wag, my + 4, 3.2, 4.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d94a70'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(mx + wag, my + 1); ctx.lineTo(mx + wag, my + 6); ctx.stroke();
    } else if (mk.mouth === 'drool') {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(mx, my - 2, 4, 0.2, Math.PI - 0.2); ctx.stroke();
      const len = 4 + ((now * 3 + ph) % 4) * 3;
      ctx.strokeStyle = 'rgba(180,230,255,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(mx + 2, my + 1.5); ctx.lineTo(mx + 2, my + 1.5 + len); ctx.stroke();
      ctx.fillStyle = 'rgba(180,230,255,0.9)'; ctx.beginPath(); ctx.arc(mx + 2, my + 2 + len, 1.6, 0, TAU); ctx.fill();
    } else if (mk.mouth === 'buck') {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(mx - 4, my - 1); ctx.lineTo(mx + 4, my - 1); ctx.stroke();
      ctx.fillStyle = '#fffdf0'; ctx.strokeStyle = '#999'; ctx.lineWidth = 0.6;
      ctx.fillRect(mx - 3, my - 1, 2.8, 5); ctx.strokeRect(mx - 3, my - 1, 2.8, 5);
      ctx.fillRect(mx + 0.2, my - 1, 2.8, 5); ctx.strokeRect(mx + 0.2, my - 1, 2.8, 5);
    }

    // 鬍子
    const bx = front ? 0 : 8, by = front ? 10 : 7;
    if (mk.beard === 'mustache') {
      ctx.fillStyle = '#2b1d14';
      const twitch = Math.sin(now * 5 + ph) * 0.12;
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.translate(bx, by); ctx.rotate(sx * twitch); ctx.scale(sx, 1);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(5, -3, 10, 1); ctx.quadraticCurveTo(12, -3, 9, -3); ctx.quadraticCurveTo(4, -5, 0, -1.5); ctx.fill();
        ctx.restore();
      }
    } else if (mk.beard === 'goatee') {
      ctx.fillStyle = '#3a2a1e';
      ctx.beginPath(); ctx.moveTo(bx - 3, by + 4); ctx.lineTo(bx + 3, by + 4); ctx.lineTo(bx + Math.sin(now * 3) * 1.5, by + 14); ctx.closePath(); ctx.fill();
    } else if (mk.beard === 'santa') {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(bx - 9 + i * 3, by + 6 + Math.sin(i * 1.7) * 2, 4, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(bx, by + 12, 8, 7, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  _drawAcc(ctx, f, x, y, now) {
    const S = SPECIES[f.sp];
    const A = ACCESSORIES[f.acc];
    const L = S.size * STAGE_SCALE[f.stage];
    const noFlip = ['jelly', 'crab', 'starfish', 'octopus'].includes(S.shape);
    const dir = noFlip ? 1 : f.vx >= 0 ? 1 : -1;
    const [ax, ay] = this._anchors(S)[A.slot];
    const s = Math.max(0.55, L / 26);
    ctx.save();
    ctx.translate(x + ax * L * dir, y + ay * L);
    ctx.scale(dir * s, s);
    ctx.lineJoin = 'round';
    switch (f.acc) {
      case 'bow':
        ctx.fillStyle = A.color;
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-10, -10); ctx.lineTo(-10, 2); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(10, -10); ctx.lineTo(10, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d6407f'; ctx.beginPath(); ctx.arc(0, -4, 3.2, 0, TAU); ctx.fill();
        break;
      case 'flower':
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + now * 0.3;
          ctx.fillStyle = A.color;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 5, -6 + Math.sin(a) * 5, 4, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(0, -6, 3.2, 0, TAU); ctx.fill();
        break;
      case 'glasses':
        ctx.fillStyle = A.color;
        ctx.beginPath(); ctx.ellipse(-4, 0, 6, 4.5, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(8, 0, 5, 4.5, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = A.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(-16, -3); ctx.moveTo(2, -1); ctx.lineTo(3, -1); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-7, -2.5, 3, 1.6);
        break;
      case 'necklace':
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * (0.15 + (i / 6) * 0.7);
          ctx.fillStyle = A.color;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 11, Math.sin(a) * 6 - 4, 2.6, 0, TAU); ctx.fill();
        }
        break;
      case 'scarf':
        ctx.fillStyle = A.color;
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 4.5, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(-6, 2); ctx.rotate(0.4 + Math.sin(now * 4) * 0.25);
        ctx.fillRect(-3, 0, 6, 12); ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = -8; i <= 8; i += 4) ctx.fillRect(i, -1, 1.5, 3);
        break;
      case 'crown':
        ctx.fillStyle = A.color;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-10, -12); ctx.lineTo(-5, -6); ctx.lineTo(0, -14); ctx.lineTo(5, -6); ctx.lineTo(10, -12); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(0, -4, 2.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4fd1ff'; ctx.beginPath(); ctx.arc(-6, -3, 1.6, 0, TAU); ctx.arc(6, -3, 1.6, 0, TAU); ctx.fill();
        break;
      case 'pirate':
        ctx.fillStyle = A.color;
        ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(0, -24, 15, 0); ctx.quadraticCurveTo(0, -5, -15, 0); ctx.fill();
        ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.arc(0, -8, 3, 0, TAU); ctx.fill();
        ctx.fillRect(-4, -5.5, 8, 1.4);
        ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-14, -1); ctx.quadraticCurveTo(0, -5, 14, -1); ctx.stroke();
        break;
      case 'halo':
        ctx.strokeStyle = A.color; ctx.lineWidth = 3;
        ctx.shadowColor = '#fff3a6'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.ellipse(0, -10 + Math.sin(now * 2) * 1.5, 11, 3.5, 0, 0, TAU); ctx.stroke();
        break;
      default:
        break;
    }
    ctx.restore();
  }

  // 海洋生物可以採集時，頭上冒出發光的資源泡泡
  _readyPos(f, x, y) {
    const L = SPECIES[f.sp].size * STAGE_SCALE[f.stage];
    return { x: x - 6, y: y - L - 30 };
  }

  _readyIcon(ctx, f, x, y, now) {
    const q = this._readyPos(f, x, y);
    const bob = Math.sin(now * 3 + x * 0.05) * 3;
    const pulse = 0.5 + Math.sin(now * 5) * 0.25;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(q.x, q.y + bob, 19, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    this._dropIcon(ctx, f.ready.k, q.x, q.y + bob, now, x);
  }

  hitHarvest(state, x, y) {
    for (const f of state.fish) {
      if (!f.ready) continue;
      const p = this.disp.get(f.id) || f;
      const q = this._readyPos(f, p.x, p.y);
      if ((q.x - x) ** 2 + (q.y - y) ** 2 < 24 * 24) return f;
    }
    return null;
  }

  // 資源圖示（掉落物與可採集提示共用）
  _dropIcon(ctx, k, px, y, now, seed = 0) {
    const p = { x: px };
    if (k === 's') {
      // 貝殼：扇形
      ctx.save();
      ctx.translate(p.x, y);
      ctx.fillStyle = 'rgba(255,220,200,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd1bd';
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.arc(0, 7, 13, Math.PI * 1.15, Math.PI * 1.85);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e08f74'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.2 + i * 0.15);
        ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(Math.cos(a) * 12, 7 + Math.sin(a) * 12); ctx.stroke();
      }
      ctx.fillStyle = '#e08f74';
      ctx.fillRect(-3, 5, 6, 4);
      ctx.restore();
    } else if (k === 'g') {
      // 海晶石：發光的菱形水晶
      const glow = 0.35 + Math.sin(now * 4 + seed) * 0.15;
      ctx.fillStyle = `rgba(143,243,255,${glow})`;
      ctx.beginPath(); ctx.arc(p.x, y, 16, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5fe3ff';
      ctx.beginPath(); ctx.moveTo(p.x, y - 12); ctx.lineTo(p.x + 8, y); ctx.lineTo(p.x, y + 12); ctx.lineTo(p.x - 8, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d9fbff';
      ctx.beginPath(); ctx.moveTo(p.x, y - 12); ctx.lineTo(p.x + 3, y - 1); ctx.lineTo(p.x, y + 12); ctx.lineTo(p.x - 3, y - 1); ctx.closePath(); ctx.fill();
    } else if (k === 'p') {
      const g = ctx.createRadialGradient(p.x - 3, y - 3, 1, p.x, y, 10);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, '#fde2ff');
      g.addColorStop(1, '#c9a7e8');
      ctx.fillStyle = 'rgba(255,230,255,0.35)';
      ctx.beginPath(); ctx.arc(p.x, y, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, y, 9, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,215,64,0.3)';
      ctx.beginPath(); ctx.arc(p.x, y, 15, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f5b300';
      ctx.beginPath(); ctx.arc(p.x, y, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd84a';
      ctx.beginPath(); ctx.arc(p.x, y, 7.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b57f00';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', p.x, y + 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(p.x - 3.5, y - 3.5, 2, 0, TAU); ctx.fill();
    }
  }

  _nightOverlay(ctx, L) {
    ctx.fillStyle = 'rgba(4,10,35,0.28)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(W / 2, SURFACE - 40, 20, W / 2, SURFACE, W * 0.7);
    g.addColorStop(0, rgba(L.glow, 0.32));
    g.addColorStop(1, rgba(L.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  _algae(ctx, state) {
    for (const a of state.algae) {
      const r = seeded(a.s + 1);
      const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.r);
      g.addColorStop(0, `rgba(78,128,46,${0.6 * a.a})`);
      g.addColorStop(0.7, `rgba(96,148,58,${0.4 * a.a})`);
      g.addColorStop(1, 'rgba(96,148,58,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(56,98,32,${0.55 * a.a})`;
      for (let i = 0; i < 6; i++) {
        const ang = r() * TAU;
        const dd = r() * a.r * 0.8;
        ctx.beginPath(); ctx.arc(a.x + Math.cos(ang) * dd, a.y + Math.sin(ang) * dd, 2 + r() * 5, 0, TAU); ctx.fill();
      }
    }
  }

  _glass(ctx) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.3, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.moveTo(60, 0); ctx.lineTo(140, 0); ctx.lineTo(40, H); ctx.lineTo(-40, H);
    ctx.closePath(); ctx.fill();
  }

  _ripples(ctx, dt) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      if (r.t < 0) continue;
      const k = r.t / r.life;
      if (k >= 1) { this.ripples.splice(i, 1); continue; }
      ctx.strokeStyle = rgba(r.color.startsWith('#') ? r.color : '#ffffff', (1 - k) * 0.85);
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.max * k, r.max * k * 0.55, 0, 0, TAU); ctx.stroke();
    }
  }

  _sparkles(ctx, dt) {
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.t += dt;
      if (s.t > s.life) { this.sparkles.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.96;
      const a = 1 - s.t / s.life;
      ctx.fillStyle = rgba(s.color, a);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.t * 4);
      ctx.fillRect(-3, -0.8, 6, 1.6);
      ctx.fillRect(-0.8, -3, 1.6, 6);
      ctx.restore();
    }
  }

  _focusRing(ctx, id, now) {
    const d = this.disp.get(id);
    if (!d) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -now * 12;
    ctx.beginPath(); ctx.arc(d.x, d.y, 46, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }

  _hoverCard(ctx, state, id) {
    const f = state.fish.find((x) => x.id === id);
    if (!f) return;
    const d = this.disp.get(id) || f;
    const S = SPECIES[f.sp];
    const w = 168, h = 92;
    let x = d.x + 26, y = d.y - h - 10;
    if (x + w > W - 8) x = d.x - w - 26;
    if (y < 8) y = d.y + 26;
    ctx.fillStyle = 'rgba(6,30,48,0.88)';
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px "M PLUS Rounded 1c", system-ui';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`${f.name}`, x + 12, y + 9);
    ctx.font = '12px "M PLUS Rounded 1c", system-ui';
    ctx.fillStyle = f.stage === 2 ? '#ffe28a' : '#a9d8ea';
    ctx.fillText(`${S.name}・${STAGE_NAMES[f.stage]}`, x + 12, y + 28);
    const bars = [
      ['飽食', f.full, '#ffb347'],
      ['心情', f.mood, '#ff7aa8'],
      ['成長', f.stage === 2 ? 100 : f.growth * 100, '#5fe0a0'],
    ];
    bars.forEach(([label, v, c], i) => {
      const by = y + 48 + i * 13;
      ctx.fillStyle = '#d7eef7';
      ctx.fillText(label, x + 12, by - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      roundRect(ctx, x + 46, by + 1, 108, 7, 3.5); ctx.fill();
      ctx.fillStyle = c;
      roundRect(ctx, x + 46, by + 1, Math.max(4, 108 * (v / 100)), 7, 3.5); ctx.fill();
    });
  }

  _cursors(ctx, view, now) {
    for (const c of view.cursors) {
      if (c.x == null) continue;
      const p = this._smooth(c.pid, c.x, c.y, 1 / 30, this.dispC);
      const pulse = 1 + Math.sin(now * 4) * 0.08;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 13 * pulse, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = rgba(c.color, 0.25);
      ctx.beginPath(); ctx.arc(0, 0, 12 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(-4, -4, 3.5, 0, TAU); ctx.fill();
      // 小手指（潛水員手勢）
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.ellipse(10, 12, 4, 7, -0.6, 0, TAU);
      ctx.fill();
      // 名牌
      ctx.font = 'bold 13px "M PLUS Rounded 1c", system-ui';
      const label = c.name + (c.tool ? ` · ${c.tool}` : '');
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = c.color;
      roundRect(ctx, 16, 20, tw, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 24, 31.5);
      ctx.restore();
    }
    // 自己的清潔刷範圍
    if (view.me && view.me.x != null && view.tool === 'scrub') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(view.me.x, view.me.y, 46, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  _floaters(ctx, dt) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      if (f.t > f.life) { this.floaters.splice(i, 1); continue; }
      const k = f.t / f.life;
      const a = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      const s = k < 0.15 ? 0.6 + (k / 0.15) * 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y - f.rise * k);
      ctx.scale(s, s);
      ctx.font = `bold ${f.size}px "M PLUS Rounded 1c", system-ui, "Apple Color Emoji", "Segoe UI Emoji"`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,30,50,0.55)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  // 點擊判定
  hitDrop(state, x, y, hidden) {
    let best = null, bd = 26 * 26;
    for (const d of state.drops) {
      if (hidden && hidden.has(d.id)) continue;
      const p = this.dispD.get(d.id) || d;
      const dd = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  hitFish(state, x, y) {
    let best = null, bd = Infinity;
    for (const f of state.fish) {
      const p = this.disp.get(f.id) || f;
      const L = SPECIES[f.sp].size * STAGE_SCALE[f.stage] + 8;
      const dd = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (dd < L * L && dd < bd) { bd = dd; best = f; }
    }
    return best;
  }
}
