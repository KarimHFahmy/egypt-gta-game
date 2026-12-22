'use strict';
// ---------- people: realistic characters ----------
// Bodies, faces, hair and clothes come from the MakeHuman project's CC0 assets; tools/people fits them to five body
// types and tailors the galabeyas, abayas, headscarves, caps and beards. Everything shares one texture sheet and one
// material. A person is assembled here from parts (face, arms, top, trousers, shoes, hair, extras) into a single
// skinned mesh, tinted per part, with three levels of detail stored one after another in the index buffer.
const PPL = { ok: false, meta: null, part: new Map(), mat: null, near: 7, mid: 20 };
const PPAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16, 5, 5, 5, 5]; // the 18 game bones plus jaw, eyelids, two eyes
const PNB = PPAR.length;

function loadPeople(base = '') {
  const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory || 8) < 4 || renderer.capabilities.maxTextureSize < 4096;
  if (small) { PPL.near = 5; PPL.mid = 13; }
  const script = new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + 'js/people-data.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const tex = (f, srgb) => new Promise((ok, no) => new THREE.TextureLoader().load(base + 'assets/people/' + f, t => {
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); ok(t); }, undefined, no));
  return Promise.all([script, tex(small ? 'people-2k.webp' : 'people-4k.webp', true), small ? null : tex('people-n.webp', false)]).then(([, map, nrm]) => {
    const D = window.PEOPLE_DATA, bin = atob(D.bin), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    window.PEOPLE_DATA = null; const B = u8.buffer;
    for (const p of D.meta.parts) PPL.part.set(p.n, { k: p.k, n: p.v, p: new Int16Array(B, p.p, p.v * 3), q: new Int8Array(B, p.q, p.v * 3), u: new Uint16Array(B, p.u, p.v * 2), j: new Uint8Array(B, p.j, p.v * 4),
      w: new Uint8Array(B, p.w, p.v * 4), a: p.a !== undefined ? new Uint8Array(B, p.a, p.v) : null, l: p.l.map(([o, n]) => new Uint16Array(B, o, n)) });
    PPL.meta = D.meta; for (const h of D.meta.heads) h.bi = D.meta.bodies.findIndex(b => b.name === h.body);
    PPL.mat = peopleMat(map, nrm); PPL.ok = true;
  });
}

function peopleMat(map, nrm) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  if (nrm) m.normalScale.set(0.9, -0.9);
  // vertex colours are stored as sqrt(colour / 2) so dark cloth keeps its steps and pale cloth can lift the grey sheet
  m.userData.patch = sh => {
    sh.uniforms.uGlow = NIGHT_U.uGlow;
    sh.vertexShader = 'attribute float kind;\nvarying float vKind;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = color.rgb * color.rgb * 2.0; vKind = kind;');
    sh.fragmentShader = 'varying float vKind; uniform float uGlow;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        bool isSkin = abs(vKind - 1.0) < 0.3, isHair = abs(vKind - 2.0) < 0.3, isEye = abs(vKind - 3.0) < 0.3, isShoe = vKind > 3.6;
        if (isHair) { vec2 px = fwidth(vMapUv) * vec2(textureSize(map, 0)); diffuseColor.a *= 1.0 + 0.22 * max(0.0, log2(max(px.x, px.y))); } else diffuseColor.a = 1.0;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = isSkin ? 0.56 : isHair ? 0.52 : isEye ? 0.06 : isShoe ? 0.45 : 0.9;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse *= 1.22;
          { float city = smoothstep(-480.0, -430.0, cameraPosition.z); vec3 lampC = mix(vec3(1.0, 0.62, 0.34), vec3(0.72, 0.8, 1.0) * 0.8, smoothstep(60.0, 110.0, cameraPosition.x)); // street light, as on the walls behind them
            reflectedLight.indirectDiffuse += diffuseColor.rgb * lampC * (uGlow * city * (0.42 + 0.35 * clamp((vec4(normal, 0.0) * viewMatrix).y, 0.0, 1.0) + 0.5 * rim)); }
          if (isSkin) { // light scatters through skin: warmer, softer shading and a faint red edge
            reflectedLight.indirectDiffuse *= vec3(1.10, 1.0, 0.95); reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * vec3(0.55, 0.16, 0.10) * rim;
            reflectedLight.directDiffuse += reflectedLight.directDiffuse * vec3(0.10, 0.015, 0.0); reflectedLight.directSpecular *= 0.75;
          } else if (vKind < 0.5) reflectedLight.indirectDiffuse *= 1.0 + 0.6 * rim; // cloth fuzz
        }`);
  };
  m.onBeforeCompile = m.userData.patch; m.customProgramCacheKey = () => 'people' + (nrm ? 1 : 0);
  return m;
}

// ---------- assembling one person ----------
const srgbLin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
function pickHead(o, body, fem) {
  const H = PPL.meta.heads; if (o.head !== undefined) return H[o.head];
  return mpick(H.filter(h => h.body === body && !(o.long && !h.hair.length)));
}
function makeHuman(o) {
  const M = PPL.meta, fem = !!(o.hijab || o.long || o.dress || o.fem), hairC = o.hair || '#1a120c', hl = col(hairC), grey = !fem && Math.abs(hl.r - hl.b) < 0.12 && hl.g > 0.15;
  let body = fem ? (o.belly || (o.hijab && o.galabeya) ? 'F1' : 'F0') : o.belly ? 'M1' : grey || o.old ? 'M2' : 'M0';
  if (o.head !== undefined) body = M.heads[o.head].body;
  const head = pickHead(o, body, fem), hn = head.name, bod = M.bodies[head.bi], J = bod.J, sk = M.skins[head.skin], has = n => PPL.part.has(n);
  const list = [], add = (n, tint, k = 1) => { const p = PPL.part.get(n); if (p) list.push([p, tint, k, n]); };
  // skin: the texture's own tone is shifted to the wanted one
  const skinT = col(o.skin || (fem ? mpick(SKIN.slice(1)) : mpick(SKIN))), st = [skinT.r / srgbLin(sk.mean[0]), skinT.g / srgbLin(sk.mean[1]), skinT.b / srgbLin(sk.mean[2])].map(v => clamp(0.1 + v * 0.9, 0.3, 1.4));
  const shirt = o.shirt || '#8a8a8a', pants = o.pants || '#33363d', robe = !!o.galabeya || (o.dress && (!o.skirt || o.skirt === shirt)), skirt = o.dress && !robe;
  let top = robe ? 'robe' : o.top, bot = robe ? 'robe' : skirt ? 'skirt' : o.shorts ? 'shorts' : o.bot;
  if (!top) top = fem ? (o.hijab || o.longSleeve ? 'shirt' : mpick(['tee', 'shirt'])) : o.tie || o.suit ? 'suit' : o.longSleeve ? mpick(['shirt', 'jacket', 'dress', 'dress']) : 'tee';
  if (!has(`${body}.top.${top}`) && !robe) top = has(`${body}.top.tee`) ? 'tee' : 'shirt';
  if (!bot) bot = fem ? 'jeans' : top === 'suit' ? 'slacks' : top === 'dress' ? 'chinos' : 'jeans';
  if (!robe && !has(`${body}.bot.${bot}`)) bot = 'jeans';
  if (robe) add(`${body}.robe`, shirt, 1.22);
  else { add(`${body}.top.${top}`, shirt, fem ? 1.75 : 1.4); add(`${body}.bot.${bot}`, bot === 'skirt' ? (o.skirt || pants) : pants, bot === 'jeans' || bot === 'shorts' ? 2.1 : 1.35); }
  add(`${body}.arms.${top}`, st); add(`${body}.legs.${bot}`, st);
  const white = col(o.shoes || '#262422').getHSL({}).l > 0.5, shoe = fem ? (white ? 'shoes05' : 'shoes01') : white ? mpick(['shoes05', 'shoes06']) : o.galabeya || top === 'suit' || top === 'dress' ? mpick(['shoes01', 'shoes03']) : mpick(['shoes01', 'shoes05', 'shoes06']);
  add(`${body}.shoes.${shoe}`, o.shoes || '#262422', 1.7);
  add(`${hn}.${o.hijab ? 'faceh' : 'face'}`, st); add(`${hn}.eyes`, '#ffffff'); add(`${hn}.brows`, fem ? '#5a4030' : hairC, 1.5); add(`${hn}.lash`, '#ffffff');
  const hs = o.hijab ? 'none' : o.hairStyle || (o.long ? 'long' : 'short'), cap = o.cap ? (o.capKind === 'baseball' ? 'cap' : 'taqiyah') : null;
  if (o.hijab) add(`${hn}.hijab`, o.hijab, 1.25);
  else if (!cap && hs !== 'none' && hs !== 'shaved' && hs !== 'bald') { const h = head.hair, w = hs === 'gel' ? 'short04' : hs === 'curly' ? 'short02' : null; add(`${hn}.hair.${h.includes(w) ? w : hs === 'short' || hs === 'long' ? h[0] : mpick(h)}`, hairC, 1.9); }
  else if (cap && fem && head.hair.length) add(`${hn}.hair.${head.hair[0]}`, hairC, 1.9);
  if (cap) add(`${hn}.${cap}`, o.cap, 1.25);
  if (o.beard) add(`${hn}.beard`, mixc(hairC, '#6b5644', 0.25), 1.6); else if (o.mustache) add(`${hn}.moustache`, mixc(hairC, '#6b5644', 0.2), 1.6);
  // carried and worn extras, built from simple shapes and placed on this body's own measurements
  const X = new RigGeo(), E = head.eyeL, nz = Math.max(head.nose[2] - 0.016, E[2] + 0.022);
  if (o.glasses) {
    const dark = '#0b0b0c', rr = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r * 0.6); s.quadraticCurveTo(x, y, x - r * 0.6, y); s.lineTo(-x + r * 0.6, y); s.quadraticCurveTo(-x, y, -x, y - r * 0.6); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
    for (const s of [1, -1]) {
      X.add(cg('lens2', () => new THREE.ExtrudeGeometry(rr(0.056, 0.044, 0.018), { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1, curveSegments: 5 })), BN.head, o.lens || '#0c0c10', [s * 0.0335, E[1] - 0.005, nz - 0.003], [0.06, s * 0.16, 0]);
      X.add(BOX(), BN.head, dark, [s * (head.ear * 0.84), E[1] + 0.004, (nz + J[5][2]) / 2 - 0.004], [0.02, s * -0.12, 0], [0.003, 0.005, nz - J[5][2]]); }
    X.add(BOX(), BN.head, dark, [0, E[1] + 0.004, nz + 0.001], null, [0.018, 0.005, 0.004]);
  }
  if (cap === 'cap') X.add(cg('visor', () => { const g = new THREE.CylinderGeometry(1, 1, 0.05, 18, 1, false, -Math.PI / 2, Math.PI); return g; }), BN.head, o.cap, [0, E[1] + 0.050, head.nose[2] - 0.050], [0.2, 0, 0], [0.082, 0.1, 0.088]);
  const rod = (bone, a, b, r, c) => { const d = _v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), e = _e.setFromQuaternion(_q.setFromUnitVectors(_v2.set(0, 1, 0), d.normalize())); X.add(CYL(1, 1, 1, 5), bone, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], [r, len, r]); };
  if (o.bag) { const hx = J[12][0] + 0.125, by = J[1][1] + 0.04, sh = [J[6][0] - 0.05, J[6][1] + 0.075, -0.005];
    X.add(RBOX(0.09, 0.2, 0.27, 0.03), BN.hips, o.bag, [hx + 0.03, by, 0.02]); X.add(RBOX(0.012, 0.1, 0.22, 0.005), BN.hips, shade(o.bag, 0.65), [hx + 0.076, by + 0.04, 0.02]);
    for (const z of [0.1, -0.08]) rod(BN.chest, sh, [hx + 0.04, by + 0.09, 0.02 + z], 0.006, shade(o.bag, 0.7)); }
  if (o.phone) { X.add(RBOX(0.012, 0.145, 0.072, 0.005), BN.hdR, '#101216', [J[11][0] + 0.012, J[11][1] - 0.075, J[11][2] + 0.03], [0.1, 0, 0]); }
  if (o.whistle) X.add(CYL(0.008, 0.008, 0.05, 6), BN.chest, '#c9c9c9', [0.02, J[3][1], 0.14]);

  const geo = mergePerson(list, X, sk, o), bones = PPAR.map((par, i) => { const b = new THREE.Bone(), q = par < 0 ? [0, 0, 0] : J[par]; b.position.set(J[i][0] - q[0], J[i][1] - q[1], J[i][2] - q[2]); return b; });
  PPAR.forEach((par, i) => { if (par >= 0) bones[par].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(geo, PPL.mat); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.45); mesh.castShadow = true;
  const L = geo.userData.lod, pick = (cam, far) => { const e = mesh.matrixWorld.elements, c = cam.matrixWorld.elements, d = Math.hypot(e[12] - c[12], e[13] + 0.9 - c[13], e[14] - c[14]) * (cam.fov || 60) / 60; const l = L[Math.min(2, (d < PPL.near ? 0 : d < PPL.mid ? 1 : 2) + far)]; geo.setDrawRange(l[0], l[1]); };
  mesh.onBeforeRender = (r, s, cam) => pick(cam, 0); mesh.onBeforeShadow = (r, ob, cam) => pick(cam, 1);
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(mesh); g.scale.setScalar(o.height || MR(0.965, 1.035));
  const idle = o.idle || (o.phone ? 'phone' : o.galabeya && o.mustache && Math.random() < 0.45 ? 'back' : !robe && Math.random() < 0.2 ? 'pockets' : 'stand');
  const p = { g, mesh, b: bones, legs: [bones[BN.thL], bones[BN.thR]], arms: [bones[BN.uaL], bones[BN.uaR]], wide: (body === 'M1' ? 0.09 : fem ? 0.02 : 0.03) + (robe ? 0.03 : 0), hy: J[1][1], face: { t: MR(0.5, 4), ex: 0, ey: 0, et: 0 },
    ph: MR(0, 6), amp: 0, run: 0, t: MR(0, 100), seed: MR(0, 6), idle, gk: idle, gPrev: idle, gx: 1, look: 0, lookTilt: 0, human: true, body,
    carry: o.phone ? 'phone' : o.bag && fem ? 'bag' : idle === 'pockets' ? 'pockets' : null, robe: robe || skirt, swag: o.swag ?? MR(0.8, 1.25), Q: new Float32Array(NBONE * 3), Q2: new Float32Array(NBONE * 3), bob: 0 };
  animPerson(p, 0, {});
  return p;
}
function mergePerson(list, X, sk, o) {
  const S = PPL.meta.size, xn = X.P.length / 3; let n = xn; for (const [p] of list) n += p.n;
  const P = new Float32Array(n * 3), N = new Int8Array(n * 4), U = new Uint16Array(n * 2), C = new Uint8Array(n * 4), K = new Uint8Array(n), Ji = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
  const nl = [0, 1, 2].map(l => list.reduce((a, [p]) => a + p.l[l].length, xn)), I = new Uint32Array(nl[0] + nl[1] + nl[2]), at = [0, nl[0], nl[0] + nl[1]], lod = nl.map((c, i) => [at[i], c]); let v = 0;
  const enc = c => Math.round(255 * Math.sqrt(clamp(c / 2, 0, 1)));
  const print = o.print && PPL.meta.tee[o.print], t0 = PPL.meta.tee.plain;
  for (const [p, tint, k, name] of list) {
    const c = Array.isArray(tint) ? tint : [col(tint).r * k, col(tint).g * k, col(tint).b * k], r = enc(c[0]), g = enc(c[1]), b = enc(c[2]);
    let ox = 0, oy = 0, sx = 1, sy = 1;
    if (p.k === 1) { const q = name.includes('.face') ? sk.h : sk.b; ox = q[0] / S * 65535; oy = q[1] / S * 65535; sx = q[2] / S; sy = q[3] / S; }
    else if (print && name.endsWith('.top.tee') && !name.startsWith('F')) { ox = (print[0] - t0[0]) / S * 65535; oy = (print[1] - t0[1]) / S * 65535; }
    for (let i = 0; i < p.n; i++) {
      const d = v + i; P[d * 3] = p.p[i * 3] / 16000; P[d * 3 + 1] = p.p[i * 3 + 1] / 16000; P[d * 3 + 2] = p.p[i * 3 + 2] / 16000;
      N[d * 4] = p.q[i * 3]; N[d * 4 + 1] = p.q[i * 3 + 1]; N[d * 4 + 2] = p.q[i * 3 + 2]; U[d * 2] = ox + p.u[i * 2] * sx; U[d * 2 + 1] = oy + p.u[i * 2 + 1] * sy;
      C[d * 4] = r; C[d * 4 + 1] = g; C[d * 4 + 2] = b; C[d * 4 + 3] = p.a ? p.a[i] : 255;
    }
    K.fill(p.k, v, v + p.n); Ji.set(p.j, v * 4); W.set(p.w, v * 4);
    for (let l = 0; l < 3; l++) { const s = p.l[l]; let a = at[l]; for (let i = 0; i < s.length; i++) I[a++] = s[i] + v; at[l] = a; }
    v += p.n;
  }
  const wu = PPL.meta.white; for (let i = 0; i < xn; i++) { const d = v + i; for (let j = 0; j < 3; j++) { P[d * 3 + j] = X.P[i * 3 + j]; N[d * 4 + j] = X.N[i * 3 + j] * 127; C[d * 4 + j] = enc(X.C[i * 3 + j]); } C[d * 4 + 3] = 255; U[d * 2] = wu[0] * 65535; U[d * 2 + 1] = wu[1] * 65535; K[d] = 4;
    for (let j = 0; j < 4; j++) { Ji[d * 4 + j] = X.I[i * 4 + j]; W[d * 4 + j] = X.W[i * 4 + j] * 255; } for (let l = 0; l < 3; l++) I[at[l] + i] = d; }
  const g = new THREE.BufferGeometry(), A = (nm, a, s, nz = false) => g.setAttribute(nm, new THREE.BufferAttribute(a, s, nz));
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const ib = new THREE.InterleavedBuffer(N, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
  A('uv', U, 2, true); A('color', C, 4, true); A('kind', K, 1); A('skinIndex', Ji, 4); A('skinWeight', W, 4, true);
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(I) : I, 1)); g.userData.lod = lod; g.setDrawRange(lod[1][0], lod[1][1]); return g;
}
// blinking, glancing about, and a jaw that moves while talking
function faceAnim(p, dt, k) {
  const f = p.face, b = p.b; f.t -= dt; if (f.t < -0.16) f.t = MR(1.8, 5.5); const bl = f.t < 0 ? Math.sin(clamp(-f.t / 0.16, 0, 1) * Math.PI) : 0;
  f.et -= dt; if (f.et < 0) { f.et = MR(0.6, 2.8); f.ex = MR(-0.22, 0.22); f.ey = MR(-0.05, 0.08); }
  const ex = clamp(p.look * 0.35, -0.3, 0.3) + (Math.abs(p.look) > 0.05 ? 0 : f.ex); b[20].rotation.set(f.ey, ex, 0); b[21].rotation.copy(b[20].rotation); b[19].rotation.x = bl * 0.42 + f.ey * 0.4;
  const talk = p.talking || k === 'talk' || k === 'angry'; b[18].rotation.x = talk ? 0.05 + 0.09 * Math.abs(Math.sin(p.t * 9 + p.seed) * Math.sin(p.t * 5.3)) : 0;
}
