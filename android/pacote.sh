#!/usr/bin/env bash
# Monta em $1 os arquivos da branch "download": APK + atualização assinada que o app instalado busca sozinho.
# Uso: android/pacote.sh PASTA "O que mudou" APK_MINIMO
#   APK_MINIMO é o "build" do último APK em que a parte Android (java, res, motor) mudou. Se só web/ mudou, repita o valor
#   anterior: o app troca as páginas e reinicia, sem instalar nada.
# Antes: aumente "version" e "build" no package.json e rode android/build.sh. Precisa de KEYSTORE e KEYPASS.
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p "$1"; O=$(cd "$1"; pwd); NOTA=$2; MIN=$3; V=$(node -p "require('./package.json').build") NOME=$(node -p "require('./package.json').version")
rm -f "$O"/web-*.zip; cp dist/corta-tudo.apk "$O/"; (cd dist/app && zip -q -X -9 -r "$O/web-$V.zip" .)
WEB=$(sha256sum "$O/web-$V.zip" | cut -d' ' -f1) APK=$(sha256sum "$O/corta-tudo.apk" | cut -d' ' -f1)
SIG=$(printf '%s\n%s\n%s\n%s\n%s\n%s' "$V" "$MIN" "$NOME" "$NOTA" "$WEB" "$APK" | openssl dgst -sha256 -sign <(openssl pkcs12 -in "$KEYSTORE" -passin env:KEYPASS -nodes -nocerts 2>/dev/null) | od -An -v -tx1 | tr -d ' \n')
printf 'versao=%s\napk=%s\nnome=%s\nnota=%s\nweb=%s\nshaapk=%s\nassinatura=%s\n' "$V" "$MIN" "$NOME" "$NOTA" "$WEB" "$APK" "$SIG" > "$O/atualizacao.txt"
