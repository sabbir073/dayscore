// Phase 2 motivation content pack: quotes, identity lines, coach nudges and congratulations, step and run coach lines.
// Line format: fields split by "|", bilingual text as "en~bn". Quote scope is a comma list of religion codes (empty = everyone).

const bi = (s: string) => { const [en, bn] = s.split('~'); return { en: en.trim(), bn: (bn ?? en).trim() }; };
const rows = (s: string) => s.trim().split('\n').map((x) => x.trim()).filter(Boolean).map((x) => x.split('|').map((f) => f.trim()));

const QUOTES = `
q31|O you who believe, seek help through patience and prayer. Indeed, Allah is with the patient.~হে মুমিনগণ, ধৈর্য ও নামাজের মাধ্যমে সাহায্য চাও। নিশ্চয়ই আল্লাহ ধৈর্যশীলদের সাথে আছেন।|Qur’an|Qur’an 2:153|ISLAM
q32|Whoever relies upon Allah, He is sufficient for him.~যে আল্লাহর উপর ভরসা করে, তার জন্য তিনিই যথেষ্ট।|Qur’an|Qur’an 65:3|ISLAM
q33|Do not lose heart and do not grieve.~তোমরা হীনবল হয়ো না এবং দুঃখ কোরো না।|Qur’an|Qur’an 3:139|ISLAM
q34|Do not despair of the mercy of Allah.~আল্লাহর রহমত থেকে নিরাশ হয়ো না।|Qur’an|Qur’an 39:53|ISLAM
q35|My Lord, increase me in knowledge.~হে আমার রব, আমার জ্ঞান বাড়িয়ে দিন।|Qur’an|Qur’an 20:114|ISLAM
q36|Eat and drink, but do not be excessive.~খাও ও পান করো, কিন্তু অপচয় কোরো না।|Qur’an|Qur’an 7:31|ISLAM
q37|Those who strive for Us, We will surely guide them to Our ways.~যারা আমার পথে চেষ্টা করে, আমি অবশ্যই তাদের আমার পথ দেখাব।|Qur’an|Qur’an 29:69|ISLAM
q38|Man will have nothing but what he strives for.~মানুষ তা-ই পায়, যার জন্য সে চেষ্টা করে।|Qur’an|Qur’an 53:39|ISLAM
q39|Surely, in the remembrance of Allah do hearts find rest.~জেনে রাখো, আল্লাহর স্মরণেই অন্তর প্রশান্তি পায়।|Qur’an|Qur’an 13:28|ISLAM
q40|Perhaps you dislike a thing and it is good for you.~হতে পারে তোমরা কোনো কিছু অপছন্দ করো, অথচ তা তোমাদের জন্য কল্যাণকর।|Qur’an|Qur’an 2:216|ISLAM
q41|My Lord, have mercy upon them as they raised me when I was small.~হে আমার রব, তাঁদের প্রতি দয়া করুন, যেমন তাঁরা শৈশবে আমাকে লালন-পালন করেছেন।|Qur’an|Qur’an 17:24|ISLAM
q42|The servants of the Most Merciful walk upon the earth gently.~পরম দয়াময়ের বান্দা তারা, যারা পৃথিবীতে নম্রভাবে চলাফেরা করে।|Qur’an|Qur’an 25:63|ISLAM
q43|Actions are judged by intentions.~সকল কাজ নিয়তের উপর নির্ভরশীল।|Prophet Muhammad ﷺ|Sahih al-Bukhari 1|ISLAM
q44|None of you truly believes until he loves for his brother what he loves for himself.~তোমাদের কেউ প্রকৃত মুমিন হবে না, যতক্ষণ না সে নিজের জন্য যা পছন্দ করে ভাইয়ের জন্যও তা পছন্দ করে।|Prophet Muhammad ﷺ|Sahih al-Bukhari 13|ISLAM
q45|The strong person is not the one who wrestles others down, but the one who controls himself when angry.~প্রকৃত শক্তিশালী সে নয় যে কুস্তিতে হারায়, বরং সে-ই যে রাগের সময় নিজেকে সংযত রাখে।|Prophet Muhammad ﷺ|Sahih al-Bukhari 6114|ISLAM
q46|Whoever believes in Allah and the Last Day, let him speak good or remain silent.~যে আল্লাহ ও আখিরাতে বিশ্বাস করে, সে যেন ভালো কথা বলে অথবা চুপ থাকে।|Prophet Muhammad ﷺ|Sahih al-Bukhari 6018|ISLAM
q47|Make things easy and do not make them difficult.~সহজ করো, কঠিন কোরো না।|Prophet Muhammad ﷺ|Sahih al-Bukhari 69|ISLAM
q48|Your smile in the face of your brother is charity.~তোমার ভাইয়ের সামনে হাসিমুখে থাকাও সদকা।|Prophet Muhammad ﷺ|Jami at-Tirmidhi 1956|ISLAM
q49|The son of Adam fills no vessel worse than his stomach.~আদম সন্তান পেটের চেয়ে খারাপ কোনো পাত্র পূর্ণ করে না।|Prophet Muhammad ﷺ|Jami at-Tirmidhi 2380|ISLAM
q50|Allah is gentle and loves gentleness in all things.~আল্লাহ কোমল, এবং সব কাজে কোমলতা পছন্দ করেন।|Prophet Muhammad ﷺ|Sahih al-Bukhari 6927|ISLAM
q51|Purity is half of faith.~পবিত্রতা ঈমানের অর্ধেক।|Prophet Muhammad ﷺ|Sahih Muslim 223|ISLAM
q52|Whoever does not thank people has not thanked Allah.~যে মানুষের প্রতি কৃতজ্ঞ নয়, সে আল্লাহর প্রতিও কৃতজ্ঞ নয়।|Prophet Muhammad ﷺ|Jami at-Tirmidhi 1954|ISLAM
q53|Tie your camel, then trust in Allah.~উট বাঁধো, তারপর আল্লাহর উপর ভরসা করো।|Prophet Muhammad ﷺ|Jami at-Tirmidhi 2517|ISLAM
q54|Two blessings many people lose: health and free time.~দুটি নিয়ামত নিয়ে অনেক মানুষ ক্ষতিগ্রস্ত: সুস্থতা ও অবসর।|Prophet Muhammad ﷺ|Sahih al-Bukhari 6412|ISLAM
q55|Pleasure and pain come and go; learn to bear them patiently.~সুখ-দুঃখ আসে আর যায়; ধৈর্যের সাথে সহ্য করতে শেখো।|Bhagavad Gita|Bhagavad Gita 2.14|HINDUISM
q56|Yoga removes sorrow for one who is moderate in eating, rest, work, sleep and waking.~যে আহার, বিহার, কর্ম, ঘুম ও জাগরণে সংযত, যোগ তার দুঃখ দূর করে।|Bhagavad Gita|Bhagavad Gita 6.17|HINDUISM
q57|Do your work, for action is better than inaction.~নিজের কর্তব্য করো, কারণ কর্ম অকর্মের চেয়ে শ্রেষ্ঠ।|Bhagavad Gita|Bhagavad Gita 3.8|HINDUISM
q58|Better your own path done imperfectly than another’s done well.~অন্যের পথ ভালোভাবে করার চেয়ে নিজের পথ অসম্পূর্ণভাবে করাও শ্রেয়।|Bhagavad Gita|Bhagavad Gita 3.35|HINDUISM
q59|Do your duty with an even mind, letting go of success and failure.~সাফল্য ও ব্যর্থতার আসক্তি ছেড়ে সমভাবে কর্তব্য করো।|Bhagavad Gita|Bhagavad Gita 2.48|HINDUISM
q60|Lift yourself by your own self; do not let yourself fall.~নিজেকে নিজেই উন্নত করো; নিজেকে নিচে নামিও না।|Bhagavad Gita|Bhagavad Gita 6.5|HINDUISM
q61|There is nothing in this world as purifying as knowledge.~এই জগতে জ্ঞানের মতো পবিত্র আর কিছু নেই।|Bhagavad Gita|Bhagavad Gita 4.38|HINDUISM
q62|Let noble thoughts come to us from every side.~সব দিক থেকে আমাদের কাছে মঙ্গলময় চিন্তা আসুক।|Rig Veda|Rig Veda 1.89.1|HINDUISM
q63|Arise, awake, and stop not till the goal is reached.~ওঠো, জাগো, লক্ষ্যে না পৌঁছানো পর্যন্ত থেমো না।|Swami Vivekananda|After Katha Upanishad 1.3.14|HINDUISM
q64|Treat your mother as God; treat your father as God.~মাতৃদেবো ভব, পিতৃদেবো ভব: মাকে দেবতা জ্ঞান করো, বাবাকে দেবতা জ্ঞান করো।|Taittiriya Upanishad|Taittiriya Upanishad 1.11.2|HINDUISM
q65|Take up one idea and make it your life.~একটি ভাবনা নাও, আর সেটাকেই জীবন করে তোলো।|Swami Vivekananda|Raja Yoga (attributed)|HINDUISM
q66|Non-violence is the highest duty.~অহিংসা পরম ধর্ম।|Mahabharata|Mahabharata, Anushasana Parva|HINDUISM
q67|Greater than conquering a thousand men in battle is conquering oneself.~যুদ্ধে হাজার হাজার মানুষকে জয় করার চেয়ে নিজেকে জয় করা শ্রেষ্ঠ।|The Buddha|Dhammapada 103|BUDDHISM
q68|Health is the greatest gift, contentment the greatest wealth.~আরোগ্য পরম লাভ, সন্তুষ্টি পরম ধন।|The Buddha|Dhammapada 204|BUDDHISM
q69|Avoid all evil, do good, purify the mind: this is the teaching of the Buddhas.~সব পাপ থেকে বিরত থাকা, কুশল কাজ করা, মনকে পরিশুদ্ধ রাখা: এটাই বুদ্ধদের শিক্ষা।|The Buddha|Dhammapada 183|BUDDHISM
q70|Speak or act with a pure mind, and happiness follows like a shadow.~প্রসন্ন মনে কথা বললে বা কাজ করলে সুখ ছায়ার মতো পিছু নেয়।|The Buddha|Dhammapada 2|BUDDHISM
q71|Farmers guide water, fletchers straighten arrows, carpenters shape wood; the wise shape themselves.~কৃষক জল চালায়, তীরনির্মাতা তীর সোজা করে, ছুতার কাঠ গড়ে; জ্ঞানী নিজেকে গড়েন।|The Buddha|Dhammapada 80|BUDDHISM
q72|Better than a thousand empty words is one word that brings peace.~হাজার অর্থহীন কথার চেয়ে শান্তি আনে এমন একটি কথা শ্রেষ্ঠ।|The Buddha|Dhammapada 100|BUDDHISM
q73|Conquer anger with kindness, wrong with good, meanness with giving, lies with truth.~অক্রোধ দিয়ে ক্রোধ, সাধুতা দিয়ে অসাধুতা, দান দিয়ে কৃপণতা, সত্য দিয়ে মিথ্যা জয় করো।|The Buddha|Dhammapada 223|BUDDHISM
q74|Mindfulness is the path to the deathless.~অপ্রমাদ অমৃতের পথ।|The Buddha|Dhammapada 21|BUDDHISM
q75|You must make the effort yourself; the Buddhas only show the way.~চেষ্টা নিজেকেই করতে হবে; বুদ্ধগণ শুধু পথ দেখান।|The Buddha|Dhammapada 276|BUDDHISM
q76|You are your own protector; who else could be?~নিজেই নিজের রক্ষক; আর কে হতে পারে?|The Buddha|Dhammapada 160|BUDDHISM
q77|As a solid rock is not shaken by wind, the wise are not moved by praise or blame.~যেমন শক্ত পাথর বাতাসে নড়ে না, তেমনি জ্ঞানী নিন্দা-প্রশংসায় বিচলিত হন না।|The Buddha|Dhammapada 81|BUDDHISM
q78|May all beings be happy.~সব্বে সত্তা সুখিতা হোন্তু: সকল প্রাণী সুখী হোক।|The Buddha|Karaniya Metta Sutta|BUDDHISM
q79|Commit to the Lord whatever you do, and your plans will succeed.~তোমার সব কাজ প্রভুর হাতে সঁপে দাও, তোমার পরিকল্পনা সফল হবে।|The Bible|Proverbs 16:3|CHRISTIANITY
q80|Go to the ant, consider its ways and be wise.~পিঁপড়ের কাছে যাও, তার চলন দেখো এবং জ্ঞানী হও।|The Bible|Proverbs 6:6|CHRISTIANITY
q81|This is the day the Lord has made; let us rejoice and be glad in it.~এই সেই দিন যা প্রভু তৈরি করেছেন; এসো আমরা আনন্দ করি।|The Bible|Psalm 118:24|CHRISTIANITY
q82|Those who hope in the Lord will renew their strength.~যারা প্রভুর উপর আশা রাখে, তারা নতুন শক্তি পায়।|The Bible|Isaiah 40:31|CHRISTIANITY
q83|Love is patient, love is kind.~ভালোবাসা ধৈর্যশীল, ভালোবাসা দয়ালু।|The Bible|1 Corinthians 13:4|CHRISTIANITY
q84|Whatever you do, work at it with all your heart.~যা-ই করো, মনপ্রাণ দিয়ে করো।|The Bible|Colossians 3:23|CHRISTIANITY
q85|A cheerful heart is good medicine.~আনন্দিত হৃদয় ভালো ওষুধ।|The Bible|Proverbs 17:22|CHRISTIANITY
q86|There is a time for everything.~সব কিছুরই একটি সময় আছে।|The Bible|Ecclesiastes 3:1|CHRISTIANITY
q87|Be strong and courageous.~শক্তিশালী ও সাহসী হও।|The Bible|Joshua 1:9|CHRISTIANITY
q88|Come to me, all who are weary and burdened, and I will give you rest.~হে ক্লান্ত ও ভারাক্রান্ত সকলে, আমার কাছে এসো, আমি তোমাদের বিশ্রাম দেব।|The Bible|Matthew 11:28|CHRISTIANITY
q89|Be joyful in hope, patient in trouble, faithful in prayer.~আশায় আনন্দিত, কষ্টে ধৈর্যশীল, প্রার্থনায় অবিচল থাকো।|The Bible|Romans 12:12|CHRISTIANITY
q90|Whoever can be trusted with very little can be trusted with much.~যে অল্পতে বিশ্বস্ত, সে বেশিতেও বিশ্বস্ত।|The Bible|Luke 16:10|CHRISTIANITY
q91|While we postpone, life speeds by.~আমরা যখন ফেলে রাখি, জীবন তখন দ্রুত চলে যায়।|Seneca|Letters to Lucilius 1|
q92|First say to yourself what you would be; then do what you have to do.~আগে নিজেকে বলুন কী হতে চান; তারপর যা করার তা করুন।|Epictetus|Discourses 3.23|
q93|The happiness of your life depends on the quality of your thoughts.~জীবনের সুখ নির্ভর করে চিন্তার মানের উপর।|Marcus Aurelius|Meditations (paraphrase)|
q94|Early to bed and early to rise makes a man healthy, wealthy and wise.~আগে ঘুমানো আর ভোরে ওঠা মানুষকে সুস্থ, সচ্ছল ও জ্ঞানী করে।|Benjamin Franklin|Poor Richard’s Almanack, 1735|
q95|Well done is better than well said.~ভালো বলার চেয়ে ভালো করা উত্তম।|Benjamin Franklin|Poor Richard’s Almanack, 1737|
q96|Beware of little expenses; a small leak will sink a great ship.~ছোট খরচ থেকে সাবধান; ছোট্ট ফুটোও বড় জাহাজ ডোবায়।|Benjamin Franklin|The Way to Wealth, 1758|
q97|Knowing others is intelligence; knowing yourself is true wisdom.~অন্যকে জানা বুদ্ধি; নিজেকে জানা প্রকৃত প্রজ্ঞা।|Laozi|Tao Te Ching 33|
q98|To know what you know and what you do not know, that is true knowledge.~যা জানো তা জানা, আর যা জানো না তা না-জানা বলে স্বীকার করা, এটাই প্রকৃত জ্ঞান।|Confucius|Analects 2.17|
q99|You cannot cross the sea merely by standing and staring at the water.~শুধু দাঁড়িয়ে জলের দিকে তাকিয়ে থাকলে সমুদ্র পার হওয়া যায় না।|Rabindranath Tagore|Attributed|
q100|Let your life lightly dance on the edges of Time like dew on the tip of a leaf.~পাতার ডগায় শিশিরের মতো তোমার জীবন সময়ের কিনারে হালকা নাচুক।|Rabindranath Tagore|Stray Birds 82|
q101|A sound mind in a sound body.~সুস্থ দেহে সুস্থ মন।|Juvenal|Satires 10.356|
q102|Slow and steady wins the race.~ধীর কিন্তু অবিচল চলাই দৌড় জেতে।|Aesop|The Tortoise and the Hare|
q103|It is health that is real wealth, not pieces of gold and silver.~সোনা-রুপার টুকরো নয়, স্বাস্থ্যই প্রকৃত সম্পদ।|Mahatma Gandhi|Key to Health, 1948|
q104|Live as if you were to die tomorrow. Learn as if you were to live forever.~এমনভাবে বাঁচো যেন কালই মরবে। এমনভাবে শেখো যেন চিরকাল বাঁচবে।|Mahatma Gandhi|Attributed|
q105|Alone we can do so little; together we can do so much.~একা আমরা খুব অল্পই পারি; একসাথে অনেক কিছু পারি।|Helen Keller|Attributed|
q106|Walking is man’s best medicine.~হাঁটা মানুষের সেরা ওষুধ।|Hippocrates|Attributed|
q107|Pleasure in the job puts perfection in the work.~কাজে আনন্দ থাকলে কাজ নিখুঁত হয়।|Aristotle|Nicomachean Ethics (paraphrase)|
q108|What you seek is seeking you.~তুমি যা খুঁজছ, তা-ও তোমাকে খুঁজছে।|Rumi|Attributed|
q109|A stitch in time saves nine.~সময়ের এক ফোঁড়, অসময়ের দশ ফোঁড়।|Proverb|Traditional|
q110|Habit is second nature.~অভ্যাসই দ্বিতীয় স্বভাব।|Proverb|Traditional|
q111|Hard work is the mother of good fortune.~পরিশ্রম সৌভাগ্যের প্রসূতি।|Proverb|Traditional|
q112|Ten of us together do the work; win or lose, there is no shame.~দশে মিলি করি কাজ, হারি জিতি নাহি লাজ।|Proverb|Traditional|
q113|With care, one finds jewels.~যত্নে রতন মেলে।|Proverb|Traditional|
q114|Rome was not built in a day.~এক দিনে রোম তৈরি হয়নি।|Proverb|Traditional|
q115|Prevention is better than cure.~প্রতিকারের চেয়ে প্রতিরোধ উত্তম।|Proverb|Traditional|
q116|Practice makes perfect.~অনুশীলনেই দক্ষতা আসে।|Proverb|Traditional|
q117|Actions speak louder than words.~কথার চেয়ে কাজ বড়।|Proverb|Traditional|
q118|The early bird catches the worm.~যে আগে ওঠে, সে-ই আগে পায়।|Proverb|Traditional|
q119|Haste makes waste.~তাড়াহুড়োয় কাজ নষ্ট হয়।|Proverb|Traditional|
q120|Patience bears sweet fruit.~সবুরে মেওয়া ফলে।|Proverb|Traditional|
q121|Honesty is the best policy.~সততাই সর্বোৎকৃষ্ট পন্থা।|Proverb|Traditional|
`;

export const moreQuotes = rows(QUOTES).map(([id, text, author, source, scope]) => ({ id, text: bi(text), author, source, religionScope: scope ? scope.split(',') : [], tone: 'ALL', isActive: true }));

const IDENTITY = `
FAITH|I am someone who keeps my prayers on time.~আমি সময়মতো নামাজ/প্রার্থনা করি।
FAITH|I remember God in the morning and evening.~আমি সকাল-সন্ধ্যায় স্রষ্টাকে স্মরণ করি।
FAITH|I give something to others every week.~আমি প্রতি সপ্তাহে অন্যকে কিছু দিই।
FAITH|I am grateful before I complain.~অভিযোগের আগে আমি কৃতজ্ঞ হই।
FAITH|I speak kindly or stay quiet.~আমি ভালো কথা বলি, নয়তো চুপ থাকি।
FITNESS|I am a person who stretches every morning.~আমি প্রতিদিন সকালে স্ট্রেচ করি।
FITNESS|I take the stairs when I can.~সুযোগ পেলে আমি সিঁড়ি ব্যবহার করি।
FITNESS|I reach my step goal most days.~বেশিরভাগ দিন আমি স্টেপের লক্ষ্য পূরণ করি।
FITNESS|I train my strength twice a week.~আমি সপ্তাহে দুবার শক্তির ব্যায়াম করি।
FITNESS|I am an active person, not a busy one.~আমি সক্রিয় মানুষ, শুধু ব্যস্ত নই।
HEALTH|I go to bed before midnight.~আমি মাঝরাতের আগে ঘুমাতে যাই।
HEALTH|I put my phone away an hour before sleep.~ঘুমের এক ঘণ্টা আগে আমি ফোন সরিয়ে রাখি।
HEALTH|I take my medicine on time.~আমি সময়মতো ওষুধ খাই।
HEALTH|I check my health every year.~আমি প্রতি বছর স্বাস্থ্য পরীক্ষা করাই।
HEALTH|I rest before I break down.~ভেঙে পড়ার আগেই আমি বিশ্রাম নিই।
FOOD|I eat vegetables with every main meal.~প্রতিটি প্রধান খাবারে আমি সবজি খাই।
FOOD|I stop eating when I am comfortably full.~আরামে পেট ভরলে আমি খাওয়া থামাই।
FOOD|I choose fruit over sweets.~আমি মিষ্টির বদলে ফল বেছে নিই।
FOOD|I drink water instead of soft drinks.~আমি কোমল পানীয়র বদলে পানি পান করি।
FOOD|I eat breakfast at home.~আমি বাড়িতে নাশতা করি।
MONEY|I write down what I spend.~আমি খরচ লিখে রাখি।
MONEY|I pay my debts on time.~আমি সময়মতো ঋণ শোধ করি।
MONEY|I wait a day before buying something big.~বড় কিছু কেনার আগে আমি এক দিন অপেক্ষা করি।
MONEY|I keep an emergency fund.~আমি জরুরি তহবিল রাখি।
MONEY|I spend on what matters to me.~যা আমার কাছে জরুরি, আমি তাতেই খরচ করি।
MIND|I take a breath before I react.~প্রতিক্রিয়ার আগে আমি একবার শ্বাস নিই।
MIND|I ask for help when I need it.~দরকার হলে আমি সাহায্য চাই।
MIND|I learn something new every week.~আমি প্রতি সপ্তাহে নতুন কিছু শিখি।
MIND|I read a few pages every day.~আমি প্রতিদিন কয়েক পাতা পড়ি।
MIND|I notice good things and write them down.~আমি ভালো কিছু খেয়াল করি এবং লিখে রাখি।
PEOPLE|I listen more than I speak.~আমি বলার চেয়ে বেশি শুনি।
PEOPLE|I spend time with my family without screens.~স্ক্রিন ছাড়া আমি পরিবারের সাথে সময় কাটাই।
PEOPLE|I check on a friend every week.~আমি প্রতি সপ্তাহে কোনো বন্ধুর খোঁজ নিই।
PEOPLE|I say sorry when I am wrong.~ভুল করলে আমি দুঃখিত বলি।
PEOPLE|I help my neighbours when I can.~সুযোগ পেলে আমি প্রতিবেশীকে সাহায্য করি।
WORK|I plan tomorrow before I sleep.~ঘুমের আগে আমি কালকের পরিকল্পনা করি।
WORK|I am on time.~আমি সময় মেনে চলি।
WORK|I focus on one thing at a time.~আমি একসময়ে একটি কাজেই মন দিই।
WORK|I keep learning in my profession.~আমি নিজের পেশায় শিখতে থাকি।
WORK|I take short breaks to stay sharp.~সজাগ থাকতে আমি ছোট বিরতি নিই।
HOME|I make my bed every morning.~আমি প্রতিদিন সকালে বিছানা গোছাই।
HOME|I wash the dishes before I sleep.~ঘুমের আগে আমি থালাবাসন ধুয়ে রাখি।
HOME|I keep my space clean and calm.~আমি আমার জায়গা পরিষ্কার ও শান্ত রাখি।
HOME|I share the housework.~আমি ঘরের কাজ ভাগ করে নিই।
`;
export const moreIdentity: [string, string, string][] = rows(IDENTITY).map(([area, t]) => { const x = bi(t); return [area, x.en, x.bn]; });

// Nudges and congratulations: moment|gentle|direct|firm. Several rows share a moment; the coach picks one at random.
const COACH = `
NUDGE|A small step still counts. {task} is waiting for you.~ছোট পদক্ষেপও গোনা হয়। {task} আপনার অপেক্ষায়।|{task} is still open today.~{task} আজ এখনও বাকি।|{task}. Five minutes. Start now.~{task}। পাঁচ মিনিট। এখনই শুরু।
NUDGE|No pressure, {name}. Whenever you are ready, {task} is here.~চাপ নেই, {name}। প্রস্তুত হলে {task} এখানেই আছে।|{name}, {task} next?~{name}, এরপর {task}?|{name}, do {task} before you scroll.~{name}, স্ক্রল করার আগে {task} করুন।
NUDGE|You have done harder things than {task}.~{task}-এর চেয়ে কঠিন কাজও আপনি করেছেন।|{task} takes a few minutes.~{task} করতে কয়েক মিনিট লাগে।|{task} is small. Finish it.~{task} ছোট কাজ। শেষ করুন।
NUDGE|Your future self will thank you for {task}.~{task}-এর জন্য ভবিষ্যতের আপনি ধন্যবাদ দেবেন।|Do {task} now, relax later.~এখন {task}, পরে বিশ্রাম।|Later rarely comes. {task}, now.~পরে খুব কমই আসে। {task}, এখনই।
NUDGE|Half the day is gone and that is fine. One task: {task}.~অর্ধেক দিন গেছে, তাতে সমস্যা নেই। একটা কাজ: {task}।|Afternoon check: {task} left.~বিকেলের খোঁজ: {task} বাকি।|Half the day left. Use it: {task}.~অর্ধেক দিন বাকি। কাজে লাগান: {task}।
NUDGE|A little before bed? {task} would close the day nicely.~ঘুমের আগে একটু? {task} দিয়ে দিনটা সুন্দরভাবে শেষ হবে।|Before bed: {task}.~ঘুমের আগে: {task}।|Close the day. {task}, then sleep.~দিনটা শেষ করুন। {task}, তারপর ঘুম।
NUDGE|Your streak is resting on today. A small task keeps it safe.~আপনার ধারাবাহিকতা আজকের উপর। একটা ছোট কাজ সেটা রক্ষা করবে।|One task keeps your streak.~একটা কাজেই ধারাবাহিকতা থাকবে।|Do not break the chain. One task.~শিকল ভাঙবেন না। একটা কাজ।
NUDGE|Even on busy days, two minutes for yourself is allowed.~ব্যস্ত দিনেও নিজের জন্য দুই মিনিট রাখা যায়।|Busy day? Do the 2-minute version.~ব্যস্ত দিন? ২ মিনিটের সংস্করণটা করুন।|Busy is not a reason. Two minutes.~ব্যস্ততা অজুহাত নয়। দুই মিনিট।
NUDGE|Your circle is moving today. Want to join in?~আজ আপনার সার্কেল এগোচ্ছে। যোগ দেবেন?|Your circle has started. Join.~আপনার সার্কেল শুরু করেছে। যোগ দিন।|Your circle is ahead. Catch up.~আপনার সার্কেল এগিয়ে। ধরে ফেলুন।
NUDGE|A glass of water and a short walk can change the mood of a day.~এক গ্লাস পানি আর একটু হাঁটা দিনের মেজাজ বদলে দিতে পারে।|Water, then a 5-minute walk.~পানি, তারপর ৫ মিনিট হাঁটা।|Stand up. Water. Walk.~উঠে দাঁড়ান। পানি। হাঁটা।
NUDGE|Tomorrow is easier if today ends with one tick.~আজ একটা টিক দিয়ে শেষ করলে কাল সহজ হবে।|One tick today, easier tomorrow.~আজ একটা টিক, কাল সহজ।|One tick. That is the deal.~একটা টিক। এটাই কথা।
NUDGE|We saved your place. Pick up from {task}.~আপনার জায়গা রাখা আছে। {task} থেকে শুরু করুন।|Pick up where you left: {task}.~যেখানে থেমেছিলেন সেখান থেকে: {task}।|Back to it: {task}.~আবার কাজে: {task}।
TASK_DONE|Lovely. Every tick is a vote for who you are becoming.~চমৎকার। প্রতিটি টিক আপনি যা হয়ে উঠছেন তার পক্ষে একটি ভোট।|Ticked. Good.~টিক দেওয়া হয়েছে। ভালো।|One down. Keep moving.~একটা শেষ। এগিয়ে চলুন।
TASK_DONE|That was not nothing. Well done, {name}.~এটা ছোট কিছু নয়। শাবাশ, {name}।|Done, {name}.~হয়ে গেছে, {name}।|Good, {name}. Next.~ভালো, {name}। পরেরটা।
TASK_DONE|You kept a promise to yourself.~নিজের কাছে দেওয়া কথা রেখেছেন।|Promise kept.~কথা রাখা হলো।|You said it, you did it.~যা বলেছেন, তা করেছেন।
TASK_DONE|Small wins add up. Today is adding up.~ছোট জয় জমতে থাকে। আজকের দিনটা জমছে।|Score is going up.~স্কোর বাড়ছে।|Points on the board. More.~স্কোরে পয়েন্ট উঠেছে। আরও।
TASK_DONE|Nice rhythm today. Take a sip of water.~আজ সুন্দর ছন্দ। একটু পানি খেয়ে নিন।|Good pace today.~আজ ভালো গতি।|Rhythm is set. Do not stop now.~ছন্দ এসেছে। এখন থামবেন না।
TASK_DONE|That is your habit growing, one day at a time.~এভাবেই অভ্যাস বড় হয়, দিনে দিনে।|Habit strengthened.~অভ্যাস আরও শক্ত হলো।|That is discipline. Repeat tomorrow.~এটাই শৃঙ্খলা। কাল আবার।
TASK_DONE|All tasks done for today. Rest well, you earned it.~আজকের সব কাজ শেষ। ভালো করে বিশ্রাম নিন, এটা আপনার প্রাপ্য।|All done today.~আজ সব শেষ।|Full day. That is the standard now.~পূর্ণ দিন। এখন থেকে এটাই মান।
TASK_DONE|Your circle will see this. You are a good example today.~আপনার সার্কেল এটা দেখবে। আজ আপনি ভালো উদাহরণ।|Your circle can see your progress.~সার্কেল আপনার অগ্রগতি দেখতে পাচ্ছে।|Lead the circle. Keep going.~সার্কেলকে পথ দেখান। চালিয়ে যান।
TASK_DONE|Gently done. Notice how it feels.~ধীরে-সুস্থে হলো। অনুভূতিটা খেয়াল করুন।|Logged.~লেখা হয়েছে।|Logged. Next one.~লেখা হলো। পরেরটা।
TASK_DONE|Proud of you, {name}.~আপনার জন্য গর্ব হচ্ছে, {name}।|Well done.~ভালো হয়েছে।|Strong work.~জোরালো কাজ।
SESSION_END|Your body did good work. Breathe slowly for a moment.~শরীর ভালো কাজ করেছে। একটু ধীরে শ্বাস নিন।|Session complete. Drink water.~সেশন শেষ। পানি পান করুন।|Session done. Recover, then repeat tomorrow.~সেশন শেষ। বিশ্রাম নিন, কাল আবার।
SESSION_END|However it went, you showed up. That matters most.~যেমনই হোক, আপনি এসেছেন। সেটাই সবচেয়ে জরুরি।|You showed up. Good.~আপনি এসেছেন। ভালো।|Showing up is the job. Done.~আসাটাই কাজ। হয়ে গেছে।
SESSION_END|A calm mind and a moving body. Nice work.~শান্ত মন আর সচল শরীর। চমৎকার।|Mind and body: done.~মন আর শরীর: শেষ।|Body moved, mind calmer. Again tomorrow.~শরীর নড়েছে, মন শান্ত। কাল আবার।
SESSION_END|Stretch a little and enjoy the feeling.~একটু স্ট্রেচ করে অনুভূতিটা উপভোগ করুন।|Cool down for a minute.~এক মিনিট শরীর ঠান্ডা করুন।|Cool down. Log it. Move on.~ঠান্ডা হোন। লিখে রাখুন। এগিয়ে যান।
SESSION_END|That is one more session in your story.~আপনার গল্পে আরও একটি সেশন যোগ হলো।|One more session added.~আরও একটি সেশন যোগ হলো।|Another one. Stack them.~আরেকটা। জমাতে থাকুন।
SESSION_END|Rest is part of training. Take it.~বিশ্রামও প্রশিক্ষণের অংশ। নিন।|Rest now. You earned it.~এখন বিশ্রাম। এটা প্রাপ্য।|Rest, eat well, sleep on time.~বিশ্রাম, ভালো খাবার, সময়মতো ঘুম।
MILESTONE|Look how far you have come. Take a breath and smile.~দেখুন কতদূর এসেছেন। একবার শ্বাস নিয়ে হাসুন।|New milestone: {milestone}.~নতুন মাইলফলক: {milestone}।|{milestone}. Now aim higher.~{milestone}। এবার আরও উঁচুতে।
MILESTONE|{milestone}. Your consistency is showing.~{milestone}। আপনার ধারাবাহিকতা দেখা যাচ্ছে।|{milestone} reached.~{milestone} পূর্ণ হলো।|{milestone}. You built this.~{milestone}। এটা আপনি গড়েছেন।
MILESTONE|Celebrate {milestone} with someone you love.~প্রিয় কারো সাথে {milestone} উদযাপন করুন।|Share {milestone}?~{milestone} শেয়ার করবেন?|{milestone}. Share it and keep going.~{milestone}। শেয়ার করুন, চালিয়ে যান।
MORNING_INTENTION|A new day, {name}. Start soft: water, then one small task.~নতুন দিন, {name}। আলতো করে শুরু: পানি, তারপর একটা ছোট কাজ।|{name}, today’s first task?~{name}, আজকের প্রথম কাজ?|{name}, first task before the phone.~{name}, ফোনের আগে প্রথম কাজ।
MORNING_INTENTION|Good morning. What would make today a good day?~শুভ সকাল। কী হলে আজকের দিনটা ভালো হবে?|Morning. Set today’s goal.~সকাল। আজকের লক্ষ্য ঠিক করুন।|Morning. Decide. Then do.~সকাল। ঠিক করুন। তারপর করুন।
MORNING_INTENTION|Take a slow breath. Today can be simple.~ধীরে একবার শ্বাস নিন। আজকের দিনটা সহজ হতে পারে।|Keep today simple: three tasks.~আজকে সহজ রাখুন: তিনটি কাজ।|Three tasks. No excuses today.~তিনটি কাজ। আজ কোনো অজুহাত নয়।
SAVINGS_STEP|You put money aside again. Your future is safer.~আবার টাকা আলাদা রাখলেন। আপনার ভবিষ্যৎ আরও নিরাপদ।|Saved again. {percent}% of goal.~আবার জমা হলো। লক্ষ্যের {percent}%।|Saved. Keep the habit.~জমা হলো। অভ্যাসটা রাখুন।
BADGE|A badge for the effort only you know about.~যে চেষ্টার কথা শুধু আপনি জানেন, তার জন্য একটি ব্যাজ।|New badge: {badge}.~নতুন ব্যাজ: {badge}।|{badge}. Earned the hard way.~{badge}। কষ্ট করে অর্জিত।
`;
export const moreCoach = rows(COACH).flatMap(([moment, g, d, f], i) => [['GENTLE', g], ['DIRECT', d], ['FIRM', f]].map(([tone, s]) => ({ id: `cm2_${i + 1}_${moment.toLowerCase()}_${tone.toLowerCase()}`, moment, tone, body: bi(s), weight: 1, isActive: true })));

// Step and run coach lines shown on the Steps and Run screens (config key fitnessLines).
const STEP_LINES = `
Every step counts, even the small ones.~ছোট হলেও প্রতিটি পদক্ষেপ গোনা হয়।
A 10-minute walk after a meal helps your blood sugar.~খাবারের পর ১০ মিনিট হাঁটা রক্তে চিনির জন্য ভালো।
Take the stairs once today.~আজ একবার সিঁড়ি ব্যবহার করুন।
Walk while you talk on the phone.~ফোনে কথা বলার সময় হাঁটুন।
Get off the rickshaw a little early and walk the rest.~রিকশা একটু আগে থামিয়ে বাকিটা হেঁটে যান।
Morning light and a short walk help you sleep better at night.~সকালের আলো আর একটু হাঁটা রাতে ভালো ঘুমে সাহায্য করে।
Brisk walking means you can talk but not sing.~দ্রুত হাঁটা মানে কথা বলা যায়, কিন্তু গান গাওয়া যায় না।
Stand up and walk for 2 minutes every hour.~প্রতি ঘণ্টায় উঠে ২ মিনিট হাঁটুন।
Walk to the mosque, temple or church when you can.~সম্ভব হলে হেঁটে মসজিদ, মন্দির বা গির্জায় যান।
Invite someone for an evening walk.~কাউকে সন্ধ্যার হাঁটায় ডাকুন।
1,000 steps is about 10 minutes of walking.~১,০০০ স্টেপ মোটামুটি ১০ মিনিট হাঁটা।
Comfortable shoes make walking easier.~আরামদায়ক জুতা হাঁটা সহজ করে।
In the heat, walk early morning or after sunset.~গরমে ভোরে বা সূর্যাস্তের পরে হাঁটুন।
Swing your arms; it helps your pace.~হাত দুলিয়ে হাঁটুন; গতি বাড়ে।
Keep your phone in your pocket so it counts every step.~ফোন পকেটে রাখুন, যাতে প্রতিটি স্টেপ গোনা হয়।
Beat yesterday by 500 steps.~গতকালের চেয়ে ৫০০ স্টেপ বেশি হাঁটুন।
Shopping on foot counts too.~হেঁটে বাজার করাও গোনা হয়।
Walk and listen to something you enjoy.~পছন্দের কিছু শুনতে শুনতে হাঁটুন।
Drink water before and after a long walk.~লম্বা হাঁটার আগে ও পরে পানি পান করুন।
Your goal is a guide, not a judge.~লক্ষ্য পথ দেখায়, বিচার করে না।
`;
const RUN_LINES = `
Start slower than you think. You can speed up later.~যত ভাবছেন তার চেয়ে ধীরে শুরু করুন। পরে গতি বাড়াবেন।
Walk 5 minutes first to warm up.~গা গরম করতে আগে ৫ মিনিট হাঁটুন।
Run-walk is real running. Mix them freely.~দৌড়-হাঁটা মিলিয়েও আসল দৌড়। ইচ্ছেমতো মেলান।
Breathe in through your nose and out through your mouth.~নাক দিয়ে শ্বাস নিন, মুখ দিয়ে ছাড়ুন।
Keep your shoulders relaxed and low.~কাঁধ ঢিলা আর নিচে রাখুন।
Short steps are easier on your knees.~ছোট পদক্ষেপ হাঁটুর জন্য সহজ।
If you cannot speak a sentence, slow down.~একটা বাক্য বলতে না পারলে গতি কমান।
Run where it is lit and safe.~আলো আছে ও নিরাপদ এমন জায়গায় দৌড়ান।
In hot weather, run early and carry water.~গরমে ভোরে দৌড়ান, পানি সঙ্গে রাখুন।
Stop if you feel chest pain or dizziness.~বুকে ব্যথা বা মাথা ঘুরলে থামুন।
Cool down with a slow walk and gentle stretches.~ধীরে হেঁটে ও আলতো স্ট্রেচ করে শরীর ঠান্ডা করুন।
Three short runs a week beat one long one.~সপ্তাহে তিনটি ছোট দৌড় একটি লম্বা দৌড়ের চেয়ে ভালো।
Add no more than 10% distance each week.~প্রতি সপ্তাহে দূরত্ব ১০%-এর বেশি বাড়াবেন না।
Rest days make you faster.~বিশ্রামের দিন আপনাকে দ্রুত করে।
Look ahead, not at your feet.~পায়ের দিকে নয়, সামনে তাকান।
Your first kilometre is always the hardest.~প্রথম কিলোমিটারই সবসময় সবচেয়ে কঠিন।
Run with a friend; time goes faster.~বন্ধুর সাথে দৌড়ান; সময় দ্রুত কাটে।
Finish feeling you could do a little more.~শেষ করুন এমন অনুভূতি নিয়ে যে আরও একটু পারতেন।
Every run counts, slow ones too.~প্রতিটি দৌড় গোনা হয়, ধীরগুলোও।
Proud of you for going out today.~আজ বেরিয়েছেন, সেজন্য গর্ব হচ্ছে।
`;
export const fitnessLines = { steps: rows(STEP_LINES).map(([t]) => bi(t)), run: rows(RUN_LINES).map(([t]) => bi(t)) };
