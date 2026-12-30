'use strict';
// ---------- set dressing: what's lying around on the ground, the ahwa, the rest stop, the beach club ----------
// Masr is lived in: litter, bin bags, dry grass, tyre tracks, a chair for every sitter. Egypt is suspiciously perfect:
// trimmed hedges, flower beds, raked sand. Small props fade out of the draw list early, and none of it uses the
// city's seeded random stream, so streets and buildings stay exactly where they were.
let _ds = 90210;
const dr = (a = 0, b = 1) => { _ds = (_ds * 16807) % 2147483647; return a + (b - a) * _ds / 2147483647; };
const dpick = a => a[Math.floor(dr() * a.length)];

// alpha-textured quads laid on the ground
function decalMat(w, h, draw, color, opacity = 0.6) {
  const c = mkCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round'; draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ color, alphaMap: t, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}
const DECALS = { dTyre: 1, dFoot: 1, dStain: 1, dRake: 1 };
// metres knocked off the usual draw distance, per small prop
const NEARBY = { ac: 330, wash: 310, hedge: 150, topi: 150, litter: 170, sack: 60, tuft: 120, flowP: 120, flowW: 120, dTyre: 130, dFoot: 200, dStain: 170, dRake: 100, chair: 100, tabA: 100, shisha: 180, lounge: 60, rock: 60 };

function dressKinds() {
  const solid = (...parts) => { const L = new Leafy(); for (const [g, m, c] of parts) L.solid(g, m, lin(c)); return L.geo(); };
  const bx = (x, y, z, w, h, d, c, rx = 0, rz = 0, ry = 0) => [new THREE.BoxGeometry(w, h, d), mtx(x, y, z, ry, 1, 1, 1, rx, rz), c];
  const cy = (x, y, z, r0, r1, h, c, n = 10) => [new THREE.CylinderGeometry(r0, r1, h, n), mtx(x, y, z), c];
  const vc = () => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); streetGlow(m, 'prop'); return m; };
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const leaf = floraMat(leafTex(), 0.004, 0.4), blade = floraMat(alphaTex(64, 64, g => { for (let i = 0; i < 26; i++) { const x = 6 + i * 2, l = 24 + (i * 37 % 34); g.lineWidth = 1.5; g.beginPath(); g.moveTo(32 + (x - 32) * 0.5, 64); g.quadraticCurveTo(x, 40, 32 + (x - 32) * 1.5, 64 - l); g.stroke(); } g.fillRect(30, 60, 4, 4); }), 0.02, 0.35);
  const cards = (n, w, h, c0, c1, y = 0) => { const L = new Leafy(); for (let k = 0; k < n; k++) { const a = k * Math.PI / n + 0.3, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, N = V3(0, 1, 0), A = lin(c0), Z = lin(c1);
    L.quad([V3(-dx, y, -dz), N, [0, 0], A], [V3(dx, y, dz), N, [1, 0], A], [V3(dx, y + h, dz), N, [1, 1], Z], [V3(-dx, y + h, -dz), N, [0, 1], Z]); } return L; };
  const hedge = () => { // 2 m of clipped hedge: a dark core under a skin of leaf cards
    const L = new Leafy(); L.solid(new THREE.BoxGeometry(1.98, 0.86, 0.5), mtx(0, 0.43, 0), p => lin('#2c4a1c').multiplyScalar(0.6 + p.y * 0.6));
    const face = (cx, cy_, cz, u, v, n) => { const col = lin('#41672a').lerp(lin('#7fa548'), clamp(cy_, 0, 1)); const q = (a, b, uv) => [V3(cx, cy_, cz).addScaledVector(u, a).addScaledVector(v, b), n, uv, col]; L.quad(q(-.44, -.42, [0, 0]), q(.44, -.42, [1, 0]), q(.44, .42, [1, 1]), q(-.44, .42, [0, 1])); };
    const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
    for (let i = 0; i < 3; i++) { const x = -0.67 + i * 0.67; for (const s of [-1, 1]) face(x, 0.5, s * 0.29, X, Y, V3(0, 0.4, s).normalize()); face(x, 0.9, 0, X, Z, Y); }
    return L.geo(); };
  const flowers = (a, b) => { const L = cards(2, 0.8, 0.36, '#2f5420', '#5d8a3a'); for (let k = 0; k < 9; k++) { const an = k * 2.4, r = 0.09 + k * 0.032; L.solid(new THREE.OctahedronGeometry(0.055, 0), mtx(Math.cos(an) * r, 0.3 + (k % 3) * 0.045, Math.sin(an) * r, 0, 1, 0.7, 1), lin(k % 3 ? a : b)); } return L.geo(); };
  const chair = solid(bx(0, 0.44, 0, 0.46, 0.04, 0.44, '#ffffff'), bx(0, 0.68, -0.23, 0.44, 0.42, 0.035, '#f1f1f1', -0.16),
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => bx(a * 0.2, 0.21, b * 0.19, 0.045, 0.43, 0.045, '#dcdcdc', b * 0.06)), ...[-1, 1].map(s => bx(s * 0.23, 0.64, -0.02, 0.05, 0.03, 0.42, '#f4f4f4')), ...[-1, 1].map(s => bx(s * 0.23, 0.54, 0.17, 0.04, 0.2, 0.04, '#e4e4e4')));
  const lounge = solid(bx(0, 0.24, 0.3, 0.66, 0.05, 1.3, '#a98a64'), bx(0, 0.31, 0.3, 0.62, 0.1, 1.28, '#ffffff'), bx(0, 0.5, -0.56, 0.66, 0.05, 0.66, '#a98a64', 0.72), bx(0, 0.56, -0.52, 0.62, 0.1, 0.66, '#ffffff', 0.72), bx(0, 0.8, -0.72, 0.4, 0.1, 0.16, '#e6d8bf', 0.72),
    ...[[-1, -.7], [1, -.7], [-1, .85], [1, .85]].map(([a, z]) => bx(a * 0.3, 0.11, z, 0.05, 0.22, 0.05, '#8a6c48')));
  return {
    chair: [chair, vc()], lounge: [lounge, vc()],
    // ahwa table: marble round on a cast foot, tea glasses on a tin tray, sugar bowl
    tabA: [solid(cy(0, 0.37, 0, 0.035, 0.05, 0.74, '#2e2e2e', 6), cy(0, 0.02, 0, 0.22, 0.24, 0.04, '#2e2e2e'), cy(0, 0.755, 0, 0.36, 0.36, 0.035, '#d9d4c8', 14), cy(0, 0.78, 0, 0.2, 0.18, 0.012, '#b9bcc0', 12),
      ...[[0.09, 0.05], [-0.08, 0.07], [0.02, -0.1]].map(([x, z]) => cy(x, 0.83, z, 0.03, 0.024, 0.09, '#7a2a10', 7)), cy(-0.22, 0.81, -0.12, 0.05, 0.035, 0.07, '#e8e4da', 8)), vc()],
    tabP: [solid(bx(0, 0.72, 0, 0.9, 0.04, 0.9, '#ffffff'), ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => bx(a * 0.38, 0.36, b * 0.38, 0.05, 0.72, 0.05, '#dddddd')), cy(0.15, 0.755, 0.1, 0.16, 0.13, 0.03, '#e8d3a0'), cy(0.15, 0.78, 0.1, 0.13, 0.13, 0.03, '#c98d3a'), cy(-0.2, 0.85, -0.1, 0.035, 0.04, 0.22, '#9fc3d6', 7)), vc()],
    // water pipe: glass base, brass stem, clay bowl with a live coal, hose
    shisha: [solid([new THREE.SphereGeometry(0.12, 9, 6), mtx(0, 0.12, 0, 0, 1, 1.1, 1), '#2b6f8f'], cy(0, 0.45, 0, 0.018, 0.03, 0.5, '#c9a04a', 6), cy(0, 0.5, 0, 0.05, 0.05, 0.03, '#c9a04a'), cy(0, 0.7, 0, 0.1, 0.1, 0.012, '#c9a04a'), cy(0, 0.75, 0, 0.05, 0.03, 0.08, '#8a4a2a', 8), cy(0, 0.8, 0, 0.035, 0.035, 0.02, '#ff5a1c', 6),
      [new THREE.TorusGeometry(0.22, 0.012, 4, 10, 2.6), mtx(0.2, 0.3, 0, 0, 1, 1, 1, 0, 0.3), '#7a1d1d']), vc()],
    sack: [solid([new THREE.IcosahedronGeometry(0.34, 1), mtx(0, 0.24, 0, 0.4, 1.1, 0.8, 1), '#ffffff'], cy(0, 0.54, 0, 0.09, 0.05, 0.12, '#dddddd', 6), [new THREE.IcosahedronGeometry(0.28, 1), mtx(0.48, 0.19, 0.14, 1.1, 1.2, 0.75, 1), '#c9d4e8'], cy(0.48, 0.43, 0.14, 0.07, 0.04, 0.1, '#c9d4e8', 6)), new THREE.MeshLambertMaterial({ vertexColors: true })],
    litter: [solid(bx(0, 0.012, 0, 0.21, 0.012, 0.3, '#f2efe4', 0.03, 0.04, 0.7), [new THREE.IcosahedronGeometry(0.05, 0), mtx(0.42, 0.045, 0.2), '#ffffff'], bx(-0.36, 0.02, 0.26, 0.16, 0.025, 0.11, '#e0452a', 0, 0.1, 1.9), bx(-0.1, 0.02, -0.42, 0.13, 0.02, 0.1, '#2f8f4a', 0.1, 0, 0.4),
      [new THREE.CylinderGeometry(0.035, 0.03, 0.2, 6), mtx(0.24, 0.035, -0.22, 0.8, 1, 1, 1, Math.PI / 2), '#a9d4e6'], [new THREE.CylinderGeometry(0.04, 0.03, 0.1, 7), mtx(-0.44, 0.04, -0.14, 2.1, 1, 1, 1, Math.PI / 2), '#f4f4f4']), vc()],
    crate: [solid(bx(0, 0.16, 0, 0.5, 0.32, 0.36, '#ffffff'), bx(0, 0.33, 0, 0.44, 0.02, 0.3, '#555555'), ...[0, 1, 2, 3, 4, 5].map(k => cy(-0.15 + (k % 3) * 0.15, 0.38, k < 3 ? -0.07 : 0.07, 0.025, 0.04, 0.14, '#3d5a3a', 6))), vc()],
    tyre: [solid([new THREE.TorusGeometry(0.27, 0.1, 6, 12), mtx(0, 0.1, 0, 0, 1, 1, 1, Math.PI / 2), '#ffffff']), vc()],
    // window AC: case, grille slats, fan guard, bracket
    ac: [solid(bx(0, 0.3, 0.24, 0.82, 0.56, 0.36, '#ffffff'), [new THREE.PlaneGeometry(0.42, 0.38), mtx(-0.16, 0.3, 0.424), '#a3a39b'], [new THREE.CircleGeometry(0.17, 10), mtx(0.22, 0.3, 0.424), '#55554f'], ...[-1, 1].map(s => bx(s * 0.3, 0.0, 0.2, 0.04, 0.04, 0.42, '#6a5a4a'))), vc()],
    // a line of washing: shirts, a towel, a sheet
    wash: [solid(bx(0, 0.98, 0.5, 2.5, 0.012, 0.012, '#dddddd'), ...[-1, 1].map(s => bx(s * 1.25, 0.96, 0.25, 0.04, 0.04, 0.5, '#6a5a4a')), ...[[-0.95, 0.4, 0.52, '#ffffff'], [-0.45, 0.42, 0.6, '#f0f0f0'], [0.08, 0.5, 0.82, '#ffffff'], [0.62, 0.38, 0.55, '#e6e6e6'], [1.02, 0.28, 0.42, '#ffffff']].map(([x, w, h, c], i) => bx(x, 0.98 - h / 2, 0.5, w, h, 0.015, c, 0, 0, (i % 3 - 1) * 0.12))), (() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); streetGlow(m, 'prop'); const own = m.onBeforeCompile; m.onBeforeCompile = sh => { own(sh); sh.uniforms.uT = FLORA.uT; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = max(0.0, 0.95 - position.y); transformed.z += k * 0.3 * sin(uT * 1.7 + instanceMatrix[3].x + instanceMatrix[3].z + position.x * 2.0); }'); }; m.customProgramCacheKey = () => 'wash'; return m; })()],
    rock: [new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial()],
    tuft: [cards(3, 0.9, 0.55, '#7d6a3a', '#cdb676').geo(), blade], hedge: [hedge(), leaf],
    topi: [(() => { const L = new Leafy(); L.solid(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 8), mtx(0, 0.18, 0), lin('#f0ece2')); L.solid(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), mtx(0, 0.55, 0), lin('#5a4632')); L.solid(new THREE.IcosahedronGeometry(0.38, 1), mtx(0, 1.05, 0), p => lin('#355a22').lerp(lin('#7fa548'), clamp(p.y - 0.65, 0, 1))); return L.geo(); })(), floraMat(null, 0)],
    flowP: [flowers('#d9327c', '#ffffff'), leaf], flowW: [flowers('#ffb52e', '#f4f0e6'), leaf],
    dTyre: [flat, decalMat(64, 256, (g, w, h) => { g.globalAlpha = 0.75; for (const x of [6, 46]) for (let y = 0; y < h; y += 8) { const a = Math.sin(y / h * Math.PI); g.globalAlpha = 0.8 * a; g.fillRect(x, y, 5, 4); g.fillRect(x + 6, y + 4, 5, 4); g.globalAlpha = 0.3 * a; g.fillRect(x - 2, y, 15, 8); } }, '#4a3a26', 0.55)],
    dFoot: [flat, decalMat(64, 256, (g, w, h) => { for (let k = 0; k < 6; k++) { const x = k % 2 ? 40 : 22, y = 20 + k * 42; g.globalAlpha = 0.8; g.beginPath(); g.ellipse(x, y, 6, 11, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 17, 5, 6, 0, 0, 7); g.fill(); } }, '#8a6c42', 0.5)],
    dStain: [flat, decalMat(128, 128, g => { for (let i = 0; i < 60; i++) { const a = i * 2.4, r = Math.sqrt(i / 60) * 46; g.globalAlpha = 0.14; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.8, 6 + (i * 7 % 11), 0, 7); g.fill(); } }, '#1c1712', 0.5)],
    dRake: [flat, decalMat(128, 128, (g, w) => { g.lineWidth = 2; g.globalAlpha = 0.55; for (let y = 4; y < 128; y += 8) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * 6.283) * 2); g.stroke(); } }, '#a58f68', 0.5)],
  };
}
const NOSHADOW = { lampB: 1, ac: 1, wash: 1, hedge: 1, topi: 1, litter: 1, tuft: 1, flowP: 1, flowW: 1, rock: 1, ...DECALS };
const free = (x, z) => !COL.inside(x, 0.3, z);

// ---------- Masr: worn ----------
function dressMasr() {
  for (const r of WD.pedRects) {
    if (r.zone !== 'masr') continue; const w = r.x1 - r.x0, d = r.z1 - r.z0, y = groundY((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) || 0.15;
    const at = () => { const k = dr() * (w + d) * 2, o = dr(-1.4, 0.5); return k < w ? [r.x0 + k, r.z0 + o] : k < 2 * w ? [r.x0 + k - w, r.z1 - o] : k < 2 * w + d ? [r.x0 + o, r.z0 + k - 2 * w] : [r.x1 - o, r.z0 + k - 2 * w - d]; };
    for (let i = 0, n = (w + d) / 9; i < n; i++) { const [x, z] = at(); if (free(x, z)) inst('litter', mtx(x, groundY(x, z) || y, z, dr(0, 6.28), dr(0.8, 1.3), 1, dr(0.8, 1.3)), dpick(['#ffffff', '#e8dcc0', '#cfd8dc', '#e6cfb0'])); }
    for (let i = 0, n = (w + d) / 26; i < n; i++) { const [x, z] = at(), s = dr(0.8, 2.2); inst('dStain', mtx(x, y + 0.012, z, dr(0, 6.28), s, 1, s), '#ffffff'); }
    if (w > 20 && d > 20 && dr() < 0.55) { const x = dr() < 0.5 ? r.x0 - 0.9 : r.x1 + 0.6, z = dr() < 0.5 ? r.z0 - 0.7 : r.z1 + 0.6; if (free(x, z)) for (let k = 0; k < 3; k++) inst('sack', mtx(x + dr(-0.5, 0.5), y, z + dr(-0.5, 0.5), dr(0, 6.28), dr(0.8, 1.15), dr(0.8, 1.2), dr(0.8, 1.15)), dpick(['#1d1d20', '#1d1d20', '#23314f', '#d8d4c8'])); }
  }
  // oil and tyre marks on the asphalt, mostly where everyone brakes
  for (const e of WD.edges) {
    if (e.a.zone !== 'masr' || e.kind !== 'road') continue; const v = e.a.x === e.b.x, len = Math.abs(v ? e.b.z - e.a.z : e.b.x - e.a.x);
    for (let i = 0; i < 5; i++) { const t = dr(0.12, 0.88), s = dr() < 0.5 ? -1 : 1, x = lerp(e.a.x, e.b.x, t) + (v ? s * 3.3 : 0), z = lerp(e.a.z, e.b.z, t) + (v ? 0 : s * 3.3);
      if (i < 3) inst('dStain', mtx(x, 0.082, z, dr(0, 6.28), dr(1, 2.6), 1, dr(1, 2.6)), '#ffffff'); else inst('dTyre', mtx(x, 0.084, z, (v ? 0 : Math.PI / 2) + dr(-0.05, 0.05), 1.7, 1, Math.min(9, len * 0.2)), '#333333'); }
  }
  // the strip nobody owns, right outside the compound's wall, and the river bank
  for (let i = 0; i < 420; i++) { const x = dr(98.1, 98.9), z = dr(-368, 368); if (!free(x, z) || Math.abs(z) < 9 || Math.abs(z - 150) < 9) continue; const s = dr(0.6, 1.4); inst('tuft', mtx(x, 0, z, dr(0, 6.28), s, s, s), dpick(['#ffffff', '#e8e0b8', '#d8c890'])); if (i % 5 === 0) inst('litter', mtx(x + 1, 0, z, dr(0, 6.28)), '#ffffff'); }
  for (let i = 0; i < 260; i++) { const s = dr() < 0.5 ? -1 : 1, x = s * dr(35.6, 37.2), z = dr(-380, 395); if (WD.BR.some(b => Math.abs(z - b) < 11)) continue; const k = dr(0.6, 1.2); inst('tuft', mtx(x, 0.55, z, dr(0, 6.28), k, k * 1.3, k), dpick(['#c9d49a', '#a9bf78', '#ffffff'])); }
  for (let i = 0; i < 150; i++) { const e = dr() < 0.5 ? -443 : -409, x = e + dr(-1.6, 1.6), z = dr(-390, 395); if (free(x, z)) inst('tuft', mtx(x, groundY(x, z), z, dr(0, 6.28), 0.9, 0.9, 0.9), '#ffffff'); }
}
// what people hang on their buildings: AC units, washing, and neon round the shop signs that can afford it
function dressFacades() {
  const neon = ['#ff2d6f', '#19e3ff', '#ffd21f', '#35ff7a', '#ff6a1f', '#b06bff'];
  for (const f of WD.fronts) for (const s of f.sides) {
    const [ox, oz] = SIDE[s], v = s > 1, a = v ? f.z0 : f.x0, len = v ? f.z1 - f.z0 : f.x1 - f.x0, wall = s === 0 ? f.z1 : s === 1 ? f.z0 : s === 2 ? f.x1 : f.x0, ry = SIDE[s][2];
    const at = (t, out) => v ? [wall + ox * out, a + t] : [a + t, wall + oz * out];
    for (let fl = 1; fl < f.floors; fl++) for (let t = 2; t < len - 1; t += 4) {
      const r = dr(), y = fl * 3.5; // bay centres are windows and balconies, the piers between them carry the AC
      if (r < 0.2 && t > 3) { const [x, z] = at(t - 2, 0); inst('ac', mtx(x, y + 0.7 + dr(-0.2, 0.5), z, ry), dpick(['#f2f1ea', '#e4e2d6', '#d8d2c0'])); }
      else if (r > 0.9) { const [x, z] = at(t, 0.55); inst('wash', mtx(x, y - 0.35, z, ry), dpick(['#ffffff', '#ff9d8a', '#9cc4ff', '#ffe08a', '#a8e6b0', '#e8b8ff'])); }
    }
    if (f.shops) for (let t = 0; t + 4 <= len; t += 4) if (dr() < 0.17) { // tube frame round the sign band
      const c = dpick(neon), y0 = 2.53, y1 = 3.4, N = B('neon', ...at(t + 2, 0.1)).b, bar = (u, y, w, h) => { const [x, z] = at(u, 0.13); N.box(x, y, z, v ? 0.045 : w, h, v ? w : 0.045, c, { ao: false }); };
      bar(t + 2, y0, 3.5, 0.045); bar(t + 2, y1, 3.5, 0.045); bar(t + 0.27, y0, 0.045, y1 - y0); bar(t + 3.73, y0, 0.045, y1 - y0);
      const [px, pz] = at(t + 2, 1.6); SHOP_POOLS.push([px, pz, groundY(px, pz) + 0.02, 5, c]);
    }
  }
  const T = WD.pos.tower; if (T) { let y = 0; for (const [s, h] of [[30, 60], [26, 60], [22, 50], [17, 40], [12, 26]]) { const N = B('neon', T.x, T.z).b; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) N.box(T.x + i * (s / 2 + 0.05), y, T.z + j * (s / 2 + 0.05), 0.22, h, 0.22, '#bfe4ff', { ao: false }); y += h; } }
}
// ---------- the desert road and the free beach ----------
function dressRoad() {
  for (let i = 0; i < 560; i++) { const s = dr() < 0.5 ? -1 : 1, x = NC.DX + s * (9 + dr() * dr() * 80), z = dr(-1030, -430); if (!free(x, z) || groundY(x, z) > 0.02) continue; const k = dr(0.6, 1.7); if (i % 4) inst('tuft', mtx(x, -0.06, z, dr(0, 6.28), k, k * 0.8, k), dpick(['#ffffff', '#d9cb9a', '#c2b27a'])); else inst('rock', mtx(x, -0.05, z, dr(0, 6.28), k * 0.6, k * 0.35, k * 0.7, dr(-.4, .4)), dpick(['#b79c6e', '#a58a5f', '#c9ae80'])); }
  for (let i = 0; i < 90; i++) { const s = dr() < 0.5 ? -1 : 1, x = NC.DX + s * dr(8.8, 15), z = dr(-1030, -430); if (groundY(x, z) > 0.02) continue; inst('dTyre', mtx(x, -0.035, z, dr(-0.16, 0.16), 1.9, 1, dr(12, 26)), '#ffffff'); }
  const [g0, g1] = NC.GOOD;
  for (let i = 0; i < 260; i++) { const x = dr(g0 + 4, g1 + 10), z = dr(NC.SHORE + 3, NC.RZ - 13), a = dr(0, 6.28); inst('dFoot', mtx(x, 0.03, z, a, 0.75, 1, 3.4), '#ffffff'); if (i % 3 === 0) inst('litter', mtx(x + 1, 0.015, z, a), dpick(['#ffffff', '#cfd8dc'])); }
  for (let i = 0; i < 16; i++) inst('dTyre', mtx(dr(g0 + 20, g1), 0.028, NC.RZ - 18 - dr(0, 5), Math.PI / 2 + dr(-0.1, 0.1), 1.8, 1, dr(12, 24)), '#ffffff');
}
// ---------- Egypt: suspiciously perfect ----------
// garden of one villa plot: clipped hedges on the inner boundaries, flowers in rows, topiary guarding the path
function dressPlot(x0, x1, z0, z1, face, left, back) {
  const run = (ax, az, bx, bz) => { const v = ax === bx, len = Math.abs(v ? bz - az : bx - ax), n = Math.floor(len / 2); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t); inst('hedge', mtx(x, 0.12, z, v ? Math.PI / 2 : 0, len / n / 2, 1, 1), '#ffffff'); } COL.box(Math.min(ax, bx) - (v ? .3 : 0), Math.max(ax, bx) + (v ? .3 : 0), Math.min(az, bz) - (v ? 0 : .3), Math.max(az, bz) + (v ? 0 : .3), 1); };
  if (left) run(x0, z0 + 7, x0, z1 - 7); if (back) run(x0 + 4, z0, x1 - 4, z0);
  const cx = (x0 + x1) / 2, f = face > 0 ? z1 - 3.6 : z0 + 3.6, k0 = dpick(['flowP', 'flowW']);
  for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) inst(k0, mtx(cx + s * (4.2 + k * 0.8), 0.12, f, k * 1.7, 1.15, 1.15, 1.15), '#ffffff'); inst('topi', mtx(cx + s * 3.2, 0.12, f, 0), '#ffffff'); }
}
function dressEgypt() {
  const [ex0, ex1] = NC.EVIL;
  for (let x = ex0 + 8; x < ex1 - 4; x += 12) for (let z = NC.SHORE + 9; z < -1193; z += 6) inst('dRake', mtx(x, 0.024, z, 0, 12, 1, 6), '#ffffff'); // combed every dawn
  for (let x = ex0 + 6; x < ex1 - 6; x += 4) if (Math.abs(x - NC.GATE) > 13) { inst('hedge', mtx(x, 0, NC.WALLZ - 1.4, 0, 2, 1.1, 1), '#ffffff'); if ((x - ex0 - 6) % 8 === 0) inst('flowP', mtx(x, 0, NC.WALLZ - 2.2, x, 1.2, 1.2, 1.2), '#ffffff'); }
  for (let x = ex0 + 6; x < ex1 - 6; x += 1.6) if (Math.abs(x - NC.GATE) > 9) inst(Math.floor((x - ex0) / 24) % 2 ? 'flowP' : 'flowW', mtx(x, 0.1, NC.RZ + 11.8, x, 1.1, 1.1, 1.1), '#ffffff');
}

// ---------- the ahwa ----------
const EXTRAS = []; // people who live in one spot: drinking tea, dancing, playing the set
function dressAhwa(scene, ah) {
  const N = B('neon', ah.x, ah.z).b, P = B('plain', ah.x, ah.z).b;
  for (let k = 0; k < 7; k++) {
    const x = ah.x - 9 + k * 3, z = 9.95; if (k === 4) continue; // Salah's spot
    inst('tabA', mtx(x, 0.15, z, k), '#ffffff'); COL.box(x - .3, x + .3, z - .3, z + .3, 0.9);
    for (const [dx, dz, a] of [[-0.72, 0.1, Math.PI / 2 - 0.2], [0.72, -0.05, -Math.PI / 2 + 0.25]]) inst('chair', mtx(x + dx, 0.15, z + dz, a), k % 3 ? '#8a5a34' : '#2f6d8a');
    if (k % 2 === 0) inst('shisha', mtx(x + 0.45, 0.15, z + 0.55, k * 2, 1.15, 1.15, 1.15), '#ffffff');
    const sit = (s, look) => EXTRAS.push({ x: x + s * 0.72, y: 0.15, z: z + (s < 0 ? 0.1 : -0.05), yaw: s < 0 ? Math.PI / 2 - 0.2 : -Math.PI / 2 + 0.25, pose: 'tea', look });
    if (k === 0 || k === 2 || k === 5) sit(-1, 'sitter'); if (k === 0 || k === 3 || k === 5 || k === 6) sit(1, 'sitter');
  }
  // tea counter: brass urn, glasses, crates; the television nobody turns off
  P.box(ah.x + 11.6, 0.15, 10.3, 2.2, 1.0, 0.8, '#3d6b54'); P.box(ah.x + 11.6, 1.15, 10.3, 2.4, 0.06, 0.95, '#d9d4c8'); COL.box(ah.x + 10.4, ah.x + 12.8, 9.8, 10.8, 1.2);
  P.geo(new THREE.CylinderGeometry(0.2, 0.24, 0.55, 12), mtx(ah.x + 11.1, 1.48, 10.35), '#c9a04a'); P.geo(new THREE.ConeGeometry(0.2, 0.16, 12), mtx(ah.x + 11.1, 1.84, 10.35), '#b98d38');
  for (let k = 0; k < 8; k++) P.geo(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 6), mtx(ah.x + 11.6 + (k % 4) * 0.13, 1.23, 10.15 + (k > 3 ? 0.16 : 0)), '#c8dfe0');
  for (let k = 0; k < 3; k++) inst('crate', mtx(ah.x + 13.6, 0.15 + k * 0.34, 10.4, k * 0.1), dpick(['#c8102e', '#e0a020', '#2a5da8']));
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.96), new THREE.MeshBasicMaterial({ map: matchTex() })); tv.position.set(ah.x - 5, 2.72, 10.78); tv.rotation.set(0.12, Math.PI, 0, 'YXZ'); scene.add(tv); WD.tv = tv;
  P.box(ah.x - 5, 2.2, 10.92, 1.86, 1.08, 0.16, '#141414', { ao: false });
}
function matchTex() { const c = mkCanvas(170, 96); WD.tvC = c; drawMatch(0); return WD.tvT = texFrom(c, false, 4); }
function drawMatch(t) { if (LIFE.grid < 0.3) { const g = WD.tvC.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 170, 96); return; } // a football broadcast, seen from the back of an ahwa
  const g = WD.tvC.getContext('2d'); for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#2f8f3c' : '#37a046'; g.fillRect(k * 20 - (t * 6 % 40), 0, 21, 96); }
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.strokeRect(-6, 26, 30, 50); g.beginPath(); g.moveTo(100, 0); g.lineTo(100, 96); g.stroke(); g.beginPath(); g.arc(100, 50, 16, 0, 7); g.stroke();
  for (let k = 0; k < 14; k++) { g.fillStyle = k % 2 ? '#d7263d' : '#f4f4f4'; g.fillRect(85 + Math.sin(t * 0.5 + k * 1.9) * 70, 48 + Math.cos(t * 0.37 + k * 2.7) * 38, 4, 8); }
  g.fillStyle = '#fff'; g.fillRect(85 + Math.sin(t * 0.9) * 60, 50 + Math.sin(t * 1.3) * 30, 3, 3); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(6, 5, 50, 12); g.fillStyle = '#fff'; g.font = '700 10px sans-serif'; g.fillText(`${LIFE.score[0]} - ${LIFE.score[1]}`, 10, 14);
}
// ---------- Wadi El Natrun rest stop ----------
function dressRest(rx, rz) {
  const P = B('plain', rx, rz).b, y = 0.08;
  for (const [k, dx] of [-8, -4, 9, 12.6].entries()) for (const dz of [-0.9, 2.1]) {
    if (k === 0 && dz > 0) continue; const x = rx + dx, z = rz + dz;
    inst('tabP', mtx(x, y, z, 0), '#ffffff'); COL.box(x - .4, x + .4, z - .4, z + .4, 0.9);
    for (const a of [0, 1, 2, 3]) if (dr() < 0.85) { const an = a * Math.PI / 2 + dr(-0.2, 0.2); inst('chair', mtx(x - Math.sin(an) * 0.8, y, z - Math.cos(an) * 0.8, an), dpick(['#1d6fb8', '#1d6fb8', '#f4f4f4', '#c8102e'])); }
    if (dz < 0) { inst('umbP', mtx(x, y, z, 0, 1, 2.5, 1), '#dddddd'); inst('umbC', mtx(x, y + 2.5, z, 0, 1, 1, 1), k % 2 ? '#c8102e' : '#f4efe4'); }
    if (k !== 2) EXTRAS.push({ x: x - 0.8, y, z, yaw: Math.PI / 2, pose: 'tea', look: 'masr' });
  }
  // drinks fridges, the dough counter, stacked water, a tyre man
  for (const [dx, c] of [[-5.6, '#c8102e'], [-4.5, '#1d6fb8'], [13.6, '#f2f2f2']]) { P.box(rx + dx, y, rz - 5.4, 0.95, 1.9, 0.75, c); P.box(rx + dx, y + 0.35, rz - 5.01, 0.75, 1.3, 0.03, '#cfe8ee', { ao: false }); for (let k = 0; k < 12; k++) P.box(rx + dx - 0.27 + (k % 4) * 0.18, y + 0.42 + Math.floor(k / 4) * 0.4, rz - 4.98, 0.08, 0.26, 0.03, ['#e0452a', '#f2c14e', '#2f8f4a', '#8ecae6'][(k * 5) % 4], { ao: false }); COL.box(rx + dx - .5, rx + dx + .5, rz - 5.8, rz - 5, 1.9); }
  P.box(rx + 0.2, y, rz - 5.3, 2.6, 0.95, 0.8, '#e9e4d6'); P.box(rx + 0.2, y + 0.95, rz - 5.3, 2.7, 0.06, 0.95, '#a9adb0'); COL.box(rx - 1.1, rx + 1.5, rz - 5.8, rz - 4.8, 1);
  for (let k = 0; k < 4; k++) P.geo(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12), mtx(rx - 0.7 + k * 0.6, y + 1.04, rz - 5.25), k % 2 ? '#d99a4a' : '#f0dcae');
  for (let k = 0; k < 7; k++) inst('crate', mtx(rx + 15 + (k % 2) * 0.55, y + Math.floor(k / 2) * 0.34, rz - 3.6, 0), dpick(['#1d6fb8', '#8ecae6', '#c8102e']));
  for (let k = 0; k < 9; k++) inst('tyre', mtx(rx - 14 + Math.floor(k / 4) * 0.8, y + (k % 4) * 0.2, rz + 6.2, k), '#26262a');
  for (const dx of [-8, -1]) for (const s of [-1, 1]) { P.box(rx + dx + s * 0.62, y + 0.7, rz + 12, 0.1, 0.32, 0.16, s > 0 ? '#1f8f3a' : '#222'); P.geo(new THREE.TorusGeometry(0.28, 0.025, 5, 10, Math.PI), mtx(rx + dx + s * 0.62, y + 0.62, rz + 12, Math.PI / 2, 1, 1.4, 1, 0, Math.PI), '#1a1a1a'); }
  for (let k = 0; k < 14; k++) { const s = dr(0.8, 2.2); inst('dStain', mtx(rx + dr(-14, 6), y + 0.02, rz + dr(6, 22), dr(0, 6), s, 1, s), '#ffffff'); }
  for (let k = 0; k < 12; k++) inst('litter', mtx(rx + dr(-15, 15), y, rz + dr(-4, 24), dr(0, 6)), '#ffffff');
}
// ---------- the beach club ----------
const CLUB = {};
function dressClub(scene, dj, z) { // the booth faces the sea (-z); the dance floor is between it and the water
  const P = B('plain', dj, z).b, N = B('neon', dj, z).b, W = '#f4efe4', wood = '#c9a877', no = { ao: false };
  P.box(dj, 0, z + 2, 15, 0.7, 7, '#e6dcc8', no); P.box(dj, 0.7, z + 2, 15, 0.04, 7, wood, no); COL.box(dj - 7.5, dj + 7.5, z - 1.5, z + 5.5, 1.5);
  // booth: curved white front with light lines, decks, mixer, laptop
  for (let k = -3; k <= 3; k++) { const a = k * 0.17, bx_ = dj + Math.sin(a) * 5.2, bz = z + 4.2 - Math.cos(a) * 5.2 + 0.4; P.geo(new THREE.BoxGeometry(0.92, 1.05, 0.5), mtx(bx_, 1.26, bz, -a), '#fbf8f1'); for (const y of [0.95, 1.55]) N.geo(new THREE.BoxGeometry(0.92, 0.035, 0.02), mtx(bx_ + Math.sin(a) * 0.26, y, bz - Math.cos(a) * 0.26, -a), y > 1 ? '#ff4fa0' : '#2ad4e6'); }
  P.box(dj, 1.8, z - 0.35, 3.2, 0.05, 0.6, '#1c1c20', no);
  for (const s of [-1, 1]) { P.box(dj + s * 0.75, 1.85, z - 0.35, 0.62, 0.07, 0.46, '#2c2c32', no); P.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 18), mtx(dj + s * 0.75, 1.935, z - 0.35), '#8d9096'); N.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 10), mtx(dj + s * 0.75, 1.94, z - 0.35), '#2ad4e6'); }
  P.box(dj, 1.85, z - 0.35, 0.5, 0.08, 0.44, '#202026', no); for (let k = 0; k < 8; k++) N.box(dj - 0.18 + (k % 4) * 0.12, 1.935, z - 0.45 + (k > 3 ? 0.18 : 0), 0.035, 0.01, 0.035, ['#ff4fa0', '#7cff6b', '#ffd23f', '#2ad4e6'][k % 4], no);
  // speaker stacks
  for (const s of [-1, 1]) { const x = dj + s * 5.7; for (let k = 0; k < 3; k++) { P.box(x, 0.74 + k * 0.98, z - 0.2, 1.3, 0.95, 0.9, '#17171a', no); for (const [r, dx, dy] of k === 2 ? [[0.14, -0.3, 0.45], [0.14, 0.3, 0.45], [0.14, 0, 0.45]] : [[0.36, 0, 0.48]]) { P.geo(new THREE.CylinderGeometry(r, r * 0.6, 0.06, 16), mtx(x + dx, 0.74 + k * 0.98 + dy, z - 0.66, 0, 1, 1, 1, Math.PI / 2), '#3a3a40'); P.geo(new THREE.SphereGeometry(r * 0.35, 8, 5), mtx(x + dx, 0.74 + k * 0.98 + dy, z - 0.67), '#0c0c0e'); } } }
  // canopy: timber posts, light truss, sagging linen
  const posts = [[-7, -1.1], [7, -1.1], [-7, 5.1], [7, 5.1]];
  for (const [a, b] of posts) P.box(dj + a, 0.7, z + b, 0.24, 4.9, 0.24, wood, no);
  for (const b of [-1.1, 5.1]) P.box(dj, 5.5, z + b, 14.6, 0.2, 0.24, wood, no); for (const a of [-7, 7]) P.box(dj + a, 5.5, z + 2, 0.24, 0.2, 6.4, wood, no);
  N.box(dj, 5.42, z - 1.24, 13.6, 0.07, 0.04, '#ffb35c', no); N.box(dj, 0.62, z - 1.52, 14.9, 0.05, 0.03, '#ff4fa0', no);
  const cloth = (x0, x1, za, zb, y, sag) => { for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6, y0 = y - Math.sin(t0 * Math.PI) * sag, y1 = y - Math.sin(t1 * Math.PI) * sag, xa = lerp(x0, x1, t0), xb = lerp(x0, x1, t1), c = _col.set(W).clone(), u = [0.004, 0.996];
    P.quad([xa, y0, zb], [xb, y1, zb], [xb, y1, za], [xa, y0, za], 0, 1, 0, u, u, u, u, c); P.quad([xa, y0, za], [xb, y1, za], [xb, y1, zb], [xa, y0, zb], 0, -1, 0, u, u, u, u, c); } };
  for (let k = 0; k < 4; k++) cloth(dj - 7 + k * 3.5, dj - 3.5 + k * 3.5, z - 1.1, z + 5.1, 5.6, 0.75);
  for (const [a] of posts.slice(0, 2)) for (let k = 0; k < 4; k++) P.geo(new THREE.CylinderGeometry(0.1, 0.2, 4.6, 6), mtx(dj + a + Math.sign(a) * (0.1 + k * 0.05), 3.1, z - 0.9 + k * 0.34), k % 2 ? '#ffffff' : '#ece5d6');
  // LED wall behind the DJ
  P.box(dj, 0.74, z + 5, 9.4, 4.1, 0.25, '#101014', no); CLUB.c = mkCanvas(192, 80); CLUB.tex = texFrom(CLUB.c, false, 2); const led = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.75), new THREE.MeshBasicMaterial({ map: CLUB.tex })); led.position.set(dj, 2.8, z + 4.86); led.rotation.y = Math.PI; scene.add(led);
  // dance floor: pale boards, string lights on poles, low tables along the edge
  const fz = z - 8; for (let k = 0; k < 24; k++) P.box(dj - 11.5 + k, 0, fz, 0.96, 0.1, 12, k % 2 ? '#d9bd92' : '#cfb185', no); AREAS.push({ x0: dj - 12, x1: dj + 12, z0: fz - 6, z1: fz + 6, y: 0.1 });
  const pole = [[-12, -6], [12, -6], [-12, 6], [12, 6]]; for (const [a, b] of pole) { P.box(dj + a, 0, fz + b, 0.12, 4.4, 0.12, wood, no); COL.box(dj + a - .1, dj + a + .1, fz + b - .1, fz + b + .1, 4); }
  const string = (a, b, c, d) => { for (let k = 0; k <= 22; k++) { const t = k / 22; N.geo(new THREE.OctahedronGeometry(0.075, 0), mtx(dj + lerp(a, c, t), 4.35 - Math.sin(t * Math.PI) * 0.9, fz + lerp(b, d, t)), '#ffe0a0'); } };
  string(-12, -6, 12, -6); string(-12, 6, -12, -6); string(12, 6, 12, -6); string(-12, 6, 12, -6); string(12, 6, -12, -6);
  for (const [a, b, c_] of [[-6, -2, '#ff5fae'], [6, 2, '#36c9e0'], [0, 3, '#ffb45c'], [-5, 4, '#8a6cff'], [6, -4, '#ff8a5c']]) SHOP_POOLS.push([dj + a, fz + b, 0.03, 13, c_]);
  // the bar
  const bz = z - 7, bxx = dj + 17; P.box(bxx, 0, bz, 1.1, 1.1, 7, '#fbf8f1', no); P.box(bxx, 1.1, bz, 1.3, 0.06, 7.3, wood, no); N.box(bxx - 0.57, 0.12, bz, 0.03, 0.04, 6.8, '#2ad4e6', no); COL.box(bxx - .6, bxx + .6, bz - 3.6, bz + 3.6, 1.2);
  P.box(bxx + 2.4, 0, bz, 0.4, 2.3, 7, '#f1ebdd', no); COL.box(bxx + 2.1, bxx + 2.7, bz - 3.5, bz + 3.5, 2.3); for (const y of [1.0, 1.6]) { P.box(bxx + 2.1, y, bz, 0.3, 0.04, 6.4, wood, no); for (let k = 0; k < 18; k++) P.geo(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6), mtx(bxx + 2.1, y + 0.17, bz - 2.9 + k * 0.34), ['#7fc8a9', '#e0a34a', '#d94f70', '#8ecae6', '#f1f1ee'][(k * 3 + (y > 1.2 ? 1 : 0)) % 5]); }
  P.box(bxx + 0.9, 3.1, bz, 4.6, 0.14, 7.8, W, no); for (const s of [-1, 1]) for (const a of [-1.2, 3]) P.box(bxx + a, 0, bz + s * 3.7, 0.14, 3.1, 0.14, wood, no);
  for (let k = 0; k < 5; k++) { P.geo(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 10), mtx(bxx - 1.1, 0.76, bz - 2.6 + k * 1.3), wood); P.box(bxx - 1.1, 0, bz - 2.6 + k * 1.3, 0.06, 0.74, 0.06, '#d9d2c4', no); }
  // moving-head beams, only seen after dark
  CLUB.beams = []; const cone = new THREE.ConeGeometry(1.5, 16, 14, 1, true).translate(0, -8, 0);
  for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: ['#ff4fa0', '#2ad4e6', '#8a5cff'][k % 3], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.set(dj - 6 + k * 2.4, 5.4, z - 1.1); m.visible = false; m.matrixAutoUpdate = true; scene.add(m); CLUB.beams.push(m); P.geo(new THREE.CylinderGeometry(0.13, 0.17, 0.3, 8), mtx(dj - 6 + k * 2.4, 5.3, z - 1.1), '#1c1c20'); }
  CLUB.x = dj; CLUB.z = z;
  EXTRAS.push({ x: dj, y: 1.02, z: z + 0.35, yaw: Math.PI, pose: 'dj', look: 'dj' }, { x: bxx + 1.3, y: 0, z: bz + 0.6, yaw: -Math.PI / 2, pose: 'phone', look: 'egypt' });
  for (const [a, b] of [[-8.6, 0.8], [-6.4, -1.4], [-5.2, 2], [-3.2, -2.6], [-3.4, 0.6], [3.6, -0.4], [3.2, -3], [5.8, 1.6], [6.4, -1.8], [8.8, 0.2], [0.6, -4], [-8, -3.6]]) EXTRAS.push({ x: dj + a, y: 0.1, z: fz + b, yaw: dr(-0.8, 0.8), pose: 'dance', look: 'egypt' });
}
function drawLED(t) { // equaliser and a slow sunburst
  const g = CLUB.c.getContext('2d'), w = 192, h = 80; g.fillStyle = '#0a0614'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(w / 2, h); for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.fillStyle = `hsla(${(t * 40 + k * 14) % 360},90%,55%,.34)`; g.beginPath(); g.moveTo(0, 0); g.lineTo(130, -14 + Math.sin(t) * 4); g.lineTo(130, 14); g.fill(); } g.restore();
  for (let k = 0; k < 24; k++) { const a = Math.pow(Math.abs(Math.sin(t * 6.3 + k * 1.7) * Math.sin(t * 2.1 + k * 0.6)), 0.7) * 58 + 4; g.fillStyle = `hsl(${(300 + k * 5 + t * 20) % 360},95%,62%)`; g.fillRect(k * 8 + 1, h - a, 6, a); }
}

// ---------- fixed people: built one per frame the first time you come near ----------
function extraLook(k) {
  if (k === 'egypt' || k === 'dj') { const o = Object.assign(egyptLook(), { bag: null, phone: false }); if (k === 'dj') Object.assign(o, { shirt: '#101014', cap: '#e8e4da', capKind: 'baseball', glasses: true, dress: false }); return o; }
  let o = masrLook(); for (let i = 0; i < 30 && k === 'sitter' && (o.hijab || o.long || o.fem || o.dress); i++) o = masrLook(); // the ahwa is, for now, a men's club
  o.bag = null; o.phone = false; return o;
}
let exT = 0;
function updateExtras(dt) {
  let built = false; const night = NIGHT_U.uGlow.value;
  for (const e of EXTRAS) {
    const d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z), on = d < (e.p && e.p.g.visible ? 105 : 95) && (!e.when || e.when());
    if (on && !e.p && !built) { built = true; const p = e.p = makePerson(extraLook(e.look)); scene.add(p.g); p.g.rotation.y = e.yaw; const s = p.g.scale.x; p.g.position.set(e.x, e.pose === 'tea' ? e.y + 0.55 - (p.hy || 0.93) * s : e.y, e.z); p.idle = p.gk = e.pose; p.carry = null; p.t = Math.random() * 20; }
    if (!e.p) continue; e.p.g.visible = on;
    if (on) animPerson(e.p, dt, { pose: (e.cheer = (e.cheer || 0) - dt) > 0 ? 'cheer' : e.pose, look: d < 7 && e.pose !== 'dance' ? lookYaw(e.yaw, e.x, e.z, P.pos.x, P.pos.z) : 0 });
  }
  exT -= dt; const slow = exT < 0; if (slow) exT = 0.09;
  if (CLUB.c && Math.hypot(CLUB.x - P.pos.x, CLUB.z - P.pos.z) < 150) {
    if (slow) { drawLED(G.time); CLUB.tex.needsUpdate = true; }
    CLUB.beams.forEach((m, k) => { m.visible = night > 0.05; m.material.opacity = Math.min(1, night) * 0.075; m.rotation.set(0.95 + Math.sin(G.time * 0.9 + k) * 0.35, 0, Math.sin(G.time * 0.7 + k * 1.3) * 0.6); });
  }
  if (WD.tvC && slow && Math.hypot(WD.pos.ahwa.x - P.pos.x, WD.pos.ahwa.z - P.pos.z) < 45) { drawMatch(G.time); WD.tvT.needsUpdate = true; }
}
