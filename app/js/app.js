import { t, lang, setLang } from './i18n.js';
import * as db from './db.js';
import * as engine from './engine.js';
import { PRESETS, mmToPx } from './geometry.js';
import { createCamera } from './camera.js';
import * as updates from './updates.js';
import { sha256, toBase64, parseBackup } from './backup.js';

const $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)];
const BG = { white: [255, 255, 255], gray: [236, 236, 238], blue: [219, 234, 250], keep: null };
const DEFAULT_ADJ = () => ({ zoom: 1, rotate: 0, dx: 0, dy: 0 });
const DEFAULT_FIX = () => ({ auto: 0.8, brightness: 0, contrast: 0, warmth: 0, sharpen: 0.35, denoise: 0 });
const prefs = { lang: 'ar', theme: 'auto', preset: '35x45', custom: { w: 35, h: 45 }, bg: 'white', quality: '4k', autoShot: true };
let session = null, view = 'home', viewing = null, installEvent = null, camera;

/* ---------- عام ---------- */
let toastTimer;
function toast(msg, error) { const el = $('toast'); el.textContent = msg; el.classList.toggle('error', !!error); el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, error ? 5000 : 3000); }
const savePrefs = () => db.setSetting('prefs', prefs).catch(() => toast(t('errSave'), true));
const pressed = (attr, value) => $$(`[${attr}]`).forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === value)));
function applyPrefs() {
  setLang(prefs.lang);
  if (prefs.theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = prefs.theme;
  pressed('data-lang', prefs.lang); pressed('data-theme-set', prefs.theme); pressed('data-bg', prefs.bg);
  $('dpi').value = prefs.quality; $('autoShot').checked = prefs.autoShot; $('cw').value = prefs.custom.w; $('ch').value = prefs.custom.h;
  buildPresets(); if (session?.cut) showWarnings(); renderLog();
}

/* ---------- التنقل ---------- */
function show(name) {
  if (view === 'camera' && name !== 'camera') camera.stop();
  view = name; $$('.view').forEach(v => v.hidden = v.id !== name); scrollTo(0, 0);
  if (name === 'camera') camera.start();
  if (name === 'home') { session = null; renderGrid(); }
  if (name === 'settings') renderSettings();
}
function go(name) { history.pushState({ view: name }, ''); show(name); }
addEventListener('popstate', e => { const v = e.state?.view || 'home'; show(v === 'editor' && !session ? 'home' : v === 'camera' && session ? 'home' : v); });

/* ---------- فتح صورة ---------- */
async function loadFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return fit(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}
function fit(source, w, h) { const k = Math.min(1, 4096 / Math.max(w, h)); const c = engine.canvas(Math.round(w * k), Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, c.width, c.height); return c; }

async function onFile(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  let src; try { src = await loadFile(file); } catch { return toast(t('errImage'), true); }
  openEditor(src);
}

/* ---------- المحرر ---------- */
const preset = () => prefs.preset === 'custom' ? { id: `${prefs.custom.w}x${prefs.custom.h}`, ...prefs.custom, head: 0.68 } : PRESETS.find(p => p.id === prefs.preset) || PRESETS[0];
const busy = on => { $('busy').hidden = !on; for (const id of ['save', 'sheet10', 'sheetA4']) $(id).disabled = on; };

async function openEditor(src) {
  if (view === 'camera') { history.replaceState({ view: 'editor' }, ''); show('editor'); } else go('editor');
  session = { src, adj: DEFAULT_ADJ(), fix: DEFAULT_FIX(), brush: 0, edits: null, job: 0 };
  syncSliders(); setBrush('0'); tab('size');
  const pv = $('preview'); pv.width = src.width; pv.height = src.height; pv.getContext('2d').drawImage(src, 0, 0);
  $('warnings').replaceChildren(); busy(true);
  const s = session;
  try { s.info = await engine.analyze(src); if (s === session) await recut(); }
  catch (e) { console.error(e); if (s === session) { busy(false); toast(t('errProc'), true); } }
}

// مهمة واحدة في كل مرة؛ الطلب الأحدث يُلغي نتيجة الأقدم
let chain = Promise.resolve();
function recut() {
  const s = session; if (!s?.info) return Promise.resolve();
  const job = ++s.job; busy(true);
  return chain = chain.then(async () => {
    if (s !== session || job !== s.job) return;
    try {
      const cut = await engine.cut(s.src, s.info, preset(), s.adj);
      if (s !== session || job !== s.job) return;
      s.cut = cut; s.edits = null; s.out = engine.finish(cut, options(), null); drawPreview(s.out); showWarnings(); busy(false);
    } catch (e) { console.error(e); busy(false); toast(t('errProc'), true); }
  });
}
const options = () => ({ ...session.fix, removeBg: prefs.bg !== 'keep', bg: BG[prefs.bg] || BG.white });
let frame = 0;
function render() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!session?.cut) return;
    session.out = engine.finish(session.cut, options(), session.edits);
    drawPreview(session.out);
  });
}
function drawPreview(c) { const pv = $('preview'); pv.width = c.width; pv.height = c.height; pv.getContext('2d').drawImage(c, 0, 0); }
function showWarnings() {
  const list = engine.warnings(session.info, session.cut);
  $('warnings').replaceChildren(...(list.length ? list : ['good']).map(k => { const li = document.createElement('li'); li.textContent = t(k); if (k === 'good') li.className = 'good'; return li; }));
  const { real } = session.cut, note = document.createElement('li'); note.className = 'good';
  const enough = real.h >= engine.size4k(preset()).h * 0.8;
  note.textContent = `${t('realRes')} ${real.w}×${real.h}. ${enough ? '' : t('upscaleNote')}`; $('warnings').append(note);
}
function buildPresets() {
  $('presets').replaceChildren(...[...PRESETS.map(p => p.id), 'custom'].map(id => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute('aria-pressed', String(prefs.preset === id));
    const bdi = document.createElement('bdi'); bdi.textContent = id === 'custom' ? t('custom') : id.replace('x', '×') + (lang === 'ar' ? ' مم' : ' mm'); b.append(bdi);
    b.onclick = () => { prefs.preset = id; savePrefs(); buildPresets(); if (id !== 'custom') recut(); }; return b;
  }));
  $('customForm').hidden = prefs.preset !== 'custom';
}
function tab(name) { pressed('data-tab', name); $$('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== name); if (name !== 'bg' && session) setBrush('0'); $('preview').classList.toggle('draggable', name === 'pos'); }
function setBrush(v) { session.brush = Number(v); pressed('data-brush', v); $('preview').classList.toggle('painting', !!session.brush); }
function syncSliders() { for (const [k, v] of Object.entries({ ...session.adj, ...session.fix })) if ($(k)) $(k).value = v; }

function pointerSetup() {
  const pv = $('preview'); let last = null;
  const at = e => { const r = pv.getBoundingClientRect(); return [(e.clientX - r.left) * pv.width / r.width, (e.clientY - r.top) * pv.height / r.height, pv.width / r.width]; };
  const paint = (x, y, scale) => {
    const { W, H } = session.cut, rad = Number($('brushSize').value) * scale / 2; session.edits ||= new Float32Array(W * H);
    for (let j = Math.max(0, y - rad | 0); j < Math.min(H, y + rad); j++) for (let i = Math.max(0, x - rad | 0); i < Math.min(W, x + rad); i++) {
      const d = Math.hypot(i - x, j - y) / rad; if (d >= 1) continue;
      const v = session.brush * Math.min(1, (1 - d) * 2.5), p = j * W + i;
      session.edits[p] = session.brush > 0 ? Math.max(session.edits[p], v) : Math.min(session.edits[p], v);
    }
    render();
  };
  pv.addEventListener('pointerdown', e => {
    if (!session?.cut || !$('busy').hidden) return;
    const panel = $$('[data-panel]').find(p => !p.hidden).dataset.panel;
    if (session.brush && prefs.bg !== 'keep') { last = { paint: true }; paint(...at(e)); }
    else if (panel === 'pos') last = { x: e.clientX, y: e.clientY, dx: session.adj.dx, dy: session.adj.dy }; else return;
    pv.setPointerCapture(e.pointerId);
  });
  pv.addEventListener('pointermove', e => {
    if (!last) return;
    if (last.paint) return paint(...at(e));
    const r = pv.getBoundingClientRect(), lim = v => Math.max(-0.3, Math.min(0.3, v));
    session.adj.dx = lim(last.dx + (e.clientX - last.x) / r.width); session.adj.dy = lim(last.dy + (e.clientY - last.y) / r.height);
    pv.style.transform = `translate(${e.clientX - last.x}px,${e.clientY - last.y}px)`;
  });
  const end = () => { if (last && !last.paint) { pv.style.transform = ''; syncSliders(); recut(); } last = null; };
  pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);
  const cmp = $('compare'), orig = () => { if (session?.cut) drawPreview(session.cut.image || originalCrop()); }, back = () => { if (session?.out) drawPreview(session.out); };
  cmp.addEventListener('pointerdown', orig); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => cmp.addEventListener(ev, back));
  cmp.addEventListener('contextmenu', e => e.preventDefault());
}
function originalCrop() { const { W, H, rgba } = session.cut; const c = engine.canvas(W, H); c.getContext('2d').putImageData(rgba, 0, 0); return c; }

/* ---------- الحفظ والتصدير ---------- */
async function shareOrDownload(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return true; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return false;
}
function openViewer(blob, name, id) {
  if (viewing) URL.revokeObjectURL(viewing.url);
  viewing = { blob, name, id, url: URL.createObjectURL(blob) };
  $('viewerImg').src = viewing.url; $('vDelete').hidden = !id; if (!$('viewer').open) $('viewer').showModal();
}
async function thumbnail(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = 360 / Math.max(img.naturalWidth, img.naturalHeight);
    return await (await engine.toJpeg(img, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k), 96, 0.85)).arrayBuffer();
  } finally { URL.revokeObjectURL(url); }
}
async function save() {
  if (!session?.out) return;
  const s = session;
  busy(true);
  try {
    await new Promise(r => setTimeout(r, 60)); // نترك الواجهة ترسم مؤشر الانتظار
    const p = preset(), quality = $('dpi').value;
    let out, w, h, dpi;
    if (quality === '4k') { out = engine.finishLarge(s.cut, p, options(), s.edits); w = out.width; h = out.height; dpi = Math.round(h / (p.h / 25.4)); }
    else { dpi = Number(quality); out = s.out; w = mmToPx(p.w, dpi); h = mmToPx(p.h, dpi); }
    const blob = await engine.toJpeg(out, w, h, dpi);
    if (out !== s.out) out.width = out.height = 0; // تحرير الذاكرة
    const bytes = await blob.arrayBuffer(), id = await sha256(bytes), dup = await db.hasPhoto(id);
    if (!dup) await db.putPhoto({ id, created: Date.now(), preset: p.id, bytes, thumb: await thumbnail(blob) });
    navigator.storage?.persist?.();
    toast(t(dup ? 'savedDup' : 'saved'));
    openViewer(blob, `akob-${p.id}-${w}x${h}.jpg`, id);
  } catch (e) { console.error(e); toast(t('errSave'), true); }
  finally { if (s === session) busy(false); }
}
async function sheet(size, name) {
  if (!session?.out) return;
  try {
    const { canvas: c } = engine.printSheet(session.out, preset(), size);
    openViewer(await engine.toJpeg(c, c.width, c.height, 300), name);
  } catch (e) { console.error(e); toast(t('errProc'), true); }
}

let thumbs = [];
async function renderGrid() {
  let list = []; try { list = await db.listPhotos(); } catch { toast(t('errSave'), true); }
  thumbs.forEach(URL.revokeObjectURL); thumbs = [];
  $('empty').hidden = list.length > 0;
  $('grid').replaceChildren(...list.map(p => {
    const blob = new Blob([p.bytes], { type: 'image/jpeg' }), url = URL.createObjectURL(p.thumb ? new Blob([p.thumb], { type: 'image/jpeg' }) : blob); thumbs.push(url);
    const b = document.createElement('button'); b.type = 'button'; const img = document.createElement('img'); img.src = url; img.alt = p.preset; b.append(img);
    b.onclick = () => openViewer(blob, `akob-${p.preset}.jpg`, p.id); return b;
  }));
}

/* ---------- الإعدادات ---------- */
let changelog = [];
function renderLog() {
  $('log').replaceChildren(...changelog.flatMap(v => {
    const h = document.createElement('h3'), ul = document.createElement('ul'); h.textContent = `${v.version} — ${v.date}`;
    ul.append(...v[lang].map(x => { const li = document.createElement('li'); li.textContent = x; return li; })); return [h, ul];
  }));
}
async function renderSettings() {
  const s = await updates.state();
  $('version').textContent = s?.active || changelog[0]?.version || '';
  $('rollback').hidden = !s?.canRollback; $('restoreLatest').hidden = !s?.pinned;
}
async function exportBackup() {
  const photos = (await db.listPhotos()).map(p => ({ created: p.created, preset: p.preset, data: toBase64(p.bytes) }));
  await shareOrDownload(new Blob([JSON.stringify({ app: 'akob', format: 1, photos })], { type: 'application/json' }), 'akob-backup.json');
}
async function importBackup(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  let photos;
  try { if (file.size > 300e6) throw new Error('size'); photos = await parseBackup(await file.text()); } catch { return toast(t('badBackup'), true); }
  try {
    let added = 0;
    for (const p of photos) if (!await db.hasPhoto(p.id)) { await db.putPhoto({ ...p, bytes: p.bytes.buffer, thumb: await thumbnail(new Blob([p.bytes], { type: 'image/jpeg' })).catch(() => undefined) }); added++; }
    toast(`${t('imported')} ${added}`);
  } catch { toast(t('errSave'), true); }
}

/* ---------- الإقلاع ---------- */
function bind() {
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  $$('[data-back]').forEach(b => b.onclick = () => history.back());
  $('pick').onchange = e => onFile(e.target); $('native').onchange = e => onFile(e.target);
  camera = createCamera({ video: $('video'), guide: $('guide'), autoBox: $('autoShot'), hint: k => $('hint').textContent = t(k), onShot: c => openEditor(fit(c, c.width, c.height)), onError: () => $('hint').textContent = t('camDenied') });
  $('shutter').onclick = () => camera.shoot(); $('flip').onclick = () => camera.flip();
  $('autoShot').onchange = e => { prefs.autoShot = e.target.checked; savePrefs(); };
  document.addEventListener('visibilitychange', () => { if (view === 'camera') document.hidden ? camera.stop() : camera.start(); });

  $$('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
  $$('[data-bg]').forEach(b => b.onclick = () => { prefs.bg = b.dataset.bg; pressed('data-bg', prefs.bg); savePrefs(); render(); });
  $$('[data-brush]').forEach(b => b.onclick = () => setBrush(b.dataset.brush));
  $('brushClear').onclick = () => { session.edits = null; render(); };
  for (const k of ['zoom', 'rotate', 'dx', 'dy']) $(k).onchange = e => { session.adj[k] = Number(e.target.value); recut(); };
  for (const k of Object.keys(DEFAULT_FIX())) $(k).oninput = e => { session.fix[k] = Number(e.target.value); render(); };
  $('resetPos').onclick = () => { session.adj = DEFAULT_ADJ(); syncSliders(); recut(); };
  $('resetFix').onclick = () => { session.fix = DEFAULT_FIX(); syncSliders(); render(); };
  $('customForm').onsubmit = e => {
    e.preventDefault(); const w = Number($('cw').value), h = Number($('ch').value);
    if (!(Number.isInteger(w) && Number.isInteger(h) && w >= 20 && w <= 100 && h >= 25 && h <= 120)) return toast(`${t('width')}: 20–100 · ${t('height')}: 25–120`, true);
    prefs.custom = { w, h }; savePrefs(); recut();
  };
  $('dpi').onchange = e => { prefs.quality = e.target.value; savePrefs(); };
  $('save').onclick = save;
  $('sheet10').onclick = () => sheet({ w: 102, h: 152 }, 'akob-sheet-10x15.jpg');
  $('sheetA4').onclick = () => sheet({ w: 210, h: 297 }, 'akob-sheet-A4.jpg');
  pointerSetup();

  $('vClose').onclick = () => $('viewer').close();
  $('vShare').onclick = () => shareOrDownload(viewing.blob, viewing.name);
  $('vDelete').onclick = async () => { if (!confirm(t('confirmDel'))) return; await db.deletePhoto(viewing.id); $('viewer').close(); if (view === 'home') renderGrid(); };

  $$('[data-lang]').forEach(b => b.onclick = () => { prefs.lang = b.dataset.lang; savePrefs(); applyPrefs(); });
  $$('[data-theme-set]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.themeSet; savePrefs(); applyPrefs(); });
  $('checkUpdate').onclick = async () => { try { toast(t(await updates.check() ? 'updateReady' : 'upToDate')); } catch { toast(t('checkFail'), true); } };
  $('rollback').onclick = () => updates.rollback(); $('restoreLatest').onclick = () => updates.restoreLatest();
  $('exportBtn').onclick = () => exportBackup().catch(() => toast(t('errSave'), true));
  $('importFile').onchange = e => importBackup(e.target);
  $('wipe').onclick = async () => { if (!confirm(t('confirmWipe'))) return; try { await db.clearPhotos(); toast(t('done')); } catch { toast(t('errSave'), true); } };

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('installNow').hidden = false; });
  $('installNow').onclick = async () => { await installEvent?.prompt(); installEvent = null; $('installNow').hidden = true; };
  const online = () => $('offline').hidden = navigator.onLine;
  addEventListener('online', online); addEventListener('offline', online); online();
  $('updateNow').onclick = () => { if (session && !confirm(lang === 'ar' ? 'سيُغلق العمل الحالي. احفظ صورتك أولًا. متابعة؟' : 'Your current edit will close. Continue?')) return; updates.apply(); };
}

async function start() {
  try { Object.assign(prefs, await db.getSetting('prefs')); } catch (e) { console.error(e); }
  try { changelog = await (await fetch('changelog.json')).json(); } catch { /* غير أساسي */ }
  bind(); applyPrefs(); history.replaceState({ view: 'home' }, ''); show('home');
  document.documentElement.dataset.ready = '1';
  await updates.init(() => $('update').hidden = false).catch(e => console.error(e));
  navigator.serviceWorker?.ready.then(() => updates.bootOk());
}
start();
