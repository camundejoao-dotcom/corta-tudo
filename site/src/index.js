// Entrega o site do Corta Tudo direto da branch "site" do GitHub. Publicar uma versão nova lá já atualiza o site: não precisa mexer aqui de novo.
import { DurableObject } from 'cloudflare:workers';
import { legenda, conta } from './legenda.js';
const RAIZ = 'https://raw.githubusercontent.com/camundejoao-dotcom/corta-tudo/';
const NPM = 'https://cdn.jsdelivr.net/npm/';
const TIPO = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', ttf: 'font/ttf', woff2: 'font/woff2' };

export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname === '/legenda') return legenda(req, env);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    let p = new URL(req.url).pathname; if (p === '/') p = '/index.html';
    const tipo = TIPO[p.split('.').pop()];
    if (!tipo || !/^(\/[\w-][\w.-]*)+$/.test(p)) return new Response('Página não encontrada', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    try {
      // versao.json diz o commit dos arquivos, para uma visita nunca misturar duas versões, e de onde vêm as bibliotecas grandes (FFmpeg e Whisper, direto do npm)
      const v = await (await fetch(RAIZ + 'site/versao.json', { cf: { cacheTtl: 60 } })).json(); if (!/^[0-9a-f]{40}$/.test(v.commit)) throw 0;
      const lib = Object.hasOwn(v.libs, p) && v.libs[p]; if (lib && !/^[@\w./-]+$/.test(lib)) throw 0;
      const r = await fetch(lib ? NPM + lib : RAIZ + v.commit + p, { cf: { cacheTtl: 604800, cacheEverything: true } });
      if (r.status === 404) return new Response('Página não encontrada', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      if (!r.ok) throw 0;
      const novo = p === '/index.html' || p === '/sw.js';
      return new Response(r.body, { headers: { 'Content-Type': tipo, 'Cache-Control': novo ? 'no-cache' : 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' } });
    } catch { return new Response('O site está indisponível agora. Tente de novo em um minuto.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  }
};

/** Quantos segundos de legenda já foram usados hoje. Zera sozinho quando o dia (UTC) vira. */
export class Cota extends DurableObject {
  async usa(dia, quem, s) { const c = await this.ctx.storage.get('c') || {}, r = conta(c, dia, quem, s); if (!r) await this.ctx.storage.put('c', c); return r; }
}
