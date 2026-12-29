// 사람 흉내를 내는 조작기. 첫 화면의 시범과 난이도 측정에 쓴다.
// 눈으로 본 것이 늦게 손에 전해지고, 각도를 조금 틀리게 읽는다.
// gain: 기울기 속도, 상체 꺾임, 상체 속도를 얼마나 미리 읽는가(연습한 만큼 커진다)
export class Bot {
  constructor({ delay = 0.22, noise = 0.05, gain = [0.6, 0.5, 0.1], dead = 0.06, hold = 0.07, rand = Math.random } = {}) {
    Object.assign(this, { delay, noise, gain, dead, hold, rand });
    this.buf = [];
    this.t = 0;
    this.out = 0;
    this.since = 0;
    this.err = 0;
  }
  step(dt, sim) {
    this.t += dt;
    this.since += dt;
    this.buf.push([this.t, sim.th, sim.om, sim.ph, sim.pv]);
    while (this.buf.length > 1 && this.buf[1][0] <= this.t - this.delay) this.buf.shift();
    const [, th, om, ph, pv] = this.buf[0], [a, b, c] = this.gain;
    // 읽기 오차는 천천히 흔들린다
    this.err += (-this.err * 3 + (this.rand() - 0.5) * 2 * this.noise * 40) * dt;
    const see = th + om * a + ph * b + pv * c + this.err;
    let want = 0;
    if (see > this.dead) want = -1;
    else if (see < -this.dead) want = 1;
    if (want !== this.out && this.since > this.hold) {
      this.out = want;
      this.since = 0;
    }
    return this.out;
  }
}
