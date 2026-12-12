import { parseModel } from './tflite.js';
import { createRunner } from './nn.js';
const runners = {};
const files = { face: '../models/face_detection_short_range.tflite', seg: '../models/selfie_segmentation.tflite' };
async function runner(kind) {
  return runners[kind] ||= fetch(new URL(files[kind], import.meta.url)).then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); }).then(b => createRunner(parseModel(b))).catch(e => { delete runners[kind]; throw e; });
}
self.onmessage = async ({ data: { id, kind, input } }) => {
  try { const out = (await runner(kind))(input).map(a => Float32Array.from(a)); self.postMessage({ id, out }, out.map(a => a.buffer)); }
  catch (e) { self.postMessage({ id, error: String(e.message || e) }); }
};
