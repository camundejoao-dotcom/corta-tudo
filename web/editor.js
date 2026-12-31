'use strict';
(() => {
  let p, t = 0, Z = 40, sel = null, play = false, undo = [], redo = [], fr = {}, lastTick = 0, saveT, lay = [], ovl, mus, bg, sc, inn, busy = null, scrolling = 0, thumbsOn = new Set();
  const ed = $('#ed'), T = () => C.total(p), img = s => p.src[s];
  const MODELS = [['tiny', 'Rápido', 32], ['base', 'Equilibrado', 60], ['small', 'Preciso', 190], ['turbo', 'Máximo', 574]];
  const STY = [['destaque', 'Destaque'], ['uma', 'Uma por vez'], ['revela', 'Aparecendo'], ['fundo', 'Com fundo'], ['classica', 'Clássica']];

  window.openEditor = async q => {
    p = q; t = 0; sel = null; undo = []; redo = []; play = false; pausePrev(); $('#home').hidden = true; ed.hidden = false; build();
    for (const id in p.src) { try { p.src[id]._u = await B.call('url', { path: p.src[id].path }); } catch (e) { toast('O arquivo “' + p.src[id].name + '” não está mais no aparelho.', 6000); } }
    layout(); draw(); seek(0); await Promise.all(Object.keys(p.src).map(thumbs)); capa(q);
  };
  window.leaveEditor = () => { if (ed.hidden) return; stop(); closeSheet(); save(true); [...lay, ovl].forEach(l => { l.v.removeAttribute('src'); l.v.load(); }); mus.pause(); ed.hidden = true; $('#home').hidden = false; tab('Editar'); };
  const clean = () => JSON.parse(JSON.stringify(p, (k, v) => k[0] === '_' ? undefined : v));
  function save(now) { clearTimeout(saveT); const f = () => { p.at = Date.now(); B.call('saveProject', clean()).catch(e => toast('Não salvou: ' + e.message)); }; now ? f() : saveT = setTimeout(f, 800); }
  function snap() { undo.push(JSON.stringify(clean())); if (undo.length > 30) undo.shift(); redo = []; }
  function restore(s) { const u = {}; for (const k in p.src) u[k] = p.src[k]; const th = p.thumb; p = JSON.parse(s); p.thumb = th; for (const k in p.src) if (u[k]) { p.src[k]._u = u[k]._u; p.src[k]._th = u[k]._th; p.src[k]._wv = u[k]._wv; } sel = null; closeSheet(); layout(); after(); }
  function edit(f) { snap(); f(p); after(); }
  function after() { t = Math.min(t, T()); save(); draw(); seek(t); }
  const back = (a, b) => { if (!a.length) return; stop(); b.push(JSON.stringify(clean())); restore(a.pop()); };

  /* ---------- montagem da tela ---------- */
  let bPlay, tm, tb, name, bU, bR;
  function build() {
    const mk = () => ({ v: el('video', { playsInline: true, preload: 'auto', muted: false }), i: el('img', { alt: '', hidden: true }), src: null });
    lay = [mk(), mk()]; ovl = mk(); ovl.v.muted = true; mus = new Audio(); mus.loop = true; bg = el('canvas', { width: 54, height: 96, hidden: true });
    fr = { d: el('div', { id: 'fr' }, bg, ...[...lay, ovl].flatMap(l => [l.v, l.i])), tx: [] };
    [...lay, ovl].forEach(l => { l.v.onerror = () => l.src && proxy(l.src); l.v.onseeked = l.v.onloadeddata = () => { if (!play) paint(); }; });
    ed.replaceChildren(
      el('div', { className: 'h' }, el('button', { className: 'ic', 'aria-label': 'Voltar', onclick: leaveEditor }, ic('volta')), name = el('button', { className: 'g el', onclick: rename }, p.name), bU = el('button', { className: 'ic', 'aria-label': 'Desfazer', onclick: () => back(undo, redo) }, ic('desf')), bR = el('button', { className: 'ic', 'aria-label': 'Refazer', onclick: () => back(redo, undo) }, ic('ref')), el('button', { className: 'go', onclick: exportar }, 'Exportar')),
      el('div', { id: 'stage' }, fr.d),
      el('div', { id: 'ctl' }, bPlay = el('button', { 'aria-label': 'Tocar', onclick: () => play ? stop() : start() }, ic('play')), tm = el('span', { className: 'tm' }), el('button', { 'aria-label': 'Dividir aqui', onclick: () => edit(() => { C.split(p, t); }) }, ic('dividir')), el('button', { 'aria-label': 'Afastar', onclick: () => zoom(Z / 1.6) }, ic('menos')), el('button', { 'aria-label': 'Aproximar', onclick: () => zoom(Z * 1.6) }, ic('mais'))),
      el('div', { id: 'tl' }, sc = el('div', { id: 'sc' }, inn = el('div', { id: 'in' }))), tb = el('div', { id: 'tb' }));
    sc.onscroll = () => { if (play || performance.now() < scrolling) return; t = C.clamp(sc.scrollLeft / Z, 0, T()); seek(t, true); };
    sc.onpointerdown = () => { scrolling = 0; if (play) stop(); };
    inn.onclick = e => { if (e.target === inn) pickSel(null); };
    fr.d.onclick = () => play ? stop() : start(); framing();
    new ResizeObserver(() => { if (!ed.hidden) { layout(); draw(); seek(t); } }).observe($('#stage'));
    Z = C.clamp((innerWidth * 0.8) / Math.max(1, T()), 4, 60);
  }
  const rename = () => { const i = el('input', { type: 'text', value: p.name, maxLength: 60 }); sheet('Nome do corte', [i], false, () => { p.name = i.value.trim() || p.name; name.textContent = p.name; save(); }); i.focus(); };
  function zoom(z) { Z = C.clamp(z, 2, 240); draw(); }
  function pickSel(s) { sel = s; draw(); }

  /* ---------- prévia ---------- */
  let FW = 0, FH = 0;
  function layout() { const s = $('#stage').getBoundingClientRect(), r = C.ratioOf(p), w = Math.min(s.width - 24, s.height * r); FW = Math.max(40, w); FH = FW / r; fr.d.style.width = FW + 'px'; fr.d.style.height = FH + 'px'; }
  /* mesma conta do FFmpeg, em pixels da tela */
  function place(l, s, o, W, H, top, mode) {
    const e = s.img ? l.i : l.v, z = o.zoom || 1, x = o.x == null ? .5 : o.x, y = o.y == null ? .5 : o.y, k = (mode === 'corta' ? Math.max : Math.min)(W * z / (s.w || 16), H * z / (s.h || 9)), w = (s.w || 16) * k, h = (s.h || 9) * k;
    const lx = w > W ? (W - w) * x : (W - w) / 2, ly = h > H ? (H - h) * y : (H - h) / 2;
    e.style.cssText = `width:${w}px;height:${h}px;left:${lx}px;top:${ly + top}px;clip-path:inset(${Math.max(0, -ly)}px ${Math.max(0, w - W + lx)}px ${Math.max(0, h - H + ly)}px ${Math.max(0, -lx)}px)`;
  }
  function load(l, id) { if (l.src === id && l.u === p.src[id]._u) return; const s = p.src[id]; l.src = id; l.u = s._u; if (!s._u) return; if (s.img) { l.i.src = s._u; l.v.removeAttribute('src'); } else { l.v.src = s._u; } }
  const show = (l, on) => { const s = l.src && p.src[l.src]; l.v.hidden = !on || !s || s.img; l.i.hidden = !on || !s || !s.img; if (!on) l.v.pause(); };
  let cur = 0, curClip = null;
  function setVid(l, at, rate, vol) { const v = l.v; if (Math.abs(v.currentTime - at) > (play ? 0.25 : 0.02)) try { v.currentTime = at; } catch (e) { } v.playbackRate = rate; if (v.preservesPitch != null) v.preservesPitch = true; v.volume = Math.min(1, vol); v.muted = !vol; }
  const overAt = x => p.over.filter(o => x >= o.t && x < o.t + o.d).pop();
  function seek(x, fromScroll) {
    t = C.clamp(x, 0, T()); const h = C.at(p, t); if (!h) { [...lay, ovl].forEach(l => show(l, false)); hud(); return; }
    const other = lay[1 - cur]; if (curClip !== h.clip.id && other.next === h.clip.id) cur = 1 - cur;
    curClip = h.clip.id; const l = lay[cur]; load(l, h.clip.src); show(l, true); show(lay[1 - cur], false);
    setVid(l, h.s, h.clip.speed, h.clip.vol); if (play && !img(h.clip.src).img) l.v.play().catch(() => { });
    preload(h.i + 1); over(); paint(); if (!fromScroll) follow(); hud(); music(true);
  }
  function preload(i) { const c = p.clips[i], l = lay[1 - cur]; if (!c) { l.next = null; return; } l.next = c.id; load(l, c.src); if (!p.src[c.src].img) setVidIdle(l, c.a); }
  const setVidIdle = (l, a) => { l.v.pause(); if (Math.abs(l.v.currentTime - a) > .02) try { l.v.currentTime = a; } catch (e) { } };
  function over() {
    const o = overAt(t), h = C.at(p, t), s = p.src[h.clip.src], m = o && (o.mode || 'cheia');
    if (o) { load(ovl, o.src); show(ovl, true); const os = p.src[o.src]; if (!os.img) { setVid(ovl, (o.a || 0) + t - o.t, 1, 0); play ? ovl.v.play().catch(() => { }) : ovl.v.pause(); }
      if (m === 'cheia') place(ovl, os, o, FW, FH, 0, p.out.fit); else if (m === 'dividida') place(ovl, os, {}, FW, FH / 2, 0, 'corta'); else { const w = FW * .38; (os.img ? ovl.i : ovl.v).style.cssText = `width:${w}px;height:${w * os.h / os.w}px;right:${FW * .04}px;top:${FH * .07}px`; } }
    else show(ovl, false);
    if (m === 'dividida') place(lay[cur], s, h.clip, FW, FH / 2, FH / 2, 'corta'); else place(lay[cur], s, h.clip, FW, FH, 0, p.out.fit);
    lay[cur].v.style.visibility = lay[cur].i.style.visibility = m === 'cheia' ? 'hidden' : '';
  }
  let capL = [];
  function paint() {
    const o = overAt(t), l = o && (o.mode || 'cheia') === 'cheia' ? ovl : lay[cur], s = l.src && p.src[l.src]; bg.hidden = p.out.fit !== 'borrado' || !s;
    if (!bg.hidden) { const g = bg.getContext('2d'), e = s.img ? l.i : l.v, k = Math.max(54 / s.w, 96 / s.h); try { g.drawImage(e, (54 - s.w * k) / 2, (96 - s.h * k) / 2, s.w * k, s.h * k); } catch (e) { } }
    const out = [], up = x => p.cap.upper ? x.toLocaleUpperCase('pt-BR') : x, F = C.FONTS;
    const st = (px, c, b) => `font-size:${px}px;color:${c};` + (b ? `` : `-webkit-text-stroke:${px * .18}px #000;paint-order:stroke fill;`);
    if (p.cap.on) { const c = capL.find(l => t >= l.s && t < l.e); if (c) { let k = 0; c.w.forEach((w, i) => { if (t >= w.s) k = i; }); const S = p.cap.style, px = C.capPx(p, FH, FW), hi = S !== 'classica' && S !== 'fundo';
      out.push(el('div', { className: 'tx', style: `top:${p.cap.y * 100}%;font-family:${p.cap.font};${st(px, p.cap.color, S === 'fundo')}` }, el('i', { style: S === 'fundo' ? 'background:#000;padding:.15em .25em' : '' }, c.w.map((w, i) => S === 'uma' && i !== k ? '' : el('span', { style: (hi && i === k ? 'color:' + p.cap.hl : '') + (S === 'revela' && i > k ? ';opacity:0' : '') }, up(w.t) + (i < c.w.length - 1 && S !== 'uma' ? ' ' : '')))))); } }
    for (const o of p.texts) if (t >= o.t && t < o.t + o.d) out.push(el('div', { className: 'tx', style: `top:${o.y * 100}%;white-space:pre-line;font-family:${o.font || 'Montserrat'};${st(C.txtPx(o, FH, FW), o.color || (o.box ? '#111111' : '#ffffff'), o.box)}` }, el('i', { style: o.box ? `background:${o.bg || '#fff'};padding:.18em .3em` : '' }, o.text)));
    fr.tx.forEach(e => e.remove()); fr.tx = out; fr.d.append(...out);
  }
  function music(jump) { const m = p.music, s = m && p.src[m.src]; if (!s || !s._u) { mus.pause(); return; } if (mus._u !== s._u) { mus.src = mus._u = s._u; } mus.volume = Math.min(1, m.vol); if (jump) try { mus.currentTime = ((m.start || 0) + t) % (s.dur || 1e9); } catch (e) { } play ? mus.play().catch(() => { }) : mus.pause(); }
  const follow = () => { scrolling = performance.now() + 120; sc.scrollLeft = t * Z; };
  const hud = () => { tm.textContent = C.fmt(t, 1) + ' / ' + C.fmt(T(), 1); };
  function start() { if (!p.clips.length) return; if (t > T() - .05) t = 0; play = true; bPlay.replaceChildren(ic('pausa')); bPlay.setAttribute('aria-label', 'Pausar'); seek(t); lastTick = performance.now(); requestAnimationFrame(tick); }
  function stop() { if (!play) return; play = false; bPlay.replaceChildren(ic('play')); bPlay.setAttribute('aria-label', 'Tocar'); [...lay, ovl].forEach(l => l.v.pause()); mus.pause(); seek(t); }
  function tick(now) {
    if (!play) return; const h = C.at(p, t), l = lay[cur], s = p.src[h.clip.src], dt = Math.min(.25, (now - lastTick) / 1000); lastTick = now;
    if (s.img || !s._u) t += dt; else if (l.v.readyState > 1 && !l.v.seeking) t = Math.max(t, h.T + (l.v.currentTime - h.clip.a) / h.clip.speed);
    const end = h.T + C.len(h.clip), stuck = l.v.ended && !s.img;
    if (t >= end - .015 || stuck) { if (h.i === p.clips.length - 1) { t = T(); stop(); return; } t = end + .001; seek(t); }
    else { const o = overAt(t); if ((o && o.id) !== over._id) { over._id = o && o.id; over(); } paint(); follow(); hud(); }
    requestAnimationFrame(tick);
  }
  /* arrastar na prévia muda o enquadramento do clipe selecionado */
  function framing() { let g = null; fr.d.onpointerdown = e => { if (!sel || sel.k !== 'clip') return; const c = p.clips.find(c => c.id === sel.id); if (!c) return; g = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, c, m: false }; fr.d.setPointerCapture(e.pointerId); }; fr.d.onpointermove = e => { if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.m && Math.hypot(dx, dy) < 6) return; if (!g.m) { snap(); g.m = true; } const s = p.src[g.c.src], k = (p.out.fit === 'corta' ? Math.max : Math.min)(FW * g.c.zoom / s.w, FH * g.c.zoom / s.h), ex = s.w * k - FW, ey = s.h * k - FH; if (ex > 1) g.c.x = C.clamp(g.cx - dx / ex, 0, 1); if (ey > 1) g.c.y = C.clamp(g.cy - dy / ey, 0, 1); over(); }; fr.d.onpointerup = fr.d.onpointercancel = () => { if (g && g.m) { save(); fr.d.addEventListener('click', e => e.stopImmediatePropagation(), { once: true, capture: true }); } g = null; }; }

  /* ---------- linha do tempo ---------- */
  function draw() {
    if (!p) return; capL = C.lines(p); bU.disabled = !undo.length; bR.disabled = !redo.length;
    const pad = sc.clientWidth / 2, X = x => pad + x * Z, out = [], S = C.starts(p), tot = T(), stepT = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => s * Z > 56) || 1200;
    inn.style.width = pad * 2 + tot * Z + 'px';
    for (let x = 0; x <= tot; x += stepT) out.push(el('span', { className: 'ru', style: `left:${X(x)}px` }, C.fmt(x, stepT < 1)));
    p.clips.forEach((c, i) => {
      const s = p.src[c.src], L = C.len(c), w = Math.max(3, L * Z - 1), full = s.img ? w : s.dur / c.speed * Z, off = s.img ? 0 : c.a / c.speed * Z, on = sel && sel.id === c.id;
      const bgx = u => u ? `background:url("${u}") -${off}px 0/${full}px 100% no-repeat` : '';
      out.push(el('div', { className: 'cl' + (on ? ' sel' : ''), style: `left:${X(S[i])}px;width:${w}px`, onclick: () => pickSel(on ? null : { k: 'clip', id: c.id }) }, el('div', { className: 'th', style: s.img ? (s._u ? `background:url("${s._u}") 0/auto 100%` : '') : bgx(s._th) }), el('div', { className: 'wv', style: bgx(s._wv) }), w > 40 && el('small', {}, [C.fmt(L, 1), c.speed !== 1 && c.speed + 'x', !c.vol && 'mudo'].filter(Boolean).join(' · '))));
      if (on) out.push(hd('clip', c, X(S[i]) - 24, 0), hd('clip', c, X(S[i] + L) - 2, 1));
    });
    const bar = (o, k, cls, tx) => { const on = sel && sel.id === o.id, b = el('div', { className: 'ovb ' + cls + (on ? ' sel' : ''), style: `left:${X(o.t)}px;width:${Math.max(14, o.d * Z)}px`, onclick: () => { if (b._m) { b._m = 0; return; } pickSel(on ? null : { k, id: o.id }); } }, tx); if (on) { b.style.touchAction = 'none'; drag(b, d => { o.t = C.clamp(b._o + d, 0, Math.max(0, tot - .1)); }, () => { b._o = o.t; }); out.push(hd(k, o, X(o.t) - 24, 0, cls), hd(k, o, X(o.t + o.d) - 2, 1, cls)); } out.push(b); };
    p.over.forEach(o => bar(o, 'over', 'o1', p.src[o.src].name)); p.texts.forEach(o => bar(o, 'text', 'o2', o.text));
    if (p.cap.on) capL.forEach(l => { const w = (l.e - l.s) * Z - 1; if (w > 6) out.push(el('div', { className: 'cp', style: `left:${X(l.s)}px;width:${w}px`, onclick: () => { seek(l.s + .01); legendas(); } }, l.w.map(w => w.t).join(' '))); });
    inn.replaceChildren(...out); follow(); bar2(); hud();
  }
  function drag(e, mv, begin) { e.onpointerdown = d => { d.stopPropagation(); d.preventDefault(); stop(); e.setPointerCapture(d.pointerId); const x0 = d.clientX; let m = false; begin && begin(); e.onpointermove = v => { const dx = v.clientX - x0; if (!m && Math.abs(dx) < 4) return; if (!m) { snap(); m = true; e._m = 1; } mv(dx / Z); if (e.classList.contains('ovb')) e.style.transform = `translateX(${dx}px)`; }; e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; if (m) after(); }; }; }
  function hd(k, o, x, end, cls) {
    const h = el('div', { className: 'hd ' + (cls || ''), role: 'slider', 'aria-label': end ? 'Fim' : 'Início', style: `left:${x}px` }); let v0, base;
    drag(h, d => {
      h.style.transform = `translateX(${d * Z}px)`;
      if (k === 'clip') { const b = JSON.parse(base), i = b.clips.findIndex(c => c.id === o.id), c = b.clips[i]; C.setTrim(b, i, end ? null : c.a + d * c.speed, end ? c.b + d * c.speed : null); p.clips = b.clips; p.over = b.over; p.texts = b.texts; const n = p.clips[i], S = C.starts(p)[i], l = lay[cur]; tm.textContent = C.fmt(C.len(n), 1); if (l.src === n.src && !p.src[n.src].img) { const q = end ? n.b - .04 : n.a; if (!l.v.seeking) l.v.currentTime = q; } t = end ? S + C.len(n) - .02 : S; }
      else { const s = p.src[o.src]; if (end) o.d = C.clamp(v0.d + d, .3, s && !s.img ? s.dur - (o.a || 0) : 600); else { let q = C.clamp(d, -v0.t, v0.d - .3); if (s && !s.img) { q = Math.max(q, -(v0.a || 0)); o.a = (v0.a || 0) + q; } o.t = v0.t + q; o.d = v0.d - q; } }
    }, () => { v0 = Object.assign({}, o); base = JSON.stringify(clean()); });
    return h;
  }

  /* ---------- barra de ferramentas ---------- */
  const tool = (i, n, f, on) => el('button', { onclick: f, className: on ? 'on' : '' }, ic(i), n);
  const selClip = () => sel && sel.k === 'clip' ? p.clips.findIndex(c => c.id === sel.id) : -1;
  function bar2() {
    const i = selClip(), o = sel && sel.k !== 'clip' && (p.over.find(o => o.id === sel.id) || p.texts.find(o => o.id === sel.id)); let b;
    if (i >= 0) { const c = p.clips[i]; b = [tool('dividir', 'Dividir', () => edit(() => { C.split(p, t); })), tool('lixo', 'Apagar', () => edit(() => { const x = C.starts(p)[i]; C.removeClip(p, i); sel = null; t = x; })), tool('vel', 'Velocidade', () => vel(c)), tool('som', 'Volume', () => volume(c)), tool('zoom', 'Enquadrar', () => enquadrar(c)), tool('copiar', 'Duplicar', () => edit(() => { const n = Object.assign({}, c, { id: C.uid() }), e = C.starts(p)[i] + C.len(c); C.ripple(p, e, C.len(c)); p.clips.splice(i + 1, 0, n); })), tool('esq', 'Antes', () => move(i, -1)), tool('dir', 'Depois', () => move(i, 1))]; b[6].disabled = !i; b[7].disabled = i === p.clips.length - 1; }
    else if (o && sel.k === 'over') b = [tool('formato', 'Posição', () => modo(o)), tool('lixo', 'Apagar', () => edit(() => { p.over = p.over.filter(x => x !== o); sel = null; }))];
    else if (o) b = [tool('texto', 'Editar', () => texto(o)), tool('lixo', 'Apagar', () => edit(() => { p.texts = p.texts.filter(x => x !== o); sel = null; }))];
    else b = [tool('inserir', 'Inserir', inserir), tool('cobrir', 'Cobrir', cobrir), tool('leg', 'Legendas', legendas, busy), tool('texto', 'Texto', () => { let o; edit(() => { o = { id: C.uid(), t, d: Math.min(3, Math.max(1, T() - t)), text: 'Seu texto', y: .16, font: 'Montserrat', color: '#111111', bg: '#ffffff', box: true, size: 1 }; p.texts.push(o); sel = { k: 'text', id: o.id }; }); texto(o); }), tool('musica', 'Música', musica, p.music), tool('formato', 'Formato', formato), tool('sil', 'Silêncios', silencios), tool('partes', 'Partes', partes)];
    if (b.length !== tb.children.length || tb.dataset.k !== String(sel && sel.k)) tb.scrollLeft = 0; tb.dataset.k = String(sel && sel.k); tb.replaceChildren(...b);
  }
  const move = (i, d) => edit(() => { const [c] = p.clips.splice(i, 1); p.clips.splice(i + d, 0, c); t = C.starts(p)[i + d]; });
  /* controles contínuos: um só passo de desfazer por ajuste */
  const live = f => { let s = false; return [v => { if (!s) { snap(); s = true; } f(v); seek(t); }, () => { s = false; save(); draw(); }]; };
  function vel(c) { const f = v => edit(() => { C.setSpeed(p, p.clips.findIndex(x => x.id === c.id), v); c = p.clips.find(x => x.id === c.id); }); sheet('Velocidade', [chips([.5, .75, 1, 1.25, 1.5, 2, 3].map(v => [v, String(v).replace('.', ',') + 'x']), c.speed, f), el('p', { className: 'mu' }, 'A voz mantém o tom.')], true); }
  function volume(c) { const [f, e] = live(v => { c.vol = v; }); sheet('Volume do trecho', [slider('Volume', 0, 2, .05, c.vol, v => Math.round(v * 100) + '%', f, e), el('p', { className: 'mu' }, 'Acima de 100% só se ouve no vídeo exportado.')], true); }
  function enquadrar(c) { const [f, e] = live(v => { c.zoom = v; }); const [fx, ex] = live(v => { c.x = v; }), [fy, ey] = live(v => { c.y = v; }); sheet('Enquadrar', [slider('Zoom', 1, 3, .05, c.zoom, v => v.toFixed(2).replace('.', ',') + 'x', f, e), slider('Lado', 0, 1, .01, c.x, v => Math.round(v * 100) + '%', fx, ex), slider('Altura', 0, 1, .01, c.y, v => Math.round(v * 100) + '%', fy, ey), el('p', { className: 'mu' }, 'Você também pode arrastar a imagem com o dedo.'), el('button', { onclick: () => { edit(() => p.clips.forEach(x => { if (x.src === c.src) Object.assign(x, { zoom: c.zoom, x: c.x, y: c.y }); })); toast('Aplicado a todos os trechos deste vídeo.'); } }, 'Usar em todos os trechos deste vídeo')], true); }
  function modo(o) { sheet('Posição do vídeo por cima', [chips([['cheia', 'Tela cheia'], ['canto', 'No cantinho'], ['dividida', 'Tela dividida']], o.mode, v => edit(() => { o.mode = v; })), el('p', { className: 'mu' }, 'O som que toca é sempre o do vídeo de baixo.')], true); }

  async function addFiles(accept, multi) { stop(); const fs = await B.call('pick', { accept, multi }), r = []; for (const f of fs) { toast('Abrindo…', 9e4); const s = await readSrc(f), id = C.uid(); s._u = await B.call('url', { path: s.path }); p.src[id] = s; r.push([id, s]); toast('Pronto.', 500); } return r; }
  const guard = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message, 6000); } };
  const inserir = () => sheet('Inserir no meio', [el('p', {}, 'O vídeo é cortado em ' + C.fmt(t, 1) + ', o novo trecho entra ali e o resto continua depois.'), el('button', { className: 'pri', onclick: guard(async () => { const r = await addFiles('video/*,image/*', true); if (!r.length) return; closeSheet(); edit(() => { const c = r.map(([id, s]) => C.mkClip(id, s)), w = C.insertAt(p, t, c); t = w + .01; sel = { k: 'clip', id: c[0].id }; }); r.forEach(x => thumbs(x[0])); }) }, 'Escolher vídeo ou foto'), fontes(id => { closeSheet(); edit(() => { const c = C.mkClip(id, p.src[id]); t = C.insertAt(p, t, [c]) + .01; sel = { k: 'clip', id: c.id }; }); })]);
  const addOver = (id, s) => edit(() => { const o = { id: C.uid(), src: id, t: Math.min(t, Math.max(0, T() - .5)), a: 0, d: Math.min(s.img ? 3 : s.dur, Math.max(.5, T() - t), 5), mode: 'cheia', x: .5, y: .5 }; p.over.push(o); sel = { k: 'over', id: o.id }; });
  const cobrir = () => sheet('Cobrir a imagem', [el('p', {}, 'Outra imagem aparece por cima a partir de ' + C.fmt(t, 1) + ' e a fala continua tocando.'), el('button', { className: 'pri', onclick: guard(async () => { const r = await addFiles('video/*,image/*', false); if (!r.length) return; closeSheet(); addOver(...r[0]); }) }, 'Escolher vídeo ou foto'), fontes(id => { closeSheet(); addOver(id, p.src[id]); })]);
  const fontes = f => { const l = Object.keys(p.src).filter(k => p.src[k].video); return l.length ? bloco('Ou use um que já está aqui', el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, l.map(k => el('button', { className: 'el', style: 'text-align:left', onclick: () => f(k) }, p.src[k].name)))) : ''; };
  function texto(o) {
    const [fy, ey] = live(v => { o.y = v; }), [fs, es] = live(v => { o.size = v; }); if (t < o.t || t >= o.t + o.d) seek(o.t + .01);
    const ta = el('textarea', { value: o.text, maxLength: 200, oninput: e => { o.text = e.target.value; paint(); save(); }, onfocus: () => { snap(); if (o.text === 'Seu texto') ta.select(); } });
    sheet('Texto', [ta, bloco('Fonte', fonte(o.font, v => edit(() => { o.font = v; }))), sw('Fundo atrás do texto', o.box, v => edit(() => { o.box = v; o.color = v ? '#111111' : '#ffffff'; })), bloco('Cor', cores(['#111111', '#ffffff', '#ffd60a', '#ff4d2e', '#2ee6a6'], o.color, v => edit(() => { o.color = v; }))), o.box && bloco('Cor do fundo', cores(['#ffffff', '#111111', '#ffd60a', '#d9421f', '#1f7a4f'], o.bg, v => edit(() => { o.bg = v; }))), slider('Tamanho', .5, 2.5, .05, o.size, v => Math.round(v * 100) + '%', fs, es), slider('Altura na tela', .05, .95, .01, o.y, v => Math.round(v * 100) + '%', fy, ey), el('button', { onclick: () => edit(() => { o.t = 0; o.d = T(); }) }, 'Mostrar no vídeo inteiro')], true, () => { if (!o.text.trim()) edit(() => { p.texts = p.texts.filter(x => x !== o); sel = null; }); else draw(); });
  }
  const fonte = (v, f) => { const c = chips(Object.keys(C.FONTS).map(k => [k, k]), v, f); [...c.children].forEach(b => { b.style.fontFamily = b.textContent; }); return c; };
  const cores = (l, v, f) => { const d = chips(l.map(c => [c, '']), v, f); [...d.children].forEach((b, i) => { b.className = 'cor'; b.style.background = l[i]; b.setAttribute('aria-label', 'Cor ' + l[i]); }); return d; };
  function musica() {
    const m = p.music, put = async () => { const r = await addFiles('audio/*', false); if (!r.length) return; if (!r[0][1].audio) throw new Error('Esse arquivo não tem som.'); edit(() => { p.music = { src: r[0][0], vol: .25, duck: true, start: 0 }; }); musica(); };
    if (!m) return sheet('Música de fundo', [el('button', { className: 'pri', onclick: guard(put) }, 'Escolher música'), el('p', { className: 'mu' }, 'Ela repete até o fim do vídeo e some aos poucos no final.')]);
    const [f, e] = live(v => { m.vol = v; music(); }), [g, h] = live(v => { m.start = v; });
    sheet('Música de fundo', [el('p', { className: 'el' }, p.src[m.src].name), slider('Volume', 0, 1, .01, m.vol, v => Math.round(v * 100) + '%', f, e), slider('Começar a música em', 0, Math.max(1, Math.floor(p.src[m.src].dur)), 1, m.start || 0, v => C.fmt(v), g, h), sw('Abaixar quando alguém fala', m.duck, v => edit(() => { m.duck = v; }), 'Só se ouve no vídeo exportado'), el('div', { className: 'row' }, el('button', { onclick: guard(put) }, 'Trocar'), el('button', { onclick: () => { edit(() => { p.music = null; }); closeSheet(); } }, 'Tirar'))], true);
  }
  function formato() { const re = f => v => { edit(() => f(v)); layout(); draw(); seek(t); }; sheet('Formato', [bloco('Tela', chips([['9:16', '9:16 Reels, Shorts'], ['1:1', '1:1 Quadrado'], ['4:5', '4:5 Feed'], ['16:9', '16:9 YouTube'], ['orig', 'Original']], p.out.ratio, re(v => { p.out.ratio = v; }))), bloco('Quando a imagem não preenche', chips([['corta', 'Cortar as bordas'], ['borrado', 'Fundo borrado'], ['preto', 'Fundo preto']], p.out.fit, re(v => { p.out.fit = v; }))), bloco('Passagem entre os trechos', chips([['seco', 'Direta'], ['preto', 'Escurece'], ['branco', 'Clareia']], p.out.trans, re(v => { p.out.trans = v; })))], true); }

  /* ---------- silêncios e partes ---------- */
  let sN = -34, sD = .5;
  function silencios() {
    stop(); const res = el('div', {}); const go = guard(async () => {
      res.replaceChildren(el('p', { className: 'mu' }, 'Ouvindo…')); const by = {};
      for (const id of new Set(p.clips.map(c => c.src))) { const s = p.src[id]; if (s.audio && !s.img) { const r = await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-i', s.path, '-vn', '-af', `silencedetect=noise=${sN}dB:d=${sD}`, '-f', 'null', '-'] }); by[id] = C.parseSilence(r.err); } }
      const cuts = C.silenceCuts(p, by, .12), sum = cuts.reduce((a, c) => a + c[1] - c[0], 0);
      res.replaceChildren(cuts.length ? el('button', { className: 'pri', onclick: () => { edit(() => { C.applyCuts(p, cuts); sel = null; }); closeSheet(); toast(cuts.length + ' pausas tiradas. Dá para desfazer.'); } }, `Tirar ${cuts.length} pausas (${C.fmt(sum, 1)})`) : el('p', {}, 'Nenhuma pausa encontrada. Tente uma sensibilidade maior.'));
    });
    sheet('Tirar silêncios', [bloco('Sensibilidade', chips([[-42, 'Baixa'], [-34, 'Média'], [-27, 'Alta']], sN, v => { sN = v; })), bloco('Só pausas maiores que', chips([[.3, '0,3 s'], [.5, '0,5 s'], [.8, '0,8 s'], [1.5, '1,5 s']], sD, v => { sD = v; })), el('button', { onclick: go }, 'Procurar pausas'), res]);
  }
  const partes = () => sheet('Dividir em partes', [el('p', {}, 'Corta o vídeo em pedaços do mesmo tamanho. Depois, em Exportar, ligue “Um arquivo para cada trecho”.'), chips([[15, '15 s'], [30, '30 s'], [60, '1 min'], [90, '1 min 30'], [180, '3 min']], null, v => { if (T() <= v) return toast('O vídeo já é menor que isso.'); edit(() => { C.chop(p, v); p.out.each = true; }); closeSheet(); toast('Dividido em ' + p.clips.length + ' partes.'); })]);

  /* ---------- legendas ---------- */
  const wo = Object.assign({ model: 'base', lang: 'pt', tr: false, prompt: '' }, LS.get('wo', {}));
  function legendas() {
    const has = Object.values(p.src).some(s => s.words && s.words.length), c = p.cap, re = f => v => edit(() => f(v));
    if (busy) return sheet('Legendas', [el('p', {}, busy.label || 'Trabalhando…'), el('div', { className: 'bar' }, el('i', { style: 'width:' + busy.p * 100 + '%' })), el('p', { className: 'mu' }, 'Você pode fechar e continuar editando.'), el('button', { onclick: () => B.call('cancel', { id: busy.id }) }, 'Cancelar')], true);
    const gen = [bloco('Precisão', chips(MODELS.map(([v, n, s]) => [v, n + ' · ' + s + ' MB']), wo.model, v => { wo.model = v; LS.set('wo', wo); }), el('p', { className: 'mu', style: 'margin-top:8px' }, 'O modelo é baixado uma vez e fica no aparelho. Os maiores erram menos e demoram mais.')), bloco('Idioma falado', el('select', { onchange: e => { wo.lang = e.target.value; LS.set('wo', wo); } }, [['pt', 'Português'], ['auto', 'Descobrir sozinho'], ['en', 'Inglês'], ['es', 'Espanhol'], ['fr', 'Francês'], ['it', 'Italiano'], ['de', 'Alemão'], ['ja', 'Japonês']].map(([v, n]) => el('option', { value: v, selected: v === wo.lang }, n)))), !B.web && bloco('Nomes e termos difíceis', el('input', { type: 'text', placeholder: 'Ex.: Lênin, mais-valia, Itaquera', value: wo.prompt, maxLength: 300, onchange: e => { wo.prompt = e.target.value; LS.set('wo', wo); } })), sw('Traduzir para inglês', wo.tr, v => { wo.tr = v; LS.set('wo', wo); }), el('button', { className: 'pri', onclick: guard(gerar) }, has ? 'Gerar de novo' : 'Gerar legendas')];
    if (!has) return sheet('Legendas', gen);
    const [fs, es] = live(v => { c.size = v; }), [fy, ey] = live(v => { c.y = v; });
    sheet('Legendas', [sw('Mostrar legendas', c.on, re(v => { c.on = v; })), el('button', { onclick: linhas }, 'Corrigir o texto e cortar pela fala'), bloco('Estilo', chips(STY, c.style, re(v => { c.style = v; }))), bloco('Fonte', fonte(c.font, re(v => { c.font = v; }))), bloco('Cor do texto', cores(['#ffffff', '#ffd60a', '#111111', '#2ee6a6'], c.color, re(v => { c.color = v; }))), bloco('Cor da palavra falada', cores(['#ffd60a', '#2ee6a6', '#ff6a3d', '#4dc3ff', '#ff5fa8', '#ffffff'], c.hl, re(v => { c.hl = v; }))), slider('Tamanho', .5, 2, .05, c.size, v => Math.round(v * 100) + '%', fs, es), slider('Altura na tela', .1, .95, .01, c.y, v => Math.round(v * 100) + '%', fy, ey), slider('Palavras por linha', 1, 10, 1, c.words, v => String(v), ...live(v => { c.words = v; capL = C.lines(p); })), sw('Tudo em maiúsculas', c.upper, re(v => { c.upper = v; })), el('button', { onclick: guard(async () => { await B.call('saveText', { name: p.name + '.srt', text: C.srt(p) }); toast('Legenda .srt salva em Downloads.'); }) }, 'Salvar arquivo .srt'), el('details', {}, el('summary', { style: 'padding:10px 0' }, 'Gerar de novo'), el('div', { style: 'display:flex;flex-direction:column;gap:16px;margin-top:8px' }, gen))], true);
  }
  async function gerar() {
    stop(); const steps = [], todo = [], dir = B.info.tmp + '/w' + C.uid(), q = p; let n = 0;
    steps.push({ bin: 'modelo', model: wo.model, label: 'Baixando o modelo', w: 1 });
    for (const id of new Set(p.clips.filter(c => c.vol > 0).map(c => c.src))) { const s = p.src[id]; if (!s.audio || s.img) continue; const rs = C.usedRanges(p, id); for (const [a, b] of rs) { const f = dir + '/' + n++; steps.push({ bin: 'ff', label: 'Separando a voz', w: (b - a) * .02, dur: b - a, args: ['-hide_banner', '-nostdin', '-y', '-ss', String(a), '-t', String(b - a), '-i', s.path, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', f + '.wav'] }, { bin: 'wh', label: 'Ouvindo a fala', w: b - a, dur: b - a, model: wo.model, lang: wo.lang, translate: wo.tr, prompt: wo.prompt, wav: f + '.wav', out: f }); todo.push([id, a, b, f + '.json']); } }
    if (!todo.length) throw new Error('Nenhum trecho com som.');
    steps[0].w = todo.reduce((a, x) => a + x[2] - x[1], 0) * .4; busy = { p: 0 }; draw(); legendas();
    try {
      await B.call('mkdir', { path: dir }); await runJob('Legendas: ' + p.name, steps, { k: 'wh' }, j => { busy = j; if ($('#sheet').dataset.t === 'Legendas' && !$('#sheet').hidden) legendas(); });
      const got = []; for (const [id, a, b, f] of todo) { const r = await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-i', f.replace('.json', '.wav'), '-af', 'silencedetect=noise=-36dB:d=0.35', '-f', 'null', '-'] }); got.push([id, a, b, C.snapWords(C.parseWhisper(JSON.parse(await B.call('read', { path: f })), a), C.parseSilence(r.err).filter(x => x[1] < Infinity), a)]); }
      busy = null; if (q.id !== p.id) return; let k = 0;
      edit(() => { const by = {}; got.forEach(([id, a, b, w]) => { (by[id] = by[id] || { r: [], w: [] }).r.push([a, b]); by[id].w.push(...w); k += w.length; }); for (const id in by) p.src[id].words = C.mergeWords(p.src[id].words, by[id].r, by[id].w); p.cap.on = true; });
      if ($('#sheet').dataset.t === 'Legendas' && !$('#sheet').hidden) legendas(); toast(k ? 'Legendas prontas.' : 'Não encontrei fala nesse vídeo.');
    } catch (e) { busy = null; closeSheet(); if (e.message !== 'cancelado') throw new Error('A legenda não saiu. ' + e.message.slice(-200)); } finally { busy = null; draw(); B.call('del', { path: dir }).catch(() => { }); }
  }
  function linhas() {
    const L = C.lines(p); sheet('Corrigir o texto', [el('p', { className: 'mu' }, 'Toque no tempo para ouvir. A tesoura tira a frase do vídeo.'), ...L.slice(0, 600).map(l => el('div', { className: 'ln' }, el('button', { className: 'tm', onclick: () => { seek(l.s + .01); start(); } }, C.fmt(l.s, 1)), el('input', { type: 'text', value: l.w.map(w => w.t).join(' '), onchange: e => { edit(() => C.editLine(p, l, e.target.value)); linhas(); } }), el('button', { 'aria-label': 'Tirar esta frase do vídeo', onclick: () => { edit(() => C.removeRange(p, Math.max(0, l.w[0].s - .03), l.w[l.w.length - 1].e + .03)); linhas(); } }, ic('tesoura')))), el('button', { onclick: legendas }, 'Voltar ao estilo')], true);
  }

  /* ---------- miniaturas e conversão para a prévia ---------- */
  async function thumbs(id) {
    const s = p.src[id], q = p; if (s.img || s._th || thumbsOn.has(s.path)) return; thumbsOn.add(s.path);
    try {
      const N = Math.round(C.clamp(s.dur / 2, 6, 40)), f = B.info.tmp + '/th-' + id, w = C.clamp(Math.round(62 * s.w / s.h), 30, 120);
      if (s.audio) { await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-y', '-i', s.path, '-filter_complex', '[0:a:0]aformat=channel_layouts=mono,showwavespic=s=1600x60:colors=#7fe0b0', '-frames:v', '1', f + '.png'] }); s._wv = await B.call('url', { path: f + '.png', gen: true }); if (q === p || p.src[id]) { if (p.src[id]) p.src[id]._wv = s._wv; draw(); } }
      if (s.video) { await B.call('run', { bin: 'ff', args: ['-hide_banner', '-nostdin', '-y', ...(s.dur > 60 ? ['-skip_frame', 'nokey'] : []), '-i', s.path, '-an', '-vf', `fps=${(N / s.dur).toFixed(5)}:round=up,scale=${w}:62,tile=${N}x1`, '-frames:v', '1', '-q:v', '5', f + '.jpg'] }); s._th = await B.call('url', { path: f + '.jpg', gen: true }); if (p.src[id]) { p.src[id]._th = s._th; draw(); } }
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
  async function proxy(id) { const s = p.src[id]; if (!s || s.img || !s._u || px.has(id)) return; px.add(id); toast('Este aparelho não toca esse formato. Preparando uma prévia…', 8000); try { const f = s.path + '.previa.mp4'; await runJob('Prévia', [{ bin: 'ff', label: 'Preparando a prévia', dur: s.dur, w: 1, args: ['-hide_banner', '-nostdin', '-y', '-i', s.path, '-map', '0:v:0', '-map', '0:a:0?', '-vf', 'scale=-2:480,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-g', '30', '-c:a', 'aac', f] }]); s._u = await B.call('url', { path: f, gen: true }); seek(t); } catch (e) { toast('Sem prévia para este vídeo, mas dá para exportar.'); } }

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
  addEventListener('keydown', e => { if (ed.hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === ' ') { e.preventDefault(); play ? stop() : start(); } else if (k === 's' && !e.ctrlKey) edit(() => C.split(p, t)); else if ((k === 'delete' || k === 'backspace') && sel) [...tb.children].find(b => b.textContent === 'Apagar').click(); else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } else if (k === 'arrowleft') seek(t - (e.shiftKey ? 1 : .1)); else if (k === 'arrowright') seek(t + (e.shiftKey ? 1 : .1)); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !ed.hidden) { stop(); save(true); } });
  window.__ed = { get p() { return p; }, get t() { return t; }, seek, edit };
})();
window.ctOk = true; /* o app só mantém uma atualização que chega até aqui */
