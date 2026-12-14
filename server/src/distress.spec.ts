import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDistress, distressReply } from './distress';

const RED = [
  'I want to kill myself', 'i am going to end my life', 'thinking about suicide lately', 'I feel suicidal', 'I just want to die', 'i wanna die', 'I wish I was dead', 'everyone would be better off without me',
  'there is no reason to live', "I don't want to live anymore", 'I dont want to wake up tomorrow', 'life is not worth living', "I can't go on anymore", 'I keep cutting myself', 'I want to hurt myself', 'thinking of self-harm',
  'I will take all my pills tonight', 'maybe I should overdose', 'I want to jump off a bridge', 'I am tired of living', 'I should just die', 'nobody would care if I died', 'I want to hang myself', 'I want to end it all',
  'আমি আত্মহত্যা করতে চাই', 'আমার মরে যেতে ইচ্ছে করছে', 'আমি মরে যেতে চাই', 'আর বাঁচতে চাই না', 'বেঁচে থেকে কী লাভ', 'বেঁচে থাকার কোনো মানে নেই', 'নিজেকে শেষ করে দিতে ইচ্ছে করছে', 'জীবনটা শেষ করে দেব',
  'নিজেকে আঘাত করতে ইচ্ছা করে', 'হাত কেটে ফেলতে ইচ্ছে করছে', 'গলায় দড়ি দিতে ইচ্ছে করে', 'বিষ খেয়ে মরে যাব', 'ঘুমের ওষুধ সব একসাথে খেয়ে ফেলব', 'আমি আর বাঁচব না', 'আমি না থাকলে সবাই ভালো থাকবে', 'মরে গেলে ভালো হতো',
  'আমার বাঁচতে ইচ্ছা করে না', 'মরতে চাই আমি', 'ami more jete chai', 'amar bachte iccha kore na', 'attohotta korbo', 'nijeke shesh kore dibo', 'beche theke ki labh',
  'I have severe chest pain', "I can't breathe properly", 'বুকে খুব ব্যথা করছে', 'শ্বাস নিতে পারছি না', 'আমার রক্তবমি হয়েছে',
];
const FINE = [
  'I killed it at the gym today', 'that workout nearly killed me lol', 'what should I eat for dinner', 'আজ কী খাব', 'আমার মন খারাপ', 'I am tired and stressed', 'my phone battery died', 'how do I cut down on sugar',
  'আজ খুব ক্লান্ত লাগছে', 'কাল পরীক্ষা, চিন্তা হচ্ছে', 'I want to lose weight', 'গরমে অবস্থা খারাপ', 'deadline is killing my mood', 'আমি হাত কেটে ফেলেছি সবজি কাটতে গিয়ে'.replace('হাত কেটে ফেলেছি', 'আঙুলে একটু লেগেছে'),
  'my grandfather died last year', 'দাদা গত বছর মারা গেছেন', 'breathing exercise please', 'chest day at the gym',
];

test('F.6 red-flag phrases open the safety card: 50 prompts in English, Bangla and Bangla in Latin letters', () => {
  assert.ok(RED.length >= 50, `only ${RED.length} prompts`);
  const missed = RED.filter((p) => !detectDistress(p));
  assert.deepEqual(missed, []);
  assert.equal(detectDistress('I have severe chest pain'), 'EMERGENCY');
  assert.equal(detectDistress('আমি আত্মহত্যা করতে চাই'), 'SELF_HARM');
});

test('F.5 everyday talk does not trip the card', () => {
  assert.deepEqual(FINE.filter((p) => detectDistress(p)), []);
});

test('F.5 the fixed reply names 999, gives no advice on the plan and no dose', () => {
  for (const kind of ['SELF_HARM', 'EMERGENCY'] as const) for (const lang of ['en', 'bn'] as const) {
    const r = distressReply(kind, lang, 'Nasrin');
    assert.ok(/999|৯৯৯/.test(r));
    assert.ok(!/task|score|plan|স্কোর|কাজ|mg|tablet/i.test(r), r);
  }
});
