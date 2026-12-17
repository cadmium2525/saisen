// おみくじ：遊んだ内容から運勢と中身を決め、縦書きの画像にする
import { mulberry32, hashString } from './rng.js';

export const RANKS = ['大吉', '中吉', '小吉', '吉', '末吉', '凶', '大凶'];
// 得点のしきい値（tools/balance.mjs で調整）
export const RANK_MIN = [2400, 1600, 1050, 650, 300, 1, 0];

const SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP","Source Han Serif JP","MS PMincho",serif';

const POEMS = {
  大吉: ['風に乗り　投げし一枚', 'まっすぐに　神の御前へ'],
  中吉: ['人の波　越えて届けば', '鈴の音が　春を告げる'],
  小吉: ['桟に当たり　跳ねてもなお', '箱の中へと　縁はめぐる'],
  吉: ['遠くとも　届く日はある', 'あせらずに　風を待て'],
  末吉: ['今は届かぬ　一枚も', 'やがて大きな　縁となる'],
  凶: ['屋根に乗り　頭に当たり', 'それでも年は　明けてゆく'],
  大凶: ['一枚も　届かぬ年は', 'これより下は　ないと知れ'],
};

const KD = '〇一二三四五六七八九';
export function kanjiNum(n) {
  n = Math.round(n);
  if (n === 0) return '〇';
  let s = '';
  const units = [[1000, '千'], [100, '百'], [10, '十']];
  for (const [u, ch] of units) {
    const q = Math.floor(n / u);
    if (q) { s += (q === 1 ? '' : KD[q]) + ch; n -= q * u; }
  }
  if (n) s += KD[n];
  return s;
}

// 風が「吹いてくる」方角（拝殿は北、あなたは北を向いている）
function windFrom(w) {
  const fx = -w.x, fz = -w.z; // 来る向き
  const names = [[0, -1, '北'], [1, -1, '北東'], [1, 0, '東'], [1, 1, '南東'], [0, 1, '南'], [-1, 1, '南西'], [-1, 0, '西'], [-1, -1, '北西']];
  let best = null, bd = -Infinity;
  for (const [x, z, n] of names) {
    const d = (fx * x + fz * z) / Math.hypot(x, z);
    if (d > bd) { bd = d; best = n; }
  }
  return best;
}

export function rankOf(score) {
  for (let i = 0; i < RANKS.length; i++) if (score >= RANK_MIN[i]) return i;
  return RANKS.length - 1;
}

export function makeFortune(stats) {
  const seed = hashString(JSON.stringify([stats.score, stats.inCount, stats.yenIn, stats.dateKey, stats.mode]));
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  let ri = rankOf(stats.score);
  if (stats.inCount === 0) ri = 6;
  else if (ri === 6) ri = 5;
  const rank = RANKS[ri];
  const T = stats.throws;
  const inCoins = T.filter((t) => t.outcome === 'in').map((t) => t.coin.yen);
  const lostCoins = T.filter((t) => t.outcome !== 'in').map((t) => t.coin.yen);
  const lines = [];

  const wish = [
    '今はまだ叶わぬ　賽銭箱は逃げない',
    '一つだけ叶う　大事に使え',
    '叶うまで時がかかる　まず届かせよ',
    '半分は叶う　残りは風まかせ',
    'おおむね叶う　あせらず風を読め',
    'ほぼ叶う　あと一枚の詰めを忘れるな',
    'すべて叶う　六度入った運を信じよ',
  ][stats.inCount];
  lines.push(['願望', wish]);

  if (stats.heads > 0) lines.push(['待人', `来る　あなたが頭に当てた${kanjiNum(stats.heads)}人の中にいる`]);
  else if (stats.bell) lines.push(['待人', '鈴の音とともに来る']);
  else lines.push(['待人', pick(['遅れて来る　人混みの向こう側にいる', '来る　意外と近くに立っている'])]);

  const lostYen = lostCoins.reduce((a, b) => a + b, 0);
  if (stats.roof > 0) lines.push(['失物', '屋根の上　春になれば見つかる']);
  else if (lostYen > 0) lines.push(['失物', `参道に${kanjiNum(lostYen)}円　もう出てこない`]);
  else lines.push(['失物', 'なし　すべて神様に届いた']);

  if (inCoins.includes(5)) lines.push(['縁談', '良縁あり　五円が見事にご縁を結んだ']);
  else if (lostCoins.includes(5)) lines.push(['縁談', 'ご縁は参道に落ちた　拾う人を待て']);
  else if (inCoins.includes(50)) lines.push(['縁談', '穴の向こうに良縁あり']);
  else lines.push(['縁談', '縁はある　ただし風向き次第']);

  if (inCoins.includes(500)) lines.push(['金運', '大きく出た分だけ巡ってくる']);
  else if (lostCoins.includes(500)) lines.push(['金運', '五百円は戻らぬ　されど悔やむな']);
  else if (inCoins.includes(1)) lines.push(['金運', '一円を笑わぬ者に福来る']);
  else lines.push(['金運', `奉納${kanjiNum(stats.yenIn)}円　小さく積め`]);

  const clean = T.filter((t) => t.outcome === 'in' && t.flags.clean).length;
  const via = T.filter((t) => t.outcome === 'in' && (t.flags.viaWall || t.flags.viaBell)).length;
  if (clean >= 2) lines.push(['争事', 'スパッと勝つ　迷わず投げよ']);
  else if (via > 0) lines.push(['争事', '回り道して勝つ　跳ね返りを恐れるな']);
  else if (clean === 1) lines.push(['争事', '一度は鮮やかに勝つ']);
  else lines.push(['争事', '粘れば勝つ　桟に当たっても入る']);

  const strong = T.reduce((a, t) => (t.wind.speed > a.speed ? t.wind : a), { speed: -1, x: 0, z: 0 });
  lines.push(['旅行', `${windFrom(strong)}からの風に注意　身軽に出かけよ`]);

  if (stats.bestDist > 0) lines.push(['学問', `${kanjiNum(stats.bestDist)}メートル先まで届く　視野を広く持て`]);
  else lines.push(['学問', '近くから始めよ　八メートルも立派な距離']);

  if (stats.heads > 0) lines.push(['健康', '頭上に注意']);
  else if (stats.roof > 0) lines.push(['健康', '高望みは屋根に乗る　足元を見よ']);
  else lines.push(['健康', '良好　冷えに気をつけよ']);

  // 紙に載るのは 8 項目。頭や屋根の話があれば「健康」を、なければ「旅行」を残す
  const drop = stats.heads > 0 || stats.roof > 0 ? '旅行' : '健康';
  const shown = lines.filter(([l]) => l !== drop);
  // 番号
  const no = 1 + (seed % 100);
  return { rank, rankIndex: ri, poem: POEMS[rank], lines: shown, no };
}

// ---------- 縦書き ----------
const ROTATE = new Set(['ー', '〜', '～', '…', '‥', '―', '－', '-', '（', '）', '「', '」', '『', '』', '(', ')', '：']);
const SMALL = new Set([...'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ']);
const PUNCT = new Set(['、', '。', '，', '．']);

function drawVChar(g, ch, x, y, size) {
  if (ROTATE.has(ch)) {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
  } else if (SMALL.has(ch)) {
    g.fillText(ch, x + size * 0.12, y - size * 0.1);
  } else if (PUNCT.has(ch)) {
    g.fillText(ch, x + size * 0.6, y - size * 0.55);
  } else if (ch !== '　' && ch !== ' ') {
    g.fillText(ch, x, y);
  }
}

// 1 列に縦書き。書いた字数を返す
function vline(g, text, x, y, size, step = 1.08) {
  const chars = [...text];
  chars.forEach((ch, i) => drawVChar(g, ch, x, y + i * size * step, size));
  return chars.length;
}

// 縦書きで折り返す（右から左へ）。使った列数を返す
function vwrap(g, text, xRight, yTop, size, maxChars, colGap) {
  const chars = [...text];
  let col = 0;
  for (let i = 0; i < chars.length; i += maxChars) {
    vline(g, chars.slice(i, i + maxChars).join(''), xRight - col * colGap, yTop, size);
    col++;
  }
  return col;
}

function paperNoise(g, x, y, w, h, seed) {
  const r = mulberry32(seed);
  for (let i = 0; i < 1400; i++) {
    g.strokeStyle = `rgba(${150 + r() * 60},${130 + r() * 50},${90 + r() * 40},${0.05 + r() * 0.08})`;
    g.lineWidth = 0.6 + r() * 1.2;
    const px = x + r() * w, py = y + r() * h, a = r() * Math.PI, l = 4 + r() * 22;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
  }
}

// おみくじの画像（1080×1350）
export function drawCard(canvas, fortune, stats, meta) {
  const W = 1080, H = 1350;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  // 背景：夜の境内
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0b1030'); bg.addColorStop(1, '#22173a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const r = mulberry32(fortune.no * 31 + 7);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(240,244,255,${0.15 + r() * 0.5})`;
    g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 3, 0, Math.PI * 2); g.fill();
  }
  // 暖かい光
  const glow = g.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H * 0.45, 700);
  glow.addColorStop(0, 'rgba(255,170,90,0.25)'); glow.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);

  // 紙
  const px = 90, py = 70, pw = 900, ph = 1110;
  g.save();
  g.translate(W / 2, py + ph / 2);
  g.rotate(-0.012);
  g.translate(-W / 2, -(py + ph / 2));
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 40; g.shadowOffsetY = 14;
  g.fillStyle = '#f6efdf'; g.fillRect(px, py, pw, ph);
  g.shadowColor = 'transparent';
  paperNoise(g, px, py, pw, ph, fortune.no);
  // 折り目
  for (const fy of [py + ph / 3, py + (ph * 2) / 3]) {
    const fg = g.createLinearGradient(0, fy - 6, 0, fy + 6);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.5, 'rgba(120,90,50,0.12)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fg; g.fillRect(px, fy - 6, pw, 12);
  }
  // 枠
  const red = '#b8282a';
  g.strokeStyle = red; g.lineWidth = 6; g.strokeRect(px + 28, py + 28, pw - 56, ph - 56);
  g.lineWidth = 2; g.strokeRect(px + 40, py + 40, pw - 80, ph - 80);

  const ink = '#1d1510';
  g.textAlign = 'center'; g.textBaseline = 'middle';

  // 右の列：番号と運勢
  const xR = px + pw - 120;
  g.fillStyle = ink;
  g.font = `600 30px ${SERIF}`;
  vline(g, `第${kanjiNum(fortune.no)}番`, xR, py + 100, 30);
  // 運勢の枠
  const bx = xR - 66, by = py + 290, bw = 132, bh = fortune.rank.length === 1 ? 210 : 360;
  g.strokeStyle = red; g.lineWidth = 5; g.strokeRect(bx, by, bw, bh);
  g.lineWidth = 1.5; g.strokeRect(bx + 8, by + 8, bw - 16, bh - 16);
  g.fillStyle = fortune.rankIndex <= 1 ? red : ink;
  g.font = `900 112px ${SERIF}`;
  const rc = [...fortune.rank];
  rc.forEach((ch, i) => g.fillText(ch, xR, by + bh / 2 + (i - (rc.length - 1) / 2) * 140));

  // 歌
  g.fillStyle = ink;
  g.font = `500 36px ${SERIF}`;
  vline(g, fortune.poem[0], xR - 150, py + 110, 36, 1.12);
  vline(g, fortune.poem[1], xR - 205, py + 160, 36, 1.12);

  // 区切り線
  g.strokeStyle = 'rgba(184,40,42,0.7)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(xR - 250, py + 80); g.lineTo(xR - 250, py + 880); g.stroke();

  // 項目（右から左へ）
  let x = xR - 296;
  const size = 30, colGap = 42;
  for (const [label, text] of fortune.lines) {
    if (x < px + 70) break;
    g.font = `700 ${size}px ${SERIF}`;
    g.fillStyle = red;
    vline(g, label, x, py + 100, size);
    g.fillStyle = ink;
    g.font = `500 ${size}px ${SERIF}`;
    const cols = vwrap(g, text, x, py + 100 + size * 1.08 * 2.6, size, 21, colGap);
    x -= colGap * cols + 16;
  }

  // 下の帯：記録（横書き）
  const fy = py + 905;
  g.strokeStyle = 'rgba(184,40,42,0.7)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(px + 70, fy); g.lineTo(px + pw - 70, fy); g.stroke();
  g.textAlign = 'left';
  g.fillStyle = ink;
  g.font = `700 34px ${SERIF}`;
  g.fillText(`奉納 ${stats.yenIn}円`, px + 80, fy + 52);
  g.font = `500 28px ${SERIF}`;
  g.fillText(`入った ${stats.inCount}/6枚　最遠 ${stats.bestDist || '-'}m　得点 ${stats.score}`, px + 80, fy + 100);
  const extra = [];
  if (stats.heads) extra.push(`頭に当てた人 ${stats.heads}人`);
  if (stats.bell) extra.push(`鈴 ${stats.bell}回`);
  if (stats.cleanCount) extra.push(`スパッ ${stats.cleanCount}回`);
  if (stats.roof) extra.push(`屋根 ${stats.roof}枚`);
  if (extra.length) g.fillText(extra.join('　'), px + 80, fy + 142);

  // 朱印
  g.save();
  g.translate(px + pw - 170, fy + 95);
  g.rotate(0.08);
  g.strokeStyle = 'rgba(200,30,30,0.85)'; g.fillStyle = 'rgba(200,30,30,0.85)';
  g.lineWidth = 6;
  g.beginPath(); g.arc(0, 0, 62, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.stroke();
  g.font = `900 58px ${SERIF}`;
  g.textAlign = 'center';
  g.fillText('縁', 0, 2);
  g.restore();
  g.restore();

  // 紙の外：タイトル
  g.textAlign = 'left';
  g.fillStyle = '#f6efdf';
  g.font = `900 52px ${SERIF}`;
  g.fillText('賽銭遠投', 96, H - 92);
  g.font = `500 26px ${SERIF}`;
  g.fillStyle = 'rgba(246,239,223,0.8)';
  g.fillText(meta.subtitle, 96, H - 46);
  g.textAlign = 'right';
  g.font = `500 24px ${SERIF}`;
  g.fillText(meta.url || '', W - 90, H - 46);
  g.font = `700 28px ${SERIF}`;
  g.fillStyle = '#ffd36a';
  g.fillText(meta.modeLabel, W - 90, H - 92);
  return canvas;
}

export function shareText(fortune, stats, meta) {
  const head = meta.mode === 'daily' ? `今日の初詣（${meta.dateLabel}）で` : '初詣で';
  return `${head}【${fortune.rank}】を引きました\n奉納${stats.yenIn}円・6枚中${stats.inCount}枚・最遠${stats.bestDist || 0}m${stats.heads ? `・頭に当てた人${stats.heads}人` : ''}\n#賽銭遠投`;
}
