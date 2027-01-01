"""Abre o yt-dlp dentro do aplicativo.
- Mantém o yt-dlp descompactado e compilado: rodar direto do zip recompila tudo a cada uso.
- Trechos do YouTube: o servidor recusa (403) quem pede o vídeo de uma vez, como o FFmpeg faz. Um servidor local pede
  em pedaços, do mesmo jeito que o yt-dlp, e entrega ao FFmpeg.
- Se o trecho ainda assim falhar, baixa o vídeo inteiro e corta no aparelho."""
import os, shutil, sys, time

def pasta():
    z = os.environ['CT_ZIP']; s = os.stat(z); d = f'{z}-{s.st_mtime_ns}-{s.st_size}'
    if not os.path.exists(d):
        import zipfile
        t = f'{d}~{os.getpid()}'
        with zipfile.ZipFile(z) as f: f.extractall(t)
        try: os.rename(t, d)
        except OSError: shutil.rmtree(t, True)  # outro processo terminou antes
        b, n = os.path.split(z)
        for x in os.listdir(b):
            p = os.path.join(b, x)
            if x.startswith(n + '-') and p != d and time.time() - os.stat(p).st_mtime > 3600: shutil.rmtree(p, True)
    return d

def servidor(ydl, fontes):
    """fontes: [(url, cabeçalhos, pedaço, tamanho)]. Devolve a porta."""
    import re, threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from yt_dlp.networking import Request
    class H(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'
        def log_message(self, *a): pass
        def do_GET(self):
            self.close_connection = True; url, cab, ped, tot = fontes[int(self.path[1:])]
            m = re.match(r'bytes=(\d+)-(\d*)', self.headers.get('Range') or 'bytes=0-'); at = int(m[1]); fim = int(m[2]) if m[2] else None; abriu = False; falhas = 0
            while True:
                if tot and at >= tot or fim is not None and at > fim: return
                ate = at + ped - 1
                if tot: ate = min(ate, tot - 1)
                if fim is not None: ate = min(ate, fim)
                try:
                    r = ydl.urlopen(Request(url, headers={**cab, 'Range': f'bytes={at}-{ate}', 'Accept-Encoding': 'identity'}))
                    try:
                        cr = re.search(r'/(\d+)$', r.headers.get('Content-Range') or '')
                        if r.status != 206 or not cr: raise OSError('o servidor não aceita pedaços')
                        tot = int(cr[1])
                        if not abriu:
                            u = min(fim, tot - 1) if fim is not None else tot - 1; abriu = True
                            self.send_response(206); self.send_header('Content-Range', f'bytes {at}-{u}/{tot}'); self.send_header('Content-Length', str(u - at + 1)); self.send_header('Accept-Ranges', 'bytes')
                            self.send_header('Content-Type', r.headers.get('Content-Type') or 'application/octet-stream'); self.send_header('Connection', 'close'); self.end_headers()
                        while b := r.read(65536):
                            try: self.wfile.write(b)
                            except OSError: return  # o FFmpeg já tem o que queria
                            at += len(b); falhas = 0
                    finally: r.close()
                except Exception as e:
                    falhas += 1; cod = getattr(e, 'status', None)
                    if falhas < 4 and cod not in (403, 404, 410): time.sleep(falhas); continue
                    print(f'[ct] a fonte recusou: {e}', file=sys.stderr, flush=True)
                    if not abriu: self.send_error(cod or 502)
                    return
    s = ThreadingHTTPServer(('127.0.0.1', 0), H); s.daemon_threads = True; threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_address[1]

def js_rapido():
    """Passa os desafios do YouTube ao motor do WebView (Js.java). O QuickJS fica de reserva."""
    try: from yt_dlp.extractor.youtube.jsc._builtin.quickjs import QuickJSJCP as Q
    except Exception: return
    import json, tempfile
    lento = Q._run_js_runtime
    def roda(self, codigo):
        f, n = tempfile.mkstemp('.js', 'ct-'); r = n + '.r'
        try:
            with os.fdopen(f, 'w', encoding='utf-8') as h: h.write(codigo)
            print(f'[ct-js] {n}', file=sys.stderr, flush=True); fim = time.time() + 65
            while time.time() < fim:
                if os.path.exists(r):
                    with open(r, encoding='utf-8') as h: s = h.read()
                    if s:
                        if json.loads(s).get('type') != 'error': return s
                    break
                time.sleep(.02)
        except Exception: pass
        finally:
            for x in (n, r):
                try: os.unlink(x)
                except OSError: pass
        return lento(self, codigo)
    Q._run_js_runtime = roda

def espera():
    """Carrega tudo e aguarda os argumentos na entrada. Devolve None se o aplicativo fechar ou demorar demais."""
    import json, select, yt_dlp
    with yt_dlp.YoutubeDL({'quiet': True, 'no_warnings': True}) as y:
        for n in ('Youtube', 'Instagram'): y.get_info_extractor(n)
    if not select.select([sys.stdin], [], [], 900)[0]: return None
    l = sys.stdin.readline(); return json.loads(l) if l.strip() else None

def main(a):
    sys.path.insert(0, pasta())
    if a == ['--ct-espera']:
        a = espera()
        if a is None: return 0
    if a == ['--ct-prepara']:
        import compileall
        compileall.compile_dir(sys.path[0], quiet=2); return 0
    if '--ct-url' in a:  # a busca guardada pode já ter sido apagada
        i = a.index('--load-info-json'); a = a[:i] + (a[i:i + 2] if os.path.exists(a[i + 1]) else ['--', a[-1]])
    import yt_dlp
    if os.environ.get('CT_JS'): js_rapido()
    from yt_dlp.downloader.external import FFmpegFD
    falhou = []; orig = FFmpegFD._call_downloader
    def novo(self, tmp, info):
        fs = info.get('requested_formats') or [info]; fontes = []; troca = []
        for f in fs:
            p = (f.get('downloader_options') or {}).get('http_chunk_size')
            if p and f.get('protocol') in ('http', 'https'): troca.append(len(fontes)); fontes.append((f['url'], dict(f.get('http_headers') or info.get('http_headers') or {}), p, f.get('filesize')))
            else: troca.append(None)
        if fontes:
            porta = servidor(self.ydl, fontes); n = [f if k is None else {**f, 'url': f'http://127.0.0.1:{porta}/{k}', 'http_headers': {}} for f, k in zip(fs, troca)]
            info = {**info, 'http_headers': {}, 'requested_formats': n} if info.get('requested_formats') else {**info, **n[0]}
        r = orig(self, tmp, info)
        if r: falhou.append(r)
        return r
    FFmpegFD._call_downloader = novo
    def roda(x):
        try: yt_dlp.main(x)
        except SystemExit as e: return e.code if isinstance(e.code, int) else 1 if e.code else 0
        return 0
    cod = roda(a)
    if not cod or not falhou or '--download-sections' not in a: return cod
    print('[ct] o trecho falhou; baixando inteiro para cortar aqui', file=sys.stderr, flush=True)
    b, i, sec, enc = [], 0, None, ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k']
    while i < len(a):
        if a[i] == '--download-sections': sec = a[i + 1]; i += 2
        elif a[i] == '--downloader-args': i += 2
        elif a[i] == '--force-keyframes-at-cuts': i += 1
        elif a[i] == '-o': d, n = os.path.split(a[i + 1]); b += ['-o', os.path.join(d, 'inteiro', n)]; i += 2
        else: b.append(a[i]); i += 1
    cod = roda(b)
    if cod: return cod
    import subprocess
    t = os.path.join(d, 'inteiro'); n = max(os.listdir(t), key=lambda x: os.path.getsize(os.path.join(t, x))); ini, fim = map(float, sec.lstrip('*').split('-'))
    cod = subprocess.call([os.path.join(a[a.index('--ffmpeg-location') + 1], 'ffmpeg'), '-hide_banner', '-nostdin', '-y', '-ss', str(ini), '-t', str(fim - ini), '-i', os.path.join(t, n), *([] if '-x' in a else enc), os.path.join(d, n)])
    shutil.rmtree(t, True); return cod

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
