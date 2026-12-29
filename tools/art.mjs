// 앱 아이콘과 링크 미리보기 그림을 게임 화면에서 찍어 만든다.
import { open } from './lib.mjs';
const pose = (page, o) => page.evaluate(async (o) => {
  const g = window.__game; await g.stop(); g.skip(0.7);
  const st = document.createElement('style'); st.textContent = '*{transition:none!important} #view{opacity:1!important}' + o.css; document.head.append(st);
  g.runner.root.position.set(o.x, 0, 0);
  for (let i = 0; i < 40; i++) g.runner.pose({ phase: o.phase, th: o.th, ph: o.ph, speed: 5, dt: 1 / 60 });
  g.runner.f.wear({}); g.runner.mood('joy', 1);
  g.cam.clearViewOffset(); g.cam.fov = o.fov; g.cam.up.set(0, 1, 0); g.cam.position.set(...o.pos); g.cam.lookAt(...o.look); g.cam.updateProjectionMatrix();
  g.renderer.render(g.scene, g.cam);
}, o);
const shoot = async (view, o, files) => {
  const a = await open({ ...view, touch: false });
  await a.page.evaluate(() => document.fonts.ready);
  await pose(a.page, o);
  // 두 번 그려지는 사이에 빈 화면이 찍히지 않게 그린 그림을 그대로 깔아 둔다
  await a.page.evaluate(async () => { const g = window.__game; g.renderer.render(g.scene, g.cam); const i = new Image(); i.src = g.renderer.domElement.toDataURL(); await i.decode(); i.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; document.querySelector('#view').after(i); });
  for (const [f, w, h] of files) await a.page.screenshot({ path: f, clip: { x: 0, y: 0, width: w, height: h } });
  await a.close();
};
await Promise.all([
  shoot({ w: 512, h: 512, dpr: 1 }, { css: '#ui{display:none}', x: 0, th: -0.2, ph: -0.34, phase: 1.2, fov: 19, pos: [0.3, 1.6, -3.3], look: [-0.34, 1.4, 0] }, [['public/icon-512.png', 512, 512]]),
  shoot({ w: 1200, h: 630, dpr: 1 }, { css: '#mute,#go,#sub,#dress{display:none!important} #title{left:40px!important;right:auto!important;top:120px!important;width:660px;opacity:1!important} h1{font-size:196px!important} h1 span{animation:none!important;transform:rotate(-7deg)} h1 span:nth-child(even){transform:rotate(7deg)}', x: 0, th: -0.24, ph: -0.42, phase: 1.2, fov: 31, pos: [1.2, 1.25, -4.1], look: [0.86, 1.05, 0] }, [['public/og.png', 1200, 630]]),
]);
