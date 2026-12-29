// 서울특별시교육청학생체육관을 본뜬 배경.
// 캐릭터는 늘 원점에서 -z 를 보고 달리고, 체육관(arena)이 그 둘레를 돈다.
// 체육관 안의 좌표: x 동쪽(218번 기둥), z 남쪽. 관중석은 타원으로 둘러싼다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './sim.js';
import { at, HALF, LONG, SHORT, R } from './track.js';
import * as art from './art.js';
import { T } from './text.js';

const WA = 36, WB = 26; // 초록 벽 타원의 반지름
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const spot = (t, d) => [(WA + d) * Math.cos(t), -(WB + d) * Math.sin(t)];
const faceIn = (x, z) => Math.atan2(-x, -z); // +z 가 가운데를 보게 하는 각도
const pick = (r, a) => a[Math.floor(r() * a.length)];

const C = { concrete: 0x6f6a72, cream: 0xe9dfcf, red: 0xc42a3f, green: 0x1f6b50, blue: 0x2f6fd0, navy: 0x2a4fae, orange: 0xf0902a, leaf: 0x2c8a5a, steel: 0x3a3844, white: 0xf6f3ec, cone: 0xf4562a };

// ── 색칠한 도형을 한 덩어리로 모으는 도구 ─────────────────
export class Pile {
  constructor() { this.list = []; }
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const shirt = color === 'shirt';
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (typeof s === 'number') g.scale(s, s, s); else g.scale(...s);
    g.rotateY(ry); g.translate(x, y, z);
    const c = new THREE.Color(shirt ? 0xffffff : color), n = g.attributes.position.count;
    const a = new Float32Array(n * 3), m = new Float32Array(n).fill(shirt ? 1 : 0);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.setAttribute('mask', new THREE.BufferAttribute(m, 1));
    this.list.push(g);
    return this;
  }
  // 타원을 따라 도는 띠. (d0,y0)에서 (d1,y1)까지
  ring(d0, y0, d1, y1, color, t0 = 0, t1 = TAU, n = 120) {
    return this.add(ringGeo(d0, y0, d1, y1, t0, t1, n), color);
  }
  done() { return mergeGeometries(this.list); }
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);

function ringGeo(d0, y0, d1, y1, t0 = 0, t1 = TAU, n = 120, u = 1, skip) {
  const p = [], uv = [];
  let len = 0;
  for (let i = 0; i < n; i++) {
    const a = lerp(t0, t1, i / n), b = lerp(t0, t1, (i + 1) / n);
    const A = spot(a, d0), B = spot(b, d0), E = spot(a, d1), F = spot(b, d1);
    const l = Math.hypot(A[0] - B[0], A[1] - B[1]), u0 = len / u, u1 = (len + l) / u;
    len += l;
    if (skip && skip((a + b) / 2)) continue;
    p.push(B[0], y0, B[1], A[0], y0, A[1], E[0], y1, E[1], B[0], y0, B[1], E[0], y1, E[1], F[0], y1, F[1]);
    // 안쪽에서 볼 때 왼쪽이 t 가 큰 쪽이라 u 를 뒤집어 글자가 바로 보이게 한다
    uv.push(-u1, 0, -u0, 0, -u0, 1, -u1, 0, -u0, 1, -u1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.userData.len = len;
  return g;
}

const near = (t, c, w) => Math.abs(((t - c + Math.PI * 3) % TAU) - Math.PI) < w * DEG;
const GATES = [38, 142, 218, 322].map((d) => d * DEG);
const muralW = (d) => 6.4 + (d - 9) * 0.36; // 벽화가 뒤로 갈수록 넓어진다
const isPillar = (t, w) => near(t, 0, w) || near(t, Math.PI, w);
const isGate = (t, w = 3.4) => GATES.some((g) => near(t, g, w));
const isAisle = (t) => { const k = ((t / DEG / 20 + 0.5) % 1 + 1) % 1; return Math.min(k, 1 - k) < 0.045; };
// 구역마다 좌석 색이 다르다: 코트 양 끝은 파랑, 북쪽은 주황, 남쪽은 초록
const seatColor = (t, upper) => {
  const d = (t / DEG + 360) % 360;
  if (d > 58 && d < 122) return C.orange;
  if (d > 238 && d < 302) return C.leaf;
  return upper ? C.navy : C.blue;
};
const LOW = Array.from({ length: 9 }, (_, i) => ({ d: 0.95 + i * 0.82, y: 2.3 + i * 0.36, up: false }));
const HIGH = Array.from({ length: 10 }, (_, i) => ({ d: 9.1 + i * 0.82, y: 7.15 + i * 0.5, up: true }));

// 거리에 따라 낮 운동회 → 해질녘 → 야간 경기 → 결승전 조명으로 바뀐다
const LIGHTS = [
  { at: 0, sky: 0xfffaf0, gnd: 0xc9a68a, h: 2.1, sun: 0xfff3df, s: 1.5, roof: 0xffffff, wall: 0xffffff, win: 0xe6f5ff, fog: 0xe9dcc8, pool: 0, crowd: 0.5 },
  { at: 50, sky: 0xffe2c4, gnd: 0xc08a70, h: 1.9, sun: 0xffd9a8, s: 1.7, roof: 0xe8c39c, wall: 0xf5d8bd, win: 0xffa765, fog: 0xc9a183, pool: 0.05, crowd: 0.7 },
  { at: 110, sky: 0x8d9bea, gnd: 0x5a4c74, h: 1.25, sun: 0xf2f5ff, s: 2.3, roof: 0x4d4b70, wall: 0x7f83b4, win: 0x1d2550, fog: 0x2f2f52, pool: 0.5, crowd: 0.88 },
  { at: 170, sky: 0xf08a94, gnd: 0x74304e, h: 1.35, sun: 0xffe9dc, s: 2.3, roof: 0x7a3548, wall: 0xc4808a, win: 0x2a1530, fog: 0x4c2036, pool: 0.55, crowd: 1 },
  { at: 260, sky: 0xfffaf0, gnd: 0xc9a68a, h: 2.1, sun: 0xfff3df, s: 1.5, roof: 0xffffff, wall: 0xffffff, win: 0xe6f5ff, fog: 0xe9dcc8, pool: 0, crowd: 1 },
  { at: 330, sky: 0xfffaf0, gnd: 0xc9a68a, h: 2.1, sun: 0xfff3df, s: 1.5, roof: 0xffffff, wall: 0xffffff, win: 0xe6f5ff, fog: 0xe9dcc8, pool: 0, crowd: 1 },
];
for (const s of LIGHTS) for (const k of ['sky', 'gnd', 'sun', 'roof', 'wall', 'win', 'fog']) s[k] = new THREE.Color(s[k]);

const FLOOR = /* glsl */ `
uniform sampler2D tWood; uniform sampler2D tMirror; uniform float uMirror; uniform vec3 uPool; uniform float uPoolK;
varying vec2 vP; varying vec4 vM; varying vec3 vS;
float rr(vec2 p, vec2 h, float r){ vec2 q = abs(p)-h; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r; }
float ln(float d, float w){ float a = fwidth(d)*0.75; return 1.0 - smoothstep(w-a, w+a, abs(d)); }
float fill(float d){ float a = fwidth(d)*0.75; return 1.0 - smoothstep(-a, a, d); }
vec3 floorColor(vec2 p){
  vec3 c = texture2D(tWood, p/4.0).rgb;
  vec3 red = vec3(0.60,0.012,0.045);
  vec3 lines = vec3(0.86,0.72,0.42);
  vec2 q = abs(p);
  // 코트
  c = mix(c, red, fill(max(max(8.2-q.x, q.x-14.0), q.y-2.45))*0.97);
  float crt = max(q.x-14.0, q.y-7.5);
  float L = ln(crt, 0.035);
  L = max(L, ln(p.x, 0.035)*fill(crt));
  L = max(L, ln(length(p)-1.8, 0.035));
  L = max(L, ln(length(q-vec2(8.2,0.0))-1.8, 0.035));
  L = max(L, ln(length(q-vec2(12.43,0.0))-6.75, 0.035)*fill(max(q.x-14.0,q.y-6.6)));
  c = mix(c, lines, L);
  // 빨간 띠와 바깥 바닥
  red *= 0.86 + 0.32*(c.g-0.35);
  float e = rr(p, vec2(${(LONG / 2).toFixed(3)}, ${(SHORT / 2).toFixed(3)}), ${R.toFixed(5)});
  c = mix(c, vec3(0.33,0.035,0.085), 1.0-fill(e-5.0));
  c = mix(c, red, fill(abs(e)-${HALF.toFixed(2)}));
  c = mix(c, vec3(0.92,0.80,0.62), ln(abs(e)-${HALF.toFixed(2)}, 0.045));
  return c;
}`;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.arena = new THREE.Group();
    scene.add(this.arena);
    this.time = 0; this.demo = true; this.cheer = 0; this.pool = 0;
    this.solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.wallMat = []; // 조명에 따라 색이 변하는 그림 벽
    this.buildFloor();
    this.buildStands();
    this.buildPillars();
    this.buildRoof();
    this.buildProps();
    this.buildCrowd();
    this.buildEvents();
    this.buildMarks();
    this.buildStreaks();

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 2);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.position.set(-3.2, 10, 3.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 20 });
    this.sun.shadow.radius = 4; this.sun.shadow.bias = -0.002; this.sun.shadow.normalBias = 0.02;
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(0xffffff, 40, 190);
    scene.background = new THREE.Color(0x222222);
  }
  mesh(geo, mat, parent = this.arena) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; parent.add(m);
    return m;
  }
  picture(tex, opt = {}) {
    const m = new THREE.MeshBasicMaterial({ map: tex, ...opt });
    this.wallMat.push(m);
    return m;
  }

  // ── 바닥: 색은 셰이더에서 계산해 가까이서도 선이 또렷하다 ──
  buildFloor() {
    this.mirror = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 0 });
    this.mirrorCam = new THREE.PerspectiveCamera();
    const u = (this.fu = { tWood: { value: art.wood() }, tMirror: { value: this.mirror.texture }, uMirror: { value: 1 }, uMat: { value: new THREE.Matrix4() }, uPool: { value: new THREE.Vector3() }, uPoolK: { value: 0 } });
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec4 vM; varying vec3 vS; uniform mat4 uMat;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvP = position.xz; vS = (modelMatrix*vec4(position,1.0)).xyz; vM = uMat*vec4(vS,1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FLOOR)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = floorColor(vP);')
        .replace('#include <opaque_fragment>', /* glsl */ `
          vec3 eye = normalize(cameraPosition - vS);
          float fr = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
          vec2 m = vM.xy / vM.w;
          vec3 mir = texture2D(tMirror, m).rgb*0.34 + texture2D(tMirror, m+vec2(0.0,0.006)).rgb*0.22 + texture2D(tMirror, m-vec2(0.0,0.006)).rgb*0.22
                   + texture2D(tMirror, m+vec2(0.0025,0.012)).rgb*0.11 + texture2D(tMirror, m-vec2(0.0025,0.012)).rgb*0.11;
          outgoingLight = mix(outgoingLight, mir, (0.10 + 0.42*fr)*uMirror);
          outgoingLight *= mix(1.0, 0.62 + 0.95*exp(-dot(vS.xz,vS.xz)/14.0), uPoolK);
          #include <opaque_fragment>`);
    };
    const g = new THREE.CircleGeometry(1, 96);
    g.rotateX(-Math.PI / 2); g.scale(WA + 0.4, 1, WB + 0.4);
    this.floor = this.mesh(g, mat);
    this.floor.receiveShadow = true;
  }

  // ── 관중석 ────────────────────────────────────────────
  buildStands() {
    const P = new Pile();
    P.ring(0.05, 1.98, 0.5, 2.0, C.cream).ring(0.0, 1.86, 0.05, 1.98, C.cream);
    P.ring(0.5, 1.95, 8.35, 5.35, C.concrete).ring(8.6, 6.85, 17.4, 12.1, C.concrete);
    P.ring(8.2, 6.78, 8.6, 6.8, C.red);
    P.ring(17.3, 11.6, 17.3, 16.4, 0xcfc6b8);
    P.ring(17.25, 15.9, 17.0, 16.5, C.cream);
    // 통로 계단
    for (let i = 0; i < 18; i++) {
      const t = (i * 20 + 10) * DEG;
      for (const r of [...LOW, ...HIGH]) {
        if (!r.up && isGate(t, 5)) continue;
        const [x, z] = spot(t, r.d - 0.2);
        P.add(box(1.0, 0.1, 0.42), 0xb8b0a8, x, r.y + 0.02, z, faceIn(x, z));
      }
      const [x, z] = spot(t, 8.35);
      P.add(box(0.08, 0.9, 0.08), C.steel, x, 7.2, z);
    }
    // 드나드는 문: 1층 관중석을 뚫고 나온 흰 상자
    for (const t of GATES) {
      const [x, z] = spot(t, 4.2), a = faceIn(x, z), c = Math.cos(a), s = Math.sin(a);
      const put = (g, col, lx, y, lz) => P.add(g, col, x + lx * c + lz * s, y, z - lx * s + lz * c, a);
      put(box(0.4, 3.2, 7.6), C.cream, -2.0, 3.6, 0); put(box(0.4, 3.2, 7.6), C.cream, 2.0, 3.6, 0); put(box(4.4, 0.5, 6.5), C.cream, 0, 5.4, -0.6);
      put(box(3.6, 3.4, 0.3), 0x1a1820, 0, 3.4, -1.6); put(box(3.6, 0.9, 0.2), 0x8d8a92, 0, 4.7, 1.4);
      put(box(0.9, 0.4, 0.1), 0x35e6a6, 0, 4.72, 1.56);
      // 벽을 뚫은 아래쪽 통로
      put(box(4.4, 2.1, 0.12), C.cream, 0, 1.0, 4.28); put(box(3.5, 1.9, 0.14), 0x24212b, 0, 0.95, 4.32);
    }
    // 창문: 검은 홈과 그 안의 밝은 틈
    const W = new Pile();
    for (let i = 0; i < 18; i++) for (const o of [-4.6, 4.6]) {
      const t = (i * 20 + o) * DEG;
      if (isPillar(t, 12)) continue;
      P.ring(17.18, 12.5, 17.18, 14.6, 0x1b1a22, t - 3.9 * DEG, t + 3.9 * DEG, 4);
      for (const k of [-2.4, 0.2, 2.5]) W.ring(17.1, 12.65, 17.1, 13.5, 0xffffff, t + (k - 0.8) * DEG, t + (k + 0.8) * DEG, 1);
      const [x, z] = spot(t, 17.15); P.add(cyl(0.22, 0.22, 0.1, 12).rotateX(Math.PI / 2), 0x2a2730, x, 15.3, z, faceIn(x, z));
    }
    this.mesh(P.done(), this.solid);
    this.winMat = new THREE.MeshBasicMaterial();
    this.mesh(W.done(), this.winMat);

    // 초록 골판 벽
    const green = art.canvas(64, 64, (g) => { for (let i = 0; i < 4; i++) { const k = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0); k.addColorStop(0, '#0f4a37'); k.addColorStop(0.45, '#2a8a68'); k.addColorStop(1, '#134f3c'); g.fillStyle = k; g.fillRect(i * 16, 0, 16, 64); } }, { repeat: true });
    this.mesh(ringGeo(0, 0, 0, 1.88, 0, TAU, 144, 0.8), new THREE.MeshLambertMaterial({ map: green }));
    // 구역 번호 띠
    const bandGeo = ringGeo(8.3, 5.25, 8.3, 6.8, 0, TAU, 144, 1, (t) => isPillar(t, 8.5));
    const uv = bandGeo.attributes.uv; // 띠의 u 는 각도로 다시 매긴다(구역 가운데에 번호가 오게)
    const ps = bandGeo.attributes.position;
    for (let i = 0; i < uv.count; i += 6) {
      const mid = Math.atan2(-(ps.getZ(i) + ps.getZ(i + 1)) / (WB + 8.3), (ps.getX(i) + ps.getX(i + 1)) / (WA + 8.3));
      const m = ((mid / TAU) + 1) % 1, h = 0.5 / 144;
      // 번호는 북쪽으로 돌수록 커지고, 글자는 안쪽에서 바로 보인다
      const L = 1 - m - h, Rt = 1 - m + h;
      [[L, 0], [Rt, 0], [Rt, 1], [L, 0], [Rt, 1], [L, 1]].forEach(([a, v], k) => uv.setXY(i + k, a, v));
    }
    this.mesh(bandGeo, this.picture(art.band()));

    // 좌석
    const parts = [];
    for (const r of [...LOW, ...HIGH]) {
      const g = ringGeo(r.d, r.y - 0.04, r.d + 0.16, r.y + 0.72, 0, TAU, 180, 0.56 * 4, (t) => isAisle(t) || (r.up ? isPillar(t, muralW(r.d)) : isGate(t) || (r.d > 4 && isPillar(t, 3.6))));
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
      for (let i = 0; i < pos.count; i += 6) {
        const t = Math.atan2(-(pos.getZ(i) + pos.getZ(i + 1)) / (WB + r.d), (pos.getX(i) + pos.getX(i + 1)) / (WA + r.d));
        c.set(seatColor(t, r.up)); for (let k = 0; k < 6; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    }
    this.mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ map: art.seats(), vertexColors: true, side: THREE.DoubleSide }));

    // 전광판 띠와 현수막
    this.leds = [];
    const led = (tex, d, y0, y1, t0, t1, u) => { const m = this.mesh(ringGeo(d, y0, d, y1, t0 * DEG, t1 * DEG, 30, u), new THREE.MeshBasicMaterial({ map: tex })); this.leds.push(tex); return m; };
    const A = art.led('#ffd23f', '#12204a'), B = art.led('#7fe0ff', '#8c1230');
    for (const [a, b] of [[32, 148], [212, 328]]) led(a < 180 ? A : B, 17.0, 14.7, 15.85, a, b, 18);
    const cloth = [['달려라 조수현!', '#e8374a', '#fff'], ['조수현 화이팅!', '#ffd23f', '#1b1722'], ['넘어지지 마!', '#2f6fd0', '#fff'], ['끝까지 가자!', '#f6f3ec', '#c42a3f']].map((v) => this.picture(art.banner(...v), { side: THREE.DoubleSide }));
    [[14, 0], [-14, 2], [62, 3], [84, 0], [108, 1], [166, 1], [194, 0], [250, 2], [273, 0], [296, 3]].forEach(([deg, k]) => {
      const w = Math.abs(Math.cos(deg * DEG)) > 0.7 ? 5.2 : 4.4;
      const g = ringGeo(-0.07, 0.5, -0.07, 1.55, (deg - w) * DEG, (deg + w) * DEG, 8, 1);
      const L = g.userData.len; const v = g.attributes.uv; for (let i = 0; i < v.count; i++) v.setX(i, 1 + v.getX(i) / L);
      this.mesh(g, cloth[k]);
    });
    // 2층 난간에 건 응원 현수막
    [[30, 1], [-30, 0], [75, 0], [105, 2], [150, 3], [210, 1], [255, 0], [285, 1]].forEach(([deg, k]) => {
      const g = ringGeo(8.1, 5.0, 8.1, 6.45, (deg - 4.2) * DEG, (deg + 4.2) * DEG, 6, 1), L = g.userData.len, v = g.attributes.uv;
      for (let i = 0; i < v.count; i++) v.setX(i, 1 + v.getX(i) / L);
      this.mesh(g, cloth[k]);
    });
    // 점수판
    this.score = { m: 0, lap: 1 };
    this.scoreTex = art.canvas(512, 256, (g) => {
      g.fillStyle = '#0c0b12'; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = '#3a3844'; g.lineWidth = 12; g.strokeRect(6, 6, 500, 244);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd23f'; g.font = '46px Jua'; g.fillText(T.lap(this.score.lap), 256, 46);
      g.fillStyle = '#ff4a3a'; g.font = '136px Jua'; g.fillText(this.score.m + 'm', 256, 158, 470);
    });
    const sm = new THREE.MeshBasicMaterial({ map: this.scoreTex });
    for (const deg of [-24, 24, 156, 204]) {
      const [x, z] = spot(deg * DEG, 16.4), m = this.mesh(new THREE.PlaneGeometry(7.4, 3.7), sm);
      m.position.set(x, 14.1, z); m.rotation.y = faceIn(x, z);
    }
  }

  // ── 벽화 기둥 ─────────────────────────────────────────
  buildPillars() {
    for (const [t, no] of [[0, 218], [Math.PI, 209]]) {
      const G = new THREE.Group(), [x, z] = spot(t, 8.0);
      G.position.set(x, 0, z); G.rotation.y = faceIn(x, z);
      const mat = this.picture(art.mural(no), { side: THREE.DoubleSide });
      // 위는 넓고 아래는 좁은 벽. 그림은 정면에서 비추듯 입힌다. 가로 15m, 바닥에서 3m ~ 16.5m
      const uv = (lx, y) => [lx / 15 + 0.5, (y - 3) / 13.5];
      const quad = (pts) => { const p = [], u = []; for (const i of [0, 1, 2, 0, 2, 3]) { const [a, b, c] = pts[i]; p.push(a, b, c); u.push(...uv(a, b)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g; };
      const geos = [
        quad([[-4.4, 5.3, 0.3], [-1.55, 5.3, 0.3], [-1.55, 16.5, -1.6], [-7.5, 16.5, -7.2]]),
        quad([[1.55, 5.3, 0.3], [4.4, 5.3, 0.3], [7.5, 16.5, -7.2], [1.55, 16.5, -1.6]]),
        quad([[-1.55, 3.4, 3.6], [0.55, 3.4, 3.9], [0.55, 16.5, 1.5], [-1.55, 16.5, 1.2]]),
        quad([[0.55, 3.4, 3.9], [1.55, 3.4, 3.5], [1.55, 16.5, 1.1], [0.55, 16.5, 1.5]]),
        quad([[-1.55, 3.4, -2], [-1.55, 3.4, 3.6], [-1.55, 16.5, 1.2], [-1.55, 16.5, -3]]),
        quad([[1.55, 3.4, 3.5], [1.55, 3.4, -2], [1.55, 16.5, -3], [1.55, 16.5, 1.1]]),
      ];
      const m = this.mesh(mergeGeometries(geos), mat, G);
      m.frustumCulled = false;
      this.arena.add(G);
    }
  }

  // ── 천장, 조명, 만국기 ────────────────────────────────
  buildRoof() {
    const tex = art.dome(), p = [], uv = [], N = 72, M = 10;
    const pt = (i, j) => { const a = (i / N) * TAU, v = (j / M) * Math.PI * 0.5, k = Math.cos(v); return [(WA + 17.3) * k * Math.cos(a), 16.3 + 10.5 * Math.sin(v), -(WB + 17.3) * k * Math.sin(a)]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...pt(...q[k])); uv.push(q[k][0] / 4, q[k][1] / M); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.roofMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    this.mesh(g, this.roofMat);

    const P = new Pile(), dark = 0x24212a;
    // 가운데 매달린 스피커 뭉치
    P.add(cyl(0.05, 0.05, 6, 5), dark, 0, 23.5, 0).add(cyl(1.7, 1.3, 0.7, 8), dark, 0, 20.4, 0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add(box(0.8, 1.2, 0.8), 0x18161d, Math.sin(a) * 1.5, 19.7, Math.cos(a) * 1.5, a); }
    // 북쪽 위의 검은 격자 구조물
    for (let i = 0; i < 9; i++) P.add(box(0.12, 0.35, 7), dark, -8 + i * 2, 20.6, -15);
    for (let i = 0; i < 5; i++) P.add(box(16.2, 0.35, 0.12), dark, 0, 20.6, -18.5 + i * 1.75);
    // 조명 틀
    const lamps = new Pile();
    this.lampAt = [];
    for (const [x, z, a] of [[27, 0, -Math.PI / 2], [-27, 0, Math.PI / 2], [0, 21, Math.PI], [0, -22, 0], [17, 15, Math.PI + 0.7], [-17, 15, Math.PI - 0.7]]) {
      P.add(box(6.4, 0.16, 0.16), dark, x, 16.6, z, a).add(box(6.4, 0.16, 0.16), dark, x, 17.2, z, a);
      for (let i = 0; i < 4; i++) {
        const o = (i - 1.5) * 1.6, lx = x + Math.cos(a) * o, lz = z - Math.sin(a) * o;
        P.add(box(0.75, 0.6, 0.4), dark, lx, 16.35, lz, a);
        lamps.add(box(0.62, 0.46, 0.06), 0xffffff, lx + Math.sin(a) * 0.23, 16.3, lz + Math.cos(a) * 0.23, a);
        this.lampAt.push([lx + Math.sin(a) * 0.4, 16.3, lz + Math.cos(a) * 0.4]);
      }
    }
    this.mesh(P.done(), this.solid);
    this.mesh(lamps.done(), new THREE.MeshBasicMaterial({ color: 0xfffbea, fog: false }));
    const glow = art.canvas(64, 64, (c) => { const k = c.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,250,230,.95)'); k.addColorStop(0.25, 'rgba(255,240,205,.35)'); k.addColorStop(1, 'rgba(255,240,205,0)'); c.fillStyle = k; c.fillRect(0, 0, 64, 64); });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(this.lampAt.flat(), 3));
    this.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: glow, size: 3.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.glow.frustumCulled = false; this.arena.add(this.glow);
    // 천장의 커다란 날개 선풍기
    const F = new Pile().add(cyl(0.35, 0.35, 0.3, 10), dark).add(cyl(0.06, 0.06, 4, 5), dark, 0, 2, 0);
    for (let i = 0; i < 8; i++) { const b = box(3.4, 0.05, 0.3); b.translate(1.9, 0, 0); F.add(b, 0x3a3640, 0, 0, 0, (i / 8) * TAU); }
    const fg = F.done();
    this.roofFans = [[-15, -8], [15, -8], [-15, 9], [15, 9]].map(([x, z]) => { const m = this.mesh(fg, this.solid); m.position.set(x, 20.2, z); return m; });

    // 만국기처럼 매단 색색의 깃발
    const r = rng(4), list = [];
    const cols = [0xe8374a, 0xffd23f, 0x2f6fd0, 0xffffff, 0x2c9a62, 0xf0902a, 0x8a4fc0];
    const line = [];
    for (let k = 0; k < 9; k++) {
      const a = ((k + 0.5) / 9) * TAU, [x1, z1] = spot(a, 14), x0 = Math.cos(a) * 2, z0 = -Math.sin(a) * 2;
      let prev = null;
      for (let i = 0; i <= 26; i++) {
        const u = i / 26, x = lerp(x0, x1, u), z = lerp(z0, z1, u), y = lerp(18.6, 14.6, u) - Math.sin(u * Math.PI) * 3.4;
        if (prev) line.push(...prev, x, y, z);
        prev = [x, y, z];
        if (i % 26) list.push([x, y - 0.3, z, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, pick(r, cols)]);
      }
    }
    const flag = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.56), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), list.length);
    const M4 = new THREE.Matrix4(), col = new THREE.Color();
    list.forEach(([x, y, z, a, c], i) => { M4.makeRotationY(a).setPosition(x, y, z); flag.setMatrixAt(i, M4); flag.setColorAt(i, col.set(c)); });
    flag.frustumCulled = false; this.arena.add(flag);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x5a5560 })); ls.frustumCulled = false; this.arena.add(ls);
  }

  // ── 바닥 위의 물건 ────────────────────────────────────
  buildProps() {
    const P = new Pile();
    // 농구 골대: 빨간 받침, 흰 팔. fold 는 접어서 벽 쪽에 치운 것
    const hoop = (x, z, a, fold) => {
      const c = Math.cos(a), s = Math.sin(a);
      const put = (g, col, lx, y, lz) => P.add(g, col, x + lx * c + lz * s, y, z - lx * s + lz * c, a);
      put(box(1.9, 0.55, 2.4), C.red, 0, 0.3, 0); put(box(1.5, 0.5, 1.2), C.red, 0, 0.75, -0.5);
      const arm = (y0, z0, y1, z1, w, col) => { const L = Math.hypot(y1 - y0, z1 - z0), g = box(w, w, L); g.rotateX(-Math.atan2(y1 - y0, z1 - z0)); for (const k of [-0.42, 0.42]) put(g, col, k, (y0 + y1) / 2, (z0 + z1) / 2); };
      if (fold) {
        arm(0.6, -0.9, 1.75, 1.6, 0.17, C.white); arm(0.6, 0.6, 1.5, -0.6, 0.14, C.red);
        const b = box(1.8, 1.05, 0.06); b.rotateX(-0.9); put(b, C.white, 0, 1.75, 2.0);
        const q = box(1.6, 0.9, 0.05); q.rotateX(-0.55); put(q, C.steel, 0, 2.5, 0.2);
        return;
      }
      arm(0.7, -0.7, 2.7, -0.2, 0.2, C.red); arm(2.6, -0.3, 3.35, 2.3, 0.16, C.white); arm(0.8, 0.5, 2.7, -0.1, 0.12, C.white);
      put(box(1.8, 1.05, 0.05), C.white, 0, 3.45, 2.4); put(box(1.66, 0.91, 0.03), 0xcfe3ee, 0, 3.45, 2.43);
      for (const [w, h, lx, y] of [[0.6, 0.05, 0, 3.55], [0.6, 0.05, 0, 3.13], [0.05, 0.45, -0.28, 3.34], [0.05, 0.45, 0.28, 3.34]]) put(box(w, h, 0.03), C.red, lx, y, 2.455);
      put(new THREE.TorusGeometry(0.23, 0.022, 6, 18).rotateX(Math.PI / 2), C.cone, 0, 3.05, 2.72);
      put(new THREE.CylinderGeometry(0.225, 0.13, 0.42, 9, 2, true), 0xffffff, 0, 2.83, 2.72);
      put(box(1.1, 0.42, 0.4), 0x15131a, 0, 4.3, 2.2); put(box(0.95, 0.28, 0.02), 0xff3b2e, 0, 4.3, 2.41);
    };
    hoop(16.0, 0, -Math.PI / 2); hoop(-16.0, 0, Math.PI / 2);
    hoop(-32.3, -4.4, Math.PI / 2 - 0.25, true); hoop(-32.6, 3.6, Math.PI / 2 + 0.2, true);
    // 본부석: 남쪽 바깥
    for (let i = 0; i < 4; i++) { P.add(box(2.2, 0.06, 0.7), 0xf6f3ec, -3.6 + i * 2.4, 0.78, 21.4).add(box(2.2, 0.72, 0.05), 0x2f4fa8, -3.6 + i * 2.4, 0.4, 21.05); }
    P.add(box(0.3, 0.3, 0.3), 0xffd23f, -3.2, 0.95, 21.4).add(cyl(0.14, 0.1, 0.42, 8), 0xffd23f, -0.6, 1.0, 21.4).add(cyl(0.1, 0.16, 0.12, 8), 0x3a3844, -0.6, 0.85, 21.4);
    // 공 수레
    for (const [bx, bz] of [[7, -3.4], [6.4, -2.9], [6.9, -2.6], [-9, 4.6]]) P.add(new THREE.SphereGeometry(0.13, 12, 9), 0xe9782a, bx, 0.13, bz);
    this.mesh(P.done(), this.solid);

    // 고깔: 띠의 안쪽 가장자리
    const K = new Pile().add(box(0.5, 0.05, 0.5), C.cone, 0, 0.025, 0).add(cyl(0.05, 0.2, 0.75, 14), C.cone, 0, 0.42, 0).add(cyl(0.095, 0.135, 0.17, 14), 0xffffff, 0, 0.53, 0);
    const n = 26, cones = new THREE.InstancedMesh(K.done(), this.solid, n), M = new THREE.Matrix4(), o = {};
    for (let i = 0; i < n; i++) { at((i * 150) / n + 1.5, -HALF - 0.5, o); cones.setMatrixAt(i, M.makeRotationY(o.a).setPosition(o.x, 0, o.z)); }
    cones.frustumCulled = false; this.arena.add(cones);

    // 바닥 글씨
    const paint = (tex, w, h, x, z, a, op = 0.92) => { const m = this.mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, 0.012, z); m.rotation.y = a; return m; };
    const word = (s, col, w = 1024, h = 256) => art.canvas(w, h, (g) => { g.font = `${h * 0.74}px Jua`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, w / 2, h * 0.54, w - 20); });
    paint(word('달려라 조수현', '#c4203a'), 9.5, 2.4, 0, 4.4, 0, 0.85);
    paint(word('달려라 조수현', '#c4203a'), 9.5, 2.4, 0, -4.4, Math.PI, 0.85);
    // 출발선: 흑백 바둑판
    const chk = art.canvas(256, 48, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#1b1722' : '#fff'; g.fillRect(i * 16, j * 16, 16, 16); } });
    at(0, 0, o); paint(chk, HALF * 2, 0.8, o.x, o.z, o.a - Math.PI / 2, 1);
  }

  // ── 사람들 ────────────────────────────────────────────
  buildCrowd() {
    this.cu = { uT: { value: 0 }, uJ: { value: 0.1 } };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.cu);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mask; attribute float phase; uniform float uT; uniform float uJ;')
        .replace('#include <color_vertex>', 'vColor = vec4(color * mix(vec3(1.0), instanceColor.rgb, mask), 1.0);')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; { float b = abs(sin(uT*(5.0+fract(phase*7.3)*2.0)+phase*6.283)); float lively = step(fract(phase*3.7), 0.35+uJ); transformed.y += b*uJ*0.42*lively*smoothstep(0.05,0.4,position.y); transformed.x += sin(uT*2.1+phase*6.283)*0.035*position.y; }');
    };
    const skin = 0xf0b48c, hair = 0x241d26;
    const head = (P, y, r, n = 6) => P.add(new THREE.SphereGeometry(r, n, n - 2), skin, 0, y, 0).add(new THREE.SphereGeometry(r * 1.1, n, n >> 1, 0, TAU, 0, Math.PI * 0.55).rotateX(-0.45), hair, 0, y + r * 0.08, 0);
    // 멀리 앉은 관중의 머리는 공 하나로 만들고 면마다 머리카락과 얼굴을 나눠 칠한다
    const face = (P, y, r) => {
      const g = new THREE.SphereGeometry(r, 7, 5).toNonIndexed(), p = g.attributes.position, pos = { h: [], s: [] };
      for (let i = 0; i < p.count; i += 3) {
        const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / r, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 / r;
        const to = cy > 0.45 || cz < -0.15 ? pos.h : pos.s;
        for (let k = 0; k < 3; k++) to.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
      }
      for (const [k, c] of [['h', hair], ['s', skin]]) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos[k], 3)); q.computeVertexNormals(); P.add(q, c, 0, y, 0); }
    };
    const seat = (up) => {
      const P = new Pile().add(new THREE.CylinderGeometry(0.17, 0.2, 0.5, 6), 'shirt', 0, 0.36, 0, 0, [1.1, 1, 0.8]).add(box(0.36, 0.16, 0.34), 0x2a2833, 0, 0.14, 0.16);
      face(P, 0.78, 0.145);
      for (const s of [-1, 1]) { const g = box(0.08, up ? 0.5 : 0.36, 0.08); g.rotateZ(up ? -s * 0.35 : s * 0.25); P.add(g, up ? skin : 'shirt', s * (up ? 0.27 : 0.24), up ? 0.82 : 0.4, up ? 0 : 0.04); }
      return P.done();
    };
    const stand = (up) => {
      const P = new Pile();
      for (const s of [-1, 1]) P.add(cyl(0.065, 0.055, 0.5, 7), skin, s * 0.1, 0.32, 0).add(cyl(0.1, 0.09, 0.34, 7), 0x23222b, s * 0.1, 0.68, 0).add(box(0.11, 0.09, 0.24), 0xffffff, s * 0.1, 0.045, 0.04);
      P.add(new THREE.CylinderGeometry(0.17, 0.155, 0.56, 9), 'shirt', 0, 1.08, 0, 0, [1.15, 1, 0.78]);
      head(P, 1.55, 0.165, 10);
      for (const s of [-1, 1]) { const g = cyl(0.045, 0.05, 0.52, 6); g.rotateZ(up ? -s * 0.4 : s * 0.22); P.add(g, up ? skin : 0xf4f1f6, s * (up ? 0.33 : 0.26), up ? 1.5 : 1.08, 0); }
      return P.done();
    };
    const inst = (geo, list) => {
      const g = geo, m = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3();
      const ph = new Float32Array(list.length);
      list.forEach((o, i) => { M.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(up, o.a), S.setScalar(o.s || 1)); m.setMatrixAt(i, M); m.setColorAt(i, col.set(o.c)); ph[i] = o.p; });
      g.setAttribute('phase', new THREE.InstancedBufferAttribute(ph, 1));
      m.frustumCulled = false; this.arena.add(m);
      return m;
    };
    const r = rng(77), list = [];
    // 학교 응원석처럼 무리 지어 앉는다
    const shirts = [0xffffff, 0xf4f1ea, 0x24232c, 0x24232c, 0xffffff, 0x2f62d8, 0xe0325a, 0xf2d228, 0x9fb4c8, 0x3a8f62];
    for (const row of [...LOW, ...HIGH]) {
      const n = Math.floor((TAU * Math.sqrt(((WA + row.d) ** 2 + (WB + row.d) ** 2) / 2)) / 0.62);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU;
        if (isAisle(t) || (row.up ? isPillar(t, muralW(row.d) + 0.7) : isGate(t, 3.8) || (row.d > 4 && isPillar(t, 4)))) continue;
        const sec = Math.floor(t / DEG / 20 + 0.5) % 18, dense = row.up ? 0.13 : 0.34 + 0.17 * Math.sin(sec * 2.7);
        if (r() > dense) continue;
        const [x, z] = spot(t, row.d - 0.06), team = [0xffffff, 0x24232c, 0xe0325a, 0x2f62d8, 0xf2d228][sec % 5];
        list.push({ x, y: row.y - 0.02, z, a: faceIn(x, z) + (r() - 0.5) * 0.3, c: r() < 0.45 ? team : pick(r, shirts), p: r(), s: 0.94 + r() * 0.14 });
      }
    }
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const cut = Math.floor(list.length * 0.68);
    this.crowd = [inst(seat(false), list.slice(0, cut)), inst(seat(true), list.slice(cut))].map((m) => ((m.full = m.count), m));

    // 코트 안과 띠 바깥에서 기다리는 선수들과 진행 요원
    const A = [], B = [], vest = [0x2f62d8, 0xe0325a, 0xf2d228, 0x24232c], o = {};
    const add = (x, z, a, c) => (r() < 0.45 ? B : A).push({ x, y: 0, z, a, c, p: r(), s: 0.95 + r() * 0.1 });
    for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) { const x = (k - 1.5) * 4.6 + (i % 3) * 0.75, z = (k % 2 ? 1 : -1) * (0.6 + Math.floor(i / 3) * 0.8); add(x, z, (k % 2 ? 0 : Math.PI) + (r() - 0.5), vest[k]); }
    for (let i = 0; i < 20; i++) { const s = r() * 150, l = r() < 0.4 ? -3.6 - r() * 1.2 : 4.0 + r() * 1.8; at(s, l, o); const c = at(s, 0); add(o.x, o.z, Math.atan2(c.x - o.x, c.z - o.z) + (r() - 0.5) * 0.8, r() < 0.4 ? 0x24232c : pick(r, vest)); }
    for (let i = 0; i < 4; i++) add(-3.4 + i * 2.3, 22.2, Math.PI, 0x24232c);
    this.people = [inst(stand(false), A), inst(stand(true), B)];
  }

  // ── 띠 위에서 생기는 일 ───────────────────────────────
  buildEvents() {
    const mk = (geo) => { const m = this.mesh(geo, this.solid); m.visible = false; return m; };
    // 떨어진 조끼: 구겨진 천
    const vest = (col, seed) => {
      const r = rng(seed), g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, key = {};
      for (let i = 0; i < p.count; i++) {
        const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); const f = (key[k] ??= 0.72 + r() * 0.42);
        p.setXYZ(i, p.getX(i) * f * 0.82, Math.max(0.01, (p.getY(i) * f + 0.25) * 0.24), p.getZ(i) * f * 0.55);
      }
      g.computeVertexNormals();
      const P = new Pile().add(g, col);
      P.add(box(0.34, 0.02, 0.24), 0xffffff, 0.05, 0.285, 0, 0.3);
      return P.done();
    };
    this.vests = [vest(0xffd93b, 1), vest(0x2f7bff, 2), vest(0xffffff, 3)];
    this.bumps = Array.from({ length: 6 }, () => mk(this.vests[0]));
    // 바람을 일으키는 커다란 선풍기
    const F = new Pile();
    F.add(cyl(0.6, 0.75, 0.2, 16), 0xf4f7fa, 0, 0.1, 0).add(cyl(0.1, 0.12, 1.2, 10), 0xf4f7fa, 0, 0.75, 0);
    const ring = new THREE.TorusGeometry(1.0, 0.06, 8, 28);
    F.add(ring, 0x3aa0e8, 0, 1.75, 0.1).add(ring, 0x3aa0e8, 0, 1.75, 0.36);
    for (let i = 0; i < 6; i++) { const g = box(2.0, 0.03, 0.03); g.rotateZ((i / 6) * Math.PI); F.add(g, 0xdce8f0, 0, 1.75, 0.38); }
    F.add(new THREE.SphereGeometry(0.28, 12, 10), 0xf4f7fa, 0, 1.75, -0.04);
    const fan = F.done(), Bl = new Pile();
    for (let i = 0; i < 4; i++) { const g = box(0.42, 0.76, 0.05); g.rotateY(0.35); g.translate(0, 0.5, 0); g.rotateZ((i / 4) * TAU); Bl.add(g, 0xffd23f); }
    const blade = Bl.done();
    this.fans = Array.from({ length: 6 }, () => { const m = mk(fan); m.blade = this.mesh(blade, this.solid, m); m.blade.position.set(0, 1.75, 0.22); return m; });
  }

  // ── 거리 글씨와 기록 문 ───────────────────────────────
  buildMarks() {
    this.marks = Array.from({ length: 3 }, () => {
      const m = this.mesh(new THREE.PlaneGeometry(3.7, 2.5).rotateX(-Math.PI / 2), null);
      m.label = '';
      m.tex = art.canvas(512, 344, (g) => { g.fillStyle = '#fff4e2'; g.font = '200px Jua'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.label, 256, 172, 490); });
      m.material = new THREE.MeshLambertMaterial({ map: m.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      m.visible = false;
      return m;
    });
    this.gates = {};
    for (const [k, color, css] of [['best', 0xffc93c, '#ffc93c'], ['rival', 0x3aa0e8, '#4ab4f5']]) {
      const P = new Pile(), W = HALF + 0.35;
      for (const x of [-W, W]) P.add(cyl(0.09, 0.11, 3.7, 10), color, x, 1.85, 0).add(new THREE.SphereGeometry(0.19, 12, 10), 0xffffff, x, 3.8, 0);
      const g = { m: this.mesh(P.done(), this.solid), at: 0, text: '' };
      g.t = art.canvas(1024, 192, (c) => { c.fillStyle = css; c.fillRect(0, 0, 1024, 192); c.fillStyle = '#1b1722'; c.font = '122px Jua'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(g.text, 512, 104, 980); });
      const b = this.mesh(new THREE.PlaneGeometry(W * 2 - 0.1, 0.92), new THREE.MeshBasicMaterial({ map: g.t, side: THREE.DoubleSide }), g.m);
      b.position.y = 3.2; g.m.visible = false;
      this.gates[k] = g;
    }
  }
  setGate(k, m, text) { const g = this.gates[k]; g.at = m; g.text = text; if (m) g.t.draw(); }

  // ── 바람 줄기와 먼지(캐릭터 둘레에서만) ────────────────
  buildStreaks() {
    this.streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.streaks = new THREE.InstancedMesh(box(1, 0.022, 0.022), this.streakMat, 40);
    this.streaks.frustumCulled = false; this.scene.add(this.streaks);
    const r = rng(9);
    this.st = Array.from({ length: 40 }, () => ({ x: r() * 14 - 7, y: 0.3 + r() * 3.6, z: -r() * 14 + 1.5, v: 9 + r() * 9, l: 0.7 + r() * 1.6 }));
    this.dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xfff0dc, transparent: true, opacity: 0.55, depthWrite: false }), 36);
    this.dust.frustumCulled = false; this.scene.add(this.dust);
    this.du = Array.from({ length: 36 }, () => ({ life: 0 }));
    this.dn = 0;
  }
  puff(x, y, s, n = 8, power = 1) {
    for (let i = 0; i < n; i++) {
      const o = this.du[this.dn++ % 36], a = Math.random() * TAU;
      Object.assign(o, { x, y, s, life: 1, k: 1.3 + Math.random() * 0.8, r: (0.03 + Math.random() * 0.045) * power, vx: Math.cos(a) * 1.6 * power, vy: (0.5 + Math.random() * 1.2) * power, vs: Math.sin(a) * 1.4 * power + 1 });
    }
  }

  // 체육관 안의 물건을 띠 위 s 미터, 옆으로 lat 미터에 놓는다
  put(m, s, lat = 0, y = 0, turn = 0) {
    const o = at(s, lat, (this._o ||= {}));
    m.visible = true; m.position.set(o.x, y, o.z); m.rotation.y = o.a - Math.PI / 2 + turn;
  }

  // ── 매 프레임 ─────────────────────────────────────────
  // s: 띠에서의 거리, slide: 넘어진 뒤 그 자리에서 곧장 미끄러진 거리
  update(s, slide, dt, events, windNow, speed, excite) {
    this.time += dt;
    const o = at(s, 0, (this._p ||= {}));
    this.heading = o.a;
    const x = o.x + Math.cos(o.a) * slide, z = o.z - Math.sin(o.a) * slide;
    const th = Math.PI / 2 - o.a, c = Math.cos(th), n = Math.sin(th);
    this.arena.rotation.y = th;
    this.arena.position.set(-(x * c + z * n), 0, -(-x * n + z * c));

    const used = { bump: 0, fan: 0 };
    for (const e of events) {
      if (e.e < s - 9 || e.s > s + 62) continue;
      if (e.type === 'bump' && used.bump < 6) { const m = this.bumps[used.bump++]; m.geometry = this.vests[e.id % 3]; this.put(m, e.s, -e.dir * 0.85, 0, e.id); }
      else if (e.type === 'wind') for (let k = 0; k < 3 && used.fan < 6; k++) {
        const m = this.fans[used.fan++];
        this.put(m, e.s + 1.5 + ((e.e - e.s - 2) * k) / 2.2, -e.dir * 3.35, 0, e.dir * (Math.PI / 2 - 0.3));
        m.blade.rotation.z = this.time * 16;
      }
    }
    this.bumps.forEach((m, i) => i >= used.bump && (m.visible = false));
    this.fans.forEach((m, i) => i >= used.fan && (m.visible = false));

    const h0 = Math.max(1, Math.ceil((s - 6) / 25));
    this.marks.forEach((m, i) => {
      const d = (h0 + i) * 25;
      if (d > s + 60 || this.demo) { m.visible = false; return; }
      if (m.label !== d + 'm') { m.label = d + 'm'; m.tex.draw(); }
      this.put(m, d, 0, 0.014);
    });
    for (const g of Object.values(this.gates)) if (g.at && g.at > s - 8 && g.at < s + 62 && !this.demo) this.put(g.m, g.at); else g.m.visible = false;

    // 관중: 멀리 갈수록 자리가 차고, 아슬아슬할수록 들썩인다
    this.cheer += ((excite || 0) - this.cheer) * Math.min(1, dt * 5);
    this.cu.uT.value = this.time; this.cu.uJ.value = 0.12 + this.cheer * 0.75;
    for (const m of this.roofFans) m.rotation.y = this.time * 0.9;
    for (const t of this.leds) t.offset.x = (this.time * 0.02) % 1;

    // 바람 줄기
    const w = Math.abs(windNow), dir = Math.sign(windNow) || 1, M = (this._M ||= new THREE.Matrix4());
    this.streakMat.opacity += (w * 0.7 - this.streakMat.opacity) * Math.min(1, dt * 8);
    this.streaks.visible = this.streakMat.opacity > 0.01;
    if (this.streaks.visible) {
      this.st.forEach((q, i) => {
        q.x += dir * q.v * dt; q.z += speed * dt * 0.6;
        if (q.x > 7) q.x -= 14; if (q.x < -7) q.x += 14; if (q.z > 2) q.z -= 14;
        this.streaks.setMatrixAt(i, M.makeScale(q.l, 1, 1).setPosition(q.x, q.y + Math.sin(q.x + i) * 0.12, q.z));
      });
      this.streaks.instanceMatrix.needsUpdate = true;
    }
    const S = s + slide;
    this.du.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt * q.k; q.x += q.vx * dt; q.y += q.vy * dt; q.s += q.vs * dt; q.vx *= 1 - 2.5 * dt; q.vy *= 1 - 2 * dt; q.vs *= 1 - 2.5 * dt; }
      const k = q.life > 0 ? q.r * Math.sin(Math.PI * Math.sqrt(1 - q.life * 0.92)) * 1.6 : 0;
      this.dust.setMatrixAt(i, M.makeScale(k, k, k).setPosition(q.x || 0, q.y || 0, -((q.s || 0) - S)));
    });
    this.dust.instanceMatrix.needsUpdate = true;
    this.paint(this.demo ? 0 : s);
  }

  setScore(m, lap) {
    if (this.score.m === m && this.score.lap === lap) return;
    this.score.m = m; this.score.lap = lap; this.scoreTex.draw();
  }

  paint(s) {
    const L = LIGHTS[LIGHTS.length - 1].at, d = s % L;
    let i = 0;
    while (i < LIGHTS.length - 2 && LIGHTS[i + 1].at <= d) i++;
    const a = LIGHTS[i], b = LIGHTS[i + 1], k = (d - a.at) / (b.at - a.at);
    const mix = (n, out) => out.lerpColors(a[n], b[n], k), num = (n) => lerp(a[n], b[n], k);
    mix('sky', this.hemi.color); mix('gnd', this.hemi.groundColor); mix('sun', this.sun.color);
    this.hemi.intensity = num('h'); this.sun.intensity = num('s');
    mix('roof', this.roofMat.color); mix('win', this.winMat.color); mix('fog', this.scene.fog.color);
    for (const m of this.wallMat) mix('wall', m.color);
    this.fu.uPoolK.value = num('pool');
    const full = s >= L ? 1 : num('crowd');
    for (const m of this.crowd) m.count = Math.floor(m.full * full);
  }

  // 반짝이는 마루: 바닥 아래에서 올려다본 장면을 작게 한 번 더 그린다
  reflect(renderer, cam) {
    const on = this.quality !== 0;
    this.fu.uMirror.value = on ? 1 : 0;
    if (!on) return;
    const size = renderer.getDrawingBufferSize((this._v ||= new THREE.Vector2())), k = 0.4;
    const w = Math.max(64, Math.round(size.x * k)), h = Math.max(64, Math.round(size.y * k));
    if (this.mirror.width !== w || this.mirror.height !== h) this.mirror.setSize(w, h);
    cam.updateMatrixWorld();
    const v = this.mirrorCam, dir = cam.getWorldDirection((this._d ||= new THREE.Vector3())), up = (this._u ||= new THREE.Vector3()).setFromMatrixColumn(cam.matrixWorld, 1);
    v.position.set(cam.position.x, -cam.position.y, cam.position.z);
    v.up.set(-up.x, up.y, -up.z);
    v.lookAt(cam.position.x + dir.x, -cam.position.y - dir.y, cam.position.z + dir.z);
    v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix);
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    this.fu.uMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const auto = renderer.shadowMap.autoUpdate;
    const n = this.crowd.map((m) => m.count); this.crowd.forEach((m) => (m.count >>= 1)); // 비친 관중은 절반만
    this.floor.visible = false; this.streaks.visible = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.mirror); renderer.clear(); renderer.render(this.scene, v); renderer.setRenderTarget(null);
    this.crowd.forEach((m, i) => (m.count = n[i]));
    this.floor.visible = true; renderer.shadowMap.autoUpdate = auto;
  }
}
