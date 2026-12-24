#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

echo "[1/6] 构建单文件网页"
python3 "$ROOT/app/build.py"
mkdir -p "$HERE/assets"
cp "$ROOT/app/dist/烽火复盘.html" "$HERE/assets/app.html"

SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
BT="${ANDROID_BUILD_TOOLS:-}"
if [ -z "$BT" ]; then
  if [ -d "$SDK/build-tools/33.0.2" ]; then
    BT="$SDK/build-tools/33.0.2"
  else
    BT="$(find "$SDK/build-tools" -maxdepth 1 -mindepth 1 -type d 2>/dev/null | sort -V | tail -1)"
  fi
fi
AJ="${ANDROID_JAR:-}"
if [ -z "$AJ" ]; then
  if [ -f "$SDK/platforms/android-33/android.jar" ]; then
    AJ="$SDK/platforms/android-33/android.jar"
  else
    AJ="$(find "$SDK/platforms" -maxdepth 2 -name android.jar 2>/dev/null | sort -V | tail -1)"
  fi
fi
JAVAC="${JAVA_HOME:+$JAVA_HOME/bin/}javac"
KEYSTORE="${KEYSTORE:-$HERE/debug.keystore}"
KEY_ALIAS="${KEY_ALIAS:-fenghuo}"
KS_PASS="${KS_PASS:-android}"
KEY_PASS="${KEY_PASS:-$KS_PASS}"

if [ ! -f "$KEYSTORE" ]; then
  echo "[2/6] 生成本地测试签名证书"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$KEY_ALIAS" \
    -storepass "$KS_PASS" -keypass "$KEY_PASS" \
    -dname "CN=Fenghuo Replay, O=Open Source, C=CN" \
    -keyalg RSA -keysize 2048 -validity 10000 >/dev/null
fi

cd "$HERE"
rm -rf build dist
mkdir -p build/gen build/classes build/dex build/apk dist

echo "[3/6] 编译资源与清单"
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/apk/base.apk -I "$AJ" \
  --manifest AndroidManifest.xml --java build/gen \
  --min-sdk-version 24 --target-sdk-version 34 \
  --auto-add-overlay -A assets build/res.zip

echo "[4/6] 编译 Java 与 dex"
"$JAVAC" -source 1.8 -target 1.8 -bootclasspath "$AJ" \
  -d build/classes build/gen/com/junqi/replay/R.java \
  src/com/junqi/replay/MainActivity.java
"$BT/d8" --lib "$AJ" --min-api 24 --output build/dex \
  build/classes/com/junqi/replay/*.class
(cd build/apk && zip -q -j base.apk ../dex/classes.dex)

echo "[5/6] 对齐与签名"
"$BT/zipalign" -f 4 build/apk/base.apk build/apk/aligned.apk
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KEY_PASS" --ks-key-alias "$KEY_ALIAS" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out dist/fenghuo-replay-android.apk build/apk/aligned.apk

echo "[6/6] 完成：$HERE/dist/fenghuo-replay-android.apk"