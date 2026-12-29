// 어깨와 손목, 허리 이음매를 가까이서 찍는다. 달리는 자세와 크게 휘청이는 자세를 같이 본다. 사용: node tools/joints.mjs 나올파일 [주소]
import { open } from './lib.mjs';
const [out = 'shots/joints.png', url] = process.argv.slice(2);
const { page, errs, close } = await open({ w: 1600, h: 1200, dpr: 1, touch: false, url });
await page.evaluate(async () => {
  const g = window.__game; await g.stop(); g.skip(0.5);
  document.querySelector('#ui').style.display = 'none'; document.querySelector('#shade').style.display = 'none';
  const R = g.renderer, cv = document.createElement('canvas'), c = cv.getContext('2d'), w = 400, h = 400;
  cv.width = 1600; cv.height = 1200; cv.style.cssText = 'position:fixed;inset:0;z-index:99';
  g.runner.root.position.set(0, 0, 0); g.cam.clearViewOffset(); g.cam.up.set(0, 1, 0); g.cam.fov = 24; g.cam.aspect = 1; g.cam.updateProjectionMatrix(); R.setPixelRatio(1); R.setSize(w, h, false);
  const run = { th: 0, ph: 0, phase: 1.2 }, lean = { th: 0.6, ph: -0.8, phase: 2.6 }, back = { th: -0.6, ph: 0.7, phase: 4.2 };
  const cells = [];
  for (const top of [0, 1]) for (const [at, r] of [['sL', 1.3], ['hL', 0.8]]) for (const [pose, yaw] of [[run, -30], [lean, 160]]) cells.push({ top, at, r, pose, yaw });
  for (const top of [0, 1]) for (const [at, pose, yaw] of [['sR', back, 200], ['hR', back, 30]]) cells.push({ top, at, r: at === 'hR' ? 0.8 : 1.3, pose, yaw });
  cells.forEach((q, i) => {
    for (let k = 0; k < 40; k++) g.runner.pose({ ...q.pose, phase: q.pose.phase + (k - 39) * 0.12, speed: 4, dt: 1 / 60 });
    g.runner.f.wear({ hair: 1, hairColor: 0, top: q.top, topColor: 0 }); g.runner.mood('calm');
    const t = g.runner.p[q.at], a = (q.yaw * Math.PI) / 180;
    g.cam.position.set(t.x + Math.sin(a) * q.r, t.y + 0.15, t.z - Math.cos(a) * q.r); g.cam.lookAt(t.x, t.y, t.z);
    R.render(g.scene, g.cam); c.drawImage(R.domElement, (i % 4) * w, Math.floor(i / 4) * h);
  });
  document.body.append(cv);
});
await page.screenshot({ path: out });
console.log(errs.length ? errs.join('\n') : '오류 없음'); await close();
