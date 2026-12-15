import 'dart:async';
import 'dart:convert';

import 'package:image_picker/image_picker.dart';

import 'package:url_launcher/url_launcher.dart';

import '../ui/kit.dart';
import '../ui/more.dart';
import '../ui/popups.dart';

// ---- Health profile (Phase 2 Part 7) -------------------------------------------------------------------------------

class HealthProfileScreen extends ConsumerStatefulWidget {
  const HealthProfileScreen({super.key});
  @override
  ConsumerState<HealthProfileScreen> createState() => _HealthState();
}

class _HealthState extends ConsumerState<HealthProfileScreen> {
  Map<String, dynamic>? p;
  List conds = const [];
  bool consent = false, busy = false;
  final h = TextEditingController(), w = TextEditingController(), meds = TextEditingController(), rest = TextEditingController(), allergies = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final r = await ref.read(apiProvider).get('/health/profile') as Map;
    final prof = Map<String, dynamic>.from((r['profile'] as Map?) ?? {});
    setState(() {
      p = prof;
      conds = r['conditions'] as List;
      consent = prof['consentAt'] != null;
      h.text = '${prof['heightCm'] ?? ''}';
      w.text = '${prof['weightKg'] ?? ''}';
      meds.text = prof['medicines'] ?? '';
      rest.text = prof['restrictions'] ?? '';
      allergies.text = ((prof['allergies'] as List?) ?? const []).join(', ');
    });
  }

  Future<void> save() async {
    setState(() => busy = true);
    final ok = await attempt(context, () => ref.api.put('/health/profile', {
          ...p!..removeWhere((k, _) => ['userId', 'consentAt', 'updatedAt', 'sick', 'sickSince'].contains(k)),
          'heightCm': int.tryParse(h.text), 'weightKg': double.tryParse(w.text), 'medicines': meds.text, 'restrictions': rest.text,
          'allergies': [for (final x in allergies.text.split(',')) if (x.trim().isNotEmpty) x.trim()], 'consent': consent,
        }));
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) {
      ref.reload(['/health/plan', '/nutrition/target', '/home', '/routines']);
      toast(context, t('Saved', 'সেভ হয়েছে'));
      context.push('/me/health/plan');
    }
  }

  Widget _pick(String title, String key, List<(String, String)> opts) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.label), gap8,
        Chips([for (final o in opts) o.$2], isOn: (i) => p![key] == opts[i].$1, onTap: (i) => setState(() => p![key] = p![key] == opts[i].$1 ? null : opts[i].$1)),
      ]);

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (p == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final mine = Set<String>.from((p!['conditions'] as List?) ?? const []);
    return Screen(back: true, title: t('Health profile', 'স্বাস্থ্য প্রোফাইল'), sub: t('Used only to keep your plan safe. You can delete it any time.', 'শুধু আপনার প্ল্যান নিরাপদ রাখতে। যেকোনো সময় মুছতে পারবেন।'),
        actionIcon: LucideIcons.shieldPlus, onAction: () => context.push('/safety'), children: [
      Box(color: ds.infoSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(LucideIcons.lock, size: 18, color: Ds.info), gap8,
        Expanded(child: Tx(t('Medicines and notes are stored encrypted. DayScore gives general wellness guidance, not medical advice.', 'ওষুধ ও নোট এনক্রিপ্ট করে রাখা হয়। DayScore সাধারণ সুস্থতার পরামর্শ দেয়, চিকিৎসা নয়।'), (ty) => ty.bodyM)),
      ])),
      _pick(t('Age', 'বয়স'), 'ageBand', [('UNDER_18', t('Under 18', '১৮-র কম')), ('18_29', '18–29'), ('30_44', '30–44'), ('45_59', '45–59'), ('60_PLUS', '60+')]),
      _pick(t('Sex', 'লিঙ্গ'), 'sex', [('FEMALE', t('Female', 'নারী')), ('MALE', t('Male', 'পুরুষ'))]),
      Row(children: [Expanded(child: Field(t('Height (cm)', 'উচ্চতা (সেমি)'), h, kb: TextInputType.number)), gap12, Expanded(child: Field(t('Weight (kg)', 'ওজন (কেজি)'), w, kb: const TextInputType.numberWithOptions(decimal: true)))]),
      if (p!['sex'] == 'FEMALE' && p!['consentAt'] != null && ref.routeShown('/health/cycle')) Box(onTap: () => context.push('/health/cycle'), child: Row(children: [
        IconBadge(LucideIcons.flower2, bg: tone(context, 4).$1, fg: tone(context, 4).$2), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Period and body', 'পিরিয়ড ও শরীর'), (ty) => ty.label), Tx(t('Private cycle log; your plan follows it if you want.', 'গোপন চক্রের লগ; চাইলে আপনার প্ল্যান সেই অনুযায়ী চলবে।'), (ty) => ty.caption, color: ds.text2)])),
        Icon(LucideIcons.chevronRight, color: ds.icon),
      ])),
      if (p!['sex'] == 'FEMALE') _pick(t('Pregnancy', 'গর্ভাবস্থা'), 'pregnancy', [('PREGNANT', t('Pregnant', 'গর্ভবতী')), ('BREASTFEEDING', t('Breastfeeding', 'বুকের দুধ খাওয়াচ্ছেন')), ('NONE', t('No', 'না'))]),
      _pick(t('How active are you?', 'আপনি কতটা সক্রিয়?'), 'activity', [('SEDENTARY', t('Mostly sitting', 'বেশিরভাগ বসে')), ('LIGHT', t('Light', 'হালকা')), ('MODERATE', t('Moderate', 'মাঝারি')), ('ACTIVE', t('Very active', 'খুব সক্রিয়'))]),
      _pick(t('Goal', 'লক্ষ্য'), 'goal', [('WELLNESS', t('Feel well', 'ভালো থাকা')), ('LOSS', t('Lose weight', 'ওজন কমানো')), ('GAIN', t('Gain weight', 'ওজন বাড়ানো')), ('CONTROL', t('Manage a condition', 'রোগ নিয়ন্ত্রণ'))]),
      Sec(t('Conditions', 'রোগ বা অবস্থা')),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final c in conds) Pill(lx(c['name']), selected: mine.contains(c['code']), onTap: () => setState(() {
          final s = Set<String>.from(mine);
          s.contains(c['code']) ? s.remove(c['code']) : s.add(c['code']);
          p!['conditions'] = s.toList();
        })),
      ]),
      Field(t('Allergies (comma separated)', 'অ্যালার্জি (কমা দিয়ে)'), allergies),
      Field(t('Medicines (optional)', 'ওষুধ (ঐচ্ছিক)'), meds, lines: 2),
      Field(t('Food or exercise limits from your doctor', 'ডাক্তারের দেওয়া খাবার বা ব্যায়ামের সীমা'), rest, lines: 2),
      Box(onTap: () => setState(() => p!['canFast'] = !(p!['canFast'] == true)), child: Row(children: [Expanded(child: Tx(t('My doctor says I can fast', 'ডাক্তার বলেছেন রোজা রাখতে পারি'), (ty) => ty.label)), Sw(p!['canFast'] == true, onChanged: (v) => setState(() => p!['canFast'] = v))])),
      Box(onTap: () => setState(() => p!['edFlag'] = !(p!['edFlag'] == true)), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Hide calorie numbers', 'ক্যালরির সংখ্যা লুকান'), (ty) => ty.label), Tx(t('Good if counting food makes you anxious.', 'খাবার গোনা অস্বস্তি দিলে ভালো।'), (ty) => ty.caption, color: ds.text2)])),
        Sw(p!['edFlag'] == true, onChanged: (v) => setState(() => p!['edFlag'] = v)),
      ])),
      Box(onTap: () => setState(() => consent = !consent), child: Row(children: [CheckDot(consent, square: true), gap12, Expanded(child: Tx(t('I agree that DayScore stores these health details to shape my plan.', 'আমার প্ল্যান তৈরিতে DayScore এই স্বাস্থ্য তথ্য রাখতে পারবে, আমি রাজি।'), (ty) => ty.bodyM))])),
      if (p!['consentAt'] != null) Btn(t('Delete my health data', 'আমার স্বাস্থ্য তথ্য মুছুন'), kind: BtnKind.danger, onTap: () async {
        if (!await confirm(context, t('Delete health data?', 'স্বাস্থ্য তথ্য মুছবেন?'), t('Your profile, weight log and plan notes are removed.', 'প্রোফাইল, ওজনের লগ ও প্ল্যানের নোট মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true) || !mounted) return;
        await ref.api.delete('/health/profile');
        ref.reload(['/health/plan', '/nutrition/target', '/home']);
        if (mounted) context.pop();
      }),
    ], bottom: [Btn(t('Save and see my plan', 'সেভ করে প্ল্যান দেখুন'), busy: busy, onTap: consent ? save : null)]);
  }
}

String verdictLabel(String? v) => switch (v) { 'GOOD' => t('Good for you', 'আপনার জন্য ভালো'), 'LIMIT' => t('Eat less', 'কম খান'), 'AVOID' => t('Avoid', 'এড়িয়ে চলুন'), _ => t('Fine', 'ঠিক আছে') };
Color verdictColor(String? v) => switch (v) { 'GOOD' => Ds.success, 'LIMIT' => Ds.warning, 'AVOID' => Ds.danger, _ => Ds.info };

class HealthPlanScreen extends ConsumerWidget {
  const HealthPlanScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/plan', (p) {
        final ds = context.ds;
        List ls(String k) => (p[k] as List?) ?? const [];
        final food = (p['food'] as Map?) ?? const {};
        return Screen(back: true, title: t('My health plan', 'আমার স্বাস্থ্য প্ল্যান'), actionIcon: LucideIcons.pencil, onAction: () => context.push('/me/health'), children: [
          Box(color: p['level'] == 'RED' ? ds.dangerSoft : p['level'] == 'AMBER' ? ds.warningSoft : ds.successSoft, child: Row(children: [
            Icon(p['level'] == 'GREEN' ? LucideIcons.shieldCheck : LucideIcons.shield, color: p['level'] == 'RED' ? Ds.danger : null), gap12,
            Expanded(child: Tx(p['level'] == 'GREEN' ? t('No special limits. Keep the basics.', 'বিশেষ সীমা নেই। মৌলিক অভ্যাস চালিয়ে যান।') : t('Your plan is adjusted for your health.', 'আপনার স্বাস্থ্য অনুযায়ী প্ল্যান বদলানো হয়েছে।'), (ty) => ty.label)),
          ])),
          if (p['reviewed'] != true) const ReviewNote(),
          Box(onTap: () async { await ref.api.post('/health/sick', {'sick': p['sick'] != true}); ref.reload(['/health/plan', '/home']); }, child: Row(children: [
            const IconBadge(LucideIcons.thermometer), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('I feel unwell today', 'আজ শরীর ভালো নেই'), (ty) => ty.label), Tx(t('Exercise is paused and the day turns gentle.', 'ব্যায়াম বন্ধ থাকবে, দিন হালকা হবে।'), (ty) => ty.caption, color: ds.text2)])),
            Sw(p['sick'] == true),
          ])),
          LinkGrid([
            (LucideIcons.pill, t('Medicines', 'ওষুধ'), '/health/medicines'),
            (LucideIcons.fileText, t('Prescriptions', 'প্রেসক্রিপশন'), '/health/prescriptions'),
            (LucideIcons.stethoscope, t('Doctor visits', 'ডাক্তার দেখানো'), '/health/visits'),
            (LucideIcons.heartHandshake, t('Family medicines', 'পরিবারের ওষুধ'), '/health/care'),
          ]),
          Stats([(n(p['water']?['glasses'] ?? 8), t('Glasses of water', 'গ্লাস পানি')), (switch (p['exercise']?['maxIntensity']) { 'NONE' => t('Rest', 'বিশ্রাম'), 'LIGHT' => t('Light', 'হালকা'), 'MODERATE' => t('Moderate', 'মাঝারি'), _ => t('Any', 'যেকোনো') }, t('Exercise', 'ব্যায়াম'))], colored: true),
          if ((food['prefer'] as List? ?? const []).isNotEmpty || (food['avoid'] as List? ?? const []).isNotEmpty) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Food', 'খাবার'), (ty) => ty.titleS), gap8,
            for (final (k, lbl) in [('prefer', t('More of', 'বেশি')), ('limit', t('Less of', 'কম')), ('avoid', t('Avoid', 'এড়িয়ে চলুন'))])
              if ((food[k] as List? ?? const []).isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 6), child: Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                Tx('$lbl:', (ty) => ty.label), for (final x in food[k]) Tag('$x'.toLowerCase().replaceAll('_', ' '), i: k == 'prefer' ? 2 : k == 'limit' ? 3 : 1),
              ])),
            gap8, Btn(t('Open food library', 'খাবারের তালিকা'), kind: BtnKind.soft, onTap: () => context.push('/food/library')),
          ])),
          for (final x in ls('fasting')) NoteCard(t('Fasting', 'রোজা'), lx(x['note']), icon: LucideIcons.moon),
          for (final x in (p['exercise']?['notes'] as List? ?? const [])) NoteCard(t('Exercise', 'ব্যায়াম'), lx(x), icon: LucideIcons.activity),
          if (ls('redFlags').isNotEmpty) Box(color: ds.dangerSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Get help now if you have', 'এগুলো হলে এখনই সাহায্য নিন'), (ty) => ty.titleS, color: Ds.danger), gap8,
            for (final x in ls('redFlags')) Tx('• ${lx(x)}', (ty) => ty.bodyM),
            gap8, Btn(t('Emergency numbers', 'জরুরি নম্বর'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => context.push('/safety')),
          ])),
          if (ls('doctorWhen').isNotEmpty) NoteCard(t('See a doctor when', 'ডাক্তার দেখান যখন'), ls('doctorWhen').map((x) => '• ${lx(x)}').join('\n'), icon: LucideIcons.stethoscope),
          for (final r in ls('rules')) RowTile(lx(r['title']), sub: (r['sources'] as List? ?? const []).map((s) => s['name']).join(', '), trail: SafetyBadge(r['level'])),
        ]);
      });
}

// ---- Safety sheet (Part 7.9) ---------------------------------------------------------------------------------------

class SafetyScreen extends ConsumerWidget {
  const SafetyScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/safety', (s) {
        final ds = context.ds;
        return Screen(back: true, title: t('Safety and emergency', 'নিরাপত্তা ও জরুরি'), children: [
          for (final e in (s['emergency'] as List)) Box(color: ds.dangerSoft, shadow: false, onTap: () => launchUrl(Uri.parse('tel:${e['number']}')), child: Row(children: [
            const IconBadge(LucideIcons.phone, bg: Ds.danger, fg: Colors.white), gap12,
            Expanded(child: Tx(lx(e['label']), (ty) => ty.label)), gap8,
            Tx(e['number'], (ty) => '${e['number']}'.length > 6 ? ty.label : ty.titleM, color: Ds.danger),
          ])),
          Sec(t('Warning signs', 'সতর্কতার লক্ষণ')),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final x in (s['redFlags'] as List)) Padding(padding: const EdgeInsets.only(bottom: 6), child: Tx('• ${lx(x)}', (ty) => ty.bodyM))])),
          Tx(lx(s['disclaimer']), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

// ---- Food library and log (Part 8) ---------------------------------------------------------------------------------

class FoodLibraryScreen extends ConsumerStatefulWidget {
  const FoodLibraryScreen({super.key});
  @override
  ConsumerState<FoodLibraryScreen> createState() => _FoodLibState();
}

class _FoodLibState extends ConsumerState<FoodLibraryScreen> {
  final q = TextEditingController();
  String group = 'ALL', query = '';
  Timer? wait;
  static const groups = ['ALL', 'GRAIN', 'PULSE', 'FISH', 'MEAT', 'EGG_DAIRY', 'VEGETABLE', 'LEAFY', 'FRUIT', 'NUT', 'OIL_FAT', 'SWEET', 'SNACK', 'DRINK', 'DISH', 'SPICE'];

  @override
  void dispose() {
    wait?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final path = '/foods?${[if (group != 'ALL') 'group=$group', if (query.isNotEmpty) 'q=${Uri.encodeQueryComponent(query)}'].join('&')}';
    return Screen(back: true, title: t('Food library', 'খাবারের তালিকা'), sub: t('1,000+ Bangladeshi foods with nutrition per 100 g.', '১,০০০+ বাংলাদেশি খাবার, প্রতি ১০০ গ্রামে পুষ্টি।'), actionIcon: LucideIcons.notebookPen, onAction: () => context.push('/food/log'), children: [
      const ReviewNote(),
      Field(t('Search', 'খুঁজুন'), q, hint: t('rice, dal, ilish…', 'ভাত, ডাল, ইলিশ…'), onChanged: (v) {
        wait?.cancel();
        wait = Timer(const Duration(milliseconds: 400), () => setState(() => query = v.trim()));
      }),
      SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
        for (final g in groups) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(g == 'ALL' ? t('All', 'সব') : g[0] + g.substring(1).toLowerCase().replaceAll('_', ' & '), selected: group == g, onTap: () => setState(() => group = g))),
      ])),
      Load(path, (rows) {
        final list = rows as List;
        if (list.isEmpty) return Empty(t('No match', 'মেলেনি'), t('Try another word.', 'অন্য শব্দ দিয়ে দেখুন।'), icon: LucideIcons.search);
        return Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
          for (final x in list) RowTile(lx(x['name']), sub: '${n(x['per100g']?['kcal'])} kcal · ${t('GI', 'জিআই')} ${x['gi'] ?? '–'}', chev: true, onTap: () => context.push('/food/item/${x['id']}')),
        ]));
      }, bare: true),
    ]);
  }
}

Future<void> logFoodSheet(BuildContext context, WidgetRef ref, Map f, {bool dish = false}) async {
  final portions = (f['portions'] as List?) ?? const [];
  final grams = TextEditingController(text: '${dish ? f['servingG'] : portions.isNotEmpty ? portions.first['grams'] : 100}');
  var slot = DateTime.now().hour < 11 ? 'BREAKFAST' : DateTime.now().hour < 16 ? 'LUNCH' : DateTime.now().hour < 19 ? 'SNACK' : 'DINNER';
  final slots = [('BREAKFAST', t('Breakfast', 'সকালের নাস্তা')), ('LUNCH', t('Lunch', 'দুপুর')), ('SNACK', t('Snack', 'নাস্তা')), ('DINNER', t('Dinner', 'রাত'))];
  final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(lx(f['name']), (ty) => ty.titleM), gap12,
        Chips([for (final s in slots) s.$2], isOn: (i) => slot == slots[i].$1, onTap: (i) => set(() => slot = slots[i].$1)), gap12,
        if (portions.isNotEmpty) ...[Wrap(spacing: 8, runSpacing: 8, children: [for (final p in portions) Pill('${lx(p['label'])} · ${n(p['grams'])} g', selected: grams.text == '${p['grams']}', onTap: () => set(() => grams.text = '${p['grams']}'))]), gap12],
        Field(t('Grams', 'গ্রাম'), grams, kb: TextInputType.number, onChanged: (_) => set(() {})), gap16,
        Btn(t('Add to today', 'আজকে যোগ করুন'), onTap: () => Navigator.pop(c, true)),
      ]))));
  if (ok != true || !context.mounted) return;
  if (await attempt(context, () => ref.api.post('/food-log', {dish ? 'dishId' : 'foodItemId': f['id'], 'grams': int.tryParse(grams.text) ?? 100, 'slot': slot}))) {
    ref.reload(['/food-log', '/home']);
    if (context.mounted) toast(context, t('Added', 'যোগ হয়েছে'));
  }
}

class FoodItemScreen extends ConsumerWidget {
  const FoodItemScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/foods/$id', (f) {
        final ds = context.ds;
        final p = (f['per100g'] as Map?) ?? const {};
        final v = f['forYou']?['verdict'] as String?;
        String g(String k, String unit) => '${n(p[k] ?? 0)} $unit';
        return Screen(back: true, title: lx(f['name']), sub: t('Per 100 g', 'প্রতি ১০০ গ্রামে'), children: [
          if (f['reviewedById'] == null) const ReviewNote(),
          Box(color: verdictColor(v).withValues(alpha: .12), shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Icon(v == 'AVOID' ? LucideIcons.circleX : v == 'LIMIT' ? LucideIcons.circleAlert : LucideIcons.circleCheck, color: verdictColor(v)), gap8, Tx(verdictLabel(v), (ty) => ty.titleS)]),
            for (final r in (f['forYou']?['reasons'] as List? ?? const [])) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('• ${lx(r['reason'])}', (ty) => ty.bodyM)),
          ])),
          Stats([(n(p['kcal'] ?? 0), 'kcal'), (g('protein', 'g'), t('Protein', 'প্রোটিন')), (g('carb', 'g'), t('Carbs', 'শর্করা'))], colored: true),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (k, lbl, u) in [('fat', t('Fat', 'চর্বি'), 'g'), ('fibre', t('Fibre', 'আঁশ'), 'g'), ('sugar', t('Sugar', 'চিনি'), 'g'), ('sodium', t('Sodium', 'সোডিয়াম'), 'mg'), ('potassium', t('Potassium', 'পটাশিয়াম'), 'mg'), ('iron', t('Iron', 'আয়রন'), 'mg'), ('calcium', t('Calcium', 'ক্যালসিয়াম'), 'mg')])
              RowTile(lbl, trailText: g(k, u)),
            RowTile(t('Glycaemic index', 'গ্লাইসেমিক ইনডেক্স'), trailText: '${f['gi'] ?? '–'}'),
          ])),
          for (final b in (f['benefits'] as List? ?? const [])) NoteCard(t('Why eat it', 'কেন খাবেন'), lx(b), icon: LucideIcons.leaf),
          for (final c in (f['cautions'] as List? ?? const [])) NoteCard(t('Careful', 'সাবধান'), lx(c), icon: LucideIcons.triangleAlert),
          if (f['inSeason'] == true) const Tag('In season', i: 2),
          Tx('${t('Source', 'উৎস')}: ${(f['sources'] as List? ?? const []).map((s) => s['name']).join(', ')}', (ty) => ty.caption, color: ds.text2),
        ], bottom: [Btn(t('Log this food', 'এই খাবার লিখুন'), icon: LucideIcons.plus, onTap: () => logFoodSheet(context, ref, f))]);
      });
}

class FoodLogScreen extends ConsumerStatefulWidget {
  const FoodLogScreen({super.key});
  @override
  ConsumerState<FoodLogScreen> createState() => _FoodLogState();
}

class _FoodLogState extends ConsumerState<FoodLogScreen> {
  Map? plan;
  bool busy = false;
  @override
  Widget build(BuildContext context) => Load('/food-log', (d) {
        final ds = context.ds;
        final logs = d['logs'] as List;
        final target = (d['target'] as Map?) ?? const {};
        final userHide = ref.settings['hideCalories'] == true;
        final hidden = target['hidden'] == true || userHide;
        final why = userHide ? 'USER' : '${target['reason'] ?? 'MISSING'}';
        final kcal = num0(d['kcal']), goal = num0(target['kcal']);
        final slots = [('BREAKFAST', t('Breakfast', 'সকালের নাস্তা')), ('LUNCH', t('Lunch', 'দুপুর')), ('SNACK', t('Snack', 'নাস্তা')), ('DINNER', t('Dinner', 'রাত'))];
        return Screen(back: true, title: t('Food diary', 'খাবারের ডায়েরি'), onRefresh: () => ref.refresh(getProvider('/food-log').future), children: [
          if (!hidden) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Expanded(child: Tx('${n(kcal)} / ${n(goal)} kcal', (ty) => ty.titleM)), Tx(t('BMI ${target['bmi']}', 'বিএমআই ${n(target['bmi'])}'), (ty) => ty.caption, color: ds.text2)]), gap8,
            Bar(goal == 0 ? 0 : (kcal / goal).clamp(0, 1).toDouble(), h: 10, color: kcal > goal ? Ds.warning : null), gap8,
            Tx(t('Protein goal about ${target['protein']} g. Never below ${target['floor']} kcal.', 'প্রোটিন লক্ষ্য প্রায় ${n(target['protein'])} গ্রাম। কখনো ${n(target['floor'])} kcal-এর নিচে নয়।'), (ty) => ty.caption, color: ds.text2),
          ]))
          else NoteCard(t('Plates, not numbers', 'সংখ্যা নয়, প্লেট'), switch (why) {
              'ED' || 'AGE' || 'PREGNANCY' => t('For your safety we do not show calorie numbers. We focus on balanced, regular meals. Your doctor can give you your own amounts.', 'আপনার নিরাপত্তার জন্য ক্যালরির সংখ্যা দেখাই না। নিয়মিত সুষম খাবারে মনোযোগ দিই। নিজের পরিমাণ ডাক্তার বলে দিতে পারবেন।'),
              'USER' => t('You chose to hide calorie numbers. Turn them back on below any time.', 'আপনি ক্যালরির সংখ্যা লুকিয়েছেন। নিচে যেকোনো সময় আবার চালু করতে পারবেন।'),
              _ => t('Fill in your health profile (age, height, weight) to get a safe daily target.', 'নিরাপদ দৈনিক লক্ষ্য পেতে স্বাস্থ্য প্রোফাইল (বয়স, উচ্চতা, ওজন) পূরণ করুন।'),
            }, icon: LucideIcons.heart, onTap: why == 'MISSING' ? () => context.push('/me/health') : null),
          if (target['hidden'] != true) RowTile(t('Hide calorie numbers', 'ক্যালরির সংখ্যা লুকান'), icon: LucideIcons.eyeOff, trail: Sw(userHide, onChanged: (v) => ref.setSetting('hideCalories', v))),
          for (final s in slots) ...[
            Sec(s.$2, action: t('Add', 'যোগ'), onAction: () => context.push('/food/library')),
            for (final x in logs.where((l) => l['slot'] == s.$1)) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: RowTile(x['title'], sub: '${n(x['grams'])} g', trailText: hidden ? null : '${n(x['kcal'])} kcal',
                trail: CircleBtn(LucideIcons.trash2, size: 32, onTap: () async { await ref.api.delete('/food-log/${x['id']}'); ref.reload(['/food-log']); }))),
          ],
          Sec(t('Plan tomorrow’s meals', 'আগামীকালের খাবার পরিকল্পনা')),
          if (plan == null) Btn(t('Make a plan for me', 'আমার জন্য প্ল্যান করুন'), kind: BtnKind.soft, icon: LucideIcons.sparkles, busy: busy, onTap: () async {
            setState(() => busy = true);
            try { final r = await ref.api.post('/nutrition/plan', {}) as Map; setState(() { plan = r; busy = false; }); ref.reload(['/meal-plan']); } catch (e) { setState(() => busy = false); if (context.mounted) toast(context, e.toString()); }
          })
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final (k, m) in (plan!['meals'] as List).indexed) RowTile(m['title'], sub: slots.firstWhere((s) => s.$1 == m['slot'], orElse: () => (m['slot'], m['slot'])).$2, trailText: hidden ? null : '${n(m['kcal'])} kcal',
                trail: CircleBtn(LucideIcons.shuffle, size: 32, onTap: () async {
                  final r = await ref.api.post('/nutrition/swap', {'mealId': m['id']});
                  setState(() => (plan!['meals'] as List)[k] = r);
                })),
            if (plan!['note'] != null) Tx(lx(plan!['note']), (ty) => ty.caption, color: ds.text2),
          ])),
        ], bottom: [
          if (ref.on('food.photo') && !hidden) Btn(t('Snap my plate', 'প্লেটের ছবি তুলুন'), kind: BtnKind.soft, icon: LucideIcons.camera, onTap: () => foodPhoto(context, ref)),
          Btn(t('Add food', 'খাবার যোগ করুন'), icon: LucideIcons.plus, onTap: () => context.push('/food/library')),
        ]);
      });
}

/// Phase 3 M35 food photo: opt-in, the photo suggests 1-3 foods with portion chips, and nothing is logged until the user confirms.
Future<void> foodPhoto(BuildContext context, WidgetRef ref) async {
  final prefs = ref.read(prefsProvider);
  if (prefs.getBool('foodPhotoOk') != true) {
    final ok = await confirm(context, t('Use a photo of your plate?', 'প্লেটের ছবি ব্যবহার করবেন?'),
        t('The photo is sent to our AI helper to suggest what is on the plate. You check and confirm every item. The photo is deleted after 24 hours.', 'প্লেটে কী আছে বলতে ছবিটি আমাদের এআই সহকারীর কাছে যাবে। প্রতিটি খাবার আপনি দেখে নিশ্চিত করবেন। ছবিটি ২৪ ঘণ্টা পর মুছে যাবে।'), t('I agree', 'রাজি'));
    if (!ok) return;
    await prefs.setBool('foodPhotoOk', true);
  }
  if (!context.mounted) return;
  final src = await sheet<ImageSource>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Btn(t('Take a photo', 'ছবি তুলুন'), icon: LucideIcons.camera, onTap: () => Navigator.pop(c, ImageSource.camera)), gap8,
        Btn(t('Pick from gallery', 'গ্যালারি থেকে'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: () => Navigator.pop(c, ImageSource.gallery)), gap8,
      ]));
  if (src == null) return;
  final f = await pickPhoto(context, src, size: 1024, quality: 65);
  if (f == null || !context.mounted) return;
  final bytes = await f.readAsBytes();
  Map? r;
  final ok = await attempt(context, () async => r = await ref.api.post('/food/photo', {'mime': f.mimeType ?? 'image/jpeg', 'data': base64Encode(bytes), 'consent': true}) as Map);
  if (!ok || r == null || !context.mounted) return;
  final items = (r!['items'] as List).cast<Map>();
  if (items.isEmpty) { toast(context, t('No food found in this photo. Add it by name.', 'ছবিতে খাবার পাওয়া যায়নি। নাম দিয়ে যোগ করুন।')); return; }
  final pick = {for (final x in items) x['id'] as String: true};
  final grams = {for (final x in items) x['id'] as String: num0(x['grams']).round()};
  final h = DateTime.now().hour;
  var slot = h < 11 ? 'BREAKFAST' : h < 16 ? 'LUNCH' : h < 19 ? 'SNACK' : 'DINNER';
  final slots = [('BREAKFAST', t('Breakfast', 'সকালের নাস্তা')), ('LUNCH', t('Lunch', 'দুপুর')), ('SNACK', t('Snack', 'নাস্তা')), ('DINNER', t('Dinner', 'রাত'))];
  final save = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Is this right?', 'ঠিক আছে?'), (ty) => ty.titleM), gap4, Tx(lx(r!['note']), (ty) => ty.caption, color: c.ds.text2), gap12,
        for (final x in items) Padding(padding: const EdgeInsets.only(bottom: 10), child: Box(shadow: false, border: pick[x['id']] == true ? c.ds.accent : null, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          InkWell(onTap: () => set(() => pick[x['id']] = !(pick[x['id']] ?? false)), child: Row(children: [CheckDot(pick[x['id']] == true, square: true), gap8, Expanded(child: Tx(lx(x['name']), (ty) => ty.titleS))])), gap8,
          Wrap(spacing: 8, children: [for (final g in (x['chips'] as List)) Pill('${n(g)} g', selected: grams[x['id']] == g, onTap: () => set(() => grams[x['id']] = (g as num).round()))]),
        ]))),
        Chips([for (final s in slots) s.$2], isOn: (i) => slots[i].$1 == slot, onTap: (i) => set(() => slot = slots[i].$1)), gap16,
        Btn(t('Add to my diary', 'ডায়েরিতে যোগ করুন'), onTap: () => Navigator.pop(c, true)), gap8,
      ])));
  if (save != true || !context.mounted) return;
  for (final x in items.where((x) => pick[x['id']] == true)) {
    await attempt(context, () => ref.api.post('/food-log', {x['kind'] == 'dish' ? 'dishId' : 'foodItemId': x['id'], 'grams': grams[x['id']], 'slot': slot}));
  }
  ref.reload(['/food-log', '/home']);
  if (context.mounted) toast(context, t('Added', 'যোগ হয়েছে'));
}
