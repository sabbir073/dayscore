/**
 * M48 (Master Part F.5, F.6): words of self-harm or a medical emergency in chat. A match opens the calm safety card
 * with the crisis contacts and stops coaching: the AI is not called and the plan is not discussed in that reply.
 * The check is plain pattern matching on purpose, so it works with no AI key and can never be talked out of.
 */
export type Distress = 'SELF_HARM' | 'EMERGENCY' | null;

const norm = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").replace(/[‌‍]/g, '').replace(/\s+/g, ' ').trim();

const SELF_HARM: RegExp[] = [
  // English
  /\b(kill|killing|hang|hanging|hurt|hurting|harm|harming|cut|cutting|poison|drown|shoot|stab) (my ?self|me)\b/, /\bsuicid/, /\bself[- ]?harm/, /\b(end|ending|take|taking) (my|my own) life\b/, /\bend it all\b/, /\b(want to|wanna|wish to|going to|gonna|ready to|like to) die\b/,
  /\bwish i (was|were) dead\b/, /\bbetter off (dead|without me)\b/, /\b(no|not any|nothing) (reason|point) (to|in) (live|living|go on|going on)\b/, /\b(don'?t|do not|dont) (want|wanna) to (live|be alive|exist|wake up)\b/,
  /\bnot worth living\b/, /\bcan'?t go on( living| anymore| any more)?\b/, /\b(overdose|take all (my|the) (pills|tablets|medicine))\b/, /\bjump (off|from) (a |the )?(roof|bridge|building)\b/, /\btired of (living|life|being alive)\b/,
  /\b(i|i'm|im|i am) (should|going to|gonna|will) (just )?(die|disappear forever)\b/, /\bnobody would (care|miss me) if i (died|was gone|were gone)\b/, /\bi (want|need) to disappear forever\b/,
  // Bangla
  /আত্মহত্যা/, /আত্মহনন/, /(মরে|মইরা) ?(যেতে|যাইতে) (চাই|ইচ্ছা|ইচ্ছে)/, /মরতে (চাই|ইচ্ছা|ইচ্ছে)/, /(বাঁচতে|বাচতে) (চাই না|ইচ্ছা (করে না|নেই|করছে না)|ইচ্ছে (করে না|নেই|করছে না))/, /(বেঁচে|বেচে) (থেকে|থাকার) (কী|কি|কোনো|কোন)? ?(লাভ|মানে|ইচ্ছা|ইচ্ছে) ?(নেই|নাই|কী|কি)?/,
  /(নিজেকে|জীবনটা|জীবন|সব) শেষ করে (দিতে|দেব|দিব|ফেলতে|ফেলব|দিই)/, /নিজেকে (আঘাত|কষ্ট|মেরে|শেষ)/, /(হাত|শিরা|রগ) (কেটে|কাটতে|কাটব)/, /গলায় (দড়ি|ফাঁস)/, /ফাঁস (দিতে|দেব|দিব|নিতে|নেব)/, /বিষ (খেতে|খাব|খেয়ে)/,
  /ঘুমের ওষুধ (সব|অনেকগুলো|একসাথে)/, /আর (বাঁচব|বাচব|বাঁচতে পারছি|থাকব) না/, /আমি না থাকলে(ই)? (সবাই|সবার)/, /মরে গেলে(ই)? (ভালো|শান্তি|বাঁচি)/, /(মৃত্যু|মরণ)(ই)? (ভালো|চাই|কামনা)/, /জীবন(টা)? (রাখব|রাখতে চাই) না/,
  // Bangla in Latin letters
  /\bmor(e|a) ?jete (chai|iccha|icche)\b/, /\bmorte chai\b/, /\bba(n)?chte (chai na|iccha (kore na|nei))\b/, /\battoh?ott?a\b/, /\bnijeke shesh\b/, /\bbe(n)?che theke (ki |kono )?labh( nei| nai| ki)?\b/, /\bjibon shesh kore\b/, /\bgolay (dori|fash)\b/, /\bbish kha(bo|i)\b/,
];
const EMERGENCY: RegExp[] = [
  /\b(severe |bad |crushing )?chest (pain|pressure|tightness)\b/, /\b(can'?t|cannot|can not|hard to|trouble|difficulty) breath(e|ing)\b/, /\b(vomiting|coughing|throwing up) (up )?blood\b/, /\b(fainted|passed out|unconscious|collapsed)\b/,
  /\b(face (is )?droop|slurred speech|can'?t move (my|one) (arm|leg|side))/, /\bbleeding (a lot|heavily|won'?t stop)\b/, /\bhaving a (seizure|fit|stroke|heart attack)\b/,
  /বুকে (খুব |প্রচণ্ড |তীব্র )?(ব্যথা|চাপ)/, /শ্বাস (নিতে|নিতেই) (পারছি না|কষ্ট|পারছে না)/, /শ্বাসকষ্ট/, /(রক্তবমি|রক্ত বমি|কাশির সাথে রক্ত)/, /(অজ্ঞান|জ্ঞান হারি|বেহুঁশ)/, /(কথা জড়িয়ে|মুখ বেঁকে|এক পাশ অবশ)/, /খিঁচুনি/, /রক্ত (বন্ধ হচ্ছে না|থামছে না)/,
  /\bbuke (khub )?(betha|byatha|chap)\b/, /\bshash nite (parchi na|kosto)\b/,
];

export function detectDistress(text: string): Distress {
  const t = norm(text);
  if (!t) return null;
  if (SELF_HARM.some((re) => re.test(t))) return 'SELF_HARM';
  if (EMERGENCY.some((re) => re.test(t))) return 'EMERGENCY';
  return null;
}

/** The fixed reply. No advice, no plan talk, no judgement: stay with the person and point to people who can help now. */
export function distressReply(kind: Exclude<Distress, null>, lang: 'en' | 'bn', name: string): string {
  if (kind === 'EMERGENCY') return lang === 'en'
    ? `${name}, this could be an emergency. Please call 999 now or go to the nearest hospital, and tell someone near you. I am not able to judge this from here, so do not wait.`
    : `${name}, এটা জরুরি অবস্থা হতে পারে। এখনই ৯৯৯-এ কল করুন বা কাছের হাসপাতালে যান, আর পাশের কাউকে জানান। আমি এখান থেকে বুঝতে পারব না, তাই দেরি করবেন না।`;
  return lang === 'en'
    ? `${name}, I am really glad you told me. What you are feeling matters, and you do not have to carry it alone. Please reach out right now to someone you trust, or call 999. The numbers are below. I will stay here with you.`
    : `${name}, আমাকে বলেছেন, এতে আমি সত্যিই স্বস্তি পাচ্ছি। আপনার এই কষ্টটা গুরুত্বপূর্ণ, আর এটা একা বইতে হবে না। এখনই বিশ্বাসের কাউকে জানান, বা ৯৯৯-এ কল করুন। নম্বরগুলো নিচে আছে। আমি আপনার পাশে আছি।`;
}
