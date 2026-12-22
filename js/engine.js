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
// colour canvases are sRGB; data canvases (none yet) would stay NoColorSpace
function texFrom(c, rep = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
function noise(g, w, h, n, a, cols, smin = 1, smax = 4) {
  for (let i = 0; i < n; i++) { g.globalAlpha = Math.random() * a; g.fillStyle = mpick(cols); const s = smin + Math.random() * (smax - smin); g.fillRect(Math.random() * w, Math.random() * h, s, s); }
  g.globalAlpha = 1;
}
const rgba = (r, gg, b, a) => `rgba(${r | 0},${gg | 0},${b | 0},${a})`;
// grime: vertical rain streaks + darker base, the look of every Cairo facade after one winter
function grime(g, S, n = 14, a = 0.16) {
  for (let i = 0; i < n; i++) { const x = Math.random() * S, w = 6 + Math.random() * 40, y0 = Math.random() * S * 0.8, gr = g.createLinearGradient(0, y0, 0, y0 + 80 + Math.random() * 260);
    gr.addColorStop(0, rgba(70, 55, 40, a)); gr.addColorStop(1, rgba(70, 55, 40, 0)); g.fillStyle = gr; g.fillRect(x, y0, w, S); }
}
// a lit room seen from the street: brighter near the ceiling lamp, sometimes a curtain, a TV or someone at the window
function litRoom(lg, x, y, w, h) {
  const tv = Math.random() < 0.1, c = tv ? '#7fb0ff' : mpick(['#ffc978', '#ffd796', '#ffe2b0', '#ffbe66', '#e6f3ff']), d = new THREE.Color(c).multiplyScalar(0.3).getStyle();
  const gr = lg.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, c); gr.addColorStop(1, d); lg.fillStyle = gr; lg.fillRect(x, y, w, h);
  if (Math.random() < 0.45) { lg.fillStyle = mpick(['rgba(120,50,20,.55)', 'rgba(150,110,60,.5)', 'rgba(60,80,60,.55)']); const cw = w * (0.25 + Math.random() * 0.2); lg.fillRect(x, y, cw, h); if (Math.random() < 0.5) lg.fillRect(x + w - cw, y, cw, h); }
  if (Math.random() < 0.16) { const px = x + w * (0.35 + Math.random() * 0.3), s = h / 9; lg.fillStyle = '#1a0e06'; lg.beginPath(); lg.arc(px, y + h - s * 4.6, s, 0, 7); lg.fill(); lg.fillRect(px - s * 1.6, y + h - s * 3.5, s * 3.2, s * 3.5); }
  lg.fillStyle = 'rgba(0,0,0,.55)'; lg.fillRect(x + w / 2 - 0.5, y, 1, h);
}
// a window with frame, recess shadow and either glass, shutters (sheesh) or a dark opening
function cairoWindow(g, lg, x, y, w, h, o) {
  const k = o.k || 4; // px per lit px
  g.fillStyle = o.frame || '#d8cdb6'; g.fillRect(x - 8, y - 8, w + 16, h + 14);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 8, y + h + 2, w + 16, 4); // sill shadow
  g.fillStyle = o.sill || '#e9e1cf'; g.fillRect(x - 12, y + h + 2, w + 24, 6);
  const r = Math.random(), litP = o.lit ?? 0.68;
  if (r < (o.shutter ?? 0.4)) { // wooden louvred shutters, sometimes one leaf open
    const sc = mpick(o.shutters || ['#56745a', '#7b5a3c', '#4d6b7a', '#8a6a3a', '#5d5d4f']); const open = Math.random() < 0.3;
    g.fillStyle = '#1d2226'; g.fillRect(x, y, w, h);
    for (const [lx, lw] of open ? [[x, w / 2 - 2]] : [[x, w / 2 - 2], [x + w / 2 + 2, w / 2 - 2]]) {
      g.fillStyle = sc; g.fillRect(lx, y, lw, h);
      for (let k2 = 6; k2 < h - 4; k2 += 9) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(lx + 3, y + k2, lw - 6, 3); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(lx + 3, y + k2 + 3, lw - 6, 1); }
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(lx, y, 3, h);
    }
    if (open && Math.random() < litP * 0.6) { lg.fillStyle = mpick(['#ffd590', '#e8f4ff']); lg.fillRect((x + w / 2) / k, y / k, (w / 2) / k, h / k); }
  } else if (r < (o.shutter ?? 0.4) + (o.dark ?? 0)) { g.fillStyle = '#141414'; g.fillRect(x, y, w, h); }
  else { // glass with sky reflection
    const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h); gr.addColorStop(0, '#8fa9b8'); gr.addColorStop(0.5, '#3a4a55'); gr.addColorStop(1, '#232b31');
    g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = o.mullion || '#c8c4ba'; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.33, w, 3);
    if (Math.random() < 0.35) { g.fillStyle = mpick(['rgba(240,236,225,.85)', 'rgba(210,190,150,.8)', 'rgba(170,40,40,.6)']); g.fillRect(x + 3, y + 3, w * R(0.2, 0.45), h - 6); } // curtain
    if (Math.random() < litP) litRoom(lg, x / k, y / k, w / k, h / k);
  }
  if (Math.random() < (o.ac ?? 0.25)) { // split AC unit + drip stain
    const ax = x + R(-6, w - 40), ay = y + h + 14; g.fillStyle = '#efefe9'; g.fillRect(ax, ay, 52, 30); g.fillStyle = '#bdbdb5'; for (let k2 = 0; k2 < 5; k2++) g.fillRect(ax + 4, ay + 5 + k2 * 5, 30, 2);
    g.beginPath(); g.arc(ax + 43, ay + 15, 7, 0, 7); g.fillStyle = '#9a9a92'; g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ax, ay + 30, 52, 3);
    const gr = g.createLinearGradient(0, ay + 30, 0, ay + 150); gr.addColorStop(0, 'rgba(60,50,40,.3)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(ax + 30, ay + 30, 8, 120);
  }
  if (Math.random() < (o.laundry ?? 0.15)) { g.strokeStyle = '#444'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 10, y + h + 4); g.lineTo(x + w + 10, y + h + 4); g.stroke();
    for (let k2 = 0; k2 < 6; k2++) { g.fillStyle = mpick(['#c33', '#36c', '#ec3', '#fff', '#3a3', '#c6c', '#f80', '#222']); g.fillRect(x - 4 + k2 * (w / 5), y + h + 4, w / 7, R(18, 30)); } }
}
// Facades: 4 bays x 4 floors (16 m x 14 m). Colour at 1024 px, emissive window map at 256 px.
function facade(kind) {
  const S = 1024, B = 256, c = mkCanvas(S, S), g = c.getContext('2d'), lc = mkCanvas(S / 4, S / 4), lg = lc.getContext('2d');
  lg.fillStyle = '#000'; lg.fillRect(0, 0, S / 4, S / 4);
  if (kind === 'plaster') {
    g.fillStyle = '#f3ede2'; g.fillRect(0, 0, S, S);
    noise(g, S, S, 9000, 0.22, ['#cbbfa8', '#e0d5c0', '#b8ab92', '#fffaf0'], 1, 5);
    for (let i = 0; i < 10; i++) { g.fillStyle = rgba(150, 130, 100, 0.07); g.fillRect(Math.random() * S, Math.random() * S, 80 + Math.random() * 200, 60 + Math.random() * 160); } // patched plaster
    grime(g, S);
    for (let f = 0; f < 4; f++) {
      g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, f * B + B - 14, S, 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, f * B + B - 8, S, 3);
      for (let b = 0; b < 4; b++) cairoWindow(g, lg, b * B + 70, f * B + 50, 116, 150, { shutter: 0.38 });
    }
  } else if (kind === 'classic') { // khedivial: arched tall windows, pilasters, cornices
    g.fillStyle = '#efe0bf'; g.fillRect(0, 0, S, S); noise(g, S, S, 7000, 0.18, ['#d8c49a', '#f7ecd2', '#c9b183'], 1, 4); grime(g, S, 10, 0.12);
    for (let f = 0; f < 4; f++) {
      g.fillStyle = '#e2cfa6'; g.fillRect(0, f * B + B - 22, S, 18); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, f * B + B - 4, S, 4); g.fillStyle = '#fbf2dc'; g.fillRect(0, f * B + B - 22, S, 4);
      for (let b = 0; b < 4; b++) {
        const x = b * B + 82, y = f * B + 40, w = 92, h = 168;
        g.fillStyle = '#e6d3aa'; g.fillRect(b * B + 4, f * B, 18, B - 22); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(b * B + 22, f * B, 4, B - 22);
        g.fillStyle = '#dcc596'; g.beginPath(); g.moveTo(x - 14, y + h + 8); g.lineTo(x - 14, y + 30); g.arc(x + w / 2, y + 30, w / 2 + 14, Math.PI, 0); g.lineTo(x + w + 14, y + h + 8); g.fill();
        g.fillStyle = '#1b2024'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + 30); g.arc(x + w / 2, y + 30, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.fill();
        const sc = mpick(['#3f6b4f', '#4e7a5c', '#6b4a30']); g.fillStyle = sc; g.fillRect(x + 3, y + 30, w / 2 - 5, h - 32); g.fillRect(x + w / 2 + 2, y + 30, w / 2 - 5, h - 32);
        for (let k = y + 36; k < y + h - 4; k += 9) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + 6, k, w - 12, 3); }
        if (Math.random() < 0.58) { g.fillStyle = '#1b2024'; g.fillRect(x + w / 2 + 2, y + 30, w / 2 - 5, h - 32); lg.fillStyle = '#ffd796'; lg.fillRect((x + w / 2) / 4, (y + 30) / 4, w / 8, (h - 32) / 4); }
        g.fillStyle = '#2a2a2a'; g.fillRect(x - 18, y + h - 34, w + 36, 4); for (let k = x - 16; k < x + w + 18; k += 9) g.fillRect(k, y + h - 34, 2, 38); // iron railing
      }
    }
  } else if (kind === 'brick') { // red brick infill in a grey concrete frame
    g.fillStyle = '#8d8a83'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 14) for (let x = (y / 14 % 2) * 16; x < S; x += 32) { g.fillStyle = mpick(['#a84a2a', '#b45632', '#9c4326', '#b9603a', '#a3512f', '#c06a44']); g.fillRect(x + 1, y + 1, 29, 11); }
    noise(g, S, S, 5000, 0.3, ['#7a3a20', '#d39878', '#5a5550'], 1, 4);
    for (let f = 0; f < 4; f++) {
      g.fillStyle = '#9d9a92'; g.fillRect(0, f * B, S, 26);
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, f * B + 26, S, 4);
      for (let b = 0; b < 4; b++) {
        g.fillStyle = '#a19d94'; g.fillRect(b * B, 0, 24, S); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(b * B + 24, 0, 4, S);
        cairoWindow(g, lg, b * B + 82, f * B + 62, 104, 132, { frame: '#9a958b', sill: '#a8a399', shutter: 0.3, dark: 0.18, ac: 0.18, lit: 0.68, mullion: '#b9bcc0', laundry: 0.25 });
      }
    }
    grime(g, S, 8, 0.12);
  } else if (kind === 'glass') {
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * B, y = f * B, gr = g.createLinearGradient(x, y, x + B * 0.6, y + B), l = 0.85 + Math.random() * 0.3;
      gr.addColorStop(0, `rgb(${150 * l},${195 * l},${225 * l})`); gr.addColorStop(0.55, `rgb(${70 * l},${115 * l},${150 * l})`); gr.addColorStop(1, `rgb(${35 * l},${60 * l},${85 * l})`);
      g.fillStyle = gr; g.fillRect(x, y, B, B);
      if (Math.random() < 0.4) { lg.fillStyle = mpick(['#fff1c8', '#e9f4ff', '#ffe0a8']); lg.fillRect(x / 4 + 2, y / 4 + 2, B / 4 - 4, B / 4 - 4); }
    }
    g.fillStyle = '#e4ebef'; for (let i = 0; i <= 8; i++) { g.fillRect(i * B / 2 - 3, 0, 6, S); } for (let i = 0; i <= 4; i++) g.fillRect(0, i * B - 6, S, 12);
    g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 5; i++) { g.save(); g.translate(Math.random() * S, 0); g.rotate(0.5); g.fillRect(0, -200, 50, S * 1.6); g.restore(); }
  } else if (kind === 'villa') {
    g.fillStyle = '#f8f6f0'; g.fillRect(0, 0, S, S); noise(g, S, S, 2000, 0.08, ['#ddd5c5']);
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * B + 26, y = f * B + 34, w = 204, h = 186;
      if (b === 1) { g.fillStyle = '#9a6a42'; g.fillRect(b * B, f * B, B, B); for (let k = 0; k < B; k += 16) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(b * B + k, f * B, 3, B); } continue; } // timber cladding
      g.fillStyle = '#e2dccf'; g.fillRect(x - 6, y - 6, w + 12, h + 12);
      const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#a9c6d6'); gr.addColorStop(0.5, '#3c5362'); gr.addColorStop(1, '#1c2a33');
      g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = '#2b2b2b'; g.fillRect(x + w / 2 - 3, y, 6, h);
      if (Math.random() < 0.55) { lg.fillStyle = '#ffe2a8'; lg.fillRect(x / 4, y / 4, w / 4, h / 4); }
    }
  }
  return { map: texFrom(c), lit: texFrom(lc) };
}
// Ground-floor shopfronts: 8 shops x 4 m, 3.5 m tall (32 m x 3.5 m). Signs, open shops and rolled-down shutters.
const SHOP_NAMES = [['كشري', '#c8102e', '#fff'], ['فول وطعمية', '#1d6b3a', '#ffe9a8'], ['صيدلية', '#0b7a5a', '#fff'], ['موبايلات', '#e30613', '#fff'], ['مكوجي', '#2a4d8f', '#fff'], ['حلاق', '#111', '#f2c14e'],
  ['عصير قصب', '#3d8b2f', '#fff'], ['بقالة', '#f2c14e', '#7a1010'], ['دروس خصوصية', '#fff', '#c8102e'], ['تكييفات', '#0d5ea8', '#fff'], ['حلواني', '#8b1d5c', '#fff'], ['ملابس', '#5b2b82', '#fff'],
  ['سنترال', '#2a2a2a', '#fff'], ['أسماك', '#0f6e8c', '#fff'], ['عطارة', '#6b3e1e', '#f6d08a'], ['ميكانيكي', '#333', '#ffcc00'], ['كوافير', '#d23f88', '#fff'], ['خردوات', '#795548', '#fff'],
  ['مكتبة', '#264653', '#fff'], ['جزارة', '#9b2226', '#fff'], ['فطاطري', '#e76f51', '#fff'], ['حواوشي', '#bc4749', '#fff'], ['أدوات منزلية', '#3d5a80', '#fff'], ['تموين', '#6a994e', '#fff']];
function shopTex() {
  const order = SHOP_NAMES.slice().sort(() => Math.random() - 0.5), W = 2048, H = 224, c = mkCanvas(W, H), g = c.getContext('2d'), lc = mkCanvas(W / 4, H / 4), lg = lc.getContext('2d'), sw = W / 8;
  lg.fillStyle = '#000'; lg.fillRect(0, 0, W / 4, H / 4);
  g.fillStyle = '#cfc6b4'; g.fillRect(0, 0, W, H);
  const lits = [], sy0 = 68;
  for (let i = 0; i < 8; i++) {
    const x = i * sw, [name, bg, fg] = order[i];
    g.fillStyle = '#b9b0a0'; g.fillRect(x, 0, 10, H); // pier between shops
    g.fillStyle = bg; g.fillRect(x + 14, 8, sw - 28, 52); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(x + 15, 9, sw - 30, 50);
    g.fillStyle = fg; g.font = `40px Lalezar, Cairo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(name, x + sw / 2, 36, sw - 44);
    const sy = 68, sh = H - sy; let open = false;
    if (Math.random() < 0.38) { // rolled-down shutter
      g.fillStyle = mpick(['#8e9193', '#7c8a84', '#9a8f80', '#6f7f8f']); g.fillRect(x + 14, sy, sw - 28, sh);
      for (let k = sy; k < H; k += 7) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 14, k, sw - 28, 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 14, k + 2, sw - 28, 1); }
      g.save(); g.globalAlpha = 0.7; g.strokeStyle = mpick(['#1d3557', '#c1121f', '#2b9348', '#111']); g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + 40 + k * 30 + R(-8, 8), sy + 60 + R(-20, 20)); g.stroke(); g.restore();
    } else { // open: dim interior + shelves of colourful goods + strip light
      g.fillStyle = '#2b2622'; g.fillRect(x + 14, sy, sw - 28, sh);
      for (let s = 0; s < 4; s++) { const yy = sy + 14 + s * 34; g.fillStyle = '#5a4a3a'; g.fillRect(x + 20, yy + 24, sw - 40, 4);
        for (let k = x + 22; k < x + sw - 26; k += 10) { g.fillStyle = mpick(['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#ffffff', '#8ac926', '#ff595e']); g.fillRect(k, yy + 8 + R(0, 8), 8, 16); } }
      g.fillStyle = '#f2efe8'; g.fillRect(x + 30, sy + 4, sw - 60, 4);
      open = true;
      if (Math.random() < 0.5) { g.fillStyle = '#d8d8d8'; g.fillRect(x + sw - 70, sy + 40, 40, sh - 40); g.fillStyle = '#c8102e'; g.fillRect(x + sw - 70, sy + 40, 40, 16); } // drinks fridge
    }
    lits.push([x, open]);
  }
  // night glow: the sign and the open shop's own interior, brightened (not a flat white panel)
  for (const [x, open] of lits) {
    lg.drawImage(c, x + 14, 8, sw - 28, 52, (x + 14) / 4, 2, (sw - 28) / 4, 13);
    if (!open) { const gr = lg.createLinearGradient(0, sy0 / 4, 0, H / 4); gr.addColorStop(0, 'rgba(170,110,60,.8)'); gr.addColorStop(1, 'rgba(60,34,16,.5)'); lg.fillStyle = gr; lg.fillRect((x + 14) / 4, sy0 / 4, (sw - 28) / 4, (H - sy0) / 4); }
    if (open) { lg.drawImage(c, x + 14, sy0, sw - 28, H - sy0, (x + 14) / 4, sy0 / 4, (sw - 28) / 4, (H - sy0) / 4);
      lg.save(); lg.globalCompositeOperation = 'screen'; lg.fillStyle = mpick(['rgba(255,236,200,.5)', 'rgba(220,240,255,.5)']); lg.fillRect((x + 14) / 4, sy0 / 4, (sw - 28) / 4, (H - sy0) / 4); lg.restore(); }
  }
  noise(g, W, H, 3000, 0.15, ['#000', '#fff'], 1, 3);
  return { map: texFrom(c), lit: texFrom(lc) };
}
function roadTex() {
  const W = 512, H = 512, c = mkCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#403f3d'; g.fillRect(0, 0, W, H);
  noise(g, W, H, 14000, 0.35, ['#5a5856', '#2c2c2b', '#4d4a46', '#6a6864'], 1, 3);
  for (let i = 0; i < 5; i++) { g.fillStyle = rgba(25, 25, 25, 0.22); const w = R(40, 140), h = R(30, 120); g.fillRect(R(0, W - w), R(0, H - h), w, h); } // patches
  for (let i = 0; i < 9; i++) { g.fillStyle = rgba(15, 12, 10, 0.25); g.beginPath(); g.ellipse(R(60, W - 60), Math.random() * H, R(8, 26), R(5, 16), 0, 0, 7); g.fill(); } // oil
  g.strokeStyle = 'rgba(20,20,20,.5)'; g.lineWidth = 1.5; for (let i = 0; i < 7; i++) { g.beginPath(); let x = Math.random() * W, y = Math.random() * H; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += R(-20, 20); y += R(5, 25); g.lineTo(x, y); } g.stroke(); } // cracks
  for (const tx of [W * 0.3, W * 0.7]) { g.fillStyle = 'rgba(25,25,25,.18)'; g.fillRect(tx - 22, 0, 44, H); } // tyre tracks
  g.fillStyle = 'rgba(235,235,225,.55)'; g.fillRect(10, 0, 6, H); g.fillRect(W - 16, 0, 6, H);
  for (let y = 0; y < H; y += 128) { g.fillStyle = 'rgba(240,240,232,.8)'; g.fillRect(W / 2 - 4, y + 20, 8, 70); }
  noise(g, W, H, 2500, 0.25, ['#403f3d'], 2, 6); // wear the paint
  const t = texFrom(c, true, 16); return t;
}
function tileTex() { // sidewalk interlock tiles
  const S = 256, c = mkCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#8d877d'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 32) for (let x = (y / 32 % 2) * 16; x < S + 16; x += 32) { g.fillStyle = mpick(['#bdb5a8', '#c7bfb1', '#b3ab9d', '#a59a8a', '#c0a99a']); g.fillRect(x - 15, y + 1, 30, 30); }
  noise(g, S, S, 2500, 0.25, ['#6d675e', '#d6cfc2'], 1, 3);
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(60,50,40,.15)'; g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, R(10, 30), R(6, 20), 0, 0, 7); g.fill(); }
  return texFrom(c);
}
function grassTex() { // mowing stripes: the compound flex
  const S = 256, c = mkCanvas(S, S), g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#7fb25e' : '#8fc06a'; g.fillRect(0, i * 32, S, 32); }
  noise(g, S, S, 9000, 0.3, ['#5f9443', '#a3d07c', '#6fa34f'], 1, 2);
  return texFrom(c);
}
function curbTex() {
  const c = mkCanvas(64, 16), g = c.getContext('2d');
  g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 32, 16); g.fillStyle = '#1b1b1b'; g.fillRect(32, 0, 32, 16);
  noise(g, 64, 16, 120, 0.3, ['#777', '#ccc'], 1, 2);
  return texFrom(c);
}
function blobTex() { // soft contact shadow / light pool
  const c = mkCanvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#737373'); gr.addColorStop(1, '#000'); // alphaMap reads G, so encode in RGB
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return texFrom(c, false);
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
  const t = texFrom(c, false, 4); SIGN_CACHE[k] = t; return t;
}

// ---------- geometry batching: boxes with world-scaled UVs, vertex colours and baked contact AO ----------
const _col = new THREE.Color(), _cB = new THREE.Color();
class Batch {
  constructor(tw = 16, th = 14) { this.tw = tw; this.th = th; this.p = []; this.n = []; this.u = []; this.c = []; }
  // cs: optional per-vertex colours [ca, cb, cc, cd]
  quad(a, b, c, d, nx, ny, nz, ua, ub, uc, ud, col, cs) {
    const C = cs || [col, col, col, col];
    for (const [v, uv, cc] of [[a, ua, C[0]], [b, ub, C[1]], [c, uc, C[2]], [a, ua, C[0]], [c, uc, C[2]], [d, ud, C[3]]]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.u.push(uv[0], uv[1]); this.c.push(cc.r, cc.g, cc.b); }
  }
  box(cx, y0, cz, w, h, d, color, o = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    const tw = o.tw || this.tw, th = o.th || this.th, uo = o.uo || 0, col = _col.set(color).clone();
    const ru = o.roof || [0.004, 0.996];
    if (o.sides !== false) {
      // contact AO: walls standing on the ground darken towards their foot over the first ~3 m
      const ao = o.ao ?? (y0 < 0.4 && h > 2.2), ya = ao ? y0 + Math.min(h, 3.2) : y0, dark = _cB.copy(col).multiplyScalar(0.52).clone();
      const s = (len, a, b, c, dd, nx, nz) => {
        const seg = (ylo, yhi, cl, ch) => this.quad([a[0], ylo, a[2]], [b[0], ylo, b[2]], [c[0], yhi, c[2]], [dd[0], yhi, dd[2]], nx, 0, nz, [uo, ylo / th], [uo + len / tw, ylo / th], [uo + len / tw, yhi / th], [uo, yhi / th], col, [cl, cl, ch, ch]);
        if (ao) { seg(y0, ya, dark, col); if (y1 > ya + 1e-3) seg(ya, y1, col, col); } else seg(y0, y1, col, col);
      };
      s(w, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 1);
      s(w, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, -1);
      s(d, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0);
      s(d, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0);
    }
    if (o.top === false) return;
    const tu = o.topUV ? (x, z) => o.topUV(x, z) : () => ru;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, tu(x0, z1), tu(x1, z1), tu(x1, z0), tu(x0, z0), col);
  }
  // one vertical face from (x0,z0) to (x1,z1), facing normal (nx,nz)
  face(x0, z0, x1, z1, y0, y1, nx, nz, color, uo = 0) {
    const len = Math.hypot(x1 - x0, z1 - z0), col = _col.set(color).clone();
    this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], nx, 0, nz, [uo, y0 / this.th], [uo + len / this.tw, y0 / this.th], [uo + len / this.tw, y1 / this.th], [uo, y1 / this.th], col);
  }
  geo(geom, m, color) { // merge arbitrary geometry
    const gg = (geom.index ? geom.toNonIndexed() : geom.clone()); gg.applyMatrix4(m);
    const P = gg.attributes.position.array, N = gg.attributes.normal.array, U = gg.attributes.uv, col = _col.set(color);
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
