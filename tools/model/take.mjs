// 모델 작업 폴더(전신_v2/05_WobbleRun/public)에서 다듬은 주인공 파일을 가져온다. 게임이 읽을 수 있는 꼴인지 먼저 검사하고, 하나라도 어긋나면 아무것도 바꾸지 않는다.
// 사용: node tools/model/take.mjs "C:/프로젝트/친구_캐릭터_시안"   그다음 npx vite build
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
const src = `${process.argv[2]}/전신_v2/05_WobbleRun/public/`, FILES = ['friend.bin', 'base.webp', 'ward.webp', 'face_neutral.webp', 'face_joy.webp', 'face_sad.webp', 'face_rival.webp'];
function read(buf) {
  const b = unzlibSync(buf), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), body = b.subarray(4 + n);
  const get = (at, len, size) => { if (at + len * size > body.length) throw new Error('자료가 끝까지 들어 있지 않다'); const o = new Uint8Array(len * size); for (let k = 0; k < size; k++) for (let i = 0; i < len; i++) o[i * size + k] = body[at + k * len + i]; return size === 2 ? new Uint16Array(o.buffer) : o; };
  return { head, get };
}
const files = FILES.map((f) => { const age = (Date.now() - statSync(src + f).mtimeMs) / 1000; if (age < 20) { console.log(`${f} 가 방금 바뀌었다. 저장이 끝난 뒤 다시 돌린다`); process.exit(1); } return [f, readFileSync(src + f)]; });
const now = read(readFileSync('public/friend.bin')), next = read(files[0][1]), bad = [];
const names = (o) => Object.keys(o).sort().join();
if (names(now.head.parts) !== names(next.head.parts)) bad.push('부품 목록이 다르다: ' + names(next.head.parts));
if (JSON.stringify(now.head.joints) !== JSON.stringify(next.head.joints)) bad.push('관절 자리가 다르다');
if (JSON.stringify(now.head.face) !== JSON.stringify(next.head.face)) bad.push('얼굴 그림 자리가 다르다');
let tris = 0;
for (const [n, p] of Object.entries(next.head.parts)) {
  const old = now.head.parts[n]; if (!old) continue;
  for (const k of ['P', 'N', 'U', 'D', 'A', 'B', 'BI', 'BW', 'i']) if ((k in old) !== (k in p)) bad.push(`${n}: ${k} 가 ${k in p ? '새로 생겼다' : '없다'}`);
  if (![...p.lo, ...p.sz].every(Number.isFinite)) bad.push(n + ': 크기 값이 이상하다');
  next.get(p.P, p.v * 3, 2);
  for (const k of ['i', 'i1']) if (p[k]) { if (p[k][0] % 3) bad.push(`${n}: ${k} 가 세 개씩 나뉘지 않는다`); if (next.get(p[k][1], p[k][0], 2).some((x) => x >= p.v)) bad.push(`${n}: ${k} 가 없는 꼭짓점을 가리킨다`); }
  if (p.BI !== undefined && p.BW !== undefined) { const j = next.get(p.BI, p.v * 4, 1), w = next.get(p.BW, p.v * 4, 1); if (j.some((x) => x > 30)) bad.push(n + ': 없는 뼈를 쓴다'); for (let i = 0; i < p.v; i++) if (Math.abs(w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3] - 255) > 3) { bad.push(n + ': 뼈 무게 합이 1 이 아니다'); break; } }
  tris += p.i[0] / 3; if (old.v !== p.v || old.i[0] !== p.i[0]) console.log(`${n}: 꼭짓점 ${old.v} → ${p.v}, 삼각형 ${old.i[0] / 3} → ${p.i[0] / 3}`);
}
const kb = files.reduce((s, [, b]) => s + b.length, 0) / 1024; if (kb > 1800) bad.push(`모두 ${kb.toFixed(0)}KB 라 폰에서 받기에 무겁다`);
if (bad.length) { console.log('가져오지 않았다.\n' + bad.join('\n')); process.exit(1); }
let changed = 0;
for (const [f, b] of files) if (!b.equals(readFileSync('public/' + f))) { writeFileSync('public/' + f, b); console.log('바꿈', f, (b.length / 1024).toFixed(0) + 'KB'); changed++; }
console.log(changed ? `삼각형 ${tris}, 모두 ${kb.toFixed(0)}KB. npx vite build 를 돌린다` : '바뀐 것이 없다');
