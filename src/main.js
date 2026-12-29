import * as THREE from 'three';
import './style.css';
import { Sim, STEP, FALL } from './sim.js';
import { Bot } from './bot.js';
import { Runner } from './runner.js';
import { loadFriend, LOOK, HAIRS, TOPS, HAIR_COLORS, TOP_COLORS } from './friend.js';
import { at, LAP } from './track.js';
import { World } from './world.js';
import { Sound } from './audio.js';
import { T, isKo } from './text.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('wobble.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('wobble.' + k, JSON.stringify(v)); } catch {} },
};
const qs = new URLSearchParams(location.search);
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

// 하루 동안은 모두가 같은 길을 달린다. 도전장 링크로 들어오면 친구가 달린 길을 달린다.
const linkDay = /^\d{8}$/.test(qs.get('d') || '') ? +qs.get('d') : 0;
const tenth = (v) => Math.floor(v * 10 + 1e-6) / 10; // 기록은 10cm 단위로 센다
const fmt = (v) => tenth(v).toFixed(1);
const rival = linkDay ? Math.min(9999, Math.max(0, tenth(parseFloat(qs.get('m')) || 0))) : 0;
const seed = linkDay || today();

const sound = new Sound();
let best = store.get('hard', 0), runs = store.get('runs', 0);
let state = 'load';
const setState = (s) => { state = s; document.body.dataset.state = s; };

// ── 글자 채우기 ─────────────────────────────────────────────
document.documentElement.lang = isKo ? 'ko' : 'en';
document.title = T.doc;
const touch = matchMedia('(pointer: coarse)').matches;
document.querySelector('h1').innerHTML = T.name.map((l) => `<em>${l.map((c) => `<span>${c}</span>`).join('')}</em>`).join(' ');
$('sub').textContent = T.sub;
$('go').children[0].textContent = T.go;
$('go').children[1].textContent = touch ? T.howTouch : T.howKeys;
$('again').textContent = T.again;
$('share').textContent = T.share;
$('pause').textContent = T.pause;
$('mute').setAttribute('aria-label', T.mute);
$('loading').textContent = T.loading;
$('mute').classList.toggle('off', !sound.on);
if (rival) { $('rival').textContent = T.rival(fmt(rival)); $('rival').classList.add('on'); }

const arc = (a, b) => {
  const p = (t) => `${(80 + 62 * Math.sin(t)).toFixed(1)} ${(80 - 62 * Math.cos(t)).toFixed(1)}`;
  return `M${p(a)}A62 62 0 0 1 ${p(b)}`;
};
const GA = Math.PI / 2 / FALL; // 계기판은 넘어지는 각도에서 바닥에 닿는다
document.querySelector('#gauge .ok').setAttribute('d', arc(-0.6 * FALL * GA, 0.6 * FALL * GA));
$('hotL').setAttribute('d', arc(-FALL * GA, -0.6 * FALL * GA));
$('hotR').setAttribute('d', arc(0.6 * FALL * GA, FALL * GA));

// ── 화면 준비 ───────────────────────────────────────────────
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('ui').innerHTML = `<p style="padding:40vh 24px 0;text-align:center;font-size:20px">${T.noGl}</p>`;
  throw e;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(60, 1, 0.25, 260);
let ratio = Math.min(2, window.devicePixelRatio || 1), fovBase = 60, titleFov = 50, titleY = 1;
const TITLE_R = 3.5, RUN_R = 4.25; // 카메라가 떨어진 거리
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  // 세로 화면에서도 기울어진 몸이 잘리지 않게 가로 시야를 지킨다
  fovBase = Math.max(50, Math.min(80, (2 * Math.atan(Math.tan(0.35) / cam.aspect) * 180) / Math.PI));
  // 첫 화면: 세로에서는 제목과 아래 글 사이 빈자리에, 가로에서는 화면 높이에 온몸(신발부터 머리까지 1.85m)이 꽉 차게 맞춘다
  const wide = cam.aspect > 1, top = wide ? 0.13 : $('title').getBoundingClientRect().bottom / h + 0.012, end = wide ? 0.93 : $('go').getBoundingClientRect().top / h - 0.012;
  const see = Math.max(1.85 / Math.max(0.2, end - top), 1.75 / cam.aspect); // 화면에 들어오는 높이(m). 벌린 팔도 가로로 다 들어오게 한다
  titleFov = (2 * Math.atan(see / 2 / TITLE_R) * 180) / Math.PI; titleY = 0.9 + ((top + end) / 2 - 0.5) * see;
}
addEventListener('resize', resize);

try { await Promise.race([document.fonts.load('40px Jua', '0m최'), new Promise((r) => setTimeout(r, 1500))]); } catch {}
const world = new World(scene);
let friend;
try { friend = await loadFriend('./', __MODEL__); } catch (e) { $('loading').textContent = T.loadFail; addEventListener('pointerdown', () => location.reload()); throw e; }
const runner = new Runner(friend, { name: isKo ? '조수현' : 'SUHYEON', look: store.get('look', {}) });
scene.add(runner.root);
// 옆 반 선수들: 다가가면 어깨로 민다
const rivals = [['#2f62d8', 2], ['#d32f50', 0], ['#e8b71c', 1]].map(([topHex, hair]) => { const r = new Runner(friend, { far: true, look: { top: 1, topHex, hair, glasses: 0 } }); r.root.visible = false; world.arena.add(r.root); return r; });
resize();

// ── 한 판의 상태 ────────────────────────────────────────────
let sim, bot, acc = 0, fallT = 0, camS = 0, fallS = 0, sideX = 0, shake = 0, swoop = 0, thudAt = 0;
let dressK = 0, cheer = 0, scoreT = 0, camLag = 0, headPrev = null;
let saveT = 0, mood = 'calm', record = false;
let passedBest = false, passedRival = false, warnE = null, last = null;
const camPos = new THREE.Vector3(1.5, 1.35, -3.9), camLook = new THREE.Vector3(0, 1.1, 0);
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), aO = {};
const ahead = (s) => { at(s, 0, aO); return { x: aO.x, y: 0, z: aO.z }; };

// 옆 반 선수는 앞에서 천천히 달리다가, 따라잡히면 나란히 붙어 민다
function placeRivals(dt) {
  let n = 0;
  if (state === 'run') for (const e of sim.course.events) {
    if (e.type !== 'shove' || n > 2 || e.s > sim.dist + 55 || e.e < sim.dist - 14) continue;
    const r = rivals[(e.id + n) % 3], s = sim.dist;
    if (r.used === frameNo) continue;
    r.used = frameNo; n++;
    const in_ = s >= e.s && s <= e.e;
    const pos = s < e.s ? e.s + (s - e.s) * 0.55 : in_ ? s : e.e + (s - e.e) * 0.45;
    const gap = Math.min(1, Math.abs(s < e.s ? s - e.s : s > e.e ? s - e.e : 0) / 5);
    const lat = in_ || gap < 1 ? sideX - e.dir * (0.68 + gap * 0.65) : -e.dir * 1.33;
    const lean = e.dir * (in_ ? 0.17 : 0.02) + (in_ ? Math.min(0, sim.th * e.dir) * e.dir * 0.8 : 0); // 이쪽으로 기울면 함께 밀려난다
    r.root.visible = true;
    r.speed = in_ ? sim.speed : sim.speed * 0.6;
    r.phase = (r.phase || e.id) + ((r.speed * dt) / (1.5 + 0.2 * r.speed)) * Math.PI * 2;
    world.put(r.root, pos, lat);
    r.pose({ phase: r.phase, th: lean + Math.sin(r.phase) * 0.04, ph: Math.sin(r.phase + 1) * 0.12 + (in_ ? e.dir * 0.2 : 0), speed: r.speed, dt });
  }
  for (const r of rivals) if (r.used !== frameNo) r.root.visible = false;
  frameNo++;
}
let frameNo = 1;

function attract() {
  sim = new Sim(1, 7, { calm: true });
  sim.speed = 3.6; sim.dist = 14; bot = null;
  setState('title');
}

// 첫 화면에서는 넘어지지 않고 계속 흐느적거린다
function wave() {
  const t = sim.t, k = state === 'dress' ? 0.35 : 1; // 꾸밀 때는 살살 흔들려서 옷이 잘 보인다
  sim.th = k * (0.2 * Math.sin(t * 1.7) + 0.1 * Math.sin(t * 2.9 + 1)); sim.ph = k * (0.36 * Math.sin(t * 2.3 + 0.8) + 0.2 * Math.sin(t * 3.7));
  sim.om = sim.pv = 0; sim.fallen = false;
}

function start() {
  sim = new Sim(seed);
  bot = qs.has('bot') ? new Bot({ delay: 0.2, noise: 0.04, gain: [0.9, 0.24, 0.28], dead: 0.05, hold: 0.06 }) : null;
  acc = 0; shake = 0; passedBest = passedRival = false; warnE = null; camS = 0;
  world.setGate('best', best >= 5 ? best : 0, T.gateBest(fmt(best)));
  world.setGate('rival', rival, T.gateRival(fmt(rival)));
  saveT = 0; mood = 'calm';
  lapLine();
  $('warn').className = ''; $('hint').className = '';
  held.length = 0;
  setState('run');
  sound.start();
}

function lapLine() { $('best').textContent = T.lap(sim.lap + 1) + (best ? `, ${T.best(fmt(best))}` : ''); }

function fromTitle() { swoop = 1; start(); }

const short = (v) => Math.max(0.1, v).toFixed(1);
function finish() {
  const m = tenth(sim.dist), old = best;
  runs++; store.set('runs', runs);
  const isNew = m > old;
  if (isNew) { best = m; store.set('hard', best); }
  last = m; record = isNew && m > 0;
  $('rTop').textContent = rival && m > rival ? T.rWin : isNew ? T.rNew : T.rEnd;
  $('rDist').children[0].textContent = fmt(m);
  $('rSub').textContent = rival && m <= rival ? T.toRival(short(rival - m)) : isNew ? (old ? T.overBest(short(m - old)) : T.first) : T.toBest(short(old - m));
}

// ── 꾸미기 ──────────────────────────────────────────────────
let look = { ...LOOK, ...store.get('look', {}) }, focus = 0, spin = 0, spinTo = 0, drag = null;
const chip = (box, names, key, colors) => names.forEach((n, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.k = key; b.dataset.i = i;
  if (colors) { b.setAttribute('aria-label', n); b.style.background = colors[i] || ''; } else b.textContent = n;
  b.onclick = () => { focus = key.startsWith('hair') ? 1 : 0; choose({ [key]: i }); };
  $(box).append(b);
});
chip('cHair', T.hairs, 'hair'); chip('cHairColor', T.hairColors, 'hairColor', HAIR_COLORS);
chip('cTop', T.tops, 'top'); chip('cTopColor', T.topColors, 'topColor', TOP_COLORS);
[T.hair, T.top].forEach((t, i) => ($('closet').querySelectorAll('.row > b')[i].textContent = t));
$('any').textContent = T.any; $('done').textContent = T.done; $('dress').lastElementChild.textContent = T.dress;
function choose(o) {
  look = { ...look, ...o }; store.set('look', look); runner.f.wear(look);
  for (const b of $('closet').querySelectorAll('[data-k]')) { const on = look[b.dataset.k] === +b.dataset.i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  $('cHairColor').firstChild.style.background = '#2a211e'; $('cTopColor').firstChild.style.background = look.top ? '#93919a' : '#1f1f24'; // 첫 칸은 모델 본래의 색
}
choose({});
$('dress').onclick = () => { sound.unlock(); if (state !== 'title') attract(); focus = 0; spin = spinTo = 0; setState('dress'); };
$('any').onclick = () => { const r = (n) => Math.floor(Math.random() * n); focus = 0; choose({ hair: r(T.hairs.length), hairColor: r(HAIR_COLORS.length), top: r(T.tops.length), topColor: r(TOP_COLORS.length) }); spinTo += Math.PI * 2; };
$('done').onclick = () => { sound.unlock(); setState('title'); };

// ── 조작 ────────────────────────────────────────────────────
const held = []; // 나중에 누른 쪽이 이긴다
const input = () => (held.length ? held[held.length - 1].side : 0);
const press = (id, side) => { release(id); held.push({ id, side }); };
const release = (id) => { const i = held.findIndex((h) => h.id === id); if (i >= 0) held.splice(i, 1); };
let shownAt = 0;

function tap() {
  sound.unlock();
  if (state === 'title') { fromTitle(); return true; }
  if (state === 'result' && performance.now() - shownAt > 250) { start(); return true; }
  if (state === 'pause') { held.length = 0; setState('run'); return true; }
  return false;
}
addEventListener('pointerdown', (e) => {
  if (e.target.closest?.('button')) { sound.unlock(); return; }
  if (state === 'dress') { if (!e.target.closest?.('#closet')) drag = { id: e.pointerId, x: e.clientX, from: spinTo }; return; }
  e.preventDefault();
  if (tap()) return;
  if (state === 'run') press('p' + e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
}, { passive: false });
addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) spinTo = drag.from + (drag.x - e.clientX) * 0.012; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { drag = null; release('p' + e.pointerId); sound.ac && sound.unlock(); });
addEventListener('touchstart', (e) => { if (!e.target.closest?.('button')) e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', (e) => e.preventDefault());
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const side = KEYS[e.code];
  if (state === 'run') { if (side) { press(e.code, side); e.preventDefault(); } return; }
  if (state === 'dress') { if (e.code === 'Escape') setState('title'); return; }
  if (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return;
  if (side || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); tap(); }
});
addEventListener('keyup', (e) => release(e.code));
addEventListener('blur', () => { held.length = 0; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { held.length = 0; if (state === 'run') setState('pause'); sound.ac?.suspend(); } else if (sound.ac) sound.ac.resume();
});
$('again').onclick = () => { sound.unlock(); if (state === 'result') start(); };
$('mute').onclick = () => { sound.unlock(); $('mute').classList.toggle('off', !sound.toggle()); $('mute').blur(); };
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?d=${seed}&m=${fmt(last)}`;
  const text = T.shareText(fmt(last));
  if (navigator.share && touch) { try { await navigator.share({ title: T.doc, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  let ok = false;
  try { await navigator.clipboard.writeText(`${text}\n${url}`); ok = true; } catch {
    const a = document.createElement('textarea'); a.value = `${text}\n${url}`; document.body.append(a); a.select();
    try { ok = document.execCommand('copy'); } catch {}
    a.remove();
  }
  if (ok) { $('share').textContent = T.copied; setTimeout(() => ($('share').textContent = T.share), 1800); }
};

// ── 화면 표시 ───────────────────────────────────────────────
const distEl = $('dist').children[0];
function pop(text) { const p = $('pop'); p.textContent = text; p.className = ''; void p.offsetWidth; p.className = 'on'; }
const buzz = (n) => { try { navigator.vibrate?.(n); } catch {} };

function happen(o) {
  if (state !== 'run') return;
  if (o.k === 'step') { sound.step(o.side); if (Math.abs(sim.th) > 0.3 && Math.random() < 0.6) sound.squeak(); }
  else if (o.k === 'warn') {
    if (o.e.type === 'curve' && o.e.n > 3) return; // 모퉁이는 첫 바퀴에만 알려 준다
    warnE = o.e;
    const w = $('warn');
    w.lastElementChild.textContent = T[o.e.type][o.e.dir > 0 ? 1 : 0];
    w.className = 'on' + (o.e.dir < 0 ? ' l' : '');
  } else if (o.k === 'bump') { sound.bump(); shake = 0.5; buzz(25); world.puff(-o.e.dir * 0.9, 0.1, sim.dist, 5, 0.8); }
  else if (o.k === 'shove') { sound.shove(); shake = 0.35; buzz(20); }
  else if (o.k === 'save') { sound.save(o.n); pop(T.save); cheer = 1; saveT = 1.1; }
  else if (o.k === 'lap') { sound.hundred(); sound.clap(); pop(T.lapDone(o.n)); cheer = 1; lapLine(); }
  else if (o.k === 'fall') {
    fallT = 0; fallS = sim.dist; thudAt = 0; shake = 0.6;
    runner.startFall({ om: sim.om, pv: sim.pv, speed: sim.speed, dir: o.dir });
    sound.fall(); buzz([40, 40, 90]);
    $('warn').className = ''; $('hint').className = '';
    finish(); setState('fall');
  }
}

function hud() {
  const m = fmt(sim.dist);
  if (distEl.textContent !== m) distEl.textContent = m;
  $('needle').setAttribute('transform', `rotate(${((Math.max(-1, Math.min(1, sim.th / FALL)) * 90)).toFixed(1)} 80 80)`);
  const i = bot ? bot.out : input();
  const soon = sim.th + sim.om * 0.5 + sim.ph * 0.35; // 곧 어디로 넘어갈지
  const need = runs < 6 && sim.dist < 40 && Math.abs(soon) > 0.17 ? -Math.sign(soon) : 0;
  $('padL').className = 'pad' + (i < 0 ? ' on' : need < 0 ? ' need' : '');
  $('padR').className = 'pad' + (i > 0 ? ' on' : need > 0 ? ' need' : '');
  if (need) { $('hint').textContent = T.press[need > 0 ? 1 : 0]; }
  $('hint').className = need && i !== need ? 'on' : '';
  if (warnE && sim.dist > Math.max(warnE.e, warnE.s + 3)) { warnE = null; $('warn').className = ''; }
  if (rival && !passedRival && sim.dist > rival) { passedRival = true; pop(T.passRival); sound.record(); }
  if (best >= 5 && !passedBest && sim.dist > best) { passedBest = true; if (!(rival && Math.abs(rival - best) < 3)) { pop(T.passBest); sound.record(); } }
}

// ── 매 프레임 ───────────────────────────────────────────────
let prev = performance.now(), slowN = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - prev) / 1000;
  prev = now;
  tick(Math.min(0.05, Math.max(0, raw)));
  // 느린 기기에서는 해상도를 낮춰 매끄럽게 유지한다
  if (raw < 0.2 && state !== 'load') {
    frames++; if (raw > 0.024) slowN++;
    if (frames >= 90) { if (slowN > 45) { if (ratio > 1.5) ratio = 1.5; else if (world.quality !== 0) world.quality = 0; else if (ratio > 1) ratio = 1; resize(); } frames = slowN = 0; }
  }
}

function draw() { world.reflect(renderer, cam); renderer.render(scene, cam); }

function tick(dt) {
  if (state === 'pause') { draw(); return; }
  let vis = dt;
  const idle = state === 'title' || state === 'dress';
  if (state === 'run' || idle) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      sim.step(STEP, bot ? bot.step(STEP, sim) : input());
      if (idle) wave(); else if (sim.fallen) break;
    }
    if (idle && sim.dist > 14 + LAP) sim.dist -= LAP;
    vis = dt * sim.timeScale;
    const list = sim.out.splice(0);
    for (const o of list) happen(o);
  }
  const falling = state === 'fall' || state === 'result';
  let wind = 0;
  if (!falling) {
    sideX += (sim.th * 0.85 - sideX) * Math.min(1, dt * 3);
    camS = sim.dist;
    wind = sim.windNow;
    runner.root.position.set(sideX, 0, 0);
    runner.pose({ phase: sim.phase, th: sim.th, ph: sim.ph, speed: sim.speed, dt: vis });
    if (state === 'run') hud();
  } else {
    fallT += dt;
    const slow = fallT < 0.45 ? 0.4 : 1;
    const thud = fallT < 1.4 ? runner.stepFall(dt * slow) : (runner.sit(fallT - 1.4, record), 0);
    camS = fallS + Math.max(0, -runner.p.P.z);
    runner.root.position.set(sideX, 0, camS - fallS);
    if (thud > 1.5 && fallT - thudAt > 0.14) {
      thudAt = fallT; sound.thud(thud); shake = Math.min(1, thud * 0.16); buzz(30);
      world.puff(sideX + runner.p.P.x, 0.12, camS, 12, 1.5);
    }
    if (state === 'fall' && fallT > 1.05) { setState('result'); shownAt = performance.now(); if (last === best && last > 0) sound.record(); }
  }
  const d = state === 'run' ? sim.danger : 0;
  // 표정: 달릴 때는 무표정, 기우뚱하면 놀라고, 버텨 내면 활짝 웃고, 넘어지면 운다(새 기록이면 넘어져도 웃는다)
  saveT = Math.max(0, saveT - dt);
  if (idle) mood = Math.sin(performance.now() / 1900) > 0.1 ? 'joy' : 'calm';
  else if (state === 'result') mood = record ? 'joy' : 'cry';
  else if (state === 'fall') mood = thudAt ? 'cry' : 'panic';
  else mood = d > 0.45 || (mood === 'panic' && d > 0.28) ? 'panic' : saveT > 0 ? 'joy' : 'calm';
  runner.mood(mood, dt);
  cheer = Math.max(0, cheer - dt * 0.7);
  const excite = Math.max(cheer, d > 0.45 ? (d - 0.45) * 1.8 : 0, state === 'fall' ? 0.6 : 0);
  sound.live(d, state === 'run' ? wind : 0, excite, idle ? 0.03 : 0.05 + Math.min(0.05, sim.dist / 4000));
  $('edge').style.opacity = Math.max(0, (d - 0.5) * 1.7).toFixed(2);

  world.demo = idle;
  const moving = falling ? Math.max(0, (camS - (tick.s ?? camS)) / Math.max(dt, 1e-3)) : sim.speed;
  tick.s = camS;
  const slide = falling ? camS - fallS : 0;
  world.update(camS - slide, slide, vis, sim.course.events, wind, Math.min(moving, 20), excite);
  if (!falling) placeRivals(vis);
  if ((scoreT += dt) > 0.2) { scoreT = 0; world.setScore(Math.floor(idle ? best : sim.dist), idle ? 1 : sim.lap + 1); }

  // 카메라
  shake = Math.max(0, shake - dt * 2.4);
  if (state === 'title') {
    // 고른 머리와 옷이 잘 보이게 앞쪽에서만 천천히 오간다
    const a = Math.sin(performance.now() / 4200) * 0.34 + 0.2;
    vA.set(sideX * 0.6 + Math.sin(a) * TITLE_R, 1.3, -Math.cos(a) * TITLE_R); vB.set(sideX * 0.6, titleY, 0);
  } else if (state === 'dress') {
    // 앞에서 보고, 옆으로 끌면 돌아간다. 머리를 고를 때는 얼굴 가까이 간다
    spin += (spinTo - spin) * Math.min(1, dt * 9);
    const near = focus ? 1.75 : cam.aspect > 1 ? 4.0 : 4.7, y = focus ? 1.62 : 0.98, x = focus ? runner.p.H.x + sideX : sideX;
    vA.set(x + Math.sin(spin + 0.18) * near, y + (focus ? 0.02 : 0.3), -Math.cos(spin + 0.18) * near); vB.set(x, y, 0);
  } else if (falling) {
    const p = runner.p.P;
    const k = Math.min(1, Math.max(0, fallT - 1.3) * 2);
    vA.set(sideX + p.x * (0.7 + 0.3 * k), 2.7 - 1.3 * k, 4.1 - 1.15 * k); vB.set(sideX + p.x, 0.95 - (cam.aspect > 1 ? 0.1 : 0.32) * k, -0.4 * (1 - k)); // 가로 화면에서는 글 아래로 조금 내려 앉힌다
  } else {
    vA.set(sideX * 0.8 + sim.th * 0.3, 2.25, RUN_R); vB.set(sideX * 0.85 + sim.th * 0.45, 1.0, -3.2);
  }
  if (swoop > 0) {
    // 앞모습에서 뒷모습으로 돌아 들어간다
    swoop = Math.max(0, swoop - dt / 0.75);
    const k = 1 - swoop, e = k * k * (3 - 2 * k);
    const a = Math.PI * (1 - e) + 0.001, r = TITLE_R + (RUN_R - TITLE_R) * e;
    vA.set(Math.sin(a) * r + sideX * 0.8 * e, 1.3 + 0.95 * e, Math.cos(a) * r);
    vB.set(sideX * 0.85 * e, 1.0, -3.2 * e * e);
    camPos.lerp(vA, 0.5); camLook.lerp(vB, 0.5);
  } else {
    const q = 1 - Math.exp(-dt * (falling ? 4.5 : 9));
    camPos.lerp(vA, q); camLook.lerp(vB, q);
  }
  cam.position.copy(camPos);
  // 모퉁이에서는 카메라가 조금 늦게 따라 돈다
  const turn = headPrev === null || falling ? 0 : Math.atan2(Math.sin(world.heading - headPrev), Math.cos(world.heading - headPrev));
  headPrev = world.heading;
  camLag = Math.abs(turn) > 0.3 ? 0 : (camLag + turn) * Math.exp(-dt * 5);
  const cl = Math.cos(-camLag), sl = Math.sin(-camLag);
  if (state === 'run' && !swoop) { const { x, z } = cam.position; cam.position.x = x * cl + z * sl; cam.position.z = -x * sl + z * cl; }
  if (shake > 0) { const j = shake * shake * 0.16; cam.position.x += (Math.random() - 0.5) * j; cam.position.y += (Math.random() - 0.5) * j; }
  cam.up.set(state === 'run' ? Math.sin(sim.th * 0.16) : 0, 1, 0);
  vB.copy(camLook);
  if (state === 'run') { const p = world.arena.localToWorld(vC.set(0, 0, 0).copy(ahead(sim.dist + 7))); vB.x += p.x * 0.3 * (1 - swoop); }
  cam.lookAt(vB);
  const f = state === 'title' ? titleFov : fovBase + (state === 'run' ? (sim.speed - 3.3) * 1.2 : state === 'dress' ? 50 - fovBase - 8 : 0);
  cam.fov += (f - cam.fov) * Math.min(1, dt * 4);
  // 가로 화면의 첫 장면은 왼쪽에 글, 오른쪽에 캐릭터를 둔다
  const side = cam.aspect > 1 ? (state === 'title' ? 1 : swoop) * 0.2 : 0;
  const lift = (dressK += ((state === 'dress') - dressK) * Math.min(1, dt * 8));
  if (lift > 0.01) cam.setViewOffset(innerWidth, innerHeight, cam.aspect > 1 ? innerWidth * 0.22 * lift : 0, cam.aspect > 1 ? 0 : innerHeight * 0.215 * lift, innerWidth, innerHeight);
  else if (side > 0) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * side, 0, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset();
  cam.updateProjectionMatrix();
  draw();
}

attract();
cam.fov = titleFov;
if (qs.has('bot')) window.__game = {
  get sim() { return sim; }, get state() { return state; }, start: fromTitle, tick, cam, scene, world, runner, held, renderer,
  noBot() { bot = null; }, setBest(m) { best = m; }, get ratio() { return ratio; },
  stop() { frame = () => {}; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); },
  // 시험용: 그리지 않고 시간만 넘긴 뒤 마지막 한 장만 그린다
  skip(sec) { const r = renderer.render; renderer.render = () => {}; for (let i = 0; i < sec * 60 - 1; i++) tick(1 / 60); renderer.render = r; tick(1 / 60); },
};
requestAnimationFrame((t) => { prev = t; frame(t); });
