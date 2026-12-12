'use strict';
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const WHEELG = new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2);
const MC = {};
const mat = c => { let m = MC[c]; if (!m) { m = MC[c] = new THREE.MeshLambertMaterial({ color: c }); m.userData.plain = true; } return m; };
// Merge the plain-coloured box parts of a group into one vertex-coloured mesh (one draw call instead of ~20).
// Animated sub-groups (legs, arms, the donkey) are baked on their own; meshes in `keep` (wheels, sirens) and
// emissive lights stay separate so they can still spin or glow.
const BAKED_M = new THREE.MeshLambertMaterial({ vertexColors: true });
function bake(g, keep = new Set()) {
  const P = [], N = [], C = [];
  for (const ch of g.children.slice()) {
    if (ch.isGroup) { bake(ch, keep); continue; }
    if (!ch.isMesh || keep.has(ch) || !ch.material.userData.plain) continue;
    ch.updateMatrix();
    const gg = ch.geometry.toNonIndexed().applyMatrix4(ch.matrix), p = gg.attributes.position.array, n = gg.attributes.normal.array, c = ch.material.color;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) C.push(c.r, c.g, c.b);
    gg.dispose(); g.remove(ch);
  }
  if (!P.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, BAKED_M); m.castShadow = true; g.add(m);
}
function part(g, c, w, h, d, x, y, z, o = {}) {
  const m = new THREE.Mesh(BOXG, o.mat || mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  m.castShadow = o.shadow !== false; g.add(m); return m;
}
function wheel(g, r, w, x, y, z) { const m = new THREE.Mesh(WHEELG, mat('#1c1c1c')); m.scale.set(w, r, r); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }

// ---------- people ----------
const SKIN = ['#8d5a3b', '#a86b45', '#c58a5c', '#6e4228', '#b97a50', '#d6a27a', '#9c6644'];
function makePerson(o = {}) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const skin = o.skin || mpick(SKIN), legs = [], arms = [];
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 0.12, 0.88, 0); part(p, o.pants || '#33415c', 0.2, 0.86, 0.22, 0, -0.43, 0); part(p, o.shoes || '#222', 0.22, 0.1, 0.3, 0, -0.86, 0.04); g.add(p); legs.push(p); }
  if (o.galabeya) part(g, o.shirt, 0.58, 1.3, 0.34, 0, 0.93, 0); else part(g, o.shirt, 0.52, 0.68, 0.3, 0, 1.22, 0);
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 0.34, 1.5, 0); part(p, o.sleeve || o.shirt, 0.15, 0.6, 0.17, 0, -0.28, 0); part(p, skin, 0.13, 0.12, 0.14, 0, -0.63, 0); g.add(p); arms.push(p); }
  part(g, skin, 0.13, 0.1, 0.13, 0, 1.6, 0);
  part(g, skin, 0.34, 0.36, 0.34, 0, 1.83, 0);
  if (o.hijab) { part(g, o.hijab, 0.4, 0.42, 0.4, 0, 1.85, -0.025); part(g, skin, 0.27, 0.27, 0.04, 0, 1.8, 0.18); part(g, o.hijab, 0.5, 0.26, 0.36, 0, 1.56, 0); }
  else if (o.hair) { part(g, o.hair, 0.36, 0.1, 0.36, 0, 2.04, -0.01); part(g, o.hair, 0.36, o.long ? 0.6 : 0.2, 0.08, 0, o.long ? 1.72 : 1.9, -0.17); }
  if (o.cap) part(g, o.cap, 0.37, 0.1, 0.38, 0, 2.06, 0);
  if (o.glasses) part(g, '#111', 0.3, 0.07, 0.04, 0, 1.87, 0.18);
  else for (const s of [-1, 1]) part(g, '#1a1410', 0.05, 0.05, 0.02, s * 0.08, 1.87, 0.175, { shadow: false });
  if (o.mustache) part(g, '#2b1d14', 0.17, 0.045, 0.03, 0, 1.75, 0.175, { shadow: false });
  if (o.bag) part(g, o.bag, 0.08, 0.3, 0.25, 0.36, 1.0, 0);
  bake(g);
  return { g, legs, arms };
}
function masrLook() {
  const r = Math.random();
  if (r < 0.28) return { galabeya: true, shirt: mpick(['#8a7a65', '#5d6d7e', '#e6e2d3', '#7b8f6a', '#3e4a5c', '#a39272']), cap: Math.random() < .4 ? '#e9e4d8' : null, hair: '#1d1510', mustache: Math.random() < .7, pants: '#3a3a3a' };
  if (r < 0.62) { const c = mpick(['#2b2b33', '#4a3b5c', '#3d4b3a', '#5a3a2e', '#1f2f4a', '#6b5a4a']); return { hijab: mpick(['#1a1a1a', '#7b2d3b', '#2b4c7e', '#d4a5a5', '#4a6b4a', '#c79a3b', '#6a4c93', '#e9d8c4']), shirt: c, pants: c, galabeya: Math.random() < .6, bag: Math.random() < .5 ? mpick(['#5a3a2a', '#222']) : null }; }
  return { shirt: mpick(['#c0392b', '#2c3e50', '#7f8c8d', '#d35400', '#16a085', '#f1f1f1', '#34495e', '#8e6e53']), pants: mpick(['#33415c', '#2d2d2d', '#4b3b2a', '#556b2f']), hair: '#1a120c', mustache: Math.random() < .35 };
}
function egyptLook() {
  const r = Math.random(), pastel = ['#f5f5f5', '#ffd1dc', '#b5e3d8', '#f2e8cf', '#cfe0f5', '#e8e0f5', '#ffffff', '#1c1c1c'];
  if (r < 0.25) return { hijab: mpick(['#efe6da', '#c9b8a6', '#9fb7c9', '#e8c4c4']), shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#2a2a2a', '#9fb7c9']), glasses: Math.random() < .7, bag: '#c8a27a', skin: mpick(SKIN.slice(2)) };
  if (r < 0.55) return { hair: mpick(['#3b2414', '#6b4423', '#b08850']), long: true, shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#ffffff', '#2a2a2a']), glasses: Math.random() < .8, bag: mpick(['#c8a27a', '#1a1a1a', '#f0e0d0']), skin: mpick(SKIN.slice(2)) };
  return { hair: mpick(['#1a120c', '#3b2414']), shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#d8cdb8', '#26324a']), glasses: Math.random() < .6, cap: Math.random() < .3 ? '#ffffff' : null, shoes: '#f4f4f4', skin: mpick(SKIN.slice(1)) };
}
function seat(p) { p.legs.forEach(l => l.rotation.x = -1.45); p.arms.forEach(a => a.rotation.x = -1.0); }

// ---------- vehicles (local forward = +z) ----------
const glassM = new THREE.MeshLambertMaterial({ color: '#22303a' }); glassM.userData.plain = true;
const lightM = new THREE.MeshLambertMaterial({ color: '#fff6c8', emissive: '#fff2b0', emissiveIntensity: 0.3 });
const tailM = new THREE.MeshLambertMaterial({ color: '#b01010', emissive: '#ff2020', emissiveIntensity: 0.4 });
function lights(g, w, y, zf, zb) { for (const s of [-1, 1]) { part(g, 0, 0.3, 0.18, 0.06, s * w, y, zf, { mat: lightM, shadow: false }); part(g, 0, 0.26, 0.14, 0.06, s * w, y, zb, { mat: tailM, shadow: false }); } }
function sedanBody(g, lower, upper, o = {}) {
  const W = []; part(g, lower, 1.76, 0.62, 4.2, 0, 0.66, 0);
  part(g, upper, 1.56, 0.55, 2.1, 0, 1.24, -0.25);
  part(g, 0, 1.58, 0.4, 1.8, 0, 1.25, -0.25, { mat: glassM, shadow: false });
  part(g, 0, 1.4, 0.42, 0.05, 0, 1.22, 0.82, { mat: glassM, shadow: false, rx: -0.35 });
  part(g, '#888', 1.8, 0.14, 0.12, 0, 0.42, 2.12); part(g, '#888', 1.8, 0.14, 0.12, 0, 0.42, -2.12);
  lights(g, 0.62, 0.78, 2.11, -2.11);
  for (const [x, z] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) W.push(wheel(g, 0.34, 0.24, x, 0.34, z));
  return W;
}
const VDEF = {
  toktok: { name: { ar: 'توك توك', en: 'Toktok' }, max: 15, acc: 8, turn: 2.7, w: 1.4, len: 2.7, cam: 6.5, horn: 'tune', cruise: 8, eg: -0.5,
    build(g, o) { const c = o.color || mpick(['#b3202a', '#1f4fa3', '#7d1e6e', '#1a7a4c', '#d98a1e', '#c2185b']); const W = [];
      part(g, '#222', 1.1, 0.18, 2.4, 0, 0.42, 0); part(g, c, 1.36, 0.95, 1.5, 0, 1.0, -0.4); part(g, c, 0.7, 0.85, 0.7, 0, 0.88, 0.9);
      part(g, '#141414', 1.48, 0.08, 2.5, 0, 2.0, -0.1); for (const [x, z] of [[-0.68, 1.1], [0.68, 1.1], [-0.68, -1.15], [0.68, -1.15]]) part(g, '#141414', 0.06, 1.0, 0.06, x, 1.5, z);
      part(g, 0, 0.95, 0.55, 0.04, 0, 1.55, 1.12, { mat: glassM, shadow: false });
      for (let i = 0; i < 9; i++) part(g, ['#ffd400', '#00c853', '#ff1744', '#2979ff'][i % 4], 0.14, 0.14, 0.04, -0.64 + i * 0.16, 1.88, 1.16, { shadow: false });
      part(g, '#ffd400', 1.38, 0.12, 1.52, 0, 0.62, -0.4); part(g, 0, 0.18, 0.12, 0.05, 0, 1.15, 1.26, { mat: lightM, shadow: false });
      W.push(wheel(g, 0.3, 0.16, 0, 0.3, 1.0), wheel(g, 0.3, 0.16, -0.62, 0.3, -0.85), wheel(g, 0.3, 0.16, 0.62, 0.3, -0.85));
      return { wheels: W, rider: [0, 0.98, 0.45] }; } },
  microbus: { name: { ar: 'ميكروباص', en: 'Microbus' }, max: 22, acc: 6, turn: 1.5, w: 2.0, len: 5.0, cam: 10, horn: 'long', cruise: 13, eg: -0.4,
    build(g, o) { const W = [];
      part(g, '#f1f1ec', 2.0, 1.7, 5.0, 0, 1.3, 0); part(g, 0, 2.03, 0.62, 3.9, 0, 1.78, -0.35, { mat: glassM, shadow: false }); part(g, 0, 1.75, 0.66, 0.05, 0, 1.75, 2.51, { mat: glassM, shadow: false });
      part(g, o.stripe || '#1e5aa8', 2.04, 0.16, 5.04, 0, 1.06, 0); part(g, '#9a9a96', 2.04, 0.22, 0.14, 0, 0.55, 2.5); part(g, '#9a9a96', 2.04, 0.22, 0.14, 0, 0.55, -2.5);
      part(g, '#555', 1.7, 0.1, 3, 0, 2.22, -0.5); for (const x of [-0.8, 0.8]) part(g, '#555', 0.06, 0.25, 3, x, 2.3, -0.5);
      lights(g, 0.75, 0.85, 2.51, -2.51);
      for (const [x, z] of [[-0.95, 1.65], [0.95, 1.65], [-0.95, -1.65], [0.95, -1.65]]) W.push(wheel(g, 0.38, 0.26, x, 0.38, z));
      return { wheels: W }; } },
  taxi: { name: { ar: 'تاكسي أبيض وإسود', en: 'Black & white taxi' }, max: 27, acc: 9, turn: 1.9, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 12, eg: -0.2,
    build(g) { const W = sedanBody(g, '#151515', '#151515'); part(g, '#f4f4f4', 1.79, 0.5, 1.9, 0, 0.7, -0.1); part(g, '#f4f4f4', 0.5, 0.2, 0.3, 0, 1.6, -0.3); return { wheels: W }; } },
  sedan: { name: { ar: 'عربية ١٢٨', en: 'Old "128" sedan' }, max: 25, acc: 8, turn: 1.9, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 11, eg: -0.15,
    build(g, o) { const c = o.color || mpick(['#c9b37a', '#6d8fa8', '#8a2c2c', '#dcdcdc', '#3f5e3a', '#b8862f', '#5b5b8f']); return { wheels: sedanBody(g, c, c) }; } },
  suv: { name: { ar: 'جيب فخم', en: 'Luxury SUV' }, max: 38, acc: 14, turn: 2.0, w: 2.0, len: 4.8, cam: 9, horn: 'car', cruise: 11, eg: 0.8,
    build(g, o) { const c = o.color || mpick(['#0d0d0d', '#ffffff', '#1e2a38']); const W = [];
      part(g, c, 1.96, 0.95, 4.7, 0, 0.98, 0); part(g, c, 1.9, 0.85, 3.1, 0, 1.88, -0.45); part(g, 0, 1.93, 0.6, 2.9, 0, 1.9, -0.45, { mat: glassM, shadow: false });
      part(g, 0, 1.7, 0.62, 0.05, 0, 1.88, 1.12, { mat: glassM, shadow: false }); part(g, '#c9c9c9', 1.5, 0.4, 0.06, 0, 1.05, 2.36);
      part(g, '#1a1a1a', 0.2, 0.9, 0.9, 0, 1.3, -2.45, { ry: Math.PI / 2 }); lights(g, 0.72, 1.1, 2.36, -2.36);
      for (const [x, z] of [[-0.98, 1.55], [0.98, 1.55], [-0.98, -1.55], [0.98, -1.55]]) W.push(wheel(g, 0.46, 0.32, x, 0.46, z));
      return { wheels: W }; } },
  golf: { name: { ar: 'عربية جولف', en: 'Golf cart' }, max: 11, acc: 6, turn: 2.6, w: 1.3, len: 2.5, cam: 6.5, horn: 'beep', cruise: 6, eg: 0.6,
    build(g) { const W = []; part(g, '#f4f4f0', 1.2, 0.5, 2.3, 0, 0.6, 0); part(g, '#2a2a2a', 1.1, 0.5, 0.5, 0, 1.0, -0.3); part(g, '#f4f4f0', 1.3, 0.06, 2.1, 0, 2.05, -0.1);
      for (const [x, z] of [[-0.58, 0.85], [0.58, 0.85], [-0.58, -0.95], [0.58, -0.95]]) { part(g, '#bbb', 0.05, 1.45, 0.05, x, 1.35, z); W.push(wheel(g, 0.24, 0.18, x, 0.24, z)); }
      return { wheels: W, rider: [-0.25, 1.0, 0.0] }; } },
  cart: { name: { ar: 'عربية كارو', en: 'Donkey cart' }, max: 7, acc: 3, turn: 1.8, w: 1.7, len: 4.6, cam: 8, horn: 'donkey', cruise: 4, eg: -1,
    build(g) { const W = [];
      part(g, '#8a6239', 1.6, 0.14, 2.4, 0, 0.95, -0.6); for (const s of [-1, 1]) part(g, '#6b4a2b', 0.08, 0.35, 2.4, s * 0.78, 1.2, -0.6);
      for (const s of [-1, 1]) part(g, '#6b4a2b', 0.07, 0.07, 2.2, s * 0.45, 0.98, 1.4);
      W.push(wheel(g, 0.6, 0.1, -0.88, 0.6, -0.8), wheel(g, 0.6, 0.1, 0.88, 0.6, -0.8));
      for (let k = 0; k < 4; k++) part(g, mpick(['#3a9a3a', '#e8c440', '#d33', '#2a7']), 0.3, 0.3, 0.3, R(-.5, .5), 1.17, R(-1.4, 0));
      const d = new THREE.Group(); d.position.set(0, 0, 1.9); g.add(d);
      part(d, '#8b8580', 0.5, 0.55, 1.15, 0, 1.05, 0); part(d, '#8b8580', 0.28, 0.5, 0.3, 0, 1.4, 0.65, { rx: -0.6 }); part(d, '#7a746e', 0.26, 0.24, 0.45, 0, 1.6, 0.88);
      for (const s of [-1, 1]) part(d, '#6a645e', 0.06, 0.35, 0.08, s * 0.1, 1.9, 0.72);
      const legs = []; for (const [x, z] of [[-0.17, 0.42], [0.17, 0.42], [-0.17, -0.42], [0.17, -0.42]]) { const l = new THREE.Group(); l.position.set(x, 0.8, z); part(l, '#7a746e', 0.11, 0.8, 0.11, 0, -0.4, 0); d.add(l); legs.push(l); }
      return { wheels: W, rider: [0, 1.4, 0.4], legs }; } },
  scooter: { name: { ar: 'موتوسيكل دليفري', en: 'Delivery scooter' }, max: 24, acc: 10, turn: 2.9, w: 0.8, len: 1.9, cam: 5.8, horn: 'beep', cruise: 10, eg: -0.2,
    build(g) { const W = []; part(g, '#d22f27', 0.34, 0.4, 1.3, 0, 0.6, 0); part(g, '#d22f27', 0.4, 0.7, 0.3, 0, 0.9, 0.55, { rx: 0.25 }); part(g, '#222', 0.7, 0.05, 0.05, 0, 1.3, 0.6);
      part(g, '#e8a33d', 0.55, 0.5, 0.5, 0, 1.15, -0.55); part(g, '#222', 0.3, 0.1, 0.6, 0, 0.84, -0.1);
      W.push(wheel(g, 0.3, 0.12, 0, 0.3, 0.72), wheel(g, 0.3, 0.12, 0, 0.3, -0.62)); return { wheels: W, rider: [0, 0.95, -0.05] }; } },
  police: { name: { ar: 'عربية شرطة', en: 'Police car' }, max: 30, acc: 11, turn: 2.1, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 12, eg: 0,
    build(g) { const W = sedanBody(g, '#f4f4f4', '#f4f4f4'); part(g, '#1e3f8a', 1.79, 0.2, 4.22, 0, 0.72, 0);
      const r = part(g, 0, 0.4, 0.16, 0.3, -0.25, 1.6, -0.25, { mat: new THREE.MeshLambertMaterial({ color: '#d00', emissive: '#f00', emissiveIntensity: 1 }) });
      const b = part(g, 0, 0.4, 0.16, 0.3, 0.25, 1.6, -0.25, { mat: new THREE.MeshLambertMaterial({ color: '#00d', emissive: '#03f', emissiveIntensity: 1 }) });
      return { wheels: W, siren: [r, b] }; } },
};

class Vehicle {
  constructor(scene, type, x, z, yaw, o = {}) {
    this.type = type; this.d = VDEF[type]; this.g = new THREE.Group(); this.g.rotation.order = 'YXZ';
    Object.assign(this, this.d.build(this.g, o));
    bake(this.g, new Set([...this.wheels, ...(this.siren || [])]));
    this.pos = V3(x, groundY(x, z), z); this.yaw = yaw; this.speed = 0; this.ai = null; this.driver = null; this.stun = 0; this.honkT = 0; this.wait = 0; this.ghost = 0;
    this.cr = (this.d.len / 2 + this.d.w / 2) / 2;
    scene.add(this.g); this.sync(0);
  }
  sync(dt) {
    const fx = fwdX(this.yaw), fz = fwdZ(this.yaw), hl = this.d.len * 0.4;
    const yf = groundY(this.pos.x + fx * hl, this.pos.z + fz * hl), yb = groundY(this.pos.x - fx * hl, this.pos.z - fz * hl);
    const ty = Math.max((yf + yb) / 2, groundY(this.pos.x, this.pos.z) * 0.9);
    this.pos.y = dt ? lerp(this.pos.y, ty, Math.min(1, dt * 14)) : ty;
    this.g.position.copy(this.pos); this.g.rotation.y = this.yaw; this.g.rotation.x = -Math.atan2(yf - yb, hl * 2);
    if (dt) { for (const w of this.wheels) w.rotation.x += this.speed * dt / w.scale.y;
      if (this.legs) { this.lp = (this.lp || 0) + Math.abs(this.speed) * dt * 3; this.legs.forEach((l, i) => l.rotation.x = Math.sin(this.lp + (i % 2 ? Math.PI : 0) + (i > 1 ? 1 : 0)) * Math.min(0.6, Math.abs(this.speed) * 0.2)); }
      if (this.siren) { const k = Math.floor(performance.now() / 180) % 2; this.siren[0].material.emissiveIntensity = k ? 1.4 : 0.1; this.siren[1].material.emissiveIntensity = k ? 0.1 : 1.4; } }
  }
  circles() { const fx = fwdX(this.yaw), fz = fwdZ(this.yaw), o = Math.max(0, this.d.len / 2 - this.d.w / 2); return [[this.pos.x + fx * o, this.pos.z + fz * o], [this.pos.x - fx * o, this.pos.z - fz * o]]; }
  addDriver(look) { if (!this.rider) return; const p = makePerson(look); seat(p); p.g.position.set(this.rider[0], this.rider[1] - 0.88, this.rider[2]); this.g.add(p.g); this.driverMesh = p; }
  dropDriver() { if (this.driverMesh) { this.g.remove(this.driverMesh.g); this.driverMesh = null; } }
}

class Ped {
  constructor(scene, zone, look) {
    this.zone = zone; this.p = makePerson(look || (zone === 'egypt' ? egyptLook() : masrLook())); this.g = this.p.g; scene.add(this.g);
    this.pos = V3(); this.yaw = 0; this.state = 'walk'; this.ph = MR(0, 6); this.speed = MR(1.0, 1.5); this.vel = V3(); this.t = 0; this.pause = 0; this.mode = 'rect'; this.saidT = 0;
  }
  placeRect(r) {
    const l = MR(-0.9, 0.9); this.rect = { x0: r.x0 + l, x1: r.x1 - l, z0: r.z0 + l, z1: r.z1 - l, zone: r.zone }; this.mode = 'rect';
    this.per = 2 * ((this.rect.x1 - this.rect.x0) + (this.rect.z1 - this.rect.z0)); this.s = MR(0, this.per); this.dir = Math.random() < .5 ? 1 : -1;
    const p = this.rp(this.s); this.pos.set(p.x, groundY(p.x, p.z), p.z); this.state = 'walk'; this.g.rotation.x = 0;
  }
  placeArea(a) { this.mode = 'area'; this.area = a; this.pos.set(MR(a.x0, a.x1), 0, MR(a.z0, a.z1)); this.tgt = null; this.state = 'walk'; this.g.rotation.x = 0; }
  rp(s) {
    const r = this.rect, w = r.x1 - r.x0, d = r.z1 - r.z0; s = ((s % this.per) + this.per) % this.per;
    if (s < w) return { x: r.x0 + s, z: r.z0 }; s -= w; if (s < d) return { x: r.x1, z: r.z0 + s }; s -= d; if (s < w) return { x: r.x1 - s, z: r.z1 }; s -= w; return { x: r.x0, z: r.z1 - s };
  }
  knock(vx, vz) { if (this.state === 'down' || this.state === 'static') return false; this.state = 'down'; this.vel.set(vx, 0, vz); this.t = 2.6; this.g.rotation.x = 0; return true; }
  update(dt) {
    const P = this.p; this.saidT -= dt;
    if (this.state === 'down') {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.vel.multiplyScalar(Math.max(0, 1 - 4 * dt)); COL.push(this.pos, 0.35);
      this.g.rotation.x = lerp(this.g.rotation.x, -1.5, Math.min(1, dt * 10)); this.t -= dt;
      if (this.t < 0) { this.state = 'up'; this.t = 0.7; if (this.onUp) this.onUp(this); }
    } else if (this.state === 'up') {
      this.g.rotation.x = lerp(this.g.rotation.x, 0, Math.min(1, dt * 6)); this.t -= dt;
      if (this.t < 0) { this.state = 'walk'; this.g.rotation.x = 0; if (this.mode === 'rect') this.s = this.nearestS(); }
    } else if (this.state === 'static') {
      this.ph += dt * 2; P.arms[0].rotation.x = Math.sin(this.ph) * 0.15; P.arms[1].rotation.x = -0.2 + Math.sin(this.ph * 1.3) * 0.25;
    } else {
      let moving = true;
      if (this.pause > 0) { this.pause -= dt; moving = false; }
      else if (Math.random() < dt * 0.04) this.pause = MR(1.5, 5);
      if (moving) {
        let tx, tz;
        if (this.mode === 'rect') { this.s += this.dir * this.speed * dt; const p = this.rp(this.s + this.dir * 1.2); tx = p.x; tz = p.z; }
        else { if (!this.tgt || dist2(this.pos, this.tgt) < 1) this.tgt = { x: MR(this.area.x0, this.area.x1), z: MR(this.area.z0, this.area.z1) }; tx = this.tgt.x; tz = this.tgt.z; }
        const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz) || 1, sp = this.speed * (d > 3 ? 1.6 : 1);
        this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt;
        this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
        this.ph += dt * this.speed * 5.5;
      }
      const a = moving ? Math.sin(this.ph) * 0.55 : 0;
      P.legs[0].rotation.x = a; P.legs[1].rotation.x = -a; P.arms[0].rotation.x = -a * 0.8; P.arms[1].rotation.x = a * 0.8;
    }
    this.pos.y = groundY(this.pos.x, this.pos.z);
    this.g.position.copy(this.pos); this.g.rotation.y = this.yaw;
  }
  nearestS() { let best = 0, bd = 1e9; for (let s = 0; s < this.per; s += 2) { const p = this.rp(s), d = (p.x - this.pos.x) ** 2 + (p.z - this.pos.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; }
}
