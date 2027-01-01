'use strict';
(() => {
  let p, t = 0, Z = 40, sel = null, play = false, undo = [], redo = [], fr = {}, lastTick = 0, saveT, lay = [], ovl, mus, bg, sc, inn, busy = null, scrolling = 0, thumbsOn = new Set(), capL = [], velho = true;
  const ed = $('#ed'), T = () => C.total(p), img = s => p.src[s], mob = () => innerWidth < 900;
  const STY = [['destaque', 'Destaque'], ['uma', 'Uma por vez'], ['revela', 'Aparecendo'], ['fundo', 'Com fundo'], ['classica', 'Clássica']];

  window.openEditor = async q => {
    p = q; t = 0; sel = null; undo = []; redo = []; play = false; for (const k in PN) Object.assign(PN[k], { T: '', F: null, R: null }); ed.classList.remove('pe'); pausePrev(); $('#home').hidden = true; ed.hidden = false; build(); if (!mob()) midia();
    for (const id in p.src) { try { const s = p.src[id]; s._f = 0; s._u = s.previa && await B.call('url', { path: s.previa, gen: true }).catch(() => null) || await B.call('url', { path: s.path }); } catch (e) { toast('O arquivo “' + p.src[id].name + '” não está mais no aparelho.', 6000); } }
    layout(); draw(); seek(0); await Promise.all(Object.keys(p.src).map(thumbs)); capa(q);
  };
  window.leaveEditor = () => { if (ed.hidden) return; stop(); closeSheet(); fechaPn(); save(true); [...lay, ovl].forEach(l => { l.v.removeAttribute('src'); l.v.load(); }); mus.pause(); ed.hidden = true; $('#home').hidden = false; tab('Editar'); };
  const clean = () => JSON.parse(JSON.stringify(p, (k, v) => k[0] === '_' ? undefined : v));
  function save(now) { clearTimeout(saveT); const f = () => { p.at = Date.now(); B.call('saveProject', clean()).catch(e => toast('Não salvou: ' + e.message)); }; now ? f() : saveT = setTimeout(f, 800); }
  /* o histórico guarda as palavras por referência: em vídeo de horas, copiar tudo a cada passo travava */
  const leve = () => JSON.stringify(p, (k, v) => k[0] === '_' || k === 'words' && typeof v !== 'number' || k === 'thumb' ? undefined : v);
  const foto = () => ({ j: leve(), w: Object.fromEntries(Object.keys(p.src).map(k => [k, p.src[k].words])) });
  function snap() { undo.push(foto()); if (undo.length > 30) undo.shift(); redo = []; }
  function restore(s) { const u = {}; for (const k in p.src) u[k] = p.src[k]; const th = p.thumb; p = JSON.parse(s.j); p.thumb = th; for (const k in p.src) p.src[k].words = s.w[k] || null; for (const k in p.src) if (u[k]) { p.src[k]._u = u[k]._u; p.src[k]._th = u[k]._th; p.src[k]._wv = u[k]._wv; p.src[k]._n = u[k]._n; } sel = null; closeSheet(); velho = true; layout(); after(); for (const k of ['e', 'd']) if (PN[k].R) PN[k].R(); }
  function edit(f) { snap(); f(p); after(); }
  function after() { velho = true; t = Math.min(t, T()); save(); draw(); seek(t); }
  const back = (a, b) => { if (!a.length) return; stop(); b.push(foto()); restore(a.pop()); };

  /* ---------- painel: ao lado no computador, por cima da linha do tempo no celular ---------- */
  const PN = { e: { id: '#pn', T: '', F: null, R: null }, d: { id: '#pr', T: '', F: null, R: null } }, aberto = T => PN.e.T === T || PN.d.T === T;
  function pn(title, body, re, close, dir) {
    const q = PN[dir ? 'd' : 'e'], n = $(q.id), y = q.T === title && n.lastChild ? n.lastChild.scrollTop : 0;
    if (mob()) fecha1(dir ? 'e' : 'd'); if (q.F) { const f = q.F; q.F = null; f(); }
    q.F = close || null; q.R = re || null; q.T = title; n.hidden = false; n.setAttribute('aria-label', title);
    const co = el('div', { className: 'co' }, body);
    n.replaceChildren(el('div', { className: 'top' }, el('h2', {}, title), el('button', { className: 'ic', 'aria-label': 'Fechar painel', onclick: () => fecha1(dir ? 'd' : 'e') }, ic(mob() ? 'ok' : dir ? 'x' : 'volta'))), co);
    ed.classList.toggle('pe', !!PN.e.T); co.scrollTop = y; marca();
  }
  function fecha1(k) { const q = PN[k], n = $(q.id); if (!q.T) return false; q.T = ''; q.R = null; if (n) n.hidden = true; ed.classList.toggle('pe', !!PN.e.T); const f = q.F; q.F = null; if (f) f(); marca(); return true; }
  const fechaPn = () => { const a = fecha1('d'), b = fecha1('e'); return a || b; };
  window.fechaPainel = () => mob() && fechaPn();
  const fecha = () => { if (mob()) fechaPn(); };
  const marca = () => ed.querySelectorAll('[data-n]').forEach(b => { const on = aberto(b.dataset.n); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  /* clipe escolhido ou, sem escolha, o que está sob o cursor */
  function alvo() { let c = sel && sel.k === 'clip' && p.clips.find(c => c.id === sel.id); if (!c) { const h = C.at(p, t); if (!h) return null; c = h.clip; sel = { k: 'clip', id: c.id }; ver(); } return c; }
  const noClipe = f => () => { const c = alvo(); c ? f(c) : toast('Coloque um vídeo primeiro.'); };

  /* ---------- montagem da tela ---------- */
  let mv, efx, bPlay, tm, tb, name, bU, bR, zr, cx, ct, gx, gy, ph, ctE;
  const TRILHO = [['midia', 'Mídia', () => midia()], ['musica', 'Áudio', () => musica(), 'Áudio de fundo'], ['texto', 'Texto', () => textos()], ['leg', 'Legendas', () => legendas()], ['transc', 'Transcrição', () => linhas()], ['ia', 'Efeitos', noClipe(c => efeitos(c))], ['trans', 'Transições', () => transicoes()], ['filtro', 'Filtros', noClipe(c => filtros(c))], ['sil', 'Silêncios', () => silencios()], ['partes', 'Partes', () => partes()], ['formato', 'Proporção', () => formato()], ['fundo', 'Plano de fundo', () => fundo()]];
  const PROPS = [['midia', 'Básico', noClipe(c => enquadrar(c))], ['fundo', 'Plano de fundo', () => fundo()], ['ia', 'Ferramentas intelig.', () => melhorar(), 'Ferramentas inteligentes'], ['som', 'Áudio', noClipe(c => volume(c))], ['anim', 'Animação', noClipe(c => animacao(c))], ['vel', 'Velocidade', noClipe(c => vel(c))]];
  const bt = ([i, n, f, T]) => el('button', { 'data-n': T || n, onclick: f }, ic(i), el('span', {}, n));
  function build() {
    const mk = () => ({ v: el('video', { playsInline: true, preload: 'auto', muted: false }), i: el('img', { alt: '', hidden: true }), src: null });
    lay = [mk(), mk()]; ovl = mk(); ovl.v.muted = true; mus = new Audio(); mus.loop = true; bg = el('canvas', { width: 54, height: 96, hidden: true });
    mv = el('div', { id: 'mv' }, bg, ...[...lay, ovl].flatMap(l => [l.v, l.i]), efx = el('div', { id: 'efx' })); fr = { d: el('div', { id: 'fr' }, mv, gx = el('div', { id: 'gx', className: 'guia', hidden: true }), gy = el('div', { id: 'gy', className: 'guia', hidden: true })), tx: [] };
    [...lay, ovl].forEach(l => { l.v.onerror = () => l.src && proxy(l.src, l); l.v.onseeked = () => { chegou2(l.v); if (!play) paint(); }; l.v.onloadeddata = () => { if (!play) paint(); }; });
    const b = (i, n, f, c) => el('button', { className: 'ic ' + (c || ''), 'aria-label': n, title: n, onclick: f }, ic(i));
    const noSel = f => () => { const c = alvo(); if (c) f(c, p.clips.indexOf(c)); };
    ed.replaceChildren(
      el('nav', { id: 'rail', 'aria-label': 'Ferramentas' }, el('button', { className: 'logo', 'aria-label': 'Voltar aos seus cortes', onclick: leaveEditor }, ic('tesoura')), TRILHO.slice(0, 10).map(bt)),
      el('aside', { id: 'pn', hidden: true }), el('aside', { id: 'pr', hidden: true }),
      el('div', { className: 'h' }, b('volta', 'Voltar', leaveEditor, 'so-mob'), name = el('button', { className: 'nome el', title: 'Mudar o nome', onclick: rename }, p.name), bU = b('desf', 'Desfazer', () => back(undo, redo)), bR = b('ref', 'Refazer', () => back(redo, undo)), el('span', { className: 'g' }), el('button', { className: 'go', onclick: exportar }, ic('sobe'), 'Exportar')),
      el('div', { id: 'stage' }, el('button', { className: 'prop so-pc', 'data-n': 'Proporção', onclick: menuProp }, ic('formato'), 'Proporção'), el('div', { id: 'pop', className: 'so-pc', role: 'menu', hidden: true }), el('div', { id: 'flut', className: 'so-pc', hidden: true }, b('zoom', 'Enquadrar', noClipe(c => enquadrar(c))), b('ajustes', 'Ajuste de cor', noClipe(c => ajustesCor(c))), b('espelho', 'Espelhar imagem', noSel(c => espelhar(c))), b('copiar', 'Duplicar trecho', noSel((c, i) => duplicar(c, i))), b('lixo', 'Apagar trecho', () => apagar())), el('div', { id: 'vazio', hidden: true }, el('button', { className: 'mais', 'aria-label': 'Clique para carregar', onclick: guard(async () => poeNoFim(await addFiles('video/*,image/*', true))) }, ic('mais')), el('b', {}, 'Clique para carregar'), el('span', { className: 'mu so-pc' }, 'Ou arraste e solte um arquivo aqui')), el('div', { id: 'cx' }, fr.d, ct = el('div', { id: 'alcaT', hidden: true }, [0, 1, 2, 3].map(i => el('i', { className: 'q' + i }))), cx = el('div', { id: 'alcas', hidden: true }, [0, 1, 2, 3].map(i => el('i', { className: 'q' + i, 'aria-hidden': 'true' })))), el('div', { id: 'props', className: 'so-pc' }, PROPS.map(bt))),
      el('div', { id: 'ctl' }, ctE = el('div', { className: 'e so-pc' }, b('dividir', 'Dividir (S)', () => dividir()), b('antes', 'Tirar antes do cursor (Q)', corta(false)), b('depois', 'Tirar depois do cursor (W)', corta(true)), b('lixo', 'Apagar (Delete)', () => apagar()), b('copiar', 'Duplicar', noSel((c, i) => duplicar(c, i))), b('espelho', 'Espelhar', noSel(c => espelhar(c))), b('zoom', 'Enquadrar', noClipe(c => enquadrar(c))), b('esq', 'Mover para antes', noSel((c, i) => i && move(i, -1))), b('dir', 'Mover para depois', noSel((c, i) => i < p.clips.length - 1 && move(i, 1)))),
        el('div', { className: 'm' }, bPlay = el('button', { className: 'tocar', 'aria-label': 'Tocar', onclick: () => play ? stop() : start() }, ic('play')), tm = el('span', { className: 'tm' })),
        el('div', { className: 'd' }, b('caber', 'Mostrar tudo', caber, 'so-pc'), b('menos', 'Afastar', () => zoom(Z / 1.5)), zr = el('input', { type: 'range', min: 0, max: 100, step: 1, className: 'so-pc', 'aria-label': 'Zoom da linha do tempo', oninput: e => zoom(zDe(+e.target.value)) }), b('mais', 'Aproximar', () => zoom(Z * 1.5)), b('tela', 'Tela cheia', telaCheia))),
      el('div', { id: 'tl' }, sc = el('div', { id: 'sc' }, inn = el('div', { id: 'in' }), ph = el('div', { id: 'ph', className: 'so-pc' }))), tb = el('div', { id: 'tb', className: 'so-mob' }));
    alcas(); regua();
    ed.ondragover = e => { if (B.web && e.dataTransfer.types.includes('Files')) { e.preventDefault(); ed.classList.add('solta'); } };
    ed.ondragleave = e => { if (!e.relatedTarget) ed.classList.remove('solta'); };
    ed.ondrop = guard(async e => { ed.classList.remove('solta'); if (!B.web || !e.dataTransfer.files.length) return; e.preventDefault(); poeNoFim(await addFiles('', true, [...e.dataTransfer.files].filter(f => /^(video|image)\//.test(f.type)))); });
    let q = 0; sc.onscroll = () => { if (!q) q = requestAnimationFrame(() => { q = 0; if (!ed.hidden && Math.abs(sc.scrollLeft - vis) > sc.clientWidth * .4) ver(); }); if (!mob() || play || performance.now() < scrolling) return; t = C.clamp(sc.scrollLeft / Z, 0, T()); seek(t, true); };
    sc.onpointerdown = () => { scrolling = 0; if (play && mob()) stop(); };
    sc.onwheel = e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Z * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); } else if (!mob() && !e.deltaX) { e.preventDefault(); sc.scrollLeft += e.deltaY; } };
    /* dois dedos aproximam e afastam */
    let pin = null; const dist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    /* a fita é redesenhada durante o gesto: os avisos ficam no elemento tocado, que pode já ter saído da tela */
    const pmv = e => { if (!pin || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); pin.a = pin.z * dist(e) / pin.d; if (!pin.q) pin.q = requestAnimationFrame(() => { if (pin) { pin.q = 0; zoom(pin.a); } }); };
    const pfim = e => { if (!pin || e.touches.length > 1) return; if (pin.a) zoom(pin.a); pin.n.forEach(n => { n.removeEventListener('touchmove', pmv); n.removeEventListener('touchend', pfim); n.removeEventListener('touchcancel', pfim); }); pin = null; };
    sc.addEventListener('touchstart', e => { if (e.touches.length !== 2 || pin) return; if (play) stop(); e.preventDefault(); pin = { d: Math.max(20, dist(e)), z: Z, n: new Set([...e.touches].map(x => x.target)) }; pin.n.forEach(n => { n.addEventListener('touchmove', pmv, { passive: false }); n.addEventListener('touchend', pfim); n.addEventListener('touchcancel', pfim); }); }, { passive: false });
    fr.d.onclick = () => { if (performance.now() - (fr.nc || 0) < 400) return; if (!play && escrito(sel)) return pickSel(null); play ? stop() : start(); }; framing();
    if (ro) ro.disconnect(); ro = new ResizeObserver(() => { if (!ed.hidden) { layout(); ver(); seek(t); } }); ro.observe($('#stage'));
    Z = zCabe();
  }
  let ro = null, vis = 0;
  const PAD = () => mob() ? sc.clientWidth / 2 : 96, ZMIN = () => Math.min(2, zCabe()), zCabe = () => C.clamp((sc.clientWidth || innerWidth) * .7 / Math.max(1, T()), .05, 60);
  const zDe = v => ZMIN() * Math.pow(240 / ZMIN(), v / 100), zPara = () => Math.log(Z / ZMIN()) / Math.log(240 / ZMIN()) * 100;
  const caber = () => { zoom(zCabe()); sc.scrollLeft = 0; };
  function telaCheia() { document.fullscreenElement ? document.exitFullscreen() : $('#stage').requestFullscreen ? $('#stage').requestFullscreen().catch(() => toast('Este aparelho não abre em tela cheia.')) : toast('Este aparelho não abre em tela cheia.'); }
  /* no computador: clicar ou arrastar na régua leva o cursor */
  function regua() {
    let on = false; const vai = e => seek((e.clientX - inn.getBoundingClientRect().left - PAD()) / Z, true);
    inn.onpointerdown = e => { if (mob()) return; const alto = e.clientY - inn.getBoundingClientRect().top < 26; if (!alto && e.target !== inn) return; if (e.button) return; e.preventDefault(); stop(); if (!alto) pickSel(null); on = true; inn.setPointerCapture(e.pointerId); vai(e); };
    inn.onpointermove = e => { if (on) vai(e); }; inn.onpointerup = inn.onpointercancel = () => { on = false; };
    inn.onclick = e => { if (mob() && e.target === inn) pickSel(null); };
  }
  /* cantos da prévia: puxar aproxima a imagem do trecho escolhido */
  function alcas() {
    [...cx.children].forEach(h => { h.onpointerdown = e => { const c = sel && sel.k === 'clip' && p.clips.find(c => c.id === sel.id); if (!c) return; e.stopPropagation(); e.preventDefault(); stop(); h.setPointerCapture(e.pointerId); const r = fr.d.getBoundingClientRect(), X = r.left + r.width / 2, Y = r.top + r.height / 2, d0 = Math.hypot(e.clientX - X, e.clientY - Y), z0 = c.zoom || 1; let m = false;
      h.onpointermove = v => { if (!m) { snap(); m = true; } c.zoom = C.clamp(z0 * Math.hypot(v.clientX - X, v.clientY - Y) / d0, 1, 3); over(); paint(); }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; if (m) { save(); if (aberto('Básico')) enquadrar(c); } }; }; });
  }
  const dividir = () => { const n = p.clips.length, h = C.at(p, t); if (!h) return toast('Coloque um vídeo primeiro.'); edit(() => { const i = C.split(p, t); if (p.clips.length > n) sel = { k: 'clip', id: p.clips[i].id }; }); if (p.clips.length === n) { undo.pop(); bU.disabled = !undo.length; toast('O corte já está aqui.'); } };
  /* tira o que vem antes ou depois do cursor, dentro do trecho */
  const corta = depois => () => { const h = C.at(p, t); if (!h) return; const a = h.T, b = h.T + C.len(h.clip), x = t; if (depois ? b - x < .1 : x - a < .1) return toast(depois ? 'O cursor está no fim do trecho.' : 'O cursor está no começo do trecho.'); edit(() => { depois ? C.removeRange(p, x, b) : C.removeRange(p, a, x); t = depois ? Math.max(0, x - .02) : a; }); };
  function apagar() {
    if (sel && sel.k === 'cap') { fechaPn(); edit(() => { p.cap.on = false; sel = null; }); return toast('Legendas escondidas. Dá para desfazer.'); }
    if (sel && sel.k === 'over') return edit(() => { p.over = p.over.filter(x => x.id !== sel.id); sel = null; });
    if (sel && sel.k === 'text') { if (aberto('Editar texto')) fecha1('e'); return edit(() => { p.texts = p.texts.filter(x => x.id !== sel.id); sel = null; }); }
    const i = selClip(); if (i < 0) return toast('Escolha um trecho na linha do tempo.');
    edit(() => { const x = C.starts(p)[i]; C.removeClip(p, i); sel = null; t = x; });
  }
  const duplicar = (c, i) => edit(() => { const n = Object.assign({}, c, { id: C.uid() }), e = C.starts(p)[i] + C.len(c); C.ripple(p, e, C.len(c)); p.clips.splice(i + 1, 0, n); });
  const espelhar = c => edit(() => { const x = p.clips.find(x => x.id === c.id); x.flip = !x.flip; });
  const rename = () => { const i = el('input', { type: 'text', value: p.name, maxLength: 60 }); sheet('Nome do corte', [i], false, () => { p.name = i.value.trim() || p.name; name.textContent = p.name; save(); }); i.focus(); };
  function zoom(z) { const x = PAD() + t * Z - sc.scrollLeft; Z = C.clamp(z, ZMIN(), 240); ver(PAD() + t * Z - x); }
  function pickSel(s) { sel = s; ver(); moldura(); if (s && s.k === 'clip') { if (PN.d.R) PN.d.R(true); if (PN.e.T === 'Filtros') PN.e.R(true); } }

  /* ---------- prévia ---------- */
  let FW = 0, FH = 0;
  function layout() { const s = $('#stage').getBoundingClientRect(), r = C.ratioOf(p), w = Math.min(s.width - (mob() ? 24 : 190), (s.height - (mob() ? 8 : 40)) * r); FW = Math.max(40, w); FH = FW / r; fr.d.style.width = FW + 'px'; fr.d.style.height = FH + 'px'; }
  /* mesma conta do FFmpeg, em pixels da tela */
  function place(l, s, o, W, H, top, mode) {
    const e = s.img ? l.i : l.v, z = o.zoom || 1, x = o.x == null ? .5 : o.x, y = o.y == null ? .5 : o.y, k = (mode === 'corta' ? Math.max : Math.min)(W * z / (s.w || 16), H * z / (s.h || 9)), w = (s.w || 16) * k, h = (s.h || 9) * k;
    const lx = w > W ? (W - w) * x : (W - w) / 2, ly = h > H ? (H - h) * y : (H - h) / 2;
    e.style.cssText = `width:${w}px;height:${h}px;left:${lx}px;top:${ly + top}px;clip-path:inset(${Math.max(0, -ly)}px ${Math.max(0, o.flip ? -lx : w - W + lx)}px ${Math.max(0, h - H + ly)}px ${Math.max(0, o.flip ? w - W + lx : -lx)}px);${o.flip ? 'transform:scaleX(-1);' : ''}${C.css(o) ? 'filter:' + C.css(o) : ''}`;
  }
  function load(l, id) { if (l.src === id && l.u === p.src[id]._u) return; const s = p.src[id]; l.src = id; l.u = s._u; l.v._q = null; if (!s._u) return; if (s.img) { l.i.src = s._u; l.v.removeAttribute('src'); } else { l.v.src = s._u; } }
  const show = (l, on) => { const s = l.src && p.src[l.src]; l.v.hidden = !s || s.img; l.v.classList.toggle('fora', !on); l.i.hidden = !on || !s || !s.img; if (!on) l.v.pause(); };
  let cur = 0, curClip = null;
  /* um salto de cada vez: pedir outro antes de o primeiro chegar descarta a imagem e a prévia congela ao arrastar */
  let lat = .2; /* quanto este aparelho demora para saltar, medido o tempo todo */
  function vai(v, at) { if (v.seeking) { v._q = at; return; } v._q = null; if (Math.abs(v.currentTime - at) > .004) try { v._t0 = performance.now(); v.currentTime = at; } catch (e) { } }
  const chegou2 = v => { lat = lat * .7 + Math.min(1, (performance.now() - (v._t0 || performance.now())) / 1000) * .3; const q = v._q; v._q = null; if (q != null && Math.abs(q - v.currentTime) > .02) vai(v, q); };
  function setVid(l, at, rate, vol) { const v = l.v; if (v.seeking || Math.abs(v.currentTime - at) > (play ? 0.25 : 0.02)) vai(v, at); v.playbackRate = rate; if (v.preservesPitch != null) v.preservesPitch = true; v.volume = Math.min(1, vol); v.muted = !vol; }
  const overAt = x => p.over.filter(o => x >= o.t && x < o.t + o.d).pop();
  function seek(x, fromScroll) {
    t = C.clamp(x, 0, T()); const h = C.at(p, t); if (!h) { [...lay, ovl].forEach(l => show(l, false)); bg.hidden = true; hud(); return; }
    const other = lay[1 - cur], ve = lay[cur].v;
    /* trecho que só foi dividido continua no mesmo vídeo, sem emenda */
    const segue = curClip !== h.clip.id && lay[cur].src === h.clip.src && !img(h.clip.src).img && !ve.seeking && Math.abs(ve.currentTime - h.s) < .1;
    if (curClip !== h.clip.id && other.next === h.clip.id && !segue) cur = 1 - cur; lay[cur].next = null;
    curClip = h.clip.id; const l = lay[cur]; load(l, h.clip.src); show(l, true); show(lay[1 - cur], false);
    setVid(l, h.s, h.clip.speed, h.clip.vol); if (play && !img(h.clip.src).img) l.v.play().catch(() => { });
    preload(h.i + 1); over(); paint(); if (!fromScroll) follow(); hud(); music(true);
  }
  function preload(i) { const c = p.clips[i], l = lay[1 - cur]; if (!c) { l.next = null; return; } l.next = c.id; load(l, c.src); if (!p.src[c.src].img) { const falta = play ? Math.min(PRE, C.starts(p)[i] - t - lat * 1.5) : 0; l.roda = false; setVidIdle(l, Math.max(0, c.a - (falta > .12 ? falta : 0) * c.speed)); } }
  /* o próximo trecho começa a rodar mudo um pouco antes do corte e acerta o passo; na hora é só trocar a imagem */
  const PRE = .6;
  function adianta(h, falta) {
    const c = p.clips[h.i + 1], l = lay[1 - cur], v = l.v; if (!c || l.next !== c.id || p.src[c.src].img || falta > PRE || v.seeking || v.readyState < 2) return;
    if (c.src === h.clip.src && Math.abs(c.a - h.clip.b) < .05) return;
    const erro = (v.currentTime - c.a) / c.speed + falta; /* negativo: atrasado */
    if (!l.roda) { if (erro > .06 || erro < -.3) return; l.roda = true; v.muted = true; v.playbackRate = c.speed; v.play().catch(() => { }); return; }
    v.playbackRate = C.clamp(c.speed * (1 + C.clamp(-erro * 3, -.5, 1)), .1, 8);
  }

  const setVidIdle = (l, a) => { l.v.pause(); if (l.v.seeking || Math.abs(l.v.currentTime - a) > .02) vai(l.v, a); };
  function over() {
    const o = overAt(t), h = C.at(p, t), s = p.src[h.clip.src], m = o && (o.mode || 'cheia');
    if (o) { load(ovl, o.src); show(ovl, true); const os = p.src[o.src]; if (!os.img) { setVid(ovl, (o.a || 0) + t - o.t, 1, 0); play ? ovl.v.play().catch(() => { }) : ovl.v.pause(); }
      if (m === 'cheia') place(ovl, os, o, FW, FH, 0, p.out.fit); else if (m === 'dividida') place(ovl, os, {}, FW, FH / 2, 0, 'corta'); else { const w = FW * .38; (os.img ? ovl.i : ovl.v).style.cssText = `width:${w}px;height:${w * os.h / os.w}px;right:${FW * .04}px;top:${FH * .07}px`; } }
    else show(ovl, false);
    if (m === 'dividida') place(lay[cur], s, h.clip, FW, FH / 2, FH / 2, 'corta'); else place(lay[cur], s, h.clip, FW, FH, 0, p.out.fit);
    lay[cur].v.style.visibility = lay[cur].i.style.visibility = m === 'cheia' ? 'hidden' : '';
  }
  const noTempo = x => { let a = 0, b = capL.length - 1; while (a <= b) { const m = a + b >> 1, l = capL[m]; if (x < l.s) b = m - 1; else if (x >= l.e) a = m + 1; else return l; } return null; };
  function mexe() {
    const h = C.at(p, t), o = overAt(t), c = h && !(o && (o.mode || 'cheia') === 'cheia') ? h.clip : null, a = c && (c.ain || c.aout) && C.anim(c, t - h.T);
    const e = c && c.efx && C.EFEITOS[c.efx] ? C.EFEITOS[c.efx][2](FW, FH) : '', st = !a ? '' : a.k === 'some' ? `opacity:${a.v}` : 'transform:' + (a.k === 'zoom' ? `scale(${1.4 - .4 * a.v})` : a.k === 'baixo' ? `translateY(${(1 - a.v) * 100}%)` : `translateX(${(1 - a.v) * (a.k === 'direita' ? 100 : -100)}%)`), k = st + (p.out.fit === 'preto' ? ';background:' + (p.out.bgc || '#000') : '');
    if (efx._k !== e) { efx.style.cssText = efx._k = e; efx.hidden = !e; } if (mv._k !== k) mv.style.cssText = mv._k = k;
  }
  function paint() {
    mexe();
    const o = overAt(t), l = o && (o.mode || 'cheia') === 'cheia' ? ovl : lay[cur], s = l.src && p.src[l.src]; const ck = curClip && p.clips.find(c => c.id === curClip); bg.hidden = p.out.fit !== 'borrado' || !s; if (!bg.hidden) { const m = l !== ovl && ck || {}, x = 'blur(12px) brightness(.75) ' + C.css(m); if (bg._f !== x) bg.style.filter = bg._f = x; bg.style.transform = m.flip ? 'scaleX(-1)' : ''; }
    if (!bg.hidden) { const g = bg.getContext('2d'), e = s.img ? l.i : l.v, k = Math.max(54 / s.w, 96 / s.h); try { g.drawImage(e, (54 - s.w * k) / 2, (96 - s.h * k) / 2, s.w * k, s.h * k); } catch (e) { } }
    const lug = o => `left:${(o.x == null ? .5 : o.x) * 100}%;top:${o.y * 100}%;width:${C.larg(o) * 100}%;`, ids = [];
    const out = [], up = x => p.cap.upper ? x.toLocaleUpperCase('pt-BR') : x, F = C.FONTS;
    const st = (px, c, b) => `font-size:${px}px;color:${c};` + (b ? `` : `-webkit-text-stroke:${px * .18}px #000;paint-order:stroke fill;`);
    if (p.cap.on) { const c = noTempo(t); if (c) { let k = 0; c.w.forEach((w, i) => { if (t >= w.s) k = i; }); const S = p.cap.style, px = C.capPx(p, FH, FW), hi = S !== 'classica' && S !== 'fundo'; ids.push({ k: 'cap', id: 'cap' });
      out.push(el('div', { className: 'tx', style: `${lug(p.cap)}font-family:${p.cap.font};${st(px, p.cap.color, S === 'fundo')}` }, el('i', { style: S === 'fundo' ? 'background:#000;padding:.15em .25em' : '' }, c.w.map((w, i) => S === 'uma' && i !== k ? '' : el('span', { style: (hi && i === k ? 'color:' + p.cap.hl : '') + (S === 'revela' && i > k ? ';opacity:0' : '') }, up(w.t) + (i < c.w.length - 1 && S !== 'uma' ? ' ' : '')))))); } }
    for (const o of p.texts) if (t >= o.t && t < o.t + o.d) ids.push({ k: 'text', id: o.id }), out.push(el('div', { className: 'tx', style: `${lug(o)}white-space:pre-line;font-family:${o.font || 'Montserrat'};${st(C.txtPx(o, FH, FW), o.color || (o.box ? '#111111' : '#ffffff'), o.box)}` }, el('i', { style: o.box ? `background:${o.bg || '#fff'};padding:.18em .3em` : '' }, o.text)));
    const k = out.map(e => e.outerHTML).join(''); if (k !== fr.k || !fr.tx.every(e => e.isConnected)) { fr.tx.forEach(e => e.remove()); fr.tx = out; fr.k = k; fr.d.append(...out); }
    fr.ids = ids; moldura();
  }
  function music(jump) { const m = p.music, s = m && p.src[m.src]; if (!s || !s._u) { mus.pause(); return; } if (mus._u !== s._u) { mus.src = mus._u = s._u; } mus.volume = Math.min(1, m.vol); if (jump) try { mus.currentTime = ((m.start || 0) + t) % (s.dur || 1e9); } catch (e) { } play ? mus.play().catch(() => { }) : mus.pause(); }
  const follow = () => { if (mob()) { scrolling = performance.now() + 120; sc.scrollLeft = t * Z; return; } const x = PAD() + t * Z, a = sc.scrollLeft, W = sc.clientWidth; if (x > a + W - 60) sc.scrollLeft = x - 120; else if (x < a + 20) sc.scrollLeft = x - W / 2; };
  const d2 = n => String(n).padStart(2, '0'), rel = x => { const f = p.out.fps, n = Math.round(x * f), s = Math.floor(n / f), h = Math.floor(s / 3600); return (h ? d2(h) + ':' : '') + d2(Math.floor(s / 60) % 60) + ':' + d2(s % 60) + ':' + d2(n % f); };
  const hud = () => { tm.replaceChildren(el('b', {}, rel(t)), ' | ' + rel(T())); ph.style.left = PAD() + t * Z + 'px'; };
  function start() { if (!p.clips.length) return; if (t > T() - .05) t = 0; play = true; bPlay.replaceChildren(ic('pausa')); bPlay.setAttribute('aria-label', 'Pausar'); seek(t); lastTick = performance.now(); requestAnimationFrame(tick); }
  function stop() { ateT = 0; if (!play) return; play = false; bPlay.replaceChildren(ic('play')); bPlay.setAttribute('aria-label', 'Tocar'); [...lay, ovl].forEach(l => l.v.pause()); mus.pause(); seek(t); }
  function tick(now) {
    if (!play) return; const h = C.at(p, t), l = lay[cur], s = p.src[h.clip.src], dt = Math.min(.25, (now - lastTick) / 1000); lastTick = now;
    if (s.img || !s._u) t += dt; else if (l.v.readyState > 1 && !l.v.seeking) t = Math.max(t, h.T + (l.v.currentTime - h.clip.a) / h.clip.speed);
    if (ateT && t >= ateT) { stop(); return; }
    const end = h.T + C.len(h.clip), stuck = l.v.ended && !s.img;
    if (t >= end - .015 || stuck) { if (h.i === p.clips.length - 1) { t = T(); stop(); return; } t = end + .001; seek(t); }
    else { adianta(h, end - t); const o = overAt(t); if ((o && o.id) !== over._id) { over._id = o && o.id; over(); } paint(); follow(); hud(); }
    requestAnimationFrame(tick);
  }
  /* ---------- mexer com o dedo na prévia: legenda, textos e enquadramento do trecho ---------- */
  const escrito = s => !s ? null : s.k === 'cap' ? p.cap : s.k === 'text' ? p.texts.find(o => o.id === s.id) : null;
  const caixa = s => { const i = s && fr.ids ? fr.ids.findIndex(x => x.id === s.id) : -1, e = i >= 0 && fr.tx[i]; return e && e.firstChild ? e.firstChild.getBoundingClientRect() : null; };
  /* contorno com cantos em volta da legenda ou do texto escolhido */
  function moldura() {
    const q = !play && escrito(sel) && caixa(sel); ct.hidden = !q; if (!q) return; const f = fr.d.getBoundingClientRect();
    ct.style.cssText = `left:${q.left - f.left - 8}px;top:${q.top - f.top - 4}px;width:${q.width + 16}px;height:${q.height + 8}px`;
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { if (p && !ed.hidden) moldura(); });
  const tam = (o, v) => { o.size = Math.round(C.clamp(v, .5, o === p.cap ? 2 : 2.5) * 100) / 100; };
  const refaz = () => { if ((aberto('Legendas') || aberto('Editar texto')) && PN.e.R) PN.e.R(); };
  const escolhe = s => { if (!sel || sel.id !== s.id) pickSel(s); moldura(); };
  function abreEscrito(s) { const o = escrito(s); if (!o) return; escolhe(s); s.k === 'cap' ? aberto('Legendas') || legendas() : texto(o); }
  function framing() {
    const ps = new Map(), D = () => { const [a, b] = [...ps.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }; let g = null;
    /* o escolhido tem preferência; depois, o que está por cima */
    const qual = (x, y) => { const l = (fr.ids || []).slice().reverse().sort((a, b) => (sel && b.id === sel.id) - (sel && a.id === sel.id)); return l.find(s => { const q = caixa(s); return q && x > q.left - 12 && x < q.right + 12 && y > q.top - 12 && y < q.bottom + 12; }); };
    const marca0 = () => { const a = [...ps.values()][0], o = g.o; g.x = a.x; g.y = a.y; g.x0 = o.x == null ? .5 : o.x; g.y0 = o.y == null ? .5 : o.y; if (ps.size > 1) { g.d = D(); g.z = g.s ? o.size || 1 : o.zoom || 1; } };
    const guia = (x, y) => { gx.hidden = !x; gy.hidden = !y; };
    fr.d.onpointerdown = e => {
      if (e.button) return; ps.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ps.size > 2) return;
      if (ps.size === 1) { const s = qual(e.clientX, e.clientY), c = !s && sel && sel.k === 'clip' && p.clips.find(c => c.id === sel.id); g = s ? { s, o: escrito(s) } : c ? { o: c } : null; if (s && play) stop(); }
      else if (!g && escrito(sel)) g = { s: sel, o: escrito(sel) };
      if (!g) return; try { fr.d.setPointerCapture(e.pointerId); } catch (e) { } marca0();
    };
    fr.d.onpointermove = e => {
      const a = ps.get(e.pointerId); if (!a) return; a.x = e.clientX; a.y = e.clientY; if (!g) return; const o = g.o;
      if (ps.size > 1) { if (!g.m) { snap(); g.m = true; if (g.s) escolhe(g.s); } g.p = true; const v = g.z * D() / g.d; if (g.s) { tam(o, v); paint(); } else { o.zoom = C.clamp(v, 1, 3); over(); paint(); } return; }
      const dx = a.x - g.x, dy = a.y - g.y; if (!g.m) { if (Math.hypot(dx, dy) < 6) return; snap(); g.m = true; if (g.s) escolhe(g.s); }
      if (g.s) { let x = C.clamp(g.x0 + dx / FW, .14, .86), y = C.clamp(g.y0 + dy / FH, .03, .97); const cx = Math.abs(x - .5) * FW < 7, cy = Math.abs(y - .5) * FH < 7; if (cx) x = .5; if (cy) y = .5; o.x = Math.round(x * 1e4) / 1e4; o.y = Math.round(y * 1e4) / 1e4; guia(cx, cy); paint(); return; }
      const s = p.src[o.src], k = (p.out.fit === 'corta' ? Math.max : Math.min)(FW * o.zoom / s.w, FH * o.zoom / s.h), ex = s.w * k - FW, ey = s.h * k - FH; if (ex > 1) o.x = C.clamp(g.x0 - dx / ex, 0, 1); if (ey > 1) o.y = C.clamp(g.y0 - dy / ey, 0, 1); over();
    };
    fr.d.onpointerup = fr.d.onpointercancel = e => {
      if (!ps.delete(e.pointerId) || !g) return; if (ps.size) { marca0(); return; } const q = g; g = null; guia();
      if (q.m) { save(); fr.nc = performance.now(); if (q.p || q.s) refaz(); } else if (q.s && e.type === 'pointerup') { fr.nc = performance.now(); abreEscrito(q.s); }
    };
    [...ct.children].forEach(h => { h.onpointerdown = e => { const o = escrito(sel), q = caixa(sel); if (!o || !q) return; e.stopPropagation(); e.preventDefault(); h.setPointerCapture(e.pointerId); const X = q.left + q.width / 2, Y = q.top + q.height / 2, d0 = Math.max(10, Math.hypot(e.clientX - X, e.clientY - Y)), z0 = o.size || 1; let m = false;
      h.onpointermove = v => { if (!m) { snap(); m = true; } tam(o, z0 * Math.hypot(v.clientX - X, v.clientY - Y) / d0); paint(); }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; if (m) { save(); refaz(); } }; }; });
  }
  const posicao = (o, baixo) => bloco('Posição', el('p', { className: 'mu', style: 'margin-bottom:8px' }, 'Arraste no vídeo para mudar de lugar. Puxe um canto, ou use dois dedos, para mudar o tamanho.'), chips([[.14, 'Em cima'], [.5, 'No meio'], [baixo, 'Embaixo']], o.x == null || o.x === .5 ? o.y : null, v => edit(() => { o.x = .5; o.y = v; })));

  /* ---------- linha do tempo ---------- */
  /* fita de quadros na proporção certa em qualquer zoom: cada quadro mostra o instante em que está */
  const COL = 10, umQ = s => `url("${s._th}") 0 0/${COL * 100}% ${s._n / COL * 100}%`;
  function fita(s, full, off, de, ate) {
    const w = C.clamp((mob() ? 62 : 50) * s.w / s.h, 24, 110), out = [], R = s._n / COL;
    for (let j = Math.floor((off + de) / w); j * w < off + ate && j * w < full; j++) { const k = C.clamp(Math.floor((j + .5) * w / full * s._n), 0, s._n - 1); out.push(el('i', { style: `left:${j * w - off}px;width:${w + .5}px;background:url("${s._th}") ${k % COL / (COL - 1) * 100}% ${R > 1 ? Math.floor(k / COL) / (R - 1) * 100 : 0}%/${COL * 100}% ${R * 100}%` })); }
    return out;
  }
  function draw() { velho = true; ver(); }
  function ver(rola) {
    if (!p || ed.hidden) return; if (velho) { capL = C.lines(p); velho = false; } bU.disabled = !undo.length; bR.disabled = !redo.length;
    const pad = PAD(), X = x => pad + x * Z, out = [], S = C.starts(p), tot = T(), W = sc.clientWidth, stepT = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].find(s => s * Z > 64) || 7200;
    inn.style.width = (mob() ? pad * 2 + tot * Z : Math.max(W, pad + tot * Z + W * .4)) + 'px'; if (mob()) follow(); else if (rola != null) sc.scrollLeft = rola;
    vis = sc.scrollLeft; const va = vis - W, vb = vis + 2 * W, dentro = (a, b) => b >= va && a <= vb;
    for (let k = Math.max(0, Math.floor((va - pad) / Z / stepT)); k * stepT <= (mob() ? tot : (vb - pad) / Z) && X(k * stepT) < vb; k++) out.push(el('span', { className: 'ru', style: `left:${X(k * stepT)}px` }, C.fmt(k * stepT, stepT < 1)));
    out.push(el('button', { className: 'ic mudo', style: `left:${pad - 60}px`, 'aria-label': p.clips.some(c => c.vol) ? 'Tirar o som do vídeo' : 'Ligar o som do vídeo', onclick: () => edit(() => { const v = p.clips.some(c => c.vol) ? 0 : 1; p.clips.forEach(c => { c.vol = v; }); }) }, ic(p.clips.some(c => c.vol) ? 'som' : 'mudo')));
    p.clips.forEach((c, i) => {
      const s = p.src[c.src], L = C.len(c), w = Math.max(3, L * Z - 2), on = sel && sel.id === c.id; if (!on && !dentro(X(S[i]), X(S[i]) + w)) return;
      const full = s.img ? w : s.dur / c.speed * Z, off = s.img ? 0 : c.a / c.speed * Z, x0 = X(S[i]), bgx = u => u ? `background:url("${u}") -${off}px 0/${full}px 100% no-repeat` : '';
      const e = el('div', { className: 'cl' + (on ? ' sel' : ''), style: `left:${X(S[i])}px;width:${w}px`, onclick: v => { if (e._m) { e._m = 0; return; } if (mob()) return pickSel(on ? null : { k: 'clip', id: c.id }); const x = (v.clientX - inn.getBoundingClientRect().left - pad) / Z; pickSel({ k: 'clip', id: c.id }); seek(x, true); } }, el('div', { className: 'th', style: s.img && s._u ? `background:url("${s._u}") 0/auto 100%` : '' }, !s.img && s._th && fita(s, full, off, Math.max(0, va - x0), Math.min(w, vb - x0))), el('div', { className: 'wv', style: bgx(s._wv) }), w > 40 && el('small', {}, el('span', {}, s.name), el('span', {}, [C.fmt(L, 1), c.speed !== 1 && String(c.speed).replace('.', ',') + 'x', !c.vol && 'mudo'].filter(Boolean).join(' · '))));
      if (on && p.clips.length > 1) { e.style.touchAction = 'none'; drag(e, d => { e._d = d; e.style.transform = `translateX(${d * Z}px)`; }, () => { e._d = 0; }, () => { const m = S[i] + L / 2 + e._d; let k = 0; p.clips.forEach((o, j) => { if (j !== i && S[j] + C.len(o) / 2 < m) k++; }); if (k !== i) { const [z] = p.clips.splice(i, 1); p.clips.splice(k, 0, z); t = C.starts(p)[k]; } }); }
      e.dataset.i = i; out.push(e); if (on) out.push(hd('clip', c, X(S[i]) - 14, 0), hd('clip', c, X(S[i] + L) - 14, 1));
    });
    const bar = (o, k, cls, tx) => { const on = sel && sel.id === o.id, w = Math.max(14, o.d * Z); if (!on && !dentro(X(o.t), X(o.t) + w)) return; const b = el('div', { className: 'ovb ' + cls + (on ? ' sel' : ''), style: `left:${X(o.t)}px;width:${w}px`, onclick: () => { if (b._m) { b._m = 0; return; } pickSel(on ? null : { k, id: o.id }); if (!on && !mob()) k === 'text' ? texto(o) : modo(o); } }, k === 'text' && ic('texto'), tx); if (on) { b.style.touchAction = 'none'; drag(b, d => { o.t = C.clamp(b._o + d, 0, Math.max(0, tot - .1)); }, () => { b._o = o.t; }); out.push(hd(k, o, X(o.t) - 14, 0, cls), hd(k, o, X(o.t + o.d) - 14, 1, cls)); } out.push(b); };
    p.over.forEach(o => bar(o, 'over', 'o1', p.src[o.src].name)); p.texts.forEach(o => bar(o, 'text', 'o2', o.text));
    if (p.cap.on) for (const l of capL) { const w = (l.e - l.s) * Z - 1; if (w > 12 && dentro(X(l.s), X(l.e))) out.push(el('div', { className: 'cp', style: `left:${X(l.s)}px;width:${w}px`, onclick: () => { seek(l.s + .01); linhas(l); } }, l.w.map(w => w.t).join(' '))); }
    if (p.music) out.push(el('div', { className: 'mz', style: `left:${pad}px;width:${tot * Z}px`, onclick: musica }, '♪ ' + p.src[p.music.src].name));
    const Y = (c, n) => el('div', { className: 'fx ' + c, style: `left:${pad}px;width:${mob() ? tot * Z : Math.max(W, tot * Z + W * .4)}px` }, n), vz = !p.clips.length;
    out.unshift(Y('f-cl', vz && el('button', { className: 'semm', onclick: () => $('#vazio .mais').click() }, ic('midia'), 'Arraste e solte a mídia aqui')), p.over.length && Y('f-o1'), p.texts.length && Y('f-o2'), p.cap.on && capL.length && Y('f-cp'), p.music && Y('f-mz'));
    inn.replaceChildren(...out.filter(Boolean)); zr.value = zPara(); cx.hidden = $('#flut').hidden = selClip() < 0; $('#vazio').hidden = !vz; fr.d.style.visibility = vz ? 'hidden' : ''; bar2(); hud();
  }
  function drag(e, mv, begin, fim) { e.onpointerdown = d => { d.stopPropagation(); d.preventDefault(); if (play) stop(); e.setPointerCapture(d.pointerId); const x0 = d.clientX; let m = false; begin && begin(); e.onpointermove = v => { const dx = v.clientX - x0; if (!m && Math.abs(dx) < 4) return; if (!m) { snap(); m = true; e._m = 1; } mv(dx / Z); if (e.classList.contains('ovb')) e.style.transform = `translateX(${dx}px)`; }; e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; if (m) { if (fim) fim(); after(); } }; }; }
  function hd(k, o, x, end, cls) {
    const h = el('div', { className: 'hd ' + (cls || ''), role: 'slider', 'aria-label': end ? 'Fim' : 'Início', style: `left:${x}px` }); let v0, base, b0;
    drag(h, d => {
      h.style.transform = `translateX(${d * Z}px)`;
      if (k === 'clip') { const b = JSON.parse(base), i = b.clips.findIndex(c => c.id === o.id), c = b.clips[i]; C.setTrim(b, i, end ? null : c.a + d * c.speed, end ? c.b + d * c.speed : null); p.clips = b.clips; p.over = b.over; p.texts = b.texts; const n = p.clips[i], S = C.starts(p)[i], l = lay[cur]; tm.textContent = C.fmt(C.len(n), 1); if (l.src === n.src && !p.src[n.src].img) { const q = end ? n.b - .04 : n.a; vai(l.v, q); } t = end ? S + C.len(n) - .02 : S;
        /* a borda acompanha o dedo e os trechos seguintes abrem ou fecham espaço */
        const L0 = C.len(b0), dx = (C.len(n) - L0) * Z, e = inn.querySelector('.cl.sel'); if (e) { const w0 = Math.max(3, L0 * Z - 2); e.style.width = Math.max(3, w0 + dx) + 'px'; if (!end) { e.style.transform = `translateX(${-dx}px)`; e.firstChild.style.transform = `translateX(${dx}px)`; } else inn.querySelectorAll('.cl[data-i]').forEach(x => { if (+x.dataset.i > i) x.style.transform = `translateX(${dx}px)`; }); } h.style.transform = `translateX(${end ? dx : -dx}px)`; }
      else { const s = p.src[o.src]; if (end) o.d = C.clamp(v0.d + d, .3, s && !s.img ? s.dur - (o.a || 0) : 600); else { let q = C.clamp(d, -v0.t, v0.d - .3); if (s && !s.img) { q = Math.max(q, -(v0.a || 0)); o.a = (v0.a || 0) + q; } o.t = v0.t + q; o.d = v0.d - q; } const e = inn.querySelector('.ovb.sel'); if (e) { e.style.width = Math.max(14, o.d * Z) + 'px'; e.style.transform = `translateX(${(o.t - v0.t) * Z}px)`; } h.style.transform = `translateX(${(end ? o.d - v0.d : o.t - v0.t) * Z}px)`; }
    }, () => { v0 = Object.assign({}, o); base = leve(); b0 = Object.assign({}, o); });
    return h;
  }

  /* ---------- barra de ferramentas ---------- */
  const tool = (i, n, f) => el('button', { onclick: f }, ic(i), el('span', {}, n));
  const selClip = () => sel && sel.k === 'clip' ? p.clips.findIndex(c => c.id === sel.id) : -1;
  function bar2() {
    const i = selClip(), o = sel && sel.k !== 'clip' && (p.over.find(o => o.id === sel.id) || p.texts.find(o => o.id === sel.id)), k = String(sel && sel.k), volta = tool('volta', 'Voltar', () => { fechaPn(); pickSel(null); }); let b;
    if (i >= 0) { const c = p.clips[i]; b = [volta, tool('dividir', 'Dividir', dividir), tool('antes', 'Tirar antes', corta(false)), tool('depois', 'Tirar depois', corta(true)), tool('lixo', 'Apagar', apagar), tool('vel', 'Velocidade', () => vel(c)), tool('som', 'Áudio', () => volume(c)), tool('zoom', 'Básico', () => enquadrar(c)), tool('anim', 'Animação', () => animacao(c)), tool('ia', 'Efeitos', () => efeitos(c)), tool('filtro', 'Filtros', () => filtros(c)), tool('ajustes', 'Ajustes', () => ajustesCor(c)), tool('espelho', 'Espelhar', () => espelhar(c)), tool('copiar', 'Duplicar', () => duplicar(c, i)), tool('sil', 'Inteligente', melhorar), tool('esq', 'Antes', () => move(i, -1)), tool('dir', 'Depois', () => move(i, 1))]; b[15].disabled = !i; b[16].disabled = i === p.clips.length - 1; }
    else if (sel && sel.k === 'cap') b = [volta, tool('leg', 'Editar', () => legendas()), tool('transc', 'Corrigir texto', () => linhas()), tool('lixo', 'Esconder', apagar)];
    else if (o) b = [volta, sel.k === 'over' ? tool('formato', 'Posição', () => modo(o)) : tool('texto', 'Editar', () => texto(o)), tool('lixo', 'Apagar', apagar)];
    else { if (tb.dataset.k === k && tb.children.length) { marca(); return; } b = [tool('dividir', 'Dividir', dividir), ...TRILHO.map(bt)]; }
    const x = tb.dataset.k === k ? tb.scrollLeft : 0; tb.dataset.k = k; tb.replaceChildren(...b); tb.scrollLeft = x; marca();
  }
  const move = (i, d) => edit(() => { const [c] = p.clips.splice(i, 1); p.clips.splice(i + d, 0, c); t = C.starts(p)[i + d]; });
  /* controles contínuos: um só passo de desfazer por ajuste */
  const live = f => { let s = false; return [v => { if (!s) { snap(); s = true; } f(v); seek(t); }, () => { s = false; save(); draw(); }]; };
  /* ao desfazer, o painel volta a olhar para o mesmo trecho; ao escolher outro, passa para ele */
  const refazSel = (c, f) => novo => { const x = (novo && sel && p.clips.find(x => x.id === sel.id)) || p.clips.find(x => x.id === c.id); x ? f(x) : (fecha1('d'), aberto('Filtros') && fecha1('e')); };
  function vel(c) {
    const f = v => { edit(() => { C.setSpeed(p, p.clips.findIndex(x => x.id === c.id), v); }); refazSel(c, vel)(); }; let w = c.speed; const d = el('b', {}, C.fmt(C.len(c), 1));
    pn('Velocidade', [slider('Velocidade', .5, 3, .05, c.speed, v => v.toFixed(2).replace('.', ',') + 'x', v => { w = v; d.textContent = C.fmt((c.b - c.a) / v, 1); }, () => f(w)), el('div', { className: 'row' }, el('span', { className: 'g mu' }, 'Duração'), d), chips([.5, .75, 1, 1.25, 1.5, 2, 3].map(v => [v, String(v).replace('.', ',') + 'x']), c.speed, f), el('p', { className: 'mu' }, 'A voz mantém o tom.')], refazSel(c, vel), null, true);
  }
  function volume(c) { const [f, e] = live(v => { c.vol = v; }); pn('Áudio', [slider('Volume', 0, 2, .05, c.vol, v => Math.round(v * 100) + '%', f, e), el('p', { className: 'mu' }, 'Acima de 100% só se ouve no vídeo exportado.'), sw('Igualar o volume da voz', p.out.norm, v => { p.out.norm = v; save(); }), sw('Diminuir o ruído de fundo', p.out.denoise, v => { p.out.denoise = v; save(); }, 'Estes dois valem para o vídeo todo, na exportação')], refazSel(c, volume), null, true); }
  function enquadrar(c) { const [f, e] = live(v => { c.zoom = v; }); const [fx, ex] = live(v => { c.x = v; }), [fy, ey] = live(v => { c.y = v; }); pn('Básico', [el('button', { className: 'linha', onclick: () => ajustesCor(c) }, el('span', {}, el('b', {}, 'Ajuste de cor'), el('small', {}, 'Brilho, contraste, saturação')), ic('dir1')), el('button', { className: 'linha', onclick: () => filtros(c) }, el('span', {}, el('b', {}, 'Filtro'), el('small', {}, (C.FILTROS[c.fx] || C.FILTROS.nenhum)[0])), ic('dir1')), el('h3', {}, 'Transformar'), slider('Escala', 1, 3, .05, c.zoom, v => v.toFixed(2).replace('.', ',') + 'x', f, e), slider('Posição X', 0, 1, .01, c.x, v => Math.round(v * 100) + '%', fx, ex), slider('Posição Y', 0, 1, .01, c.y, v => Math.round(v * 100) + '%', fy, ey), sw('Espelhar', !!c.flip, () => espelhar(c)), el('p', { className: 'mu' }, 'Você também pode arrastar a imagem na prévia.'), el('button', { onclick: () => { edit(() => p.clips.forEach(x => { if (x.src === c.src) Object.assign(x, { zoom: c.zoom, x: c.x, y: c.y }); })); toast('Aplicado a todos os trechos deste vídeo.'); } }, 'Usar em todos os trechos deste vídeo')], refazSel(c, enquadrar), null, true); }
  function modo(o) { pn('Posição', [chips([['cheia', 'Tela cheia'], ['canto', 'No cantinho'], ['dividida', 'Tela dividida']], o.mode, v => edit(() => { o.mode = v; })), el('p', { className: 'mu' }, 'O som que toca é sempre o do vídeo de baixo.')], () => { const x = p.over.find(x => x.id === o.id); x ? modo(x) : fecha1('d'); }, null, true); }

  const poeNoFim = r => { if (!r.length) return; edit(() => r.forEach(([id, s]) => p.clips.push(C.mkClip(id, s)))); r.forEach(x => thumbs(x[0])); if (aberto('Mídia')) midia(); };
  async function addFiles(accept, multi, solta) { stop(); const fs = solta ? await B.call('solta', { files: solta }) : await B.call('pick', { accept, multi }), r = []; for (const f of fs) { toast('Abrindo…', 9e4); const s = await readSrc(f), id = C.uid(); s._u = await B.call('url', { path: s.path }); p.src[id] = s; r.push([id, s]); toast('Pronto.', 500); } return r; }
  const guard = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message, 6000); } };
  /* ---------- mídia ---------- */
  let mSel = '';
  function midia() {
    const l = Object.keys(p.src).filter(k => p.src[k].video || p.src[k].img);
    const poe = (id, onde) => { fecha(); edit(() => { const c = C.mkClip(id, p.src[id]), w = onde === 'fim' ? T() : t; if (onde === 'fim') p.clips.push(c); else C.insertAt(p, t, [c]); t = Math.min(w + .01, T()); sel = { k: 'clip', id: c.id }; }); };
    pn('Mídia', [el('button', { className: 'carr', onclick: guard(async () => { const r = await addFiles('video/*,image/*', true); if (!r.length) return; if (!p.clips.length) edit(() => r.forEach(([id, s]) => p.clips.push(C.mkClip(id, s)))); save(); r.forEach(x => thumbs(x[0])); midia(); mSel = r[r.length - 1][0]; midia(); toast('Agora escolha onde colocar.'); }) }, ic('nuvem'), 'Carregar'), el('button', { className: 'ol', onclick: () => { leaveEditor(); tab('Baixar'); } }, ic('link'), 'Baixar por link'),
      el('div', { className: 'mids' }, l.map(k => { const s = p.src[k]; return el('div', { className: 'mid' + (k === mSel || l.length === 1 ? ' on' : '') }, el('div', { className: 'fo', role: 'button', tabIndex: 0, 'aria-label': 'Escolher ' + s.name, onclick: () => { mSel = mSel === k ? '' : k; midia(); }, onkeydown: e => { if (e.key === 'Enter') e.target.click(); }, style: s.img ? (s._u ? `background:url("${s._u}") center/cover` : '') : s._th ? `background:url("${s._th}") 0 0/${s._n * 100}% 100%` : '' }, !s.img && el('small', {}, C.fmt(s.dur))), el('div', { className: 'el', title: s.name }, s.name), el('div', { className: 'ac' }, el('button', { title: 'Corta em ' + C.fmt(t, 1) + ' e põe no meio', onclick: () => poe(k) }, 'Inserir'), el('button', { title: 'Aparece por cima; a fala continua', onclick: () => { fecha(); addOver(k, s); } }, 'Cobrir'), el('button', { title: 'Vai para o fim do vídeo', onclick: () => poe(k, 'fim') }, 'No fim'))); })),
      el('p', { className: 'mu' }, 'Toque em um arquivo para ver as opções. Inserir põe onde está o cursor. Cobrir mostra por cima e a fala continua.')], midia);
  }
  const addOver = (id, s) => edit(() => { const o = { id: C.uid(), src: id, t: Math.min(t, Math.max(0, T() - .5)), a: 0, d: Math.min(s.img ? 3 : s.dur, Math.max(.5, T() - t), 5), mode: 'cheia', x: .5, y: .5 }; p.over.push(o); sel = { k: 'over', id: o.id }; });

  /* ---------- filtros e cor ---------- */
  let ateT = 0;
  const muda = (c, f) => edit(() => f(p.clips.find(x => x.id === c.id)));
  function filtros(c) {
    const s = p.src[c.src], bgd = s.img ? s._u && `url("${s._u}") center/cover` : s._th && umQ(s);
    pn('Filtros', [el('div', { className: 'fil' }, Object.keys(C.FILTROS).map(k => el('button', { 'aria-pressed': String((c.fx || 'nenhum') === k), onclick: () => { muda(c, x => { x.fx = k === 'nenhum' ? undefined : k; }); refazSel(c, filtros)(); } }, el('div', { className: 'fo', style: (bgd ? 'background:' + bgd : 'background:linear-gradient(135deg,#e58b4a,#3b7ea1)') + ';filter:' + (C.css({ fx: k }) || 'none') }), C.FILTROS[k][0]))),
      el('button', { onclick: () => { edit(() => p.clips.forEach(x => { x.fx = c.fx; })); toast('Aplicado a todos os trechos.'); } }, 'Usar em todos os trechos'), el('button', { className: 'ol', onclick: () => ajustesCor(c) }, 'Ajustar brilho e cor')], refazSel(c, filtros));
  }
  function ajustesCor(c) {
    const l = (n, k) => { const [f, e] = live(v => { c[k] = v; }); return slider(n, .5, 1.6, .02, c[k] || 1, v => Math.round(v * 100) + '%', f, e); };
    pn('Ajuste de cor', [l('Brilho', 'bri'), l('Contraste', 'con'), l('Saturação', 'sat'), el('button', { onclick: () => { muda(c, x => { delete x.bri; delete x.con; delete x.sat; }); refazSel(c, ajustesCor)(); } }, 'Voltar ao original'), el('button', { className: 'ol', onclick: () => { edit(() => p.clips.forEach(x => { x.bri = c.bri; x.con = c.con; x.sat = c.sat; })); toast('Aplicado a todos os trechos.'); } }, 'Usar em todos os trechos')], refazSel(c, ajustesCor), null, true);
  }
  function melhorar() { const L = (i, n, d, f) => el('button', { className: 'linha', onclick: f }, el('span', { className: 'qi' }, ic(i)), el('span', {}, el('b', {}, n), el('small', {}, d)), ic('dir1')); pn('Ferramentas inteligentes', [L('sil', 'Tirar silêncios', 'Acha as pausas e corta todas de uma vez.', silencios), L('leg', 'Legendas automáticas', 'Escreve o que é dito no vídeo.', legendas), L('transc', 'Cortar pela fala', 'Apague a frase e o vídeo é cortado junto.', () => linhas()), L('partes', 'Dividir em partes', 'Pedaços iguais para Stories e Shorts.', partes), L('fundo', 'Fundo desfocado', 'Preenche a tela em pé com o próprio vídeo.', () => { reTela(v => { p.out.fit = v; })('borrado'); fundo(); })], melhorar, null, true); }
  /* ---------- efeitos e animação ---------- */
  const abas = (l, v, f) => chips(l, v, f, 'abas');
  const grade = (l, v, f, est) => el('div', { className: 'fil' }, l.map(([k, n]) => el('button', { 'aria-pressed': String(v === k), onclick: () => f(k) }, el('div', { className: 'fo', style: k === 'nenhum' ? '' : est(k) }, k === 'nenhum' && ic('proib')), n)));
  const quadro = s => s.img ? s._u && `url("${s._u}") center/cover` : s._th && umQ(s);
  function efeitos(c) {
    const q = quadro(p.src[c.src]) || 'linear-gradient(135deg,#e58b4a,#3b7ea1)', g = grade(Object.keys(C.EFEITOS).map(k => [k, C.EFEITOS[k][0]]), c.efx || 'nenhum', k => { muda(c, x => { x.efx = k === 'nenhum' ? undefined : k; }); refazSel(c, efeitos)(); }, () => 'background:' + q);
    Object.keys(C.EFEITOS).forEach((k, i) => i && g.children[i].firstChild.append(el('div', { className: 'ef', style: C.EFEITOS[k][2](96, 96) })));
    pn('Efeitos', [g, el('button', { onclick: () => { edit(() => p.clips.forEach(x => { x.efx = c.efx; })); toast('Aplicado a todos os trechos.'); } }, 'Usar em todos os trechos')], refazSel(c, efeitos));
  }
  let qAnim = 'ain';
  function animacao(c) {
    const K = qAnim, N = K === 'ain' ? C.ANIM : Object.assign({}, C.ANIM, { direita: 'Para a direita', esquerda: 'Para a esquerda', baixo: 'Para baixo' }), ini = () => C.starts(p)[p.clips.findIndex(x => x.id === c.id)];
    const g = grade(Object.entries(N), c[K] || 'nenhum', k => { muda(c, x => { x[K] = k === 'nenhum' ? undefined : k; }); refazSel(c, animacao)(); if (k !== 'nenhum') { stop(); t = K === 'ain' ? ini() : Math.max(ini(), ini() + C.len(c) - .7); start(); const fim = K === 'ain' ? ini() + .8 : ini() + C.len(c) - .02; ateT = fim; } }, k => 'background:' + (quadro(p.src[c.src]) || '#33659a'));
    [...g.children].forEach((b, i) => { const k = Object.keys(N)[i]; if (i) b.classList.add('an-' + k, K === 'aout' ? 'sai' : 'entra'); });
    pn('Animação', [abas([['ain', 'Entrada'], ['aout', 'Saída']], K, v => { qAnim = v; animacao(c); }), g, el('p', { className: 'mu' }, 'Dura meio segundo. Toque para ver na prévia.')], refazSel(c, animacao), null, true);
  }

  /* ---------- texto ---------- */
  const MODELOS = [['Título', { font: 'Montserrat', color: '#ffffff', box: false, size: 1.5, y: .3 }], ['Faixa branca', { font: 'Montserrat', color: '#111111', bg: '#ffffff', box: true, size: 1, y: .16 }], ['Impacto', { font: 'Anton', color: '#ffd60a', box: false, size: 1.7, y: .5 }], ['Destaque', { font: 'Poppins', color: '#ffffff', bg: '#d9421f', box: true, size: 1.1, y: .8 }], ['Gibi', { font: 'Bangers', color: '#ffffff', box: false, size: 1.7, y: .2 }], ['Tarja preta', { font: 'Poppins', color: '#ffffff', bg: '#111111', box: true, size: .9, y: .88 }]];
  function textos() {
    const novo = (m, tx) => { if (!p.clips.length) return toast('Coloque um vídeo primeiro.'); let o; edit(() => { o = Object.assign({ id: C.uid(), t: Math.min(t, Math.max(0, T() - .5)), d: Math.min(3, Math.max(1, T() - t)), text: tx || 'Seu texto', bg: '#ffffff' }, m); p.texts.push(o); sel = { k: 'text', id: o.id }; }); texto(o); };
    pn('Texto', [el('h3', {}, 'Básico'), el('button', { className: 'cab', onclick: () => novo(MODELOS[0][1], 'Adicionar cabeçalho') }, 'Adicionar cabeçalho'), el('button', { className: 'corpo', onclick: () => novo({ font: 'Poppins', color: '#ffffff', box: false, size: .9, y: .8 }, 'Adicionar corpo de texto') }, 'Adicionar corpo de texto'), el('h3', {}, 'Modelos'), el('div', { className: 'mods' }, MODELOS.map(([n, m]) => el('button', { onclick: () => novo(m) }, el('span', { style: `font-family:${m.font};color:${m.color};${m.box ? 'background:' + m.bg + ';padding:3px 8px' : ''}` }, n)))),
      p.texts.length ? bloco('Neste vídeo', el('div', { className: 'pilha' }, p.texts.map(o => el('button', { className: 'el', onclick: () => { sel = { k: 'text', id: o.id }; seek(o.t + .01); ver(); texto(o); } }, C.fmt(o.t, 1) + '  ' + o.text)))) : ''], textos);
  }
  function texto(o) {
    const [fs, es] = live(v => { o.size = v; }); if (t < o.t || t >= o.t + o.d) seek(o.t + .01); moldura();
    const ta = el('textarea', { value: o.text, maxLength: 200, oninput: e => { o.text = e.target.value; paint(); save(); }, onfocus: () => { snap(); if (/^(Seu texto|Adicionar )/.test(o.text)) ta.select(); } });
    pn('Editar texto', [ta, posicao(o, .8), bloco('Fonte', fonte(o.font, v => edit(() => { o.font = v; }))), sw('Fundo atrás do texto', o.box, v => edit(() => { o.box = v; o.color = v ? '#111111' : '#ffffff'; })), bloco('Cor', cores(['#111111', '#ffffff', '#ffd60a', '#ff4d2e', '#2ee6a6'], o.color, v => edit(() => { o.color = v; }))), o.box && bloco('Cor do fundo', cores(['#ffffff', '#111111', '#ffd60a', '#d9421f', '#1f7a4f'], o.bg, v => edit(() => { o.bg = v; }))), slider('Tamanho', .5, 2.5, .05, o.size, v => Math.round(v * 100) + '%', fs, es), el('button', { onclick: () => edit(() => { o.t = 0; o.d = T(); }) }, 'Mostrar no vídeo inteiro')], () => { const x = p.texts.find(x => x.id === o.id); x ? texto(x) : fecha1('e'); }, () => { if (!o.text.trim()) edit(() => { p.texts = p.texts.filter(x => x !== o); sel = null; }); else draw(); });
  }
  const fonte = (v, f) => { const c = chips(Object.keys(C.FONTS).map(k => [k, k]), v, f); [...c.children].forEach(b => { b.style.fontFamily = b.textContent; }); return c; };
  const cores = (l, v, f) => { const d = chips(l.map(c => [c, '']), v, f); [...d.children].forEach((b, i) => { b.className = 'cor'; b.style.background = l[i]; b.setAttribute('aria-label', 'Cor ' + l[i]); }); return d; };
  function musica() {
    const m = p.music, put = async () => { const r = await addFiles('audio/*', false); if (!r.length) return; if (!r[0][1].audio) throw new Error('Esse arquivo não tem som.'); edit(() => { p.music = { src: r[0][0], vol: .25, duck: true, start: 0 }; }); musica(); };
    if (!m) return pn('Áudio de fundo', [el('button', { className: 'pri', onclick: guard(put) }, 'Escolher música'), el('p', { className: 'mu' }, 'Ela repete até o fim do vídeo e some aos poucos no final.')], musica);
    const [f, e] = live(v => { m.vol = v; music(); }), [g, h] = live(v => { m.start = v; });
    pn('Áudio de fundo', [el('p', { className: 'el' }, p.src[m.src].name), slider('Volume', 0, 1, .01, m.vol, v => Math.round(v * 100) + '%', f, e), slider('Começar a música em', 0, Math.max(1, Math.floor(p.src[m.src].dur)), 1, m.start || 0, v => C.fmt(v), g, h), sw('Abaixar quando alguém fala', m.duck, v => edit(() => { m.duck = v; }), 'Só se ouve no vídeo exportado'), el('div', { className: 'row' }, el('button', { onclick: guard(put) }, 'Trocar'), el('button', { onclick: () => { edit(() => { p.music = null; }); musica(); } }, 'Tirar'))], musica);
  }
  const reTela = f => v => { edit(() => f(v)); layout(); seek(t); };
  const PROP = [['orig', 'Original', 'Do primeiro vídeo'], ['16:9', '16:9', 'YouTube'], ['4:3', '4:3', 'TV antiga'], ['2:1', '2:1', 'Panorâmico'], ['9:16', '9:16', 'Reels, Shorts, TikTok'], ['4:5', '4:5', 'Feed do Instagram'], ['1:1', '1:1', 'Quadrado'], ['3:4', '3:4', 'Foto em pé']];
  const itProp = depois => PROP.map(([v, n, d]) => { const [a, b] = v === 'orig' ? [1, 1] : v.split(':').map(Number), k = 18 / Math.max(a, b); return el('button', { className: 'ip', 'aria-pressed': String(p.out.ratio === v), onclick: () => { reTela(v => { p.out.ratio = v; })(v); depois(); } }, el('i', { style: `width:${a * k}px;height:${b * k}px` }), el('span', {}, el('b', {}, n), el('small', {}, d)), p.out.ratio === v && ic('ok')); });
  function formato() { pn('Proporção', [el('div', { className: 'pilha' }, itProp(formato))], formato); }
  function menuProp() { const m = $('#pop'); if (!m.hidden) { m.hidden = true; return; } m.replaceChildren(...itProp(() => { m.hidden = true; })); m.hidden = false; const f = e => { if (m.contains(e.target) || e.target.closest('.prop')) return; m.hidden = true; removeEventListener('pointerdown', f, true); }; addEventListener('pointerdown', f, true); }
  const CHAO = ['#ffffff', '#ffb8b8', '#ffc2dd', '#ffe9b8', '#b9f5b4', '#a9c5ff', '#d9c2ff', '#7f7f7f', '#f25b5b', '#ff5fa2', '#ffa400', '#1fbf1f', '#5b93ff', '#a874ff', '#000000', '#c23030', '#a62a5c', '#8f6100', '#0a7a0a', '#1f4fae', '#6f35b5'];
  function fundo() {
    const f = p.out.fit, cor = p.out.bgc || '#000000', poe = reTela(v => { p.out.bgc = v; p.out.fit = 'preto'; });
    pn('Plano de fundo', [abas([['corta', 'Preencher'], ['borrado', 'Desfoque'], ['preto', 'Cor']], f, v => { reTela(v => { p.out.fit = v; })(v); fundo(); }), f === 'preto' ? el('div', { className: 'pal' }, CHAO.map(c => el('button', { style: 'background:' + c, 'aria-label': 'Cor ' + c, 'aria-pressed': String(cor === c), onclick: () => { poe(c); fundo(); } }))) : '', f === 'preto' ? el('label', { className: 'row' }, el('span', { className: 'g' }, 'Outra cor'), el('input', { type: 'color', value: cor, onchange: e => { poe(e.target.value); fundo(); } })) : '', el('p', { className: 'mu' }, f === 'corta' ? 'A imagem ocupa a tela toda e as bordas são cortadas.' : f === 'borrado' ? 'O próprio vídeo, desfocado, preenche as sobras.' : 'A cor escolhida preenche as sobras.')], fundo, null, true);
  }
  function transicoes() { const V = { seco: 'linear-gradient(90deg,#8fa3b0 50%,#33659a 50%)', preto: 'linear-gradient(90deg,#8fa3b0,#000,#33659a)', branco: 'linear-gradient(90deg,#8fa3b0,#fff,#33659a)' }; pn('Transições', [grade([['seco', 'Direta'], ['preto', 'Escurece'], ['branco', 'Clareia']], p.out.trans, v => { reTela(v => { p.out.trans = v; })(v); transicoes(); }, k => 'background:' + V[k]), el('p', { className: 'mu' }, p.clips.length < 2 ? 'Divida o vídeo ou coloque outro para a passagem aparecer.' : 'Vale para todos os cortes e aparece no vídeo exportado.')], transicoes); }

  /* ---------- silêncios e partes ---------- */
  let sN = -34, sD = .5;
  function silencios() {
    stop(); const res = el('div', {}); const go = guard(async () => {
      res.replaceChildren(el('p', { className: 'mu' }, 'Ouvindo…')); const by = {};
      for (const id of new Set(p.clips.map(c => c.src))) { const s = p.src[id]; if (s.audio && !s.img) { const r = await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-i', s.path, '-vn', '-af', `silencedetect=noise=${sN}dB:d=${sD}`, '-f', 'null', '-'] }); by[id] = C.parseSilence(r.err); } }
      const cuts = C.silenceCuts(p, by, .12), sum = cuts.reduce((a, c) => a + c[1] - c[0], 0);
      res.replaceChildren(cuts.length ? el('button', { className: 'pri', onclick: () => { edit(() => { C.applyCuts(p, cuts); sel = null; }); mob() ? fechaPn() : silencios(); toast(cuts.length + ' pausas tiradas. Dá para desfazer.'); } }, `Tirar ${cuts.length} pausas (${C.fmt(sum, 1)})`) : el('p', {}, 'Nenhuma pausa encontrada. Tente uma sensibilidade maior.'));
    });
    pn('Silêncios', [bloco('Sensibilidade', chips([[-42, 'Baixa'], [-34, 'Média'], [-27, 'Alta']], sN, v => { sN = v; })), bloco('Só pausas maiores que', chips([[.3, '0,3 s'], [.5, '0,5 s'], [.8, '0,8 s'], [1.5, '1,5 s']], sD, v => { sD = v; })), el('button', { onclick: go }, 'Procurar pausas'), res], silencios);
  }
  const partes = () => pn('Partes', [el('p', {}, 'Corta o vídeo em pedaços do mesmo tamanho. Depois, em Exportar, ligue “Um arquivo para cada trecho”.'), chips([[15, '15 s'], [30, '30 s'], [60, '1 min'], [90, '1 min 30'], [180, '3 min']], null, v => { if (T() <= v) return toast('O vídeo já é menor que isso.'); edit(() => { C.chop(p, v); p.out.each = true; }); fecha(); toast('Dividido em ' + p.clips.length + ' partes.'); })], partes);

  /* ---------- legendas ---------- */
  const wo = Object.assign({ model: 'turbo', lang: 'pt', tr: false, prompt: '', onde: 'nuvem' }, LS.get('wo', {}));
  /* o modelo é sempre o Máximo: na nuvem ou, se a pessoa preferir, no aparelho. Ele não traduz bem; aí entra o Preciso */
  const naNuvem = () => wo.onde === 'nuvem', modelo = () => wo.tr ? 'small' : 'turbo';
  function legendas(so) {
    const has = Object.values(p.src).some(s => s.words && s.words.length), c = p.cap, re = f => v => edit(() => f(v));
    if (busy) return pn('Legendas', [el('p', {}, busy.label || 'Trabalhando…'), el('div', { className: 'bar' }, el('i', { style: 'width:' + busy.p * 100 + '%' })), el('p', { className: 'mu' }, 'Você pode fechar e continuar editando.'), el('button', { onclick: () => B.call('cancel', { id: busy.id }) }, 'Cancelar')], legendas);
    const gen = [bloco('Onde ouvir a fala', chips([['nuvem', 'Na nuvem · rápido'], ['aqui', 'Só no aparelho']], wo.onde, v => { wo.onde = v; LS.set('wo', wo); so === true ? legendas(true) : legendas(); }), el('p', { className: 'mu', style: 'margin-top:8px' }, wo.onde === 'nuvem' ? 'Precisão máxima, sem baixar nada. Só o som do vídeo vai para a Cloudflare, que escreve o texto e não guarda o áudio. Para conversas reservadas, escolha “Só no aparelho”.' : 'O som não sai daqui. Baixa um modelo de ' + (B.web ? 'várias centenas de' : '574') + ' MB na primeira vez e demora bem mais.')), bloco('Idioma falado', el('select', { onchange: e => { wo.lang = e.target.value; LS.set('wo', wo); } }, [['pt', 'Português'], ['auto', 'Descobrir sozinho'], ['en', 'Inglês'], ['es', 'Espanhol'], ['fr', 'Francês'], ['it', 'Italiano'], ['de', 'Alemão'], ['ja', 'Japonês']].map(([v, n]) => el('option', { value: v, selected: v === wo.lang }, n)))), (!B.web || naNuvem()) && bloco('Nomes e termos difíceis', el('input', { type: 'text', placeholder: 'Ex.: Lênin, mais-valia, Itaquera', value: wo.prompt, maxLength: 300, onchange: e => { wo.prompt = e.target.value; LS.set('wo', wo); } })), !naNuvem() && sw('Traduzir para inglês', wo.tr, v => { wo.tr = v; LS.set('wo', wo); }), el('button', { className: 'pri', onclick: guard(gerar) }, has ? 'Gerar de novo' : 'Gerar legendas')];
    if (so === true) return pn('Legendas', [gen, el('button', { className: 'ol', onclick: () => legendas() }, 'Voltar')], () => legendas(true));
    const cartao = (i, n, d, f) => el('button', { className: 'cartao', onclick: f }, ic(i), el('b', {}, n), el('span', { className: 'mu' }, d));
    const jeitos = [cartao('leg', 'Legendas automáticas', 'Escreve sozinho o que é dito no vídeo. Grátis.', () => legendas(true)), cartao('texto', 'Legendas manuais', 'Você digita e escolhe o ponto do vídeo.', manual), cartao('sobe', 'Carregar arquivo de legendas', 'Aceita .srt, .vtt, .ass e .lrc.', guard(arquivoLeg))];
    if (!has) return pn('Legendas', jeitos, legendas);
    const [fs, es] = live(v => { c.size = v; });
    /* abre já mostrando uma legenda, com o contorno, para dar para arrastar */
    if (!play && c.on && !(sel && sel.k === 'cap')) { const l = noTempo(t) || capL.find(l => l.s >= t) || capL[0]; if (l) { if (!noTempo(t)) seek(l.s + .05); pickSel({ k: 'cap', id: 'cap' }); } }
    pn('Legendas', [sw('Mostrar legendas', c.on, re(v => { c.on = v; })), el('button', { onclick: linhas }, 'Corrigir o texto e cortar pela fala'), posicao(c, .74), bloco('Estilo', chips(STY, c.style, re(v => { c.style = v; }))), bloco('Fonte', fonte(c.font, re(v => { c.font = v; }))), bloco('Cor do texto', cores(['#ffffff', '#ffd60a', '#111111', '#2ee6a6'], c.color, re(v => { c.color = v; }))), bloco('Cor da palavra falada', cores(['#ffd60a', '#2ee6a6', '#ff6a3d', '#4dc3ff', '#ff5fa8', '#ffffff'], c.hl, re(v => { c.hl = v; }))), slider('Tamanho', .5, 2, .05, c.size, v => Math.round(v * 100) + '%', fs, es), slider('Palavras por linha', 1, 10, 1, c.words, v => String(v), ...live(v => { c.words = v; capL = C.lines(p); })), sw('Tudo em maiúsculas', c.upper, re(v => { c.upper = v; })), el('button', { onclick: guard(async () => { await B.call('saveText', { name: p.name + '.srt', text: C.srt(p) }); toast('Legenda .srt salva em Downloads.'); }) }, 'Salvar arquivo .srt'), el('details', {}, el('summary', { style: 'padding:10px 0' }, 'Gerar, digitar ou carregar outras'), el('div', { style: 'display:flex;flex-direction:column;gap:16px;margin-top:8px' }, jeitos))], legendas);
  }
  function manual() { const ta = el('textarea', { placeholder: 'Escreva o que é dito aqui', maxLength: 300, 'aria-label': 'Texto da legenda' }); pn('Legendas', [ta, el('button', { className: 'pri', onclick: () => { const x = ta.value.trim(); if (!x) return ta.focus(); const e = Math.min(T(), t + Math.max(1, x.split(/\s+/).length * .4)); if (e - t < .2) return toast('O cursor está no fim do vídeo. Volte um pouco.'); edit(() => C.addCues(p, [[t, e, x]])); t = e; seek(t); manual(); } }, 'Colocar em ' + C.fmt(t, 1)), el('p', { className: 'mu' }, 'O cursor avança para você escrever a próxima.'), el('button', { className: 'ol', onclick: legendas }, 'Pronto')], manual); }
  async function arquivoLeg() { const f = await B.call('pick', { accept: B.web ? '.srt,.vtt,.ass,.lrc' : '*/*', multi: false }); if (!f.length) return; const cs = C.parseCues(await B.call('read', { path: f[0].path })); B.call('del', { path: f[0].path }).catch(() => { }); if (!cs.length) throw new Error('Não encontrei legendas nesse arquivo.'); let n = 0; edit(() => { n = C.addCues(p, cs); }); legendas(); toast(n ? cs.length + ' legendas carregadas.' : 'As legendas começam depois do fim deste vídeo.'); }
  /* cada pedaço que volta da nuvem entra na hora, também nos passos de desfazer feitos depois do começo */
  let marco = null, chegou = 0;
  B.on('fala', x => { if (!p || p.id !== x.proj || !p.src[x.src]) return; const poe = w => C.mergeWords(w, [[x.a, x.b]], x.w); chegou += x.w.length; p.src[x.src].words = poe(p.src[x.src].words); const i = undo.indexOf(marco); if (i >= 0) for (const u of undo.slice(i + 1)) u.w[x.src] = poe(u.w[x.src]); draw(); save(); });
  async function gerarNuvem() {
    stop(); const q = p, steps = []; for (const id of new Set(p.clips.filter(c => c.vol > 0).map(c => c.src))) { const s = p.src[id]; if (s.audio && !s.img) for (const [a, b] of C.usedRanges(p, id)) steps.push({ bin: 'nuvem', label: 'Separando a voz', w: b - a, proj: p.id, src: id, path: s.path, a, b, lang: wo.lang, prompt: wo.prompt }); }
    if (!steps.length) throw new Error('Nenhum trecho com som.'); edit(() => { p.cap.on = true; }); marco = undo[undo.length - 1]; chegou = 0; busy = { p: 0 }; draw(); legendas();
    try { await runJob('Legendas: ' + p.name, steps, { k: 'wh' }, j => { busy = j; if (aberto('Legendas')) legendas(); }); busy = null; if (p && q.id === p.id) { if (aberto('Legendas')) legendas(); toast(chegou ? 'Legendas prontas.' : 'Não encontrei fala nesse vídeo.'); } }
    catch (e) {
      busy = null; const m = (e.message.match(/nuvem:(\S+)/) || [])[1]; if (e.message === 'cancelado') { if (aberto('Legendas')) legendas(); return; } if (!m) { if (aberto('Legendas')) legendas(); throw new Error('A legenda não saiu. ' + e.message.slice(-200)); } if (!p || q.id !== p.id) return;
      pn('Legendas', [el('p', {}, { dia: 'O limite grátis de hoje acabou para todo mundo. Ele volta amanhã.', pessoa: 'Você já usou 1 hora de legendas hoje. O limite volta amanhã.', rede: 'Não consegui falar com o servidor. Confira a internet.' }[m] || 'O servidor de legendas falhou agora.'), chegou ? el('p', { className: 'mu' }, 'O que já ficou pronto continua no vídeo.') : null, el('button', { className: 'pri', onclick: guard(gerar) }, 'Tentar de novo'), el('button', { onclick: guard(() => gerar(true)) }, 'Fazer no aparelho'), el('p', { className: 'mu' }, 'No aparelho baixa um modelo grande na primeira vez e demora bem mais.')], legendas);
    } finally { busy = null; marco = null; draw(); }
  }
  async function gerar(aqui) {
    if (naNuvem() && aqui !== true) return gerarNuvem();
    stop(); const steps = [], todo = [], dir = B.info.tmp + '/w' + C.uid(), q = p; let n = 0;
    steps.push({ bin: 'modelo', model: modelo(), label: 'Baixando o modelo', w: 1 });
    for (const id of new Set(p.clips.filter(c => c.vol > 0).map(c => c.src))) { const s = p.src[id]; if (!s.audio || s.img) continue; const rs = C.usedRanges(p, id); for (const [a, b] of rs.flatMap(([a, b]) => { const n = Math.ceil((b - a) / 600), d = (b - a) / n; return Array.from({ length: n }, (_, i) => [a + i * d, a + (i + 1) * d]); })) { const f = dir + '/' + n++; steps.push({ bin: 'ff', label: 'Separando a voz', w: (b - a) * .02, dur: b - a, args: ['-hide_banner', '-nostdin', '-y', '-ss', String(a), '-t', String(b - a), '-i', s.path, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', f + '.wav'] }, { bin: 'wh', label: 'Ouvindo a fala', w: b - a, dur: b - a, model: modelo(), lang: wo.lang, translate: wo.tr, prompt: wo.prompt, wav: f + '.wav', out: f }); todo.push([id, a, b, f + '.json']); } }
    if (!todo.length) throw new Error('Nenhum trecho com som.');
    steps[0].w = todo.reduce((a, x) => a + x[2] - x[1], 0) * .4; busy = { p: 0 }; draw(); legendas();
    try {
      await B.call('mkdir', { path: dir }); await runJob('Legendas: ' + p.name, steps, { k: 'wh' }, j => { busy = j; if (aberto('Legendas')) legendas(); });
      const got = []; for (const [id, a, b, f] of todo) { const r = await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-i', f.replace('.json', '.wav'), '-af', 'silencedetect=noise=-36dB:d=0.35', '-f', 'null', '-'] }); got.push([id, a, b, C.snapWords(C.parseWhisper(JSON.parse(await B.call('read', { path: f })), a, B.web), C.parseSilence(r.err).filter(x => x[1] < Infinity), a, B.web)]); }
      busy = null; if (q.id !== p.id) return; let k = 0;
      edit(() => { const by = {}; got.forEach(([id, a, b, w]) => { (by[id] = by[id] || { r: [], w: [] }).r.push([a, b]); by[id].w.push(...w); k += w.length; }); for (const id in by) p.src[id].words = C.mergeWords(p.src[id].words, by[id].r, by[id].w); p.cap.on = true; });
      if (aberto('Legendas')) legendas(); toast(k ? 'Legendas prontas.' : 'Não encontrei fala nesse vídeo.');
    } catch (e) { busy = null; if (aberto('Legendas')) legendas(); if (e.message !== 'cancelado') throw new Error('A legenda não saiu. ' + e.message.slice(-200).replace('Use um modelo menor.', 'Use “Na nuvem”.')); } finally { busy = null; draw(); B.call('del', { path: dir }).catch(() => { }); }
  }
  let verN = 150;
  function linhas(foco) {
    const L = capL.length ? capL : C.lines(p); if (!L.length) return pn('Transcrição', [el('p', {}, 'Aqui aparece tudo o que é dito. Dá para corrigir as palavras e cortar o vídeo apagando a frase.'), el('button', { className: 'pri', onclick: legendas }, 'Criar legendas')], linhas);
    const k = foco && foco.s != null ? L.findIndex(l => l.s === foco.s) : -1; if (k >= verN) verN = k + 50;
    pn('Transcrição', [el('p', { className: 'mu' }, 'Toque no tempo para ouvir. A tesoura tira a frase do vídeo.'), ...L.slice(0, verN).map((l, i) => el('div', { className: 'ln' + (i === k ? ' foco' : '') }, el('button', { className: 'tm', onclick: () => { seek(l.s + .01); start(); } }, C.fmt(l.s, 1)), el('input', { type: 'text', value: l.w.map(w => w.t).join(' '), 'aria-label': 'Frase em ' + C.fmt(l.s, 1), onchange: e => { edit(() => C.editLine(p, l, e.target.value)); linhas(); } }), el('button', { 'aria-label': 'Tirar esta frase do vídeo', onclick: () => { edit(() => C.removeRange(p, Math.max(0, l.w[0].s - .03), l.w[l.w.length - 1].e + .03)); linhas(); } }, ic('tesoura')))), L.length > verN && el('button', { onclick: () => { verN += 300; linhas(); } }, 'Mostrar mais'), el('button', { className: 'ol', onclick: legendas }, 'Estilo das legendas')], () => linhas());
    const f = $('#pn .foco'); if (f) f.scrollIntoView({ block: 'center' });
  }

  /* ---------- miniaturas e conversão para a prévia ---------- */
  /* no navegador o próprio vídeo dá os quadros: rápido até em arquivo de horas */
  async function tira(s, N, w) {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; const ev = n => new Promise((ok, no) => { const c = setTimeout(() => no(new Error('tempo')), 6000); v['on' + n] = () => { clearTimeout(c); ok(); }; v.onerror = () => { clearTimeout(c); no(new Error('formato')); }; });
    try { const g = el('canvas', { width: w * COL, height: 62 * N / COL }), x = g.getContext('2d'), a = ev('loadeddata'); v.src = s._u; await a; for (let i = 0; i < N; i++) { const b = ev('seeked'); v.currentTime = Math.min(s.dur - .05, (i + .5) * s.dur / N); await b; x.drawImage(v, i % COL * w, Math.floor(i / COL) * 62, w, 62); } return URL.createObjectURL(await new Promise(ok => g.toBlob(ok, 'image/jpeg', .7))); } finally { v.removeAttribute('src'); v.load(); }
  }
  async function thumbs(id) {
    const s = p.src[id], q = p; if (s.img || s._th || thumbsOn.has(s.path)) return; thumbsOn.add(s.path);
    try {
      const N = C.clamp(Math.ceil(s.dur / 15) * COL, COL, B.web ? 40 : 120), f = B.info.tmp + '/th-' + id, w = C.clamp(Math.round(62 * s.w / s.h), 30, 120);
      s._n = N; const pronto = () => { const x = p && p.src[id]; if (!x) return; x._th = s._th; x._wv = s._wv; x._n = N; ver(); if (aberto('Mídia')) midia(); };
      if (s.video) { if (B.web) s._th = await tira(s, N, w).catch(() => null); if (!s._th && (!B.web || s.dur < 300)) { await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-y', ...(s.dur > 60 ? ['-skip_frame', 'nokey'] : []), '-i', s.path, '-an', '-vf', `fps=${(N / s.dur).toFixed(5)}:round=up,scale=${w}:62,tile=${COL}x${N / COL}`, '-frames:v', '1', '-q:v', '5', f + '.jpg'] }); s._th = await B.call('url', { path: f + '.jpg', gen: true }); } pronto(); }
      if (s.audio && (!B.web || s.dur < 900)) { await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-y', '-i', s.path, '-filter_complex', `[0:a:0]aformat=channel_layouts=mono,showwavespic=s=${Math.round(C.clamp(s.dur * 20, 1600, 6000))}x60:colors=#7fe0d8`, '-frames:v', '1', f + '.png'] }); s._wv = await B.call('url', { path: f + '.png', gen: true }); pronto(); }
    } catch (e) { } finally { thumbsOn.delete(s.path); }
  }
  /* imagem do projeto na página inicial */
  async function capa(q) {
    if (q.thumb || !q.clips.length) return; const c = q.clips[0], s = q.src[c.src], f = s.path + '.capa.jpg';
    try {
      if (s.img && !B.web) q.thumb = s.path;
      else { if (!s.img) await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-y', '-ss', String(c.a + Math.min(1, (c.b - c.a) / 2)), '-i', s.path, '-an', '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '5', f] });
        if (B.web) { const i = new Image(); i.src = s.img ? s._u : await B.call('url', { path: f }); await i.decode(); const k = 480 / i.naturalWidth, g = el('canvas', { width: 480, height: Math.round(i.naturalHeight * k) }); g.getContext('2d').drawImage(i, 0, 0, g.width, g.height); q.thumb = g.toDataURL('image/jpeg', .7); } else q.thumb = f; }
      if (p.id === q.id) { p.thumb = q.thumb; ed.hidden ? await B.call('saveProject', clean()).then(renderProjects) : save(); }
    } catch (e) { }
  }
  const px = new Set();
  /* o chip às vezes recusa um vídeo bom (ocupado por outro app, por exemplo): tenta abrir de novo antes de converter */
  async function proxy(id, l) {
    const s = p.src[id], q = p; if (!s || s.img || !s._u || l.u !== s._u) return; const m = l.v.error && (l.v.error.message || 'erro ' + l.v.error.code) || '', er = (m.match(/[A-Z][A-Z_]{7,}/) || [m.slice(0, 40)])[0], ja = Date.now();
    /* só conta falhas seguidas: um engasgo isolado no meio da edição não é motivo para converter */
    if (ja - (s._fq || 0) > 15000) s._f = 0; s._fq = ja;
    if (!(s._f > 2)) { s._f = (s._f || 0) + 1; await new Promise(ok => setTimeout(ok, 400 * s._f)); if (p === q && l.src === id) { l.src = null; seek(t); } return; }
    if (px.has(id)) return; px.add(id); const av = el('div', { className: 'previa', role: 'status' }), diz = n => { av.textContent = 'Preparando prévia: ' + n + '%' + (er ? ' · ' + er : ''); }; diz(0); $('#stage').append(av); toast('O vídeo parou de tocar. O app está fazendo uma cópia leve só para a edição. Isso acontece uma vez por vídeo.', 6000);
    try {
      const f = s.path + '.previa.mp4';
      await runJob('Prévia', [{ bin: 'ff', label: 'Preparando a prévia', dur: s.dur, w: 1, args: ['-hide_banner', '-nostdin', '-y', '-skip_loop_filter', 'nokey', '-i', s.path, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)',format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-g', '30', '-c:a', 'aac', f] }], null, j => j.state === 'run' && p === q && diz(Math.floor(j.p * 100)));
      const u = await B.call('url', { path: f, gen: true }); s.previa = f; if (p !== q) return; (p.src[id] || s)._u = u; (p.src[id] || s).previa = f; save(); seek(t); toast('Prévia pronta. A exportação usa o vídeo original.');
    } catch (e) { toast('Sem prévia para este vídeo, mas dá para exportar. ' + er, 8000); } finally { av.remove(); }
  }

  /* ---------- exportar ---------- */
  function exportar() {
    stop(); if (!p.clips.length) return toast('Não há nada na linha do tempo.'); const o = p.out, set = k => v => { o[k] = v; save(); };
    sheet('Exportar', [bloco('Qualidade', chips([[540, '540p'], [720, '720p'], [1080, '1080p']], o.res, set('res')), B.web && el('p', { className: 'mu', style: 'margin-top:8px' }, 'No navegador a exportação é bem mais lenta que no aplicativo. 720p costuma bastar.')), bloco('Quadros por segundo', chips([[24, '24'], [30, '30'], [60, '60']], o.fps, set('fps'))), sw('Igualar o volume da voz', o.norm, set('norm')), sw('Diminuir o ruído de fundo', o.denoise, set('denoise')), p.clips.length > 1 && sw('Um arquivo para cada trecho', !!o.each, set('each'), p.clips.length + ' trechos'), !B.web && sw('Usar o chip de vídeo', o.hw, set('hw'), 'Mais rápido. Se falhar, o app refaz do modo normal.'), el('button', { className: 'pri', onclick: guard(render) }, 'Exportar vídeo')]);
  }
  async function render() {
    const base = B.info.tmp + '/r' + C.uid(), n = p.out.each && p.clips.length > 1 ? p.clips.length : 1, steps = [], nome = p.name.replace(/[\\/:*?"<>|\n]+/g, ' ').trim() || 'corte', mk = [];
    for (let i = 0; i < n; i++) { const q = n > 1 ? C.only(p, i) : p, dir = base + '/' + i, build = q2 => C.render(q2, { dir, fonts: B.info.fonts }, dir + '/final.mp4'), r = build(q); mk.push(dir); for (const f in r.files) steps.push({ bin: 'arq', path: f, text: r.files[f], w: 0 }); if (q.out.hw) { const q2 = JSON.parse(JSON.stringify(q)); q2.out.hw = false; const s2 = build(q2).steps; r.steps.forEach((s, k) => { if (s.alt) s.alt = s2[k].args; }); } steps.push(...r.steps, { bin: 'save', from: dir + '/final.mp4', kind: 'video', name: nome + (n > 1 ? ' ' + String(i + 1).padStart(String(n).length, '0') : '') + '.mp4', label: 'Salvando', w: 1, limpa: true }); }
    let id; const lab = el('p', {}, 'Preparando…'), bar = el('i'), pct = el('b', {}); let shown = true;
    const box = el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, el('div', { className: 'row' }, el('div', { className: 'g' }, lab), pct), el('div', { className: 'bar' }, bar), el('p', { className: 'mu' }, B.web ? 'Deixe esta aba aberta até terminar.' : 'Pode sair do app. O aviso fica na barra de notificações.'), el('button', { onclick: () => id && B.call('cancel', { id }) }, 'Cancelar'));
    sheet('Exportando', box, false, () => { shown = false; });
    try {
      for (const d of mk) await B.call('mkdir', { path: d });
      const j = await runJob(p.name, steps, { k: 'r' }, j => { id = j.id; lab.textContent = j.label || ''; bar.style.width = j.p * 100 + '%'; pct.textContent = Math.floor(j.p * 100) + '%'; });
      const f = (j.files || [])[0], msg = j.files && j.files.length > 1 ? j.files.length + ' vídeos salvos.' : 'Vídeo salvo.';
      if (shown) sheet('Pronto', [el('p', {}, msg + (B.web ? ' Procure na pasta de downloads do navegador.' : ' Procure na Galeria, em “Corta Tudo”.')), f && el('p', { className: 'mu' }, mb(f.size)), !B.web && f && el('div', { className: 'row' }, el('button', { onclick: () => B.call('open', f) }, 'Abrir'), el('button', { className: 'pri', style: 'width:auto', onclick: () => B.call('share', f) }, 'Compartilhar'))]); else toast(msg);
    } catch (e) { if (e.message === 'cancelado') { closeSheet(); toast('Exportação cancelada.'); } else sheet('Não exportou', [el('p', {}, 'O vídeo não ficou pronto. O projeto continua salvo.'), el('p', { className: 'mu', style: 'overflow-wrap:anywhere;user-select:text;-webkit-user-select:text' }, e.message.slice(-500))]); }
    finally { B.call('del', { path: base }).catch(() => { }); }
  }
  addEventListener('keydown', e => { if (ed.hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === ' ') { e.preventDefault(); play ? stop() : start(); } else if (k === 's' && !e.ctrlKey) dividir(); else if (k === 'q') corta(false)(); else if (k === 'w' && !e.ctrlKey) corta(true)(); else if (k === 'escape') { if (sel) pickSel(null); else fecha1('d') || fecha1('e'); } else if ((k === 'delete' || k === 'backspace') && sel) apagar(); else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } else if (k === 'arrowleft') seek(t - (e.shiftKey ? 1 : .1)); else if (k === 'arrowright') seek(t + (e.shiftKey ? 1 : .1)); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !ed.hidden) { stop(); save(true); } });
  /* um erro inesperado não pode custar o trabalho: guarda na hora */
  const guarda = () => { if (p && !ed.hidden) save(true); }; addEventListener('error', guarda); addEventListener('unhandledrejection', guarda); addEventListener('pagehide', guarda);
  window.__ed = { get p() { return p; }, get t() { return t; }, seek, edit };
})();
window.ctOk = true; /* o app só mantém uma atualização que chega até aqui */
