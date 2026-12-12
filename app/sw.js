// يُولَّد sw.js من هذا الملف بواسطة build.mjs
const VERSION = '1.1.0', SCHEMA = 1, FILES = [
 [
  "./changelog.json",
  "2c64060342bafffc9b835b1efa6a13be2abf0efacf7bfc95fafaa236bb8e8ac5"
 ],
 [
  "./icons/apple-touch-icon.png",
  "a25414d9e74487af0e02295c95e858f1e402110f6f372836922b0b475d62c1c0"
 ],
 [
  "./icons/icon-192.png",
  "616bd0f71c8bb6c876bd90da6403c23c2f7e0a8ef64bd3eeb0c5dcc372761b5c"
 ],
 [
  "./icons/icon-512.png",
  "d0a5d51936df30cdd9489f983e76ea027019a6c9722c73496a9283842ec50607"
 ],
 [
  "./icons/icon.svg",
  "e5820afa78ee9e4796c8b4304ff6368d6cb0faff21465640fa293afe16c3e6e9"
 ],
 [
  "./icons/maskable-512.png",
  "33beebf1a3e060721ca94d30338fcf04826e8051fd50df01025d1ffb7cb5498b"
 ],
 [
  "./index.html",
  "4e5b651e9882c4036e396a6203ede2ffec9a9130da07513e336f39c3d8e4b6a5"
 ],
 [
  "./js/app.js",
  "ebd9182ed87142e2450a1be5d7c87ab93acf043818c36b79961667d1c415c0b5"
 ],
 [
  "./js/backup.js",
  "6ebddd09783cbfc82df967b3d32ea07e3f33200bb8df7202f1dc5c40aa36ef31"
 ],
 [
  "./js/camera.js",
  "067b3b5f2ed58f73d7792ed4f01c7ba55abc4a11a49731d3b7b298dd42df6c86"
 ],
 [
  "./js/db.js",
  "f5ec2a0ea260817b71d0263549ce10eeb802ea1f140a6d79553d7cfe0fdf72cf"
 ],
 [
  "./js/engine.js",
  "5ac4966e8c99b52cb22dca5cb71092c2a7bf95b97f2e81290eeca2887bdbad13"
 ],
 [
  "./js/enhance.js",
  "ee6c8b6a6917b584c5d8d45c4fc09dbf1da73d05fc05a3281cd1b3363e0afb9c"
 ],
 [
  "./js/geometry.js",
  "7ae40bfbd3c6802e6566e115dc32ce8564e74c558b356dc340d92d4c0a54c0be"
 ],
 [
  "./js/i18n.js",
  "40a60d04b10dc86389eca9b1f76fcf9cdabccd076916a9c1d98c5b43817985a8"
 ],
 [
  "./js/nn.js",
  "8d7db3a19a548b0180ea000cfdb95ccb52b016ed9277f5f7d132fced11ae79d9"
 ],
 [
  "./js/tflite.js",
  "7236167e86b20a6b111e409f4a0c637afb9a0ca433c5657c80ca6566380c495f"
 ],
 [
  "./js/updates.js",
  "fdade87135fbefcf188a25783d9f67a3f7ed611a5de1d0af70aed4f03e70b43b"
 ],
 [
  "./js/vision.js",
  "c4b6ce76618032c2cdf24492c3fd9cd59ac211c4d65a7dcc7fd87c5c948bc979"
 ],
 [
  "./js/worker.js",
  "681dee2ff3ee6e7c9cd374016a832f219a2837d4ad00a6efc80893a8c823d8fb"
 ],
 [
  "./manifest.webmanifest",
  "de5306c31d9622fed7372d019ff36be53e7149ef78619453423fc5aeee08b89f"
 ],
 [
  "./models/face_detection_short_range.tflite",
  "3bc182eb9f33925d9e58b5c8d59308a760f4adea8f282370e428c51212c26633"
 ],
 [
  "./models/selfie_segmentation.tflite",
  "8d13b7fae74af625c641226813616a2117bd6bca19eb3b75574621fc08557f27"
 ],
 [
  "./styles.css",
  "09929a896165d012ad3ac14f0b8868e840cef39b1dc345451207dacd16ffb58d"
 ]
];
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
