// M48 (Master Part F.2, F.2b): the diet chart. Today's plate with rings, meal cards with portions and benefit chips,
// "my plate", what the body gets this week, eat less / avoid with swaps, and "can I eat this?".
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/rendering.dart';
import 'package:share_plus/share_plus.dart';
import '../ui/kit.dart';
import '../ui/pdf.dart';

const _groupIcon = <String, (IconData, Color)>{
  'GRAIN': (LucideIcons.wheat, Color(0xFFE5A100)), 'FISH': (LucideIcons.fish, Color(0xFF2F7FD8)), 'MEAT': (LucideIcons.drumstick, Color(0xFFD9663B)), 'EGG_DAIRY': (LucideIcons.egg, Color(0xFFE5A100)),
  'PULSE': (LucideIcons.bean, Color(0xFFB7791F)), 'VEGETABLE': (LucideIcons.carrot, Color(0xFF1F9D63)), 'LEAFY': (LucideIcons.leaf, Color(0xFF1F9D63)), 'FRUIT': (LucideIcons.apple, Color(0xFFD93B6A)),
  'NUT': (LucideIcons.nut, Color(0xFFB7791F)), 'DRINK': (LucideIcons.cupSoda, Color(0xFF2DB59D)), 'SNACK': (LucideIcons.cookie, Color(0xFFD9663B)), 'SWEET': (LucideIcons.candy, Color(0xFFD93B6A)),
};
(IconData, Color) foodIcon(String? g) => _groupIcon[g] ?? (LucideIcons.utensils, const Color(0xFF7A5AF8));

const _benefitIcon = <String, IconData>{
  'utensils': LucideIcons.utensils, 'zap': LucideIcons.zap, 'eye': LucideIcons.eye, 'droplets': LucideIcons.droplets, 'bone': LucideIcons.bone, 'heart': LucideIcons.heart,
  'activity': LucideIcons.activity, 'leaf': LucideIcons.leaf, 'sparkles': LucideIcons.sparkles, 'shield': LucideIcons.shield,
};
String _slot(String s) => switch (s) { 'BREAKFAST' => t('Breakfast', 'সকালের নাস্তা'), 'MIDMORNING' => t('Mid-morning', 'মধ্য সকাল'), 'LUNCH' => t('Lunch', 'দুপুর'), 'SNACK' => t('Afternoon', 'বিকেল'), _ => t('Dinner', 'রাত') };
String _kcal(num v) => t('${v.round()} kcal', '${n(v.round())} ক্যালরি');

class _Ring extends StatelessWidget {
  const _Ring(this.value, {required this.size, required this.color, required this.child, this.stroke});
  final double value, size;
  final Color color;
  final Widget child;
  final double? stroke;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value.clamp(0.0, 1.0).toDouble()), duration: const Duration(milliseconds: 700), curve: Curves.easeOutCubic,
      builder: (_, v, _) => SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
            SizedBox.square(dimension: size, child: CircularProgressIndicator(value: 1, strokeWidth: stroke ?? size * .1, color: context.ds.track)),
            SizedBox.square(dimension: size, child: CircularProgressIndicator(value: v, strokeWidth: stroke ?? size * .1, color: color, strokeCap: StrokeCap.round)),
            child,
          ])));
}

Widget benefitChip(BuildContext context, Map b, {VoidCallback? onTap}) => GestureDetector(onTap: onTap, child: Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), decoration: BoxDecoration(color: context.ds.successSoft, borderRadius: BorderRadius.circular(999)),
    child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(_benefitIcon[b['icon']] ?? LucideIcons.check, size: 12, color: Ds.success), gap4, Tx(lx(b['label']), (ty) => ty.caption, color: context.ds.text)])));

Widget _foodDot(BuildContext context, String? group, {double size = 48}) {
  final (icon, color) = foodIcon(group);
  return Container(width: size, height: size, decoration: BoxDecoration(color: color.withValues(alpha: .14), borderRadius: BorderRadius.circular(size * .33)), child: Icon(icon, size: size * .46, color: color));
}

/// The dish photo an admin added, or the food group icon when there is none (or it cannot load).
Widget _foodPic(BuildContext context, Map m, {double size = 48}) {
  final key = m['image'] as String?;
  if (key == null || key.isEmpty) return _foodDot(context, m['group'], size: size);
  final dot = _foodDot(context, m['group'], size: size);
  return ClipRRect(borderRadius: BorderRadius.circular(size * .33), child: CachedNetworkImage(imageUrl: mediaUrl(key), width: size, height: size, fit: BoxFit.cover,
      memCacheWidth: (size * 3).round(), fadeInDuration: const Duration(milliseconds: 150), placeholder: (_, _) => dot, errorWidget: (_, _, _) => dot));
}

// ---- Today's plate -----------------------------------------------------------------------------------------------------

class DietChartScreen extends ConsumerStatefulWidget {
  const DietChartScreen({super.key});
  @override
  ConsumerState<DietChartScreen> createState() => _DietChartState();
}

class _DietChartState extends ConsumerState<DietChartScreen> {
  static const path = '/nutrition/chart';
  final ask = TextEditingController();
  bool busy = false;

  Future<void> _ask() async {
    final text = ask.text.trim();
    if (text.isEmpty || busy) return;
    setState(() => busy = true);
    try {
      final r = await ref.api.post('/nutrition/chart/ask', {'text': text}) as Map;
      if (!mounted) return;
      toast(context, lx(r['message']), kind: r['changed'] == true ? ToastKind.success : ToastKind.info);
      if (r['changed'] == true) { ask.clear(); ref.invalidate(getProvider(path)); ref.invalidate(getProvider('/nutrition/week')); }
    } catch (e) {
      if (mounted) toast(context, '$e', kind: ToastKind.error);
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Load('/nutrition/prefs', (p) {
        if (p['saved'] != true) {
          return Screen(back: true, title: t('Diet chart', 'ডায়েট চার্ট'), children: [
            const Companion(mood: 'wave', size: 160),
            Tx(t('Tell me what you like and I will build your chart in seconds.', 'কী খেতে ভালোবাসেন বলুন, কয়েক সেকেন্ডেই আপনার চার্ট সাজিয়ে দেব।'), (ty) => ty.bodyM, align: TextAlign.center, color: context.ds.text2),
            Btn(t('Build my chart', 'আমার চার্ট বানাও'), onTap: () => context.push('/diet/setup').then((_) => ref.invalidate(getProvider('/nutrition/prefs')))),
          ]);
        }
        return Load(path, (c) {
          final ds = context.ds;
          final hide = c['hideNumbers'] == true;
          final meals = c['meals'] as List;
          final tg = c['targets'] as Map?, eaten = c['eaten'] as Map?, planned = c['planned'] as Map?;
          final water = c['water'] as Map;
          final doctor = c['doctorDiet'] as String?;
          return Screen(back: true, title: t('Today’s plate', 'আজকের প্লেট'), actionIcon: LucideIcons.search, onAction: () => context.push('/food/check'), children: [
            // Hero: the companion, the calorie ring and three small rings.
            Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), child: Column(children: [
              Row(children: [
                const Companion(mood: 'happy', size: 64), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Today’s plate is ready!', 'আজকের প্লেট রেডি!'), (ty) => ty.titleM),
                  Tx(lx(c['summary']), (ty) => ty.bodyS, color: ds.text2, max: 5),
                ])),
              ]),
              if (!hide && tg != null) ...[
                gap16,
                Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                  _Ring((eaten!['kcal'] as num) / math.max(1, (tg['kcal'] as num)), size: 108, color: ds.primary, child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Tx(n(eaten['kcal']), (ty) => ty.titleL.copyWith(height: 1.1)),
                    Tx('/ ${n(tg['kcal'])}', (ty) => ty.caption, color: ds.text2),
                    Tx(t('kcal', 'ক্যালরি'), (ty) => ty.caption.copyWith(fontSize: 9), color: ds.text2),
                  ])),
                  for (final (k, label, color) in [('protein', t('Protein', 'প্রোটিন'), const Color(0xFF2F7FD8)), ('carb', t('Carbs', 'কার্ব'), const Color(0xFFE5A100)), ('fat', t('Fat', 'ফ্যাট'), const Color(0xFFD9663B))])
                    Column(children: [
                      _Ring((planned![k] as num) / math.max(1, (tg[k] as num)), size: 54, stroke: 6, color: color, child: Tx(n(planned[k]), (ty) => ty.label)),
                      gap4, Tx(label, (ty) => ty.caption, color: ds.text2),
                      Tx(t('of ${tg[k]} g', '${n(tg[k])} গ্রা.'), (ty) => ty.caption.copyWith(fontSize: 9), color: ds.text2),
                    ]),
                ]),
              ],
            ])),
            if (c['known'] != true && !hide) NoteCard(t('Add your height and weight', 'উচ্চতা ও ওজন যোগ করুন'), t('Then the calorie target is yours, not an average.', 'তাহলে ক্যালরির লক্ষ্য গড় নয়, আপনার নিজের হবে।'), icon: LucideIcons.ruler, onTap: () => context.push('/me/health')),
            if (doctor != null) Box(color: ds.infoSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Icon(LucideIcons.stethoscope, size: 18, color: Ds.info), gap8, Expanded(child: Tx(t('Your doctor’s diet comes first', 'আপনার ডাক্তারের দেওয়া ডায়েট সবার আগে'), (ty) => ty.titleS))]),
              gap8, Tx(doctor, (ty) => ty.bodyM),
              gap8, Tx(t('The chart below is only for ideas that fit it.', 'নিচের চার্ট শুধু এর সাথে মানানসই ধারণার জন্য।'), (ty) => ty.caption, color: ds.text2),
            ])),
            // Day timeline: one card per meal.
            for (final m in meals) _MealCard(m as Map, hide: hide, onChanged: () { ref.invalidate(getProvider(path)); ref.invalidate(getProvider('/nutrition/week')); }),
            // Water as a glass row.
            Box(onTap: () => context.push('/water'), child: Row(children: [
              const Icon(LucideIcons.glassWater, size: 22, color: Color(0xFF2DB59D)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('Water ${water['glasses']}/${water['goal']} glasses', 'পানি ${n(water['glasses'])}/${n(water['goal'])} গ্লাস'), (ty) => ty.label),
                gap4, Bar((water['glasses'] as num) / math.max(1, (water['goal'] as num)), color: const Color(0xFF2DB59D), h: 8),
              ])),
            ])),
            if (c['plate'] != null) _Plate(c['plate'] as Map),
            Sec(t('Eat less or avoid', 'কম খান বা বাদ দিন')),
            for (final a in (c['avoid'] as List)) Box(shadow: false, child: Row(children: [
              Stack(alignment: Alignment.center, children: [_foodDot(context, 'SWEET', size: 40), const Icon(LucideIcons.x, size: 30, color: Ds.danger)]), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(a['avoid']), (ty) => ty.label), Tx(lx(a['why']), (ty) => ty.caption, color: ds.text2)])),
              const Icon(LucideIcons.arrowRight, size: 16), gap8,
              Flexible(child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), decoration: BoxDecoration(color: ds.successSoft, borderRadius: BorderRadius.circular(12)), child: Tx(lx(a['swap']), (ty) => ty.caption, max: 3))),
            ])),
            // Ask for a change in your own words.
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Want something changed?', 'কিছু বদলাতে চান?'), (ty) => ty.titleS),
              gap8,
              Row(children: [
                Expanded(child: Field('', ask, hint: t('e.g. less fish, more egg', 'যেমন: মাছ কম, ডিম বেশি'))), gap8,
                CircleBtn(busy ? LucideIcons.loader : LucideIcons.send, size: 44, filled: true, onTap: _ask),
              ]),
            ])),
            Btn(t('What your body gets this week', 'এই সপ্তাহে শরীর যা পাবে'), icon: LucideIcons.chartBar, onTap: () => context.push('/diet/body')),
            Row(children: [
              Expanded(child: Btn(t('Week plan', 'সপ্তাহের প্ল্যান'), kind: BtnKind.secondary, onTap: () => context.push('/meal-plan'))), gap12,
              Expanded(child: Btn(t('Can I eat this?', 'এটা খাওয়া যাবে?'), kind: BtnKind.soft, onTap: () => context.push('/food/check'))),
            ]),
            Btn(doctor == null ? t('My doctor gave me a diet', 'ডাক্তার আমাকে ডায়েট দিয়েছেন') : t('Change my doctor’s diet', 'ডাক্তারের ডায়েট বদলান'), kind: BtnKind.text, onTap: () => _doctorDiet(context, ref, doctor)),
            Tx(lx(c['note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
          ]);
        });
      });
}

Future<void> _doctorDiet(BuildContext context, WidgetRef ref, String? current) async {
  final ctl = TextEditingController(text: current ?? '');
  await sheet(context, title: t('Your doctor’s diet', 'ডাক্তারের দেওয়া ডায়েট'), (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(t('Write what your doctor or dietitian told you. It will show above the chart and comes first.', 'ডাক্তার বা ডায়েটিশিয়ান যা বলেছেন লিখুন। এটি চার্টের উপরে দেখাবে এবং সবার আগে মানা হবে।'), (ty) => ty.bodyS, color: c.ds.text2),
        gap12, Field('', ctl, lines: 6, hint: t('e.g. 1,400 kcal, no potato, 2 rotis at night', 'যেমন: ১,৪০০ ক্যালরি, আলু বাদ, রাতে ২টি রুটি')),
        gap12, Btn(t('Save', 'সেভ করুন'), onTap: () async {
          final ok = await attempt(c, () => ref.api.put('/nutrition/doctor-diet', {'text': ctl.text}));
          if (ok && c.mounted) { ref.invalidate(getProvider('/nutrition/chart')); Navigator.pop(c); }
        }),
      ]));
}

class _MealCard extends ConsumerWidget {
  const _MealCard(this.m, {required this.hide, required this.onChanged});
  final Map m;
  final bool hide;
  final VoidCallback onChanged;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final done = m['done'] == true;
    return Box(onTap: () => sheet(context, (c) => MealDetail(id: m['id'], slot: m['slot'], onChanged: onChanged)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _foodPic(context, m, size: m['image'] == null ? 48 : 64), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Tx(_slot(m['slot']), (ty) => ty.caption, color: ds.brand), if (m['time'] != null) Tx(' · ${clock(m['time'])}', (ty) => ty.caption, color: ds.text2),
            const Spacer(), if (done) const Icon(LucideIcons.circleCheck, size: 16, color: Ds.success),
          ]),
          Tx(lx(m['name']), (ty) => ty.titleS, max: 2),
          if (m['portion'] != null) Tx(lx(m['portion']) + (hide || m['kcal'] == null ? '' : ' · ${_kcal(m['kcal'])}'), (ty) => ty.caption, color: ds.text2, max: 2),
        ])),
      ]),
      if ((m['benefits'] as List).isNotEmpty) ...[gap8, Wrap(spacing: 6, runSpacing: 6, children: [for (final b in (m['benefits'] as List)) benefitChip(context, b as Map)])],
      if (m['note'] != null) ...[gap8, Row(children: [const Icon(LucideIcons.info, size: 14, color: Ds.warning), gap4, Expanded(child: Tx(t('Keep this portion: ', 'এই পরিমাণেই রাখুন: ') + lx(m['note']), (ty) => ty.caption, color: ds.text2, max: 2))])],
    ]));
  }
}

/// Recipe, ingredients, nutrients, "why for you", the hungry tap and swap.
class MealDetail extends ConsumerWidget {
  const MealDetail({super.key, required this.id, required this.slot, required this.onChanged});
  final String id, slot;
  final VoidCallback onChanged;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/nutrition/chart/meals/$id', bare: true, (m) {
        final ds = context.ds;
        final nu = m['nutrients'] as Map?;
        return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [_foodPic(context, m, size: m['image'] == null ? 56 : 88), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(m['name']), (ty) => ty.titleM, max: 3), if (m['portion'] != null) Tx(lx(m['portion']), (ty) => ty.bodyS, color: ds.text2),
          ]))]),
          gap12,
          if (nu != null) Row(children: [
            for (final (k, label, unit) in [('kcal', t('Energy', 'শক্তি'), ''), ('protein', t('Protein', 'প্রোটিন'), t('g', 'গ্রা.')), ('fibre', t('Fibre', 'ফাইবার'), t('g', 'গ্রা.')), ('iron', t('Iron', 'আয়রন'), t('mg', 'মিগ্রা.'))])
              Expanded(child: Column(children: [Tx('${n((nu[k] as num? ?? 0).round())} $unit', (ty) => ty.label), Tx(label, (ty) => ty.caption, color: ds.text2)])),
          ]),
          gap12,
          Tx(t('Why this suits you', 'কেন আপনার জন্য'), (ty) => ty.label), gap4,
          Tx(lx(m['why']), (ty) => ty.bodyS, color: ds.text2),
          for (final b in (m['benefits'] as List)) Padding(padding: const EdgeInsets.only(top: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(_benefitIcon[b['icon']] ?? LucideIcons.check, size: 18, color: Ds.success), gap8,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(b['label']), (ty) => ty.label),
              Tx(lx(b['why']), (ty) => ty.bodyS, color: ds.text2),
              Tx([for (final e in (b['evidence'] as List)) if ((e['amount'] as num) > 0) '${_nutName('${e['nutrient']}')} ${n(e['amount'])} ${e['unit']}'].join(' · '), (ty) => ty.caption, color: ds.brand),
              Tx(t('Source: ', 'সূত্র: ') + '${b['source']}', (ty) => ty.caption.copyWith(fontSize: 10), color: ds.text2, max: 3),
            ])),
          ])),
          gap12,
          Tx(t('Ingredients', 'উপকরণ'), (ty) => ty.label), gap4,
          Tx([for (final i in (m['ingredients'] as List)) '${lx(i['name'])} ${n(i['grams'])} ${t('g', 'গ্রা.')}'].join(', '), (ty) => ty.bodyS, color: ds.text2),
          gap12,
          Row(children: [
            Expanded(child: Tx(t('Were you still hungry after it?', 'খাওয়ার পরও খিদে ছিল?'), (ty) => ty.bodyS)),
            for (final (v, label) in [(true, t('Yes', 'হ্যাঁ')), (false, t('No', 'না'))]) Padding(padding: const EdgeInsets.only(left: 6), child: Pill(label, selected: m['hungry'] == v, onTap: () async {
              await attempt(context, () => ref.api.post('/nutrition/chart/meals/$id/hungry', {'hungry': v}));
              ref.invalidate(getProvider('/nutrition/chart/meals/$id'));
            })),
          ]),
          gap12,
          Btn(t('Swap for another safe dish', 'আরেকটি নিরাপদ খাবারে বদলান'), kind: BtnKind.secondary, icon: LucideIcons.repeat, onTap: () { Navigator.pop(context); context.push('/meal/pick?id=$id&slot=$slot').then((_) => onChanged()); }),
          gap8, Tx(lx(m['note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}

String _nutName(String k) => switch (k) { 'fibre' => t('fibre', 'ফাইবার'), 'protein' => t('protein', 'প্রোটিন'), 'carb' => t('carbs', 'শর্করা'), 'iron' => t('iron', 'আয়রন'), 'calcium' => t('calcium', 'ক্যালসিয়াম'), 'vitA' => t('vitamin A', 'ভিটামিন এ'), 'vitC' => t('vitamin C', 'ভিটামিন সি'), 'omega3' => t('omega-3', 'ওমেগা-৩'), 'sugar' => t('sugar', 'চিনি'), _ => k };

/// "My plate": the person's lunch as shares of a plate beside the ideal half / quarter / quarter.
class _Plate extends StatelessWidget {
  const _Plate(this.p);
  final Map p;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    const cv = Color(0xFF1F9D63), cp = Color(0xFF2F7FD8), cc = Color(0xFFE5A100);
    Widget legend(Color c, String label, num pct, num ideal) => Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [
          Container(width: 10, height: 10, decoration: BoxDecoration(color: c, shape: BoxShape.circle)), gap8,
          Expanded(child: Tx(label, (ty) => ty.bodyS)), Tx('${n(pct)}%', (ty) => ty.label), Tx(t(' (aim ${ideal}%)', ' (লক্ষ্য ${n(ideal)}%)'), (ty) => ty.caption, color: ds.text2),
        ]));
    final ideal = p['ideal'] as Map;
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('My plate at lunch', 'দুপুরে আমার প্লেট'), (ty) => ty.titleS), gap12,
      Row(children: [
        SizedBox.square(dimension: 104, child: CustomPaint(painter: _PlatePainter([(p['veg'] as num).toDouble(), (p['protein'] as num).toDouble(), (p['carb'] as num).toDouble()], const [cv, cp, cc], ds.track))), gap16,
        Expanded(child: Column(children: [
          legend(cv, t('Vegetables', 'সবজি'), p['veg'], ideal['veg']), legend(cp, t('Fish, dal, egg', 'মাছ, ডাল, ডিম'), p['protein'], ideal['protein']), legend(cc, t('Rice or roti', 'ভাত বা রুটি'), p['carb'], ideal['carb']),
        ])),
      ]),
      if ((p['veg'] as num) < 40) ...[gap8, Tx(t('Tip: add one more serving of vegetables or greens to reach half a plate.', 'পরামর্শ: আরও এক পরিবেশন সবজি বা শাক নিলে অর্ধেক প্লেট পূর্ণ হবে।'), (ty) => ty.caption, color: ds.text2)],
    ]));
  }
}

class _PlatePainter extends CustomPainter {
  _PlatePainter(this.v, this.c, this.rim);
  final List<double> v;
  final List<Color> c;
  final Color rim;
  @override
  void paint(Canvas canvas, Size size) {
    final r = size.width / 2, o = Offset(r, r);
    canvas.drawCircle(o, r, Paint()..color = rim);
    final total = math.max(1.0, v.fold<double>(0, (a, b) => a + b));
    var a = -math.pi / 2;
    for (var i = 0; i < v.length; i++) {
      final sweep = 2 * math.pi * v[i] / total;
      canvas.drawArc(Rect.fromCircle(center: o, radius: r - 8), a, sweep, true, Paint()..color = c[i]);
      canvas.drawArc(Rect.fromCircle(center: o, radius: r - 8), a, sweep, true, Paint()..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 2);
      a += sweep;
    }
  }
  @override
  bool shouldRepaint(covariant _PlatePainter old) => old.v.toString() != v.toString();
}

// ---- What your body gets this week ----------------------------------------------------------------------------------------

class DietBodyScreen extends ConsumerStatefulWidget {
  const DietBodyScreen({super.key});
  @override
  ConsumerState<DietBodyScreen> createState() => _DietBodyState();
}

class _DietBodyState extends ConsumerState<DietBodyScreen> {
  final key = GlobalKey();
  Future<void> _share() async {
    final b = key.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (b == null) return;
    final img = await b.toImage(pixelRatio: 2.5);
    final bytes = (await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
    await SharePlus.instance.share(ShareParams(files: [XFile.fromData(bytes, mimeType: 'image/png', name: 'diet-chart.png')], fileNameOverrides: ['diet-chart.png'], text: t('My diet chart from DayScore', 'DayScore থেকে আমার ডায়েট চার্ট')));
  }

  @override
  Widget build(BuildContext context) => Load('/nutrition/chart/week', (w) {
        final ds = context.ds;
        const colors = [Color(0xFF1F9D63), Color(0xFF2F7FD8), Color(0xFFD93B3B), Color(0xFF7A5AF8), Color(0xFFE5A100), Color(0xFFD9663B)];
        final bars = w['bars'] as List;
        return Screen(back: true, title: t('What your body gets this week', 'এই সপ্তাহে শরীর যা পাবে'), children: [
          RepaintBoundary(key: key, child: Container(color: ds.canvas, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 12, children: [
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Companion(mood: 'happy', size: 44), gap12, Expanded(child: Tx(t('An average day of your chart against your targets', 'আপনার চার্টের গড় এক দিন, লক্ষ্যের তুলনায়'), (ty) => ty.bodyS, color: ds.text2))]),
              for (final (i, b) in bars.indexed) Padding(padding: const EdgeInsets.only(top: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Tx(lx(b['label']), (ty) => ty.label)),
                  Tx(w['hideNumbers'] == true ? '${n(b['pct'])}%' : '${n((b['got'] as num).round())} / ${n(b['target'])} ${b['unit']}', (ty) => ty.caption, color: ds.text2),
                  if ((b['pct'] as num) >= 100) ...[gap4, const Icon(LucideIcons.circleCheck, size: 14, color: Ds.success)],
                ]),
                gap4, Bar((b['pct'] as num) / 100, color: colors[i % colors.length], h: 10),
              ])),
            ])),
            for (final g in (w['goals'] as List)) Box(shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              IconBadge(_benefitIcon[g['icon']] ?? LucideIcons.check), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(g['label']), (ty) => ty.titleS),
                Tx([for (final f in (g['foods'] as List)) lx(f)].join(', '), (ty) => ty.bodyS, color: ds.text2, max: 2),
              ])),
            ])),
            Sec(t('Better swaps', 'ভালো বিকল্প')),
            for (final a in (w['swaps'] as List)) Box(shadow: false, child: Row(children: [
              Expanded(child: Tx(lx(a['avoid']), (ty) => ty.label, max: 2)), const Icon(LucideIcons.arrowRight, size: 16), gap8, Expanded(child: Tx(lx(a['swap']), (ty) => ty.bodyS, color: Ds.success, max: 3)),
            ])),
            Tx(lx(w['note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
          ]))),
          Btn(t('Week chart to print', 'ছাপার জন্য সপ্তাহের চার্ট'), icon: LucideIcons.printer, onTap: () => context.push('/diet/print')),
          Btn(t('Share as a picture', 'ছবি হিসেবে শেয়ার'), kind: BtnKind.secondary, icon: LucideIcons.share2, onTap: _share),
          Btn(t('See the rules for my conditions', 'আমার সমস্যার খাদ্যনিয়ম দেখুন'), kind: BtnKind.secondary, onTap: () => context.push('/diet/rules')),
        ]);
      });
}

/// The week's chart on one sheet (Part F.2 "Share and print"): to stick on the fridge or send to family.
class DietPrintScreen extends ConsumerStatefulWidget {
  const DietPrintScreen({super.key});
  @override
  ConsumerState<DietPrintScreen> createState() => _DietPrintState();
}

class _DietPrintState extends ConsumerState<DietPrintScreen> {
  final key = GlobalKey();
  bool busy = false;

  static String slotName(String s) => switch (s) {
        'BREAKFAST' => t('Breakfast', 'সকালের নাশতা'), 'MIDMORNING' => t('Mid-morning', 'সকালের মাঝে'), 'LUNCH' => t('Lunch', 'দুপুর'), 'SNACK' => t('Snack', 'বিকেলের নাশতা'), _ => t('Dinner', 'রাত'),
      };
  static String dayName(DateTime d) => [t('Monday', 'সোমবার'), t('Tuesday', 'মঙ্গলবার'), t('Wednesday', 'বুধবার'), t('Thursday', 'বৃহস্পতিবার'), t('Friday', 'শুক্রবার'), t('Saturday', 'শনিবার'), t('Sunday', 'রবিবার')][d.weekday - 1];

  Future<void> run(Future<void> Function() f) async {
    setState(() => busy = true);
    try { await f(); } catch (e) { if (mounted) toast(context, t('Could not make the file. Try again.', 'ফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন।')); }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Load('/nutrition/chart/print', (w) {
        final ds = context.ds;
        // Days already gone have no plan to print, so only days with meals are listed.
        final days = (w['days'] as List).where((d) => (d['meals'] as List).isNotEmpty).toList();
        final name = '${w['name'] ?? ''}';
        return Screen(back: true, title: t('Week chart', 'সপ্তাহের চার্ট'), bottom: [
          Row(children: [
            Expanded(child: Btn(t('PDF (A4)', 'PDF (A4)'), icon: LucideIcons.fileText, busy: busy, onTap: () => run(() => sharePdf(key, 'dayscore-diet-chart', text: t('My diet chart from DayScore', 'DayScore থেকে আমার ডায়েট চার্ট'))))),
            gap8,
            Expanded(child: Btn(t('Picture', 'ছবি'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: busy ? null : () => run(() => sharePicture(key, 'dayscore-diet-chart', text: t('My diet chart from DayScore', 'DayScore থেকে আমার ডায়েট চার্ট'))))),
          ]),
        ], children: [
          RepaintBoundary(key: key, child: Container(color: Colors.white, padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(18)), child: Row(children: [
              const Companion(mood: 'happy', size: 56), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(name.isEmpty ? t('My food chart', 'আমার খাবারের চার্ট') : t('$name\'s food chart', '$name-এর খাবারের চার্ট'), (ty) => ty.titleM, color: ds.brand, max: 2),
                Tx('${shortDate(parseDay(w['from'])!)} – ${shortDate(parseDay(w['to'])!)}${w['kcal'] == null ? '' : t(' · about ${w['kcal']} kcal a day', ' · দিনে প্রায় ${n(w['kcal'])} ক্যালরি')}', (ty) => ty.caption, color: Colors.black54),
              ])),
            ])),
            if (days.isEmpty) Padding(padding: const EdgeInsets.only(top: 16), child: Tx(t('This week has no meal plan yet. Open today\'s plate first.', 'এ সপ্তাহের খাবারের পরিকল্পনা এখনো নেই। আগে আজকের প্লেট খুলুন।'), (ty) => ty.bodyS, color: Colors.black54, align: TextAlign.center, max: 3)),
            for (final d in days) ...[
              const SizedBox(height: 14),
              Row(children: [
                Container(width: 6, height: 18, decoration: BoxDecoration(color: ds.brand, borderRadius: BorderRadius.circular(3))), gap8,
                Tx(dayName(parseDay(d['date'])!), (ty) => ty.titleS, color: Colors.black87), gap8,
                Tx(shortDate(parseDay(d['date'])!), (ty) => ty.caption, color: Colors.black45),
              ]),
              const SizedBox(height: 6),
              for (final m in d['meals'] as List) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(width: 92, child: Tx(slotName(m['slot'] as String), (ty) => ty.caption, color: Colors.black54)),
                Expanded(child: Tx('${lx(m['name'])}${m['portion'] == null ? '' : ' · ${lx(m['portion'])}'}', (ty) => ty.bodyS, color: Colors.black87, max: 3)),
              ])),
              const SizedBox(height: 8),
              Container(height: 1, color: const Color(0x14000000)),
            ],
            const SizedBox(height: 10),
            Tx(t('Made for you by DayScore from your health details. It is a guide, not a prescription: follow your doctor.', 'আপনার স্বাস্থ্যের তথ্য থেকে DayScore আপনার জন্য বানিয়েছে। এটি একটি নির্দেশনা, প্রেসক্রিপশন নয়: ডাক্তারের কথা মানুন।'), (ty) => ty.caption, color: Colors.black45, align: TextAlign.center, max: 3),
          ]))),
        ]);
      });
}

/// The written rule set for each of the person's conditions (Part F.1), with sources.
class DietRulesScreen extends ConsumerWidget {
  const DietRulesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/nutrition/rules', (list) {
        final ds = context.ds;
        final rows = list as List;
        Widget part(String title, List items, Color color, IconData icon) => items.isEmpty ? const SizedBox.shrink() : Padding(padding: const EdgeInsets.only(top: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Icon(icon, size: 16, color: color), gap4, Tx(title, (ty) => ty.label, color: color)]),
              for (final x in items) Padding(padding: const EdgeInsets.only(top: 4, left: 22), child: Tx('• ${lx(x)}', (ty) => ty.bodyS)),
            ]));
        return Screen(back: true, title: t('Food rules for you', 'আপনার খাদ্যনিয়ম'), children: [
          if (rows.isEmpty) Empty(t('No condition on your profile', 'আপনার প্রোফাইলে কোনো স্বাস্থ্য সমস্যা নেই'), t('Your chart follows general healthy-plate rules.', 'আপনার চার্ট সাধারণ সুষম প্লেটের নিয়ম মানে।'), icon: LucideIcons.heartPulse),
          for (final r in rows) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(r['title']), (ty) => ty.titleM),
            part(t('Eat more', 'বেশি খান'), r['eatMore'] as List, Ds.success, LucideIcons.circleCheck),
            part(t('Limit', 'কম খান'), r['limit'] as List, Ds.warning, LucideIcons.circleMinus),
            part(t('Avoid', 'বাদ দিন'), r['avoid'] as List, Ds.danger, LucideIcons.circleX),
            part(t('Cooking', 'রান্না'), r['cooking'] as List, ds.brand, LucideIcons.cookingPot),
            part(t('Keep an eye on', 'খেয়াল রাখুন'), r['monitoring'] as List, Ds.info, LucideIcons.clipboardList),
            part(t('Medicine timing', 'ওষুধের সময়'), r['medicine'] as List, Ds.info, LucideIcons.pill),
            part(t('Go to hospital if', 'হাসপাতালে যান যদি'), (r['redFlags'] as List?) ?? const [], Ds.danger, LucideIcons.siren),
            if (r['doctorWhen'] != null) ...[gap8, Tx(t('See a doctor: ', 'ডাক্তার দেখান: ') + lx(r['doctorWhen']), (ty) => ty.bodyS, color: ds.text2)],
            gap8, Tx(t('Sources: ', 'সূত্র: ') + [for (final s in (r['sources'] as List)) '${s['title']}'].join('; '), (ty) => ty.caption.copyWith(fontSize: 10), color: ds.text2, max: 4),
          ])),
        ]);
      });
}

// ---- Can I eat this? -------------------------------------------------------------------------------------------------------

class FoodCheckScreen extends ConsumerStatefulWidget {
  const FoodCheckScreen({super.key});
  @override
  ConsumerState<FoodCheckScreen> createState() => _FoodCheckState();
}

class _FoodCheckState extends ConsumerState<FoodCheckScreen> {
  final q = TextEditingController();
  List? rows;
  bool busy = false;
  int seq = 0;

  Future<void> _search(String text) async {
    final mine = ++seq;
    if (text.trim().length < 2) { setState(() => rows = null); return; }
    setState(() => busy = true);
    try {
      final r = await ref.api.get('/nutrition/check?q=${Uri.encodeQueryComponent(text.trim())}') as List;
      if (mounted && mine == seq) setState(() => rows = r);
    } catch (_) {}
    if (mounted && mine == seq) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Screen(back: true, title: t('Can I eat this?', 'এটা খাওয়া যাবে?'), children: [
      Field('', q, hint: t('Search a food: guava, biryani, tea…', 'খাবার খুঁজুন: পেয়ারা, বিরিয়ানি, চা…'), onChanged: _search),
      if (rows == null) Empty(t('Type a food name', 'খাবারের নাম লিখুন'), t('I will tell you if it suits you, why, and a better swap.', 'আপনার জন্য মানানসই কি না, কেন, আর ভালো বিকল্প কী, জানিয়ে দেব।'), icon: LucideIcons.search),
      if (rows != null && rows!.isEmpty && !busy) Empty(t('Not in my food list yet', 'আমার তালিকায় এখনো নেই'), t('Try another spelling or a simpler name.', 'অন্য বানান বা সহজ নাম দিয়ে দেখুন।'), icon: LucideIcons.searchX),
      for (final f in rows ?? const []) () {
        final v = f['verdict'] as String;
        final (color, soft, label, icon) = switch (v) {
          'AVOID' => (Ds.danger, ds.dangerSoft, t('Avoid', 'বাদ দিন'), LucideIcons.circleX),
          'LIMIT' => (Ds.warning, ds.warningSoft, t('Small portion', 'অল্প পরিমাণে'), LucideIcons.circleMinus),
          _ => (Ds.success, ds.successSoft, f['good'] == true ? t('Good for you', 'আপনার জন্য ভালো') : t('Allowed', 'খাওয়া যাবে'), LucideIcons.circleCheck),
        };
        return Box(shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            _foodDot(context, f['group'], size: 40), gap12,
            Expanded(child: Tx(lx(f['name']), (ty) => ty.titleS, max: 2)),
            Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5), decoration: BoxDecoration(color: soft, borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 14, color: color), gap4, Tx(label, (ty) => ty.caption, color: ds.text)])),
          ]),
          for (final r in (f['reasons'] as List)) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(lx(r), (ty) => ty.bodyS, color: ds.text2)),
          if (f['portion'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Tx(t('Portion: ', 'পরিমাণ: ') + lx(f['portion']), (ty) => ty.bodyS)),
          if ((f['benefits'] as List).isNotEmpty) ...[gap8, Wrap(spacing: 6, runSpacing: 6, children: [for (final b in (f['benefits'] as List)) benefitChip(context, b as Map)])],
          if (f['swap'] != null) ...[gap8, Row(children: [const Icon(LucideIcons.repeat, size: 14, color: Ds.success), gap4, Expanded(child: Tx(t('Better: ', 'এর বদলে: ') + lx(f['swap']), (ty) => ty.bodyS, color: Ds.success, max: 2))])],
        ]));
      }(),
    ]);
  }
}

/// The diet chart as a card inside Companion chat, with "add to my plan".
class DietChatCard extends ConsumerWidget {
  const DietChatCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/nutrition/chart', bare: true, (c) {
        final ds = context.ds;
        final tg = c['targets'] as Map?, pl = c['planned'] as Map?;
        return Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20), border: Border.all(color: ds.border)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Icon(LucideIcons.utensils, size: 18), gap8, Expanded(child: Tx(t('Today’s plate', 'আজকের প্লেট'), (ty) => ty.titleS)),
            if (tg != null && pl != null) Tx('${n(pl['kcal'])} / ${n(tg['kcal'])} ${t('kcal', 'ক্যালরি')}', (ty) => ty.caption, color: ds.text2),
          ]),
          for (final m in (c['meals'] as List)) Padding(padding: const EdgeInsets.only(top: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _foodDot(context, m['group'], size: 34), gap8,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx('${_slot(m['slot'])}: ${lx(m['name'])}', (ty) => ty.label, max: 2),
              if (m['portion'] != null) Tx(lx(m['portion']), (ty) => ty.caption, color: ds.text2, max: 1),
              if ((m['benefits'] as List).isNotEmpty) Tx([for (final b in (m['benefits'] as List)) lx(b['label'])].join(' · '), (ty) => ty.caption, color: Ds.success, max: 1),
            ])),
          ])),
          gap12,
          Btn(t('Add to my plan', 'প্ল্যানে যোগ করো'), onTap: () async {
            final ok = await attempt(context, () async { for (final id in ['breakfast', 'lunch', 'dinner']) { await ref.api.post('/plan/add', {'id': id}); } });
            if (ok && context.mounted) { toast(context, t('Meals are in your daily plan.', 'খাবারগুলো আপনার দিনের প্ল্যানে যোগ হয়েছে।'), kind: ToastKind.success); context.push('/diet/chart'); }
          }),
        ]));
      });
}
