import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
// 공개 주소. 바뀌면 여기만 고친다.
const SITE = process.env.SITE || 'https://okjaeho.github.io/wobble-run/';
// 모델이나 미리보기 그림이 바뀌면 주소 뒤의 표시도 바뀐다. 그래야 전에 들어온 사람에게도 새것이 바로 보인다.
const mark = (...f) => f.reduce((h, n) => h.update(readFileSync('public/' + n)), createHash('sha1')).digest('hex').slice(0, 8);
const MODEL = mark('friend.bin', 'base.webp', 'ward.webp', 'face_neutral.webp', 'face_joy.webp', 'face_sad.webp', 'face_rival.webp');
export default defineConfig({
  define: { __MODEL__: JSON.stringify(MODEL) },
  base: './',
  build: { outDir: 'docs', target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [{ name: 'site', transformIndexHtml: (h) => h.replaceAll('%SITE%', SITE).replace('%OG%', mark('og.png')) }],
});
