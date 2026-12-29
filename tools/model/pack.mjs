// extract.py 가 나눈 부품을 가볍게 줄여 model_src/friend_raw.bin 과 그림 파일로 묶는다. 게임이 쓰는 public/friend.bin 은 이것을 더 다듬은 것이라 take.mjs 로 가져온다.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as M, MeshoptEncoder as E } from 'meshoptimizer';
import { zlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import sharp from 'sharp';
await M.ready; await E.ready;
const D = 'model_src/', info = JSON.parse(readFileSync(D + 'info.json'));
// 부품마다 남길 삼각형 수: 가까이서 보는 주인공, 멀리서 보는 옆 반 선수
const KEEP = { face: [9000, 1800], headbits: [2200, 500], base: [12500, 3600], glasses: [2200, 0], lens: [160, 0], hoodie: [11500, 0], groom: [9000, 0], parted: [5200, 900], pony: [9000, 1500], polo: [10500, 2600] };
const read = (n, k, T) => { const b = readFileSync(`${D}${n}.${k}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const chunks = []; let off = 0;
const put = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n = a.BYTES_PER_ELEMENT, m = b.length / n, o = new Uint8Array(b.length); for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) o[k * m + i] = b[i * n + k]; chunks.push(o); const at = off; off += o.length; return at; }; // 같은 자리 바이트끼리 모으면 더 잘 눌린다
const head = { joints: info.joints, parts: {} };
for (const [n, [t0, t1]] of Object.entries(KEEP)) {
  const P = read(n, 'P', Float32Array), N = read(n, 'N', Float32Array), U = read(n, 'U', Float32Array), A = read(n, 'A', Float32Array), B = read(n, 'B', Float32Array), BI = read(n, 'BI', Uint8Array), BW = read(n, 'BW', Uint8Array), Dy = read(n, 'D', Uint8Array), F = read(n, 'F', Uint32Array);
  const V = P.length / 3, morph = n === 'face' || n === 'headbits';
  // 표정이 바뀔 때의 모양과 옷의 UV 도 함께 지킨다
  const st = morph ? 11 : 5, at = new Float32Array(V * st), w = [0.25, 0.25, 0.25, 0.6, 0.6, ...(morph ? [30, 30, 30, 30, 30, 30] : [])];
  for (let i = 0; i < V; i++) { at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * st); if (morph) at.set([A[i * 3], A[i * 3 + 1], A[i * 3 + 2], B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], i * st + 5); }
  const cut = (src, t) => M.simplifyWithAttributes(src, P, 3, at, st, w, null, Math.min(src.length, t * 3), 0.08, ['Prune'])[0];
  const lod0 = cut(F, t0), lod1 = t1 ? cut(lod0, t1) : new Uint32Array(0);
  const [map, cnt] = E.reorderMesh(lod0, true, true); // lod0 이 새 번호로 바뀌고 map 에 옛 → 새 가 담긴다
  const l1 = lod1.map((i) => map[i]);
  const pick = (a, k, T, f = (x) => x) => { const o = new T(cnt * k); for (let i = 0; i < V; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) o[map[i] * k + c] = f(a[i * k + c], c); return o; };
  const lo = [0, 1, 2].map((c) => { let m = 1e9; for (let i = c; i < P.length; i += 3) m = Math.min(m, P[i]); return m; }), hi = [0, 1, 2].map((c) => { let m = -1e9; for (let i = c; i < P.length; i += 3) m = Math.max(m, P[i]); return m; });
  const p = { v: cnt, lo, sz: hi.map((h, c) => h - lo[c]), P: put(pick(P, 3, Uint16Array, (x, c) => Math.round(((x - lo[c]) / (hi[c] - lo[c])) * 65535))), N: put(pick(N, 3, Int8Array, (x) => Math.round(x * 127))), U: put(pick(U, 2, Uint16Array, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535))), D: put(pick(Dy, 1, Uint8Array)) };
  if (morph) { p.ms = 0.06; for (const [k, a] of [['A', A], ['B', B]]) p[k] = put(pick(a, 3, Int16Array, (x) => Math.round(Math.max(-1, Math.min(1, x / 0.06)) * 32767))); }
  if (!['face', 'headbits', 'glasses', 'lens', 'groom', 'parted', 'pony'].includes(n)) { p.BI = put(pick(BI, 4, Uint8Array)); p.BW = put(pick(BW, 4, Uint8Array)); }
  p.i = [lod0.length, put(new Uint16Array(lod0))]; if (l1.length) p.i1 = [l1.length, put(new Uint16Array(l1))];
  if (cnt > 65535) throw new Error(n + ' 꼭짓점이 너무 많다');
  head.parts[n] = p;
  console.log(n.padEnd(9), '삼각형', F.length / 3, '→', lod0.length / 3, '/', l1.length / 3, '꼭짓점', cnt);
}
// 얼굴 그림은 따로 잘라 쓰므로 UV 를 그 네모 안의 값으로 읽는다
const [fx, fy, fw, fh] = info.face; head.face = [fx / 4096, 1 - (fy + fh) / 4096, fw / 4096, fh / 4096];
const js = Buffer.from(JSON.stringify(head)), all = new Uint8Array(4 + js.length + off); new DataView(all.buffer).setUint32(0, js.length, true); all.set(js, 4); let o = 4 + js.length; for (const c of chunks) { all.set(c, o); o += c.length; }
const z = zlibSync(all, { level: 9 }); writeFileSync('model_src/friend_raw.bin', z);
console.log('friend_raw.bin', (z.length / 1024).toFixed(0) + 'KB. 이음매까지 다듬은 완성본은 tools/model/take.mjs 로 가져온다');
for (const [f, q] of [['base', 78], ['ward', 78], ['face_neutral', 84], ['face_joy', 84], ['face_sad', 84], ['face_rival', 80]]) { const r = await sharp(`${D}${f}.png`).webp({ quality: q, alphaQuality: 70, effort: 6 }).toFile(`public/${f}.webp`); console.log(f, (r.size / 1024).toFixed(0) + 'KB'); }
