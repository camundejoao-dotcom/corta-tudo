"""Abre o yt-dlp dentro do aplicativo.
- Mantém o yt-dlp descompactado e compilado: rodar direto do zip recompila tudo a cada uso.
- Trechos do YouTube: o servidor recusa (403) quem pede o vídeo de uma vez, como o FFmpeg faz. Um servidor local pede
  em pedaços, várias ao mesmo tempo, e entrega ao FFmpeg.
- O trecho é copiado sem recodificar; só o começo, até o primeiro quadro completo, é refeito (acerta).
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
            try:
                if x.startswith(n + '-') and p != d and time.time() - os.stat(p).st_mtime > 3600: shutil.rmtree(p, True)
            except OSError: pass  # outro processo já apagou
    return d

class Recusa(OSError): pass
JUNTOS, PARTE = 4, 2 << 20

def partes(ydl, url, cab, at, fim=None, tot=None):
    """Devolve (tamanho total, tipo, gerador de bytes). Busca até 4 partes ao mesmo tempo e entrega em ordem."""
    import collections, re
    from concurrent.futures import ThreadPoolExecutor
    from yt_dlp.networking import Request
    para = []
    def pega(x, y):
        falhas = 0; d = bytearray()
        while True:
            try:
                r = ydl.urlopen(Request(url, headers={**cab, 'Range': f'bytes={x + len(d)}-{y}', 'Accept-Encoding': 'identity'}))
                try:
                    cr = re.search(r'/(\d+)$', r.headers.get('Content-Range') or '')
                    if r.status != 206 or not cr: raise Recusa('o servidor não aceita pedaços')
                    n = min(y, int(cr[1]) - 1) - x + 1
                    while len(d) < n:
                        if para: raise Recusa('parou')
                        b = r.read(65536)
                        if not b: raise OSError('a conexão caiu')
                        d += b
                    return d, int(cr[1]), r.headers.get('Content-Type')
                finally: r.close()
            except Recusa: raise
            except Exception as e:
                falhas += 1; cod = getattr(e, 'status', None)
                if para or falhas > 3 or cod in (403, 404, 410): e.cod = cod; raise
                time.sleep(falhas)
    lim = lambda y, t: min(y, t - 1 if t else y, fim if fim is not None else y)
    # a primeira é pequena, para responder logo: o FFmpeg costuma ler só o índice e pular para outro ponto
    ex = ThreadPoolExecutor(JUNTOS); fila = collections.deque(); y = lim(at + (256 << 10) - 1, tot); p = y + 1
    def enche():
        nonlocal p
        while p <= ult and len(fila) < JUNTOS: y = min(p + PARTE - 1, ult); fila.append(ex.submit(pega, p, y)); p = y + 1
    if tot: ult = lim(tot - 1, tot); enche()
    try: d, tot, tipo = pega(at, y)
    except BaseException: para.append(1); ex.shutdown(wait=False, cancel_futures=True); raise
    ult = lim(tot - 1, tot)
    def gera():
        try:
            yield d
            while True:
                enche()
                if not fila: return
                yield fila.popleft().result()[0]
        finally: para.append(1); ex.shutdown(wait=False, cancel_futures=True)
    return tot, tipo, gera()

def servidor(ydl, fontes):
    """fontes: [(url, cabeçalhos, tamanho)]. Devolve a porta."""
    import re, threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class H(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'
        def log_message(self, *a): pass
        def do_GET(self):
            self.close_connection = True; url, cab, tot = fontes[int(self.path[1:])]; g = None
            m = re.match(r'bytes=(\d+)-(\d*)', self.headers.get('Range') or 'bytes=0-'); at = int(m[1]); fim = int(m[2]) if m[2] else None
            try: tot, tipo, g = partes(ydl, url, cab, at, fim, tot)
            except Exception as e:
                print(f'[ct] a fonte recusou: {e}', file=sys.stderr, flush=True); self.send_error(getattr(e, 'cod', None) or 502); return
            u = min(fim, tot - 1) if fim is not None else tot - 1
            self.send_response(206); self.send_header('Content-Range', f'bytes {at}-{u}/{tot}'); self.send_header('Content-Length', str(u - at + 1)); self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Type', tipo or 'application/octet-stream'); self.send_header('Connection', 'close'); self.end_headers()
            try:
                while True:
                    try: b = next(g, None)
                    except Exception as e: print(f'[ct] a fonte recusou: {e}', file=sys.stderr, flush=True); return
                    if b is None: return
                    self.wfile.write(b)
            except OSError: pass  # o FFmpeg já tem o que queria
            finally: g.close()
    s = ThreadingHTTPServer(('127.0.0.1', 0), H); s.daemon_threads = True; threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_address[1]

def inteiro_rapido():
    """Download do vídeo inteiro também em partes simultâneas, quando o site trabalha em pedaços (YouTube)."""
    from yt_dlp.downloader.http import HttpFD
    orig = HttpFD.real_download
    def novo(self, nome, info):
        if not (info.get('downloader_options') or {}).get('http_chunk_size') or self.params.get('test') or nome == '-': return orig(self, nome, info)
        try:
            t0 = time.time(); ult = 0; n = 0; tot, _, g = partes(self.ydl, info['url'], dict(info.get('http_headers') or {}), 0, None, info.get('filesize'))
            d = {'filename': nome, 'tmpfilename': nome, 'total_bytes': tot}
            with open(nome, 'wb') as f:
                for b in g:
                    f.write(b); n += len(b); ag = time.time(); v = n / max(.001, ag - t0)
                    if ag - ult > .3: ult = ag; self._hook_progress({**d, 'status': 'downloading', 'downloaded_bytes': n, 'speed': v, 'eta': int((tot - n) / v), 'elapsed': ag - t0}, info)
            if n != tot: raise OSError('veio incompleto')
            self._hook_progress({**d, 'status': 'finished', 'downloaded_bytes': n, 'elapsed': time.time() - t0}, info); return True
        except Exception as e:
            print(f'[ct] partes simultâneas falharam ({e}); baixando do jeito comum', file=sys.stderr, flush=True)
            try: os.unlink(nome)
            except OSError: pass
            return orig(self, nome, info)
    HttpFD.real_download = novo

def acerta(bin, f, ext):
    """O trecho vem copiado, sem recodificar, e por isso começa no quadro completo anterior ao ponto pedido. Recodifica só
    do ponto pedido até o próximo quadro completo e cola o resto intacto. Devolve 0 se deu certo."""
    import json, subprocess
    ff, fp = os.path.join(bin, 'ffmpeg'), os.path.join(bin, 'ffprobe'); base = f + '.ct'; cab, cauda, lista, out = base + '1.ts', base + '2.ts', base + '.txt', base + '.' + ext
    B = [ff, '-hide_banner', '-nostdin', '-y']; X = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p']; fim = ['-movflags', '+faststart'] if ext == 'mp4' else []
    sonda = lambda *a: json.loads(subprocess.run([fp, '-v', 'error', '-of', 'json', *a], capture_output=True, text=True).stdout or '{}')
    def troca(): d = os.path.splitext(f)[0] + '.' + ext; os.unlink(f); os.replace(out, d); return 0
    try:
        v = next((s for s in sonda('-show_streams', f).get('streams', []) if s['codec_type'] == 'video'), None)
        if not v: return 0
        tem = sonda('-show_format', f)['format']; dur = float(tem['duration'])
        pk = [(float(p['pts_time']), 'K' in p['flags']) for p in sonda('-select_streams', 'v:0', '-show_entries', 'packet=pts_time,flags', '-read_intervals', '%+40', f).get('packets', []) if 'pts_time' in p]
        if not pk: return 1
        limpo = min(t for t, _ in pk) > -.03; ks = [t for t, c in pk if c and t > .03]
        if limpo and ext == 'mp4': return 0
        if limpo: r = subprocess.call(B + ['-i', f, '-map', '0', '-c', 'copy', out]); return r or troca()
        k = None
        if v['codec_name'] == 'h264' and v.get('pix_fmt') == 'yuv420p':
            # só dá para colar num quadro IDR: nos outros (GOP aberto) a imagem seguinte ainda depende do que veio antes
            l = subprocess.run([ff, '-v', 'error', '-nostdin', '-copyts', '-i', f, '-t', '40', '-map', '0:v:0', '-c', 'copy', '-bsf:v', 'filter_units=pass_types=5', '-f', 'framecrc', '-'], capture_output=True, text=True).stdout.splitlines()
            tb = next((x.split()[-1].split('/') for x in l if x.startswith('#tb 0')), None)
            idr = [int(x.split(',')[2]) * int(tb[0]) / int(tb[1]) for x in l if x[:1] == '0'] if tb else []
            k = next((t for t in ks if any(abs(t - i) < .002 for i in idr)), None); k2 = next((t for t in ks if k and t > k), dur)
        if k and k < dur - .1:
            num, den = map(int, v['r_frame_rate'].split('/')); q = den / num
            r = subprocess.call(B + ['-i', f, '-map', '0:v:0', '-t', f'{k - q / 2:.6f}', *X, '-profile:v', {'Constrained Baseline': 'baseline', 'Baseline': 'baseline', 'Main': 'main'}.get(v.get('profile'), 'high'), *(['-bf', '0'] if not v.get('has_b_frames') else ['-bf', '2', '-b_strategy', '0', '-x264-params', 'b-pyramid=' + ('none' if v['has_b_frames'] == 1 else 'normal')]), *(['-level:v', str(v['level'] / 10)] if v.get('level', 0) > 9 else []), '-refs', '4', '-fps_mode', 'passthrough', '-muxdelay', '0', '-muxpreload', '0', cab])
            r = r or subprocess.call(B + ['-ss', f'{k + min(.5, (k2 - k) / 2):.6f}', '-i', f, '-map', '0:v:0', '-c', 'copy', '-bsf:v', 'h264_mp4toannexb,dump_extra=freq=keyframe', '-muxdelay', '0', '-muxpreload', '0', cauda])
            if not r:
                with open(lista, 'w') as h: h.write(f"ffconcat version 1.0\nfile '{os.path.basename(cab)}'\nduration {k:.6f}\nfile '{os.path.basename(cauda)}'\n")
                r = subprocess.call(B + ['-f', 'concat', '-safe', '0', '-i', lista, '-i', f, '-map', '0:v:0', '-map', '1:a?', '-map', '1:s?', '-c', 'copy', *fim, out])
            # confere a emenda e um salto para depois dela antes de entregar
            limpa = lambda a, t: not subprocess.run([ff, '-v', 'error', '-nostdin', '-ss', f'{max(0, a):.3f}', '-i', out, '-t', str(t), '-map', '0:v:0', '-f', 'null', '-'], capture_output=True).stderr.strip()
            if not r and abs(float(sonda('-show_format', out)['format']['duration']) - dur) < .3 and limpa(k - .5, 1.5) and limpa((k + k2) / 2 + k2 - k, .5): return troca()
        print('[ct] recodificando o trecho', file=sys.stderr, flush=True)
        r = subprocess.call(B + ['-i', f, '-map', '0:v:0', '-map', '0:a?', *X, '-c:a', 'copy', *fim, out]); return r or troca()
    finally:
        for x in (cab, cauda, lista, out):
            try: os.unlink(x)
            except OSError: pass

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
            if p and f.get('protocol') in ('http', 'https'): troca.append(len(fontes)); fontes.append((f['url'], dict(f.get('http_headers') or info.get('http_headers') or {}), f.get('filesize')))
            else: troca.append(None)
        if fontes:
            porta = servidor(self.ydl, fontes); n = [f if k is None else {**f, 'url': f'http://127.0.0.1:{porta}/{k}', 'http_headers': {}} for f, k in zip(fs, troca)]
            info = {**info, 'http_headers': {}, 'requested_formats': n} if info.get('requested_formats') else {**info, **n[0]}
        r = orig(self, tmp, info)
        if r: falhou.append(r)
        return r
    FFmpegFD._call_downloader = novo; inteiro_rapido()
    corte = None
    if '--ct-corte' in a: i = a.index('--ct-corte'); corte = a[i + 1]; a = a[:i] + a[i + 2:]
    def termina(cod):
        if cod or not corte: return cod
        d = os.path.dirname(a[a.index('-o') + 1]); l = [os.path.join(d, x) for x in os.listdir(d)]; l = [x for x in l if os.path.isfile(x)]
        return acerta(a[a.index('--ffmpeg-location') + 1], max(l, key=os.path.getsize), corte) if l else 1
    def roda(x):
        try: yt_dlp.main(x)
        except SystemExit as e: return e.code if isinstance(e.code, int) else 1 if e.code else 0
        return 0
    cod = roda(a)
    if not cod or not falhou or '--download-sections' not in a: return termina(cod)
    print('[ct] o trecho falhou; baixando inteiro para cortar aqui', file=sys.stderr, flush=True)
    b, i, sec = [], 0, None
    while i < len(a):
        if a[i] == '--download-sections': sec = a[i + 1]; i += 2
        elif a[i] == '-o': d, n = os.path.split(a[i + 1]); b += ['-o', os.path.join(d, 'inteiro', n)]; i += 2
        else: b.append(a[i]); i += 1
    cod = roda(b)
    if cod: return cod
    import subprocess
    t = os.path.join(d, 'inteiro'); n = max(os.listdir(t), key=lambda x: os.path.getsize(os.path.join(t, x))); ini, fim = map(float, sec.lstrip('*').split('-'))
    cod = subprocess.call([os.path.join(a[a.index('--ffmpeg-location') + 1], 'ffmpeg'), '-hide_banner', '-nostdin', '-y', '-ss', str(ini), '-t', str(fim - ini), '-i', os.path.join(t, n), *([] if '-x' in a else ['-c', 'copy']), os.path.join(d, n)])
    shutil.rmtree(t, True); return termina(cod)

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
