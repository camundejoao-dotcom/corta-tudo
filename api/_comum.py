"""Servidor de download do site: lê o link com o yt-dlp e repassa os arquivos em pedaços.
Precisa da variável SENHA. Sem ela, recusa tudo: um repassador aberto seria usado por estranhos."""
import base64, hashlib, hmac, json, os, time, urllib.request
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

SENHA = os.environ.get('SENHA', '')
SITES = ('youtube.com', 'youtu.be', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'facebook.com', 'fb.watch', 'vimeo.com')
PEDACO = 4_000_000


def aceito(url):
    u = urlparse(url)
    h = (u.hostname or '').lower()
    return u.scheme in ('http', 'https') and any(h == s or h.endswith('.' + s) for s in SITES)


def _ass(b):
    return hmac.new(hashlib.sha256(b'ct1' + SENHA.encode()).digest(), b, hashlib.sha256).digest()[:18]


def assina(url, heads):
    b = json.dumps([url, heads, int(time.time()) + 6 * 3600]).encode()
    return base64.urlsafe_b64encode(_ass(b) + b).decode()


def abre(t):
    b = base64.urlsafe_b64decode(t)
    if not hmac.compare_digest(b[:18], _ass(b[18:])):
        raise ValueError('assinatura')
    url, heads, ate = json.loads(b[18:])
    if ate < time.time():
        raise ValueError('vencido')
    return url, heads


class Base(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'X-Senha, X-Faixa')
        self.send_header('Access-Control-Expose-Headers', 'X-Total')
        self.send_header('Cache-Control', 'no-store')

    def json(self, k, o):
        b = json.dumps(o).encode()
        self.send_response(k); self.cors()
        self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b)))
        self.end_headers(); self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header('Access-Control-Max-Age', '86400'); self.end_headers()

    def do_GET(self):
        if not SENHA:
            return self.json(503, {'erro': 'O servidor está sem a variável SENHA.'})
        if not hmac.compare_digest(self.headers.get('X-Senha', '').encode('latin-1', 'ignore'), SENHA.encode()):
            time.sleep(1)
            return self.json(401, {'erro': 'Senha do servidor errada. Confira nos Ajustes.'})
        q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
        try:
            self.faz(q)
        except Exception as e:
            self.json(502, {'erro': str(e)[-600:]})

    def log_message(self, *a):
        pass
