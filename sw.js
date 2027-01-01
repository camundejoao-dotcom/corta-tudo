/* Guarda o site para abrir sem internet. Arquivos grandes entram quando são usados. */
const V = 'ct-1.9.2-mycjxz6h';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(['./', 'app.css', 'bricolage.woff2', 'core.js', 'ponte.js', 'app.js', 'editor.js', 'icone.svg']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ct-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return; e.respondWith(caches.open(V).then(async c => { const k = e.request.mode === 'navigate' ? './' : e.request, h = await c.match(k); if (h) return h; const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(k, r.clone()); return r; })); });
