// regras do servidor de legendas, sem a Cloudflare: node dev/teste-legenda.mjs
import A from 'node:assert/strict'; import { legenda, conta } from '../site/src/legenda.js';
const c = {}, pedidos = []; let cai = false;
const env = { COTA: { idFromName: x => x, get: () => ({ usa: async (...a) => conta(c, ...a) }) }, AI: { run: async (m, a) => { pedidos.push(a); if (cai) throw new Error('falhou'); return { transcription_info: { duration: 30 }, segments: [{ words: [{ word: ' Olá', start: 0, end: .5 }] }] }; } } };
const pede = (o = {}) => legenda(new Request('https://x/legenda?s=' + (o.s || 30) + '&l=pt', { method: o.m || 'POST', body: o.m ? undefined : o.b || 'A'.repeat(400), headers: { Origin: o.o || 'https://corta-tudo.lancealance.workers.dev', 'CF-Connecting-IP': o.ip || '1.1.1.1' } }), env);
let r = await pede(); A.equal(r.status, 200); A.deepEqual((await r.json()).palavras, [[' Olá', 0, .5]]); A.equal(pedidos[0].language, 'pt'); A.equal(c.total, 30);
A.equal((await pede({ o: 'https://outro.com' })).status, 403); A.equal((await pede({ o: 'null', m: 'OPTIONS' })).headers.get('Access-Control-Allow-Origin'), '*'); A.equal((await pede({ s: 500 })).status, 400); A.equal((await pede({ b: '<html>'.repeat(50) })).status, 400); A.equal((await pede({ m: 'OPTIONS' })).status, 204); A.equal(pedidos.length, 1);
cai = true; A.equal((await pede()).status, 502); A.equal(c.total, 30, 'falha não gasta cota'); cai = false;
for (let i = 1; i < 120; i++) await pede(); A.equal((await (await pede()).json()).erro, 'pessoa'); A.equal((await pede({ ip: '2.2.2.2' })).status, 200);
for (let k = 3; k < 9; k++) for (let i = 0; i < 120; i++) await pede({ ip: k + '.0.0.0' }); A.equal((await (await pede({ ip: '9.9.9.9' })).json()).erro, 'dia'); A.ok(c.total <= 12000);
A.equal(conta(c, 'amanhã', 'x', 30), ''); A.equal(c.total, 30); console.log('ok legenda na nuvem: origem, tamanho, cota e virada do dia');
