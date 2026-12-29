// 介面與輸入：大廳、遊戲主畫面、商店、邀請
import { GameEngine } from './engine.js';
import { Renderer } from './renderer.js';
import { SPECIES, DECOR, LIGHTS, PREMIUM_PACK, EMOJIS, PLAYER_COLORS, MAX_FISH, CURRENCY, TRADE, BLESS, STAGE_NAMES, VERSION, ACCESSORIES, TEARS, MAKEUP, ASSISTS, CHEERS } from './constants.js';
import { initSupabase, testSupabase, SupabaseSync } from './net.js';
import { sfx } from './audio.js';
import { PegRun, MAX_MULT } from './pegrun.js';
import { PegWatch } from './pegwatch.js';

{
  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  };

  // ---------------- 玩家資料 ----------------
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => ALPHA[n % ALPHA.length]).join('');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  };
  let saved = {};
  try { saved = JSON.parse(store.get('aq_profile') || '{}'); } catch { /* ignore */ }
  const profile = {
    pid: 'p' + Math.random().toString(36).slice(2, 10),
    name: typeof saved.name === 'string' ? saved.name : '',
    color: PLAYER_COLORS.some((c) => c.hex === saved.color) ? saved.color : PLAYER_COLORS[0].hex,
  };

  // ---------------- 大廳 ----------------
  const nick = $('nick');
  const joinCode = $('joinCode');
  nick.value = profile.name;
  $('verText').textContent = `版本 ${VERSION}`;
  document.querySelectorAll('.pegver').forEach((e) => { e.textContent = `v${VERSION}`; });

  // ---------------- 自動檢查新版本 ----------------
  // 手機瀏覽器常常沿用舊的快取；定期向伺服器要一份最新的網頁比對版本號
  const updBar = document.createElement('button');
  updBar.type = 'button';
  updBar.className = 'hidden';
  updBar.style.cssText = 'position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);z-index:100;padding:10px 18px;border-radius:999px;background:#facc15;color:#06243a;font-weight:800;font-size:15px;box-shadow:0 6px 20px rgba(0,0,0,.4)';
  document.body.append(updBar);
  const reloadTo = (v) => {
    const q = new URLSearchParams(location.search);
    q.set('v', v);
    location.replace(`${location.pathname}?${q}`);
  };
  updBar.addEventListener('click', () => reloadTo(updBar.dataset.v));
  async function checkUpdate() {
    try {
      const res = await fetch(`${location.pathname}?check=${Date.now()}`, { cache: 'no-store' });
      const m = (await res.text()).match(/const VERSION = '([^']+)'/);
      if (!m || m[1] === VERSION) return;
      updBar.dataset.v = m[1];
      // 沒在玩彈珠冒險時直接重新載入；玩到一半就只顯示按鈕
      let tried = '';
      try { tried = sessionStorage.getItem('aq_upd') || ''; sessionStorage.setItem('aq_upd', m[1]); } catch { /* 無痕模式 */ }
      if (tried !== m[1] && $('pegModal')?.classList.contains('hidden') !== false) return reloadTo(m[1]);
      updBar.textContent = '有新版本，點這裡更新';
      updBar.classList.remove('hidden');
    } catch { /* 離線時略過 */ }
  }
  checkUpdate();
  setInterval(checkUpdate, 3 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  const params = new URLSearchParams(location.search);
  const urlCode = cleanCode(params.get('room'));
  if (urlCode.length === 6) joinCode.value = urlCode;

  // ---------------- Supabase 設定（存在本機，並跟著邀請連結傳給朋友） ----------------
  const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const dec = (t) => JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/')))));
  const validCfg = (c) => c && typeof c.u === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.u) && typeof c.k === 'string' && c.k.length > 20;
  let cfg = null;
  try { const c = params.get('c') && dec(params.get('c')); if (validCfg(c)) { cfg = c; store.set('aq_cfg', JSON.stringify(c)); } } catch { /* ignore */ }
  if (!cfg) { try { const c = JSON.parse(store.get('aq_cfg') || 'null'); if (validCfg(c)) cfg = c; } catch { /* ignore */ } }

  function showSetup(on) {
    $('setup').classList.toggle('hidden', !on);
    $('lobbyCard').classList.toggle('hidden', on);
    if (on && cfg) { $('cfgUrl').value = cfg.u; $('cfgKey').value = cfg.k; }
  }
  showSetup(!cfg);
  if (cfg) initSupabase(cfg.u, cfg.k);
  $('editCfg').addEventListener('click', () => showSetup(true));
  $('copySql').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('sqlText').textContent); $('copySql').textContent = '已複製'; }
    catch { $('copySql').textContent = '請手動選取上面的文字'; }
  });
  $('setupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = { u: $('cfgUrl').value.trim().replace(/\/+$/, ''), k: $('cfgKey').value.trim() };
    const out = $('setupMsg');
    out.classList.remove('hidden');
    if (!validCfg(c)) { out.textContent = '網址應該長得像 https://xxxx.supabase.co，金鑰是一長串英數字'; return; }
    out.textContent = '測試連線中…';
    try {
      await testSupabase(c.u, c.k);
    } catch (err) {
      out.textContent = '連不上：' + err.message + '。請確認網址、金鑰正確，並已執行第 2 步的 SQL。';
      return;
    }
    cfg = c;
    store.set('aq_cfg', JSON.stringify(c));
    initSupabase(c.u, c.k);
    out.classList.add('hidden');
    showSetup(false);
  });

  const renderColors = () => {
    $('colors').replaceChildren(...PLAYER_COLORS.map((c) =>
      h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(profile.color === c.hex),
        onclick: () => { profile.color = c.hex; renderColors(); },
      }, h('span', { style: `background:${c.hex}` }), c.name)));
  };
  renderColors();

  const lobbyMsg = (t) => { $('lobbyMsg').textContent = t; $('lobbyMsg').classList.toggle('hidden', !t); };
  joinCode.addEventListener('input', () => { joinCode.value = cleanCode(joinCode.value); });

  const ready = () => {
    if (!cfg) { showSetup(true); return false; }
    profile.name = nick.value.trim().slice(0, 12);
    if (!profile.name) { lobbyMsg('先取個暱稱吧'); nick.focus(); return false; }
    store.set('aq_profile', JSON.stringify({ name: profile.name, color: profile.color }));
    return true;
  };
  $('createBtn').addEventListener('click', () => { sfx.unlock(); if (ready()) enterRoom(newCode(), true); });
  $('joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sfx.unlock();
    if (!ready()) return;
    const c = cleanCode(joinCode.value);
    if (c.length !== 6) return lobbyMsg('房間代碼是 6 碼英數字');
    enterRoom(c, false);
  });


  // ---------------- 遊戲 ----------------
  const TOOLS = [
    { id: 'feed', label: '餵食', key: '1' },
    { id: 'premium', label: '高級飼料', key: '2' },
    { id: 'tap', label: '敲玻璃', key: '3' },
    { id: 'scrub', label: '清潔刷', key: '4' },
  ];
  let engine = null;
  let renderer = null;
  let tool = 'feed';
  let raf = 0;
  let hudTimer = 0;
  let code = '';

  function toast(text, tone = 'info') {
    const el = h('div', { class: `toast ${tone}` }, text);
    const box = $('toasts');
    box.append(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), 4200);
  }

  function renderTools() {
    $('tools').replaceChildren(...TOOLS.map((t) =>
      h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(tool === t.id), title: `快捷鍵 ${t.key}`,
        onclick: () => { sfx.unlock(); tool = t.id; renderTools(); },
      }, t.label, t.id === 'premium' ? h('span', { class: 'badge', id: 'premiumBadge' }, engine?.state?.premium ?? '') : null)));
  }

  $('emojis').replaceChildren(...EMOJIS.map((e) =>
    h('button', { type: 'button', title: e.label, 'aria-label': e.label, onclick: () => { sfx.unlock(); engine?.sendEmoji(e.char); } }, e.char)));

  let warnedVersion = false;
  function renderPlayers(players) {
    const stale = players.filter((p) => p.pid !== profile.pid && p.v !== VERSION);
    $('verWarn').classList.toggle('hidden', !stale.length);
    if (stale.length) {
      $('verWarn').textContent = `${stale.map((p) => p.name).join('、')} 的遊戲版本和你不同，請大家按 Ctrl+F5 重新整理`;
      if (!warnedVersion) { warnedVersion = true; toast('有人的遊戲版本不同，請大家重新整理', 'info'); }
    }
    $('players').replaceChildren(...players.map((p) =>
      h('span', { class: 'chip', style: `box-shadow:inset 0 0 0 2px ${p.color}` },
        h('span', { class: 'dot', style: `background:${p.color}` }),
        p.name + (p.pid === profile.pid ? '（你）' : ''))),
      ...(players.length < 2 && engine?.sync.online
        ? [h('button', { class: 'primary', style: 'min-height:32px;padding:4px 12px;font-size:14px', onclick: openInvite }, '邀請朋友')]
        : []));
  }

  function setStatus(s) {
    const online = engine?.sync.online;
    const ok = s === 'connected';
    $('statusDot').style.background = ok ? '#34d399' : '#facc15';
    $('statusText').textContent = ok ? (online ? '已連線' : '單機模式') : s === 'error' ? '連線中斷，重試中' : '連線中';
  }

  function hud() {
    const s = engine?.state;
    if (!s) return;
    $('coins').textContent = s.coins;
    $('pearls').textContent = s.pearls;
    $('shells').textContent = s.shells;
    $('gems').textContent = s.gems;
    $('tears').textContent = s.tears;
    const bless = (s.blessUntil || 0) - s.t;
    $('blessChip').classList.toggle('hidden', bless <= 0);
    if (bless > 0) $('blessChip').textContent = `變異祝福 ${Math.ceil(bless / 60)} 分`;
    updateObserve();
    if (!$('pegModal').classList.contains('hidden') && !run && !$('pegSetup').classList.contains('hidden') && document.activeElement !== $('pegAmount')) renderPegSetup();
    $('fishInfo').textContent = `魚 ${s.fish.length}/${MAX_FISH}・稀有 ${s.fish.filter((f) => f.stage === 2).length}`;
    $('waterTxt').textContent = Math.round(s.water) + '%';
    $('waterBar').style.width = s.water + '%';
    $('waterBar').style.background = s.water > 70 ? '#4fd1ff' : s.water > 40 ? '#facc15' : '#ff6b6b';
    $('harmTxt').textContent = Math.round(s.harmony) + '%';
    $('harmBar').style.width = s.harmony + '%';
    const b = $('premiumBadge');
    if (b) b.textContent = s.premium;
    $('nightBtn').textContent = s.night ? '切換白天' : '開夜燈';
    $('game').classList.toggle('night', s.night);
    const key = [s.coins, s.pearls, s.shells, s.gems, s.tears, JSON.stringify(s.accessories), s.premium, s.fish.length, s.light, s.ownedLights.join()].join('|');
    if (key !== shopKey && !$('shop').classList.contains('hidden')) renderShop();
    shopKey = key;
  }
  let shopKey = '';

  async function enterRoom(c, create) {
    code = c;
    try { history.replaceState(null, '', location.pathname + '?room=' + c); } catch { /* ignore */ }
    $('lobby').classList.add('hidden');
    $('game').classList.remove('hidden');
    $('roomCode').textContent = c;
    $('loading').classList.remove('hidden');
    lobbyMsg('');
    tool = 'feed';
    renderTools();
    setStatus('connecting');

    const sync = new SupabaseSync(c, profile);
    engine = new GameEngine(sync, profile);
    const eng = engine;
    eng.subscribe((m) => {
      if (eng !== engine) return;
      if (m.type === 'toast') toast(m.text, m.tone);
      else if (m.type === 'players') renderPlayers(m.players);
      else if (m.type === 'status') setStatus(m.status);
      else if (m.type === 'peg') onPegMsg(m.p);
      else if (m.type === 'assist') onAssist(m);
    });
    try {
      await eng.start({ create });
    } catch (err) {
      if (eng !== engine) return;
      leaveRoom(err.message || '連線失敗');
      return;
    }
    if (eng !== engine) return;
    $('loading').classList.add('hidden');
    startCanvas();
    hud();
    hudTimer = setInterval(hud, 250);
    if (create) openInvite();
  }

  async function leaveRoom(msg = '') {
    cancelAnimationFrame(raf);
    clearInterval(hudTimer);
    stopCanvas?.();
    closeObserve();
    closeWatch();
    liveRuns.clear();
    watchers.clear();
    if (run) finishRun(0, pegRun?.run.tears || 0, '離開房間');
    pegRun?.destroy(); pegRun = null;
    $('pegModal').classList.add('hidden');
    const eng = engine;
    engine = null;
    if (eng) eng.stop();
    $('players').replaceChildren();
    $('toasts').replaceChildren();
    $('game').classList.add('hidden');
    $('lobby').classList.remove('hidden');
    $('shop').classList.add('hidden');
    $('invite').classList.add('hidden');
    try { history.replaceState(null, '', location.pathname); } catch { /* ignore */ }
    joinCode.value = msg ? '' : code;
    lobbyMsg(msg);
  }
  $('leaveBtn').addEventListener('click', () => leaveRoom(''));

  // ---------------- 觀察與取名 ----------------
  let focus = null;
  function openObserve(id) {
    focus = id;
    $('observe').classList.remove('hidden');
    $('renameInput').value = '';
    updateObserve();
  }
  function closeObserve() {
    focus = null;
    $('observe').classList.add('hidden');
  }
  function bar(label, v, color) {
    return h('div', {}, h('span', {}, label),
      h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(v)}%;background:${color}` })),
      h('span', {}, Math.round(v) + '%'));
  }
  function updateObserve() {
    if (!focus) return;
    const f = engine?.state?.fish.find((x) => x.id === focus);
    if (!f) { closeObserve(); return; }
    const S = SPECIES[f.sp];
    $('obsName').textContent = f.name;
    $('obsKind').textContent = `${S.name}・${STAGE_NAMES[f.stage]}`;
    $('obsDesc').textContent = S.desc || (S.school ? '喜歡成群結隊地游' : '喜歡自己慢慢游');
    const hv = $('obsHarvest');
    {
      const names = { c: '金幣', p: '珍珠', s: '貝殼', g: '海晶石' };
      hv.classList.remove('hidden');
      $('obsHarvestText').textContent = f.ready ? `可以採集了：${names[f.ready.k]} ×${f.ready.v}` : '還在準備中，等牠頭上冒出泡泡';
      $('obsHarvestBtn').disabled = !f.ready;
    }
    {
      const st = engine.state;
      const owned = Object.entries(st.accessories || {}).filter(([id, n]) => n > 0 && ACCESSORIES[id]);
      const kids = [h('span', { class: 'lbl2' }, f.acc && ACCESSORIES[f.acc] ? `飾品：${ACCESSORIES[f.acc].name}` : '飾品：沒有戴')];
      if (f.acc) kids.push(h('button', { type: 'button', onclick: () => engine.dispatch({ type: 'unequip', id: f.id }) }, '取下'));
      for (const [id, n] of owned) kids.push(h('button', { type: 'button', class: 'primary', onclick: () => engine.dispatch({ type: 'equip', id: f.id, acc: id }) }, `戴上${ACCESSORIES[id].name}${n > 1 ? ` ×${n}` : ''}`));
      if (!f.acc && !owned.length) kids.push(h('span', { style: 'opacity:.6' }, '到「飾品店」用人魚之淚購買'));
      const key = JSON.stringify([f.id, f.acc, owned]);
      if ($('obsAcc').dataset.key !== key) { $('obsAcc').dataset.key = key; $('obsAcc').replaceChildren(...kids); }
    }
    {
      const mk = f.mk || {};
      const key = JSON.stringify([f.id, mk]);
      if ($('mkRows').dataset.key !== key) {
        $('mkRows').dataset.key = key;
        $('mkRows').replaceChildren(...Object.entries(MAKEUP).map(([slot, M]) => h('div', { class: 'mk-row' },
          h('span', {}, M.label),
          h('button', { type: 'button', 'aria-pressed': String(!mk[slot]), onclick: () => mk[slot] && engine.dispatch({ type: 'makeup', id: f.id, mk: { [slot]: null }, clear: true }) }, '無'),
          ...Object.entries(M.opts).map(([val, name]) => h('button', { type: 'button', 'aria-pressed': String(mk[slot] === val), onclick: () => { sfx.unlock(); engine.dispatch({ type: 'makeup', id: f.id, mk: { [slot]: val } }); } }, name)))));
      }
    }
    $('obsBars').replaceChildren(
      bar('飽食', f.full, '#ffb347'),
      bar('心情', f.mood, '#ff7aa8'),
      bar('成長', f.stage === 2 ? 100 : f.growth * 100, '#5fe0a0'));
  }
  $('obsClose').addEventListener('click', closeObserve);
  $('mkRandom').addEventListener('click', () => {
    if (!focus) return;
    sfx.unlock();
    const slots = Object.keys(MAKEUP).sort(() => Math.random() - 0.5).slice(0, 3 + Math.floor(Math.random() * 3));
    const mk = {};
    for (const s of slots) { const opts = Object.keys(MAKEUP[s].opts); mk[s] = opts[Math.floor(Math.random() * opts.length)]; }
    engine?.dispatch({ type: 'makeup', id: focus, mk });
  });
  $('mkClear').addEventListener('click', () => {
    if (!focus) return;
    engine?.dispatch({ type: 'makeup', id: focus, mk: Object.fromEntries(Object.keys(MAKEUP).map((s) => [s, null])), clear: true });
  });
  $('obsHarvestBtn').addEventListener('click', () => { if (focus) engine?.dispatch({ type: 'harvest', id: focus }); });
  $('renameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = $('renameInput').value.trim().slice(0, 8);
    if (!label || !focus) return;
    engine?.dispatch({ type: 'rename', id: focus, label });
    $('renameInput').value = '';
    $('renameInput').blur();
  });

  // ---------------- Canvas 與輸入 ----------------
  let stopCanvas = null;
  const TOOL_LABEL = { feed: '餵食', premium: '高級飼料', tap: '敲玻璃', scrub: '清潔刷' };

  function startCanvas() {
    const canvas = $('tank');
    const wrap = $('stage');
    renderer = new Renderer(canvas);
    const eng = engine;
    let hover = null;
    let dragging = false;
    let lastScrub = 0;
    let last = performance.now();

    eng.fxHandler = {
      ripple: (x, y, color, big) => renderer.addRipple(x, y, color, big),
      floater: (x, y, text, color, size, life) => renderer.addFloater(x, y, text, { color, size, life }),
      sparkle: (x, y, color) => renderer.addSparkle(x, y, 14, color),
      splash: (x, y) => renderer.addSplash(x, y),
    };
    const updatePanBtns = () => {
      $('panL').classList.toggle('hidden', !renderer.canPan || renderer.panX <= 0.01);
      $('panR').classList.toggle('hidden', !renderer.canPan || renderer.panX >= 0.99);
    };
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      renderer.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, renderer.lowFx ? 1.5 : 2));
      updatePanBtns();
    };
    const panStep = (d) => () => { renderer.panX += d; renderer._applyPan(); updatePanBtns(); };
    $('panL').onclick = panStep(-0.25);
    $('panR').onclick = panStep(0.25);
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    fit();

    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      try {
        eng.tick(dt);
        if (eng.state) {
          renderer.render(eng.state, {
            now: now / 1000, cursors: eng.visibleCursors(), me: eng.me, tool, hover, focus, hiddenDrops: eng.hiddenDrops,
          }, dt);
        }
      } catch (e) { console.error(e); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return renderer.toWorld(e.clientX - r.left, e.clientY - r.top);
    };
    const onMove = (e) => {
      if (touch) {
        if (!touch.moved && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 10) touch.moved = true;
        if (touch.moved) { renderer.panBy(e.clientX - touch.lx); touch.lx = e.clientX; updatePanBtns(); }
        return;
      }
      const p = pos(e);
      eng.sendCursor(p.x, p.y, TOOL_LABEL[tool]);
      if (eng.state) {
        const f = renderer.hitFish(eng.state, p.x, p.y);
        hover = f ? f.id : null;
        const d = renderer.hitDrop(eng.state, p.x, p.y, eng.hiddenDrops) || renderer.hitHarvest(eng.state, p.x, p.y);
        canvas.style.cursor = d || (f && tool !== 'scrub') ? 'pointer' : tool === 'scrub' ? 'none' : 'crosshair';
      }
      if (dragging && tool === 'scrub') {
        const now = performance.now();
        if (now - lastScrub > 90) { lastScrub = now; eng.dispatch({ type: 'scrub', x: p.x, y: p.y }); }
      }
    };
    // 手指：輕點才算點擊；滑動則左右平移水族箱（清潔刷除外）
    let touch = null;
    const onDown = (e) => {
      sfx.unlock();
      if (!eng.state) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (e.pointerType === 'touch' && tool !== 'scrub') {
        touch = { x: e.clientX, y: e.clientY, lx: e.clientX, moved: false, ev: e };
        return;
      }
      act(e);
    };
    const act = (e) => {
      const p = pos(e);
      eng.sendCursor(p.x, p.y, TOOL_LABEL[tool]);
      const d = renderer.hitDrop(eng.state, p.x, p.y, eng.hiddenDrops);
      if (d) { eng.dispatch({ type: 'collect', id: d.id }); return; }
      const hv = renderer.hitHarvest(eng.state, p.x, p.y);
      if (hv) { eng.dispatch({ type: 'harvest', id: hv.id }); return; }
      if (tool !== 'scrub') {
        const f = renderer.hitFish(eng.state, p.x, p.y);
        if (f && f.ready) { eng.dispatch({ type: 'harvest', id: f.id }); return; }
        if (f) { openObserve(f.id); return; }
      }
      if (tool === 'feed' || tool === 'premium') eng.dispatch({ type: 'feed', x: p.x, y: p.y, premium: tool === 'premium' });
      else if (tool === 'tap') eng.dispatch({ type: 'tap', x: p.x, y: p.y });
      else if (tool === 'scrub') { dragging = true; lastScrub = performance.now(); eng.dispatch({ type: 'scrub', x: p.x, y: p.y }); }
    };
    const onUp = (e) => {
      dragging = false;
      if (touch) {
        const t = touch;
        touch = null;
        if (!t.moved) act(t.ev);
      }
    };
    const onLeave = () => { hover = null; };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    stopCanvas = () => {
      ro.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      eng.fxHandler = null;
      stopCanvas = null;
    };
  }

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'Escape') {
      if (!$('pegModal').classList.contains('hidden')) { closePeg(); return; }
      $('shop').classList.add('hidden'); $('invite').classList.add('hidden'); closeObserve(); return;
    }
    if (!engine) return;
    const t = TOOLS.find((x) => x.key === e.key);
    if (t) { tool = t.id; renderTools(); }
  });

  // ---------------- 底部按鈕 ----------------
  $('nightBtn').addEventListener('click', () => engine?.dispatch({ type: 'night', value: !engine.state?.night }));
  const renderMute = () => { $('muteBtn').textContent = sfx.muted ? '音效：關' : '音效：開'; $('muteBtn').setAttribute('aria-pressed', String(sfx.muted)); };
  renderMute();
  $('muteBtn').addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); renderMute(); });

  // ---------------- 商店 ----------------
  let shopTab = 'fish';
  const TABS = [['fish', '魚類'], ['sea', '海洋生物'], ['decor', '佈置'], ['items', '道具'], ['light', '燈光'], ['acc', '人魚飾品店']];
  const buy = (kind, id) => engine?.dispatch({ type: 'buy', kind, id });

  function row({ icon, title, sub, label, can, onclick }) {
    return h('li', {}, icon, h('div', { class: 'tx' }, h('b', {}, title), h('span', {}, sub)),
      h('button', { class: 'primary', disabled: !can, onclick }, label));
  }

  function creatureRows(s, filter) {
    return Object.entries(SPECIES).filter(([, S]) => filter(S)).map(([id, S]) => row({
      icon: h('span', { class: 'ic', style: `background:${S.body};box-shadow:inset 0 0 0 4px ${S.fin};border-radius:50%` }),
      title: S.name,
      sub: `${S.desc ? S.desc + '・' : ''}頭上冒出泡泡時點牠採集（${S.group === 'sea' ? '多為貝殼和金幣' : '多為金幣'}）`,
      label: `購買 ${S.cost} 金幣`, can: s.coins >= S.cost && s.fish.length < MAX_FISH, onclick: () => buy('fish', id),
    }));
  }

  function renderShop() {
    const s = engine?.state;
    if (!s) return;
    $('shopCoins').textContent = s.coins;
    document.querySelector('#shop h2').textContent = shopTab === 'acc' ? '人魚飾品店' : '共同商店';
    $('shopPearls').textContent = `${s.pearls}・貝殼 ${s.shells}・海晶石 ${s.gems}・${TEARS} ${s.tears}`;
    $('shopTabs').replaceChildren(...TABS.map(([id, label]) =>
      h('button', { role: 'tab', 'aria-selected': String(shopTab === id), onclick: () => { shopTab = id; renderShop(); } }, label)));
    let items = [];
    if (shopTab === 'fish') {
      items = creatureRows(s, (S) => S.group !== 'sea');
    } else if (shopTab === 'sea') {
      items = creatureRows(s, (S) => S.group === 'sea');
    } else if (shopTab === 'decor') {
      items = Object.entries(DECOR).map(([id, D]) => {
        const cur = D.cur || 'coins';
        return row({
          icon: h('span', { class: 'ic', style: cur === 'gems' ? 'background:rgba(143,243,255,.2);color:#8ff3ff' : cur === 'shells' ? 'background:rgba(255,201,168,.2);color:#ffc9a8' : 'background:rgba(52,211,153,.2);color:#a7f3d0' }, D.name[0]),
          title: D.name, sub: `魚的心情 +${D.mood}（裝飾加成上限 20）`,
          label: `購買 ${D.cost} ${CURRENCY[cur]}`, can: s[cur] >= D.cost, onclick: () => buy('decor', id),
        });
      });
    } else if (shopTab === 'items') {
      items = [
        row({
          icon: h('span', { class: 'ic', style: 'background:#fde047;border-radius:50%;box-shadow:0 0 16px rgba(255,214,80,.7)' }),
          title: PREMIUM_PACK.name, sub: `目前庫存 ${s.premium}。飽食 +38、心情 +10，成長加速 1.8 倍`,
          label: `購買 ${PREMIUM_PACK.cost} 金幣`, can: s.coins >= PREMIUM_PACK.cost, onclick: () => buy('premium', 'pack'),
        }),
        row({
          icon: h('span', { class: 'ic', style: 'background:rgba(255,201,168,.25);color:#ffc9a8' }, '換'),
          title: '貝殼換金幣', sub: `${TRADE.shells} 個貝殼換 ${TRADE.coins} 金幣`,
          label: `兌換 ${TRADE.shells} 貝殼`, can: s.shells >= TRADE.shells, onclick: () => buy('trade', 'shells'),
        }),
        row({
          icon: h('span', { class: 'ic', style: 'background:rgba(143,243,255,.2);color:#8ff3ff' }, '祝'),
          title: '變異祝福', sub: `${BLESS.seconds / 60} 分鐘內，成魚變成稀有變異的機率加倍（可疊加時間）`,
          label: `使用 ${BLESS.gems} 海晶石`, can: s.gems >= BLESS.gems, onclick: () => buy('bless', 'bless'),
        }),
      ];
    } else if (shopTab === 'acc') {
      const slotName = { hat: '戴在頭上', face: '戴在臉上', neck: '戴在脖子' };
      items = [
        h('li', { class: 'grp' }, `用「${TEARS}」購買，只能從彈珠冒險取得（目前 ${s.tears} 顆）。買來的飾品可以在觀察面板幫生物戴上。`),
        ...Object.entries(ACCESSORIES).map(([id, A]) => row({
          icon: h('span', { class: 'ic', style: `background:${A.color};box-shadow:inset 0 0 0 3px rgba(255,255,255,.35);border-radius:50%` }),
          title: A.name, sub: `${slotName[A.slot]}・已擁有 ${s.accessories[id] || 0} 個（不含戴著的）`,
          label: `購買 ${A.cost} ${TEARS}`, can: s.tears >= A.cost, onclick: () => buy('acc', id),
        })),
      ];
    } else {
      items = Object.entries(LIGHTS).map(([id, L]) => {
        const owned = s.ownedLights.includes(id);
        const active = s.light === id;
        return row({
          icon: h('span', { class: 'ic', style: `background:linear-gradient(${L.day.join(',')})` }),
          title: L.name, sub: owned ? (active ? '使用中' : '已擁有') : '用珍珠解鎖（稀有魚較常掉珍珠）',
          label: owned ? (active ? '使用中' : '換上') : `解鎖 ${L.pearls} 珍珠`,
          can: owned ? !active : s.pearls >= L.pearls,
          onclick: () => engine?.dispatch(owned ? { type: 'light', id } : { type: 'buy', kind: 'light', id }),
        });
      });
    }
    $('shopItems').replaceChildren(...items);
  }

  $('shopBtn').addEventListener('click', () => { if (shopTab === 'acc') shopTab = 'fish'; renderShop(); $('shop').classList.remove('hidden'); });
  $('accBtn').addEventListener('click', () => { shopTab = 'acc'; renderShop(); $('shop').classList.remove('hidden'); });

  // ---------------- 深海彈珠冒險 ----------------
  let pegRun = null;     // PegRun
  let run = null;        // { betId, cur, amount }
  let pegCur = 'coins';

  function renderPegSetup() {
    const s = engine?.state;
    if (!s) return;
    $('pegCurs').replaceChildren(...Object.entries(CURRENCY).map(([id, label]) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(pegCur === id), onclick: () => { pegCur = id; renderPegSetup(); } },
        `${label} ${s[id]}`)));
    const have = s[pegCur];
    $('pegHave').textContent = `目前有 ${have} ${CURRENCY[pegCur]}`;
    const amt = $('pegAmount');
    amt.max = String(have);
    if (!amt.value || Number(amt.value) > have) amt.value = String(Math.max(1, Math.min(have, pegCur === 'coins' ? 50 : 3)));
    const a = Math.max(0, Math.floor(Number(amt.value) || 0));
    $('pegPay').replaceChildren(...[['打完一章', 1.8], ['打完兩章', 2.6], ['打完三章', 3.4], ['征服海溝', 4.2], ['最高', MAX_MULT]].map(([t, m]) =>
      h('span', {}, t, h('b', {}, `×${m}`), `約 ${Math.floor(a * m)}`)));
    $('pegStart').disabled = have < 1;
  }
  $('pegAmount').addEventListener('input', renderPegSetup);

  function pegMsg(t) { $('pegMsg').textContent = t; $('pegMsg').classList.toggle('hidden', !t); }

  function openPeg() {
    if (!engine?.state) return;
    $('pegModal').classList.remove('hidden');
    if (!run) showPegSetup();
  }
  function showPegSetup() {
    $('pegSetup').classList.remove('hidden');
    $('pegPlay').classList.add('hidden');
    pegMsg('');
    renderPegSetup();
  }
  $('pegBtn').addEventListener('click', () => { sfx.unlock(); openPeg(); });

  $('pegStart').addEventListener('click', async () => {
    const s = engine?.state;
    if (!s || run) return;
    const amount = Math.floor(Number($('pegAmount').value));
    if (!(amount >= 1)) return pegMsg('請輸入押注數量');
    if (amount > s[pegCur]) return pegMsg(`${CURRENCY[pegCur]}不夠`);
    const betId = 'b' + Math.random().toString(36).slice(2, 10);
    $('pegStart').disabled = true;
    pegMsg('押注中…');
    engine.dispatch({ type: 'wager', betId, cur: pegCur, amount });
    const ok = await new Promise((res) => {
      let n = 0;
      const t = setInterval(() => {
        if (engine?.state?.bets?.[betId]) { clearInterval(t); res(true); }
        else if (++n > 40) { clearInterval(t); res(false); }
      }, 100);
    });
    $('pegStart').disabled = false;
    if (!ok) return pegMsg('押注沒有成功，請再試一次');
    pegMsg('');
    run = { betId, cur: pegCur, amount };
    $('pegSetup').classList.add('hidden');
    $('pegPlay').classList.remove('hidden');
    pegRun?.destroy();
    pegRun = new PegRun(
      { canvas: $('pegCanvas'), overlay: $('pegOverlay'), info: $('pegInfo'), controls: $('pegControls') },
      { onFinish: (mult, tears, title) => finishRun(mult, tears, title) },
    );
    pegRun.start();
  });

  function overlay(...kids) {
    $('pegOverlay').replaceChildren(...kids.filter(Boolean));
    $('pegOverlay').classList.remove('hidden');
    $('pegControls').classList.add('hidden');
  }

  function finishRun(mult, tears, title) {
    if (!run) return;
    engine?.sendPeg({ k: 'end', title: String(title).slice(0, 30), mult });
    engine?.dispatch({ type: 'payout', betId: run.betId, mult, tears });
    const win = Math.floor(run.amount * mult);
    const cur = CURRENCY[run.cur];
    run = null;
    overlay(
      h('h3', {}, title),
      h('p', { style: 'margin:0;font-size:18px' }, mult > 0 ? `帶回 ${win} ${cur}（×${mult}）` : `輸掉了押注的 ${cur}`),
      tears ? h('p', { style: 'margin:0;font-size:18px;color:#ffb3e1' }, `撿到 ${tears} 顆${TEARS}！`) : null,
      h('button', { class: 'primary', type: 'button', onclick: () => { pegRun?.destroy(); pegRun = null; showPegSetup(); } }, '再玩一次'),
      h('button', { type: 'button', onclick: closePeg }, '回到水族箱'),
    );
  }

  function closePeg() {
    if (run) {
      const keep = [...$('pegOverlay').childNodes];
      const wasHidden = $('pegOverlay').classList.contains('hidden');
      overlay(
        h('h3', {}, '要放棄這次冒險嗎？'),
        h('p', { style: 'margin:0' }, `放棄會輸掉押注的 ${run.amount} ${CURRENCY[run.cur]}（撿到的人魚之淚會保留）`),
        h('button', { class: 'primary', type: 'button', onclick: () => finishRun(0, pegRun?.run.tears || 0, '放棄了冒險') }, '放棄'),
        h('button', { type: 'button', onclick: () => {
          if (wasHidden) { $('pegOverlay').classList.add('hidden'); $('pegControls').classList.remove('hidden'); }
          else $('pegOverlay').replaceChildren(...keep);
        } }, '繼續玩'),
      );
      return;
    }
    pegRun?.destroy();
    pegRun = null;
    $('pegModal').classList.add('hidden');
  }
  $('pegClose').addEventListener('click', closePeg);

  // ---------------- 雙人：直播、觀戰、助攻 ----------------
  const liveRuns = new Map();   // 其他人正在進行的冒險 pid -> { name, at, data }
  const watchers = new Map();   // 正在看我的人 pid -> { name, at }
  let watchPid = null;
  let watchView = null;
  let liveTick = 0;

  // 我在玩：有人看就每 0.2 秒傳畫面，沒人看就每 2 秒報平安
  setInterval(() => {
    if (!engine || !pegRun || !run || pegRun.done) return;
    const now = Date.now();
    for (const [pid, w] of watchers) if (now - w.at > 6000) watchers.delete(pid);
    const names = [...watchers.values()].map((w) => w.name);
    if (String(names) !== String(pegRun.watchers || [])) { pegRun.watchers = names; pegRun.lastInfo = 0; pegRun.renderInfo(); }
    liveTick++;
    if (watchers.size) engine.sendPeg(pegRun.liveState(true));
    else if (liveTick % 10 === 0) engine.sendPeg(pegRun.liveState(false));
  }, 200);

  function onPegMsg(p) {
    const now = Date.now();
    const name = String(p.name || '朋友').slice(0, 12);
    if (p.k === 'live') {
      if (!liveRuns.has(p.pid)) toast(`${name} 開始了彈珠冒險，可以按「👀 觀戰」幫忙！`, 'info');
      liveRuns.set(p.pid, { name, at: now, data: p });
      if (watchPid === p.pid) renderWatch(p);
    } else if (p.k === 'end') {
      liveRuns.delete(p.pid);
      if (watchPid === p.pid) watchEnded(name, p);
    } else if (p.k === 'watch' && p.to === profile.pid) {
      if (!watchers.has(p.pid) && pegRun && run) pegRun.pop(`👀 ${name} 來觀戰了`);
      watchers.set(p.pid, { name, at: now });
    } else if (p.k === 'unwatch' && p.to === profile.pid) {
      watchers.delete(p.pid);
    } else if (p.k === 'cheer' && p.to === profile.pid && pegRun && run) {
      if (CHEERS.includes(p.char)) pegRun.cheer(name, p.char);
    }
    updateWatchBtn();
  }

  function onAssist(m) {
    if (m.to !== profile.pid || !pegRun || !run) return;
    if (!ASSISTS[m.kind]) return;
    pegRun.applyAssist(m.kind, m.from);
  }

  function updateWatchBtn() {
    const now = Date.now();
    for (const [pid, r] of liveRuns) if (now - r.at > 7000) liveRuns.delete(pid);
    const first = [...liveRuns.entries()][0];
    const btn = $('watchBtn');
    btn.classList.toggle('hidden', !first);
    if (first) btn.textContent = `👀 觀戰 ${first[1].name}`;
  }
  setInterval(updateWatchBtn, 1000);

  $('watchBtn').addEventListener('click', () => {
    const first = [...liveRuns.keys()][0];
    if (first) openWatch(first);
  });

  function openWatch(pid) {
    sfx.unlock();
    watchPid = pid;
    const r = liveRuns.get(pid);
    $('watchTitle').textContent = `觀戰：${r?.name || '朋友'} 的彈珠冒險`;
    $('watchModal').classList.remove('hidden');
    $('watchOv').classList.add('hidden');
    watchView?.destroy();
    watchView = new PegWatch($('watchCanvas'));
    $('watchCheers').replaceChildren(h('span', { style: 'font-size:13px;opacity:.7;flex:none' }, '加油：'), ...CHEERS.map((c) => h('button', { type: 'button', onclick: () => {
      engine?.sendPeg({ k: 'cheer', to: pid, char: c });
      sfx.pop();
    } }, c)));
    sendWatch();
    if (r) renderWatch(r.data);
  }

  function sendWatch() { if (watchPid) engine?.sendPeg({ k: 'watch', to: watchPid }); }
  setInterval(sendWatch, 2000);

  function closeWatch() {
    if (watchPid) engine?.sendPeg({ k: 'unwatch', to: watchPid });
    watchPid = null;
    watchView?.destroy();
    watchView = null;
    $('watchModal').classList.add('hidden');
  }
  $('watchClose').addEventListener('click', closeWatch);

  let lastWatchUi = 0;
  function renderWatch(d) {
    watchView?.apply(d);
    const ov = $('watchOv');
    if (d.ov) {
      ov.replaceChildren(
        h('p', { class: 'sub' }, `${liveRuns.get(watchPid)?.name || '朋友'} 正在…`),
        h('h3', {}, d.ov.map ? '看地圖、選下一站' : String(d.ov.title || '選單')),
        d.ov.sub && !d.ov.map ? h('p', { class: 'sub' }, String(d.ov.sub)) : null,
        Array.isArray(d.ov.items) && d.ov.items.length ? h('div', { class: 'items' }, d.ov.items.slice(0, 10).map((t) => h('div', {}, String(t)))) : null,
      );
      ov.classList.remove('hidden');
    } else if (d.g) ov.classList.add('hidden');
    const now = performance.now();
    if (now - lastWatchUi < 250) return;
    lastWatchUi = now;
    const st = engine?.state;
    $('watchInfo').replaceChildren(
      h('span', { class: 'chip' }, String(d.act || '')),
      h('span', { class: 'chip', style: 'color:#86efac' }, `HP ${d.hp}/${d.maxHp}`),
      h('span', { class: 'chip', style: 'color:#ffc93c' }, `沙錢 ${d.gold}`),
      h('span', { class: 'chip', style: 'color:#fde047' }, `倍率 ×${Number(d.mult).toFixed(2)}`),
      h('span', { class: 'chip' }, `${d.deckN} 彈珠・${d.relicN} 遺物`),
    );
    $('watchAssist').replaceChildren(...Object.entries(ASSISTS).map(([kind, A]) => {
      const have = st?.[A.cur] ?? 0;
      return h('button', { type: 'button', disabled: have < A.cost || d.done || (kind === 'heal' && d.hp >= d.maxHp), title: A.desc, onclick: () => {
        engine?.dispatch({ type: 'assist', kind, target: watchPid, targetName: liveRuns.get(watchPid)?.name || '' });
        lastWatchUi = 0;
      } }, `${A.icon} ${A.label}`, h('small', {}, `${A.cost} ${CURRENCY[A.cur]}（有 ${have}）`));
    }));
  }

  function watchEnded(name, p) {
    const ov = $('watchOv');
    const m = Number(p.mult) || 0;
    ov.replaceChildren(
      h('h3', {}, `${name}：${String(p.title || '冒險結束')}`),
      h('p', {}, m > 0 ? `帶回了押注 ×${m}` : '這次沒有帶回押注'),
      h('button', { type: 'button', class: 'primary', onclick: closeWatch }, '回到水族箱'),
    );
    ov.classList.remove('hidden');
    $('watchAssist').querySelectorAll('button').forEach((b) => { b.disabled = true; });
  }

  // ---------------- 邀請 ----------------
  function openInvite() {
    $('inviteCode').textContent = code;
    $('inviteLink').value = `${location.origin}${location.pathname}?room=${code}&c=${enc(cfg)}`;
    $('inviteHint').textContent = '朋友點開這個連結就能直接進來，不需要任何帳號。';
    $('invite').classList.remove('hidden');
  }
  $('roomChip').addEventListener('click', openInvite);
  $('copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('inviteLink').value);
      $('copyBtn').textContent = '已複製';
      setTimeout(() => { $('copyBtn').textContent = '複製'; }, 1800);
    } catch {
      $('inviteLink').select();
      toast('請手動複製連結');
    }
  });

  for (const m of document.querySelectorAll('.modal')) {
    if (m.id === 'pegModal') { m.addEventListener('click', (e) => { if (e.target === m) closePeg(); }); continue; }
    if (m.id === 'watchModal') { m.addEventListener('click', (e) => { if (e.target === m) closeWatch(); }); continue; }
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); });
    for (const b of m.querySelectorAll('.closeX')) b.addEventListener('click', () => m.classList.add('hidden'));
  }
}
