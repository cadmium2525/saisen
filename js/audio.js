// 効果音と BGM（音はすべて「かなでる」で作った assets/audio の中のファイル）
const FILES = {
  bgm: 'bgm.mp3',
  crowd: 'crowd.mp3',
  joya: 'joya.mp3',
  throw: 'throw.wav',
  slat0: 'slat0.wav', slat1: 'slat1.wav', slat2: 'slat2.wav',
  rim: 'rim.wav',
  coinin: 'coinin.wav',
  head: 'head.wav',
  body: 'body.wav',
  ground: 'ground.wav',
  wall: 'wall.wav',
  rope: 'rope.wav',
  bell: 'bell.wav',
  roof: 'roof.wav',
  torii: 'torii.wav',
  success: 'success.wav',
  clean: 'clean.wav',
  miss: 'miss.wav',
  clap: 'clap.wav',
  shake: 'shake.wav',
  reveal: 'reveal.wav',
  daikichi: 'daikichi.wav',
  kyo: 'kyo.wav',
  tap: 'tap.wav',
  select: 'select.wav',
  push: 'push.wav',
  far: 'far.wav',
};

export class Audio {
  constructor(base = 'assets/audio/') {
    this.base = base;
    this.buffers = {};
    this.ctx = null;
    this.on = true;
    try { this.on = localStorage.getItem('saisen.sound') !== 'off'; } catch {}
    this.loops = {};
  }

  // ユーザーの操作の中で呼ぶ
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? 1 : 0;
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0.55;
      this.music.connect(this.master);
      this.load();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  async load() {
    const entries = Object.entries(FILES);
    // 短い音を先に
    entries.sort((a, b) => (a[1].endsWith('.mp3') ? 1 : 0) - (b[1].endsWith('.mp3') ? 1 : 0));
    await Promise.all(entries.map(async ([k, f]) => {
      try {
        const res = await fetch(this.base + f);
        const arr = await res.arrayBuffer();
        if (!res.ok) return;
        this.buffers[k] = await new Promise((ok, ng) => {
          const pr = this.ctx.decodeAudioData(arr, ok, ng);
          if (pr && pr.catch) pr.catch(ng);
        });
        if (this.pending?.[k]) { const fn = this.pending[k]; delete this.pending[k]; fn(); }
      } catch (e) { /* 音がなくても遊べる */ }
    }));
  }

  setOn(on) {
    this.on = on;
    try { localStorage.setItem('saisen.sound', on ? 'on' : 'off'); } catch {}
    if (this.master) this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  play(name, { vol = 1, rate = 1, pan = 0, delay = 0 } = {}) {
    if (!this.ctx || !this.on) return;
    const buf = this.buffers[name];
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    let node = g;
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); node = p;
    }
    src.connect(g);
    node.connect(this.sfx);
    src.start(this.ctx.currentTime + delay);
    return src;
  }

  loop(name, vol, bus = 'music') {
    if (!this.ctx) return;
    const start = () => {
      if (this.loops[name]) return;
      const buf = this.buffers[name];
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.6);
      src.connect(g); g.connect(bus === 'music' ? this.music : this.sfx);
      src.start();
      this.loops[name] = { src, g };
    };
    if (this.buffers[name]) start();
    else { this.pending = this.pending || {}; this.pending[name] = start; }
  }

  loopVolume(name, vol, time = 0.5) {
    const l = this.loops[name];
    if (l) l.g.gain.setTargetAtTime(vol, this.ctx.currentTime, time);
  }
}
