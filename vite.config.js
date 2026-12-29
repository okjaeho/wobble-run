import { defineConfig } from 'vite';
// 공개 주소. 바뀌면 여기만 고친다.
const SITE = process.env.SITE || 'https://okjaeho.github.io/wobble-run/';
export default defineConfig({
  base: './',
  build: { outDir: 'docs', target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [{ name: 'site', transformIndexHtml: (h) => h.replaceAll('%SITE%', SITE) }],
});
