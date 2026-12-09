import 'package:flutter/services.dart';

import '../ui/kit.dart';
import 'life.dart' show today;
import 'money2.dart' show MoneyMoreGrid;

const _fin = '/finance/summary';
Map? _cat(List cats, dynamic id) => cats.where((c) => c['id'] == id).firstOrNull;
String _month(String ym) => '${monthName(int.parse(ym.substring(5, 7)))} ${n(ym.substring(0, 4))}';
void _reloadMoney(WidgetRef ref) => ref.reload([_fin, '/r/transactions', '/finance/report', '/home', '/r/bills', '/r/savings']);

Future<String?> askText(BuildContext context, String title, String label, {String initial = '', bool number = false, String? hint}) {
  final ctl = TextEditingController(text: initial);
  return sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.titleM), gap12,
        Field(label, ctl, autofocus: true, hint: hint, kb: number ? TextInputType.number : null, onSubmit: (v) => Navigator.pop(c, v.trim())), gap12,
        Btn(t('Save', 'সেভ'), onTap: () => Navigator.pop(c, ctl.text.trim())),
      ]));
}

/// Bottom sheet for a new expense or income.
Future<void> showAddMoney(BuildContext context, WidgetRef ref, List cats) => sheet(context, (c) => _AddMoney(cats, ref));

class _AddMoney extends StatefulWidget {
  const _AddMoney(this.cats, this.ref);
  final List cats;
  final WidgetRef ref;
  @override
  State<_AddMoney> createState() => _AddMoneyState();
}

class _AddMoneyState extends State<_AddMoney> {
  String type = 'EXPENSE';
  String? cat;
  final amount = TextEditingController(), note = TextEditingController();
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final cats = widget.cats.where((x) => x['type'] == type).toList();
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(type == 'EXPENSE' ? t('Add expense', 'খরচ যোগ করুন') : t('Add income', 'আয় যোগ করুন'), (ty) => ty.titleM), gap12,
      Chips([t('Expense', 'খরচ'), t('Income', 'আয়')], isOn: (i) => (i == 0) == (type == 'EXPENSE'), onTap: (i) => setState(() { type = i == 0 ? 'EXPENSE' : 'INCOME'; cat = null; })), gap12,
      Field(t('Amount (৳)', 'পরিমাণ (৳)'), amount, kb: TextInputType.number, autofocus: true, hint: '250'), gap12,
      Chips([for (final x in cats) lx(x['name'])], isOn: (i) => cats[i]['id'] == cat, onTap: (i) => setState(() => cat = cats[i]['id'])), gap12,
      Field(t('Note (optional)', 'নোট (ঐচ্ছিক)'), note, hint: t('Groceries from the bazaar', 'বাজার থেকে সদাই')), gap16,
      Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: () async {
        final v = num.tryParse(amount.text.trim());
        if (v == null || v <= 0) return toast(context, t('Enter an amount.', 'পরিমাণ লিখুন।'));
        setState(() => busy = true);
        final ok = await attempt(context, () => widget.ref.api.post('/r/transactions', {'type': type, 'amount': v, 'categoryId': cat, 'note': note.text.trim().isEmpty ? null : note.text.trim(), 'date': today()}));
        if (!context.mounted) return;
        if (ok) { _reloadMoney(widget.ref); Navigator.pop(context); } else { setState(() => busy = false); }
      }),
    ]);
  }
}

Widget txRow(BuildContext context, Map x, List cats, int i, {VoidCallback? onTap}) {
  final c = _cat(cats, x['categoryId']);
  final income = x['type'] == 'INCOME';
  final title = (x['note'] ?? '').toString().isNotEmpty ? x['note'] as String : (c == null ? (income ? t('Income', 'আয়') : t('Expense', 'খরচ')) : lx(c['name']));
  return RowTile(title, icon: income ? LucideIcons.banknote : ic(c?['icon']), toneIndex: income ? 1 : i, sub: [if (c != null) lx(c['name']), relDay(parseDay(x['date'])!)].join(' · '),
      trailText: '${income ? '+' : '–'} ${taka(x['amount'])}', trailColor: income ? context.ds.textSuccess : context.ds.text, onTap: onTap);
}

class FinanceScreen extends ConsumerWidget {
  const FinanceScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final cats = s['categories'] as List;
        final spent = num0(s['expense']);
        final budget = s['budget'] as Map?;
        final planned = num0(budget?['planned']);
        final pct = planned > 0 ? (spent * 100 / planned).round() : 0;
        final recent = s['recent'] as List;
        final links = [
          (LucideIcons.chartPie, t('Budget', 'বাজেট'), budget == null ? '/finance/budget-setup' : '/finance/budget'), (LucideIcons.receipt, t('Bills and EMI', 'বিল ও কিস্তি'), '/finance/bills'),
          (LucideIcons.piggyBank, t('Savings goals', 'সঞ্চয়ের লক্ষ্য'), '/finance/savings'), (LucideIcons.chartColumn, t('Reports', 'রিপোর্ট'), '/finance/reports'),
          (LucideIcons.shoppingCart, t('Shopping list', 'বাজারের তালিকা'), '/finance/shopping'), (LucideIcons.list, t('Transactions', 'সব লেনদেন'), '/finance/transactions'),
        ];
        return Screen(back: true, over: _month(s['month']), title: t('Money', 'হিসাব'), actionIcon: LucideIcons.plus, onAction: () => showAddMoney(context, ref, cats), onRefresh: () => ref.refresh(getProvider(_fin).future), children: [
          const MoneyMoreGrid(),
          Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Img('art-money', h: 120, tint: Colors.transparent, fit: BoxFit.contain), gap12,
            Tx(t('SPENT THIS MONTH', 'এ মাসের খরচ'), (ty) => ty.caption, color: ds.brand), gap4,
            Tx(taka(spent), (ty) => ty.display), gap12,
            if (planned > 0) ...[Bar(pct / 100, track: ds.surface), gap12,
              Tx(pct <= 100 ? t('$pct% of your ${taka(planned)} budget. ${pct < 85 ? 'On pace for the month.' : 'Getting close.'}', 'আপনার ${taka(planned)} বাজেটের ${n(pct)}%। ${pct < 85 ? 'মাসের হিসাবে ঠিক আছে।' : 'সীমার কাছাকাছি।'}') : t('Over the ${taka(planned)} budget.', '${taka(planned)} বাজেট ছাড়িয়ে গেছে।'), (ty) => ty.bodyM, color: ds.text2)]
            else Tx(t('Income ${taka(s['income'])} · Balance ${taka(s['balance'])}', 'আয় ${taka(s['income'])} · বাকি ${taka(s['balance'])}'), (ty) => ty.bodyM, color: ds.text2),
          ])),
          Stats([(taka(s['income']), t('Income', 'আয়')), (taka(spent), t('Spent', 'খরচ')), (taka(s['balance']), t('Left', 'বাকি'))]),
          Sec(t('Recent', 'সাম্প্রতিক'), action: t('See all', 'সব দেখুন'), onAction: () => context.push('/finance/transactions')),
          if (recent.isEmpty) Empty(t('No spending noted yet', 'এখনো কোনো খরচ লেখা হয়নি'), t('Tap + to note your first expense.', 'প্রথম খরচ লিখতে + চাপুন।'), icon: LucideIcons.wallet)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [for (final (i, x) in recent.indexed) txRow(context, x, cats, i)])),
          Grid2([for (final (i, x) in links.indexed) Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push(x.$3), child: Row(children: [IconBadge(x.$1, size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8, Expanded(child: Tx(x.$2, (ty) => ty.label, max: 2))]))]),
        ]);
      });
}

class TransactionsScreen extends ConsumerStatefulWidget {
  const TransactionsScreen({super.key});
  @override
  ConsumerState<TransactionsScreen> createState() => _TxState();
}

class _TxState extends ConsumerState<TransactionsScreen> {
  int filter = 0;
  @override
  Widget build(BuildContext context) => Load(_fin, (s) => Load('/r/transactions', (rows) {
        final cats = s['categories'] as List;
        final list = (rows as List).where((x) => filter == 0 || (filter == 1) == (x['type'] == 'EXPENSE')).toList();
        final groups = <String, List>{};
        for (final x in list) { groups.putIfAbsent(x['date'], () => []).add(x); }
        return Screen(back: true, title: t('Transactions', 'লেনদেন'), actionIcon: LucideIcons.plus, onAction: () => showAddMoney(context, ref, cats), children: [
          Chips([t('All', 'সব'), t('Expense', 'খরচ'), t('Income', 'আয়')], isOn: (i) => i == filter, onTap: (i) => setState(() => filter = i)),
          if (list.isEmpty) Empty(t('Nothing here yet', 'এখানে এখনো কিছু নেই'), t('Your notes of spending and income show here.', 'আপনার আয়-ব্যয়ের হিসাব এখানে দেখা যাবে।'), icon: LucideIcons.wallet),
          for (final g in groups.entries.take(40)) ...[
            Sec(relDay(parseDay(g.key)!)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (i, x) in g.value.indexed) txRow(context, x, cats, i, onTap: () async {
                if (!await confirm(context, t('Delete this entry?', 'এই হিসাবটি মুছবেন?'), '${x['note'] ?? ''} ${taka(x['amount'])}', t('Delete', 'মুছুন'), danger: true)) return;
                if (!context.mounted) return;
                await attempt(context, () => ref.api.delete('/r/transactions/${x['id']}'));
                _reloadMoney(ref);
              }),
            ])),
          ],
        ]);
      }));
}

class BudgetScreen extends ConsumerWidget {
  const BudgetScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final b = s['budget'] as Map?;
        if (b == null) return Screen(back: true, title: t('Budget', 'বাজেট'), children: [Empty(t('No budget yet', 'এখনো বাজেট নেই'), t('Plan the month in one minute.', 'এক মিনিটে মাসের পরিকল্পনা করুন।'), icon: LucideIcons.chartPie), Btn(t('Set up budget', 'বাজেট ঠিক করুন'), onTap: () => context.push('/finance/budget-setup'))]);
        final cats = s['categories'] as List;
        final lines = b['lines'] as List;
        final planned = num0(b['planned']), spent = num0(s['expense']);
        final ym = s['month'] as String;
        final daysLeft = DateTime(int.parse(ym.substring(0, 4)), int.parse(ym.substring(5, 7)) + 1, 0).day - DateTime.now().day;
        final warn = lines.where((l) => (l['percent'] as num) >= 80).firstOrNull;
        final colors = [Ds.warning, ds.accent, Ds.success, Ds.info];
        return Screen(back: true, title: t('${monthName(int.parse(ym.substring(5, 7)))} budget', '${monthName(int.parse(ym.substring(5, 7)))} মাসের বাজেট'), action: t('Edit', 'সম্পাদনা'), onAction: () => context.push('/finance/budget-setup'), children: [
          Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('LEFT TO SPEND', 'খরচের জন্য বাকি'), (ty) => ty.caption, color: ds.brand), gap4,
            Tx(taka(planned - spent), (ty) => ty.display), gap12,
            Bar(planned > 0 ? spent / planned : 0, track: ds.surface), gap8,
            Tx(t('${taka(spent)} of ${taka(planned)} used · $daysLeft days left', '${taka(planned)}-এর মধ্যে ${taka(spent)} খরচ · ${n(daysLeft)} দিন বাকি'), (ty) => ty.caption, color: ds.text2),
          ])),
          Box(child: Column(children: [
            for (final (i, l) in lines.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 16), child: Column(children: [
              Row(children: [Expanded(child: Tx(lx(_cat(cats, l['categoryId'])?['name'] ?? ''), (ty) => ty.label)), Tx(t('${taka(l['spent'])} of ${taka(l['planned'])}', '${taka(l['planned'])}-এর ${taka(l['spent'])}'), (ty) => ty.caption, color: ds.text2)]), gap8,
              Bar((l['percent'] as num) / 100, color: (l['percent'] as num) >= 100 ? Ds.danger : colors[i % 4], track: ds.muted, h: 6),
            ])),
          ])),
          if (warn != null) NoteCard(t('${lx(_cat(cats, warn['categoryId'])?['name'])} is at ${warn['percent']}%', '${lx(_cat(cats, warn['categoryId'])?['name'])} ${n(warn['percent'])}% এ পৌঁছেছে'),
              t('${taka(num0(warn['planned']) - num0(warn['spent']))} left for the month. A list before the bazaar helps.', 'মাসের জন্য ${taka(num0(warn['planned']) - num0(warn['spent']))} বাকি। বাজারে যাওয়ার আগে তালিকা করলে সুবিধা হয়।'), color: ds.warningSoft),
        ]);
      });
}

class BudgetSetupScreen extends ConsumerStatefulWidget {
  const BudgetSetupScreen({super.key});
  @override
  ConsumerState<BudgetSetupScreen> createState() => _BudgetSetupState();
}

class _BudgetSetupState extends ConsumerState<BudgetSetupScreen> {
  final income = TextEditingController();
  final plan = <String, num>{};
  bool init = false, busy = false;

  void split(List cats) {
    final inc = num.tryParse(income.text.trim()) ?? 0;
    for (final c in cats) { plan[c['id']] = (inc * ((c['share'] ?? 0) as num) / 100 / 100).round() * 100; }
  }

  @override
  Widget build(BuildContext context) => Load(_fin, (s) {
        final ds = context.ds;
        final cats = (s['categories'] as List).where((c) => c['type'] == 'EXPENSE' && ((c['share'] ?? 0) as num) > 0).toList();
        if (!init) {
          init = true;
          final b = s['budget'] as Map?;
          income.text = num0(b?['income'] ?? s['income']).round().toString();
          if (b != null) { for (final l in b['lines'] as List) { plan[l['categoryId']] = num0(l['planned']); } } else { split(cats); }
        }
        final inc = num.tryParse(income.text.trim()) ?? 0;
        final total = plan.values.fold<num>(0, (a, b) => a + b);
        return Screen(back: true, title: t('Set up budget', 'বাজেট ঠিক করুন'), bottom: [
          Btn(t('Save budget', 'বাজেট সেভ করুন'), busy: busy, onTap: inc <= 0 ? null : () async {
            setState(() => busy = true);
            final ok = await attempt(context, () => ref.api.put('/finance/budget', {'income': inc, 'lines': [for (final e in plan.entries) if (e.value > 0) {'categoryId': e.key, 'planned': e.value}]}));
            if (!context.mounted) return;
            setState(() => busy = false);
            if (ok) { _reloadMoney(ref); context.pop(); }
          }),
        ], children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Plan this month', 'এ মাসের পরিকল্পনা'), (ty) => ty.titleL), gap4, Tx(t('Enter your income, then split it. Change it any time.', 'আপনার আয় লিখুন, তারপর ভাগ করুন। যেকোনো সময় বদলাতে পারবেন।'), (ty) => ty.bodyM, color: ds.text2)]),
          Field(t('Monthly income (৳)', 'মাসিক আয় (৳)'), income, kb: TextInputType.number, onChanged: (_) => setState(() => split(cats))),
          Sec(t('Categories', 'খাত'), action: t('Split for me', 'ভাগ করে দিন'), onAction: () => setState(() => split(cats))),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, c) in cats.indexed) RowTile(lx(c['name']), icon: ic(c['icon']), toneIndex: i, trailText: taka(plan[c['id']] ?? 0), onTap: () async {
              final v = await askText(context, lx(c['name']), t('Planned amount (৳)', 'পরিকল্পিত পরিমাণ (৳)'), initial: '${(plan[c['id']] ?? 0).round()}', number: true);
              if (v != null) setState(() => plan[c['id']] = num.tryParse(v) ?? 0);
            }),
          ])),
          NoteCard(inc - total >= 0 ? t('${taka(inc - total)} left to plan', 'পরিকল্পনার জন্য ${taka(inc - total)} বাকি') : t('${taka(total - inc)} over your income', 'আয়ের চেয়ে ${taka(total - inc)} বেশি'),
              inc - total >= 0 ? t('Add it to savings or keep it as free spending.', 'এটি সঞ্চয়ে যোগ করুন বা হাতখরচ হিসেবে রাখুন।') : t('Lower one category a little.', 'কোনো একটি খাত একটু কমান।'), color: inc - total >= 0 ? ds.successSoft : ds.warningSoft),
        ]);
      });
}

class BillsScreen extends ConsumerWidget {
  const BillsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final bills = s['bills'] as List;
        final due = bills.where((b) => b['paid'] != true && (b['dueInDays'] as num) <= 7).toList();
        final later = bills.where((b) => !due.contains(b)).toList();
        String dueText(Map b) => b['paid'] == true ? t('Paid this month', 'এ মাসে পরিশোধিত') : (b['dueInDays'] as num) < 0 ? t('Overdue by ${-(b['dueInDays'] as num)} days', '${n(-(b['dueInDays'] as num))} দিন পেরিয়ে গেছে') : (b['dueInDays'] as num) == 0 ? t('Due today', 'আজ শেষ দিন') : t('Due in ${b['dueInDays']} days · day ${b['dueDay']}', '${n(b['dueInDays'])} দিন বাকি · ${n(b['dueDay'])} তারিখ');
        Future<void> pay(Map b) async { await attempt(context, () => ref.api.patch('/r/bills/${b['id']}', {'paidMonth': s['month']})); _reloadMoney(ref); }
        return Screen(back: true, title: t('Bills and EMI', 'বিল ও কিস্তি'), actionIcon: LucideIcons.plus, onAction: () => context.push('/finance/bill'), children: [
          if (bills.isEmpty) Empty(t('No bills yet', 'এখনো কোনো বিল নেই'), t('Add rent, internet or an instalment and we will remind you.', 'ভাড়া, ইন্টারনেট বা কিস্তি যোগ করুন, আমরা মনে করিয়ে দেব।'), icon: LucideIcons.receipt),
          if (due.isNotEmpty) Sec(t('Due this week', 'এ সপ্তাহে দিতে হবে')),
          for (final (i, b) in due.indexed) Box(child: Column(children: [
            RowTile(b['title'], icon: LucideIcons.receipt, toneIndex: i + 3, sub: dueText(b), trailText: taka(b['amount']), trailColor: ds.text, onTap: () => context.push('/finance/bill?id=${b['id']}')), gap8,
            Btn(t('Mark as paid', 'পরিশোধিত হিসেবে চিহ্নিত করুন'), kind: BtnKind.soft, onTap: () => pay(b)),
          ])),
          if (later.isNotEmpty) ...[
            Sec(t('Later and paid', 'পরে ও পরিশোধিত')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (i, b) in later.indexed) RowTile(b['title'], icon: b['paid'] == true ? LucideIcons.check : LucideIcons.receipt, toneIndex: b['paid'] == true ? 1 : i, sub: dueText(b), trailText: taka(b['amount']), trailColor: ds.text, onTap: () => context.push('/finance/bill?id=${b['id']}')),
            ])),
          ],
        ]);
      });
}

class BillEditScreen extends ConsumerStatefulWidget {
  const BillEditScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<BillEditScreen> createState() => _BillEditState();
}

class _BillEditState extends ConsumerState<BillEditScreen> {
  final name = TextEditingController(), amount = TextEditingController();
  int dueDay = 10;
  bool remind = true, busy = false;

  @override
  void initState() {
    super.initState();
    final b = ((ref.read(apiProvider).cached(_fin) as Map?)?['bills'] as List?)?.where((x) => x['id'] == widget.id).firstOrNull;
    if (b != null) { name.text = b['title']; amount.text = num0(b['amount']).round().toString(); dueDay = b['dueDay']; remind = b['remind'] != false; }
  }

  @override
  Widget build(BuildContext context) => Screen(back: true, title: widget.id == null ? t('New bill', 'নতুন বিল') : t('Edit bill', 'বিল সম্পাদনা'), bottom: [
        Btn(t('Save bill', 'বিল সেভ করুন'), busy: busy, onTap: () async {
          final v = num.tryParse(amount.text.trim());
          if (name.text.trim().isEmpty || v == null) return toast(context, t('Enter a name and an amount.', 'নাম ও পরিমাণ লিখুন।'));
          setState(() => busy = true);
          final body = {'title': name.text.trim(), 'amount': v, 'dueDay': dueDay, 'remind': remind};
          final ok = await attempt(context, () async { widget.id == null ? await ref.api.post('/r/bills', body) : await ref.api.patch('/r/bills/${widget.id}', body); });
          if (!context.mounted) return;
          setState(() => busy = false);
          if (ok) { _reloadMoney(ref); context.pop(); }
        }),
        if (widget.id != null) Btn(t('Delete bill', 'বিল মুছুন'), kind: BtnKind.danger, onTap: () async {
          if (!await confirm(context, t('Delete this bill?', 'এই বিলটি মুছবেন?'), name.text, t('Delete', 'মুছুন'), danger: true)) return;
          if (!context.mounted) return;
          await attempt(context, () => ref.api.delete('/r/bills/${widget.id}'));
          _reloadMoney(ref);
          if (context.mounted) context.pop();
        }),
      ], children: [
        Field(t('Bill name', 'বিলের নাম'), name, hint: t('Electricity', 'বিদ্যুৎ')),
        Field(t('Amount (৳)', 'পরিমাণ (৳)'), amount, kb: TextInputType.number, hint: '1250'),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
          RowTile(t('Due date', 'পরিশোধের তারিখ'), icon: LucideIcons.calendar, sub: t('Every month', 'প্রতি মাসে'), trailText: t('Day $dueDay', '${n(dueDay)} তারিখ'), onTap: () async {
            final v = await askText(context, t('Due day of the month', 'মাসের কত তারিখে'), t('Day (1 to 28)', 'তারিখ (১ থেকে ২৮)'), initial: '$dueDay', number: true);
            final d = int.tryParse(v ?? '');
            if (d != null) setState(() => dueDay = d.clamp(1, 28));
          }),
          RowTile(t('Remind me', 'মনে করিয়ে দিন'), icon: LucideIcons.bell, toneIndex: 2, sub: t('2 days before', '২ দিন আগে'), trail: Sw(remind, onChanged: (v) => setState(() => remind = v))),
        ])),
      ]);
}

class SavingsScreen extends ConsumerWidget {
  const SavingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final goals = s['goals'] as List;
        Future<void> create() async {
          final title = await askText(context, t('New goal', 'নতুন লক্ষ্য'), t('What are you saving for?', 'কীসের জন্য জমাচ্ছেন?'), hint: t('Eid shopping', 'ঈদের কেনাকাটা'));
          if (title == null || title.isEmpty || !context.mounted) return;
          final target = await askText(context, title, t('Target amount (৳)', 'লক্ষ্যমাত্রা (৳)'), number: true, hint: '10000');
          if (num.tryParse(target ?? '') == null || !context.mounted) return;
          await attempt(context, () => ref.api.post('/r/savings', {'title': title, 'target': num.parse(target!), 'saved': 0}));
          _reloadMoney(ref);
        }
        return Screen(back: true, title: t('Savings goals', 'সঞ্চয়ের লক্ষ্য'), children: [
          const Img('money', h: 130),
          if (goals.isEmpty) Empty(t('No goals yet', 'এখনো কোনো লক্ষ্য নেই'), t('A small goal makes saving easier.', 'ছোট একটি লক্ষ্য সঞ্চয়কে সহজ করে।'), icon: LucideIcons.piggyBank),
          for (final (i, g) in goals.indexed) Box(onTap: () async {
            final v = await askText(context, g['title'], t('Add money (৳)', 'টাকা যোগ করুন (৳)'), number: true, hint: '500');
            final add = num.tryParse(v ?? '');
            if (add == null || !context.mounted) return;
            await attempt(context, () => ref.api.post('/finance/savings/${g['id']}/deposit', {'amount': add}));
            _reloadMoney(ref);
          }, child: Column(children: [
            RowTile(g['title'], icon: LucideIcons.piggyBank, toneIndex: i, sub: t('${taka(g['saved'])} of ${taka(g['target'])}', '${taka(g['target'])}-এর মধ্যে ${taka(g['saved'])}'), trailText: '${n(g['percent'])}%'), gap8,
            Bar((g['percent'] as num) / 100),
          ])),
          Btn(t('New goal', 'নতুন লক্ষ্য'), kind: BtnKind.soft, onTap: create),
          Tx(t('Tap a goal to add money to it.', 'টাকা যোগ করতে লক্ষ্যে চাপুন।'), (ty) => ty.caption, color: context.ds.text2, align: TextAlign.center),
        ]);
      });
}

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});
  @override
  ConsumerState<ReportsScreen> createState() => _ReportsState();
}

class _ReportsState extends ConsumerState<ReportsScreen> {
  int tab = 1;
  @override
  Widget build(BuildContext context) => Load('/finance/report', (r) => Load(_fin, (s) {
        final ds = context.ds;
        final months = r['months'] as List, daily = r['daily'] as List;
        final cats = s['categories'] as List;
        final by = s['byCategory'] as List;
        final mMax = months.fold<num>(1, (m, x) => num0(x['expense']) > m ? num0(x['expense']) : m);
        final dMax = daily.fold<num>(1, (m, x) => num0(x['amount']) > m ? num0(x['amount']) : m);
        final colors = [ds.accent, Ds.warning, Ds.success, Ds.info];
        return Screen(back: true, title: t('Reports', 'রিপোর্ট'), children: [
          Chips([t('Week', 'সপ্তাহ'), t('Months', 'মাস')], isOn: (i) => i == tab, onTap: (i) => setState(() => tab = i)),
          Box(child: Column(children: [
            Row(children: [
              for (final (label, v, c) in [(t('Income', 'আয়'), s['income'], ds.textSuccess), (t('Spent', 'খরচ'), s['expense'], ds.text), (t('Saved', 'সঞ্চয়'), s['balance'], ds.brand)])
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(label, (ty) => ty.caption, color: ds.text2), Tx(taka(v), (ty) => ty.titleS.copyWith(fontSize: 16), color: c)])),
            ]), gap16,
            if (tab == 0) Bars([for (final d in daily) num0(d['amount']) / dMax], [for (final d in daily) dayShort(parseDay(d['date'])!)])
            else Bars([for (final m in months) num0(m['expense']) / mMax], [for (final m in months) monthName(int.parse((m['month'] as String).substring(5))).characters.take(3).toString()]),
          ])),
          Sec(t('Where it went', 'কোথায় গেল')),
          if (by.isEmpty) Empty(t('No spending this month', 'এ মাসে কোনো খরচ নেই'), t('Note an expense to see the picture.', 'চিত্র দেখতে একটি খরচ লিখুন।'), icon: LucideIcons.chartPie)
          else Box(child: Column(children: [
            for (final (i, c) in by.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 14), child: Column(children: [
              Row(children: [Expanded(child: Tx(lx(_cat(cats, c['categoryId'])?['name'] ?? t('Other', 'অন্যান্য')), (ty) => ty.label)), Tx('${n(c['percent'])}%', (ty) => ty.caption, color: ds.text2)]), gap8,
              Bar((c['percent'] as num) / 100, color: colors[i % 4], track: ds.muted, h: 6),
            ])),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, m) in months.reversed.take(4).indexed) RowTile(_month(m['month']), icon: LucideIcons.calendar, toneIndex: i, sub: t('Income ${taka(m['income'])}', 'আয় ${taka(m['income'])}'), trailText: taka(m['expense']), trailColor: ds.text, chev: true, onTap: () => context.push('/finance/report?month=${m['month']}')),
          ])),
        ]);
      }));
}

class ReportDetailScreen extends ConsumerWidget {
  const ReportDetailScreen({super.key, this.month});
  final String? month;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(month == null ? _fin : '$_fin?month=$month', (s) {
        final ds = context.ds;
        final cats = s['categories'] as List;
        final by = s['byCategory'] as List;
        final planned = num0(s['budget']?['planned']), spent = num0(s['expense']);
        return Screen(back: true, title: t('${_month(s['month'])} report', '${_month(s['month'])} রিপোর্ট'), children: [
          Big(taka(spent), sub: planned > 0 ? t('spent of ${taka(planned)} budget', '${taka(planned)} বাজেটের মধ্যে খরচ') : t('spent this month', 'এ মাসে খরচ')),
          if (planned > 0) Bar(spent / planned),
          Stats([(taka(s['income']), t('Income', 'আয়')), (taka(s['balance']), t('Saved', 'সঞ্চয়'))]),
          if (by.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('By category', 'খাত অনুযায়ী'), (ty) => ty.titleS), gap4,
            for (final (i, c) in by.indexed) RowTile(lx(_cat(cats, c['categoryId'])?['name'] ?? t('Other', 'অন্যান্য')), icon: ic(_cat(cats, c['categoryId'])?['icon']), toneIndex: i, sub: taka(c['amount']), trailText: '${n(c['percent'])}%'),
          ])),
          NoteCard('', num0(s['balance']) >= 0 ? t('You kept ${taka(s['balance'])} this month. Nice work.', 'এ মাসে ${taka(s['balance'])} বাঁচিয়েছেন। দারুণ।') : t('Spending was above income this month. A small plan helps.', 'এ মাসে আয়ের চেয়ে খরচ বেশি হয়েছে। ছোট একটি পরিকল্পনা কাজে দেবে।'), color: ds.successSoft),
        ]);
      });
}

// ---- Shopping ------------------------------------------------------------------------------------------------------

Future<void> _addItem(BuildContext context, WidgetRef ref) async {
  final title = TextEditingController(), qty = TextEditingController(), price = TextEditingController();
  var group = 0;
  final groups = [('Groceries', 'মুদি'), ('Vegetables', 'সবজি'), ('Fish and meat', 'মাছ ও মাংস'), ('Other', 'অন্যান্য')];
  await sheet(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Add item', 'পণ্য যোগ করুন'), (ty) => ty.titleM), gap12,
        Field(t('Item', 'পণ্য'), title, autofocus: true, hint: t('Rice', 'চাল')), gap8,
        Row(children: [Expanded(child: Field(t('Quantity', 'পরিমাণ'), qty, hint: t('5 kg', '৫ কেজি'))), gap8, Expanded(child: Field(t('Price (৳)', 'দাম (৳)'), price, kb: TextInputType.number, hint: '380'))]), gap12,
        Chips([for (final g in groups) t(g.$1, g.$2)], isOn: (i) => i == group, onTap: (i) => set(() => group = i)), gap12,
        Btn(t('Add', 'যোগ করুন'), onTap: () async {
          if (title.text.trim().isEmpty) return;
          Navigator.pop(c);
          await attempt(context, () => ref.api.post('/r/shopping', {'title': title.text.trim(), 'qty': qty.text.trim().isEmpty ? null : qty.text.trim(), 'group': groups[group].$1, 'price': num.tryParse(price.text.trim())}));
          ref.reload(['/r/shopping']);
        }),
      ])));
}

String _groupName(String? g) => switch (g) { 'Groceries' => t('Groceries', 'মুদি'), 'Vegetables' => t('Vegetables', 'সবজি'), 'Fish and meat' => t('Fish and meat', 'মাছ ও মাংস'), null || '' => t('Other', 'অন্যান্য'), _ => g };

class ShoppingScreen extends ConsumerWidget {
  const ShoppingScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/shopping', (rows) {
        final ds = context.ds;
        final list = rows as List;
        final bought = list.where((x) => x['done'] == true).toList();
        final total = list.fold<num>(0, (a, x) => a + num0(x['price']));
        Future<void> toggle(Map x) async { await attempt(context, () => ref.api.patch('/r/shopping/${x['id']}', {'done': x['done'] != true})); ref.reload(['/r/shopping']); }
        return Screen(back: true, title: t('Shopping list', 'বাজারের তালিকা'), action: t('Share', 'শেয়ার'), onAction: () async {
          await Clipboard.setData(ClipboardData(text: [for (final x in list) '${x['done'] == true ? '✓' : '•'} ${x['title']}${x['qty'] != null ? ', ${x['qty']}' : ''}'].join('\n')));
          if (context.mounted) toast(context, t('List copied. Paste it in any chat.', 'তালিকা কপি হয়েছে। যেকোনো চ্যাটে পেস্ট করুন।'));
        }, bottom: [
          Row(children: [Expanded(child: Btn(t('Add item', 'পণ্য যোগ'), kind: BtnKind.secondary, icon: LucideIcons.plus, onTap: () => _addItem(context, ref))), gap12, Expanded(child: Btn(t('Market mode', 'বাজার মোড'), kind: BtnKind.soft, onTap: () => context.push('/finance/market')))]),
          Btn(t('Finish shopping', 'কেনাকাটা শেষ'), onTap: bought.isEmpty ? null : () async {
            final spent = bought.fold<num>(0, (a, x) => a + num0(x['price']));
            if (!await confirm(context, t('Finish shopping?', 'কেনাকাটা শেষ করবেন?'), t('${bought.length} bought items will be cleared and ${taka(spent)} noted as a grocery expense.', '${n(bought.length)}টি কেনা পণ্য তালিকা থেকে সরবে এবং ${taka(spent)} বাজার খরচ হিসেবে লেখা হবে।'), t('Finish', 'শেষ করুন'))) return;
            if (!context.mounted) return;
            await attempt(context, () async {
              if (spent > 0) await ref.api.post('/r/transactions', {'type': 'EXPENSE', 'amount': spent, 'categoryId': 'cat_food', 'note': t('Bazaar', 'বাজার'), 'date': today()});
              for (final x in bought) { await ref.api.delete('/r/shopping/${x['id']}'); }
            });
            ref.reload(['/r/shopping']); _reloadMoney(ref);
          }),
        ], children: [
          Box(color: ds.successSoft, child: Row(children: [IconBadge(LucideIcons.sparkles, bg: ds.surface, fg: ds.textSuccess), gap12, Expanded(child: Tx(t('Keep one list for the week. Add anything you like.', 'সপ্তাহের জন্য একটি তালিকা রাখুন। যা ইচ্ছা যোগ করুন।'), (ty) => ty.bodyM))])),
          if (list.isEmpty) Empty(t('Your list is empty', 'আপনার তালিকা খালি'), t('Add the first thing you need.', 'প্রথম দরকারি জিনিসটি যোগ করুন।'), icon: LucideIcons.shoppingCart)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), child: Column(children: [
            for (final x in list) InkWell(onTap: () => toggle(x), onLongPress: () async { await ref.api.delete('/r/shopping/${x['id']}'); ref.reload(['/r/shopping']); },
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10), child: Row(children: [
                  CheckDot(x['done'] == true, size: 22, square: true), gap12,
                  Expanded(child: Tx('${x['title']}${x['qty'] != null ? ' · ${x['qty']}' : ''}', (ty) => ty.bodyM, color: x['done'] == true ? ds.disabled : null)),
                  if (x['price'] != null) Tx(taka(x['price']), (ty) => ty.caption, color: ds.text2),
                ]))),
          ])),
          if (list.isNotEmpty) Box(color: ds.muted, child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Estimated total', 'আনুমানিক মোট'), (ty) => ty.caption, color: ds.text2), Tx(taka(total), (ty) => ty.titleM)])),
            Tx(t('${bought.length} of ${list.length} bought', '${n(list.length)}টির মধ্যে ${n(bought.length)}টি কেনা'), (ty) => ty.caption, color: ds.text2),
          ])),
          if (list.isNotEmpty) Tx(t('Press and hold an item to remove it.', 'পণ্য সরাতে চেপে ধরে রাখুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}

/// Large text and big tick boxes for use while walking around the bazaar.
class MarketScreen extends ConsumerWidget {
  const MarketScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/shopping', (rows) {
        final ds = context.ds;
        final list = rows as List;
        final bought = list.where((x) => x['done'] == true);
        final spent = bought.fold<num>(0, (a, x) => a + num0(x['price']));
        final total = list.fold<num>(0, (a, x) => a + num0(x['price']));
        final groups = <String, List>{};
        for (final x in list) { groups.putIfAbsent(_groupName(x['group']), () => []).add(x); }
        return Screen(back: true, title: t('At the market', 'বাজারে'), action: t('Done', 'শেষ'), onAction: () => context.pop(), children: [
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('${bought.length} of ${list.length} items', '${n(list.length)}টির মধ্যে ${n(bought.length)}টি'), (ty) => ty.titleM), gap8,
            Bar(list.isEmpty ? 0 : bought.length / list.length), gap8,
            Tx(t('Spent so far ${taka(spent)} · list total ${taka(total)}', 'এ পর্যন্ত খরচ ${taka(spent)} · তালিকার মোট ${taka(total)}'), (ty) => ty.caption, color: ds.text2),
          ])),
          for (final g in groups.entries) ...[
            Sec(g.key),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final x in g.value) InkWell(onTap: () async { await attempt(context, () => ref.api.patch('/r/shopping/${x['id']}', {'done': x['done'] != true})); ref.reload(['/r/shopping']); },
                  child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Row(children: [
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Tx('${x['title']}${x['qty'] != null ? ' · ${x['qty']}' : ''}', (ty) => ty.titleM, color: x['done'] == true ? ds.disabled : null),
                      if (x['price'] != null) Tx(taka(x['price']), (ty) => ty.bodyM, color: ds.text2),
                    ])),
                    CheckDot(x['done'] == true, size: 32),
                  ]))),
            ])),
          ],
          Tx(t('Large text and big tick boxes for busy hands.', 'ব্যস্ত হাতের জন্য বড় লেখা ও বড় টিক বক্স।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}
