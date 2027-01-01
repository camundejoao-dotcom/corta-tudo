'use strict';
const $ = s => document.querySelector(s), LS = { get: (k, d) => { try { const v = localStorage.getItem('ct.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('ct.' + k, JSON.stringify(v)); } catch (e) { } } };
function el(tag, at, ...ch) {
  const e = document.createElement(tag);
  for (const k in at || {}) { const v = at[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && !/^(list|form|role)$/.test(k) && typeof v !== 'object') e[k] = v; else e.setAttribute(k, v); }
  e.append(...ch.flat(9).filter(c => c != null && c !== false)); return e;
}
const IC = { volta: 'M15 5l-7 7 7 7', desf: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', ref: 'M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3', play: 'M7 4l13 8-13 8z', pausa: 'M8 5v14M16 5v14', mais: 'M12 5v14M5 12h14', menos: 'M5 12h14', antes: 'M14 3v18M18 7h3v10h-3M3 7h3M3 17h3M9 7h1M9 17h1', depois: 'M10 3v18M6 7H3v10h3M21 7h-3M21 17h-3M15 7h-1M15 17h-1', dividir: 'M12 3v18M4 7h4v10H4M20 7h-4v10h4', lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', copiar: 'M9 9h11v11H9zM5 15H4V4h11v1', esq: 'M19 12H5m6-6l-6 6 6 6', dir: 'M5 12h14m-6-6l6 6-6 6', vel: 'M12 13l4-5M4 18a9 9 0 1116 0', som: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', zoom: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', inserir: 'M3 6h5v12H3zM16 6h5v12h-5zM12 8v8M9.5 12h5', cobrir: 'M3 9h12v11H3zM9 9V4h12v11h-6', leg: 'M3 5h18v14H3zM7 11h4M13 11h4M7 15h7M16 15h1', texto: 'M5 6V4h14v2M12 4v16M9 20h6', musica: 'M9 18V5l11-2v13M9 18a3 3 0 11-3-3 3 3 0 013 3zM20 16a3 3 0 11-3-3 3 3 0 013 3z', formato: 'M7 3h10v18H7z', sil: 'M4 12h2M9 8v8M12 5v14M15 9v6M18 12h2M3 21L21 3', partes: 'M4 5h16v14H4zM9.3 5v14M14.6 5v14', x: 'M6 6l12 12M18 6L6 18', ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 11-4 0 2 2 0 014 0zM11 17a2 2 0 11-4 0 2 2 0 014 0z', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', cel: 'M7 3h10v18H7zM11 18h2', ok: 'M5 13l4 4L19 7', sobe: 'M12 16V4m0 0L7 9m5-5l5 5M5 16v4h14v-4', midia: 'M4 5h16v14H4zM10 9l5 3-5 3z', transc: 'M4 6h16M4 11h10M4 16h6M15 15l5 5M20 15l-5 5', filtro: 'M12 4a5 5 0 110 10 5 5 0 010-10M8 11a5 5 0 105 5M16 11a5 5 0 11-5 5', trans: 'M4 6l8 6-8 6zM20 6l-8 6 8 6z', fundo: 'M4 4h16v16H4zM4 13l9-9M4 20L20 4M11 20l9-9', ia: 'M12 3l2.2 6.8L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200z', espelho: 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', caber: 'M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M8 12h8', tela: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', mudo: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6', casa: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', nuvem: 'M7 18a4.500 4.500 0 01-.5-9 6 6 0 0111.500 1.500A3.800 3.800 0 0117.500 18H16M12 20v-8m0 0l-3 3m3-3l3 3', anim: 'M15 4a6 6 0 100 12 6 6 0 000-12M9.500 7.500a6 6 0 105.500 11', proib: 'M12 4a8 8 0 100 16 8 8 0 000-16M6.500 6.500l11 11', dir1: 'M9 5l7 7-7 7', tesoura: 'M6 6m-3 0a3 3 0 106 0 3 3 0 10-6 0M6 18m-3 0a3 3 0 106 0 3 3 0 10-6 0M8.5 7.8L20 17M8.5 16.2L20 7' };
const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[n]); s.append(p); return s; };
let tt; const toast = (m, ms) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms || 3200); };
const mb = b => b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : (b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace('.', ',') + ' MB';
const chips = (opts, val, on, cls) => { const d = el('div', { className: cls || 'chips' }); opts.forEach(([v, t]) => d.append(el('button', { 'aria-pressed': String(v === val), onclick: e => { [...d.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); on(v); } }, t))); return d; };
const sw = (t, v, on, sub) => el('label', { className: 'sw' }, el('span', {}, t, sub && el('div', { className: 'mu' }, sub)), el('input', { type: 'checkbox', checked: v, onchange: e => on(e.target.checked) }));
const slider = (t, min, max, step, v, f, on, end) => { const o = el('b', { style: 'font-weight:500' }, f(v)); return el('label', {}, el('div', { className: 'row' }, el('span', { className: 'g' }, t), o), el('input', { type: 'range', min, max, step, value: v, oninput: e => { o.textContent = f(+e.target.value); on(+e.target.value); }, onchange: () => end && end() })); };
const bloco = (t, ...c) => el('section', {}, el('h3', {}, t), ...c);
let onClose = null;
function sheet(title, body, low, close) {
  const s = $('#sheet'); if (onClose) { const f = onClose; onClose = null; f(); }
  onClose = close || null; s.className = low ? 'baixo' : ''; s.hidden = false; const keep = s.dataset.t === title && s.firstChild ? s.firstChild.scrollTop : 0; s.dataset.t = title;
  const d = el('div', { role: 'dialog', 'aria-label': title }, el('div', { className: 'top' }, el('h2', {}, title), el('button', { className: 'ol', onclick: closeSheet }, low ? 'Pronto' : 'Fechar')), body);
  s.replaceChildren(d); d.scrollTop = keep;
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet').dataset.t = ''; const f = onClose; onClose = null; if (f) f(); }
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
const ask = (t, msg, yes) => new Promise(r => { let v = false; sheet(t, [el('p', {}, msg), el('div', { className: 'row' }, el('button', { className: 'ol', onclick: closeSheet }, 'Cancelar'), el('button', { className: 'pri', style: 'width:auto', onclick: () => { v = true; closeSheet(); } }, yes))], false, () => r(v)); });

/* ---------- abas ---------- */
function tab(n) { const ini = n === 'Editar'; $('#tEditar').hidden = !ini; const l = [$('#lIni'), $('#lBai')]; l[0] && l.forEach((b, i) => b.classList.toggle('on', ini === !i)); $('#tBaixar').hidden = $('#cab').hidden = ini; if (ini) { pausePrev(); renderProjects(); } }
$('#bIni').append(ic('volta')); $('#bIni').onclick = () => tab('Editar'); $('#bAjustes').append(ic('ajustes'));
const escolher = async abre => { const f = await B.call('pick', { accept: 'video/*', multi: true }); if (!f.length) return; await newFrom(f); if (abre && !$('#ed').hidden) { const b = [...document.querySelectorAll('#ed [data-n="' + abre + '"]')].find(b => b.offsetParent); if (b) b.click(); } };
const irBaixar = () => { tab('Baixar'); aquece(); if (!inp.value) inp.focus(); };
$('#lado').append(el('div', { className: 'marca' }, el('span', {}, ic('tesoura')), 'Corta Tudo'), el('button', { className: 'cn', onclick: () => escolher() }, ic('mais'), 'Criar novo'), el('button', { id: 'lIni', onclick: () => tab('Editar') }, ic('casa'), 'Início'), el('button', { id: 'lBai', onclick: () => irBaixar() }, ic('link'), 'Baixar por link'), el('button', { onclick: () => ajustes() }, ic('ajustes'), 'Ajustes'));
const pausePrev = () => document.querySelectorAll('#tBaixar video').forEach(v => v.pause());

/* ---------- baixar ---------- */
const dl = Object.assign({ audio: false, ext: 'mp4', aext: 'mp3', res: 0, subs: '' }, LS.get('dl', {}));
let info = null, url = '', trecho = null;
const box = el('div', { hidden: true }), listBox = el('div', { className: 'card', hidden: true });
const inp = el('input', { type: 'url', placeholder: 'Link do YouTube, Instagram…', 'aria-label': 'Link do vídeo', autocomplete: 'off', enterKeyHint: 'search', onfocus: () => aquece(), onpaste: () => setTimeout(() => { if (C.findUrl(inp.value) && !bFind.disabled) find(); }), onkeydown: e => { if (e.key === 'Enter') find(); } });
const aquece = () => { if (!B.web) B.call('aquece').catch(() => { }); };
const bFind = el('button', { className: 'pri', style: 'min-height:48px;width:auto', onclick: () => find() }, 'Procurar');
$('#tBaixar').append(el('h1', {}, 'Cole o link. Leve o vídeo.'), el('div', { className: 'card', style: 'padding:10px;gap:10px' }, inp, el('div', { className: 'row' }, el('button', { className: 'ol', onclick: async () => { try { const t = await B.call('clip'); const u = C.findUrl(t); if (!u) return toast('Não há link copiado.'); inp.value = u; find(); } catch (e) { inp.focus(); toast('Toque no campo e cole o link.'); } } }, 'Colar'), bFind)),
  el('p', { className: 'mu', id: 'dica' }), box, listBox);

async function find(u) {
  if (u) inp.value = u; url = C.findUrl(inp.value); if (!url) return toast('Cole um link que comece com http.');
  if (B.web && !B.server()) return semServidor();
  bFind.disabled = true; bFind.textContent = 'Procurando…'; box.hidden = true; trecho = null;
  const lento = setTimeout(() => { box.hidden = false; box.replaceChildren(el('p', { className: 'mu' }, B.web ? 'O servidor ainda está procurando…' : 'Ainda procurando. A primeira busca depois de instalar ou atualizar demora mais; as próximas são rápidas.')); }, 7000);
  try { info = await B.call('info', { url }); renderInfo(); } catch (e) { box.hidden = false; box.replaceChildren(erro(e)); }
  clearTimeout(lento); aquece();
  bFind.disabled = false; bFind.textContent = 'Procurar';
}
function erro(e) {
  const m = String(e && e.message || e), log = /log ?in|cookies|rate-limit|not available|empty media|private/i.test(m), ig = /instagram/i.test(url);
  const t = /network|resolve|timed out|Failed to fetch|unreachable/i.test(m) ? 'Sem conexão com o site. Confira a internet e tente de novo.' : /not a bot|Sign in to confirm/i.test(m) ? (B.web ? 'O YouTube bloqueou o servidor do site. No aplicativo Android esse vídeo costuma funcionar.' : 'O YouTube pediu confirmação de que você não é um robô. Espere um pouco ou troque de rede.') : ig && log ? (B.web ? 'O Instagram só mostra esse post com login, que só existe no aplicativo Android.' : 'O Instagram só mostra esse post com login.') : /Unsupported URL/i.test(m) ? 'Esse site não é aceito.' : 'Não deu para abrir esse link.';
  return el('div', { className: 'card' }, el('h2', {}, t), ig && log && !B.web && el('button', { onclick: () => B.call('login') }, 'Entrar no Instagram'), !B.web && !log && el('button', { onclick: updateYt }, 'Atualizar o motor de download'), el('details', {}, el('summary', { className: 'mu' }, 'Detalhes do erro'), el('p', { className: 'mu', style: 'user-select:text;-webkit-user-select:text;overflow-wrap:anywhere' }, m.slice(-600))));
}
const APK = 'https://github.com/camundejoao-dotcom/corta-tudo/raw/download/corta-tudo.apk';
function semServidor() { box.hidden = false; box.replaceChildren(el('div', { className: 'card' }, el('h2', {}, 'Baixar por link é no aplicativo'), el('p', { className: 'mu' }, 'O YouTube e o Instagram não deixam um site puxar os vídeos. O aplicativo Android baixa. Aqui no site você edita, legenda e exporta qualquer vídeo que já esteja no aparelho.'), el('button', { className: 'pri', onclick: escolher }, 'Editar um vídeo do aparelho'), el('button', { className: 'ol', onclick: () => { location.href = APK; } }, 'Baixar o aplicativo Android'))); }
function renderInfo() {
  box.hidden = false;
  if (info.entries) return renderList();
  const dur = info.duration || 0, card = el('div', { className: 'card' }), th = info.thumbnail, pu = C.previewUrl(info), pv = el('div', { className: 'pv' });
  const img = () => th ? pv.replaceChildren(el('img', { src: th, alt: '', onerror: () => pv.remove() })) : pv.remove();
  let vid = null; img();
  const opts = el('div', { style: 'display:flex;flex-direction:column;gap:16px' }), go = el('button', { className: 'pri', onclick: () => download(false) });
  const draw = () => {
    LS.set('dl', dl); const a = dl.audio;
    opts.replaceChildren(...[
      bloco('Formato', chips((a ? ['mp3', 'm4a', 'opus', 'wav'] : B.web ? ['mp4', 'mkv'] : ['mp4', 'mkv', 'webm', 'mov']).map(x => [x, { webm: 'WebM', opus: 'Opus' }[x] || x.toUpperCase()]), a ? dl.aext : dl.ext, v => { dl[a ? 'aext' : 'ext'] = v; LS.set('dl', dl); })),
      !a && bloco('Qualidade', chips([[0, 'A melhor'], [2160, '4K'], [1080, '1080p'], [720, '720p'], [540, '540p'], [360, '360p']], dl.res, v => { dl.res = v; LS.set('dl', dl); }), trecho && el('p', { className: 'mu', style: 'margin-top:8px' }, 'Em trechos, “A melhor” vai até 1080p. O 4K demora bem mais, porque precisa ser refeito no aparelho.')),
      !a && !B.web && bloco('Legenda dentro do vídeo', el('select', { onchange: e => { dl.subs = e.target.value; LS.set('dl', dl); } }, ...[['', 'Sem legenda'], ['pt.*', 'Português'], ['en.*', 'Inglês'], ['es.*', 'Espanhol']].map(([v, t]) => el('option', { value: v, selected: v === dl.subs }, t))))].filter(Boolean));
    go.textContent = (a ? 'Baixar áudio' : 'Baixar vídeo') + (trecho ? ' (' + C.fmt(trecho[1] - trecho[0], 1) + ')' : '');
  };
  const cut = el('div', { hidden: true, style: 'display:flex;flex-direction:column;gap:12px' });
  const openCut = on => {
    cut.hidden = !on; trecho = on ? [0, Math.min(dur, 30)] : null; draw(); if (!on) { if (vid) vid.pause(); return img(); }
    if (pu && !vid) { vid = el('video', { src: pu.url, controls: true, playsInline: true, preload: 'metadata', poster: th || '', onerror: () => { vid = null; if (!cut.hidden) { img(); note.hidden = false; } } }); }
    if (vid) pv.replaceChildren(vid); note.hidden = !!vid; drawCut();
  };
  const note = el('p', { className: 'mu', hidden: true }, 'Este vídeo não abre na prévia. Digite os tempos ou arraste a barra.');
  const f = [0, 1].map(k => el('input', { type: 'text', inputMode: 'text', 'aria-label': k ? 'Fim' : 'Início', onchange: e => { const v = C.parseTime(e.target.value); if (isNaN(v)) { toast('Escreva o tempo assim: 1:23'); return drawCut(); } setCut(k, v); } }));
  const tr = el('div', { className: 'dual' }, el('div', { className: 'tr' }), el('div', { className: 'fi' }), el('b', { role: 'slider', 'aria-label': 'Início' }), el('b', { role: 'slider', 'aria-label': 'Fim' }));
  const drawCut = () => { const [a, b] = trecho; f[0].value = C.fmt(a, 1); f[1].value = C.fmt(b, 1); const p = x => x / (dur || 1) * 100 + '%'; tr.children[2].style.left = p(a); tr.children[3].style.left = p(b); tr.children[1].style.left = p(a); tr.children[1].style.width = p(b - a); draw(); };
  const setCut = (k, v) => { trecho[k] = k ? C.clamp(v, trecho[0] + .5, dur) : C.clamp(v, 0, trecho[1] - .5); if (vid) vid.currentTime = trecho[k]; drawCut(); };
  [2, 3].forEach(n => { const h = tr.children[n]; h.onpointerdown = e => { h.setPointerCapture(e.pointerId); if (vid) vid.pause(); h.onpointermove = m => { const r = tr.getBoundingClientRect(); setCut(n - 2, C.clamp((m.clientX - r.left) / r.width, 0, 1) * dur); }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; }; }; });
  cut.append(note, tr, el('div', { className: 'row' }, el('div', { className: 'g' }, el('div', { className: 'mu' }, 'Início'), f[0]), el('div', { className: 'g' }, el('div', { className: 'mu' }, 'Fim'), f[1])), el('div', { className: 'row' }, el('button', { onclick: () => vid && setCut(0, vid.currentTime) }, 'Começa aqui'), el('button', { onclick: () => vid && setCut(1, vid.currentTime) }, 'Termina aqui')));
  card.append(pv, el('div', {}, el('h2', {}, info.title || 'Vídeo'), el('p', { className: 'mu' }, [info.uploader || info.channel, dur && C.fmt(dur)].filter(Boolean).join(' · '))),
    dur > 1 ? sw('Baixar só um trecho', false, openCut) : '', cut, chips([[false, 'Vídeo'], [true, 'Só o áudio']], dl.audio, v => { dl.audio = v; draw(); }, 'seg'), opts, go,
    el('button', { className: 'ol', onclick: () => download(true) }, 'Baixar e abrir no editor'));
  draw(); box.replaceChildren(card);
}
function renderList() {
  const es = info.entries.filter(Boolean), sel = new Set();
  const go = el('button', { className: 'pri', disabled: true, onclick: () => { es.filter((_, i) => sel.has(i)).forEach(e => start({ url: e.url || e.webpage_url, title: e.title }, null, false)); toast(sel.size + ' na fila.'); } }, 'Escolha os vídeos');
  const up = () => { go.disabled = !sel.size; go.textContent = sel.size ? 'Baixar ' + sel.size + (dl.audio ? ' áudios' : ' vídeos') : 'Escolha os vídeos'; };
  const cs = es.map((e, i) => el('div', { className: 'row' }, el('div', { className: 'g' }, sw(e.title || 'Vídeo ' + (i + 1), false, v => { v ? sel.add(i) : sel.delete(i); up(); }, e.duration ? C.fmt(e.duration) : '')), el('button', { className: 'lk x', onclick: () => find(e.url || e.webpage_url) }, 'Abrir')));
  box.replaceChildren(el('div', { className: 'card' }, el('h2', {}, info.title || 'Lista'), chips([[false, 'Vídeo'], [true, 'Só o áudio']], dl.audio, v => { dl.audio = v; LS.set('dl', dl); up(); }, 'seg'), sw('Escolher todos', false, v => { cs.forEach((c, i) => { c.querySelector('input').checked = v; v ? sel.add(i) : sel.delete(i); }); up(); }), ...cs, go));
}
function download(edit) { start({ url: info.webpage_url || url, title: info.title, info }, trecho && trecho.slice(), edit); toast(edit ? 'Baixando. O editor abre quando terminar.' : 'Baixando.'); listBox.scrollIntoView({ behavior: 'smooth' }); }
async function start(it, cut, edit) {
  if (cut && it.info && it.info.duration && cut[0] < .3 && cut[1] > it.info.duration - .6) cut = null;
  const id = C.uid(), audio = dl.audio && !edit, dir = (edit ? B.info.media : B.info.tmp) + '/' + id;
  const o = { dir, edit, url: it.url, audio, ext: audio ? dl.aext : edit ? 'mp4' : dl.ext, res: edit ? Math.min(dl.res || 1080, 1080) : dl.res, subs: edit || audio ? '' : dl.subs, arq: it.info && it.info._arq, a: cut ? cut[0] : null, b: cut ? cut[1] : null };
  const meta = { k: 'dl', edit, dir, title: it.title || 'Vídeo', ext: o.ext, a: o.a };
  const steps = B.web ? B.webSteps(o, it.info) : [{ bin: 'yt', args: C.ytArgs(o), label: 'Baixando', w: 10, dur: cut ? cut[1] - cut[0] : 0 }];
  if (!edit) steps.push({ bin: 'save', from: dir, kind: audio ? 'audio' : 'video', label: 'Salvando', w: .3, limpa: true });
  await B.call('job', { id, title: meta.title, meta, steps });
}

/* ---------- tarefas ---------- */
const jobs = new Map(); let hist = LS.get('hist', []);
const waits = new Map();
function runJob(title, steps, meta, onp) { const id = C.uid(); return new Promise((ok, no) => { waits.set(id, { ok, no, onp }); B.call('job', { id, title, meta: meta || { k: 'x' }, steps }).catch(no); }).finally(() => waits.delete(id)); }
B.on('job', j => {
  const w = waits.get(j.id), old = jobs.get(j.id); jobs.set(j.id, j);
  if (w) { if (w.onp) w.onp(j); if (j.state === 'ok') w.ok(j); if (j.state === 'erro') w.no(new Error(j.err || 'Falhou')); if (j.state === 'cancelado') w.no(new Error('cancelado')); }
  if (j.meta && j.meta.k === 'dl' && !(old && old.state === j.state && j.state !== 'run')) {
    if (j.state === 'ok') { jobs.delete(j.id); if (j.meta.edit) openDownloaded(j); else { hist.unshift({ id: j.id, title: j.meta.title, ext: j.meta.ext, files: j.files, at: Date.now() }); hist = hist.slice(0, 40); LS.set('hist', hist); } B.call('ack', { id: j.id }); }
    renderDl();
  }
});
async function openDownloaded(j) { try { const f = (await B.call('ls', { path: j.meta.dir })).sort((a, b) => b.size - a.size)[0]; if (!f) throw new Error('O arquivo não apareceu.'); await newFrom([{ path: f.path, name: j.meta.title }], j.meta.title); } catch (e) { toast(e.message); } }
function renderDl() {
  const act = [...jobs.values()].filter(j => j.meta && j.meta.k === 'dl'); listBox.hidden = !act.length && !hist.length;
  andamento(); listBox.replaceChildren(el('div', { className: 'row' }, el('h2', { className: 'g' }, 'Downloads'), hist.length ? el('button', { className: 'ol x', onclick: () => { hist = []; LS.set('hist', hist); renderDl(); } }, 'Limpar lista') : ''),
    el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, ...act.map(j => el('div', { className: 'it' }, el('div', { className: 'row' }, el('span', { className: 'g el' }, j.meta.title), el('b', {}, j.state === 'run' ? Math.floor(j.p * 100) + '%' : '')), j.state === 'run' || j.state === 'fila' ? [el('div', { className: 'bar' }, el('i', { style: 'width:' + j.p * 100 + '%' })), el('div', { className: 'row' }, el('span', { className: 'mu g' }, j.state === 'fila' ? 'Na fila' : j.label), el('button', { className: 'lk x', onclick: () => B.call('cancel', { id: j.id }) }, 'Cancelar'))] : [el('p', { className: 'mu', style: 'overflow-wrap:anywhere' }, j.state === 'cancelado' ? 'Cancelado' : 'Não baixou. ' + String(j.err || '').slice(-220)), el('button', { className: 'lk', onclick: () => { jobs.delete(j.id); B.call('ack', { id: j.id }); renderDl(); } }, 'Tirar da lista')])),
      ...hist.map(h => { const f = (h.files || [])[0]; return el('div', { className: 'it ok' }, el('div', { className: 'row' }, el('span', { className: 'g el' }, h.title), el('span', { className: 'mu x' }, h.ext.toUpperCase() + (f && f.size ? ' · ' + mb(f.size) : ''))), f && !B.web && el('div', { className: 'row' }, el('button', { className: 'lk', onclick: () => B.call('open', f) }, 'Abrir'), el('button', { className: 'lk', onclick: () => B.call('share', f) }, 'Compartilhar'))); })),
    el('p', { className: 'mu' }, B.web ? 'Os arquivos vão para a pasta de downloads do navegador.' : 'Os vídeos vão para a Galeria e os áudios para a pasta Música, sempre em “Corta Tudo”.'));
}

/* ---------- projetos ---------- */
/* download em curso aparece também na página inicial */
function andamento() { const d = $('#desc'); if (!d) return; const js = [...jobs.values()].filter(j => j.meta && j.meta.k === 'dl'), j = js.find(j => j.state === 'run') || js[0]; d.hidden = !j; if (j) d.replaceChildren(el('div', { className: 'row' }, el('span', { className: 'g el' }, (j.state === 'erro' ? 'Não baixou: ' : j.state === 'cancelado' ? 'Cancelado: ' : 'Baixando: ') + j.meta.title), el('b', {}, j.state === 'run' ? Math.floor(j.p * 100) + '%' : '')), j.state === 'run' ? el('div', { className: 'bar' }, el('i', { style: 'width:' + j.p * 100 + '%' })) : ''); }
let vezIni = 0;
async function renderProjects() {
  const vez = ++vezIni, ps = (await B.call('projects')).sort((a, b) => b.at - a.at), m = $('#tEditar'), fundo = e => p => { if (p && p.thumb) (/^data:/.test(p.thumb) ? Promise.resolve(p.thumb) : B.call('url', { path: p.thumb })).then(u => { e.style.backgroundImage = 'url("' + u + '")'; e.replaceChildren(...[...e.children].filter(x => x.tagName !== 'svg')); }).catch(() => { }); return e; };
  if (vez !== vezIni) return;
  const apagar = p => el('button', { className: 'rd ap', 'aria-label': 'Apagar ' + p.name, onclick: async () => { if (await ask('Apagar este corte?', 'O projeto “' + p.name + '” e as cópias dos vídeos usados nele saem do aplicativo. O que você já exportou continua salvo.', 'Apagar')) { await B.call('delProject', { id: p.id, paths: Object.values(p.src).flatMap(s => [s.path, s.path + '.capa.jpg', s.path + '.previa.mp4']) }); renderProjects(); } } }, ic('lixo'));
  const cartao = (i, cor, n, d, f) => el('button', { className: 'rec', onclick: f }, el('span', { className: 'bo', style: 'background:' + cor }, ic(i)), el('b', {}, n), el('small', {}, d));
  m.replaceChildren(el('div', { className: 'tp' }, el('b', {}, 'Corta Tudo'), el('button', { className: 'rd', 'aria-label': 'Ajustes', onclick: ajustes }, ic('ajustes'))),
    el('button', { className: 'novo', onclick: () => escolher() }, el('span', {}, ic('mais')), el('b', {}, 'Criar novo')),
    el('button', { id: 'desc', hidden: true, onclick: () => tab('Baixar') }),
    el('h2', {}, 'Recursos populares'),
    el('div', { className: 'recs' }, cartao('tesoura', '#2f9df4', 'Editor de vídeo', 'Edição em linha do tempo', () => escolher()), cartao('link', '#d9421f', 'Baixar por link', 'YouTube, Instagram e outros', irBaixar), cartao('leg', '#6b7be8', 'Gerar legendas', 'Automáticas e grátis', () => escolher('Legendas')), cartao('sil', '#0a9c8c', 'Tirar silêncios', 'Corta as pausas de uma vez', () => escolher('Silêncios'))),
    el('h2', {}, 'Projetos'),
    ps.length ? el('div', { className: 'gr' }, ...ps.map(p => el('div', { className: 'pj' }, el('button', { className: 'ir', 'aria-label': 'Abrir ' + p.name, onclick: () => openEditor(p) }, fundo(el('div', { className: 'fo' }, ic('midia'), el('small', {}, C.fmt(C.total(p)))))(p), el('div', { className: 'el' }, p.name), el('div', { className: 'mu' }, 'Editado em ' + new Date(p.at).toLocaleDateString('pt-BR'))), apagar(p))))
      : el('p', { className: 'mu vz' }, 'Seus cortes ficam guardados aqui, neste aparelho.'));
  andamento();
}
async function readSrc(f) { const r = await B.call('run', { bin: 'probe', args: ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f.path] }); let j; try { j = JSON.parse(r.out); } catch (e) { throw new Error('Não consegui ler “' + f.name + '”.'); } return Object.assign({ path: f.path, name: f.name, words: null }, C.probe(j)); }
async function newFrom(files, name) {
  toast('Abrindo…', 9e4); try {
    const p = C.newProject((name || files[0].name).replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 60)); if (B.web) p.out.res = 720;
    for (const f of files) { const s = await readSrc(f); if (!s.video) throw new Error('“' + f.name + '” não tem imagem.'); const id = C.uid(); p.src[id] = s; p.clips.push(C.mkClip(id, s)); }
    if (p.clips.every(c => { const s = p.src[c.src]; return s.w > s.h; }) && !LS.get('vert', true)) p.out.ratio = 'orig';
    await B.call('saveProject', p); toast('Pronto.', 600); openEditor(p);
  } catch (e) { toast(e.message, 6000); }
}

/* ---------- ajustes ---------- */
async function updateYt() { toast('Atualizando…', 6e4); try { toast('Motor atualizado: ' + await B.call('update')); } catch (e) { toast('Não deu para atualizar. ' + e.message); } }
async function ajustes() {
  const st = await B.call('status');
  sheet('Ajustes', B.web ? [
    bloco('Servidor de download', el('p', { className: 'mu', style: 'margin-bottom:10px' }, 'Só a aba Baixar usa. A edição acontece toda neste navegador e nenhum vídeo seu sai do aparelho. Só o som é enviado quando você gera legendas na nuvem.'), el('input', { type: 'url', placeholder: window.CT_SERVIDOR || 'https://…', value: LS.get('srv', ''), 'aria-label': 'Endereço do servidor', onchange: e => LS.set('srv', e.target.value.trim().replace(/\/$/, '')) }), el('input', { type: 'password', style: 'margin-top:8px', placeholder: 'Senha do servidor', 'aria-label': 'Senha do servidor', value: LS.get('senha', ''), onchange: e => LS.set('senha', e.target.value) }))] : [
    bloco('Instagram', el('p', { className: 'mu', style: 'margin-bottom:10px' }, 'Muitos posts só abrem com login. Você entra na página do próprio Instagram, e a senha não passa pelo app. Se for baixar muita coisa, prefira uma conta secundária: o Instagram pode bloquear contas com uso automático.'), st.ig ? el('button', { onclick: async () => { await B.call('logout'); ajustes(); } }, 'Sair do Instagram') : el('button', { onclick: () => { closeSheet(); B.call('login'); } }, 'Entrar no Instagram')),
    bloco('Aplicativo', el('p', { className: 'mu', style: 'margin-bottom:10px' }, 'Versão ' + window.CT_VERSAO + '. Quando sai uma nova, o aviso aparece na tela inicial.'), el('button', { onclick: procuraNova }, 'Procurar atualização')),
    bloco('Motor de download', el('p', { className: 'mu', style: 'margin-bottom:10px' }, 'yt-dlp ' + st.yt + '. Ele se atualiza sozinho uma vez por dia.'), el('button', { onclick: updateYt }, 'Atualizar'))]
    .concat(bloco('Modelos de legenda no aparelho', st.models.length ? st.models.map(m => el('div', { className: 'row' }, el('span', { className: 'g' }, m.name + (m.size ? ' · ' + mb(m.size) : '')), el('button', { className: 'lk x', onclick: async () => { await B.call('delModel', { name: m.name }); ajustes(); } }, 'Apagar'))) : el('p', { className: 'mu' }, 'Nenhum. O modelo é baixado na primeira vez que você gera uma legenda.')), el('p', { className: 'mu' }, 'Baixe e publique só o que você tem direito de usar.')));
}
/* ---------- atualização ---------- */
function faixa(txt, bot, f) { $('#nova').hidden = false; $('#nova').replaceChildren(el('div', {}, el('b', {}, txt[0]), el('div', { className: 'mu' }, txt[1])), bot ? el('button', { className: 'pri x', onclick: f }, bot) : ''); }
let nv = null;
const mostraNova = () => { if (nv) faixa(['O app foi atualizado', nv.nota || 'Versão ' + nv.nome], 'Atualizar', () => { if (!nv.apk) return B.call('reinicia'); faixa(['Atualizando', 'Preparando o download'], ''); B.call('instala').catch(e => { mostraNova(); toast(e.message, 6000); }); }); };
B.on('nova', n => { nv = n; mostraNova(); });
B.on('baixando', x => faixa(['Atualizando', x < 1 ? 'Baixando ' + Math.floor(x * 100) + '%' : 'Instalando. O app fecha sozinho; é só abrir de novo.'], ''));
B.on('instala', m => { mostraNova(); if (m) toast(m, 6000); });
async function procuraNova() { toast('Procurando…', 6e4); try { const n = await B.call('procura'); if (n || nv) { toast('Há uma versão nova.', 2000); closeSheet(); } else toast('Você já tem a versão mais nova.'); } catch (e) { toast('Não deu para procurar. Confira a internet.'); } }
if (B.web && navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => faixa(['O site foi atualizado', 'Recarregue para usar a versão nova.'], 'Atualizar', () => location.reload()));
$('#bAjustes').onclick = ajustes;
B.on('motor', m => toast(m, 8000));
B.on('share', s => { const u = C.findUrl(s.text); if (s.path) newFrom([s]); else if (u) { if (window.leaveEditor) leaveEditor(); tab('Baixar'); find(u); } });
B.on('back', () => { if (!$('#sheet').hidden) closeSheet(); else if (!$('#ed').hidden && window.fechaPainel && fechaPainel()) return; else if (!$('#ed').hidden) leaveEditor(); else if (!$('#tBaixar').hidden) tab('Editar'); else B.call('exit'); });
(async () => {
  $('#dica').textContent = B.web ? 'Cole um link do YouTube ou do Instagram. Vale vídeo, Short, Reel e lista.' : 'Ou, no YouTube e no Instagram, toque em Compartilhar e escolha Corta Tudo. Vale vídeo, Short, Reel, playlist e canal.';
  try { await B.ready; (await B.call('jobs')).forEach(j => { if (j.meta && j.meta.k === 'dl') B.emit('job', j); }); } catch (e) { toast(e.message, 8000); }
  tab('Editar'); renderDl(); if (B.boot) B.boot();
})();
