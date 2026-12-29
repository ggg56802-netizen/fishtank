// 版本號：每次更新都要改，用來提醒玩家重新整理
export const VERSION = '2026.12.29-13';

// 遊戲世界使用固定的邏輯座標，Canvas 再依視窗大小等比縮放
export const WORLD = { W: 1200, H: 700, SURFACE: 40, SAND: 640 };

export const MAX_FISH = 36;
export const MAX_ALGAE = 45;
export const MAX_DROPS = 40;
export const MAX_FOOD = 60;
export const MAX_DECOR = 24;

// 魚種：cost 用金幣購買；coin 為每次產出的基礎金幣；interval 為產出間隔（秒）
export const SPECIES = {
  guppy:  { name: '孔雀魚',   cost: 30,  coin: 2,  interval: 14, size: 24, speed: 70, body: '#ffb347', fin: '#ff6b6b', school: true },
  neon:   { name: '霓虹燈魚', cost: 50,  coin: 3,  interval: 15, size: 20, speed: 85, body: '#4fd1ff', fin: '#ff4d6d', school: true },
  clown:  { name: '小丑魚',   cost: 120, coin: 6,  interval: 17, size: 30, speed: 60, body: '#ff7a2f', fin: '#ffffff', school: false },
  angel:  { name: '神仙魚',   cost: 200, coin: 10, interval: 19, size: 36, speed: 45, body: '#f3f0c8', fin: '#2d3a4a', school: false, tall: true },
  puffer: { name: '河豚',     cost: 350, coin: 16, interval: 22, size: 32, speed: 38, body: '#e9d27a', fin: '#b38b2e', school: false, round: true },
  koi:    { name: '錦鯉',     cost: 600, coin: 28, interval: 25, size: 42, speed: 42, body: '#ffffff', fin: '#ff3b30', school: false, long: true },
  betta:  { name: '鬥魚',     cost: 160, coin: 8,  interval: 18, size: 28, speed: 50, body: '#c2185b', fin: '#7b1fa2', school: false, shape: 'betta', desc: '長長的大尾鰭' },
  tang:   { name: '藍倒吊',   cost: 240, coin: 11, interval: 19, size: 32, speed: 62, body: '#1e63d6', fin: '#ffd21f', school: true,  shape: 'tang', desc: '喜歡結伴同游' },
  shark:  { name: '小鯊魚',   cost: 950, coin: 40, interval: 26, size: 48, speed: 58, body: '#8a9bb0', fin: '#5f7085', school: false, shape: 'shark', desc: '水族箱的明星，偶爾掉海晶石', big: true },

  // ---- 其他海洋生物（group: 'sea'）----
  // move：swim 一般游動、drift 漂浮、hover 慢慢懸停、crawl 沙地爬行、glass 在玻璃上爬
  jelly:    { group: 'sea', name: '水母',     cost: 180, coin: 7,  interval: 18, size: 26, speed: 22, body: '#ff9ed8', fin: '#ffd6f0', move: 'drift', shape: 'jelly', desc: '慢慢漂浮，夜晚會發光' },
  seahorse: { group: 'sea', name: '海馬',     cost: 260, coin: 12, interval: 20, size: 30, speed: 20, body: '#ffb020', fin: '#ffe08a', move: 'hover', shape: 'seahorse', desc: '在水中慢慢懸停' },
  crab:     { group: 'sea', name: '螃蟹',     cost: 90,  coin: 4,  interval: 16, size: 22, speed: 40, body: '#e8452c', fin: '#ff8a65', move: 'crawl', shape: 'crab', desc: '在沙地橫著走，會撿沉底的飼料' },
  starfish: { group: 'sea', name: '海星',     cost: 70,  coin: 3,  interval: 15, size: 22, speed: 8,  body: '#ff8c42', fin: '#ffd29a', move: 'crawl', shape: 'starfish', desc: '幾乎不動，很好養' },
  shrimp:   { group: 'sea', name: '清潔蝦',   cost: 110, coin: 4,  interval: 17, size: 22, speed: 46, body: '#ff5252', fin: '#ffffff', move: 'crawl', shape: 'shrimp', desc: '專吃沉底殘餌，水不容易髒', helper: 'food' },
  snail:    { group: 'sea', name: '蝸牛',     cost: 85,  coin: 2,  interval: 18, size: 18, speed: 14, body: '#c9a27e', fin: '#8d5a3b', move: 'glass', shape: 'snail', desc: '爬在玻璃上幫忙吃水藻', helper: 'algae' },
  octopus:  { group: 'sea', name: '章魚',     cost: 480, coin: 22, interval: 23, size: 30, speed: 34, body: '#a05cd6', fin: '#d7a6ff', move: 'crawl', shape: 'octopus', desc: '會慢慢變換身體顏色' },
  ray:      { group: 'sea', name: '魟魚',     cost: 520, coin: 24, interval: 24, size: 40, speed: 40, body: '#6f7f99', fin: '#e8eef6', move: 'swim', shape: 'ray', desc: '像在水裡飛翔，偶爾採集到海晶石', big: true },
  turtle:   { group: 'sea', name: '海龜',     cost: 750, coin: 32, interval: 25, size: 40, speed: 34, body: '#5aa66b', fin: '#8a6a3c', move: 'swim', shape: 'turtle', desc: '慢慢划水，偶爾採集到海晶石', big: true },
};

export const STAGE_NAMES = ['幼魚', '成魚', '稀有變異'];
export const STAGE_SCALE = [0.72, 1, 1.15];

// 裝飾：金幣購買，增加魚的心情上限
export const DECOR = {
  kelp:      { name: '海帶水草', cost: 40,  mood: 2 },
  fern:      { name: '鹿角蕨',   cost: 60,  mood: 2 },
  rock:      { name: '溪石',     cost: 50,  mood: 1 },
  driftwood: { name: '沉木',     cost: 90,  mood: 3 },
  coral:     { name: '軟珊瑚',   cost: 140, mood: 4 },
  anemone:   { name: '海葵',     cost: 8,   cur: 'shells', mood: 3 },
  chest:     { name: '寶箱',     cost: 15,  cur: 'shells', mood: 4 },
  crystal:   { name: '水晶洞',   cost: 4,   cur: 'gems',   mood: 5 },
};

// 資源
export const CURRENCY = { coins: '金幣', pearls: '珍珠', shells: '貝殼', gems: '海晶石' };
// 人魚之淚：只能從彈珠冒險取得，用來買飾品
export const TEARS = '人魚之淚';

// 彈珠冒險觀戰助攻：用兩人共用的資源幫正在冒險的人
export const ASSISTS = {
  heal:    { label: '補血', desc: '回復 20 HP', cur: 'coins', cost: 80, icon: '💗' },
  block:   { label: '護盾', desc: '得到 15 點格擋', cur: 'coins', cost: 50, icon: '🛡️' },
  freeze:  { label: '冰凍', desc: '所有敵人冰凍 1 回合', cur: 'coins', cost: 120, icon: '❄️' },
  orb:     { label: '送彈珠', desc: '隨機送一顆彈珠', cur: 'shells', cost: 5, icon: '🔮' },
  upgrade: { label: '升級', desc: '隨機升級一顆彈珠', cur: 'shells', cost: 8, icon: '⬆️' },
  relic:   { label: '送遺物', desc: '隨機送一個遺物', cur: 'gems', cost: 2, icon: '🏺' },
};
export const CHEERS = ['👏', '🔥', '💪', '😱', '😂', '❤️'];
// 飾品：slot 決定戴的位置（hat 頭頂、face 臉上、neck 脖子）
export const ACCESSORIES = {
  bow:      { name: '蝴蝶結',   cost: 1, slot: 'hat',  color: '#ff6fa8' },
  flower:   { name: '花朵髮飾', cost: 1, slot: 'hat',  color: '#ffd1e8' },
  glasses:  { name: '墨鏡',     cost: 2, slot: 'face', color: '#1b1b24' },
  necklace: { name: '珍珠項鍊', cost: 2, slot: 'neck', color: '#fff6fb' },
  scarf:    { name: '針織圍巾', cost: 2, slot: 'neck', color: '#e53935' },
  crown:    { name: '小皇冠',   cost: 3, slot: 'hat',  color: '#ffd54a' },
  pirate:   { name: '海盜帽',   cost: 3, slot: 'hat',  color: '#26232b' },
  halo:     { name: '天使光環', cost: 4, slot: 'hat',  color: '#fff3a6' },
};
// 化妝（免費、越搞笑越好）
export const MAKEUP = {
  brow:  { label: '眉毛', opts: { uni: '一字眉', angry: '生氣眉', worried: '八字眉', thick: '超粗蠟筆眉' } },
  eye:   { label: '眼睛', opts: { googly: '晃晃大眼', lash: '超長假睫毛', panda: '熊貓眼', heart: '愛心眼', cross: '鬥雞眼' } },
  nose:  { label: '鼻子', opts: { clown: '小丑紅鼻', pig: '豬鼻子', snot: '鼻涕泡泡' } },
  mouth: { label: '嘴巴', opts: { sausage: '香腸嘴', grin: '小丑大笑', tongue: '吐舌頭', drool: '流口水', buck: '大暴牙' } },
  cheek: { label: '臉頰', opts: { monkey: '猴屁股腮紅', freckle: '雀斑', spiral: '害羞漩渦', whisker: '貓鬍鬚' } },
  beard: { label: '鬍子', opts: { mustache: '八字鬍', goatee: '山羊鬍', santa: '聖誕老人鬍' } },
};
export const MAKEUP_JOKES = ['（牠看起來非常滿意）', '（大家都笑翻了）', '（牠假裝沒發現）', '（隔壁的魚嚇到吐泡泡）', '（牠決定今天就這樣出門）', '（這是藝術）'];

export const TRADE = { shells: 10, coins: 40 };          // 貝殼換金幣
export const BLESS = { gems: 3, seconds: 600 };         // 變異祝福：10 分鐘內變異機率加倍

// 背景燈光：用珍珠購買
export const LIGHTS = {
  classic: { name: '經典清澈', pearls: 0,  day: ['#7fd6f0', '#1a7fa8', '#0b4a6b'], night: ['#0a2a4a', '#06213a', '#020d1c'], glow: '#4fb3ff' },
  aurora:  { name: '極光',     pearls: 5,  day: ['#9ef0d8', '#3fa7b9', '#1f4f7a'], night: ['#0d3b3a', '#0b2445', '#07102a'], glow: '#5dffc2' },
  sunset:  { name: '夕陽珊瑚', pearls: 8,  day: ['#ffd1a8', '#ff8f87', '#5b4a8a'], night: ['#3a1a3f', '#22153b', '#0d0a20'], glow: '#ff8fb1' },
  sakura:  { name: '櫻花粉',   pearls: 12, day: ['#ffe0ee', '#e89cc0', '#6b5aa0'], night: ['#3b1d3a', '#241634', '#100a1e'], glow: '#ffb6d9' },
};

export const PREMIUM_PACK = { name: '高級飼料 ×10', cost: 45, amount: 10 };

export const EMOJIS = [
  { id: 'heart', char: '❤️', label: '愛心' },
  { id: 'feed', char: '🍤', label: '幫忙餵食' },
  { id: 'wow', char: '🤩', label: '好讚' },
  { id: 'clean', char: '🧽', label: '一起清潔' },
  { id: 'wave', char: '👋', label: '打招呼' },
  { id: 'lol', char: '😆', label: '好好笑' },
];

export const PLAYER_COLORS = [
  { id: 'coral', name: '珊瑚紅', hex: '#ff6b6b' },
  { id: 'ocean', name: '海洋藍', hex: '#3b82f6' },
  { id: 'mint', name: '薄荷綠', hex: '#2dd4a7' },
  { id: 'lemon', name: '檸檬黃', hex: '#facc15' },
  { id: 'lilac', name: '薰衣草紫', hex: '#a78bfa' },
];

export const FISH_NAMES = ['波波', '泡泡', '小橘', '咕嚕', '點點', '米粒', '布丁', '豆花', '阿鰭', '珍珠', '湯圓', '麻糬', '雲朵', '星星', '可可', '小藍'];
