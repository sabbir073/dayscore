// Figma 36–39: diet setup, weekly meals, meal picker and water.
import '../core/p4.dart' show scheduleWaterReminders;
import '../ui/kit.dart';

const _goals = ['LOSS', 'KEEP', 'GAIN'];
const _likes = [('RICE_FISH', 'Rice & fish', 'ভাত-মাছ'), ('RUTI', 'Ruti', 'রুটি'), ('DAL', 'Dal', 'ডাল'), ('VEG', 'Vegetables', 'সবজি'), ('CHICKEN', 'Chicken', 'মুরগি'), ('EGG', 'Egg', 'ডিম'), ('VEGETARIAN', 'Vegetarian', 'নিরামিষ')];
const _avoid = [('BEEF', 'Beef', 'গরুর মাংস'), ('SHRIMP', 'Shrimp', 'চিংড়ি'), ('DAIRY', 'Milk', 'দুধ'), ('OILY', 'Very oily', 'বেশি তেল')];
const _water = Color(0xFF2DB59D);

String _slotShort(String s) => switch (s) { 'BREAKFAST' => t('Morning', 'সকাল'), 'LUNCH' => t('Noon', 'দুপুর'), 'SNACK' => t('Afternoon', 'বিকেল'), _ => t('Night', 'রাত') };
String _slotMeal(String s) => switch (s) { 'BREAKFAST' => t('breakfast', 'সকালের নাশতা'), 'LUNCH' => t('lunch', 'দুপুরের খাবার'), 'SNACK' => t('afternoon snack', 'বিকেলের নাশতা'), _ => t('dinner', 'রাতের খাবার') };
IconData _slotIcon(String s) => switch (s) { 'BREAKFAST' => LucideIcons.sun, 'LUNCH' => LucideIcons.utensils, 'SNACK' => LucideIcons.clock, _ => LucideIcons.moon };
String taka(num v) => '৳ ${n(v.round())}';
String kcalText(num v) => t('${v.round()} kcal', '${n(v.round())} ক্যালরি');

/// Close (×) bar used by the full-screen diet steps: 40 px round button, centred title.
Widget _bar(BuildContext context, String title, {IconData icon = LucideIcons.x, Widget? action}) => SizedBox(height: 44, child: Row(children: [
      CircleBtn(icon, size: 40, bg: context.ds.surface, onTap: () => context.canPop() ? context.pop() : context.go('/meal-plan')), gap8,
      Expanded(child: Tx(title, (ty) => ty.titleS, max: 1, align: TextAlign.center)), gap8,
      action ?? const SizedBox(width: 40),
    ]));

Widget _card(BuildContext context, List<Widget> children) => Container(padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: context.ds.surface, borderRadius: BorderRadius.circular(24)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children));

// ---- Figma 36: diet setup ------------------------------------------------------------------------------------------

class DietSetupScreen extends ConsumerStatefulWidget {
  const DietSetupScreen({super.key});
  @override
  ConsumerState<DietSetupScreen> createState() => _DietSetupState();
}

class _DietSetupState extends ConsumerState<DietSetupScreen> {
  String? goal;
  Set<String>? likes, avoid;
  double? budget;
  bool busy = false;

  @override
  Widget build(BuildContext context) => Load('/nutrition/prefs', (p) {
        final ds = context.ds;
        goal ??= p['goal'];
        likes ??= {...(p['likes'] as List).cast<String>()};
        avoid ??= {...(p['avoid'] as List).cast<String>()};
        budget ??= (p['budget'] as num).toDouble();
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: _bar(context, t('Meal plan', 'খাবারের পরিকল্পনা'))),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 16), children: [
            Tx(t('What food do you like?', 'কেমন খাবার পছন্দ?'), (ty) => ty.display.copyWith(fontSize: 30)),
            gap8,
            Tx(t('The plan uses local food and keeps to your budget.', 'দেশি খাবার দিয়েই প্লান হবে — বাজেট মেনে।'), (ty) => ty.bodyM, color: ds.text2),
            gap24,
            _card(context, [
              Tx(t('Goal', 'লক্ষ্য'), (ty) => ty.titleS), gap12,
              Segmented([t('Lose weight', 'ওজন কমানো'), t('Keep', 'ঠিক রাখা'), t('Gain', 'বাড়ানো')], index: _goals.indexOf(goal!), expand: true, onChanged: (i) => setState(() => goal = _goals[i])),
            ]),
            gap16,
            _card(context, [
              Tx(t('Likes', 'পছন্দ'), (ty) => ty.titleS), gap12,
              Chips([for (final l in _likes) t(l.$2, l.$3)], isOn: (i) => likes!.contains(_likes[i].$1),
                  onTap: (i) => setState(() => likes!.contains(_likes[i].$1) ? likes!.remove(_likes[i].$1) : likes!.add(_likes[i].$1))),
            ]),
            gap16,
            _card(context, [
              Tx(t('Avoid', 'এড়িয়ে চলুন'), (ty) => ty.titleS), gap12,
              Chips([for (final l in _avoid) t(l.$2, l.$3)], isOn: (i) => avoid!.contains(_avoid[i].$1),
                  onTap: (i) => setState(() => avoid!.contains(_avoid[i].$1) ? avoid!.remove(_avoid[i].$1) : avoid!.add(_avoid[i].$1))),
            ]),
            gap16,
            _card(context, [
              Row(children: [Expanded(child: Tx(t('Daily budget', 'দৈনিক বাজেট'), (ty) => ty.titleS)), Tx(taka(budget!).replaceAll(' ', ''), (ty) => ty.titleM, color: ds.brand)]),
              SliderTheme(data: SliderTheme.of(context).copyWith(trackHeight: 8, activeTrackColor: ds.primary, inactiveTrackColor: ds.track, thumbColor: ds.primary,
                  overlayShape: SliderComponentShape.noOverlay, tickMarkShape: SliderTickMarkShape.noTickMark, thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 9)),
                  child: Padding(padding: const EdgeInsets.only(top: 12), child: Slider(value: budget!.clamp(100, 600), min: 100, max: 600, divisions: 20, onChanged: (v) => setState(() => budget = v)))),
            ]),
          ])),
          SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Make my plan', 'প্লান তৈরি করুন'), busy: busy, onTap: () async {
            setState(() => busy = true);
            final ok = await attempt(context, () => ref.api.put('/nutrition/prefs', {'goal': goal, 'likes': likes!.toList(), 'avoid': avoid!.toList(), 'budget': budget!.round()}));
            if (!context.mounted) return;
            setState(() => busy = false);
            if (!ok) return;
            ref.invalidate(getProvider('/nutrition/prefs'));
            ref.invalidate(getProvider('/nutrition/week'));
            context.canPop() ? context.pop() : context.go('/meal-plan');
          }))),
        ])));
      });
}

// ---- Figma 37: weekly meals ----------------------------------------------------------------------------------------

class MealPlanScreen extends ConsumerStatefulWidget {
  const MealPlanScreen({super.key});
  @override
  ConsumerState<MealPlanScreen> createState() => _MealPlanState();
}

class _MealPlanState extends ConsumerState<MealPlanScreen> {
  String? day;
  bool busy = false;
  static const path = '/nutrition/week';

  @override
  Widget build(BuildContext context) => Load('/nutrition/prefs', (p) {
        if (p['saved'] != true) {
          return Screen(back: true, title: t('Weekly meals', 'সাপ্তাহিক খাবার'), children: [
            const Companion(mood: 'wave', size: 160),
            Tx(t('Tell me what you like and I will plan the week.', 'কী খেতে ভালোবাসেন বলুন, পুরো সপ্তাহের খাবার সাজিয়ে দেব।'), (ty) => ty.titleM, align: TextAlign.center),
            Btn(t('Set up my meals', 'খাবারের প্লান সাজাই'), onTap: () => context.push('/diet/setup')),
          ]);
        }
        return Load(path, (w) {
          final ds = context.ds;
          final days = w['days'] as List;
          day ??= w['today'];
          final d = days.firstWhere((x) => x['date'] == day, orElse: () => days.first) as Map;
          final meals = d['meals'] as List;
          final isToday = d['date'] == w['today'];
          final past = (d['date'] as String).compareTo(w['today']) < 0;
          final hour = DateTime.now().hour;
          const slotHour = {'BREAKFAST': 6, 'LUNCH': 12, 'SNACK': 16, 'DINNER': 19};
          return Screen(back: true, title: t('Weekly meals', 'সাপ্তাহিক খাবার'), actionIcon: LucideIcons.refreshCw, onAction: past || busy ? null : () async {
            setState(() => busy = true);
            await attempt(context, () => ref.api.post('/nutrition/refresh', {'date': d['date']}));
            ref.invalidate(getProvider(path));
            if (mounted) setState(() => busy = false);
          }, children: [
            NoteCard(t('Today’s plate', 'আজকের প্লেট'), t('Portions for you, what each food does, and what to avoid.', 'আপনার মাপে পরিমাণ, কোন খাবার কী উপকার করে, আর কী বাদ দেবেন।'), icon: LucideIcons.chartPie, onTap: () => context.push('/diet/chart')),
            SizedBox(height: 58, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: days.length, separatorBuilder: (_, _) => gap8, itemBuilder: (_, i) {
              final x = days[i] as Map;
              final on = x['date'] == d['date'];
              final dt = parseDay(x['date'])!;
              return GestureDetector(onTap: () => setState(() => day = x['date']), child: AnimatedContainer(duration: const Duration(milliseconds: 160), width: 52,
                  decoration: BoxDecoration(color: on ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(16)),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Tx(dayShort(dt), (ty) => ty.caption, color: on ? Colors.white : ds.text2),
                    Tx(n(dt.day), (ty) => ty.titleS, color: on ? Colors.white : ds.text),
                  ])));
            })),
            Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(isToday ? t('Today’s total', 'আজ মোট') : t('Day total', 'দিনের মোট'), (ty) => ty.caption, color: ds.text2),
                Tx('${kcalText(d['kcal'])} · ${taka(d['cost'])}', (ty) => ty.titleS),
              ])),
              Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: d['inBudget'] == true ? ds.successSoft : ds.warningSoft, borderRadius: BorderRadius.circular(999)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(d['inBudget'] == true ? LucideIcons.check : LucideIcons.triangleAlert, size: 14, color: d['inBudget'] == true ? Ds.success : Ds.warning), gap4,
                    Tx(d['inBudget'] == true ? t('Within budget', 'বাজেটের মধ্যে') : t('Over budget', 'বাজেটের বেশি'), (ty) => ty.caption, color: d['inBudget'] == true ? ds.textSuccess : ds.text),
                  ])),
            ])),
            if (meals.isEmpty) Empty(t('Nothing planned for this day', 'এই দিনের জন্য কোনো খাবার সাজানো নেই'), t('Past days only show what was planned.', 'আগের দিনে শুধু যা সাজানো ছিল তা দেখায়।'), icon: LucideIcons.utensils),
            for (final m in meals) () {
              final s = m['slot'] as String;
              final now = past || (isToday && hour >= (slotHour[s] ?? 0));
              final r = BorderRadius.circular(24);
              return Material(color: ds.surface, borderRadius: r, child: InkWell(borderRadius: r,
                  onTap: past ? null : () => context.push('/meal/pick?id=${m['id']}&slot=$s').then((_) => ref.invalidate(getProvider(path))),
                  child: Padding(padding: const EdgeInsets.all(14), child: Row(children: [
                    Container(width: 44, height: 44, decoration: BoxDecoration(color: now ? ds.primary : ds.primarySoft, shape: BoxShape.circle),
                        child: Icon(_slotIcon(s), size: 20, color: now ? Colors.white : ds.brand)),
                    gap12,
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Tx(_slotShort(s), (ty) => ty.caption, color: ds.text2),
                      Tx(lx(m['name']), (ty) => ty.titleS, max: 2),
                      Tx('${kcalText(m['kcal'])} · ${taka(m['cost'])}', (ty) => ty.caption, color: ds.text2),
                    ])),
                    if (!past) Icon(LucideIcons.chevronRight, size: 20, color: ds.text2),
                  ]))));
            }(),
            Row(children: [
              Expanded(child: Btn(t('Change my likes', 'পছন্দ বদলান'), kind: BtnKind.secondary, onTap: () => context.push('/diet/setup').then((_) => ref.invalidate(getProvider(path))))), gap12,
              Expanded(child: Btn(t('Shopping list', 'বাজারের তালিকা'), kind: BtnKind.soft, onTap: () => context.push('/finance/shopping'))),
            ]),
          ]);
        });
      });
}

// ---- Figma 38: meal picker -----------------------------------------------------------------------------------------

class MealPickerScreen extends ConsumerStatefulWidget {
  const MealPickerScreen({super.key, required this.mealId, required this.slot});
  final String mealId, slot;
  @override
  ConsumerState<MealPickerScreen> createState() => _MealPickerState();
}

class _MealPickerState extends ConsumerState<MealPickerScreen> {
  static const _tags = [('ALL', 'All', 'সব'), ('RICE', 'Rice', 'ভাত'), ('FISH', 'Fish', 'মাছ'), ('MEAT', 'Meat', 'মাংস'), ('VEGETARIAN', 'Vegetarian', 'নিরামিষ')];
  int tag = 0;
  String q = '';
  String? picked;
  bool busy = false;
  final search = TextEditingController();

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final path = '/nutrition/options?slot=${widget.slot}&tag=${_tags[tag].$1}';
    final tints = [const Color(0xFFFFE9D9), const Color(0xFFDDF5F1), ds.primarySoft, const Color(0xFFDDF5F1)];
    final tintFg = [const Color(0xFFE8792E), _water, ds.brand, _water];
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: _bar(context, t('Change ${_slotMeal(widget.slot)}', '${_slotMeal(widget.slot)} বদলান'))),
      Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 0), child: Container(height: 48, padding: const EdgeInsets.symmetric(horizontal: 16),
          decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(999)),
          child: Row(children: [
            Icon(LucideIcons.search, size: 18, color: ds.text2), gap8,
            Expanded(child: TextField(controller: search, onChanged: (v) => setState(() => q = v.trim().toLowerCase()), style: context.ty.bodyM,
                decoration: InputDecoration(isCollapsed: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, hintText: t('Search food…', 'খাবার খুঁজুন…'), hintStyle: context.ty.bodyM.c(ds.text2)))),
          ]))),
      SizedBox(height: 64, child: ListView.separated(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12), scrollDirection: Axis.horizontal, itemCount: _tags.length,
          separatorBuilder: (_, _) => gap8, itemBuilder: (_, i) => Pill(t(_tags[i].$2, _tags[i].$3), selected: i == tag, onTap: () => setState(() => tag = i)))),
      Expanded(child: Load(path, bare: true, (rows) {
        final all = (rows as List).where((d) => q.isEmpty || '${d['id']} ${(d['name'] as Map).values.join(' ')}'.toLowerCase().contains(q)).toList();
        if (all.isEmpty) return Empty(t('No dishes match', 'মেলে এমন খাবার নেই'), t('Try another word or filter.', 'অন্য শব্দ বা ফিল্টার দিয়ে দেখুন।'), icon: LucideIcons.utensils);
        return GridView.builder(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), itemCount: all.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 12, mainAxisSpacing: 12, mainAxisExtent: 196),
            itemBuilder: (_, i) {
              final d = all[i] as Map;
              final on = picked == d['id'];
              return GestureDetector(onTap: () => setState(() => picked = d['id']), child: AnimatedContainer(duration: const Duration(milliseconds: 140), padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24), border: Border.all(color: on ? ds.primary : Colors.transparent, width: 2)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(height: 84, width: double.infinity, decoration: BoxDecoration(color: tints[i % 4], borderRadius: BorderRadius.circular(16)),
                        child: Icon(LucideIcons.utensils, size: 30, color: tintFg[i % 4])),
                    gap8,
                    Expanded(child: Tx(lx(d['name']), (ty) => ty.titleS.copyWith(fontSize: 15), max: 2)),
                    Row(children: [
                      Expanded(child: Tx(kcalText(d['kcal']), (ty) => ty.caption, color: ds.text2)),
                      if (d['price'] != null) Tx(taka(d['price']), (ty) => ty.caption, color: ds.brand),
                    ]),
                  ])));
            });
      })),
      SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Choose this', 'এটা বেছে নিন'), busy: busy, onTap: picked == null ? null : () async {
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.post('/nutrition/meals/${widget.mealId}/choose', {'dishId': picked}));
        if (!context.mounted) return;
        setState(() => busy = false);
        if (ok) context.pop();
      }))),
    ])));
  }
}

// ---- Figma 39: water -----------------------------------------------------------------------------------------------

class WaterScreen extends ConsumerStatefulWidget {
  const WaterScreen({super.key});
  @override
  ConsumerState<WaterScreen> createState() => _WaterState();
}

class _WaterState extends ConsumerState<WaterScreen> {
  @override
  Widget build(BuildContext context) => Load('/water', (w) {
        final ds = context.ds;
        final g = w['glasses'] as int, goal = w['goal'] as int;
        final times = ((w['times'] as List?) ?? const []).cast<String>();
        final left = (goal - g).clamp(0, 99);
        final prefs = ref.watch(prefsProvider);
        final remind = prefs.getBool('water.remind') ?? false;
        Future<void> set(Map<String, dynamic> b) async { await attempt(context, () => ref.api.put('/water', b)); ref.reload(['/water', '/home']); }
        Future<void> setCount(int v) => set({'glasses': v.clamp(0, 30), 'at': () { final d = DateTime.now(); return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}'; }()});
        return Screen(back: true, title: t('Water', 'পানি'), actionIcon: LucideIcons.slidersHorizontal, onAction: () => sheet(context, title: t('Daily goal', 'দৈনিক লক্ষ্য'), (c) => Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              child: Chips([for (final v in [6, 7, 8, 9, 10, 12]) t('$v glasses', '${n(v)} গ্লাস')], isOn: (i) => [6, 7, 8, 9, 10, 12][i] == goal,
                  onTap: (i) { Navigator.pop(c); set({'goal': [6, 7, 8, 9, 10, 12][i]}); }))),
            bottom: [Row(children: [
              Expanded(child: Btn(t('− One glass', '− এক গ্লাস'), kind: BtnKind.soft, onTap: g > 0 ? () => setCount(g - 1) : null)), gap12,
              Expanded(child: Btn(t('+ One glass', '+ এক গ্লাস'), onTap: () => setCount(g + 1))),
            ])],
            children: [
              Center(child: SizedBox.square(dimension: 230, child: Stack(alignment: Alignment.center, children: [
                SizedBox.square(dimension: 220, child: TweenAnimationBuilder<double>(tween: Tween(end: goal == 0 ? 0 : (g / goal).clamp(0, 1)), duration: const Duration(milliseconds: 500),
                    builder: (_, v, _) => CircularProgressIndicator(value: v, strokeWidth: 14, color: _water, backgroundColor: ds.track, strokeCap: StrokeCap.round))),
                Companion(mood: g >= goal ? 'joy' : 'wave', size: 150),
              ]))),
              Column(children: [
                Tx(t('$g / $goal glasses', '${n(g)} / ${n(goal)} গ্লাস'), (ty) => ty.display),
                Tx(left == 0 ? t('Goal done for today. Well done!', 'আজকের লক্ষ্য পূরণ। দারুণ!')
                    : t('$left more glasses, ${(left * .25).toStringAsFixed(left * 25 % 10 == 0 ? 1 : 2)} L left', 'আর ${n(left)} গ্লাস — ${n((left * .25).toStringAsFixed(left * 25 % 10 == 0 ? 1 : 2))} লিটার বাকি'), (ty) => ty.bodyM, color: ds.text2),
              ]),
              Row(children: [
                for (var i = 0; i < goal; i++) ...[
                  if (i > 0) const SizedBox(width: 6),
                  Expanded(child: GestureDetector(onTap: () => setCount(i + 1 == g ? i : i + 1), child: AspectRatio(aspectRatio: .95, child: Container(
                      decoration: BoxDecoration(color: i < g ? _water : ds.surface, borderRadius: BorderRadius.circular(12)),
                      child: Icon(LucideIcons.droplet, size: 18, color: i < g ? Colors.white : ds.disabled))))),
                ],
              ]),
              Group([
                RowTile(t('Remind me every 2 hours', 'প্রতি ২ ঘণ্টায় মনে করান'), icon: LucideIcons.bell, trail: Sw(remind, onChanged: (v) async {
                  await prefs.setBool('water.remind', v);
                  setState(() {});
                  await scheduleWaterReminders(v);
                })),
                RowTile(t('Today’s history', 'আজকের ইতিহাস'), icon: LucideIcons.clock, trailText: t('$g times', '${n(g)} বার'), chev: true, onTap: () => sheet(context, title: t('Today’s history', 'আজকের ইতিহাস'), (c) => Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    child: g == 0 ? Tx(t('No water logged yet today.', 'আজ এখনো পানি লেখা হয়নি।'), (ty) => ty.bodyM, color: ds.text2)
                        : Column(children: [
                            for (var i = g - 1; i >= 0; i--) RowTile(t('Glass ${i + 1}', '${n(i + 1)} নম্বর গ্লাস'), icon: LucideIcons.droplet,
                                trailText: i < times.length && times[i].isNotEmpty ? clock(times[i]) : '–'),
                          ])))),
              ]),
            ]);
      });
}
