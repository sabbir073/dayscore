/**
 * M48 content pack (Master Part F.1, F.2.3, F.7): the written condition rule sets, vitamin A and omega-3 values for
 * the benefit tags, and the sick-day care guides with their sources. Everything here is create-only or fills a gap,
 * so a reviewer's later edits in admin are never overwritten.
 */
import { l } from '../common';

type LL = { en: string; bn: string };
const S = (title: string, url: string) => ({ title, url, checked: CHECKED });
/** The date the sources below were last opened and compared with the text (set by tools/check-sources when run). */
const CHECKED: string | null = null;

const WHO = {
  diet: S('WHO: Healthy diet', 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet'),
  diabetes: S('WHO: Diabetes', 'https://www.who.int/news-room/fact-sheets/detail/diabetes'),
  bp: S('WHO: Hypertension', 'https://www.who.int/news-room/fact-sheets/detail/hypertension'),
  salt: S('WHO: Sodium reduction', 'https://www.who.int/news-room/fact-sheets/detail/salt-reduction'),
  cvd: S('WHO: Cardiovascular diseases', 'https://www.who.int/news-room/fact-sheets/detail/cardiovascular-diseases-(cvds)'),
  anaemia: S('WHO: Anaemia', 'https://www.who.int/news-room/fact-sheets/detail/anaemia'),
  obesity: S('WHO: Obesity and overweight', 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight'),
  activity: S('WHO: Physical activity', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity'),
};
const NHS = (name: string, path: string) => S(`NHS: ${name}`, `https://www.nhs.uk/conditions/${path}/`);

type Detail = { eatMore: LL[]; limit: LL[]; avoid: LL[]; cooking: LL[]; monitoring: LL[]; medicine: LL[] };
const d = (eatMore: LL[], limit: LL[], avoid: LL[], cooking: LL[], monitoring: LL[], medicine: LL[] = []): Detail => ({ eatMore, limit, avoid, cooking, monitoring, medicine });

/** Part F.1 written in full. Key = rule-set code. */
export const RULE_DETAIL: Record<string, { title: LL; detail: Detail; redFlags?: LL[]; doctorWhen?: LL; sources: ReturnType<typeof S>[]; exercise?: LL[] }> = {
  DIABETES_T2: {
    title: l('Type 2 diabetes', 'টাইপ ২ ডায়াবেটিস'),
    detail: d(
      [l('Plate method: half vegetables (bottle gourd, bitter gourd, okra, leafy greens)', 'প্লেট পদ্ধতি: অর্ধেক সবজি (লাউ, করলা, ঢেঁড়স, শাক)'), l('A quarter protein: fish, egg, dal, chicken', 'সিকিভাগ প্রোটিন: মাছ, ডিম, ডাল, মুরগি'), l('Whole-wheat roti, dal, nuts', 'লাল আটার রুটি, ডাল, বাদাম'), l('Whole fruit in small portions: guava, apple, jam', 'গোটা ফল অল্প করে: পেয়ারা, আপেল, জাম')],
      [l('Rice: about one cup cooked per meal', 'ভাত: প্রতি বেলায় রান্না করা প্রায় এক কাপ'), l('Potato', 'আলু'), l('Ripe mango, banana, lychee', 'পাকা আম, কলা, লিচু'), l('Oil', 'তেল')],
      [l('Sugar in tea', 'চায়ে চিনি'), l('Sweets: roshogolla, jilapi', 'মিষ্টি, রসগোল্লা, জিলাপি'), l('Soft drinks and packaged juice', 'কোমল পানীয় ও প্যাকেট জুস'), l('Fried snacks: singara, puri', 'ভাজা নাস্তা: শিঙাড়া, পুরি'), l('White bread and biscuits', 'সাদা পাউরুটি ও বিস্কুট')],
      [l('Boil, steam or cook as a light curry; measure oil with a spoon', 'সেদ্ধ, ভাপ বা হালকা ঝোল; তেল চামচ মেপে দিন'), l('Eat vegetables and protein first, rice last', 'আগে সবজি ও প্রোটিন, শেষে ভাত')],
      [l('Sugar log (fasting and two hours after a meal) if you have a meter', 'মিটার থাকলে সুগার লিখুন (খালি পেটে ও খাওয়ার দুই ঘণ্টা পরে)'), l('Check your feet every day', 'প্রতিদিন পা দেখে নিন'), l('On insulin: carry sugar, check before exercise', 'ইনসুলিন নিলে: সাথে চিনি রাখুন, ব্যায়ামের আগে সুগার মাপুন')],
      [l('Take medicines at the times your doctor set; do not skip meals after them', 'ডাক্তারের দেওয়া সময়ে ওষুধ নিন; ওষুধের পর খাবার বাদ দেবেন না')],
    ),
    redFlags: [l('Shaking, sweating or confusion (low sugar): take sugar now and get help', 'কাঁপুনি, ঘাম বা ঘোর লাগা (সুগার কমে যাওয়া): এখনই চিনি খান, সাহায্য নিন'), l('Very high sugar with vomiting or fast breathing: hospital now', 'সুগার খুব বেশি, সাথে বমি বা দ্রুত শ্বাস: এখনই হাসপাতালে')],
    doctorWhen: l('Sugar stays high for several days, a foot wound does not heal, or vision changes.', 'কয়েক দিন সুগার বেশি থাকলে, পায়ের ক্ষত না শুকালে বা চোখে দেখায় পরিবর্তন হলে।'),
    sources: [WHO.diabetes, WHO.diet, NHS('Type 2 diabetes, food and keeping active', 'type-2-diabetes/food-and-keeping-active')],
  },
  HYPERTENSION: {
    title: l('High blood pressure', 'উচ্চ রক্তচাপ'),
    detail: d(
      [l('Vegetables and fruit', 'সবজি ও ফল'), l('Dal, fish', 'ডাল, মাছ'), l('Low-fat milk or yogurt', 'কম ফ্যাটের দুধ বা দই')],
      [l('Salt under 5 g a day (about one teaspoon, all sources)', 'লবণ দিনে ৫ গ্রামের কম (সব মিলিয়ে প্রায় এক চা-চামচ)'), l('Red meat', 'লাল মাংস')],
      [l('Extra raw salt on rice', 'ভাতে কাঁচা লবণ'), l('Pickle, dried fish', 'আচার, শুঁটকি'), l('Chanachur, instant noodles, processed meat', 'চানাচুর, ইনস্ট্যান্ট নুডলস, প্রসেসড মাংস'), l('Jorda (tobacco)', 'জর্দা')],
      [l('Cook with less salt; add lemon, coriander or green chilli for taste', 'কম লবণে রান্না; স্বাদের জন্য লেবু, ধনেপাতা বা কাঁচা মরিচ'), l('Keep the salt pot off the table', 'টেবিলে লবণের কৌটা রাখবেন না')],
      [l('Blood pressure log twice a week, or as your doctor says', 'সপ্তাহে দুবার প্রেশার লিখুন, বা ডাক্তার যেমন বলেন'), l('Potassium-rich foods only if you have no kidney disease', 'কিডনির রোগ না থাকলে তবেই পটাশিয়ামসমৃদ্ধ খাবার')],
      [l('Take pressure medicine every day, also on days you feel fine', 'প্রেশারের ওষুধ প্রতিদিন, ভালো লাগলেও')],
    ),
    redFlags: [l('Severe headache, chest pain, weakness on one side or trouble speaking: hospital now', 'তীব্র মাথাব্যথা, বুকে ব্যথা, এক পাশ দুর্বল বা কথা জড়ানো: এখনই হাসপাতালে')],
    doctorWhen: l('Readings stay above the level your doctor set.', 'ডাক্তারের বলা সীমার উপরে প্রেশার থাকলে।'),
    exercise: [l('Avoid heavy lifts with held breath; breathe out as you push', 'শ্বাস আটকে ভারী ওজন তুলবেন না; ঠেলার সময় শ্বাস ছাড়ুন')],
    sources: [WHO.bp, WHO.salt, NHS('High blood pressure', 'high-blood-pressure')],
  },
  HEART_DISEASE: {
    title: l('Heart disease', 'হৃদরোগ'),
    detail: d(
      [l('Fish twice a week', 'সপ্তাহে দুবার মাছ'), l('Oats, dal, vegetables', 'ওটস, ডাল, সবজি'), l('Nuts in small amounts', 'অল্প বাদাম'), l('Mustard or soybean oil in small amounts', 'সরিষা বা সয়াবিন তেল অল্প')],
      [l('Ghee, butter, fatty red meat', 'ঘি, মাখন, চর্বিযুক্ত লাল মাংস'), l('Egg yolks as your doctor advises', 'ডিমের কুসুম ডাক্তারের পরামর্শমতো'), l('Salt', 'লবণ')],
      [l('Dalda / vanaspati', 'ডালডা/বনস্পতি'), l('Deep-fried food', 'ডুবো তেলে ভাজা'), l('Bakery items with trans fat', 'ট্রান্স ফ্যাটযুক্ত বেকারি খাবার'), l('Smoking, jorda and paan with tobacco', 'ধূমপান, জর্দা ও তামাকসহ পান')],
      [l('Grill, steam or light curry; do not reuse frying oil', 'গ্রিল, ভাপ বা হালকা ঝোল; পোড়া তেল আবার ব্যবহার নয়')],
      [l('Exercise only after your doctor clears it, at a pace where you can still talk', 'ডাক্তারের অনুমতির পর ব্যায়াম, যে গতিতে কথা বলা যায়')],
      [l('Never stop a heart medicine on your own', 'নিজে থেকে হার্টের ওষুধ বন্ধ করবেন না')],
    ),
    redFlags: [l('Chest pain, breathlessness or fainting: stop and go to hospital now (999)', 'বুকে ব্যথা, শ্বাসকষ্ট বা জ্ঞান হারানো: থামুন, এখনই হাসপাতালে (৯৯৯)')],
    doctorWhen: l('New swelling of the feet, breathlessness when lying down, or a racing heartbeat.', 'পা ফোলা, শুলে শ্বাসকষ্ট বা বুক ধড়ফড় নতুন করে হলে।'),
    exercise: [l('Doctor clearance first; talk-test intensity only', 'আগে ডাক্তারের অনুমতি; কথা বলা যায় এমন গতি')],
    sources: [WHO.cvd, WHO.diet, NHS('Coronary heart disease, prevention', 'coronary-heart-disease/prevention')],
  },
  FATTY_LIVER: {
    title: l('Fatty liver', 'ফ্যাটি লিভার'),
    detail: d(
      [l('Vegetables, whole grains', 'সবজি, গোটা শস্য'), l('Fish, dal', 'মাছ, ডাল'), l('Slow, steady weight loss', 'ধীরে ধীরে ওজন কমানো')],
      [l('Rice and sweets portions', 'ভাত ও মিষ্টির পরিমাণ'), l('Oil', 'তেল')],
      [l('Sugary drinks and sweets', 'মিষ্টি পানীয় ও মিষ্টি'), l('Deep-fried food', 'ডুবো তেলে ভাজা'), l('Alcohol', 'অ্যালকোহল')],
      [l('Light curries, measured oil', 'হালকা ঝোল, মাপা তেল')],
      [l('Weight and waist log', 'ওজন ও কোমরের মাপ লিখুন'), l('Cirrhosis or hepatitis: follow only your doctor\'s plan', 'সিরোসিস বা হেপাটাইটিস হলে শুধু ডাক্তারের প্ল্যান')],
    ),
    doctorWhen: l('Yellow eyes or skin, belly swelling, or dark urine.', 'চোখ বা ত্বক হলুদ, পেট ফোলা বা গাঢ় প্রস্রাব হলে।'),
    sources: [NHS('Non-alcoholic fatty liver disease', 'non-alcoholic-fatty-liver-disease'), WHO.obesity],
  },
  CKD: {
    title: l('Chronic kidney disease', 'দীর্ঘমেয়াদি কিডনি রোগ'),
    detail: d(
      [l('A plan set from your doctor\'s stage and lab values', 'ডাক্তারের দেওয়া ধাপ ও রিপোর্ট অনুযায়ী প্ল্যান')],
      [l('Salt', 'লবণ'), l('Protein, as your doctor sets', 'প্রোটিন, ডাক্তার যেমন ঠিক করেন'), l('Potassium: banana, coconut water, potato', 'পটাশিয়াম: কলা, ডাবের পানি, আলু'), l('Phosphorus: cola, processed cheese', 'ফসফরাস: কোলা, প্রসেসড চিজ')],
      [l('Star fruit (kamranga)', 'কামরাঙা'), l('Herbal "kidney cures"', 'ভেষজ "কিডনি সারানোর" ওষুধ'), l('Painkillers without your doctor\'s advice', 'ডাক্তারের পরামর্শ ছাড়া ব্যথার ওষুধ')],
      [l('Cook with little salt; no salt substitutes (they contain potassium)', 'কম লবণে রান্না; লবণের বিকল্প নয় (ওতে পটাশিয়াম থাকে)')],
      [l('Fluid limit if your doctor set one', 'ডাক্তার পানির সীমা দিলে তা মানুন'), l('Enter your doctor\'s limits in the app; it will not guess them', 'ডাক্তারের দেওয়া সীমা অ্যাপে লিখুন; অ্যাপ অনুমান করবে না')],
    ),
    redFlags: [l('Very little urine, swelling with breathlessness, or confusion: hospital now', 'প্রস্রাব খুব কম, শ্বাসকষ্টসহ ফোলা বা ঘোর লাগা: এখনই হাসপাতালে')],
    doctorWhen: l('Before any new medicine, supplement or diet change.', 'নতুন কোনো ওষুধ, সাপ্লিমেন্ট বা খাবারের পরিবর্তনের আগে।'),
    sources: [NHS('Chronic kidney disease, living with', 'kidney-disease/living-with'), WHO.salt],
  },
  CANCER_TREATMENT: {
    title: l('Cancer (in treatment)', 'ক্যান্সার (চিকিৎসা চলাকালীন)'),
    detail: d(
      [l('Enough calories and protein: egg, fish, dal, milk', 'যথেষ্ট ক্যালরি ও প্রোটিন: ডিম, মাছ, ডাল, দুধ'), l('Small, frequent meals', 'অল্প অল্প করে বারবার খাওয়া')],
      [l('Strong smells and spices when you feel sick', 'বমি ভাব হলে কড়া গন্ধ ও মসলা')],
      [l('Raw or undercooked food', 'কাঁচা বা আধাসেদ্ধ খাবার'), l('Street food and unpasteurised milk while immunity is low', 'রোগ প্রতিরোধ কম থাকলে রাস্তার খাবার ও কাঁচা দুধ'), l('Alcohol', 'অ্যালকোহল'), l('Any "cancer-curing" diet or supplement your oncologist has not approved', 'অনকোলজিস্টের অনুমতি ছাড়া কোনো "ক্যান্সার সারানোর" ডায়েট বা সাপ্লিমেন্ট')],
      [l('Cook everything well; wash hands, fruit and vegetables', 'সব ভালোভাবে রান্না; হাত, ফল ও সবজি ধুয়ে নিন')],
      [l('Weigh yourself every week', 'প্রতি সপ্তাহে ওজন মাপুন')],
    ),
    redFlags: [l('Fever during chemotherapy: call your hospital now', 'কেমোথেরাপির সময় জ্বর: এখনই হাসপাতালে যোগাযোগ করুন')],
    doctorWhen: l('You cannot eat or drink for a day, or you are losing weight.', 'এক দিন কিছু খেতে বা পান করতে না পারলে, বা ওজন কমতে থাকলে।'),
    sources: [NHS('Chemotherapy, side effects', 'chemotherapy/side-effects'), WHO.diet],
  },
  GERD: {
    title: l('Gastric, ulcer, reflux', 'গ্যাস্ট্রিক, আলসার, বুক জ্বালা'),
    detail: d(
      [l('Small meals, early dinner', 'অল্প অল্প খাবার, আগে রাতের খাবার'), l('Curd, soft rice', 'দই, নরম ভাত')],
      [l('Tea and coffee', 'চা ও কফি'), l('Spicy and oily curries', 'ঝাল ও তেলের তরকারি')],
      [l('Eating late at night and lying down after meals', 'রাতে দেরিতে খাওয়া ও খেয়েই শুয়ে পড়া'), l('Smoking', 'ধূমপান')],
      [l('Less chilli and oil; boil or steam', 'মরিচ ও তেল কম; সেদ্ধ বা ভাপ')],
      [l('Note which foods bring the burning on', 'কোন খাবারে জ্বালা বাড়ে লিখে রাখুন')],
    ),
    redFlags: [l('Black stool or vomiting blood: hospital now', 'কালো পায়খানা বা রক্তবমি: এখনই হাসপাতালে')],
    doctorWhen: l('It keeps coming back, or you lose weight without trying.', 'বারবার হলে, বা চেষ্টা ছাড়াই ওজন কমলে।'),
    sources: [NHS('Heartburn and acid reflux', 'heartburn-and-acid-reflux'), NHS('Indigestion', 'indigestion')],
  },
  ANEMIA: {
    title: l('Anaemia', 'রক্তস্বল্পতা'),
    detail: d(
      [l('Iron foods: red amaranth, taro leaves, liver, meat, dal', 'আয়রনের খাবার: লাল শাক, কচু শাক, কলিজা, মাংস, ডাল'), l('With vitamin C fruit: guava, lemon', 'সাথে ভিটামিন সি ফল: পেয়ারা, লেবু')],
      [l('Tea with meals', 'খাবারের সাথে চা')], [],
      [l('Squeeze lemon over dal and greens', 'ডাল ও শাকে লেবু চিপে নিন')],
      [l('Note tiredness and breathlessness', 'ক্লান্তি ও শ্বাসকষ্ট লিখে রাখুন')],
      [l('Iron tablets as prescribed, not with tea or milk', 'আয়রন ট্যাবলেট প্রেসক্রিপশনমতো, চা বা দুধের সাথে নয়')],
    ),
    doctorWhen: l('Very tired, breathless or dizzy, or heavy periods.', 'খুব ক্লান্তি, শ্বাসকষ্ট বা মাথা ঘোরা, বা মাসিকে বেশি রক্তপাত হলে।'),
    sources: [WHO.anaemia, NHS('Iron deficiency anaemia', 'iron-deficiency-anaemia')],
  },
  HYPOTHYROID: {
    title: l('Hypothyroid', 'হাইপোথাইরয়েড'),
    detail: d(
      [l('A normal balanced diet', 'স্বাভাবিক সুষম খাবার')],
      [l('Soy, and calcium or iron tablets, close to the thyroid tablet', 'থাইরয়েডের ট্যাবলেটের কাছাকাছি সময়ে সয়া, ক্যালসিয়াম বা আয়রন ট্যাবলেট')], [], [],
      [l('Blood test as your doctor schedules', 'ডাক্তারের সময়মতো রক্ত পরীক্ষা')],
      [l('Thyroid tablet on an empty stomach as prescribed; the gap before breakfast is the one your doctor set', 'থাইরয়েডের ট্যাবলেট খালি পেটে, প্রেসক্রিপশনমতো; নাস্তার আগে ডাক্তারের বলা বিরতি')],
    ),
    doctorWhen: l('Tiredness, weight change or feeling cold gets worse.', 'ক্লান্তি, ওজনের পরিবর্তন বা শীত লাগা বাড়লে।'),
    sources: [NHS('Underactive thyroid, treatment', 'underactive-thyroid-hypothyroidism/treatment')],
  },
  GOUT: {
    title: l('Gout', 'গেঁটে বাত'),
    detail: d(
      [l('Water', 'পানি'), l('Vegetables', 'সবজি'), l('Low-fat milk', 'কম ফ্যাটের দুধ')],
      [l('Red meat, organ meat', 'লাল মাংস, কলিজা-মগজ'), l('Some seafood', 'কিছু সামুদ্রিক খাবার')],
      [l('Sugary drinks', 'মিষ্টি পানীয়'), l('Alcohol', 'অ্যালকোহল')], [],
      [l('Pain flare log', 'ব্যথা বাড়ার দিন লিখুন')],
    ),
    doctorWhen: l('A joint turns hot, swollen and very painful, or you have fever with it.', 'গিঁট গরম, ফোলা ও খুব ব্যথা হলে, বা সাথে জ্বর থাকলে।'),
    sources: [NHS('Gout', 'gout')],
  },
  PCOS: {
    title: l('PCOS', 'পিসিওএস'),
    detail: d(
      [l('Low-GI foods', 'কম জিআই খাবার'), l('Protein at each meal', 'প্রতি বেলায় প্রোটিন')],
      [l('Sweets, refined flour', 'মিষ্টি, ময়দা')], [l('Sugary drinks', 'মিষ্টি পানীয়')], [],
      [l('Cycle log', 'মাসিকের হিসাব'), l('Weight', 'ওজন')],
    ),
    doctorWhen: l('Periods stop for three months, or you are trying to conceive.', 'তিন মাস মাসিক বন্ধ থাকলে, বা সন্তান নিতে চাইলে।'),
    sources: [NHS('Polycystic ovary syndrome, treatment', 'polycystic-ovary-syndrome-pcos/treatment')],
  },
  OBESITY: {
    title: l('Overweight', 'বাড়তি ওজন'),
    detail: d(
      [l('Vegetables, protein, water', 'সবজি, প্রোটিন, পানি')],
      [l('Portions, oil, snacks', 'খাবারের পরিমাণ, তেল, নাস্তা')], [l('Sugary drinks', 'মিষ্টি পানীয়')],
      [l('Smaller plate; vegetables first', 'ছোট প্লেট; আগে সবজি')],
      [l('At most half a kilo a week', 'সপ্তাহে সর্বোচ্চ আধা কেজি')],
    ),
    sources: [WHO.obesity, WHO.diet, WHO.activity],
  },
  UNDERWEIGHT: {
    title: l('Underweight', 'কম ওজন'),
    detail: d(
      [l('Energy-dense healthy foods: egg, milk, nuts, banana, khichuri', 'পুষ্টিকর শক্তির খাবার: ডিম, দুধ, বাদাম, কলা, খিচুড়ি')], [], [l('Skipping meals', 'বেলা বাদ দেওয়া')], [],
      [l('Weight every two weeks', 'দুই সপ্তাহে একবার ওজন')],
    ),
    doctorWhen: l('You have lost your appetite or weight without a reason.', 'কারণ ছাড়া খিদে বা ওজন কমে গেলে।'),
    sources: [S('NHS: Advice for underweight adults', 'https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/advice-for-underweight-adults/'), WHO.diet],
  },
};

/** Vitamin A (µg RAE) and omega-3 (g) per 100 g, from the Bangladesh FCT (2013) and USDA FoodData Central. Matched by id prefix, so cooked forms inherit. */
const VIT_A: [RegExp, number][] = [
  [/^mola/, 2500], [/^dhela/, 900], [/^(beef|mutton)-liver/, 5000], [/^liver-chicken/, 3300], [/^gajor|carrot/, 835], [/^mishti-kumra/, 370], [/^palongshak/, 470], [/^lalshak/, 480],
  [/^kochu-shak/, 420], [/^puishak/, 300], [/^kolmishak/, 315], [/^data-shak/, 250], [/^mula-shak/, 280], [/^lau-shak/, 200], [/^kumra-shak/, 190], [/^sajna-pata/, 378], [/^dhonepata/, 337],
  [/^helencha|^thankuni|^notey-shak|^bothua-shak|^shorisha-shak|^methi-shak/, 250], [/^(dim|egg)(-|$)/, 160], [/^ghee/, 840], [/^butter|^makhon/, 684], [/^aam(-|$)/, 54], [/^pepe-paka|^papaya/, 47],
  [/^milk-cow|^milk-buffalo|^milk-goat|^milk-uht|^doi(-|$)/, 46], [/^tomato/, 42], [/^chela|^darkina|^kachki|^puti/, 300],
];
const OMEGA3: [RegExp, number][] = [[/^hilsa|^ilish/, 1.5], [/^sardine/, 1.5], [/^salmon/, 2], [/^tuna/, 0.3], [/^rupchanda/, 0.5], [/^pangas/, 0.4], [/^rui|^katla|^mrigel/, 0.3], [/^koi/, 0.4], [/^surma|^koral/, 0.6], [/^tishi|flax/, 22], [/^akhrot|walnut/, 9]];

type G = { id: string; title: LL; icon: string; order: number; hospital: LL[]; homeCare: LL[]; food: LL[]; doctorWhen: LL[]; doctorAfterDays: number; watchDays: number; softDishes: string[]; sources: ReturnType<typeof S>[] };
/** Part F.7. No guide names a disease for the person or a dose; hospital signs come first in every guide. */
export const CARE_GUIDES: G[] = [
  {
    id: 'fever', title: l('Fever', 'জ্বর'), icon: 'thermometer', order: 1, doctorAfterDays: 3, watchDays: 2, softDishes: ['chicken-soup', 'khichuri', 'dal-light', 'fruit-bowl', 'oats-khichuri'],
    hospital: [l('Severe belly pain, or vomiting again and again', 'তীব্র পেট ব্যথা, বা বারবার বমি'), l('Bleeding from the nose or gums, blood in vomit or stool, or black stool', 'নাক বা মাড়ি থেকে রক্ত, বমি বা পায়খানায় রক্ত, বা কালো পায়খানা'), l('No urine for 6 hours', '৬ ঘণ্টা প্রস্রাব না হওয়া'), l('Confusion or unusual drowsiness', 'ঘোর লাগা বা অস্বাভাবিক ঝিমুনি'), l('Trouble breathing, or a fit', 'শ্বাসকষ্ট বা খিঁচুনি'), l('Stiff neck with a rash', 'ঘাড় শক্ত, সাথে র‍্যাশ')],
    homeCare: [l('Rest.', 'বিশ্রাম নিন।'), l('Drink enough that your urine stays light.', 'এতটা পানি পান করুন যাতে প্রস্রাব হালকা রঙের থাকে।'), l('Sponge with lukewarm water and wear thin clothes.', 'কুসুম গরম পানিতে গা মুছুন, পাতলা কাপড় পরুন।'), l('In Bangladesh, the health directorate (DGHS) advises a dengue test when fever appears.', 'বাংলাদেশে জ্বর হলে স্বাস্থ্য অধিদপ্তর (DGHS) ডেঙ্গু পরীক্ষার পরামর্শ দেয়।'), l('For fever and pain, only paracetamol unless a doctor says otherwise: no aspirin, ibuprofen or other painkillers. Take it only as the label or your pharmacist says.', 'জ্বর ও ব্যথায় ডাক্তার অন্য কিছু না বললে শুধু প্যারাসিটামল: অ্যাসপিরিন, আইবুপ্রোফেন বা অন্য ব্যথার ওষুধ নয়। প্যাকেটের নির্দেশ বা ফার্মাসিস্টের কথামতো নিন।'), l('The risky time with dengue often comes as the fever goes down, so I will keep asking for 2 days after it ends.', 'ডেঙ্গুতে ঝুঁকির সময় প্রায়ই জ্বর নামার পর আসে, তাই জ্বর ছাড়ার পরও ২ দিন আমি খোঁজ নেব।')],
    food: [l('ORS (orsaline), green coconut water, fruit juice, soup', 'খাবার স্যালাইন (ওরস্যালাইন), ডাবের পানি, ফলের রস, স্যুপ'), l('Normal food in small meals', 'স্বাভাবিক খাবার, অল্প অল্প করে')],
    doctorWhen: [l('Fever for more than 3 days', 'জ্বর ৩ দিনের বেশি'), l('40°C or higher', '৪০°সে বা তার বেশি'), l('A long-term illness, pregnancy, or age over 65', 'দীর্ঘমেয়াদি অসুখ, গর্ভাবস্থা বা বয়স ৬৫-র বেশি'), l('A baby under 3 months with 38°C or higher: the same day', '৩ মাসের কম বয়সী শিশুর ৩৮°সে বা বেশি জ্বর: সেদিনই')],
    sources: [NHS('Fever in adults', 'fever-in-adults'), S('CDC: Dengue clinical care', 'https://www.cdc.gov/dengue/hcp/clinical-care/'), S('Dhaka Tribune: DGHS dengue advice, when to go to hospital', 'https://www.dhakatribune.com/bangladesh/320588/dengue-when-to-go-to-hospital')],
  },
  {
    id: 'diarrhoea', title: l('Loose stool and vomiting', 'পাতলা পায়খানা ও বমি'), icon: 'droplets', order: 2, doctorAfterDays: 7, watchDays: 0, softDishes: ['khichuri', 'dal-light', 'fish-light-jhol', 'chira-doi', 'dal-bhat'],
    hospital: [l('Blood in the stool', 'পায়খানায় রক্ত'), l('Cannot keep any fluid down', 'কোনো তরলই পেটে থাকছে না'), l('Very little or no urine', 'প্রস্রাব খুব কম বা বন্ধ'), l('Drowsy, confused or fainting', 'ঝিমুনি, ঘোর লাগা বা জ্ঞান হারানো'), l('Diabetes with repeated vomiting', 'ডায়াবেটিস, সাথে বারবার বমি')],
    homeCare: [l('Mix ORS exactly as the packet says. Drink it after each loose stool, in the amount the packet or a health worker advises.', 'প্যাকেটের নির্দেশমতো খাবার স্যালাইন বানান। প্রতিবার পাতলা পায়খানার পর প্যাকেট বা স্বাস্থ্যকর্মীর বলা পরিমাণে পান করুন।'), l('If vomiting, take small sips.', 'বমি হলে অল্প অল্প চুমুক দিন।'), l('Wash hands; do not cook for others until 2 days after it stops.', 'হাত ধোন; বন্ধ হওয়ার ২ দিন পর পর্যন্ত অন্যের জন্য রান্না করবেন না।'), l('Children: keep breastfeeding and feeding; zinc for 10 to 14 days as a health worker advises (WHO).', 'শিশু: বুকের দুধ ও খাবার চালিয়ে যান; স্বাস্থ্যকর্মীর পরামর্শে ১০-১৪ দিন জিংক (WHO)।'), l('No anti-diarrhoea medicine for children under 12.', '১২ বছরের কম শিশুকে পায়খানা বন্ধের ওষুধ নয়।')],
    food: [l('Keep eating: rice, jau, khichuri, banana, dal, soft fish', 'খাওয়া চালিয়ে যান: ভাত, জাউ, খিচুড়ি, কলা, ডাল, নরম মাছ'), l('Avoid oily and very spicy food', 'তেল ও বেশি ঝাল বাদ দিন')],
    doctorWhen: [l('Loose stool for more than 7 days, or vomiting for more than 2 days', 'পাতলা পায়খানা ৭ দিনের বেশি, বা বমি ২ দিনের বেশি'), l('Still dry after ORS: dark or little urine, dizzy', 'স্যালাইনের পরও পানিশূন্যতা: গাঢ় বা কম প্রস্রাব, মাথা ঘোরা'), l('An older person, or a long-term illness', 'বয়স্ক মানুষ, বা দীর্ঘমেয়াদি অসুখ')],
    sources: [S('WHO: Diarrhoeal disease', 'https://www.who.int/news-room/fact-sheets/detail/diarrhoeal-disease'), S('WHO: Zinc supplementation in the management of diarrhoea', 'https://www.who.int/tools/elena/bbc/zinc-diarrhoea'), NHS('Diarrhoea and vomiting', 'diarrhoea-and-vomiting')],
  },
  {
    id: 'cold', title: l('Cold, cough, sore throat', 'সর্দি, কাশি, গলা ব্যথা'), icon: 'wind', order: 3, doctorAfterDays: 10, watchDays: 0, softDishes: ['chicken-soup', 'thai-soup', 'dal-bhat', 'fruit-bowl', 'khichuri'],
    hospital: [l('Hard or fast breathing', 'কষ্ট করে বা দ্রুত শ্বাস'), l('Chest pain', 'বুকে ব্যথা'), l('Coughing up blood', 'কাশির সাথে রক্ত'), l('Lips turning blue', 'ঠোঁট নীল হয়ে যাওয়া')],
    homeCare: [l('Rest and drink plenty of water; breathe in steam.', 'বিশ্রাম নিন, প্রচুর পানি পান করুন; গরম পানির ভাপ নিন।'), l('Adults can gargle with warm salt water.', 'বড়রা কুসুম গরম লবণ-পানিতে গড়গড়া করতে পারেন।'), l('Warm water with lemon and honey (no honey for babies under 1).', 'কুসুম গরম পানিতে লেবু ও মধু (১ বছরের কম শিশুকে মধু নয়)।'), l('Antibiotics do not help a cold. It usually gets better in 1 to 2 weeks.', 'সর্দিতে অ্যান্টিবায়োটিক কাজ করে না। সাধারণত ১-২ সপ্তাহে সেরে যায়।')],
    food: [l('Warm soup, rice and dal', 'গরম স্যুপ, ভাত-ডাল'), l('Fruit with vitamin C: guava, lemon, amloki', 'ভিটামিন সি ফল: পেয়ারা, লেবু, আমলকি')],
    doctorWhen: [l('No better after 10 days', '১০ দিনেও না কমলে'), l('Cough for more than 3 weeks', 'কাশি ৩ সপ্তাহের বেশি'), l('Fever for more than 3 days', 'জ্বর ৩ দিনের বেশি'), l('A long-term illness', 'দীর্ঘমেয়াদি অসুখ থাকলে')],
    sources: [NHS('Common cold', 'common-cold')],
  },
  {
    id: 'gastric', title: l('Gastric, heartburn', 'গ্যাস্ট্রিক, বুক জ্বালা'), icon: 'flame', order: 4, doctorAfterDays: 7, watchDays: 0, softDishes: ['chira-doi', 'dal-light', 'mixed-sobji', 'fish-light-jhol', 'oats-khichuri'],
    hospital: [l('Vomiting blood, or vomit like coffee grounds', 'রক্তবমি, বা কফির গুঁড়ার মতো বমি'), l('Black, tarry stool', 'কালো আলকাতরার মতো পায়খানা'), l('Chest pain with sweating or breathlessness (it could be the heart)', 'বুকে ব্যথা, সাথে ঘাম বা শ্বাসকষ্ট (হার্টের সমস্যা হতে পারে)')],
    homeCare: [l('Smaller, more frequent meals.', 'অল্প অল্প করে বারবার খান।'), l('Less tea, coffee and cola.', 'চা, কফি ও কোলা কমান।'), l('Nothing to eat 3 to 4 hours before bed; raise the head of the bed.', 'ঘুমের ৩-৪ ঘণ্টা আগে কিছু খাবেন না; বিছানার মাথার দিক উঁচু করুন।'), l('Avoid rich, spicy and fatty food. Ibuprofen and aspirin can make it worse.', 'ভারী, ঝাল ও চর্বিযুক্ত খাবার বাদ দিন। আইবুপ্রোফেন ও অ্যাসপিরিন সমস্যা বাড়াতে পারে।'), l('A pharmacist can suggest a medicine.', 'ফার্মাসিস্ট ওষুধের পরামর্শ দিতে পারেন।')],
    food: [l('Soft rice, curd, papaya, bottle gourd, boiled vegetables', 'নরম ভাত, দই, পেঁপে, লাউ, সেদ্ধ সবজি')],
    doctorWhen: [l('It keeps coming back, or the pain is severe', 'বারবার হলে, বা ব্যথা তীব্র হলে'), l('Weight loss without trying', 'চেষ্টা ছাড়াই ওজন কমলে'), l('Food sticking when you swallow, or vomiting again and again', 'গিলতে খাবার আটকে গেলে, বা বারবার বমি হলে'), l('Age 55 or over with new symptoms', 'বয়স ৫৫ বা বেশি, নতুন করে উপসর্গ')],
    sources: [NHS('Indigestion', 'indigestion')],
  },
  {
    id: 'headache', title: l('Headache', 'মাথাব্যথা'), icon: 'brain', order: 5, doctorAfterDays: 3, watchDays: 0, softDishes: [],
    hospital: [l('A sudden, extremely painful headache', 'হঠাৎ অসহ্য তীব্র মাথাব্যথা'), l('After a head injury', 'মাথায় আঘাতের পর'), l('With weakness or numbness, trouble speaking, loss of vision, confusion or fainting', 'সাথে দুর্বলতা বা অবশ ভাব, কথা জড়ানো, দেখতে না পাওয়া, ঘোর লাগা বা জ্ঞান হারানো'), l('With high fever, a stiff neck or a rash', 'সাথে বেশি জ্বর, ঘাড় শক্ত বা র‍্যাশ')],
    homeCare: [l('Rest in a quiet room and drink water.', 'নিরিবিলি ঘরে বিশ্রাম নিন, পানি পান করুন।'), l('Eat at regular times, cut screen time, and sleep at your usual time.', 'সময়মতো খান, স্ক্রিন কম দেখুন, রোজকার সময়ে ঘুমান।'), l('Painkillers on too many days can themselves cause headaches.', 'বেশি দিন ব্যথার ওষুধ খেলে তাতেই মাথাব্যথা হতে পারে।')],
    food: [l('Regular meals and water', 'নিয়মিত খাবার ও পানি'), l('Less tea and coffee late in the day', 'বিকেলের পর চা-কফি কম')],
    doctorWhen: [l('It keeps coming back', 'বারবার হলে'), l('Painkillers do not help, or it gets worse', 'ব্যথার ওষুধে না কমলে, বা বাড়তে থাকলে'), l('With eye or vision problems', 'সাথে চোখ বা দেখার সমস্যা'), l('Worse with coughing, sneezing or bending', 'কাশি, হাঁচি বা নিচু হলে বাড়লে')],
    sources: [NHS('Headaches', 'headaches')],
  },
  {
    id: 'other', title: l('Something else', 'অন্য কিছু'), icon: 'stethoscope', order: 9, doctorAfterDays: 2, watchDays: 0, softDishes: ['khichuri', 'chicken-soup', 'dal-light'],
    hospital: [l('Chest pain, trouble breathing, fainting or confusion', 'বুকে ব্যথা, শ্বাসকষ্ট, জ্ঞান হারানো বা ঘোর লাগা'), l('Heavy bleeding, or a fit', 'বেশি রক্তপাত, বা খিঁচুনি'), l('Severe pain that does not ease', 'তীব্র ব্যথা যা কমছে না')],
    homeCare: [l('Rest, drink water and eat light food.', 'বিশ্রাম নিন, পানি পান করুন, হালকা খাবার খান।'), l('I cannot tell what this is. A doctor or pharmacist can.', 'এটা কী, আমি বলতে পারি না। ডাক্তার বা ফার্মাসিস্ট পারবেন।')],
    food: [l('Soft, home-cooked food and plenty of fluids', 'ঘরে রান্না নরম খাবার ও প্রচুর তরল')],
    doctorWhen: [l('No better in 2 days, or you are worried', '২ দিনে না কমলে, বা চিন্তা হলে')],
    sources: [S('NHS: When to call 999', 'https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/')],
  },
];

export async function seedHealth(db: any) {
  // 1. Condition rule sets: live from launch, written detail added once, reviewer edits kept.
  const rules = await db.conditionRule.findMany();
  for (const [code, r] of Object.entries(RULE_DETAIL)) {
    const cur = rules.find((x: any) => x.condition === code);
    const food = { ...(cur?.food ?? { avoid: [], limit: [], prefer: [] }) };
    if (!cur) {
      await db.conditionRule.create({ data: { id: code.toLowerCase().replace(/_/g, '-'), condition: code, title: r.title, food: { ...food, detail: r.detail }, exercise: { notes: r.exercise ?? [] }, redFlags: r.redFlags ?? [], doctorWhen: r.doctorWhen ?? null, sources: r.sources, safetyLevel: 'AMBER', status: 'PUBLISHED' } });
      continue;
    }
    if (food.detail) continue;
    await db.conditionRule.update({ where: { id: cur.id }, data: { food: { ...food, detail: r.detail }, ...(Array.isArray(cur.sources) && cur.sources.length ? {} : { sources: r.sources }), ...(Array.isArray(cur.redFlags) && cur.redFlags.length ? {} : { redFlags: r.redFlags ?? [] }), ...(cur.doctorWhen ? {} : { doctorWhen: r.doctorWhen ?? null }) } });
  }
  // Part F.1: rule sets are the live safety limits from day one; review audits them after publish and does not block launch.
  await db.conditionRule.updateMany({ where: { status: 'DRAFT', reviewedById: null }, data: { status: 'PUBLISHED' } });

  // 2. Vitamin A and omega-3 for the benefit tags (only where the food has no value yet).
  const foods = await db.foodItem.findMany({ select: { id: true, per100g: true } });
  for (const f of foods) {
    const n = { ...((f.per100g as Record<string, number>) ?? {}) };
    const a = VIT_A.find(([re]) => re.test(f.id))?.[1], o = OMEGA3.find(([re]) => re.test(f.id))?.[1];
    let touched = false;
    if (a != null && n.vitA == null) { n.vitA = a; touched = true; }
    if (o != null && n.omega3 == null) { n.omega3 = o; touched = true; }
    if (touched) await db.foodItem.update({ where: { id: f.id }, data: { per100g: n } });
  }

  // 3. Sick-day care guides (create-only).
  for (const g of CARE_GUIDES) await db.careGuide.upsert({ where: { id: g.id }, create: g, update: {} });
}
