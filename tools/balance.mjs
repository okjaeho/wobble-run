// 사람 흉내 봇으로 난이도를 잰다. 실력마다 여러 날의 코스를 달려 중앙값, 벽(한 곳에 몰려 넘어지는지)을 본다.
import { SKILLS, day, play, learn, med } from './skills.mjs';
import { Sim, STEP } from '../src/sim.js';
for (const [name, o] of Object.entries(SKILLS)) {
  const k = learn(o), runs = [];
  for (let d = 0; d < 24; d++) for (let i = 0; i < 12; i++) runs.push({ day: d, ...play(k, day(d), d * 1000 + i) });
  const ds = runs.map((r) => r.d).sort((a, b) => a - b), q = (p) => ds[Math.floor(p * ds.length)].toFixed(1);
  // 같은 날에 가장 많이 몰린 12m 구간의 비율
  let wall = 0; for (let d = 0; d < 24; d++) { const g = runs.filter((r) => r.day === d).map((r) => r.d); wall = Math.max(wall, ...g.map((a) => g.filter((b) => b >= a && b < a + 12).length / g.length)); }
  console.log(name, `중앙 ${q(0.5)}m (${med(runs.map((r) => r.t)).toFixed(1)}초), 하위 10% ${q(0.1)}m, 상위 10% ${q(0.9)}m, 최고 ${q(0.999)}m, 24일 중앙 범위 ${Array.from({ length: 24 }, (_, d) => med(runs.filter((r) => r.day === d).map((r) => r.d))).sort((a, b) => a - b).filter((_, i) => i % 23 === 0).map((v) => v.toFixed(0)).join('~')}m, 가장 몰린 12m ${(wall * 100).toFixed(0)}%`, 'gain', k.gain.map((v) => +v.toFixed(2)).join('/'));
}
// 가만히 두면, 계속 누르면
for (const [n, u] of [['손을 떼면', 0], ['한쪽만 누르면', 1]]) { const a = []; for (let i = 0; i < 40; i++) { const s = new Sim(day(0), i); while (!s.fallen) { s.step(STEP, u); s.out.length = 0; } a.push(s.t); } console.log(n, med(a).toFixed(2) + '초 만에 넘어진다'); }
