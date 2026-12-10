import '../ui/kit.dart';
import '../ui/more.dart';

// Cycle-aware wellness (Phase 3 M30): private period log, a calendar with the next period as a range, tips that follow
// the phase, faith and fasting choices she makes herself, missed-fast count, red flags and full delete. Wellness only.

String _d(String? s) => s == null ? '' : shortDate(parseDay(s)!);
String _ymd(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String phaseName(String? p) => switch (p) {
      'PERIOD' => t('Period days', 'পিরিয়ডের দিন'), 'FOLLICULAR' => t('After the period', 'পিরিয়ডের পরে'), 'MID' => t('Mid-cycle', 'চক্রের মাঝামাঝি'),
      'LUTEAL' => t('Before the period', 'পিরিয়ডের আগে'), _ => t('Learning your cycle', 'আপনার চক্র শিখছি'),
    };

String _domain(String d) => switch (d) { 'FITNESS' => t('Exercise', 'ব্যায়াম'), 'FOOD' => t('Food', 'খাবার'), 'MIND' => t('Mind and rest', 'মন ও বিশ্রাম'), 'SLEEP' => t('Sleep', 'ঘুম'), 'WATER' => t('Water', 'পানি'), _ => d };
IconData _domainIcon(String d) => switch (d) { 'FITNESS' => LucideIcons.dumbbell, 'FOOD' => LucideIcons.salad, 'MIND' => LucideIcons.heart, 'SLEEP' => LucideIcons.moon, 'WATER' => LucideIcons.droplet, _ => LucideIcons.sparkles };

/// Small card on Home: phase, one-tap start or end, the faith question and red flags.
class CycleTile extends ConsumerWidget {
  const CycleTile({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final v = ref.watch(getProvider('/health/cycle/today')).value;
    if (v is! Map || v['enabled'] != true) return const SizedBox.shrink();
    final ds = context.ds;
    final inP = v['inPeriod'] == true;
    final faith = v['faith'] as Map?;
    return Box(color: ds.primarySoft, shadow: false, onTap: () => context.push('/health/cycle'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Icon(LucideIcons.flower2, color: ds.brand), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${phaseName(v['phase'])}${v['day'] != null ? ' · ${t('day ${v['day']}', 'দিন ${n(v['day'])}')}' : ''}', (ty) => ty.label),
          if (v['coach'] != null) Tx(lx(v['coach']), (ty) => ty.caption, color: ds.text2, max: 2),
        ])),
        Btn(inP ? t('Period ended', 'পিরিয়ড শেষ') : t('Period started', 'পিরিয়ড শুরু'), kind: BtnKind.secondary, wide: false, onTap: () => logPeriod(context, ref, inP ? 'end' : 'start')),
      ]),
      for (final a in (v['alerts'] as List? ?? const [])) ...[gap8, _Alert(a as Map)],
      if (faith?['ask'] == true) ...[gap8, _FaithAsk()],
    ]));
  }
}

Future<void> logPeriod(BuildContext context, WidgetRef ref, String which, {String? date}) async {
  final ok = await attempt(context, () => ref.api.post('/health/cycle/log', {which: true, 'date': ?date}));
  if (!ok) return;
  ref.reload(['/health/cycle/today', '/home', '/health/cycle/calendar?month=${(date ?? _ymd(DateTime.now())).substring(0, 7)}']);
  if (context.mounted) toast(context, which == 'start' ? t('Saved. Take it easy today.', 'সেভ হয়েছে। আজ আস্তে চলুন।') : t('Saved.', 'সেভ হয়েছে।'));
}

class _Alert extends StatelessWidget {
  const _Alert(this.a);
  final Map a;
  @override
  Widget build(BuildContext context) => Box(color: context.ds.dangerSoft, shadow: false, onTap: () => context.push('/safety'), pad: const EdgeInsets.all(12), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(LucideIcons.triangleAlert, color: Ds.danger, size: 20), gap8,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(a['name']), (ty) => ty.label), if (a['help'] != null) Tx(lx(a['help']), (ty) => ty.caption)])),
      ]));
}

class _FaithAsk extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> set(String v) async {
      await ref.api.patch('/health/cycle/settings', {'faithPause': v});
      ref.reload(['/health/cycle/today', '/home', '/health/cycle']);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(t('Pause prayer and fasting tasks on period days?', 'পিরিয়ডের দিনে নামাজ ও রোজার টাস্ক বিরতিতে রাখবেন?'), (ty) => ty.bodyM), gap4,
      Tx(t('They show as “paused”, not missed; your score and streak are safe. You decide; change it any time.', 'এগুলো "বিরতি" দেখাবে, বাদ পড়া নয়; স্কোর ও ধারাবাহিকতা ঠিক থাকবে। সিদ্ধান্ত আপনার; যেকোনো সময় বদলাতে পারবেন।'), (ty) => ty.caption, color: context.ds.text2), gap8,
      Row(children: [Expanded(child: Btn(t('Keep as usual', 'আগের মতো রাখুন'), kind: BtnKind.secondary, onTap: () => set('OFF'))), gap8, Expanded(child: Btn(t('Pause them', 'বিরতি দিন'), onTap: () => set('ON')))]),
    ]);
  }
}

class CycleScreen extends ConsumerWidget {
  const CycleScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/cycle', (o) {
        final m = o as Map;
        if (m['available'] != true) {
          return Screen(back: true, title: t('Period and body', 'পিরিয়ড ও শরীর'), children: [
            Empty(t('Not available', 'চালু করা যাচ্ছে না'), t('Cycle tracking is offered from the health profile for women aged 13 and over.', 'স্বাস্থ্য প্রোফাইলে নারী (১৩ বছর বা বেশি) হলে পিরিয়ড ট্র্যাকিং চালু করা যায়।'), icon: LucideIcons.flower2),
            Btn(t('Open health profile', 'স্বাস্থ্য প্রোফাইল খুলুন'), onTap: () => context.push('/me/health')),
          ]);
        }
        if (m['enabled'] != true) return _Setup(m);
        return _Main(m);
      });
}

// ---- Turning it on: one screen of explanation, explicit consent, then setup ------------------------------------------

class _Setup extends ConsumerStatefulWidget {
  const _Setup(this.m);
  final Map m;
  @override
  ConsumerState<_Setup> createState() => _SetupState();
}

class _SetupState extends ConsumerState<_Setup> {
  bool consent = false, irregular = false, busy = false;
  DateTime? last;
  int period = 5, cycle = 28;

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget stepper(String label, int v, int lo, int hi, ValueChanged<int> on) => Box(child: Row(children: [
          Expanded(child: Tx(label, (ty) => ty.label)),
          IconButton(icon: const Icon(LucideIcons.minus), onPressed: v > lo ? () => on(v - 1) : null),
          SizedBox(width: 36, child: Tx(n(v), (ty) => ty.titleM, align: TextAlign.center)),
          IconButton(icon: const Icon(LucideIcons.plus), onPressed: v < hi ? () => on(v + 1) : null),
        ]));
    return Screen(back: true, title: t('Period and body', 'পিরিয়ড ও শরীর'), children: [
      const Img('stretch', h: 140, radius: 24),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('A plan that follows your cycle', 'আপনার চক্রের সাথে মিলিয়ে পরিকল্পনা'), (ty) => ty.titleM), gap8,
        for (final l in [
          t('Lighter exercise and more rest on heavy days; stronger sessions when you feel best.', 'বেশি রক্তপাতের দিনে হালকা ব্যায়াম ও বেশি বিশ্রাম; ভালো লাগার দিনে শক্তির ব্যায়াম।'),
          t('Food and sleep tips for each phase.', 'প্রতিটি সময়ের জন্য খাবার ও ঘুমের পরামর্শ।'),
          t('You decide how prayer and fasting tasks show on period days.', 'পিরিয়ডের দিনে নামাজ-রোজার টাস্ক কীভাবে দেখাবে, আপনি ঠিক করবেন।'),
          t('Private and encrypted. Never in circles, share cards, ads or analytics.', 'গোপন ও এনক্রিপ্টেড। সার্কেল, শেয়ার কার্ড, বিজ্ঞাপন বা অ্যানালিটিক্সে কখনো নয়।'),
          t('A wellness tool: not contraception, not a fertility tool, not a diagnosis.', 'এটি সুস্থতার সহায়ক: জন্মনিয়ন্ত্রণ, গর্ভধারণের হিসাব বা রোগনির্ণয়ের যন্ত্র নয়।'),
        ]) Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.check, size: 16, color: ds.brand), gap8, Expanded(child: Tx(l, (ty) => ty.bodyM))])),
      ])),
      Box(onTap: () async {
        final d = await showDatePicker(context: context, initialDate: last ?? DateTime.now(), firstDate: DateTime.now().subtract(const Duration(days: 120)), lastDate: DateTime.now());
        if (d != null) setState(() => last = d);
      }, child: Row(children: [
        const IconBadge(LucideIcons.calendar), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('When did your last period start?', 'শেষ পিরিয়ড কবে শুরু হয়েছিল?'), (ty) => ty.label),
          Tx(last == null ? t('Tap to pick (optional)', 'বেছে নিতে চাপুন (ঐচ্ছিক)') : shortDate(last!), (ty) => ty.caption, color: ds.text2),
        ])),
      ])),
      stepper(t('Usual period length (days)', 'সাধারণত কত দিন থাকে'), period, 2, 10, (v) => setState(() => period = v)),
      if (!irregular) stepper(t('Usual cycle length (days)', 'সাধারণত কত দিন পরপর'), cycle, 21, 45, (v) => setState(() => cycle = v)),
      Box(onTap: () => setState(() => irregular = !irregular), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Irregular / I don’t know', 'অনিয়মিত / জানি না'), (ty) => ty.label),
          Tx(t('The app learns from your logs before it predicts.', 'অনুমান করার আগে অ্যাপ আপনার লগ থেকে শিখবে।'), (ty) => ty.caption, color: ds.text2),
        ])),
        Sw(irregular, onChanged: (v) => setState(() => irregular = v)),
      ])),
      if (widget.m['pcos'] == true) NoteCard(t('PCOS', 'পিসিওএস'), t('With PCOS, predictions are rough guides only. Please talk to your doctor about your cycle.', 'পিসিওএস থাকলে অনুমান শুধু মোটামুটি ধারণা। চক্র নিয়ে ডাক্তারের সাথে কথা বলুন।'), icon: LucideIcons.stethoscope),
      Box(onTap: () => setState(() => consent = !consent), child: Row(children: [
        CheckDot(consent, square: true), gap12,
        Expanded(child: Tx(t('I agree that DayScore stores my cycle data, encrypted and private to me, to shape my plan.', 'আমার প্ল্যান তৈরিতে DayScore আমার পিরিয়ডের তথ্য এনক্রিপ্ট করে, শুধু আমার জন্য রাখতে পারবে, আমি রাজি।'), (ty) => ty.bodyM)),
      ])),
    ], bottom: [
      Btn(t('Turn on', 'চালু করুন'), busy: busy, onTap: !consent ? null : () async {
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.post('/health/cycle/enable', {'consent': true, if (last != null) 'lastStart': _ymd(last!), 'periodLength': period, 'cycleLength': cycle, 'irregular': irregular}));
        if (mounted) setState(() => busy = false);
        if (ok) ref.reload(['/health/cycle', '/health/cycle/today', '/home']);
      }),
    ]);
  }
}

// ---- Main screen ------------------------------------------------------------------------------------------------------

class _Main extends ConsumerStatefulWidget {
  const _Main(this.m);
  final Map m;
  @override
  ConsumerState<_Main> createState() => _MainState();
}

class _MainState extends ConsumerState<_Main> {
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  String get mk => '${month.year}-${month.month.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) => Load('/health/cycle/today', (v) {
        final ds = context.ds;
        final pr = v['prediction'] as Map?;
        final faith = v['faith'] as Map?;
        final tips = (v['tips'] as List?) ?? const [];
        final inP = v['inPeriod'] == true;
        return Screen(back: true, title: t('Period and body', 'পিরিয়ড ও শরীর'), actionIcon: LucideIcons.settings2, onAction: () => _settings(context), children: [
          Box(color: ds.primary, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(phaseName(v['phase']), (ty) => ty.titleL, color: Colors.white),
            if (v['day'] != null) Tx(t('Day ${v['day']} of your cycle', 'চক্রের দিন ${n(v['day'])}'), (ty) => ty.bodyM, color: Colors.white70),
            gap12,
            if (pr != null) Tx(t('Next period likely ${_d(pr['from'])} – ${_d(pr['to'])}', 'পরের পিরিয়ড সম্ভবত ${_d(pr['from'])} – ${_d(pr['to'])}'), (ty) => ty.label, color: Colors.white)
            else Tx(t('Keep logging: we predict once we have learned your cycle.', 'লগ করতে থাকুন: চক্র শেখার পরে অনুমান দেখাব।'), (ty) => ty.label, color: Colors.white),
            Tx(t('This is an estimate; cycles can change.', 'এটা আনুমানিক — চক্র বদলাতে পারে।'), (ty) => ty.caption, color: Colors.white70),
            if (v['pcos'] == true) Tx(t('With PCOS this is only a rough guide. Please talk to your doctor.', 'পিসিওএস থাকলে এটি শুধু মোটামুটি ধারণা। ডাক্তারের সাথে কথা বলুন।'), (ty) => ty.caption, color: Colors.white),
          ])),
          for (final a in (v['alerts'] as List? ?? const [])) _Alert(a as Map),
          Row(children: [
            Expanded(child: Btn(inP ? t('Period ended', 'পিরিয়ড শেষ') : t('Period started', 'পিরিয়ড শুরু'), icon: LucideIcons.droplet, onTap: () => logPeriod(context, ref, inP ? 'end' : 'start'))), gap12,
            Expanded(child: Btn(t('How I feel', 'কেমন লাগছে'), kind: BtnKind.soft, icon: LucideIcons.notebookPen, onTap: () => _logSheet(context, v['entry'] as Map?, v['today']))),
          ]),
          if (faith?['ask'] == true) Box(child: _FaithAsk()),
          if (faith?['paused'] == true) Box(color: ds.successSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Prayer and fasting tasks are paused today. Your score and streak are safe.', 'আজ নামাজ ও রোজার টাস্ক বিরতিতে। স্কোর ও ধারাবাহিকতা ঠিক আছে।'), (ty) => ty.bodyM),
            if ((faith!['alternatives'] as List).isNotEmpty) ...[gap8, Wrap(spacing: 8, runSpacing: 8, children: [for (final x in faith['alternatives']) Pill(lx(x['title']), onTap: () => context.push(x['route']))])],
          ])),
          _Calendar(month: month, mk: mk, onMonth: (d) => setState(() => month = d)),
          if (tips.isNotEmpty) ...[
            Sec(t('For today', 'আজকের জন্য')),
            if (tips.any((x) => x['pendingReview'] == true)) const ReviewNote(),
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
              for (final (i, x) in tips.indexed) RowTile(lx(x['text']), sub: '${_domain(x['domain'])} · ${lx(x['reason'])}', icon: _domainIcon(x['domain']), toneIndex: i % 5,
                  chev: x['routine'] != null, onTap: x['routine'] == null ? null : () => context.push('/play/${x['routine']}')),
            ])),
          ],
          if (faith != null && widget.m['faith']?['shown'] == true) _Qada(faith),
          Tx(t('Wellness guidance only: not contraception, not a fertility tool, not a diagnosis. Your data is encrypted and private.', 'শুধু সুস্থতার পরামর্শ: জন্মনিয়ন্ত্রণ, গর্ভধারণের হিসাব বা রোগনির্ণয় নয়। আপনার তথ্য এনক্রিপ্টেড ও গোপন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });

  void _logSheet(BuildContext context, Map? entry, String date) {
    final syms = ((widget.m['symptoms'] as List?) ?? const []).where((s) => s['kind'] == 'SYMPTOM' || s['kind'] == 'RED_FLAG').toList();
    String? flow = entry?['flow'];
    final picked = Set<String>.from((entry?['symptoms'] as List?) ?? const []);
    int? energy = entry?['energy'];
    final note = TextEditingController(text: entry?['note'] ?? '');
    sheet(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Today', 'আজ'), (ty) => ty.titleM), gap12,
          Tx(t('Flow', 'রক্তপাত'), (ty) => ty.label), gap8,
          Chips([t('Light', 'হালকা'), t('Medium', 'মাঝারি'), t('Heavy', 'বেশি')], isOn: (i) => flow == ['LIGHT', 'MEDIUM', 'HEAVY'][i], onTap: (i) => set(() => flow = flow == ['LIGHT', 'MEDIUM', 'HEAVY'][i] ? null : ['LIGHT', 'MEDIUM', 'HEAVY'][i])), gap12,
          Tx(t('How the body feels', 'শরীর কেমন'), (ty) => ty.label), gap8,
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in syms) Pill(lx(s['name']), selected: picked.contains(s['code']), icon: s['kind'] == 'RED_FLAG' ? LucideIcons.triangleAlert : null, onTap: () => set(() => picked.contains(s['code']) ? picked.remove(s['code']) : picked.add(s['code']))),
          ]), gap12,
          Tx(t('Energy', 'শক্তি'), (ty) => ty.label), gap8,
          Chips(['1', '2', '3', '4', '5'].map(n).toList(), isOn: (i) => energy == i + 1, onTap: (i) => set(() => energy = energy == i + 1 ? null : i + 1)), gap12,
          Field(t('Private note', 'ব্যক্তিগত নোট'), note, lines: 2), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () async {
            final ok = await attempt(c, () => ref.api.post('/health/cycle/log', {'date': date, 'flow': flow, 'symptoms': picked.toList(), 'energy': energy, 'note': note.text.trim()}));
            if (!ok) return;
            ref.reload(['/health/cycle/today', '/health/cycle/calendar?month=$mk', '/home']);
            if (c.mounted) Navigator.pop(c);
          }),
        ]))));
  }

  void _settings(BuildContext context) => sheet(context, (c) => _Settings(widget.m));
}

class _Calendar extends ConsumerWidget {
  const _Calendar({required this.month, required this.mk, required this.onMonth});
  final DateTime month;
  final String mk;
  final ValueChanged<DateTime> onMonth;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final v = ref.watch(getProvider('/health/cycle/calendar?month=$mk')).value as Map?;
    final days = (v?['days'] as List?) ?? const [];
    final lead = (month.weekday % 7); // Sunday first
    final names = Lang.bn ? ['র', 'সো', 'ম', 'বু', 'বৃ', 'শু', 'শ'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    return Box(child: Column(children: [
      Row(children: [
        IconButton(icon: const Icon(LucideIcons.chevronLeft), onPressed: () => onMonth(DateTime(month.year, month.month - 1))),
        Expanded(child: Tx('${monthName(month.month)} ${n(month.year)}', (ty) => ty.titleS, align: TextAlign.center)),
        IconButton(icon: const Icon(LucideIcons.chevronRight), onPressed: () => onMonth(DateTime(month.year, month.month + 1))),
      ]),
      Row(children: [for (final x in names) Expanded(child: Tx(x, (ty) => ty.caption, color: ds.text2, align: TextAlign.center))]), gap4,
      GridView.count(crossAxisCount: 7, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), childAspectRatio: 1, children: [
        for (var i = 0; i < lead; i++) const SizedBox.shrink(),
        for (final d in days) InkWell(
          customBorder: const CircleBorder(),
          onTap: (d['date'] as String).compareTo(v!['today']) > 0 ? null : () => _dayActions(context, ref, d as Map),
          child: Container(margin: const EdgeInsets.all(3), alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, color: d['period'] == true ? const Color(0xFFE91E63).withValues(alpha: 0.75) : null,
                border: d['predicted'] == true ? Border.all(color: const Color(0xFFE91E63), width: 1.5) : d['date'] == v['today'] ? Border.all(color: ds.brand, width: 1.5) : null),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Tx(n(int.parse((d['date'] as String).substring(8))), (ty) => ty.caption, color: d['period'] == true ? Colors.white : ds.text),
              if ((d['symptoms'] as List).isNotEmpty || d['note'] == true) Container(width: 4, height: 4, decoration: BoxDecoration(color: d['period'] == true ? Colors.white : ds.brand, shape: BoxShape.circle)),
            ])),
        ),
      ]),
      gap8,
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        Container(width: 12, height: 12, decoration: BoxDecoration(color: const Color(0xFFE91E63).withValues(alpha: 0.75), shape: BoxShape.circle)), gap4, Tx(t('Period', 'পিরিয়ড'), (ty) => ty.caption), gap16,
        Container(width: 12, height: 12, decoration: BoxDecoration(border: Border.all(color: const Color(0xFFE91E63), width: 1.5), shape: BoxShape.circle)), gap4, Tx(t('Likely next', 'সম্ভাব্য পরের'), (ty) => ty.caption),
      ]),
    ]));
  }

  void _dayActions(BuildContext context, WidgetRef ref, Map d) => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(shortDate(parseDay(d['date'])!), (ty) => ty.titleM), gap12,
        RowTile(t('Period started this day', 'এই দিনে পিরিয়ড শুরু'), icon: LucideIcons.droplet, toneIndex: 4, onTap: () { Navigator.pop(c); logPeriod(context, ref, 'start', date: d['date']); }),
        RowTile(t('Period ended this day', 'এই দিনে পিরিয়ড শেষ'), icon: LucideIcons.check, toneIndex: 1, onTap: () { Navigator.pop(c); logPeriod(context, ref, 'end', date: d['date']); }),
        RowTile(t('Clear this day', 'এই দিনের লগ মুছুন'), icon: LucideIcons.eraser, onTap: () async {
          Navigator.pop(c);
          await ref.api.delete('/health/cycle/log/${d['date']}');
          ref.reload(['/health/cycle/today', '/health/cycle/calendar?month=$mk', '/home']);
        }),
      ]));
}

class _Qada extends ConsumerWidget {
  const _Qada(this.f);
  final Map f;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final q = (f['qada'] as Map?) ?? const {};
    Future<void> op(String o, [int? nn]) async {
      if (await attempt(context, () => ref.api.post('/health/cycle/qada', {'op': o, 'n': ?nn}))) ref.reload(['/health/cycle/today']);
    }
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        const IconBadge(LucideIcons.moonStar), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Missed fasts to make up (qada)', 'কাযা রোজা'), (ty) => ty.label),
          Tx(t('${q['owed'] ?? 0} left · ${q['made'] ?? 0} made up', 'বাকি ${n(q['owed'] ?? 0)} · আদায় ${n(q['made'] ?? 0)}'), (ty) => ty.caption, color: ds.text2),
        ])),
        IconButton(icon: const Icon(LucideIcons.pencil, size: 18), onPressed: () async {
          final v = await askText(context, t('How many are left?', 'কতগুলো বাকি?'), initial: '${q['owed'] ?? 0}', kb: TextInputType.number);
          if (v != null && int.tryParse(v) != null) await op('SET', int.parse(v));
        }),
      ]),
      if (f['ramadan'] != null && (f['ramadan']['periodDays'] ?? 0) > 0) ...[gap8, Btn(t('Add ${f['ramadan']['periodDays']} period days from Ramadan', 'রমজানের ${n(f['ramadan']['periodDays'])}টি পিরিয়ডের দিন যোগ করুন'), kind: BtnKind.soft, onTap: () => op('RAMADAN'))],
      if ((q['owed'] ?? 0) > 0) ...[gap8, Row(children: [
        Expanded(child: Btn(t('Made one up', 'একটি আদায় করেছি'), onTap: () => op('MADE'))), gap8,
        Expanded(child: Btn(t('Add one', 'একটি যোগ'), kind: BtnKind.secondary, onTap: () => op('ADD', 1))),
      ])] else ...[gap8, Btn(t('Add one', 'একটি যোগ'), kind: BtnKind.secondary, onTap: () => op('ADD', 1))],
      gap8, Tx(t('Private to you. The app gives no rulings; ask your own scholar.', 'শুধু আপনার জন্য। অ্যাপ কোনো ফতোয়া দেয় না; নিজের আলেমকে জিজ্ঞেস করুন।'), (ty) => ty.caption, color: ds.text2),
    ]));
  }
}

class _Settings extends ConsumerStatefulWidget {
  const _Settings(this.m);
  final Map m;
  @override
  ConsumerState<_Settings> createState() => _SettingsState();
}

class _SettingsState extends ConsumerState<_Settings> {
  late Map s = Map.of((widget.m['settings'] as Map?) ?? const {});
  Future<void> save(Map patch) async {
    setState(() => s = {...s, ...patch});
    await attempt(context, () => ref.api.patch('/health/cycle/settings', patch));
    ref.reload(['/health/cycle', '/health/cycle/today', '/home']);
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final faith = widget.m['faith'] as Map? ?? const {};
    Widget sw(String title, String? sub, String key) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(title, (ty) => ty.label), if (sub != null) Tx(sub, (ty) => ty.caption, color: ds.text2)])),
          Sw(s[key] == true, onChanged: (v) => save({key: v})),
        ]));
    return SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(t('Cycle settings', 'চক্রের সেটিংস'), (ty) => ty.titleM), gap12,
      if (ref.on('health.cycle.plans')) sw(t('Plan follows my cycle', 'প্ল্যান আমার চক্র অনুযায়ী চলবে'), t('Lighter exercise on period days, tips for each phase.', 'পিরিয়ডের দিনে হালকা ব্যায়াম, প্রতিটি সময়ের পরামর্শ।'), 'plans'),
      sw(t('Irregular / I don’t know', 'অনিয়মিত / জানি না'), null, 'irregular'),
      if (faith['shown'] == true) ...[
        gap8, Tx(t('Prayer and fasting tasks on period days', 'পিরিয়ডের দিনে নামাজ ও রোজার টাস্ক'), (ty) => ty.label), gap8,
        Chips([t('Ask me', 'আমাকে জিজ্ঞেস করুন'), t('Pause', 'বিরতি'), t('Keep as usual', 'আগের মতো')], isOn: (i) => s['faithPause'] == ['ASK', 'ON', 'OFF'][i], onTap: (i) => save({'faithPause': ['ASK', 'ON', 'OFF'][i]})), gap8,
        sw(t('Offer quiet alternatives', 'বিকল্প ইবাদতের প্রস্তাব'), t('Dhikr, a dua or listening to the Quran.', 'জিকির, দোয়া বা কুরআন শোনা।'), 'quietAlternatives'),
      ],
      if (faith['other'] == true) sw(t('Pause worship tasks on period days', 'পিরিয়ডের দিনে পূজা/উপাসনার টাস্ক বিরতি'), t('Only if you want this.', 'শুধু আপনি চাইলে।'), 'otherPause'),
      gap16,
      Btn(t('Turn off cycle tracking', 'পিরিয়ড ট্র্যাকিং বন্ধ করুন'), kind: BtnKind.secondary, onTap: () async {
        final keep = await showDialog<bool>(context: context, builder: (c) => AlertDialog(
          title: Text(t('Turn off', 'বন্ধ করুন')), content: Text(t('Keep your cycle data for later, or delete it now?', 'পরে ব্যবহারের জন্য তথ্য রাখবেন, নাকি এখনই মুছবেন?')),
          actions: [TextButton(onPressed: () => Navigator.pop(c, true), child: Text(t('Keep', 'রাখুন'))), TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('Delete', 'মুছুন'), style: const TextStyle(color: Ds.danger)))],
        ));
        if (keep == null || !context.mounted) return;
        await ref.api.post('/health/cycle/off', {'keep': keep});
        ref.reload(['/health/cycle', '/health/cycle/today', '/home']);
        if (context.mounted) Navigator.pop(context);
      }), gap8,
      Btn(t('Delete all cycle data', 'পিরিয়ডের সব তথ্য মুছুন'), kind: BtnKind.danger, onTap: () async {
        if (!await confirm(context, t('Delete all cycle data?', 'পিরিয়ডের সব তথ্য মুছবেন?'), t('Every log, setting and the missed-fast count are removed for good.', 'সব লগ, সেটিং ও কাযা রোজার হিসাব চিরতরে মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
        await ref.api.delete('/health/cycle');
        ref.reload(['/health/cycle', '/health/cycle/today', '/home']);
        if (context.mounted) Navigator.pop(context);
      }),
    ]));
  }
}
