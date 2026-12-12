// إدارة Service Worker: اكتشاف التحديث وتطبيقه والرجوع
let reg = null, reloading = false;
const ask = msg => new Promise(resolve => {
  const sw = navigator.serviceWorker?.controller; if (!sw) return resolve(null);
  const ch = new MessageChannel(); ch.port1.onmessage = e => resolve(e.data); sw.postMessage(msg, [ch.port2]); setTimeout(() => resolve(null), 3000);
});
export const state = () => ask({ type: 'state' });
export const bootOk = () => ask({ type: 'boot-ok' });
export const rollback = async () => { const r = await ask({ type: 'rollback' }); if (r?.ok) location.reload(); return r; };
export const restoreLatest = async () => { await ask({ type: 'restore' }); location.reload(); };
export function apply() { if (reg?.waiting) { reloading = true; reg.waiting.postMessage({ type: 'skipWaiting' }); } }
export async function check() { if (!reg) throw new Error('no sw'); await reg.update(); return !!(reg.waiting || reg.installing); }

export async function init(onReady) {
  if (!('serviceWorker' in navigator)) return;
  // لا نعيد التحميل إلا إذا طلب المستخدم التحديث، حتى لا نقطع عمله
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  if (!reg) return;
  const watch = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) onReady(); });
  if (reg.waiting && navigator.serviceWorker.controller) onReady();
  watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
  const poll = () => { if (navigator.onLine) reg.update().catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  addEventListener('online', poll); setInterval(poll, 3600e3);
}
