'use strict';
// ---------- math + random ----------
let _seed = 20261212;
const rnd = () => { _seed |= 0; _seed = _seed + 0x6D2B79F5 | 0; let t = Math.imul(_seed ^ _seed >>> 15, 1 | _seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const RI = (a, b) => Math.floor(R(a, b + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const MR = (a = 0, b = 1) => a + (b - a) * Math.random();
const mpick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const fwdX = y => Math.sin(y), fwdZ = y => Math.cos(y);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dist2 = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; };

// ---------- canvas textures ----------
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texFrom(c, rep = true) {
  const t = new THREE.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function noise(g, w, h, n, a, cols) {
  for (let i = 0; i < n; i++) { g.globalAlpha = Math.random() * a; g.fillStyle = mpick(cols); const s = Math.random() * 3 + 1; g.fillRect(Math.random() * w, Math.random() * h, s, s); }
  g.globalAlpha = 1;
}
// Facade generator: 4 bays x 4 floors, 128px per bay/floor. Returns {map, lit}.
function facade(kind) {
  const S = 512, B = 128, c = mkCanvas(S, S), g = c.getContext('2d'), lc = mkCanvas(S, S), lg = lc.getContext('2d');
  lg.fillStyle = '#000'; lg.fillRect(0, 0, S, S);
  const lit = (x, y, w, h, p = 0.4, col = '#ffd27a') => { if (Math.random() < p) { lg.fillStyle = col; lg.fillRect(x, y, w, h); } };
  if (kind === 'plaster') {
    g.fillStyle = '#f1ebdf'; g.fillRect(0, 0, S, S);
    noise(g, S, S, 2500, 0.25, ['#cbbfa8', '#e0d5c0', '#b8ab92']);
    for (let i = 0; i < 6; i++) { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(120,100,70,0)'); gr.addColorStop(1, 'rgba(120,100,70,.18)'); g.fillStyle = gr; g.fillRect(Math.random() * S, 0, 20 + Math.random() * 60, S); }
    for (let f = 0; f < 4; f++) {
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, f * B + B - 6, S, 3);
      for (let b = 0; b < 4; b++) {
        const x = b * B + 34, y = f * B + 26, w = 60, h = 74, r = Math.random();
        g.fillStyle = '#d9cdb6'; g.fillRect(x - 6, y - 6, w + 12, h + 10);
        g.fillStyle = '#262b30'; g.fillRect(x, y, w, h);
        if (r < 0.35) { g.fillStyle = mpick(['#5f7f63', '#7b5a3c', '#4d6b7a']); g.fillRect(x, y, w / 2 - 2, h); g.fillRect(x + w / 2 + 2, y, w / 2 - 2, h); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + k * 8 + 4, w, 2); } }
        else { g.fillStyle = 'rgba(160,190,210,.25)'; g.fillRect(x + 4, y + 4, w / 2 - 6, h - 8); lit(x, y, w, h); }
        if (Math.random() < 0.3) { g.fillStyle = '#eeeeea'; g.fillRect(x + 8, y + h + 6, 34, 16); g.fillStyle = '#9a9a96'; g.fillRect(x + 12, y + h + 10, 26, 2); }
        if (Math.random() < 0.25) { g.strokeStyle = '#555'; g.beginPath(); g.moveTo(x - 6, y + h - 4); g.lineTo(x + w + 6, y + h - 4); g.stroke(); for (let k = 0; k < 4; k++) { g.fillStyle = mpick(['#c33', '#36c', '#ec3', '#fff', '#3a3', '#c6c']); g.fillRect(x + k * 16, y + h - 4, 10, 16); } }
      }
    }
  } else if (kind === 'brick') {
    g.fillStyle = '#c4896a'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) for (let x = (y / 8 % 2) * 9; x < S; x += 18) { g.fillStyle = mpick(['#a84a2a', '#b45632', '#9c4326', '#b9603a', '#a3512f']); g.fillRect(x, y, 16, 6); }
    noise(g, S, S, 1500, 0.3, ['#7a3a20', '#d39878']);
    for (let f = 0; f < 4; f++) {
      g.fillStyle = '#a7a196'; g.fillRect(0, f * B, S, 14);
      for (let b = 0; b < 4; b++) {
        g.fillStyle = '#a19b90'; g.fillRect(b * B, 0, 12, S);
        const x = b * B + 34, y = f * B + 28, w = 60, h = 72, r = Math.random();
        g.fillStyle = r < 0.15 ? '#121212' : '#2a2724'; g.fillRect(x, y, w, h);
        if (r > 0.15 && r < 0.45) { g.fillStyle = mpick(['#6b4b2b', '#3e6b52', '#8b8b85']); g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 8; k++) g.fillRect(x, y + k * 9, w, 2); }
        else lit(x, y, w, h, 0.45, '#ffcf6e');
        if (Math.random() < 0.3) { g.strokeStyle = '#333'; g.beginPath(); g.moveTo(x - 10, y + h + 4); g.lineTo(x + w + 10, y + h + 4); g.stroke(); for (let k = 0; k < 5; k++) { g.fillStyle = mpick(['#d33', '#36c', '#fd3', '#eee', '#3a3', '#c6c', '#f80']); g.fillRect(x - 4 + k * 14, y + h + 4, 10, 18); } }
      }
    }
  } else if (kind === 'glass') {
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * B, y = f * B, gr = g.createLinearGradient(x, y, x + B, y + B);
      const l = 0.85 + Math.random() * 0.3;
      gr.addColorStop(0, `rgb(${120 * l},${175 * l},${215 * l})`); gr.addColorStop(1, `rgb(${40 * l},${85 * l},${125 * l})`);
      g.fillStyle = gr; g.fillRect(x, y, B, B);
      lit(x + 6, y + 6, B - 12, B - 12, 0.35, '#fff1c8');
    }
    g.fillStyle = '#dfe8ee'; for (let i = 0; i <= 4; i++) { g.fillRect(i * B - 3, 0, 6, S); g.fillRect(0, i * B - 3, S, 6); }
    g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(Math.random() * S, 0); g.rotate(0.5); g.fillRect(0, -100, 30, S * 1.5); g.restore(); }
  } else if (kind === 'villa') {
    g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, S, S); noise(g, S, S, 800, 0.12, ['#ddd5c5']);
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * B + 14, y = f * B + 18, w = 100, h = 92;
      g.fillStyle = '#d7cfc0'; g.fillRect(x - 4, y - 4, w + 8, h + 8);
      g.fillStyle = '#1e2a33'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(170,210,235,.35)'; g.fillRect(x + 4, y + 4, w / 2 - 6, h - 8);
      g.fillStyle = '#c9c0b0'; g.fillRect(x + w / 2 - 2, y, 4, h);
      lit(x, y, w, h, 0.5, '#ffe2a8');
    }
    g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, 10, 10);
  }
  return { map: texFrom(c), lit: texFrom(lc) };
}
function roadTex() {
  const c = mkCanvas(128, 256), g = c.getContext('2d');
  g.fillStyle = '#3d3c3b'; g.fillRect(0, 0, 128, 256);
  noise(g, 128, 256, 1800, 0.35, ['#555', '#2c2c2c', '#4a4743']);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,25,20,.25)'; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 256, 8 + Math.random() * 14, 5 + Math.random() * 10, 0, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(240,240,230,.75)'; g.fillRect(4, 0, 3, 256); g.fillRect(121, 0, 3, 256);
  g.fillStyle = 'rgba(245,200,60,.85)'; for (let y = 0; y < 256; y += 64) g.fillRect(62, y + 8, 4, 36);
  return texFrom(c);
}
function curbTex() {
  const c = mkCanvas(64, 16), g = c.getContext('2d');
  g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 32, 16); g.fillStyle = '#1b1b1b'; g.fillRect(32, 0, 32, 16);
  g.fillStyle = '#9c9a94'; g.fillRect(0, 0, 2, 2);
  return texFrom(c);
}
function waterTex() {
  const c = mkCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${200 + Math.random() * 55},${230 + Math.random() * 25},255,${Math.random() * 0.5})`; g.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 30, 1.5); }
  for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(0,40,60,.12)'; g.fillRect(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 2); }
  return texFrom(c);
}
const SIGN_CACHE = {};
function signTex(text, bg, fg, w = 512, h = 128, font = 'Lalezar') {
  const k = text + bg + fg + w + h; if (SIGN_CACHE[k]) return SIGN_CACHE[k];
  const c = mkCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = text.split('\n'); const fs = Math.min(h / (lines.length * 1.25), w / (Math.max(...lines.map(l => l.length)) * 0.55));
  g.font = `${fs}px ${font}, Cairo, sans-serif`; g.direction = /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr';
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  const t = texFrom(c, false); SIGN_CACHE[k] = t; return t;
}

// ---------- geometry batching: boxes with world-scaled UVs + vertex colours ----------
const _col = new THREE.Color();
class Batch {
  constructor(tw = 16, th = 14) { this.tw = tw; this.th = th; this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, nx, ny, nz, ua, ub, uc, ud, col) {
    for (const [v, uv] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.u.push(uv[0], uv[1]); this.c.push(col.r, col.g, col.b); }
  }
  box(cx, y0, cz, w, h, d, color, o = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    const tw = o.tw || this.tw, th = o.th || this.th, uo = o.uo || 0, col = _col.set(color).clone();
    const v0 = y0 / th, v1 = y1 / th, ru = o.roof || [0.004, 0.996];
    if (o.sides !== false) {
      const s = (len, a, b, c, dd, nx, nz) => this.quad(a, b, c, dd, nx, 0, nz, [uo, v0], [uo + len / tw, v0], [uo + len / tw, v1], [uo, v1], col);
      s(w, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 1);
      s(w, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, -1);
      s(d, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0);
      s(d, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0);
    }
    const tu = o.topUV ? (x, z) => o.topUV(x, z) : () => ru;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, tu(x0, z1), tu(x1, z1), tu(x1, z0), tu(x0, z0), col);
  }
  geo(geom, m, color) { // merge arbitrary geometry
    const gg = (geom.index ? geom.toNonIndexed() : geom.clone()); gg.applyMatrix4(m);
    const P = gg.attributes.position.array, N = gg.attributes.normal.array, col = _col.set(color);
    for (let i = 0; i < P.length / 3; i++) { this.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); this.n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); this.u.push(0.004, 0.996); this.c.push(col.r, col.g, col.b); }
  }
  mesh(mat, shadow = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
const M4 = new THREE.Matrix4();
const mtx = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));

// ---------- colliders: AABBs in a spatial hash ----------
const COL = {
  cell: 24, map: new Map(), stamp: 0,
  add(b) { if (b.on === undefined) b.on = true; b.h = b.h || 50; b.s = 0;
    for (let i = Math.floor(b.x0 / this.cell); i <= Math.floor(b.x1 / this.cell); i++) for (let j = Math.floor(b.z0 / this.cell); j <= Math.floor(b.z1 / this.cell); j++) {
      const k = i * 4096 + j; let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(b);
    } return b; },
  box(x0, x1, z0, z1, h, extra) { return this.add(Object.assign({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), h }, extra)); },
  query(x, z, r, fn) {
    const s = ++this.stamp;
    for (let i = Math.floor((x - r) / this.cell); i <= Math.floor((x + r) / this.cell); i++) for (let j = Math.floor((z - r) / this.cell); j <= Math.floor((z + r) / this.cell); j++) {
      const a = this.map.get(i * 4096 + j); if (!a) continue;
      for (const b of a) { if (b.s === s || !b.on) continue; b.s = s; fn(b); }
    }
  },
  // push a point {x,z} out of boxes; returns normal of last hit or null
  push(p, r) {
    let hit = null;
    this.query(p.x, p.z, r, b => {
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dz /= d; p.x = cx + dx * r; p.z = cz + dz * r; hit = { x: dx, z: dz, b }; }
      else { // centre inside: push to nearest face
        const o = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
        if (o[1]) p.x = o[1] < 0 ? b.x0 - r : b.x1 + r; else p.z = o[2] < 0 ? b.z0 - r : b.z1 + r; hit = { x: o[1], z: o[2], b };
      }
    });
    return hit;
  },
  inside(x, y, z) { let r = false; this.query(x, z, 0.5, b => { if (!r && x > b.x0 - .4 && x < b.x1 + .4 && z > b.z0 - .4 && z < b.z1 + .4 && y < b.h) r = true; }); return r; },
};

// ---------- audio: everything synthesised ----------
const AU = {
  ctx: null, on: true, master: null, music: null, sfx: null, eng: null, station: 0, step: 0, next: 0, timer: null, noiseBuf: null,
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.7; this.sfx.connect(this.master);
    const n = c.sampleRate; this.noiseBuf = c.createBuffer(1, n, n); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // engine
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 600; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.sfx); o.start();
    this.eng = { o, f, g };
    this.timer = setInterval(() => this.tick(), 30);
  },
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.8 : 0; },
  tone(freq, t, dur, type = 'square', vol = 0.2, dest = this.sfx, slide = 0, filt = 0) {
    const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o; if (filt) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt; o.connect(f); node = f; }
    node.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(t, dur, vol = 0.3, hp = 1000, dest = this.sfx) {
    const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  },
  horn(kind = 'car', vol = 1) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, v = 0.12 * vol;
    if (kind === 'tune') [659, 784, 880, 784, 988].forEach((f, i) => this.tone(f, t + i * 0.09, 0.09, 'square', v, this.sfx, 0, 2500));
    else if (kind === 'donkey') { this.tone(520, t, 0.35, 'sawtooth', v, this.sfx, 300, 1500); this.tone(300, t + 0.35, 0.4, 'sawtooth', v, this.sfx, 520, 1500); }
    else if (kind === 'beep') this.tone(1100, t, 0.18, 'square', v * 0.8, this.sfx, 0, 3000);
    else { const d = kind === 'long' ? 0.6 : 0.32; this.tone(415, t, d, 'square', v, this.sfx, 0, 1800); this.tone(520, t, d, 'square', v, this.sfx, 0, 1800); }
  },
  crash(v = 1) { if (!this.ctx) return; const t = this.ctx.currentTime; this.noise(t, 0.35, 0.5 * v, 300); this.tone(90, t, 0.25, 'sine', 0.4 * v, this.sfx, 40); },
  blip(up = true) { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(up ? 660 : 330, t, 0.08, 'triangle', 0.15); this.tone(up ? 990 : 250, t + 0.08, 0.12, 'triangle', 0.15); },
  cash() { if (!this.ctx) return; const t = this.ctx.currentTime; [1320, 1760, 2093].forEach((f, i) => this.tone(f, t + i * 0.06, 0.12, 'triangle', 0.12)); },
  engine(on, speed, max, kind) {
    if (!this.eng) return; const e = this.eng, t = this.ctx.currentTime, k = Math.abs(speed) / max;
    const base = kind === 'toktok' || kind === 'scooter' ? 70 : kind === 'cart' ? 0 : kind === 'golf' ? 120 : 42;
    e.o.type = kind === 'toktok' || kind === 'scooter' ? 'square' : 'sawtooth';
    e.o.frequency.setTargetAtTime(base + k * (kind === 'toktok' ? 110 : 90), t, 0.08);
    e.f.frequency.setTargetAtTime(400 + k * 1400, t, 0.1);
    e.g.gain.setTargetAtTime(on && base ? 0.05 + k * 0.06 : 0, t, 0.15);
  },
  // radio: 0 off, 1 mahraganat (maqsum, hijaz), 2 Sahel lo-fi
  setStation(s) { this.station = s; this.step = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.05; },
  tick() {
    const c = this.ctx; if (!c || !this.station) return;
    const bpm = this.station === 1 ? 128 : 78, sd = 60 / bpm / 4;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.02;
    while (this.next < c.currentTime + 0.15) { this.play(this.step, this.next); this.next += sd; this.step++; }
  },
  kick(t, v = 0.9) { this.tone(160, t, 0.28, 'sine', v, this.music, 42); },
  play(s, t) {
    const m = this.music, i = s % 16, bar = Math.floor(s / 16);
    if (this.station === 1) {
      // maqsum: D T . T D . T . (eighths) => 16ths at 0,2,6,8,12
      if (i === 0 || i === 8) this.kick(t);
      if (i === 2 || i === 6 || i === 12) { this.noise(t, 0.12, 0.35, 1800, m); this.tone(330, t, 0.07, 'triangle', 0.2, m); }
      if (i % 2 === 1) this.noise(t, 0.03, 0.12, 7000, m);
      if (i === 0 || i === 8) this.tone([73.4, 73.4, 65.4, 77.8][bar % 4] * (i === 8 ? 1 : 1), t, 0.45, 'sine', 0.5, m, 0, 0);
      const hijaz = [293.7, 311.1, 370, 392, 440, 466.2, 523.3, 587.3];
      const mot = [[0, 1, 2, 1, 3, 2, 1, 0], [4, 3, 2, 3, 4, 5, 4, 3], [2, 3, 4, 5, 6, 5, 4, 2], [7, 6, 5, 4, 3, 2, 1, 0]][bar % 4];
      if (i % 2 === 0) { const f = hijaz[mot[i / 2]]; this.tone(f, t, 0.16, 'sawtooth', 0.09, m, f * 1.01, 2400); this.tone(f * 2, t, 0.1, 'square', 0.025, m, 0, 3000); }
    } else if (this.station === 2) {
      if (i === 0 || i === 10) this.kick(t, 0.6);
      if (i === 4 || i === 12) this.noise(t, 0.18, 0.18, 2500, m);
      if (i % 4 === 2) this.noise(t, 0.04, 0.05, 8000, m);
      if (i === 0) { const ch = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]][bar % 4]; ch.forEach(f => this.tone(f, t, 2.6, 'triangle', 0.06, m, 0, 900)); }
      if (i === 6 || i === 14) { const sc = [523.3, 587.3, 659.3, 784, 880]; this.tone(mpick(sc), t, 0.5, 'sine', 0.05, m, 0, 1500); }
      if (Math.random() < 0.3) this.noise(t, 0.02, 0.03, 3000, m);
    }
  },
};
