import { buildRoadmap, defaultPacking } from '../api-tours';
/** Redesign demo data (Figma 49–55): a few friend and circle posts, likes, comments and 1:1 messages for the demo user. Runs once. */
export async function redesignDemo(db: any, demoId: string) {
  // Figma P09: the admin raises 'latest' (and 'min' to force) in the Control Center config to ask phones to update.
  if (!(await db.appConfig.findUnique({ where: { key: 'app.version' } }))) {
    await db.appConfig.create({ data: { key: 'app.version', value: { latest: '1.4.2', min: '1.0.0', url: 'https://play.google.com/store/apps/details?id=app.dayscore', note: { en: '', bn: '' } } } });
  }
  await redesignMoney(db, demoId);
  await redesignUtil(db, demoId);
  await redesignTours(db, demoId);
  if (await db.post.count({ where: { userId: demoId } })) return;
  const friends: string[] = (await db.friendship.findMany({ where: { userId: demoId, status: 'ACCEPTED' }, select: { friendId: true } })).map((f: any) => f.friendId);
  const circles: string[] = (await db.circleMember.findMany({ where: { userId: demoId, status: 'ACTIVE' }, select: { circleId: true } })).map((m: any) => m.circleId);
  const ago = (h: number) => new Date(Date.now() - h * 3_600_000);
  const card = (score: number, streak: number) => ({ score, streak, done: 6, total: 7, line: { en: 'Fajr · Morning walk · Water 8/8', bn: 'ফজর · সকালের হাঁটা · পানি ৮/৮' } });
  const posts: any[] = [];
  const add = async (userId: string, body: string, h: number, extra: object = {}) => { posts.push(await db.post.create({ data: { userId, body, createdAt: ago(h), ...extra } })); };
  if (friends[0]) await add(friends[0], 'টানা ৩০ দিন ফজর পড়লাম আলহামদুলিল্লাহ! 🎉', 2, { card: card(92, 30) });
  if (friends[1]) await add(friends[1], 'আজ প্রথমবার ৫ কিমি হাঁটলাম। কে কে সাথে আছেন?', 5);
  if (friends[2]) await add(friends[2], 'পরীক্ষার আগে ২৫ মিনিটের ফোকাস সেশন সত্যি কাজ করে।', 26);
  await add(demoId, 'আজ ১৪ দিনের ধারা হলো! ছোট ছোট কাজ করেই এগোচ্ছি। 💪', 30, { card: card(78, 14) });
  if (circles[0]) {
    if (friends[0]) await add(friends[0], 'কাল সকাল ৬টায় পার্কের গেটে দেখা হচ্ছে সবার সাথে।', 8, { audience: 'CIRCLE', circleId: circles[0] });
    await add(demoId, 'এই সপ্তাহে সবাই মিলে ২০০ কিমি হাঁটা হলো!', 20, { audience: 'CIRCLE', circleId: circles[0] });
  }
  const people = [demoId, ...friends];
  for (const [i, p] of posts.entries()) {
    for (const u of people.slice(0, 2 + (i % 3))) if (u !== p.userId) await db.postLike.create({ data: { postId: p.id, userId: u } }).catch(() => undefined);
  }
  if (posts[0]) await db.postComment.createMany({ data: [{ postId: posts[0].id, userId: demoId, body: 'মাশাআল্লাহ! চালিয়ে যাও।', createdAt: ago(1.5) }] });
  if (friends[0]) {
    const f = friends[0];
    await db.directMessage.createMany({ data: [
      { fromId: f, toId: demoId, body: 'কাল ভোরে হাঁটতে যাবি?', createdAt: ago(3), readAt: ago(2.9) },
      { fromId: demoId, toId: f, body: 'হ্যাঁ! কয়টায়?', createdAt: ago(2.8) },
      { fromId: f, toId: demoId, body: '৫:৪৫ এ পার্কের গেটে', createdAt: ago(2.7), readAt: ago(2.6) },
      { fromId: demoId, toId: f, body: '', kind: 'CARD', card: card(78, 14), createdAt: ago(2.5) },
      { fromId: f, toId: demoId, body: 'মাশাআল্লাহ! চালিয়ে যা 💪', createdAt: ago(0.5) },
      { fromId: f, toId: demoId, body: 'চল কাল ভোরে একসাথে হাঁটি', createdAt: ago(0.2) },
    ] });
  }
  if (friends[1]) await db.directMessage.createMany({ data: [{ fromId: friends[1], toId: demoId, body: 'ঠিক আছে, ধন্যবাদ!', createdAt: ago(20), readAt: ago(19) }] });
}

/** Figma 60/64: wallet numbers and notes, bill icons, one instalment. Runs once (skips if an EMI exists). */
async function redesignMoney(db: any, userId: string) {
  if (await db.bill.count({ where: { userId, kind: 'EMI' } })) return;
  await db.account.updateMany({ where: { userId, kind: 'CASH' }, data: { note: 'হাতে' } });
  await db.account.updateMany({ where: { userId, kind: 'MOBILE', name: 'bKash' }, data: { number: '01712345521' } });
  await db.account.updateMany({ where: { userId, kind: 'BANK' }, data: { note: 'সঞ্চয়ী হিসাব' } });
  await db.bill.updateMany({ where: { userId, title: 'Electricity' }, data: { icon: 'zap' } });
  await db.bill.updateMany({ where: { userId, title: 'Internet' }, data: { icon: 'globe' } });
  await db.bill.updateMany({ where: { userId, title: 'Mobile recharge' }, data: { icon: 'smartphone' } });
  await db.bill.createMany({ data: [
    { userId, title: 'Gas bill', amount: '1080', dueDay: 15, icon: 'flame' },
    { userId, title: 'Phone instalment', amount: '2500', dueDay: 20, kind: 'EMI', icon: 'smartphone', installments: 12, paidCount: 4 },
    { userId, title: 'House rent', amount: '12000', dueDay: 1, icon: 'house', paidMonth: new Date().toISOString().slice(0, 7) },
  ] });
}

/** Figma 65/66: urgent todos with times and tagged notes. Runs once (skips if any note has a tag). */
async function redesignUtil(db: any, userId: string) {
  if (await db.note.count({ where: { userId, tag: { not: null } } })) return;
  const notes = await db.note.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } });
  const tags = ['PERSONAL', 'WORK', 'READING'];
  for (const [i, n] of notes.entries()) await db.note.update({ where: { id: n.id }, data: { tag: tags[i % 3] } });
  const today = new Date(); const d = (k: number) => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + k));
  await db.todo.createMany({ data: [
    { userId, title: 'Pay the electricity bill', priority: 'URGENT', dueDate: d(0), dueTime: '18:00' },
    { userId, title: 'Submit the office report', priority: 'URGENT', dueDate: d(0), dueTime: '17:00' },
    { userId, title: 'Laptop servicing', dueDate: d(3) },
    { userId, title: 'Order the book', dueDate: d(5) },
  ] });
}

/** Figma 77–86: the tour place catalog (create-only, admin may edit later). */
const S = (en: string, bn: string, kind: string, time: string, day?: number, subEn = '', subBn = '') => ({ title: { en, bn }, sub: { en: subEn, bn: subBn }, kind, time, ...(day ? { day } : {}) });
const PLACES = [
  { slug: 'coxsbazar', name: { en: "Cox's Bazar", bn: 'কক্সবাজার' }, district: { en: "Cox's Bazar", bn: 'কক্সবাজার' }, tags: ['beach'], costFrom: 6500, rating: 4.8, reviews: 2140, lat: 21.4272, lng: 92.0058, image: 'place-coxsbazar', days: 3, sortOrder: 1,
    spots: [S('Bus from Dhaka', 'ঢাকা থেকে বাস', 'MOVE', '07:00', 1, 'About 10 hours', 'প্রায় ১০ ঘণ্টা'), S('Hotel check-in', 'হোটেলে চেক-ইন', 'STAY', '17:00', 1), S('Sunset at Laboni Beach', 'লাবণী বিচে সূর্যাস্ত', 'SEE', '17:45', 1),
      S('Himchari & waterfall', 'হিমছড়ি ও ঝর্ণা', 'SEE', '09:00', 2), S('Inani Beach', 'ইনানী বিচ', 'SEE', '11:30', 2, 'Coral stones', 'প্রবাল পাথর'), S('Seafood lunch', 'সামুদ্রিক খাবারে দুপুর', 'FOOD', '14:00', 2), S('Marine Drive ride', 'মেরিন ড্রাইভ', 'SEE', '16:30', 2),
      S('Burmese market', 'বার্মিজ মার্কেট', 'SEE', '10:00', 3), S('Bus back to Dhaka', 'ঢাকায় ফেরা', 'MOVE', '21:00', 3)] },
  { slug: 'sajek', name: { en: 'Sajek Valley', bn: 'সাজেক ভ্যালি' }, district: { en: 'Rangamati', bn: 'রাঙামাটি' }, tags: ['hill'], costFrom: 5500, rating: 4.7, reviews: 1630, lat: 23.382, lng: 92.2938, image: 'place-sajek', days: 2, sortOrder: 2,
    spots: [S('Jeep from Khagrachari', 'খাগড়াছড়ি থেকে চাঁদের গাড়ি', 'MOVE', '10:00', 1), S('Cottage check-in', 'কটেজে চেক-ইন', 'STAY', '14:00', 1), S('Sunset at Konglak Hill', 'কংলাক পাহাড়ে সূর্যাস্ত', 'SEE', '17:00', 1), S('Bamboo chicken dinner', 'ব্যাম্বু চিকেন ডিনার', 'FOOD', '20:00', 1),
      S('Sunrise over the clouds', 'মেঘের উপর সূর্যোদয়', 'SEE', '05:45', 2), S('Helipad viewpoint', 'হেলিপ্যাড ভিউপয়েন্ট', 'SEE', '08:00', 2), S('Alutila cave', 'আলুটিলা গুহা', 'SEE', '13:00', 2)] },
  { slug: 'sreemangal', name: { en: 'Sreemangal', bn: 'শ্রীমঙ্গল' }, district: { en: 'Moulvibazar', bn: 'মৌলভীবাজার' }, tags: ['tea', 'forest'], costFrom: 4500, rating: 4.6, reviews: 980, lat: 24.3065, lng: 91.7296, image: 'place-sreemangal', days: 2, sortOrder: 3,
    spots: [S('Train from Dhaka', 'ঢাকা থেকে ট্রেন', 'MOVE', '06:40', 1), S('Resort check-in', 'রিসোর্টে চেক-ইন', 'STAY', '13:00', 1), S('Tea garden walk', 'চা বাগানে হাঁটা', 'SEE', '15:30', 1), S('Seven-layer tea', 'সাত রঙের চা', 'FOOD', '17:30', 1),
      S('Lawachara forest trail', 'লাউয়াছড়া বনের পথ', 'SEE', '08:00', 2), S('Madhabpur Lake', 'মাধবপুর লেক', 'SEE', '11:30', 2), S('Train back', 'ফেরার ট্রেন', 'MOVE', '16:00', 2)] },
  { slug: 'sundarbans', name: { en: 'Sundarbans', bn: 'সুন্দরবন' }, district: { en: 'Khulna', bn: 'খুলনা' }, tags: ['forest', 'water'], costFrom: 9000, rating: 4.8, reviews: 1210, lat: 22.495, lng: 89.54, image: 'place-sundarbans', days: 3, sortOrder: 4,
    spots: [S('Board the launch at Khulna', 'খুলনায় লঞ্চে ওঠা', 'MOVE', '07:00', 1), S('Cabin on the boat', 'লঞ্চের কেবিন', 'STAY', '08:00', 1), S('Karamjal wildlife centre', 'করমজল বন্যপ্রাণী কেন্দ্র', 'SEE', '11:00', 1),
      S('Kotka canal by small boat', 'ছোট নৌকায় কটকা খাল', 'SEE', '06:30', 2), S('Jamtola sea beach', 'জামতলা সৈকত', 'SEE', '10:00', 2), S('Fresh fish lunch', 'তাজা মাছে দুপুর', 'FOOD', '13:30', 2),
      S('Harbaria trail', 'হারবাড়িয়া ট্রেইল', 'SEE', '09:00', 3), S('Back to Khulna', 'খুলনায় ফেরা', 'MOVE', '17:00', 3)] },
  { slug: 'bandarban', name: { en: 'Bandarban', bn: 'বান্দরবান' }, district: { en: 'Bandarban', bn: 'বান্দরবান' }, tags: ['hill'], costFrom: 7000, rating: 4.7, reviews: 1420, lat: 22.1953, lng: 92.2184, image: null, days: 3, sortOrder: 5,
    spots: [S('Bus to Bandarban', 'বান্দরবানের বাস', 'MOVE', '07:00', 1), S('Hotel check-in', 'হোটেলে চেক-ইন', 'STAY', '15:00', 1), S('Nilachal sunset', 'নীলাচলে সূর্যাস্ত', 'SEE', '17:15', 1),
      S('Nilgiri hills', 'নীলগিরি', 'SEE', '08:00', 2), S('Shoilo Propat falls', 'শৈলপ্রপাত ঝর্ণা', 'SEE', '13:00', 2), S('Golden temple', 'স্বর্ণমন্দির', 'SEE', '10:00', 3), S('Bus back', 'ফেরার বাস', 'MOVE', '20:00', 3)] },
  { slug: 'saintmartin', name: { en: "Saint Martin's Island", bn: 'সেন্টমার্টিন' }, district: { en: "Cox's Bazar", bn: 'কক্সবাজার' }, tags: ['beach', 'water'], costFrom: 8000, rating: 4.6, reviews: 1100, lat: 20.627, lng: 92.3226, image: null, days: 3, sortOrder: 6,
    spots: [S('Ship from Teknaf', 'টেকনাফ থেকে জাহাজ', 'MOVE', '09:30', 1), S('Resort check-in', 'রিসোর্টে চেক-ইন', 'STAY', '13:00', 1), S('West beach sunset', 'পশ্চিম সৈকতে সূর্যাস্ত', 'SEE', '17:30', 1),
      S('Chhera Dwip by boat', 'নৌকায় ছেঁড়া দ্বীপ', 'SEE', '08:00', 2), S('Coconut & fish lunch', 'ডাব ও মাছে দুপুর', 'FOOD', '13:00', 2), S('Ship back', 'ফেরার জাহাজ', 'MOVE', '15:00', 3)] },
  { slug: 'kuakata', name: { en: 'Kuakata', bn: 'কুয়াকাটা' }, district: { en: 'Patuakhali', bn: 'পটুয়াখালী' }, tags: ['beach'], costFrom: 5000, rating: 4.4, reviews: 640, lat: 21.8167, lng: 90.1167, image: null, days: 2, sortOrder: 7,
    spots: [S('Launch / bus from Dhaka', 'ঢাকা থেকে লঞ্চ / বাস', 'MOVE', '06:00', 1), S('Hotel check-in', 'হোটেলে চেক-ইন', 'STAY', '14:00', 1), S('Sunset on the beach', 'সৈকতে সূর্যাস্ত', 'SEE', '17:30', 1),
      S('Sunrise at Gangamati', 'গঙ্গামতিতে সূর্যোদয়', 'SEE', '05:50', 2), S('Fatrar Char forest', 'ফাতরার চর', 'SEE', '10:00', 2)] },
  { slug: 'ratargul', name: { en: 'Ratargul & Sylhet', bn: 'রাতারগুল ও সিলেট' }, district: { en: 'Sylhet', bn: 'সিলেট' }, tags: ['water', 'forest', 'tea'], costFrom: 5000, rating: 4.6, reviews: 870, lat: 25.0, lng: 91.9667, image: null, days: 2, sortOrder: 8,
    spots: [S('Train to Sylhet', 'সিলেটের ট্রেন', 'MOVE', '06:40', 1), S('Hotel check-in', 'হোটেলে চেক-ইন', 'STAY', '14:30', 1), S('Shrine of Hazrat Shahjalal', 'হযরত শাহজালাল (র.) এর মাজার', 'SEE', '16:30', 1),
      S('Boat in Ratargul swamp forest', 'রাতারগুলে নৌকা', 'SEE', '08:30', 2), S('Jaflong', 'জাফলং', 'SEE', '13:00', 2)] },
  { slug: 'rangamati', name: { en: 'Rangamati', bn: 'রাঙামাটি' }, district: { en: 'Rangamati', bn: 'রাঙামাটি' }, tags: ['water', 'hill'], costFrom: 5000, rating: 4.5, reviews: 720, lat: 22.6533, lng: 92.1789, image: null, days: 2, sortOrder: 9,
    spots: [S('Bus to Rangamati', 'রাঙামাটির বাস', 'MOVE', '07:00', 1), S('Hanging bridge', 'ঝুলন্ত সেতু', 'SEE', '15:00', 1), S('Kaptai Lake boat ride', 'কাপ্তাই লেকে নৌকা', 'SEE', '08:30', 2), S('Shuvolong falls', 'শুভলং ঝর্ণা', 'SEE', '11:00', 2)] },
  { slug: 'paharpur', name: { en: 'Paharpur & Mahasthangarh', bn: 'পাহাড়পুর ও মহাস্থানগড়' }, district: { en: 'Naogaon / Bogura', bn: 'নওগাঁ / বগুড়া' }, tags: ['heritage'], costFrom: 3500, rating: 4.4, reviews: 410, lat: 25.0316, lng: 88.9764, image: null, days: 2, sortOrder: 10,
    spots: [S('Bus to Bogura', 'বগুড়ার বাস', 'MOVE', '07:00', 1), S('Mahasthangarh ruins', 'মহাস্থানগড়', 'SEE', '14:00', 1), S('Bogura doi', 'বগুড়ার দই', 'FOOD', '18:00', 1), S('Paharpur Buddhist Vihara', 'পাহাড়পুর বৌদ্ধ বিহার', 'SEE', '09:30', 2)] },
];
export async function seedTourPlaces(db: any) {
  for (const p of PLACES) await db.tourPlace.upsert({ where: { slug: p.slug }, create: p, update: {} });
}

/** Figma 77–86 demo: one upcoming team tour with fund and expenses, one finished tour. Runs once. */
async function redesignTours(db: any, userId: string) {
  await seedTourPlaces(db);
  if (await db.tour.count({ where: { leaderId: userId } })) return;
  const friends: string[] = (await db.friendship.findMany({ where: { userId, status: 'ACCEPTED' }, select: { friendId: true }, take: 3 })).map((f: any) => f.friendId);
  const users = await db.user.findMany({ where: { id: { in: [userId, ...friends] } }, select: { id: true, name: true, alias: true } });
  const nm = (id: string) => { const u = users.find((x: any) => x.id === id); return u?.alias || u?.name || '—'; };
  const day = (n: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };
  const cox = PLACES[0], sre = PLACES[2];
  const t = await db.tour.create({ data: {
    leaderId: userId, title: 'কক্সবাজার ট্যুর', destination: "Cox's Bazar", placeSlug: 'coxsbazar', startDate: day(24), endDate: day(26), perPersonCost: '6500', tier: 'STANDARD', transport: 'BUS',
    prefs: ['sea', 'food'], fundOn: true, fundMonthly: '2000', payNumber: '01711-000000', payName: nm(userId), status: 'CONFIRMED',
    roadmap: buildRoadmap(cox.spots as any, 3), packing: defaultPacking(cox.tags),
    members: { create: [{ userId, name: nm(userId), role: 'LEADER' }, ...friends.map((f, i) => ({ userId: f, name: nm(f), role: i === 0 ? 'ADMIN' : 'MEMBER' })), { name: 'সাকিব', role: 'MEMBER' }, { name: 'তানিয়া', role: 'MEMBER' }] },
  }, include: { members: true } });
  const ms = t.members;
  const pay = (i: number, amount: number, method: string, trxId: string | null, status: string, ago: number) => ms[i] && db.tourContribution.create({ data: { tourId: t.id, memberId: ms[i].id, amount: String(amount), method, trxId, status, paidAt: day(-ago), confirmedBy: status === 'CONFIRMED' ? userId : null, confirmedAt: status === 'CONFIRMED' ? day(-ago) : null } });
  await pay(0, 6500, 'CASH', null, 'CONFIRMED', 20);
  await pay(1, 6500, 'BKASH', '9KX72LQ1', 'CONFIRMED', 12);
  await pay(2, 4000, 'NAGAD', '7HN3P0A2', 'CONFIRMED', 6);
  await pay(3, 2000, 'BKASH', 'BK4T81ZX', 'PENDING', 1);
  const ex = (title: string, kind: string, amount: number, by: number, ago: number) => ms[by] && db.tourExpense.create({ data: { tourId: t.id, title, kind, amount: String(amount), paidById: ms[by].id, date: day(-ago) } });
  await ex('বাসের টিকিট (অগ্রিম)', 'TRANSPORT', 7200, 0, 10);
  await ex('হোটেল বুকিং', 'HOTEL', 9000, 1, 8);
  await ex('রাতের খাবার', 'FOOD', 2400, 2, 2);
  await db.tour.create({ data: {
    leaderId: userId, title: 'শ্রীমঙ্গল ভ্রমণ', destination: 'Sreemangal', placeSlug: 'sreemangal', startDate: day(-60), endDate: day(-59), perPersonCost: '4500', tier: 'SAVER', transport: 'TRAIN', fundOn: false, status: 'DONE',
    roadmap: buildRoadmap(sre.spots as any, 2), packing: defaultPacking(sre.tags),
    members: { create: [{ userId, name: nm(userId), role: 'LEADER' }, ...friends.slice(0, 2).map((f) => ({ userId: f, name: nm(f), role: 'MEMBER' }))] },
  } });
  await db.tourSave.createMany({ data: ['sajek', 'sundarbans', 'bandarban'].map((placeSlug) => ({ userId, placeSlug })), skipDuplicates: true });
}
