'use strict';
const $ = id => document.getElementById(id);
const SAVE_KEY = 'masr-egypt-save-v1';
const DAY_LEN = 300;
const G = {
  money: 300, egypt: -30, health: 100, heat: 0, day: 1, dayT: 0.29, priceIdx: 1, usd: 49.6, done: [], flags: {}, stats: { asked: 0, sayes: 0, hits: 0, earned: 0 },
  started: false, paused: true, zone: null, vehicles: [], peds: [], npcs: {}, time: 0, shake: 0, hurtT: 0, police: null, busted: 0, map: false,
};
let scene, cam, renderer, sun, hemi, clock, P;
const K = {}, TJ = { x: 0, y: 0 };
let camYaw = -Math.PI / 2, camPitch = 0.32, lastLook = -9, mouseDown = false;
const line = a => L.lang === 'ar' ? a[0] : a[1];
const price = b => b * G.priceIdx;
const RADIO = [STR.radioOff, { ar: 'مهرجانات FM', en: 'Mahraganat FM' }, { ar: 'Sahel Lo-fi', en: 'Sahel Lo-fi' }];

// ---------- setup ----------
async function init() {
  // canvas signs are drawn with the web fonts, so wait for them (briefly)
  try { await Promise.race([Promise.all(['48px Lalezar', '700 48px Cairo', '600 28px Cairo'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 3000))]); } catch (e) {}
  try { RD.high = localStorage.getItem('masr-egypt-gfx') !== 'fast'; } catch (e) {}
  const cv = $('c');
  // HDR pipeline: scene renders into a half-float MSAA target, bloom + grade run there, then ACES tone mapping to sRGB
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', outputBufferType: THREE.HalfFloatType });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 3200);
  scene.fog = new THREE.Fog('#d8c3a0', 80, 520);
  makeSky(scene);
  hemi = new THREE.HemisphereLight('#fff4e0', '#8a7350', 1.6); scene.add(hemi);
  sun = new THREE.DirectionalLight('#fff1d6', 3); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -SHADOW_R; sc.right = SHADOW_R; sc.top = SHADOW_R; sc.bottom = -SHADOW_R; sc.near = 1; sc.far = 520; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);
  makePlayerLights();
  setupPost(renderer);
  // people data downloads while the city is built; if it can't be had, the simple bodies take over
  const people = loadPeople().catch(e => console.warn('people data unavailable', e));
  buildWorld(scene);
  RD.env = makeEnvMap(renderer); setActorEnv(RD.env); makeBlobs(scene, 160); makeBeams(scene, 48); initGfx(scene); initFarTraffic(scene);
  clock = new THREE.Timer(); clock.connect(document);
  await Promise.race([people, new Promise(r => setTimeout(r, 45000))]);
  spawnAll();
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
  bindInput();
  applyLang();
  // compile every shader up front (in parallel where the GPU driver allows) so the first frames don't stall
  try { if (renderer.extensions.has('KHR_parallel_shader_compile')) await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 6000))]); else renderer.compile(scene, cam); } catch (e) {}
  $('loading').hidden = true; $('startBtns').hidden = false;
  if (loadSave()) $('btnCont').hidden = false;
  loop();
}

// ---------- spawning ----------
const EZ = {};
function spawnAll() {
  // player
  const pm = makePerson({ shirt: '#2f6db5', pants: '#2b3a55', hair: '#1a120c', hairStyle: 'short', skin: '#a86b45', idle: 'stand', height: 1, swag: 1.1, head: 0, top: 'tee' });
  P = { p: pm, g: pm.g, pos: V3(WD.pos.spawn.x, 0.15, WD.pos.spawn.z), yaw: -Math.PI / 2, vy: 0, y: 0, vehicle: null, ph: 0, down: 0 };
  scene.add(P.g); heroize(P.g, true);
  // parked vehicles the story uses
  const park = (t, x, z, y, o) => { const v = new Vehicle(scene, t, x, z, y, o); G.vehicles.push(v); return v; };
  park('toktok', -78, 3.4, Math.PI / 2, { color: '#b3202a' });
  for (const [x, z] of [[-172, -32], [-162, -32], [-152, -32], [-142, -48]]) park('microbus', x, z, 0);
  park('scooter', -140, 4.2, Math.PI / 2);
  park('cart', -300, 73.4, Math.PI / 2);
  park('taxi', -123.2, 40, 0);
  park('suv', 60, -28, Math.PI, { color: '#0d0d0d' });
  park('suv', 190, 3.2, Math.PI / 2, { color: '#ffffff' });
  park('golf', 142, -3.2, -Math.PI / 2);
  park('suv', WD.villa17.door.x, WD.villa17.door.z + WD.villa17.face * 11.2, Math.PI / 2, { color: '#f4f4f4' }); // the family car outside Villa 17
  // traffic
  EZ.masr = WD.edges.filter(e => e.a.zone === 'masr' && e.b.zone === 'masr');
  EZ.egypt = WD.edges.filter(e => e.a.zone === 'egypt' && e.b.zone === 'egypt');
  const types = [['toktok', .24], ['microbus', .2], ['taxi', .2], ['sedan', .24], ['cart', .05], ['scooter', .07]];
  const pickT = () => { let r = Math.random(); for (const [t, w] of types) { if ((r -= w) < 0) return t; } return 'sedan'; };
  for (let i = 0; i < 34; i++) aiCar(pickT(), 'masr', true);
  for (let i = 0; i < 9; i++) aiCar(Math.random() < .5 ? 'suv' : 'golf', 'egypt', true);
  // pedestrians
  for (let i = 0; i < 46; i++) { const p = new Ped(scene, 'masr'); G.peds.push(p); relocatePed(p, true); }
  // named characters
  const npc = (k, look, x, z, yaw) => { const n = new Ped(scene, 'masr', look); n.state = 'static'; n.pos.set(x, groundY(x, z), z); n.yaw = yaw; n.update(0); G.npcs[k] = n; return n; };
  const W = WD.pos;
  npc('salah', { head: 7, galabeya: true, shirt: '#6b5d4f', cap: '#e9e4d8', mustache: true, hair: '#ddd', skin: '#8d5a3b' }, W.ahwa.x + 2.2, W.ahwa.z + 0.9, Math.PI);
  npc('hamada', { head: 5, shirt: '#7a2e2e', pants: '#2d2d2d', mustache: true, hair: '#1a120c' }, W.station.x, W.station.z - 2, Math.PI);
  npc('fathy', { galabeya: true, shirt: '#e6e2d3', cap: '#ffffff', mustache: true }, W.koshary.x + 1.8, W.koshary.z - 1.5, Math.PI);
  npc('omhassan', { head: 13, hijab: '#1a1a1a', galabeya: true, shirt: '#3d2f4a', pants: '#3d2f4a' }, W.omhassan.x, W.omhassan.z, Math.PI);
  npc('abusamir', { head: 4, shirt: '#5d6d7e', pants: '#333', mustache: true, hair: '#555' }, W.abusamir.x, W.abusamir.z, 0);
  npc('soheir', { head: 14, hijab: '#c79a3b', galabeya: true, shirt: '#7b2d3b', pants: '#7b2d3b', bag: '#222' }, W.soheir.x, W.soheir.z, Math.PI);
  npc('reda', { head: 8, galabeya: true, shirt: '#a39272', cap: '#ffffff', mustache: true, hair: '#bbb' }, W.reda.x, W.reda.z, 0);
  npc('sayed', { galabeya: true, shirt: '#5d6d7e', cap: '#e9e4d8', mustache: true }, W.corn.x + 1.8, W.corn.z + 0.5, 0);
  const v17 = WD.villa17.door, nour = npc('nour', NOUR_LOOK, v17.x + 1.2, v17.z, WD.villa17.face > 0 ? 0 : Math.PI); nour.home = { x: nour.pos.x, z: nour.pos.z, yaw: nour.yaw };
  npc('yasmine', { head: 11, hair: '#b08850', long: true, glasses: true, shirt: '#ffffff', pants: '#e8e3d3', skin: '#d6a27a' }, W.club.x, W.club.z - 1.5, 0);
  const guard = { suit: true, hairStyle: 'gel', shirt: '#1f1f1f', pants: '#1f1f1f', hair: '#111', glasses: true };
  npc('guard_main', guard, 103.5, -10.5, -Math.PI / 2); npc('guard_service', guard, 103.5, 140, -Math.PI / 2); npc('guard_sahel', guard, NC.GATE - 9, NC.WALLZ - 3.5, 0);
  lifeSpawn();
  // markers
  makeMarkers();
}
function aiCar(type, zone, first) {
  const v = new Vehicle(scene, type, 0, 0, 0); v.ai = { zone }; G.vehicles.push(v);
  const look = zone === 'egypt' ? egyptLook() : type === 'cart' ? { galabeya: true, shirt: '#8a7a65', mustache: true, hair: '#222', hairStyle: 'bald', belly: true } : type === 'police' ? { shirt: '#f2f2f2', pants: '#f2f2f2', hair: '#111', mustache: true, cap: '#f2f2f2', capKind: 'baseball' } : masrLook();
  if (type === 'scooter') { let k = 0; while ((look.dress || look.galabeya) && k++ < 20) Object.assign(look, { dress: false, galabeya: false, hijab: null, bag: null }, masrLook()); if (look.dress || look.galabeya) look.dress = look.galabeya = false; }
  look.phone = false; look.bag = null; v.addDriver(look); v.driverLook = look;
  placeAI(v, first); return v;
}
function placeAI(v, any) {
  const list = EZ[v.ai.zone];
  for (let tries = 0; tries < 30; tries++) {
    const e = mpick(list), mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(mx - P.pos.x, mz - P.pos.z);
    if (!any && (d < 110 || d > 280)) continue;
    const flip = Math.random() < .5; v.ai.from = flip ? e.b : e.a; v.ai.to = flip ? e.a : e.b;
    const len = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z); v.ai.t = MR(0.15, 0.85) * len; v.ai.len = len;
    const ip = aiIdeal(v); v.pos.set(ip.x, 0, ip.z); v.yaw = ip.yaw; v.speed = v.d.cruise * 0.6; v.ghost = 0; v.wait = 0; v.sync(0); return true;
  }
  return false;
}
function aiIdeal(v) {
  const a = v.ai, ex = a.to.x - a.from.x, ez = a.to.z - a.from.z, len = Math.hypot(ex, ez) || 1, ux = ex / len, uz = ez / len;
  return { x: a.from.x + ux * a.t - uz * 3.3, z: a.from.z + uz * a.t + ux * 3.3, yaw: Math.atan2(ux, uz), ux, uz };
}
function relocatePed(p, any) {
  const cands = [];
  // big areas (beaches, long promenades) can hold the player and still take a new walker out of sight
  for (const r of WD.pedRects) { const cx = clamp(P.pos.x, r.x0, r.x1), cz = clamp(P.pos.z, r.z0, r.z1), d = Math.hypot(cx - P.pos.x, cz - P.pos.z); if (d < 140 && (any || d > 35 || r.x1 - r.x0 + r.z1 - r.z0 > 160)) cands.push(r); }
  for (const a of WD.wander) { const cx = clamp(P.pos.x, a.x0, a.x1), cz = clamp(P.pos.z, a.z0, a.z1), d = Math.hypot(cx - P.pos.x, cz - P.pos.z); if (d < 120 && (any || d > 25 || (a.x1 - a.x0) * (a.z1 - a.z0) > 6000)) for (let k = 0; k < 4 * a.n; k++) cands.push(a); }
  if (!cands.length) { p.g.visible = false; p.parked = true; return; }
  const r = mpick(cands), zone = r.zone === 'egypt' ? 'egypt' : 'masr';
  if (zone !== p.zone) { scene.remove(p.g); const n = new Ped(scene, zone); Object.assign(p, { zone, p: n.p, g: n.g }); }
  p.g.visible = true; p.parked = false;
  if (WD.wander.includes(r)) p.placeArea(r); else p.placeRect(r);
  if (!any) { // start outside view if possible
    const p2 = p.rect ? p.rp(p.s) : p.pos;
    const dx = p2.x - cam.position.x, dz = p2.z - cam.position.z, f = cam.getWorldDirection(V3());
    if (dx * f.x + dz * f.z > 0 && Math.hypot(dx, dz) < 70) p.s += p.per / 2;
  }
  p.update(0);
}

// ---------- markers ----------
const MK = [];
function makeMarkers() {
  const ringG = new THREE.RingGeometry(1.2, 1.6, 28).rotateX(-Math.PI / 2), beamG = new THREE.CylinderGeometry(1.1, 1.1, 60, 16, 1, true).translate(0, 30, 0);
  const coneG = new THREE.ConeGeometry(0.45, 0.9, 4).rotateX(Math.PI);
  const mk = (color, beam) => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
    const cm = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }), mats = [[m, 0.85], [cm, 1]];
    g.add(new THREE.Mesh(ringG, m)); const c = new THREE.Mesh(coneG, cm); c.position.y = 2.8; g.add(c);
    if (beam) { const b = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, fog: false, side: THREE.DoubleSide })); g.add(b); mats.push([b.material, 0.22]); }
    g.visible = false; scene.add(g); return { g, c, mats, col: new THREE.Color(color) };
  };
  MK.target = mk('#ffd400', true);
  MK.givers = Array.from({ length: 8 }, () => mk('#00e0c6', true));
  MK.shops = Array.from({ length: 12 }, () => mk('#ffffff', false));
}
// Markers dim at night (they are unlit, so bloom would blow them out) and fade as you walk into them, so they never hide you.
function placeMk(m, x, z, s = 1) {
  m.g.visible = true; m.g.position.set(x, groundY(x, z) + 0.05, z); m.g.scale.setScalar(s); m.c.position.y = 2.8 + Math.sin(G.time * 3) * 0.25; m.c.rotation.y = G.time * 2;
  const near = clamp((Math.hypot(x - P.pos.x, z - P.pos.z) - 1.2) / 4, 0, 1);
  m.mats.forEach(([mt, o], i) => { mt.color.copy(m.col).multiplyScalar(lerp(1, i === 2 ? 0.8 : 0.5, NIGHT.dark)); mt.opacity = o * lerp(i === 0 ? 0.45 : 0, 1, near); });
}

// ---------- input ----------
function bindInput() {
  addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return; K[e.code] = true; onKey(e.code);
  });
  addEventListener('keyup', e => { K[e.code] = false; });
  const cv = $('c');
  cv.addEventListener('click', () => { if (G.started && !G.paused && !DLG.open && !matchMedia('(pointer:coarse)').matches) { try { const r = cv.requestPointerLock(); r && r.catch && r.catch(() => {}); } catch (e) {} } });
  cv.addEventListener('mousedown', () => mouseDown = true); addEventListener('mouseup', () => mouseDown = false);
  addEventListener('mousemove', e => { if (document.pointerLockElement === cv || mouseDown) look(e.movementX, e.movementY); });
  // touch
  const joy = $('joy'), knob = $('knob'); let jid = null, jc = null, lid = null, lx = 0, ly = 0;
  joy.addEventListener('touchstart', e => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === jid) { let dx = (t.clientX - jc.x) / 50, dy = (t.clientY - jc.y) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } TJ.x = dx; TJ.y = -dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; }
      if (t.identifier === lid) { look((t.clientX - lx) * 1.6, (t.clientY - ly) * 1.2); lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  const end = e => { for (const t of e.changedTouches) { if (t.identifier === jid) { jid = null; TJ.x = TJ.y = 0; knob.style.transform = ''; } if (t.identifier === lid) lid = null; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  cv.addEventListener('touchstart', e => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; }, { passive: true });
  document.querySelectorAll('#touch [data-k]').forEach(b => {
    const k = b.dataset.k;
    b.addEventListener('touchstart', e => { e.preventDefault(); K[k] = true; onKey(k); }, { passive: false });
    b.addEventListener('touchend', e => { e.preventDefault(); K[k] = false; }, { passive: false });
    b.addEventListener('touchcancel', () => { K[k] = false; });
  });
  // let go of everything when the page loses focus (a call, a notification, switching apps), so the car doesn't drive on by itself
  const release = () => { for (const k in K) K[k] = false; jid = lid = null; TJ.x = TJ.y = 0; knob.style.transform = ''; mouseDown = false; };
  addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  // phones can drop the WebGL context under memory pressure: keep the progress and reload instead of showing a frozen frame
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); G.paused = true; toast(L.lang === 'ar' ? 'الرسومات وقفت… بنعيد التحميل' : 'Graphics stopped. Reloading…', 4, 'bad'); });
  cv.addEventListener('webglcontextrestored', () => location.reload());
  $('btnAr').onclick = () => startGame('ar', false); $('btnEn').onclick = () => startGame('en', false); $('btnCont').onclick = () => startGame(L.lang, true);
  $('pResume').onclick = () => setPause(false); $('pLang').onclick = () => toggleLang();
  $('pSound').onclick = () => { AU.setOn(!AU.on); applyLang(); };
  $('pShake').onclick = () => { SHAKE.on = !SHAKE.on; try { localStorage.setItem('masr-egypt-shake', SHAKE.on ? 'on' : 'off'); } catch (e) {} applyLang(); };
  $('pGfx').onclick = () => { RD.high = !RD.high; try { localStorage.setItem('masr-egypt-gfx', RD.high ? 'high' : 'fast'); } catch (e) {} setGfx(scene); applyLang(); };
  $('pRestart').onclick = () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); };
  $('btnPause').onclick = () => setPause(!G.paused); $('btnLang').onclick = () => toggleLang();
  $('mapClose').onclick = () => toggleMap(false);
  $('bm').onclick = () => { G.mapView = G.mapView === 'cairo' ? 'coast' : 'cairo'; drawBigMap(); };
  $('dlg').addEventListener('click', e => { if (!e.target.closest('button')) advance(); });
  lifeUI();
  $('endKeep').onclick = () => { $('end').hidden = true; setPause(false); };
}
function look(dx, dy) { camYaw -= dx * 0.0028; camPitch = clamp(camPitch + dy * 0.002, 0.04, 1.15); lastLook = G.time; }
function onKey(c) {
  if (!G.started) return;
  if (c === 'Escape' || c === 'KeyP') { if (G.map) toggleMap(false); else setPause(!G.paused); return; }
  if (G.paused) return;
  if (DLG.open) { if (DLG.choices) { if (c === 'Digit1' || c === 'Numpad1') choose(0); if (c === 'Digit2' || c === 'Numpad2') choose(1); if (c === 'Digit3' || c === 'Numpad3') choose(2); } else if (['KeyE', 'Enter', 'Space'].includes(c)) advance(); return; }
  if (c === 'KeyF') toggleVehicle();
  else if (c === 'KeyE') interact();
  else if (c === 'KeyH') honk(P.vehicle);
  else if (c === 'KeyR' && P.vehicle) { const s = (AU.station + 1) % 3; AU.setStation(s); toast(tr(RADIO[s]), 1.4, 'radio'); }
  else if (c === 'KeyL') toggleLang();
  else if (c === 'KeyM' || c === 'Tab') toggleMap(!G.map);
  else if (c === 'Space' && !P.vehicle && P.y <= 0.01) P.vy = 5.2;
}
function axes() {
  let x = 0, y = 0;
  if (K.KeyW || K.ArrowUp) y += 1; if (K.KeyS || K.ArrowDown) y -= 1; if (K.KeyA || K.ArrowLeft) x -= 1; if (K.KeyD || K.ArrowRight) x += 1;
  return { x: clamp(x + TJ.x, -1, 1), y: clamp(y + TJ.y, -1, 1) };
}

// ---------- game flow ----------
function startGame(lang, cont) {
  L.lang = lang; AU.init(); applyLang();
  if (cont) { const s = loadSave(); if (s) Object.assign(G, { money: s.money, egypt: s.egypt, day: s.day, dayT: s.dayT, priceIdx: s.priceIdx, usd: s.usd, done: s.done, flags: s.flags, stats: s.stats }); }
  $('start').hidden = true; $('hud').hidden = false; G.started = true; setPause(false);
  if (matchMedia('(pointer:coarse)').matches) { $('touch').hidden = false; document.body.classList.add('touch'); }
  layoutMode();
  if (!G.done.includes('m1')) { startMission('m1'); const touch = matchMedia('(pointer:coarse)').matches; setTimeout(() => toast(touch ? (L.lang === 'ar' ? 'اتحرك بالدايرة، ولف الكاميرا بصباعك' : 'Move with the stick, drag the screen to look') : (L.lang === 'ar' ? 'امشي بـ WASD، ولف الكاميرا بالماوس' : 'Walk with WASD, look around with the mouse'), 4), 600); }
  else toast(tr(STR.title), 2);
}
// phones and narrow windows get the compact HUD (meter in the top-left stack, nothing mid-screen)
function layoutMode() { document.body.classList.toggle('compact', document.body.classList.contains('touch') || innerWidth <= 700); placeToasts(); }
addEventListener('resize', () => layoutMode());
function setPause(v) {
  G.paused = v; $('pause').hidden = !v || !G.started;
  if (v && document.pointerLockElement) document.exitPointerLock();
  if (AU.ctx) v ? AU.ctx.suspend() : AU.ctx.resume();
}
function toggleLang() { L.lang = L.lang === 'ar' ? 'en' : 'ar'; applyLang(); }
function applyLang() {
  document.documentElement.lang = L.lang; document.documentElement.dir = L.lang === 'ar' ? 'rtl' : 'ltr'; $('mission').dir = $('moneyBox').dir = L.lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = tr(STR[e.dataset.t]));
  $('ctrlList').innerHTML = $('ctrlList2').innerHTML = STR.ctrl[L.lang].map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join('');
  $('pSound').textContent = tr(STR.sound) + ': ' + tr(AU.on ? STR.on : STR.off);
  $('pShake').textContent = tr(STR.shake) + ': ' + tr(SHAKE.on ? STR.on : STR.off);
  $('pGfx').textContent = tr(STR.gfx) + ': ' + tr(RD.high ? STR.gfxHigh : STR.gfxFast);
  $('touchF').textContent = tr(STR.touchF); $('touchE').textContent = tr(STR.touchE); $('touchH').textContent = tr(STR.touchH); $('touchJ').textContent = tr(STR.touchJ);
  document.title = tr(STR.title);
  newsTicker(); hud(true);
}
// Saves are plain data with a version stamp; older saves are migrated on load, newer or broken ones refused.
const SAVE_VER = 2;
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VER, money: G.money, egypt: G.egypt, day: G.day, dayT: G.dayT, priceIdx: G.priceIdx, usd: G.usd, done: G.done, flags: G.flags, stats: G.stats })); } catch (e) {} }
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s || typeof s !== 'object' || !Array.isArray(s.done) || (s.v || 1) > SAVE_VER) return null;
    if ((s.v || 1) < 2) { // v1 → v2: story flags for the payoffs, stat defaults
      s.flags = s.flags && typeof s.flags === 'object' ? s.flags : {};
      if (s.flags.covered && !s.flags.coverIdx) s.flags.coverIdx = 1;
      s.v = 2;
    }
    s.stats = Object.assign({ asked: 0, sayes: 0, hits: 0, earned: 0 }, s.stats);
    for (const k of ['money', 'egypt', 'day', 'dayT', 'priceIdx', 'usd']) if (typeof s[k] !== 'number' || !isFinite(s[k])) return null;
    return s;
  } catch (e) { return null; }
}

// ---------- money / identity ----------
function earn(n, why) { G.money += n; G.stats.earned += n; popMoney('+' + egp(n), '#7CFC9A'); AU.cash(); }
function spend(n) { G.money -= n; popMoney('−' + egp(n), '#ff8a80'); }
function shift(d) { const before = identIdx(); G.egypt = clamp(G.egypt + d, -100, 100); if (d) popMeter(d); if (identIdx() !== before) toast(tr(IDENT[identIdx()][1]), 2.2, 'ident'); }
function identIdx() { return IDENT.findIndex(([v]) => G.egypt < v); }
function buy(key, free) {
  const s = SHOPS[key], p = price(s.base);
  if (!free && G.money < p) { toast(tr(STR.noMoney), 1.6, 'bad'); return false; }
  if (!free && p) spend(p);
  if (key === 'sales') { const v = price(45e6); toast(L.lang === 'ar' ? `الفيلا بـ ${egp(v)} — القسط ${egp(v * 0.95 / 144)} في الشهر` : `Villa: ${egp(v)}. Monthly: ${egp(v * 0.95 / 144)}`, 4); }
  G.health = clamp(G.health + s.hp, 1, 100); shift(s.eg);
  const who = { ahwa: 'salah', koshary: 'fathy', corn: 'sayed' }[key], n = G.npcs[who], ctx = !free && who && talkLine(who);
  say(n || P, line(ctx || mpick(s.say)), ctx ? 4.5 : 3);
  return true;
}

// ---------- dialog ----------
const DLG = { open: false, q: [], cb: null, choices: null };
const D = (who, ar, en, choices) => ({ who, ar, en, choices });
function dialog(lines, cb) { DLG.q = lines.slice(); DLG.cb = cb; DLG.open = true; $('dlg').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); showLine(); }
function showLine() {
  const l = DLG.q.shift(); if (!l) { DLG.open = false; $('dlg').hidden = true; const cb = DLG.cb; DLG.cb = null; cb && cb(); return; }
  const who = WHO[l.who] || STR.you;
  $('dlgWho').textContent = tr(who); $('dlgText').textContent = L.lang === 'ar' ? l.ar : l.en;
  DLG.choices = l.choices || null; AU.blip();
  $('dlgOpts').innerHTML = DLG.choices ? DLG.choices.map((c, i) => `<button data-i="${i}"><b>${i + 1}</b> ${L.lang === 'ar' ? c.ar : c.en}</button>`).join('') : '';
  $('dlgNext').hidden = !!DLG.choices;
  $('dlgOpts').querySelectorAll('button').forEach(b => b.onclick = () => choose(+b.dataset.i));
}
function advance() { if (!DLG.choices) showLine(); }
function choose(i) { const c = DLG.choices && DLG.choices[i]; if (!c) return; DLG.choices = null; if (c.then) DLG.q.unshift(...c.then); c.fn && c.fn(); showLine(); }

// ---------- missions ----------
const MS = { cur: null, step: 0, t: 0, timer: 0, wait: 0 };
const needBus = () => P.vehicle && P.vehicle.type === 'microbus' ? null : { ar: 'ارجع للميكروباص! [F]', en: 'Get back in the microbus! [F]' };
function board(n, shout) {
  MS.pax = (MS.pax || 0) + n; say(P.vehicle || P, line(shout), 2.5);
  toast(L.lang === 'ar' ? `+${num(n)} ركاب (${num(MS.pax)}/١٤)` : `+${n} riders (${MS.pax}/14)`, 1.8, 'good'); AU.blip();
}
const BUS_STOPS = [[{ x: -225, z: 143 }, ['الإسعاف! الإسعاف!', 'Is3af! Is3af!']], [{ x: -333, z: -105 }, ['الجيزة؟ رايح الجيزة؟', 'Giza? You going to Giza?']], [{ x: -155, z: -207 }, ['التحرير! واحد التحرير!', 'Tahrir! One for Tahrir!']],
  [{ x: -263, z: 245 }, ['العتبة؟', 'Ataba?']], [{ x: -120, z: -300 }, ['رمسيس يا أسطى', 'Ramses, driver!']], [{ x: -397, z: 105 }, ['إمبابة! إمبابة!', 'Imbaba! Imbaba!']], [{ x: -190, z: 320 }, ['فيصل؟', 'Faisal?']]];
const MIS = {
  m1: { title: { ar: 'صباح الفل', en: 'Morning of Jasmine' }, req: [], steps: [
    { txt: { ar: 'امشي لقهوة عم صلاح في شارع التحرير واطلب شاي [E]', en: 'Walk to Uncle Salah\'s ahwa on Tahrir St and order tea [E]' }, at: 'ahwa', r: 3.4, act: 'e',
      done(next) { buy('ahwa', true); dialog([
        D('salah', 'صباح الفل يا ابني! الشاي ده عليا. بقى بعشرة جنيه… كان بجنيه ونص وأنا قدك.', 'Morning, son! Tea\'s on me. It\'s 10 pounds now. It was 1.50 when I was your age.'),
        D('salah', 'بلد واحد يا ابني، بس بقى ليه وشّين: مصر… و«Egypt».', 'One country, son. But it has two faces now: Masr… and "Egypt".'),
        D('you', 'يعني إيه يا عم صلاح؟', 'Meaning what, Uncle Salah?'),
        D('salah', 'مصر هي إحنا: الميكروباص والكشري و«الدولار بكام؟». Egypt هي اللي ورا السور اللي عدّى النيل: كومباوند وساحل و«Spanish latte».', 'Masr is us: microbuses, koshary, and "what\'s the dollar at?". Egypt is behind that wall across the Nile: compounds, Sahel, Spanish latte.'),
        D('salah', 'بص فوق العمارات: الإعلانات اللي على الكورنيش متوجهة لنا إحنا. «عيش في Egypt… بعيد عن الزحمة». يعني بعيد عننا.', 'Look over the rooftops: the corniche billboards face us. "Live in Egypt, far from the crowds." Meaning far from us.'),
        D('salah', 'المهم، إنت محتاج شغل. الأسطى حمادة في الموقف عايز سواق، وعم فتحي بتاع الكشري محتاج دليفري. وأم حسن بتدور عليك عشان الجمعية.', 'Anyway, you need work. Hamada at the microbus stand needs a driver, Fathy\'s koshary cart needs a delivery guy, and Om Hassan is looking for you about the gam\'eya.'),
      ], next); } },
  ], end() { toast(L.lang === 'ar' ? 'مهمات جديدة على الخريطة (العلامات الخضرا)' : 'New missions on the map (teal markers)', 3.5); } },

  m2: { title: { ar: 'الميكروباص', en: 'The Microbus' }, giver: 'hamada', req: ['m1'], timer: [1, 270],
    intro: [D('hamada', 'إنت اللي عم صلاح باعتك؟ الميكروباص ده أكل عيشي، خلي بالك منه.', 'Salah sent you? This microbus is my livelihood. Take care of it.'),
      D('hamada', 'لِم ركاب من شارع مراد والمريوطية ومطار إمبابة، ونزّلهم في موقف كورنيش إمبابة. وماتنساش: الكلاكس هو اللغة الرسمية. [H]', 'Pick up riders on Murad St, Mariouteya and Imbaba Airport St, then drop them at the Imbaba corniche stand. And remember: the horn is the official language. [H]')],
    steps: [
      { txt: { ar: 'اركب ميكروباص من موقف الدقي [F]', en: 'Get in a microbus at the Dokki stand [F]' }, at: () => { const b = G.vehicles.find(v => v.type === 'microbus' && !v.ai); return b ? b.pos : WD.pos.station; }, r: 5, act: 'cond', check: () => P.vehicle && P.vehicle.type === 'microbus' },
      { txt: { ar: 'شارع مراد: وقف للي بينادي «الإسعاف»', en: 'Murad St: stop for the riders shouting "Is3af"' }, at: BUS_STOPS[0][0], r: 10, act: 'stop', need: needBus, done(n) { board(5, BUS_STOPS[0][1]); n(); } },
      { txt: { ar: 'شارع المريوطية: ركاب رايحين الجيزة', en: 'Mariouteya St: riders for Giza' }, at: BUS_STOPS[1][0], r: 10, act: 'stop', need: needBus, done(n) { board(4, BUS_STOPS[1][1]); n(); } },
      { txt: { ar: 'شارع مطار إمبابة: ركاب رايحين التحرير', en: 'Imbaba Airport St: riders for Tahrir' }, at: BUS_STOPS[2][0], r: 10, act: 'stop', need: needBus, done(n) { board(5, BUS_STOPS[2][1]); n(); } },
      { txt: { ar: 'نزّل الركاب في موقف كورنيش إمبابة', en: 'Drop everyone at the Imbaba corniche stand' }, at: { x: -46, z: -300 }, r: 11, act: 'stop', need: needBus,
        done(next) { say(P.vehicle, line(['نزلني على جنب يا أسطى!', 'Drop me at the side, driver!']), 2.5); dialog([
          D('hamada', '١٤ راكب في ١٥ جنيه = ٢١٠. حلو! ١٢٠ بنزين وإيجار العربية… فاضل ٩٠. خدهم وادعيلي.', '14 riders at 15 = 210. Nice! 120 for fuel and car rent… that leaves 90. Take it, pray for me.', [
            { ar: 'ماشي يا أسطى، تسلم', en: 'Fine, thanks boss', fn() { earn(90); G.flags.tookCut = true; }, then: [D('hamada', 'ابن حلال. تعالى بكرة وردية تانية.', 'Good lad. Come back for another shift.')] },
            { ar: 'خليهم لعيالك يا حمادة', en: 'Keep it for your kids, Hamada', fn() { G.flags.generous = true; shift(-6); }, then: [D('hamada', 'إيه ده… ربنا يكرمك يا ابني. من هنا ورايح الوردية ليك كاملة، من غير ما أخد حاجة.', 'What… God bless you, son. From now on, the shift money is all yours. I won\'t take a cut.')] },
          ]),
        ], next); } },
    ] },

  m3: { title: { ar: 'دليفري لـ Egypt', en: 'Delivery to Egypt' }, giver: 'fathy', req: ['m1'], timer: [1, 200],
    intro: [D('fathy', 'طلب كشري لفيلا ١٧ في كومباوند في التجمع الخامس. أيوه من الدقي. أيوه يوصل سخن. الموتوسيكل هناك.', 'Koshary order for Villa 17, a compound in the Fifth Settlement. Yes, from Dokki. Yes, it has to arrive hot. The scooter\'s right there.'),
      D('fathy', 'ادخل من بوابة الخدمة، وإوعى البوابة الرئيسية: دي للملاك بس. والكشري يوصل سخن!', 'Use the service gate. Not the main gate, that\'s owners only. And deliver it hot!')],
    steps: [
      { txt: { ar: 'اركب الموتوسيكل [F]', en: 'Get on the scooter [F]' }, at: () => { const s = G.vehicles.find(v => v.type === 'scooter' && !v.ai); return s ? s.pos : WD.pos.koshary; }, r: 4, act: 'cond', check: () => !!P.vehicle },
      { txt: { ar: 'خد الكوبري ولف على بوابة الخدمة في شارع التسعين الجنوبي', en: 'Cross the bridge and find the service gate on South 90th St' }, at: { x: 92, z: 150 }, r: 9, act: 'reach' },
      { txt: { ar: 'سلّم الطلب لفيلا ١٧ [E]', en: 'Deliver to Villa 17 [E]' }, at: () => WD.villa17.door, r: 4.5, act: 'e',
        done(next) { dialog([
          D('nour', 'OMG akhiran! Wait, da men Masr? So authentic.', 'OMG finally! Wait, is this from Masr? So authentic.'),
          D('nour', 'Ma3ak change le 1000? La? Okay, keep 5 ya3ni. Tip.', 'Got change for 1000? No? Okay, keep 5. Tip.'),
          D('you', '(الطلب بـ٦٠ والبقشيش ٥. الـ Spanish latte اللي في إيدها بـ١٨٥.)', '(The order is 60. The tip is 5. The Spanish latte in her hand is 185.)'),
          D('nour', 'Actually, enta shaklak nice. 3ayez teshta3al driver 3andena? 15k fel shahr, w oda fel staff wing.', 'Actually, you seem nice. Want to be our driver? 15k a month, and a room in the staff wing.', [
            { ar: 'موافق — Deal', en: 'Deal', fn() { G.flags.staff = true; earn(1500); shift(15); }, then: [D('nour', 'Yay! Here\'s 1,500 mo2adam. Security will let you through el main gate now. Welcome to Egypt, kinda.', 'Yay! Here\'s 1,500 up front. Security will let you through the main gate now. Welcome to Egypt, kind of.')] },
            { ar: 'شكرًا، أنا عندي شغلي', en: 'Thanks, I have my own work', fn() { G.flags.declined = true; shift(-5); }, then: [D('nour', 'Okay, so random. Bye!', 'Okay, so random. Bye!')] },
          ]),
        ], () => { earn(45); next(); }); } },
    ], end() { toast(L.lang === 'ar' ? 'عم سيد بتاع الدرة مستنيك في الساحل الطيب. اطلع الطريق الصحراوي (الطريق الدائري شمال) أو خد أتوبيس الساحل من موقف الدقي' : 'Sayed the corn seller is waiting for you at Good Sahel. Take the Desert Road (the Ring Road, heading north) or the Sahel bus from the Dokki stand', 5.5); } },

  m4: { title: { ar: 'الساحل الطيب والساحل الشرير', en: 'Good Sahel, Evil Sahel' }, giver: 'sayed', req: ['m3'],
    intro: [D('sayed', 'أهلًا بيك في الساحل الطيب، الساحل القديم! شمسية بخمسين ودرة على الفحم.', 'Welcome to Good Sahel, the old North Coast! Umbrella for fifty, charcoal corn.'),
      D('sayed', 'كمّل على الساحلي غرب، بعد العلمين، لحد السور الأبيض. ده الساحل الشرير. بيقولوا الكوباية هناك بمرتبي.', 'Keep going west on the coastal road, past El Alamein, to the white wall. That\'s Evil Sahel. They say one drink there costs my salary.'),
      D('sayed', 'عايز تدخل؟ يا ترفع عداد الـ Egypt بتاعك، يا تيجي بعربية فخمة… يا تعمل زي ما كنا بنعمل زمان: تمشي جنب المية. بس ماتقولش إني قلتلك.', 'Want in? Raise your Egypt meter, or show up in a fancy car… or do what we did back in the day: walk along the waterline. You didn\'t hear it from me.')],
    steps: [
      { txt: { ar: 'روح بوابة الساحل الشرير', en: 'Go to the Evil Sahel gate' }, at: { x: NC.GATE, z: NC.WALLZ + 8 }, r: 10, act: 'reach' },
      { txt: { ar: 'ادخل النادي: عداد Egypt ٧٥+، أو جيب فخم، أو من عند المية', en: 'Get inside: Egypt meter 75+, a luxury SUV, or the waterline' }, at: { x: NC.GATE, z: NC.WALLZ - 12 }, r: 6, act: 'cond', check: () => P.pos.z < NC.WALLZ - 1.5 && P.pos.x > NC.EVIL[0] && P.pos.x < NC.EVIL[1] },
      { txt: { ar: 'كلّم ياسمين عند الـ DJ [E]', en: 'Talk to Yasmine by the DJ booth [E]' }, at: () => WD.pos.club, r: 4, act: 'e',
        done(next) { dialog([
          D('yasmine', 'Heyyy, who\'s this? Enta men Zayed wala Tagamo3?', 'Heyyy, who\'s this? Are you from Zayed or New Cairo?'),
          D('you', 'أنا من مصر.', 'I\'m from Masr.'),
          D('yasmine', 'Masr?? Wait, that\'s so random. Is it, like, nice there?', 'Masr?? Wait, that\'s so random. Is it, like, nice there?'),
          D('you', 'فيها ناس كتير… وزحمة… وضحك كتير.', 'Lots of people… lots of traffic… and a lot of laughing.'),
          D('yasmine', 'Omg, khodna ma3ak marra! Like a field trip, ya3ni.', 'Omg, take us with you one day! Like a field trip.', [
            { ar: 'تعالوا الساحل الطيب، الدرة عليا', en: 'Come to Good Sahel, the corn\'s on me', fn() { G.flags.invited = true; shift(-4); }, then: [D('yasmine', 'Corn?! Okay that\'s literally adorable. Fine!', 'Corn?! Okay, that\'s literally adorable. Fine!')] },
            { ar: 'خليني هنا شوية… الموسيقى حلوة', en: 'I\'ll stay a bit… the music\'s good', fn() { G.flags.stayed = true; shift(12); }, then: [D('yasmine', 'Yesss! Welcome to Egypt, babe.', 'Yesss! Welcome to Egypt, babe.')] },
          ]),
        ], next); } },
    ] },

  m5: { title: { ar: 'الجمعية', en: 'The Gam\'eya' }, giver: 'omhassan', req: ['m1'],
    intro: [D('omhassan', 'يا ابني، الجمعية الشهر ده دورك: ١٢٠٠ جنيه! الكل دفع غير تلاتة: أبو سمير المكوجي، ومدام سهير، والحاج رضا. لِم من كل واحد ٢٠٠.', 'Son, this month\'s gam\'eya payout is yours: 1,200 pounds! Everyone\'s paid except three: Abu Samir the ironer, Madame Soheir and Hajj Reda. Collect 200 from each.'),
      D('omhassan', 'الجمعية دي أضمن من أي بنك. محدش بيهرب… غير الحاج رضا ساعات.', 'This gam\'eya is safer than any bank. Nobody runs off… except Hajj Reda, sometimes.')],
    steps: [
      { txt: { ar: 'خد قسط أبو سمير المكوجي [E]', en: 'Collect from Abu Samir [E]' }, at: 'abusamir', r: 3.5, act: 'e', done(n) { dialog([D('abusamir', 'خد يا سيدي ٢٠٠. وقول لأم حسن إني دفعت قبل الحاج رضا!', 'Here\'s 200. Tell Om Hassan I paid before Hajj Reda!')], n); } },
      { txt: { ar: 'خد قسط مدام سهير [E]', en: 'Collect from Madame Soheir [E]' }, at: 'soheir', r: 3.5, act: 'e', done(n) { dialog([D('soheir', 'خد الـ٢٠٠… بس ماتقولش لجوزي إني في جمعية.', 'Take the 200… just don\'t tell my husband I\'m in a gam\'eya.')], n); } },
      { txt: { ar: 'خد قسط الحاج رضا [E]', en: 'Collect from Hajj Reda [E]' }, at: 'reda', r: 3.5, act: 'e', done(n) { dialog([
        D('reda', 'معايا ١٥٠ بس يا ابني… والباقي أول الشهر، وحياة النبي.', 'I only have 150, son… the rest on the 1st, I swear.', [
          { ar: 'ولا يهمك، أنا هكمّل الخمسين', en: 'Don\'t worry, I\'ll cover the 50', fn() { G.flags.covered = true; G.flags.coverIdx = G.priceIdx; }, then: [D('reda', 'ربنا يجبر بخاطرك. هرجعهم… أول الشهر.', 'God bless you. I\'ll pay you back… on the 1st.')] },
          { ar: 'هقول لأم حسن الحقيقة', en: 'I\'ll tell Om Hassan the truth', fn() { G.flags.truth = true; }, then: [D('reda', 'يا نهار أبيض… ماشي، قولها. بس قولها بالراحة.', 'Oh no… fine, tell her. Gently.')] },
        ])], n); } },
      { txt: { ar: 'ارجع لأم حسن [E]', en: 'Back to Om Hassan [E]' }, at: 'omhassan', r: 3.5, act: 'e', done(n) {
        const lines = G.flags.truth ? [D('omhassan', 'الحاج رضا تاني؟! أنا هوريه. خد يا ابني جمعيتك، وأنا هلم الباقي منه بنفسي.', 'Hajj Reda again?! I\'ll deal with him. Here\'s your payout, I\'ll collect the rest myself.')]
          : [D('omhassan', 'كاملين؟ الحاج رضا دفع كامل؟! ده يوم تاريخي. خد جمعيتك يا ابني.', 'All of it? Hajj Reda paid in full?! A historic day. Here\'s your payout, son.')];
        lines.push(D('you', '(١٢٠٠ جنيه. تكفي إيجار شهر… أو كوبايتين Spanish latte وساعة بادل.)', '(1,200 pounds. A month\'s rent… or two Spanish lattes and an hour of padel.)'));
        dialog(lines, () => { earn(G.flags.covered ? 1150 : 1200); shift(-5); n(); }); } },
    ] },

  m6: { title: { ar: 'مصر ولا Egypt؟', en: 'Masr or Egypt?' }, giver: 'bridge', req: ['m2', 'm3', 'm4', 'm5'],
    steps: [
      { txt: { ar: 'اقف في نص كوبري قصر النيل، بين الأسود [E]', en: 'Stand in the middle of Kasr El Nil Bridge, between the lions [E]' }, at: 'bridge', r: 6, act: 'e', done(next) { dialog([
        D('you', 'من فوق الكوبري، الناحيتين باينين.', 'From the bridge you can see both sides.'),
        D('you', 'على اليمين: أبراج إزاز وسور طويل ونخل متساوي. على الشمال: طوب أحمر وأطباق دش وغسيل منشور.', 'On one side: glass towers, a long wall, evenly spaced palms. On the other: red brick, satellite dishes, laundry lines.'),
        D('you', 'Egypt بتقول على مصر «authentic». ومصر بتقول على Egypt «مش من هنا».', 'Egypt calls Masr "authentic". Masr says Egypt "isn\'t from here".'),
        D('you', 'بس الاتنين بيعدوا على نفس الكوبري، وبيشربوا من نفس النيل، وبيسألوا نفس السؤال: الدولار بكام؟', 'But both cross the same bridge, drink from the same Nile, and ask the same question: what\'s the dollar at?'),
        D('you', 'طب وأنا؟ أنا منين؟', 'So where am I from?', [
          { ar: 'من مصر', en: 'Masr', fn() { G.flags.ending = 'masr'; } },
          { ar: 'من Egypt', en: 'Egypt', fn() { G.flags.ending = 'egypt'; } },
          { ar: 'من الكوبري… الاتنين', en: 'The bridge. Both.', fn() { G.flags.ending = 'both'; } },
        ]),
      ], () => { next(); setTimeout(showEnding, 400); }); } },
    ] },
};
// What the named characters say once a mission is behind you. Each entry is gated on story
// state, most specific first; a fresh line is said once, then the top match repeats.
const TALK = {
  salah: [
    [() => G.flags.staff, 'سمعت إنك بقيت سواق في Egypt. الشاي هنا لسه بيستناك.', 'Heard you drive in Egypt now. The tea here still waits for you.'],
    [() => G.flags.declined, 'فتحي قالي إنك رفضت شغل الكومباوند. جدع.', 'Fathy told me you turned down the compound job. Good man.'],
    [() => G.done.includes('m4'), 'رحت الساحل؟ آخر مرة رحت الساحل كانت سنة ٩٠. البحر كان ببلاش برضه.', 'You went to the Sahel? I last went to the Sahel in 1990. The sea was free then too.'],
  ],
  fathy: [
    [() => G.flags.staff, 'هتشتغل عند الناس دي؟ ماشي… بس الكشري هناك مش هيبقى زي ده.', 'Working for those people now? Fine… but the koshary over there won\'t be like this.'],
    [() => G.done.includes('m3'), 'نور طلبت تاني. كتبت ريفيو: «authentic، ٤ نجوم». النجمة الخامسة راحت فين؟', 'Nour ordered again. Review: "authentic, 4 stars". Where did the fifth star go?'],
  ],
  sayed: [
    [() => G.flags.yasAgami, 'صحابك بتوع الساحل التاني جم! أكلوا تلات كيزان وصوروا عشرين ستوري.', 'Your friends from the other Sahel came! Three cobs eaten, twenty stories posted.'],
    [() => G.flags.stayed, 'رجعت من هناك؟ شكلك نسيت طعم الدرة.', 'Back from over there? Looks like you forgot what corn tastes like.'],
  ],
  hamada: [
    [() => G.flags.generous, 'الوردية كلها ليك يا ابن الأصول. يلا على الموقف.', 'The whole shift\'s yours, good lad. Off you go.'],
    [() => G.flags.tookCut, 'البنزين غلي تاني… بس الاتفاق اتفاق.', 'Fuel went up again… but a deal\'s a deal.'],
  ],
  omhassan: [
    [() => G.flags.truth, 'الحاج رضا بقى بيلف من الشارع التاني عشان مايعديش من قدامي.', 'Hajj Reda takes the long way round now so he doesn\'t pass my door.'],
    [() => G.done.includes('m5'), 'الجمعية الجاية تبدأ أول الشهر. حطيت اسمك الأول.', 'The next gam\'eya starts on the 1st. I put your name first.'],
  ],
  reda: [
    [() => G.flags.repaid, 'قلتلك هرجعهم. كلمتي ماتغيرتش… الجنيه هو اللي اتغير.', 'Told you I\'d pay. My word didn\'t change. The pound did.'],
    [() => G.flags.covered, 'الخمسين؟ أول الشهر، وحياة النبي.', 'The fifty? On the 1st, I swear.'],
    [() => G.flags.truth, 'أم حسن سمّعت الشارع كله. ماكانش لازم تقولها… بس عندك حق.', 'Om Hassan told the whole street. You didn\'t have to tell her… but fair enough.'],
  ],
  abusamir: [[() => G.done.includes('m5'), 'قلت لأم حسن إني دفعت قبل الحاج رضا؟ دي حاجة مهمة عندي.', 'Did you tell Om Hassan I paid before Hajj Reda? It matters to me.']],
  soheir: [[() => G.done.includes('m5'), 'ماقولتش لجوزي، صح؟', 'You didn\'t tell my husband, right?']],
  nour: [
    [() => G.flags.staff && G.flags.padelDay !== G.day, 'Yalla, we\'re late for padel! Geeb el 3arabeya 3and el bab. W el AC sha3\'al, please.', 'Come on, we\'re late for padel! Bring the car to the door. And the AC on, please.'],
    [() => G.flags.staff && G.flags.padelDay === G.day && !G.flags.padelMiss, 'Merci 3ala el naharda! Bokra nafs el ma3ad, okay?', 'Thanks for today! Same time tomorrow, okay?'],
    [() => G.flags.staff && G.flags.padelDay === G.day && G.flags.padelMiss, 'Sawa2 Papi wassalni. Bokra matet2a5arsh, okay?', 'Daddy\'s driver took me. Don\'t be late tomorrow, okay?'],
    [() => G.flags.declined, 'Oh, it\'s you. Still in Masr? Cute.', 'Oh, it\'s you. Still in Masr? Cute.'],
  ],
  yasmine: [
    [() => G.flags.yasAgami, 'OMG el dora di literally better than sushi. Don\'t tell anyone.', 'OMG, this corn is literally better than sushi. Don\'t tell anyone.'],
    [() => G.flags.invited, 'Corn soon, right? I already told everyone we\'re going.', 'Corn soon, right? I already told everyone we\'re going.'],
    [() => G.flags.stayed, 'You\'re literally one of us now. Same time next week?', 'You\'re literally one of us now. Same time next week?'],
  ],
};
const HEARD = new Set();
function talkLine(k) {
  const ls = (TALK[k] || []).filter(t => t[0]()); if (!ls.length) return null;
  const t = ls.find(t => !HEARD.has(t[1])) || ls[0]; HEARD.add(t[1]); return [t[1], t[2]];
}
const hasTalk = k => (TALK[k] || []).some(t => t[0]());
// Story state that changes the world, rebuilt from flags (so it also works after loading a save)
function storyTick() {
  const f = G.flags, y = G.npcs.yasmine, c = WD.pos.corn, n = G.npcs.nour;
  // Nour goes home once you're out of sight (after padel, or after Daddy's driver came for her)
  if (n && n.home && !RIDE && !n.hidden && Math.hypot(n.pos.x - n.home.x, n.pos.z - n.home.z) > 1 && Math.hypot(P.pos.x - n.pos.x, P.pos.z - n.pos.z) > 120 && Math.hypot(P.pos.x - n.home.x, P.pos.z - n.home.z) > 120) { n.state = 'static'; n.onArrive = null; n.pos.set(n.home.x, groundY(n.home.x, n.home.z), n.home.z); n.yaw = n.home.yaw; n.update(0); }
  if (!y) return;
  // Yasmine keeps her promise and turns up at Sayed's corn cart, once you're not watching
  if (f.invited && G.done.includes('m4') && !f.yasAgami && Math.hypot(P.pos.x - y.pos.x, P.pos.z - y.pos.z) > 120 && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) > 120) f.yasAgami = true;
  if (f.yasAgami && !storyTick.placed) { const x = c.x - 5.6, z = c.z + 1.8; y.pos.set(x, groundY(x, z), z); y.yaw = Math.PI / 2; y.update(0); storyTick.placed = true; }
}
function missionAvailable(id) { const m = MIS[id]; return !G.done.includes(id) && m.req.every(r => G.done.includes(r)) && !(MS.cur && MS.cur.id === id); }
function startMission(id, def) {
  let m = def || MIS[id]; if (typeof m.steps === 'function') m = { ...m, make: m.steps, steps: [{ txt: m.title, at: P.pos, r: 1, act: 'wait' }] }; // built when the intro ends
  MS.cur = { id, m }; MS.step = -1; MS.pax = 0; MS.timer = 0;
  const go = () => { if (m.make) m.steps = m.make(); toast(tr(STR.mission) + ': ' + tr(m.title), 2.5, 'mission'); nextStep(); };
  if (m.intro) dialog(m.intro, go); else go();
}
function nextStep() {
  const m = MS.cur.m; do MS.step++; while (m.steps[MS.step] && m.steps[MS.step].skip && m.steps[MS.step].skip()); MS.wait = 0; MS.busy = false;
  if (m.timer && MS.step === m.timer[0]) MS.timer = m.timer[1];
  if (MS.step >= m.steps.length) return completeMission();
  if (m.steps[MS.step].enter) m.steps[MS.step].enter();
  AU.blip(true);
}
function completeMission() {
  const { id, m } = MS.cur; MS.cur = null; MS.timer = 0;
  if (!m.job) { G.done.push(id); toast(tr(STR.passed) + ': ' + tr(m.title), 3, 'good'); }
  m.end && m.end(); save();
}
function failMission(why) { const { m } = MS.cur; MS.cur = null; MS.timer = 0; if (m.fail) m.fail(); toast(tr(STR.failed) + (why ? ' — ' + tr(why) : ''), 3, 'bad'); AU.blip(false); }
function stepTarget(s) { const a = typeof s.at === 'function' ? s.at() : (typeof s.at === 'string' ? WD.pos[s.at] : s.at); return a; }
function missionUpdate(dt) {
  if (!MS.cur || DLG.open || MS.busy) return;
  const s = MS.cur.m.steps[MS.step]; if (!s) return;
  if (MS.timer > 0) { MS.timer -= dt; if (MS.timer <= 0) return failMission({ ar: 'الوقت خلص', en: 'out of time' }); }
  const t = stepTarget(s), d = Math.hypot(P.pos.x - t.x, P.pos.z - t.z);
  MS.hint = s.need ? s.need() : null;
  if (MS.hint) return;
  let ok = false;
  if (s.act === 'reach') ok = d < s.r;
  else if (s.act === 'cond') ok = s.check();
  else if (s.act === 'stop') { if (d < s.r && P.vehicle && Math.abs(P.vehicle.speed) < 1.5) { MS.wait += dt; ok = MS.wait > 1.2; } else MS.wait = 0; }
  if (ok) finishStep(s);
}
function finishStep(s) { if (s.done) { MS.busy = true; s.done(() => nextStep()); } else nextStep(); }
// repeatable jobs
function jobBus() {
  const hl = talkLine('hamada'); if (hl) say(G.npcs.hamada, line(hl), 3.5);
  const st = [...BUS_STOPS].sort(() => Math.random() - .5).slice(0, 3), pay = busPay();
  const steps = [{ txt: { ar: 'اركب ميكروباص [F]', en: 'Get in a microbus [F]' }, at: () => { const b = G.vehicles.find(v => v.type === 'microbus' && !v.ai); return b ? b.pos : WD.pos.station; }, r: 5, act: 'cond', check: () => P.vehicle && P.vehicle.type === 'microbus' }];
  st.forEach(([p, sh]) => steps.push({ txt: { ar: 'وقف للركاب عند العلامة', en: 'Stop for riders at the marker' }, at: p, r: 10, act: 'stop', need: needBus, done(n) { board(RI(3, 6), sh); n(); } }));
  steps.push({ txt: { ar: 'نزّل الركاب في موقف كورنيش إمبابة', en: 'Drop riders at the Imbaba corniche stand' }, at: { x: -46, z: -300 }, r: 11, act: 'stop', need: needBus, done(n) { earn(Math.max(0, pay + (MS.extra || 0))); n(); } });
  busTwist(steps);
  startMission('job', { title: { ar: 'وردية ميكروباص', en: 'Microbus shift' }, job: true, timer: [1, 300], steps, fail() { LIFE.officer = false; } });
}
function jobDelivery() {
  const v = mpick(WD.villas.filter(x => x !== WD.villa17));
  const steps = [
    { txt: { ar: 'وصّل الطلب للفيلا [E]', en: 'Deliver to the villa [E]' }, at: v.door, r: 4.5, act: 'e', done(n) { say(P, line(mpick(EGYPT_CHAT)), 3); earn(45 + RI(0, 2) * 5); n(); } }];
  foodTwist(steps, v);
  startMission('job', { title: { ar: 'دليفري كشري', en: 'Koshary delivery' }, job: true, timer: [0, 210], steps });
}

// Madame Nour's padel run, once a day for her driver. She only gets into a car she'd be seen in, and she tips in dollars.
const NOUR_LOOK = { head: 9, top: 'shirt', hair: '#6b4423', long: true, glasses: true, shirt: '#ffd1dc', pants: '#ffffff', bag: '#c8a27a', skin: '#c58a5c' };
const NOUR = {
  no: {
    toktok: ['Toktok?! La2 tab3an. Geeb 3arabeya bgad.', 'A toktok?! Absolutely not. Bring a real car.'],
    microbus: ['Microbus? Ana rayha padel, mesh el maw2af.', 'A microbus? I\'m going to padel, not the bus stand.'],
    sedan: ['Di 128? Di mafihash AC aslan. No.', 'Is that a 128? It doesn\'t even have AC. No.'],
    scooter: ['3ala scooter? Bel outfit da? No way.', 'On a scooter? In this outfit? No way.'],
    cart: ['3arabeyet karo?! OMG, hanzelha story… bas la2.', 'A donkey cart?! OMG, I\'m posting this. But no.'],
  },
  in: {
    suv: ['AC 3ala el max, please. Yalla 3al padel.', 'AC on max, please. Padel Club, yalla.'],
    golf: ['Golf cart? So cute. Yalla 3al padel.', 'A golf cart? So cute. Padel Club, yalla.'],
    taxi: ['Taxi abyad w eswed? Mashy… bas mat2olsh le 7ad.', 'A black-and-white taxi? Fine. Just don\'t tell anyone.'],
  },
  coming: ['Finally! Gaya.', 'Finally! Coming.'],
  wait: ['Hello?! Enta rayeh fein?', 'Hello?! Where are you going?'],
  bump: [['OMG! Bel ra7a!', 'OMG! Careful!'], ['Ya3ni, my nails!', 'My nails!'], ['Enta betsoo2 keda fe Masr?', 'Is this how you drive in Masr?']],
  hit: ['Enta 3amalt eh?! Sou2… just sou2.', 'Did you just… OMG. Drive. Just drive.'],
  ew: ['Ew, mahraganat? Ghayar el station, please.', 'Ew, mahraganat? Change the station, please.'],
  better: ['Akheeran. This is so Sahel.', 'Finally. This is so Sahel.'],
  fast: ['Bel ra7a! Ana lessa 3amla sha3ri.', 'Slow down! I just did my hair.'],
  masr: ['Wait, e7na fein? Da Masr?! E2fel el abwab!', 'Wait, where are we? Is this Masr?! Lock the doors!'],
  out: ['Enta rayeh fein?! W el AC?!', 'Where are you going?! What about the AC?!'],
  late: ['E7na late awi. El coach hayez3al.', 'We\'re so late. Coach is going to be mad.'],
  thanks: [['No tip. Ana literally kont hamoot.', 'No tip. I literally almost died.'], ['Thanks. El sewa2a kanet… okay.', 'Thanks. The driving was… okay.'], ['Merci! Khaly el ba2y. Dollar ya3ni, bokra yeb2a b aktar.', 'Merci! Keep the change. It\'s dollars, so it\'ll be worth more tomorrow.']],
  fail: ['Khalas! Hakallem sawa2 Papi.', 'That\'s it. I\'m calling Daddy\'s driver.'],
};
let RIDE = null;
const nourReady = () => { const f = G.flags, n = G.npcs.nour; return !!(f.staff && f.padelDay !== G.day && n && !n.hidden && n.state === 'static' && !RIDE && !MS.cur && Math.hypot(n.pos.x - WD.pos.padel.x, n.pos.z - WD.pos.padel.z) > 30); };
// the rear door on her side of the car (a golf cart has one passenger seat, beside you)
function nourDoor(v, s) { const k = s * (v.d.w / 2 + 0.6), b = v.type === 'golf' ? 0 : 0.85; return { x: v.pos.x + Math.cos(v.yaw) * k - Math.sin(v.yaw) * b, z: v.pos.z - Math.sin(v.yaw) * k - Math.cos(v.yaw) * b }; }
function nourPickup() {
  const v = P.vehicle, n = G.npcs.nour;
  if (NOUR.no[v.type]) { say(n, line(NOUR.no[v.type]), 3.5); gesture(n, 'cross', 3); return; }
  const lx = (n.pos.x - v.pos.x) * Math.cos(v.yaw) - (n.pos.z - v.pos.z) * Math.sin(v.yaw);
  RIDE = { v, s: v.type === 'golf' || lx > 0 ? 1 : -1, day: G.day, phase: 'board', t: 0, bumps: 0, hits: 0, mah: 0, bumpT: 0, st: AU.station, stT: 0, said: {} };
  say(n, line(NOUR.coming), 2.5); gesture(n, 'wave', 1);
  n.state = 'goto'; n.tgt = nourDoor(v, RIDE.s); n.onArrive = nourBoard;
}
function nourBoard() {
  const R = RIDE, n = G.npcs.nour; if (!R) return;
  if (MS.cur) { RIDE = null; return; } // something else started while she walked over
  const v = R.v, r = v.rider, p = makePerson(NOUR_LOOK);
  n.hidden = true; n.g.visible = false;
  seat(p); p.g.position.set(v.type === 'golf' ? -r[0] : R.s * Math.abs(r[0]), r[1] + 0.05 - (p.hy || 0.93) * p.g.scale.x, v.type === 'golf' ? r[2] : r[2] - (v.type === 'taxi' ? 0.6 : 0.85)); v.shell.add(p.g); // the back seat, like a proper madame (the old taxi's cabin is short)
  if (P.vehicle === v) heroize(p.g, true);
  R.p = p; R.phase = 'ride'; R.st = AU.station;
  say(v, line(NOUR.in[v.type]), 3.5);
  startMission('job', { title: { ar: 'مشوار البادل', en: 'Padel run' }, job: true, timer: [0, 90], fail: nourFail, steps: [
    { txt: { ar: 'وصّل مدام نور لنادي البادل', en: 'Drive Madame Nour to the Padel Club' }, at: () => RIDE && P.vehicle !== RIDE.v ? RIDE.v.pos : WD.pos.padel, r: 9, act: 'stop',
      need: () => RIDE && P.vehicle !== RIDE.v ? { ar: 'ارجع للعربية، مدام نور مستنياك [F]', en: 'Get back in the car, Madame Nour is waiting [F]' } : null,
      done(next) { nourDrop(); next(); } }] });
}
// she gets out on her side of the car
function nourOut() {
  const R = RIDE, n = G.npcs.nour; if (!R) return;
  if (R.p) { if (R.p.g.parent) R.p.g.parent.remove(R.p.g); R.p.mesh.geometry.dispose(); }
  for (const b of BUB) if (b.o === R.v) b.t = 0; // her last line from inside the car goes with her
  const d = nourDoor(R.v, R.s); n.pos.set(d.x, groundY(d.x, d.z), d.z); n.yaw = R.v.yaw; n.hidden = false; n.state = 'static'; n.update(0);
  RIDE = null;
}
function nourDrop() {
  const R = RIDE, f = G.flags, n = G.npcs.nour, pd = WD.pos.padel;
  const tip = clamp(5 - R.bumps - 2 * R.hits - (R.v.type === 'taxi' ? 2 : 0) - (R.mah > 3 ? 1 : 0), 0, 5);
  f.padelDay = R.day; f.padelMiss = false; f.padelRides = (f.padelRides || 0) + 1;
  nourOut(); say(n, line(NOUR.thanks[tip >= 4 ? 2 : tip ? 1 : 0]), 4.5); gesture(n, tip ? 'wave' : 'angry', 1.2);
  if (tip) { const e = Math.round(tip * G.usd); earn(e); toast(L.lang === 'ar' ? `بقشيش: ${num(tip)} دولار = ${egp(e)} بسعر النهارده` : `Tip: $${tip} = ${egp(e)} at today's rate`, 4, 'good'); }
  else toast(L.lang === 'ar' ? 'مفيش بقشيش.' : 'No tip.', 2.5, 'bad');
  shift(3);
  n.state = 'goto'; n.tgt = { x: pd.x + MR(-3, 3), z: pd.z - 1.5 }; n.onArrive = q => { q.yaw = 0; };
}
function nourFail() {
  if (!RIDE) return;
  G.flags.padelDay = RIDE.day; G.flags.padelMiss = true;
  nourOut(); say(G.npcs.nour, line(NOUR.fail), 4); gesture(G.npcs.nour, 'cross', 4);
}
function nourBump() { const R = RIDE; if (!R || R.phase !== 'ride' || R.bumpT > 0) return; R.bumps++; R.bumpT = 1.5; say(R.v, line(mpick(NOUR.bump)), 2.5); }
function nourHit() { const R = RIDE; if (!R || R.phase !== 'ride') return; R.hits++; say(R.v, line(NOUR.hit), 3); }
function rideTick(dt) {
  const R = RIDE, v = R.v, n = G.npcs.nour;
  if (R.phase === 'board') { // she walks to the car; drive off and she gives up
    if (Math.hypot(v.pos.x - n.pos.x, v.pos.z - n.pos.z) > 25) { RIDE = null; say(n, line(NOUR.wait), 3); gesture(n, 'angry', 1.5); n.tgt = { x: n.home.x, z: n.home.z }; n.onArrive = q => { q.yaw = q.home.yaw; }; }
    else n.tgt = nourDoor(v, R.s);
    return;
  }
  R.t += dt; R.bumpT -= dt;
  if (AU.station === 1 && P.vehicle === v) R.mah += dt;
  if (AU.station !== R.st) { R.st = AU.station; R.stT = 0; } else R.stT += dt;
  if (R.t < 3.5) return; // let her finish her first line
  const once = (k, c) => { if (c && !R.said[k]) { R.said[k] = true; say(v, line(NOUR[k]), 3.5); } };
  if (P.vehicle !== v) return once('out', true);
  once('ew', R.st === 1 && R.stT > 0.8);
  once('better', R.st === 2 && R.said.ew && R.stT > 0.8);
  once('fast', Math.abs(v.speed) > 24);
  once('masr', zoneAt(v.pos.x, v.pos.z) === 'masr');
  once('late', MS.timer > 0 && MS.timer < 20);
}

// ---------- interaction ----------
function candidates() {
  const out = [], near = (p, r) => p && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < r;
  if (MS.cur) { const s = MS.cur.m.steps[MS.step]; if (s && s.act === 'e' && !MS.busy && !MS.hint && near(stepTarget(s), s.r)) out.push({ label: tr(s.txt).replace(/\s*\[E\]/, ''), fn: () => finishStep(s) }); }
  if (!MS.cur && !P.vehicle) {
    for (const id in MIS) { const m = MIS[id]; if (!m.giver || !missionAvailable(id)) continue; const pos = m.giver === 'bridge' ? WD.pos.bridge : G.npcs[m.giver].pos; if (near(pos, 4)) out.push({ label: tr(STR.mission) + ': ' + tr(m.title), m: true, fn: () => startMission(id) }); }
    if (G.done.includes('m3') && near(WD.pos.koshary, 4)) out.push({ label: L.lang === 'ar' ? 'دليفري لـ Egypt (+٤٥)' : 'Delivery to Egypt (+45)', fn: jobDelivery });
  }
  lifeCands(near, out);
  if (!P.vehicle && !MS.busy) for (const [k, to] of [['busCairo', 'busSahel'], ['busSahel', 'busCairo']]) if (near(WD.pos[k], 3.5)) {
    const p = Math.round(price(120)); out.push({ label: (to === 'busSahel' ? (L.lang === 'ar' ? 'أتوبيس الساحل ← الساحل الطيب' : 'Sahel bus → Good Sahel') : (L.lang === 'ar' ? 'أتوبيس ← القاهرة (الدقي)' : 'Bus → Cairo (Dokki)')) + ' — ' + egp(p), fn: () => takeBus(to, p) });
  }
  if (!P.vehicle) for (const k in SHOPS) if (near(WD.pos[k], 3.4)) { const s = SHOPS[k]; out.push({ label: `${tr(s.item)} — ${s.base ? egp(price(s.base)) : (L.lang === 'ar' ? 'ببلاش' : 'free')}`, life: k === 'ahwa', fn: () => buy(k) }); }
  if (P.vehicle && Math.abs(P.vehicle.speed) < 2 && nourReady() && near(G.npcs.nour.pos, 12.5)) out.push({ label: L.lang === 'ar' ? 'وصّل نور للبادل (بقشيش بالدولار)' : 'Drive Nour to padel (tip in $)', fn: nourPickup });
  if (!P.vehicle && !DLG.open) for (const k of ['omhassan', 'abusamir', 'soheir', 'reda', 'nour', 'yasmine']) { const n = G.npcs[k]; if (n && !n.hidden && near(n.pos, 3.2) && hasTalk(k)) out.push({ label: (L.lang === 'ar' ? 'كلّم ' : 'Talk to ') + tr(WHO[k]), fn: () => { if (!n.waved) { n.waved = true; gesture(n, 'wave', 1.4); } const l = talkLine(k); l && say(n, line(l), 4.5); } }); }
  return out;
}
function interact() {
  const c = candidates(); if (!c.length) return;
  // a mission and something of your own with the same person: let the player choose
  let go = null;
  if (c[0].m && c.some(x => x.life)) return dialog([{ who: 'you', ar: '…', en: '…', choices: [...c.filter(x => x.m || x.life).slice(0, 3).map(x => ({ ar: esc(x.label), en: esc(x.label), fn: () => { go = x.fn; } })), { ar: 'لا، شكرًا', en: 'Not now' }] }], () => go && go());
  c[0].fn();
}
// the long-distance bus: three hours of the Desert Road in one cut
function takeBus(to, p) {
  if (G.money < p) { toast(L.lang === 'ar' ? 'الفلوس مش مكفية' : 'Not enough money', 2.5, 'bad'); return; }
  spend(p); const d = WD.pos[to]; P.pos.set(d.x, groundY(d.x, d.z) + 0.15, d.z); P.yaw = camYaw = to === 'busSahel' ? Math.PI : 0;
  G.dayT += 0.12; if (G.dayT >= 1) { G.dayT -= 1; newDay(); }
  for (const v of G.vehicles) if (v.ai) placeAI(v, false);
  for (const q of G.peds) relocatePed(q, true);
  EXs = hazeAt(d.x, d.z);
  toast(to === 'busSahel' ? (L.lang === 'ar' ? 'تلات ساعات أتوبيس على الصحراوي… وصلت الساحل الطيب.' : 'Three hours on the Desert Road later… Good Sahel.') : (L.lang === 'ar' ? 'تلات ساعات… ورجعت زحمة الدقي.' : 'Three hours later… back in Dokki traffic.'), 4);
}
function nearestVehicle() {
  let best = null, bd = 1e9;
  for (const v of G.vehicles) { if (v === G.police) continue; const d = Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) - v.cr; if (d < 2.6 && d < bd) { bd = d; best = v; } }
  return best;
}
function toggleVehicle() {
  if (P.vehicle) return exitVehicle();
  const v = nearestVehicle(); if (!v) return;
  if (v.ai) { // carjack
    const zone = v.ai.zone; v.ai = null; v.speed *= 0.3;
    const ped = new Ped(scene, zone, v.driverLook); v.dropDriver();
    const r = WD.pedRects.reduce((b, r) => { const d = Math.hypot(clamp(v.pos.x, r.x0, r.x1) - v.pos.x, clamp(v.pos.z, r.z0, r.z1) - v.pos.z); return d < b[0] ? [d, r] : b; }, [1e9, null])[1];
    ped.placeRect(r); ped.pos.set(v.pos.x - Math.cos(v.yaw) * 2, 0, v.pos.z + Math.sin(v.yaw) * 2); ped.s = ped.nearestS(); ped.pause = 1.5; ped.update(0); G.peds.push(ped);
    say(ped, line(mpick(zone === 'egypt' ? JACK_EGYPT : JACK_LINES)), 3); addHeat(1);
    setTimeout(() => aiCar(v.type, zone, false), 3000);
  }
  P.vehicle = v; v.speed = v.speed || 0; heroize(v.g, true);
  if (v.rider) v.seatPerson(P.p);
  else P.g.visible = false;
  AU.setStation(zoneAt(v.pos.x, v.pos.z) === 'egypt' ? 2 : (v.type === 'cart' ? 0 : 1));
  if (AU.station) toast(tr(RADIO[AU.station]) + ' · [R]', 1.6, 'radio');
  toast(tr(v.d.name), 1.4);
}
function exitVehicle() {
  const v = P.vehicle;
  P.vehicle = null; AU.setStation(0); AU.engine(false, 0, 1, v.type);
  if (P.g.parent !== scene) { P.g.parent.remove(P.g); scene.add(P.g); }
  P.g.visible = true; stand(P.p); heroize(v.g, false);
  const side = v.d.w / 2 + 0.9; P.pos.set(v.pos.x + Math.cos(v.yaw) * side, 0, v.pos.z - Math.sin(v.yaw) * side); P.y = 0;
  COL.push(P.pos, 0.45); P.yaw = v.yaw;
  // the sayes appears out of nowhere
  if (zoneAt(v.pos.x, v.pos.z) === 'masr' && ['taxi', 'sedan', 'suv', 'microbus'].includes(v.type) && Math.random() < 0.65 && G.time - (G.sayesT || -99) > 40) {
    G.sayesT = G.time; const sy = new Ped(scene, 'masr', { galabeya: true, shirt: '#5d6d7e', cap: '#e9e4d8', mustache: true });
    sy.state = 'static'; sy.pos.set(P.pos.x + Math.cos(v.yaw) * 2.2, 0, P.pos.z - Math.sin(v.yaw) * 2.2); sy.yaw = Math.atan2(P.pos.x - sy.pos.x, P.pos.z - sy.pos.z); sy.update(0);
    const p = Math.round(price(20)); setTimeout(() => { say(sy, fmt(SAYES, { p: egp(p) }), 3); }, 300);
    setTimeout(() => { spend(p); G.stats.sayes++; toast(fmt(SAYES_TOAST, { p: egp(p) }), 2.2); }, 1600);
    setTimeout(() => scene.remove(sy.g), 7000);
  }
}
function honk(v) {
  AU.horn(v ? v.d.horn : 'beep', 1);
  if (!v) return;
  for (const p of G.peds) if (p.state === 'walk' && Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 12 && Math.random() < 0.25) { p.pause = 0; p.speed = Math.min(2.4, p.speed * 1.4); }
}

// ---------- speech bubbles & toasts ----------
const BUB = [];
// a story character holds a gesture (wave, cross, angry, talk) for a moment, then goes back to talking or standing
function gesture(n, k, dur = 1.6) { if (n && n.p) { n.gest = k; n.gestT = dur; } }
function say(obj, text, dur = 3) {
  if (!obj || !text) return;
  for (const b of BUB) if (b.o === obj) { b.el.remove(); b.t = 0; }
  const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; el.dir = /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr';
  $('bubbles').appendChild(el); BUB.push({ el, o: obj, t: dur }); obj.talkT = Math.min(dur, 2.5);
}
function bubbles(dt) {
  const v = V3();
  for (let i = BUB.length - 1; i >= 0; i--) {
    const b = BUB[i]; b.t -= dt; if (b.t <= 0) { b.el.remove(); BUB.splice(i, 1); continue; }
    const p = b.o.pos || b.o; v.set(p.x, (p.y || 0) + (b.o.d ? 3.2 : 2.5), p.z);
    const d = v.distanceTo(cam.position); v.project(cam);
    if (v.z > 1 || d > 45) { b.el.style.display = 'none'; continue; }
    b.el.style.display = ''; b.el.style.transform = `translate(-50%,-100%) translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px)`;
    b.el.style.opacity = Math.min(1, b.t * 2);
  }
}
function toast(text, dur = 2, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text; $('toasts').appendChild(el); placeToasts();
  setTimeout(() => el.classList.add('out'), dur * 1000); setTimeout(() => el.remove(), dur * 1000 + 500);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
// compact HUD: the top-left stack runs far down a phone screen, so toasts go in the free gap between the
// top blocks (landscape) or just under them (portrait), never over the mission panel
let toastAt = '';
function placeToasts() {
  const t = $('toasts');
  if (!document.body.classList.contains('compact')) { if (toastAt) { t.style.cssText = ''; toastAt = ''; } return; }
  const W = innerWidth; let L = 8, R = W - 8, bot = 0;
  for (const e of [document.querySelector('.tl'), $('mmWrap'), $('place'), document.querySelector('.tr-btns')]) {
    const r = e.getBoundingClientRect(); if (!r.height) continue;
    bot = Math.max(bot, r.bottom); if (r.left + r.right < W) L = Math.max(L, r.right + 10); else R = Math.min(R, r.left - 10);
  }
  const at = R - L >= 160 ? `top:12px;left:${Math.round((L + R) / 2)}px;width:${Math.round(R - L)}px` : `top:${Math.round(bot + 8)}px`;
  if (at !== toastAt) { t.style.cssText = at; toastAt = at; }
}
function banner(a, b) { $('bannerA').textContent = a; $('bannerB').textContent = b; const el = $('banner'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
function popMoney(t, c) { const el = document.createElement('div'); el.className = 'pop'; el.textContent = t; el.style.color = c; $('moneyBox').appendChild(el); setTimeout(() => el.remove(), 1400); }
function popMeter(d) { const el = document.createElement('div'); el.className = 'pop meterpop'; el.textContent = (d > 0 ? 'Egypt +' : (L.lang === 'ar' ? 'مصر +' : 'Masr +')) + Math.abs(Math.round(d)); el.style.color = d > 0 ? '#9fd8ff' : '#ffd27a'; $('meter').appendChild(el); setTimeout(() => el.remove(), 1400); }
function newsTicker() { const items = [...NEWS].sort(() => Math.random() - .5).map(n => line(n)); $('tickerIn').textContent = items.join('   ◆   '); $('tickerIn').dir = L.lang === 'ar' ? 'rtl' : 'ltr'; }

// ---------- police ----------
function addHeat(n) { G.heat = clamp(G.heat + n, 0, 5); G.heatT = G.time; if (G.heat >= 1 && !G.police) spawnPolice(); }
function spawnPolice() {
  const z = zoneAt(P.pos.x, P.pos.z) === 'egypt' ? 'egypt' : 'masr';
  const ns = [...WD.nodes.values()].filter(n => n.zone === z).map(n => [n, Math.hypot(n.x - P.pos.x, n.z - P.pos.z)]).filter(([, d]) => d > 70 && d < 180);
  if (!ns.length) return;
  const [n] = mpick(ns); const v = new Vehicle(scene, 'police', n.x, n.z, Math.atan2(P.pos.x - n.x, P.pos.z - n.z)); v.cop = { stuck: 0, rev: 0 };
  G.vehicles.push(v); G.police = v; toast(tr(STR.wanted), 2, 'bad');
}
function policeUpdate(dt) {
  const v = G.police; if (!v) return;
  const tx = P.vehicle ? P.vehicle.pos : P.pos, dx = tx.x - v.pos.x, dz = tx.z - v.pos.z, d = Math.hypot(dx, dz);
  if (G.time - G.heatT > 14 && d > 70) { G.heat -= dt * 0.25; if (G.heat <= 0) { G.heat = 0; removePolice(); return; } }
  if (d > 240) { scene.remove(v.g); G.vehicles.splice(G.vehicles.indexOf(v), 1); G.police = null; spawnPolice(); return; }
  const want = Math.atan2(dx, dz), da = angDiff(v.yaw, want);
  let thr = d > 9 ? 1 : 0, steer = clamp(da * 2, -1, 1);
  if (v.cop.rev > 0) { v.cop.rev -= dt; thr = -1; steer = -steer; }
  else if (Math.abs(v.speed) < 1.2 && d > 10) { v.cop.stuck += dt; if (v.cop.stuck > 1.6) { v.cop.rev = 1.1; v.cop.stuck = 0; } } else v.cop.stuck = 0;
  if (d < 9) thr = v.speed > 2 ? -1 : 0;
  drive(v, thr, steer, false, dt, d < 30 ? (P.vehicle ? P.vehicle.d.max * 0.95 : 8) : null); vehHits(v, dt);
  v.sync(dt);
  const pv = P.vehicle ? Math.abs(P.vehicle.speed) : 0;
  if (d < 7 && pv < 3) { G.busted += dt; if (G.busted > 1.4) bust(); } else G.busted = Math.max(0, G.busted - dt);
  if (Math.random() < dt * 0.3 && d < 40) AU.tone(880, AU.ctx ? AU.ctx.currentTime : 0, 0.25, 'square', 0.03, AU.sfx, 660, 2000);
}
function removePolice() { const v = G.police; if (!v) return; scene.remove(v.g); G.vehicles.splice(G.vehicles.indexOf(v), 1); G.police = null; }
function bust() {
  const p = Math.round(price(200) + G.money * 0.08); spend(Math.min(p, Math.max(0, G.money))); G.heat = 0; G.busted = 0;
  say(G.police, line(['رخصك يا كابتن… كده مخالفة', 'License please… that\'s a ticket']), 3); toast(fmt(BUSTED, { p: egp(p) }), 3, 'bad');
  setTimeout(removePolice, 2500);
}

// ---------- physics ----------
function drive(v, thr, steer, hand, dt, cap) {
  const d = v.d, max = cap || d.max;
  if (thr > 0) v.speed += (v.speed < 0 ? d.acc * 2.2 : d.acc * (1 - 0.6 * v.speed / max)) * dt;
  else if (thr < 0) v.speed -= (v.speed > 0.5 ? d.acc * 2.2 : d.acc * 0.7) * dt;
  else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), (1.4 + Math.abs(v.speed) * 0.12) * dt);
  if (hand) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 12 * dt);
  v.speed = clamp(v.speed, -d.max * 0.35, max);
  const tf = clamp(Math.abs(v.speed) / 5, 0, 1) * (1 - 0.4 * Math.abs(v.speed) / d.max) * (hand ? 1.6 : 1);
  v.yaw += steer * d.turn * tf * dt * (v.speed < 0 ? -1 : 1);
  v.pos.x += fwdX(v.yaw) * v.speed * dt; v.pos.z += fwdZ(v.yaw) * v.speed * dt;
  const r = d.w / 2 + 0.1; let hit = null;
  for (const [cx, cz] of v.circles()) { const p = { x: cx, z: cz }, h = COL.push(p, r); if (h) { v.pos.x += p.x - cx; v.pos.z += p.z - cz; hit = h; } }
  for (const [cx, cz] of v.circles()) { const q = lagoonDepth(cx, cz, r); if (q.d < 1) { v.pos.x += q.px; v.pos.z += q.pz; hit = hit || true; } }
  if (hit) { const imp = Math.abs(v.speed); if (imp > 4) { v.speed *= -0.25; return imp; } v.speed *= 0.7; }
  return 0;
}
function vehHits(v, dt) {
  let worst = 0;
  for (const o of G.vehicles) {
    if (o === v) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
    const rr = v.d.w / 2 + o.d.w / 2 + 0.05; let hit = false;
    for (const a of v.circles()) for (const b of o.circles()) {
      const x = b[0] - a[0], z = b[1] - a[1], d2 = x * x + z * z;
      if (d2 < rr * rr) { const dd = Math.sqrt(d2) || 1, pen = rr - dd; v.pos.x -= x / dd * pen * 0.6; v.pos.z -= z / dd * pen * 0.6; o.pos.x += x / dd * pen * 0.4; o.pos.z += z / dd * pen * 0.4; hit = true; }
    }
    if (hit) { const imp = Math.abs(v.speed - (o.speed || 0) * Math.cos(angDiff(v.yaw, o.yaw))); if (imp > 3) { o.stun = 2; v.speed *= 0.35; if (o.ai && o.honkT <= 0) { o.honkT = 5; say(o, line(mpick(HONK_LINES)), 2.5); } } worst = Math.max(worst, imp); }
  }
  return worst;
}
function pedHits(v) {
  const sp = Math.abs(v.speed);
  for (const p of G.peds) {
    if (p.parked || p.state === 'down') continue;
    for (const [cx, cz] of v.circles()) {
      const dx = p.pos.x - cx, dz = p.pos.z - cz, d = Math.hypot(dx, dz), r = v.d.w / 2 + 0.45;
      if (d < r) {
        if (sp > 3.5) { const k = sp * 0.55; if (p.knock(fwdX(v.yaw) * k + dx / d * 3, fwdZ(v.yaw) * k + dz / d * 3)) { G.stats.hits++; AU.crash(0.4); G.shake = Math.max(G.shake, 0.25); if (v === P.vehicle) { addHeat(0.7); if (RIDE && RIDE.v === v) nourHit(); } p.onUp = q => say(q, line(mpick(q.zone === 'egypt' ? ANGRY_EGYPT : ANGRY_MASR)), 3); } }
        else { p.pos.x += dx / (d || 1) * (r - d); p.pos.z += dz / (d || 1) * (r - d); }
        break;
      }
    }
  }
}

// ---------- AI traffic ----------
function aiUpdate(v, dt) {
  const a = v.ai, ip = aiIdeal(v), fx = ip.ux, fz = ip.uz;
  let ts = v.d.cruise; const remain = a.len - a.t; if (remain < 12) ts = Math.min(ts, 4 + remain * 0.6);
  if (v.stun > 0) { v.stun -= dt; ts = 0; }
  let blocker = null;
  if (v.ghost > 0) v.ghost -= dt;
  else {
    const look = 4 + v.speed * 0.9 + v.d.len / 2;
    const test = (o, ow, ol) => { const dx = o.x - v.pos.x, dz = o.z - v.pos.z, al = dx * fx + dz * fz, lat = Math.abs(-dx * fz + dz * fx); return al > 0 && al < look + ol / 2 && lat < 1.3 + ow / 2; };
    for (const o of G.vehicles) { if (o === v) continue; if (Math.abs(o.pos.x - v.pos.x) > 25 || Math.abs(o.pos.z - v.pos.z) > 25) continue; if (test(o.pos, o.d.w, o.d.len)) { blocker = o; break; } }
    if (!blocker && !P.vehicle && test(P.pos, 0.6, 0.6)) blocker = P;
  }
  if (blocker) { ts = 0; v.wait += dt; if ((blocker === P || blocker === P.vehicle) && v.wait > 1.2 && v.honkT <= 0 && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 40) { v.honkT = 6; AU.horn(v.d.horn, 0.5); say(v, line(mpick(HONK_LINES)), 2.5); } if (v.wait > 3) { v.ghost = 1.3; v.wait = 0; } }
  else v.wait = 0;
  v.honkT -= dt;
  v.speed += clamp(ts - v.speed, -v.d.acc * 2 * dt, v.d.acc * dt);
  a.t += v.speed * dt;
  if (a.t >= a.len) {
    const opts = a.to.e.filter(n => n !== a.from && n.zone === a.zone && a.to.zone === a.zone);
    const nx = opts.length ? mpick(opts) : a.from; a.t -= a.len; a.from = a.to; a.to = nx; a.len = Math.hypot(a.to.x - a.from.x, a.to.z - a.from.z);
  }
  const ip2 = aiIdeal(v), k = Math.min(1, dt * 4), ox = v.pos.x, oz = v.pos.z;
  v.pos.x += (ip2.x - v.pos.x) * k; v.pos.z += (ip2.z - v.pos.z) * k;
  const mx = v.pos.x - ox, mz = v.pos.z - oz; if (mx * mx + mz * mz > 1e-5) v.yaw += angDiff(v.yaw, Math.atan2(mx, mz)) * Math.min(1, dt * 7);
  v.sync(dt);
}

// ---------- player ----------
function playerUpdate(dt) {
  const ax = axes(), frozen = DLG.open;
  if (P.vehicle) {
    const v = P.vehicle, hand = K.Space;
    const imp = Math.max(drive(v, frozen ? 0 : ax.y, frozen ? 0 : -ax.x, hand || frozen, dt), vehHits(v, dt));
    pedHits(v);
    if (imp > 6) { AU.crash(Math.min(1, imp / 20)); G.shake = Math.max(G.shake, Math.min(0.6, imp / 30)); if (imp > 14) { addHeat(0.35); G.health -= imp * 0.3; G.hurtT = G.time; } dust(v.pos, 6); if (RIDE && RIDE.v === v) nourBump(); }
    v.sync(dt); P.pos.copy(v.pos);
    if (Math.abs(v.speed) > 8 && zoneAt(v.pos.x, v.pos.z) !== 'egypt' && Math.random() < dt * 6) dust({ x: v.pos.x - fwdX(v.yaw) * v.d.len / 2, y: v.pos.y, z: v.pos.z - fwdZ(v.yaw) * v.d.len / 2 }, 1);
    AU.engine(true, v.speed, v.d.max, v.type);
    shiftPassive(v.d.eg * dt * 0.5);
    if (Math.abs(v.speed) < 0.5 && K.KeyH) {}
    return;
  }
  if (P.down > 0) { P.down -= dt; P.g.rotation.x = lerp(P.g.rotation.x, -1.5, dt * 8); animPerson(P.p, dt, { pose: 'down' }); if (P.down <= 0) P.g.rotation.x = 0; P.g.position.set(P.pos.x, P.pos.y, P.pos.z); return; }
  const wade = clamp((1 - lagoonDepth(P.pos.x, P.pos.z).d) * 7, 0, 1);
  const run = K.ShiftLeft || K.ShiftRight || Math.hypot(TJ.x, TJ.y) > 0.92, sp = (run ? 6.4 : 3.1) * (frozen ? 0 : 1) * (1 - 0.45 * wade);
  const fx = fwdX(camYaw), fz = fwdZ(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  let mx = fx * ax.y + rx * ax.x, mz = fz * ax.y + rz * ax.x; const m = Math.hypot(mx, mz);
  if (m > 0.05) { mx /= Math.max(1, m); mz /= Math.max(1, m); P.pos.x += mx * sp * dt; P.pos.z += mz * sp * dt; P.yaw += angDiff(P.yaw, Math.atan2(mx, mz)) * Math.min(1, dt * 12); P.ph += dt * sp * 2.2; }
  COL.push(P.pos, 0.42);
  for (const v of G.vehicles) for (const [cx, cz] of v.circles()) {
    const dx = P.pos.x - cx, dz = P.pos.z - cz, d = Math.hypot(dx, dz), r = v.d.w / 2 + 0.4;
    if (d < r && d > 0.001) { P.pos.x = cx + dx / d * r; P.pos.z = cz + dz / d * r; if (Math.abs(v.speed) > 7 && G.time - G.hurtT > 1.2) { G.health -= Math.abs(v.speed) * 1.5; G.hurtT = G.time; P.down = 1.6; G.shake = 0.4; AU.crash(0.5); say(P, line(mpick(ANGRY_MASR)), 2); } }
  }
  for (const p of G.peds) { if (p.parked) continue; const dx = p.pos.x - P.pos.x, dz = p.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 0.75 && d > 0.001) { p.pos.x += dx / d * (0.75 - d) * 0.6; p.pos.z += dz / d * (0.75 - d) * 0.6; P.pos.x -= dx / d * (0.75 - d) * 0.4; P.pos.z -= dz / d * (0.75 - d) * 0.4; } }
  P.vy -= 16 * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0;
  P.pos.y = groundY(P.pos.x, P.pos.z) + P.y - wade * 0.7;
  animPerson(P.p, dt, { speed: m > 0.05 ? sp * Math.min(1, m) : 0, pose: P.y > 0.05 ? 'air' : undefined });
  P.g.position.copy(P.pos); P.g.rotation.y = P.yaw;
  AU.engine(false, 0, 1, 'x');
}
// The compound's crystal lagoon: d is the elliptical distance (1 = shoreline, grown by pad); px/pz push a point back to it.
function lagoonDepth(x, z, pad = 0) {
  const L = WD.lagoonE; if (!L) return { d: 9, px: 0, pz: 0 };
  const ax = L.rx + pad, az = L.rz + pad, ex = (x - L.x) / ax, ez = (z - L.z) / az, d = Math.hypot(ex, ez);
  if (d >= 1) return { d, px: 0, pz: 0 };
  const k = d > 1e-3 ? 1 / d : 0, nx = d > 1e-3 ? ex * k : 0, nz = d > 1e-3 ? ez * k : 1;
  return { d, px: L.x + nx * ax - x, pz: L.z + nz * az - z };
}
function shiftPassive(d) { G.egypt = clamp(G.egypt + d, -100, 100); }

// ---------- camera ----------
const camPos = V3(), camTgt = V3();
function cameraUpdate(dt) {
  const v = P.vehicle;
  if (v && G.time - lastLook > 1.6) camYaw += angDiff(camYaw, v.yaw + (v.speed < -1 ? Math.PI : 0)) * Math.min(1, dt * 2.5);
  const port = cam.aspect < 1 ? 1.35 : 1, dist = (v ? v.d.cam : 4.5) * port, h = v ? 1.6 : 1.45;
  const tgt = V3(P.pos.x, P.pos.y + h, P.pos.z);
  // keep the camera out of buildings: first try lifting it over the obstacle, then pull it in
  let want, best = -1;
  for (const pitch of [camPitch, camPitch + 0.35, camPitch + 0.7, Math.max(camPitch + 0.7, 1.15)]) {
    const cp = Math.cos(pitch), w = V3(tgt.x - fwdX(camYaw) * dist * cp, tgt.y + Math.sin(pitch) * dist, tgt.z - fwdZ(camYaw) * dist * cp);
    const dir = w.clone().sub(tgt), L0 = dir.length(); dir.normalize(); let L1 = L0;
    for (let s = 0.8; s < L0; s += 0.6) { const q = tgt.clone().addScaledVector(dir, s); if (COL.inside(q.x, q.y, q.z)) { L1 = Math.max(0.8, s - 0.6); break; } }
    if (L1 > best + 0.5) { best = L1; want = tgt.clone().addScaledVector(dir, L1); }
    if (L1 >= L0 * 0.85) break;
  }
  if (want.y < groundY(want.x, want.z) + 0.4) want.y = groundY(want.x, want.z) + 0.4;
  camPos.lerp(want, 1 - Math.exp(-dt * (v ? 7 : 12))); camTgt.lerp(tgt, 1 - Math.exp(-dt * 14));
  cam.position.copy(camPos);
  // trauma-style shake: squared so small bumps barely register, smooth sines instead of per-frame noise
  if (G.shake > 0) { const k = SHAKE.on ? G.shake * G.shake * 1.7 : 0, t = G.time * 30; cam.position.x += Math.sin(t * 1.7) * k; cam.position.y += Math.sin(t * 2.3 + 1) * k * 0.7; cam.position.z += Math.sin(t * 1.1 + 2) * k * 0.5; G.shake = Math.max(0, G.shake - dt * 1.6); }
  cam.lookAt(camTgt);
  const f = (cam.aspect < 1 ? 74 : 62) + (v ? clamp(Math.abs(v.speed) / v.d.max, 0, 1) * 12 : 0); if (Math.abs(cam.fov - f) > 0.1) { cam.fov = lerp(cam.fov, f, dt * 3); cam.updateProjectionMatrix(); }
}

// ---------- dust puffs ----------
const PUFF = []; let puffTex;
function dust(p, n) {
  if (!puffTex) { const c = mkCanvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); puffTex = new THREE.CanvasTexture(c); }
  for (let i = 0; i < n; i++) {
    let s = PUFF.find(q => q.t <= 0); if (!s) { if (PUFF.length > 50) return; s = { sp: new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: '#c9b08a', transparent: true, depthWrite: false })), t: 0 }; scene.add(s.sp); PUFF.push(s); }
    s.t = 1; s.sp.visible = true; s.sp.position.set(p.x + MR(-.6, .6), (p.y || 0) + 0.4, p.z + MR(-.6, .6)); s.v = V3(MR(-1, 1), MR(0.5, 1.5), MR(-1, 1));
  }
}
function puffs(dt) { for (const s of PUFF) { if (s.t <= 0) continue; s.t -= dt * 1.2; s.sp.position.addScaledVector(s.v, dt); const k = 1 - s.t; s.sp.scale.setScalar(0.8 + k * 3); s.sp.material.opacity = Math.max(0, s.t) * 0.5; if (s.t <= 0) s.sp.visible = false; } }

// ---------- world update ----------
function newDay() {
  G.day++; const p = MR(0.03, 0.08); G.priceIdx *= 1 + p; G.usd += MR(0.2, 1.4);
  toast(fmt(INFL_MSG, { p: num(Math.round(p * 100)) }), 4.5, 'bad'); newsTicker();
  // Hajj Reda's "on the 1st": he does pay… in pounds that buy less
  const f = G.flags;
  if (f.covered && !f.repaid) { f.repaid = true; f.repaidLost = Math.max(1, Math.round((1 - (f.coverIdx || 1) / G.priceIdx) * 100)); setTimeout(() => { earn(50); toast(fmt(REDA_PAID, { p: num(f.repaidLost) }), 5.5, 'good'); save(); }, 5000); }
  lifeDay(); save();
}
let tick = 0, chatT = 3, frameN = 0;
const SHAKE = { on: (() => { try { return localStorage.getItem('masr-egypt-shake') !== 'off'; } catch (e) { return true; } })() };
function worldUpdate(dt) {
  G.time += dt; tick++;
  // day / inflation
  G.dayT += dt / DAY_LEN;
  if (G.dayT >= 1) { G.dayT -= 1; newDay(); }
  lighting();
  for (const t of WD.water) t.offset.x = (t.offset.x + dt * 0.012) % 1;
  // traffic
  for (const v of G.vehicles) { v.g.visible = Math.abs(v.pos.x - P.pos.x) < 280 && Math.abs(v.pos.z - P.pos.z) < 280; if (v.ai) aiUpdate(v, dt); else if (v !== P.vehicle && v !== G.police) { if (Math.abs(v.speed) > 0.1) { drive(v, 0, 0, true, dt); } v.sync(dt); } }
  if (tick % 30 === 0) for (const v of G.vehicles) if (v.ai && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) > 300) placeAI(v, false);
  policeUpdate(dt);
  // pedestrians
  for (const p of G.peds) { if (p.parked) continue; const near = Math.abs(p.pos.x - P.pos.x) < 110 && Math.abs(p.pos.z - P.pos.z) < 110; p.g.visible = near; if (near) p.update(dt); }
  if (tick % 20 === 0) for (const p of G.peds) if (p.parked || (p.state === 'walk' && Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) > 175)) relocatePed(p, false);
  if (G.peds.length > 52) { const i = G.peds.findIndex(p => Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) > 120); if (i >= 0) { scene.remove(G.peds[i].g); G.peds.splice(i, 1); } }
  for (const k in G.npcs) { const n = G.npcs[k], near = !n.hidden && Math.abs(n.pos.x - P.pos.x) < 120 && Math.abs(n.pos.z - P.pos.z) < 120; n.g.visible = near; if (near) n.update(dt); }
  updateExtras(dt); lifeTick(dt);
  // chatter
  chatT -= dt;
  if (chatT < 0) {
    chatT = MR(3.5, 7);
    const near = G.peds.filter(p => !p.parked && p.state === 'walk' && Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) < 16);
    if (near.length) { const p = mpick(near), arr = p.zone === 'egypt' ? EGYPT_CHAT : MASR_CHAT, i = Math.floor(Math.random() * arr.length); say(p, line(arr[i]), 3.2); if (arr === MASR_CHAT && i === 0) G.stats.asked++; }
  }
  // gates
  gates(dt);
  // zones
  const z = zoneAt(P.pos.x, P.pos.z);
  const rg = regionAt(P.pos.x, P.pos.z) || z;
  if (rg !== G.region) { const m = REGION_MSG[rg] || ZONE_MSG[z]; if (rg !== 'coast') banner(tr(m[0]), tr(m[1])); G.region = rg; }
  G.zone = z;
  shiftPassive(z === 'egypt' ? dt * 0.06 : z === 'masr' ? -dt * 0.03 : 0);
  // health
  if (G.time - G.hurtT > 4) G.health = Math.min(100, G.health + dt * 1.2);
  if (G.health <= 0) hospital();
  puffs(dt);
}
function hospital() {
  const p = Math.round(price(150)); spend(Math.min(p, Math.max(0, G.money))); G.health = 100; G.heat = 0; removePolice();
  if (P.vehicle) { P.vehicle.speed = 0; exitVehicle(); } P.pos.set(WD.pos.hospital.x, 0.15, WD.pos.hospital.z); P.down = 0; P.g.rotation.x = 0;
  if (MS.cur) failMission(); toast(fmt(HOSP, { p: egp(p) }), 4, 'bad');
}
function gates(dt) {
  for (const g of WD.gates) {
    const inside = g.axis === 'z' ? P.pos.x > g.x : P.pos.z < g.z, d = Math.hypot(P.pos.x - g.x, P.pos.z - g.z);
    let want = 0;
    if (d < 15) {
      if (inside) want = 1;
      else {
        const v = P.vehicle, vt = v && v.type; let ok = false, guard;
        if (g.id === 'main') { ok = LIFE.pass || G.egypt >= 50 || vt === 'suv' || vt === 'golf' || G.flags.staff; guard = G.npcs.guard_main; }
        else if (g.id === 'service') { ok = !v || ['scooter', 'toktok', 'cart', 'golf'].includes(vt); guard = G.npcs.guard_service; }
        else { ok = G.egypt >= 75 || vt === 'suv'; guard = G.npcs.guard_sahel; }
        want = ok ? 1 : 0;
        if (G.time - g.said > 6 && d < 13) {
          g.said = G.time;
          let l;
          if (g.id === 'service') l = ok ? mpick(GUARD.service) : ['العربيات الملاكي من البوابة الرئيسية.', 'Private cars use the main gate.'];
          else if (g.id === 'main') l = ok ? (G.flags.staff && G.egypt < 50 && vt !== 'suv' ? ['أهلًا يا سواق مدام نور، اتفضل', 'Ah, Madame Nour\'s driver. Go ahead.'] : mpick(GUARD.ok)) : mpick(GUARD.deny);
          else l = ok ? mpick(GUARD.sahelOk) : mpick(GUARD.sahelDeny);
          say(guard, line(l), 3.2);
        }
      }
    }
    g.open += clamp(want - g.open, -dt * 1.5, dt * 1.5);
    g.col.on = g.open < 0.85;
    if (g.axis === 'z') g.arm.rotation.x = -Math.PI / 2 * g.open; else g.arm.rotation.z = Math.PI / 2 * g.open;
  }
}

// ---------- lighting / sky ----------
const SHADOW_R = 70, _party = new THREE.Color();
let EXs = 0;
const C = (h) => new THREE.Color(h);
const SKY = { dayTop: C('#3f86cf'), dayHzM: C('#e9d3ab'), dayHzE: C('#cfe6f6'), setTop: C('#3a4a8a'), setHz: C('#f59a52'), nightTop: C('#04070f'), nightHz: C('#141c33'),
  sunDay: C('#fff2dc'), sunSet: C('#ff9a4d'), moon: C('#9fb6ff'), hemiDay: C('#fdf3e3'), hemiNight: C('#33467c'), gndDay: C('#8f7756'), gndNight: C('#1a1712') };
const _sd = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color();
function lighting() {
  const t = G.dayT, el = Math.sin((t - 0.25) * Math.PI * 2), day = clamp(el * 2.6 + 0.25, 0, 1), dusk = clamp(1 - Math.abs(el) * 4, 0, 1), night = 1 - day;
  EXs += (hazeAt(cam.position.x, cam.position.z) - EXs) * (Math.abs(hazeAt(cam.position.x, cam.position.z) - EXs) > 0.5 ? 1 : 0.03);
  const ex = EXs; // 0: Masr dust haze, 1: Egypt clear air
  const hzDay = SKY.dayHzM.clone().lerp(SKY.dayHzE, ex);
  const top = SKY.nightTop.clone().lerp(SKY.dayTop, day).lerp(SKY.setTop, dusk * 0.55), hz = SKY.nightHz.clone().lerp(hzDay, day).lerp(SKY.setHz, dusk * 0.75);
  scene.fog.color.copy(hz); scene.fog.near = lerp(45, 130, ex); scene.fog.far = lerp(420, 760, ex) * (0.62 + 0.38 * day);
  // sun path: rises in the east (+x), sets over the pyramids side
  const az = (t - 0.25) * Math.PI * 2; _sd.set(Math.cos(az) * 0.75, el, 0.35 + Math.sin(az) * 0.2).normalize();
  const U = RD.sky.material.uniforms; U.top.value.copy(top); U.hz.value.copy(hz); U.ground.value.copy(hz).multiplyScalar(0.8); U.sunDir.value.copy(_sd); U.night.value = clamp((night - 0.62) / 0.3, 0, 1); U.haze.value = 1 - ex * 0.55;
  U.sunCol.value.copy(SKY.sunDay).lerp(SKY.sunSet, dusk);
  RD.sky.position.copy(cam.position);
  // the directional light is the sun by day and a cool moon by night
  const moonUp = el < -0.05, ld = moonUp ? _sd.clone().negate() : _sd.clone(); ld.y = Math.max(ld.y, 0.16); ld.normalize();
  const snap = (2 * SHADOW_R) / sun.shadow.mapSize.x, tx = Math.round(P.pos.x / snap) * snap, tz = Math.round(P.pos.z / snap) * snap;
  sun.target.position.set(tx, 0, tz); sun.position.set(tx + ld.x * 260, ld.y * 260, tz + ld.z * 260);
  if (moonUp) { sun.color.copy(SKY.moon); sun.intensity = 0.8; }
  else { sun.color.copy(SKY.sunDay).lerp(SKY.sunSet, dusk); sun.intensity = 0.3 + 3.1 * day; }
  sun.shadow.intensity = moonUp ? 0.5 : 0.78 + 0.1 * ex;
  hemi.color.copy(SKY.hemiNight).lerp(SKY.hemiDay, day).lerp(SKY.setHz, dusk * 0.25); hemi.groundColor.copy(SKY.gndNight).lerp(SKY.gndDay, day);
  const party = CLUB.c ? night * clamp(1.5 - Math.hypot(CLUB.x - cam.position.x, CLUB.z - cam.position.z) / 40, 0, 1) : 0; if (party) hemi.color.lerp(_party.setHSL((G.time * 0.07) % 1, 0.45, 0.72), party * 0.6);
  hemi.intensity = 0.95 + 0.85 * day + party * 2.2; setActorEnvLevel(lerp(0.12, 1, day)); pbrEnv(lerp(0.07, 1, day));
  // water
  for (const w of RD.waters) { const u = w.uniforms; u.time.value = G.time; u.sunDir.value.copy(moonUp ? ld : _sd); u.sunCol.value.copy(sun.color).multiplyScalar(moonUp ? 0.5 : 1.2 * day + 0.1); u.sky.value.copy(hz).lerp(top, 0.35); u.lights.value = night; u.dayK.value = day; }
  // the city lights up as it gets properly dark (smoothstep on darkness, not a linear fade)
  let dark = clamp(1 - day * 1.3, 0, 1); dark = dark * dark * (3 - 2 * dark);
  const grid = LIFE.grid; // power cuts
  for (const m of WD.mats) m.emissiveIntensity = grid * dark * (m.userData.kind === 'shop' ? 0.62 : 1.0);
  for (const m of WD.signs) m.emissiveIntensity = grid * dark * 0.55;
  if (WD.lamps) WD.lamps.color.setScalar(lerp(0.4, 4.5, dark * grid));
  if (RD.pools) RD.pools.material.opacity = grid * dark * 0.42;
  NIGHT.dark = dark; FLORA.uT.value = G.time;
  // street glow, and the asphalt's sheen: horizon colour at grazing angles plus a streak under a low sun
  NIGHT_U.uGlow.value = grid * dark * 0.62; NIGHT_U.uSheen.value.copy(hz).multiplyScalar(0.1 + 0.32 * dusk + 0.1 * night); NIGHT_U.uSunD.value.copy(_sd); NIGHT_U.uSunC.value.copy(SKY.sunSet).multiplyScalar(dusk * 1.5 * clamp(el * 20 + 1, 0, 1));
  MAT.neon.color.setScalar(lerp(0.7, 3.2, dark) * (0.12 + 0.88 * grid));
  lightM.emissiveIntensity = 0.15 + dark * 3; tailM.emissiveIntensity = 0.25 + dark * 2; LOD_U.uHead.value = lightM.emissiveIntensity; LOD_U.uTail.value = tailM.emissiveIntensity;
  // grade: warm dusty Masr, clean saturated Egypt, cool nights
  if (RD.grade) { const u = RD.grade.uniforms;
    u.tint.value.set(lerp(1.05, 0.99, ex) * lerp(1, 0.92, night), 1.0, lerp(0.93, 1.03, ex) * lerp(1, 1.1, night)); u.sat.value = lerp(1.0, 1.16, ex) * lerp(1, 0.9, night); u.vig.value = 0.3 + 0.12 * night; }
  playerLights(dark); volLights(day, dusk, dark, ex, el, grid);
  if (RD.bloom) { RD.bloom.strength = lerp(0.3, 0.62, dark); RD.bloom.threshold = lerp(2.2, 0.95, dark); RD.bloom.radius = lerp(0.5, 0.5, dark); }
  renderer.toneMappingExposure = lerp(1.0, 1.22, dark); // the eye adapts to the dark
}

// ---------- night: lights that travel with the player ----------
// The player's vehicle carries a live headlight; the player (and that vehicle) get a warm fill from the camera side
// and a cool moonlit rim through their own materials (heroize), so they separate from a dark street. The spotlight
// is created once and kept in the scene (at zero by day) so the light count never changes and nothing recompiles.
const NIGHT = { dark: 0 };
const PL = {}, HEADK = { toktok: 0.55, golf: 0.45, scooter: 0.6, cart: 0.12 };
function makePlayerLights() {
  PL.head = new THREE.SpotLight('#fff0d8', 0, 70, 0.5, 0.65, 2); PL.head.castShadow = false;
  scene.add(PL.head, PL.head.target);
}
function playerLights(dark) {
  const v = P.vehicle, c = v ? v.pos : P.pos;
  if (v) { // headlights from the nose, aimed down the road
    const fx = fwdX(v.yaw), fz = fwdZ(v.yaw), n = v.d.len / 2;
    PL.head.position.set(c.x + fx * n, c.y + 0.9, c.z + fz * n); PL.head.target.position.set(c.x + fx * (n + 18), c.y, c.z + fz * (n + 18));
    PL.head.intensity = dark * 320 * (HEADK[v.type] ?? 1);
  } else PL.head.intensity = 0;
  HERO_U.uHeroFill.value.setRGB(1.0, 0.86, 0.7).multiplyScalar(dark * 0.34);
  HERO_U.uHeroRim.value.setRGB(0.5, 0.64, 1.0).multiplyScalar(dark * 0.55);
}

// ---------- where am I: nearest real street + district ----------
function placeName(x, z) {
  const A = L.lang === 'ar' ? 0 : 1, d = districtAt(x, z); let best = null, bd = 14;
  const near = (tab, v, key) => { for (const k in tab) { const dd = Math.abs(+k - v); if (dd < bd) { bd = dd; best = tab[k]; } } };
  if (z > WD.CITYN && x < -35) { near(STREETS.x, x); near(STREETS.z, z); }
  else if (x > 35 && x < 100 && z > WD.CITYN - 5) { if (Math.abs(x - 50) < 12) best = STREETS.x[50]; for (const k in STREETS.bridge) if (Math.abs(+k - z) < 10) best = STREETS.bridge[k]; }
  else if (x > -35 && x <= 35) { for (const k in STREETS.bridge) if (Math.abs(+k - z) < 10) best = STREETS.bridge[k]; }
  else if (d[1].startsWith('Fifth')) { const sx = {}; for (const k of WD.CX) sx[k] = STREETS.x[k]; near(sx, x); near(STREETS.zE, z); }
  return best && best[A] !== d[A] ? `${best[A]} · ${d[A]}` : d[A];
}

// ---------- HUD ----------
let hudT = 0;
function hud(force) {
  if (!force && G.time - hudT < 0.12) return; hudT = G.time;
  $('money').textContent = egp(G.money);
  const mins = Math.floor(G.dayT * 1440), hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(mins % 60).padStart(2, '0');
  $('clock').innerHTML = `${tr(STR.day)} ${num(G.day)} · <bdi dir="ltr">${L.lang === 'ar' ? num(+hh, 0).padStart(2, '٠') + ':' + num(+mm, 0).padStart(2, '٠') : hh + ':' + mm}</bdi>`;
  $('usd').textContent = `${tr(STR.usd)} ${num(G.usd, 2)}`;
  const pl = placeName(P.pos.x, P.pos.z); if ($('place').textContent !== pl) $('place').textContent = pl;
  $('knob2').style.left = ((G.egypt + 100) / 2) + '%';
  $('identLbl').textContent = tr(IDENT[identIdx()][1]);
  $('hp').style.width = clamp(G.health, 0, 100) + '%';
  $('heat').innerHTML = G.heat > 0.05 ? Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.ceil(G.heat) ? 'on' : ''}"></i>`).join('') : '';
  lifeHud();
  // mission panel
  const mp = $('mission');
  if (MS.cur && MS.cur.m.steps[MS.step]) {
    const s = MS.cur.m.steps[MS.step]; mp.hidden = false;
    $('mTitle').textContent = tr(MS.cur.m.title);
    $('mText').textContent = MS.hint ? tr(MS.hint) : tr(s.txt);
    $('mText').className = MS.hint ? 'warn' : '';
    $('mTimer').textContent = MS.timer > 0 ? `${tr(STR.timeLeft)} ${num(Math.floor(MS.timer / 60))}:${num(Math.floor(MS.timer % 60), 0).padStart(2, L.lang === 'ar' ? '٠' : '0')}` : '';
  } else mp.hidden = true;
  if ($('toasts').childElementCount) placeToasts();
  // vehicle
  const v = P.vehicle; $('speedo').hidden = !v;
  if (v) { $('spd').textContent = num(Math.round(Math.abs(v.speed) * 3.6)); $('vname').textContent = tr(v.d.name); $('radio').textContent = tr(RADIO[AU.station]); }
  // prompt
  const c = (!DLG.open && !G.map) ? candidates()[0] : null, nv = !P.vehicle && !DLG.open ? nearestVehicle() : null;
  const pr = []; if (c) pr.push(`<span><kbd>E</kbd>${esc(c.label)}</span>`);
  if (nv) pr.push(`<span><kbd>F</kbd>${esc(tr(STR.enter) + ' ' + tr(nv.d.name))}</span>`);
  if (P.vehicle) pr.push(`<span class="dim"><kbd>F</kbd>${esc(tr(STR.exitV))}</span>`);
  $('prompt').innerHTML = pr.join('');
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- minimap & big map ----------
function markerList() {
  const out = [];
  if (MS.cur) { const s = MS.cur.m.steps[MS.step]; if (s) { const t = stepTarget(s); out.push({ x: t.x, z: t.z, c: '#ffd400', big: true }); } }
  else for (const id in MIS) { const m = MIS[id]; if (m.giver && missionAvailable(id)) { const p = m.giver === 'bridge' ? WD.pos.bridge : G.npcs[m.giver].pos; out.push({ x: p.x, z: p.z, c: '#00e0c6', big: true, id }); } }
  if (!MS.cur) { if (G.done.includes('m2')) out.push({ x: G.npcs.hamada.pos.x, z: G.npcs.hamada.pos.z, c: '#7fd3ff' }); if (G.done.includes('m3')) out.push({ x: WD.pos.koshary.x, z: WD.pos.koshary.z, c: '#7fd3ff' }); if (nourReady()) out.push({ x: G.npcs.nour.pos.x, z: G.npcs.nour.pos.z, c: '#7fd3ff' }); }
  for (const p of lifeMarks()) out.push({ x: p.x, z: p.z, c: '#ff8a5c' });
  if (G.police) out.push({ x: G.police.pos.x, z: G.police.pos.z, c: '#ff3b3b' });
  return out;
}
function minimap() {
  const cv = $('mm'), S = cv.width, g = cv.getContext('2d'), view = P.vehicle && Math.abs(P.vehicle.speed) > 18 ? 360 : 260, x0 = P.pos.x - MAPB.x0 - view / 2, z0 = P.pos.z - MAPB.z0 - view / 2;
  g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.clip();
  g.fillStyle = '#d9bf8f'; g.fillRect(0, 0, S, S);
  g.drawImage(WD.mapCanvas, x0, z0, view, view, 0, 0, S, S);
  const k = S / view, R0 = S / 2 - 10;
  for (const m of markerList()) {
    let px = (m.x - MAPB.x0 - x0) * k - S / 2, py = (m.z - MAPB.z0 - z0) * k - S / 2; const d = Math.hypot(px, py);
    if (d > R0) { px *= R0 / d; py *= R0 / d; }
    g.fillStyle = m.c; g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2 + px, S / 2 + py, m.big ? 7 : 5, 0, 7); g.fill(); g.stroke();
  }
  g.translate(S / 2, S / 2); g.rotate(Math.PI - (P.vehicle ? P.vehicle.yaw : P.yaw));
  g.fillStyle = '#fff'; g.strokeStyle = '#c8102e'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 22px Cairo, sans-serif'; g.textAlign = 'center'; g.fillText(L.lang === 'ar' ? 'ش' : 'N', S / 2, 26);
}
// the big map has two sheets: Greater Cairo, and the road to the North Coast. Click to switch.
const MAPV = { cairo: { x0: -500, z0: -500, s: 1000 }, coast: { x0: -1400, z0: -1440, s: 1200 } };
function toggleMap(v) {
  G.map = v; $('bigmap').hidden = !v; if (!v) return;
  if (document.pointerLockElement) document.exitPointerLock();
  G.mapView = P.pos.z < -560 ? 'coast' : 'cairo'; drawBigMap();
}
function drawBigMap() {
  const cv = $('bm'), S = cv.width, g = cv.getContext('2d'), V = MAPV[G.mapView], k = S / V.s, A = L.lang === 'ar';
  const X = x => (x - V.x0) * k, Z = z => (z - V.z0) * k;
  g.fillStyle = '#d9bf8f'; g.fillRect(0, 0, S, S);
  g.drawImage(WD.mapCanvas, V.x0 - MAPB.x0, V.z0 - MAPB.z0, V.s, V.s, 0, 0, S, S);
  g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)';
  const lab = (t, x, z, c = '#fff') => { g.fillStyle = c; g.strokeText(t, X(x), Z(z)); g.fillText(t, X(x), Z(z)); };
  if (G.mapView === 'cairo') { g.save(); g.font = `${Math.round(S / 24)}px Lalezar, Cairo, sans-serif`; g.globalAlpha = 0.55; lab(A ? 'مصر' : 'MASR', -240, 140, '#ffe7a8'); lab('EGYPT', 270, -60, '#e6f6ff'); g.restore(); }
  g.save(); g.font = `bold ${Math.round(S / 44)}px Cairo, sans-serif`;
  for (const [x, z, n] of [...MAP_LABELS, ...COAST_LABELS]) lab(A ? n[0] : n[1], x, z, '#fff');
  if (G.mapView === 'cairo') {
    g.font = `600 ${Math.round(S / 62)}px Cairo, sans-serif`; g.lineWidth = 3;
    for (const zz of [-140, 0, 210, 350]) lab(STREETS.z[zz][A ? 0 : 1], -300, zz - 9, '#ffe9b0');
    for (const xx of [-190, -260]) { g.save(); g.translate(X(xx) - 8, Z(-250)); g.rotate(-Math.PI / 2); g.strokeText(STREETS.x[xx][A ? 0 : 1], 0, 0); g.fillStyle = '#ffe9b0'; g.fillText(STREETS.x[xx][A ? 0 : 1], 0, 0); g.restore(); }
    for (const bz of WD.BR) lab(STREETS.bridge[bz][A ? 0 : 1], 0, bz - 12, '#cfeaff');
    lab(A ? '↑ الساحل الشمالي' : '↑ North Coast', NC.DX, -470, '#ffe9b0');
  } else lab(A ? '↓ القاهرة' : '↓ Cairo', NC.DX + 70, -400, '#ffe9b0');
  g.restore();
  const used = [];
  for (const m of markerList()) {
    g.fillStyle = m.c; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(X(m.x), Z(m.z), m.big ? 10 : 7, 0, 7); g.fill(); g.stroke();
    if (!m.id) continue;
    let lz = m.z - 18 * V.s / 1000; while (used.some(u => Math.abs(u.x - m.x) < 120 && Math.abs(u.z - lz) < 24 * V.s / 1000)) lz -= 24 * V.s / 1000; used.push({ x: m.x, z: lz });
    g.save(); g.font = `bold ${Math.round(S / 40)}px Cairo, sans-serif`; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)'; lab(tr(MIS[m.id].title), m.x, lz, '#00e0c6'); g.restore();
  }
  g.save(); g.translate(X(P.pos.x), Z(P.pos.z)); g.rotate(Math.PI - (P.vehicle ? P.vehicle.yaw : P.yaw)); g.fillStyle = '#fff'; g.strokeStyle = '#c8102e'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 11); g.lineTo(0, 5); g.lineTo(-11, 11); g.closePath(); g.fill(); g.stroke(); g.restore();
  g.save(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, S - 44, S, 44); g.fillStyle = '#fff'; g.font = `600 ${Math.round(S / 46)}px Cairo, sans-serif`; g.textAlign = 'center';
  g.fillText(G.mapView === 'cairo' ? (A ? 'القاهرة والجيزة · اضغط على الخريطة: الساحل الشمالي' : 'Cairo & Giza · click the map for the North Coast') : (A ? 'الطريق للساحل الشمالي · اضغط على الخريطة: القاهرة' : 'The road to the North Coast · click the map for Cairo'), S / 2, S - 15); g.restore();
}

// ---------- ending ----------
function showEnding() {
  const f = G.flags, A = L.lang === 'ar', e = f.ending || 'both';
  const T = { masr: ['ابن مصر', 'A son of Masr'], egypt: ['Welcome to Egypt', 'Welcome to Egypt'], both: ['ساكن على الكوبري', 'Living on the bridge'] }[e];
  const tea = egp(price(10)), kosh = egp(price(40)), usd = num(G.usd, 2);
  const body = {
    masr: [`رجعت للقهوة. عم صلاح صب لك شاي من غير ما تطلب، والشاي بقى بـ${tea}. الدولار بقى ${usd}، ولسه فيه حد بيسألك بكام.`, `You went back to the ahwa. Uncle Salah poured your tea without asking; it's ${tea} now. The dollar is at ${usd}, and someone still asks you what it's at.`],
    egypt: [`اتعلمت تقول literally من غير ما تضحك. الأمن بيقولك Welcome back. بس كل ما الـ Spanish latte يغلى، بتفتكر الكشري اللي بقى بـ${kosh}.`, `You learned to say "literally" with a straight face. Security says "welcome back". But every time the Spanish latte goes up, you remember koshary, now ${kosh}.`],
    both: f.staff ? ['بتشتغل في Egypt وبتنام في مصر. بتعدي الكوبري مرتين في اليوم، ومش متأكد أنهي ناحية هي الحقيقية. يمكن الاتنين.', 'You work in Egypt and sleep in Masr. You cross the bridge twice a day and can\'t say which side is the real one. Maybe both.']
      : ['بتعدي الكوبري كل يوم: من ناحية الطوب الأحمر للناحية الإزاز وبالعكس، ومش متأكد أنهي ناحية هي الحقيقية. يمكن الاتنين.', 'You cross the bridge every day, from the red-brick side to the glass side and back, and can\'t say which side is the real one. Maybe both.'],
  }[e];
  const extra = [];
  if (f.generous) extra.push(['حمادة لسه بيقول للموقف كله إنك «ابن أصول».', 'Hamada still tells the whole stand you\'re "from good stock".']);
  else if (f.tookCut) extra.push(['حمادة لسه بياخد ١٢٠ من كل ٢١٠. البنزين غلي تاني.', 'Hamada still takes 120 of every 210. Fuel went up again.']);
  if (f.staff) extra.push(['بقيت سواق نور. هي لسه مش عارفة مصر فين، بس بتقول عليك «so sweet».', 'You drive for Nour now. She still can\'t find Masr on a map, but says you\'re "so sweet".']);
  if (f.padelRides) { const r = f.padelRides; extra.push([`وصّلت نور البادل ${r === 1 ? 'مرة واحدة' : r === 2 ? 'مرتين' : r <= 10 ? num(r) + ' مرات' : num(r) + ' مرة'}. بتدّي البقشيش بالدولار: الفلوس الوحيدة في اللعبة دي اللي بتزيد.`, `You drove Nour to padel ${r === 1 ? 'once' : r + ' times'}. She tips in dollars: the only pay in this game that goes up.`]); }
  if (f.declined) extra.push(['رفضت شغل السواق. عم صلاح قال: «الكرامة مابتتشربش، بس بتخليك تنام».', 'You turned down the driver job. Uncle Salah said: "You can\'t drink dignity, but it lets you sleep."']);
  if (f.repaid) extra.push([`الحاج رضا رجّع الخمسين فعلًا… بعد ما الأسعار زادت ${num(f.repaidLost)}٪. كلمته ماتغيرتش، الجنيه هو اللي اتغير.`, `Hajj Reda did pay back the 50, after prices rose ${f.repaidLost}%. His word held. The pound didn't.`]);
  else if (f.covered) extra.push(['الحاج رضا لسه عليه خمسين ليك. هيدفعهم «أول الشهر».', 'Hajj Reda still owes you 50. He\'ll pay "on the 1st".']);
  if (f.truth) extra.push(['أم حسن عملت للحاج رضا محاضرة سمعها الشارع كله.', 'Om Hassan lectured Hajj Reda so loudly the whole street heard.']);
  if (f.invited) extra.push(['ياسمين وصحابها جم الساحل الطيب وأكلوا درة. نزلوا ستوري: «so authentic».', 'Yasmine and friends came to Good Sahel for corn. Their story caption: "so authentic".']);
  if (f.stayed) extra.push(['فضلت في الحفلة. ماقدرتش تشتري ولا كوباية… بس الأغاني كانت حلوة.', 'You stayed at the party. You couldn\'t afford a single drink… but the music was good.']);
  if (G.stats.sayes) extra.push([`دفعت للسايس ${num(G.stats.sayes)} مرة. محدش عارف هو بيظهر منين.`, `You paid the parking guy ${G.stats.sayes} times. Nobody knows where he comes from.`]);
  lifeEnding(extra);
  const pct = Math.round((G.priceIdx - 1) * 100);
  const stats = [`في ${num(G.day)} ${G.day >= 3 && G.day <= 10 ? 'أيام' : 'يوم'}: الأسعار زادت ${num(pct)}٪، والدولار من ٤٩٫٦٠ لـ ${usd}، واتسألت «الدولار بكام؟» ${num(G.stats.asked)} مرة.`, `In ${G.day} day(s), prices rose ${pct}%, the dollar went from 49.60 to ${usd}, and you were asked "what's the dollar at?" ${G.stats.asked} times.`];
  const meter = G.egypt < 0 ? (A ? `عداد الهوية: مصر ${num(Math.round(-G.egypt))}` : `Identity meter: Masr ${Math.round(-G.egypt)}`) : (A ? `عداد الهوية: Egypt ${num(Math.round(G.egypt))}` : `Identity meter: Egypt ${Math.round(G.egypt)}`);
  $('endTitle').textContent = A ? T[0] : T[1];
  $('endBody').innerHTML = [body, ...extra].map(l => `<p>${esc(A ? l[0] : l[1])}</p>`).join('') + `<p class="stat">${esc(A ? stats[0] : stats[1])}<br>${esc(meter)}</p>` +
    `<p class="close">${esc(A ? 'مصر وEgypt نفس البلد ونفس النيل. الفرق في مين بيعدي الكوبري كل يوم… ومين بيشوفه من فوق بس.' : 'Masr and Egypt are one country and one Nile. The difference is who crosses the bridge every day, and who only sees it from above.')}</p>`;
  $('end').hidden = false; G.paused = true; save();
}

// ---------- attract mode (behind the title screen) ----------
function attract(dt) {
  G.time += dt; lighting();
  const t = G.time * 0.05; cam.position.set(Math.cos(t) * 170, 70, Math.sin(t) * 170); cam.lookAt(0, 8, 0);
  for (const v of G.vehicles) if (v.ai) aiUpdate(v, dt);
  for (const t2 of WD.water) t2.offset.x = (t2.offset.x + dt * 0.012) % 1;
}

// contact shadows for everything that moves
const BL = [], BM = [];
function blobsUpdate() {
  BL.length = 0;
  for (const v of G.vehicles) if (v.g.visible) BL.push([v.pos.x, v.pos.z, v.yaw, v.d.w * 1.5, v.d.len * 1.25, v.pos.y]);
  for (const p of G.peds) if (p.g.visible && p.state !== 'down') BL.push([p.pos.x, p.pos.z, 0, 1.1, 1.1, p.pos.y]);
  for (const k in G.npcs) { const n = G.npcs[k]; if (n.g.visible) BL.push([n.pos.x, n.pos.z, 0, 1.1, 1.1, n.pos.y]); }
  if (!P.vehicle && lagoonDepth(P.pos.x, P.pos.z).d >= 1) BL.push([P.pos.x, P.pos.z, 0, 1.15, 1.15, groundY(P.pos.x, P.pos.z)]);
  updateBlobs(BL, P.pos.x, P.pos.z);
  // traffic headlights reach the road at night (the player's own car has a real spotlight instead)
  BM.length = 0;
  if (NIGHT.dark > 0.01) for (const v of G.vehicles) if (v.ai && v.g.visible && v.type !== 'cart') { const k = HEADK[v.type] ?? 1; BM.push([v.pos.x, v.pos.z, v.yaw, v.d.len / 2, v.pos.y, (v.d.w + 3.4) * (0.6 + 0.4 * k), 14 * (0.55 + 0.45 * k)]); }
  updateBeams(BM, P.pos.x, P.pos.z, NIGHT.dark * 0.36);
}

// ---------- main loop ----------
function loop() {
  requestAnimationFrame(loop);
  clock.update(); const dt = Math.min(0.05, clock.getDelta());
  updateBoats(dt, performance.now() / 1000);
  if (!G.started) { attract(dt); drawFrame(); return; }
  if (!G.paused && !G.map) {
    playerUpdate(dt); worldUpdate(dt); missionUpdate(dt); if (RIDE) rideTick(dt); cameraUpdate(dt); bubbles(dt);
    // markers
    MK.target.g.visible = false; MK.givers.forEach(m => m.g.visible = false); MK.shops.forEach(m => m.g.visible = false);
    if (MS.cur) { const s = MS.cur.m.steps[MS.step]; if (s && !MS.busy) { const t = stepTarget(s); placeMk(MK.target, t.x, t.z, s.r > 6 ? 2.5 : 1); } }
    else { let i = 0; for (const id in MIS) { const m = MIS[id]; if (m.giver && missionAvailable(id) && i < MK.givers.length) { const p = m.giver === 'bridge' ? WD.pos.bridge : G.npcs[m.giver].pos; placeMk(MK.givers[i++], p.x, p.z); } } }
    let j = 0; for (const p of lifeMarks()) placeMk(MK.shops[j++], p.x, p.z, 0.7);
    for (const k of [...Object.keys(SHOPS), 'busCairo', 'busSahel']) { const p = WD.pos[k]; if (p && j < MK.shops.length && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 60) placeMk(MK.shops[j++], p.x, p.z, 0.6); }
    hud(); if (tick % 2 === 0) minimap();
    blobsUpdate();
    if (tick % 1800 === 0) save();
    if (tick % 30 === 0) storyTick();
  }
  farTraffic(G.vehicles, cam.position.x, cam.position.z, P && P.vehicle);
  if (frameN++ % 8 === 0) { const cf = scene.fog.far + 40; updateParked(cam.position.x, cam.position.z, cf); distanceCull(cam.position.x, cam.position.z, cf); }
  drawFrame(); gfxGovern(clock.getDelta() * 1000);
}

{ const boot = () => init().catch(e => { console.error(e); $('loading').textContent = 'Error: ' + e.message; });
  if (document.readyState === 'complete') boot(); else addEventListener('load', boot); }
