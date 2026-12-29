// 캐릭터. 몸을 관절점 17개로 다룬다.
// 달리는 자세와 넘어지는 동작이 모두 이 점들만 움직이고, 팔다리와 몸통은 그 점을 지나는 휘는 관으로 그린다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FALL } from './sim.js';
import { buildHead } from './head.js';
import { hoodie, vest, pants, half } from './face.js';

const V = THREE.Vector3;
export const J = ['P', 'N', 'H', 'sL', 'sR', 'eL', 'eR', 'hL', 'hR', 'pL', 'pR', 'kL', 'kR', 'aL', 'aR', 'tL', 'tR'];
const LEN = { thigh: 0.4, shin: 0.4, torso: 0.46, neck: 0.285, upper: 0.26, fore: 0.25, foot: 0.17 };
const SIDES = [['L', -1], ['R', 1]];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _T = new V(), _A = new V(), _F = new V(), _u = new V(), _f = new V(), _r = new V();
const _m = new THREE.Matrix4();

const inks = {};
const inkOf = (w) => {
  if (inks[w]) return inks[w];
  const m = inks[w] = new THREE.MeshBasicMaterial({ color: 0x17131b, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${w.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + w;
  return m;
};

// 점을 따라 휘는 관. 둘레의 0 은 몸의 오른쪽, 1/4 은 앞이다. 고리는 아래에서 위로 센다
class Hose {
  constructor(parent, rx, rz, mat, seg = 14, ink = 0.013) {
    this.rx = rx; this.rz = rz; this.seg = seg; this.n = rx.length;
    const C = this.n * (seg + 1), uv = [], idx = [];
    for (let i = 0; i < this.n; i++) for (let j = 0; j <= seg; j++) uv.push(j / seg, i / (this.n - 1));
    for (let i = 0; i < this.n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = this.geo = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(new Float32Array(C * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.N = new THREE.BufferAttribute(new Float32Array(C * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.at = Array.from({ length: this.n }, () => new V());
    this.cs = Array.from({ length: seg + 1 }, (_, j) => [Math.cos((j / seg) * Math.PI * 2), Math.sin((j / seg) * Math.PI * 2)]);
    for (const m of [mat, inkOf(ink)]) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.castShadow = m === mat; parent.add(o); }
  }
  // ref0 → ref1: 아래와 위에서 몸의 오른쪽이 어디인가
  update(ref0, ref1) {
    const P = this.P.array, N = this.N.array, at = this.at, n = this.n;
    let o = 0;
    for (let i = 0; i < n; i++) {
      _T.subVectors(at[Math.min(n - 1, i + 1)], at[Math.max(0, i - 1)]).normalize();
      _A.lerpVectors(ref0, ref1, i / (n - 1)); _A.addScaledVector(_T, -_A.dot(_T));
      if (_A.lengthSq() < 1e-4) _A.set(_T.y, -_T.x, 0.01); _A.normalize();
      _F.crossVectors(_T, _A);
      const a = this.rx[i], b = this.rz[i], q = at[i];
      for (let j = 0; j <= this.seg; j++) {
        const [c, s] = this.cs[j];
        P[o] = q.x + _A.x * c * a + _F.x * s * b; P[o + 1] = q.y + _A.y * c * a + _F.y * s * b; P[o + 2] = q.z + _A.z * c * a + _F.z * s * b;
        N[o] = _A.x * c + _F.x * s; N[o + 1] = _A.y * c + _F.y * s; N[o + 2] = _A.z * c + _F.z * s;
        o += 3;
      }
    }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
}
// a → m → b 를 지나는 둥근 선. soft 가 클수록 고무관처럼 휜다
function bendTo(out, a, m, b, t, soft) {
  const k = 1 - t;
  _u.copy(m).multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(b, -0.5);
  out.copy(a).multiplyScalar(k * k).addScaledVector(_u, 2 * k * t).addScaledVector(b, t * t);
  if (t < 0.5) _f.lerpVectors(a, m, t * 2); else _f.lerpVectors(m, b, t * 2 - 1);
  return out.lerp(_f, 1 - soft);
}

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

const HERO = { skin: 0xffd6b8, hair: 0x35272a };
const RIVAL = { skin: 0xf1bd97, hair: 0x211b20, vest: '#2f62d8', sleeve: '#f4f1f6', shorts: '#26242f', no: '3' };

export class Runner {
  // look 이 없으면 주인공, 있으면 조끼를 입은 옆 반 선수
  constructor({ name = '', look = null } = {}) {
    this.hero = !look;
    this.c = look ? { ...RIVAL, ...look } : HERO;
    this.name = name;
    this.root = new THREE.Group();
    this.p = {};
    for (const n of J) this.p[n] = new V();
    this.rag = null;
    this.wind = 0;
    this.spine = new V(); // 등이 휜 정도
    this.head2 = { a: 0, v: 0 }; // 덜렁거리는 머리
    this.soft = null; // 덜렁거리는 팔꿈치와 손
    this.feet = { L: { x: 0, from: 0, to: 0, air: 0 }, R: { x: 0, from: 0, to: 0, air: 0 } };
    this.build();
  }

  // ── 모양 ──────────────────────────────────────────────
  build() {
    const { c, root, hero } = this;
    const mats = {};
    const mat = (k) => (mats[k] ||= new THREE.MeshLambertMaterial({ color: k, emissive: k === c.skin ? new THREE.Color(k).multiplyScalar(0.2) : 0 }));
    const cloth = (map) => new THREE.MeshLambertMaterial({ map });
    const add = (parent, geo, k, ink = 0.012) => {
      const m = new THREE.Mesh(geo, mat(k)); m.castShadow = true;
      if (ink) m.add(new THREE.Mesh(geo, inkOf(ink)));
      parent.add(m); return m;
    };
    // 몸통
    this.torso = new Hose(root, [0.158, 0.172, 0.188, 0.185, 0.182, 0.186, 0.19, 0.178, 0.135, 0.074], [0.132, 0.143, 0.155, 0.15, 0.147, 0.15, 0.148, 0.134, 0.106, 0.07], cloth(hero ? hoodie(this.name) : vest(c.vest, c.no)), 22);
    this.torsoAt = [-0.105, -0.06, -0.02, 0.06, 0.15, 0.25, 0.335, 0.395, 0.44, 0.468];
    const hips = new THREE.SphereGeometry(0.16, 18, 12); hips.scale(1.02, 0.82, 0.86); hips.translate(0, -0.03, 0);
    this.hips = add(root, hips, hero ? '#292930' : c.shorts);
    // 팔과 다리
    const arm = hero ? half('#3c3c48', '#2a2a33', 0.89, '#1d1d24') : half(c.sleeve, '#' + new THREE.Color(c.skin).getHexString(), 0.46, 'rgba(0,0,0,.25)');
    const armR = hero ? [0.047, 0.055, 0.074, 0.07, 0.067, 0.07, 0.077, 0.084, 0.062] : [0.039, 0.043, 0.048, 0.05, 0.05, 0.074, 0.076, 0.08, 0.06];
    const shortsMap = hero ? null : half(c.shorts, '#' + new THREE.Color(c.skin).getHexString(), 0.5, 'rgba(255,255,255,.75)');
    const legR = hero ? [0.076, 0.089, 0.086, 0.083, 0.085, 0.092, 0.1, 0.105, 0.098] : [0.044, 0.055, 0.062, 0.058, 0.058, 0.1, 0.103, 0.105, 0.098];
    this.arm = {}; this.leg = {}; this.hand = {}; this.shoe = {};
    for (const [s, k] of SIDES) {
      this.arm[s] = new Hose(root, armR, armR, cloth(arm), 12);
      this.leg[s] = new Hose(root, legR, legR, cloth(hero ? pants(k > 0 ? 0 : 0.5) : shortsMap), 14);
      // 손: +y 가 손끝, +z 가 엄지 쪽
      const palm = new THREE.SphereGeometry(0.052, 12, 10); palm.scale(0.72, 1.05, 1); palm.translate(0, 0.035, 0);
      const tips = new THREE.CapsuleGeometry(0.036, 0.03, 4, 10); tips.scale(0.72, 1, 1.12); tips.rotateX(-0.12); tips.translate(0, 0.088, -0.004);
      const thumb = new THREE.CapsuleGeometry(0.0165, 0.036, 4, 8); thumb.rotateX(0.75); thumb.translate(0, 0.052, 0.055);
      this.hand[s] = add(root, mergeGeometries([palm, tips, thumb]), c.skin, 0.01);
      root.add(this.shoe[s] = this.sneaker(add, hero));
    }
    // 목과 옷깃
    const neck = new THREE.CapsuleGeometry(0.056, 0.12, 4, 12);
    this.neck = add(root, neck, c.skin);
    this.collar = new THREE.Group(); root.add(this.collar); // +y 위, +z 앞
    if (hero) {
      // 앞이 V 로 열린 후드 깃
      const roll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.085, 0.118], [0.05, -0.03, 0.122], [0.104, 0.018, 0.05], [0.1, 0.044, -0.05], [0, 0.05, -0.112], [-0.1, 0.044, -0.05], [-0.104, 0.018, 0.05], [-0.05, -0.03, 0.122]].map((q) => new V(...q)), true), 40, 0.034, 9, true);
      const chest = new THREE.SphereGeometry(0.07, 14, 10); chest.scale(1.12, 1.05, 0.9); chest.translate(0, -0.016, 0.046); add(this.collar, chest, c.skin, 0);
      const bag = new THREE.SphereGeometry(0.115, 18, 14); bag.scale(1.18, 0.98, 0.5); bag.rotateX(0.22); bag.translate(0, -0.075, -0.125);
      const fold = new THREE.TorusGeometry(0.078, 0.02, 7, 18, Math.PI); fold.rotateZ(Math.PI); fold.scale(1.15, 0.85, 1); fold.rotateX(0.2); fold.translate(0, -0.052, -0.186);
      add(this.collar, mergeGeometries([roll, bag]), '#454552');
      add(this.collar, fold, '#26262e', 0);
      for (const s of [-1, 1]) {
        const eye = new THREE.SphereGeometry(0.0085, 8, 6); eye.translate(s * 0.056, -0.034, 0.153); add(this.collar, eye, '#cfd3dc', 0);
        const cord = new THREE.CapsuleGeometry(0.0058, 0.1, 3, 6); cord.rotateX(-0.12); cord.translate(s * 0.058, -0.094, 0.15); add(this.collar, cord, '#191920', 0);
        const tip = new THREE.CapsuleGeometry(0.0072, 0.018, 3, 6); tip.translate(s * 0.058, -0.155, 0.157); add(this.collar, tip, '#cfd3dc', 0);
      }
    } else {
      const ring = new THREE.TorusGeometry(0.078, 0.017, 8, 20); ring.rotateX(Math.PI / 2); add(this.collar, ring, c.sleeve, 0);
    }
    this.head = buildHead({ skin: c.skin, hair: c.hair, plain: !hero, style: c.style || 0, ink: inkOf(0.01) });
    root.add(this.head);
  }

  // 흑백 하이탑. 원점은 발목이고 바닥은 y = -0.075, +z 가 발끝
  sneaker(add, hero) {
    const g = new THREE.Group();
    const slab = (r, len, h, y, z) => { const o = new THREE.CapsuleGeometry(r, len, 5, 14); o.rotateX(Math.PI / 2); o.scale(1, h / r / 2, 1); o.translate(0, y, z); return o; };
    if (!hero) {
      add(g, slab(0.062, 0.13, 0.1, -0.022, 0.06), '#ffffff'); const st = new THREE.BoxGeometry(0.13, 0.026, 0.08); st.translate(0, 0, 0.05); add(g, st, this.c.vest, 0);
      return g;
    }
    add(g, slab(0.069, 0.15, 0.046, -0.053, 0.056), '#fbfaf5');
    add(g, slab(0.0702, 0.15, 0.007, -0.05, 0.056), '#1c1b20', 0);
    const body = slab(0.059, 0.12, 0.1, -0.01, 0.045), top = new THREE.CylinderGeometry(0.054, 0.058, 0.1, 14); top.translate(0, 0.038, -0.006);
    add(g, mergeGeometries([body.toNonIndexed(), top.toNonIndexed()]), '#23232a');
    const toe = new THREE.SphereGeometry(0.061, 14, 10); toe.scale(0.98, 0.62, 0.8); toe.translate(0, -0.022, 0.122); add(g, toe, '#fbfaf5', 0.008);
    const tongue = new THREE.CapsuleGeometry(0.024, 0.05, 4, 8); tongue.rotateX(-0.9); tongue.translate(0, 0.035, 0.058); add(g, tongue, '#33333c', 0);
    for (let i = 0; i < 3; i++) { const l = new THREE.CapsuleGeometry(0.0062, 0.052, 3, 6); l.rotateZ(Math.PI / 2 + (i % 2 ? 0.16 : -0.16)); l.translate(0, 0.036 + (1 - i) * 0.0165, 0.082 + (i - 1) * 0.018); add(g, l, '#ffffff', 0); }
    const loop = new THREE.BoxGeometry(0.022, 0.05, 0.012); loop.translate(0, 0.045, -0.062); add(g, loop, '#19b5a5', 0);
    return g;
  }

  mood(m) { this.head.userData.mood(m); }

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
    tilt(p.P.set(pop, 0.8 + bob, 0));
    const roll = Math.sin(phase) * 0.06 - ph * 0.1;
    for (const [s, k] of SIDES) {
      tilt(p['p' + s].set(pop + k * 0.092, 0.77 + bob + roll * k * 0.4, 0));
      const f = footPath(phase + (k > 0 ? 0 : Math.PI), stride, lift);
      // 발은 디딜 때마다 조금씩 엉뚱한 곳에 떨어진다
      const F = this.feet[s];
      if (f.air > 0 && F.air === 0) { F.from = F.x; F.to = (Math.random() - 0.5) * 0.17 * loose + clamp(th + ph * 0.3, -0.7, 0.7) * 0.2; }
      F.air = f.air; if (f.air > 0) F.x = lerp(F.from, F.to, smooth(0.15, 0.95, f.air));
      const a = p['a' + s].set(k * 0.075 + F.x, 0.075 + f.y, -f.f - 0.02);
      tilt(a);
      a.y = Math.max(a.y, 0.075 + Math.max(0, a.x * bank));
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
    p.H.copy(p.N).add(_b.set(Math.sin(hd.a) * LEN.neck, Math.cos(hd.a) * LEN.neck, -0.03 - Math.cos(phase * 2 - 0.8) * 0.014));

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
      const sh = p['s' + s].copy(p.N).addScaledVector(up, -0.055).addScaledVector(right, k * 0.185);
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
    const min = [['H', 'P', 0.62], ['kL', 'sL', 0.34], ['kR', 'sR', 0.34], ['aL', 'pL', 0.3], ['aR', 'pR', 0.3], ['kL', 'kR', 0.18], ['aL', 'aR', 0.16], ['hL', 'P', 0.22], ['hR', 'P', 0.22], ['hL', 'H', 0.27], ['hR', 'H', 0.27], ['eL', 'H', 0.24], ['eR', 'H', 0.24], ['hL', 'sL', 0.2], ['hR', 'sR', 0.2]];
    const radius = { P: 0.15, N: 0.13, H: 0.2, sL: 0.09, sR: 0.09, pL: 0.105, pR: 0.105, kL: 0.09, kR: 0.09, aL: 0.075, aR: 0.075, tL: 0.055, tR: 0.055, eL: 0.07, eR: 0.07, hL: 0.05, hR: 0.05 };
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
    to('P', 0, 0.165 + hop, 0); to('N', sway, 0.61 + hop, happy ? -0.05 : 0.05); to('H', sway * 2.1, 0.9 + hop, happy ? -0.03 : 0.12);
    for (const [s, r] of SIDES) {
      const o = -r, w = Math.sin(beat + (r > 0 ? 0 : Math.PI)), up = Math.max(0, w); // 이쪽을 보므로 오른쪽이 화면 왼쪽이다
      to('s' + s, sway + o * 0.185, 0.56 + hop, happy ? -0.05 : 0.04); to('p' + s, o * 0.095, 0.15 + hop, 0.02);
      const kick = (happy ? 0.05 : 0.13) * Math.max(0, -w);
      to('k' + s, o * 0.21, 0.29 + kick, 0.34); to('a' + s, o * 0.27, 0.085 + kick * 1.6, 0.69); to('t' + s, o * 0.34, 0.245 + kick * 1.5, 0.71);
      if (happy) { to('e' + s, sway + o * (0.36 + 0.03 * w), 0.72 + hop, 0); to('h' + s, sway * 2 + o * (0.34 + 0.08 * w), 0.97 + hop, 0.04); }
      else { to('e' + s, sway + o * 0.4, 0.4 + up * 0.26, 0.1); to('h' + s, o * 0.45, 0.06 + up * 0.52, 0.3 - up * 0.08); }
    }
    this.spine.multiplyScalar(0.8);
    this.draw();
  }

  // ── 점을 모양에 옮기기 ────────────────────────────────
  draw() {
    const p = this.p;
    const hipR = this.hipR ||= new V(), shR = this.shR ||= new V(), front = this.fr ||= new V(), C = this.C ||= new V(), d0 = this.d0 ||= new V(), d1 = this.d1 ||= new V();
    hipR.subVectors(p.pR, p.pL).normalize(); shR.subVectors(p.sR, p.sL).normalize();
    // 몸통: P → C → N 으로 휜다
    C.addVectors(p.P, p.N).multiplyScalar(0.5).add(this.spine);
    d0.subVectors(C, p.P).normalize(); d1.subVectors(p.N, C).normalize();
    const T = this.torso;
    for (let i = 0; i < T.n; i++) {
      const s = this.torsoAt[i], t = s / LEN.torso, q = T.at[i];
      if (t <= 0) q.copy(p.P).addScaledVector(d0, s);
      else if (t >= 1) q.copy(p.N).addScaledVector(d1, s - LEN.torso);
      else q.copy(p.P).multiplyScalar((1 - t) ** 2).addScaledVector(C, 2 * t * (1 - t)).addScaledVector(p.N, t * t);
    }
    T.update(hipR, shR);
    front.crossVectors(d0, hipR).normalize(); this.hips.position.copy(p.P); this.frame(this.hips, d0, front);
    front.crossVectors(d1, shR).normalize();
    this.collar.position.copy(p.N); this.frame(this.collar, d1, front);
    // 팔과 다리
    _r.copy(front).addScaledVector(d1, 0.45);
    for (const [s, k] of SIDES) {
      const A = this.arm[s], L = this.leg[s], S = this.S ||= new V(), E = this.E ||= new V();
      S.copy(p['s' + s]).lerp(p.N, 0.16);
      for (let i = 0; i < A.n; i++) bendTo(A.at[i], p['h' + s], p['e' + s], S, i / (A.n - 1), 0.62);
      A.update(_r, _r);
      S.copy(p['a' + s]).addScaledVector(_a.subVectors(p['k' + s], p['a' + s]).normalize(), this.hero ? 0.03 : 0.015);
      for (let i = 0; i < L.n; i++) bendTo(L.at[i], S, p['k' + s], p['p' + s], i / (L.n - 1), 0.55);
      L.update(hipR, hipR);
      // 손과 신발
      E.subVectors(A.at[0], A.at[1]).normalize();
      this.hand[s].position.copy(p['h' + s]).addScaledVector(E, -0.004);
      this.frame(this.hand[s], E, _b.copy(front).addScaledVector(d1, 0.3).addScaledVector(shR, -k * 0.2));
      this.shoe[s].position.copy(p['a' + s]);
      this.frame(this.shoe[s], _b.subVectors(p['k' + s], p['a' + s]), _c.subVectors(p['t' + s], p['a' + s]).normalize(), true);
    }
    const hu = _b.subVectors(p.H, p.N).normalize();
    this.neck.position.lerpVectors(p.N, p.H, 0.36); this.frame(this.neck, hu, front);
    this.head.position.copy(p.H);
    // 달릴 때는 고개를 들고, 구를 때는 목을 따라간다
    if (!this.rag) { hu.z = 0.12; hu.normalize(); }
    this.frame(this.head, hu, front);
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
