// 캐릭터. 몸을 관절점 17개로 다룬다.
// 달리는 자세와 넘어지는 동작이 모두 이 점들만 움직이고, draw() 가 그 점을 friend.js 의 뼈에 옮긴다.
import * as THREE from 'three';
import { FALL } from './sim.js';
import { Friend, ARM, HAND, LEG, FOOT, HEAD, SIDE, DOWN } from './friend.js';

const V = THREE.Vector3;
export const J = ['P', 'N', 'H', 'sL', 'sR', 'eL', 'eR', 'hL', 'hR', 'pL', 'pR', 'kL', 'kR', 'aL', 'aR', 'tL', 'tR'];
let LEN; // 모델에서 잰 뼈 길이
const SIDES = [['L', -1], ['R', 1]];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _T = new V(), _A = new V(), _F = new V(), _u = new V(), _f = new V(), _r = new V();
const _m = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

function footPath(p, stride, lift) {
  const c = (((p / (Math.PI * 2)) % 1) + 1) % 1;
  if (c < 0.32) {
    const k = c / 0.32;
    return { f: lerp(0.5, -0.5, k) * stride, y: 0, toe: k > 0.7 ? -(k - 0.7) * 1.6 : 0, air: 0 };
  }
  const k = (c - 0.32) / 0.68;
  const e = k * k * (3 - 2 * k);
  return { f: lerp(-0.5, 0.5, e) * stride, y: lift * (Math.sin(Math.PI * k) * 0.7 + Math.sin(Math.PI * Math.min(1, k * 1.7)) * 0.7), toe: -0.9 * Math.sin(Math.PI * Math.min(1, k * 1.5)), air: k };
}

export class Runner {
  // far 는 옆 반 선수처럼 멀리서만 보이는 사람
  constructor(lib, { name = '', look, far = false } = {}) {
    this.f = new Friend(lib, { far });
    this.root = this.f.root;
    if (look) this.f.wear(look);
    this.p = {};
    for (const n of J) this.p[n] = new V();
    this.rag = null;
    this.wind = 0;
    this.spine = new V(); // 등이 휜 정도
    this.head2 = { a: 0, v: 0 }; // 덜렁거리는 머리
    this.tail = { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0 }; // 출렁이는 꽁지머리
    this.soft = null; // 덜렁거리는 팔꿈치와 손
    this.feet = { L: { x: 0, from: 0, to: 0, air: 0 }, R: { x: 0, from: 0, to: 0, air: 0 } };
    const R = this.f.J, d = (a, b) => R[a].distanceTo(R[b]);
    LEN = { thigh: d('pL', 'kL'), shin: d('kL', 'aL'), torso: d('P', 'N'), neck: d('N', 'H'), upper: d('sL', 'eL'), fore: d('eL', 'hL'), foot: 0.17, hip: R.pL.x, sho: R.sL.x, drop: R.N.y - R.sL.y, ankle: R.aL.y, stand: R.P.y };
    if (name) this.bib(name);
  }
  // 등에 핀으로 단 이름표
  bib(text) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 216;
    const g = c.getContext('2d');
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, 384, 216); g.strokeStyle = '#d3203f'; g.lineWidth = 10; g.strokeRect(16, 16, 352, 184);
    g.fillStyle = '#1d191f'; g.font = '122px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 192, 116, 316);
    g.fillStyle = '#8d929c'; for (const [x, y] of [[9, 9], [375, 9], [9, 207], [375, 207]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(0.235, 0.132, 10, 4), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, -1.35 * P.getX(i) ** 2 - 0.55 * (P.getY(i) - 0.066) ** 2);
    geo.computeVertexNormals(); geo.rotateY(Math.PI);
    const m = this.tag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide }));
    m.castShadow = true; this.f.bones[3].add(m); m.position.set(0, -0.075, -0.128);
  }
  mood(m, dt) { this.f.mood(m, dt); }

  // ── 달리는 자세 ───────────────────────────────────────
  // th: 다리 기울기, ph: 상체가 더 꺾인 각도
  pose({ phase, th, ph = 0, speed, dt, bank = 0 }) {
    this.rag = this.seat = null;
    const p = this.p;
    const danger = clamp(Math.abs(th) / FALL, 0, 1);
    const stride = Math.min(0.98, 0.42 + speed * 0.05);
    const lift = 0.12 + Math.min(0.2, speed * 0.02);
    const cs = Math.cos(th), sn = Math.sin(th);
    const tilt = (v) => { const x = v.x, y = v.y; v.x = x * cs + y * sn; v.y = -x * sn + y * cs; return v; };
    const loose = 0.35 + danger;

    const bob = 0.035 * Math.cos(phase * 2 - 0.9);
    const pop = clamp(-ph * 0.13, -0.11, 0.11); // 엉덩이는 상체 반대로 빠진다
    const hipY = LEN.stand - 0.055;
    tilt(p.P.set(pop, hipY + bob, 0));
    const roll = Math.sin(phase) * 0.06 - ph * 0.1;
    for (const [s, k] of SIDES) {
      tilt(p['p' + s].set(pop + k * LEN.hip, hipY + bob + roll * k * 0.4, 0));
      const f = footPath(phase + (k > 0 ? 0 : Math.PI), stride, lift);
      // 발은 디딜 때마다 조금씩 엉뚱한 곳에 떨어진다
      const F = this.feet[s];
      if (f.air > 0 && F.air === 0) { F.from = F.x; F.to = (Math.random() - 0.5) * 0.17 * loose + clamp(th + ph * 0.3, -0.7, 0.7) * 0.2; }
      F.air = f.air; if (f.air > 0) F.x = lerp(F.from, F.to, smooth(0.15, 0.95, f.air));
      const a = p['a' + s].set(k * 0.085 + F.x, LEN.ankle + f.y, -f.f - 0.02);
      tilt(a);
      a.y = Math.max(a.y, LEN.ankle + Math.max(0, a.x * bank));
      this.knee(p['p' + s], a, p['k' + s], k * (0.2 + 0.28 * Math.sin(phase * 2 + k)) + ph * 0.7 + th * 0.2);
      p['t' + s].set(k * 0.18 + Math.sin(phase + k) * 0.12, Math.sin(f.toe), -Math.cos(f.toe)).normalize().multiplyScalar(LEN.foot).add(a);
    }

    // 상체는 허리부터 휘어 올라간다
    const pitch = 0.1 + speed * 0.012 + Math.cos(phase * 2) * 0.035;
    const low = th - ph * 0.3, mid = th + ph * 0.62, top = th + ph * 1.35;
    const up = _a.set(Math.sin(mid) * Math.cos(pitch), Math.cos(mid) * Math.cos(pitch), -Math.sin(pitch));
    p.N.copy(p.P).addScaledVector(up, LEN.torso * (1 - Math.min(0.12, ph * ph * 0.09)));
    this.spine.set(Math.sin(low), Math.cos(low), -pitch * 0.5).multiplyScalar(LEN.torso * 0.5).add(p.P).addScaledVector(p.P, -0.5).addScaledVector(p.N, -0.5);

    // 머리는 용수철에 얹힌 것처럼 늦게 따라온다
    const hd = this.head2, n = clamp(Math.round(dt * 120), 0, 12), h = n ? dt / n : 0;
    const want = th * 0.72 + ph * 1.1;
    if (!this.soft) { hd.a = want; hd.v = 0; }
    for (let i = 0; i < n; i++) { hd.v += ((want - hd.a) * 95 - hd.v * 3.4) * h; hd.a += hd.v * h; }
    hd.a = clamp(hd.a, want - 0.7, want + 0.7);
    p.H.copy(p.N).add(_b.set(Math.sin(hd.a) * LEN.neck, Math.cos(hd.a) * LEN.neck, -0.028 - Math.cos(phase * 2 - 0.8) * 0.012));

    const twist = Math.sin(phase) * 0.26 * (1 - danger);
    const right = _c.set(Math.cos(top), -Math.sin(top), twist).normalize();
    // 팔: 평소에는 벌린 채 흐느적거리고, 위험하면 크게 휘젓는다
    const w = smooth(0.05, 0.45, danger) * 0.55 + 0.45;
    const mill = smooth(0.42, 0.75, danger);
    this.wind += dt * (4 + 11 * mill) * (th > 0 ? -1 : 1);
    const first = !this.soft;
    if (first) { this.soft = {}; for (const [s] of SIDES) for (const q of ['e', 'h']) this.soft[q + s] = new V(); }
    const K = 105 + 130 * mill, C = 4.2;
    for (const [s, k] of SIDES) {
      const sh = p['s' + s].copy(p.N).addScaledVector(up, -LEN.drop).addScaledVector(right, k * LEN.sho);
      const sw = Math.sin(phase) * -k; // 반대쪽 다리와 함께 흔든다
      const ru = _b.set(k * 0.42, -0.8, -sw * 0.8).normalize();
      const rf = _d.set(k * 0.15, 0.1 + sw * 0.35, -0.85 - sw * 0.1).normalize();
      const beta = 0.05 - k * (th + ph * 0.55) * 0.95 + Math.sin(this.wind + (k > 0 ? 0 : 1.1)) * (0.16 + 1.2 * mill);
      const fore = beta + 0.3 + Math.sin(this.wind - 0.7) * 0.7 * mill;
      const zz = Math.cos(this.wind + (k > 0 ? 0 : 1.1)) * 0.6 * mill;
      ru.lerp(_e.set(k * Math.cos(beta), Math.sin(beta), zz), w).normalize();
      rf.lerp(_e.set(k * Math.cos(fore), Math.sin(fore), zz - 0.15), w).normalize();
      const e = p['e' + s], hh = p['h' + s], ve = this.soft['e' + s], vh = this.soft['h' + s];
      const te = _e.copy(sh).addScaledVector(ru, LEN.upper), tx = te.x + rf.x * LEN.fore, ty = te.y + rf.y * LEN.fore, tz = te.z + rf.z * LEN.fore;
      if (first) { e.copy(te); hh.set(tx, ty, tz); }
      for (let i = 0; i < n; i++) {
        swing(e, ve, te.x, te.y, te.z, K * 1.4, C * 1.3, h, sh, LEN.upper);
        swing(hh, vh, tx, ty, tz, K, C, h, e, LEN.fore);
      }
      if (!n) { hold(e, sh, LEN.upper); hold(hh, e, LEN.fore); }
    }
    this.draw();
  }

  knee(h, a, k, side) {
    const d = _d.subVectors(a, h);
    let L = d.length();
    const max = LEN.thigh + LEN.shin - 0.005;
    if (L > max) { a.copy(h).addScaledVector(d, max / L); d.subVectors(a, h); L = max; }
    d.multiplyScalar(1 / L);
    const x = (LEN.thigh ** 2 - LEN.shin ** 2 + L * L) / (2 * L);
    const y = Math.sqrt(Math.max(0, LEN.thigh ** 2 - x * x));
    const fwd = _c.set(side, 0.15, -1);
    fwd.addScaledVector(d, -fwd.dot(d)).normalize();
    k.copy(h).addScaledVector(d, x).addScaledVector(fwd, y);
  }

  // ── 넘어지기 ──────────────────────────────────────────
  startFall({ om, pv = 0, speed, dir }) {
    const p = this.p;
    const bones = [['P', 'N'], ['N', 'H'], ['N', 'sL'], ['N', 'sR'], ['sL', 'sR'], ['sL', 'eL'], ['eL', 'hL'], ['sR', 'eR'], ['eR', 'hR'],
      ['P', 'pL'], ['P', 'pR'], ['pL', 'pR'], ['pL', 'kL'], ['kL', 'aL'], ['pR', 'kR'], ['kR', 'aR'], ['aL', 'tL'], ['aR', 'tR'],
      ['sL', 'pL'], ['sR', 'pR'], ['sL', 'pR'], ['sR', 'pL'], ['sL', 'P'], ['sR', 'P'], ['H', 'sL'], ['H', 'sR'], ['kL', 'tL'], ['kR', 'tR'], ['N', 'pL'], ['N', 'pR']];
    const min = [['H', 'P', 0.64], ['kL', 'sL', 0.34], ['kR', 'sR', 0.34], ['aL', 'pL', 0.3], ['aR', 'pR', 0.3], ['kL', 'kR', 0.18], ['aL', 'aR', 0.16], ['hL', 'P', 0.22], ['hR', 'P', 0.22], ['hL', 'H', 0.27], ['hR', 'H', 0.27], ['eL', 'H', 0.24], ['eR', 'H', 0.24], ['hL', 'sL', 0.2], ['hR', 'sR', 0.2]];
    const radius = { P: 0.12, N: 0.12, H: 0.13, sL: 0.08, sR: 0.08, pL: 0.1, pR: 0.1, kL: 0.075, kR: 0.075, aL: 0.07, aR: 0.07, tL: 0.05, tR: 0.05, eL: 0.055, eR: 0.055, hL: 0.045, hR: 0.045 };
    const spin = dir * Math.max(2.4, Math.abs(om) * 1.15);
    const vel = {};
    for (const n of J) {
      const q = p[n], t = clamp((q.y - 0.8) / 0.7, 0, 1);
      vel[n] = new V(spin * q.y * 0.85 + clamp(pv, -6, 6) * t * 0.25, 1.2 - spin * q.x * 0.6 + Math.random() * 0.6, -speed * (0.7 + q.y * 0.3));
    }
    // 팔은 휘젓던 기세를 이어 가고, 발은 걸려서 뒤에 남는다
    for (const n of ['eL', 'eR', 'hL', 'hR']) if (this.soft) vel[n].addScaledVector(this.soft[n], 0.5);
    for (const n of ['aL', 'aR', 'tL', 'tR']) { vel[n].z *= 0.4; vel[n].y += 1.6 + Math.random() * 0.8; }
    this.rag = {
      bones: bones.map(([a, b]) => [p[a], p[b], p[a].distanceTo(p[b])]),
      min: min.map(([a, b, d]) => [p[a], p[b], d]),
      pts: J.map((n) => ({ q: p[n], old: p[n].clone().addScaledVector(vel[n], -1 / 120), r: radius[n] })),
      acc: 0,
    };
  }

  stepFall(dt) {
    const R = this.rag;
    if (!R) return 0;
    let thud = 0;
    R.acc += Math.min(dt, 0.05);
    const h = 1 / 120;
    while (R.acc >= h) {
      R.acc -= h;
      this.spine.multiplyScalar(0.985);
      for (const o of R.pts) {
        const { q, old } = o;
        const vx = (q.x - old.x) * 0.999, vy = (q.y - old.y) * 0.999, vz = (q.z - old.z) * 0.999;
        old.copy(q);
        q.x += vx; q.y += vy - 13 * h * h; q.z += vz;
      }
      for (let i = 0; i < 10; i++) {
        for (const [a, b, d] of R.bones) {
          _a.subVectors(b, a); const L = _a.length() || 1e-4; _a.multiplyScalar((L - d) / L / 2);
          a.add(_a); b.sub(_a);
        }
        for (const [a, b, d] of R.min) {
          _a.subVectors(b, a); const L = _a.length() || 1e-4;
          if (L < d) { _a.multiplyScalar((L - d) / L / 2); a.add(_a); b.sub(_a); }
        }
        for (const o of R.pts) if (o.q.y < o.r) o.q.y = o.r;
      }
      for (const o of R.pts) {
        if (o.q.y <= o.r + 0.002) {
          const vy = (o.q.y - o.old.y) / h;
          if (o.r >= 0.12 && vy < -1.2) thud = Math.max(thud, -vy);
          // 바닥에 쓸리며 멈춘다
          o.old.x = o.q.x - (o.q.x - o.old.x) * 0.95;
          o.old.z = o.q.z - (o.q.z - o.old.z) * 0.965;
          o.old.y = o.q.y;
        }
      }
    }
    this.draw();
    return thud;
  }

  // ── 넘어진 다음: 이쪽을 보고 주저앉아 바닥을 치며 울거나, 새 기록이면 만세를 한다 ──
  sit(t, happy) {
    const p = this.p;
    if (!this.seat) { this.seat = { x: p.P.x, z: p.P.z, from: {} }; for (const n of J) this.seat.from[n] = p[n].clone(); this.soft = null; }
    const { x, z, from } = this.seat, k = smooth(0, 0.5, t), beat = t * (happy ? 9 : 11);
    const sway = Math.sin(t * (happy ? 5 : 3.2)) * (happy ? 0.09 : 0.05), hop = Math.abs(Math.sin(beat / 2)) * (happy ? 0.07 : 0.025);
    const to = (n, dx, y, dz) => p[n].copy(from[n]).lerp(_a.set(x + dx, y, z + dz), k);
    to('P', 0, 0.145 + hop, 0); to('N', sway, 0.69 + hop, happy ? -0.06 : 0.06); to('H', sway * 1.8, 0.865 + hop, happy ? -0.04 : 0.11);
    for (const [s, r] of SIDES) {
      const o = -r, w = Math.sin(beat + (r > 0 ? 0 : Math.PI)), up = Math.max(0, w); // 이쪽을 보므로 오른쪽이 화면 왼쪽이다
      to('s' + s, sway + o * LEN.sho, 0.69 - LEN.drop + hop, happy ? -0.06 : 0.05); to('p' + s, o * LEN.hip, 0.145 + hop, 0);
      const kick = (happy ? 0.05 : 0.13) * Math.max(0, -w);
      to('k' + s, o * 0.19, 0.335 + kick, 0.345); to('a' + s, o * 0.25, 0.1 + kick * 1.6, 0.655); to('t' + s, o * 0.31, 0.25 + kick * 1.5, 0.7);
      if (happy) { to('e' + s, sway + o * (0.39 + 0.03 * w), 0.83 + hop, 0); to('h' + s, sway * 2 + o * (0.36 + 0.09 * w), 1.09 + hop, 0.05); }
      else { to('e' + s, sway + o * 0.36, 0.43 + up * 0.26, 0.12); to('h' + s, o * 0.42, 0.15 + up * 0.55, 0.26 - up * 0.06); }
    }
    this.spine.multiplyScalar(0.8);
    this.draw();
  }

  // ── 점을 뼈에 옮기기 ──────────────────────────────────
  draw() {
    const p = this.p, B = this.f.bones, up = _T, right = _A, C = (this.C ||= new V());
    const hipR = (this.hipR ||= new V()).subVectors(p.pR, p.pL).normalize(), shR = (this.shR ||= new V()).subVectors(p.sR, p.sL).normalize();
    // 몸통: P → C → N 으로 휜다
    C.addVectors(p.P, p.N).multiplyScalar(0.5).add(this.spine);
    for (let i = 0; i < 6; i++) {
      const t = i / 5, k = 1 - t;
      B[i].position.copy(p.P).multiplyScalar(k * k).addScaledVector(C, 2 * t * k).addScaledVector(p.N, t * t);
      up.copy(C).sub(p.P).multiplyScalar(k).addScaledVector(_a.subVectors(p.N, C), t);
      this.frame(B[i], up, _f.crossVectors(up, right.lerpVectors(hipR, shR, t)));
    }
    const chest = B[5].quaternion, hips = B[0].quaternion, ci = _q1.copy(chest).invert(), hi = _q2.copy(hips).invert();
    const front = (this.fr ||= new V()).set(0, 0, 1).applyQuaternion(chest);
    for (const [s, k] of SIDES) {
      const e = p['e' + s], h = p['h' + s];
      this.f.nodes(ARM[s], [p['s' + s], e, h], 0.5); this.f.turn(ARM[s], SIDE[s], chest, ci);
      // 손목은 힘이 빠져 아래로 처지고 뒤늦게 따라온다
      _a.subVectors(h, e).normalize(); _a.y -= 0.35; if (this.soft) _a.addScaledVector(this.soft['h' + s], -0.09).normalize(); else _a.normalize();
      _a.y = Math.max(_a.y, -(h.y - 0.03) / 0.17); _a.normalize();
      B[HAND[s]].position.copy(h); B[HAND[s]].quaternion.copy(chest).multiply(_q3.setFromUnitVectors(SIDE[s], _b.copy(_a).applyQuaternion(ci)));
      this.f.nodes(LEG[s], [p['p' + s], p['k' + s], p['a' + s]], 0.42); this.f.turn(LEG[s], DOWN, hips, hi);
      const foot = B[FOOT[s]]; foot.position.copy(p['a' + s]);
      this.frame(foot, _b.subVectors(p['k' + s], p['a' + s]), _c.subVectors(p['t' + s], p['a' + s]).normalize(), true);
    }
    const hu = _b.subVectors(p.H, p.N).normalize(), head = B[HEAD];
    head.position.copy(p.H);
    // 달릴 때는 고개를 들고, 구를 때는 목을 따라간다
    if (!this.rag) { hu.z = 0.08; hu.normalize(); }
    this.frame(head, hu, front);
    this.whip(p.H);
  }
  // 꽁지머리는 머리가 움직인 반대쪽으로 출렁인다
  whip(H) {
    const T = this.tail, vx = clamp(H.x - T.px, -0.06, 0.06), vz = clamp(H.y - T.pz, -0.06, 0.06); T.px = H.x; T.pz = H.y;
    T.vx += (-T.x * 0.05 - vx * 0.9) - T.vx * 0.09; T.vz += (-T.z * 0.06 - vz * 0.9) - T.vz * 0.1; T.x = clamp(T.x + T.vx, -0.2, 0.2); T.z = clamp(T.z + T.vz, -0.14, 0.14);
    this.f.u.uSway.value.set(-T.x, T.z, 0);
  }
  // 앞(+z)과 위(+y)를 맞춘다. keepFront 이면 앞쪽을 정확히 맞춘다.
  frame(o, up, front, keepFront = false) {
    _u.copy(up).normalize(); _f.copy(front).normalize();
    _F.crossVectors(_u, _f);
    if (_F.lengthSq() < 1e-5) return; // 위와 앞이 겹치면 직전 방향을 그대로 쓴다
    _F.normalize();
    if (keepFront) _u.crossVectors(_f, _F).normalize(); else _f.crossVectors(_F, _u).normalize();
    o.quaternion.setFromRotationMatrix(_m.makeBasis(_F, _u, _f));
  }
}

// 약한 근육으로 목표를 따라가면서 길이는 지키는 점
function swing(q, v, x, y, z, K, C, h, from, len) {
  v.x += ((x - q.x) * K - v.x * C) * h; v.y += ((y - q.y) * K - v.y * C - 9) * h; v.z += ((z - q.z) * K - v.z * C) * h;
  const ox = q.x, oy = q.y, oz = q.z;
  q.addScaledVector(v, h); hold(q, from, len);
  v.set((q.x - ox) / h, (q.y - oy) / h, (q.z - oz) / h);
  const sp = v.length(); if (sp > 14) v.multiplyScalar(14 / sp);
}
function hold(q, from, len) {
  _F.subVectors(q, from); const L = _F.length() || 1e-4;
  q.copy(from).addScaledVector(_F, len / L);
}
