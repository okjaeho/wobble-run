// 화면에 쓰는 글자만 담은 Jua 글꼴(OFL) 조각을 받는다.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('src/text.js', 'utf8') + readFileSync('src/art.js', 'utf8') + readFileSync('src/world.js', 'utf8') + readFileSync('src/main.js', 'utf8') + readFileSync('index.html', 'utf8');
let ascii = ''; for (let i = 32; i < 127; i++) ascii += String.fromCharCode(i);
const text = [...new Set(ascii + src.replace(/[^가-힣]/g, ''))].sort().join(''); // 가나다순이라 원래 글은 드러나지 않는다
const css = await (await fetch('https://fonts.googleapis.com/css2?family=Jua&text=' + encodeURIComponent(text), { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36' } })).text();
const url = css.match(/url\((https:[^)]+)\)\s*format\('woff2'\)/)[1];
const b = Buffer.from(await (await fetch(url)).arrayBuffer());
writeFileSync('public/jua.woff2', b);
console.log(`글자 ${[...text].length}개, ${(b.length / 1024).toFixed(1)}KB`);
