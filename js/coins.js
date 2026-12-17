// 財布の中の硬貨。直径・重さは実物（造幣局の公表値）。
// 飛びやすさ（drag）は「重さあたりの面積」から決め、ゲームとして違いがわかるように差を大きくしている。
// 実物の重さあたりの面積：1円 0.31 ／ 5円・10円 0.096 ／ 50円・100円 0.084 ／ 500円 0.078（m²/kg）

export const COINS = [
  { id: 'c1', yen: 1, name: '1円', dia: 0.020, mass: 1.0, hole: 0, drag: 0.0304, face: '#e4e7ea', edge: '#b9bec4', tint: 0xdfe3e8, metal: 'アルミ', note: '軽い。風に流されやすく、遠くへ飛ばない' },
  { id: 'c5', yen: 5, name: '5円', dia: 0.022, mass: 3.75, hole: 0.005, drag: 0.01255, face: '#e6c25e', edge: '#a8842c', tint: 0xd9b45a, metal: '黄銅', note: 'ご縁。入れば得点2倍' },
  { id: 'c10', yen: 10, name: '10円', dia: 0.0235, mass: 4.5, hole: 0, drag: 0.0105, face: '#c97a4a', edge: '#8a4a26', tint: 0xb8693c, metal: '青銅', note: 'ふつう' },
  { id: 'c50', yen: 50, name: '50円', dia: 0.021, mass: 4.0, hole: 0.004, drag: 0.0115, face: '#dfe2e5', edge: '#9aa0a6', tint: 0xd2d6da, metal: '白銅', note: '穴あき。入れば得点1.5倍' },
  { id: 'c100', yen: 100, name: '100円', dia: 0.0226, mass: 4.8, hole: 0, drag: 0.0085, face: '#d8dbde', edge: '#9ca2a8', tint: 0xcfd3d7, metal: '白銅', note: 'よく飛ぶ' },
  { id: 'c500', yen: 500, name: '500円', dia: 0.0265, mass: 7.1, hole: 0, drag: 0.0050, face: '#e6d08e', edge: '#a99052', tint: 0xdcc684, metal: 'ニッケル黄銅', note: 'いちばん飛ぶ。風にも強い。でも500円' },
];

export const coinById = (id) => COINS.find((c) => c.id === id);

// 得点の倍率（穴あき硬貨はご縁）
export function coinMultiplier(coin) {
  if (coin.yen === 5) return 2;
  if (coin.yen === 50) return 1.5;
  return 1;
}
