// =========================================================
// 深海彈珠冒險：戰鬥引擎
// 上方戰鬥列（玩家在左、敵人從右邊逼近），下方彈珠台。
// 每回合：瞄準 → 發射 → 每碰一顆釘子累積傷害 → 彈珠掉出底部後結算 → 敵人行動
// =========================================================
import { sfx } from './audio.js';
import { ORBS, RELICS, FOES } from './pegdata.js';

export const BW = 600, BH = 820;
const STRIP = 200;
const LX = BW / 2, LY = STRIP + 18;
const TAU = Math.PI * 2;
const GRAV = 900;
const SPEED = 620;
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const slotX = (pos) => 175 + (pos - 1) * 95;
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// 彈珠在某等級的實際數值
export function orbStat(o) {
  const O = ORBS[o.id];
  const i = Math.max(0, Math.min(2, (o.lvl || 1) - 1));
  const lv = (v) => (Array.isArray(v) ? v[i] : v);
  return {
    ...O, id: o.id, lvl: o.lvl || 1,
    dmg: lv(O.dmg), crit: lv(O.crit),
    split: lv(O.split) || 0, pierce: lv(O.pierce) || 0, poison: lv(O.poison) || 0,
    freeze: lv(O.freeze) || 0, leech: lv(O.leech) || 0, gold: lv(O.gold) || 0,
    floorBounce: lv(O.floorBounce) || 0, swarm: lv(O.swarm) || 0, stack: lv(O.stack) || 0,
    block: lv(O.block) || 0,
  };
}

export function makeFoe(type, pos) {
  const F = FOES[type];
  return { type, pos, ...F, maxHp: F.hp, shield: 0, poison: 0, frozen: 0, turn: 0, shake: 0 };
}

export class PegGame {
  constructor(canvas, run, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.run = run;
    this.hooks = hooks;
    this.particles = [];
    this.texts = [];
    this.aim = Math.PI / 2 - 0.25;
    this.mode = 'idle';
    this.block = 0;
    this.poison = 0;
    this._bind();
    this._resize();
    this.ro = new ResizeObserver(() => this._resize());
    this.ro.observe(canvas.parentElement);
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      try { this._update(dt); this._draw(now / 1000); } catch (e) { console.error(e); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.canvas.removeEventListener('pointermove', this._pm);
    this.canvas.removeEventListener('pointerdown', this._pd);
    window.removeEventListener('pointerup', this._pu);
    window.removeEventListener('keydown', this._kd);
  }

  // ---------------- 遺物工具 ----------------
  has(r) { return this.run.relics.includes(r); }
  R(hook, ...args) {
    for (const id of this.run.relics) {
      const fn = RELICS[id]?.[hook];
      if (typeof fn === 'function') fn(this, ...args);
    }
  }
  sumR(hook, ...args) {
    let s = 0;
    for (const id of this.run.relics) { const fn = RELICS[id]?.[hook]; if (typeof fn === 'function') s += Number(fn(this, ...args)) || 0; }
    return s;
  }
  sumProp(p) { return this.run.relics.reduce((s, id) => s + (Number(RELICS[id]?.[p]) || 0), 0); }
  mulProp(p) { return this.run.relics.reduce((s, id) => s * (Number(RELICS[id]?.[p]) || 1), 1); }
  anyProp(p) { return this.run.relics.some((id) => RELICS[id]?.[p]); }
  heal(n) {
    const before = this.run.hp;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + n);
    if (this.run.hp > before) this.texts.push({ x: 70, y: 70, t: 0, s: `+${this.run.hp - before}`, c: '#86efac' });
  }

  // ---------------- 戰鬥流程 ----------------
  startBattle(group, kind = 'battle', act = 0, bg) {
    this.kind = kind;
    this.act = act;
    this.bg = bg || ['#1b6c8f', '#0c3a57'];
    this.foes = group.map(([type, pos]) => makeFoe(type, pos));
    this.block = 0;
    this.poison = 0;
    this.shotCount = 0;
    this.goldEarned = 0;
    this.tearsEarned = 0;
    this.firstHitShield = false;
    this.discards = 2 + this.sumProp('discardBonus');
    this.particles = [];
    this.texts = [];
    this.shot = null;
    this._layout();
    this.drawPile = shuffle(this.run.deck.map((o) => ({ ...o })));
    this.current = this.drawPile.pop();
    this.R('battleStart');
    this.mode = 'aim';
    this.setAim(Math.PI / 2 - (Math.random() - 0.5) * 0.6);
    this.hooks.onUpdate?.();
  }

  _nextOrb() {
    if (!this.drawPile.length) this.drawPile = shuffle(this.run.deck.map((o) => ({ ...o })));
    this.current = this.drawPile.pop();
  }

  upcoming(n = 3) { return this.drawPile.slice(-n).reverse(); }

  discard() {
    if (this.mode !== 'aim' || this.discards <= 0) return;
    this.discards--;
    this._nextOrb();
    sfx.pop();
    this.hooks.onUpdate?.();
  }

  // ---------------- 彈珠台配置 ----------------
  _layout() {
    const gens = [this._genStagger, this._genDiamond, this._genRings, this._genFunnel, this._genScatter, this._genColumns];
    const gen = this.kind === 'boss' ? this._genRings : gens[Math.floor(Math.random() * gens.length)];
    const pts = gen.call(this);
    this.pegs = pts.map(([x, y]) => ({ x, y, r: 8, type: 'n', base: 'n', hp: 1, gone: false, hit: false, bombHits: 0 }));
    this.rocks = [];
    const nRocks = Math.floor(rnd(0, 4));
    for (let i = 0; i < nRocks; i++) this.rocks.push({ x: rnd(90, BW - 90), y: rnd(STRIP + 200, BH - 160), r: rnd(15, 24) });
    this.pendingSpecial = [];
    this.R('layout');
    this.pegs = this.pegs.filter((p) => !this.rocks.some((rk) => Math.hypot(p.x - rk.x, p.y - rk.y) < rk.r + 16));
    // 基本特殊釘：暴擊 2、刷新 1、炸彈 2、金幣 1；第二章起出現耐久釘
    this._convert('c', 2);
    this._convert('r', 1);
    this._convert('b', 2, true);
    this._convert('g', 1, true);
    if (this.act >= 1) this._convert('d', Math.floor(this.pegs.length * 0.08), true);
    for (const [t, n] of this.pendingSpecial) this._convert(t, n, t !== 'c' && t !== 'r');
    const tearChance = { battle: 0.12, elite: 0.25, boss: 0.4 }[this.kind] || 0.12;
    if (Math.random() < tearChance) this._convert('t', 1, false);
  }

  // 遺物在 layout 時呼叫：排完基本特殊釘後再加
  addSpecial(type, n) { this.pendingSpecial.push([type, n]); }

  _convert(type, n, permanent) {
    const pool = shuffle(this.pegs.filter((p) => !p.gone && p.type === 'n'));
    for (const p of pool.slice(0, n)) {
      p.type = type;
      if (permanent) p.base = type;
      if (type === 'd') p.hp = 2;
    }
  }

  _genStagger() {
    const pts = [];
    for (let r = 0; r < 11; r++) {
      const y = STRIP + 90 + r * 44, off = r % 2 ? 26 : 0;
      for (let x = 44 + off; x < BW - 30; x += 52) if (Math.random() > 0.12) pts.push([x + rnd(-4, 4), y + rnd(-3, 3)]);
    }
    return pts;
  }
  _genDiamond() {
    const pts = [];
    for (const [cx, cy] of [[150, 380], [450, 380], [300, 540], [150, 700], [450, 700]]) {
      for (let i = -3; i <= 3; i++) for (let j = -3 + Math.abs(i); j <= 3 - Math.abs(i); j += 2) pts.push([cx + j * 22, cy + i * 22]);
    }
    for (let x = 60; x < BW; x += 60) pts.push([x, STRIP + 80]);
    return pts;
  }
  _genRings() {
    const pts = [];
    for (const [cx, cy, r, n] of [[300, 470, 130, 22], [300, 470, 70, 12], [130, 680, 70, 12], [470, 680, 70, 12]]) {
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    }
    for (let x = 50; x < BW; x += 50) pts.push([x, STRIP + 85]);
    for (let x = 75; x < BW; x += 75) pts.push([x, BH - 40]);
    return pts;
  }
  _genFunnel() {
    const pts = [];
    for (let r = 0; r < 10; r++) {
      const y = STRIP + 90 + r * 48, half = 260 - r * 18;
      for (let x = 300 - half; x <= 300 + half; x += 46) if (Math.abs(x - 300) > 30 || r % 2) pts.push([x + (r % 2 ? 23 : 0), y]);
    }
    return pts.filter(([x]) => x > 20 && x < BW - 20);
  }
  _genScatter() {
    const pts = [];
    let tries = 0;
    while (pts.length < 90 && tries++ < 3000) {
      const p = [rnd(30, BW - 30), rnd(STRIP + 80, BH - 40)];
      if (pts.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 40)) pts.push(p);
    }
    return pts;
  }
  _genColumns() {
    const pts = [];
    for (let c = 0; c < 7; c++) {
      const x = 60 + c * 80;
      for (let y = STRIP + 90 + (c % 2) * 25; y < BH - 50; y += 50) if (Math.random() > 0.15) pts.push([x, y]);
      if (c < 6) pts.push([x + 40, STRIP + 160 + rnd(0, 380)]);
    }
    return pts;
  }

  _refreshBoard() {
    for (const p of this.pegs) {
      p.gone = false; p.hit = false; p.bombHits = 0;
      p.type = p.base;
      p.hp = p.type === 'd' ? 2 : 1;
    }
    this._convert('c', 2 + (this.has('starfish') ? 1 : 0));
    this._convert('r', 1 + (this.has('clam') ? 1 : 0));
    this.R('refresh');
    this.texts.push({ x: BW / 2, y: STRIP + 60, t: 0, s: '彈珠台刷新！', c: '#7dff9b', big: true });
  }

  // ---------------- 輸入 ----------------
  _bind() {
    const toLocal = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left - this.ox) / this.sc, y: (e.clientY - r.top - this.oy) / this.sc };
    };
    this._pm = (e) => {
      if (this.mode !== 'aim') return;
      if (e.pointerType === 'touch') {
        // 手指：左右拖曳微調角度，手指不會擋住瞄準線
        if (!this.drag) return;
        this.setAim(this.drag.a - (e.clientX - this.drag.x) * 0.006);
      } else {
        const p = toLocal(e);
        this.setAim(Math.atan2(p.y - LY, p.x - LX));
      }
    };
    this._pd = (e) => {
      sfx.unlock();
      if (this.mode !== 'aim') return;
      if (e.pointerType === 'touch') { this.drag = { x: e.clientX, a: this.aim }; return; }
      const p = toLocal(e);
      this.setAim(Math.atan2(p.y - LY, p.x - LX));
      this.pressing = true;
    };
    this._pu = () => {
      // 滑鼠：放開就發射；手指：只調整角度，用「發射」按鈕射出
      if (this.pressing && this.mode === 'aim') this.fire();
      this.pressing = false;
      this.drag = null;
    };
    this._kd = (e) => {
      if (this.mode !== 'aim' || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft') this.nudge(0.02);
      else if (e.key === 'ArrowRight') this.nudge(-0.02);
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.fire(); }
    };
    this.canvas.addEventListener('pointermove', this._pm);
    this.canvas.addEventListener('pointerdown', this._pd);
    window.addEventListener('pointerup', this._pu);
    window.addEventListener('keydown', this._kd);
  }

  setAim(a) {
    if (a < 0.06 && a > -Math.PI / 2) a = 0.06;
    if (a <= -Math.PI / 2 || a > Math.PI - 0.06) a = Math.PI - 0.06;
    this.aim = a;
  }
  // 正值往左、負值往右
  nudge(d) { if (this.mode === 'aim') this.setAim(this.aim + d); }

  _resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    this.canvas.width = Math.round(box.width * dpr);
    this.canvas.height = Math.round(box.height * dpr);
    this.dpr = dpr;
    this.sc = Math.min(box.width / BW, box.height / BH);
    this.ox = (box.width - BW * this.sc) / 2;
    this.oy = (box.height - BH * this.sc) / 2;
  }

  // ---------------- 發射與物理 ----------------
  fire() {
    if (this.mode !== 'aim' || !this.current) return;
    const O = orbStat(this.current);
    const sp = SPEED * this.mulProp('launch');
    const floor = O.floorBounce + (this.anyProp('floorBounce') ? 1 : 0);
    const mk = (a, r) => ({ x: LX, y: LY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, pierce: O.pierce, split: O.split, floor, still: 0 });
    this.balls = O.swarm ? Array.from({ length: O.swarm }, (_, i) => mk(this.aim + (i - (O.swarm - 1) / 2) * 0.1, 5)) : [mk(this.aim, O.big ? 14 : 8)];
    this.shotCount++;
    this.shot = { O, hits: 0, crit: !!O.alwaysCrit, refresh: !!O.refresh, bonus: 0, t: 0, aoe: !!O.aoe, extraPoison: 0 };
    this.R('shotStart', this.shot);
    for (const p of this.pegs) p.hit = false;
    this.mode = 'shoot';
    sfx.tap();
    this.hooks.onUpdate?.();
  }

  _physics(dt) {
    const O = this.shot.O;
    const g = GRAV * (O.heavy ? 1.5 : 1) * this.mulProp('gravity');
    const e = O.bouncy ? 0.95 : 0.72;
    const magnet = O.magnet ? 700 : this.anyProp('magnetAll') ? 220 : 0;
    for (let bi = 0; bi < this.balls.length; bi++) {
      const b = this.balls[bi];
      b.vy += g * dt;
      if (magnet) {
        let best = null, bd = 220 * 220;
        for (const p of this.pegs) if (!p.gone && p.type === 'c') { const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2; if (d < bd) { bd = d; best = p; } }
        if (best) { const d = Math.sqrt(bd) || 1; b.vx += ((best.x - b.x) / d) * magnet * dt; b.vy += ((best.y - b.y) / d) * magnet * dt; }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.9; }
      if (b.x > BW - b.r) { b.x = BW - b.r; b.vx = -Math.abs(b.vx) * 0.9; }
      if (b.y < STRIP + b.r && b.vy < 0) { b.y = STRIP + b.r; b.vy = Math.abs(b.vy) * 0.8; }
      if (b.y > BH - b.r && b.floor > 0) { b.floor--; b.y = BH - b.r; b.vy = -Math.abs(b.vy) * 0.85 - 280; this._burst(b.x, BH - 4, '#f0a7ff', 6); }
      for (const rk of this.rocks) this._bounce(b, rk.x, rk.y, rk.r, 0.6);
      for (const p of this.pegs) {
        if (p.gone) continue;
        const dx = b.x - p.x, dy = b.y - p.y, rr = b.r + p.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        const first = !p.hit;
        if (first) this._hitPeg(p, b);
        if (p.gone) continue;
        if (b.pierce > 0 && p.type !== 'b') { if (first) b.pierce--; continue; }
        this._bounce(b, p.x, p.y, p.r, e);
      }
      const spd = Math.hypot(b.vx, b.vy);
      if (spd > 1150) { b.vx *= 1150 / spd; b.vy *= 1150 / spd; }
      if (spd < 25) { b.still += dt; if (b.still > 1.2) { b.vx += rnd(-140, 140); b.vy -= 80; b.still = 0; } } else b.still = 0;
    }
    this.balls = this.balls.filter((b) => b.y < BH + 20);
  }

  _bounce(b, px, py, pr, e) {
    const dx = b.x - px, dy = b.y - py;
    const d = Math.hypot(dx, dy) || 0.001;
    const rr = b.r + pr;
    if (d >= rr) return;
    const nx = dx / d, ny = dy / d;
    b.x = px + nx * rr; b.y = py + ny * rr;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.vx += rnd(-12, 12); }
  }

  _explode(p) {
    p.gone = true;
    const dmg = 20 + this.sumR('bombDamage');
    this.shot.bonus += dmg;
    this._burst(p.x, p.y, '#ffb347', 26);
    this.texts.push({ x: p.x, y: p.y, t: 0, s: `爆炸 +${dmg}`, c: '#ffb347' });
    for (const o of this.balls) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 130) { o.vx += (dx / d) * 520; o.vy += (dy / d) * 520 - 200; }
    }
    sfx.tap();
  }

  _hitPeg(p, b) {
    p.hit = true;
    const s = this.shot;
    if (p.type === 'b') {
      p.bombHits++;
      sfx.bubble(0.15);
      if (p.bombHits >= 2 || s.O.bombInstant || this.anyProp('bombInstant')) this._explode(p);
      return;
    }
    if (p.type === 'k') { p.gone = true; this._burst(p.x, p.y, '#333', 6); return; } // 墨汁釘：沒有傷害
    s.hits++;
    if (p.type === 't') {
      p.type = 'n'; p.base = 'n';
      this.tearsEarned++;
      this.run.tears++;
      sfx.pearl();
      this._burst(p.x, p.y, '#ff8fd0', 22);
      this.texts.push({ x: p.x, y: p.y - 10, t: 0, s: '+1 人魚之淚', c: '#ffb3e1', big: true });
    } else if (p.type === 'c') { s.crit = true; sfx.coin(); this._burst(p.x, p.y, '#ffd84a', 10); }
    else if (p.type === 'r') { s.refresh = true; sfx.chime(); this._burst(p.x, p.y, '#7dff9b', 12); }
    else if (p.type === 'g') {
      const gold = Math.round(3 * this.mulProp('goldMul'));
      this.run.gold += gold; this.goldEarned += gold;
      sfx.coin();
      this.texts.push({ x: p.x, y: p.y, t: 0, s: `+${gold} 沙錢`, c: '#ffc93c' });
    } else sfx.bubble(0.06);
    this.R('pegHit', s, p);
    if (b.split > 1) {
      const n = b.split;
      b.split = 0;
      const sp = Math.hypot(b.vx, b.vy), a0 = Math.atan2(b.vy, b.vx);
      for (let i = 1; i < n; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * 0.7 * Math.ceil(i / 2);
        this.balls.push({ ...b, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, split: 0 });
      }
    }
  }

  shotDamage(s = this.shot) {
    const O = s.O;
    const base = (s.crit ? O.crit + this.sumProp('critPegBonus') : O.dmg) + this.sumProp('pegBonus');
    const v = s.hits * base + Math.floor((O.stack || 0) * (s.hits * (s.hits - 1)) / 2) + s.bonus;
    const d = { v };
    this.R('shotDamage', s, d);
    return Math.max(0, Math.round(d.v));
  }

  _endShot() {
    const s = this.shot;
    const O = s.O;
    for (const p of this.pegs) {
      if (!p.hit || p.type === 'b' || p.gone) continue;
      p.hp--;
      if (p.hp <= 0) p.gone = true;
    }
    const dmg = this.shotDamage(s);
    if (O.gold) {
      const g = Math.round(Math.floor(s.hits / O.gold) * this.mulProp('goldMul'));
      if (g) { this.run.gold += g; this.goldEarned += g; this.texts.push({ x: BW / 2, y: STRIP + 40, t: 0, s: `+${g} 沙錢`, c: '#ffc93c' }); }
    }
    if (O.leech && s.hits >= O.leech) this.heal(Math.floor(s.hits / O.leech));
    if (O.block) { const bl = Math.floor(s.hits / O.block); if (bl) { this.block += bl; this.texts.push({ x: 70, y: 110, t: 0, s: `格擋 +${bl}`, c: '#e7d3b0' }); } }
    if (s.refresh) this._refreshBoard();
    else if (this.pegs.filter((p) => !p.gone && p.type !== 'k').length < this.pegs.length * 0.15) this._refreshBoard();
    this.pending = { dmg, s };
    this.mode = 'resolve';
    this.timer = 0;
  }

  _damageFoe(f, amount, pierce) {
    let n = amount;
    if (!pierce) {
      n = Math.max(0, n - (f.armor || 0));
      const sh = Math.min(f.shield, n);
      f.shield -= sh;
      n -= sh;
    }
    f.hp = Math.max(0, f.hp - n);
    f.shake = 0.4;
    if (f.thorns && amount > 0) this.hurtPlayer(f.thorns, true);
    if (f.hp <= 0) { this.R('kill', f); this._burst(slotX(f.pos), 140, f.color, 20); }
    return n;
  }

  _applyDamage() {
    const { dmg, s } = this.pending;
    const O = s.O;
    const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    if (!alive.length) return;
    const targets = s.aoe ? alive : [O.target === 'last' ? alive[alive.length - 1] : alive[0]];
    for (const f of targets) {
      const real = this._damageFoe(f, dmg, O.armorPierce);
      this.texts.push({ x: slotX(f.pos), y: 90, t: 0, s: `-${real}`, c: s.crit ? '#ffd84a' : '#ffffff', big: true });
      if (O.poison && s.hits >= O.poison) f.poison += Math.floor(s.hits / O.poison);
      if (s.extraPoison) f.poison += s.extraPoison;
      if (O.freeze && s.hits > 0) f.frozen += O.freeze + this.sumProp('freezeBonus');
    }
    if (O.chain && !s.aoe) {
      const next = alive.find((f) => f !== targets[0] && f.hp > 0);
      if (next) {
        const c = Math.floor(dmg * (this.anyProp('chainFull') ? 1 : 0.5));
        const real = this._damageFoe(next, c, O.armorPierce);
        this.texts.push({ x: slotX(next.pos), y: 110, t: 0, s: `連鎖 -${real}`, c: '#fde047' });
      }
    }
    sfx.tap();
  }

  hurtPlayer(n, raw) {
    let dmg = n;
    if (!raw) {
      for (const id of this.run.relics) { const fn = RELICS[id]?.hurt; if (fn) dmg = fn(this, dmg); }
      if (this.firstHitShield && dmg > 0) { this.firstHitShield = false; this.texts.push({ x: 70, y: 90, t: 0, s: '鱗甲擋下了', c: '#e7d3b0' }); return; }
      const bl = Math.min(this.block, dmg);
      this.block -= bl;
      dmg -= bl;
      if (dmg <= 0) { this.texts.push({ x: 70, y: 90, t: 0, s: '格擋', c: '#e7d3b0' }); return; }
    }
    this.run.hp = Math.max(0, this.run.hp - dmg);
    this.hurt = 0.4;
    this.texts.push({ x: 70, y: 90, t: 0, s: `-${dmg}`, c: '#ff6b6b', big: true });
    this._checkBell();
  }

  _checkBell() {
    if (this.run.hp <= 0 && this.has('bell') && !this.run.bellUsed) {
      this.run.bellUsed = true;
      this.run.hp = 1;
      this.texts.push({ x: 110, y: 60, t: 0, s: '潛水鐘救了你！', c: '#fde047', big: true });
    }
  }

  _freePos(from) {
    for (let p = from; p >= 1; p--) if (!this.foes.some((o) => o.hp > 0 && o.pos === p)) return p;
    return 0;
  }

  _enemyTurn() {
    const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    for (const f of alive) {
      if (f.hp <= 0) continue;
      f.turn++;
      if (f.poison > 0) {
        const pd = f.poison + this.sumProp('poisonBonus');
        f.hp = Math.max(0, f.hp - pd);
        f.poison--;
        this.texts.push({ x: slotX(f.pos), y: 70, t: 0, s: `毒 -${pd}`, c: '#7bd84a' });
        if (f.hp <= 0) { this.R('kill', f); continue; }
      }
      if (f.frozen > 0) { f.frozen--; this.texts.push({ x: slotX(f.pos), y: 70, t: 0, s: '冰凍', c: '#b9f0ff' }); continue; }
      if (f.shieldGain) f.shield += f.shieldGain;
      if (f.heal) {
        const hurtOne = this.foes.filter((o) => o.hp > 0 && o.hp < o.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (hurtOne) { hurtOne.hp = Math.min(hurtOne.maxHp, hurtOne.hp + f.heal); this.texts.push({ x: slotX(hurtOne.pos), y: 70, t: 0, s: `+${f.heal}`, c: '#86efac' }); }
      }
      if (f.summon && f.turn % f.summon[1] === 0 && this.foes.filter((o) => o.hp > 0).length < 5) {
        const pos = this._freePos(5);
        if (pos) { this.foes.push(makeFoe(f.summon[0], pos)); this.texts.push({ x: slotX(pos), y: 60, t: 0, s: '召喚！', c: '#ff9ccb' }); }
      }
      if (f.bombs && f.turn % f.bombs[1] === 0) { this._convert('b', f.bombs[0], false); this.texts.push({ x: BW / 2, y: STRIP + 60, t: 0, s: '台上出現了炸彈！', c: '#ffb347' }); }
      if (f.ink && f.turn % f.ink[1] === 0) { this._convert('k', f.ink[0], false); this.texts.push({ x: BW / 2, y: STRIP + 60, t: 0, s: '墨汁蓋住了釘子！', c: '#a3a3a3' }); }
      if (f.explode) {
        if (f.pos <= 1) {
          this.hurtPlayer(f.atk);
          f.hp = 0;
          this._burst(slotX(f.pos), 140, '#ffb347', 30);
          this.texts.push({ x: slotX(f.pos), y: 70, t: 0, s: '自爆！', c: '#ffb347' });
          continue;
        }
      } else if (f.pos <= (f.range || 1)) {
        this.hurtPlayer(f.atk);
        if (f.poisonHit) this.poison += f.poisonHit;
        continue;
      }
      if (!f.static) {
        for (let k = 0; k < (f.speed || 1); k++) {
          if (f.pos > 1 && !this.foes.some((o) => o !== f && o.hp > 0 && o.pos === f.pos - 1)) f.pos--;
        }
      }
    }
    this.block = 0;
  }

  _playerTurnStart() {
    if (this.poison > 0) {
      const pd = this.poison;
      this.poison--;
      this.run.hp = Math.max(0, this.run.hp - pd);
      this.texts.push({ x: 70, y: 110, t: 0, s: `毒 -${pd}`, c: '#7bd84a' });
      this._checkBell();
    }
    this.R('turnStart');
  }

  intent(f) {
    if (f.frozen > 0) return '冰凍中';
    if (f.explode) return f.pos <= 1 ? `自爆 ${f.atk}` : '靠近中';
    if (f.pos <= (f.range || 1)) return `攻擊 ${f.atk}${f.poisonHit ? `・毒${f.poisonHit}` : ''}`;
    return f.static ? '待命' : '前進';
  }

  // ---------------- 每幀 ----------------
  _update(dt) {
    if (this.mode === 'shoot') {
      const steps = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < steps; i++) this._physics(dt / steps);
      this.shot.t += dt;
      if (!this.balls.length || this.shot.t > 15) this._endShot();
    } else if (this.mode === 'resolve') {
      this.timer += dt;
      if (this.timer > 0.3 && !this.pending.done) { this.pending.done = true; this._applyDamage(); }
      if (this.timer > 0.85) {
        if (this.foes.every((f) => f.hp <= 0)) this._win();
        else if (this.run.hp <= 0) this._lose();
        else { this.mode = 'enemy'; this.timer = 0; this._enemyTurn(); }
      }
    } else if (this.mode === 'enemy') {
      this.timer += dt;
      if (this.timer > 0.7) {
        if (this.foes.every((f) => f.hp <= 0)) { this._win(); return; }
        if (this.run.hp > 0) this._playerTurnStart();
        if (this.run.hp <= 0) this._lose();
        else { this._nextOrb(); this.mode = 'aim'; this.hooks.onUpdate?.(); }
      }
    }
    for (const f of this.foes || []) f.shake = Math.max(0, f.shake - dt);
    this.hurt = Math.max(0, (this.hurt || 0) - dt);
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.t += dt; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < 1.2);
  }

  _lose() {
    this.mode = 'lost';
    this.hooks.onLose?.();
  }

  _win() {
    this.mode = 'won';
    this.R('battleEnd');
    if (this.kind === 'boss' && Math.random() < 0.5) {
      this.run.tears++;
      this.tearsEarned++;
      this.texts.push({ x: BW / 2, y: 110, t: 0, s: 'Boss 掉落：人魚之淚！', c: '#ffb3e1', big: true });
    }
    sfx.chime();
    this.hooks.onBattleWon?.({ kind: this.kind, gold: this.goldEarned, tears: this.tearsEarned });
  }

  _burst(x, y, color, n) {
    if (coarse) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rnd(60, 220);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0, life: rnd(0.4, 0.8), color });
    }
  }

  // 瞄準線：模擬到第 N 次碰撞（遺物「海鷗羽毛」為 2 次）
  _preview() {
    const pts = [];
    const O = orbStat(this.current);
    let x = LX, y = LY;
    const sp = SPEED * this.mulProp('launch');
    let vx = Math.cos(this.aim) * sp, vy = Math.sin(this.aim) * sp;
    const g = GRAV * (O.heavy ? 1.5 : 1) * this.mulProp('gravity');
    const maxHits = this.anyProp('preview') ? 2 : 1;
    const dt = 1 / 60;
    let hits = 0;
    const touched = new Set();
    for (let i = 0; i < 150 && hits < maxHits; i++) {
      vy += g * dt; x += vx * dt; y += vy * dt;
      if (x < 8 || x > BW - 8) { vx = -vx; x = Math.max(8, Math.min(BW - 8, x)); }
      pts.push([x, y]);
      if (y > BH) break;
      for (const p of this.pegs) {
        if (p.gone || touched.has(p)) continue;
        const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
        if (d < p.r + 8) {
          touched.add(p); hits++;
          const nx = dx / d, ny = dy / d, vn = vx * nx + vy * ny;
          if (vn < 0) { vx -= 1.72 * vn * nx; vy -= 1.72 * vn * ny; }
          break;
        }
      }
      if (this.rocks.some((r) => Math.hypot(r.x - x, r.y - y) < r.r + 8)) break;
    }
    return pts;
  }

  // ---------------- 繪製 ----------------
  _draw(now) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#031423';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.foes) return;
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.sc, this.sc);
    ctx.save();
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(0, 0, BW, BH, 18); else ctx.rect(0, 0, BW, BH); ctx.clip();

    let g = ctx.createLinearGradient(0, 0, 0, STRIP);
    g.addColorStop(0, this.bg[0]); g.addColorStop(1, this.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, BW, STRIP);
    ctx.fillStyle = this.act === 2 ? '#3b3552' : this.act === 1 ? '#e7b9a8' : '#d9c08a';
    ctx.fillRect(0, STRIP - 26, BW, 26);
    g = ctx.createLinearGradient(0, STRIP, 0, BH);
    g.addColorStop(0, '#0a2f4a'); g.addColorStop(1, '#04192b');
    ctx.fillStyle = g; ctx.fillRect(0, STRIP, BW, BH - STRIP);

    this._drawBattle(ctx, now);
    this._drawBoard(ctx, now);

    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      ctx.globalAlpha = 1 - t.t / 1.2;
      ctx.font = `800 ${t.big ? 28 : 18}px "M PLUS Rounded 1c", system-ui`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,20,40,0.8)';
      ctx.strokeText(t.s, t.x, t.y - t.t * 40);
      ctx.fillStyle = t.c; ctx.fillText(t.s, t.x, t.y - t.t * 40);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _drawBattle(ctx, now) {
    const base = STRIP - 30;
    const hx = 70, hy = base - 34 + Math.sin(now * 2) * 3;
    ctx.save();
    if (this.hurt > 0) ctx.translate(Math.sin(now * 80) * 4, 0);
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath(); ctx.arc(hx, hy, 28, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy - 4, 34, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 10, hy - 6, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#10202c'; ctx.beginPath(); ctx.arc(hx + 12, hy - 6, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a5c';
    ctx.beginPath(); ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 42, hy - 12); ctx.lineTo(hx - 42, hy + 12); ctx.fill();
    ctx.restore();
    this._hpBar(ctx, hx - 40, base + 4, 80, this.run.hp, this.run.maxHp, '#4ade80');
    this._status(ctx, hx - 40, base - 84, [[this.block, '盾', '#e7d3b0'], [this.poison, '毒', '#7bd84a']]);

    for (const f of this.foes) {
      if (f.hp <= 0) continue;
      const x = slotX(f.pos) + (f.shake > 0 ? Math.sin(now * 90) * 5 : 0);
      this._drawFoe(ctx, f, x, base, now);
      this._hpBar(ctx, x - 36, base + 4, 72, f.hp, f.maxHp, '#ff6b6b');
      ctx.font = '700 12px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'center';
      const top = f.boss ? base - 148 : f.elite ? base - 108 : base - 86;
      ctx.fillStyle = '#fff4c2';
      ctx.fillText(f.name, x, top - 14);
      ctx.fillStyle = f.frozen ? '#b9f0ff' : '#ffd1d1';
      ctx.fillText(this.intent(f), x, top);
      this._status(ctx, x - 36, top + 4, [[f.shield, '盾', '#93c5fd'], [f.armor || 0, '甲', '#cbd5e1'], [f.poison, '毒', '#7bd84a'], [f.frozen, '凍', '#b9f0ff']]);
    }
  }

  _status(ctx, x, y, list) {
    let dx = 0;
    ctx.font = '700 11px system-ui';
    for (const [v, label, c] of list) {
      if (!v) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x + dx, y, 34, 14);
      ctx.fillStyle = c; ctx.textAlign = 'left';
      ctx.fillText(`${label}${v}`, x + dx + 3, y + 11);
      dx += 37;
    }
  }

  _drawFoe(ctx, f, x, base, now) {
    const s = f.boss ? 1.5 : f.elite ? 1.25 : 1;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = f.color;
    const eyes = (x1, y1, x2, y2, r = 6) => this._eyes(ctx, x1, y1, x2, y2, r);
    switch (f.look) {
      case 'urchin': {
        const y = -30;
        ctx.lineWidth = 3;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + now * 0.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 16, y + Math.sin(a) * 16); ctx.lineTo(Math.cos(a) * 30, y + Math.sin(a) * 30); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(0, y, 20, 0, TAU); ctx.fill();
        eyes(-7, y - 3, 7, y - 3);
        break;
      }
      case 'crab': {
        ctx.beginPath(); ctx.ellipse(0, -22, 30, 20, 0, Math.PI, 0); ctx.fill();
        ctx.fillRect(-30, -24, 60, 8);
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 34, -38 + Math.sin(now * 3 + sd) * 2, 12, 9, sd * 0.5, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#9aa4b0'; ctx.fillRect(-20, -46, 40, 6);
        eyes(-9, -50, 9, -50);
        break;
      }
      case 'jelly': {
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 7, -30); for (let k = 1; k <= 4; k++) ctx.lineTo(-14 + i * 7 + Math.sin(now * 3 + i + k) * 4, -30 + k * 7); ctx.stroke(); }
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(0, -36, 22, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
        eyes(-7, -42, 7, -42, 5);
        break;
      }
      case 'hermit': {
        ctx.fillStyle = '#e7d3b0';
        ctx.beginPath(); ctx.arc(-6, -40, 26, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#b08a5a'; ctx.lineWidth = 3;
        ctx.beginPath(); for (let i = 0; i < 30; i++) { const a = i * 0.4, r = 22 * (1 - i / 32); const px = -6 + Math.cos(a) * r, py = -40 + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.ellipse(18, -18, 16, 12, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(32, -30, 9, 7, 0.4, 0, TAU); ctx.fill();
        eyes(14, -30, 24, -30, 4);
        break;
      }
      case 'puffer': {
        const puff = 1 + Math.max(0, Math.sin(now * 2)) * 0.1;
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18 * puff, -26 + Math.sin(a) * 18 * puff); ctx.lineTo(Math.cos(a) * 24 * puff, -26 + Math.sin(a) * 24 * puff); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(0, -26, 19 * puff, 0, TAU); ctx.fill();
        if (f.explode) { ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(0, -48, 3 + Math.sin(now * 12) * 1.5, 0, TAU); ctx.fill(); }
        eyes(-7, -30, 7, -30, 5);
        break;
      }
      case 'lion': {
        ctx.lineWidth = 3;
        for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + i * 0.3; ctx.strokeStyle = i % 2 ? '#fff' : f.color; ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(Math.cos(a) * 34, -28 + Math.sin(a) * 34); ctx.stroke(); }
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.ellipse(0, -26, 22, 14, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; for (const bx of [-8, 4]) ctx.fillRect(bx, -38, 3, 24);
        eyes(-12, -28, -12, -28, 5);
        break;
      }
      case 'ray': {
        const flap = Math.sin(now * 3) * 8;
        ctx.beginPath(); ctx.moveTo(-36, -24 + flap); ctx.quadraticCurveTo(0, -50, 36, -24 + flap); ctx.quadraticCurveTo(0, -10, -36, -24 + flap); ctx.fill();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 0); ctx.stroke();
        eyes(-8, -32, 8, -32, 4);
        break;
      }
      case 'eel': {
        ctx.lineWidth = 16; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) { const yy = -10 - i * 6; const xx = Math.sin(now * 3 + i * 0.7) * 10; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
        ctx.stroke();
        const hxx = Math.sin(now * 3 + 7) * 10;
        if (f.boss) { ctx.fillStyle = '#fff59d'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(hxx - 10 + i * 10, -84, 3, 0, TAU); ctx.fill(); } }
        eyes(hxx - 6, -72, hxx + 6, -72);
        break;
      }
      case 'anemone': {
        ctx.lineWidth = 5; ctx.lineCap = 'round';
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i - 4.5) * 0.2 + Math.sin(now * 1.5 + i) * 0.1; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(Math.cos(a) * 34, -14 + Math.sin(a) * 34); ctx.stroke(); }
        ctx.fillStyle = '#c2185b'; ctx.beginPath(); ctx.ellipse(0, -10, 22, 12, 0, 0, TAU); ctx.fill();
        eyes(-7, -12, 7, -12, 4);
        break;
      }
      case 'angler': {
        ctx.beginPath(); ctx.ellipse(0, -28, 28, 22, 0, 0, TAU); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#9aa4b0';
        ctx.beginPath(); ctx.moveTo(-8, -48); ctx.quadraticCurveTo(-26, -76, -40, -60); ctx.stroke();
        ctx.fillStyle = `rgba(255,241,118,${0.6 + Math.sin(now * 4) * 0.3})`;
        ctx.beginPath(); ctx.arc(-40, -58, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-22 + i * 5, -22); ctx.lineTo(-20 + i * 5, -14); ctx.lineTo(-18 + i * 5, -22); ctx.fill(); }
        eyes(-12, -36, -12, -36, 6);
        break;
      }
      case 'shark': {
        ctx.beginPath(); ctx.ellipse(0, -28, 40, 16, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-4, -42); ctx.lineTo(8, -66); ctx.lineTo(16, -40); ctx.fill();
        ctx.beginPath(); ctx.moveTo(36, -28); ctx.lineTo(54, -46); ctx.lineTo(50, -24); ctx.lineTo(56, -10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-6, -20, 30, 7, 0, 0, TAU); ctx.fill();
        eyes(-26, -32, -26, -32, 5);
        break;
      }
      case 'octo': {
        ctx.lineWidth = 7; ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) { const bx = (i - 3.5) * 8; ctx.beginPath(); ctx.moveTo(bx, -24); ctx.quadraticCurveTo(bx * 2 + Math.sin(now * 2 + i) * 8, -8, bx * 2.4, 0); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(-16, -44, 18, 22, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(16, -44, 18, 22, 0, 0, TAU); ctx.fill();
        eyes(-22, -42, -10, -42, 4); eyes(10, -42, 22, -42, 4);
        break;
      }
      case 'squid': {
        ctx.lineWidth = 9; ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) { const bx = (i - 3.5) * 10; ctx.beginPath(); ctx.moveTo(bx, -40); ctx.quadraticCurveTo(bx * 2 + Math.sin(now * 2 + i) * 12, -10, bx * 2.6 + Math.sin(now * 2.5 + i) * 10, 0); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(0, -80, 40, 52, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-40, -110); ctx.lineTo(0, -150); ctx.lineTo(40, -110); ctx.fill();
        eyes(-15, -72, 15, -72, 9);
        break;
      }
      default:
        ctx.beginPath(); ctx.arc(0, -26, 20, 0, TAU); ctx.fill();
        eyes(-7, -30, 7, -30);
    }
    if (f.frozen > 0) { ctx.fillStyle = 'rgba(185,240,255,0.35)'; ctx.fillRect(-40, -90, 80, 90); }
    ctx.restore();
  }

  _eyes(ctx, x1, y1, x2, y2, r = 6) {
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#10202c'; ctx.beginPath(); ctx.arc(x - r * 0.25, y, r * 0.55, 0, TAU); ctx.fill();
    }
  }

  _hpBar(ctx, x, y, w, v, max, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = color; ctx.fillRect(x, y, (w * Math.max(0, v)) / max, 12);
    ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(`${v}/${max}`, x + w / 2, y + 10);
  }

  _drawBoard(ctx, now) {
    for (const rk of this.rocks) {
      ctx.fillStyle = '#4b5a6b';
      ctx.beginPath(); ctx.arc(rk.x, rk.y, rk.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.beginPath(); ctx.arc(rk.x - rk.r * 0.3, rk.y - rk.r * 0.3, rk.r * 0.35, 0, TAU); ctx.fill();
    }
    const COL = { n: '#8fd3ff', c: '#ffd84a', r: '#6dff9b', b: '#2b2f38', g: '#ffc93c', d: '#5eead4', k: '#111318' };
    for (const p of this.pegs) {
      if (p.gone) continue;
      ctx.globalAlpha = p.hit && p.type !== 'b' && !(p.type === 'd' && p.hp > 1) ? 0.35 : 1;
      if (p.type === 't') {
        ctx.fillStyle = `rgba(255,143,208,${0.3 + Math.sin(now * 5) * 0.15})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff8fd0';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 13); ctx.quadraticCurveTo(p.x + 10, p.y, p.x, p.y + 9); ctx.quadraticCurveTo(p.x - 10, p.y, p.x, p.y - 13); ctx.fill();
        continue;
      }
      const col = COL[p.type] || COL.n;
      if (p.type === 'c' || p.type === 'r') {
        ctx.fillStyle = col + '55';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 5 + Math.sin(now * 4) * 1.5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + (p.type === 'b' ? 3 : 0), 0, TAU); ctx.fill();
      if (p.type === 'b') {
        ctx.strokeStyle = p.bombHits ? '#ff6b3d' : '#ffb347'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x + 5, p.y - 8); ctx.quadraticCurveTo(p.x + 12, p.y - 16, p.x + 8, p.y - 20); ctx.stroke();
        if (p.bombHits) { ctx.fillStyle = '#ff6b3d'; ctx.beginPath(); ctx.arc(p.x + 8, p.y - 20, 3 + Math.sin(now * 20) * 1.5, 0, TAU); ctx.fill(); }
      } else if (p.type === 'g') {
        ctx.fillStyle = '#8a5a00'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('$', p.x, p.y + 3.5);
      } else if (p.type === 'd') {
        ctx.strokeStyle = '#ccfbf1'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3, 0, TAU); ctx.stroke();
        if (p.hp > 1) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, 0, TAU); ctx.stroke(); }
      } else if (p.type === 'k') {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath(); ctx.arc(p.x + 3, p.y - 3, 4, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(p.x - 2.5, p.y - 2.5, 2.5, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#d9c08a';
    ctx.beginPath(); ctx.arc(LX, LY - 6, 16, 0, Math.PI); ctx.fill();
    if (this.mode === 'aim' && this.current) {
      const pts = this._preview();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      pts.forEach(([x, y], i) => { if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); } });
      this._orb(ctx, LX, LY, this.current.id, 8);
    }
    if (this.mode === 'shoot') for (const b of this.balls) this._orb(ctx, b.x, b.y, this.shot.O.id, b.r);

    if (this.shot && (this.mode === 'shoot' || this.mode === 'resolve')) {
      const dmg = this.shotDamage();
      ctx.font = '800 24px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'right';
      ctx.fillStyle = this.shot.crit ? '#ffd84a' : '#ffffff';
      ctx.fillText(`${this.shot.crit ? '暴擊 ' : ''}${dmg}`, BW - 16, STRIP + 34);
    }
  }

  _orb(ctx, x, y, id, r = 8) {
    const O = ORBS[id];
    if (!O) return;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1, x, y, r + 1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, O.color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
}
