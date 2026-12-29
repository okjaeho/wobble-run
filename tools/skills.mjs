// 봇의 실력. 거리만 재는 것이 아니라, 주어진 반응 속도에서 가장 잘 누르는 법을 스스로 찾게 한다.
import { Sim, STEP, rng } from '../src/sim.js';
import { Bot } from '../src/bot.js';
export const SKILLS = {
  '처음 하는 사람': { delay: 0.34, noise: 0.12, dead: 0.12, hold: 0.13, learn: 0 },
  '수십 판 해 본 사람': { delay: 0.27, noise: 0.07, dead: 0.08, hold: 0.09, learn: 1 },
  '아주 잘하는 사람': { delay: 0.2, noise: 0.04, dead: 0.05, hold: 0.06, learn: 1 },
};
export const day = (n) => { const d = new Date(2026, 11, 29 + n); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function play(o, seed, noise, max = 240) {
  const sim = new Sim(seed, noise), b = new Bot({ ...o, rand: rng(noise * 31 + 9) });
  let r = 0;
  while (!sim.fallen && r < max) { sim.step(STEP, b.step(STEP, sim)); r += STEP; sim.out.length = 0; }
  return { d: sim.dist, t: r, sim };
}
export const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
export function learn(o, rounds = 60, n = 24) {
  if (!o.learn) return { ...o, gain: [0.35, 0.25, 0.03] }; // 처음에는 기운 쪽만 보고 누른다
  const r = rng(5);
  let best = [0.6, 0.5, 0.1], top = 0;
  for (let i = 0; i < rounds; i++) {
    const w = i < rounds / 2 ? 1 : 0.25;
    const g = i ? [best[0] + (r() - 0.5) * 1.0 * w, best[1] + (r() - 0.5) * 1.2 * w, best[2] + (r() - 0.5) * 0.4 * w] : best;
    const ds = []; for (let k = 0; k < n; k++) ds.push(play({ ...o, gain: g }, day(k % 12), k * 77 + 5).d);
    const m = ds.reduce((a, b) => a + Math.min(b, 600), 0) / n;
    if (m > top) { top = m; best = g; }
  }
  return { ...o, gain: best };
}
