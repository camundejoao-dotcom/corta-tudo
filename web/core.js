/* Núcleo sem interface: linha do tempo, legendas e comandos do FFmpeg. Roda no app e no Node (testes). */
(function (root) {
  'use strict';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r3 = v => Math.round(v * 1000) / 1000;
  const even = v => Math.max(2, Math.round(v / 2) * 2);
  const MIN = 0.1;

  /* ---------- tempo ---------- */
  function fmt(t, dec) {
    t = Math.max(0, t || 0);
    if (dec) t = Math.round(t * 10) / 10; else t = Math.floor(t + 1e-6);
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    const ss = dec ? s.toFixed(1).padStart(4, '0') : String(s).padStart(2, '0');
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + ss;
  }
  function parseTime(s) {
    s = String(s).trim().replace(',', '.');
    if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s)) return NaN;
    return s.split(':').reduce((a, v) => a * 60 + parseFloat(v), 0);
  }

  /* ---------- projeto ---------- */
  function newProject(name) {
    return {
      v: 1, id: uid(), name: name || 'Novo corte', at: Date.now(), src: {}, clips: [], over: [], texts: [], music: null,
      cap: { on: true, style: 'destaque', font: 'Montserrat', size: 1, x: 0.5, y: 0.74, color: '#ffffff', hl: '#ffd60a', words: 4, upper: false },
      out: { ratio: '9:16', fit: 'corta', res: 1080, fps: 30, trans: 'seco', norm: true, denoise: false, hw: false }
    };
  }
  const len = c => (c.b - c.a) / (c.speed || 1);
  const total = p => p.clips.reduce((s, c) => s + len(c), 0);
  function starts(p) { let t = 0; return p.clips.map(c => { const s = t; t += len(c); return s; }); }
  function mkClip(id, src, a, b) {
    return { id: uid(), src: id, a: a || 0, b: b == null ? (src.img ? 3 : src.dur) : b, speed: 1, vol: 1, zoom: 1, x: 0.5, y: 0.5 };
  }
  /* clipe que está no instante t */
  function at(p, t) {
    let T = 0;
    for (let i = 0; i < p.clips.length; i++) {
      const L = len(p.clips[i]);
      if (t < T + L - 1e-6 || i === p.clips.length - 1) return { i, clip: p.clips[i], T, s: clamp(p.clips[i].a + (t - T) * p.clips[i].speed, p.clips[i].a, p.clips[i].b) };
      T += L;
    }
    return null;
  }
  /* empurra o que está sobreposto quando a linha do tempo muda antes dele */
  function ripple(p, t, d) {
    for (const k of ['over', 'texts']) {
      p[k] = p[k].filter(o => {
        if (d >= 0) { if (o.t >= t - 1e-6) o.t += d; return true; }
        const cut = -d, end = t + cut, oe = o.t + o.d;
        if (o.t >= end - 1e-6) { o.t -= cut; return true; }
        if (oe <= t + 1e-6) return true;
        const before = Math.max(0, t - o.t), after = Math.max(0, oe - end);
        if (o.t >= t) { if (o.a != null) o.a += end - o.t; o.t = t; }
        o.d = before + after;
        return o.d >= MIN;
      });
    }
  }
  function split(p, t) {
    const h = at(p, t); if (!h) return -1;
    if (h.s - h.clip.a < MIN || h.clip.b - h.s < MIN) return t - h.T < len(h.clip) / 2 ? h.i : h.i + 1;
    const n = Object.assign({}, h.clip, { id: uid(), a: h.s }); h.clip.b = h.s;
    p.clips.splice(h.i + 1, 0, n);
    return h.i + 1;
  }
  /* põe clipes no meio, dividindo o que estiver tocando em t */
  function insertAt(p, t, clips) {
    const i = p.clips.length ? split(p, t) : 0, T = starts(p)[i], when = T == null ? total(p) : T;
    ripple(p, when, clips.reduce((s, c) => s + len(c), 0));
    p.clips.splice(i, 0, ...clips);
    return when;
  }
  function removeClip(p, i) { const T = starts(p)[i], L = len(p.clips[i]); p.clips.splice(i, 1); ripple(p, T, -L); }
  /* tira um intervalo da linha do tempo */
  function removeRange(p, t0, t1) {
    if (t1 - t0 < 0.02) return;
    const out = []; let T = 0;
    for (const c of p.clips) {
      const L = len(c), e = T + L, x = Math.max(t0, T), y = Math.min(t1, e);
      if (y <= x) out.push(c);
      else {
        if (x - T > 0.03) out.push(Object.assign({}, c, { b: c.a + (x - T) * c.speed }));
        if (e - y > 0.03) out.push(Object.assign({}, c, { id: x - T > 0.03 ? uid() : c.id, a: c.a + (y - T) * c.speed }));
      }
      T = e;
    }
    p.clips = out; ripple(p, t0, t0 - t1);
  }
  function setTrim(p, i, a, b) {
    const c = p.clips[i], T = starts(p)[i], s = p.src[c.src], L0 = len(c), max = s.img ? 600 : s.dur;
    if (a != null) a = clamp(a, 0, c.b - MIN * c.speed); if (b != null) b = clamp(b, c.a + MIN * c.speed, max);
    if (a != null) { const d = (c.a - a) / c.speed; c.a = a; ripple(p, T, d); }
    if (b != null) { const d = (b - c.b) / c.speed; c.b = b; ripple(p, d < 0 ? T + L0 + d : T + L0, d); }
  }
  function setSpeed(p, i, v) { const c = p.clips[i], T = starts(p)[i], L = len(c); c.speed = v; const d = len(c) - L; ripple(p, d < 0 ? T + L + d : T + L, d); }
  /* fatias de no máximo n segundos */
  function chop(p, n) { for (let t = n, e = total(p); t < e - MIN; t += n) split(p, t); }

  /* silêncios no tempo da fonte -> cortes na linha do tempo */
  function parseSilence(log) {
    const out = []; let s = null;
    for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) { if (m[1] === 'start') s = Math.max(0, +m[2]); else if (s != null) { out.push([s, +m[2]]); s = null; } }
    if (s != null) out.push([s, Infinity]);
    return out;
  }
  function silenceCuts(p, bySrc, pad) {
    const cuts = [], T = starts(p);
    p.clips.forEach((c, i) => {
      for (const [s, e] of bySrc[c.src] || []) {
        const x = Math.max(c.a, s <= c.a + 0.02 ? s : s + pad), y = Math.min(c.b, e >= c.b - 0.02 ? e : e - pad);
        if (y - x > 0.15) cuts.push([T[i] + (x - c.a) / c.speed, T[i] + (y - c.a) / c.speed]);
      }
    });
    return cuts;
  }
  function applyCuts(p, cuts) { cuts.slice().sort((a, b) => b[0] - a[0]).forEach(c => removeRange(p, c[0], c[1])); }

  /* ---------- legendas ---------- */
  /* saída do whisper-cli (-ml 1 -sow -oj): um segmento por palavra */
  function parseWhisper(json, off, web) {
    const out = [];
    for (const g of (json.transcription || [])) {
      const raw = g.text || '', t = raw.trim();
      if (!t || /^[\[(♪*].*[\])♪*]$/.test(t) || /^[♪\[\]]+$/.test(t)) continue;
      const s = off + g.offsets.from / 1000, e = off + g.offsets.to / 1000, l = out[out.length - 1];
      if (l && (/^[.,!?…:;%)\]"”»]+$/.test(t) || !/^\s/.test(raw) && /[\p{L}\d]$/u.test(l.t) && /^[-'’\p{L}\d]/u.test(t))) { l.t += t; l.e = Math.max(l.e, e); continue; }
      out.push({ s: r3(s), e: r3(Math.max(e, s + 0.05)), t });
    }
    /* o Whisper às vezes estica a palavra por cima do silêncio seguinte */
    out.forEach((w, i) => { const n = out[i + 1]; if (n && w.e > n.s) w.e = Math.max(w.s + 0.03, n.s); const mx = 0.45 + w.t.length * 0.11; if (!web && w.e - w.s > mx) w.e = r3(w.s + mx); });
    return out;
  }
  /* perto de pausas o Whisper erra o tempo; o áudio diz onde a fala realmente para e volta */
  function snapWords(ws, sil, off, web) {
    /* no navegador a palavra começa onde a anterior acabou: se atravessa uma pausa, a fala dela vem depois */
    if (web) for (const [a0, b0] of sil) { const b = b0 + off; for (const w of ws) if (w.s < a0 + off && w.e > b - 0.05) { w.s = r3(b - 0.02); w.e = r3(Math.max(w.e, w.s + 0.12)); } }
    for (const [a0, b0] of sil) {
      const a = a0 + off, b = b0 + off;
      ws.forEach((w, i) => {
        const n = ws[i + 1];
        if (w.s >= a - 0.02 && w.s < b - 0.05) { w.s = r3(b - 0.02); w.e = r3(Math.max(w.s + 0.06, Math.min(Math.max(w.e, w.s + 0.12 + w.t.length * 0.05), n && n.s > w.s + 0.06 ? n.s : Infinity))); }
        else if (w.s < a && w.e > a + 0.05) w.e = r3(Math.max(w.s + 0.06, a + 0.05));
      });
      ws.forEach((w, i) => { const l = ws[i - 1]; if (l && w.s < l.s + 0.05) { w.s = r3(l.s + 0.06); w.e = r3(Math.max(w.e, w.s + 0.06)); } if (l && l.e > w.s) l.e = w.s; });
    }
    if (web) ws.forEach(w => { w.e = r3(Math.min(w.e, w.s + 0.45 + w.t.length * 0.11)); });
    return ws;
  }
  function usedRanges(p, id) {
    const r = p.clips.filter(c => c.src === id).map(c => [c.a, c.b]).sort((a, b) => a[0] - b[0]), o = [];
    for (const x of r) { const l = o[o.length - 1]; if (l && x[0] <= l[1] + 2) l[1] = Math.max(l[1], x[1]); else o.push(x.slice()); }
    return o;
  }
  function mergeWords(old, ranges, neu) { return (old || []).filter(w => { const m = (w.s + w.e) / 2; return !ranges.some(r => m >= r[0] && m <= r[1]); }).concat(neu).sort((a, b) => a.s - b.s); }
  function lines(p) {
    const max = p.cap.style === 'uma' ? 1 : p.cap.words || 4, out = []; let cur = null, T = 0, prev = null;
    const maxCh = p.cap.style === 'uma' ? 99 : Math.max(14, max * 7);
    for (const c of p.clips) {
      const L = len(c), ws = c.vol > 0 && p.src[c.src].words || [];
      const cont = prev && prev.src === c.src && Math.abs(prev.b - c.a) < 0.05;
      if (!cont) cur = null;
      /* as palavras estão em ordem: vai direto ao começo do trecho */
      let lo = 0, hi = ws.length; while (lo < hi) { const k = lo + hi >> 1; if (ws[k].s < c.a - 8) lo = k + 1; else hi = k; }
      for (let i = lo; i < ws.length && ws[i].s < c.b; i++) {
        const w = ws[i], m = (w.s + w.e) / 2; if (m < c.a || m >= c.b) continue;
        const s = T + (Math.max(w.s, c.a) - c.a) / c.speed, e = T + (Math.min(w.e, c.b) - c.a) / c.speed, l = cur && cur.w[cur.w.length - 1];
        if (!cur || cur.w.length >= max || s - l.e > 0.7 || /[.!?…]$/.test(l.t) || cur.ch + w.t.length > maxCh) out.push(cur = { w: [], ch: 0, src: c.src });
        cur.w.push({ s, e, t: w.t, i }); cur.fim = T + L; cur.ch += w.t.length + 1;
      }
      prev = c; T += L;
    }
    out.forEach((l, i) => { l.s = l.w[0].s; const n = out[i + 1], e = l.w[l.w.length - 1].e; l.e = Math.min(e + 0.35, n ? n.w[0].s : T, l.fim); if (l.e < e) l.e = Math.max(l.s + 0.05, Math.min(e, l.e)); });
    return out;
  }
  function editLine(p, line, text) {
    const ws = p.src[line.src].words = p.src[line.src].words.slice(), idx = line.w.map(w => w.i), i0 = Math.min(...idx), i1 = Math.max(...idx), nw = text.trim().split(/\s+/).filter(Boolean);
    if (nw.length === idx.length) { nw.forEach((t, k) => { ws[idx[k]] = Object.assign({}, ws[idx[k]], { t }); }); return; }
    const s = ws[i0].s, e = ws[i1].e, ch = nw.reduce((a, t) => a + t.length + 1, 0); let t0 = s;
    const neu = nw.map(t => { const d = (e - s) * (t.length + 1) / ch, w = { s: r3(t0), e: r3(t0 + d), t }; t0 += d; return w; });
    ws.splice(i0, i1 - i0 + 1, ...neu);
  }
  /* legendas prontas ou digitadas: [[início, fim, texto]] no tempo da linha do tempo */
  function addCues(p, cues) {
    const by = {}, tot = total(p);
    for (const [s, e, text] of cues) {
      const ws = text.trim().split(/\s+/).filter(Boolean), ch = ws.reduce((a, w) => a + w.length + 1, 0); let x = s;
      for (const w of ws) { const d = (e - s) * (w.length + 1) / ch; if (x < tot) { const h = at(p, x), k = by[h.clip.src] = by[h.clip.src] || { r: [], w: [] }, z = Math.min(h.clip.b, h.s + d * h.clip.speed); k.w.push({ s: r3(h.s), e: r3(Math.max(z, h.s + 0.05)), t: w }); k.r.push([h.s, z]); } x += d; }
    }
    for (const id in by) p.src[id].words = mergeWords(p.src[id].words, by[id].r, by[id].w);
    p.cap.on = true; return Object.values(by).reduce((a, k) => a + k.w.length, 0);
  }
  /* .srt, .vtt, .ass e .lrc */
  function parseCues(txt) {
    const out = [], T = x => { const q = x.replace(',', '.').split(':').map(Number); return q.reduce((a, v) => a * 60 + v, 0); }; txt = txt.replace(/^\uFEFF/, '').replace(/\r/g, '');
    const tag = x => x.replace(/<[^>]*>|\{[^}]*\}/g, '').replace(/\\N/gi, ' ').replace(/\s+/g, ' ').trim();
    if (/^Dialogue:/m.test(txt)) for (const m of txt.matchAll(/^Dialogue:\s*[^,]*,([\d:.]+),([\d:.]+),(?:[^,]*,){6}(.*)$/gm)) out.push([T(m[1]), T(m[2]), tag(m[3])]);
    else if (txt.includes('-->')) for (const b of txt.split(/\n\s*\n/)) { const m = b.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]*)/); if (m) out.push([T(m[1]), T(m[2]), tag(m[3])]); }
    else { for (const m of txt.matchAll(/^\[(\d+:\d+(?:[.:]\d+)?)\](.*)$/gm)) out.push([T(m[1]), 0, tag(m[2])]); out.forEach((c, i) => { c[1] = Math.min(c[0] + 6, out[i + 1] ? out[i + 1][0] : c[0] + 4); }); }
    return out.filter(c => c[2] && c[1] > c[0]).sort((a, b) => a[0] - b[0]);
  }
  const srtT = t => { const ms = Math.max(0, Math.round(t * 1000)), z = (n, k) => String(n).padStart(k, '0'); return z(Math.floor(ms / 3600000), 2) + ':' + z(Math.floor(ms / 60000) % 60, 2) + ':' + z(Math.floor(ms / 1000) % 60, 2) + ',' + z(ms % 1000, 3); };
  const srt = p => lines(p).map((l, i) => (i + 1) + '\n' + srtT(l.s) + ' --> ' + srtT(l.e) + '\n' + l.w.map(w => w.t).join(' ') + '\n').join('\n');

  /* k = altura CSS equivalente ao Fontsize do ASS (vem das métricas win do OS/2 de cada fonte) */
  const FONTS = { Montserrat: { css: 'Montserrat', k: 0.6402 }, Anton: { css: 'Anton', k: 0.5769 }, Poppins: { css: 'Poppins', k: 0.5675 }, Bangers: { css: 'Bangers', k: 0.5692 } };
  const assT = t => { const cs = Math.max(0, Math.round(t * 100)), z = n => String(n).padStart(2, '0'); return Math.floor(cs / 360000) + ':' + z(Math.floor(cs / 6000) % 60) + ':' + z(Math.floor(cs / 100) % 60) + '.' + z(cs % 100); };
  const bgr = h => '&H' + h.slice(5, 7) + h.slice(3, 5) + h.slice(1, 3) + '&';
  const bgrA = (h, a) => '&H' + a + h.slice(5, 7) + h.slice(3, 5) + h.slice(1, 3);
  const esc = s => s.replace(/\\/g, '⧵').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\n/g, '\\N');
  /* perto da borda o texto quebra antes, para nunca sair da tela (fração da largura) */
  const larg = o => { const x = o.x == null ? .5 : o.x; return Math.min(.86, Math.max(.24, 2 * Math.min(x, 1 - x) - .04)); };
  const capPx = (p, H, W) => Math.round(Math.min(H, W * 1.25) * (p.cap.style === 'uma' ? 0.095 : 0.062) * p.cap.size);
  const txtPx = (o, H, W) => Math.round(Math.min(H, W * 1.25) * 0.058 * (o.size || 1));

  function ass(p, W, H) {
    const c = p.cap, F = FONTS[c.font] || FONTS.Montserrat, ev = [];
    const st = (n, px, k, font, col, bord, ocol, oa, bs, sh) => `Style: ${n},${font},${Math.round(px / k)},${bgrA(col, '00')},${bgrA(col, '00')},${bgrA(ocol, oa)},${bgrA(ocol, oa === '00' ? '80' : oa)},0,0,0,0,100,100,0,0,${bs},${bord},${sh},5,${Math.round(W * 0.07)},${Math.round(W * 0.07)},0,1`;
    const px = capPx(p, H, W), styles = [
      st('Cap', px, F.k, c.font, c.color, r3(px * 0.09), '#000000', '00', 1, r3(px * 0.03)),
      st('Fundo', px, F.k, c.font, c.color, r3(px * 0.22), '#000000', '00', 3, 0)];
    const mg = o => Math.round(W * (1 - larg(o)) / 2);
    const pos = `{\\an5\\pos(${Math.round(W * (c.x == null ? .5 : c.x))},${Math.round(H * c.y)})}`, up = s => c.upper ? s.toLocaleUpperCase('pt-BR') : s;
    let m = mg(c); const add = (a, b, s, t, l) => { if (b - a > 0.005) ev.push(`Dialogue: ${l || 0},${assT(a)},${assT(b)},${s},,${m},${m},0,,${t}`); };
    if (c.on) for (const l of lines(p)) {
      const ws = l.w.map(w => esc(up(w.t)));
      if (c.style === 'classica') add(l.s, l.e, 'Cap', pos + ws.join(' '));
      else if (c.style === 'fundo') add(l.s, l.e, 'Fundo', pos + ws.join(' '));
      else l.w.forEach((w, k) => {
        const a = k ? w.s : l.s, b = k < l.w.length - 1 ? l.w[k + 1].s : l.e, on = `{\\1c${bgr(c.hl)}}`, off = `{\\1c${bgr(c.color)}}`;
        if (c.style === 'uma') add(a, b, 'Cap', pos + '{\\fscx82\\fscy82\\t(0,90,\\fscx100\\fscy100)}' + on + ws[k]);
        else if (c.style === 'revela') add(a, b, 'Cap', pos + ws.map((x, j) => (j === k ? on : off) + (j > k ? '{\\alpha&HFF&}' : '{\\alpha&H00&}') + x).join(' '));
        else add(a, b, 'Cap', pos + ws.map((x, j) => (j === k ? on : off) + x).join(' '));
      });
    }
    p.texts.forEach((o, i) => {
      const f = FONTS[o.font] || FONTS.Montserrat, tp = txtPx(o, H, W), n = 'T' + i;
      styles.push(o.box ? st(n, tp, f.k, o.font || 'Montserrat', o.color || '#111111', r3(tp * 0.28), o.bg || '#ffffff', '00', 3, 0) : st(n, tp, f.k, o.font || 'Montserrat', o.color || '#ffffff', r3(tp * 0.09), '#000000', '00', 1, r3(tp * 0.03)));
      m = mg(o); add(o.t, o.t + o.d, n, `{\\an5\\pos(${Math.round(W * (o.x == null ? .5 : o.x))},${Math.round(H * o.y)})}` + esc(o.text), 1);
    });
    return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 1\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n${styles.join('\n')}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join('\n')}\n`;
  }

  /* ---------- filtros: a mesma conta no CSS da prévia e no FFmpeg ---------- */
  const FILTROS = { nenhum: ['Original', []], vivo: ['Vivo', [['sat', 1.35], ['con', 1.08]]], quente: ['Quente', [['sep', .28], ['sat', 1.25]]], cinema: ['Cinema', [['sep', .12], ['sat', .85], ['con', 1.18]]], suave: ['Suave', [['con', .88], ['bri', 1.08], ['sat', .9]]], retro: ['Retrô', [['sep', .5], ['con', .95], ['bri', 1.04]]], noite: ['Noite', [['bri', .78], ['con', 1.15], ['sat', .7]]], poster: ['Pôster', [['con', 1.4], ['sat', 1.5]]], pb: ['Preto e branco', [['sat', 0]]], pbf: ['P&B forte', [['sat', 0], ['con', 1.4]]] };
  const ops = c => (FILTROS[c.fx] || FILTROS.nenhum)[1].concat([['bri', c.bri], ['con', c.con], ['sat', c.sat]].filter(o => o[1] != null && o[1] !== 1));
  const css = c => ops(c).map(([k, v]) => ({ sat: 'saturate', con: 'contrast', bri: 'brightness', sep: 'sepia' }[k]) + '(' + v + ')').join(' ');
  function cor(c) {
    const l = ops(c); if (!l.length) return ''; const mx = m => 'colorchannelmixer=' + ['rr', 'rg', 'rb', 'gr', 'gg', 'gb', 'br', 'bg', 'bb'].map((k, i) => k + '=' + m[i].toFixed(4)).join(':'), lut = e => `lutrgb=r=${e}:g=${e}:b=${e}`;
    return ',format=gbrp,' + l.map(([k, v]) => k === 'bri' ? lut(`val*${v}`) : k === 'con' ? lut(`(val-127.5)*${v}+127.5`) : k === 'sat' ? mx([.213 + .787 * v, .715 - .715 * v, .072 - .072 * v, .213 - .213 * v, .715 + .285 * v, .072 - .072 * v, .213 - .213 * v, .715 - .715 * v, .072 + .928 * v]) : mx([.393 + .607 * (1 - v), .769 * v, .189 * v, .349 * v, .686 + .314 * (1 - v), .168 * v, .272 * v, .534 * v, .131 + .869 * (1 - v)])).join(',') + ',format=yuv420p';
  }

  /* ---------- efeitos e animações: nome, filtro do FFmpeg e CSS equivalente ---------- */
  const EFEITOS = {
    nenhum: ['Nenhum', () => '', () => ''],
    vinheta: ['Vinheta', () => 'vignette=angle=PI/3.6', () => 'background:radial-gradient(circle farthest-corner,#0000,#00000017 25%,#00000054 50%,#0000009a 75%,#000000d4)'],
    desfoque: ['Desfoque', W => `gblur=sigma=${r3(W * .012)}`, W => `backdrop-filter:blur(${W * .012}px)`],
    cinema: ['Faixas de cinema', () => 'drawbox=x=0:y=0:w=iw:h=ih*0.11:color=black:t=fill,drawbox=x=0:y=ih*0.89:w=iw:h=ih*0.11+1:color=black:t=fill', () => 'background:linear-gradient(#000 11%,#0000 11% 89%,#000 89%)'],
    moldura: ['Moldura', W => `drawbox=x=0:y=0:w=iw:h=ih:color=white:t=${even(W * .035)}`, W => `box-shadow:inset 0 0 0 ${W * .035}px #fff`],
    tv: ['Linhas de TV', (W, H) => { const h = Math.max(4, even(H / 120)); return `drawgrid=w=iw*2:h=${h}:t=${h / 2}:color=black@0.28`; }, (W, H) => { const h = H / 120; return `background:repeating-linear-gradient(#00000047 0 ${h / 2}px,#0000 ${h / 2}px ${h}px)`; }],
    grao: ['Granulado', () => 'noise=alls=22:allf=t', () => 'opacity:.2;background:var(--grao)']
  };
  const ANIM = { nenhum: 'Nenhuma', some: 'Esmaecer', direita: 'Da direita', esquerda: 'Da esquerda', baixo: 'De baixo', zoom: 'Zoom' }, ANIMD = .5;
  const durAnim = c => Math.min(ANIMD, len(c) / 2);
  /* x: segundos desde o começo do trecho. v de 0 (fora) a 1 (no lugar) */
  function anim(c, x) {
    const d = durAnim(c), ease = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3), L = len(c); let k = null, v = 1;
    if (c.ain && x < d) { k = c.ain; v = ease(x / d); } else if (c.aout && x > L - d) { k = c.aout; v = ease((L - x) / d); }
    return k && { k, v };
  }
  function animFF(c, W, H, fps, off, s0, s1) {
    const d = durAnim(c), L = len(c), out = [], one = (k, u) => { const v = `(1-pow(1-clip(${u}\\,0\\,1)\\,3))`;
      if (k === 'direita') out.push(`pad=${W * 2}:${H}:${W}:0:black,crop=${W}:${H}:x=${W}*${v}:y=0`);
      else if (k === 'esquerda') out.push(`pad=${W * 2}:${H}:0:0:black,crop=${W}:${H}:x=${W}*(1-${v}):y=0`);
      else if (k === 'baixo') out.push(`pad=${W}:${H * 2}:0:${H}:black,crop=${W}:${H}:x=0:y=${H}*${v}`);
      else if (k === 'zoom') out.push(`zoompan=z=1.4-0.4*${v.replace(/\bt\b/g, `(on/${fps}+${r3(off)})`)}:x=iw/2-iw/zoom/2:y=ih/2-ih/zoom/2:d=1:s=${W}x${H}:fps=${fps}`, `setpts=N/${fps}/TB+${r3(off)}/TB`); };
    if (c.ain && s0 < d) c.ain === 'some' ? out.push(`fade=t=in:st=0:d=${r3(d)}`) : one(c.ain, `t/${r3(d)}`);
    if (c.aout && s1 > L - d) c.aout === 'some' ? out.push(`fade=t=out:st=${r3(L - d)}:d=${r3(d)}`) : one(c.aout, `(${r3(L)}-t)/${r3(d)}`);
    return out.length ? [`setpts=PTS+${r3(off)}/TB`, ...out, 'setsar=1', `setpts=PTS-${r3(off)}/TB`] : [];
  }

  /* ---------- renderização ---------- */
  function ratioOf(p) {
    const r = p.out.ratio;
    if (r !== 'orig') { const [a, b] = r.split(':').map(Number); return a / b; }
    const c = p.clips[0], s = c && p.src[c.src]; return s && s.w ? s.w / s.h : 9 / 16;
  }
  function dims(p) {
    const r = ratioOf(p); let q = p.out.res;
    const m = Math.max(0, ...p.clips.map(c => { const s = p.src[c.src]; return Math.min(s.w || 0, s.h || 0); }));
    if (m && p.out.ratio === 'orig') q = Math.min(q, Math.max(240, m));
    return r <= 1 ? [even(q), even(q / r)] : [even(q * r), even(q)];
  }
  function fit(p, c, W, H, tag, force, tom) {
    tom = tom || ''; const chao = (p.out.bgc || '#000000').replace('#', '0x');
    const m = force || p.out.fit, z = c.zoom || 1, x = r3(c.x == null ? 0.5 : c.x), y = r3(c.y == null ? 0.5 : c.y);
    const w = even(W * z), h = even(H * z), inner = `crop=min(iw\\,${W}):min(ih\\,${H}):(iw-ow)*${x}:(ih-oh)*${y}`;
    if (m === 'corta') return `scale=${w}:${h}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${W}:${H}:(iw-ow)*${x}:(ih-oh)*${y},setsar=1${tom}`;
    if (m === 'preto') return `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,${inner}${tom},pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${chao},setsar=1`;
    const sw = even(W / 8), sh = even(H / 8);
    return `split[${tag}b][${tag}f];[${tag}b]scale=${sw}:${sh}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${sw}:${sh},gblur=sigma=5,eq=brightness=-0.12,scale=${W}:${H},setsar=1[${tag}B];[${tag}f]scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,${inner},setsar=1[${tag}F];[${tag}B][${tag}F]overlay=(W-w)/2:(H-h)/2${tom}`;
  }
  /* trechos contínuos em quadros inteiros, quebrados onde uma sobreposição começa ou termina */
  function segments(p, fps) {
    const out = []; let T = 0;
    p.clips.forEach((c, i) => {
      const L = len(c), F0 = Math.round(T * fps), F1 = Math.round((T + L) * fps), cuts = new Set([F0, F1]);
      for (const o of p.over) for (const t of [o.t, o.t + o.d]) { const f = Math.round(t * fps); if (f > F0 && f < F1) cuts.add(f); }
      const k = [...cuts].sort((a, b) => a - b);
      for (let j = 0; j < k.length - 1; j++) {
        const mid = (k[j] + k[j + 1]) / 2 / fps, o = p.over.filter(o => mid >= o.t && mid < o.t + o.d).pop() || null;
        out.push({ i, clip: c, f0: k[j], f1: k[j + 1], in: c.a + (k[j] / fps - T) * c.speed, first: j === 0, last: j === k.length - 2, over: o, oin: o ? (o.a || 0) + k[j] / fps - o.t : 0 });
      }
      T += L;
    });
    return out;
  }
  const input = (s, at, d, fps) => s.img ? ['-loop', '1', '-framerate', String(fps), '-t', String(r3(d + 0.2)), '-i', s.path]
    : ['-ss', String(r3(clamp(at, 0, Math.max(0, s.dur - 0.12)))), '-t', String(r3(d + 0.3)), '-i', s.path];

  /* env: {dir: pasta temporária, fonts: pasta das fontes, hw} -> passos prontos para executar */
  function render(p, env, outPath) {
    const [W, H] = dims(p), fps = p.out.fps, segs = segments(p, fps).filter(s => s.f1 > s.f0), steps = [], files = {}, dir = env.dir;
    const hasAss = p.cap.on && lines(p).length || p.texts.length, tot = Math.round(total(p) * fps), base = ['-hide_banner', '-nostdin', '-y'];
    if (hasAss) files[dir + '/l.ass'] = ass(p, W, H);
    const br = Math.round(W * H * fps * 0.14 / 1000);
    const enc = p.out.hw ? ['-c:v', 'h264_mediacodec', '-pix_fmt', 'nv12', '-b:v', br + 'k', '-g', String(fps * 2)] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-g', String(fps * 2)];
    segs.forEach((s, n) => {
      const N = s.f1 - s.f0, d = N / fps, c = s.clip, sp = c.speed || 1, src = p.src[c.src], o = s.over, os = o && p.src[o.src], full = o && (o.mode || 'cheia') === 'cheia';
      const tail = `,tpad=stop_mode=clone:stop_duration=2`, inn = [], g = [];
      const main = (k, w, h, tag, f) => `[${k}:v:0]setpts=(PTS-STARTPTS)/${sp},fps=${fps}${tail},${c.flip ? 'hflip,' : ''}${fit(p, c, w, h, tag, f, cor(c))}`;
      const ov = (k, f) => `[${k}:v:0]setpts=PTS-STARTPTS,fps=${fps}${tail},${f}`;
      if (full) { inn.push(...input(os, s.oin, d, fps)); g.push(ov(0, fit(p, { zoom: o.zoom, x: o.x, y: o.y }, W, H, 'o')) + '[v]'); }
      else {
        inn.push(...input(src, s.in, d * sp, fps));
        if (!o) g.push(main(0, W, H, 'm') + '[v]');
        else {
          inn.push(...input(os, s.oin, d, fps));
          if (o.mode === 'dividida') { const h = even(H / 2); g.push(ov(1, fit(p, {}, W, H - h, 'o', 'corta')) + '[t]', main(0, W, h, 'm', 'corta') + '[u]', '[t][u]vstack,setsar=1[v]'); }
          else { const w = even(W * 0.38), m = even(W * 0.04); g.push(main(0, W, H, 'm') + '[u]', ov(1, `scale=${w}:-2,setsar=1`) + '[t]', `[u][t]overlay=W-w-${m}:${even(H * 0.07)}[v]`); }
        }
      }
      const post = [], n6 = Math.min(Math.round(fps * 0.2), N), col = p.out.trans === 'branco' ? 'white' : 'black';
      if (!full) {
        const ef = c.efx && EFEITOS[c.efx] && EFEITOS[c.efx][1](W, H); if (ef) post.push(ef);
        const s0 = (s.in - c.a) / sp; post.push(...animFF(c, W, H, fps, s0, s0, s0 + d));
      }
      if (p.out.trans !== 'seco') {
        if (s.first && s.i > 0) post.push(`fade=t=in:s=0:n=${n6}:c=${col}`);
        if (s.last && s.i < p.clips.length - 1) post.push(`fade=t=out:s=${N - n6}:n=${n6}:c=${col}`);
      }
      if (hasAss) post.push(`setpts=PTS+${r3(s.f0 / fps)}/TB`, `ass=${dir}/l.ass:fontsdir=${env.fonts}`, `setpts=PTS-${r3(s.f0 / fps)}/TB`);
      post.push(p.out.hw ? 'format=nv12' : 'format=yuv420p');
      g.push('[v]' + post.join(',') + '[out]');
      steps.push({ bin: 'ff', label: 'Montando a imagem', dur: d, w: d * 10, args: [...base, ...inn, '-filter_complex', g.join(';'), '-map', '[out]', '-an', '-frames:v', String(N), '-r', String(fps), ...enc, '-video_track_timescale', '90000', '-f', 'mpegts', `${dir}/v${n}.ts`], alt: p.out.hw ? 'sw' : undefined });
    });
    let T = 0;
    p.clips.forEach((c, n) => {
      const L = len(c), N = Math.round((T + L) * fps) - Math.round(T * fps), S = Math.round(N * 48000 / fps), src = p.src[c.src], sil = !src.audio || !c.vol; T += L;
      if (N <= 0) return;
      const f = sil ? `atrim=end_sample=${S}` : `aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo${c.speed !== 1 ? ',atempo=' + c.speed : ''},volume=${c.vol},apad,atrim=end_sample=${S},afade=t=in:d=0.008,afade=t=out:st=${r3(Math.max(0, S / 48000 - 0.008))}:d=0.008`;
      steps.push({ bin: 'ff', label: 'Montando o som', dur: L, w: L * 0.3, args: [...base, ...(sil ? ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'] : ['-ss', String(r3(c.a)), '-t', String(r3(c.b - c.a)), '-i', src.path]), '-map', '0:a:0', '-af', f, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', `${dir}/a${n}.wav`] });
      files[dir + '/a.txt'] = (files[dir + '/a.txt'] || '') + `file 'a${n}.wav'\n`;
    });
    files[dir + '/v.txt'] = segs.map((s, n) => `file 'v${n}.ts'\nduration ${((s.f1 - s.f0) / fps).toFixed(6)}`).join('\n') + '\n';
    const D = tot / fps, g = [], m = p.music && p.src[p.music.src], voz = [];
    if (p.out.denoise) voz.push('highpass=f=80', 'afftdn=nf=-25');
    if (p.out.norm && D < 3.2) voz.push('apad=whole_dur=3.2'); /* loudnorm falha com silêncio de menos de 3 s; o -t final corta a sobra */
    if (p.out.norm) voz.push('loudnorm=I=-14:TP=-1.5:LRA=11', 'aresample=48000');
    g.push(`[1:a]${voz.join(',') || 'anull'}[z]`);
    if (m) {
      const mv = `[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=${p.music.vol},atrim=end=${r3(D)},afade=t=out:st=${r3(Math.max(0, D - 1.5))}:d=1.5`;
      if (p.music.duck) g.push('[z]asplit[z1][z2]', mv + '[m0]', '[m0][z2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[m1]', '[z1][m1]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[s]');
      else g.push(mv + '[m1]', '[z][m1]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[s]');
    } else g.push('[z]anull[s]');
    steps.push({ bin: 'ff', label: 'Finalizando', dur: D, w: D * 0.6, args: [...base, '-f', 'concat', '-safe', '0', '-i', dir + '/v.txt', '-f', 'concat', '-safe', '0', '-i', dir + '/a.txt', ...(m ? ['-stream_loop', '-1', '-ss', String(r3(p.music.start || 0)), '-i', m.path] : []), '-filter_complex', g.join(';'), '-map', '0:v:0', '-map', '[s]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(r3(D)), '-movflags', '+faststart', outPath] });
    return { steps, files, W, H, dur: D };
  }
  /* projeto com um clipe só, para exportar cada corte em um arquivo */
  function only(p, i) {
    const q = JSON.parse(JSON.stringify(p)), T = starts(p)[i], L = len(p.clips[i]);
    q.clips = [q.clips[i]];
    for (const k of ['over', 'texts']) q[k] = q[k].filter(o => o.t < T + L - 0.05 && o.t + o.d > T + 0.05).map(o => { const s = Math.max(o.t, T), e = Math.min(o.t + o.d, T + L); if (o.a != null) o.a += s - o.t; o.t = s - T; o.d = e - s; return o; });
    return q;
  }

  /* ---------- yt-dlp ---------- */
  function ytArgs(o) {
    const a = ['--no-playlist', '--newline', '--no-mtime', '--no-part', '--windows-filenames', '-o', o.dir + '/%(title).70B.%(ext)s'];
    if (o.cookies) a.push('--cookies', o.cookies);
    const sec = o.a != null;
    if (sec) a.push('--download-sections', `*${r3(o.a)}-${r3(o.b)}`, '--force-keyframes-at-cuts');
    if (o.audio) { a.push('-f', 'ba/b', '-x', '--audio-format', o.ext, '--audio-quality', '0'); if (!sec) a.push('--embed-metadata'); }
    else {
      const res = o.res ? 'res:' + o.res : sec ? 'res:1080' : 'res'; /* trecho é reprocessado no aparelho: 4K só se a pessoa pedir */
      const ext = sec && o.ext === 'webm' ? 'mp4' : o.ext;
      if (ext === 'webm') a.push('-f', 'bv*[ext=webm]+ba[ext=webm]/bv*+ba/b', '-S', res, '--merge-output-format', 'webm/mkv', '--recode-video', 'webm');
      else a.push('-f', 'bv*+ba/b', '-S', res + (ext === 'mkv' ? '' : ',vcodec:h264,acodec:m4a'), '--merge-output-format', ext, '--remux-video', ext);
      if (sec) a.push('--downloader-args', 'ffmpeg_o:-c:v libx264 -preset veryfast -crf 19 -pix_fmt yuv420p -c:a aac -b:a 192k');
      if (o.subs) a.push('--write-subs', '--write-auto-subs', '--sub-langs', o.subs, '--embed-subs', '--ignore-errors');
    }
    if (o.arq) a.push('--load-info-json', o.arq, '--ct-url', o.url); /* quem escolhe é o ct.py */ else a.push('--', o.url);
    return a;
  }
  const findUrl = s => { const m = String(s || '').match(/https?:\/\/[^\s<>"']+/); return m ? m[0].replace(/[).,;]+$/, '') : ''; };
  /* endereço que o WebView consegue tocar para escolher o trecho */
  function previewUrl(info) {
    const f = (info.formats || []).filter(f => f.url && /^https?/.test(f.protocol || 'https') && !/m3u8|dash/.test(f.protocol || '') && f.vcodec !== 'none' && /^(mp4|webm)$/.test(f.ext));
    const q = x => Math.min(x.width || 9999, x.height || 9999), best = l => l.sort((a, b) => Math.abs(q(a) - 400) - Math.abs(q(b) - 400))[0];
    const av = best(f.filter(x => x.acodec && x.acodec !== 'none' || !x.acodec)), v = best(f);
    const pick = av || v; return pick ? { url: pick.url, mudo: !av } : (info.url && !/m3u8/.test(info.protocol || '') ? { url: info.url } : null);
  }
  function probe(j) {
    const v = (j.streams || []).find(s => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic)), a = (j.streams || []).find(s => s.codec_type === 'audio'), F = j.format || {};
    const img = /image2|_pipe|png|webp/.test(F.format_name || '');
    let w = v ? v.width : 0, h = v ? v.height : 0;
    const rot = v && ((v.side_data_list || []).map(x => x.rotation).find(x => x != null) || +(v.tags && v.tags.rotate) || 0);
    if (Math.abs(rot) % 180 === 90) [w, h] = [h, w];
    const [n, d] = String(v && v.avg_frame_rate || '30/1').split('/').map(Number);
    return { dur: img ? 0 : r3(+F.duration || +(v && v.duration) || +(a && a.duration) || 0), w, h, fps: d ? n / d : 30, audio: !!a, img, video: !!v, codec: v && v.codec_name };
  }

  const api = { uid, clamp, fmt, parseTime, newProject, mkClip, len, total, starts, at, split, insertAt, removeClip, removeRange, setTrim, setSpeed, chop, ripple, parseSilence, silenceCuts, applyCuts, parseWhisper, snapWords, usedRanges, mergeWords, lines, editLine, addCues, parseCues, FILTROS, EFEITOS, ANIM, anim, css, srt, ass, FONTS, larg, capPx, txtPx, ratioOf, dims, segments, render, only, ytArgs, findUrl, previewUrl, probe, MIN };
  if (typeof module !== 'undefined') module.exports = api; else root.C = api;
})(this);
