/**
 * M52 (Master Part H.3): first set of stories of good people and wisdom cards. Create-only: an admin's edits are never
 * overwritten. Stories from a faith's tradition and faith sayings are stored as REVIEW and stay hidden in the app until
 * a faith reviewer publishes them. Stories from history and general proverbs are published, without a reviewer date.
 */
import { minutesOf } from '../stories';

const l = (en: string, bn: string) => ({ en, bn });
type Story = { id: string; religionCode: string; virtue: string; title: ReturnType<typeof l>; body: ReturnType<typeof l>; lesson: ReturnType<typeof l>; action?: ReturnType<typeof l>; reference: string };

const STORIES: Story[] = [
  // ---- From history: for everyone ------------------------------------------------------------------------------------
  { id: 'h-vidyasagar', religionCode: 'ALL', virtue: 'HARD_WORK', reference: 'Banglapedia, "Vidyasagar, Pundit Iswar Chandra"',
    title: l('The boy who read under the street lamp', 'রাস্তার বাতির নিচে পড়া ছেলেটি'),
    body: l('Ishwar Chandra was born in 1820 in a poor family in Birsingha village. When he came to Kolkata to study, his father could not afford oil for a lamp at home every night. So the boy took his books outside and read under the gas lamps of the street. He cooked for the family, washed up, and still studied late into the night. He passed every examination with such results that Sanskrit College gave him the title "Vidyasagar", ocean of learning. Later he rewrote the Bengali alphabet book so that children could learn easily, opened schools for girls, and worked for years so that widows could marry again. He never forgot what it was like to want to learn and have nothing.',
      'ঈশ্বরচন্দ্রের জন্ম ১৮২০ সালে, বীরসিংহ গ্রামের এক গরিব পরিবারে। পড়তে কলকাতায় এলে বাবার পক্ষে প্রতি রাতে ঘরে বাতির তেল জোগানো সম্ভব ছিল না। ছেলেটি তাই বই নিয়ে বাইরে গিয়ে রাস্তার গ্যাসবাতির নিচে পড়ত। সে পরিবারের রান্না করত, বাসন মাজত, তারপরও গভীর রাত পর্যন্ত পড়ত। প্রতিটি পরীক্ষায় এত ভালো ফল করল যে সংস্কৃত কলেজ তাকে উপাধি দিল "বিদ্যাসাগর", অর্থাৎ বিদ্যার সাগর। পরে তিনি শিশুদের সহজে শেখার জন্য বর্ণপরিচয় লিখলেন, মেয়েদের জন্য স্কুল খুললেন, আর বিধবাদের আবার বিয়ের অধিকারের জন্য বছরের পর বছর কাজ করলেন। শিখতে চেয়েও কিছু না থাকার কষ্ট তিনি কখনো ভোলেননি।'),
    lesson: l('A lack of means is not a lack of a way.', 'উপায় কম থাকা মানে পথ বন্ধ নয়।'),
    action: l('Read or learn something for 15 minutes today', 'আজ ১৫ মিনিট কিছু পড়ুন বা শিখুন') },
  { id: 'h-rokeya', religionCode: 'ALL', virtue: 'PATIENCE', reference: 'Banglapedia, "Rokeya, Begum"',
    title: l('A school that began with five girls', 'পাঁচজন ছাত্রী নিয়ে শুরু হওয়া স্কুল'),
    body: l('Rokeya was born in 1880 in Pairaband, Rangpur, in a family where girls were not sent to school. At night, when the house slept, her elder brother Ibrahim taught her Bangla and English by candlelight. She kept learning and began to write. After her husband died she opened a school for girls in Bhagalpur in 1909 with only five students, and moved it to Kolkata in 1911. Families did not want to send their daughters, so she went from house to house, explaining, and arranged a covered carriage so the girls could come. She ran the school for twenty-four years, through criticism and money trouble, until the day she died in 1932. Thousands of girls studied because one woman did not give up.',
      'রোকেয়ার জন্ম ১৮৮০ সালে রংপুরের পায়রাবন্দে, এমন এক পরিবারে যেখানে মেয়েদের স্কুলে পাঠানো হতো না। রাতে সবাই ঘুমালে বড় ভাই ইব্রাহিম মোমবাতির আলোয় তাঁকে বাংলা ও ইংরেজি শেখাতেন। তিনি শিখতে থাকলেন, লিখতে শুরু করলেন। স্বামীর মৃত্যুর পর ১৯০৯ সালে ভাগলপুরে মাত্র পাঁচজন ছাত্রী নিয়ে মেয়েদের স্কুল খুললেন, ১৯১১ সালে সেটি কলকাতায় আনলেন। পরিবারগুলো মেয়েদের পাঠাতে চাইত না, তাই তিনি বাড়ি বাড়ি গিয়ে বোঝাতেন, আর মেয়েদের আসার জন্য পর্দা-ঢাকা গাড়ির ব্যবস্থা করলেন। সমালোচনা আর টাকার কষ্টের মধ্যেও চব্বিশ বছর, ১৯৩২ সালে মৃত্যুর দিন পর্যন্ত, তিনি স্কুল চালিয়েছেন। একজন হাল ছাড়েননি বলে হাজারো মেয়ে পড়তে পেরেছে।'),
    lesson: l('Big changes start small and need many patient years.', 'বড় পরিবর্তন ছোট থেকে শুরু হয়, আর লাগে অনেক বছরের ধৈর্য।'),
    action: l('Do one small step of a long goal today', 'আজ একটি বড় লক্ষ্যের একটি ছোট ধাপ করুন') },
  { id: 'h-mohsin', religionCode: 'ALL', virtue: 'KINDNESS', reference: 'Banglapedia, "Mohsin, Haji Muhammad"',
    title: l('The rich man who kept nothing', 'যে ধনী মানুষ নিজের জন্য কিছু রাখেননি'),
    body: l('Haji Muhammad Mohsin of Hooghly inherited a very large estate from his sister Mannujan Khanam in 1803. He had no wish to live in luxury. He lived simply, wore plain clothes, and at night went out quietly to find people who were hungry or sick. In 1806 he signed a deed giving his whole estate to a trust for education, medical care and help for the poor. He died in 1812, but the Mohsin Fund went on paying for schools, colleges and student stipends across Bengal for more than a century; Hooghly Mohsin College still carries his name. People call him "Danbir", the hero of giving.',
      'হুগলির হাজী মুহম্মদ মহসীন ১৮০৩ সালে বোন মন্নুজান খানমের কাছ থেকে বিশাল সম্পত্তি পান। বিলাসে থাকার ইচ্ছা তাঁর ছিল না। তিনি সাদাসিধে থাকতেন, সাধারণ কাপড় পরতেন, আর রাতে চুপচাপ বেরিয়ে ক্ষুধার্ত ও অসুস্থ মানুষ খুঁজতেন। ১৮০৬ সালে তিনি দলিল করে পুরো সম্পত্তি শিক্ষা, চিকিৎসা ও গরিবের সাহায্যের জন্য ট্রাস্টে দিয়ে দেন। ১৮১২ সালে তাঁর মৃত্যু হয়, কিন্তু মহসীন ফান্ড এক শতাব্দীরও বেশি সময় ধরে বাংলাজুড়ে স্কুল, কলেজ ও ছাত্রবৃত্তির খরচ জুগিয়েছে; হুগলি মহসীন কলেজ আজও তাঁর নাম বহন করছে। মানুষ তাঁকে ডাকে "দানবীর"।'),
    lesson: l('What you give away keeps working after you.', 'যা দান করেন, তা আপনার পরেও কাজ করে যায়।'),
    action: l('Give something small to someone in need today', 'আজ অভাবী কাউকে ছোট কিছু দিন') },
  { id: 'h-jcbose', religionCode: 'ALL', virtue: 'HONESTY', reference: 'Banglapedia, "Bose, Sir Jagadish Chandra"',
    title: l('Three years of work without taking the pay', 'তিন বছর বেতন না নিয়ে কাজ'),
    body: l('In 1885 Jagadish Chandra Bose became a professor of physics at Presidency College, Kolkata. He found that Indian professors were paid much less than European ones for the same work. He did not shout and he did not leave. He simply refused to accept the smaller salary, and went on teaching every class with full care. This lasted three years, and his family lived with real hardship. In the end the college accepted that he was right, made his post permanent and paid him the full salary for all three years. In a small room of that same college he later did experiments with radio waves and with plants that made him known around the world.',
      '১৮৮৫ সালে জগদীশচন্দ্র বসু কলকাতার প্রেসিডেন্সি কলেজে পদার্থবিজ্ঞানের অধ্যাপক হন। তিনি দেখলেন, একই কাজের জন্য ভারতীয় অধ্যাপকদের বেতন ইউরোপীয়দের চেয়ে অনেক কম। তিনি চেঁচামেচি করলেন না, চাকরিও ছাড়লেন না। শুধু কম বেতন নিতে অস্বীকার করলেন, আর পুরো যত্নে প্রতিটি ক্লাস নিতে থাকলেন। এভাবে তিন বছর চলল, পরিবারকে সত্যিই কষ্টে থাকতে হলো। শেষে কলেজ মেনে নিল যে তিনিই ঠিক, চাকরি স্থায়ী করল এবং তিন বছরের পুরো বেতন একসাথে দিল। সেই কলেজেরই ছোট একটি ঘরে পরে তিনি বেতার তরঙ্গ আর উদ্ভিদ নিয়ে এমন পরীক্ষা করেন, যা তাঁকে সারা পৃথিবীতে পরিচিত করে।'),
    lesson: l('You can stand for what is fair and still do your work well.', 'ন্যায়ের পক্ষে দাঁড়িয়েও নিজের কাজ ভালোভাবে করা যায়।'),
    action: l('Do one task today with full care, even if nobody checks', 'আজ একটি কাজ পুরো যত্নে করুন, কেউ না দেখলেও') },

  // ---- From each faith's tradition: hidden until a faith reviewer publishes -------------------------------------------
  { id: 'i-thirsty-dog', religionCode: 'ISLAM', virtue: 'KINDNESS', reference: 'Sahih al-Bukhari 2363; Sahih Muslim 2244',
    title: l('Water for a thirsty dog', 'তৃষ্ণার্ত কুকুরকে পানি'),
    body: l('The Prophet (peace be upon him) told of a man who was walking on a road and became very thirsty. He found a well, climbed down, drank and came out. Then he saw a dog panting and licking the wet earth from thirst. The man said to himself that this dog was suffering as he had suffered. He climbed down the well again, filled his leather sock with water, held it in his mouth while he climbed up, and gave the dog a drink. Allah accepted his deed and forgave him. The companions asked whether there is a reward for kindness to animals. He answered that there is a reward for kindness to every living being.',
      'নবীজি (সা.) এক ব্যক্তির কথা বলেছেন, যিনি পথে চলতে চলতে খুব তৃষ্ণার্ত হন। একটি কূপ পেয়ে তাতে নেমে পানি পান করে উঠে এলেন। তখন দেখলেন একটি কুকুর হাঁপাচ্ছে আর তৃষ্ণায় ভেজা মাটি চাটছে। লোকটি ভাবলেন, আমার যে কষ্ট হয়েছিল এই কুকুরেরও সেই কষ্ট হচ্ছে। তিনি আবার কূপে নামলেন, চামড়ার মোজায় পানি ভরলেন, সেটি মুখে কামড়ে ধরে উপরে উঠলেন এবং কুকুরটিকে পান করালেন। আল্লাহ তাঁর এই কাজ কবুল করলেন ও তাঁকে ক্ষমা করে দিলেন। সাহাবিরা জিজ্ঞেস করলেন, পশুর প্রতি দয়াতেও কি সওয়াব আছে? তিনি বললেন, প্রতিটি প্রাণীর প্রতি দয়াতেই সওয়াব আছে।'),
    lesson: l('No act of mercy is too small.', 'দয়ার কোনো কাজই ছোট নয়।'),
    action: l('Put out water or food for a bird or an animal', 'পাখি বা কোনো প্রাণীর জন্য পানি বা খাবার রাখুন') },
  { id: 'i-three-cave', religionCode: 'ISLAM', virtue: 'PARENTS', reference: 'Sahih al-Bukhari 2272; Sahih Muslim 2743',
    title: l('Three men in a cave', 'গুহায় আটকে পড়া তিনজন'),
    body: l('The Prophet (peace be upon him) told of three men who took shelter in a cave. A rock rolled down and closed the entrance. They said that only their sincere deeds could save them, and each prayed by one. The first said he had old parents and never gave milk to anyone before them; one night he came home late, found them asleep, and stood with the bowl in his hand until dawn rather than wake them or feed his children first. The rock moved a little. The second spoke of holding back from a wrong act out of fear of Allah. The third had kept a worker\'s unpaid wage, invested it, and gave him the whole herd it had grown into. The rock moved away and they walked out.',
      'নবীজি (সা.) তিন ব্যক্তির কথা বলেছেন, যাঁরা একটি গুহায় আশ্রয় নিয়েছিলেন। একটি পাথর গড়িয়ে এসে গুহার মুখ বন্ধ করে দিল। তাঁরা বললেন, খাঁটি নেক আমলই কেবল আমাদের বাঁচাতে পারে; প্রত্যেকে একটি করে আমলের উসিলায় দোয়া করলেন। প্রথমজন বললেন, তাঁর বৃদ্ধ মা-বাবা ছিলেন, তাঁদের আগে তিনি কাউকে দুধ দিতেন না; এক রাতে ফিরতে দেরি হলে দেখেন তাঁরা ঘুমিয়ে গেছেন, তখন তাঁদের না জাগিয়ে, সন্তানদেরও আগে না দিয়ে পাত্র হাতে ভোর পর্যন্ত দাঁড়িয়ে রইলেন। পাথর একটু সরল। দ্বিতীয়জন বললেন, আল্লাহর ভয়ে তিনি একটি অন্যায় থেকে বিরত ছিলেন। তৃতীয়জন এক শ্রমিকের না-নেওয়া মজুরি খাটিয়ে বাড়িয়েছিলেন, পরে পুরো পশুর পালটিই তাকে ফিরিয়ে দেন। পাথর সরে গেল, তাঁরা বেরিয়ে এলেন।'),
    lesson: l('Serving parents and paying people fairly are deeds that open closed doors.', 'মা-বাবার সেবা আর মানুষের পাওনা ঠিকমতো দেওয়া এমন আমল, যা বন্ধ দরজা খুলে দেয়।'),
    action: l('Call or sit with your parents for ten minutes today', 'আজ দশ মিনিট মা-বাবাকে ফোন করুন বা পাশে বসুন') },
  { id: 'i-jar-of-gold', religionCode: 'ISLAM', virtue: 'HONESTY', reference: 'Sahih al-Bukhari 3472; Sahih Muslim 1721',
    title: l('The jar of gold nobody wanted to keep', 'যে সোনার কলসি কেউ রাখতে চায়নি'),
    body: l('The Prophet (peace be upon him) told of a man who bought a piece of land from another. While digging he found a jar full of gold. He went back to the seller and said: take your gold, I bought the land from you, not the gold. The seller said: I sold you the land with everything in it. Neither would take it. They went to a third man to judge between them. He asked: do you have children? One said he had a son, the other a daughter. He said: marry the boy to the girl, spend from the gold on them, and give some in charity.',
      'নবীজি (সা.) এক ব্যক্তির কথা বলেছেন, যিনি আরেকজনের কাছ থেকে একখণ্ড জমি কিনেছিলেন। মাটি খুঁড়তে গিয়ে তিনি সোনাভর্তি একটি কলসি পেলেন। তিনি বিক্রেতার কাছে ফিরে গিয়ে বললেন, আপনার সোনা নিন; আমি জমি কিনেছি, সোনা কিনিনি। বিক্রেতা বললেন, আমি জমি ও তার ভেতরের সবকিছুই আপনাকে বিক্রি করেছি। কেউই নিতে রাজি হলেন না। তাঁরা মীমাংসার জন্য তৃতীয় একজনের কাছে গেলেন। তিনি জিজ্ঞেস করলেন, আপনাদের সন্তান আছে? একজন বললেন তাঁর একটি ছেলে আছে, অন্যজন বললেন তাঁর একটি মেয়ে আছে। তিনি বললেন, ছেলেটির সাথে মেয়েটির বিয়ে দিন, সোনা থেকে তাদের জন্য খরচ করুন, আর কিছু দান করুন।'),
    lesson: l('An honest person is more afraid of taking too much than of getting too little.', 'সৎ মানুষ কম পাওয়ার চেয়ে বেশি নিয়ে ফেলাকে বেশি ভয় পান।'),
    action: l('Return or settle one thing you owe someone', 'কারও পাওনা একটি জিনিস ফেরত দিন বা মিটিয়ে দিন') },
  { id: 'hi-shravan', religionCode: 'HINDUISM', virtue: 'PARENTS', reference: 'Valmiki Ramayana, Ayodhya Kanda, sargas 63-64',
    title: l('Shravan Kumar and his parents', 'শ্রবণ কুমার ও তাঁর মা-বাবা'),
    body: l('The Ramayana tells of a young ascetic, remembered as Shravan Kumar, whose mother and father were old and blind. He was their eyes and their hands. He fetched their water, cooked their food and led them wherever they needed to go. One evening he went to the river Sarayu to fill a pitcher for them. King Dasharatha, hunting in the dark, heard the gurgle of the pitcher, thought it was an animal drinking, and shot an arrow at the sound. The dying boy did not curse him. His only words were for his parents: they are thirsty and waiting, please take the water to them. Dasharatha carried the pitcher to the old couple himself and told them the truth.',
      'রামায়ণে এক তরুণ তপস্বীর কথা আছে, যাঁকে শ্রবণ কুমার নামে মানুষ মনে রেখেছে। তাঁর মা-বাবা ছিলেন বৃদ্ধ ও অন্ধ। তিনিই ছিলেন তাঁদের চোখ ও হাত। তিনি তাঁদের জল এনে দিতেন, রান্না করতেন, যেখানে যাওয়ার দরকার নিয়ে যেতেন। এক সন্ধ্যায় তিনি তাঁদের জন্য কলসি ভরতে সরযূ নদীতে গেলেন। অন্ধকারে শিকারে থাকা রাজা দশরথ কলসির শব্দ শুনে ভাবলেন কোনো পশু জল খাচ্ছে, আর শব্দ লক্ষ করে তীর ছুড়লেন। মৃত্যুপথযাত্রী ছেলেটি তাঁকে অভিশাপ দিলেন না। তাঁর একটিই কথা ছিল মা-বাবাকে নিয়ে: ওঁরা তৃষ্ণার্ত, অপেক্ষা করছেন, জলটুকু ওঁদের কাছে পৌঁছে দিন। দশরথ নিজে কলসি নিয়ে সেই বৃদ্ধ দম্পতির কাছে গেলেন এবং সত্য কথা বললেন।'),
    lesson: l('Caring for parents is done in small daily acts.', 'মা-বাবার সেবা হয় প্রতিদিনের ছোট ছোট কাজে।'),
    action: l('Do one small thing for your parents or an elder today', 'আজ মা-বাবা বা কোনো গুরুজনের জন্য একটি ছোট কাজ করুন') },
  { id: 'hi-sudama', religionCode: 'HINDUISM', virtue: 'KINDNESS', reference: 'Bhagavata Purana, Canto 10, chapters 80-81',
    title: l('Sudama\'s handful of flattened rice', 'সুদামার এক মুঠো চিঁড়ে'),
    body: l('Sudama and Krishna had studied together as boys in the ashram of the teacher Sandipani. Years later Krishna was the king of Dwarka and Sudama was a very poor brahmin. His wife asked him to visit his old friend. Sudama had nothing to bring except a little flattened rice tied in a cloth, and he was ashamed of it. Krishna ran to meet him, washed his tired feet himself and seated him on his own couch. He found the small bundle, ate the rice with joy and said it was the sweetest gift. Sudama could not bring himself to ask for anything. When he walked home, he found that his hut had become a fine house.',
      'সুদামা আর কৃষ্ণ ছোটবেলায় গুরু সান্দীপনির আশ্রমে একসাথে পড়েছিলেন। অনেক বছর পরে কৃষ্ণ দ্বারকার রাজা, আর সুদামা খুব গরিব এক ব্রাহ্মণ। স্ত্রী তাঁকে পুরোনো বন্ধুর কাছে যেতে বললেন। নিয়ে যাওয়ার মতো সুদামার কিছুই ছিল না, শুধু কাপড়ে বাঁধা একটু চিঁড়ে, আর তা নিয়ে তিনি লজ্জা পাচ্ছিলেন। কৃষ্ণ ছুটে এসে তাঁকে জড়িয়ে ধরলেন, নিজের হাতে তাঁর ক্লান্ত পা ধুইয়ে দিলেন, নিজের আসনে বসালেন। ছোট পুঁটলিটি খুঁজে পেয়ে আনন্দে চিঁড়ে খেলেন আর বললেন, এটাই সবচেয়ে মধুর উপহার। সুদামা মুখ ফুটে কিছু চাইতে পারলেন না। বাড়ি ফিরে দেখলেন, তাঁর কুঁড়েঘর সুন্দর এক বাড়ি হয়ে গেছে।'),
    lesson: l('A gift is measured by the love in it, and a true friend does not look at your purse.', 'উপহারের মাপ তার ভেতরের ভালোবাসায়; প্রকৃত বন্ধু আপনার থলির দিকে তাকায় না।'),
    action: l('Get in touch with an old friend today', 'আজ একজন পুরোনো বন্ধুর খোঁজ নিন') },
  { id: 'b-kisa-gotami', religionCode: 'BUDDHISM', virtue: 'PATIENCE', reference: 'Dhammapada Commentary on verse 114; Therigatha 10.1 commentary',
    title: l('Kisa Gotami and the mustard seed', 'কিসা গৌতমী ও সরিষার দানা'),
    body: l('Kisa Gotami\'s only child died when he was still small. Wild with grief, she carried him from house to house asking for medicine. Someone sent her to the Buddha. He said: bring me a handful of mustard seed from a house where no one has ever died. She went from door to door. Every family gladly offered the seed, but when she asked, each one had lost someone: a father, a mother, a child. By evening she understood that she was not alone and that death comes to every home. She laid her child to rest, returned to the Buddha and asked to be taught.',
      'কিসা গৌতমীর একমাত্র সন্তান খুব ছোট বয়সে মারা যায়। শোকে পাগলপ্রায় হয়ে তিনি শিশুটিকে কোলে নিয়ে ঘরে ঘরে ওষুধ চাইতে লাগলেন। কেউ একজন তাঁকে বুদ্ধের কাছে পাঠালেন। বুদ্ধ বললেন, এমন এক ঘর থেকে এক মুঠো সরিষা নিয়ে এসো, যেখানে কখনো কেউ মারা যায়নি। তিনি দরজায় দরজায় গেলেন। প্রতিটি পরিবার খুশিমনে সরিষা দিতে চাইল, কিন্তু জিজ্ঞেস করতেই জানা গেল সবাই কাউকে না কাউকে হারিয়েছে: বাবা, মা বা সন্তান। সন্ধ্যা নাগাদ তিনি বুঝলেন তিনি একা নন, মৃত্যু প্রতিটি ঘরেই আসে। সন্তানকে শেষ বিদায় দিয়ে তিনি বুদ্ধের কাছে ফিরে এলেন এবং শিক্ষা চাইলেন।'),
    lesson: l('Sorrow becomes lighter when we see that others carry it too.', 'অন্যরাও একই দুঃখ বইছে দেখলে নিজের দুঃখ হালকা হয়।'),
    action: l('Ask someone how they are, and really listen', 'কাউকে জিজ্ঞেস করুন কেমন আছেন, আর মন দিয়ে শুনুন') },
  { id: 'b-sick-monk', religionCode: 'BUDDHISM', virtue: 'KINDNESS', reference: 'Vinaya Pitaka, Mahavagga 8.26',
    title: l('The Buddha washes a sick monk', 'অসুস্থ ভিক্ষুকে বুদ্ধের সেবা'),
    body: l('Walking through the monks\' lodgings with Ananda, the Buddha found a monk lying sick with dysentery in his own filth. Nobody was caring for him. The Buddha asked why. The monk said: I do nothing for the others, so they do nothing for me. The Buddha sent Ananda for water. He poured, Ananda washed, and together they lifted the monk onto a clean bed. Then he called the monks together and said: you have no mother and no father here to look after you. If you do not care for one another, who will? Whoever would serve me should serve the sick.',
      'আনন্দকে সাথে নিয়ে ভিক্ষুদের থাকার ঘরগুলো ঘুরে দেখার সময় বুদ্ধ দেখলেন, এক ভিক্ষু আমাশয়ে অসুস্থ হয়ে নিজের মলমূত্রের মধ্যে পড়ে আছেন। কেউ তাঁর সেবা করছে না। বুদ্ধ কারণ জানতে চাইলেন। ভিক্ষু বললেন, আমি অন্যদের জন্য কিছু করি না, তাই তাঁরাও আমার জন্য কিছু করেন না। বুদ্ধ আনন্দকে জল আনতে পাঠালেন। তিনি জল ঢাললেন, আনন্দ ধুইয়ে দিলেন, দুজনে মিলে ভিক্ষুকে পরিষ্কার বিছানায় শোয়ালেন। এরপর তিনি ভিক্ষুদের ডেকে বললেন: এখানে তোমাদের দেখাশোনার জন্য মা নেই, বাবা নেই। তোমরা একে অন্যের সেবা না করলে কে করবে? যে আমার সেবা করতে চায়, সে যেন অসুস্থের সেবা করে।'),
    lesson: l('Looking after the sick is the highest service.', 'অসুস্থের সেবাই শ্রেষ্ঠ সেবা।'),
    action: l('Check on someone who is sick or alone', 'অসুস্থ বা একা থাকা কারও খোঁজ নিন') },
  { id: 'c-samaritan', religionCode: 'CHRISTIANITY', virtue: 'KINDNESS', reference: 'Luke 10:25-37',
    title: l('The Good Samaritan', 'দয়ালু শমরীয়'),
    body: l('Jesus told of a man travelling from Jerusalem to Jericho who was attacked by robbers. They beat him, took everything and left him half dead by the road. A priest came by, saw him, and passed on the other side. A Levite did the same. Then a Samaritan came, a stranger from a people the man\'s own nation looked down on. He stopped, cleaned and bandaged the wounds, put the man on his own donkey, took him to an inn and cared for him through the night. In the morning he paid the innkeeper and promised to pay whatever more was needed on his way back. Jesus asked which of the three was a neighbour to the man, and said: go and do the same.',
      'যীশু এক লোকের কথা বলেছিলেন, যিনি যিরূশালেম থেকে যিরীহো যাচ্ছিলেন, পথে ডাকাতের হাতে পড়েন। তারা তাঁকে মেরে, সব কেড়ে নিয়ে, আধমরা অবস্থায় পথের ধারে ফেলে গেল। একজন যাজক সে পথে এলেন, তাঁকে দেখে পাশ কাটিয়ে চলে গেলেন। একজন লেবীয়ও তা-ই করলেন। এরপর এলেন একজন শমরীয়, এমন এক জাতির মানুষ, যাদের আহত লোকটির নিজের জাতি নিচু চোখে দেখত। তিনি থামলেন, ক্ষত পরিষ্কার করে বেঁধে দিলেন, নিজের গাধায় তুলে সরাইখানায় নিয়ে গেলেন, সারা রাত সেবা করলেন। সকালে সরাইখানার মালিককে টাকা দিলেন, আর বললেন ফেরার পথে বাড়তি যা লাগে মিটিয়ে দেবেন। যীশু জিজ্ঞেস করলেন, তিনজনের মধ্যে কে লোকটির প্রতিবেশী হয়েছিল? তারপর বললেন, যাও, তুমিও তেমনই করো।'),
    lesson: l('Your neighbour is whoever needs you, not only whoever is like you.', 'যার আপনাকে প্রয়োজন সে-ই আপনার প্রতিবেশী, শুধু আপনার মতো মানুষটি নয়।'),
    action: l('Help one person you do not know today', 'আজ একজন অচেনা মানুষকে সাহায্য করুন') },
  { id: 'c-talents', religionCode: 'CHRISTIANITY', virtue: 'HARD_WORK', reference: 'Matthew 25:14-30',
    title: l('The three servants and the talents', 'তিন দাস ও তালন্ত'),
    body: l('Jesus told of a man going on a long journey who trusted his property to three servants. To one he gave five talents of money, to another two, to the third one, each according to his ability. The first went to work at once and made five more. The second made two more. The third was afraid, dug a hole and hid his master\'s money in the ground. When the master came back, he praised the first two with the same words: well done, good and faithful servant; you were faithful in a little, I will set you over much. The third gave back the one talent, unused, and was told that he had wasted what he had been trusted with.',
      'যীশু এক লোকের কথা বলেছিলেন, যিনি দূর যাত্রায় যাওয়ার আগে তিন দাসের হাতে নিজের সম্পদ তুলে দেন। একজনকে পাঁচ তালন্ত, আরেকজনকে দুই, তৃতীয়জনকে এক তালন্ত দিলেন, যার যেমন সামর্থ্য। প্রথমজন সাথে সাথে কাজে লেগে আরও পাঁচ তালন্ত লাভ করল। দ্বিতীয়জন লাভ করল আরও দুই। তৃতীয়জন ভয় পেয়ে গর্ত খুঁড়ে মনিবের টাকা মাটিতে লুকিয়ে রাখল। মনিব ফিরে এসে প্রথম দুজনকে একই কথায় প্রশংসা করলেন: বেশ করেছ, উত্তম ও বিশ্বস্ত দাস; তুমি অল্পে বিশ্বস্ত ছিলে, আমি তোমাকে অনেক কিছুর ভার দেব। তৃতীয়জন অব্যবহৃত সেই এক তালন্তই ফেরত দিল, আর শুনল যে তাকে যা দিয়ে বিশ্বাস করা হয়েছিল সে তা নষ্ট করেছে।'),
    lesson: l('What you were given, large or small, is meant to be used.', 'ছোট হোক বা বড়, আপনাকে যা দেওয়া হয়েছে তা কাজে লাগানোর জন্যই।'),
    action: l('Use one of your skills for someone else today', 'আজ নিজের একটি দক্ষতা অন্য কারও কাজে লাগান') },
];

type Card = { id: string; religionCode: string | null; situation: string; text: ReturnType<typeof l>; reference: string };
const CARDS: Card[] = [
  // ---- General sayings: for everyone ---------------------------------------------------------------------------------
  { id: 'g-missed-1', religionCode: null, situation: 'MISSED', text: l('If you cannot do it once, try a hundred times.', 'একবার না পারিলে দেখ শতবার।'), reference: 'Kaliprasanna Ghosh, poem "Paribo Na"' },
  { id: 'g-missed-2', religionCode: null, situation: 'MISSED', text: l('A journey of a thousand miles begins with a single step.', 'হাজার মাইলের যাত্রাও শুরু হয় একটি পা ফেলে।'), reference: 'Laozi, Tao Te Ching, chapter 64' },
  { id: 'g-recovery-1', religionCode: null, situation: 'RECOVERY', text: l('Rest is part of work, joined to it as the eyelid is to the eye.', 'বিরাম কাজেরই অঙ্গ এক সাথে গাঁথা, নয়নের অংশ যেন নয়নের পাতা।'), reference: 'Rabindranath Tagore, Kanika' },
  { id: 'g-exam-1', religionCode: null, situation: 'EXAM', text: l('Hard work is the mother of good fortune.', 'পরিশ্রম সৌভাগ্যের প্রসূতি।'), reference: 'Bengali proverb' },
  { id: 'g-sick-1', religionCode: null, situation: 'SICK', text: l('Health is the root of all happiness. Rest today without guilt.', 'স্বাস্থ্যই সকল সুখের মূল। আজ নিশ্চিন্তে বিশ্রাম নিন।'), reference: 'Bengali proverb' },
  { id: 'g-pregnant-1', religionCode: null, situation: 'PREGNANT', text: l('Patience bears sweet fruit.', 'সবুরে মেওয়া ফলে।'), reference: 'Bengali proverb' },
  { id: 'g-any-1', religionCode: null, situation: 'ANY', text: l('Little grains of sand and little drops of water make the great lands and the deep sea.', 'ছোট ছোট বালুকণা, বিন্দু বিন্দু জল, গড়ে তোলে মহাদেশ, সাগর অতল।'), reference: 'Julia Carney, "Little Things" (Bengali rendering)' },
  { id: 'g-any-2', religionCode: null, situation: 'ANY', text: l('Drop by drop the pitcher fills.', 'বিন্দু বিন্দু জলেই কলসি ভরে।'), reference: 'Bengali proverb' },
  // ---- Faith sayings: hidden until a faith reviewer publishes ----------------------------------------------------------
  { id: 'i-missed-1', religionCode: 'ISLAM', situation: 'MISSED', text: l('Surely with hardship comes ease.', 'নিশ্চয়ই কষ্টের সাথেই স্বস্তি আছে।'), reference: 'Quran 94:6' },
  { id: 'i-sick-1', religionCode: 'ISLAM', situation: 'SICK', text: l('Allah does not burden a soul beyond what it can bear.', 'আল্লাহ কাউকে তার সাধ্যের বাইরে দায়িত্ব দেন না।'), reference: 'Quran 2:286' },
  { id: 'i-any-1', religionCode: 'ISLAM', situation: 'ANY', text: l('The deeds most loved by Allah are those done regularly, even if they are small.', 'আল্লাহর কাছে সবচেয়ে প্রিয় আমল তা-ই, যা নিয়মিত করা হয়, যদিও তা অল্প।'), reference: 'Sahih al-Bukhari 6464; Sahih Muslim 783' },
  { id: 'hi-exam-1', religionCode: 'HINDUISM', situation: 'EXAM', text: l('You have a right to the work alone, never to its fruits.', 'কর্মেই তোমার অধিকার, ফলে কখনো নয়।'), reference: 'Bhagavad Gita 2.47' },
  { id: 'hi-any-1', religionCode: 'HINDUISM', situation: 'ANY', text: l('Lift yourself by yourself; do not let yourself sink.', 'নিজেই নিজেকে উদ্ধার করো, নিজেকে অবসন্ন হতে দিয়ো না।'), reference: 'Bhagavad Gita 6.5' },
  { id: 'b-any-1', religionCode: 'BUDDHISM', situation: 'ANY', text: l('Drop by drop the water pot is filled; so the wise one, gathering little by little, fills himself with good.', 'বিন্দু বিন্দু জলে কলসি ভরে; জ্ঞানী মানুষও অল্প অল্প করে সঞ্চয় করে নিজেকে পুণ্যে পূর্ণ করেন।'), reference: 'Dhammapada 122' },
  { id: 'b-missed-1', religionCode: 'BUDDHISM', situation: 'MISSED', text: l('You yourselves must make the effort; the Buddhas only show the way.', 'চেষ্টা তোমাদের নিজেদেরই করতে হবে; বুদ্ধগণ কেবল পথ দেখান।'), reference: 'Dhammapada 276' },
  { id: 'c-recovery-1', religionCode: 'CHRISTIANITY', situation: 'RECOVERY', text: l('Come to me, all you who are weary and burdened, and I will give you rest.', 'তোমরা যারা ক্লান্ত ও ভারাক্রান্ত, আমার কাছে এসো; আমি তোমাদের বিশ্রাম দেব।'), reference: 'Matthew 11:28' },
  { id: 'c-any-1', religionCode: 'CHRISTIANITY', situation: 'ANY', text: l('Let us not become weary in doing good, for at the proper time we will reap a harvest if we do not give up.', 'এসো, ভালো কাজ করতে করতে আমরা ক্লান্ত না হই; হাল না ছাড়লে ঠিক সময়ে আমরা ফসল কাটব।'), reference: 'Galatians 6:9' },
];

/** Reading plans of other faiths: adds the new plan and fills the day-by-day list on rows that do not have one yet (create-only otherwise). */
import { NEW_PLANS, PLAN_LISTS } from '../reading-plans';
export async function seedReadingPlans(db: any) {
  for (const p of NEW_PLANS) await db.readingPlan.upsert({ where: { id: p.id }, create: p, update: {} });
  for (const [id, make] of Object.entries(PLAN_LISTS)) {
    const row = await db.readingPlan.findUnique({ where: { id } });
    if (row && !Array.isArray((row.units as any)?.list)) await db.readingPlan.update({ where: { id }, data: { units: { ...(row.units as object), list: make() } } });
  }
}

export async function seedStories(db: any) {
  const haveS = new Set((await db.faithStory.findMany({ select: { id: true } })).map((r: { id: string }) => r.id));
  let i = 0;
  for (const s of STORIES) {
    i++;
    if (haveS.has(s.id)) continue;
    await db.faithStory.create({ data: { ...s, action: s.action ?? undefined, minutes: minutesOf(s.body.en), sortOrder: i, status: s.religionCode === 'ALL' ? 'PUBLISHED' : 'REVIEW' } });
  }
  const haveC = new Set((await db.wisdomCard.findMany({ select: { id: true } })).map((r: { id: string }) => r.id));
  i = 0;
  for (const c of CARDS) {
    i++;
    if (haveC.has(c.id)) continue;
    await db.wisdomCard.create({ data: { ...c, sortOrder: i, status: c.religionCode ? 'REVIEW' : 'PUBLISHED' } });
  }
}
