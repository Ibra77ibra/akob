// محرّك تنفيذ مصغّر لعمليات TFLite المستخدمة في النموذجين
const HALF = (() => { const t = new Float32Array(65536); for (let h = 0; h < 65536; h++) { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; t[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15); } return t; })();
const size = s => s.reduce((a, b) => a * b, 1);
const act = (a, out) => { if (a === 1) for (let i = 0; i < out.length; i++) { if (out[i] < 0) out[i] = 0; } else if (a === 3) for (let i = 0; i < out.length; i++) out[i] = Math.min(6, Math.max(0, out[i])); else if (a !== 0) throw new Error('activation ' + a); return out; };
const samePad = (inp, k, s, dil, padding) => { const ek = (k - 1) * dil + 1; const out = padding === 0 ? Math.ceil(inp / s) : Math.ceil((inp - ek + 1) / s); const total = padding === 0 ? Math.max((out - 1) * s + ek - inp, 0) : 0; return { out, before: total >> 1 }; };

function conv(x, xs, w, ws, b, o, a) {
  const [, H, W, C] = xs, [OC, KH, KW] = ws;
  const padding = o.ob(0), sw = o.oi(1) || 1, sh = o.oi(2) || 1, dw = o.oi(4) || 1, dh = o.oi(5) || 1;
  const py = samePad(H, KH, sh, dh, padding), px = samePad(W, KW, sw, dw, padding);
  const OH = py.out, OW = px.out, out = new Float32Array(OH * OW * OC);
  const L = KH * KW * C, wt = new Float32Array(L * OC);
  for (let c = 0; c < OC; c++) for (let i = 0; i < L; i++) wt[i * OC + c] = w[c * L + i];
  const acc = new Float32Array(OC);
  for (let y = 0; y < OH; y++) for (let X = 0; X < OW; X++) {
    acc.set(b);
    for (let ky = 0; ky < KH; ky++) {
      const iy = y * sh - py.before + ky * dh; if (iy < 0 || iy >= H) continue;
      for (let kx = 0; kx < KW; kx++) {
        const ix = X * sw - px.before + kx * dw; if (ix < 0 || ix >= W) continue;
        const ip = (iy * W + ix) * C; let wp = (ky * KW + kx) * C * OC;
        for (let c = 0; c < C; c++, wp += OC) {
          const v = x[ip + c]; if (v === 0) continue;
          let k = 0;
          for (; k + 3 < OC; k += 4) { acc[k] += v * wt[wp + k]; acc[k + 1] += v * wt[wp + k + 1]; acc[k + 2] += v * wt[wp + k + 2]; acc[k + 3] += v * wt[wp + k + 3]; }
          for (; k < OC; k++) acc[k] += v * wt[wp + k];
        }
      }
    }
    out.set(acc, (y * OW + X) * OC);
  }
  return act(a, out);
}

function depthwise(x, xs, w, ws, b, o) {
  const [, H, W, C] = xs, [, KH, KW, OC] = ws, mult = o.oi(3) || 1;
  const padding = o.ob(0), sw = o.oi(1) || 1, sh = o.oi(2) || 1, dw = o.oi(5) || 1, dh = o.oi(6) || 1;
  const py = samePad(H, KH, sh, dh, padding), px = samePad(W, KW, sw, dw, padding);
  const OH = py.out, OW = px.out, out = new Float32Array(OH * OW * OC);
  for (let y = 0; y < OH; y++) for (let X = 0; X < OW; X++) {
    const op = (y * OW + X) * OC;
    out.set(b, op);
    for (let ky = 0; ky < KH; ky++) {
      const iy = y * sh - py.before + ky * dh; if (iy < 0 || iy >= H) continue;
      for (let kx = 0; kx < KW; kx++) {
        const ix = X * sw - px.before + kx * dw; if (ix < 0 || ix >= W) continue;
        const ip = (iy * W + ix) * C, wp = (ky * KW + kx) * OC;
        if (mult === 1) for (let c = 0; c < OC; c++) out[op + c] += x[ip + c] * w[wp + c];
        else for (let c = 0; c < OC; c++) out[op + c] += x[ip + ((c / mult) | 0)] * w[wp + c];
      }
    }
  }
  return act(o.ob(4), out);
}

function transposeConv(x, xs, w, ws, b, os) {
  const [, H, W, C] = xs, [OC, KH, KW] = ws, [, OH, OW] = os;
  const sh = Math.round(OH / H), sw = Math.round(OW / W);
  const top = Math.max((H - 1) * sh + KH - OH, 0) >> 1, left = Math.max((W - 1) * sw + KW - OW, 0) >> 1;
  const out = new Float32Array(OH * OW * OC);
  for (let i = 0; i < out.length; i++) out[i] = b[i % OC];
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) for (let ky = 0; ky < KH; ky++) for (let kx = 0; kx < KW; kx++) {
    const oy = y * sh + ky - top, ox = X * sw + kx - left;
    if (oy < 0 || ox < 0 || oy >= OH || ox >= OW) continue;
    for (let oc = 0; oc < OC; oc++) { let s = 0; const wp = ((oc * KH + ky) * KW + kx) * C; for (let c = 0; c < C; c++) s += x[(y * W + X) * C + c] * w[wp + c]; out[(oy * OW + ox) * OC + oc] += s; }
  }
  return out;
}

function pool(x, xs, os, o, isMax) {
  const [, H, W, C] = xs, [, OH, OW] = os;
  const padding = o.ob(0), sw = o.oi(1) || 1, sh = o.oi(2) || 1, KW = o.oi(3), KH = o.oi(4);
  const py = samePad(H, KH, sh, 1, padding), px = samePad(W, KW, sw, 1, padding);
  const out = new Float32Array(OH * OW * C);
  for (let y = 0; y < OH; y++) for (let X = 0; X < OW; X++) for (let c = 0; c < C; c++) {
    let acc = isMax ? -Infinity : 0, n = 0;
    for (let ky = 0; ky < KH; ky++) { const iy = y * sh - py.before + ky; if (iy < 0 || iy >= H) continue;
      for (let kx = 0; kx < KW; kx++) { const ix = X * sw - px.before + kx; if (ix < 0 || ix >= W) continue; const v = x[(iy * W + ix) * C + c]; if (isMax) acc = Math.max(acc, v); else { acc += v; n++; } } }
    out[(y * OW + X) * C + c] = isMax ? acc : acc / n;
  }
  return act(o.ob(5), out);
}

function binary(a, as, b, bs, os, fn) {
  const n = size(os), out = new Float32Array(n);
  if (a.length === n && b.length === n) { for (let i = 0; i < n; i++) out[i] = fn(a[i], b[i]); return out; }
  const pad = s => [...Array(4 - s.length).fill(1), ...s];
  const A = pad(as), B = pad(bs), O = pad(os); let i = 0;
  const at = (s, p, q, r, t) => (((s[0] > 1 ? p : 0) * s[1] + (s[1] > 1 ? q : 0)) * s[2] + (s[2] > 1 ? r : 0)) * s[3] + (s[3] > 1 ? t : 0);
  for (let p = 0; p < O[0]; p++) for (let q = 0; q < O[1]; q++) for (let r = 0; r < O[2]; r++) for (let t = 0; t < O[3]; t++) out[i++] = fn(a[at(A, p, q, r, t)], b[at(B, p, q, r, t)]);
  return out;
}

function resize(x, xs, os, o) {
  const [, H, W, C] = xs, [, OH, OW] = os, corners = o.ob(2), half = o.ob(3);
  const map = (i, inN, outN) => { const v = corners && outN > 1 ? i * (inN - 1) / (outN - 1) : half ? Math.max(0, (i + 0.5) * inN / outN - 0.5) : i * inN / outN; const lo = Math.min(Math.floor(v), inN - 1); return [lo, Math.min(lo + 1, inN - 1), v - lo]; };
  const xm = Array.from({ length: OW }, (_, i) => map(i, W, OW)), out = new Float32Array(OH * OW * C);
  for (let y = 0; y < OH; y++) { const [y0, y1, fy] = map(y, H, OH);
    for (let X = 0; X < OW; X++) { const [x0, x1, fx] = xm[X];
      for (let c = 0; c < C; c++) { const t = x[(y0 * W + x0) * C + c] * (1 - fx) + x[(y0 * W + x1) * C + c] * fx, u = x[(y1 * W + x0) * C + c] * (1 - fx) + x[(y1 * W + x1) * C + c] * fx; out[(y * OW + X) * C + c] = t * (1 - fy) + u * fy; } } }
  return out;
}

export function createRunner(model) {
  const constants = new Map();
  model.tensors.forEach((t, i) => { if (t.data) constants.set(i, t.type === 1 ? Float32Array.from(new Uint16Array(t.data), h => HALF[h]) : t.type === 2 ? new Int32Array(t.data) : new Float32Array(t.data)); });
  // أوزان float16 تُفك مرة واحدة ثم يعاد استخدامها
  const ops = model.operators.filter(op => { if (op.code !== 6) return true; constants.set(op.outputs[0], constants.get(op.inputs[0])); return false; });
  return function run(input) {
    const vals = new Map(constants); vals.set(model.inputs[0], input);
    const lastUse = new Map(); ops.forEach((op, k) => op.inputs.forEach(i => lastUse.set(i, k)));
    const keep = new Set(model.outputs);
    ops.forEach((op, k) => {
      const I = op.inputs, V = j => vals.get(I[j]), S = j => model.tensors[I[j]].shape, os = model.tensors[op.outputs[0]].shape;
      let r;
      switch (op.code) {
        case 0: r = act(op.ob(0), binary(V(0), S(0), V(1), S(1), os, (a, b) => a + b)); break;
        case 18: r = act(op.ob(0), binary(V(0), S(0), V(1), S(1), os, (a, b) => a * b)); break;
        case 1: r = pool(V(0), S(0), os, op, false); break;
        case 17: r = pool(V(0), S(0), os, op, true); break;
        case 2: { const axis = (op.oi(0) + os.length) % os.length, outer = size(os.slice(0, axis)); r = new Float32Array(size(os)); let p = 0;
          for (let o = 0; o < outer; o++) for (let j = 0; j < I.length; j++) { const chunk = V(j).length / outer; r.set(V(j).subarray(o * chunk, (o + 1) * chunk), p); p += chunk; } break; }
        case 3: r = conv(V(0), S(0), V(1), S(1), V(2), op, op.ob(3)); break;
        case 4: r = depthwise(V(0), S(0), V(1), S(1), V(2), op); break;
        case 14: r = V(0).map(v => 1 / (1 + Math.exp(-v))); break;
        case 19: r = V(0).map(v => v > 0 ? v : 0); break;
        case 117: r = V(0).map(v => v * Math.min(6, Math.max(0, v + 3)) / 6); break;
        case 22: r = V(0); break;
        case 23: r = resize(V(0), S(0), os, op); break;
        case 34: { const p = V(1), s = S(0); const [, H, W, C] = s, [, , OW, OC] = os; r = new Float32Array(size(os));
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) r.set(V(0).subarray((y * W + x) * C, (y * W + x + 1) * C), ((y + p[2]) * OW + x + p[4]) * OC + p[6]); break; }
        case 32: if (op.custom !== 'Convolution2DTransposeBias') throw new Error('custom ' + op.custom); r = transposeConv(V(0), S(0), V(1), S(1), V(2), os); break;
        default: throw new Error('unsupported op ' + op.code);
      }
      vals.set(op.outputs[0], r);
      for (const i of I) if (lastUse.get(i) === k && !constants.has(i) && !keep.has(i)) vals.delete(i);
    });
    return model.outputs.map(i => vals.get(i));
  };
}
