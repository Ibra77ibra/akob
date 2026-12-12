// حسابات هندسية خالصة (قابلة للاختبار دون متصفح)
export const PRESETS = [
  { id: '35x45', w: 35, h: 45, head: 0.70 },
  { id: '40x60', w: 40, h: 60, head: 0.60 },
  { id: '43x55', w: 43, h: 55, head: 0.68 },
  { id: '51x51', w: 51, h: 51, head: 0.60 },
  { id: '30x40', w: 30, h: 40, head: 0.68 }
];
export const mmToPx = (mm, dpi) => Math.round(mm / 25.4 * dpi);

// pts: [العين اليمنى، العين اليسرى، الأنف، الفم، الأذن اليمنى، الأذن اليسرى] بإحداثيات الصورة
export function analyzePose(pts) {
  const [re, le, nose, mouth, rear, lear] = pts;
  const roll = Math.atan2(le[1] - re[1], le[0] - re[0]);
  const mid = [(re[0] + le[0]) / 2, (re[1] + le[1]) / 2];
  const cos = Math.cos(-roll), sin = Math.sin(-roll);
  const local = p => [(p[0] - mid[0]) * cos - (p[1] - mid[1]) * sin, (p[0] - mid[0]) * sin + (p[1] - mid[1]) * cos];
  const eyeDist = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const n = local(nose), m = local(mouth), a = local(rear), b = local(lear);
  const yaw = n[0] / eyeDist;
  const pitch = n[1] / Math.max(1e-6, m[1]);
  const ears = (Math.abs(b[0]) - Math.abs(a[0])) / Math.max(1e-6, Math.abs(b[0]) + Math.abs(a[0]));
  return { roll, mid, eyeDist, mouthDrop: Math.max(m[1], eyeDist * 0.7), yaw, pitch, ears, turned: Math.abs(yaw) > 0.2 || Math.abs(ears) > 0.3, tilted: pitch < 0.36 || pitch > 0.78 };
}

// قمة الرأس وأسفل الذقن، بإحداثيات الإطار المصحح (الأصل بين العينين)
export function headExtent(pose, maskTop) {
  const d = pose.mouthDrop;
  const chin = d * 1.65;
  let crown = -d * 1.75;
  if (Number.isFinite(maskTop)) crown = Math.min(-d * 1.35, Math.max(-d * 2.6, maskTop));
  return { crown, chin };
}

// مستطيل القص: مركزه أفقيًا بين العينين
export function cropRect(head, preset) {
  const h = (head.chin - head.crown) / preset.head, w = h * preset.w / preset.h;
  const top = head.crown - h * Math.min(0.12, (1 - preset.head) * 0.34);
  return { x: -w / 2, y: top, w, h };
}
