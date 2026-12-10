/**
 * M38 content pack (Phase 3 Part 8, content table): 20 child plan templates (5 age bands x 4 day types), 50 reward ideas,
 * 100 Kid Mode voice lines, 16 praise stickers, and the 2-minute tooth-brushing routine for the player.
 * Copy rules: no shaming words to children; a miss is "try again tomorrow".
 */
type L = { en: string; bn: string };
const bi = (s: string): L => { const [en, bn] = s.split('~'); return { en, bn }; };
const bd = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);

type T = { title: L; emoji: string; time: string | null; category: string; stars: number; doneMode?: string; routineSlug?: string; key?: boolean };
const t = (time: string | null, emoji: string, s: string, category: string, stars = 1, more: Partial<T> = {}): T => ({ title: bi(s), emoji, time, category, stars, ...more });

// Building blocks, by age band.
const wake = (h: string) => t(h, '🌅', 'Wake up and make the bed~ঘুম থেকে উঠে বিছানা গোছানো', 'HOME');
const brush = (h: string, young = false) => t(h, '🪥', 'Brush teeth for 2 minutes~২ মিনিট দাঁত ব্রাশ', 'HYGIENE', 1, young ? { doneMode: 'ROUTINE', routineSlug: 'kids-brush-2min' } : {});
const prayer = (h: string) => t(h, '🤲', 'Prayer or quiet time~নামাজ/প্রার্থনা বা শান্ত সময়', 'FAITH', 2);
const breakfast = (h: string) => t(h, '🍳', 'Eat breakfast~নাস্তা খাওয়া', 'FOOD');
const bag = (h: string) => t(h, '🎒', 'Pack the school bag~স্কুলব্যাগ গোছানো', 'SCHOOL', 1, { key: true });
const school = (h: string) => t(h, '🏫', 'School~স্কুল', 'SCHOOL', 1);
const lunch = (h: string) => t(h, '🍚', 'Lunch and rest~দুপুরের খাবার ও বিশ্রাম', 'FOOD');
const homework = (h: string, min: number, key = true) => t(h, '📚', `Homework, ${min} minutes~হোমওয়ার্ক, ${bd(min)} মিনিট`, 'STUDY', 3, { key, doneMode: 'CONFIRM' });
const reading = (h: string, min: number) => t(h, '📖', `Read a book, ${min} minutes~বই পড়া, ${bd(min)} মিনিট`, 'READING', 2);
const play = (h: string) => t(h, '⚽', 'Play outside~বাইরে খেলা', 'PLAY');
const moves = (h: string) => t(h, '🦸', 'Superhero moves (guided)~সুপারহিরো ব্যায়াম (গাইডেড)', 'EXERCISE', 2, { doneMode: 'ROUTINE', routineSlug: 'kids-fun' });
const exercise = (h: string) => t(h, '🏃', 'Exercise or sport, 30 minutes~ব্যায়াম বা খেলা, ৩০ মিনিট', 'EXERCISE', 2);
const chore = (h: string, s: string, emoji = '🧹') => t(h, emoji, s, 'CHORE', 2, { doneMode: 'PHOTO' });
const toys = (h: string) => t(h, '🧸', 'Put the toys away~খেলনা গুছিয়ে রাখা', 'CHORE', 1);
const screen = (h: string, min: number) => t(h, '📵', `Screen time only ${min} minutes (my promise)~স্ক্রিন শুধু ${bd(min)} মিনিট (আমার প্রতিজ্ঞা)`, 'SCREEN', 1);
const bath = (h: string) => t(h, '🛁', 'Bath and clean clothes~গোসল ও পরিষ্কার জামা', 'HYGIENE');
const nightBrush = (h: string, young = false) => t(h, '🪥', 'Brush teeth before bed~ঘুমের আগে দাঁত ব্রাশ', 'HYGIENE', 1, young ? { doneMode: 'ROUTINE', routineSlug: 'kids-brush-2min' } : {});
const sleep = (h: string) => t(h, '😴', 'Lights off, sleep~বাতি নিভিয়ে ঘুম', 'SLEEP', 2, { key: true });
const calm = (h: string) => t(h, '🎈', 'Balloon breathing~বেলুন শ্বাস', 'MIND', 1, { doneMode: 'ROUTINE', routineSlug: 'calm-breathing' });
const revise = (h: string, min: number) => t(h, '📝', `Revision block, ${min} minutes~রিভিশন, ${bd(min)} মিনিট`, 'STUDY', 3, { key: true, doneMode: 'CONFIRM' });
const pastPaper = (h: string) => t(h, '🧮', 'One practice paper or 20 questions~একটা মডেল টেস্ট বা ২০টি প্রশ্ন', 'STUDY', 4, { key: true, doneMode: 'PHOTO' });
const sehri = (h: string) => t(h, '🌙', 'Sehri with the family~পরিবারের সাথে সেহরি', 'FAITH', 2);
const iftarHelp = (h: string) => t(h, '🍉', 'Help set the iftar table~ইফতারের টেবিল সাজাতে সাহায্য', 'CHORE', 2);
const quran = (h: string, min: number) => t(h, '📗', `Quran or faith lesson, ${min} minutes~কুরআন বা ধর্মশিক্ষা, ${bd(min)} মিনিট`, 'FAITH', 2);
const water = (h: string) => t(h, '💧', 'Drink water after iftar (6 glasses by bed)~ইফতারের পর পানি (ঘুমের আগে ৬ গ্লাস)', 'FOOD');
const family = (h: string) => t(h, '👨‍👩‍👧', 'Family time: tell one good thing~পরিবারের সময়: একটা ভালো কথা বলা', 'HOME');
const draw = (h: string) => t(h, '🖍️', 'Draw or colour~ছবি আঁকা বা রং করা', 'PLAY');
const planTomorrow = (h: string) => t(h, '🗓️', 'Plan tomorrow in 5 minutes~৫ মিনিটে কালকের পরিকল্পনা', 'STUDY', 1);
const skill = (h: string) => t(h, '🎸', 'Practise a skill (music, art, coding)~একটা দক্ষতা চর্চা (গান, আঁকা, কোডিং)', 'PLAY', 2);
const cook = (h: string) => t(h, '🍳', 'Help cook one dish~একটা রান্নায় সাহায্য', 'CHORE', 2);

const TEMPLATES: Record<string, Record<string, T[]>> = {
  '3-5': {
    SCHOOL: [wake('07:00'), brush('07:10', true), breakfast('07:30'), bag('08:00'), school('08:30'), lunch('13:00'), moves('16:30'), toys('17:30'), reading('19:00', 10), bath('19:30'), nightBrush('20:15', true), sleep('20:30')],
    HOLIDAY: [wake('07:30'), brush('07:40', true), breakfast('08:00'), draw('10:00'), play('16:30'), moves('17:15'), toys('18:00'), family('19:00'), reading('19:30', 10), nightBrush('20:15', true), sleep('20:30')],
    EXAM: [wake('07:00'), brush('07:10', true), breakfast('07:30'), school('08:30'), lunch('13:00'), t('16:00', '🔤', 'Letters and numbers game, 10 minutes~অক্ষর ও সংখ্যার খেলা, ১০ মিনিট', 'STUDY', 2), moves('17:00'), reading('19:00', 10), nightBrush('20:15', true), sleep('20:30')],
    RAMADAN: [wake('07:30'), brush('07:40', true), breakfast('08:00'), draw('10:00'), iftarHelp('17:30'), prayer('18:30'), reading('19:30', 10), nightBrush('20:15', true), sleep('20:30')],
  },
  '6-9': {
    SCHOOL: [wake('06:30'), brush('06:40', true), prayer('06:50'), breakfast('07:15'), bag('07:30'), school('08:00'), lunch('13:30'), play('16:30'), homework('17:30', 30), reading('19:00', 15), toys('19:30'), screen('20:00', 30), nightBrush('20:45', true), sleep('21:00')],
    HOLIDAY: [wake('07:00'), brush('07:10', true), prayer('07:20'), breakfast('08:00'), chore('10:00', 'Tidy my room~নিজের ঘর গোছানো'), moves('11:00'), draw('15:00'), play('16:30'), reading('19:00', 20), family('19:30'), nightBrush('20:45', true), sleep('21:00')],
    EXAM: [wake('06:30'), brush('06:40', true), prayer('06:50'), breakfast('07:15'), school('08:00'), lunch('13:30'), revise('16:00', 30), play('17:00'), revise('18:00', 30), reading('19:30', 10), screen('20:00', 15), nightBrush('20:30', true), sleep('20:45')],
    RAMADAN: [sehri('04:00'), brush('04:30', true), prayer('05:00'), school('08:00'), homework('14:30', 30), quran('16:00', 15), iftarHelp('17:30'), water('19:00'), reading('20:00', 15), nightBrush('20:45', true), sleep('21:00')],
  },
  '10-12': {
    SCHOOL: [wake('06:15'), brush('06:25'), prayer('06:35'), breakfast('07:00'), bag('07:15'), school('07:45'), lunch('14:00'), exercise('16:30'), homework('17:30', 45), homework('19:00', 30, false), reading('20:00', 20), screen('20:30', 45), nightBrush('21:20'), sleep('21:30')],
    HOLIDAY: [wake('07:00'), brush('07:10'), prayer('07:20'), breakfast('08:00'), chore('09:30', 'Tidy my room and desk~ঘর ও পড়ার টেবিল গোছানো'), skill('10:30'), exercise('16:30'), reading('19:00', 30), family('20:00'), screen('20:30', 60), nightBrush('21:20'), sleep('21:30')],
    EXAM: [wake('06:00'), brush('06:10'), prayer('06:20'), breakfast('07:00'), school('07:45'), lunch('14:00'), revise('15:30', 45), pastPaper('16:30'), exercise('17:30'), revise('19:00', 45), calm('20:30'), planTomorrow('20:45'), nightBrush('21:00'), sleep('21:15')],
    RAMADAN: [sehri('04:00'), brush('04:30'), prayer('05:00'), school('08:00'), homework('14:30', 45), quran('16:00', 20), iftarHelp('17:30'), water('19:00'), reading('20:00', 20), nightBrush('21:20'), sleep('21:30')],
  },
  '13-15': {
    SCHOOL: [wake('06:00'), brush('06:10'), prayer('06:20'), breakfast('06:45'), school('07:30'), lunch('14:00'), exercise('16:30'), homework('17:30', 60), homework('19:30', 45, false), reading('21:00', 20), screen('21:30', 60), planTomorrow('22:00'), sleep('22:30')],
    HOLIDAY: [wake('07:00'), prayer('07:15'), breakfast('08:00'), chore('09:30', 'Clean my room~নিজের ঘর পরিষ্কার'), skill('10:30'), cook('12:30'), exercise('17:00'), reading('20:00', 30), family('21:00'), screen('21:30', 90), sleep('22:30')],
    EXAM: [wake('05:45'), prayer('06:00'), breakfast('06:30'), school('07:30'), lunch('14:00'), revise('15:00', 60), pastPaper('16:15'), exercise('17:30'), revise('19:00', 60), revise('20:15', 45), calm('21:30'), planTomorrow('21:45'), sleep('22:15')],
    RAMADAN: [sehri('04:00'), prayer('05:00'), school('08:00'), homework('14:30', 60), quran('16:00', 30), iftarHelp('17:30'), water('19:00'), homework('20:30', 45, false), screen('21:30', 45), sleep('22:30')],
  },
  '16-17': {
    SCHOOL: [wake('06:00'), prayer('06:15'), breakfast('06:45'), school('07:30'), lunch('14:00'), exercise('17:00'), homework('18:00', 90), reading('21:00', 30), screen('21:30', 60), planTomorrow('22:15'), sleep('23:00')],
    HOLIDAY: [wake('07:30'), prayer('07:45'), breakfast('08:30'), chore('10:00', 'Do one big home job (laundry, groceries)~একটা বড় ঘরের কাজ (কাপড় ধোয়া, বাজার)', '🧺'), skill('11:00'), cook('13:00'), exercise('17:00'), reading('20:00', 30), family('21:00'), sleep('23:00')],
    EXAM: [wake('05:30'), prayer('05:45'), breakfast('06:30'), revise('07:00', 90), lunch('13:30'), pastPaper('14:30'), revise('16:30', 60), exercise('18:00'), revise('20:00', 90), calm('22:00'), planTomorrow('22:15'), sleep('22:45')],
    RAMADAN: [sehri('04:00'), prayer('05:00'), school('08:00'), homework('14:30', 90), quran('16:30', 30), iftarHelp('17:30'), water('19:00'), reading('21:00', 30), sleep('23:00')],
  },
};
const BAND_NAME: Record<string, string> = { '3-5': 'Age 3-5~৩-৫ বছর', '6-9': 'Age 6-9~৬-৯ বছর', '10-12': 'Age 10-12~১০-১২ বছর', '13-15': 'Age 13-15~১৩-১৫ বছর', '16-17': 'Age 16-17~১৬-১৭ বছর' };
const DAY_NAME: Record<string, string> = { SCHOOL: 'School day~স্কুলের দিন', HOLIDAY: 'Holiday~ছুটির দিন', EXAM: 'Exam week~পরীক্ষার সপ্তাহ', RAMADAN: 'Ramadan~রমজান' };
export const planTemplates = Object.entries(TEMPLATES).flatMap(([band, days], bi_) => Object.entries(days).map(([dayType, tasks], di) => {
  const [be, bb] = BAND_NAME[band].split('~');
  const [de, db] = DAY_NAME[dayType].split('~');
  return { id: `kid-${band}-${dayType.toLowerCase()}`, ageBand: band, dayType, name: { en: `${de} · ${be}`, bn: `${db} · ${bb}` }, tasks, sortOrder: bi_ * 10 + di };
}));

const r = (stars: number, emoji: string, s: string, ageBand = 'ALL') => ({ stars, emoji, title: bi(s), ageBand });
const IDEAS = [
  r(10, '🍦', 'An ice cream~একটা আইসক্রিম'), r(10, '📒', 'A new sticker sheet~নতুন স্টিকার', '3-5'), r(15, '🖍️', 'A new box of crayons~নতুন রং পেন্সিল', '3-5'), r(15, '🎈', 'Balloons to play with~খেলার বেলুন', '3-5'),
  r(20, '📺', 'Pick the family cartoon~পরিবারের কার্টুন বাছাই'), r(20, '🍕', 'Choose Friday lunch~শুক্রবারের দুপুরের খাবার বাছাই'), r(20, '🌙', '15 minutes later bedtime on Friday~শুক্রবার ১৫ মিনিট দেরিতে ঘুম'), r(20, '📖', 'A bedtime story by Abbu~আব্বুর মুখে ঘুমের গল্প', '3-5'),
  r(25, '🧁', 'Bake a cake together~একসাথে কেক বানানো'), r(25, '🎲', 'Board game night~বোর্ড গেমের সন্ধ্যা'), r(25, '🏏', 'Cricket with Abbu in the evening~বিকেলে আব্বুর সাথে ক্রিকেট'), r(25, '🎨', 'A drawing book~আঁকার খাতা', '6-9'),
  r(30, '🧃', 'A favourite drink~প্রিয় জুস'), r(30, '🪁', 'A new kite~নতুন ঘুড়ি', '6-9'), r(30, '🚲', 'An evening cycle ride~বিকেলে সাইকেল চালানো'), r(30, '📞', 'A video call with Nanu or Dadu~নানু-দাদুর সাথে ভিডিও কল'),
  r(35, '🎬', 'Movie night at home~বাসায় সিনেমার রাত'), r(35, '🍫', 'A chocolate bar~একটা চকলেট'), r(40, '🧩', 'A new puzzle~নতুন পাজল'), r(40, '🎮', '30 minutes extra game time~৩০ মিনিট বাড়তি গেম', '10-12'),
  r(40, '🍔', 'Burger night~বার্গারের রাত'), r(45, '🎵', 'Pick the car music all week~সারা সপ্তাহ গাড়ির গান বাছাই', '10-12'), r(50, '🌳', 'Sunday trip to the park~রবিবার পার্কে যাওয়া'), r(50, '📚', 'A new book~নতুন বই'),
  r(50, '🧸', 'A small toy~ছোট একটা খেলনা', '3-5'), r(50, '🏊', 'A swimming trip~সাঁতার কাটতে যাওয়া'), r(60, '🦁', 'A zoo visit~চিড়িয়াখানায় যাওয়া'), r(60, '⚽', 'A new football~নতুন ফুটবল', '6-9'),
  r(60, '👟', 'Choose the weekend outing~সাপ্তাহিক ঘোরাঘুরির জায়গা বাছাই'), r(70, '🍜', 'Dinner at a favourite restaurant~প্রিয় রেস্টুরেন্টে রাতের খাবার'), r(75, '🎧', 'Earphones~ইয়ারফোন', '13-15'), r(75, '🖌️', 'An art set~আঁকার সেট', '10-12'),
  r(80, '🎡', 'A fun fair visit~মেলায় যাওয়া'), r(80, '🛍️', 'Pick a new T-shirt~নতুন টি-শার্ট বাছাই'), r(90, '🏸', 'A badminton set~ব্যাডমিন্টন সেট'), r(100, '🎂', 'Invite friends home~বন্ধুদের বাসায় দাওয়াত'),
  r(100, '📱', 'One extra hour of phone on the weekend~সপ্তাহান্তে ১ ঘণ্টা বাড়তি ফোন', '13-15'), r(100, '🎟️', 'Cinema with friends~বন্ধুদের সাথে সিনেমা', '13-15'), r(100, '🧪', 'A science kit~বিজ্ঞানের কিট', '10-12'), r(120, '🎒', 'A new school bag~নতুন স্কুলব্যাগ'),
  r(120, '⌚', 'A simple watch~একটা সাধারণ ঘড়ি', '10-12'), r(150, '🚴', 'A cycle repair or new bell~সাইকেল মেরামত বা নতুন বেল'), r(150, '🏖️', 'A day trip~একদিনের ভ্রমণ'), r(150, '📕', 'A box set of books~বইয়ের সেট', '13-15'),
  r(160, '🎤', 'A music class trial~গানের ক্লাসের ট্রায়াল', '13-15'), r(180, '💻', 'An online course of choice~পছন্দের একটা অনলাইন কোর্স', '16-17'), r(200, '🎁', 'A gift of choice (within budget)~বাজেটের মধ্যে পছন্দের উপহার'), r(200, '🗺️', 'Plan the family trip~পরিবারের ভ্রমণ পরিকল্পনা', '16-17'),
  r(250, '👕', 'New Eid clothes, own pick~ঈদের জামা নিজে বাছাই'), r(300, '🏕️', 'A camping night~ক্যাম্পিংয়ের রাত'),
];
export const rewardIdeas = IDEAS.map((x, i) => ({ id: `rw-${String(i + 1).padStart(2, '0')}`, sortOrder: i, ...x }));

// 100 Kid Mode voice lines (spoken in Bangla by the phone's voice). {name} is the child's name.
const V: Record<string, string[]> = {
  KID_HELLO: [
    'Good morning, {name}! Shall we start?~শুভ সকাল, {name}! চলো শুরু করি?', 'Hello {name}! Today is a new day.~হ্যালো {name}! আজ একটা নতুন দিন।', 'Ready, {name}? One task at a time.~তৈরি তো, {name}? একটা একটা করে।',
    "{name}, let's fill the star jar today!~{name}, আজ তারার বয়ামটা ভরাই চলো!", 'Hi {name}! Your list is ready.~হাই {name}! তোমার তালিকা তৈরি।', 'Welcome back, {name}!~আবার স্বাগতম, {name}!',
    '{name}, you can do it!~{name}, তুমি পারবে!', "Let's have a happy day, {name}.~চলো আজ একটা আনন্দের দিন কাটাই, {name}।", 'Look, {name}, here is your first task.~দেখো {name}, এই যে প্রথম কাজ।',
    'A big hello to our champion {name}!~আমাদের চ্যাম্পিয়ন {name}-কে বড় একটা হ্যালো!', 'Hello sunshine {name}!~হ্যালো রোদ্দুর {name}!', '{name}, every small step counts.~{name}, ছোট ছোট পা-ই আসল।',
  ],
  KID_DONE: [
    'Well done!~খুব ভালো!', 'Shabash!~শাবাশ!', 'You did it!~তুমি পেরেছ!', 'Super!~দারুণ!', 'Great job, {name}!~চমৎকার কাজ, {name}!', 'That was quick!~কত তাড়াতাড়ি হয়ে গেল!',
    'Wonderful!~অসাধারণ!', 'One more done!~আরেকটা শেষ!', 'High five!~হাই ফাইভ!', 'You are a star!~তুমি তো একটা তারা!', 'Brilliant, {name}!~দুর্দান্ত, {name}!', 'Yes! Tick!~হ্যাঁ! টিক!', 'Fantastic work!~ফাটাফাটি কাজ!',
  ],
  KID_STAR: [
    'A star for your jar!~বয়ামে একটা তারা!', 'Twinkle! More stars!~ঝিকমিক! আরও তারা!', 'Your jar is getting full!~বয়ামটা ভরে উঠছে!', 'Stars are coming in!~তারা আসছে!', 'Look how your stars shine!~দেখো তারাগুলো কেমন জ্বলছে!',
    'Ding! New stars!~টুং! নতুন তারা!', 'Stars love hard workers!~তারারা পরিশ্রমী বাচ্চা ভালোবাসে!', 'Count your stars, {name}!~তারাগুলো গোনো তো, {name}!', 'Your sky is getting brighter!~তোমার আকাশ আরও উজ্জ্বল হচ্ছে!', 'Collect them all, {name}!~সবগুলো জমাও, {name}!', 'One step closer to your reward!~পুরস্কারের আরও কাছে!', 'Star power!~তারার শক্তি!', 'So many stars today!~আজ কত তারা!',
    'Your star jar says thank you!~তোমার তারার বয়াম বলছে ধন্যবাদ!', 'Shiny stars for a shiny kid!~ঝলমলে বাচ্চার জন্য ঝলমলে তারা!',
  ],
  KID_ALLDONE: [
    'All done for today!~আজ সব শেষ!', 'Hooray, {name}! Every task is done!~হুররে, {name}! সব কাজ শেষ!', 'What a day! You finished everything!~কী দারুণ দিন! সব শেষ করেছ!', 'Celebration time!~উদযাপনের সময়!',
    'You are today’s champion!~তুমি আজকের চ্যাম্পিয়ন!', 'Abbu and Ammu will be so happy!~আব্বু-আম্মু খুব খুশি হবেন!', 'Full list, full smile!~পুরো তালিকা, পুরো হাসি!', 'Take a bow, {name}!~একটা কুর্নিশ করো, {name}!',
    'Everything ticked! Time to rest.~সব টিক! এখন বিশ্রাম।', 'You made today great!~তুমি আজকের দিনটা দারুণ করেছ!', 'Dance party! All done!~নাচের পার্টি! সব শেষ!', 'Proud of you, {name}!~তোমাকে নিয়ে গর্ব, {name}!', 'Mission complete!~মিশন সফল!',
  ],
  KID_TRYAGAIN: [
    'Try again tomorrow.~কাল আবার চেষ্টা।', 'That is okay. Tomorrow is a new chance.~কোনো ব্যাপার না। কাল নতুন সুযোগ।', 'We can do it tomorrow.~কাল আমরা পারব।', 'No worries, {name}. Next time!~চিন্তা নেই, {name}। পরের বার!',
    'Every day we learn a little.~প্রতিদিন আমরা একটু একটু শিখি।', 'Let us try once more.~চলো আরেকবার চেষ্টা করি।', 'You tried, and that matters.~তুমি চেষ্টা করেছ, সেটাই আসল।', 'Tomorrow we start fresh.~কাল আবার নতুন করে শুরু।',
    'Small steps, {name}. You are growing.~ছোট ছোট পা, {name}। তুমি বড় হচ্ছ।', 'Let us ask Ammu for a little help.~চলো আম্মুর একটু সাহায্য নিই।', 'It is fine. Breathe and smile.~ঠিক আছে। শ্বাস নাও আর হাসো।', 'Tomorrow will be even better!~কাল আরও ভালো হবে!',
  ],
  KID_NEXT: [
    'Next task!~পরের কাজ!', 'What is next? Let us see!~এরপর কী? চলো দেখি!', 'On to the next one!~চলো পরেরটায়!', 'Ready for the next?~পরেরটার জন্য তৈরি?', 'Here comes the next task.~এই যে পরের কাজ।',
    'Keep going, {name}!~চালিয়ে যাও, {name}!', 'Next adventure!~পরের অভিযান!', 'Let us see what is waiting!~চলো দেখি কী অপেক্ষা করছে!', 'Tap the big card to start.~শুরু করতে বড় কার্ডে চাপ দাও।', 'Almost there!~প্রায় হয়ে গেছে!', 'Just a few more!~আর মাত্র কয়েকটা!', 'Let us do this one together.~চলো এটা একসাথে করি।', 'You are on a roll!~তুমি তো দারুণ চলছ!',
  ],
  KID_PRAISE: [
    'A shabash from Abbu or Ammu!~আব্বু বা আম্মুর শাবাশ!', 'Someone is proud of you!~কেউ তোমাকে নিয়ে গর্বিত!', 'You have a message of love!~তোমার জন্য ভালোবাসার বার্তা!', 'Look! A sticker for you!~দেখো! তোমার জন্য স্টিকার!',
    'Listen, a voice note for you!~শোনো, তোমার জন্য একটা ভয়েস নোট!', 'Abbu sent you a smile!~আব্বু তোমাকে একটা হাসি পাঠিয়েছেন!', 'Ammu says you are wonderful!~আম্মু বলছেন তুমি অসাধারণ!',
    'A gold star from home!~বাড়ি থেকে সোনার তারা!', 'Your hard work was noticed!~তোমার পরিশ্রম সবাই দেখেছে!', 'Big hug coming your way!~একটা বড় জড়িয়ে ধরা আসছে!', 'Your family says well done!~পরিবার বলছে খুব ভালো!', 'Special praise for {name}!~{name}-এর জন্য বিশেষ প্রশংসা!',
  ],
  KID_CLAIM: [
    'Asked! Abbu or Ammu will answer.~চাওয়া হয়েছে! আব্বু-আম্মু উত্তর দেবেন।', 'Your wish is sent!~তোমার ইচ্ছা পাঠানো হলো!', 'Great saving, {name}!~দারুণ জমিয়েছ, {name}!', 'Reward request on its way!~পুরস্কারের অনুরোধ যাচ্ছে!',
    'You earned it!~তুমি এটা অর্জন করেছ!', 'Let us wait for the answer.~চলো উত্তরের অপেক্ষা করি।', 'Stars well spent!~তারা ভালো কাজে লাগল!', 'Fingers crossed!~আশা রাখি!', 'Wish sent with love!~ভালোবাসাসহ ইচ্ছা পাঠানো হলো!', 'Patience is a superpower!~ধৈর্যও একটা সুপারপাওয়ার!',
  ],
};
export const kidVoice = Object.entries(V).flatMap(([moment, lines]) => lines.map((s, i) => ({ id: `kidv-${moment.toLowerCase()}-${i + 1}`, moment, tone: 'GENTLE', body: bi(s) })));

export const stickers = [
  ['star', '🌟', 'Superstar~সুপারস্টার'], ['clap', '👏', 'Clap clap!~হাততালি!'], ['heart', '❤️', 'Love you~ভালোবাসি'], ['trophy', '🏆', 'Champion~চ্যাম্পিয়ন'],
  ['rocket', '🚀', 'Zoom!~ঝুম!'], ['muscle', '💪', 'Strong!~শক্তিশালী!'], ['rainbow', '🌈', 'Beautiful~সুন্দর'], ['lion', '🦁', 'Brave~সাহসী'],
  ['books', '📚', 'Smart~বুদ্ধিমান'], ['sun', '☀️', 'Bright day~ঝলমলে দিন'], ['hug', '🤗', 'Big hug~বড় আদর'], ['medal', '🥇', 'Number one~এক নম্বর'],
  ['crown', '👑', 'King or queen of today~আজকের রাজা-রানি'], ['party', '🎉', 'Party!~পার্টি!'], ['thumbs', '👍', 'Well done~খুব ভালো'], ['moon', '🌙', 'Good night~শুভ রাত্রি'],
].map(([id, emoji, s]) => ({ id, emoji, ...bi(s) }));

/** 2-minute brushing: four 30-second quarters (Part 8.4). */
const brushItem = (slug: string, s: string, how: string) => ({ slug, kind: 'KIDS', name: bi(s), steps: [bi(how)], dose: { durationSec: 30 }, benefits: [bi('Clean teeth, no cavities~পরিষ্কার দাঁত, পোকা নেই')], minAge: 3, difficulty: 1, status: 'PUBLISHED' });
export const brushItems = [
  brushItem('kids-brush-top-left', 'Top teeth, left side~ওপরের দাঁত, বাঁ পাশ', 'Small circles, gently, front and back.~আস্তে আস্তে ছোট গোল করে, সামনে ও পেছনে।'),
  brushItem('kids-brush-top-right', 'Top teeth, right side~ওপরের দাঁত, ডান পাশ', 'Small circles on every tooth.~প্রতিটি দাঁতে ছোট গোল।'),
  brushItem('kids-brush-bottom-left', 'Bottom teeth, left side~নিচের দাঁত, বাঁ পাশ', 'Brush the chewing tops too.~চিবানোর ওপরের অংশও ব্রাশ করো।'),
  brushItem('kids-brush-bottom-right', 'Bottom teeth, right side, then tongue~নিচের দাঁত, ডান পাশ, তারপর জিভ', 'Finish with the tongue, then spit (no need to rinse hard).~শেষে জিভ, তারপর থুতু ফেলো (জোরে কুলি লাগবে না)।'),
];
export const brushRoutine = { slug: 'kids-brush-2min', type: 'KIDS', title: bi('Brush teeth, 2 minutes~দাঁত ব্রাশ, ২ মিনিট'), summary: bi('Four quarters, 30 seconds each, with a countdown.~চার ভাগ, প্রতিটি ৩০ সেকেন্ড, কাউন্টডাউনসহ।'), durationMin: 2, audience: 'KIDS', steps: brushItems.map((i, n) => ({ order: n, itemSlug: i.slug, durationSec: 30, restSec: 3 })) };
