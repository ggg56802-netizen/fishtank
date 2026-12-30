// 介面與輸入：大廳、遊戲主畫面、商店、邀請
import { GameEngine } from './engine.js';
import { Renderer } from './renderer.js';
import { SPECIES, DECOR, LIGHTS, PREMIUM_PACK, EMOJIS, PLAYER_COLORS, MAX_FISH, CURRENCY, TRADE, BLESS, STAGE_NAMES, VERSION, ACCESSORIES, TEARS, MAKEUP } from './constants.js';
import { initSupabase, testSupabase, SupabaseSync } from './net.js';
import { sfx } from './audio.js';
import { PegRun, MAX_MULT } from './pegrun.js';
import { PegWatch } from './pegwatch.js';
import { MonoView } from './monoui.js';
import { newGame as newMonoGame, AI_NAMES } from './mono.js';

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
    pegLeaveRoom();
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
      if (!$('monoModal').classList.contains('hidden')) { closeMono(); return; }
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

  // ---------------- 深海彈珠冒險（兩人共用同一局） ----------------
  // 同一個房間只有一局冒險，存在資料庫裡；誰有空誰就打開來玩。
  // 兩個人同時在時，一個人的瀏覽器負責運算（主控），另一個人看到同樣的畫面，也能瞄準、發射、點選項。
  // 主控的人離開時把存檔交給另一個人；兩個人都不在時存檔留在資料庫，下次打開接著玩。
  let pegRun = null;     // 我負責運算的那一局
  let run = null;        // 押注資訊 { betId, cur, amount }（主控才有）
  let pegCur = 'coins';
  let role = null;       // null｜'op' 主控｜'remote' 一起玩
  let opSince = 0;
  let remote = null;     // { pid, name, view: PegWatch, ovId, lastLive, joinTimer }
  let lastCk = null;     // 目前知道最新的存檔
  let ckSeq = 0;
  let saveTimer = null;
  const coplayers = new Map(); // 跟我一起玩的人 pid -> { name, at }
  const liveOps = new Map();   // 正在主控冒險的人 pid -> { name, at, since }
  const OP_TIMEOUT = 4500;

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
    const best = s.pegBest || {};
    const rec = (k, label, fmt) => h('div', {}, label, h('b', {}, best[k] ? fmt(best[k].v) : '—'), best[k] ? h('small', { style: 'opacity:.7' }, best[k].by) : null);
    $('pegRec').replaceChildren(
      rec('dmg', '最高單發傷害', (v) => v),
      rec('combo', '最高連擊', (v) => `${v} 連擊`),
      rec('act', '最遠章節', (v) => `第 ${v} 章`),
      rec('mult', '最高收手倍率', (v) => `×${v}`),
    );
  }

  // 房間紀錄：打破時上傳並在畫面上慶祝
  let lastFirer = '';
  function record(kind, value, who) {
    const best = engine?.state?.pegBest?.[kind]?.v || 0;
    if (!(value > best)) return;
    engine?.dispatch({ type: 'pegRecord', kind, value, who: who || profile.name });
    const label = { dmg: `單發 ${value} 傷害`, combo: `${value} 連擊`, act: `抵達第 ${value} 章`, mult: `收手倍率 ×${value}` }[kind];
    if (best > 0 && pegRun) pegRun.pop(`🏆 房間新紀錄：${label}！`);
  }
  $('pegAmount').addEventListener('input', renderPegSetup);

  function pegMsg(t) { $('pegMsg').textContent = t; $('pegMsg').classList.toggle('hidden', !t); }

  const liveOp = () => {
    const now = Date.now();
    for (const [pid, o] of liveOps) if (now - o.at > OP_TIMEOUT) liveOps.delete(pid);
    return [...liveOps.entries()].map(([pid, o]) => ({ pid, ...o }))[0] || null;
  };

  async function loadShared() {
    let blob = null;
    try { blob = await engine?.sync.loadPeg(); } catch { /* ignore */ }
    const best = [blob, lastCk].filter((b) => b && typeof b === 'object').sort((a, b) => (b.seq || 0) - (a.seq || 0))[0] || null;
    if (best) ckSeq = Math.max(ckSeq, best.seq || 0);
    return best;
  }

  async function openPeg() {
    if (!engine?.state) return;
    $('pegModal').classList.remove('hidden');
    if (role) return;
    const op = liveOp();
    if (op) return joinRemote(op.pid, op.name);
    showPegPlay();
    $('pegOverlay').replaceChildren(h('p', {}, '讀取冒險進度中…'));
    $('pegOverlay').classList.remove('hidden');
    const blob = await loadShared();
    if (role) return;
    const op2 = liveOp();
    if (op2) return joinRemote(op2.pid, op2.name);
    if (blob && !blob.done && blob.bet && engine?.state?.bets?.[blob.bet.betId]) becomeOp(blob, blob.by && blob.by !== profile.name ? `接著 ${blob.by} 的進度繼續冒險` : '接著上次的進度繼續冒險');
    else showPegSetup();
  }
  function showPegSetup() {
    role = null;
    $('pegSetup').classList.remove('hidden');
    $('pegPlay').classList.add('hidden');
    pegMsg('');
    renderPegSetup();
  }
  function showPegPlay() {
    $('pegSetup').classList.add('hidden');
    $('pegPlay').classList.remove('hidden');
  }
  $('pegBtn').addEventListener('click', () => { sfx.unlock(); openPeg(); });
  $('watchBtn').addEventListener('click', () => { sfx.unlock(); openPeg(); });

  $('pegStart').addEventListener('click', async () => {
    const s = engine?.state;
    if (!s || role) return;
    // 已經有人在玩或有存檔時，直接加入那一局
    const existing = liveOp() || (await loadShared().then((b) => (b && !b.done && b.bet && engine?.state?.bets?.[b.bet.betId] ? b : null)));
    if (existing) { role = null; return openPeg(); }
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
    makeOp();
    pegRun.start();
  });

  function makeOp() {
    stopRemote();
    role = 'op';
    opSince = Date.now();
    showPegPlay();
    pegRun?.destroy();
    pegRun = new PegRun(
      { canvas: $('pegCanvas'), overlay: $('pegOverlay'), info: $('pegInfo'), controls: $('pegControls') },
      {
        onFinish: (mult, tears, title) => finishRun(mult, tears, title),
        onCheckpoint: (ck) => saveCk(ck),
        onOverlay: () => sendOv(),
        onShot: ({ dmg, hits }) => { const who = lastFirer || profile.name; record('dmg', dmg, who); record('combo', hits, who); lastFirer = ''; },
        onAct: (act) => record('act', act + 1),
      },
    );
    pegRun.watchers = [...coplayers.values()].map((c) => c.name);
  }

  function becomeOp(blob, msg) {
    run = { ...blob.bet };
    makeOp();
    pegRun.restore(blob);
    if (msg) pegRun.pop(msg);
    sendLive(true);
  }

  // 每個存檔點：記在記憶體、傳給隊友、稍後寫進資料庫
  function saveCk(ck, now) {
    if (role !== 'op' || !run) return;
    lastCk = { ...ck, bet: run, seq: ++ckSeq, by: profile.name, at: Date.now() };
    if (coplayers.size) engine?.sendPeg({ k: 'ck', blob: lastCk });
    clearTimeout(saveTimer);
    const write = () => { const b = lastCk; if (b) engine?.sync.savePeg(b); };
    if (now) write(); else saveTimer = setTimeout(write, 800);
  }
  function flushSave() {
    if (role === 'op' && pegRun?.ck && !pegRun.done) saveCk(pegRun.ck, true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
  window.addEventListener('pagehide', flushSave);

  function sendLive(full) {
    if (role !== 'op' || !pegRun || !engine) return;
    const st = pegRun.liveState(full);
    delete st.ov;
    engine.sendPeg({ ...st, op: true, since: opSince, ovId: pegRun.ovId, ovOn: !$('pegOverlay').classList.contains('hidden') });
  }
  function sendOv() {
    if (role !== 'op' || !coplayers.size || !engine) return;
    const ov = $('pegOverlay');
    const on = !ov.classList.contains('hidden');
    engine.sendPeg({ k: 'ov', id: pegRun.ovId, on, html: on ? ov.innerHTML.slice(0, 150000) : '' });
  }

  // 主控：有隊友就每 0.15 秒傳畫面，沒有就每 2 秒報一次
  let liveTick = 0;
  setInterval(() => {
    if (role !== 'op' || !pegRun || pegRun.done || !engine) return;
    const now = Date.now();
    for (const [pid, c] of coplayers) if (now - c.at > 6000) coplayers.delete(pid);
    const names = [...coplayers.values()].map((c) => c.name);
    if (String(names) !== String(pegRun.watchers || [])) { pegRun.watchers = names; pegRun.lastInfo = 0; pegRun.renderInfo(); }
    liveTick++;
    if (coplayers.size) { sendLive(true); if (liveTick % 13 === 0) sendOv(); }
    else if (liveTick % 13 === 0) sendLive(false);
  }, 150);

  // ---------------- 一起玩（不是主控的那一方） ----------------
  function joinRemote(pid, name) {
    pegRun?.destroy(); pegRun = null;
    stopRemote();
    role = 'remote';
    showPegPlay();
    const view = new PegWatch($('pegCanvas'));
    remote = { pid, name, view, ovId: -1, lastLive: Date.now() };
    view.bindInput({
      aim: (a) => sendCmd({ c: 'aim', a }),
      fire: (a) => sendCmd({ c: 'fire', a }),
    });
    $('pegOverlay').replaceChildren(h('p', {}, `加入 ${name} 的冒險中…`));
    $('pegOverlay').classList.remove('hidden');
    buildRemoteControls();
    $('pegInfo').replaceChildren(h('span', { class: 'chip' }, `🤝 和 ${name} 一起玩`));
    const ping = () => engine?.sendPeg({ k: 'join', to: pid });
    ping();
    remote.joinTimer = setInterval(ping, 2000);
  }

  function stopRemote() {
    if (!remote) return;
    clearInterval(remote.joinTimer);
    remote.view.destroy();
    engine?.sendPeg({ k: 'leave', to: remote.pid });
    remote = null;
    if (role === 'remote') role = null;
  }

  function sendCmd(c) { if (remote) engine?.sendPeg({ k: 'cmd', to: remote.pid, ...c }); }

  function buildRemoteControls() {
    let timer = null;
    const stop = () => { clearInterval(timer); timer = null; };
    const hold = (d) => ({
      onpointerdown: (e) => { e.preventDefault(); stop(); sendCmd({ c: 'nudge', d }); timer = setInterval(() => sendCmd({ c: 'nudge', d: d * 2 }), 90); },
      onpointerup: stop, onpointerleave: stop, onpointercancel: stop, oncontextmenu: (e) => e.preventDefault(),
    });
    remote.discardBtn = h('button', { type: 'button', class: 'pc-discard', onclick: () => sendCmd({ c: 'discard' }) }, '換彈');
    remote.fireBtn = h('button', { type: 'button', class: 'primary pc-fire', onclick: () => sendCmd({ c: 'fire' }) }, '發射');
    remote.tideBtn = h('button', { type: 'button', class: 'pc-tide', onclick: () => sendCmd({ c: 'tide' }) }, '🌊');
    $('pegControls').replaceChildren(
      h('button', { type: 'button', class: 'pc-nudge', 'aria-label': '往左微調', ...hold(0.012) }, '◀'),
      h('button', { type: 'button', class: 'pc-nudge', 'aria-label': '往右微調', ...hold(-0.012) }, '▶'),
      remote.discardBtn, remote.tideBtn, remote.fireBtn,
    );
  }

  // 隊友的選單畫面複製過來（只保留外觀，拿掉任何腳本或連結）
  function safeHtml(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html || '').slice(0, 150000);
    t.content.querySelectorAll('script,style,iframe,object,embed,link,meta,foreignObject,img,image,video,audio,a,form,input,textarea,select').forEach((e) => e.remove());
    for (const el of t.content.querySelectorAll('*')) {
      for (const at of [...el.attributes]) {
        const n = at.name.toLowerCase();
        if (n.startsWith('on') || ['href', 'xlink:href', 'src', 'srcdoc', 'formaction', 'action'].includes(n)) el.removeAttribute(at.name);
        else if (n === 'style' && /url\s*\(|expression|@import/i.test(at.value)) el.removeAttribute(at.name);
      }
    }
    return t.content;
  }

  $('pegOverlay').addEventListener('click', (e) => {
    if (role !== 'remote' || !remote) return;
    const el = e.target.closest('button, .mapnode');
    if (!el || el.disabled || el.dataset.local) return;
    const list = [...$('pegOverlay').querySelectorAll('button, .mapnode')];
    const i = list.indexOf(el);
    if (i < 0) return;
    e.preventDefault();
    sfx.pop();
    sendCmd({ c: 'click', i, ov: remote.ovId });
  });

  function renderRemoteInfo(p) {
    const kids = [
      h('span', { class: 'chip' }, String(p.act || '')),
      h('span', { class: 'chip', style: 'color:#86efac' }, `HP ${p.hp}/${p.maxHp}`),
      h('span', { class: 'chip', style: 'color:#ffc93c' }, `沙錢 ${p.gold}`),
      h('span', { class: 'chip', style: 'color:#fde047' }, `倍率 ×${Number(p.mult || 1).toFixed(2)}`),
      h('span', { class: 'chip', style: 'color:#67e8f9' }, `🤝 和 ${remote.name} 一起玩`),
    ];
    if (p.curName) kids.push(h('span', { class: 'chip', style: 'color:#bdefff' }, `這一發：${String(p.curName).slice(0, 30)}`));
    kids.push(h('span', { class: 'chip' }, `${p.deckN} 彈珠・${p.relicN} 遺物`));
    $('pegInfo').replaceChildren(...kids);
    const aim = p.g?.m === 'aim';
    remote.fireBtn.disabled = !aim;
    remote.discardBtn.textContent = `換彈 ${p.g?.disc ?? 0}`;
    remote.discardBtn.disabled = !aim || !(p.g?.disc > 0);
    const ready = aim && Number(p.g?.tide) >= 1 && !p.g?.ta;
    remote.tideBtn.disabled = !ready;
    remote.tideBtn.classList.toggle('ready', ready);
    remote.tideBtn.textContent = p.g?.ta ? '🌊✓' : `🌊${Number(p.g?.tide) >= 1 ? '' : Math.floor((Number(p.g?.tide) || 0) * 100) + '%'}`;
  }

  // ---------------- 主控收到隊友的操作 ----------------
  function onCmd(p, name) {
    if (role !== 'op' || !pegRun || pegRun.done) return;
    const g = pegRun.game;
    const ovOn = !$('pegOverlay').classList.contains('hidden');
    if (p.c === 'giveup') { finishRun(0, pegRun.run.tears || 0, `${name} 放棄了冒險`); return; }
    if (p.c === 'click') {
      if (!ovOn || p.ov !== pegRun.ovId) return;
      const el = [...$('pegOverlay').querySelectorAll('button, .mapnode')][Math.floor(Number(p.i))];
      if (!el || el.disabled) return;
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }
    if (ovOn || g.mode !== 'aim') return;
    const a = Number(p.a);
    if (p.c === 'aim' && Number.isFinite(a)) g.setAim(a);
    else if (p.c === 'nudge' && Math.abs(Number(p.d)) <= 0.05) g.nudge(Number(p.d));
    else if (p.c === 'discard') g.discard();
    else if (p.c === 'tide') { g.useTide(); g.text(300, 300, `${name} 發動了潮汐！`, '#7dd3fc'); }
    else if (p.c === 'fire') {
      if (Number.isFinite(a)) g.setAim(a);
      g.text(300, 236, `${name} 發射！`, '#67e8f9');
      lastFirer = name;
      g.fire();
    }
  }

  // ---------------- 收到冒險相關訊息 ----------------
  function onPegMsg(p) {
    if (p.k === 'mono' || p.k === 'monoHere') return onMonoMsg(p);
    const now = Date.now();
    const name = String(p.name || '朋友').slice(0, 12);
    if (p.k === 'live' && p.op) {
      if (!liveOps.has(p.pid) && role !== 'remote') toast(`${name} 正在彈珠冒險，按「🤝 一起玩」加入！`, 'info');
      liveOps.set(p.pid, { name, at: now, since: Number(p.since) || 0 });
      // 兩邊同時當主控時，比較晚開始的人讓出來
      if (role === 'op' && pegRun && !pegRun.done) {
        const s = Number(p.since) || 0;
        if (s < opSince || (s === opSince && p.pid < profile.pid)) { pegRun.destroy(); pegRun = null; run = null; joinRemote(p.pid, name); }
      }
      if (role === 'remote' && remote?.pid === p.pid) {
        remote.lastLive = now;
        if (p.g) remote.view.apply(p);
        if (!p.ovOn) { $('pegOverlay').classList.add('hidden'); $('pegControls').classList.remove('hidden'); }
        else $('pegControls').classList.add('hidden');
        if (p.ovOn && p.ovId !== remote.ovId) engine?.sendPeg({ k: 'join', to: p.pid }); // 要一份最新的選單畫面
        renderRemoteInfo(p);
      }
    } else if (p.k === 'ov') {
      if (role === 'remote' && remote?.pid === p.pid) {
        remote.ovId = p.id;
        const ov = $('pegOverlay');
        if (p.on) {
          const keep = ov.querySelector('.mapwrap')?.scrollTop;
          ov.replaceChildren(safeHtml(p.html));
          ov.classList.remove('hidden');
          $('pegControls').classList.add('hidden');
          const wrap = ov.querySelector('.mapwrap');
          if (wrap) wrap.scrollTop = keep ?? wrap.scrollHeight;
        } else { ov.classList.add('hidden'); $('pegControls').classList.remove('hidden'); }
      }
    } else if (p.k === 'ck') {
      const b = p.blob;
      if (b && typeof b === 'object' && (b.seq || 0) >= (lastCk?.seq || 0)) { lastCk = b; ckSeq = Math.max(ckSeq, b.seq || 0); }
    } else if (p.k === 'join' && p.to === profile.pid) {
      if (role === 'op' && pegRun) {
        if (!coplayers.has(p.pid)) { pegRun.pop(`🤝 ${name} 加入一起玩了`); coplayers.set(p.pid, { name, at: now }); if (pegRun.ck) saveCk(pegRun.ck); }
        coplayers.set(p.pid, { name, at: now });
        sendOv();
      } else if (role !== 'op') engine?.sendPeg({ k: 'notop', to: p.pid });
    } else if (p.k === 'notop' && p.to === profile.pid && role === 'remote' && remote?.pid === p.pid) {
      remote.lastLive = 0; // 對方已經不是主控，馬上接手
    } else if (p.k === 'leave' && p.to === profile.pid) {
      coplayers.delete(p.pid);
    } else if (p.k === 'cmd' && p.to === profile.pid) {
      coplayers.set(p.pid, { name, at: now });
      onCmd(p, name);
    } else if (p.k === 'handoff' && p.to === profile.pid) {
      const b = p.blob;
      if (b && typeof b === 'object' && !b.done && b.bet) {
        lastCk = b; ckSeq = Math.max(ckSeq, b.seq || 0);
        liveOps.delete(p.pid);
        if (role === 'remote' && remote?.pid === p.pid) { stopRemote(); becomeOp(b, `${name} 先離開了，換你主控`); }
      }
    } else if (p.k === 'end') {
      liveOps.delete(p.pid);
      lastCk = { done: true, seq: (Number(p.seq) || ckSeq + 1) };
      if (role === 'remote' && remote?.pid === p.pid) {
        stopRemote();
        showEnd(String(p.title || '冒險結束').slice(0, 30), Number(p.mult) || 0, Number(p.win) || 0, CURRENCY[p.cur] || '', Number(p.tears) || 0);
      }
    }
    updateWatchBtn();
  }

  // 主控斷線（關掉分頁、沒網路）：用最新的存檔接手
  setInterval(async () => {
    if (role !== 'remote' || !remote || Date.now() - remote.lastLive < OP_TIMEOUT) return;
    const pid = remote.pid;
    liveOps.delete(pid);
    remote.lastLive = Date.now() + 60000; // 避免重複接手
    const blob = await loadShared();
    if (role !== 'remote' || remote?.pid !== pid) return;
    stopRemote();
    if (blob && !blob.done && blob.bet && engine?.state?.bets?.[blob.bet.betId]) becomeOp(blob, '隊友離線了，換你主控');
    else showPegSetup();
  }, 1000);

  function updateWatchBtn() {
    const op = liveOp();
    const btn = $('watchBtn');
    const show = !!op && role !== 'remote';
    btn.classList.toggle('hidden', !show);
    if (show) btn.textContent = `🤝 和 ${op.name} 一起玩`;
  }
  setInterval(updateWatchBtn, 1000);

  function overlay(...kids) {
    $('pegOverlay').replaceChildren(...kids.filter(Boolean));
    $('pegOverlay').classList.remove('hidden');
    $('pegControls').classList.add('hidden');
  }

  function showEnd(title, mult, win, cur, tears) {
    overlay(
      h('h3', {}, title),
      h('p', { style: 'margin:0;font-size:18px' }, mult > 0 ? `帶回 ${win} ${cur}（×${mult}）` : `輸掉了押注的 ${cur}`),
      tears ? h('p', { style: 'margin:0;font-size:18px;color:#ffb3e1' }, `撿到 ${tears} 顆${TEARS}！`) : null,
      h('button', { class: 'primary', type: 'button', 'data-local': '1', onclick: () => { pegRun?.destroy(); pegRun = null; showPegSetup(); } }, '再玩一次'),
      h('button', { type: 'button', 'data-local': '1', onclick: closePeg }, '回到水族箱'),
    );
  }

  function finishRun(mult, tears, title) {
    if (!run) return;
    engine?.dispatch({ type: 'payout', betId: run.betId, mult, tears });
    if (mult > 0) record('mult', mult);
    const win = Math.floor(run.amount * mult);
    const seq = ++ckSeq;
    lastCk = { done: true, seq };
    engine?.sync.savePeg({ done: true, seq, at: Date.now() });
    engine?.sendPeg({ k: 'end', title: String(title).slice(0, 30), mult, win, cur: run.cur, tears, seq });
    clearTimeout(saveTimer);
    const cur = CURRENCY[run.cur];
    run = null;
    role = null;
    showEnd(title, mult, win, cur, tears);
  }

  // 關掉視窗：冒險會保留。主控的人離開時，有隊友就交給隊友，沒有就存進資料庫
  function leaveRun(after) {
    if (role === 'op' && pegRun && !pegRun.done) {
      const g = pegRun.game;
      const busy = $('pegOverlay').classList.contains('hidden') && g.foes && ['shoot', 'resolve', 'enemy'].includes(g.mode);
      if (busy && !leaveRun.waiting) {
        leaveRun.waiting = Date.now();
        overlay(h('h3', {}, '等這一發結束再離開…'));
        const t = setInterval(() => {
          if (!pegRun || !['shoot', 'resolve', 'enemy'].includes(pegRun.game.mode) || Date.now() - leaveRun.waiting > 15000) { clearInterval(t); leaveRun(after); leaveRun.waiting = 0; }
        }, 150);
        return;
      }
      const to = [...coplayers.keys()][0];
      if (pegRun.ck) saveCk(pegRun.ck, true);
      if (to && lastCk) engine?.sendPeg({ k: 'handoff', to, blob: lastCk });
      pegRun.destroy(); pegRun = null; run = null; role = null;
      coplayers.clear();
    } else if (role === 'remote') stopRemote();
    else { pegRun?.destroy(); pegRun = null; }
    role = null;
    after?.();
  }

  function closePeg() {
    if (role === 'op' && pegRun && !pegRun.done || role === 'remote') {
      const ov = $('pegOverlay');
      const keep = [...ov.childNodes];
      const wasHidden = ov.classList.contains('hidden');
      const back = () => {
        if (wasHidden) { ov.classList.add('hidden'); $('pegControls').classList.remove('hidden'); }
        else ov.replaceChildren(...keep);
      };
      overlay(
        h('h3', {}, '先離開一下？'),
        h('p', { style: 'margin:0' }, '冒險會保留下來，你或隊友隨時都能打開「彈珠冒險」接著玩。'),
        h('button', { class: 'primary', type: 'button', 'data-local': '1', onclick: () => leaveRun(() => $('pegModal').classList.add('hidden')) }, '先離開（保留冒險）'),
        h('button', { type: 'button', 'data-local': '1', onclick: () => {
          if (role === 'remote') { sendCmd({ c: 'giveup' }); back(); return; }
          finishRun(0, pegRun?.run.tears || 0, '放棄了冒險');
        } }, `放棄冒險（輸掉押注）`),
        h('button', { type: 'button', 'data-local': '1', onclick: back }, '繼續玩'),
      );
      return;
    }
    pegRun?.destroy();
    pegRun = null;
    role = null;
    $('pegModal').classList.add('hidden');
  }
  $('pegClose').addEventListener('click', closePeg);

  function pegLeaveRoom() {
    leaveRun();
    liveOps.clear();
    coplayers.clear();
    $('pegModal').classList.add('hidden');
  }

  // ---------------- 深海大富翁 ----------------
  // 一局存在房間裡（資料庫「房號~mono」），每個動作都廣播給隊友
  let monoView = null;
  let monoState = null;
  let monoSaveT = null;
  let monoRounds = 30;
  const monoHere = new Map(); // 正在看大富翁的人 pid -> 時間

  const onlineNames = () => new Set((engine?.players || []).map((p) => p.name));
  const monoRunner = () => {
    const now = Date.now();
    const pids = [profile.pid, ...[...monoHere.entries()].filter(([, t]) => now - t < 5000).map(([pid]) => pid)].sort();
    return pids[0] === profile.pid;
  };

  function monoSend(st) {
    monoState = st;
    engine?.sendPeg({ k: 'mono', st });
    clearTimeout(monoSaveT);
    monoSaveT = setTimeout(() => engine?.sync.savePeg(st, 'mono'), 500);
  }

  function monoAccept(st) {
    if (!st || typeof st !== 'object' || !Array.isArray(st.players) || !st.id) return false;
    if (monoState && st.id === monoState.id && (st.seq || 0) <= (monoState.seq || 0)) return false;
    if (monoState && st.id !== monoState.id && (st.created || 0) < (monoState.created || 0)) return false;
    monoState = st;
    monoView?.setState(st);
    return true;
  }

  async function openMono() {
    if (!engine?.state) return;
    $('monoModal').classList.remove('hidden');
    if (!monoView) {
      monoView = new MonoView({
        root: $('monoRoot'),
        me: () => profile.name,
        online: onlineNames,
        isRunner: monoRunner,
        send: monoSend,
        onOver: (st) => {
          const w = st.players[st.winner];
          engine?.dispatch({ type: 'monoEnd', id: st.id, rounds: st.round, winner: w?.name || '', ai: w?.kind === 'ai' });
        },
        onNew: () => showMonoSetup(),
      });
    }
    engine?.sendPeg({ k: 'monoHere' });
    try { const st = await engine?.sync.loadPeg('mono'); monoAccept(st); } catch { /* 離線 */ }
    if (monoState && monoState.winner == null) showMonoGame();
    else if (monoState) showMonoGame();
    else showMonoSetup();
  }

  function showMonoGame() {
    $('monoSetup').classList.add('hidden');
    $('monoRoot').classList.remove('hidden');
    monoView.setState(monoState);
  }

  function showMonoSetup() {
    $('monoRoot').classList.add('hidden');
    $('monoSetup').classList.remove('hidden');
    $('monoMsg').classList.add('hidden');
    const others = [...new Set((engine?.players || []).filter((p) => p.pid !== profile.pid && p.name !== profile.name).map((p) => p.name))];
    const known = [...new Set([...others, ...(monoState?.players || []).filter((p) => p.kind === 'human' && p.name !== profile.name).map((p) => p.name)])];
    const seats = $('monoSeats');
    const aiSel = h('select', { id: 'monoAI', 'aria-label': '電腦玩家人數' }, [0, 1, 2, 3].map((n) => h('option', { value: String(n) }, `${n} 位`)));
    aiSel.value = known.length ? '1' : '2';
    seats.replaceChildren(
      h('div', { class: 'seatrow' }, h('b', {}, `🐠 ${profile.name}（你）`)),
      ...known.map((n) => h('label', { class: 'seatrow' }, h('input', { type: 'checkbox', class: 'monoMate', value: n, checked: true }), `${n}${others.includes(n) ? '（在線上）' : '（不在線上也可以加入，輪到他時可以代打）'}`)),
      h('label', { class: 'seatrow' }, '電腦玩家', aiSel),
    );
    $('monoRounds').replaceChildren(...[[20, '20 回合'], [30, '30 回合'], [50, '50 回合'], [0, '不限（打到破產）']].map(([n, t]) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(monoRounds === n), onclick: () => { monoRounds = n; showMonoSetup(); } }, t)));
  }

  $('monoStart').addEventListener('click', () => {
    const mates = [...document.querySelectorAll('.monoMate')].filter((c) => c.checked).map((c) => c.value);
    const ai = Number($('monoAI').value) || 0;
    const seats = [{ name: profile.name, kind: 'human' }, ...mates.map((n) => ({ name: n, kind: 'human' }))].slice(0, 4);
    for (let i = 0; seats.length < 4 && i < ai; i++) seats.push({ name: AI_NAMES[i], kind: 'ai' });
    if (seats.length < 2) { $('monoMsg').textContent = '至少要兩位玩家（可以加電腦）'; $('monoMsg').classList.remove('hidden'); return; }
    if (monoState && monoState.winner == null && !confirm('目前那一局還沒結束，確定要開新的一局嗎？')) return;
    const st = newMonoGame(seats, monoRounds);
    monoState = null;
    monoAccept(st);
    monoSend(st);
    showMonoGame();
    sfx.chime();
  });

  $('monoMenu').addEventListener('click', () => showMonoSetup());
  $('monoBtn').addEventListener('click', () => { sfx.unlock(); openMono(); });
  const closeMono = () => $('monoModal').classList.add('hidden');
  $('monoClose').addEventListener('click', closeMono);
  setInterval(() => { if (!$('monoModal').classList.contains('hidden')) engine?.sendPeg({ k: 'monoHere' }); }, 2000);

  function onMonoMsg(p) {
    if (p.k === 'monoHere') { monoHere.set(p.pid, Date.now()); return; }
    if (p.k === 'mono') {
      const isNew = monoState?.id !== p.st?.id;
      if (monoAccept(p.st) && isNew && $('monoModal').classList.contains('hidden') && p.st.players.some((x) => x.name === profile.name)) {
        toast(`${String(p.name || '朋友').slice(0, 12)} 開了一局大富翁，按「大富翁」加入！`, 'info');
      }
    }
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
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); });
    for (const b of m.querySelectorAll('.closeX')) b.addEventListener('click', () => m.classList.add('hidden'));
  }
}
