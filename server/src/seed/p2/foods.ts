/**
 * Food and Nutrition Engine seed (Phase 2 PRD Part 9). Values are per 100 g edible portion, rounded, taken from the
 * Bangladesh Food Composition Table 2013 (INFS, University of Dhaka) for local items and USDA FoodData Central for the rest.
 * They are reference values for wellness guidance; condition tags are derived from the nutrients by fixed rules below and
 * stay DRAFT until a REVIEWER_MEDICAL approves them (the app shows GREEN, general information until then).
 */
import { L, l } from '../../common';
import { MORE, MORE2 } from './foodpack/more';
import { OTHER } from './foodpack/other';
import { PLANTS } from './foodpack/plants';
import { PROTEIN } from './foodpack/protein';

export const FCT = { name: 'Food Composition Table for Bangladesh (INFS, University of Dhaka, 2013)', url: 'http://www.fao.org/fileadmin/templates/food_composition/documents/FCT_10_2_14_final_version.pdf' };
export const USDA = { name: 'USDA FoodData Central', url: 'https://fdc.nal.usda.gov/' };

// id | English | Bangla | group | kcal | protein | carb | fat | fibre | sugar | sodium mg | potassium mg | calcium mg | iron mg | vit C mg | GI | price | synonyms
const RAW = `
rice-white-cooked|White rice, cooked|সাদা ভাত|GRAIN|130|2.7|28|0.3|0.4|0.1|1|35|10|0.2|0|HIGH|LOW|bhat,ভাত
rice-brown-cooked|Brown rice, cooked|লাল চালের ভাত|GRAIN|123|2.7|26|1|1.6|0.4|4|86|3|0.6|0|MED|MID|lal chal
rice-parboiled-cooked|Parboiled rice, cooked|সেদ্ধ চালের ভাত|GRAIN|123|2.9|26|0.4|0.9|0.1|2|56|19|0.2|0|MED|LOW|
atta-roti|Whole wheat roti|আটার রুটি|GRAIN|264|9|50|3.7|7|1.5|400|260|25|2.7|0|MED|LOW|ruti,chapati
paratha|Paratha|পরোটা|GRAIN|326|6.4|45|13|4|1.5|450|180|25|2|0|HIGH|LOW|porota
puffed-rice|Puffed rice|মুড়ি|GRAIN|402|6.3|90|0.5|1.7|0|3|113|6|1.3|0|HIGH|LOW|muri
flattened-rice|Flattened rice|চিড়া|GRAIN|346|6.6|77|1.2|2.5|0|5|100|20|2.7|0|MED|LOW|chira,poha
khoi|Popped rice|খই|GRAIN|380|7|85|0.5|1.5|0|5|90|10|1|0|HIGH|LOW|
bread-white|White bread|পাউরুটি|GRAIN|265|9|49|3.2|2.7|5|490|115|151|3.6|0|HIGH|LOW|pauruti
bread-brown|Brown bread|ব্রাউন ব্রেড|GRAIN|250|12|43|3.5|6|5|450|250|125|2.5|0|MED|MID|
oats|Oats, dry|ওটস|GRAIN|389|17|66|7|10.6|1|2|429|54|4.7|0|LOW|MID|
suji|Semolina|সুজি|GRAIN|360|12.7|73|1|3.9|0|1|186|17|1.2|0|MED|LOW|
noodles-instant|Instant noodles, dry|ইনস্ট্যান্ট নুডলস|GRAIN|440|9|60|18|2.4|2|1600|120|20|4|0|HIGH|LOW|
corn|Corn, boiled|সেদ্ধ ভুট্টা|GRAIN|96|3.4|21|1.5|2.4|4.5|1|218|3|0.5|5.5|MED|LOW|bhutta
barley|Barley, cooked|যব|GRAIN|123|2.3|28|0.4|3.8|0.3|3|93|11|1.3|0|LOW|MID|
masoor-dal|Red lentils, cooked|মসুর ডাল|PULSE|116|9|20|0.4|7.9|1.8|2|369|19|3.3|1.5|LOW|LOW|dal,ডাল
mung-dal|Mung dal, cooked|মুগ ডাল|PULSE|105|7|19|0.4|7.6|2|2|266|27|1.4|1|LOW|MID|
chola|Chickpeas, cooked|ছোলা|PULSE|164|8.9|27|2.6|7.6|4.8|7|291|49|2.9|1.3|LOW|LOW|chana
khesari-dal|Grass pea dal, cooked|খেসারি ডাল|PULSE|110|8|19|0.5|6|1|3|300|40|2|1|LOW|LOW|
matar-dal|Split peas, cooked|মটর ডাল|PULSE|118|8.3|21|0.4|8.3|2.9|2|362|14|1.3|0.4|LOW|LOW|
soybean|Soybeans, cooked|সয়াবিন|PULSE|173|16.6|10|9|6|3|1|515|102|5.1|1.7|LOW|MID|
rajma|Kidney beans, cooked|রাজমা|PULSE|127|8.7|23|0.5|6.4|0.3|2|405|35|2.9|1.2|LOW|MID|
dal-boro|Lentil fritter (piyaju)|পেঁয়াজু|DISH|300|10|28|17|5|2|400|300|40|3|2|MED|LOW|piyaju
hilsa|Hilsa (ilish)|ইলিশ মাছ|FISH|273|21.8|0|19.4|0|0|80|360|180|2.1|0|LOW|HIGH|ilish
rui|Rohu (rui)|রুই মাছ|FISH|97|16.6|0|1.4|0|0|60|290|650|1|0|LOW|MID|rui
katla|Catla (katla)|কাতলা মাছ|FISH|111|19.5|0|2.4|0|0|60|280|530|0.9|0|LOW|MID|
pangas|Pangas|পাঙ্গাস মাছ|FISH|143|15|0|9|0|0|60|250|50|0.5|0|LOW|LOW|
tilapia|Tilapia|তেলাপিয়া মাছ|FISH|96|20|0|1.7|0|0|52|302|10|0.6|0|LOW|LOW|
koi|Climbing perch (koi)|কই মাছ|FISH|156|14.8|0|9|0|0|70|280|410|1.4|0|LOW|MID|
shing|Stinging catfish (shing)|শিং মাছ|FISH|116|22|0|3|0|0|60|300|670|2.3|0|LOW|MID|
magur|Walking catfish (magur)|মাগুর মাছ|FISH|115|15|0|6|0|0|60|300|210|0.7|0|LOW|MID|
mola|Mola carplet (small fish)|মলা মাছ|FISH|101|17.3|0|2.3|0|0|70|300|850|5.7|0|LOW|MID|
puti|Pool barb (puti)|পুঁটি মাছ|FISH|106|18|0|3|0|0|70|290|1100|3|0|LOW|LOW|
chingri|Prawn/shrimp|চিংড়ি|FISH|99|20.9|0.2|1.1|0|0|210|260|70|0.5|0|LOW|HIGH|
shutki|Dried fish|শুঁটকি মাছ|FISH|300|62|0|4|0|0|2000|700|1500|4|0|LOW|MID|
pabda|Pabda catfish|পাবদা মাছ|FISH|110|16|0|5|0|0|65|280|300|1|0|LOW|HIGH|
tuna-canned|Tuna, canned in water|টুনা (ক্যান)|FISH|116|25.5|0|0.8|0|0|340|240|11|1|0|LOW|HIGH|
chicken-curry-meat|Chicken (broiler), cooked|মুরগির মাংস|MEAT|190|27|0|8|0|0|80|240|15|1.1|0|LOW|MID|murgi
chicken-deshi|Country chicken, cooked|দেশি মুরগি|MEAT|200|28|0|9|0|0|80|240|15|1.3|0|LOW|HIGH|
beef|Beef, cooked|গরুর মাংস|MEAT|250|26|0|15|0|0|72|318|18|2.6|0|LOW|HIGH|gorur mangsho
mutton|Goat meat, cooked|খাসির মাংস|MEAT|143|27|0|3|0|0|86|405|17|3.7|0|LOW|HIGH|khashi
duck|Duck meat, cooked|হাঁসের মাংস|MEAT|201|23.5|0|11.2|0|0|65|252|12|2.7|0|LOW|HIGH|
liver-chicken|Chicken liver, cooked|মুরগির কলিজা|MEAT|167|24.5|0.9|6.5|0|0|76|263|11|11.6|28|LOW|LOW|kolija
egg-chicken|Egg (hen), boiled|মুরগির ডিম|EGG_DAIRY|155|12.6|1.1|10.6|0|1.1|124|126|50|1.2|0|LOW|LOW|dim
egg-duck|Duck egg, boiled|হাঁসের ডিম|EGG_DAIRY|185|12.8|1.5|13.8|0|0.9|146|222|64|3.8|0|LOW|LOW|
milk-cow|Cow milk, whole|গরুর দুধ|EGG_DAIRY|61|3.2|4.8|3.3|0|5|43|132|113|0|0|LOW|MID|dudh
milk-low-fat|Low-fat milk|লো-ফ্যাট দুধ|EGG_DAIRY|42|3.4|5|1|0|5|44|150|125|0|0|LOW|MID|
doi|Plain yoghurt (doi)|টক দই|EGG_DAIRY|61|3.5|4.7|3.3|0|4.7|46|155|121|0.1|0.5|LOW|MID|tok doi
mishti-doi|Sweet yoghurt|মিষ্টি দই|SWEET|150|4|25|4|0|22|50|150|120|0.1|0|HIGH|MID|
paneer|Cottage cheese (chhana)|ছানা|EGG_DAIRY|265|18|3.6|20|0|3|20|100|480|0.2|0|LOW|MID|chhana
ghee|Ghee|ঘি|OIL_FAT|900|0|0|100|0|0|2|5|4|0|0|LOW|HIGH|
butter|Butter|মাখন|OIL_FAT|717|0.9|0.1|81|0|0.1|11|24|24|0|0|LOW|HIGH|
soybean-oil|Soybean oil|সয়াবিন তেল|OIL_FAT|884|0|0|100|0|0|0|0|0|0|0|LOW|MID|tel
mustard-oil|Mustard oil|সরিষার তেল|OIL_FAT|884|0|0|100|0|0|0|0|0|0|0|LOW|MID|shorishar tel
palm-oil|Palm oil|পাম তেল|OIL_FAT|884|0|0|100|0|0|0|0|0|0|0|LOW|LOW|
rice-bran-oil|Rice bran oil|রাইস ব্র্যান তেল|OIL_FAT|884|0|0|100|0|0|0|0|0|0|0|LOW|MID|
lau|Bottle gourd|লাউ|VEGETABLE|14|0.6|3.4|0|0.5|0.6|2|150|26|0.2|10|LOW|LOW|
potol|Pointed gourd|পটল|VEGETABLE|20|2|2.2|0.3|3|1|2|83|30|1.7|29|LOW|LOW|
korola|Bitter gourd|করলা|VEGETABLE|17|1|3.7|0.2|2.8|1|5|296|19|0.4|84|LOW|LOW|
jhinga|Ridge gourd|ঝিঙা|VEGETABLE|20|1.2|4.4|0.2|1.1|1|3|139|20|0.4|12|LOW|LOW|
chichinga|Snake gourd|চিচিঙ্গা|VEGETABLE|18|0.6|3.3|0.3|0.6|1|33|359|26|0.3|18|LOW|LOW|
mishti-kumra|Pumpkin|মিষ্টি কুমড়া|VEGETABLE|26|1|6.5|0.1|0.5|2.8|1|340|21|0.8|9|HIGH|LOW|kumra
dherosh|Okra (ladies finger)|ঢেঁড়স|VEGETABLE|33|1.9|7|0.2|3.2|1.5|7|299|82|0.6|23|LOW|LOW|bhindi
begun|Brinjal (eggplant)|বেগুন|VEGETABLE|25|1|6|0.2|3|3.5|2|229|9|0.2|2.2|LOW|LOW|
alu|Potato, boiled|আলু|VEGETABLE|87|1.9|20|0.1|1.8|0.9|5|379|5|0.3|13|HIGH|LOW|potato
mishti-alu|Sweet potato, boiled|মিষ্টি আলু|VEGETABLE|76|1.4|17.7|0.1|2.5|5.7|27|230|27|0.7|12.8|MED|LOW|
fulkopi|Cauliflower|ফুলকপি|VEGETABLE|25|1.9|5|0.3|2|1.9|30|299|22|0.4|48|LOW|LOW|
badhakopi|Cabbage|বাঁধাকপি|VEGETABLE|25|1.3|5.8|0.1|2.5|3.2|18|170|40|0.5|36|LOW|LOW|
mula|Radish|মূলা|VEGETABLE|16|0.7|3.4|0.1|1.6|1.9|39|233|25|0.3|15|LOW|LOW|
gajor|Carrot|গাজর|VEGETABLE|41|0.9|9.6|0.2|2.8|4.7|69|320|33|0.3|5.9|LOW|LOW|
tomato|Tomato|টমেটো|VEGETABLE|18|0.9|3.9|0.2|1.2|2.6|5|237|10|0.3|14|LOW|LOW|
shim|Flat beans (shim)|শিম|VEGETABLE|35|2|7|0.3|3|1|4|250|40|1|12|LOW|LOW|
borboti|Yard-long beans|বরবটি|VEGETABLE|47|2.8|8.4|0.4|3|1|4|240|50|0.5|18|LOW|LOW|
kacha-kola|Green banana (plantain)|কাঁচা কলা|VEGETABLE|89|1.3|23|0.3|2.6|5|4|358|5|0.3|9|LOW|LOW|
kochu|Taro|কচু|VEGETABLE|112|1.5|26|0.2|4.1|0.4|11|591|43|0.6|4.5|MED|LOW|
mochar|Banana flower|মোচা|VEGETABLE|51|1.6|10|0.6|5.7|0|5|553|56|0.6|5|LOW|LOW|
thor|Banana stem|থোড়|VEGETABLE|15|0.3|3|0.1|1.5|0|20|300|10|1|5|LOW|LOW|
peyaj|Onion|পেঁয়াজ|VEGETABLE|40|1.1|9.3|0.1|1.7|4.2|4|146|23|0.2|7.4|LOW|LOW|
roshun|Garlic|রসুন|VEGETABLE|149|6.4|33|0.5|2.1|1|17|401|181|1.7|31|LOW|MID|
ada|Ginger|আদা|VEGETABLE|80|1.8|18|0.8|2|1.7|13|415|16|0.6|5|LOW|MID|
kacha-morich|Green chilli|কাঁচা মরিচ|VEGETABLE|40|2|9.5|0.2|1.5|5|7|340|18|1.2|240|LOW|LOW|
capsicum|Capsicum|ক্যাপসিকাম|VEGETABLE|31|1|6|0.3|2.1|4.2|4|211|7|0.4|128|LOW|MID|
shosha|Cucumber|শসা|VEGETABLE|15|0.7|3.6|0.1|0.5|1.7|2|147|16|0.3|2.8|LOW|LOW|
beetroot|Beetroot|বিট|VEGETABLE|43|1.6|9.6|0.2|2.8|6.8|78|325|16|0.8|4.9|MED|MID|
mushroom|Mushroom|মাশরুম|VEGETABLE|22|3.1|3.3|0.3|1|2|5|318|3|0.5|2.1|LOW|MID|
kakrol|Spiny gourd|কাকরোল|VEGETABLE|17|1|3|0.2|3|1|3|200|30|1|20|LOW|LOW|
data|Amaranth stem|ডাটা|VEGETABLE|20|1.5|3.5|0.2|2|0|20|400|150|2|20|LOW|LOW|
puishak|Malabar spinach|পুঁইশাক|LEAFY|19|1.8|3.4|0.3|2|0|24|510|109|1.2|102|LOW|LOW|pui
palongshak|Spinach|পালংশাক|LEAFY|23|2.9|3.6|0.4|2.2|0.4|79|558|99|2.7|28|LOW|LOW|palong
lalshak|Red amaranth|লালশাক|LEAFY|43|5.3|5|0.4|2.1|0|20|611|374|11|43|LOW|LOW|lal shak
kolmishak|Water spinach|কলমিশাক|LEAFY|19|2.6|3.1|0.2|2.1|0|113|312|77|1.7|55|LOW|LOW|kolmi
lau-shak|Bottle gourd leaves|লাউশাক|LEAFY|39|2.3|6|0.7|1.5|0|20|300|80|1.5|20|LOW|LOW|
kochu-shak|Taro leaves|কচুশাক|LEAFY|56|3.9|6.8|0.7|2|0|5|650|200|10|63|LOW|LOW|
data-shak|Green amaranth|ডাটাশাক|LEAFY|23|2.5|4|0.3|2|0|20|611|215|2.3|43|LOW|LOW|
mula-shak|Radish greens|মূলাশাক|LEAFY|28|3.8|3|0.4|1.6|0|30|400|265|3|81|LOW|LOW|
methi-shak|Fenugreek leaves|মেথিশাক|LEAFY|49|4.4|6|0.9|1.1|0|76|450|395|16.5|52|LOW|LOW|
dhonepata|Coriander leaves|ধনেপাতা|LEAFY|23|2.1|3.7|0.5|2.8|0.9|46|521|67|1.8|27|LOW|LOW|
pudina|Mint leaves|পুদিনা পাতা|LEAFY|70|3.8|15|0.9|8|0|31|569|243|5|31.8|LOW|LOW|
sajna|Drumstick (sajna)|সজনে ডাটা|VEGETABLE|37|2.1|8.5|0.2|3.2|0|42|461|30|0.4|141|LOW|LOW|
sajna-pata|Drumstick leaves|সজনে পাতা|LEAFY|64|9.4|8.3|1.4|2|0|9|337|185|4|51.7|LOW|LOW|
aam|Mango, ripe|আম|FRUIT|60|0.8|15|0.4|1.6|13.7|1|168|11|0.2|36|MED|MID|mango
kacha-aam|Green mango|কাঁচা আম|FRUIT|44|0.7|10|0.2|1.8|6|1|180|10|0.3|60|LOW|LOW|
kathal|Jackfruit, ripe|কাঁঠাল|FRUIT|95|1.7|23|0.6|1.5|19|2|448|24|0.2|13.7|MED|LOW|
kola|Banana, ripe|পাকা কলা|FRUIT|89|1.1|23|0.3|2.6|12.2|1|358|5|0.3|8.7|MED|LOW|banana
peyara|Guava|পেয়ারা|FRUIT|68|2.6|14|1|5.4|8.9|2|417|18|0.3|228|LOW|LOW|guava
pepe|Papaya, ripe|পাকা পেঁপে|FRUIT|43|0.5|11|0.3|1.7|7.8|8|182|20|0.3|61|MED|LOW|papaya
kacha-pepe|Green papaya|কাঁচা পেঁপে|VEGETABLE|39|0.6|9.8|0.1|1.8|3|3|257|24|0.1|40|LOW|LOW|
anaros|Pineapple|আনারস|FRUIT|50|0.5|13|0.1|1.4|9.9|1|109|13|0.3|47.8|MED|LOW|
tormuj|Watermelon|তরমুজ|FRUIT|30|0.6|7.6|0.2|0.4|6.2|1|112|7|0.2|8.1|HIGH|LOW|
lichu|Lychee|লিচু|FRUIT|66|0.8|16.5|0.4|1.3|15.2|1|171|5|0.3|71.5|MED|MID|
jam|Java plum (jam)|জাম|FRUIT|60|0.7|15.6|0.2|0.6|12|14|79|19|0.2|14.3|LOW|LOW|
kamranga|Star fruit|কামরাঙা|FRUIT|31|1|6.7|0.3|2.8|4|2|133|3|0.1|34.4|LOW|LOW|
amloki|Indian gooseberry (amla)|আমলকী|FRUIT|44|0.9|10|0.6|4.3|0|1|198|25|0.3|300|LOW|LOW|amla
lebu|Lemon|লেবু|FRUIT|29|1.1|9.3|0.3|2.8|2.5|2|138|26|0.6|53|LOW|LOW|
kamla|Orange (mandarin)|কমলা|FRUIT|53|0.8|13.3|0.3|1.8|10.6|2|166|37|0.2|26.7|LOW|MID|
malta|Malta (sweet orange)|মাল্টা|FRUIT|47|0.9|11.8|0.1|2.4|9.4|0|181|40|0.1|53.2|LOW|MID|
apel|Apple|আপেল|FRUIT|52|0.3|13.8|0.2|2.4|10.4|1|107|6|0.1|4.6|LOW|MID|
angur|Grapes|আঙুর|FRUIT|69|0.7|18|0.2|0.9|15.5|2|191|10|0.4|3.2|MED|HIGH|
dalim|Pomegranate|ডালিম|FRUIT|83|1.7|18.7|1.2|4|13.7|3|236|10|0.3|10.2|LOW|HIGH|bedana
khejur|Dates|খেজুর|FRUIT|277|1.8|75|0.2|6.7|66|1|696|64|0.9|0|MED|MID|
narkel|Coconut flesh|নারকেল|FRUIT|354|3.3|15|33.5|9|6.2|20|356|14|2.4|3.3|LOW|MID|
dab-pani|Green coconut water|ডাবের পানি|DRINK|19|0.7|3.7|0.2|1.1|2.6|105|250|24|0.3|2.4|LOW|MID|daab
bel|Wood apple (bel)|বেল|FRUIT|137|1.8|32|0.3|2.9|0|5|600|85|0.6|8|LOW|LOW|
sofeda|Sapodilla|সফেদা|FRUIT|83|0.4|20|1.1|5.3|0|12|193|21|0.8|14.7|MED|LOW|
boroi|Jujube (boroi)|বরই|FRUIT|79|1.2|20|0.2|0|0|3|250|21|0.5|69|LOW|LOW|kul
tetul|Tamarind|তেঁতুল|FRUIT|239|2.8|62.5|0.6|5.1|57.4|28|628|74|2.8|3.5|MED|LOW|
jambura|Pomelo|জাম্বুরা|FRUIT|38|0.8|9.6|0|1|0|1|216|4|0.1|61|LOW|LOW|
badam|Peanuts, roasted|চিনাবাদাম|NUT|585|24|21|50|8|4|6|658|54|2.3|0|LOW|LOW|
kaju|Cashew nuts|কাজুবাদাম|NUT|553|18|30|44|3.3|5.9|12|660|37|6.7|0.5|LOW|HIGH|
kathbadam|Almonds|কাঠবাদাম|NUT|579|21|22|50|12.5|4.4|1|733|269|3.7|0|LOW|HIGH|
akhrot|Walnuts|আখরোট|NUT|654|15|14|65|6.7|2.6|2|441|98|2.9|1.3|LOW|HIGH|
til|Sesame seeds|তিল|NUT|573|17.7|23|49.7|11.8|0.3|11|468|975|14.6|0|LOW|MID|
tishi|Flax seeds|তিসি|NUT|534|18.3|29|42|27.3|1.6|30|813|255|5.7|0.6|LOW|MID|
chia|Chia seeds|চিয়া সিড|NUT|486|16.5|42|30.7|34.4|0|16|407|631|7.7|1.6|LOW|HIGH|
mishti-roshogolla|Rasgulla|রসগোল্লা|SWEET|186|4|36|3|0|33|30|50|80|0.2|0|HIGH|MID|roshogolla
chomchom|Chomchom|চমচম|SWEET|330|6|55|10|0|48|40|80|120|0.3|0|HIGH|MID|
sandesh|Sandesh|সন্দেশ|SWEET|350|9|50|13|0|40|40|90|200|0.3|0|HIGH|MID|
jilapi|Jalebi|জিলাপি|SWEET|380|3|60|15|0|45|30|30|10|0.5|0|HIGH|LOW|
halua-suji|Semolina halwa|সুজির হালুয়া|SWEET|330|5|48|13|1|28|50|80|40|1|0|HIGH|LOW|
payesh|Rice pudding (payesh)|পায়েস|SWEET|160|4|25|5|0.2|16|50|150|120|0.2|0|HIGH|MID|
pitha-bhapa|Steamed rice cake (bhapa pitha)|ভাপা পিঠা|SWEET|220|3|45|3|1.5|18|10|80|10|0.5|0|HIGH|LOW|
chini|Sugar|চিনি|SWEET|387|0|100|0|0|100|1|2|1|0|0|HIGH|LOW|
gur|Jaggery (gur)|গুড়|SWEET|383|0.4|98|0.1|0|85|30|1050|80|11|0|HIGH|LOW|
modhu|Honey|মধু|SWEET|304|0.3|82|0|0.2|82|4|52|6|0.4|0.5|MED|MID|
biscuit|Biscuits (plain)|বিস্কুট|SNACK|450|7|70|16|2|20|400|130|30|2|0|HIGH|LOW|
chanachur|Chanachur|চানাচুর|SNACK|540|15|45|33|6|3|900|400|50|3|0|MED|LOW|
chips|Potato chips|চিপস|SNACK|536|7|53|35|4.4|0.3|525|1275|24|1.6|19|HIGH|MID|
singara|Singara (samosa)|সিঙ্গারা|SNACK|308|5|32|17|2.5|2|420|220|25|1.5|3|HIGH|LOW|samosa
samucha|Samucha|সমুচা|SNACK|300|6|30|17|2|1|450|180|20|1.5|1|HIGH|LOW|
fuchka|Fuchka|ফুচকা|SNACK|250|6|38|8|5|3|600|300|40|2|5|HIGH|LOW|panipuri
chotpoti|Chotpoti|চটপটি|DISH|160|7|24|4|6|3|500|350|40|2.5|8|MED|LOW|
jhalmuri|Jhalmuri|ঝালমুড়ি|SNACK|350|8|60|9|4|2|500|300|30|2|10|HIGH|LOW|
cake|Cake|কেক|SNACK|371|5|53|15|1|36|300|100|60|1.5|0|HIGH|MID|
cha-dudh-chini|Milk tea with sugar|দুধ-চিনির চা|DRINK|65|1.5|10|2|0|9|20|80|50|0.1|0|HIGH|LOW|cha
cha-liquor|Plain tea (no sugar)|লিকার চা|DRINK|1|0|0.3|0|0|0|3|37|0|0|0|LOW|LOW|
coffee|Black coffee|ব্ল্যাক কফি|DRINK|2|0.3|0|0|0|0|5|49|2|0|0|LOW|MID|
soft-drink|Soft drink|কোমল পানীয়|DRINK|42|0|10.6|0|0|10.6|4|2|2|0|0|HIGH|LOW|cola
juice-packaged|Packaged fruit juice|প্যাকেট জুস|DRINK|50|0.2|12|0|0.2|11|5|100|10|0.1|10|HIGH|LOW|
lassi|Lassi (sweet)|লাচ্ছি|DRINK|100|3|16|2.5|0|15|50|150|110|0.1|0|MED|LOW|
borhani|Borhani|বোরহানি|DRINK|60|3|5|3|0|4|300|150|110|0.1|1|LOW|LOW|
lebu-pani|Lemon water (no sugar)|লেবু পানি|DRINK|3|0|1|0|0|0.3|1|15|2|0|5|LOW|LOW|
water|Water|পানি|DRINK|0|0|0|0|0|0|0|0|0|0|0|LOW|LOW|
holud|Turmeric powder|হলুদ গুঁড়া|SPICE|312|9.7|67|3.3|22.7|3.2|27|2080|168|55|0.7|LOW|LOW|
morich-gura|Chilli powder|মরিচ গুঁড়া|SPICE|282|13.5|50|14|34.8|7.2|1640|1950|330|17.3|0.7|LOW|LOW|
jira|Cumin|জিরা|SPICE|375|17.8|44|22|10.5|2.3|168|1788|931|66|7.7|LOW|MID|
dhonia|Coriander seeds|ধনিয়া|SPICE|298|12.4|55|17.8|41.9|0|35|1267|709|16.3|21|LOW|LOW|
lobon|Salt|লবণ|SPICE|0|0|0|0|0|0|38758|8|24|0.3|0|LOW|LOW|
kalojira|Black seed (kalojira)|কালোজিরা|SPICE|345|16|52|22|10|0|10|1600|900|10|0|LOW|MID|
`;

export const GROUPS = ['GRAIN', 'PULSE', 'FISH', 'MEAT', 'EGG_DAIRY', 'OIL_FAT', 'VEGETABLE', 'LEAFY', 'FRUIT', 'NUT', 'SWEET', 'SNACK', 'DRINK', 'DISH', 'SPICE'];
const LOCAL = new Set(['FISH', 'LEAFY', 'VEGETABLE', 'PULSE']);

/** Portions in household measures, by group (Part 9.1: 1 cup rice = 150 g, 1 medium hilsa piece = 80 g). */
const PORTIONS: Record<string, [string, string, number][]> = {
  GRAIN: [['½ cup', 'আধা কাপ', 75], ['1 cup', '১ কাপ', 150], ['1 plate', '১ প্লেট', 250]],
  PULSE: [['½ bowl', 'আধা বাটি', 100], ['1 bowl', '১ বাটি', 200]],
  FISH: [['1 piece', '১ পিস', 80], ['2 pieces', '২ পিস', 160]],
  MEAT: [['1 piece', '১ পিস', 60], ['3 pieces', '৩ পিস', 180]],
  EGG_DAIRY: [['1 egg / ½ cup', '১টি ডিম / আধা কাপ', 50], ['1 cup', '১ কাপ', 200]],
  OIL_FAT: [['1 teaspoon', '১ চা-চামচ', 5], ['1 tablespoon', '১ টেবিল-চামচ', 14]],
  VEGETABLE: [['½ cup', 'আধা কাপ', 75], ['1 cup', '১ কাপ', 150]],
  LEAFY: [['½ cup', 'আধা কাপ', 50], ['1 cup', '১ কাপ', 100]],
  FRUIT: [['1 small', '১টি ছোট', 80], ['1 medium', '১টি মাঝারি', 150]],
  NUT: [['1 handful', '১ মুঠো', 28]],
  SWEET: [['1 piece', '১ পিস', 40], ['1 teaspoon (sugar)', '১ চা-চামচ (চিনি)', 5]],
  SNACK: [['1 piece', '১ পিস', 50], ['1 small packet', '১ ছোট প্যাকেট', 30]],
  DRINK: [['1 cup', '১ কাপ', 150], ['1 glass', '১ গ্লাস', 250]],
  DISH: [['1 bowl', '১ বাটি', 200], ['1 plate', '১ প্লেট', 300]],
  SPICE: [['1 pinch', '১ চিমটি', 1], ['1 teaspoon', '১ চা-চামচ', 3]],
};
const SEASON: Record<string, number[]> = {
  aam: [5, 6, 7], kathal: [5, 6, 7], lichu: [5, 6], jam: [6, 7], tormuj: [3, 4, 5], hilsa: [6, 7, 8, 9, 10], fulkopi: [11, 12, 1, 2], badhakopi: [11, 12, 1, 2],
  mula: [11, 12, 1], gajor: [12, 1, 2], tomato: [11, 12, 1, 2, 3], shim: [11, 12, 1, 2], boroi: [1, 2, 3], palongshak: [11, 12, 1, 2], 'mishti-kumra': [10, 11, 12, 1],
  amloki: [10, 11, 12], kamranga: [9, 10, 11], 'pitha-bhapa': [12, 1], khejur: [1, 2, 3, 4], lau: [10, 11, 12, 1, 2], dalim: [9, 10, 11], jambura: [8, 9, 10],
};

type Tag = { condition: string; verdict: 'GOOD' | 'LIMIT' | 'AVOID'; reason: L };
/** Fixed, explainable rules from nutrients to condition tags (all DRAFT until medically reviewed). */
function tags(g: string, n: Record<string, number>, gi: string, id: string): Tag[] {
  const out: Tag[] = [];
  const add = (condition: string, verdict: Tag['verdict'], en: string, bn: string) => out.push({ condition, verdict, reason: l(en, bn) });
  const diab = ['DIABETES_T2', 'DIABETES_T1', 'PREDIABETES'];
  if (n.sugar >= 15 || (gi === 'HIGH' && n.carb >= 20)) for (const c of diab) add(c, n.sugar >= 40 ? 'AVOID' : 'LIMIT', 'Raises blood sugar quickly.', 'রক্তে চিনি দ্রুত বাড়ায়।');
  else if (gi === 'LOW' && n.fibre >= 2.5) for (const c of diab) add(c, 'GOOD', 'High in fibre with a low glycaemic effect.', 'আঁশ বেশি, রক্তে চিনি ধীরে বাড়ায়।');
  if (n.sodium >= 600) for (const c of ['HYPERTENSION', 'HEART_DISEASE', 'HEART_FAILURE', 'CKD']) add(c, n.sodium >= 1500 ? 'AVOID' : 'LIMIT', 'High in salt (sodium).', 'লবণ (সোডিয়াম) বেশি।');
  if (n.potassium >= 400 && g !== 'SPICE') add('CKD', 'LIMIT', 'High in potassium; kidneys may not clear it well.', 'পটাশিয়াম বেশি; কিডনি ঠিকমতো বের করতে না-ও পারে।');
  if (n.potassium >= 350 && n.sodium < 150 && g !== 'SPICE') add('HYPERTENSION', 'GOOD', 'Potassium-rich and low in salt.', 'পটাশিয়াম বেশি, লবণ কম।');
  if (n.fat >= 15 && ['MEAT', 'SWEET', 'SNACK', 'OIL_FAT'].includes(g)) for (const c of ['HEART_DISEASE', 'FATTY_LIVER', 'OBESITY']) add(c, 'LIMIT', 'High in fat and energy.', 'চর্বি ও ক্যালরি বেশি।');
  if (g === 'FISH' && n.fat >= 5) add('HEART_DISEASE', 'GOOD', 'Oily fish provides omega-3 fats.', 'তৈলাক্ত মাছে ওমেগা-৩ চর্বি থাকে।');
  if (n.iron >= 2.5 && g !== 'SPICE') add('ANEMIA', 'GOOD', 'A useful source of iron.', 'আয়রনের ভালো উৎস।');
  if (n.calcium >= 300 && g !== 'SPICE') add('ARTHRITIS', 'GOOD', 'Rich in calcium for bones.', 'হাড়ের জন্য ক্যালসিয়াম বেশি।');
  if (n.protein >= 15 && n.fat < 10) add('UNDERWEIGHT', 'GOOD', 'Good protein for building strength.', 'শক্তি গড়তে ভালো প্রোটিন।');
  if (['SWEET', 'SNACK'].includes(g) || id === 'soft-drink' || id === 'juice-packaged') add('OBESITY', 'LIMIT', 'Energy-dense with little fibre.', 'ক্যালরি বেশি, আঁশ কম।');
  if (n.fibre >= 3 && g !== 'SPICE') add('GERD', 'GOOD', 'Fibre supports digestion.', 'আঁশ হজমে সাহায্য করে।');
  if (id === 'kamranga') add('CKD', 'AVOID', 'Star fruit can be harmful for people with kidney disease.', 'কিডনি রোগীদের জন্য কামরাঙা ক্ষতিকর হতে পারে।');
  if (['liver-chicken', 'shutki', 'chingri'].includes(id)) add('ARTHRITIS', 'LIMIT', 'High in purines (relevant for gout).', 'পিউরিন বেশি (গেঁটেবাতে গুরুত্বপূর্ণ)।');
  return out;
}
const NUTRIENT_WORDS: [string, string, string, number][] = [
  ['protein', 'protein for muscles and repair', 'পেশি ও ক্ষয়পূরণে প্রোটিন', 10], ['fibre', 'fibre for digestion and fullness', 'হজম ও পেট ভরা রাখতে আঁশ', 3],
  ['vitC', 'vitamin C', 'ভিটামিন সি', 20], ['iron', 'iron for healthy blood', 'রক্তের জন্য আয়রন', 2.5], ['calcium', 'calcium for bones', 'হাড়ের জন্য ক্যালসিয়াম', 150],
  ['potassium', 'potassium', 'পটাশিয়াম', 400], ['carb', 'carbohydrate for energy', 'শক্তির জন্য শর্করা', 40], ['fat', 'fat (energy-dense)', 'চর্বি (বেশি শক্তি)', 40],
];

export type FoodRow = {
  id: string; name: L; synonyms: string[]; group: string; per100g: Record<string, number>; gi: string; conditionTags: Tag[]; portions: { label: L; grams: number }[];
  season: number[]; priceBand: string; benefits: L[]; cautions: L[]; sources: { name: string; url: string }[]; status: 'PUBLISHED';
};
const seen = new Set<string>();
const LINES = [RAW, PROTEIN, PLANTS, OTHER, MORE, MORE2].flatMap((b) => b.trim().split('\n')).filter((line) => {
  const id = line.split('|')[0];
  if (!id || seen.has(id)) return false;
  seen.add(id);
  return true;
});
function row(line: string): FoodRow {
  const [id, en, bn, group, kcal, protein, carb, fat, fibre, sugar, sodium, potassium, calcium, iron, vitC, gi, price, syn] = line.split('|');
  const n = { kcal: +kcal, protein: +protein, carb: +carb, fat: +fat, fibre: +fibre, sugar: +sugar, sodium: +sodium, potassium: +potassium, calcium: +calcium, iron: +iron, vitC: +vitC };
  const top = NUTRIENT_WORDS.filter(([k, , , min]) => (n as any)[k] >= min).slice(0, 3);
  const benefits = top.length ? [l(`Gives you ${top.map((x) => x[1]).join(', ')}.`, `${top.map((x) => x[2]).join(', ')} দেয়।`)] : [l('Adds variety and water to meals.', 'খাবারে বৈচিত্র্য ও পানি যোগ করে।')];
  const cautions: L[] = [];
  if (n.sodium >= 600) cautions.push(l('High in salt; keep portions small.', 'লবণ বেশি; পরিমাণ কম রাখুন।'));
  if (n.sugar >= 15) cautions.push(l('High in sugar; enjoy occasionally.', 'চিনি বেশি; মাঝে মাঝে খান।'));
  if (n.fat >= 30) cautions.push(l('Very energy-dense; a small amount goes a long way.', 'অনেক ক্যালরি; অল্পেই যথেষ্ট।'));
  return {
    id, name: l(en, bn), synonyms: syn ? syn.split(',') : [], group, per100g: n, gi, conditionTags: tags(group, n, gi, id),
    portions: (PORTIONS[group] ?? PORTIONS.DISH).map(([pe, pb, grams]) => ({ label: l(pe, pb), grams })), season: SEASON[id] ?? [], priceBand: price,
    benefits, cautions, sources: [LOCAL.has(group) ? FCT : USDA], status: 'PUBLISHED' as const,
  };
}
const base: FoodRow[] = LINES.map(row);

/**
 * Home-cooked forms of fish, meat, vegetables and greens (Part 9: people log "rui fish curry", not "raw rui").
 * Values are computed per 100 g of the cooked dish from the raw item plus typical oil, onion, water and salt,
 * so they stay consistent with the base rows. Ratios follow common Bangladeshi home recipes.
 */
type Prep = { key: string; en: string; bn: (bn: string) => string; part: number; oil: number; onion?: number; water?: number; sodium: number };
const fishBn = (bn: string) => (/মাছ|চিংড়ি|কাঁকড়া|ফিলে|শুঁটকি/.test(bn) ? bn : `${bn} মাছ`);
const ofBn = (bn: string) => (bn.endsWith('মাছ') || bn.endsWith('মাংস') ? `${bn}ের` : `${bn}র`);
const PREPS: Record<string, Prep[]> = {
  FISH: [
    { key: 'jhol', en: 'curry (jhol)', bn: (b) => `${ofBn(fishBn(b))} ঝোল`, part: 55, oil: 4, onion: 4, water: 37, sodium: 240 },
    { key: 'bhaja', en: 'fried', bn: (b) => `${fishBn(b)} ভাজা`, part: 115, oil: 8, sodium: 320 },
    { key: 'bhuna', en: 'bhuna', bn: (b) => `${fishBn(b)} ভুনা`, part: 75, oil: 7, onion: 14, water: 4, sodium: 350 },
  ],
  MEAT: [
    { key: 'jhol', en: 'curry (jhol)', bn: (b) => `${ofBn(b)} ঝোল`, part: 55, oil: 5, onion: 6, water: 34, sodium: 260 },
    { key: 'bhuna', en: 'bhuna', bn: (b) => `${b} ভুনা`, part: 80, oil: 8, onion: 12, sodium: 380 },
  ],
  VEGETABLE: [
    { key: 'bhaji', en: 'stir-fried (bhaji)', bn: (b) => `${b} ভাজি`, part: 92, oil: 6, onion: 2, sodium: 250 },
    { key: 'torkari', en: 'curry (torkari)', bn: (b) => `${b} তরকারি`, part: 70, oil: 4, onion: 5, water: 21, sodium: 240 },
  ],
  LEAFY: [{ key: 'bhaji', en: 'stir-fried (shak bhaji)', bn: (b) => `${b} ভাজি`, part: 92, oil: 5, onion: 3, sodium: 230 }],
};
const BHORTA: Prep = { key: 'bhorta', en: 'mashed (bhorta)', bn: (b) => `${b} ভর্তা`, part: 88, oil: 4, onion: 8, sodium: 300 };
const BHORTA_OK = new Set(['shim', 'tomato', 'kacha-kola', 'mishti-kumra', 'lau', 'potol', 'dherosh', 'korola', 'kakrol', 'mula', 'kochu', 'mete-alu', 'mukhi-kochu', 'ol', 'kacha-tomato', 'kacha-kathal', 'jackfruit-seed', 'mocha', 'chichinga', 'jhinga', 'dhundul', 'kumra-chalkumra', 'kacha-pepe']);
const NO_PREP = new Set(['peyaj', 'roshun', 'ada', 'kacha-morich', 'capsicum', 'shosha', 'cucumber-khira', 'tomato-cherry', 'sweet-corn', 'baby-corn', 'mushroom', 'kakrol-small', 'beetroot', 'dhonepata', 'pudina', 'mint-leaf-fresh', 'lettuce', 'spring-onion', 'rui-head', 'tuna-canned', 'fish-ball', 'hilsa-roe', 'shutki', 'shutki-loitta', 'shutki-chingri', 'sausage-chicken', 'nugget-chicken', 'kebab-sheekh', 'beef-bone-broth', 'fried-chicken', 'chicken-tikka', 'grilled-chicken', 'kebab-bot', 'chicken-curry-meat', 'jackfruit-seed-x']);
const KEYS = ['kcal', 'protein', 'carb', 'fat', 'fibre', 'sugar', 'sodium', 'potassium', 'calcium', 'iron', 'vitC'];
const ONION = { kcal: 40, protein: 1.1, carb: 9.3, fat: 0.1, fibre: 1.7, sugar: 4.2, sodium: 4, potassium: 146, calcium: 23, iron: 0.2, vitC: 7.4 } as Record<string, number>;
function cook(b: FoodRow, p: Prep): FoodRow {
  const n: Record<string, number> = {};
  for (const k of KEYS) {
    let v = ((b.per100g as any)[k] ?? 0) * p.part / 100 + (ONION[k] * (p.onion ?? 0)) / 100;
    if (k === 'kcal') v += p.oil * 8.84;
    if (k === 'fat') v += p.oil;
    if (k === 'sodium') v += p.sodium;
    n[k] = Math.round(v * 10) / 10;
  }
  const en = `${(b.name as L).en}, ${p.en}`;
  const cautions: L[] = n.sodium >= 600 ? [l('High in salt; keep portions small.', 'লবণ বেশি; পরিমাণ কম রাখুন।')] : [];
  if (p.key === 'bhaja') cautions.push(l('Fried: more oil than a curry. Use little oil and drain it.', 'ভাজা: ঝোলের চেয়ে তেল বেশি। অল্প তেলে ভাজুন, তেল ঝরিয়ে নিন।'));
  return {
    ...b, id: `${b.id}-${p.key}`, name: l(en, p.bn((b.name as L).bn)), synonyms: [], per100g: n, conditionTags: tags(b.group, n, b.gi, `${b.id}-${p.key}`),
    portions: b.group === 'FISH' || b.group === 'MEAT' ? [{ label: l('1 piece with gravy', '১ পিস ঝোলসহ'), grams: 120 }, { label: l('1 bowl', '১ বাটি'), grams: 200 }] : [{ label: l('½ cup', 'আধা কাপ'), grams: 75 }, { label: l('1 cup', '১ কাপ'), grams: 150 }],
    benefits: b.benefits, cautions: [...b.cautions.filter((c) => !c.en.startsWith('High in salt')), ...cautions],
    sources: [...b.sources, { name: 'DayScore recipe estimate from the raw item (oil, onion, water and salt added)', url: '' }],
  };
}
const cooked: FoodRow[] = base.flatMap((b) => {
  if (NO_PREP.has(b.id)) return [];
  const list = [...(PREPS[b.group] ?? [])];
  if (BHORTA_OK.has(b.id)) list.push(BHORTA);
  return list.map((p) => cook(b, p)).filter((c) => !seen.has(c.id));
});
export const foods: FoodRow[] = [...base, ...cooked];

/** Bangladeshi dishes as ingredient lists (grams per serving); nutrients are computed from the items above. */
const D: [string, string, string, [string, number][]][] = [
  ['khichuri', 'Khichuri', 'খিচুড়ি', [['rice-white-cooked', 150], ['masoor-dal', 80], ['soybean-oil', 8], ['peyaj', 15]]],
  ['dal-bhat', 'Rice and dal', 'ডাল-ভাত', [['rice-white-cooked', 250], ['masoor-dal', 150], ['soybean-oil', 5]]],
  ['machh-bhat', 'Fish curry with rice', 'মাছ-ভাত', [['rice-white-cooked', 250], ['rui', 80], ['tomato', 30], ['soybean-oil', 8]]],
  ['ilish-bhaja', 'Fried hilsa with rice', 'ইলিশ ভাজা-ভাত', [['rice-white-cooked', 200], ['hilsa', 80], ['mustard-oil', 10]]],
  ['murgi-bhat', 'Chicken curry with rice', 'মুরগির ঝোল-ভাত', [['rice-white-cooked', 250], ['chicken-curry-meat', 90], ['alu', 50], ['soybean-oil', 10]]],
  ['beef-bhuna', 'Beef bhuna', 'গরুর মাংস ভুনা', [['beef', 120], ['peyaj', 30], ['soybean-oil', 15]]],
  ['biriyani', 'Kacchi biryani', 'কাচ্চি বিরিয়ানি', [['rice-white-cooked', 220], ['mutton', 90], ['alu', 60], ['ghee', 15]]],
  ['tehari', 'Tehari', 'তেহারি', [['rice-white-cooked', 220], ['beef', 70], ['soybean-oil', 15]]],
  ['alu-bhorta', 'Mashed potato (alu bhorta)', 'আলু ভর্তা', [['alu', 150], ['mustard-oil', 5], ['peyaj', 10], ['kacha-morich', 3]]],
  ['begun-bhorta', 'Mashed brinjal (begun bhorta)', 'বেগুন ভর্তা', [['begun', 150], ['mustard-oil', 5], ['peyaj', 10]]],
  ['shak-bhaji', 'Stir-fried greens', 'শাক ভাজি', [['lalshak', 150], ['soybean-oil', 6], ['roshun', 5]]],
  ['mixed-sobji', 'Mixed vegetable curry', 'মিশ্র সবজি', [['lau', 60], ['mishti-kumra', 50], ['alu', 40], ['potol', 40], ['soybean-oil', 8]]],
  ['dim-bhuna', 'Egg curry', 'ডিম ভুনা', [['egg-chicken', 100], ['peyaj', 30], ['tomato', 30], ['soybean-oil', 10]]],
  ['dim-bhaji', 'Fried egg', 'ডিম ভাজি', [['egg-chicken', 50], ['soybean-oil', 5]]],
  ['ruti-sobji', 'Roti with vegetables', 'রুটি-সবজি', [['atta-roti', 80], ['badhakopi', 100], ['soybean-oil', 5]]],
  ['paratha-dim', 'Paratha with egg', 'পরোটা-ডিম', [['paratha', 90], ['egg-chicken', 50], ['soybean-oil', 5]]],
  ['chira-doi', 'Flattened rice with yoghurt and banana', 'চিড়া-দই-কলা', [['flattened-rice', 50], ['doi', 120], ['kola', 80]]],
  ['muri-chanachur', 'Puffed rice with chanachur', 'মুড়ি-চানাচুর', [['puffed-rice', 40], ['chanachur', 20], ['peyaj', 10]]],
  ['oats-milk', 'Oats with milk', 'দুধ দিয়ে ওটস', [['oats', 40], ['milk-low-fat', 200], ['kola', 50]]],
  ['iftar-plate', 'Iftar plate (chola, piyaju, muri, dates)', 'ইফতার প্লেট (ছোলা, পেঁয়াজু, মুড়ি, খেজুর)', [['chola', 80], ['dal-boro', 40], ['puffed-rice', 30], ['khejur', 24]]],
  ['halim', 'Haleem', 'হালিম', [['masoor-dal', 100], ['beef', 60], ['barley', 50], ['soybean-oil', 8]]],
  ['fish-light-jhol', 'Light fish stew (patla jhol)', 'পাতলা মাছের ঝোল', [['tilapia', 80], ['lau', 80], ['tomato', 30], ['soybean-oil', 5]]],
  ['mola-chorchori', 'Small fish with vegetables', 'মলা মাছের চচ্চড়ি', [['mola', 60], ['alu', 50], ['begun', 50], ['mustard-oil', 6]]],
  ['dal-light', 'Thin lentil soup', 'পাতলা ডাল', [['masoor-dal', 150]]],
  ['chicken-soup', 'Chicken vegetable soup', 'মুরগি-সবজির স্যুপ', [['chicken-curry-meat', 60], ['gajor', 40], ['badhakopi', 40]]],
  ['fruit-bowl', 'Seasonal fruit bowl', 'মৌসুমি ফলের বাটি', [['peyara', 80], ['pepe', 80], ['kola', 60]]],
  ['salad', 'Cucumber-tomato salad', 'শসা-টমেটোর সালাদ', [['shosha', 80], ['tomato', 60], ['lebu', 5]]],
  ['suji-halua', 'Semolina halwa', 'সুজির হালুয়া', [['halua-suji', 100]]],
  ['payesh-bowl', 'Payesh', 'পায়েস', [['payesh', 150]]],
  ['chotpoti-plate', 'Chotpoti plate', 'চটপটি', [['chotpoti', 200]]],
  ['panta-ilish', 'Panta bhat with hilsa', 'পান্তা-ইলিশ', [['rice-pantabhat', 250], ['hilsa-bhaja', 80], ['peyaj', 15], ['kacha-morich', 3]]],
  ['polao-roast', 'Polao with chicken roast', 'পোলাও-রোস্ট', [['rice-polao-cooked', 200], ['chicken-broiler-bhuna', 120]]],
  ['morog-polao', 'Morog polao', 'মোরগ পোলাও', [['rice-polao-cooked', 220], ['chicken-deshi-jhol', 100]]],
  ['beef-khichuri', 'Beef khichuri', 'গরুর মাংসের খিচুড়ি', [['rice-white-cooked', 150], ['mung-dal', 60], ['beef-bhuna', 80], ['soybean-oil', 6]]],
  ['bhuna-khichuri-egg', 'Bhuna khichuri with egg', 'ডিম ভুনা খিচুড়ি', [['rice-white-cooked', 150], ['mung-dal', 70], ['egg-boiled', 50], ['soybean-oil', 10]]],
  ['shutki-bhorta', 'Dried fish bhorta', 'শুঁটকি ভর্তা', [['shutki-loitta', 30], ['peyaj', 30], ['kacha-morich', 5], ['mustard-oil', 6], ['roshun', 5]]],
  ['dal-bhorta', 'Lentil bhorta', 'ডাল ভর্তা', [['masoor-dal-thick', 100], ['peyaj', 15], ['mustard-oil', 4]]],
  ['chingri-bhorta', 'Shrimp bhorta', 'চিংড়ি ভর্তা', [['chingri', 60], ['peyaj', 20], ['mustard-oil', 5], ['kacha-morich', 3]]],
  ['lau-chingri', 'Bottle gourd with shrimp', 'লাউ-চিংড়ি', [['lau', 150], ['chingri', 40], ['soybean-oil', 6]]],
  ['ilish-paturi', 'Hilsa paturi (steamed in leaf)', 'ইলিশ পাতুরি', [['hilsa', 90], ['sorisha', 6], ['mustard-oil', 6], ['kacha-morich', 3]]],
  ['shorshe-ilish', 'Hilsa in mustard sauce', 'সরষে ইলিশ', [['hilsa', 90], ['sorisha', 8], ['mustard-oil', 8]]],
  ['rui-kalia', 'Rui kalia', 'রুই মাছের কালিয়া', [['rui', 90], ['peyaj', 30], ['doi-tok', 20], ['soybean-oil', 10]]],
  ['chicken-rezala', 'Chicken rezala', 'মুরগির রেজালা', [['chicken-broiler', 100], ['doi-tok', 30], ['peyaj', 25], ['ghee', 8]]],
  ['mutton-kosha', 'Mutton kosha', 'খাসির মাংস কষা', [['goat-meat', 110], ['peyaj', 30], ['alu', 40], ['soybean-oil', 12]]],
  ['kala-bhuna', 'Kala bhuna (beef)', 'কালা ভুনা', [['beef', 120], ['peyaj', 30], ['mustard-oil', 15]]],
  ['nihari-plate', 'Nihari with naan', 'নেহারি-নান', [['beef-bone-broth', 250], ['naan', 90]]],
  ['chicken-biryani', 'Chicken biryani', 'চিকেন বিরিয়ানি', [['rice-basmati-cooked', 220], ['chicken-broiler', 90], ['alu', 50], ['ghee', 10]]],
  ['fried-rice-chicken', 'Chicken fried rice', 'চিকেন ফ্রায়েড রাইস', [['fried-rice', 250], ['chicken-breast', 50]]],
  ['chinese-veg', 'Chinese mixed vegetables', 'চায়নিজ সবজি', [['badhakopi', 60], ['gajor', 40], ['capsicum', 30], ['broccoli', 40], ['soybean-oil', 6], ['soy-sauce', 5]]],
  ['thai-soup', 'Thai soup', 'থাই স্যুপ', [['chicken-breast', 40], ['chingri', 20], ['egg-white', 20], ['corn-flour', 8], ['mushroom', 20]]],
  ['pitha-plate', 'Winter pitha plate', 'শীতের পিঠার থালা', [['pitha-chitoi', 80], ['pitha-bhapa', 80], ['khejur-gur', 20]]],
  ['muri-ghonto', 'Fish head with rice (muri ghonto)', 'মুড়িঘণ্ট', [['rui-head', 80], ['rice-white-cooked', 60], ['mung-dal', 30], ['soybean-oil', 8]]],
  ['shukto', 'Shukto (mixed bitter vegetables)', 'শুক্তো', [['korola', 30], ['mishti-alu', 40], ['begun', 40], ['shim', 30], ['milk-cow', 30], ['ghee', 5]]],
  ['labra', 'Labra (mixed vegetables)', 'লাবড়া', [['mishti-kumra', 60], ['mula', 40], ['alu', 40], ['begun', 40], ['soybean-oil', 8]]],
  ['egg-paratha-roll', 'Egg roll', 'এগ রোল', [['paratha', 90], ['egg-omelette', 60], ['peyaj', 15], ['ketchup', 10]]],
  ['breakfast-ruti-dim-dal', 'Roti, egg and dal breakfast', 'রুটি-ডিম-ডাল নাস্তা', [['atta-roti', 80], ['egg-boiled', 50], ['masoor-dal', 100]]],
  ['oats-khichuri', 'Oats khichuri', 'ওটসের খিচুড়ি', [['oats', 40], ['mung-dal', 60], ['gajor', 30], ['soybean-oil', 4]]],
  ['diabetic-plate', 'Balanced plate: half vegetables', 'সুষম থালা: অর্ধেক সবজি', [['rice-red-cooked', 120], ['lalshak-bhaji', 100], ['rui-jhol', 120], ['masoor-dal', 100], ['shosha', 50]]],
  ['iftar-light', 'Light iftar (dates, fruit, chira)', 'হালকা ইফতার (খেজুর, ফল, চিড়া)', [['khejur', 24], ['peyara', 80], ['flattened-rice', 30], ['doi-tok', 100]]],
  ['sehri-plate', 'Sehri plate', 'সেহরির থালা', [['rice-white-cooked', 200], ['chicken-broiler-jhol', 120], ['masoor-dal', 100], ['milk-cow', 150], ['kola', 80]]],
];
export const dishes = D.map(([id, en, bn, comps]) => {
  const by = new Map(foods.map((f) => [f.id, f]));
  const total = comps.reduce((s, [, g]) => s + g, 0);
  const keys = ['kcal', 'protein', 'carb', 'fat', 'fibre', 'sugar', 'sodium', 'potassium', 'calcium', 'iron', 'vitC'];
  const per100g = Object.fromEntries(keys.map((k) => [k, Math.round((comps.reduce((s, [fid, g]) => s + ((by.get(fid)?.per100g as any)?.[k] ?? 0) * g / 100, 0) / total) * 1000) / 10]));
  return { id, name: l(en, bn), components: comps.map(([foodId, grams]) => ({ foodId, grams })), per100g, servingG: total, status: 'PUBLISHED' as const };
});
