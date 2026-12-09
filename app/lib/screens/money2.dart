import 'dart:convert';

import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import '../ui/more.dart';

// ---- Money v2: accounts, transfers, debts, occasions, recurring, zakat, export (Phase 2 Part 15) -------------------

void reloadMoney2(WidgetRef ref) => ref.reload(['/finance/accounts', '/finance/debts', '/finance/occasions', '/r/recurring', '/finance/summary', '/r/transactions', '/home']);

String accountKind(String? k) => switch (k) { 'CASH' => t('Cash', 'নগদ'), 'MOBILE' => t('Mobile wallet', 'মোবাইল ওয়ালেট'), 'BANK' => t('Bank', 'ব্যাংক'), 'CARD' => t('Card', 'কার্ড'), _ => t('Other', 'অন্যান্য') };
IconData accountIcon(String? k) => switch (k) { 'CASH' => LucideIcons.banknote, 'MOBILE' => LucideIcons.smartphone, 'BANK' => LucideIcons.landmark, 'CARD' => LucideIcons.creditCard, _ => LucideIcons.wallet };

class MoneyMoreGrid extends StatelessWidget {
  const MoneyMoreGrid({super.key});
  @override
  Widget build(BuildContext context) => LinkGrid([
        (LucideIcons.wallet, t('Accounts', 'অ্যাকাউন্ট'), '/finance/accounts'),
        (LucideIcons.messageSquareText, t('Add from SMS', 'SMS থেকে হিসাব'), '/finance/import'),
        (LucideIcons.handCoins, t('Lent and borrowed', 'ধার দেওয়া-নেওয়া'), '/finance/debts'),
        (LucideIcons.gift, t('Occasions', 'উপলক্ষ'), '/finance/occasions'),
        (LucideIcons.repeat, t('Repeating', 'নিয়মিত'), '/finance/recurring'),
        (LucideIcons.calculator, t('Zakat', 'যাকাত'), '/finance/zakat'),
        (LucideIcons.shoppingBasket, t('Monthly bazar', 'মাসের বাজার'), '/bazar'),
        (LucideIcons.house, t('Family money', 'পরিবারের হিসাব'), '/family'),
      ]);
}

class AccountsScreen extends ConsumerWidget {
  const AccountsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/finance/accounts', (a) {
        final list = a['accounts'] as List;
        return Screen(back: true, title: t('Accounts', 'অ্যাকাউন্ট'), sub: t('Cash, bKash/Nagad and bank in one place.', 'নগদ, বিকাশ/নগদ ও ব্যাংক এক জায়গায়।'), actionIcon: LucideIcons.download, onAction: () => exportCsv(context, ref), children: [
          Box(color: context.ds.primary, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TOTAL BALANCE', 'মোট ব্যালেন্স'), (ty) => ty.caption, color: Colors.white70), gap4, Tx(taka(a['total']), (ty) => ty.display, color: Colors.white),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, x) in list.indexed) RowTile(x['name'], icon: accountIcon(x['kind']), toneIndex: i, sub: accountKind(x['kind']), trailText: taka(x['balance']),
                onTap: () async {
                  if (await confirm(context, t('Archive ${x['name']}?', '${x['name']} আর্কাইভ করবেন?'), t('Old entries stay; the account is hidden.', 'পুরনো হিসাব থাকবে; অ্যাকাউন্টটি লুকানো হবে।'), t('Archive', 'আর্কাইভ'))) { await ref.api.post('/finance/accounts/${x['id']}/archive'); reloadMoney2(ref); }
                }),
          ])),
          Btn(t('Move money between accounts', 'অ্যাকাউন্টের মধ্যে টাকা সরান'), kind: BtnKind.secondary, icon: LucideIcons.arrowLeftRight, onTap: list.length < 2 ? null : () => _transfer(context, ref, list)),
        ], bottom: [Btn(t('Add account', 'অ্যাকাউন্ট যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          var kind = 'MOBILE';
          final name = TextEditingController(), open = TextEditingController();
          final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Tx(t('New account', 'নতুন অ্যাকাউন্ট'), (ty) => ty.titleM), gap12,
                Chips([for (final k in ['CASH', 'MOBILE', 'BANK', 'CARD']) accountKind(k)], isOn: (i) => kind == ['CASH', 'MOBILE', 'BANK', 'CARD'][i], onTap: (i) => set(() => kind = ['CASH', 'MOBILE', 'BANK', 'CARD'][i])), gap12,
                Field(t('Name', 'নাম'), name, hint: 'bKash'), gap8,
                Field(t('Balance now (৳)', 'এখনকার ব্যালেন্স (৳)'), open, kb: TextInputType.number), gap16,
                Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
              ]))));
          if (ok != true || name.text.trim().isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/finance/accounts', {'name': name.text.trim(), 'kind': kind, 'opening': num.tryParse(open.text) ?? 0}))) reloadMoney2(ref);
        })]);
      });

  Future<void> _transfer(BuildContext context, WidgetRef ref, List list) async {
    var from = list[0]['id'] as String, to = list[1]['id'] as String;
    final amt = TextEditingController(), fee = TextEditingController();
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Transfer', 'ট্রান্সফার'), (ty) => ty.titleM), gap12,
          Tx(t('From', 'থেকে'), (ty) => ty.label), gap8,
          Chips([for (final x in list) x['name'] as String], isOn: (i) => list[i]['id'] == from, onTap: (i) => set(() => from = list[i]['id'])), gap12,
          Tx(t('To', 'তে'), (ty) => ty.label), gap8,
          Chips([for (final x in list) x['name'] as String], isOn: (i) => list[i]['id'] == to, onTap: (i) => set(() => to = list[i]['id'])), gap12,
          Row(children: [Expanded(child: Field(t('Amount (৳)', 'পরিমাণ (৳)'), amt, kb: TextInputType.number, autofocus: true)), gap8, Expanded(child: Field(t('Fee (cash-out)', 'চার্জ (ক্যাশ-আউট)'), fee, kb: TextInputType.number))]), gap16,
          Btn(t('Move money', 'টাকা সরান'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (ok != true || !context.mounted) return;
    if (from == to) return toast(context, t('Pick two different accounts', 'দুটি ভিন্ন অ্যাকাউন্ট বাছুন'));
    if (await attempt(context, () => ref.api.post('/finance/transfer', {'from': from, 'to': to, 'amount': num.tryParse(amt.text) ?? 0, 'fee': num.tryParse(fee.text) ?? 0}))) reloadMoney2(ref);
  }
}

Future<void> exportCsv(BuildContext context, WidgetRef ref) async {
  try {
    final csv = await ref.api.get('/finance/export.csv');
    final bytes = utf8.encode(csv is String ? csv : '$csv');
    await SharePlus.instance.share(ShareParams(files: [XFile.fromData(bytes, mimeType: 'text/csv', name: 'dayscore-money.csv')], fileNameOverrides: ['dayscore-money.csv']));
  } catch (e) {
    if (context.mounted) toast(context, e.toString());
  }
}

class DebtsScreen extends ConsumerWidget {
  const DebtsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/finance/debts', (d) {
        final list = d['debts'] as List;
        return Screen(back: true, title: t('Lent and borrowed', 'ধার দেওয়া-নেওয়া'), children: [
          Stats([(taka(d['owedToMe']), t('People owe me', 'আমি পাব')), (taka(d['iOwe']), t('I owe', 'আমি দেব'))], colored: true),
          for (final (i, x) in list.indexed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            RowTile(x['person'], lead: Avatar(x['person']), sub: [x['direction'] == 'LENT' ? t('You lent', 'আপনি দিয়েছেন') : t('You borrowed', 'আপনি নিয়েছেন'), if ((x['note'] ?? '').isNotEmpty) x['note'], if (x['dueInDays'] != null) (num0(x['dueInDays']) < 0 ? t('overdue', 'সময় পেরিয়েছে') : t('due in ${x['dueInDays']} d', '${n(x['dueInDays'])} দিনে ফেরত'))].join(' · '),
                trailText: taka(x['left']), trailColor: x['direction'] == 'LENT' ? Ds.success : Ds.danger, toneIndex: i),
            Bar(num0(x['amount']) == 0 ? 0 : (num0(x['paid']) / num0(x['amount'])).clamp(0, 1).toDouble()), gap8,
            if (x['closed'] != true) Btn(x['direction'] == 'LENT' ? t('Got some back', 'কিছু ফেরত পেলাম') : t('Paid some back', 'কিছু ফেরত দিলাম'), kind: BtnKind.soft, onTap: () async {
              final v = await askText(context, t('How much? (৳)', 'কত? (৳)'), initial: '${x['left']}'.replaceAll('.00', ''), kb: TextInputType.number);
              if (num.tryParse(v ?? '') == null || !context.mounted) return;
              if (await attempt(context, () => ref.api.post('/finance/debts/${x['id']}/pay', {'amount': num.parse(v!)}))) reloadMoney2(ref);
            }) else Tag(t('Settled', 'মিটে গেছে'), i: 2),
          ])),
          if (list.isEmpty) Empty(t('Nothing owed', 'কোনো ধার নেই'), t('Keep track of money you lend or borrow, kindly.', 'যে টাকা ধার দেন বা নেন, তার হিসাব রাখুন।'), icon: LucideIcons.handCoins),
        ], bottom: [Btn(t('Add', 'যোগ করুন'), icon: LucideIcons.plus, onTap: () async {
          var dir = 'LENT';
          final who = TextEditingController(), amt = TextEditingController(), due = TextEditingController(), note = TextEditingController();
          final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Chips([t('I lent', 'আমি দিলাম'), t('I borrowed', 'আমি নিলাম')], isOn: (i) => dir == (i == 0 ? 'LENT' : 'BORROWED'), onTap: (i) => set(() => dir = i == 0 ? 'LENT' : 'BORROWED')), gap12,
                Field(t('Who?', 'কে?'), who, autofocus: true), gap8,
                Field(t('Amount (৳)', 'পরিমাণ (৳)'), amt, kb: TextInputType.number), gap8,
                Field(t('Return by (YYYY-MM-DD, optional)', 'ফেরতের তারিখ (ঐচ্ছিক)'), due), gap8,
                Field(t('Note', 'নোট'), note), gap16,
                Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
              ]))));
          if (ok != true || who.text.trim().isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/finance/debts', {'direction': dir, 'person': who.text.trim(), 'amount': num.tryParse(amt.text) ?? 0, if (due.text.trim().isNotEmpty) 'dueDate': due.text.trim(), 'note': note.text.trim()}))) reloadMoney2(ref);
        })]);
      });
}

class OccasionsScreen extends ConsumerWidget {
  const OccasionsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/finance/occasions', (rows) {
        final list = rows as List;
        final presets = (ref.watch(configProvider).value?['occasionPresets'] as List?) ?? const [];
        return Screen(back: true, title: t('Occasion budgets', 'উপলক্ষের বাজেট'), sub: t('Eid, weddings, admissions: a separate pot for each.', 'ঈদ, বিয়ে, ভর্তি: প্রতিটির আলাদা বাজেট।'), children: [
          for (final (i, x) in list.indexed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            RowTile(x['title'], icon: LucideIcons.gift, toneIndex: i, sub: '${shortDate(parseDay(x['startDate'])!)} – ${shortDate(parseDay(x['endDate'])!)}', trailText: '${taka(x['spent'])} / ${taka(x['amount'])}'),
            Bar((num0(x['percent']) / 100).clamp(0, 1).toDouble(), color: num0(x['percent']) > 100 ? Ds.danger : null),
          ])),
          if (list.isEmpty) Empty(t('No occasion budgets', 'কোনো উপলক্ষের বাজেট নেই'), t('Pick an occasion below to start one.', 'নিচ থেকে একটি উপলক্ষ বাছুন।'), icon: LucideIcons.gift),
          Sec(t('Start one', 'শুরু করুন')),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in presets) Pill(lx(p['title']), icon: LucideIcons.plus, onTap: () async {
              final v = await askText(context, t('Budget for ${lx(p['title'])} (৳)', '${lx(p['title'])}-এর বাজেট (৳)'), kb: TextInputType.number);
              if (num.tryParse(v ?? '') == null || !context.mounted) return;
              if (await attempt(context, () => ref.api.post('/finance/occasions', {'occasion': p['code'], 'title': lx(p['title']), 'amount': num.parse(v!), 'days': p['days']}))) reloadMoney2(ref);
            }),
          ]),
          Tx(t('Spending marked with an occasion counts here.', 'উপলক্ষ দিয়ে চিহ্নিত খরচ এখানে গোনা হয়।'), (ty) => ty.caption, color: context.ds.text2),
        ]);
      });
}

class RecurringScreen extends ConsumerWidget {
  const RecurringScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/recurring', (rows) {
        final list = rows as List;
        final today = ymd(DateTime.now());
        return Screen(back: true, title: t('Repeating money', 'নিয়মিত লেনদেন'), sub: t('Rent, salary, school fees: we remind you on the day.', 'ভাড়া, বেতন, স্কুলের বেতন: দিনমতো মনে করাব।'), children: [
          for (final (i, x) in list.indexed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            RowTile(x['title'], icon: x['type'] == 'INCOME' ? LucideIcons.arrowDownLeft : LucideIcons.arrowUpRight, toneIndex: i,
                sub: '${x['freq'] == 'WEEKLY' ? t('Weekly', 'সাপ্তাহিক') : x['freq'] == 'YEARLY' ? t('Yearly', 'বার্ষিক') : t('Monthly', 'মাসিক')} · ${t('next', 'পরের')} ${shortDate(parseDay(x['nextDate'])!)}${x['autoPost'] == true ? ' · ${t('auto', 'স্বয়ংক্রিয়')}' : ''}',
                trailText: taka(x['amount']), trailColor: x['type'] == 'INCOME' ? Ds.success : null),
            if ('${x['nextDate']}'.substring(0, 10).compareTo(today) <= 0 && x['autoPost'] != true) Btn(t('Paid. Record it', 'পরিশোধ হয়েছে, লিখুন'), kind: BtnKind.secondary, onTap: () async {
              if (await attempt(context, () => ref.api.post('/finance/recurring/${x['id']}/confirm'))) reloadMoney2(ref);
            }),
            Align(alignment: Alignment.centerRight, child: Btn(t('Remove', 'সরান'), kind: BtnKind.text, wide: false, onTap: () async { await ref.api.delete('/r/recurring/${x['id']}'); reloadMoney2(ref); })),
          ])),
          if (list.isEmpty) Empty(t('Nothing repeating', 'নিয়মিত কিছু নেই'), t('Add rent or salary once and stop retyping it.', 'ভাড়া বা বেতন একবার যোগ করুন, বারবার লিখতে হবে না।'), icon: LucideIcons.repeat),
        ], bottom: [Btn(t('Add', 'যোগ করুন'), icon: LucideIcons.plus, onTap: () async {
          var type = 'EXPENSE';
          var auto = false;
          final title = TextEditingController(), amt = TextEditingController(), day = TextEditingController(text: '1');
          final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Chips([t('Expense', 'খরচ'), t('Income', 'আয়')], isOn: (i) => type == (i == 0 ? 'EXPENSE' : 'INCOME'), onTap: (i) => set(() => type = i == 0 ? 'EXPENSE' : 'INCOME')), gap12,
                Field(t('What?', 'কী?'), title, autofocus: true, hint: t('House rent', 'বাসা ভাড়া')), gap8,
                Row(children: [Expanded(child: Field(t('Amount (৳)', 'পরিমাণ (৳)'), amt, kb: TextInputType.number)), gap8, Expanded(child: Field(t('Day of month', 'মাসের তারিখ'), day, kb: TextInputType.number))]), gap8,
                Row(children: [Expanded(child: Tx(t('Record it automatically', 'নিজে থেকেই লিখে রাখুন'), (ty) => ty.label)), Sw(auto, onChanged: (v) => set(() => auto = v))]), gap16,
                Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
              ]))));
          if (ok != true || title.text.trim().isEmpty || !context.mounted) return;
          final d = (int.tryParse(day.text) ?? 1).clamp(1, 28);
          final now = DateTime.now();
          var next = DateTime(now.year, now.month, d);
          if (next.isBefore(DateTime(now.year, now.month, now.day))) next = DateTime(now.year, now.month + 1, d);
          if (await attempt(context, () => ref.api.post('/r/recurring', {'type': type, 'title': title.text.trim(), 'amount': num.tryParse(amt.text) ?? 0, 'freq': 'MONTHLY', 'day': d, 'nextDate': ymd(next), 'autoPost': auto, 'active': true, 'categoryId': type == 'INCOME' ? 'cat_salary' : 'cat_other'}))) reloadMoney2(ref);
        })]);
      });
}

class ZakatScreen extends ConsumerStatefulWidget {
  const ZakatScreen({super.key});
  @override
  ConsumerState<ZakatScreen> createState() => _ZakatState();
}

class _ZakatState extends ConsumerState<ZakatScreen> {
  final f = {for (final k in ['cash', 'bank', 'mobile', 'goldGram', 'silverGram', 'business', 'receivables', 'investments', 'debtsDue']) k: TextEditingController()};
  String standard = 'SILVER';
  Map? res;
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final labels = {
      'cash': t('Cash at home (৳)', 'ঘরে নগদ (৳)'), 'bank': t('In the bank (৳)', 'ব্যাংকে (৳)'), 'mobile': t('bKash / Nagad (৳)', 'বিকাশ / নগদ (৳)'), 'goldGram': t('Gold (grams)', 'সোনা (গ্রাম)'),
      'silverGram': t('Silver (grams)', 'রুপা (গ্রাম)'), 'business': t('Business stock (৳)', 'ব্যবসার মাল (৳)'), 'receivables': t('Money owed to you (৳)', 'পাওনা টাকা (৳)'), 'investments': t('Shares, savings bonds (৳)', 'শেয়ার, সঞ্চয়পত্র (৳)'), 'debtsDue': t('Debts due now (৳)', 'এখন দেওয়ার মতো ঋণ (৳)'),
    };
    return Screen(back: true, title: t('Zakat calculator', 'যাকাত হিসাব'), sub: t('2.5% of wealth held for a lunar year, above nisab.', 'নিসাবের বেশি সম্পদ এক চান্দ্র বছর থাকলে ২.৫%।'), children: [
      Chips([t('Silver nisab', 'রুপার নিসাব'), t('Gold nisab', 'সোনার নিসাব')], isOn: (i) => standard == (i == 0 ? 'SILVER' : 'GOLD'), onTap: (i) => setState(() => standard = i == 0 ? 'SILVER' : 'GOLD')),
      Tx(t('Most scholars in Bangladesh advise the silver nisab, which helps more people in need.', 'বাংলাদেশের বেশিরভাগ আলেম রুপার নিসাব বলেন, এতে বেশি মানুষ উপকৃত হন।'), (ty) => ty.caption, color: ds.text2),
      for (final k in f.keys) Field(labels[k]!, f[k]!, kb: const TextInputType.numberWithOptions(decimal: true)),
      if (res != null) Box(color: res!['due'] == true ? ds.primary : ds.successSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(res!['due'] == true ? t('Zakat due', 'যাকাত দিতে হবে') : t('Below nisab: no zakat due', 'নিসাবের নিচে: যাকাত নেই'), (ty) => ty.label, color: res!['due'] == true ? Colors.white70 : null), gap4,
        Tx(taka(res!['zakat']), (ty) => ty.display, color: res!['due'] == true ? Colors.white : null), gap8,
        Tx(t('Net wealth ${taka(res!['net'])} · nisab ${taka(res!['nisab'])}', 'মোট সম্পদ ${taka(res!['net'])} · নিসাব ${taka(res!['nisab'])}'), (ty) => ty.caption, color: res!['due'] == true ? Colors.white : ds.text2), gap8,
        Tx(lx(res!['note']), (ty) => ty.caption, color: res!['due'] == true ? Colors.white70 : ds.text2),
      ])),
    ], bottom: [Btn(t('Calculate', 'হিসাব করুন'), busy: busy, icon: LucideIcons.calculator, onTap: () async {
      setState(() => busy = true);
      try {
        final r = await ref.api.post('/finance/zakat', {for (final e in f.entries) e.key: num.tryParse(e.value.text) ?? 0, 'standard': standard});
        setState(() { res = r as Map; busy = false; });
      } catch (e) { setState(() => busy = false); if (context.mounted) toast(context, e.toString()); }
    })]);
  }
}
