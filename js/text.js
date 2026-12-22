'use strict';
// ---------- Language ----------
const L = { lang: 'ar' };
const tr = o => o == null ? '' : (typeof o === 'string' ? (STR[o] ? STR[o][L.lang] : o) : (o[L.lang] ?? o.en));
const num = (n, d = 0) => Number(n).toLocaleString(L.lang === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const egp = n => { const d = n < 10 && n % 1 ? 2 : 0; return L.lang === 'ar' ? num(n, d) + ' ج.م' : 'EGP ' + num(n, d); };
const fmt = (o, v) => tr(o).replace(/\{(\w+)\}/g, (_, k) => v[k]);

// Fixed UI strings
const STR = {
  card: { ar: 'الكارت بتاعي', en: 'My card' }, cardShare: { ar: 'ابعته', en: 'Share' }, cardSave: { ar: 'نزّله صورة', en: 'Save image' }, cardHint: { ar: 'لو التنزيل مشتغلش، دوس مطوّل على الصورة.', en: 'If saving doesn\'t start, press and hold the picture.' },
  title: { ar: 'مصر ولا Egypt؟', en: 'Masr or Egypt?' },
  sub: { ar: 'بلد واحد… بوشّين. لعبة عالم مفتوح بين مصر و Egypt', en: 'One country, two sides. An open-world game between Masr and Egypt' },
  pitch: {
    ar: 'مصر بلد بوشّين: «Egypt» — الكومباوند والساحل والـ Spanish latte والإنجليزي — و«مصر»: الميكروباص والكشري و«الدولار بكام النهارده؟». سوق، اشتغل، واعدي الكوبري بين الناحيتين.',
    en: 'Egypt is one country with two faces: "Egypt" (compounds, Sahel, Spanish latte, English) and "Masr" (microbuses, koshary, and "what\'s the dollar at today?"). Drive, hustle, and cross the bridge between them.'
  },
  playAr: { ar: 'العب بالعربي', en: 'العب بالعربي' },
  playEn: { ar: 'Play in English', en: 'Play in English' },
  cont: { ar: 'كمّل من آخر مرة', en: 'Continue saved game' },
  loading: { ar: 'بنبني القاهرة…', en: 'Building Cairo…' },
  ctrlTitle: { ar: 'التحكم', en: 'Controls' },
  ctrl: {
    ar: [['WASD / الأسهم', 'مشي وسواقة'], ['الماوس', 'لف الكاميرا (دوس على الشاشة)'], ['Shift', 'جري'], ['Space', 'نط / فرامل يد'], ['F', 'اركب / انزل'], ['E', 'كلّم / اشتري / كمّل'], ['H', 'كلاكس'], ['R', 'الراديو'], ['M', 'الخريطة'], ['L', 'اللغة'], ['Esc', 'إيقاف']],
    en: [['WASD / arrows', 'walk and drive'], ['Mouse', 'look around (click the screen)'], ['Shift', 'run'], ['Space', 'jump / handbrake'], ['F', 'get in / out'], ['E', 'talk / buy / continue'], ['H', 'horn'], ['R', 'radio'], ['M', 'map'], ['L', 'language'], ['Esc', 'pause']]
  },
  satire: { ar: 'كل الشخصيات والأماكن التجارية والأخبار من خيالنا.', en: 'All characters, businesses and news are made up.' },
  paused: { ar: 'استراحة شاي', en: 'Tea break' },
  resume: { ar: 'كمّل', en: 'Resume' },
  restart: { ar: 'ابدأ من الأول', en: 'New game' },
  sound: { ar: 'الصوت', en: 'Sound' },
  shake: { ar: 'اهتزاز الكاميرا', en: 'Camera shake' },
  gfx: { ar: 'الجرافيكس', en: 'Graphics' }, gfxHigh: { ar: 'عالي', en: 'High' }, gfxFast: { ar: 'سريع', en: 'Fast' },
  on: { ar: 'شغال', en: 'on' }, off: { ar: 'مقفول', en: 'off' },
  lang: { ar: 'English', en: 'عربي' },
  day: { ar: 'يوم', en: 'Day' },
  usd: { ar: 'الدولار', en: 'USD' },
  health: { ar: 'الصحة', en: 'Health' },
  meterQ: { ar: 'إنت من مصر ولا من Egypt؟', en: 'Are you Masr or Egypt?' },
  kmh: { ar: 'كم/س', en: 'km/h' },
  radioOff: { ar: 'الراديو مقفول', en: 'Radio off' },
  map: { ar: 'الخريطة', en: 'Map' },
  close: { ar: 'اقفل', en: 'Close' },
  mission: { ar: 'مهمة', en: 'Mission' },
  enter: { ar: 'اركب', en: 'Get in' },
  exitV: { ar: 'انزل', en: 'Get out' },
  start: { ar: 'ابدأ', en: 'Start' },
  next: { ar: 'كمّل ▸', en: 'Next ▸' },
  keep: { ar: 'كمّل لعب', en: 'Keep playing' },
  failed: { ar: 'المهمة فشلت', en: 'Mission failed' },
  passed: { ar: 'المهمة خلصت', en: 'Mission complete' },
  you: { ar: 'إنت', en: 'You' },
  noMoney: { ar: 'مش معاك فلوس كفاية', en: 'Not enough money' },
  timeLeft: { ar: 'الوقت', en: 'Time' },
  wanted: { ar: 'المرور وراك', en: 'Traffic police on you' },
  touchF: { ar: 'اركب', en: 'Car' }, touchE: { ar: 'كلّم', en: 'Talk' }, touchH: { ar: 'كلاكس', en: 'Horn' }, touchJ: { ar: 'نط', en: 'Jump' },
  zoneMasr: { ar: 'مصر', en: 'Masr' }, zoneEgypt: { ar: 'Egypt', en: 'Egypt' }, zoneMid: { ar: 'الكورنيش', en: 'The Corniche' },
  breaking: { ar: 'عاجل', en: 'Breaking' },
  legendMasr: { ar: 'مصر', en: 'Masr' }, legendEgypt: { ar: 'Egypt (الكومباوند)', en: 'Egypt (the compound)' },
};

// Identity labels along the meter (-100 Masr ... +100 Egypt)
const IDENT = [
  [-60, { ar: 'مصري أصلي', en: 'Pure Masr' }],
  [-20, { ar: 'ابن بلد', en: 'Ibn balad' }],
  [20, { ar: 'في النص… مدينة نصر', en: 'In between (Nasr City)' }],
  [60, { ar: 'بيقول literally', en: 'Says "literally"' }],
  [101, { ar: 'Egypt خالص (مايعرفش مصر فين)', en: 'Full Egypt (can\'t find Masr on a map)' }],
];

// Zone welcome banners
const ZONE_MSG = {
  masr: [{ ar: 'أهلاً بيك في مصر', en: 'Welcome to Masr' }, { ar: 'الدولار بكام النهارده؟', en: 'So… what\'s the dollar at today?' }],
  egypt: [{ ar: 'Welcome to Egypt', en: 'Welcome to Egypt' }, { ar: 'اللغة الرسمية: literally', en: 'Official language: "literally"' }],
  mid: [{ ar: 'الكورنيش', en: 'The Corniche' }, { ar: 'إعلانات كومباوندات لحد ما الشمس تغيب', en: 'Compound billboards as far as the eye can see' }],
};
// arrival banners for the trip to the North Coast
const REGION_MSG = {
  desert: [{ ar: 'طريق مصر إسكندرية الصحراوي', en: 'Cairo–Alexandria Desert Road' }, { ar: 'صحرا… وإعلانات شاليهات على مد الشوف', en: 'Desert… and chalet billboards as far as the eye can see' }],
  good: [{ ar: 'الساحل الطيب', en: 'Good Sahel' }, { ar: 'الشمسية بخمسين… والبحر ببلاش', en: 'Umbrella for fifty… the sea is free' }],
  evil: [{ ar: 'الساحل الشرير', en: 'Evil Sahel' }, { ar: 'الكوباية بمرتب شهر', en: 'One drink: a month\'s salary' }],
  delta: [{ ar: 'الدلتا', en: 'The Nile Delta' }, { ar: 'أرض زراعية… وعليها يافطة «قريبًا: كومباوند»', en: 'Farmland… with a "Coming soon: a compound" sign on it' }],
};

// Ambient chatter. Egypt people talk Franco in the Arabic build: that's the joke.
const MASR_CHAT = [
  ['الدولار بقى بكام النهارده؟', 'What\'s the dollar at today?'],
  ['كله غلي يا جدعان، حتى الفول بقى رفاهية', 'Everything got pricier. Even foul is a luxury now.'],
  ['المرتب خلص يوم عشرة… والشهر لسه طويل', 'Salary ran out on the 10th… and the month is long.'],
  ['قبضت الجمعية؟ لا لسه، الشهر الجاي إن شاء الله', 'Got your gam\'eya payout? Next month, inshallah.'],
  ['ما تيجي نشرب شاي على القهوة', 'Come on, let\'s have tea at the ahwa.'],
  ['هي بقت Egypt ومصر؟ وإحنا فين من ده كله؟', 'So now it\'s "Egypt" and "Masr"? Where are we in all this?'],
  ['مفيش فكة؟ معايا ميتين بس', 'Got change? I only have a 200.'],
  ['الكوبري الجديد قفل الشارع القديم', 'The new bridge closed the old street.'],
  ['ربنا يسهلها، هنعمل إيه', 'God will make it easy. What can we do.'],
  ['الطماطم بقت عايزة حجز', 'Tomatoes need a reservation now.'],
  ['العيال عايزين الساحل… قلتلهم الساحل الطيب', 'The kids want Sahel. I said the "good" Sahel.'],
  ['صباح الفل يا باشا', 'Morning of jasmine, boss!'],
  ['إنت منين؟ من مصر ولا من Egypt؟', 'Where you from? Masr or Egypt?'],
  ['تكييف؟ إحنا عندنا مروحة وصبر', 'AC? We have a fan and patience.'],
  ['ابني بيقولي literally… أنا مش فاهم حاجة', 'My son keeps saying "literally". I understand nothing.'],
  ['يا عم الحاج حاسب العربية!', 'Uncle, watch the car!'],
];
const EGYPT_CHAT = [
  ['Ya3ni literally, el traffic fe Masr so random', 'Like, literally, the traffic in Masr is so random.'],
  ['Wait, Masr di fein? Near Zayed?', 'Wait, where\'s Masr? Is it near Zayed?'],
  ['El Spanish latte b 185 bas, it\'s a steal', 'The Spanish latte is only 185. It\'s a steal.'],
  ['Padel at 7? Abl kda el shams too much', 'Padel at 7? Before that the sun is too much.'],
  ['We\'re going Sahel el weekend, obviously', 'We\'re going to Sahel this weekend, obviously.'],
  ['Sorry, ana mesh bakalem 3arabi awi', 'Sorry, I don\'t really speak Arabic.'],
  ['El driver mt2akhar, I\'m literally stuck', 'My driver is late. I\'m literally stuck.'],
  ['Koshary? I tried it once. Very authentic.', 'Koshary? I tried it once. Very authentic.'],
  ['Bro el dollar 3amel eh? I don\'t follow Masr news', 'Bro, what\'s the dollar doing? I don\'t follow Masr news.'],
  ['El nanny fe agaza, so I\'m literally struggling', 'The nanny\'s on vacation. I\'m literally struggling.'],
  ['Microbus? Is that like an Uber?', 'Microbus? Is that like an Uber?'],
  ['Mama said Downtown is "an experience"', 'Mom says Downtown is "an experience".'],
];
const ANGRY_MASR = [
  ['إنت أعمى؟!', 'Are you blind?!'], ['حاسب يا أسطى!', 'Watch it, driver!'], ['هي البلد دي مفيهاش قانون؟!', 'Is there no law in this country?!'],
  ['ربنا يسامحك', 'May God forgive you.'], ['يا ساتر يا رب!', 'Ya Sater!'], ['هو إنت فاكر نفسك في فيلم؟', 'You think you\'re in a movie?'],
];
const ANGRY_EGYPT = [
  ['Excuse me?! Enta 3aref baba meen?', 'Excuse me?! Do you know who my dad is?'], ['Ew, ya3ni, seriously?', 'Ew. Like, seriously?'],
  ['I\'m calling security, so random', 'I\'m calling security. So random.'],
];
const HONK_LINES = [['وسّع يا كابتن!', 'Move it, captain!'], ['هو إحنا هنبات هنا؟', 'Are we spending the night here?'], ['يلا يا عم!', 'Come on, man!'], ['ركنت في نص الشارع ليه؟', 'Why\'d you park in the middle of the street?']];
const JACK_LINES = [['حرام عليك دي أكل عيشي!', 'Have mercy, that\'s my livelihood!'], ['طب سيبلي الشاحن على الأقل!', 'At least leave me the phone charger!'], ['يا حرامي! يا ناس!', 'Thief! Somebody!']];
const JACK_EGYPT = [['Excuse me?! Di 3arabeyet baba!', 'Excuse me?! That\'s my dad\'s car!'], ['Omg, my AirPods are in there!', 'Omg, my AirPods are in there!']];
const SAYES = { ar: 'ركنة حلوة يا باشا… هات {p}', en: 'Nice parking, boss… that\'ll be {p}.' };

const NEWS = [
  ['عاجل: افتتاح كوبري جديد فوق الكوبري الجديد', 'Breaking: new bridge opens on top of the newer bridge'],
  ['كومباوند جديد في الصحرا: الأسعار تبدأ من كليتك', 'New desert compound launches. Prices start at one kidney'],
  ['الطماطم تعلن استقلالها عن ميزانية الأسرة', 'Tomatoes declare independence from the family budget'],
  ['دراسة: ٩ من كل ١٠ بيسألوا الدولار بكام قبل صباح الخير', 'Study: 9 in 10 people ask the dollar rate before "good morning"'],
  ['سكان Egypt يكتشفوا مصر على الخريطة: «authentic جدًا»', 'Egypt residents find Masr on the map: "very authentic"'],
  ['الساحل الشرير يعلن عن حفلة… التذكرة بمرتب ٣ شهور', 'Evil Sahel announces a party. Ticket: three months\' salary'],
  ['الساحل الطيب: الشمسية بخمسين والقعدة ببلاش', 'Good Sahel: umbrella 50 pounds, the vibes are free'],
  ['الميكروباص يرفع الأجرة… والركاب يرفعوا صوتهم', 'Microbus fares rise. Passengers raise their voices'],
  ['رسميًا: literally بقت لغة تانية في التجمع', 'Official: "literally" recognised as a second language in New Cairo'],
  ['سايس يركن عربية في مكان مفيهوش مكان', 'Parking attendant parks a car where no space exists'],
  ['خبير: «الجمعية» أنجح نظام بنكي في الشرق الأوسط', 'Expert: the gam\'eya is the region\'s most reliable bank'],
];

const REDA_PAID = { ar: 'مش أول الشهر، بس الحاج رضا رجّع الخمسين فعلًا. بس الخمسين دي بقت تجيب أقل بـ{p}٪.', en: 'It isn\'t the 1st, but Hajj Reda actually paid back the 50. It just buys {p}% less now.' };
const INFL_MSG = { ar: 'يوم جديد… الأسعار زادت {p}٪. مرتبك: زي ما هو.', en: 'New day. Prices up {p}%. Your pay: unchanged.' };

// Shops / points of interest. base = price at day 1. eg = identity shift. hp = health.
const SHOPS = {
  ahwa: { name: { ar: 'قهوة عم صلاح', en: 'Uncle Salah\'s ahwa' }, item: { ar: 'شاي', en: 'Tea' }, base: 10, eg: -4, hp: 15,
    say: [['الشاي بعشرة… كان بجنيه ونص أيامي', 'Tea\'s 10. It was 1.50 in my day.']] },
  koshary: { name: { ar: 'عربية كشري عم فتحي', en: 'Fathy\'s koshary cart' }, item: { ar: 'طبق كشري', en: 'Koshary' }, base: 40, eg: -6, hp: 40,
    say: [['زود الشطة؟ الشطة لسه ببلاش', 'Extra chili? Chili\'s still free.']] },
  foul: { name: { ar: 'عربية فول', en: 'Foul cart' }, item: { ar: 'سندوتش فول وطعمية', en: 'Foul & ta\'ameya sandwich' }, base: 12, eg: -5, hp: 22,
    say: [['الطعمية سخنة وطالعة حالًا', 'Ta\'ameya, hot off the oil.']] },
  bread: { name: { ar: 'فرن العيش', en: 'Bread kiosk' }, item: { ar: '٥ أرغفة مدعمة', en: '5 subsidised loaves' }, base: 1, eg: -3, hp: 10,
    say: [['الطابور طويل بس العيش سخن', 'Long queue, but the bread\'s warm.']] },
  corn: { name: { ar: 'دُرة مشوية', en: 'Grilled corn' }, item: { ar: 'كوز دُرة', en: 'Corn on the cob' }, base: 25, eg: -5, hp: 15,
    say: [['الدرة على الفحم يا بيه', 'Charcoal corn, sir!']] },
  cornLatte: { name: { ar: 'كافيه الكورنيش', en: 'Corniche Café' }, item: { ar: 'آيس لاتيه', en: 'Iced latte' }, base: 120, eg: 8, hp: 8,
    say: [['Hi! Oat milk aw almond?', 'Hi! Oat or almond milk?']], egypt: 1 },
  latte: { name: { ar: 'Third Wave Café', en: 'Third Wave Café' }, item: { ar: 'Spanish latte', en: 'Spanish latte' }, base: 185, eg: 12, hp: 10,
    say: [['Spanish latte, extra shot, ya3ni obviously', 'Spanish latte, extra shot, obviously.']], egypt: 1 },
  sushi: { name: { ar: 'Sushi & Vibes', en: 'Sushi & Vibes' }, item: { ar: 'سوشي بلاتر', en: 'Sushi platter' }, base: 950, eg: 15, hp: 50,
    say: [['El salmon fresh men Norway, literally', 'The salmon is fresh from Norway. Literally.']], egypt: 1 },
  padel: { name: { ar: 'Padel Club', en: 'Padel Club' }, item: { ar: 'ساعة بادل', en: 'One hour of padel' }, base: 1200, eg: 20, hp: -10,
    say: [['Padel is not a sport, it\'s a lifestyle', 'Padel isn\'t a sport. It\'s a lifestyle.']], egypt: 1 },
  sales: { name: { ar: 'Sales Center', en: 'Sales Center' }, item: { ar: 'تسأل على سعر فيلا', en: 'Ask about a villa' }, base: 0, eg: 3, hp: 0,
    say: [['Villas starting 45M, 5% down, 12 years installments. Interested?', 'Villas from 45M, 5% down, 12-year plan. Interested?']], egypt: 1 },
};

// Characters
const WHO = {
  salah: { ar: 'عم صلاح (القهوجي)', en: 'Uncle Salah (ahwa owner)' },
  hamada: { ar: 'الأسطى حمادة', en: 'Hamada (microbus owner)' },
  fathy: { ar: 'عم فتحي (الكشري)', en: 'Fathy (koshary cart)' },
  nour: { ar: 'نور (فيلا ١٧)', en: 'Nour (Villa 17)' },
  guard: { ar: 'الأمن', en: 'Security' },
  sayed: { ar: 'عم سيد (الدرة)', en: 'Sayed (corn seller)' },
  yasmine: { ar: 'ياسمين وصحابها', en: 'Yasmine & friends' },
  omhassan: { ar: 'أم حسن', en: 'Om Hassan' },
  abusamir: { ar: 'أبو سمير المكوجي', en: 'Abu Samir (ironer)' },
  soheir: { ar: 'مدام سهير', en: 'Madame Soheir' },
  reda: { ar: 'الحاج رضا', en: 'Hajj Reda' },
  you: { ar: 'إنت', en: 'You' },
  sayes: { ar: 'السايس', en: 'Parking guy' },
  officer: { ar: 'أمين الشرطة', en: 'Traffic officer' },
};

const GUARD = {
  deny: [['على فين يا كابتن؟ الدخول للملاك بس.', 'Where to, captain? Owners only.'], ['إنت ساكن هنا؟ لا؟ يبقى لأ.', 'You live here? No? Then no.'], ['الزيارة بموعد سابق يا فندم.', 'Visits by appointment only, sir.']],
  ok: [['اتفضل يا باشا، نوّرت', 'Go ahead, pasha. Welcome back.'], ['Welcome back, sir!', 'Welcome back, sir!']],
  service: [['دليفري وعمال من هنا. ماتلفش كتير جوه.', 'Delivery and workers this way. Don\'t wander around inside.']],
  sahelDeny: [['Sorry, members and owners only tonight.', 'Sorry, members and owners only tonight.'], ['Ya basha, el dress code… mesh keda.', 'Sir, the dress code… not like this.']],
  sahelOk: [['Welcome! Wristband please… enjoy!', 'Welcome! Wristband please… enjoy!']],
};

const BUSTED = { ar: 'مخالفة! أمين الشرطة أخد {p}', en: 'Ticket! The officer took {p}' };
const HOSP = { ar: 'صحيت في مستشفى حكومي. الفاتورة: {p}', en: 'You woke up in a public hospital. Bill: {p}' };
const SAYES_TOAST = { ar: 'السايس خد {p}', en: 'The parking guy took {p}' };
