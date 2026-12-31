#!/usr/bin/env bash
# Gera dist/corta-tudo.apk. Variáveis: SDK (pasta com build-tools), JAR (android.jar da API 34), MOTOR (saída do motor.py + libwhisper*.so em lib/arm64-v8a), KEYSTORE e KEYPASS (a chave nunca vai para o repositório)
set -euo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$T/assets" "$T/c"
node build.js; cp -r dist/app/. "$T/assets/"; cp "$MOTOR/motor.zip" android/ct.py "$T/assets/"
V=$(node -p "require('./package.json').version") B=$(node -p "require('./package.json').build")
"$SDK/aapt2" compile --dir android/res -o "$T/res.zip"
"$SDK/aapt2" link -I "$JAR" --manifest android/AndroidManifest.xml --version-code "$B" --version-name "$V" -A "$T/assets" -0 zip --java "$T/r" -o "$T/a.apk" "$T/res.zip"
javac -Xlint:-options -nowarn --release 8 -cp "$JAR" -d "$T/c" $(find android/java "$T/r" -name '*.java') 2>&1 | grep -vE '^(Picked|Note)' || true
"$SDK/d8" --release --min-api 24 --lib "$JAR" --output "$T" $(find "$T/c" -name '*.class') 2>&1 | grep -v Picked || true
(cd "$T" && zip -q a.apk classes.dex); (cd "$MOTOR" && zip -q -r "$T/a.apk" lib)
"$SDK/zipalign" -f -p 4 "$T/a.apk" "$T/b.apk"
"$SDK/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out dist/corta-tudo.apk "$T/b.apk"; rm -f dist/*.idsig; ls -la dist/corta-tudo.apk
