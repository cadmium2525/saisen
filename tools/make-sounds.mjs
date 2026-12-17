#!/usr/bin/env node
/*
 * 賽銭遠投：効果音と BGM を作るスクリプト。
 *
 * 音はすべて cadmium2525/mp4mp3 の作曲アプリ「かなでる」（daw/）のエンジンで作る。
 * このスクリプトが「かなでる」の JSON（daw/FORMAT.md）を書き出し、かなでる付属の
 * render.mjs・compose.mjs で音にして、ffmpeg でゲーム用の形式（短い音は WAV、長い音は MP3）にする。
 *
 *   git clone https://github.com/cadmium2525/mp4mp3 ../mp4mp3
 *   MP4MP3_DIR=../mp4mp3 node tools/make-sounds.mjs          # 全部
 *   MP4MP3_DIR=../mp4mp3 node tools/make-sounds.mjs bell joya # 一部だけ
 *
 * 出力：tools/sound/*.json（かなでるの JSON。アプリに貼り付ければその場で試聴・調整できる）
 *       assets/audio/*.wav|mp3（ゲームが読む音）
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DAW = resolve(process.env.MP4MP3_DIR || resolve(ROOT, '../mp4mp3'), 'daw');
if (!existsSync(resolve(DAW, 'tools/render.mjs'))) {
  console.error(`かなでる（mp4mp3/daw）が見つかりません: ${DAW}\nMP4MP3_DIR=mp4mp3 のフォルダ を指定してください。`);
  process.exit(1);
}
const SPEC = resolve(ROOT, 'tools/sound');
const OUT = resolve(ROOT, 'assets/audio');
mkdirSync(SPEC, { recursive: true });
mkdirSync(OUT, { recursive: true });

let seed = 20270101;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const between = (a, b) => a + (b - a) * rnd();

/* ---------- 材料 ---------- */
// 硬貨（金属の円板）の固有振動
const DISC = [1, 1.73, 2.33, 3.91, 4.11, 5.2];
function coinHit({ at = 0, f = 4000, decay = 0.25, gain = 0, pan = 0, bright = 1 }) {
  return [
    { at, src: 'modal', freq: f, modes: DISC.map((r, k) => [r, decay / (1 + k * 0.7), (k === 0 ? 1 : 0.55 / (k * 0.8)) * (k > 2 ? bright : 1)]), amp: { a: 0.0003, h: decay * 0.2, d: decay }, gain, pan },
    { at, src: 'noise', filter: { type: 'hp', freq: 3500 }, filter2: { type: 'lp', freq: 14000 }, amp: { a: 0.0002, d: 0.004 + decay * 0.01 }, gain: gain - 6, pan },
  ];
}
// 木（賽銭箱の桟・拝殿の戸）
function woodHit({ at = 0, f = 850, decay = 0.06, gain = 0, pan = 0 }) {
  return [
    { at, src: 'modal', freq: f, modes: [[1, decay, 1], [2.45, decay * 0.6, 0.55], [4.1, decay * 0.35, 0.3], [6.3, decay * 0.2, 0.15]], amp: { a: 0.0003, h: 0.01, d: decay * 1.4 }, gain, pan },
    { at, src: 'noise', filter: { type: 'bp', freq: f * 2.6, q: 1.1 }, amp: { a: 0.0002, d: 0.012 }, gain: gain - 5, pan },
  ];
}
// 鈴（中の玉が転がって、ガランガラン）
function suzu({ at = 0, len = 1.2, count = 16, base = 0 }) {
  const L = [];
  for (let i = 0; i < count; i++) {
    const u = Math.pow(i / count, 1.35);
    const t = at + u * len + between(-0.02, 0.02);
    const g = base - u * 16 - between(0, 4);
    const f = between(1450, 1700);
    L.push({ at: Math.max(0, t), src: 'modal', freq: f, modes: [[1, 0.9, 1], [1.52, 0.6, 0.6], [2.31, 0.4, 0.45], [3.17, 0.25, 0.3], [4.6, 0.15, 0.2]], amp: { a: 0.0005, h: 0.02, d: 0.9 }, gain: g, pan: between(-0.3, 0.3) });
    L.push({ at: Math.max(0, t), src: 'noise', filter: { type: 'bp', freq: 4200, q: 1.5 }, amp: { a: 0.0003, d: 0.02 }, gain: g - 10 });
  }
  return L;
}

const sfx = {};
// 投げる：腕を振る「シュッ」
sfx.throw = { wav: true, def: { preset: 'swish', length: 0.7, tone: 0.2, space: 0.05, seed: 2 } };
// 桟に当たる「カラン」
for (let k = 0; k < 3; k++) sfx[`slat${k}`] = { wav: true, def: { layers: [...woodHit({ f: 760 + k * 120, decay: 0.05 }), ...coinHit({ at: 0.001, f: 3600 + k * 380, decay: between(0.12, 0.2), gain: -3 })], fx: [{ type: 'reverb', size: 0.4, decay: 0.5, mix: 0.1 }], normalize: -1, seed: 10 + k } };
// 金具の縁に当たる「キン」
sfx.rim = { wav: true, def: { layers: [...coinHit({ f: 4400, decay: 0.32, bright: 1.2 }), { src: 'modal', freq: 2300, modes: [[1, 0.5, 1], [2.7, 0.3, 0.5], [5.1, 0.2, 0.3]], amp: { a: 0.0003, d: 0.5 }, gain: -8 }], fx: [{ type: 'reverb', size: 0.5, decay: 0.7, mix: 0.12 }], normalize: -1, seed: 20 } };
// 箱の中の硬貨の山に落ちる「チャリン…ジャラ」
sfx.coinin = { wav: true, def: { layers: [
  ...coinHit({ f: 3900, decay: 0.28 }),
  ...coinHit({ at: 0.07, f: 4600, decay: 0.16, gain: -5, pan: 0.2 }),
  ...coinHit({ at: 0.12, f: 3300, decay: 0.12, gain: -9, pan: -0.2 }),
  ...coinHit({ at: 0.16, f: 5200, decay: 0.08, gain: -13 }),
  ...woodHit({ at: 0.002, f: 210, decay: 0.12, gain: -10 }),
], fx: [{ type: 'reverb', size: 0.5, decay: 0.6, mix: 0.12 }], normalize: -1, seed: 30 } };
// 頭に当たる「コツン」
sfx.head = { wav: true, def: { layers: [
  { src: 'modal', freq: 420, modes: [[1, 0.06, 1], [2.1, 0.03, 0.5], [3.4, 0.02, 0.25]], amp: { a: 0.0005, d: 0.09 }, gain: 0 },
  { src: 'sine', freq: [[0, 300], [0.06, 140]], amp: { a: 0.001, d: 0.08 }, gain: -6 },
  { src: 'noise', filter: { type: 'bp', freq: 1800, q: 1 }, amp: { a: 0.0003, d: 0.015 }, gain: -10 },
  ...coinHit({ at: 0.002, f: 3800, decay: 0.1, gain: -9 }),
  // ちょっと間抜けな「ポコ」
  { at: 0.05, src: 'sine', freq: [[0, 700], [0.08, 980]], amp: { a: 0.002, d: 0.09 }, gain: -12 },
], normalize: -1, seed: 40 } };
// コートの肩に当たる「ポフ」
sfx.body = { wav: true, def: { layers: [
  { src: 'noise', filter: { type: 'lp', freq: 900 }, amp: { a: 0.002, d: 0.07 }, gain: 0 },
  { src: 'sine', freq: [[0, 160], [0.05, 90]], amp: { a: 0.002, d: 0.06 }, gain: -6 },
], normalize: -3, seed: 41 } };
// 石畳に落ちる「チン、チリリ…」（回りながら倒れる）
sfx.ground = { wav: true, def: { layers: [
  ...coinHit({ f: 4100, decay: 0.2, gain: 0 }),
  ...[0.16, 0.27, 0.35, 0.41, 0.455, 0.49, 0.515, 0.535, 0.55, 0.562].flatMap((t, k) => coinHit({ at: t, f: 4300 + k * 60, decay: 0.05, gain: -8 - k * 1.2, pan: (k % 2 ? 0.1 : -0.1) })),
  { src: 'noise', filter: { type: 'hp', freq: 2500 }, amp: { a: 0.0003, d: 0.01 }, gain: -6 },
], fx: [{ type: 'reverb', size: 0.6, decay: 0.8, mix: 0.1 }], normalize: -1, seed: 50 } };
// 拝殿の格子戸に当たる「コン」
sfx.wall = { wav: true, def: { layers: [...woodHit({ f: 520, decay: 0.09 }), ...woodHit({ at: 0.002, f: 1300, decay: 0.04, gain: -6 }), ...coinHit({ at: 0.001, f: 3500, decay: 0.12, gain: -8 })], fx: [{ type: 'reverb', size: 0.8, decay: 1.0, mix: 0.16 }], normalize: -1, seed: 60 } };
// 鈴緒に当たる「ボフ」
sfx.rope = { wav: true, def: { layers: [
  { src: 'noise', filter: { type: 'lp', freq: 1200 }, amp: { a: 0.002, d: 0.06 }, gain: 0 },
  { src: 'noise', filter: { type: 'bp', freq: 3000, q: 0.8 }, amp: [[0, 0], [0.02, 1], [0.18, 0, 'out']], gain: -16 },
  ...suzu({ at: 0.05, len: 0.4, count: 4, base: -16 }),
], normalize: -2, seed: 70 } };
// 鈴「ガランガラン」
sfx.bell = { wav: true, def: { layers: [...coinHit({ f: 3800, decay: 0.08, gain: -4 }), ...suzu({ at: 0.004, len: 1.1, count: 18 })], fx: [{ type: 'reverb', size: 1.1, decay: 1.6, mix: 0.18 }], normalize: -1, seed: 80 } };
// 銅板の屋根「カン…コロコロ」
sfx.roof = { wav: true, def: { layers: [
  { src: 'modal', freq: 980, modes: [[1, 0.25, 1], [1.8, 0.2, 0.7], [2.9, 0.12, 0.5], [4.4, 0.08, 0.3]], amp: { a: 0.0003, d: 0.3 }, gain: 0 },
  ...coinHit({ at: 0.001, f: 3900, decay: 0.14, gain: -5 }),
  ...[0.2, 0.32, 0.42, 0.5].flatMap((t, k) => coinHit({ at: t, f: 4000 + k * 120, decay: 0.05, gain: -10 - k * 2 })),
], fx: [{ type: 'reverb', size: 0.9, decay: 1.2, mix: 0.15 }], normalize: -1, seed: 90 } };
// 鳥居「コーン」
sfx.torii = { wav: true, def: { layers: [...woodHit({ f: 380, decay: 0.22 }), ...coinHit({ at: 0.001, f: 3600, decay: 0.12, gain: -8 })], fx: [{ type: 'reverb', size: 1.4, decay: 1.8, mix: 0.22 }], normalize: -1, seed: 95 } };
// 入った
sfx.success = { wav: true, def: { preset: 'kiran', pitch: 0, length: 0.8, space: 0.35, seed: 3 } };
sfx.clean = { wav: true, def: { preset: 'shakin', length: 0.9, space: 0.35, seed: 4 } };
// 外れた
sfx.miss = { wav: true, def: { preset: 'hyuu', length: 0.55, space: 0.15, tone: -0.2, seed: 5 } };
// 柏手「パン」（拝殿に響く）
sfx.clap = { wav: true, def: { layers: [
  { src: 'noise', filter: { type: 'bp', freq: 1250, q: 0.9 }, amp: { a: 0.0004, h: 0.004, d: 0.06 }, gain: 0 },
  { src: 'noise', filter: { type: 'bp', freq: 2600, q: 1.2 }, amp: { a: 0.0003, d: 0.03 }, gain: -5 },
  { src: 'sine', freq: [[0, 220], [0.03, 140]], amp: { a: 0.001, d: 0.04 }, gain: -10 },
], fx: [{ type: 'reverb', size: 1.8, decay: 2.2, mix: 0.3, predelay: 0.02 }], normalize: -1, seed: 100 } };
// おみくじの筒を振る「ガラガラ」
{
  const L = [];
  for (let s = 0; s < 5; s++) {
    const t0 = s * 0.24;
    for (let i = 0; i < 9; i++) L.push(...woodHit({ at: t0 + between(0, 0.09), f: between(1400, 2600), decay: between(0.015, 0.03), gain: between(-12, -2), pan: between(-0.4, 0.4) }));
    L.push(...woodHit({ at: t0 + 0.1, f: 420, decay: 0.06, gain: -4 }));
  }
  sfx.shake = { wav: true, def: { layers: L, fx: [{ type: 'reverb', size: 0.5, decay: 0.5, mix: 0.08 }], normalize: -1, seed: 110 } };
}
sfx.reveal = { wav: true, def: { preset: 'dodon', space: 0.3, seed: 6 } };
sfx.daikichi = { wav: true, def: { preset: 'tettere', space: 0.3, seed: 7 } };
sfx.kyo = { wav: true, def: { preset: 'zuko', space: 0.2, seed: 8 } };
sfx.tap = { wav: true, def: { preset: 'tap', space: 0.05, seed: 9 } };
sfx.select = { wav: true, def: { layers: coinHit({ f: 4200, decay: 0.12 }), normalize: -3, seed: 120 } };
// 人波に押される「ザザッ」
sfx.push = { wav: true, def: { layers: [
  { src: 'pink', width: 0.8, filter: { type: 'bp', freq: [[0, 600], [0.5, 1400]], q: 0.7 }, amp: [[0, 0], [0.12, 1], [0.6, 0.4], [0.9, 0, 'out']], gain: -4 },
  ...[0, 0.18, 0.33, 0.5, 0.62].map((t, k) => ({ at: t, src: 'noise', filter: { type: 'bp', freq: 900 + k * 80, q: 1.2 }, amp: { a: 0.003, d: 0.07 }, gain: -6 - k, pan: k % 2 ? 0.3 : -0.3 })),
], normalize: -2, seed: 130 } };
sfx.far = { wav: true, def: { preset: 'whoosh', length: 0.8, space: 0.2, seed: 11 } };

// 除夜の鐘「ゴーン……」（長いので MP3）
sfx.joya = { def: { length: 9, layers: [
  // 撞木が当たる
  { src: 'noise', filter: { type: 'lp', freq: 500 }, amp: { a: 0.002, d: 0.12 }, gain: -4 },
  { src: 'sine', freq: [[0, 110], [0.2, 70]], amp: { a: 0.002, d: 0.4 }, gain: -6 },
  // 梵鐘の固有振動（うなりのため近い 2 つずつ）
  ...[[118, 0], [118.7, -2], [231, -3], [232.4, -5], [320, -7], [410, -9], [552, -12], [693, -15], [922, -19]].map(([f, g], k) => ({ src: 'sine', freq: f, amp: { a: 0.004, h: 0.05, d: 8.5 - k * 0.6 }, gain: g })),
], fx: [{ type: 'reverb', size: 2.2, decay: 4, mix: 0.25 }], normalize: -2, seed: 140 } };

// 人混みのざわめき（ループ）
{
  const len = 22;
  const L = [
    { src: 'pink', width: 1, len, filter: { type: 'bp', freq: 700, q: 0.5 }, amp: [[0, 1], [len, 1]], gain: -27 },
    { src: 'brown', width: 1, len, filter: { type: 'lp', freq: 400 }, amp: [[0, 1], [len, 1]], gain: -24 },
  ];
  // ことばの粒（ゆるい母音）
  const formants = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840]];
  for (let i = 0; i < 520; i++) {
    const t = between(0, len - 0.3), d = between(0.08, 0.22);
    const [f1, f2] = formants[Math.floor(rnd() * formants.length)];
    const sh = between(0.85, 1.3);
    const g = between(-24, -13), pan = between(-0.9, 0.9);
    L.push({ at: t, src: 'saw', freq: between(110, 240), filter: { type: 'bp', freq: f1 * sh, q: 4 }, amp: [[0, 0], [d * 0.3, 1], [d, 0, 'out']], gain: g, pan });
    L.push({ at: t, src: 'saw', freq: between(110, 240), filter: { type: 'bp', freq: f2 * sh, q: 6 }, amp: [[0, 0], [d * 0.3, 1], [d, 0, 'out']], gain: g - 6, pan });
  }
  // 遠くの鈴と硬貨
  for (let i = 0; i < 6; i++) L.push(...suzu({ at: between(0, len - 2), len: 0.7, count: 7, base: -30 }));
  for (let i = 0; i < 30; i++) L.push(...coinHit({ at: between(0, len - 0.5), f: between(3200, 5200), decay: 0.08, gain: between(-40, -30), pan: between(-0.6, 0.6) }));
  sfx.crowd = { loop: len - 2, def: { length: len, layers: L, fx: [{ type: 'reverb', size: 1.6, decay: 2, mix: 0.25 }], normalize: -3, loudCap: -16, seed: 150 } };
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} が失敗しました`);
  return r.stdout;
}

const only = process.argv.slice(2);
for (const [name, { def, wav, loop }] of Object.entries(sfx)) {
  if (only.length && !only.includes(name)) continue;
  const json = resolve(SPEC, `${name}.json`);
  writeFileSync(json, JSON.stringify(def, null, 1));
  const tmp = resolve(SPEC, `${name}.tmp.wav`);
  run('node', [resolve(DAW, 'tools/render.mjs'), json, tmp]);
  const out = resolve(OUT, `${name}.${wav ? 'wav' : 'mp3'}`);
  if (loop) {
    // 最後の 2 秒を頭に重ねて、つなぎ目のないループにする
    const fc = `[0]atrim=0:${loop},asetpts=PTS-STARTPTS,afade=t=in:d=2[a];[0]atrim=${loop}:${loop + 2},asetpts=PTS-STARTPTS,afade=t=out:d=2[b];[a][b]amix=inputs=2:duration=first:normalize=0`;
    run('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-filter_complex', fc, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', out]);
  } else {
    const enc = wav ? ['-af', 'silenceremove=stop_periods=-1:stop_threshold=-70dB:stop_duration=0.15', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le'] : ['-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k'];
    run('ffmpeg', ['-v', 'error', '-y', '-i', tmp, ...enc, out]);
  }
  unlinkSync(tmp);
  console.log(`✓ ${name}`);
}

/* ---------- BGM ----------
 * おまかせ作曲（和風・陽音階）でお正月らしいループを作る。琴・笛・太鼓。効果音が主役なので控えめ（-21 LUFS）。
 */
if (!only.length || only.includes('bgm')) {
  const songJson = resolve(SPEC, 'bgm.json');
  run('node', [resolve(DAW, 'tools/compose.mjs'), '--style', 'wafu', '--bars', '24', '--bpm', '76', '--seed', '5', '--energy', '0.45', '--loop', songJson]);
  const song = JSON.parse(readFileSync(songJson, 'utf8'));
  song.name = '賽銭遠投 BGM';
  song.master = { ...(song.master || {}), loudness: -21 };
  writeFileSync(songJson, JSON.stringify(song, null, 1));
  const tmp = resolve(SPEC, 'bgm.tmp.wav');
  run('node', [resolve(DAW, 'tools/render.mjs'), songJson, tmp]);
  const sec = (24 * 4 * 60) / 76;
  run('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-t', String(sec), '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', resolve(OUT, 'bgm.mp3')]);
  unlinkSync(tmp);
  console.log('✓ bgm');
}
