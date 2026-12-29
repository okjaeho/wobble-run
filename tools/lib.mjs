// 시험용: 화면에 창을 띄우지 않고 소리도 끈 크롬으로 완성본을 연다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
export async function open({ w = 390, h = 844, dpr = 2, touch = true, query = '?bot=1', lang = 'ko-KR', url, clean } = {}) {
  let srv;
  if (!url) {
    srv = http.createServer(async (q, r) => {
      const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      try { const b = await readFile(join('docs', p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': TYPE[extname(p) || '.html'] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
    });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${srv.address().port}/`;
  }
  const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--lang=${lang}`] });
  const page = await br.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('오류: ' + (e.stack || e.message)));
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text().slice(0, 1500)); });
  page.on('requestfailed', (q) => errs.push('못 받음: ' + q.url()));
  page.on('response', (q) => { if (q.status() >= 400) errs.push(q.status() + ' ' + q.url()); });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch });
  await page.goto(url + query, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.state === 'title', { timeout: 30000 });
  await page.addStyleTag({ content: '*{transition:none!important}' });
  return { page, errs, br, url, close: async () => { await br.close(); srv?.close(); } };
}
