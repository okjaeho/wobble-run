// 소리는 파일 없이 브라우저가 바로 만들어 낸다.
export class Sound {
  constructor() {
    this.on = true;
    try { this.on = localStorage.getItem('wobble.mute') !== '1'; } catch {}
  }
  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = (this.ac = new AC());
      this.master = ac.createGain();
      this.master.gain.value = this.on ? 0.7 : 0;
      const comp = ac.createDynamicsCompressor();
      this.master.connect(comp).connect(ac.destination);
      const n = ac.sampleRate, buf = ac.createBuffer(1, n * 2, n), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      // 바람 소리는 계속 켜 두고 크기만 바꾼다
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      this.windF = ac.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.8;
      this.windG = ac.createGain(); this.windG.gain.value = 0;
      src.connect(this.windF).connect(this.windG).connect(this.master); src.start();
      // 관중석 웅성거림. 아슬아슬하면 커진다
      const cr = ac.createBufferSource(); cr.buffer = buf; cr.loop = true; cr.playbackRate.value = 0.7;
      this.crowdG = ac.createGain(); this.crowdG.gain.value = 0;
      for (const [f, q, v] of [[480, 1.4, 1], [950, 2, 0.7], [1700, 2.4, 0.25]]) { const b = ac.createBiquadFilter(), k = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; k.gain.value = v; cr.connect(b).connect(k).connect(this.crowdG); }
      this.crowdG.connect(this.master); cr.start();
      // 기울수록 높아지는 휘청 소리
      this.wob = ac.createOscillator(); this.wob.type = 'triangle'; this.wob.frequency.value = 300;
      this.wobG = ac.createGain(); this.wobG.gain.value = 0;
      this.wob.connect(this.wobG).connect(this.master); this.wob.start();
    }
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
  }
  toggle() {
    this.on = !this.on;
    try { localStorage.setItem('wobble.mute', this.on ? '0' : '1'); } catch {}
    if (this.ac) this.master.gain.setTargetAtTime(this.on ? 0.7 : 0, this.ac.currentTime, 0.02);
    return this.on;
  }
  tone(f0, f1, len, { type = 'sine', vol = 0.2, at = 0 } = {}) {
    if (!this.ac) return;
    const t = this.ac.currentTime + at, o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + len + 0.02);
  }
  hiss(freq, len, { vol = 0.2, type = 'lowpass', at = 0, q = 0.7 } = {}) {
    if (!this.ac) return;
    const t = this.ac.currentTime + at, s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }
  step(side) {
    this.hiss(side > 0 ? 900 : 760, 0.07, { vol: 0.22 });
    this.tone(side > 0 ? 150 : 132, 70, 0.07, { vol: 0.16 });
  }
  bump() { this.tone(210, 60, 0.16, { type: 'square', vol: 0.12 }); this.hiss(1500, 0.1, { vol: 0.25 }); }
  save(n) { const f = 520 * 2 ** (Math.min(n, 12) / 24); this.tone(f, f * 1.02, 0.12, { type: 'triangle', vol: 0.2 }); this.tone(f * 1.5, f * 1.52, 0.2, { type: 'triangle', vol: 0.2, at: 0.08 }); }
  hundred() { [784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.18, { type: 'triangle', vol: 0.14, at: i * 0.07 })); }
  record() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.26, { type: 'triangle', vol: 0.17, at: i * 0.09 })); }
  fall() { this.tone(900, 170, 0.5, { type: 'triangle', vol: 0.2 }); }
  thud(p) { const v = Math.min(0.55, 0.12 + p * 0.06); this.tone(120, 38, 0.24, { vol: v }); this.hiss(500, 0.18, { vol: v * 0.8 }); }
  // 출발 호루라기
  start() {
    if (!this.ac) return;
    const t = this.ac.currentTime, o = this.ac.createOscillator(), l = this.ac.createOscillator(), lg = this.ac.createGain(), g = this.ac.createGain();
    o.type = 'square'; o.frequency.value = 2350; l.frequency.value = 38; lg.gain.value = 140; l.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.02); g.gain.setValueAtTime(0.045, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 0.38);
    o.connect(g).connect(this.master); o.start(t); l.start(t); o.stop(t + 0.4); l.stop(t + 0.4);
    this.hiss(2600, 0.34, { vol: 0.05, type: 'bandpass' });
  }
  squeak() { const f = 1500 + Math.random() * 700; this.tone(f, f * 1.25, 0.07, { type: 'triangle', vol: 0.05 }); }
  shove() { this.hiss(420, 0.12, { vol: 0.4 }); this.tone(170, 80, 0.12, { vol: 0.2 }); }
  // 짝짝 짝짝짝
  clap() { [0, 0.2, 0.42, 0.55, 0.68].forEach((at) => { for (let i = 0; i < 4; i++) this.hiss(1300 + Math.random() * 900, 0.06, { vol: 0.13, type: 'bandpass', at: at + Math.random() * 0.025, q: 1.2 }); }); }
  live(danger, wind, cheer = 0, base = 0.05) {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.windG.gain.setTargetAtTime(Math.abs(wind) * 0.35, t, 0.08);
    this.windF.frequency.setTargetAtTime(420 + Math.abs(wind) * 500, t, 0.1);
    this.crowdG.gain.setTargetAtTime(base + cheer * 0.2 + Math.sin(performance.now() / 700) * 0.01, t, 0.12);
    const k = Math.max(0, (danger - 0.45) / 0.55);
    this.wobG.gain.setTargetAtTime(k * 0.075, t, 0.03);
    this.wob.frequency.setTargetAtTime(260 + 420 * k + Math.sin(performance.now() / 26) * 28 * k, t, 0.02);
  }
}
