// 원하는 장면으로 건너뛰어 찍는다. 장면마다 페이지를 따로 열어 동시에 돈다.
import { open } from './lib.mjs';
const all = [];
async function scene(steps, opt) {
  const { page, errs, close } = await open(opt);
  await page.evaluate(() => window.__game.stop());
  const skip = (s) => page.evaluate((s) => window.__game.skip(s), s);
  const shot = async (n) => { await page.screenshot({ path: `shots/${n}.png` }); };
  await steps({ page, skip, shot, start: () => page.evaluate(() => window.__game.start()) });
  all.push(...errs); await close();
}
const near = (type) => async ({ page, skip, shot, start }) => {
  await start(); await skip(1);
  await page.evaluate((type) => { const s = window.__game.sim; s.course.extend(1500); const e = s.course.events.find((e) => e.type === type && e.s > 40); Object.assign(s, { dist: e.s - 6, next: 0, th: 0, om: 0, ph: 0, pv: 0, speed: 4.6 }); }, type);
  await skip(1); await shot(`4_${type}_before`); await skip(1.5); await shot(`4_${type}_in`);
};
await Promise.all([
  scene(async ({ skip, shot, start }) => { await skip(1.5); await shot('1_title'); await start(); await skip(0.3); await shot('2_swoop'); await skip(3); await shot('3_run'); }),
  ...[[74, 'evening'], [122, 'night'], [215, 'final']].map(([m, n]) => scene(async ({ page, skip, shot, start }) => {
    await start(); await skip(1); await page.evaluate((m) => Object.assign(window.__game.sim, { dist: m, next: 0, th: 0, om: 0, ph: 0, pv: 0, speed: 5.5 }), m); await skip(0.8); await shot('5_' + n);
  })),
  scene(near('bump')), scene(near('wind')), scene(near('curve')), scene(near('shove')),
  scene(async ({ page, skip, shot, start }) => {
    await start(); await skip(1);
    await page.evaluate(() => { const g = window.__game; g.setBest(151.4); Object.assign(g.sim, { dist: 140, th: 0, om: 0, ph: 0, pv: 0, next: 0 }); });
    await skip(0.3);
    await page.evaluate(() => { const g = window.__game; g.noBot(); g.sim.th = 0.6; g.sim.om = 0.5; });
    await skip(0.1); await shot('5_danger'); await skip(0.7); await shot('6_fall_a'); await skip(0.35); await shot('6_fall_b'); await skip(1.6); await shot('7_result');
    await page.evaluate(() => { const g = window.__game; g.setBest(3); g.start(); }); await skip(1.2);
    await page.evaluate(() => { const g = window.__game; g.noBot(); g.sim.dist = 31.7; g.sim.th = -0.6; g.sim.om = -0.8; });
    await skip(2.9); await shot('7_record');
    console.log('그리기 횟수와 삼각형 수', await page.evaluate(() => JSON.stringify(window.__game.renderer.info.render)));
  }),
]);
console.log(all.length ? [...new Set(all)].join('\n') : '오류 없음');
