// =========================================================
// 深海彈珠冒險：彈珠台 Roguelike 小遊戲
// 上方是戰鬥列（玩家在左、敵人從右邊逼近），下方是彈珠台。
// 每回合：瞄準 → 發射彈珠 → 每碰到一顆釘子累積傷害 → 彈珠掉出底部後結算
// → 敵人前進或攻擊。打贏一場可以選新彈珠、遺物或回血。
// =========================================================
import { sfx } from './audio.js';

const BW = 600, BH = 820;           // 邏輯尺寸
const STRIP = 200;                  // 戰鬥列高度
const LX = BW / 2, LY = STRIP + 18; // 發射口
const TAU = Math.PI * 2;
const GRAV = 900;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

export const ORBS = {
  stone:   { name: '石子彈', dmg: 2, crit: 4, color: '#b8c4cf', desc: '最基本的彈珠' },
  bubble:  { name: '泡泡彈', dmg: 1, crit: 3, color: '#9fe8ff', split: true, desc: '第一次碰撞時分裂成兩顆' },
  urchin:  { name: '海膽彈', dmg: 3, crit: 5, color: '#a26bd6', desc: '傷害比較高' },
  whirl:   { name: '漩渦彈', dmg: 1, crit: 3, color: '#4fd1c5', aoe: true, desc: '傷害打到所有敵人' },
  anchor:  { name: '鐵錨彈', dmg: 4, crit: 8, color: '#7d8794', heavy: true, desc: '很重，掉得很快' },
  torpedo: { name: '魚雷彈', dmg: 2, crit: 5, color: '#ff8a3d', pierce: 5, desc: '前 5 次碰撞直接穿過去' },
};

export const RELICS = {
  starfish: { name: '幸運海星', desc: '每個彈珠台多 1 顆暴擊釘' },
  scale:    { name: '金鱗片',   desc: '有暴擊的那一發，額外 +6 傷害' },
  coral:    { name: '再生珊瑚', desc: '打到刷新釘時回復 6 HP' },
  shell:    { name: '厚殼',     desc: '最大 HP +15，並回復 15' },
  powder:   { name: '深海火藥', desc: '炸彈爆炸的傷害 +15' },
  tide:     { name: '潮汐',     desc: '每場戰鬥開始時回復 6 HP' },
};

const FOES = {
  urchin: { name: '海膽兵',   hp: 18,  atk: 3, color: '#8e5bd6' },
  crab:   { name: '鐵甲蟹',   hp: 26,  atk: 4, color: '#e8452c', armor: 2 },
  eel:    { name: '電鰻',     hp: 22,  atk: 3, color: '#4caf50', ranged: 3 },
  squid:  { name: '深淵大王烏賊', hp: 150, atk: 6, color: '#e2559a', boss: true, ranged: 5, summon: 3 },
};

export const BATTLES = [
  [['urchin', 3], ['urchin', 5]],
  [['crab', 3], ['eel', 5]],
  [['urchin', 2], ['eel', 4], ['crab', 5]],
  [['squid', 4]],
];
export const PAYOUT = [1.2, 1.6, 2.2, 3]; // 打贏第 n 場之後收手可拿回的倍數

const slotX = (pos) => 175 + (pos - 1) * 95;

export class PegGame {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks; // onBattleWon(index), onLose(), onUpdate()
    this.maxHp = 60;
    this.hp = 60;
    this.deck = ['stone', 'stone', 'bubble'];
    this.relics = [];
    this.battle = 0;
    this.tears = 0;      // 這次冒險撿到的人魚之淚
    this.particles = [];
    this.texts = [];
    this.aim = -Math.PI / 2 + 0.25;
    this.mode = 'idle';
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
  }

  has(r) { return this.relics.includes(r); }

  // ---------------- 戰鬥流程 ----------------
  startBattle(index) {
    this.battle = index;
    this.foes = BATTLES[index].map(([type, pos]) => ({ type, pos, ...FOES[type], maxHp: FOES[type].hp, turn: 0, shake: 0 }));
    this._layout();
    this.drawPile = shuffle([...this.deck]);
    this.current = this.drawPile.pop();
    if (this.has('tide')) this._heal(6);
    this.mode = 'aim';
    this.hooks.onUpdate?.();
  }

  _nextOrb() {
    if (!this.drawPile.length) this.drawPile = shuffle([...this.deck]);
    this.current = this.drawPile.pop();
  }

  addOrb(id) { this.deck.push(id); }
  addRelic(id) {
    this.relics.push(id);
    if (id === 'shell') { this.maxHp += 15; this._heal(15); }
  }
  heal(n) { this._heal(n); }
  _heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // 釘子配置：交錯排列，隨機挖空，加上幾顆大石頭
  _layout() {
    const pegs = [];
    const rows = 11;
    for (let r = 0; r < rows; r++) {
      const y = STRIP + 90 + r * 44;
      const off = r % 2 ? 26 : 0;
      for (let x = 44 + off; x < BW - 30; x += 52) {
        if (Math.random() < 0.14) continue;
        pegs.push({ x: x + rnd(-4, 4), y: y + rnd(-3, 3), r: 8, type: 'n', gone: false, hit: false, bombHits: 0 });
      }
    }
    this.pegs = pegs;
    this.rocks = [];
    for (let i = 0; i < 3; i++) {
      const rock = { x: rnd(90, BW - 90), y: rnd(STRIP + 200, BH - 160), r: rnd(16, 24) };
      this.rocks.push(rock);
      this.pegs = this.pegs.filter((p) => Math.hypot(p.x - rock.x, p.y - rock.y) > rock.r + 16);
    }
    this._assignSpecial(true);
    // 低機率出現人魚之淚釘（Boss 戰機率高一點）
    if (Math.random() < (this.battle === BATTLES.length - 1 ? 0.35 : 0.2)) {
      const n = this.pegs.filter((p) => p.type === 'n');
      if (n.length) n[Math.floor(Math.random() * n.length)].type = 't';
    }
  }

  _assignSpecial(withBombs) {
    const live = this.pegs.filter((p) => !p.gone && p.type !== 'b' && p.type !== 't');
    for (const p of live) p.type = 'n';
    shuffle(live);
    const crits = 2 + (this.has('starfish') ? 1 : 0);
    live.slice(0, crits).forEach((p) => { p.type = 'c'; });
    if (live[crits]) live[crits].type = 'r';
    if (withBombs) live.slice(crits + 1, crits + 3).forEach((p) => { p.type = 'b'; p.bombHits = 0; });
  }

  _refreshBoard() {
    for (const p of this.pegs) { p.gone = false; p.hit = false; if (p.type === 'b') p.bombHits = 0; }
    this._assignSpecial(false);
    this.texts.push({ x: BW / 2, y: STRIP + 60, t: 0, s: '彈珠台刷新！', c: '#7dff9b', big: true });
  }

  // ---------------- 輸入 ----------------
  _bind() {
    const toLocal = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left - this.ox) / this.sc, y: (e.clientY - r.top - this.oy) / this.sc };
    };
    const setAim = (p) => {
      let a = Math.atan2(p.y - LY, p.x - LX);
      if (a < 0.08 && a > -Math.PI / 2) a = 0.08;
      if (a < -Math.PI / 2 || a > Math.PI - 0.08) a = Math.PI - 0.08;
      this.aim = a;
    };
    this._pm = (e) => { if (this.mode === 'aim') setAim(toLocal(e)); };
    this._pd = (e) => {
      sfx.unlock();
      if (this.mode !== 'aim') return;
      setAim(toLocal(e));
      this.pressing = true;
    };
    this._pu = () => {
      if (this.pressing && this.mode === 'aim') this._shoot();
      this.pressing = false;
    };
    this.canvas.addEventListener('pointermove', this._pm);
    this.canvas.addEventListener('pointerdown', this._pd);
    window.addEventListener('pointerup', this._pu);
  }

  _resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(box.width * dpr);
    this.canvas.height = Math.round(box.height * dpr);
    this.dpr = dpr;
    this.sc = Math.min(box.width / BW, box.height / BH);
    this.ox = (box.width - BW * this.sc) / 2;
    this.oy = (box.height - BH * this.sc) / 2;
  }

  // ---------------- 發射與物理 ----------------
  _shoot() {
    const O = ORBS[this.current];
    const sp = 620;
    this.balls = [{ x: LX, y: LY, vx: Math.cos(this.aim) * sp, vy: Math.sin(this.aim) * sp, r: 8, pierce: O.pierce || 0, split: !!O.split, still: 0 }];
    this.shot = { orb: this.current, hits: 0, crit: false, refresh: false, bonus: 0, t: 0 };
    for (const p of this.pegs) p.hit = false;
    this.mode = 'shoot';
    sfx.tap();
  }

  _physics(dt) {
    const O = ORBS[this.shot.orb];
    const g = GRAV * (O.heavy ? 1.5 : 1);
    for (const b of this.balls) {
      b.vy += g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.9; }
      if (b.x > BW - b.r) { b.x = BW - b.r; b.vx = -Math.abs(b.vx) * 0.9; }
      if (b.y < STRIP + b.r && b.vy < 0) { b.y = STRIP + b.r; b.vy = Math.abs(b.vy) * 0.8; }
      for (const rk of this.rocks) this._bounce(b, rk.x, rk.y, rk.r, 0.6);
      for (const p of this.pegs) {
        if (p.gone) continue;
        const dx = b.x - p.x, dy = b.y - p.y;
        const rr = b.r + p.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        const first = !p.hit;
        if (first) this._hitPeg(p, b);
        if (p.gone) continue; // 炸彈剛爆炸
        if (b.pierce > 0 && first && p.type !== 'b') { b.pierce--; continue; }
        if (!first && b.pierce > 0 && p.type !== 'b') continue;
        this._bounce(b, p.x, p.y, p.r, 0.72);
      }
      const spd = Math.hypot(b.vx, b.vy);
      if (spd > 1100) { b.vx *= 1100 / spd; b.vy *= 1100 / spd; }
      // 卡住就輕推一下
      if (spd < 25) { b.still += dt; if (b.still > 1.2) { b.vx += rnd(-120, 120); b.vy -= 60; b.still = 0; } } else b.still = 0;
    }
    this.balls = this.balls.filter((b) => b.y < BH + 20);
  }

  _bounce(b, px, py, pr, e) {
    const dx = b.x - px, dy = b.y - py;
    const d = Math.hypot(dx, dy) || 0.001;
    const rr = b.r + pr;
    if (d >= rr) return;
    const nx = dx / d, ny = dy / d;
    b.x = px + nx * rr;
    b.y = py + ny * rr;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
      b.vx += rnd(-12, 12);
    }
  }

  _hitPeg(p, b) {
    p.hit = true;
    const s = this.shot;
    if (p.type === 'b') {
      p.bombHits++;
      sfx.bubble(0.15);
      if (p.bombHits >= 2) {
        p.gone = true;
        const dmg = 20 + (this.has('powder') ? 15 : 0);
        s.bonus += dmg;
        this._burst(p.x, p.y, '#ffb347', 26);
        this.texts.push({ x: p.x, y: p.y, t: 0, s: `爆炸 +${dmg}`, c: '#ffb347' });
        for (const o of this.balls) {
          const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < 120) { o.vx += (dx / d) * 500; o.vy += (dy / d) * 500 - 200; }
        }
        sfx.tap();
      }
      return;
    }
    s.hits++;
    if (p.type === 't') {
      p.type = 'n';
      this.tears++;
      sfx.pearl();
      this._burst(p.x, p.y, '#ff8fd0', 22);
      this.texts.push({ x: p.x, y: p.y - 10, t: 0, s: '+1 人魚之淚', c: '#ffb3e1', big: true });
    } else if (p.type === 'c') { s.crit = true; sfx.coin(); this._burst(p.x, p.y, '#ffd84a', 10); }
    else if (p.type === 'r') { s.refresh = true; sfx.chime(); this._burst(p.x, p.y, '#7dff9b', 12); }
    else sfx.bubble(0.07);
    if (b.split) {
      b.split = false;
      this.balls.push({ ...b, vx: -b.vx, split: false });
    }
  }

  _endShot() {
    const s = this.shot;
    const O = ORBS[s.orb];
    for (const p of this.pegs) if (p.hit && p.type !== 'b') p.gone = true;
    let dmg = s.hits * (s.crit ? O.crit : O.dmg) + s.bonus + (s.crit && this.has('scale') ? 6 : 0);
    if (s.refresh) {
      if (this.has('coral')) this._heal(6);
      this._refreshBoard();
    }
    // 版面快空了就自動刷新
    if (this.pegs.filter((p) => !p.gone).length < this.pegs.length * 0.15) this._refreshBoard();
    this.pending = { dmg, crit: s.crit, aoe: !!O.aoe };
    this.mode = 'resolve';
    this.timer = 0;
  }

  _applyDamage() {
    const { dmg, crit, aoe } = this.pending;
    const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    const targets = aoe ? alive : alive.slice(0, 1);
    for (const f of targets) {
      const real = Math.max(0, dmg - (f.armor || 0));
      f.hp = Math.max(0, f.hp - real);
      f.shake = 0.4;
      this.texts.push({ x: slotX(f.pos), y: 90, t: 0, s: `-${real}`, c: crit ? '#ffd84a' : '#ffffff', big: true });
      this._burst(slotX(f.pos), 140, f.color, 10);
    }
    if (targets.length) sfx.tap();
  }

  _enemyTurn() {
    const alive = this.foes.filter((f) => f.hp > 0).sort((a, b) => a.pos - b.pos);
    for (const f of alive) {
      f.turn++;
      if (f.summon && f.turn % f.summon === 0 && !this.foes.some((o) => o.hp > 0 && o.pos === 5)) {
        this.foes.push({ type: 'urchin', pos: 5, ...FOES.urchin, maxHp: FOES.urchin.hp, turn: 0, shake: 0 });
        this.texts.push({ x: slotX(5), y: 60, t: 0, s: '召喚！', c: '#ff9ccb' });
      }
      const reach = f.ranged || 1;
      if (f.pos <= reach) {
        this.hp = Math.max(0, this.hp - f.atk);
        this.hurt = 0.4;
        this.texts.push({ x: 70, y: 90, t: 0, s: `-${f.atk}`, c: '#ff6b6b', big: true });
      } else if (!alive.some((o) => o !== f && o.hp > 0 && o.pos === f.pos - 1)) {
        f.pos--;
      }
    }
  }

  _intent(f) {
    const reach = f.ranged || 1;
    return f.pos <= reach ? `攻擊 ${f.atk}` : '前進';
  }

  // ---------------- 每幀 ----------------
  _update(dt) {
    if (this.mode === 'shoot') {
      const steps = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < steps; i++) this._physics(dt / steps);
      this.shot.t += dt;
      if (!this.balls.length || this.shot.t > 14) this._endShot();
    } else if (this.mode === 'resolve') {
      this.timer += dt;
      if (this.timer > 0.35 && !this.pending.done) { this.pending.done = true; this._applyDamage(); }
      if (this.timer > 0.9) {
        if (this.foes.every((f) => f.hp <= 0)) {
          this.mode = 'won';
          sfx.chime();
          if (this.battle === BATTLES.length - 1 && Math.random() < 0.5) {
            this.tears++;
            this.texts.push({ x: BW / 2, y: 110, t: 0, s: 'Boss 掉落：人魚之淚！', c: '#ffb3e1', big: true });
          }
          this.hooks.onBattleWon?.(this.battle);
        } else {
          this.mode = 'enemy';
          this.timer = 0;
          this._enemyTurn();
        }
      }
    } else if (this.mode === 'enemy') {
      this.timer += dt;
      if (this.timer > 0.7) {
        if (this.hp <= 0) { this.mode = 'lost'; this.hooks.onLose?.(); }
        else { this._nextOrb(); this.mode = 'aim'; }
      }
    }
    for (const f of this.foes || []) f.shake = Math.max(0, f.shake - dt);
    this.hurt = Math.max(0, (this.hurt || 0) - dt);
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.t += dt; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < 1.2);
    this.hooks.onUpdate?.();
  }

  _burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rnd(60, 220);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0, life: rnd(0.4, 0.8), color });
    }
  }

  // 瞄準線：模擬到第一次碰撞為止
  _preview() {
    const pts = [];
    let x = LX, y = LY, vx = Math.cos(this.aim) * 620, vy = Math.sin(this.aim) * 620;
    const g = GRAV * (ORBS[this.current]?.heavy ? 1.5 : 1);
    const dt = 1 / 60;
    for (let i = 0; i < 90; i++) {
      vy += g * dt; x += vx * dt; y += vy * dt;
      if (x < 8 || x > BW - 8) { vx = -vx; x = Math.max(8, Math.min(BW - 8, x)); }
      pts.push([x, y]);
      if (this.pegs.some((p) => !p.gone && Math.hypot(p.x - x, p.y - y) < p.r + 8)) break;
      if (this.rocks.some((r) => Math.hypot(r.x - x, r.y - y) < r.r + 8) || y > BH) break;
    }
    return pts;
  }

  // ---------------- 繪製 ----------------
  _draw(now) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#031423';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.sc, this.sc);
    ctx.save();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, BW, BH, 18) : ctx.rect(0, 0, BW, BH); ctx.clip();

    // 戰鬥列背景
    let g = ctx.createLinearGradient(0, 0, 0, STRIP);
    g.addColorStop(0, '#1b6c8f'); g.addColorStop(1, '#0c3a57');
    ctx.fillStyle = g; ctx.fillRect(0, 0, BW, STRIP);
    ctx.fillStyle = '#d9c08a'; ctx.fillRect(0, STRIP - 26, BW, 26);
    // 彈珠台背景
    g = ctx.createLinearGradient(0, STRIP, 0, BH);
    g.addColorStop(0, '#0a2f4a'); g.addColorStop(1, '#04192b');
    ctx.fillStyle = g; ctx.fillRect(0, STRIP, BW, BH - STRIP);

    if (this.foes) this._drawBattle(ctx, now);
    if (this.pegs) this._drawBoard(ctx, now);

    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const a = 1 - t.t / 1.2;
      ctx.globalAlpha = a;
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
    // 玩家：戴頭盔的小河豚
    const hx = 70, hy = base - 34 + Math.sin(now * 2) * 3;
    ctx.save();
    if (this.hurt > 0) ctx.translate(Math.sin(now * 80) * 4, 0);
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath(); ctx.arc(hx, hy, 28, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(180,230,255,0.35)'; ctx.strokeStyle = '#d8f4ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy - 4, 34, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 10, hy - 6, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#10202c'; ctx.beginPath(); ctx.arc(hx + 12, hy - 6, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a5c';
    ctx.beginPath(); ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 42, hy - 12); ctx.lineTo(hx - 42, hy + 12); ctx.fill();
    ctx.restore();
    this._hpBar(ctx, hx - 40, base + 4, 80, this.hp, this.maxHp, '#4ade80');

    for (const f of this.foes) {
      if (f.hp <= 0) continue;
      const x = slotX(f.pos) + (f.shake > 0 ? Math.sin(now * 90) * 5 : 0);
      this._drawFoe(ctx, f, x, base, now);
      this._hpBar(ctx, x - 36, base + 4, 72, f.hp, f.maxHp, '#ff6b6b');
      ctx.font = '700 13px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4c2';
      const top = f.boss ? base - 128 : base - 78;
      ctx.fillText(`${f.name}・${this._intent(f)}`, x, top);
    }
  }

  _drawFoe(ctx, f, x, base, now) {
    ctx.save();
    ctx.translate(x, base);
    ctx.fillStyle = f.color;
    if (f.type === 'urchin') {
      const y = -30;
      ctx.strokeStyle = f.color; ctx.lineWidth = 3;
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + now * 0.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 16, y + Math.sin(a) * 16); ctx.lineTo(Math.cos(a) * 30, y + Math.sin(a) * 30); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, y, 20, 0, TAU); ctx.fill();
      this._eyes(ctx, -7, y - 3, 7, y - 3);
    } else if (f.type === 'crab') {
      ctx.beginPath(); ctx.ellipse(0, -22, 30, 20, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-30, -24, 60, 8);
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 34, -38, 12, 9, s * 0.5, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#9aa4b0'; ctx.fillRect(-20, -46, 40, 6);
      this._eyes(ctx, -9, -50, 9, -50);
    } else if (f.type === 'eel') {
      ctx.strokeStyle = f.color; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) { const yy = -10 - i * 6; const xx = Math.sin(now * 3 + i * 0.7) * 10; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(Math.sin(now * 3 + 7) * 10, -70, 4, 0, TAU); ctx.fill();
      this._eyes(ctx, Math.sin(now * 3 + 7) * 10 - 6, -72, Math.sin(now * 3 + 7) * 10 + 6, -72);
    } else if (f.type === 'squid') {
      ctx.strokeStyle = f.color; ctx.lineWidth = 9; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const bx = (i - 3.5) * 10;
        ctx.beginPath(); ctx.moveTo(bx, -40);
        ctx.quadraticCurveTo(bx * 2 + Math.sin(now * 2 + i) * 12, -10, bx * 2.6 + Math.sin(now * 2.5 + i) * 10, 0);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(0, -80, 40, 52, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-40, -110); ctx.lineTo(0, -150); ctx.lineTo(40, -110); ctx.fill();
      this._eyes(ctx, -15, -72, 15, -72, 9);
    }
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
    ctx.fillStyle = color; ctx.fillRect(x, y, (w * v) / max, 12);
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
    for (const p of this.pegs) {
      if (p.gone) continue;
      if (p.type === 't') {
        // 人魚之淚釘：粉紅色淚滴
        ctx.fillStyle = `rgba(255,143,208,${0.3 + Math.sin(now * 5) * 0.15})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff8fd0';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 13); ctx.quadraticCurveTo(p.x + 10, p.y, p.x, p.y + 9); ctx.quadraticCurveTo(p.x - 10, p.y, p.x, p.y - 13); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.arc(p.x - 2.5, p.y, 2.2, 0, TAU); ctx.fill();
        continue;
      }
      const col = { n: '#8fd3ff', c: '#ffd84a', r: '#6dff9b', b: '#2b2f38' }[p.type];
      ctx.globalAlpha = p.hit && p.type !== 'b' ? 0.35 : 1;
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
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(p.x - 2.5, p.y - 2.5, 2.5, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 發射口
    ctx.fillStyle = '#d9c08a';
    ctx.beginPath(); ctx.arc(LX, LY - 6, 16, 0, Math.PI); ctx.fill();
    if (this.mode === 'aim') {
      const pts = this._preview();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      pts.forEach(([x, y], i) => { if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, TAU); ctx.fill(); } });
      this._orb(ctx, LX, LY, this.current);
    }
    if (this.mode === 'shoot') for (const b of this.balls) this._orb(ctx, b.x, b.y, this.shot.orb);

    // 本發累積傷害
    if (this.shot && (this.mode === 'shoot' || this.mode === 'resolve')) {
      const O = ORBS[this.shot.orb];
      const dmg = this.shot.hits * (this.shot.crit ? O.crit : O.dmg) + this.shot.bonus + (this.shot.crit && this.has('scale') ? 6 : 0);
      ctx.font = '800 22px "M PLUS Rounded 1c", system-ui';
      ctx.textAlign = 'right';
      ctx.fillStyle = this.shot.crit ? '#ffd84a' : '#ffffff';
      ctx.fillText(`${this.shot.crit ? '暴擊 ' : ''}${dmg}`, BW - 16, STRIP + 32);
    }
  }

  _orb(ctx, x, y, id) {
    const O = ORBS[id];
    if (!O) return;
    const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 9);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, O.color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill();
  }
}
