#!/bin/bash
# Builds and signs service-tracker.apk. Needs ANDROID_HOME with platforms;android-35 and build-tools;35.0.0.
# Usage: VERSION=1 build.sh OUT.apk [starter.json]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); out=$(realpath -m "$1"); starter=${2:+$(realpath "$2")}
bt=$ANDROID_HOME/build-tools/35.0.0; jar=$ANDROID_HOME/platforms/android-35/android.jar
w=$(mktemp -d); trap 'rm -rf "$w"' EXIT
python3 "$here/make-web.py" "$w/assets" $starter
"$bt/aapt2" compile --dir "$here/res" -o "$w/res.zip"
"$bt/aapt2" link -o "$w/base.apk" -I "$jar" --manifest "$here/AndroidManifest.xml" -A "$w/assets" --java "$w/gen" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "${VERSION:-1}" --version-name "1.${VERSION:-1}" "$w/res.zip"
javac -nowarn -source 11 -target 11 -classpath "$jar" -d "$w/classes" $(find "$here/src" "$w/gen" -name '*.java')
"$bt/d8" --release --lib "$jar" --min-api 26 --output "$w" $(find "$w/classes" -name '*.class')
(cd "$w" && zip -q base.apk classes.dex)
"$bt/zipalign" -f -P 16 4 "$w/base.apk" "$w/aligned.apk"
"$bt/apksigner" sign --ks "$here/signing/release.jks" --ks-pass "file:$here/signing/password.txt" --out "$w/signed.apk" "$w/aligned.apk"
"$bt/apksigner" verify --verbose "$w/signed.apk"
cp "$w/signed.apk" "$out"
