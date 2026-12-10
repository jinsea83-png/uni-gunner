#!/usr/bin/env python3
"""Capacitor 안드로이드 프로젝트에 결제·광고 네이티브 브리지를 넣는다.

`scripts/ci_android.sh` 가 WITH_BRIDGES=1 일 때만 호출한다.
(스토어 콘솔 상품과 AdMob 앱 ID 가 준비되기 전에는 켜지 않는다.)

하는 일
  1. android-native/*.java → android/app/src/main/java/com/jinsea83/catmercenary/
  2. android/app/build.gradle 에 billing / play-services-ads 의존성 추가
  3. AndroidManifest.xml 에 AdMob APPLICATION_ID(없으면 구글 테스트 ID) 추가
  4. MainActivity.onCreate 끝에 StoreBridge.attach / AdMobBridge.attach 호출 삽입
"""
import os
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ANDROID = ROOT / "android"
PKG_DIR = ANDROID / "app/src/main/java/com/jinsea83/catmercenary"
MANIFEST = ANDROID / "app/src/main/AndroidManifest.xml"
GRADLE = ANDROID / "app/build.gradle"
JAVA_SRC = ROOT / "android-native"
TEST_ADMOB_APP_ID = "ca-app-pub-3940256099942544~3347511713"

DEPS = """
dependencies {
    implementation 'com.android.billingclient:billing:7.1.1'
    implementation 'com.google.android.gms:play-services-ads:23.6.0'
}
"""


def main():
    if not ANDROID.is_dir():
        print("!! android/ 프로젝트가 없습니다")
        return 2

    PKG_DIR.mkdir(parents=True, exist_ok=True)
    for name in ("StoreBridge.java", "AdMobBridge.java"):
        src = JAVA_SRC / name
        if src.exists():
            shutil.copy2(src, PKG_DIR / name)
            print("복사:", name)

    if GRADLE.exists():
        s = GRADLE.read_text(encoding="utf-8")
        if "com.android.billingclient:billing" not in s:
            s += DEPS
            GRADLE.write_text(s, encoding="utf-8")
            print("Gradle 의존성 추가")

    if MANIFEST.exists():
        s = MANIFEST.read_text(encoding="utf-8")
        if "com.google.android.gms.ads.APPLICATION_ID" not in s:
            app_id = os.environ.get("ADMOB_APP_ID") or TEST_ADMOB_APP_ID
            meta = ('        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"\n'
                    '            android:value="%s"/>\n' % app_id)
            s = s.replace("</application>", meta + "    </application>")
            MANIFEST.write_text(s, encoding="utf-8")
            print("AdMob APPLICATION_ID 추가:", app_id)

    main_java = PKG_DIR / "MainActivity.java"
    if main_java.exists():
        s = main_java.read_text(encoding="utf-8")
        if "StoreBridge.attach" not in s:
            attach = (
                "\n        try {\n"
                "            if (getBridge() != null && getBridge().getWebView() != null) {\n"
                "                StoreBridge.attach(this, getBridge().getWebView());\n"
                "                AdMobBridge.attach(this, getBridge().getWebView());\n"
                "            }\n"
                "        } catch (Throwable ignored) { }\n"
            )
            s2, n = re.subn(r'(super\.onCreate\(savedInstanceState\);)',
                            lambda m: m.group(1) + attach, s, count=1)
            if n:
                main_java.write_text(s2, encoding="utf-8")
                print("MainActivity 브리지 연결")
            else:
                print("WARN: super.onCreate 를 찾지 못해 브리지를 연결하지 못했습니다")
    else:
        print("WARN: MainActivity.java 없음 (Kotlin 템플릿일 수 있음)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
