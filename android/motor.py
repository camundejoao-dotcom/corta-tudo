"""Monta android/lib e o motor.zip a partir dos pacotes públicos (Maven Central, PyPI, whisper.cpp).
uso: motor.py <library.aar> <ffmpeg.aar> <pasta com wheels do yt-dlp e yt-dlp-ejs> <silero.bin> <saída>
Só entram as bibliotecas que o FFmpeg e o Python realmente carregam."""
import io, os, re, stat, sys, zipfile
from elftools.elf.elffile import ELFFile
lib, ff, wh, silero, out = sys.argv[1:]
A = os.environ.get('ABI', 'arm64-v8a')  # x86_64 serve para testar no emulador
ABI = f'jni/{A}/'
os.makedirs(out + '/lib/' + A, exist_ok=True)
def abre(aar, nome): return zipfile.ZipFile(io.BytesIO(zipfile.ZipFile(aar).read(ABI + nome)))
def arvore(z):
    d, l = {}, {}
    for i in z.infolist():
        if i.is_dir(): continue
        (l if stat.S_ISLNK(i.external_attr >> 16) else d)[i.filename] = z.read(i)
    for n, a in l.items():
        for _ in range(9):
            alvo = os.path.normpath(os.path.join(os.path.dirname(n), a.decode()))
            if alvo in d: d[n] = d[alvo]; break
            if alvo not in l: break
            n2, a = alvo, l[alvo]; 
    return d
def precisa(b):
    e = ELFFile(io.BytesIO(b)); s = e.get_section_by_name('.dynamic')
    return [t.needed for t in s.iter_tags() if t.entry.d_tag == 'DT_NEEDED']
py, fm = arvore(abre(lib, 'libpython.zip.so')), arvore(abre(ff, 'libffmpeg.zip.so'))
libs = {}
for t in (fm, py):  # a versão do Python vence, como no pacote original
    for n, b in t.items():
        if re.fullmatch(r'usr/lib/[^/]+\.so[^/]*', n): libs[n[8:]] = b
za, zf = zipfile.ZipFile(lib), zipfile.ZipFile(ff)
bins = {'libpython.so': za.read(ABI + 'libpython.so'), 'libqjs.so': za.read(ABI + 'libqjs.so'), 'libffmpeg.so': zf.read(ABI + 'libffmpeg.so'), 'libffprobe.so': zf.read(ABI + 'libffprobe.so')}
for n, b in bins.items(): open(f'{out}/lib/{A}/{n}', 'wb').write(b)
FORA = re.compile(r'/(test|tests|idlelib|tkinter|turtledemo|ensurepip|lib2to3|pydoc_data|__pycache__|config-3[^/]*|venv)/|\.(pyc|a|h|pyi)$|/(turtle|pydoc|doctest|pickletools)\.py$')
arq = {n: b for n, b in py.items() if not re.fullmatch(r'usr/lib/[^/]+\.so[^/]*', n) and not FORA.search(n)}
# estas são do próprio Android: as cópias do pacote só servem para compilar e esconderiam as verdadeiras
for n in ('libandroid.so', 'libmediandk.so', 'libOpenSLES.so', 'liblog.so'): libs.pop(n, None)
fila = [x for b in list(bins.values()) + [b for n, b in arq.items() if '.so' in n and b[:4] == b'\x7fELF'] for x in precisa(b)]
usa, sistema = {}, set()
while fila:
    n = fila.pop()
    if n in usa: continue
    if n in libs: usa[n] = libs[n]; fila += precisa(libs[n])
    else: sistema.add(n)
print('do sistema:', sorted(sistema)); print('fora:', len(libs) - len(usa), 'dentro:', len(usa))
for n, b in usa.items(): arq['usr/lib/' + n] = b
arq['usr/silero.bin'] = open(silero, 'rb').read()
yt = io.BytesIO(b'#!/usr/bin/env python3\n'); yt.seek(0, 2)
with zipfile.ZipFile(yt, 'a', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.writestr('__main__.py', 'import sys\nimport yt_dlp\nif __name__ == "__main__":\n    yt_dlp.main()\n')
    for w in sorted(os.listdir(wh)):
        for i in zipfile.ZipFile(wh + '/' + w).infolist():
            if re.match(r'yt_dlp(_ejs)?/', i.filename): z.writestr(i.filename, zipfile.ZipFile(wh + '/' + w).read(i))
arq['yt-dlp'] = yt.getvalue()
with zipfile.ZipFile(out + '/motor.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n in sorted(arq): z.writestr(n, arq[n])
print('motor.zip %.1f MB, descompactado %.1f MB' % (os.path.getsize(out + '/motor.zip') / 1e6, sum(map(len, arq.values())) / 1e6))
