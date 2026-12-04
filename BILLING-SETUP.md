# 💳 결제 연결 가이드 (Google Play Billing)

> 대상: 《택티컬 댕댕 특공대》 (`cat-gunner-game/`) · 앱 ID `com.jinsea83.catmercenary`
> 웹 게임은 `window.StoreBridge` 하나로 결제를 호출하고, 안드로이드 앱에서는
> `android-native/StoreBridge.java`(Google Play Billing 7)가 그 브리지를 구현합니다.

---

## 1. SKU 목록 — Play Console에 **이 ID 그대로** 등록

| 제품 ID (SKU) | 종류 | 상품명 | 표시 가격 | 지급 | Play Console에서 |
|---|---|---|---|---|---|
| `catm_noads` | 영구(비소모품) | 광고 제거 패스 | ₩15,000 | 보상형 광고 즉시 수령 + 배너 제거 | 1회 구매 · acknowledge |
| `catm_autoupgrade` | 영구(비소모품) | 자동 업그레이드 | ₩9,000 | 화력·연사·수금 자동 강화 | 1회 구매 · acknowledge |
| `catm_dia_1200` | 소모품 | 다이아 1,200 | ₩3,300 | 다이아 1,200 | consume |
| `catm_dia_3200` | 소모품 | 다이아 3,200 | ₩8,800 | 다이아 3,200 (보너스 200 포함) | consume |
| `catm_dia_8000` | 소모품 | 다이아 8,000 | ₩22,000 | 다이아 8,000 (보너스 800 포함) | consume |
| `catm_dia_20000` | 소모품 | 다이아 20,000 | ₩55,000 | 다이아 20,000 (보너스 3,000 포함) | consume |
| `catm_dia_40000` | 소모품 | 다이아 40,000 | ₩110,000 | 다이아 40,000 (보너스 7,000 포함) | consume |

**단가 효율** — 모든 다이아 패키지는 1,000원당 363.6다이아로 같고, 큰 패키지일수록 보너스 비율만 올라갑니다(0% → 6.3% → 10% → 15% → 17.5%).
가격은 Play Console에서 바꾸면 앱이 스토어가 준 현지 통화 가격(`queryProducts`)을 그대로 표시하므로 앱 코드는 고치지 않아도 됩니다.

> 제품 ID 규칙: 소문자·숫자·`_`·`.`만, 소문자/숫자로 시작, 40자 이내. 한 번 만든 ID는 삭제해도 재사용할 수 없습니다.

---

## 2. Play Console 등록 절차

1. Play Console → 앱 선택 → **수익 창출 → 제품 → 인앱 상품**
2. **상품 만들기**를 눌러 위 표의 7개를 하나씩 등록
   - 제품 ID: 표의 SKU (예: `catm_dia_20000`)
   - 이름: 표의 상품명 (예: `다이아 20,000`)
   - 설명: 예) `총기 뽑기 2,000회분 + 보너스 3,000`
   - 가격: 표의 표시 가격 → **가격 책정** 후 저장 (한국 외 국가는 자동 환산 가격 사용)
3. **활성화** 상태인지 확인 (초안 상태면 구매 불가)
4. **설정 → 라이선스 테스트**에 테스터 Gmail 등록 → 테스트 계정으로 설치해야 실제 결제 없이 테스트할 수 있습니다.
5. 결제 테스트는 **내부 테스트 트랙**에 AAB를 올린 뒤 그 트랙의 설치 링크로 진행하세요. (디버그 APK를 사이드로드해도 라이선스 테스터면 결제창이 뜹니다.)

---

## 3. 안드로이드 앱에 연결하기

### 3-1. 이미 되어 있는 것 (GitHub Actions)
`.github/workflows/build-apk.yml` 이 빌드할 때 자동으로:
- `android-native/StoreBridge.java` → `android/app/src/main/java/com/jinsea83/catmercenary/` 복사
- `android/app/build.gradle` 에 의존성 추가
  ```gradle
  implementation 'com.android.billingclient:billing:7.1.1'
  implementation 'com.google.android.gms:play-services-ads:23.6.0'
  ```
- `MainActivity.java` 의 `onCreate()` 에 브리지 부착 코드 삽입

### 3-2. 로컬에서 직접 빌드할 때 (3단계)
```bash
# ① 브리지 파일 복사
cp android-native/StoreBridge.java android/app/src/main/java/com/jinsea83/catmercenary/

# ② android/app/build.gradle 의 dependencies 블록에 추가
#    implementation 'com.android.billingclient:billing:7.1.1'

# ③ MainActivity.java
public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (getBridge() != null && getBridge().getWebView() != null) {
      StoreBridge.attach(this, getBridge().getWebView());
      AdMobBridge.attach(this, getBridge().getWebView());   // 광고도 쓸 때
    }
  }
}
```
`npx cap sync android` 후 `./gradlew assembleDebug`.

> 브리지가 없으면(웹 브라우저) 게임은 **모의 결제 창**만 띄우고 실제 과금을 하지 않습니다.
> Capacitor 앱인데 브리지가 없으면(플러그인 미연결) 무료 지급 대신 “결제 모듈을 불러오지 못했습니다” 안내만 나옵니다.

---

## 4. JS ↔ 네이티브 계약 (고정)

```js
// JS → native
StoreBridge.purchase(productId)          // 결제창 열기
StoreBridge.restore()                    // 보유·미지급 구매 조회
StoreBridge.finish(productId, consume)   // 지급 완료 — true면 consume, false면 acknowledge
StoreBridge.queryProducts()              // 현지 통화 가격 조회

// native → JS (index.html 안에 핸들러가 이미 있음)
window.__onStorePurchase({ productId, state, purchaseToken, orderId, code, message })
window.__onStoreRestore({ owned: [{ productId, purchaseToken }] })
window.__onStoreProducts([{ productId, price, title }])
window.__onStoreError({ productId, code, message })
```

### 구매 흐름
1. 상점에서 `구매` → `Store.buy(sku)` → 브리지 `purchase(sku)` (대기 잠금 120초)
2. 네이티브 결제 결과 → `__onStorePurchase`
   - `purchased`: **영수증 토큰을 세이브에 기록한 뒤** 아이템 지급 → `finish(sku, 소모품여부)`
   - `pending`(현금 결제 등): 대기 상태 유지, 승인되면 다시 `purchased`로 들어옴
   - `canceled`: 아무것도 지급하지 않고 안내만
   - `error`: 오류 코드별 안내 문구
3. 같은 `purchaseToken` 이 이미 세이브에 있으면 **다시 지급하지 않습니다**(중복 지급 방지).
4. 앱 시작 시 `queryProducts()` 로 실제 가격을 받아오고 `restore()` 로 영구 상품·미지급 소모품을 복원합니다.

### 오류 코드 → 안내 문구
| 코드 | 의미 | 게임 표시 |
|---|---|---|
| `USER_CANCELED` | 사용자가 취소 | 결제를 취소했습니다 |
| `ITEM_ALREADY_OWNED` | 이미 보유(영구 상품) | 이미 보유한 상품입니다 + 보유 상태 반영 |
| `BILLING_UNAVAILABLE` | 기기에서 결제 불가 | 이 기기에서는 결제를 사용할 수 없습니다 |
| `SERVICE_DISCONNECTED` / `SERVICE_UNAVAILABLE` | 스토어 연결 끊김 | 잠시 후 다시 시도해 주세요 |
| `ITEM_UNAVAILABLE` | 판매 중지/미등록 | 현재 판매하지 않는 상품입니다 |
| `DEVELOPER_ERROR` | Play Console 설정 불일치 | 결제 설정 오류입니다 |
| `NETWORK_ERROR` | 네트워크 | 연결을 확인해 주세요 |

### 소모품 · 영구 상품 규칙
- **소모품**(다이아): 지급 후 반드시 `consumeAsync`. 소모하지 않으면 같은 상품을 다시 살 수 없습니다.
- **영구 상품**(패스·자동 업그레이드): `consume` 하지 말고 3일 안에 `acknowledgePurchase`. 그래야 환불되지 않고 `restore()` 로 복원됩니다.

---

## 5. 테스트 체크리스트

- [ ] Play Console 인앱 상품 7개가 **활성** 상태
- [ ] 라이선스 테스터 계정으로 설치 → 상점에서 5만·10만 패키지 결제창이 실제 가격으로 뜸
- [ ] 결제 완료 → 다이아가 정확히 지급되고, 상점을 다시 열어도 중복 지급 없음
- [ ] 결제 취소 → 지급 없음, 안내 토스트
- [ ] 비행기 모드 → “스토어 연결이 끊겼습니다” 안내, 앱은 계속 동작
- [ ] 앱 삭제 후 재설치 → `구매 복원` 버튼으로 광고 제거 패스·자동 업그레이드 복원
- [ ] 결제 도중 앱 종료 → 재실행 시 미지급 소모품이 복원되어 지급됨
- [ ] 환불(Play Console 주문 관리) → 다음 실행 시 `restore` 결과에 없으므로 영구 상품 혜택 제거 필요 여부 검토

> 환불 자동 회수는 현재 구현되어 있지 않습니다. 매출이 커지면 서버에서 `purchases.products.get`으로 `purchaseState`를 확인하고 `voidedPurchases` 목록으로 혜택을 회수하는 배치를 두는 것을 권장합니다.
