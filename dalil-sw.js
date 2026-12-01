/* عامل الخدمة لدليل قطاع الشباب والرياضة: الشبكة أولًا (لتصل التحديثات) ثم النسخة المحفوظة دون إنترنت */
const SCOPE = self.registration.scope;
const CACHE = 'dalil-v1::' + SCOPE;
const EXTRA = ['dalil.webmanifest', 'dalil-icon-180.png', 'dalil-icon-192.png', 'dalil-icon-512.png', 'dalil-icon-maskable-512.png', 'dalil-data.json'];
const clean = u => { const x = new URL(u); return x.origin + x.pathname; };

async function save(key, res) {
  if (res && res.ok) { const c = await caches.open(CACHE); await c.put(key, res.clone()); }
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const get = async u => {
      const r = await fetch(u, { cache: 'reload' });
      if (!r.ok) throw new Error(r.status);
      await save(clean(u), r);
    };
    await get(SCOPE); // صفحة البرنامج ضرورية
    await Promise.all(EXTRA.map(f => get(new URL(f, self.location).href).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // لا تُحذف إلا مخازن هذا الدليل القديمة، دون المساس بتطبيقات أخرى على الموقع
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('dalil-') && k.endsWith('::' + SCOPE) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.searchParams.has('upd')) return; // فحص التحديث يذهب إلى الشبكة مباشرة
  const name = url.pathname.split('/').pop();
  const mine = req.mode === 'navigate' || clean(req.url) === clean(SCOPE) || EXTRA.includes(name);
  if (!mine) return;
  const key = clean(req.url);
  const net = (async () => {
    let r = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
    if (r.redirected) r = new Response(await r.blob(), { status: r.status, headers: r.headers });
    await save(key, r);
    return r;
  })();
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const cached = await caches.match(key, { cacheName: CACHE });
    if (!cached) return net.catch(() => new Response('', { status: 504 }));
    // مع شبكة بطيئة تُعرض النسخة المحفوظة بعد 4 ثوانٍ ويستمر الجلب في الخلفية
    const slow = new Promise(ok => setTimeout(() => ok(cached.clone()), 4000));
    return Promise.race([net.then(r => (r.ok ? r : cached.clone())).catch(() => cached.clone()), slow]);
  })());
});
