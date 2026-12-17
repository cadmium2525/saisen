// three.js の場面：拝殿・賽銭箱・人混み・提灯・雪・カメラ
import * as THREE from '../vendor/three.module.min.js';
import { BOX, WALL, ROPES, BELLS, ROOF, roofY, TORII, CROWD, LAUNCH, FENCE_Z } from './layout.js';
import * as TX from './textures.js';
import { mulberry32 } from './rng.js';

const COATS = ['#1d2230', '#2a2a2e', '#3b2f2a', '#4a4038', '#23324a', '#6a2228', '#6b5a46', '#2f3b2f', '#7a6f62', '#191a1f', '#8e2f2f', '#c9c2b2', '#3c3f52', '#55413a', '#b8a890', '#24272c'];
const HAIR = ['#0d0b0a', '#16110e', '#241812', '#2e2520', '#3a2a1f', '#6f6a66', '#0b0b0c'];
const HATS = ['#c0303a', '#efe9de', '#2b3a6b', '#c99a2e', '#3f6b4f', '#7a3d6b'];

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const lowPower = (navigator.hardwareConcurrency || 4) <= 4 || matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower || devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lowPower ? 1.75 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0d1229, 40, 230);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
    this.clock = 0;
    this.uTime = { value: 0 };
    this.reactions = [];
    this.anim = [];
    this.buildLights();
    this.buildSky();
    this.buildGround();
    this.buildShrine();
    this.buildBox();
    this.buildFence();
    this.buildLanterns();
    this.buildTorii();
    this.buildTrees();
    this.buildSnow();
    this.buildAim();
    this.buildPlayer();
    this.buildCoin();
    this.buildAmbientCoins();
    this.cam = { pos: new THREE.Vector3(8, 7, 26), look: new THREE.Vector3(0, 2.5, 0), fov: 50 };
    this.camTarget = { pos: this.cam.pos.clone(), look: this.cam.look.clone(), fov: 50, k: 3 };
    this.wind = { x: 0, z: 0 };
    this.resize();
  }

  // ---------- 光 ----------
  buildLights() {
    const hemi = new THREE.HemisphereLight(0x5a6aa8, 0x2a1c14, 1.15);
    this.scene.add(hemi);
    const moon = new THREE.DirectionalLight(0x9fb2ff, 0.55);
    moon.position.set(-20, 30, 30);
    this.scene.add(moon);
    // 拝殿の明かり（暖色）
    const warm = new THREE.DirectionalLight(0xffb25e, 0.9);
    warm.position.set(0, 6, -10);
    warm.target.position.set(0, 0, 20);
    this.scene.add(warm, warm.target);
    const lamps = [[-2.6, 3.4, 1.4], [2.6, 3.4, 1.4], [0, 2.2, 2.6]];
    for (const [x, y, z] of lamps) {
      const l = new THREE.PointLight(0xffa04a, 14, 16, 1.4);
      l.position.set(x, y, z);
      this.scene.add(l);
    }
  }

  buildSky() {
    const g = new THREE.SphereGeometry(420, 24, 16);
    const m = new THREE.MeshBasicMaterial({ map: TX.skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
    const sky = new THREE.Mesh(g, m);
    this.scene.add(sky);
    this.sky = sky;
    // 星
    const r = mulberry32(99);
    const pos = [];
    for (let i = 0; i < 700; i++) {
      const th = r() * Math.PI * 2, ph = 0.08 + r() * 1.25;
      pos.push(Math.cos(th) * Math.cos(ph) * 400, Math.sin(ph) * 400, Math.sin(th) * Math.cos(ph) * 400);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
    sky.add(stars);
  }

  buildGround() {
    const stone = TX.stoneTexture();
    stone.repeat.set(5, 40);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(11, 140), new THREE.MeshLambertMaterial({ map: stone }));
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0, 66);
    this.scene.add(path);
    const near = TX.stoneTexture();
    near.repeat.set(7, 2);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshLambertMaterial({ map: near }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.002, -0.5);
    this.scene.add(apron);
    const grav = TX.gravelTexture();
    grav.repeat.set(30, 60);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 260), new THREE.MeshLambertMaterial({ map: grav, color: 0x8a8580 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.01, 90);
    this.scene.add(ground);
  }

  // ---------- 拝殿 ----------
  buildShrine() {
    const S = new THREE.Group();
    this.scene.add(S);
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a3520 });
    const darkWood = new THREE.MeshLambertMaterial({ color: 0x2e1a10 });
    const stoneM = new THREE.MeshLambertMaterial({ color: 0x77736c });
    const gold = new THREE.MeshPhongMaterial({ color: 0xd8b25a, emissive: 0x3a2808, shininess: 80, specular: 0xffe7a8 });
    const z0 = WALL.z;
    // 基壇
    const base = new THREE.Mesh(new THREE.BoxGeometry(17, 0.6, 9), stoneM);
    base.position.set(0, 0.3, z0 - 4.5);
    S.add(base);
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.2, 0.3), stoneM);
      st.position.set(0, 0.1 + i * 0.2, z0 - 0.15 - i * 0.3 + 0.3);
      // 階段は賽銭箱の後ろに隠れる
      S.add(st);
    }
    // 縁側
    const floor = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.12, 2.2), wood);
    floor.position.set(0, 0.66, z0 - 1.1);
    S.add(floor);
    // 格子戸（奥に明かり）
    const lat = TX.latticeTexture();
    lat.repeat.set(5, 2);
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 3.4), new THREE.MeshBasicMaterial({ map: lat, color: 0xffffff }));
    doors.position.set(0, 0.72 + 1.7, z0 - 0.05);
    S.add(doors);
    // 柱
    const pillarG = new THREE.CylinderGeometry(0.17, 0.19, 4.6, 12);
    for (const x of [-7.2, -4.6, -2.25, 2.25, 4.6, 7.2]) {
      const p = new THREE.Mesh(pillarG, wood);
      p.position.set(x, 0.6 + 2.3, z0 + 0.12);
      S.add(p);
    }
    // 長押と虹梁
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16, 0.42, 0.34), wood);
    beam.position.set(0, 4.42, z0 + 0.12);
    S.add(beam);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(16, 0.18, 0.3), darkWood);
    beam2.position.set(0, 0.8 + 3.0, z0 + 0.1);
    S.add(beam2);
    // 金具
    for (const x of [-7.2, -4.6, -2.25, 2.25, 4.6, 7.2]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.06), gold);
      k.position.set(x, 4.42, z0 + 0.3);
      S.add(k);
    }
    // 水引幕
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 0.62), new THREE.MeshLambertMaterial({ map: TX.curtainTexture(), side: THREE.DoubleSide }));
    curtain.position.set(0, 3.98, z0 + 0.32);
    S.add(curtain);
    // 屋根
    S.add(this.makeRoof());
    // 軒下の垂木
    const rafterM = new THREE.MeshLambertMaterial({ color: 0x3a2416 });
    for (let x = -7.2; x <= 7.21; x += 0.45) {
      const len = ROOF.zEdge - z0 + 0.4;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, len), rafterM);
      r.position.set(x, roofY((ROOF.zEdge + z0) / 2) - 0.32, (ROOF.zEdge + z0) / 2 - 0.1);
      r.rotation.x = Math.atan(ROOF.slope);
      S.add(r);
    }
    // しめ縄
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const x = -5 + u * 10;
      pts.push(new THREE.Vector3(x, 4.78 - Math.sin(u * Math.PI) * 0.42, z0 + 0.5));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.13, 10), new THREE.MeshLambertMaterial({ map: TX.strawTexture() }));
    S.add(rope);
    const shideM = new THREE.MeshBasicMaterial({ map: TX.shideTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: 0.5, color: 0xd8d4cc });
    this.shide = [];
    for (const u of [0.18, 0.38, 0.62, 0.82]) {
      const p = curve.getPoint(u);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.6), shideM);
      s.position.set(p.x, p.y - 0.42, p.z + 0.02);
      S.add(s);
      this.shide.push(s);
    }
    // 鈴と鈴緒
    const ropeT = TX.ropeTexture();
    const ropeM = new THREE.MeshLambertMaterial({ map: ropeT });
    const bellM = new THREE.MeshPhongMaterial({ color: 0xe1b955, emissive: 0x4a3008, shininess: 120, specular: 0xfff0c0 });
    this.ropes = [];
    ROPES.forEach((r, i) => {
      const g = new THREE.Group();
      g.position.set(r.x, 4.25, r.z);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.25 - BELLS[i].y), darkWood);
      top.position.y = -(4.25 - BELLS[i].y) / 2;
      g.add(top);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(BELLS[i].r, 20, 14), bellM);
      bell.position.y = BELLS[i].y - 4.25;
      g.add(bell);
      const slit = new THREE.Mesh(new THREE.TorusGeometry(BELLS[i].r * 0.98, 0.012, 6, 24), darkWood);
      slit.position.y = bell.position.y - 0.02;
      slit.rotation.x = Math.PI / 2;
      g.add(slit);
      const len = r.y1 - r.y0;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(r.r, r.r * 1.15, len, 10, 1, false), ropeM);
      cord.position.y = (r.y0 + r.y1) / 2 - 4.25;
      g.add(cord);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 10), new THREE.MeshLambertMaterial({ color: 0xc8202a }));
      tassel.position.y = r.y0 - 4.25 - 0.1;
      g.add(tassel);
      S.add(g);
      this.ropes.push({ g, swing: 0, vel: 0 });
    });
    // 大きな提灯（拝殿の左右）
    const bigL = new THREE.MeshBasicMaterial({ map: TX.lanternTexture('献灯') });
    for (const x of [-3.4, 3.4]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 18), bigL);
      l.position.set(x, 3.15, z0 + 0.65);
      S.add(l);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.12, 18), darkWood);
      cap.position.set(x, 3.75, z0 + 0.65);
      S.add(cap);
      const cap2 = cap.clone(); cap2.position.y = 2.55; S.add(cap2);
      this.addGlow(x, 3.15, z0 + 0.75, 3.2, 0.55);
    }
    // 石灯籠
    for (const x of [-6.4, 6.4]) this.makeStoneLantern(S, x, 2.2);
  }

  makeRoof() {
    const g = new THREE.Group();
    // 反りのある屋根面
    const nx = 24, nz = 14;
    const pos = [], idx = [];
    const zFront = ROOF.zEdge + 0.15, zBack = ROOF.zBack;
    for (let j = 0; j <= nz; j++) {
      const v = j / nz;
      const z = zFront + (zBack - zFront) * v;
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const x = -ROOF.hx - 0.4 + (2 * ROOF.hx + 0.8) * u;
        const lift = Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.45 * (1 - v * 0.6);
        pos.push(x, roofY(z) + lift + 0.02, z);
      }
    }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const roofM = new THREE.MeshLambertMaterial({ color: 0x3f5a55, side: THREE.DoubleSide });
    const top = new THREE.Mesh(geo, roofM);
    g.add(top);
    // 瓦の筋
    const lineM = new THREE.MeshLambertMaterial({ color: 0x2c403c });
    for (let x = -ROOF.hx; x <= ROOF.hx; x += 0.55) {
      const len = ROOF.zEdge - ROOF.zBack;
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, len * Math.hypot(1, ROOF.slope)), lineM);
      const zc = (ROOF.zEdge + ROOF.zBack) / 2;
      const u = (x + ROOF.hx) / (2 * ROOF.hx);
      const lift = Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.3;
      s.position.set(x, roofY(zc) + 0.05 + lift, zc);
      s.rotation.x = Math.atan(ROOF.slope);
      g.add(s);
    }
    // 軒先（厚み）と金の縁
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(2 * ROOF.hx + 0.8, 0.32, 0.22), new THREE.MeshLambertMaterial({ color: 0x2b1a10 }));
    fascia.position.set(0, ROOF.y0 - 0.1, ROOF.zEdge + 0.1);
    g.add(fascia);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2 * ROOF.hx + 0.8, 0.06, 0.24), new THREE.MeshPhongMaterial({ color: 0xd8b25a, emissive: 0x3a2808 }));
    trim.position.set(0, ROOF.y0 + 0.07, ROOF.zEdge + 0.12);
    g.add(trim);
    // 破風（正面の三角）
    const ridgeY = roofY(-3.2) + 1.4;
    const shape = new THREE.Shape();
    shape.moveTo(-5.2, 0); shape.quadraticCurveTo(-1.2, 1.8, 0, ridgeY - roofY(-0.5)); shape.quadraticCurveTo(1.2, 1.8, 5.2, 0); shape.lineTo(-5.2, 0);
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x2c1a10, side: THREE.DoubleSide }));
    gable.position.set(0, roofY(-0.5) + 0.2, -0.5);
    g.add(gable);
    const gableTrim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.3, 0, 0), new THREE.Vector3(-2.6, 1.25, 0), new THREE.Vector3(0, ridgeY - roofY(-0.5) + 0.05, 0), new THREE.Vector3(2.6, 1.25, 0), new THREE.Vector3(5.3, 0, 0),
    ]), 40, 0.09, 6), new THREE.MeshPhongMaterial({ color: 0xe3be62, emissive: 0x4a3410 }));
    gableTrim.position.set(0, roofY(-0.5) + 0.2, -0.45);
    g.add(gableTrim);
    // 懸魚（げぎょ）
    const gegyo = new THREE.Mesh(new THREE.CircleGeometry(0.42, 6), new THREE.MeshPhongMaterial({ color: 0xe3be62, emissive: 0x4a3410, side: THREE.DoubleSide }));
    gegyo.position.set(0, roofY(-0.5) + 0.2 + ridgeY - roofY(-0.5) - 0.7, -0.4);
    g.add(gegyo);
    return g;
  }

  makeStoneLantern(parent, x, z) {
    const m = new THREE.MeshLambertMaterial({ color: 0x8a867e });
    const g = new THREE.Group();
    const parts = [
      [new THREE.CylinderGeometry(0.42, 0.5, 0.3, 8), 0.15],
      [new THREE.CylinderGeometry(0.14, 0.16, 1.2, 8), 0.9],
      [new THREE.CylinderGeometry(0.42, 0.3, 0.22, 6), 1.6],
    ];
    for (const [geo, y] of parts) { const p = new THREE.Mesh(geo, m); p.position.y = y; g.add(p); }
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), new THREE.MeshBasicMaterial({ color: 0xffb35a }));
    fire.position.y = 1.95; g.add(fire);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.42, 6), m);
    roof.position.y = 2.38; g.add(roof);
    const tama = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), m);
    tama.position.y = 2.66; g.add(tama);
    g.position.set(x, 0, z);
    parent.add(g);
    this.addGlow(x, 1.95, z, 2.4, 0.5);
  }

  addGlow(x, y, z, size, opacity = 0.6) {
    if (!this.glowMat) this.glowMat = new THREE.SpriteMaterial({ map: TX.glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true });
    const s = new THREE.Sprite(this.glowMat.clone());
    s.material.opacity = opacity;
    s.position.set(x, y, z);
    s.scale.set(size, size, 1);
    this.scene.add(s);
    return s;
  }

  // ---------- 賽銭箱 ----------
  buildBox() {
    const g = new THREE.Group();
    this.scene.add(g);
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a2817 });
    const gold = new THREE.MeshPhongMaterial({ color: 0xd9b25a, emissive: 0x3a2808, shininess: 90, specular: 0xffe7a8 });
    const front = new THREE.MeshLambertMaterial({ map: TX.boxFrontTexture() });
    const { w, d, h, t } = BOX;
    // 正面（奉納）
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), [wood, wood, wood, wood, front, wood]);
    fr.position.set(0, h / 2, d / 2 - t / 2);
    g.add(fr);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wood);
    bk.position.set(0, h / 2, -d / 2 + t / 2);
    g.add(bk);
    for (const sx of [-1, 1]) {
      const sd = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wood);
      sd.position.set(sx * (w / 2 - t / 2), h / 2, 0);
      g.add(sd);
    }
    // 縁の金具
    const rimF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.035, t + 0.04), gold);
    rimF.position.set(0, h, d / 2 - t / 2); g.add(rimF);
    const rimB = rimF.clone(); rimB.position.z = -d / 2 + t / 2; g.add(rimB);
    for (const sx of [-1, 1]) {
      const rs = new THREE.Mesh(new THREE.BoxGeometry(t + 0.04, 0.035, d + 0.04), gold);
      rs.position.set(sx * (w / 2 - t / 2), h, 0); g.add(rs);
      for (const sz of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, h + 0.02, 0.16), gold);
        c.scale.set(0.5, 1, 0.5);
        c.position.set(sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02));
        g.add(c);
      }
    }
    // 脚
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, d + 0.1), wood);
      leg.position.set(sx * (w / 2 - 0.25), 0.04, 0); g.add(leg);
    }
    // 中の硬貨
    const pile = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * t, d - 2 * t), new THREE.MeshBasicMaterial({ map: TX.coinPileTexture(), color: 0x9a8a70 }));
    pile.rotation.x = -Math.PI / 2;
    pile.position.y = 0.42;
    g.add(pile);
    // 桟（奥へ傾いた板）
    const plateM = new THREE.MeshLambertMaterial({ color: 0x6a3a1f });
    const plateG = new THREE.BoxGeometry(w - 2 * t, BOX.barR * 2, BOX.barHalf * 2);
    for (const b of BOX.bars) {
      const p = new THREE.Mesh(plateG, plateM);
      p.position.set(0, b.y, b.z);
      p.rotation.x = -BOX.barTilt;
      g.add(p);
    }
    this.boxGroup = g;
  }

  // ---------- 柵 ----------
  buildFence() {
    const m = new THREE.MeshLambertMaterial({ color: 0x8a6a3a });
    const bamboo = new THREE.MeshLambertMaterial({ color: 0x9aa54a });
    const g = new THREE.Group();
    for (let x = -7.6; x <= 7.61; x += 1.9) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 8), m);
      post.position.set(x, 0.575, FENCE_Z);
      g.add(post);
    }
    for (const y of [0.55, 1.05]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 15.4, 8), bamboo);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, y, FENCE_Z);
      g.add(rail);
    }
    // 紅白の幕
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const x2 = c.getContext('2d');
    for (let i = 0; i < 16; i++) { x2.fillStyle = i % 2 ? '#f4efe6' : '#c8202a'; x2.fillRect(i * 16, 0, 16, 32); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 0.42), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
    cloth.position.set(0, 0.82, FENCE_Z - 0.03);
    g.add(cloth);
    this.scene.add(g);
  }

  // ---------- 参道の提灯・幟 ----------
  buildLanterns() {
    const poleM = new THREE.MeshLambertMaterial({ color: 0x2a1a10 });
    const texts = ['奉納', '献灯', '初詣', '祈願'];
    const lanternMats = texts.map((t) => new THREE.MeshBasicMaterial({ map: TX.lanternTexture(t) }));
    const lg = new THREE.CylinderGeometry(0.3, 0.3, 0.75, 14);
    const poleG = new THREE.CylinderGeometry(0.06, 0.07, 3.6, 6);
    const wireM = new THREE.LineBasicMaterial({ color: 0x1a120c });
    let k = 0;
    for (const side of [-1, 1]) {
      const x = side * 8.6;
      const pts = [];
      for (let z = 4; z < 120; z += 3.2) {
        const pole = new THREE.Mesh(poleG, poleM);
        pole.position.set(x, 1.8, z);
        this.scene.add(pole);
        pts.push(new THREE.Vector3(x, 3.5, z));
        const l = new THREE.Mesh(lg, lanternMats[k++ % lanternMats.length]);
        l.position.set(x, 3.0, z + 1.6);
        this.scene.add(l);
        pts.push(new THREE.Vector3(x, 3.35, z + 1.6));
        if (z < 70) this.addGlow(x, 3.0, z + 1.6, 2.2, 0.45);
      }
      const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM);
      this.scene.add(wire);
    }
    // 幟（風になびく）
    this.nobori = [];
    const nTexts = [['奉納', '#f4efe4', '#1a1a1a', '#c62a22'], ['初詣', '#c62a22', '#fff6e8', '#1d1d1d'], ['縁結', '#f4efe4', '#1a1a1a', '#2b3a6b'], ['開運', '#e7c34a', '#2a1a0a', '#c62a22']];
    const flagG = new THREE.PlaneGeometry(0.7, 2.6, 6, 10);
    flagG.translate(0.35, 0, 0);
    let n = 0;
    for (const side of [-1, 1]) {
      for (let z = 6; z < 96; z += 9) {
        const [t, bg, fg, edge] = nTexts[n++ % nTexts.length];
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5, 6), poleM);
        pole.position.set(side * 9.6, 2.5, z);
        this.scene.add(pole);
        const geo = flagG.clone();
        const flag = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: TX.noboriTexture(t, bg, fg, edge), side: THREE.DoubleSide }));
        flag.position.set(side * 9.6, 3.55, z);
        this.scene.add(flag);
        this.nobori.push({ flag, base: geo.attributes.position.array.slice(), phase: z * 0.7 + side });
      }
    }
  }

  buildTorii() {
    const red = new THREE.MeshLambertMaterial({ color: 0xc23a26 });
    const black = new THREE.MeshLambertMaterial({ color: 0x18120e });
    const g = new THREE.Group();
    for (const p of TORII.pillars) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.9, p.r, p.y1, 16), red);
      c.position.set(p.x, p.y1 / 2, p.z);
      g.add(c);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 1.15, p.r * 1.2, 0.7, 16), black);
      foot.position.set(p.x, 0.35, p.z);
      g.add(foot);
    }
    const [kasagi, nuki] = TORII.boxes;
    // 笠木（両端が反る）
    const kShape = new THREE.Shape();
    kShape.moveTo(-6.4, 0.35); kShape.quadraticCurveTo(0, -0.05, 6.4, 0.35); kShape.lineTo(6.5, 0.75); kShape.quadraticCurveTo(0, 0.45, -6.5, 0.75); kShape.closePath();
    const kGeo = new THREE.ExtrudeGeometry(kShape, { depth: 0.9, bevelEnabled: false });
    kGeo.translate(0, 0, -0.45);
    const kMesh = new THREE.Mesh(kGeo, black);
    kMesh.position.set(0, kasagi.min[1] - 0.05, TORII.z);
    g.add(kMesh);
    const shimaki = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.36, 0.8), red);
    shimaki.position.set(0, kasagi.min[1] + 0.12, TORII.z);
    g.add(shimaki);
    const nk = new THREE.Mesh(new THREE.BoxGeometry(nuki.max[0] - nuki.min[0], nuki.max[1] - nuki.min[1], 0.4), red);
    nk.position.set(0, (nuki.min[1] + nuki.max[1]) / 2, TORII.z);
    g.add(nk);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35), new THREE.MeshLambertMaterial({ map: TX.plaqueTexture() }));
    plaque.position.set(0, 7.0, TORII.z - 0.24);
    plaque.rotation.y = Math.PI;
    g.add(plaque);
    const plaque2 = plaque.clone(); plaque2.position.z = TORII.z + 0.24; plaque2.rotation.y = 0; g.add(plaque2);
    this.scene.add(g);
  }

  buildTrees() {
    const r = mulberry32(21);
    const geo = new THREE.ConeGeometry(1, 1, 7);
    const trunkG = new THREE.CylinderGeometry(0.15, 0.2, 1, 5);
    const n = 140;
    const crowns = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x14231c }), n);
    const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x22160f }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (12 + r() * 30);
      const z = -20 + r() * 160;
      const h = 9 + r() * 12;
      p.set(x, h * 0.55 + 1.5, z); s.set(2.2 + r() * 1.8, h, 2.2 + r() * 1.8);
      m.compose(p, q, s); crowns.setMatrixAt(i, m);
      p.set(x, 1.5, z); s.set(1, 3, 1);
      m.compose(p, q, s); trunks.setMatrixAt(i, m);
    }
    this.scene.add(crowns, trunks);
    // 拝殿の奥の森
    const back = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x101c18 }), 40);
    for (let i = 0; i < 40; i++) {
      const h = 14 + r() * 10;
      p.set(-30 + r() * 60, h * 0.5 + 3, -14 - r() * 20); s.set(3 + r() * 3, h, 3 + r() * 3);
      m.compose(p, q, s); back.setMatrixAt(i, m);
    }
    this.scene.add(back);
  }

  // ---------- 人混み ----------
  // 近く（z < 30）はていねいな形、遠くは軽い形の 2 組に分けて、三角形の数をおさえる
  setCrowd(people) {
    for (const b of this.guardBits || []) this.scene.remove(b);
    this.guardBits = [];
    for (const L of this.crowdLods || []) {
      for (const k of ['body', 'head', 'hat']) { this.scene.remove(L[k]); L[k].geometry.dispose(); }
    }
    this.people = people;
    const n = people.length;
    if (!this.crowdMats) {
      const swayShader = (shader) => {
        shader.uniforms.uTime = this.uTime;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <project_vertex>', `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
            float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.83;
            float sw = max(mvPosition.y, 0.0) * 0.016;
            mvPosition.x += sin(uTime * 1.05 + ph) * sw;
            mvPosition.z += cos(uTime * 0.85 + ph * 1.3) * sw;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;
        `);
      };
      this.crowdMats = ['body', 'head', 'hat'].map(() => {
        const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
        m.onBeforeCompile = swayShader;
        return m;
      });
    }
    const [bodyM, headM, hatM] = this.crowdMats;
    const shapes = [
      { seg: 9, hs: [9, 7], hat: [9, 5] },
      { seg: 6, hs: [6, 4], hat: [6, 3] },
    ];
    const lodOf = (pp) => (pp.z < 30 ? 0 : 1);
    this.crowdLods = shapes.map((sh, li) => {
      const list = people.map((pp, i) => [pp, i]).filter(([pp]) => lodOf(pp) === li);
      const bodyG = new THREE.CylinderGeometry(0.2, 0.17, 1, sh.seg, 1, true);
      bodyG.translate(0, 0.5, 0);
      bodyG.scale(1, 1, 0.8);
      const shoulder = new THREE.SphereGeometry(0.2, sh.seg, li ? 2 : 4, 0, Math.PI * 2, 0, Math.PI / 2);
      shoulder.scale(1, 0.45, 0.8);
      shoulder.translate(0, 1, 0);
      const headG = new THREE.SphereGeometry(0.11, sh.hs[0], sh.hs[1]);
      headG.scale(0.95, 1.08, 1);
      const hatG = new THREE.SphereGeometry(0.125, sh.hat[0], sh.hat[1], 0, Math.PI * 2, 0, Math.PI * 0.55);
      const pom = new THREE.SphereGeometry(0.045, li ? 4 : 6, li ? 3 : 4);
      pom.translate(0, 0.13, 0);
      const cnt = Math.max(1, list.length);
      const hatCnt = list.filter(([pp]) => pp.hat).length;
      return {
        body: new THREE.InstancedMesh(mergeGeos([bodyG, shoulder]), bodyM, cnt),
        head: new THREE.InstancedMesh(headG, headM, cnt),
        hat: new THREE.InstancedMesh(mergeGeos([hatG, pom]), hatM, Math.max(1, hatCnt)),
        list, hatCnt,
      };
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const col = new THREE.Color();
    this.personRef = new Array(n);
    for (const L of this.crowdLods) {
      let hi = 0;
      L.list.forEach(([pp, i], li) => {
        const sc = pp.kid ? 0.78 : 1;
        const bodyH = pp.h - 0.22 * sc;
        e.set(0, pp.yaw, 0); q.setFromEuler(e);
        p.set(pp.x, 0, pp.z); s.set(sc, bodyH - 0.02, sc);
        m.compose(p, q, s); L.body.setMatrixAt(li, m);
        L.body.setColorAt(li, col.set(pp.guard ? '#1b2a52' : COATS[pp.coat % COATS.length]));
        p.set(pp.x, pp.h - 0.11 * sc, pp.z); s.set(sc, sc, sc);
        m.compose(p, q, s); L.head.setMatrixAt(li, m);
        L.head.setColorAt(li, col.set(HAIR[pp.hair % HAIR.length]));
        let hatI = -1;
        if (pp.hat) {
          p.set(pp.x, pp.h - 0.085 * sc, pp.z);
          m.compose(p, q, s); L.hat.setMatrixAt(hi, m);
          L.hat.setColorAt(hi, col.set(HATS[(pp.hat * 3 + pp.coat) % HATS.length]));
          hatI = hi++;
        }
        this.personRef[i] = { L, li, hatI };
        if (pp.guard) {
          // 警備員の帽子と光る誘導棒
          const gs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), new THREE.MeshLambertMaterial({ color: 0x1b2a52 }));
          gs.position.set(pp.x, pp.h - 0.02, pp.z);
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xff5a2a }));
          stick.position.set(pp.x + 0.25, 1.15, pp.z + 0.1);
          stick.rotation.z = 0.6;
          this.scene.add(gs, stick);
          this.guardBits.push(gs, stick);
        }
      });
      L.body.count = L.head.count = L.list.length;
      L.hat.count = L.hatCnt;
      for (const im of [L.body, L.head, L.hat]) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.frustumCulled = false;
        this.scene.add(im);
      }
    }
  }

  // 頭に当たった人がびくっとする
  react(idx) {
    const pp = this.people?.[idx];
    if (!pp) return;
    this.reactions = this.reactions.filter((r) => r.idx !== idx);
    this.reactions.push({ idx, t: 0 });
  }

  updateReactions(dt) {
    if (!this.crowdLods) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    for (const r of this.reactions) {
      r.t += dt;
      const pp = this.people[r.idx];
      const ref = this.personRef[r.idx];
      if (!ref) continue;
      const sc = pp.kid ? 0.78 : 1;
      const u = Math.min(1, r.t / 1.4);
      const dip = Math.sin(Math.min(1, r.t / 0.18) * Math.PI * 0.5) * (1 - u) * 0.07;
      const look = Math.sin(u * Math.PI) * 1.1; // 振り返る
      const tilt = Math.sin(Math.min(1, r.t / 0.15) * Math.PI) * 0.35 * (1 - u);
      e.set(-tilt, pp.yaw + look, 0); q.setFromEuler(e);
      p.set(pp.x, pp.h - 0.11 * sc - dip, pp.z); s.set(sc, sc, sc);
      m.compose(p, q, s);
      ref.L.head.setMatrixAt(ref.li, m);
      ref.L.head.instanceMatrix.needsUpdate = true;
      if (ref.hatI >= 0) {
        p.y = pp.h - 0.085 * sc - dip;
        m.compose(p, q, s);
        ref.L.hat.setMatrixAt(ref.hatI, m);
        ref.L.hat.instanceMatrix.needsUpdate = true;
      }
    }
    this.reactions = this.reactions.filter((r) => r.t < 1.45);
  }

  // ---------- 自分 ----------
  buildPlayer() {
    const g = new THREE.Group();
    const coat = new THREE.MeshLambertMaterial({ color: 0x24375e });
    const bodyG = new THREE.CylinderGeometry(0.21, 0.18, 1.35, 12);
    const body = new THREE.Mesh(bodyG, coat);
    body.position.y = 0.68 + 0.08;
    body.scale.z = 0.8;
    g.add(body);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), coat);
    sh.scale.set(1, 0.45, 0.8);
    sh.position.y = 1.43;
    g.add(sh);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.05, 8, 16), new THREE.MeshLambertMaterial({ color: 0xd9d2c4 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.5;
    g.add(scarf);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshLambertMaterial({ color: 0x1a1210 }));
    head.position.y = 1.63;
    g.add(head);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshLambertMaterial({ color: 0xd8333c }));
    hat.position.y = 1.66;
    g.add(hat);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshLambertMaterial({ color: 0xf4efe6 }));
    pom.position.y = 1.8;
    g.add(pom);
    // 右腕（振りかぶる）
    const arm = new THREE.Group();
    arm.position.set(0.2, 1.42, 0);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 8), coat);
    a.position.y = -0.31;
    arm.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe8c7a8 }));
    hand.position.y = -0.64;
    arm.add(hand);
    arm.rotation.x = 0.1;
    g.add(arm);
    this.player = g;
    this.playerArm = arm;
    this.scene.add(g);
  }

  placePlayer(z) {
    this.player.position.set(LAUNCH.x * 0.4, 0, z);
  }

  // ---------- 硬貨 ----------
  buildCoin() {
    this.coinGroup = new THREE.Group();
    this.scene.add(this.coinGroup);
    this.coinMat = new THREE.MeshPhongMaterial({ color: 0xd9b45a, emissive: 0x332008, shininess: 110, specular: 0xffffff, side: THREE.DoubleSide });
    this.coinMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), this.coinMat);
    this.coinGroup.add(this.coinMesh);
    this.coinGlint = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dotTexture(), color: 0xffe2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }));
    this.coinGroup.add(this.coinGlint);
    this.coinGroup.visible = false;
    // 軌跡
    const N = 48;
    this.trailN = N;
    this.trailPos = new Float32Array(N * 3);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    const tc = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const a = 1 - i / N; tc[i * 3] = 1 * a; tc[i * 3 + 1] = 0.78 * a; tc[i * 3 + 2] = 0.4 * a; }
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    this.scene.add(this.trail);
  }

  setCoin(coin) {
    const r = coin.dia / 2, th = 0.0018;
    let geo;
    if (coin.hole) {
      const rh = coin.hole / 2;
      const pts = [new THREE.Vector2(rh, -th / 2), new THREE.Vector2(r, -th / 2), new THREE.Vector2(r, th / 2), new THREE.Vector2(rh, th / 2), new THREE.Vector2(rh, -th / 2)];
      geo = new THREE.LatheGeometry(pts, 28);
    } else {
      geo = new THREE.CylinderGeometry(r, r, th, 28);
    }
    this.coinMesh.geometry.dispose();
    this.coinMesh.geometry = geo;
    this.coinMat.color.set(coin.tint);
    this.coinMat.emissive.set(coin.tint).multiplyScalar(0.18);
    this.coinGlint.material.color.set(coin.yen === 10 ? 0xffc090 : coin.yen === 1 || coin.yen === 50 || coin.yen === 100 ? 0xe8f0ff : 0xffe2a0);
  }

  showCoin(on) {
    this.coinGroup.visible = on;
    this.trail.visible = on;
  }

  resetTrail(p) {
    for (let i = 0; i < this.trailN; i++) { this.trailPos[i * 3] = p[0]; this.trailPos[i * 3 + 1] = p[1]; this.trailPos[i * 3 + 2] = p[2]; }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  moveCoin(p, t, spin, glint) {
    this.coinGroup.position.set(p[0], p[1], p[2]);
    this.coinMesh.rotation.set(t * spin * 1.7, t * spin * 0.6, t * spin);
    // 小さすぎて見えないので、遠いときは光で示す
    const dist = this.camera.position.distanceTo(this.coinGroup.position);
    const sz = Math.max(0.05, dist * 0.016) * glint;
    this.coinGlint.scale.set(sz, sz, 1);
    const a = this.trailPos;
    a.copyWithin(3, 0, (this.trailN - 1) * 3);
    a[0] = p[0]; a[1] = p[1]; a[2] = p[2];
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  // ---------- まわりの人のお賽銭（にぎやかし） ----------
  buildAmbientCoins() {
    const n = 14;
    this.amb = [];
    const mat = new THREE.SpriteMaterial({ map: TX.dotTexture(), color: 0xffd890, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(mat);
      s.scale.set(0.12, 0.12, 1);
      s.visible = false;
      this.scene.add(s);
      this.amb.push({ s, t: -Math.random() * 6, dur: 1, p0: [0, 0, 0], v: [0, 0, 0] });
    }
    this.ambRng = mulberry32(1234);
  }

  updateAmbient(dt, onLand) {
    const r = this.ambRng;
    for (const a of this.amb) {
      a.t += dt;
      if (a.t < 0) continue;
      if (!a.live) {
        // 前の方の人が投げる
        const z0 = 5.6 + r() * 9, x0 = (r() - 0.5) * 9;
        const tx = (r() - 0.5) * 3, tz = (r() - 0.5) * 0.9;
        const T = 0.6 + z0 * 0.05 + r() * 0.2;
        a.p0 = [x0, 1.9, z0];
        a.v = [(tx - x0) / T, (0.9 - 1.9 + 0.5 * 9.8 * T * T) / T, (tz - z0) / T];
        a.dur = T; a.t = 0; a.live = true; a.s.visible = true;
      }
      const t = a.t;
      a.s.position.set(a.p0[0] + a.v[0] * t, a.p0[1] + a.v[1] * t - 4.9 * t * t, a.p0[2] + a.v[2] * t);
      if (t >= a.dur) {
        a.live = false; a.s.visible = false; a.t = -(0.6 + r() * 3.5);
        onLand?.(a.s.position);
      }
    }
  }

  // ---------- 狙いの輪 ----------
  buildAim() {
    const g = new THREE.Group();
    const ringM = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.36, 40), ringM);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 10;
    g.add(ring);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.22, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    halo.rotation.x = -Math.PI / 2;
    halo.renderOrder = 9;
    g.add(halo);
    this.aimHalo = halo;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), ringM);
    dot.rotation.x = -Math.PI / 2;
    dot.renderOrder = 10;
    g.add(dot);
    const crossM = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.6, depthTest: false });
    for (const r of [0, Math.PI / 2]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.04), crossM);
      c.rotation.x = -Math.PI / 2;
      c.rotation.z = r;
      c.renderOrder = 10;
      g.add(c);
    }
    // 地面までの線
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.4, depthTest: false }));
    line.renderOrder = 10;
    g.add(line);
    this.aimLine = line;
    // 上に浮かぶ矢印（遠くても見える）
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#ffd36a'; x.strokeStyle = '#3a2405'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(8, 10); x.lineTo(56, 10); x.lineTo(32, 56); x.closePath(); x.stroke(); x.fill();
    const pt = new THREE.CanvasTexture(c); pt.colorSpace = THREE.SRGBColorSpace;
    const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, depthTest: false, transparent: true }));
    pin.renderOrder = 11;
    pin.scale.set(0.42, 0.42, 1);
    pin.position.y = 0.75;
    g.add(pin);
    this.aimPin = pin;
    this.aimRingMat = ringM;
    g.visible = false;
    this.aim = g;
    this.scene.add(g);
  }

  setAim(x, z, y, scale, ok) {
    this.aim.position.set(x, y, z);
    this.aimPin.position.y = 0.75 + Math.sin(this.clock * 5) * 0.08;
    this.aimHalo.material.opacity = 0.16 + Math.sin(this.clock * 6) * 0.08;
    this.aim.scale.setScalar(scale);
    this.aimLine.scale.set(1, y / scale, 1);
    this.aimLine.position.y = -y / scale / 2;
    this.aimRingMat.color.set(ok ? 0xffd36a : 0xff5a4a);
    this.aimPin.material.color.set(ok ? 0xffffff : 0xff6a5a);
  }

  // ---------- 雪 ----------
  buildSnow() {
    const n = 900;
    const pos = new Float32Array(n * 3);
    const r = mulberry32(42);
    for (let i = 0; i < n; i++) { pos[i * 3] = (r() - 0.5) * 30; pos[i * 3 + 1] = r() * 14; pos[i * 3 + 2] = (r() - 0.5) * 30; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ map: TX.dotTexture(), color: 0xeef2ff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.snowCenter = new THREE.Vector3();
    this.scene.add(this.snow);
  }

  updateSnow(dt) {
    const a = this.snow.geometry.attributes.position.array;
    const c = this.snowCenter;
    const wx = this.wind.x * 0.6, wz = this.wind.z * 0.6;
    for (let i = 0; i < a.length; i += 3) {
      a[i] += (wx + Math.sin(this.clock * 0.7 + i) * 0.15) * dt;
      a[i + 1] -= 0.7 * dt;
      a[i + 2] += wz * dt;
      if (a[i + 1] < 0) a[i + 1] += 14;
      if (a[i] - c.x > 15) a[i] -= 30; else if (a[i] - c.x < -15) a[i] += 30;
      if (a[i + 2] - c.z > 15) a[i + 2] -= 30; else if (a[i + 2] - c.z < -15) a[i + 2] += 30;
    }
    this.snow.geometry.attributes.position.needsUpdate = true;
    this.snow.position.y = Math.max(0, c.y - 4);
  }

  updateNobori() {
    const ws = Math.hypot(this.wind.x, this.wind.z);
    const dir = Math.atan2(this.wind.z, this.wind.x);
    for (const n of this.nobori) {
      // 竿を軸に、風下へ向ける
      n.flag.rotation.y = -dir + Math.sin(this.clock * 2 + n.phase) * (0.12 + 0.6 / (1 + ws));
      const pos = n.flag.geometry.attributes.position;
      const a = pos.array, b = n.base;
      const amp = 0.04 + ws * 0.02;
      for (let i = 0; i < a.length; i += 3) {
        const u = b[i] / 0.7;
        a[i + 2] = b[i + 2] + Math.sin(this.clock * (3 + ws * 0.6) + n.phase + b[i] * 5 + b[i + 1] * 0.8) * amp * u;
      }
      pos.needsUpdate = true;
    }
  }

  // 鈴緒が揺れる
  swingRope(i, impulse) {
    const r = this.ropes[i];
    if (r) r.vel += impulse;
  }

  updateRopes(dt) {
    for (const r of this.ropes) {
      r.vel += -r.swing * 9 * dt - r.vel * 1.2 * dt;
      r.swing += r.vel * dt;
      r.g.rotation.x = r.swing;
    }
  }

  // ---------- カメラ ----------
  setCam(pos, look, fov, k = 3) {
    this.camTarget.pos.copy(pos);
    this.camTarget.look.copy(look);
    this.camTarget.fov = fov;
    this.camTarget.k = k;
  }

  snapCam() {
    this.cam.pos.copy(this.camTarget.pos);
    this.cam.look.copy(this.camTarget.look);
    this.cam.fov = this.camTarget.fov;
  }

  // 狙うときの望遠：賽銭箱のまわりが画面の幅に収まる
  aimCamera(d) {
    // 人の頭ごしに賽銭箱の上が見える高さ（柵の前の頭を越える角度）
    const back = d + 4;
    const pos = new THREE.Vector3(0.1, 1.1 + back * 0.215, back);
    const dist = Math.hypot(pos.y - 1, back + 0.3);
    const halfW = 4.6 + d * 0.015;
    let vf = 2 * Math.atan(halfW / dist / this.aspect);
    vf = Math.max(2 * Math.atan(3.0 / dist), Math.min(vf, 2 * Math.atan(5.5 / dist)));
    // 下の財布と上の表示をよけて、賽銭箱が少し上に来るように
    const f = this.aspect > 1 ? 0.14 : 0.07;
    const look = new THREE.Vector3(0, 1.0 - 2 * f * dist * Math.tan(vf / 2), -0.3);
    return { pos, look, fov: THREE.MathUtils.radToDeg(vf) };
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.clock += dt;
    this.uTime.value = this.clock;
    const k = 1 - Math.exp(-this.camTarget.k * dt);
    this.cam.pos.lerp(this.camTarget.pos, k);
    this.cam.look.lerp(this.camTarget.look, k);
    this.cam.fov += (this.camTarget.fov - this.cam.fov) * k;
    this.camera.position.copy(this.cam.pos);
    this.camera.lookAt(this.cam.look);
    if (Math.abs(this.camera.fov - this.cam.fov) > 0.001) {
      this.camera.fov = this.cam.fov;
      this.camera.updateProjectionMatrix();
    }
    this.snowCenter.copy(this.cam.look).lerp(this.cam.pos, 0.35);
    this.updateSnow(dt);
    this.updateNobori();
    this.updateRopes(dt);
    this.updateReactions(dt);
    for (const s of this.shide) s.rotation.y = Math.sin(this.clock * 1.7 + s.position.x) * 0.25 + this.wind.x * 0.05;
    this.sky.position.copy(this.camera.position);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  project(v) {
    const p = new THREE.Vector3(v[0], v[1], v[2]).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-p.y * 0.5 + 0.5) * this.canvas.clientHeight, behind: p.z > 1 };
  }
}

// ジオメトリをまとめる（同じ属性のものだけ）
function mergeGeos(geos) {
  const out = new THREE.BufferGeometry();
  const pos = [], nor = [], idx = [];
  let off = 0;
  for (let g of geos) {
    g = g.index ? g : g;
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    if (g.index) for (const i of g.index.array) idx.push(i + off);
    else for (let i = 0; i < p.length / 3; i++) idx.push(i + off);
    off += p.length / 3;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
