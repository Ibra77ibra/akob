// تحسين الإضاءة والألوان والحدّة، وتركيب الخلفية. تعمل على مصفوفات RGBA.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

export function analyzeTone(d, alpha) {
  const hist = new Uint32Array(256); let n = 0, r = 0, g = 0, b = 0, m = 0;
  for (let p = 0, i = 0; p < alpha.length; p++, i += 4) {
    if (alpha[p] < 0.9) continue;
    const y = luma(d, i) | 0; hist[y]++; n++;
    if (y > 170 && y < 250) { r += d[i]; g += d[i + 1]; b += d[i + 2]; m++; }
  }
  const pct = q => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= n * q) return v; } return 255; };
  let gains = [1, 1, 1];
  if (m > n * 0.01) { const avg = (r + g + b) / 3; gains = [r, g, b].map(c => 1 + (clamp(avg / c, 0.88, 1.14) - 1) * 0.5); }
  if (!n) return { lo: 0, hi: 255, median: 128, gains: [1, 1, 1] };
  return { lo: pct(0.005), hi: pct(0.995), median: pct(0.5), gains };
}

// auto: 0..1 ، brightness/contrast: -1..1
export function toneLUTs(tone, { auto, brightness, contrast, warmth = 0 }) {
  const lo = Math.min(tone.lo, 40) * auto, hi = 255 - (255 - clamp(tone.hi, 190, 255)) * auto;
  const med = clamp((tone.median - lo) / Math.max(1, hi - lo), 0.02, 0.98);
  // لا نغيّر التعريض إلا إذا كان خارج المعتاد، حفاظًا على لون البشرة
  const target = clamp(med, 0.36, 0.66);
  const gamma = 1 + (clamp(Math.log(target) / Math.log(med), 0.65, 1.3) - 1) * auto;
  const k = 1 + contrast * 0.5;
  return tone.gains.map((gain, channel) => {
    const g = (1 + (gain - 1) * auto) * (1 + warmth * [0.12, 0, -0.18][channel]);
    return Uint8ClampedArray.from({ length: 256 }, (_, v) => {
      let x = clamp((v * g - lo) / Math.max(1, hi - lo), 0, 1);
      x = Math.pow(x, gamma) + brightness * 0.25;
      return ((x - 0.5) * k + 0.5) * 255;
    });
  });
}

export function applyLUTs(d, luts) { for (let i = 0; i < d.length; i += 4) { d[i] = luts[0][d[i]]; d[i + 1] = luts[1][d[i + 1]]; d[i + 2] = luts[2][d[i + 2]]; } }

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += src[o + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / (2 * r + 1); s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}

// Guided filter: يجعل حافة القناع تتبع حواف الصورة (الشعر والكتفين)
export function refineMask(d, mask, w, h) {
  const r = Math.max(2, Math.round(w / 90)), eps = 0.0008, n = w * h;
  const I = new Float32Array(n); for (let p = 0; p < n; p++) I[p] = luma(d, p * 4) / 255;
  const mI = boxBlur(I, w, h, r), mP = boxBlur(mask, w, h, r);
  const mIP = boxBlur(I.map((v, p) => v * mask[p]), w, h, r), mII = boxBlur(I.map(v => v * v), w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let p = 0; p < n; p++) { a[p] = (mIP[p] - mI[p] * mP[p]) / (mII[p] - mI[p] * mI[p] + eps); b[p] = mP[p] - a[p] * mI[p]; }
  const ma = boxBlur(a, w, h, r), mb = boxBlur(b, w, h, r), out = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    // داخل الشخص وخارجه بثقة عالية نبقي القناع الأصلي لتفادي الثقوب
    const q = mask[p] > 0.98 && mP[p] > 0.98 ? 1 : mask[p] < 0.02 && mP[p] < 0.02 ? 0 : ma[p] * I[p] + mb[p];
    const t = clamp((q - 0.25) / 0.5, 0, 1); out[p] = t * t * (3 - 2 * t);
  }
  return out;
}

export function sharpen(d, w, h, amount, radius = 1) {
  if (amount <= 0) return;
  const Y = new Float32Array(w * h); for (let p = 0; p < Y.length; p++) Y[p] = luma(d, p * 4);
  const B = boxBlur(Y, w, h, radius);
  for (let p = 0, i = 0; p < Y.length; p++, i += 4) { const diff = Y[p] - B[p]; if (Math.abs(diff) < 2) continue; const add = clamp(diff * amount * 1.6, -40, 40); d[i] += add; d[i + 1] += add; d[i + 2] += add; }
}

// تنعيم للتشويش يحافظ على الحواف
export function denoise(d, w, h, amount) {
  if (amount <= 0) return;
  const src = new Uint8ClampedArray(d), th = 10 + amount * 30;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4, y0 = luma(src, i); let r = 0, g = 0, b = 0, s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + (dy * w + dx) * 4; const k = Math.max(0, 1 - Math.abs(luma(src, j) - y0) / th); r += src[j] * k; g += src[j + 1] * k; b += src[j + 2] * k; s += k; }
    d[i] = src[i] + (r / s - src[i]) * amount; d[i + 1] = src[i + 1] + (g / s - src[i + 1]) * amount; d[i + 2] = src[i + 2] + (b / s - src[i + 2]) * amount;
  }
}

export function composite(d, alpha, bg) {
  for (let p = 0, i = 0; p < alpha.length; p++, i += 4) { const a = alpha[p]; d[i] = d[i] * a + bg[0] * (1 - a); d[i + 1] = d[i + 1] * a + bg[1] * (1 - a); d[i + 2] = d[i + 2] * a + bg[2] * (1 - a); d[i + 3] = 255; }
}

// مقياس الحدّة (تباين لابلاسيان)
export function sharpness(d, w, h) {
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; const v = 4 * luma(d, i) - luma(d, i - 4) - luma(d, i + 4) - luma(d, i - w * 4) - luma(d, i + w * 4); s += v; s2 += v * v; n++; }
  return s2 / n - (s / n) ** 2;
}

function sampler(src, w, h, W, H) { // استيفاء ثنائي الخطية من دقة منخفضة إلى عالية
  return (x, y) => {
    const u = Math.min(w - 1, Math.max(0, (x + 0.5) * w / W - 0.5)), v = Math.min(h - 1, Math.max(0, (y + 0.5) * h / H - 0.5));
    const x0 = u | 0, y0 = v | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = u - x0, fy = v - y0;
    return (src[y0 * w + x0] * (1 - fx) + src[y0 * w + x1] * fx) * (1 - fy) + (src[y1 * w + x0] * (1 - fx) + src[y1 * w + x1] * fx) * fy;
  };
}
export const upsamplePlane = (src, w, h, W, H) => { const at = sampler(src, w, h, W, H), out = new Float32Array(W * H); for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) out[p] = at(x, y); return out; };

// Fast guided upsampling: حافة القناع تتبع تفاصيل الصورة عالية الدقة دون استهلاك ذاكرة كبير
export function upsampleAlpha(low, alpha, w, h, high, W, H) {
  const n = w * h, r = 2, eps = 0.001, I = new Float32Array(n); for (let p = 0; p < n; p++) I[p] = luma(low, p * 4) / 255;
  const mI = boxBlur(I, w, h, r), mP = boxBlur(alpha, w, h, r), mIP = boxBlur(I.map((v, p) => v * alpha[p]), w, h, r), mII = boxBlur(I.map(v => v * v), w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let p = 0; p < n; p++) { a[p] = (mIP[p] - mI[p] * mP[p]) / (mII[p] - mI[p] * mI[p] + eps); b[p] = mP[p] - a[p] * mI[p]; }
  const A = sampler(boxBlur(a, w, h, r), w, h, W, H), B = sampler(boxBlur(b, w, h, r), w, h, W, H), P = sampler(alpha, w, h, W, H), M = sampler(mP, w, h, W, H);
  const out = new Float32Array(W * H);
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    const s = P(x, y), m = M(x, y);
    out[p] = s > 0.995 && m > 0.995 ? 1 : s < 0.005 && m < 0.005 ? 0 : clamp(A(x, y) * luma(high, p * 4) / 255 + B(x, y), 0, 1);
  }
  return out;
}
