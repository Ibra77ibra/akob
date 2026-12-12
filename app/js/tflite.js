// قارئ ملفات TFLite (صيغة FlatBuffers) — دون أي مكتبة خارجية
export function parseModel(buffer) {
  const dv = new DataView(buffer), u8 = new Uint8Array(buffer);
  const u32 = p => dv.getUint32(p, true), i32 = p => dv.getInt32(p, true);
  const field = (t, i) => { const vt = t - i32(t), o = 4 + i * 2; if (o >= dv.getUint16(vt, true)) return 0; const r = dv.getUint16(vt + o, true); return r ? t + r : 0; };
  const ind = p => p + u32(p);
  const vec = (t, i) => { const f = field(t, i); if (!f) return { n: 0, p: 0 }; const v = ind(f); return { n: u32(v), p: v + 4 }; };
  const tables = (t, i) => { const v = vec(t, i); return Array.from({ length: v.n }, (_, k) => ind(v.p + k * 4)); };
  const ints = (t, i) => { const v = vec(t, i); return Array.from({ length: v.n }, (_, k) => i32(v.p + k * 4)); };
  const str = (t, i) => { const v = vec(t, i); return new TextDecoder().decode(u8.subarray(v.p, v.p + v.n)); };
  const scalar = (t, i, fn, d = 0) => { const f = field(t, i); return f ? fn(f) : d; };
  const model = ind(0);
  const opcodes = tables(model, 1).map(c => ({
    code: Math.max(scalar(c, 0, p => dv.getInt8(p)), scalar(c, 3, i32)),
    custom: str(c, 1)
  }));
  const buffers = tables(model, 4).map(b => { const v = vec(b, 0); return v.n ? buffer.slice(v.p, v.p + v.n) : null; });
  const g = tables(model, 2)[0];
  const tensors = tables(g, 0).map(t => ({ shape: ints(t, 0), type: scalar(t, 1, p => dv.getInt8(p)), data: buffers[scalar(t, 2, u32)] || null, name: str(t, 3) }));
  const operators = tables(g, 3).map(o => {
    const opc = opcodes[scalar(o, 0, u32)];
    const of = field(o, 4), opt = of ? ind(of) : 0;
    const oi = i => opt ? scalar(opt, i, i32) : 0;
    const ob = i => opt ? scalar(opt, i, p => dv.getInt8(p)) : 0;
    return { code: opc.code, custom: opc.custom, inputs: ints(o, 1), outputs: ints(o, 2), opt, oi, ob };
  });
  return { tensors, operators, inputs: ints(g, 1), outputs: ints(g, 2) };
}
