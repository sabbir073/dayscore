import '../ui/popup_host.dart';
import 'dart:math' as math;

import '../core/steps.dart' show stepCounterProvider;
import '../ui/kit.dart';
import '../ui/more.dart' show askFields;

/// Figma 27 / 27B-27E: the Plan tab. One screen with five program tabs:
/// Exercise, Steps, Health, Gym and My plans.
class PlanTabScreen extends ConsumerStatefulWidget {
  const PlanTabScreen({super.key, this.tab = 0});
  final int tab;
  @override
  ConsumerState<PlanTabScreen> createState() => _PlanTabState();
}

class _PlanTabState extends ConsumerState<PlanTabScreen> {
  late int tab = widget.tab;

  @override
  Widget build(BuildContext context) {
    final tabs = [
      (LucideIcons.zap, t('Exercise', 'ব্যায়াম')),
      (LucideIcons.footprints, t('Steps', 'স্টেপ')),
      (LucideIcons.heart, t('Health', 'স্বাস্থ্য')),
      (LucideIcons.dumbbell, t('Gym', 'জিম')),
      (LucideIcons.pencil, t('My plans', 'নিজের প্ল্যান')),
    ];
    final body = switch (tab) {
      1 => const _StepsTab(),
      2 => const _HealthTab(),
      3 => const _GymTab(),
      4 => const _MyPlansTab(),
      _ => const _ExerciseTab(),
    };
    return Scaffold(
      backgroundColor: context.ds.canvas,
      body: SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
          const SizedBox(width: 44),
          Expanded(child: Tx(t('Programs', 'প্রোগ্রাম'), (ty) => ty.titleS, align: TextAlign.center)),
          UiKey('plan.new', child: CircleBtn(LucideIcons.plus, bg: context.ds.surface, label: t('New plan', 'নতুন প্ল্যান'), onTap: () => context.push('/plan/builder'))),
        ]))),
        Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: PillTabs([for (final x in tabs) (x.$1, x.$2)], index: tab, onChanged: (i) => setState(() => tab = i))),
        Expanded(child: body),
      ]))),
    ));
  }
}

/// Lists below the tab bar share the same padding and gap as [Screen].
Widget _list(List<Widget> children, {Future<void> Function()? onRefresh}) {
  Widget l = ListView.separated(
    padding: const EdgeInsets.fromLTRB(16, 16, 16, 24), itemCount: children.length,
    separatorBuilder: (_, _) => gap16, itemBuilder: (_, i) => children[i],
  );
  if (onRefresh != null) l = RefreshIndicator(onRefresh: onRefresh, child: l);
  return l;
}

/// Figma hero: a brand gradient card with radius 28 and the companion on the right.
class BrandHero extends StatelessWidget {
  const BrandHero({super.key, required this.child, this.mood = 'joy', this.companion = true, this.onTap, this.companionSize = 130});
  final Widget child;
  final String mood;
  final bool companion;
  final VoidCallback? onTap;
  final double companionSize;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final top = Color.lerp(ds.primary, Colors.white, .16)!;
    return GestureDetector(onTap: onTap, child: Container(
      width: double.infinity, clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(28), gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [top, ds.primary])),
      child: Stack(children: [
        if (companion) Positioned(right: 4, bottom: 0, child: IgnorePointer(child: Companion(mood: mood, size: companionSize))),
        Padding(padding: EdgeInsets.fromLTRB(20, 20, companion ? companionSize * .7 : 20, 20), child: DefaultTextStyle.merge(style: const TextStyle(color: Colors.white), child: child)),
      ]),
    ));
  }
}

Widget _heroPill(BuildContext context, String label, {IconData? icon}) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 14, color: context.ds.brand), gap4],
        Tx(label, (ty) => ty.caption, color: context.ds.brand),
      ]),
    );

Widget _heroBtn(BuildContext context, String label, VoidCallback onTap) => Material(color: Colors.white, shape: const StadiumBorder(), child: InkWell(
      customBorder: const StadiumBorder(), onTap: onTap,
      child: Padding(padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 13), child: Tx(label, (ty) => ty.button, color: context.ds.text)),
    ));

Widget _heroBar(double v) => ClipRRect(borderRadius: BorderRadius.circular(99), child: LinearProgressIndicator(
      value: v.clamp(0, 1).toDouble(), minHeight: 6, color: Colors.white, backgroundColor: Colors.white.withValues(alpha: .3)));

/// Figma ListRow card used for "More programs": a 52 px tinted square badge, title, meta and chevron.
class ProgramRow extends StatelessWidget {
  const ProgramRow(this.title, this.meta, {super.key, required this.icon, this.toneIndex = 0, this.onTap});
  final String title, meta;
  final IconData icon;
  final int toneIndex;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = tone(context, toneIndex);
    return Box(onTap: onTap, child: Row(children: [
      Container(width: 52, height: 52, alignment: Alignment.center, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16)), child: Icon(icon, color: fg, size: 22)),
      gap16,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.titleS, max: 1), gap4, Tx(meta, (ty) => ty.bodyS, color: context.ds.text2, max: 1),
      ])),
      Icon(LucideIcons.chevronRight, size: 20, color: context.ds.text2),
    ]));
  }
}

IconData _progIcon(Map p, int i) => switch (p['category']) {
      'FITNESS' => [LucideIcons.dumbbell, LucideIcons.heart, LucideIcons.sun, LucideIcons.zap][i % 4],
      'FAITH' => LucideIcons.moonStar,
      'FOOD' => LucideIcons.utensils,
      'STUDY' => LucideIcons.bookOpen,
      'MIND' => LucideIcons.brain,
      'MONEY' => LucideIcons.wallet,
      _ => LucideIcons.sparkles,
    };

// ---- Exercise (27) -------------------------------------------------------------------------------------------------

class _ExerciseTab extends ConsumerWidget {
  const _ExerciseTab();
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/programs', (rows) {
        final all = rows as List;
        final active = all.where((p) => p['enrollment']?['status'] == 'ACTIVE').toList();
        final hero = active.firstOrNull;
        final more = all.where((p) => p != hero).toList();
        final tools = [
          (LucideIcons.route, t('My journey', 'আমার যাত্রা'), t('Your next steps, week by week', 'সপ্তাহে সপ্তাহে পরের ধাপ'), '/journey'),
          (LucideIcons.circlePlay, t('Guided routines', 'গাইডেড রুটিন'), t('Follow along, one move at a time', 'একটি একটি করে দেখে দেখে করুন'), '/routines'),
          (LucideIcons.timer, t('Walk or run', 'হাঁটা বা দৌড়'), t('Track a walk with the map', 'ম্যাপসহ হাঁটা ট্র্যাক করুন'), '/run'),
          (LucideIcons.utensils, t('Food and water', 'খাবার ও পানি'), t('Meals, diet chart, glasses of water', 'খাবার, ডায়েট চার্ট, পানির গ্লাস'), '/food'),
          (LucideIcons.bookOpen, t('Study', 'পড়াশোনা'), t('Focus timer and study log', 'ফোকাস টাইমার ও পড়ার হিসাব'), '/study'),
          (LucideIcons.bed, t('Sleep', 'ঘুম'), t('Bedtime and wake-up', 'ঘুমানো ও ওঠার সময়'), '/sleep'),
          (LucideIcons.pill, t('Medicines', 'ওষুধ'), t('Doses, stock and refills', 'ডোজ, মজুদ ও রিফিল'), '/health/medicines'),
        ].where((x) => ref.routeShown(x.$4)).toList();
        return _list(onRefresh: () => ref.refresh(getProvider('/programs').future), [
          if (hero != null)
            BrandHero(onTap: () => context.push(hero['category'] == 'FITNESS' ? '/fitness' : '/programs/${hero['id']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _heroPill(context, t('Active', 'চলমান')), gap12,
              Tx(lx(hero['title']), (ty) => ty.h2.copyWith(fontSize: 28), color: Colors.white, max: 3), gap8,
              Tx(t('Day ${hero['enrollment']['day']}/${hero['enrollment']['of']} · today ${hero['enrollment']['minutes']} min', 'দিন ${n(hero['enrollment']['day'])}/${n(hero['enrollment']['of'])} · আজ ${n(hero['enrollment']['minutes'])} মিনিট'), (ty) => ty.bodyS, color: Colors.white), gap12,
              _heroBar((hero['enrollment']['percent'] ?? 0) / 100),
            ]))
          else
            BrandHero(mood: 'wave', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Pick a program', 'একটি প্রোগ্রাম বেছে নিন'), (ty) => ty.h2.copyWith(fontSize: 26), color: Colors.white), gap8,
              Tx(t('We turn it into small daily steps.', 'আমরা সেটিকে প্রতিদিনের ছোট ধাপে ভাগ করে দেব।'), (ty) => ty.bodyS, color: Colors.white), gap16,
              _heroBtn(context, t('Start today’s session', 'আজকের সেশন শুরু'), () => context.push('/fitness')),
            ])),
          Sec(t('More programs', 'আরও প্রোগ্রাম'), action: t('See all', 'সব দেখুন'), onAction: () => context.push('/programs')),
          for (final (i, p) in more.take(4).indexed) ProgramRow(lx(p['title']), t('${p['durationDays']} days · ${p['minutes']} min', '${n(p['durationDays'])} দিন · ${n(p['minutes'])} মিনিট'),
              icon: _progIcon(p, i), toneIndex: i, onTap: () => context.push('/programs/${p['id']}')),
          if (tools.isNotEmpty) ...[
            Sec(t('Daily tools', 'প্রতিদিনের টুল')),
            for (final (i, x) in tools.indexed) ProgramRow(x.$2, x.$3, icon: x.$1, toneIndex: i + 1, onTap: () => context.push(x.$4)),
          ],
        ]);
      });
}

// ---- Steps (27B) ---------------------------------------------------------------------------------------------------

class _StepsTab extends ConsumerStatefulWidget {
  const _StepsTab();
  @override
  ConsumerState<_StepsTab> createState() => _StepsTabState();
}

class _StepsTabState extends ConsumerState<_StepsTab> {
  int range = 1; // day, week, month
  @override
  Widget build(BuildContext context) {
    final counter = ref.watch(stepCounterProvider);
    return Load('/fitness', (f) => ValueListenableBuilder<int?>(valueListenable: counter.today, builder: (context, live, _) {
      final ds = context.ds;
      final today = f['today'] as Map?;
      final goal = num0(today?['goal'] ?? 6000).toInt();
      final steps = math.max(num0(today?['steps']).toInt(), live ?? 0);
      final pct = goal == 0 ? 0 : (steps * 100 / goal).round();
      final days = (f['steps'] as List);
      final shown = range == 0 ? days.reversed.take(1).toList().reversed.toList() : range == 1 ? (days.length > 7 ? days.sublist(days.length - 7) : days) : days;
      final avg = shown.isEmpty ? 0 : (shown.fold<num>(0, (s, d) => s + num0(d['steps'])) / shown.length).round();
      final mx = shown.fold<num>(1, (m, d) => math.max(m, num0(d['steps'])));
      final km = (num0(today?['distanceM']) > 0 ? num0(today?['distanceM']) / 1000 : steps * .75 / 1000);
      final sync = counter.healthOn ? t('Synced from Google Fit', 'Google Fit থেকে সিঙ্কড') : counter.supported ? t('Counted on this phone', 'এই ফোনে গোনা') : t('Typed in', 'হাতে লেখা');
      return _list(onRefresh: () async { await counter.syncHealth(); await counter.send(); ref.reload(['/fitness']); }, [
        BrandHero(companionSize: 104, onTap: () => context.push("/steps"), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Today’s steps', 'আজকের পদক্ষেপ'), (ty) => ty.h2, color: Colors.white), gap4,
          Row(children: [const Icon(LucideIcons.check, size: 14, color: Colors.white), gap4, Flexible(child: Tx('$sync · ${t('goal ${n(goal)}', 'লক্ষ্য ${n(goal)}')}', (ty) => ty.caption, color: Colors.white, max: 1))]),
          gap16,
          _Ring(value: goal == 0 ? 0 : steps / goal, size: 136, child: Column(mainAxisSize: MainAxisSize.min, children: [
            Tx(n(steps), (ty) => ty.number.copyWith(fontSize: 34), color: Colors.white),
            Tx(t('steps · $pct%', 'পা · ${n(pct)}%'), (ty) => ty.caption, color: Colors.white),
          ])),
        ])),
        Row(children: [
          Expanded(child: StatTile(t('${km.toStringAsFixed(1)} km', '${n(km.toStringAsFixed(1))} কিমি'), t('Distance', 'দূরত্ব'), icon: LucideIcons.mapPin)), gap12,
          Expanded(child: StatTile(n((steps * .04).round()), t('Calories burned', 'ক্যালরি পুড়েছে'), icon: LucideIcons.flame)), gap12,
          Expanded(child: StatTile(t('${(steps / 110).round()} min', '${n((steps / 110).round())} মিনিট'), t('Active time', 'সক্রিয় সময়'), icon: LucideIcons.clock)),
        ]),
        Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx([t('Today', 'আজ'), t('This week', 'এই সপ্তাহ'), t('Last 2 weeks', 'গত ২ সপ্তাহ')][range], (ty) => ty.titleS),
              Tx(t('avg ${n(avg)} steps / day', 'গড় ${n(avg)} পা / দিন'), (ty) => ty.caption, color: ds.text2),
            ])),
            Segmented([t('Day', 'দিন'), t('Week', 'সপ্তাহ'), t('Month', 'মাস')], index: range, onChanged: (i) => setState(() => range = i)),
          ]),
          gap16,
          if (shown.isEmpty) Tx(t('No steps saved yet.', 'এখনো কোনো স্টেপ সেভ হয়নি।'), (ty) => ty.bodyS, color: ds.text2)
          else Bars([for (final d in shown) num0(d['steps']) / mx], [for (final d in shown) range == 1 ? dayShort(parseDay(d['date'])!) : n(parseDay(d['date'])?.day ?? '')], highlight: shown.length - 1, h: 150),
        ])),
      ]);
    }));
  }
}

class _Ring extends StatelessWidget {
  const _Ring({required this.value, required this.size, required this.child});
  final double value, size;
  final Widget child;
  @override
  Widget build(BuildContext context) => SizedBox(width: size, height: size, child: Stack(alignment: Alignment.center, children: [
        CustomPaint(size: Size.square(size), painter: _RingPainter(value.clamp(0, 1).toDouble())),
        child,
      ]));
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.v);
  final double v;
  @override
  void paint(Canvas c, Size s) {
    const w = 12.0;
    final r = Rect.fromLTWH(w / 2, w / 2, s.width - w, s.height - w);
    final p = Paint()..style = PaintingStyle.stroke..strokeWidth = w..strokeCap = StrokeCap.round;
    c.drawArc(r, 0, math.pi * 2, false, p..color = Colors.white.withValues(alpha: .3));
    c.drawArc(r, -math.pi / 2, math.pi * 2 * v, false, p..color = Colors.white);
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.v != v;
}

// ---- Health (27C) --------------------------------------------------------------------------------------------------

class _HealthTab extends ConsumerStatefulWidget {
  const _HealthTab();
  @override
  ConsumerState<_HealthTab> createState() => _HealthTabState();
}

class _HealthTabState extends ConsumerState<_HealthTab> {
  int kind = 0;
  static const _kinds = ['BP', 'SUGAR', 'WEIGHT'];

  Future<void> _add() async {
    final k = _kinds[kind];
    final fields = switch (k) {
      'BP' => [(t('Upper (systolic)', 'উপরের (সিস্টোলিক)'), TextInputType.number), (t('Lower (diastolic)', 'নিচের (ডায়াস্টোলিক)'), TextInputType.number), (t('Pulse (optional)', 'পালস (ঐচ্ছিক)'), TextInputType.number)],
      'SUGAR' => [(t('Blood sugar (mmol/L)', 'সুগার (mmol/L)'), const TextInputType.numberWithOptions(decimal: true))],
      _ => [(t('Weight (kg)', 'ওজন (কেজি)'), const TextInputType.numberWithOptions(decimal: true))],
    };
    final v = await askFields(context, t('New reading', 'নতুন রিডিং'), fields);
    if (v == null || !mounted) return;
    final a = double.tryParse(v[0]);
    if (a == null) return;
    final date = ymd(DateTime.now());
    final ok = await attempt(context, () async {
      await ref.api.post('/r/vitals', {'date': date, 'kind': k, 'value': a, if (k == 'BP') 'value2': double.tryParse(v[1])});
      if (k == 'BP' && v.length > 2 && double.tryParse(v[2]) != null) await ref.api.post('/r/vitals', {'date': date, 'kind': 'HR', 'value': double.parse(v[2])});
    });
    if (ok) ref.reload(['/fitness']);
  }

  @override
  Widget build(BuildContext context) => Load('/fitness', (f) => Load('/water', (w) {
        final ds = context.ds;
        final vitals = [for (final v in (f['vitals'] as List)) v as Map];
        List<Map> of(String k) => vitals.where((v) => v['kind'] == k).toList().reversed.toList(); // oldest first
        final k = _kinds[kind];
        final rows = of(k);
        final last = rows.lastOrNull;
        String fmt(Map? v) => v == null ? '–' : switch (k) {
              'BP' => '${n(num0(v['value']).round())}/${n(num0(v['value2']).round())}',
              'SUGAR' => n(num0(v['value']).toStringAsFixed(1)),
              _ => n(num0(v['value']).toStringAsFixed(1)),
            };
        final unit = switch (k) { 'BP' => 'mmHg', 'SUGAR' => 'mmol/L', _ => t('kg', 'কেজি') };
        final normal = last == null ? null : switch (k) {
              'BP' => num0(last['value']) < 130 && num0(last['value2']) < 85,
              'SUGAR' => num0(last['value']) >= 4 && num0(last['value']) <= 7.8,
              _ => null,
            };
        final hr = of('HR').lastOrNull, sugar = of('SUGAR').lastOrNull;
        final bpHigh = of('BP').lastOrNull != null && num0(of('BP').last['value']) >= 130;
        final glasses = num0((w as Map)['glasses']).toInt(), goal = num0(w['goal'] ?? 8).toInt();
        return _list(onRefresh: () async => ref.reload(['/fitness', '/water']), [
          BrandHero(companion: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Segmented([t('Blood pressure', 'রক্তচাপ'), t('Sugar', 'সুগার'), t('Weight', 'ওজন')], index: kind, onBrand: true, onChanged: (i) => setState(() => kind = i)),
            gap16,
            Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 10, runSpacing: 8, children: [
              Tx(fmt(last), (ty) => ty.number.copyWith(fontSize: 40), color: Colors.white),
              Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Tx(unit, (ty) => ty.caption, color: Colors.white),
                if (last != null) Tx(relDay(parseDay(last['date'])!), (ty) => ty.caption, color: Colors.white70),
              ]),
              if (normal != null) Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: normal ? const Color(0xFFDDF5F1) : ds.accentSoft, borderRadius: BorderRadius.circular(999)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(normal ? LucideIcons.check : LucideIcons.triangleAlert, size: 14, color: normal ? const Color(0xFF0E7C5A) : ds.accentStrong), gap4,
                    Tx(normal ? t('Normal', 'স্বাভাবিক') : t('A bit high', 'একটু বেশি'), (ty) => ty.caption, color: normal ? const Color(0xFF0E7C5A) : ds.accentStrong),
                  ])),
            ]),
            gap16,
            if (rows.length >= 2) SizedBox(height: 90, child: CustomPaint(size: Size.infinite, painter: _LinePainter([for (final r in rows.length > 7 ? rows.sublist(rows.length - 7) : rows) num0(r['value']).toDouble()])))
            else Tx(t('Add two or more readings to see the line.', 'লাইন দেখতে দুই বা তার বেশি রিডিং যোগ করুন।'), (ty) => ty.bodyS, color: Colors.white70),
          ])),
          Row(children: [
            Expanded(child: StatTile(hr == null ? '–' : t('${num0(hr['value']).round()} bpm', '${n(num0(hr['value']).round())} bpm'), t('Heart rate', 'হৃদস্পন্দন'), icon: LucideIcons.heart)), gap12,
            Expanded(child: StatTile(sugar == null ? '–' : n(num0(sugar['value']).toStringAsFixed(1)), t('Sugar (mmol/L)', 'সুগার (mmol/L)'), icon: LucideIcons.pill)), gap12,
            Expanded(child: StatTile(t('$glasses/$goal glasses', '${n(glasses)}/${n(goal)} গ্লাস'), t('Water', 'পানি'), icon: LucideIcons.droplet, onTap: () => context.push('/water'))),
          ]),
          Box(child: Stack(children: [
            const Positioned(right: -6, bottom: -16, child: IgnorePointer(child: Companion(mood: 'calm', size: 120))),
            Padding(padding: const EdgeInsets.only(right: 90), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Icon(LucideIcons.sparkles, size: 14, color: ds.brand), gap4, Tx(t('A tip for you', 'আপনার জন্য টিপ'), (ty) => ty.caption, color: ds.brand)]), gap8,
              Tx(bpHigh ? t('Less salt, a little more walking', 'লবণ একটু কম, হাঁটা একটু বেশি') : t('Keep checking once a week', 'সপ্তাহে একবার মেপে দেখুন'), (ty) => ty.titleS), gap4,
              Tx(bpHigh ? t('Your pressure was on the high side, so a gentle 20-minute walk is in today’s plan.', 'রক্তচাপ একটু বেশি ছিল, তাই আজ ২০ মিনিট হালকা হাঁটা রাখা হলো।')
                  : t('Regular readings help your plan stay safe for you. This is not medical advice.', 'নিয়মিত রিডিং আপনার প্ল্যানকে নিরাপদ রাখে। এটি চিকিৎসা পরামর্শ নয়।'), (ty) => ty.bodyS, color: ds.text2), gap12,
              InkWell(onTap: _add, child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.plus, size: 16, color: ds.brand), gap4, Tx(t('Add a new reading', 'নতুন রিডিং যোগ করুন'), (ty) => ty.label, color: ds.brand)])),
            ])),
          ])),
          ProgramRow(t('Health profile', 'স্বাস্থ্য প্রোফাইল'), t('Conditions, safety and your plan', 'অসুখ, নিরাপত্তা ও আপনার প্ল্যান'), icon: LucideIcons.heartPulse, toneIndex: 3, onTap: () => context.push('/me/health/plan')),
        ]);
      }));
}

class _LinePainter extends CustomPainter {
  _LinePainter(this.v);
  final List<double> v;
  @override
  void paint(Canvas c, Size s) {
    final grid = Paint()..color = Colors.white.withValues(alpha: .18)..strokeWidth = 1;
    for (var i = 0; i < 3; i++) { final y = s.height * (i + .5) / 3; c.drawLine(Offset(0, y), Offset(s.width, y), grid); }
    final lo = v.reduce(math.min), hi = v.reduce(math.max), span = (hi - lo).abs() < 1e-6 ? 1 : hi - lo;
    final pts = [for (var i = 0; i < v.length; i++) Offset(s.width * i / (v.length - 1), 8 + (s.height - 16) * (1 - (v[i] - lo) / span))];
    final path = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (var i = 1; i < pts.length; i++) {
      final a = pts[i - 1], b = pts[i], mx = (a.dx + b.dx) / 2;
      path.cubicTo(mx, a.dy, mx, b.dy, b.dx, b.dy);
    }
    c.drawPath(path, Paint()..color = Colors.white..strokeWidth = 3..style = PaintingStyle.stroke..strokeCap = StrokeCap.round);
    c.drawCircle(pts.last, 5, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(_LinePainter o) => o.v != v;
}

// ---- Gym (27D) -----------------------------------------------------------------------------------------------------

class _GymTab extends ConsumerWidget {
  const _GymTab();
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/fitness', (f) {
        final ds = context.ds;
        final gym = [for (final g in (f['gym'] as List)) g as Map];
        final todayS = ymd(DateTime.now());
        final todayLogs = gym.where((g) => g['date'] == todayS).toList();
        final weekFrom = ymd(DateTime.now().subtract(const Duration(days: 6)));
        final week = gym.where((g) => (g['date'] as String).compareTo(weekFrom) >= 0).toList();
        final groups = <String, int>{};
        for (final g in week) { final m = (g['exercise']?['muscleGroup'] ?? 'OTHER') as String; groups[m] = (groups[m] ?? 0) + 1; }
        final todayGroups = {for (final g in todayLogs) (g['exercise']?['muscleGroup'] ?? '') as String}..remove('');
        String gname(String g) => g.isEmpty ? g : g[0] + g.substring(1).toLowerCase();
        final groupIcons = [LucideIcons.dumbbell, LucideIcons.zap, LucideIcons.arrowRight, LucideIcons.moon];
        return _list(onRefresh: () async => ref.reload(['/fitness']), [
          BrandHero(mood: 'wave', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _heroPill(context, todayGroups.isEmpty ? t('Today', 'আজ') : '${t('Today', 'আজ')} · ${todayGroups.map(gname).join(', ')}', icon: LucideIcons.dumbbell), gap12,
            Tx(todayLogs.isEmpty ? t('Ready to lift?', 'আজ জিমে যাবেন?') : todayLogs.map((g) => lx(g['exercise']?['name'])).take(3).join(', '), (ty) => ty.h2.copyWith(fontSize: 26), color: Colors.white, max: 3), gap8,
            Tx(t('${todayLogs.length} exercises logged today', 'আজ ${n(todayLogs.length)}টি ব্যায়াম লেখা হয়েছে'), (ty) => ty.bodyS, color: Colors.white), gap16,
            _heroBtn(context, todayLogs.isEmpty ? t('Start logging', 'লগ শুরু করুন') : t('Keep going', 'চালিয়ে যান'), () => context.push('/gym')),
          ])),
          if (groups.isNotEmpty) ...[
            Sec(t('This week', 'এই সপ্তাহ'), action: t('Open log', 'লগ খুলুন'), onAction: () => context.push('/gym')),
            SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
              for (final (i, e) in groups.entries.indexed) Padding(padding: const EdgeInsets.only(right: 10), child: Container(
                width: 96, padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
                decoration: BoxDecoration(color: i == 0 ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(20)),
                child: Column(children: [
                  Container(width: 40, height: 40, alignment: Alignment.center, decoration: BoxDecoration(color: i == 0 ? Colors.white24 : ds.primarySoft, shape: BoxShape.circle),
                      child: Icon(groupIcons[i % groupIcons.length], size: 20, color: i == 0 ? Colors.white : ds.brand)),
                  gap8, Tx(gname(e.key), (ty) => ty.label, color: i == 0 ? Colors.white : ds.text, max: 1),
                  Tx(t('${e.value} logs', '${n(e.value)}টি লগ'), (ty) => ty.caption, color: i == 0 ? Colors.white70 : ds.text2),
                ]),
              )),
            ])),
          ],
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Today’s log', 'আজকের লগ'), (ty) => ty.titleS), gap12,
            if (todayLogs.isEmpty) Tx(t('Nothing logged yet. Tap Start logging to add your first set.', 'এখনো কিছু লেখা হয়নি। প্রথম সেট যোগ করতে লগ শুরু করুন চাপুন।'), (ty) => ty.bodyS, color: ds.text2),
            for (final g in todayLogs) Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
              const CheckDot(true), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(g['exercise']?['name']), (ty) => ty.titleS, max: 1),
                Tx((g['sets'] as List).map((s) => '${n(s['reps'])} × ${n(s['kg'])} ${t('kg', 'কেজি')}').join(' · '), (ty) => ty.caption, color: ds.text2, max: 1),
              ])),
              if (g['oneRm'] != null) SoftPill('1RM ${n(g['oneRm'])}', icon: LucideIcons.award),
            ])),
          ])),
        ]);
      });
}

// ---- My plans (27E) ------------------------------------------------------------------------------------------------

class _MyPlansTab extends ConsumerStatefulWidget {
  const _MyPlansTab();
  @override
  ConsumerState<_MyPlansTab> createState() => _MyPlansState();
}

class _MyPlansState extends ConsumerState<_MyPlansTab> {
  int filter = 0;
  @override
  Widget build(BuildContext context) => Load('/programs', (rows) {
        final mine = (rows as List).where((p) => p['enrollment'] != null).toList();
        final act = mine.where((p) => p['enrollment']['status'] == 'ACTIVE').toList();
        final paused = mine.where((p) => p['enrollment']['status'] != 'ACTIVE').toList();
        final shown = [mine, act, paused][filter];
        return _list(onRefresh: () => ref.refresh(getProvider('/programs').future), [
          BrandHero(mood: 'wave', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Build your own plan', 'নিজের প্ল্যান বানান'), (ty) => ty.h2, color: Colors.white), gap8,
            Tx(t('Pick a goal, a time and the moves you like. We arrange the rest.', 'লক্ষ্য, সময় আর পছন্দের ব্যায়াম বেছে নিন — বাকিটা আমরা সাজিয়ে দেব।'), (ty) => ty.bodyS, color: Colors.white), gap16,
            _heroBtn(context, t('New plan', 'নতুন প্ল্যান'), () => context.push('/plan/builder')),
          ])),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (i, l) in [t('All (${mine.length})', 'সব (${n(mine.length)})'), t('Active (${act.length})', 'চলমান (${n(act.length)})'), t('Paused (${paused.length})', 'বিরতি (${n(paused.length)})')].indexed)
              Pill(l, selected: filter == i, onTap: () => setState(() => filter = i)),
          ]),
          if (shown.isEmpty) Empty(t('No plan of your own yet', 'এখনো নিজের প্ল্যান নেই'), t('Build your own plan in two easy steps.', '২টা সহজ ধাপে নিজের প্ল্যান বানান।'), mood: 'wave'),
          for (final p in shown) PlanCard(
            title: lx(p['title']),
            status: p['enrollment']['status'] == 'ACTIVE' ? t('Active', 'চলমান') : t('Paused', 'বিরতি'),
            meta: t('${(p['enrollment']['days'] as List? ?? const []).length} days a week · ${p['enrollment']['percent']}% done', 'সপ্তাহে ${n((p['enrollment']['days'] as List? ?? const []).length)} দিন · ${n(p['enrollment']['percent'])}% শেষ'),
            progress: (p['enrollment']['percent'] ?? 0) / 100,
            minutes: n(p['enrollment']['minutes']),
            onTap: () => context.push('/programs/${p['id']}'),
          ),
        ]);
      });
}
