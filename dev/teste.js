/* node dev/teste.js <pasta com a.mp4 b.mp4 c.png m.mp3>: renderiza de verdade e confere duração e quadros. Precisa de ffmpeg. */
const C = require('../web/core.js'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), A = require('assert');
const D = path.resolve(process.argv[2] || '.'), F = path.resolve(__dirname, '../web/fonts');
const sh = (b, a) => { const r = spawnSync(b, a, { encoding: 'utf8', maxBuffer: 1e8 }); if (r.status) throw new Error(b + ' ' + a.join(' ') + '\n' + r.stderr.slice(-1500)); return r; };
const probe = f => C.probe(JSON.parse(sh('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f]).stdout));
const src = f => Object.assign({ path: D + '/' + f, name: f, words: null }, probe(D + '/' + f));
const near = (a, b, e, m) => A(Math.abs(a - b) <= e, `${m}: ${a} != ${b}`);
/* linha do tempo */
{
  const p = C.newProject(); p.src.a = { dur: 10, w: 1280, h: 720 }; p.src.b = { dur: 4, w: 1, h: 1 };
  p.clips = [C.mkClip('a', p.src.a)]; p.texts = [{ id: 1, t: 6, d: 2, text: 'x', y: .1 }];
  C.insertAt(p, 5, [C.mkClip('b', p.src.b)]);
  A.deepEqual(p.clips.map(c => [c.src, c.a, c.b]), [['a', 0, 5], ['b', 0, 4], ['a', 5, 10]]); A.equal(p.texts[0].t, 10);
  C.removeRange(p, 4, 6); near(C.total(p), 12, 1e-9, 'total'); A.equal(p.texts[0].t, 8);
  C.setSpeed(p, 0, 2); near(C.total(p), 10, 1e-9, 'vel'); A.equal(p.texts[0].t, 6);
  C.setTrim(p, 0, 2, null); near(C.total(p), 9, 1e-9, 'trim');
  p.src.a.words = [{ s: 2.1, e: 2.5, t: 'Olá' }, { s: 2.6, e: 3, t: 'mundo.' }, { s: 6, e: 6.5, t: 'Fim' }];
  A.deepEqual(C.lines(p).map(l => l.w.map(w => w.t).join(' ')), ['Olá mundo.', 'Fim']);
  C.editLine(p, C.lines(p)[0], 'Oi meu mundo'); A.equal(p.src.a.words.length, 4);
  A.equal(C.parseTime('1:02:03.5'), 3723.5); A(isNaN(C.parseTime('x'))); A.equal(C.fmt(3723), '1:02:03');
  A.deepEqual(C.parseWhisper({ transcription: [{ text: ' [Música]', offsets: { from: 0, to: 9 } }, { text: ' Olá', offsets: { from: 0, to: 9000 } }, { text: ',', offsets: { from: 9000, to: 9000 } }] }, 1).map(w => w.t), ['Olá,']);
}
function go(name, mod) {
  const p = C.newProject(name); p.src = { a: src('a.mp4'), b: src('b.mp4'), c: src('c.png'), m: src('m.mp3') };
  p.clips = [C.mkClip('a', p.src.a, 1, 4), C.mkClip('b', p.src.b, 0, 2.5), C.mkClip('c', p.src.c, 0, 1.5), C.mkClip('a', p.src.a, 6, 9)];
  p.src.a.words = 'Isto é a legenda com ação e coração do vídeo {novo} aqui.'.split(' ').map((t, i) => ({ s: 1.1 + i * .25, e: 1.3 + i * .25, t }));
  mod(p); if (process.env.RES) p.out.res = +process.env.RES; const dir = D + '/out-' + (process.env.RES || '') + name; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const r = C.render(p, { dir, fonts: F }, dir + '/f.mp4'); for (const f in r.files) fs.writeFileSync(f, r.files[f]);
  const t0 = Date.now(); r.steps.forEach(s => sh(process.env.FFMPEG || 'ffmpeg', s.args)); const o = probe(dir + '/f.mp4');
  near(o.dur, C.total(p), .06, name + ' duração'); A.deepEqual([o.w, o.h], C.dims(p));
  const n = +sh('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', dir + '/f.mp4']).stdout.replace(/\D/g, ''); A.equal(n, Math.round(C.total(p) * p.out.fps), name + ' quadros');
  const pts = sh('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', dir + '/f.mp4']).stdout.split('\n').map(parseFloat).filter(x => !isNaN(x)).sort((a, b) => a - b);
  A(pts.every((t, i) => !i || Math.abs(t - pts[i - 1] - 1 / p.out.fps) < .004), name + ': quadros irregulares');
  console.log('ok', name, o.w + 'x' + o.h, o.dur + 's', n + ' quadros', r.steps.length + ' passos', Date.now() - t0 + 'ms');
}
const only = process.argv[3], T = {
  corta: p => { p.over = [{ id: 1, src: 'b', t: 1, a: 1, d: 1, mode: 'cheia' }]; p.texts = [{ id: 1, t: 0, d: 2, text: 'Olha isso aqui', x: .4, y: .14, box: true, font: 'Poppins' }]; },
  borrado: p => { p.out.fit = 'borrado'; p.cap.style = 'fundo'; p.over = [{ id: 1, src: 'b', t: 1, a: 1, d: 1, mode: 'canto' }]; p.clips[0].speed = 1.5; p.out.trans = 'preto'; p.music = { src: 'm', vol: .3, duck: true }; p.out.denoise = true; },
  preto: p => { p.out.fit = 'preto'; p.out.ratio = '1:1'; p.cap.style = 'uma'; p.cap.font = 'Anton'; p.clips[0].zoom = 1.3; p.over = [{ id: 1, src: 'c', t: .5, a: 0, d: 1, mode: 'dividida' }]; p.out.fps = 60; p.out.norm = false; p.music = { src: 'm', vol: .3 }; },
  cor: p => { p.out.res = 540; p.out.fit = 'borrado'; Object.assign(p.clips[0], { fx: 'quente', flip: true, bri: 1.2 }); Object.assign(p.clips[1], { fx: 'pbf' }); p.over = [{ id: 1, src: 'c', t: .5, a: 0, d: 1, mode: 'canto' }]; },
  efeitos: p => { p.out.res = 540; p.out.fit = 'preto'; p.out.bgc = '#d9421f'; Object.assign(p.clips[0], { efx: 'vinheta', ain: 'direita', aout: 'zoom' }); Object.assign(p.clips[1], { efx: 'tv', ain: 'baixo', aout: 'some' }); Object.assign(p.clips[2], { efx: 'moldura', ain: 'some', aout: 'esquerda' }); Object.assign(p.clips[3], { efx: 'desfoque', ain: 'zoom' }); },
  efeitos2: p => { p.out.res = 540; Object.assign(p.clips[0], { efx: 'cinema' }); Object.assign(p.clips[1], { efx: 'grao' }); },
  curto: p => { p.out.res = 540; p.clips = [p.clips[1]]; p.clips[0].b = 1.5; p.clips[0].vol = 0; },
  orig: p => { p.out.ratio = 'orig'; p.out.trans = 'branco'; p.cap.style = 'revela'; p.cap.upper = true; p.cap.font = 'Bangers'; p.clips[0].vol = 0; p.clips[1].speed = .5; p.clips[3].vol = 2; p.out.fps = 24; }
};
for (const k in T) if (!only || only === k) go(k, T[k]);
