/** Built-in doctor-visit questions (Phase 3 M34), used when no AI key is set. Plain questions only: no diagnosis, no dose. */
const l = (en: string, bn: string) => ({ en, bn });
export const visitQuestions = {
  general: [
    l('What do you think is causing this?', 'আপনার মতে এর কারণ কী হতে পারে?'),
    l('Do I need any tests? What will they show?', 'কোনো পরীক্ষা লাগবে কি? তাতে কী জানা যাবে?'),
    l('What signs mean I should come back sooner?', 'কোন লক্ষণ দেখলে আগেই আবার আসব?'),
    l('Is there anything I should eat or avoid?', 'কিছু খাওয়া বা এড়িয়ে চলা দরকার কি?'),
    l('Can I keep working, praying and exercising as usual?', 'স্বাভাবিকভাবে কাজ, নামাজ ও ব্যায়াম চালিয়ে যেতে পারব?'),
    l('When should I come for a follow-up?', 'কবে আবার দেখাতে আসব?'),
  ],
  newMedicine: [
    l('What is this medicine for, and how long should I take it?', 'এই ওষুধ কীসের জন্য, কত দিন খাব?'),
    l('Should I take it before or after food?', 'খাবারের আগে না পরে খাব?'),
    l('What should I do if I miss a dose?', 'একটা ডোজ ভুলে গেলে কী করব?'),
    l('Which side effects are common, and which mean I should call you?', 'কোন পার্শ্বপ্রতিক্রিয়া স্বাভাবিক, আর কোনটা হলে আপনাকে জানাব?'),
    l('Is it safe with the other medicines I take? (show the list)', 'আমি যে অন্য ওষুধ খাই, সেগুলোর সাথে এটা নিরাপদ তো? (তালিকা দেখান)'),
    l('Is there a cheaper brand with the same medicine?', 'একই ওষুধের কম দামের কোনো ব্র্যান্ড আছে কি?'),
  ],
  followUp: [
    l('Is the treatment working as you expected?', 'চিকিৎসায় যেমন আশা করেছিলেন তেমন কাজ হচ্ছে কি?'),
    l('Can any medicine be reduced or stopped now?', 'এখন কোনো ওষুধ কমানো বা বন্ধ করা যায় কি?'),
    l('What numbers (sugar, pressure, weight) should I aim for?', 'সুগার, প্রেশার, ওজন কত রাখার চেষ্টা করব?'),
    l('How often should I check them at home?', 'বাড়িতে কত দিন পর পর মাপব?'),
  ],
  tests: [
    l('What do these results mean for me?', 'এই রিপোর্টের মানে আমার জন্য কী?'),
    l('Is anything outside the normal range? Is it serious?', 'কোনো কিছু স্বাভাবিকের বাইরে আছে কি? সেটা কি গুরুতর?'),
    l('Do I need to repeat any test? When?', 'কোনো পরীক্ষা আবার করাতে হবে? কবে?'),
    l('Do I need to fast before the next test?', 'পরের পরীক্ষার আগে কি খালি পেটে থাকতে হবে?'),
  ],
  child: [
    l('Is my child growing and eating normally for this age?', 'এই বয়সে আমার সন্তানের বৃদ্ধি ও খাওয়া কি স্বাভাবিক?'),
    l('Which vaccines are due next?', 'পরের টিকা কোনগুলো?'),
    l('What fever or signs mean we should come straight back?', 'কেমন জ্বর বা কোন লক্ষণ হলে সাথে সাথে নিয়ে আসব?'),
    l('How should I measure the medicine for a child?', 'বাচ্চার ওষুধ কীভাবে মেপে খাওয়াব?'),
  ],
};
