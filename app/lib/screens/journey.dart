import '../ui/kit.dart';

/// Progression journey (Phase 3 Part 10.5): each active habit as a road with levels, where the person is, the next
/// step and when it comes, the ceiling flag ("enough for your goal") and the maintain badge.
class JourneyScreen extends ConsumerWidget {
  const JourneyScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/journey', (d) {
        final j = d as Map;
        final tracks = (j['tracks'] as List?) ?? const [];
        if (j['started'] != true || tracks.isEmpty) return _Start(j);
        return _Roads(j);
      });
}

String goalName(Map j, String? g) => lx(((j['goals'] as List?) ?? const []).cast<Map>().where((x) => x['goal'] == g).firstOrNull?['name']) ;

String unitText(String? u, num v) => switch (u) {
      'steps' => t('${_fmt(v)} steps', '${n(_fmt(v))} কদম'),
      'pages' => v < 0.5 ? t('3 ayat', '৩ আয়াত') : t('${_fmt(v)} pages', '${n(_fmt(v))} পৃষ্ঠা'),
      'minutes' => t('${_fmt(v)} min', '${n(_fmt(v))} মিনিট'),
      'glasses' => t('${_fmt(v)} glasses', '${n(_fmt(v))} গ্লাস'),
      'percent' => '${n(_fmt(v))}%',
      'minutes after 9 pm' => _bed(v),
      _ => n(_fmt(v)),
    };
String _fmt(num v) => v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(v < 1 ? 2 : 1);
String _bed(num m) { final total = 21 * 60 + m.round(); final h = (total ~/ 60) % 24, mm = total % 60; final h12 = h % 12 == 0 ? 12 : h % 12; return n('$h12:${mm.toString().padLeft(2, '0')} ${h < 12 ? 'AM' : 'PM'}'); }

String chainDose(Map tr) {
  final per = ((tr['perSet'] as List?) ?? const []).map((x) => (x as num).toInt()).toList();
  if (per.isEmpty) return '';
  final sec = tr['unit'] == 'sec';
  final same = per.every((x) => x == per.first);
  final each = sec ? t('${per.first} sec', '${n(per.first)} সেকেন্ড') : t('${per.first}', n(per.first));
  return same ? '${n(per.length)} × $each' : per.map((x) => n(x)).join(' + ');
}

class _Roads extends ConsumerWidget {
  const _Roads(this.j);
  final Map j;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final tracks = (j['tracks'] as List).cast<Map>();
    final phase = j['phase'] as Map?;
    final offer = j['offer'] as Map? ?? const {};
    final moreChains = ((offer['chains'] as List?) ?? const []).cast<Map>().where((c) => c['active'] != true).toList();
    final moreHabits = ((offer['habits'] as List?) ?? const []).cast<Map>().where((c) => c['active'] != true).toList();
    final limited = (j['limitedBy'] as List?) ?? const [];
    return Screen(back: true, title: t('My journey', 'আমার যাত্রা'), onRefresh: () async => ref.reload(['/journey']), children: [
      Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Goal', 'লক্ষ্য'), (ty) => ty.caption, color: ds.text2),
            Tx(goalName(j, j['goal']), (ty) => ty.titleM),
          ])),
          Btn(t('Change', 'বদলান'), kind: BtnKind.secondary, wide: false, onTap: () => _goal(context, ref)),
        ]),
        if (phase != null) ...[gap8, Tx(_phase(phase), (ty) => ty.bodyM, color: ds.text2)],
        if (limited.isNotEmpty) ...[gap8, Tx(t('Kept gentler for: ${limited.map((x) => lx(x['name'])).join(', ')}', 'যে কারণে কম রাখা হয়েছে: ${limited.map((x) => lx(x['name'])).join(', ')}'), (ty) => ty.caption, color: ds.text2)],
      ])),
      for (final tr in tracks) tr['kind'] == 'CHAIN' ? _ChainCard(tr, j) : _HabitCard(tr),
      if (moreChains.isNotEmpty || moreHabits.isNotEmpty) ...[
        Sec(t('Add a road', 'নতুন যাত্রা যোগ করুন')),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
          for (final c in moreChains) RowTile(lx(c['name']), icon: LucideIcons.dumbbell, sub: t('Starts at ${lx(c['first'])}', 'শুরু: ${lx(c['first'])}'), trail: Icon(LucideIcons.plus, color: ds.brand),
              onTap: () => attempt(context, () async { await ref.api.post('/journey/chains/${c['id']}', {'self': 'NEW'}); ref.reload(['/journey']); })),
          for (final h in moreHabits) RowTile(lx(h['name']), icon: LucideIcons.trendingUp, sub: lx(h['note']), trail: Icon(LucideIcons.plus, color: ds.brand),
              onTap: () => attempt(context, () async { await ref.api.post('/journey/habits/${h['id']}', {}); ref.reload(['/journey']); })),
        ])),
      ],
      Tx(t('Nobody needs endless reps. Each road stops at the level that is enough for your goal and health, then keeps you there.', 'কাউকে অনন্ত বার করতে হবে না। প্রতিটি যাত্রা আপনার লক্ষ্য ও স্বাস্থ্যের জন্য যথেষ্ট লেভেলে থামে, তারপর সেখানেই ধরে রাখে।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
    ]);
  }

  String _phase(Map p) {
    final m = (p['minutes'] as List).map((x) => n(x)).join('–');
    return switch (p['id']) {
      'FOUNDATION' => t('Foundation weeks · $m min sessions', 'ভিত গড়ার সপ্তাহ · $m মিনিটের সেশন'),
      'BUILD' => t('Building weeks · $m min sessions', 'গড়ে তোলার সপ্তাহ · $m মিনিটের সেশন'),
      'STRONG' => t('Strong weeks · $m min sessions', 'শক্ত হওয়ার সপ্তাহ · $m মিনিটের সেশন'),
      _ => t('Maintain · $m min, 2-3 days a week', 'ধরে রাখা · $m মিনিট, সপ্তাহে ২-৩ দিন'),
    };
  }

  Future<void> _goal(BuildContext context, WidgetRef ref) async {
    final goals = ((j['goals'] as List?) ?? const []).cast<Map>();
    final g = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Tx(t('Your goal', 'আপনার লক্ষ্য'), (ty) => ty.titleM)),
      for (final x in goals) RowTile(lx(x['name']), sub: t('${x['weeklyMinutes']} min a week · ${x['strengthDays']} strength days', 'সপ্তাহে ${n(x['weeklyMinutes'])} মিনিট · ${n(x['strengthDays'])} দিন শক্তির ব্যায়াম'), trail: RadioDot(x['goal'] == j['goal']), onTap: () => Navigator.pop(c, x['goal'])),
      gap8,
      Tx(t('A higher goal raises your finish line through harder variations. The app never pushes you to change it.', 'বড় লক্ষ্য কঠিন ধরনের ব্যায়ামে শেষ সীমা বাড়ায়। অ্যাপ কখনো বদলাতে চাপ দেবে না।'), (ty) => ty.caption, color: c.ds.text2),
    ]));
    if (g == null || g == j['goal'] || !context.mounted) return;
    await attempt(context, () async { await ref.api.post('/journey/goal', {'goal': g}); ref.reload(['/journey']); });
  }
}

class _ChainCard extends ConsumerWidget {
  const _ChainCard(this.tr, this.j);
  final Map tr, j;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final road = ((tr['road'] as List?) ?? const []).cast<Map>();
    final maintain = tr['phase'] == 'MAINTAIN';
    final paused = tr['phase'] == 'PAUSED';
    final next = DateTime.tryParse(tr['nextWeek'] ?? '');
    final days = next == null ? null : next.difference(DateTime.now()).inDays + 1;
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        IconBadge(LucideIcons.dumbbell, size: 40), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(tr['name']), (ty) => ty.titleS),
          Tx(t('Level ${tr['level']} of ${tr['of']} — ${lx(tr['itemName'])}', 'লেভেল ${n(tr['level'])} / ${n(tr['of'])} — ${lx(tr['itemName'])}'), (ty) => ty.caption, color: ds.text2),
        ])),
        if (maintain) _badge(context, t('Maintain', 'ধরে রাখা'), Ds.success, LucideIcons.flag)
        else if (paused) _badge(context, t('Paused', 'থামানো'), Ds.danger, LucideIcons.pause)
        else if (tr['deload'] == true) _badge(context, t('Light week', 'হালকা সপ্তাহ'), Ds.info, LucideIcons.feather),
      ]),
      gap12,
      // The road: one dot per level up to the person's finish line.
      Row(children: [
        for (var k = 0; k < road.length; k++) ...[
          Expanded(child: Column(children: [
            Container(height: 6, decoration: BoxDecoration(color: road[k]['done'] == true || road[k]['current'] == true ? ds.accent : ds.muted, borderRadius: BorderRadius.circular(3))),
            gap4,
            Icon(k == road.length - 1 ? LucideIcons.flag : road[k]['current'] == true ? LucideIcons.mapPin : LucideIcons.circle, size: road[k]['current'] == true ? 18 : 12, color: road[k]['current'] == true ? ds.brand : k == road.length - 1 ? Ds.success : ds.borderStrong),
          ])),
          if (k < road.length - 1) gap4,
        ],
      ]),
      gap12,
      Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('This week', 'এই সপ্তাহ'), (ty) => ty.caption, color: ds.text2),
          Tx('${chainDose(tr)} ${tr['unit'] == 'sec' ? '' : lx(tr['itemName'])}', (ty) => ty.titleS),
        ])),
        if (!maintain && !paused && days != null) Tx(t('Next step in $days days', '${n(days)} দিন পর পরের ধাপ'), (ty) => ty.caption, color: ds.text2),
      ]),
      if (maintain) ...[gap8, Box(color: ds.successSoft, shadow: false, pad: const EdgeInsets.all(12), child: Tx(lx(j['maintainText']), (ty) => ty.bodyM))]
      else if (tr['ceiling'] != null) ...[gap8, Tx(t('Finish line: ${lx(tr['ceiling']['itemName'])} ${tr['ceiling']['sets']} × ${tr['ceiling']['reps']} — enough for your goal', 'শেষ সীমা: ${lx(tr['ceiling']['itemName'])} ${n(tr['ceiling']['sets'])} × ${n(tr['ceiling']['reps'])} — আপনার লক্ষ্যের জন্য যথেষ্ট'), (ty) => ty.caption, color: ds.text2)],
      gap12,
      Wrap(spacing: 8, runSpacing: 8, children: [
        if (paused) Pill(t('Resume gently', 'আস্তে আবার শুরু'), selected: true, onTap: () => attempt(context, () async { await ref.api.post('/journey/${tr['id']}/resume', {}); ref.reload(['/journey']); }))
        else Pill(t('How was it?', 'কেমন লাগল?'), onTap: () => _rate(context, ref)),
        if (ref.on('programs.progression.retest') && j['noMaxTests'] != true) Pill(t('Re-test', 'পুনঃপরীক্ষা'), onTap: () => _retest(context, ref)),
        Pill(t('Stop this road', 'এই যাত্রা বন্ধ'), onTap: () async {
          if (await confirm(context, t('Stop this road?', 'এই যাত্রা বন্ধ করবেন?'), t('You can add it again any time.', 'যেকোনো সময় আবার যোগ করতে পারবেন।'), t('Stop', 'বন্ধ'))) {
            if (context.mounted) await attempt(context, () async { await ref.api.post('/journey/${tr['id']}/stop', {}); ref.reload(['/journey']); });
          }
        }),
      ]),
    ]));
  }

  Widget _badge(BuildContext context, String text, Color c, IconData icon) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: c.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 14, color: c), gap4, Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: c))]));

  Future<void> _rate(BuildContext context, WidgetRef ref) async {
    final opts = [('EASY', t('Easy', 'সহজ')), ('OK', t('OK', 'ঠিক আছে')), ('HARD', t('Hard', 'কঠিন')), ('CANT', t("Couldn't do it", 'পারিনি')), ('PAIN', t('It hurt', 'ব্যথা লেগেছে'))];
    final r = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Tx(t('How was today\'s ${lx(tr['itemName'])}?', 'আজকের ${lx(tr['itemName'])} কেমন লাগল?'), (ty) => ty.titleM)),
      for (final (k, l) in opts) RowTile(l, onTap: () => Navigator.pop(c, k)),
    ]));
    if (r == null || !context.mounted) return;
    await attempt(context, () async {
      final res = await ref.api.post('/journey/chains/${tr['id']}/rate', {'rating': r}) as Map;
      ref.reload(['/journey']);
      if (res['safety'] == true && context.mounted) {
        await confirm(context, t('We paused this movement', 'এই ব্যায়ামটি থামানো হলো'), t('Rest it until the pain is gone. If pain is sharp, lasts more than a few days, or comes with chest pain, dizziness or numbness, see a doctor.', 'ব্যথা না যাওয়া পর্যন্ত বিশ্রাম দিন। তীব্র ব্যথা, কয়েক দিনের বেশি থাকা, অথবা বুকে ব্যথা, মাথা ঘোরা বা অবশ লাগলে ডাক্তার দেখান।'), t('OK', 'ঠিক আছে'));
      }
    });
  }

  Future<void> _retest(BuildContext context, WidgetRef ref) async {
    final ctl = TextEditingController();
    final v = await sheet<int>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Tx(t('Re-test', 'পুনঃপরীক্ষা'), (ty) => ty.titleM)),
      Tx(t('Do as many as you comfortably can, with good form, then type the number.', 'ভালো ভঙ্গিতে আরামে যতগুলো পারেন করুন, তারপর সংখ্যাটি লিখুন।'), (ty) => ty.bodyM), gap12,
      Field(t('Comfortable count (or seconds for a hold)', 'আরামে কতগুলো (ধরে রাখলে সেকেন্ড)'), ctl, kb: TextInputType.number, autofocus: true), gap12,
      Btn(t('Save', 'সেভ'), onTap: () => Navigator.pop(c, int.tryParse(ctl.text.trim()))),
    ]));
    if (v == null || !context.mounted) return;
    await attempt(context, () async { await ref.api.post('/journey/chains/${tr['id']}/retest', {'value': v}); ref.reload(['/journey']); });
  }
}

class _HabitCard extends ConsumerWidget {
  const _HabitCard(this.tr);
  final Map tr;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final start = (tr['start'] as num).toDouble(), target = (tr['target'] as num).toDouble(), ceiling = (tr['ceiling'] as num).toDouble();
    final down = (tr['direction'] ?? 1) < 0;
    final span = (ceiling - start).abs();
    final progress = span == 0 ? 1.0 : ((target - start).abs() / span);
    final maintain = tr['phase'] == 'MAINTAIN';
    final next = DateTime.tryParse(tr['nextChange'] ?? '');
    final days = next == null ? null : next.difference(DateTime.now()).inDays + 1;
    final auto = tr['id'] == 'walking' || tr['id'] == 'water';
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        IconBadge(_icon(tr['id']), size: 40), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(tr['name']), (ty) => ty.titleS),
          Tx(down ? t('Target now: ${unitText(tr['unit'], target)}', 'এখনকার লক্ষ্য: ${unitText(tr['unit'], target)}') : t('Target now: ${unitText(tr['unit'], target)} a day', 'এখনকার লক্ষ্য: দিনে ${unitText(tr['unit'], target)}'), (ty) => ty.caption, color: ds.text2),
        ])),
        if (maintain) Icon(LucideIcons.flag, color: Ds.success),
      ]),
      gap12,
      Bar(progress, color: maintain ? Ds.success : null),
      gap8,
      Row(children: [
        Expanded(child: Tx(t('Start ${unitText(tr['unit'], start)}', 'শুরু ${unitText(tr['unit'], start)}'), (ty) => ty.caption, color: ds.text2)),
        Tx(t('Goal ${unitText(tr['unit'], ceiling)}', 'লক্ষ্য ${unitText(tr['unit'], ceiling)}'), (ty) => ty.caption, color: ds.text2),
      ]),
      if (maintain) ...[gap8, Tx(t('Enough for your goal. Now the work is to keep it.', 'আপনার লক্ষ্যের জন্য যথেষ্ট; এখন ধরে রাখাই কাজ।'), (ty) => ty.bodyM, color: ds.textSuccess)]
      else if (days != null) ...[gap8, Tx(t('Next small step in $days days, if you keep most days', 'বেশিরভাগ দিন ধরে রাখলে ${n(days)} দিন পর পরের ছোট ধাপ'), (ty) => ty.caption, color: ds.text2)],
      if (!auto) ...[gap12, Pill(t('Log today', 'আজকেরটা লিখুন'), onTap: () => _log(context, ref))]
      else ...[gap8, Tx(t('Counted from your ${tr['id'] == 'walking' ? 'steps' : 'water'} log', 'আপনার ${tr['id'] == 'walking' ? 'কদমের' : 'পানির'} হিসাব থেকে গোনা হয়'), (ty) => ty.caption, color: ds.text2)],
    ]));
  }

  IconData _icon(String? id) => switch (id) {
        'walking' => LucideIcons.footprints, 'quran' => LucideIcons.bookOpen, 'study' => LucideIcons.graduationCap, 'water' => LucideIcons.droplet,
        'saving' => LucideIcons.piggyBank, 'sleep' => LucideIcons.bed, _ => LucideIcons.book,
      };

  Future<void> _log(BuildContext context, WidgetRef ref) async {
    final ctl = TextEditingController(text: _fmt(tr['target'] as num));
    final v = await sheet<double>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Tx(lx(tr['name']), (ty) => ty.titleM)),
      Field(tr['unit'] == 'minutes after 9 pm' ? t('Minutes after 9 pm you slept', 'রাত ৯টার কত মিনিট পর ঘুমিয়েছেন') : t('Today (${tr['unit']})', 'আজ'), ctl, kb: const TextInputType.numberWithOptions(decimal: true), autofocus: true), gap12,
      Btn(t('Save', 'সেভ'), onTap: () => Navigator.pop(c, double.tryParse(ctl.text.trim()))),
    ]));
    if (v == null || !context.mounted) return;
    await attempt(context, () async { await ref.api.post('/journey/habits/${tr['id']}/log', {'value': v}); if (context.mounted) toast(context, t('Saved', 'সেভ হয়েছে')); });
  }
}

/// First visit: pick a goal, then a start test or a quick self-pick, and any habits to grow.
class _Start extends ConsumerStatefulWidget {
  const _Start(this.j);
  final Map j;
  @override
  ConsumerState<_Start> createState() => _StartState();
}

class _StartState extends ConsumerState<_Start> {
  String goal = 'HEALTHY', self = 'NEW';
  bool test = false, busy = false;
  final tests = <String, TextEditingController>{};
  final habits = <String>{'walking'};

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final j = widget.j;
    final goals = ((j['goals'] as List?) ?? const []).cast<Map>();
    final offer = j['offer'] as Map? ?? const {};
    final chains = ((offer['chains'] as List?) ?? const []).cast<Map>().where((c) => ['push', 'squat', 'core'].contains(c['id'])).toList();
    final hs = ((offer['habits'] as List?) ?? const []).cast<Map>();
    final canTest = ref.on('programs.progression.startTest') && j['noMaxTests'] != true;
    final selfOpts = [('NEW', t('Brand new', 'একদম নতুন')), ('SOME', t('I can do some', 'কিছুটা পারি')), ('REGULAR', t('I train regularly', 'নিয়মিত করি'))];
    return Screen(back: true, title: t('Start my journey', 'আমার যাত্রা শুরু'), sub: t('Start where you really are, grow a little each week, and stop at what is enough for you.', 'যেখানে আছেন সেখান থেকে শুরু, প্রতি সপ্তাহে একটু বাড়ানো, আর আপনার জন্য যথেষ্ট হলে থামা।'), children: [
      Sec(t('1. Your goal', '১. আপনার লক্ষ্য')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
        for (final g in goals) RowTile(lx(g['name']), trail: RadioDot(goal == g['goal']), onTap: () => setState(() => goal = g['goal'])),
      ])),
      Sec(t('2. Where you are now', '২. এখন আপনি কোথায়')),
      if (canTest) Chips([t('Quick pick', 'নিজে বাছুন'), t('Start test', 'শুরুর পরীক্ষা')], isOn: (k) => (k == 1) == test, onTap: (k) => setState(() => test = k == 1)),
      if (!test || !canTest) Chips([for (final o in selfOpts) o.$2], isOn: (k) => self == selfOpts[k].$1, onTap: (k) => setState(() => self = selfOpts[k].$1))
      else Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Do each as many times as you comfortably can, with good form. Skip any you are unsure about.', 'ভালো ভঙ্গিতে আরামে যতবার পারেন করুন। নিশ্চিত না হলে বাদ দিন।'), (ty) => ty.bodyM), gap12,
        for (final c in chains) ...[
          Field(c['id'] == 'core' ? t('${lx(c['testName'])}: seconds held', '${lx(c['testName'])}: কত সেকেন্ড ধরে রেখেছেন') : t('${lx(c['testName'])}: how many', '${lx(c['testName'])}: কতগুলো'), tests.putIfAbsent(c['id'], TextEditingController.new), kb: TextInputType.number),
          gap8,
        ],
      ])),
      if (j['noMaxTests'] == true) Tx(t('For your age or health we skip max tests and start gently.', 'আপনার বয়স বা স্বাস্থ্যের কারণে সর্বোচ্চ পরীক্ষা বাদ দিয়ে আস্তে শুরু করা হবে।'), (ty) => ty.caption, color: ds.text2),
      Sec(t('3. Habits to grow too', '৩. যে অভ্যাসগুলোও বাড়াবেন')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
        for (final h in hs) RowTile(lx(h['name']), sub: lx(h['note']), trail: CheckDot(habits.contains(h['id'])), onTap: () => setState(() => habits.contains(h['id']) ? habits.remove(h['id']) : habits.add(h['id']))),
      ])),
    ], bottom: [
      Btn(t('Start', 'শুরু করুন'), icon: LucideIcons.play, busy: busy, onTap: () async {
        setState(() => busy = true);
        final ok = await attempt(context, () async {
          final tv = <String, int>{};
          if (test) tests.forEach((k, c) { final v = int.tryParse(c.text.trim()); if (v != null) tv[k] = v; });
          await ref.api.post('/journey/start', {'goal': goal, 'self': self, if (tv.isNotEmpty) 'tests': tv, 'habits': {for (final h in habits) h: null}});
          ref.reload(['/journey']);
        });
        if (!ok && mounted) setState(() => busy = false);
      }),
    ]);
  }
}
