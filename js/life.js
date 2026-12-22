'use strict';
// ---------- making a living: rent, the gam'eya, a microbus of your own, later missions, shifts that go sideways ----------
// Everything here is kept in G.flags, so older saves simply start without it.
const LIFE = { grid: 1, cut: 0, q: [], back: [], pax: null, follow: null, goalT: 40, score: [1, 1], said: {} };
const T2 = (ar, en) => ({ ar, en });
const r5 = n => Math.max(5, Math.round(n / 5) * 5);
const has = m => G.done.includes(m);
const rentNow = () => r5(price(160));
const busPrice = () => r5(4200 * G.priceIdx * (G.usd / 49.6)); // spare parts come in dollars, so it climbs faster than koshary
const billNow = () => { const b = G.flags.bill; return b ? rentNow() + (b.gam ? 100 : 0) : 0; };
const ask = (who, ar, en, choices) => dialog([D(who, ar, en, choices)]);
const no = { ar: 'لا، شكرًا', en: 'Not now' };
const BASE_POS = { home: { x: -66.5, z: 9.7 }, medical: { x: 139.6, z: -87 }, impound: { x: 71, z: 275 }, window2: { x: -160, z: -79 }, iftar: { x: -74, z: -7.6 } };

Object.assign(WHO, { nagat: T2('الحاجة نجاة (صاحبة البيت)', 'Hajja Nagat (landlady)'), officer: T2('أمين الشرطة', 'The officer'), clerk: T2('موظف شباك ٢', 'Clerk, window 2'), reception: T2('الاستقبال', 'Reception'), rider: T2('راكب', 'Rider') });

// ---------- places ----------
function lifeWorld(scene) {
  Object.assign(WD.pos, BASE_POS);
  const box = (x, z) => B('plain', x, z).b;
  // your building: a steel door, a step, the landlady's plant pots
  { const h = WD.pos.home, Q = box(h.x, h.z); Q.box(h.x, 0.15, 10.93, 1.5, 2.5, 0.12, '#4a5a4a', { ao: false }); Q.box(h.x, 0.15, 10.86, 0.04, 2.3, 0.03, '#2a332a', { ao: false }); Q.box(h.x + 0.2, 1.2, 10.84, 0.1, 0.16, 0.05, '#c9a04a', { ao: false }); Q.box(h.x, 0.15, 10.6, 1.9, 0.14, 0.7, '#cfc5b0', { ao: false });
    for (const s of [-1, 1]) { Q.geo(new THREE.CylinderGeometry(0.2, 0.15, 0.34, 9), mtx(h.x + s * 1.25, 0.32, 10.6), '#a5522c'); inst('flowP', mtx(h.x + s * 1.25, 0.42, 10.6, s, 0.8, 1.2, 0.8), '#ffffff'); }
    sign(scene, 'عمارة ٧', '#2b4b7a', '#ffffff', h.x, 2.95, 10.84, Math.PI, 1.5, 0.42); }
  // the private medical centre inside the compound
  { const x = 151, z = -87, G_ = B('glass', x, z).b, Q = box(x, z); G_.box(x, 0, z, 18, 7, 18, '#ffffff'); Q.box(x, 7, z, 18.8, 0.5, 18.8, '#f4f2ec'); COL.box(x - 9, x + 9, z - 9, z + 9, 7, { bld: 'glass' });
    Q.box(x - 11, 3.1, z, 4.4, 0.25, 7, '#ffffff'); for (const s of [-1, 1]) Q.box(x - 12.8, 0.12, z + s * 3.1, 0.2, 3, 0.2, '#e2dccd'); sign(scene, 'THE RESIDENCE MEDICAL\nمركز طبي', '#ffffff', '#c8102e', x - 9.1, 5.3, z, -Math.PI / 2, 10, 2.2);
    Q.box(x - 9.3, 7.9, z, 0.3, 2.4, 0.8, '#c8102e', { ao: false }); Q.box(x - 9.3, 8.7, z, 0.3, 0.8, 2.4, '#c8102e', { ao: false }); }
  // traffic police impound, on the strip by the compound wall
  { const Q = box(82, 275); Q.box(82, 0.1, 275, 21, 0.04, 26, '#8d8577', { ao: false });
    const post = (x, z) => { Q.box(x, 0.1, z, 0.12, 2.2, 0.12, '#8a8f94', { ao: false }); }, rail = (x0, x1, z0, z1) => { for (const y of [0.5, 1.2, 1.9]) Q.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0 || 0.05, 0.05, z1 - z0 || 0.05, '#9aa0a6', { ao: false }); COL.box(x0 - .1, x1 + .1, z0 - .1, z1 + .1, 2.2); };
    for (let k = 0; k <= 7; k++) { post(72 + k * 3, 262); post(72 + k * 3, 288); } for (let k = 1; k < 8; k++) post(93, 262 + k * 3.25);
    rail(72, 93, 262, 262); rail(72, 93, 288, 288); rail(93, 93, 262, 288); rail(72, 72, 262, 269); rail(72, 72, 281, 288);
    Q.box(74.6, 0.1, 266, 3, 2.6, 3, '#2b4b7a'); Q.box(74.6, 2.7, 266, 3.4, 0.14, 3.4, '#e9e4d6'); COL.box(73, 76.2, 264.4, 267.6, 2.6); sign(scene, 'ونش المرور\nIMPOUND', '#c8102e', '#ffffff', 71.8, 3.1, 285, -Math.PI / 2, 4.6, 1.5); Q.box(71.9, 0.1, 285, 0.14, 2.4, 0.14, '#8a8f94', { ao: false });
    for (const [x, z, c] of [[88, 266, '#8a6a4a'], [89, 284, '#4f6b7a']]) { Q.box(x, 0.45, z, 4.2, 0.7, 1.7, c); Q.box(x, 1.15, z, 2.2, 0.6, 1.5, '#3a3f44'); COL.box(x - 2.1, x + 2.1, z - .9, z + .9, 1.6); } }
}
function lifeSpawn() {
  const h = WD.pos.home, mk = (k, look, x, z, yaw, hidden) => { const n = new Ped(scene, 'masr', look); n.state = 'static'; n.pos.set(x, groundY(x, z), z); n.yaw = yaw; n.hidden = hidden; n.update(0); n.g.visible = !hidden; G.npcs[k] = n; return n; };
  mk('nagat', { head: 14, hijab: '#2f5d5a', galabeya: true, shirt: '#4a3b52', pants: '#4a3b52', bag: '#5a3a22' }, h.x + 1.7, h.z - 0.3, Math.PI, true);
  const uni = { head: 6, shirt: '#f2f2f2', pants: '#f2f2f2', top: 'shirt', hair: '#111', mustache: true, cap: '#f2f2f2', capKind: 'baseball' };
  mk('officer', uni, 73.4, 271, -Math.PI / 2, true);
  // Ramadan: lanterns over the street and the charity iftar table; both hidden the rest of the year
  const L_ = new Batch(), T = new Batch(), glow = new Batch(), cols = ['#ff5a3c', '#ffd23f', '#3fd0a0', '#5aa8ff'];
  const xs = [-64, -76, -90, -104, -134, -150, -166]; xs.forEach((x, i) => { for (let k = 0; k < 4; k++) { const z = -6.6 + k * 4.4, y = 5.9 - Math.sin((k + 0.5) / 4 * Math.PI) * 0.2; glow.geo(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 6), mtx(x, y, z), cols[(i + k) % 4]); L_.geo(new THREE.ConeGeometry(0.27, 0.3, 6), mtx(x, y + 0.4, z), '#c9a04a'); L_.geo(new THREE.CylinderGeometry(0.28, 0.18, 0.12, 6), mtx(x, y - 0.3, z), '#c9a04a'); } });
  const ix = WD.pos.iftar.x, iz = -9.7; T.box(ix, 0.83, iz, 13, 0.06, 1, '#c8102e'); T.box(ix, 0.89, iz, 13, 0.01, 0.4, '#f4efe4'); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) T.box(ix - 6 + k * 3, 0.15, iz + s * 0.4, 0.07, 0.7, 0.07, '#7a5a3a'); for (const s of [-1, 1]) { T.box(ix, 0.55, iz + s * 0.95, 13, 0.06, 0.36, '#8a5a34'); for (let k = 0; k < 4; k++) T.box(ix - 6 + k * 4, 0.15, iz + s * 0.95, 0.07, 0.4, 0.3, '#7a5a3a'); }
  for (let k = 0; k < 13; k++) { const x = ix - 6 + k; for (const s of [-1, 1]) T.geo(new THREE.CylinderGeometry(0.13, 0.1, 0.04, 9), mtx(x, 0.92, iz + s * 0.28), '#f4f4f4'); T.geo(new THREE.CylinderGeometry(0.035, 0.03, 0.14, 6), mtx(x + 0.3, 0.97, iz), k % 2 ? '#c45a1c' : '#e8c86a'); if (k % 3 === 0) T.geo(new THREE.CylinderGeometry(0.22, 0.16, 0.12, 10), mtx(x + 0.5, 0.95, iz), '#d99a3a'); }
  const g = LIFE.ram = new THREE.Group(); g.add(L_.mesh(MAT.plain), glow.mesh(MAT.neon, false)); scene.add(g); const t = LIFE.table = T.mesh(MAT.plain); scene.add(t); g.visible = t.visible = false;
  for (let k = 0; k < 7; k++) { const s = k % 2 ? 1 : -1; EXTRAS.push({ x: ix - 5.2 + k * 1.7, y: 0.27, z: iz + s * 0.98, yaw: s > 0 ? Math.PI : 0, pose: 'tea', look: 'masr', when: iftarOn }); }
}
// a two-week calendar: match nights and Ramadan nights take turns
const cday = () => (G.day - 1) % 14;
const ramadan = () => cday() >= 6 && cday() <= 9;
const iftarOn = () => ramadan() && G.dayT > 0.72 && G.dayT < 0.86;
const matchOn = () => (cday() === 2 || cday() === 11) && G.dayT > 0.78 && G.dayT < 0.95;

// ---------- a new morning ----------
function lifeDay() {
  const f = G.flags; if (!has('m1')) return;
  if (f.bill && G.day > f.bill.by) missed();
  if (!f.bill && f.rentDay && G.day >= f.rentDay) {
    f.bill = { by: G.day + 1, gam: has('m5') };
    setTimeout(() => toast(fmt(T2('الإيجار{g} مستحق: {p}. ادفع عند باب العمارة قبل نهاية بكرة', 'Rent{g} is due: {p}. Pay at your door by the end of tomorrow'), { g: f.bill && f.bill.gam ? (L.lang === 'ar' ? ' + الجمعية' : ' + the gam\'eya') : '', p: egp(billNow()) }), 5.5, 'bad'), 5200);
  }
  if (cday() === 6) setTimeout(() => toast(tr(T2('رمضان كريم! زينة في الشارع ومائدة رحمن في شارع التحرير وقت المغرب', 'Ramadan kareem! Lanterns are up, and there\'s a charity iftar on Tahrir St at sunset')), 5, 'good'), 9500);
  if (cday() === 2 || cday() === 11) setTimeout(() => toast(tr(T2('ماتش الليلة! الكل هيبقى عند عم صلاح', 'Match tonight! Everyone will be at Uncle Salah\'s')), 4, 'good'), 9500);
}
function closeBill() { const f = G.flags; f.rentDay = f.bill.by + 2; f.bill = null; }
function payBill() {
  const f = G.flags, p = billNow(); if (!f.bill) return;
  if (G.money < p) return toast(tr(STR.noMoney), 2, 'bad');
  spend(p); G.stats.rent = (G.stats.rent || 0) + 1; const gam = f.bill.gam, last = f.rentPaid; f.rentPaid = rentNow();
  say(G.npcs.nagat, line(last ? [`${num(rentNow())} الشهر ده. كان ${num(last)}، بس كله بيغلى يا ابني.`, `It's ${rentNow()} this time. It was ${last}, but everything's going up, son.`] : ['تسلم إيدك. وامسح السلم وإنت طالع.', 'Bless your hands. And wipe your feet on the way up.']), 4);
  closeBill();
  if (gam) { f.gamN = (f.gamN || 0) + 1; if (f.gamN % 6 === 1) f.gamIdx = G.priceIdx;
    if (f.gamN % 6 === 0) { const lost = Math.max(1, Math.round((1 - f.gamIdx / G.priceIdx) * 100)); setTimeout(() => { earn(600); toast(fmt(T2('دورك في الجمعية: ٦٠٠ جنيه، نفس اللي دفعته… بس بتشتري أقل بـ{p}٪', 'Your gam\'eya turn: 600 pounds, exactly what you put in. It buys {p}% less'), { p: num(lost) }), 6, 'good'); save(); }, 2500); } }
  save();
}
// missing the rent: once, a neighbour covers you; twice, you're out of neighbours
function missed() {
  const f = G.flags, p = billNow(); closeBill(); G.stats.missed = (G.stats.missed || 0) + 1;
  if (!f.debt) {
    f.debt = p;
    LIFE.q.push(() => dialog([D('nagat', 'الإيجار فين يا ابني؟ أنا كمان عليا أقساط.', 'Where\'s the rent, son? I have instalments too.'),
      D('omhassan', `سيبيه يا نجاة، أنا دفعتله الـ${num(p)}. يرجعهم لما ربنا يفرجها.`, `Leave him be, Nagat. I paid his ${p}. He'll pay me back when things ease up.`), D('you', '(عليك فلوس لأم حسن. رجّعهم قبل الإيجار الجاي.)', '(You owe Om Hassan. Pay her back before the next rent.)')], save));
  } else if (f.staff) {
    const cost = Math.min(Math.max(0, G.money), p); if (cost) spend(cost); f.docked = (f.docked || 0) + 1;
    LIFE.q.push(() => dialog([D('nour', 'Hi! Sa7bet el beit kalemet Papi?! So awkward. 5asamnaha men el salary, plus service charge.', 'Hi! Your landlady called Daddy?! So awkward. We took it out of your salary, plus a service charge.')], save));
  } else {
    const out = () => { const m = Math.min(Math.max(0, G.money), p); if (m) spend(m); f.busPct = Math.max(0, (f.busPct || 0) - 15); f.debt = 0; f.evicted = (f.evicted || 0) + 1; P.pos.set(WD.pos.ahwa.x + 1, 0.15, WD.pos.ahwa.z - 1.4); };
    const refuse = { ar: 'أبيع اللي حيلتي وأبات في القهوة', en: 'Sell what I have, sleep at the ahwa', fn() { out(); shift(-6); }, then: [D('salah', 'الكرسي ده بتاعك لحد ما تلاقي حل. والشاي عليا.', 'That chair is yours until you work something out. Tea\'s on me.')] };
    LIFE.q.push(() => dialog([D('nagat', 'شهرين يا ابني! وأم حسن مالهاش ذنب. يا تدفع يا تسيب الأوضة.', 'Twice, son! And it isn\'t Om Hassan\'s job. Pay, or leave the room.'),
      D('nagat', has('m3') ? 'فيه بنت من بتوع الكومباوند سابت رقمها: عايزة سواق وبتدفع مقدم.' : 'أنا مضطرة أأجر الأوضة لحد تاني.', has('m3') ? 'A girl from the compound left her number. She wants a driver and pays up front.' : 'I have to rent the room to somebody else.',
        has('m3') ? [{ ar: 'أشتغل عند نور', en: 'Take Nour\'s job', fn() { f.staff = true; f.declined = false; f.forced = true; f.debt = 0; earn(1500); spend(Math.min(1500, p * 2)); shift(15); }, then: [D('nour', 'Yay, I knew you\'d call! Kolohom beykalemo fel a5er.', 'Yay, I knew you\'d call! They all call in the end.')] }, refuse] : [refuse])], save));
  }
}
// ---------- what [E] offers ----------
function lifeCands(near, out) {
  const f = G.flags, A = L.lang === 'ar', add = (ar, en, fn) => out.push({ label: A ? ar : en, life: true, fn });
  if (MS.cur || P.vehicle || DLG.open) return;
  if (has('m2') && near(G.npcs.hamada.pos, 4) && !G.npcs.hamada.hidden) add('كلّم حمادة: وردية، أو تحويشة الميكروباص', 'Hamada: a shift, or your microbus fund', hamadaMenu);
  if (has('m1') && near(WD.pos.home, 2.6)) {
    if (f.bill) add(`ادفع ${f.bill.gam ? 'الإيجار والجمعية' : 'الإيجار'} — ${egp(billNow())}`, `Pay the rent${f.bill.gam ? ' and gam\'eya' : ''} — ${egp(billNow())}`, payBill);
    else add('نام لحد الصبح', 'Sleep until morning', sleep);
  }
  if (f.debt && near(G.npcs.omhassan.pos, 3.4) && !G.npcs.omhassan.hidden) add(`رجّع فلوس أم حسن — ${egp(f.debt)}`, `Pay Om Hassan back — ${egp(f.debt)}`, () => { if (G.money < f.debt) return toast(tr(STR.noMoney), 2, 'bad'); spend(f.debt); f.debt = 0; shift(-3); say(G.npcs.omhassan, line(['كنت عارفة. إنت مش زي الحاج رضا.', 'I knew it. You\'re not like Hajj Reda.']), 4); save(); });
  if (iftarOn() && f.iftarDay !== G.day && near(WD.pos.iftar, 4)) add('اقعد افطر معاهم — ببلاش', 'Sit down for iftar — free', () => { f.iftarDay = G.day; G.stats.iftar = (G.stats.iftar || 0) + 1; G.health = 100; shift(-6); say(P, line(['بسم الله… الأكل ده طعمه بيت.', 'Bismillah… this tastes like home.']), 3.5); save(); });
}
function sleep() {
  if (G.dayT >= 0.25) { G.dayT = 0.27; newDay(); } else G.dayT = 0.27;
  G.health = 100; banner(tr(T2('صباح الخير', 'Good morning')), `${tr(STR.day)} ${num(G.day)}`); save();
}
function hamadaMenu() {
  const f = G.flags, own = f.ownBus, pay = busPay(), pct = Math.floor(f.busPct || 0), bp = busPrice(), left = Math.ceil(bp * (1 - (f.busPct || 0) / 100));
  const shiftC = { ar: `وردية (+${egp(pay)})`, en: `A shift (+${egp(pay)})`, fn: () => LIFE.q.unshift(jobBus) };
  if (own) return ask('hamada', 'أهلًا يا أسطى… بقيت أسطى رسمي. نازل على خط إمبابة؟', 'Welcome, boss. Official boss now. Taking the Imbaba line?', [shiftC, no]);
  const put = n => () => { n = Math.min(n, left, Math.floor(G.money)); if (n < 1) return; spend(n); f.busPct = Math.min(100, (f.busPct || 0) + n / bp * 100); if (n >= left) f.busPct = 100; if (f.busPct >= 100) return ownBus(); toast(fmt(T2('بقى ليك {p}٪ من الميكروباص. اللي اتدفع اتدفع، مهما غلي', '{p}% of the microbus is yours. What\'s paid stays paid, however high the price goes'), { p: num(Math.floor(f.busPct)) }), 4.5, 'good'); save(); };
  const c = [shiftC]; if (G.money >= 200 && left > 200) c.push({ ar: `حط ${egp(200)}`, en: `Put in ${egp(200)}`, fn: put(200) });
  if (G.money >= Math.min(500, left)) { const n = Math.min(left, Math.floor(G.money * 0.8)); c.push({ ar: `حط ${egp(n)}${n >= left ? ' وخده' : ''}`, en: `Put in ${egp(n)}${n >= left ? ' and it\'s yours' : ''}`, fn: put(n) }); }
  c.push(no);
  ask('hamada', `فيه ميكروباص مستعمل بـ${egp(bp)} النهارده${pct ? `، وليك فيه ${num(pct)}٪` : ''}. بكرة هيبقى أغلى. كل اللي تحطه بيتحسب بسعر يومه.`, `There's a used microbus, ${egp(bp)} today${pct ? `, and ${pct}% of it is yours` : ''}. Tomorrow it'll cost more. Whatever you put in counts at today's price.`, c);
}
const busPay = () => G.flags.ownBus ? r5(price(210)) : G.flags.generous ? 210 : 90;
function parkOwnBus() { if (LIFE.bus) return; const v = new Vehicle(scene, 'microbus', -162, -48, 0, { color: '#1f7a5c' }); v.own = true; G.vehicles.push(v); LIFE.bus = v; }
function ownBus() {
  const f = G.flags; f.ownBus = true; f.ownDay = G.day; parkOwnBus(); shift(-5); save();
  LIFE.q.push(() => dialog([D('hamada', 'مبروك يا أسطى! الميكروباص الأخضر اللي في الموقف بقى بتاعك.', 'Congratulations, boss! The green microbus at the stand is yours.'), D('hamada', 'من النهارده الأجرة إنت اللي بتحددها… يعني إنت كمان هتغلّي على الناس.', 'From today you set the fare… which means now you\'re the one raising prices.'), D('you', '(أجرتك بقت بتزيد مع الأسعار. أول مرة.)', '(Your pay goes up with prices now. For the first time.)')]));
}

// ---------- every frame ----------
function lifeTick(dt) {
  const f = G.flags; if (has('m1') && !f.rentDay) f.rentDay = G.day + 2;
  if (f.ownBus) parkOwnBus();
  if (f.freeTea) SHOPS.ahwa.base = 0;
  if (LIFE.q.length && !DLG.open && !MS.cur && !RIDE && (!P.vehicle || Math.abs(P.vehicle.speed) < 2)) LIFE.q.shift()();
  const n = G.npcs; n.nagat.hidden = !f.bill; n.officer.hidden = !LIFE.officer;
  // power: the Masr side goes dark, the other bank doesn't
  if (LIFE.cut > 0) { LIFE.cut -= dt; if (LIFE.cut <= 0) powerBack(); }
  const off = LIFE.cut > 0 && P.pos.x < 40 && P.pos.z > -480; LIFE.grid += ((off ? 0.02 : 1) - LIFE.grid) * Math.min(1, dt * (off ? 14 : 5));
  if (f.cutDay !== G.day && G.dayT > 0.84 && !MS.cur && G.zone === 'masr' && has('m1')) { f.cutDay = G.day; if (Math.random() < 0.4 && !matchOn() && !ramadan()) powerCut(MR(35, 55)); }
  if (tick % 15 === 0) { LIFE.ram.visible = ramadan(); LIFE.table.visible = ramadan(); if (iftarOn() && f.gunDay !== G.day) { f.gunDay = G.day; toast(tr(T2('مدفع الإفطار… اضرب!', 'The iftar cannon… fire! Sunset.')), 3, 'good'); AU.blip(true); } }
  // match night at the ahwa
  if (matchOn()) { LIFE.goalT -= dt; if (LIFE.goalT < 0) { LIFE.goalT = MR(35, 60); const us = Math.random() < 0.6; LIFE.score[us ? 0 : 1]++; if (Math.hypot(P.pos.x - WD.pos.ahwa.x, P.pos.z - WD.pos.ahwa.z) < 80) { for (const e of EXTRAS) if (e.p && e.pose === 'tea' && Math.random() < 0.7) { e.cheer = us ? 3 : 0; say({ pos: { x: e.x, y: e.y - 0.4, z: e.z } }, line(us ? ['جووووول!', 'GOOOOAL!'] : mpick([['يا نهار أسود', 'Oh no'], ['تسلل! تسلل واضح!', 'Offside! Clearly offside!']])), 2.5); } if (us) AU.cash(); } } }
  else if (G.dayT < 0.7) LIFE.score = [0, 0];
  // someone walking with you
  const w = LIFE.follow; if (w && !w.hidden) { const dx = w.pos.x - P.pos.x, dz = w.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; if (d > 2.6) { w.state = 'goto'; w.gs = d > 6 ? 4 : 1.9; w.tgt = { x: P.pos.x + dx / d * 1.9, z: P.pos.z + dz / d * 1.9 }; w.onArrive = null; } else if (w.state === 'static') w.yaw += angDiff(w.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 4); }
  if (tick % 30 === 0 && LIFE.back.length) LIFE.back = LIFE.back.filter(b => { const h = b.home(); if (Math.hypot(P.pos.x - b.n.pos.x, P.pos.z - b.n.pos.z) < 100 && !b.n.hidden || Math.hypot(P.pos.x - h.x, P.pos.z - h.z) < 100) return true; b.n.hidden = false; b.n.state = 'static'; b.n.pos.set(h.x, groundY(h.x, h.z), h.z); b.n.yaw = h.yaw || 0; b.n.update(0); return false; });
}
function powerCut(t) { LIFE.cut = t; toast(tr(T2('النور قطع! تخفيف أحمال', 'Power cut! "Load shedding"')), 3.5, 'bad'); const q = G.peds.filter(p => !p.parked && p.zone === 'masr' && Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) < 30).slice(0, 3); for (const p of q) say(p, line(mpick([['ياااااه! تاني؟', 'Ughhh! Again?'], ['شوف الناحية التانية… منوّرة', 'Look across the river… all lit up'], ['التلاجة يا جماعة!', 'The fridge, people!']])), 3); }
function powerBack() { LIFE.cut = 0; if (P.pos.x < 40) { toast(tr(T2('النور جه! هييييه', 'The power\'s back! Heyyyy')), 2.5, 'good'); for (const p of G.peds.filter(p => !p.parked && Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) < 25).slice(0, 4)) gesture(p, 'angry', 1); } }
function lifeMarks() { return !MS.cur && G.flags.bill ? [WD.pos.home] : []; }
function lifeHud() {
  const f = G.flags, el = $('bills'), bits = []; const A = L.lang === 'ar';
  if (f.bill) bits.push(`<span class="due">${esc((A ? 'الإيجار ' : 'Rent ') + egp(billNow()) + (G.day >= f.bill.by ? (A ? ' · آخر يوم' : ' · last day') : ''))}</span>`);
  if (f.debt) bits.push(`<span class="due">${esc((A ? 'لأم حسن ' : 'Owe Om Hassan ') + egp(f.debt))}</span>`);
  if (f.busPct > 0 && !f.ownBus) bits.push(`<span>${esc((A ? 'الميكروباص ' : 'Microbus ') + num(Math.floor(f.busPct)) + (A ? '٪' : '%'))}</span>`);
  const h = bits.join(''); if (el._h !== h) { el._h = h; el.innerHTML = h; el.hidden = !h; }
}

// ---------- passengers and helpers for missions ----------
function rideIn(k, look, v) {
  const n = G.npcs[k], r = v.rider, p = makePerson(look); n.hidden = true; n.g.visible = false; seat(p);
  p.g.position.set(v.type === 'golf' ? -r[0] : v.type === 'toktok' ? 0.22 : Math.abs(r[0]), r[1] + 0.05 - (p.hy || 0.93) * p.g.scale.x, v.type === 'golf' ? r[2] : r[2] - (v.type === 'taxi' ? 0.6 : 0.85)); v.shell.add(p.g);
  if (P.vehicle === v) heroize(p.g, true); LIFE.pax = { n, p, v };
}
function rideOut(x, z) {
  const R = LIFE.pax; if (!R) return; LIFE.pax = null; if (R.p.g.parent) R.p.g.parent.remove(R.p.g); R.p.mesh.geometry.dispose();
  if (x === undefined) { x = R.v.pos.x + Math.cos(R.v.yaw) * 2; z = R.v.pos.z - Math.sin(R.v.yaw) * 2; }
  R.n.pos.set(x, groundY(x, z), z); R.n.hidden = false; R.n.state = 'static'; R.n.update(0);
}
const inRide = v => P.vehicle && LIFE.pax && P.vehicle === LIFE.pax.v ? null : T2('ارجع للعربية، مستنياك [F]', 'Get back in, she\'s waiting [F]');
const OM_LOOK = { head: 13, hijab: '#1a1a1a', galabeya: true, shirt: '#3d2f4a', pants: '#3d2f4a' };
const omBack = () => LIFE.back.push({ n: G.npcs.omhassan, home: () => ({ ...WD.pos.omhassan, yaw: Math.PI }) });
const yasHome = () => { const c = WD.pos.corn, k = WD.pos.club; return G.flags.yasAgami ? { x: c.x - 5.6, z: c.z + 1.8, yaw: Math.PI / 2 } : { x: k.x, z: k.z - 1.5, yaw: 0 }; };
function yasLeave() { LIFE.follow = null; const y = G.npcs.yasmine; y.gs = 0; y.state = 'static'; if (!LIFE.back.some(b => b.n === y)) LIFE.back.push({ n: y, home: yasHome }); }

// ---------- later missions ----------
Object.assign(MIS, {
  m7: { title: T2('خمس دقايق إسعاف', 'Five Minutes to the Hospital'), giver: 'omhassan', req: ['m5'], timer: [2, 210],
    intro: [D('omhassan', 'السكر علي عليا يا ابني… ومستشفى الحكومة فيها طابور لحد الشارع.', 'My sugar\'s gone up, son… and the queue at the public hospital reaches the street.'),
      D('omhassan', 'بيقولوا فيه مركز ورا السور فاضي. فاضي! وديني هناك.', 'They say there\'s a clinic behind the wall, and it\'s empty. Empty! Take me there.')],
    fail() { rideOut(); G.npcs.omhassan.hidden = false; omBack(); LIFE.pass = false; },
    steps: () => [
      { txt: T2('هات عربية أو توكتوك لأم حسن [F]', 'Find a car or toktok for Om Hassan [F]'), at: () => { const v = G.vehicles.filter(v => !v.ai && !['scooter', 'cart'].includes(v.type) && v !== G.police).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0]; return v ? v.pos : WD.pos.station; }, r: 5, act: 'cond', check: () => P.vehicle && !['scooter', 'cart'].includes(P.vehicle.type) },
      { txt: T2('وقف جنب أم حسن', 'Stop next to Om Hassan'), at: 'omhassan', r: 10, act: 'stop', need: () => P.vehicle && !['scooter', 'cart'].includes(P.vehicle.type) ? null : T2('محتاج عربية بكرسي زيادة [F]', 'You need something with a spare seat [F]'), done(n) { rideIn('omhassan', OM_LOOK, P.vehicle); say(P.vehicle, line(['بالراحة على المطبات يا ابني.', 'Easy on the bumps, son.']), 3); n(); } },
      { txt: T2('عدّي الكوبري لبوابة الكومباوند الرئيسية', 'Cross the bridge to the compound\'s main gate'), at: { x: 88, z: 0 }, r: 11, act: 'reach', need: inRide, done(next) { const f = G.flags; if (P.vehicle) P.vehicle.speed *= 0.2;
        const open = how => () => { f.medGate = how; LIFE.pass = true; };
        dialog([D('guard', 'الاسم؟ رايحين فيلا كام؟', 'Name? Which villa?'), D('omhassan', 'رايحين للدكتور يا ابني، مش للفيلا.', 'We\'re going to the doctor, son. Not to a villa.'), D('guard', 'المركز للملاك وضيوفهم بس.', 'The clinic is for owners and their guests.', [
          { ar: 'دي زي أمك. خمس دقايق بس.', en: 'She could be your mother. Five minutes.', fn: open('guard'), then: [D('guard', '…أمي بتتعالج في إمبابة. عدّوا. أنا ماشوفتش حاجة.', '…My mother gets treated in Imbaba. Go. I didn\'t see anything.')] },
          { ar: 'اتصل بمدام نور', en: 'Call Madame Nour', fn: open('nour'), then: [D('nour', 'Aywa, she\'s with me. El tante? So cute. Let them in.', 'Yeah, she\'s with me. The auntie? So cute. Let them in.')] },
        ])], next); } },
      { txt: T2('نزّل أم حسن قدام المركز الطبي', 'Drop Om Hassan at the medical centre'), at: { x: 132.6, z: -87 }, r: 10, act: 'stop', need: inRide, done(n) { rideOut(138.4, -85); G.npcs.omhassan.yaw = Math.PI / 2; n(); } },
      { txt: T2('كلّم الاستقبال [E]', 'Talk to reception [E]'), at: 'medical', r: 4, act: 'e', done(next) { const f = G.flags, p = r5(price(900)), can = G.money >= p, c = [];
        MS.timer = 0;
        if (can) c.push({ ar: `ادفع ${egp(p)}`, en: `Pay ${egp(p)}`, fn() { spend(p); f.omHospital = 'paid'; shift(-4); }, then: [D('omhassan', 'هرجعهملك يا ابني. مش زي الحاج رضا، بجد.', 'I\'ll pay you back, son. Not like Hajj Reda. Really.')] });
        c.push({ ar: 'كلّم الشارع كله', en: 'Call the whole street', fn() { f.omHospital = 'street'; shift(-8); }, then: [D('abusamir', 'معايا ٢٠٠. وقولها إني دفعت الأول!', 'I\'ve got 200. And tell her I paid first!'), D('reda', 'أنا بعت الخمسمية اللي معايا كلها. أول الشهر جه بدري المرة دي.', 'I sent all 500 I have. The 1st came early this time.')] });
        dialog([D('reception', 'أهلًا وسهلًا في The Residence Medical. فيه ديبوزيت الأول.', 'Welcome to The Residence Medical. There\'s a deposit first.'), D('reception', `${egp(p)}. الكشف لوحده.`, `${egp(p)}. That\'s only the check-up.`, c),
          D('omhassan', 'الدكتور قالي: السكر من الزعل والحلويات. قلتله الاتنين غليوا.', 'The doctor said my sugar\'s from stress and sweets. I told him both got more expensive.')], () => { if (f.debt) { f.debt = 0; toast(tr(T2('أم حسن سامحت في الدين', 'Om Hassan forgave your debt')), 3, 'good'); } LIFE.pass = false; omBack(); next(); }); } },
    ] },

  m8: { title: T2('الونش', 'Towed'), giver: 'hamada', req: ['m2', 'm3'],
    intro: [D('hamada', 'المصيبة! نزّلت راكب ناحية السور، الونش شال الميكروباص في دقيقتين.', 'Disaster! I dropped a rider near the wall, and the tow truck took my microbus in two minutes.'),
      D('hamada', 'في نفس الشارع فيه عشر جيبات راكنة صف تاني. محدش لمسهم.', 'On that same street, ten SUVs were double-parked. Nobody touched them.'), D('hamada', 'هو في مخبأ المرور على الكورنيش الشرقي، بعد كوبري عباس. هاته، وليك نصيب في تحويشة الميكروباص.', 'It\'s in the impound on the east corniche, past Abbas Bridge. Bring it back and I\'ll add to your microbus fund.')],
    fail() { LIFE.officer = false; const v = LIFE.towed; if (v && v !== P.vehicle) { scene.remove(v.g); G.vehicles.splice(G.vehicles.indexOf(v), 1); } LIFE.towed = null; },
    steps: () => { let route = ''; const v = LIFE.towed = new Vehicle(scene, 'microbus', 82, 275, -Math.PI / 2, { color: '#e9e4d6' }); G.vehicles.push(v); LIFE.officer = true; G.npcs.officer.pos.set(73.2, 0.1, 270.6); G.npcs.officer.yaw = -Math.PI / 2; G.npcs.officer.update(0);
      const skip = () => route !== 'stamp';
      return [
        { txt: T2('روح مخبأ المرور على الكورنيش الشرقي [E]', 'Go to the impound on the east corniche [E]'), at: 'impound', r: 5, act: 'e', done(next) { const p = r5(price(300)), c = [];
          if (G.money >= p) c.push({ ar: `ادفع ${egp(p)} وخلص`, en: `Pay ${egp(p)} and be done`, fn() { route = 'paid'; spend(p); }, then: [D('officer', 'نوّرت. الإيصال؟ السيستم واقع.', 'Pleasure. A receipt? The system\'s down.')] });
          c.push({ ar: 'أجيب الختم من شباك ٢', en: 'Get the stamp from window 2', fn() { route = 'stamp'; }, then: [D('officer', 'شباك ٢ في الدقي، شارع شهاب. وبعدين تعالى هنا تاني.', 'Window 2 is in Dokki, on Shehab St. Then come back here.')] });
          c.push({ ar: 'أركبه وأمشي', en: 'Just take it and drive', fn() { route = 'run'; }, then: [D('you', '(هو بيشرب الشاي. دلوقتي.)', '(He\'s stirring his tea. Now.)')] });
          dialog([D('officer', 'ميكروباص أبيض؟ عليه مخالفة وقوف، ورسوم ونش، ورسوم أرضية، ودمغة.', 'White microbus? There\'s the parking fine, the towing fee, the floor fee, and a stamp.', c)], next); } },
        { txt: T2('هات الختم من شباك ٢ في شارع شهاب [E]', 'Get the stamp from window 2 on Shehab St [E]'), at: 'window2', r: 4, act: 'e', skip, done(next) { dialog([D('clerk', 'الختم موجود، بس الأستاذ اللي بيختم في الصلاة.', 'The stamp\'s here. The man who stamps is at prayer.'), D('clerk', 'رجع. اتفضل. صورة البطاقة؟ لا، صورتين.', 'He\'s back. There you go. A copy of your ID? No, two copies.')], () => { G.stats.stamps = (G.stats.stamps || 0) + 1; next(); }); } },
        { txt: T2('ارجع للمخبأ بالختم [E]', 'Take the stamp back to the impound [E]'), at: 'impound', r: 5, act: 'e', skip, done(next) { dialog([D('officer', 'مختوم؟! محدش بيرجع بالختم أبدًا. خده يا بطل.', 'Stamped?! Nobody ever comes back with the stamp. Take it, champ.')], next); } },
        { txt: T2('اركب ميكروباص حمادة [F]', 'Get in Hamada\'s microbus [F]'), at: () => v.pos, r: 4, act: 'cond', check: () => P.vehicle === v, done(next) { LIFE.officer = false; if (route === 'run') { addHeat(2.4); say(G.npcs.officer, line(['إنت يا جدع! الشاي وقع!', 'Hey, you! You made me spill my tea!']), 3); } next(); } },
        { txt: T2('رجّع الميكروباص لموقف الدقي', 'Drive the microbus back to the Dokki stand'), at: { x: -155, z: -3 }, r: 11, act: 'stop', need: () => P.vehicle === v ? null : T2('ارجع لميكروباص حمادة [F]', 'Get back in Hamada\'s microbus [F]'), done(next) { const f = G.flags; f.towed = route; if (!f.ownBus) f.busPct = Math.min(95, (f.busPct || 0) + 12);
          dialog([D('hamada', route === 'stamp' ? 'جبت الختم؟! ده أنا أبويا مات وهو مستني ختم.' : route === 'run' ? 'من غير ورق؟! يا مجنون… هغيّر اللوحة بكرة.' : 'دفعت كام؟ يا نهار… ده أكتر من تمن الكاوتش.', route === 'stamp' ? 'You got the stamp?! My father died waiting for a stamp.' : route === 'run' ? 'With no papers?! You\'re crazy… I\'ll change the plate tomorrow.' : 'You paid how much? Oh God… that\'s more than the tyres cost.'),
            D('hamada', f.ownBus ? 'الجدعنة دي مش هنساها. خد حق الوردية.' : 'الجدعنة دي بتتحسب: ١٢٪ من الميكروباص بتاعك عليا.', f.ownBus ? 'I won\'t forget this. Here, take the day\'s money.' : 'That counts for something: 12% of your microbus is on me.')], () => { if (f.ownBus) earn(210); LIFE.towed = null; next(); }); } },
      ]; } },

  m9: { title: T2('ضيفة من الناحية التانية', 'A Guest from the Other Side'), giver: 'yasmine', req: ['m4', 'm5'],
    intro: [D('yasmine', 'Okay so I told my therapist about you. Heya 2alet lazem ashoof el makan bgad.', 'Okay so I told my therapist about you. She said I should actually see the place.'), D('yasmine', 'Where you live, ya3ni. Not the Sahel. El driver haywassalny Dokki. Meet me at the… microbus stop? Is that what it\'s called?', 'Where you live, I mean. Not the Sahel. My driver will drop me in Dokki. Meet me at the… microbus stop? Is that what it\'s called?')],
    fail() { yasLeave(); },
    steps: () => { let placed = false; const y = G.npcs.yasmine, b = WD.pos.busCairo;
      const walk = () => P.vehicle ? T2('على رجلينا، هي عايزة تتمشى [F]', 'On foot. She wants to walk it [F]') : Math.hypot(P.pos.x - y.pos.x, P.pos.z - y.pos.z) > 16 ? T2('استنى ياسمين، بتصوّر', 'Wait for Yasmine, she\'s filming') : null;
      return [
        { txt: T2('قابل ياسمين عند موقف أتوبيس الدقي', 'Meet Yasmine at the Dokki bus stop'), r: 7, act: 'reach', at: () => { if (!placed && (Math.hypot(P.pos.x - y.pos.x, P.pos.z - y.pos.z) > 100 || y.pos.z > -480)) { placed = true; y.state = 'static'; y.pos.set(b.x + 2.4, groundY(b.x + 2.4, b.z), b.z); y.yaw = 0; y.update(0); } return b; }, need: () => placed ? null : T2('ارجع القاهرة: أتوبيس الساحل، أو الطريق الصحراوي', 'Head back to Cairo: the Sahel bus, or the Desert Road'), done(next) { dialog([D('yasmine', 'You came! Okay, wow. Kol el nas di ray7a fein?', 'You came! Okay, wow. Where is everybody going?'), D('you', 'الشغل. كلهم.', 'Work. All of them.')], () => { LIFE.follow = y; next(); }); } },
        { txt: T2('وديها لعربية الفول والطعمية [E]', 'Take her to the foul and ta\'ameya cart [E]'), at: 'foul', r: 4, act: 'e', need: walk, done(next) { const p = r5(price(24)); spend(Math.min(p, Math.max(0, G.money))); dialog([D('yasmine', 'It\'s… a falafel slider? Omg. OMG.', 'It\'s… a falafel slider? Omg. OMG.'), D('yasmine', 'Wait, di b kam? Etnashar? 12 dollars?', 'Wait, how much was it? Twelve? Twelve dollars?'), D('you', 'جنيه.', 'Pounds.'), D('yasmine', '…I tip more than that for parking.', '…I tip more than that for parking.')], next); } },
        { txt: T2('عدّي الشارع لقهوة عم صلاح [E]', 'Cross the street to Uncle Salah\'s ahwa [E]'), at: 'ahwa', r: 4, act: 'e', need: walk, done(next) { dialog([D('salah', 'اتفضلي يا بنتي. الكراسي للكل، هما بس نسيوا.', 'Have a seat, my girl. The chairs are for everyone. They just forgot.'), D('yasmine', 'Nobody asked for my membership number. Weird. Nice weird.', 'Nobody asked for my membership number. Weird. Nice weird.'), D('salah', 'إنتي منين يا بنتي؟', 'Where are you from, my girl?'), D('yasmine', 'Ana… men Masr. Bas men el nahya el tanya.', 'I\'m… from Egypt. The other side of it.')], next); } },
        { txt: T2('وريها عمارتك [E]', 'Show her your building [E]'), at: 'home', r: 4, act: 'e', need: walk, done(next) { const f = G.flags; dialog([D('yasmine', 'So this is it?', 'So this is it?', [
          { ar: 'أوضتين، وأعلى شارع صوتًا في الدنيا. بيتي.', en: 'Two rooms and the loudest street on earth. Home.', fn() { f.yasSaw = 'home'; shift(-8); }, then: [D('yasmine', 'My house has nine rooms. I don\'t know the name of anyone on my street.', 'My house has nine rooms. I don\'t know the name of anyone on my street.')] },
          { ar: 'مؤقت. هنقل قريب.', en: 'It\'s temporary. I\'m moving soon.', fn() { f.yasSaw = 'temp'; shift(8); }, then: [D('yasmine', 'Why? El ragel beta3 el ahwa ye3raf esmak.', 'Why? The ahwa guy knows your name.')] },
        ]), D('yasmine', 'Khalas, el driver beyzammar. I didn\'t post anything, by the way. It felt… mine.', 'Okay, my driver\'s honking. I didn\'t post anything, by the way. It felt… mine.')], () => { yasLeave(); next(); }); } },
      ]; } },

  m10: { title: T2('النور قطع', 'Lights Out'), giver: 'salah', req: ['m3', 'm5'], timer: [2, 170],
    intro: [D('salah', 'النهارده الماتش، والنور قطع! نص الشارع هنا والتلفزيون أسود.', 'It\'s match night and the power\'s out! Half the street is here and the TV is black.'), D('salah', 'بص على الناحية التانية من النيل… منوّرة زي الفرح. عندهم مولدات للنافورة.', 'Look across the Nile… lit up like a wedding. They have generators for the fountain.'), D('salah', 'روح هات واحد. استلفه، اشحته، المهم قبل الشوط التاني.', 'Go get one. Borrow it, beg for it, just be back before the second half.')],
    fail() { powerBack(); },
    steps: () => { if (G.dayT > 0.22 && G.dayT < 0.8) G.dayT = 0.8; LIFE.cut = 1e6; LIFE.pass = true; return [
      { txt: T2('روح فيلا ١٧ واستلف مولد من نور [E]', 'Go to Villa 17 and borrow a generator from Nour [E]'), at: () => WD.villa17.door, r: 5, act: 'e', done(next) { const f = G.flags; dialog([D('nour', 'A generator? 3andena talata. Wa7ed lel fairy lights, wa7ed lel pool, wa7ed… mesh fakra.', 'A generator? We have three. One for the fairy lights, one for the pool, one… I forget.', [
        { ar: 'محتاجين واحد لساعتين، للشارع كله', en: 'We need one for two hours, for the whole street', fn() { f.gen = 'straight'; shift(-3); }, then: [D('nour', 'The whole street shares one TV? That\'s literally so sweet. Take it.', 'The whole street shares one TV? That\'s literally so sweet. Take it.')] },
        { ar: 'هنكتب اسمك عليه', en: 'We\'ll put your name on it', fn() { f.gen = 'sponsor'; shift(4); }, then: [D('nour', 'Like a sponsor?! Okay YES. Send me pics.', 'Like a sponsor?! Okay YES. Send me pics.')] }])], next); } },
      { txt: T2('حمّل المولد في عربية (مش موتوسيكل) [F]', 'Load it into a car (not a scooter) [F]'), at: () => { const v = G.vehicles.filter(v => !v.ai && !['scooter', 'cart'].includes(v.type) && v !== G.police).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0]; return v ? v.pos : P.pos; }, r: 5, act: 'cond', check: () => P.vehicle && !['scooter', 'cart'].includes(P.vehicle.type), done(n) { LIFE.genV = P.vehicle; n(); } },
      { txt: T2('ارجع لقهوة عم صلاح قبل الشوط التاني', 'Back to Salah\'s ahwa before the second half'), at: { x: -88, z: 3.4 }, r: 11, act: 'stop', need: () => P.vehicle === LIFE.genV ? null : T2('المولد في العربية التانية [F]', 'The generator is in the other car [F]'), done(next) { MS.timer = 0; LIFE.pass = false; dialog([D('salah', 'وصّل السلك هنا… استنى…', 'Plug it in here… wait…'), D('you', '(النور جه في الشارع كله. من غير المولد.)', '(The power comes back on the whole street. Without the generator.)')], () => { powerBack(); dialog([D('salah', 'هههه! كان مستنيك إنت. اقعد، الشاي عليك حرام من النهارده.', 'Ha! It was waiting for you. Sit. You never pay for tea here again.')], () => { G.flags.freeTea = true; next(); }); }); } },
    ]; } },
});
// new things people say once these are behind you
const more = (k, ...l) => { (TALK[k] || (TALK[k] = [])).unshift(...l); };
more('salah', [() => has('m10') && G.flags.gen === 'sponsor', 'نور بعتت بانر: «برعاية نور». علّقته ورا التلفزيون.', 'Nour sent a banner: "Sponsored by Nour". I hung it behind the TV.'], [() => has('m9'), 'صاحبتك سابت بقشيش ٢٠٠ تحت الكوباية. جريت وراها أرجّعه.', 'Your friend left a 200 tip under the glass. I ran after her to give it back.'], [() => G.flags.evicted, 'الكرسي بتاعك لسه مكانه، لو احتجته.', 'Your chair\'s still there if you need it.']);
more('omhassan', [() => G.flags.omHospital === 'street', 'الشارع كله دفع. ده المستشفى الوحيد اللي بيشتغل صح.', 'The whole street chipped in. That\'s the only hospital that works.'], [() => G.flags.omHospital === 'paid', 'السكر نزل. والفاتورة لسه طالعة.', 'My sugar\'s down. The bill\'s still up.']);
more('reda', [() => G.flags.omHospital === 'street', 'الخمسمية بتوع أم حسن؟ دول مش سلف. دول عِشرة.', 'The 500 for Om Hassan? That\'s not a loan. That\'s thirty years of being neighbours.']);
more('yasmine', [() => G.flags.yasSaw === 'home', 'I asked our guard his name. Esmo Mahmoud. Ba2alo tes3 seneen.', 'I asked our guard his name. It\'s Mahmoud. He\'s been there nine years.'], [() => G.flags.yasSaw === 'temp', 'Did you move? Please say no.', 'Did you move? Please say no.']);
more('nour', [() => G.flags.forced && G.flags.padelDay !== G.day, 'Told you you\'d call! Yalla, padel.', 'Told you you\'d call! Come on, padel.']);

// ---------- shifts that don't go to plan ----------
function twist(list) { const f = G.flags, l = list.filter(t => t !== f.lastTwist); return f.lastTwist = mpick(l); }
function busTwist(steps) { // steps: [get in, stop, stop, stop, drop]
  const t = twist(['', 'nopay', 'check', 'cut', 'sheep']); MS.extra = 0; const wrap = (i, fn) => { const d = steps[i].done; steps[i].done = n => d(() => fn(n)); };
  if (t === 'nopay') wrap(2, n => dialog([D('rider', 'والله ما معايا فكة يا أسطى… ولا غيرها.', 'Honestly, driver, I have no change… or anything else.', [
    { ar: 'ولا يهمك، وصلت', en: 'Forget it, you\'re here', fn() { MS.extra -= 15; shift(-3); }, then: [D('rider', 'ربنا يكتر من أمثالك.', 'May God send more like you.')] },
    { ar: 'العربية مش هتتحرك غير لما تدفع', en: 'This bus doesn\'t move until you pay', fn() { MS.extra += 5; }, then: [D('rider', 'خلاص يا جماعة… الست اللي ورا دفعتلي، وزيادة ليك. إحرج.', 'Fine… the lady at the back paid for me, and extra for you. Embarrassing.')] }])], n));
  if (t === 'check') steps.splice(4, 0, { txt: T2('لجنة على الكورنيش: وقف', 'Checkpoint on the corniche: stop'), at: { x: -46, z: -215 }, r: 11, act: 'stop', need: needBus, done(n) { const p = r5(price(20)); LIFE.officer = false; dialog([D('officer', 'رخصك يا أسطى. والطفاية. وشنطة الإسعافات. وبتاع المثلث.', 'Licence, driver. And the extinguisher. And the first-aid kit. And the triangle thing.', [
    { ar: 'كله موجود، اتفضل', en: 'All here, have a look', fn() { MS.timer = Math.max(20, MS.timer - 25); }, then: [D('officer', '…ثانية واحدة. (عدّت ٢٥ ثانية.) مظبوط. غريبة.', '…One second. (25 seconds pass.) All in order. Strange.')] },
    { ar: `كل سنة وإنت طيب (${egp(p)})`, en: `Happy holidays, officer (${egp(p)})`, fn() { spend(Math.min(p, Math.max(0, G.money))); G.stats.tea = (G.stats.tea || 0) + 1; }, then: [D('officer', 'وإنت طيب. الطريق قدامك.', 'And to you. Road\'s all yours.')] }])], n); }, enter() { LIFE.officer = true; const o = G.npcs.officer; o.pos.set(-40.6, 0.15, -214); o.yaw = -Math.PI / 2; o.update(0); } });
  if (t === 'cut') wrap(1, n => { powerCut(80); n(); });
  if (t === 'sheep') wrap(3, n => dialog([D('rider', 'معايا خروف صغير. مؤدب. بيقعد على حجري.', 'I have a small sheep. Polite. He sits on my lap.', [
    { ar: 'الخروف بأجرة راكب', en: 'The sheep pays full fare', fn() { MS.extra += 15; }, then: [D('rider', 'ماشي… بس يقعد جنب الشباك.', 'Fine… but he gets the window seat.')] },
    { ar: 'الخروف ضيف', en: 'The sheep rides free', fn() { shift(-4); }, then: [D('rider', 'سمعت يا سعيد؟ إنت ضيف.', 'Hear that, Saeed? You\'re a guest.')] }])], n));
}
function foodTwist(steps, v) {
  const t = twist(['', 'wrong', 'dollar', 'story']); const d = steps[0].done, bonus = ramadan() ? 1.5 : 1, pay = Math.round((45 + RI(0, 2) * 5) * bonus);
  if (t === 'wrong') { const w = mpick(WD.villas.filter(x => x !== v && x !== WD.villa17 && Math.hypot(x.x - v.x, x.z - v.z) > 40));
    steps[0].done = n => dialog([D('guard', 'كشري؟ لا، دي فيلا ٢٣ شارع اللوتس. اللي عندك ٢٣ شارع الياسمين. كل الفلل شبه بعض، عارف.', 'Koshary? No, this is 23 Lotus St. You want 23 Yasmeen St. I know, all the villas look the same.')], () => { MS.timer += 60; n(); });
    steps.push({ txt: T2('العنوان الصح: الفيلا التانية [E]', 'The right address: the other villa [E]'), at: w.door, r: 4.5, act: 'e', done(n) { say(P, line(['برد شوية، بس وصل.', 'A bit cold, but it got here.']), 3); earn(pay + 25); n(); } }); return; }
  steps[0].done = n => {
    if (t === 'dollar') return dialog([D('nour', 'Hi! Mama mesh hena, w mafeesh cash. Ma3aya dollar bas. Yenfa3?', 'Hi! Mum\'s out and there\'s no cash. I only have a dollar. Does that work?', [{ ar: 'ينفع جدًا', en: 'It really does', fn() { earn(pay + Math.round(2 * G.usd)); } }])], n);
    if (t === 'story') return dialog([D('nour', 'Wait, stand there! Bas7ab story: "supporting local".', 'Wait, stand there! I\'m posting a story: "supporting local".', [{ ar: 'اتصور', en: 'Pose', fn() { earn(pay + 30); shift(4); } }, { ar: 'الكشري هيبرد يا فندم', en: 'The koshary\'s getting cold, ma\'am', fn() { earn(pay); shift(-2); } }])], n);
    if (bonus > 1) { say(P, line(['رمضان كريم! البقشيش زيادة.', 'Ramadan kareem! Bigger tip tonight.']), 3); earn(pay); return n(); }
    d(n);
  };
}

// ---------- the card you can send to people ----------
const CARD = {};
function cardLines(A) {
  const s = G.stats, f = G.flags, l = []; const pct = Math.round((G.priceIdx - 1) * 100), t = (ar, en) => l.push(A ? ar : en), times = n => A ? (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n <= 10 ? `${num(n)} مرات` : `${num(n)} مرة`) : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
  t(`الأسعار زادت ${num(pct)}٪ في ${num(G.day)} ${G.day >= 3 && G.day <= 10 ? 'أيام' : 'يوم'}`, `Prices rose ${pct}% in ${G.day} day${G.day > 1 ? 's' : ''}`);
  if (s.sayes) t(`دفعت للسايس ${times(s.sayes)}`, `Paid the parking guy ${times(s.sayes)}`);
  if (f.ownBus) t('الميكروباص بقى بتاعي', 'The microbus is mine'); else if (f.busPct >= 1) t(`ليا ${num(Math.floor(f.busPct))}٪ من ميكروباص`, `I own ${Math.floor(f.busPct)}% of a microbus`);
  if (s.rent) t(`دفعت الإيجار ${times(s.rent)}`, `Paid the rent ${times(s.rent)}`); if (f.evicted) t('نمت في القهوة', 'Slept at the ahwa');
  if (f.padelRides) t(`وصّلت مدام نور البادل ${times(f.padelRides)}`, `Drove Nour to padel ${times(f.padelRides)}`);
  if (s.asked) t(`اتسألت «الدولار بكام؟» ${times(s.asked)}`, `Asked "what's the dollar at?" ${times(s.asked)}`);
  return l.slice(0, 5);
}
function cardTitle(A) { const e = G.flags.ending; const k = e || (G.egypt < -25 ? 'masr' : G.egypt > 45 ? 'egypt' : 'both'); return { masr: ['ابن مصر', 'A child of Masr'], egypt: ['Welcome to Egypt', 'Welcome to Egypt'], both: ['ساكن على الكوبري', 'Living on the bridge'] }[k][A ? 0 : 1]; }
function drawCard() {
  const A = L.lang === 'ar', W = 1080, H = 1350, c = CARD.c || (CARD.c = mkCanvas(W, H)), g = c.getContext('2d');
  // a real photo of the city, taken now from the bridge
  const pp = cam.position.clone(), pq = cam.quaternion.clone(), asp = cam.aspect, fov = cam.fov, vis = P.g.visible, pt = G.dayT, sz = renderer.getSize(new THREE.Vector2()), mk = []; scene.traverse(o => { if (o.visible && (o === MK.target.g || MK.givers.some(m => m.g === o) || MK.shops.some(m => m.g === o))) { mk.push(o); o.visible = false; } });
  G.dayT = 0.72; cam.position.set(-33, 4.6, 5.5); cam.lookAt(-60, 7.5, -2); cam.fov = 58; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); for (let k = 0; k < 40; k++) lighting(); distanceCull(cam.position.x, cam.position.z, scene.fog.far + 40);
  renderer.render(scene, cam); const src = renderer.domElement, sw = src.width, sh = src.height, k = Math.max(W / sw, 800 / sh); g.fillStyle = '#1a120b'; g.fillRect(0, 0, W, H); g.drawImage(src, (W - sw * k) / 2, (800 - sh * k) / 2, sw * k, sh * k);
  G.dayT = pt; cam.position.copy(pp); cam.quaternion.copy(pq); cam.fov = fov; cam.aspect = asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); P.g.visible = vis; mk.forEach(o => { o.visible = true; }); lighting();
  g.fillStyle = '#1a120b'; g.fillRect(0, 800, W, 550); const gr = g.createLinearGradient(0, 480, 0, 802); gr.addColorStop(0, 'rgba(26,18,11,0)'); gr.addColorStop(1, 'rgba(26,18,11,1)'); g.fillStyle = gr; g.fillRect(0, 480, W, 322);
  g.textBaseline = 'alphabetic'; const X = A ? W - 72 : 72; g.direction = A ? 'rtl' : 'ltr'; g.textAlign = A ? 'right' : 'left';
  const title = cardTitle(A); let fs = 124; do { g.font = `400 ${fs}px Lalezar, Cairo, sans-serif`; fs -= 4; } while (g.measureText(title).width > W - 144); g.fillStyle = '#ffffff'; g.fillText(title, X, A ? 776 : 796);
  g.font = '700 44px Cairo, sans-serif'; g.fillStyle = '#ffe1a8'; cardLines(A).forEach((l, i) => g.fillText(l, X, 890 + i * 66, W - 144));
  // the identity meter, as it stands
  const by = 1232, m = g.createLinearGradient(72, 0, W - 72, 0); [['#c8452c', 0], ['#f2c14e', 0.45], ['#e8eef2', 0.55], ['#5fb6ff', 1]].forEach(([q, s]) => m.addColorStop(s, q)); g.fillStyle = m; g.beginPath(); g.roundRect(72, by, W - 144, 20, 10); g.fill(); g.fillStyle = '#fff'; g.strokeStyle = '#1a120b'; g.lineWidth = 6; g.beginPath(); g.arc(72 + (W - 144) * (G.egypt + 100) / 200, by + 10, 21, 0, 7); g.fill(); g.stroke();
  g.direction = 'ltr'; g.font = '400 40px Lalezar, Cairo, sans-serif'; g.textAlign = 'left'; g.fillStyle = '#f2c14e'; g.fillText('مصر', 72, 1312); g.textAlign = 'right'; g.fillStyle = '#8fd0ff'; g.fillText('Egypt', W - 72, 1312); g.textAlign = 'center'; g.fillStyle = '#d8c9b2'; g.font = '600 28px Cairo, sans-serif'; g.fillText('karimhfahmy.github.io/egypt-gta-game', W / 2, 1310, 560);
  return c;
}
async function openCard() {
  const c = drawCard(); $('cardImg').src = c.toDataURL('image/jpeg', 0.92); $('card').hidden = false; CARD.was = G.paused; G.paused = true;
  CARD.blob = await new Promise(r => c.toBlob(r, 'image/png')); const file = CARD.file = new File([CARD.blob], 'masr-or-egypt.png', { type: 'image/png' });
  $('cardShare').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
}
function saveCard() { const a = document.createElement('a'); a.href = URL.createObjectURL(CARD.blob); a.download = 'masr-or-egypt.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function lifeUI() {
  $('cardBtn').onclick = $('pCard').onclick = openCard; $('cardSave').onclick = saveCard; $('cardClose').onclick = () => { $('card').hidden = true; };
  $('cardShare').onclick = () => navigator.share({ files: [CARD.file], text: `${cardTitle(L.lang === 'ar')} · ${cardLines(L.lang === 'ar')[0]}` }).catch(() => {});
}
function lifeEnding(extra) {
  const f = G.flags, s = G.stats;
  if (f.ownBus) extra.push(['الميكروباص الأخضر بتاعك. الركاب بيشتكوا إن الأجرة غليت. عندهم حق.', 'The green microbus is yours. The riders complain the fare went up. They\'re right.']);
  else if (f.busPct >= 1) extra.push([`ليك ${num(Math.floor(f.busPct))}٪ من ميكروباص. يعني كاوتش وكلاكس على الأقل.`, `You own ${Math.floor(f.busPct)}% of a microbus. That's the tyres and the horn, at least.`]);
  if (f.evicted) extra.push(['نمت على كرسي في القهوة. عم صلاح عمره ما جاب سيرة.', 'You slept on a chair at the ahwa. Uncle Salah never mentioned it.']);
  if (f.omHospital === 'street') extra.push(['الشارع كله دفع ديبوزيت أم حسن، والحاج رضا دفع قبل أول الشهر. مرة في العمر.', 'The whole street paid Om Hassan\'s deposit, and Hajj Reda paid before the 1st. Once in a lifetime.']);
  if (f.yasSaw) extra.push(['ياسمين عرفت اسم حارس بوابتهم. كان هناك من تسع سنين.', 'Yasmine learned her gate guard\'s name. He\'d been there nine years.']);
  if (f.towed === 'stamp') extra.push(['جبت الختم من شباك ٢. الناس لسه بتحكي عنها.', 'You got the stamp from window 2. People still talk about it.']);
  if (s.iftar) extra.push(['فطرت على مائدة ناس ماتعرفهمش. محدش سألك إنت منين.', 'You broke your fast at a table of strangers. Nobody asked where you were from.']);
}
