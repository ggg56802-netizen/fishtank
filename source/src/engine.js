// =========================================================
// GameEngine：把模擬、網路同步、主機選舉、存檔串在一起
//
// 同步模型（Host-authoritative）：
//   1. 房間裡「最早加入」的玩家就是主機（leader），由 Presence 名單決定，
//      每個人用相同規則排序，所以大家會得到相同的答案。
//   2. 主機執行完整模擬，每 200ms 廣播一次狀態快照，每 6 秒寫入資料庫。
//   3. 其他玩家的操作（餵食、收金幣、清潔、購買）透過 'act' 廣播送給主機套用。
//   4. 主機離開時，下一位最早加入的玩家自動接手，用手上最新的快照繼續跑。
// =========================================================
import {
  createInitialState, normalizeState, step, applyAction, kinematic, catchUp, snapshot, persistable,
} from './simulation.js';
import { sfx } from '../lib/audio.js';

const STATE_INTERVAL = 0.3;   // 秒
const SAVE_INTERVAL = 6;      // 秒
const CURSOR_INTERVAL = 80;   // 毫秒
const ELECTION_DELAY = 1500;  // 毫秒：等 Presence 名單穩定再決定主機

const rank = (p) => [p.joinedAt || 0, p.pid];
const before = (a, b) => {
  const ra = rank(a), rb = rank(b);
  return ra[0] !== rb[0] ? ra[0] < rb[0] : ra[1] < rb[1];
};

export class GameEngine {
  constructor(sync, profile) {
    this.sync = sync;
    this.profile = profile;
    this.state = null;
    this.isLeader = false;
    this.electionReady = false;
    this.players = [];
    this.cursors = new Map();   // pid -> {x,y,tool,name,color,at}
    this.hiddenDrops = new Set();
    this.listeners = new Set();
    this.fxHandler = null;      // Renderer 特效
    this.status = 'connecting';
    this.pendingCatchup = 0;
    this.caughtUp = false;
    this._stateT = 0;
    this._saveT = 0;
    this._lastCursor = 0;
    this._lastStateFrom = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify(msg) {
    for (const fn of this.listeners) fn(msg);
  }

  // ---------------- 啟動 ----------------
  async start({ create = false } = {}) {
    let row = await this.sync.load();
    if (!row) {
      if (!create && this.sync.online) throw new Error('找不到這個房間代碼，請確認是否輸入正確');
      const init = createInitialState();
      await this.sync.create(persistable(init));
      row = { state: init, updatedAt: Date.now() };
    }
    if (this.stopped) return;
    this.state = normalizeState(row.state);
    const savedAt = row.state?.savedAt || row.updatedAt || Date.now();
    this.pendingCatchup = Math.max(0, (Date.now() - savedAt) / 1000);

    this.sync
      .on('status', (s) => {
        this.status = s;
        this._notify({ type: 'status', status: s });
      })
      .on('players', (players) => this._onPlayers(players))
      .on('state', (p) => this._onRemoteState(p))
      .on('act', (a) => this._onRemoteAction(a))
      .on('ev', (evs) => this._handleEvents(evs, false))
      .on('cur', (c) => this._onCursor(c))
      .on('emo', (e) => this._onEmoji(e))
      .on('peg', (p) => { if (p && typeof p === 'object' && typeof p.pid === 'string' && p.pid !== this.profile.pid) this._notify({ type: 'peg', p }); });
    this.sync.connect();

    setTimeout(() => {
      if (this.stopped) return;
      this.electionReady = true;
      this._elect();
    }, ELECTION_DELAY);

    this._onHide = () => { if (this.isLeader) this.save(); };
    window.addEventListener('pagehide', this._onHide);
    document.addEventListener('visibilitychange', this._onHide);
  }

  async stop() {
    this.stopped = true;
    if (!this._onHide) return this.sync.leave();
    window.removeEventListener('pagehide', this._onHide);
    document.removeEventListener('visibilitychange', this._onHide);
    if (this.isLeader) await this.save();
    await this.sync.leave();
  }

  // ---------------- 主機選舉 ----------------
  _onPlayers(players) {
    const known = new Set(this.players.map((p) => p.pid));
    const joined = players.filter((p) => !known.has(p.pid) && p.pid !== this.profile.pid);
    const gone = new Set(players.map((p) => p.pid));
    for (const pid of this.cursors.keys()) if (!gone.has(pid)) this.cursors.delete(pid);
    this.players = players;
    if (this.electionReady) {
      for (const p of joined) this._notify({ type: 'toast', text: `${p.name} 游進了水族箱`, tone: 'info' });
    }
    this._elect();
    this._notify({ type: 'players', players });
  }

  _elect() {
    if (!this.electionReady) return;
    const me = { pid: this.profile.pid, joinedAt: this.sync.joinedAt };
    let leader = me;
    for (const p of this.players) if (before(p, leader)) leader = p;
    const wasLeader = this.isLeader;
    this.isLeader = leader.pid === me.pid;
    if (this.isLeader && !wasLeader) {
      // 第一次當主機、而且房間只有自己 → 補算離線期間的變化
      if (!this.caughtUp && this.players.filter((p) => p.pid !== me.pid).length === 0 && !this._lastStateFrom) {
        const evs = catchUp(this.state, this.pendingCatchup);
        this._handleEvents(evs, true);
      }
      this.caughtUp = true;
      this._stateT = STATE_INTERVAL; // 立刻廣播一次
    }
    if (wasLeader !== this.isLeader) this._notify({ type: 'leader', isLeader: this.isLeader });
  }

  _onRemoteState(p) {
    if (!p || !p.state || !p.from) return;
    this._lastStateFrom = p.from.pid;
    if (this.isLeader) {
      // 兩個主機同時存在（名單還沒同步）→ 比較早加入的那位勝出
      const me = { pid: this.profile.pid, joinedAt: this.sync.joinedAt };
      if (!before(p.from, me)) return;
      this.isLeader = false;
      this._notify({ type: 'leader', isLeader: false });
    }
    this.caughtUp = true;
    const s = normalizeState(p.state);
    // 已經在本機點掉的金幣，等主機確認前先繼續藏著
    const ids = new Set(s.drops.map((d) => d.id));
    for (const id of this.hiddenDrops) if (!ids.has(id)) this.hiddenDrops.delete(id);
    this.state = s;
  }

  // ---------------- 每幀 ----------------
  tick(dt) {
    if (!this.state) return;
    if (this.isLeader) {
      const evs = step(this.state, dt);
      if (evs.length) this._broadcastEvents(evs);
      this._stateT += dt;
      if (this._stateT >= STATE_INTERVAL) {
        this._stateT = 0;
        this.sync.send('state', { from: { pid: this.profile.pid, joinedAt: this.sync.joinedAt }, state: snapshot(this.state) });
      }
      this._saveT += dt;
      if (this._saveT >= SAVE_INTERVAL) {
        this._saveT = 0;
        this.save();
      }
    } else {
      kinematic(this.state, dt);
    }
  }

  async save() {
    if (!this.state || !this.electionReady) return;
    await this.sync.save(persistable(this.state));
  }

  // ---------------- 玩家動作 ----------------
  dispatch(action) {
    if (!this.state) return;
    const a = { ...action, pid: this.profile.pid, name: this.profile.name, color: this.profile.color };
    this._actionFx(a, true);
    if (a.type === 'collect') this.hiddenDrops.add(a.id);
    this.sync.send('act', a);
    if (this.isLeader) {
      const evs = applyAction(this.state, a);
      if (evs.length) this._broadcastEvents(evs);
    }
  }

  _onRemoteAction(a) {
    if (!a || typeof a.type !== 'string') return;
    this._actionFx(a, false);
    if (this.isLeader && this.state) {
      const evs = applyAction(this.state, a);
      if (evs.length) this._broadcastEvents(evs);
    }
  }

  // 每個人都會在本機播放動作的視覺／音效
  _actionFx(a, mine) {
    const fx = this.fxHandler;
    if (a.type === 'feed') {
      sfx.feed();
      fx?.ripple(a.x, a.y, a.color);
    } else if (a.type === 'tap') {
      sfx.tap();
      fx?.ripple(a.x, a.y, a.color, true);
    } else if (a.type === 'scrub') {
      if (mine || Math.random() < 0.5) sfx.scrub();
    } else if (a.type === 'buy') {
      sfx.buy();
    }
  }

  _broadcastEvents(evs) {
    this.sync.send('ev', evs);
    this._handleEvents(evs, true);
  }

  _handleEvents(evs, local) {
    if (!Array.isArray(evs)) return;
    const fx = this.fxHandler;
    for (const e of evs) {
      if (!e || typeof e !== 'object') continue;
      if (e.type === 'toast') {
        if (e.to && e.to !== this.profile.pid) continue;
        if (e.tone === 'rare') sfx.chime();
        this._notify({ type: 'toast', text: String(e.text).slice(0, 120), tone: e.tone });
      } else if (e.type === 'collected') {
        const look = { p: ['珍珠', '#ffd6ff'], s: ['貝殼', '#ffd9c7'], g: ['海晶石', '#8ff3ff'] }[e.k];
        if (e.k === 'p' || e.k === 'g') sfx.pearl(); else if (e.k === 's') sfx.pop(); else sfx.coin();
        fx?.floater(e.x, e.y, look ? `+${e.v} ${look[0]}` : `+${e.v}`, look ? look[1] : '#ffe066');
        this.hiddenDrops.delete(e.id);
      } else if (e.type === 'eat') {
        if (Math.random() < 0.6) sfx.bubble(0.08);
      } else if (e.type === 'sparkle') {
        fx?.sparkle(e.x, e.y);
      } else if (e.type === 'heart') {
        fx?.floater(e.x, e.y - 20, '💞', '#fff', 30);
      } else if (e.type === 'clean') {
        fx?.sparkle(e.x, e.y, '#d9fff0');
      } else if (e.type === 'honk') {
        sfx.honk();
        fx?.floater(e.x, e.y - 30, ['😂', '🤡', '🤣', '💄'][Math.floor(Math.random() * 4)], '#fff', 30);
      } else if (e.type === 'assist') {
        this._notify({ type: 'assist', kind: String(e.kind), to: String(e.to), from: String(e.from || '朋友').slice(0, 12) });
      } else if (e.type === 'splash') {
        sfx.bubble(0.2);
        fx?.splash(e.x, e.y);
      }
    }
    void local;
  }

  // ---------------- 游標與表情 ----------------
  sendCursor(x, y, tool) {
    const now = performance.now();
    this.me = { x, y };
    if (now - this._lastCursor < CURSOR_INTERVAL) return;
    this._lastCursor = now;
    this.sync.send('cur', { pid: this.profile.pid, x: Math.round(x), y: Math.round(y), tool });
  }

  _onCursor(c) {
    if (!c || typeof c.pid !== 'string') return;
    const p = this.players.find((q) => q.pid === c.pid);
    this.cursors.set(c.pid, {
      pid: c.pid,
      x: Number(c.x),
      y: Number(c.y),
      tool: typeof c.tool === 'string' ? c.tool.slice(0, 8) : '',
      name: p?.name || '朋友',
      color: p?.color || '#ffffff',
      at: performance.now(),
    });
  }

  // 彈珠冒險直播／觀戰訊息
  sendPeg(p) {
    this.sync.send('peg', { ...p, pid: this.profile.pid, name: this.profile.name });
  }

  sendEmoji(char) {
    this.sync.send('emo', { pid: this.profile.pid, char });
    this._onEmoji({ pid: this.profile.pid, char }, true);
  }

  _onEmoji(e, mine = false) {
    if (!e || typeof e.char !== 'string') return;
    const pos = mine ? this.me : this.cursors.get(e.pid);
    const x = pos?.x ?? 600;
    const y = pos?.y ?? 300;
    sfx.pop();
    this.fxHandler?.floater(x + 10, y - 30, e.char.slice(0, 4), '#fff', 34, 2.2);
  }

  visibleCursors() {
    const now = performance.now();
    const out = [];
    for (const c of this.cursors.values()) if (now - c.at < 8000) out.push(c);
    return out;
  }
}
