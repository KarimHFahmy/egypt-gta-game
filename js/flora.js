'use strict';
// ---------- trees and palms ----------
// Leaves are alpha-tested cards (no sorting) with baked vertex colours, lit by "puffy" normals that point away from the
// crown's centre, so a crown shades as one soft volume. One material per texture; wind sways the crowns in the shader.
const FLORA = { uT: { value: 0 } };

function alphaTex(w, h, draw) {
  const c = mkCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round'; draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; // alphaMap reads G
}
// a date-palm frond: midrib with narrow leaflets swept toward the tip (v runs along the frond)
const frondTex = () => alphaTex(128, 256, g => {
  g.fillRect(60, 0, 8, 256);
  for (let y = 250; y > 6; y -= 10) for (const s of [-1, 1]) { const l = 62; g.beginPath(); g.moveTo(64, y + 3); g.lineTo(64 + s * l, y - 27); g.lineTo(64 + s * l * 0.55, y - 7); g.lineTo(64, y - 5); g.fill(); }
});
// a clump of small leaves
const leafTex = () => alphaTex(128, 128, g => {
  for (let i = 0; i < 95; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 50; g.save(); g.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.rotate(a + (Math.random() - 0.5) * 2); g.beginPath(); g.ellipse(0, 0, 9 + Math.random() * 4, 4 + Math.random() * 2, 0, 0, 7); g.fill(); g.restore(); }
  g.fillRect(56, 56, 16, 16); // solid patch: opaque parts of a crown sample here
});

class Leafy { // small triangle soup with position, normal, uv, colour
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  v(p, n, u, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u[0], u[1]); this.c.push(c.r, c.g, c.b); }
  quad(a, b, c, d) { for (const q of [a, b, c, a, c, d]) this.v(...q); }
  solid(geom, m, col) { // opaque part: every vertex samples the solid middle of the texture
    const g = geom.index ? geom.toNonIndexed() : geom.clone(); g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, p = V3(), n = V3();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); this.v(p, n, [0.5, 0.5], typeof col === 'function' ? col(p) : col); }
  }
  geo() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g;
  }
}
const lin = h => new THREE.Color(h);

function palmCrownGeo() {
  const L = new Leafy(), SEG = 4;
  // az: direction, e: launch angle above the horizon, len: length, bend: total droop, w: half width
  const frond = (az, e, len, bend, w, c0, c1) => {
    const dx = Math.sin(az), dz = Math.cos(az), sx = dz, sz = -dx, rows = []; let r = 0.12, y = 0.05, a = e;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, hw = w * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.6 + 0.12) * Math.PI / 2)) * (1 - 0.7 * t * t), col = c0.clone().lerp(c1, t);
      const n = V3(dx * 0.55, 0.85, dz * 0.55).normalize(), m = V3(dx * r, y, dz * r), sag = -0.42 * hw;
      rows.push([[m, n, [0.5, t], col.clone().multiplyScalar(1.12)], [V3(m.x + sx * hw, y + sag, m.z + sz * hw), V3(n.x + sx * 0.5, n.y, n.z + sz * 0.5).normalize(), [1, t], col], [V3(m.x - sx * hw, y + sag, m.z - sz * hw), V3(n.x - sx * 0.5, n.y, n.z - sz * 0.5).normalize(), [0, t], col]]);
      r += Math.cos(a) * len / SEG; y += Math.sin(a) * len / SEG; a -= bend / SEG;
    }
    for (let i = 0; i < SEG; i++) { const A = rows[i], C = rows[i + 1]; L.quad(A[0], A[1], C[1], C[0]); L.quad(A[2], A[0], C[0], C[2]); }
  };
  const j = k => Math.sin(k * 12.9898) * 0.5; // fixed jitter
  for (let k = 0; k < 8; k++) frond(k * 0.785 + j(k) * 0.3, 1.12 + j(k + 3) * 0.3, 3.3 + j(k + 5) * 0.5, 1.75, 0.68, lin('#6f8f3c'), lin('#93ad55'));
  for (let k = 0; k < 9; k++) frond(k * 0.698 + 0.3 + j(k + 9) * 0.25, 0.5 + j(k + 1) * 0.3, 3.7 + j(k + 7) * 0.5, 1.7, 0.74, lin('#4c6c2c'), lin('#7c9a48'));
  for (let k = 0; k < 5; k++) frond(k * 1.257 + j(k + 21) * 0.4, -0.35 + j(k + 2) * 0.3, 2.7 + j(k + 4) * 0.5, 0.95, 0.55, lin('#7a6a3c'), lin('#a88f5c')); // the dry skirt nobody prunes
  L.solid(new THREE.IcosahedronGeometry(0.42, 0), new THREE.Matrix4().makeScale(1, 1.3, 1), lin('#6b5534'));
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.4; L.solid(new THREE.OctahedronGeometry(0.24, 0), mtx(Math.sin(a) * 0.75, -0.65, Math.cos(a) * 0.75, a, 0.9, 2.1, 0.9), lin(k % 2 ? '#a8481f' : '#c4702a')); } // dates
  return L.geo();
}
// trunk of unit height: ringed with old leaf bases, a flared foot and a slight curve
const PALM_BEND = 0.55; // metres the top leans, matched by palm()
function palmTrunkGeo() {
  const N = 8, S = 6, L = new Leafy(), pt = (i, k) => {
    const t = i / N, r = (0.3 - 0.11 * t + 0.16 * Math.pow(1 - t, 9)) * (i % 2 ? 1.13 : 0.94), a = (k + (i % 2) * 0.5) / S * 6.283, n = V3(Math.sin(a), 0, Math.cos(a));
    return [V3(PALM_BEND * t * t + n.x * r, t, n.z * r), n, [0.5, 0.5], lin(i % 2 ? '#9a7a55' : '#5f4630').multiplyScalar(0.75 + 0.35 * t)];
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) L.quad(pt(i, k), pt(i, k + 1), pt(i + 1, k + 1), pt(i + 1, k));
  return L.geo();
}
// Cairo street tree: whitewashed foot, forked trunk, dense dusty crown (unit radius)
function treeTrunkGeo() {
  const L = new Leafy(), bark = lin('#6a5340'), white = lin('#e9e4d6');
  L.solid(new THREE.CylinderGeometry(0.15, 0.2, 0.34, 7), mtx(0, 0.17, 0), white);
  L.solid(new THREE.CylinderGeometry(0.12, 0.155, 0.5, 7), mtx(0, 0.58, 0), bark);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; L.solid(new THREE.CylinderGeometry(0.05, 0.1, 0.75, 5).translate(0, 0.36, 0), new THREE.Matrix4().makeTranslation(0, 0.72, 0).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeScale(3, 1, 3)).multiply(new THREE.Matrix4().makeRotationX(0.28)).multiply(new THREE.Matrix4().makeScale(0.4, 1, 0.4)), bark); }
  return L.geo();
}
function treeCrownGeo(bloom) {
  const L = new Leafy(), lobes = [[0, 0.22, 0, 0.62], [0.46, -0.02, 0.16, 0.5], [-0.4, 0.02, 0.3, 0.5], [-0.12, -0.06, -0.48, 0.5], [0.3, 0.3, -0.3, 0.42]], A = lin('#40562a'), Z = lin('#8a9d58'), F = lin('#e0481c');
  let s = 7; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const [x, y, z, r] of lobes) L.solid(new THREE.IcosahedronGeometry(r * 0.72, 0), mtx(x, y, z, x * 5), p => A.clone().multiplyScalar(0.55 + 0.35 * clamp(p.y + 0.4, 0, 1)));
  for (let i = 0; i < 74; i++) {
    const [lx, ly, lz, r] = lobes[i % 5], u = q() * 1.75 - 0.75, a = q() * 6.283, k = Math.sqrt(Math.max(0, 1 - u * u)), d = V3(k * Math.cos(a), u, k * Math.sin(a)), c = V3(lx, ly, lz).addScaledVector(d, r * (0.72 + q() * 0.3));
    const t = V3(q() - 0.5, q() - 0.5, q() - 0.5).addScaledVector(d, 0.35).normalize(), e1 = V3().crossVectors(t, V3(0, 1, 0.01)).normalize(), e2 = V3().crossVectors(e1, t), h = 0.3 + q() * 0.12;
    const up = clamp(c.y * 0.75 + 0.5, 0, 1), col = A.clone().lerp(Z, up * up * (0.6 + 0.5 * q())); if (bloom && up > 0.55 && q() < 0.62) col.lerp(F, 0.9);
    const P4 = (m, n, uv) => { const p = c.clone().addScaledVector(e1, m * h).addScaledVector(e2, n * h); return [p, p.clone().normalize().add(V3(0, 0.25, 0)).normalize(), uv, col]; };
    L.quad(P4(-1, -1, [0, 0]), P4(1, -1, [1, 0]), P4(1, 1, [1, 1]), P4(-1, 1, [0, 1]));
  }
  return L.geo();
}
// Lambert foliage: near-camera dither, wind, and the same normal on both faces of a card
function floraMat(alphaMap, sway, cut = 0.42) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, alphaMap, alphaTest: alphaMap ? cut : 0, side: alphaMap ? THREE.DoubleSide : THREE.FrontSide });
  nearFade(m); const fade = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    fade(sh); if (!sway) return;
    sh.uniforms.uT = FLORA.uT;
    sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4, w = length(position.xz) * ${sway.toFixed(3)};
        transformed.x += sin(uT * 1.3 + ph) * w; transformed.y += sin(uT * 2.1 + ph + position.x * 1.7 + position.z) * w * 0.8; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'flora' + sway; return m;
}
const floraKinds = () => { const leaf = floraMat(leafTex(), 0.03), bark = floraMat(null, 0);
  return { palmT: [palmTrunkGeo(), bark], palmC: [palmCrownGeo(), floraMat(frondTex(), 0.035, 0.3)], treeT: [treeTrunkGeo(), bark], treeC: [treeCrownGeo(false), leaf], treeF: [treeCrownGeo(true), leaf] }; };

function palm(x, z, s = 1) {
  const h = R(6, 10) * s, m = mtx(x, 0, z, R(0, 6.28), 1, h, 1, R(-.05, .05), R(-.05, .05)), top = V3(PALM_BEND, 1, 0).applyMatrix4(m);
  inst('palmT', m, '#ffffff'); inst('palmC', mtx(top.x, top.y, top.z, R(0, 6.28), s, s, s), pick(['#ffffff', '#eef2d8', '#f6e8cc', '#dfe9d2']));
  COL.box(x - .35, x + .35, z - .35, z + .35, h);
}
// h: trunk height, r: crown radius. One in seven is a poinciana in flower.
function leafTree(x, z, y, h, r) {
  const g = r / 2.6; inst('treeT', mtx(x, y, z, R(0, 6.28), g * 1.25, h, g * 1.25), '#ffffff');
  inst(rnd() < 0.14 ? 'treeF' : 'treeC', mtx(x, y + h + r * 0.36, z, R(0, 6.28), r, r * R(0.7, 0.85), r), pick(['#ffffff', '#efeed6', '#dde8cc', '#f3e6cb']));
}
