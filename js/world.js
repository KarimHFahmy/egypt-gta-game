'use strict';
// ---------- City layout ----------
// North = -z (toward the Delta; the North Coast is in coast.js). The Nile runs north-south at x∈[-35,35]. West: Masr. East: the corniche strip, then the compound wall ("Egypt").
const WD = {
  RXM: [-400, -330, -260, -190, -120, -50],
  ZS: [-390, -350, -280, -210, -140, -70, 0, 70, 140, 210, 280, 350],
  ZE: [-390, -350, -280, -210, -140, -70, 0, 70, 140, 150, 210, 280, 350],
  COAST: -390, CX: [130, 240, 350], CZ: [-300, -150, 0, 150, 300],
  WALL: { x0: 100, x1: 440, z0: -370, z1: 370 }, BR: [-390, 0, 210], NILE: 35, CITYN: -398,
  nodes: new Map(), edges: [], parked: [], pedRects: [], wander: [], villas: [], pos: {}, gates: [], mats: [], lamps: null, signs: [], water: [], fronts: [], lampPts: [],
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
  if (z < -1040) return x > NC.EVIL[0] && x < NC.EVIL[1] && (z < NC.WALLZ || z > NC.RZ + 8) ? 'egypt' : x > NC.GOOD[0] - 10 ? 'masr' : 'mid';
  if (z < -440) return 'mid';
  if (x < -35) return 'masr';
  return 'mid';
}

// ---------- chunked batches (frustum culling per chunk) ----------
const CH = 200, BATCH = {};
function B(kind, x, z) {
  const k = kind + ':' + Math.floor(x / CH) + ':' + Math.floor(z / CH);
  return BATCH[k] || (BATCH[k] = { kind, b: new Batch(...(BATCH_TILE[kind] || [16, 14])) });
}
const BATCH_TILE = { plaster: [16, 14], classic: [16, 14], brick: [16, 14], glass: [12, 14], villa: [20, 16], curb: [2, 100], plain: [16, 14], road: [16, 14], shop: [32, 3.5], tile: [3, 3], grass: [8, 8], signs: [1, 1] };
const INST = {};
const inst = (k, m, c) => (INST[k] || (INST[k] = [])).push([m, c]);

const PAL = ['#e8d4a8', '#d9b48f', '#e3c9a0', '#c9a27e', '#efe3c8', '#d8a47f', '#bfae8e', '#e2c2a4', '#cdb79a', '#e9dcc3'];
const SIGNS_MASR = [['كشري الأسطى', '#c8102e', '#fff'], ['فول وطعمية', '#1d6b3a', '#ffe9a8'], ['صيدلية الشفا', '#0b7a5a', '#fff'], ['موبايلات وإكسسوارات', '#e30613', '#fff'], ['مكوجي رِجل', '#2a4d8f', '#fff'], ['حلاق الأناقة', '#111', '#f2c14e'],
  ['عصير قصب', '#3d8b2f', '#fff'], ['بقالة الأمانة', '#f2c14e', '#7a1010'], ['مستر محمد — فيزيا ثانوية عامة', '#fff', '#c8102e'], ['تصليح تكييفات', '#0d5ea8', '#fff'], ['حلواني', '#8b1d5c', '#fff'], ['ملابس جاهزة', '#5b2b82', '#fff'],
  ['سنترال', '#2a2a2a', '#fff'], ['أسماك', '#0f6e8c', '#fff'], ['عطارة', '#6b3e1e', '#f6d08a'], ['ورشة ميكانيكا', '#333', '#ffcc00'], ['كوافير', '#d23f88', '#fff'], ['خردوات', '#795548', '#fff']];

// ---------- real places: street names and districts (Giza west bank, Corniche, New Cairo; the coast is in coast.js) ----------
const STREETS = {
  x: { '-400': ['الطريق الدائري', 'Ring Road'], '-330': ['شارع المريوطية', 'Mariouteya St'], '-260': ['شارع ناهيا', 'Nahya St'], '-190': ['شارع السودان', 'Sudan St'], '-120': ['شارع الدقي', 'Dokki St'],
       '-50': ['كورنيش النيل - العجوزة', 'Nile Corniche · Agouza'], '50': ['كورنيش النيل - جاردن سيتي', 'Nile Corniche · Garden City'],
       '130': ['شارع البنفسج', 'El Banafseg St'], '240': ['محور محمد نجيب', 'Mohamed Naguib Axis'], '350': ['شارع الياسمين', 'El Yasmeen St'] },
  z: { '-390': ['محور روض الفرج', 'Rod El Farag Axis'], '-350': ['شارع الوحدة', 'El Wehda St'], '-280': ['شارع البصراوي', 'El Basrawy St'], '-210': ['شارع مطار إمبابة', 'Imbaba Airport St'],
       '-140': ['شارع ٢٦ يوليو', '26th of July St'], '-70': ['شارع شهاب', 'Shehab St'], '0': ['شارع التحرير', 'Tahrir St'], '70': ['شارع مصدق', 'Mossadak St'], '140': ['شارع مراد', 'Murad St'],
       '210': ['شارع فيصل', 'Faisal St'], '280': ['شارع العشرين', 'El Eshreen St'], '350': ['شارع الهرم', 'El Haram St'] },
  zE: { '-300': ['شارع اللوتس', 'El Lotus St'], '-150': ['شارع النرجس', 'El Narges St'], '0': ['شارع التسعين الشمالي', 'North 90th St'], '150': ['شارع التسعين الجنوبي', 'South 90th St'], '300': ['شارع الأندلس', 'El Andalus St'] },
  bridge: { '-390': ['محور روض الفرج', 'Rod El Farag Axis'], '0': ['كوبري قصر النيل', 'Kasr El Nil Bridge'], '210': ['كوبري عباس', 'Abbas Bridge'] },
};
function districtAt(x, z) {
  if (z < WD.CITYN) return coastDistrict(x, z);
  const W = WD.WALL; if (x > W.x0 && x < W.x1 && z > W.z0 && z < W.z1) return ['التجمع الخامس · القاهرة الجديدة', 'Fifth Settlement · New Cairo'];
  if (x > 35) return ['كورنيش النيل · جاردن سيتي', 'Nile Corniche · Garden City'];
  if (x > -35) return ['النيل', 'The Nile'];
  if (z < -175) return ['إمبابة', 'Imbaba'];
  if (x < -225 && z < 175) return ['بولاق الدكرور', 'Bulaq El Dakrour'];
  if (z < -70) return ['المهندسين والعجوزة', 'Mohandessin & Agouza'];
  if (z < 175) return ['الدقي', 'Dokki'];
  if (z < 245) return ['فيصل', 'Faisal'];
  return ['الهرم', 'El Haram'];
}
const MAP_LABELS = [[-300, -300, ['إمبابة', 'IMBABA']], [-120, -110, ['المهندسين', 'MOHANDESSIN']], [-330, 20, ['بولاق الدكرور', 'BULAQ']], [-110, 60, ['الدقي', 'DOKKI']], [-240, 230, ['فيصل', 'FAISAL']], [-240, 330, ['الهرم', 'EL HARAM']],
  [68, -230, ['جاردن سيتي', 'GARDEN CITY']], [270, 60, ['التجمع الخامس', 'FIFTH SETTLEMENT']], [0, 330, ['النيل', 'NILE']]];
function streetSignAtlas() { // blue bilingual Egyptian street plates, all in one texture
  const names = []; for (const g of Object.values(STREETS)) for (const k in g) if (!names.some(n => n[0] === g[k][0])) names.push(g[k]);
  const cols = 2, rows = Math.ceil(names.length / cols), W = 512, H = 128, c = mkCanvas(W * cols, H * rows), g = c.getContext('2d');
  WD.signUV = {};
  names.forEach(([ar, en], i) => {
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    g.fillStyle = '#17478c'; g.fillRect(x, y, W, H); g.strokeStyle = '#f4f4f4'; g.lineWidth = 7; g.strokeRect(x + 8, y + 8, W - 16, H - 16);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.direction = 'rtl'; g.font = '700 50px Cairo, sans-serif'; g.fillText(ar, x + W / 2, y + 48, W - 40);
    g.direction = 'ltr'; g.font = '600 28px Cairo, sans-serif'; g.fillText(en, x + W / 2, y + 96, W - 40);
    WD.signUV[ar] = [x / (W * cols), 1 - (y + H) / (H * rows), (x + W) / (W * cols), 1 - y / (H * rows)];
  });
  return texFrom(c, false, 8);
}
// a plate (both faces) in the signs batch: centre, axis 'x' (plate runs along x, faces ±z) or 'z'
function plate(name, x, y, z, axis, w = 1.7, h = 0.42) {
  const uv = WD.signUV[name[0]]; if (!uv) return; const [u0, v0, u1, v1] = uv, S = B('signs', x, z).b, c = _col.set('#ffffff').clone(), hw = w / 2, e = 0.03;
  if (axis === 'x') {
    S.quad([x - hw, y, z + e], [x + hw, y, z + e], [x + hw, y + h, z + e], [x - hw, y + h, z + e], 0, 0, 1, [u0, v0], [u1, v0], [u1, v1], [u0, v1], c);
    S.quad([x + hw, y, z - e], [x - hw, y, z - e], [x - hw, y + h, z - e], [x + hw, y + h, z - e], 0, 0, -1, [u0, v0], [u1, v0], [u1, v1], [u0, v1], c);
  } else {
    S.quad([x + e, y, z + hw], [x + e, y, z - hw], [x + e, y + h, z - hw], [x + e, y + h, z + hw], 1, 0, 0, [u0, v0], [u1, v0], [u1, v1], [u0, v1], c);
    S.quad([x - e, y, z - hw], [x - e, y, z + hw], [x - e, y + h, z + hw], [x - e, y + h, z - hw], -1, 0, 0, [u0, v0], [u1, v0], [u1, v1], [u0, v1], c);
  }
  B('plain', x, z).b.box(x, y - 0.02, z, axis === 'x' ? w + 0.08 : 0.05, h + 0.04, axis === 'x' ? 0.05 : w + 0.08, '#2a2a2a', { ao: false });
}
function streetSigns() {
  const P = (x, z, hgt = 3.6) => B('plain', x, z).b.box(x, 0, z, 0.1, hgt, 0.1, '#3c3c3c', { ao: false });
  for (const x of WD.RXM) for (const z of WD.ZS) {
    const px = x + hwOf(x) + 0.7, pz = z + 7.7; P(px, pz);
    plate(STREETS.z[z], px, 2.85, pz, 'x'); plate(STREETS.x[x], px, 3.35, pz, 'z');
  }
  for (const z of WD.ZE) if (STREETS.z[z]) { const px = 50 + 8.7, pz = z + 7.7; P(px, pz); plate(STREETS.x[50], px, 2.85, pz, 'z'); plate(STREETS.z[z], px, 3.35, pz, 'x'); }
  for (const z of WD.CZ) for (const x of WD.CX) { const px = x + 7.7, pz = z + 7.7; P(px, pz); plate(STREETS.zE[z], px, 2.85, pz, 'x'); plate(STREETS.x[x], px, 3.35, pz, 'z'); }
  for (const bz of WD.BR) for (const sx of [-1, 1]) { const px = sx * 47, pz = bz - 9.6; for (const dx of [-1.3, 1.3]) P(px + dx, pz, 4.4); plate(STREETS.bridge[bz], px, 3.7, pz, 'x', 3.4, 0.84); }
}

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
  coastGraph();
}

// ---------- materials ----------
let MAT;
function makeMaterials() {
  const F = {}; for (const k of ['plaster', 'classic', 'brick', 'glass', 'villa']) F[k] = facade(k);
  F.shop = shopTex();
  const fm = k => { const m = new THREE.MeshLambertMaterial({ map: F[k].map, emissiveMap: F[k].lit, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, vertexColors: true }); WD.mats.push(m); return m; };
  MAT = {
    plaster: fm('plaster'), classic: fm('classic'), brick: fm('brick'), glass: fm('glass'), villa: fm('villa'), shop: fm('shop'),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
    road: new THREE.MeshLambertMaterial({ map: roadTex(), vertexColors: true }),
    curb: new THREE.MeshLambertMaterial({ map: curbTex(), vertexColors: true }),
    tile: new THREE.MeshLambertMaterial({ map: tileTex(), vertexColors: true }),
    grass: new THREE.MeshLambertMaterial({ map: grassTex(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }),
    signs: new THREE.MeshLambertMaterial({ map: streetSignAtlas(), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 }),
    sea: waterMat({ deep: '#1d6d86', amp: 1, scale: 0.6 }), nile: waterMat({ deep: '#2a6f6a', amp: 0.8, scale: 1 }), lagoon: waterMat({ deep: '#21b8c4', amp: 0.4, scale: 1.4, glow: 0.24 }),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  for (const k of ['plaster', 'classic', 'brick', 'glass', 'villa', 'shop', 'plain', 'tile', 'curb', 'grass', 'road']) { streetGlow(MAT[k], k); pbrPair(k, MAT[k]); }
  MAT.signs.emissiveMap = MAT.signs.map; WD.signs.push(MAT.signs);
}

// Night street light without lights: surfaces near the ground pick up a glow that fades with height (sodium amber in Masr,
// white LED in Egypt), and asphalt gets a sheen that mirrors the sky and the low sun. All of it is one term per pixel.
const NIGHT_U = { uGlow: { value: 0 }, uSheen: { value: new THREE.Color(0, 0, 0) }, uSunC: { value: new THREE.Color(0, 0, 0) }, uSunD: { value: new THREE.Vector3(0, 1, 0) } };
const GLOW_K = { road: 1.15, grass: 0.35, glass: 0.4, shop: 0.95 };
function streetGlow(m, kind, pbr) {
  const road = kind === 'road';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, NIGHT_U, road && pbr ? GFX_U : null);
    if (pbr) for (const [a, b] of PBR_FRAG(road)) sh.fragmentShader = sh.fragmentShader.replace(a, b);
    if (road && pbr) sh.fragmentShader = 'uniform sampler2D uRefl, uNoise; uniform mat4 uReflM; uniform float uReflOn;\n' + sh.fragmentShader;
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWp = (modelMatrix * wq).xyz; }');
    sh.fragmentShader = 'varying vec3 vWp; uniform float uGlow; uniform vec3 uSheen, uSunC, uSunD;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float city = smoothstep(-480.0, -430.0, vWp.z) * (1.0 - smoothstep(400.0, 470.0, abs(vWp.x))) * (1.0 - smoothstep(395.0, 430.0, vWp.z));
        vec3 lampC = mix(vec3(1.0, 0.56, 0.24), vec3(0.72, 0.8, 1.0) * 0.7, smoothstep(60.0, 110.0, vWp.x));
        float ripple = 0.72 + 0.28 * sin(vWp.x * 0.185) * sin(vWp.z * 0.165);
        totalEmissiveRadiance += diffuseColor.rgb * lampC * (uGlow * city * ripple * exp(-max(vWp.y, 0.0) * 0.2) * ${(GLOW_K[kind] ?? 0.8).toFixed(2)});
        ${road ? `vec3 V = normalize(cameraPosition - vWp); float fr = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0), gr = 0.55 + diffuseColor.g * 1.6;
        totalEmissiveRadiance += uSheen * fr * gr + uSunC * pow(max(dot(reflect(-uSunD, vec3(0.0, 1.0, 0.0)), V), 0.0), 24.0) * fr * gr;${pbr ? ROAD_REFL : ''}` : ''}
        ${kind === 'shop' ? 'float hi = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)), lo = min(totalEmissiveRadiance.r, min(totalEmissiveRadiance.g, totalEmissiveRadiance.b)); totalEmissiveRadiance *= 1.0 + 1.6 * uGlow * (hi - lo) / max(hi, 0.05);' : ''} }`);
  };
  m.customProgramCacheKey = () => 'glow' + kind + (pbr ? 'P' : '');
}

// ---------- helpers ----------
function plane(scene, x0, x1, z0, z1, y, color, mat) {
  // cut into ~120 m pieces: one kilometre-wide triangle interpolates depth too coarsely and flickers through what lies on it
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.min(50, Math.ceil((x1 - x0) / 120)), Math.min(50, Math.ceil((z1 - z0) / 120))); if (!mat) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (x1 - x0) / 3.2, u.getY(i) * (z1 - z0) / 3.2); }
  const m = new THREE.Mesh(g, mat || pbrPair('dirt', new THREE.MeshLambertMaterial({ color })));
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
  B('tile', cx, cz).b.box(cx, 0, cz, w, 0.15, d, color === '#b9b2a6' ? '#ffffff' : color, { ao: false, topUV: (x, z) => [x / 3, z / 3] });
  AREAS.push({ x0, x1, z0, z1, y: 0.15 });
  if (curb) {
    const c = B('curb', cx, cz).b, t = 0.35;
    c.box(cx, 0, z0 + t / 2, w, 0.2, t, '#ffffff'); c.box(cx, 0, z1 - t / 2, w, 0.2, t, '#ffffff');
    c.box(x0 + t / 2, 0, cz, t, 0.2, d, '#ffffff'); c.box(x1 - t / 2, 0, cz, t, 0.2, d, '#ffffff');
  }
}

// ---------- Masr buildings ----------
const SHOP_POOLS = [];
function masrBuilding(x0, x1, z0, z1, sides, o = {}) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const near = cx > -140 ? 4 : 0;
  const floors = o.floors || RI(3 + (near ? 2 : 0), 9 + near), h = floors * 3.5;
  const brick = o.brick ?? rnd() < 0.4, kind = o.kind && !brick ? o.kind : brick ? 'brick' : (near && rnd() < 0.4 ? 'classic' : 'plaster'), col = brick ? '#ffffff' : kind === 'classic' ? pick(['#ffffff', '#f6ead8', '#f0e4cf', '#fbe9d2']) : pick(PAL), uo = RI(0, 3) * 0.25;
  B(kind, cx, cz).b.box(cx, 0, cz, w, h, d, col, { uo });
  // ground-floor shops on every street-facing side
  if (!o.noShops) { const S = B('shop', cx, cz).b, e = 0.07, y0 = 0.15, y1 = 3.45, su = () => RI(0, 7) * 0.125;
    for (const sd of sides) {
      if (sd === 0) S.face(x0, z1 + e, x1, z1 + e, y0, y1, 0, 1, '#ffffff', su()); else if (sd === 1) S.face(x1, z0 - e, x0, z0 - e, y0, y1, 0, -1, '#ffffff', su());
      else if (sd === 2) S.face(x1 + e, z1, x1 + e, z0, y0, y1, 1, 0, '#ffffff', su()); else S.face(x0 - e, z0, x0 - e, z1, y0, y1, -1, 0, '#ffffff', su());
      // at night the open shops spill warm light onto the pavement in front of them
      const [ax, az, bx, bz, nx, nz] = sd === 0 ? [x0, z1, x1, z1, 0, 1] : sd === 1 ? [x0, z0, x1, z0, 0, -1] : sd === 2 ? [x1, z0, x1, z1, 1, 0] : [x0, z0, x0, z1, -1, 0];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 7));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, px = lerp(ax, bx, t) + nx * 1.7, pz = lerp(az, bz, t) + nz * 1.7; SHOP_POOLS.push([px, pz, groundY(px, pz) + 0.02, 5.2, '#8a6a40']); }
    } }
  COL.box(x0, x1, z0, z1, h, { bld: brick ? 'brick' : 'masr' }); WD.fronts.push({ x0, x1, z0, z1, sides, floors, shops: !o.noShops });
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
    sign(scene, 'موقف ميكروباص الدقي', '#2f6f8f', '#fff', cx, 4.6, iz1 - 3.4, 0, 12, 2);
    // the Sahel bus stop at the east end of the station
    P.box(ix1 - 4, 0.15, iz1 - 3, 5, 0.12, 1.8, '#d8d2c4'); P.box(ix1 - 4, 2.65, iz1 - 3, 5.4, 0.12, 2.2, '#1d6fb8');
    for (const s of [-1, 1]) P.box(ix1 - 4 + s * 2.3, 0.15, iz1 - 3.7, 0.12, 2.5, 0.12, '#555');
    sign(scene, 'أتوبيس الساحل · Sahel bus', '#1d6fb8', '#fff', ix1 - 4, 3.1, iz1 - 1.85, 0, 5, 0.8);
    WD.pos.busCairo = { x: ix1 - 4, z: iz1 - 0.6 };
    return;
  }
  if (special === 'park') {
    P.box(cx, 0.15, cz, ix1 - ix0 + 6, 0.05, iz1 - iz0 + 6, '#6d9a4c');
    for (let i = 0; i < 18; i++) { const x = R(ix0, ix1), z = R(iz0, iz1); leafTree(x, z, 0.2, R(2.5, 4), R(2.4, 3.6)); COL.box(x - .4, x + .4, z - .4, z + .4, 4); }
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
    // green neon: rings on the minaret balconies and round the dome, as on every neighbourhood mosque
    const N = B('neon', cx, cz).b, ring = (x, y, z, r) => N.geo(new THREE.TorusGeometry(r, 0.07, 4, 24).rotateX(Math.PI / 2), mtx(x, y, z), '#1fe06a');
    ring(nx, 18.4, nz, 2.68); ring(nx, 17.6, nz, 2.68); ring(nx, 26.35, nz, 2.18); ring(nx, 30, nz, 1.6); ring(mx, 11.1, mz, 7.62); ring(mx, 9.3, mz, 7.62);
    for (let k = -3; k <= 3; k++) N.box(mx + k * 4, 0.5, mz + 14.06, 0.09, 7.6, 0.06, '#1fe06a', { ao: false });
    SHOP_POOLS.push([mx, mz + 17, 0.2, 26, '#1c8a48'], [nx, nz, 0.2, 14, '#1c8a48']);
    return;
  }
  if (special === 'hospital') {
    B('plaster', cx, cz).b.box(cx, 0, cz, ix1 - ix0, 17.5, iz1 - iz0, '#f4f4f0', { uo: 0 });
    COL.box(ix0, ix1, iz0, iz1, 17.5, { bld: 'masr' });
    sign(scene, 'مستشفى الجيزة العام', '#fff', '#c8102e', cx, 14, iz1 + 0.1, 0, 14, 2.4);
    sign(scene, 'طوارئ', '#c8102e', '#fff', cx, 3.4, iz1 + 0.1, 0, 6, 1.2);
    return;
  }
  if (cx > -210 && !special) for (let x = x0 + 6; x < x1 - 4; x += R(9, 15)) for (const z of [z0 + 1.1, z1 - 1.1]) if (rnd() < 0.55 && !(Math.abs(z - 9) < 4 && x > -105 && x < -55)) streetTree(x, z);
  // regular block: split into lots
  const nx = (ix1 - ix0) > 36 ? (rnd() < 0.5 ? 3 : 2) : ((ix1 - ix0) > 18 ? 2 : 1);
  const nz = (iz1 - iz0) > 36 ? (rnd() < 0.5 ? 3 : 2) : ((iz1 - iz0) > 18 ? 2 : 1);
  const cuts = (a, b, n) => { const r = [a]; for (let i = 1; i < n; i++) r.push(a + (b - a) * i / n + R(-2, 2)); r.push(b); return r; };
  const xs = cuts(ix0, ix1, nx), zs = cuts(iz0, iz1, nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const sides = []; if (j === nz - 1) sides.push(0); if (j === 0) sides.push(1); if (i === nx - 1) sides.push(2); if (i === 0) sides.push(3);
    const bx0 = xs[i] + 0.25, bx1 = xs[i + 1] - 0.25, bz0 = zs[j] + 0.25, bz1 = zs[j + 1] - 0.25;
    masrBuilding(bx0, bx1, bz0, bz1, sides, special === 'edge' ? { brick: true, floors: RI(2, 5), noShops: rnd() < 0.6 } : {});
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
    B('grass', cx, cz).b.box(cx, 0, cz, x1 - x0, 0.12, z1 - z0, '#ffffff', { ao: false, top: false });
    { const nx = Math.ceil((x1 - x0) / 24), nz = Math.ceil((z1 - z0) / 24), w = (x1 - x0) / nx, d = (z1 - z0) / nz; // laid in strips, like turf: huge triangles lose depth precision
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) B('grass', cx, cz).b.box(x0 + (a + 0.5) * w, 0, z0 + (b + 0.5) * d, w, 0.12, d, '#ffffff', { ao: false, sides: false, topUV: (x, z) => [x / 8, z / 8] }); }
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
      villa(scene, px0, px1, pz0, pz1, face); dressPlot(px0, px1, pz0, pz1, face, a > 0, b > 0);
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
  const lm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 40), MAT.lagoon);
  lm.scale.set(32, 1, 48); lm.position.set(cx, 0.2, cz); scene.add(lm); WD.lagoonE = { x: cx, z: cz, rx: 32, rz: 48 };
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
  sidewalk(37.5, 42, -398, 395, '#cfc5b0', false);
  for (let z = -396; z < 396; z += 66) { const z2 = Math.min(396, z + 66), cz = (z + z2) / 2;
    B('tile', 60, cz).b.box(59.6, 0, cz, 3.2, 0.15, z2 - z, '#ffffff', { ao: false, topUV: (x, zz) => [x / 3, zz / 3] });
    B('grass', 80, cz).b.box(79.5, 0, cz, 37, 0.1, z2 - z - 4, '#e6f0d8', { ao: false, topUV: (x, zz) => [x / 8, zz / 8] });
    for (let k = 0; k < 3; k++) { const pz = z + 8 + k * 22; if (pz < 392 && !WD.BR.some(b => Math.abs(pz - b) < 12)) { palm(66, pz, 0.9); B('plain', 63, pz).b.box(62.6, 0.1, pz + 5, 0.6, 0.45, 2.2, '#7a5a3a'); } }
  }
  // corniche café
  B('glass', 72, -40).b.box(72, 0, -40, 10, 4, 10, '#ffffff'); COL.box(67, 77, -45, -35, 4, { bld: 'glass' });
  sign(scene, 'Corniche Café', '#f6f1e8', '#1f8a8a', 66.85, 3.3, -40, -Math.PI / 2, 8, 1.2);
  WD.pos.cornLatte = { x: 64, z: -40 };
  WD.pedRects.push({ x0: 60, x1: 96, z0: -385, z1: 395, zone: 'mid' });
}

// Screen-door fade for anything within a few metres of the camera (interleaved-gradient-noise dither).
function nearFade(m, near = 2.2, far = 6.5) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vCamD;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCamD = -mvPosition.z;');
    sh.fragmentShader = 'varying float vCamD;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float fadeK = smoothstep(${near.toFixed(2)}, ${far.toFixed(2)}, vCamD);
      if (fadeK < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > fadeK) discard;`);
  };
  m.customProgramCacheKey = () => 'nearfade' + near + far;
}

// ---------- lamps (instanced) ----------
function lamps() {
  const pts = [];
  for (let z = -380; z <= 390; z += 22) { pts.push([-40.5, z], [40.5, z]); }
  for (const x of WD.CX) for (let z = -295; z <= 295; z += 28) pts.push([x - 7.5, z]);
  for (let x = -40; x <= 40; x += 20) for (const z of WD.BR) pts.push([x, z - 8.6], [x, z + 8.6]);
  for (const x of WD.RXM) for (let z = -380; z <= 390; z += 38) if (!WD.ZS.some(zz => Math.abs(zz - z) < 9)) pts.push([x + hwOf(x) + 0.5, z]);
  // Masr's cross streets get lamps too (one side, as in Dokki), so the roads you drive at night aren't black
  for (const z of WD.ZS) for (let x = -392; x <= -58; x += 34) if (!WD.RXM.some(xx => Math.abs(xx - x) < 11)) pts.push([x, z + 7.5]);
  coastLampPts(pts);
  const pools = [];
  for (const [x, z] of pts) { const y = groundY(x, z), masr = x < -45; inst('lampP', mtx(x, y, z, 0, 1, 1, 1), '#3a3a3a'); inst('lampB', mtx(x, y + 6.2, z), masr ? '#ffcf8a' : x < 100 ? '#ffe0b0' : '#eef4ff');
    pools.push([x + (masr ? -2.2 : 0), z, y, masr ? 15 : 14, masr ? '#ffb066' : x < 100 ? '#ffb870' : '#c4d4f0']); }
  WD.poolPts = pools;
}

// ---------- street life: trees, parked cars, overhead wires ----------
function streetTree(x, z) {
  leafTree(x, z, 0.15, R(2.6, 3.6), R(2.2, 3.1));
  COL.box(x - .3, x + .3, z - .3, z + .3, 4);
}
let PARKED = [];
function parkedCars() {
  const avoid = [[-78, 3.4], [-140, 4.2], [-300, 73.4], [-123.2, 40], [-88, 9], [-150, 9], [-100, -9], [-225, 9]];
  const ok = (x, z) => !avoid.some(([a, b]) => Math.abs(a - x) < 9 && Math.abs(b - z) < 9) && !(x > -60 && WD.BR.some(b => Math.abs(z - b) < 20)) && !(WD.station && x > WD.station.x0 - 12 && x < WD.station.x1 + 12 && z > WD.station.z0 - 12 && z < WD.station.z1 + 12);
  for (const e of WD.edges) {
    const { a, b } = e; if (e.kind !== 'road' || a.zone !== 'masr' || b.zone !== 'masr' || a.x > 0 || b.x > 0 || Math.min(a.z, b.z) < WD.CITYN) continue;
    if (a.x === b.x) { const hw = hwOf(a.x), z0 = Math.min(a.z, b.z) + 12, z1 = Math.max(a.z, b.z) - 12; for (const sd of [-1, 1]) for (let z = z0; z < z1; z += R(5.4, 7)) if (rnd() < 0.5 && ok(a.x + sd * (hw - 1.25), z)) PARKED.push([a.x + sd * (hw - 1.25), z, 0]); }
    else { const z = a.z, x0 = Math.min(a.x, b.x) + 12, x1 = Math.max(a.x, b.x) - 12; for (const sd of [-1, 1]) for (let x = x0; x < x1; x += R(5.4, 7)) if (rnd() < 0.5 && ok(x, z + sd * 5.75)) PARKED.push([x, z + sd * 5.75, Math.PI / 2]); }
  }
  const CC = ['#f2f2f0', '#c9c9c4', '#2b2b2b', '#8a2c2c', '#c9b37a', '#6d8fa8', '#3f5e3a', '#dcdcdc', '#5b5b8f', '#b8862f', '#e8e2d0'];
  for (const [x, z, yaw] of PARKED) { const hx = yaw ? 2.1 : 0.9, hz = yaw ? 0.9 : 2.1; COL.box(x - hx, x + hx, z - hz, z + hz, 1.6, { parked: 1 }); WD.parked.push([rnd() < 0.55 ? 0 : 1, mtx(x, 0.0, z, yaw + (rnd() < 0.5 ? Math.PI : 0) + R(-0.04, 0.04)), pick(CC)]); }
}
const WIREG = new THREE.BoxGeometry(1, 1, 1);
function wire(P, ax, ay, az, bx, by, bz, sag) {
  const n = 6, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V3(lerp(ax, bx, t), lerp(ay, by, t) - sag * 4 * t * (1 - t), lerp(az, bz, t))); }
  for (let i = 0; i < n; i++) { const a = pts[i], c = pts[i + 1], d = c.clone().sub(a), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), d.normalize());
    P.geo(WIREG, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, V3(0.04, 0.04, L)), '#151515'); }
}
function wires() {
  for (const e of WD.edges) { const { a, b } = e; if (e.kind !== 'road' || a.zone !== 'masr' || a.x > 0 || b.x > 0 || a.x === b.x || a.z < WD.CITYN) continue;
    for (let k = 0, n = RI(1, 3); k < n; k++) { const x = R(Math.min(a.x, b.x) + 12, Math.max(a.x, b.x) - 12); wire(B('plain', x, a.z).b, x, R(6.5, 9), a.z - 7.2, x + R(-4, 4), R(6.5, 9), a.z + 7.2, R(0.5, 1.1)); } }
}

// ---------- landmarks ----------
function lion(P, x, z, dir) { // Kasr El Nil bridge lion on its plinth (bronze, recumbent, facing outward)
  P.box(x, 0, z, 3.6, 1.0, 1.9, '#bdb39f'); P.box(x, 1.0, z, 3.3, 0.9, 1.6, '#d6ccb6'); P.box(x, 1.9, z, 3.5, 0.18, 1.8, '#bdb39f');
  const L = (dx, y, dz, w, h, d) => P.box(x + dir * dx, 2.08 + y, z + dz, w, h, d, '#4f4230', { ao: false });
  L(-0.2, 0, 0, 2.3, 0.75, 0.9); L(0.95, 0, 0, 0.9, 1.15, 1.1); L(1.25, 0.6, 0, 0.7, 0.62, 0.7); L(1.62, 0.66, 0, 0.3, 0.3, 0.4);
  for (const s of [-1, 1]) L(1.55, 0, s * 0.28, 1.1, 0.22, 0.26); L(-1.45, 0.05, 0.35, 0.6, 0.12, 0.14);
  COL.box(x - 1.8, x + 1.8, z - 0.95, z + 0.95, 3.2);
}
function cairoTower(scene, x, z) {
  const P = B('plain', x, z).b;
  P.box(x, 0, z, 16, 3.2, 16, '#d9cdb4'); P.box(x, 3.2, z, 12, 1.2, 12, '#cbbd9f');
  const c = mkCanvas(256, 512), g = c.getContext('2d'), lc = mkCanvas(128, 256), lg = lc.getContext('2d');
  g.fillStyle = '#4a3f33'; g.fillRect(0, 0, 256, 512); lg.fillStyle = '#000'; lg.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#d8c8a8'; g.lineWidth = 9; lg.strokeStyle = '#ffb469'; lg.lineWidth = 3;
  for (let i = -8; i < 16; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + s * 512 * 0.35, 512); g.stroke(); lg.beginPath(); lg.moveTo(i * 16, 0); lg.lineTo(i * 16 + s * 256 * 0.35, 256); lg.stroke(); }
  const tex = texFrom(c), lit = texFrom(lc); tex.repeat.set(4, 6); lit.repeat.set(4, 6);
  const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: lit, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 }); WD.mats.push(m);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 4.4, 80, 20, 1, true), m); shaft.position.set(x, 44.4, z); shaft.castShadow = true; scene.add(shaft);
  P.geo(new THREE.CylinderGeometry(3.25, 3.25, 80, 12), mtx(x, 44.4, z), '#3a3128');
  P.geo(new THREE.CylinderGeometry(6.2, 3.3, 7, 20, 1, true), mtx(x, 87.9, z), '#cfc0a2');
  P.geo(new THREE.CylinderGeometry(6.6, 6.6, 1.2, 20), mtx(x, 91.6, z), '#e4d9c3');
  P.geo(new THREE.CylinderGeometry(4.8, 4.8, 3.4, 16), mtx(x, 93.9, z), '#2d3a42');
  P.geo(new THREE.CylinderGeometry(5.2, 5.2, 0.6, 16), mtx(x, 95.9, z), '#e4d9c3');
  P.geo(new THREE.CylinderGeometry(0.25, 0.6, 14, 8), mtx(x, 103, z), '#d33');
  COL.box(x - 8, x + 8, z - 8, z + 8, 100, { bld: 'glass' });
  sign(scene, 'برج القاهرة · Cairo Tower', '#f2e6c8', '#5a3b1a', x - 8.05, 2.2, z, -Math.PI / 2, 9, 1.1);
  WD.pos.tower2 = { x: x - 10, z };
}
function feluccaGeo() {
  const b = new Batch();
  b.box(0, -0.25, 0, 1.6, 0.75, 5.6, '#f3f1ea', { ao: false }); b.box(0, 0.38, 0, 1.64, 0.14, 5.64, '#2f6fa6', { ao: false }); b.box(0, 0.3, 2.8, 1.0, 0.5, 0.6, '#f3f1ea', { ao: false });
  b.geo(new THREE.CylinderGeometry(0.07, 0.09, 7.5, 6), mtx(0, 4.1, 1.1), '#6b4a2b');
  const c = _col.set('#f6f0de').clone(); b.quad([0, 1.1, -2.4], [0, 1.4, 2.1], [0, 10.5, 2.9], [0, 10.5, 2.9], 1, 0, 0, [0, 0], [0, 0], [0, 0], [0, 0], c);
  b.quad([0, 1.4, 2.1], [0, 1.1, -2.4], [0, 10.5, 2.9], [0, 10.5, 2.9], -1, 0, 0, [0, 0], [0, 0], [0, 0], [0, 0], c);
  b.geo(new THREE.CylinderGeometry(0.05, 0.05, 10, 5), new THREE.Matrix4().compose(V3(0, 5.8, 0.25), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0)), V3(1, 1, 1)), '#6b4a2b');
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); return g;
}
function nileBoats(scene) {
  const segs = [[-380, -12], [12, 204], [222, 1300]];
  const im = new THREE.InstancedMesh(feluccaGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 10); im.castShadow = true; scene.add(im);
  WD.boats = { im, list: Array.from({ length: 10 }, (_, i) => { const s = segs[i % 3]; return { s, x: R(-22, 22), z: R(s[0] + 10, Math.min(s[1], 500) - 10), v: (rnd() < 0.5 ? -1 : 1) * R(1.2, 2.6), ph: R(0, 6) }; }) };
  // houseboats (awamat) moored off the Agouza bank, and two lit party boats off Garden City
  for (let k = 0; k < 4; k++) { const z = -330 + k * 34, x = -27, P = B('plain', x, z).b;
    P.box(x, -0.5, z, 7, 1.3, 18, '#5a4632', { ao: false }); P.box(x, 0.8, z, 6, 3.2, 15, pick(['#f2ede0', '#e8dcc3', '#dfe8e4']), { ao: false });
    for (let w = -6; w <= 6; w += 3) { P.box(x + 3.02, 1.7, z + w, 0.06, 1.4, 1.6, '#2b3a44', { ao: false }); }
    P.box(x, 4.0, z, 6.6, 0.25, 15.6, '#7a5a3a', { ao: false }); COL.box(x - 3.5, x + 3.5, z - 9, z + 9, 4);
  }
  for (const z of [72, 128]) { const x = 26, P = B('plain', x, z).b, N = B('neon', x, z).b;
    P.box(x, -0.4, z, 8, 1.4, 24, '#f4f4f4', { ao: false }); P.box(x, 1.0, z, 7, 2.6, 21, '#1d2b3a', { ao: false }); P.box(x, 3.6, z, 6, 2.2, 16, '#f0ebe0', { ao: false }); P.box(x, 5.8, z, 6.4, 0.2, 16.4, '#c8102e', { ao: false });
    for (const [yy, ww, dd] of [[1.0, 7.06, 21.06], [3.6, 6.06, 16.06], [5.9, 6.5, 16.5]]) for (const sd of [-1, 1]) N.box(x + sd * ww / 2, yy + 0.05, z, 0.04, 0.12, dd, pick(['#ff2a6d', '#05d9e8', '#ffd319', '#7cff4f']), { ao: false });
    COL.box(x - 4, x + 4, z - 12, z + 12, 6);
  }
}
function updateBoats(dt, t) {
  const B2 = WD.boats; if (!B2) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V3(1, 1, 1);
  B2.list.forEach((b, i) => {
    b.z += b.v * dt; if (b.z < b.s[0] + 8 || b.z > Math.min(b.s[1], 520) - 8) { b.v = -b.v; b.z = clamp(b.z, b.s[0] + 8, Math.min(b.s[1], 520) - 8); }
    e.set(Math.sin(t * 1.3 + b.ph) * 0.03, b.v > 0 ? 0 : Math.PI, Math.sin(t + b.ph) * 0.05); q.setFromEuler(e);
    m.compose(V3(b.x, 0.12 + Math.sin(t * 1.7 + b.ph) * 0.06, b.z), q, sc); B2.im.setMatrixAt(i, m);
  });
  B2.im.instanceMatrix.needsUpdate = true;
}

// ---------- instanced props ----------
function flushInst(scene) {
  const up = g => { g.translate(0, 0.5, 0); return g; };
  const lampPole = (() => { const b = new Batch(); b.geo(new THREE.CylinderGeometry(0.1, 0.14, 6.4, 6), mtx(0, 3.2, 0), '#fff'); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); return g; })();
  const D = {
    ...floraKinds(), ...dressKinds(),
    dish: [new THREE.CylinderGeometry(0.5, 0.3, 0.12, 10), new THREE.MeshLambertMaterial()],
    umbP: [up(new THREE.CylinderGeometry(0.04, 0.04, 1, 4)), new THREE.MeshLambertMaterial()],
    umbC: [new THREE.ConeGeometry(1.5, 0.6, 8), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })],
    lampP: [lampPole, new THREE.MeshLambertMaterial()],
    lampB: [new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#777' })],
    dune: [new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial()],
  };
  nearFade(D.lampP[1]); // a lamp post right in front of the camera dissolves, like the foliage does
  // one InstancedMesh per prop kind per 450 m cell, so whole cells drop out of the frustum (and the shadow pass)
  for (const k in INST) {
    const [g, m] = D[k], cells = {}, cell = k === 'palmC' || k === 'treeC' ? 200 : NEARBY[k] ? 130 : 450; // crowns carry the triangles: cull them finer
    for (const it of INST[k]) { const e = it[0].elements, key = Math.floor(e[12] / cell) + ':' + Math.floor(e[14] / cell); (cells[key] || (cells[key] = [])).push(it); }
    for (const key in cells) {
      const list = cells[key], im = new THREE.InstancedMesh(g, m, list.length);
      list.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, new THREE.Color(c)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
      im.castShadow = !NOSHADOW[k]; im.receiveShadow = !!DECALS[k]; im.userData.cut = NEARBY[k] || 0;
      scene.add(im);
    }
    if (k === 'lampB') { WD.lamps = m; WD.lampPts = INST[k].map(([mm, c]) => [mm.elements[12], mm.elements[13], mm.elements[14], c]); }
  }
}

// Parked cars: all of them in one BatchedMesh (one multi-draw, culled per car). Cars near the camera use the
// full body, the rest a low-detail one; updateParked swaps them as the camera moves.
function parkedBatch(scene) {
  const G = []; for (const k of ['old', 'sedan']) { const hi = parkedCarGeo(k); G.push(hi, parkedCarGeo(k, true), proxyCarGeo(hi)); }
  let nv = 0; for (const g of G) nv += g.attributes.position.count;
  const bm = new THREE.BatchedMesh(WD.parked.length, nv, 0, PARKED_M); bm.castShadow = true; bm.receiveShadow = true; bm.frustumCulled = false;
  const gid = G.map(g => bm.addGeometry(g)), c = new THREE.Color();
  WD.parkedLOD = { bm, gid, list: WD.parked.map(([k, m, col]) => { const id = bm.addInstance(gid[k * 3 + 2]); bm.setMatrixAt(id, m); bm.setColorAt(id, c.set(col)); const e = new THREE.Vector3().setFromMatrixPosition(m); return { id, k, x: e.x, z: e.z, lv: 2, on: true }; }) };
  scene.add(bm);
}
// level 0 (full) under ~45 m, 1 (reduced) under ~110 m, 2 (boxes) beyond; hidden past the fog
function updateParked(cx, cz, far) {
  const L = WD.parkedLOD; if (!L) return;
  for (const p of L.list) {
    const d = Math.hypot(p.x - cx, p.z - cz), h = 6, lv = d < (p.lv === 0 ? 45 + h : 45) ? 0 : d < (p.lv <= 1 ? 110 + h : 110) ? 1 : 2, on = d < far;
    if (lv !== p.lv) { p.lv = lv; L.bm.setGeometryIdAt(p.id, L.gid[p.k * 3 + lv]); }
    if (on !== p.on) { p.on = on; L.bm.setVisibleAt(p.id, on); }
  }
}
// Static scenery past the fog is skipped entirely (the far plane stays long for the skyline landmarks).
function distanceCull(cx, cz, far) {
  for (const [o, x, z, r] of WD.cullList) o.visible = Math.hypot(x - cx, z - cz) - r < far;
}
function buildCullList(scene) {
  WD.cullList = [];
  for (const o of scene.children) {
    if (!(o.isMesh || o.isInstancedMesh) || o.isBatchedMesh || o.isSkinnedMesh || o.material.fog === false || !o.geometry) continue;
    if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); } else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const bs = (o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
    if (bs.radius > 600) continue; // ground, sea, river
    WD.cullList.push([o, bs.center.x, bs.center.z, bs.radius - (o.userData.cut || 0)]);
  }
}

// ---------- the whole city ----------
function buildWorld(scene) {
  makeMaterials(); buildGraph();
  const sand = (() => { const c = mkCanvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#d9bd8e'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 4000, 0.35, ['#c9a874', '#e8d1a6', '#bf9b66']); const t = texFrom(c); t.repeat.set(400, 400); return t; })();
  plane(scene, -3000, 3000, -3000, 3000, -0.06, null, pbrPair('sand', new THREE.MeshLambertMaterial({ map: sand, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })));
  plane(scene, -446, -35, -398, 400, 0, '#ab9a7f');
  plane(scene, 35, 100, -398, 400, 0, '#bcae91');
  plane(scene, 100, 446, -398, -370, 0, '#bcae91');
  plane(scene, 100, 446, -370, 400, -0.01, '#9fbf7a');
  plane(scene, -446, -35, -446, -398, 0, '#ab9a7f');
  plane(scene, -35, 35, NC.SHORE - 1, 1400, 0.05, null, MAT.nile);
  // river banks + promenades
  for (const s of [-1, 1]) {
    for (let z = -398; z < 400; z += 80) { const z2 = Math.min(400, z + 80), cz = (z + z2) / 2; B('plain', s * 36, cz).b.box(s * 36.2, -0.3, cz, 2.4, 0.9, z2 - z, '#b5a88f'); }
    for (let z = -380; z < 395; z += 26) if (!WD.BR.some(b => Math.abs(z - b) < 14)) palm(s * 38.8, z, 0.85);
  }
  // Nile colliders, world bounds (the sea and the coast's own bounds are in coast.js)
  for (const [a, b] of [[NC.SHORE, -398], [-382, -8], [8, 202], [218, 1400]]) COL.box(-35, 35, a, b, 0.5, { water: 1 });
  COL.box(-3000, -447, -447, 3000, 50); COL.box(447, 3000, -3000, 3000, 50); COL.box(-3000, 3000, 402, 3000, 50);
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
  // west edge: unfinished brick sprawl beyond the last road; north of Rod El Farag Axis: El Warraq
  for (let j = 0; j < zs.length - 1; j++) masrBlock(scene, -445, -407, zs[j] + 7, zs[j + 1] - 7, 'edge');
  for (let i = 0; i < WD.RXM.length - 1; i++) masrBlock(scene, WD.RXM[i] + hwOf(WD.RXM[i]), WD.RXM[i + 1] - hwOf(WD.RXM[i + 1]), -440, WD.ZS[0] - 7, 'edge');
  // promenade west
  sidewalk(-42, -37.5, -382, 395, '#cfc5b0', false);
  // ahwa furniture (north sidewalk of block 4,6)
  const ah = { x: -88, z: 9.2 }; WD.pos.ahwa = ah;
  dressAhwa(scene, ah);
  sign(scene, 'قهوة عم صلاح', '#1f4f3a', '#f6e7b4', -88, 3.4, 11.12, Math.PI, 7, 1.3);
  // coloured bulbs strung over the ahwa and the streets around it
  const festoon = (x, z0, z1, y) => { const N = B('neon', x, z0).b, W = B('plain', x, z0).b, n = Math.round((z1 - z0) / 1.1);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, yy = y - Math.sin(t * Math.PI) * 1.3; N.geo(new THREE.OctahedronGeometry(0.13, 0), mtx(x, yy - 0.12, lerp(z0, z1, t)), ['#ffd37a', '#ff5a3c', '#5fd06a', '#ffd37a', '#5aa8ff'][k % 5]); W.box(x, yy, lerp(z0, z1, t), 0.03, 0.03, (z1 - z0) / n, '#222', { ao: false }); } };
  for (const x of [-64, -76, -90, -104, -134, -150, -166, -206, -222, -238]) festoon(x, -11, 11, 7.6);
  for (const z of [70, -70]) for (const x of [-70, -100, -150, -220]) festoon(x, z - 11, z + 11, 7.6);
  for (let k = 0; k < 5; k++) SHOP_POOLS.push([ah.x - 8 + k * 4, 9.4, 0.17, 7, '#e08a3c']);
  // carts and stalls
  const cart = (x, z, c, label) => { const P = B('plain', x, z).b; P.box(x, 0.15, z, 2.4, 1.0, 1.2, c); P.box(x, 1.15, z, 2.6, 0.08, 1.4, '#eeeeee'); for (const s of [-1, 1]) P.box(x + s * 1.2, 1.15, z, 0.06, 1.2, 0.06, '#555'); P.box(x, 2.35, z, 2.8, 0.1, 1.6, '#c8102e'); COL.box(x - 1.2, x + 1.2, z - .6, z + .6, 1.2); sign(scene, label, '#ffffff', '#c8102e', x, 1.95, z + 0.75, 0, 2.4, 0.6); };
  cart(-150, 8.8, '#f2c14e', 'كشري'); WD.pos.koshary = { x: -150, z: 10.8 };
  cart(-100, -9.2, '#2a7d4f', 'فول وطعمية'); WD.pos.foul = { x: -100, z: -11.2 };
  B('plain', -225, 10).b.box(-225, 0.15, 9.5, 4, 2.6, 2, '#d8c9a8'); COL.box(-227, -223, 8.5, 10.5, 2.6); sign(scene, 'عيش مدعم', '#d8c9a8', '#7a1010', -225, 2.2, 8.45, Math.PI, 3.6, 0.8); WD.pos.bread = { x: -225, z: 6.8 };
  WD.pos.station = { x: -155, z: -12 };
  WD.pos.hospital = { x: -225, z: 202 };
  WD.pos.omhassan = { x: -238, z: 8.2 }; WD.pos.abusamir = { x: -300, z: 131 }; WD.pos.soheir = { x: -165, z: 219 }; WD.pos.reda = { x: -345, z: -61 };
  WD.pos.bridge = { x: 0, z: 0 };
  WD.pos.spawn = { x: -70, z: 9.5 };
  cornicheEast(scene); compound(scene); northCoast(scene);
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
  streetSigns(); parkedCars(); wires(); nileBoats(scene);
  for (const z of [-10.6, 10.6]) for (const sx of [-1, 1]) lion(B('plain', sx * 40, z).b, sx * 40, z, sx);
  cairoTower(scene, 68, -155);
  // the Citadel on the Muqattam skyline: Muhammad Ali mosque domes + pencil minarets
  const cit = new THREE.MeshLambertMaterial({ color: '#cbb894', fog: false }), CG = new THREE.Group(); CG.position.set(900, 0, 1250); scene.add(CG);
  const cm = (geo, x, y, z) => { const m = new THREE.Mesh(geo, cit); m.position.set(x, y, z); CG.add(m); };
  cm(new THREE.BoxGeometry(260, 60, 120), 0, 30, 0); cm(new THREE.BoxGeometry(90, 40, 90), 0, 80, 0); cm(new THREE.SphereGeometry(42, 20, 10, 0, 6.3, 0, 1.6), 0, 100, 0);
  for (const s of [-1, 1]) { cm(new THREE.SphereGeometry(22, 14, 8, 0, 6.3, 0, 1.6), s * 50, 100, 0); cm(new THREE.CylinderGeometry(4, 5, 150, 8), s * 52, 135, 52); cm(new THREE.ConeGeometry(5, 26, 8), s * 52, 223, 52); }
  dressMasr(); dressRoad(); dressEgypt(); lifeWorld(scene); dressFacades(); scanLawns();
  lamps(); flushInst(scene); parkedBatch(scene);
  WD.poolPts.push(...SHOP_POOLS); makePools(scene, WD.poolPts); WD.poolPts.forEach(([, , , , c], i) => RD.pools.setColorAt(i, new THREE.Color(c))); RD.pools.instanceColor.needsUpdate = true;
  const CAST = { plaster: 1, classic: 1, brick: 1, glass: 1, villa: 1, plain: 1 };
  for (const k in BATCH) { const { kind, b } = BATCH[k]; if (!b.p.length) continue; const m = b.mesh(MAT[kind], !!CAST[kind]); if (kind === 'neon') m.receiveShadow = false; scene.add(m); }
  scene.updateMatrixWorld(true); buildCullList(scene);
  buildMinimap();
}

// ---------- map prerender: 1px = 1m over the whole playable country, Cairo to the coast ----------
const MAPB = { x0: -1460, z0: -1720, w: 1990, h: 2240 };
function buildMinimap() {
  const c = mkCanvas(MAPB.w, MAPB.h), g = c.getContext('2d'), X = x => x - MAPB.x0, Z = z => z - MAPB.z0;
  const rect = (x0, x1, z0, z1, col) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), x1 - x0, z1 - z0); };
  rect(MAPB.x0, MAPB.x0 + MAPB.w, MAPB.z0, MAPB.z0 + MAPB.h, '#d9bf8f');
  rect(NC.DELTA, 446, NC.SHORE, -446, '#97b56d');
  rect(-446, -35, -446, 400, '#b4a58b'); rect(35, 100, -398, 400, '#c4b799'); rect(100, 446, -398, -370, '#c4b799'); rect(100, 446, -370, 370, '#93bf72');
  rect(NC.WEST, NC.ALEX, NC.SHORE, NC.RZ - 7, '#efdcaa'); rect(NC.EVIL[0], NC.EVIL[1], NC.SHORE, NC.WALLZ, '#f7efdf'); rect(NC.EVIL[0], NC.EVIL[1], NC.RZ + 10, NC.RZ + 89, '#a9cc86');
  rect(NC.ALEX, NC.DELTA - 10, NC.SHORE, -1035, '#b9ac93');
  g.fillStyle = '#82ad5c'; for (const [x, z, r] of WD.farms || []) { g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); }
  rect(MAPB.x0, MAPB.x0 + MAPB.w, MAPB.z0, NC.SHORE, '#4aa9c0'); rect(-35, 35, NC.SHORE, 520, '#3f97a8');
  g.strokeStyle = '#5a5752'; g.lineCap = 'square';
  for (const e of WD.edges) { g.lineWidth = e.a.x === e.b.x ? 2 * hwOf(e.a.x) : 14; g.beginPath(); g.moveTo(X(e.a.x), Z(e.a.z)); g.lineTo(X(e.b.x), Z(e.b.z)); g.stroke(); }
  const cols = { brick: '#a4583a', masr: '#9b8c74', villa: '#f6f2e9', glass: '#7fb2d4', wall: '#f1e6cc' };
  for (const [, list] of COL.map) for (const b of list) if (b.bld && !b._m) { b._m = 1; g.fillStyle = cols[b.bld]; g.fillRect(X(b.x0), Z(b.z0), Math.max(1, b.x1 - b.x0), Math.max(1, b.z1 - b.z0)); }
  WD.mapCanvas = c;
}
