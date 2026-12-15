// Figma 56–64: money home, add with keypad, transactions, budget, bills & EMI, shopping list, savings, report, wallets.
import '../ui/popup_host.dart';
import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';

import '../ui/kit.dart';
import 'finance.dart' show askText, BudgetSetupScreen;
import 'life.dart' show today;
import 'ownlists.dart';
import 'money2.dart' show MoneyMoreGrid, accountIcon, accountKind, exportCsv, reloadMoney2;

const _fin = '/finance/summary';
const _accs = '/finance/accounts';
const _orange = Color(0xFFFF8A3D);
const _teal = Color(0xFF2DB59D);
const _lilac = Color(0xFFB9A2F5);

void reloadMoney(WidgetRef ref) => ref.reload([_fin, '/r/transactions', '/finance/report', '/finance/report?range=week', '/finance/report?range=month', '/finance/report?range=year', '/home', '/r/bills', '/r/savings', _accs]);
Map? _cat(List cats, dynamic id) => cats.where((c) => c['id'] == id).firstOrNull;

/// Accounts for "from cash" labels; empty when the accounts feature is off.
List _accounts(WidgetRef ref) => ref.on('money.accounts') ? ((ref.watch(getProvider(_accs)).value as Map?)?['accounts'] as List? ?? const []) : const [];
String? _accName(List accs, dynamic id) => accs.where((a) => a['id'] == id).map((a) => walletName(a)).firstOrNull;

/// Known wallet names read in Bangla; anything the person typed stays as typed.
String walletName(Map a) => switch ((a['name'] as String).toLowerCase()) {
      'cash' => t('Cash', 'নগদ'), 'bkash' => t('bKash', 'বিকাশ'), 'nagad' => t('Nagad', 'নগদ (মোবাইল)'), 'rocket' => t('Rocket', 'রকেট'),
      'bank (dbbl)' => t('Dutch-Bangla Bank', 'ডাচ-বাংলা ব্যাংক'), _ => a['name'] as String,
    };

class IconDot extends StatelessWidget {
  const IconDot(this.icon, this.color, {super.key, this.size = 44, this.square = false});
  final IconData icon;
  final Color color;
  final double size;
  final bool square;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size,
      decoration: BoxDecoration(color: color.withValues(alpha: .14), shape: square ? BoxShape.rectangle : BoxShape.circle, borderRadius: square ? BorderRadius.circular(size * .3) : null),
      child: Icon(icon, size: size * .45, color: color));
}

LinearGradient brandGradient(Ds ds) => LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color.lerp(ds.primary, Colors.white, .12)!, ds.primary, Color.lerp(ds.primary, ds.deep, .25)!]);

/// One transaction line (Figma 56/58): tinted icon, title, "today · cash", signed amount.
class TxLine extends StatelessWidget {
  const TxLine(this.x, this.cats, this.accs, {super.key, this.showDay = true, this.onTap});
  final Map x;
  final List cats, accs;
  final bool showDay;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final type = x['type'] as String;
    final c = _cat(cats, x['categoryId']);
    final income = type == 'INCOME', transfer = type == 'TRANSFER';
    final title = (x['note'] ?? '').toString().isNotEmpty ? x['note'] as String : transfer ? t('Transfer', 'স্থানান্তর') : c == null ? (income ? t('Income', 'আয়') : t('Expense', 'খরচ')) : lx(c['name']);
    final wallet = transfer ? [_accName(accs, x['accountId']), _accName(accs, x['toAccountId'])].nonNulls.join(' → ') : _accName(accs, x['accountId']);
    final sub = [if (showDay) relDay(parseDay(x['date'])!), ?wallet, if (wallet == null && c != null && !showDay) lx(c['name'])].join(' · ');
    final tint = transfer ? ds.brand : income && c?['color'] == null ? _teal : catColor(context, c);
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(12), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
      IconDot(transfer ? LucideIcons.arrowLeftRight : income ? LucideIcons.coins : ownIcon(c?['icon']), tint), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.titleS, max: 1),
        if (sub.isNotEmpty) Tx(sub, (ty) => ty.caption, color: ds.text2, max: 1),
      ])),
      Tx('${income ? '+' : transfer ? '' : '–'}${taka(x['amount'])}', (ty) => ty.titleS, color: income ? _teal : ds.text),
    ])));
  }
}

// ---- Figma 56: money home ------------------------------------------------------------------------------------------

class FinanceScreen extends ConsumerWidget {
  const FinanceScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final cats = s['categories'] as List;
        final accs = _accounts(ref);
        final spent = num0(s['expense']), income = num0(s['income']);
        final budget = s['budget'] as Map?;
        final planned = num0(budget?['planned']);
        final ym = s['month'] as String;
        final now = DateTime.now();
        final daysLeft = math.max(1, DateTime(int.parse(ym.substring(0, 4)), int.parse(ym.substring(5, 7)) + 1, 0).day - now.day + 1);
        final perDay = planned > spent ? ((planned - spent) / daysLeft / 10).floor() * 10 : 0;
        final recent = (s['recent'] as List).take(4).toList();
        final quick = [
          (LucideIcons.receipt, t('Expense', 'খরচ'), '/finance/add'), (LucideIcons.shoppingCart, t('Bazaar', 'বাজার'), '/finance/shopping'),
          (LucideIcons.calendarDays, t('Bills', 'বিল'), '/finance/bills'), (LucideIcons.coins, t('Savings', 'সঞ্চয়'), '/finance/savings'),
        ];
        Widget glass(IconData icon, String label, num v, VoidCallback onTap) => Expanded(child: Material(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(16),
            child: InkWell(borderRadius: BorderRadius.circular(16), onTap: onTap, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), child: Row(children: [
              Icon(icon, size: 20, color: Colors.white), gap8,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(label, (ty) => ty.caption, color: Colors.white70),
                FittedBox(fit: BoxFit.scaleDown, child: Tx(taka(v), (ty) => ty.titleS, color: Colors.white)),
              ])),
            ])))));
        return Screen(onRefresh: () => ref.refresh(getProvider(_fin).future), top: Row(children: [
          Expanded(child: Tx(t('Money', 'টাকা'), (ty) => ty.display)),
          CircleBtn(LucideIcons.calendar, size: 40, label: t('Report', 'রিপোর্ট'), onTap: () => context.push('/finance/reports')), gap8,
          UiKey('finance.add', child: CircleBtn(LucideIcons.plus, size: 40, onTap: () => context.push('/finance/add'))),
        ]), children: [
          Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(gradient: brandGradient(ds), borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Left this month', 'এই মাসে বাকি'), (ty) => ty.bodyS, color: Colors.white70), gap4,
            Tx(taka(income - spent).replaceFirst('৳ ', '৳'), (ty) => ty.display.copyWith(fontSize: 40), color: Colors.white), gap16,
            Row(children: [
              glass(LucideIcons.arrowRight, t('Income', 'আয়'), income, () => context.push('/finance/transactions?type=INCOME')), gap12,
              glass(LucideIcons.receipt, t('Expense', 'খরচ'), spent, () => context.push('/finance/transactions?type=EXPENSE')),
            ]),
          ])),
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            for (final q in quick) InkWell(borderRadius: BorderRadius.circular(16), onTap: () => context.push(q.$3), child: SizedBox(width: 72, child: Column(children: [
              Container(width: 56, height: 56, decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(16)), child: Icon(q.$1, color: ds.brand, size: 24)), gap8,
              Tx(q.$2, (ty) => ty.caption, align: TextAlign.center),
            ]))),
          ]),
          Box(onTap: () => context.push(budget == null ? '/finance/budget-setup' : '/finance/budget'), child: budget == null
              ? Row(children: [IconDot(LucideIcons.chartPie, ds.brand), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Monthly budget', 'মাসিক বাজেট'), (ty) => ty.titleS), Tx(t('Plan the month in one minute.', 'এক মিনিটে মাসের পরিকল্পনা করুন।'), (ty) => ty.caption, color: ds.text2)])), Icon(LucideIcons.chevronRight, color: ds.icon)])
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Expanded(child: Tx(t('Monthly budget', 'মাসিক বাজেট'), (ty) => ty.titleS)), Tx('${taka(spent)} / ${taka(planned)}', (ty) => ty.caption, color: ds.text2)]), gap12,
                  Bar(planned > 0 ? spent / planned : 0, h: 8, color: spent > planned ? Ds.danger : null), gap8,
                  Tx(spent >= planned ? t('Budget used up. Go gently for the rest of the month.', 'বাজেট শেষ। মাসের বাকি দিন একটু সাবধানে চলুন।')
                      : t('You can spend ${taka(perDay)} a day for $daysLeft days', '${n(daysLeft)} দিনে দিনপ্রতি ${taka(perDay)} খরচ করতে পারবেন'), (ty) => ty.caption, color: ds.text2),
                ])),
          Row(children: [
            Expanded(child: Tx(t('Recent', 'সাম্প্রতিক'), (ty) => ty.titleM)),
            InkWell(onTap: () => context.push('/finance/transactions'), child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('See all', 'সব দেখুন'), (ty) => ty.caption, color: ds.text2))),
          ]),
          if (recent.isEmpty) Empty(t('No spending noted yet', 'এখনো কোনো খরচ লেখা হয়নি'), t('Tap + to note your first expense.', 'প্রথম খরচ লিখতে + চাপুন।'), icon: LucideIcons.wallet)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final x in recent) TxLine(x, cats, accs)])),
          Tx(t('More', 'আরও'), (ty) => ty.titleS),
          const MoneyMoreGrid(),
        ]);
      });
}

// ---- Figma 57: add expense / income / transfer with a keypad --------------------------------------------------------

class AddMoneyScreen extends ConsumerStatefulWidget {
  const AddMoneyScreen({super.key, this.type});
  final String? type;
  @override
  ConsumerState<AddMoneyScreen> createState() => _AddMoneyState();
}

class _AddMoneyState extends ConsumerState<AddMoneyScreen> {
  static const types = ['EXPENSE', 'INCOME', 'TRANSFER'];
  late int tab = math.max(0, types.indexOf(widget.type ?? 'EXPENSE'));
  String amount = '';
  String? cat, from, to;
  final note = TextEditingController();
  bool busy = false, picked = false;
  Timer? _guess;

  @override
  void dispose() { _guess?.cancel(); super.dispose(); }

  /// "চা-নাস্তা" in the note picks the matching category, unless the person already chose one.
  void guess(String text) {
    _guess?.cancel();
    if (picked || text.trim().length < 2 || !ref.on('money.ownLists')) return;
    _guess = Timer(const Duration(milliseconds: 500), () async {
      try {
        final r = await ref.api.post('/finance/categories/guess', {'text': text, 'type': types[tab]}) as Map;
        if (mounted && !picked && r['categoryId'] != null) setState(() => cat = r['categoryId'] as String);
      } catch (_) {/* a guess is optional */}
    });
  }

  void key(String k) => setState(() {
        HapticFeedback.selectionClick();
        if (k == '<') { if (amount.isNotEmpty) amount = amount.substring(0, amount.length - 1); return; }
        if (k == '.' && (amount.contains('.') || amount.isEmpty)) return;
        if (amount.contains('.') && amount.split('.')[1].length >= 2) return;
        if (amount.replaceAll('.', '').length >= 9) return;
        if (amount == '0' && k != '.') amount = '';
        amount += k;
      });

  Future<void> pickWallet(List accs, bool isTo) async {
    final id = await sheet<String>(context, title: isTo ? t('To', 'যেখানে যাবে') : t('From', 'যেখান থেকে'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final a in accs) RowTile(walletName(a), icon: accountIcon(a['kind']), sub: taka(a['balance']), onTap: () => Navigator.pop(c, a['id'] as String)),
        ])));
    if (id != null) setState(() => isTo ? to = id : from = id);
  }

  Future<void> save(List accs) async {
    final v = num.tryParse(amount);
    if (v == null || v <= 0) return toast(context, t('Enter an amount.', 'পরিমাণ লিখুন।'));
    final type = types[tab];
    if (type == 'TRANSFER' && (from == null || to == null || from == to)) return toast(context, t('Pick two different wallets.', 'দুটি ভিন্ন ওয়ালেট বাছুন।'));
    setState(() => busy = true);
    final text = note.text.trim();
    final ok = await attempt(context, () => type == 'TRANSFER'
        ? ref.api.post('/finance/transfer', {'from': from, 'to': to, 'amount': v, if (text.isNotEmpty) 'note': text})
        : ref.api.post('/r/transactions', {'type': type, 'amount': v, 'categoryId': cat, 'note': text.isEmpty ? null : text, 'date': today(), 'accountId': from}));
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { reloadMoney(ref); reloadMoney2(ref); context.pop(); toast(context, t('Saved', 'সেভ হয়েছে')); }
  }

  @override
  Widget build(BuildContext context) => Load(_fin, (s) {
        final ds = context.ds;
        final accs = _accounts(ref);
        if (accs.isNotEmpty) { from ??= accs.first['id']; if (accs.length > 1) to ??= accs[1]['id']; }
        final type = types[tab];
        final cats = (s['categories'] as List).where((x) => x['type'] == (type == 'INCOME' ? 'INCOME' : 'EXPENSE')).toList();
        final shown = amount.isEmpty ? '0' : amount;
        final fromName = _accName(accs, from);
        Widget walletLink(String label, VoidCallback onTap) => InkWell(onTap: onTap, borderRadius: BorderRadius.circular(8), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            child: Row(mainAxisSize: MainAxisSize.min, children: [Tx(label, (ty) => ty.bodyS, color: ds.text2), const SizedBox(width: 2), Icon(LucideIcons.chevronDown, size: 14, color: ds.text2)])));
        final keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '<'];
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
            CircleBtn(LucideIcons.x, size: 40, bg: ds.surface, onTap: () => context.pop()),
            Expanded(child: Tx([t('Add expense', 'খরচ যোগ'), t('Add income', 'আয় যোগ'), t('Move money', 'টাকা স্থানান্তর')][tab], (ty) => ty.titleS, align: TextAlign.center)),
            const SizedBox(width: 40),
          ]))),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 8), children: [
            SoftTabs([t('Expense', 'খরচ'), t('Income', 'আয়'), if (accs.length > 1) t('Transfer', 'স্থানান্তর')], index: tab, onChanged: (i) => setState(() { tab = i; cat = null; picked = false; })),
            const SizedBox(height: 28),
            Center(child: FittedBox(fit: BoxFit.scaleDown, child: Tx('৳${n(shown)}', (ty) => ty.number.copyWith(fontSize: 60)))),
            gap4,
            Center(child: type == 'TRANSFER'
                ? Row(mainAxisSize: MainAxisSize.min, children: [walletLink(fromName ?? '—', () => pickWallet(accs, false)), Icon(LucideIcons.arrowRight, size: 14, color: ds.text2), walletLink(_accName(accs, to) ?? '—', () => pickWallet(accs, true))])
                : fromName == null ? const SizedBox.shrink() : walletLink(type == 'INCOME' ? t('Into $fromName', '$fromName-এ') : t('From $fromName', '$fromName থেকে'), () => pickWallet(accs, false))),
            gap24,
            if (type != 'TRANSFER') ...[
              CategoryChips(cats: cats, value: cat, type: type == 'INCOME' ? 'INCOME' : 'EXPENSE', onChanged: (id) => setState(() { cat = id; picked = true; })),
              gap16,
            ],
            Container(height: 48, padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(14)), child: Row(children: [
              Icon(LucideIcons.pencil, size: 16, color: ds.text2), gap8,
              Expanded(child: TextField(controller: note, onChanged: guess, style: context.ty.bodyM, decoration: InputDecoration(isDense: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none,
                  hintText: t('Add a note (optional)', 'নোট যোগ করুন (ঐচ্ছিক)'), hintStyle: context.ty.bodyS))),
            ])),
            gap12,
            GridView.count(crossAxisCount: 3, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), mainAxisSpacing: 8, crossAxisSpacing: 8, childAspectRatio: 2.1, children: [
              for (final k in keys) Material(color: ds.surface, borderRadius: BorderRadius.circular(14), child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () => key(k), onLongPress: k == '<' ? () => setState(() => amount = '') : null,
                  child: Center(child: k == '<' ? Icon(LucideIcons.delete, color: ds.text, size: 22, semanticLabel: t('Delete', 'মুছুন')) : Tx(k == '.' ? '.' : n(k), (ty) => ty.titleM)))),
            ]),
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: () => save(accs))),
        ])))));
      });
}

// ---- Figma 58: transactions ----------------------------------------------------------------------------------------

class TransactionsScreen extends ConsumerStatefulWidget {
  const TransactionsScreen({super.key, this.type});
  final String? type;
  @override
  ConsumerState<TransactionsScreen> createState() => _TxState();
}

class _TxState extends ConsumerState<TransactionsScreen> {
  late int filter = widget.type == 'EXPENSE' ? 1 : widget.type == 'INCOME' ? 2 : 0;
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  bool searching = false;
  final q = TextEditingController();

  String get path {
    final end = DateTime(month.year, month.month + 1, 0);
    return '/r/transactions?from=${ymd(month)}&to=${ymd(end)}';
  }

  Future<void> pickMonth() async {
    final now = DateTime.now();
    final m = await sheet<DateTime>(context, title: t('Month', 'মাস'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (var i = 0; i < 6; i++) () {
            final d = DateTime(now.year, now.month - i);
            return RowTile('${monthName(d.month)} ${n(d.year)}', icon: LucideIcons.calendar, trail: d == month ? Icon(LucideIcons.check, color: context.ds.brand) : null, onTap: () => Navigator.pop(c, d));
          }(),
        ])));
    if (m != null) setState(() => month = m);
  }

  Future<void> open(Map x) async {
    if (!await confirm(context, t('Delete this entry?', 'এই হিসাবটি মুছবেন?'), '${x['note'] ?? ''} ${taka(x['amount'])}', t('Delete', 'মুছুন'), danger: true)) return;
    if (!mounted) return;
    await attempt(context, () => ref.api.delete('/r/transactions/${x['id']}'));
    ref.invalidate(getProvider(path));
    reloadMoney(ref);
  }

  @override
  Widget build(BuildContext context) => Load(_fin, (s) => Load(path, (rows) {
        final ds = context.ds;
        final cats = s['categories'] as List;
        final accs = _accounts(ref);
        final text = q.text.trim().toLowerCase();
        final list = (rows as List).where((x) => filter == 0 || x['type'] == (filter == 1 ? 'EXPENSE' : 'INCOME')).where((x) {
          if (text.isEmpty) return true;
          final c = _cat(cats, x['categoryId']);
          return '${x['note'] ?? ''} ${c == null ? '' : lx(c['name'])} ${x['amount']}'.toLowerCase().contains(text);
        }).toList();
        final groups = <String, List>{};
        for (final x in list) { groups.putIfAbsent(x['date'], () => []).add(x); }
        final todayD = DateTime.now();
        String dayHead(String d) {
          final dt = parseDay(d)!;
          final rel = relDay(dt);
          final full = '${n(dt.day)} ${monthName(dt.month)}';
          return DateTime(todayD.year, todayD.month, todayD.day).difference(dt).inDays <= 1 ? '$rel, $full' : '${dayName(dt)}, $full';
        }
        return Screen(back: true, title: t('Transactions', 'লেনদেন'), actionIcon: searching ? LucideIcons.x : LucideIcons.search, onAction: () => setState(() { searching = !searching; if (!searching) q.clear(); }), children: [
          if (searching) Field(t('Search', 'খুঁজুন'), q, autofocus: true, hint: t('Rickshaw, bazaar…', 'রিকশা, বাজার…'), onChanged: (_) => setState(() {})),
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final (i, l) in [t('All', 'সব'), t('Expense', 'খরচ'), t('Income', 'আয়')].indexed) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(l, selected: filter == i, onTap: () => setState(() => filter = i))),
            Pill(monthName(month.month), icon: LucideIcons.chevronDown, onTap: pickMonth),
          ])),
          if (list.isEmpty) Empty(t('No transactions yet', 'এখনো কোনো লেনদেন নেই'), t('Note your first expense and start keeping track.', 'প্রথম খরচটা লিখে ফেলুন — হিসাব রাখা শুরু হোক।'), icon: LucideIcons.wallet, action: t('Note an expense', 'খরচ লিখুন'), onAction: () => context.push('/finance/add?type=EXPENSE')),
          for (final g in groups.entries) () {
            final net = g.value.fold<num>(0, (a, x) => a + (x['type'] == 'INCOME' ? num0(x['amount']) : x['type'] == 'EXPENSE' ? -num0(x['amount']) : 0));
            return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 8), child: Row(children: [
                Expanded(child: Tx(dayHead(g.key), (ty) => ty.caption, color: ds.text2)),
                Tx('${net >= 0 ? '+' : '–'}${taka(net.abs())}', (ty) => ty.caption, color: ds.text2),
              ])),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [for (final x in g.value) TxLine(x, cats, accs, showDay: false, onTap: () => open(x))])),
            ]);
          }(),
        ]);
      }));
}

// ---- Figma 59: budget ----------------------------------------------------------------------------------------------

class _Ring extends StatelessWidget {
  const _Ring(this.value, this.label);
  static const size = 96.0;
  final double value;
  final String label;
  @override
  Widget build(BuildContext context) => SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
        SizedBox.expand(child: CircularProgressIndicator(value: value.clamp(0, 1).toDouble(), strokeWidth: size * .11, color: value > 1 ? Ds.danger : context.ds.primary, backgroundColor: context.ds.primarySoft, strokeCap: StrokeCap.round)),
        Tx(label, (ty) => ty.titleM),
      ]));
}

class BudgetScreen extends ConsumerWidget {
  const BudgetScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final b = s['budget'] as Map?;
        if (b == null) return const BudgetSetupScreen();
        final cats = s['categories'] as List;
        final lines = b['lines'] as List;
        final planned = num0(b['planned']), spent = num0(s['expense']);
        final ym = s['month'] as String;
        final pct = planned > 0 ? spent / planned : 0.0;
        return Screen(back: true, title: t('Budget', 'বাজেট'), actionIcon: LucideIcons.pencil, onAction: () => context.push('/finance/budget-setup'), children: [
          Box(child: Row(children: [
            _Ring(pct.toDouble(), '${n((pct * 100).round())}%'), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('${monthName(int.parse(ym.substring(5, 7)))} budget', '${monthName(int.parse(ym.substring(5, 7)))} বাজেট'), (ty) => ty.bodyS, color: ds.text2),
              FittedBox(fit: BoxFit.scaleDown, child: Tx(taka(spent).replaceFirst('৳ ', '৳'), (ty) => ty.display.copyWith(fontSize: 32))),
              Tx(t('of ${taka(planned)}', '${taka(planned)} এর মধ্যে'), (ty) => ty.caption, color: ds.text2),
            ])),
          ])),
          Tx(t('By category', 'খাত অনুযায়ী'), (ty) => ty.titleM),
          for (final l in lines) () {
            final c = _cat(cats, l['categoryId']);
            final p = (l['percent'] as num) / 100;
            return Box(onTap: () => context.push('/finance/transactions?type=EXPENSE'), child: Column(children: [
              Row(children: [
                IconDot(ownIcon(c?['icon']), catColor(context, c), size: 36), gap12,
                Expanded(child: Tx(lx(c?['name'] ?? ''), (ty) => ty.titleS, max: 1)),
                Tx('${taka(l['spent'])} / ${taka(l['planned'])}', (ty) => ty.caption, color: p >= .9 ? _orange : ds.text2),
              ]),
              gap12,
              Bar(p, h: 6, color: p > 1 ? Ds.danger : p >= .9 ? _orange : ds.primary),
            ]));
          }(),
        ]);
      });
}

// ---- Figma 60: bills & EMI -----------------------------------------------------------------------------------------

DateTime nextDue(Map b) {
  final now = DateTime.now();
  final day = (b['dueDay'] as num).toInt();
  return b['paid'] == true ? DateTime(now.year, now.month + 1, day) : DateTime(now.year, now.month, day);
}

IconData billIcon(Map b) => switch (b['icon']) {
      'zap' => LucideIcons.zap, 'globe' => LucideIcons.globe, 'smartphone' => LucideIcons.smartphone, 'flame' => LucideIcons.flame, 'droplet' => LucideIcons.droplet,
      'tv' => LucideIcons.tv, 'graduation' => LucideIcons.graduationCap, 'car' => LucideIcons.car, null => b['kind'] == 'EMI' ? LucideIcons.creditCard : LucideIcons.receipt, _ => ic(b['icon']),
    };

class BillsScreen extends ConsumerStatefulWidget {
  const BillsScreen({super.key});
  @override
  ConsumerState<BillsScreen> createState() => _BillsState();
}

class _BillsState extends ConsumerState<BillsScreen> {
  int tab = 0;

  void open(Map b) => sheet(context, title: b['title'], (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (b['paid'] != true) ...[
          Btn(t('Paid, and note it as an expense', 'পরিশোধ করেছি, খরচ হিসেবেও লিখুন'), onTap: () => pay(c, b, log: true)), gap8,
          Btn(t('Mark as paid only', 'শুধু পরিশোধিত চিহ্ন দিন'), kind: BtnKind.soft, onTap: () => pay(c, b)), gap8,
        ] else ...[
          Btn(t('Not paid yet (undo)', 'এখনো দেওয়া হয়নি (ফেরান)'), kind: BtnKind.soft, onTap: () => pay(c, b, undo: true)), gap8,
        ],
        Btn(t('Edit bill', 'বিল সম্পাদনা'), kind: BtnKind.secondary, onTap: () { Navigator.pop(c); context.push('/finance/bill?id=${b['id']}'); }),
      ])));

  Future<void> pay(BuildContext c, Map b, {bool log = false, bool undo = false}) async {
    Navigator.pop(c);
    await attempt(context, () => ref.api.post('/finance/bills/${b['id']}/pay', {'log': log, 'undo': undo}));
    reloadMoney(ref);
  }

  @override
  Widget build(BuildContext context) => Load(_fin, (s) {
        final ds = context.ds;
        final bills = (s['bills'] as List).cast<Map>();
        final now = DateTime.now();
        final today0 = DateTime(now.year, now.month, now.day);
        int inDays(Map b) => nextDue(b).difference(today0).inDays;
        final upcoming = [...bills]..sort((a, b) => inDays(a).compareTo(inDays(b)));
        final paid = bills.where((b) => b['paid'] == true).toList();
        final soon = bills.where((b) => b['paid'] != true && inDays(b) <= 3).toList();
        final soonSum = soon.fold<num>(0, (a, b) => a + num0(b['amount']));
        final overdue = soon.where((b) => inDays(b) < 0).length;
        final list = tab == 0 ? upcoming : paid;
        return Screen(back: true, title: t('Bills and EMI', 'বিল ও কিস্তি'), actionIcon: LucideIcons.plus, onAction: () => context.push('/finance/bill'), children: [
          if (soon.isNotEmpty) Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: _orange.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)), child: Row(children: [
            Container(width: 44, height: 44, decoration: const BoxDecoration(color: _orange, shape: BoxShape.circle), child: const Icon(LucideIcons.bell, color: Colors.white, size: 20)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(overdue > 0 ? t('$overdue bills are past their date', '${n(overdue)}টি বিলের তারিখ পেরিয়ে গেছে') : t('${soon.length} bills in the next 3 days', '৩ দিনের মধ্যে ${n(soon.length)}টি বিল'), (ty) => ty.titleS, color: const Color(0xFFC2410C)),
              Tx(t('Total ${taka(soonSum)}', 'মোট ${taka(soonSum)}'), (ty) => ty.caption, color: const Color(0xFFC2410C)),
            ])),
          ])),
          SoftTabs([t('Coming up', 'আসছে'), t('Paid', 'পরিশোধিত')], index: tab, onChanged: (i) => setState(() => tab = i)),
          if (list.isEmpty) Empty(tab == 0 ? t('No bills yet', 'এখনো কোনো বিল নেই') : t('Nothing paid this month', 'এ মাসে কিছু পরিশোধ হয়নি'),
              tab == 0 ? t('Add rent, internet or an instalment and we will remind you.', 'ভাড়া, ইন্টারনেট বা কিস্তি যোগ করুন, আমরা মনে করিয়ে দেব।') : t('Tap a bill to mark it paid.', 'পরিশোধিত চিহ্ন দিতে বিলে চাপুন।'), icon: LucideIcons.receipt),
          for (final b in list) () {
            final d = inDays(b), due = nextDue(b);
            final emi = b['kind'] == 'EMI' && b['installments'] != null;
            final total = emi ? (b['installments'] as num).toInt() : 0, done = (b['paidCount'] as num? ?? 0).toInt();
            final sub = '${n(due.day)} ${monthName(due.month)} · ${emi ? '${n(done)}/${n(total)}' : t('every month', 'প্রতি মাসে')}';
            final pillC = tab == 1 ? _teal : d < 0 ? Ds.danger : d <= 3 ? _orange : ds.text2;
            final pillT = tab == 1 ? t('Paid', 'পরিশোধিত') : d < 0 ? t('${-d} days late', '${n(-d)} দিন দেরি') : d == 0 ? t('Today', 'আজ') : t('$d days', '${n(d)} দিন');
            return Box(onTap: () => open(b), child: Column(children: [
              Row(children: [
                IconDot(billIcon(b), ds.brand), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(b['title'], (ty) => ty.titleS, max: 1), Tx(sub, (ty) => ty.caption, color: ds.text2)])),
                Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Tx(taka(b['amount']), (ty) => ty.titleS), gap4,
                  Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: pillC.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)), child: Tx(pillT, (ty) => ty.caption, color: pillC)),
                ]),
              ]),
              if (emi) ...[gap12, Bar(total == 0 ? 0 : done / total, h: 6)],
            ]));
          }(),
        ]);
      });
}

// ---- Figma 61: shopping list ---------------------------------------------------------------------------------------

Future<void> editItem(BuildContext context, WidgetRef ref, [Map? x]) => editShoppingItem(context, ref, row: x);

class ShoppingScreen extends ConsumerStatefulWidget {
  const ShoppingScreen({super.key});
  @override
  ConsumerState<ShoppingScreen> createState() => _ShoppingState();
}

class _ShoppingState extends ConsumerState<ShoppingScreen> {
  final add = TextEditingController();

  Future<void> quickAdd() async {
    final v = add.text.trim();
    if (v.isEmpty) return;
    add.clear();
    setState(() {});
    await attempt(context, () => ref.api.post('/r/shopping', {'title': v, 'group': 'bz_other'}));
    ref.reload(['/r/shopping']);
  }

  String amountOf(Map x, List units) => [if (x['qty'] != null) n('${x['qty']}'), if ((x['unit'] as String? ?? '').isNotEmpty) unitName(units, x['unit'] as String)].join(' ');

  @override
  Widget build(BuildContext context) => Load('/r/shopping', (rows) {
        final ds = context.ds;
        final list = rows as List;
        final bought = list.where((x) => x['done'] == true).toList();
        final total = list.fold<num>(0, (a, x) => a + num0(x['price']));
        final groups = ((ref.watch(getProvider('$catsPath?kind=BAZAR')).value as Map?)?['categories'] as List?) ?? const [];
        final units = ((ref.watch(getProvider(itemsPath)).value as Map?)?['units'] as List?) ?? const [];
        final byGroup = <String, List>{};
        for (final x in list) { (byGroup[groupId(x['group'])] ??= []).add(x); }
        final order = [for (final g in groups) if (byGroup.containsKey(g['id'])) g['id'] as String, for (final k in byGroup.keys) if (!groups.any((g) => g['id'] == k)) k];
        String groupName(String id) { final g = groups.where((g) => g['id'] == id).firstOrNull; return g == null ? t('Other', 'অন্যান্য') : lx(g['name']); }
        Future<void> toggle(Map x) async { await attempt(context, () => ref.api.patch('/r/shopping/${x['id']}', {'done': x['done'] != true})); ref.reload(['/r/shopping']); }
        return Screen(back: true, title: t('Shopping list', 'বাজারের তালিকা'), actionIcon: LucideIcons.share2, onAction: () async {
          await Clipboard.setData(ClipboardData(text: [for (final x in list) '${x['done'] == true ? '✓' : '•'} ${x['title']}${amountOf(x, units).isEmpty ? '' : ', ${amountOf(x, units)}'}'].join('\n')));
          if (context.mounted) toast(context, t('List copied. Paste it in any chat.', 'তালিকা কপি হয়েছে। যেকোনো চ্যাটে পেস্ট করুন।'));
        }, bottom: [
          Btn(t('Save as an expense', 'খরচ হিসেবে সেভ করুন'), onTap: bought.isEmpty ? null : () async {
            final spent = bought.fold<num>(0, (a, x) => a + num0(x['price']));
            if (!await confirm(context, t('Save as an expense?', 'খরচ হিসেবে সেভ করবেন?'), t('${bought.length} bought items will be cleared and ${taka(spent)} noted as a bazaar expense.', '${n(bought.length)}টি কেনা জিনিস তালিকা থেকে সরবে এবং ${taka(spent)} বাজার খরচ হিসেবে লেখা হবে।'), t('Save', 'সেভ করুন'))) return;
            if (!context.mounted) return;
            await attempt(context, () async {
              if (spent > 0) await ref.api.post('/r/transactions', {'type': 'EXPENSE', 'amount': spent, 'categoryId': 'cat_food_bazar', 'note': t('Bazaar', 'বাজার'), 'date': today()});
              for (final x in bought) { await ref.api.delete('/r/shopping/${x['id']}'); }
            });
            ref.reload(['/r/shopping']); reloadMoney(ref);
          }),
        ], children: [
          Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Estimated cost', 'আনুমানিক খরচ'), (ty) => ty.bodyS, color: ds.text2),
              Tx(taka(total).replaceFirst('৳ ', '৳'), (ty) => ty.display.copyWith(fontSize: 30), color: ds.brand),
            ])),
            Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)), child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(LucideIcons.check, size: 14, color: ds.brand), const SizedBox(width: 4),
              Tx(t('${bought.length}/${list.length} bought', '${n(bought.length)}/${n(list.length)} কেনা'), (ty) => ty.caption, color: ds.brand),
            ])),
          ])),
          Container(height: 50, padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(16)), child: Row(children: [
            InkWell(onTap: () => add.text.trim().isEmpty ? editItem(context, ref) : quickAdd(), child: Icon(LucideIcons.plus, size: 20, color: ds.brand)), gap8,
            Expanded(child: TextField(controller: add, onChanged: (_) => setState(() {}), onSubmitted: (_) => quickAdd(), textInputAction: TextInputAction.done, style: context.ty.bodyM,
                decoration: InputDecoration(isDense: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, hintText: t('Add an item…', 'জিনিস যোগ করুন…'), hintStyle: context.ty.bodyM.copyWith(color: ds.text2)))),
            if (add.text.trim().isNotEmpty) InkWell(onTap: () { final v = add.text.trim(); add.clear(); setState(() {}); editShoppingItem(context, ref, name: v); },
                child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('Unit and price', 'একক ও দাম'), (ty) => ty.caption, color: ds.brand))),
          ])),
          ItemSuggest(query: add.text, onPicked: () { add.clear(); setState(() {}); }),
          if (list.isEmpty) Empty(t('Your list is empty', 'আপনার তালিকা খালি'), t('Add the first thing you need.', 'প্রথম দরকারি জিনিসটি যোগ করুন।'), icon: LucideIcons.shoppingCart)
          else for (final gid in order) ...[
            if (order.length > 1) Padding(padding: const EdgeInsets.only(left: 4), child: Tx(groupName(gid), (ty) => ty.caption, color: ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), child: Column(children: [
              for (final x in byGroup[gid]!) InkWell(onTap: () => toggle(x), onLongPress: () => editItem(context, ref, x), borderRadius: BorderRadius.circular(12),
                  child: Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10), child: Row(children: [
                    CheckDot(x['done'] == true, size: 24, square: true), gap12,
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Tx(x['title'], (ty) => ty.titleS.copyWith(decoration: x['done'] == true ? TextDecoration.lineThrough : null, decorationColor: ds.disabled), color: x['done'] == true ? ds.disabled : null),
                      if (amountOf(x, units).isNotEmpty) Tx(amountOf(x, units), (ty) => ty.caption, color: ds.text2),
                    ])),
                    InkWell(onTap: () => editItem(context, ref, x), child: Padding(padding: const EdgeInsets.all(4), child: Tx(x['price'] == null ? t('+ price', '+ দাম') : taka(x['price']), (ty) => ty.caption, color: x['done'] == true ? ds.disabled : ds.text2))),
                  ]))),
            ])),
          ],
          if (ref.on('money.ownLists')) Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            InkWell(onTap: () => context.push('/finance/items'), child: Padding(padding: const EdgeInsets.all(6), child: Tx(t('My items', 'আমার জিনিস'), (ty) => ty.caption, color: ds.brand))),
            Tx('·', (ty) => ty.caption, color: ds.text2),
            InkWell(onTap: () => context.push('/finance/categories?tab=BAZAR'), child: Padding(padding: const EdgeInsets.all(6), child: Tx(t('Groups', 'ভাগ'), (ty) => ty.caption, color: ds.brand))),
          ]),
          if (list.isNotEmpty) Center(child: InkWell(onTap: () => context.push('/finance/market'), child: Padding(padding: const EdgeInsets.all(6),
              child: Tx(t('Market mode: big text for the bazaar', 'বাজার মোড: বাজারে বড় লেখায় দেখুন'), (ty) => ty.caption, color: ds.brand)))),
        ]);
      });
}

// ---- Figma 62: savings ---------------------------------------------------------------------------------------------

IconData goalIcon(String? k) => switch (k) {
      'shield' => LucideIcons.shield, 'gift' => LucideIcons.gift, 'tablet' || 'laptop' => LucideIcons.tabletSmartphone, 'house' || 'home' => LucideIcons.house,
      'plane' => LucideIcons.plane, 'graduation' => LucideIcons.graduationCap, 'heart' => LucideIcons.heart, _ => LucideIcons.piggyBank,
    };

class SavingsScreen extends ConsumerWidget {
  const SavingsScreen({super.key});
  static const _icons = ['shield', 'gift', 'laptop', 'house', 'plane', 'graduation', 'heart', 'piggy-bank'];

  Future<void> _edit(BuildContext context, WidgetRef ref, [Map? g]) async {
    final title = TextEditingController(text: g?['title'] ?? ''), target = TextEditingController(text: g == null ? '' : '${num0(g['target']).round()}');
    var icon = (g?['icon'] as String?) ?? 'piggy-bank';
    DateTime? by = g?['deadline'] == null ? null : parseDay((g!['deadline'] as String).substring(0, 10));
    final ok = await sheet<bool>(context, title: g == null ? t('New savings goal', 'নতুন সঞ্চয়ের লক্ষ্য') : t('Edit goal', 'লক্ষ্য সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Field(t('What are you saving for?', 'কীসের জন্য জমাচ্ছেন?'), title, hint: t('Eid shopping', 'ঈদের কেনাকাটা')), gap8,
            Field(t('Target (৳)', 'লক্ষ্যমাত্রা (৳)'), target, kb: TextInputType.number, hint: '10000'), gap12,
            Wrap(spacing: 8, runSpacing: 8, children: [for (final k in _icons) GestureDetector(onTap: () => set(() => icon = k), child: Container(width: 44, height: 44,
                decoration: BoxDecoration(color: icon == k ? context.ds.primary : context.ds.muted, shape: BoxShape.circle), child: Icon(goalIcon(k), size: 20, color: icon == k ? Colors.white : context.ds.icon)))]),
            gap12,
            RowTile(t('Target date', 'লক্ষ্যের তারিখ'), icon: LucideIcons.calendar, trailText: by == null ? t('None', 'নেই') : '${monthName(by!.month)} ${n(by!.year)}', onTap: () async {
              final now = DateTime.now();
              final d = await showDatePicker(context: c, firstDate: now, lastDate: DateTime(now.year + 10), initialDate: by ?? DateTime(now.year, now.month + 6));
              if (d != null) set(() => by = d);
            }),
            gap12,
            Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
            if (g != null) ...[gap8, Btn(t('Remove goal', 'লক্ষ্য মুছুন'), kind: BtnKind.danger, onTap: () async {
              Navigator.pop(c);
              if (!await confirm(context, t('Remove this goal?', 'এই লক্ষ্যটি মুছবেন?'), g['title'], t('Remove', 'মুছুন'), danger: true) || !context.mounted) return;
              await attempt(context, () => ref.api.delete('/r/savings/${g['id']}'));
              reloadMoney(ref);
            })],
          ]))));
    final tgt = num.tryParse(target.text.trim());
    if (ok != true || title.text.trim().isEmpty || tgt == null || !context.mounted) return;
    final body = {'title': title.text.trim(), 'target': tgt, 'icon': icon, 'deadline': by == null ? null : ymd(by!)};
    await attempt(context, () => g == null ? ref.api.post('/r/savings', {...body, 'saved': 0}) : ref.api.patch('/r/savings/${g['id']}', body));
    reloadMoney(ref);
  }

  Future<void> _deposit(BuildContext context, WidgetRef ref, Map g) async {
    final v = await askText(context, g['title'], t('Put money aside (৳)', 'টাকা রাখুন (৳)'), number: true, hint: '500');
    final add = num.tryParse(v ?? '');
    if (add == null || add <= 0 || !context.mounted) return;
    await attempt(context, () => ref.api.post('/finance/savings/${g['id']}/deposit', {'amount': add}));
    reloadMoney(ref);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_fin, (s) {
        final ds = context.ds;
        final goals = s['goals'] as List;
        final total = goals.fold<num>(0, (a, g) => a + num0(g['saved']));
        final colors = [ds.primary, _orange, _teal];
        return Screen(back: true, title: t('Savings', 'সঞ্চয়'), actionIcon: LucideIcons.plus, onAction: () => _edit(context, ref), children: [
          Container(height: 132, decoration: BoxDecoration(gradient: brandGradient(ds), borderRadius: BorderRadius.circular(24)), clipBehavior: Clip.antiAlias, child: Stack(children: [
            const Positioned(right: 4, bottom: -18, child: Companion(mood: 'joy', size: 130)),
            Padding(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
              Tx(t('Total saved', 'মোট সঞ্চয়'), (ty) => ty.bodyS, color: Colors.white70),
              Tx(taka(total).replaceFirst('৳ ', '৳'), (ty) => ty.display.copyWith(fontSize: 36), color: Colors.white),
              Tx(t('This month +${taka(s['savedThisMonth'] ?? 0)}', 'এ মাসে +${taka(s['savedThisMonth'] ?? 0)}'), (ty) => ty.caption, color: Colors.white),
            ])),
          ])),
          if (goals.isEmpty) Empty(t('No savings goal', 'কোনো সঞ্চয়ের লক্ষ্য নেই'), t('Eid, a tour or an emergency fund. Start with one goal.', 'ঈদ, ট্যুর বা জরুরি ফান্ড — একটা লক্ষ্য দিয়ে শুরু করুন।'), icon: LucideIcons.piggyBank),
          for (final (i, g) in goals.indexed) () {
            final c = colors[i % 3];
            final pct = (g['percent'] as num).clamp(0, 100);
            final dl = g['deadline'] == null ? null : parseDay((g['deadline'] as String).substring(0, 10));
            return Box(onTap: () => _edit(context, ref, g), child: Column(children: [
              Row(children: [
                IconDot(goalIcon(g['icon']), c == ds.primary ? ds.brand : c), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(g['title'], (ty) => ty.titleS, max: 1), Tx('${taka(g['saved'])} / ${taka(g['target'])}', (ty) => ty.caption, color: ds.text2)])),
                Tx('${n(pct)}%', (ty) => ty.titleS, color: c == ds.primary ? ds.brand : c),
              ]),
              gap12,
              Bar(pct / 100, h: 8, color: c),
              gap12,
              Row(children: [
                Expanded(child: Tx(dl == null ? t('No target date', 'তারিখ ঠিক করা নেই') : t('Target: ${monthName(dl.month)} ${dl.year}', 'লক্ষ্য: ${monthName(dl.month)} ${n(dl.year)}'), (ty) => ty.caption, color: ds.text2)),
                InkWell(onTap: () => _deposit(context, ref, g), child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('+ Put money aside', '+ টাকা রাখুন'), (ty) => ty.caption, color: ds.brand))),
              ]),
            ]));
          }(),
        ]);
      });
}

// ---- Figma 63: expense report --------------------------------------------------------------------------------------

class _Donut extends CustomPainter {
  _Donut(this.parts, this.track);
  final List<(double, Color)> parts;
  final Color track;
  @override
  void paint(Canvas canvas, Size size) {
    final stroke = size.width * .16;
    final rect = Rect.fromLTWH(stroke / 2, stroke / 2, size.width - stroke, size.height - stroke);
    final p = Paint()..style = PaintingStyle.stroke..strokeWidth = stroke;
    if (parts.isEmpty) { canvas.drawArc(rect, 0, math.pi * 2, false, p..color = track); return; }
    var a = -math.pi / 2;
    for (final (v, c) in parts) {
      final sweep = v * math.pi * 2;
      canvas.drawArc(rect, a + .03, math.max(0, sweep - .06), false, p..color = c);
      a += sweep;
    }
  }
  @override
  bool shouldRepaint(_Donut old) => true;
}

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});
  @override
  ConsumerState<ReportsScreen> createState() => _ReportsState();
}

class _ReportsState extends ConsumerState<ReportsScreen> {
  int tab = 1;
  static const ranges = ['week', 'month', 'year'];

  @override
  Widget build(BuildContext context) => Load(_fin, (s) => Load('/finance/report?range=${ranges[tab]}', (r) {
        final ds = context.ds;
        final cats = s['categories'] as List;
        final by = (r['byCategory'] as List);
        final colors = [ds.primary, _teal, _orange, _lilac, ds.track];
        final top = by.take(4).toList();
        final restPct = by.skip(4).fold<num>(0, (a, c) => a + (c['percent'] as num));
        final legend = [
          for (final (i, c) in top.indexed) (lx(_cat(cats, c['categoryId'])?['name'] ?? t('Other', 'অন্যান্য')), (c['percent'] as num), colors[i]),
          if (restPct > 0) (t('Other', 'অন্যান্য'), restPct, colors[4]),
        ];
        final total = num0(r['total']), prev = num0(r['prevTotal']);
        final List<double> bars;
        final List<String> labels;
        final String barsTitle;
        if (tab == 0) {
          final daily = r['daily'] as List;
          final mx = daily.fold<num>(1, (m, x) => math.max(m, num0(x['amount'])));
          bars = [for (final d in daily) num0(d['amount']) / mx];
          labels = [for (final d in daily) dayShort(parseDay(d['date'])!)];
          barsTitle = t('Last 7 days', 'গত ৭ দিন');
        } else {
          final ms = tab == 1 ? r['months'] as List : (r['year'] as List).skip(math.max(0, (r['year'] as List).length - 6)).toList();
          final mx = ms.fold<num>(1, (m, x) => math.max(m, num0(x['expense'])));
          bars = [for (final m in ms) num0(m['expense']) / mx];
          labels = [for (final m in ms) monthName(int.parse((m['month'] as String).substring(5))).characters.take(Lang.bn ? 4 : 3).toString()];
          barsTitle = tab == 1 ? t('Last 6 months', 'গত ৬ মাস') : t('This year', 'এ বছর');
        }
        final prevName = tab == 0 ? t('last week', 'গত সপ্তাহের') : tab == 1 ? () { final d = DateTime(DateTime.now().year, DateTime.now().month - 1); return Lang.bn ? '${monthName(d.month)}ের' : monthName(d.month); }() : t('last year', 'গত বছরের');
        final diff = total - prev;
        final note = prev <= 0 ? t('Keep noting every expense. The picture gets clearer each week.', 'প্রতিটি খরচ লিখে রাখুন। প্রতি সপ্তাহে ছবিটা আরও পরিষ্কার হবে।')
            : diff <= 0 ? t('${taka(-diff)} less than $prevName — great!', '$prevName চেয়ে ${taka(-diff)} কম খরচ — দারুণ!')
            : t('${taka(diff)} more than $prevName. One small cut helps.', '$prevName চেয়ে ${taka(diff)} বেশি খরচ। একটু কমালেই হবে।');
        return Screen(back: true, title: t('Expense report', 'খরচের রিপোর্ট'), actionIcon: LucideIcons.download, onAction: () => exportCsv(context, ref), children: [
          SoftTabs([t('Week', 'সপ্তাহ'), t('Month', 'মাস'), t('Year', 'বছর')], index: tab, onChanged: (i) => setState(() => tab = i)),
          Box(child: Row(children: [
            SizedBox.square(dimension: 132, child: CustomPaint(painter: _Donut([for (final l in legend) (l.$2 / 100, l.$3)], ds.track),
                child: Center(child: Padding(padding: const EdgeInsets.all(26), child: FittedBox(fit: BoxFit.scaleDown, child: Tx(taka(total), (ty) => ty.titleS)))))),
            gap16,
            Expanded(child: legend.isEmpty ? Tx(t('No spending yet', 'এখনো কোনো খরচ নেই'), (ty) => ty.bodyS) : Column(children: [
              for (final l in legend) Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(children: [
                Container(width: 10, height: 10, decoration: BoxDecoration(color: l.$3, borderRadius: BorderRadius.circular(3))), gap8,
                Expanded(child: Tx(l.$1, (ty) => ty.caption, max: 1)),
                Tx('${n(l.$2)}%', (ty) => ty.caption, color: ds.text2),
              ])),
            ])),
          ])),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(barsTitle, (ty) => ty.titleS), gap16,
            Bars(bars, labels, h: 76),
          ])),
          Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: _teal.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)), child: Row(children: [
            const SizedBox(width: 44, height: 44, child: Companion(mood: 'joy', size: 44, portrait: true)), gap12,
            Expanded(child: Tx(note, (ty) => ty.bodyS, color: ds.text)),
          ])),
        ]);
      }));
}

// ---- Figma 64: wallets ---------------------------------------------------------------------------------------------

String maskNumber(String? v) {
  if (v == null || v.length < 7) return v == null ? '' : n(v);
  return '${n(v.substring(0, 3))}••••${n(v.substring(v.length - 4))}';
}

class WalletsScreen extends ConsumerWidget {
  const WalletsScreen({super.key});

  Future<void> _edit(BuildContext context, WidgetRef ref, [Map? a]) async {
    const kinds = ['CASH', 'MOBILE', 'BANK', 'CARD'];
    var kind = (a?['kind'] as String?) ?? 'MOBILE';
    final name = TextEditingController(text: a?['name'] ?? ''), open = TextEditingController(), number = TextEditingController(text: a?['number'] ?? ''), note = TextEditingController(text: a?['note'] ?? '');
    final ok = await sheet<bool>(context, title: a == null ? t('New wallet', 'নতুন ওয়ালেট') : walletName(a), (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (a == null) ...[Chips([for (final k in kinds) accountKind(k)], isOn: (i) => kind == kinds[i], onTap: (i) => set(() => kind = kinds[i])), gap12],
          Field(t('Name', 'নাম'), name, hint: t('bKash', 'বিকাশ')), gap8,
          if (kind == 'MOBILE' || kind == 'BANK' || kind == 'CARD') ...[Field(t('Number (shown hidden)', 'নম্বর (লুকানো দেখাবে)'), number, kb: TextInputType.phone, hint: '01712345678'), gap8],
          Field(t('Short note', 'ছোট নোট'), note, hint: t('Savings account', 'সঞ্চয়ী হিসাব')), gap8,
          if (a == null) ...[Field(t('Balance now (৳)', 'এখনকার ব্যালেন্স (৳)'), open, kb: TextInputType.number), gap8],
          gap8,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
          if (a != null) ...[gap8, Btn(t('Hide this wallet', 'ওয়ালেটটি লুকান'), kind: BtnKind.danger, onTap: () async {
            Navigator.pop(c);
            if (!await confirm(context, t('Hide ${a['name']}?', '${walletName(a)} লুকাবেন?'), t('Old entries stay; the wallet is hidden.', 'পুরনো হিসাব থাকবে; ওয়ালেটটি লুকানো হবে।'), t('Hide', 'লুকান')) || !context.mounted) return;
            await attempt(context, () => ref.api.post('/finance/accounts/${a['id']}/archive'));
            reloadMoney2(ref);
          })],
        ]))));
    if (ok != true || name.text.trim().isEmpty || !context.mounted) return;
    final body = {'name': name.text.trim(), 'number': number.text.trim(), 'note': note.text.trim()};
    if (await attempt(context, () => a == null ? ref.api.post('/finance/accounts', {...body, 'kind': kind, 'opening': num.tryParse(open.text) ?? 0}) : ref.api.patch('/finance/accounts/${a['id']}', body))) reloadMoney2(ref);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_accs, (a) {
        final ds = context.ds;
        final list = a['accounts'] as List;
        Color tint(String? k) => switch (k) { 'CASH' => _teal, 'MOBILE' => _orange, _ => ds.brand };
        IconData icon(String? k) => switch (k) { 'CASH' => LucideIcons.wallet, 'MOBILE' => LucideIcons.smartphone, 'BANK' => LucideIcons.shield, 'CARD' => LucideIcons.creditCard, _ => accountIcon(k) };
        return Screen(back: true, title: t('Wallets', 'ওয়ালেট'), bottom: [
          Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(28), child: InkWell(borderRadius: BorderRadius.circular(28), onTap: () => _edit(context, ref),
              child: SizedBox(height: 52, child: Center(child: Tx(t('+ New wallet', '+ নতুন ওয়ালেট'), (ty) => ty.button, color: ds.brand))))),
        ], children: [
          Column(children: [
            gap8,
            Tx(t('All together', 'সব মিলিয়ে'), (ty) => ty.bodyS, color: ds.text2),
            Tx(taka(a['total']).replaceFirst('৳ ', '৳'), (ty) => ty.display.copyWith(fontSize: 40)),
          ]),
          for (final x in list) Box(onTap: () => _edit(context, ref, x), child: Row(children: [
            IconDot(icon(x['kind']), tint(x['kind']), size: 52, square: true), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(walletName(x), (ty) => ty.titleS, max: 1),
              Tx(x['number'] != null ? maskNumber(x['number']) : (x['note'] ?? accountKind(x['kind'])), (ty) => ty.caption, color: ds.text2),
            ])),
            Tx(taka(x['balance']), (ty) => ty.titleS),
          ])),
          if (list.length > 1) Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(18), child: InkWell(borderRadius: BorderRadius.circular(18), onTap: () => context.push('/finance/add?type=TRANSFER'),
              child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), child: Row(children: [
                Icon(LucideIcons.refreshCw, size: 18, color: ds.brand), gap12,
                Expanded(child: Tx(t('Move money from one wallet to another', 'এক ওয়ালেট থেকে আরেকটিতে টাকা সরান'), (ty) => ty.bodyS, color: ds.brand)),
                Icon(LucideIcons.chevronRight, size: 18, color: ds.brand),
              ])))),
        ]);
      });
}
