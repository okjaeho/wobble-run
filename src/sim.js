// 게임 규칙만 담은 파일. 그림이나 소리는 여기에 없다.
// 각도는 라디안이고, 오른쪽으로 기울면 +, 왼쪽으로 기울면 - 이다.
//
// 몸은 두 토막이다. 다리(th)는 발목에서 넘어지려 하고, 상체(ph)는 허리에 용수철로 매달려 출렁인다.
// 누르는 힘은 상체에만 들어간다. 상체가 넘어간 만큼만 다리가 뒤늦게 끌려오므로
// 미리 눌러야 하고, 손을 떼도 상체가 한참 흔들린다.

import { LAP, corner } from './track.js';

export const FALL = 1.0; // 다리가 이 각도(약 57도)를 넘으면 넘어진다
export const BENDY = 0.62; // 한쪽을 계속 누를 때 상체가 꺾이는 각도
export const STEP = 1 / 120;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const grow = (s, k) => 1 - Math.exp(-s / k);

// ── 난이도 곡선 (거리 s 미터 기준) ─────────────────────────
export const TUNE = {
  speed0: 3.3, speedAdd: 3.6, speedK: 170,
  grav0: 3.0, gravAdd: 4.6, gravK: 170, // 넘어지려는 힘
  hold: 1.05, holdAdd: 0.5, // 상체로 버틸 수 있는 힘(넘어지려는 힘의 몇 배인가)
  damp: 0.45,
  sway: 4.6, slack: 0.16, // 허리 용수철의 빠르기와 빡빡함(작을수록 오래 출렁인다)
  drag: 0.3, // 다리가 움직일 때 상체가 뒤처지는 정도
  stepKick: 0.09, stepRand: 0.2, stepWaist: 0.7,
  push0: 0.12, pushAdd: 0.22,
  curve0: 0.05, curveAdd: 0.2,
  cap0: 0.2, capAdd: 0.16,
  bump0: 0.4, bumpAdd: 0.5,
};

export const baseSpeed = (s) => TUNE.speed0 + TUNE.speedAdd * grow(s, TUNE.speedK);
export const gravity = (s) => TUNE.grav0 + TUNE.gravAdd * grow(s, TUNE.gravK);
export const control = (s) => gravity(s) * TUNE.hold + TUNE.holdAdd;

// ── 길 위에서 생기는 일 ────────────────────────────────────
// dir 은 몸을 미는 방향이다. +1 이면 오른쪽(바깥쪽)으로 민다.
// curve: 모퉁이(자리가 정해져 있다), bump: 떨어진 조끼, wind: 선풍기, shove: 옆 반 선수
const UNLOCK = [
  ['bump', 20],
  ['wind', 50],
  ['shove', 78],
];

export class Course {
  constructor(seed) {
    this.rand = rng(seed * 7919 + 13);
    this.events = [];
    this.cursor = 20;
    this.count = 0;
    this.corners = 0;
    this.last = null;
    this.id = 0;
  }
  // 처음에는 모퉁이와 다른 일이 겹치지 않게 뒤로 미룬다
  free(s, len, hard) {
    if (hard > 0.62) return s;
    for (let n = Math.max(0, Math.floor(s / LAP) * 4 - 1); ; n++) {
      const [a, b] = corner(n);
      if (b + 1 < s) continue;
      if (a - 1 > s + len) return s;
      s = b + 1.5;
    }
  }
  extend(to) {
    const r = this.rand, from = this.events.length;
    for (let c = corner(this.corners); c[0] < to; c = corner(++this.corners)) {
      this.events.push({ type: 'curve', dir: 1, s: c[0], e: c[1], hard: grow(c[0], 150), str: 1, n: this.corners, id: this.id++ });
    }
    while (this.cursor < to) {
      let s = this.cursor;
      const hard = grow(s, 210);
      const open = UNLOCK.filter(([, at]) => s >= at).map(([t]) => t);
      // 새로 열린 종류를 먼저 하나 보여 주고, 그다음부터 섞는다
      let type = this.count < UNLOCK.length && open.length > this.count ? open[this.count] : null;
      if (type) this.count++;
      else {
        do type = open[Math.floor(r() * open.length)];
        while (type === this.last && open.length > 1 && r() < 0.7);
      }
      this.last = type;
      const dir = r() < 0.5 ? -1 : 1;
      const v = baseSpeed(s);
      const len = (type === 'bump' ? 0 : lerp(1.6, 3, r())) * v;
      s = this.free(s, len, hard);
      this.events.push({ type, dir, s, e: s + len, hard, str: lerp(0.85, 1.15, r()), id: this.id++ });
      this.cursor = s + len + v * lerp(3.2, 1.6, hard) * lerp(0.8, 1.25, r());
    }
    if (this.events.length > from) this.events.sort((a, b) => a.s - b.s);
  }
}

// 구간의 앞뒤를 부드럽게 여닫는 값(0~1)
export function windowAt(ev, s, edge = 4) {
  if (s <= ev.s || s >= ev.e) return 0;
  const k = clamp(Math.min(s - ev.s, ev.e - s) / edge, 0, 1);
  return k * k * (3 - 2 * k);
}

export class Sim {
  constructor(seed, noise = (Math.random() * 1e9) | 0, opts = {}) {
    this.calm = !!opts.calm;
    this.course = opts.calm ? { events: [], extend() {} } : new Course(seed);
    this.rand = rng(noise);
    this.t = 0;
    this.dist = 0;
    this.speed = 0;
    this.th = 0;
    this.om = 0;
    this.ph = 0; // 상체가 다리보다 더 꺾인 각도
    this.pv = 0;
    this.u = 0; // 부드럽게 따라오는 입력값
    this.phase = 0; // 발걸음(0~2π 가 두 걸음)
    this.boost = 0;
    this.armed = false;
    this.saves = 0;
    this.fallen = false;
    this.push = 0; // 지금 바깥에서 미는 힘(-1~1 근처)
    this.windNow = 0;
    this.next = 0;
    this.warned = new Set();
    this.lap = 0;
    this.out = []; // 이번 프레임에 일어난 일(소리와 화면이 읽어 간다)
  }

  get danger() {
    return Math.min(1, Math.abs(this.th) / FALL);
  }

  // 넘어지기 직전에는 시간이 느려져 한 번 더 버틸 틈이 생긴다
  get timeScale() {
    const d = this.danger;
    return d > 0.7 ? lerp(1, 0.82, (d - 0.7) / 0.3) : 1;
  }

  step(realDt, input) {
    if (this.fallen) return;
    const dt = realDt * this.timeScale;
    this.t += dt;
    const s = this.dist;
    this.course.extend(s + 260);

    const target = baseSpeed(s) + 1.3 * this.boost;
    this.speed += (target - this.speed) * Math.min(1, dt * (this.t < 1 ? 4 : 2.5));
    this.boost = Math.max(0, this.boost - dt / 3);
    this.dist += this.speed * dt;

    this.u += (input - this.u) * Math.min(1, dt * 16);

    const G = gravity(s);
    const T = control(s);
    let tau = 0;
    this.windNow = 0;
    const ev = this.course.events;
    while (this.next < ev.length && ev[this.next].e < s - 2) this.next++;
    for (let i = this.next; i < ev.length && ev[i].s < s + 40; i++) {
      const e = ev[i];
      if (!this.warned.has(e.id) && e.s - s < this.speed * 1.4) {
        this.warned.add(e.id);
        this.out.push({ k: 'warn', e });
      }
      if (e.type === 'bump') {
        if (s < e.s && this.dist >= e.s) {
          this.om += e.dir * e.str * (TUNE.bump0 + TUNE.bumpAdd * e.hard);
          this.out.push({ k: 'bump', e });
        }
      } else {
        const w = windowAt(e, s);
        if (w > 0) {
          const flutter = e.type === 'wind' ? 0.8 + 0.35 * Math.sin(this.t * 5 + e.id) : 1;
          const [p0, p1] = e.type === 'curve' ? [TUNE.curve0, TUNE.curveAdd] : [TUNE.push0, TUNE.pushAdd];
          const p = e.dir * e.str * w * flutter * (p0 + p1 * e.hard);
          tau += p * T;
          if (e.type === 'wind') this.windNow = e.dir * w;
          if (e.type === 'shove' && !e.hit) { e.hit = true; this.om += e.dir * 0.2; this.out.push({ k: 'shove', e }); }
        }
      }
    }
    // 여러 힘이 같은 쪽으로 겹쳐도 버틸 수 있는 만큼만 민다
    const cap = (TUNE.cap0 + TUNE.capAdd * grow(s, 210)) * T;
    tau = clamp(tau, -cap, cap);
    this.push = tau / T;

    // 출발하고 2초 동안만 봐준다
    const ease = this.calm ? 0.3 : clamp(this.t / 2, 0.3, 1);
    const g = G * Math.sin(this.th) * ease;
    const acc = g + (this.ph / BENDY) * T + tau - TUNE.damp * this.om;
    const w = TUNE.sway;
    const bend = w * w * (this.u * BENDY - this.ph) - 2 * TUNE.slack * w * this.pv - TUNE.drag * (acc - g);
    this.om += acc * dt;
    this.th += this.om * dt;
    this.pv += bend * dt;
    this.ph = clamp(this.ph + this.pv * dt, -1.15, 1.15);

    // 발을 디딜 때마다 몸이 조금씩 흔들린다
    const cycle = 1.5 + 0.2 * this.speed;
    const before = Math.floor(this.phase / Math.PI);
    this.phase += ((this.speed * dt) / cycle) * Math.PI * 2;
    const after = Math.floor(this.phase / Math.PI);
    if (after !== before) {
      const side = after % 2 ? 1 : -1;
      const amp = (1 + grow(s, 210) * 0.6) * ease;
      this.om += (side * TUNE.stepKick + (this.rand() - 0.5) * 2 * TUNE.stepRand) * amp;
      this.pv += (-side * 0.5 + (this.rand() - 0.5) * 2) * TUNE.stepWaist * amp;
      this.out.push({ k: 'step', side });
    }

    // 크게 기울었다가 버텨 내면 잠깐 빨라진다
    const a = Math.abs(this.th);
    if (a > FALL * 0.62) this.armed = true;
    else if (this.armed && a < FALL * 0.24) {
      this.armed = false;
      this.saves++;
      this.boost = 1;
      this.out.push({ k: 'save', n: this.saves });
    }

    const lap = Math.floor(this.dist / LAP);
    if (lap > this.lap) {
      this.lap = lap;
      this.out.push({ k: 'lap', n: lap });
    }

    if (a >= FALL) {
      this.fallen = true;
      this.out.push({ k: 'fall', dir: Math.sign(this.th) });
    }
  }
}
