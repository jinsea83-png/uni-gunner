// =====================================================================
//  AdMob 보상형 광고 네이티브 브리지 (샘플)
//  - 이 파일은 자동 컴파일되지 않습니다. README-STORE.md 의 설치 절차를 따르세요.
//  - 위치: android/app/src/main/java/com/jinsea83/catmercenary/AdMobBridge.java
//  - JS 쪽 계약:
//        window.AdMobBridge.showRewarded(unitId, type)   // 광고 표시 요청
//        window.__onRewardedAd(type, ok)                 // 네이티브 -> JS 결과 콜백
// =====================================================================
package com.jinsea83.catmercenary;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

public class AdMobBridge {

    private final Activity activity;
    private final WebView webView;
    private RewardedAd rewardedAd;
    private String pendingType = "";
    private boolean loading = false;

    private AdMobBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    /** MainActivity.onCreate() 에서 한 번 호출 */
    public static void attach(@NonNull Activity activity, @NonNull WebView webView) {
        MobileAds.initialize(activity, initializationStatus -> { });
        webView.addJavascriptInterface(new AdMobBridge(activity, webView), "AdMobBridge");
    }

    @JavascriptInterface
    public boolean isReady() {
        return rewardedAd != null;
    }

    @JavascriptInterface
    public void showRewarded(final String unitId, final String type) {
        pendingType = type == null ? "" : type;
        activity.runOnUiThread(() -> {
            if (rewardedAd != null) {
                present();
                return;
            }
            if (loading) return;
            loading = true;
            RewardedAd.load(activity, unitId, new AdRequest.Builder().build(),
                    new RewardedAdLoadCallback() {
                        @Override
                        public void onAdLoaded(@NonNull RewardedAd ad) {
                            loading = false;
                            rewardedAd = ad;
                            present();
                        }

                        @Override
                        public void onAdFailedToLoad(@NonNull LoadAdError error) {
                            loading = false;
                            deliver(pendingType, false);
                        }
                    });
        });
    }

    private void present() {
        if (rewardedAd == null) { deliver(pendingType, false); return; }
        final String type = pendingType;
        rewardedAd.show(activity, rewardItem -> {
            // 보상 지급은 광고 종료 콜백에서 1회만
            deliver(type, true);
        });
        rewardedAd = null; // 다음 요청을 위해 프리로드 상태 초기화
    }

    private void deliver(final String type, final boolean ok) {
        webView.post(() -> webView.evaluateJavascript(
                "window.__onRewardedAd && window.__onRewardedAd(" + jsString(type) + "," + ok + ")",
                null));
    }

    private static String jsString(String s) {
        if (s == null) return "''";
        return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'";
    }
}
