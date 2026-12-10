/**
 * Hajj and Umrah guide (Phase 3 M35). Written as plain steps with sources; everything starts in the faith review queue
 * (status REVIEW) and shows a "pending review" note until a faith reviewer approves it. Quran verses are read from the
 * Quran tables by reference (ayahs), so their text is the same reviewed Tanzil text as the reader.
 * Details differ between schools of thought and for women, the elderly and the sick: the guide says so and points to the
 * group's scholar.
 */
const l = (en: string, bn: string) => ({ en, bn });

export const pilgrimageDuas = [
  {
    id: 'hajj-talbiyah', situation: 'HAJJ', title: l('Talbiyah', 'তালবিয়া'),
    original: 'لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ الْحَمْدَ وَالنِّعْمَةَ لَكَ وَالْمُلْكَ، لَا شَرِيكَ لَكَ',
    translit: "Labbayk Allahumma labbayk, labbayka la sharika laka labbayk, innal-hamda wan-ni'mata laka wal-mulk, la sharika lak",
    bn: 'আমি হাজির, হে আল্লাহ, আমি হাজির। আমি হাজির, আপনার কোনো শরিক নেই, আমি হাজির। নিশ্চয়ই সব প্রশংসা, নিয়ামত ও রাজত্ব আপনারই। আপনার কোনো শরিক নেই।',
    en: 'Here I am, O Allah, here I am. Here I am, You have no partner, here I am. All praise, blessing and sovereignty are Yours. You have no partner.',
    reference: 'Sahih al-Bukhari 1549; Sahih Muslim 1184',
  },
  {
    id: 'hajj-arafah', situation: 'HAJJ', title: l('The best words on the day of Arafah', 'আরাফার দিনের শ্রেষ্ঠ যিকির'),
    original: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
    translit: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir",
    bn: 'আল্লাহ ছাড়া কোনো উপাস্য নেই, তিনি এক, তাঁর কোনো শরিক নেই। রাজত্ব তাঁরই, প্রশংসা তাঁরই, এবং তিনি সব কিছুর ওপর ক্ষমতাবান।',
    en: 'There is no god but Allah, alone, without partner. His is the dominion and His is the praise, and He has power over all things.',
    reference: 'Jami at-Tirmidhi 3585',
  },
  {
    id: 'hajj-safa', situation: 'HAJJ', title: l('On Safa and Marwah', 'সাফা ও মারওয়ায়'),
    original: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ، أَنْجَزَ وَعْدَهُ، وَنَصَرَ عَبْدَهُ، وَهَزَمَ الْأَحْزَابَ وَحْدَهُ',
    translit: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. La ilaha illallahu wahdah, anjaza wa'dah, wa nasara 'abdah, wa hazamal-ahzaba wahdah",
    bn: 'আল্লাহ ছাড়া কোনো উপাস্য নেই, তিনি এক, তাঁর কোনো শরিক নেই; রাজত্ব ও প্রশংসা তাঁরই, তিনি সব কিছুর ওপর ক্ষমতাবান। আল্লাহ ছাড়া কোনো উপাস্য নেই, তিনি এক; তিনি তাঁর ওয়াদা পূর্ণ করেছেন, তাঁর বান্দাকে সাহায্য করেছেন এবং একাই সম্মিলিত বাহিনীকে পরাজিত করেছেন।',
    en: 'There is no god but Allah, alone, without partner; His is the dominion and the praise, and He has power over all things. There is no god but Allah alone; He fulfilled His promise, helped His servant and alone defeated the confederates.',
    reference: 'Sahih Muslim 1218 (said three times, with dua in between, facing the Kaaba)',
  },
  {
    id: 'hajj-takbir', situation: 'HAJJ', title: l('Takbir at the Black Stone and the Jamarat', 'হাজরে আসওয়াদ ও জামারাতে তাকবির'),
    original: 'اللَّهُ أَكْبَرُ',
    translit: 'Allahu akbar',
    bn: 'আল্লাহ সবচেয়ে বড়।',
    en: 'Allah is the Greatest.',
    reference: 'Sahih al-Bukhari 1613 (at the corner in tawaf); Sahih al-Bukhari 1751 (with each pebble)',
  },
];

type Rite = { id: string; kind: 'UMRAH' | 'HAJJ'; day: number; title: ReturnType<typeof l>; how: ReturnType<typeof l>; place?: ReturnType<typeof l>; count?: number; duaIds?: string[]; ayahs?: string[]; note?: ReturnType<typeof l>; source: string };

const SCHOOLS = l('Details differ between schools and for women, the elderly and the sick. Follow your group\'s scholar.', 'মাযহাব অনুযায়ী এবং নারী, বয়স্ক ও অসুস্থদের জন্য কিছু নিয়ম আলাদা। আপনার দলের আলেমের পরামর্শ মানুন।');

const umrah: Rite[] = [
  { id: 'umrah-1-ihram', kind: 'UMRAH', day: 0, title: l('Ihram at the miqat', 'মিকাতে ইহরাম'), place: l('Miqat (for flights from Bangladesh, usually announced on the plane before Qarn al-Manazil)', 'মিকাত (বাংলাদেশ থেকে বিমানে সাধারণত কারনুল মানাযিলের আগে ঘোষণা দেওয়া হয়)'),
    how: l('Bath (ghusl) and clean clothes before the miqat. Men: two plain white sheets, no stitched clothes, head uncovered. Women: ordinary modest clothes, face and hands uncovered. Make the intention for Umrah in your heart, then start the Talbiyah aloud (men) or softly (women) and keep saying it until you reach the Kaaba.',
      'মিকাতের আগে গোসল ও পরিষ্কার কাপড়। পুরুষ: দুটি সাদা সেলাইবিহীন কাপড়, মাথা খোলা। নারী: স্বাভাবিক শালীন পোশাক, মুখ ও হাত খোলা। মনে মনে উমরাহর নিয়ত করে তালবিয়া শুরু করুন: পুরুষ জোরে, নারী আস্তে; কাবা পর্যন্ত বলতে থাকুন।'),
    duaIds: ['hajj-talbiyah'], note: l('In ihram: no perfume, no cutting hair or nails, no hunting, no marital relations, no arguing.', 'ইহরাম অবস্থায়: সুগন্ধি নয়, চুল-নখ কাটা নয়, শিকার নয়, দাম্পত্য সম্পর্ক নয়, ঝগড়া নয়।'),
    source: 'Quran 2:197; Sahih al-Bukhari 1549; Sahih Muslim 1184' },
  { id: 'umrah-2-tawaf', kind: 'UMRAH', day: 0, title: l('Tawaf: seven rounds of the Kaaba', 'তাওয়াফ: কাবার চারদিকে সাত চক্কর'), place: l('Masjid al-Haram', 'মসজিদুল হারাম'), count: 7,
    how: l('Stop the Talbiyah. Men uncover the right shoulder (idtiba). Start at the Black Stone line: face it, point with your right hand and say Allahu akbar. Walk seven rounds with the Kaaba on your left, ending each round at the Black Stone. Between the Yemeni corner and the Black Stone say "Rabbana atina…". Make any dua in your own words; there is no fixed dua for each round.',
      'তালবিয়া বন্ধ করুন। পুরুষ ডান কাঁধ খোলা রাখবেন (ইযতিবা)। হাজরে আসওয়াদের দাগ থেকে শুরু: সেদিকে ফিরে ডান হাতে ইশারা করে "আল্লাহু আকবার" বলুন। কাবাকে বাঁয়ে রেখে সাত চক্কর দিন, প্রতিটি চক্কর হাজরে আসওয়াদে শেষ। রুকনে ইয়ামানি থেকে হাজরে আসওয়াদের মাঝে "রব্বানা আতিনা…" পড়ুন। নিজের ভাষায় যেকোনো দোয়া করুন; প্রতি চক্করের নির্দিষ্ট দোয়া নেই।'),
    duaIds: ['hajj-takbir'], ayahs: ['2:201'], note: l('You need wudu for tawaf.', 'তাওয়াফের জন্য অজু লাগবে।'), source: 'Sahih al-Bukhari 1613; Sunan Abi Dawud 1892; Sahih Muslim 1218' },
  { id: 'umrah-3-maqam', kind: 'UMRAH', day: 0, title: l('Two rakahs behind Maqam Ibrahim', 'মাকামে ইবরাহিমের পেছনে দুই রাকাত'), place: l('Behind Maqam Ibrahim, or anywhere in the mosque if it is crowded', 'মাকামে ইবরাহিমের পেছনে, ভিড় হলে মসজিদের যেকোনো জায়গায়'),
    how: l('Cover the right shoulder again. Recite the verse about Maqam Ibrahim, then pray two short rakahs.', 'ডান কাঁধ আবার ঢেকে নিন। মাকামে ইবরাহিমের আয়াতটি পড়ে দুই রাকাত ছোট নামাজ পড়ুন।'),
    ayahs: ['2:125'], source: 'Sahih Muslim 1218' },
  { id: 'umrah-4-zamzam', kind: 'UMRAH', day: 0, title: l('Drink Zamzam', 'জমজমের পানি পান'), how: l('Drink Zamzam water and make dua for what you need.', 'জমজমের পানি পান করুন এবং যা প্রয়োজন তার জন্য দোয়া করুন।'), source: 'Sahih Muslim 1218; Sunan Ibn Majah 3062' },
  { id: 'umrah-5-sai', kind: 'UMRAH', day: 0, title: l("Sa'i: seven times between Safa and Marwah", 'সাঈ: সাফা ও মারওয়ার মাঝে সাতবার'), place: l('Al-Mas\'a, inside the mosque', 'আল-মাসআ, মসজিদের ভেতরে'), count: 7,
    how: l('Go up Safa, recite the verse, face the Kaaba, say Allahu akbar three times and the words of tawhid, with dua in between. Walk to Marwah (men walk faster between the green lights) and do the same there. Safa to Marwah is one, back is two; you finish at Marwah after the seventh.',
      'সাফায় উঠে আয়াতটি পড়ুন, কাবার দিকে ফিরে তিনবার আল্লাহু আকবার ও তাওহিদের বাক্য বলুন, মাঝে দোয়া করুন। মারওয়ার দিকে হাঁটুন (সবুজ বাতির মাঝে পুরুষেরা একটু দ্রুত) এবং সেখানেও একই কাজ করুন। সাফা থেকে মারওয়া এক, ফেরা দুই; সপ্তম শেষে মারওয়ায় শেষ।'),
    duaIds: ['hajj-safa'], ayahs: ['2:158'], note: l('Wudu is recommended but not required for sa\'i.', 'সাঈতে অজু উত্তম, তবে বাধ্যতামূলক নয়।'), source: 'Quran 2:158; Sahih Muslim 1218' },
  { id: 'umrah-6-halq', kind: 'UMRAH', day: 0, title: l('Shave or shorten the hair', 'মাথা মুণ্ডন বা চুল ছোট করা'),
    how: l('Men shave the head (best) or shorten the hair evenly. Women cut about a fingertip\'s length from the end of the hair. Your Umrah is complete and the ihram rules end.', 'পুরুষ মাথা মুণ্ডন (উত্তম) বা সমানভাবে চুল ছোট করবেন। নারী চুলের আগা থেকে আঙুলের এক কর পরিমাণ কাটবেন। উমরাহ সম্পন্ন, ইহরামের নিষেধাজ্ঞা শেষ।'),
    source: 'Quran 48:27; Sahih al-Bukhari 1727' },
];

const hajj: Rite[] = [
  { id: 'hajj-8-mina', kind: 'HAJJ', day: 8, title: l('8 Dhul Hijjah: ihram and Mina', '৮ জিলহজ: ইহরাম ও মিনা'), place: l('Your place in Makkah, then Mina', 'মক্কায় আপনার জায়গা, তারপর মিনা'),
    how: l('If you did Umrah first (tamattu), put on ihram for Hajj from where you stay, make the intention and start the Talbiyah. Go to Mina before noon. Pray Dhuhr, Asr, Maghrib, Isha and the next Fajr there, four-rakah prayers shortened to two, each at its time.',
      'আগে উমরাহ করে থাকলে (তামাত্তু) যেখানে আছেন সেখান থেকে হজের ইহরাম বাঁধুন, নিয়ত করুন ও তালবিয়া শুরু করুন। দুপুরের আগে মিনায় যান। সেখানে যোহর, আসর, মাগরিব, এশা ও পরদিন ফজর পড়ুন: চার রাকাতের নামাজ দুই রাকাত, প্রতিটি নিজ সময়ে।'),
    duaIds: ['hajj-talbiyah'], note: SCHOOLS, source: 'Sahih Muslim 1218' },
  { id: 'hajj-9-arafah', kind: 'HAJJ', day: 9, title: l('9 Dhul Hijjah: the day of Arafah', '৯ জিলহজ: আরাফার দিন'), place: l('Arafah (stay inside its boundary signs)', 'আরাফা (সীমানা চিহ্নের ভেতরে থাকুন)'),
    how: l('After sunrise go to Arafah. Pray Dhuhr and Asr together, shortened, at Dhuhr time. Then stand in dua and dhikr until sunset: this standing is the heart of Hajj. Do not leave before sunset.',
      'সূর্যোদয়ের পর আরাফায় যান। যোহরের সময় যোহর ও আসর একসাথে কসর করে পড়ুন। তারপর সূর্যাস্ত পর্যন্ত দোয়া ও যিকিরে থাকুন: এই অবস্থানই হজের মূল। সূর্যাস্তের আগে বের হবেন না।'),
    duaIds: ['hajj-arafah', 'hajj-talbiyah'], note: l('"Hajj is Arafah." Drink water and rest in shade; the heat is dangerous.', '"হজ মানেই আরাফা।" পানি পান করুন, ছায়ায় থাকুন; গরম বিপজ্জনক।'), source: 'Jami at-Tirmidhi 889, 3585; Sahih Muslim 1218' },
  { id: 'hajj-9-muzdalifah', kind: 'HAJJ', day: 9, title: l('Night at Muzdalifah', 'মুযদালিফায় রাত'), place: l('Muzdalifah', 'মুযদালিফা'),
    how: l('After sunset go calmly to Muzdalifah. Pray Maghrib and Isha together (Isha shortened). Sleep there. Pick up small pebbles for the Jamarat (49 or 70, the size of a chickpea; they can also be picked in Mina). After Fajr, remember Allah facing the qibla until it is bright, then leave for Mina before sunrise.',
      'সূর্যাস্তের পর শান্তভাবে মুযদালিফায় যান। মাগরিব ও এশা একসাথে পড়ুন (এশা কসর)। সেখানে রাত কাটান। জামারাতের জন্য ছোট কংকর তুলুন (৪৯ বা ৭০টি, ছোলার দানার মতো; মিনা থেকেও তোলা যায়)। ফজরের পর কিবলামুখী হয়ে আলো ফোটা পর্যন্ত যিকির করুন, তারপর সূর্যোদয়ের আগে মিনার দিকে রওনা দিন।'),
    ayahs: ['2:198'], note: l('The weak, elderly and women with them may leave after midnight.', 'দুর্বল, বয়স্ক ও তাদের সঙ্গী নারীরা মধ্যরাতের পর রওনা দিতে পারেন।'), source: 'Quran 2:198; Sahih Muslim 1218; Sahih al-Bukhari 1676' },
  { id: 'hajj-10-aqabah', kind: 'HAJJ', day: 10, title: l('10 Dhul Hijjah: stoning Jamrat al-Aqabah', '১০ জিলহজ: জামরাতুল আকাবায় কংকর'), place: l('Jamarat, Mina', 'জামারাত, মিনা'), count: 7,
    how: l('Stop the Talbiyah. Throw seven pebbles, one by one, at the big pillar (Jamrat al-Aqabah) only, saying Allahu akbar with each.', 'তালবিয়া বন্ধ করুন। শুধু বড় জামরায় (জামরাতুল আকাবা) একটি একটি করে সাতটি কংকর মারুন, প্রতিটিতে আল্লাহু আকবার বলুন।'),
    duaIds: ['hajj-takbir'], source: 'Sahih al-Bukhari 1751, 1753; Sahih Muslim 1218' },
  { id: 'hajj-10-sacrifice', kind: 'HAJJ', day: 10, title: l('Sacrifice (hady)', 'কুরবানি (হাদি)'),
    how: l('Those doing tamattu or qiran offer a sacrifice. Most pilgrims from Bangladesh buy a sacrifice coupon through their agency or the official bank and wait for the message that it is done.', 'তামাত্তু বা কিরান হজকারীরা কুরবানি দেবেন। বাংলাদেশের বেশিরভাগ হাজি এজেন্সি বা নির্ধারিত ব্যাংকের মাধ্যমে কুপন কেনেন এবং সম্পন্ন হওয়ার বার্তার অপেক্ষা করেন।'),
    ayahs: ['2:196'], source: 'Quran 2:196' },
  { id: 'hajj-10-halq', kind: 'HAJJ', day: 10, title: l('Shave or shorten the hair', 'মাথা মুণ্ডন বা চুল ছোট করা'),
    how: l('Men shave or shorten; women cut a fingertip\'s length. Now everything of ihram is allowed again except marital relations.', 'পুরুষ মুণ্ডন বা ছোট; নারী আঙুলের এক কর। এখন দাম্পত্য সম্পর্ক ছাড়া ইহরামের সব নিষেধ উঠে গেল।'),
    note: SCHOOLS, source: 'Sahih al-Bukhari 1727; Sahih Muslim 1305' },
  { id: 'hajj-10-ifadah', kind: 'HAJJ', day: 10, title: l("Tawaf al-Ifadah and sa'i", "তাওয়াফে ইফাদা ও সাঈ"), place: l('Masjid al-Haram', 'মসজিদুল হারাম'), count: 7,
    how: l("Go to Makkah for Tawaf al-Ifadah (seven rounds, as in Umrah), two rakahs, then sa'i if you did tamattu. It can be done later in the days of Tashreeq. After it, all ihram rules end.", "তাওয়াফে ইফাদার জন্য মক্কায় যান (উমরাহর মতো সাত চক্কর), দুই রাকাত, তামাত্তু হলে সাঈ। আইয়ামে তাশরিকে পরেও করা যায়। এরপর ইহরামের সব নিষেধ শেষ।"),
    duaIds: ['hajj-takbir'], ayahs: ['22:29'], source: 'Quran 22:29; Sahih Muslim 1218' },
  { id: 'hajj-11-jamarat', kind: 'HAJJ', day: 11, title: l('11-13 Dhul Hijjah: the three Jamarat', '১১-১৩ জিলহজ: তিন জামরা'), place: l('Mina', 'মিনা'), count: 21,
    how: l('Spend the nights in Mina. Each day after noon throw seven pebbles at each pillar: the small one, then the middle, then the big (Aqabah), with Allahu akbar each time. After the small and middle ones, step aside, face the qibla and make a long dua. You may leave after the 12th before sunset, or stay for the 13th.',
      'রাতগুলো মিনায় কাটান। প্রতিদিন দুপুরের পর প্রতিটি জামরায় সাতটি করে কংকর: ছোট, তারপর মধ্যম, তারপর বড় (আকাবা), প্রতিবার আল্লাহু আকবার। ছোট ও মধ্যমের পর একপাশে সরে কিবলামুখী হয়ে লম্বা দোয়া করুন। ১২ তারিখ সূর্যাস্তের আগে চলে যেতে পারেন, বা ১৩ তারিখ পর্যন্ত থাকতে পারেন।'),
    duaIds: ['hajj-takbir'], ayahs: ['2:203'], source: 'Quran 2:203; Sahih al-Bukhari 1751, 1753' },
  { id: 'hajj-13-wada', kind: 'HAJJ', day: 13, title: l('Farewell tawaf', 'বিদায়ী তাওয়াফ'), place: l('Masjid al-Haram', 'মসজিদুল হারাম'), count: 7,
    how: l('The last thing before leaving Makkah: seven rounds of tawaf (no sa\'i). Women on their period are excused.', 'মক্কা ছাড়ার আগে শেষ কাজ: সাত চক্কর তাওয়াফ (সাঈ নেই)। ঋতুমতী নারীদের জন্য মাফ।'),
    source: 'Sahih al-Bukhari 1755; Sahih Muslim 1327' },
];

export const pilgrimageRites = [...umrah, ...hajj].map((r, i) => ({ ...r, sortOrder: i }));

export const pilgrimageChecklist = [
  { id: 'passport', group: 'DOCS', text: l('Passport (valid 6+ months) and visa', 'পাসপোর্ট (৬ মাসের বেশি মেয়াদ) ও ভিসা') },
  { id: 'vaccine', group: 'DOCS', text: l('Meningitis (ACYW) vaccine certificate', 'মেনিনজাইটিস (ACYW) টিকার সনদ') },
  { id: 'tickets', group: 'DOCS', text: l('Tickets, hotel and agency contacts (paper copy too)', 'টিকিট, হোটেল ও এজেন্সির যোগাযোগ (কাগজেও)') },
  { id: 'id-card', group: 'DOCS', text: l('Pilgrim ID card and wristband from your agency', 'এজেন্সির হাজি আইডি কার্ড ও রিস্টব্যান্ড') },
  { id: 'ihram', group: 'PACK', text: l('Two sets of ihram sheets and a belt (men)', 'দুই সেট ইহরামের কাপড় ও বেল্ট (পুরুষ)') },
  { id: 'soap', group: 'PACK', text: l('Unscented soap, shampoo and lotion', 'সুগন্ধিহীন সাবান, শ্যাম্পু ও লোশন') },
  { id: 'sandals', group: 'PACK', text: l('Comfortable sandals that show the top of the foot', 'আরামদায়ক স্যান্ডেল (পায়ের পাতা খোলা)') },
  { id: 'pebble-bag', group: 'PACK', text: l('Small bag for pebbles', 'কংকরের ছোট ব্যাগ') },
  { id: 'umbrella', group: 'PACK', text: l('Light umbrella, water bottle and power bank', 'হালকা ছাতা, পানির বোতল ও পাওয়ার ব্যাংক') },
  { id: 'meds', group: 'HEALTH', text: l('Your medicines for the whole trip, with the prescription', 'পুরো সফরের ওষুধ, প্রেসক্রিপশনসহ') },
  { id: 'heat', group: 'HEALTH', text: l('Plan for heat: water, shade, rest between rites', 'গরমের প্রস্তুতি: পানি, ছায়া, রীতির মাঝে বিশ্রাম') },
  { id: 'debts', group: 'HEART', text: l('Settle debts and ask forgiveness from people you wronged', 'ঋণ পরিশোধ ও যাদের কষ্ট দিয়েছেন তাদের কাছে ক্ষমা চাওয়া') },
  { id: 'will', group: 'HEART', text: l('Leave instructions (will) for your family', 'পরিবারের জন্য অসিয়ত লিখে রাখা') },
];

export const pilgrimageSources = 'Quran (Tanzil text); Sahih al-Bukhari; Sahih Muslim; Jami at-Tirmidhi; Sunan Abi Dawud; Sunan Ibn Majah. Written as a general guide; pending faith review.';
