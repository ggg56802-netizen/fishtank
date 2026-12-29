// =========================================================
// 深海彈珠冒險：資料（原創海底主題）
// 彈珠 120+（每種 3 級）、遺物 185+、4 個章節、敵人、事件
// 效果都用參數描述，由 peg.js 統一解讀
// =========================================================

// 等級數值：Lv1 / Lv2 / Lv3
const lv = (d) => [d, d + Math.max(1, Math.round(d * 0.5)), d + Math.max(2, d)];
const o = (name, rarity, dmg, crit, color, props, desc) => ({ name, rarity, dmg: lv(dmg), crit: lv(crit), color, desc, ...props });

// ---------------- 彈珠 ----------------
// rarity：1 普通 2 稀有 3 傳說
// 效果參數（可用 [Lv1, Lv2, Lv3] 陣列）：
//  split 分裂數、swarm 一次射出數、radius 半徑、aoe 範圍、heavy 重、gravity 重力倍率、launch 發射倍率
//  pierce 穿透次數、bouncy 高彈性、magnet 被暴擊釘吸引、floorBounce 觸底反彈、wind 洋流側推、multiChance 碰釘產生新彈珠機率
//  poison/burn/leech/gold/block：每碰 N 顆釘子觸發 1 次；freeze/weak/vuln：回合數；knockback 擊退格數
//  createBombs/createCrit/createGold/createRefresh 發射時新增特殊釘；convertBomb/convertCrit 每 N 次碰撞轉換一顆釘
//  restorePegs 恢復已消失的釘子；target 'last'/'lowest'；armorPierce 無視護甲；chain/chainAll 連鎖
//  execute 對殘血（<30%）敵人的傷害倍率；goldDmg/hpDmg/deckDmg/relicDmg 依沙錢/缺血/牌組/遺物加傷
//  firstPeg 第一顆釘額外傷害；fewPegs [≤N 顆, 倍率]；manyPegs [≥N 顆, 加傷]；critMul 暴擊倍率；critHeal；critSplit
//  stack 疊加；doubleHits 前 N 次碰撞算兩次；selfDmg 發射時自傷；oneShot 每場只能用一次；heal 結束時回血
//  goldFlat 結束時給沙錢；cleanse 解毒；thornsShot 本回合反傷；dodge 敵人下次攻擊落空機率；blockFlat 格擋
//  refund 用完放回最上面；discardPlus 多一次換彈；goldKill 擊殺給沙錢；alwaysCrit；bombInstant；refresh
export const ORBS = {
  // --- 基本 24 種 ---
  stone:     o('石子彈', 1, 2, 4, '#b8c4cf', {}, '最基本的彈珠'),
  bubble:    o('泡泡彈', 1, 1, 3, '#9fe8ff', { split: [2, 2, 3] }, '第一次碰撞時分裂（Lv3 分成三顆）'),
  urchin:    o('海膽彈', 1, 3, 5, '#a26bd6', {}, '單純的高傷害'),
  whirl:     o('漩渦彈', 2, 1, 3, '#4fd1c5', { aoe: 1 }, '傷害打到所有敵人'),
  anchor:    o('鐵錨彈', 1, 4, 8, '#7d8794', { heavy: 1 }, '很重，掉得很快'),
  torpedo:   o('魚雷彈', 2, 2, 5, '#ff8a3d', { pierce: [5, 7, 10] }, '前幾次碰撞直接穿過去'),
  venom:     o('毒刺彈', 1, 1, 3, '#7bd84a', { poison: [6, 5, 4] }, '每碰 N 顆釘子讓目標中毒 1 層'),
  frost:     o('冰晶彈', 2, 2, 4, '#b9f0ff', { freeze: [1, 1, 2] }, '讓目標冰凍，跳過行動'),
  spark:     o('電擊彈', 2, 2, 4, '#fde047', { chain: 1 }, '一半傷害連鎖到下一個敵人'),
  leech:     o('吸血彈', 2, 2, 4, '#e05666', { leech: [6, 5, 4] }, '每碰 N 顆釘子回復 1 HP'),
  renew:     o('刷新彈', 2, 1, 3, '#6dff9b', { refresh: 1 }, '這一發結束後刷新整個彈珠台'),
  crit:      o('暴擊彈', 3, 2, 3, '#ffd84a', { alwaysCrit: 1 }, '永遠以暴擊傷害計算'),
  blast:     o('爆裂河豚', 2, 2, 4, '#ff6b3d', { bombInstant: 1 }, '碰到炸彈立刻引爆'),
  gold:      o('黃金彈', 1, 1, 3, '#ffc93c', { gold: [4, 3, 3] }, '每碰 N 顆釘子得到 1 沙錢'),
  boomer:    o('回力貝', 2, 2, 4, '#f0a7ff', { floorBounce: [1, 1, 2] }, '掉到底部時彈回來'),
  big:       o('巨石彈', 2, 2, 4, '#9a8f7a', { radius: 14 }, '體積很大，容易碰到釘子'),
  swarm:     o('小魚群', 2, 1, 2, '#ffb347', { swarm: [3, 4, 4], radius: 5 }, '一次射出好幾顆小彈珠'),
  spring:    o('彈簧彈', 1, 2, 3, '#ff9ccb', { bouncy: 1 }, '超級有彈性'),
  magnet:    o('磁石彈', 3, 2, 5, '#d1d5db', { magnet: 1 }, '會被暴擊釘吸過去'),
  pierce:    o('穿甲彈', 2, 3, 5, '#94a3b8', { armorPierce: 1 }, '無視護甲與護盾'),
  sniper:    o('狙擊海螺', 2, 3, 6, '#c4a484', { target: 'last' }, '攻擊最後面的敵人'),
  wave:      o('疊浪彈', 3, 1, 2, '#3b82f6', { stack: [0.25, 0.3, 0.35] }, '每碰一顆釘子，後面的釘子傷害更高'),
  guard:     o('貝殼盾彈', 1, 1, 3, '#e7d3b0', { block: [2, 2, 1] }, '每碰 N 顆釘子得到 1 點格擋'),
  pearl:     o('珍珠彈', 3, 2, 8, '#fdf2ff', {}, '暴擊傷害特別高'),
  // --- 燃燒 ---
  ember:     o('火珊瑚彈', 1, 2, 4, '#ff7043', { burn: [5, 4, 3] }, '每碰 N 顆釘子讓目標燃燒 1 層'),
  lavawhirl: o('熔岩漩渦', 2, 1, 3, '#ff5722', { aoe: 1, burn: [6, 5, 4] }, '範圍傷害並讓所有敵人燃燒'),
  magma:     o('岩漿球', 2, 3, 6, '#e64a19', { burn: [4, 3, 3], heavy: 1 }, '又重又燙'),
  flare:     o('信號彈魚', 1, 2, 4, '#ffab40', { burn: [8, 6, 5], launch: 1.2 }, '發射得很快，會點燃目標'),
  inferno:   o('地獄火海膽', 3, 3, 6, '#d84315', { burn: [3, 3, 2], aoe: 1 }, '讓所有敵人大火燃燒'),
  // --- 虛弱／易傷 ---
  sponge:    o('軟爛海綿', 1, 2, 3, '#f9e79f', { weak: [1, 2, 2] }, '目標虛弱：攻擊力下降'),
  hammer:    o('破殼錘', 1, 3, 5, '#a1887f', { vuln: [1, 2, 2] }, '目標易傷：受到的傷害增加'),
  shatter:   o('碎甲魚雷', 2, 2, 5, '#90a4ae', { vuln: [2, 2, 3], pierce: [3, 4, 5] }, '穿透並讓目標易傷'),
  mud:       o('泥沙彈', 1, 1, 3, '#8d6e63', { weak: [1, 1, 2], aoe: 1 }, '讓所有敵人虛弱'),
  curse:     o('詛咒海螺', 3, 2, 5, '#6a1b9a', { weak: [2, 2, 3], vuln: [2, 2, 3] }, '同時虛弱與易傷'),
  // --- 中毒 ---
  fog:       o('毒霧泡泡', 2, 1, 2, '#8bc34a', { aoe: 1, poison: [7, 6, 5] }, '讓所有敵人中毒'),
  viperegg:  o('劇毒蛇蛋', 2, 2, 3, '#558b2f', { poison: [3, 3, 2] }, '大量中毒'),
  parasite:  o('寄生水蛭', 2, 1, 3, '#7cb342', { poison: [6, 5, 4], leech: [8, 7, 6] }, '中毒並吸血'),
  toxicink:  o('毒墨汁', 1, 2, 4, '#33691e', { poison: [5, 4, 4], split: [2, 2, 2] }, '分裂並讓目標中毒'),
  blight:    o('枯萎珊瑚', 3, 1, 3, '#827717', { poison: [2, 2, 1] }, '極大量中毒'),
  // --- 冰凍 ---
  glacier:   o('冰川漩渦', 2, 1, 3, '#80deea', { aoe: 1, freeze: [1, 1, 1] }, '冰凍所有敵人'),
  iceberg:   o('冰山巨石', 2, 3, 6, '#b2ebf2', { radius: 14, freeze: [1, 1, 2] }, '又大又冰'),
  snowjelly: o('雪花水母', 1, 1, 3, '#e0f7fa', { freeze: [1, 1, 1], gravity: 0.6 }, '飄得很慢，會冰凍目標'),
  permafrost:o('永凍彈', 3, 2, 4, '#4dd0e1', { freeze: [2, 2, 3], pierce: [3, 4, 5] }, '長時間冰凍'),
  // --- 製造特殊釘 ---
  powderkeg: o('火藥章魚', 1, 2, 4, '#ff8a65', { createBombs: [2, 3, 4] }, '發射時在台上放炸彈'),
  starlight: o('星光海星', 1, 2, 4, '#fff176', { createCrit: [2, 2, 3] }, '發射時多出暴擊釘'),
  luckycrab: o('招財寄居蟹', 1, 1, 3, '#ffd54f', { createGold: [3, 4, 5] }, '發射時多出沙錢釘'),
  tidebell:  o('潮汐鐘彈', 2, 2, 4, '#69f0ae', { createRefresh: [1, 1, 2] }, '發射時多出刷新釘'),
  fuse:      o('引信海膽', 2, 2, 4, '#ffb74d', { convertBomb: [6, 5, 4] }, '每碰 N 顆釘子，把一顆釘變成炸彈'),
  glitter:   o('金粉水母', 2, 2, 4, '#fff59d', { convertCrit: [7, 6, 5] }, '每碰 N 顆釘子，把一顆釘變成暴擊釘'),
  chainbomb: o('連環爆彈', 3, 2, 4, '#ff7043', { createBombs: [2, 2, 3], bombInstant: 1 }, '放炸彈並一碰就炸'),
  mender:    o('修補珊瑚', 1, 2, 3, '#a5d6a7', { restorePegs: [8, 12, 16] }, '恢復台上消失的釘子'),
  // --- 鎖定 ---
  hunter:    o('鯊鰭追獵彈', 2, 3, 5, '#78909c', { target: 'lowest' }, '攻擊血量最少的敵人'),
  backstab:  o('回馬槍', 1, 2, 4, '#a1887f', { target: 'last', pierce: [2, 3, 4] }, '攻擊最後面的敵人'),
  guillotine:o('斷頭海蛇', 2, 3, 5, '#5d4037', { execute: [2, 2.5, 3] }, '對殘血敵人造成倍數傷害'),
  surge:     o('浪湧彈', 1, 2, 4, '#4fc3f7', { knockback: [1, 1, 2] }, '把目標往後推'),
  tsunami:   o('海嘯彈', 3, 1, 3, '#0288d1', { aoe: 1, knockback: [1, 1, 1] }, '把所有敵人往後推'),
  harpoon:   o('魚叉', 2, 4, 6, '#b0bec5', { target: 'last', armorPierce: 1 }, '刺穿最後面的敵人'),
  // --- 成長型 ---
  fortune:   o('財神彈', 2, 2, 3, '#ffca28', { goldDmg: [20, 15, 10] }, '每有 N 沙錢，每顆釘傷害 +1'),
  despair:   o('背水珍珠', 2, 2, 4, '#ef5350', { hpDmg: [8, 6, 5] }, '每少 N 點 HP，每顆釘傷害 +1'),
  school:    o('群魚彈', 1, 1, 3, '#4dd0e1', { deckDmg: [4, 3, 2] }, '牌組每有 N 顆彈珠，每顆釘傷害 +1'),
  collector: o('收藏家彈', 2, 1, 3, '#ba68c8', { relicDmg: [3, 2, 2] }, '每有 N 個遺物，每顆釘傷害 +1'),
  wave2:     o('浪中浪', 3, 1, 2, '#1e88e5', { stack: [0.45, 0.5, 0.6] }, '疊加得更快'),
  vanguard:  o('先鋒彈', 1, 2, 4, '#90caf9', { firstPeg: [8, 12, 16] }, '第一顆釘額外傷害'),
  precision: o('精準珍珠', 2, 3, 6, '#f8bbd0', { fewPegs: [[6, 3], [6, 3.5], [7, 4]] }, '碰到的釘子很少時傷害倍增'),
  bumper:    o('碰碰車', 2, 2, 4, '#ce93d8', { manyPegs: [[20, 20], [18, 28], [16, 36]] }, '碰到很多釘子時額外加傷'),
  critcrab:  o('爆擊螃蟹', 2, 2, 5, '#ff5252', { critMul: [1.5, 1.7, 2] }, '暴擊時總傷害再乘倍數'),
  mendpearl: o('治癒珍珠', 1, 2, 4, '#f48fb1', { critHeal: [3, 4, 6] }, '暴擊時回血'),
  starburst: o('星爆彈', 3, 2, 5, '#ffee58', { critSplit: 1 }, '碰到暴擊釘會分裂'),
  // --- 物理 ---
  floaty:    o('浮游水母彈', 1, 2, 4, '#e1bee7', { gravity: 0.55 }, '飄得很慢'),
  flyfish:   o('飛魚彈', 1, 2, 4, '#81d4fa', { launch: 1.35 }, '發射得很快'),
  sand:      o('沙粒彈', 1, 3, 5, '#d7ccc8', { radius: 5 }, '很小，但很痛'),
  whale:     o('鯨鯊巨彈', 3, 2, 4, '#546e7a', { radius: 20 }, '巨大無比'),
  sardine:   o('沙丁魚群', 2, 1, 2, '#b0bec5', { swarm: [5, 6, 7], radius: 4 }, '一大群小魚'),
  roe:       o('魚卵炸裂', 2, 1, 2, '#ffab91', { split: [4, 4, 5] }, '分裂成很多顆'),
  balloon:   o('充氣河豚', 2, 2, 4, '#ffe082', { radius: 13, bouncy: 1 }, '又大又彈'),
  lodestar:  o('磁極魚雷', 3, 2, 5, '#cfd8dc', { magnet: 1, pierce: [3, 4, 5] }, '被暴擊釘吸引並穿透'),
  pogo:      o('跳跳魷魚', 2, 2, 4, '#f06292', { floorBounce: [3, 3, 4] }, '觸底反彈好幾次'),
  breeder:   o('繁殖海葵', 3, 1, 3, '#f48fb1', { multiChance: [0.08, 0.1, 0.13] }, '碰釘有機率多出一顆彈珠'),
  current:   o('洋流彈', 1, 2, 4, '#4fc3f7', { wind: [240, 240, 300] }, '會被洋流往射出方向推'),
  sunken:    o('沉船錨', 2, 4, 7, '#607d8b', { heavy: 1, pierce: [2, 3, 4] }, '沉重並穿透'),
  pinball:   o('彈珠王', 3, 2, 4, '#ffffff', { bouncy: 1, floorBounce: [1, 2, 2], launch: 1.15 }, '彈來彈去停不下來'),
  // --- 冒險型 ---
  bloodcoral:o('血珊瑚', 2, 5, 9, '#c62828', { selfDmg: [3, 2, 2] }, '發射時失去 HP，但非常痛'),
  depthcharge:o('深水炸彈', 2, 8, 14, '#37474f', { oneShot: 1, radius: 12 }, '每場戰鬥只能用一次'),
  firstaid:  o('急救海藻', 1, 1, 2, '#66bb6a', { oneShot: 1, heal: [15, 20, 25] }, '回血，每場只能用一次'),
  treasure:  o('藏寶圖', 1, 1, 2, '#ffd54f', { oneShot: 1, goldFlat: [20, 25, 30] }, '得到沙錢，每場只能用一次'),
  berserk:   o('狂暴鯊', 3, 4, 8, '#b71c1c', { selfDmg: [4, 4, 3], hpDmg: [6, 5, 4] }, '越受傷越強，發射時自傷'),
  // --- 防禦 ---
  turtle:    o('龜殼彈', 1, 1, 3, '#8d6e63', { block: [1.5, 1.2, 1] }, '大量格擋'),
  puffshield:o('刺河豚彈', 1, 2, 3, '#ffcc80', { thornsShot: [3, 4, 6] }, '本回合被攻擊時反傷'),
  mist:      o('迷霧墨魚', 2, 1, 3, '#9e9e9e', { dodge: [0.5, 0.6, 0.75] }, '敵人下一次攻擊可能落空'),
  cleanse:   o('淨化海水', 1, 2, 3, '#80deea', { cleanse: 1, heal: [3, 4, 5] }, '解除中毒並回血'),
  clamshell: o('蚌殼護盾', 2, 2, 3, '#fff8e1', { blockFlat: [8, 12, 16] }, '得到固定格擋'),
  // --- 功能 ---
  recycle:   o('回收貝', 2, 2, 4, '#a5d6a7', { refund: 1 }, '用完放回最上面，下一發還能用'),
  juggler:   o('雜耍海豹', 1, 2, 3, '#90a4ae', { discardPlus: 1 }, '這場戰鬥多一次換彈'),
  bounty:    o('賞金獵人', 1, 2, 4, '#ffd740', { goldKill: [5, 7, 10] }, '擊倒敵人得到沙錢'),
  twin:      o('雙子彈', 3, 2, 4, '#ce93d8', { doubleHits: [4, 6, 8] }, '前 N 次碰撞算兩次'),
  // --- 綜合 ---
  coralblade:o('珊瑚刀', 1, 3, 4, '#ff8a80', {}, '穩定的攻擊'),
  pearlstar: o('珍珠星', 2, 2, 6, '#fce4ec', { createCrit: [1, 1, 1] }, '暴擊很高，還會多出暴擊釘'),
  glowworm:  o('燈籠蟲', 1, 2, 4, '#fff59d', { createCrit: [1, 1, 2], launch: 1.1 }, '照亮暴擊釘'),
  lanternfish:o('燈籠魚彈', 2, 2, 4, '#ffee58', { createCrit: [1, 2, 2], magnet: 1 }, '製造並吸向暴擊釘'),
  kraken:    o('小海怪', 3, 3, 6, '#7b1fa2', { aoe: 1, split: [2, 2, 3] }, '分裂又範圍'),
  mantis:    o('螳螂蝦', 2, 5, 8, '#e91e63', { radius: 6, launch: 1.2 }, '小而致命的一拳'),
  squidink:  o('墨魚汁', 1, 2, 4, '#212121', { weak: [1, 1, 2], split: [2, 2, 2] }, '分裂並虛弱目標'),
  narwhal:   o('獨角鯨', 3, 3, 6, '#b3e5fc', { pierce: [8, 10, 14], armorPierce: 1 }, '大量穿透並無視護甲'),
  eelorb:    o('電鰻彈', 2, 2, 4, '#fff176', { chain: 1, vuln: [1, 1, 1] }, '連鎖並易傷'),
  thunder:   o('雷暴彈', 3, 2, 4, '#ffeb3b', { chainAll: 1 }, '一半傷害連鎖到所有其他敵人'),
  gem:       o('寶石彈', 2, 2, 4, '#80cbc4', { gold: [3, 2, 2], createGold: [1, 2, 2] }, '沙錢收入很好'),
  oyster:    o('生蠔彈', 1, 2, 4, '#eceff1', { leech: [5, 4, 4] }, '吸血'),
  coralheal: o('珊瑚療癒', 2, 1, 3, '#f48fb1', { heal: [4, 6, 8], leech: [8, 7, 6] }, '回血型'),
  reef:      o('礁石彈', 1, 3, 5, '#a1887f', { heavy: 1, radius: 11 }, '大又重'),
  swordfish: o('劍魚', 2, 3, 6, '#90a4ae', { launch: 1.4, pierce: [2, 3, 4] }, '高速穿刺'),
  urchinswarm:o('海膽群', 2, 1, 3, '#8e24aa', { swarm: [3, 4, 5], radius: 5, poison: [4, 4, 3] }, '一群有毒的小海膽'),
  blowfish:  o('河豚炸彈', 2, 2, 4, '#ffb300', { bombInstant: 1, createBombs: [1, 1, 2] }, '自己帶炸彈'),
  twinjelly: o('雙子水母', 1, 1, 3, '#f8bbd0', { split: [2, 2, 2], freeze: [1, 1, 1] }, '分裂並冰凍'),
  ironclam:  o('鐵蚌', 2, 2, 4, '#9e9e9e', { block: [2, 2, 1], armorPierce: 1 }, '攻防兼備'),
  moray:     o('鯙鰻', 2, 3, 5, '#827717', { target: 'lowest', poison: [6, 5, 4] }, '追殺殘血並下毒'),
  abysseye:  o('深淵之眼', 3, 2, 5, '#311b92', { vuln: [2, 3, 3], aoe: 1 }, '讓所有敵人易傷'),
  sunfish:   o('翻車魚', 1, 2, 3, '#cfd8dc', { radius: 16, gravity: 0.75 }, '又大又慢'),
  nautilus:  o('鸚鵡螺', 3, 2, 4, '#ffcc80', { stack: [0.3, 0.35, 0.4], floorBounce: [1, 1, 2] }, '疊加並反彈'),
  siren:     o('海妖之歌', 3, 1, 3, '#f06292', { aoe: 1, weak: [2, 2, 3], freeze: [1, 1, 1] }, '迷惑所有敵人'),
  plankton:  o('浮游生物', 1, 1, 2, '#c5e1a5', { swarm: [4, 5, 6], radius: 4, gravity: 0.7 }, '一群慢慢飄的小東西'),
  pentastar: o('五芒海星', 2, 1, 3, '#ffab40', { split: [5, 5, 6], radius: 6 }, '分裂成五顆'),
  maelstrom: o('大漩渦', 3, 2, 3, '#26c6da', { aoe: 1, knockback: [1, 1, 1], magnet: 1 }, '吸住所有東西'),
  goldfish:  o('金魚', 1, 2, 3, '#ffb74d', { gold: [5, 4, 3] }, '帶來好運'),
  barnacle:  o('藤壺', 1, 2, 4, '#bcaaa4', { restorePegs: [4, 6, 8], block: [3, 3, 2] }, '修補釘子並格擋'),
  geyser:    o('海底噴泉', 2, 2, 4, '#b3e5fc', { launch: 1.5, gravity: 1.2 }, '噴得又快又猛'),
  tidal:     o('潮汐彈', 2, 2, 4, '#4dd0e1', { heal: [2, 3, 4], knockback: [1, 1, 1] }, '推開敵人並回血'),
  comet:     o('彗星魚', 3, 3, 7, '#fffde7', { critSplit: 1, launch: 1.2 }, '高速，碰暴擊釘會分裂'),
  hermitorb: o('寄居蟹彈', 1, 2, 4, '#f29b4b', { blockFlat: [4, 6, 8], thornsShot: [1, 2, 3] }, '躲進殼裡'),
  pistol:    o('槍蝦', 2, 4, 6, '#ff7043', { fewPegs: [[4, 2.5], [5, 3], [5, 3.5]], launch: 1.3 }, '快準狠'),
  coralbomb: o('珊瑚炸藥', 2, 2, 4, '#ff8a80', { convertBomb: [8, 6, 5], burn: [8, 7, 6] }, '製造炸彈並點燃'),
  dragonet:  o('龍䲁', 3, 3, 6, '#ab47bc', { burn: [4, 3, 3], poison: [4, 3, 3] }, '同時燃燒與中毒'),
  seaangel:  o('海天使', 3, 2, 4, '#e1f5fe', { heal: [5, 7, 10], cleanse: 1, gravity: 0.65 }, '溫柔地飄落並治療'),
  icefang:   o('冰牙魚', 2, 3, 5, '#b3e5fc', { freeze: [1, 1, 1], execute: [1.5, 2, 2.5] }, '冰凍並斬殺'),
  cannon:    o('砲彈魚', 2, 5, 7, '#455a64', { heavy: 1, launch: 1.3 }, '直直衝下去'),
  ghostorb:  o('幽靈彈', 3, 2, 4, '#e0e0e0', { pierce: [99, 99, 99], gravity: 0.8 }, '穿過所有釘子（每顆只算一次）'),
  starcrown: o('星冠彈', 3, 2, 5, '#ffd740', { createCrit: [2, 3, 3], critMul: [1.3, 1.4, 1.5] }, '暴擊之王'),
  coinfall:  o('沙錢雨', 2, 1, 3, '#ffe57f', { swarm: [3, 4, 5], radius: 5, gold: [5, 4, 3] }, '一把沙錢灑下去'),
  medic:     o('醫生魚', 1, 1, 3, '#a5d6a7', { leech: [4, 4, 3] }, '幫你清潔傷口'),
  trident:   o('三叉戟', 3, 3, 6, '#80deea', { split: [3, 3, 3], pierce: [2, 3, 4] }, '分成三叉並穿透'),
  inkbomb:   o('墨汁炸彈', 2, 2, 4, '#424242', { createBombs: [1, 2, 2], weak: [1, 1, 2] }, '放炸彈並虛弱目標'),
  shellstorm:o('貝殼風暴', 3, 1, 3, '#ffe0b2', { swarm: [4, 5, 6], radius: 5, aoe: 1 }, '一陣打中所有敵人的貝殼'),
};

// ---------------- 遺物 ----------------
// 參數：數值類欄位會加總；布林類只要有一個就生效
const R = (name, rarity, desc, fx) => ({ name, rarity, desc, ...fx });
const relics = {
  // --- 釘子 ---
  starfish:   R('幸運海星', 1, '每個彈珠台多 1 顆暴擊釘', { crit: 1 }),
  twinstar:   R('雙子海星', 2, '每個彈珠台多 2 顆暴擊釘', { crit: 2 }),
  clam:       R('珍珠蚌', 1, '每個彈珠台多 1 顆刷新釘', { refresh: 1 }),
  octoink:    R('章魚火藥桶', 1, '每個彈珠台多 2 顆炸彈', { bombs: 2 }),
  dynamite:   R('海底雷管', 2, '每個彈珠台多 4 顆炸彈', { bombs: 4 }),
  stardust:   R('星砂', 1, '每個彈珠台多 2 顆沙錢釘', { goldPegs: 2 }),
  goldbeach:  R('黃金沙灘', 2, '每個彈珠台多 4 顆沙錢釘', { goldPegs: 4 }),
  rainbow:    R('彩虹珊瑚', 2, '多 1 顆暴擊釘與 1 顆刷新釘', { crit: 1, refresh: 1 }),
  noRocks:    R('珊瑚礁地基', 1, '彈珠台上不再出現大石頭', { noRocks: 1 }),
  softpegs:   R('軟珊瑚', 1, '耐久釘不會出現', { noDurable: 1 }),
  // --- 傷害 ---
  sharpscale: R('鋒利鱗', 3, '所有彈珠每顆釘傷害 +1', { pegBonus: 1 }),
  trident:    R('海神叉', 2, '暴擊時每顆釘傷害 +1', { critPegBonus: 1 }),
  scale:      R('金鱗片', 1, '有暴擊的那一發額外 +6 傷害', { critFlat: 6 }),
  bigscale:   R('巨龍鱗', 2, '有暴擊的那一發額外 +14 傷害', { critFlat: 14 }),
  eeltail:    R('電鰻尾', 2, '每場戰鬥的第一發傷害 ×2', { firstShotMul: 2 }),
  jellybell:  R('水母鈴', 2, '每第 3 發必定暴擊', { nthCrit: 3 }),
  echo:       R('回聲貝', 2, '一發碰到 15 顆以上，額外 +12 傷害', { hitsBonus: [[15, 12]] }),
  echo2:      R('迴音洞穴', 1, '一發碰到 10 顆以上，額外 +6 傷害', { hitsBonus: [[10, 6]] }),
  storm:      R('暴風眼', 2, '範圍攻擊的傷害 +4', { aoeBonus: 4 }),
  powder:     R('深海火藥', 1, '炸彈爆炸傷害 +15', { bombDmg: 15 }),
  demolition: R('爆破專家', 2, '炸彈爆炸傷害 +30', { bombDmg: 30 }),
  bubbleblessing: R('祝福泡泡', 1, '碰到刷新釘時這一發 +8 傷害', { refreshDmg: 8 }),
  coinpunch:  R('沙錢拳套', 1, '每碰到一顆沙錢釘 +3 傷害', { goldPegDmg: 3 }),
  gemcutter:  R('寶石切割刀', 2, '暴擊總傷害 +25%', { critMulAll: 0.25 }),
  luckyshell: R('幸運貝殼', 1, '每一發有 15% 機率變成暴擊', { critChance: 0.15 }),
  eliteBadge: R('獵人徽章', 1, '對精英的傷害 +25%', { eliteDmg: 0.25 }),
  dragonslayer:R('屠龍刀', 2, '對 Boss 的傷害 +25%', { bossDmg: 0.25 }),
  executioner:R('斬首鍘', 2, '對血量低於 30% 的敵人傷害 +50%', { executeBonus: 0.5 }),
  berserker:  R('狂戰士頭巾', 2, '自己 HP 低於 30% 時傷害 +50%', { lowHpDmg: 0.5 }),
  drum:       R('戰鼓', 2, '同一場戰鬥每多射一發，傷害 +1（最多 +10）', { drum: 1 }),
  opener:     R('開場禮炮', 1, '戰鬥開始時對所有敵人造成 10 傷害', { opener: 10 }),
  opener2:    R('雷霆開場', 2, '戰鬥開始時對所有敵人造成 25 傷害', { opener: 25 }),
  bigballs:   R('膨脹海綿', 1, '所有彈珠變大一點', { radiusPlus: 3 }),
  stackshell: R('疊浪貝', 2, '所有彈珠每碰一顆釘，後面的釘傷害 +0.1', { stackAll: 0.1 }),
  splitter:   R('分裂孢子', 2, '會分裂的彈珠多分裂 1 顆', { splitPlus: 1 }),
  schoolflag: R('魚群旗', 2, '魚群類彈珠多射 1 顆', { swarmPlus: 1 }),
  piercefin:  R('刺穿鰭', 1, '所有彈珠多穿透 2 次', { piercePlus: 2 }),
  armorbreak: R('破甲鉗', 2, '所有攻擊無視護甲', { armorIgnore: 1 }),
  sniperscope:R('狙擊鏡', 1, '攻擊最後面敵人的彈珠傷害 +5', { lastBonus: 5 }),
  firstpeg:   R('先發制人', 1, '每一發第一顆釘 +3 傷害', { firstPegAll: 3 }),
  fewhero:    R('一擊必殺', 2, '一發只碰 5 顆以下時傷害 ×2', { fewAll: [5, 2] }),
  doubledown: R('加倍下注', 3, '所有傷害 +20%', { dmgMul: 1.2 }),
  // --- 狀態 ---
  venomgland: R('毒腺', 2, '中毒每層多造成 1 傷害', { poisonBonus: 1 }),
  volcano:    R('火山岩', 2, '燃燒每層多造成 1 傷害', { burnBonus: 1 }),
  iceberg:    R('冰山碎片', 2, '冰凍多持續 1 回合', { freezeBonus: 1 }),
  battery:    R('雷魚電池', 2, '連鎖傷害從一半變成全額', { chainFull: 1 }),
  cracker:    R('破殼鉗', 1, '易傷效果更強（+25% 傷害）', { vulnMul: 0.25 }),
  softener:   R('軟化劑', 1, '虛弱效果更強（敵人攻擊再 -15%）', { weakMul: 0.15 }),
  ink:        R('墨汁囊', 2, '戰鬥開始時所有敵人冰凍 1 回合', { startFreeze: 1 }),
  toxicstart: R('毒霧瓶', 1, '戰鬥開始時所有敵人中毒 3 層', { startPoison: 3 }),
  firestart:  R('火種', 1, '戰鬥開始時所有敵人燃燒 2 層', { startBurn: 2 }),
  weakstart:  R('鬆軟海綿', 1, '戰鬥開始時所有敵人虛弱 2 回合', { startWeak: 2 }),
  vulnstart:  R('裂殼錐', 1, '戰鬥開始時所有敵人易傷 2 回合', { startVuln: 2 }),
  critpoison: R('毒牙', 1, '暴擊時目標額外中毒 2 層', { critPoison: 2 }),
  critburn:   R('火牙', 1, '暴擊時目標額外燃燒 2 層', { critBurn: 2 }),
  critvuln:   R('碎骨牙', 2, '暴擊時目標易傷 1 回合', { critVuln: 1 }),
  bombburn:   R('燃燒彈芯', 1, '炸彈爆炸時所有敵人燃燒 1 層', { bombBurn: 1 }),
  refreshice: R('冰潮', 2, '刷新彈珠台時所有敵人冰凍 1 回合', { refreshFreeze: 1 }),
  anemone:    R('海葵觸手', 2, '一發碰到 10 顆以上時目標中毒 2 層', { manyPoison: [10, 2] }),
  plague:     R('瘟疫水母', 3, '擊倒中毒的敵人時，毒會擴散到其他敵人', { poisonSpread: 1 }),
  wildfire:   R('野火', 3, '擊倒燃燒的敵人時，火會擴散到其他敵人', { burnSpread: 1 }),
  // --- 防禦 ---
  shell:      R('厚殼', 1, '最大 HP +15，並回復 15', { maxHp: 15, heal: 15 }),
  whaleheart: R('鯨魚心臟', 2, '最大 HP +30', { maxHp: 30, heal: 30 }),
  turtle:     R('海龜殼', 2, '每次受到的攻擊傷害 -1', { dmgReduce: 1 }),
  steelshell: R('鋼鐵殼', 3, '每次受到的攻擊傷害 -2', { dmgReduce: 2 }),
  scalearmor: R('鱗甲', 2, '每場戰鬥第一次受到的攻擊無效', { firstHitImmune: 1 }),
  amulet:     R('珊瑚護符', 1, '每回合開始得到 3 點格擋', { blockTurn: 3 }),
  fortress:   R('堡壘貝', 1, '戰鬥開始時得到 15 點格擋', { blockStart: 15 }),
  spikes:     R('刺甲', 1, '被攻擊時反傷 3', { thorns: 3 }),
  bigspikes:  R('海膽鎧甲', 2, '被攻擊時反傷 7', { thorns: 7 }),
  inkcloak:   R('墨汁斗篷', 1, '10% 機率閃避攻擊', { dodge: 0.1 }),
  ghostfin:   R('幽靈鰭', 3, '25% 機率閃避攻擊', { dodge: 0.25 }),
  bell:       R('潛水鐘', 3, '整趟冒險一次：被打倒時以 1 HP 存活', { bell: 1 }),
  antidote:   R('解毒海草', 1, '不會中毒', { poisonImmune: 1 }),
  lifespring: R('生命之泉', 2, '每回合開始回復 1 HP', { healTurn: 1 }),
  // --- 回復 ---
  sharktooth: R('鯊魚牙', 1, '擊倒敵人時回復 3 HP', { healKill: 3 }),
  regen:      R('海星再生', 1, '每場戰鬥結束回復 5 HP', { healEnd: 5 }),
  tide:       R('潮汐', 1, '每場戰鬥開始回復 6 HP', { healStart: 6 }),
  coral:      R('再生珊瑚', 1, '刷新彈珠台時回復 6 HP', { healRefresh: 6 }),
  healjelly:  R('治癒水母', 2, '每碰到一顆暴擊釘回復 1 HP', { healCrit: 1 }),
  boomheal:   R('爆炸療法', 1, '炸彈爆炸時回復 4 HP', { healBomb: 4 }),
  vampire:    R('吸血鬼牙', 2, '每一發每碰 15 顆釘子回復 1 HP', { leechAll: 15 }),
  campfire:   R('溫泉石', 1, '在營地休息時多回復 15 HP', { restBonus: 15 }),
  kelpmeal:   R('營養海藻', 1, '打倒精英時最大 HP +5', { eliteMaxHp: 5 }),
  // --- 經濟 ---
  compass:    R('寶藏羅盤', 1, '每場戰鬥勝利額外 +10 沙錢', { goldBattle: 10 }),
  sanddollar: R('金色沙錢', 1, '沙錢釘給的沙錢加倍', { goldPegMul: 2 }),
  greed:      R('貪婪寶箱', 2, '沙錢收入 +50%，但最大 HP -10', { goldMul: 1.5, maxHp: -10 }),
  chart:      R('深海航圖', 2, '商店價格 -25%', { shopDisc: 0.25 }),
  coupon:     R('折價券', 1, '商店價格 -15%', { shopDisc: 0.15 }),
  interest:   R('利息貝', 2, '每場戰鬥結束得到目前沙錢的 10%', { interest: 0.1 }),
  bountyseal: R('賞金令', 1, '擊倒敵人時 +4 沙錢', { goldKill: 4 }),
  goldhook:   R('黃金魚鉤', 1, '每碰到一顆暴擊釘 +1 沙錢', { goldCrit: 1 }),
  vault:      R('海底金庫', 1, '立刻得到 100 沙錢', { startGold: 100 }),
  // --- 冒險 ---
  gembag:     R('寶石袋', 2, '彈珠獎勵多一個選項', { extraCard: 1 }),
  mastersmith:R('珊瑚鐵匠的錘', 3, '新得到的彈珠直接是 Lv2', { orbStartLvl: 2 }),
  elitehunter:R('精英獵人', 2, '打倒精英時多一次遺物選擇', { eliteRelicPlus: 1 }),
  lantern:    R('燈籠魚', 2, '每場戰鬥可以多換 1 次彈珠', { discardBonus: 1 }),
  twinlantern:R('雙燈籠', 3, '每場戰鬥可以多換 3 次彈珠', { discardBonus: 3 }),
  hotpot:     R('營火鍋', 3, '在營地可以同時休息與升級', { restBoth: 1 }),
  // --- 物理 ---
  float:      R('浮力囊', 1, '彈珠下墜變慢（重力 -18%）', { gravity: 0.82 }),
  lead:       R('鉛墜', 1, '彈珠下墜變快（重力 +20%），傷害 +10%', { gravity: 1.2, dmgMul: 1.1 }),
  fin:        R('加速鰭', 1, '發射力道 +15%', { launch: 1.15 }),
  feather:    R('海鷗羽毛', 2, '瞄準線顯示到第二次碰撞', { preview: 2 }),
  telescope:  R('望遠鏡', 3, '瞄準線顯示到第三次碰撞', { preview: 3 }),
  net:        R('漁網', 2, '彈珠第一次掉到底部時會彈回來', { floorAll: 1 }),
  bignet:     R('彈力網', 3, '彈珠前兩次掉到底部時都會彈回來', { floorAll: 2 }),
  gravstone:  R('引力石', 3, '所有彈珠都會被暴擊釘輕輕吸引', { magnetAll: 1 }),
  bigwave:    R('巨浪', 2, '所有炸彈碰一次就爆炸', { bombInstant: 1 }),
  cloner:     R('分身海葵', 3, '所有彈珠碰釘有 3% 機率多出一顆彈珠', { multiAll: 0.03 }),
};

// --- 彈珠專精遺物（每種強化一顆彈珠）---
const SPEC = [
  ['stone', '石匠手套', { dmg: 2, crit: 2 }], ['bubble', '泡泡機', { split: 1, dmg: 1 }], ['urchin', '海膽長刺', { dmg: 3 }],
  ['whirl', '漩渦羅盤', { dmg: 2, crit: 2 }], ['anchor', '船長的錨鏈', { dmg: 3, crit: 4 }], ['torpedo', '魚雷艙', { pierce: 5 }],
  ['venom', '毒液瓶', { poison: -2 }], ['frost', '冰晶棒', { freeze: 1 }], ['spark', '導電線圈', { dmg: 2 }],
  ['leech', '水蛭罐', { leech: -2 }], ['renew', '潮汐鐘擺', { dmg: 2, crit: 2 }], ['crit', '暴擊徽章', { crit: 3 }],
  ['gold', '金沙漏斗', { gold: -1 }], ['big', '大石頭粉', { radius: 4, dmg: 1 }], ['swarm', '魚群哨子', { swarm: 2 }],
  ['spring', '彈簧墊', { dmg: 2, crit: 2 }], ['sniper', '狙擊海螺殼', { dmg: 3, crit: 4 }], ['wave', '浪花紋章', { stack: 0.1 }],
  ['guard', '貝殼甲片', { block: -1 }], ['pearl', '珍珠母貝', { crit: 5 }], ['ember', '火珊瑚燈芯', { burn: -2 }],
  ['hammer', '鐵匠槌柄', { dmg: 2, vuln: 1 }], ['fog', '毒霧罐', { poison: -2 }], ['glacier', '冰川之心', { dmg: 1, crit: 2 }],
  ['powderkeg', '火藥配方', { createBombs: 2 }], ['starlight', '星光瓶', { createCrit: 1 }], ['hunter', '鯊鰭磨刀石', { dmg: 3 }],
  ['guillotine', '斷頭台齒輪', { execute: 0.5 }], ['fortune', '財神帽', { dmg: 1, crit: 2 }], ['despair', '背水旗', { dmg: 2 }],
  ['vanguard', '先鋒號角', { firstPeg: 10 }], ['critcrab', '蟹鉗磨刀', { critMul: 0.3 }], ['sardine', '沙丁魚罐頭', { swarm: 2 }],
  ['roe', '魚卵袋', { split: 2 }], ['pogo', '跳跳鞋', { floorBounce: 2 }], ['bloodcoral', '血珊瑚冠', { selfDmg: -1, dmg: 2 }],
  ['depthcharge', '深水引信', { dmg: 4, crit: 6 }], ['turtle', '老龜殼', { block: -1 }], ['recycle', '回收網', { dmg: 2 }],
  ['kraken', '海怪觸手', { split: 1 }], ['narwhal', '獨角磨石', { dmg: 2, crit: 3 }], ['thunder', '雷雲瓶', { dmg: 2 }],
  ['ghostorb', '幽靈燈', { dmg: 2, crit: 2 }], ['trident', '三叉戟柄', { split: 1, dmg: 1 }], ['comet', '彗星尾巴', { dmg: 2, crit: 3 }],
  ['magma', '岩漿核心', { burn: -1, dmg: 1 }], ['shatter', '碎甲鑽頭', { pierce: 3, vuln: 1 }], ['mantis', '螳螂蝦拳套', { dmg: 3, crit: 3 }],
];
const SPEC_TEXT = {
  dmg: (v) => `傷害 +${v}`, crit: (v) => `暴擊 +${v}`, split: (v) => `分裂 +${v}`, swarm: (v) => `數量 +${v}`, pierce: (v) => `穿透 +${v}`,
  radius: () => '變得更大', poison: () => '中毒更頻繁', leech: () => '吸血更頻繁', gold: () => '沙錢更多', burn: () => '燃燒更頻繁',
  block: () => '格擋更多', freeze: (v) => `冰凍 +${v}`, vuln: (v) => `易傷 +${v}`, stack: () => '疊加更快', createBombs: (v) => `多放 ${v} 顆炸彈`,
  createCrit: (v) => `多 ${v} 顆暴擊釘`, execute: () => '斬殺倍率更高', firstPeg: (v) => `第一顆釘 +${v}`, critMul: () => '暴擊倍率更高',
  floorBounce: (v) => `多反彈 ${v} 次`, selfDmg: () => '自傷減少',
};
for (const [id, name, buff] of SPEC) {
  const parts = Object.entries(buff).map(([k, v]) => (SPEC_TEXT[k] ? SPEC_TEXT[k](v) : k));
  relics[`spec_${id}`] = R(name, 1, `「${ORBS[id].name}」${parts.join('、')}`, { orbBuff: { [id]: buff } });
}

// --- Boss 遺物（強大但有代價）---
Object.assign(relics, {
  rageheart:  R('暴怒之心', 3, '所有傷害 ×1.5，但最大 HP -20', { dmgMul: 1.5, maxHp: -20, boss: 1 }),
  greedmouth: R('貪婪之口', 3, '沙錢收入 ×2，但商店價格 ×1.5', { goldMul: 2, shopMul: 1.5, boss: 1 }),
  doomhead:   R('毀滅彈頭', 3, '炸彈數量 ×3，但沒有刷新釘', { bombMul: 3, noRefresh: 1, boss: 1 }),
  hourglass:  R('深海沙漏', 3, '每一發都是暴擊，但敵人 HP +30%', { critChance: 1, enemyHp: 1.3, boss: 1 }),
  vampcloak:  R('吸血鬼披風', 3, '每一發每碰 5 顆釘子回復 1 HP，但最大 HP -15', { leechAll: 5, maxHp: -15, boss: 1 }),
  giantgrip:  R('巨人之握', 3, '彈珠變得超大，但下墜變快', { radiusPlus: 7, gravity: 1.3, boss: 1 }),
  mirrorshell:R('鏡面殼', 3, '被攻擊時反傷 10，但不能格擋', { thorns: 10, noBlock: 1, boss: 1 }),
  abysspact:  R('深淵契約', 3, '每顆釘傷害 +2，但每發失去 2 HP', { pegBonus: 2, selfDmgShot: 2, boss: 1 }),
  starcrownr: R('星辰之冠', 3, '多 3 顆暴擊釘，但沒有刷新釘', { crit: 3, noRefresh: 1, boss: 1 }),
  scepter:    R('海神權杖', 3, '所有攻擊都變成範圍攻擊，但傷害 -35%', { allAoe: 1, dmgMul: 0.65, boss: 1 }),
  frostheart: R('冰霜之心', 3, '每一發都冰凍目標 1 回合，但傷害 -20%', { allFreeze: 1, dmgMul: 0.8, boss: 1 }),
  plaguecrown:R('劇毒王冠', 3, '戰鬥開始時所有敵人中毒 10 層，但最大 HP -10', { startPoison: 10, maxHp: -10, boss: 1 }),
  eternaltide:R('永恆潮汐', 3, '多 2 顆刷新釘、刷新時回 10 HP，但沒有炸彈', { refresh: 2, healRefresh: 10, noBombs: 1, boss: 1 }),
  stormcore:  R('磁暴核心', 3, '所有彈珠被暴擊釘強力吸引，發射力道 -10%', { magnetStrong: 1, launch: 0.9, boss: 1 }),
  goldenrule: R('黃金律', 3, '沙錢釘 ×3 且多 3 顆，但戰鬥勝利不再給沙錢', { goldPegMul: 3, noBattleGold: 1, goldPegs: 3, boss: 1 }),
  phoenix:    R('不死鳥羽', 3, '整趟冒險兩次被打倒時以 1 HP 存活，但最大 HP -10', { bell: 2, maxHp: -10, boss: 1 }),
  legion:     R('軍團旗', 3, '所有彈珠第一次碰撞時分裂成 2 顆，但每顆釘傷害 -1', { splitAll: 2, pegBonus: -1, boss: 1 }),
  chaosdice:  R('混沌骰子', 3, '每場戰鬥開始隨機獲得一個暫時遺物效果，傷害 +10%', { chaos: 1, dmgMul: 1.1, boss: 1 }),
  timewarp:   R('時間漩渦', 3, '敵人每 2 回合才前進 1 格，但敵人 HP +20%', { slowFoes: 1, enemyHp: 1.2, boss: 1 }),
  kingmaker:  R('王者之證', 3, '對 Boss 與精英傷害 +50%，但對一般敵人 -20%', { eliteDmg: 0.5, bossDmg: 0.5, normalDmg: -0.2, boss: 1 }),
  bloodmoon:  R('血月', 3, '自己 HP 越低傷害越高（最多 +100%），但不能在營地休息', { bloodMoon: 1, noRest: 1, boss: 1 }),
  treasureking:R('寶藏之王', 3, '每場戰鬥勝利 +40 沙錢，但商店價格 ×1.3', { goldBattle: 40, shopMul: 1.3, boss: 1 }),
});

// --- 更多普通／稀有遺物 ---
Object.assign(relics, {
  barnacles:  R('藤壺護甲', 1, '戰鬥開始時得到 8 點格擋', { blockStart: 8 }),
  sealion:    R('海獅哨子', 1, '每場戰鬥第一發額外 +10 傷害', { firstShotFlat: 10 }),
  kelpforest: R('海帶森林', 1, '最大 HP +8', { maxHp: 8, heal: 8 }),
  seashell:   R('海螺號角', 1, '每第 4 發傷害 +15', { nthFlat: [4, 15] }),
  conch:      R('法螺', 2, '每第 5 發傷害 ×2', { nthMul: [5, 2] }),
  driftwood:  R('漂流木', 1, '每場戰鬥勝利額外 +5 沙錢、回 2 HP', { goldBattle: 5, healEnd: 2 }),
  seagrass:   R('海草床', 1, '刷新彈珠台時得到 5 點格擋', { blockRefresh: 5 }),
  bubblewrap: R('氣泡膜', 1, '每回合開始得到 2 點格擋', { blockTurn: 2 }),
  coralarmor: R('珊瑚甲', 2, '每回合開始得到 5 點格擋', { blockTurn: 5 }),
  leechcharm: R('水蛭護符', 1, '每一發每碰 20 顆釘子回復 1 HP', { leechAll: 20 }),
  goldtooth:  R('金牙', 1, '擊倒敵人時 +2 沙錢與 1 HP', { goldKill: 2, healKill: 1 }),
  mapscroll:  R('藏寶卷軸', 1, '寶箱多一個遺物選項', { treasurePlus: 1 }),
  shopcard:   R('寄居蟹會員卡', 1, '移除彈珠的費用 -50%', { removeDisc: 0.5 }),
  whetstone:  R('磨刀石', 1, '升級彈珠的費用 -40%', { upgradeDisc: 0.4 }),
  luckycoin:  R('幸運金幣', 1, '事件中的壞結果機率減半', { lucky: 1 }),
  merbell:    R('人魚鈴鐺', 2, '人魚之淚釘出現機率加倍', { tearMul: 2 }),
  spikeball:  R('刺球', 1, '炸彈爆炸時額外對所有敵人造成 5 傷害', { bombAoe: 5 }),
  biglaunch:  R('彈射器', 2, '發射力道 +30%', { launch: 1.3 }),
  slowmo:     R('慢動作海流', 2, '重力 -30%', { gravity: 0.7 }),
  coralcrown: R('珊瑚王冠', 2, '暴擊時每顆釘傷害 +2', { critPegBonus: 2 }),
  squidbeak:  R('烏賊喙', 1, '對有中毒的敵人傷害 +20%', { poisonedDmg: 0.2 }),
  lavastone:  R('熔岩石', 1, '對燃燒中的敵人傷害 +20%', { burnedDmg: 0.2 }),
  icepick:    R('冰鎬', 1, '對冰凍中的敵人傷害 +30%', { frozenDmg: 0.3 }),
  crabclaw:   R('蟹鉗', 1, '對有護甲的敵人傷害 +3', { armoredBonus: 3 }),
  shieldbreaker:R('破盾錘', 1, '打護盾時傷害加倍', { shieldBreak: 2 }),
  tidepool:   R('潮池', 1, '多 1 顆刷新釘與 1 顆暴擊釘', { refresh: 1, crit: 1 }),
  minefield:  R('水雷陣', 2, '每個彈珠台多 3 顆炸彈，炸彈傷害 +5', { bombs: 3, bombDmg: 5 }),
  goldrush:   R('淘金熱', 2, '沙錢釘多 3 顆，每顆給的沙錢 +1', { goldPegs: 3, goldPegFlat: 1 }),
  pebblebag:  R('石頭袋', 1, '石子彈與巨石彈傷害 +1', { orbBuff: { stone: { dmg: 1 }, big: { dmg: 1 } } }),
  swiftfin:   R('迅捷鰭', 1, '每場戰鬥多 1 次換彈，發射力道 +5%', { discardBonus: 1, launch: 1.05 }),
  deepbreath: R('深呼吸', 1, '每場戰鬥開始解除中毒並回 3 HP', { cleanseStart: 1, healStart: 3 }),
  thickskin:  R('厚皮', 1, '受到的中毒傷害減半', { poisonHalf: 1 }),
  gambler:    R('賭徒骰子', 2, '每一發傷害隨機 ×0.5～×2', { gamble: 1 }),
  momentum:   R('慣性輪', 2, '彈珠在台上停留越久，傷害越高（每秒 +3）', { momentum: 3 }),
  ricochet:   R('跳彈', 1, '彈珠每撞一次牆壁 +2 傷害', { wallDmg: 2 }),
  ricochet2:  R('迴旋鏢翼', 2, '彈珠每撞一次牆壁 +5 傷害', { wallDmg: 5 }),
  rocklover:  R('岩石愛好者', 1, '彈珠每撞一次大石頭 +4 傷害', { rockDmg: 4 }),
  rockgarden: R('岩石花園', 1, '彈珠台多 2 顆大石頭，撞到石頭 +2 傷害', { moreRocks: 2, rockDmg: 2 }),
  pegrestorer:R('修補海葵', 1, '每一發結束時恢復 3 顆消失的釘子', { restoreShot: 3 }),
  critstorm:  R('暴擊風暴', 2, '刷新彈珠台時多出 2 顆暴擊釘', { refreshCrit: 2 }),
  bombfactory:R('炸彈工廠', 2, '刷新彈珠台時多出 2 顆炸彈', { refreshBombs: 2 }),
  goldfactory:R('鑄幣廠', 1, '刷新彈珠台時多出 2 顆沙錢釘', { refreshGold: 2 }),
  bubblebath: R('泡泡浴', 1, '刷新彈珠台時回 3 HP 並得到 3 格擋', { healRefresh: 3, blockRefresh: 3 }),
  fishscale:  R('魚鱗片', 1, '每兩顆釘額外 +1 傷害', { pegBonusHalf: 1 }),
  tidecaller: R('喚潮者', 2, '每場戰鬥第 3 發結束後刷新彈珠台', { refreshOn: 3 }),
  lastchance: R('最後的機會', 2, 'HP 低於 20% 時每回合得到 8 格擋', { lowHpBlock: 8 }),
  scavenger:  R('拾荒者', 1, '跳過彈珠獎勵時多拿 15 沙錢', { skipGold: 15 }),
  hoarder:    R('囤積狂', 2, '牌組每有 1 顆彈珠，最大 HP +1（戰鬥開始時計算）', { deckHp: 1 }),
  minimalist: R('極簡主義', 2, '牌組 6 顆以下時傷害 +30%', { minimal: [6, 0.3] }),
  relicpower: R('收藏癖', 2, '每有 1 個遺物，傷害 +1%', { relicPct: 0.01 }),
  ironwill:   R('鋼鐵意志', 1, '受到超過 10 點的攻擊時，傷害 -3', { bigHitReduce: [10, 3] }),
  shellshock: R('震撼彈殼', 1, '炸彈爆炸時所有敵人虛弱 1 回合', { bombWeak: 1 }),
  stunpearl:  R('暈眩珍珠', 2, '暴擊時 25% 機率冰凍目標', { critFreezeChance: 0.25 }),
  revenge:    R('復仇之鰭', 1, '受到攻擊後下一發 +8 傷害', { revenge: 8 }),
  pacifist:   R('和平主義', 1, '每場戰鬥勝利回 4 HP（沒換過彈的話再 +4）', { healEnd: 4, noDiscardHeal: 4 }),
  seaglass:   R('海玻璃', 1, '每碰到一顆耐久釘 +2 傷害', { durableDmg: 2 }),
  inkblot:    R('墨漬清潔劑', 1, '敵人的墨汁不會出現在台上', { inkImmune: 1 }),
  bombdefuse: R('拆彈鉗', 1, '敵人放的炸彈變成沙錢釘', { enemyBombToGold: 1 }),
  turtlespeed:R('龜速', 2, '所有敵人一開始往後退 1 格', { startPush: 1 }),
  frontline:  R('前線盾', 1, '貼身敵人的攻擊 -2', { meleeReduce: 2 }),
  sharkskin:  R('鯊魚皮', 2, '被貼身攻擊時反傷 5', { meleeThorns: 5 }),
  rangedguard:R('防箭網', 1, '遠程攻擊 -2', { rangedReduce: 2 }),
  pearlpouch: R('珍珠袋', 1, '暴擊釘碰到時這一發 +2 傷害', { critPegFlat: 2 }),
  urchinfence:R('海膽籬笆', 1, '戰鬥開始時所有敵人受到 3 點反傷狀態（被攻擊時反傷 +1）', { thorns: 1, opener: 3 }),
});
export const RELICS = relics;

// ---------------- 敵人 ----------------
// range 攻擊距離、speed 每回合前進格數、armor 每次受擊減傷、shieldGain 每回合加盾、thorns 反傷
// poisonHit/burnHit 攻擊附加狀態、heal 治療同伴、summon [怪, 每幾回合]、bombs/ink [數量, 每幾回合]
// explode 貼身自爆、static 不移動、enrage 每回合攻擊 +N、split 死亡時分裂成的怪
export const FOES = {
  urchin:    { name: '海膽兵',     hp: 26, atk: 4, color: '#8e5bd6', look: 'urchin', thorns: 1 },
  crab:      { name: '鐵甲蟹',     hp: 35, atk: 5, color: '#e8452c', look: 'crab', armor: 2 },
  jelly:     { name: '刺水母',     hp: 22, atk: 3, color: '#ff9ed8', look: 'jelly', range: 3, poisonHit: 1 },
  hermit:    { name: '寄居蟹',     hp: 32, atk: 4, color: '#f29b4b', look: 'hermit', shieldGain: 4 },
  puffling:  { name: '小刺豚',     hp: 19, atk: 3, color: '#e9d27a', look: 'puffer', speed: 2 },
  shrimp:    { name: '槍蝦',       hp: 18, atk: 6, color: '#ff7043', look: 'crab', range: 2 },
  slug:      { name: '海蛞蝓',     hp: 30, atk: 3, color: '#ba68c8', look: 'jelly', split: 'babyslug' },
  babyslug:  { name: '小海蛞蝓',   hp: 10, atk: 2, color: '#ce93d8', look: 'jelly' },
  lionfish:  { name: '獅子魚',     hp: 48, atk: 5, color: '#ff7043', look: 'lion', range: 2, poisonHit: 2 },
  stingray:  { name: '魟魚斥候',   hp: 45, atk: 6, color: '#6f7f99', look: 'ray', speed: 2 },
  seasnake:  { name: '海蛇',       hp: 42, atk: 5, color: '#4caf50', look: 'eel', range: 3 },
  bombpuff:  { name: '炸彈河豚',   hp: 32, atk: 14, color: '#ffb347', look: 'puffer', explode: true },
  healer:    { name: '治癒海葵',   hp: 48, atk: 3, color: '#ff7eb6', look: 'anemone', heal: 6, static: true, range: 5 },
  parrot:    { name: '鸚哥魚',     hp: 52, atk: 5, color: '#26a69a', look: 'lion', armor: 3 },
  firecoral: { name: '火珊瑚精',   hp: 40, atk: 4, color: '#ff5722', look: 'anemone', burnHit: 2, static: true, range: 4 },
  angler:    { name: '燈籠鮟鱇',   hp: 64, atk: 7, color: '#3d4a6b', look: 'angler', range: 3, ink: [4, 3] },
  gulper:    { name: '吞噬鰻',     hp: 77, atk: 9, color: '#2e3b55', look: 'eel', speed: 1 },
  abysscrab: { name: '深淵巨蟹',   hp: 88, atk: 8, color: '#5b2a86', look: 'crab', armor: 4 },
  ghostjelly:{ name: '幽靈水母',   hp: 54, atk: 6, color: '#c4b5fd', look: 'jelly', range: 4, poisonHit: 2, shieldGain: 5 },
  viper:     { name: '毒牙魚',     hp: 61, atk: 7, color: '#14532d', look: 'lion', range: 2, poisonHit: 3, speed: 2 },
  isopod:    { name: '大王具足蟲', hp: 90, atk: 6, color: '#78909c', look: 'crab', armor: 5, enrage: 1 },
  lavacrab:  { name: '熔岩蟹',     hp: 105, atk: 10, color: '#ff3d00', look: 'crab', armor: 3, burnHit: 2, thorns: 2 },
  crystalfish:{ name: '晶石魚',    hp: 85, atk: 8, color: '#80deea', look: 'ray', shieldGain: 10, speed: 2 },
  magneel:   { name: '磁暴鰻',     hp: 95, atk: 9, color: '#ffee58', look: 'eel', range: 3, bombs: [2, 2] },
  ammonite:  { name: '古代菊石',   hp: 120, atk: 8, color: '#a1887f', look: 'hermit', armor: 6, static: true, range: 5 },
  tubeworm:  { name: '熱泉蠕蟲',   hp: 80, atk: 7, color: '#ef5350', look: 'anemone', heal: 10, summon: ['babyslug', 3], static: true, range: 5 },
  trenchmaw: { name: '海溝巨口',   hp: 115, atk: 13, color: '#263238', look: 'angler', speed: 2, enrage: 1 },
  twineel:   { name: '雙頭鰻',     hp: 100, atk: 6, color: '#2f855a', look: 'eel', range: 3, elite: true, summon: ['puffling', 3] },
  crabgeneral:{ name: '蟹將軍',    hp: 120, atk: 7, color: '#c62828', look: 'crab', elite: true, armor: 3, shieldGain: 3 },
  sharkcap:  { name: '鯊魚隊長',   hp: 155, atk: 11, color: '#64748b', look: 'shark', elite: true, armor: 2, speed: 1 },
  coralwitch:{ name: '珊瑚女巫',   hp: 140, atk: 8, color: '#ec407a', look: 'anemone', elite: true, heal: 10, ink: [4, 2], static: true, range: 5, burnHit: 2 },
  twinocto:  { name: '雙生章魚',   hp: 195, atk: 10, color: '#9333ea', look: 'octo', elite: true, range: 3, ink: [5, 2], heal: 8 },
  abyssknight:{ name: '深淵騎士',  hp: 220, atk: 12, color: '#311b92', look: 'shark', elite: true, armor: 5, enrage: 1 },
  magmalord: { name: '熔岩王蟹',   hp: 280, atk: 14, color: '#bf360c', look: 'crab', elite: true, armor: 5, burnHit: 3, thorns: 3 },
  crystalguard:{ name: '晶體守衛', hp: 260, atk: 12, color: '#4dd0e1', look: 'ray', elite: true, shieldGain: 15, summon: ['crystalfish', 4] },
  hermitking:{ name: '寄居蟹王',   hp: 210, atk: 6, color: '#ea580c', look: 'hermit', boss: true, armor: 1, shieldGain: 4, summon: ['crab', 4], static: true, range: 5 },
  eelking:   { name: '雷霆電鰻王', hp: 310, atk: 8, color: '#facc15', look: 'eel', boss: true, range: 5, bombs: [2, 2], summon: ['seasnake', 4], static: true },
  squidking: { name: '深淵大王烏賊', hp: 440, atk: 10, color: '#e2559a', look: 'squid', boss: true, range: 5, ink: [6, 2], summon: ['ghostjelly', 3], static: true, poisonHit: 2 },
  seadragon: { name: '古代海龍',   hp: 620, atk: 12, color: '#00897b', look: 'squid', boss: true, range: 5, ink: [5, 3], bombs: [3, 3], summon: ['lavacrab', 4], static: true, burnHit: 3, enrage: 1 },
};

export const ACTS = [
  {
    name: '第一章・淺海', bg: ['#1b6c8f', '#0c3a57'],
    battles: [
      [['urchin', 3], ['urchin', 5]], [['crab', 3], ['jelly', 5]], [['puffling', 4], ['puffling', 5], ['jelly', 5]],
      [['hermit', 3], ['urchin', 5]], [['crab', 4], ['puffling', 5], ['urchin', 5]], [['shrimp', 3], ['slug', 5]],
      [['slug', 3], ['shrimp', 5], ['puffling', 4]],
    ],
    elites: [[['twineel', 4]], [['crabgeneral', 4], ['urchin', 5]]],
    boss: [['hermitking', 4]],
  },
  {
    name: '第二章・珊瑚礁', bg: ['#b5487a', '#3b1d4a'],
    battles: [
      [['lionfish', 3], ['stingray', 5]], [['seasnake', 4], ['bombpuff', 5]], [['healer', 5], ['stingray', 3], ['lionfish', 4]],
      [['bombpuff', 3], ['bombpuff', 5], ['seasnake', 4]], [['stingray', 2], ['healer', 5], ['crab', 3]],
      [['parrot', 3], ['firecoral', 5]], [['firecoral', 4], ['parrot', 3], ['bombpuff', 5]],
    ],
    elites: [[['sharkcap', 4]], [['twineel', 3], ['healer', 5]], [['coralwitch', 5], ['parrot', 3]]],
    boss: [['eelking', 4]],
  },
  {
    name: '第三章・深淵', bg: ['#1e1b4b', '#05050f'],
    battles: [
      [['angler', 4], ['gulper', 5]], [['abysscrab', 3], ['ghostjelly', 5]], [['viper', 3], ['viper', 5], ['angler', 4]],
      [['ghostjelly', 4], ['gulper', 3], ['healer', 5]], [['abysscrab', 4], ['viper', 5]], [['isopod', 3], ['angler', 5]],
      [['isopod', 4], ['ghostjelly', 5], ['viper', 3]],
    ],
    elites: [[['twinocto', 4]], [['sharkcap', 3], ['angler', 5]], [['abyssknight', 4]]],
    boss: [['squidking', 4]],
  },
  {
    name: '第四章・海溝核心', bg: ['#4a0e0e', '#120404'],
    battles: [
      [['lavacrab', 3], ['magneel', 5]], [['crystalfish', 3], ['crystalfish', 4], ['ammonite', 5]], [['tubeworm', 5], ['trenchmaw', 3]],
      [['magneel', 4], ['lavacrab', 3], ['crystalfish', 5]], [['ammonite', 5], ['trenchmaw', 4]], [['tubeworm', 5], ['lavacrab', 2], ['magneel', 4]],
    ],
    elites: [[['magmalord', 4]], [['crystalguard', 4], ['crystalfish', 5]]],
    boss: [['seadragon', 4]],
  },
];

// ---------------- 事件 ----------------
export const EVENTS = [
  { title: '沉船殘骸', text: '海底躺著一艘古老的沉船，船艙裡好像有東西在發光。', options: [
    { label: '鑽進船艙搜索', hint: '+45 沙錢，50% 機會被砸到 -8 HP', run: (c) => { c.run.gold += 45; if (c.bad(0.5)) { c.hurt(8); return '找到一袋沙錢，但被木頭砸到了。'; } return '找到一袋沙錢！'; } },
    { label: '在外面看看就好', hint: '+15 沙錢', run: (c) => { c.run.gold += 15; return '撿到一些散落的沙錢。'; } } ] },
  { title: '神秘泉水', text: '岩縫裡湧出閃閃發光的泉水。', options: [
    { label: '喝下去', hint: '最大 HP +8', run: (c) => { c.run.maxHp += 8; c.run.hp += 8; return '你感覺身體更強壯了。'; } },
    { label: '泡一下', hint: '回復 25 HP', run: (c) => { c.heal(25); return '傷口慢慢癒合了。'; } } ] },
  { title: '海巫的交易', text: '海巫拿出一個小盒子：「用一點生命，換一件寶物。」', options: [
    { label: '交易', hint: '-15 HP，得到一個隨機遺物', run: (c) => { c.hurt(15); const r = c.giveRelic(); return r ? `得到了「${r}」！` : '盒子是空的……'; } },
    { label: '婉拒', hint: '什麼都不會發生', run: () => '海巫聳聳肩，消失在黑暗中。' } ] },
  { title: '迷路的小丑魚', text: '一條小丑魚找不到回家的路。', options: [
    { label: '花 20 沙錢買食物給牠', hint: '-20 沙錢，牠可能會回報你', need: (c) => c.run.gold >= 20, run: (c) => { c.run.gold -= 20; if (!c.bad(0.5)) { const r = c.giveRelic(1); return r ? `小丑魚帶回了「${r}」送你！` : '小丑魚開心地游走了。'; } return '小丑魚開心地游走了。'; } },
    { label: '帶牠回家', hint: '升級一顆隨機彈珠', run: (c) => { const o = c.upgradeRandom(); return o ? `牠的家人教你改良了「${o}」！` : '牠的家人向你道謝。'; } } ] },
  { title: '寶石礁', text: '礁石裡嵌著發光的寶石。', options: [
    { label: '用力挖', hint: '升級一顆隨機彈珠，-6 HP', run: (c) => { c.hurt(6); const o = c.upgradeRandom(); return o ? `用寶石強化了「${o}」。` : '什麼都沒挖到。'; } },
    { label: '撿地上的碎片', hint: '+25 沙錢', run: (c) => { c.run.gold += 25; return '收集了一些碎寶石換成沙錢。'; } } ] },
  { title: '海流漩渦', text: '一個巨大的漩渦把你的彈珠袋捲了進去。', options: [
    { label: '放手', hint: '移除一顆隨機彈珠', run: (c) => { const o = c.removeRandom(); return o ? `「${o}」被漩渦捲走了。` : '彈珠袋沒事。'; } },
    { label: '抓緊', hint: '複製一顆隨機彈珠，-10 HP', run: (c) => { c.hurt(10); return `漩渦把「${c.duplicateRandom()}」變成了兩顆！`; } } ] },
  { title: '海龜長老', text: '一隻很老很老的海龜慢慢游過來。', options: [
    { label: '聆聽牠的故事', hint: '升級一顆隨機彈珠', run: (c) => { const o = c.upgradeRandom(); return o ? `你學到了怎麼用「${o}」。` : '真是個好故事。'; } },
    { label: '請求祝福', hint: '回復全部 HP，-25 沙錢', need: (c) => c.run.gold >= 25, run: (c) => { c.run.gold -= 25; c.heal(999); return '一股溫暖的力量包圍了你。'; } } ] },
  { title: '賭博章魚', text: '章魚用八隻手洗著貝殼：「猜猜珍珠在哪一個底下？」', options: [
    { label: '下注 30 沙錢', hint: '50% 贏回 75 沙錢', need: (c) => c.run.gold >= 30, run: (c) => { c.run.gold -= 30; if (!c.bad(0.5)) { c.run.gold += 75; return '猜中了！'; } return '猜錯了……'; } },
    { label: '走開', hint: '什麼都不會發生', run: () => '章魚失望地繼續洗貝殼。' } ] },
  { title: '人魚之歌', text: '遠方傳來美妙的歌聲。', options: [
    { label: '循著歌聲游過去', hint: '回復 12 HP，極低機率得到人魚之淚', run: (c) => { c.heal(12); if (Math.random() < 0.06) { c.run.tears += 1; return '歌聲的盡頭留下了一顆人魚之淚！'; } return '歌聲讓你精神一振。'; } },
    { label: '摀住耳朵', hint: '+10 沙錢', run: (c) => { c.run.gold += 10; return '你在路上撿到幾枚沙錢。'; } } ] },
  { title: '珊瑚鐵匠', text: '寄居蟹在珊瑚爐邊打鐵：「要不要改造你的彈珠？」', options: [
    { label: '用 HP 付款', hint: '-14 HP，升級兩顆隨機彈珠', run: (c) => { c.hurt(14); const a = [c.upgradeRandom(), c.upgradeRandom()].filter(Boolean); return a.length ? `改造了「${a.join('」「')}」。` : '沒有可以升級的彈珠了。'; } },
    { label: '用沙錢付款', hint: '-40 沙錢，升級一顆隨機彈珠', need: (c) => c.run.gold >= 40, run: (c) => { c.run.gold -= 40; const o = c.upgradeRandom(); return o ? `改造了「${o}」。` : '沒有可以升級的彈珠了。'; } } ] },
  { title: '被困的海馬', text: '一隻海馬被漁網纏住了。', options: [
    { label: '救牠', hint: '-5 HP，得到一顆稀有彈珠', run: (c) => { c.hurt(5); return `海馬送你一顆「${c.giveOrb(2)}」。`; } },
    { label: '把漁網拿走', hint: '得到遺物「漁網」', run: (c) => { if (!c.run.relics.includes('net')) { c.addRelic('net'); return '得到了「漁網」！'; } c.run.gold += 20; return '你已經有漁網了，把多的賣了 20 沙錢。'; } } ] },
  { title: '海底拍賣會', text: '一群寄居蟹正在拍賣稀奇古怪的東西。', options: [
    { label: '出價 60 沙錢', hint: '得到一個稀有遺物', need: (c) => c.run.gold >= 60, run: (c) => { c.run.gold -= 60; const r = c.giveRelic(2); return r ? `標到了「${r}」！` : '拍賣品已經被買走了。'; } },
    { label: '偷偷溜走', hint: '+10 沙錢', run: (c) => { c.run.gold += 10; return '你在角落撿到幾枚沙錢。'; } } ] },
  { title: '受傷的鯨魚', text: '一頭巨大的鯨魚擱淺在海底，看起來很痛苦。', options: [
    { label: '幫牠拔出漁鉤', hint: '-10 HP，最大 HP +12', run: (c) => { c.hurt(10); c.run.maxHp += 12; c.run.hp += 12; return '鯨魚用溫柔的歌聲感謝你。'; } },
    { label: '拿走牠身邊的寶物', hint: '+50 沙錢，最大 HP -5', run: (c) => { c.run.gold += 50; c.run.maxHp = Math.max(10, c.run.maxHp - 5); c.run.hp = Math.min(c.run.hp, c.run.maxHp); return '你拿走了沙錢，但心裡有點過意不去。'; } } ] },
  { title: '海葵花園', text: '一片會發光的海葵花園輕輕搖曳。', options: [
    { label: '躺在海葵上休息', hint: '回復 30% HP', run: (c) => { c.heal(Math.floor(c.run.maxHp * 0.3)); return '你睡了一個好覺。'; } },
    { label: '摘一朵帶走', hint: '得到「刷新彈」', run: (c) => { c.run.deck.push({ id: 'renew', lvl: 1 }); return '得到了「刷新彈」。'; } } ] },
  { title: '神秘雕像', text: '一座長滿珊瑚的雕像，手裡捧著一顆珍珠。', options: [
    { label: '拿走珍珠', hint: '得到「珍珠彈」，30% 機會觸發詛咒 -12 HP', run: (c) => { c.run.deck.push({ id: 'pearl', lvl: 1 }); if (c.bad(0.3)) { c.hurt(12); return '你拿到了珍珠彈，但雕像的眼睛亮了起來……'; } return '你拿到了珍珠彈！'; } },
    { label: '向雕像祈禱', hint: '升級一顆隨機彈珠', run: (c) => { const o = c.upgradeRandom(); return o ? `「${o}」發出了光芒。` : '雕像靜靜地看著你。'; } } ] },
  { title: '漂流瓶', text: '一個漂流瓶卡在礁石之間，裡面有一張紙。', options: [
    { label: '打開來看', hint: '隨機：沙錢、遺物或彈珠', run: (c) => { const r = Math.random(); if (r < 0.4) { c.run.gold += 35; return '是一張藏寶圖！你找到了 35 沙錢。'; } if (r < 0.7) return `是一封信，附上了一顆「${c.giveOrb(1)}」。`; const n = c.giveRelic(1); return n ? `瓶子裡藏著「${n}」！` : '只是一張白紙。'; } },
    { label: '放回海裡', hint: '回復 8 HP', run: (c) => { c.heal(8); return '你覺得做了一件浪漫的事。'; } } ] },
  { title: '熱泉', text: '海底冒出熱騰騰的泉水。', options: [
    { label: '把彈珠放進去淬鍊', hint: '-8 HP，升級一顆隨機彈珠', run: (c) => { c.hurt(8); const o = c.upgradeRandom(); return o ? `「${o}」被淬鍊得更強了。` : '什麼都沒發生。'; } },
    { label: '泡溫泉', hint: '回復 20 HP', run: (c) => { c.heal(20); return '好舒服～'; } } ] },
  { title: '海盜船長的鬼魂', text: '一個透明的海盜鬼魂攔住你：「交出買路財！」', options: [
    { label: '付 35 沙錢', hint: '安全通過', need: (c) => c.run.gold >= 35, run: (c) => { c.run.gold -= 35; return '鬼魂數了數沙錢，讓你通過了。'; } },
    { label: '跟他決鬥', hint: '50%：得到遺物；50%：-18 HP', run: (c) => { if (c.bad(0.5)) { c.hurt(18); return '你被鬼魂的彎刀劃傷了。'; } const r = c.giveRelic(1); return r ? `你贏了！鬼魂留下了「${r}」。` : '你贏了！'; } } ] },
  { title: '彈珠工坊', text: '一隻章魚在工坊裡同時打磨八顆彈珠。', options: [
    { label: '請牠幫忙', hint: '-30 沙錢，升級兩顆隨機彈珠', need: (c) => c.run.gold >= 30, run: (c) => { c.run.gold -= 30; const a = [c.upgradeRandom(), c.upgradeRandom()].filter(Boolean); return a.length ? `「${a.join('」「')}」變得閃閃發亮。` : '牠說你的彈珠已經完美了。'; } },
    { label: '請牠回收', hint: '移除一顆隨機彈珠，+20 沙錢', run: (c) => { const o = c.removeRandom(); c.run.gold += 20; return o ? `回收了「${o}」，拿到 20 沙錢。` : '牠給了你 20 沙錢。'; } } ] },
  { title: '鏡子洞穴', text: '洞穴牆上的鏡子映出了你的彈珠……好像多了一顆？', options: [
    { label: '伸手去拿', hint: '複製一顆隨機彈珠', run: (c) => `你拿到了第二顆「${c.duplicateRandom()}」！` },
    { label: '打破鏡子', hint: '+30 沙錢，-6 HP', run: (c) => { c.run.gold += 30; c.hurt(6); return '鏡子碎片原來是值錢的玻璃。'; } } ] },
  { title: '海神的試煉', text: '一道光柱從海面照下：「證明你的勇氣。」', options: [
    { label: '接受試煉', hint: '-20 HP，得到一個傳說遺物', run: (c) => { c.hurt(20); const r = c.giveRelic(3); return r ? `你通過了試煉，得到「${r}」！` : '光柱消失了。'; } },
    { label: '低頭離開', hint: '回復 10 HP', run: (c) => { c.heal(10); return '你謙卑地離開了。'; } } ] },
];

export const NODE = {
  battle:   { label: '戰鬥', glyph: '⚔', color: '#94a3b8' },
  elite:    { label: '精英', glyph: '☠', color: '#f87171' },
  event:    { label: '事件', glyph: '?', color: '#a78bfa' },
  shop:     { label: '商店', glyph: '$', color: '#fde047' },
  treasure: { label: '寶箱', glyph: '◆', color: '#fbbf24' },
  rest:     { label: '營地', glyph: '♨', color: '#4ade80' },
  boss:     { label: 'Boss', glyph: '♛', color: '#fb7185' },
};

export const COUNTS = { orbs: Object.keys(ORBS).length, relics: Object.keys(RELICS).length, foes: Object.keys(FOES).length, events: EVENTS.length, acts: ACTS.length };
