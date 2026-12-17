// キャンバスで描くテクスチャ（画像ファイルを使わない）
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32 } from './rng.js';

const JP_SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP","Source Han Serif JP",serif';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function tex(c, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// 石畳
export function stoneTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  const r = mulberry32(7);
  g.fillStyle = '#2a2826'; g.fillRect(0, 0, 512, 512);
  let y = 0;
  while (y < 512) {
    const h = 56 + r() * 40;
    let x = -r() * 60;
    while (x < 512) {
      const w = 70 + r() * 70;
      const v = 88 + r() * 34;
      g.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      g.fillRect(x + 3, y + 3, w - 6, h - 6);
      // まだら
      for (let k = 0; k < 18; k++) {
        g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,240'},${0.04 + r() * 0.05})`;
        g.beginPath();
        g.arc(x + r() * w, y + r() * h, 3 + r() * 10, 0, Math.PI * 2);
        g.fill();
      }
      x += w;
    }
    y += h;
  }
  return tex(c, { repeat: [1, 1] });
}

// 玉砂利
export function gravelTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const r = mulberry32(11);
  g.fillStyle = '#6d6a64'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + r() * 90;
    g.fillStyle = `rgb(${v},${v},${v - 6})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 1 + r() * 2.2, 1 + r() * 1.8, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, { repeat: [1, 1] });
}

// 拝殿の格子戸（奥に明かり）
export function latticeTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffd99a'); grad.addColorStop(1, '#f0a24c');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#3a2414';
  for (let i = 0; i <= 256; i += 21) { g.fillRect(i - 2, 0, 4, 256); g.fillRect(0, i - 2, 256, 4); }
  g.fillStyle = '#2a170c';
  g.fillRect(0, 0, 256, 8); g.fillRect(0, 248, 256, 8);
  return tex(c, { repeat: [1, 1] });
}

// 水引幕（紫の幕に白い紋）
export function curtainTexture() {
  const c = canvas(1024, 128), g = c.getContext('2d');
  g.fillStyle = '#3f2266'; g.fillRect(0, 0, 1024, 128);
  // ひだ
  for (let x = 0; x < 1024; x += 32) {
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(x, 0, 32, 128);
  }
  g.fillStyle = '#e9e3f2';
  for (let k = 0; k < 4; k++) {
    const cx = 128 + k * 256, cy = 64;
    g.save(); g.translate(cx, cy);
    g.strokeStyle = '#efe9f6'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 40, 0, Math.PI * 2); g.stroke();
    // 菊の花びら
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8);
      g.beginPath(); g.ellipse(0, -21, 5.5, 13, 0, 0, Math.PI * 2); g.fill();
    }
    g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  return tex(c);
}

// 賽銭箱の正面「奉納」
export function boxFrontTexture() {
  const c = canvas(1024, 288), g = c.getContext('2d');
  const r = mulberry32(3);
  g.fillStyle = '#3b2213'; g.fillRect(0, 0, 1024, 288);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '120,70,40'},${0.12 + r() * 0.12})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    const y = r() * 288;
    g.moveTo(0, y);
    g.bezierCurveTo(300, y + (r() - 0.5) * 20, 700, y + (r() - 0.5) * 20, 1024, y + (r() - 0.5) * 12);
    g.stroke();
  }
  // 金の縁
  g.strokeStyle = '#d9b25a'; g.lineWidth = 10; g.strokeRect(18, 18, 988, 252);
  g.strokeStyle = 'rgba(217,178,90,0.5)'; g.lineWidth = 3; g.strokeRect(34, 34, 956, 220);
  g.fillStyle = '#f0cf78';
  g.font = `bold 170px ${JP_SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8;
  g.fillText('奉　納', 512, 152);
  return tex(c);
}

// 箱の中に見える硬貨の山
export function coinPileTexture() {
  const c = canvas(512, 256), g = c.getContext('2d');
  const r = mulberry32(5);
  g.fillStyle = '#120a05'; g.fillRect(0, 0, 512, 256);
  const cols = ['#c9a24c', '#b5683c', '#c8ccd0', '#e0e3e6', '#d4b96c'];
  for (let i = 0; i < 420; i++) {
    const x = r() * 512, y = r() * 256, rad = 6 + r() * 5;
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.globalAlpha = 0.45 + r() * 0.4;
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  return tex(c);
}

// 鈴緒（紅白と五色のより紐）
export function ropeTexture() {
  const c = canvas(64, 256), g = c.getContext('2d');
  const cols = ['#c8202a', '#f4efe6', '#5a2a86', '#f4efe6', '#c8202a', '#e8c23a', '#f4efe6', '#2a7a4a'];
  for (let i = -8; i < 24; i++) {
    g.fillStyle = cols[((i % cols.length) + cols.length) % cols.length];
    g.beginPath();
    g.moveTo(0, i * 16); g.lineTo(64, i * 16 - 40); g.lineTo(64, i * 16 - 24); g.lineTo(0, i * 16 + 16);
    g.fill();
  }
  return tex(c, { repeat: [1, 6] });
}

// しめ縄
export function strawTexture() {
  const c = canvas(128, 64), g = c.getContext('2d');
  g.fillStyle = '#c9ad6e'; g.fillRect(0, 0, 128, 64);
  for (let i = -4; i < 12; i++) {
    g.strokeStyle = 'rgba(90,64,24,0.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 40, 64); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(i * 16 + 6, 0); g.lineTo(i * 16 + 46, 64); g.stroke();
  }
  return tex(c, { repeat: [14, 1] });
}

// 紙垂（しで）
export function shideTexture() {
  const c = canvas(64, 128), g = c.getContext('2d');
  g.fillStyle = '#fbf8f0';
  g.beginPath();
  g.moveTo(20, 0); g.lineTo(44, 0); g.lineTo(44, 30); g.lineTo(58, 30); g.lineTo(58, 62);
  g.lineTo(34, 62); g.lineTo(34, 92); g.lineTo(50, 92); g.lineTo(50, 128); g.lineTo(26, 128);
  g.lineTo(26, 96); g.lineTo(10, 96); g.lineTo(10, 64); g.lineTo(28, 64); g.lineTo(28, 34); g.lineTo(20, 34);
  g.closePath(); g.fill();
  return tex(c);
}

// 提灯
export function lanternTexture(text = '奉納') {
  const c = canvas(256, 256), g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#b0281c'); grad.addColorStop(0.5, '#ff6a3a'); grad.addColorStop(1, '#b0281c');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#1b0d08'; g.fillRect(0, 0, 256, 26); g.fillRect(0, 230, 256, 26);
  g.strokeStyle = 'rgba(80,10,0,0.35)'; g.lineWidth = 2;
  for (let y = 34; y < 228; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.fillStyle = '#1c0b06';
  g.font = `bold 64px ${JP_SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text];
  chars.forEach((ch, i) => g.fillText(ch, 128, 128 + (i - (chars.length - 1) / 2) * 70));
  return tex(c);
}

// 幟（のぼり）
export function noboriTexture(text, bg = '#f4efe4', fg = '#1a1a1a', edge = '#c62a22') {
  const c = canvas(128, 512), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 128, 512);
  g.fillStyle = edge; g.fillRect(0, 0, 128, 40); g.fillRect(0, 0, 14, 512);
  g.fillStyle = fg;
  g.font = `bold 80px ${JP_SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text];
  chars.forEach((ch, i) => g.fillText(ch, 70, 110 + i * 92));
  return tex(c);
}

// 夜空
export function skyTexture() {
  const c = canvas(16, 512), g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#04060f');
  grad.addColorStop(0.45, '#0b1230');
  grad.addColorStop(0.62, '#1a2148');
  grad.addColorStop(0.72, '#2a2340');
  grad.addColorStop(1, '#120f1c');
  g.fillStyle = grad; g.fillRect(0, 0, 16, 512);
  return tex(c);
}

// ぼんやりした光
export function glowTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,220,160,1)');
  grad.addColorStop(0.25, 'rgba(255,170,90,0.55)');
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

export function dotTexture() {
  const c = canvas(64, 64), g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return tex(c);
}

// 鳥居の扁額
export function plaqueTexture() {
  const c = canvas(128, 192), g = c.getContext('2d');
  g.fillStyle = '#16120e'; g.fillRect(0, 0, 128, 192);
  g.strokeStyle = '#d4af5a'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 180);
  g.fillStyle = '#e2c172';
  g.font = `bold 58px ${JP_SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('縁', 64, 66); g.fillText('宮', 64, 132);
  return tex(c);
}
