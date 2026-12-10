/* =========================================================
   택티컬 냥용병단 (Cat Mercenary: Idle Gunner)
   part 1 : 데이터 / 상태 / 저장 / 오디오 / 에셋
   ========================================================= */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------- 숫자 표기 ---------- */
const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td'];
function fmt(n) {
  n = Number(n);
  if (!Number.isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return n < 10 ? (Math.round(n * 10) / 10).toString().replace(/\.0$/, '') : Math.floor(n).toString();
  let i = 0; let v = n;
  while (v >= 1000 && i < SUF.length - 1) { v /= 1000; i++; }
  // 단위 배열 범위를 넘는 초대형 수는 지수 표기로
  if (v >= 1000) return v.toExponential(1).replace('e+', 'e');
  return (v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.floor(v).toString()) + SUF[i];
}
function fmtInt(n) { n = Number(n); if (!Number.isFinite(n)) return '0'; return Math.floor(n).toLocaleString('ko-KR'); }

/* ---------- 숫자 안전장치 ----------
   레벨이 극단으로 높아지면 Math.pow가 Infinity가 되고, Infinity - Infinity = NaN이 되어
   세이브에 "gold": null 이 찍히는 사고가 있었다. 모든 파생 수치는 아래 상한을 넘지 않는다. */
const MAX_NUM = 1e290;
function safeNum(v, cap) {
  const c = (cap === undefined) ? MAX_NUM : cap;
  const n = Number(v);
  if (!Number.isFinite(n)) return (n === Infinity ? c : 0);
  return n > c ? c : (n < -c ? -c : n);
}
/* 골드·다이아처럼 절대 음수/NaN/Infinity가 되면 안 되는 값 */
function clampGold(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1e300, Math.max(0, n));
}

/* ---------- 등급 / 총기 ---------- */
/* 무기·간식 공통 26단계 : D C B A S X + 이후 20단계 (index 0~25)
   k  = 코드 키 (세이브·CSS 클래스용, 영문/숫자 3자 이내)
   lb = 화면 배지 표기 (UR+, Ω, ★1 …) — 없으면 k
   mult = 배율(단계마다 약 2.8~3.2배), fx = 탄환·이펙트 단계 */
const GRADES = [
  { k: 'D',   mult: 1,    color: '#c3d0da', fx: 0 },
  { k: 'C',   mult: 3.0,  color: '#6ee87a', fx: 1 },
  { k: 'B',   mult: 9.0,  color: '#5bb4ff', fx: 2 },
  { k: 'A',   mult: 26,   color: '#c49bff', fx: 3 },
  { k: 'S',   mult: 80,   color: '#ffae3d', fx: 4 },
  { k: 'X',   mult: 260,  color: '#ff6b8a', fx: 5 },
  /* ---- X 이후 20단계 ---- */
  { k: 'SS',  mult: 780,          color: '#ff3b3b', fx: 6 },
  { k: 'SSS', mult: 2260,         color: '#ff7a00', fx: 7 },
  { k: 'SR',  mult: 7010,         color: '#ffd000', fx: 8 },
  { k: 'SSR', mult: 20000,        color: '#baff29', fx: 9 },
  { k: 'UR',  mult: 61000,        color: '#29ff7a', fx: 10 },
  { k: 'URP', lb: 'UR+', mult: 180000,      color: '#14f5c8', fx: 11 },
  { k: 'LR',  mult: 566000,       color: '#00d9ff', fx: 12 },
  { k: 'LRP', lb: 'LR+', mult: 1590000,     color: '#3f9dff', fx: 13 },
  { k: 'EX',  mult: 5080000,      color: '#5b6cff', fx: 14 },
  { k: 'EXP', lb: 'EX+', mult: 15200000,    color: '#8b5cff', fx: 15 },
  { k: 'GX',  mult: 45700000,     color: '#b84dff', fx: 16 },
  { k: 'MX',  mult: 132000000,    color: '#e64dff', fx: 17 },
  { k: 'Z',   mult: 411000000,    color: '#ffffff', fx: 18 },
  { k: 'ZZ',  mult: 1170000000,   color: '#ffe066', fx: 19 },
  { k: 'ZZZ', mult: 3570000000,   color: '#6fffe0', fx: 20 },
  { k: 'OM',  lb: 'Ω',  mult: 10500000000,  color: '#b388ff', fx: 21 },
  { k: 'OMP', lb: 'Ω+', mult: 33200000000,  color: '#8fd8ff', fx: 22 },
  { k: 'S1',  lb: '★1', mult: 92900000000,  color: '#ff8fd6', fx: 23 },
  { k: 'S2',  lb: '★2', mult: 297000000000, color: '#ffe9b0', fx: 24 },
  { k: 'S3',  lb: '★3', mult: 892000000000, color: '#c0f0ff', fx: 25 },
];
const GMAX = GRADES.length - 1;
/* 화면에 보여줄 등급 표기 (UR+, Ω, ★1 …) */
const gLb = g => (g && (g.lb || g.k)) || '';
/* 7번째 등급부터는 배지 색/칸 배경을 등급 정의에서 자동 생성 */
(function gradeStyle() {
  let css = '';
  for (let i = 6; i < GRADES.length; i++) {
    const g = GRADES[i], c = g.color;
    css += '.grade-' + g.k + '{color:' + c + ';}'
      + '.cell.g-' + g.k + '{border-color:' + c + 'aa;background:linear-gradient(180deg,' + c + '30,#0c141a);'
      + 'box-shadow:inset 0 0 14px ' + c + '26,0 0 8px ' + c + '1f;}'
      + '.cell.g-' + g.k + '.sel{border-color:var(--amber);box-shadow:0 0 12px rgba(255,176,46,.5),inset 0 0 8px rgba(255,176,46,.14);}';
  }
  css += '.grade-ZZZ,.grade-OM,.grade-OMP,.grade-S1,.grade-S2,.grade-S3{text-shadow:0 0 6px currentColor,0 1px 3px #000;}';
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
})();

const FAMS = {
  pistol:   { nm:{ko:'권총',en:'Pistol',ja:'拳銃',zh:'手枪'}, sh:{ko:'권총',en:'Pistol',ja:'拳銃',zh:'手枪'},
              rate: 0.44, dmg: 1.0,  pellets: 1, speed: 780,  spread: 0.030, pierce: 0, aoe: 0,  color: '#ffd166', icon: 'pistol' },
  smg:      { nm:{ko:'기관단총',en:'SMG',ja:'機関短銃',zh:'冲锋枪'}, sh:{ko:'기관단',en:'SMG',ja:'機関短',zh:'冲锋枪'},
              rate: 0.13, dmg: 0.52, pellets: 1, speed: 860,  spread: 0.075, pierce: 0, aoe: 0,  color: '#8fe3ff', icon: 'smg', burst: 3 },
  rifle:    { nm:{ko:'저격소총',en:'Sniper Rifle',ja:'狙撃銃',zh:'狙击枪'}, sh:{ko:'저격',en:'Sniper',ja:'狙撃',zh:'狙击'},
              rate: 0.72, dmg: 2.7,  pellets: 1, speed: 1300, spread: 0.006, pierce: 2, aoe: 0,  color: '#b7a6ff', icon: 'rifle' },
  shotgun:  { nm:{ko:'샷건',en:'Shotgun',ja:'ショットガン',zh:'霰弹枪'}, sh:{ko:'샷건',en:'Shotgun',ja:'散弾',zh:'霰弹'},
              rate: 0.92, dmg: 0.78, pellets: 6, speed: 620,  spread: 0.20,  pierce: 0, aoe: 0,  color: '#ff9f6b', icon: 'shotgun' },
  launcher: { nm:{ko:'폭발 런처',en:'Rocket Launcher',ja:'ロケットランチャー',zh:'火箭筒'}, sh:{ko:'런처',en:'Launcher',ja:'ランチ',zh:'火箭'},
              rate: 1.15, dmg: 4.4,  pellets: 1, speed: 420,  spread: 0.01,  pierce: 0, aoe: 72, color: '#ffcc4d', icon: 'launcher' },
  laser:    { nm:{ko:'레이저',en:'Laser',ja:'レーザー',zh:'激光枪'}, sh:{ko:'레이저',en:'Laser',ja:'レーザ',zh:'激光'},
              rate: 1.30, dmg: 3.3,  pellets: 1, speed: 0,    spread: 0,     pierce: 99, aoe: 0, color: '#6fe3ff', icon: 'laser', hitscan: true },
};
const FAMK = Object.keys(FAMS);
const GUNS_TOTAL = FAMK.length * GRADES.length;
function famName(k) { return k ? nm4(FAMS[k].nm) : ''; }
function famShort(k) { return k ? nm4(FAMS[k].sh || FAMS[k].nm) : ''; }

function gunPower(g) {
  if (!g) return 0;
  const f = FAMS[g.fam], gr = GRADES[g.grade];
  const pellets = f.pellets;
  return safeNum(f.dmg * gr.mult * pellets / f.rate);
}
function gunName(g) { return g ? gLb(GRADES[g.grade]) + ' ' + famName(g.fam) : '-'; }
function gunShort(g) { return g ? gLb(GRADES[g.grade]) + ' ' + famShort(g.fam) : '-'; }

/* ---------- 스킨 / 펫 / 간식 창고 ---------- */
/* 스킨 18종 — 댕댕이 특공대 테마. bonus=화력, b={spd,crit,gold} */
const SKINS = [
  { k: 'rookie',  nm:{ko:'특공대 신병',en:'Squad Rookie',ja:'特攻隊の新兵',zh:'特攻队新兵'},        sprite: 'assault', bonus: 0.00, cost: 0,    unlock: null, hue: 0 },
  { k: 'scout',    nm:{ko:'정찰병 시바',en:'Scout Shiba',ja:'偵察兵シバ',zh:'侦察柴犬'},              sprite: 'assault', bonus: 0.08, cost: 250,  unlock: 3,  hue: 12 },
  { k: 'police',  nm:{ko:'K-9 경찰견',en:'K-9 Police Dog',ja:'K-9 警察犬',zh:'K-9 警犬'},           sprite: 'heavy',   bonus: 0.12, cost: 450,  unlock: 6,  hue: 200 },
  { k: 'fire',    nm:{ko:'소방견',en:'Firehouse Pup',ja:'消防犬',zh:'消防犬'},                        sprite: 'assault', bonus: 0.16, cost: 700,  unlock: 9,  hue: -25 },
  { k: 'jungle',  nm:{ko:'정글 탐험가',en:'Jungle Explorer',ja:'ジャングル探検家',zh:'丛林探险家'},    sprite: 'sniper',  bonus: 0.20, cost: 1100, unlock: 12, hue: 90 },
  { k: 'ninja',   nm:{ko:'닌자 시바',en:'Ninja Shiba',ja:'忍者シバ',zh:'忍者柴犬'},                   sprite: 'sniper',  bonus: 0.24, cost: 1600, unlock: 16, hue: 260 },
  { k: 'royal',   nm:{ko:'왕실 근위대',en:'Royal Guard',ja:'王室近衛隊',zh:'王室卫队'},                sprite: 'heavy',   bonus: 0.30, cost: 2400, unlock: 20, hue: 220 },
  { k: 'pirate',  nm:{ko:'해적 선장',en:'Pirate Captain',ja:'海賊船長',zh:'海盗船长'},                sprite: 'assault', bonus: 0.38, cost: 3600, unlock: 25, hue: -60 },
  { k: 'cyber',   nm:{ko:'사이버 퍼피',en:'Cyber Puppy',ja:'サイバーパピー',zh:'赛博小狗'},            sprite: 'assault', bonus: 0.42, cost: 5200, unlock: 30, hue: 300 },
  { k: 'snow',    nm:{ko:'눈의 사냥꾼',en:'Snow Hunter',ja:'雪の狩人',zh:'雪地猎手'},                sprite: 'heavy',   bonus: 0.30, b: { spd: 0.06 }, cost: 6200, unlock: 34, hue: 160 },
  { k: 'desert',  nm:{ko:'사막 용병',en:'Desert Merc',ja:'砂漠の傭兵',zh:'沙漠佣兵'},                 sprite: 'sniper',  bonus: 0.45, b: { crit: 0.04 }, cost: 7400, unlock: 38, hue: 20 },
  { k: 'gold',    nm:{ko:'황금 사령관',en:'Golden Commander',ja:'黄金司令官',zh:'黄金司令'},          sprite: 'assault', bonus: 0.38, b: { gold: 0.25 }, cost: 8800, unlock: 42, hue: 40 },
  { k: 'shadow',  nm:{ko:'밤그림자',en:'Nightshadow',ja:'夜影',zh:'夜影'},                            sprite: 'heavy',   bonus: 0.52, cost: 10500, unlock: 46, hue: 250 },
  { k: 'toy',     nm:{ko:'장난감 병정',en:'Toy Soldier',ja:'おもちゃの兵隊',zh:'玩具士兵'},            sprite: 'sniper',  bonus: 0.40, b: { spd: 0.08 }, cost: 12500, unlock: 50, hue: -70 },
  { k: 'magma',   nm:{ko:'마그마 코기',en:'Magma Corgi',ja:'マグマコーギー',zh:'熔岩柯基'},            sprite: 'assault', bonus: 0.60, cost: 15000, unlock: 55, hue: -20 },
  { k: 'venom',   nm:{ko:'독니 코기',en:'Venom Fang Corgi',ja:'毒牙コーギー',zh:'毒牙柯基'},           sprite: 'sniper',  bonus: 0.48, b: { crit: 0.05 }, cost: 18000, unlock: 60, hue: 75 },
  { k: 'aurora',  nm:{ko:'오로라 수호자',en:'Aurora Guardian',ja:'オーロラの守護者',zh:'极光守护者'},  sprite: 'heavy',   bonus: 0.55, b: { gold: 0.20 }, cost: 22000, unlock: 66, hue: 130 },
  { k: 'eclipse', nm:{ko:'월식의 왕',en:'Eclipse King',ja:'月食の王',zh:'月蚀之王'},                  sprite: 'assault', bonus: 0.70, b: { spd: 0.10 }, cost: 27000, unlock: 72, hue: 240 },
];
/* 펫 36종 — 이름은 4개국어, 설명은 보너스 수치에서 자동 생성한다 */
const PETS = [
  { k: 'none',  nm:{ko:'없음',en:'None',ja:'なし',zh:'无'}, bonus: {}, ic: '—', cost: 0 },
  { k: 'moth',  nm:{ko:'정찰 나방',en:'Scout Moth',ja:'偵察ガ',zh:'侦察飞蛾'}, bonus: { gold: 0.15 }, ic: '🦋', cost: 300 },
  { k: 'crab',  nm:{ko:'장갑 게',en:'Armored Crab',ja:'装甲ガニ',zh:'装甲蟹'}, bonus: { crit: 0.03 }, ic: '🦀', cost: 500 },
  { k: 'owl',   nm:{ko:'야간 올빼미',en:'Night Owl',ja:'夜のフクロウ',zh:'夜枭'}, bonus: { critDmg: 0.40 }, ic: '🦉', cost: 800 },
  { k: 'hound', nm:{ko:'전투 하운드',en:'Battle Hound',ja:'戦闘ハウンド',zh:'战斗猎犬'}, bonus: { boss: 0.20 }, ic: '🐕', cost: 1200 },
  { k: 'drake', nm:{ko:'새끼 드레이크',en:'Baby Drake',ja:'ベビードレイク',zh:'幼龙'}, bonus: { atk: 0.10 }, ic: '🐲', cost: 2000 },
  { k: 'fox',   nm:{ko:'여우 정찰병',en:'Fox Scout',ja:'キツネ偵察兵',zh:'狐狸侦察兵'}, bonus: { gold: 0.22 }, ic: '🦊', cost: 2600 },
  { k: 'cheetah', nm:{ko:'치타 러너',en:'Cheetah Runner',ja:'チーターランナー',zh:'猎豹跑者'}, bonus: { spd: 0.08 }, ic: '🐆', cost: 3200 },
  { k: 'penguin', nm:{ko:'펭귄 냉동고',en:'Penguin Cooler',ja:'ペンギン冷凍庫',zh:'企鹅冰柜'}, bonus: { gold: 0.18, atk: 0.05 }, ic: '🐧', cost: 3800 },
  { k: 'drone', nm:{ko:'정찰 드론',en:'Recon Drone',ja:'偵察ドローン',zh:'侦察无人机'}, bonus: { crit: 0.05 }, ic: '🛸', cost: 4500 },
  { k: 'bee',   nm:{ko:'기계벌',en:'Mech Bee',ja:'メカバチ',zh:'机械蜂'}, bonus: { atk: 0.14 }, ic: '🐝', cost: 5200 },
  { k: 'panda', nm:{ko:'판다 수호신',en:'Panda Guardian',ja:'パンダ守護神',zh:'熊猫守护神'}, bonus: { boss: 0.35 }, ic: '🐼', cost: 6000 },
  { k: 'scorpion', nm:{ko:'전갈 독침',en:'Scorpion Sting',ja:'サソリの毒針',zh:'蝎毒针'}, bonus: { critDmg: 0.60 }, ic: '🦂', cost: 7000 },
  { k: 'phoenix', nm:{ko:'불사조',en:'Phoenix',ja:'フェニックス',zh:'不死鸟'}, bonus: { critDmg: 0.90, atk: 0.08 }, ic: '🔥', cost: 8200 },
  { k: 'dragon', nm:{ko:'용왕',en:'Dragon King',ja:'龍王',zh:'龙王'}, bonus: { atk: 0.20, boss: 0.20 }, ic: '🐉', cost: 9500 },
  { k: 'golem', nm:{ko:'고대 골렘',en:'Ancient Golem',ja:'古代ゴーレム',zh:'古代魔像'}, bonus: { atk: 0.26, spd: 0.06 }, ic: '🗿', cost: 11000 },
  { k: 'gturtle', nm:{ko:'황금 거북',en:'Golden Turtle',ja:'黄金ガメ',zh:'黄金龟'}, bonus: { gold: 0.30, boss: 0.10 }, ic: '🐢', color: '#f5c542', unlock: 30, cost: 13000 },
  { k: 'bolt',    nm:{ko:'번개 다람쥐',en:'Thunder Squirrel',ja:'雷リス',zh:'闪电松鼠'}, bonus: { spd: 0.10, crit: 0.03 }, ic: '🐿️', color: '#ffe14d', unlock: 36, cost: 14100 },
  { k: 'shadowbat', nm:{ko:'그림자 박쥐',en:'Shadow Bat',ja:'影のコウモリ',zh:'暗影蝙蝠'}, bonus: { crit: 0.06, critDmg: 0.30 }, ic: '🦇', color: '#9a6bff', unlock: 42, cost: 15300 },
  { k: 'mechawolf', nm:{ko:'메카 늑대',en:'Mecha Wolf',ja:'メカウルフ',zh:'机械狼'}, bonus: { atk: 0.20, spd: 0.06 }, ic: '🐺', color: '#7fd7ff', unlock: 48, cost: 16600 },
  { k: 'spacecat', nm:{ko:'우주 코요테',en:'Space Coyote',ja:'宇宙コヨーテ',zh:'太空郊狼'}, bonus: { atk: 0.18, gold: 0.28 }, ic: '🐱', color: '#b06cff', unlock: 54, cost: 18000 },
  { k: 'whitetiger', nm:{ko:'백호',en:'White Tiger',ja:'白虎',zh:'白虎'}, bonus: { atk: 0.24, crit: 0.04 }, ic: '🐯', color: '#e8f4ff', unlock: 60, cost: 19500 },
  { k: 'hyeonmu', nm:{ko:'현무',en:'Black Tortoise',ja:'玄武',zh:'玄武'}, bonus: { boss: 0.40, gold: 0.15 }, ic: '🐍', color: '#2fbf9f', unlock: 66, cost: 21100 },
  { k: 'jujak',   nm:{ko:'주작',en:'Vermilion Bird',ja:'朱雀',zh:'朱雀'}, bonus: { atk: 0.22, critDmg: 0.70 }, ic: '🦩', color: '#ff5b4a', unlock: 72, cost: 22900 },
  { k: 'cheongryong', nm:{ko:'청룡',en:'Azure Dragon',ja:'青龍',zh:'青龙'}, bonus: { atk: 0.30, spd: 0.08 }, ic: '🦎', color: '#3da9ff', unlock: 78, cost: 24800 },
  { k: 'siren',   nm:{ko:'세이렌',en:'Siren',ja:'セイレーン',zh:'塞壬'}, bonus: { gold: 0.40, critDmg: 0.55 }, ic: '🐚', color: '#4de2d0', unlock: 84, cost: 26800 },
  { k: 'griffin', nm:{ko:'그리폰',en:'Griffin',ja:'グリフォン',zh:'狮鹫'}, bonus: { atk: 0.28, boss: 0.30 }, ic: '🦅', color: '#d9a441', unlock: 90, cost: 29100 },
  { k: 'unicorn', nm:{ko:'유니콘',en:'Unicorn',ja:'ユニコーン',zh:'独角兽'}, bonus: { gold: 0.35, crit: 0.07 }, ic: '🦄', color: '#ffb3f0', unlock: 96, cost: 31500 },
  { k: 'chimera', nm:{ko:'키메라',en:'Chimera',ja:'キメラ',zh:'奇美拉'}, bonus: { atk: 0.34, critDmg: 0.80 }, ic: '🦁', color: '#ff7a2e', unlock: 104, cost: 34200 },
  { k: 'kraken',  nm:{ko:'크라켄',en:'Kraken',ja:'クラーケン',zh:'海妖'}, bonus: { boss: 0.55, critDmg: 0.60 }, ic: '🐙', color: '#6a4dff', unlock: 112, cost: 37000 },
  { k: 'skyhawk', nm:{ko:'천공의 매',en:'Sky Falcon',ja:'天空の鷹',zh:'苍穹之鹰'}, bonus: { spd: 0.16, crit: 0.08 }, ic: '🐦', color: '#9fe8ff', unlock: 120, cost: 40100 },
  { k: 'starlight', nm:{ko:'별빛 정령',en:'Starlight Sprite',ja:'星明かりの精霊',zh:'星光精灵'}, bonus: { atk: 0.16, gold: 0.25, crit: 0.04 }, ic: '✨', color: '#c9a3ff', unlock: 128, cost: 43500 },
  { k: 'lavagiant', nm:{ko:'용암 거인',en:'Lava Giant',ja:'溶岩巨人',zh:'熔岩巨人'}, bonus: { atk: 0.42, boss: 0.35 }, ic: '🌋', color: '#ff4d1a', unlock: 136, cost: 47100 },
  { k: 'cyberrabbit', nm:{ko:'사이버 토끼',en:'Cyber Rabbit',ja:'サイバーうさぎ',zh:'赛博兔'}, bonus: { spd: 0.22, gold: 0.45 }, ic: '🐰', color: '#ff4dd2', unlock: 144, cost: 51000 },
  { k: 'nanofairy', nm:{ko:'나노 페어리',en:'Nano Fairy',ja:'ナノフェアリー',zh:'纳米精灵'}, bonus: { spd: 0.18, crit: 0.10, critDmg: 0.50 }, ic: '🧚', color: '#7dffb0', unlock: 152, cost: 55300 },
  { k: 'gumiho',  nm:{ko:'천년 구미호',en:'Thousand-Year Gumiho',ja:'千年九尾狐',zh:'千年九尾狐'}, bonus: { atk: 0.50, gold: 0.60, crit: 0.06 }, ic: '🔮', color: '#ff9de2', unlock: 160, cost: 60000 },
];
/* 간식 창고 — 뼈다귀·수제간식·장난감 26등급 (무기와 같은 D~★3 단계)
   등급별 치명타 확률/피해가 계속 오르고, 2개 합성 시 crit·dmg 합계가 절대 줄지 않는다. */
const TREATS = [
  { k: 'D',   nm:{ko:'개껌',en:'Chew Stick',ja:'ガム',zh:'咬胶'},            ic:'stick',   color: '#9aa5ab', crit: 0.010, dmg: 0.04 },
  { k: 'C',   nm:{ko:'뼈다귀',en:'Bone',ja:'骨',zh:'骨头'},                   ic:'bone',    color: '#6fd657', crit: 0.020, dmg: 0.09 },
  { k: 'B',   nm:{ko:'닭가슴살 육포',en:'Chicken Jerky',ja:'鶏むねジャーキー',zh:'鸡胸肉干'}, ic:'jerky', color: '#4ea6ff', crit: 0.040, dmg: 0.2 },
  { k: 'A',   nm:{ko:'연어 큐브',en:'Salmon Cube',ja:'サーモンキューブ',zh:'三文鱼块'}, ic:'cube', color: '#c07bff', crit: 0.080, dmg: 0.43 },
  { k: 'S',   nm:{ko:'삑삑이 공',en:'Squeaky Ball',ja:'ピーピー玉',zh:'吱吱球'}, ic:'ball', color: '#ffa62e', crit: 0.160, dmg: 0.92 },
  { k: 'X',   nm:{ko:'프리스비',en:'Frisbee',ja:'フリスビー',zh:'飞盘'},      ic:'frisbee', color: '#ff4d6d', crit: 0.320, dmg: 1.96 },
  { k: 'SS',  nm:{ko:'수제 쿠키',en:'Homemade Cookie',ja:'手作りクッキー',zh:'手工饼干'}, ic:'cookie', color: '#ff5b5b', crit: 0.640, dmg: 4.16 },
  { k: 'SSS', nm:{ko:'소시지 스틱',en:'Sausage Stick',ja:'ソーセージスティック',zh:'香肠棒'}, ic:'sausage', color: '#ff8a2e', crit: 1.28, dmg: 8.82 },
  { k: 'SR',  nm:{ko:'요거트 젤리',en:'Yogurt Jelly',ja:'ヨーグルトゼリー',zh:'酸奶果冻'}, ic:'jelly', color: '#ffc32e', crit: 2.56, dmg: 18.7 },
  { k: 'SSR', nm:{ko:'말린 오리목',en:'Dried Duck Neck',ja:'鴨の首干し',zh:'风干鸭脖'}, ic:'neck', color: '#e6ff3d', crit: 5.12, dmg: 39.65 },
  { k: 'UR',  nm:{ko:'황금 뼈다귀',en:'Golden Bone',ja:'黄金の骨',zh:'黄金骨头'}, ic:'gbone', color: '#8dff4d', crit: 10.24, dmg: 84.06 },
  { k: 'UR+', nm:{ko:'수정 뼈다귀',en:'Crystal Bone',ja:'水晶の骨',zh:'水晶骨头'}, ic:'crystal', color: '#3dff9e', crit: 20.48, dmg: 179 },
  { k: 'LR',  nm:{ko:'왕실 스테이크',en:'Royal Steak',ja:'王室ステーキ',zh:'王室牛排'}, ic:'steak', color: '#22f2d8', crit: 40.96, dmg: 380 },
  { k: 'LR+', nm:{ko:'한우 등심 스테이크',en:'Wagyu Steak',ja:'和牛ステーキ',zh:'和牛牛排'}, ic:'steak', color: '#2ec7ff', crit: 81.92, dmg: 806 },
  { k: 'EX',  nm:{ko:'별빛 츄르',en:'Starlight Treat',ja:'星明かりのおやつ',zh:'星光零食'}, ic:'star', color: '#4d8dff', crit: 163.84, dmg: 1710 },
  { k: 'EX+', nm:{ko:'무지개 뼈다귀',en:'Rainbow Bone',ja:'虹の骨',zh:'彩虹骨头'}, ic:'gbone', color: '#7a5cff', crit: 327.68, dmg: 3630 },
  { k: 'GX',  nm:{ko:'전설의 뼈다귀',en:'Legendary Bone',ja:'伝説の骨',zh:'传说骨头'}, ic:'bone', color: '#a94dff', crit: 655.36, dmg: 7700 },
  { k: 'MX',  nm:{ko:'세계수 간식',en:'World Tree Treat',ja:'世界樹のおやつ',zh:'世界树零食'}, ic:'star', color: '#d94dff', crit: 1310.72, dmg: 16400 },
  { k: 'Z',   nm:{ko:'달빛 뼈다귀',en:'Moonlight Bone',ja:'月光の骨',zh:'月光骨头'}, ic:'gbone', color: '#ff4de1', crit: 2621.44, dmg: 34800 },
  { k: 'ZZ',  nm:{ko:'은하 뼈다귀',en:'Galaxy Bone',ja:'銀河の骨',zh:'银河骨头'}, ic:'gbone', color: '#ff9de2', crit: 5242.88, dmg: 73800 },
  { k: 'ZZZ', nm:{ko:'성운 뼈다귀',en:'Nebula Bone',ja:'星雲の骨',zh:'星云骨头'}, ic:'gbone', color: '#ffffff', crit: 10485.76, dmg: 157000 },
  { k: 'Ω',   nm:{ko:'태고의 뼈다귀',en:'Ancient Bone',ja:'太古の骨',zh:'太古骨头'}, ic:'bone', color: '#7dfff0', crit: 20971.52, dmg: 333000 },
  { k: 'Ω+',  nm:{ko:'창세의 간식',en:'Genesis Treat',ja:'創世のおやつ',zh:'创世零食'}, ic:'star', color: '#c9b3ff', crit: 41943.04, dmg: 706000 },
  { k: '★1',  nm:{ko:'성좌 뼈다귀',en:'Constellation Bone',ja:'星座の骨',zh:'星座骨头'}, ic:'gbone', color: '#ffe9a3', crit: 83886.08, dmg: 1500000 },
  { k: '★2',  nm:{ko:'우주 뼈다귀',en:'Cosmic Bone',ja:'宇宙の骨',zh:'宇宙骨头'}, ic:'gbone', color: '#9df3ff', crit: 167772.16, dmg: 3180000 },
  { k: '★3',  nm:{ko:'신화의 황금 뼈다귀',en:'Mythic Golden Bone',ja:'神話の黄金骨',zh:'神话黄金骨'}, ic:'gbone', color: '#ffd1f5', crit: 335544.32, dmg: 6750000 },
];
const TREAT_MAX = TREATS.length - 1; // 간식 등급 상한 (25)
/* 간식 아이콘 — 등급마다 직접 제작한 3D 렌더 PNG (어두운 남색 슬롯 배경에 맞춘 투명 배경)
   파일명: assets/treat-<2자리 등급번호>-<등급키>.png */
const TREAT_ART = TREATS.map((d, i) => 'assets/treat-' + String(i).padStart(2, '0') + '-' + (GRADES[i] ? GRADES[i].k : d.k) + '.png');
function treatArt(g) { return TREAT_ART[clamp(parseInt(g, 10) || 0, 0, TREAT_MAX)] || TREAT_ART[0]; }
function treatImg(g, cls) {
  return '<img class="tart' + (cls ? ' ' + cls : '') + '" src="' + treatArt(g) + '" alt="" draggable="false" loading="lazy">';
}
function treatDef(g) { return TREATS[g] || TREATS[0]; }
function treatName(g) { return nm4(treatDef(g).nm); }
function treatDesc(g) {
  const d = treatDef(g);
  return nm4({ko:'치명타',en:'Crit',ja:'クリティカル',zh:'暴击'}) + ' +' + fmtPct(d.crit) + ' · '
    + nm4({ko:'공격력',en:'Firepower',ja:'火力',zh:'火力'}) + ' +' + fmt(d.dmg);
}

/* ---------- 간식 창고 칸수 (다이아로 확장 구매) ---------- */
const TREAT_START = 8;        // 기본 8칸
const TREAT_SLOT_MAX = 24;    // 최대 24칸
const TREAT_STEP = 4;         // 4칸 단위
const TREAT_SLOT_COST = { 12: 150, 16: 350, 20: 700, 24: 1200 };
function treatSlots() { return clamp(parseInt(S.treatSlots || TREAT_START, 10) || TREAT_START, TREAT_START, TREAT_SLOT_MAX); }
function nextTreatSlotTier() {
  const cur = treatSlots();
  if (cur >= TREAT_SLOT_MAX) return null;
  const n = Math.min(TREAT_SLOT_MAX, cur + TREAT_STEP);
  return { slots: n, cost: TREAT_SLOT_COST[n] || 0 };
}
/* 간식 배열 길이를 현재 칸수에 맞춘다 (기존 세이브 호환) */
function syncTreatArray() {
  if (!Array.isArray(S.treats)) S.treats = [];
  const n = treatSlots();
  while (S.treats.length < n) S.treats.push(null);
  return S.treats;
}

/* ---------- 펫 슬롯 (기본 1 + 최대 2칸 추가 = 총 3슬롯) ---------- */
const PET_SLOTS_MAX = 3;
const PET_SLOT_COST = [0, 500, 1500]; // 슬롯 1·2·3번 해금 비용
function petSlotsUnlocked() { return clamp(parseInt((S.pets && S.pets.unlocked) || 1, 10) || 1, 1, PET_SLOTS_MAX); }
/* 읽기용 — 장착 펫 목록을 항상 3칸 길이로 정규화 (중복·미보유·잠금 슬롯 제거) */
function petSlotList() {
  const p = S.pets || {};
  const owned = Array.isArray(p.owned) ? p.owned : ['none'];
  const un = petSlotsUnlocked();
  const slots = Array.isArray(p.slots) ? p.slots.slice(0, PET_SLOTS_MAX) : [];
  while (slots.length < PET_SLOTS_MAX) slots.push(null);
  if (!slots[0] && p.equipped && p.equipped !== 'none') slots[0] = p.equipped;
  const seen = new Set();
  for (let i = 0; i < PET_SLOTS_MAX; i++) {
    const k = slots[i];
    if (i >= un || !k || k === 'none' || !owned.includes(k) || seen.has(k)) { slots[i] = null; continue; }
    seen.add(k);
  }
  return slots;
}
/* 쓰기용 — S.pets.slots 를 3칸 배열로 보장 */
function ensurePetSlots() {
  if (!S.pets) S.pets = { owned: ['none'], equipped: 'none' };
  if (!Array.isArray(S.pets.slots)) S.pets.slots = [S.pets.equipped && S.pets.equipped !== 'none' ? S.pets.equipped : null, null, null];
  while (S.pets.slots.length < PET_SLOTS_MAX) S.pets.slots.push(null);
  S.pets.slots = S.pets.slots.slice(0, PET_SLOTS_MAX);
  /* 같은 펫 중복 장착은 첫 번째 슬롯만 남기고 정리 */
  const seen = new Set();
  for (let i = 0; i < PET_SLOTS_MAX; i++) {
    const k = S.pets.slots[i];
    if (!k || k === 'none' || seen.has(k)) { S.pets.slots[i] = null; continue; }
    seen.add(k);
  }
  S.pets.equipped = S.pets.slots[0] || 'none';
  return S.pets.slots;
}
function equippedPets() {
  const list = petSlotList().filter(Boolean);
  const eq = S.pets && S.pets.equipped;
  if (eq && eq !== 'none' && !list.includes(eq) && list.length < PET_SLOTS_MAX) list.unshift(eq);
  return list.slice(0, PET_SLOTS_MAX);
}
/* 장착된 모든 펫의 보너스 합산 */
function petBonusSum(key) {
  let sum = 0;
  for (const k of equippedPets()) { const v = petB(k)[key]; if (v) sum += v; }
  return sum;
}

/* ---------- 인벤토리 칸수 ---------- */
const INV_START = 18;      // 기본 6열 × 3행
const INV_MAX = 500;       // 최대 500칸 (100칸 단위 5페이지)
const INV_PAGE = 100;      // 페이지당 칸수
/* 확장 단계 — 100칸까지는 6칸씩, 이후는 50칸씩 */
const INV_TIERS = [18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 100,
  150, 200, 250, 300, 350, 400, 450, 500];
const INV_COST = {
  24: 100, 30: 250, 36: 500, 42: 900, 48: 1400, 54: 2000,
  60: 2800, 66: 3700, 72: 4700, 78: 5800, 84: 7000, 90: 8500, 96: 10000, 100: 12000,
  150: 16000, 200: 21000, 250: 27000, 300: 34000,
  350: 42000, 400: 52000, 450: 64000, 500: 80000
};
function invSlots() { return clamp(parseInt(S.invSlots || INV_START, 10) || INV_START, INV_START, INV_MAX); }
function nextSlotTier() {
  const cur = invSlots();
  if (cur >= INV_MAX) return null;
  let n = INV_TIERS.find(t => t > cur);
  if (!n) return null;
  return { slots: n, cost: INV_COST[n] || 0 };
}
function invPages() { return Math.max(1, Math.ceil(invSlots() / INV_PAGE)); }

/* ---------- 저장 상태 ---------- */
const SAVE_KEY = 'cmbg_save_v1';
let GID = 0;
function newGun(fam, grade) {
  GID++;
  return { id: 'g' + GID + '_' + Math.random().toString(36).slice(2, 6), fam, grade };
}
function defaultState() {
  const guns = new Array(INV_MAX).fill(null);
  // 시작 지급 : D 권총 8정 + D 기관단총 2정
  for (let i = 0; i < 8; i++) guns[i] = newGun('pistol', 0);
  guns[8] = newGun('smg', 0); guns[9] = newGun('smg', 0);
  return {
    ver: 1,
    invSlots: INV_START,
    gold: 0, dia: 150,
    stage: 1, kills: 0, killsNeed: 6, bestStage: 1,
    stats: { atk: 1, spd: 1, gld: 1 },
    guns, squad: [null, null, null], slotsUnlocked: 1,
    treats: new Array(TREAT_START).fill(null), treatSlots: TREAT_START, treatSel: -1,
    skins: { owned: ['rookie'], slots: ['rookie', null, null], equipped: 'rookie' },
    pets: { owned: ['none'], equipped: 'none', slots: [null, null, null], unlocked: 1 },
    perm: { atk: 0, spd: 0, gld: 0 }, prestigeCount: 0, prestigePts: 0,
    settings: { shake: true, autoUp: true },
    missions: { dailyKey: '', weeklyKey: '', daily: {}, weekly: {}, claimedD: {}, claimedW: {} },
    attendance: { day: 0, lastClaim: '' },
    mine: { last: Date.now() },
    ads: { removed: false, autoUpgrade: false },
    store: { owned: [], tokens: [], bought: 0 },
    buffs: { atk: 0, spd: 0, gold: 0 },
    cd: { boss: 0, challenge: 0, treat: 0, pull10: 0 },
    prestigeBuffUntil: 0,
    lastSeen: Date.now(),
    muted: false, seenIntro: false, codex: {},
    stats_total: { kills: 0, merges: 0, pulls: 0, ads: 0, bosses: 0, goldEarned: 0, prestiges: 0 },
    autoUpAt: 0,
  };
}
let S = defaultState();

function save() {
  try {
    /* 서버 세이브를 받아들이는 중에는 옛 메모리 상태를 쓰지 않는다 (적용 직후 새로고침되므로) */
    if (typeof Account !== 'undefined' && Account.adopting) return;
    S.lastSeen = Date.now();
    // 저장 직전 수치 보정 — NaN/Infinity는 JSON에서 null이 되어 세이브가 망가진다
    S.gold = clampGold(S.gold);
    S.dia = clampGold(S.dia);
    if (S.stats_total) S.stats_total.goldEarned = clampGold(S.stats_total.goldEarned);
    localStorage.setItem(SAVE_KEY, JSON.stringify(S));
    /* 로그인 상태면 서버로도 흘려보낸다 (debounce · 실패하면 이 기기 세이브로 계속) */
    if (typeof Account !== 'undefined' && Account.touch) Account.touch();
  } catch (e) { /* ignore quota */ }
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const o = JSON.parse(raw);
    if (!o || o.ver !== 1) return false;
    S = Object.assign(defaultState(), o);
    // 중첩 기본값 보정
    S.stats = Object.assign({ atk: 1, spd: 1, gld: 1 }, o.stats || {});
    S.perm = Object.assign({ atk: 0, spd: 0, gld: 0 }, o.perm || {});
    S.buffs = Object.assign({ atk: 0, spd: 0, gold: 0 }, o.buffs || {});
    S.ads = Object.assign({ removed: false, autoUpgrade: false }, o.ads || {});
    if (!o.store || typeof o.store !== 'object') S.store = { owned: [], tokens: [], bought: 0 };
    S.settings = Object.assign({ shake: true, autoUp: true }, o.settings || {});
    // 골드 손상 세이브 복구 — 예전 버그로 "gold": null 이 저장된 경우 현재 진행도 기준으로 되살린다
    if (o.gold == null || typeof o.gold !== 'number' || !Number.isFinite(o.gold)) {
      let rescue = 0;
      try { rescue = Battle.stageGold() * 50; } catch (e) { rescue = 0; }
      S.gold = Math.max(1000, Math.min(1e280, Number.isFinite(rescue) ? rescue : 0));
    } else {
      S.gold = clampGold(o.gold);
    }
    if (o.dia == null || typeof o.dia !== 'number' || !Number.isFinite(o.dia)) S.dia = 150;
    else S.dia = clampGold(o.dia);
    S.missions = Object.assign(defaultState().missions, o.missions || {});
    // 주간 미션 개편(5종 · 목표 상향) 호환 — 기존 주간 진행도(키별 누적)와 수령 기록을 그대로 이어받는다
    S.missions.daily = (S.missions.daily && typeof S.missions.daily === 'object') ? S.missions.daily : {};
    S.missions.weekly = (S.missions.weekly && typeof S.missions.weekly === 'object') ? S.missions.weekly : {};
    S.missions.claimedD = (S.missions.claimedD && typeof S.missions.claimedD === 'object') ? S.missions.claimedD : {};
    S.missions.claimedW = (S.missions.claimedW && typeof S.missions.claimedW === 'object') ? S.missions.claimedW : {};
    S.cd = Object.assign({ boss: 0, challenge: 0, treat: 0, pull10: 0 }, o.cd || {});
    if (o.cd && o.cd.fish !== undefined && S.cd.treat === 0) S.cd.treat = o.cd.fish; /* 구 세이브 호환 */
    if (!Array.isArray(S.guns) || S.guns.length !== INV_MAX) { const g = new Array(INV_MAX).fill(null); (S.guns || []).slice(0, INV_MAX).forEach((x, i) => g[i] = x); S.guns = g; }
    // 인벤토리 확장 칸수 정규화 (18~100)
    const rawInv = parseInt(o.invSlots, 10) || INV_START;
    let invTier = INV_START;
    for (const t of INV_TIERS) if (t <= rawInv) invTier = t;
    S.invSlots = clamp(invTier, INV_START, INV_MAX);
    // 간식 칸수 확장분 유지 + 기존 8칸 세이브 호환 (칸 밖 간식은 칸을 늘려 보존)
    const rawTreats = Array.isArray(o.treats) ? o.treats.slice() : (Array.isArray(o.fish) ? o.fish.slice() : []);
    let rawFs = parseInt(o.treatSlots || o.fishSlots, 10) || TREAT_START;
    let fis = (rawFs >= TREAT_SLOT_MAX) ? TREAT_SLOT_MAX
      : clamp(Math.round(rawFs / TREAT_STEP) * TREAT_STEP || TREAT_START, TREAT_START, TREAT_SLOT_MAX);
    let lastUsed = -1;
    rawTreats.forEach((f, i) => { if (f) lastUsed = i; });
    if (lastUsed + 1 > fis) fis = clamp(Math.ceil((lastUsed + 1) / TREAT_STEP) * TREAT_STEP, TREAT_START, TREAT_SLOT_MAX);
    S.treatSlots = fis;
    S.treats = new Array(fis).fill(null);
    for (let i = 0; i < Math.min(fis, rawTreats.length); i++) S.treats[i] = rawTreats[i] || null;
    // 펫 슬롯 하위 호환 : 예전 pets.equipped 문자열 → 1번 슬롯
    const po = o.pets || {};
    const owned = Array.isArray(po.owned) ? po.owned.slice() : ['none'];
    if (!owned.includes('none')) owned.unshift('none');
    let pslots = Array.isArray(po.slots) ? po.slots.slice(0, PET_SLOTS_MAX) : [];
    while (pslots.length < PET_SLOTS_MAX) pslots.push(null);
    if (!pslots[0] && po.equipped && po.equipped !== 'none') pslots[0] = po.equipped;
    let pun = clamp(parseInt(po.unlocked, 10) || 1, 1, PET_SLOTS_MAX);
    for (let i = 1; i < PET_SLOTS_MAX; i++) if (pslots[i] && pslots[i] !== 'none') pun = Math.max(pun, i + 1);
    const pseen = new Set();
    for (let i = 0; i < PET_SLOTS_MAX; i++) {
      const k = pslots[i];
      if (i >= pun || !k || k === 'none' || !owned.includes(k) || pseen.has(k)) { pslots[i] = null; continue; }
      pseen.add(k);
    }
    S.pets = { owned, equipped: pslots[0] || 'none', slots: pslots, unlocked: pun };
    // 스킨 3슬롯 하위 호환 : 예전 skins.equipped 문자열 → 1번 용병 슬롯으로 승계
    const so = o.skins || {};
    const sowned = Array.isArray(so.owned) ? so.owned.slice() : ['rookie'];
    if (!sowned.includes('rookie')) sowned.unshift('rookie');
    let sslots = Array.isArray(so.slots) ? so.slots.slice(0, SKIN_SLOTS_MAX) : [];
    while (sslots.length < SKIN_SLOTS_MAX) sslots.push(null);
    if (!sslots[0] && so.equipped && skinExists(so.equipped) && (so.equipped === 'rookie' || sowned.includes(so.equipped))) sslots[0] = so.equipped;
    const sseen = new Set();
    for (let i = 0; i < SKIN_SLOTS_MAX; i++) {
      const k = sslots[i];
      /* 같은 스킨 중복 장착은 첫 번째 슬롯만 남기고 정리 (구 세이브 호환) */
      if (!k || !skinExists(k) || !(k === 'rookie' || sowned.includes(k)) || sseen.has(k)) { sslots[i] = null; continue; }
      sseen.add(k);
    }
    S.skins = { owned: sowned, slots: sslots, equipped: sslots[0] || 'rookie' };
    return true;
  } catch (e) {
    try { console.warn('[save] load failed:', e && e.message); } catch (_) { /* ignore */ }
    return false;
  }
}

/* ---------- 파생 수치 ---------- */
function skinDef(k) { return SKINS.find(s => s.k === k) || SKINS[0]; }
function skinOwned(k) { return k === 'rookie' || !!(S.skins && Array.isArray(S.skins.owned) && S.skins.owned.includes(k)); }
function skinExists(k) { return SKINS.some(s => s.k === k); }
/* 스킨 보너스 통합 (bonus=화력, b={spd,crit,gold}) */
function skinB(k) { const s = skinDef(k); return Object.assign({ atk: s.bonus || 0 }, s.b || {}); }
/* 보너스 객체 → 읽을 수 있는 문구 (스킨·펫 설명에 공통 사용) */
const BONUS_NM = {
  atk:    { ko: '화력', en: 'Firepower', ja: '火力', zh: '火力' },
  spd:    { ko: '연사', en: 'Fire Rate', ja: '連射', zh: '射速' },
  crit:   { ko: '치명타', en: 'Crit Rate', ja: 'クリティカル', zh: '暴击率' },
  critDmg:{ ko: '치명타 피해', en: 'Crit DMG', ja: 'クリティカルダメージ', zh: '暴击伤害' },
  gold:   { ko: '골드', en: 'Gold', ja: 'ゴールド', zh: '金币' },
  boss:   { ko: '보스 피해', en: 'Boss DMG', ja: 'ボスダメージ', zh: '首领伤害' },
};
function bonusText(b) {
  return Object.keys(b || {}).filter(k => b[k]).map(k => nm4(BONUS_NM[k] || { ko: k, en: k, ja: k, zh: k }) + ' +' + Math.round(b[k] * 100) + '%').join(' · ');
}
function skinName(k) { return nm4(skinDef(k).nm); }
function skinDesc(k) { const d = bonusText(skinB(k)); return d || t('기본 지급'); }

/* ---------- 스킨 슬롯 (용병 1·2·3 각각 개별 장착) ----------
   예전 세이브는 S.skins.equipped 문자열 하나였으므로, slots 배열이 없으면
   1번 용병 슬롯으로 자동 승계한다. 3칸 모두 처음부터 열려 있고(해당 스킨 보유가 조건),
   같은 스킨을 여러 용병에게 중복으로 입히는 것은 허용하지 않는다 — 한 스킨은 한 슬롯만. */
const SKIN_SLOTS_MAX = 3;
function skinSlotList() {
  const sk = S.skins || {};
  let arr = Array.isArray(sk.slots) ? sk.slots.slice(0, SKIN_SLOTS_MAX) : [];
  if (!arr.length && sk.equipped) arr = [sk.equipped];
  while (arr.length < SKIN_SLOTS_MAX) arr.push(null);
  const seen = new Set();
  return arr.map(k => {
    if (!k || !skinExists(k) || !skinOwned(k) || seen.has(k)) return null;
    seen.add(k);
    return k;
  });
}
function ensureSkinSlots() {
  if (!S.skins) S.skins = { owned: ['rookie'], equipped: 'rookie' };
  if (!Array.isArray(S.skins.owned)) S.skins.owned = ['rookie'];
  const list = skinSlotList();
  S.skins.slots = list;
  S.skins.equipped = list[0] || 'rookie';
  return list;
}
/* 장착된 스킨 3개의 보너스 합산 — 전투·스탯 계산에 실제 반영된다 */
function skinBonusSum() {
  const out = { atk: 0, spd: 0, crit: 0, gold: 0, critDmg: 0 };
  for (const k of skinSlotList()) {
    if (!k) continue;
    const b = skinB(k);
    for (const key in out) if (b[key]) out[key] += b[key];
  }
  return out;
}
function petDef(k) { return PETS.find(p => p.k === k) || PETS[0]; }
function petB(k) { return petDef(k).bonus || {}; }
function petName(k) { return nm4(petDef(k).nm); }
function petDesc(k) { const p = petDef(k); if (p.k === 'none') return t('펫 미장착'); return bonusText(p.bonus); }
/* 펫 고유 색상 → rgba 문자열 (색이 없으면 기존 금색 후광) */
function petRgba(def, a) {
  const h = String((def && def.color) || '#ffc45a').replace('#', '');
  const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
  const n = parseInt(full, 16);
  if (!isFinite(n) || full.length !== 6) return 'rgba(255,196,90,' + a + ')';
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
/* ---------- 치명타 상한 정책 (하드캡 제거) ----------
   예전에는 치명타 확률을 75%에서 자르고 간식 등급도 0.75에서 멈춰 두었다.
   이제 100%까지는 그대로 발동 확률로 쓰고, 100%를 넘는 초과분은 버리지 않고
   치명타 피해 배율(초과 ×2.0)로 전환해 간식·펫·스킨 성장이 한 푼도 버려지지 않게 한다. */
const CRIT_MAX = 1.0;            // 실제 치명타 발동 확률 상한(100%)
const CRIT_OVER_TO_DMG = 2.0;    // 100% 초과분 → 추가 치명타 피해 배율
const OFFLINE_MAX_H = 24;        // 오프라인 보상 최대 누적 시간(시간)
function fmtPct(v) {
  const p = Number(v) * 100;
  if (!Number.isFinite(p)) return '∞';
  if (Math.abs(p) >= 10000) return fmt(p) + '%';
  return (Math.round(p * 10) / 10).toString().replace(/\.0$/, '') + '%';
}

function treatStats() {
  let crit = 0.02, dmg = 1;
  const fs = treatSlots();
  for (let i = 0; i < fs; i++) {
    const f = S.treats[i];
    if (f && TREATS[f.grade]) { crit += TREATS[f.grade].crit; dmg += TREATS[f.grade].dmg; }
  }
  crit += petBonusSum('crit');
  dmg += petBonusSum('critDmg');
  const sk = skinBonusSum();
  if (sk.crit) crit += sk.crit;
  if (sk.critDmg) dmg += sk.critDmg;
  const over = Math.max(0, crit - CRIT_MAX);
  return {
    crit: Math.min(crit, CRIT_MAX),
    critRaw: crit,
    critOver: over,
    overDmg: over * CRIT_OVER_TO_DMG,
    critDmg: dmg + over * CRIT_OVER_TO_DMG
  };
}
function atkBuffOn() { return S.buffs.atk > Date.now(); }
function spdBuffOn() { return S.buffs.spd > Date.now(); }
function goldBuffOn() { return S.buffs.gold > Date.now(); }
function prestigeBuffOn() { return (S.prestigeBuffUntil || 0) > Date.now(); }
/* ---------- 설정 토글 ----------
   S.settings = { shake: 화면 흔들림, autoUp: 자동 업그레이드 동작 }
   사운드(S.muted)는 기존 저장값을 그대로 쓴다. */
function settingsOn(k) { return !S.settings || S.settings[k] !== false; }
function ensureSettings() { if (!S.settings) S.settings = { shake: true, autoUp: true }; return S.settings; }
function shakeOn() { return settingsOn('shake'); }
function autoUpOn() { return !!S.ads.autoUpgrade && settingsOn('autoUp'); }

function atkValue() {
  const base = Math.min(MAX_NUM, 100 * Math.pow(1.28, S.stats.atk - 1));
  const perm = 1 + S.perm.atk * 0.25;
  const skin = 1 + (skinBonusSum().atk || 0);
  const pet = 1 + petBonusSum('atk');
  const buff = atkBuffOn() ? 2 : 1;
  const pb = prestigeBuffOn() ? 2 : 1;
  return safeNum(base * perm * skin * pet * buff * pb);
}
function spdValue() { // 100 = 1.0x
  const base = Math.min(MAX_NUM, 100 * Math.pow(1.10, S.stats.spd - 1));
  const perm = 1 + S.perm.spd * 0.08;
  const skin = 1 + (skinBonusSum().spd || 0);
  const pet = 1 + petBonusSum('spd');
  const buff = spdBuffOn() ? 2 : 1;
  const pb = prestigeBuffOn() ? 2 : 1;
  return safeNum(base * perm * skin * pet * buff * pb);
}
function goldValue() {
  const base = Math.min(MAX_NUM, 100 * Math.pow(1.22, S.stats.gld - 1));
  const perm = 1 + S.perm.gld * 0.30;
  const skin = 1 + (skinBonusSum().gold || 0);
  const pet = 1 + petBonusSum('gold');
  const buff = goldBuffOn() ? 2 : 1;
  return safeNum(base * perm * skin * pet * buff);
}
function statCost(lvl) { return Math.min(MAX_NUM, 45 * Math.pow(1.15, lvl - 1)); }
function statCostOf(k) { return safeNum(Math.ceil(statCost(S.stats[k]))); }

/* ---------- 스테이지 템포 정책 (무과금 진행 보호) ----------
   적 1기 처치 시간 = 적 체력 / 분대 DPS. 체력 곡선만 두면 성장이 빨라질 때 스테이지가
   순식간에 지나가고(템포 붕괴), 반대로 스탯 강화를 놓친 무과금은 체력 벽에 막혀
   주간 미션을 못 깨는 문제가 있었다. 그래서 처치 시간에 하한·상한을 둔다.
   · HP_MIN_S  1.9초 — 아무리 강해도 적 1기는 최소 1.9초(스테이지 템포 유지)
   · HP_MAX_S  3.6초 — 스탯을 거의 안 올려도 적 1기는 3.6초를 넘지 않음(진행 정체 방지)
   · BOSS_HP_MUL 14 — 보스 스테이지 체력 = 일반 적의 14배(26배 → 14배, 5스테이지마다 오는 벽 완화)
   · BOSS_HP_MAX_S 44 — 보스도 DPS의 44초를 넘지 않게 상한 */
const HP_MIN_S = 1.9;
const HP_MAX_S = 3.6;
const BOSS_HP_MUL = 14;
const BOSS_HP_MAX_S = 44;
const STAGE_HP_BASE = 380;      // 420 → 380 (스테이지 1 기준)
const STAGE_HP_GROW = 1.55;     // 1.72 → 1.55 (스테이지당 체력 증가)
const STAGE_GOLD_BASE = 60;     // 55 → 60
const STAGE_GOLD_GROW = 1.6;    // 1.58 → 1.6

function gunAt(i) { return S.guns[i] || null; }
function equippedIds() { return S.squad.filter(Boolean); }
function catDamage(gun) {
  if (!gun) return safeNum(atkValue() * 0.5);
  const f = FAMS[gun.fam], gr = GRADES[gun.grade];
  return safeNum(atkValue() * f.dmg * gr.mult);
}
/* ---------- 연사 상한 · 초과분 → 1발 피해 전환 ----------
   프레임당 1발만 쏘면 실제 연사는 초당 60발에서 멈추는데, 적 체력은 '명목 DPS'로 잡혀 있어서
   연사 레벨이 오를수록 적이 지워지지 않고 스테이지가 사실상 막혔다(무과금 주간 미션 불가의 원인).
   이제 초당 90발까지 실제로 쏘고, 그 위의 연사는 1발 피해 배율로 전환한다.
   → 화력·연사 성장이 버려지지 않고, 적 체력 계산과 실제 화력이 일치한다. */
const SHOT_CAP_S = 90;         // 무기 1정의 실제 최대 발사 수(초당) — 30fps 저사양에서도 보장되는 값
const SHOT_MAX_PER_FRAME = 3;  // 프레임당 최대 3발(60fps에서 초당 180발까지 소화)
function gunFireRate(gun) {
  if (!gun || !FAMS[gun.fam]) return { nominal: 0, rate: 0, overMul: 1 };
  const nominal = (spdValue() / 100) / FAMS[gun.fam].rate;   // 스탯이 만든 명목 연사(발/초)
  const rate = Math.min(nominal, SHOT_CAP_S);                // 실제로 발사하는 연사
  return { nominal, rate, overMul: rate > 0 ? nominal / rate : 1 };  // 넘친 연사 → 피해 배율
}
function catDps(gun) {
  if (!gun) return 0;
  const f = FAMS[gun.fam];
  const rate = (spdValue() / 100) / f.rate; // shots per sec
  const per = catDamage(gun) * f.pellets;
  return safeNum(per * rate);
}
function squadDps() {
  let d = 0;
  for (let i = 0; i < S.slotsUnlocked; i++) d += catDps(findGun(S.squad[i]));
  return safeNum(d);
}
function findGun(id) { if (!id) return null; for (const g of S.guns) if (g && g.id === id) return g; return null; }

function prestigeGain() {
  if (S.stage < 10) return 0;
  return Math.max(1, Math.floor(Math.pow(S.stage - 8, 1.75) * 3 + S.bestStage * 0.6));
}
function prestigeCost(lvl) { return 1 + lvl; }

/* ---------- 오디오 ---------- */
const SFX = {
  ctx: null, master: null, muted: false, lastShot: 0, noise: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      // noise buffer
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this.noise = buf;
    } catch (e) { this.ctx = null; }
  },
  ok() { return this.ctx && !this.muted; },
  noiseBurst(dur, freq, q, gain, type) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },
  tone(freq, dur, type, gain, slideTo) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  shot(grade, fam) {
    if (!this.ok()) return;
    const now = performance.now();
    if (now - this.lastShot < 55) return;
    this.lastShot = now;
    const heavy = fam === 'launcher' || fam === 'shotgun' || grade >= 4;
    this.noiseBurst(heavy ? 0.16 : 0.075, heavy ? 260 : 1500 + grade * 220, heavy ? 1.2 : 2.5, heavy ? 0.5 : 0.26, 'lowpass');
    if (grade >= 3) this.tone(70 + grade * 10, 0.12, 'square', 0.12, 40);
  },
  hit() { this.noiseBurst(0.05, 2200, 3, 0.12, 'highpass'); },
  coin() { this.tone(880, 0.06, 'triangle', 0.07, 1320); },
  merge() {
    this.tone(520, 0.10, 'triangle', 0.15, 660);
    setTimeout(() => this.tone(780, 0.12, 'triangle', 0.15, 1040), 70);
    setTimeout(() => this.tone(1170, 0.16, 'sine', 0.13, 1560), 150);
  },
  gacha() {
    this.tone(300, 0.25, 'sawtooth', 0.06, 1200);
    setTimeout(() => this.tone(1400, 0.2, 'sine', 0.1, 1900), 180);
  },
  mergeChain() {
    this.noiseBurst(0.18, 900, 1.4, 0.16, 'bandpass');
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'triangle', 0.1, f * 1.25), i * 70));
  },
  buyTick(lv) {
    const f = 620 + (lv % 12) * 26;
    this.tone(f, 0.05, 'square', 0.045, f * 1.18);
  },
  prestige() {
    [262, 330, 392, 523, 659].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'sine', 0.12, f * 1.5), i * 90));
    this.noiseBurst(0.6, 400, 0.8, 0.25, 'lowpass');
  },
  fail() { this.tone(220, 0.3, 'sawtooth', 0.1, 110); },
  click() { this.tone(660, 0.045, 'square', 0.05, 520); },
  setMute(m) { this.muted = m; }
};

/* ---------- 에셋 ---------- */
const IMG = {};
const ASSETS = {
  assault: 'assets/unit-shiba.png',
  sniper: 'assets/unit-sniper.png',
  heavy: 'assets/unit-corgi.png',
  boss: 'assets/boss-ironboar.png',
  bg: 'assets/bg-jungle.jpg',
  barricade: 'assets/enemy-barricade.png',
  beast: 'assets/enemy-beast.png',
  drone: 'assets/enemy-drone.png',
  coin: 'assets/icon-coin.png',
  dia: 'assets/icon-diamond.png',
};

/* ---------- 자원 아이콘 (직접 제작한 PNG) ----------
   코인·다이아는 텍스트 기호 대신 이 이미지로 표시한다. 모든 화면이 같은 파일을 쓴다. */
const ICONS = {
  coin: 'assets/icon-coin.png',
  dia: 'assets/icon-diamond.png',
};
const ico = (k, cls) => `<img class="ico ${k}${cls ? ' ' + cls : ''}" src="${ICONS[k]}" alt="" draggable="false">`;

/* 적 SPRITE 정의 — h: 높이(px, scale 1 기준), wf: 가로/세로 비, oy: 지면에서 띄운 높이, cy: 그림 중심 높이, r: 피격 반경 */
const ENEMY_ART = {
  barricade: { img: 'barricade', h: 106, wf: 1.227, oy: 0,  cy: 52, r: 38, hp: 116 },
  beast:     { img: 'beast',     h: 84,  wf: 1.221, oy: 0,  cy: 36, r: 32, hp: 94 },
  drone:     { img: 'drone',     h: 64,  wf: 1.601, oy: -30, cy: 32, r: 31, hp: 92 },
};
let assetsReady = false, assetsLoaded = 0;
function loadAssets(onProgress) {
  return new Promise(res => {
    const keys = Object.keys(ASSETS);
    let done = 0;
    keys.forEach(k => {
      const im = new Image();
      const fin = good => {
        if (good) IMG[k] = im; else IMG[k] = null;
        done++; assetsLoaded = done;
        if (typeof onProgress === 'function') { try { onProgress(done, keys.length); } catch (e) { /* ignore */ } }
        if (done === keys.length) { assetsReady = true; res(); }
      };
      im.onload = () => fin(true);
      im.onerror = () => fin(false);
      im.src = ASSETS[k];
    });
  });
}

/* ---------- 토스트 ---------- */
function toast(msg, ms) {
  const w = $('#toastWrap'); if (!w) return;
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  w.appendChild(el);
  while (w.children.length > 3) w.removeChild(w.firstChild);
  setTimeout(() => { el.style.transition = 'opacity .3s, transform .3s'; el.style.opacity = '0'; el.style.transform = 'translateY(-6px)'; setTimeout(() => el.remove(), 320); }, ms || 1700);
}
