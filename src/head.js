// 머리 하나를 만든다: 얼굴형, 귀, 코, 안경, 머리카락, 표정
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACE, face } from './face.js';

const V = THREE.Vector3;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RAD = Math.PI / 180;

// 높이, 반폭, 앞 깊이, 뒤 깊이. 광대가 넓고 턱은 길고 둥글다
const SHAPE = [
  [0.195, 0, 0, 0], [0.18, 0.078, 0.072, 0.08], [0.14, 0.132, 0.125, 0.138], [0.08, 0.157, 0.154, 0.168],
  [0.01, 0.166, 0.163, 0.172], [-0.05, 0.168, 0.162, 0.16], [-0.11, 0.149, 0.157, 0.13], [-0.165, 0.113, 0.149, 0.085],
  [-0.205, 0.071, 0.132, 0.03], [-0.228, 0.034, 0.108, -0.03], [-0.235, 0, 0.07, -0.07],
];
const spline = (t) => {
  const f = clamp(t, 0, 1) * (SHAPE.length - 1), i = Math.min(SHAPE.length - 2, Math.floor(f)), k = f - i;
  const g = (n) => SHAPE[clamp(n, 0, SHAPE.length - 1)];
  return [0, 1, 2, 3].map((c) => {
    const [a, b, d, e] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]];
    return b + 0.5 * k * (d - a + k * (2 * a - 5 * b + 4 * d - e + k * (3 * (b - d) + e - a)));
  });
};
function skull() {
  const R = 34, S = 40, pos = [], idx = [];
  for (let i = 0; i <= R; i++) {
    const [y, w0, f, b] = spline(i / R), w = Math.max(0, w0), zc = (f - b) / 2, rz = Math.max(0, (f + b) / 2);
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.35;
      pos.push(w * Math.sign(c) * Math.abs(c) ** e, y, zc + rz * Math.sign(s) * Math.abs(s) ** e);
    }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
    const a = i * S + j, b = i * S + ((j + 1) % S), c = a + S, d = b + S;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // 앞면만 떼어 표정을 입힌다
  const P = g.attributes.position, N = g.attributes.normal, uv = [], front = [];
  for (let i = 0; i < P.count; i++) uv.push(P.getX(i) / (2 * FACE.x) + 0.5, (P.getY(i) - FACE.bottom) / (FACE.top - FACE.bottom));
  for (let i = 0; i < idx.length; i += 3) if ([0, 1, 2].every((k) => N.getZ(idx[i + k]) > 0.12 && P.getY(idx[i + k]) < FACE.top)) front.push(idx[i], idx[i + 1], idx[i + 2]);
  const f = new THREE.BufferGeometry();
  f.setAttribute('position', P); f.setAttribute('normal', N); f.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); f.setIndex(front);
  return [g, f];
}

// ── 머리카락 ────────────────────────────────────────────────
const HC = new V(0, 0, -0.008), HR = new V(0.187, 0.217, 0.196);
const dir = (az, el) => new V(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD));
const onHair = (d, k = 1) => new V(d.x * HR.x * k, d.y * HR.y * k, d.z * HR.z * k).add(HC);
// 한 가닥: 뿌리 방향에서 끝 방향으로 머리를 감싸며 내려온다
function lock([a0, e0], [a1, e1], width, lift = 0.05, flick = 0.03) {
  const R = 8, S = 8, from = dir(a0, e0), to = dir(a1, e1), mid = from.angleTo(to), pts = [];
  for (let i = 0; i <= R; i++) {
    const t = i / R, d = from.clone().multiplyScalar(Math.sin((1 - t) * mid)).addScaledVector(to, Math.sin(t * mid)).multiplyScalar(1 / Math.sin(mid));
    pts.push(onHair(d, 1 + lift * Math.sin(Math.PI * Math.min(1, t * 1.05)) + flick * t * t));
  }
  const pos = [], idx = [];
  for (let i = 0; i <= R; i++) {
    const t = i / R, T = pts[Math.min(R, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const N = pts[i].clone().sub(HC).normalize(); N.addScaledVector(T, -N.dot(T)).normalize();
    const B = new V().crossVectors(T, N), w = width * (t < 0.45 ? 0.55 + t : Math.pow(1 - (t - 0.45) / 0.56, 0.62)), h = w * 0.42;
    for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2; const q = pts[i].clone().addScaledVector(B, Math.cos(a) * w).addScaledVector(N, Math.sin(a) * h); pos.push(q.x, q.y, q.z); }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S), c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// 두피를 덮는 바탕. low(az) 는 머리가 끝나는 높이(각도)
function cap(low) {
  const R = 12, S = 36, pos = [], idx = [];
  for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) {
    const az = (j / S) * 360, el = 90 + (low(az > 180 ? az - 360 : az) - 90) * (i / R);
    const p = onHair(dir(az, el), el < 20 ? 0.945 + Math.max(0, el) * 0.0022 : 0.99); pos.push(p.x, p.y, p.z);
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S), c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const step = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function heroHair() {
  const g = [cap((az) => { const a = Math.abs(az); return a < 62 ? 50 - 18 * step(20, 62, a) : a < 100 ? 32 - 36 * step(62, 84, a) : -4 - 26 * step(100, 135, a); })];
  const P = [-30, 78]; // 가르마(보는 쪽에서 살짝 왼쪽)
  // 오른쪽으로 크게 쓸어내린 앞머리. 가르마 옆은 이마가 드러나고 바깥으로 갈수록 길어진다
  for (const [az, el, w, l] of [[8, 37, 0.034, 0.13], [20, 27, 0.044, 0.17], [33, 19, 0.05, 0.19], [47, 13, 0.05, 0.19], [62, 7, 0.049, 0.17], [78, 1, 0.045, 0.13]]) g.push(lock(P, [az, el], w, l, 0.07));
  // 왼쪽으로 넘긴 쪽
  for (const [az, el, w, l] of [[-40, 38, 0.034, 0.12], [-52, 26, 0.045, 0.17], [-65, 15, 0.049, 0.18], [-80, 5, 0.046, 0.14]]) g.push(lock([-30, 77], [az, el], w, l, 0.07));
  // 이마에 흘러내린 잔머리
  g.push(lock([-14, 60], [17, 14], 0.012, 0.12, 0.05), lock([-10, 56], [6, 21], 0.009, 0.1, 0.06), lock([-40, 58], [-43, 18], 0.011, 0.12, 0.06));
  // 정수리와 옆, 뒤
  for (const [az, el, w] of [[92, 6, 0.045], [110, 2, 0.046], [-95, 6, 0.045], [-112, 2, 0.046]]) g.push(lock([az * 0.8, 72], [az, el], w, 0.13, 0.02));
  for (let az = 122; az <= 238; az += 19) g.push(lock([180, 78], [az, -16], 0.05, 0.06, -0.03), lock([180, 84], [az + 9, 14], 0.047, 0.09, 0.03));
  // 살짝 뜬 정수리 잔머리
  g.push(lock([150, 80], [118, 58], 0.02, 0.1, 0.17), lock([200, 82], [236, 60], 0.018, 0.09, 0.15));
  return mergeGeometries(g);
}
function plainHair(kind) {
  const g = [cap((az) => { const a = Math.abs(az); return a < 60 ? 36 : a < 95 ? 36 - 40 * step(60, 85, a) : -4 - 22 * step(95, 130, a); })];
  if (kind) for (let az = -60; az <= 60; az += 20) g.push(lock([az * 0.5, 80], [az, 22], 0.04, 0.07, 0.03));
  else for (let i = 0; i < 9; i++) g.push(lock([i * 40, 74], [i * 40 + 12, 50], 0.032, 0.03, 0.2));
  return mergeGeometries(g);
}

// ── 안경 ────────────────────────────────────────────────────
function glasses(head) {
  const frame = new THREE.MeshPhongMaterial({ color: 0x77716d, specular: 0xc8ccd6, shininess: 70, emissive: 0x1a1817 });
  const lens = new THREE.MeshPhongMaterial({ color: 0xdfeaf5, specular: 0xffffff, shininess: 120, transparent: true, opacity: 0.13, depthWrite: false });
  const silver = new THREE.MeshPhongMaterial({ color: 0xd9dde6, specular: 0xffffff, shininess: 80 });
  const tubes = [], W = 0.06, H = 0.047, Y = -0.014, Z = 0.181;
  const tube = (pts, r, closed = false, n = 24) => tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 7, closed));
  for (const s of [-1, 1]) {
    const ring = [], sh = new THREE.Shape();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), e = 2 / (n < 0 ? 2.5 : 3.6);
      const x = W * Math.sign(c) * Math.abs(c) ** e, y = H * Math.sign(n) * Math.abs(n) ** e * (n < 0 ? 0.98 : 1);
      ring.push(new V(s * (0.0755 + x), Y + y, Z - 0.016 * ((0.0755 + x) / 0.135) ** 2)); // 바깥쪽이 얼굴을 따라 조금 휜다
      i ? sh.lineTo(x, y) : sh.moveTo(x, y);
    }
    tube(ring, 0.0068, true, 44);
    const L = new THREE.Mesh(new THREE.ShapeGeometry(sh), lens); L.position.set(s * 0.0755, Y, Z - 0.006); L.rotation.y = s * 0.12; L.renderOrder = 3; head.add(L);
    // 다리와 은색 핀
    tube([new V(s * 0.134, Y + 0.022, Z - 0.017), new V(s * 0.166, Y + 0.022, Z - 0.05), new V(s * 0.179, Y + 0.018, 0.05), new V(s * 0.181, Y + 0.004, -0.028)], 0.0066, false, 14);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 6), silver); pin.position.set(s * 0.131, Y + 0.031, Z - 0.006); head.add(pin);
  }
  tube([new V(-0.017, Y + 0.012, Z), new V(0, Y + 0.02, Z + 0.004), new V(0.017, Y + 0.012, Z)], 0.0072, false, 8);
  const m = new THREE.Mesh(mergeGeometries(tubes), frame); m.castShadow = true; head.add(m);
}

const MOODS = ['calm', 'panic', 'joy', 'cry'];
export function buildHead({ skin, hair, plain = false, style = 0, ink }) {
  const head = new THREE.Group();
  const glow = new THREE.Color(skin).multiplyScalar(0.2); // 그늘에서도 얼굴이 어둡지 않게
  const skinM = new THREE.MeshLambertMaterial({ color: skin, emissive: glow });
  const [g, f] = skull();
  const add = (geo, m, outline) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; if (outline) o.add(new THREE.Mesh(geo, ink)); head.add(o); return o; };
  add(g, skinM, true);
  const maps = {}; for (const m of plain ? ['calm', 'panic'] : MOODS) maps[m] = face(m, plain);
  const faceM = new THREE.MeshLambertMaterial({ map: maps.calm, emissive: 0x3a3a3a, emissiveMap: maps.calm, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const F = new THREE.Mesh(f, faceM); F.renderOrder = 1; head.add(F);
  // 귀
  const inner = new THREE.MeshLambertMaterial({ color: new THREE.Color(skin).multiply(new THREE.Color(0xf0b7a6)), emissive: glow });
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(0.044, 14, 12); e.scale(0.5, 1.08, 0.74); e.rotateY(s * -0.35); e.translate(s * 0.174, -0.042, -0.018); add(e, skinM, true);
    const i = new THREE.SphereGeometry(0.028, 10, 8); i.scale(0.45, 1.05, 0.7); i.rotateY(s * -0.35); i.translate(s * 0.186, -0.04, -0.006); add(i, inner);
  }
  // 코: 콧대에서 둥근 코끝으로 이어진다
  const nose = [new THREE.SphereGeometry(plain ? 0.022 : 0.0245, 14, 12)]; nose[0].scale(1.05, 0.86, 0.95); nose[0].translate(0, -0.077, 0.167);
  if (!plain) { const b = new THREE.CapsuleGeometry(0.0125, 0.058, 4, 10); b.rotateX(-0.2); b.translate(0, -0.04, 0.16); nose.push(b); }
  add(mergeGeometries(nose.map((n) => n.toNonIndexed())), skinM);
  add(plain ? plainHair(style) : heroHair(), new THREE.MeshPhongMaterial({ color: hair, specular: 0x54423c, shininess: 22, emissive: 0x0c0807 }), true);
  if (!plain) glasses(head);
  head.userData.mood = (m) => { const t = maps[m] || maps.panic; if (faceM.map !== t) faceM.map = faceM.emissiveMap = t; };
  return head;
}
