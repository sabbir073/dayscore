import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';


/**
 * M49 (Master F.4). Two things:
 * 1. The registered medicine list of Bangladesh (DGDA drug registry, read from the DGHS terminology server
 *    tr.ocl.dghs.gov.bd, source MoHFW/DGDA-Drugs). Imported once from server/data/drugs/dgda.tsv.gz; see its README.
 * 2. Plain "what it is for" lines for common generics. One short line each, no dose, no instruction. They are live
 *    from launch and wait for the medical reviewer's audit in admin (reviewedAt stays empty until then).
 */
const g = (key: string, en: string, bn: string, usesEn: string, usesBn: string, cautionEn = '', cautionBn = '') => ({ key, name: { en, bn }, uses: { en: usesEn, bn: usesBn }, caution: cautionEn ? { en: cautionEn, bn: cautionBn } : null });

export const GENERICS = [
  g('paracetamol', 'Paracetamol', 'প্যারাসিটামল', 'Used for fever and mild to moderate pain.', 'জ্বর ও হালকা থেকে মাঝারি ব্যথায় ব্যবহার হয়।', 'Other cold and pain medicines may also contain paracetamol.', 'সর্দি ও ব্যথার অন্য ওষুধেও প্যারাসিটামল থাকতে পারে।'),
  g('ibuprofen', 'Ibuprofen', 'আইবুপ্রোফেন', 'A pain and swelling medicine (NSAID).', 'ব্যথা ও ফোলা কমানোর ওষুধ (এনএসএআইডি)।', 'Can upset the stomach and is not advised in dengue fever.', 'পেটে সমস্যা করতে পারে; ডেঙ্গু জ্বরে এটি নিষেধ করা হয়।'),
  g('naproxen', 'Naproxen', 'ন্যাপ্রোক্সেন', 'A pain and swelling medicine (NSAID).', 'ব্যথা ও ফোলা কমানোর ওষুধ (এনএসএআইডি)।', 'Can upset the stomach.', 'পেটে সমস্যা করতে পারে।'),
  g('diclofenac', 'Diclofenac', 'ডাইক্লোফেনাক', 'A pain and swelling medicine (NSAID).', 'ব্যথা ও ফোলা কমানোর ওষুধ (এনএসএআইডি)।', 'Can upset the stomach.', 'পেটে সমস্যা করতে পারে।'),
  g('aceclofenac', 'Aceclofenac', 'এসিক্লোফেনাক', 'A pain and swelling medicine (NSAID).', 'ব্যথা ও ফোলা কমানোর ওষুধ (এনএসএআইডি)।'),
  g('ketorolac', 'Ketorolac', 'কিটোরোলাক', 'A strong pain medicine (NSAID) for short use.', 'অল্প দিনের জন্য শক্তিশালী ব্যথার ওষুধ (এনএসএআইডি)।'),
  g('aspirin', 'Aspirin', 'অ্যাসপিরিন', 'In low strength it is used to help prevent blood clots; also a pain medicine.', 'কম মাত্রায় রক্ত জমাট বাঁধা ঠেকাতে ব্যবহার হয়; ব্যথার ওষুধও।', 'Raises the chance of bleeding.', 'রক্তপাতের ঝুঁকি বাড়ায়।'),
  g('clopidogrel', 'Clopidogrel', 'ক্লোপিডোগ্রেল', 'Helps prevent blood clots in heart and stroke care.', 'হৃদরোগ ও স্ট্রোকের চিকিৎসায় রক্ত জমাট বাঁধা ঠেকাতে সাহায্য করে।', 'Raises the chance of bleeding.', 'রক্তপাতের ঝুঁকি বাড়ায়।'),
  g('omeprazole', 'Omeprazole', 'ওমিপ্রাজল', 'Lowers stomach acid; used for acidity, heartburn and ulcers.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক, বুক জ্বালা ও আলসারে ব্যবহার হয়।'),
  g('esomeprazole', 'Esomeprazole', 'ইসোমিপ্রাজল', 'Lowers stomach acid; used for acidity, heartburn and ulcers.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক, বুক জ্বালা ও আলসারে ব্যবহার হয়।'),
  g('pantoprazole', 'Pantoprazole', 'প্যান্টোপ্রাজল', 'Lowers stomach acid; used for acidity, heartburn and ulcers.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক, বুক জ্বালা ও আলসারে ব্যবহার হয়।'),
  g('rabeprazole', 'Rabeprazole', 'র‍্যাবিপ্রাজল', 'Lowers stomach acid; used for acidity, heartburn and ulcers.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক, বুক জ্বালা ও আলসারে ব্যবহার হয়।'),
  g('lansoprazole', 'Lansoprazole', 'ল্যানসোপ্রাজল', 'Lowers stomach acid; used for acidity, heartburn and ulcers.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক, বুক জ্বালা ও আলসারে ব্যবহার হয়।'),
  g('famotidine', 'Famotidine', 'ফ্যামোটিডিন', 'Lowers stomach acid; used for acidity and heartburn.', 'পাকস্থলীর অ্যাসিড কমায়; গ্যাস্ট্রিক ও বুক জ্বালায় ব্যবহার হয়।'),
  g('domperidone', 'Domperidone', 'ডমপেরিডন', 'Used for nausea, vomiting and a bloated stomach.', 'বমি ভাব, বমি ও পেট ফাঁপায় ব্যবহার হয়।'),
  g('ondansetron', 'Ondansetron', 'অনডানসেট্রন', 'Used for nausea and vomiting.', 'বমি ভাব ও বমিতে ব্যবহার হয়।'),
  g('metformin', 'Metformin', 'মেটফরমিন', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।'),
  g('gliclazide', 'Gliclazide', 'গ্লিক্লাজাইড', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।', 'Can cause low blood sugar, mostly when a meal is missed.', 'রক্তে শর্করা কমে যেতে পারে, বিশেষ করে খাবার বাদ পড়লে।'),
  g('glimepiride', 'Glimepiride', 'গ্লিমেপিরাইড', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।', 'Can cause low blood sugar, mostly when a meal is missed.', 'রক্তে শর্করা কমে যেতে পারে, বিশেষ করে খাবার বাদ পড়লে।'),
  g('sitagliptin', 'Sitagliptin', 'সিটাগ্লিপটিন', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।'),
  g('linagliptin', 'Linagliptin', 'লিনাগ্লিপটিন', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।'),
  g('vildagliptin', 'Vildagliptin', 'ভিলডাগ্লিপটিন', 'A diabetes medicine that helps control blood sugar.', 'ডায়াবেটিসের ওষুধ; রক্তে শর্করা নিয়ন্ত্রণে সাহায্য করে।'),
  g('empagliflozin', 'Empagliflozin', 'এমপাগ্লিফ্লোজিন', 'A diabetes medicine; also used in some heart and kidney care.', 'ডায়াবেটিসের ওষুধ; কিছু হৃদরোগ ও কিডনির চিকিৎসাতেও ব্যবহার হয়।'),
  g('dapagliflozin', 'Dapagliflozin', 'ডাপাগ্লিফ্লোজিন', 'A diabetes medicine; also used in some heart and kidney care.', 'ডায়াবেটিসের ওষুধ; কিছু হৃদরোগ ও কিডনির চিকিৎসাতেও ব্যবহার হয়।'),
  g('insulin', 'Insulin', 'ইনসুলিন', 'Used in diabetes to control blood sugar.', 'ডায়াবেটিসে রক্তে শর্করা নিয়ন্ত্রণে ব্যবহার হয়।', 'Can cause low blood sugar.', 'রক্তে শর্করা কমে যেতে পারে।'),
  g('amlodipine', 'Amlodipine', 'অ্যামলোডিপিন', 'A blood pressure medicine.', 'উচ্চ রক্তচাপের ওষুধ।'),
  g('losartan', 'Losartan', 'লোসারটান', 'A blood pressure medicine; also protects the kidneys in some people.', 'উচ্চ রক্তচাপের ওষুধ; কারও কারও কিডনি রক্ষায়ও দেওয়া হয়।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('telmisartan', 'Telmisartan', 'টেলমিসারটান', 'A blood pressure medicine.', 'উচ্চ রক্তচাপের ওষুধ।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('olmesartan', 'Olmesartan', 'ওলমেসারটান', 'A blood pressure medicine.', 'উচ্চ রক্তচাপের ওষুধ।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('valsartan', 'Valsartan', 'ভালসারটান', 'A blood pressure and heart medicine.', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('ramipril', 'Ramipril', 'র‍্যামিপ্রিল', 'A blood pressure and heart medicine.', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('bisoprolol', 'Bisoprolol', 'বিসোপ্রোলল', 'A blood pressure and heart medicine (beta blocker).', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ (বিটা ব্লকার)।'),
  g('atenolol', 'Atenolol', 'অ্যাটেনোলল', 'A blood pressure and heart medicine (beta blocker).', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ (বিটা ব্লকার)।'),
  g('metoprolol', 'Metoprolol', 'মেটোপ্রোলল', 'A blood pressure and heart medicine (beta blocker).', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ (বিটা ব্লকার)।'),
  g('carvedilol', 'Carvedilol', 'কার্ভেডিলল', 'A blood pressure and heart medicine (beta blocker).', 'উচ্চ রক্তচাপ ও হৃদরোগের ওষুধ (বিটা ব্লকার)।'),
  g('hydrochlorothiazide', 'Hydrochlorothiazide', 'হাইড্রোক্লোরোথায়াজাইড', 'A water tablet used for blood pressure.', 'রক্তচাপের জন্য ব্যবহৃত প্রস্রাব বাড়ানোর ওষুধ।'),
  g('furosemide', 'Furosemide', 'ফুরোসেমাইড', 'A water tablet that removes extra fluid from the body.', 'শরীরের বাড়তি পানি বের করার ওষুধ।'),
  g('spironolactone', 'Spironolactone', 'স্পাইরোনোল্যাকটোন', 'A water tablet used in heart, liver and pressure care.', 'হৃদরোগ, লিভার ও রক্তচাপের চিকিৎসায় ব্যবহৃত প্রস্রাব বাড়ানোর ওষুধ।'),
  g('atorvastatin', 'Atorvastatin', 'অ্যাটরভাস্ট্যাটিন', 'Lowers cholesterol.', 'কোলেস্টেরল কমায়।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('rosuvastatin', 'Rosuvastatin', 'রসুভাস্ট্যাটিন', 'Lowers cholesterol.', 'কোলেস্টেরল কমায়।', 'Not for use in pregnancy.', 'গর্ভাবস্থায় ব্যবহারের জন্য নয়।'),
  g('levothyroxine', 'Levothyroxine', 'লেভোথাইরক্সিন', 'Replaces thyroid hormone when the thyroid is underactive.', 'থাইরয়েড কম কাজ করলে থাইরয়েড হরমোনের ঘাটতি পূরণ করে।'),
  g('amoxicillin', 'Amoxicillin', 'অ্যামক্সিসিলিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('azithromycin', 'Azithromycin', 'অ্যাজিথ্রোমাইসিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('ciprofloxacin', 'Ciprofloxacin', 'সিপ্রোফ্লক্সাসিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('levofloxacin', 'Levofloxacin', 'লেভোফ্লক্সাসিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('cefixime', 'Cefixime', 'সেফিক্সিম', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('cefuroxime', 'Cefuroxime', 'সেফুরক্সিম', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('flucloxacillin', 'Flucloxacillin', 'ফ্লুক্লক্সাসিলিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('doxycycline', 'Doxycycline', 'ডক্সিসাইক্লিন', 'An antibiotic for bacterial infections.', 'ব্যাকটেরিয়ার সংক্রমণের অ্যান্টিবায়োটিক।', 'Antibiotics are taken for the full course the doctor gave.', 'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স অনুযায়ী খাওয়া হয়।'),
  g('metronidazole', 'Metronidazole', 'মেট্রোনিডাজল', 'Used for some bacterial and parasite infections.', 'কিছু ব্যাকটেরিয়া ও পরজীবীর সংক্রমণে ব্যবহার হয়।'),
  g('fluconazole', 'Fluconazole', 'ফ্লুকোনাজল', 'Used for fungal infections.', 'ছত্রাকের সংক্রমণে ব্যবহার হয়।'),
  g('albendazole', 'Albendazole', 'অ্যালবেনডাজল', 'Used for worm infections.', 'কৃমির সংক্রমণে ব্যবহার হয়।'),
  g('cetirizine', 'Cetirizine', 'সেটিরিজিন', 'An allergy medicine for sneezing, runny nose and itching.', 'অ্যালার্জির ওষুধ; হাঁচি, নাক দিয়ে পানি পড়া ও চুলকানিতে ব্যবহার হয়।', 'May cause sleepiness.', 'ঘুম ঘুম ভাব হতে পারে।'),
  g('fexofenadine', 'Fexofenadine', 'ফেক্সোফেনাডিন', 'An allergy medicine for sneezing, runny nose and itching.', 'অ্যালার্জির ওষুধ; হাঁচি, নাক দিয়ে পানি পড়া ও চুলকানিতে ব্যবহার হয়।'),
  g('loratadine', 'Loratadine', 'লোরাটাডিন', 'An allergy medicine for sneezing, runny nose and itching.', 'অ্যালার্জির ওষুধ; হাঁচি, নাক দিয়ে পানি পড়া ও চুলকানিতে ব্যবহার হয়।'),
  g('desloratadine', 'Desloratadine', 'ডেসলোরাটাডিন', 'An allergy medicine for sneezing, runny nose and itching.', 'অ্যালার্জির ওষুধ; হাঁচি, নাক দিয়ে পানি পড়া ও চুলকানিতে ব্যবহার হয়।'),
  g('rupatadine', 'Rupatadine', 'রুপাটাডিন', 'An allergy medicine for sneezing, runny nose and itching.', 'অ্যালার্জির ওষুধ; হাঁচি, নাক দিয়ে পানি পড়া ও চুলকানিতে ব্যবহার হয়।'),
  g('montelukast', 'Montelukast', 'মন্টিলুকাস্ট', 'Used to help prevent asthma and allergy symptoms.', 'হাঁপানি ও অ্যালার্জির উপসর্গ ঠেকাতে ব্যবহার হয়।'),
  g('salbutamol', 'Salbutamol', 'সালবিউটামল', 'Opens the airways; used for asthma and breathing tightness.', 'শ্বাসনালি খুলে দেয়; হাঁপানি ও শ্বাসকষ্টে ব্যবহার হয়।'),
  g('prednisolone', 'Prednisolone', 'প্রেডনিসোলন', 'A steroid that reduces swelling and allergy reactions.', 'স্টেরয়েড; ফোলা ও অ্যালার্জির প্রতিক্রিয়া কমায়।', 'Steroids are not stopped suddenly without a doctor\'s advice.', 'স্টেরয়েড ডাক্তারের পরামর্শ ছাড়া হঠাৎ বন্ধ করা হয় না।'),
  g('calcium carbonate', 'Calcium', 'ক্যালসিয়াম', 'A calcium supplement for bones.', 'হাড়ের জন্য ক্যালসিয়াম সাপ্লিমেন্ট।'),
  g('vitamin d3', 'Vitamin D3', 'ভিটামিন ডি৩', 'A vitamin D supplement.', 'ভিটামিন ডি সাপ্লিমেন্ট।'),
  g('cholecalciferol', 'Vitamin D3 (cholecalciferol)', 'ভিটামিন ডি৩', 'A vitamin D supplement.', 'ভিটামিন ডি সাপ্লিমেন্ট।'),
  g('ferrous fumarate', 'Iron', 'আয়রন', 'An iron supplement used for low blood (anaemia).', 'রক্তস্বল্পতায় ব্যবহৃত আয়রন সাপ্লিমেন্ট।'),
  g('folic acid', 'Folic acid', 'ফলিক অ্যাসিড', 'A vitamin supplement, often given before and during pregnancy.', 'ভিটামিন সাপ্লিমেন্ট; গর্ভধারণের আগে ও গর্ভাবস্থায় প্রায়ই দেওয়া হয়।'),
  g('zinc sulfate', 'Zinc', 'জিংক', 'A zinc supplement.', 'জিংক সাপ্লিমেন্ট।'),
  g('oral rehydration salts', 'ORS', 'খাবার স্যালাইন', 'Replaces water and salts lost in diarrhoea and vomiting.', 'ডায়রিয়া ও বমিতে হারানো পানি ও লবণ পূরণ করে।'),
  g('sertraline', 'Sertraline', 'সারট্রালিন', 'Used for depression and anxiety.', 'বিষণ্নতা ও দুশ্চিন্তার চিকিৎসায় ব্যবহার হয়।', 'This medicine is not stopped suddenly without a doctor\'s advice.', 'এই ওষুধ ডাক্তারের পরামর্শ ছাড়া হঠাৎ বন্ধ করা হয় না।'),
  g('escitalopram', 'Escitalopram', 'এসসিটালোপ্রাম', 'Used for depression and anxiety.', 'বিষণ্নতা ও দুশ্চিন্তার চিকিৎসায় ব্যবহার হয়।', 'This medicine is not stopped suddenly without a doctor\'s advice.', 'এই ওষুধ ডাক্তারের পরামর্শ ছাড়া হঠাৎ বন্ধ করা হয় না।'),
  g('clonazepam', 'Clonazepam', 'ক্লোনাজিপাম', 'Used for anxiety, panic and some seizures.', 'দুশ্চিন্তা, প্যানিক ও কিছু খিঁচুনিতে ব্যবহার হয়।', 'Causes sleepiness and can be habit forming.', 'ঘুম ঘুম ভাব আনে এবং অভ্যাস তৈরি হতে পারে।'),
  g('tramadol', 'Tramadol', 'ট্রামাডল', 'A strong pain medicine.', 'শক্তিশালী ব্যথার ওষুধ।', 'Causes sleepiness and can be habit forming.', 'ঘুম ঘুম ভাব আনে এবং অভ্যাস তৈরি হতে পারে।'),
  g('pregabalin', 'Pregabalin', 'প্রিগাবালিন', 'Used for nerve pain.', 'স্নায়ুর ব্যথায় ব্যবহার হয়।', 'May cause sleepiness or dizziness.', 'ঘুম ঘুম ভাব বা মাথা ঘোরা হতে পারে।'),
  g('baclofen', 'Baclofen', 'ব্যাক্লোফেন', 'A muscle relaxant.', 'পেশি শিথিল করার ওষুধ।', 'May cause sleepiness.', 'ঘুম ঘুম ভাব হতে পারে।'),
  g('tiemonium methylsulphate', 'Tiemonium', 'টাইমোনিয়াম', 'Used for stomach and belly cramps.', 'পেটের মোচড় ও ব্যথায় ব্যবহার হয়।'),
  g('drotaverine', 'Drotaverine', 'ড্রোটাভেরিন', 'Used for stomach and belly cramps.', 'পেটের মোচড় ও ব্যথায় ব্যবহার হয়।'),
  g('loperamide', 'Loperamide', 'লোপেরামাইড', 'Slows loose stools in adults.', 'প্রাপ্তবয়স্কদের পাতলা পায়খানা কমায়।', 'Not for young children.', 'ছোট শিশুদের জন্য নয়।'),
  g('lactulose', 'Lactulose', 'ল্যাকটুলোজ', 'Used for constipation.', 'কোষ্ঠকাঠিন্যে ব্যবহার হয়।'),
  g('warfarin', 'Warfarin', 'ওয়ারফারিন', 'A blood thinner that helps prevent clots.', 'রক্ত পাতলা রাখার ওষুধ; জমাট বাঁধা ঠেকায়।', 'Many medicines and foods change how it works; it needs regular blood tests.', 'অনেক ওষুধ ও খাবার এর কাজ বদলে দেয়; নিয়মিত রক্ত পরীক্ষা লাগে।'),
  g('rivaroxaban', 'Rivaroxaban', 'রিভারক্সাবান', 'A blood thinner that helps prevent clots.', 'রক্ত পাতলা রাখার ওষুধ; জমাট বাঁধা ঠেকায়।', 'Raises the chance of bleeding.', 'রক্তপাতের ঝুঁকি বাড়ায়।'),
];

export async function seedMeds(db: any) {
  for (const x of GENERICS) {
    if (await db.genericInfo.findUnique({ where: { key: x.key } })) continue; // create-only: admin edits are kept
    await db.genericInfo.create({ data: { key: x.key, name: x.name, uses: x.uses, caution: x.caution ?? undefined } });
  }
  if ((await db.drug.count()) > 0) return;
  const file = [join(process.cwd(), 'data/drugs/dgda.tsv.gz'), join(__dirname, '../../data/drugs/dgda.tsv.gz')].find((f) => existsSync(f));
  if (!file) { console.log('seed-meds: data/drugs/dgda.tsv.gz not found, medicine list left empty'); return; }
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const seen = new Set<string>(), rows: { id: string; brand: string; form: string; genericRaw: string; company: string }[] = [];
  for (const line of gunzipSync(readFileSync(file)).toString('utf8').split('\n')) {
    const [dar, brand, form, genericRaw, company] = line.split('\t');
    if (!dar || !brand) continue;
    const id = `${dar}--${slug(brand)}`.slice(0, 120);
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push({ id, brand: brand.slice(0, 120), form: (form ?? '').slice(0, 60), genericRaw: (genericRaw ?? '').slice(0, 400), company: (company ?? '').slice(0, 120) });
  }
  for (let i = 0; i < rows.length; i += 2000) await db.drug.createMany({ data: rows.slice(i, i + 2000), skipDuplicates: true });
  console.log(`seed-meds: ${rows.length} registered medicines imported`);
}
