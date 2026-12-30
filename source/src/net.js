// Supabase 連線層（Realtime Broadcast + Presence，rooms 資料表存檔）
// supabase-js 由 CDN 載入，放在 window.supabase
import { VERSION } from './constants.js';
let client = null;

export function initSupabase(url, key) {
  if (!window.supabase?.createClient) throw new Error('Supabase 函式庫載入失敗，請檢查網路後重新整理');
  client = window.supabase.createClient(url, key, {
    realtime: { params: { eventsPerSecond: 30 } },
    auth: { persistSession: false },
  });
  return client;
}

export async function testSupabase(url, key) {
  const c = window.supabase.createClient(url, key, { auth: { persistSession: false } });
  const { error } = await c.from('rooms').select('id').limit(1);
  if (error) throw new Error(error.message);
}

export class SupabaseSync {
  constructor(code, profile) {
    this.code = code;
    this.profile = profile;
    this.channel = null;
    this.h = {};
    this.joinedAt = Date.now();
    this.online = true;
  }

  on(e, f) {
    this.h[e] = f;
    return this;
  }

  async load() {
    const { data, error } = await client.from('rooms').select('state, updated_at').eq('id', this.code).maybeSingle();
    if (error) throw new Error('讀取房間失敗：' + error.message);
    return data ? { state: data.state, updatedAt: Date.parse(data.updated_at) } : null;
  }

  async create(state) {
    const { error } = await client.from('rooms').upsert({ id: this.code, state }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw new Error('建立房間失敗：' + error.message);
  }

  async save(state) {
    const { error } = await client.from('rooms').update({ state }).eq('id', this.code);
    if (error) console.warn('[save]', error.message);
  }

  // 彈珠冒險的共用存檔：另存在同一張表的「房號~peg」這一列
  async loadPeg(kind = 'peg') {
    const { data, error } = await client.from('rooms').select('state, updated_at').eq('id', `${this.code}~${kind}`).maybeSingle();
    if (error) { console.warn('[peg load]', error.message); return null; }
    return data?.state && typeof data.state === 'object' ? data.state : null;
  }

  async savePeg(blob, kind = 'peg') {
    const { error } = await client.from('rooms').upsert({ id: `${this.code}~${kind}`, state: blob }, { onConflict: 'id' });
    if (error) console.warn('[peg save]', error.message);
  }

  connect() {
    const ch = client.channel(`aquarium-${this.code}`, {
      config: { broadcast: { self: false, ack: false }, presence: { key: this.profile.pid } },
    });
    this.channel = ch;
    for (const ev of ['state', 'act', 'ev', 'cur', 'emo', 'peg']) {
      ch.on('broadcast', { event: ev }, ({ payload }) => this.h[ev]?.(payload));
    }
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState();
      const players = [];
      for (const key of Object.keys(st)) {
        const m = st[key]?.[0];
        if (!m || typeof m.pid !== 'string') continue;
        players.push({
          pid: m.pid.slice(0, 20),
          name: String(m.name || '玩家').slice(0, 12),
          color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffffff',
          joinedAt: Number(m.joinedAt) || 0,
          v: typeof m.v === 'string' ? m.v.slice(0, 20) : '',
        });
      }
      this.h.players?.(players);
    });
    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track({ pid: this.profile.pid, name: this.profile.name, color: this.profile.color, joinedAt: this.joinedAt, v: VERSION });
        this.h.status?.('connected');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.h.status?.('error');
      }
    });
  }

  send(event, payload) {
    this.channel?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }

  async leave() {
    if (!this.channel) return;
    const ch = this.channel;
    this.channel = null;
    await ch.untrack().catch(() => {});
    await client.removeChannel(ch).catch(() => {});
  }
}
