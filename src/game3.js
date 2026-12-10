/* =========================================================
   part 3 : UI / 합성 / 패널 / 광고 / 환생 / 부팅
   ========================================================= */
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const weekKey = () => {
  const d = new Date(); const onejan = new Date(d.getFullYear(), 0, 1);
  const w = Math.ceil((((d - onejan) / 86400000) + onejan.getDay() + 1) / 7);
  return d.getFullYear() + '-W' + w;
};

/* ---------- 임무 ---------- */
const DAILY = [
  { k: 'kill',  n: 150, rew: 30, ic: '🪓',
    tm: { ko: '장애물 파괴', en: 'Clear Obstacles', ja: '障害物破壊', zh: '破坏障碍物' },
    sm: { ko: '나무·적 150개 파괴', en: 'Destroy 150 trees / foes', ja: '木・敵を150個破壊', zh: '破坏150棵树或敌人' } },
  { k: 'stage', n: 4,   rew: 45, ic: '🚩',
    tm: { ko: '구역 확보', en: 'Secure Sector', ja: '区域確保', zh: '占领区域' },
    sm: { ko: '스테이지 4회 클리어', en: 'Clear 4 stages', ja: 'ステージ4回クリア', zh: '通关4个关卡' } },
  { k: 'merge', n: 6,   rew: 30, ic: '🔧',
    tm: { ko: '합성 훈련', en: 'Merge Training', ja: '合成訓練', zh: '合成训练' },
    sm: { ko: '총기 6회 합성', en: 'Merge weapons 6 times', ja: '武器を6回合成', zh: '合成武器6次' } },
  { k: 'pull',  n: 3,   rew: 25, ic: '🎰',
    tm: { ko: '보급 수령', en: 'Supply Drop', ja: '補給受領', zh: '领取补给' },
    sm: { ko: '총기 3회 뽑기', en: 'Pull weapons 3 times', ja: '武器ガチャ3回', zh: '抽取武器3次' } },
  { k: 'ad',    n: 1,   rew: 25, ic: '📺',
    tm: { ko: '광고 시청', en: 'Watch an Ad', ja: '広告視聴', zh: '观看广告' },
    sm: { ko: '보상형 광고 1회 시청', en: 'Watch 1 rewarded ad', ja: 'リワード広告を1回視聴', zh: '观看1次激励广告' } },
];
/* 주간 목표는 '무과금 7일 플레이(하루 15~30분)'로 전부 달성 가능한 선에 맞춘다.
   근거·계산은 BALANCE-AUDIT.md 2장과 tests/run_tests.py [40] 참고.
   · 스테이지 70 : 주간 전투 약 23분(보스 14회 포함) · 처치 600 : 70스테이지에서 534 + 파괴 도전
   · 합성 15     : 주간 뽑기 20회(총기 20정)로 만들어지는 최대 합성 수의 75%
   · 보스 5      : 70스테이지에 14회 등장 → 여유 있게 달성 */
const WEEKLY = [
  { k: 'stage', n: 70, rew: 520, ic: '🏅',
    tm: { ko: '전선 확장', en: 'Push the Line', ja: '戦線拡大', zh: '扩展战线' },
    sm: { ko: '스테이지 70회 클리어', en: 'Clear 70 stages', ja: 'ステージ70回クリア', zh: '通关70个关卡' } },
  { k: 'kill',  n: 600, rew: 280, ic: '🪓',
    tm: { ko: '대량 파괴', en: 'Mass Destruction', ja: '大量破壊', zh: '大量破坏' },
    sm: { ko: '나무·적 600개 파괴', en: 'Destroy 600 trees / foes', ja: '木・敵を600個破壊', zh: '破坏600棵树或敌人' } },
  { k: 'merge', n: 15,  rew: 180, ic: '⚙️',
    tm: { ko: '무기 개조', en: 'Weapon Overhaul', ja: '武器改造', zh: '武器改造' },
    sm: { ko: '총기 15회 합성', en: 'Merge weapons 15 times', ja: '武器を15回合成', zh: '合成武器15次' } },
  { k: 'pull',  n: 20,  rew: 170, ic: '🎰',
    tm: { ko: '대량 보급', en: 'Bulk Supply', ja: '大量補給', zh: '大量补给' },
    sm: { ko: '총기 20회 뽑기', en: 'Pull weapons 20 times', ja: '武器ガチャ20回', zh: '抽取武器20次' } },
  { k: 'boss',  n: 5,   rew: 380, ic: '💀',
    tm: { ko: '보스 사냥', en: 'Boss Hunt', ja: 'ボス狩り', zh: '首领狩猎' },
    sm: { ko: '보스 5회 처치', en: 'Defeat 5 bosses', ja: 'ボスを5回撃破', zh: '击败5个首领' } },
];
function missionTitle(d) { return nm4(d.tm); }
function missionSub(d) { return nm4(d.sm); }
const Missions = {
  add(k, n) {
    checkReset();
    S.missions.daily[k] = (S.missions.daily[k] || 0) + n;
    S.missions.weekly[k] = (S.missions.weekly[k] || 0) + n;
    UI.dotCheck();
  },
  progress(def, weekly) {
    const m = weekly ? S.missions.weekly : S.missions.daily;
    return Math.min(def.n, m[def.k] || 0);
  },
  claimable(def, weekly) {
    const claimed = weekly ? S.missions.claimedW : S.missions.claimedD;
    return !claimed[def.k] && this.progress(def, weekly) >= def.n;
  },
};
function checkReset() {
  const dk = todayKey(), wk = weekKey();
  if (S.missions.dailyKey !== dk) { S.missions.dailyKey = dk; S.missions.daily = {}; S.missions.claimedD = {}; }
  if (S.missions.weeklyKey !== wk) { S.missions.weeklyKey = wk; S.missions.weekly = {}; S.missions.claimedW = {}; }
  // 주간 미션 키를 보장한다 — 기존 세이브의 진행도는 키별로 그대로 유지된다
  if (!S.missions.weekly || typeof S.missions.weekly !== 'object') S.missions.weekly = {};
  if (!S.missions.claimedW || typeof S.missions.claimedW !== 'object') S.missions.claimedW = {};
  for (const d of WEEKLY) if (typeof S.missions.weekly[d.k] !== 'number') S.missions.weekly[d.k] = 0;
}

/* ---------- 광고 ---------- */
// ⚠️ 출시 전 여기 3개 ID를 실제 AdMob ID로 교체하세요 (README-STORE.md 4장)
const AD_CONFIG = {
  testMode: true,
  appId: 'ca-app-pub-3940256099942544~3347511713',
  rewardedUnitId: 'ca-app-pub-3940256099942544/5224354917',
  bannerUnitId: 'ca-app-pub-3940256099942544/6300978111',
  interstitialUnitId: '',
  bannerEnabled: true
};
const Ads = {
  busy: false,
  show(type, onReward) {
    if (S.ads.removed) {
      toast(t('광고 제거 패스 · 보상 즉시 지급'));
      onReward();
      return;
    }
    Missions.add('ad', 1); S.stats_total.ads++;
    // 네이티브 AdMob 브리지 계약: showRewarded(unitId, type) -> window.__onRewardedAd(type, ok)
    if (window.AdMobBridge && typeof window.AdMobBridge.showRewarded === 'function') {
      try {
        this.pending = { type, onReward };
        window.__onRewardedAd = (kind, ok) => {
          const p = this.pending; this.pending = null;
          if (!p) return;
          if (ok) p.onReward();
          else toast(t('광고를 끝까지 시청해야 보상을 받습니다'));
        };
        window.AdMobBridge.showRewarded(AD_CONFIG.rewardedUnitId, type);
        return;
      } catch (e) { this.pending = null; }
    }
    this.mock(type, onReward);
  },
  mock(type, onReward) {
    const ov = $('#overlay');
    let left = 5;
    // 광고 모달로 덮기 전에 현재 팝업 스크롤 위치를 기억
    rememberSheetScroll();
    SheetMemo.live = false;
    ov.innerHTML = `
      <div class="adbox">
        <div class="adstage">
          <div class="adtag">AD</div>
          <div class="adsim">${t('택티컬 냥용병단 · 보상형 광고')}</div>
          <div class="adsmall">${t('시청 완료 시 보상이 지급됩니다 (5초)')}</div>
          <div class="adsmall" style="font-size:13px;font-weight:900;color:#fde047">${typeLabel(type)}</div>
        </div>
        <div class="adbar"><i id="adProg"></i></div>
        <div class="adfoot">
          <span class="cnt" id="adCnt">${t('5초')}</span>
          <div class="grow"></div>
          <button class="btn ghost" id="adSkip" style="padding:9px 13px;font-size:12.5px">${t('닫기')}</button>
          <button class="btn primary" id="adGet" style="padding:9px 15px;font-size:12.5px" disabled>${t('보상 받기')}</button>
        </div>
      </div>`;
    ov.classList.add('on');
    SFX.click();
    const t0 = performance.now();
    const tick = () => {
      const el = (performance.now() - t0) / 1000;
      const remain = Math.max(0, 5 - el);
      const prog = $('#adProg'), cnt = $('#adCnt');
      if (prog) prog.style.width = Math.min(100, el / 5 * 100) + '%';
      if (cnt) cnt.textContent = remain > 0 ? Math.ceil(remain) + t('초') : t('보상 준비 완료');
      if (remain <= 0) {
        const g = $('#adGet'); if (g) g.disabled = false;
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    $('#adSkip').onclick = () => { ov.classList.remove('on'); ov.innerHTML = ''; toast(t('보상을 받지 못했습니다')); };
    $('#adGet').onclick = () => {
      ov.classList.remove('on'); ov.innerHTML = '';
      onReward();
    };
    $('#adGet').addEventListener('click', () => {});
  }
};
function typeLabel(kind) {
  return t({ mine: '보석 광산 보상 4배', atk: '5분 화력 2배', spd: '5분 연사 2배', gold: '5분 골드 2배', prestige: '환생 포인트 3배', treat: '무료 간식 뽑기' }[kind] || '보상');
}

/* ---------- 상점 / Google Play 결제 ----------
   SKU 체계 ─ 여기 키가 Play Console에 등록하는 제품 ID 그대로다.
     kind:'consumable'  다이아 패키지 · 지급한 뒤 consume(소모)해서 다시 살 수 있게 한다
     kind:'entitlement' 영구 상품   · acknowledge만 하고 consume하지 않는다(복원 대상)
   네이티브 계약(Capacitor Android 브리지 — android-native/StoreBridge.java)
     JS -> native : StoreBridge.purchase(productId) / restore() / finish(productId, consume) / queryProducts()
     native -> JS : window.__onStorePurchase({productId,state,purchaseToken,orderId,code,message})
                    window.__onStoreRestore({owned:[{productId,purchaseToken}]})
                    window.__onStoreProducts([{productId,price,title}])
                    window.__onStoreError({productId,code,message})
     state: 'purchased' | 'pending' | 'canceled' | 'error'
*/
const STORE_CONFIG = {
  // 네이티브 브리지가 없는 '브라우저 시험판'에서만 모의 결제를 허용한다.
  // Capacitor 앱에서는 브리지가 없으면 결제 대신 안내만 띄운다(무료 지급 사고 방지).
  mockInBrowser: true,
  pendingTimeoutMs: 120000,
};
const STORE = {
  catm_noads: {
    kind: 'entitlement', ic: '🚫', price: '₩15,000',
    nm: { ko: '광고 제거 패스', en: 'No-Ads Pass', ja: '広告なしパス', zh: '免广告通行证' },
    ds: { ko: '모든 보상형 광고를 5초 없이 즉시 수령 · 배너 제거', en: 'Claim every rewarded ad instantly, no 5-second wait · removes the banner', ja: 'すべてのリワード広告を5秒待たずに即受け取り・バナー削除', zh: '不用等5秒即可立即领取所有激励广告奖励 · 移除横幅' },
  },
  catm_autoupgrade: {
    kind: 'entitlement', ic: '⚙️', price: '₩9,000',
    nm: { ko: '자동 업그레이드', en: 'Auto Upgrade', ja: '自動アップグレード', zh: '自动升级' },
    ds: { ko: '골드가 쌓이면 화력·연사·수금 자동 강화', en: 'Auto-upgrades Firepower, Fire Rate and Gold as gold builds up', ja: 'ゴールドが貯まると火力・連射・獲得金を自動強化', zh: '金币累积时自动强化火力、射速和金币收益' },
  },
  catm_dia_1200: {
    kind: 'consumable', grant: 1200,
    nm: { ko: '다이아 1,200', en: '1,200 Diamonds', ja: 'ダイヤ 1,200', zh: '钻石 1,200' },
    ds: { ko: '총기 뽑기 120회분', en: '120 weapon pulls', ja: '武器ガチャ120回分', zh: '可抽取武器120次' },
    price: '₩3,300',
  },
  catm_dia_3200: {
    kind: 'consumable', grant: 3200, bonus: 200,
    nm: { ko: '다이아 3,200', en: '3,200 Diamonds', ja: 'ダイヤ 3,200', zh: '钻石 3,200' },
    ds: { ko: '총기 뽑기 320회분 (보너스 200)', en: '320 weapon pulls (+200 bonus)', ja: '武器ガチャ320回分（ボーナス200）', zh: '可抽取武器320次（赠送200）' },
    price: '₩8,800',
  },
  catm_dia_8000: {
    kind: 'consumable', grant: 8000, bonus: 800,
    nm: { ko: '다이아 8,000', en: '8,000 Diamonds', ja: 'ダイヤ 8,000', zh: '钻石 8,000' },
    ds: { ko: '총기 뽑기 800회분 (보너스 800)', en: '800 weapon pulls (+800 bonus)', ja: '武器ガチャ800回分（ボーナス800）', zh: '可抽取武器800次（赠送800）' },
    price: '₩22,000',
  },
  catm_dia_20000: {
    kind: 'consumable', grant: 20000, bonus: 3000,
    nm: { ko: '다이아 20,000', en: '20,000 Diamonds', ja: 'ダイヤ 20,000', zh: '钻石 20,000' },
    ds: { ko: '총기 뽑기 2,000회분 (보너스 3,000)', en: '2,000 weapon pulls (+3,000 bonus)', ja: '武器ガチャ2,000回分（ボーナス3,000）', zh: '可抽取武器2,000次（赠送3,000）' },
    price: '₩55,000',
  },
  catm_dia_40000: {
    kind: 'consumable', grant: 40000, bonus: 7000,
    nm: { ko: '다이아 40,000', en: '40,000 Diamonds', ja: 'ダイヤ 40,000', zh: '钻石 40,000' },
    ds: { ko: '총기 뽑기 4,000회분 (보너스 7,000)', en: '4,000 weapon pulls (+7,000 bonus)', ja: '武器ガチャ4,000回分（ボーナス7,000）', zh: '可抽取武器4,000次（赠送7,000）' },
    price: '₩110,000',
  },
};
function skuName(sku) { const p = STORE[sku]; return p ? nm4(p.nm) : sku; }
function skuDesc(sku) { const p = STORE[sku]; return p ? nm4(p.ds) : ''; }
/* 상품 노출 순서 — 패스 · 기능 · 다이아 */
const STORE_ORDER = ['catm_noads', 'catm_autoupgrade', 'catm_dia_1200', 'catm_dia_3200',
  'catm_dia_8000', 'catm_dia_20000', 'catm_dia_40000'];
const STORE_DIA_SKUS = STORE_ORDER.filter(k => STORE[k].kind === 'consumable');
const STORE_ERR = {
  USER_CANCELED: '결제를 취소했습니다',
  ITEM_ALREADY_OWNED: '이미 보유한 상품입니다',
  BILLING_UNAVAILABLE: '이 기기에서는 결제를 사용할 수 없습니다',
  SERVICE_DISCONNECTED: '스토어 연결이 끊겼습니다 · 잠시 후 다시 시도해 주세요',
  SERVICE_UNAVAILABLE: '스토어가 응답하지 않습니다 · 잠시 후 다시 시도해 주세요',
  ITEM_UNAVAILABLE: '현재 판매하지 않는 상품입니다',
  DEVELOPER_ERROR: '결제 설정 오류입니다 · 잠시 후 다시 시도해 주세요',
  NETWORK_ERROR: '네트워크 오류입니다 · 연결을 확인해 주세요',
  BRIDGE_ERROR: '결제 모듈을 여는 데 실패했습니다',
};

function storeBridge() {
  const b = window.StoreBridge;
  return (b && typeof b.purchase === 'function') ? b : null;
}
function isNativeApp() {
  try { return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()); }
  catch (e) { return false; }
}
/* 브리지가 보내는 값은 객체 또는 JSON 문자열 둘 다 받는다 */
function storeParse(v) {
  if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } }
  return v || null;
}
function storeErrText(code) { return t(STORE_ERR[code] || '결제를 완료하지 못했습니다'); }

const Store = {
  pendingSku: null,
  pendingAt: 0,
  timer: 0,
  mockSku: null,

  owns(sku) {
    const p = STORE[sku];
    return !!(p && p.kind === 'entitlement' && S.store && S.store.owned.indexOf(sku) >= 0);
  },
  priceOf(sku) {
    const p = STORE[sku];
    return p ? (p.storePrice || p.price) : '';
  },

  /* ---------- 구매 시작 ---------- */
  buy(sku) {
    const p = STORE[sku];
    if (!p) { toast(t('알 수 없는 상품입니다')); return; }
    if (this.pendingSku) { toast(t('결제가 진행 중입니다 · 잠시만 기다려 주세요')); return; }
    if (p.kind === 'entitlement' && this.owns(sku)) { toast(t('이미 보유한 상품입니다')); SFX.click(); return; }
    const bridge = storeBridge();
    if (bridge) {
      this.pendingSku = sku; this.pendingAt = Date.now(); this.armTimeout();
      toast(t('Google Play 결제창을 여는 중...'));
      try { bridge.purchase(sku); }
      catch (e) { this.clearPending(); toast(storeErrText('BRIDGE_ERROR')); }
      return;
    }
    // 브리지가 없는 네이티브 앱: 결제 모듈이 없는 상태이므로 무료 지급하지 않는다
    if (isNativeApp() || !STORE_CONFIG.mockInBrowser) {
      toast(t('스토어 결제 모듈을 불러오지 못했습니다 · 잠시 후 다시 시도해 주세요'), 2400);
      SFX.fail();
      return;
    }
    this.mockSheet(sku);
  },

  /* ---------- 웹 폴백: 확인 창만 띄우고 실제 과금은 없다 ---------- */
  mockSheet(sku) {
    const p = STORE[sku];
    const ov = $('#overlay');
    rememberSheetScroll();
    SheetMemo.live = false;
    ov.innerHTML = `
      <div class="sheet" style="max-width:340px">
        <div class="shead"><h3>${t('구매 확인')}</h3><span class="sub">${t('브라우저 시험판 · 모의 결제')}</span></div>
        <div class="sbody">
          <div class="item"><div class="ic">${p.kind === 'consumable' ? ico('dia') : p.ic}</div>
            <div class="grow"><div class="tt">${skuName(sku)}</div><div class="ss">${skuDesc(sku)}</div></div>
            <div class="rew">${this.priceOf(sku)}</div></div>
          <div class="tiny">${t('※ 브라우저 시험판에서는 실제 결제가 발생하지 않습니다. Play 스토어 빌드에서는 Google Play 결제창이 열리고, 영수증 확인 후 아이템이 지급됩니다.')}</div>
          <div class="row">
            <button class="btn ghost grow" data-act="close">${t('취소')}</button>
            <button class="btn primary grow" data-act="confirmBuy" data-arg="${sku}">${t('구매하기')}</button>
          </div>
        </div>
      </div>`;
    ov.classList.add('on');
    this.mockSku = sku;
  },
  mockApprove(sku) {
    this.mockSku = null;
    const p = STORE[sku];
    if (!p) return;
    this.fulfill(sku, { productId: sku, purchaseToken: 'mock-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), orderId: 'MOCK' });
    // 확인 창을 상점 화면으로 되돌린다 (지급 결과가 바로 보이도록)
    Panel.shop();
  },

  /* ---------- 네이티브 결과 처리 ---------- */
  onPurchase(res) {
    res = storeParse(res);
    if (!res) return;
    const sku = res.productId || this.pendingSku;
    const p = STORE[sku];
    this.clearPending();
    if (!p) { toast(t('알 수 없는 상품의 결제 결과입니다')); return; }
    const state = res.state || (res.ok ? 'purchased' : 'error');
    if (state === 'purchased') { this.fulfill(sku, res); this.refreshShop(); return; }
    if (state === 'pending') {
      this.pendingSku = sku; this.pendingAt = Date.now(); this.armTimeout();
      toast(t('결제 승인 대기 중입니다 · 완료되면 자동으로 지급됩니다'), 2600);
      return;
    }
    if (state === 'canceled' || res.code === 'USER_CANCELED') { toast(storeErrText('USER_CANCELED')); SFX.click(); return; }
    if (res.code === 'ITEM_ALREADY_OWNED') {
      if (p.kind === 'entitlement') this.grantEntitlement(sku);
      toast(storeErrText('ITEM_ALREADY_OWNED'));
      this.refreshShop();
      return;
    }
    toast(storeErrText(res.code) + (res.message ? ' (' + res.message + ')' : ''), 2600);
    SFX.fail();
  },
  onRestore(res) {
    res = storeParse(res);
    const quiet = !!this.silentRestore;
    this.silentRestore = false;
    const list = Array.isArray(res) ? res : ((res && (res.owned || res.items)) || []);
    let granted = 0, consumables = 0;
    (Array.isArray(list) ? list : []).forEach(it => {
      const sku = it && (it.productId || it.sku) || it;
      const token = (it && (it.purchaseToken || it.token)) || '';
      const p = STORE[sku];
      if (!p) return;
      if (p.kind === 'entitlement') {
        if (!this.owns(sku)) { this.grantEntitlement(sku, true); granted++; }
      } else if (token && (S.store.tokens || []).indexOf(token) < 0) {
        // 지급 전에 앱이 꺼진 소모품 — 영수증이 남아 있으므로 지급하고 소모 처리
        if (this.fulfill(sku, { productId: sku, purchaseToken: token })) consumables++;
      }
    });
    if (granted || consumables) save();
    UI.syncAll();
    if (!quiet) toast(granted || consumables ? t('구매 복원 완료 · ') + (granted + consumables) + t('건') : t('복원할 구매가 없습니다'));
    this.refreshShop();
  },
  onProducts(res) {
    const list = (res && (res.products || res)) || [];
    if (!Array.isArray(list)) return;
    list.forEach(it => {
      const p = STORE[it.productId || it.sku];
      if (p && (it.price || it.formattedPrice)) p.storePrice = it.price || it.formattedPrice;
    });
    this.refreshShop();
  },
  onError(res) {
    res = storeParse(res) || {};
    this.clearPending();
    if (res.code === 'USER_CANCELED') { toast(storeErrText('USER_CANCELED')); return; }
    toast(storeErrText(res.code), 2400);
    SFX.fail();
  },

  /* ---------- 지급 ---------- */
  fulfill(sku, res) {
    const p = STORE[sku];
    if (!p) return false;
    const token = (res && (res.purchaseToken || res.token)) || '';
    if (token && (S.store.tokens || []).indexOf(token) >= 0) {
      toast(t('이미 지급된 결제입니다'));
      this.finish(sku, p);
      return false;
    }
    if (token) S.store.tokens = (S.store.tokens || []).concat([token]).slice(-60);
    if (p.kind === 'consumable') {
      S.dia = clampGold(S.dia + p.grant);
      S.store.bought = (S.store.bought || 0) + 1;
      toast(skuName(sku) + t(' 지급 · 다이아 +') + fmtInt(p.grant), 2200);
    } else {
      this.grantEntitlement(sku);
    }
    UI.syncAll(); save();
    this.finish(sku, p);
    return true;
  },
  grantEntitlement(sku, silent) {
    if (!S.store.owned) S.store.owned = [];
    if (S.store.owned.indexOf(sku) < 0) S.store.owned.push(sku);
    if (sku === 'catm_noads') { S.ads.removed = true; if (!silent) toast(t('광고 제거 패스 적용 · 보상 즉시 수령')); }
    if (sku === 'catm_autoupgrade') { S.ads.autoUpgrade = true; ensureSettings().autoUp = true; if (!silent) toast(t('자동 업그레이드가 활성화되었습니다')); }
    UI.syncAll(); save();
  },
  /* native: 소모품은 consume, 영구 상품은 acknowledge (브리지가 없으면 무시) */
  finish(sku, p) {
    const bridge = storeBridge();
    if (!bridge || typeof bridge.finish !== 'function') return;
    try { bridge.finish(sku, !!(p && p.kind === 'consumable')); } catch (e) { }
  },
  restore(silent) {
    const bridge = storeBridge();
    if (!bridge || typeof bridge.restore !== 'function') {
      if (!silent) toast(isNativeApp() ? t('스토어 결제 모듈을 불러오지 못했습니다') : t('브라우저 시험판에서는 복원할 구매가 없습니다'));
      return;
    }
    this.silentRestore = !!silent;
    try { bridge.restore(); } catch (e) { if (!silent) toast(storeErrText('BRIDGE_ERROR')); }
  },
  queryProducts() {
    const bridge = storeBridge();
    if (!bridge || typeof bridge.queryProducts !== 'function') return;
    try { bridge.queryProducts(); } catch (e) { }
  },
  /* 결제 대기 시간 초과 — 응답이 없으면 잠금을 풀어 다시 시도할 수 있게 한다 */
  armTimeout() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.pendingSku) return;
      this.clearPending();
      toast(t('결제 응답이 없습니다 · 잠시 후 다시 시도해 주세요'), 2400);
      this.refreshShop();
    }, STORE_CONFIG.pendingTimeoutMs);
  },
  clearPending() {
    this.pendingSku = null;
    this.pendingAt = 0;
    clearTimeout(this.timer);
    this.timer = 0;
  },
  isShopOpen() {
    const h = $('#overlay .shead h3');
    return !!(h && h.textContent.indexOf(t('상점')) === 0);
  },
  refreshShop() {
    UI.syncAll();
    if (this.isShopOpen()) Panel.shop();
  },
};
/* 브리지 -> JS 진입점 (계약 고정) */
window.__onStorePurchase = res => Store.onPurchase(res);
window.__onStoreRestore = res => Store.onRestore(res);
window.__onStoreProducts = res => Store.onProducts(res);
window.__onStoreError = res => Store.onError(res);
/* 저장된 보유 상품을 실제 혜택에 반영 (세이브 로드 후 · 앱 시작 시) */
function applyStoreEntitlements() {
  if (!S.store || typeof S.store !== 'object') S.store = { owned: [], tokens: [], bought: 0 };
  if (!Array.isArray(S.store.owned)) S.store.owned = [];
  if (!Array.isArray(S.store.tokens)) S.store.tokens = [];
  if (S.store.owned.indexOf('catm_noads') >= 0) S.ads.removed = true;
  if (S.store.owned.indexOf('catm_autoupgrade') >= 0) S.ads.autoUpgrade = true;
  // 구 세이브(패스 플래그만 있던 시절) 호환
  if (S.ads.removed && S.store.owned.indexOf('catm_noads') < 0) S.store.owned.push('catm_noads');
  if (S.ads.autoUpgrade && S.store.owned.indexOf('catm_autoupgrade') < 0) S.store.owned.push('catm_autoupgrade');
}

/* ---------- 아이템 헬퍼 ---------- */
function grantDia(n, why) {
  S.dia += n;
  toast((why ? why + ' · ' : '') + t('다이아 +') + fmtInt(n));
  UI.syncHud();
}

/* ---------- 인벤토리 칸 ---------- */
function usedSlots() {
  let n = 0; const m = invSlots();
  for (let i = 0; i < m; i++) if (S.guns[i]) n++;
  return n;
}
function freeSlots() { return invSlots() - usedSlots(); }
function freeSlotIndex() {
  const m = invSlots();
  for (let i = 0; i < m; i++) if (!S.guns[i]) return i;
  return -1;
}
/* 칸 확장 후에도 갖고 있는 총기가 유지되도록 42칸 배열은 그대로 두고 보이는 칸만 늘린다 */
function expandInventory(silent) {
  const nx = nextSlotTier();
  if (!nx) { toast(t('인벤토리가 이미 최대(') + INV_MAX + t('칸)입니다')); return false; }
  if (S.dia < nx.cost) { toast(t('다이아 ') + nx.cost + t('개가 필요합니다')); SFX.fail(); return false; }
  S.dia -= nx.cost;
  const prev = S.invSlots;
  S.invSlots = nx.slots;
  UI.invPage = Math.floor(prev / INV_PAGE);
  UI.buildGrid(); UI.syncAll(); save();
  SFX.prestige();
  if (!silent) toast(t('무기 인벤토리 ') + nx.slots + t('칸으로 확장 · -') + nx.cost + t(' 다이아'), 2200);
  return true;
}

/* 간식 창고 칸 확장 구매 (4칸 단위 · 최대 24칸) */
function expandVault(silent) {
  const nx = nextTreatSlotTier();
  if (!nx) { toast(t('간식 창고가 이미 최대(') + TREAT_SLOT_MAX + t('칸)입니다')); return false; }
  if (S.dia < nx.cost) { toast(t('다이아 ') + nx.cost + t('개가 필요합니다')); SFX.fail(); return false; }
  S.dia -= nx.cost;
  S.treatSlots = nx.slots;
  syncTreatArray();
  UI.syncAll(); save();
  SFX.prestige();
  if (!silent) toast(t('간식 창고 ') + nx.slots + t('칸으로 확장 · -') + nx.cost + t(' 다이아'), 2200);
  return true;
}

/* 펫을 지정 슬롯에 장착 (i<0이면 빈 슬롯 자동) */
function setPetSlot(i, k) {
  const slots = ensurePetSlots();
  const un = petSlotsUnlocked();
  const isPet = k && k !== 'none';
  if (isPet && !S.pets.owned.includes(k)) { toast(t('아직 보유하지 않은 펫입니다')); return false; }
  /* 한 펫은 한 슬롯만 — 다른 슬롯에 이미 있으면 중복 장착을 막는다 */
  const dup = isPet ? slots.indexOf(k) : -1;
  if (dup >= 0) {
    const target = (i >= 0 && i < un) ? i : UI.petSlot;
    if (target === dup) { toast(petName(k) + t(' 은(는) 이미 ') + (dup + 1) + t('번 슬롯에 있습니다')); SFX.fail(); }
    else { toast(petName(k) + t(' 은(는) 이미 ') + (dup + 1) + t('번 슬롯에 있습니다'), 2000); SFX.fail(); }
    return false;
  }
  let idx = (i >= 0 && i < un) ? i : -1;
  if (idx < 0) idx = slots.findIndex((v, j) => j < un && !v);
  // 슬롯이 모두 차 있으면 선택한 슬롯을 교체한다
  if (idx < 0) idx = (UI.petSlot >= 0 && UI.petSlot < un) ? UI.petSlot : 0;
  for (let j = 0; j < slots.length; j++) if (j !== idx && slots[j] === k) slots[j] = null;
  slots[idx] = isPet ? k : null;
  S.pets.equipped = slots[0] || 'none';
  return true;
}

/* 스탯 버튼 더블탭 감지용 */
const StatTap = { k: '', t: 0 };
/* 더블탭으로 연 최대 구매 계획 (팝업과 실행이 같은 값을 쓰도록 보관) */
let STATMAX = null;
const STAT_LABEL = { atk: '화력', spd: '연사', gld: '수금' };
/* 현재 골드로 올릴 수 있는 최대 레벨 계산 (안전 상한 20,000레벨) */
function statMaxPlan(k) {
  const from = S.stats[k];
  const gold = clampGold(S.gold);
  let lv = from, spent = 0, cnt = 0;
  while (cnt < 20000) {
    const c = safeNum(Math.ceil(statCost(lv + 1)));
    if (!Number.isFinite(c) || c <= 0) break;
    if (spent + c > gold) break;
    spent += c; lv++; cnt++;
  }
  return { k, from, to: lv, cnt, totalCost: spent };
}

/* ---------- 길게 눌러 연속 강화 ----------
   탭 1회 = 1회 강화, 280ms 이상 누르고 있으면 65ms 간격(최대 30ms까지 가속)으로
   골드/환생 포인트가 바닥날 때까지 연속 강화. */
const Hold = {
  timer: 0, ticker: 0, el: null, step: null, n: 0, t0: 0, onEnd: null, did: 0,
  start(el, step, onEnd) {
    this.stop();
    this.el = el; this.step = step; this.onEnd = onEnd || null;
    this.n = 0; this.did = 0; this.t0 = performance.now();
    el.classList.add('holding');
    const ok = this.fire(false);
    if (!ok) { this.el.classList.remove('holding'); this.el = null; this.step = null; this.onEnd = null; return; }
    this.timer = setTimeout(() => this.tick(), 280);
  },
  fire(quiet) {
    if (!this.step) return false;
    const ok = this.step(quiet);
    if (ok) { this.n++; this.did++; }
    return ok;
  },
  tick() {
    if (!this.el) return;
    const ok = this.fire(true);
    if (!ok) { this.stop(); return; }
    const held = performance.now() - this.t0;
    const gap = held > 1600 ? 30 : held > 900 ? 46 : 65;
    this.ticker = setTimeout(() => this.tick(), gap);
  },
  stop() {
    clearTimeout(this.timer); clearTimeout(this.ticker);
    this.timer = this.ticker = 0;
    const el = this.el, cb = this.onEnd, did = this.did;
    this.el = null; this.step = null; this.onEnd = null; this.did = 0;
    if (el) {
      el.classList.remove('holding');
      if (did >= 1) el.dataset.heldAt = String(Date.now());
    }
    if (did && cb) cb(did);
  },
};
if (typeof window !== 'undefined') {
  window.addEventListener('pointerup', () => Hold.stop());
  window.addEventListener('pointercancel', () => Hold.stop());
  window.addEventListener('blur', () => Hold.stop());
}
function bindHold(el, step, onEnd) {
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startHoldFrom(e, el, step, onEnd);
  });
  el.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'touch' && Hold.el === el && el.isConnected) Hold.stop();
  });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
/* 누른 지점에서 26px 이상 미끄러지면 연속 강화를 멈춘다(스크롤/드래그 의도) */
function startHoldFrom(e, el, step, onEnd) {
  if (!el || el.disabled) return;
  e.preventDefault();
  Hold.start(el, step, onEnd);
  const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
  const off = () => {
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', off);
    window.removeEventListener('pointercancel', off);
  };
  const mv = ev => {
    if (ev.pointerId !== pid) return;
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 26) { Hold.stop(); off(); }
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', off);
  window.addEventListener('pointercancel', off);
}

/* ---------- UI 본체 ---------- */
const UI = {
  sel: -1,       // 인벤토리 선택
  petSlot: 0,    // 펫 장착 대상 슬롯
  skinSlot: 0,   // 스킨 장착 대상 용병 슬롯 (0·1·2)
  setTab: 'config', // 설정·도움말 팝업의 현재 탭
  invPage: 0,    // 인벤토리 페이지(0 = 1~100칸)
  drag: null,
  stageCache: '',

  init() {
    this.syncAll();
    this.buildGrid();
    this.bind();
    this.renderSquad();
  },

  /* ---- HUD ---- */
  syncHud() {
    const b = $('#adBanner');
    if (b) b.classList.toggle('off', !AD_CONFIG.bannerEnabled || S.ads.removed);
    $('#goldTxt').textContent = fmt(S.gold);
    $('#diaTxt').textContent = fmtInt(S.dia);
    $('#btnSound').innerHTML = S.muted ? '&#128263;' : '&#128266;';
    $('#btnSound').classList.toggle('on', !S.muted);
  },
  syncStage() {
    const sub = ((S.stage - 1) % 4) + 1;
    $('#stageLabel').textContent = 'STAGE ' + S.stage + '-' + sub;
    const pct = S.kills / S.killsNeed * 100;
    $('#stageBar').style.width = clamp(pct, 0, 100) + '%';
    $('#stagePct').textContent = Math.floor(clamp(pct, 0, 100)) + '%';
    $('#stageTopSub').textContent = 'SECTOR ' + (1 + Math.floor((S.stage - 1) / 5)) + ' · Lv.' + Math.max(1, Math.floor(S.stage / 5) + 1);
    const mn = $('#mapName');
    if (mn && mn.firstElementChild) mn.firstElementChild.textContent = t('밀림 전선 ');
    else if (mn) mn.textContent = t('밀림 전선 ');
  },
  syncStats() {
    $('#atkVal').textContent = fmt(atkValue());
    $('#atkLv').textContent = S.stats.atk;
    $('#atkCost').textContent = fmt(statCostOf('atk'));
    $('#spdVal').textContent = fmt(spdValue());
    $('#spdLv').textContent = S.stats.spd;
    $('#spdCost').textContent = fmt(statCostOf('spd'));
    $('#gldVal').textContent = fmt(goldValue());
    $('#gldLv').textContent = S.stats.gld;
    $('#gldCost').textContent = fmt(statCostOf('gld'));
    $$('.stat').forEach(el => {
      const k = el.dataset.stat;
      const can = S.gold >= statCostOf(k);
      el.classList.toggle('can', can);
      el.querySelector('.scost').classList.toggle('nope', !can);
    });
    const pg = prestigeGain();
    const bp = $('#btnPrestige');
    bp.classList.toggle('ready', pg > 0);
    bp.innerHTML = pg > 0 ? t('환생 +') + fmtInt(pg) : t('환생');
  },
  syncCats() {
    for (let i = 0; i < 3; i++) {
      const slot = $('#slot' + i);
      if (!slot) continue;
      const g = findGun(S.squad[i]);
      const unlocked = i < S.slotsUnlocked;
      slot.classList.toggle('locked', !unlocked);
      if (!unlocked) {
        const cost = i === 1 ? 150 : 400;
        slot.innerHTML = `<div class="lockicon"><b>${t('분대 슬롯')} ${i + 1}</b>${cost}${ico('dia')} ${t('해금')}</div>`;
        continue;
      }
      const ART = ['assault', 'sniper', 'heavy'];
      const portrait = ASSETS[ART[i]] ? `<img src="${ASSETS[ART[i]]}" alt="" style="filter:drop-shadow(0 2px 3px #000) hue-rotate(${(skinSlotList()[i] ? (skinDef(skinSlotList()[i]).hue || 0) : 0)}deg) saturate(1.15)">` : '';
      slot.innerHTML = `
        <div class="portrait">${portrait}</div>
        <div class="gname">${g ? famShort(g.fam) : t('맨손')}</div>
        ${g ? `<span class="badge grade-${GRADES[g.grade].k}">${gLb(GRADES[g.grade])}</span>` : '<span class="badge none">—</span>'}
        <div class="gdps">${g ? '<i>DPS</i>' + fmt(catDps(g)) : t('빈 슬롯')}</div>`;
    }
    $('#btnAutoDeploy').textContent = t('자동배치');
  },
  bossHud(on) { $('#bossHud').classList.toggle('on', !!on); },
  syncBoss(b) {
    if (!b) return;
    const p = clamp(b.hp / b.maxHp, 0, 1);
    $('#bossBar').style.width = (p * 100) + '%';
    $('#bossHpTxt').textContent = Math.ceil(p * 100) + '%';
    $('#bossName').textContent = 'IRON TUSK Lv.' + (b.lvl || 1);
  },
  syncTimer(t) {
    const el = $('#timerHud');
    if (t > 0) { el.classList.add('on'); el.textContent = Math.ceil(t) + 's'; }
    else el.classList.remove('on');
  },
  syncBuffs() {
    const bar = $('#buffBar');
    const now = Date.now();
    const chips = [];
    if (S.buffs.atk > now) chips.push([t('화력 ×2'), Math.ceil((S.buffs.atk - now) / 1000) + 's', 'red']);
    if (S.buffs.spd > now) chips.push([t('연사 ×2'), Math.ceil((S.buffs.spd - now) / 1000) + 's', 'amber']);
    if (S.buffs.gold > now) chips.push([t('골드 ×2'), Math.ceil((S.buffs.gold - now) / 1000) + 's', 'green']);
    if ((S.prestigeBuffUntil || 0) > now) chips.push([t('환생 버프'), Math.ceil((S.prestigeBuffUntil - now) / 1000) + 's', 'amber']);
    bar.innerHTML = chips.map(c => `<span class="buffchip ${c[2]}">${c[0]} ${c[1]}</span>`).join('');
  },
  dotCheck() {
    const dm = DAILY.some(d => Missions.claimable(d, false));
    const wm = WEEKLY.some(d => Missions.claimable(d, true));
    $('#dotMission').classList.toggle('on', dm || wm || canClaimAttendance());
    $('#dotShop').classList.toggle('on', false);
    const treatMergeable = (() => {
      const counts = {};
      for (const f of S.treats) {
        if (!f || f.grade >= TREAT_MAX) continue;
        counts[f.grade] = (counts[f.grade] || 0) + 1;
        if (counts[f.grade] >= 2) return true;
      }
      return false;
    })();
    $('#dotCollect').classList.toggle('on', treatMergeable);
  },
  syncAll() {
    this.syncHud(); this.syncStage(); this.syncStats(); this.syncCats(); this.syncGrid(); this.syncPages(); this.syncBuffs(); this.dotCheck();
  },

  /* ---- 인벤토리 (100칸 단위 페이지) ---- */
  invPageStart() { return clamp(this.invPage, 0, invPages() - 1) * INV_PAGE; },
  invPageCount() { return clamp(invSlots() - this.invPageStart(), 0, INV_PAGE); },
  buildGrid() {
    if (this.invPage > invPages() - 1) this.invPage = invPages() - 1;
    if (this.invPage < 0) this.invPage = 0;
    const grid = $('#grid');
    const st = this.invPageStart(), n = this.invPageCount();
    grid.innerHTML = '';
    for (let k = 0; k < n; k++) {
      const d = document.createElement('div');
      d.className = 'cell empty';
      d.dataset.i = st + k;
      grid.appendChild(d);
    }
    grid.scrollTop = 0;
    this.syncGrid();
  },
  /* 페이지 탭 — 100칸 초과일 때만 표시 */
  syncPages() {
    const wrap = $('#invPages');
    if (!wrap) return;
    const pages = invPages(), show = invSlots() > INV_PAGE;
    wrap.classList.toggle('hide', !show);
    if (!show) { wrap.innerHTML = ''; return; }
    if (this.invPage > pages - 1) this.invPage = pages - 1;
    let html = '';
    for (let p = 0; p < pages; p++) {
      const a = p * INV_PAGE, b = Math.min(invSlots(), a + INV_PAGE);
      let used = 0;
      for (let i = a; i < b; i++) if (S.guns[i]) used++;
      html += `<button class="invpage ${p === this.invPage ? 'on' : ''}" data-act="invPage" data-arg="${p}" title="${a + 1}~${b}${t('칸')}">${p + 1}P<b>${used}/${b - a}</b></button>`;
    }
    wrap.innerHTML = html;
  },
  gunIconHTML(g) {
    if (!g) return '';
    const f = FAMS[g.fam], gr = GRADES[g.grade];
    return `<svg class="gicon" viewBox="0 0 24 24" style="fill:${gr.color};filter:drop-shadow(0 0 4px ${gr.color}55)"><use href="#ic-${f.icon}"/></svg>`;
  },
  syncGrid() {
    const st = this.invPageStart(), n = this.invPageCount();
    if ($('#grid').children.length !== n) { this.buildGrid(); return; }
    for (let k = 0; k < n; k++) {
      const i = st + k;
      const cell = $('#grid').children[k];
      if (!cell) continue;
      const g = S.guns[i];
      if (!g) {
        cell.className = 'cell empty';
        cell.innerHTML = '';
        continue;
      }
      const f = FAMS[g.fam], gr = GRADES[g.grade];
      const eq = S.squad.includes(g.id);
      cell.className = 'cell g-' + gr.k + (this.sel === i ? ' sel' : '') + (eq ? ' equipped' : '');
      cell.innerHTML = this.gunIconHTML(g) + `<span class="gr grade-${gr.k}">${gLb(gr)}</span>`;
      cell.title = gunName(g) + (eq ? t(' · 장착중') : '');
      void f;
    }
    const used = usedSlots(), cap = invSlots();
    $('#invHint').textContent = used >= cap ? t('칸 부족 · 확장') : t('드래그 합성');
    this.syncPages();
    const am = $('#btnAutoMerge');
    if (am) am.classList.toggle('none', !hasMergeable());
    const sb = $('#btnExpandInv');
    if (sb) {
      const nx = nextSlotTier();
      sb.classList.toggle('hide', !nx);
      if (nx) {
        sb.innerHTML = t('＋칸');
        sb.title = t('인벤토리 확장 · ') + nx.slots + t('칸까지 ') + nx.cost + t(' 다이아');
      }
    }
    $('#btnPull').innerHTML = t('뽑기 <b>10</b>') + ico('dia');
  },
  renderSquad() {
    const wrap = $('#squadSlots');
    wrap.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('div');
      b.className = 'slot';
      b.id = 'slot' + i;
      b.dataset.slot = i;
      wrap.appendChild(b);
    }
    this.syncCats();
  },

  /* ---- 이벤트 ---- */
  bind() {
    // 스탯 강화 — 꾹 누르면 연속 강화, 300ms 안에 두 번 탭하면 최대 레벨 구매 팝업
    $$('.stat').forEach(el => {
      el.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const k = el.dataset.stat;
        const now = performance.now();
        if (StatTap.k === k && now - StatTap.t < 300) {
          StatTap.k = ''; StatTap.t = 0;
          Hold.stop();
          e.preventDefault();
          e.stopImmediatePropagation();
          Panel.statMaxConfirm(k);
          return;
        }
        StatTap.k = k; StatTap.t = now;
      }, true);
      bindHold(el, quiet => this.buyStat(el.dataset.stat, quiet), () => {
        this.syncCats(); this.dotCheck(); save();
      });
    });
    $('#btnSound').onclick = () => {
      S.muted = !S.muted; SFX.setMute(S.muted); this.syncHud(); SFX.click(); save();
    };
    // 설정 · 도움말 (상단 톱니바퀴 버튼)
    const bs = $('#btnSettings');
    if (bs) bs.onclick = () => { SFX.init(); SFX.click(); Panel.settings(); };
    // 계정 · 클라우드 세이브 (상단 사람 아이콘)
    const ba = $('#btnAccount');
    if (ba) ba.onclick = () => { SFX.init(); SFX.click(); Account.sheet(); };
    $('#btnAutoDeploy').onclick = () => { autoDeploy(); SFX.click(); };
    $('#btnPrestige').onclick = () => Panel.prestige();
    $('#btnPull').onclick = () => Panel.pull();
    $$('#tabs .tab').forEach(t => t.addEventListener('click', () => this.switchTab(t.dataset.tab)));
    // 인벤토리 조작
    const grid = $('#grid');
    grid.addEventListener('pointerdown', e => {
      const cell = e.target.closest('.cell'); if (!cell) return;
      const i = +cell.dataset.i;
      this.drag = { i, x: e.clientX, y: e.clientY, moved: false, g: S.guns[i] };
    });
    window.addEventListener('pointermove', e => {
      const d = this.drag; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 6 && d.g) {
        d.moved = true;
        const gh = $('#dragGhost');
        gh.innerHTML = this.gunIconHTML(d.g);
        gh.style.display = 'flex';
        const src = $('#grid').children[d.i];
        if (src) src.classList.add('ghost');
      }
      if (d.moved) {
        const gh = $('#dragGhost');
        gh.style.left = e.clientX + 'px';
        gh.style.top = e.clientY + 'px';
        $$('.cell').forEach(c => c.classList.remove('droptarget'));
        const tc = this.cellAt(e.clientX, e.clientY, true);
        if (tc) tc.classList.add('droptarget');
      }
    });
    window.addEventListener('pointerup', e => {
      const d = this.drag; this.drag = null;
      const gh = $('#dragGhost'); gh.style.display = 'none'; gh.innerHTML = '';
      $$('.cell').forEach(c => { c.classList.remove('ghost'); c.classList.remove('droptarget'); });
      if (!d) return;
      if (d.moved) {
        const tc = this.cellAt(e.clientX, e.clientY, false);
        if (tc) {
          const to = +tc.dataset.i;
          if (to !== d.i) this.moveOrMerge(d.i, to, true);
        }
      } else {
        this.tapCell(d.i);
      }
    });
    // 분대 슬롯
    $('#squadSlots').addEventListener('click', e => {
      const slot = e.target.closest('.slot'); if (!slot) return;
      const i = +slot.dataset.slot;
      if (i >= S.slotsUnlocked) { this.unlockSlot(i); return; }
      if (this.sel >= 0 && S.guns[this.sel]) {
        S.squad[i] = S.guns[this.sel].id;
        SFX.click(); toast(gunName(S.guns[this.sel]) + t(' 장착'));
        this.sel = -1; this.syncGrid(); this.syncCats(); save();
      } else {
        toast(t('인벤토리에서 총기를 먼저 선택하세요'));
      }
    });
    // 오버레이 액션
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      if (el.dataset.heldAt && Date.now() - +el.dataset.heldAt < 600) { delete el.dataset.heldAt; return; }
      const act = el.dataset.act, arg = el.dataset.arg;
      ACTIONS[act] && ACTIONS[act](arg, el);
    });
    // 오버레이 바깥 영역 탭 시 닫기 (광고 카운트다운 중 제외)
    $('#overlay').addEventListener('click', e => {
      if (e.target === $('#overlay') && !$('#adBar')) closeSheet();
    });
    // 환생 영구강화 — 꾹 누르면 연속 강화
    $('#overlay').addEventListener('pointerdown', e => {
      const el = e.target.closest('[data-act="permUp"]');
      if (!el || el.disabled) return;
      const k = el.dataset.arg;
      startHoldFrom(e, el, quiet => ACTIONS.permUp(k, quiet), () => { UI.syncAll(); save(); });
    });
    // 자동합성
    const am = $('#btnAutoMerge');
    if (am) am.onclick = () => { autoMergeAll(); };
    // 인벤토리 최고 등급순 자동정렬
    const sob = $('#btnSortInv');
    if (sob) sob.onclick = () => { SFX.init(); SFX.click(); ACTIONS.sortInv(); };
    // 인벤토리 칸 확장
    const sb = $('#btnExpandInv');
    if (sb) sb.onclick = () => { SFX.init(); SFX.click(); Panel.invExpand(); };
    // 저장
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    window.addEventListener('pagehide', () => save());
  },

  /* 드롭 대상 판정 — 손가락 오차를 줄이기 위해 가장 가까운 칸까지 26px 스냅 */
  cellAt(x, y, mergeOnly) {
    const d = this.drag;
    const srcIdx = d ? d.i : -1;
    const valid = c => {
      if (!c) return false;
      const i = +c.dataset.i;
      if (i === srcIdx) return false;
      if (!mergeOnly) return true;
      const a = S.guns[srcIdx], b = S.guns[i];
      return !!(a && b && a.fam === b.fam && a.grade === b.grade && a.grade < GMAX);
    };
    const hit = document.elementFromPoint(x, y);
    const direct = hit && hit.closest ? hit.closest('.cell') : null;
    if (direct && +direct.dataset.i === srcIdx) return null;
    if (valid(direct)) return direct;
    let best = null, bd = 26;
    for (const c of $$('#grid .cell')) {
      if (!valid(c)) continue;
      const r = c.getBoundingClientRect();
      const cx = clamp(x, r.left, r.right), cy = clamp(y, r.top, r.bottom);
      const dd = Math.hypot(x - cx, y - cy);
      if (dd < bd) { bd = dd; best = c; }
    }
    return best;
  },

  tapCell(i) {
    const g = S.guns[i];
    if (this.sel === i) { this.sel = -1; this.syncGrid(); SFX.click(); return; }
    if (this.sel >= 0) {
      const a = S.guns[this.sel];
      if (a && g && a.fam === g.fam && a.grade === g.grade) { this.moveOrMerge(this.sel, i, false); return; }
      if (a && !g) { // 빈 칸으로 이동
        S.guns[i] = a; S.guns[this.sel] = null;
        this.sel = -1; SFX.click(); this.syncGrid(); save(); return;
      }
      if (!a) { this.sel = -1; this.syncGrid(); return; }
    }
    this.sel = g ? i : -1;
    this.syncGrid(); this.syncCats();
    SFX.click();
  },

  moveOrMerge(from, to, isDrag) {
    const a = S.guns[from], b = S.guns[to];
    if (!a) return;
    if (b) {
      if (a.fam === b.fam && a.grade === b.grade) {
        if (a.grade >= GMAX) { toast(gLb(GRADES[GMAX]) + t(' 등급이 최고 등급입니다')); return; }
        this.doMerge(from, to);
        return;
      }
      // 교환
      S.guns[from] = b; S.guns[to] = a;
      this.sel = -1; this.syncGrid(); this.syncCats(); save();
      if (!isDrag) SFX.click();
      return;
    }
    S.guns[to] = a; S.guns[from] = null;
    this.sel = -1; this.syncGrid(); this.syncCats(); save();
  },

  doMerge(from, to) {
    const ng = mergePair(from, to);
    if (!ng) return;
    this.sel = -1;
    SFX.merge();
    const cell = $('#grid').children[to];
    if (cell) {
      cell.classList.add('sel');
      setTimeout(() => { cell.classList.remove('sel'); }, 260);
    }
    const gr = GRADES[ng.grade];
    toast(gLb(gr) + ' ' + famName(ng.fam) + t(' 합성 완료') + (ng.grade >= 3 ? ' ★' : ''));
    if (ng.grade >= 4) { Battle.flash(gr.color, 0.18); Battle.shake(1.5, 0.12); }
    this.syncGrid(); this.syncCats(); this.syncStats(); this.dotCheck(); save();
  },

  buyStat(k, quiet) {
    const cost = statCostOf(k);
    if (S.gold < cost) {
      if (!quiet) { toast(t('골드가 부족합니다')); SFX.fail(); }
      return false;
    }
    SFX.init();
    S.gold = clampGold(S.gold - cost); S.stats[k]++;
    SFX.buyTick(S.stats[k]);
    this.syncHud(); this.syncStats();
    if (!quiet) { this.syncCats(); save(); }
    return true;
  },

  unlockSlot(i) {
    const cost = i === 1 ? 150 : 400;
    if (S.dia < cost) { toast(t('다이아 ') + cost + t('개가 필요합니다')); return; }
    S.dia -= cost; S.slotsUnlocked = Math.max(S.slotsUnlocked, i + 1);
    SFX.prestige();
    toast(t('분대 슬롯 ') + (i + 1) + t(' 해금!'));
    autoDeploy(); this.syncAll(); save();
  },

  switchTab(name) {
    SFX.init(); SFX.click();
    $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    if (name === 'battle') { closeSheet(); return; }
    if (name === 'armory') Panel.armory();
    if (name === 'collect') Panel.collect();
    if (name === 'mission') Panel.mission();
    if (name === 'shop') Panel.shop();
    $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  },
};

/* ---------- 자동 배치 ---------- */
function hasMergeable() {
  const seen = {};
  const m = invSlots();
  for (let i = 0; i < m; i++) {
    const g = S.guns[i];
    if (!g || g.grade >= GMAX) continue;
    const k = g.fam + g.grade;
    if (seen[k]) return true;
    seen[k] = 1;
  }
  return false;
}
function mergePair(from, to) {
  const a = S.guns[from], b = S.guns[to];
  if (!a || !b || from === to) return null;
  if (a.fam !== b.fam || a.grade !== b.grade) return null;
  if (a.grade >= GMAX) return null;
  const ng = newGun(a.fam, a.grade + 1);
  S.guns[to] = ng; S.guns[from] = null;
  S.squad = S.squad.map(id => (id === a.id || id === b.id) ? ng.id : id);
  S.stats_total.merges++;
  S.codex[ng.fam + GRADES[ng.grade].k] = 1;
  Missions.add('merge', 1);
  return ng;
}

/* 현재 인벤토리에서 합성 가능한 짝을 높은 등급부터 연쇄로 전부 합친다 */
/* 보유 총기를 최고 등급 → 화력순으로 1페이지 앞쪽부터 재배치 (500칸 전체 대상) */
function packInventoryByRank() {
  const m = INV_MAX;
  const guns = [];
  for (let i = 0; i < m; i++) if (S.guns[i]) guns.push(S.guns[i]);
  guns.sort((a, b) => (b.grade - a.grade) || (gunPower(b) - gunPower(a)) || a.fam.localeCompare(b.fam));
  S.guns = new Array(INV_MAX).fill(null);
  guns.forEach((g, i) => { S.guns[i] = g; });
  UI.sel = -1;
  UI.invPage = 0;
  return guns.length;
}

function autoMergeAll() {
  let n = 0, top = null;
  for (let pass = 0; pass < 32; pass++) {
    let mergedAny = false;
    for (let g = GMAX - 1; g >= 0; g--) {
      for (let fi = 0; fi < FAMK.length; fi++) {
        const fam = FAMK[fi];
        let idx = [];
        for (let i = 0; i < INV_MAX; i++) {
          const x = S.guns[i];
          if (x && x.fam === fam && x.grade === g) idx.push(i);
        }
        while (idx.length >= 2) {
          const from = idx.shift(), to = idx.shift();
          const ng = mergePair(from, to);
          if (!ng) break;
          n++; mergedAny = true;
          if (!top || ng.grade > top.grade) top = ng;
        }
      }
    }
    if (!mergedAny) break;
  }
  packInventoryByRank();
  UI.buildGrid(); UI.syncCats(); UI.syncStats(); UI.dotCheck(); save();
  if (n > 0) {
    SFX.mergeChain();
    toast(t('자동합성 ') + n + t('회 · ') + (top ? gunName(top) + t(' 획득') : ''), 2200);
    if (top && top.grade >= 4) { Battle.flash(GRADES[top.grade].color, 0.2); Battle.shake(1.5, 0.12); }
  } else {
    toast(S.guns.some(g => g && g.grade >= GMAX) ? t('이미 최고 등급(') + gLb(GRADES[GMAX]) + t(')만 남았습니다') : t('합성할 짝이 없습니다'));
    SFX.click();
  }
  return n;
}

/* 환생 영구강화 화면의 값/버튼만 제자리에서 갱신 (연속 강화용) */
function refreshPrestigeRows() {
  const p = S.perm;
  $$('[data-act="permUp"]').forEach(b => {
    const k = b.dataset.arg;
    if (!k || p[k] === undefined) return;
    const row = b.closest('.item');
    const ss = row && row.querySelector('.ss');
    if (ss) ss.textContent = 'Lv.' + p[k] + t(' · 다음 비용 ') + prestigeCost(p[k]) + 'P';
    b.disabled = S.prestigePts < prestigeCost(p[k]);
  });
  const sub = $('#overlay .shead .sub');
  if (sub && sub.textContent.indexOf(t('보유 P')) >= 0) sub.textContent = 'STAGE ' + S.stage + t(' · 보유 P ') + fmtInt(S.prestigePts);
}

function autoDeploy(silent) {
  const all = S.guns.map((g, i) => ({ g, i })).filter(x => x.g).sort((a, b) => gunPower(b.g) - gunPower(a.g));
  for (let i = 0; i < 3; i++) S.squad[i] = (i < S.slotsUnlocked && all[i]) ? all[i].g.id : null;
  const best = all[0];
  if (best) {
    // 최고 화력 총은 화면 인벤토리에서 표시
  }
  UI.syncCats(); UI.syncGrid(); save();
  if (!silent) toast(t('최적 화력 자동 배치 완료 · DPS ') + fmt(squadDps()));
}

/* ---------- 쿨타임 버튼 · 실시간 카운트다운 ----------
   버튼에 data-cd(끝 시각)를 붙여 두면 mainTick(0.4초)마다 남은 시간을 다시 그린다.
   · data-cd-label : 쿨타임이 끝난 뒤 되돌릴 문구
   · data-cd-only  : 문구 없이 남은 시간만 표시(작은 버튼)
   · data-cd-lock  : 쿨타임 동안 비활성화하고, 끝나면 다시 누를 수 있게 한다 */
function cdClock(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}
/* 쿨타임 중이면 data-cd가 붙은 버튼을 만든다(openSheet가 곧바로 cdTick으로 그린다) */
function cdButton(act, cls, label, end, only) {
  const on = end > Date.now();
  return `<button class="${cls}${on ? ' cooling' : ''}" data-act="${act}" data-cd-label="${label}"` +
    (on ? ` data-cd="${end}" data-cd-lock="1"${only ? ' data-cd-only="1"' : ''} disabled` : '') +
    `>${on && only ? cdClock(end - Date.now()) : label}</button>`;
}
function cdPaint(el, now) {
  const end = Number(el.dataset.cd) || 0;
  const left = end - (now || Date.now());
  if (left > 0) {
    el.classList.add('cooling');
    if (el.dataset.cdLock === '1') el.disabled = true;
    const txt = cdClock(left);
    if (el.dataset.cdShown === txt) return;
    el.dataset.cdShown = txt;
    const only = el.dataset.cdOnly === '1';
    el.innerHTML = (only ? '' : '<span class="cdlbl"></span>') + '<span class="cdtime">' + txt + '</span>';
    if (!only) {
      const lb = el.firstElementChild;
      if (lb && lb.classList.contains('cdlbl')) lb.textContent = el.dataset.cdLabel || '';
    }
    return;
  }
  /* 00:00 — 즉시 원래 버튼으로 복귀 */
  el.classList.remove('cooling');
  el.textContent = el.dataset.cdLabel || '';
  if (el.dataset.cdLock === '1') el.disabled = false;
  delete el.dataset.cd; delete el.dataset.cdShown;
}
function cdTick() {
  const list = document.querySelectorAll('#overlay [data-cd]');
  if (!list.length) return;
  const now = Date.now();
  list.forEach(el => cdPaint(el, now));
}

/* ---------- 패널 ---------- */
/* 같은 팝업을 다시 그릴 때 스크롤 위치를 그대로 유지한다.
   (모달을 새로 열 때만 맨 위에서 시작) */
const SheetMemo = { key: '', i: 0, top: 0, live: false };
function sheetScrollers(root) {
  return Array.from(root.querySelectorAll('*')).filter(el => {
    if (el.scrollHeight <= el.clientHeight + 2) return false;
    const oy = getComputedStyle(el).overflowY;
    return oy === 'auto' || oy === 'scroll';
  });
}
function sheetKeyOf(html) {
  const m = /<h3>([^<]*)<\/h3>/.exec(html);
  return m ? m[1].trim() : '';
}
function rememberSheetScroll() {
  const ov = $('#overlay');
  if (!ov.classList.contains('on') || !SheetMemo.live) return;
  const sc = sheetScrollers(ov);
  const t = sc.find(el => el.scrollTop > 3) || sc[0];
  if (!t) { SheetMemo.i = 0; SheetMemo.top = 0; return; }
  SheetMemo.i = sc.indexOf(t); SheetMemo.top = t.scrollTop;
}
function openSheet(html) {
  const ov = $('#overlay');
  const key = sheetKeyOf(html);
  const same = ov.classList.contains('on') && !!key && key === SheetMemo.key;
  if (same) rememberSheetScroll();
  ov.innerHTML = html;
  ov.classList.add('on');
  SheetMemo.key = key; SheetMemo.live = true;
  if (same && SheetMemo.top > 0) {
    const apply = () => {
      const sc = sheetScrollers(ov);
      const el = sc[SheetMemo.i] || sc[0];
      if (el) el.scrollTop = SheetMemo.top;
    };
    apply();
    requestAnimationFrame(apply);
  }
  cdTick(); /* 새로 그린 팝업의 쿨타임 버튼을 바로 카운트다운 상태로 */
}
function closeSheet() {
  const ov = $('#overlay');
  ov.classList.remove('on'); ov.innerHTML = '';
  SheetMemo.key = ''; SheetMemo.i = 0; SheetMemo.top = 0; SheetMemo.live = false;
  $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'battle'));
}

const Panel = {
  /* ---- 무기(도감+뽑기) ---- */
  armory() {
    const owned = S.guns.filter(Boolean);
    const known = (fk, gi) => !!(S.codex && S.codex[fk + GRADES[gi].k]) || S.guns.some(g => g && g.fam === fk && g.grade === gi);
    let codexCount = 0;
    FAMK.forEach(fk => GRADES.forEach((g, gi) => { if (known(fk, gi)) codexCount++; }));
    let rows = '';
    FAMK.forEach(fk => {
      rows += `<div class="sectiontitle">${famName(fk)}</div><div class="reel">`;
      GRADES.forEach((gr, gi) => {
        const kn = known(fk, gi);
        rows += `<div class="card" style="border-color:${kn ? gr.color + 'aa' : 'rgba(148,180,210,.28)'};opacity:${kn ? 1 : .5}">
          <svg viewBox="0 0 24 24" style="fill:${kn ? gr.color : '#5f7383'}"><use href="#ic-${FAMS[fk].icon}"/></svg>
          <div class="cn grade-${gr.k}">${gLb(gr)}</div>
          <div class="cg">${kn ? famName(fk) : t('미발견')}</div>
        </div>`;
      });
      rows += '</div>';
    });
    openSheet(`
      <div class="sheet">
        <div class="shead"><h3>${t('무기고')}</h3><span class="sub">${t('도감')} ${codexCount}/${GUNS_TOTAL} ${t('· 보유')} ${owned.length}/${invSlots()}</span>
          <button class="x" data-act="close">✕</button></div>
        <div class="sbody">
          <div class="item">
            <div class="ic">🎰</div>
            <div class="grow"><div class="tt">${t('보급 상자')}</div><div class="ss">${t('100회 뽑기는 A등급 이상만 · 빈 칸이 모자라면 자동합성으로 압축')}</div></div>
          </div>
          <div class="row" style="gap:6px">
            <button class="mini pri" style="flex:1" data-act="pull1">${t('1회 10')}${ico('dia')}</button>
            <button class="mini pri" style="flex:1" data-act="pull10">${t('10회 90')}${ico('dia')}</button>
            <button class="mini pri" style="flex:1.35" data-act="pull100">${t('100회 1,500')}${ico('dia')}</button>
          </div>
          <div class="row" style="gap:6px">
            <button class="btn ghost grow" data-act="sortInv">${t('최고등급 정렬')}</button>
            <button class="btn ghost grow" data-act="autoDeploy2">${t('화력 자동배치')}</button>
          </div>
          <div class="hr"></div>
          <div class="scrollpane">${rows}</div>
        </div>
      </div>`);
  },

  /* ---- 수집 ---- */
  collect(sub) {
    sub = sub || 'treat';
    const crit = treatStats();
    let body = '';
    if (sub === 'treat') {
      syncTreatArray();
      const fs = treatSlots(), fTier = nextTreatSlotTier();
      const cells = [];
      for (let i = 0; i < fs; i++) {
        const f = S.treats[i];
        if (!f) { cells.push(`<div class="treatcell empty" data-act="treatSel" data-arg="${i}"></div>`); continue; }
        const d = TREATS[f.grade];
        cells.push(`<div class="treatcell ${UI.treatSel === i ? 'sel' : ''}" data-act="treatSel" data-arg="${i}">
          ${treatImg(f.grade)}
          <span class="fl" style="color:${d.color}">${gLb(GRADES[f.grade])} ${treatName(f.grade)}</span></div>`);
      }
      let mergeInfo = '';
      if (UI.treatSel >= 0 && S.treats[UI.treatSel]) {
        const cur = S.treats[UI.treatSel];
        let pairs = 0;
        for (let i = 0; i < fs; i++) if (S.treats[i] && S.treats[i].grade === cur.grade) pairs++;
        mergeInfo = `<div class="item"><div class="ic tart-ic">${treatImg(cur.grade)}</div><div class="grow"><div class="tt">${treatName(cur.grade)} ×${pairs}</div>
          <div class="ss">${t('같은 등급 2개 합성 →')} ${cur.grade < TREAT_MAX ? treatName(cur.grade + 1) : t('최고 등급')}</div></div>
          <button class="mini pri" data-act="treatMerge" ${pairs < 2 ? 'disabled' : ''}>${t('합성')}</button></div>`;
      }
      const emptyCells = treatEmpty();
      const maxCnt = Math.min(emptyCells, treatAffordable());
      /* 헤더 아이콘은 보유한 가장 높은 등급의 간식 그림을 쓴다 (없으면 D) */
      const bestG = S.treats.reduce((m, f) => (f && f.grade > m ? f.grade : m), 0);
      const maxLb = maxCnt > 0
        ? `${t('⚡ 최대 뽑기')} ${maxCnt}${t('회 ·')} ${fmtInt(maxCnt * 50)}${ico('dia')}`
        : (emptyCells <= 0 ? t('⚡ 최대 뽑기 · 간식 창고 가득 참') : t('⚡ 최대 뽑기 · 다이아 부족'));
      body = `
        <div class="item">
          <div class="ic tart-ic">${treatImg(bestG)}</div>
          <div class="grow"><div class="tt">${t('간식 창고')} ${fs}/${TREAT_SLOT_MAX}${t('칸')}</div>
            <div class="ss">${fTier ? t('다음 +') + (fTier.slots - fs) + t('칸 · 확장은 환생해도 유지') : t('최대까지 확장 완료')}</div></div>
          <div class="rt">${fTier
            ? `<span class="rew">${fTier.cost}${ico('dia')}</span><button class="mini pri" data-act="buyTreatSlot">${t('＋칸 확장')}</button>`
            : '<button class=\"mini\" disabled>' + t('최대') + '</button>'}</div>
        </div>
        <div class="row treatbtns" style="gap:7px">
          ${cdButton('treatPull', 'btn ghost grow', t('무료 뽑기'), S.cd.treat || 0)}
          <button class="btn primary grow" data-act="treatPullDia">50${ico('dia')} ${t('뽑기')}</button>
          <button class="btn ghost grow" data-act="autoFishMerge">${t('🔧 자동합성')}</button>
        </div>
        <button class="btn ghost wide ${maxCnt > 0 ? 'pri2' : ''}" data-act="treatPullMax" ${maxCnt > 0 ? '' : 'disabled'}>${maxLb}</button>
        <div class="row"><button class="btn ghost wide" data-act="treatPullAd">${t('📺 광고로 무료 간식 뽑기')}</button></div>
        <div class="treatgrid">${cells.join('')}</div>
        ${mergeInfo}
        <div class="kv"><span>${t('치명타 확률')}</span><b>${fmtPct(crit.critRaw)}${crit.critOver > 0 ? t(' · 발동 100%') : ''}</b></div>
        <div class="kv"><span>${t('치명타 피해 배율')}</span><b>×${fmt(crit.critDmg)}</b></div>
        ${crit.critOver > 0 ? `<div class="kv"><span>${t('100% 초과분 → 치명타 피해')}</span><b>+${fmt(crit.overDmg)}</b></div>` : ''}
        <div class="tiny">${t('같은 등급의 간식을 모아 합성하면 상위 간식으로 진화합니다. 치명타 확률은 100%까지 그대로 발동하고, 100%를 넘는 만큼은 버리지 않고 치명타 피해(초과 ×')}${CRIT_OVER_TO_DMG}${t(')로 전환됩니다.')}</div>`;
    } else if (sub === 'skin') {
      const slots = skinSlotList();
      if (!(UI.skinSlot >= 0 && UI.skinSlot < SKIN_SLOTS_MAX)) UI.skinSlot = 0;
      const MERC = [
        { n: t('용병 1'), role: t('돌격병'), art: 'assault' },
        { n: t('용병 2'), role: t('저격수'), art: 'sniper' },
        { n: t('용병 3'), role: t('중화기'), art: 'heavy' },
      ];
      const slotCards = MERC.map((m, i) => {
        const k = slots[i];
        const sk = k ? skinDef(k) : null;
        return `<div class="skinslot ${UI.skinSlot === i ? 'sel' : ''}" data-act="skinSlotSel" data-arg="${i}">
          <div class="psn">${m.n} · ${m.role}</div>
          <div class="ssi"><img src="${ASSETS[m.art]}" alt="" style="filter:drop-shadow(0 2px 3px #000) hue-rotate(${sk ? (sk.hue || 0) : 0}deg) saturate(1.15)"></div>
          <div class="psb">${sk ? skinName(k) : t('기본 외형')}</div>
          ${sk ? `<button class="mini psp" data-act="unequipSkin" data-arg="${i}">${t('해제')}</button>` : ''}
        </div>`;
      }).join('');
      body = `<div class="skinslots">${slotCards}</div>
      <div class="tiny">${t('용병을 먼저 고른 뒤 아래 스킨을 누르면 그 용병에게 장착됩니다. 세 용병의 스킨 보너스는 모두 합산되어 전투·골드에 적용되고, 용병마다 다른 색조로 보입니다.')}</div>
      <div class="skingrid">` + SKINS.map(sk => {
        const owned = S.skins.owned.includes(sk.k);
        const locked = !owned && (sk.unlock && S.bestStage < sk.unlock);
        const wears = slots.map((v, i) => v === sk.k ? (i + 1) : 0).filter(Boolean);
        const wornSlot = wears[0] || 0;
        const wornElse = wornSlot > 0 && wornSlot !== UI.skinSlot + 1;
        return `<div class="skincard ${wornSlot === UI.skinSlot + 1 ? 'sel' : ''} ${wornElse ? 'worn' : ''} ${locked ? 'locked' : ''}" data-act="${owned ? 'equipSkin' : 'buySkin'}" data-arg="${sk.k}"${wornSlot ? ` data-worn="${wornSlot}"` : ''}>
          <img src="${ASSETS[sk.sprite]}" alt="" style="filter:drop-shadow(0 3px 4px #000) hue-rotate(${sk.hue || 0}deg) saturate(1.15)">
          <div class="sn">${skinName(sk.k)}</div><div class="sb">${skinDesc(sk.k)}</div>
          ${wornSlot ? `<div class="sw">${wornSlot}${t('번 용병')}${t(' 장착 중')}</div>` : ''}
          ${owned ? '' : `<div class="sl">${locked ? 'STAGE ' + sk.unlock : sk.cost + ico('dia')}</div>`}
        </div>`;
      }).join('') + `</div>`;
    } else {
      const slots = petSlotList(), un = petSlotsUnlocked();
      if (!(UI.petSlot >= 0 && UI.petSlot < un)) {
        const e = slots.findIndex((v, i) => i < un && !v);
        UI.petSlot = e >= 0 ? e : 0;
      }
      const eqPets = slots.filter(Boolean);
      const slotCards = slots.map((k, i) => {
        const locked = i >= un;
        const isNext = i === un && un < PET_SLOTS_MAX;
        const def = k ? petDef(k) : null;
        return `<div class="petslot ${UI.petSlot === i && !locked ? 'sel' : ''} ${locked ? 'locked' : ''}"${locked ? '' : ` data-act="petSlotSel" data-arg="${i}"`}>
          <div class="psn">${i + 1}${t('번 슬롯')}</div>
          <div class="psi${def ? '' : ' empty'}">${locked ? '🔒' : def ? def.ic : '＋'}</div>
          <div class="psb">${locked ? fmtInt(PET_SLOT_COST[i]) + ico('dia') : def ? petName(k) : t('비어 있음')}</div>
          ${locked
            ? (isNext ? `<button class="mini pri psp" data-act="unlockPetSlot">${t('해금')}</button>` : '')
            : (def ? `<button class="mini psp" data-act="unequipPet" data-arg="${i}">${t('해제')}</button>` : '')}
        </div>`;
      }).join('');
      body = `<div class="petslots">${slotCards}</div>
        <div class="tiny">${un < PET_SLOTS_MAX
          ? t('슬롯을 해금하면 펫을 동시에 최대 ') + PET_SLOTS_MAX + t('마리까지 데리고 다닐 수 있습니다. 슬롯을 고른 뒤 아래에서 장착하세요.')
          : t('펫 3마리의 보너스가 모두 합산되어 적용됩니다.')}</div>
        <div class="list">` + PETS.map(p => {
        const owned = S.pets.owned.includes(p.k);
        const at = eqPets.indexOf(p.k);
        const eq = p.k === 'none' ? eqPets.length === 0 : at >= 0;
        const locked = !owned && p.unlock && S.bestStage < p.unlock;
        const desc = p.k === 'none' ? petDesc(p.k) : petDesc(p.k) + (at >= 0 ? ' · ' + (at + 1) + t('번 슬롯 장착중') : '');
        return `<div class="item">
          <div class="ic">${p.ic || (p.k === 'none' ? '—' : '🐾')}</div>
          <div class="grow"><div class="tt">${petName(p.k)}</div><div class="ss">${desc}</div></div>
          <div class="rt">
            ${owned
            ? `<button class="mini ${eq ? '' : 'pri'}" data-act="equipPet" data-arg="${p.k}" ${eq ? 'disabled' : ''}>${eq ? t('장착중') : (p.k === 'none' ? t('전체 해제') : t('장착'))}</button>`
            : locked
            ? `<span class="rew">STAGE ${p.unlock}</span><button class="mini" disabled>${t('잠금')}</button>`
            : `<span class="rew">${p.cost}${ico('dia')}</span><button class="mini pri" data-act="buyPet" data-arg="${p.k}">${t('구매')}</button>`}
          </div></div>`;
      }).join('') + `</div><div class="tiny">${t('펫은 골드·치명타·보스 피해 등 특수 효과를 주며, 장착한 모든 펫의 효과가 합산됩니다.')}</div>`;
    }
    openSheet(`
      <div class="sheet">
        <div class="shead"><h3>${t('수집')}</h3><span class="sub">${t('간식 창고 · 스킨 · 펫')}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody">
          <div class="row" style="gap:5px">
            <button class="mini ${sub === 'treat' ? 'pri' : ''}\" data-act=\"collectTab\" data-arg=\"treat\">${t('간식 창고')}</button>
            <button class="mini ${sub === 'skin' ? 'pri' : ''}\" data-act=\"collectTab\" data-arg=\"skin\">${t('스킨')}</button>
            <button class="mini ${sub === 'pet' ? 'pri' : ''}\" data-act=\"collectTab\" data-arg=\"pet\">${t('펫')}</button>
          </div>
          ${body}
        </div>
      </div>`);
  },

  /* ---- 임무 ---- */
  mission() {
    checkReset();
    const now = new Date();
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const left = Math.max(0, endOfDay - now);
    const hh = String(Math.floor(left / 3600000)).padStart(2, '0');
    const mm = String(Math.floor(left % 3600000 / 60000)).padStart(2, '0');
    const dRows = DAILY.map(d => {
      const p = Missions.progress(d, false);
      const can = Missions.claimable(d, false);
      const done = S.missions.claimedD[d.k];
      return `<div class="item ${can ? 'done' : ''}">
        <div class="ic">${d.ic}</div>
        <div class="grow"><div class="tt">${missionTitle(d)}</div><div class="ss">${missionSub(d)} · ${fmtInt(p)}/${d.n}</div>
          <div class="pbar" style="height:5px;margin-top:4px"><i style="width:${p / d.n * 100}%"></i></div></div>
        <div class="rt"><span class="rew">${ico('dia')} ${d.rew}</span>
          <button class="mini ${can ? 'pri' : ''}" data-act="claimD" data-arg="${d.k}" ${can ? '' : 'disabled'}>${done ? t('완료') : can ? t('받기') : t('진행중')}</button></div>
      </div>`;
    }).join('');
    const wRows = WEEKLY.map(d => {
      const p = Missions.progress(d, true);
      const can = Missions.claimable(d, true);
      const done = S.missions.claimedW[d.k];
      return `<div class="item ${can ? 'done' : ''}">
        <div class="ic">${d.ic}</div>
        <div class="grow"><div class="tt">${missionTitle(d)}</div><div class="ss">${missionSub(d)} · ${fmtInt(p)}/${d.n}</div>
          <div class="pbar" style="height:5px;margin-top:4px"><i style="width:${p / d.n * 100}%"></i></div></div>
        <div class="rt"><span class="rew">${ico('dia')} ${d.rew}</span>
          <button class="mini ${can ? 'pri' : ''}" data-act="claimW" data-arg="${d.k}" ${can ? '' : 'disabled'}>${done ? t('완료') : can ? t('받기') : t('진행중')}</button></div>
      </div>`;
    }).join('');
    // 출석
    const attRewards = [20, 30, 50, 80, 120, 200, 400];
    const canAtt = canClaimAttendance();
    const attHTML = attRewards.map((r, i) => {
      const passed = i < S.attendance.day;
      const isNext = i === S.attendance.day;
      return `<div class="item" style="padding:7px 4px;flex-direction:column;gap:3px;${isNext ? 'border-color:#f0a51e' : ''};opacity:${passed ? .45 : 1}">
        <div style="font-size:10.5px;font-weight:900;color:#c7d4e0">DAY ${i + 1}</div>
        <div style="font-size:13px;font-weight:900;color:${isNext ? '#fde047' : '#e2e8f0'}">${ico('dia')}${r}</div>
        <div style="font-size:10px;color:${passed ? '#9fb0c0' : '#c7d4e0'}">${passed ? t('완료') : t('대기')}</div>
      </div>`;
    }).join('');
    // 광산
    const mine = minePending();
    // 일괄 수령 가능한 미션
    const dReady = DAILY.filter(d => Missions.claimable(d, false));
    const wReady = WEEKLY.filter(d => Missions.claimable(d, true));
    const dSum = dReady.reduce((a, d) => a + d.rew, 0);
    const wSum = wReady.reduce((a, d) => a + d.rew, 0);
    openSheet(`
      <div class="sheet">
        <div class="shead"><h3>${t('임무')}</h3><span class="sub">${t('일일 초기화까지')} ${hh}:${mm}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody scrollpane">
          <div class="sectiontitle">${t('일일 콘텐츠')}</div>
          <div class="list">
            <div class="item">
              <div class="ic">${ico('dia')}</div>
              <div class="grow"><div class="tt">${t('보석 광산')}</div><div class="ss">${t('채굴량')} ${fmtInt(mine)} ${t('다이아 · 최대 8시간')}</div></div>
              <div class="rt"><button class="mini pri" data-act="claimMine" ${mine < 1 ? 'disabled' : ''}>${t('수령')}</button>
              <button class="mini" data-act="adMine" ${mine < 1 ? 'disabled' : ''}>📺 ×4</button></div>
            </div>
            <div class="item">
              <div class="ic">💀</div>
              <div class="grow"><div class="tt">${t('1분 보스전')}</div><div class="ss">${t('60초 안에 IRON TUSK에 누적 피해 · 다이아 보상')}</div></div>
              <div class="rt">${cdButton('startBoss', 'mini pri', t('도전'), S.cd.boss || 0, true)}</div>
            </div>
            <div class="item">
              <div class="ic">🪓</div>
              <div class="grow"><div class="tt">${t('1분 파괴 도전')}</div><div class="ss">${t('60초 동안 장애물 최대 파괴 · 파괴 수에 따라 보상')}</div></div>
              <div class="rt">${cdButton('startChallenge', 'mini pri', t('도전'), S.cd.challenge || 0, true)}</div>
            </div>
          </div>
          <div class="sectiontitle">${t('전투 버프 (광고 · 5분)')}</div>
          <div class="row" style="gap:5px">
            <button class="mini" data-act="adBuff" data-arg="atk" style="flex:1">${t('🔥 화력×2')}</button>
            <button class="mini" data-act="adBuff" data-arg="spd" style="flex:1">${t('⚡ 연사×2')}</button>
            <button class="mini" data-act="adBuff" data-arg="gold" style="flex:1">${ico('coin')} ${t('골드×2')}</button>
          </div>
          <div class="sectiontitle">${t('7일 출석')}</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">${attHTML}</div>
          <button class="btn primary wide" data-act="claimAtt" ${canAtt ? '' : 'disabled'}>${canAtt ? 'DAY ' + (S.attendance.day + 1) + t(' 출석 보상 받기') : t('오늘 출석 완료')}</button>
          <div class="sectiontitle row" style="justify-content:space-between;align-items:center;">
            <span>${t('일일 미션')}</span>
            <button class="mini ${dReady.length ? 'pri' : ''}" data-act="claimDailyAll" ${dReady.length ? '' : 'disabled'}>${t('전체받기')}${dReady.length ? ' ' + ico('dia') + dSum : ''}</button>
          </div>
          <div class="list">${dRows}</div>
          <div class="sectiontitle row" style="justify-content:space-between;align-items:center;">
            <span>${t('주간 미션')}</span>
            <button class="mini ${wReady.length ? 'pri' : ''}" data-act="claimWeeklyAll" ${wReady.length ? '' : 'disabled'}>${t('전체받기')}${wReady.length ? ' ' + ico('dia') + wSum : ''}</button>
          </div>
          <div class="list">${wRows}</div>
        </div>
      </div>`);
  },

  /* ---- 인벤토리 확장 ---- */
  invExpand() {
    const cur = invSlots(), nx = nextSlotTier(), used = usedSlots();
    openSheet(`
      <div class="sheet" style="max-width:340px">
        <div class="shead"><h3>${t('인벤토리 확장')}</h3><span class="sub">${t('현재')} ${cur}${t('칸 · 사용')} ${used}/${cur}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody">
          <div class="item">
            <div class="ic">🎒</div>
            <div class="grow"><div class="tt">${nx ? '+' + (nx.slots - cur) + t('칸 확장 (→ ') + nx.slots + t('칸)') : t('최대 확장 완료')}</div>
              <div class="ss">${nx ? t('무기 보관 칸이 늘어나 뽑기·합성이 편해집니다') : t('더 이상 확장할 수 없습니다 (') + INV_MAX + t('칸)')}</div></div>
            ${nx ? `<div class="rt"><span class="rew">${nx.cost}${ico('dia')}</span><button class="mini pri" data-act="buySlot">${t('확장')}</button></div>` : ''}
          </div>
          <div class="row" style="gap:5px">
            ${INV_TIERS.filter(s => s >= cur).slice(0, 4).map(s => `<div class="item" style="flex:1;justify-content:center;padding:7px 4px;${s === cur ? 'border-color:#f0a51e;' : ''}${s < cur ? 'opacity:.5;' : ''}"><div style="font-size:12px;font-weight:900;color:${s === cur ? '#ffd166' : '#c7d4e0'}">${s}${t('칸')}</div></div>`).join('')}
          </div>
          <div class="tiny">${t('100칸까지는 6칸씩, 이후는 50칸씩 최대')} ${INV_MAX}${t('칸까지 확장합니다. 구매한 칸은 저장되어 앱을 다시 켜거나 환생해도 유지됩니다. 보유 다이아')} ${fmtInt(S.dia)}${ico('dia')}</div>
        </div>
      </div>`);
  },

  /* ---- 상점 ---- */
  shop() {
    const row = sku => {
      const p = STORE[sku];
      const owned = p.kind === 'entitlement' && Store.owns(sku);
      return `<div class="item" data-sku="${sku}">
        <div class="ic">${p.kind === 'consumable' ? ico('dia') : p.ic}</div>
        <div class="grow"><div class="tt">${skuName(sku)}</div><div class="ss">${skuDesc(sku)}</div></div>
        <div class="rt"><span class="rew">${Store.priceOf(sku)}</span>
          <button class="mini ${owned ? '' : 'pri'}" data-act="buy" data-arg="${sku}" ${owned ? 'disabled' : ''}>${owned ? t('보유중') : t('구매')}</button></div>
      </div>`;
    };
    const pass = row('catm_noads'), auto = row('catm_autoupgrade');
    openSheet(`
      <div class="sheet">
        <div class="shead"><h3>${t('상점')}</h3><span class="sub">${t('Google Play 결제 · 패스 · 다이아')}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody scrollpane">
          <div class="sectiontitle">${t('패스')}</div>
          <div class="list">${pass}${auto}</div>
          <div class="sectiontitle">${t('인벤토리')}</div>
          <div class="item">
            <div class="ic">🎒</div>
            <div class="grow"><div class="tt">${t('무기 인벤토리 확장')}</div>
              <div class="ss">${t('현재')} ${invSlots()}${t('칸 ·')} ${nextSlotTier() ? t('다음 ') + nextSlotTier().slots + t('칸') : t('최대')}</div></div>
            <div class="rt">${nextSlotTier() ? `<span class="rew">${nextSlotTier().cost}${ico('dia')}</span><button class="mini pri" data-act="buySlot">${t('확장')}</button>` : '<button class=\"mini\" disabled>' + t('최대') + '</button>'}</div>
          </div>
          <div class="sectiontitle">${t('다이아 패키지')}</div>
          <div class="list">${STORE_DIA_SKUS.map(row).join('')}</div>
          <div class="sectiontitle">${t('5분 전투 버프 (광고)')}</div>
          <div class="list">
            <div class="item"><div class="ic">🔥</div><div class="grow"><div class="tt">${t('화력 2배 · 5분')}</div><div class="ss">${t('보상형 광고 시청')}</div></div><button class="mini pri" data-act="adBuff" data-arg="atk">${t('📺 시청')}</button></div>
            <div class="item"><div class="ic">⚡</div><div class="grow"><div class="tt">${t('연사 2배 · 5분')}</div><div class="ss">${t('보상형 광고 시청')}</div></div><button class="mini pri" data-act="adBuff" data-arg="spd">${t('📺 시청')}</button></div>
            <div class="item"><div class="ic">${ico('coin')}</div><div class="grow"><div class="tt">${t('골드 2배 · 5분')}</div><div class="ss">${t('보상형 광고 시청')}</div></div><button class="mini pri" data-act="adBuff" data-arg="gold">${t('📺 시청')}</button></div>
          </div>
          <div class="sectiontitle">${t('무료 다이아')}</div>
          <div class="item">
            <div class="ic">📺</div>
            <div class="grow"><div class="tt">${t('광고 보고 다이아 받기')}</div><div class="ss">${t('하루 여러 번 가능 · 보상형 광고')}</div></div>
            <div class="rt"><button class="mini pri" data-act="adFreeDia">${t('시청')}</button></div>
          </div>
          <div class="row" style="gap:7px;margin-top:2px">
            <button class="btn ghost grow" data-act="restore">${t('구매 복원')}</button>
          </div>
          <div class="tiny" style="margin-top:4px">${t('※ 스토어 빌드에서는 Google Play 결제창이 열리고 영수증 확인 후 지급됩니다. 가격은 스토어가 알려준 현지 통화 가격으로 표시됩니다. 브라우저 시험판에서는 실제 결제가 발생하지 않습니다.')}</div>
        </div>
      </div>`);
  },

  /* ---- 설정 · 도움말 ---- */
  settings(sub) {
    sub = (sub === 'help' || sub === 'config') ? sub : (UI.setTab || 'config');
    UI.setTab = sub;
    const tg = (k, on, dis) => `<button class="mini ${on ? 'pri' : ''}" data-act="setToggle" data-arg="${k}" ${dis ? 'disabled' : ''}>${on ? 'ON' : 'OFF'}</button>`;
    const row = (ic, tt, ss, right) => `<div class="item"><div class="ic">${ic}</div><div class="grow"><div class="tt">${tt}</div><div class="ss">${ss}</div></div>${right ? `<div class="rt">${right}</div>` : ''}</div>`;
    let body = '';
    if (sub === 'help') {
      const slots = skinSlotList();
      const wear = slots.filter(Boolean).length;
      body = `
        ${row('🛡️', t('스킨 — 용병별 장착'), `${t('용병 1·2·3 각자 스킨을 따로 입힐 수 있습니다. 지금')} ${wear}${t('/3 장착. 장착한 스킨 3개의 화력·연사·치명타·골드 보너스가 모두 합산되고, 용병마다 색조가 달라 외형으로 구분됩니다. (수집 → 스킨)')}`)}
        ${row('🐾', t('펫 — 3슬롯 동시 출격'), t('펫을 최대 3마리까지 동시에 데리고 다닙니다. 화력·골드·치명타 확률·치명타 피해·연사·보스 피해 보너스가 전부 합산됩니다. (수집 → 펫)'))}
        ${row('🦴', t('간식 창고 — 치명타 확률 / 피해'), t('같은 등급 간식 2개를 합성해 26등급까지 키웁니다. 치명타 확률은 100%까지 그대로 발동하고, 100%를 넘는 초과분은 치명타 피해(초과 ×') + CRIT_OVER_TO_DMG + t(')로 전환되어 한 푼도 버려지지 않습니다. (수집 → 간식 창고)'))}
        ${row('🔧', t('무기 합성 — 26등급 · 500칸'), t('같은 종류·같은 등급 총 2정을 드래그(또는 탭 2번)하면 한 단계 위 등급이 됩니다. D → ★3 총 26단계. 인벤토리는 최대 500칸(100칸 단위 페이지)까지 확장되고, 최고등급 정렬·자동합성을 지원합니다.'))}
        ${row('⚡', nm4({ ko: '연사 — 초당 90발 · 초과분은 피해로', en: 'Fire Rate — 90 shots/s, overflow → damage', ja: '連射 — 毎秒90発・超過分はダメージへ', zh: '射速 — 每秒90发·超出转伤害' }),
          nm4({ ko: '연사 강화는 초당 90발까지 실제로 발사되고, 그 위의 연사는 1발 피해로 전환됩니다. 연사를 아무리 올려도 화력이 버려지지 않고, 적 체력도 실제 화력에 맞춰 계산되어 스테이지가 막히지 않습니다.',
            en: 'Fire rate fires up to 90 shots per second; anything beyond that is converted into per-shot damage. No upgrade is wasted, and enemy HP is scaled to your real firepower, so stages never stall.',
            ja: '連射は毎秒90発まで実際に発射され、それを超える連射は1発のダメージに変換されます。強化が無駄にならず、敵の体力も実際の火力に合わせて計算されるため、ステージが詰まりません。',
            zh: '射速每秒最多实际发射90发，超出的射速会转换为一发伤害。强化不会被浪费，敌人血量也按实际火力计算，关卡不会卡住。' }))}
        ${row('🌀', t('환생 — 영구 성장'), t('STAGE 10부터 환생할 수 있습니다. 스테이지·골드·스탯은 초기화되지만 총기·간식 창고·스킨·펫·인벤토리 확장·환생 포인트는 그대로 유지됩니다. 환생 포인트로 화력·연사·골드 영구 강화. (환생 버튼)'))}
        ${row('💡', t('막힐 때'), t('화력 자동배치 → 같은 총 합성 → 안 되면 환생 순서로 진행하면 가장 빨리 앞으로 나갑니다. 보스 구역(5스테이지마다)은 분대 3슬롯을 먼저 여는 게 효율적입니다.'))}
        <div class="tiny">${t('화면 흔들림이 불편하면 이 창의 설정 탭에서 바로 끌 수 있습니다.')}</div>`;
    } else {
      body = `
        ${row('☁️', t('계정 · 클라우드 세이브'), Account.statusLine(), `<button class="mini pri" data-act="acctOpen">${t('열기')}</button>`)}
        <div class="hr"></div>
        ${row('🔊', t('효과음'), S.muted ? t('사격·합성·보상 효과음 꺼짐') : t('사격·합성·보상 효과음 켜짐'), tg('sound', !S.muted))}
        ${row('💥', t('화면 흔들림'), shakeOn() ? t('보스 등장·처치에만 약하게 흔들립니다') : t('화면 흔들림 꺼짐 (가장 편안함)'), tg('shake', shakeOn()))}
        ${row('⚙️', t('자동 업그레이드'), S.ads.autoUpgrade ? (settingsOn('autoUp') ? t('골드가 남으면 화력·연사·수금 자동 강화') : t('자동 강화 꺼짐 (직접 강화)')) : t('상점에서 구매하면 사용할 수 있습니다'), S.ads.autoUpgrade ? tg('autoUp', settingsOn('autoUp')) : '<button class=\"mini pri\" data-act=\"openShop\">' + t('상점') + '</button>')}
        <div class="hr"></div>
        <div class="item"><div class="ic">🌐</div><div class="grow"><div class="tt">${t('언어')}</div><div class="ss">${t('언어를 바꾸면 화면 전체가 바로 바뀝니다')}</div></div></div>
        <div class="row" style="gap:5px;flex-wrap:wrap">
          ${LANGS.map(l => `<button class="mini ${LANG === l.k ? 'pri' : ''}" data-act="setLang" data-arg="${l.k}" lang="${l.k}">${l.nm}</button>`).join('')}
        </div>
        ${row('🔔', t('보상형 광고'), S.ads.removed ? t('광고 제거 패스 적용 중 (즉시 수령)') : t('광고 보고 2배 버프·다이아 수령'))}
        <div class="hr"></div>
        ${row('🎬', t('타이틀 화면 다시 보기'), t('타이틀 · 로딩 화면을 처음부터 다시 재생합니다'), `<button class="mini pri" data-act="replayIntro">${t('다시 보기')}</button>`)}
        <button class="btn ghost wide" data-act="setTab" data-arg="help">${t('도움말 보기 (스킨 · 펫 · 간식 창고 · 합성 · 환생)')}</button>
        <div class="tiny">${t('배경음악은 없고 효과음만 재생됩니다. 설정은 저장되어 다음에 켜도 그대로 유지됩니다.')}</div>`;
    }
    openSheet(`
      <div class="sheet" style="max-width:360px">
        <div class="shead"><h3>${t('설정 · 도움말')}</h3><span class="sub">${t('게임 안내')}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody">
          <div class="row" style="gap:5px">
            <button class="mini ${sub === 'config' ? 'pri' : ''}\" data-act=\"setTab\" data-arg=\"config\">${t('설정')}</button>
            <button class="mini ${sub === 'help' ? 'pri' : ''}\" data-act=\"setTab\" data-arg=\"help\">${t('도움말')}</button>
          </div>
          ${body}
        </div>
      </div>`);
  },

  /* ---- 뽑기 ---- */
  pull() {
    openSheet(`
      <div class="sheet" style="max-width:340px">
        <div class="shead"><h3>${t('보급 상자')}</h3><span class="sub">${t('다이아로 총기 획득')}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody">
          <div class="item"><div class="ic">🎰</div><div class="grow"><div class="tt">${t('1회 뽑기')}</div><div class="ss">${t('D~A 등급 총기 1정')}</div></div><button class="mini pri" data-act="pull1">10${ico('dia')}</button></div>
          <div class="item"><div class="ic">🎁</div><div class="grow"><div class="tt">${t('10연차')}</div><div class="ss">${t('B 등급 1정 확정 · 10정 획득')}</div></div><button class="mini pri" data-act="pull10">90${ico('dia')}</button></div>
          <div class="tiny">${t('보유 다이아')} ${fmtInt(S.dia)}${ico('dia')} ${t('· 인벤토리')} ${usedSlots()}/${invSlots()}</div>
        </div>
      </div>`);
  },

  /* ---- 환생 ---- */
  prestige() {
    const gain = prestigeGain();
    const p = S.perm;
    openSheet(`
      <div class="sheet">
        <div class="shead"><h3>${t('환생')}</h3><span class="sub">STAGE ${S.stage} ${t('· 보유 P')} ${fmtInt(S.prestigePts)}</span><button class="x" data-act="close">✕</button></div>
        <div class="sbody scrollpane">
          <div class="item" style="border-color:${gain > 0 ? '#f0a51e' : 'rgba(148,180,210,.24)'}">
            <div class="ic">🌀</div>
            <div class="grow"><div class="tt">${t('이번 환생 획득')}</div><div class="ss">${gain > 0 ? t('환생 포인트 +') + fmtInt(gain) + t(' · 90초 화력/연사 2배 버프') : t('STAGE 10 이상에서 환생 가능')}</div></div>
            <div class="rew" style="font-size:13px">${gain > 0 ? '+' + fmtInt(gain) : '—'}</div>
          </div>
          <div class="tiny">${t('환생하면 스테이지·골드·스탯이 초기화되지만')} <b>${t('총기·간식 창고·스킨·펫·환생 포인트')}</b>${t('는 유지됩니다.')}</div>
          <div class="sectiontitle">${t('영구 업그레이드')}</div>
          <div class="list">
            ${[['atk', t('화력 +25%'), '🔥'], ['spd', t('연사 +8%'), '⚡'], ['gld', t('골드 +30%'), ico('coin')]].map(([k, d, ic]) => `
              <div class="item">
                <div class="ic">${ic}</div>
                <div class="grow"><div class="tt">${d}</div><div class="ss">Lv.${p[k]} ${t('· 다음 비용')} ${prestigeCost(p[k])}P</div></div>
                <button class="mini pri" data-act="permUp" data-arg="${k}" ${S.prestigePts < prestigeCost(p[k]) ? 'disabled' : ''}>${t('강화')}</button>
              </div>`).join('')}
          </div>
          <button class="btn primary wide" data-act="doPrestigeAd" ${gain > 0 ? '' : 'disabled'}>${t('📺 광고 보고 환생 포인트 3배 (+')}${gain > 0 ? fmtInt(gain * 3) : 0})</button>
          <button class="btn danger wide" data-act="doPrestige" ${gain > 0 ? '' : 'disabled'}>${t('환생 실행 (STAGE 1로)')}</button>
          <div class="tiny">${t('환생 횟수')} ${S.prestigeCount}${t('회 · 최고 STAGE')} ${S.bestStage}</div>
        </div>
      </div>`);
  },
};

/* ---------- 보석 광산 ---------- */
function minePending() {
  const hrs = clamp((Date.now() - (S.mine.last || Date.now())) / 3600000, 0, 8);
  return Math.floor(hrs * 10); // 시간당 10 다이아, 최대 80
}
function canClaimAttendance() {
  return S.attendance.lastClaim !== todayKey() && S.attendance.day < 7;
}

/* ---------- 액션 ---------- */
const ACTIONS = {
  close: () => { closeSheet(); },
  openShop: () => { UI.switchTab('shop'); },
  confirmBuy: (sku) => { Store.mockApprove(sku || Store.mockSku); },
  buy: (sku) => { Store.buy(sku); },
  restore: () => { Store.restore(false); },
  buySlot: () => {
    if (!expandInventory()) return;
    const h = $('#overlay .shead h3');
    const title = h ? h.textContent : '';
    if (title.indexOf(t('인벤토리')) === 0) Panel.invExpand();
    else if (title.indexOf(t('상점')) === 0) Panel.shop();
  },
  pull1: () => doPull(1),
  pull10: () => doPull(10),
  pull100: () => doPull(100),
  autoDeploy2: () => { autoDeploy(); Panel.armory(); },
  sortInv: () => {
    const used = packInventoryByRank();
    if (!used) { toast(t('정렬할 무기가 없습니다')); return; }
    UI.buildGrid(); UI.syncAll(); save();
    toast(t('최고 등급순으로 정렬했습니다'));
  },
  statMaxBuy: (k) => {
    const p = (STATMAX && STATMAX.k === k) ? STATMAX : statMaxPlan(k);
    if (!p || p.cnt <= 0) { toast(t('골드가 부족합니다')); SFX.fail(); return; }
    if (clampGold(S.gold) < p.totalCost) { toast(t('골드가 부족합니다')); SFX.fail(); return; }
    S.gold = clampGold(S.gold - p.totalCost);
    S.stats[k] += p.cnt;
    STATMAX = null;
    SFX.prestige();
    UI.syncAll(); save();
    toast(STAT_LABEL[k] + ' Lv.' + p.from + ' → Lv.' + p.to + ' (+' + fmtInt(p.cnt) + ') · -' + fmt(p.totalCost) + t(' 다이아'), 2400);
    closeSheet();
  },
  autoMerge: () => {
    const used = usedSlots(), m = invSlots();
    if (used >= m) { toast(t('빈 칸이 없습니다')); return; }
    packInventoryByRank();
    UI.buildGrid(); UI.syncCats(); save();
    toast(t('빈 칸 ') + (m - used) + t('개 정리 완료'));
  },
  /* 뽑기 결과 팝업용 — 팝업을 닫지 않고 인벤토리 전체를 연쇄 자동합성 */
  autoMergeGuns: () => {
    autoMergeAll();
    UI.syncAll(); save();
  },
  invPage: (p) => {
    p = +p;
    if (p < 0 || p >= invPages()) return;
    UI.invPage = p; UI.sel = -1;
    UI.buildGrid(); UI.syncCats();
    SFX.click();
  },
  collectTab: (t) => Panel.collect(t),
  treatSel: (i) => {
    i = +i;
    if (i < 0 || i >= treatSlots()) return;
    if (UI.treatSel === i) { UI.treatSel = -1; Panel.collect('treat'); return; }
    UI.treatSel = i; Panel.collect('treat');
  },
  treatMerge: () => {
    const i = UI.treatSel;
    const cur = S.treats[i];
    if (!cur) return;
    if (cur.grade >= TREAT_MAX) { toast(t('최고 등급 간식 창고입니다')); return; }
    const fs = treatSlots();
    const others = [];
    for (let k = 0; k < fs; k++) if (k !== i && S.treats[k] && S.treats[k].grade === cur.grade) others.push({ f: S.treats[k], k });
    if (!others.length) { toast(t('같은 등급 간식이 부족합니다')); return; }
    const o = others[0];
    S.treats[i] = { grade: cur.grade + 1 };
    S.treats[o.k] = null;
    SFX.merge();
    toast(treatName(cur.grade + 1) + t(' 진화!'));
    UI.treatSel = -1; Panel.collect('treat'); UI.syncAll(); save();
  },
  treatPull: () => {
    if (S.cd.treat > Date.now()) { toast(t('무료 뽑기 쿨다운 ') + Math.ceil((S.cd.treat - Date.now()) / 1000) + 's'); return; }
    addTreat();
    S.cd.treat = Date.now() + 60000;
    Panel.collect('treat'); UI.syncAll(); save();
  },
  treatPullDia: () => {
    if (S.dia < 50) { toast(t('다이아가 부족합니다')); return; }
    S.dia -= 50; addTreat(1); Panel.collect('treat'); UI.syncAll(); save();
  },
  treatPullMax: () => { pullTreatMax(); },
  treatPullAd: () => {
    Ads.show('treat', () => { addTreat(); Panel.collect('treat'); UI.syncAll(); save(); });
  },
  autoFishMerge: () => {
    const n = autoMergeTreats();
    if (UI.treatSel >= 0 && !S.treats[UI.treatSel]) UI.treatSel = -1;
    if (!n) { toast(t('합성할 짝이 없습니다')); SFX.fail(); return; }
    SFX.merge();
    toast(t('간식 창고 자동합성 ') + n + t('회 완료'), 2200);
    Panel.collect('treat'); UI.syncAll(); save();
  },
  equipSkin: (k) => {
    if (!skinExists(k) || !skinOwned(k)) { toast(t('아직 보유하지 않은 스킨입니다')); return; }
    const slots = ensureSkinSlots();
    const i = (UI.skinSlot >= 0 && UI.skinSlot < SKIN_SLOTS_MAX) ? UI.skinSlot : 0;
    /* 한 스킨은 한 용병만 — 다른 슬롯에 이미 입고 있으면 중복 장착을 막는다 */
    const other = slots.indexOf(k);
    if (other >= 0) {
      if (other === i) { toast(skinName(k) + t(' 은(는) 이미 용병 ') + (i + 1) + t('번 슬롯에 장착 중입니다')); SFX.fail(); }
      else { toast(skinName(k) + t(' 은(는) 이미 용병 ') + (other + 1) + t('번 슬롯에 장착 중입니다'), 2000); SFX.fail(); }
      Panel.collect('skin');
      return;
    }
    slots[i] = k;
    S.skins.equipped = slots[0] || 'rookie';
    SFX.click();
    toast(skinName(k) + t(' · 용병 ') + (i + 1) + t(' 장착'), 1600);
    Panel.collect('skin'); UI.syncAll(); save();
  },
  /* 용병 슬롯의 스킨을 벗긴다 (기본 외형으로 복귀) */
  unequipSkin: (i) => {
    i = +i;
    if (!(i >= 0 && i < SKIN_SLOTS_MAX)) return;
    const slots = ensureSkinSlots();
    const was = slots[i];
    slots[i] = null;
    S.skins.equipped = slots[0] || 'rookie';
    SFX.click(); toast(t('용병 ') + (i + 1) + t(' 스킨 해제') + (was ? ' · ' + skinName(was) : ''));
    Panel.collect('skin'); UI.syncAll(); save();
  },
  skinSlotSel: (i) => {
    i = +i;
    if (!(i >= 0 && i < SKIN_SLOTS_MAX)) return;
    UI.skinSlot = i; SFX.click(); Panel.collect('skin');
  },
  buySkin: (k) => {
    const sk = skinDef(k);
    if (sk.unlock && S.bestStage < sk.unlock) { toast('STAGE ' + sk.unlock + t(' 달성 시 해금')); return; }
    if (S.dia < sk.cost) { toast(t('다이아가 부족합니다')); return; }
    S.dia -= sk.cost;
    if (!Array.isArray(S.skins.owned)) S.skins.owned = ['rookie'];
    if (!S.skins.owned.includes(k)) S.skins.owned.push(k);
    const slots = ensureSkinSlots();
    const i = (UI.skinSlot >= 0 && UI.skinSlot < SKIN_SLOTS_MAX) ? UI.skinSlot : 0;
    /* 이미 다른 용병이 입고 있는 스킨이면 해금만 하고 장착은 건드리지 않는다 */
    const other = slots.indexOf(k);
    if (other < 0) slots[i] = k;
    S.skins.equipped = slots[0] || 'rookie';
    SFX.prestige();
    toast(other >= 0
      ? skinName(k) + t(' 해금 · 이미 용병 ') + (other + 1) + t('번 슬롯에 장착 중')
      : skinName(k) + t(' 해금 · 용병 ') + (i + 1) + t(' 장착'));
    Panel.collect('skin'); UI.syncAll(); save();
  },
  /* 설정 · 도움말 */
  setTab: (v) => { UI.setTab = (v === 'help') ? 'help' : 'config'; Panel.settings(UI.setTab); },
  /* 설정 → 타이틀 화면 다시 보기: 설정 창을 닫고 기동 화면을 처음부터 재생 */
  replayIntro: () => { SFX.click(); closeSheet(); Splash.replay(); },
  /* 언어 전환 — HUD·탭·현재 화면이 즉시 바뀐다 */
  setLang: (k) => {
    if (!setLang(k)) return;
    SFX.click(); UI.syncAll(); save();
    Panel.settings(UI.setTab || 'config');
  },
  setToggle: (k) => {
    const st = ensureSettings();
    if (k === 'sound') { S.muted = !S.muted; SFX.setMute(S.muted); }
    else if (k === 'shake') { st.shake = !shakeOn(); }
    else if (k === 'autoUp') {
      if (!S.ads.autoUpgrade) { toast(t('상점에서 자동 업그레이드를 먼저 구매하세요')); return; }
      st.autoUp = !settingsOn('autoUp');
    }
    SFX.click(); UI.syncHud(); save();
    Panel.settings(UI.setTab);
  },
  buyPet: (k) => {
    const p = petDef(k);
    if (p.unlock && S.bestStage < p.unlock) { toast('STAGE ' + p.unlock + t(' 달성 시 해금')); SFX.fail(); return; }
    if (!S.pets.owned.includes(k)) {
      if (S.dia < p.cost) { toast(t('다이아가 부족합니다')); return; }
      S.dia -= p.cost; S.pets.owned.push(k);
    }
    setPetSlot(-1, k);
    SFX.prestige(); toast(petName(k) + t(' 입양 · ') + (petSlotList().indexOf(k) + 1) + t('번 슬롯 장착'));
    Panel.collect('pet'); UI.syncAll(); save();
  },
  equipPet: (k) => {
    if (k === 'none') {
      // 전체 해제
      const slots = ensurePetSlots();
      slots[0] = slots[1] = slots[2] = null;
      S.pets.equipped = 'none';
      SFX.click(); toast(t('장착 펫을 모두 해제했습니다'));
    } else {
      const was = petSlotList().indexOf(k);
      if (was >= 0) { toast(petName(k) + t(' 은(는) 이미 ') + (was + 1) + t('번 슬롯에 있습니다')); return; }
      if (!setPetSlot(UI.petSlot, k)) return;
      SFX.click(); toast(petName(k) + t(' 장착 · ') + (petSlotList().indexOf(k) + 1) + t('번 슬롯'));
    }
    Panel.collect('pet'); UI.syncAll(); save();
  },
  petSlotSel: (i) => {
    i = +i;
    if (i >= petSlotsUnlocked()) return;
    UI.petSlot = i; SFX.click(); Panel.collect('pet');
  },
  unlockPetSlot: () => {
    const un = petSlotsUnlocked();
    if (un >= PET_SLOTS_MAX) { toast(t('펫 슬롯이 이미 최대(3칸)입니다')); return; }
    const cost = PET_SLOT_COST[un];
    if (S.dia < cost) { toast(t('다이아 ') + fmtInt(cost) + t('개가 필요합니다')); SFX.fail(); return; }
    S.dia -= cost;
    S.pets.unlocked = un + 1;
    ensurePetSlots();
    UI.petSlot = un;
    SFX.prestige(); toast(t('펫 슬롯 ') + (un + 1) + t('번 해금 · -') + fmtInt(cost) + t(' 다이아'), 2200);
    Panel.collect('pet'); UI.syncAll(); save();
  },
  unequipPet: (i) => {
    const slots = ensurePetSlots();
    i = +i;
    if (i < 0 || i >= PET_SLOTS_MAX) return;
    const was = slots[i];
    slots[i] = null;
    S.pets.equipped = slots[0] || 'none';
    SFX.click(); toast((was ? petName(was) : t('펫')) + t(' 해제'));
    Panel.collect('pet'); UI.syncAll(); save();
  },
  buyTreatSlot: () => {
    if (!expandVault()) return;
    if (UI.treatSel >= treatSlots()) UI.treatSel = -1;
    Panel.collect('treat');
  },
  claimD: (k) => {
    const d = DAILY.find(x => x.k === k); if (!d || !Missions.claimable(d, false)) return;
    S.missions.claimedD[k] = 1; grantDia(d.rew, missionTitle(d)); SFX.coin();
    Panel.mission(); UI.syncAll(); save();
  },
  claimW: (k) => {
    const d = WEEKLY.find(x => x.k === k); if (!d || !Missions.claimable(d, true)) return;
    S.missions.claimedW[k] = 1; grantDia(d.rew, missionTitle(d)); SFX.coin();
    Panel.mission(); UI.syncAll(); save();
  },
  /* 일일 미션 달성분 일괄 수령 */
  claimDailyAll: () => {
    checkReset();
    const list = DAILY.filter(d => Missions.claimable(d, false));
    if (!list.length) { toast(t('받을 일일 미션이 없습니다')); SFX.click(); return; }
    let sum = 0;
    list.forEach(d => { S.missions.claimedD[d.k] = 1; sum += d.rew; });
    SFX.mergeChain();
    grantDia(sum, t('일일 미션 ') + list.length + t('건 일괄 수령'));
    Panel.mission(); UI.syncAll(); save();
  },
  /* 주간 미션 달성분 일괄 수령 */
  claimWeeklyAll: () => {
    checkReset();
    const list = WEEKLY.filter(d => Missions.claimable(d, true));
    if (!list.length) { toast(t('받을 주간 미션이 없습니다')); SFX.click(); return; }
    let sum = 0;
    list.forEach(d => { S.missions.claimedW[d.k] = 1; sum += d.rew; });
    SFX.mergeChain();
    grantDia(sum, t('주간 미션 ') + list.length + t('건 일괄 수령'));
    Panel.mission(); UI.syncAll(); save();
  },
  claimAtt: () => {
    if (!canClaimAttendance()) { toast(t('오늘은 이미 출석했습니다')); return; }
    const rew = [20, 30, 50, 80, 120, 200, 400][S.attendance.day] || 20;
    S.attendance.day = (S.attendance.day + 1) % 7;
    S.attendance.lastClaim = todayKey();
    grantDia(rew, t('출석 보상')); SFX.prestige();
    Panel.mission(); UI.syncAll(); save();
  },
  claimMine: () => {
    const n = minePending();
    if (n < 1) return;
    S.mine.last = Date.now();
    grantDia(n, t('보석 광산')); SFX.coin();
    Panel.mission(); UI.syncAll(); save();
  },
  adMine: () => {
    const n = minePending();
    if (n < 1) return;
    Ads.show('mine', () => {
      S.mine.last = Date.now();
      grantDia(n * 4, t('광산 4배')); SFX.prestige();
      Panel.mission(); UI.syncAll(); save();
    });
  },
  startBoss: () => {
    if ((S.cd.boss || 0) > Date.now()) return;
    S.cd.boss = Date.now() + 300000;
    closeSheet();
    $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'battle'));
    Battle.startTimed('boss', 60, res => Panel.result(res));
    toast(t('보스전 시작 · 60초'));
  },
  startChallenge: () => {
    if ((S.cd.challenge || 0) > Date.now()) return;
    S.cd.challenge = Date.now() + 180000;
    closeSheet();
    $$('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'battle'));
    Battle.startTimed('challenge', 60, res => Panel.result(res));
    toast(t('파괴 도전 시작 · 60초'));
  },
  adFreeDia: () => {
    Ads.show('free', () => { grantDia(30, t('무료 다이아')); SFX.coin(); UI.syncAll(); save(); });
  },
  adBuff: (k) => {
    if (k === 'prestigeDummy') return;
    Ads.show(k, () => {
      const until = Date.now() + 300000;
      if (k === 'atk') S.buffs.atk = until;
      if (k === 'spd') S.buffs.spd = until;
      if (k === 'gold') S.buffs.gold = until;
      toast(typeLabel(k) + t(' 적용'));
      UI.syncBuffs(); UI.syncStats(); save();
    });
  },
  permUp: (k, quiet) => {
    const cost = prestigeCost(S.perm[k]);
    if (S.prestigePts < cost) {
      if (!quiet) { toast(t('환생 포인트가 부족합니다')); SFX.fail(); }
      return false;
    }
    S.prestigePts -= cost; S.perm[k]++;
    SFX.buyTick(S.perm[k]);
    if (quiet) { refreshPrestigeRows(); UI.syncStats(); }
    else { Panel.prestige(); UI.syncAll(); save(); }
    return true;
  },
  doPrestige: () => {
    const gain = prestigeGain();
    if (gain <= 0) return;
    finishPrestige(gain);
  },
  doPrestigeAd: () => {
    const gain = prestigeGain();
    if (gain <= 0) return;
    Ads.show('prestige', () => { finishPrestige(gain * 3); });
  },
  prestigeBoostAd: () => { },
};
/* 계정 · 클라우드 세이브 동작 (src/account.js) */
Object.assign(ACTIONS, Account.actions);
function finishPrestige(gain) {
  S.prestigePts += gain;
  S.prestigeCount++;
  S.stats_total.prestiges++;
  S.stage = 1; S.kills = 0; S.killsNeed = 6;
  S.gold = 0; S.stats = { atk: 1, spd: 1, gld: 1 };
  S.prestigeBuffUntil = Date.now() + 90000;
  SFX.prestige();
  Battle.resetStage(); Battle.flash('#ffd166', 0.5); Battle.shake(5, 0.35);
  closeSheet();
  UI.syncAll(); save();
  toast(t('환생 완료 · P +') + fmtInt(gain) + t(' · 90초 화력/연사 2배'));
}

/* ---------- 뽑기 실행 ---------- */
/* 등급 뽑기 — 스테이지가 깊어질수록 상위 등급이 조금씩 나온다 (합성이 주 경로) */
function pullGrade() {
  const st = S.stage;
  const r = Math.random();
  if (st >= 80 && r < 0.005) return 5;     // X
  if (st >= 60 && r < 0.015) return 4;     // S
  if (st >= 40 && r < 0.04) return 3;      // A
  if (st >= 20 && r < 0.08) return 3;      // A
  if (st >= 8 && r < 0.16) return 2;       // B
  if (r < 0.42) return 1;                  // C
  return 0;
}
/* ---------- 100연차 (A등급 이상 전용) ---------- */
const PULL100_COST = 1500;
const PULL100_MIN = 3;        // A등급
const PULL100_NEED_FREE = 12; // 이보다 빈 칸이 적으면 안내 후 중단
let LAST_PULL = null;
/* A등급 이상 전용 등급 추첨 — 최소 A(3), 스테이지가 깊으면 상위가 조금 더 */
function pullGradeA() {
  const r = Math.random();
  const hi = S.stage >= 80 ? 0.10 : (S.stage >= 40 ? 0.05 : 0);
  if (r < 0.005) return 7;            // SSS 0.5%
  if (r < 0.020) return 6;            // SS  1.5%
  if (r < 0.080) return 5;            // X   6%
  if (r < 0.300 + hi) return 4;       // S  22% (+스테이지 보정)
  return 3;                           // A  70% (-보정)
}
/* 같은 종류·같은 등급을 합쳐 개수를 cap 이하로 압축 (높은 등급 우선) */
function compressGuns(list, cap) {
  const arr = list.slice().sort((a, b) => a.grade - b.grade);
  let guard = 0;
  while (arr.length > cap && guard++ < 4000) {
    let done = false;
    for (let i = arr.length - 1; i > 0 && !done; i--) {
      const a = arr[i];
      if (a.grade >= GMAX) continue;
      for (let j = i - 1; j >= 0; j--) {
        const b = arr[j];
        if (b.fam === a.fam && b.grade === a.grade) {
          arr[i] = { id: a.id, fam: a.fam, grade: a.grade + 1 };
          arr.splice(j, 1);
          done = true;
          break;
        }
      }
    }
    if (!done) break;
    arr.sort((a, b) => a.grade - b.grade);
  }
  return arr;
}
function doPull100() {
  const cost = PULL100_COST;
  if (S.dia < cost) { toast(t('다이아 ') + fmtInt(cost) + t('개가 필요합니다')); SFX.fail(); return; }
  const free = freeSlots();
  if (free < PULL100_NEED_FREE) {
    const nx = nextSlotTier();
    toast(t('인벤토리 빈 칸이 ') + free + t('칸뿐입니다') + (nx ? t(' · 비우기나 칸 확장(') + nx.cost + t(' 다이아부터) 후 다시 시도하세요') : t(' · 무기를 정리한 뒤 다시 시도하세요')), 2600);
    SFX.fail();
    return;
  }
  S.dia -= cost;
  const got = [];
  for (let i = 0; i < 100; i++) got.push(newGun(pick(FAMK), pullGradeA()));
  // 빈 칸이 모자라면 뽑은 100정끼리 자동합성으로 압축
  let packed = got.length > free ? compressGuns(got, free) : got.slice();
  packed.sort((a, b) => (b.grade - a.grade) || gunPower(b) - gunPower(a));
  const place = packed.slice(0, free);
  const overflow = packed.slice(free);
  let placed = 0;
  for (const g of place) {
    const idx = freeSlotIndex();
    if (idx < 0) break;
    S.guns[idx] = g;
    S.codex[g.fam + GRADES[g.grade].k] = 1;
    placed++;
  }
  // 압축해도 자리가 모자란 만큼은 뽑기 단가(15다이아)로 돌려준다
  let refund = 0;
  if (overflow.length) {
    refund = Math.round(cost / got.length * overflow.length);
    S.dia += refund;
  }
  S.stats_total.pulls += got.length;
  Missions.add('pull', got.length);
  SFX.prestige();
  const grades = got.map(g => g.grade);
  LAST_PULL = { count: got.length, min: Math.min.apply(null, grades), max: Math.max.apply(null, grades),
    grades, packed: packed.length, placed, free, compressed: packed.length < got.length,
    overflow: overflow.length, refund };
  const counts = {};
  grades.forEach(g => { counts[g] = (counts[g] || 0) + 1; });
  const summary = Object.keys(counts).map(Number).sort((a, b) => b - a)
    .map(g => `<span class="pill" style="color:${GRADES[g].color}">${gLb(GRADES[g])} ×${counts[g]}</span>`).join(' ');
  const top = place.filter(g => g.grade >= 4).slice(0, 18);
  const cards = top.map((g, i) => {
    const gr = GRADES[g.grade];
    return `<div class="card" style="animation-delay:${Math.min(i * 45, 600)}ms;border-color:${gr.color}88;box-shadow:0 0 12px ${gr.color}33">
      <svg viewBox="0 0 24 24" style="fill:${gr.color}"><use href="#ic-${FAMS[g.fam].icon}"/></svg>
      <div class="cn grade-${gr.k}">${gLb(gr)} ${famName(g.fam)}</div>
      <div class="cg">${gLb(gr)}${t('등급')}</div></div>`;
  }).join('');
  let packMsg = packed.length < got.length
    ? `${t('빈 칸에 맞춰 같은 종류·등급을 자동합성해')} <b>${packed.length}${t('정')}</b>${t('으로 압축했습니다.')}`
    : t('100정 모두 인벤토리에 들어갔습니다.');
  if (overflow.length) packMsg += ` ${t('자리가 모자란')} <b>${overflow.length}${t('정')}</b>${t('은 훈련 지원금')} <b>${fmtInt(refund)}${ico('dia')}</b>${t('로 돌려드렸습니다.')}`;
  openSheet(`
    <div class="sheet pullsheet" style="max-width:360px">
      <div class="shead"><h3>${t('보급 결과')}</h3><span class="sub">${t('100회 · A↑ · -')}${fmtInt(cost)}${ico('dia')}</span><button class="x" data-act="close">✕</button></div>
      <div class="sbody">
        <div class="spills">${summary}</div>
        ${top.length ? `<div class="reel">${cards}</div>` : ''}
        <div class="tiny">${t('100정 모두 A등급 이상입니다.')} ${packMsg} ${t('같은 총을 드래그하면 직접 합성할 수 있어요.')}</div>
      </div>
      <div class="sfoot">
        <div class="row" style="gap:7px">
          <button class="btn ghost grow" data-act="close">${t('닫기')}</button>
          <button class="btn ghost grow" data-act="autoMergeGuns">${t('🔧 자동합성')}</button>
        </div>
        <button class="btn primary wide" data-act="pull100">${t('100회 더')} <b>1,500</b>${ico('dia')}</button>
      </div>
    </div>`);
  autoDeploy();
  UI.syncAll(); save();
}

function doPull(count) {
  if (count === 100) return doPull100();
  const cost = count === 1 ? 10 : 90;
  if (S.dia < cost) { toast(t('다이아가 부족합니다')); SFX.fail(); return; }
  const free = freeSlots();
  if (free < count) {
    const nx = nextSlotTier();
    toast(t('인벤토리 공간이 부족합니다 (필요 ') + count + ')' + (nx ? t(' · 칸 확장 가능 100 다이아부터') : ''));
    SFX.fail();
    return;
  }
  S.dia -= cost;
  const got = [];
  for (let i = 0; i < count; i++) {
    let gd = pullGrade();
    if (count === 10 && i === 0) gd = Math.max(gd, 2);
    const fam = pick(FAMK);
    const g = newGun(fam, gd);
    const idx = freeSlotIndex();
    S.guns[idx] = g;
    S.codex[fam + GRADES[gd].k] = 1;
    got.push(g);
  }
  S.stats_total.pulls += count;
  Missions.add('pull', count);
  SFX.gacha();
  const cards = got.map((g, i) => {
    const gr = GRADES[g.grade];
    return `<div class="card" style="animation-delay:${i * 45}ms;border-color:${gr.color}88;box-shadow:0 0 12px ${gr.color}33">
      <svg viewBox="0 0 24 24" style="fill:${gr.color}"><use href="#ic-${FAMS[g.fam].icon}"/></svg>
      <div class="cn grade-${gr.k}">${gLb(gr)} ${famName(g.fam)}</div>
      <div class="cg">${gLb(gr)}${t('등급')}</div></div>`;
  }).join('');
  openSheet(`
    <div class="sheet pullsheet" style="max-width:360px">
      <div class="shead"><h3>${t('보급 결과')}</h3><span class="sub">${count}${t('회 · -')}${cost}${ico('dia')}</span><button class="x" data-act="close">✕</button></div>
      <div class="sbody">
        <div class="reel">${cards}</div>
        <div class="tiny">${t('같은 총을 드래그해 합성하면 상위 등급이 됩니다. 인벤토리는 ＋칸 버튼으로 확장할 수 있어요.')}</div>
      </div>
      <div class="sfoot">
        <div class="row" style="gap:7px">
          <button class="btn ghost grow" data-act="close">${t('닫기')}</button>
          <button class="btn ghost grow" data-act="autoMergeGuns">${t('🔧 자동합성')}</button>
        </div>
        <button class="btn primary wide" data-act="${count === 10 ? 'pull10' : 'pull1'}">${count === 10 ? t('10회 더 뽑기 <b>90</b>') + ico('dia') : t('한 번 더 <b>10</b>') + ico('dia')}</button>
        ${count === 1 ? t('<button class="btn ghost wide" data-act="pull10">10연차로 돌리기 <b>90</b>') + ico('dia') + '</button>' : ''}
      </div>
    </div>`);
  autoDeploy();
  UI.syncAll(); save();
}

/* ---------- 간식 창고 ---------- */
/* 간식 창고 자동합성 — 해금된 칸의 같은 등급 짝을 높은 등급부터 연쇄로 모두 합치고 앞쪽으로 정리 */
function autoMergeTreats() {
  syncTreatArray();
  const fs = treatSlots();
  let merges = 0;
  for (;;) {
    const byGrade = {};
    for (let i = 0; i < fs; i++) {
      const f = S.treats[i];
      if (!f || f.grade >= TREAT_MAX || !TREATS[f.grade]) continue;
      (byGrade[f.grade] = byGrade[f.grade] || []).push(i);
    }
    let bestG = -1;
    for (const g in byGrade) if (byGrade[g].length >= 2 && +g > bestG) bestG = +g;
    if (bestG < 0) break;
    const [ia, ib] = byGrade[bestG];
    S.treats[ia] = { grade: bestG + 1 };
    S.treats[ib] = null;
    merges++;
  }
  if (merges) {
    const kept = [];
    for (let i = 0; i < fs; i++) if (S.treats[i]) kept.push(S.treats[i]);
    S.treats = kept;
    while (S.treats.length < fs) S.treats.push(null);
  }
  return merges;
}
function rollTreatGrade(minGrade) {
  const r = Math.random();
  const st = S.bestStage || 1;
  let gd = 0;
  if (st >= 80 && r < 0.015) gd = 5;        // X
  else if (st >= 60 && r < 0.045) gd = 4;   // S
  else if (r < 0.03) gd = 3;
  else if (r < 0.12) gd = 2;
  else if (r < 0.35) gd = 1;
  // 유료 뽑기는 최소 등급 한 단계 상향 (D→C)
  const mn = minGrade || 0;
  return gd < mn ? mn : gd;
}
function addTreat(minGrade) {
  syncTreatArray();
  const fs = treatSlots();
  let idx = -1;
  for (let i = 0; i < fs; i++) if (!S.treats[i]) { idx = i; break; }
  if (idx < 0) { toast(t('간식 창고가 가득 찼습니다 · ＋칸 확장이나 합성으로 공간 확보')); return; }
  const gd = rollTreatGrade(minGrade || 0);
  S.treats[idx] = { grade: gd };
  SFX.gacha();
  toast(treatName(gd) + t(' 획득!'));
}
/* 간식 창고 빈 칸 수 */
function treatEmpty() {
  syncTreatArray();
  const fs = treatSlots();
  let n = 0;
  for (let i = 0; i < fs; i++) if (!S.treats[i]) n++;
  return n;
}
/* 다이아로 살 수 있는 마리 수 */
function treatAffordable() { return Math.max(0, Math.floor((Number(S.dia) || 0) / 50)); }
/* 간식 창고 빈 칸·보유 다이아로 가능한 만큼 한 번에 뽑기 */
function pullTreatMax() {
  const empty = treatEmpty(), cnt = Math.min(empty, treatAffordable());
  if (cnt <= 0) {
    if (empty <= 0) toast(t('간식 창고가 가득 찼습니다 · ＋칸 확장이나 합성으로 공간 확보'));
    else toast(t('다이아가 부족합니다 (1회 50 다이아)'));
    SFX.fail();
    return 0;
  }
  S.dia = clampGold(S.dia - cnt * 50);
  const fs = treatSlots(), got = {};
  for (let n = 0; n < cnt; n++) {
    let idx = -1;
    for (let i = 0; i < fs; i++) if (!S.treats[i]) { idx = i; break; }
    if (idx < 0) break;
    const gd = rollTreatGrade(1);
    S.treats[idx] = { grade: gd };
    got[gd] = (got[gd] || 0) + 1;
  }
  const best = Object.keys(got).map(Number).sort((a, b) => b - a)[0];
  SFX.gacha();
  Panel.collect('treat'); UI.syncAll(); save();
  toast(t('간식 ') + cnt + t('개 획득 · -') + fmtInt(cnt * 50) + t(' 다이아') +
    (best > 0 ? t(' · 최고 ') + treatName(best) : ''), 2400);
  return cnt;
}

/* ---------- 스탯 최대 레벨 구매 (더블탭) ---------- */
Panel.statMaxConfirm = function (k) {
  const plan = statMaxPlan(k);
  STATMAX = plan;
  if (plan.cnt <= 0) {
    toast(t('골드가 부족합니다'));
    SFX.fail();
    return;
  }
  const nm = STAT_LABEL[k] || t('스탯');
  openSheet(`
    <div class="sheet" style="max-width:340px">
      <div class="shead"><h3>${nm} ${t('최대 강화')}</h3><span class="sub">${t('보유 골드 전액 사용')}</span><button class="x" data-act="close">✕</button></div>
      <div class="sbody">
        <div class="item"><div class="ic">${ico('coin')}</div><div class="grow">
          <div class="tt">${nm} Lv.${plan.from} → Lv.${plan.to} (+${fmtInt(plan.cnt)})</div>
          <div class="ss">${t('소모 골드')} ${fmt(plan.totalCost)}</div></div></div>
        <div class="tiny">${t('현재 보유한 골드를 사용해')} ${nm}${t('을(를) 가능한 최대 레벨(Lv.')}${plan.from} → Lv.${plan.to}, +${fmtInt(plan.cnt)}${t(')까지 구매하시겠습니까?')}<br>${t('소모 골드:')} ${fmt(plan.totalCost)} ${t('· 구매 후 잔액')} ${fmt(Math.max(0, clampGold(S.gold) - plan.totalCost))}</div>
        <div class="row" style="gap:7px">
          <button class="btn ghost grow" data-act="close">${t('취소')}</button>
          <button class="btn primary grow" data-act="statMaxBuy" data-arg="${k}">${t('최대 구매')}</button>
        </div>
      </div>
    </div>`);
  SFX.click();
};

/* ---------- 결과 모달 ---------- */
Panel.result = function (res) {
  let dia = 0, title = '', desc = '';
  if (res.mode === 'boss') {
    const frac = clamp(res.bossDamage / res.bossMax, 0, 1);
    dia = Math.max(3, Math.floor(frac * 180));
    title = frac >= 1 ? 'BOSS DOWN' : 'RAID RESULT';
    desc = t('누적 피해 ') + fmt(res.bossDamage) + t(' · 보스 체력 ') + Math.floor(frac * 100) + '%';
  } else {
    const k = res.kills;
    dia = k >= 35 ? 120 : k >= 25 ? 80 : k >= 15 ? 45 : k >= 8 ? 20 : 8;
    title = 'CHALLENGE RESULT';
    desc = t('장애물 ') + k + t('개 파괴');
  }
  grantDia(dia, title);
  SFX.prestige();
  openSheet(`
    <div class="sheet" style="max-width:330px">
      <div class="shead"><h3>${title}</h3><span class="sub">${t('보상 지급')}</span></div>
      <div class="sbody">
        <div class="item"><div class="ic">${ico('dia')}</div><div class="grow"><div class="tt">${t('다이아 +')}${fmtInt(dia)}</div><div class="ss">${desc}</div></div></div>
        <button class="btn primary wide" data-act="close">${t('확인')}</button>
      </div>
    </div>`);
  UI.syncAll(); save();
};

/* ---------- 오프라인 보상 ---------- */
function settleOffline() {
  const elapsed = clamp((Date.now() - (S.lastSeen || Date.now())) / 1000, 0, OFFLINE_MAX_H * 3600);
  if (elapsed < 60) return;
  const dps = Math.min(MAX_NUM, Math.max(10, squadDps()));
  const gold = safeNum(dps * elapsed * 0.22);
  const dia = Math.min(OFFLINE_MAX_H * 3, Math.floor(elapsed / 3600) * 3);
  S.gold = clampGold(S.gold + gold); S.dia = clampGold(S.dia + dia);
  const hh = Math.floor(elapsed / 3600), mm = Math.floor(elapsed % 3600 / 60);
  openSheet(`
    <div class="sheet" style="max-width:330px">
      <div class="shead"><h3>${t('오프라인 보상')}</h3><span class="sub">${hh > 0 ? hh + t('시간 ') : ''}${mm}${t('분 방치')}</span></div>
      <div class="sbody">
        <div class="item"><div class="ic">${ico('coin')}</div><div class="grow"><div class="tt">${t('골드 +')}${fmt(gold)}</div><div class="ss">${t('분대가 자리를 비운 동안 사냥했습니다')}</div></div></div>
        <div class="item"><div class="ic">${ico('dia')}</div><div class="grow"><div class="tt">${t('다이아 +')}${fmtInt(dia)}</div><div class="ss">${t('최대')} ${OFFLINE_MAX_H}${t('시간 누적')}</div></div></div>
        <button class="btn primary wide" data-act="close">${t('수령')}</button>
        <div class="tiny">${t('오프라인 보상은 최대')} ${OFFLINE_MAX_H}${t('시간까지 누적됩니다.')}</div>
      </div>
    </div>`);
  UI.syncAll(); save();
}

/* ---------- 자동 업그레이드 ---------- */
let autoT = 0;
function autoUpgradeTick() {
  if (!autoUpOn()) return;
  const now = performance.now();
  if (now - autoT < 1200) return;
  autoT = now;
  const order = ['atk', 'spd', 'gld'];
  // 가장 저렴한 것부터 — cost가 무한대/NaN이면 사지 않도록 유한수만 통과
  const opts = order.map(k => ({ k, c: statCostOf(k) })).filter(o => Number.isFinite(o.c) && o.c > 0 && S.gold >= o.c).sort((a, b) => a.c - b.c);
  if (opts.length) {
    S.gold = clampGold(S.gold - opts[0].c);
    S.stats[opts[0].k]++;
    UI.syncStats(); UI.syncHud();
  }
}

/* ---------- 메인 틱 ---------- */
let saveT = 0;
function mainTick() {
  UI.syncHud();
  UI.syncStats();
  UI.syncBuffs();
  cdTick(); /* 쿨타임 버튼 — 매초 남은 시간 갱신 */
  autoUpgradeTick();
  const now = performance.now();
  if (now - saveT > 8000) { saveT = now; save(); }
}

/* ---------- 부팅 ---------- */
/* ---------- 기동 화면(스플래시) ---------- */
const Splash = {
  el: null, t0: 0, minMs: 950, done: false, pending: null, skipped: false,
  _anim: null, _tap: false, _fading: false, _waitTimer: null, _res: null,
  init() {
    this.el = $('#splash');
    this.t0 = performance.now();
    if (!this.el) { this.done = true; return; }
    this.bindTap();
    // 같은 세션에서 다시 들어오면(=백그라운드 복귀·재진입) 로딩 화면 없이 바로 전환
    let seen = false;
    try { seen = sessionStorage.getItem('cmbg_splashed') === '1'; } catch (e) { seen = false; }
    if (seen) { this.skip(); return; }
    this.progress(0, 1);
  },
  /* 탭하면 남은 로딩 시간을 건너뛴다 (최초 기동 · 다시 보기 공통) */
  bindTap() {
    if (!this.el || this._tap) return;
    this._tap = true;
    this.el.addEventListener('pointerdown', () => this.skipNow());
  },
  skipNow() {
    if (this.done || !this.el) return;
    this.minMs = 0;
    if (!this.pending) this.finish();
    clearTimeout(this._waitTimer);
    this._fade();
  },
  _fade() {
    if (this._fading || !this.el) return;
    this._fading = true;
    if (this._anim) { clearInterval(this._anim); this._anim = null; }
    this.progress(1, 1);
    this.el.classList.add('out');
    setTimeout(() => {
      this.done = true;
      this._fading = false;
      this.el.classList.add('gone');
      this.el.style.display = 'none';
      this.markSeen();
      const res = this._res; this._res = null;
      if (res) res();
    }, 300);
  },
  /* 설정 → 타이틀 화면 다시 보기: 세션 스킵 표식을 지우고 기동 화면을 처음부터 재생한다 */
  replay() {
    if (!this.el) return false;
    try { sessionStorage.removeItem('cmbg_splashed'); } catch (e) { /* private mode */ }
    if (this._anim) { clearInterval(this._anim); this._anim = null; }
    this.done = false; this.pending = null; this.skipped = false; this._res = null; this._fading = false;
    clearTimeout(this._waitTimer);
    this.t0 = performance.now(); this.minMs = 950;
    this.el.style.display = '';
    this.el.classList.remove('out', 'gone');
    const fill = $('#spFill');
    if (fill) { fill.style.transition = 'none'; fill.style.width = '0%'; void fill.offsetWidth; fill.style.transition = ''; }
    this.progress(0, 1);
    this.bindTap();
    // 첫 기동과 같은 느낌으로 로딩바를 채운다
    let n = 0;
    const total = 20;
    this._anim = setInterval(() => {
      this.progress(++n, total);
      if (n >= total) { clearInterval(this._anim); this._anim = null; }
    }, 42);
    this.finish();
    return true;
  },
  skip() {
    this.skipped = true;
    this.done = true;
    if (this._anim) { clearInterval(this._anim); this._anim = null; }
    if (this.el) { this.el.classList.add('gone'); this.el.style.display = 'none'; }
  },
  markSeen() {
    try { sessionStorage.setItem('cmbg_splashed', '1'); } catch (e) { /* private mode */ }
  },
  progress(n, total) {
    if (!this.el) return;
    const pct = clamp(Math.round(n / Math.max(1, total) * 100), 0, 100);
    const fill = $('#spFill'), txt = $('#spPct'), st = $('#spStatus');
    if (fill) fill.style.width = pct + '%';
    if (txt) txt.textContent = pct + '%';
    if (st) st.textContent = pct >= 100 ? t('전장 준비 완료!') : (pct >= 60 ? t('무기 점검 중...') : t('전장 준비 중...'));
  },
  finish() {
    if (this.done) return Promise.resolve();
    if (this.pending) return this.pending;
    if (!this.el) { this.done = true; return Promise.resolve(); }
    this.pending = new Promise(res => {
      this._res = res;
      const wait = Math.max(0, this.minMs - (performance.now() - this.t0));
      this._waitTimer = setTimeout(() => this._fade(), wait);
    });
    return this.pending;
  }
};

async function boot() {
  load();
  // 계정에 로그인되어 있으면 서버 세이브를 먼저 확인한다 (오프라인이면 기기 세이브로 계속)
  try { await Account.boot(); } catch (e) { /* 서버가 없어도 게임은 그대로 시작 */ }
  initLang();
  applyStoreEntitlements();
  checkReset();
  SFX.muted = !!S.muted;
  Splash.init();
  // 백그라운드에서 돌아올 때 로딩 화면이 남아 있으면 즉시 걷어내고 본 화면으로
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !Splash.done) Splash.skip(); });
  UI.init();
  await loadAssets((n, total) => Splash.progress(n, total));
  Battle.init($('#cv'));
  Battle.resetStage();
  if (!S.squad.some(Boolean)) autoDeploy(true);
  UI.syncAll();
  settleOffline();
  setInterval(mainTick, 400);
  setInterval(() => { if (Battle.mode === 'stage') UI.syncStage(); }, 600);
  // 첫 터치에서 오디오 활성화
  const wake = () => { SFX.init(); document.removeEventListener('pointerdown', wake); };
  document.addEventListener('pointerdown', wake);
  // 테스트 훅
  window.__AD_CONFIG = AD_CONFIG;
  window.__GAME__ = {
    S, Battle, UI, Panel, Ads, Missions, GRADES, TREATS, TREAT_ART, treatArt, GMAX, TREAT_MAX, SKINS, PETS, LANGS, LANG, t, nm4, setLang, detectLang, Account,
    DAILY, WEEKLY, SKIN_SLOTS_MAX, skinSlotList, skinBonusSum, ensureSkinSlots, skinDef, skinB,
    CRIT_MAX, CRIT_OVER_TO_DMG, OFFLINE_MAX_H, treatStats, fmtPct, settingsOn, shakeOn, autoUpOn,
    HP_MIN_S, HP_MAX_S, BOSS_HP_MUL, BOSS_HP_MAX_S, STAGE_HP_BASE, STAGE_HP_GROW,
    STAGE_GOLD_BASE, STAGE_GOLD_GROW, statCost, statCostOf,
    SHOT_CAP_S, SHOT_MAX_PER_FRAME, gunFireRate,
    mergePair, gLb, checkReset, ACTIONS, FIX: {
      setStage(n) { S.stage = n; Battle.resetStage(); UI.syncAll(); },
      addGold(n) { S.gold += n; UI.syncHud(); UI.syncStats(); },
      addDia(n) { S.dia += n; UI.syncHud(); },
      reset() { localStorage.removeItem(SAVE_KEY); location.reload(); },
      state() { return JSON.parse(JSON.stringify(S)); }
    },
    save, load, doPull, autoDeploy, finishPrestige, settleOffline, autoMergeAll, Hold,
    Store, STORE, STORE_ORDER, STORE_DIA_SKUS, applyStoreEntitlements,
    lastPull: () => LAST_PULL, pullGradeA, compressGuns, Splash, packInventoryByRank, autoUpgradeTick,
  };
  // 스플래시가 완전히 사라진 뒤에야 준비 완료 신호를 준다 (자동 테스트 첫 클릭 보호)
  await Splash.finish();
  // 스토어 빌드: 실제 상품 가격을 받아오고, 미지급 구매를 복원한다
  if (storeBridge()) { Store.queryProducts(); Store.restore(true); }
  document.documentElement.dataset.ready = '1';
}

window.addEventListener('DOMContentLoaded', boot);
