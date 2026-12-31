"""SENHA=... python servidor.py [porta]: site e servidor juntos no seu computador (rode VERCEL=1 npm run build antes)."""
import os, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
R = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, R + '/api')
import info, stream


class H(SimpleHTTPRequestHandler):
    def _api(self):
        c = {'/api/info': info.handler, '/api/stream': stream.handler}.get(self.path.split('?')[0])
        if c: self.__class__ = type('X', (c,), {})
        return c
    def do_GET(self):
        self.do_GET() if self._api() else super().do_GET()


P = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
print(f'http://localhost:{P}')
ThreadingHTTPServer(('127.0.0.1', P), partial(H, directory=R + '/dist/site')).serve_forever()
