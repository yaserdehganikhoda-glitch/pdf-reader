#!/usr/bin/env bash
# libonnxruntime4j_jni.so داخل AAR همهٔ نمادهای Ort* را با نسخهٔ VERS_<AAR> می‌خواهد
# (OrtGetApiBase، OrtSessionOptionsAppendExecutionProvider_CPU و ..._Nnapi)، ولی libonnxruntime.so مانده در APK (sherpa)
# همه را فقط با VERS_<sherpa> تعریف می‌کند (مثلاً 1.28.0 در برابر 1.28.2) ← بارگذاری Java API (OCR بومی) با
# «dlopen failed: cannot locate symbol "OrtSessionOptionsAppendExecutionProvider_CPU"» می‌شکند.
# r219: پیش‌تر فقط OrtGetApiBase اصلاح می‌شد؛ اکنون نیاز نسخه‌دارِ «همهٔ» نمادهای Ort*ِ تعریف‌نشدهٔ JNI برداشته می‌شود
#       تا به نمادِ پیش‌فرضِ sherpa وصل شوند، و وجود هر نماد در libonnxruntime.so هم بررسی و در خلاصهٔ اجرا چاپ می‌شود.
set -euo pipefail
J=android/app/src/main/jniLibs
G=android/app/build.gradle
C="${OFFLINE_CACHE:-$HOME/.offline-cache}"; mkdir -p "$C"
V="$(grep -oE "onnxruntime-android:[0-9]+\.[0-9]+\.[0-9]+" "$G" | head -1 | cut -d: -f2)"
[ -n "$V" ] || { echo "::warning::نسخهٔ onnxruntime-android در build.gradle پیدا نشد؛ fix-ort-jni رد شد"; exit 0; }
AAR="$C/onnxruntime-android-$V.aar"
if [ ! -s "$AAR" ]; then
  for M in https://repo1.maven.org/maven2 https://repo.maven.apache.org/maven2 https://maven-central.storage-download.googleapis.com/maven2; do
    curl -fsSL --retry 3 --max-time 300 -o "$AAR.part" "$M/com/microsoft/onnxruntime/onnxruntime-android/$V/onnxruntime-android-$V.aar" && mv "$AAR.part" "$AAR" && break || rm -f "$AAR.part"
  done
fi
[ -s "$AAR" ] || { echo "::warning::AAR onnxruntime-android:$V دانلود نشد؛ fix-ort-jni رد شد"; exit 0; }
command -v patchelf >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq patchelf; }

# نمادهای Ort*ِ تعریف‌نشده (نیازِ) یک JNI، با پسوند نسخه اگر داشته باشند
und() { readelf --dyn-syms -W "$1" | awk '$7=="UND" && $8 ~ /^Ort/ { print $8 }'; }
# نمادهای Ort*ِ تعریف‌شده (ارائه‌شده) در یک کتابخانه، بدون پسوند نسخه
def() { readelf --dyn-syms -W "$1" | awk '$7!="UND" && $8 ~ /^Ort/ { s=$8; sub(/@.*/, "", s); print s }' | sort -u; }
SUM="${GITHUB_STEP_SUMMARY:-/dev/null}"

T="$(mktemp -d)"; DONE=0
{ echo "### fix-ort-jni (ORT AAR $V ↔ libonnxruntime.so همراه sherpa)"; echo '```'; } >> "$SUM"
for abi in arm64-v8a armeabi-v7a; do
  [ -f "$J/$abi/libonnxruntime.so" ] || { echo "$abi: libonnxruntime.so در jniLibs نیست؛ رد شد"; continue; }
  PROV="$(readelf --dyn-syms -W "$J/$abi/libonnxruntime.so" | grep -oE 'OrtGetApiBase@@VERS_[0-9.]+' | head -1 | sed 's/.*@@//' || true)"
  unzip -o -q "$AAR" "jni/$abi/libonnxruntime4j_jni.so" -d "$T"
  F="$T/jni/$abi/libonnxruntime4j_jni.so"
  NEED="$(readelf --dyn-syms -W "$F" | grep -oE 'OrtGetApiBase@VERS_[0-9.]+' | head -1 | sed 's/.*@//' || true)"
  echo "$abi: sherpa ORT=${PROV:-?} · JNI نیاز=${NEED:-بدون نسخه}" | tee -a "$SUM"
  [ -n "$NEED" ] && [ "$NEED" != "$PROV" ] || continue
  SYMS="$(und "$F" | grep '@VERS_' | sed 's/@.*//' | sort -u || true)"
  echo "$abi: نمادهای نسخه‌دارِ JNI که اصلاح می‌شوند: $(echo $SYMS)" | tee -a "$SUM"
  for s in $SYMS; do patchelf --clear-symbol-version "$s" "$F"; done
  LEFT="$(und "$F" | grep '@VERS_' || true)"
  [ -z "$LEFT" ] || { echo "::error::$abi: نیاز نسخه‌دار برداشته نشد: $LEFT"; exit 1; }
  # هر نماد Ort* که JNI می‌خواهد باید در libonnxruntime.so (sherpa) تعریف شده باشد؛ وگرنه همچنان cannot locate symbol می‌دهد
  MISS="$(comm -23 <(und "$F" | sed 's/@.*//' | sort -u) <(def "$J/$abi/libonnxruntime.so") || true)"
  if [ -n "$MISS" ]; then echo "::warning::$abi: نمادهایی که JNI می‌خواهد و libonnxruntime.so (sherpa) ندارد: $(echo $MISS)" | tee -a "$SUM"
  else echo "$abi: همهٔ نمادهای Ort* موردنیاز JNI در libonnxruntime.so هست ✓" | tee -a "$SUM"; fi
  cp -f "$F" "$J/$abi/libonnxruntime4j_jni.so"; DONE=$((DONE+1))
done
echo '```' >> "$SUM"
if [ "$DONE" -gt 0 ] && ! grep -q "libonnxruntime4j_jni.so" "$G"; then
  sed -i "s#pickFirsts.add('\*\*/libonnxruntime.so');#pickFirsts.add('**/libonnxruntime.so'); pickFirsts.add('**/libonnxruntime4j_jni.so');#" "$G"
  grep -q "libonnxruntime4j_jni.so" "$G" || { echo "::error::pickFirsts به build.gradle اضافه نشد"; exit 1; }
fi
echo "fix-ort-jni: $DONE ABI اصلاح شد"
