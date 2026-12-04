// =====================================================================
//  Google Play 결제 네이티브 브리지 (Capacitor Android)
//  - 위치: android/app/src/main/java/com/jinsea83/catmercenary/StoreBridge.java
//  - 의존성: android/app/build.gradle
//        implementation 'com.android.billingclient:billing:7.1.1'
//  - MainActivity.onCreate() 에서 한 번 호출
//        StoreBridge.attach(this, getBridge().getWebView());
//
//  JS 쪽 계약 (index.html / game3.js 의 Store 객체와 짝을 이룹니다)
//    JS -> native
//        StoreBridge.purchase(productId)        결제창 열기
//        StoreBridge.restore()                  보유/미지급 구매 조회 (복원)
//        StoreBridge.finish(productId, consume) 지급 완료 처리 — 소모품은 consume, 영구 상품은 acknowledge
//        StoreBridge.queryProducts()            현지 통화 가격 조회
//    native -> JS
//        window.__onStorePurchase({productId, state, purchaseToken, orderId, code, message})
//             state: 'purchased' | 'pending' | 'canceled' | 'error'
//        window.__onStoreRestore({owned:[{productId, purchaseToken}]})
//        window.__onStoreProducts([{productId, price, title}])
//        window.__onStoreError({productId, code, message})
// =====================================================================
package com.jinsea83.catmercenary;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class StoreBridge implements PurchasesUpdatedListener {

    /** Play Console에 등록하는 제품 ID와 반드시 같아야 합니다 (BILLING-SETUP.md). */
    private static final String[] SKUS = {
            "catm_noads",
            "catm_autoupgrade",
            "catm_dia_1200",
            "catm_dia_3200",
            "catm_dia_8000",
            "catm_dia_20000",
            "catm_dia_40000",
    };

    private final Activity activity;
    private final WebView webView;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, String> tokens = new HashMap<>();

    private BillingClient billing;
    private boolean ready = false;

    private StoreBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    /** MainActivity.onCreate() 에서 한 번 호출한다. */
    public static void attach(Activity activity, WebView webView) {
        StoreBridge bridge = new StoreBridge(activity, webView);
        webView.addJavascriptInterface(bridge, "StoreBridge");
        bridge.start();
    }

    private void start() {
        billing = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        billing.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                ready = result.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (ready) {
                    queryProducts();
                    restore();
                } else {
                    emitError("", codeName(result), safeDebug(result));
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                ready = false;
            }
        });
    }

    /* ---------------- JS -> native ---------------- */

    @JavascriptInterface
    public void purchase(final String productId) {
        if (productId == null || productId.isEmpty()) return;
        activity.runOnUiThread(() -> {
            if (!ready || billing == null) {
                emitPurchase(productId, "error", null, null, "SERVICE_DISCONNECTED", "billing not ready");
                return;
            }
            List<QueryProductDetailsParams.Product> products = new ArrayList<>();
            products.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build());
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(products)
                    .build();
            billing.queryProductDetailsAsync(params, (result, detailsList) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || detailsList == null || detailsList.isEmpty()) {
                    emitPurchase(productId, "error", null, null, codeName(result), safeDebug(result));
                    return;
                }
                ProductDetails target = null;
                for (ProductDetails d : detailsList) {
                    if (productId.equals(d.getProductId())) target = d;
                }
                if (target == null) {
                    emitPurchase(productId, "error", null, null, "ITEM_UNAVAILABLE", "no product details");
                    return;
                }
                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(
                                BillingFlowParams.ProductDetailsParams.newBuilder()
                                        .setProductDetails(target)
                                        .build()))
                        .build();
                final BillingResult launch = billing.launchBillingFlow(activity, flowParams);
                if (launch.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    emitPurchase(productId, "error", null, null, codeName(launch), safeDebug(launch));
                }
            });
        });
    }

    @JavascriptInterface
    public void finish(final String productId, final boolean consume) {
        if (productId == null) return;
        activity.runOnUiThread(() -> {
            final String token = tokens.get(productId);
            if (token == null || billing == null) {
                // 아직 토큰을 모르면 조회로 채운다
                restore();
                return;
            }
            if (consume) {
                billing.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(),
                        (result, purchaseToken) -> { /* 지급은 이미 끝났다 — 실패해도 재지급하지 않는다 */ });
            } else {
                billing.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(),
                        result -> { /* 3일 안에 acknowledge 해야 환불되지 않는다 */ });
            }
        });
    }

    @JavascriptInterface
    public void restore() {
        activity.runOnUiThread(() -> {
            if (billing == null) return;
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
            billing.queryPurchasesAsync(params, (result, purchases) -> {
                JSONArray owned = new JSONArray();
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                        for (String id : p.getProducts()) {
                            tokens.put(id, p.getPurchaseToken());
                            try {
                                JSONObject o = new JSONObject();
                                o.put("productId", id);
                                o.put("purchaseToken", p.getPurchaseToken());
                                owned.put(o);
                            } catch (Exception ignored) { }
                        }
                    }
                }
                try {
                    JSONObject payload = new JSONObject();
                    payload.put("owned", owned);
                    emit("__onStoreRestore", payload.toString());
                } catch (Exception ignored) { }
            });
        });
    }

    @JavascriptInterface
    public void queryProducts() {
        activity.runOnUiThread(() -> {
            if (billing == null) return;
            List<QueryProductDetailsParams.Product> products = new ArrayList<>();
            for (String sku : SKUS) {
                products.add(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(sku)
                        .setProductType(BillingClient.ProductType.INAPP)
                        .build());
            }
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(products)
                    .build();
            billing.queryProductDetailsAsync(params, (result, detailsList) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || detailsList == null) return;
                JSONArray arr = new JSONArray();
                for (ProductDetails d : detailsList) {
                    try {
                        JSONObject o = new JSONObject();
                        o.put("productId", d.getProductId());
                        o.put("title", d.getTitle());
                        ProductDetails.OneTimePurchaseOfferDetails offer = d.getOneTimePurchaseOfferDetails();
                        if (offer != null) o.put("price", offer.getFormattedPrice());
                        arr.put(o);
                    } catch (Exception ignored) { }
                }
                emit("__onStoreProducts", arr.toString());
            });
        });
    }

    /* ---------------- Billing callbacks ---------------- */

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                List<String> ids = p.getProducts();
                if (ids == null || ids.isEmpty()) continue;
                String productId = ids.get(0);
                tokens.put(productId, p.getPurchaseToken());
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    emitPurchase(productId, "purchased", p.getPurchaseToken(), p.getOrderId(), null, null);
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    emitPurchase(productId, "pending", p.getPurchaseToken(), null, null, null);
                }
            }
            return;
        }
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            emitPurchase(null, "canceled", null, null, "USER_CANCELED", null);
        } else {
            emitPurchase(null, "error", null, null, codeName(result), safeDebug(result));
        }
    }

    /* ---------------- emit helpers ---------------- */

    private void emitPurchase(String productId, String state, String token, String orderId,
                              String code, String message) {
        try {
            JSONObject o = new JSONObject();
            if (productId != null) o.put("productId", productId);
            o.put("state", state);
            if (token != null) o.put("purchaseToken", token);
            if (orderId != null) o.put("orderId", orderId);
            if (code != null) o.put("code", code);
            if (message != null) o.put("message", message);
            emit("__onStorePurchase", o.toString());
        } catch (Exception ignored) { }
    }

    private void emitError(String productId, String code, String message) {
        try {
            JSONObject o = new JSONObject();
            o.put("productId", productId == null ? "" : productId);
            o.put("code", code == null ? "" : code);
            o.put("message", message == null ? "" : message);
            emit("__onStoreError", o.toString());
        } catch (Exception ignored) { }
    }

    private void emit(final String fn, final String json) {
        main.post(() -> webView.evaluateJavascript(
                "window." + fn + " && window." + fn + "(" + json + ")", null));
    }

    private static String safeDebug(BillingResult result) {
        String d = result.getDebugMessage();
        return d == null ? "" : d;
    }

    /** JS가 이해하는 오류 코드 문자열로 변환한다. */
    private static String codeName(BillingResult result) {
        switch (result.getResponseCode()) {
            case BillingClient.BillingResponseCode.USER_CANCELED:
                return "USER_CANCELED";
            case BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED:
                return "ITEM_ALREADY_OWNED";
            case BillingClient.BillingResponseCode.BILLING_UNAVAILABLE:
                return "BILLING_UNAVAILABLE";
            case BillingClient.BillingResponseCode.ITEM_UNAVAILABLE:
                return "ITEM_UNAVAILABLE";
            case BillingClient.BillingResponseCode.DEVELOPER_ERROR:
                return "DEVELOPER_ERROR";
            case BillingClient.BillingResponseCode.NETWORK_ERROR:
                return "NETWORK_ERROR";
            case BillingClient.BillingResponseCode.SERVICE_DISCONNECTED:
                return "SERVICE_DISCONNECTED";
            case BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE:
                return "SERVICE_UNAVAILABLE";
            default:
                return "BILLING_ERROR_" + result.getResponseCode();
        }
    }
}
