// 境内の寸法（メートル）。物理と描画の両方がこれを使う。
// 座標：x は左右、y は上、z は奥行き（賽銭箱の中心が原点、あなたは +z 側に立って -z の拝殿を向く）。
import { mulberry32 } from './rng.js';

// 投げる位置（賽銭箱の中心からの距離）。1 枚投げるごとに人混みに押し戻される。
export const THROW_DISTANCES = [8, 15, 24, 36, 52, 75];

export const LAUNCH = { x: 0.22, y: 2.05, elev: (40 * Math.PI) / 180 };

// 賽銭箱：幅 3.6m・奥行 1.2m・高さ 0.95m。上は V 字に並んだ桟（さん）。
export const BOX = {
  w: 3.6, d: 1.2, h: 0.95, t: 0.07,
  barR: 0.008, // 桟の板の厚みの半分
  barHalf: 0.03, // 桟の板の幅の半分
  barTilt: (34 * Math.PI) / 180, // 桟の板の傾き（奥へ向かって下がる）
  bars: [],
};
for (let i = 0; i < 10; i++) {
  const z = -0.45 + 0.1 * i;
  const y = barY(z);
  // 板はどれも奥（拝殿側）へ向かって下がる。手前から飛んできた硬貨を、板のすき間へ流し込む
  const sgn = 1;
  const c = Math.cos(BOX.barTilt) * BOX.barHalf, s = Math.sin(BOX.barTilt) * BOX.barHalf;
  BOX.bars.push({ z: +z.toFixed(3), y, a: [y - s, z - c * sgn], b: [y + s, z + c * sgn] });
}
export function barY(z) {
  return BOX.h - 0.12 + 0.3 * Math.abs(z);
}
export const BOX_INNER = { hx: BOX.w / 2 - BOX.t, hz: BOX.d / 2 - BOX.t };

// 拝殿の正面（格子戸）。賽銭箱のすぐ奥。
export const WALL = { z: -0.84, top: 4.9, hx: 6.6 };

// 鈴緒（すずお）と鈴
export const ROPES = [-1.25, 0, 1.25].map((x) => ({ x, z: -0.71, y0: 1.15, y1: 3.32, r: 0.05 }));
export const BELLS = ROPES.map((r) => ({ x: r.x, y: 3.5, z: r.z, r: 0.17 }));

// 屋根：軒先は z=1.0・高さ 5.4m。奥へ向かって上がる。
export const ROOF = { zEdge: 1.0, y0: 5.4, slope: 0.58, hx: 7.4, zBack: -7 };
export function roofY(z) {
  return ROOF.y0 + ROOF.slope * (ROOF.zEdge - z);
}

// 鳥居（参道の途中）
export const TORII = {
  z: 63,
  pillars: [-4.1, 4.1].map((x) => ({ x, z: 63, y0: 0, y1: 7.7, r: 0.34 })),
  boxes: [
    { name: 'kasagi', min: [-6.0, 7.7, 62.55], max: [6.0, 8.35, 63.45] },
    { name: 'nuki', min: [-5.0, 6.15, 62.8], max: [5.0, 6.6, 63.2] },
  ],
};

// 参道の人混み
// 賽銭箱の前は柵で区切られていて、人が入れない（警備員が立っている）
export const CROWD = { hx: 7.6, z0: 5.0, z1: 90 };
export const FENCE_Z = 4.55;
export const GUARDS = [{ x: -3.6, z: 3.4 }, { x: 3.3, z: 3.6 }];

// 人混みを並べる。同じ種なら同じ並び。
export function generateCrowd(seed) {
  const rnd = mulberry32(seed ^ 0x51a7);
  const people = [];
  const spots = THROW_DISTANCES.map((d) => ({ x: LAUNCH.x * 0.4, z: d + 0.05 }));
  const rowStep = 0.6;
  for (let z = CROWD.z0 + 0.05; z < CROWD.z1; z += rowStep * (0.85 + rnd() * 0.3)) {
    // 前の方ほど詰まっている
    const colStep = z < 6 ? 0.56 : z < 30 ? 0.62 : 0.68;
    const off = rnd() * colStep;
    for (let x = -CROWD.hx + off; x < CROWD.hx; x += colStep * (0.85 + rnd() * 0.3)) {
      const px = x + (rnd() - 0.5) * 0.16;
      const pz = z + (rnd() - 0.5) * 0.2;
      // 最前列は箱に寄りかからない
      if (pz < CROWD.z0) continue;
      let near = false;
      for (const s of spots) if ((px - s.x) ** 2 + (pz - s.z) ** 2 < 0.62 ** 2) near = true;
      if (near) continue;
      const kid = rnd() < 0.07;
      const height = kid ? 1.12 + rnd() * 0.25 : 1.5 + rnd() * 0.36;
      people.push({
        x: px, z: pz, h: height,
        yaw: (rnd() - 0.5) * 0.9,
        coat: Math.floor(rnd() * 1000),
        hair: Math.floor(rnd() * 1000),
        hat: rnd() < 0.24 ? 1 + Math.floor(rnd() * 3) : 0,
        kid,
      });
    }
  }
  for (const g of GUARDS) {
    people.push({ x: g.x, z: g.z, h: 1.74, yaw: Math.PI + (rnd() - 0.5) * 0.4, coat: 0, hair: 0, hat: 0, kid: false, guard: true });
  }
  return people;
}

// 当たり判定用：頭と肩
export function crowdColliders(people) {
  const heads = [];
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    const s = p.kid ? 0.85 : 1;
    heads.push({ i, x: p.x, z: p.z, y: p.h - 0.11 * s, r: 0.115 * s, kind: 'head' });
    heads.push({ i, x: p.x, z: p.z, y: p.h - 0.36 * s, r: 0.19 * s, kind: 'body' });
  }
  return heads;
}

// 風：1 枚ごとに変わる。後ろほど強い傾向。
export function generateWinds(seed) {
  const rnd = mulberry32(seed ^ 0x77d1);
  return THROW_DISTANCES.map((d, k) => {
    const base = [0.6, 1.4, 2.2, 3.0, 3.6, 4.4][k];
    const speed = Math.max(0, base + (rnd() - 0.4) * 2.6);
    const dir = rnd() * Math.PI * 2; // 風が「吹いていく」向き（x-z 平面）
    return { speed: +speed.toFixed(1), dir, x: Math.cos(dir) * speed, z: Math.sin(dir) * speed };
  });
}
