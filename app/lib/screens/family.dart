import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import '../ui/more.dart';

// Family hub and joint budget (Phase 3 M31): one shared money plan, everyone adds from their own phone, shared bills,
// bazar and goals, pocket money for children, and each person's own wallets stay private.

const _hub = '/family';
void reloadFamily(WidgetRef ref) => ref.reload([_hub, '/family/money', '/family/budget', '/family/requests', '/family/bills', '/family/chores', '/family/bazar', '/family/settle', '/family/pocket', '/home']);

String roleName(String? r) => switch (r) { 'OWNER' => t('Owner', 'মালিক'), 'ADULT' => t('Adult', 'প্রাপ্তবয়স্ক'), 'TEEN' => t('Teen', 'কিশোর-কিশোরী'), 'CHILD' => t('Child', 'শিশু'), _ => '' };
String walletKind(String? k) => switch (k) { 'CASH' => t('Cash box', 'ক্যাশবাক্স'), 'BANK' => t('Bank', 'ব্যাংক'), 'MFS' => t('bKash / Nagad', 'বিকাশ / নগদ'), 'POCKET' => t('Pocket money', 'হাতখরচ'), 'SHARED' => t('Shared by a member', 'সদস্যের শেয়ার করা'), _ => '' };
IconData walletIcon(String? k) => switch (k) { 'CASH' => LucideIcons.banknote, 'BANK' => LucideIcons.landmark, 'MFS' => LucideIcons.smartphone, 'POCKET' => LucideIcons.piggyBank, _ => LucideIcons.wallet };
String walletLabel(Map w) => w['kind'] == 'POCKET' ? t('Pocket money', 'হাতখরচ') : '${w['name']}';

// Names come from the full list, so an entry in a hidden category still shows its name.
List<Map> _cats(WidgetRef ref) { final h = ref.watch(getProvider(_hub)).value as Map?; return ((h?['allCategories'] ?? h?['categories']) as List? ?? const []).cast<Map>(); }
String famCat(WidgetRef ref, String? id) {
  if (id == 'contribution') return t('Contribution', 'অবদান');
  if (id == 'transfer') return t('Transfer', 'স্থানান্তর');
  final c = _cats(ref).where((c) => c['id'] == id).firstOrNull;
  return c == null ? (id ?? '') : lx(c['name']);
}
IconData famCatIcon(WidgetRef ref, String? id) => ic(_cats(ref).where((c) => c['id'] == id).firstOrNull?['icon'] ?? 'wallet');

Future<String?> pickWallet(BuildContext context, List wallets, {String? title}) => sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap16, Tx(title ?? t('Which wallet?', 'কোন ওয়ালেট থেকে?'), (ty) => ty.titleM), gap8,
      for (final (i, w) in wallets.indexed) RowTile(walletLabel(w), sub: walletKind(w['kind']), icon: walletIcon(w['kind']), toneIndex: i, trailText: taka(w['balance']), onTap: () => Navigator.pop(c, w['id'] as String)),
    ]));

/// Add an entry: expense, income (salary / remittance contribution) or a split paid from your own pocket.
Future<void> addFamilyEntry(BuildContext context, WidgetRef ref, Map hub, {String? walletId}) async {
  final wallets = (hub['wallets'] as List).where((w) => w['kind'] != 'SHARED').toList();
  final adult = hub['me']['can']['seeShared'] == true;
  final cats = [...(hub['categories'] as List).cast<Map>()];
  final amount = TextEditingController(), note = TextEditingController();
  var type = 'EXPENSE', kind = 'NORMAL', cat = adult ? 'bazar' : 'other';
  String? wid = walletId ?? (wallets.isEmpty ? null : wallets.first['id']);
  final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Add to family money', 'পরিবারের হিসাবে যোগ'), (ty) => ty.titleM), gap12,
        if (adult) ...[Chips([t('Spent', 'খরচ'), t('Gave to the pot', 'সংসারে দিলাম'), t('Paid myself, split later', 'নিজে দিলাম, পরে ভাগ')], isOn: (i) => [type == 'EXPENSE' && kind == 'NORMAL', type == 'INCOME', kind == 'SPLIT'][i], onTap: (i) => set(() { type = i == 1 ? 'INCOME' : 'EXPENSE'; kind = i == 2 ? 'SPLIT' : i == 1 ? 'CONTRIBUTION' : 'NORMAL'; })), gap12],
        if (type == 'INCOME') ...[Chips([t('Salary or share', 'বেতন বা ভাগ'), t('Remittance from abroad', 'বিদেশ থেকে টাকা')], isOn: (i) => (i == 1) == (kind == 'REMITTANCE'), onTap: (i) => set(() => kind = i == 1 ? 'REMITTANCE' : 'CONTRIBUTION')), gap12],
        Field(t('Amount (৳)', 'টাকার পরিমাণ (৳)'), amount, kb: TextInputType.number, autofocus: true), gap12,
        if (type == 'EXPENSE') ...[
          Tx(t('Category', 'খাত'), (ty) => ty.label), gap8,
          Chips([for (final x in cats) lx(x['name']), if (hub['me']['can']['manage'] == true) t('+ New', '+ নতুন')], isOn: (i) => i < cats.length && cats[i]['id'] == cat, onTap: (i) async {
            if (i < cats.length) return set(() => cat = cats[i]['id']);
            final id = await newFamilyCategory(c, ref);
            if (id == null) return;
            final fresh = ((await ref.api.get(_hub)) as Map)['categories'] as List;
            set(() { cats..clear()..addAll(fresh.cast<Map>()); cat = id; });
          }), gap12,
        ],
        if (kind != 'SPLIT') ...[
          Tx(t('Wallet', 'ওয়ালেট'), (ty) => ty.label), gap8,
          Chips([for (final w in wallets) walletLabel(w)], isOn: (i) => wallets[i]['id'] == wid, onTap: (i) => set(() => wid = wallets[i]['id'])), gap12,
        ],
        Field(t('Note (only your family sees it)', 'নোট (শুধু পরিবার দেখবে)'), note), gap16,
        Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
      ]))));
  if (ok != true || num.tryParse(amount.text) == null) return;
  try {
    await ref.api.post('/family/tx', {'walletId': wid, 'type': type, 'amount': num.parse(amount.text), 'category': cat, 'note': note.text, 'kind': kind, 'split': kind == 'SPLIT'});
    reloadFamily(ref);
    if (context.mounted) toast(context, t('Saved for the family', 'পরিবারের হিসাবে সেভ হয়েছে'));
  } on ApiError catch (e) {
    if (!context.mounted) return;
    if (e.message.startsWith('ASK')) {
      if (await confirm(context, t('Above the limit', 'সীমার বেশি'), t('The owner asked that bigger spends are approved first. Send a request?', 'বড় খরচ আগে অনুমোদন নিতে মালিক বলেছেন। অনুরোধ পাঠাবেন?'), t('Send request', 'অনুরোধ পাঠান'))) {
        await ref.api.post('/family/requests', {'amount': num.parse(amount.text), 'reason': note.text.isEmpty ? famCat(ref, cat) : note.text, 'category': cat});
        reloadFamily(ref);
        if (context.mounted) toast(context, t('Request sent', 'অনুরোধ পাঠানো হয়েছে'));
      }
    } else {
      toast(context, e.message);
    }
  }
}

Future<void> askMoney(BuildContext context, WidgetRef ref, {String? category}) async {
  final v = await askFields(context, t('Ask for money', 'টাকা চাই'), [(t('How much (৳)', 'কত টাকা (৳)'), TextInputType.number), (t('What for', 'কিসের জন্য'), null)], action: t('Send', 'পাঠান'));
  if (v == null || num.tryParse(v[0]) == null || v[1].trim().isEmpty) return;
  if (await attempt(context, () => ref.api.post('/family/requests', {'amount': num.parse(v[0]), 'reason': v[1].trim(), 'category': category ?? 'other'}))) {
    reloadFamily(ref);
    if (context.mounted) toast(context, t('Sent. You will get a notification.', 'পাঠানো হয়েছে। জানিয়ে দেওয়া হবে।'));
  }
}

class _Ring extends StatelessWidget {
  const _Ring(this.pct, {this.size = 56});
  final int pct;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final over = pct >= 100;
    return SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
      SizedBox.square(dimension: size, child: CircularProgressIndicator(value: 1, strokeWidth: size * .11, color: ds.primarySoft)),
      SizedBox.square(dimension: size, child: CircularProgressIndicator(value: (pct / 100).clamp(0, 1).toDouble(), strokeWidth: size * .11, color: over ? Ds.danger : pct >= 80 ? Ds.warning : ds.accent, strokeCap: StrokeCap.round)),
      Tx('${n(pct)}%', (ty) => ty.label.copyWith(fontSize: size * .22)),
    ]));
  }
}

// ---- Entry: create or join, or the hub ---------------------------------------------------------------------------------

class FamilyScreen extends ConsumerWidget {
  const FamilyScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (o) {
        final m = o as Map;
        if (m['family'] == null) return _Start(m);
        if (m['me']['can']['seeShared'] != true) return _TeenHome(m);
        return _Hub(m);
      });
}

class _Start extends ConsumerStatefulWidget {
  const _Start(this.m);
  final Map m;
  @override
  ConsumerState<_Start> createState() => _StartState();
}

class _StartState extends ConsumerState<_Start> {
  final name = TextEditingController(), income = TextEditingController(), code = TextEditingController();
  String tpl = 'nuclear';
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final tpls = widget.m['templates'] as List;
    return Screen(back: true, title: t('Family', 'পরিবার'), children: [
      Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(LucideIcons.house, size: 32), gap8,
        Tx(t('One money plan for the whole home', 'পুরো সংসারের জন্য এক হিসাব'), (ty) => ty.titleM), gap8,
        for (final l in [
          t('One family budget; everyone adds spending from their own phone.', 'এক বাজেট; সবাই নিজের ফোন থেকে খরচ যোগ করেন।'),
          t('Shared bills, bazar list and goals like Eid, Hajj or a house.', 'যৌথ বিল, বাজারের তালিকা আর ঈদ, হজ বা বাড়ির মতো লক্ষ্য।'),
          t('Pocket money and saving goals for children.', 'বাচ্চাদের হাতখরচ ও জমানোর লক্ষ্য।'),
          t('Your own wallets stay private. Nobody else sees them.', 'আপনার নিজের ওয়ালেট গোপন থাকে। অন্য কেউ দেখে না।'),
        ]) Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.check, size: 16, color: ds.brand), gap8, Expanded(child: Tx(l, (ty) => ty.bodyM))])),
      ])),
      Sec(t('Start a family', 'পরিবার শুরু করুন')),
      Field(t('Family name', 'পরিবারের নাম'), name, hint: t('e.g. Ahmed family', 'যেমন: আহমেদ পরিবার')),
      Tx(t('Which fits your home?', 'আপনার সংসার কেমন?'), (ty) => ty.label),
      for (final x in tpls) Box(border: x['id'] == tpl ? ds.accent : null, onTap: () => setState(() => tpl = x['id']), pad: const EdgeInsets.all(12), child: Row(children: [
        Tx('${x['emoji']}', (ty) => ty.titleL), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(x['name']), (ty) => ty.titleS), Tx(lx(x['summary']), (ty) => ty.caption, color: ds.text2)])),
        RadioDot(x['id'] == tpl),
      ])),
      Field(t('Monthly family income (৳, optional)', 'মাসিক পারিবারিক আয় (৳, ঐচ্ছিক)'), income, kb: TextInputType.number, hint: t('We size the first budget from it', 'এ থেকে প্রথম বাজেট বানাব')),
      Btn(t('Create family', 'পরিবার তৈরি করুন'), busy: busy, onTap: () async {
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.post('/family', {'name': name.text.trim().isEmpty ? t('My family', 'আমার পরিবার') : name.text.trim(), 'template': tpl, 'income': num.tryParse(income.text) ?? 0}));
        if (mounted) setState(() => busy = false);
        if (ok) reloadFamily(ref);
      }),
      Sec(t('Or join with a code', 'অথবা কোড দিয়ে যোগ দিন')),
      Field(t('Family code', 'পরিবারের কোড'), code, hint: 'ABC123'),
      Btn(t('Join', 'যোগ দিন'), kind: BtnKind.secondary, onTap: () async {
        if (code.text.trim().isEmpty) return;
        if (await attempt(context, () => ref.api.post('/family/join', {'code': code.text.trim()}))) reloadFamily(ref);
      }),
    ]);
  }
}

class _Hub extends ConsumerWidget {
  const _Hub(this.m);
  final Map m;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final f = m['family'] as Map, me = m['me'] as Map, can = me['can'] as Map;
    final b = m['budget'] as Map?;
    final members = m['members'] as List;
    final wallets = (m['wallets'] as List).where((w) => w['kind'] != 'POCKET').toList();
    final kids = members.where((x) => x['role'] == 'TEEN' || x['role'] == 'CHILD').toList();
    final pending = num0(m['requests']).toInt();
    return Screen(back: true, title: '${f['emoji']} ${f['name']}', actionIcon: LucideIcons.settings, onAction: () => context.push('/family/settings'),
        onRefresh: () => ref.refresh(getProvider(_hub).future), children: [
      Row(children: [
        for (final x in members.take(6)) Padding(padding: const EdgeInsets.only(right: 6), child: Tooltip(message: '${x['name']} · ${roleName(x['role'])}', child: Avatar('${x['name']}', size: 36, ring: x['isMe'] == true))),
        const Spacer(),
        if (f['code'] != null) Pill(t('Invite', 'আমন্ত্রণ'), icon: LucideIcons.userPlus, onTap: () => context.push('/family/settings')),
      ]),
      if (b != null) Box(color: ds.primarySoft, shadow: false, onTap: () => context.push('/family/budget'), child: Row(children: [
        _Ring(num0(b['pct']).toInt(), size: 76),
        gap16,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('FAMILY BUDGET THIS MONTH', 'এ মাসের পারিবারিক বাজেট'), (ty) => ty.caption, color: ds.brand), gap4,
          Tx(taka(b['spent']), (ty) => ty.titleL),
          Tx(b['exists'] == true ? t('of ${taka(b['limit'])}', '${taka(b['limit'])}-এর মধ্যে') : t('No budget yet. Tap to set one.', 'বাজেট নেই। ঠিক করতে চাপুন।'), (ty) => ty.bodyM, color: ds.text2),
        ])),
        Icon(LucideIcons.chevronRight, color: ds.icon),
      ])),
      Row(children: [
        Expanded(child: Btn(t('Add spend', 'খরচ যোগ'), icon: LucideIcons.plus, onTap: () => addFamilyEntry(context, ref, m))), gap8,
        Expanded(child: Btn(pending > 0 ? t('Requests ($pending)', 'অনুরোধ (${n(pending)})') : t('Requests', 'অনুরোধ'), kind: BtnKind.soft, icon: LucideIcons.handCoins, onTap: () => context.push('/family/requests'))),
      ]),
      if (m['meeting'] != null) _Meeting(m['meeting'] as Map),
      if (m['coach'] != null) Tx(lx(m['coach']), (ty) => ty.bodyM, color: ds.text2),
      Sec(t('Wallets', 'ওয়ালেট'), action: t('All entries', 'সব হিসাব'), onAction: () => context.push('/family/money')),
      Grid2([for (final (i, w) in wallets.indexed) Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push('/family/money?wallet=${w['id']}'), child: Row(children: [
        IconBadge(walletIcon(w['kind']), size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(walletLabel(w), (ty) => ty.caption, color: ds.text2, max: 1), Tx(taka(w['balance']), (ty) => ty.titleS)])),
      ]))]),
      if ((m['bills'] as List).isNotEmpty) ...[
        Sec(t('Bills coming up', 'সামনের বিল'), action: t('All bills', 'সব বিল'), onAction: () => context.push('/family/bills')),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
          for (final (i, x) in (m['bills'] as List).take(4).indexed) RowTile('${x['title']}', icon: LucideIcons.receipt, toneIndex: i,
              sub: [num0(x['inDays']) < 0 ? t('Overdue', 'সময় পেরিয়েছে') : num0(x['inDays']) == 0 ? t('Due today', 'আজ দিতে হবে') : t('In ${x['inDays']} days', '${n(x['inDays'])} দিন পর'), if (x['assignee'] != null) x['assignee']].join(' · '),
              trailText: taka(x['amount']), trailColor: num0(x['inDays']) < 0 ? Ds.danger : null, onTap: () => payBill(context, ref, x, m['wallets'] as List)),
        ])),
      ],
      _Goals(m),
      _Chores(m),
      if (m['bazar'] != null) Box(onTap: () => context.push('/family/bazar'), child: Row(children: [
        IconBadge(LucideIcons.shoppingBasket, bg: tone(context, 1).$1, fg: tone(context, 1).$2), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Family bazar', 'পরিবারের বাজার'), (ty) => ty.titleS),
          Tx(t('${m['bazar']['done']} of ${m['bazar']['items']} items · ${taka(m['bazar']['bought'])} of ${taka(m['bazar']['estimate'])}', '${n(m['bazar']['items'])}টির মধ্যে ${n(m['bazar']['done'])}টি · ${taka(m['bazar']['estimate'])}-এর ${taka(m['bazar']['bought'])}'), (ty) => ty.caption, color: ds.text2),
        ])),
        Icon(LucideIcons.chevronRight, color: ds.icon),
      ])),
      if ((m['contributions'] as List).isNotEmpty) ...[
        Sec(t('Who gave how much this month', 'এ মাসে কে কত দিল'), action: t('Settle up', 'হিসাব মেলান'), onAction: () => context.push('/family/settle')),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
          for (final x in m['contributions'] as List) RowTile('${x['name']}', lead: Avatar('${x['name']}', size: 36), sub: num0(x['remittance']) > 0 ? t('incl. ${taka(x['remittance'])} from abroad', 'বিদেশ থেকে ${taka(x['remittance'])} সহ') : null, trailText: taka(x['amount'])),
        ])),
      ],
      if (kids.isNotEmpty) ...[
        Sec(t('Children', 'সন্তানেরা')),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
          for (final k in kids) RowTile('${k['name']}', lead: Avatar('${k['name']}', size: 36), sub: '${roleName(k['role'])}${(k['relation'] ?? '') != '' ? ' · ${k['relation']}' : ''}', chev: true, trail: k['childId'] != null && ref.routeShown('/kids') ? IconButton(tooltip: t('Growth and vaccines', 'বৃদ্ধি ও টিকা'), icon: Icon(LucideIcons.baby, color: ds.brand), onPressed: () => context.push('/kids/${k['childId']}')) : null, onTap: () => context.push('/family/pocket?member=${k['id']}')),
        ])),
      ],
      LinkGrid([
        (LucideIcons.list, t('All entries', 'সব হিসাব'), '/family/money'), (LucideIcons.chartPie, t('Budget', 'বাজেট'), '/family/budget'),
        (LucideIcons.receipt, t('Bills and EMI', 'বিল ও কিস্তি'), '/family/bills'), (LucideIcons.listChecks, t('Chores rota', 'কাজের পালা'), '/family/chores'),
        (LucideIcons.shoppingBasket, t('Family bazar', 'পরিবারের বাজার'), '/family/bazar'), (LucideIcons.scale, t('Settle up', 'হিসাব মেলানো'), '/family/settle'),
      ]),
      if (can['manage'] != true) Tx(t('You can add entries. The owner manages budgets and bills.', 'আপনি হিসাব যোগ করতে পারেন। বাজেট ও বিল মালিক ঠিক করেন।'), (ty) => ty.caption, color: ds.text2),
    ]);
  }
}

class _Meeting extends StatelessWidget {
  const _Meeting(this.x);
  final Map x;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Box(color: ds.warningSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Icon(LucideIcons.usersRound, size: 20), gap8, Tx(t('Family meeting · 5 minutes', 'পারিবারিক বৈঠক · ৫ মিনিট'), (ty) => ty.titleS)]), gap8,
      Tx(t('This week: ${taka(x['week'])} spent', 'এ সপ্তাহে খরচ: ${taka(x['week'])}'), (ty) => ty.bodyM),
      for (final c in x['top'] as List) Consumer(builder: (_, ref, _) => Tx('• ${famCat(ref, c['cat'])}: ${taka(c['amount'])}', (ty) => ty.caption, color: ds.text2)),
      Tx(t('Next week\'s bazar: ${x['bazarLeft']} weekly items left', 'পরের সপ্তাহের বাজার: ${n(x['bazarLeft'])}টি সাপ্তাহিক জিনিস বাকি'), (ty) => ty.bodyM),
      Tx(t('Who needs what: ${x['requests']} open requests', 'কার কী দরকার: ${n(x['requests'])}টি অনুরোধ'), (ty) => ty.bodyM),
      if (x['line'] != null) ...[gap8, Tx(lx(x['line']), (ty) => ty.caption, color: ds.text2)],
    ]));
  }
}

class _Goals extends ConsumerWidget {
  const _Goals(this.m);
  final Map m;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final goals = m['goals'] as List;
    final can = m['me']['can'] as Map;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Sec(t('Family goals', 'পরিবারের লক্ষ্য'), action: can['manage'] == true ? t('Add', 'যোগ') : null, onAction: () => addGoal(context, ref, m)),
      gap8,
      if (goals.isEmpty) Tx(t('Eid, Hajj or Umrah, a house, education: save for it together.', 'ঈদ, হজ-উমরাহ, বাড়ি, পড়াশোনা: একসাথে জমান।'), (ty) => ty.bodyM, color: ds.text2)
      else Grid2([
        for (final g in goals) Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => depositGoal(context, ref, g, m), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [_Ring(num0(g['pct']).toInt(), size: 44), const Spacer(), if (g['done'] == true) const Icon(LucideIcons.partyPopper, color: Ds.success)]), gap8,
          Tx('${g['title']}', (ty) => ty.label, max: 2),
          Tx('${taka(g['saved'])} / ${taka(g['target'])}', (ty) => ty.caption, color: ds.text2),
          if (num0(g['matchPct']) > 0) Tx(t('Parents add ${g['matchPct']}%', 'বাবা-মা ${n(g['matchPct'])}% যোগ করেন'), (ty) => ty.caption, color: ds.brand),
        ])),
      ]),
    ]);
  }
}

Future<void> addGoal(BuildContext context, WidgetRef ref, Map m, {String? forMember}) async {
  final v = await askFields(context, t('New family goal', 'নতুন লক্ষ্য'), [(t('Goal (e.g. Umrah for parents)', 'লক্ষ্য (যেমন বাবা-মায়ের উমরাহ)'), null), (t('Target (৳)', 'লক্ষ্য টাকা (৳)'), TextInputType.number), if (forMember != null) (t('Parent match % (0-100)', 'বাবা-মায়ের যোগ % (০-১০০)'), TextInputType.number)]);
  if (v == null || v[0].trim().isEmpty || num.tryParse(v[1]) == null) return;
  if (await attempt(context, () => ref.api.post('/family/goals', {'title': v[0].trim(), 'target': num.parse(v[1]), 'forMemberId': ?forMember, if (forMember != null) 'matchPct': num.tryParse(v[2]) ?? 0}))) reloadFamily(ref);
}

Future<void> depositGoal(BuildContext context, WidgetRef ref, Map g, Map m, {String? forMember}) async {
  final by = (g['by'] as List? ?? const []);
  final a = await sheet<String>(context, (c) {
    final ctl = TextEditingController();
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap16, Tx('${g['title']}', (ty) => ty.titleM), gap4,
      Tx('${taka(g['saved'])} / ${taka(g['target'])}', (ty) => ty.bodyM, color: c.ds.text2), gap8,
      for (final x in by) Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [Avatar('${x['name']}', size: 26), gap8, Expanded(child: Tx(x['name'] == 'Match' ? t('Parent match', 'বাবা-মায়ের যোগ') : '${x['name']}', (ty) => ty.bodyM)), Tx(taka(x['amount']), (ty) => ty.label)])),
      gap12, Field(t('Add (৳)', 'জমা (৳)'), ctl, kb: TextInputType.number, autofocus: true), gap12,
      Btn(t('Add deposit', 'জমা দিন'), onTap: () => Navigator.pop(c, ctl.text)),
    ]);
  });
  if (a == null || num.tryParse(a) == null) return;
  final pocket = (m['pocket'] as Map?)?['id'];
  if (await attempt(context, () => ref.api.post('/family/goals/${g['id']}/deposit', {'amount': num.parse(a), if (m['me']['can']['seeShared'] != true && pocket != null) 'walletId': pocket, 'forMemberId': ?forMember}))) {
    reloadFamily(ref);
    if (context.mounted) toast(context, t('Added. Every bit counts.', 'জমা হয়েছে। প্রতিটি টাকাই কাজে লাগে।'));
  }
}

Future<void> payBill(BuildContext context, WidgetRef ref, Map bill, List wallets) async {
  final ws = wallets.where((w) => w['kind'] != 'POCKET' && w['kind'] != 'SHARED').toList();
  final id = await pickWallet(context, ws, title: t('Pay ${bill['title']} (${taka(bill['amount'])}) from', '${bill['title']} (${taka(bill['amount'])}) কোথা থেকে দেবেন'));
  if (id == null) return;
  if (await attempt(context, () => ref.api.post('/family/bills/${bill['id']}/pay', {'walletId': id}))) {
    reloadFamily(ref);
    if (context.mounted) toast(context, t('Paid and noted', 'পরিশোধ ও হিসাবে লেখা হয়েছে'));
  }
}

class _Chores extends ConsumerWidget {
  const _Chores(this.m);
  final Map m;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final list = m['chores'] as List;
    if (list.isEmpty) return const SizedBox.shrink();
    final adult = m['me']['can']['seeShared'] == true;
    final meId = m['me']['id'];
    final today = ymd(DateTime.now());
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Sec(t('Today\'s chores', 'আজকের ঘরের কাজ'), action: adult ? t('Rota', 'পালা') : null, onAction: () => context.push('/family/chores')), gap8,
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
        for (final c in list) RowTile(lx(c['title']), icon: ic(c['icon']),
            sub: [if (c['memberName'] != null) '${c['memberName']}', if (num0(c['reward']) > 0) t('reward ${taka(c['reward'])}', 'পুরস্কার ${taka(c['reward'])}'), if (c['done'] == true && c['confirmed'] != true && num0(c['reward']) > 0) t('waiting for a parent', 'বাবা-মায়ের নিশ্চিত করা বাকি')].join(' · '),
            trail: c['done'] == true && c['confirmed'] != true && adult && c['memberId'] != meId
                ? Btn(t('Confirm', 'নিশ্চিত'), kind: BtnKind.soft, wide: false, onTap: () async { if (await attempt(context, () => ref.api.post('/family/chores/${c['id']}/confirm', {'date': today}))) reloadFamily(ref); })
                : CheckDot(c['done'] == true),
            onTap: c['done'] == true ? null : () async {
              if (await attempt(context, () => ref.api.post('/family/chores/${c['id']}/done', {'memberId': adult ? c['memberId'] : null}))) reloadFamily(ref);
            }),
      ])),
      if (!adult) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(t('A parent confirms, then the reward goes to your pocket money.', 'বাবা-মা নিশ্চিত করলে পুরস্কার হাতখরচে যাবে।'), (ty) => ty.caption, color: ds.text2)),
    ]);
  }
}

// ---- Teen view: own pocket money only ---------------------------------------------------------------------------------

class _TeenHome extends ConsumerWidget {
  const _TeenHome(this.m);
  final Map m;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/family/pocket', (p) => _PocketView(m, p as Map, self: true));
}

class FamilyPocketScreen extends ConsumerWidget {
  const FamilyPocketScreen({super.key, this.member});
  final String? member;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (m) => Load(member == null ? '/family/pocket' : '/family/pocket?memberId=$member', (p) => _PocketView(m as Map, p as Map, self: member == null, memberId: member)));
}

class _PocketView extends ConsumerWidget {
  const _PocketView(this.m, this.p, {required this.self, this.memberId});
  final Map m, p;
  final bool self;
  final String? memberId;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final w = p['wallet'] as Map?;
    final f = m['family'] as Map;
    final who = memberId == null ? null : (m['members'] as List).where((x) => x['id'] == memberId).firstOrNull;
    final title = self ? t('My pocket money', 'আমার হাতখরচ') : t('${who?['name'] ?? ''}\'s pocket money', '${who?['name'] ?? ''}-এর হাতখরচ');
    final canManage = m['me']['can']['manage'] == true;
    final entries = p['entries'] as List;
    return Screen(back: true, over: '${f['emoji']} ${f['name']}', title: title, onRefresh: () async => reloadFamily(ref), children: [
      Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('IN YOUR POCKET', 'হাতে আছে'), (ty) => ty.caption, color: ds.brand), gap4,
        Tx(taka(w?['balance'] ?? 0), (ty) => ty.display), gap8,
        Tx(t('Spent today: ${taka(p['spentToday'])}', 'আজ খরচ: ${taka(p['spentToday'])}'), (ty) => ty.bodyM, color: ds.text2),
        if (p['line'] != null) ...[gap8, Tx(lx(p['line']), (ty) => ty.bodyM)],
      ])),
      if (self) Row(children: [
        Expanded(child: Btn(t('I spent', 'খরচ করলাম'), icon: LucideIcons.minus, onTap: () => addFamilyEntry(context, ref, {...m, 'wallets': [?w]}, walletId: w?['id']))), gap8,
        Expanded(child: Btn(t('Ask for money', 'টাকা চাই'), kind: BtnKind.soft, icon: LucideIcons.handCoins, onTap: () => askMoney(context, ref))),
      ]),
      if (!self && canManage) Row(children: [
        Expanded(child: Btn(t('Pocket money plan', 'হাতখরচের নিয়ম'), kind: BtnKind.soft, icon: LucideIcons.calendarClock, onTap: () => setAllowance(context, ref, m, memberId!))), gap8,
        Expanded(child: Btn(t('Saving goal', 'জমানোর লক্ষ্য'), kind: BtnKind.secondary, icon: LucideIcons.target, onTap: () => addGoal(context, ref, m, forMember: memberId))),
      ]),
      for (final g in p['goals'] as List) Box(onTap: () => depositGoal(context, ref, g, m, forMember: self ? null : (who?['role'] == 'CHILD' ? memberId : null)), child: Row(children: [
        _Ring(num0(g['pct']).toInt(), size: 52), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${g['title']}', (ty) => ty.titleS),
          Tx('${taka(g['saved'])} / ${taka(g['target'])}', (ty) => ty.caption, color: ds.text2),
          if (num0(g['matchPct']) > 0) Tx(t('For every ৳100 saved, parents add ৳${g['matchPct']}', 'প্রতি ৳১০০ জমালে বাবা-মা দেন ৳${n(g['matchPct'])}'), (ty) => ty.caption, color: ds.brand),
        ])),
      ])),
      Sec(t('Recent', 'সাম্প্রতিক')),
      if (entries.isEmpty) Empty(t('Nothing yet', 'এখনো কিছু নেই'), t('Pocket money and what you spend show here.', 'হাতখরচ আর খরচ এখানে দেখাবে।'), icon: LucideIcons.piggyBank)
      else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
        for (final (i, e) in entries.take(30).indexed) RowTile(e['note'] != '' ? '${e['note']}' : famCat(ref, e['category']), icon: e['type'] == 'INCOME' ? LucideIcons.arrowDownLeft : famCatIcon(ref, e['category']), toneIndex: i,
            sub: '${shortDate(parseDay(e['date'])!)}${e['kind'] == 'ALLOWANCE' ? ' · ${t('Pocket money', 'হাতখরচ')}' : e['kind'] == 'REWARD' ? ' · ${t('Chore reward', 'কাজের পুরস্কার')}' : ''}',
            trailText: '${e['type'] == 'INCOME' ? '+' : '−'}${taka(e['amount'])}', trailColor: e['type'] == 'INCOME' ? ds.textSuccess : null),
      ])),
      if (self) Btn(t('Requests I sent', 'আমার অনুরোধ'), kind: BtnKind.text, onTap: () => context.push('/family/requests')),
      if (self) Tx(t('No ads, no shopping links here. Just your own money, to learn with.', 'এখানে কোনো বিজ্ঞাপন বা কেনাকাটার লিংক নেই। শুধু তোমার টাকা, শেখার জন্য।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
    ]);
  }
}

Future<void> setAllowance(BuildContext context, WidgetRef ref, Map m, String memberId) async {
  final x = await ref.api.get('/family/allowances') as Map;
  if (!context.mounted) return;
  final presets = (x['presets'] as List).cast<Map>();
  final cur = (x['rows'] as List).where((r) => r['memberId'] == memberId).firstOrNull;
  final wallets = (m['wallets'] as List).where((w) => w['kind'] != 'POCKET' && w['kind'] != 'SHARED').toList();
  final amount = TextEditingController(text: cur == null ? '' : '${cur['amount']}');
  var period = cur?['period'] ?? 'WEEKLY';
  String? wid = cur?['fromWalletId'] ?? (wallets.isEmpty ? null : wallets.first['id']);
  final r = await sheet<String>(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Pocket money plan', 'হাতখরচের নিয়ম'), (ty) => ty.titleM), gap8,
        if (cur != null) Tx(t('Now ${taka(cur['amount'])} ${cur['period'] == 'WEEKLY' ? 'a week' : 'a month'}; next on ${shortDate(parseDay(cur['nextDate'])!)}', 'এখন ${cur['period'] == 'WEEKLY' ? 'সপ্তাহে' : 'মাসে'} ${taka(cur['amount'])}; পরেরটা ${shortDate(parseDay(cur['nextDate'])!)}'), (ty) => ty.caption, color: c.ds.text2),
        gap8, Tx(t('Suggested', 'প্রস্তাবিত'), (ty) => ty.label), gap8,
        Chips([for (final p in presets) '${lx(p['label'])} · ${taka(p['amount'])}'], isOn: (i) => '${presets[i]['amount']}' == amount.text && presets[i]['period'] == period, onTap: (i) => set(() { amount.text = '${presets[i]['amount']}'; period = presets[i]['period']; })), gap12,
        Field(t('Amount (৳)', 'টাকা (৳)'), amount, kb: TextInputType.number), gap12,
        Chips([t('Weekly', 'সাপ্তাহিক'), t('Monthly', 'মাসিক')], isOn: (i) => (i == 0) == (period == 'WEEKLY'), onTap: (i) => set(() => period = i == 0 ? 'WEEKLY' : 'MONTHLY')), gap12,
        Tx(t('From', 'কোথা থেকে'), (ty) => ty.label), gap8,
        Chips([for (final w in wallets) walletLabel(w)], isOn: (i) => wallets[i]['id'] == wid, onTap: (i) => set(() => wid = wallets[i]['id'])), gap16,
        Btn(t('Save plan', 'সেভ করুন'), onTap: () => Navigator.pop(c, 'save')),
        if (cur != null) Btn(t('Stop pocket money', 'হাতখরচ বন্ধ'), kind: BtnKind.text, onTap: () => Navigator.pop(c, 'stop')),
      ])));
  if (r == 'stop' && cur != null) {
    if (await attempt(context, () => ref.api.delete('/family/allowances/${cur['id']}'))) reloadFamily(ref);
  } else if (r == 'save' && num.tryParse(amount.text) != null && wid != null) {
    if (await attempt(context, () => ref.api.post('/family/allowances', {'memberId': memberId, 'amount': num.parse(amount.text), 'period': period, 'fromWalletId': wid}))) {
      reloadFamily(ref);
      if (context.mounted) toast(context, t('Pocket money plan saved', 'হাতখরচের নিয়ম সেভ হয়েছে'));
    }
  }
}

// ---- All entries --------------------------------------------------------------------------------------------------------

class FamilyMoneyScreen extends ConsumerWidget {
  const FamilyMoneyScreen({super.key, this.wallet});
  final String? wallet;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) => Load(wallet == null ? '/family/money' : '/family/money?wallet=$wallet', (o) {
        final ds = context.ds;
        final x = o as Map;
        final wallets = x['wallets'] as List;
        final entries = x['entries'] as List;
        final w = wallets.where((w) => w['id'] == wallet).firstOrNull;
        String wn(String? id) => id == null ? t('Own pocket', 'নিজের পকেট') : walletLabel(wallets.firstWhere((w) => w['id'] == id, orElse: () => {'name': '', 'kind': ''}));
        return Screen(back: true, title: w == null ? t('Family money', 'পরিবারের হিসাব') : walletLabel(w), sub: w == null ? null : '${walletKind(w['kind'])} · ${taka(w['balance'])}',
            actionIcon: LucideIcons.plus, onAction: () => addFamilyEntry(context, ref, hub as Map, walletId: wallet), children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            Pill(t('All', 'সব'), selected: wallet == null, onTap: () => context.pushReplacement('/family/money')), gap8,
            for (final v in wallets.where((v) => v['kind'] != 'SHARED')) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(walletLabel(v), selected: v['id'] == wallet, onTap: () => context.pushReplacement('/family/money?wallet=${v['id']}'))),
          ])),
          if (entries.isEmpty) Empty(t('No entries this month', 'এ মাসে কোনো হিসাব নেই'), t('Tap + to add the first one.', 'প্রথমটি যোগ করতে + চাপুন।'), icon: LucideIcons.wallet)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final (i, e) in entries.indexed) RowTile(
              e['note'] != '' ? '${e['note']}' : famCat(ref, e['category']), icon: e['type'] == 'INCOME' ? LucideIcons.arrowDownLeft : e['type'] == 'TRANSFER' ? LucideIcons.arrowLeftRight : famCatIcon(ref, e['category']), toneIndex: i,
              sub: [shortDate(parseDay(e['date'])!), '${e['memberName']}', e['type'] == 'TRANSFER' ? '${wn(e['walletId'])} → ${wn(e['toWalletId'])}' : wn(e['walletId']), if (e['kind'] == 'SPLIT') t('to split', 'ভাগ হবে'), if (e['kind'] == 'REMITTANCE') t('remittance', 'রেমিট্যান্স')].join(' · '),
              trailText: '${e['type'] == 'INCOME' ? '+' : e['type'] == 'EXPENSE' ? '−' : ''}${taka(e['amount'])}', trailColor: e['type'] == 'INCOME' ? ds.textSuccess : null,
              onTap: e['canEdit'] == true ? () => _editEntry(context, ref, e) : null,
            ),
          ])),
          if ((x['sharedEntries'] as List).isNotEmpty) ...[
            Sec(t('From members\' shared accounts', 'সদস্যদের শেয়ার করা অ্যাকাউন্ট থেকে')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final e in x['sharedEntries'] as List) RowTile(e['note'] == '' ? catName(null) : '${e['note']}', sub: shortDate(parseDay(e['date'])!), trailText: taka(e['amount'])),
            ])),
          ],
        ]);
      }));
}

Future<void> _editEntry(BuildContext context, WidgetRef ref, Map e) async {
  final r = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(e['note'] != '' ? '${e['note']}' : famCat(ref, e['category']), (ty) => ty.titleM), gap4,
        Tx('${taka(e['amount'])} · ${e['memberName']}', (ty) => ty.bodyM, color: c.ds.text2), gap16,
        Btn(t('Change amount', 'টাকা বদলান'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'amount')), gap8,
        Btn(t('Delete', 'মুছুন'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, 'delete')),
      ]));
  if (!context.mounted) return;
  if (r == 'delete') {
    if (await attempt(context, () => ref.api.delete('/family/tx/${e['id']}'))) reloadFamily(ref);
  } else if (r == 'amount') {
    final v = await askText(context, t('Amount (৳)', 'টাকা (৳)'), initial: '${e['amount']}', kb: TextInputType.number);
    if (v != null && num.tryParse(v) != null && context.mounted && await attempt(context, () => ref.api.patch('/family/tx/${e['id']}', {'amount': num.parse(v)}))) reloadFamily(ref);
  }
}

// ---- Budget -------------------------------------------------------------------------------------------------------------

class FamilyBudgetScreen extends ConsumerWidget {
  const FamilyBudgetScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) => Load('/family/budget', (o) {
        final ds = context.ds;
        final b = o as Map;
        final lines = b['lines'] as List;
        final manage = (hub as Map)['me']['can']['manage'] == true;
        return Screen(back: true, title: t('Family budget', 'পরিবারের বাজেট'), sub: '${monthName(int.parse('${b['month']}'.substring(5, 7)))} · ${taka(b['spent'])} / ${taka(b['limit'])}',
            actionIcon: manage ? LucideIcons.pencil : null, onAction: () => _editBudget(context, ref, hub, b), children: [
          if (lines.isEmpty) Empty(t('No budget yet', 'এখনো বাজেট নেই'), manage ? t('Tap the pencil to set amounts for each category.', 'প্রতিটি খাতের টাকা ঠিক করতে পেনসিলে চাপুন।') : t('The owner has not set this month\'s budget yet.', 'মালিক এখনো এ মাসের বাজেট ঠিক করেননি।'), icon: LucideIcons.chartPie),
          for (final l in lines) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              IconBadge(famCatIcon(ref, l['cat']), size: 36), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(famCat(ref, l['cat']), (ty) => ty.titleS), Tx('${taka(l['spent'])} / ${taka(l['amount'])}', (ty) => ty.caption, color: ds.text2)])),
              Tx('${n(l['pct'])}%', (ty) => ty.label, color: num0(l['pct']) >= 100 ? Ds.danger : num0(l['pct']) >= 80 ? tone(context, 2).$2 : ds.brand),
            ]), gap8,
            Bar(num0(l['pct']) / 100, color: num0(l['pct']) >= 100 ? Ds.danger : num0(l['pct']) >= 80 ? Ds.warning : null),
            if ((l['by'] as List).length > 1 || num0(l['spent']) > 0) ...[gap8,
              for (final p in l['by'] as List) Padding(padding: const EdgeInsets.only(top: 4), child: Row(children: [
                SizedBox(width: 80, child: Tx('${p['name']}', (ty) => ty.caption, color: ds.text2, max: 1)),
                Expanded(child: Bar(num0(l['spent']) == 0 ? 0 : num0(p['spent']) / num0(l['spent']), h: 6, track: ds.muted)), gap8,
                Tx(taka(p['spent']), (ty) => ty.caption),
              ])),
            ],
          ])),
          if (num0(b['unbudgeted']) > 0) Tx(t('${taka(b['unbudgeted'])} spent outside these categories.', 'এই খাতগুলোর বাইরে খরচ ${taka(b['unbudgeted'])}।'), (ty) => ty.caption, color: ds.text2),
          gap12, RowTile(t('Family categories', 'পরিবারের খাত'), sub: t('Add your own, rename or hide', 'নিজেদের খাত যোগ, নাম বদল বা লুকানো'), icon: LucideIcons.tags, chev: true, onTap: () => context.push('/family/categories')),
          Tx(t('At 80% and 100% the owner and adults get a gentle note. It never says who spent.', '৮০% ও ১০০%-এ মালিক ও প্রাপ্তবয়স্করা একটা নরম বার্তা পান। কে খরচ করেছে তা বলা হয় না।'), (ty) => ty.caption, color: ds.text2),
        ]);
      }));
}

/// Asks for a name and adds a category for the whole family. Returns its id.
Future<String?> newFamilyCategory(BuildContext context, WidgetRef ref) async {
  final name = TextEditingController();
  final ok = await sheet<bool>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('New family category', 'পরিবারের নতুন খাত'), (ty) => ty.titleM), gap4,
        Tx(t('Everyone in the family can use it.', 'পরিবারের সবাই এটি ব্যবহার করতে পারবে।'), (ty) => ty.bodyS, color: c.ds.text2), gap12,
        Field(t('Name', 'নাম'), name, hint: t('e.g. Cow feed', 'যেমন: গরুর খাবার'), autofocus: true), gap16,
        Btn(t('Add', 'যোগ করুন'), onTap: () => Navigator.pop(c, true)),
      ]));
  if (ok != true || name.text.trim().isEmpty || !context.mounted) return null;
  try {
    final r = await ref.api.post('/family/categories', {'name': name.text.trim()}) as Map;
    reloadFamily(ref);
    return r['id'] as String?;
  } on ApiError catch (e) {
    if (context.mounted) toast(context, e.message);
    return null;
  }
}

/// The family's categories: add, rename, hide a standard one, delete an own one (entries move, totals stay).
class FamilyCategoriesScreen extends ConsumerWidget {
  const FamilyCategoriesScreen({super.key});
  static const fixed = {'bazar', 'pocket', 'savings', 'other'};
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) {
        final ds = context.ds;
        if ((hub as Map)['family'] == null) return Screen(title: t('Family categories', 'পরিবারের খাত'), back: true, children: [Empty(t('No family yet', 'এখনো পরিবার নেই'), t('Start or join a family first.', 'আগে পরিবার খুলুন বা যোগ দিন।'), icon: LucideIcons.users)]);
        final manage = hub['me']['can']['manage'] == true;
        final all = ((hub['allCategories'] ?? hub['categories']) as List).cast<Map>();
        final shown = all.where((c) => c['hidden'] != true).toList(), hidden = all.where((c) => c['hidden'] == true).toList();
        Future<void> rename(Map c) async {
          final name = TextEditingController(text: lx(c['name']));
          final ok = await sheet<bool>(context, (x) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                gap16, Tx(t('Rename', 'নাম বদলান'), (ty) => ty.titleM), gap12, Field(t('Name', 'নাম'), name, autofocus: true), gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(x, true)),
              ]));
          if (ok != true || name.text.trim().isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.patch('/family/categories/${c['id']}', {'name': name.text.trim()}))) reloadFamily(ref);
        }
        Future<void> hide(Map c, bool on) async { if (await attempt(context, () => ref.api.patch('/family/categories/${c['id']}', {'hidden': on}))) reloadFamily(ref); }
        Future<void> remove(Map c) async {
          final u = await ref.api.get('/family/categories/${c['id']}/usage') as Map;
          if (!context.mounted) return;
          var to = 'other';
          final used = num0(u['entries']) + num0(u['bills']) > 0;
          if (used) {
            final others = shown.where((x) => x['id'] != c['id'] && x['id'] != 'pocket').toList();
            final pick = await sheet<String>(context, (x) => SizedBox(height: MediaQuery.sizeOf(x).height * .7, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  gap16, Tx(t('Move its entries where?', 'এর হিসাবগুলো কোথায় যাবে?'), (ty) => ty.titleM), gap4,
                  Tx(t('${n(num0(u['entries']).round())} entries and ${n(num0(u['bills']).round())} bills use "${lx(c['name'])}". Nothing is lost; totals stay the same.', '"${lx(c['name'])}" খাতে ${n(num0(u['entries']).round())}টি হিসাব ও ${n(num0(u['bills']).round())}টি বিল আছে। কিছুই হারাবে না; মোট একই থাকবে।'), (ty) => ty.bodyS, color: ds.text2), gap8,
                  Expanded(child: ListView(children: [for (final (i, o) in others.indexed) RowTile(lx(o['name']), icon: ic(o['icon'] ?? 'circle-dot'), toneIndex: i, onTap: () => Navigator.pop(x, o['id'] as String))])),
                ])));
            if (pick == null || !context.mounted) return;
            to = pick;
          } else if (!await confirm(context, t('Delete this category?', 'খাতটি মুছবেন?'), t('Nothing uses it yet.', 'এটি এখনো কোথাও ব্যবহার হয়নি।'), t('Delete', 'মুছুন'))) {
            return;
          }
          if (!context.mounted) return;
          if (await attempt(context, () => ref.api.delete('/family/categories/${c['id']}?moveTo=$to'))) reloadFamily(ref);
        }
        void menu(Map c) => sheet<void>(context, (x) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              gap16, Tx(lx(c['name']), (ty) => ty.titleM), gap8,
              RowTile(t('Rename', 'নাম বদলান'), icon: LucideIcons.pencil, onTap: () { Navigator.pop(x); rename(c); }),
              if (c['own'] == true) RowTile(t('Delete', 'মুছুন'), icon: LucideIcons.trash2, onTap: () { Navigator.pop(x); remove(c); })
              else if (!fixed.contains(c['id'])) RowTile(t('Hide from our lists', 'আমাদের তালিকা থেকে লুকান'), sub: t('Old entries keep this name.', 'পুরোনো হিসাবে নামটি থাকবে।'), icon: LucideIcons.eyeOff, onTap: () { Navigator.pop(x); hide(c, true); }),
            ]));
        return Screen(title: t('Family categories', 'পরিবারের খাত'), back: true,
            actionIcon: manage ? LucideIcons.plus : null, onAction: () => newFamilyCategory(context, ref), children: [
          Tx(manage ? t('These are for your family only. Add your own, rename, or hide the ones you do not use.', 'এগুলো শুধু আপনার পরিবারের জন্য। নিজেদের খাত যোগ করুন, নাম বদলান, বা যেগুলো লাগে না লুকিয়ে রাখুন।') : t('The owner and the adults they allow can change this list.', 'মালিক ও তাঁর অনুমতি পাওয়া বড়রা এই তালিকা বদলাতে পারেন।'), (ty) => ty.bodyS, color: ds.text2), gap12,
          for (final (i, c) in shown.indexed) RowTile(lx(c['name']), sub: c['own'] == true ? t('Added by your family', 'আপনার পরিবারের যোগ করা') : null, icon: ic(c['icon'] ?? 'circle-dot'), toneIndex: i, trail: manage ? const Icon(LucideIcons.ellipsis, size: 18) : null, onTap: manage ? () => menu(c) : null),
          if (hidden.isNotEmpty) ...[
            gap16, Sec(t('Hidden', 'লুকানো')), gap8,
            for (final c in hidden) RowTile(lx(c['name']), icon: ic(c['icon'] ?? 'circle-dot'), dim: true, trailText: manage ? t('Show', 'দেখান') : null, onTap: manage ? () => hide(c, false) : null),
          ],
        ]);
      });
}

Future<void> _editBudget(BuildContext context, WidgetRef ref, Map hub, Map b) async {
  final cats = (hub['categories'] as List).cast<Map>().where((c) => c['id'] != 'pocket').toList();
  final cur = {for (final l in b['lines'] as List) l['cat']: '${l['amount']}'};
  final ctl = {for (final c in cats) c['id']: TextEditingController(text: cur[c['id']] ?? '')};
  final ok = await sheet<bool>(context, (c) => SizedBox(height: MediaQuery.sizeOf(c).height * .8, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Monthly amounts', 'মাসিক টাকা'), (ty) => ty.titleM), gap12,
        Expanded(child: ListView(children: [for (final x in cats) Padding(padding: const EdgeInsets.only(bottom: 8), child: Field(lx(x['name']), ctl[x['id']]!, kb: TextInputType.number))])),
        gap8, Btn(t('Save budget', 'বাজেট সেভ'), onTap: () => Navigator.pop(c, true)),
      ])));
  if (ok != true || !context.mounted) return;
  final lines = [for (final x in cats) if ((num.tryParse(ctl[x['id']]!.text) ?? 0) > 0) {'cat': x['id'], 'amount': num.parse(ctl[x['id']]!.text)}];
  if (await attempt(context, () => ref.api.put('/family/budget', {'month': b['month'], 'lines': lines}))) reloadFamily(ref);
}

// ---- Requests -------------------------------------------------------------------------------------------------------------

class FamilyRequestsScreen extends ConsumerWidget {
  const FamilyRequestsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) => Load('/family/requests', (o) {
        final ds = context.ds;
        final rows = o as List;
        final can = (hub as Map)['me']['can'] as Map;
        String st(String s) => switch (s) { 'PENDING' => t('Waiting', 'অপেক্ষায়'), 'APPROVED' => t('Approved', 'মঞ্জুর'), 'DECLINED' => t('Not now', 'এখন না'), _ => t('Cancelled', 'বাতিল') };
        return Screen(back: true, title: t('Spend requests', 'খরচের অনুরোধ'), children: [
          if (rows.isEmpty) Empty(t('No requests', 'কোনো অনুরোধ নেই'), t('Teens ask here, and the owner approves in one tap.', 'কিশোর-কিশোরীরা এখানে চায়, মালিক এক চাপে মঞ্জুর করেন।'), icon: LucideIcons.handCoins),
          for (final r in rows) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Avatar('${r['memberName']}', size: 36), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx('${r['memberName']} · ${taka(r['amount'])}', (ty) => ty.titleS),
                Tx('${r['reason']}', (ty) => ty.bodyM, color: ds.text2),
              ])),
              Tag(st(r['status']), i: r['status'] == 'APPROVED' ? 1 : r['status'] == 'PENDING' ? 2 : 0),
            ]),
            if (r['canDecide'] == true) ...[gap12, Row(children: [
              Expanded(child: Btn(t('Not now', 'এখন না'), kind: BtnKind.secondary, onTap: () async { if (await attempt(context, () => ref.api.post('/family/requests/${r['id']}/decide', {'approve': false}))) reloadFamily(ref); })), gap8,
              Expanded(child: Btn(t('Approve', 'মঞ্জুর'), onTap: () async {
                final id = await pickWallet(context, (hub['wallets'] as List).where((w) => w['kind'] != 'POCKET' && w['kind'] != 'SHARED').toList(), title: t('Pay from', 'কোথা থেকে দেবেন'));
                if (id != null && context.mounted && await attempt(context, () => ref.api.post('/family/requests/${r['id']}/decide', {'approve': true, 'walletId': id}))) reloadFamily(ref);
              })),
            ])],
            if (r['mine'] == true && r['status'] == 'PENDING') Btn(t('Cancel request', 'অনুরোধ বাতিল'), kind: BtnKind.text, onTap: () async { if (await attempt(context, () => ref.api.post('/family/requests/${r['id']}/cancel'))) reloadFamily(ref); }),
          ])),
        ], bottom: can['request'] == true ? [Btn(t('Ask for money', 'টাকা চাই'), icon: LucideIcons.plus, onTap: () => askMoney(context, ref))] : null);
      }));
}

// ---- Bills ------------------------------------------------------------------------------------------------------------------

class FamilyBillsScreen extends ConsumerWidget {
  const FamilyBillsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) => Load('/family/bills', (o) {
        final ds = context.ds;
        final rows = o as List;
        final h = hub as Map;
        final manage = h['me']['can']['manage'] == true;
        final adults = (h['members'] as List).where((x) => x['role'] == 'OWNER' || x['role'] == 'ADULT').toList();
        String kind(String k) => switch (k) { 'RENT' => t('Rent', 'ভাড়া'), 'UTILITY' => t('Utility', 'ইউটিলিটি'), 'SCHOOL' => t('School', 'স্কুল'), 'EMI' => t('EMI', 'কিস্তি'), 'LOAN' => t('Loan', 'ঋণ'), _ => t('Bill', 'বিল') };
        return Screen(back: true, title: t('Bills and EMI', 'বিল ও কিস্তি'), children: [
          if (rows.isEmpty) Empty(t('No bills yet', 'এখনো বিল নেই'), t('Rent, electricity, school fees, loans: add them once.', 'ভাড়া, বিদ্যুৎ, স্কুল ফি, কিস্তি: একবার যোগ করুন।'), icon: LucideIcons.receipt),
          if (rows.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final (i, b) in rows.indexed) RowTile('${b['title']}', icon: LucideIcons.receipt, toneIndex: i, dim: b['paid'] == true,
                sub: [kind(b['kind']), t('due on the ${b['dueDay']}', '${n(b['dueDay'])} তারিখে'), b['assignee'] ?? t('nobody assigned', 'কাউকে দেওয়া হয়নি'), if (b['paid'] == true) t('paid', 'দেওয়া হয়েছে')].join(' · '),
                trailText: taka(b['amount']), trailColor: b['paid'] == true ? ds.textSuccess : null,
                onTap: () async {
                  final r = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        gap16, Tx('${b['title']} · ${taka(b['amount'])}', (ty) => ty.titleM), gap16,
                        if (b['paid'] != true) ...[Btn(t('Mark paid', 'পরিশোধ হয়েছে'), onTap: () => Navigator.pop(c, 'pay')), gap8],
                        if (manage) ...[Btn(t('Who pays', 'কে দেবেন'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'assign')), gap8, Btn(t('Delete', 'মুছুন'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, 'delete'))],
                      ]));
                  if (!context.mounted) return;
                  if (r == 'pay') await payBill(context, ref, b, h['wallets'] as List);
                  if (r == 'delete' && await attempt(context, () => ref.api.delete('/family/bills/${b['id']}'))) reloadFamily(ref);
                  if (r == 'assign') {
                    final who = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [gap16, for (final a in adults) RowTile('${a['name']}', lead: Avatar('${a['name']}', size: 32), onTap: () => Navigator.pop(c, a['id'] as String))]));
                    if (who != null && context.mounted && await attempt(context, () => ref.api.patch('/family/bills/${b['id']}', {'assigneeId': who}))) reloadFamily(ref);
                  }
                }),
          ])),
          Tx(t('The person who pays gets a reminder three days before.', 'যিনি দেবেন, তিনি তিন দিন আগে মনে করিয়ে দেওয়ার বার্তা পাবেন।'), (ty) => ty.caption, color: ds.text2),
        ], bottom: manage ? [Btn(t('Add bill', 'বিল যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          final v = await askFields(context, t('New bill', 'নতুন বিল'), [(t('Name', 'নাম'), null), (t('Amount (৳)', 'টাকা (৳)'), TextInputType.number), (t('Day of month (1-28)', 'মাসের তারিখ (১-২৮)'), TextInputType.number)]);
          if (v == null || v[0].trim().isEmpty || num.tryParse(v[1]) == null) return;
          if (context.mounted && await attempt(context, () => ref.api.post('/family/bills', {'title': v[0].trim(), 'amount': num.parse(v[1]), 'dueDay': int.tryParse(v[2]) ?? 5, 'assigneeId': h['me']['id']}))) reloadFamily(ref);
        })] : null);
      }));
}

// ---- Chores rota --------------------------------------------------------------------------------------------------------------

class FamilyChoresScreen extends ConsumerWidget {
  const FamilyChoresScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (hub) => Load('/family/chores', (o) {
        final ds = context.ds;
        final rows = o as List;
        final h = hub as Map;
        final manage = h['me']['can']['manage'] == true;
        final members = (h['members'] as List);
        String days(List d) => d.isEmpty ? t('Every day', 'প্রতিদিন') : d.map((x) => dayShort(DateTime(2024, 1, 7 + (x as int)))).join(', ');
        return Screen(back: true, title: t('Chores rota', 'ঘরের কাজের পালা'), children: [
          if (rows.isEmpty) Empty(t('No chores yet', 'এখনো কোনো কাজ নেই'), t('Share the housework: one person each day, in turn.', 'ঘরের কাজ ভাগ করুন: পালা করে প্রতিদিন একজন।'), icon: LucideIcons.listChecks),
          for (final c in rows) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [IconBadge(ic(c['icon']), size: 36), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(c['title']), (ty) => ty.titleS), Tx('${days(c['days'] as List)}${num0(c['reward']) > 0 ? ' · ${t('reward', 'পুরস্কার')} ${taka(c['reward'])}' : ''}', (ty) => ty.caption, color: ds.text2)]))]),
            gap8,
            Wrap(spacing: 6, runSpacing: 6, children: [for (final r in c['rota'] as List) Pill('${r['name']}', selected: r['id'] == c['today'])]),
            if (manage) Row(mainAxisAlignment: MainAxisAlignment.end, children: [
              Btn(t('Change turns', 'পালা বদলান'), kind: BtnKind.text, wide: false, onTap: () async {
                final sel = {for (final r in c['rota'] as List) r['id'] as String};
                final ok = await sheet<bool>(context, (x) => StatefulBuilder(builder: (x, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      gap16, Tx(t('Who takes turns?', 'কারা পালা করবে?'), (ty) => ty.titleM), gap8,
                      for (final m in members) RowTile('${m['name']}', lead: Avatar('${m['name']}', size: 32), sub: roleName(m['role']), trail: CheckDot(sel.contains(m['id'])), onTap: () => set(() => sel.contains(m['id']) ? sel.remove(m['id']) : sel.add(m['id']))),
                      gap12, Btn(t('Save', 'সেভ'), onTap: () => Navigator.pop(x, true)),
                    ])));
                if (ok == true && sel.isNotEmpty && context.mounted && await attempt(context, () => ref.api.patch('/family/chores/${c['id']}', {'rota': sel.toList()}))) reloadFamily(ref);
              }),
              Btn(t('Remove', 'বাদ দিন'), kind: BtnKind.text, wide: false, onTap: () async { if (await attempt(context, () => ref.api.delete('/family/chores/${c['id']}'))) reloadFamily(ref); }),
            ]),
          ])),
        ], bottom: manage ? [Btn(t('Add chore', 'কাজ যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          final v = await askFields(context, t('New chore', 'নতুন কাজ'), [(t('Chore', 'কাজ'), null), (t('Reward for kids (৳, optional)', 'বাচ্চাদের পুরস্কার (৳, ঐচ্ছিক)'), TextInputType.number)]);
          if (v == null || v[0].trim().isEmpty) return;
          if (context.mounted && await attempt(context, () => ref.api.post('/family/chores', {'title': v[0].trim(), 'reward': num.tryParse(v[1]) ?? 0, 'rota': [for (final m in members) m['id']]}))) reloadFamily(ref);
        })] : null);
      }));
}

// ---- Family bazar (live ticks) -----------------------------------------------------------------------------------------------

class FamilyBazarScreen extends ConsumerStatefulWidget {
  const FamilyBazarScreen({super.key});
  @override
  ConsumerState<FamilyBazarScreen> createState() => _FamilyBazarState();
}

class _FamilyBazarState extends ConsumerState<FamilyBazarScreen> {
  Timer? timer;
  @override
  void initState() {
    super.initState();
    // Bazar mode: other adults' ticks appear within a few seconds.
    timer = Timer.periodic(const Duration(seconds: 6), (_) { if (mounted) ref.invalidate(getProvider('/family/bazar')); });
  }
  @override
  void dispose() { timer?.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Load(_hub, (hub) => Load('/family/bazar', (o) {
        final ds = context.ds;
        final b = o as Map;
        final items = b['items'] as List;
        final runs = [('MONTHLY', t('Monthly', 'মাসিক')), ('WEEKLY', t('Weekly', 'সাপ্তাহিক')), ('DAILY', t('Daily', 'দৈনিক'))];
        final manage = (hub as Map)['me']['can']['manage'] == true;
        Future<void> editItem(Map i) async {
          final v = await askFields(context, lx(i['label'] ?? i['name']), [(t('Quantity', 'পরিমাণ'), const TextInputType.numberWithOptions(decimal: true)), (t('Unit (kg, L, pcs)', 'একক (কেজি, লিটার, পিস)'), null), (t('Price for this amount (৳)', 'এই পরিমাণের দাম (৳)'), TextInputType.number)],
              initial: ['${i['qty'] ?? ''}', '${i['unit'] ?? ''}', '${i['price'] ?? ''}']);
          if (v == null || !context.mounted) return;
          final qty = num.tryParse(v[0].replaceAll(',', '.')), price = num.tryParse(v[2]);
          await attempt(context, () => ref.api.patch('/family/bazar/items/${i['id']}', {if (qty != null && qty > 0) 'qty': qty, if (v[1].isNotEmpty) 'unit': v[1], if (price != null && price >= 0) 'price': price}));
          ref.reload(['/family/bazar']);
        }
        return Screen(back: true, title: t('Family bazar', 'পরিবারের বাজার'), sub: t('For ${b['familySize']} people · live with your family', '${n(b['familySize'])} জনের জন্য · পরিবারের সাথে একসাথে'),
            actionIcon: manage ? LucideIcons.users : null, onAction: () async {
              final v = await askText(context, t('How many people eat at home?', 'বাসায় কতজন খান?'), initial: '${b['familySize']}', kb: TextInputType.number);
              if (v == null || int.tryParse(v) == null) return;
              await ref.api.put('/family/bazar', {'familySize': int.parse(v)});
              ref.reload(['/family/bazar', _hub]);
            }, children: [
          Stats([(taka(b['estimate']), t('Estimate', 'আনুমানিক')), (taka(b['bought']), t('Bought', 'কেনা হয়েছে')), ('${n(items.where((i) => i['done'] == true).length)}/${n(items.length)}', t('Items', 'জিনিস'))], colored: true),
          for (final r in runs) if (items.any((i) => i['run'] == r.$1)) ...[
            Sec(r.$2, sub: r == runs.first ? t('Tap the pencil to set your own amount and price.', 'নিজের পরিমাণ ও দাম দিতে পেনসিলে চাপুন।') : null),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [
              for (final i in items.where((i) => i['run'] == r.$1)) InkWell(
                  onTap: () async { await ref.api.patch('/family/bazar/items/${i['id']}', {'done': i['done'] != true}); ref.reload(['/family/bazar']); },
                  onLongPress: () => editItem(i),
                  child: Padding(padding: const EdgeInsets.symmetric(vertical: 9), child: Row(children: [
                    CheckDot(i['done'] == true, size: 22), gap12,
                    Expanded(child: Tx(lx(i['label'] ?? i['name']), (ty) => ty.bodyM, color: i['done'] == true ? ds.text2 : null)),
                    Tx('${n(i['qty'])} ${i['unit']}', (ty) => ty.caption, color: ds.text2), gap12,
                    SizedBox(width: 72, child: Tx(i['price'] == null ? '' : taka(i['price']), (ty) => ty.label, align: TextAlign.right)),
                    IconButton(tooltip: t('Change amount and price', 'পরিমাণ ও দাম বদলান'), visualDensity: VisualDensity.compact, icon: Icon(LucideIcons.pencil, size: 16, color: ds.text2), onPressed: () => editItem(i)),
                  ]))),
            ])),
          ],
          Tx(t('Anyone in the family can tick while shopping; it updates on every phone.', 'কেনার সময় পরিবারের যে কেউ টিক দিতে পারেন; সবার ফোনে দেখা যায়।'), (ty) => ty.caption, color: ds.text2),
        ], bottom: [
          Btn(t('Post bazar spend to the budget', 'বাজারের খরচ বাজেটে লিখুন'), icon: LucideIcons.receipt, onTap: () async {
            final amt = await askText(context, t('How much did the bazar cost? (৳)', 'বাজারে কত খরচ হলো? (৳)'), kb: TextInputType.number);
            if (amt == null || num.tryParse(amt) == null || !context.mounted) return;
            final id = await pickWallet(context, (hub['wallets'] as List).where((w) => w['kind'] != 'POCKET' && w['kind'] != 'SHARED').toList());
            if (id == null || !context.mounted) return;
            if (await attempt(context, () => ref.api.post('/family/bazar/post', {'walletId': id, 'amount': num.parse(amt)}))) { reloadFamily(ref); if (context.mounted) toast(context, t('Added to বাজার', 'বাজার খাতে যোগ হয়েছে')); }
          }),
          Btn(t('Add item', 'জিনিস যোগ'), kind: BtnKind.text, icon: LucideIcons.plus, onTap: () async {
            final v = await askFields(context, t('Add to bazar', 'বাজারে যোগ'), [(t('Name', 'নাম'), null), (t('Quantity', 'পরিমাণ'), TextInputType.number), (t('Unit (kg, L, pcs)', 'একক (কেজি, লিটার, পিস)'), null)]);
            if (v == null || v[0].isEmpty) return;
            await ref.api.post('/family/bazar/items', {'name': v[0], 'qty': num.tryParse(v[1]) ?? 1, 'unit': v[2].isEmpty ? 'pcs' : v[2]});
            ref.reload(['/family/bazar']);
          }),
        ]);
      }));
}

// ---- Settle up ------------------------------------------------------------------------------------------------------------

class FamilySettleScreen extends ConsumerWidget {
  const FamilySettleScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/family/settle', (o) {
        final ds = context.ds;
        final s = o as Map;
        final tr = s['transfers'] as List;
        return Screen(back: true, title: t('Settle up', 'হিসাব মেলানো'), sub: t('Costs adults paid from their own pocket, shared equally', 'প্রাপ্তবয়স্কদের নিজের পকেট থেকে দেওয়া খরচ, সমান ভাগে'), children: [
          Stats([(taka(s['total']), t('Shared costs', 'ভাগের খরচ')), (taka(s['share']), t('Each person\'s share', 'প্রত্যেকের ভাগ'))]),
          if (tr.isEmpty) Box(color: ds.successSoft, shadow: false, child: Row(children: [const Icon(LucideIcons.circleCheck, color: Ds.success), gap12, Expanded(child: Tx(t('All even. Nobody owes anything.', 'সব সমান। কারো কাছে কারো পাওনা নেই।'), (ty) => ty.bodyM))]))
          else for (final x in tr) Box(child: Row(children: [
            Avatar('${x['fromName']}', size: 36), gap8, const Icon(LucideIcons.arrowRight, size: 18), gap8, Avatar('${x['toName']}', size: 36), gap12,
            Expanded(child: Tx(t('${x['fromName']} gives ${x['toName']}', '${x['fromName']} দেবেন ${x['toName']}-কে'), (ty) => ty.bodyM)),
            Tx(taka(x['amount']), (ty) => ty.titleS),
          ])),
          Sec(t('Paid so far', 'এ পর্যন্ত দিয়েছেন')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final b in s['balances'] as List) RowTile('${b['name']}', lead: Avatar('${b['name']}', size: 32), trailText: taka(b['paid']))])),
          if ((s['contributions'] as List).isNotEmpty) ...[
            Sec(t('Given to the family pot', 'সংসারে দিয়েছেন')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final b in s['contributions'] as List) RowTile('${b['name']}', lead: Avatar('${b['name']}', size: 32), sub: num0(b['remittance']) > 0 ? t('incl. remittance', 'রেমিট্যান্স সহ') : null, trailText: taka(b['amount']))])),
          ],
        ]);
      });
}

// ---- Settings: invite, members, roles, permissions, privacy, leave ------------------------------------------------------------

class FamilySettingsScreen extends ConsumerWidget {
  const FamilySettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_hub, (o) {
        final ds = context.ds;
        final m = o as Map;
        if (m['family'] == null) return const FamilyScreen();
        final f = m['family'] as Map, me = m['me'] as Map, can = me['can'] as Map;
        final s = (f['settings'] as Map?) ?? const {};
        final members = m['members'] as List;
        Future<void> setS(Map<String, Object?> v) async { if (await attempt(context, () => ref.api.patch('/family/settings', v))) reloadFamily(ref); }
        return Screen(back: true, title: t('Family settings', 'পরিবারের সেটিংস'), children: [
          if (f['code'] != null) Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Invite with this code', 'এই কোড দিয়ে আমন্ত্রণ'), (ty) => ty.label), gap8,
            Row(children: [
              Expanded(child: Tx('${f['code']}', (ty) => ty.display.copyWith(letterSpacing: 4))),
              CircleBtn(LucideIcons.copy, onTap: () { Clipboard.setData(ClipboardData(text: '${f['code']}')); toast(context, t('Copied', 'কপি হয়েছে')); }), gap8,
              CircleBtn(LucideIcons.share2, filled: true, onTap: () => SharePlus.instance.share(ShareParams(text: t('Join our family on DayScore with code ${f['code']}', 'DayScore-এ আমাদের পরিবারে যোগ দিন, কোড: ${f['code']}')))),
            ]),
            Tx(t('Up to 10 members. One person belongs to one family.', 'সর্বোচ্চ ১০ জন। একজন একটি পরিবারেই থাকতে পারেন।'), (ty) => ty.caption, color: ds.text2),
          ])),
          Sec(t('Members', 'সদস্য')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final x in members) RowTile('${x['name']}${x['isMe'] == true ? t(' (you)', ' (আপনি)') : ''}', lead: Avatar('${x['name']}', size: 36),
                sub: '${roleName(x['role'])}${(x['relation'] ?? '') != '' ? ' · ${x['relation']}' : ''}', chev: can['admin'] == true && x['role'] != 'OWNER',
                onTap: can['admin'] == true && x['role'] != 'OWNER' ? () => _memberSheet(context, ref, x) : x['isMe'] == true ? () async {
                  final v = await askText(context, t('How are you related? (e.g. Mother)', 'সম্পর্ক কী? (যেমন মা)'), initial: '${x['relation'] ?? ''}');
                  if (v != null && context.mounted && await attempt(context, () => ref.api.patch('/family/members/${x['id']}', {'relation': v}))) reloadFamily(ref);
                } : null),
          ])),
          Row(children: [
            Expanded(child: Btn(t('Add a child', 'সন্তান যোগ'), kind: BtnKind.soft, icon: LucideIcons.baby, onTap: () => _addChild(context, ref))), gap8,
            Expanded(child: Btn(t('Show an account', 'অ্যাকাউন্ট দেখান'), kind: BtnKind.secondary, icon: LucideIcons.eye, onTap: () => _shareAccount(context, ref))),
          ]),
          if (can['admin'] == true) ...[
            Sec(t('What adults can do', 'প্রাপ্তবয়স্করা কী পারবেন')),
            Box(child: Column(children: [
              _SwRow(t('Change budgets, bills and goals', 'বাজেট, বিল ও লক্ষ্য বদলানো'), s['adultsManage'] == true, (v) => setS({'adultsManage': v})),
              _SwRow(t('Approve spend requests', 'খরচের অনুরোধ মঞ্জুর'), s['adultsApprove'] == true, (v) => setS({'adultsApprove': v})),
              _SwRow(t('Edit or delete others\' entries', 'অন্যের হিসাব বদলানো বা মোছা'), s['adultsEditOthers'] == true, (v) => setS({'adultsEditOthers': v})),
              _SwRow(t('Big spends need approval', 'বড় খরচে অনুমোদন লাগবে'), s['adultRequestOver'] != null, (v) async {
                if (!v) return setS({'adultRequestOver': null});
                final x = await askText(context, t('Above how much? (৳)', 'কত টাকার বেশি হলে? (৳)'), initial: '2000', kb: TextInputType.number);
                if (x != null && num.tryParse(x) != null) await setS({'adultRequestOver': num.parse(x)});
              }, sub: s['adultRequestOver'] != null ? t('Above ${taka(s['adultRequestOver'])}', '${taka(s['adultRequestOver'])}-এর বেশি') : null),
            ])),
          ],
          Box(color: ds.infoSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(LucideIcons.lock, size: 20, color: Ds.info), gap12,
            Expanded(child: Tx(t('Your own wallets are never shown to the family, not even to the owner. Family money is not used for ads, circles, leaderboards or the AI companion.', 'আপনার নিজের ওয়ালেট পরিবারকে, এমনকি মালিককেও, কখনো দেখানো হয় না। পরিবারের টাকার তথ্য বিজ্ঞাপন, সার্কেল, লিডারবোর্ড বা এআই সঙ্গীতে ব্যবহার হয় না।'), (ty) => ty.caption)),
          ])),
          Btn(t('Download my entries (CSV)', 'আমার হিসাব নামান (CSV)'), kind: BtnKind.secondary, icon: LucideIcons.download, onTap: () async {
            final x = await ref.api.get('/family/my-entries') as Map;
            await _shareCsv('${x['csv']}');
          }),
          if (can['admin'] == true && members.any((x) => x['role'] == 'ADULT')) Btn(t('Hand the family to another adult', 'অন্য প্রাপ্তবয়স্ককে মালিকানা দিন'), kind: BtnKind.text, onTap: () async {
            final adults = members.where((x) => x['role'] == 'ADULT').toList();
            final who = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [gap16, for (final a in adults) RowTile('${a['name']}', lead: Avatar('${a['name']}', size: 32), onTap: () => Navigator.pop(c, a['id'] as String))]));
            if (who != null && context.mounted && await confirm(context, t('Hand over?', 'মালিকানা দেবেন?'), t('They become the owner and you become an adult member.', 'তিনি মালিক হবেন, আপনি প্রাপ্তবয়স্ক সদস্য।'), t('Hand over', 'দিন')) && context.mounted) {
              if (await attempt(context, () => ref.api.post('/family/transfer', {'memberId': who}))) reloadFamily(ref);
            }
          }),
          Btn(t('Leave family', 'পরিবার ছাড়ুন'), kind: BtnKind.danger, onTap: () async {
            if (!await confirm(context, t('Leave the family?', 'পরিবার ছাড়বেন?'), t('You leave now; nobody can stop it. Your own entries come with you as a CSV. Shared history stays with the family under your name.', 'এখনই ছাড়বেন; কেউ আটকাতে পারবে না। আপনার নিজের হিসাব CSV হিসেবে পাবেন। যৌথ হিসাব আপনার নামসহ পরিবারে থাকবে।'), t('Leave', 'ছাড়ুন'), danger: true)) return;
            try {
              final x = await ref.api.post('/family/leave') as Map;
              await _shareCsv('${x['csv']}');
              reloadFamily(ref);
              if (context.mounted) context.go('/me');
            } on ApiError catch (e) {
              if (context.mounted) toast(context, e.message);
            }
          }),
        ]);
      });
}

Future<void> _shareCsv(String csv) => SharePlus.instance.share(ShareParams(files: [XFile.fromData(utf8.encode(csv), mimeType: 'text/csv', name: 'family-entries.csv')], fileNameOverrides: ['family-entries.csv']));

class _SwRow extends StatelessWidget {
  const _SwRow(this.label, this.on, this.onChanged, {this.sub});
  final String label;
  final String? sub;
  final bool on;
  final ValueChanged<bool> onChanged;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(label, (ty) => ty.bodyM), if (sub != null) Tx(sub!, (ty) => ty.caption, color: context.ds.text2)])),
        Sw(on, onChanged: onChanged),
      ]));
}

const _perms = [
  ('approve', 'approve requests', 'অনুরোধ মঞ্জুর'),
  ('manage', 'manage budgets and bills', 'বাজেট ও বিল ঠিক করা'),
  ('children', "see the children's growth and vaccine records", 'সন্তানদের বৃদ্ধি ও টিকার রেকর্ড দেখা'),
];
bool perm(Map x, String k) => (x['permissions'] as Map?)?[k] == true;

Future<void> _memberSheet(BuildContext context, WidgetRef ref, Map x) async {
  final r = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx('${x['name']} · ${roleName(x['role'])}', (ty) => ty.titleM), gap16,
        if (x['role'] == 'ADULT') ...[Btn(t('Make teen (13-17)', 'কিশোর-কিশোরী করুন'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'TEEN')), gap8],
        if (x['role'] == 'TEEN') ...[Btn(t('Make adult', 'প্রাপ্তবয়স্ক করুন'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'ADULT')), gap8],
        if (x['role'] == 'ADULT') ...[
          for (final (k, en, bn) in _perms) ...[
            Btn(perm(x, k) ? t('Stop: $en', 'বন্ধ: $bn') : t('Allow: $en', 'অনুমতি: $bn'), kind: perm(x, k) ? BtnKind.soft : BtnKind.secondary, onTap: () => Navigator.pop(c, k)), gap8,
          ],
        ],
        Btn(t('Remove from family', 'পরিবার থেকে বাদ'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, 'remove')),
      ]));
  if (r == null || !context.mounted) return;
  final call = switch (r) {
    'TEEN' || 'ADULT' => () => ref.api.patch('/family/members/${x['id']}', {'role': r}),
    'approve' || 'manage' || 'children' => () => ref.api.patch('/family/members/${x['id']}', {'permissions': {r: !perm(x, r)}}),
    _ => () => ref.api.delete('/family/members/${x['id']}'),
  };
  if (r == 'remove' && !await confirm(context, t('Remove ${x['name']}?', '${x['name']}-কে বাদ দেবেন?'), t('Their own entries stay with them. Shared history stays with the family.', 'তাঁর নিজের হিসাব তাঁর কাছেই থাকবে। যৌথ হিসাব পরিবারে থাকবে।'), t('Remove', 'বাদ দিন'), danger: true)) return;
  if (context.mounted && await attempt(context, call)) reloadFamily(ref);
}

Future<void> _addChild(BuildContext context, WidgetRef ref) async {
  final kids = await ref.api.get('/health/children') as List? ?? const [];
  if (!context.mounted) return;
  if (kids.isEmpty) {
    toast(context, t('Add a child profile first in Children.', 'আগে "সন্তান" অংশে প্রোফাইল যোগ করুন।'));
    return context.push('/kids').then((_) {});
  }
  final id = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [gap16, Tx(t('Which child?', 'কোন সন্তান?'), (ty) => ty.titleM), gap8, for (final k in kids) RowTile('${k['name']}', lead: Avatar('${k['name']}', size: 32), sub: '${k['birthYear']}', onTap: () => Navigator.pop(c, k['id'] as String))]));
  if (id != null && context.mounted && await attempt(context, () => ref.api.post('/family/children', {'childId': id}))) reloadFamily(ref);
}

Future<void> _shareAccount(BuildContext context, WidgetRef ref) async {
  final x = await ref.api.get('/finance/accounts') as Map;
  final accs = x['accounts'] as List;
  if (!context.mounted) return;
  if (accs.isEmpty) return toast(context, t('You have no accounts yet. Add one in Money → Accounts.', 'এখনো কোনো অ্যাকাউন্ট নেই। হিসাব → অ্যাকাউন্টে যোগ করুন।'));
  final id = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Show one account to the family', 'একটি অ্যাকাউন্ট পরিবারকে দেখান'), (ty) => ty.titleM), gap4,
        Tx(t('They see its balance and entries, read-only. Your other accounts stay private.', 'তাঁরা শুধু ব্যালান্স ও হিসাব দেখবেন, বদলাতে পারবেন না। বাকি অ্যাকাউন্ট গোপন থাকবে।'), (ty) => ty.caption, color: c.ds.text2), gap8,
        for (final a in accs) RowTile('${a['name']}', icon: LucideIcons.wallet, trailText: taka(a['balance']), onTap: () => Navigator.pop(c, a['id'] as String)),
      ]));
  if (id != null && context.mounted && await attempt(context, () => ref.api.post('/family/wallets/share', {'accountId': id}))) {
    reloadFamily(ref);
    if (context.mounted) toast(context, t('Shared with your family', 'পরিবারের সাথে শেয়ার হয়েছে'));
  }
}
