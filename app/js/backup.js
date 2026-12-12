// تنسيق النسخة الاحتياطية والتحقق منها
const MAX_PHOTOS = 500, MAX_DATA = 24_000_000;
export async function sha256(buf) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); }
export const toBase64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const fromBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function parseBackup(text) {
  const j = JSON.parse(text);
  if (j?.app !== 'akob' || j.format !== 1 || !Array.isArray(j.photos) || j.photos.length > MAX_PHOTOS) throw new Error('format');
  const out = [];
  for (const p of j.photos) {
    if (typeof p?.data !== 'string' || p.data.length > MAX_DATA || !/^[A-Za-z0-9+/]+=*$/.test(p.data)) throw new Error('data');
    const bytes = fromBase64(p.data);
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('type');
    if (!Number.isFinite(p.created) || typeof p.preset !== 'string' || !/^[0-9]{2,3}x[0-9]{2,3}$/.test(p.preset)) throw new Error('meta');
    out.push({ id: await sha256(bytes), created: p.created, preset: p.preset, bytes });
  }
  return out;
}
