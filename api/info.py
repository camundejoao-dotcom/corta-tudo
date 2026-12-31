import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _comum import Base, aceito, assina


def busca(url):
    os.environ.setdefault('HOME', '/tmp')
    import yt_dlp
    o = {'quiet': True, 'no_warnings': True, 'noplaylist': True, 'extract_flat': 'in_playlist', 'playlistend': 100, 'cachedir': False, 'skip_download': True, 'socket_timeout': 20}
    try:
        import deno
        o['js_runtimes'] = {'deno': {'path': deno.find_deno_bin()}}
    except Exception:
        pass
    with yt_dlp.YoutubeDL(o) as y:
        i = y.sanitize_info(y.extract_info(url, download=False))
    r = {k: i.get(k) for k in ('title', 'uploader', 'channel', 'duration', 'thumbnail', 'webpage_url')}
    if i.get('entries') is not None:
        r['entries'] = [{k: e.get(k) for k in ('title', 'url', 'webpage_url', 'duration')} for e in i['entries'] if e]
        return r
    r['formats'] = []
    for f in i.get('formats') or [i]:
        if not f.get('url') or (f.get('protocol') or 'https') not in ('http', 'https'):
            continue
        g = {k: f.get(k) for k in ('ext', 'protocol', 'width', 'height', 'vcodec', 'acodec', 'abr', 'tbr', 'filesize', 'filesize_approx')}
        g['url'] = f['url']; g['t'] = assina(f['url'], {k: v for k, v in (f.get('http_headers') or {}).items() if k in ('User-Agent', 'Referer', 'Accept')})
        r['formats'].append(g)
    return r


class handler(Base):
    def faz(self, q):
        if not aceito(q.get('url', '')):
            return self.json(400, {'erro': 'Unsupported URL'})
        self.json(200, busca(q['url']))
