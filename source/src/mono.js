// =========================================================
// 深海大富翁：規則（純資料＋純函式，畫面在 monoui.js）
// 傳統玩法：擲兩顆骰子繞圈、買地收租、蓋房子與旅館、抵押、機會與命運卡、
// 監獄、所得稅、破產。另外可以設定回合上限，時間到時比總資產。
// =========================================================

export const GO_SALARY = 200;
export const START_CASH = 1500;
export const JAIL = 10;
export const HOUSES = 32;
export const HOTELS = 12;

export const GROUPS = [
  { name: '褐色', color: '#8d5a3b' },
  { name: '淺藍', color: '#7dd3fc' },
  { name: '粉紅', color: '#f472b6' },
  { name: '橘色', color: '#fb923c' },
  { name: '紅色', color: '#ef4444' },
  { name: '黃色', color: '#facc15' },
  { name: '綠色', color: '#22c55e' },
  { name: '深藍', color: '#2563eb' },
];

const P = (n, g, price, rent, hc) => ({ t: 'prop', n, g, price, rent, hc });
export const SQUARES = [
  { t: 'go', n: '起點' },
  P('沙灘小屋', 0, 60, [2, 10, 30, 90, 160, 250], 50),
  { t: 'chest', n: '命運' },
  P('潮池巷', 0, 60, [4, 20, 60, 180, 320, 450], 50),
  { t: 'tax', n: '所得稅', amt: 200 },
  { t: 'rail', n: '北港潛艇站', price: 200 },
  P('海草街', 1, 100, [6, 30, 90, 270, 400, 550], 50),
  { t: 'chance', n: '機會' },
  P('寄居蟹巷', 1, 100, [6, 30, 90, 270, 400, 550], 50),
  P('貝殼路', 1, 120, [8, 40, 100, 300, 450, 600], 50),
  { t: 'jail', n: '海底監獄' },
  P('珊瑚廣場', 2, 140, [10, 50, 150, 450, 625, 750], 100),
  { t: 'util', n: '珊瑚發電廠', price: 150 },
  P('小丑魚社區', 2, 140, [10, 50, 150, 450, 625, 750], 100),
  P('海葵公園', 2, 160, [12, 60, 180, 500, 700, 900], 100),
  { t: 'rail', n: '東灣潛艇站', price: 200 },
  P('燈塔岬', 3, 180, [14, 70, 200, 550, 750, 950], 100),
  { t: 'chest', n: '命運' },
  P('海龜灣', 3, 180, [14, 70, 200, 550, 750, 950], 100),
  P('鯨歌峽', 3, 200, [16, 80, 220, 600, 800, 1000], 100),
  { t: 'park', n: '休息礁' },
  P('珍珠市場', 4, 220, [18, 90, 250, 700, 875, 1050], 150),
  { t: 'chance', n: '機會' },
  P('章魚大道', 4, 220, [18, 90, 250, 700, 875, 1050], 150),
  P('水母劇場', 4, 240, [20, 100, 300, 750, 925, 1100], 150),
  { t: 'rail', n: '南礁潛艇站', price: 200 },
  P('沉船街', 5, 260, [22, 110, 330, 800, 975, 1150], 150),
  P('海盜碼頭', 5, 260, [22, 110, 330, 800, 975, 1150], 150),
  { t: 'util', n: '淨水站', price: 150 },
  P('寶藏港', 5, 280, [24, 120, 360, 850, 1025, 1200], 150),
  { t: 'gojail', n: '被海警抓走' },
  P('深海研究站', 6, 300, [26, 130, 390, 900, 1100, 1275], 200),
  P('鯊魚塔', 6, 300, [26, 130, 390, 900, 1100, 1275], 200),
  { t: 'chest', n: '命運' },
  P('發光森林', 6, 320, [28, 150, 450, 1000, 1200, 1400], 200),
  { t: 'rail', n: '西岸潛艇站', price: 200 },
  { t: 'chance', n: '機會' },
  P('海神宮', 7, 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { t: 'tax', n: '奢侈稅', amt: 100 },
  P('人魚皇宮', 7, 400, [50, 200, 600, 1400, 1700, 2000], 200),
];
export const BUYABLE = (i) => ['prop', 'rail', 'util'].includes(SQUARES[i].t);
const groupSquares = (g) => SQUARES.map((s, i) => (s.t === 'prop' && s.g === g ? i : -1)).filter((i) => i >= 0);

// 卡片：fx 是效果種類，其餘是參數
export const CHANCE = [
  { text: '洋流把你送回起點，領 200', fx: 'goto', to: 0 },
  { text: '人魚邀請你參觀人魚皇宮', fx: 'goto', to: 39 },
  { text: '搭便車的海龜帶你到珊瑚廣場', fx: 'goto', to: 11 },
  { text: '前往水母劇場看表演', fx: 'goto', to: 24 },
  { text: '前往最近的潛艇站，有主人的話付雙倍船票', fx: 'nearRail' },
  { text: '前往最近的潛艇站，有主人的話付雙倍船票', fx: 'nearRail' },
  { text: '前往最近的電廠或淨水站，有主人的話付骰子點數 ×10', fx: 'nearUtil' },
  { text: '海洋銀行發股利，領 50', fx: 'cash', amt: 50 },
  { text: '海警特赦！得到一張「出獄卡」', fx: 'jailCard' },
  { text: '被大浪捲回去，後退 3 格', fx: 'back', n: 3 },
  { text: '偷撈珊瑚被抓，直接入獄', fx: 'jail' },
  { text: '颱風過境：每棟房子修繕 25，每間旅館 100', fx: 'repair', h: 25, H: 100 },
  { text: '潛水超速罰款 15', fx: 'cash', amt: -15 },
  { text: '前往北港潛艇站', fx: 'goto', to: 5 },
  { text: '當選礁岩里長：付給每位玩家 50', fx: 'each', amt: -50 },
  { text: '建築貸款到期，領 150', fx: 'cash', amt: 150 },
];
export const CHEST = [
  { text: '洋流把你送回起點，領 200', fx: 'goto', to: 0 },
  { text: '海洋銀行算錯帳，你領 200', fx: 'cash', amt: 200 },
  { text: '被水母螫到看醫生，付 50', fx: 'cash', amt: -50 },
  { text: '賣出漂亮貝殼，得 50', fx: 'cash', amt: 50 },
  { text: '海警特赦！得到一張「出獄卡」', fx: 'jailCard' },
  { text: '亂丟垃圾被抓，直接入獄', fx: 'jail' },
  { text: '節日基金到期，領 100', fx: 'cash', amt: 100 },
  { text: '退稅，領 20', fx: 'cash', amt: 20 },
  { text: '今天是你的生日！每位玩家給你 10', fx: 'each', amt: 10 },
  { text: '保險到期，領 100', fx: 'cash', amt: 100 },
  { text: '住院費，付 100', fx: 'cash', amt: -100 },
  { text: '潛水學校學費，付 50', fx: 'cash', amt: -50 },
  { text: '幫寄居蟹搬家的顧問費，領 25', fx: 'cash', amt: 25 },
  { text: '海底道路修繕：每棟房子 40，每間旅館 115', fx: 'repair', h: 40, H: 115 },
  { text: '海底選美第二名，領 10', fx: 'cash', amt: 10 },
  { text: '繼承了沉船寶藏，領 100', fx: 'cash', amt: 100 },
];

export const TOKENS = ['🐠', '🐙', '🐢', '🦀'];
export const TOKEN_COLORS = ['#38bdf8', '#f472b6', '#4ade80', '#fb923c'];
export const AI_NAMES = ['章魚博士', '海豚船長', '河豚阿姨'];

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const die = () => 1 + Math.floor(Math.random() * 6);

// ---------------- 開局 ----------------
export function newGame(seats, maxRounds = 0) {
  return {
    v: 1,
    id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    seq: 1,
    created: Date.now(),
    maxRounds,
    round: 1,
    players: seats.map((s, i) => ({ name: s.name, kind: s.kind, token: TOKENS[i], color: TOKEN_COLORS[i], cash: START_CASH, pos: 0, jail: 0, jailCards: 0, out: false })),
    own: {},
    houses: HOUSES,
    hotels: HOTELS,
    turn: 0,
    phase: 'roll',
    dice: [0, 0],
    doubles: 0,
    again: false,
    decks: { chance: shuffle([...CHANCE.keys()]), chest: shuffle([...CHEST.keys()]) },
    card: null,
    debt: null,
    log: ['新的一局開始了！每人 1500 元'],
    winner: null,
  };
}

// 動畫軌跡：記錄這一個動作裡發生的事（擲骰、走路、抽卡…），畫面依序播放
const tr = (st, e) => { (st.trail ||= []).push(e); if (st.trail.length > 40) st.trail.shift(); };
const log = (st, t) => { st.log.push(t); if (st.log.length > 60) st.log.splice(0, st.log.length - 60); };
export const cur = (st) => st.players[st.turn];
const nm = (p) => `${p.token}${p.name}`;

// ---------------- 計算 ----------------
export function ownerOf(st, i) { return st.own[i] ? st.own[i].p : -1; }

export function hasMonopoly(st, pi, g) {
  return groupSquares(g).every((i) => ownerOf(st, i) === pi);
}

export function rentOf(st, i, diceSum, cardMul) {
  const s = SQUARES[i], o = st.own[i];
  if (!o || o.m) return 0;
  if (s.t === 'prop') {
    if (o.h > 0) return s.rent[o.h];
    const mono = hasMonopoly(st, o.p, s.g);
    return s.rent[0] * (mono ? 2 : 1);
  }
  if (s.t === 'rail') {
    const n = SQUARES.filter((x, j) => x.t === 'rail' && ownerOf(st, j) === o.p).length;
    return 25 * 2 ** (n - 1) * (cardMul || 1);
  }
  if (s.t === 'util') {
    const n = SQUARES.filter((x, j) => x.t === 'util' && ownerOf(st, j) === o.p).length;
    return diceSum * (cardMul === 10 ? 10 : n >= 2 ? 10 : 4);
  }
  return 0;
}

export function assetsOf(st, pi) {
  const p = st.players[pi];
  let v = p.cash;
  for (const [i, o] of Object.entries(st.own)) {
    if (o.p !== pi) continue;
    const s = SQUARES[i];
    v += o.m ? s.price / 2 : s.price;
    if (o.h) v += s.hc * o.h;
  }
  return v;
}

// 能用賣房與抵押籌到的錢
function liquidity(st, pi) {
  let v = 0;
  for (const [i, o] of Object.entries(st.own)) {
    if (o.p !== pi) continue;
    const s = SQUARES[i];
    if (o.h) v += (s.hc / 2) * o.h;
    if (!o.m) v += s.price / 2;
  }
  return v;
}

// ---------------- 動作合法性 ----------------
export function canBuild(st, pi, i) {
  const s = SQUARES[i], o = st.own[i];
  if (s.t !== 'prop' || !o || o.p !== pi || o.h >= 5) return false;
  if (!hasMonopoly(st, pi, s.g)) return false;
  const g = groupSquares(s.g);
  if (g.some((j) => st.own[j].m)) return false;
  const min = Math.min(...g.map((j) => st.own[j].h));
  if (o.h !== min) return false;
  if (st.players[pi].cash < s.hc) return false;
  if (o.h === 4) return st.hotels > 0;
  return st.houses > 0;
}

export function canSell(st, pi, i) {
  const s = SQUARES[i], o = st.own[i];
  if (s.t !== 'prop' || !o || o.p !== pi || o.h <= 0) return false;
  const max = Math.max(...groupSquares(s.g).map((j) => st.own[j]?.h || 0));
  return o.h === max;
}

export function canMortgage(st, pi, i) {
  const s = SQUARES[i], o = st.own[i];
  if (!o || o.p !== pi || o.m) return false;
  if (s.t === 'prop' && groupSquares(s.g).some((j) => (st.own[j]?.h || 0) > 0)) return false;
  return true;
}

export const unmortgageCost = (i) => Math.ceil((SQUARES[i].price / 2) * 1.1);
export function canUnmortgage(st, pi, i) {
  const o = st.own[i];
  return !!o && o.p === pi && o.m && st.players[pi].cash >= unmortgageCost(i);
}

// 目前可以管理（蓋房、抵押）嗎：輪到自己的回合結束前，或正在還債
export function canManage(st, pi) {
  if (st.winner != null) return false;
  if (st.phase === 'debt') return st.debt?.from === pi;
  return st.turn === pi && (st.phase === 'manage' || st.phase === 'roll' || st.phase === 'buy');
}

// ---------------- 移動與落點 ----------------
function moveTo(st, to, passGo = true) {
  const p = cur(st);
  tr(st, { t: 'walk', p: st.turn, from: p.pos, to });
  if (passGo && to < p.pos) { p.cash += GO_SALARY; log(st, `${nm(p)} 經過起點，領 ${GO_SALARY}`); }
  p.pos = to;
}

function sendJail(st, p) {
  tr(st, { t: 'jump', p: st.players.indexOf(p), to: JAIL });
  p.pos = JAIL;
  p.jail = 1;
  st.doubles = 0;
  st.again = false;
  log(st, `${nm(p)} 被關進海底監獄！`);
}

function pay(st, from, to, amt, why) {
  if (amt <= 0) return;
  const a = st.players[from];
  a.cash -= amt;
  if (to >= 0) st.players[to].cash += amt;
  log(st, `${nm(a)} ${why}，付 ${amt}${to >= 0 ? ` 給 ${nm(st.players[to])}` : ''}`);
  if (a.cash < 0) {
    st.debt = { from, to, back: st.phase === 'debt' ? st.debt?.back || 'manage' : 'manage' };
    st.phase = 'debt';
  }
}

function land(st, cardMul) {
  const pi = st.turn, p = cur(st), i = p.pos, s = SQUARES[i];
  const sum = st.dice[0] + st.dice[1];
  st.phase = 'manage';
  if (BUYABLE(i)) {
    const o = st.own[i];
    if (!o) { st.phase = 'buy'; return; }
    if (o.p === pi) return;
    if (o.m) { log(st, `${s.n} 抵押中，不用付租金`); return; }
    if (st.players[o.p].out) return;
    pay(st, pi, o.p, rentOf(st, i, sum, cardMul), `踩到 ${s.n}`);
    return;
  }
  if (s.t === 'tax') pay(st, pi, -1, s.amt, `繳${s.n}`);
  else if (s.t === 'gojail') sendJail(st, p);
  else if (s.t === 'chance' || s.t === 'chest') drawCard(st, s.t);
}

function drawCard(st, deck) {
  const p = cur(st), pi = st.turn;
  const list = deck === 'chance' ? CHANCE : CHEST;
  const order = st.decks[deck];
  const k = order.shift();
  order.push(k);
  const c = list[k];
  st.card = { deck, text: c.text, who: p.name };
  tr(st, { t: 'card', deck, text: c.text });
  log(st, `${nm(p)} 抽到${deck === 'chance' ? '機會' : '命運'}：${c.text}`);
  switch (c.fx) {
    case 'goto': moveTo(st, c.to); return land(st);
    case 'back': tr(st, { t: 'walk', p: pi, from: p.pos, to: (p.pos + 37) % 40, back: true }); p.pos = (p.pos + 37) % 40; return land(st);
    case 'cash': if (c.amt > 0) p.cash += c.amt; else pay(st, pi, -1, -c.amt, '卡片'); return;
    case 'jailCard': p.jailCards++; return;
    case 'jail': return sendJail(st, p);
    case 'each': {
      for (let j = 0; j < st.players.length; j++) {
        if (j === pi || st.players[j].out) continue;
        if (c.amt < 0) pay(st, pi, j, -c.amt, '卡片');
        else pay(st, j, pi, c.amt, '送禮');
        if (st.phase === 'debt') return;
      }
      return;
    }
    case 'repair': {
      let cost = 0;
      for (const o of Object.values(st.own)) if (o.p === pi) cost += o.h === 5 ? c.H : o.h * c.h;
      return pay(st, pi, -1, cost, '修繕費');
    }
    case 'nearRail': {
      let j = p.pos;
      do j = (j + 1) % 40; while (SQUARES[j].t !== 'rail');
      moveTo(st, j);
      return land(st, 2);
    }
    case 'nearUtil': {
      let j = p.pos;
      do j = (j + 1) % 40; while (SQUARES[j].t !== 'util');
      moveTo(st, j);
      return land(st, 10);
    }
    default:
  }
}

// ---------------- 玩家動作 ----------------
export function roll(st) {
  if (st.phase !== 'roll' || st.winner != null) return false;
  const p = cur(st);
  const a = die(), b = die();
  st.dice = [a, b];
  tr(st, { t: 'roll', d: [a, b] });
  st.card = null;
  const dbl = a === b;
  if (p.jail) {
    if (dbl) { p.jail = 0; log(st, `${nm(p)} 擲出 ${a}+${b} 雙數，出獄了！`); st.again = false; }
    else if (p.jail >= 3) {
      p.jail = 0;
      log(st, `${nm(p)} 第三次沒擲出雙數，付 50 出獄`);
      pay(st, st.turn, -1, 50, '保釋金');
      if (st.phase === 'debt') { st.debt.move = a + b; return true; }
    } else {
      p.jail++;
      log(st, `${nm(p)} 擲出 ${a}+${b}，還在監獄裡`);
      st.phase = 'manage';
      st.again = false;
      return true;
    }
    stepMove(st, a + b);
    st.again = false;
    return true;
  }
  if (dbl) {
    st.doubles++;
    if (st.doubles >= 3) { log(st, `${nm(p)} 連續三次雙數，太快了被海警攔下！`); sendJail(st, p); st.phase = 'manage'; return true; }
    st.again = true;
  } else { st.again = false; st.doubles = 0; }
  log(st, `${nm(p)} 擲出 ${a}+${b}${dbl ? '（雙數，可以再擲）' : ''}`);
  stepMove(st, a + b);
  return true;
}

function stepMove(st, n) {
  const p = cur(st);
  moveTo(st, (p.pos + n) % 40);
  land(st);
}

export function payJail(st) {
  const p = cur(st);
  if (st.phase !== 'roll' || !p.jail || p.cash < 50) return false;
  p.cash -= 50;
  p.jail = 0;
  log(st, `${nm(p)} 付 50 保釋出獄`);
  return true;
}

export function useJailCard(st) {
  const p = cur(st);
  if (st.phase !== 'roll' || !p.jail || !p.jailCards) return false;
  p.jailCards--;
  p.jail = 0;
  log(st, `${nm(p)} 用了出獄卡`);
  return true;
}

export function buy(st) {
  const p = cur(st), i = p.pos, s = SQUARES[i];
  if (st.phase !== 'buy' || st.own[i] || p.cash < s.price) return false;
  p.cash -= s.price;
  st.own[i] = { p: st.turn, h: 0, m: false };
  tr(st, { t: 'buy', i });
  log(st, `${nm(p)} 買下 ${s.n}（${s.price}）`);
  st.phase = 'manage';
  return true;
}

export function skipBuy(st) {
  if (st.phase !== 'buy') return false;
  log(st, `${nm(cur(st))} 決定不買 ${SQUARES[cur(st).pos].n}`);
  st.phase = 'manage';
  return true;
}

export function build(st, pi, i) {
  if (!canManage(st, pi) || st.phase === 'debt' || !canBuild(st, pi, i)) return false;
  const s = SQUARES[i], o = st.own[i];
  st.players[pi].cash -= s.hc;
  if (o.h === 4) { st.hotels--; st.houses += 4; } else st.houses--;
  o.h++;
  tr(st, { t: 'build', i });
  log(st, `${nm(st.players[pi])} 在 ${s.n} 蓋了${o.h === 5 ? '旅館' : `第 ${o.h} 棟房子`}`);
  return true;
}

export function sell(st, pi, i) {
  if (!canManage(st, pi) || !canSell(st, pi, i)) return false;
  const s = SQUARES[i], o = st.own[i];
  if (o.h === 5) {
    if (st.houses >= 4) { st.houses -= 4; st.hotels++; o.h = 4; st.players[pi].cash += s.hc / 2; }
    else { st.hotels++; st.players[pi].cash += (s.hc / 2) * 5; o.h = 0; }
  } else { o.h--; st.houses++; st.players[pi].cash += s.hc / 2; }
  log(st, `${nm(st.players[pi])} 賣掉 ${s.n} 的房子`);
  afterCash(st);
  return true;
}

export function mortgage(st, pi, i) {
  if (!canManage(st, pi) || !canMortgage(st, pi, i)) return false;
  const s = SQUARES[i];
  st.own[i].m = true;
  st.players[pi].cash += s.price / 2;
  log(st, `${nm(st.players[pi])} 抵押 ${s.n}，拿到 ${s.price / 2}`);
  afterCash(st);
  return true;
}

export function unmortgage(st, pi, i) {
  if (!canManage(st, pi) || st.phase === 'debt' || !canUnmortgage(st, pi, i)) return false;
  st.players[pi].cash -= unmortgageCost(i);
  st.own[i].m = false;
  log(st, `${nm(st.players[pi])} 贖回 ${SQUARES[i].n}`);
  return true;
}

// 還完債之後回到原本的流程
function afterCash(st) {
  if (st.phase !== 'debt' || st.players[st.debt.from].cash < 0) return;
  const d = st.debt;
  st.debt = null;
  st.phase = 'manage';
  if (d.move) stepMove(st, d.move);
}

export function bankrupt(st) {
  if (st.phase !== 'debt') return false;
  const { from, to } = st.debt;
  const p = st.players[from];
  if (p.cash >= 0) return false;
  // 先把房子賣回銀行
  for (const [i, o] of Object.entries(st.own)) {
    if (o.p !== from || !o.h) continue;
    const s = SQUARES[i];
    p.cash += (s.hc / 2) * o.h;
    if (o.h === 5) st.hotels++; else st.houses += o.h;
    o.h = 0;
  }
  for (const [i, o] of Object.entries(st.own)) {
    if (o.p !== from) continue;
    if (to >= 0) o.p = to; else delete st.own[i];
  }
  if (to >= 0) st.players[to].cash += Math.max(0, p.cash);
  st.players[to >= 0 ? to : from].jailCards += to >= 0 ? p.jailCards : 0;
  p.cash = 0;
  p.out = true;
  p.jailCards = 0;
  tr(st, { t: 'bust', p: from });
  log(st, `💥 ${nm(p)} 破產了！${to >= 0 ? `財產全歸 ${nm(st.players[to])}` : '財產收歸銀行'}`);
  st.debt = null;
  st.phase = 'manage';
  st.again = false;
  checkWinner(st);
  if (st.winner == null && st.turn === from) endTurn(st, true);
  return true;
}

function checkWinner(st) {
  const alive = st.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);
  if (alive.length === 1) {
    st.winner = alive[0];
    st.phase = 'over';
    log(st, `🏆 ${nm(st.players[alive[0]])} 獲勝！`);
  }
}

export function endTurn(st, force) {
  if (st.winner != null) return false;
  if (!force && st.phase !== 'manage') return false;
  if (!force && st.again && !cur(st).jail && !cur(st).out) {
    st.phase = 'roll';
    return true;
  }
  st.again = false;
  st.doubles = 0;
  st.card = null;
  const n = st.players.length;
  let t = st.turn;
  for (let k = 0; k < n; k++) {
    t = (t + 1) % n;
    if (t === 0) st.round++;
    if (!st.players[t].out) break;
  }
  st.turn = t;
  st.phase = 'roll';
  if (st.maxRounds && st.round > st.maxRounds) {
    let best = -1, bv = -1;
    st.players.forEach((p, i) => { if (!p.out) { const v = assetsOf(st, i); if (v > bv) { bv = v; best = i; } } });
    st.winner = best;
    st.phase = 'over';
    log(st, `⏰ ${st.maxRounds} 回合到了！總資產最多的是 ${nm(st.players[best])}（${bv}），獲勝！`);
  }
  return true;
}

// ---------------- 電腦玩家：每次呼叫做一個動作 ----------------
export function aiStep(st) {
  const pi = st.turn, p = cur(st);
  if (st.winner != null) return false;
  if (st.phase === 'debt') {
    const pid = st.debt.from;
    const mine = Object.keys(st.own).map(Number).filter((i) => st.own[i].p === pid);
    // 先賣最貴的房子，再抵押最便宜的地
    const sellable = mine.filter((i) => canSell(st, pid, i)).sort((a, b) => SQUARES[b].hc - SQUARES[a].hc);
    if (sellable.length) return sell(st, pid, sellable[0]);
    const mort = mine.filter((i) => canMortgage(st, pid, i)).sort((a, b) => SQUARES[a].price - SQUARES[b].price);
    if (mort.length) return mortgage(st, pid, mort[0]);
    return bankrupt(st);
  }
  if (st.phase === 'roll') {
    if (p.jail && p.jailCards) return useJailCard(st);
    if (p.jail && p.cash >= 400 && st.round < 20) return payJail(st);
    return roll(st);
  }
  if (st.phase === 'buy') {
    const s = SQUARES[p.pos];
    const completes = s.t === 'prop' && groupSquares(s.g).every((j) => j === p.pos || ownerOf(st, j) === pi);
    if (p.cash >= s.price && (p.cash - s.price >= 120 || completes)) return buy(st);
    return skipBuy(st);
  }
  if (st.phase === 'manage') {
    // 有閒錢就蓋房子、贖回抵押
    const mine = Object.keys(st.own).map(Number).filter((i) => st.own[i].p === pi);
    const cushion = 200;
    const bld = mine.filter((i) => canBuild(st, pi, i) && p.cash - SQUARES[i].hc >= cushion).sort((a, b) => SQUARES[b].hc - SQUARES[a].hc);
    if (bld.length) return build(st, pi, bld[0]);
    const um = mine.filter((i) => canUnmortgage(st, pi, i) && p.cash - unmortgageCost(i) >= 400);
    if (um.length) return unmortgage(st, pi, um[0]);
    return endTurn(st);
  }
  return false;
}

// 人類玩家用的建議：負債時還不出來的話只能破產
export const mustBankrupt = (st) => st.phase === 'debt' && st.players[st.debt.from].cash + liquidity(st, st.debt.from) < 0;
