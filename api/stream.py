import os, re, sys, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from _comum import PEDACO, Base, abre


class handler(Base):
    def faz(self, q):
        url, heads = abre(q.get('t', ''))
        m = re.fullmatch(r'(\d+)-(\d+)', self.headers.get('X-Faixa', ''))
        a = int(m[1]) if m else 0
        b = min(int(m[2]) if m else a + PEDACO - 1, a + PEDACO - 1)
        r = urllib.request.urlopen(urllib.request.Request(url, headers={**heads, 'Range': f'bytes={a}-{b}'}), timeout=30)
        with r:
            cr = re.search(r'/(\d+)$', r.headers.get('Content-Range', ''))
            if r.status != 206 and a:
                raise OSError('O site não aceita baixar em pedaços.')
            d = r.read(PEDACO)
            tot = cr[1] if cr else r.headers.get('Content-Length', '')
        self.send_response(200); self.cors()
        self.send_header('Content-Type', 'application/octet-stream'); self.send_header('Content-Length', str(len(d)))
        self.send_header('X-Total', tot); self.end_headers(); self.wfile.write(d)
