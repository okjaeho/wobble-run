// 체육관 코트를 둘러싼 빨간 띠. 한 바퀴가 정확히 150m 다.
// 위에서 볼 때 x 는 동쪽, z 는 남쪽이고, 시계 반대 방향으로 돈다(코트가 늘 왼쪽에 있다).
export const LAP = 150;
export const LONG = 35, SHORT = 10, CORNER = 15;
export const R = 30 / Math.PI; // 모퉁이 반지름. 모퉁이 하나가 15m
export const HALF = 2.1; // 띠의 반 너비
const START = 2; // 출발선은 남쪽 직선이 시작되고 2m 뒤
const Q = Math.PI / 2;
const SEG = [
  [LONG, 0, -LONG / 2, SHORT / 2 + R], [CORNER, 0, LONG / 2, SHORT / 2],
  [SHORT, 1, LONG / 2 + R, SHORT / 2], [CORNER, 1, LONG / 2, -SHORT / 2],
  [LONG, 2, LONG / 2, -SHORT / 2 - R], [CORNER, 2, -LONG / 2, -SHORT / 2],
  [SHORT, 3, -LONG / 2 - R, -SHORT / 2], [CORNER, 3, -LONG / 2, SHORT / 2],
];

// 출발선에서 s 미터, 가운데에서 오른쪽으로 lat 미터 떨어진 곳과 그곳의 방향
export function at(s, lat = 0, out = {}) {
  let q = (((s + START) % LAP) + LAP) % LAP, i = 0;
  while (q >= SEG[i][0] && i < 7) q -= SEG[i++][0];
  const [len, turn, x, z] = SEG[i];
  let a = turn * Q;
  if (i % 2) {
    a += (q / len) * Q;
    out.x = x + (R + lat) * Math.sin(a);
    out.z = z + (R + lat) * Math.cos(a);
  } else {
    const c = Math.cos(a), n = Math.sin(a);
    out.x = x + q * c + lat * n;
    out.z = z - q * n + lat * c;
  }
  out.a = a; // 진행 방향(동쪽이 0, 시계 반대 방향이 +)
  return out;
}

// n 번째(0부터) 모퉁이가 차지하는 거리 구간
const FIRST = [LONG, LONG + CORNER + SHORT, LONG * 2 + CORNER * 2 + SHORT, LONG * 2 + CORNER * 3 + SHORT * 2].map((v) => v - START);
export function corner(n) {
  const s = FIRST[n % 4] + Math.floor(n / 4) * LAP;
  return [s, s + CORNER];
}
