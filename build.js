/* dist/site: site estático completo. dist/app: páginas que vão dentro do APK. */
if (process.env.WORKERS_CI) { console.log('Na Cloudflare não há o que gerar: o Worker busca o site pronto na branch "site".'); process.exit(0); }
const fs = require('fs'), path = require('path'), v = require('./package.json'), D = 'dist', nm = p => path.join('node_modules', p);
fs.rmSync(D + '/site', { recursive: true, force: true }); fs.rmSync(D + '/app', { recursive: true, force: true });
const base = f => !/^web\/(w|sw\.js|manifest\.json)/.test(f.replace(/\\/g, '/'));
fs.cpSync('web', D + '/app', { recursive: true, filter: base }); fs.cpSync('web', D + '/site', { recursive: true, filter: f => !f.endsWith('.src.js') });
let h = fs.readFileSync(D + '/app/index.html', 'utf8').replace(/<link rel="manifest"[^>]*>/, ''); fs.writeFileSync(D + '/app/index.html', h);
for (const x of ['app', 'site']) { const f = D + '/' + x + '/index.html'; fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<script src="core.js">', `<script>window.CT_VERSAO = '${v.version}'</script><script src="core.js">`)); }
fs.writeFileSync(D + '/site/sw.js', fs.readFileSync('web/sw.js', 'utf8').replace('VERSAO', v.version + '-' + Date.now().toString(36)));
/* na Vercel e no servidor.py o download fica no mesmo endereço do site */
if (process.env.VERCEL) { const f = D + '/site/index.html'; fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<script src="core.js">', '<script>window.CT_SERVIDOR = location.origin</script><script src="core.js">')); }
for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) fs.copyFileSync(nm('@ffmpeg/core/dist/umd/' + f), D + '/site/w/' + f);
for (const f of fs.readdirSync(nm('onnxruntime-web/dist'))) if (/^ort-wasm-simd-threaded(\.asyncify)?\.(mjs|wasm)$/.test(f)) fs.copyFileSync(nm('onnxruntime-web/dist/' + f), D + '/site/w/' + f);
require('esbuild').buildSync({ entryPoints: ['web/w/whisper.src.js'], bundle: true, minify: true, format: 'esm', outfile: D + '/site/w/whisper.js', conditions: ['browser'], platform: 'browser', external: ['fs', 'path', 'url', 'node:*'] });
console.log('ok');
