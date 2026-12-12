// يُولَّد sw.js من هذا الملف بواسطة build.mjs
const VERSION = '__VERSION__', SCHEMA = __SCHEMA__, FILES = __FILES__;
const CACHE = 'akob-' + VERSION, META = 'akob-meta', KEY = './__meta__';

const readMeta = async () => (await (await caches.open(META)).match(KEY))?.json() ?? { schemas: {} };
const writeMeta = async m => (await caches.open(META)).put(KEY, new Response(JSON.stringify(m)));
const hex = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE + '-tmp');
  // كل الملفات تُنزَّل وتُطابق بصمتها، وإلا يبقى الإصدار القديم كما هو
  await Promise.all(FILES.map(async ([path, hash]) => {
    const res = await fetch(path, { cache: 'reload' });
    if (!res.ok) throw new Error(path + ' ' + res.status);
    const body = await res.arrayBuffer();
    if (await hex(body) !== hash) throw new Error('hash ' + path);
    await cache.put(path, new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') || '' } }));
  }));
  const final = await caches.open(CACHE);
  for (const req of await cache.keys()) await final.put(req, await cache.match(req));
  await caches.delete(CACHE + '-tmp');
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  const m = await readMeta();
  if (m.current && m.current !== VERSION) m.previous = m.current;
  m.current = VERSION; m.schemas[VERSION] = SCHEMA; m.pin = null; m.tries = 0;
  for (const k of await caches.keys()) if (k.startsWith('akob-') && ![META, CACHE, 'akob-' + m.previous].includes(k)) await caches.delete(k);
  await writeMeta(m); await self.clients.claim();
})()));

const compatible = (m) => !!m.previous && m.schemas[m.previous] === SCHEMA;

async function activeVersion(isNavigation) {
  const m = await readMeta();
  if (isNavigation && !m.pin && m.ok !== VERSION) {
    // حماية: إصدار لا يكتمل إقلاعه ثلاث مرات يُستبدل بالسابق
    m.tries = (m.tries || 0) + 1;
    if (m.tries > 3 && compatible(m) && await caches.has('akob-' + m.previous)) m.pin = m.previous;
    await writeMeta(m);
  }
  return m.pin || VERSION;
}

self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const nav = req.mode === 'navigate';
    const cache = await caches.open('akob-' + await activeVersion(nav));
    return await cache.match(nav ? './index.html' : req, { ignoreSearch: true }) || fetch(req);
  })());
});

self.addEventListener('message', event => {
  const type = event.data?.type, port = event.ports[0];
  if (type === 'skipWaiting') return self.skipWaiting();
  event.waitUntil((async () => {
    const m = await readMeta();
    if (type === 'boot-ok') { if (!m.pin) { m.ok = VERSION; m.tries = 0; await writeMeta(m); } }
    else if (type === 'rollback') { if (!compatible(m) || !await caches.has('akob-' + m.previous)) return port?.postMessage({ ok: false }); m.pin = m.previous; await writeMeta(m); }
    else if (type === 'restore') { m.pin = null; m.ok = VERSION; await writeMeta(m); }
    port?.postMessage({ ok: true, current: VERSION, active: m.pin || VERSION, previous: m.previous || null, canRollback: !m.pin && compatible(m) && await caches.has('akob-' + m.previous), pinned: !!m.pin });
  })());
});
