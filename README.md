# Corta Tudo

Baixa vídeos do YouTube e do Instagram (inteiros ou só um trecho) e faz cortes com legenda. Funciona como aplicativo Android e como site, com a mesma interface.

- **Baixar:** cole o link, escolha o trecho, o formato e a qualidade.
- **Editar:** dividir, inserir um vídeo ou foto no meio, cobrir a imagem mantendo a fala, velocidade, volume, enquadramento, textos, música que abaixa com a voz, tirar silêncios, dividir em partes, formatos 9:16, 1:1, 4:5 e 16:9.
- **Legendas:** Whisper palavra por palavra, com cinco estilos. No aplicativo roda no próprio aparelho; no site vai pela nuvem por padrão (só o som é enviado) ou fica só no aparelho, se a pessoa preferir. Dá para corrigir o texto, cortar o vídeo pela frase e salvar em `.srt`.

## Onde cada coisa roda

| | Aplicativo | Site |
|---|---|---|
| Edição e exportação | FFmpeg nativo | FFmpeg em WebAssembly, mais lento |
| Legendas | whisper.cpp | Workers AI (Whisper Large v3 Turbo) ou transformers.js |
| Baixar por link | yt-dlp no celular | precisa do servidor em `api/` |

O YouTube costuma bloquear servidores em nuvem. Por isso o download pelo site pode falhar em vídeos que o aplicativo baixa normalmente.

## Site

[![Publicar na Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/camundejoao-dotcom/corta-tudo)

`site/src/index.js` é um Worker pequeno (configurado em `wrangler.jsonc`) que entrega o site direto da branch `site`. Ele é publicado uma vez só; depois, `dev/publica-site.sh` envia a versão nova e o site se atualiza em cerca de um minuto.

`site/src/legenda.js` é o servidor das legendas: usa o Workers AI da mesma conta, não guarda áudio nem texto e limita cada pessoa a 1 hora por dia e o total a 200 minutos, para caber no plano grátis. `node dev/teste-legenda.mjs` confere essas regras.

No computador: `npm install && npm run build` gera `dist/site`, que também serve em qualquer hospedagem estática.

### Baixar por link no site (opcional)

O site sozinho edita, legenda e exporta. Para baixar por link ele precisa das duas funções em Python de `api/`, prontas para a Vercel. Crie lá a variável `SENHA` (sem ela o servidor recusa tudo) e ponha endereço e senha nos Ajustes do site. Para testar: `pip install -r requirements.txt && VERCEL=1 npm run build && SENHA=umasenha python servidor.py`.

## Aplicativo

1. `android/whisper.sh` compila o whisper.cpp (precisa do NDK).
2. `android/motor.py` junta Python, yt-dlp e FFmpeg em um pacote enxuto.
   `android/ct.py` abre o yt-dlp: mantém-no compilado e, nos trechos do YouTube, pede o vídeo em pedaços, porque o servidor recusa o pedido único do FFmpeg.
3. `android/build.sh` gera `dist/corta-tudo.apk`.

### Atualizações

O aplicativo procura versões novas na branch `download` ao abrir, no máximo uma vez por hora, e mostra um aviso com o botão Atualizar. Só aceita o que estiver assinado com a chave do APK.

- **Mudou só `web/`:** o app troca as páginas e reinicia, sem instalar nada.
- **Mudou a parte Android:** o app baixa o APK e instala por cima; o Android pode pedir uma confirmação.

Para publicar: aumente `version` e `build` no `package.json`, rode `android/build.sh` e depois `android/pacote.sh PASTA "O que mudou" APK_MINIMO`, e envie a pasta para a branch `download`. O yt-dlp se atualiza sozinho, uma vez por dia.

O início de cada arquivo diz o que ele precisa. A chave de assinatura nunca vai para o repositório.

## Testes

`npm test -- <pasta>` renderiza de verdade e confere duração e quadros. A pasta precisa de `a.mp4`, `b.mp4`, `c.png` e `m.mp3`.

## Licença

GPL-3.0, por causa do FFmpeg com x264. As fontes têm licença OFL (`LICENCAS/`). Use só com conteúdo que você tem direito de baixar e publicar.
