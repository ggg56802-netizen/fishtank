// =========================================================
// 深海彈珠冒險：戰鬥引擎（邏輯）
// 繪圖在 pegdraw.js；內容資料在 pegdata.js
// 每回合：瞄準 → 發射 → 每碰一顆釘子累積傷害 → 彈珠掉出底部後結算 → 敵人行動
// =========================================================
import { sfx } from './audio.js';
import { ORBS, RELICS, FOES } from './pegdata.js';
import { PegDraw, BW, BH, STRIP, LX, LY, TAU, slotX } from './pegdraw.js';

export { BW, BH };
const GRAV = 900;
const SPEED = 620;
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
// 連擊加成：一發碰越多顆釘子，傷害倍率越高
export const COMBO = [[40, 2, '狂熱連擊'], [25, 1.5, '超級連擊'], [15, 1.2, '大連擊']];
export const comboMul = (h) => (COMBO.find(([n]) => h >= n) || [0, 1])[1];
const TIDE_MAX = 60;
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// ---------------- 遺物效果彙整 ----------------
const MUL = new Set(['gravity', 'launch', 'goldMul', 'goldPegMul', 'shopMul', 'dmgMul', 'enemyHp', 'bombMul', 'tearMul']);
const MAX = new Set(['preview', 'firstShotMul', 'orbStartLvl']);
const MIN = new Set(['nthCrit', 'leechAll', 'refreshOn']);
const LIST = new Set(['hitsBonus', 'nthFlat', 'nthMul', 'fewAll', 'minimal', 'manyPoison', 'bigHitReduce']);
const SKIP = new Set(['name', 'rarity', 'desc', 'boss']);

export function relicFx(ids) {
  const fx = { orbBuff: {}, lists: {} };
  for (const id of ids) {
    const R = RELICS[id];
    if (!R) continue;
    for (const [k, v] of Object.entries(R)) {
      if (SKIP.has(k)) continue;
      if (k === 'orbBuff') {
        for (const [oid, buff] of Object.entries(v)) {
          const t = (fx.orbBuff[oid] ||= {});
          for (const [bk, bv] of Object.entries(buff)) t[bk] = (t[bk] || 0) + bv;
        }
      } else if (LIST.has(k)) {
        const arr = Array.isArray(v[0]) ? v : [v];
        (fx.lists[k] ||= []).push(...arr);
      } else if (MUL.has(k)) fx[k] = (fx[k] ?? 1) * v;
      else if (MAX.has(k)) fx[k] = Math.max(fx[k] ?? 0, v);
      else if (MIN.has(k)) fx[k] = Math.min(fx[k] ?? Infinity, v);
      else fx[k] = (fx[k] || 0) + (Number(v) || 0);
    }
  }
  for (const k of MUL) fx[k] ??= 1;
  for (const k of MIN) if (fx[k] === Infinity) delete fx[k];
  return new Proxy(fx, { get: (t, k) => (k in t ? t[k] : (typeof k === 'string' && !MUL.has(k) ? 0 : undefined)) });
}

// 彈珠在某等級（含遺物強化）的實際數值
export function orbStat(o, fx) {
  const O = ORBS[o.id] || ORBS.stone;
  const i = Math.max(0, Math.min(2, (o.lvl || 1) - 1));
  const lv = (v) => (Array.isArray(v) && v.length === 3 ? v[i] : v);
  const s = { ...O, id: o.id in ORBS ? o.id : 'stone', lvl: o.lvl || 1 };
  for (const k of Object.keys(O)) if (!['name', 'desc', 'color', 'rarity', 'target'].includes(k)) s[k] = lv(O[k]);
  if (fx) {
    const b = fx.orbBuff?.[s.id] || {};
    for (const [k, v] of Object.entries(b)) {
      if (['poison', 'leech', 'gold', 'burn', 'block'].includes(k)) { if (s[k]) s[k] = Math.max(1, s[k] + v); }
      else if (k === 'critMul') s.critMul = (s.critMul || 1) + v;
      else if (k === 'execute') s.execute = (s.execute || 1) + v;
      else if (k === 'selfDmg') s.selfDmg = Math.max(0, (s.selfDmg || 0) + v);
      else if (k === 'radius') s.radius = (s.radius || 8) + v;
      else s[k] = (Number(s[k]) || 0) + v;
    }
    if (s.split > 1 && fx.splitPlus) s.split += fx.splitPlus;
    if (!(s.split > 1) && fx.splitAll) s.split = fx.splitAll;
    if (s.swarm && fx.swarmPlus) s.swarm += fx.swarmPlus;
    if (fx.piercePlus) s.pierce = (s.pierce || 0) + fx.piercePlus;
    if (fx.stackAll) s.stack = (s.stack || 0) + fx.stackAll;
    if (fx.armorIgnore) s.armorPierce = 1;
    if (fx.allAoe) s.aoe = 1;
    if (fx.allFreeze) s.freeze = Math.max(s.freeze || 0, 1);
    s.radius = (s.radius || 8) + (fx.radiusPlus || 0);
  }
  s.radius ||= 8;
  return s;
}

export function makeFoe(type, pos, hpMul = 1) {
  const F = FOES[type];
  // 整體難度：敵人血量 ×0.8（Boss ×0.75）
  const hp = Math.max(1, Math.round(F.hp * hpMul * (F.boss ? 0.75 : 0.8)));
  return { type, pos, ...F, hp, maxHp: hp, shield: 0, poison: 0, burn: 0, frozen: 0, weak: 0, vuln: 0, turn: 0, shake: 0 };
}

export class PegGame extends PegDraw {
  constructor(canvas, run, hooks) {
    super();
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
    this.burn = 0;
    this.thornsTurn = 0;
    this.fx = relicFx(run.relics);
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

  has(r) { return this.run.relics.includes(r); }
  sumProp(p) { return Number(this.fx[p]) || 0; }
  mulProp(p) { return this.fx[p] ?? 1; }

  text(x, y, s, c, big) { this.texts.push({ x, y, t: 0, s, c, big }); }
  heal(n) {
    if (!(n > 0)) return;
    const before = this.run.hp;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + Math.round(n));
    if (this.run.hp > before) this.text(70, 70, `+${this.run.hp - before}`, '#86efac');
  }
  addGold(n) {
    const g = Math.round(n * this.fx.goldMul);
    if (g <= 0) return 0;
    this.run.gold += g;
    this.goldEarned += g;
    return g;
  }

  // ---------------- 戰鬥流程 ----------------
  startBattle(group, kind = 'battle', act = 0, bg) {
    const ids = [...this.run.relics];
    this.chaosRelic = null;
    if (this.run.relics.some((id) => RELICS[id]?.chaos)) {
      const pool = Object.keys(RELICS).filter((id) => !RELICS[id].boss && !ids.includes(id) && !RELICS[id].maxHp && !RELICS[id].startGold);
      this.chaosRelic = pool[Math.floor(Math.random() * pool.length)];
      ids.push(this.chaosRelic);
    }
    this.fx = relicFx(ids);
    const fx = this.fx;
    this.kind = kind;
    this.act = act;
    this.bg = bg || ['#1b6c8f', '#0c3a57'];
    this.foes = group.map(([type, pos]) => makeFoe(type, pos, fx.enemyHp));
    if (fx.startPush) for (const f of [...this.foes].sort((a, b) => b.pos - a.pos)) if (f.pos < 5 && !this.foes.some((o) => o.pos === f.pos + 1)) f.pos++;
    if (fx.deckHp) {
      const want = this.run.deck.length * fx.deckHp;
      const diff = want - (this.run.hoardHp || 0);
      this.run.maxHp += diff; if (diff > 0) this.run.hp += diff;
      this.run.hp = Math.min(this.run.hp, this.run.maxHp);
      this.run.hoardHp = want;
    }
    this.block = fx.noBlock ? 0 : fx.blockStart;
    if (fx.cleanseStart) this.poison = 0;
    this.burn = 0;
    this.thornsTurn = 0;
    this.dodgeNext = 0;
    this.revengeBonus = 0;
    this.shotCount = 0;
    this.goldEarned = 0;
    this.tearsEarned = 0;
    this.firstHitShield = !!fx.firstHitImmune;
    this.discards = 2 + fx.discardBonus;
    this.discardsUsed = 0;
    this.usedOneShot = new Set();
    this.particles = [];
    this.texts = [];
    this.shot = null;
    this.time = 0;
    this.tide = 0;
    this.tideArmed = false;
    this.shake = 0;
    this.stop = 0;
    this.bucket = { x: BW / 2, dir: Math.random() < 0.5 ? 1 : -1, w: 84 };
    this._layout();
    this._refill();
    this.current = this.drawPile.pop();
    this.heal(fx.healStart);
    for (const f of this.foes) {
      f.frozen += fx.startFreeze; f.poison += fx.startPoison; f.burn += fx.startBurn; f.weak += fx.startWeak; f.vuln += fx.startVuln;
      if (fx.opener) this._damageFoe(f, fx.opener, true);
    }
    if (fx.opener) this.text(BW / 2, 60, `開場 -${fx.opener}`, '#fde047', true);
    // 觀戰隊友在地圖上送的護盾／冰凍，留到下一場戰鬥
    if (this.run.pendBlock) { this.block += this.run.pendBlock; this.run.pendBlock = 0; }
    if (this.run.pendFreeze) { for (const f of this.foes) f.frozen += this.run.pendFreeze; this.run.pendFreeze = 0; }
    if (this.chaosRelic) this.text(BW / 2, STRIP + 60, `混沌骰子：${RELICS[this.chaosRelic].name}`, '#f5c6ff', true);
    this.mode = 'aim';
    this.setAim(Math.PI / 2 - (Math.random() - 0.5) * 0.6);
    if (this.foes.every((f) => f.hp <= 0)) { this._win(); return; }
    this.hooks.onUpdate?.();
    this.hooks.onAim?.();
  }

  // ---------------- 存檔／讀檔（只在瞄準階段存，彈珠不在空中） ----------------
  save() {
    const keep = ['kind', 'act', 'bg', 'foes', 'rocks', 'drawPile', 'current', 'discards', 'discardsUsed', 'block', 'poison', 'burn', 'thornsTurn',
      'dodgeNext', 'revengeBonus', 'shotCount', 'goldEarned', 'tearsEarned', 'firstHitShield', 'chaosRelic', 'aim', 'time', 'tide', 'tideArmed', 'bucket'];
    const b = {};
    for (const k of keep) b[k] = this[k];
    b.pegs = this.pegs.map((p) => ({ x: p.x, y: p.y, r: p.r, type: p.type, base: p.base, hp: p.hp, gone: p.gone, bombHits: p.bombHits || 0, ox: p.ox, mx: p.mx, ms: p.ms, ph: p.ph }));
    b.usedOneShot = [...(this.usedOneShot || [])];
    b.foes = this.foes.map((f) => ({ ...f, shake: 0 }));
    return JSON.parse(JSON.stringify(b));
  }

  load(b) {
    Object.assign(this, b);
    this.pegs = b.pegs.map((p) => ({ ...p, hit: false }));
    this.usedOneShot = new Set(b.usedOneShot || []);
    this.fx = relicFx([...this.run.relics, this.chaosRelic].filter(Boolean));
    this.particles = [];
    this.texts = [];
    this.shot = null;
    this.balls = [];
    this.pending = null;
    this.time ||= 0; this.tide ||= 0; this.shake = 0; this.stop = 0;
    this.bucket ||= { x: BW / 2, dir: 1, w: 84 };
    if (!this.current) this._nextOrb();
    this.mode = 'aim';
    this.setAim(this.aim ?? Math.PI / 2);
    this.hooks.onUpdate?.();
  }

  _refill() {
    this.drawPile = shuffle(this.run.deck.map((o, idx) => ({ ...o, idx })).filter((o) => !this.usedOneShot.has(o.idx)));
    if (!this.drawPile.length) this.drawPile = [{ id: 'stone', lvl: 1, idx: -1 }];
  }

  _nextOrb() {
    if (!this.drawPile.length) this._refill();
    this.current = this.drawPile.pop();
  }

  // 潮汐能量：碰釘子累積，集滿可以讓下一發傷害 ×2 並打全體
  useTide() {
    if (this.mode !== 'aim' || this.tide < TIDE_MAX || this.tideArmed) return;
    this.tide = 0;
    this.tideArmed = true;
    sfx.tide();
    this.shake = 0.3;
    this.text(BW / 2, STRIP + 70, '🌊 潮汐之力！下一發 ×2・打全體', '#7dd3fc', true);
    this.hooks.onUpdate?.();
  }
  get tideReady() { return this.tide >= TIDE_MAX && !this.tideArmed; }
  get tidePct() { return Math.min(1, this.tide / TIDE_MAX); }

  upcoming(n = 3) { return this.drawPile.slice(-n).reverse(); }

  discard() {
    if (this.mode !== 'aim' || this.discards <= 0) return;
    this.discards--;
    this.discardsUsed++;
    this._nextOrb();
    sfx.pop();
    this.hooks.onUpdate?.();
  }

  // ---------------- 彈珠台配置 ----------------
  _layout() {
    const fx = this.fx;
    const gens = [this._genStagger, this._genDiamond, this._genRings, this._genFunnel, this._genScatter, this._genColumns];
    const gen = this.kind === 'boss' ? this._genRings : gens[Math.floor(Math.random() * gens.length)];
    this.pegs = gen.call(this).map(([x, y]) => ({ x, y, r: 8, type: 'n', base: 'n', hp: 1, gone: false, hit: false, bombHits: 0 }));
    this.rocks = [];
    if (!fx.noRocks) {
      const nRocks = Math.floor(rnd(0, 4)) + fx.moreRocks;
      for (let i = 0; i < nRocks; i++) this.rocks.push({ x: rnd(80, BW - 80), y: rnd(STRIP + 200, BH - 150), r: rnd(15, 24) });
    }
    this.pegs = this.pegs.filter((p) => !this.rocks.some((rk) => Math.hypot(p.x - rk.x, p.y - rk.y) < rk.r + 16));
    this._convert('c', 2 + fx.crit);
    if (!fx.noRefresh) this._convert('r', 1 + fx.refresh);
    if (!fx.noBombs) this._convert('b', Math.round((2 + fx.bombs) * fx.bombMul), true);
    this._convert('g', 1 + fx.goldPegs, true);
    if (this.act >= 1 && !fx.noDurable) this._convert('d', Math.floor(this.pegs.length * 0.08), true);
    const tearChance = ({ battle: 0.12, elite: 0.25, boss: 0.4 }[this.kind] || 0.12) * fx.tearMul;
    if (Math.random() < tearChance) this._convert('t', 1, false);
    // 彈跳海膽：永遠不會消失，撞到會加速彈開，每撞一次都算連擊
    const nb = 1 + (this.act >= 2 ? 1 : 0) + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0, tries = 0; i < nb && tries < 300; tries++) {
      const x = rnd(70, BW - 70), y = rnd(STRIP + 150, BH - 140);
      if (this.pegs.some((p) => Math.hypot(p.x - x, p.y - y) < 34) || this.rocks.some((k) => Math.hypot(k.x - x, k.y - y) < k.r + 30)) continue;
      this.pegs.push({ x, y, r: 13, type: 'u', base: 'u', hp: 1, gone: false, hit: false, bombHits: 0 });
      i++;
    }
    // 第二章起：有一兩排釘子會左右漂動
    if (this.act >= 1) {
      const ys = [...new Set(this.pegs.filter((p) => p.type !== 'u').map((p) => Math.round(p.y / 30)))];
      for (const band of shuffle(ys).slice(0, this.act >= 3 ? 3 : 2)) {
        const ph = Math.random() * TAU, ms = rnd(0.6, 1.1) * (Math.random() < 0.5 ? 1 : -1);
        for (const p of this.pegs) if (p.type !== 'u' && Math.round(p.y / 30) === band) { p.ox = p.x; p.mx = 26; p.ms = ms; p.ph = ph; }
      }
    }
  }

  _movePegs() {
    for (const p of this.pegs) if (p.mx) p.x = Math.max(12, Math.min(BW - 12, p.ox + Math.sin(this.time * p.ms + p.ph) * p.mx));
  }

  _convert(type, n, permanent) {
    if (!(n > 0)) return 0;
    const pool = shuffle(this.pegs.filter((p) => !p.gone && p.type === 'n'));
    const list = pool.slice(0, n);
    for (const p of list) {
      p.type = type;
      if (permanent) p.base = type;
      if (type === 'd') p.hp = 2;
    }
    return list.length;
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

  _restore(n) {
    const gone = shuffle(this.pegs.filter((p) => p.gone && p.base !== 'b'));
    for (const p of gone.slice(0, n)) { p.gone = false; p.hit = false; p.type = p.base; p.hp = p.type === 'd' ? 2 : 1; }
  }

  _refreshBoard() {
    const fx = this.fx;
    for (const p of this.pegs) {
      p.gone = false; p.hit = false; p.bombHits = 0;
      p.type = p.base;
      p.hp = p.type === 'd' ? 2 : 1;
    }
    this.shake = Math.max(this.shake, 0.25);
    this._convert('c', 2 + fx.crit + fx.refreshCrit);
    if (!fx.noRefresh) this._convert('r', 1 + fx.refresh);
    this._convert('b', fx.refreshBombs, false);
    this._convert('g', fx.refreshGold, false);
    this.heal(fx.healRefresh);
    if (fx.blockRefresh && !fx.noBlock) this.block += fx.blockRefresh;
    if (fx.refreshFreeze) for (const f of this.foes) if (f.hp > 0) f.frozen += fx.refreshFreeze;
    this.text(BW / 2, STRIP + 60, '彈珠台刷新！', '#7dff9b', true);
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
      if (this.pressing && this.mode === 'aim') this.fire();
      this.pressing = false;
      this.drag = null;
    };
    this._kd = (e) => {
      if (this.mode !== 'aim' || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft') this.nudge(0.02);
      else if (e.key === 'ArrowRight') this.nudge(-0.02);
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.fire(); }
      else if (e.key === 't' || e.key === 'T') this.useTide();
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
  currentStat() { return this.current ? orbStat(this.current, this.fx) : null; }

  fire() {
    if (this.mode !== 'aim' || !this.current) return;
    const fx = this.fx;
    const O = this.currentStat();
    const self = (O.selfDmg || 0) + fx.selfDmgShot;
    if (self) this.hurtPlayer(self, null, true);
    if (O.createBombs) this._convert('b', O.createBombs, false);
    if (O.createCrit) this._convert('c', O.createCrit, false);
    if (O.createGold) this._convert('g', O.createGold, false);
    if (O.createRefresh) this._convert('r', O.createRefresh, false);
    if (O.discardPlus) this.discards += O.discardPlus;
    const sp = SPEED * (O.launch || 1) * fx.launch;
    const floor = (O.floorBounce || 0) + fx.floorAll;
    const mk = (a, r) => ({ x: LX, y: LY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, pierce: O.pierce || 0, split: O.split || 0, floor, still: 0, wdir: Math.cos(a) >= 0 ? 1 : -1 });
    this.balls = O.swarm ? Array.from({ length: O.swarm }, (_, i) => mk(this.aim + (i - (O.swarm - 1) / 2) * 0.1, O.radius)) : [mk(this.aim, O.radius)];
    this.shotCount++;
    const nth = fx.nthCrit && this.shotCount % fx.nthCrit === 0;
    this.shot = {
      O, hits: 0, crit: !!O.alwaysCrit || !!nth || Math.random() < fx.critChance, refresh: !!O.refresh, bonus: 0, t: 0,
      aoe: !!O.aoe, extraPoison: 0, wall: 0, rock: 0, first: 0, doubleLeft: O.doubleHits || 0, conv: 0, convC: 0,
      bombAoe: 0, gambleMul: fx.gamble ? rnd(0.5, 2) : 1, caught: false, tide: this.tideArmed, milestone: 0, lastSnd: 0,
    };
    if (this.tideArmed) { this.shot.aoe = true; this.tideArmed = false; }
    for (const p of this.pegs) p.hit = false;
    this.mode = 'shoot';
    sfx.tap();
    this.hooks.onUpdate?.();
  }

  _physics(dt) {
    const s = this.shot, O = s.O, fx = this.fx;
    const g = GRAV * (O.heavy ? 1.5 : 1) * (O.gravity || 1) * fx.gravity;
    const e = O.bouncy ? 0.95 : 0.72;
    const magnet = O.magnet ? 700 : fx.magnetStrong ? 900 : fx.magnetAll ? 220 : 0;
    const multi = (O.multiChance || 0) + fx.multiAll;
    for (let bi = 0; bi < this.balls.length; bi++) {
      const b = this.balls[bi];
      b.vy += g * dt;
      if (O.wind) b.vx += b.wdir * O.wind * dt;
      if (magnet) {
        let best = null, bd = 220 * 220;
        for (const p of this.pegs) if (!p.gone && p.type === 'c') { const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2; if (d < bd) { bd = d; best = p; } }
        if (best) { const d = Math.sqrt(bd) || 1; b.vx += ((best.x - b.x) / d) * magnet * dt; b.vy += ((best.y - b.y) / d) * magnet * dt; }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.9; s.wall++; }
      if (b.x > BW - b.r) { b.x = BW - b.r; b.vx = -Math.abs(b.vx) * 0.9; s.wall++; }
      if (b.y < STRIP + b.r && b.vy < 0) { b.y = STRIP + b.r; b.vy = Math.abs(b.vy) * 0.8; }
      // 底部的貝殼回收桶：接住彈珠 → 這一發 ×1.5，而且彈珠回到手上
      const bk = this.bucket;
      if (!s.caught && b.vy > 0 && b.y > BH - 18 && b.y < BH + 6 && Math.abs(b.x - bk.x) < bk.w / 2) {
        s.caught = true;
        b.y = BH + 100;
        sfx.pearl();
        this.shake = Math.max(this.shake, 0.25);
        this._burst(bk.x, BH - 10, '#ffe08a', 26);
        this.text(bk.x, BH - 40, '接住了！×1.5 彈珠回收', '#ffe08a', true);
        continue;
      }
      if (b.y > BH - b.r && b.floor > 0) { b.floor--; b.y = BH - b.r; b.vy = -Math.abs(b.vy) * 0.85 - 280; this._burst(b.x, BH - 4, '#f0a7ff', 6); }
      for (const rk of this.rocks) if (this._bounce(b, rk.x, rk.y, rk.r, 0.6)) s.rock++;
      for (const p of this.pegs) {
        if (p.gone) continue;
        const dx = b.x - p.x, dy = b.y - p.y, rr = b.r + p.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (p.type === 'u') { this._bumper(p, b); continue; }
        const first = !p.hit;
        if (first) {
          this._hitPeg(p, b);
          if (multi && this.balls.length < 14 && Math.random() < multi) {
            const a = Math.atan2(b.vy, b.vx) + rnd(-1, 1);
            const sp = Math.hypot(b.vx, b.vy);
            this.balls.push({ ...b, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, split: 0 });
          }
        }
        if (p.gone) continue;
        if (b.pierce > 0 && p.type !== 'b') { if (first) b.pierce--; continue; }
        this._bounce(b, p.x, p.y, p.r, e);
      }
      const spd = Math.hypot(b.vx, b.vy);
      if (spd > 1150) { b.vx *= 1150 / spd; b.vy *= 1150 / spd; }
      if (spd < 25) { b.still += dt; if (b.still > 1.2) { b.vx += rnd(-140, 140); b.vy -= 80; b.still = 0; } } else b.still = 0;
      // 卡住偵測：一段時間沒有往下掉，就把彈珠附近已經碰過的釘子清掉（傷害已經算進去了）
      if (b.best == null || b.y > b.best + 12) { b.best = b.y; b.prog = 0; }
      else if (spd < 320) {
        b.prog = (b.prog || 0) + dt;
        if (b.prog > 0.9) {
          const reach = b.r + (b.prog > 2.2 ? 34 : 24);
          let cleared = 0;
          for (const p of this.pegs) {
            if (p.gone || p.type === 'b' || p.type === 'u') continue;
            if ((p.hit || b.prog > 2.2) && Math.hypot(p.x - b.x, p.y - b.y) < reach + p.r) {
              if (!p.hit) this._hitPeg(p, b);
              p.gone = true; cleared++;
              this._burst(p.x, p.y, '#8fd3ff', 4);
            }
          }
          if (cleared) { b.best = b.y; b.prog = 0; b.vy = Math.max(b.vy, 60); }
          else if (b.prog > 3) { b.prog = 0; b.best = b.y; b.vx += rnd(-260, 260); b.vy = 120; }
        }
      }
    }
    this.balls = this.balls.filter((b) => b.y < BH + 20);
  }

  _bumper(p, b) {
    const s = this.shot;
    const dx = b.x - p.x, dy = b.y - p.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const nx = dx / d, ny = dy / d;
    b.x = p.x + nx * (b.r + p.r + 0.5); b.y = p.y + ny * (b.r + p.r + 0.5);
    const sp = Math.max(520, Math.hypot(b.vx, b.vy) * 1.1);
    b.vx = nx * sp + rnd(-30, 30); b.vy = ny * sp;
    p.flash = 0.18;
    if (this.time - (p.lastHit || -1) < 0.1 || (p.cnt || 0) >= 10) return;
    p.lastHit = this.time;
    p.cnt = (p.cnt || 0) + 1;
    s.hits++;
    s.bonus += 1;
    this.tide = Math.min(TIDE_MAX, this.tide + 1);
    sfx.bump(s.hits);
    this._burst(p.x, p.y, '#f0abfc', 6);
    this._combo();
  }

  // 連擊里程碑：畫面震動、停頓一下、大字
  _combo() {
    const s = this.shot;
    const m = COMBO.slice().reverse().find(([n]) => s.hits >= n && n > s.milestone);
    if (!m) return;
    s.milestone = m[0];
    this.stop = 0.12;
    this.shake = Math.max(this.shake, 0.35);
    sfx.combo(m[1]);
    this.text(BW / 2, STRIP + 110, `${m[2]}！×${m[1]}`, m[1] >= 2 ? '#f472b6' : m[1] >= 1.5 ? '#fb923c' : '#fde047', true);
  }

  _bounce(b, px, py, pr, e) {
    const dx = b.x - px, dy = b.y - py;
    const d = Math.hypot(dx, dy) || 0.001;
    const rr = b.r + pr;
    if (d >= rr) return false;
    const nx = dx / d, ny = dy / d;
    b.x = px + nx * rr; b.y = py + ny * rr;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.vx += rnd(-12, 12); return true; }
    return false;
  }

  _explode(p) {
    const fx = this.fx;
    p.gone = true;
    const dmg = 20 + fx.bombDmg;
    this.shot.bonus += dmg;
    this.shot.bombAoe += fx.bombAoe;
    this.heal(fx.healBomb);
    for (const f of this.foes) if (f.hp > 0) { f.burn += fx.bombBurn; f.weak += fx.bombWeak; }
    this._burst(p.x, p.y, '#ffb347', 26);
    this.text(p.x, p.y, `爆炸 +${dmg}`, '#ffb347');
    this.shake = Math.max(this.shake, 0.4);
    this.stop = Math.max(this.stop, 0.05);
    sfx.boom();
    for (const o of this.balls) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 130) { o.vx += (dx / d) * 520; o.vy += (dy / d) * 520 - 200; }
    }
  }

  _hitPeg(p, b) {
    p.hit = true;
    const s = this.shot, O = s.O, fx = this.fx;
    if (p.type === 'b') {
      p.bombHits++;
      sfx.bubble(0.15);
      if (p.bombHits >= 2 || O.bombInstant || fx.bombInstant) this._explode(p);
      return;
    }
    if (p.type === 'k') { p.gone = true; this._burst(p.x, p.y, '#333', 6); return; }
    const n = s.doubleLeft > 0 ? 2 : 1;
    if (s.doubleLeft > 0) s.doubleLeft--;
    s.hits += n;
    this.tide = Math.min(TIDE_MAX, this.tide + n);
    if (p.type === 'n' || p.type === 'd') sfx.peg(s.hits);
    this._combo();
    if (!s.first) s.first = (O.firstPeg || 0) + fx.firstPegAll;
    if (p.type === 't') {
      p.type = 'n'; p.base = 'n';
      this.tearsEarned++;
      this.run.tears++;
      sfx.pearl();
      this._burst(p.x, p.y, '#ff8fd0', 22);
      this.text(p.x, p.y - 10, '+1 人魚之淚', '#ffb3e1', true);
    } else if (p.type === 'c') {
      if (!s.crit) { this.stop = Math.max(this.stop, 0.07); this.text(p.x, p.y - 14, '暴擊！', '#ffd84a'); }
      s.crit = true;
      s.bonus += fx.critPegFlat;
      this.heal(fx.healCrit);
      if (fx.goldCrit) this.addGold(fx.goldCrit);
      sfx.coin();
      this._burst(p.x, p.y, '#ffd84a', 10);
      if (O.critSplit && this.balls.length < 14) {
        const sp = Math.hypot(b.vx, b.vy), a0 = Math.atan2(b.vy, b.vx);
        for (const d of [-0.8, 0.8]) this.balls.push({ ...b, vx: Math.cos(a0 + d) * sp, vy: Math.sin(a0 + d) * sp, split: 0 });
      }
    } else if (p.type === 'r') {
      s.refresh = true;
      s.bonus += fx.refreshDmg;
      if (fx.vortexCrit) s.crit = true;
      sfx.chime();
      this._burst(p.x, p.y, '#7dff9b', 12);
    } else if (p.type === 'g') {
      const g = this.addGold((3 + fx.goldPegFlat) * fx.goldPegMul);
      s.bonus += fx.goldPegDmg;
      sfx.coin();
      this.text(p.x, p.y, `+${g} 沙錢`, '#ffc93c');
    } else if (p.type === 'd') {
      s.bonus += fx.durableDmg;
    }
    if (O.convertBomb) { s.conv += n; if (s.conv >= O.convertBomb) { s.conv -= O.convertBomb; this._convert('b', 1, false); } }
    if (O.convertCrit) { s.convC += n; if (s.convC >= O.convertCrit) { s.convC -= O.convertCrit; this._convert('c', 1, false); } }
    if (b.split > 1) {
      const cnt = b.split;
      b.split = 0;
      const sp = Math.hypot(b.vx, b.vy), a0 = Math.atan2(b.vy, b.vx);
      for (let i = 1; i < cnt && this.balls.length < 14; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * 0.7 * Math.ceil(i / 2);
        this.balls.push({ ...b, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, split: 0 });
      }
    }
  }

  // 這一發的基本傷害（各目標的加成在 _dmgFor 裡算）
  shotDamage(s = this.shot) {
    if (!s) return 0;
    const O = s.O, fx = this.fx, r = this.run;
    let per = (s.crit ? O.crit + fx.critPegBonus : O.dmg) + fx.pegBonus;
    if (O.goldDmg) per += Math.floor(r.gold / O.goldDmg);
    if (O.hpDmg) per += Math.floor((r.maxHp - r.hp) / O.hpDmg);
    if (O.deckDmg) per += Math.floor(r.deck.length / O.deckDmg);
    if (O.relicDmg) per += Math.floor(r.relics.length / O.relicDmg);
    per = Math.max(0, per);
    const h = s.hits;
    let v = h * per + Math.floor((O.stack || 0) * (h * (h - 1)) / 2) + (fx.pegBonusHalf ? Math.floor(h / 2) : 0);
    v += s.bonus + (h ? s.first : 0) + s.wall * fx.wallDmg + s.rock * fx.rockDmg + Math.floor(s.t * fx.momentum);
    for (const [n, b] of fx.lists.hitsBonus || []) if (h >= n) v += b;
    if (O.manyPegs && h >= O.manyPegs[0]) v += O.manyPegs[1];
    if (s.crit) { v += fx.critFlat; v *= (1 + fx.critMulAll) * (O.critMul || 1); }
    if (O.fewPegs && h > 0 && h <= O.fewPegs[0]) v *= O.fewPegs[1];
    for (const [n, m] of fx.lists.fewAll || []) if (h > 0 && h <= n) v *= m;
    if (this.shotCount === 1) { v *= fx.firstShotMul || 1; v += fx.firstShotFlat; }
    for (const [n, b] of fx.lists.nthFlat || []) if (this.shotCount % n === 0) v += b;
    for (const [n, m] of fx.lists.nthMul || []) if (this.shotCount % n === 0) v *= m;
    if (fx.drum) v += Math.min(10, this.shotCount - 1) * fx.drum;
    v += this.revengeBonus || 0;
    if (s.aoe) v += fx.aoeBonus;
    if (O.target === 'last') v += fx.lastBonus;
    v *= fx.dmgMul * s.gambleMul;
    const hpPct = r.hp / r.maxHp;
    if (fx.lowHpDmg && hpPct < 0.3) v *= 1 + fx.lowHpDmg;
    if (fx.bloodMoon) v *= 1 + (1 - hpPct);
    for (const [n, p] of fx.lists.minimal || []) if (r.deck.length <= n) v *= 1 + p;
    if (fx.relicPct) v *= 1 + fx.relicPct * r.relics.length;
    v *= comboMul(h);
    if (s.caught) v *= 1.5;
    if (s.tide) v *= 2;
    return Math.max(0, Math.round(v));
  }

  _endShot() {
    const s = this.shot, O = s.O, fx = this.fx;
    for (const p of this.pegs) {
      if (!p.hit || p.type === 'b' || p.gone) continue;
      p.hp--;
      if (p.hp <= 0) p.gone = true;
    }
    const dmg = this.shotDamage(s);
    this.revengeBonus = 0;
    for (const p of this.pegs) if (p.type === 'u') p.cnt = 0;
    if (s.caught && this.current && !s.O.refund) this.drawPile.push({ ...this.current });
    this.hooks.onShotEnd?.({ dmg, hits: s.hits });
    if (dmg >= 60) this.shake = Math.max(this.shake, 0.45);
    if (O.gold) { const g = this.addGold(Math.floor(s.hits / O.gold)); if (g) this.text(BW / 2, STRIP + 40, `+${g} 沙錢`, '#ffc93c'); }
    if (O.goldFlat) { const g = this.addGold(O.goldFlat); this.text(BW / 2, STRIP + 40, `+${g} 沙錢`, '#ffc93c'); }
    if (O.leech && s.hits >= O.leech) this.heal(Math.floor(s.hits / O.leech));
    if (fx.leechAll && s.hits >= fx.leechAll) this.heal(Math.floor(s.hits / fx.leechAll));
    if (O.heal) this.heal(O.heal);
    if (O.cleanse) { this.poison = 0; this.burn = 0; }
    if (!fx.noBlock) {
      const bl = (O.block ? Math.floor(s.hits / O.block) : 0) + (O.blockFlat || 0);
      if (bl) { this.block += bl; this.text(70, 110, `格擋 +${bl}`, '#e7d3b0'); }
    }
    if (O.thornsShot) this.thornsTurn += O.thornsShot;
    if (O.dodge) this.dodgeNext = Math.max(this.dodgeNext, O.dodge);
    for (const [n, k] of fx.lists.manyPoison || []) if (s.hits >= n) s.extraPoison += k;
    if (O.oneShot && this.current.idx >= 0) this.usedOneShot.add(this.current.idx);
    if (O.refund) this.drawPile.push({ ...this.current });
    if (O.restorePegs) this._restore(O.restorePegs);
    if (fx.restoreShot) this._restore(fx.restoreShot);
    if (s.refresh || (fx.refreshOn && this.shotCount === fx.refreshOn)) this._refreshBoard();
    else if (this.pegs.filter((p) => !p.gone && p.type !== 'k').length < this.pegs.length * 0.15) this._refreshBoard();
    this.pending = { dmg, s };
    this.mode = 'resolve';
    this.timer = 0;
  }

  _dmgFor(f, base, s) {
    const fx = this.fx, O = s.O;
    let v = base;
    if (f.elite) v *= 1 + fx.eliteDmg;
    else if (f.boss) v *= 1 + fx.bossDmg;
    else v *= 1 + fx.normalDmg;
    const low = f.hp < f.maxHp * 0.3;
    if (low && O.execute) v *= O.execute;
    if (low && fx.executeBonus) v *= 1 + fx.executeBonus;
    if (f.poison > 0) v *= 1 + fx.poisonedDmg;
    if (f.burn > 0) v *= 1 + fx.burnedDmg;
    if (f.frozen > 0) v *= 1 + fx.frozenDmg;
    if (f.vuln > 0) v *= 1.5 + fx.vulnMul;
    if (f.armor) v += fx.armoredBonus;
    return Math.max(0, Math.round(v));
  }

  _damageFoe(f, amount, pierce) {
    if (f.hp <= 0) return 0;
    let n = amount;
    if (!pierce) {
      n = Math.max(0, n - (f.armor || 0));
      if (f.shield > 0) {
        const mul = this.fx.shieldBreak || 1;
        const used = Math.min(f.shield, n * mul);
        f.shield -= used;
        n -= Math.ceil(used / mul);
      }
    }
    n = Math.max(0, n);
    f.hp = Math.max(0, f.hp - n);
    f.shake = 0.4;
    // Boss 血量剩一半：第二階段，變兇而且把一些釘子塗成墨汁
    if (f.boss && !f.phase2 && f.hp > 0 && f.hp <= f.maxHp / 2) {
      f.phase2 = true;
      f.atk += 3;
      f.shield += 15;
      if (!this.fx.inkImmune) this._convert('k', 5, false);
      this.shake = Math.max(this.shake, 0.6);
      sfx.roar();
      this.text(BW / 2, 120, `${f.name} 暴怒了！`, '#ff6b6b', true);
    }
    if (f.thorns && amount > 0) this.hurtPlayer(f.thorns, null, true);
    if (f.hp <= 0) this._onKill(f);
    return n;
  }

  _onKill(f) {
    const fx = this.fx;
    this.heal(fx.healKill);
    const gk = fx.goldKill + (this.shot?.O?.goldKill || 0);
    if (gk) this.addGold(gk);
    const others = this.foes.filter((o) => o !== f && o.hp > 0);
    if (fx.poisonSpread && f.poison > 0) for (const o of others) o.poison += f.poison;
    if (fx.burnSpread && f.burn > 0) for (const o of others) o.burn += f.burn;
    if (f.split && FOES[f.split]) {
      const pos = this._freePos(f.pos);
      if (pos) { this.foes.push(makeFoe(f.split, pos, this.fx.enemyHp)); this.text(slotX(pos), 60, '分裂！', '#ce93d8'); }
    }
    this._burst(slotX(f.pos), 140, f.color, 20);
  }

  _applyDamage() {
    const { dmg, s } = this.pending;
    const O = s.O, fx = this.fx;
    const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    if (!alive.length) return;
    let targets;
    if (s.aoe) targets = alive;
    else if (O.target === 'last') targets = [alive[alive.length - 1]];
    else if (O.target === 'lowest') targets = [[...alive].sort((a, b) => a.hp - b.hp)[0]];
    else targets = [alive[0]];
    const per = (k) => (O[k] && s.hits >= O[k] ? Math.floor(s.hits / O[k]) : 0);
    for (const f of targets) {
      const real = this._damageFoe(f, this._dmgFor(f, dmg, s), O.armorPierce);
      this.text(slotX(f.pos), 90, `-${real}`, s.crit ? '#ffd84a' : '#ffffff', true);
      if (s.hits > 0) {
        f.poison += per('poison') + s.extraPoison;
        f.burn += per('burn');
        if (O.freeze) f.frozen += O.freeze + fx.freezeBonus;
        if (O.weak) f.weak += O.weak;
        if (O.vuln) f.vuln += O.vuln;
      }
      if (s.crit) {
        f.poison += fx.critPoison; f.burn += fx.critBurn; f.vuln += fx.critVuln;
        if (fx.critFreezeChance && Math.random() < fx.critFreezeChance) f.frozen += 1;
      }
      if (O.knockback && f.hp > 0) {
        for (let k = 0; k < O.knockback; k++) if (f.pos < 5 && !this.foes.some((o) => o !== f && o.hp > 0 && o.pos === f.pos + 1)) f.pos++;
      }
    }
    if ((O.chain || O.chainAll) && !s.aoe) {
      const rest = alive.filter((f) => f !== targets[0] && f.hp > 0);
      const list = O.chainAll ? rest : rest.slice(0, 1);
      const c = Math.floor(dmg * (fx.chainFull ? 1 : 0.5));
      for (const f of list) {
        const real = this._damageFoe(f, this._dmgFor(f, c, s), O.armorPierce);
        this.text(slotX(f.pos), 110, `連鎖 -${real}`, '#fde047');
      }
    }
    if (s.bombAoe) for (const f of this.foes) if (f.hp > 0) this._damageFoe(f, s.bombAoe, true);
    sfx.tap();
  }

  hurtPlayer(n, foe, raw) {
    const fx = this.fx;
    let dmg = n;
    if (!raw) {
      if (Math.random() < Math.min(0.6, fx.dodge) || (this.dodgeNext && Math.random() < this.dodgeNext)) {
        this.dodgeNext = 0;
        this.text(70, 90, '閃避！', '#e0e0e0', true);
        return;
      }
      this.dodgeNext = 0;
      dmg -= fx.dmgReduce;
      if (foe) dmg -= foe.pos <= 1 ? fx.meleeReduce : fx.rangedReduce;
      for (const [over, red] of fx.lists.bigHitReduce || []) if (n > over) dmg -= red;
      dmg = Math.max(0, dmg);
      if (this.firstHitShield && dmg > 0) { this.firstHitShield = false; this.text(70, 90, '鱗甲擋下了', '#e7d3b0'); return; }
      const bl = Math.min(this.block, dmg);
      this.block -= bl;
      dmg -= bl;
      const thorns = fx.thorns + this.thornsTurn + (foe && foe.pos <= 1 ? fx.meleeThorns : 0);
      if (foe && thorns > 0) this._damageFoe(foe, thorns, true);
      if (dmg <= 0) { this.text(70, 90, '格擋', '#e7d3b0'); return; }
      if (fx.revenge) this.revengeBonus = fx.revenge;
    }
    this.run.hp = Math.max(0, this.run.hp - dmg);
    this.hurt = 0.4;
    this.text(70, 90, `-${dmg}`, '#ff6b6b', true);
    this._checkBell();
  }

  _checkBell() {
    if (this.run.hp <= 0 && (this.run.bellUsed || 0) < this.fx.bell) {
      this.run.bellUsed = (this.run.bellUsed || 0) + 1;
      this.run.hp = 1;
      this.text(110, 60, '潛水鐘救了你！', '#fde047', true);
    }
  }

  _freePos(from) {
    for (let p = from; p >= 1; p--) if (!this.foes.some((o) => o.hp > 0 && o.pos === p)) return p;
    for (let p = from + 1; p <= 5; p++) if (!this.foes.some((o) => o.hp > 0 && o.pos === p)) return p;
    return 0;
  }

  // 敵人回合：一隻一隻輪流行動（每隻之間有短暫停頓，看得到誰在做什麼）
  _enemyTurn() {
    this.enemyQ = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    this.enemyT = 0.15;
  }

  _enemyEnd() {
    this.thornsTurn = 0;
    this.block = 0;
  }

  _foeAct(f) {
    const fx = this.fx;
    if (f.hp <= 0) return;
    if (f.hp <= 0) return;
    f.turn++;
    if (f.poison > 0) {
      const pd = f.poison + fx.poisonBonus;
      f.hp = Math.max(0, f.hp - pd);
      f.poison--;
      this.text(slotX(f.pos), 70, `毒 -${pd}`, '#7bd84a');
      if (f.hp <= 0) { this._onKill(f); return; }
    }
    if (f.burn > 0) {
      const bd = f.burn + fx.burnBonus;
      f.hp = Math.max(0, f.hp - bd);
      f.burn = Math.floor(f.burn / 2);
      this.text(slotX(f.pos), 54, `燒 -${bd}`, '#ff7043');
      if (f.hp <= 0) { this._onKill(f); return; }
    }
    if (f.frozen > 0) {
      f.frozen--;
      if (f.weak > 0) f.weak--;
      if (f.vuln > 0) f.vuln--;
      this.text(slotX(f.pos), 70, '冰凍', '#b9f0ff');
      return;
    }
    if (f.enrage) f.atk += f.enrage;
    if (f.shieldGain) f.shield += f.shieldGain;
    if (f.heal) {
      const hurtOne = this.foes.filter((o) => o.hp > 0 && o.hp < o.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurtOne) { hurtOne.hp = Math.min(hurtOne.maxHp, hurtOne.hp + f.heal); this.text(slotX(hurtOne.pos), 70, `+${f.heal}`, '#86efac'); }
    }
    if (f.summon && f.turn % f.summon[1] === 0 && this.foes.filter((o) => o.hp > 0).length < 5) {
      const pos = this._freePos(5);
      if (pos) { this.foes.push(makeFoe(f.summon[0], pos, fx.enemyHp)); this.text(slotX(pos), 60, '召喚！', '#ff9ccb'); }
    }
    if (f.bombs && f.turn % f.bombs[1] === 0) {
      if (fx.enemyBombToGold) { this._convert('g', f.bombs[0], false); this.text(BW / 2, STRIP + 60, '炸彈被拆成沙錢了！', '#ffc93c'); }
      else { this._convert('b', f.bombs[0], false); this.text(BW / 2, STRIP + 60, '台上出現了炸彈！', '#ffb347'); }
    }
    if (f.ink && f.turn % f.ink[1] === 0 && !fx.inkImmune) { this._convert('k', f.ink[0], false); this.text(BW / 2, STRIP + 60, '墨汁蓋住了釘子！', '#a3a3a3'); }
    const atk = Math.max(0, Math.round(f.atk * (f.weak > 0 ? Math.max(0.2, 0.6 - fx.weakMul) : 1)));
    if (f.explode) {
      if (f.pos <= 1) {
        f.lunge = 0.35;
        this.hurtPlayer(atk, f);
        f.hp = 0;
        this._burst(slotX(f.pos), 140, '#ffb347', 30);
        this.text(slotX(f.pos), 70, '自爆！', '#ffb347');
        return;
      }
    } else if (f.pos <= (f.range || 1)) {
      f.lunge = 0.35;
      this.hurtPlayer(atk, f);
      if (f.poisonHit && !fx.poisonImmune) this.poison += f.poisonHit;
      if (f.burnHit) this.burn += f.burnHit;
      if (f.weak > 0) f.weak--;
      if (f.vuln > 0) f.vuln--;
      return;
    }
    if (!f.static && !(fx.slowFoes && f.turn % 2 === 1)) {
      for (let k = 0; k < (f.speed || 1); k++) {
        if (f.pos > 1 && !this.foes.some((o) => o !== f && o.hp > 0 && o.pos === f.pos - 1)) f.pos--;
      }
    }
    if (f.weak > 0) f.weak--;
    if (f.vuln > 0) f.vuln--;
  }

  _playerTurnStart() {
    const fx = this.fx;
    if (this.poison > 0) {
      const pd = fx.poisonHalf ? Math.ceil(this.poison / 2) : this.poison;
      this.poison--;
      this.run.hp = Math.max(0, this.run.hp - pd);
      this.text(70, 110, `毒 -${pd}`, '#7bd84a');
    }
    if (this.burn > 0) {
      const bd = this.burn;
      this.burn = Math.floor(this.burn / 2);
      this.run.hp = Math.max(0, this.run.hp - bd);
      this.text(70, 126, `燒 -${bd}`, '#ff7043');
    }
    this._checkBell();
    this.heal(fx.healTurn);
    if (!fx.noBlock) {
      this.block += fx.blockTurn;
      if (fx.lowHpBlock && this.run.hp < this.run.maxHp * 0.2) this.block += fx.lowHpBlock;
    }
  }

  intent(f) {
    if (f.frozen > 0) return '冰凍中';
    const atk = Math.round(f.atk * (f.weak > 0 ? Math.max(0.2, 0.6 - this.fx.weakMul) : 1));
    if (f.explode) return f.pos <= 1 ? `自爆 ${atk}` : '靠近中';
    if (f.pos <= (f.range || 1)) return `攻擊 ${atk}${f.poisonHit ? `・毒${f.poisonHit}` : ''}${f.burnHit ? `・燒${f.burnHit}` : ''}`;
    return f.static ? '待命' : '前進';
  }

  // 給觀戰者的畫面快照（盡量精簡）
  snapshot() {
    const r = Math.round;
    const s = { m: this.mode, aim: Math.round(this.aim * 1000) / 1000, disc: this.discards, sh: Math.round((this.shake || 0) * 100) / 100, bk: this.bucket ? Math.round(this.bucket.x) : 300, tide: Math.round(this.tidePct * 100) / 100, ta: this.tideArmed ? 1 : 0, combo: this.shot && (this.mode === 'shoot' || this.mode === 'resolve') ? this.shot.hits : 0, cg: this.shot?.caught ? 1 : 0, td: this.shot?.tide ? 1 : 0, act: this.act, kind: this.kind, bg: this.bg, block: this.block, poison: this.poison, burn: this.burn, thorns: this.thornsTurn + (this.fx.thorns || 0), hurt: this.hurt > 0 ? 1 : 0 };
    s.foes = (this.foes || []).filter((f) => f.hp > 0).map((f) => ({
      type: f.type, name: f.name, color: f.color, look: f.look, pos: f.pos, hp: f.hp, maxHp: f.maxHp, shield: f.shield, poison: f.poison, burn: f.burn,
      frozen: f.frozen, weak: f.weak, vuln: f.vuln, armor: f.armor || 0, ln: f.lunge > 0 ? 1 : 0, boss: !!f.boss, elite: !!f.elite, explode: !!f.explode, it: this.intent(f),
    }));
    s.pegs = (this.pegs || []).filter((p) => !p.gone).map((p) => [r(p.x), r(p.y), p.type + (p.hit ? 'h' : '') + (p.flash > 0 ? 'f' : '') + (p.type === 'd' && p.hp > 1 ? '2' : '') + (p.bombHits ? '!' : '')]);
    s.rocks = (this.rocks || []).map((k) => [r(k.x), r(k.y), r(k.r)]);
    if (this.mode === 'shoot' && this.shot) { s.balls = this.balls.map((b) => [r(b.x), r(b.y), b.r]); s.orb = this.shot.O.id; }
    if (this.shot && (this.mode === 'shoot' || this.mode === 'resolve')) { s.dmg = this.shotDamage(); s.crit = !!this.shot.crit; }
    if (this.mode === 'aim' && this.current) { s.cur = this.current.id; s.pv = this._preview().filter((_, i) => i % 3 === 0).map(([x, y]) => [r(x), r(y)]); }
    s.texts = this.texts.slice(-12).map((t) => [r(t.x), r(t.y), String(t.s).slice(0, 30), t.c, t.big ? 1 : 0, Math.round(t.t * 100) / 100]);
    return s;
  }

  // ---------------- 每幀 ----------------
  _update(dt) {
    this.shake = Math.max(0, (this.shake || 0) - dt);
    if (this.stop > 0) { this.stop -= dt; dt *= 0.08; } // 打擊停頓
    if (this.foes && this.pegs) {
      this.time = (this.time || 0) + dt;
      this._movePegs();
      const bk = this.bucket;
      if (bk) {
        bk.x += bk.dir * 120 * dt;
        if (bk.x > BW - bk.w / 2 - 6) { bk.x = BW - bk.w / 2 - 6; bk.dir = -1; }
        if (bk.x < bk.w / 2 + 6) { bk.x = bk.w / 2 + 6; bk.dir = 1; }
      }
      for (const p of this.pegs) if (p.flash > 0) p.flash -= dt;
    }
    if (this.mode === 'shoot') {
      const steps = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < steps; i++) this._physics(dt / steps);
      this.shot.t += dt;
      if (!this.balls.length || this.shot.t > 12) this._endShot();
    } else if (this.mode === 'resolve') {
      this.timer += dt;
      if (this.timer > 0.45 && !this.pending.done) { this.pending.done = true; this._applyDamage(); }
      if (this.timer > 1.0) {
        if (this.foes.every((f) => f.hp <= 0)) this._win();
        else if (this.run.hp <= 0) this._lose();
        else { this.mode = 'enemy'; this.timer = 0; this._enemyTurn(); }
      }
    } else if (this.mode === 'enemy') {
      if (this.enemyQ?.length) {
        this.enemyT -= dt;
        if (this.enemyT <= 0) {
          const f = this.enemyQ.shift();
          const hpBefore = this.run.hp;
          this._foeAct(f);
          // 有動作（攻擊、中毒…）的敵人多停一下
          this.enemyT = this.run.hp !== hpBefore || f.lunge > 0 ? 0.55 : 0.3;
          if (!this.enemyQ.length) { this._enemyEnd(); this.timer = 0; }
        }
        return this._fxTick(dt);
      }
      this.timer += dt;
      if (this.timer > 0.35) {
        if (this.foes.every((f) => f.hp <= 0)) { this._win(); return; }
        if (this.run.hp > 0) this._playerTurnStart();
        if (this.run.hp <= 0) this._lose();
        else { this._nextOrb(); this.mode = 'aim'; this.hooks.onUpdate?.(); this.hooks.onAim?.(); }
      }
    }
    this._fxTick(dt);
  }

  _fxTick(dt) {
    for (const f of this.foes || []) { f.shake = Math.max(0, f.shake - dt); if (f.lunge > 0) f.lunge = Math.max(0, f.lunge - dt); }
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
    if (this.mode === 'won') return;
    const fx = this.fx;
    this.mode = 'won';
    this.heal(fx.healEnd + (this.discardsUsed === 0 ? fx.noDiscardHeal : 0));
    if (fx.goldBattle) this.addGold(fx.goldBattle);
    if (fx.interest) this.run.gold += Math.floor(this.run.gold * fx.interest);
    if (this.kind === 'elite' && fx.eliteMaxHp) { this.run.maxHp += fx.eliteMaxHp; this.run.hp += fx.eliteMaxHp; }
    if (this.kind === 'boss' && Math.random() < 0.5) {
      this.run.tears++;
      this.tearsEarned++;
      this.text(BW / 2, 110, 'Boss 掉落：人魚之淚！', '#ffb3e1', true);
    }
    sfx.chime();
    this.hooks.onBattleWon?.({ kind: this.kind, gold: this.goldEarned, tears: this.tearsEarned });
  }

  _burst(x, y, color, n) {
    if (coarse) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(60, 220);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, t: 0, life: rnd(0.4, 0.8), color });
    }
  }

  // 瞄準線：模擬到第 N 次碰撞
  _preview() {
    const pts = [];
    const O = this.currentStat();
    const fx = this.fx;
    let x = LX, y = LY;
    const sp = SPEED * (O.launch || 1) * fx.launch;
    let vx = Math.cos(this.aim) * sp, vy = Math.sin(this.aim) * sp;
    const wdir = vx >= 0 ? 1 : -1;
    const g = GRAV * (O.heavy ? 1.5 : 1) * (O.gravity || 1) * fx.gravity;
    const maxHits = Math.max(1, fx.preview || 1);
    const r = O.radius;
    const dt = 1 / 60;
    let hits = 0;
    const touched = new Set();
    for (let i = 0; i < 180 && hits < maxHits; i++) {
      vy += g * dt;
      if (O.wind) vx += wdir * O.wind * dt;
      x += vx * dt; y += vy * dt;
      if (x < r || x > BW - r) { vx = -vx; x = Math.max(r, Math.min(BW - r, x)); }
      pts.push([x, y]);
      if (y > BH) break;
      for (const p of this.pegs) {
        if (p.gone || touched.has(p)) continue;
        const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
        if (d < p.r + r) {
          touched.add(p); hits++;
          const nx = dx / d, ny = dy / d, vn = vx * nx + vy * ny;
          if (vn < 0) { vx -= 1.72 * vn * nx; vy -= 1.72 * vn * ny; }
          break;
        }
      }
      if (this.rocks.some((rk) => Math.hypot(rk.x - x, rk.y - y) < rk.r + r)) break;
    }
    return pts;
  }
}
