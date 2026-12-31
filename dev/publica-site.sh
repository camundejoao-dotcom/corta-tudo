#!/usr/bin/env bash
# Gera o site e envia para a branch "site", de onde o Worker em site/ o entrega. As bibliotecas grandes não vão junto: o Worker as busca no npm.
set -euo pipefail
cd "$(dirname "$0")/.."; R=$(git remote get-url origin); env -u VERCEL node build.js; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cp -r dist/site/. "$T/"; rm "$T"/w/ffmpeg-core.* "$T"/w/ort-* ; sed "s#'@huggingface/transformers'#'./transformers.js'#" web/w/whisper.src.js > "$T/w/whisper.js"
LIBS=$(node -e "
const v = n => n + '@' + require('./node_modules/' + n + '/package.json').version, l = { '/w/transformers.js': v('@huggingface/transformers') + '/dist/transformers.min.js' };
for (const f of require('fs').readdirSync('dist/site/w')) { if (/^ffmpeg-core/.test(f)) l['/w/' + f] = v('@ffmpeg/core') + '/dist/umd/' + f; if (/^ort-/.test(f)) l['/w/' + f] = v('onnxruntime-web') + '/dist/' + f; }
for (const x of Object.values(l)) require('fs').accessSync('node_modules/' + x.replace(/(.)@[\d.]+\//, '\$1/')); console.log(JSON.stringify(l))")
cd "$T"; git init -q -b site; git config user.name "${NOME:-Claude}"; git config user.email "${EMAIL:-noreply@anthropic.com}"
git add -A; git commit -qm "Arquivos do site"; echo "{\"commit\":\"$(git rev-parse HEAD)\",\"libs\":$LIBS}" > versao.json; git add versao.json; git commit -qm "Publica o site"; du -sh --exclude=.git .
git push -f "$R" site
