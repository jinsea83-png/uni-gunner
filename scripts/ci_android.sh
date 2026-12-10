#!/usr/bin/env bash
# 택티컬 땅땅 특공대 — GitHub Actions(ubuntu-latest) 안드로이드 디버그 APK 빌드 스크립트
#
# 워크플로(.github/workflows/build-apk.yml)는 이 스크립트만 호출한다.
# 빌드 절차가 바뀌면 이 파일만 고치면 되고(푸시하면 자동 재빌드), 워크플로는 건드릴 필요가 없다.
#
# 사용:
#   API_BASE=https://내서버/api bash scripts/ci_android.sh
#   (API_BASE 를 비우면 기본 주소 https://uni-gunner.onrender.com/api)
set -euo pipefail

cd "$(dirname "$0")/.."          # 저장소 루트
ROOT="$(pwd)"
: "${API_BASE:=https://uni-gunner.onrender.com/api}"
export API_BASE
echo "== 저장소 루트: $ROOT"
echo "== API_BASE: $API_BASE"

# ---------------------------------------------------------------- 1) Android SDK
# ★ android-actions/setup-android@v3 는 러너에서 `sdkmanager tools` 가
#   "Failed to find package 'tools'" 로 실패한다. 러너 이미지에 SDK가 이미 있으므로 직접 쓴다.
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
if [ ! -d "$SDK" ]; then
  SDK="/usr/local/lib/android/sdk"
fi
export ANDROID_HOME="$SDK"
export ANDROID_SDK_ROOT="$SDK"
echo "== ANDROID_HOME: $ANDROID_HOME"
echo "-- platforms:";   ls "$SDK/platforms"   2>/dev/null || true
echo "-- build-tools:"; ls "$SDK/build-tools" 2>/dev/null || true

SDKM="$(ls "$SDK"/cmdline-tools/*/bin/sdkmanager 2>/dev/null | head -1 || true)"
if [ -n "$SDKM" ]; then
  echo "== sdkmanager: $SDKM"
  yes 2>/dev/null | "$SDKM" --licenses >/dev/null 2>&1 || true
  # Capacitor 6 기준 필요 패키지 — 있어도 없어도 한 번 확인하고 넘어간다.
  for pkg in "platform-tools" "platforms;android-34" "build-tools;34.0.0"; do
    yes 2>/dev/null | "$SDKM" "$pkg" >/dev/null 2>&1 || echo "-- (건너뜀) $pkg"
  done
else
  echo "-- sdkmanager 를 찾지 못했습니다. 러너 기본 SDK로 진행합니다."
fi

# ---------------------------------------------------------------- 2) 웹 번들 + 의존성
echo "== www 생성"
python3 scripts/build_www.py --api "$API_BASE"

echo "== npm install"
npm install --no-audit --no-fund

# ---------------------------------------------------------------- 3) Android 프로젝트
echo "== Android 플랫폼 생성/동기화"
if [ ! -d android ]; then
  npx cap add android
fi
npx cap sync android

if [ ! -f android/local.properties ]; then
  printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties
fi

# ---------------------------------------------------------------- 4) 앱 아이콘
if [ -f assets/app-icon.png ]; then
  echo "== 런처 아이콘 생성 (assets/app-icon.png)"
  python3 -c "import PIL" 2>/dev/null || pip install --quiet --disable-pip-version-check pillow \
    || pip install --quiet --break-system-packages pillow
  python3 scripts/make_icons.py || echo "!! 아이콘 생성 실패 — 템플릿 기본 아이콘으로 빌드합니다"
  ls android/app/src/main/res/mipmap-xxxhdpi/ || true
fi

# ---------------------------------------------------------------- 5) 네이티브 브리지 (결제·광고)
# 기본은 끄고 빌드합니다(스토어 콘솔·AdMob 앱 ID 설정 전에는 쓸 수 없음).
# WITH_BRIDGES=1 로 실행하면 android-native/*.java 와 Gradle 의존성을 넣습니다.
if [ "${WITH_BRIDGES:-0}" = "1" ] && [ -f android-native/StoreBridge.java ]; then
  python3 scripts/patch_android.py || echo "!! 네이티브 브리지 패치 실패 — 브리지 없이 빌드합니다"
else
  echo "-- 네이티브 브리지 생략 (WITH_BRIDGES=1 이면 포함)"
fi

# ---------------------------------------------------------------- 6) APK 빌드
echo "== assembleDebug"
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon --stacktrace

echo "== 결과물"
ls -la app/build/outputs/apk/debug/
test -n "$(ls app/build/outputs/apk/debug/*.apk 2>/dev/null || true)" || {
  echo "!! APK 가 생성되지 않았습니다."; exit 1;
}
