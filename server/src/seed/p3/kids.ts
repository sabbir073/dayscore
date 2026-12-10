/**
 * M32 content pack: Bangladesh EPI schedule (DGHS), optional vaccines, growth alert rules, 120 development milestones
 * (0-5 years, from the public CDC/WHO milestone lists, in plain words) and activity ideas. Everything starts as REVIEW
 * until a medical reviewer checks it against the current DGHS schedule and sources.
 */
type L = { en: string; bn: string };
const bi = (s: string): L => { const [en, bn] = s.split('~'); return { en, bn }; };
const W = 7;
const EPI = 'https://dghs.gov.bd/ (EPI schedule, Directorate General of Health Services)';

const v = (id: string, code: string, name: string, dose: number, ageDays: number, windowDays: number, notes: string, extra: any = {}) =>
  ({ id, code, name: bi(name), dose, ageDays, windowDays, notes: bi(notes), sourceUrl: EPI, sortOrder: 0, ...extra });

export const vaccines = [
  v('epi-bcg', 'BCG', 'BCG (tuberculosis)~বিসিজি (যক্ষ্মা)', 1, 0, 42, 'At birth or as soon as possible after.~জন্মের পরপরই বা যত তাড়াতাড়ি সম্ভব।'),
  v('epi-penta-1', 'PENTA', 'Pentavalent (DPT-HepB-Hib) 1~পেন্টাভ্যালেন্ট (ডিপিটি-হেপ বি-হিব) ১', 1, 6 * W, 28, '6 weeks.~৬ সপ্তাহে।'),
  v('epi-opv-1', 'OPV', 'Polio drops (bOPV) 1~পোলিও টিকা (ওপিভি) ১', 1, 6 * W, 28, '6 weeks, by mouth.~৬ সপ্তাহে, মুখে খাওয়ানো।'),
  v('epi-pcv-1', 'PCV', 'Pneumococcal (PCV) 1~নিউমোকক্কাল (পিসিভি) ১', 1, 6 * W, 28, '6 weeks.~৬ সপ্তাহে।'),
  v('epi-fipv-1', 'FIPV', 'Polio injection (fIPV) 1~পোলিও ইনজেকশন (এফআইপিভি) ১', 1, 6 * W, 28, '6 weeks.~৬ সপ্তাহে।'),
  v('epi-penta-2', 'PENTA', 'Pentavalent (DPT-HepB-Hib) 2~পেন্টাভ্যালেন্ট (ডিপিটি-হেপ বি-হিব) ২', 2, 10 * W, 28, '10 weeks.~১০ সপ্তাহে।'),
  v('epi-opv-2', 'OPV', 'Polio drops (bOPV) 2~পোলিও টিকা (ওপিভি) ২', 2, 10 * W, 28, '10 weeks.~১০ সপ্তাহে।'),
  v('epi-pcv-2', 'PCV', 'Pneumococcal (PCV) 2~নিউমোকক্কাল (পিসিভি) ২', 2, 10 * W, 28, '10 weeks.~১০ সপ্তাহে।'),
  v('epi-penta-3', 'PENTA', 'Pentavalent (DPT-HepB-Hib) 3~পেন্টাভ্যালেন্ট (ডিপিটি-হেপ বি-হিব) ৩', 3, 14 * W, 28, '14 weeks.~১৪ সপ্তাহে।'),
  v('epi-opv-3', 'OPV', 'Polio drops (bOPV) 3~পোলিও টিকা (ওপিভি) ৩', 3, 14 * W, 28, '14 weeks.~১৪ সপ্তাহে।'),
  v('epi-fipv-2', 'FIPV', 'Polio injection (fIPV) 2~পোলিও ইনজেকশন (এফআইপিভি) ২', 2, 14 * W, 28, '14 weeks.~১৪ সপ্তাহে।'),
  v('epi-pcv-3', 'PCV', 'Pneumococcal (PCV) 3~নিউমোকক্কাল (পিসিভি) ৩', 3, 18 * W, 28, '18 weeks.~১৮ সপ্তাহে।'),
  v('epi-mr-1', 'MR', 'Measles-Rubella (MR) 1~হাম-রুবেলা (এমআর) ১', 1, 274, 60, '9 months.~৯ মাসে।'),
  v('epi-mr-2', 'MR', 'Measles-Rubella (MR) 2~হাম-রুবেলা (এমআর) ২', 2, 457, 60, '15 months.~১৫ মাসে।'),
  v('epi-hpv', 'HPV', 'HPV (cervical cancer), girls~এইচপিভি (জরায়ুমুখ ক্যানসার), মেয়েদের', 1, 3653, 1460, 'For girls from 10 years (class 5) in the national programme.~জাতীয় কর্মসূচিতে ১০ বছর (৫ম শ্রেণি) থেকে মেয়েদের।', { sexOnly: 'FEMALE' }),
  v('opt-rota-1', 'ROTA', 'Rotavirus 1 (on a doctor\'s advice)~রোটাভাইরাস ১ (ডাক্তারের পরামর্শে)', 1, 6 * W, 28, 'Not in the free EPI list; ask your doctor.~বিনামূল্যের ইপিআই তালিকায় নেই; ডাক্তারকে জিজ্ঞেস করুন।', { optional: true }),
  v('opt-rota-2', 'ROTA', 'Rotavirus 2 (on a doctor\'s advice)~রোটাভাইরাস ২ (ডাক্তারের পরামর্শে)', 2, 10 * W, 28, 'Not in the free EPI list; ask your doctor.~বিনামূল্যের ইপিআই তালিকায় নেই; ডাক্তারকে জিজ্ঞেস করুন।', { optional: true }),
  v('opt-flu', 'FLU', 'Influenza (on a doctor\'s advice)~ইনফ্লুয়েঞ্জা (ডাক্তারের পরামর্শে)', 1, 183, 180, 'From 6 months, yearly.~৬ মাস থেকে, প্রতি বছর।', { optional: true }),
  v('opt-hepa', 'HEPA', 'Hepatitis A (on a doctor\'s advice)~হেপাটাইটিস এ (ডাক্তারের পরামর্শে)', 1, 365, 180, 'From 12 months.~১২ মাস থেকে।', { optional: true }),
  v('opt-varicella', 'VAR', 'Chickenpox (on a doctor\'s advice)~জলবসন্ত (ডাক্তারের পরামর্শে)', 1, 457, 180, 'From 12-15 months.~১২-১৫ মাস থেকে।', { optional: true }),
  v('opt-typhoid', 'TCV', 'Typhoid conjugate (on a doctor\'s advice)~টাইফয়েড কনজুগেট (ডাক্তারের পরামর্শে)', 1, 730, 365, 'From 2 years in private practice; ask your doctor.~প্রাইভেটে সাধারণত ২ বছর থেকে; ডাক্তারকে জিজ্ঞেস করুন।', { optional: true }),
].map((x, i) => ({ ...x, sortOrder: i }));

const cb = 'পরের চেকআপে ডাক্তারকে চার্টটা দেখান।', ce = 'Show the chart to your doctor at the next check-up.';
const msg = (en: string, bn: string): L => ({ en: `${en} ${ce}`, bn: `${bn} ${cb}` });
export const alertRules = [
  { id: 'gr-below-p3', code: 'BELOW_P3', indicators: ['wfa', 'hfa', 'wfh', 'bfa'], params: { below: 3 }, message: msg('One measure is lower than for most children of this age.', 'একটি মাপ এই বয়সের বেশিরভাগ শিশুর চেয়ে কম।'), sortOrder: 0 },
  { id: 'gr-above-p97', code: 'ABOVE_P97', indicators: ['wfa', 'wfh', 'bfa'], params: { above: 97 }, message: msg('One measure is higher than for most children of this age.', 'একটি মাপ এই বয়সের বেশিরভাগ শিশুর চেয়ে বেশি।'), sortOrder: 1 },
  { id: 'gr-cross-down', code: 'CROSS_DOWN', indicators: ['wfa', 'hfa', 'wfh'], params: { lines: 2 }, message: msg('The line has moved down quite a bit since the last check.', 'আগের মাপের পর থেকে রেখাটা বেশ খানিকটা নেমেছে।'), sortOrder: 2 },
  { id: 'gr-no-gain', code: 'NO_GAIN', indicators: ['wfa'], params: { maxAgeDays: 365 }, message: msg('Weight has not gone up over the last two checks.', 'শেষ দুই মাপে ওজন বাড়েনি।'), sortOrder: 3 },
  { id: 'gr-head-out', code: 'HEAD_OUT', indicators: ['hcfa'], params: {}, message: msg('Head size is outside the usual range for this age.', 'মাথার মাপ এই বয়সের স্বাভাবিক সীমার বাইরে।'), sortOrder: 4 },
];

// [band months, domain, text en~bn]
const M: [number, string, string][] = [
  [2, 'SOCIAL', 'Calms down when spoken to or picked up~কথা বললে বা কোলে নিলে শান্ত হয়'], [2, 'SOCIAL', 'Looks at your face~আপনার মুখের দিকে তাকায়'], [2, 'SOCIAL', 'Smiles when you talk or smile~আপনি কথা বললে বা হাসলে হাসে'],
  [2, 'LANGUAGE', 'Makes sounds other than crying~কান্না ছাড়াও শব্দ করে'], [2, 'LANGUAGE', 'Reacts to loud sounds~জোরে শব্দ হলে চমকে ওঠে'],
  [2, 'THINKING', 'Watches you as you move~আপনি নড়লে চোখ দিয়ে অনুসরণ করে'], [2, 'THINKING', 'Looks at a toy for several seconds~কয়েক সেকেন্ড খেলনার দিকে তাকিয়ে থাকে'],
  [2, 'MOVEMENT', 'Holds head up when on tummy~উপুড় করলে মাথা তুলে রাখে'], [2, 'MOVEMENT', 'Moves both arms and both legs~দুই হাত ও দুই পা নাড়ে'], [2, 'MOVEMENT', 'Opens hands briefly~কিছুক্ষণের জন্য হাত খোলে'],
  [4, 'SOCIAL', 'Smiles on their own to get your attention~নিজে থেকে হেসে মনোযোগ চায়'], [4, 'SOCIAL', 'Chuckles when you try to make them laugh~হাসাতে চাইলে খিলখিল করে হাসে'], [4, 'SOCIAL', 'Looks at you, moves or makes sounds to keep your attention~আপনার মনোযোগ ধরে রাখতে তাকায়, নড়ে বা শব্দ করে'],
  [4, 'LANGUAGE', 'Makes cooing sounds like "oooo", "aahh"~"উউ", "আআ" ধরনের শব্দ করে'], [4, 'LANGUAGE', 'Turns head towards your voice~আপনার গলার দিকে মাথা ঘোরায়'],
  [4, 'THINKING', 'Opens mouth when hungry and sees breast or bottle~খিদে পেলে বুক বা বোতল দেখে মুখ খোলে'], [4, 'THINKING', 'Looks at own hands with interest~আগ্রহ নিয়ে নিজের হাত দেখে'],
  [4, 'MOVEMENT', 'Holds head steady without support when held~কোলে নিলে সাহায্য ছাড়া মাথা স্থির রাখে'], [4, 'MOVEMENT', 'Holds a toy when you put it in their hand~হাতে খেলনা দিলে ধরে রাখে'], [4, 'MOVEMENT', 'Pushes up onto elbows when on tummy~উপুড় হয়ে কনুইয়ে ভর দিয়ে ওঠে'],
  [6, 'SOCIAL', 'Knows familiar people~চেনা মানুষদের চেনে'], [6, 'SOCIAL', 'Likes to look at self in a mirror~আয়নায় নিজেকে দেখতে পছন্দ করে'], [6, 'SOCIAL', 'Laughs~শব্দ করে হাসে'],
  [6, 'LANGUAGE', 'Takes turns making sounds with you~আপনার সাথে পালা করে শব্দ করে'], [6, 'LANGUAGE', 'Blows "raspberries" (sticks tongue out and blows)~জিভ বের করে ফুঁ দিয়ে শব্দ করে'],
  [6, 'THINKING', 'Puts things in mouth to explore them~জিনিস মুখে দিয়ে চিনতে চায়'], [6, 'THINKING', 'Reaches to grab a toy they want~পছন্দের খেলনা ধরতে হাত বাড়ায়'],
  [6, 'MOVEMENT', 'Rolls from tummy to back~উপুড় থেকে চিত হয়'], [6, 'MOVEMENT', 'Leans on hands to support self when sitting~বসার সময় হাতে ভর দিয়ে থাকে'], [6, 'MOVEMENT', 'Pushes up with straight arms when on tummy~উপুড় হয়ে সোজা হাতে ভর দেয়'],
  [9, 'SOCIAL', 'Is shy or clingy around strangers~অচেনা মানুষ দেখলে লজ্জা পায় বা আঁকড়ে ধরে'], [9, 'SOCIAL', 'Shows several facial expressions (happy, sad, angry, surprised)~খুশি, দুঃখ, রাগ, অবাক — নানা মুখভঙ্গি করে'], [9, 'SOCIAL', 'Reacts when you leave~আপনি চলে গেলে প্রতিক্রিয়া দেখায়'],
  [9, 'LANGUAGE', 'Makes sounds like "mamamama" and "bababa"~"মামামা", "বাবাবা" ধরনের শব্দ করে'], [9, 'LANGUAGE', 'Lifts arms up to be picked up~কোলে উঠতে হাত তোলে'],
  [9, 'THINKING', 'Looks for objects when dropped out of sight~চোখের আড়ালে পড়ে গেলে জিনিস খোঁজে'], [9, 'THINKING', 'Bangs two things together~দুটো জিনিস ঠুকে শব্দ করে'],
  [9, 'MOVEMENT', 'Gets to a sitting position by self~নিজে নিজে উঠে বসে'], [9, 'MOVEMENT', 'Moves things from one hand to the other~এক হাত থেকে অন্য হাতে জিনিস নেয়'], [9, 'MOVEMENT', 'Sits without support~সাহায্য ছাড়া বসে থাকে'],
  [12, 'SOCIAL', 'Plays games with you, like peek-a-boo~লুকোচুরি জাতীয় খেলা আপনার সাথে খেলে'], [12, 'LANGUAGE', 'Waves "bye-bye"~হাত নেড়ে "টাটা" দেয়'], [12, 'LANGUAGE', 'Calls a parent "mama", "baba" or another special name~বাবা-মাকে "মা", "বাবা" বা নিজের দেওয়া নামে ডাকে'],
  [12, 'LANGUAGE', 'Understands "no" (pauses briefly)~"না" বললে একটু থামে'], [12, 'THINKING', 'Puts something in a container, like a block in a cup~কাপে ব্লকের মতো জিনিস ভেতরে রাখে'], [12, 'THINKING', 'Looks for things they see you hide~আপনি লুকালে সেটা খোঁজে'],
  [12, 'MOVEMENT', 'Pulls up to stand~কিছু ধরে দাঁড়ায়'], [12, 'MOVEMENT', 'Walks holding on to furniture~আসবাব ধরে হাঁটে'], [12, 'MOVEMENT', 'Drinks from a cup without a lid, as you hold it~আপনি ধরে রাখলে ঢাকনা ছাড়া কাপে পান করে'], [12, 'MOVEMENT', 'Picks things up between thumb and pointer finger~বুড়ো আঙুল ও তর্জনী দিয়ে ছোট জিনিস তোলে'],
  [15, 'SOCIAL', 'Copies other children while playing~খেলার সময় অন্য শিশুদের নকল করে'], [15, 'SOCIAL', 'Shows you an object they like~পছন্দের জিনিস আপনাকে দেখায়'], [15, 'SOCIAL', 'Claps when excited~খুশি হলে হাততালি দেয়'],
  [15, 'LANGUAGE', 'Tries to say one or two words besides "mama" or "baba"~"মা", "বাবা" ছাড়াও এক-দুটো শব্দ বলার চেষ্টা করে'], [15, 'LANGUAGE', 'Points to ask for something or to get help~কিছু চাইতে বা সাহায্য নিতে আঙুল দিয়ে দেখায়'],
  [15, 'THINKING', 'Tries to use things the right way, like a phone, cup or book~ফোন, কাপ বা বই ঠিকভাবে ব্যবহার করার চেষ্টা করে'], [15, 'THINKING', 'Stacks at least two small objects~অন্তত দুটো ছোট জিনিস একটার ওপর আরেকটা রাখে'],
  [15, 'MOVEMENT', 'Takes a few steps on their own~নিজে নিজে কয়েক পা হাঁটে'], [15, 'MOVEMENT', 'Uses fingers to feed self some food~আঙুল দিয়ে নিজে কিছু খাবার খায়'], [15, 'LANGUAGE', 'Looks at a familiar object when you name it~চেনা জিনিসের নাম বললে সেদিকে তাকায়'],
  [18, 'SOCIAL', 'Moves away from you but looks to make sure you are close~আপনার থেকে সরে যায়, তবে আপনি কাছে আছেন কিনা দেখে নেয়'], [18, 'SOCIAL', 'Helps you dress them by pushing an arm through a sleeve~জামা পরানোর সময় হাতা দিয়ে হাত ঢোকায়'],
  [18, 'LANGUAGE', 'Tries to say three or more words besides "mama" or "baba"~"মা", "বাবা" ছাড়াও তিন বা বেশি শব্দ বলার চেষ্টা করে'], [18, 'LANGUAGE', 'Follows one-step directions without gestures, like "give it to me"~ইশারা ছাড়াই এক ধাপের কথা মানে, যেমন "আমাকে দাও"'],
  [18, 'THINKING', 'Copies you doing chores, like sweeping~ঝাড়ু দেওয়ার মতো ঘরের কাজ নকল করে'], [18, 'THINKING', 'Plays with toys in a simple way, like pushing a toy car~সহজভাবে খেলনা নিয়ে খেলে, যেমন গাড়ি ঠেলে'],
  [18, 'MOVEMENT', 'Walks without holding on~কিছু না ধরে হাঁটে'], [18, 'MOVEMENT', 'Scribbles~আঁকিবুঁকি করে'], [18, 'MOVEMENT', 'Drinks from a cup without a lid, may spill~ঢাকনা ছাড়া কাপে পান করে, একটু পড়তে পারে'], [18, 'MOVEMENT', 'Climbs on and off a couch or chair without help~সাহায্য ছাড়া সোফা বা চেয়ারে ওঠে-নামে'],
  [24, 'SOCIAL', 'Notices when others are hurt or upset~কেউ ব্যথা পেলে বা মন খারাপ হলে খেয়াল করে'], [24, 'SOCIAL', 'Looks at your face to see how to react in a new situation~নতুন পরিস্থিতিতে কী করবে বুঝতে আপনার মুখের দিকে তাকায়'],
  [24, 'LANGUAGE', 'Points to things in a book when you ask~জিজ্ঞেস করলে বইয়ের ছবিতে আঙুল দেয়'], [24, 'LANGUAGE', 'Says at least two words together, like "more milk"~অন্তত দুটো শব্দ একসাথে বলে, যেমন "আরো দুধ"'], [24, 'LANGUAGE', 'Points to at least two body parts when asked~জিজ্ঞেস করলে শরীরের অন্তত দুটো অঙ্গ দেখায়'],
  [24, 'THINKING', 'Holds something in one hand while using the other~এক হাতে কিছু ধরে অন্য হাতে কাজ করে'], [24, 'THINKING', 'Tries to use switches, knobs or buttons on a toy~খেলনার সুইচ বা বোতাম চাপার চেষ্টা করে'],
  [24, 'MOVEMENT', 'Kicks a ball~বলে লাথি দেয়'], [24, 'MOVEMENT', 'Runs~দৌড়ায়'], [24, 'MOVEMENT', 'Walks up a few stairs with or without help~সাহায্যে বা নিজে কয়েক ধাপ সিঁড়ি ওঠে'],
  [30, 'SOCIAL', 'Plays next to other children and sometimes with them~অন্য শিশুদের পাশে খেলে, মাঝে মাঝে একসাথে'], [30, 'SOCIAL', 'Shows you what they can do, saying "look at me"~"দেখো" বলে কী পারে দেখায়'],
  [30, 'LANGUAGE', 'Says about 50 words~প্রায় ৫০টি শব্দ বলে'], [30, 'LANGUAGE', 'Says two or more words together with an action word, like "doggie run"~কাজের শব্দসহ দুই বা বেশি শব্দ বলে, যেমন "বিড়াল দৌড়ায়"'], [30, 'LANGUAGE', 'Names things in a book when you point and ask~বইয়ের ছবি দেখিয়ে জিজ্ঞেস করলে নাম বলে'],
  [30, 'THINKING', 'Uses things to pretend, like feeding a doll~খেলনা দিয়ে ভান করে খেলে, যেমন পুতুলকে খাওয়ানো'], [30, 'THINKING', 'Follows two-step instructions, like "put the toy down and close the door"~দুই ধাপের কথা মানে, যেমন "খেলনা রাখো, দরজা বন্ধ করো"'],
  [30, 'MOVEMENT', 'Uses hands to twist things, like opening a lid~ঢাকনা খোলার মতো হাত ঘুরিয়ে কাজ করে'], [30, 'MOVEMENT', 'Jumps off the ground with both feet~দুই পা একসাথে লাফ দেয়'], [30, 'MOVEMENT', 'Takes some clothes off by self~নিজে কিছু জামা খুলতে পারে'],
  [36, 'SOCIAL', 'Calms down within 10 minutes after you leave them, like at a school drop-off~আপনি রেখে গেলে ১০ মিনিটের মধ্যে শান্ত হয়'], [36, 'SOCIAL', 'Notices other children and joins them to play~অন্য শিশুদের খেয়াল করে খেলায় যোগ দেয়'],
  [36, 'LANGUAGE', 'Talks with you in a conversation using at least two back-and-forth exchanges~অন্তত দুবার পালা করে আপনার সাথে কথা চালায়'], [36, 'LANGUAGE', 'Asks "who", "what", "where" or "why" questions~"কে", "কী", "কোথায়", "কেন" প্রশ্ন করে'], [36, 'LANGUAGE', 'Says first name when asked~জিজ্ঞেস করলে নিজের নাম বলে'],
  [36, 'THINKING', 'Draws a circle when you show how~দেখিয়ে দিলে গোল আঁকে'], [36, 'THINKING', 'Avoids touching hot things when you warn them~সাবধান করলে গরম জিনিস ছোঁয় না'],
  [36, 'MOVEMENT', 'Strings items together, like large beads~বড় পুঁতির মতো জিনিস সুতোয় গাঁথে'], [36, 'MOVEMENT', 'Puts on some clothes by self~নিজে কিছু জামা পরে'], [36, 'MOVEMENT', 'Uses a spoon or fork~চামচ ব্যবহার করে খায়'],
  [48, 'SOCIAL', 'Pretends to be something else during play (teacher, superhero)~খেলায় শিক্ষক বা অন্য কিছু সেজে অভিনয় করে'], [48, 'SOCIAL', 'Asks to go play with children if none are around~আশেপাশে কেউ না থাকলে বাচ্চাদের সাথে খেলতে চায়'], [48, 'SOCIAL', 'Comforts others who are hurt or sad~কেউ কষ্ট পেলে সান্ত্বনা দেয়'],
  [48, 'LANGUAGE', 'Says sentences with four or more words~চার বা বেশি শব্দের বাক্য বলে'], [48, 'LANGUAGE', 'Says some words from a song, story or nursery rhyme~গান, গল্প বা ছড়ার কিছু শব্দ বলে'], [48, 'LANGUAGE', 'Answers simple questions like "what is a coat for?"~"জামা কেন পরি?" ধরনের সহজ প্রশ্নের উত্তর দেয়'],
  [48, 'THINKING', 'Names a few colours~কয়েকটা রঙের নাম বলে'], [48, 'THINKING', 'Tells what comes next in a well-known story~চেনা গল্পে এরপর কী হবে বলে'],
  [48, 'MOVEMENT', 'Catches a large ball most of the time~বেশিরভাগ সময় বড় বল ধরতে পারে'], [48, 'MOVEMENT', 'Unbuttons some buttons~কিছু বোতাম খুলতে পারে'],
  [60, 'SOCIAL', 'Follows rules or takes turns when playing games~খেলায় নিয়ম মানে বা পালা অপেক্ষা করে'], [60, 'SOCIAL', 'Sings, dances or acts for you~আপনার জন্য গান গায়, নাচে বা অভিনয় করে'], [60, 'SOCIAL', 'Does simple chores at home, like matching socks~ঘরের ছোট কাজ করে, যেমন মোজা জোড়া মেলানো'],
  [60, 'LANGUAGE', 'Tells a story they heard or made up with at least two events~শোনা বা বানানো গল্প অন্তত দুটো ঘটনা দিয়ে বলে'], [60, 'LANGUAGE', 'Answers simple questions about a book or story after you read it~বই পড়ে শোনালে সে বিষয়ে সহজ প্রশ্নের উত্তর দেয়'], [60, 'LANGUAGE', 'Keeps a conversation going with more than three back-and-forth exchanges~তিনবারের বেশি পালা করে কথা চালায়'],
  [60, 'THINKING', 'Counts to 10~১০ পর্যন্ত গুনতে পারে'], [60, 'THINKING', 'Names some numbers between 1 and 5 when you point to them~দেখালে ১ থেকে ৫-এর কিছু সংখ্যা চেনে'], [60, 'THINKING', 'Pays attention for 5 to 10 minutes during activities~কোনো কাজে ৫-১০ মিনিট মনোযোগ রাখে'],
  [60, 'MOVEMENT', 'Buttons some buttons~কিছু বোতাম লাগাতে পারে'], [60, 'MOVEMENT', 'Hops on one foot~এক পায়ে লাফায়'],
];
export const milestones = M.map(([band, domain, s], i) => ({ id: `ms-${band}-${String(i + 1).padStart(3, '0')}`, band, domain, text: bi(s), sortOrder: i }));

const A: [number, string][] = [
  [2, 'Talk and sing to your baby during feeds and nappy changes.~খাওয়ানো ও কাপড় বদলানোর সময় কথা বলুন, গান গান।'], [2, 'Give tummy time a few minutes, several times a day, while awake.~জেগে থাকার সময় দিনে কয়েকবার কয়েক মিনিট উপুড় করে রাখুন।'], [2, 'Smile back and copy the sounds your baby makes.~বাচ্চার হাসি ও শব্দের উত্তরে হাসুন, শব্দ নকল করুন।'],
  [4, 'Hold a bright toy for your baby to reach and grab.~উজ্জ্বল খেলনা ধরুন, বাচ্চা হাত বাড়িয়ে ধরুক।'], [4, 'Read a picture book aloud, pointing at the pictures.~ছবির বই জোরে পড়ুন, ছবিতে আঙুল দিন।'], [4, 'Make a quiet sleep routine at the same time each night.~প্রতি রাতে একই সময়ে শান্ত ঘুমের অভ্যাস করুন।'],
  [6, 'Play peek-a-boo and name the people your baby sees.~লুকোচুরি খেলুন, বাচ্চা যাদের দেখে তাদের নাম বলুন।'], [6, 'Let your baby sit with support and reach for toys.~সাপোর্ট দিয়ে বসিয়ে খেলনার দিকে হাত বাড়াতে দিন।'], [6, 'Start soft home food as your doctor advises, with breastfeeding.~ডাক্তারের পরামর্শমতো বুকের দুধের পাশাপাশি নরম ঘরের খাবার শুরু করুন।'],
  [9, 'Hide a toy under a cloth and let your baby find it.~কাপড়ের নিচে খেলনা লুকান, বাচ্চা খুঁজে বের করুক।'], [9, 'Name things as you use them: "cup", "spoon", "water".~জিনিস ব্যবহারের সময় নাম বলুন: "কাপ", "চামচ", "পানি"।'], [9, 'Give safe space to crawl and pull up.~হামাগুড়ি ও ধরে দাঁড়ানোর নিরাপদ জায়গা দিন।'],
  [12, 'Wave and say "bye-bye"; play clapping games.~হাত নেড়ে "টাটা" বলুন; হাততালির খেলা খেলুন।'], [12, 'Give a cup to drink from and let them try.~কাপে পান করতে দিন, নিজে চেষ্টা করুক।'], [12, 'Stack two blocks together and cheer.~দুটো ব্লক একটার ওপর রাখুন, বাহবা দিন।'],
  [15, 'Ask your child to point at pictures you name.~ছবির নাম বলে আঙুল দিয়ে দেখাতে বলুন।'], [15, 'Play pushing a toy car back and forth.~খেলনা গাড়ি আগে-পিছে ঠেলার খেলা খেলুন।'], [15, 'Let them feed themselves small soft pieces.~ছোট নরম টুকরা নিজে খেতে দিন।'],
  [18, 'Give simple one-step jobs: "bring your shoes".~এক ধাপের ছোট কাজ দিন: "জুতা নিয়ে আসো"।'], [18, 'Draw together with a thick crayon.~মোটা রঙপেন্সিল দিয়ে একসাথে আঁকুন।'], [18, 'Read the same favourite book again and again.~প্রিয় বইটা বারবার পড়ে শোনান।'],
  [24, 'Describe what your child is doing in short sentences.~বাচ্চা যা করছে ছোট বাক্যে বলে দিন।'], [24, 'Kick a ball together in the yard or park.~উঠানে বা পার্কে একসাথে বলে লাথি দিন।'], [24, 'Name body parts in the bath.~গোসলের সময় শরীরের অঙ্গের নাম বলুন।'],
  [30, 'Play pretend: cooking, shop, doctor.~ভানের খেলা খেলুন: রান্না, দোকান, ডাক্তার।'], [30, 'Give two-step instructions and praise when done.~দুই ধাপের কাজ দিন, শেষ হলে প্রশংসা করুন।'], [30, 'Let them help take off and put on clothes.~জামা খোলা-পরায় সাহায্য করতে দিন।'],
  [36, 'Ask "what", "where" and "why" while reading.~পড়ার সময় "কী", "কোথায়", "কেন" জিজ্ঞেস করুন।'], [36, 'Practise drawing circles and lines.~গোল ও দাগ আঁকা অনুশীলন করুন।'], [36, 'Arrange short playtimes with other children.~অন্য শিশুদের সাথে অল্প সময় খেলার ব্যবস্থা করুন।'],
  [48, 'Tell stories together; let your child finish them.~একসাথে গল্প বলুন; শেষটা বাচ্চা বলুক।'], [48, 'Play catch with a big soft ball.~বড় নরম বল ছোড়াছুড়ি খেলুন।'], [48, 'Name colours of things around the house.~ঘরের জিনিসের রঙের নাম বলুন।'],
  [60, 'Count things together: steps, spoons, birds.~একসাথে গুনুন: সিঁড়ি, চামচ, পাখি।'], [60, 'Play simple board games with turns and rules.~পালা ও নিয়ম আছে এমন সহজ খেলা খেলুন।'], [60, 'Give a small daily chore, like setting spoons.~রোজ একটা ছোট কাজ দিন, যেমন চামচ সাজানো।'],
];
export const activityIdeas = A.map(([band, s], i) => ({ id: `act-${band}-${i + 1}`, band, text: bi(s), sortOrder: i }));
