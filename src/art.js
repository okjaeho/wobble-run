// 캔버스에 그리는 그림들: 벽화, 좌석, 마루, 천장, 응원 문구.
import * as THREE from 'three';
import { rng } from './sim.js';

export const INK = '#1b1722';
export function canvas(w, h, draw, { repeat, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.draw = () => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
  return t;
}
const text = (g, s, x, y, size, color, max) => {
  g.font = `${size}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y, max);
};

// 나무 마루: 4m x 4m 한 장
export const wood = () => canvas(512, 512, (g, w, h) => {
  const r = rng(3), rows = 48, ph = h / rows;
  for (let i = 0; i < rows; i++) {
    let x = -r() * 160;
    while (x < w) {
      const len = 90 + r() * 130, v = r();
      g.fillStyle = `hsl(${37 + v * 6} ${52 + r() * 14}% ${71 + r() * 9}%)`;
      for (const o of [0, w]) g.fillRect(x - (x + len > w && o ? w : 0), i * ph, len - 0.8, ph - 0.5);
      x += len;
    }
  }
}, { repeat: true, aniso: 16 });

// 좌석 줄: 의자 4개. 색은 나중에 곱한다
export const seats = () => canvas(256, 96, (g, w, h) => {
  g.fillStyle = '#4c4a55'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const x = i * 64 + 5, k = [1, 0.93, 0.97, 0.9][i];
    g.fillStyle = `rgb(${225 * k},${225 * k},${225 * k})`; g.beginPath(); g.roundRect(x, 8, 54, 56, [16, 16, 6, 6]); g.fill();
    g.fillStyle = `rgb(${255 * k},${255 * k},${255 * k})`; g.beginPath(); g.roundRect(x + 2, 52, 50, 24, 9); g.fill();
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 4, 50, 46, 4);
  }
}, { repeat: true });

// 돔 천장: 갈빗대 두 칸
export const dome = () => canvas(256, 512, (g, w, h) => {
  const r = rng(8), b = g.createLinearGradient(0, 0, 0, h);
  b.addColorStop(0, '#b9a48a'); b.addColorStop(0.6, '#d8c5a6'); b.addColorStop(1, '#eadcc2');
  g.fillStyle = b; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,60,30' : '255,245,225'},${r() * 0.09})`; g.fillRect(i * 32, y, 32, 16); }
  g.fillStyle = 'rgba(70,48,32,.55)'; for (const x of [0, 128]) g.fillRect(x, 0, 4, h);
  g.fillStyle = 'rgba(70,48,32,.16)'; for (const x of [42, 85, 170, 213]) g.fillRect(x, 0, 2, h);
  g.fillStyle = 'rgba(50,35,25,.55)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(64 + (i % 2) * 128, 40 + i * 54, 5, 3, 0, 0, 7); g.fill(); }
}, { repeat: true });

export function diamond(g, x, y, s, n, up) {
  g.fillStyle = '#c8283c'; g.beginPath();
  const k = up ? -1 : 1;
  g.moveTo(x - s, y - s * 0.3 * k); g.lineTo(x - s * 0.55, y - s * 0.75 * k); g.lineTo(x + s * 0.55, y - s * 0.75 * k); g.lineTo(x + s, y - s * 0.3 * k); g.lineTo(x, y + s * 0.85 * k); g.closePath(); g.fill();
  text(g, n, x, y - s * 0.14 * k, s * 0.72, '#fff');
}

// 기둥 벽화: 농구공을 움켜쥔 두 손, 시계, 휘어 내려오는 줄무늬. 가로 15m, 세로 13.5m
export const mural = (no) => canvas(1140, 1024, (g, w, h) => {
  const cx = w / 2, m = w / 15; // 1m
  g.fillStyle = '#d9d1c3'; g.fillRect(0, 0, w, h);
  const sh = g.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(60,50,70,.22)'); sh.addColorStop(0.35, 'rgba(60,50,70,0)'); sh.addColorStop(0.65, 'rgba(60,50,70,0)'); sh.addColorStop(1, 'rgba(60,50,70,.22)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
  // 바깥으로 휘는 줄
  g.lineCap = 'round'; g.lineWidth = 11;
  ['#6f9f92', '#3f7f8a', '#2d6f86', '#2b4f7a', '#263d66', '#232a4c'].forEach((c, i) => {
    for (const s of [-1, 1]) {
      const x = cx + s * (2.75 + i * 0.62) * m, y = (8.9 - i * 0.62) * m;
      g.strokeStyle = c; g.beginPath(); g.moveTo(x, -10); g.lineTo(x, y - 60); g.quadraticCurveTo(x, y, x + s * 62, y + 26); g.stroke();
    }
  });
  // 기둥 앞면
  g.fillStyle = '#efe8da'; g.fillRect(cx - 1.55 * m, 0, 3.1 * m, h);
  g.fillStyle = 'rgba(70,60,80,.1)'; g.fillRect(cx + 0.55 * m, 0, m, h);
  // 아치문
  for (const s of [-1, 1]) {
    const x = cx + s * 3.25 * m, y = 9.7 * m;
    g.fillStyle = '#26222e'; g.beginPath(); g.arc(x, y, 0.62 * m, Math.PI, 0); g.lineTo(x + 0.62 * m, h); g.lineTo(x - 0.62 * m, h); g.fill();
    g.strokeStyle = '#f2ede2'; g.lineWidth = 4;
    for (let i = 1; i < 6; i++) { const a = Math.PI + (i / 6) * Math.PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.6 * m, y + Math.sin(a) * 0.6 * m); g.stroke(); }
    g.beginPath(); g.moveTo(x - 0.62 * m, y); g.lineTo(x + 0.62 * m, y); g.stroke();
    g.fillStyle = '#38e0a8'; g.fillRect(x - 13, y - 0.98 * m, 26, 17);
  }
  // 농구공
  const by = 6.55 * m, rx = 2.3 * m, ry = 3.0 * m;
  g.save(); g.beginPath(); g.ellipse(cx, by, rx, ry, 0, 0, 7); g.clip();
  g.fillStyle = '#ee8a2c'; g.fillRect(cx - rx, by - ry, rx * 2, ry * 2);
  g.fillStyle = '#d9701c'; g.fillRect(cx - rx, by - ry, rx - 1.55 * m, ry * 2); g.fillRect(cx + 0.55 * m, by - ry, rx, ry * 2);
  g.strokeStyle = INK; g.lineWidth = 7;
  g.beginPath(); g.moveTo(cx - 0.3 * m, by - ry); g.quadraticCurveTo(cx - 0.7 * m, by, cx + 0.6 * m, by + ry); g.stroke();
  g.beginPath(); g.moveTo(cx - rx, by + 0.3 * m); g.quadraticCurveTo(cx, by - 0.5 * m, cx + rx, by - 0.6 * m); g.stroke();
  g.beginPath(); g.ellipse(cx - 2.5 * m, by + 0.1 * m, 1.9 * m, 2.7 * m, 0.1, 0, 7); g.stroke();
  g.beginPath(); g.ellipse(cx + 2.4 * m, by - 0.7 * m, 1.8 * m, 2.5 * m, 0.1, 0, 7); g.stroke();
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, by, rx, ry, 0, 0, 7); g.stroke();
  // 손: 손바닥과 손가락을 굵은 선으로
  for (const s of [-1, 1]) {
    const X = (x) => cx + s * x * m, Y = (y) => by + y * m;
    g.fillStyle = g.strokeStyle = INK;
    g.beginPath(); g.moveTo(X(2.05), Y(3.3)); g.quadraticCurveTo(X(1.75), Y(1.9), X(1.95), Y(0.4)); g.quadraticCurveTo(X(2.2), Y(-0.6), X(2.75), Y(-0.1)); g.quadraticCurveTo(X(3.0), Y(1.4), X(2.7), Y(2.3)); g.lineTo(X(2.6), Y(3.6)); g.closePath(); g.fill();
    const fin = (pts, lw) => { g.lineWidth = lw * m; g.beginPath(); g.moveTo(X(pts[0]), Y(pts[1])); g.quadraticCurveTo(X(pts[2]), Y(pts[3]), X(pts[4]), Y(pts[5])); g.stroke(); };
    fin([2.2, 0.2, 1.9, -1.4, 2.15, -3.05], 0.36);
    fin([2.4, 0.1, 2.35, -1.3, 2.62, -2.65], 0.36);
    fin([2.6, 0.2, 2.75, -0.9, 3.08, -1.9], 0.33);
    fin([2.05, 0.7, 1.5, 0.0, 1.02, -0.55], 0.36);
    fin([2.0, 1.5, 1.4, 1.5, 0.95, 1.25], 0.38);
  }
  // 시계
  const cy = 2.15 * m, cr = 0.95 * m;
  g.fillStyle = '#2b4a8c'; g.beginPath(); g.arc(cx, cy, cr, 0, 7); g.fill();
  g.fillStyle = '#f7f5ef'; g.beginPath(); g.arc(cx, cy, cr * 0.62, 0, 7); g.fill();
  g.strokeStyle = '#f7f5ef'; g.lineWidth = 5;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * cr * 0.7, cy + Math.sin(a) * cr * 0.7); g.lineTo(cx + Math.cos(a) * cr * 0.9, cy + Math.sin(a) * cr * 0.9); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(cx + cr * 0.32, cy - cr * 0.25); g.lineTo(cx, cy); g.lineTo(cx - cr * 0.05, cy + cr * 0.5); g.stroke();
  for (const s of [-1, 1]) diamond(g, cx + s * 1.95 * m, 10.3 * m, 0.42 * m, no);
  diamond(g, cx, 12.3 * m, 0.52 * m, no);
});

// 2층 앞 난간의 흰 띠: 구역 번호
export const band = () => canvas(4096, 64, (g, w, h) => {
  g.fillStyle = '#efe6d8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c42a3f'; g.fillRect(0, 0, w, 15);
  const s = w / 18;
  for (let i = 0; i < 18; i++) {
    const n = i || 18, x = (1 - i / 18) * w; // 번호는 왼쪽(북쪽)으로 돌수록 커진다
    for (const o of [0, w]) { diamond(g, x + o - 24, 40, 21, 200 + n); diamond(g, x + o + 24, 40, 21, 300 + n, true); }
  }
}, { repeat: true });

export const LED = ['달려라 조수현', '넘어지지 마세요!', '끝까지 달립니다!', '조수현 화이팅!', '한 바퀴 더!'];
export const led = (color, back, msgs = LED) => canvas(2048, 128, (g, w, h) => {
  g.fillStyle = back; g.fillRect(0, 0, w, h);
  const n = 4;
  for (let i = 0; i < n; i++) text(g, msgs[i % msgs.length], (i + 0.5) * (w / n), 70, 78, i % 2 ? '#fff' : color, w / n - 24);
}, { repeat: true });

export const banner = (s, back, color, w = 1024, h = 160) => canvas(w, h, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18);
  text(g, s, w / 2, h * 0.55, h * 0.66, color, w - 50);
});
