import { quickFace, canvas } from './engine.js';
import { analyzePose } from './geometry.js';

export function createCamera({ video, hint, guide, autoBox, onShot, onError }) {
  let stream = null, timer = 0, facing = 'user', good = 0, run = 0;
  const stop = () => { run++; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; };
  async function start() {
    stop(); const me = run;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      if (me !== run) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; video.classList.toggle('mirror', facing === 'user'); await video.play(); good = 0; loop(me);
    } catch (e) { if (me === run) onError(e); }
  }
  async function loop(me) {
    let key = 'gNone';
    try {
      if (video.videoWidth) {
        const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight)), c = canvas(video.videoWidth * k, video.videoHeight * k);
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        const f = await quickFace(c);
        if (me !== run) return;
        if (f) {
          const p = analyzePose(f.pts), size = (f.y1 - f.y0) / c.height, cx = (f.x0 + f.x1) / 2 / c.width, cy = (f.y0 + f.y1) / 2 / c.height;
          key = size < 0.22 ? 'gCloser' : size > 0.55 ? 'gFarther' : Math.abs(cx - 0.5) > 0.12 || Math.abs(cy - 0.45) > 0.16 ? 'gCenter' : Math.abs(p.roll) > 0.12 ? 'gLevel' : p.turned ? 'gFront' : p.tilted ? 'gEye' : 'gOk';
        }
      }
    } catch { /* إطار فاشل: نتابع */ }
    good = key === 'gOk' ? good + 1 : 0;
    hint(key); guide.classList.toggle('ok', key === 'gOk');
    if (good >= 3 && autoBox.checked) return shoot();
    timer = setTimeout(() => me === run && loop(me), 350);
  }
  function shoot() {
    if (!video.videoWidth) return;
    const c = canvas(video.videoWidth, video.videoHeight); c.getContext('2d').drawImage(video, 0, 0); stop(); onShot(c);
  }
  return { start, stop, shoot, flip() { facing = facing === 'user' ? 'environment' : 'user'; start(); } };
}
