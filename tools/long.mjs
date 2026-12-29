// 봇이 쉬지 않고 여러 판을 달리게 해 오류와 이상한 값을 찾는다.
import { open } from './lib.mjs';
const { page, errs, close } = await open({ w: 300, h: 500, dpr: 1 });
await page.evaluate(() => window.__game.stop());
const r = await page.evaluate(() => {
  const g = window.__game, out = []; const t0 = performance.now(); let bad = 0;
  while (performance.now() - t0 < 25000 && out.length < 25) {
    g.start(); let n = 0;
    while (g.state !== 'result' && n++ < 400) { g.skip(1); const v = Object.values(g.runner.p).flatMap((p) => [p.x, p.y, p.z]); if (![...v, g.sim.th, g.sim.ph, g.cam.position.x].every((x) => Number.isFinite(x) && Math.abs(x) < 60)) bad++; }
    out.push(Math.floor(g.sim.dist));
  }
  return { out, bad, geo: g.renderer.info.memory };
});
console.log('거리', r.out.sort((a, b) => a - b).join(' '), '| 이상한 값', r.bad, '| 메모리', JSON.stringify(r.geo), '|', errs.length ? errs.join('\n') : '오류 없음');
await close();
