// 사실적인 주인공 모델. public/friend.bin 을 읽어 뼈 31개에 입힌다.
// 몸통 6마디, 팔다리 5마디씩이라 휘청일 때 고무처럼 휜다. 어디로 움직일지는 runner.js 가 정한다.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
export const HAIRS = ['buzz', 'part', 'tail'], TOPS = ['hood', 'polo'];
// 색 이름은 text.js 에 있다. null 은 모델 본래의 색
export const HAIR_COLORS = [null, '#6b3f22', '#e2b456', '#c3c6cf', '#c8372d', '#2f62d8', '#e06a9f', '#2c8a5a'];
export const TOP_COLORS = [null, '#f1ede4', '#c4283c', '#2f62d8', '#f2b51d', '#1f7a55', '#7c4fc4', '#ef8fb4'];
export const LOOK = { hair: 1, hairColor: 0, top: 0, topColor: 0, glasses: 1 };

export async function loadFriend(base = './', v = '') {
  const tl = new THREE.TextureLoader();
  const tex = async (n) => { const t = await tl.loadAsync(`${base}${n}.webp?v=${v}`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const [buf, atlas, ward, calm, joy, cry, other] = await Promise.all([
    fetch(`${base}friend.bin?v=${v}`).then((r) => { if (!r.ok) throw new Error('friend.bin ' + r.status); return r.arrayBuffer(); }), tex('base'), tex('ward'), tex('face_neutral'), tex('face_joy'), tex('face_sad'), tex('face_rival'),
  ]);
  const all = unzlibSync(new Uint8Array(buf)), n = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), at = 4 + n;
  const get = (off, len, T) => { const b = T.BYTES_PER_ELEMENT, o = new Uint8Array(len * b), s = at + off; for (let i = 0; i < len; i++) for (let k = 0; k < b; k++) o[i * b + k] = all[s + k * len + i]; return new T(o.buffer); };
  const parts = {};
  for (const [name, p] of Object.entries(head.parts)) {
    const g = new THREE.BufferGeometry(), v = p.v, q = get(p.P, v * 3, Uint16Array), P = new Float32Array(v * 3);
    for (let i = 0; i < v * 3; i++) P[i] = p.lo[i % 3] + (q[i] / 65535) * p.sz[i % 3];
    const u = get(p.U, v * 2, Uint16Array), U = new Float32Array(v * 2), [fx, fy, fw, fh] = name === 'face' ? head.face : [0, 0, 1, 1];
    for (let i = 0; i < v; i++) { U[i * 2] = (u[i * 2] / 65535 - fx) / fw; U[i * 2 + 1] = (u[i * 2 + 1] / 65535 - fy) / fh; }
    const nn = get(p.N, v * 3, Int8Array), N = new Int8Array(v * 4); for (let i = 0; i < v; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = nn[i * 3 + k];
    const ib = new THREE.InterleavedBuffer(N, 4);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
    g.setAttribute('aDye', new THREE.BufferAttribute(new Float32Array(get(p.D, v, Uint8Array)), 1));
    if (p.BI !== undefined) { g.setAttribute('skinIndex', new THREE.BufferAttribute(get(p.BI, v * 4, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(p.BW, v * 4, Uint8Array), 4, true)); }
    if (p.A !== undefined) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [p.A, p.B].map((o) => { const d = get(o, v * 3, Int16Array), f = new Float32Array(v * 3); for (let i = 0; i < f.length; i++) f[i] = (d[i] / 32767) * p.ms; return new THREE.BufferAttribute(f, 3); });
    }
    g.setIndex(new THREE.BufferAttribute(get(p.i[1], p.i[0], Uint16Array), 1));
    let far = null;
    if (p.i1) { far = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) far.setAttribute(k, a); far.morphAttributes = {}; far.setIndex(new THREE.BufferAttribute(get(p.i1[1], p.i1[0], Uint16Array), 1)); }
    parts[name] = { near: g, far };
  }
  return { joints: head.joints, parts, tex: { atlas, ward, calm, joy, cry, other } };
}

const lin = (hex) => { const c = new THREE.Color(hex); return new V(c.r, c.g, c.b); };
const luma = (r, g, b) => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11; };
const REF = { hair: luma(42, 33, 30), hood: luma(31, 31, 35), polo: luma(147, 145, 152) };

// 옷감과 머리카락의 결은 그대로 두고 색만 갈아입힌다
function dyed(mat, U, { face = false, sway = false } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDye; varying float vDye; uniform vec3 uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDye = aDye;
        ${sway ? `if (aDye > 2.5) { vec3 d = position - vec3(0.0, 1.79, -0.02); float k = smoothstep(0.0, 0.22, length(d)); transformed += uSway * k * k; }` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vDye; uniform vec4 uHair, uTop; uniform vec2 uRef; ${face ? 'uniform sampler2D uJoy, uCry; uniform vec2 uMood;' : ''}
        vec3 dye(vec3 c, vec4 tint, float ref, float p) { float l = dot(c, vec3(.3, .59, .11)); return mix(c, tint.rgb * clamp(pow(l / ref, p), .22, 2.4), tint.a); }
        vec3 dyeHair(vec3 c) { return mix(dye(c, uHair, uRef.x, .75), c, smoothstep(.07, .17, dot(c, vec3(.3, .59, .11)))); }`)
      .replace('#include <map_fragment>', face ? `
        vec4 tx = texture2D(map, vMapUv);
        tx = mix(tx, texture2D(uJoy, vMapUv), uMood.x); tx = mix(tx, texture2D(uCry, vMapUv), uMood.y);
        diffuseColor.rgb *= mix(tx.rgb, dye(tx.rgb, uHair, uRef.x, .75), clamp((1.0 - tx.a) * 2.0, 0.0, 1.0));` : `#include <map_fragment>
        if (vDye > 1.5 && vDye < 2.5) { float hi = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b), lo = min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
          float logo = smoothstep(.5, .75, (hi - lo) / max(hi, 1e-4)) * smoothstep(.05, .12, hi); diffuseColor.rgb = mix(dye(diffuseColor.rgb, uTop, uRef.y, .62), diffuseColor.rgb, logo); }
        else if (vDye > .5) diffuseColor.rgb = dyeHair(diffuseColor.rgb); // 가닥 사이로 비친 이마는 물들이지 않는다`);
  };
  mat.customProgramCacheKey = () => `friend${+face}${+sway}`;
  return mat;
}

const SIDE = { L: new V(1, 0, 0), R: new V(-1, 0, 0) }, DOWN = new V(0, -1, 0);
const _q = new Q(), _d = new V(), _m = new THREE.Matrix4();
export const ARM = { L: 7, R: 12 }, HAND = { L: 17, R: 18 }, LEG = { L: 19, R: 24 }, FOOT = { L: 29, R: 30 }, HEAD = 6;

export class Friend {
  constructor(lib, { far = false } = {}) {
    this.lib = lib; this.far = far;
    this.root = new THREE.Group();
    const J = lib.joints, v = (k, s) => new V(J[k][0] * s, J[k][1], J[k][2]);
    this.J = { P: v('P', 1), N: v('N', 1), H: v('H', 1) };
    for (const [s, k] of [['L', 1], ['R', -1]]) for (const j of ['s', 'e', 'h', 'p', 'k', 'a']) this.J[j + s] = v(j, k);
    this.bones = Array.from({ length: 31 }, () => { const b = new THREE.Bone(); this.root.add(b); return b; });
    // 쉬는 자세의 뼈
    const B = this.bones, R = this.J, I = new Q();
    for (let i = 0; i < 6; i++) B[i].position.lerpVectors(R.P, R.N, i / 5);
    B[HEAD].position.copy(R.H);
    for (const s of ['L', 'R']) {
      this.nodes(ARM[s], [R['s' + s], R['e' + s], R['h' + s]], 0); this.turn(ARM[s], SIDE[s], I, I);
      this.nodes(LEG[s], [R['p' + s], R['k' + s], R['a' + s]], 0); this.turn(LEG[s], DOWN, I, I);
      B[HAND[s]].position.copy(R['h' + s]); B[HAND[s]].quaternion.setFromUnitVectors(SIDE[s], _d.subVectors(R['h' + s], R['e' + s]).normalize());
      B[FOOT[s]].position.copy(R['a' + s]);
    }
    const inv = B.map((b) => { b.updateMatrix(); return b.matrix.clone().invert(); });
    this.skeleton = new THREE.Skeleton(B, inv);

    const { atlas, ward, calm, joy, cry, other } = lib.tex;
    this.u = { uHair: { value: new THREE.Vector4(0, 0, 0, 0) }, uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uRef: { value: new THREE.Vector2(REF.hair, REF.hood) }, uSway: { value: new V() }, uMood: { value: new THREE.Vector2() }, uJoy: { value: joy }, uCry: { value: cry } };
    const M = far ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial, opt = (o, r) => (far ? o : { ...o, roughness: r, metalness: 0 });
    const cloth = dyed(new M(opt({ map: atlas, emissive: 0x1c1c1c, emissiveMap: atlas }, 0.9)), this.u), wear = dyed(new M(opt({ map: ward, side: THREE.DoubleSide }, 0.86)), this.u), hood = dyed(new M(opt({ map: atlas, emissive: 0x1c1c1c, emissiveMap: atlas, side: THREE.DoubleSide }, 0.9)), this.u), hair = dyed(new M(opt({ map: ward, color: 0xb4aca8 }, 0.72)), this.u, { sway: true }), groom = dyed(new M(opt({ map: atlas, color: 0xa89f9b }, 0.72)), this.u);
    const skin = dyed(new M(opt({ map: far ? other : calm, emissive: 0x303030, emissiveMap: far ? other : calm }, 0.68)), this.u, { face: true });
    this.mesh = {};
    const add = (name, mat, parent) => {
      const g = lib.parts[name][far ? 'far' : 'near']; if (!g) return;
      const m = g.attributes.skinIndex ? new THREE.SkinnedMesh(g, mat) : new THREE.Mesh(g, mat);
      m.castShadow = true; m.frustumCulled = false; if (m.isSkinnedMesh) m.bind(this.skeleton, new THREE.Matrix4());
      parent.add(m); this.mesh[name] = m; return m;
    };
    // 머리에 붙는 것은 머리뼈 하나만 따라간다
    this.head = new THREE.Group(); this.head.position.copy(R.H).negate(); B[HEAD].add(this.head);
    add('base', cloth, this.root); add('hoodie', hood, this.root); add('polo', wear, this.root);
    add('face', skin, this.head); add('headbits', cloth, this.head);
    add('parted', hair, this.head); add('groom', groom, this.head); add('pony', hair, this.head);
    if (!far) {
      add('glasses', new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.3, metalness: 0.1 }), this.head);
      const l = add('lens', new THREE.MeshStandardMaterial({ color: 0xe8f0fa, roughness: 0.08, transparent: true, opacity: 0.09, depthWrite: false }), this.head); l.castShadow = false; l.renderOrder = 4;
    }
    this.moodTo = [0, 0];
    this.wear(LOOK);
  }
  // 겉모습 고르기
  wear(look) {
    const L = (this.look = { ...LOOK, ...look }), m = this.mesh, show = (k, on) => { if (m[k]) m[k].visible = on; };
    show('hoodie', L.top === 0); show('polo', L.top === 1); show('parted', L.hair === 1); show('groom', L.hair === 1); show('pony', L.hair === 2);
    show('glasses', !!L.glasses); show('lens', !!L.glasses);
    const set = (u, hex) => { if (hex) { const c = lin(hex); u.value.set(c.x, c.y, c.z, 1); } else u.value.w = 0; };
    set(this.u.uHair, L.hairHex || HAIR_COLORS[L.hairColor]); set(this.u.uTop, L.topHex || TOP_COLORS[L.topColor]);
    this.u.uRef.value.y = L.top === 1 ? REF.polo : REF.hood;
  }
  mood(m, dt = 1) {
    const to = m === 'joy' ? [1, 0] : m === 'cry' ? [0, 1] : m === 'panic' ? [0, 0.75] : [0, 0], k = 1 - Math.exp(-dt * 14), u = this.u.uMood.value;
    u.x += (to[0] - u.x) * k; u.y += (to[1] - u.y) * k;
    for (const n of ['face', 'headbits']) { const w = this.mesh[n]?.morphTargetInfluences; if (w) { w[0] = u.x; w[1] = u.y; } }
  }
  // 세 점을 지나는 다섯 마디. soft 가 클수록 관절 없이 휜다
  nodes(at, [a, b, c], soft) {
    for (let j = 0; j < 5; j++) {
      const t = j / 4, k = 1 - t, p = this.bones[at + j].position;
      if (t < 0.5) p.lerpVectors(a, b, t * 2); else p.lerpVectors(b, c, t * 2 - 1);
      if (soft) p.multiplyScalar(1 - soft).addScaledVector(a, soft * (k * k - k * t)).addScaledVector(b, soft * 4 * k * t).addScaledVector(c, soft * (t * t - k * t));
    }
  }
  // 마디의 방향: 기준 방향에서 가장 짧게 돌린다(inv 는 몸통 회전의 역)
  turn(at, ref, body, inv) {
    for (let j = 0; j < 5; j++) {
      _d.subVectors(this.bones[at + Math.min(4, j + 1)].position, this.bones[at + Math.max(0, j - 1)].position).normalize().applyQuaternion(inv);
      this.bones[at + j].quaternion.copy(body).multiply(_q.setFromUnitVectors(ref, _d));
    }
  }
}
export { SIDE, DOWN };
