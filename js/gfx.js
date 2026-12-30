'use strict';
// ---------- High graphics: PBR surfaces, planar reflections, volumetric light, scattered ground cover ----------
// Everything here belongs to the "High" setting. Fast mode keeps the plain Lambert materials and none of these passes.
// If a machine can't keep up in High, gfxGovern() drops the costliest pass first, and only for that session.
const GQ = { level: 0, auto: true, slow: 0, n: 0, pairs: [], env: null, coarse: matchMedia('(pointer:coarse)').matches };
const reflOn = () => RD.high && GQ.level < 2, volOn = () => RD.high && GQ.level < 1;

// ---------- PBR: one packed texture per surface (normal in RG, roughness in B), made from the painted canvas ----------
function tileNoise(S, oct = 5, seed = 7) { // tileable value noise, 0..1
  const out = new Float32Array(S * S); let amp = 0.5, sum = 0;
  for (let o = 0, f = 4; o < oct; o++, f *= 2, amp *= 0.55) {
    const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) { seed = (seed * 16807) % 2147483647; g[i] = seed / 2147483647; } sum += amp;
    for (let y = 0; y < S; y++) { const v = y / S * f, j = Math.floor(v), b = v - j, tb = b * b * (3 - 2 * b), j1 = (j + 1) % f;
      for (let x = 0; x < S; x++) { const u = x / S * f, i = Math.floor(u), a = u - i, ta = a * a * (3 - 2 * a), i1 = (i + 1) % f;
        out[y * S + x] += amp * lerp(lerp(g[j * f + i], g[j * f + i1], ta), lerp(g[j1 * f + i], g[j1 * f + i1], ta), tb); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
function packNR(h, rough, W, H, k) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dx = (h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W]) * k, dy = (h[((y + 1) % H) * W + x] - h[((y + H - 1) % H) * W + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
    const o = ((H - 1 - y) * W + x) * 4; // row 0 is the bottom: same way up as the canvas textures
    d[o] = (-dx * l * 0.5 + 0.5) * 255; d[o + 1] = (dy * l * 0.5 + 0.5) * 255; d[o + 2] = clamp(rough[i], 0.03, 1) * 255; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// surface rules: (r, g, b, luminance, x, y) -> [height, roughness]
const glassy = (r, g, b, l) => b - r > 0.045 && l < 0.75; // panes are the only bluish thing painted on a Cairo wall
const SURF = {
  plaster: [3.2, (r, g, b, l) => glassy(r, g, b, l) ? [0, 0.12] : [0.35 + l * 0.5, 0.92 - l * 0.08]],
  classic: [3.4, (r, g, b, l) => l < 0.16 ? [0, 0.14] : [0.3 + l * 0.6, 0.84]],
  brick: [3.6, (r, g, b, l) => glassy(r, g, b, l) ? [0, 0.12] : r - b > 0.16 ? [0.62 + l * 0.4, 0.9] : [l > 0.56 ? 0.95 : 0.3, 0.95]],
  villa: [2.4, (r, g, b, l) => glassy(r, g, b, l) || l < 0.2 ? [0, 0.06] : r - b > 0.2 ? [0.4 + l * 0.6, 0.5] : [0.8, 0.8]],
  glass: [1.6, (r, g, b, l, x, y) => l > 0.86 && Math.abs(r - b) < 0.09 ? [0.9, 0.4] : [0.02 * Math.sin((x >> 6) * 2.4 + (y >> 6) * 1.7) * ((x & 63) - 32) / 8, 0.05]], // every pane leans a little differently
  shop: [2.6, (r, g, b, l) => [l * 0.7, l < 0.24 ? 0.25 : Math.max(r, g, b) - Math.min(r, g, b) > 0.35 ? 0.4 : 0.62]],
  road: [2.6, (r, g, b, l) => [l > 0.55 ? 0.6 : l * 1.5, l > 0.55 ? 0.62 : l < 0.13 ? 0.45 : 0.88]],
  tile: [3.4, (r, g, b, l) => [l > 0.6 ? 0.75 + l * 0.2 : 0.2, l > 0.6 ? 0.72 : 0.95]],
  curb: [1.2, (r, g, b, l) => [0.4 + l * 0.2, 0.7]], grass: [2.4, (r, g, b, l) => [l, 0.95]],
};
function surfTex(kind, src) {
  const [k, f] = SURF[kind], W = Math.min(512, src.width), H = Math.max(16, Math.round(src.height * W / src.width)), hp = H & (H - 1) ? 1 << Math.round(Math.log2(H)) : H;
  const c = mkCanvas(W, hp), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, W, hp); const d = g.getImageData(0, 0, W, hp).data, h = new Float32Array(W * hp), r = new Float32Array(W * hp);
  for (let i = 0, y = 0; y < hp; y++) for (let x = 0; x < W; x++, i++) { const a = d[i * 4] / 255, b = d[i * 4 + 1] / 255, e = d[i * 4 + 2] / 255, q = f(a, b, e, a * 0.3 + b * 0.59 + e * 0.11, x, y); h[i] = q[0]; r[i] = q[1]; }
  return packNR(h, r, W, hp, k);
}
let _grain, _dirt, _sandN;
function grainTex() { if (!_grain) { const n = tileNoise(256, 6, 11); _grain = packNR(n, n.map(v => 0.72 + v * 0.3), 256, 256, 3); } return _grain; }
function dirtTex() { if (!_dirt) { const n = tileNoise(256, 6, 23), s = tileNoise(256, 3, 5); _dirt = packNR(n.map((v, i) => v + Math.max(0, v - 0.6) * 3 * s[i]), n.map(v => 0.98 - v * 0.12), 256, 256, 7); } return _dirt; }
function sandTex() { if (!_sandN) { const n = tileNoise(256, 5, 31), m = tileNoise(256, 2, 3); _sandN = packNR(n.map((v, i) => v * 0.35 + 0.5 * Math.abs(Math.sin(((i >> 8) / 256 * 7 + m[i] * 1.6) * Math.PI))), n.map(() => 0.96), 256, 256, 5); } return _sandN; }
const NOISE_T = () => { if (!GFX_U.uNoise.value) { const n = tileNoise(256, 5, 97), d = new Uint8Array(65536 * 4); n.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }); const t = new THREE.DataTexture(d, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; GFX_U.uNoise.value = t; } };

const PBR = { // base reflection strength, normal strength, extras
  plaster: [0.7, 1], classic: [0.7, 1], brick: [0.6, 1.1], glass: [1.5, 1, { metalness: 0.5 }], villa: [1.1, 0.8], shop: [0.8, 0.9], plain: [0.5, 0.5], road: [0.55, 1], curb: [0.6, 0.6], tile: [0.6, 1], grass: [0.25, 0.7], dirt: [0.35, 0.9], sand: [0.3, 0.8],
};
// register a Lambert material; its standard twin is made the first time High needs it
function pbrPair(kind, L) { L.userData.kind = kind; GQ.pairs.push({ kind, L, S: null }); return L; }
function pbrTwin(p) {
  if (p.S) return p.S; NOISE_T();
  const { kind, L } = p, [env, nk, extra] = PBR[kind], own = L.map && SURF[kind];
  const nm = own ? surfTex(kind, L.map.image) : (kind === 'dirt' ? dirtTex() : kind === 'sand' ? sandTex() : grainTex()).clone();
  if (kind === 'plain') nm.repeat.set(7, 6); if (kind === 'sand') nm.repeat.set(1600, 1600); if (kind === 'dirt') nm.repeat.set(1, 1);
  const S = p.S = new THREE.MeshStandardMaterial({ map: L.map, color: L.color, emissive: L.emissive, emissiveMap: L.emissiveMap, emissiveIntensity: L.emissiveIntensity, vertexColors: L.vertexColors, normalMap: nm, normalScale: new THREE.Vector2(nk, nk), polygonOffset: L.polygonOffset, polygonOffsetFactor: L.polygonOffsetFactor, polygonOffsetUnits: L.polygonOffsetUnits, roughness: 1, metalness: 0, envMap: GQ.env, ...extra });
  S.userData.kind = kind; S.userData.env = env; streetGlow(S, kind, true); if (WD.mats.includes(L)) WD.mats.push(S); return S;
}
function pbrSwap(scene) { // called at start and when the Graphics setting changes
  const to = new Map(); for (const p of GQ.pairs) { if (RD.high) to.set(p.L, pbrTwin(p)); else if (p.S) to.set(p.S, p.L); }
  scene.traverse(o => { const t = o.material && to.get(o.material); if (t) o.material = t; });
  for (const k in MAT) { const t = to.get(MAT[k]); if (t) MAT[k] = t; }
}
function pbrEnv(k) { for (const p of GQ.pairs) if (p.S) p.S.envMapIntensity = p.S.userData.env * k; }

// shader pieces that streetGlow() adds for the standard twins
const PBR_FRAG = road => [
  ['#include <roughnessmap_fragment>', `vec4 nrT = texture2D(normalMap, vNormalMapUv); float roughnessFactor = nrT.b, wet = 0.0, film = 0.0;
    ${road ? `if (vWp.y < 0.1) { // Masr: a burst pipe somewhere, always. Egypt: hosed down every dawn.
      float n1 = texture2D(uNoise, vWp.xz * 0.021).r, n2 = texture2D(uNoise, vWp.xz * 0.13 + 0.3).r, m = n1 * 0.72 + n2 * 0.28;
      float masr = smoothstep(-470.0, -440.0, vWp.z) * (1.0 - smoothstep(56.0, 60.0, vWp.x)), eg = smoothstep(98.0, 104.0, vWp.x) * step(-372.0, vWp.z);
      wet = smoothstep(0.575, 0.6, m) * masr; film = max(smoothstep(0.51, 0.585, m) * masr * 0.6, eg * (0.3 + 0.35 * n2));
      diffuseColor.rgb *= (1.0 - 0.3 * film) * (1.0 - 0.45 * wet); roughnessFactor = mix(roughnessFactor * (1.0 - 0.45 * film), 0.05, wet); }` : ''}`],
  ['#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = (nrT.rg * 2.0 - 1.0) * normalScale * (1.0 - wet); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`],
  // the hemisphere light already is the ambient light, so the environment map adds reflections only
  ['#include <lights_fragment_maps>', `#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
    radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * mix(0.45, 1.0, smoothstep(0.0, 14.0, vWp.y));
  #endif`],
];
const ROAD_REFL = `if (wet + film > 0.01) { vec4 rp = uReflM * vec4(vWp, 1.0); vec2 rn = (nrT.rg * 2.0 - 1.0) * 0.02 * (1.0 - wet);
    float cs = 1.0 - clamp(V.y, 0.0, 1.0), fz = 0.04 + 0.96 * cs * cs * cs * cs; vec3 rc = min(textureLod(uRefl, rp.xy / rp.w + rn, mix(3.5, 0.6, wet)).rgb, vec3(8.0));
    totalEmissiveRadiance += mix(uSheen, rc, uReflOn) * fz * max(wet * 0.95, film * 0.4); }`;

// ---------- planar reflections: the scene mirrored in the ground plane, for water and puddles ----------
const RF = { rt: null, cam: null, dummy: null, plane: new THREE.Plane(), v: new THREE.Vector4(), q: new THREE.Vector4(), hid: [], Y: 0.05 };
function initReflection(scene) {
  RF.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  RF.cam = new THREE.PerspectiveCamera(); RF.dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); RF.dummy.needsUpdate = true; GFX_U.uRefl.value = RF.dummy;
  cam.layers.enable(1); // layer 1: seen by the player, skipped by the mirror
  for (const o of scene.children) if ((o.userData.cut || RD.waters.includes(o.material) || o === RD.pools || o === RD.blobs || o === RD.beams)) o.layers.set(1);
}
// how far the mirror needs to see: far over open water, a street's length for puddles, nothing where there is neither
function reflRange(c) {
  if (c.y < 0.2) return 0;
  if (Math.abs(c.x) < 130 || c.z < NC.SHORE + 90) return 420;
  const l = WD.lagoonE; if (l && Math.abs(c.x - l.x) < 120 && Math.abs(c.z - l.z) < 130) return 220;
  return c.z > -470 && c.y < 30 ? 85 : 0;
}
function renderReflection() {
  const on = reflOn(), D = on ? reflRange(cam.position) : 0, want = D ? 1 : 0; GFX_U.uReflOn.value += (want - GFX_U.uReflOn.value) * (want ? 1 : 0.2);
  if (!D) { GFX_U.uReflOn.value = 0; GFX_U.uRefl.value = RF.dummy; return; }
  const k = GQ.coarse ? 0.35 : 0.5, el = renderer.domElement, w = Math.max(64, Math.round(el.width * k)), h = Math.max(64, Math.round(el.height * k)); if (RF.rt.width !== w || RF.rt.height !== h) RF.rt.setSize(w, h);
  cam.updateMatrixWorld(); const c = RF.cam, e = cam.matrixWorld.elements, Y = RF.Y, p = cam.position;
  c.position.set(p.x, 2 * Y - p.y, p.z); c.up.set(e[4], -e[5], e[6]); c.lookAt(p.x - e[8], 2 * Y - (p.y - e[9]), p.z - e[10]); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld();
  c.projectionMatrix.copy(cam.projectionMatrix);
  GFX_U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  // oblique near plane: nothing under the surface may show up in the mirror
  const pl = RF.plane.set(_UP, -Y).applyMatrix4(c.matrixWorldInverse), P4 = c.projectionMatrix.elements, v = RF.v.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = RF.q;
  q.set((Math.sign(v.x) + P4[8]) / P4[0], (Math.sign(v.y) + P4[9]) / P4[5], -1, (1 + P4[10]) / P4[14]); v.multiplyScalar(2 / v.dot(q)); P4[2] = v.x; P4[6] = v.y; P4[10] = v.z + 1; P4[14] = v.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  const hid = RF.hid; hid.length = 0; for (const it of WD.cullList) if (it[0].visible && Math.hypot(it[1] - p.x, it[2] - p.z) - it[3] > D) { it[0].visible = false; hid.push(it[0]); }
  const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; GFX_U.uRefl.value = RF.dummy; GFX_U.uReflOn.value = 0;
  renderer.setRenderTarget(RF.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = au; GFX_U.uRefl.value = RF.rt.texture; GFX_U.uReflOn.value = 1; for (const o of hid) o.visible = true;
}

// ---------- volumetric light: sun shafts through the dust, lamp halos, headlight beams ----------
// Marched at low resolution against the sun's own shadow map and the scene depth, blurred, then added before bloom.
const VOL_N = 8, VOL_C = 4;
function makeVolPass() {
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', opt = { vertexShader: vs, depthTest: false, depthWrite: false };
  const fill = (n, f) => Array.from({ length: n }, f), N = GQ.coarse ? 10 : 18;
  const U = { tDepth: { value: null }, sm: { value: null }, uNoise: GFX_U.uNoise, ivp: { value: new THREE.Matrix4() }, sMat: { value: new THREE.Matrix4() }, camP: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color() },
    dens: { value: 0 }, time: { value: 0 }, lp: { value: fill(VOL_N, () => new THREE.Vector4()) }, lc: { value: fill(VOL_N, () => new THREE.Color()) }, lk: { value: 0 }, cp: { value: fill(VOL_C, () => new THREE.Vector4()) }, cd: { value: fill(VOL_C, () => new THREE.Vector3(0, 0, 1)) }, ck: { value: 0 } };
  const march = new THREE.ShaderMaterial({ ...opt, uniforms: U, fragmentShader: `
    precision highp float; precision highp sampler2DShadow;
    uniform sampler2D tDepth, uNoise; uniform sampler2DShadow sm; uniform mat4 ivp, sMat; uniform vec3 camP, sunD, sunC; uniform float dens, time, lk, ck;
    uniform vec4 lp[${VOL_N}]; uniform vec3 lc[${VOL_N}]; uniform vec4 cp[${VOL_C}]; uniform vec3 cd[${VOL_C}]; varying vec2 vUv;
    void main(){
      vec4 p = ivp * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0); vec3 r = p.xyz / p.w - camP; float L = length(r); r /= L; float T = min(L, 95.0);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), dt = T / ${N}.0, acc = 0.0, beam = 0.0;
      if (dens + ck > 0.001) for (int i = 0; i < ${N}; i++) {
        vec3 q = camP + r * (float(i) + j) * dt;
        if (dens > 0.001) { vec4 s = sMat * vec4(q, 1.0); vec3 c = s.xyz / s.w; vec2 e = min(c.xy, 1.0 - c.xy);
          float lit = min(e.x, e.y) > 0.0 && c.z < 1.0 ? mix(1.0, texture(sm, c), smoothstep(0.0, 0.06, min(e.x, e.y))) : 1.0;
          float dust = 0.55 + 0.9 * texture2D(uNoise, q.xz * 0.012 + vec2(time * 0.004, q.y * 0.02)).r;
          acc += lit * dust * exp(-max(q.y, 0.0) * 0.035) * dt; }
        if (ck > 0.001) for (int k = 0; k < ${VOL_C}; k++) { if (cp[k].w <= 0.0) continue; vec3 v = q - cp[k].xyz; float d2 = dot(v, v), d = sqrt(d2);
          beam += cp[k].w * smoothstep(0.90, 0.985, dot(v, cd[k]) / d) * exp(-d * 0.09) / (1.0 + d2 * 0.035) * dt; }
      }
      float g = 0.55, ph = min(2.2, (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(r, sunD), 1.5));
      vec3 col = sunC * (acc * dens * (0.12 + ph)) + vec3(1.0, 0.9, 0.72) * beam * ck;
      if (lk > 0.001) for (int k = 0; k < ${VOL_N}; k++) { if (lp[k].w <= 0.0) continue; vec3 q = camP - lp[k].xyz; float b = dot(r, q), s = 1.0 / sqrt(max(dot(q, q) - b * b, 0.0) + 0.25); col += lc[k] * lp[k].w * lk * s * (atan((T + b) * s) - atan(b * s)); }
      gl_FragColor = vec4(col, min(L, 400.0));
    }` });
  const blur = new THREE.ShaderMaterial({ ...opt, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, fragmentShader: `precision highp float; uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    void main(){ vec4 c = texture2D(t, vUv); vec3 s = vec3(0.0); float w = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec4 a = texture2D(t, vUv + vec2(x, y) * px); float k = exp(-abs(a.a - c.a) * 0.25 / (1.0 + c.a * 0.05)); s += a.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }` });
  const mixM = new THREE.ShaderMaterial({ ...opt, uniforms: { tD: { value: null }, tV: { value: null } }, fragmentShader: 'uniform sampler2D tD, tV; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tD, vUv).rgb + texture2D(tV, vUv).rgb, 1.0); }' });
  const mesh = new THREE.Mesh(tri, march); mesh.frustumCulled = false; const o = { type: THREE.HalfFloatType, depthBuffer: false }, A = new THREE.WebGLRenderTarget(8, 8, o), B2 = new THREE.WebGLRenderTarget(8, 8, o);
  const draw = (r, m, t) => { mesh.material = m; r.setRenderTarget(t); r.render(mesh, cam2); };
  return RD.vol = { U, needsDepthTexture: true, needsSwap: true, enabled: true, setDepthTexture(t) { U.tDepth.value = t; },
    setSize(w, h) { const k = Math.min(0.5, (GQ.coarse ? 230 : 400) / h); A.setSize(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))); B2.setSize(A.width, A.height); blur.uniforms.px.value.set(1 / A.width, 1 / A.height); },
    render(r, write, read) {
      const map = sun.shadow.map; U.sm.value = map && map.depthTexture; if (!U.sm.value) U.dens.value = 0; U.sMat.value.copy(sun.shadow.matrix); U.camP.value.copy(cam.position); U.ivp.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); U.time.value = G.time;
      draw(r, march, A); blur.uniforms.t.value = A.texture; draw(r, blur, B2); mixM.uniforms.tD.value = read.texture; mixM.uniforms.tV.value = B2.texture; draw(r, mixM, write);
    } };
}
const _lampL = []; let _volT = 0;
function volLights(day, dusk, dark, ex, el, grid) { // from lighting(): how much dust, how much sun
  if (!RD.vol || !volOn()) return; const U = RD.vol.U, up = clamp(el * 8 + 0.6, 0, 1);
  U.dens.value = up * lerp(0.0042, 0.0016, ex) * (0.35 + 1.5 * dusk + 0.35 * clamp(1 - el, 0, 1)); U.sunD.value.copy(_sd); U.sunC.value.copy(sun.color).multiplyScalar(0.8 + 0.7 * day);
  U.lk.value = dark * grid * 0.055; U.ck.value = dark * 0.5;
  if (dark < 0.01) return;
  if (++_volT % 6 === 1) { // the nearest lamps, eased out by rank so none of them pops
    const cx = cam.position.x, cz = cam.position.z; _lampL.length = 0; for (const l of WD.lampPts) { const d = Math.hypot(l[0] - cx, l[2] - cz); if (d < 90) _lampL.push([d, l]); }
    _lampL.sort((a, b) => a[0] - b[0]); const far = Math.min(80, _lampL[VOL_N] ? _lampL[VOL_N][0] : 80);
    for (let i = 0; i < VOL_N; i++) { const e = _lampL[i]; if (!e) { U.lp.value[i].w = 0; continue; } U.lp.value[i].set(e[1][0], e[1][1], e[1][2], clamp((far - e[0]) / 10, 0, 1)); U.lc.value[i].set(e[1][3]); }
  }
  let n = 0; const add = v => { const fx = fwdX(v.yaw), fz = fwdZ(v.yaw), o = v.d.len / 2 + 0.1; U.cp.value[n].set(v.pos.x + fx * o, v.pos.y + 0.75, v.pos.z + fz * o, HEADK[v.type] ?? 1); U.cd.value[n++].set(fx, -0.05, fz).normalize(); };
  if (P.vehicle) add(P.vehicle);
  for (const v of G.vehicles) if (n < VOL_C && v.ai && v.g.visible && v !== P.vehicle && v.type !== 'cart' && Math.abs(v.pos.x - cam.position.x) < 60 && Math.abs(v.pos.z - cam.position.z) < 60) add(v);
  for (; n < VOL_C; n++) U.cp.value[n].w = 0;
}

// ---------- scattered ground cover: grass on the lawns, pebbles on desert and beach ----------
// One pool of instances per kind follows the player. A cell's contents depend only on where it is, so a blade is in the
// same place every time you come back. What counts as lawn is read off the built geometry (paths and pools punch holes).
const SC = { grids: [], pools: [], x: 1e9, z: 1e9 };
function lawnGrid(x0, z0, w, h) { const k = 0.5, W = Math.ceil(w / k), H = Math.ceil(h / k); const g = { x0, z0, k, W, H, d: new Uint8Array(W * H), y: 0 }; SC.grids.push(g); return g; }
function scanLawns() { // before the batches become meshes
  lawnGrid(60, -400, 390, 800); lawnGrid(NC.EVIL[0] - 5, NC.RZ + 5, NC.EVIL[1] - NC.EVIL[0] + 10, 95);
  const tri = (p, i, val, pad) => { const ax = p[i], az = p[i + 2], bx = p[i + 3], bz = p[i + 5], cx = p[i + 6], cz = p[i + 8], ar = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(ar) < 1e-4) return;
    const mx = Math.min(ax, bx, cx) - pad, Mx = Math.max(ax, bx, cx) + pad, mz = Math.min(az, bz, cz) - pad, Mz = Math.max(az, bz, cz) + pad, eps = pad * 3 / Math.sqrt(Math.abs(ar));
    for (const g of SC.grids) { if (Mx < g.x0 || mx > g.x0 + g.W * g.k || Mz < g.z0 || mz > g.z0 + g.H * g.k) continue;
      for (let j = Math.max(0, Math.ceil((mz - g.z0) / g.k)); j < g.H && g.z0 + j * g.k <= Mz; j++) for (let q = Math.max(0, Math.ceil((mx - g.x0) / g.k)); q < g.W && g.x0 + q * g.k <= Mx; q++) { const x = g.x0 + q * g.k, z = g.z0 + j * g.k;
        const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / ar, v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / ar, t = 1 - u - v; if (u >= -eps && v >= -eps && t >= -eps) g.d[j * g.W + q] = val; } } };
  const pass = (kinds, val, pad) => { for (const key in BATCH) { const { kind, b } = BATCH[key]; if (!kinds.includes(kind)) continue; const p = b.p; for (let i = 0; i < p.length; i += 9) if (b.n[i + 1] > 0.9 && p[i + 1] > 0.05 && p[i + 1] < 1.2) tri(p, i, val, pad); } };
  pass(['grass'], 1, 0); pass(['plain', 'tile', 'curb', 'road'], 0, 0.3);
  const l = WD.lagoonE; if (l) for (const g of SC.grids) for (let i = 0; i < g.d.length; i++) if (g.d[i]) { const x = g.x0 + (i % g.W) * g.k, z = g.z0 + Math.floor(i / g.W) * g.k; if (((x - l.x) / 41) ** 2 + ((z - l.z) / 59) ** 2 < 1) g.d[i] = 0; }
}
const lawnAt = (x, z) => { for (const g of SC.grids) { const i = Math.round((x - g.x0) / g.k), j = Math.round((z - g.z0) / g.k); if (i >= 0 && j >= 0 && i < g.W && j < g.H) return g.d[j * g.W + i] === 1; } return false; };
const stonyAt = (x, z) => z < -1040 ? z > NC.SHORE + 1.5 && z < NC.RZ - 9 && !(x > NC.EVIL[0] && x < NC.EVIL[1]) && x < NC.ALEX : z < -450 && Math.abs(x - NC.DX) > 8.5 && Math.abs(x - NC.DX) < 130;
const cellHash = (i, j, k) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 982451653); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function initScatter(scene) {
  const L = new Leafy(), tip = lin('#a9cf72'), foot = lin('#5b8a3a'), N = V3(0, 1, 0);
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 0.03 + k * 0.014, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.008, h = 0.055 + (k * 37 % 5) * 0.012, dx = Math.cos(a * 1.7) * w, dz = Math.sin(a * 1.7) * w, lx = Math.cos(a) * 0.03, lz = Math.sin(a) * 0.03;
    L.v(V3(x - dx, 0, z - dz), N, [0, 0], foot); L.v(V3(x + dx, 0, z + dz), N, [1, 0], foot); L.v(V3(x + lx, h, z + lz), N, [0.5, 1], tip); }
  const near = (m, R0) => { m.onBeforeCompile = sh => { sh.uniforms.uT = FLORA.uT; sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 ip = instanceMatrix[3].xyz; float f = 1.0 - smoothstep(${(R0 * 0.62).toFixed(1)}, ${(R0 * 0.97).toFixed(1)}, distance(ip.xz, (inverse(viewMatrix))[3].xz)); transformed *= f; ${R0 < 25 ? 'transformed.x += sin(uT * 1.8 + ip.x * 0.7 + ip.z * 0.4) * position.y * 0.22;' : ''} }`); }; m.customProgramCacheKey = () => 'scatter' + R0; return m; };
  const pool = (geo, mat, R0, step, at, fill) => { const n = Math.ceil(2 * R0 / step) ** 2, im = new THREE.InstancedMesh(geo, near(mat, R0), n); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.layers.set(1); im.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(im); SC.pools.push({ im, R0, step, at, fill }); };
  const e = new THREE.Euler(), c = new THREE.Color();
  pool(L.geo(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), GQ.coarse ? 12 : 20, 0.3, lawnAt, (i, j, m, x, z) => { const s = 0.8 + cellHash(i, j, 3) * 0.5; m.compose(_bp.set(x, Math.max(0.1, groundY(x, z)), z), _bq.setFromEuler(e.set(0, cellHash(i, j, 4) * 6.28, 0)), _bs.set(s, s, s)); const st = Math.floor(z) & 1 ? 0.92 : 1.06, v = st * (0.9 + cellHash(i, j, 5) * 0.2); return c.setRGB(v, v, v * 0.95); });
  pool(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial(), GQ.coarse ? 22 : 34, 0.95, stonyAt, (i, j, m, x, z) => { if (cellHash(i, j, 6) < 0.45) return null; const s = 0.03 + cellHash(i, j, 3) ** 4 * 0.24; m.compose(_bp.set(x, z < -1040 ? 0.0 : -0.06, z), _bq.setFromEuler(e.set(cellHash(i, j, 7) * 3, cellHash(i, j, 4) * 6.28, 0)), _bs.set(s, s * 0.6, s * (0.7 + cellHash(i, j, 8) * 0.6))); const v = 0.65 + cellHash(i, j, 5) * 0.4; return z < -1040 ? c.setRGB(v, v * 0.95, v * 0.88) : c.setRGB(v * 0.78, v * 0.66, v * 0.5); });
}
function updateScatter() {
  const on = RD.high, x = cam.position.x, z = cam.position.z; for (const p of SC.pools) p.im.visible = on; if (!on || Math.hypot(x - SC.x, z - SC.z) < 1.5) return; SC.x = x; SC.z = z;
  for (const p of SC.pools) { const { im, R0, step } = p; let n = 0; const max = im.instanceMatrix.count;
    for (let i = Math.floor((x - R0) / step); i <= (x + R0) / step; i++) for (let j = Math.floor((z - R0) / step); j <= (z + R0) / step; j++) {
      const px = (i + cellHash(i, j, 1)) * step, pz = (j + cellHash(i, j, 2)) * step; if ((px - x) ** 2 + (pz - z) ** 2 > R0 * R0 || !p.at(px, pz) || n >= max) continue;
      const col = p.fill(i, j, _bm, px, pz); if (!col) continue; im.setMatrixAt(n, _bm); im.setColorAt(n++, col); }
    im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
}

// ---------- per frame ----------
function initGfx(scene) { GQ.env = RD.env; initReflection(scene); initScatter(scene); pbrSwap(scene); }
function setGfx(scene) { GQ.level = 0; GQ.slow = 0; GQ.n = 0; pbrSwap(scene); applyQuality(renderer); }
function drawFrame() { if (RF.rt) { updateScatter(); renderReflection(); } renderer.render(scene, cam); }
function gfxGovern(ms) { // sustained low frame rate: volumetrics go first, then reflections, then resolution
  if (!GQ.auto || !RD.high || GQ.level > 2 || document.hidden || ms > 400) return;
  if (++GQ.n < 120) return; GQ.slow = lerp(GQ.slow || ms, ms, 0.03);
  if (GQ.slow > 36 && GQ.n > 240) { GQ.level++; GQ.n = 0; GQ.slow = 0; applyQuality(renderer); }
}
