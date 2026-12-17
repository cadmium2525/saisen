#!/usr/bin/env node
/*
 * 難しさの確認：ボットに何百回も初詣させて、1 投ごとの入る割合と、おみくじの出方を数える。
 *   node tools/balance.mjs [回数]
 * ボットの腕前：
 *   はじめて … 風を読まない。揺れを見ずに投げる
 *   ふつう   … 風の 6 割ぶんだけずらす（読み違いあり）。揺れのタイミングはそこそこ
 *   うまい   … 風をほぼ読み切る。揺れの真ん中で投げる
 */
import { COINS, coinMultiplier } from '../js/coins.js';
import { THROW_DISTANCES, generateCrowd, crowdColliders, generateWinds, LAUNCH } from '../js/layout.js';
import { createWorld, rangeTable, simulateThrow, maxRange, speedForRange, windAt, G } from '../js/physics.js';
import { makeFortune, RANKS } from '../js/omikuji.js';
import { mulberry32 } from '../js/rng.js';

const N = +(process.argv[2] || 120);
const tables = Object.fromEntries(COINS.map((c) => [c.id, rangeTable(c)]));

// 風があるときに、狙いからどれだけずれるか（障害物なし）
function windShift(coin, from, aim, wind) {
  const dx = aim.x - LAUNCH.x, dz = aim.z - from;
  const R = Math.hypot(dx, dz);
  const v0 = speedForRange(tables[coin.id], R);
  const hx = dx / R, hz = dz / R, c = Math.cos(LAUNCH.elev), s = Math.sin(LAUNCH.elev);
  const p = [LAUNCH.x, LAUNCH.y, from], v = [hx * v0 * c, v0 * s, hz * v0 * c];
  const dt = 1 / 400;
  for (let t = 0; t < 15; t += dt) {
    const [wx, wz] = windAt(wind, p[1]);
    const rx = v[0] - wx, ry = v[1], rz = v[2] - wz, sp = Math.hypot(rx, ry, rz), k = coin.drag * sp;
    v[0] -= k * rx * dt; v[1] -= (k * ry + G) * dt; v[2] -= k * rz * dt;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    if (v[1] < 0 && p[1] <= 0.9) break;
  }
  return { x: p[0] - aim.x, z: p[2] - aim.z };
}

function sway(d, t) {
  const a = 0.12 + 0.022 * d, w = (Math.PI * 2) / 2.6;
  return { x: a * Math.sin(w * t), z: 0.55 * a * Math.sin(2 * w * t) };
}

function score(res, d, coin) {
  if (res.outcome !== 'in') return 0;
  let mult = coinMultiplier(coin);
  if (res.flags.clean) mult *= 1.5;
  let bonus = 0;
  if (res.flags.viaBell) bonus += 300;
  if (res.flags.viaHead) bonus += 150;
  if (res.flags.viaWall && !res.flags.viaBell) bonus += 100;
  return Math.round(d * 10 * mult + bonus);
}

const SKILLS = {
  はじめて: { comp: 0, compErr: 0, timing: 1.3, aimErr: 0.35 },
  ふつう: { comp: 0.6, compErr: 0.3, timing: 0.16, aimErr: 0.2 },
  うまい: { comp: 0.95, compErr: 0.1, timing: 0.05, aimErr: 0.08 },
};

const crowdCache = new Map();
for (const [name, sk] of Object.entries(SKILLS)) {
  const inByRound = THROW_DISTANCES.map(() => 0);
  const ranks = Object.fromEntries(RANKS.map((r) => [r, 0]));
  let total = 0, heads = 0, bells = 0, roofs = 0, clean = 0;
  for (let g = 0; g < N; g++) {
    const seed = 1000 + g * 7919;
    const rnd = mulberry32(seed ^ 0xabc);
    let world = crowdCache.get(seed);
    if (!world) { world = createWorld(crowdColliders(generateCrowd(seed))); crowdCache.set(seed, world); }
    const winds = generateWinds(seed);
    const throws = [];
    let sc = 0, yen = 0;
    const used = new Set();
    THROW_DISTANCES.forEach((d, k) => {
      // 届く中でいちばん安い硬貨（ゲームの自動選択と同じ）
      const free = COINS.filter((c) => !used.has(c.id));
      const coin = free.find((c) => maxRange(tables[c.id]) > d + 4) || free[free.length - 1];
      used.add(coin.id);
      const wind = winds[k];
      const want = { x: 0, z: -0.1 };
      const sh = windShift(coin, d, want, wind);
      const c = sk.comp * (1 + (rnd() - 0.5) * 2 * sk.compErr);
      const aim = { x: want.x - sh.x * c + (rnd() - 0.5) * 2 * sk.aimErr * (1 + d * 0.02), z: want.z - sh.z * c + (rnd() - 0.5) * 2 * sk.aimErr * (1 + d * 0.02) };
      // 揺れの真ん中（1.3 秒ごと）からのずれ
      const t = Math.round(rnd() * 5) * 1.3 + (rnd() - 0.5) * 2 * sk.timing;
      const s = sway(d, t);
      const res = simulateThrow(world, coin, tables[coin.id], d, { x: aim.x + s.x, z: aim.z + s.z }, wind);
      const p = score(res, d, coin);
      sc += p;
      if (res.outcome === 'in') { inByRound[k]++; yen += coin.yen; if (res.flags.clean) clean++; }
      heads += res.flags.headIdx.length;
      if (res.flags.bell) bells++;
      if (res.outcome === 'roof') roofs++;
      throws.push({ coin, d, outcome: res.outcome, points: p, flags: res.flags, wind });
    });
    const ins = throws.filter((t) => t.outcome === 'in');
    const f = makeFortune({ score: sc, inCount: ins.length, yenIn: yen, throws, heads: 0, bell: 0, roof: 0, bestDist: 0, mode: 'free', dateKey: '' });
    ranks[f.rank]++;
    total += sc;
  }
  console.log(`\n【${name}】平均 ${(total / N).toFixed(0)} 点`);
  console.log('  入った割合：' + THROW_DISTANCES.map((d, k) => `${d}m ${(inByRound[k] / N * 100).toFixed(0)}%`).join('　'));
  console.log('  おみくじ　：' + RANKS.map((r) => `${r} ${(ranks[r] / N * 100).toFixed(0)}%`).join('　'));
  console.log(`  1 回あたり：頭 ${(heads / N).toFixed(2)}人　鈴 ${(bells / N).toFixed(2)}　屋根 ${(roofs / N).toFixed(2)}　スパッ ${(clean / N).toFixed(2)}`);
}
