// 진짜 손가락처럼 눌러 보는 시험. 공개 주소를 넣으면 그 주소에서 돈다: node tools/check.mjs https://...
import { open } from './lib.mjs';
const url = process.argv[2];
const res = [];
const ok = (name, v, note = '') => res.push(`${v ? '통과' : '실패'}  ${name}${note ? ' : ' + note : ''}`);
// 손 빠르기가 필요한 시험이라 다른 시험과 함께 돌리지 말고 혼자 돌린다. 컴퓨터가 바쁘면 누르기 전에 넘어져서 실패로 나온다
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = (page) => page.evaluate(() => ({ s: document.body.dataset.state, d: +document.querySelector('#dist b').textContent, n: parseFloat(document.querySelector('#needle').getAttribute('transform')?.slice(7) || '0') }));
// 누른 표시는 다음 화면이 그려질 때 바뀌므로 잠깐 기다려 본다
const lit = (page, id) => page.waitForFunction((id) => document.querySelector(id).classList.contains('on'), { timeout: 500 }, id).then(() => true, () => false);
// 첫 화면의 꾸미기 단추가 크고, 글과 겹치지 않는지 본다
const bigDress = async (page) => { const [d, g, t] = await page.evaluate(() => ['#dress', '#go', '#title'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom }; })); ok('첫 화면에 꾸미기 단추가 크게 보인다', d.w >= 240 && d.h >= 44 && g.bottom < d.top && t.bottom < g.top, `${Math.round(d.w)}x${Math.round(d.h)}`); };
const until = (page, s, t = 20000) => page.waitForFunction((s) => document.body.dataset.state === s, { timeout: t }, s);
async function part(name, opt, fn) {
  let o;
  try { o = await open({ dpr: 1, url, ...opt }); await fn(o.page, o); ok(name + ' 콘솔 오류 없음', !o.errs.length, o.errs.slice(0, 3).join(' / ')); } catch (e) { ok(name, false, e.message); }
  await o?.close();
}
const lay = (page, sel) => page.evaluate((sel) => sel.filter((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }), sel);

await Promise.all([
  part('폰 한 판', { query: '' }, async (page) => {
    await page.touchscreen.tap(200, 700);
    await until(page, 'run', 2000).then(() => ok('누르면 바로 시작한다', true), () => ok('누르면 바로 시작한다', false));
    // 출발하고 2초는 잘 안 넘어진다. 컴퓨터가 바빠 늦어지면 그새 넘어지므로 손가락 시험을 먼저 한다
    const t = await page.touchscreen.touchStart(330, 600), t2 = await page.touchscreen.touchStart(60, 600);
    ok('두 손가락이면 나중 것이 이긴다', await lit(page, '#padL'));
    await t2.end();
    ok('떼면 먼저 누르던 쪽으로 돌아간다', await lit(page, '#padR'));
    await wait(350);
    const a = await st(page);
    ok('오른쪽을 누르면 오른쪽으로 기운다', a.n > 0, a.n + '도');
    await until(page, 'result'); await t.end();
    ok('넘어지면 결과가 나온다', true, (await page.$eval('#rDist', (e) => e.textContent)) + ', ' + (await page.$eval('#rSub', (e) => e.textContent)));
    const saved = await page.evaluate(() => localStorage.getItem('wobble.hard'));
    ok('기록이 저장된다', +saved > 0, saved);
    await wait(500);
    const b = await (await page.$('#again')).boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await wait(200);
    ok('다시 달리기가 된다', (await st(page)).s === 'run');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    const p1 = await st(page); await wait(300); const p2 = await st(page);
    ok('다른 앱으로 가면 멈춘다', p1.s === 'pause' && p1.d === p2.d);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.touchscreen.tap(200, 400); await wait(100);
    ok('누르면 이어진다', (await st(page)).s === 'run');
  }),
  part('PC 도전장', { w: 1280, h: 720, touch: false, query: '?d=20261229&m=5' }, async (page) => {
    ok('도전장 글이 보인다', (await page.$eval('#rival', (e) => getComputedStyle(e).display + e.textContent)).startsWith('block'), await page.$eval('#rival', (e) => e.textContent));
    await page.screenshot({ path: 'shots/8_pc_title.png' });
    await bigDress(page);
    await page.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } }); });
    await page.keyboard.press('Space'); await wait(80); // 몸이 저절로 기울기 전에 누른다
    await page.keyboard.down('ArrowLeft'); await wait(500);
    await page.screenshot({ path: 'shots/8_pc_run.png' });
    ok('왼쪽 화살표로 왼쪽으로 기운다', (await st(page)).n < 0);
    await until(page, 'result'); await page.keyboard.up('ArrowLeft'); await wait(100);
    await page.click('#share'); await wait(100);
    const c = await page.evaluate(() => window.__copied);
    ok('도전장 링크가 복사된다', /\?d=20261229&m=\d+\.\d$/.test(c), c.replace('\n', ' '));
    await page.screenshot({ path: 'shots/8_pc_result.png' });
  }),
  part('꾸미기', { query: '?bot=1' }, async (page) => {
    await bigDress(page);
    await page.click('#dress'); await until(page, 'dress'); await wait(300);
    await page.click('#cHair button:nth-child(1)'); await page.click('#cTop button:nth-child(2)'); await page.click('#cTopColor button:nth-child(3)');
    ok('고른 머리와 옷이 입혀진다', await page.evaluate(() => { const m = window.__game.runner.f.mesh; return !m.parted.visible && !m.pony.visible && m.polo.visible && !m.hoodie.visible; }));
    await page.touchscreen.tap(195, 200); await wait(100);
    ok('꾸미는 중에는 화면을 눌러도 달리지 않는다', (await st(page)).s === 'dress');
    await page.click('#done'); await wait(100); ok('다 고르면 첫 화면으로 돌아간다', (await st(page)).s === 'title');
    await page.reload({ waitUntil: 'load' }); await until(page, 'title');
    ok('다시 열어도 고른 모습이 남는다', await page.evaluate(() => { const L = window.__game.runner.f.look; return L.hair === 0 && L.top === 1 && L.topColor === 2; }));
    await page.evaluate(() => { window.__game.start(); window.__game.noBot(); }); await until(page, 'result'); await wait(300);
    await page.click('#dress'); await wait(200); ok('결과 화면에서도 꾸미기로 간다', (await st(page)).s === 'dress');
  }),
  part('작은 폰', { w: 320, h: 568, query: '?bot=1' }, async (page) => {
    await bigDress(page);
    ok('첫 화면이 잘리지 않는다', !(await lay(page, ['h1', '#sub', '#go'])).length);
    await page.screenshot({ path: 'shots/9_small.png' });
    await page.evaluate(() => { window.__game.start(); window.__game.noBot(); }); await until(page, 'result'); await wait(300);
    const bad = await lay(page, ['#rDist', '#rSub', '#again', '#share']);
    ok('결과가 잘리지 않는다', !bad.length, bad.join());
    await page.screenshot({ path: 'shots/9_small_result.png' });
    const wide = await page.evaluate(() => { const w = document.querySelector('#warn'), t = w.lastElementChild; t.textContent = '조끼를 밟고 오른쪽으로 미끄러집니다.'; const r = w.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
    ok('가장 긴 안내도 화면 안에 든다', wide);
  }),
  part('가로 폰 영어', { w: 740, h: 360, lang: 'en-US', query: '?bot=1' }, async (page) => {
    await page.screenshot({ path: 'shots/9_land.png' });
    ok('첫 화면이 잘리지 않는다', !(await lay(page, ['h1', '#sub', '#go'])).length, await page.$eval('#go', (e) => e.innerText.replace('\n', ' ')));
    await page.evaluate(() => { window.__game.start(); window.__game.noBot(); }); await wait(1200);
    await page.screenshot({ path: 'shots/9_land_run.png' });
    await until(page, 'result'); await wait(300);
    const bad = await lay(page, ['#rDist', '#rSub', '#again', '#share']);
    ok('결과가 잘리지 않는다', !bad.length, bad.join());
    await page.screenshot({ path: 'shots/9_land_result.png' });
  }),
]);
console.log(res.join('\n'));
process.exit(res.some((r) => r.startsWith('실패')) ? 1 : 0);
