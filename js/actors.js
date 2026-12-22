'use strict';
// ---------- actors: people (skinned, procedurally animated) and vehicles (rounded bodies, suspension) ----------

// Shared surface classes. Every part carries its own colour as a vertex colour, so all parts of one class
// merge into a single mesh: a car is ~5 draw calls plus its wheels, a person is exactly one.
const CLS = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.12 }),
  chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: '#0c1418', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6 }),
  tint: new THREE.MeshStandardMaterial({ color: '#05080a', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.86 }),
};
const lightM = new THREE.MeshStandardMaterial({ color: '#fff6c8', emissive: '#fff2b0', emissiveIntensity: 0.3, roughness: 0.2 });
const tailM = new THREE.MeshStandardMaterial({ color: '#b01010', emissive: '#ff2020', emissiveIntensity: 0.4, roughness: 0.3 });
const PERSON_M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
// LOD material for batched far vehicles and parked cars: one shader for every body style. Per-vertex `paintMask`
// says which vertices take the per-instance paint colour (tyres, glass and trim keep their own), `em` marks
// head (1) and tail (2) lamps so they still glow at night.
const LOD_U = { uHead: { value: 0.3 }, uTail: { value: 0.4 } };
const PARKED_M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 });
PARKED_M.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, LOD_U);
  sh.vertexShader = 'attribute float paintMask;\nattribute float em;\nvarying float vEm;\n' + sh.vertexShader
    .replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, paintMask);')
    .replace('vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );', 'vColor.rgb *= mix(vec3(1.0), getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, paintMask);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = em;');
  sh.fragmentShader = 'uniform float uHead;\nuniform float uTail;\nvarying float vEm;\n' + sh.fragmentShader
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEm > 1.5 ? vec3(1.0, 0.12, 0.12) * uTail : vEm > 0.5 ? vec3(1.0, 0.95, 0.7) * uHead : vec3(0.0);');
};
PARKED_M.customProgramCacheKey = () => 'lodveh';
const ENV_MATS = [CLS.paint, CLS.chrome, CLS.glass, CLS.tint, PARKED_M];
function setActorEnv(tex) { for (const m of ENV_MATS) { m.envMap = tex; m.needsUpdate = true; } }
function setActorEnvLevel(k) { CLS.paint.envMapIntensity = PARKED_M.envMapIntensity = k; CLS.chrome.envMapIntensity = k * 1.2; CLS.glass.envMapIntensity = CLS.tint.envMapIntensity = k * 1.4;
  for (const h of HERO_M.values()) h.envMapIntensity = h.userData.base.envMapIntensity; }

// Hero lighting. three.js has no light linking, so instead of extra scene lights (which would also light every wall
// near the camera) the player's character and current vehicle get cloned materials with a camera-side fill and a
// fresnel rim. lighting() sets their strength from how dark it is; by day both are zero.
const HERO_U = { uHeroFill: { value: new THREE.Color(0, 0, 0) }, uHeroRim: { value: new THREE.Color(0, 0, 0) } };
const HERO_M = new Map();
function heroMat(m) {
  if (m === lightM || m === tailM || !m.isMeshStandardMaterial) return m;
  let h = HERO_M.get(m); if (h) return h;
  h = m.clone(); h.userData.base = m; const own = m.userData.patch;
  h.onBeforeCompile = sh => {
    if (own) own(sh);
    Object.assign(sh.uniforms, HERO_U);
    sh.fragmentShader = 'uniform vec3 uHeroFill;\nuniform vec3 uHeroRim;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 hv = normalize(vViewPosition);
        float hf = 0.4 + 0.6 * max(dot(normal, normalize(vec3(0.35, 0.7, 0.6))), 0.0);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uHeroFill * hf;
        reflectedLight.directSpecular += uHeroRim * ${own ? '0.35' : '1.0'} * pow(1.0 - clamp(dot(normal, hv), 0.0, 1.0), 2.6); }`);
  };
  h.customProgramCacheKey = () => 'hero' + (own ? m.customProgramCacheKey() : '');
  HERO_M.set(m, h); return h;
}
function heroize(root, on) {
  root.traverse(o => {
    if (!o.isMesh) return;
    if (on) { if (!o.userData.mat0) { o.userData.mat0 = o.material; o.material = heroMat(o.material); } }
    else if (o.userData.mat0) { o.material = o.userData.mat0; delete o.userData.mat0; }
  });
}
const COLC = {};
const col = c => COLC[c] || (COLC[c] = new THREE.Color(c));
const shade = (c, k) => '#' + col(c).clone().convertLinearToSRGB().multiplyScalar(k).convertSRGBToLinear().getHexString();
const mixc = (a, b, t) => '#' + col(a).clone().lerp(col(b), t).getHexString();

// ---------- geometry cache and helpers ----------
const GC = {};
const cg = (k, f) => GC[k] || (GC[k] = f());
let LQ = 1; // geometry quality: 1 for the real thing, 0 while building far-LOD proxies (fewer curve and bevel segments)
const BOX = () => cg('box', () => new THREE.BoxGeometry(1, 1, 1));
const SPH = (w = 12, h = 8) => cg('s' + w + h, () => new THREE.SphereGeometry(1, w, h));
const CYL = (rt, rb, h, n = 12, hs = 1, open = false) => cg(`c${rt},${rb},${h},${n},${hs},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, n, hs, open));
const CAPS = (r, l, n = 8) => cg(`k${r},${l},${n}`, () => new THREE.CapsuleGeometry(r, l, 2, n));
// Rounded box: an extruded rounded rectangle with bevelled edges, smooth-shaded.
const RBOX = (w, h, d, r) => cg(`r${w},${h},${d},${r},${LQ}`, () => {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.lineTo(-x, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: LQ ? 2 : 1, curveSegments: LQ ? 4 : 1 });
  g.translate(0, 0, -(d - 2 * r) / 2); return smoothNormals(g, 50);
});
// Crease-aware normal smoothing for non-indexed geometry: faces meeting at less than `deg` share a normal.
function smoothNormals(geo, deg = 45) {
  if (geo.index) geo = geo.toNonIndexed();
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, cnt = p.length / 3, fn = new Float32Array(p.length), th = Math.cos(deg * Math.PI / 180);
  for (let i = 0; i < cnt; i += 3) {
    const a = i * 3, b = a + 3, c = a + 6;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 9; k += 3) { fn[a + k] = nx; fn[a + k + 1] = ny; fn[a + k + 2] = nz; }
  }
  const map = new Map();
  for (let i = 0; i < cnt; i++) { const k = Math.round(p[i * 3] * 1e4) + ',' + Math.round(p[i * 3 + 1] * 1e4) + ',' + Math.round(p[i * 3 + 2] * 1e4); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
  for (const l of map.values()) for (const i of l) {
    let x = 0, y = 0, z = 0;
    for (const j of l) { const d = fn[i * 3] * fn[j * 3] + fn[i * 3 + 1] * fn[j * 3 + 1] + fn[i * 3 + 2] * fn[j * 3 + 2]; if (d >= th) { x += fn[j * 3]; y += fn[j * 3 + 1]; z += fn[j * 3 + 2]; } }
    const L = Math.hypot(x, y, z) || 1; n[i * 3] = x / L; n[i * 3 + 1] = y / L; n[i * 3 + 2] = z / L;
  }
  geo.attributes.normal.needsUpdate = true; return geo;
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
// Add one part. `m` is a class name ('paint', 'matte', ...) or a material (lights, sirens).
const _psz = new THREE.Vector3();
function put(g, geo, m, c, x, y, z, o = {}) {
  const mesh = new THREE.Mesh(geo, typeof m === 'string' ? CLS[m] : m);
  if (!LQ) { // far LOD: leave out parts too small to read at a distance (handles, mirrors, bolts, badges)
    if (!geo.boundingBox) geo.computeBoundingBox(); geo.boundingBox.getSize(_psz); if (o.s) _psz.multiply(_v1.set(Math.abs(o.s[0]), Math.abs(o.s[1]), Math.abs(o.s[2])));
    if (Math.max(_psz.x, _psz.y, _psz.z) < 0.2 || (_psz.x < 0.05 || _psz.y < 0.05 || _psz.z < 0.05) && Math.max(_psz.x, _psz.y, _psz.z) < 0.5) return mesh;
  }
  mesh.position.set(x, y, z); mesh.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); if (o.s) mesh.scale.set(o.s[0], o.s[1], o.s[2]);
  mesh.userData.col = col(c || '#ffffff'); mesh.castShadow = o.shadow !== false; g.add(mesh); return mesh;
}
const box = (g, m, c, w, h, d, x, y, z, o = {}) => put(g, BOX(), m, c, x, y, z, { ...o, s: [w, h, d] });
// A thin box from (z0,y0) to (z1,y1) in the car's side plane: pillars, windscreens, struts.
function strut(g, m, c, x, z0, y0, z1, y1, tw, th, off = 0) {
  const dz = z1 - z0, dy = y1 - y0, L = Math.hypot(dz, dy), nz = dy / L, ny = -dz / L;
  return put(g, BOX(), m, c, x, (y0 + y1) / 2 + ny * off, (z0 + z1) / 2 + nz * off, { rx: -Math.atan2(dy, dz), s: [tw, th, L] });
}
// Merge the parts of a group, per material, into one mesh each (recursing into sub-groups, which keep their own
// transform so they can still move: wheels, the donkey's legs, the car body on its springs).
function bake(g, keep = new Set()) {
  const groups = new Map();
  for (const ch of g.children.slice()) {
    if (ch.isGroup) { bake(ch, keep); continue; }
    if (!ch.isMesh || ch.isSkinnedMesh || keep.has(ch) || ch.userData.baked) continue;
    let e = groups.get(ch.material); if (!e) groups.set(ch.material, e = { P: [], N: [], C: [], sh: false });
    ch.updateMatrix();
    const gg = (ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone()).applyMatrix4(ch.matrix), p = gg.attributes.position.array, n = gg.attributes.normal.array, c = ch.userData.col || col('#fff');
    for (let i = 0; i < p.length; i++) { e.P.push(p[i]); e.N.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) e.C.push(c.r, c.g, c.b);
    e.sh = e.sh || ch.castShadow; gg.dispose(); g.remove(ch);
  }
  for (const [m, e] of groups) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(e.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(e.N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(e.C, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = e.sh && !m.transparent; mesh.userData.baked = true; g.add(mesh);
  }
}

// ======================================================================================================
// PEOPLE
// A real skeleton (18 bones) drives one SkinnedMesh per person. The body is built from capsules, tapered
// cylinders and spheres, each part rigidly bound to its bone. Long robes and skirts are smooth-skinned to the
// hips and both thighs so the cloth swings with the stride instead of the legs poking through it.
// Proportions follow a ~7.5-head adult: hips at 0.93 m, shoulders at 1.45 m, top of head at 1.76 m.
// ======================================================================================================
const BN = { root: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5, uaL: 6, faL: 7, hdL: 8, uaR: 9, faR: 10, hdR: 11, thL: 12, shL: 13, ftL: 14, thR: 15, shR: 16, ftR: 17 };
const BONE_DEF = [[-1, 0, 0, 0], [0, 0, 0.93, 0], [1, 0, 0.12, 0], [2, 0, 0.2, 0], [3, 0, 0.25, 0], [4, 0, 0.07, 0],
  [3, 0.19, 0.2, 0], [6, 0, -0.29, 0], [7, 0, -0.25, 0], [3, -0.19, 0.2, 0], [9, 0, -0.29, 0], [10, 0, -0.25, 0],
  [1, 0.095, -0.03, 0], [12, 0, -0.42, 0], [13, 0, -0.4, 0], [1, -0.095, -0.03, 0], [15, 0, -0.42, 0], [16, 0, -0.4, 0]];
const NBONE = BONE_DEF.length;
const SKIN = ['#8d5a3b', '#a86b45', '#c58a5c', '#6e4228', '#b97a50', '#d6a27a', '#9c6644'];

class RigGeo {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; this.W = []; }
  // geo placed in model space; `bone` index, or wfn(x,y,z) -> [b0,w0,b1,w1,b2,w2] for smooth-skinned cloth
  add(geo, bone, c, pos, rot, scl, wfn) {
    _m4.compose(_v1.set(pos[0], pos[1], pos[2]), _q.setFromEuler(_e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0)), _v2.set(scl ? scl[0] : 1, scl ? scl[1] : 1, scl ? scl[2] : 1));
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(_m4), p = g.attributes.position.array, n = g.attributes.normal.array, k = col(c);
    for (let i = 0; i < p.length; i += 3) {
      this.P.push(p[i], p[i + 1], p[i + 2]); this.N.push(n[i], n[i + 1], n[i + 2]);
      // a touch of ambient occlusion: garments darken toward their hems and the soles
      const ao = p[i + 1] < 0.03 ? 0.7 : 1; this.C.push(k.r * ao, k.g * ao, k.b * ao);
      if (wfn) { const w = wfn(p[i], p[i + 1], p[i + 2]); this.I.push(w[0], w[2], w[4], 0); this.W.push(w[1], w[3], w[5], 0); }
      else { this.I.push(bone, 0, 0, 0); this.W.push(1, 0, 0, 0); }
    }
    g.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.W, 4));
    return g;
  }
}
const HALF_TOP = () => cg('htop', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5));
const HAIR_RING = () => cg('hring', () => new THREE.SphereGeometry(1, 14, 4, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, Math.PI * 0.4, Math.PI * 0.22));
const BEARD = () => cg('beard', () => new THREE.SphereGeometry(1, 12, 6, 0, Math.PI, Math.PI * 0.55, Math.PI * 0.42));
const HIJAB_TOP = () => cg('hjt', () => new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI * 0.36));
const HIJAB_SIDE = () => cg('hjs', () => new THREE.SphereGeometry(1, 14, 7, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, Math.PI * 0.32, Math.PI * 0.68));

function makePerson(o = {}) {
  if (PPL.ok) return makeHuman(o); // realistic people once their data has loaded; the simple body below is the fallback
  const R = new RigGeo(), skin = o.skin || mpick(SKIN), hair = o.hair || '#1a120c', shirt = o.shirt || '#8a8a8a', pants = o.pants || '#33363d', shoes = o.shoes || '#262422';
  const fem = !!(o.hijab || o.long || o.dress), bulk = o.belly ? 1.16 : fem ? 0.93 : 1, sh = fem ? 0.9 : 1, sleeve = o.sleeve || shirt;
  const longSleeve = o.galabeya || o.hijab || o.dress || o.longSleeve, robe = o.galabeya || o.dress, skinD = shade(skin, 0.86);
  // legs
  for (const s of [1, -1]) {
    const x = s * 0.095, th = s > 0 ? BN.thL : BN.thR;
    R.add(CAPS(0.073 * bulk, 0.3), th, pants, [x, 0.69, 0]);
    R.add(CAPS(0.058, 0.3), th + 1, o.shorts ? skin : pants, [x, 0.28, 0]);
    R.add(CAPS(0.049, 0.13), th + 2, shoes, [x, 0.052, 0.045], [Math.PI / 2, 0, 0], [1, 1, 0.82]);
  }
  // pelvis, belt, torso
  R.add(CYL(0.145 * bulk, 0.15, 0.2, 12, 1, true), BN.hips, robe ? shirt : pants, [0, 0.93, 0], null, [1, 1, 0.72]);
  if (!robe) R.add(CYL(0.15 * bulk, 0.15 * bulk, 0.035), BN.hips, o.belt || '#2a2018', [0, 1.025, 0], null, [1, 1, 0.75]);
  R.add(CYL(0.168 * sh * bulk, 0.15 * bulk, 0.26, 12, 1, true), BN.spine, shirt, [0, 1.12, o.belly ? 0.012 : 0], null, [1, 1, o.belly ? 0.86 : 0.7]);
  R.add(CYL(0.2 * sh, 0.168 * sh * bulk, 0.29, 12, 1, true), BN.chest, shirt, [0, 1.33, 0], null, [1, 1, 0.62]);
  R.add(SPH(12, 6), BN.chest, shirt, [0, 1.46, 0], null, [0.19 * sh, 0.05, 0.12]);
  if (o.tie) { R.add(BOX(), BN.chest, '#f4f4f4', [0, 1.43, 0.112], [-0.2, 0, 0], [0.1, 0.05, 0.012]); R.add(BOX(), BN.chest, o.tie, [0, 1.3, 0.117], [-0.06, 0, 0], [0.045, 0.24, 0.01]); }
  // robe / long skirt, smooth-skinned to the hips and thighs
  if (robe) {
    const top = o.galabeya ? 1.0 : 1.03, bot = 0.1, hgt = top - bot, rb = o.galabeya ? 0.27 : 0.25;
    R.add(CYL(0.165 * bulk, rb, hgt, 14, 6, true), BN.hips, o.galabeya ? shirt : (o.skirt || pants), [0, (top + bot) / 2, 0], null, [1, 1, 0.8], (x, y) => {
      const t = clamp((0.95 - y) / 0.85, 0, 1) * 0.8, wl = clamp(0.5 + x / 0.22, 0, 1);
      return [BN.hips, 1 - t, BN.thL, t * wl, BN.thR, t * (1 - wl)];
    });
  }
  // arms
  for (const s of [1, -1]) {
    const x = s * 0.19 * sh, ua = s > 0 ? BN.uaL : BN.uaR;
    R.add(SPH(10, 7), ua, sleeve, [x, 1.432, 0], null, [0.058, 0.058, 0.06]);
    R.add(CAPS(0.052 * bulk, 0.2), ua, sleeve, [x, 1.3, 0]);
    R.add(CAPS(0.044, 0.17), ua + 1, longSleeve ? sleeve : skin, [x, 1.035, 0]);
    R.add(SPH(8, 6), ua + 2, skin, [x, 0.865, 0.005], null, [0.04, 0.066, 0.03]);
    R.add(SPH(6, 4), ua + 2, skin, [x - s * 0.006, 0.89, 0.03], null, [0.016, 0.03, 0.016]);
  }
  // neck and head
  R.add(CYL(0.048, 0.054, 0.13, 10), BN.neck, skin, [0, 1.53, 0.005]);
  R.add(SPH(14, 10), BN.head, skin, [0, 1.645, 0], null, [0.098, 0.118, 0.105]);
  R.add(SPH(10, 6), BN.head, skin, [0, 1.567, 0.035], null, [0.07, 0.05, 0.062]);
  R.add(BOX(), BN.head, skinD, [0, 1.632, 0.105], [-0.22, 0, 0], [0.026, 0.046, 0.034]);
  if (!o.hijab) for (const s of [1, -1]) R.add(SPH(6, 5), BN.head, skinD, [s * 0.098, 1.64, -0.005], null, [0.014, 0.032, 0.024]);
  for (const s of [1, -1]) {
    R.add(BOX(), BN.head, '#ece6dc', [s * 0.036, 1.664, 0.101], null, [0.028, 0.014, 0.008]);
    R.add(BOX(), BN.head, '#1b130e', [s * 0.036, 1.664, 0.104], null, [0.013, 0.014, 0.006]);
    R.add(BOX(), BN.head, o.hijab ? '#2b1d14' : shade(hair, 0.9), [s * 0.036, 1.687, 0.1], [0, 0, s * -0.1], [0.038, 0.009, 0.012]);
  }
  R.add(BOX(), BN.head, mixc(skin, '#7a3b32', 0.55), [0, 1.593, 0.098], null, [0.042, 0.009, 0.01]);
  // hair, headwear
  const hs = o.hijab ? 'none' : (o.hairStyle || (o.long ? 'long' : 'short'));
  if (hs !== 'none' && hs !== 'shaved') {
    if (hs === 'bald') R.add(HAIR_RING(), BN.head, hair, [0, 1.648, -0.006], [-0.3, 0, 0], [0.104, 0.124, 0.112]);
    else R.add(HALF_TOP(), BN.head, hair, [0, 1.648, -0.008], [-0.32, 0, 0], hs === 'curly' ? [0.112, 0.135, 0.12] : [0.104, 0.126, 0.113]);
    if (hs === 'long') { R.add(CAPS(0.1, 0.14), BN.head, hair, [0, 1.53, -0.068], null, [1, 1, 0.42]); for (const s of [1, -1]) R.add(BOX(), BN.head, hair, [s * 0.094, 1.6, -0.012], null, [0.03, 0.2, 0.09]); }
    if (hs === 'gel') R.add(SPH(8, 6), BN.head, hair, [0, 1.75, 0.055], [0.4, 0, 0], [0.06, 0.03, 0.05]);
  }
  if (o.beard) R.add(BEARD(), BN.head, hair, [0, 1.645, 0.004], null, [0.104, 0.122, 0.112]);
  if (o.mustache) R.add(BOX(), BN.head, hair, [0, 1.611, 0.104], null, [0.064, 0.015, 0.016]);
  if (o.hijab) {
    R.add(HIJAB_TOP(), BN.head, o.hijab, [0, 1.648, -0.01], [-0.12, 0, 0], [0.118, 0.135, 0.125]);
    R.add(HIJAB_SIDE(), BN.head, o.hijab, [0, 1.648, -0.01], null, [0.118, 0.135, 0.125]);
    R.add(CYL(0.13, 0.2, 0.27, 14), BN.chest, o.hijab, [0, 1.435, -0.005], null, [1.12, 1, 0.8]);
  }
  if (o.cap) {
    if (o.capKind === 'baseball') { R.add(HALF_TOP(), BN.head, o.cap, [0, 1.69, -0.005], null, [0.11, 0.08, 0.116]); R.add(BOX(), BN.head, o.cap, [0, 1.695, 0.12], [0.08, 0, 0], [0.16, 0.012, 0.09]); }
    else R.add(CYL(0.104, 0.108, 0.075, 14), BN.head, o.cap, [0, 1.735, -0.008], [-0.12, 0, 0]);
  }
  if (o.glasses) {
    for (const s of [1, -1]) { R.add(BOX(), BN.head, '#101010', [s * 0.037, 1.664, 0.109], null, [0.044, 0.03, 0.01]); R.add(BOX(), BN.head, '#101010', [s * 0.1, 1.666, 0.055], null, [0.006, 0.008, 0.11]); }
    R.add(BOX(), BN.head, '#101010', [0, 1.671, 0.11], null, [0.024, 0.008, 0.008]);
  }
  // carried things
  if (o.bag) { R.add(RBOX(0.2, 0.17, 0.07, 0.025), BN.hips, o.bag, [0.21 * sh, 0.98, 0.03]); R.add(BOX(), BN.chest, shade(o.bag, 0.7), [0, 1.27, 0.107], [0, 0, 0.62], [0.025, 0.58, 0.01]); }
  if (o.phone) R.add(BOX(), BN.hdR, '#15171a', [-0.19 * sh, 0.83, 0.035], null, [0.045, 0.085, 0.009]);

  // skeleton
  const bones = BONE_DEF.map(([, x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; });
  BONE_DEF.forEach(([par], i) => { if (par >= 0) bones[par].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(R.build(), PERSON_M);
  mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.45);
  mesh.castShadow = true;
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(mesh);
  const hgt = o.height || (fem ? MR(0.93, 0.99) : MR(0.96, 1.05)); g.scale.setScalar(hgt);
  const idle = o.idle || (o.phone ? 'phone' : o.galabeya && o.mustache && Math.random() < 0.45 ? 'back' : Math.random() < 0.25 ? 'pockets' : 'stand');
  const p = { g, mesh, b: bones, legs: [bones[BN.thL], bones[BN.thR]], arms: [bones[BN.uaL], bones[BN.uaR]], wide: (bulk - 1) * 0.5 + (o.belly ? 0.05 : 0),
    ph: MR(0, 6), amp: 0, run: 0, t: MR(0, 100), seed: MR(0, 6), idle, gk: idle, gPrev: idle, gx: 1, look: 0, lookTilt: 0,
    carry: o.phone ? 'phone' : o.bag && fem ? 'bag' : idle === 'pockets' ? 'pockets' : null, robe: !!robe,
    swag: o.swag ?? MR(0.8, 1.25), Q: new Float32Array(NBONE * 3), Q2: new Float32Array(NBONE * 3), bob: 0 };
  animPerson(p, 0, {});
  return p;
}
function seat(p) { p.idle = 'sit'; p.gk = 'sit'; p.gx = 1; p.amp = 0; animPerson(p, 0, {}); }
function stand(p) { p.idle = p.carry === 'phone' ? 'phone' : 'stand'; p.gk = p.idle; p.gx = 1; animPerson(p, 0, {}); }

// ---------- procedural animation ----------
// Poses are written as per-bone Euler angles into a flat array, then blended: gesture cross-fade, idle <-> walk
// by a damped amplitude, carry overlays (phone, bag) on the arms, and a clamped head/neck look-at on top.
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
function sr(Q, b, x, y, z) { Q[b * 3] = x; Q[b * 3 + 1] = y; Q[b * 3 + 2] = z; }
function idlePose(Q, k, t, p) {
  Q.fill(0); const o = p.seed, w = 0.09 + p.wide;
  sr(Q, BN.uaL, 0.03, 0, w); sr(Q, BN.uaR, 0.03, 0, -w); sr(Q, BN.faL, -0.14, 0, 0); sr(Q, BN.faR, -0.14, 0, 0);
  Q[BN.chest * 3] = Math.sin(t * 1.6 + o) * 0.014; // breathing
  Q[BN.hips * 3 + 2] = Math.sin(t * 0.45 + o) * 0.03; Q[BN.chest * 3 + 2] = -Q[BN.hips * 3 + 2] * 0.7; // weight shift
  Q[BN.shR * 3] = 0.05 + Math.max(0, Math.sin(t * 0.45 + o)) * 0.08; Q[BN.shL * 3] = 0.05 + Math.max(0, -Math.sin(t * 0.45 + o)) * 0.08;
  Q[BN.head * 3 + 1] = Math.sin(t * 0.31 + o * 2) * 0.12; Q[BN.head * 3] = Math.sin(t * 0.23 + o) * 0.04;
  switch (k) {
    case 'phone': sr(Q, BN.uaR, -0.3, 0, -0.14); sr(Q, BN.faR, -1.5, 0, 0.32); sr(Q, BN.uaL, -0.22, 0, 0.14); sr(Q, BN.faL, -1.2, 0, -0.42);
      Q[BN.head * 3] = 0.42; Q[BN.neck * 3] = 0.15; Q[BN.head * 3 + 1] = Math.sin(t * 0.2 + o) * 0.05; break;
    case 'back': sr(Q, BN.uaL, 0.42, 0, 0.16); sr(Q, BN.faL, -0.2, 0, -1.15); sr(Q, BN.uaR, 0.42, 0, -0.16); sr(Q, BN.faR, -0.2, 0, 1.15); Q[BN.spine * 3] = 0.08; break;
    case 'pockets': sr(Q, BN.uaL, 0.14, 0, 0.16); sr(Q, BN.faL, -0.42, 0, -0.1); sr(Q, BN.uaR, 0.14, 0, -0.16); sr(Q, BN.faR, -0.42, 0, 0.1); break;
    case 'cross': sr(Q, BN.uaL, -0.55, 0, 0.2); sr(Q, BN.faL, -0.05, 0, -1.45); sr(Q, BN.uaR, -0.63, 0, -0.2); sr(Q, BN.faR, -0.05, 0, 1.38); Q[BN.chest * 3] -= 0.04; break;
    case 'talk': { // the Egyptian "استنى" hand: fingers bunched, hand bobbing; the other hand argues along
      sr(Q, BN.uaR, -0.5, 0, -0.16); sr(Q, BN.faR, -1.45 + Math.sin(t * 9) * 0.14, 0, 0.2);
      sr(Q, BN.uaL, -0.25 + Math.sin(t * 1.7 + o) * 0.25, 0, 0.22 + Math.sin(t * 1.1) * 0.1); sr(Q, BN.faL, -0.9 - Math.sin(t * 2.3) * 0.3, 0, -0.2);
      Q[BN.head * 3] = Math.sin(t * 3.1) * 0.06; Q[BN.head * 3 + 2] = Math.sin(t * 1.3) * 0.06; break; }
    case 'wave': { // a hello wave: right arm up, forearm swinging from the elbow
      sr(Q, BN.uaR, -2.55, 0, -0.32); sr(Q, BN.faR, -0.35, 0, Math.sin(t * 11) * 0.55); Q[BN.head * 3 + 2] = -0.08; Q[BN.chest * 3 + 2] = 0.04; break; }
    case 'angry': sr(Q, BN.uaL, -2.4 + Math.sin(t * 8) * 0.25, 0, 0.35); sr(Q, BN.faL, -0.6, 0, 0); sr(Q, BN.uaR, -2.2 + Math.sin(t * 8 + 1.3) * 0.25, 0, -0.35); sr(Q, BN.faR, -0.7, 0, 0);
      Q[BN.spine * 3] = 0.12; Q[BN.head * 3] = -0.18; break;
    case 'sit': sr(Q, BN.thL, -1.48, 0, 0.07); sr(Q, BN.shL, 1.42, 0, 0); sr(Q, BN.thR, -1.48, 0, -0.07); sr(Q, BN.shR, 1.42, 0, 0); Q[BN.ftL * 3] = Q[BN.ftR * 3] = 0.05;
      sr(Q, BN.uaL, -0.95, 0, -0.04); sr(Q, BN.faL, -0.55, 0, 0); sr(Q, BN.uaR, -0.95, 0, 0.04); sr(Q, BN.faR, -0.55, 0, 0);
      Q[BN.spine * 3] = -0.1; Q[BN.hips * 3 + 2] = 0; Q[BN.chest * 3 + 2] = 0; Q[BN.head * 3 + 1] *= 0.5; break;
    case 'tea': sr(Q, BN.thL, -1.45, 0, 0.12); sr(Q, BN.shL, 1.45, 0, 0); sr(Q, BN.thR, -1.45, 0, -0.12); sr(Q, BN.shR, 1.45, 0, 0); // on an ahwa chair, one hand on the thigh, a slow sip now and then
      { const s = clamp(Math.sin(t * 0.5 + o * 3) * 6 - 4.6, 0, 1), a = Math.sin(t * 0.7 + o) * 0.05; sr(Q, BN.uaL, -0.45, 0, 0.1); sr(Q, BN.faL, -0.85, 0, -0.2); sr(Q, BN.uaR, -0.55 - s * 0.35, 0, -0.06); sr(Q, BN.faR, -0.75 - s * 1.35, 0, 0.12 + s * 0.35);
        Q[BN.spine * 3] = -0.07 + a; Q[BN.hips * 3 + 2] = 0; Q[BN.chest * 3 + 2] = 0; Q[BN.head * 3] -= s * 0.12; } break;
    case 'cheer': sr(Q, BN.thL, -1.45, 0, 0.12); sr(Q, BN.shL, 1.45, 0, 0); sr(Q, BN.thR, -1.45, 0, -0.12); sr(Q, BN.shR, 1.45, 0, 0);
      sr(Q, BN.uaL, -2.5 + Math.sin(t * 9 + o) * 0.2, 0, 0.35); sr(Q, BN.faL, -0.4, 0, 0); sr(Q, BN.uaR, -2.5 + Math.sin(t * 9 + o + 1) * 0.2, 0, -0.35); sr(Q, BN.faR, -0.4, 0, 0); Q[BN.head * 3] = -0.2; Q[BN.hips * 3 + 2] = Q[BN.chest * 3 + 2] = 0; break;
    case 'dance': { // two-step on the beat, arms up on the good bits
      const b = t * 6.6, s = Math.sin(b / 2), c = Math.abs(Math.sin(b / 2)), up = clamp(Math.sin(t * 0.4 + o * 5) * 3, 0, 1); p.dance = c;
      Q[BN.hips * 3 + 1] = s * 0.2; Q[BN.hips * 3 + 2] = s * 0.09; Q[BN.spine * 3 + 1] = -s * 0.24; Q[BN.chest * 3 + 2] = -s * 0.1; Q[BN.head * 3] = 0.06 + Math.sin(b) * 0.09;
      for (const [L, k] of [[1, 1], [0, -1]]) { const l = clamp(k * s, 0, 1), th = L ? BN.thL : BN.thR, sh = L ? BN.shL : BN.shR, ua = L ? BN.uaL : BN.uaR, fa = L ? BN.faL : BN.faR;
        sr(Q, th, -0.1 - l * 0.32, 0, k * 0.1); sr(Q, sh, 0.16 + l * 0.6, 0, 0); sr(Q, ua, lerp(-0.5 + k * s * 0.3, -2.35 + s * 0.2, up), 0, k * lerp(0.28, 0.42, up)); sr(Q, fa, lerp(-1.3 - c * 0.25, -0.7 + k * s * 0.35, up), 0, -k * 0.25); } break; }
    case 'dj': { const b = t * 6.6, h = clamp(Math.sin(t * 0.33) * 5 - 3, 0, 1); Q[BN.spine * 3] = 0.2; Q[BN.head * 3] = 0.2 + Math.sin(b) * 0.1; Q[BN.hips * 3 + 2] = Math.sin(b / 2) * 0.05;
      sr(Q, BN.uaL, -0.75, 0, 0.12); sr(Q, BN.faL, -0.75 + Math.sin(t * 3) * 0.08, 0, -0.1); sr(Q, BN.uaR, lerp(-0.7, -2.7, h), 0, -0.14); sr(Q, BN.faR, lerp(-0.8, -0.3 + Math.sin(b) * 0.25, h), 0, 0.1); break; }
    case 'down': sr(Q, BN.uaL, -0.3, 0, 1.25); sr(Q, BN.faL, -0.5, 0, 0); sr(Q, BN.uaR, -0.15, 0, -1.1); sr(Q, BN.faR, -0.8, 0, 0);
      sr(Q, BN.thL, -0.55, 0, 0.12); sr(Q, BN.shL, 1.0, 0, 0); sr(Q, BN.thR, 0.05, 0, -0.12); Q[BN.shR * 3] = 0.1; Q[BN.head * 3] = -0.25; Q[BN.head * 3 + 1] = 0.5; break;
    case 'air': sr(Q, BN.thL, -0.75, 0, 0.05); sr(Q, BN.shL, 1.25, 0, 0); sr(Q, BN.thR, -0.25, 0, -0.05); sr(Q, BN.shR, 0.85, 0, 0); sr(Q, BN.uaL, -0.7, 0, 0.45); sr(Q, BN.uaR, -0.5, 0, -0.45); break;
  }
}
function walkPose(Q, ph, run, p) {
  Q.fill(0);
  const A = lerp(0.42, 0.78, run), Aa = lerp(0.32, 0.85, run) * p.swag, robe = p.robe ? 0.8 : 1, s = Math.sin(ph), c = Math.cos(ph);
  for (const [side, th] of [[0, BN.thL], [Math.PI, BN.thR]]) {
    const sn = Math.sin(ph + side), cs = Math.cos(ph + side);
    Q[th * 3] = -sn * A * robe - run * 0.18;                                          // thigh: forward when sn > 0
    Q[th * 3 + 3] = 0.08 + Math.pow(Math.max(0, cs), 1.4) * lerp(0.95, 1.95, run) + Math.max(0, -sn) * 0.12; // knee flexes in swing
    Q[th * 3 + 6] = -0.25 * Math.max(0, cs) + 0.18 * Math.max(0, -sn) * (1 - Math.max(0, cs));     // toe up in swing, heel off at push
  }
  sr(Q, BN.uaL, s * Aa, 0, 0.09 + p.wide + run * 0.05); sr(Q, BN.uaR, -s * Aa, 0, -(0.09 + p.wide + run * 0.05));
  Q[BN.faL * 3] = -(lerp(0.22, 1.45, run) + 0.35 * Math.max(0, -s)); Q[BN.faR * 3] = -(lerp(0.22, 1.45, run) + 0.35 * Math.max(0, s));
  Q[BN.hips * 3 + 1] = -s * 0.14 * p.swag * (1 - run * 0.3); Q[BN.chest * 3 + 1] = s * 0.2 * p.swag; // pelvis turns with the leg, shoulders counter-rotate
  Q[BN.hips * 3 + 2] = s * 0.045 * p.swag; Q[BN.chest * 3 + 2] = -s * 0.035; Q[BN.head * 3 + 2] = -s * 0.02;
  Q[BN.spine * 3] = 0.04 + run * 0.22; Q[BN.head * 3] = 0.03 * Math.sin(ph * 2) - run * 0.16; Q[BN.head * 3 + 1] = -s * 0.06;
  p.bob = (Math.abs(c) - 0.55) * lerp(0.035, 0.09, run);
}
function animPerson(p, dt, s) {
  p.t += dt; const sp = s.speed || 0, inst = dt === 0;
  p.amp = inst ? (sp > 0.05 ? 1 : 0) : damp(p.amp, sp > 0.05 ? 1 : 0, 7, dt);
  p.run = inst ? (sp > 4.2 ? 1 : 0) : damp(p.run, sp > 4.2 ? 1 : 0, 5, dt);
  if (sp > 0.05) p.ph += sp / clamp(0.42 + sp * 0.27, 0.6, 2.1) * Math.PI * dt;
  const k = s.pose || p.idle, Q = p.Q, Q2 = p.Q2;
  if (!p.Qb) { p.Qb = new Float32Array(Q.length); p.Qs = new Float32Array(Q.length); p.gx = 1; }
  if (k !== p.gk) { p.Qs.set(p.Qb); p.gk = k; p.gx = p.qbOk ? 0 : 1; } // fade from the pose the body is in now, even mid-fade
  p.gx = inst ? 1 : Math.min(1, p.gx + dt * 4);
  idlePose(Q, p.gk, p.t, p);
  if (p.gx < 1) { const w = p.gx * p.gx * (3 - 2 * p.gx), S = p.Qs; for (let i = 0; i < Q.length; i++) Q[i] = S[i] + (Q[i] - S[i]) * w; }
  p.Qb.set(Q); p.qbOk = true;
  let bob = k === 'dance' ? -0.035 * (1 - (p.dance || 0)) : 0;
  if (p.amp > 0.01 && k !== 'sit' && k !== 'tea' && k !== 'down') {
    walkPose(Q2, p.ph, p.run, p); const a = p.amp;
    for (let i = 0; i < Q.length; i++) Q[i] += (Q2[i] - Q[i]) * a;
    bob = p.bob * a;
    if (p.carry && p.run < 0.5 && k !== 'angry' && k !== 'air') { // arms keep doing their thing while walking
      idlePose(Q2, p.carry, p.t, p);
      for (const b of [BN.uaL, BN.faL, BN.uaR, BN.faR]) for (let j = 0; j < 3; j++) Q[b * 3 + j] += (Q2[b * 3 + j] - Q[b * 3 + j]) * a * (p.carry === 'bag' && b >= BN.uaR ? 0 : 1);
      if (p.carry === 'phone') { Q[BN.head * 3] = lerp(Q[BN.head * 3], 0.38, a); Q[BN.uaR * 3] += Math.sin(p.ph) * 0.05; }
    }
  }
  // look-at: head turns most, neck and chest follow a little; clamped so nobody turns like an owl
  p.look = inst ? (s.look || 0) : damp(p.look, s.look || 0, 5, dt);
  Q[BN.head * 3 + 1] += p.look * 0.55; Q[BN.neck * 3 + 1] += p.look * 0.3; Q[BN.chest * 3 + 1] += p.look * 0.15;
  const b = p.b;
  for (let i = 1; i < NBONE; i++) b[i].rotation.set(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]);
  b[BN.hips].position.y = (p.hy || 0.93) + bob;
  if (p.face) faceAnim(p, dt, k);
}
// relative yaw from a character to a point, clamped to what a neck can do (0 when it is behind them)
function lookYaw(yaw, fx, fz, tx, tz, maxD = 9) {
  const dx = tx - fx, dz = tz - fz, d = Math.hypot(dx, dz); if (d > maxD || d < 0.3) return 0;
  const a = angDiff(yaw, Math.atan2(dx, dz)); return Math.abs(a) > 2.0 ? 0 : clamp(a, -1.1, 1.1);
}

function masrLook() {
  const r = Math.random();
  if (r < 0.28) return { galabeya: true, shirt: mpick(['#8a7a65', '#5d6d7e', '#e6e2d3', '#7b8f6a', '#3e4a5c', '#a39272', '#6b5b4b']), cap: Math.random() < .4 ? '#e9e4d8' : null,
    hair: mpick(['#1d1510', '#2a211b', '#8f8a84']), hairStyle: mpick(['short', 'bald', 'bald']), mustache: Math.random() < .7, beard: Math.random() < .15, belly: Math.random() < .45, pants: '#3a3a3a', shoes: mpick(['#3b2b1f', '#222']) };
  if (r < 0.62) { const c = mpick(['#2b2b33', '#4a3b5c', '#3d4b3a', '#5a3a2e', '#1f2f4a', '#6b5a4a', '#111']);
    return { hijab: mpick(['#1a1a1a', '#7b2d3b', '#2b4c7e', '#d4a5a5', '#4a6b4a', '#c79a3b', '#6a4c93', '#e9d8c4']), shirt: c, skirt: Math.random() < .5 ? c : mpick(['#2b2b33', '#1f2f4a', '#3a3030']),
      dress: true, bag: Math.random() < .5 ? mpick(['#5a3a2a', '#222', '#6b2b2b']) : null, shoes: '#1d1b1a', belly: Math.random() < .25, phone: Math.random() < .12 }; }
  return { shirt: mpick(['#c0392b', '#2c3e50', '#7f8c8d', '#d35400', '#16a085', '#f1f1f1', '#34495e', '#8e6e53', '#3d5a80']), pants: mpick(['#33415c', '#2d2d2d', '#4b3b2a', '#556b2f', '#1f2a44']),
    hair: '#1a120c', hairStyle: mpick(['short', 'short', 'gel', 'curly']), mustache: Math.random() < .35, beard: Math.random() < .2, longSleeve: Math.random() < .5, belly: Math.random() < .22, print: mpick([null, null, 'stripe', 'foot', 'plaid']),
    shoes: mpick(['#262422', '#3b2b1f', '#e8e6e0']), phone: Math.random() < .2 };
}
function egyptLook() {
  const r = Math.random(), pastel = ['#f5f5f5', '#ffd1dc', '#b5e3d8', '#f2e8cf', '#cfe0f5', '#e8e0f5', '#ffffff', '#1c1c1c'];
  if (r < 0.25) return { hijab: mpick(['#efe6da', '#c9b8a6', '#9fb7c9', '#e8c4c4']), shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#2a2a2a', '#9fb7c9']), longSleeve: true, glasses: Math.random() < .7,
    bag: '#c8a27a', skin: mpick(SKIN.slice(2)), shoes: '#efe9e0', phone: Math.random() < .5 };
  if (r < 0.55) return { hair: mpick(['#3b2414', '#6b4423', '#b08850']), long: true, shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#ffffff', '#2a2a2a']), glasses: Math.random() < .8,
    bag: mpick(['#c8a27a', '#1a1a1a', '#f0e0d0']), skin: mpick(SKIN.slice(2)), shoes: '#f4f4f4', phone: Math.random() < .6 };
  return { hair: mpick(['#1a120c', '#3b2414']), hairStyle: mpick(['gel', 'short', 'curly']), beard: Math.random() < .35, shirt: mpick(pastel), pants: mpick(['#e8e3d3', '#d8cdb8', '#26324a']), longSleeve: Math.random() < .35, top: undefined,
    shorts: Math.random() < .35, glasses: Math.random() < .6, cap: Math.random() < .3 ? '#ffffff' : null, capKind: 'baseball', shoes: '#f4f4f4', skin: mpick(SKIN.slice(1)), phone: Math.random() < .5, swag: MR(1.1, 1.35) };
}

// ======================================================================================================
// VEHICLES (local forward = +z, left = +x)
// Bodies are side silhouettes extruded across the car with rounded (bevelled, smooth-shaded) edges and real
// wheel arches; the glass house is a second, narrower extrusion. The body hangs on a spring-damper so it rolls
// in corners, squats when accelerating and dives when braking, and the front wheels steer.
// ======================================================================================================
function sideGeo(pts, yb, arches, width, bevel) {
  const k = 'side' + JSON.stringify([pts, yb, arches, width, bevel, LQ]);
  return cg(k, () => {
    const s = new THREE.Shape(), z0 = pts[0][0], z1 = pts[pts.length - 1][0];
    s.moveTo(z0, yb); for (const [z, y] of pts) s.lineTo(z, y); s.lineTo(z1, yb);
    for (const [cz, cy, r] of arches) { s.lineTo(cz + r, yb); s.absarc(cz, cy, r, 0, Math.PI, false); s.lineTo(cz - r, yb); }
    s.lineTo(z0, yb);
    const d = width - 2 * bevel, g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: LQ ? 3 : 1, curveSegments: LQ ? 14 : 5 });
    g.rotateY(-Math.PI / 2); g.translate(d / 2, 0, 0); return smoothNormals(g, 42);
  });
}
function wheelSet(root, list, r, tw, rim = '#b9bdc2') {
  const spin = [], steer = [];
  for (const [x, z, front] of list) {
    const w = new THREE.Group(); w.userData.r = r;
    put(w, CYL(r, r, tw, LQ ? 18 : 8), 'matte', '#1a1a1a', 0, 0, 0, { rz: Math.PI / 2, shadow: false });
    if (LQ) put(w, CYL(r * 0.84, r * 0.84, tw + 0.006, 18), 'matte', '#262626', 0, 0, 0, { rz: Math.PI / 2, shadow: false });
    put(w, CYL(r * 0.6, r * 0.6, tw + 0.014, LQ ? 10 : 6), 'matte', rim, 0, 0, 0, { rz: Math.PI / 2, shadow: false });
    if (LQ) put(w, CYL(r * 0.2, r * 0.2, tw + 0.03, 8), 'matte', shade(rim, 0.55), 0, 0, 0, { rz: Math.PI / 2, shadow: false });
    if (front) { const pv = new THREE.Group(); pv.position.set(x, r, z); pv.add(w); root.add(pv); steer.push(pv); }
    else { w.position.set(x, r, z); root.add(w); }
    spin.push(w);
  }
  return { spin, steer };
}
// A full car from a spec. Returns wheels, steering pivots and the driver's seat.
function carBody(shell, root, S, paint, o = {}) {
  const W = S.W, c = S.cab, ar = S.r + 0.07, fz = Math.max(...S.lower.map(p => p[0])), rz = Math.min(...S.lower.map(p => p[0]));
  const arches = S.axles.map(z => [z, S.r, ar]).sort((a, b) => b[0] - a[0]);
  put(shell, sideGeo(S.lower, S.yb, arches, W, S.bevel || 0.08), 'paint', paint, 0, 0, 0);
  for (const z of S.axles) box(shell, 'matte', '#0d0d0d', W - 0.1, ar + 0.04, ar * 2, 0, S.r + ar / 2 - 0.02, z, { shadow: false }); // wheel wells
  // glass house: glass extrusion, painted roof skin and pillars
  const ghW = W - (S.ghIn || 0.2), gh = [[c.rz0, c.yb], [c.rz1, c.yt], [c.fz1, c.yt], [c.fz0, c.yb]];
  const ghShape = cg('gh' + JSON.stringify([gh, ghW, LQ]), () => { const s = new THREE.Shape(); s.moveTo(gh[0][0], gh[0][1]); for (const p of gh.slice(1)) s.lineTo(p[0], p[1]); s.lineTo(gh[0][0], gh[0][1]);
    const d = ghW - 0.06, g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: LQ ? 2 : 1 }); g.rotateY(-Math.PI / 2); g.translate(d / 2, 0, 0); return smoothNormals(g, 40); });
  put(shell, ghShape, S.vanUpper ? 'paint' : (o.tint ? 'tint' : 'glass'), S.vanUpper ? paint : '#0c1418', 0, 0, 0);
  const roofC = o.roof || paint, pil = o.pillar || roofC, f = 0.14;
  if (!S.vanUpper) {
    const roof = [[c.rz1 + (c.rz0 - c.rz1) * f, c.yt - (c.yt - c.yb) * f], [c.rz1, c.yt + 0.018], [c.fz1, c.yt + 0.018], [c.fz1 + (c.fz0 - c.fz1) * f * 0.8, c.yt - (c.yt - c.yb) * f * 0.8]];
    const rg = cg('roof' + JSON.stringify([roof, ghW, LQ]), () => { const s = new THREE.Shape(); s.moveTo(roof[0][0], roof[0][1]); for (const p of roof.slice(1)) s.lineTo(p[0], p[1]); s.lineTo(roof[0][0], roof[0][1]);
      const d = ghW + 0.02 - 0.08, g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: LQ ? 3 : 1 }); g.rotateY(-Math.PI / 2); g.translate(d / 2, 0, 0); return smoothNormals(g, 45); });
    put(shell, rg, 'paint', roofC, 0, 0, 0);
    for (const sx of [1, -1]) {
      const x = sx * (ghW / 2 + 0.004);
      strut(shell, 'paint', pil, x, c.fz0, c.yb, c.fz1, c.yt, 0.03, 0.07);                         // A pillar
      strut(shell, 'paint', pil, x, c.rz0, c.yb, c.rz1, c.yt, 0.03, S.cPillar || 0.12);              // C pillar
      if (c.bz !== undefined) box(shell, 'matte', o.bPillar || '#151515', 0.03, c.yt - c.yb, 0.09, x, (c.yt + c.yb) / 2, c.bz);
      box(shell, o.chromeTrim ? 'chrome' : 'matte', o.chromeTrim ? '#d8dadc' : '#151515', 0.025, 0.028, c.fz0 - c.rz0, x, c.yb + 0.01, (c.fz0 + c.rz0) / 2); // belt moulding
    }
  }
  // doors, handles, mirrors, side moulding
  const belt = c.yb - 0.02;
  for (const sx of [1, -1]) {
    const x = sx * (W / 2 + 0.002);
    for (const dz of S.doors || []) box(shell, 'matte', '#0b0b0b', 0.006, belt - S.yb - 0.16, 0.007, x, (belt + S.yb) / 2 + 0.06, dz, { shadow: false });
    for (const hz of S.handles || []) box(shell, o.chromeTrim ? 'chrome' : 'matte', o.chromeTrim ? '#d0d2d4' : shade(paint, 0.75), 0.014, 0.028, 0.13, x + sx * 0.006, belt - 0.08, hz, { shadow: false });
    const mz = c.fz0 - 0.12;
    put(shell, RBOX(0.15, 0.1, 0.07, 0.025), 'paint', paint, sx * (W / 2 + 0.07), belt + 0.08, mz);
    put(shell, RBOX(0.012, 0.075, 0.055, 0.004), 'glass', '#0c1418', sx * (W / 2 + 0.07), belt + 0.08, mz - 0.036, { ry: Math.PI / 2, shadow: false });
    const a0 = Math.min(...S.axles) + ar + 0.05, a1 = Math.max(...S.axles) - ar - 0.05;
    box(shell, 'matte', o.moulding || '#161616', 0.014, 0.05, a1 - a0, sx * (W / 2 + 0.006), S.mouldY || 0.62, (a0 + a1) / 2, { shadow: false });
  }
  // front: bumper, grille, lamps, plate
  const bmC = o.chromeBumper ? 'chrome' : 'matte', bmCol = o.chromeBumper ? '#d3d5d8' : (o.bumper || '#1d1d1d'), by = S.bumperY || 0.44;
  put(shell, RBOX(W + 0.02, 0.17, 0.2, 0.06), bmC, bmCol, 0, by, fz + 0.04);
  put(shell, RBOX(W + 0.02, 0.17, 0.2, 0.06), bmC, bmCol, 0, by, rz - 0.04);
  const gy = S.grilleY || by + 0.22;
  put(shell, RBOX(W * (o.bigGrille ? 0.62 : 0.42), o.bigGrille ? 0.3 : 0.13, 0.06, 0.02), o.bigGrille ? 'chrome' : 'matte', o.bigGrille ? '#c6c8cb' : '#141414', 0, gy, fz - 0.005);
  if (o.bigGrille) for (let i = 0; i < 4; i++) box(shell, 'matte', '#101010', W * 0.56, 0.025, 0.02, 0, gy - 0.1 + i * 0.065, fz + 0.025, { shadow: false });
  for (const sx of [1, -1]) {
    const hx = sx * (W / 2 - 0.27);
    if (o.roundLights) { put(shell, CYL(0.09, 0.09, 0.05, 14), lightM, '#fff6c8', hx, gy, fz + 0.005, { rx: Math.PI / 2, shadow: false }); put(shell, CYL(0.105, 0.105, 0.04, 14), 'chrome', '#d0d0d0', hx, gy, fz - 0.005, { rx: Math.PI / 2, shadow: false }); }
    else put(shell, RBOX(0.34, 0.12, 0.06, 0.03), lightM, '#fff6c8', hx, gy + 0.02, fz - 0.005, { shadow: false });
    put(shell, RBOX(o.roundLights ? 0.18 : 0.3, 0.13, 0.05, 0.025), tailM, '#b01010', sx * (W / 2 - 0.22), S.tailY || by + 0.3, rz + 0.005, { shadow: false });
    put(shell, RBOX(0.1, 0.045, 0.03, 0.01), 'matte', '#e8902a', sx * (W / 2 - 0.08), by + 0.14, fz + 0.005, { shadow: false }); // indicators
  }
  for (const [pz, dir] of [[fz + 0.145, 1], [rz - 0.145, -1]]) {
    box(shell, 'matte', '#f2f2f2', 0.38, 0.12, 0.012, 0, by, pz, { shadow: false });
    box(shell, 'matte', o.plate || '#3f86d6', 0.38, 0.035, 0.014, 0, by + 0.045, pz + dir * 0.001, { shadow: false });
  }
  // interior: seats, dash, steering wheel (seen through the glass)
  const D = S.driver;
  if (D && !S.vanUpper) {
    for (const sx of [1, -1]) put(shell, RBOX(0.48, 0.58, 0.13, 0.05), 'matte', o.seat || '#2a2622', sx * Math.abs(D[0]), D[1] + 0.38, D[2] - 0.3, { rx: -0.18, shadow: false });
    put(shell, RBOX(W - 0.42, 0.5, 0.14, 0.05), 'matte', o.seat || '#2a2622', 0, D[1] + 0.35, D[2] - 1.15, { rx: -0.15, shadow: false });
    box(shell, 'matte', '#1b1b1b', W - 0.3, 0.16, 0.4, 0, c.yb - 0.02, c.fz0 - 0.32, { shadow: false });
  }
  if (D) put(shell, cg('swheel', () => new THREE.TorusGeometry(0.17, 0.022, 6, 18)), 'matte', '#141414', D[0], D[1] + 0.46, D[2] + 0.43, { rx: -0.5, shadow: false });
  const wh = wheelSet(root, [[W / 2 - S.tw / 2 - 0.02, S.axles[0], true], [-(W / 2 - S.tw / 2 - 0.02), S.axles[0], true], [W / 2 - S.tw / 2 - 0.02, S.axles[1], false], [-(W / 2 - S.tw / 2 - 0.02), S.axles[1], false]], S.r, S.tw, o.rim);
  return { wheels: wh.spin, steer: wh.steer, rider: D };
}
const SPECS = {
  sedan: { W: 1.76, yb: 0.3, r: 0.33, tw: 0.22, axles: [1.32, -1.32], bevel: 0.08,
    lower: [[-2.14, 0.36], [-2.18, 0.62], [-2.14, 0.86], [-2.02, 0.97], [-1.2, 1.0], [1.05, 0.96], [1.92, 0.86], [2.12, 0.74], [2.16, 0.5], [2.12, 0.36]],
    cab: { yb: 0.96, rz0: -1.26, rz1: -0.62, fz1: 0.42, fz0: 1.12, yt: 1.42, bz: -0.08 }, doors: [-0.95, -0.08, 0.95], handles: [-0.25, 0.75], driver: [0.38, 0.47, -0.25] },
  old: { W: 1.62, yb: 0.3, r: 0.31, tw: 0.2, axles: [1.24, -1.22], bevel: 0.05,
    lower: [[-2.02, 0.34], [-2.06, 0.82], [-1.98, 0.94], [-1.22, 0.96], [1.0, 0.94], [1.98, 0.9], [2.08, 0.82], [2.08, 0.36]],
    cab: { yb: 0.93, rz0: -1.28, rz1: -0.88, fz1: 0.45, fz0: 0.98, yt: 1.42, bz: -0.2 }, doors: [-1.0, -0.2, 0.85], handles: [-0.36, 0.68], driver: [0.34, 0.46, -0.3], cPillar: 0.16, mouldY: 0.58 },
  suv: { W: 2.0, yb: 0.46, r: 0.46, tw: 0.3, axles: [1.55, -1.55], bevel: 0.1, bumperY: 0.62, grilleY: 1.0, tailY: 1.3,
    lower: [[-2.36, 0.52], [-2.4, 0.95], [-2.36, 1.26], [1.35, 1.24], [2.22, 1.16], [2.38, 1.02], [2.4, 0.56]],
    cab: { yb: 1.22, rz0: -2.32, rz1: -2.18, fz1: 0.7, fz0: 1.45, yt: 2.02, bz: -0.35 }, doors: [-1.25, -0.35, 0.65], handles: [-0.5, 0.45], driver: [0.42, 0.86, -0.25], cPillar: 0.22, mouldY: 0.8 },
  van: { W: 2.0, yb: 0.36, r: 0.37, tw: 0.24, axles: [1.65, -1.62], bevel: 0.08, vanUpper: true, ghIn: 0.04, bumperY: 0.48, grilleY: 0.82, tailY: 0.95,
    lower: [[-2.48, 0.4], [-2.5, 1.22], [2.36, 1.22], [2.48, 1.05], [2.52, 0.45]],
    cab: { yb: 1.18, rz0: -2.49, rz1: -2.47, fz1: 1.85, fz0: 2.36, yt: 2.15 }, doors: [1.0, 1.85], handles: [1.75], driver: [0.45, 0.85, 1.45], mouldY: 0.75 },
};
function vanDetails(shell, S, paint, stripe) {
  const W = S.W, c = S.cab;
  strut(shell, 'glass', '#0c1418', 0, c.fz0 - 0.02, c.yb + 0.08, c.fz1 + 0.03, c.yt - 0.08, W - 0.3, 0.02, 0.012); // windscreen
  box(shell, 'glass', '#0c1418', W - 0.5, 0.5, 0.02, 0, 1.72, -2.505, { shadow: false });
  for (const sx of [1, -1]) {
    const x = sx * (W / 2 - 0.015);
    box(shell, 'glass', '#0c1418', 0.02, 0.5, 3.75, x, 1.72, -0.32, { shadow: false });
    for (const z of [-2.18, -1.3, -0.4, 0.5, 1.4]) box(shell, 'paint', paint, 0.03, 0.56, 0.1, x + sx * 0.006, 1.72, z);
    box(shell, 'paint', stripe, 0.012, 0.13, 4.6, sx * (W / 2 + 0.004), 1.08, 0, { shadow: false });
    box(shell, 'matte', '#0b0b0b', 0.006, 0.84, 0.007, sx * (W / 2 + 0.002), 1.42, -0.45, { shadow: false }); // sliding door
  }
  for (const x of [-0.8, 0.8]) box(shell, 'matte', '#3a3a3a', 0.05, 0.06, 3.2, x, 2.24, -0.6);
  for (const z of [-2.0, -1.0, 0.0, 0.8]) box(shell, 'matte', '#3a3a3a', 1.66, 0.04, 0.05, 0, 2.27, z);
  put(shell, RBOX(0.8, 0.35, 0.7, 0.06), 'matte', mpick(['#4a5a7a', '#7a4a3a', '#3a5a3a']), 0.3, 2.45, -1.4);
  put(shell, RBOX(0.6, 0.25, 0.5, 0.05), 'matte', '#c8b89a', -0.35, 2.4, -0.4);
  put(shell, cg('swheel', () => new THREE.TorusGeometry(0.17, 0.022, 6, 18)), 'matte', '#141414', S.driver[0], S.driver[1] + 0.46, S.driver[2] + 0.43, { rx: -0.9, shadow: false });
  for (const sx of [1, -1]) put(shell, RBOX(0.46, 0.56, 0.12, 0.05), 'matte', '#3a3430', sx * 0.45, S.driver[1] + 0.38, S.driver[2] - 0.3, { rx: -0.15, shadow: false });
}
function rider(shell, x, y, z, w = 0.4) { put(shell, RBOX(w, 0.1, 0.36, 0.04), 'matte', '#2a2622', x, y - 0.02, z - 0.05, { shadow: false }); }

const VDEF = {
  toktok: { name: { ar: 'توك توك', en: 'Toktok' }, max: 15, acc: 8, turn: 2.7, w: 1.4, len: 2.7, cam: 6.5, horn: 'tune', cruise: 8, eg: -0.5, roll: 1.8, pivot: 0.6,
    build(sh, root, o) { const c = o.color || mpick(['#b3202a', '#1f4fa3', '#7d1e6e', '#1a7a4c', '#d98a1e', '#c2185b']);
      box(sh, 'matte', '#202020', 1.1, 0.16, 2.4, 0, 0.42, 0);
      put(sh, RBOX(1.36, 0.55, 1.45, 0.1), 'paint', c, 0, 0.8, -0.42);
      put(sh, RBOX(1.36, 1.0, 0.1, 0.04), 'paint', c, 0, 1.33, -1.1);
      for (const sx of [1, -1]) put(sh, RBOX(0.06, 0.42, 0.7, 0.03), 'paint', c, sx * 0.65, 1.25, -0.72);
      put(sh, RBOX(0.74, 0.78, 0.62, 0.2), 'paint', c, 0, 0.86, 0.92);
      put(sh, RBOX(1.38, 0.1, 1.5, 0.04), 'paint', '#ffd400', 0, 0.62, -0.42);
      put(sh, cg('tkroof', () => smoothNormals(new THREE.CylinderGeometry(0.76, 0.76, 2.35, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 50)), 'matte', '#151515', 0, 1.86, -0.1, { s: [1, 0.33, 1] });
      for (const [x, z] of [[-0.66, 1.08], [0.66, 1.08], [-0.66, -1.15], [0.66, -1.15]]) put(sh, CYL(0.025, 0.025, 1.14, 6), 'chrome', '#cfcfcf', x, 1.3, z);
      put(sh, RBOX(1.0, 0.55, 0.04, 0.03), 'glass', '#0c1418', 0, 1.42, 1.12, { rx: 0.12, shadow: false });
      for (let i = 0; i < 11; i++) box(sh, 'matte', ['#ffd400', '#00c853', '#ff1744', '#2979ff'][i % 4], 0.1, 0.09, 0.02, -0.65 + i * 0.13, 1.83, 1.16, { shadow: false });
      for (const sx of [1, -1]) { put(sh, CYL(0.012, 0.012, 0.3, 4), 'chrome', '#ddd', sx * 0.42, 1.28, 1.08, { rz: sx * 0.9 }); put(sh, RBOX(0.12, 0.08, 0.03, 0.02), 'chrome', '#e5e5e5', sx * 0.55, 1.38, 1.08); }
      put(sh, RBOX(1.24, 0.16, 0.5, 0.05), 'matte', '#3d2b2b', 0, 1.12, -0.75); put(sh, RBOX(1.24, 0.45, 0.12, 0.05), 'matte', '#3d2b2b', 0, 1.38, -1.0);
      put(sh, CYL(0.07, 0.07, 0.05, 12), lightM, '#fff6c8', 0, 1.1, 1.24, { rx: Math.PI / 2, shadow: false });
      for (const sx of [1, -1]) put(sh, RBOX(0.12, 0.1, 0.03, 0.02), tailM, '#b01010', sx * 0.55, 0.8, -1.16, { shadow: false });
      box(sh, 'matte', '#141414', 0.5, 0.06, 0.06, 0, 1.24, 0.72); // handlebar
      const wh = wheelSet(root, [[0, 1.0, true], [-0.62, -0.85], [0.62, -0.85]], 0.28, 0.15, '#9aa0a6');
      return { wheels: wh.spin, steer: wh.steer, rider: [0, 0.92, 0.42], paint: c }; } },
  microbus: { name: { ar: 'ميكروباص', en: 'Microbus' }, max: 22, acc: 6, turn: 1.5, w: 2.0, len: 5.0, cam: 10, horn: 'long', cruise: 13, eg: -0.4, roll: 1.7, pivot: 0.9,
    build(sh, root, o) { const S = SPECS.van, paint = '#eeeee8', r = carBody(sh, root, S, paint, { bumper: '#9a9a96', plate: '#3f86d6' }); vanDetails(sh, S, paint, o.stripe || '#1e5aa8'); return r; } },
  taxi: { name: { ar: 'تاكسي أبيض وإسود', en: 'Black & white taxi' }, max: 27, acc: 9, turn: 1.9, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 12, eg: -0.2, roll: 1.2, pivot: 0.55,
    build(sh, root) { const S = SPECS.old, r = carBody(sh, root, S, '#121212', { roof: '#f2f2f2', pillar: '#121212', chromeBumper: true, roundLights: true, chromeTrim: true, plate: '#e8892b', moulding: '#f2f2f2' });
      for (const sx of [1, -1]) box(sh, 'paint', '#f2f2f2', 0.01, 0.3, 2.1, sx * (S.W / 2 + 0.003), 0.72, -0.08, { shadow: false });
      put(sh, RBOX(0.56, 0.16, 0.24, 0.04), 'matte', '#f4f4f4', 0, 1.53, -0.25); box(sh, 'matte', '#111', 0.4, 0.05, 0.25, 0, 1.53, -0.25, { shadow: false });
      return r; } },
  sedan: { name: { ar: 'عربية ١٢٨', en: 'Old "128" sedan' }, max: 25, acc: 8, turn: 1.9, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 11, eg: -0.15, roll: 1.2, pivot: 0.55,
    build(sh, root, o) { const c = o.color || mpick(['#c9b37a', '#6d8fa8', '#8a2c2c', '#dcdcdc', '#3f5e3a', '#b8862f', '#5b5b8f']);
      return { ...carBody(sh, root, SPECS.old, c, { chromeBumper: true, roundLights: true, chromeTrim: true, rim: '#c9c9c9' }), paint: c }; } },
  suv: { name: { ar: 'جيب فخم', en: 'Luxury SUV' }, max: 38, acc: 14, turn: 2.0, w: 2.0, len: 4.8, cam: 9, horn: 'car', cruise: 11, eg: 0.8, roll: 1.0, pivot: 0.8,
    build(sh, root, o) { const c = o.color || mpick(['#0d0d0d', '#f4f4f4', '#1e2a38']), S = SPECS.suv;
      const r = carBody(sh, root, S, c, { tint: true, bigGrille: true, rim: '#d4d7db', bPillar: '#0a0a0a', pillar: '#0a0a0a', chromeTrim: true });
      for (const sx of [1, -1]) { box(sh, 'chrome', '#c8cacd', 0.05, 0.05, 2.2, sx * 0.78, 2.1, -0.75); box(sh, 'matte', '#1a1a1a', 0.18, 0.05, 2.6, sx * 1.02, 0.5, 0); }
      put(sh, CYL(0.4, 0.4, 0.26, 18), 'matte', '#1a1a1a', 0, 1.15, -2.55, { rx: Math.PI / 2 }); put(sh, CYL(0.3, 0.3, 0.28, 12), 'paint', c, 0, 1.15, -2.55, { rx: Math.PI / 2 });
      r.paint = c; return r; } },
  golf: { name: { ar: 'عربية جولف', en: 'Golf cart' }, max: 11, acc: 6, turn: 2.6, w: 1.3, len: 2.5, cam: 6.5, horn: 'beep', cruise: 6, eg: 0.6, roll: 0.8, pivot: 0.5,
    build(sh, root) { put(sh, RBOX(1.22, 0.45, 2.3, 0.12), 'paint', '#f4f4f0', 0, 0.62, 0); put(sh, RBOX(1.1, 0.45, 0.55, 0.08), 'matte', '#2a2a2a', 0, 1.02, -0.3);
      put(sh, RBOX(1.1, 0.12, 0.55, 0.05), 'matte', '#e6dccb', 0, 0.9, -0.1); put(sh, RBOX(1.32, 0.07, 2.1, 0.03), 'paint', '#f4f4f0', 0, 2.05, -0.1);
      put(sh, RBOX(1.0, 0.5, 0.03, 0.02), 'glass', '#0c1418', 0, 1.55, 0.86, { rx: 0.1, shadow: false });
      for (const [x, z] of [[-0.58, 0.85], [0.58, 0.85], [-0.58, -0.95], [0.58, -0.95]]) put(sh, CYL(0.025, 0.025, 1.3, 6), 'chrome', '#ccc', x, 1.4, z);
      put(sh, cg('swheel', () => new THREE.TorusGeometry(0.17, 0.022, 6, 18)), 'matte', '#141414', -0.25, 1.3, 0.45, { rx: -0.8, shadow: false });
      put(sh, RBOX(0.2, 0.08, 0.04, 0.02), lightM, '#fff', 0.4, 0.7, 1.16, { shadow: false }); put(sh, RBOX(0.2, 0.08, 0.04, 0.02), lightM, '#fff', -0.4, 0.7, 1.16, { shadow: false });
      const wh = wheelSet(root, [[0.58, 0.85, true], [-0.58, 0.85, true], [0.58, -0.95], [-0.58, -0.95]], 0.24, 0.18, '#d9d9d9');
      return { wheels: wh.spin, steer: wh.steer, rider: [-0.25, 0.9, -0.05] }; } },
  cart: { name: { ar: 'عربية كارو', en: 'Donkey cart' }, max: 7, acc: 3, turn: 1.8, w: 1.7, len: 4.6, cam: 8, horn: 'donkey', cruise: 4, eg: -1, roll: 0.5, pivot: 0.8,
    build(sh, root) {
      box(sh, 'matte', '#8a6239', 1.6, 0.12, 2.4, 0, 0.95, -0.6); for (const s of [-1, 1]) box(sh, 'matte', '#6b4a2b', 0.08, 0.35, 2.4, s * 0.78, 1.2, -0.6);
      for (let i = 0; i < 6; i++) box(sh, 'matte', '#5a3d22', 1.56, 0.012, 0.03, 0, 1.015, -1.7 + i * 0.44, { shadow: false });
      for (const s of [-1, 1]) box(sh, 'matte', '#6b4a2b', 0.07, 0.07, 2.2, s * 0.45, 0.98, 1.4);
      for (let k = 0; k < 5; k++) put(sh, SPH(8, 6), 'matte', mpick(['#3a9a3a', '#e8c440', '#d33', '#2a7', '#e86a1a']), R(-.5, .5), 1.18, R(-1.4, 0), { s: [0.17, 0.15, 0.17] });
      const d = new THREE.Group(); d.position.set(0, 0, 1.9); sh.add(d); const gr = '#8b8580', dk = '#6e6862';
      put(d, CAPS(0.26, 0.62, 10), 'matte', gr, 0, 1.05, 0, { rx: Math.PI / 2, s: [0.92, 1, 1] });
      put(d, CAPS(0.11, 0.26), 'matte', gr, 0, 1.3, 0.52, { rx: 1.0 });
      put(d, CAPS(0.1, 0.26), 'matte', gr, 0, 1.42, 0.76, { rx: 2.2 });
      put(d, SPH(8, 6), 'matte', '#4d4844', 0, 1.3, 0.9, { s: [0.09, 0.08, 0.1] });
      for (const s of [-1, 1]) put(d, CAPS(0.035, 0.17), 'matte', dk, s * 0.07, 1.62, 0.66, { rz: s * 0.35, rx: -0.35 });
      box(d, 'matte', '#3b3633', 0.04, 0.09, 0.34, 0, 1.42, 0.47, { rx: 1.0 });
      put(d, CAPS(0.03, 0.34), 'matte', dk, 0, 0.95, -0.66, { rx: 0.35 });
      const legs = []; for (const [x, z] of [[-0.15, 0.4], [0.15, 0.4], [-0.15, -0.4], [0.15, -0.4]]) { const l = new THREE.Group(); l.position.set(x, 0.86, z); put(l, CAPS(0.055, 0.66), 'matte', dk, 0, -0.42, 0); put(l, CYL(0.06, 0.065, 0.08, 8), 'matte', '#2a2522', 0, -0.82, 0); d.add(l); legs.push(l); }
      const wh = wheelSet(root, [[-0.88, -0.8], [0.88, -0.8]], 0.6, 0.1, '#7a5a3a');
      return { wheels: wh.spin, steer: [], rider: [0, 1.0, 0.45], legs }; } },
  scooter: { name: { ar: 'موتوسيكل دليفري', en: 'Delivery scooter' }, max: 24, acc: 10, turn: 2.9, w: 0.8, len: 1.9, cam: 5.8, horn: 'beep', cruise: 10, eg: -0.2, roll: -2.6, pivot: 0.05,
    build(sh, root) { put(sh, RBOX(0.34, 0.36, 1.3, 0.12), 'paint', '#d22f27', 0, 0.58, 0); put(sh, RBOX(0.42, 0.7, 0.3, 0.12), 'paint', '#d22f27', 0, 0.9, 0.55, { rx: 0.25 });
      put(sh, RBOX(0.3, 0.1, 0.62, 0.04), 'matte', '#1a1a1a', 0, 0.82, -0.1); box(sh, 'chrome', '#bbb', 0.7, 0.035, 0.035, 0, 1.3, 0.6);
      put(sh, RBOX(0.56, 0.5, 0.5, 0.05), 'matte', '#e8a33d', 0, 1.15, -0.58); put(sh, CYL(0.07, 0.07, 0.05, 12), lightM, '#fff', 0, 1.15, 0.72, { rx: Math.PI / 2, shadow: false });
      const wh = wheelSet(root, [[0, 0.72, true], [0, -0.62]], 0.28, 0.12, '#888');
      return { wheels: wh.spin, steer: wh.steer, rider: [0, 0.88, -0.05] }; } },
  police: { name: { ar: 'عربية شرطة', en: 'Police car' }, max: 30, acc: 11, turn: 2.1, w: 1.8, len: 4.3, cam: 8, horn: 'car', cruise: 12, eg: 0, roll: 1.1, pivot: 0.55,
    build(sh, root) { const S = SPECS.sedan, r = carBody(sh, root, S, '#f4f4f4', { plate: '#24418f' });
      for (const sx of [1, -1]) box(sh, 'paint', '#1e3f8a', 0.01, 0.16, 3.6, sx * (S.W / 2 + 0.003), 0.74, 0, { shadow: false });
      box(sh, 'matte', '#222', 1.0, 0.06, 0.3, 0, 1.47, -0.25);
      const a = put(sh, RBOX(0.44, 0.13, 0.26, 0.04), new THREE.MeshStandardMaterial({ color: '#d00', emissive: '#f00', emissiveIntensity: 1 }), '#d00', -0.25, 1.55, -0.25);
      const b = put(sh, RBOX(0.44, 0.13, 0.26, 0.04), new THREE.MeshStandardMaterial({ color: '#00d', emissive: '#03f', emissiveIntensity: 1 }), '#00d', 0.25, 1.55, -0.25);
      r.siren = [a, b]; return r; } },
};

class Vehicle {
  constructor(scene, type, x, z, yaw, o = {}) {
    this.type = type; this.d = VDEF[type]; this.g = new THREE.Group(); this.g.rotation.order = 'YXZ';
    this.body = new THREE.Group(); this.body.position.y = this.d.pivot; this.g.add(this.body);
    this.shell = new THREE.Group(); this.shell.position.y = -this.d.pivot; this.body.add(this.shell);
    Object.assign(this, this.d.build(this.shell, this.g, o));
    bake(this.g, new Set(this.siren || []));
    this.detail = []; this.g.traverse(m => { if (m.isMesh && !m.isSkinnedMesh) this.detail.push(m); }); this.far = false;
    this.pos = V3(x, groundY(x, z), z); this.yaw = yaw; this.speed = 0; this.ai = null; this.driver = null; this.stun = 0; this.honkT = 0; this.wait = 0; this.ghost = 0;
    this.roll = 0; this.rv = 0; this.pit = 0; this.pv = 0; this.st = 0; this.pyaw = yaw; this.psp = 0;
    this.cr = (this.d.len / 2 + this.d.w / 2) / 2;
    scene.add(this.g); this.sync(0);
  }
  sync(dt) {
    const fx = fwdX(this.yaw), fz = fwdZ(this.yaw), hl = this.d.len * 0.4;
    const yf = groundY(this.pos.x + fx * hl, this.pos.z + fz * hl), yb = groundY(this.pos.x - fx * hl, this.pos.z - fz * hl);
    const ty = Math.max((yf + yb) / 2, groundY(this.pos.x, this.pos.z) * 0.9);
    this.pos.y = dt ? lerp(this.pos.y, ty, Math.min(1, dt * 14)) : ty;
    this.g.position.copy(this.pos); this.g.rotation.y = this.yaw; this.g.rotation.x = -Math.atan2(yf - yb, hl * 2);
    if (dt) {
      // body on springs: roll from lateral load (yaw rate x speed), pitch from longitudinal acceleration
      const yr = clamp(angDiff(this.pyaw, this.yaw) / dt, -3, 3), acc = clamp((this.speed - this.psp) / dt, -40, 40); this.pyaw = this.yaw; this.psp = this.speed;
      const tr = clamp(yr * this.speed * 0.004 * this.d.roll, -0.075, 0.075), tp = clamp(-acc * 0.0055, -0.055, 0.055);
      this.rv += ((tr - this.roll) * 90 - this.rv * 10) * dt; this.roll += this.rv * dt;
      this.pv += ((tp - this.pit) * 80 - this.pv * 9) * dt; this.pit += this.pv * dt;
      this.body.rotation.set(this.pit, 0, this.roll);
      const st = clamp(Math.atan(yr * this.d.len * 0.62 / Math.max(2.5, Math.abs(this.speed))) * Math.sign(this.speed || 1), -0.55, 0.55);
      this.st = damp(this.st, st, 10, dt); for (const s of this.steer || []) s.rotation.y = this.st;
      for (const w of this.wheels) w.rotation.x += this.speed * dt / w.userData.r;
      if (this.legs) { this.lp = (this.lp || 0) + Math.abs(this.speed) * dt * 3; const a = Math.min(0.6, Math.abs(this.speed) * 0.2); this.legs.forEach((l, i) => l.rotation.x = Math.sin(this.lp + (i % 2 ? Math.PI : 0) + (i > 1 ? 1.6 : 0)) * a); }
      if (this.siren) { const k = Math.floor(performance.now() / 180) % 2; this.siren[0].material.emissiveIntensity = k ? 2.2 : 0.1; this.siren[1].material.emissiveIntensity = k ? 0.1 : 2.2; }
    }
  }
  circles() { const fx = fwdX(this.yaw), fz = fwdZ(this.yaw), o = Math.max(0, this.d.len / 2 - this.d.w / 2); return [[this.pos.x + fx * o, this.pos.z + fz * o], [this.pos.x - fx * o, this.pos.z - fz * o]]; }
  seatPerson(p) { seat(p); p.g.position.set(this.rider[0], this.rider[1] - 0.88 + 0.93 - (p.hy || 0.93) * (p.hy ? p.g.scale.x : 1), this.rider[2]); p.g.rotation.set(0, 0, 0); this.shell.add(p.g); }
  addDriver(look) { if (!this.rider) return; const p = makePerson(look); this.seatPerson(p); this.driverMesh = p; }
  dropDriver() { if (this.driverMesh) { this.shell.remove(this.driverMesh.g); this.driverMesh.mesh.geometry.dispose(); this.driverMesh = null; } }
}
// ---------- far LOD ----------
// Flatten a built vehicle (all its baked meshes, at rest) into one geometry for PARKED_M: positions, normals,
// colours, plus paintMask (white paint takes the instance colour) and em (lamps). Glass becomes opaque dark.
const _white = new THREE.Color('#ffffff');
function flatten(root) {
  const P = [], N = [], C = [], M = [], E = [], c3 = new THREE.Color();
  root.updateMatrixWorld(true);
  root.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), mat = m.material;
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color && g.attributes.color.array, cnt = p.length / 3;
    const glass = mat === CLS.glass || mat === CLS.tint, em = mat === lightM ? 1 : mat === tailM ? 2 : 0;
    for (let i = 0; i < cnt; i++) {
      if (glass) c3.set('#10181d'); else if (c) c3.setRGB(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]); else c3.copy(mat.color || _white);
      P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); N.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); C.push(c3.r, c3.g, c3.b);
      M.push(mat === CLS.paint && c3.r > 0.99 && c3.g > 0.99 && c3.b > 0.99 ? 1 : 0); E.push(em);
    }
    g.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('paintMask', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('em', new THREE.Float32BufferAttribute(E, 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
// Parked cars: one geometry per body style and detail level, white paint tinted per instance.
function parkedCarGeo(kind, lo) {
  const q = LQ; LQ = lo ? 0 : 1;
  const root = new THREE.Group(), shell = new THREE.Group(); root.add(shell);
  carBody(shell, root, SPECS[kind], '#ffffff', kind === 'old' ? { chromeBumper: true, roundLights: true, chromeTrim: true } : {});
  bake(root); const g = flatten(root); LQ = q; return g;
}
// Third level for parked cars far away: a handful of boxes fitted to the full body's bounds.
function proxyCarGeo(full) {
  const bb = full.boundingBox, W = bb.max.x - bb.min.x, H = bb.max.y, z0 = bb.min.z, z1 = bb.max.z, L = z1 - z0, root = new THREE.Group(), q = LQ; LQ = 1;
  box(root, 'paint', '#ffffff', W, 0.62, L, 0, 0.6, (z0 + z1) / 2);
  box(root, 'glass', '#10181d', W * 0.9, H - 0.95, L * 0.46, 0, 0.91 + (H - 0.95) / 2, z0 + L * 0.45);
  box(root, 'paint', '#ffffff', W * 0.88, 0.06, L * 0.42, 0, H - 0.03, z0 + L * 0.45);
  for (const sx of [-1, 1]) for (const zz of [z0 + L * 0.2, z1 - L * 0.2]) box(root, 'matte', '#151515', 0.2, 0.6, 0.6, sx * (W / 2 - 0.08), 0.3, zz);
  LQ = q; return flatten(root);
}
// One low-detail geometry per vehicle type (paint left white where the type takes a random colour).
const LODG = {};
function vehLodGeo(type) {
  if (LODG[type]) return LODG[type];
  const q = LQ; LQ = 0;
  const root = new THREE.Group(), shell = new THREE.Group(); root.add(shell);
  VDEF[type].build(shell, root, { color: '#ffffff' }); bake(root);
  LQ = q; return LODG[type] = flatten(root);
}
// Traffic beyond LOD_R is drawn as instances of one BatchedMesh (a single multi-draw for all of it); near
// vehicles keep their full meshes, wheels, springs and lamps.
const LOD_R = 44, FAR = { bm: null, gid: {}, inst: new Map() };
function initFarTraffic(scene) {
  const geos = Object.keys(VDEF).map(t => [t, vehLodGeo(t)]); let nv = 0; for (const [, g] of geos) nv += g.attributes.position.count;
  const bm = new THREE.BatchedMesh(96, nv, 0, PARKED_M); bm.castShadow = true; bm.receiveShadow = true; bm.frustumCulled = false;
  for (const [t, g] of geos) FAR.gid[t] = bm.addGeometry(g);
  FAR.bm = bm; scene.add(bm);
}
function farTraffic(vehicles, cx, cz, keep) {
  const bm = FAR.bm; if (!bm) return;
  const seen = new Set();
  for (const v of vehicles) {
    seen.add(v);
    let id = FAR.inst.get(v);
    if (id === undefined) { id = bm.addInstance(FAR.gid[v.type]); FAR.inst.set(v, id); bm.setColorAt(id, col(v.paint || '#ffffff')); v.far = false; }
    const d = Math.hypot(v.pos.x - cx, v.pos.z - cz), far = v !== keep && v.g.parent && (v.far ? d > LOD_R - 5 : d > LOD_R);
    if (far !== v.far) { v.far = far; for (const m of v.detail) m.visible = !far; bm.setVisibleAt(id, far); }
    if (far) { v.g.updateMatrix(); bm.setMatrixAt(id, v.g.matrix); }
  }
  for (const [v, id] of FAR.inst) if (!seen.has(v)) { bm.deleteInstance(id); FAR.inst.delete(v); }
}

class Ped {
  constructor(scene, zone, look) {
    this.zone = zone; this.p = makePerson(look || (zone === 'egypt' ? egyptLook() : masrLook())); this.g = this.p.g; scene.add(this.g);
    this.pos = V3(); this.yaw = 0; this.state = 'walk'; this.speed = MR(1.0, 1.5); this.vel = V3(); this.t = 0; this.pause = 0; this.mode = 'rect'; this.saidT = 0; this.talkT = 0; this.angryT = 0;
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
    const P_ = typeof P !== 'undefined' ? P : null; this.saidT -= dt; this.talkT -= dt; this.angryT -= dt;
    let look = 0;
    if (P_ && this.state !== 'down') {
      look = lookYaw(this.yaw, this.pos.x, this.pos.z, P_.pos.x, P_.pos.z, P_.vehicle ? 14 : 8);
      // a car flying past at speed earns raised arms and a few words
      const v = P_.vehicle; if (v && Math.abs(v.speed) > 10 && this.angryT < -2 && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < 4.5) { this.angryT = 1.8; if (this.state === 'walk') this.pause = 1.8; }
    }
    if (this.state === 'down') {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.vel.multiplyScalar(Math.max(0, 1 - 4 * dt)); COL.push(this.pos, 0.35);
      this.g.rotation.x = lerp(this.g.rotation.x, -1.5, Math.min(1, dt * 10)); this.t -= dt;
      animPerson(this.p, dt, { pose: 'down' });
      if (this.t < 0) { this.state = 'up'; this.t = 0.7; if (this.onUp) this.onUp(this); }
    } else if (this.state === 'up') {
      this.g.rotation.x = lerp(this.g.rotation.x, 0, Math.min(1, dt * 6)); this.t -= dt;
      animPerson(this.p, dt, { pose: 'stand' });
      if (this.t < 0) { this.state = 'walk'; this.g.rotation.x = 0; this.angryT = 1.6; this.pause = 1.6; if (this.mode === 'rect') this.s = this.nearestS(); }
    } else if (this.state === 'static') {
      this.gestT -= dt;
      animPerson(this.p, dt, { pose: this.gestT > 0 ? this.gest : this.talkT > 0 ? 'talk' : this.angryT > 0 ? 'angry' : undefined, look });
    } else if (this.state === 'goto' && this.gestT > 0) { // finish the gesture, then set off
      this.gestT -= dt; animPerson(this.p, dt, { pose: this.gest, look });
    } else if (this.state === 'goto') { // a story character walking straight to a spot, then standing there
      const dx = this.tgt.x - this.pos.x, dz = this.tgt.z - this.pos.z, d = Math.hypot(dx, dz), sp = Math.min(this.gs || 1.7, d / Math.max(dt, 1e-3));
      if (d > 0.01) { this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt; this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8); }
      animPerson(this.p, dt, { speed: sp });
      if (d < 0.5) { this.state = 'static'; const f = this.onArrive; this.onArrive = null; if (f) f(this); }
    } else {
      let moving = true;
      if (this.pause > 0) { this.pause -= dt; moving = false; }
      else if (Math.random() < dt * 0.04) this.pause = MR(1.5, 5);
      let sp = 0;
      if (moving) {
        let tx, tz;
        if (this.mode === 'rect') { this.s += this.dir * this.speed * dt; const p = this.rp(this.s + this.dir * 1.2); tx = p.x; tz = p.z; }
        else { if (!this.tgt || dist2(this.pos, this.tgt) < 1) this.tgt = { x: MR(this.area.x0, this.area.x1), z: MR(this.area.z0, this.area.z1) }; tx = this.tgt.x; tz = this.tgt.z; }
        const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz) || 1; sp = this.speed * (d > 3 ? 1.6 : 1);
        this.pos.x += dx / d * sp * dt; this.pos.z += dz / d * sp * dt;
        this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
      }
      animPerson(this.p, dt, { speed: sp, look: moving ? look * 0.5 : look, pose: this.angryT > 0 ? 'angry' : this.talkT > 0 && !moving ? 'talk' : undefined });
    }
    this.pos.y = groundY(this.pos.x, this.pos.z);
    this.g.position.copy(this.pos); this.g.rotation.y = this.yaw;
  }
  nearestS() { let best = 0, bd = 1e9; for (let s = 0; s < this.per; s += 2) { const p = this.rp(s), d = (p.x - this.pos.x) ** 2 + (p.z - this.pos.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; }
}
