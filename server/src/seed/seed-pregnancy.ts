/**
 * M50 (Master Part G): pregnancy content. Create-only, so a reviewer's edits in admin are never overwritten by a redeploy.
 * Written for this build from the public guidance named in `SRC`; every row waits for the medical (or faith) reviewer's
 * audit (reviewedAt empty), as Part F allows for health content published with sources.
 */
import { l } from '../common';

const SRC = {
  who: { name: 'WHO recommendations on antenatal care for a positive pregnancy experience (2016)', url: 'https://www.who.int/publications/i/item/9789241549912', checked: null },
  pnc: { name: 'WHO recommendations on maternal and newborn care for a positive postnatal experience (2022)', url: 'https://www.who.int/publications/i/item/9789240045989', checked: null },
  dghs: { name: 'DGHS Bangladesh, Maternal Health Standard Operating Procedures', url: 'https://dghs.gov.bd', checked: null },
  nhs: { name: 'NHS, Pregnancy week by week', url: 'https://www.nhs.uk/pregnancy/week-by-week/', checked: null },
  acog: { name: 'ACOG, Exercise during pregnancy; Nutrition during pregnancy', url: 'https://www.acog.org/womens-health', checked: null },
};

// week, size en, size bn, length cm, weight g, baby en, baby bn, mother en, mother bn
type W = [number, string, string, number | null, number | null, string, string, string, string];
const WEEKS: W[] = [
  [4, 'a mustard seed', 'সরিষার দানা', 0.1, null, 'The tiny ball of cells has settled in the womb and the placenta is starting to form.', 'ছোট্ট কোষগুচ্ছ জরায়ুতে বসে গেছে, গর্ভফুল তৈরি শুরু হয়েছে।', 'Your period is late. A home test can now show the pregnancy. Start folic acid if you have not.', 'মাসিক পিছিয়েছে। এখন ঘরে টেস্ট করলে গর্ভধারণ ধরা পড়ে। ফলিক অ্যাসিড শুরু না করে থাকলে শুরু করুন।'],
  [5, 'a sesame seed', 'তিলের দানা', 0.2, null, 'The heart and the tube that becomes the brain and spine are forming.', 'হৃদয় আর মস্তিষ্ক-মেরুদণ্ডের নালি তৈরি হচ্ছে।', 'You may feel tired, with tender breasts and more trips to the toilet.', 'ক্লান্তি, স্তনে ব্যথা আর বারবার প্রস্রাব হতে পারে।'],
  [6, 'a lentil', 'মসুর ডাল', 0.5, null, 'The heart has started to beat. Small buds show where arms and legs will grow.', 'হৃদস্পন্দন শুরু হয়েছে। হাত-পায়ের ছোট কুঁড়ি দেখা দিচ্ছে।', 'Nausea often starts now, at any time of day. Small, frequent meals help.', 'বমি ভাব এখন শুরু হয়, দিনের যেকোনো সময়। অল্প অল্প করে বারবার খেলে আরাম হয়।'],
  [7, 'a chickpea', 'ছোলা', 1, null, 'The brain is growing fast and the face is beginning to take shape.', 'মস্তিষ্ক দ্রুত বাড়ছে, মুখের গড়ন তৈরি হচ্ছে।', 'Smells may bother you. Keep dry biscuits or muri near the bed for the morning.', 'গন্ধে অস্বস্তি হতে পারে। সকালে খাওয়ার জন্য বিছানার পাশে শুকনো বিস্কুট বা মুড়ি রাখুন।'],
  [8, 'a bean seed', 'শিমের বিচি', 1.6, 1, 'Fingers and toes are forming and the baby has started to move, though you cannot feel it yet.', 'আঙুল তৈরি হচ্ছে, বাচ্চা নড়তে শুরু করেছে, যদিও আপনি এখনো টের পাবেন না।', 'Book your first check-up. Ask about blood tests, the first ultrasound and your tablets.', 'প্রথম চেকআপের সময় ঠিক করুন। রক্ত পরীক্ষা, প্রথম আল্ট্রাসাউন্ড আর ট্যাবলেট নিয়ে জিজ্ঞেস করুন।'],
  [9, 'a grape', 'আঙুর', 2.3, 2, 'All the main organs have begun to form. The tiny tail has gone.', 'প্রধান সব অঙ্গ তৈরি শুরু হয়েছে।', 'Mood can swing with the hormones. Rest when you can and tell your family how you feel.', 'হরমোনের কারণে মন ওঠানামা করতে পারে। সুযোগ পেলে বিশ্রাম নিন, পরিবারকে জানান।'],
  [10, 'a boroi', 'বরই', 3.1, 4, 'The baby can bend the elbows and knees. Nails are starting to grow.', 'বাচ্চা কনুই-হাঁটু ভাঁজ করতে পারে। নখ গজাচ্ছে।', 'Your clothes may feel tight at the waist. Drink plenty of water; constipation is common.', 'কোমরের কাছে কাপড় আঁটসাঁট লাগতে পারে। বেশি পানি খান; কোষ্ঠকাঠিন্য এ সময় সাধারণ।'],
  [11, 'a small lime', 'কাগজি লেবু', 4.1, 7, 'The head is about half the body. The baby is kicking and stretching.', 'মাথা শরীরের প্রায় অর্ধেক। বাচ্চা হাত-পা ছুড়ছে।', 'Nausea often begins to ease in the coming weeks.', 'সামনের সপ্তাহগুলোতে বমি ভাব সাধারণত কমতে থাকে।'],
  [12, 'an amra', 'আমড়া', 5.4, 14, 'The baby can open and close the hands. The first ultrasound can show it clearly.', 'বাচ্চা হাত খুলতে-বন্ধ করতে পারে। প্রথম আল্ট্রাসাউন্ডে পরিষ্কার দেখা যায়।', 'Time for the first antenatal contact if not done. The risk of miscarriage is now much lower.', 'প্রথম চেকআপ না হয়ে থাকলে এখনই সময়। গর্ভপাতের ঝুঁকি এখন অনেক কম।'],
  [13, 'a lemon', 'বড় লেবু', 7.4, 23, 'The baby has fingerprints. The first trimester ends this week.', 'বাচ্চার আঙুলের ছাপ তৈরি হয়েছে। প্রথম তিন মাস এ সপ্তাহে শেষ।', 'Energy usually returns. A good time to settle a daily walk.', 'শক্তি সাধারণত ফিরে আসে। প্রতিদিন হাঁটার অভ্যাস করার ভালো সময়।'],
  [14, 'a kamranga', 'কামরাঙা', 8.7, 43, 'The baby can frown and squint and may suck a thumb.', 'বাচ্চা ভ্রু কুঁচকাতে পারে, বুড়ো আঙুল চুষতেও পারে।', 'The second trimester begins. Appetite improves; choose protein and iron foods.', 'দ্বিতীয় তিন মাস শুরু। ক্ষুধা বাড়ে; আমিষ ও আয়রনসমৃদ্ধ খাবার বেছে নিন।'],
  [15, 'an apple', 'আপেল', 10.1, 70, 'The baby can sense light through closed eyelids and the bones are hardening.', 'বন্ধ চোখেও বাচ্চা আলো টের পায়, হাড় শক্ত হচ্ছে।', 'A small bump may show. Sleeping on your side is more comfortable.', 'পেট একটু বোঝা যেতে পারে। কাত হয়ে শোয়া আরামদায়ক।'],
  [16, 'a custard apple', 'আতা', 11.6, 100, 'The baby can hear sounds. Talk or recite softly; your voice is the one it knows.', 'বাচ্চা শব্দ শুনতে পায়। আস্তে কথা বলুন বা তিলাওয়াত করুন; আপনার কণ্ঠই সে চেনে।', 'Some women feel the first flutters now; for a first baby it is often later.', 'কেউ কেউ এখন প্রথম নড়াচড়া টের পান; প্রথম সন্তানে প্রায়ই আরও পরে হয়।'],
  [17, 'a pomegranate', 'ডালিম', 13, 140, 'Fat is starting to form under the skin. The cord is growing thicker and stronger.', 'চামড়ার নিচে চর্বি জমতে শুরু করেছে। নাড়ি মোটা ও মজবুত হচ্ছে।', 'Stand up slowly; you may feel dizzy when you rise quickly.', 'ধীরে উঠুন; হঠাৎ উঠলে মাথা ঘুরতে পারে।'],
  [18, 'a bel', 'বেল', 14.2, 190, 'The baby yawns and hiccups. The ears are in place.', 'বাচ্চা হাই তোলে, হেঁচকি দেয়। কান জায়গামতো এসেছে।', 'Back ache may start. Sit with support and avoid lifting heavy things.', 'কোমর ব্যথা শুরু হতে পারে। হেলান দিয়ে বসুন, ভারী জিনিস তুলবেন না।'],
  [19, 'a mango', 'আম', 15.3, 240, 'A creamy coating protects the skin. The senses are developing.', 'চামড়ার ওপর একটি সাদা আবরণ তৈরি হয়েছে। ইন্দ্রিয়গুলো বিকশিত হচ্ছে।', 'Leg cramps can come at night. Stretch the calves and keep up calcium foods.', 'রাতে পায়ে টান ধরতে পারে। পায়ের পেশি টানুন, ক্যালসিয়ামসমৃদ্ধ খাবার খান।'],
  [20, 'a banana', 'কলা', 25.6, 300, 'Halfway. The anomaly scan around now checks how the baby is growing.', 'অর্ধেক পথ পার। এ সময়ের অ্যানোমালি স্ক্যানে বাচ্চার বৃদ্ধি দেখা হয়।', 'The second antenatal contact is due. You will likely feel movements now.', 'দ্বিতীয় চেকআপের সময়। এখন সম্ভবত নড়াচড়া টের পাবেন।'],
  [21, 'a carrot', 'গাজর', 26.7, 360, 'The baby swallows fluid and has taste buds.', 'বাচ্চা পানি গেলে, স্বাদের কুঁড়ি তৈরি হয়েছে।', 'Heartburn is common. Eat smaller meals and do not lie down right after eating.', 'বুক জ্বালা সাধারণ। অল্প করে খান, খাওয়ার পরপরই শোবেন না।'],
  [22, 'a small papaya', 'ছোট পেঁপে', 27.8, 430, 'Eyebrows and lips are clear. The baby sleeps and wakes in a pattern.', 'ভ্রু ও ঠোঁট স্পষ্ট। বাচ্চা নিয়ম করে ঘুমায় ও জাগে।', 'Feet may swell a little by evening. Raise them when you sit.', 'সন্ধ্যায় পা একটু ফুলতে পারে। বসার সময় পা উঁচুতে রাখুন।'],
  [23, 'a large mango', 'বড় আম', 28.9, 500, 'The baby hears your heartbeat and loud sounds from outside.', 'বাচ্চা আপনার হৃদস্পন্দন আর বাইরের জোরে শব্দ শুনতে পায়।', 'Keep taking iron and calcium at the times your doctor gave, not together.', 'ডাক্তারের দেওয়া সময়ে আয়রন ও ক্যালসিয়াম খান, একসাথে নয়।'],
  [24, 'a corn cob', 'ভুট্টা', 30, 600, 'The lungs are forming their branches. The face is almost complete.', 'ফুসফুসের শাখা তৈরি হচ্ছে। মুখ প্রায় সম্পূর্ণ।', 'Ask about the sugar test (OGTT) that is done between weeks 24 and 28.', '২৪-২৮ সপ্তাহে যে সুগার পরীক্ষা (OGTT) হয় তা নিয়ে জিজ্ঞেস করুন।'],
  [25, 'a large brinjal', 'বড় বেগুন', 34.6, 660, 'The baby responds to your voice and to touch on the belly.', 'বাচ্চা আপনার কণ্ঠ আর পেটে হাতের স্পর্শে সাড়া দেয়।', 'Sleep may be broken. A pillow between the knees helps.', 'ঘুম ভাঙতে পারে। দুই হাঁটুর মাঝে বালিশ রাখলে আরাম হয়।'],
  [26, 'a large cucumber', 'বড় শসা', 35.6, 760, 'The eyes begin to open. The baby practises breathing movements.', 'চোখ খুলতে শুরু করেছে। বাচ্চা শ্বাস নেওয়ার অনুশীলন করছে।', 'The third antenatal contact is due: sugar test, haemoglobin and blood pressure.', 'তৃতীয় চেকআপের সময়: সুগার পরীক্ষা, হিমোগ্লোবিন ও ব্লাড প্রেসার।'],
  [27, 'a cauliflower', 'ফুলকপি', 36.6, 875, 'The brain is very active. The second trimester ends.', 'মস্তিষ্ক খুব সক্রিয়। দ্বিতীয় তিন মাস শেষ।', 'Start thinking about where the baby will be born and who will go with you.', 'বাচ্চা কোথায় হবে আর কে সাথে যাবেন তা ভাবতে শুরু করুন।'],
  [28, 'a coconut', 'নারকেল', 37.6, 1000, 'The baby blinks and has regular times of movement.', 'বাচ্চা চোখের পাতা ফেলে, নির্দিষ্ট সময়ে নড়াচড়া করে।', 'Third trimester. From now, count the baby\'s movements every day.', 'শেষ তিন মাস শুরু। এখন থেকে প্রতিদিন বাচ্চার নড়াচড়া গুনুন।'],
  [29, 'a small pumpkin', 'ছোট মিষ্টি কুমড়া', 38.6, 1150, 'Muscles and lungs keep maturing. The head grows to fit the brain.', 'পেশি ও ফুসফুস পরিণত হচ্ছে। মস্তিষ্কের সাথে মাথা বড় হচ্ছে।', 'You may be short of breath. Slow down and rest often.', 'শ্বাস নিতে কষ্ট লাগতে পারে। ধীরে চলুন, বারবার বিশ্রাম নিন।'],
  [30, 'a cabbage', 'বাঁধাকপি', 39.9, 1320, 'The baby can tell light from dark and is gaining weight fast.', 'বাচ্চা আলো-অন্ধকার বোঝে, দ্রুত ওজন বাড়ছে।', 'The fourth antenatal contact is due. Talk about the birth plan.', 'চতুর্থ চেকআপের সময়। প্রসবের পরিকল্পনা নিয়ে কথা বলুন।'],
  [31, 'a green coconut', 'ডাব', 41.1, 1500, 'The baby turns the head and the movements feel stronger.', 'বাচ্চা মাথা ঘোরায়, নড়াচড়া জোরালো লাগে।', 'Practice tightenings may come and go. They are irregular and ease with rest.', 'মাঝে মাঝে পেট শক্ত হতে পারে। এগুলো অনিয়মিত, বিশ্রামে কমে যায়।'],
  [32, 'a large ripe papaya', 'বড় পাকা পেঁপে', 42.4, 1700, 'Most babies turn head down in the coming weeks.', 'সামনের সপ্তাহগুলোতে বেশিরভাগ বাচ্চা মাথা নিচে নেয়।', 'Start the delivery plan: facility, cost, transport and a blood donor.', 'প্রসবের পরিকল্পনা শুরু করুন: হাসপাতাল, খরচ, যানবাহন ও রক্তদাতা।'],
  [33, 'a pineapple', 'আনারস', 43.7, 1920, 'The bones are hardening; the skull stays soft for birth.', 'হাড় শক্ত হচ্ছে; জন্মের জন্য মাথার খুলি নরম থাকে।', 'Rest on your left side. Tell your doctor about any swelling of the face or hands.', 'বাম কাতে বিশ্রাম নিন। মুখ বা হাত ফুললে ডাক্তারকে জানান।'],
  [34, 'a bangi', 'বাঙ্গি', 45, 2150, 'The lungs are nearly ready. The baby\'s own pattern of sleep is settled.', 'ফুসফুস প্রায় তৈরি। বাচ্চার ঘুমের নিয়ম ঠিক হয়ে গেছে।', 'The fifth antenatal contact is due. Go over the danger signs with your family.', 'পঞ্চম চেকআপের সময়। পরিবারের সাথে বিপদ চিহ্নগুলো মিলিয়ে নিন।'],
  [35, 'a medium lau', 'মাঝারি লাউ', 46.2, 2380, 'There is less room now, so movements feel like rolls, but they should be just as frequent.', 'জায়গা কম, তাই নড়াচড়া গড়ানোর মতো লাগে, তবে আগের মতোই ঘন ঘন হওয়া উচিত।', 'Put your reports and ID in one place.', 'রিপোর্ট ও পরিচয়পত্র এক জায়গায় রাখুন।'],
  [36, 'a large papaya', 'বড় পেঁপে', 47.4, 2620, 'The baby is dropping lower into the pelvis.', 'বাচ্চা তলপেটের দিকে নেমে আসছে।', 'The sixth antenatal contact is due. Pack the hospital bag this week.', 'ষষ্ঠ চেকআপের সময়। এ সপ্তাহে হাসপাতালের ব্যাগ গুছিয়ে ফেলুন।'],
  [37, 'a chalkumra', 'চালকুমড়া', 48.6, 2860, 'The baby is early term and practising breathing, sucking and swallowing.', 'বাচ্চা প্রায় পূর্ণ মেয়াদে; শ্বাস, চোষা আর গেলার অনুশীলন করছে।', 'Labour can start any time now. Keep your phone charged and the numbers saved.', 'এখন যেকোনো সময় প্রসব শুরু হতে পারে। ফোনে চার্জ রাখুন, নম্বরগুলো সেভ রাখুন।'],
  [38, 'a pumpkin', 'মিষ্টি কুমড়া', 49.8, 3080, 'The organs are ready for life outside.', 'অঙ্গগুলো বাইরের জীবনের জন্য তৈরি।', 'The seventh antenatal contact is due. Know when to go to the hospital.', 'সপ্তম চেকআপের সময়। কখন হাসপাতালে যাবেন তা জেনে নিন।'],
  [39, 'a small watermelon', 'ছোট তরমুজ', 50.7, 3290, 'Full term. The baby keeps putting on fat to stay warm after birth.', 'পূর্ণ মেয়াদ। জন্মের পর গরম থাকার জন্য বাচ্চার চর্বি জমছে।', 'Rest, eat well and keep counting movements every day.', 'বিশ্রাম নিন, ভালো খান, প্রতিদিন নড়াচড়া গুনতে থাকুন।'],
  [40, 'a watermelon', 'তরমুজ', 51.2, 3460, 'The due week. Only a few babies come on the exact date.', 'প্রসবের সপ্তাহ। খুব কম বাচ্চাই ঠিক তারিখে আসে।', 'The eighth antenatal contact is due. Ask what happens if labour does not start.', 'অষ্টম চেকআপের সময়। প্রসব শুরু না হলে কী হবে জিজ্ঞেস করুন।'],
  [41, 'a small jackfruit', 'ছোট কাঁঠাল', 51.7, 3600, 'The baby is ready. Your doctor will watch more closely now.', 'বাচ্চা তৈরি। ডাক্তার এখন আরও কাছ থেকে নজর রাখবেন।', 'Past the due date: see your doctor this week and keep counting movements.', 'তারিখ পার হয়েছে: এ সপ্তাহেই ডাক্তার দেখান, নড়াচড়া গুনতে থাকুন।'],
  [42, 'a small jackfruit', 'ছোট কাঁঠাল', 51.7, 3700, 'The baby is ready to be born.', 'বাচ্চা জন্মের জন্য তৈরি।', 'Do not wait at home. Follow your doctor\'s plan for starting labour.', 'বাড়িতে অপেক্ষা করবেন না। প্রসব শুরু করানোর বিষয়ে ডাক্তারের পরিকল্পনা মেনে চলুন।'],
];

// id, kind, trimester, tag, title en, title bn, body en, body bn, religion?
type C = [string, string, number | null, string | null, string, string, string, string, string?];
const GO = ['Go to the hospital now. Call 999 if you cannot get there.', 'এখনই হাসপাতালে যান। যেতে না পারলে ৯৯৯-এ ফোন করুন।'];
const CONTENT: C[] = [
  // G.4 danger signs: always one tap away
  ['d-bleeding', 'DANGER', null, 'DANGER', 'Bleeding from the vagina', 'যোনিপথে রক্তপাত', GO[0], GO[1]],
  ['d-fits', 'DANGER', null, 'DANGER', 'Fits or fainting', 'খিঁচুনি বা অজ্ঞান হওয়া', GO[0], GO[1]],
  ['d-headache', 'DANGER', null, 'DANGER', 'Severe headache with blurred vision', 'তীব্র মাথাব্যথা ও চোখে ঝাপসা দেখা', GO[0], GO[1]],
  ['d-fever', 'DANGER', null, 'DANGER', 'High fever', 'বেশি জ্বর', GO[0], GO[1]],
  ['d-pain', 'DANGER', null, 'DANGER', 'Severe belly pain', 'পেটে তীব্র ব্যথা', GO[0], GO[1]],
  ['d-water', 'DANGER', null, 'DANGER', 'Water breaking', 'পানি ভেঙে যাওয়া', GO[0], GO[1]],
  ['d-swelling', 'DANGER', null, 'DANGER', 'Swelling of the face and hands', 'মুখ ও হাত ফুলে যাওয়া', GO[0], GO[1]],
  ['d-movement', 'DANGER', null, 'DANGER', 'Baby moving less than usual', 'বাচ্চার নড়াচড়া কমে যাওয়া', GO[0], GO[1]],
  // G.7 after birth: mother and newborn
  ['m-bleeding', 'MOTHER_DANGER', null, 'DANGER', 'Heavy bleeding (a pad soaked in an hour) or large clots', 'অতিরিক্ত রক্তপাত (এক ঘণ্টায় প্যাড ভিজে যাওয়া) বা বড় চাকা', GO[0], GO[1]],
  ['m-fever', 'MOTHER_DANGER', null, 'DANGER', 'Fever, or bad-smelling discharge', 'জ্বর, বা দুর্গন্ধযুক্ত স্রাব', GO[0], GO[1]],
  ['m-wound', 'MOTHER_DANGER', null, 'DANGER', 'Wound red, swollen, opening or leaking pus', 'সেলাইয়ের জায়গা লাল, ফোলা, খুলে যাওয়া বা পুঁজ পড়া', GO[0], GO[1]],
  ['m-headache', 'MOTHER_DANGER', null, 'DANGER', 'Severe headache, blurred vision or fits', 'তীব্র মাথাব্যথা, ঝাপসা দেখা বা খিঁচুনি', GO[0], GO[1]],
  ['m-breath', 'MOTHER_DANGER', null, 'DANGER', 'Chest pain, hard to breathe, or one leg swollen and painful', 'বুকে ব্যথা, শ্বাসকষ্ট, বা এক পা ফুলে ব্যথা', GO[0], GO[1]],
  ['m-mood', 'MOTHER_DANGER', null, 'DANGER', 'Thoughts of harming yourself or the baby', 'নিজের বা বাচ্চার ক্ষতি করার চিন্তা', 'You are not alone and this can be treated. Tell someone you trust now and see a doctor today.', 'আপনি একা নন, এর চিকিৎসা আছে। এখনই বিশ্বস্ত কাউকে বলুন এবং আজই ডাক্তার দেখান।'],
  ['n-feed', 'NEWBORN_DANGER', null, 'DANGER', 'Not feeding, or feeding much less', 'দুধ খাচ্ছে না, বা অনেক কম খাচ্ছে', GO[0], GO[1]],
  ['n-fever', 'NEWBORN_DANGER', null, 'DANGER', 'Fever, or body cold to touch', 'জ্বর, বা শরীর ঠান্ডা', GO[0], GO[1]],
  ['n-breath', 'NEWBORN_DANGER', null, 'DANGER', 'Fast breathing or the chest pulling in', 'দ্রুত শ্বাস বা বুক ভেতরে ঢুকে যাওয়া', GO[0], GO[1]],
  ['n-fits', 'NEWBORN_DANGER', null, 'DANGER', 'Fits, or very sleepy and hard to wake', 'খিঁচুনি, বা খুব ঝিমানো ও জাগানো কঠিন', GO[0], GO[1]],
  ['n-yellow', 'NEWBORN_DANGER', null, 'DANGER', 'Yellow palms and soles, or yellow skin in the first day', 'হাত-পায়ের তালু হলুদ, বা প্রথম দিনেই শরীর হলুদ', GO[0], GO[1]],
  ['n-cord', 'NEWBORN_DANGER', null, 'DANGER', 'Cord red, swollen or with pus', 'নাভি লাল, ফোলা বা পুঁজ', GO[0], GO[1]],
  // G.3 symptoms: quick chips by trimester
  ['s-nausea', 'SYMPTOM', 1, null, 'Nausea', 'বমি ভাব', 'Eat small amounts often. Dry food in the morning, ginger or lemon water. See a doctor if you cannot keep water down for a day.', 'অল্প অল্প করে বারবার খান। সকালে শুকনো খাবার, আদা বা লেবু পানি। এক দিন পানিও না রাখতে পারলে ডাক্তার দেখান।'],
  ['s-tired', 'SYMPTOM', 1, null, 'Tiredness', 'ক্লান্তি', 'Rest in the day, sleep early. Iron foods help: fish, meat, eggs, dal, leafy greens.', 'দিনে বিশ্রাম নিন, তাড়াতাড়ি ঘুমান। আয়রনসমৃদ্ধ খাবার: মাছ, মাংস, ডিম, ডাল, শাক।'],
  ['s-heartburn', 'SYMPTOM', 2, null, 'Heartburn', 'বুক জ্বালা', 'Smaller meals, less oil and spice, stay upright for an hour after eating, raise your head when you sleep.', 'অল্প করে খান, তেল-মসলা কম, খাওয়ার পর এক ঘণ্টা সোজা থাকুন, শোয়ার সময় মাথা উঁচু রাখুন।'],
  ['s-back', 'SYMPTOM', 2, null, 'Back pain', 'কোমর ব্যথা', 'Sit with support, bend the knees to pick things up, flat shoes, gentle stretches. Tell your doctor if it comes in waves.', 'হেলান দিয়ে বসুন, হাঁটু ভেঙে জিনিস তুলুন, সমান জুতা, হালকা স্ট্রেচ। ঢেউয়ের মতো এলে ডাক্তারকে জানান।'],
  ['s-constipation', 'SYMPTOM', null, null, 'Constipation', 'কোষ্ঠকাঠিন্য', 'More water, vegetables, fruit and a daily walk. Do not take a laxative without asking your doctor.', 'বেশি পানি, সবজি, ফল আর প্রতিদিন হাঁটা। ডাক্তারকে না জিজ্ঞেস করে জোলাপ খাবেন না।'],
  ['s-swelling', 'SYMPTOM', 3, null, 'Swollen feet', 'পা ফোলা', 'Raise your feet, rest on the left side, drink water. Swelling of the face or hands is a danger sign.', 'পা উঁচুতে রাখুন, বাম কাতে শুন, পানি খান। মুখ বা হাত ফোলা বিপদ চিহ্ন।'],
  ['s-sleep', 'SYMPTOM', 3, null, 'Poor sleep', 'ঘুম কম', 'Sleep on your side with a pillow between the knees. Less tea and screen in the evening.', 'হাঁটুর মাঝে বালিশ দিয়ে কাত হয়ে শুন। সন্ধ্যায় চা ও স্ক্রিন কমান।'],
  ['s-mood', 'SYMPTOM', null, null, 'Low or worried mood', 'মন খারাপ বা দুশ্চিন্তা', 'Many women feel this. Talk to someone close, rest and walk. If it lasts two weeks, tell your doctor.', 'অনেকেরই এমন হয়। কাছের কাউকে বলুন, বিশ্রাম নিন, হাঁটুন। দুই সপ্তাহ থাকলে ডাক্তারকে জানান।'],
  ['s-cramps', 'SYMPTOM', 2, null, 'Leg cramps', 'পায়ে টান', 'Stretch the calf, walk a little, drink water. Milk, small fish and greens give calcium.', 'পায়ের পেশি টানুন, একটু হাঁটুন, পানি খান। দুধ, ছোট মাছ ও শাকে ক্যালসিয়াম আছে।'],
  ['s-bleeding', 'SYMPTOM', null, 'DANGER', 'Bleeding', 'রক্তপাত', GO[0], GO[1]],
  ['s-vision', 'SYMPTOM', null, 'DANGER', 'Severe headache or blurred vision', 'তীব্র মাথাব্যথা বা ঝাপসা দেখা', GO[0], GO[1]],
  ['s-less', 'SYMPTOM', 3, 'DANGER', 'Baby moving less', 'বাচ্চা কম নড়ছে', GO[0], GO[1]],
  // G.5 food: the pregnancy "can I eat this?" check
  ['f-fish', 'FOOD', null, 'ALLOWED', 'Fish, meat and eggs, cooked well', 'ভালোভাবে রান্না করা মাছ, মাংস ও ডিম', 'Good protein and iron. Cook until no part is raw or runny.', 'ভালো আমিষ ও আয়রন। কোনো অংশ কাঁচা বা আধাসেদ্ধ যেন না থাকে।'],
  ['f-smallfish', 'FOOD', null, 'ALLOWED', 'Small fish (mola, kachki) with bones', 'কাঁটাসহ ছোট মাছ (মলা, কাচকি)', 'Rich in calcium and vitamin A.', 'ক্যালসিয়াম ও ভিটামিন এ সমৃদ্ধ।'],
  ['f-greens', 'FOOD', null, 'ALLOWED', 'Leafy greens, dal and seasonal fruit', 'শাক, ডাল ও মৌসুমি ফল', 'Iron, folate and fibre. Wash vegetables and fruit well.', 'আয়রন, ফোলেট ও আঁশ। সবজি-ফল ভালো করে ধুয়ে নিন।'],
  ['f-milk', 'FOOD', null, 'ALLOWED', 'Boiled milk and yoghurt', 'ফোটানো দুধ ও দই', 'Calcium and protein. Milk must be boiled or pasteurised.', 'ক্যালসিয়াম ও আমিষ। দুধ ফোটানো বা পাস্তুরিত হতে হবে।'],
  ['f-papaya-ripe', 'FOOD', null, 'ALLOWED', 'Ripe papaya', 'পাকা পেঁপে', 'Ripe papaya is safe and helps with constipation. The worry is about raw or half-ripe papaya.', 'পাকা পেঁপে নিরাপদ, কোষ্ঠকাঠিন্যে উপকারী। দুশ্চিন্তা কাঁচা বা আধাপাকা পেঁপে নিয়ে।'],
  ['f-pineapple', 'FOOD', null, 'ALLOWED', 'Pineapple', 'আনারস', 'A normal serving of ripe pineapple is safe. The belief that it causes miscarriage is not supported by evidence.', 'সাধারণ পরিমাণে পাকা আনারস নিরাপদ। এতে গর্ভপাত হয়, এ ধারণার পক্ষে প্রমাণ নেই।'],
  ['f-tea', 'FOOD', null, 'LIMIT', 'Tea and coffee', 'চা ও কফি', 'Keep caffeine under about 200 mg a day: two cups of tea or one of coffee. Not with iron tablets or meals.', 'দিনে ক্যাফেইন প্রায় ২০০ মিগ্রার নিচে রাখুন: দুই কাপ চা বা এক কাপ কফি। আয়রন ট্যাবলেট বা খাবারের সাথে নয়।'],
  ['f-sweets', 'FOOD', null, 'LIMIT', 'Sweets and sugary drinks', 'মিষ্টি ও চিনিযুক্ত পানীয়', 'A little, not daily. With pregnancy diabetes follow your diet chart.', 'অল্প, প্রতিদিন নয়। গর্ভকালীন ডায়াবেটিস থাকলে ডায়েট চার্ট মানুন।'],
  ['f-salt', 'FOOD', null, 'LIMIT', 'Very salty food, pickles and chanachur', 'বেশি লবণ, আচার ও চানাচুর', 'Small amounts. With high blood pressure, less.', 'অল্প পরিমাণে। ব্লাড প্রেসার বেশি থাকলে আরও কম।'],
  ['f-liver', 'FOOD', null, 'LIMIT', 'Liver', 'কলিজা', 'Rich in iron but very high in vitamin A: a small portion once a week at most.', 'আয়রন বেশি, তবে ভিটামিন এ খুব বেশি: সপ্তাহে একবার অল্প পরিমাণের বেশি নয়।'],
  ['f-papaya-raw', 'FOOD', null, 'AVOID', 'Raw or half-ripe papaya', 'কাঁচা বা আধাপাকা পেঁপে', 'Its latex may trigger contractions. Avoid it in pregnancy.', 'এর কষ জরায়ু সংকোচন ঘটাতে পারে। গর্ভাবস্থায় এড়িয়ে চলুন।'],
  ['f-raw', 'FOOD', null, 'AVOID', 'Raw or undercooked fish, meat and eggs', 'কাঁচা বা আধাসেদ্ধ মাছ, মাংস ও ডিম', 'Risk of infection that can harm the baby.', 'সংক্রমণের ঝুঁকি, যা বাচ্চার ক্ষতি করতে পারে।'],
  ['f-rawmilk', 'FOOD', null, 'AVOID', 'Unboiled milk', 'না ফোটানো দুধ', 'May carry germs. Always boil.', 'জীবাণু থাকতে পারে। সবসময় ফুটিয়ে নিন।'],
  ['f-street', 'FOOD', null, 'AVOID', 'Street food with open water (fuchka, cut fruit, sherbet)', 'খোলা পানির রাস্তার খাবার (ফুচকা, কাটা ফল, শরবত)', 'Risk of typhoid, hepatitis and diarrhoea.', 'টাইফয়েড, হেপাটাইটিস ও ডায়রিয়ার ঝুঁকি।'],
  ['f-smoke', 'FOOD', null, 'AVOID', 'Tobacco, jorda, gul and alcohol', 'তামাক, জর্দা, গুল ও মদ', 'They harm the baby\'s growth. None is safe in pregnancy.', 'এগুলো বাচ্চার বৃদ্ধির ক্ষতি করে। গর্ভাবস্থায় কোনোটিই নিরাপদ নয়।'],
  // G.5 exercise
  ['e-walk', 'EXERCISE', null, null, 'Walking', 'হাঁটা', '20 to 30 minutes most days at a pace where you can still talk.', 'বেশিরভাগ দিন ২০-৩০ মিনিট, এমন গতিতে যাতে কথা বলা যায়।'],
  ['e-pelvic', 'EXERCISE', null, null, 'Pelvic floor squeezes', 'পেলভিক ফ্লোর ব্যায়াম', 'Squeeze as if stopping urine, hold 5 seconds, release. 10 times, three times a day.', 'প্রস্রাব আটকানোর মতো চেপে ৫ সেকেন্ড ধরে ছাড়ুন। ১০ বার, দিনে তিনবার।'],
  ['e-breath', 'EXERCISE', null, null, 'Slow breathing', 'ধীর শ্বাস', 'Breathe in for 4, out for 6, for five minutes. Useful in labour too.', '৪ গুনে শ্বাস নিন, ৬ গুনে ছাড়ুন, পাঁচ মিনিট। প্রসবের সময়ও কাজে লাগে।'],
  ['e-stretch', 'EXERCISE', null, null, 'Gentle stretches', 'হালকা স্ট্রেচ', 'Neck, shoulders, calves and hips, slowly, without bouncing.', 'ঘাড়, কাঁধ, পায়ের পেশি ও কোমর, ধীরে, ঝাঁকুনি ছাড়া।'],
  ['e-cat', 'EXERCISE', 2, null, 'Cat-cow on hands and knees', 'হাত-হাঁটুতে ভর দিয়ে পিঠ ওঠানো-নামানো', 'Eases back ache. Move with the breath, 8 to 10 times.', 'কোমর ব্যথা কমায়। শ্বাসের সাথে ৮-১০ বার।'],
  ['e-noflat', 'EXERCISE', 2, 'AVOID', 'Lying flat on your back', 'চিত হয়ে শোয়া', 'After mid-pregnancy do not exercise or rest flat on the back; use your side.', 'গর্ভের মাঝামাঝির পর চিত হয়ে ব্যায়াম বা বিশ্রাম নয়; কাত হয়ে থাকুন।'],
  ['e-nocontact', 'EXERCISE', null, 'AVOID', 'Contact sports, jumping and heavy lifting', 'ধাক্কাধাক্কির খেলা, লাফানো ও ভারী তোলা', 'Risk of a fall or a blow to the belly.', 'পড়ে যাওয়া বা পেটে আঘাতের ঝুঁকি।'],
  ['e-stop', 'EXERCISE', null, 'DANGER', 'Stop and call your doctor', 'থামুন ও ডাক্তারকে জানান', 'Stop at once for bleeding, pain, dizziness, chest pain, leaking fluid or fewer baby movements.', 'রক্তপাত, ব্যথা, মাথা ঘোরা, বুকে ব্যথা, পানি ভাঙা বা বাচ্চার নড়াচড়া কমলে সাথে সাথে থামুন।'],
  // Hospital bag (labour mode)
  ['b-reports', 'BAG', null, null, 'Reports, prescriptions, ID and blood group card', 'রিপোর্ট, প্রেসক্রিপশন, পরিচয়পত্র ও রক্তের গ্রুপ কার্ড', '', ''],
  ['b-money', 'BAG', null, null, 'Money and a charged phone with charger', 'টাকা, চার্জ দেওয়া ফোন ও চার্জার', '', ''],
  ['b-clothes', 'BAG', null, null, 'Loose clothes for you (front opening), shawl', 'আপনার ঢিলেঢালা কাপড় (সামনে খোলা), চাদর', '', ''],
  ['b-pads', 'BAG', null, null, 'Maternity pads and underwear', 'ম্যাটারনিটি প্যাড ও অন্তর্বাস', '', ''],
  ['b-baby', 'BAG', null, null, 'Baby clothes, cap, socks and soft cotton wraps', 'বাচ্চার জামা, টুপি, মোজা ও নরম সুতির কাঁথা', '', ''],
  ['b-nappy', 'BAG', null, null, 'Nappies and a clean towel', 'ন্যাপি ও পরিষ্কার তোয়ালে', '', ''],
  ['b-soap', 'BAG', null, null, 'Soap, toothbrush, comb, tissues', 'সাবান, টুথব্রাশ, চিরুনি, টিস্যু', '', ''],
  ['b-food', 'BAG', null, null, 'Water, dry food and dates', 'পানি, শুকনো খাবার ও খেজুর', '', ''],
  // After birth
  ['p-normal-1', 'POSTPARTUM', null, 'NORMAL', 'Recovery after a normal birth', 'স্বাভাবিক প্রসবের পর সেরে ওঠা', 'Walk a little from the first day. Start pelvic floor squeezes when comfortable. Keep stitches clean and dry. Other exercise after the six-week check.', 'প্রথম দিন থেকেই একটু হাঁটুন। আরাম লাগলে পেলভিক ফ্লোর ব্যায়াম শুরু করুন। সেলাই পরিষ্কার ও শুকনো রাখুন। অন্য ব্যায়াম ছয় সপ্তাহের চেকআপের পর।'],
  ['p-caesar-1', 'POSTPARTUM', null, 'CAESAREAN', 'Recovery after a caesarean', 'সিজারের পর সেরে ওঠা', 'Walk gently every day. Hold a pillow on the wound when you cough. Lift nothing heavier than the baby for six weeks. Exercise only after your doctor agrees.', 'প্রতিদিন আস্তে হাঁটুন। কাশির সময় সেলাইয়ের ওপর বালিশ চেপে ধরুন। ছয় সপ্তাহ বাচ্চার চেয়ে ভারী কিছু তুলবেন না। ডাক্তার বললে তবেই ব্যায়াম।'],
  ['p-feed', 'POSTPARTUM', null, null, 'Breastfeeding', 'বুকের দুধ খাওয়ানো', 'Start within the first hour. Only breast milk for six months, on demand, 8 to 12 times a day. The first yellow milk protects the baby. Ask for help if it hurts.', 'প্রথম ঘণ্টার মধ্যে শুরু করুন। ছয় মাস শুধু বুকের দুধ, চাহিদামতো, দিনে ৮-১২ বার। প্রথম হলুদ শালদুধ বাচ্চাকে রক্ষা করে। ব্যথা হলে সাহায্য চান।'],
  ['p-rest', 'POSTPARTUM', null, null, 'Rest with family help', 'পরিবারের সাহায্যে বিশ্রাম', 'Sleep when the baby sleeps. Let the family cook, wash and hold the baby between feeds. Eat one extra meal and drink water at every feed.', 'বাচ্চা ঘুমালে আপনিও ঘুমান। রান্না, ধোয়া আর দুধ খাওয়ানোর মাঝে বাচ্চা ধরার কাজ পরিবারকে দিন। একবেলা বেশি খান, প্রতিবার দুধ খাওয়ানোর সময় পানি খান।'],
  ['sp-info', 'SPACING', null, null, 'Spacing the next pregnancy', 'পরের সন্তানের বিরতি', 'Waiting at least two years before the next pregnancy is safer for mother and baby. Talk to a health worker about the method that suits you; some can start soon after birth.', 'পরের গর্ভধারণের আগে অন্তত দুই বছর অপেক্ষা মা ও শিশুর জন্য বেশি নিরাপদ। আপনার উপযোগী পদ্ধতি নিয়ে স্বাস্থ্যকর্মীর সাথে কথা বলুন; কিছু পদ্ধতি প্রসবের পরপরই শুরু করা যায়।'],
  // G.6 faith (waits for the faith reviewer)
  ['fa-islam-prayer', 'FAITH', null, null, 'Prayer when standing or bending is hard', 'দাঁড়ানো বা ঝোঁকা কঠিন হলে নামাজ', 'When standing, bowing or prostrating is hard, the prayer may be offered sitting, on a chair if needed. Ask a scholar you trust about your case.', 'দাঁড়ানো, রুকু বা সিজদা কঠিন হলে বসে, প্রয়োজনে চেয়ারে নামাজ পড়া যায়। নিজের অবস্থা নিয়ে বিশ্বস্ত আলেমের কাছে জেনে নিন।', 'ISLAM'],
  ['fa-islam-fast', 'FAITH', null, null, 'Fasting in pregnancy', 'গর্ভাবস্থায় রোজা', 'Fasting is your decision with your doctor. A pregnant woman who fears for herself or the baby may leave the fast and make it up later. You can keep a list of missed fasts here.', 'রোজা রাখা আপনার ও আপনার ডাক্তারের সিদ্ধান্ত। নিজের বা বাচ্চার ক্ষতির আশঙ্কা থাকলে গর্ভবতী নারী রোজা ছেড়ে পরে কাজা করতে পারেন। ছুটে যাওয়া রোজার তালিকা এখানে রাখতে পারবেন।', 'ISLAM'],
  ['fa-hindu', 'FAITH', null, null, 'Fasts and vows in pregnancy', 'গর্ভাবস্থায় উপবাস ও ব্রত', 'Long fasts without water are your decision with your doctor. Many families keep the vow with fruit and milk instead.', 'পানি ছাড়া দীর্ঘ উপবাস আপনার ও ডাক্তারের সিদ্ধান্ত। অনেক পরিবার ফল-দুধ খেয়ে ব্রত পালন করে।', 'HINDUISM'],
  ['fa-christian', 'FAITH', null, null, 'Fasting in pregnancy', 'গর্ভাবস্থায় উপবাস', 'Fasting is your decision with your doctor; many churches excuse pregnant and nursing women.', 'উপবাস আপনার ও ডাক্তারের সিদ্ধান্ত; অনেক মণ্ডলী গর্ভবতী ও স্তন্যদানকারী মায়েদের ছাড় দেয়।', 'CHRISTIANITY'],
];

export async function seedPregnancy(db: any) {
  const have = new Set<number>((await db.pregnancyWeek.findMany({ select: { week: true } })).map((w: any) => w.week));
  const weeks = WEEKS.filter((w) => !have.has(w[0])).map(([week, se, sb, lengthCm, weightG, be, bb, me, mb]) => ({ week, size: l(se, sb), lengthCm, weightG, baby: l(be, bb), mother: l(me, mb), sources: [SRC.nhs, SRC.who] }));
  if (weeks.length) await db.pregnancyWeek.createMany({ data: weeks });
  const ids = new Set<string>((await db.pregnancyContent.findMany({ select: { id: true } })).map((c: any) => c.id));
  const src = (kind: string) => (kind === 'FAITH' ? [] : kind.includes('NEWBORN') || kind === 'POSTPARTUM' || kind === 'MOTHER_DANGER' || kind === 'SPACING' ? [SRC.pnc, SRC.dghs] : kind === 'EXERCISE' || kind === 'FOOD' ? [SRC.acog, SRC.who] : [SRC.who, SRC.dghs]);
  const rows = CONTENT.filter((c) => !ids.has(c[0])).map(([id, kind, trimester, tag, te, tb, be, bb, religionCode], i) => ({ id, kind, trimester, tag, title: l(te, tb), body: l(be, bb), religionCode: religionCode ?? null, order: i, sources: src(kind), status: kind === 'FAITH' ? 'REVIEW' : 'PUBLISHED' }));
  if (rows.length) await db.pregnancyContent.createMany({ data: rows });
  return { weeks: weeks.length, content: rows.length };
}
