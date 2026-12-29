// =========================================================
// 深海彈珠冒險：資料
// 彈珠（3 級）、遺物（效果掛鉤）、敵人、章節、事件
// 名稱與造型皆為原創海底主題
// =========================================================

// ---------------- 彈珠 ----------------
// dmg / crit：Lv1~3 的每顆釘傷害與暴擊傷害
// rarity：1 普通 2 稀有 3 傳說（影響出現機率與商店價格）
export const ORBS = {
  stone:    { name: '石子彈',   rarity: 1, dmg: [2, 3, 4], crit: [4, 5, 7], color: '#b8c4cf', desc: '最基本的彈珠' },
  bubble:   { name: '泡泡彈',   rarity: 1, dmg: [1, 2, 2], crit: [3, 4, 5], color: '#9fe8ff', split: [2, 2, 3], desc: '第一次碰撞時分裂（Lv3 分成三顆）' },
  urchin:   { name: '海膽彈',   rarity: 1, dmg: [3, 4, 5], crit: [5, 6, 8], color: '#a26bd6', desc: '單純的高傷害' },
  whirl:    { name: '漩渦彈',   rarity: 2, dmg: [1, 2, 2], crit: [3, 3, 4], color: '#4fd1c5', aoe: true, desc: '傷害打到所有敵人' },
  anchor:   { name: '鐵錨彈',   rarity: 1, dmg: [4, 5, 6], crit: [8, 9, 11], color: '#7d8794', heavy: true, desc: '很重，掉得很快' },
  torpedo:  { name: '魚雷彈',   rarity: 2, dmg: [2, 3, 3], crit: [5, 6, 7], color: '#ff8a3d', pierce: [5, 7, 10], desc: '前幾次碰撞直接穿過去' },
  venom:    { name: '毒刺彈',   rarity: 1, dmg: [1, 2, 2], crit: [3, 3, 4], color: '#7bd84a', poison: [6, 5, 4], desc: '每碰 N 顆釘子，讓目標中毒 1 層' },
  frost:    { name: '冰晶彈',   rarity: 2, dmg: [2, 2, 3], crit: [4, 5, 6], color: '#b9f0ff', freeze: [1, 1, 2], desc: '讓目標冰凍，跳過行動' },
  spark:    { name: '電擊彈',   rarity: 2, dmg: [2, 3, 3], crit: [4, 5, 6], color: '#fde047', chain: true, desc: '傷害的一半連鎖到下一個敵人' },
  leech:    { name: '吸血彈',   rarity: 2, dmg: [2, 2, 3], crit: [4, 4, 5], color: '#e05666', leech: [6, 5, 4], desc: '每碰 N 顆釘子回復 1 HP' },
  renew:    { name: '刷新彈',   rarity: 2, dmg: [1, 2, 2], crit: [3, 4, 4], color: '#6dff9b', refresh: true, desc: '這一發結束後刷新整個彈珠台' },
  crit:     { name: '暴擊彈',   rarity: 3, dmg: [2, 2, 3], crit: [3, 4, 5], color: '#ffd84a', alwaysCrit: true, desc: '永遠以暴擊傷害計算' },
  blast:    { name: '爆裂河豚', rarity: 2, dmg: [2, 2, 3], crit: [4, 5, 5], color: '#ff6b3d', bombInstant: true, desc: '碰到炸彈立刻引爆' },
  gold:     { name: '黃金彈',   rarity: 1, dmg: [1, 2, 2], crit: [3, 3, 4], color: '#ffc93c', gold: [4, 3, 3], desc: '每碰 N 顆釘子得到 1 沙錢' },
  boomer:   { name: '回力貝',   rarity: 2, dmg: [2, 2, 3], crit: [4, 5, 6], color: '#f0a7ff', floorBounce: [1, 1, 2], desc: '掉到底部時彈回來（Lv3 兩次）' },
  big:      { name: '巨石彈',   rarity: 2, dmg: [2, 3, 3], crit: [4, 5, 6], color: '#9a8f7a', big: true, desc: '體積很大，容易碰到釘子' },
  swarm:    { name: '小魚群',   rarity: 2, dmg: [1, 1, 2], crit: [2, 3, 3], color: '#ffb347', swarm: [3, 4, 4], desc: '一次射出好幾顆小彈珠' },
  spring:   { name: '彈簧彈',   rarity: 1, dmg: [2, 2, 3], crit: [3, 4, 5], color: '#ff9ccb', bouncy: true, desc: '超級有彈性，彈得又高又遠' },
  magnet:   { name: '磁石彈',   rarity: 3, dmg: [2, 3, 3], crit: [5, 6, 8], color: '#d1d5db', magnet: true, desc: '會被暴擊釘吸過去' },
  pierce:   { name: '穿甲彈',   rarity: 2, dmg: [3, 3, 4], crit: [5, 6, 7], color: '#94a3b8', armorPierce: true, desc: '無視護甲與護盾' },
  sniper:   { name: '狙擊海螺', rarity: 2, dmg: [3, 4, 4], crit: [6, 7, 9], color: '#c4a484', target: 'last', desc: '攻擊最後面的敵人' },
  wave:     { name: '疊浪彈',   rarity: 3, dmg: [1, 1, 2], crit: [2, 3, 3], color: '#3b82f6', stack: [0.25, 0.3, 0.35], desc: '每碰一顆釘子，之後的釘子傷害就更高' },
  guard:    { name: '貝殼盾彈', rarity: 1, dmg: [1, 2, 2], crit: [3, 3, 4], color: '#e7d3b0', block: [2, 2, 1.5], desc: '每碰 N 顆釘子得到 1 點格擋' },
  pearl:    { name: '珍珠彈',   rarity: 3, dmg: [2, 3, 3], crit: [6, 8, 10], color: '#fdf2ff', critBonus: true, desc: '暴擊傷害特別高' },
};

// ---------------- 遺物 ----------------
// 掛鉤：pickup(run) layout(g) battleStart(g) shotStart(g,shot) pegHit(g,shot,peg) shotDamage(g,shot,d)
//       refresh(g) bombDamage(g)→加值 kill(g,foe) hurt(g,amount)→新傷害 turnStart(g) battleEnd(g)
// 屬性：gravity launch preview shopDiscount goldMul restBonus
export const RELICS = {
  starfish:  { name: '幸運海星',   rarity: 1, desc: '每個彈珠台多 1 顆暴擊釘', layout: (g) => g.addSpecial('c', 1) },
  scale:     { name: '金鱗片',     rarity: 1, desc: '有暴擊的那一發額外 +6 傷害', shotDamage: (g, s, d) => { if (s.crit) d.v += 6; } },
  coral:     { name: '再生珊瑚',   rarity: 1, desc: '刷新彈珠台時回復 6 HP', refresh: (g) => g.heal(6) },
  shell:     { name: '厚殼',       rarity: 1, desc: '最大 HP +15，並回復 15', pickup: (r) => { r.maxHp += 15; r.hp = Math.min(r.maxHp, r.hp + 15); } },
  powder:    { name: '深海火藥',   rarity: 1, desc: '炸彈爆炸傷害 +15', bombDamage: () => 15 },
  tide:      { name: '潮汐',       rarity: 1, desc: '每場戰鬥開始回復 6 HP', battleStart: (g) => g.heal(6) },
  turtle:    { name: '海龜殼',     rarity: 2, desc: '每次受到的攻擊傷害 -1', hurt: (g, n) => Math.max(0, n - 1) },
  eeltail:   { name: '電鰻尾',     rarity: 2, desc: '每場戰鬥的第一發傷害 ×2', shotDamage: (g, s, d) => { if (g.shotCount === 1) d.v *= 2; } },
  clam:      { name: '珍珠蚌',     rarity: 1, desc: '每個彈珠台多 1 顆刷新釘', layout: (g) => g.addSpecial('r', 1) },
  sharktooth:{ name: '鯊魚牙',     rarity: 1, desc: '擊倒敵人時回復 3 HP', kill: (g) => g.heal(3) },
  chart:     { name: '深海航圖',   rarity: 2, desc: '商店價格 -25%', shopDiscount: 0.25 },
  compass:   { name: '寶藏羅盤',   rarity: 1, desc: '每場戰鬥勝利額外 +10 沙錢', battleEnd: (g) => { g.run.gold += 10; } },
  ink:       { name: '墨汁囊',     rarity: 2, desc: '戰鬥開始時所有敵人冰凍 1 回合', battleStart: (g) => g.foes.forEach((f) => { f.frozen += 1; }) },
  anemone:   { name: '海葵觸手',   rarity: 2, desc: '每一發碰到 10 顆釘子以上，目標中毒 2 層', shotDamage: (g, s) => { if (s.hits >= 10) s.extraPoison += 2; } },
  jellybell: { name: '水母鈴',     rarity: 2, desc: '每第 3 發必定暴擊', shotStart: (g, s) => { if (g.shotCount % 3 === 0) s.crit = true; } },
  amulet:    { name: '珊瑚護符',   rarity: 1, desc: '每回合開始得到 3 點格擋', turnStart: (g) => { g.block += 3; } },
  net:       { name: '漁網',       rarity: 2, desc: '每一發的彈珠第一次掉到底部時會彈回來', floorBounce: 1 },
  float:     { name: '浮力囊',     rarity: 1, desc: '彈珠下墜變慢（重力 -18%）', gravity: 0.82 },
  fin:       { name: '加速鰭',     rarity: 1, desc: '發射力道 +15%', launch: 1.15 },
  whaleheart:{ name: '鯨魚心臟',   rarity: 2, desc: '最大 HP +30', pickup: (r) => { r.maxHp += 30; r.hp += 30; } },
  octoink:   { name: '章魚火藥桶', rarity: 1, desc: '每個彈珠台多 2 顆炸彈', layout: (g) => g.addSpecial('b', 2) },
  sanddollar:{ name: '金色沙錢',   rarity: 1, desc: '金幣釘給的沙錢加倍', goldMul: 2 },
  stardust:  { name: '星砂',       rarity: 1, desc: '每個彈珠台多 2 顆金幣釘', layout: (g) => g.addSpecial('g', 2) },
  echo:      { name: '回聲貝',     rarity: 2, desc: '一發碰到 15 顆釘子以上，額外 +12 傷害', shotDamage: (g, s, d) => { if (s.hits >= 15) d.v += 12; } },
  sharpscale:{ name: '鋒利鱗',     rarity: 3, desc: '所有彈珠每顆釘傷害 +1', pegBonus: 1 },
  storm:     { name: '暴風眼',     rarity: 2, desc: '範圍攻擊的傷害 +4', shotDamage: (g, s, d) => { if (s.aoe) d.v += 4; } },
  venomgland:{ name: '毒腺',       rarity: 2, desc: '中毒每層多造成 1 傷害', poisonBonus: 1 },
  iceberg:   { name: '冰山碎片',   rarity: 2, desc: '冰凍多持續 1 回合', freezeBonus: 1 },
  battery:   { name: '雷魚電池',   rarity: 2, desc: '連鎖傷害從一半變成全額', chainFull: true },
  scalearmor:{ name: '鱗甲',       rarity: 2, desc: '每場戰鬥第一次受到的攻擊無效', battleStart: (g) => { g.firstHitShield = true; } },
  bell:      { name: '潛水鐘',     rarity: 3, desc: '整趟冒險一次：被打倒時以 1 HP 存活', saveOnce: true },
  trident:   { name: '海神叉',     rarity: 3, desc: '暴擊時每顆釘傷害再 +1', critPegBonus: 1 },
  vortex:    { name: '漩渦核心',   rarity: 2, desc: '碰到刷新釘也算暴擊', pegHit: (g, s, p) => { if (p.type === 'r') s.crit = true; } },
  regen:     { name: '海星再生',   rarity: 1, desc: '每場戰鬥結束回復 5 HP', battleEnd: (g) => g.heal(5) },
  noRocks:   { name: '珊瑚礁地基', rarity: 1, desc: '彈珠台上不再出現大石頭', layout: (g) => { g.rocks = []; } },
  gravstone: { name: '引力石',     rarity: 3, desc: '所有彈珠都會被暴擊釘輕輕吸引', magnetAll: true },
  greed:     { name: '貪婪寶箱',   rarity: 2, desc: '沙錢收入 +50%，但最大 HP -10', pickup: (r) => { r.maxHp = Math.max(10, r.maxHp - 10); r.hp = Math.min(r.hp, r.maxHp); }, goldMul: 1.5 },
  feather:   { name: '海鷗羽毛',   rarity: 2, desc: '瞄準線顯示到第二次碰撞', preview: 2 },
  bigwave:   { name: '巨浪',       rarity: 2, desc: '所有炸彈碰一次就爆炸', bombInstant: true },
  campfire:  { name: '溫泉石',     rarity: 1, desc: '在營地休息時多回復 15 HP', restBonus: 15 },
  lantern:   { name: '燈籠魚',     rarity: 2, desc: '每場戰鬥可以多換 1 次彈珠', discardBonus: 1 },
};

// ---------------- 敵人 ----------------
// range：攻擊距離（1 = 只打得到貼身）；speed：每回合前進格數
// 能力：armor 每次受擊減傷、shieldGain 每回合加盾、thorns 被打時反傷、poisonHit 攻擊附毒
//       heal 治療同伴、summon [怪, 每幾回合]、bombs [數量, 每幾回合] 在台上放炸彈
//       ink [數量, 每幾回合] 用墨汁蓋住釘子、explode 貼身時自爆
export const FOES = {
  // 第一章：淺海
  urchin:    { name: '海膽兵',     hp: 26, atk: 4, color: '#8e5bd6', look: 'urchin', thorns: 1 },
  crab:      { name: '鐵甲蟹',     hp: 35, atk: 5, color: '#e8452c', look: 'crab', armor: 2 },
  jelly:     { name: '刺水母',     hp: 22, atk: 3, color: '#ff9ed8', look: 'jelly', range: 3, poisonHit: 1 },
  hermit:    { name: '寄居蟹',     hp: 32, atk: 4, color: '#f29b4b', look: 'hermit', shieldGain: 4 },
  puffling:  { name: '小刺豚',     hp: 19, atk: 3, color: '#e9d27a', look: 'puffer', speed: 2 },
  // 第二章：珊瑚礁
  lionfish:  { name: '獅子魚',     hp: 48, atk: 5, color: '#ff7043', look: 'lion', range: 2, poisonHit: 2 },
  stingray:  { name: '魟魚斥候',   hp: 45, atk: 6, color: '#6f7f99', look: 'ray', speed: 2 },
  seasnake:  { name: '海蛇',       hp: 42, atk: 5, color: '#4caf50', look: 'eel', range: 3 },
  bombpuff:  { name: '炸彈河豚',   hp: 32, atk: 14, color: '#ffb347', look: 'puffer', explode: true },
  healer:    { name: '治癒海葵',   hp: 48, atk: 3, color: '#ff7eb6', look: 'anemone', heal: 6, static: true },
  // 第三章：深淵
  angler:    { name: '燈籠鮟鱇',   hp: 64, atk: 7, color: '#3d4a6b', look: 'angler', range: 3, ink: [4, 3] },
  gulper:    { name: '吞噬鰻',     hp: 77, atk: 9, color: '#2e3b55', look: 'eel', speed: 1 },
  abysscrab: { name: '深淵巨蟹',   hp: 88, atk: 8, color: '#5b2a86', look: 'crab', armor: 4 },
  ghostjelly:{ name: '幽靈水母',   hp: 54, atk: 6, color: '#c4b5fd', look: 'jelly', range: 4, poisonHit: 2, shieldGain: 5 },
  viper:     { name: '毒牙魚',     hp: 61, atk: 7, color: '#14532d', look: 'lion', range: 2, poisonHit: 3, speed: 2 },
  // 精英
  twineel:   { name: '雙頭鰻',     hp: 100, atk: 8, color: '#2f855a', look: 'eel', range: 3, elite: true, summon: ['puffling', 3] },
  sharkcap:  { name: '鯊魚隊長',   hp: 155, atk: 11, color: '#64748b', look: 'shark', elite: true, armor: 2, speed: 1 },
  twinocto:  { name: '雙生章魚',   hp: 195, atk: 10, color: '#9333ea', look: 'octo', elite: true, range: 3, ink: [5, 2], heal: 8 },
  // Boss
  hermitking:{ name: '寄居蟹王',   hp: 210, atk: 8, color: '#ea580c', look: 'hermit', boss: true, armor: 2, shieldGain: 8, summon: ['crab', 3], static: true, range: 5 },
  eelking:   { name: '雷霆電鰻王', hp: 310, atk: 10, color: '#facc15', look: 'eel', boss: true, range: 5, bombs: [2, 2], summon: ['seasnake', 4], static: true },
  squidking: { name: '深淵大王烏賊', hp: 440, atk: 12, color: '#e2559a', look: 'squid', boss: true, range: 5, ink: [6, 2], summon: ['ghostjelly', 3], static: true, poisonHit: 2 },
};

// 章節：一般戰鬥、精英、Boss 的編組（[怪, 位置]）
export const ACTS = [
  {
    name: '第一章・淺海',
    bg: ['#1b6c8f', '#0c3a57'],
    battles: [
      [['urchin', 3], ['urchin', 5]],
      [['crab', 3], ['jelly', 5]],
      [['puffling', 4], ['puffling', 5], ['jelly', 5]],
      [['hermit', 3], ['urchin', 5]],
      [['crab', 4], ['puffling', 5], ['urchin', 5]],
    ],
    elites: [[['twineel', 4]]],
    boss: [['hermitking', 4]],
  },
  {
    name: '第二章・珊瑚礁',
    bg: ['#b5487a', '#3b1d4a'],
    battles: [
      [['lionfish', 3], ['stingray', 5]],
      [['seasnake', 4], ['bombpuff', 5]],
      [['healer', 5], ['stingray', 3], ['lionfish', 4]],
      [['bombpuff', 3], ['bombpuff', 5], ['seasnake', 4]],
      [['stingray', 2], ['healer', 5], ['crab', 3]],
    ],
    elites: [[['sharkcap', 4]], [['twineel', 3], ['healer', 5]]],
    boss: [['eelking', 4]],
  },
  {
    name: '第三章・深淵',
    bg: ['#1e1b4b', '#05050f'],
    battles: [
      [['angler', 4], ['gulper', 5]],
      [['abysscrab', 3], ['ghostjelly', 5]],
      [['viper', 3], ['viper', 5], ['angler', 4]],
      [['ghostjelly', 4], ['gulper', 3], ['healer', 5]],
      [['abysscrab', 4], ['viper', 5]],
    ],
    elites: [[['twinocto', 4]], [['sharkcap', 3], ['angler', 5]]],
    boss: [['squidking', 4]],
  },
];

// ---------------- 事件 ----------------
// 每個選項：label、hint、run(ctx) 回傳結果文字。ctx 提供 run 與工具函式
export const EVENTS = [
  {
    title: '沉船殘骸', text: '海底躺著一艘古老的沉船，船艙裡好像有東西在發光。',
    options: [
      { label: '鑽進船艙搜索', hint: '+45 沙錢，50% 機會被木頭砸到 -8 HP', run: (c) => { c.run.gold += 45; if (Math.random() < 0.5) { c.hurt(8); return '找到一袋沙錢，但被掉下來的木頭砸到了。'; } return '找到一袋沙錢！'; } },
      { label: '在外面看看就好', hint: '+15 沙錢', run: (c) => { c.run.gold += 15; return '撿到一些散落的沙錢。'; } },
    ],
  },
  {
    title: '神秘泉水', text: '岩縫裡湧出閃閃發光的泉水。',
    options: [
      { label: '喝下去', hint: '最大 HP +8', run: (c) => { c.run.maxHp += 8; c.run.hp += 8; return '你感覺身體更強壯了。'; } },
      { label: '泡一下', hint: '回復 25 HP', run: (c) => { c.heal(25); return '傷口慢慢癒合了。'; } },
    ],
  },
  {
    title: '海巫的交易', text: '一位海巫拿出一個小盒子：「用一點生命，換一件寶物。」',
    options: [
      { label: '交易', hint: '-15 HP，得到一個隨機遺物', run: (c) => { c.hurt(15); const r = c.giveRelic(); return r ? `得到了「${r}」！` : '盒子是空的……'; } },
      { label: '婉拒', hint: '什麼都不會發生', run: () => '海巫聳聳肩，消失在黑暗中。' },
    ],
  },
  {
    title: '迷路的小丑魚', text: '一條小丑魚找不到回家的路。',
    options: [
      { label: '花 20 沙錢買食物給牠', hint: '-20 沙錢，牠可能會回報你', need: (c) => c.run.gold >= 20, run: (c) => { c.run.gold -= 20; if (Math.random() < 0.5) { const r = c.giveRelic(1); return r ? `小丑魚帶回了「${r}」送你！` : '小丑魚開心地游走了。'; } return '小丑魚開心地游走了。'; } },
      { label: '帶牠回家', hint: '升級一顆隨機彈珠', run: (c) => { const o = c.upgradeRandom(); return o ? `小丑魚的家人教你改良了「${o}」！` : '牠的家人向你道謝。'; } },
    ],
  },
  {
    title: '寶石礁', text: '一整片礁石裡嵌著發光的寶石。',
    options: [
      { label: '用力挖', hint: '升級一顆隨機彈珠，-6 HP', run: (c) => { c.hurt(6); const o = c.upgradeRandom(); return o ? `用寶石強化了「${o}」。` : '什麼都沒挖到。'; } },
      { label: '撿地上的碎片', hint: '+25 沙錢', run: (c) => { c.run.gold += 25; return '收集了一些碎寶石換成沙錢。'; } },
    ],
  },
  {
    title: '海流漩渦', text: '一個巨大的漩渦把你的彈珠袋捲了進去。',
    options: [
      { label: '放手', hint: '移除一顆隨機彈珠', run: (c) => { const o = c.removeRandom(); return o ? `「${o}」被漩渦捲走了。` : '彈珠袋沒事。'; } },
      { label: '抓緊', hint: '複製一顆隨機彈珠，-10 HP', run: (c) => { c.hurt(10); const o = c.duplicateRandom(); return o ? `漩渦把「${o}」變成了兩顆！` : '什麼都沒發生。'; } },
    ],
  },
  {
    title: '海龜長老', text: '一隻很老很老的海龜慢慢游過來。',
    options: [
      { label: '聆聽牠的故事', hint: '升級一顆隨機彈珠', run: (c) => { const o = c.upgradeRandom(); return o ? `你從故事中學到了怎麼用「${o}」。` : '真是個好故事。'; } },
      { label: '請求祝福', hint: '回復全部 HP，-25 沙錢', need: (c) => c.run.gold >= 25, run: (c) => { c.run.gold -= 25; c.heal(999); return '一股溫暖的力量包圍了你。'; } },
    ],
  },
  {
    title: '賭博章魚', text: '章魚用八隻手洗著貝殼：「猜猜珍珠在哪一個底下？」',
    options: [
      { label: '下注 30 沙錢', hint: '50% 贏回 75 沙錢', need: (c) => c.run.gold >= 30, run: (c) => { c.run.gold -= 30; if (Math.random() < 0.5) { c.run.gold += 75; return '猜中了！'; } return '猜錯了……'; } },
      { label: '走開', hint: '什麼都不會發生', run: () => '章魚失望地繼續洗貝殼。' },
    ],
  },
  {
    title: '人魚之歌', text: '遠方傳來美妙的歌聲。',
    options: [
      { label: '循著歌聲游過去', hint: '回復 12 HP，極低機率得到人魚之淚', run: (c) => { c.heal(12); if (Math.random() < 0.06) { c.run.tears += 1; return '歌聲的盡頭留下了一顆人魚之淚！'; } return '歌聲讓你精神一振。'; } },
      { label: '摀住耳朵', hint: '+10 沙錢', run: (c) => { c.run.gold += 10; return '你在路上撿到幾枚沙錢。'; } },
    ],
  },
  {
    title: '珊瑚鐵匠', text: '一隻寄居蟹在珊瑚爐邊打鐵：「要不要改造你的彈珠？」',
    options: [
      { label: '用 HP 付款', hint: '-14 HP，升級兩顆隨機彈珠', run: (c) => { c.hurt(14); const a = c.upgradeRandom(); const b = c.upgradeRandom(); return [a, b].filter(Boolean).length ? `改造了「${[a, b].filter(Boolean).join('」「')}」。` : '沒有可以升級的彈珠了。'; } },
      { label: '用沙錢付款', hint: '-40 沙錢，升級一顆隨機彈珠', need: (c) => c.run.gold >= 40, run: (c) => { c.run.gold -= 40; const o = c.upgradeRandom(); return o ? `改造了「${o}」。` : '沒有可以升級的彈珠了。'; } },
    ],
  },
  {
    title: '被困的海馬', text: '一隻海馬被漁網纏住了。',
    options: [
      { label: '救牠', hint: '-5 HP，得到一顆隨機稀有彈珠', run: (c) => { c.hurt(5); const o = c.giveOrb(2); return `海馬送你一顆「${o}」。`; } },
      { label: '把漁網拿走', hint: '得到遺物「漁網」（若還沒有）', run: (c) => { if (!c.run.relics.includes('net')) { c.addRelic('net'); return '得到了「漁網」！'; } c.run.gold += 20; return '你已經有漁網了，把多的賣了 20 沙錢。'; } },
    ],
  },
];

// 地圖節點
export const NODE = {
  battle:   { label: '戰鬥', glyph: '⚔', color: '#94a3b8' },
  elite:    { label: '精英', glyph: '☠', color: '#f87171' },
  event:    { label: '事件', glyph: '?', color: '#a78bfa' },
  shop:     { label: '商店', glyph: '$', color: '#fde047' },
  treasure: { label: '寶箱', glyph: '◆', color: '#fbbf24' },
  rest:     { label: '營地', glyph: '♨', color: '#4ade80' },
  boss:     { label: 'Boss', glyph: '♛', color: '#fb7185' },
};
