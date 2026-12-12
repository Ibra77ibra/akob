// خط المعالجة: كشف الوجه ← استقامة الرأس ← القص ← عزل الخلفية ← التحسين
import { decodeFaces } from './vision.js';
import { analyzePose, headExtent, cropRect, mmToPx } from './geometry.js';
import * as fx from './enhance.js';

let worker, seq = 0; const pending = new Map();
export function infer(kind, input) {
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const p = pending.get(data.id); pending.delete(data.id); if (p) data.error ? p.reject(new Error(data.error)) : p.resolve(data.out); };
    worker.onerror = () => { for (const p of pending.values()) p.reject(new Error('worker')); pending.clear(); worker.terminate(); worker = null; };
  }
  return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); worker.postMessage({ id, kind, input }, [input.buffer]); });
}

export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const ctx2d = c => c.getContext('2d', { willReadFrequently: true });
function tensor(c, scale, offset) {
  const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data, out = new Float32Array(c.width * c.height * 3);
  for (let p = 0, i = 0; p < out.length; i += 4) { out[p++] = d[i] * scale + offset; out[p++] = d[i + 1] * scale + offset; out[p++] = d[i + 2] * scale + offset; }
  return out;
}

async function detectIn(src, sx, sy, side) {
  const c = canvas(128, 128), g = ctx2d(c);
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  g.imageSmoothingQuality = 'high'; g.drawImage(src, -sx * 128 / side, -sy * 128 / side, src.width * 128 / side, src.height * 128 / side);
  const [a, b] = await infer('face', tensor(c, 1 / 127.5, -1));
  const reg = a.length > b.length ? a : b, cls = a.length > b.length ? b : a;
  const map = p => [sx + p[0] * side, sy + p[1] * side];
  return decodeFaces(reg, cls).map(f => { const [x0, y0] = map([f.x0, f.y0]), [x1, y1] = map([f.x1, f.y1]); return { score: f.score, x0, y0, x1, y1, pts: f.pts.map(map) }; });
}

// يبحث في الصورة كاملة، ثم في أجزاء منها إن كان الوجه صغيرًا
export async function findFaces(src) {
  const W = src.width, H = src.height, L = Math.max(W, H), S = Math.min(W, H);
  let faces = await detectIn(src, (W - L) / 2, (H - L) / 2, L);
  if (!faces.length) {
    for (const side of [S, S * 0.6]) {
      const steps = (len) => { const n = Math.max(1, Math.ceil((len - side) / (side / 2)) + 1); return Array.from({ length: n }, (_, i) => n === 1 ? (len - side) / 2 : i * (len - side) / (n - 1)); };
      for (const y of steps(H)) for (const x of steps(W)) { faces.push(...await detectIn(src, x, y, side)); }
      if (faces.length) break;
    }
  }
  const area = f => (f.x1 - f.x0) * (f.y1 - f.y0);
  faces.sort((a, b) => area(b) * b.score - area(a) * a.score);
  // إزالة التكرار الناتج عن تداخل الأجزاء
  faces = faces.filter((f, i) => !faces.slice(0, i).some(o => Math.hypot((o.x0 + o.x1 - f.x0 - f.x1) / 2, (o.y0 + o.y1 - f.y0 - f.y1) / 2) < (o.x1 - o.x0) * 0.6));
  if (faces.length) { // تمريرة ثانية مقرّبة لدقة أعلى في نقاط الوجه
    const f = faces[0], side = Math.max(f.x1 - f.x0, f.y1 - f.y0) * 2.2;
    const [better] = await detectIn(src, (f.x0 + f.x1 - side) / 2, (f.y0 + f.y1 - side) / 2, side);
    if (better) faces[0] = better;
  }
  return faces;
}

// يرسم منطقة من الإطار المصحح (مركزه بين العينين) إلى لوحة
function renderRegion(src, frame, rect, w, h) {
  const c = canvas(w, h), g = ctx2d(c), k = w / rect.w;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.scale(k, h / rect.h); g.translate(-rect.x, -rect.y); g.rotate(-frame.angle); g.translate(-frame.mid[0], -frame.mid[1]);
  g.drawImage(src, 0, 0);
  return c;
}
// يحدد البكسلات الواقعة داخل الصورة الأصلية
function coverage(src, frame, rect, w, h) {
  const cos = Math.cos(frame.angle), sin = Math.sin(frame.angle), out = new Uint8Array(w * h);
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
    const u = rect.x + (x + 0.5) * rect.w / w, v = rect.y + (y + 0.5) * rect.h / h;
    const X = frame.mid[0] + u * cos - v * sin, Y = frame.mid[1] + u * sin + v * cos;
    out[p] = X >= 0 && Y >= 0 && X < src.width && Y < src.height ? 1 : 0;
  }
  return out;
}

async function segment(region) {
  const small = canvas(256, 256); const g = ctx2d(small); g.imageSmoothingQuality = 'high'; g.drawImage(region, 0, 0, 256, 256);
  const [m] = await infer('seg', tensor(small, 1 / 255, 0));
  return m;
}
function upsample(mask, ox, oy, side, w, h) { // mask 256×256 تغطي مربعًا ضلعه side
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const v = Math.min(255, Math.max(0, (y + oy + 0.5) / side * 256 - 0.5)), y0 = v | 0, y1 = Math.min(255, y0 + 1), fy = v - y0;
    for (let x = 0; x < w; x++) { const u = Math.min(255, Math.max(0, (x + ox + 0.5) / side * 256 - 0.5)), x0 = u | 0, x1 = Math.min(255, x0 + 1), fxx = u - x0;
      out[y * w + x] = (mask[y0 * 256 + x0] * (1 - fxx) + mask[y0 * 256 + x1] * fxx) * (1 - fy) + (mask[y1 * 256 + x0] * (1 - fxx) + mask[y1 * 256 + x1] * fxx) * fy; } }
  return out;
}

// تحليل أولي: الوجه والوضعية وقمة الرأس
export async function analyze(src) {
  const faces = await findFaces(src);
  if (!faces.length) return { faces: 0, pose: null, head: null };
  const face = faces[0], pose = analyzePose(face.pts), frame = { mid: pose.mid, angle: pose.roll };
  const d = pose.mouthDrop, side = d * 7.5, rect = { x: -side / 2, y: -d * 3.4, w: side, h: side };
  const mask = await segment(renderRegion(src, frame, rect, 384, 384));
  let top = NaN; const half = Math.round(pose.eyeDist * 0.8 / side * 256);
  // نتتبع قمة الرأس صعودًا من الجبهة حتى لا نلتقط أجسامًا منفصلة فوقها
  let y = Math.round((0 - rect.y) / side * 256);
  for (; y >= 0; y--) { let hit = 0; for (let x = 128 - half; x <= 128 + half; x++) if (mask[y * 256 + x] > 0.5) { hit++; } if (hit < 2) break; top = rect.y + y / 256 * side; }
  return { faces: faces.length, face, pose, head: headExtent(pose, top) };
}

// مستطيل القص النهائي بعد تعديلات المستخدم
export function geometry(src, info, preset, adj) {
  let frame, base;
  if (info.pose) { frame = { mid: info.pose.mid, angle: info.pose.roll + adj.rotate * Math.PI / 180 }; base = cropRect(info.head, preset); }
  else {
    frame = { mid: [src.width / 2, src.height / 2], angle: adj.rotate * Math.PI / 180 };
    const h = Math.min(src.height, src.width * preset.h / preset.w), w = h * preset.w / preset.h;
    base = { x: -w / 2, y: -h / 2, w, h };
  }
  const w = base.w / adj.zoom, h = base.h / adj.zoom;
  return { frame, rect: { x: base.x + (base.w - w) / 2 - adj.dx * w, y: base.y + (base.h - h) * 0.4 - adj.dy * h, w, h } };
}

export const RENDER_DPI = 600;
// المرحلة الثقيلة: قص + عزل. تُعاد فقط عند تغيّر الهندسة
export async function cut(src, info, preset, adj) {
  const { frame, rect } = geometry(src, info, preset, adj);
  const W = mmToPx(preset.w, RENDER_DPI), H = mmToPx(preset.h, RENDER_DPI);
  const image = renderRegion(src, frame, rect, W, H);
  const inside = coverage(src, frame, rect, W, H);
  const side = Math.max(W, H), ox = (side - W) >> 1;
  const sq = { x: rect.x - ox * rect.w / W, y: rect.y, w: side * rect.w / W, h: side * rect.h / H };
  const raw = upsample(await segment(renderRegion(src, frame, sq, 512, 512)), ox, 0, side, W, H);
  const rgba = ctx2d(image).getImageData(0, 0, W, H);
  const mask = fx.refineMask(rgba.data, raw, W, H);
  let gaps = 0, gapTotal = 0;
  for (let p = 0; p < mask.length; p++) { if (!inside[p]) { mask[p] = 0; } }
  // هل ينقص جزء من الكتفين لأن الصورة الأصلية مقصوصة؟
  for (let y = Math.round(H * 0.82); y < H; y++) for (let x = Math.round(W * 0.2); x < W * 0.8; x++) { gapTotal++; if (!inside[y * W + x]) gaps++; }
  const tone = fx.analyzeTone(rgba.data, mask);
  const sharp = fx.sharpness(ctx2d(image).getImageData(W >> 2, H >> 2, W >> 1, H >> 2).data, W >> 1, H >> 2);
  const headPx = info.head ? info.head.chin - info.head.crown : rect.h;
  const real = { w: Math.round(rect.w), h: Math.round(rect.h) };
  return { W, H, rgba, mask, tone, sharp, missing: gaps / gapTotal > 0.03, headPx, src, frame, rect, real };
}

export function warnings(info, c) {
  const w = [];
  if (!info.faces) w.push('noFace');
  if (info.faces > 1) w.push('manyFaces');
  if (info.pose?.turned) w.push('turned');
  if (info.pose?.tilted) w.push('tilted');
  if (c.sharp < 14) w.push('blurry');
  if (c.headPx < 220) w.push('lowRes');
  if (c.tone.median < 60) w.push('dark');
  if (c.tone.median > 200) w.push('bright');
  if (c.missing) w.push('cutoff');
  return w;
}

// المرحلة الخفيفة: ألوان وحدّة وخلفية
export function finish(c, opts, edits) {
  const d = new Uint8ClampedArray(c.rgba.data), { W, H } = c;
  fx.denoise(d, W, H, opts.denoise);
  fx.applyLUTs(d, fx.toneLUTs(c.tone, opts));
  fx.sharpen(d, W, H, opts.sharpen);
  let alpha = opts.removeBg ? c.mask : new Float32Array(W * H).fill(1);
  if (opts.removeBg && edits) { alpha = Float32Array.from(c.mask); for (let p = 0; p < alpha.length; p++) { const e = edits[p]; if (e > 0) alpha[p] += (1 - alpha[p]) * e; else if (e < 0) alpha[p] *= 1 + e; } }
  fx.composite(d, alpha, opts.bg);
  const out = canvas(W, H); out.getContext('2d').putImageData(new ImageData(d, W, H), 0, 0);
  return out;
}

// كتابة دقة الطباعة DPI داخل ملف JPEG
export async function toJpeg(src, w, h, dpi, quality = 0.95) {
  const c = canvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', quality));
  const u = new Uint8Array(await blob.arrayBuffer());
  if (u[2] === 0xff && u[3] === 0xe0) { u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; }
  return new Blob([u], { type: 'image/jpeg' });
}

export function printSheet(photo, preset, sheet, dpi = 300) {
  // نختار اتجاه الورقة الذي يتسع لعدد أكبر من الصور
  const fitCount = s => Math.floor((s.w - 4) / (preset.w + 2)) * Math.floor((s.h - 4) / (preset.h + 2));
  if (fitCount({ w: sheet.h, h: sheet.w }) > fitCount(sheet)) sheet = { w: sheet.h, h: sheet.w };
  const W = mmToPx(sheet.w, dpi), H = mmToPx(sheet.h, dpi), pw = mmToPx(preset.w, dpi), ph = mmToPx(preset.h, dpi), gap = mmToPx(2, dpi), m = mmToPx(3, dpi);
  const cols = Math.floor((W - 2 * m + gap) / (pw + gap)), rows = Math.floor((H - 2 * m + gap) / (ph + gap));
  const c = canvas(W, H), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
  const x0 = (W - cols * pw - (cols - 1) * gap) >> 1, y0 = (H - rows * ph - (rows - 1) * gap) >> 1;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const x = x0 + k * (pw + gap), y = y0 + r * (ph + gap); g.drawImage(photo, x, y, pw, ph); g.strokeStyle = '#bbb'; g.lineWidth = 1; g.strokeRect(x - 0.5, y - 0.5, pw + 1, ph + 1); }
  return { canvas: c, count: cols * rows };
}

// كشف سريع لإطار الكاميرا
export async function quickFace(src) { const L = Math.max(src.width, src.height); return (await detectIn(src, (src.width - L) / 2, (src.height - L) / 2, L))[0]; }

export const LONG_4K = 3840;
export const size4k = preset => preset.h >= preset.w ? { w: Math.round(LONG_4K * preset.w / preset.h), h: LONG_4K } : { w: LONG_4K, h: Math.round(LONG_4K * preset.h / preset.w) };

// تصدير عالي الدقة: يعاد القص من الصورة الأصلية بدل تكبير المعاينة
export function finishLarge(c, preset, opts, edits) {
  const { w, h } = size4k(preset), image = renderRegion(c.src, c.frame, c.rect, w, h);
  const img = ctx2d(image).getImageData(0, 0, w, h), d = img.data;
  let alpha = null;
  if (opts.removeBg) {
    let low = c.mask;
    if (edits) { low = Float32Array.from(c.mask); for (let p = 0; p < low.length; p++) { const e = edits[p]; if (e > 0) low[p] += (1 - low[p]) * e; else if (e < 0) low[p] *= 1 + e; } }
    alpha = fx.upsampleAlpha(c.rgba.data, low, c.W, c.H, d, w, h);
  }
  fx.denoise(d, w, h, opts.denoise);
  fx.applyLUTs(d, fx.toneLUTs(c.tone, opts));
  fx.sharpen(d, w, h, opts.sharpen, Math.max(1, Math.round(w / c.W / 2)));
  if (alpha) fx.composite(d, alpha, opts.bg);
  ctx2d(image).putImageData(img, 0, 0);
  return image;
}
