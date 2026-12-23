// COMPMIR: dastur fayllarini qurilmada saqlaydi — internet bo'lmasa ham ochiladi (kompyuter, Android, iPhone).
// Ma'lumotlar (ombor, sotuv, talonlar) bu yerda emas: ular dasturning o'zida (IndexedDB) saqlanadi.
const C = 'compmir-v3';
const VIDEOS = 'compmir-video-v1'; // sotuv qidiruvidagi tovar videolari (main.js: VID_CACHE)
const FONTS = 'compmir-fonts-v1';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

// index.html dagi ./assets/... fayllari va ular ichidan yuklanadigan qismlar (kamera skaneri va h.k.)
async function assetList(html, c) {
  const out = new Set([...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+)"/g)].map((m) => m[1]));
  for (const a of [...out]) {
    if (!a.endsWith('.js')) continue;
    const r = (await c.match('./assets/' + a)) || (await fetch('./assets/' + a).then((x) => (x.ok ? (c.put('./assets/' + a, x.clone()), x) : null)).catch(() => null));
    if (!r) continue;
    const js = await r.clone().text();
    for (const m of js.matchAll(/["'`]\.\/([\w.-]+\.(?:js|css))["'`]/g)) out.add(m[1]);
  }
  return out;
}
async function precache() {
  const c = await caches.open(C);
  await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
  try {
    const html = await (await c.match('./index.html')).text();
    const list = await assetList(html, c);
    await Promise.all([...list].map((a) => c.match('./assets/' + a).then((h) => h || c.add('./assets/' + a)).catch(() => {})));
  } catch {}
}

self.addEventListener('install', (e) => { e.waitUntil(precache().then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C && k !== FONTS && k !== VIDEOS).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// Yangi versiya chiqqanda eski ./assets/* fayllarini o'chirish (yangilari yuklangach)
async function prune(html) {
  const c = await caches.open(C);
  const keep = await assetList(html, c);
  if (!keep.size) return;
  await Promise.all([...keep].map((a) => c.match('./assets/' + a).then((h) => h || c.add('./assets/' + a)).catch(() => {})));
  for (const r of await c.keys()) {
    const m = new URL(r.url).pathname.match(/\/assets\/([^/]+)$/);
    if (m && !keep.has(m[1])) await c.delete(r);
  }
}

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);

  // Google shriftlari: keshdan, fonda yangilanadi
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (u.origin !== location.origin) return;          // Supabase, Telegram va boshqalar — to'g'ridan-to'g'ri
  if (u.search && /(^|[?&])v=/.test(u.search)) return; // yangi versiyani tekshirish so'rovi — keshsiz

  // ./assets/* — nomi har versiyada o'zgaradi: keshdan (bo'lmasa internetdan va saqlab qo'yamiz)
  if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok) { const cp = r.clone(); caches.open(C).then((c) => c.put(req, cp)); }
      return r;
    })));
    return;
  }

  // Sahifa va boshqa fayllar: avval internet (6 soniya), bo'lmasa keshdagi nusxa
  const isPage = req.mode === 'navigate';
  e.respondWith(Promise.race([fetch(req, { cache: 'no-cache' }), timeout(isPage ? 6000 : 8000)])
    .then((r) => {
      if (r.ok) {
        const cp = r.clone();
        if (isPage) e.waitUntil(cp.clone().text().then((html) => caches.open(C).then((c) => c.put('./index.html', cp)).then(() => prune(html))).catch(() => {}));
        else caches.open(C).then((c) => c.put(req, cp));
      }
      return r;
    })
    .catch(() => caches.match(isPage ? './index.html' : req, { ignoreSearch: isPage })
      .then((m) => m || caches.match('./index.html'))
      .then((m) => m || new Response("Internet yo'q", { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
});
