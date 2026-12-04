# 🎮 택티컬 냥용병단 — Google Play 출시 가이드

> **Cat Mercenary: Idle Gunner** · 방치형 슈팅 × 총기 머지 × 환생 RPG
> 웹(`index.html`) 한 파일로 완결되고, Capacitor로 감싸면 그대로 안드로이드 앱이 됩니다.

---

## 1. 무엇이 들어있나

| 폴더/파일 | 설명 |
|---|---|
| `index.html` | 게임 본체(단일 파일, 모바일 세로 9:16 최적화). CSS + JS 인라인 |
| `assets/` | 오리지널 아트워크(용병 고양이 3종, 보스, 적 스프라이트 3종, 배경, 앱 아이콘, 피처 그래픽) |
| `src/` | `index.html`의 원본 조각(빌드 스크립트로 합쳐짐). 수정은 여기서 |
| `store/` | Play Console 등록용 아이콘 512×512, 피처 그래픽 1024×500 |
| `screenshots/` | 실기기 해상도 렌더 스크린샷 + 원작 비교 이미지 |
| `package.json` | Capacitor 6 + 스크립트(`build:web`, `cap:sync`, `android:apk`) |
| `capacitor.config.json` | 앱 ID `com.jinsea83.catmercenary`, webDir `www` |
| `.github/workflows/build-apk.yml` | GitHub Actions 무료 APK/AAB 빌드 |
| `android-native/AdMobBridge.java` | AdMob 보상형 광고 네이티브 브리지 샘플 |
| `android-native/StoreBridge.java` | Google Play Billing 7 결제 네이티브 브리지 (아래 `BILLING-SETUP.md`) |

### 게임 구성 요약
- **코어 루프**: 자동 사격(장애물·적·보스 파괴 → 골드) → 골드 스탯 강화(화력/연사/수금) → 다이아 총기 뽑기 → 드래그 합성 → 환생
- **조작 편의**: 스탯·환생 영구강화 버튼은 **꾹 누르면 연속 강화**, 인벤토리의 **자동합성** 버튼은 합성 가능한 짝을 높은 등급부터 연쇄 합성, 드롭 판정은 손가락 오차 26px까지 보정
- **인벤토리 확장**: 기본 18칸 → 24 → 30 → 36 → 42칸(6칸 단위, 100/250/500/900◆). 헤더 `＋칸` 또는 상점에서 구매하며 세이브·환생 후에도 유지. 칸이 많아지면 그리드 영역만 내부 스크롤
- **총기**: 6계열(권총·기관단총·저격소총·샷건·폭발런처·레이저) × 26등급(D·C·B·A·S·X·SS·SSS·SR·SSR·UR·UR+·LR·LR+·EX·EX+·GX·MX·Z·ZZ·ZZZ·Ω·Ω+·★1·★2·★3) = 156종. 같은 계열+같은 등급을 합치면 상위 등급
- **분대**: 3슬롯(2번 150◆ / 3번 400◆ 해금) + `자동배치`(최고 화력 자동 장착)
- **뽑기 결과**: 1회/10회 모두 결과 팝업에서 `한 번 더`·`10회 더 뽑기`·`닫기` 선택 가능
- **알림**: 토스트는 항상 최상위(z-index 99999)로 떠서 어떤 팝업 위에서도 읽힘
- **수집**: 어항(물고기 26등급 뽑기·합성 → 치명타 확률·피해, 100% 초과분은 치명타 피해로 전환), 스킨 18종(용병 1·2·3 개별 장착, 보너스 합산), 펫 35종(3슬롯 동시 출격·합산)
- **일일 콘텐츠**: 보석 광산(최대 8시간 누적), 1분 보스전, 1분 파괴 도전, 일일 5 / 주간 5 미션, 7일 출석
- **환생**: STAGE 10부터. 총기·수집품 유지, 환생 포인트로 영구 강화(화력 +25%/Lv, 연사 +8%/Lv, 골드 +30%/Lv), 환생 직후 90초 화력·연사 2배
- **오프라인 보상**: 마지막 접속 시각 기준 최대 8시간 정산 모달
- **광고**: 보상형 4종(광산 4배, 5분 버프 3종, 환생 포인트 3배, 무료 물고기) + 배너 자리. 브라우저에서는 5초 카운트다운 모의 광고로 동작

---

## 2. 로컬에서 실행

```bash
# 1) 그냥 열기 (파일 직접)
#    index.html 더블클릭 — 대부분 동작하지만 일부 브라우저는 file:// 에서 오디오를 막습니다.

# 2) 권장: 로컬 서버
npm run serve:web
# → http://localhost:8080
```

`localStorage` 키: `cmbg_save_v1` (초기화는 개발자도구에서 `localStorage.removeItem('cmbg_save_v1')`)

---

## 3. 안드로이드 앱으로 빌드

### 3-1. GitHub Actions (무료, 로컬 SDK 불필요) — 권장
1. 이 폴더를 GitHub 저장소로 push (`.github/workflows/build-apk.yml` 포함)
2. **Actions → Build Android APK / AAB → Run workflow** 실행
3. 완료되면 Artifacts에서 `cat-mercenary-debug-apk` 다운로드 → 폰에 설치

필요한 시크릿(선택):

| 시크릿 | 용도 |
|---|---|
| `ADMOB_APP_ID` | 예: `ca-app-pub-1234567890123456~1234567890` (없으면 구글 테스트 ID) |
| `KEYSTORE_BASE64` | 릴리스 서명 키스토어(`base64 -w0 release.keystore`) |
| `KEYSTORE_PASSWORD` / `KEY_ALIAS` / `KEY_PASSWORD` | 서명 정보 |

### 3-2. 로컬 빌드 (Android Studio / SDK 있는 PC)
```bash
npm install
npm run build:web          # index.html + assets -> www/
npx cap add android        # 최초 1회
npx cap sync android
cd android && ./gradlew assembleDebug
# 결과물: android/app/build/outputs/apk/debug/app-debug.apk
```
Play 스토어 업로드용은 `./gradlew bundleRelease` → `app-release.aab`.

---

## 4. AdMob 연동 — **교체 위치 3곳**

### ① 웹 쪽 설정 (index.html)
`game3.js`(빌드 후 `index.html`) 상단의 `AD_CONFIG`:

```js
const AD_CONFIG = {
  testMode: true,                                                  // 출시 시 false
  appId:           'ca-app-pub-3940256099942544~3347511713',       // ← 실제 App ID
  rewardedUnitId:  'ca-app-pub-3940256099942544/5224354917',       // ← 실제 보상형 Unit ID
  bannerUnitId:    'ca-app-pub-3940256099942544/6300978111',
  interstitialUnitId: '',
  bannerEnabled: true
};
```

### ② AndroidManifest.xml
`android/app/src/main/AndroidManifest.xml` 의 `<application>` 안:

```xml
<meta-data
    android:name="com.google.android.gms.ads.APPLICATION_ID"
    android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY" />
```
> 워크플로우가 `ADMOB_APP_ID` 시크릿으로 이 줄을 자동 삽입합니다.

### ③ 네이티브 브리지 (보상형 광고 실제 송출)
1. `android-native/AdMobBridge.java` → `android/app/src/main/java/com/jinsea83/catmercenary/` 로 복사
2. `android/app/build.gradle` dependencies에 추가:
   ```gradle
   implementation 'com.google.android.gms:play-services-ads:23.6.0'
   ```
3. `MainActivity.java` 수정:
   ```java
   public class MainActivity extends BridgeActivity {
     @Override
     public void onCreate(Bundle savedInstanceState) {
       super.onCreate(savedInstanceState);
       AdMobBridge.attach(this, getBridge().getWebView());
     }
   }
   ```
4. JS는 브리지가 있으면 자동으로 사용합니다(없으면 5초 모의 광고).

### ⚠️ 정책상 반드시 지킬 것
- **AdMob은 WebView 내부 HTML 광고를 금지합니다.** 위 브리지처럼 **네이티브 뷰로 광고를 띄우고**, 웹은 결과만 받아야 합니다. 그래서 게임 코드는 `window.AdMobBridge.showRewarded(unitId, type)` → `window.__onRewardedAd(type, ok)` 계약만 사용합니다.
- 테스트 중에는 **반드시 구글 테스트 광고 ID**(위 기본값)를 사용하세요. 본인 광고를 반복 클릭하면 계정이 정지됩니다.
- Play Console의 스토어 등록정보에 **"광고 포함" 표시**, 데이터 안전성에서 광고 ID 수집 여부를 신고해야 합니다.

### 광고 지면 설계
| 지면 | 트리거 | 보상 |
|---|---|---|
| 보상형 ① | 임무 → 보석 광산 `📺 ×4` | 광산 다이아 ×4 |
| 보상형 ② | 임무/상점 → 화력·연사·골드 버프 | 5분간 2배 |
| 보상형 ③ | 환생 패널 `광고 보고 3배` | 환생 포인트 ×3 |
| 보상형 ④ | 수집 → 어항 `광고로 무료 뽑기` | 물고기 1마리 |
| 배너 | 하단 고정(광고 제거 패스 구매 시 제거) | — |

---

## 5. 수익화 구조 (상점 탭)

상세한 Play Console 등록·연결 방법은 **[`BILLING-SETUP.md`](BILLING-SETUP.md)** 에 있습니다. (SKU 표 · 오류 처리 · 복원 정책)

| 상품 | SKU (Play 제품 ID) | 가격(표시) | 내용 |
|---|---|---|---|
| 광고 제거 패스 | `catm_noads` | ₩15,000 | 보상형 광고 4종 즉시 수령 + 배너 제거 (영구) |
| 자동 업그레이드 | `catm_autoupgrade` | ₩9,000 | 골드가 남으면 화력/연사/수금 자동 강화 (영구) |
| 다이아 1,200 | `catm_dia_1200` | ₩3,300 | 뽑기 120회분 |
| 다이아 3,200 | `catm_dia_3200` | ₩8,800 | 뽑기 320회분 (보너스 200) |
| 다이아 8,000 | `catm_dia_8000` | ₩22,000 | 뽑기 800회분 (보너스 800) |
| 다이아 20,000 | `catm_dia_20000` | ₩55,000 | 뽑기 2,000회분 (보너스 3,000) |
| 다이아 40,000 | `catm_dia_40000` | ₩110,000 | 뽑기 4,000회분 (보너스 7,000) |

> 다이아 패키지는 모두 1,000원당 363.6다이아로 단가가 같고, 큰 패키지일수록 보너스 비율만 커집니다.
> 가격은 스토어가 준 현지 통화 가격을 그대로 표시합니다(`queryProducts`).

> 브라우저 빌드에서는 `Store.buy()` 가 **모의 결제 모달**만 띄웁니다(실제 과금 없음).
> 스토어 빌드에서는 `android-native/StoreBridge.java`(Google Play Billing 7)가 `window.StoreBridge` 를 구현해 실결제로 연결됩니다.
> 구매 요청 → 콜백 → 지급 → consume/acknowledge → 복원(restore) · 취소/오류 처리가 `Store` 한 곳에서 일관되게 동작합니다.

---

## 6. Play Console 출시 절차

1. **앱 만들기**: 앱 이름 `택티컬 냥용병단`, 기본 언어 한국어, 게임/캐주얼, 무료
2. **스토어 등록정보**
   - 앱 아이콘: `store/icon-512.png`
   - 그래픽 이미지: `store/feature-graphic-1024x500.png`
   - 휴대전화 스크린샷: `screenshots/` 의 세로 이미지 **최소 2장**(권장 4장 이상, 1080×1920 권장)
   - 짧은 설명(80자) 예: `거대한 화기를 든 택티컬 고양이 용병단을 키우는 방치형 슈팅 RPG`
   - 자세한 설명: 게임 특징 5줄 + 광고 포함 안내
3. **앱 콘텐츠**
   - 개인정보처리방침 URL(필수) — 서버 저장이 없고 `localStorage` 만 사용한다는 내용
   - 광고 포함: **예**
   - 콘텐츠 등급 설문: 폭력성 '만화적/판타지'(동물·로봇 대상, 유혈 없음)
   - 타깃층: 만 13세 이상 권장(광고 ID 정책상 아동 대상 아님)
   - 데이터 안전성: 수집 없음 / 기기 내 저장만, 광고 SDK의 광고 ID 사용 신고
4. **앱 번들 업로드**: 내부 테스트 → 비공개 테스트(신규 개인 계정은 **테스터 12명 · 14일** 요건) → 프로덕션
5. **서명**: Play App Signing 사용 권장. 업로드 키는 반드시 백업(`KEYSTORE_BASE64`)

### 출시 전 체크리스트
- [ ] `AD_CONFIG.testMode = false`, 실제 Unit ID 교체
- [ ] `capacitor.config.json`의 `appId` 최종 확정(변경 시 재설치 필요)
- [ ] 앱 이름/아이콘/스크린샷 4장 이상
- [ ] 개인정보처리방침 URL 게시
- [ ] 오프라인·저사양 기기에서 60fps 확인(캔버스 파티클 상한 300)
- [ ] 뒤로가기 버튼 동작(모달 닫기) 확인
- [ ] 세이브 초기화 없이 앱 업데이트 시 `cmbg_save_v1` 마이그레이션 확인

---

## 7. 저작권 · 라이선스

- **아트워크**: 전부 이 프로젝트용으로 새로 생성한 오리지널 이미지(고양이 용병 3종·보스·배경·아이콘·피처 그래픽). 원작 《총잡이 고양이》의 캐릭터·UI·로고를 사용하지 않았습니다.
- **재화 아이콘**: `assets/icon-coin.png`(금화) · `assets/icon-diamond.png`(푸른 다이아) — 이 프로젝트용으로 생성해 배경을 제거한 PNG. 상단 자원 바부터 상점·미션·환생까지 모든 UI가 이 이미지를 씁니다.
- **폰트**: 기기 기본 폰트(맑은 고딕 / Noto Sans KR)만 사용, 웹폰트 미포함.
- **사운드**: Web Audio API로 실시간 합성(외부 음원 파일 없음).
- **코드**: 외부 라이브러리 0개(순수 HTML/CSS/JS). Capacitor는 MIT.

---

## 8. 알려진 제한 / 다음 단계

- 결제: `Store` + `android-native/StoreBridge.java` 로 Google Play Billing 연결 (Play Console에 SKU 7개 등록 필요 — `BILLING-SETUP.md`)
- 리더보드·친구·클라우드 세이브 없음(로컬 저장만)
- 한국어 단일 언어 → 영어/일본어 추가 시 `index.html` 내 문자열 테이블 분리 권장
- 밸런스: STAGE 60 이후 골드 곡선 재조정 필요(현재 1.16 비용 / 1.28 화력 성장)
