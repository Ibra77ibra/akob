// IndexedDB مع ترحيل تدريجي للمخطط. لا تُحذف البيانات عند التحديث أبدًا.
export const DB_SCHEMA = 1;
const MIGRATIONS = [
  db => { db.createObjectStore('photos', { keyPath: 'id' }).createIndex('created', 'created'); db.createObjectStore('settings'); }
  // الإصدارات القادمة: أضف دالة جديدة هنا فقط، ولا تعدّل السابقة
];
let dbp;
function open() {
  return dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('akob', DB_SCHEMA);
    r.onupgradeneeded = e => { for (let v = e.oldVersion; v < DB_SCHEMA; v++) MIGRATIONS[v](r.result, r.transaction); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; resolve(r.result); };
    r.onerror = () => { dbp = null; reject(r.error); };
  });
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => { const t = db.transaction(store, mode); const q = fn(t.objectStore(store)); t.oncomplete = () => resolve(q?.result); t.onerror = t.onabort = () => reject(t.error); });
}
export const getSetting = k => tx('settings', 'readonly', s => s.get(k));
export const setSetting = (k, v) => tx('settings', 'readwrite', s => s.put(v, k));
export const listPhotos = async () => (await tx('photos', 'readonly', s => s.getAll())).sort((a, b) => b.created - a.created);
// المعرّف = بصمة المحتوى، فلا تتكرر الصورة نفسها
export const putPhoto = p => tx('photos', 'readwrite', s => s.put(p));
export const hasPhoto = async id => !!(await tx('photos', 'readonly', s => s.getKey(id)));
export const deletePhoto = id => tx('photos', 'readwrite', s => s.delete(id));
export const clearPhotos = () => tx('photos', 'readwrite', s => s.clear());
