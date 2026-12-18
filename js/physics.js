// 硬貨の飛行と跳ね返りの計算。DOM にも three.js にも依存しない（Node でも動く）。
// 1 投ぶんを最後まで先に計算し、軌跡とできごと（当たった物・時刻）を返す。描画はそれを再生する。
import { BOX, BOX_INNER, WALL, ROPES, BELLS, ROOF, roofY, TORII, CROWD, LAUNCH, barY } from './layout.js';

export const G = 9.8;
const DT = 1 / 2000;
const REC = 1 / 120; // 記録の間隔

// 素材ごとの反発・摩擦
const MAT = {
  slat: { e: 0.22, f: 0.3 },
  rim: { e: 0.4, f: 0.2 },
  head: { e: 0.42, f: 0.3 },
  body: { e: 0.25, f: 0.45 },
  ground: { e: 0.3, f: 0.35 },
  wall: { e: 0.34, f: 0.25 },
  rope: { e: 0.15, f: 0.55 },
  bell: { e: 0.55, f: 0.15 },
  roof: { e: 0.2, f: 0.3 },
  torii: { e: 0.35, f: 0.25 },
  boxface: { e: 0.35, f: 0.25 },
};
// 桟や縁の角に乗って止まったとき用（摩擦なし）。当たり判定は球だが、本物の硬貨は円板なので角の上では止まれない
const SLIP = { slat: { ...MAT.slat, f: 0 }, rim: { ...MAT.rim, f: 0 }, boxface: { ...MAT.boxface, f: 0 } };

export function windAt(wind, y) {
  // 人混みの中は風が弱い
  const k = 0.35 + 0.65 * Math.min(1, Math.max(0, y) / 6);
  return [wind.x * k, wind.z * k];
}

// 当たり判定の世界を作る（人の頭は格子で引く）
export function createWorld(colliders) {
  const cell = 1;
  const grid = new Map();
  for (const c of colliders) {
    const gx = Math.floor(c.x / cell), gz = Math.floor(c.z / cell);
    const key = gx * 10007 + gz;
    let arr = grid.get(key);
    if (!arr) grid.set(key, (arr = []));
    arr.push(c);
  }
  const boxSlabs = [
    { side: 'front', min: [-BOX.w / 2, 0, BOX.d / 2 - BOX.t], max: [BOX.w / 2, BOX.h, BOX.d / 2] },
    { side: 'back', min: [-BOX.w / 2, 0, -BOX.d / 2], max: [BOX.w / 2, BOX.h, -BOX.d / 2 + BOX.t] },
    { side: 'left', min: [-BOX.w / 2, 0, -BOX.d / 2], max: [-BOX.w / 2 + BOX.t, BOX.h, BOX.d / 2] },
    { side: 'right', min: [BOX.w / 2 - BOX.t, 0, -BOX.d / 2], max: [BOX.w / 2, BOX.h, BOX.d / 2] },
  ];
  return { grid, cell, boxSlabs };
}

function nearby(world, x, z) {
  const gx = Math.floor(x / world.cell), gz = Math.floor(z / world.cell);
  const out = [];
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const arr = world.grid.get((gx + a) * 10007 + (gz + b));
      if (arr) for (const c of arr) out.push(c);
    }
  return out;
}

// 速度を法線 n で跳ね返す。法線方向の衝突速度を返す。
function bounce(v, nx, ny, nz, mat) {
  const vn = v[0] * nx + v[1] * ny + v[2] * nz;
  if (vn >= 0) return 0;
  let tx = v[0] - vn * nx, ty = v[1] - vn * ny, tz = v[2] - vn * nz;
  // クーロン摩擦：法線方向の衝撃に比例してすべりを弱める（止まるまで）
  const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (vt > 0) {
    const k = Math.max(0, 1 - (mat.f * (1 + mat.e) * -vn) / vt);
    tx *= k; ty *= k; tz *= k;
  }
  v[0] = tx - vn * mat.e * nx;
  v[1] = ty - vn * mat.e * ny;
  v[2] = tz - vn * mat.e * nz;
  return -vn;
}

function sphereHit(p, v, cx, cy, cz, R, rc, mat) {
  const dx = p[0] - cx, dy = p[1] - cy, dz = p[2] - cz;
  const d2 = dx * dx + dy * dy + dz * dz;
  const rr = R + rc;
  if (d2 >= rr * rr || d2 === 0) return -1;
  const d = Math.sqrt(d2);
  const nx = dx / d, ny = dy / d, nz = dz / d;
  p[0] = cx + nx * rr; p[1] = cy + ny * rr; p[2] = cz + nz * rr;
  return bounce(v, nx, ny, nz, mat);
}

// x 方向に伸びた円柱（賽銭箱の桟）
function cylXHit(p, v, cy, cz, R, x0, x1, rc, mat) {
  if (p[0] < x0 || p[0] > x1) return -1;
  const dy = p[1] - cy, dz = p[2] - cz;
  const d2 = dy * dy + dz * dz, rr = R + rc;
  if (d2 >= rr * rr || d2 === 0) return -1;
  const d = Math.sqrt(d2);
  const ny = dy / d, nz = dz / d;
  p[1] = cy + ny * rr; p[2] = cz + nz * rr;
  return bounce(v, 0, ny, nz, mat);
}

// x 方向に伸びた板（yz 断面が線分＋厚み）
function plateXHit(p, v, a, b, R, x0, x1, rc, mat) {
  if (p[0] < x0 || p[0] > x1) return -1;
  const ey = b[0] - a[0], ez = b[1] - a[1];
  let u = ((p[1] - a[0]) * ey + (p[2] - a[1]) * ez) / (ey * ey + ez * ez);
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  const cy = a[0] + ey * u, cz = a[1] + ez * u;
  const dy = p[1] - cy, dz = p[2] - cz;
  const d2 = dy * dy + dz * dz, rr = R + rc;
  if (d2 >= rr * rr || d2 === 0) return -1;
  const d = Math.sqrt(d2);
  const ny = dy / d, nz = dz / d;
  p[1] = cy + ny * rr; p[2] = cz + nz * rr;
  return bounce(v, 0, ny, nz, mat);
}

// y 方向に伸びた円柱（鈴緒・鳥居の柱）
function cylYHit(p, v, cx, cz, R, y0, y1, rc, mat) {
  if (p[1] < y0 || p[1] > y1) return -1;
  const dx = p[0] - cx, dz = p[2] - cz;
  const d2 = dx * dx + dz * dz, rr = R + rc;
  if (d2 >= rr * rr || d2 === 0) return -1;
  const d = Math.sqrt(d2);
  const nx = dx / d, nz = dz / d;
  p[0] = cx + nx * rr; p[2] = cz + nz * rr;
  return bounce(v, nx, 0, nz, mat);
}

function aabbHit(p, v, min, max, rc, mat) {
  const qx = Math.max(min[0], Math.min(p[0], max[0]));
  const qy = Math.max(min[1], Math.min(p[1], max[1]));
  const qz = Math.max(min[2], Math.min(p[2], max[2]));
  let dx = p[0] - qx, dy = p[1] - qy, dz = p[2] - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= rc * rc) return -1;
  let nx, ny, nz;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx = dx / d; ny = dy / d; nz = dz / d;
    p[0] = qx + nx * rc; p[1] = qy + ny * rc; p[2] = qz + nz * rc;
  } else {
    // 中に入り込んだ：いちばん浅い面から押し出す
    const pen = [p[0] - min[0], max[0] - p[0], p[1] - min[1], max[1] - p[1], p[2] - min[2], max[2] - p[2]];
    let k = 0;
    for (let i = 1; i < 6; i++) if (pen[i] < pen[k]) k = i;
    nx = ny = nz = 0;
    if (k === 0) { nx = -1; p[0] = min[0] - rc; }
    else if (k === 1) { nx = 1; p[0] = max[0] + rc; }
    else if (k === 2) { ny = -1; p[1] = min[1] - rc; }
    else if (k === 3) { ny = 1; p[1] = max[1] + rc; }
    else if (k === 4) { nz = -1; p[2] = min[2] - rc; }
    else { nz = 1; p[2] = max[2] + rc; }
  }
  return bounce(v, nx, ny, nz, mat);
}

export function isInsideBox(p, rc) {
  return Math.abs(p[0]) < BOX_INNER.hx - rc * 0.3 && Math.abs(p[2]) < BOX_INNER.hz - rc * 0.3 && p[1] < barY(p[2]) - Math.sin(BOX.barTilt) * BOX.barHalf - BOX.barR - rc * 0.6;
}

// 風のない時の飛距離表（打ち出し速度 → 箱の上の高さまで落ちたときの水平距離）
export function rangeTable(coin) {
  const out = [];
  for (let v0 = 3; v0 <= 46.01; v0 += 0.25) {
    out.push([v0, freeRange(coin, v0, { x: 0, z: 0 })]);
  }
  return out;
}

export function freeRange(coin, v0, wind, yTarget = 0.9) {
  const c = Math.cos(LAUNCH.elev), s = Math.sin(LAUNCH.elev);
  const p = [0, LAUNCH.y, 0];
  const v = [0, v0 * s, -v0 * c];
  const dt = 1 / 600;
  for (let t = 0; t < 20; t += dt) {
    step(p, v, coin, wind, dt);
    if (v[1] < 0 && p[1] <= yTarget) return Math.hypot(p[0], p[2]);
  }
  return Math.hypot(p[0], p[2]);
}

function step(p, v, coin, wind, dt) {
  const [wx, wz] = windAt(wind, p[1]);
  const rx = v[0] - wx, ry = v[1], rz = v[2] - wz;
  const sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
  const k = coin.drag * sp;
  v[0] -= k * rx * dt;
  v[1] -= (k * ry + G) * dt;
  v[2] -= k * rz * dt;
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
}

export function maxRange(table) {
  return table[table.length - 1][1];
}

// 狙いの距離 → 打ち出し速度
export function speedForRange(table, range) {
  if (range <= table[0][1]) return table[0][0];
  for (let i = 1; i < table.length; i++) {
    if (table[i][1] >= range) {
      const [v0, r0] = table[i - 1], [v1, r1] = table[i];
      return v0 + ((range - r0) / (r1 - r0)) * (v1 - v0);
    }
  }
  return table[table.length - 1][0];
}

// 1 投を計算する。
// aim: { x, z }（風がなければ落ちる場所）、from: 立っている位置の z
export function simulateThrow(world, coin, table, fromZ, aim, wind) {
  const lx = LAUNCH.x, lz = fromZ;
  const dx = aim.x - lx, dz = aim.z - lz;
  const range = Math.hypot(dx, dz);
  const v0 = speedForRange(table, range);
  const hx = dx / range, hz = dz / range;
  const c = Math.cos(LAUNCH.elev), s = Math.sin(LAUNCH.elev);
  const p = [lx, LAUNCH.y, lz];
  const v = [hx * v0 * c, v0 * s, hz * v0 * c];
  const rc = (coin.dia / 2) * 0.92;

  const frames = [];
  const events = [];
  const touched = new Set();
  const lastHit = new Map();
  let outcome = null, endAt = Infinity;
  let restT = 0;
  let perchT = 0; // 地面より上で止まっている時間
  let slip = false;
  let lastTouch = null; // 最後に触れた物（止まった場所の説明に使う）
  let perch = null;
  let t = 0, nextRec = 0;
  let roofContact = 0;
  const maxH = { y: p[1] };

  const hitEvent = (type, speed, extra = {}) => {
    const key = type + (extra.idx ?? '');
    const prev = lastHit.get(key);
    lastHit.set(key, t);
    lastTouch = type;
    if (speed < 0.25) return;
    if (prev !== undefined && t - prev < 0.06) return;
    touched.add(type);
    events.push({ t, type, speed: +speed.toFixed(2), pos: [p[0], p[1], p[2]], ...extra });
  };

  while (t < 10) {
    step(p, v, coin, outcome === 'in' ? { x: 0, z: 0 } : wind, DT);
    t += DT;
    if (p[1] > maxH.y) maxH.y = p[1];

    if (outcome !== 'in') {
      // 人の頭と肩
      if (p[1] < 2.2 && p[2] > CROWD.z0 - 0.3) {
        for (const c of nearby(world, p[0], p[2])) {
          const m = c.kind === 'head' ? MAT.head : MAT.body;
          const sp = sphereHit(p, v, c.x, c.y, c.z, c.r, rc, m);
          if (sp >= 0) hitEvent(c.kind, sp, { idx: c.i });
        }
      }
      // 賽銭箱
      if (Math.abs(p[0]) < BOX.w / 2 + 0.1 && Math.abs(p[2]) < BOX.d / 2 + 0.1 && p[1] < BOX.h + 0.2) {
        for (const b of BOX.bars) {
          const sp = plateXHit(p, v, b.a, b.b, BOX.barR, -BOX_INNER.hx, BOX_INNER.hx, rc, slip ? SLIP.slat : MAT.slat);
          if (sp >= 0) hitEvent('slat', sp, { idx: BOX.bars.indexOf(b) });
        }
        for (const sl of world.boxSlabs) {
          const m = slip ? SLIP : MAT;
          const sp = aabbHit(p, v, sl.min, sl.max, rc, p[1] > BOX.h - 0.02 ? m.rim : m.boxface);
          if (sp >= 0) hitEvent(p[1] > BOX.h - 0.03 ? 'rim' : 'boxface', sp, { idx: sl.side });
        }
        if (isInsideBox(p, rc)) {
          outcome = 'in';
          events.push({ t, type: 'in', speed: Math.hypot(v[0], v[1], v[2]), pos: [p[0], p[1], p[2]] });
          endAt = t + 0.45;
        }
      }
      // 鈴緒と鈴
      if (p[2] < -0.4 && p[2] > -1.0 && p[1] < 3.8) {
        for (let i = 0; i < ROPES.length; i++) {
          const r = ROPES[i];
          const sp = cylYHit(p, v, r.x, r.z, r.r, r.y0, r.y1, rc, MAT.rope);
          if (sp >= 0) hitEvent('rope', sp, { idx: i });
          const b = BELLS[i];
          const sb = sphereHit(p, v, b.x, b.y, b.z, b.r, rc, MAT.bell);
          if (sb >= 0) hitEvent('bell', sb, { idx: i });
        }
      }
      // 拝殿の正面
      if (Math.abs(p[0]) < WALL.hx && p[1] < WALL.top && p[2] - rc < WALL.z && p[2] > WALL.z - 0.5) {
        p[2] = WALL.z + rc;
        const sp = bounce(v, 0, 0, 1, MAT.wall);
        hitEvent('wall', sp);
      }
      // 屋根（上から）
      if (Math.abs(p[0]) < ROOF.hx && p[2] < ROOF.zEdge && p[2] > ROOF.zBack) {
        const ry = roofY(p[2]);
        if (p[1] - rc < ry && p[1] > ry - 0.6) {
          const n = 1 / Math.hypot(1, ROOF.slope);
          // 屋根面までもどす
          p[1] = ry + rc;
          const sp = bounce(v, 0, n, ROOF.slope * n, MAT.roof);
          hitEvent('roof', sp);
          roofContact += DT;
          // 瓦の上でゆっくりになったら、そこで止まる
          if (Math.hypot(v[0], v[1], v[2]) < 1.1 && !outcome) {
            outcome = 'roof';
            endAt = t + 0.3;
            v[0] = v[1] = v[2] = 0;
          }
        } else if (p[1] + rc > ry - 0.35 && p[1] < ry - 0.25 && v[1] > 0) {
          // 軒の裏に下から当たった
          p[1] = ry - 0.35 - rc;
          const sp = bounce(v, 0, -1, 0, MAT.roof);
          hitEvent('eave', sp);
        }
      }
      // 鳥居
      if (Math.abs(p[2] - TORII.z) < 1) {
        for (const pl of TORII.pillars) {
          const sp = cylYHit(p, v, pl.x, pl.z, pl.r, pl.y0, pl.y1, rc, MAT.torii);
          if (sp >= 0) hitEvent('torii', sp);
        }
        for (const bx of TORII.boxes) {
          const sp = aabbHit(p, v, bx.min, bx.max, rc, MAT.torii);
          if (sp >= 0) hitEvent('torii', sp);
        }
      }
      // 地面（石畳）
      if (p[1] < rc) {
        p[1] = rc;
        const sp = bounce(v, 0, 1, 0, MAT.ground);
        hitEvent('ground', sp);
        // 転がり抵抗
        const h = Math.hypot(v[0], v[2]);
        if (h > 0) {
          const dec = Math.min(h, 3.0 * DT);
          v[0] -= (v[0] / h) * dec; v[2] -= (v[2] / h) * dec;
        }
      }
      // 人混みに落ちた（肩より下に入ったら、もう見えない）
      if (!outcome && p[2] > CROWD.z0 + 0.1 && p[1] < 1.05) {
        outcome = 'crowd';
        endAt = t + 0.25;
      }
      if (!outcome && (Math.abs(p[0]) > CROWD.hx + 0.4 || p[2] > CROWD.z1 + 5) && p[1] < 1.2) {
        outcome = 'crowd';
        endAt = t + 0.25;
      }
      // 止まった
      const speed = Math.hypot(v[0], v[1], v[2]);
      if (p[1] < rc + 0.02 && speed < 0.15) restT += DT; else restT = 0;
      if (!outcome && restT > 0.2) {
        outcome = p[2] < -BOX.d / 2 && p[2] > WALL.z - 0.1 && Math.abs(p[0]) < BOX.w / 2 + 0.5 ? 'behind' : 'ground';
        endAt = t;
      }
      // 地面より上で止まった（賽銭箱の縁・桟の角、鈴の上、人の肩の上など）。
      // ここで終わらせないと、10 秒の上限まで硬貨が止まったまま計算が続く
      if (!outcome && p[1] >= rc + 0.02 && speed < 0.15) perchT += DT; else perchT = 0;
      if (!outcome && perchT > 0.25) {
        perchT = 0;
        const onBox = Math.abs(p[0]) < BOX.w / 2 + rc && Math.abs(p[2]) < BOX.d / 2 + rc && p[1] > BOX.h - 0.3 && p[1] < BOX.h + 0.1;
        const overSlats = Math.abs(p[0]) < BOX_INNER.hx && Math.abs(p[2]) < BOX_INNER.hz;
        if (onBox && !slip) {
          // 一度だけ滑らせる。角の上なら落ちる側へ落ち、縁の平らな所ならそのまま。
          // 桟の上なら、板の傾き（奥へ下がる）に沿って押し出す
          slip = true;
          if (overSlats) v[2] -= 0.3;
        } else {
          outcome = onBox ? 'rim' : 'perch';
          perch = onBox ? (overSlats ? 'slat' : 'rim') : lastTouch;
          endAt = t;
        }
      }
    } else {
      // 箱の中：底の硬貨の山に落ちる
      const floor = 0.42;
      if (p[1] < floor) {
        p[1] = floor;
        bounce(v, 0, 1, 0, { e: 0.2, f: 0.6 });
      }
      p[0] = Math.max(-BOX_INNER.hx + rc, Math.min(BOX_INNER.hx - rc, p[0]));
      p[2] = Math.max(-BOX_INNER.hz + rc, Math.min(BOX_INNER.hz - rc, p[2]));
    }

    if (t >= nextRec) {
      frames.push([t, p[0], p[1], p[2]]);
      nextRec += REC;
    }
    if (t >= endAt) break;
    if (p[1] < -2) { outcome = outcome || 'ground'; break; }
  }
  if (!outcome) outcome = 'ground';
  frames.push([t, p[0], p[1], p[2]]);

  // 箱に入るまでに、何に触れたか
  const inEv = events.find((e) => e.type === 'in');
  const before = inEv ? events.filter((e) => e.t <= inEv.t) : events;
  const has = (ty) => before.some((e) => e.type === ty);
  const result = {
    outcome,
    perch, // outcome が 'rim' か 'perch' のとき、何の上で止まったか
    frames,
    events,
    duration: t,
    v0,
    peak: maxH.y,
    landing: [p[0], p[1], p[2]],
    flags: {
      clean: outcome === 'in' && !before.some((e) => e.type !== 'in'),
      slat: has('slat'),
      bell: events.some((e) => e.type === 'bell'),
      head: events.filter((e) => e.type === 'head').length,
      headIdx: [...new Set(events.filter((e) => e.type === 'head' || e.type === 'body').map((e) => e.idx))],
      viaHead: outcome === 'in' && has('head'),
      viaWall: outcome === 'in' && (has('wall') || has('rope') || has('roof') || has('eave')),
      viaBell: outcome === 'in' && has('bell'),
      rim: has('rim'),
      roof: events.some((e) => e.type === 'roof'),
      torii: events.some((e) => e.type === 'torii'),
    },
  };
  return result;
}

// 外れたとき、賽銭箱からどれだけ離れていたか（箱の上の高さを通った位置で測る）
export function missDistance(frames) {
  let best = Infinity;
  for (const [, x, y, z] of frames) {
    if (y > BOX.h + 1.2) continue;
    const dx = Math.max(0, Math.abs(x) - BOX.w / 2);
    const dz = Math.max(0, Math.abs(z) - BOX.d / 2);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}
