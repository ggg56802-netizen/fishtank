// =========================================================
// 深海彈珠冒險：整趟冒險流程
// 三個章節，每章一張分岔地圖（戰鬥、精英、事件、商店、寶箱、營地、Boss）
// 獎勵：沙錢、彈珠（新增或升級）、遺物；營地與 Boss 後可以收手
// =========================================================
import { ORBS, RELICS, ACTS, EVENTS, NODE } from './pegdata.js';
import { PegGame, orbStat } from './peg.js';
import { sfx } from './audio.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const MULT_GAIN = { battle: 0.08, elite: 0.2, boss: 0.4 };
export const MAX_MULT = 5;

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

function weightedOrb(minRarity = 1, exclude = []) {
  const ids = Object.keys(ORBS).filter((id) => ORBS[id].rarity >= minRarity && !exclude.includes(id) && id !== 'stone');
  const w = { 1: 60, 2: 32, 3: 8 };
  const total = ids.reduce((s, id) => s + w[ORBS[id].rarity], 0);
  let r = Math.random() * total;
  for (const id of ids) { r -= w[ORBS[id].rarity]; if (r <= 0) return id; }
  return ids[0];
}

export class PegRun {
  constructor(els, hooks) {
    this.els = els;       // { canvas, overlay, info, controls }
    this.hooks = hooks;   // { onFinish(mult, tears), onCashout? }
    this.run = { hp: 60, maxHp: 60, gold: 30, deck: [{ id: 'stone', lvl: 1 }, { id: 'stone', lvl: 1 }, { id: 'bubble', lvl: 1 }], relics: [], tears: 0, bellUsed: false };
    this.act = 0;
    this.mult = 1;
    this.done = false;
    this.game = new PegGame(els.canvas, this.run, {
      onUpdate: () => this.renderInfo(),
      onBattleWon: (r) => setTimeout(() => this.afterBattle(r), 700),
      onLose: () => setTimeout(() => this.finish(0, '你被打倒了……'), 700),
    });
    this._buildControls();
  }

  destroy() {
    this.game.destroy();
    clearInterval(this.holdTimer);
  }

  start() {
    this._newAct();
  }

  // ---------------- 介面工具 ----------------
  overlay(...kids) {
    const o = this.els.overlay;
    o.replaceChildren(...kids.flat().filter(Boolean));
    o.classList.remove('hidden');
    o.scrollTop = 0;
    this.els.controls.classList.add('hidden');
    this.lastInfo = 0;
    this.renderInfo();
  }
  hideOverlay() {
    this.els.overlay.classList.add('hidden');
    this.els.controls.classList.remove('hidden');
  }

  _buildControls() {
    const hold = (d) => {
      const stop = () => { clearInterval(this.holdTimer); this.holdTimer = null; };
      return {
        onpointerdown: (e) => { e.preventDefault(); this.game.nudge(d); stop(); this.holdTimer = setInterval(() => this.game.nudge(d), 45); },
        onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
        oncontextmenu: (e) => e.preventDefault(),
      };
    };
    this.discardBtn = h('button', { type: 'button', class: 'pc-discard', onclick: () => this.game.discard() }, '換彈');
    this.els.controls.replaceChildren(
      h('button', { type: 'button', class: 'pc-nudge', 'aria-label': '往左微調', ...hold(0.012) }, '◀'),
      h('button', { type: 'button', class: 'pc-nudge', 'aria-label': '往右微調', ...hold(-0.012) }, '▶'),
      this.discardBtn,
      h('button', { type: 'button', class: 'primary pc-fire', onclick: () => this.game.fire() }, '發射'),
    );
  }

  chip(t, style = '') { return h('span', { class: 'chip', style }, t); }

  renderInfo() {
    const now = performance.now();
    if (now - (this.lastInfo || 0) < 150) return;
    this.lastInfo = now;
    const g = this.game, r = this.run;
    const kids = [
      this.chip(ACTS[this.act].name),
      this.chip(`HP ${r.hp}/${r.maxHp}`, 'color:#86efac'),
      this.chip(`沙錢 ${r.gold}`, 'color:#ffc93c'),
      this.chip(`倍率 ×${this.mult.toFixed(2)}`, 'color:#fde047'),
    ];
    if (r.tears) kids.push(this.chip(`人魚之淚 ×${r.tears}`, 'color:#ffb3e1'));
    if (g.mode === 'aim' && g.current) {
      const cur = orbStat(g.current);
      kids.push(this.chip(`這一發：${cur.name} Lv${cur.lvl}（${cur.dmg}/${cur.crit}）`, 'color:#bdefff'));
      const up = g.upcoming(3).map((o) => ORBS[o.id].name).join('、');
      if (up) kids.push(this.chip(`接下來：${up}`, 'opacity:.8'));
    }
    kids.push(h('button', { type: 'button', class: 'chip', onclick: () => this.showBag() }, `背包（${r.deck.length} 彈珠・${r.relics.length} 遺物）`));
    this.els.info.replaceChildren(...kids);
    if (this.discardBtn) {
      this.discardBtn.textContent = `換彈 ${g.discards ?? 0}`;
      this.discardBtn.disabled = g.mode !== 'aim' || !(g.discards > 0);
    }
  }

  showBag(back) {
    const r = this.run;
    const wasOverlay = !this.els.overlay.classList.contains('hidden');
    const prev = wasOverlay ? [...this.els.overlay.childNodes] : null;
    const close = () => { if (prev) { this.els.overlay.replaceChildren(...prev); } else this.hideOverlay(); back?.(); };
    this.overlay(
      h('h3', {}, '背包'),
      h('p', { class: 'sub' }, '彈珠'),
      h('div', { class: 'bag' }, r.deck.map((o) => { const s = orbStat(o); return h('div', { class: 'bagitem' }, h('i', { style: `background:${s.color}` }), h('b', {}, `${s.name} Lv${s.lvl}`), h('small', {}, `${s.dmg}/${s.crit}・${s.desc}`)); })),
      h('p', { class: 'sub' }, '遺物'),
      r.relics.length ? h('div', { class: 'bag' }, r.relics.map((id) => h('div', { class: 'bagitem' }, h('b', {}, RELICS[id].name), h('small', {}, RELICS[id].desc)))) : h('p', { style: 'opacity:.6;margin:0' }, '還沒有遺物'),
      h('button', { type: 'button', class: 'primary', onclick: close }, '關閉'),
    );
  }

  // ---------------- 地圖 ----------------
  _newAct() {
    const rows = [];
    const R = 9; // 0..7 + Boss
    for (let r = 0; r < R; r++) {
      const n = r === R - 1 ? 1 : r === 0 ? 3 : 2 + Math.floor(Math.random() * 3);
      const row = [];
      for (let c = 0; c < n; c++) {
        let type;
        if (r === R - 1) type = 'boss';
        else if (r === 0) type = 'battle';
        else if (r === 4) type = 'treasure';
        else if (r === R - 2) type = 'rest';
        else {
          const bag = ['battle', 'battle', 'battle', 'battle', 'event', 'event', 'shop', 'rest'];
          if (r >= 3) bag.push('elite', 'elite');
          type = pick(bag);
        }
        row.push({ r, c, type, x: n === 1 ? 0.5 : 0.12 + (0.76 * c) / (n - 1), next: [] });
      }
      rows.push(row);
    }
    // 連線：每個節點連到下一排最接近的 1~2 個節點，並確保每個節點都有來源
    for (let r = 0; r < R - 1; r++) {
      const a = rows[r], b = rows[r + 1];
      for (const node of a) {
        const sorted = b.map((m, i) => [Math.abs(m.x - node.x), i]).sort((p, q) => p[0] - q[0]);
        node.next.push(sorted[0][1]);
        if (sorted[1] && Math.random() < 0.5) node.next.push(sorted[1][1]);
      }
      b.forEach((m, i) => {
        if (!a.some((n) => n.next.includes(i))) {
          const nearest = a.map((n, j) => [Math.abs(n.x - m.x), j]).sort((p, q) => p[0] - q[0])[0][1];
          a[nearest].next.push(i);
        }
      });
    }
    this.map = rows;
    this.pos = null;
    this.showMap();
  }

  reachable() {
    if (!this.pos) return this.map[0].map((_, i) => [0, i]);
    const node = this.map[this.pos[0]][this.pos[1]];
    return node.next.map((i) => [this.pos[0] + 1, i]);
  }

  showMap() {
    const rows = this.map;
    const R = rows.length;
    const W = 320, rowH = 62, H = R * rowH + 30;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'pegmap');
    const yOf = (r) => H - 30 - r * rowH;
    const reach = this.reachable().map(([r, c]) => `${r}-${c}`);
    for (const row of rows) for (const n of row) for (const i of n.next) {
      const m = rows[n.r + 1][i];
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', n.x * W); line.setAttribute('y1', yOf(n.r));
      line.setAttribute('x2', m.x * W); line.setAttribute('y2', yOf(m.r));
      const onPath = this.pos && n.r === this.pos[0] && n.c === this.pos[1];
      line.setAttribute('stroke', onPath ? '#fde047' : 'rgba(255,255,255,0.25)');
      line.setAttribute('stroke-width', onPath ? 3 : 2);
      line.setAttribute('stroke-dasharray', '5 5');
      svg.append(line);
    }
    for (const row of rows) for (const n of row) {
      const key = `${n.r}-${n.c}`;
      const can = reach.includes(key);
      const done = this.visited?.has(key);
      const here = this.pos && this.pos[0] === n.r && this.pos[1] === n.c;
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('transform', `translate(${n.x * W},${yOf(n.r)})`);
      const N = NODE[n.type];
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('r', n.type === 'boss' ? 24 : 17);
      c.setAttribute('fill', done ? '#334155' : can ? N.color : '#1e293b');
      c.setAttribute('stroke', here ? '#fde047' : can ? '#fff' : 'rgba(255,255,255,0.3)');
      c.setAttribute('stroke-width', can || here ? 3 : 1.5);
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dy', '0.36em');
      t.setAttribute('font-size', n.type === 'boss' ? 22 : 16);
      t.setAttribute('font-weight', 800);
      t.setAttribute('fill', can ? '#0b1220' : 'rgba(255,255,255,0.75)');
      t.textContent = N.glyph;
      g.append(c, t);
      if (can) {
        g.setAttribute('class', 'mapnode');
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        g.setAttribute('aria-label', N.label);
        const go = () => this.enter(n.r, n.c);
        g.addEventListener('click', go);
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') go(); });
        const pulse = document.createElementNS(ns, 'circle');
        pulse.setAttribute('r', n.type === 'boss' ? 30 : 23);
        pulse.setAttribute('fill', 'none');
        pulse.setAttribute('stroke', N.color);
        pulse.setAttribute('class', 'mappulse');
        g.prepend(pulse);
      }
      svg.append(g);
    }
    const legend = h('div', { class: 'legend' }, Object.values(NODE).map((n) => h('span', {}, h('b', { style: `background:${n.color}` }, n.glyph), n.label)));
    this.overlay(
      h('h3', {}, `${ACTS[this.act].name}`),
      h('p', { class: 'sub' }, '點選發光的節點前進。營地和 Boss 之後可以收手。'),
      legend,
      h('div', { class: 'mapwrap' }, svg),
      h('button', { type: 'button', onclick: () => this.showBag() }, '查看背包'),
    );
    // 捲到目前位置附近
    requestAnimationFrame(() => {
      const wrap = this.els.overlay.querySelector('.mapwrap');
      if (wrap) wrap.scrollTop = wrap.scrollHeight;
    });
  }

  enter(r, c) {
    sfx.pop();
    this.pos = [r, c];
    (this.visited ||= new Set()).add(`${r}-${c}`);
    const node = this.map[r][c];
    const A = ACTS[this.act];
    switch (node.type) {
      case 'battle': return this.fight(pick(A.battles), 'battle');
      case 'elite': return this.fight(pick(A.elites), 'elite');
      case 'boss': return this.fight(A.boss, 'boss');
      case 'event': return this.event();
      case 'shop': return this.shop();
      case 'treasure': return this.treasure();
      case 'rest': return this.rest();
      default: return this.showMap();
    }
  }

  fight(group, kind) {
    this.hideOverlay();
    this.game.startBattle(group, kind, this.act, ACTS[this.act].bg);
  }

  // ---------------- 戰鬥後 ----------------
  afterBattle(res) {
    if (this.done) return;
    this.mult = Math.min(MAX_MULT, this.mult + MULT_GAIN[res.kind]);
    const gold = res.kind === 'boss' ? 60 : res.kind === 'elite' ? 30 + Math.floor(Math.random() * 11) : 12 + Math.floor(Math.random() * 7);
    const g = Math.round(gold * this.game.mulProp('goldMul'));
    this.run.gold += g;
    const steps = [];
    steps.push(() => this.orbReward(`勝利！得到 ${g} 沙錢${res.gold ? `（台上另外撿到 ${res.gold}）` : ''}`, next));
    if (res.kind === 'elite') steps.push(() => this.relicReward('精英掉落了遺物', 1, next));
    if (res.kind === 'boss') {
      this.run.hp = Math.min(this.run.maxHp, this.run.hp + Math.floor(this.run.maxHp * 0.5));
      steps.push(() => this.relicReward('Boss 掉落了稀有遺物', 2, next));
    }
    const next = () => {
      const s = steps.shift();
      if (s) return s();
      if (res.kind === 'boss') return this.afterBoss();
      return this.showMap();
    };
    next();
  }

  afterBoss() {
    if (this.act === ACTS.length - 1) return this.finish(this.mult, '你征服了深淵！');
    this.overlay(
      h('h3', {}, `${ACTS[this.act].name} 完成！`),
      h('p', {}, `已回復一半 HP。現在收手可以帶走押注 ×${this.mult.toFixed(2)}，或前往${ACTS[this.act + 1].name}挑戰更高倍率。`),
      h('button', { type: 'button', class: 'primary', onclick: () => { this.act++; this._newAct(); } }, `前往${ACTS[this.act + 1].name}`),
      h('button', { type: 'button', onclick: () => this.finish(this.mult, '見好就收！') }, `收手（×${this.mult.toFixed(2)}）`),
    );
  }

  orbCard(id, onDone) {
    const have = this.run.deck.filter((o) => o.id === id && o.lvl < 3).sort((a, b) => a.lvl - b.lvl)[0];
    const O = ORBS[id];
    const lvl = have ? have.lvl + 1 : 1;
    const s = orbStat({ id, lvl });
    const tag = have ? `升級 Lv${have.lvl} → Lv${lvl}` : `新彈珠・${['', '普通', '稀有', '傳說'][O.rarity]}`;
    return h('button', { type: 'button', class: `card r${O.rarity}`, onclick: () => { if (have) have.lvl++; else this.run.deck.push({ id, lvl: 1 }); sfx.buy(); onDone(); } },
      h('em', {}, tag), h('b', {}, h('i', { class: 'dot', style: `background:${O.color}` }), O.name), h('small', {}, `${s.dmg}/${s.crit}・${O.desc}`));
  }

  orbReward(title, onDone) {
    const ids = [];
    while (ids.length < 3) { const id = weightedOrb(1, ids); if (!ids.includes(id)) ids.push(id); }
    if (Math.random() < 0.35 && !ids.includes('stone')) ids[2] = 'stone';
    this.overlay(
      h('h3', {}, title),
      h('p', { class: 'sub' }, '選一顆彈珠：已經有的會直接升級'),
      h('div', { class: 'cards' }, ids.map((id) => this.orbCard(id, onDone))),
      h('button', { type: 'button', onclick: () => { this.run.gold += 8; onDone(); } }, '跳過（+8 沙錢）'),
    );
  }

  relicChoices(n, minRarity) {
    const pool = shuffle(Object.keys(RELICS).filter((id) => !this.run.relics.includes(id) && RELICS[id].rarity >= minRarity));
    if (pool.length < n) pool.push(...shuffle(Object.keys(RELICS).filter((id) => !this.run.relics.includes(id) && !pool.includes(id))));
    return pool.slice(0, n);
  }

  addRelic(id) {
    if (!RELICS[id] || this.run.relics.includes(id)) return;
    this.run.relics.push(id);
    RELICS[id].pickup?.(this.run);
  }

  relicCard(id, onClick) {
    const R = RELICS[id];
    return h('button', { type: 'button', class: `card r${R.rarity}`, onclick: onClick },
      h('em', {}, `遺物・${['', '普通', '稀有', '傳說'][R.rarity]}`), h('b', {}, R.name), h('small', {}, R.desc));
  }

  relicReward(title, minRarity, onDone) {
    const ids = this.relicChoices(minRarity >= 2 ? 3 : 2, minRarity);
    if (!ids.length) return onDone();
    this.overlay(
      h('h3', {}, title),
      h('p', { class: 'sub' }, '選一個遺物'),
      h('div', { class: 'cards' }, ids.map((id) => this.relicCard(id, () => { this.addRelic(id); sfx.chime(); onDone(); }))),
    );
  }

  // ---------------- 節點 ----------------
  treasure() {
    this.relicReward('寶箱！', 1, () => this.showMap());
  }

  rest() {
    const heal = Math.floor(this.run.maxHp * 0.3) + this.game.sumProp('restBonus');
    const upgradable = this.run.deck.some((o) => o.lvl < 3);
    this.overlay(
      h('h3', {}, '珊瑚礁營地'),
      h('p', {}, `HP ${this.run.hp}/${this.run.maxHp}。選一件事做：`),
      h('div', { class: 'cards' },
        h('button', { type: 'button', class: 'card', onclick: () => { this.run.hp = Math.min(this.run.maxHp, this.run.hp + heal); sfx.chime(); this.showMap(); } }, h('em', {}, '休息'), h('b', {}, `回復 ${heal} HP`), h('small', {}, '在溫暖的海流裡睡一覺')),
        upgradable ? h('button', { type: 'button', class: 'card', onclick: () => this.pickOrb('選一顆彈珠升級', (o) => o.lvl < 3, (o) => { o.lvl++; sfx.buy(); this.showMap(); }, () => this.rest()) }, h('em', {}, '打磨'), h('b', {}, '升級一顆彈珠'), h('small', {}, '傷害與效果變強')) : null,
      ),
      h('button', { type: 'button', onclick: () => this.finish(this.mult, '在營地收手') }, `收手，帶走押注 ×${this.mult.toFixed(2)}`),
    );
  }

  pickOrb(title, filter, onPick, onBack) {
    this.overlay(
      h('h3', {}, title),
      h('div', { class: 'cards' }, this.run.deck.filter(filter).map((o) => {
        const s = orbStat(o);
        return h('button', { type: 'button', class: 'card', onclick: () => onPick(o) }, h('em', {}, `Lv${s.lvl}`), h('b', {}, h('i', { class: 'dot', style: `background:${s.color}` }), s.name), h('small', {}, `${s.dmg}/${s.crit}・${s.desc}`));
      })),
      h('button', { type: 'button', onclick: onBack }, '返回'),
    );
  }

  shop() {
    const disc = 1 - this.game.sumProp('shopDiscount');
    const price = (p) => Math.max(1, Math.round(p * disc));
    if (!this.stock || this.stockAt !== this.pos.join()) {
      const orbIds = [];
      while (orbIds.length < 3) { const id = weightedOrb(1, orbIds); if (!orbIds.includes(id)) orbIds.push(id); }
      this.stock = {
        orbs: orbIds.map((id) => ({ id, price: [0, 28, 48, 75][ORBS[id].rarity], sold: false })),
        relics: this.relicChoices(2, 1).map((id) => ({ id, price: [0, 75, 105, 145][RELICS[id].rarity], sold: false })),
        removed: false, upgraded: false, healed: false,
      };
      this.stockAt = this.pos.join();
    }
    const S = this.stock, r = this.run;
    const buyBtn = (label, cost, can, fn) => h('button', { type: 'button', class: 'primary', disabled: !can || r.gold < cost, onclick: () => { r.gold -= cost; sfx.buy(); fn(); } }, `${label} ${cost} 沙錢`);
    const row = (title, sub, btn) => h('div', { class: 'shoprow' }, h('div', {}, h('b', {}, title), h('small', {}, sub)), btn);
    this.overlay(
      h('h3', {}, '寄居蟹雜貨店'),
      h('p', { class: 'sub' }, `你有 ${r.gold} 沙錢${disc < 1 ? '（航圖折扣中）' : ''}`),
      ...S.orbs.map((o) => row(`${ORBS[o.id].name}`, `${ORBS[o.id].desc}（${ORBS[o.id].dmg[0]}/${ORBS[o.id].crit[0]}）`, o.sold ? h('span', { class: 'sold' }, '已售出') : buyBtn('買', price(o.price), true, () => { o.sold = true; r.deck.push({ id: o.id, lvl: 1 }); this.shop(); }))),
      ...S.relics.map((o) => row(`遺物：${RELICS[o.id].name}`, RELICS[o.id].desc, o.sold ? h('span', { class: 'sold' }, '已售出') : buyBtn('買', price(o.price), true, () => { o.sold = true; this.addRelic(o.id); this.shop(); }))),
      row('移除一顆彈珠', '讓牌組更精簡', S.removed ? h('span', { class: 'sold' }, '已使用') : buyBtn('移除', price(50), r.deck.length > 1, () => { S.removed = true; this.pickOrb('選一顆彈珠移除', () => true, (o) => { r.deck.splice(r.deck.indexOf(o), 1); this.shop(); }, () => { r.gold += price(50); S.removed = false; this.shop(); }); })),
      row('升級一顆彈珠', '傷害與效果變強', S.upgraded ? h('span', { class: 'sold' }, '已使用') : buyBtn('升級', price(55), r.deck.some((o) => o.lvl < 3), () => { S.upgraded = true; this.pickOrb('選一顆彈珠升級', (o) => o.lvl < 3, (o) => { o.lvl++; this.shop(); }, () => { r.gold += price(55); S.upgraded = false; this.shop(); }); })),
      row('海草沙拉', '回復 20 HP', S.healed ? h('span', { class: 'sold' }, '已售出') : buyBtn('買', price(30), r.hp < r.maxHp, () => { S.healed = true; r.hp = Math.min(r.maxHp, r.hp + 20); this.shop(); })),
      h('button', { type: 'button', onclick: () => this.showMap() }, '離開商店'),
    );
  }

  eventCtx() {
    const r = this.run;
    return {
      run: r,
      hurt: (n) => { r.hp = Math.max(1, r.hp - n); },
      heal: (n) => { r.hp = Math.min(r.maxHp, r.hp + n); },
      addRelic: (id) => this.addRelic(id),
      giveRelic: (min = 1) => { const id = this.relicChoices(1, min)[0]; if (!id) return null; this.addRelic(id); return RELICS[id].name; },
      upgradeRandom: () => { const c = shuffle(r.deck.filter((o) => o.lvl < 3))[0]; if (!c) return null; c.lvl++; return ORBS[c.id].name; },
      removeRandom: () => { if (r.deck.length <= 1) return null; const o = pick(r.deck); r.deck.splice(r.deck.indexOf(o), 1); return ORBS[o.id].name; },
      duplicateRandom: () => { const o = pick(r.deck); r.deck.push({ ...o }); return ORBS[o.id].name; },
      giveOrb: (min = 1) => { const id = weightedOrb(min); r.deck.push({ id, lvl: 1 }); return ORBS[id].name; },
    };
  }

  event() {
    const E = pick(EVENTS);
    const c = this.eventCtx();
    this.overlay(
      h('h3', {}, E.title),
      h('p', {}, E.text),
      h('div', { class: 'cards' }, E.options.map((o) => {
        const ok = !o.need || o.need(c);
        return h('button', { type: 'button', class: 'card', disabled: !ok, onclick: () => {
          const text = o.run(c);
          sfx.pop();
          this.overlay(h('h3', {}, E.title), h('p', {}, text), h('button', { type: 'button', class: 'primary', onclick: () => this.showMap() }, '繼續'));
        } }, h('b', {}, o.label), h('small', {}, o.hint));
      })),
    );
  }

  // ---------------- 結束 ----------------
  finish(mult, title) {
    if (this.done) return;
    this.done = true;
    this.lastInfo = 0;
    this.renderInfo();
    this.hooks.onFinish?.(Math.min(MAX_MULT, Math.round(mult * 100) / 100), this.run.tears, title);
  }
}
