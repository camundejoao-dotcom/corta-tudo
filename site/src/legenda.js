// Legendas com o Whisper Large v3 Turbo da Cloudflare. Recebe um pedaço de áudio em base64 e devolve as palavras com o tempo.
// Nada do áudio nem do texto é guardado ou registrado: só quantos segundos cada pessoa usou no dia, sob um código que muda todo dia.
const MODELO = '@cf/openai/whisper-large-v3-turbo';
/* 'null' e 'file://' são as páginas embutidas no aplicativo Android */
const ORIGENS = [/^(null|file:\/\/)$/, /^https:\/\/([\w-]+-)?corta-tudo\.lancealance\.workers\.dev$/, /^http:\/\/localhost:\d+$/];
const PEDACO = 90, PESSOA = 60 * 60, TODOS = 200 * 60; // segundos: por envio, por pessoa no dia e no total do dia (o plano grátis dá uns 214 minutos)
const LINGUAS = ['pt', 'en', 'es', 'fr', 'it', 'de', 'ja'];

export async function legenda(req, env) {
  const o = req.headers.get('Origin') || '', H = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
  const diz = (status, x) => new Response(JSON.stringify(x), { status, headers: H });
  if (!ORIGENS.some(r => r.test(o))) return diz(403, { erro: 'origem' });
  H['Access-Control-Allow-Origin'] = /^https?:/.test(o) ? o : '*';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...H, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400' } });
  if (req.method !== 'POST') return diz(405, { erro: 'método' });
  if (+(req.headers.get('Content-Length') || 0) > 9e5) return diz(413, { erro: 'grande' });
  const audio = await req.text(), q = new URL(req.url).searchParams, seg = +q.get('s');
  if (!(seg > 0 && seg <= PEDACO) || audio.length < 100 || audio.length > 9e5 || !/^[A-Za-z0-9+/]+=*$/.test(audio.slice(0, 200))) return diz(400, { erro: 'áudio' });
  const dia = new Date().toISOString().slice(0, 10), h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dia + '|' + req.headers.get('CF-Connecting-IP')));
  const quem = [...new Uint8Array(h)].slice(0, 9).map(b => b.toString(16).padStart(2, '0')).join(''), cota = env.COTA.get(env.COTA.idFromName('geral'));
  const falta = await cota.usa(dia, quem, seg); if (falta) return diz(429, { erro: falta });
  const a = { audio, task: 'transcribe', vad_filter: true, condition_on_previous_text: false }, l = q.get('l'), termos = (q.get('t') || '').slice(0, 300);
  if (LINGUAS.includes(l)) a.language = l; /* a frase pontuada faz o modelo pontuar sempre; o filtro de voz evita texto inventado onde só há ruído */
  const guia = [a.language === 'pt' && 'Olá, tudo bem? Vamos começar. Sim, claro: é isso mesmo.', termos].filter(Boolean).join(' '); if (guia) a.initial_prompt = guia;
  try {
    const r = await env.AI.run(MODELO, a), real = r.transcription_info && r.transcription_info.duration || seg;
    if (real > seg + 2) await cota.usa(dia, quem, real - seg);
    return diz(200, { palavras: (r.segments || []).flatMap(s => (s.words || []).filter(w => /[\p{L}\d]/u.test(w.word)).map(w => [w.word, w.start, w.end])) });
  } catch (e) {
    await cota.usa(dia, quem, -seg); const m = String(e && e.message || e); console.log('ia', m.slice(0, 200));
    return /4006|neurons|allocation/i.test(m) ? diz(429, { erro: 'dia' }) : diz(502, { erro: 'modelo' });
  }
}
/* soma os segundos do dia; devolve o motivo quando não cabe mais */
export const conta = (c, dia, quem, s) => {
  if (c.dia !== dia) { c.dia = dia; c.total = 0; c.q = {}; }
  if (s > 0 && (c.q[quem] || 0) + s > PESSOA) return 'pessoa'; if (s > 0 && c.total + s > TODOS) return 'dia';
  c.q[quem] = Math.max(0, (c.q[quem] || 0) + s); c.total = Math.max(0, c.total + s); return '';
};
