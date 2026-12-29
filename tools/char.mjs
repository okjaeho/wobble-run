// 캐릭터만 가까이서 여러 각도와 표정으로 찍는다
import { open } from './lib.mjs';
const { page, errs, close } = await open({ w: 1500, h: 1000, dpr: 1, touch: false });
await page.evaluate(async () => { const g = window.__game; await g.stop(); g.skip(0.5); document.querySelector('#ui').style.display = 'none'; document.querySelector('#shade').style.display = 'none'; });
const sheet = async (file, cells, fov) => {
  await page.evaluate((cells, fov) => {
    const g = window.__game, R = g.renderer, cv = document.createElement('canvas'); cv.id = 'sheet'; cv.width = 1500; cv.height = 1000; cv.style.cssText = 'position:fixed;inset:0;z-index:99'; document.querySelector('#sheet')?.remove();
    const c = cv.getContext('2d'), cols = Math.ceil(cells.length / 2), w = 1500 / cols, h = 500;
    g.runner.root.position.set(0, 0, 0); g.cam.clearViewOffset(); g.cam.up.set(0, 1, 0); g.cam.fov = fov; g.cam.aspect = w / h; g.cam.updateProjectionMatrix();
    R.setPixelRatio(1); R.setSize(w, h, false);
    cells.forEach((q, i) => {
      for (let k = 0; k < 40; k++) g.runner.pose({ phase: q.phase + (k - 39) * 0.12, th: q.th, ph: q.ph, speed: 4, dt: 1 / 60 });
      g.runner.f.wear(q.look || {}); g.runner.mood(q.mood);
      const t = g.runner.p[q.at || 'P'], a = (q.yaw * Math.PI) / 180, r = q.r;
      g.cam.position.set(t.x + Math.sin(a) * r, t.y + (q.up || 0), t.z - Math.cos(a) * r); g.cam.lookAt(t.x, t.y + (q.dy || 0), t.z);
      R.render(g.scene, g.cam); c.drawImage(R.domElement, (i % cols) * w, Math.floor(i / cols) * h);
    });
    document.body.append(cv);
  }, cells, fov);
  await page.screenshot({ path: file });
};
const F = (mood, yaw, o = {}) => ({ mood, yaw, r: 1.35, at: 'H', dy: -0.01, up: 0.02, phase: 1, th: 0, ph: 0, ...o });
await sheet('shots/c_face.png', [F('calm', 0), F('joy', 0), F('calm', 0, { look: { hair: 2 } }), F('cry', 0), F('calm', 45), F('joy', -45), F('calm', 90), F('calm', 180, { up: 0.3 })], 22);
const B = (yaw, o = {}) => ({ mood: 'calm', yaw, r: 4.6, dy: 0.12, up: 0.35, phase: 1.2, th: 0, ph: 0, ...o });
await sheet('shots/c_body.png', [B(0), B(45), B(90), B(180), B(180, { th: 0.5, ph: 0.6, phase: 2.4, mood: 'panic' }), B(180, { th: -0.6, ph: 0.5, phase: 4 }), B(0, { th: 0.4, ph: -0.7, phase: 0.4, mood: 'panic' }), B(200, { th: 0.7, ph: -0.9, phase: 5 })], 26);
const L = (hair, hairColor, top, topColor, yaw = 20, o = {}) => B(yaw, { look: { hair, hairColor, top, topColor }, r: 4.3, ...o });
await sheet('shots/c_look.png', [L(0, 0, 0, 0), L(1, 1, 1, 0), L(2, 2, 1, 2), L(1, 3, 0, 1), L(0, 2, 1, 3, 180), L(2, 6, 0, 7, 160), L(1, 5, 0, 4, 0, { th: 0.5, ph: 0.6, mood: 'cry' }), L(2, 4, 1, 5, 200, { th: -0.5, ph: 0.7, phase: 4 })], 26);
console.log(errs.length ? errs.join('\n') : '오류 없음'); await close();
