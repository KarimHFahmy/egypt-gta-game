'use strict';
// ---------- The North Coast ----------
// Compressed but real geography. Leaving Giza, the Ring Road becomes the Cairo–Alexandria Desert Road and runs
// north (toll plaza, compound billboards, the Wadi El Natrun rest stop, pivot farms) to the coast at the western
// edge of Alexandria. From that junction the International Coastal Road heads west: first the old, public beaches
// of Agami ("Good Sahel"), then empty coast, then the walled resorts of Sidi Abdel Rahman ("Evil Sahel"), and at
// the end of the road the Ras El Hekma megaproject under construction. North is -z, west is -x.
const NC = {
  DX: -400,                 // desert road (continues the Ring Road)
  RZ: -1150,                // International Coastal Road
  SHORE: -1210,             // waterline
  ALEX: -382,               // Alexandria starts east of the junction and runs to DELTA
  DELTA: -150,              // the Nile Delta's farmland, east of Alexandria
  GOOD: [-790, -410],       // Agami: public beaches, old chalets
  EVIL: [-1380, -980],      // Sidi Abdel Rahman: walled resort
  GATE: -1180, WALLZ: -1160, WEST: -1440,
  DZ: [-390, -485, -580, -675, -770, -865, -960, -1055, -1150],
  CXS: [-400, -500, -600, -700, -800, -900, -1000, -1100, -1200, -1300, -1400],
};
function coastGraph() {
  for (let j = 1; j < NC.DZ.length; j++) edge(node(NC.DX, NC.DZ[j - 1], 'masr'), node(NC.DX, NC.DZ[j], 'masr'));
  for (let i = 1; i < NC.CXS.length; i++) edge(node(NC.CXS[i - 1], NC.RZ, 'masr'), node(NC.CXS[i], NC.RZ, 'masr'));
}
// how clear the air is (0: Cairo dust, 1: resort-clean) for fog, sky and grade
function hazeAt(x, z) {
  if (z < -1040) return x < NC.EVIL[1] + 30 ? 1 : 0.62;
  if (z < -440) return 0.45;
  return clamp((x + 40) / 160, 0, 1);
}
// named stretches of the trip, for arrival banners (null: use the zone's banner)
function regionAt(x, z) {
  if (z > -440) return null;
  if (z > -1110) return x > NC.DX - 60 && x < NC.DX + 60 ? 'desert' : null;
  if (x > NC.EVIL[0] && x < NC.EVIL[1]) return z < NC.WALLZ ? null : 'evil';
  if (x > NC.GOOD[0] && x < NC.ALEX) return 'good';
  return 'coast';
}
function coastDistrict(x, z) {
  if (z > -440) return x < -35 ? ['الوراق', 'El Warraq'] : x < 35 ? ['النيل', 'The Nile'] : ['الدلتا', 'The Delta'];
  if (x > NC.DELTA) return Math.abs(x) < 35 ? ['النيل', 'The Nile'] : ['الدلتا', 'The Delta'];
  if (z > -1100) return Math.abs(x - NC.DX) < 80 ? ['طريق مصر إسكندرية الصحراوي', 'Cairo–Alexandria Desert Road'] : ['الصحرا الغربية', 'Western Desert'];
  if (x > NC.ALEX) return ['الإسكندرية', 'Alexandria'];
  if (x > NC.GOOD[0]) return ['الساحل الطيب · العجمي', 'Good Sahel · Agami'];
  if (x > NC.EVIL[1]) return ['العلمين · الطريق الساحلي', 'El Alamein · Coastal Road'];
  if (x > NC.EVIL[0]) return ['الساحل الشرير · سيدي عبد الرحمن', 'Evil Sahel · Sidi Abdel Rahman'];
  return ['رأس الحكمة', 'Ras El Hekma'];
}
const COAST_LABELS = [[-330, -740, ['وادي النطرون', 'WADI EL NATRUN']], [-1340, -1080, ['رأس الحكمة ←', '← RAS EL HEKMA']], [-300, -425, ['الوراق', 'EL WARRAQ']], [-470, -820, ['طريق مصر إسكندرية الصحراوي', 'CAIRO–ALEX DESERT ROAD']], [-600, -1190, ['الساحل الطيب · العجمي', 'GOOD SAHEL · AGAMI']],
  [-1180, -1192, ['الساحل الشرير', 'EVIL SAHEL']], [-1180, -1120, ['سيدي عبد الرحمن', 'SIDI ABDEL RAHMAN']], [-275, -1110, ['الإسكندرية', 'ALEXANDRIA']], [-800, -1300, ['البحر المتوسط', 'MEDITERRANEAN SEA']], [140, -800, ['الدلتا', 'NILE DELTA']], [-885, -1130, ['العلمين', 'EL ALAMEIN']]];

// lamp posts along both roads (merged into the city's instanced lamps)
function coastLampPts(pts) {
  for (let z = -430; z > NC.RZ + 20; z -= 48) pts.push([NC.DX + 8.6, z]);
  for (let x = NC.DX - 30; x > NC.CXS[NC.CXS.length - 1]; x -= 44) pts.push([x, NC.RZ + 8.6]);
}

function northCoast(scene) {
  const P = n => B('plain', n[0], n[1]).b;
  // ground: sea, beach, the strip of road-side sand, the Agami and resort plots
  plane(scene, -3000, 3000, -3000, NC.SHORE, 0.04, null, MAT.sea);
  plane(scene, NC.WEST - 300, 600, NC.SHORE - 1, NC.RZ - 7, 0, '#ecd8a8');
  plane(scene, NC.GOOD[0], NC.ALEX, NC.RZ + 7, -1030, 0, '#cdbb98');
  COL.box(-3000, 3000, -3000, NC.SHORE - 1, 0.5, { water: 1 });
  COL.box(-3000, NC.WEST, -3000, 3000, 50);
  // the Delta: a patchwork of fields either side of the river, from El Warraq to the sea
  for (let x = NC.DELTA; x < 446; x += 55) for (let z = NC.SHORE + 4; z < -452; z += 48) { if (x < 36 && x + 55 > -36) continue;
    const w = Math.min(55, 446 - x) - 3, d = Math.min(48, -452 - z) - 3, cx = x + w / 2 + 1.5, cz = z + d / 2 + 1.5;
    P([cx, cz]).box(cx, 0, cz, w, 0.06, d, pick(['#6f9a45', '#7fa64e', '#8ea957', '#a3a35a', '#5e8a3c', '#9c8a5a']), { ao: false }); }
  for (let i = 0; i < 60; i++) { const x = R(NC.DELTA + 10, 440), z = R(NC.SHORE + 10, -470); if (Math.abs(x) > 45) palm(x, z, R(0.8, 1.05)); }
  desertRoad(scene); alexandria(scene); goodSahel(scene); evilSahel(scene); rasElHekma(scene);
  // El Alamein: the stretch Sayed tells you to drive past, between Agami and the white wall
  { const x = -880, z = NC.RZ + 10.5, Q = P([x, z]); for (const s of [-1.9, 1.9]) { Q.box(x, 0, z + s, 0.25, 4.2, 0.25, '#9aa3a8'); COL.box(x - .2, x + .2, z + s - .2, z + s + .2, 4.2); }
    sign(scene, 'العلمين\nEl Alamein', '#0e6b3a', '#ffffff', x + 0.15, 3.3, z, Math.PI / 2, 4.6, 1.8); }
  // dunes either side of the road (no collision: soft sand)
  for (let i = 0; i < 70; i++) {
    const x = R(-1300, 300), z = R(-1080, -470); if (Math.abs(x - NC.DX) < 45 || (x > -45 && x < 45)) continue;
    inst('dune', mtx(x, -0.4, z, R(0, 6), R(14, 38), R(1.6, 5), R(10, 26)), pick(['#dcbf8f', '#d2b27e', '#e2c99b', '#cfae78']));
  }
}

// ---------- Cairo–Alexandria Desert Road ----------
function desertRoad(scene) {
  const x = NC.DX, P = n => B('plain', n[0], n[1]).b;
  // leaving the city: overhead sign gantry
  const gantry = (z, text, w = 13) => { const Q = P([x, z]); for (const s of [-1, 1]) { Q.box(x + s * 8.4, 0, z, 0.5, 7.4, 0.5, '#9aa3a8'); COL.box(x + s * 8.4 - .3, x + s * 8.4 + .3, z - .3, z + .3, 7); } Q.box(x, 6.6, z, 17.4, 0.35, 0.35, '#9aa3a8');
    sign(scene, text, '#0e6b3a', '#ffffff', x, 5.9, z + 0.25, 0, w, 2.2); };
  gantry(-420, 'طريق مصر إسكندرية الصحراوي ↑\nCairo–Alex Desert Road · North Coast');
  // toll plaza
  const tz = -505, T = P([x, tz]);
  T.box(x, 6.2, tz, 34, 0.9, 12, '#ece8dd'); T.box(x, 7.1, tz, 34.6, 0.3, 12.6, '#c8102e');
  for (const s of [-1, 1]) { for (const dz of [-4.5, 4.5]) { T.box(x + s * 15.5, 0, tz + dz, 0.9, 6.2, 0.9, '#d6d0c2'); COL.box(x + s * 15.5 - .5, x + s * 15.5 + .5, tz + dz - .5, tz + dz + .5, 6); }
    T.box(x + s * 10.2, 0, tz, 3, 2.7, 4.5, '#f4f1e8'); T.box(x + s * 10.2, 1.2, tz + 2.26, 2.4, 1.0, 0.05, '#2b3a44'); COL.box(x + s * 10.2 - 1.5, x + s * 10.2 + 1.5, tz - 2.25, tz + 2.25, 2.7); }
  sign(scene, 'بوابة رسوم · TOLL', '#0e6b3a', '#fff', x, 6.65, tz + 6.05, 0, 12, 1.4);
  // compound billboards: the road to the coast is lined with them
  const BB = [['شاليه في الساحل\nمقدم ١٠٪ · تقسيط ١٠ سنين', '#0f3d2e', '#f2e3b3'], ['Live the Sahel dream\nchalets from 30M EGP', '#ffffff', '#0d6e8a'], ['الساحل مش مصيف…\nالساحل lifestyle', '#f2c14e', '#1a1a1a'],
    ['كومباوند جديد في نص الصحرا\nإطلالة على صحرا', '#c8102e', '#ffffff'], ['Summer is a mindset', '#101820', '#f2e3c6'], ['اللي معاه… يصيّف\nواللي مامعهوش يتفرّج', '#1d3557', '#f1faee'],
    ['SEASON PASS\nthree weekends · one salary', '#ffffff', '#c8102e'], ['قرّب… الساحل الشرير\nعلى بعد ساعتين', '#0e2a3a', '#ffffff']];
  BB.forEach((b, i) => {
    const z = -600 - i * 62, s = i % 2 ? 1 : -1, bx = x + s * 17, Q = P([bx, z]);
    Q.box(bx, 0, z - 0.3, 0.7, 7, 0.7, '#6b6b6b'); Q.box(bx, 7, z - 0.3, 15.2, 6.6, 0.4, '#2b2b2b'); COL.box(bx - .4, bx + .4, z - .7, z + .1, 7);
    sign(scene, b[0], b[1], b[2], bx, 10.3, z - 0.07, 0, 14.6, 6);
  });
  // Wadi El Natrun rest stop: fuel canopy, café, fiteer
  const rx = x + 30, rz = -800, Q = P([rx, rz]);
  Q.box(rx, 0, rz, 34, 0.08, 52, '#6f6a62', { ao: false }); AREAS.push({ x0: rx - 17, x1: rx + 17, z0: rz - 26, z1: rz + 26, y: 0.08 });
  Q.box(rx - 4, 5.2, rz + 12, 18, 0.7, 10, '#f3efe6'); Q.box(rx - 4, 5.9, rz + 12, 18.4, 0.25, 10.4, '#1d6fb8');
  for (const [dx, dz] of [[-11, 8], [3, 8], [-11, 16], [3, 16]]) { Q.box(rx + dx, 0, rz + dz, 0.6, 5.2, 0.6, '#d8d2c4'); COL.box(rx + dx - .4, rx + dx + .4, rz + dz - .4, rz + dz + .4, 5); }
  for (const dx of [-8, -1]) { Q.box(rx + dx, 0.08, rz + 12, 1.1, 1.7, 0.7, '#e9e4d6'); Q.box(rx + dx, 1.2, rz + 12.36, 0.8, 0.4, 0.02, '#c8102e'); COL.box(rx + dx - .6, rx + dx + .6, rz + 11.6, rz + 12.4, 1.8); }
  B('plaster', rx, rz).b.box(rx + 4, 0.08, rz - 12, 22, 4.6, 12, '#efe6d2', { uo: 0 }); COL.box(rx - 7, rx + 15, rz - 18, rz - 6, 4.6, { bld: 'masr' });
  B('shop', rx, rz).b.face(rx - 7, rz - 5.93, rx + 15, rz - 5.93, 0.15, 3.4, 0, 1, '#ffffff', 0.25);
  sign(scene, 'استراحة وادي النطرون · فطير مشلتت', '#7a1d1d', '#ffe9b0', rx + 4, 5.4, rz - 5.9, 0, 16, 1.5);
  for (let k = 0; k < 6; k++) palm(rx + 18, rz - 20 + k * 8, 0.85);
  WD.pedRects.push({ x0: rx - 12, x1: rx + 14, z0: rz - 4, z1: rz + 4, zone: 'masr' });
  WD.pos.restStop = { x: rx + 4, z: rz - 3 };
  // pivot-irrigation farms: green discs in the sand, as seen from the road around Wadi El Natrun
  for (const [cx, cz, r] of [[-520, -700, 48], [-560, -840, 56], [-280, -640, 44], [-250, -930, 60], [-560, -990, 40], [-300, -780, 36], [-640, -560, 50], [-180, -560, 42]]) {
    (WD.farms || (WD.farms = [])).push([cx, cz, r]); const F = P([cx, cz]); F.geo(new THREE.CylinderGeometry(1, 1, 0.1, 40), mtx(cx, 0.02, cz, 0, r, 1, r), pick(['#5f8f3a', '#6e9a40', '#87a24a', '#567f33']));
    F.box(cx + r * 0.5, 0.1, cz, r, 0.25, 0.25, '#a9a9a9'); F.box(cx, 0, cz, 0.8, 2.2, 0.8, '#9a9a9a');
  }
  // the overhead "Alexandria / North Coast" sign at the coast junction
  { const z = NC.RZ + 30, Q = P([x, z]); for (const s of [-1, 1]) { Q.box(x + s * 8.4, 0, z, 0.5, 7.4, 0.5, '#9aa3a8'); COL.box(x + s * 8.4 - .3, x + s * 8.4 + .3, z - .3, z + .3, 7); } Q.box(x, 6.6, z, 17.4, 0.35, 0.35, '#9aa3a8');
    sign(scene, 'الساحل الشمالي\nNorth Coast', '#0e6b3a', '#ffffff', x - 3.6, 5.9, z + 0.25, 0, 6.4, 2.2); sign(scene, '←', '#0e6b3a', '#ffffff', x - 7.6, 5.9, z + 0.25, 0, 1.6, 2.2);
    sign(scene, 'الإسكندرية\nAlexandria', '#0e6b3a', '#ffffff', x + 3.6, 5.9, z + 0.25, 0, 6.4, 2.2); sign(scene, '→', '#0e6b3a', '#ffffff', x + 7.6, 5.9, z + 0.25, 0, 1.6, 2.2); }
}

// ---------- Alexandria: tall apartment blocks along the corniche, east of the junction ----------
function alexandria(scene) {
  const rows = [[NC.SHORE + 5, NC.SHORE + 33], [NC.SHORE + 45, NC.SHORE + 75], [NC.SHORE + 87, NC.SHORE + 118], [NC.SHORE + 130, NC.SHORE + 165]];
  for (const [z0, z1] of rows) for (let x = NC.ALEX + 2; x < NC.DELTA - 18;) {
    const w = R(15, 24); masrBuilding(x, Math.min(x + w, NC.DELTA - 14), z0, z1, [1, 3], { floors: RI(7, 14), noShops: rnd() < 0.5, brick: false, kind: rnd() < 0.6 ? 'classic' : 'plaster' }); x += w + R(1.5, 4);
  }
  COL.box(NC.ALEX, NC.DELTA - 10, NC.SHORE - 1, -1030, 60);
  plane(scene, NC.ALEX - 4, NC.DELTA - 10, NC.SHORE + 1, -1035, 0.01, '#b9ac93');
  sign(scene, 'الإسكندرية · ALEXANDRIA', '#f3efe6', '#0d4f7a', NC.ALEX - 0.1, 8, NC.RZ + 20, -Math.PI / 2, 14, 2);
}

// ---------- Good Sahel: Agami's old chalets and the free public beach ----------
function goodSahel(scene) {
  const [gx0, gx1] = NC.GOOD, P = n => B('plain', n[0], n[1]).b, bz0 = NC.SHORE + 3, bz1 = NC.RZ - 12;
  sidewalk(gx0, NC.ALEX - 4, NC.RZ - 10.5, NC.RZ - 7.1, '#d9cdb2', false);
  sidewalk(gx0, NC.DX - 8, NC.RZ + 7.1, NC.RZ + 10.5, '#cfc5b0', false);
  WD.pedRects.push({ x0: gx0 + 2, x1: NC.ALEX - 6, z0: NC.RZ - 10, z1: NC.RZ - 7.6, zone: 'masr' }, { x0: gx0 + 2, x1: NC.DX - 10, z0: NC.RZ + 7.6, z1: NC.RZ + 10, zone: 'masr' });
  // the beach: crowded, colourful, umbrellas at fifty pounds
  for (let i = 0; i < 230; i++) { const x = R(gx0 + 8, gx1 + 8), z = R(bz0, bz1); inst('umbP', mtx(x, 0, z, 0, 1, 2.4, 1), '#cccccc'); inst('umbC', mtx(x, 2.4, z, 0, 1, 1, 1), pick(['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#ff6b9a', '#06d6a0'])); }
  for (let i = 0; i < 150; i++) inst('chair', mtx(R(gx0 + 8, gx1 + 8), 0, R(bz0, bz1), R(0, 6)), pick(['#d62828', '#1d4ed8', '#f8f8f8', '#16a34a']));
  for (const gx of [gx0 + 60, gx0 + 110]) for (const s of [-1, 1]) { const Q = P([gx, -1185]); Q.box(gx + s * 3.6, 0, -1185, 0.12, 2.2, 0.12, '#ffffff', { ao: false }); if (s > 0) Q.box(gx, 2.2, -1185, 7.3, 0.12, 0.12, '#ffffff', { ao: false }); }
  sign(scene, 'شاطئ عام · العجمي — الدخول مجاني', '#0d6e8a', '#fff', -600, 4.2, NC.RZ - 11.2, 0, 14, 1.8);
  for (const sx of [-606, -594]) P([sx, NC.RZ - 11.4]).box(sx, 0.15, NC.RZ - 11.4, 0.3, 4, 0.3, '#555');
  WD.wander.push({ x0: gx0 + 8, x1: gx1 + 6, z0: bz0, z1: bz1, zone: 'masr', n: 1 });
  // kiosks and the corn seller
  for (const [kx, name, c] of [[-470, 'كشك · مياه وشيبسي', '#1d6b3a'], [-650, 'فريسكا · بسبوسة', '#c8102e'], [-735, 'إيجار شماسي', '#2a5da8']]) {
    const Q = P([kx, NC.RZ - 14]); Q.box(kx, 0, NC.RZ - 14, 3.6, 2.6, 2.6, '#f2ead6'); Q.box(kx, 2.6, NC.RZ - 14, 4.2, 0.15, 3.2, c); COL.box(kx - 1.8, kx + 1.8, NC.RZ - 15.3, NC.RZ - 12.7, 2.6);
    sign(scene, name, c, '#fff', kx, 2.0, NC.RZ - 12.66, 0, 3.4, 0.7);
  }
  const cx = -560, cz = NC.RZ - 16, Q = P([cx, cz]);
  Q.box(cx, 0, cz, 2.4, 1.0, 1.2, '#7a5a3a'); Q.box(cx, 1.0, cz, 2.6, 0.08, 1.4, '#eeeeee'); for (const s of [-1, 1]) Q.box(cx + s * 1.2, 1.0, cz, 0.06, 1.2, 0.06, '#555'); Q.box(cx, 2.2, cz, 2.8, 0.1, 1.6, '#c8102e');
  COL.box(cx - 1.2, cx + 1.2, cz - .6, cz + .6, 1.2); sign(scene, 'درة', '#ffffff', '#c8102e', cx, 1.8, cz + 0.75, 0, 2.4, 0.6);
  WD.pos.corn = { x: cx, z: cz - 2 };
  // the old chalets of Agami: two to four floors, faded paint, some never finished
  for (const [z0, z1] of [[NC.RZ + 13, NC.RZ + 38], [NC.RZ + 50, NC.RZ + 78], [NC.RZ + 90, NC.RZ + 112]]) for (let x = gx0 + 4; x < NC.DX - 14;) {
    const w = R(14, 22), x1 = Math.min(x + w, NC.DX - 12); if (x1 - x > 8) masrBuilding(x, x1, z0, z1, z0 === NC.RZ + 13 ? [1] : [1, 0], { floors: RI(2, 4), noShops: rnd() < 0.7, brick: rnd() < 0.2 });
    if (rnd() < 0.5) palm(x1 + 2.2, z0 + 3, 0.85); x += w + R(4, 8);
  }
  // the bus back to Cairo
  const bx = -440, bzz = NC.RZ + 9.3, S = P([bx, bzz]);
  S.box(bx, 0.15, bzz + 0.8, 5, 0.12, 1.8, '#d8d2c4'); for (const s of [-1, 1]) S.box(bx + s * 2.3, 0.15, bzz + 1.5, 0.12, 2.5, 0.12, '#555'); S.box(bx, 2.65, bzz + 0.9, 5.4, 0.12, 2.2, '#1d6fb8');
  sign(scene, 'أتوبيس القاهرة · Cairo bus', '#1d6fb8', '#fff', bx, 3.1, bzz - 0.2, 0, 5, 0.8);
  WD.pos.busSahel = { x: bx, z: bzz - 1.2 };
}

// ---------- Evil Sahel: the white wall, the gate, the beach club, the chalets ----------
function evilSahel(scene) {
  const [ex0, ex1] = NC.EVIL, wz = NC.WALLZ, gx = NC.GATE, P = n => B('plain', n[0], n[1]).b;
  plane(scene, ex0, ex1, NC.SHORE - 1, wz, 0.012, '#f6efe0');
  const wl = (x0, x1, z0, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; P([cx, cz]).box(cx, 0, cz, x1 - x0, 3.6, z1 - z0, '#f7f5ef'); P([cx, cz]).box(cx, 3.6, cz, x1 - x0 + 0.2, 0.2, z1 - z0 + 0.2, '#e6e0d2'); COL.box(x0, x1, z0, z1, 3.6, { bld: 'wall' }); };
  for (const [a, b] of [[ex0, gx - 8], [gx + 8, ex1]]) for (let x = a; x < b; x += 60) wl(x, Math.min(b, x + 60), wz - 0.7, wz + 0.7);
  wl(ex0 - 0.7, ex0 + 0.7, NC.SHORE - 2, wz);
  wl(ex1 - 0.7, ex1 + 0.7, NC.SHORE + 7, wz); // stops short of the water: the old shortcut along the waterline
  gate(scene, 'sahel', gx, wz, 'x', 'BLANC BAY · Sidi Abdel Rahman\nmembers only');
  // cabanas, pool, DJ booth, white palms
  for (let i = 0; i < 13; i++) { const x = ex0 + 30 + i * 28; if (Math.abs(x - gx) < 16) continue; const z = -1188, Q = P([x, z]);
    Q.box(x, 0, z, 6, 0.2, 6, '#e8e0d0'); Q.box(x, 3, z, 6.4, 0.2, 6.4, '#ffffff'); for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) Q.box(x + a, 0, z + b, 0.15, 3, 0.15, '#e8e0d0');
    inst('lounge', mtx(x - 1, 0.25, z, 0), '#ffffff'); inst('lounge', mtx(x + 1.2, 0.25, z, 0), '#ffffff'); }
  P([gx + 60, -1172]).box(gx + 60, 0, -1172, 34, 0.14, 12, '#e1d6c3'); P([gx + 60, -1172]).box(gx + 60, 0.14, -1172, 32, 0.03, 10, '#4fd5e8');
  for (let k = 0; k < 8; k++) inst('lounge', mtx(gx + 46 + k * 4, 0.2, -1165.5, Math.PI), '#ffffff');
  const dj = gx - 50, djz = -1170, D = P([dj, djz]);
  D.box(dj, 0, djz, 6, 1.4, 3, '#1a1a1a'); D.box(dj - 4, 0, djz, 1.4, 3, 1.4, '#111'); D.box(dj + 4, 0, djz, 1.4, 3, 1.4, '#111'); D.box(dj, 0.2, djz - 8, 22, 0.08, 10, '#e9e2d3');
  B('neon', dj, djz).b.box(dj, 1.42, djz + 1.52, 5.8, 0.08, 0.04, '#05d9e8', { ao: false });
  COL.box(dj - 3, dj + 3, djz - 1.5, djz + 1.5, 1.4);
  WD.pos.club = { x: dj, z: djz - 3.5 };
  for (let x = ex0 + 12; x < ex1 - 6; x += 18) if (Math.abs(x - gx) > 14) palm(x, wz - 2.6, 0.8);
  WD.wander.push({ x0: ex0 + 10, x1: ex1 - 10, z0: NC.SHORE + 4, z1: wz - 4, zone: 'egypt', n: 0.35 });
  // yachts off the resort
  for (const [yx, yz, s] of [[-1240, -1236, 1], [-1090, -1250, 0.8], [-1320, -1262, 1.2]]) { const Y = P([yx, yz]);
    Y.box(yx, -0.4, yz, 5 * s, 1.6 * s, 16 * s, '#fbfbf8', { ao: false }); Y.box(yx, 1.2 * s, yz + 1 * s, 4 * s, 1.4 * s, 8 * s, '#ffffff', { ao: false }); Y.box(yx, 1.5 * s, yz + 1 * s, 4.06 * s, 0.5 * s, 7 * s, '#15232c', { ao: false }); }
  // chalets south of the road: white cubes, glass fronts, lawns, a pool each
  sidewalk(ex0, ex1, NC.RZ + 7.1, NC.RZ + 10.5, '#e9e4d8', false);
  WD.pedRects.push({ x0: ex0 + 2, x1: ex1 - 2, z0: NC.RZ + 7.6, z1: NC.RZ + 10, zone: 'egypt' });
  B('grass', (ex0 + ex1) / 2, NC.RZ + 50).b.box((ex0 + ex1) / 2, 0, NC.RZ + 50, ex1 - ex0, 0.1, 78, '#ffffff', { ao: false, topUV: (x, z) => [x / 8, z / 8] });
  AREAS.push({ x0: ex0, x1: ex1, z0: NC.RZ + 11, z1: NC.RZ + 89, y: 0.1 });
  for (const row of [NC.RZ + 26, NC.RZ + 64]) for (let x = ex0 + 22; x < ex1 - 14; x += 38) {
    const V = B('villa', x, row).b, G = B('glass', x, row).b, w = 16, d = 11;
    V.box(x, 0.1, row, w, 6.4, d, '#f7f4ee', { uo: 0.25 }); G.box(x - 2, 0.1, row - d / 2 - 0.05, 9, 5.2, 0.1, '#ffffff'); P([x, row]).box(x, 6.5, row, w + 0.8, 0.35, d + 0.8, '#e2dccd');
    COL.box(x - w / 2, x + w / 2, row - d / 2, row + d / 2, 6.5, { bld: 'villa' });
    P([x, row]).box(x + 3, 0.1, row - d / 2 - 5.5, 8, 0.12, 4, '#dcd6c8'); P([x, row]).box(x + 3, 0.22, row - d / 2 - 5.5, 7, 0.03, 3.2, '#3cc4d9');
    palm(x - w / 2 - 4, row - 4, 0.9);
  }
  sign(scene, 'BLANC BAY RESIDENCES · from 45M EGP', '#ffffff', '#0f3d2e', gx, 4, NC.RZ + 11, Math.PI, 12, 1.4);
}

// ---------- Ras El Hekma: the end of the road, a megaproject behind a hoarding ----------
function rasElHekma(scene) {
  const P = n => B('plain', n[0], n[1]).b, hx = NC.WEST + 22;
  P([hx, NC.RZ]).box(hx, 0, NC.RZ, 1, 3.4, 40, '#e9e4d6'); COL.box(hx - 0.6, hx + 0.6, NC.RZ - 20, NC.RZ + 20, 3.4);
  sign(scene, 'رأس الحكمة · مدينة جديدة · قريبًا\nRAS EL HEKMA · a new city · coming soon', '#0e2a3a', '#ffffff', hx + 0.55, 2, NC.RZ, Math.PI / 2, 16, 2.6);
  const crane = (x, z, h) => { const Q = P([x, z]); Q.box(x, 0, z, 2, h, 2, '#e8b923'); Q.box(x + 10, h, z, 34, 1.4, 1.4, '#e8b923'); Q.box(x - 9, h - 2, z, 5, 2, 3, '#555'); };
  crane(-1520, -1100, 70); crane(-1600, -1190, 82); crane(-1700, -1060, 64); crane(-1560, -980, 58);
  for (const [x, z, h] of [[-1540, -1150, 90], [-1640, -1120, 120], [-1720, -1180, 70]]) { const G = B('glass', x, z).b, Q = P([x, z]); G.box(x, 0, z, 22, h * 0.6, 22, '#ffffff'); for (let y = h * 0.6; y < h; y += 4) Q.box(x, y, z, 22, 0.4, 22, '#9a968c'); for (const [a, b] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) Q.box(x + a, h * 0.6, z + b, 0.8, h * 0.4, 0.8, '#9a968c'); }
}
