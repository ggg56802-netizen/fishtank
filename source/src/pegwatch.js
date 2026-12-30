// =========================================================
// 深海彈珠冒險：觀戰畫面
// 把隊友傳來的快照畫成跟本人一樣的彈珠台；彈珠位置會平滑補間
// =========================================================
import { PegDraw, BW, BH, LX, LY } from './pegdraw.js';
import { ORBS } from './pegdata.js';

const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, n = 40) => String(v ?? '').slice(0, n);
const col = (v) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v : '#ffffff');

export class PegWatch extends PegDraw {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.texts = [];
    this.foes = null;
    this.pegs = [];
    this.rocks = [];
    this.balls = [];
    this.run = { hp: 0, maxHp: 1 };
    this.fx = { thorns: 0 };
    this.thornsTurn = 0;
    this.snap = {};
    this._resize();
    this.ro = new ResizeObserver(() => this._resize());
    this.ro.observe(canvas.parentElement);
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      try { this._tick(dt); this._draw(now / 1000); } catch (e) { console.error(e); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this._unbind?.();
  }

  // 一起玩：在畫面上瞄準／發射，交給主控的人執行
  bindInput(cb) {
    const c = this.canvas;
    let last = 0, drag = null, pressing = false;
    const clampAim = (a) => {
      if (a < 0.06 && a > -Math.PI / 2) a = 0.06;
      if (a <= -Math.PI / 2 || a > Math.PI - 0.06) a = Math.PI - 0.06;
      return a;
    };
    const local = (e) => {
      const r = c.getBoundingClientRect();
      return { x: (e.clientX - r.left - this.ox) / this.sc, y: (e.clientY - r.top - this.oy) / this.sc };
    };
    const can = () => this.foes && this.mode === 'aim';
    const send = (a, force) => {
      this.localAim = a;
      const now = performance.now();
      if (force || now - last > 70) { last = now; cb.aim(a); }
    };
    const pm = (e) => {
      if (!can()) return;
      if (e.pointerType === 'touch') { if (drag) send(clampAim(drag.a - (e.clientX - drag.x) * 0.006)); }
      else { const p = local(e); send(clampAim(Math.atan2(p.y - LY, p.x - LX))); }
    };
    const pd = (e) => {
      if (!can()) return;
      if (e.pointerType === 'touch') { drag = { x: e.clientX, a: num(this.snap.aim, Math.PI / 2) }; return; }
      const p = local(e);
      send(clampAim(Math.atan2(p.y - LY, p.x - LX)), true);
      pressing = true;
    };
    const pu = () => {
      if (pressing && can()) cb.fire(this.localAim);
      pressing = false;
      if (drag && this.localAim != null) cb.aim(this.localAim);
      drag = null;
    };
    c.addEventListener('pointermove', pm);
    c.addEventListener('pointerdown', pd);
    window.addEventListener('pointerup', pu);
    this._unbind = () => {
      c.removeEventListener('pointermove', pm);
      c.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointerup', pu);
    };
  }

  _resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    this.canvas.width = Math.max(1, Math.round(box.width * dpr));
    this.canvas.height = Math.max(1, Math.round(box.height * dpr));
    this.dpr = dpr;
    this.sc = Math.min(box.width / BW, box.height / BH) || 0.01;
    this.ox = (box.width - BW * this.sc) / 2;
    this.oy = (box.height - BH * this.sc) / 2;
  }

  // 套用一份快照；run 是 HP 等資訊，g 是戰鬥畫面（沒有時表示在選單裡）
  apply(live) {
    this.run = { hp: num(live.hp), maxHp: Math.max(1, num(live.maxHp, 1)) };
    const g = live.g;
    if (!g || typeof g !== 'object') { this.foes = null; this.balls = []; return; }
    this.snap = g;
    this.mode = str(g.m, 10);
    this.act = num(g.act);
    this.kind = str(g.kind, 10);
    this.bg = Array.isArray(g.bg) ? [col(g.bg[0]), col(g.bg[1])] : ['#1b6c8f', '#0c3a57'];
    this.block = num(g.block); this.poison = num(g.poison); this.burn = num(g.burn); this.thornsTurn = num(g.thorns);
    if (g.hurt) this.hurt = 0.4;
    const old = new Map((this.foes || []).map((f) => [`${f.type}@${f.pos}`, f]));
    this.foes = (Array.isArray(g.foes) ? g.foes : []).slice(0, 8).map((f) => {
      const o = {
        type: str(f.type, 20), name: str(f.name, 12), color: col(f.color), look: str(f.look, 12), pos: Math.max(1, Math.min(5, num(f.pos, 1))),
        hp: num(f.hp), maxHp: Math.max(1, num(f.maxHp, 1)), shield: num(f.shield), poison: num(f.poison), burn: num(f.burn), frozen: num(f.frozen),
        weak: num(f.weak), vuln: num(f.vuln), armor: num(f.armor), boss: !!f.boss, elite: !!f.elite, explode: !!f.explode, it: str(f.it, 20), shake: 0, lunge: 0,
      };
      const prev = old.get(`${o.type}@${o.pos}`);
      if (prev) o.shake = prev.hp > o.hp ? 0.4 : prev.shake;
      if (prev) o.lunge = f.ln && !(prev.lunge > 0) && !prev.ln ? 0.35 : prev.lunge;
      o.ln = !!f.ln;
      return o;
    });
    this.pegs = (Array.isArray(g.pegs) ? g.pegs : []).slice(0, 400).map(([x, y, c]) => {
      c = str(c, 6);
      return { x: num(x), y: num(y), r: c[0] === 'u' ? 13 : 8, type: c[0] || 'n', hit: c.includes('h'), hp: c.includes('2') ? 2 : 1, bombHits: c.includes('!') ? 1 : 0, flash: c.includes('f') ? 0.1 : 0, gone: false };
    });
    this.rocks = (Array.isArray(g.rocks) ? g.rocks : []).slice(0, 12).map(([x, y, r]) => ({ x: num(x), y: num(y), r: num(r, 15) }));
    const orb = ORBS[g.orb] ? g.orb : 'stone';
    this.shot = { O: { id: orb }, crit: !!g.crit, hits: num(g.combo), caught: !!g.cg, tide: !!g.td };
    this.bucket = { x: num(g.bk, BW / 2), w: 84 };
    this.tidePct = Math.max(0, Math.min(1, num(g.tide)));
    this.tideArmed = !!g.ta;
    if (num(g.sh) > (this.shake || 0)) this.shake = num(g.sh);
    this.current = ORBS[g.cur] ? { id: g.cur } : null;
    const nb = (Array.isArray(g.balls) ? g.balls : []).slice(0, 20);
    if (nb.length !== this.balls.length) this.balls = nb.map(([x, y, r]) => ({ x: num(x), y: num(y), r: num(r, 8), tx: num(x), ty: num(y) }));
    else nb.forEach(([x, y, r], i) => { const b = this.balls[i]; b.tx = num(x); b.ty = num(y); b.r = num(r, 8); });
    this.texts = (Array.isArray(g.texts) ? g.texts : []).slice(0, 12).map(([x, y, s, c, big, t]) => ({ x: num(x), y: num(y), s: str(s, 30), c: col(c), big: !!big, t: num(t) }));
  }

  intent(f) { return f.it; }
  shotDamage() { return num(this.snap.dmg); }
  _preview() { return (Array.isArray(this.snap.pv) ? this.snap.pv : []).slice(0, 80).flatMap(([x, y]) => [[num(x), num(y)], [num(x), num(y)], [num(x), num(y)]]); }

  _tick(dt) {
    for (const b of this.balls) { const k = Math.min(1, dt * 14); b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; }
    for (const f of this.foes || []) { f.shake = Math.max(0, f.shake - dt); if (f.lunge > 0) f.lunge = Math.max(0, f.lunge - dt); }
    this.hurt = Math.max(0, (this.hurt || 0) - dt);
    this.shake = Math.max(0, (this.shake || 0) - dt);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < 1.2);
  }
}
