// 賽銭遠投：ゲームの流れ・入力・画面
import { World } from './world.js';
import { Audio } from './audio.js';
import { COINS, coinMultiplier } from './coins.js';
import { THROW_DISTANCES, generateCrowd, crowdColliders, generateWinds, BOX, LAUNCH } from './layout.js';
import { createWorld, rangeTable, simulateThrow, maxRange, missDistance } from './physics.js';
import { makeFortune, drawCard, shareText } from './omikuji.js';
import { jstToday, hashString, clamp } from './rng.js';
import * as THREE from '../vendor/three.module.min.js';

// 公開先（GitHub Pages のリポジトリ名を変えたらここも）
const GAME_URL = 'https://cadmium2525.github.io/saisen/';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('saisen.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('saisen.' + k, JSON.stringify(v)); } catch {} },
};

let world;
try {
  world = new World($('view'));
} catch (e) {
  $('loadingText').textContent = '3D画面を表示できませんでした。WebGL に対応したブラウザで開いてください。';
  throw e;
}
const audio = new Audio();
const tables = {};
for (const c of COINS) tables[c.id] = rangeTable(c);

const S = {
  phase: 'title',
  mode: 'daily',
  seed: 0,
  round: 0,
  used: new Set(),
  coin: null,
  aim: { x: 0, z: 0 },
  throws: [],
  score: 0,
  yen: 0,
  play: null,
  t: 0,
};
let crowdSeed = -1;
let phys = null;

// ---------- 準備 ----------
function setupCrowd(seed) {
  if (seed === crowdSeed) return;
  crowdSeed = seed;
  const people = generateCrowd(seed);
  world.setCrowd(people);
  phys = createWorld(crowdColliders(people));
}

function todayInfo() {
  const d = jstToday();
  return { ...d, label: `${d.m}月${d.d}日` };
}

function urlForShare() {
  const h = location.hostname;
  if (/github\.io$/.test(h) || h === 'localhost' || h === '127.0.0.1') return location.origin + location.pathname;
  return GAME_URL;
}

// ---------- タイトル ----------
function showTitle() {
  S.phase = 'title';
  for (const id of ['hud', 'controls', 'result', 'ritual']) $(id).hidden = true;
  $('title').hidden = false;
  $('banner').innerHTML = '';
  $('hint').textContent = '';
  world.aim.visible = false;
  world.showCoin(false);
  world.player.visible = false;
  const t = todayInfo();
  $('dailySub').textContent = `${t.label}は、みんな同じ風`;
  const best = store.get('best', null);
  const daily = store.get('daily.' + t.key, null);
  const parts = [];
  if (daily) parts.push(`今日の初詣：${daily.rank}（${daily.score}点）`);
  if (best) parts.push(`自己ベスト：${best.score}点・${best.rank}`);
  $('records').textContent = parts.join('　');
  setupCrowd(hashString('title'));
  world.wind = { x: 0.8, z: -0.3 };
  audio.loopVolume('bgm', 0.8);
  audio.loopVolume('crowd', 0.35);
}

function syncSound() {
  for (const b of document.querySelectorAll('.soundBtn')) b.textContent = audio.on ? '音 ON' : '音 OFF';
}

// ---------- ゲーム開始 ----------
function startGame(mode) {
  audio.unlock();
  audio.loop('bgm', 0.8);
  audio.loop('crowd', 0.35, 'sfx');
  audio.play('tap');
  const t = todayInfo();
  S.mode = mode;
  S.dateKey = t.key;
  S.dateLabel = t.label;
  S.seed = mode === 'daily' ? hashString('saisen' + t.key) : (Math.random() * 2 ** 31) >>> 0;
  S.winds = generateWinds(S.seed);
  S.round = 0;
  S.used = new Set();
  S.throws = [];
  S.score = 0;
  S.yen = 0;
  setupCrowd(S.seed);
  $('title').hidden = true;
  $('result').hidden = true;
  $('hud').hidden = false;
  world.player.visible = true;
  buildWallet();
  beginRound(true);
}

function beginRound(first) {
  const d = THROW_DISTANCES[S.round];
  S.phase = 'intro';
  S.aim = { x: 0, z: 0 };
  world.wind = S.winds[S.round];
  world.placePlayer(d);
  world.playerArm.rotation.x = 0.1;
  world.aim.visible = false;
  world.showCoin(false);
  updateHud();
  // 引きの絵：人混みの中のあなた → 望遠で賽銭箱へ
  const wide = { pos: new THREE.Vector3(2.5, 4.2 + d * 0.06, d + 7 + d * 0.06), look: new THREE.Vector3(0, 1.4, d - 6) };
  if (first) {
    world.setCam(wide.pos, wide.look, 55, 3);
    world.snapCam();
  } else {
    world.setCam(wide.pos, wide.look, 55, 2.2);
  }
  const msg = first
    ? `<div class="banner-big">1投目</div><div class="banner-sub">賽銭箱まで ${d}m</div>`
    : `<div class="banner-big">押し戻された…</div><div class="banner-sub">${S.round + 1}投目　賽銭箱まで <b>${d}m</b>${S.round === 5 ? '（最後尾）' : ''}</div>`;
  showBanner(msg, false, 1900);
  if (!first) audio.play('push', { vol: 0.8 });
  setTimeout(() => {
    if (S.phase !== 'intro') return;
    const a = world.aimCamera(d);
    world.setCam(a.pos, a.look, a.fov, 2.4);
    S.phase = 'aim';
    $('controls').hidden = false;
    world.aim.visible = true;
    if (!S.coin || S.used.has(S.coin.id)) autoPickCoin();
    refreshWallet();
    showHint();
  }, first ? 1300 : 1700);
}

function updateHud() {
  const d = THROW_DISTANCES[S.round];
  $('roundNo').textContent = S.round + 1;
  $('distNo').textContent = d;
  $('yenNo').textContent = S.yen;
  $('scoreNo').textContent = S.score;
  const w = S.winds[S.round];
  $('windNo').textContent = w.speed.toFixed(1);
  // 画面の上＝拝殿の向き（-z）
  const ang = Math.atan2(w.x, -w.z) * 180 / Math.PI;
  $('windArrow').style.transform = `rotate(${ang}deg)`;
  $('windArrow').style.opacity = w.speed < 0.15 ? 0.25 : 1;
  const dots = $('dots');
  dots.innerHTML = THROW_DISTANCES.map((dd, i) => {
    const t = S.throws[i];
    const cls = t ? (t.outcome === 'in' ? 'in' : 'out') : i === S.round ? 'now' : '';
    return `<span class="${cls}">${t ? t.coin.yen : dd}</span>`;
  }).join('');
}

// ---------- 財布 ----------
function buildWallet() {
  $('wallet').innerHTML = COINS.map((c, i) => `<button class="coin${c.hole ? ' hole' : ''}" data-id="${c.id}" type="button" aria-label="${c.name}" style="background:radial-gradient(circle at 35% 30%, #fff8 0, transparent 40%), ${c.face}; border:2px solid ${c.edge}"><span>${c.yen}</span></button>`).join('');
  for (const b of $('wallet').querySelectorAll('.coin')) {
    b.addEventListener('click', () => selectCoin(b.dataset.id));
  }
}

function selectCoin(id) {
  if (S.phase !== 'aim' && S.phase !== 'intro') return;
  if (S.used.has(id)) return;
  S.coin = COINS.find((c) => c.id === id);
  world.setCoin(S.coin);
  audio.play('select', { rate: 0.9 + COINS.indexOf(S.coin) * 0.05 });
  refreshWallet();
}

function autoPickCoin() {
  // 届く中でいちばん安い硬貨
  const d = THROW_DISTANCES[S.round];
  const free = COINS.filter((c) => !S.used.has(c.id));
  const ok = free.filter((c) => maxRange(tables[c.id]) > d + 4);
  S.coin = (ok[0] || free[free.length - 1]);
  world.setCoin(S.coin);
}

function refreshWallet() {
  for (const b of $('wallet').querySelectorAll('.coin')) {
    const id = b.dataset.id;
    b.classList.toggle('used', S.used.has(id));
    b.classList.toggle('sel', S.coin?.id === id);
    b.disabled = S.used.has(id);
  }
  const c = S.coin;
  if (!c) return;
  const reach = Math.floor(maxRange(tables[c.id]));
  const d = THROW_DISTANCES[S.round];
  const warn = reach < d + 1 ? `<span class="warn">　この距離には届かない</span>` : '';
  $('coinInfo').innerHTML = `<b>${c.name}</b>（${c.metal}・${c.mass}g）最大 ${reach}m<br>${c.note}${warn}`;
  $('throwBtn').disabled = S.phase !== 'aim';
}

function showHint() {
  const pill = (h) => `<span class="pill">${h}</span>`;
  if (S.round === 0 && S.throws.length === 0) $('hint').innerHTML = pill('画面を<b>ドラッグ</b>して狙いの輪を動かす<br>揺れを見て<b>「投げる」</b>');
  else if (S.round === 1) $('hint').innerHTML = pill('風に流される分、<b>風上</b>をねらおう');
  else if (S.round === 5) $('hint').innerHTML = pill('最後尾。<b>最後の1枚</b>です');
  else $('hint').textContent = '';
}

// ---------- 狙い ----------
function sway(d, t) {
  // 人混みに押されて、狙いが「8の字」に揺れる。中央を通るのは 1.3 秒ごと
  const a = 0.12 + 0.022 * d;
  const w = (Math.PI * 2) / 2.6;
  return { x: a * Math.sin(w * t), z: 0.55 * a * Math.sin(2 * w * t) };
}

function aimPoint() {
  const d = THROW_DISTANCES[S.round];
  const s = sway(d, S.t);
  return { x: S.aim.x + s.x, z: S.aim.z + s.z };
}

function updateAim() {
  const d = THROW_DISTANCES[S.round];
  const p = aimPoint();
  const reach = maxRange(tables[S.coin.id]);
  const ok = Math.hypot(p.x - LAUNCH.x, p.z - d) <= reach;
  world.setAim(p.x, p.z, BOX.h + 0.02, 0.55 + d * 0.03, ok);
}

let drag = null;
$('view').addEventListener('pointerdown', (e) => {
  if (S.phase === 'flight' || S.phase === 'done') { skipAhead(); return; }
  if (S.phase !== 'aim') return;
  drag = { x: e.clientX, y: e.clientY, ax: S.aim.x, az: S.aim.z, id: e.pointerId };
  $('view').setPointerCapture?.(e.pointerId);
  $('hint').style.opacity = 0.3;
});
$('view').addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id || S.phase !== 'aim') return;
  const d = THROW_DISTANCES[S.round];
  const k = (0.006 + d * 0.00058) * (700 / Math.max(400, innerHeight));
  S.aim.x = clamp(drag.ax + (e.clientX - drag.x) * k, -14, 14);
  S.aim.z = clamp(drag.az + (e.clientY - drag.y) * k, -16, d - 4);
});
const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; $('hint').style.opacity = 1; } };
$('view').addEventListener('pointerup', endDrag);
$('view').addEventListener('pointercancel', endDrag);

addEventListener('keydown', (e) => {
  if (e.repeat && e.key === ' ') return;
  if (S.phase === 'aim') {
    const d = THROW_DISTANCES[S.round];
    const st = 0.05 + d * 0.006;
    if (e.key === 'ArrowLeft') S.aim.x -= st;
    else if (e.key === 'ArrowRight') S.aim.x += st;
    else if (e.key === 'ArrowUp') S.aim.z -= st;
    else if (e.key === 'ArrowDown') S.aim.z += st;
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doThrow(); }
    else if (/^[1-6]$/.test(e.key)) selectCoin(COINS[+e.key - 1].id);
  } else if ((S.phase === 'flight' || S.phase === 'done') && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault(); skipAhead();
  } else if (S.phase === 'ritual' && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault(); clap();
  }
});

$('throwBtn').addEventListener('click', doThrow);

// ---------- 投げる ----------
function doThrow() {
  if (S.phase !== 'aim' || !S.coin) return;
  audio.unlock();
  const d = THROW_DISTANCES[S.round];
  const target = aimPoint();
  const wind = S.winds[S.round];
  const res = simulateThrow(phys, S.coin, tables[S.coin.id], d, target, wind);
  S.phase = 'flight';
  world.aim.visible = false;
  $('controls').hidden = true;
  $('hint').textContent = '';
  audio.play('throw', { vol: 0.9 });
  // 箱に近づいたらスローにする
  let slowFrom = Infinity;
  for (const f of res.frames) {
    if (Math.abs(f[1]) < 3.4 && f[3] < 2.8 && f[3] > -1.5 && f[2] < 3.6 && f[0] > 0.3) { slowFrom = Math.max(0, f[0] - 0.04); break; }
  }
  const inEv = res.events.find((e) => e.type === 'in');
  // スローは長くても 3 秒ぶん（実時間で約 10 秒）まで。硬貨が転がり続けても画面が止まって見えないように
  const slowTo = slowFrom < Infinity ? Math.min(inEv ? inEv.t + 0.3 : res.duration + 0.2, slowFrom + 3) : -1;
  // 風のずれ（狙いの高さを通ったところ）
  let cross = null;
  for (let i = 1; i < res.frames.length; i++) {
    const a = res.frames[i - 1], b = res.frames[i];
    if (b[0] > 0.3 && a[2] >= BOX.h && b[2] < BOX.h) { cross = b; break; }
  }
  S.play = {
    res, target, d, coin: S.coin, wind,
    t: -0.28, // 腕を振る時間
    ev: 0, slowFrom, slowTo, cross,
    dir: new THREE.Vector3(target.x - LAUNCH.x, 0, target.z - d).normalize(),
    spin: 16 + Math.random() * 10,
    done: false, hold: 0,
  };
  world.resetTrail([LAUNCH.x, LAUNCH.y, d]);
  // 振りかぶった肩越し
  world.setCam(new THREE.Vector3(-0.6, 3.2, d + 3.0), new THREE.Vector3(0.2, 2.4, d - 6), 60, 12);
  world.snapCam();
}

function frameAt(frames, t) {
  if (t <= frames[0][0]) return frames[0];
  // 記録は 1/120 秒ごと
  let i = Math.min(frames.length - 2, Math.max(0, Math.floor(t * 120) - 1));
  while (i > 0 && frames[i][0] > t) i--;
  while (i < frames.length - 2 && frames[i + 1][0] < t) i++;
  const a = frames[i], b = frames[i + 1];
  const u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 1;
  return [t, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
}

const tmpV = new THREE.Vector3();
const smoothDir = new THREE.Vector3(0, 0, -1);

function updateFlight(dt) {
  const P = S.play;
  const res = P.res;
  const slow = P.t >= P.slowFrom && P.t <= P.slowTo;
  const scale = P.fast ? 3 : slow ? 0.3 : 1;
  P.t += dt * scale;
  // 腕
  const armU = clamp((P.t + 0.28) / 0.34, 0, 1);
  world.playerArm.rotation.x = armU < 0.5 ? 0.1 + armU * 2 * 2.6 : 2.7 - (armU - 0.5) * 2 * 3.6;
  if (P.t < 0) return;
  world.showCoin(true);
  const f = frameAt(res.frames, Math.min(P.t, res.duration));
  const p = [f[1], f[2], f[3]];
  const inside = P.t > (res.events.find((e) => e.type === 'in')?.t ?? Infinity);
  world.moveCoin(p, P.t, P.spin * (inside ? 0.3 : 1), inside ? 0.4 : 1);
  // できごと
  while (P.ev < res.events.length && res.events[P.ev].t <= P.t) {
    onEvent(res.events[P.ev], P);
    P.ev++;
  }
  // カメラ
  if (slow || P.closeCam) {
    if (!P.closeCam) {
      P.closeCam = true;
      const side = p[0] > 0.4 ? 1 : p[0] < -0.4 ? -1 : (S.round % 2 ? 1 : -1);
      P.side = side;
      world.setCam(new THREE.Vector3(side * 2.3 + p[0] * 0.4, 3.35, 3.3), new THREE.Vector3(p[0] * 0.5, 0.85, -0.1), 48, 10);
      world.snapCam();
    }
    const lx = clamp(p[0], -2.6, 2.6);
    world.setCam(tmpV.set(P.side * 2.3 + lx * 0.4, 3.35, 3.3).clone(), new THREE.Vector3(lx * 0.5, clamp(p[1], 0.7, 2.4) * 0.35 + 0.55, clamp(p[2], -1, 2.5) * 0.35 - 0.1), 48, 4);
  } else {
    const f2 = frameAt(res.frames, Math.min(P.t + 0.05, res.duration));
    const v = tmpV.set(f2[1] - p[0], 0, f2[3] - p[2]);
    if (v.lengthSq() > 1e-6) { v.normalize(); smoothDir.lerp(v, 1 - Math.exp(-6 * dt)).normalize(); }
    const lost = P.t > res.duration - 0.25 && res.outcome !== 'in';
    if (!lost) {
      const back = 3.2 + Math.min(4, P.d * 0.05);
      const cp = new THREE.Vector3(p[0] - smoothDir.x * back, p[1] + 1.6, p[2] - smoothDir.z * back);
      cp.y = Math.max(cp.y, 3.4);
      const look = new THREE.Vector3(p[0] + smoothDir.x * 4, p[1] - 0.6, p[2] + smoothDir.z * 4);
      world.setCam(cp, look, 60, 12);
    }
  }
  if (P.t >= res.duration && !P.done) {
    P.done = true;
    finishThrow();
  }
}

function onEvent(e, P) {
  const v = clamp(e.speed / 8, 0.15, 1);
  const pan = clamp(e.pos[0] / 4, -0.8, 0.8);
  switch (e.type) {
    case 'slat': audio.play('slat' + (e.idx % 3), { vol: v, rate: 0.92 + (e.idx % 4) * 0.05, pan }); break;
    case 'rim': case 'boxface': audio.play('rim', { vol: v, pan }); break;
    case 'head':
      audio.play('head', { vol: Math.max(0.5, v) });
      world.react(e.idx);
      bubble(e.pos, world.people[e.idx]?.guard ? '危ないですよ！' : pickOuch(e.idx));
      break;
    case 'body': audio.play('body', { vol: Math.max(0.4, v) }); world.react(e.idx); break;
    case 'ground': audio.play('ground', { vol: v, rate: 0.95 + Math.random() * 0.1, pan }); break;
    case 'wall': audio.play('wall', { vol: v, pan }); break;
    case 'rope': audio.play('rope', { vol: v, pan }); world.swingRope(e.idx, -0.8 * v); break;
    case 'bell': audio.play('bell', { vol: 1, pan }); world.swingRope(e.idx, -1.6); bubble(e.pos, 'ガラン！', true); break;
    case 'roof': case 'eave': audio.play('roof', { vol: v, pan }); break;
    case 'torii': audio.play('torii', { vol: v }); bubble(e.pos, 'コーン', true); break;
    case 'in': audio.play('coinin', { vol: 1, pan }); break;
  }
}

const OUCH = ['いてっ', 'あいたっ', 'いたっ！', 'ん？', 'なんか降ってきた', 'あたっ', '痛い！', 'こら！'];
function pickOuch(i) { return OUCH[(i * 7 + S.round) % OUCH.length]; }

function bubble(pos, text, gold) {
  const el = document.createElement('div');
  el.className = 'bubble';
  el.textContent = text;
  if (gold) el.style.background = '#ffe39a';
  const pr = world.project([pos[0], pos[1] + 0.25, pos[2]]);
  if (pr.behind) return;
  el.style.left = clamp(pr.x, 40, innerWidth - 40) + 'px';
  el.style.top = clamp(pr.y, 80, innerHeight - 40) + 'px';
  $('bubbles').appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

function scoreThrow(res, d, coin) {
  if (res.outcome !== 'in') return { points: 0, tags: [] };
  const tags = [];
  let mult = coinMultiplier(coin);
  if (coin.yen === 5) tags.push('ご縁 ×2');
  if (coin.yen === 50) tags.push('穴あき ×1.5');
  if (res.flags.clean) { mult *= 1.5; tags.push('スパッ ×1.5'); }
  let bonus = 0;
  if (res.flags.viaBell) { bonus += 300; tags.push('鈴 +300'); }
  if (res.flags.viaHead) { bonus += 150; tags.push('人の縁 +150'); }
  if (res.flags.viaWall && !res.flags.viaBell) { bonus += 100; tags.push('跳ね返り +100'); }
  return { points: Math.round(d * 10 * mult + bonus), tags };
}

function describeMiss(res, P) {
  const o = res.outcome;
  const f = res.flags;
  if (o === 'roof') return '屋根に乗った…';
  // 見出しは 1 行に収まるよう 8 文字まで（幅 320px の画面で 1 行）
  if (o === 'rim') return res.perch === 'slat' ? '桟に引っかかった' : '箱の縁に乗った…';
  if (o === 'perch') return { bell: '鈴の上に乗った', head: '人の頭に乗った', body: '人の肩に乗った', torii: '鳥居の上に乗った' }[res.perch] || '引っかかった…';
  if (o === 'behind') return '賽銭箱の裏に落ちた';
  if (f.torii) return '鳥居に当たった';
  if (o === 'crowd') {
    if (f.head) return 'いてっ…　人混みに消えた';
    const md = missDistance(res.frames);
    if (md < 1.5) return '惜しい！　人混みに落ちた';
    return '人混みに落ちた';
  }
  const L = res.landing;
  if (Math.abs(L[0]) > BOX.w / 2 + 0.3 && L[2] < 4.5) return '横にそれた';
  if (L[2] > BOX.d / 2) return '手前に落ちた';
  return '石畳に落ちた';
}

function finishThrow() {
  const P = S.play;
  const res = P.res;
  const sc = scoreThrow(res, P.d, P.coin);
  S.score += sc.points;
  if (res.outcome === 'in') S.yen += P.coin.yen;
  S.used.add(P.coin.id);
  S.throws.push({ coin: P.coin, d: P.d, outcome: res.outcome, points: sc.points, flags: res.flags, wind: P.wind, events: res.events.length });
  let html;
  const good = res.outcome === 'in';
  if (good) {
    audio.play(res.flags.clean ? 'clean' : 'success', { vol: 0.85, delay: 0.1 });
    let big = 'カラン…入った！';
    if (res.flags.clean) big = 'スパッ！';
    else if (res.flags.viaBell) big = '鈴が鳴った！';
    else if (res.flags.viaHead) big = '頭で跳ねて…入った！';
    else if (res.flags.viaWall) big = '跳ね返って入った！';
    html = `<div class="banner-big">${big}</div><div class="banner-pts">+${sc.points}点</div>` + (sc.tags.length ? `<div class="banner-tags">${sc.tags.map((t) => `<span>${t}</span>`).join('')}</div>` : '');
  } else {
    audio.play('miss', { vol: 0.7, delay: 0.05 });
    html = `<div class="banner-big">${describeMiss(res, P)}</div>`;
    if (res.flags.bell) html += '<div class="banner-sub">鈴は鳴った</div>';
  }
  // 風でどれだけ流されたか
  if (P.cross && P.wind.speed > 0.3) {
    const dx = P.cross[1] - P.target.x, dz = P.cross[3] - P.target.z;
    const parts = [];
    if (Math.abs(dx) > 0.25) parts.push(`${dx > 0 ? '右' : '左'}へ${Math.abs(dx).toFixed(1)}m`);
    if (Math.abs(dz) > 0.25) parts.push(`${dz < 0 ? '奥' : '手前'}へ${Math.abs(dz).toFixed(1)}m`);
    if (parts.length) html += `<div class="banner-sub">風で${parts.join('・')}流された</div>`;
  }
  showBanner(html, good, 2600);
  updateHud();
  S.phase = 'done';
  P.next = setTimeout(nextStep, 2700);
}

function skipAhead() {
  const P = S.play;
  if (!P) return;
  if (S.phase === 'flight') {
    // 飛んでいる間のタップは早送り。まず箱の手前まで飛ばし、スロー中にもう一度タップすると 3 倍速
    if (P.t < P.slowFrom - 0.3) P.t = P.slowFrom - 0.3;
    else P.fast = true;
    return;
  }
  if (S.phase === 'done') {
    clearTimeout(P.next);
    nextStep();
  }
}

function nextStep() {
  if (S.phase !== 'done') return;
  $('banner').innerHTML = '';
  S.round++;
  if (S.round < THROW_DISTANCES.length) beginRound(false);
  else startRitual();
}

let bannerTimer = 0;
function showBanner(html, good, ms) {
  clearTimeout(bannerTimer);
  $('banner').innerHTML = `<div class="banner-in${good ? ' good' : ''}">${html}</div>`;
  bannerTimer = setTimeout(() => { $('banner').innerHTML = ''; }, ms);
}

// ---------- 二拍手 ----------
let claps = 0, ritualTimer = 0;
function startRitual() {
  S.phase = 'ritual';
  $('hud').hidden = true;
  world.player.visible = false;
  world.showCoin(false);
  world.setCam(new THREE.Vector3(0, 2.3, 4.2), new THREE.Vector3(0, 2.7, -1), 56, 1.4);
  claps = 0;
  $('clap1').className = ''; $('clap2').className = '';
  $('ritualStep').textContent = '二拍手';
  $('ritualHint').textContent = '画面を2回たたいて、柏手を打とう';
  $('ritual').hidden = false;
  audio.loopVolume('bgm', 0.25, 0.8);
  clearTimeout(ritualTimer);
  ritualTimer = setTimeout(() => { while (claps < 2) clap(); }, 6000);
}

function clap() {
  if (S.phase !== 'ritual' || claps >= 2) return;
  claps++;
  audio.play('clap', { vol: 1, rate: claps === 1 ? 1 : 0.97 });
  $('clap' + claps).className = 'on';
  const f = document.createElement('div'); f.className = 'flash'; document.body.appendChild(f); setTimeout(() => f.remove(), 400);
  if (claps === 2) {
    clearTimeout(ritualTimer);
    setTimeout(() => {
      $('ritualStep').textContent = '一礼';
      $('ritualHint').textContent = '';
      world.setCam(new THREE.Vector3(0, 1.7, 3.6), new THREE.Vector3(0, 0.8, -1), 56, 1.6);
    }, 500);
    setTimeout(startOmikuji, 1700);
  }
}
$('ritual').addEventListener('pointerdown', clap);

// ---------- おみくじ ----------
function startOmikuji() {
  S.phase = 'omikuji';
  $('ritual').hidden = true;
  $('result').hidden = false;
  $('cardWrap').hidden = true;
  $('shareMore').hidden = true;
  const box = $('kujiBox');
  box.hidden = false;
  box.classList.remove('shake');
  $('kujiStick').classList.remove('out');
  void box.offsetWidth;
  box.classList.add('shake');
  audio.play('shake', { vol: 1 });
  const stats = collectStats();
  const fortune = makeFortune(stats);
  setTimeout(() => { $('kujiStick').classList.add('out'); audio.play('tap', { rate: 0.7 }); }, 1250);
  setTimeout(() => {
    box.hidden = true;
    showCard(fortune, stats);
  }, 2100);
}

function collectStats() {
  const T = S.throws;
  const ins = T.filter((t) => t.outcome === 'in');
  return {
    mode: S.mode, dateKey: S.dateKey,
    throws: T,
    score: S.score,
    inCount: ins.length,
    yenIn: S.yen,
    heads: T.reduce((a, t) => a + (t.flags.headIdx?.length ? 1 : 0) * t.flags.headIdx.length, 0),
    bell: T.filter((t) => t.flags.bell).length,
    roof: T.filter((t) => t.outcome === 'roof').length,
    cleanCount: ins.filter((t) => t.flags.clean).length,
    bestDist: ins.reduce((a, t) => Math.max(a, t.d), 0),
  };
}

let cardCanvas = null, cardText = '', cardBlobUrl = '';
function showCard(fortune, stats) {
  const meta = {
    mode: S.mode,
    dateLabel: S.dateLabel,
    subtitle: '最後尾から、ご縁を投げ入れろ。',
    modeLabel: S.mode === 'daily' ? `今日の初詣 ${S.dateLabel}` : '自由に参拝',
    url: urlForShare().replace(/^https?:\/\//, '').replace(/\/$/, ''),
  };
  cardCanvas = drawCard(cardCanvas || document.createElement('canvas'), fortune, stats, meta);
  const url = cardCanvas.toDataURL('image/png');
  $('cardImg').src = url;
  $('saveLink').href = url;
  cardText = shareText(fortune, stats, meta);
  const full = cardText + '\n' + urlForShare();
  $('xLink').href = 'https://x.com/intent/post?text=' + encodeURIComponent(full);
  $('lineLink').href = 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(urlForShare()) + '&text=' + encodeURIComponent(cardText);
  $('cardWrap').hidden = false;
  audio.play('reveal', { vol: 1 });
  if (fortune.rankIndex <= 1) audio.play('daikichi', { vol: 0.9, delay: 0.35 });
  else if (fortune.rankIndex >= 5) audio.play('kyo', { vol: 0.9, delay: 0.35 });
  audio.loopVolume('bgm', 0.8, 1.2);
  // 記録
  const rec = { score: stats.score, rank: fortune.rank, yen: stats.yenIn, inCount: stats.inCount };
  const best = store.get('best', null);
  const notes = [];
  if (!best || stats.score > best.score) { store.set('best', rec); if (best) notes.push('自己ベスト更新！'); }
  if (S.mode === 'daily') {
    const k = 'daily.' + S.dateKey;
    const d = store.get(k, null);
    if (!d || stats.score > d.score) store.set(k, rec);
    notes.push(`今日の初詣のベスト：${Math.max(stats.score, d?.score || 0)}点`);
  }
  $('resultRecord').textContent = notes.join('　');
  S.phase = 'final';
}

async function share() {
  audio.play('tap');
  if (!cardCanvas) return;
  const text = cardText + '\n' + urlForShare();
  try {
    const blob = await new Promise((r) => cardCanvas.toBlob(r, 'image/png'));
    const file = new File([blob], 'saisen-omikuji.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  $('shareMore').hidden = false;
}

$('shareBtn').addEventListener('click', share);
// claude.ai の中で開いたときは、画像の保存をアプリに頼む（GitHub Pages ではふつうのリンクで保存）
let downloads = null;
try { window.claude?.use?.('downloads')?.then((d) => { downloads = d; }).catch(() => {}); } catch {}
$('saveLink').addEventListener('click', async (e) => {
  if (!downloads || !cardCanvas) return;
  e.preventDefault();
  try {
    const blob = await new Promise((r) => cardCanvas.toBlob(r, 'image/png'));
    await downloads.save({ filename: 'saisen-omikuji.png', data: blob });
  } catch { /* 保存しなかった */ }
});
$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(cardText + '\n' + urlForShare()); $('copyBtn').textContent = 'コピーしました'; }
  catch { $('copyBtn').textContent = 'コピーできませんでした'; }
  setTimeout(() => { $('copyBtn').textContent = '投稿文をコピー'; }, 1800);
});
$('againBtn').addEventListener('click', () => startGame(S.mode));
$('homeBtn').addEventListener('click', () => { audio.play('tap'); showTitle(); });
$('dailyBtn').addEventListener('click', () => startGame('daily'));
$('freeBtn').addEventListener('click', () => startGame('free'));
$('howtoBtn').addEventListener('click', () => { audio.unlock(); audio.play('tap'); $('howto').hidden = false; });
$('howto').querySelector('.close').addEventListener('click', () => { audio.play('tap'); $('howto').hidden = true; });
for (const b of document.querySelectorAll('.soundBtn')) b.addEventListener('click', () => {
  audio.unlock();
  audio.setOn(!audio.on);
  syncSound();
  if (audio.on) { audio.loop('bgm', 0.8); audio.loop('crowd', 0.35, 'sfx'); audio.play('tap'); }
});

// タイトルでの最初のタップで、除夜の鐘と BGM
$('title').addEventListener('click', () => {
  if (audio.ctx) return;
  audio.unlock();
  audio.loop('bgm', 0.8);
  audio.loop('crowd', 0.35, 'sfx');
  setTimeout(() => audio.play('joya', { vol: 0.9 }), 200);
});

// ---------- ループ ----------
let last = performance.now();
let titleT = 0;
// 動作確認用：?speed=3 で 3 倍速
const SPEED = +(new URLSearchParams(location.search).get('speed') || 1);
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * SPEED;
  last = now;
  S.t += dt;
  if (S.phase === 'title') {
    titleT += dt;
    const a = titleT * 0.06;
    world.setCam(new THREE.Vector3(Math.sin(a) * 9, 5.2 + Math.sin(titleT * 0.2) * 0.6, 14 + Math.cos(a) * 5), new THREE.Vector3(0, 3.0, -0.5), 50, 1.5);
  } else if (S.phase === 'aim') {
    updateAim();
  } else if (S.phase === 'flight') {
    updateFlight(dt);
  }
  world.updateAmbient(dt, S.phase === 'flight' ? null : (p) => {
    if (Math.random() < 0.5) audio.play('slat' + Math.floor(Math.random() * 3), { vol: 0.08, rate: 1.1 });
  });
  world.update(dt);
  world.render();
  requestAnimationFrame(loop);
}

addEventListener('resize', () => {
  world.resize();
  if (S.phase === 'aim') {
    const a = world.aimCamera(THROW_DISTANCES[S.round]);
    world.setCam(a.pos, a.look, a.fov, 4);
  }
});
document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) audio.ctx.suspend?.(); else audio.ctx.resume?.();
});

syncSound();
showTitle();
world.update(0.016);
world.snapCam();
$('loading').hidden = true;
requestAnimationFrame(loop);

// テスト用（自動プレイなど）
window.__saisen = { S, world, startGame, doThrow, selectCoin, clap, THROW_DISTANCES };
