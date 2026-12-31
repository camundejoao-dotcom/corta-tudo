/* FFmpeg em WebAssembly. Cada comando roda em uma instância nova: a memória não acumula. */
importScripts('ffmpeg-core.js');
let mod;
onmessage = async e => {
  const { bin, args, inp, out } = e.data, log = [], std = []; let code = 1, blob = null;
  try {
    if (!mod) mod = WebAssembly.compileStreaming(fetch('ffmpeg-core.wasm')).catch(async () => WebAssembly.compile(await (await fetch('ffmpeg-core.wasm')).arrayBuffer()));
    const m = await mod, c = await createFFmpegCore({ mainScriptUrlOrBlob: 'ffmpeg-core.js#' + btoa(JSON.stringify({ wasmURL: 'ffmpeg-core.wasm' })), instantiateWasm: (imp, ok) => { WebAssembly.instantiate(m, imp).then(i => ok(i, m)); return {}; } });
    c.setLogger(({ type, message }) => { if (type === 'stdout') std.push(message); else { log.push(message); if (log.length > 4000) log.splice(20, 1000); const t = /time=(\d+):(\d+):([\d.]+)/.exec(message); if (t) postMessage({ t: +t[1] * 3600 + +t[2] * 60 + +t[3] }); } });
    const FS = c.FS, mk = p => { let d = ''; for (const x of p.split('/').slice(1, -1)) { d += '/' + x; try { FS.mkdir(d); } catch (e) { } } };
    FS.mkdir('/_w'); if (inp.length) { FS.mount(FS.filesystems.WORKERFS, { blobs: inp.map(([p, b], i) => ({ name: 'f' + i, data: b })) }, '/_w'); inp.forEach(([p], i) => { mk(p); FS.symlink('/_w/f' + i, p); }); }
    if (out) mk(out);
    if (bin === 'probe') c.ffprobe(...args); else c.exec(...args); code = c.ret;
    if (out && !code) blob = new Blob([FS.readFile(out)]);
  } catch (x) { log.push(String(x && x.message || x)); code = code || 1; }
  postMessage({ fim: 1, code, blob, out: std.join('\n'), log: log.join('\n') });
};
