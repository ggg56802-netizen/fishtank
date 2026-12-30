// =========================================================
// 遊戲模擬（純邏輯，不碰 DOM）
// 只有「主機（leader）」會執行 step() 與 applyAction()，
// 其他玩家收到廣播的狀態快照後只做 kinematic() 外插，避免雙方算出不同結果。
// =========================================================
import {
  WORLD, SPECIES, DECOR, LIGHTS, PREMIUM_PACK, STAGE_SCALE, STAGE_NAMES, CURRENCY, TRADE, BLESS, ACCESSORIES, ASSISTS, MAKEUP, MAKEUP_JOKES,
  MAX_FISH, MAX_ALGAE, MAX_DROPS, MAX_FOOD, MAX_DECOR, FISH_NAMES,
} from './constants.js';

const { W, H, SURFACE, SAND } = WORLD;
// 生物產出資源所需時間的倍率（3 = 比原本多 200%）
const HARVEST_TIME = 3;
// 水藻生成速度倍率（0.1 = 比原本少 90%）
const ALGAE_SPAWN = 0.1;
const assistAt = new Map();
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const uid = () => Math.random().toString(36).slice(2, 9);

export function makeFish(sp, t = 0, opts = {}) {
  const S = SPECIES[sp];
  return {
    id: uid(),
    sp,
    name: FISH_NAMES[Math.floor(Math.random() * FISH_NAMES.length)],
    x: opts.x ?? rand(150, W - 150),
    y: opts.y ?? rand(SURFACE + 80, SAND - 120),
    vx: rand(-1, 1) * S.speed * 0.5,
    vy: rand(-0.3, 0.3) * S.speed * 0.3,
    wa: rand(0, Math.PI * 2), // 漫遊角度
    full: 80,                 // 飽食度 0-100
    mood: 70,                 // 心情 0-100
    growth: 0,                // 當前階段成長進度 0-1
    stage: 0,                 // 0 幼魚 1 成魚 2 稀有變異
    hue: Math.round(rand(-18, 18)),
    timer: S.interval * HARVEST_TIME * rand(0.5, 1.2),
    boost: 0,                 // 高級飼料加速剩餘秒數
    born: t,
  };
}

export function createInitialState() {
  return {
    v: 1,
    t: 0,
    coins: 80,
    pearls: 0,
    harmony: 20,
    water: 100,
    night: false,
    light: 'classic',
    ownedLights: ['classic'],
    premium: 3,
    shells: 0,
    gems: 0,
    blessUntil: 0,
    bets: {},
    tears: 0,
    accessories: {},
    decor: [
      { id: uid(), type: 'kelp', x: 170, s: 1 },
      { id: uid(), type: 'rock', x: 930, s: 1.1 },
      { id: uid(), type: 'kelp', x: 1060, s: 0.85 },
    ],
    fish: [makeFish('guppy'), makeFish('guppy'), makeFish('neon')],
    food: [],
    drops: [],
    algae: [],
    tap: null,
    feedLog: {},
    scrubLog: {},
    coopToastAt: -99,
    scrubToastAt: -99,
    stats: { fed: 0, coopFeeds: 0, cleaned: 0, collected: 0 },
    savedAt: Date.now(),
  };
}

// 讀到舊版或不完整的存檔時補齊欄位
export function normalizeState(s) {
  const base = createInitialState();
  if (!s || typeof s !== 'object') return base;
  const out = { ...base, ...s };
  for (const k of ['decor', 'fish', 'food', 'drops', 'algae', 'ownedLights']) {
    if (!Array.isArray(out[k])) out[k] = base[k];
  }
  out.fish = out.fish.filter((f) => SPECIES[f.sp]);
  out.decor = out.decor.filter((d) => DECOR[d.type]);
  if (!LIGHTS[out.light]) out.light = 'classic';
  out.stats = { ...base.stats, ...(s.stats || {}) };
  out.feedLog = out.feedLog || {};
  out.scrubLog = out.scrubLog || {};
  if (!out.bets || typeof out.bets !== 'object') out.bets = {};
  if (!out.pegBest || typeof out.pegBest !== 'object') out.pegBest = {};
  if (!out.accessories || typeof out.accessories !== 'object') out.accessories = {};
  out.tears = Number(out.tears) || 0;
  return out;
}

const decorMoodBonus = (state) =>
  Math.min(20, state.decor.reduce((sum, d) => sum + (DECOR[d.type]?.mood || 0), 0));

// ---------------- 其他移動方式 ----------------
function nearestFood(state, f, filter) {
  let best = Infinity, target = null;
  for (const p of state.food) {
    if (filter && !filter(p)) continue;
    const d = (p.x - f.x) ** 2 + (p.y - f.y) ** 2;
    if (d < best) { best = d; target = p; }
  }
  return target;
}

// 沙地爬行：螃蟹、海星、清潔蝦、章魚
function crawl(state, f, dt, S, sc) {
  const groundY = SAND - S.size * sc * 0.35;
  f.y += (groundY - f.y) * Math.min(1, dt * 2.5); // 剛放進來時會慢慢沉到沙地
  f.vy = 0;
  const cleaner = S.helper === 'food';
  let target = null;
  if (f.full < (cleaner ? 99 : 85)) {
    target = nearestFood(state, f, (p) => p.y > SAND - (cleaner ? 220 : 90));
  }
  f.wa += rand(-1, 1) * dt * 0.8;
  let desired;
  if (target) desired = Math.sign(target.x - f.x) * S.speed * 1.3;
  else desired = Math.cos(f.wa) * S.speed * (0.4 + 0.6 * Math.max(0, Math.sin(state.t * 0.4 + f.hue)));
  f.vx += (desired - f.vx) * Math.min(1, dt * 2);
  if (f.x < 60) f.vx = Math.abs(f.vx) + 1;
  if (f.x > W - 60) f.vx = -Math.abs(f.vx) - 1;
  f.x = clamp(f.x + f.vx * dt, 30, W - 30);
}

// 玻璃上爬：蝸牛，會吃水藻
function glassCrawl(state, f, dt, S) {
  let target = null, best = Infinity;
  for (const al of state.algae) {
    const d = (al.x - f.x) ** 2 + (al.y - f.y) ** 2;
    if (d < best) { best = d; target = al; }
  }
  let dx, dy;
  if (target) { dx = target.x - f.x; dy = target.y - f.y; }
  else { f.wa += rand(-1, 1) * dt * 0.6; dx = Math.cos(f.wa); dy = Math.sin(f.wa); }
  const d = Math.hypot(dx, dy) || 1;
  const sp = S.speed * (target && d < target.r * 0.5 ? 0.15 : 1);
  const k = Math.min(1, dt * 2);
  f.vx += ((dx / d) * sp - f.vx) * k;
  f.vy += ((dy / d) * sp - f.vy) * k;
  f.x = clamp(f.x + f.vx * dt, 25, W - 25);
  f.y = clamp(f.y + f.vy * dt, SURFACE + 20, SAND - 15);
  if (target && Math.sqrt(best) < target.r * 0.8) {
    target.a -= 0.12 * dt;
    f.full = clamp(f.full + 3 * dt, 0, 100);
    if (target.a < 0.06) {
      state.algae.splice(state.algae.indexOf(target), 1);
      state.stats.cleaned += 1;
    }
  }
}

// 漂浮（水母）與懸停（海馬）
function drift(state, f, dt, S, hover) {
  f.wa += rand(-1, 1) * dt * 0.5;
  const pulse = Math.sin(state.t * (hover ? 0.9 : 1.6) + f.hue);
  let tvx = Math.cos(f.wa) * S.speed * (hover ? 0.6 : 1);
  let tvy = hover ? pulse * S.speed * 0.4 : -Math.max(0, pulse) * S.speed * 1.5 + S.speed * 0.35;
  if (f.full < 80 && state.food.length) {
    const p = nearestFood(state, f);
    const dx = p.x - f.x, dy = p.y - f.y, dd = Math.hypot(dx, dy) || 1;
    tvx = (dx / dd) * S.speed * 1.6;
    tvy = (dy / dd) * S.speed * 1.6;
  }
  if (f.y < SURFACE + 70) tvy = Math.abs(tvy) + S.speed * 0.3;
  if (f.y > SAND - 70) tvy = -Math.abs(tvy) - S.speed * 0.3;
  if (f.x < 70) tvx = Math.abs(tvx) + 4;
  if (f.x > W - 70) tvx = -Math.abs(tvx) - 4;
  f.vx += (tvx - f.vx) * Math.min(1, dt * 1.5);
  f.vy += (tvy - f.vy) * Math.min(1, dt * 2);
  f.x = clamp(f.x + f.vx * dt, 20, W - 20);
  f.y = clamp(f.y + f.vy * dt, SURFACE + 30, SAND - 25);
}

// ---------------- Boids 群游 + 目標追逐 ----------------
function steerFish(state, f, dt) {
  const S = SPECIES[f.sp];
  const sc = STAGE_SCALE[f.stage];
  const mv = S.move || 'swim';
  if (mv === 'crawl') return crawl(state, f, dt, S, sc);
  if (mv === 'glass') return glassCrawl(state, f, dt, S);
  if (mv === 'drift' || mv === 'hover') return drift(state, f, dt, S, mv === 'hover');
  const moodF = f.mood / 100;
  let maxSpeed = S.speed * (0.65 + 0.45 * moodF);
  let ax = 0;
  let ay = 0;

  // 1) 漫遊：緩慢變化的方向向量
  f.wa += rand(-1, 1) * 1.6 * dt;
  ax += Math.cos(f.wa) * S.speed * 0.35;
  ay += Math.sin(f.wa) * S.speed * 0.18;

  // 2) 群聚：同種魚的凝聚與對齊；所有魚的分離
  let cx = 0, cy = 0, avx = 0, avy = 0, n = 0;
  for (const o of state.fish) {
    if (o === f) continue;
    const dx = o.x - f.x;
    const dy = o.y - f.y;
    const d2 = dx * dx + dy * dy;
    const minD = (S.size * sc + SPECIES[o.sp].size * STAGE_SCALE[o.stage]) * 1.1;
    if (d2 < minD * minD && d2 > 0.01) {
      const d = Math.sqrt(d2);
      ax -= (dx / d) * 160 * (1 - d / minD);
      ay -= (dy / d) * 160 * (1 - d / minD);
    }
    if (S.school && o.sp === f.sp && d2 < 150 * 150) {
      cx += o.x; cy += o.y; avx += o.vx; avy += o.vy; n++;
    }
  }
  if (n > 0) {
    ax += (cx / n - f.x) * 0.5;
    ay += (cy / n - f.y) * 0.5;
    ax += (avx / n - f.vx) * 0.7;
    ay += (avy / n - f.vy) * 0.7;
  }

  // 3) 目標：餓了找飼料；否則被敲玻璃吸引
  let target = null;
  if (f.full < 88 && state.food.length) {
    let best = Infinity;
    for (const p of state.food) {
      const d = (p.x - f.x) ** 2 + (p.y - f.y) ** 2;
      if (d < best) { best = d; target = p; }
    }
    if (target) maxSpeed *= f.full < 40 ? 1.6 : 1.3;
  } else if (state.tap && state.t - state.tap.t < 4) {
    const d = Math.hypot(state.tap.x - f.x, state.tap.y - f.y);
    if (d < 520 && d > 30) { target = state.tap; maxSpeed *= 1.35; }
  }
  if (target) {
    const dx = target.x - f.x;
    const dy = target.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    ax += ((dx / d) * maxSpeed - f.vx) * 2.4;
    ay += ((dy / d) * maxSpeed - f.vy) * 2.4;
  }

  // 4) 邊界：柔性推回
  const m = 70;
  const top = SURFACE + 30;
  const bottom = SAND - 25;
  if (f.x < m) ax += (m - f.x) * 4;
  if (f.x > W - m) ax -= (f.x - (W - m)) * 4;
  if (f.y < top + 40) ay += (top + 40 - f.y) * 4;
  if (f.y > bottom - 30) ay -= (f.y - (bottom - 30)) * 4;
  // 魚比較喜歡水平游
  ay -= f.vy * 0.8;

  f.vx += ax * dt;
  f.vy += ay * dt;
  const sp = Math.hypot(f.vx, f.vy);
  const minSpeed = maxSpeed * 0.22;
  if (sp > maxSpeed) { f.vx *= maxSpeed / sp; f.vy *= maxSpeed / sp; }
  else if (sp < minSpeed && sp > 0) { f.vx *= minSpeed / sp; f.vy *= minSpeed / sp; }

  f.x = clamp(f.x + f.vx * dt, 20, W - 20);
  f.y = clamp(f.y + f.vy * dt, top, bottom);
}

// ---------------- 主機每幀模擬 ----------------
export function step(state, dt, events = []) {
  dt = Math.min(dt, 0.1);
  state.t += dt;
  const t = state.t;
  const decorBonus = decorMoodBonus(state);

  // 飼料下沉
  for (let i = state.food.length - 1; i >= 0; i--) {
    const p = state.food[i];
    if (p.y < SAND - 8) {
      p.y += 34 * dt;
      p.x += Math.sin(t * 2 + p.y * 0.05) * 6 * dt;
    } else {
      p.rest = (p.rest || 0) + dt;
      if (p.rest > 18) {
        state.food.splice(i, 1);
        // 沒吃完的飼料會弄髒水
        if (state.algae.length < MAX_ALGAE && Math.random() < ALGAE_SPAWN) state.algae.push(newAlgae(p.x, SAND - rand(30, 120)));
      }
    }
  }

  // 魚
  for (const f of state.fish) {
    const S = SPECIES[f.sp];
    const sc = STAGE_SCALE[f.stage];
    steerFish(state, f, dt);

    // 吃飼料
    const reach = S.size * sc * 0.9 + 7;
    for (let i = state.food.length - 1; i >= 0; i--) {
      const p = state.food[i];
      if (Math.abs(p.x - f.x) < reach && Math.abs(p.y - f.y) < reach && f.full < 98) {
        state.food.splice(i, 1);
        f.full = clamp(f.full + (p.pr ? 38 : 24), 0, 100);
        f.mood = clamp(f.mood + (p.pr ? 10 : 4), 0, 100);
        if (p.pr) f.boost = Math.min(f.boost + 60, 180);
        events.push({ type: 'eat', x: p.x, y: p.y, pr: !!p.pr });
        break;
      }
    }

    // 飽食度與心情
    f.full = clamp(f.full - 0.2 * dt, 0, 100);
    let moodTarget = 30 + decorBonus;
    moodTarget += f.full > 55 ? 30 : f.full > 25 ? 12 : -15;
    moodTarget += state.water > 75 ? 20 : state.water > 45 ? 6 : -22;
    moodTarget += state.harmony * 0.1;
    f.mood = clamp(f.mood + (clamp(moodTarget, 0, 100) - f.mood) * 0.06 * dt, 0, 100);
    if (f.boost > 0) f.boost = Math.max(0, f.boost - dt);

    // 成長
    if (f.stage < 2) {
      const base = f.stage === 0 ? 1 / 150 : 1 / 320;
      let rate = base * (0.5 + f.mood / 100);
      rate *= f.full > 30 ? 1 : 0.12;
      rate *= state.water > 40 ? 1 : 0.4;
      if (f.boost > 0) rate *= 1.8;
      f.growth += rate * dt;
      if (f.growth >= 1) {
        if (f.stage === 0) {
          f.stage = 1;
          f.growth = 0;
          events.push({ type: 'toast', text: `${f.name}（${S.name}）長成${STAGE_NAMES[1]}了！`, tone: 'good' });
        } else {
          // 稀有變異：原本的 1/5（和諧度 0 → 6%，和諧度 100 → 14%）；「變異祝福」期間機率加倍
          const chance = (0.06 + state.harmony * 0.0008) * (state.blessUntil > state.t ? 2 : 1);
          if (Math.random() < chance) {
            f.stage = 2;
            f.growth = 1;
            f.hue = Math.round(rand(0, 360));
            events.push({ type: 'toast', text: `✨ ${f.name} 出現稀有變異！`, tone: 'rare' });
            events.push({ type: 'sparkle', x: f.x, y: f.y });
          } else {
            f.growth = 0.45;
          }
        }
      }
    }

    // 產出資源：所有生物都不會自己掉落，要等玩家手動採集（採集前不會再累積）
    if (f.ready) continue;
    f.timer -= dt * (0.5 + f.mood / 100) * (f.full > 15 ? 1 : 0.3);
    if (f.timer <= 0) {
      f.timer = S.interval * HARVEST_TIME * rand(0.8, 1.25);
      f.ready = rollHarvest(state, f, S);
    }
  }

  // 金幣下沉與消失
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i];
    if (d.y < SAND - 12) d.y += 20 * dt;
    d.ttl -= dt;
    if (d.ttl <= 0) state.drops.splice(i, 1);
  }

  // 水藻生成與成長
  const spawnRate = 0.022 * (1 + state.fish.length / 6) * ALGAE_SPAWN;
  if (state.algae.length < MAX_ALGAE && Math.random() < spawnRate * dt) {
    state.algae.push(newAlgae());
  }
  let load = 0;
  for (const a of state.algae) {
    a.a = Math.min(1, a.a + 0.0045 * dt);
    a.r = Math.min(a.rm, a.r + 0.06 * dt);
    load += a.a * (a.r / 35);
  }
  load += state.food.filter((p) => p.rest > 6).length * 0.6;
  state.water = clamp(100 - load * 2.3, 0, 100);

  // 和諧度慢慢回落
  state.harmony = clamp(state.harmony - 0.025 * dt, 0, 100);
  if (state.tap && t - state.tap.t > 4) state.tap = null;

  return events;
}

function newAlgae(x, y) {
  const rm = rand(22, 46);
  return {
    id: uid(),
    x: x ?? rand(40, W - 40),
    y: y ?? rand(SURFACE + 30, SAND - 30),
    r: rm * 0.5,
    rm,
    a: 0.12,
    s: Math.floor(rand(0, 9999)), // 形狀亂數種子
  };
}

// 採集內容：魚類多為金幣；海洋生物多為貝殼；稀有變異與大型生物有機會出海晶石
// 非金幣資源依稀有度調降：貝殼 -50%、珍珠 -70%、海晶石 -90%
// 金幣總產量為原本的 30%（扣掉的資源機率不會變成額外金幣）
export function rollHarvest(state, f, S) {
  const sea = S.group === 'sea';
  const gem0 = (f.stage === 2 ? (sea ? 0.1 : 0.08) : 0) + (S.big ? (sea ? 0.06 : 0.04) : 0);
  const pearl0 = sea ? [0, 0.06, 0.15][f.stage] : [0, 0.05, 0.14][f.stage];
  const shell0 = sea ? 0.45 : 0.05;
  const gem = gem0 * 0.1;
  const pearl = pearl0 * 0.3;
  const shell = shell0 * 0.5;
  const r = Math.random();
  if (r < gem) return { k: 'g', v: 1 };
  if (r < gem + pearl) return { k: 'p', v: 1 };
  if (r < gem + pearl + shell) return { k: 's', v: sea && f.stage >= 1 ? 2 : 1 };
  const mult = sea ? [0.6, 1.2, 1.8] : [0.5, 1, 1.6];
  const coinFactor = (0.3 * (1 - gem0 - pearl0 - shell0)) / (1 - gem - pearl - shell);
  const before = Math.max(1, Math.round(S.coin * mult[f.stage] * (1 + state.harmony / 100)));
  const x = before * coinFactor;
  // 不到 1 枚時：依機率給 1 枚，否則這一輪沒有東西可採（平均產量維持在 30%）
  if (x < 1) return Math.random() < x ? { k: 'c', v: 1 } : null;
  return { k: 'c', v: Math.floor(x) + (Math.random() < x % 1 ? 1 : 0) };
}

const addRes = (state, k, v) => {
  if (k === 'p') state.pearls += v;
  else if (k === 's') state.shells += v;
  else if (k === 'g') state.gems += v;
  else state.coins += v;
};

// ---------------- 玩家動作（只由主機套用） ----------------
export function applyAction(state, a, events = []) {
  const t = state.t;
  switch (a.type) {
    case 'feed': {
      const pr = !!a.premium;
      if (pr && state.premium <= 0) {
        events.push({ type: 'toast', text: '高級飼料用完了，去商店補貨吧', to: a.pid });
        break;
      }
      if (state.food.length >= MAX_FOOD) break;
      if (pr) state.premium -= 1;
      const n = pr ? 2 : 3;
      const x = clamp(a.x, 30, W - 30);
      const y = clamp(a.y, SURFACE, SAND - 40);
      for (let i = 0; i < n; i++) {
        state.food.push({ id: uid(), x: x + rand(-14, 14), y: y + rand(-6, 6), pr: pr ? 1 : 0 });
      }
      state.stats.fed += 1;
      state.harmony = clamp(state.harmony + 0.4, 0, 100);
      // 合作餵食：另一位玩家 8 秒內也餵過
      const partner = Object.entries(state.feedLog).find(([pid, ft]) => pid !== a.pid && t - ft < 8);
      if (partner && t - state.coopToastAt > 4) {
        state.harmony = clamp(state.harmony + 5, 0, 100);
        state.stats.coopFeeds += 1;
        state.coopToastAt = t;
        events.push({ type: 'toast', text: '合作餵食！和諧度 +5', tone: 'coop' });
        events.push({ type: 'heart', x, y });
      }
      state.feedLog[a.pid] = t;
      break;
    }
    case 'tap': {
      state.tap = { x: clamp(a.x, 30, W - 30), y: clamp(a.y, SURFACE + 40, SAND - 40), t };
      for (const f of state.fish) {
        if (Math.hypot(f.x - a.x, f.y - a.y) < 260) f.mood = clamp(f.mood + 2, 0, 100);
      }
      break;
    }
    case 'collect': {
      const i = state.drops.findIndex((d) => d.id === a.id);
      if (i < 0) break;
      const d = state.drops[i];
      state.drops.splice(i, 1);
      addRes(state, d.k, d.v);
      state.stats.collected += 1;
      events.push({ type: 'collected', k: d.k, v: d.v, x: d.x, y: d.y, pid: a.pid, color: a.color });
      break;
    }
    case 'scrub': {
      const r = 46;
      let hit = false;
      for (let i = state.algae.length - 1; i >= 0; i--) {
        const al = state.algae[i];
        if (Math.hypot(al.x - a.x, al.y - a.y) < r + al.r * 0.6) {
          al.a -= 0.2;
          hit = true;
          if (al.a < 0.06) {
            state.algae.splice(i, 1);
            state.stats.cleaned += 1;
            events.push({ type: 'clean', x: al.x, y: al.y });
          }
        }
      }
      if (hit) {
        const partner = Object.entries(state.scrubLog).find(([pid, st]) => pid !== a.pid && t - st < 2.5);
        if (partner) {
          state.harmony = clamp(state.harmony + 0.35, 0, 100);
          if (t - state.scrubToastAt > 8) {
            state.scrubToastAt = t;
            events.push({ type: 'toast', text: '一起擦玻璃！和諧度上升中', tone: 'coop' });
          }
        }
        state.scrubLog[a.pid] = t;
      }
      break;
    }
    case 'buy':
      buy(state, a, events);
      break;
    case 'night':
      state.night = !!a.value;
      break;
    case 'light':
      if (state.ownedLights.includes(a.id)) state.light = a.id;
      break;
    case 'wager': {
      // 深海彈珠冒險：押注（從共享資源扣除）
      const amount = Math.floor(Number(a.amount));
      const cur = a.cur;
      if (!CURRENCY[cur] || !(amount >= 1) || typeof a.betId !== 'string' || state.bets[a.betId]) break;
      if (Object.keys(state.bets).length >= 20) break;
      if (state[cur] < amount) {
        events.push({ type: 'toast', text: `${CURRENCY[cur]}不夠，無法押注`, to: a.pid });
        break;
      }
      state[cur] -= amount;
      state.bets[a.betId] = { pid: a.pid, cur, amount, t: state.t };
      events.push({ type: 'toast', text: `${a.name || '玩家'} 押了 ${amount} ${CURRENCY[cur]}，挑戰深海彈珠冒險！`, tone: 'info' });
      break;
    }
    case 'payout': {
      const bet = state.bets[a.betId];
      if (!bet) break;  // 兩人共用一局：誰結算都可以
      const m = Number(a.mult);
      const mult = m > 0 && m <= 5 ? Math.round(m * 100) / 100 : 0;
      delete state.bets[a.betId];
      const win = Math.floor(bet.amount * mult);
      state[bet.cur] += win;
      const tears = Math.max(0, Math.min(10, Math.floor(Number(a.tears) || 0)));
      state.tears += tears;
      events.push({
        type: 'toast',
        text: (win > 0
          ? `${a.name || '玩家'} 從彈珠冒險帶回 ${win} ${CURRENCY[bet.cur]}（×${mult}）`
          : `${a.name || '玩家'} 在彈珠冒險中落敗，輸掉了 ${bet.amount} ${CURRENCY[bet.cur]}`) + (tears ? `，還撿到 ${tears} 顆人魚之淚` : ''),
        tone: win > bet.amount ? 'rare' : 'info',
      });
      break;
    }
    case 'makeup': {
      // a.mk：{ 部位: 選項或 null }，可以一次改一個或全部
      const f = state.fish.find((x) => x.id === a.id);
      if (!f || !a.mk || typeof a.mk !== 'object') break;
      const mk = { ...(f.mk || {}) };
      const added = [];
      for (const [slot, val] of Object.entries(a.mk)) {
        if (!MAKEUP[slot]) continue;
        if (val === null) delete mk[slot];
        else if (MAKEUP[slot].opts[val]) { mk[slot] = val; added.push(MAKEUP[slot].opts[val]); }
      }
      f.mk = Object.keys(mk).length ? mk : null;
      const joke = MAKEUP_JOKES[Math.floor(Math.random() * MAKEUP_JOKES.length)];
      events.push({
        type: 'toast',
        text: a.clear ? `${a.name || '玩家'} 幫 ${f.name} 卸了妝` : `${a.name || '玩家'} 幫 ${f.name} 畫了${added.join('、')}${joke}`,
        tone: 'good',
      });
      if (!a.clear) events.push({ type: 'honk', x: f.x, y: f.y });
      break;
    }
    case 'equip': {
      const f = state.fish.find((x) => x.id === a.id);
      if (!f || !ACCESSORIES[a.acc] || !(state.accessories[a.acc] > 0)) break;
      if (f.acc) state.accessories[f.acc] = (state.accessories[f.acc] || 0) + 1;
      state.accessories[a.acc] -= 1;
      f.acc = a.acc;
      events.push({ type: 'toast', text: `${a.name || '玩家'} 幫 ${f.name} 戴上了${ACCESSORIES[a.acc].name}`, tone: 'good' });
      break;
    }
    case 'unequip': {
      const f = state.fish.find((x) => x.id === a.id);
      if (!f || !f.acc) break;
      state.accessories[f.acc] = (state.accessories[f.acc] || 0) + 1;
      f.acc = null;
      break;
    }
    case 'harvest': {
      const f = state.fish.find((x) => x.id === a.id);
      if (!f || !f.ready) break;
      const { k, v } = f.ready;
      f.ready = null;
      addRes(state, k, v);
      f.mood = clamp(f.mood + 3, 0, 100);
      state.stats.collected += 1;
      events.push({ type: 'collected', k, v, x: f.x, y: f.y - 20, pid: a.pid, color: a.color });
      break;
    }
    case 'rename': {
      // a.name 是操作的玩家暱稱，新名字放在 a.label
      const f = state.fish.find((x) => x.id === a.id);
      const label = typeof a.label === 'string' ? a.label.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 8) : '';
      if (f && label && label !== f.name) {
        events.push({ type: 'toast', text: `${a.name || '玩家'} 幫「${f.name}」取了新名字：${label}`, tone: 'good' });
        f.name = label;
      }
      break;
    }
    case 'monoEnd': {
      // 大富翁結束：共用金幣增加，回合越多越多（每局只算一次）
      if (typeof a.id !== 'string' || a.id.length > 40) break;
      state.monoDone ||= [];
      if (state.monoDone.includes(a.id)) break;
      state.monoDone.push(a.id);
      if (state.monoDone.length > 30) state.monoDone.shift();
      const rounds = Math.max(1, Math.min(200, Math.floor(Number(a.rounds) || 1)));
      const prize = Math.min(400, 50 + rounds * 10);
      state.coins += prize;
      const w = String(a.winner || '').slice(0, 12);
      if (w && !a.ai) { state.monoWins ||= {}; state.monoWins[w] = (state.monoWins[w] || 0) + 1; }
      events.push({ type: 'toast', text: `🏆 大富翁結束：${w || '有人'} 獲勝！共用金幣 +${prize}`, tone: 'rare' });
      break;
    }
    case 'pegRecord': {
      // 彈珠冒險的房間紀錄：最高單發傷害、最高連擊、最遠章節、最高倍率
      const caps = { dmg: 999999, combo: 999, act: 4, mult: 5 };
      const v = Number(a.value);
      if (!caps[a.kind] || !Number.isFinite(v) || v <= 0) break;
      const val = Math.min(caps[a.kind], Math.round(v * 100) / 100);
      state.pegBest ||= {};
      if (val <= (state.pegBest[a.kind]?.v || 0)) break;
      state.pegBest[a.kind] = { v: val, by: String(a.who || a.name || '玩家').slice(0, 12) };
      break;
    }
    case 'assist': {
      // 觀戰者花共用資源幫正在玩彈珠冒險的人
      const A = ASSISTS[a.kind];
      if (!A || typeof a.target !== 'string' || a.target === a.pid) break;
      const now = Date.now();
      if (now - (assistAt.get(a.pid) || 0) < 300) break;
      assistAt.set(a.pid, now);
      if (state[A.cur] < A.cost) {
        events.push({ type: 'toast', text: `${CURRENCY[A.cur]}不夠，無法${A.label}`, to: a.pid });
        break;
      }
      state[A.cur] -= A.cost;
      const target = String(a.targetName || '隊友').slice(0, 12);
      events.push({ type: 'assist', kind: a.kind, to: a.target.slice(0, 20), from: String(a.name || '朋友').slice(0, 12) });
      events.push({ type: 'toast', text: `${A.icon} ${a.name || '玩家'} 花了 ${A.cost} ${CURRENCY[A.cur]}幫 ${target} ${A.label}！`, tone: 'good' });
      break;
    }
    default:
      break;
  }
  return events;
}

function buy(state, a, events) {
  const who = a.name || '玩家';
  const fail = (text) => events.push({ type: 'toast', text, to: a.pid });
  if (a.kind === 'fish') {
    const S = SPECIES[a.id];
    if (!S) return;
    if (state.fish.length >= MAX_FISH) return fail(`水族箱已經滿了（最多 ${MAX_FISH} 隻）`);
    if (state.coins < S.cost) return fail('金幣不夠喔');
    state.coins -= S.cost;
    const f = makeFish(a.id, state.t, { x: a.x ?? rand(200, W - 200), y: SURFACE + 60 });
    state.fish.push(f);
    events.push({ type: 'toast', text: `${who} 帶來了一隻${S.name}「${f.name}」`, tone: 'good' });
    events.push({ type: 'splash', x: f.x, y: SURFACE + 10 });
  } else if (a.kind === 'decor') {
    const D = DECOR[a.id];
    if (!D) return;
    if (state.decor.length >= MAX_DECOR) return fail('裝飾已經放滿了');
    const cur = D.cur || 'coins';
    if (state[cur] < D.cost) return fail(`${CURRENCY[cur]}不夠喔`);
    state[cur] -= D.cost;
    state.decor.push({ id: uid(), type: a.id, x: Math.round(rand(70, W - 70)), s: +rand(0.8, 1.2).toFixed(2) });
    state.decor.sort((p, q) => (p.type === 'kelp' ? 0 : 1) - (q.type === 'kelp' ? 0 : 1));
    events.push({ type: 'toast', text: `${who} 放了${D.name}`, tone: 'good' });
  } else if (a.kind === 'premium') {
    if (state.coins < PREMIUM_PACK.cost) return fail('金幣不夠喔');
    state.coins -= PREMIUM_PACK.cost;
    state.premium += PREMIUM_PACK.amount;
    events.push({ type: 'toast', text: `${who} 補了高級飼料`, tone: 'good' });
  } else if (a.kind === 'acc') {
    const A = ACCESSORIES[a.id];
    if (!A) return;
    if (state.tears < A.cost) return fail('人魚之淚不夠喔');
    state.tears -= A.cost;
    state.accessories[a.id] = (state.accessories[a.id] || 0) + 1;
    events.push({ type: 'toast', text: `${who} 在人魚飾品店買了${A.name}`, tone: 'rare' });
  } else if (a.kind === 'trade') {
    // 貝殼換金幣
    if (state.shells < TRADE.shells) return fail('貝殼不夠喔');
    state.shells -= TRADE.shells;
    state.coins += TRADE.coins;
    events.push({ type: 'toast', text: `${who} 用 ${TRADE.shells} 個貝殼換了 ${TRADE.coins} 金幣`, tone: 'good' });
  } else if (a.kind === 'bless') {
    if (state.gems < BLESS.gems) return fail('海晶石不夠喔');
    state.gems -= BLESS.gems;
    state.blessUntil = Math.max(state.blessUntil || 0, state.t) + BLESS.seconds;
    events.push({ type: 'toast', text: `${who} 施放了變異祝福！接下來 ${BLESS.seconds / 60} 分鐘變異機率加倍`, tone: 'rare' });
  } else if (a.kind === 'light') {
    const L = LIGHTS[a.id];
    if (!L || state.ownedLights.includes(a.id)) return;
    if (state.pearls < L.pearls) return fail('珍珠不夠喔');
    state.pearls -= L.pearls;
    state.ownedLights.push(a.id);
    state.light = a.id;
    events.push({ type: 'toast', text: `${who} 換上了「${L.name}」燈光`, tone: 'rare' });
  }
}

// ---------------- 離線補算（大家都離開後再回來） ----------------
export function catchUp(state, elapsedSec, events = []) {
  const e = clamp(elapsedSec, 0, 8 * 3600);
  if (e < 30) return events;
  // 離線收益（恢復原本的計算，上限 500 金幣），另外每隻生物頭上留一份等玩家回來採集
  let earned = 0;
  for (const f of state.fish) {
    f.full = Math.max(8, f.full - e * 0.02);
    f.mood = clamp(f.mood + (45 - f.mood) * Math.min(1, e / 3600), 0, 100);
    const S = SPECIES[f.sp];
    earned += Math.floor(e / (S.interval * 6)) * Math.max(1, Math.round(S.coin * 0.3));
    for (let i = 0; i < 12 && !f.ready; i++) f.ready = rollHarvest(state, f, S);
  }
  earned = Math.min(earned, 500);
  state.coins += earned;
  const newSpots = Math.min(Math.floor((e / 150) * ALGAE_SPAWN), 18);
  for (let i = 0; i < newSpots && state.algae.length < MAX_ALGAE; i++) {
    const al = newAlgae();
    al.a = rand(0.3, 0.9);
    al.r = al.rm * rand(0.6, 1);
    state.algae.push(al);
  }
  for (const al of state.algae) al.a = Math.min(1, al.a + e * 0.0004);
  state.food = [];
  state.drops = [];
  state.tap = null;
  const mins = Math.round(e / 60);
  events.push({
    type: 'toast',
    text: `離開了約 ${mins >= 60 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘'}，魚兒在這段期間產出 ${earned} 金幣，玻璃長了些水藻，生物頭上也有東西等你採集`,
    tone: 'info',
  });
  return events;
}

// ---------------- 非主機：兩次快照之間的外插 ----------------
export function kinematic(state, dt) {
  dt = Math.min(dt, 0.1);
  state.t += dt;
  for (const f of state.fish) {
    const mv = SPECIES[f.sp]?.move;
    f.x = clamp(f.x + f.vx * dt, 20, W - 20);
    if (mv === 'crawl') continue;
    f.y = clamp(f.y + f.vy * dt, mv === 'glass' ? SURFACE + 20 : SURFACE + 30, mv === 'glass' ? SAND - 15 : SAND - 25);
  }
  for (const p of state.food) if (p.y < SAND - 8) p.y += 34 * dt;
  for (const d of state.drops) if (d.y < SAND - 12) d.y += 20 * dt;
}

// 廣播前壓縮數值（減少封包大小）
export function snapshot(state) {
  return JSON.parse(
    JSON.stringify(state, (k, v) =>
      typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v,
    ),
  );
}

// 存檔時不需要的短暫資料
export function persistable(state) {
  const s = snapshot(state);
  s.food = [];
  s.tap = null;
  s.feedLog = {};
  s.scrubLog = {};
  s.savedAt = Date.now();
  return s;
}

export { W, H, SURFACE, SAND, clamp, rand };
