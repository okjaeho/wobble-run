// 난이도 값 후보를 여러 개 놓고 한꺼번에 잰다.
import { TUNE } from '../src/sim.js';
import { SKILLS, learn, play, day, med } from './skills.mjs';
const base = { ...TUNE };
for (const grav0 of [2.2, 3.0, 3.8]) for (const slack of [0.16, 0.26]) for (const sway of [4.6, 6.0]) for (const stepRand of [0.12, 0.2]) {
  Object.assign(TUNE, base, { grav0, slack, sway, stepRand });
  const out = Object.values(SKILLS).map((o) => { const b = learn(o, 30, 16), r = Array.from({ length: 60 }, (_, i) => play(b, day(i % 20), i * 13 + 1)); return `${med(r.map((x) => x.d)).toFixed(1)}m/${med(r.map((x) => x.t)).toFixed(1)}초`; });
  console.log(JSON.stringify({ grav0, slack, sway, stepRand }), out.join('  |  '));
}
