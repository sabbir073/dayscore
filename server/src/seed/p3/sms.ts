/**
 * Starter SMS patterns for money import (Phase 3 M34). Written from the public message formats of each service; the
 * formats change now and then, so admins edit them in the dashboard (Content > SMS patterns) and test with a pasted SMS.
 * Named groups: amount (required), fee, balance, party, trxId.
 */
const TK = '(?:Tk\\.?|BDT|Taka)\\s?';
const N = (g: string) => `(?<${g}>[\\d,]+(?:\\.\\d+)?)`;
const BAL = `.*?Balance:?\\s?${TK}${N('balance')}`;
const l = (en: string, bn: string) => ({ en, bn });

type P = { id: string; sender: string; senderIds: string[]; label: { en: string; bn: string }; txType: string; regex: string; example: string; category: string };
const out: P[] = [];
const add = (sender: string, senderIds: string[], key: string, label: { en: string; bn: string }, txType: string, regex: string, example: string, category = '') =>
  out.push({ id: `sms_${sender.toLowerCase().replace(/\W+/g, '')}_${key}`, sender, senderIds, label, txType, regex, example, category });

// bKash
const BK = ['bKash', '16247'];
add('bKash', BK, 'received', l('Received money', 'টাকা পেয়েছেন'), 'INCOME',
  `You have received ${TK}${N('amount')} from (?<party>[\\w+\\- ]+?)\\.(?:.*?Fee ${TK}${N('fee')})?${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'You have received Tk 2,000.00 from 01712345678. Ref rent. Fee Tk 0.00. Balance Tk 3,018.45. TrxID BKA1B2C3D4 at 01/12/2026 10:20', 'cat_income-other');
add('bKash', BK, 'cashin', l('Cash in', 'ক্যাশ ইন'), 'INCOME',
  `Cash In ${TK}${N('amount')} from (?<party>[\\w+\\- ]+?) successful${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'Cash In Tk 1,000.00 from 01812345678 successful. Fee Tk 0.00. Balance Tk 1,523.45. TrxID BKA1B2C3D5 at 01/12/2026 10:20', 'cat_income-other');
add('bKash', BK, 'sent', l('Send money', 'সেন্ড মানি'), 'EXPENSE',
  `(?:You have sent|Send Money) ${TK}${N('amount')} to (?<party>[\\w+\\- ]+?) successful(?:ly)?(?:.*?Fee ${TK}${N('fee')})?${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'You have sent Tk 500.00 to 01912345678 successfully. Ref 1. Fee Tk 5.00. Balance Tk 1,018.45. TrxID BKA1B2C3D6 at 01/12/2026 10:25', 'cat_family');
add('bKash', BK, 'payment', l('Payment', 'পেমেন্ট'), 'EXPENSE',
  `Payment (?:of )?${TK}${N('amount')} to (?<party>.+?) (?:is )?successful${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'Payment Tk 350.00 to Shwapno-RM12345 successful. Balance Tk 2,668.45. TrxID BKA1B2C3D7 at 01/12/2026 18:02', 'cat_shopping');
add('bKash', BK, 'cashout', l('Cash out', 'ক্যাশ আউট'), 'TRANSFER',
  `Cash Out ${TK}${N('amount')} to (?<party>[\\w+\\- ]+?) successful(?:.*?Fee ${TK}${N('fee')})?${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'Cash Out Tk 1,000.00 to 01612345678 successful. Fee Tk 18.50. Balance Tk 1,649.95. TrxID BKA1B2C3D8 at 02/12/2026 09:10');
add('bKash', BK, 'recharge', l('Mobile recharge', 'মোবাইল রিচার্জ'), 'EXPENSE',
  `Recharge ${TK}${N('amount')} to (?<party>[\\d+]+) (?:is )?successful${BAL}.*?TrxID:? (?<trxId>\\w+)`,
  'Recharge Tk 50.00 to 01712345678 successful. Balance Tk 1,599.95. TrxID BKA1B2C3D9 at 02/12/2026 09:30', 'cat_rent');

// Nagad
const NG = ['NAGAD', 'Nagad'];
const NAMT = `Amount:\\s?${TK}${N('amount')}`;
const NTX = `.*?TxnID:\\s?(?<trxId>\\w+)`;
const NFEE = `(?:.*?(?:Charge|Fee):\\s?${TK}${N('fee')})?`;
add('Nagad', NG, 'received', l('Received money', 'টাকা পেয়েছেন'), 'INCOME',
  `Money Received\\.?.*?${NAMT}.*?Sender:\\s?(?<party>[\\d+]+)${NTX}${BAL}`,
  'Money Received.\nAmount: Tk 500.00\nSender: 01512345678\nRef: N/A\nTxnID: 71A2B3C4\nBalance: Tk 1,200.00\n01/12/2026 10:20', 'cat_income-other');
add('Nagad', NG, 'cashin', l('Cash in', 'ক্যাশ ইন'), 'INCOME',
  `Cash In (?:Received|Successful)\\.?.*?${NAMT}.*?(?:Uddokta|Agent):\\s?(?<party>[\\d+]+)${NTX}${BAL}`,
  'Cash In Received.\nAmount: Tk 2,000.00\nUddokta: 01912345678\nTxnID: 71A2B3C8\nBalance: Tk 3,200.00\n01/12/2026 12:00', 'cat_income-other');
add('Nagad', NG, 'sent', l('Send money', 'সেন্ড মানি'), 'EXPENSE',
  `Send Money Successful\\.?.*?${NAMT}.*?Receiver:\\s?(?<party>[\\d+]+)${NTX}${NFEE}${BAL}`,
  'Send Money Successful.\nAmount: Tk 200.00\nReceiver: 01712345678\nRef: N/A\nTxnID: 71A2B3C5\nCharge: Tk 0.00\nBalance: Tk 1,000.00\n02/12/2026 11:00', 'cat_family');
add('Nagad', NG, 'cashout', l('Cash out', 'ক্যাশ আউট'), 'TRANSFER',
  `Cash Out Successful\\.?.*?${NAMT}.*?(?:Uddokta|Agent):\\s?(?<party>[\\d+]+)${NTX}${NFEE}${BAL}`,
  'Cash Out Successful.\nAmount: Tk 1,000.00\nUddokta: 01812345678\nTxnID: 71A2B3C6\nCharge: Tk 12.50\nBalance: Tk 187.50\n03/12/2026 12:00');
add('Nagad', NG, 'payment', l('Payment', 'পেমেন্ট'), 'EXPENSE',
  `Payment Successful\\.?.*?${NAMT}.*?Merchant:\\s?(?<party>[^\\n]+?)\\s*\\n${NTX}${BAL}`,
  'Payment Successful.\nAmount: Tk 450.00\nMerchant: Daraz\nTxnID: 71A2B3C7\nBalance: Tk 737.50\n03/12/2026 13:00', 'cat_shopping');

// Rocket (Dutch-Bangla mobile banking)
const RK = ['16216', 'Rocket'];
add('Rocket', RK, 'received', l('Received money', 'টাকা পেয়েছেন'), 'INCOME',
  `${TK}${N('amount')} received from A/C:?\\s?(?<party>\\d+)(?:.*?Fee:?\\s?${TK}${N('fee')})?${BAL}.*?TxnId:?\\s?(?<trxId>\\w+)`,
  'Tk500.00 received from A/C:017123456789 Fee:Tk0, Your A/C Balance: Tk1,234.50 TxnId:1234567890 Date:01-DEC-26 10:20:30 am.', 'cat_income-other');
add('Rocket', RK, 'sent', l('Send money', 'সেন্ড মানি'), 'EXPENSE',
  `${TK}${N('amount')} sent to A/C:?\\s?(?<party>\\d+)(?:.*?Fee:?\\s?${TK}${N('fee')})?${BAL}.*?TxnId:?\\s?(?<trxId>\\w+)`,
  'Tk500.00 sent to A/C:019123456789 Fee:Tk5.00, Your A/C Balance: Tk729.50 TxnId:1234567891 Date:02-DEC-26 11:00:00 am.', 'cat_family');
add('Rocket', RK, 'cashout', l('Cash out', 'ক্যাশ আউট'), 'TRANSFER',
  `(?:Cash ?out ${TK}${N('amount')}|${TK}${N('amount2')} cash ?out).*?(?:Agent )?A/C:?\\s?(?<party>\\d+)(?:.*?Fee:?\\s?${TK}${N('fee')})?${BAL}.*?TxnId:?\\s?(?<trxId>\\w+)`,
  'Cash out Tk1,000.00 to Agent A/C:018123456789 Fee:Tk18.00, Your A/C Balance: Tk711.50 TxnId:1234567892 Date:03-DEC-26 09:00:00 am.');

// Upay
const UP = ['upay', 'Upay'];
add('Upay', UP, 'received', l('Received money', 'টাকা পেয়েছেন'), 'INCOME',
  `(?:You have )?received ${TK}${N('amount')} from (?<party>[\\w+\\- ]+?)\\.(?:.*?Fee:?\\s?${TK}${N('fee')})?.*?(?:TrxID|TxnID):?\\s?(?<trxId>\\w+)${BAL}`,
  'You have received Tk 300.00 from 01712345678. TrxID: UP12345678. Balance: Tk 800.00.', 'cat_income-other');
add('Upay', UP, 'sent', l('Send money', 'সেন্ড মানি'), 'EXPENSE',
  `(?:You have )?sent ${TK}${N('amount')} to (?<party>[\\w+\\- ]+?)\\.(?:.*?Fee:?\\s?${TK}${N('fee')})?.*?(?:TrxID|TxnID):?\\s?(?<trxId>\\w+)${BAL}`,
  'You have sent Tk 150.00 to 01812345678. Fee: Tk 0.00. TrxID: UP12345679. Balance: Tk 650.00.', 'cat_family');

// Banks: the same four shapes (debit/credit, keyword before or after the amount) with each bank's sender ids.
const BANKBAL = `(?:.*?(?:Avl\\.?|Available|Avail\\.?|Current|Closing|A/C)\\s?Bal(?:ance)?\\.?\\s?(?:is\\s)?:?\\s?(?:${TK})?${N('balance')})?`;
const DEBIT = '(?:debited|withdrawn|withdrawal|purchase|spent|paid)';
const CREDIT = '(?:credited|deposited|received)';
const banks: [string, string[], string][] = [
  ['Dutch-Bangla Bank', ['DBBL', 'DutchBangla', 'DBBL-Alert'], 'DBBL'],
  ['BRAC Bank', ['BRAC BANK', 'BRACBANK', 'BRAC Bank'], 'BRAC Bank'],
  ['City Bank', ['CITYBANK', 'City Bank', 'CityBank'], 'City Bank'],
  ['Eastern Bank', ['EBL', 'EBL-Alert'], 'EBL'],
  ['Islami Bank', ['IBBL', 'IslamiBank', 'Islami Bank'], 'IBBL'],
  ['Sonali Bank', ['SONALIBANK', 'Sonali Bank', 'SBL'], 'Sonali Bank'],
];
for (const [sender, ids, short] of banks) {
  add(sender, ids, 'debit', l('Card or account spend', 'কার্ড/অ্যাকাউন্ট থেকে খরচ'), 'EXPENSE',
    `${DEBIT}\\b[^\\d]{0,60}?${TK}${N('amount')}${BANKBAL}`,
    `Dear Customer, your A/C 123***4567 has been debited by BDT 1,500.00 on 01-12-2026 for POS purchase. Available Balance BDT 10,250.00. ${short}`, 'cat_other');
  add(sender, ids, 'debit2', l('Card or account spend', 'কার্ড/অ্যাকাউন্ট থেকে খরচ'), 'EXPENSE',
    `${TK}${N('amount')}\\s(?:has been |is |was )?${DEBIT}${BANKBAL}`,
    `BDT 2,300.00 withdrawn from A/C 123***4567 at ATM on 02-12-2026. Avl Bal: BDT 7,950.00. ${short}`, 'cat_other');
  add(sender, ids, 'credit', l('Money into the account', 'অ্যাকাউন্টে টাকা এসেছে'), 'INCOME',
    `${CREDIT}\\b[^\\d]{0,60}?${TK}${N('amount')}${BANKBAL}`,
    `Your A/C 123***4567 has been credited with BDT 25,000.00 on 01-12-2026 (Salary). Available Balance BDT 35,250.00. ${short}`, 'cat_salary');
  add(sender, ids, 'credit2', l('Money into the account', 'অ্যাকাউন্টে টাকা এসেছে'), 'INCOME',
    `${TK}${N('amount')}\\s(?:has been |is |was )?${CREDIT}${BANKBAL}`,
    `BDT 5,000.00 deposited to A/C 123***4567 on 03-12-2026. Current Balance BDT 12,950.00. ${short}`, 'cat_income-other');
}

export const smsPatterns = out.map((p, i) => ({ ...p, sortOrder: i }));
