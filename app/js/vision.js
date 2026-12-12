// فك مخرجات كاشف الوجوه BlazeFace (المدى القصير، مدخل 128×128)
const ANCHORS = [];
for (const [grid, n] of [[16, 2], [8, 6]]) for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) for (let k = 0; k < n; k++) ANCHORS.push([(x + 0.5) / grid, (y + 0.5) / grid]);

const iou = (a, b) => { const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i); };

export function decodeFaces(reg, cls, min = 0.6) {
  const all = [];
  for (let i = 0; i < ANCHORS.length; i++) {
    const score = 1 / (1 + Math.exp(-Math.max(-100, Math.min(100, cls[i]))));
    if (score < min) continue;
    const r = i * 16, [ax, ay] = ANCHORS[i];
    const cx = reg[r] / 128 + ax, cy = reg[r + 1] / 128 + ay, w = reg[r + 2] / 128, h = reg[r + 3] / 128;
    const pts = [];
    for (let k = 0; k < 6; k++) pts.push([reg[r + 4 + 2 * k] / 128 + ax, reg[r + 5 + 2 * k] / 128 + ay]);
    all.push({ score, x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, pts });
  }
  all.sort((a, b) => b.score - a.score);
  const out = [];
  while (all.length) {
    const top = all[0], group = all.filter(f => iou(top, f) > 0.3);
    for (const f of group) all.splice(all.indexOf(f), 1);
    const sum = group.reduce((s, f) => s + f.score, 0), avg = fn => group.reduce((s, f) => s + fn(f) * f.score, 0) / sum;
    out.push({ score: top.score, x0: avg(f => f.x0), y0: avg(f => f.y0), x1: avg(f => f.x1), y1: avg(f => f.y1), pts: top.pts.map((_, k) => [avg(f => f.pts[k][0]), avg(f => f.pts[k][1])]) });
  }
  return out;
}
