// 꾸미기 화면을 여러 크기로 찍고, 눌러서 고른 것이 남는지 본다
import { open } from './lib.mjs';
const all = [];
await Promise.all([[390, 844, 2, 'a'], [320, 568, 2, 'b'], [740, 360, 2, 'c'], [1280, 720, 1, 'd']].map(async ([w, h, dpr, n]) => {
  const { page, errs, close } = await open({ w, h, dpr, touch: n !== 'd' });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await page.evaluate(() => window.__game.stop());
  const skip = (s) => page.evaluate((s) => window.__game.skip(s), s);
  await skip(1); await page.screenshot({ path: `shots/d_${n}0.png` });
  await page.click('#dress'); await skip(1.2); await wait(300); await page.screenshot({ path: `shots/d_${n}1.png` });
  await page.click('#cHair button:nth-child(3)'); await page.click('#cHairColor button:nth-child(3)'); await skip(1.2); await page.screenshot({ path: `shots/d_${n}2.png` });
  await page.click('#cTop button:nth-child(2)'); await page.click('#cTopColor button:nth-child(4)'); await skip(1.2); await page.screenshot({ path: `shots/d_${n}3.png` });
  const out = await page.evaluate(() => [...document.querySelectorAll('#closet button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length);
  await page.click('#done'); await skip(0.3); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => document.body.dataset.state === 'title');
  const kept = await page.evaluate(() => { const L = window.__game.runner.f.look; return [L.hair, L.hairColor, L.top, L.topColor].join(); });
  console.log(`${w}x${h}`, out ? `화면 밖 단추 ${out}개` : '단추 모두 화면 안', kept === '2,2,1,3' ? '고른 것 유지' : '유지 안 됨 ' + kept);
  all.push(...errs); await close();
}));
console.log(all.length ? [...new Set(all)].join('\n') : '오류 없음');
