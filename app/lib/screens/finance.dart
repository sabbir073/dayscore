import '../ui/kit.dart';
import 'ownlists.dart' show ownIcon, catsPath, groupId;
import 'money_ui.dart' show reloadMoney;

const _fin = '/finance/summary';
Map? _cat(List cats, dynamic id) => cats.where((c) => c['id'] == id).firstOrNull;
String _month(String ym) => '${monthName(int.parse(ym.substring(5, 7)))} ${n(ym.substring(0, 4))}';
void _reloadMoney(WidgetRef ref) => reloadMoney(ref);

Future<String?> askText(BuildContext context, String title, String label, {String initial = '', bool number = false, String? hint}) {
  final ctl = TextEditingController(text: initial);
  return sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.titleM), gap12,
        Field(label, ctl, autofocus: true, hint: hint, kb: number ? TextInputType.number : null, onSubmit: (v) => Navigator.pop(c, v.trim())), gap12,
        Btn(t('Save', 'সেভ'), onTap: () => Navigator.pop(c, ctl.text.trim())),
      ]));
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
        // Defaults with a share, plus the person's own top categories and anything already in the budget.
        final inBudget = {for (final l in ((s['budget'] as Map?)?['lines'] as List? ?? const [])) l['categoryId']};
        final cats = (s['categories'] as List).where((c) => c['type'] == 'EXPENSE' && c['parentId'] == null && (inBudget.contains(c['id']) || (c['hidden'] != true && (((c['share'] ?? 0) as num) > 0 || c['own'] == true)))).toList();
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
            for (final (i, c) in cats.indexed) RowTile(lx(c['name']), icon: ownIcon(c['icon']), toneIndex: i, trailText: taka(plan[c['id']] ?? 0), onTap: () async {
              final v = await askText(context, lx(c['name']), t('Planned amount (৳)', 'পরিকল্পিত পরিমাণ (৳)'), initial: '${(plan[c['id']] ?? 0).round()}', number: true);
              if (v != null) setState(() => plan[c['id']] = num.tryParse(v) ?? 0);
            }),
          ])),
          NoteCard(inc - total >= 0 ? t('${taka(inc - total)} left to plan', 'পরিকল্পনার জন্য ${taka(inc - total)} বাকি') : t('${taka(total - inc)} over your income', 'আয়ের চেয়ে ${taka(total - inc)} বেশি'),
              inc - total >= 0 ? t('Add it to savings or keep it as free spending.', 'এটি সঞ্চয়ে যোগ করুন বা হাতখরচ হিসেবে রাখুন।') : t('Lower one category a little.', 'কোনো একটি খাত একটু কমান।'), color: inc - total >= 0 ? ds.successSoft : ds.warningSoft),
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
  final count = TextEditingController(), done = TextEditingController();
  int dueDay = 10;
  bool remind = true, busy = false, emi = false;
  String? icon;
  static const _icons = [('zap', LucideIcons.zap), ('flame', LucideIcons.flame), ('droplet', LucideIcons.droplet), ('globe', LucideIcons.globe), ('smartphone', LucideIcons.smartphone), ('house', LucideIcons.house), ('tv', LucideIcons.tv), ('graduation', LucideIcons.graduationCap), ('car', LucideIcons.car)];

  @override
  void initState() {
    super.initState();
    final b = ((ref.read(apiProvider).cached(_fin) as Map?)?['bills'] as List?)?.where((x) => x['id'] == widget.id).firstOrNull;
    if (b != null) {
      name.text = b['title']; amount.text = num0(b['amount']).round().toString(); dueDay = b['dueDay']; remind = b['remind'] != false;
      emi = b['kind'] == 'EMI'; icon = b['icon']; count.text = b['installments'] == null ? '' : '${b['installments']}'; done.text = '${b['paidCount'] ?? 0}';
    }
  }

  @override
  Widget build(BuildContext context) => Screen(back: true, title: widget.id == null ? t('New bill', 'নতুন বিল') : t('Edit bill', 'বিল সম্পাদনা'), bottom: [
        Btn(t('Save bill', 'বিল সেভ করুন'), busy: busy, onTap: () async {
          final v = num.tryParse(amount.text.trim());
          if (name.text.trim().isEmpty || v == null) return toast(context, t('Enter a name and an amount.', 'নাম ও পরিমাণ লিখুন।'));
          setState(() => busy = true);
          final body = {'title': name.text.trim(), 'amount': v, 'dueDay': dueDay, 'remind': remind, 'kind': emi ? 'EMI' : 'BILL', 'icon': icon,
            'installments': emi ? int.tryParse(count.text.trim()) : null, 'paidCount': emi ? (int.tryParse(done.text.trim()) ?? 0) : 0};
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
        SoftTabs([t('Monthly bill', 'মাসিক বিল'), t('Instalment (EMI)', 'কিস্তি (EMI)')], index: emi ? 1 : 0, onChanged: (i) => setState(() => emi = i == 1)),
        Field(t('Bill name', 'বিলের নাম'), name, hint: emi ? t('Phone instalment', 'মোবাইল কিস্তি') : t('Electricity', 'বিদ্যুৎ')),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final x in _icons) GestureDetector(onTap: () => setState(() => icon = x.$1), child: Container(width: 44, height: 44,
            decoration: BoxDecoration(color: icon == x.$1 ? context.ds.primary : context.ds.surface, shape: BoxShape.circle), child: Icon(x.$2, size: 20, color: icon == x.$1 ? Colors.white : context.ds.icon)))]),
        if (emi) Row(children: [
          Expanded(child: Field(t('Instalments in all', 'মোট কিস্তি'), count, kb: TextInputType.number, hint: '12')), gap12,
          Expanded(child: Field(t('Already paid', 'দেওয়া হয়েছে'), done, kb: TextInputType.number, hint: '0')),
        ]),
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
            for (final (i, c) in by.indexed) RowTile(lx(_cat(cats, c['categoryId'])?['name'] ?? t('Other', 'অন্যান্য')), icon: ownIcon(_cat(cats, c['categoryId'])?['icon']), toneIndex: i, sub: taka(c['amount']), trailText: '${n(c['percent'])}%'),
          ])),
          NoteCard('', num0(s['balance']) >= 0 ? t('You kept ${taka(s['balance'])} this month. Nice work.', 'এ মাসে ${taka(s['balance'])} বাঁচিয়েছেন। দারুণ।') : t('Spending was above income this month. A small plan helps.', 'এ মাসে আয়ের চেয়ে খরচ বেশি হয়েছে। ছোট একটি পরিকল্পনা কাজে দেবে।'), color: ds.successSoft),
        ]);
      });
}

// ---- Shopping ------------------------------------------------------------------------------------------------------

String _groupName(String? g) => switch (g) { 'Groceries' => t('Groceries', 'মুদি'), 'Vegetables' => t('Vegetables', 'সবজি'), 'Fish and meat' => t('Fish and meat', 'মাছ ও মাংস'), null || '' => t('Other', 'অন্যান্য'), _ => g };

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
        // Same group names as the shopping list: ids like bz_fish come from the bazar categories.
        final cats = ((ref.watch(getProvider('$catsPath?kind=BAZAR')).value as Map?)?['categories'] as List?) ?? const [];
        String name(dynamic g) { final id = groupId(g); final c = cats.where((c) => c['id'] == id).firstOrNull; return c != null ? lx(c['name']) : id.startsWith('bz_') ? t('Other', 'অন্যান্য') : _groupName(g as String?); }
        final groups = <String, List>{};
        for (final x in list) { groups.putIfAbsent(name(x['group']), () => []).add(x); }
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
