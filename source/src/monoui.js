// =========================================================
// 深海大富翁：畫面與輪流控制
// 一局存在房間裡；輪到誰誰操作。電腦玩家由正在看這一局的其中一台電腦代為行動；
// 真人玩家不在線上時，另一個人可以按「代打」讓電腦幫他走完這一回合。
// =========================================================
import { sfx } from './audio.js';
import { SQUARES, GROUPS, BUYABLE, cur, rentOf, assetsOf, canBuild, canSell, canMortgage, canUnmortgage, unmortgageCost, canManage, roll, payJail, useJailCard, buy, skipBuy, build, sell, mortgage, unmortgage, bankrupt, endTurn, aiStep, mustBankrupt, } from './mono.js';

const ICON = { go: '🏁', chance: '❓', chest: '📜', tax: '💸', rail: '🚇', jail: '⛓️', park: '🪸', gojail: '🚨' };
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

// 格子在 11×11 棋盤上的位置（0 在右下角，逆時針）
function cellPos(i) {
  if (i <= 10) return [11, 11 - i];
  if (i <= 20) return [11 - (i - 10), 1];
  if (i <= 30) return [1, 1 + (i - 20)];
  return [1 + (i - 30), 11];
}
const side = (i) => (i < 10 ? 'b' : i < 20 ? 'l' : i < 30 ? 't' : 'r');

export class MonoView {
  // opts: { root, me(): 名字, online(): Set<名字>, isRunner(): bool, send(st), onOver(st), onNew() }
  constructor(opts) {
    this.o = opts;
    this.st = null;
    this.sel = null;
    this.proxy = null; // 幫不在線上的隊友代打 { seat, round }
    this.timer = setInterval(() => this._tick(), 750);
  }

  destroy() { clearInterval(this.timer); }

  setState(st) {
    const was = this.st;
    this.st = st;
    if (was && st && was.id === st.id && was.dice.join() !== st.dice.join() && st.dice[0]) sfx.tap();
    this.render();
  }

  // 執行一個動作；成功就更新版本號、重畫、廣播
  act(fn) {
    const st = this.st;
    if (!st) return;
    const wasOver = st.winner != null;
    const ok = fn(st);
    if (!ok) return;
    st.seq++;
    this.render();
    this.o.send(st);
    if (!wasOver && st.winner != null) this.o.onOver(st);
  }

  actorSeat() {
    const st = this.st;
    if (!st || st.winner != null) return -1;
    return st.phase === 'debt' ? st.debt.from : st.turn;
  }

  isMine(seat) {
    const p = this.st?.players[seat];
    return !!p && p.kind === 'human' && p.name === this.o.me();
  }

  _tick() {
    const st = this.st;
    if (!st || st.winner != null) return;
    const seat = this.actorSeat();
    const p = st.players[seat];
    if (!p) return;
    if (this.proxy && (this.proxy.seat !== seat || this.proxy.round !== st.round)) this.proxy = null;
    const auto = (p.kind === 'ai' && this.o.isRunner()) || (this.proxy && this.proxy.seat === seat);
    if (auto) this.act((s) => aiStep(s));
  }

  // ---------------- 畫面 ----------------
  render() {
    const st = this.st, root = this.o.root;
    if (!st) { root.replaceChildren(); return; }
    const board = h('div', { class: 'mboard' });
    SQUARES.forEach((s, i) => board.append(this._cell(s, i)));
    board.append(this._center());
    root.replaceChildren(board, this._sidebar());
  }

  _cell(s, i) {
    const st = this.st;
    const [r, c] = cellPos(i);
    const o = st.own[i];
    const corner = i % 10 === 0;
    const kids = [];
    if (s.t === 'prop') kids.push(h('i', { class: 'band', style: `background:${GROUPS[s.g].color}` }));
    kids.push(h('span', { class: 'nm' }, ICON[s.t] ? h('b', {}, ICON[s.t]) : null, s.t === 'util' ? (i === 12 ? '⚡' : '💧') : null, s.n));
    if (BUYABLE(i) && !o) kids.push(h('span', { class: 'pr' }, `$${s.price}`));
    if (o?.h) kids.push(h('span', { class: 'hs' }, o.h === 5 ? '🏨' : '🏠'.repeat(o.h)));
    const toks = st.players.map((p, k) => (!p.out && p.pos === i ? h('span', { class: `tk${k === st.turn ? ' now' : ''}`, title: p.name }, p.token) : null)).filter(Boolean);
    if (toks.length) kids.push(h('span', { class: 'toks' }, toks));
    const owner = o ? st.players[o.p] : null;
    return h('button', {
      type: 'button',
      class: `mcell s-${side(i)}${corner ? ' corner' : ''}${o?.m ? ' mort' : ''}${this.sel === i ? ' sel' : ''}${cur(st).pos === i ? ' here' : ''}`,
      style: `grid-row:${r};grid-column:${c};${owner ? `box-shadow:inset 0 0 0 3px ${owner.color}` : ''}`,
      onclick: () => { this.sel = this.sel === i ? null : i; this.render(); },
      'aria-label': s.n,
    }, kids);
  }

  _center() {
    const st = this.st;
    const p = cur(st);
    const seat = this.actorSeat();
    const mine = this.isMine(seat);
    const kids = [h('div', { class: 'mtitle' }, '深海大富翁', h('small', {}, `第 ${st.round} 回合${st.maxRounds ? ` / ${st.maxRounds}` : ''}`))];
    kids.push(h('div', { class: 'dice' }, st.dice[0] ? `${DICE[st.dice[0]]}${DICE[st.dice[1]]}` : '🎲🎲'));
    if (st.winner != null) {
      const w = st.players[st.winner];
      kids.push(h('div', { class: 'mturn', style: `color:${w.color}` }, `🏆 ${w.token}${w.name} 獲勝！`));
      kids.push(h('div', { class: 'mbtns' }, h('button', { type: 'button', class: 'primary', onclick: () => this.o.onNew() }, '再來一局')));
    } else {
      const ap = st.players[seat];
      kids.push(h('div', { class: 'mturn', style: `color:${ap.color}` },
        st.phase === 'debt' ? `${ap.token}${ap.name} 欠錢了！` : `輪到 ${p.token}${p.name}${p.jail ? '（在監獄）' : ''}`));
      if (st.card) kids.push(h('div', { class: `mcard ${st.card.deck}` }, h('b', {}, st.card.deck === 'chance' ? '機會' : '命運'), st.card.text));
      kids.push(this._buttons(seat, mine));
    }
    kids.push(h('div', { class: 'mlog' }, st.log.slice(-4).map((t) => h('div', {}, t))));
    return h('div', { class: 'mcenter' }, kids);
  }

  _buttons(seat, mine) {
    const st = this.st, p = st.players[seat];
    const B = (label, fn, opt = {}) => h('button', { type: 'button', class: opt.primary ? 'primary' : '', disabled: opt.disabled, onclick: () => this.act(fn) }, label);
    if (!mine) {
      const human = p.kind === 'human';
      const online = this.o.online().has(p.name);
      const row = [h('span', { class: 'mwait' }, human ? (online ? `等待 ${p.name} 操作…` : `${p.name} 不在線上`) : '電腦思考中…')];
      if (human && !online) {
        row.push(h('button', { type: 'button', class: 'primary', onclick: () => { this.proxy = { seat, round: st.round }; this.render(); } },
          this.proxy?.seat === seat ? '代打中…' : `幫 ${p.name} 代打這一回合`));
      }
      return h('div', { class: 'mbtns' }, row);
    }
    if (st.phase === 'roll') {
      return h('div', { class: 'mbtns' },
        B(p.jail ? '擲骰子（雙數出獄）' : '🎲 擲骰子', roll, { primary: true }),
        p.jail ? B('付 50 出獄', payJail, { disabled: p.cash < 50 }) : null,
        p.jail && p.jailCards ? B(`用出獄卡（${p.jailCards}）`, useJailCard) : null);
    }
    if (st.phase === 'buy') {
      const s = SQUARES[p.pos];
      return h('div', { class: 'mbtns' },
        h('span', { class: 'mwait' }, `${s.n}：$${s.price}`),
        B(`買下 $${s.price}`, buy, { primary: true, disabled: p.cash < s.price }),
        B('不買', skipBuy));
    }
    if (st.phase === 'debt') {
      return h('div', { class: 'mbtns' },
        h('span', { class: 'mwait', style: 'color:#fca5a5' }, `現金 ${p.cash}：點你的地產賣房子或抵押`),
        h('button', { type: 'button', class: mustBankrupt(st) ? 'primary' : '', onclick: () => { if (mustBankrupt(st) || confirm('確定要宣告破產嗎？')) this.act(bankrupt); } }, '宣告破產'));
    }
    return h('div', { class: 'mbtns' },
      h('span', { class: 'mwait' }, '可以點地產蓋房子'),
      B(st.again ? '🎲 雙數！再擲一次' : '結束回合', endTurn, { primary: true }));
  }

  _sidebar() {
    const st = this.st;
    const kids = [];
    kids.push(h('div', { class: 'mplayers' }, st.players.map((p, i) => h('div', {
      class: `mp${i === st.turn && st.winner == null ? ' now' : ''}${p.out ? ' out' : ''}`, style: `border-color:${p.color}`,
    },
    h('b', {}, `${p.token} ${p.name}`, p.kind === 'ai' ? h('small', {}, ' 電腦') : null, p.name === this.o.me() && p.kind === 'human' ? h('small', {}, '（你）') : null),
    h('span', {}, p.out ? '破產' : `$${p.cash}`),
    h('small', {}, p.out ? '' : `總資產 ${assetsOf(st, i)}・地產 ${Object.values(st.own).filter((o) => o.p === i).length}${p.jailCards ? '・出獄卡' : ''}`)))));
    kids.push(this.sel != null ? this._detail(this.sel) : h('p', { class: 'mhint' }, '點棋盤上的格子可以看租金、蓋房子或抵押。'));
    kids.push(h('details', { class: 'mfull' }, h('summary', {}, '完整紀錄'), h('div', {}, st.log.slice().reverse().map((t) => h('div', {}, t)))));
    return h('div', { class: 'mside' }, kids);
  }

  _detail(i) {
    const st = this.st, s = SQUARES[i], o = st.own[i];
    const kids = [h('h4', {}, s.t === 'prop' ? h('i', { class: 'dot', style: `background:${GROUPS[s.g].color}` }) : null, s.n)];
    if (!BUYABLE(i)) {
      const desc = { go: `經過或停在這裡領 200`, chance: '抽一張機會卡', chest: '抽一張命運卡', tax: `付 ${s.amt}`, jail: '只是路過探訪；被抓進來要擲出雙數、付 50 或用出獄卡才能出去（最多關三回合）', park: '休息一下，什麼事都不會發生', gojail: '直接進監獄，不經過起點' }[s.t];
      kids.push(h('p', {}, desc));
      return h('div', { class: 'mdetail' }, kids);
    }
    kids.push(h('p', {}, `價格 $${s.price}${o ? `・主人 ${st.players[o.p].token}${st.players[o.p].name}${o.m ? '（抵押中）' : ''}` : '・還沒有主人'}`));
    if (s.t === 'prop') {
      const lab = ['空地', '1 棟房', '2 棟房', '3 棟房', '4 棟房', '旅館'];
      kids.push(h('table', { class: 'mrent' }, s.rent.map((v, k) => h('tr', { class: o && !o.m && o.h === k ? 'on' : '' }, h('td', {}, lab[k]), h('td', {}, `$${v}${k === 0 ? '（整組 ×2）' : ''}`)))));
      kids.push(h('p', { class: 'mhint' }, `蓋一棟 $${s.hc}；同色全部買齊、沒有抵押才能蓋，要平均蓋。`));
    } else if (s.t === 'rail') kids.push(h('p', {}, '租金：有 1／2／3／4 個站分別收 25／50／100／200'));
    else kids.push(h('p', {}, '租金：有 1 個收骰子點數 ×4，2 個都有收 ×10'));
    if (o) kids.push(h('p', { class: 'mhint' }, `現在租金：${s.t === 'util' ? '依骰子點數' : `$${rentOf(st, i, 7)}`}`));
    const me = st.players.findIndex((p, k) => this.isMine(k) && k === this.actorSeat());
    if (o && me >= 0 && o.p === me && canManage(st, me)) {
      const btn = (label, fn, ok) => h('button', { type: 'button', disabled: !ok, onclick: () => this.act((x) => fn(x, me, i)) }, label);
      kids.push(h('div', { class: 'mbtns' },
        s.t === 'prop' ? btn(o.h === 4 ? `蓋旅館 $${s.hc}` : `蓋房子 $${s.hc}`, build, st.phase !== 'debt' && canBuild(st, me, i)) : null,
        s.t === 'prop' ? btn(`賣房子 +$${s.hc / 2}`, sell, canSell(st, me, i)) : null,
        o.m ? btn(`贖回 $${unmortgageCost(i)}`, unmortgage, st.phase !== 'debt' && canUnmortgage(st, me, i)) : btn(`抵押 +$${s.price / 2}`, mortgage, canMortgage(st, me, i)),
      ));
    }
    return h('div', { class: 'mdetail' }, kids);
  }
}

