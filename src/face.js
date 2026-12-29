// 얼굴과 옷에 그리는 그림. 표정 넷: calm(무표정), panic(기우뚱), joy(버텨 냄), cry(넘어짐)
import * as THREE from 'three';

const PX = 1551; // 1m 를 몇 점으로 그리는가
export const FACE = { x: 0.165, top: 0.16, bottom: -0.24 };
const make = (w, h, draw, repeat) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
};
const INK = '#221a20';

export const face = (mood, plain) => make(512, 620, (g) => {
  const X = (x) => 256 + x * PX, Y = (y) => (FACE.top - y) * PX, L = (v) => v * PX;
  const curve = (p, w, c = INK) => { g.strokeStyle = c; g.lineWidth = L(w); g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.quadraticCurveTo(X(p[2]), Y(p[3]), X(p[4]), Y(p[5])); g.stroke(); };
  const blob = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), L(a), L(b), r, 0, 7); g.fill(); };
  const ex = 0.076, ey = -0.014;
  // 볼
  for (const s of [-1, 1]) { const k = g.createRadialGradient(X(s * 0.098), Y(-0.085), 0, X(s * 0.098), Y(-0.085), L(0.05)); const a = mood === 'joy' || mood === 'cry' ? 0.42 : 0.2; k.addColorStop(0, `rgba(232,108,92,${a})`); k.addColorStop(1, 'rgba(232,108,92,0)'); g.fillStyle = k; g.fillRect(X(s * 0.098) - 90, Y(-0.085) - 90, 180, 180); }
  for (const s of [-1, 1]) {
    // 눈썹: 안쪽이 살짝 굵고 완만하게 휜다
    const lift = { calm: 0, panic: 0.022, joy: 0.012, cry: 0.004 }[mood], tilt = { calm: 0, panic: 0.02, joy: -0.002, cry: 0.024 }[mood];
    curve([s * 0.038, 0.034 + lift + tilt, s * 0.075, 0.056 + lift + tilt * 0.3, s * 0.116, 0.036 + lift - tilt * 0.5], 0.0125);
    if (plain) { if (mood === 'cry' || mood === 'panic') curve([s * (ex - 0.02), ey, s * ex, ey + 0.02, s * (ex + 0.02), ey], 0.01); else blob(s * 0.066, ey, 0.014, 0.021, INK); continue; }
    if (mood === 'calm') {
      // 가늘고 반쯤 감긴 홑꺼풀 눈
      g.save(); g.beginPath(); g.moveTo(X(s * (ex - 0.036)), Y(ey - 0.006)); g.quadraticCurveTo(X(s * ex), Y(ey + 0.021), X(s * (ex + 0.036)), Y(ey + 0.003)); g.quadraticCurveTo(X(s * ex), Y(ey - 0.024), X(s * (ex - 0.036)), Y(ey - 0.006)); g.fillStyle = '#fffaf2'; g.fill(); g.clip();
      blob(s * ex, ey + 0.001, 0.0145, 0.0155, '#2b1c1a'); blob(s * ex - 0.004, ey + 0.004, 0.004, 0.004, '#fff'); g.restore();
      curve([s * (ex - 0.038), ey - 0.006, s * ex, ey + 0.022, s * (ex + 0.039), ey + 0.004], 0.0085);
      curve([s * (ex - 0.022), ey - 0.0135, s * ex, ey - 0.0185, s * (ex + 0.026), ey - 0.009], 0.003, '#a86a58');
    } else if (mood === 'panic') {
      blob(s * ex, ey, 0.0315, 0.03, INK); blob(s * ex, ey, 0.026, 0.0245, '#fffdf8'); blob(s * ex, ey - 0.001, 0.0085, 0.009, INK);
    } else if (mood === 'joy') {
      curve([s * (ex - 0.036), ey - 0.01, s * ex, ey + 0.032, s * (ex + 0.036), ey - 0.008], 0.0105);
      curve([s * (ex - 0.022), ey - 0.021, s * ex, ey - 0.012, s * (ex + 0.024), ey - 0.021], 0.0035, '#c47a66');
    } else {
      curve([s * (ex - 0.036), ey - 0.004, s * ex, ey - 0.022, s * (ex + 0.036), ey + 0.002], 0.0105);
      curve([s * (ex + 0.03), ey + 0.014, s * (ex + 0.02), ey + 0.002, s * (ex + 0.036), ey - 0.006], 0.005);
      g.fillStyle = 'rgba(120,200,245,.92)'; g.beginPath(); g.moveTo(X(s * (ex - 0.02)), Y(ey - 0.018)); g.lineTo(X(s * (ex + 0.018)), Y(ey - 0.016)); g.quadraticCurveTo(X(s * (ex + 0.034)), Y(-0.1), X(s * (ex + 0.02)), Y(-0.165)); g.quadraticCurveTo(X(s * ex), Y(-0.18), X(s * (ex - 0.012)), Y(-0.16)); g.closePath(); g.fill();
      curve([s * (ex + 0.004), ey - 0.03, s * (ex + 0.012), -0.1, s * (ex + 0.006), -0.15], 0.005, 'rgba(255,255,255,.85)');
    }
  }
  // 콧방울
  if (!plain) for (const s of [-1, 1]) curve([s * 0.013, -0.086, s * 0.019, -0.092, s * 0.026, -0.083], 0.005, '#a85f4e');
  // 입
  const my = -0.142;
  if (plain) { if (mood === 'calm') curve([-0.022, my, 0, my - 0.012, 0.022, my], 0.008, '#8c3b36'); else blob(0, my, 0.022, 0.026, '#7c2a2c'); return; }
  if (mood === 'calm') {
    g.fillStyle = '#cf7d6e'; g.beginPath(); g.moveTo(X(-0.036), Y(my)); g.quadraticCurveTo(X(-0.012), Y(my + 0.017), X(0), Y(my + 0.01)); g.quadraticCurveTo(X(0.012), Y(my + 0.017), X(0.036), Y(my)); g.quadraticCurveTo(X(0), Y(my - 0.035), X(-0.036), Y(my)); g.fill();
    curve([-0.038, my, 0, my - 0.004, 0.038, my], 0.005, '#6d2b2b');
  } else if (mood === 'panic') {
    g.fillStyle = '#5d1c22'; g.strokeStyle = '#b05a50'; g.lineWidth = L(0.007);
    g.beginPath(); g.moveTo(X(-0.034), Y(my - 0.018)); g.bezierCurveTo(X(-0.036), Y(my + 0.024), X(0.036), Y(my + 0.024), X(0.034), Y(my - 0.018)); g.bezierCurveTo(X(0.024), Y(my - 0.036), X(0.01), Y(my - 0.018), X(0), Y(my - 0.03)); g.bezierCurveTo(X(-0.01), Y(my - 0.018), X(-0.024), Y(my - 0.036), X(-0.034), Y(my - 0.018)); g.fill(); g.stroke();
  } else if (mood === 'joy') {
    // 윗니와 잇몸이 보이는 활짝 웃음
    const m = () => { g.beginPath(); g.moveTo(X(-0.062), Y(my + 0.02)); g.quadraticCurveTo(X(0), Y(my + 0.008), X(0.062), Y(my + 0.02)); g.quadraticCurveTo(X(0.05), Y(my - 0.056), X(0), Y(my - 0.058)); g.quadraticCurveTo(X(-0.05), Y(my - 0.056), X(-0.062), Y(my + 0.02)); };
    m(); g.save(); g.clip(); g.fillStyle = '#5d1c22'; g.fillRect(0, 0, 512, 620);
    blob(0, my - 0.056, 0.036, 0.024, '#d8645f');
    g.fillStyle = '#e58a80'; g.fillRect(X(-0.07), Y(my + 0.024), L(0.14), L(0.018));
    g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(X(-0.058), Y(my + 0.012)); g.quadraticCurveTo(X(0), Y(my), X(0.058), Y(my + 0.012)); g.quadraticCurveTo(X(0.03), Y(my - 0.02), X(0), Y(my - 0.021)); g.quadraticCurveTo(X(-0.03), Y(my - 0.02), X(-0.058), Y(my + 0.012)); g.fill();
    g.strokeStyle = 'rgba(150,110,90,.35)'; g.lineWidth = 2; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(X(i * 0.0135), Y(my + 0.012)); g.lineTo(X(i * 0.013), Y(my - 0.021)); g.stroke(); }
    g.restore(); m(); g.strokeStyle = '#b8605a'; g.lineWidth = L(0.007); g.stroke();
    for (const s of [-1, 1]) curve([s * 0.052, my + 0.05, s * 0.078, my + 0.03, s * 0.073, my - 0.006], 0.0045, '#c47a66');
  } else {
    // 아래로 처진 입
    const m = () => { g.beginPath(); g.moveTo(X(-0.056), Y(my - 0.03)); g.quadraticCurveTo(X(-0.03), Y(my + 0.026), X(0), Y(my + 0.022)); g.quadraticCurveTo(X(0.03), Y(my + 0.026), X(0.056), Y(my - 0.03)); g.quadraticCurveTo(X(0), Y(my - 0.018), X(-0.056), Y(my - 0.03)); };
    m(); g.save(); g.clip(); g.fillStyle = '#5d1c22'; g.fillRect(0, 0, 512, 620); g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(X(0), Y(my + 0.024), L(0.04), L(0.02), 0, 0, 7); g.fill(); g.restore();
    m(); g.strokeStyle = '#c46a5f'; g.lineWidth = L(0.01); g.stroke();
    for (const s of [-1, 1]) curve([s * 0.034, my - 0.052, s * 0.014, my - 0.044, s * 0.004, my - 0.054], 0.004, '#c47a66');
  }
});

// 몸통 둘레를 펼친 그림. 가로 1/4 이 앞 가운데, 3/4 이 등 가운데다
export const hoodie = (name) => make(1024, 512, (g, w, h) => {
  g.fillStyle = '#3c3c48'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.055)'; g.lineWidth = 7;
  for (const [a, b, c, d] of [[40, 330, 95, 390], [470, 330, 410, 390], [560, 300, 610, 360], [980, 300, 930, 360], [20, 180, 60, 240], [500, 180, 460, 240]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2, b + 6, c, d); g.stroke(); }
  // 밑단 시보리
  g.fillStyle = '#2b2b35'; g.fillRect(0, h - 62, w, 62);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 3; for (let x = 0; x < w; x += 11) { g.beginPath(); g.moveTo(x, h - 56); g.lineTo(x, h); g.stroke(); }
  const c = w / 4;
  // 앞주머니
  g.strokeStyle = '#191920'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(c - 92, h - 66); g.lineTo(c - 92, h - 112); g.lineTo(c - 52, h - 190); g.lineTo(c + 52, h - 190); g.lineTo(c + 92, h - 112); g.lineTo(c + 92, h - 66); g.stroke();
  // 지퍼
  g.fillStyle = '#17171d'; g.fillRect(c - 7, 0, 14, h); g.fillStyle = '#b9bcc6'; g.fillRect(c - 2.5, 0, 5, h);
  g.fillStyle = '#dfe2ea'; g.beginPath(); g.roundRect(c - 7, 66, 14, 34, 5); g.fill();
  // 가슴의 작은 노란 자수
  g.fillStyle = '#ffc91f'; g.beginPath(); g.ellipse(c + 66, 168, 15, 10, -0.5, 0, 7); g.fill();
  g.beginPath(); g.moveTo(c + 58, 172); g.quadraticCurveTo(c + 44, 160, c + 44, 143); g.quadraticCurveTo(c + 58, 150, c + 66, 164); g.fill();
  g.beginPath(); g.moveTo(c + 72, 170); g.quadraticCurveTo(c + 90, 172, c + 95, 157); g.quadraticCurveTo(c + 82, 155, c + 70, 163); g.fill();
  // 등에 핀으로 단 이름표
  if (name) {
    const x = w * 0.75, bw = 226, bh = 124, y = 176;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - bw / 2, y, bw, bh, 12); g.fill();
    g.strokeStyle = '#d3203f'; g.lineWidth = 7; g.strokeRect(x - bw / 2 + 11, y + 11, bw - 22, bh - 22);
    g.fillStyle = INK; g.font = '78px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x, y + bh / 2 + 5, bw - 40);
    g.fillStyle = '#9aa0ac'; for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(x + a * (bw / 2 - 9), y + 9 + b * (bh - 18), 5, 0, 7); g.fill(); }
  }
}, true);
export const vest = (color, no) => make(1024, 512, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, h - 18, w, 18); for (const x of [0, 0.5, 1]) g.fillRect(x * w - 26, 0, 52, h);
  g.fillStyle = '#fff'; g.font = '190px Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [0.25, 0.75]) g.fillText(no, x * w, h * 0.45);
}, true);

// 바지: 바깥쪽 옆선에 흰 줄 두 개. at 은 바깥쪽이 둘레의 어디인지
export const pants = (at) => make(256, 256, (g, w, h) => {
  g.fillStyle = '#292930'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f7f6f2'; for (const o of [-11, 6]) for (const k of [-1, 0, 1]) g.fillRect(at * w + o + k * w, 0, 6, h);
  g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, h * 0.5, w, 5); g.fillRect(0, h * 0.55, w, 4);
}, true);
// 위쪽(어깨, 허리 쪽)은 옷, 아래쪽은 살이거나 소매 끝
export const half = (cloth, skin, cut, edge) => make(32, 256, (g, w, h) => { g.fillStyle = skin; g.fillRect(0, 0, w, h); g.fillStyle = cloth; g.fillRect(0, 0, w, h * cut); if (edge) { g.fillStyle = edge; g.fillRect(0, h * cut - 9, w, 9); } }, true);
