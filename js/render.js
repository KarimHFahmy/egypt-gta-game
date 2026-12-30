'use strict';
// ---------- rendering: sky dome, water, post effects, contact shadows, light pools ----------
// Pipeline (three r187): scene -> HDR half-float target (MSAA) -> bloom -> colour grade -> ACES tone mapping -> sRGB.
// shared by every surface that mirrors the scene: water and wet asphalt (js/gfx.js renders the mirror)
const GFX_U = { uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uNoise: { value: null } };
const RD = { sky: null, waters: [], bloom: null, grade: null, blobs: null, pools: null, beams: null, high: true };

// Sky: gradient dome + sun disc and glow (HDR, so bloom picks up the sun) + moon + stars.
function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, hz: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, night: { value: 0 }, haze: { value: 1 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 top, hz, ground, sunCol, sunDir; uniform float night, haze; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(hz, top, pow(clamp(h, 0.0, 1.0), 0.42));
        col = mix(col, ground, smoothstep(0.0, -0.10, h));
        float sd = max(dot(d, sunDir), 0.0), above = smoothstep(-0.06, 0.04, sunDir.y);
        col += sunCol * (pow(sd, 6.0) * 0.22 * haze + pow(sd, 48.0) * 0.55) * above;
        col += sunCol * smoothstep(0.99935, 0.99965, sd) * 14.0 * above;
        float md = max(dot(d, -sunDir), 0.0);
        col += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99955, 0.9998, md) * 2.5 + pow(md, 60.0) * 0.08) * night;
        vec3 sp = floor(d * 320.0); float s = hash(sp);
        col += vec3(step(0.9972, s) * night * smoothstep(0.03, 0.3, h) * (0.4 + 1.2 * hash(sp + 1.7)));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 16), mat);
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m); RD.sky = m; return m;
}

// Water: analytic ripples, fresnel sky reflection, sun glitter, scene fog.
function waterMat(o = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, deep: { value: new THREE.Color(o.deep || '#1f6f7c') }, sky: { value: new THREE.Color('#9cc9e0') }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: new THREE.Color(1, 1, 1) }, amp: { value: o.amp ?? 1 }, scale: { value: o.scale ?? 1 }, lights: { value: 0 }, dayK: { value: 1 }, glow: { value: o.glow ?? 0.12 },
    }]),
    vertexShader: `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float time, amp, scale, lights, dayK, glow, uReflOn; uniform vec3 deep, sky, sunDir, sunCol; uniform sampler2D uRefl; uniform mat4 uReflM; varying vec3 vW;
      #include <fog_pars_fragment>
      vec2 wv(vec2 p, vec2 d, float k, float s, float a){ float ph = dot(d, p) * k + time * s; return -a * k * cos(ph) * d; }
      void main(){
        vec2 p = vW.xz * scale;
        vec2 g = wv(p, normalize(vec2(1.0, 0.35)), 0.9, 1.2, 0.05) + wv(p, normalize(vec2(-0.4, 1.0)), 1.7, 1.9, 0.03)
               + wv(p, normalize(vec2(0.8, -0.6)), 3.1, 2.6, 0.016) + wv(p, normalize(vec2(-0.9, -0.2)), 5.3, 3.4, 0.008);
        float fd = length(cameraPosition - vW), fk = amp / (1.0 + fd * 0.012); // calmer far away: no sub-pixel ripples to alias
        vec3 n = normalize(vec3(g.x * fk, 1.0, g.y * fk));
        vec3 v = (cameraPosition - vW) / fd;
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec4 rp = uReflM * vec4(vW, 1.0); vec2 ruv = rp.xy / rp.w + vec2(n.x, n.z) * vec2(0.35, 0.55) / (1.0 + fd * 0.02);
        vec3 mir = mix(sky, min(textureLod(uRefl, ruv, 0.8).rgb, vec3(10.0)), uReflOn);
        vec3 col = mix(deep * mix(glow, 1.0, dayK), mir, 0.12 + 0.8 * fres); // the body colour is lit water: it fades with daylight
        float spec = pow(max(dot(reflect(-sunDir, n), v), 0.0), 220.0) * smoothstep(-0.02, 0.1, sunDir.y);
        col += sunCol * spec * 6.0;
        // night: the skyline's lights reflected in the ripples. Only reflections that graze the horizon pick them up,
        // so they stretch into vertical streaks toward the viewer instead of tiling the surface.
        vec3 rf = reflect(-v, n); float band = smoothstep(0.0, 0.025, rf.y) * (1.0 - smoothstep(0.05, 0.2, rf.y));
        float az = atan(rf.x, rf.z), lamp = pow(max(0.0, sin(az * 38.0 + 0.4) * sin(az * 13.0 + 1.3)), 10.0);
        col += vec3(1.0, 0.74, 0.42) * lights * band * (0.08 + 1.4 * lamp) * (1.0 - 0.7 * uReflOn);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
    fog: true,
  });
  mat.uniforms.uRefl = GFX_U.uRefl; mat.uniforms.uReflM = GFX_U.uReflM; mat.uniforms.uReflOn = GFX_U.uReflOn;
  RD.waters.push(mat); return mat;
}

// Post: bloom only catches HDR highlights (sun, lit windows, signs, lamps, headlights), then a light grade + vignette.
function setupPost(renderer) {
  const w = innerWidth, h = innerHeight;
  RD.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.6, 0.92);
  RD.grade = new THREE.ShaderPass({
    uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, sat: { value: 1.08 }, vig: { value: 0.32 }, lift: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec3 tint; uniform float sat, vig, lift; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, sat) * tint + lift;
        float r = length((vUv - 0.5) * vec2(1.15, 1.0));
        c *= mix(1.0, 1.0 - vig, smoothstep(0.32, 0.85, r));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  makeVolPass(); applyQuality(renderer);
}
function applyQuality(renderer) {
  const coarse = matchMedia('(pointer:coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, RD.high ? (GQ.level > 2 ? 1 : coarse ? 1.5 : 1.75) : 1));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setEffects(RD.high ? (volOn() ? [RD.vol, RD.bloom, RD.grade] : [RD.bloom, RD.grade]) : [RD.grade]);
  if (sun) { const s = RD.high ? 2048 : 1024; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } }
}

// Contact shadows under every car and person, and warm light pools under street lamps: two instanced draw calls.
function makeBlobs(scene, n) {
  const tex = blobTex();
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: tex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.alphaMap.colorSpace = THREE.NoColorSpace;
  const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; im.count = 0; im.renderOrder = 1; scene.add(im); RD.blobs = im;
}
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function updateBlobs(list, cx, cz) {
  const im = RD.blobs; if (!im) return; let i = 0;
  for (const [x, z, yaw, w, l, y] of list) {
    if (i >= im.instanceMatrix.count) break;
    if (Math.abs(x - cx) > 90 || Math.abs(z - cz) > 90) continue;
    _bq.setFromAxisAngle(_UP, yaw); _bp.set(x, y + 0.05, z); _bs.set(w, 1, l); _bm.compose(_bp, _bq, _bs); im.setMatrixAt(i++, _bm);
  }
  im.count = i; im.instanceMatrix.needsUpdate = true;
}
// Headlight beams on the road for traffic at night: one additive instanced draw call, a soft fan per car.
function beamTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), d = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const t = y / 127, half = 0.32 + 0.18 * Math.pow(t, 0.6), u = Math.abs(x - 31.5) / 32 / half;
    const v = u >= 1 ? 0 : Math.pow(1 - u * u, 1.2) * Math.pow(1 - t, 1.25) * Math.min(1, t * 7);
    const i = (y * 64 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v * 255; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
function makeBeams(scene, n) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.86, 0.62), alphaMap: beamTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; im.count = 0; im.renderOrder = 2; scene.add(im); RD.beams = im;
}
// list entries: [x, z, yaw, noseOffset, y, width, length]
function updateBeams(list, cx, cz, a) {
  const im = RD.beams; if (!im) return; im.material.opacity = a; let i = 0;
  if (a > 0.01) for (const [x, z, yaw, n, y, w, l] of list) {
    if (i >= im.instanceMatrix.count) break;
    if (Math.abs(x - cx) > 110 || Math.abs(z - cz) > 110) continue;
    const o = n + l * 0.5 - 0.3; _bq.setFromAxisAngle(_UP, yaw); _bp.set(x + Math.sin(yaw) * o, y + 0.07, z + Math.cos(yaw) * o); _bs.set(w, 1, l); _bm.compose(_bp, _bq, _bs); im.setMatrixAt(i++, _bm);
  }
  im.count = i; im.instanceMatrix.needsUpdate = true;
}
function poolTex() { // gaussian falloff so pools melt into the pavement
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const r = Math.hypot(x - 63.5, y - 63.5) / 64, v = r >= 1 ? 0 : Math.exp(-r * r * 4.5) * (1 - r * r);
    const i = (y * 128 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v * 255; d.data[i + 3] = 255; // alphaMap reads G
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
function makePools(scene, pts) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', alphaMap: poolTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.alphaMap.colorSpace = THREE.NoColorSpace;
  const im = new THREE.InstancedMesh(g, m, pts.length);
  const AX = new THREE.Vector3(0, 0, 1); // pools on a bridge lie along its slope
  pts.forEach(([x, z, y, s], i) => { const k = Math.abs(x) < 50 && y > 0.3 ? Math.atan((groundY(x + 2, z) - groundY(x - 2, z)) / 4) : 0; _bm.compose(_bp.set(x, y + 0.1, z), _bq.setFromAxisAngle(AX, k), _bs.set(s, 1, s)); im.setMatrixAt(i, _bm); });
  im.instanceMatrix.needsUpdate = true; scene.add(im); RD.pools = im; return im;
}

// Reflection map for car paint and glass: the daytime sky, a dusty ground and a ring of building silhouettes,
// pre-filtered once with PMREM. Its strength follows the time of day (setActorEnvLevel).
function makeEnvMap(renderer) {
  const main = RD.sky, sc = new THREE.Scene(), sky = makeSky(sc), u = sky.material.uniforms;
  u.top.value.set('#4f86c6'); u.hz.value.set('#e4e2d8'); u.ground.value.set('#7d6d58'); u.sunDir.value.set(0.45, 0.62, 0.3).normalize(); u.sunCol.value.setRGB(1, 0.93, 0.8); u.haze.value = 1;
  const mat = new THREE.MeshBasicMaterial({ color: '#5a5048' });
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, h = 30 + (i * 37 % 11) * 9, m = new THREE.Mesh(new THREE.BoxGeometry(70, h, 20), mat); m.position.set(Math.cos(a) * 260, h / 2 - 8, Math.sin(a) * 260); m.lookAt(0, h / 2 - 8, 0); sc.add(m); }
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0.02, 0.5, 4000);
  pm.dispose(); sky.geometry.dispose(); sky.material.dispose(); RD.sky = main;
  return rt.texture;
}
