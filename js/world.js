'use strict';
// ---------- City layout ----------
// North = -z (the sea). The Nile runs north-south at x∈[-35,35]. West: Masr. East: the corniche strip, then the compound wall ("Egypt").
const WD = {
  RXM: [-400, -330, -260, -190, -120, -50],
  ZS: [-390, -350, -280, -210, -140, -70, 0, 70, 140, 210, 280, 350],
  ZE: [-390, -350, -280, -210, -140, -70, 0, 70, 140, 150, 210, 280, 350],
  COAST: -390, CX: [130, 240, 350], CZ: [-300, -150, 0, 150, 300],
  WALL: { x0: 100, x1: 440, z0: -370, z1: 370 }, BR: [-390, 0, 210], NILE: 35, SEA: -440, BEACH: -398,
  nodes: new Map(), edges: [], pedRects: [], wander: [], villas: [], pos: {}, gates: [], mats: [], lamps: null, signs: [], water: [],
};
const hwOf = x => (x === -50 || x === 50) ? 8 : 7;
const AREAS = []; // raised sidewalks / plazas {x0,x1,z0,z1,y}
function groundY(x, z) {
  if (Math.abs(x) < 52) for (const b of WD.BR) if (Math.abs(z - b) < 9) { const k = x / 52; return 1.6 * (1 - k * k); }
  for (let i = 0; i < AREAS.length; i++) { const a = AREAS[i]; if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) return a.y; }
  return 0;
}
function zoneAt(x, z) {
  const W = WD.WALL;
  if (x > W.x0 && x < W.x1 && z > W.z0 && z < W.z1) return 'egypt';
  if (z < WD.BEACH && x > 120) return 'egypt';
  if (x < -35) return 'masr';
  return 'mid';
}

// ---------- chunked batches (frustum culling per chunk) ----------
const CH = 160, BATCH = {};
function B(kind, x, z) {
  const k = kind + ':' + Math.floor(x / CH) + ':' + Math.floor(z / CH);
  return BATCH[k] || (BATCH[k] = { kind, b: new Batch(...(BATCH_TILE[kind] || [16, 14])) });
}
const BATCH_TILE = { plaster: [16, 14], brick: [16, 14], glass: [12, 14], villa: [20, 16], curb: [2, 100], plain: [16, 14], road: [16, 14] };
const INST = {};
const inst = (k, m, c) => (INST[k] || (INST[k] = [])).push([m, c]);

const PAL = ['#e8d4a8', '#d9b48f', '#e3c9a0', '#c9a27e', '#efe3c8', '#d8a47f', '#bfae8e', '#e2c2a4', '#cdb79a', '#e9dcc3'];
const SIGNS_MASR = [['كشري الأسطى', '#c8102e', '#fff'], ['فول وطعمية', '#1d6b3a', '#ffe9a8'], ['صيدلية الشفا', '#0b7a5a', '#fff'], ['موبايلات وإكسسوارات', '#e30613', '#fff'], ['مكوجي رِجل', '#2a4d8f', '#fff'], ['حلاق الأناقة', '#111', '#f2c14e'],
  ['عصير قصب', '#3d8b2f', '#fff'], ['بقالة الأمانة', '#f2c14e', '#7a1010'], ['مستر محمد — فيزيا ثانوية عامة', '#fff', '#c8102e'], ['تصليح تكييفات', '#0d5ea8', '#fff'], ['حلواني', '#8b1d5c', '#fff'], ['ملابس جاهزة', '#5b2b82', '#fff'],
  ['سنترال', '#2a2a2a', '#fff'], ['أسماك', '#0f6e8c', '#fff'], ['عطارة', '#6b3e1e', '#f6d08a'], ['ورشة ميكانيكا', '#333', '#ffcc00'], ['كوافير', '#d23f88', '#fff'], ['خردوات', '#795548', '#fff']];

// ---------- road graph ----------
function node(x, z, zone) { const k = x + ',' + z; let n = WD.nodes.get(k); if (!n) { n = { x, z, zone, e: [] }; WD.nodes.set(k, n); } return n; }
function edge(a, b, kind = 'road') { a.e.push(b); b.e.push(a); WD.edges.push({ a, b, kind }); }
function buildGraph() {
  const { RXM, ZS, ZE, CX, CZ } = WD;
  for (const z of ZS) for (let i = 0; i < RXM.length; i++) { node(RXM[i], z, 'masr'); if (i) edge(node(RXM[i - 1], z), node(RXM[i], z)); }
  for (const x of RXM) for (let j = 1; j < ZS.length; j++) edge(node(x, ZS[j - 1]), node(x, ZS[j]));
  for (let j = 0; j < ZE.length; j++) { node(50, ZE[j], 'masr'); if (j) edge(node(50, ZE[j - 1]), node(50, ZE[j])); }
  for (const z of WD.BR) edge(node(-50, z), node(50, z), 'bridge');
  const cx = [50, 130, 240, 350, 440]; for (let i = 1; i < cx.length; i++) edge(node(cx[i - 1], -390, 'masr'), node(cx[i], -390, 'masr'));
  for (const z of CZ) for (let i = 0; i < CX.length; i++) { node(CX[i], z, 'egypt'); if (i) edge(node(CX[i - 1], z), node(CX[i], z)); }
  for (const x of CX) for (let j = 1; j < CZ.length; j++) edge(node(x, CZ[j - 1]), node(x, CZ[j]));
  edge(node(50, 0), node(130, 0), 'gate'); edge(node(50, 150), node(130, 150), 'gate');
}

// ---------- materials ----------
let MAT;
function makeMaterials() {
  const F = {}; for (const k of ['plaster', 'brick', 'glass', 'villa']) F[k] = facade(k);
  const fm = k => { const m = new THREE.MeshLambertMaterial({ map: F[k].map, emissiveMap: F[k].lit, emissive: new THREE.Color('#ffc98a'), emissiveIntensity: 0, vertexColors: true }); WD.mats.push(m); return m; };
  const water = new THREE.MeshPhongMaterial({ color: '#2f8fa0', map: waterTex(), shininess: 90, specular: '#cfe9ef', transparent: true, opacity: 0.94 });
  water.map.repeat.set(30, 30);
  MAT = {
    plaster: fm('plaster'), brick: fm('brick'), glass: fm('glass'), villa: fm('villa'),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
    road: new THREE.MeshLambertMaterial({ map: roadTex(), vertexColors: true }),
    curb: new THREE.MeshLambertMaterial({ map: curbTex(), vertexColors: true }),
    water,
  };
}

// ---------- helpers ----------
function plane(scene, x0, x1, z0, z1, y, color, mat) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat || new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); return m;
}
function sign(scene, text, bg, fg, x, y, z, ry, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: signTex(text, bg, fg, 512, Math.round(512 * h / w)), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 }));
  m.material.emissiveMap = m.material.map; WD.signs.push(m.material);
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
}
// side outward vectors: 0:+z 1:-z 2:+x 3:-x ; rotation for a plane facing that way
const SIDE = [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]];
function sidewalk(x0, x1, z0, z1, color = '#b9b2a6', curb = true) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  B('plain', cx, cz).b.box(cx, 0, cz, w, 0.15, d, color);
  AREAS.push({ x0, x1, z0, z1, y: 0.15 });
  if (curb) {
    const c = B('curb', cx, cz).b, t = 0.35;
    c.box(cx, 0, z0 + t / 2, w, 0.2, t, '#ffffff'); c.box(cx, 0, z1 - t / 2, w, 0.2, t, '#ffffff');
    c.box(x0 + t / 2, 0, cz, t, 0.2, d, '#ffffff'); c.box(x1 - t / 2, 0, cz, t, 0.2, d, '#ffffff');
  }
}

// ---------- Masr buildings ----------
function masrBuilding(x0, x1, z0, z1, sides, o = {}) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const near = cx > -140 ? 4 : 0;
  const floors = o.floors || RI(3 + (near ? 2 : 0), 9 + near), h = floors * 3.5;
  const brick = o.brick ?? rnd() < 0.4, kind = brick ? 'brick' : 'plaster', col = brick ? '#ffffff' : pick(PAL), uo = RI(0, 3) * 0.25;
  B(kind, cx, cz).b.box(cx, 0, cz, w, h, d, col, { uo });
  COL.box(x0, x1, z0, z1, h, { bld: brick ? 'brick' : 'masr' });
  const P = B('plain', cx, cz).b;
  // unfinished top floor + rebar: the classic "we'll finish it for the son's wedding"
  if (brick || rnd() < 0.35) {
    const pw = Math.max(4, w * R(0.4, 0.8)), pd = Math.max(4, d * R(0.4, 0.8)), px = x0 + pw / 2 + 0.3, pz = z0 + pd / 2 + 0.3;
    B('brick', cx, cz).b.box(px, h, pz, pw, R(1.2, 3.4), pd, '#ffffff', { uo });
    for (const [rx, rz] of [[x0 + .4, z0 + .4], [x1 - .4, z0 + .4], [x0 + .4, z1 - .4], [x1 - .4, z1 - .4], [cx, z1 - .4], [x1 - .4, cz]]) {
      P.box(rx, h, rz, 0.45, 0.7, 0.45, '#a39d92');
      for (let k = 0; k < 4; k++) P.box(rx + R(-.15, .15), h + 0.7, rz + R(-.15, .15), 0.05, R(0.8, 1.8), 0.05, '#4a3328');
    }
  }
  if (rnd() < 0.7) P.geo(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 8), mtx(x1 - 1.2, h + 0.65, z1 - 1.5), rnd() < .6 ? '#1c1c1c' : '#2a6db0');
  if (rnd() < 0.12) { P.box(x0 + 2.5, h, z1 - 2.5, 2.4, 3.2, 2.4, '#c9b48d'); P.geo(new THREE.ConeGeometry(1.8, 2.2, 4), mtx(x0 + 2.5, h + 4.3, z1 - 2.5, Math.PI / 4), '#8a6b45'); } // pigeon tower
  for (let i = 0, n = RI(1, 4); i < n; i++) inst('dish', mtx(R(x0 + 1, x1 - 1), h + 0.5, R(z0 + 1, z1 - 1), R(0, 6.28), 1, 1, 1, -0.9), rnd() < .8 ? '#eeeeee' : '#999999');
  // balconies on street-facing sides
  for (const s of sides) {
    const [ox, oz] = SIDE[s], len = s < 2 ? w : d, bays = Math.floor(len / 4);
    const rail = pick(['#3b3b3b', '#6b4a2f', '#2f4f4f', '#7a7a72']);
    for (let m = 0; m < bays; m++) {
      if (rnd() < 0.55) continue;
      const off = (m + 0.5) * 4;
      let bx, bz; if (s === 0) { bx = x0 + off; bz = z1; } else if (s === 1) { bx = x1 - off; bz = z0; } else if (s === 2) { bx = x1; bz = z1 - off; } else { bx = x0; bz = z0 + off; }
      for (let f = 1; f < floors; f++) {
        const y = f * 3.5;
        if (s < 2) { P.box(bx, y, bz + oz * 0.45, 2.8, 0.15, 0.9, '#9c9488'); P.box(bx, y + 0.15, bz + oz * 0.88, 2.8, 0.9, 0.07, rail); }
        else { P.box(bx + ox * 0.45, y, bz, 0.9, 0.15, 2.8, '#9c9488'); P.box(bx + ox * 0.88, y + 0.15, bz, 0.07, 0.9, 2.8, rail); }
        if (rnd() < 0.12) { const lc = pick(['#d33', '#36c', '#fd3', '#eee', '#3a3', '#c6c']); if (s < 2) P.box(bx + R(-1, 1), y + 1.1, bz + oz * 0.95, 0.7, 0.9, 0.05, lc); else P.box(bx + ox * 0.95, y + 1.1, bz + R(-1, 1), 0.05, 0.9, 0.7, lc); }
      }
    }
  }
  return h;
}
function masrBlock(scene, x0, x1, z0, z1, special) {
  sidewalk(x0, x1, z0, z1);
  WD.pedRects.push({ x0: x0 + 2, x1: x1 - 2, z0: z0 + 2, z1: z1 - 2, zone: 'masr' });
  const ix0 = x0 + 4, ix1 = x1 - 4, iz0 = z0 + 4, iz1 = z1 - 4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const P = B('plain', cx, cz).b;
  if (special === 'station') {
    P.box(cx, 0.15, cz, ix1 - ix0, 0.04, iz1 - iz0, '#5a5650');
    P.box(cx, 0, iz0 + 3, 20, 3.4, 4, '#d8cbb0'); COL.box(cx - 10, cx + 10, iz0 + 1, iz0 + 5, 3.4);
    for (let i = -2; i <= 2; i++) P.box(cx + i * 8, 0, iz1 - 6, 0.2, 3.2, 0.2, '#555');
    P.box(cx, 3.2, iz1 - 6, 36, 0.2, 5, '#2f6f8f');
    sign(scene, 'موقف الميكروباص', '#2f6f8f', '#fff', cx, 4.6, iz1 - 3.4, 0, 12, 2);
    return;
  }
  if (special === 'park') {
    P.box(cx, 0.15, cz, ix1 - ix0 + 6, 0.05, iz1 - iz0 + 6, '#6d9a4c');
    for (let i = 0; i < 18; i++) { const x = R(ix0, ix1), z = R(iz0, iz1); inst('treeT', mtx(x, 0.2, z, 0, 1, R(2.5, 4), 1), '#5b4030'); inst('treeC', mtx(x, R(3.5, 5), z, R(0, 6), R(2.2, 3.4), R(1.8, 2.6), R(2.2, 3.4)), pick(['#3f6e2f', '#4d7d33', '#36622a'])); COL.box(x - .4, x + .4, z - .4, z + .4, 4); }
    for (let i = 0; i < 6; i++) P.box(R(ix0, ix1), 0.2, R(iz0, iz1), 2.2, 0.5, 0.6, '#7a5a3a');
    sign(scene, 'حديقة الحي', '#2e6b2e', '#fff', cx, 3, z1 - 0.5, 0, 6, 1.2);
    return;
  }
  if (special === 'mosque') {
    P.box(cx, 0.15, cz, ix1 - ix0 + 4, 0.05, iz1 - iz0 + 4, '#e5dccb');
    const mx = cx + 4, mz = cz - 4;
    B('plaster', cx, cz).b.box(mx, 0, mz, 30, 9, 28, '#f3ead6', { uo: 0 });
    COL.box(mx - 15, mx + 15, mz - 14, mz + 14, 9, { bld: 'masr' });
    P.geo(new THREE.CylinderGeometry(7.5, 7.5, 2, 20), mtx(mx, 10, mz), '#efe6d2');
    P.geo(new THREE.SphereGeometry(7.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(mx, 11, mz), '#cfd9cf');
    P.geo(new THREE.ConeGeometry(0.4, 2, 6), mtx(mx, 19.4, mz), '#c9a64a');
    const nx = ix0 + 4, nz = iz1 - 4;
    P.geo(new THREE.CylinderGeometry(1.8, 2.1, 22, 8), mtx(nx, 11, nz), '#efe6d2');
    P.geo(new THREE.CylinderGeometry(2.6, 2.6, 0.6, 10), mtx(nx, 18, nz), '#d8cdb5');
    P.geo(new THREE.CylinderGeometry(1.4, 1.6, 8, 8), mtx(nx, 26, nz), '#efe6d2');
    P.geo(new THREE.CylinderGeometry(2.1, 2.1, 0.5, 10), mtx(nx, 26, nz), '#d8cdb5');
    P.geo(new THREE.ConeGeometry(1.5, 4, 8), mtx(nx, 32, nz), '#cfd9cf');
    P.geo(new THREE.ConeGeometry(0.15, 1.6, 4), mtx(nx, 34.8, nz), '#c9a64a');
    COL.box(nx - 2.2, nx + 2.2, nz - 2.2, nz + 2.2, 30);
    return;
  }
  if (special === 'hospital') {
    B('plaster', cx, cz).b.box(cx, 0, cz, ix1 - ix0, 17.5, iz1 - iz0, '#f4f4f0', { uo: 0 });
    COL.box(ix0, ix1, iz0, iz1, 17.5, { bld: 'masr' });
    sign(scene, 'مستشفى عام', '#fff', '#c8102e', cx, 14, iz1 + 0.1, 0, 14, 2.4);
    sign(scene, 'طوارئ', '#c8102e', '#fff', cx, 3.4, iz1 + 0.1, 0, 6, 1.2);
    return;
  }
  // regular block: split into lots
  const nx = (ix1 - ix0) > 36 ? (rnd() < 0.5 ? 3 : 2) : ((ix1 - ix0) > 18 ? 2 : 1);
  const nz = (iz1 - iz0) > 36 ? (rnd() < 0.5 ? 3 : 2) : ((iz1 - iz0) > 18 ? 2 : 1);
  const cuts = (a, b, n) => { const r = [a]; for (let i = 1; i < n; i++) r.push(a + (b - a) * i / n + R(-2, 2)); r.push(b); return r; };
  const xs = cuts(ix0, ix1, nx), zs = cuts(iz0, iz1, nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const sides = []; if (j === nz - 1) sides.push(0); if (j === 0) sides.push(1); if (i === nx - 1) sides.push(2); if (i === 0) sides.push(3);
    const bx0 = xs[i] + 0.25, bx1 = xs[i + 1] - 0.25, bz0 = zs[j] + 0.25, bz1 = zs[j + 1] - 0.25;
    masrBuilding(bx0, bx1, bz0, bz1, sides, special === 'edge' ? { brick: true, floors: RI(2, 5) } : {});
    // shop signs on ground floor
    if (sides.length && rnd() < 0.5) {
      const s = pick(sides), [ox, oz, ry] = SIDE[s], sg = pick(SIGNS_MASR);
      const sx = s === 2 ? bx1 + 0.12 : s === 3 ? bx0 - 0.12 : (bx0 + bx1) / 2, sz = s === 0 ? bz1 + 0.12 : s === 1 ? bz0 - 0.12 : (bz0 + bz1) / 2;
      if ((s < 2 ? bx1 - bx0 : bz1 - bz0) > 7) sign(scene, sg[0], sg[1], sg[2], sx, 3.0, sz, ry, 6, 1.1);
    }
  }
  if (special === 'market') {
    for (let k = 0; k < 8; k++) { const x = lerp(ix0, ix1, (k + .5) / 8), c = pick(['#c8102e', '#f2c14e', '#2a7d4f', '#e86a1c', '#2a5da8']);
      P.box(x, 0.15, z1 - 2.5, 3.4, 0.9, 1.6, '#7a5a3a'); P.box(x, 0.15 + 0.9, z1 - 2.5, 3.2, 0.35, 1.4, pick(['#e74c3c', '#f39c12', '#27ae60', '#f1c40f', '#8e44ad']));
      P.box(x, 2.6, z1 - 2.5, 3.8, 0.12, 2.4, c); COL.box(x - 1.7, x + 1.7, z1 - 3.3, z1 - 1.7, 2); }
  }
}

// ---------- Compound ("Egypt") ----------
function villa(scene, x0, x1, z0, z1, face) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = B('plain', cx, cz).b, V = B('villa', cx, cz).b;
  const w = R(13, 17), d = R(10, 13), col = pick(['#ffffff', '#f3ead8', '#e9e1d3', '#f6efe6']);
  const vz = face > 0 ? z1 - 9 - d / 2 : z0 + 9 + d / 2, vx = cx + R(-3, 3);
  V.box(vx, 0, vz, w, 7.6, d, col, { uo: RI(0, 3) * 0.25 });
  const wx = vx + (rnd() < .5 ? -1 : 1) * (w / 2 + 3), wz = vz - face * 2;
  V.box(wx, 0, wz, 6, 4, 8, col, { uo: 0.5 });
  P.box(vx, 7.6, vz, w + 0.4, 0.5, d + 0.4, '#d9d2c4');
  P.box(vx - w / 4, 7.6, vz, 0.2, 2.6, d * 0.8, '#7a6a55');
  COL.box(vx - w / 2, vx + w / 2, vz - d / 2, vz + d / 2, 8, { bld: 'villa' }); COL.box(wx - 3, wx + 3, wz - 4, wz + 4, 4, { bld: 'villa' });
  const pz = vz - face * (d / 2 + 6), px = vx + R(-2, 2);
  P.box(px, 0, pz, 9, 0.12, 4.5, '#dcd6c8'); P.box(px, 0.12, pz, 8, 0.03, 3.6, '#3cc4d9');
  for (let k = 0; k < 3; k++) { const tx = R(x0 + 2, x1 - 2), tz = R(z0 + 2, z1 - 2); if (Math.abs(tx - vx) < w / 2 + 2 && Math.abs(tz - vz) < d / 2 + 2) continue; palm(tx, tz); }
  P.box(cx, 0, face > 0 ? z1 - 1.5 : z0 + 1.5, 4, 0.06, 3, '#cfc8b8');
  const door = { x: vx, z: vz + face * (d / 2 + 1.6) };
  WD.villas.push({ x: vx, z: vz, door, face });
  return door;
}
function palm(x, z, s = 1) {
  const h = R(6, 10) * s;
  inst('palmT', mtx(x, 0, z, 0, 1, h, 1, R(-.06, .06), R(-.06, .06)), '#7b5a3c');
  inst('palmC', mtx(x, h, z, R(0, 6.28), s, s, s), pick(['#3f8a3a', '#4b9a3f', '#3a7c33']));
  COL.box(x - .35, x + .35, z - .35, z + .35, h);
}
function compound(scene) {
  const W = WD.WALL, P = n => B('plain', n[0], n[1]).b;
  // wall with two gaps on the west side
  const wall = (x0, x1, z0, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; P([cx, cz]).box(cx, 0, cz, x1 - x0, 4.2, z1 - z0, '#eadfc6'); P([cx, cz]).box(cx, 4.2, cz, x1 - x0 + 0.3, 0.3, z1 - z0 + 0.3, '#c9b893'); COL.box(x0, x1, z0, z1, 4.5, { bld: 'wall' }); };
  for (let z = W.z0; z < W.z1; z += 60) { const z2 = Math.min(W.z1, z + 60); wall(W.x1 - 0.8, W.x1 + 0.8, z, z2); }
  for (let x = W.x0; x < W.x1; x += 60) { const x2 = Math.min(W.x1, x + 60); wall(x, x2, W.z0 - 0.8, W.z0 + 0.8); wall(x, x2, W.z1 - 0.8, W.z1 + 0.8); }
  const west = [[W.z0, -8], [8, 142], [158, W.z1]];
  for (const [a, b] of west) for (let z = a; z < b; z += 60) wall(W.x0 - 0.8, W.x0 + 0.8, z, Math.min(b, z + 60));
  // lots
  const xs = [W.x0, ...WD.CX, W.x1], zs = [W.z0, ...WD.CZ, W.z1];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i] + (i ? 7 : 1), x1 = xs[i + 1] - (i < xs.length - 2 ? 7 : 1), z0 = zs[j] + (j ? 7 : 1), z1 = zs[j + 1] - (j < zs.length - 2 ? 7 : 1);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    P([cx, cz]).box(cx, 0, cz, x1 - x0, 0.12, z1 - z0, '#86b866');
    AREAS.push({ x0, x1, z0, z1, y: 0.12 });
    WD.pedRects.push({ x0: x0 + 1.5, x1: x1 - 1.5, z0: z0 + 1.5, z1: z1 - 1.5, zone: 'egypt' });
    const curb = B('curb', cx, cz).b;
    for (const [bx, bz, bw, bd] of [[cx, z0 + .2, x1 - x0, .4], [cx, z1 - .2, x1 - x0, .4], [x0 + .2, cz, .4, z1 - z0], [x1 - .2, cz, .4, z1 - z0]]) curb.box(bx, 0, bz, bw, 0.18, bd, '#ffffff');
    const key = i + ',' + j;
    if (i === 0) { for (let z = z0 + 6; z < z1 - 4; z += 14) palm(cx, z, 0.9); continue; }
    if (key === '1,2') { plaza(scene, x0, x1, z0, z1); continue; }
    if (key === '1,3') { padel(scene, x0, x1, z0, z1); continue; }
    if (key === '2,2') { lagoon(scene, x0, x1, z0, z1); continue; }
    if (i === 3 && j >= 4) { towers(scene, x0, x1, z0, z1, j === 4); continue; }
    // villas
    const nxp = Math.max(1, Math.floor((x1 - x0) / 44)), nzp = Math.max(1, Math.floor((z1 - z0) / 44));
    for (let a = 0; a < nxp; a++) for (let b = 0; b < nzp; b++) {
      const px0 = lerp(x0, x1, a / nxp), px1 = lerp(x0, x1, (a + 1) / nxp), pz0 = lerp(z0, z1, b / nzp), pz1 = lerp(z0, z1, (b + 1) / nzp);
      let face = (pz0 + pz1) / 2 > cz ? 1 : -1; if (j === 0) face = 1; if (j === zs.length - 2) face = -1;
      villa(scene, px0, px1, pz0, pz1, face);
    }
  }
  // gates
  gate(scene, 'main', 100, 0, 'z', 'THE RESIDENCE\nowners only');
  gate(scene, 'service', 100, 150, 'z', 'بوابة الخدمة\nSERVICE');
}
function gate(scene, id, x, z, axis, label) {
  const P = B('plain', x, z).b, half = 8;
  const pil = (a, b) => { P.box(a, 0, b, 2.2, 7, 2.2, '#d8c9a8'); P.box(a, 7, b, 2.8, 0.6, 2.8, '#b9a67f'); COL.box(a - 1.1, a + 1.1, b - 1.1, b + 1.1, 7); };
  let arm = new THREE.Group(), col;
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#e03b2f' }));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
  if (axis === 'z') {
    pil(x, z - half - 1.1); pil(x, z + half + 1.1);
    if (id === 'main') { P.box(x, 6.4, z, 2, 1.6, 2 * half + 4.4, '#d8c9a8'); sign(scene, label, '#1f3b2d', '#e9d9a6', x - 1.05, 7.2, z, -Math.PI / 2, 12, 1.4); }
    else sign(scene, label, '#555', '#fff', x - 1.2, 4.2, z + half + 1.1, -Math.PI / 2, 3.6, 1.6);
    P.box(x + 5, 0, z - half - 4.5, 3.5, 3, 3.5, '#efe6d2'); COL.box(x + 3.25, x + 6.75, z - half - 6.25, z - half - 2.75, 3);
    arm.position.set(x, 1.1, z - half); armMesh.scale.set(0.25, 0.25, 2 * half); armMesh.position.z = half; stripe.scale.set(0.27, 0.27, 1); stripe.position.z = half * 0.6;
    col = COL.box(x - 0.6, x + 0.6, z - half, z + half, 3);
  } else {
    pil(x - half - 1.1, z); pil(x + half + 1.1, z);
    sign(scene, label, '#ffffff', '#123', x, 5.4, z + 1.2, 0, 10, 1.6); P.box(x, 6.4, z, 2 * half + 4.4, 1.2, 1.6, '#f3f1ea');
    P.box(x - half - 5, 0, z - 4, 3.5, 3, 3.5, '#f3f1ea'); COL.box(x - half - 6.75, x - half - 3.25, z - 5.75, z - 2.25, 3);
    arm.position.set(x - half, 1.1, z); armMesh.scale.set(2 * half, 0.25, 0.25); armMesh.position.x = half; stripe.scale.set(1, 0.27, 0.27); stripe.position.x = half * 0.6;
    col = COL.box(x - half, x + half, z - 0.6, z + 0.6, 3);
  }
  arm.add(armMesh); arm.add(stripe); scene.add(arm);
  WD.gates.push({ id, x, z, axis, arm, col, open: 0, target: 0, said: 0 });
}
function plaza(scene, x0, x1, z0, z1) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = B('plain', cx, cz).b, G = B('glass', cx, cz).b;
  P.box(cx, 0.12, cz, x1 - x0 - 1, 0.03, z1 - z0 - 1, '#e9e3d6');
  const shop = (sx, sz, w, d, h, name, bg, fg, key) => {
    G.box(sx, 0, sz, w, h, d, '#ffffff'); P.box(sx, h, sz, w + 0.6, 0.5, d + 0.6, '#f4f2ec'); COL.box(sx - w / 2, sx + w / 2, sz - d / 2, sz + d / 2, h, { bld: 'glass' });
    sign(scene, name, bg, fg, sx, h - 1, sz + d / 2 + 0.12, 0, Math.min(w - 2, 12), 1.4);
    WD.pos[key] = { x: sx, z: sz + d / 2 + 3 };
  };
  shop(x0 + 22, z1 - 26, 26, 14, 5.5, 'Third Wave Café', '#101820', '#f2e3c6', 'latte');
  shop(x1 - 22, z1 - 26, 26, 14, 5.5, 'Sushi & Vibes', '#f6f1e8', '#c8102e', 'sushi');
  shop(cx, z0 + 22, 48, 18, 10, 'SALES CENTER', '#0e2a3a', '#ffffff', 'sales');
  for (let k = 0; k < 6; k++) { const tx = x0 + 12 + (k % 3) * 7, tz = z1 - 10 + Math.floor(k / 3) * 3; P.box(tx, 0.15, tz, 1.4, 0.8, 1.4, '#ffffff'); inst('umbP', mtx(tx, 0, tz, 0, 1, 2.6, 1), '#dddddd'); inst('umbC', mtx(tx, 2.6, tz, 0, 1.2, 1, 1.2), '#f4efe4'); }
  P.geo(new THREE.CylinderGeometry(7, 7, 0.8, 24), mtx(cx, 0.12, cz), '#e2dccd'); P.geo(new THREE.CylinderGeometry(6.4, 6.4, 0.85, 24), mtx(cx, 0.13, cz), '#5cc9dd');
  P.geo(new THREE.CylinderGeometry(0.6, 1, 4, 10), mtx(cx, 2, cz), '#e2dccd');
  COL.box(cx - 6, cx + 6, cz - 6, cz + 6, 1);
  for (let k = 0; k < 4; k++) palm(x0 + 6 + k * ((x1 - x0 - 12) / 3), cz + 14, 0.9);
}
function padel(scene, x0, x1, z0, z1) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = B('plain', cx, cz).b;
  const glass = new THREE.MeshLambertMaterial({ color: '#bfe3f0', transparent: true, opacity: 0.35 });
  for (let k = 0; k < 3; k++) {
    const px = x0 + 18 + k * 30, pz = cz + 10;
    P.box(px, 0.12, pz, 12, 0.05, 22, '#2d6fb8'); P.box(px, 0.13, pz, 0.08, 0.04, 22, '#ffffff'); P.box(px, 0.17, pz, 12, 0.9, 0.08, '#222');
    const gm = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 22), glass); gm.position.set(px, 1.65, pz); scene.add(gm);
    P.box(px, 0, pz - 11, 12.2, 3.2, 0.15, '#3a3a3a'); P.box(px, 0, pz + 11, 12.2, 3.2, 0.15, '#3a3a3a');
    COL.box(px - 6, px + 6, pz - 11.2, pz - 10.8, 3); COL.box(px - 6, px + 6, pz + 10.8, pz + 11.2, 3);
  }
  B('glass', cx, cz).b.box(cx, 0, z0 + 12, 40, 5, 12, '#ffffff'); COL.box(cx - 20, cx + 20, z0 + 6, z0 + 18, 5, { bld: 'glass' });
  sign(scene, 'PADEL CLUB', '#2d6fb8', '#fff', cx, 4.2, z0 + 18.15, 0, 10, 1.4);
  WD.pos.padel = { x: cx, z: z0 + 21 };
}
function lagoon(scene, x0, x1, z0, z1) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = B('plain', cx, cz).b;
  P.geo(new THREE.CylinderGeometry(1, 1, 0.1, 40), mtx(cx, 0.12, cz, 0, 40, 1, 58), '#f0dfb0');
  const lm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 40), new THREE.MeshPhongMaterial({ color: '#36d3d8', shininess: 120, specular: '#ffffff' }));
  lm.scale.set(32, 1, 48); lm.position.set(cx, 0.2, cz); scene.add(lm);
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, x = cx + Math.cos(a) * 37, z = cz + Math.sin(a) * 54; inst('lounge', mtx(x, 0.2, z, -a + Math.PI / 2), '#ffffff'); if (k % 2) { inst('umbP', mtx(x + 1, 0, z, 0, 1, 2.6, 1), '#dddddd'); inst('umbC', mtx(x + 1, 2.6, z, 0, 1.2, 1, 1.2), '#ffffff'); } }
  sign(scene, 'Crystal Lagoon', '#ffffff', '#0d7f8c', cx, 3, z1 - 0.6, 0, 8, 1.2);
  WD.pos.lagoon = { x: cx, z: z1 - 4 };
}
function towers(scene, x0, x1, z0, z1, iconic) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, G = B('glass', cx, cz).b, P = B('plain', cx, cz).b;
  if (iconic) {
    let y = 0; for (const [s, h] of [[30, 60], [26, 60], [22, 50], [17, 40], [12, 26]]) { G.box(cx, y, cz, s, h, s, '#ffffff'); y += h; P.box(cx, y, cz, s + .6, .6, s + .6, '#d9e2e8'); }
    P.box(cx, y, cz, 1.2, 34, 1.2, '#cfd8de'); COL.box(cx - 15, cx + 15, cz - 15, cz + 15, 300, { bld: 'glass' });
    for (const [a, b] of [[x0 + 8, z0 + 10], [x1 - 8, z1 - 10]]) { G.box(a, 0, b, 12, 50, 12, '#ffffff'); COL.box(a - 6, a + 6, b - 6, b + 6, 50, { bld: 'glass' }); }
    WD.pos.tower = { x: cx, z: cz };
  } else for (let k = 0; k < 2; k++) { const a = lerp(x0 + 12, x1 - 12, k), h = R(40, 90); G.box(a, 0, cz, 18, h, z1 - z0 - 14, '#ffffff'); COL.box(a - 9, a + 9, z0 + 7, z1 - 7, h, { bld: 'glass' }); }
}

// ---------- beaches ----------
function beaches(scene) {
  const S = WD.BEACH;
  // Good Sahel: public, crowded, colourful
  for (let i = 0; i < 260; i++) { const x = R(-430, -45), z = R(-436, -402); inst('umbP', mtx(x, 0, z, 0, 1, 2.4, 1), '#cccccc'); inst('umbC', mtx(x, 2.4, z, 0, 1, 1, 1), pick(['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#ff6b9a', '#06d6a0'])); }
  for (let i = 0; i < 160; i++) inst('chair', mtx(R(-430, -45), 0, R(-436, -402), R(0, 6)), pick(['#d62828', '#1d4ed8', '#f8f8f8', '#16a34a']));
  sign(scene, 'شاطئ عام — الدخول مجاني', '#0d6e8a', '#fff', -240, 4, S + 0.4, Math.PI, 12, 1.8);
  B('plain', -238, S).b.box(-240, 0, S + 0.6, 0.3, 4, 0.3, '#555'); B('plain', -236, S).b.box(-234, 0, S + 0.6, 0.3, 4, 0.3, '#555');
  WD.wander.push({ x0: -430, x1: -45, z0: -438, z1: -402, zone: 'masr', n: 1 });
  WD.pos.corn = { x: -200, z: -404 };
  // Evil Sahel: walled beach club
  const P = n => B('plain', n[0], n[1]).b;
  const wl = (x0, x1, z0, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; P([cx, cz]).box(cx, 0, cz, x1 - x0, 3.6, z1 - z0, '#f7f5ef'); COL.box(x0, x1, z0, z1, 3.6, { bld: 'wall' }); };
  for (const [a, b] of [[120, 272], [288, 445]]) for (let x = a; x < b; x += 60) wl(x, Math.min(b, x + 60), S - 0.7, S + 0.7);
  wl(119.3, 120.7, -436, S); // gap at the waterline: the old shortcut
  gate(scene, 'sahel', 280, S, 'x', 'BLANC BAY · members only');
  for (let i = 0; i < 12; i++) { const x = 140 + i * 24, z = -418; P([x, z]).box(x, 0, z, 6, 0.2, 6, '#e8e0d0'); P([x, z]).box(x, 3, z, 6.4, 0.2, 6.4, '#ffffff'); for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) P([x, z]).box(x + a, 0, z + b, 0.15, 3, 0.15, '#e8e0d0'); inst('lounge', mtx(x - 1, 0.25, z, 0), '#ffffff'); inst('lounge', mtx(x + 1.2, 0.25, z, 0), '#ffffff'); }
  P([300, -408]).box(300, 0, -407, 30, 0.12, 10, '#e1d6c3'); P([300, -408]).box(300, 0.12, -407, 28, 0.03, 8, '#4fd5e8');
  P([230, -406]).box(230, 0, -406, 6, 1.4, 3, '#1a1a1a'); P([230, -406]).box(226, 0, -406, 1.4, 3, 1.4, '#111'); P([230, -406]).box(234, 0, -406, 1.4, 3, 1.4, '#111');
  COL.box(227, 233, -407.5, -404.5, 1.4);
  WD.wander.push({ x0: 125, x1: 440, z0: -436, z1: -402, zone: 'egypt', n: 0.35 });
  WD.pos.club = { x: 230, z: -409.5 };
  for (let x = 130; x < 440; x += 18) palm(x, -400.5, 0.8);
}

// ---------- corniche strip (east bank): billboards aimed at Masr ----------
function cornicheEast(scene) {
  const P = n => B('plain', n[0], n[1]).b;
  const bb = [
    ['عيش في Egypt\nبعيد عن الزحمة', '#0f3d2e', '#f2e3b3'], ['THE RESIDENCE\nvillas from 45M EGP', '#ffffff', '#0f3d2e'], ['مقدم ٥٪ وتقسيط ١٢ سنة\nابدأ حياتك من جديد', '#c8102e', '#ffffff'],
    ['Spanish latte\nnow 185 EGP', '#101820', '#f2e3c6'], ['Padel is a lifestyle', '#2d6fb8', '#ffffff'], ['كومباوند بإطلالة\nعلى كومباوند', '#f2c14e', '#1a1a1a'],
  ];
  bb.forEach((b, i) => {
    const z = -320 + i * 110, x = 78;
    P([x, z]).box(x, 0, z, 0.8, 9, 0.8, '#6b6b6b'); P([x, z]).box(x, 9, z, 0.6, 7.4, 16.4, '#2b2b2b'); COL.box(x - .4, x + .4, z - .4, z + .4, 9);
    sign(scene, b[0], b[1], b[2], x - 0.35, 12.7, z, -Math.PI / 2, 16, 7);
  });
  // corniche café
  B('glass', 72, -40).b.box(72, 0, -40, 10, 4, 10, '#ffffff'); COL.box(67, 77, -45, -35, 4, { bld: 'glass' });
  sign(scene, 'Corniche Café', '#f6f1e8', '#1f8a8a', 66.85, 3.3, -40, -Math.PI / 2, 8, 1.2);
  WD.pos.cornLatte = { x: 64, z: -40 };
  WD.pedRects.push({ x0: 60, x1: 96, z0: -385, z1: 395, zone: 'mid' });
}

// ---------- lamps (instanced) ----------
function lamps() {
  const pts = [];
  for (let z = -380; z <= 390; z += 22) { pts.push([-40.5, z], [40.5, z]); }
  for (const x of WD.CX) for (let z = -295; z <= 295; z += 28) pts.push([x - 7.5, z]);
  for (let x = -40; x <= 40; x += 20) for (const z of WD.BR) pts.push([x, z - 8.6], [x, z + 8.6]);
  for (const [x, z] of pts) { const y = groundY(x, z); inst('lampP', mtx(x, y, z, 0, 1, 1, 1), '#3a3a3a'); inst('lampB', mtx(x, y + 6.2, z), '#ffffff'); }
}

// ---------- instanced props ----------
function flushInst(scene) {
  const crown = (() => { const b = new Batch(); for (let k = 0; k < 9; k++) b.geo(new THREE.BoxGeometry(0.6, 0.06, 3.4), new THREE.Matrix4().makeRotationY(k / 9 * 6.283).multiply(new THREE.Matrix4().makeRotationX(0.45)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 1.6)), '#ffffff'); b.geo(new THREE.SphereGeometry(0.5, 6, 4), new THREE.Matrix4(), '#ffffff'); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); return g; })();
  const up = g => { g.translate(0, 0.5, 0); return g; };
  const lampPole = (() => { const b = new Batch(); b.geo(new THREE.CylinderGeometry(0.1, 0.14, 6.4, 6), mtx(0, 3.2, 0), '#fff'); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); return g; })();
  const D = {
    palmT: [up(new THREE.CylinderGeometry(0.2, 0.32, 1, 6)), new THREE.MeshLambertMaterial()],
    palmC: [crown, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })],
    treeT: [up(new THREE.CylinderGeometry(0.25, 0.35, 1, 6)), new THREE.MeshLambertMaterial()],
    treeC: [new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial()],
    dish: [new THREE.CylinderGeometry(0.5, 0.3, 0.12, 10), new THREE.MeshLambertMaterial()],
    umbP: [up(new THREE.CylinderGeometry(0.04, 0.04, 1, 4)), new THREE.MeshLambertMaterial()],
    umbC: [new THREE.ConeGeometry(1.5, 0.6, 8), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })],
    chair: [up(new THREE.BoxGeometry(0.5, 0.8, 0.5)), new THREE.MeshLambertMaterial()],
    lounge: [up(new THREE.BoxGeometry(0.7, 0.3, 1.9)), new THREE.MeshLambertMaterial()],
    lampP: [lampPole, new THREE.MeshLambertMaterial()],
    lampB: [new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#777' })],
  };
  for (const k in INST) {
    const list = INST[k], [g, m] = D[k];
    const im = new THREE.InstancedMesh(g, m, list.length);
    list.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, new THREE.Color(c)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = k !== 'lampB' && k !== 'chair'; im.receiveShadow = false;
    scene.add(im); if (k === 'lampB') WD.lamps = m;
  }
}

// ---------- the whole city ----------
function buildWorld(scene) {
  makeMaterials(); buildGraph();
  const sand = (() => { const c = mkCanvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#d9bd8e'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 4000, 0.35, ['#c9a874', '#e8d1a6', '#bf9b66']); const t = texFrom(c); t.repeat.set(400, 400); return t; })();
  plane(scene, -3000, 3000, -3000, 3000, -0.06, null, new THREE.MeshLambertMaterial({ map: sand }));
  plane(scene, -446, -35, -398, 400, 0, '#ab9a7f');
  plane(scene, 35, 100, -398, 400, 0, '#bcae91');
  plane(scene, 100, 446, -398, -370, 0, '#bcae91');
  plane(scene, 100, 446, -370, 400, -0.01, '#9fbf7a');
  plane(scene, -446, 446, -441, -398, 0, '#ecd8a8');
  const sea = plane(scene, -3000, 3000, -3000, -440, 0.04, null, MAT.water);
  const nileM = MAT.water.clone(); nileM.map = MAT.water.map.clone(); nileM.map.repeat.set(2, 25); nileM.map.needsUpdate = true; nileM.color.set('#2b7f8a');
  const nile = plane(scene, -35, 35, -440, 1400, 0.05, null, nileM);
  WD.water.push(MAT.water.map, nileM.map);
  // river banks + promenades
  for (const s of [-1, 1]) {
    for (let z = -398; z < 400; z += 80) { const z2 = Math.min(400, z + 80), cz = (z + z2) / 2; B('plain', s * 36, cz).b.box(s * 36.2, -0.3, cz, 2.4, 0.9, z2 - z, '#b5a88f'); }
    for (let z = -380; z < 395; z += 26) if (!WD.BR.some(b => Math.abs(z - b) < 14)) palm(s * 38.8, z, 0.85);
  }
  // Nile & sea colliders, world bounds
  for (const [a, b] of [[-441, -398], [-382, -8], [8, 202], [218, 1400]]) COL.box(-35, 35, a, b, 0.5, { water: 1 });
  COL.box(-3000, 3000, -3000, -441, 0.5, { water: 1 });
  COL.box(-3000, -447, -3000, 3000, 50); COL.box(447, 3000, -3000, 3000, 50); COL.box(-3000, 3000, 402, 3000, 50);
  // roads
  for (const e of WD.edges) {
    const { a, b } = e; if (e.kind === 'bridge') continue;
    const v = a.x === b.x, hw = v ? hwOf(a.x) : 7, cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    const RB = B('road', cx, cz).b;
    if (v) RB.box(cx, 0, cz, 2 * hw, 0.07, Math.abs(b.z - a.z) + 2 * hw, '#ffffff', { sides: false, topUV: (x, z) => [(x - a.x + hw) / (2 * hw), z / 12] });
    else RB.box(cx, 0, cz, Math.abs(b.x - a.x) + 2 * hw, 0.06, 2 * hw, '#ffffff', { sides: false, topUV: (x, z) => [(z - a.z + hw) / (2 * hw), x / 12] });
  }
  for (const bz of WD.BR) for (let x = -52; x < 52; x += 2) {
    const xm = x + 1, y = groundY(xm, bz);
    const xa = x, xb = x + 2, ya = groundY(xa, bz) + 0.07, yb = groundY(xb, bz) + 0.07, RB = B('road', xm, bz).b, wc = _col.set('#ffffff').clone();
    RB.quad([xa, ya, bz + 8], [xb, yb, bz + 8], [xb, yb, bz - 8], [xa, ya, bz - 8], 0, 1, 0, [1, xa / 12], [1, xb / 12], [0, xb / 12], [0, xa / 12], wc);
    B('plain', xm, bz).b.box(xm, y - 1.3, bz, 2.15, 0.75, 17, '#8f877a');
    for (const s of [-1, 1]) B('plain', xm, bz).b.box(xm, y, bz + s * 8.3, 2.15, 1.0, 0.25, '#d6cfc0');
    if (Math.abs(xm) % 20 < 2 && Math.abs(xm) < 34) B('plain', xm, bz).b.box(xm, -1, bz, 3, y - 0.3, 12, '#8f877a');
  }
  // Masr blocks
  const zs = [...WD.ZS, 402], specials = { '3,5': 'station', '1,4': 'park', '2,5': 'mosque', '2,8': 'hospital', '3,7': 'market' };
  for (let i = 0; i < WD.RXM.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = WD.RXM[i] + hwOf(WD.RXM[i]), x1 = WD.RXM[i + 1] - hwOf(WD.RXM[i + 1]), z0 = zs[j] + 7, z1 = zs[j + 1] - (j === zs.length - 2 ? 6 : 7);
    masrBlock(scene, x0, x1, z0, z1, specials[i + ',' + j] || (j === zs.length - 2 ? 'edge' : null));
    if (i === 3 && j === 5) WD.station = { x0, x1, z0, z1 };
  }
  // west edge: unfinished brick sprawl beyond the last road
  for (let j = 0; j < zs.length - 1; j++) masrBlock(scene, -445, -407, zs[j] + 7, zs[j + 1] - 7, 'edge');
  // promenade west
  sidewalk(-42, -37.5, -382, 395, '#cfc5b0', false);
  // ahwa furniture (north sidewalk of block 4,6)
  const ah = { x: -88, z: 9.2 }; WD.pos.ahwa = ah;
  for (let k = 0; k < 7; k++) { const x = ah.x - 9 + k * 3; B('plain', x, 10).b.box(x, 0.15, 9.6, 0.9, 0.75, 0.9, '#7a5a3a'); inst('chair', mtx(x - 0.8, 0.15, 9.0, 0, 0.8, 0.6, 0.8), '#5b6e7a'); inst('chair', mtx(x + 0.8, 0.15, 10.0, 0, 0.8, 0.6, 0.8), '#5b6e7a'); }
  sign(scene, 'قهوة عم صلاح', '#1f4f3a', '#f6e7b4', -88, 3.4, 11.12, Math.PI, 7, 1.3);
  // carts and stalls
  const cart = (x, z, c, label) => { const P = B('plain', x, z).b; P.box(x, 0.15, z, 2.4, 1.0, 1.2, c); P.box(x, 1.15, z, 2.6, 0.08, 1.4, '#eeeeee'); for (const s of [-1, 1]) P.box(x + s * 1.2, 1.15, z, 0.06, 1.2, 0.06, '#555'); P.box(x, 2.35, z, 2.8, 0.1, 1.6, '#c8102e'); COL.box(x - 1.2, x + 1.2, z - .6, z + .6, 1.2); sign(scene, label, '#ffffff', '#c8102e', x, 1.95, z + 0.75, 0, 2.4, 0.6); };
  cart(-150, 8.8, '#f2c14e', 'كشري'); WD.pos.koshary = { x: -150, z: 10.8 };
  cart(-100, -9.2, '#2a7d4f', 'فول وطعمية'); WD.pos.foul = { x: -100, z: -11.2 };
  cart(-200, -404, '#7a5a3a', 'درة');
  B('plain', -225, 10).b.box(-225, 0.15, 9.5, 4, 2.6, 2, '#d8c9a8'); COL.box(-227, -223, 8.5, 10.5, 2.6); sign(scene, 'عيش مدعم', '#d8c9a8', '#7a1010', -225, 2.2, 8.45, Math.PI, 3.6, 0.8); WD.pos.bread = { x: -225, z: 6.8 };
  WD.pos.station = { x: -155, z: -12 };
  WD.pos.hospital = { x: -225, z: 202 };
  WD.pos.omhassan = { x: -238, z: 8.2 }; WD.pos.abusamir = { x: -300, z: 131 }; WD.pos.soheir = { x: -165, z: 219 }; WD.pos.reda = { x: -345, z: -61 };
  WD.pos.bridge = { x: 0, z: 0 };
  WD.pos.spawn = { x: -70, z: 9.5 };
  cornicheEast(scene); compound(scene); beaches(scene);
  // pick the delivery villa (Villa 17): first villa in lot (2,3)
  WD.villa17 = WD.villas.find(v => v.x > 247 && v.x < 343 && v.z > 157 && v.z < 293) || WD.villas[16];
  sign(scene, 'VILLA 17', '#ffffff', '#0f3d2e', WD.villa17.door.x, 2.6, WD.villa17.door.z - WD.villa17.face * 1.5 + WD.villa17.face * 0.05, WD.villa17.face > 0 ? 0 : Math.PI, 2.6, 0.7);
  // distant landmarks
  const pyr = new THREE.MeshLambertMaterial({ color: '#dcbf8f', fog: false });
  for (const [x, z, r, h] of [[-1100, 1250, 230, 200], [-1400, 1500, 205, 185], [-1600, 1700, 100, 90]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), pyr); m.position.set(x, h / 2 - 2, z); m.rotation.y = Math.PI / 4 + 0.3; scene.add(m); }
  const crane = (x, z, h) => { const P = B('plain', x, z).b; P.box(x, 0, z, 2, h, 2, '#e8b923'); P.box(x + 10, h, z, 34, 1.4, 1.4, '#e8b923'); P.box(x - 9, h - 2, z, 5, 2, 3, '#555'); };
  crane(560, 120, 60); crane(640, -160, 70); crane(520, 330, 55);
  for (let i = 0; i < 18; i++) { const x = R(480, 900), z = R(-500, 500), h = RI(3, 10) * 3.5; B('plain', x, z).b.box(x, 0, z, R(12, 24), h, R(12, 24), '#b8b2a6'); }
  for (let i = 0; i < 160; i++) { const x = R(-900, -460), z = R(-420, 700); B(rnd() < .5 ? 'brick' : 'plaster', x, z).b.box(x, 0, z, R(10, 24), RI(3, 9) * 3.5, R(10, 24), rnd() < .5 ? '#fff' : pick(PAL), { uo: 0 }); }
  for (let i = 0; i < 90; i++) { const x = R(-440, 440), z = R(410, 900); if (Math.abs(x) < 40) continue; B('brick', x, z).b.box(x, 0, z, R(10, 20), RI(2, 6) * 3.5, R(10, 20), '#fff', { uo: 0 }); }
  lamps(); flushInst(scene);
  for (const k in BATCH) { const { kind, b } = BATCH[k]; if (!b.p.length) continue; const m = b.mesh(MAT[kind], kind !== 'road' && kind !== 'curb'); scene.add(m); }
  buildMinimap();
}

// ---------- minimap prerender: 1px = 1m, world [-500,500] ----------
function buildMinimap() {
  const c = mkCanvas(1000, 1000), g = c.getContext('2d'), X = x => x + 500, Z = z => z + 500;
  const rect = (x0, x1, z0, z1, col) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), x1 - x0, z1 - z0); };
  rect(-500, 500, -500, 500, '#d9bf8f');
  rect(-446, -35, -398, 400, '#b4a58b'); rect(35, 100, -398, 400, '#c4b799'); rect(100, 446, -398, -370, '#c4b799'); rect(100, 446, -370, 370, '#93bf72');
  rect(-446, 446, -441, -398, '#efdcaa'); rect(-500, 500, -500, -441, '#4aa9c0'); rect(-35, 35, -441, 500, '#3f97a8');
  g.strokeStyle = '#5a5752'; g.lineCap = 'square';
  for (const e of WD.edges) { g.lineWidth = e.a.x === e.b.x ? 2 * hwOf(e.a.x) : 14; g.beginPath(); g.moveTo(X(e.a.x), Z(e.a.z)); g.lineTo(X(e.b.x), Z(e.b.z)); g.stroke(); }
  const cols = { brick: '#a4583a', masr: '#9b8c74', villa: '#f6f2e9', glass: '#7fb2d4', wall: '#f1e6cc' };
  for (const [, list] of COL.map) for (const b of list) if (b.bld && !b._m) { b._m = 1; g.fillStyle = cols[b.bld]; g.fillRect(X(b.x0), Z(b.z0), Math.max(1, b.x1 - b.x0), Math.max(1, b.z1 - b.z0)); }
  WD.mapCanvas = c;
}
