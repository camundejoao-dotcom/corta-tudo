'use strict';
/* Mesma interface para os dois mundos: no APK conversa com o Java; no site usa FFmpeg e Whisper em WebAssembly. */
/* WebView antigo (antes do Chrome 86) */
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...c) { while (this.firstChild) this.removeChild(this.firstChild); this.append(...c); };
/* extrai(args, ctl) roda o FFmpeg e devolve { code, err, blob } com o MP3 */
const Nuvem = (emit, extrai) => {
  /* Legenda na nuvem: só a voz sai daqui, em MP3 leve, cortada nas pausas. Cada pedaço vira legenda assim que volta. */
  const NUVEM = /\.workers\.dev$/.test(location.hostname) ? '/legenda' : 'https://corta-tudo.lancealance.workers.dev/legenda', QB = 144, QS = .036; /* quadro do MP3 a 32 kbps e 16 kHz */
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(b); });
  async function envia(url, corpo, sinal) {
    for (let k = 0; ; k++) {
      let r, j = {}, m = 'rede'; const ac = new AbortController(), para = () => ac.abort(), tm = setTimeout(para, 25000); /* às vezes uma resposta trava: desiste e pede de novo */ sinal.addEventListener('abort', para);
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: corpo, signal: ac.signal }); j = await r.json().catch(() => ({})); } catch (e) { } finally { clearTimeout(tm); sinal.removeEventListener('abort', para); } if (sinal.aborted) throw new Error('cancelado');
      if (r) { if (r.ok && j.palavras) return j.palavras; m = j.erro || 'modelo'; if (r.status === 429 || r.status === 403) throw new Error('nuvem:' + m); }
      if (k === 2) throw new Error('nuvem:' + m); await new Promise(r => setTimeout(r, 1200 * (k + 1)));
    }
  }
  return async function (s, onp, ctl) {
    const ac = new AbortController(), c2 = {}, D = s.b - s.a, fila = new Set(); let at = s.a, feito = 0, falha = null; ctl.kill = () => { ac.abort(); if (c2.kill) c2.kill(); };
    const pedaco = async (blob, i, f, base, sil) => {
      const a = base + i * QS, d = (f - i) * QS;
      if (!sil.some(x => x[0] + base <= a + .1 && x[1] + base >= a + d - .1)) {
        const ps = await envia(NUVEM + '?s=' + d.toFixed(2) + '&l=' + s.lang + (s.prompt ? '&t=' + encodeURIComponent(s.prompt) : ''), await b64(blob.slice(i * QB, f * QB)), ac.signal);
        /* o codificador MP3 atrasa o som em 69 ms */
        const w = C.snapWords(C.parseWhisper({ transcription: ps.map(([text, x, y]) => ({ text, offsets: { from: Math.max(0, x - .069) * 1000, to: Math.max(0, y - .069) * 1000 } })) }, a, true), sil.map(([x, y]) => [x + base, y + base]), 0, true);
        if (!ac.signal.aborted) emit('fala', { proj: s.proj, src: s.src, a, b: a + d, w });
      } else emit('fala', { proj: s.proj, src: s.src, a, b: a + d, w: [] });
      feito += d; onp(feito / D, 'Escrevendo as legendas');
    };
    try {
      while (at < s.b - .05) {
        const fim = Math.min(s.b, at + (at === s.a ? 180 : 600));
        const r = await extrai(['-hide_banner', '-nostdin', '-y', '-ss', String(at), '-t', String(fim - at), '-i', s.path, '-vn', '-af', 'silencedetect=noise=-36dB:d=0.35', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', '-reservoir', '0', '-write_xing', '0', '-id3v2_version', '0'], c2);
        if (ac.signal.aborted) throw new Error('cancelado'); const blob = r.blob; if (r.code || !blob) throw new Error(r.err.slice(-300) || 'O som deste vídeo não abriu.');
        const N = Math.floor(blob.size / QB), sil = C.parseSilence(r.err).map(([x, y]) => [x, Math.min(y, N * QS)]), pausa = (x, de, ate) => { let m = null; for (const [p, q] of sil) { const c = (p + q) / 2; if (c > de && c < ate && (m == null || Math.abs(c - x) < Math.abs(m - x))) m = c; } return m == null ? x : m; };
        /* o último pedaço de cada leva termina numa pausa; a leva seguinte começa dali */
        const ult = fim < s.b ? Math.floor(pausa(N * QS, N * QS - 20, N * QS) / QS) : N; let i = 0;
        while (i < ult) {
          const x = i * QS, alvo = at === s.a && !i ? 20 : 45; let f = ult; if (ult * QS - x > alvo + 15) f = Math.min(ult, Math.round(pausa(x + alvo, x + alvo - 12, x + alvo + 12) / QS));
          while (fila.size >= 3) await Promise.race(fila); if (falha) throw falha; if (ac.signal.aborted) throw new Error('cancelado');
          const t = pedaco(blob, i, f, at, sil).catch(e => { falha = falha || e; ac.abort(); }).finally(() => fila.delete(t)); fila.add(t); i = f;
        }
        if (fim >= s.b || !ult) break; at += ult * QS;
      }
      await Promise.all(fila); if (falha) throw falha; if (ac.signal.aborted) throw new Error('cancelado');
    } catch (e) { ac.abort(); throw falha || e; } finally { ctl.kill = null; }
  }
};
const B = (() => {
  const ev = {}, on = (n, f) => { (ev[n] = ev[n] || []).push(f); }, emit = (n, d) => (ev[n] || []).forEach(f => f(d));
  if (window.Android) {
    let n = Date.now() % 1e6 * 1000; /* respostas de antes de um reinício não podem cair nas chamadas novas */ const w = new Map();
    window.__cb = (id, ok, v) => { const c = w.get(id); w.delete(id); if (c) ok ? c[0](v) : c[1](new Error(v || 'Falhou')); };
    window.__ev = emit;
    const cru = (m, a) => new Promise((ok, no) => { const id = ++n; w.set(id, [ok, no]); Android.call(id, m, JSON.stringify(a || {})); });
    /* a legenda na nuvem roda aqui na página: o FFmpeg nativo separa o som e a página envia */
    const meus = new Map(), leArq = u => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', u); x.responseType = 'arraybuffer'; x.onload = () => x.response && x.response.byteLength ? ok(new Blob([x.response])) : no(new Error('O som deste vídeo não abriu.')); x.onerror = () => no(new Error('O som deste vídeo não abriu.')); x.send(); });
    const nuvem = Nuvem(emit, async args => { const out = b.info.tmp + '/n' + C.uid() + '.mp3'; try { const r = await cru('run', { bin: 'ff', args: args.concat(out) }); return { code: r.code, err: r.err, blob: r.code ? null : await leArq(await cru('url', { path: out })) }; } finally { cru('del', { path: out }).catch(() => { }); } });
    const local = async a => {
      const j = { id: a.id, title: a.title, meta: a.meta, state: 'run', p: 0, label: '', files: [] }, q = {}, tot = a.steps.reduce((x, s) => x + s.w, 0) || 1; let feito = 0; meus.set(a.id, q); const diz = () => emit('job', Object.assign({}, j)); diz();
      try { for (const s of a.steps) { if (q.off) throw new Error('cancelado'); j.label = s.label; diz(); await nuvem(s, (x, l) => { if (l) j.label = l; j.p = Math.max(j.p, Math.min(1, (feito + s.w * x) / tot)); diz(); }, q); feito += s.w; } j.state = 'ok'; j.p = 1; }
      catch (e) { j.state = q.off || e.message === 'cancelado' ? 'cancelado' : 'erro'; j.err = e.message; } meus.delete(a.id); diz();
    };
    const call = async (m, a) => { if (m === 'job' && a.steps.some(s => s.bin === 'nuvem')) { local(a); return null; } if (m === 'cancel' && meus.has(a.id)) { const q = meus.get(a.id); q.off = true; if (q.kill) q.kill(); return null; } return cru(m, a); };
    const b = { web: false, on, emit, call, info: null }; b.ready = call('init').then(i => { b.info = i; }); b.boot = () => call('boot'); return b;
  }
  /* ---------- navegador ---------- */
  const files = new Map(), urls = new Map(), jobs = new Map(); let db; const FF = [{ w: null, busy: Promise.resolve() }, { w: null, busy: Promise.resolve() }]; /* uma fila para exportar, outra para miniaturas e consultas */
  const LSG = k => { try { return JSON.parse(localStorage.getItem('ct.' + k)) || ''; } catch (e) { return ''; } };
  const server = () => LSG('srv') || window.CT_SERVIDOR || '';
  const idb = (s, m, f) => new Promise((ok, no) => { const t = db.transaction(s, m), r = f(t.objectStore(s)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(new Error(t.error && t.error.name === 'QuotaExceededError' ? 'O navegador está sem espaço. Apague cortes antigos.' : 'O navegador não guardou o arquivo.')); });
  const openDb = () => new Promise((ok, no) => { const r = indexedDB.open('cortatudo', 1); r.onupgradeneeded = () => { r.result.createObjectStore('proj', { keyPath: 'id' }); r.result.createObjectStore('arq'); }; r.onsuccess = () => { db = r.result; ok(); }; r.onerror = () => no(new Error('O navegador não deixou guardar projetos. Saia do modo anônimo.')); });
  const get = async path => { if (!files.has(path) && path.startsWith('/m/')) { const f = await idb('arq', 'readonly', s => s.get(path)); if (f) files.set(path, f); } return files.get(path); };
  const keep = async (path, blob) => { files.set(path, blob); if (path.startsWith('/m/')) await idb('arq', 'readwrite', s => s.put(blob, path)); };
  const drop = path => { for (const k of [...files.keys()]) if (k === path || k.startsWith(path + '/')) { files.delete(k); if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } } };
  const worker = q => { if (!q.w) { const w = q.w = new Worker('w/ff.js'); w.onerror = e => { if (w.cb) w.cb({ fim: 1, code: 1, log: 'O FFmpeg não abriu neste navegador. ' + (e.message || '') }); if (q.w === w) q.w = null; }; } return q.w; };
  /* manda para o worker só os arquivos citados nos argumentos (ou na mesma pasta) */
  function ff(bin, args, onp, ctl) {
    const q = FF[ctl ? 0 : 1];
    const run = async () => {
      if (ctl && ctl.off) throw new Error('cancelado');
      const all = args.join(' '), out = bin === 'ff' ? args[args.length - 1] : '-', dir = out.startsWith('/') ? out.slice(0, out.lastIndexOf('/')) : null, inp = [];
      for (const a of args) if (a.startsWith('/m/')) await get(a);
      for (const [k, v] of files) if (k !== out && (all.includes(k) || all.includes('fontsdir') && k.startsWith('/fonts/') || dir && dir !== '/t' && k.startsWith(dir + '/') && all.includes('.txt'))) inp.push([k, v]);
      const w = worker(q); return new Promise((ok, no) => {
        if (ctl) ctl.kill = () => { w.terminate(); if (q.w === w) q.w = null; no(new Error('cancelado')); };
        w.cb = async m => { if (m.t != null) return onp && onp(m.t); if (!m.fim) return; if (ctl) ctl.kill = null; if (m.code) { w.terminate(); if (q.w === w) q.w = null; } else if (m.blob) await keep(out, m.blob); ok({ code: m.code, out: m.out || '', err: m.log || '' }); };
        w.onmessage = e => w.cb(e.data); w.postMessage({ bin, args, inp, out: bin === 'ff' && out.startsWith('/') ? out : null });
      });
    };
    const r = q.busy.then(run, run); q.busy = r.catch(() => { }); return r;
  }
  function whisper(s, onp, ctl) {
    return new Promise((ok, no) => {
      const w = new Worker('w/whisper.js', { type: 'module' }); const end = f => v => { w.terminate(); ctl.kill = null; f(v); };
      ctl.kill = () => end(no)(new Error('cancelado')); w.onerror = e => end(no)(new Error('O Whisper não abriu neste navegador. ' + (e.message || '')));
      w.onmessage = e => { const m = e.data; if (m.erro) end(no)(new Error(m.erro)); else if (m.p != null) onp(m.p, m.label); else { if (m.json) files.set(s.out + '.json', new Blob([JSON.stringify(m.json)])); end(ok)(); } };
      w.postMessage({ wav: files.get(s.wav), model: s.model, lang: s.lang, translate: s.translate });
    });
  }
  const nuvem = Nuvem(emit, async (args, c) => { const out = '/t/n' + C.uid() + '.mp3', r = await ff('ff', args.concat(out), null, c), blob = files.get(out); files.delete(out); return { code: r.code, err: r.err, blob }; });
  async function api(p, o) { const r = await fetch(server() + '/api/' + p, Object.assign({ headers: { 'X-Senha': LSG('senha') } }, o)); if (!r.ok) { let m = ''; try { m = (await r.json()).erro; } catch (e) { } throw new Error(m || (r.status === 401 ? 'Senha do servidor errada. Confira nos Ajustes.' : 'O servidor respondeu com erro ' + r.status + '.')); } return r; }
  function choose(info, res, audio) {
    const f = (info.formats || []).filter(f => f.t), q = x => Math.min(x.width || 0, x.height || 0) || 0, has = (x, k) => x[k] && x[k] !== 'none', br = x => x.abr || x.tbr || 0;
    const au = f.filter(x => has(x, 'acodec') && !has(x, 'vcodec')).sort((a, b) => /m4a|mp4/.test(b.ext) - /m4a|mp4/.test(a.ext) || br(b) - br(a))[0];
    const max = res || 1080, sc = x => (q(x) <= max ? q(x) : -q(x)) * 10 + (/^(avc|h264)/.test(x.vcodec || '') ? 5 : 0) + (has(x, 'acodec') ? 1 : 0), vi = f.filter(x => x.vcodec !== 'none').sort((a, b) => sc(b) - sc(a))[0];
    if (audio) return [au || vi].filter(Boolean); if (!vi) return []; return vi.acodec === 'none' && au ? [vi, au] : [vi];
  }
  async function net(t, size, onp, ctl) {
    const parts = [], C8 = 4e6; let at = 0;
    for (; ;) {
      if (ctl.off) throw new Error('cancelado'); const ac = new AbortController(); ctl.kill = () => ac.abort(); let r;
      try { r = await api('stream?t=' + encodeURIComponent(t), { headers: { 'X-Senha': LSG('senha'), 'X-Faixa': at + '-' + (at + C8 - 1) }, signal: ac.signal }); const b = await r.blob(); parts.push(b); at += b.size; const tot = +(r.headers.get('X-Total') || 0); onp(tot ? at / tot : size ? Math.min(.99, at / size) : 0); if (!b.size || tot && at >= tot || !tot && b.size < C8) break; } catch (e) { throw ctl.off ? new Error('cancelado') : e; } finally { ctl.kill = null; }
    }
    return new Blob(parts);
  }
  async function webDl(s, onp, ctl) {
    const o = s.o, info = s.info && s.info.formats ? s.info : await (await api('info?url=' + encodeURIComponent(o.url))).json(), fs = choose(info, o.res, o.audio);
    if (!fs.length) throw new Error('O servidor não encontrou um formato que o navegador consiga baixar.');
    const ins = []; for (let i = 0; i < fs.length; i++) { const p = o.dir + '/e' + i + '.' + fs[i].ext; files.set(p, await net(fs[i].t, fs[i].filesize || fs[i].filesize_approx, x => onp((i + x) / fs.length * .8, 'Baixando'), ctl)); ins.push(p); }
    const name = (info.title || 'video').replace(/[\\/:*?"<>|%\n]+/g, ' ').slice(0, 70).trim() || 'video', out = o.dir + '/' + 'saida.' + o.ext, cut = o.a != null ? ['-ss', String(o.a), '-t', String(o.b - o.a)] : [];
    const a = ['-hide_banner', '-nostdin', '-y']; ins.forEach(p => a.push(...cut, '-i', p));
    if (o.audio) a.push('-vn', ...({ mp3: ['-c:a', 'libmp3lame', '-q:a', '0'], m4a: ['-c:a', 'aac', '-b:a', '192k'], opus: ['-c:a', 'libopus', '-b:a', '160k'], wav: [] }[o.ext]));
    else { a.push('-map', '0:v:0', '-map', ins.length > 1 ? '1:a:0' : '0:a:0?'); const h = /^(avc|h264)/.test(fs[0].vcodec || 'h264'); a.push(...(cut.length ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k'] : h || o.ext === 'mkv' ? ['-c', 'copy'] : ['-c:v', 'copy', '-c:a', 'aac'])); if (o.ext === 'mp4') a.push('-movflags', '+faststart'); }
    a.push(out); const D = o.a != null ? o.b - o.a : info.duration || 1, r = await ff('ff', a, t => onp(.8 + .2 * Math.min(1, t / D), 'Preparando o arquivo'), ctl); if (r.code) throw new Error(r.err.slice(-400));
    ins.forEach(p => files.delete(p)); const b = files.get(out); files.delete(out); await keep(o.dir + '/' + name + '.' + o.ext, b);
  }
  const mime = n => ({ mp4: 'video/mp4', mkv: 'video/x-matroska', mp3: 'audio/mpeg', m4a: 'audio/mp4', opus: 'audio/ogg', wav: 'audio/wav', srt: 'application/x-subrip', jpg: 'image/jpeg', png: 'image/png' }[n.split('.').pop()] || 'application/octet-stream');
  const give = (blob, name) => { const u = URL.createObjectURL(new Blob([blob], { type: mime(name) })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); };
  const queue = []; let running = false;
  async function pump() { if (running) return; running = true; while (queue.length) await runJob(queue.shift()); running = false; }
  async function runJob(q) {
    const j = q.j, tot = q.steps.reduce((a, s) => a + (s.w || 0), 0) || 1; let done = 0, last = 0; j.state = 'run'; j.files = [];
    const lock = navigator.wakeLock ? await navigator.wakeLock.request('screen').catch(() => null) : null;
    try {
      for (const s of q.steps) {
        if (q.off) throw new Error('cancelado'); if (s.label) j.label = s.label;
        const p = (x, l) => { if (l) j.label = l; j.p = Math.max(j.p, Math.min(1, (done + (s.w || 0) * Math.min(1, x || 0)) / tot)); if (performance.now() - last > 250) { last = performance.now(); emit('job', Object.assign({}, j)); } }; p(0);
        if (s.bin === 'ff') { const r = await ff('ff', s.args, t => p(t / s.dur), q); if (r.code) throw new Error(r.err.slice(-600) || 'O FFmpeg parou. O vídeo pode ser grande demais para o navegador.'); }
        else if (s.bin === 'arq') files.set(s.path, new Blob([s.text]));
        else if (s.bin === 'wh') await whisper(s, p, q);
        else if (s.bin === 'nuvem') await nuvem(s, p, q);
        else if (s.bin === 'web') await webDl(s, p, q);
        else if (s.bin === 'save') { const k = files.has(s.from) ? s.from : [...files.keys()].find(k => k.startsWith(s.from + '/')), b = files.get(k); if (!b) throw new Error('O arquivo final não apareceu.'); const n = s.name || k.split('/').pop(); give(b, n); j.files.push({ name: n, size: b.size }); if (s.limpa) drop(k.slice(0, k.lastIndexOf('/'))); await new Promise(r => setTimeout(r, 400)); }
        done += s.w || 0;
      }
      j.state = 'ok'; j.p = 1;
    } catch (e) { j.state = q.off || e.message === 'cancelado' ? 'cancelado' : 'erro'; j.err = e.message; }
    if (lock) lock.release().catch(() => { }); emit('job', Object.assign({}, j));
  }
  const entra = async fl => { const r = []; try { for (const f of fl) { const e = (f.name.match(/\.([a-z0-9]{2,4})$/i) || [, 'mp4'])[1].toLowerCase(), path = '/m/' + C.uid() + '.' + e; files.set(path, f); await keep(path, f).catch(() => toast('Sem espaço para guardar o projeto. Exporte antes de fechar a aba.', 7000)); r.push({ path, name: f.name }); } } catch (e) { toast(e.message); } return r; };
  const M = {
    async info(a) { return (await api('info?url=' + encodeURIComponent(a.url))).json(); },
    run: a => ff(a.bin, a.args), clip: () => navigator.clipboard.readText(),
    job(a) { const j = { id: a.id, title: a.title, meta: a.meta, state: 'fila', p: 0, label: '', files: [] }, q = { j, steps: a.steps }; jobs.set(a.id, q); queue.push(q); emit('job', Object.assign({}, j)); setTimeout(pump); },
    cancel(a) { const q = jobs.get(a.id); if (!q) return; q.off = true; if (q.kill) q.kill(); const i = queue.indexOf(q); if (i >= 0) { queue.splice(i, 1); q.j.state = 'cancelado'; emit('job', Object.assign({}, q.j)); } },
    jobs: () => [], ack: a => { jobs.delete(a.id); }, mkdir() { }, del: a => drop(a.path),
    async read(a) { const b = await get(a.path); if (!b) throw new Error('Arquivo não encontrado.'); return b.text(); },
    ls: async a => [...files].filter(([k]) => k.startsWith(a.path + '/')).map(([path, b]) => ({ path, size: b.size })),
    async url(a) { if (urls.has(a.path)) return urls.get(a.path); const b = await get(a.path); if (!b) throw new Error('Arquivo não encontrado.'); const u = URL.createObjectURL(b.type ? b : new Blob([b], { type: mime(a.path) })); urls.set(a.path, u); return u; },
    pick: a => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = a.accept; i.multiple = !!a.multi; i.style.display = 'none'; document.body.append(i); i.oncancel = () => { i.remove(); ok([]); }; i.onchange = async () => { i.remove(); ok(await entra(i.files)); }; i.click(); }),
    solta: a => entra(a.files),
    projects: () => idb('proj', 'readonly', s => s.getAll()), saveProject: p => idb('proj', 'readwrite', s => s.put(JSON.parse(JSON.stringify(p)))),
    async delProject(a) { await idb('proj', 'readwrite', s => s.delete(a.id)); for (const p of a.paths) { drop(p); await idb('arq', 'readwrite', s => s.delete(p)); } },
    saveText: a => give(new Blob([a.text]), a.name.replace(/[\\/:*?"<>|]+/g, ' ')),
    async status() { const m = []; try { const c = await caches.open('transformers-cache'), n = new Set((await c.keys()).map(r => (r.url.match(/whisper-([\w.-]+?)_timestamped/) || [])[1]).filter(Boolean)); n.forEach(x => m.push({ name: x })); } catch (e) { } return { models: m }; },
    async delModel(a) { const c = await caches.open('transformers-cache'); for (const r of await c.keys()) if (r.url.includes('whisper-' + a.name + '_')) await c.delete(r); }
  };
  const b = { web: true, on, emit, server, info: { tmp: '/t', media: '/m', fonts: '/fonts' }, call: async (m, a) => { if (!M[m]) throw new Error('Só no aplicativo.'); await b.ready; return M[m](a || {}); }, webSteps: (o, info) => [{ bin: 'web', o, info, label: 'Baixando', w: 10 }] };
  b.ready = (async () => { await openDb(); await Promise.all(['Montserrat', 'Anton', 'Poppins', 'Bangers'].map(async f => files.set('/fonts/' + f + '.ttf', await (await fetch('fonts/' + f + '.ttf')).blob()))); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); })();
  b.boot = () => { const q = new URLSearchParams(location.search), t = [q.get('url'), q.get('text'), q.get('title')].filter(Boolean).join(' '); if (t) { history.replaceState(null, '', location.pathname); emit('share', { text: t }); } if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { }); };
  return b;
})();
