import 'dart:async';

import 'package:url_launcher/url_launcher.dart';

import '../ui/kit.dart';

String today() => ymd(DateTime.now());
String slotName(String? s) => switch (s) { 'BREAKFAST' => t('Breakfast', 'সকালের নাশতা'), 'LUNCH' => t('Lunch', 'দুপুরের খাবার'), 'DINNER' => t('Dinner', 'রাতের খাবার'), _ => t('Snack', 'হালকা খাবার') };
const slots = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
String hoursText(num h) => t('${h.floor()}h ${((h - h.floor()) * 60).round()}m', '${n(h.floor())} ঘণ্টা ${n(((h - h.floor()) * 60).round())} মিনিট');

// ---- Food and water ------------------------------------------------------------------------------------------------

class FoodScreen extends ConsumerWidget {
  const FoodScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/water', (w) => Load('/r/meals?from=${today()}&to=${today()}', (rows) {
        final ds = context.ds;
        final meals = rows as List;
        final g = w['glasses'] as int, goal = w['goal'] as int;
        Future<void> setWater(int v) async { await attempt(context, () => ref.api.put('/water', {'glasses': v})); ref.reload(['/water', '/home']); }
        return Screen(back: true, title: t('Food', 'খাবার'), children: [
          Tx(t('Today’s meals and water.', 'আজকের খাবার ও পানি।'), (ty) => ty.bodyM, color: ds.text2),
          const Img('riceveg', h: 130),
          Box(color: ds.infoSoft, onTap: () => context.push('/water'), child: Column(children: [
            Row(children: [Expanded(child: Tx(t('Water · $g of $goal glasses', 'পানি · ${n(goal)} গ্লাসের ${n(g)}টি'), (ty) => ty.titleS.copyWith(fontSize: 16))),
              InkWell(onTap: () => setWater(g + 1), child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('+ Add', '+ যোগ'), (ty) => ty.label, color: Ds.info)))]),
            gap12,
            Row(children: [for (var i = 0; i < goal; i++) Expanded(child: GestureDetector(onTap: () => setWater(i + 1 == g ? i : i + 1), child: Container(height: 24, margin: EdgeInsets.only(right: i == goal - 1 ? 0 : 6),
                decoration: BoxDecoration(color: i < g ? Ds.info : ds.surface, borderRadius: BorderRadius.circular(6)))))]),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, s) in slots.take(3).indexed) () {
              final m = meals.where((x) => x['slot'] == s && x['planned'] != true).firstOrNull ?? meals.where((x) => x['slot'] == s).firstOrNull;
              final eaten = m != null && m['planned'] != true;
              return RowTile(slotName(s), icon: eaten ? LucideIcons.check : LucideIcons.utensils, toneIndex: eaten ? 1 : i == 2 ? 2 : 0, sub: m == null ? t('Tap to add', 'যোগ করতে চাপুন') : '${m['title']}${m['planned'] == true ? ' · ${t('planned', 'পরিকল্পিত')}' : ''}',
                  trailText: m?['kcal'] != null ? t('${m['kcal']} kcal', '${n(m['kcal'])} ক্যালরি') : null, trailColor: ds.text2, chev: m == null, onTap: () => context.push('/food/add?slot=$s'));
            }(),
          ])),
          Btn(t('Weekly meal plan', 'সাপ্তাহিক খাবারের পরিকল্পনা'), kind: BtnKind.soft, onTap: () => context.push('/meal-plan')),
          Btn(t('Make a shopping list', 'বাজারের তালিকা বানান'), kind: BtnKind.secondary, onTap: () => context.push('/finance/shopping')),
        ]);
      }));
}

class AddMealScreen extends ConsumerStatefulWidget {
  const AddMealScreen({super.key, this.slot, this.date});
  final String? slot, date;
  @override
  ConsumerState<AddMealScreen> createState() => _AddMealState();
}

class _AddMealState extends ConsumerState<AddMealScreen> {
  late String slot = widget.slot ?? 'LUNCH';
  final what = TextEditingController();
  final picked = <int>{};
  int portion = 1;
  bool busy = false;
  static const _quick = [('Rice', 'ভাত', 200), ('Dal', 'ডাল', 120), ('Egg', 'ডিম', 80), ('Ruti', 'রুটি', 110), ('Fish', 'মাছ', 150), ('Vegetables', 'সবজি', 70), ('Chicken', 'মুরগি', 190), ('Fruit', 'ফল', 60)];
  int get kcal => (picked.fold<int>(0, (s, i) => s + _quick[i].$3) * [0.7, 1.0, 1.4][portion]).round();

  @override
  Widget build(BuildContext context) {
    final planned = widget.date != null && widget.date!.compareTo(today()) > 0;
    return Screen(back: true, title: planned ? t('Plan a meal', 'খাবার পরিকল্পনা') : t('Add meal', 'খাবার যোগ করুন'), bottom: [
      Btn(t('Save meal', 'খাবার সেভ করুন'), busy: busy, onTap: () async {
        if (what.text.trim().isEmpty) return toast(context, t('Write what you ate.', 'কী খেয়েছেন লিখুন।'));
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.post('/r/meals', {'date': widget.date ?? today(), 'slot': slot, 'title': what.text.trim(), 'planned': planned, 'kcal': kcal == 0 ? null : kcal}));
        if (!context.mounted) return;
        setState(() => busy = false);
        if (ok) { ref.reload(['/r/meals?from=${today()}&to=${today()}']); context.pop(); }
      }),
    ], children: [
      Chips([for (final s in slots) slotName(s)], isOn: (i) => slots[i] == slot, onTap: (i) => setState(() => slot = slots[i])),
      const Img('ricefish', h: 140),
      Field(t('What did you eat?', 'কী খেয়েছেন?'), what, hint: t('Rice, fish curry, dal, salad', 'ভাত, মাছের তরকারি, ডাল, সালাদ')),
      Stats([(kcal == 0 ? '–' : n(kcal), t('kcal (rough)', 'ক্যালরি (আনুমানিক)')), ([t('Small', 'কম'), t('Medium', 'মাঝারি'), t('Large', 'বেশি')][portion], t('Portion', 'পরিমাণ'))]),
      Chips([t('Small', 'কম'), t('Medium', 'মাঝারি'), t('Large', 'বেশি')], isOn: (i) => i == portion, onTap: (i) => setState(() => portion = i)),
      Sec(t('Quick add', 'দ্রুত যোগ')),
      Chips([for (final q in _quick) t(q.$1, q.$2)], isOn: picked.contains, onTap: (i) => setState(() {
        picked.contains(i) ? picked.remove(i) : picked.add(i);
        what.text = [for (final j in picked) t(_quick[j].$1, _quick[j].$2)].join(', ');
      })),
    ]);
  }
}

// ---- Mind ----------------------------------------------------------------------------------------------------------

const _moodIcons = [LucideIcons.frown, LucideIcons.meh, LucideIcons.annoyed, LucideIcons.smile, LucideIcons.laugh];
List<String> moodNames() => [t('Low', 'খারাপ'), t('Meh', 'ভালো না'), t('Okay', 'মোটামুটি'), t('Good', 'ভালো'), t('Great', 'দারুণ')];

Future<void> showBreathing(BuildContext context) => sheet(context, (c) => const _Breathing());

class _Breathing extends StatefulWidget {
  const _Breathing();
  @override
  State<_Breathing> createState() => _BreathingState();
}

class _BreathingState extends State<_Breathing> with SingleTickerProviderStateMixin {
  late final ctl = AnimationController(vsync: this, duration: const Duration(seconds: 4))..repeat(reverse: true);
  @override
  void dispose() { ctl.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Tx(t('2-minute breathing', '২ মিনিটের শ্বাস-প্রশ্বাস'), (ty) => ty.titleM), gap24,
      SizedBox(height: 220, child: AnimatedBuilder(animation: ctl, builder: (_, _) {
        final v = Curves.easeInOut.transform(ctl.value);
        return Stack(alignment: Alignment.center, children: [
          Container(width: 120 + 90 * v, height: 120 + 90 * v, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle)),
          Container(width: 90 + 50 * v, height: 90 + 50 * v, decoration: BoxDecoration(color: ds.accent.withValues(alpha: .6), shape: BoxShape.circle)),
          Tx(ctl.status == AnimationStatus.forward ? t('Breathe in', 'শ্বাস নিন') : t('Breathe out', 'শ্বাস ছাড়ুন'), (ty) => ty.titleS, color: ds.dark ? ds.canvas : Colors.white),
        ]);
      })), gap24,
      Tx(t('Follow the circle. In as it grows, out as it shrinks.', 'বৃত্তটি অনুসরণ করুন। বড় হলে শ্বাস নিন, ছোট হলে ছাড়ুন।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center), gap16,
      Btn(t('I feel better', 'ভালো লাগছে'), onTap: () => Navigator.pop(context)),
    ]);
  }
}

class MindScreen extends ConsumerWidget {
  const MindScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/mind', (m) {
        final ds = context.ds;
        final mood = (m['today']?['mood'] as int?) ?? 0;
        final names = moodNames();
        final tones = [ds.infoSoft, ds.primarySoft, ds.warningSoft, ds.successSoft, ds.primarySoft];
        final reply = switch (mood) {
          0 => null,
          1 || 2 => (t('That sounds heavy.', 'কঠিন লাগছে মনে হচ্ছে।'), t('Hard days happen to everyone. Two slow minutes of breathing can help a little.', 'কঠিন দিন সবারই আসে। দুই মিনিট ধীরে শ্বাস নিলে একটু হালকা লাগতে পারে।')),
          3 => (t('An okay day is still a day.', 'মোটামুটি দিনও একটি দিন।'), t('What is one small thing that would make it a little better?', 'কোন ছোট জিনিসটি দিনটিকে একটু ভালো করতে পারে?')),
          _ => (t('Glad to hear it.', 'শুনে ভালো লাগল।'), t('Good days are worth noticing. What helped today? One line is enough.', 'ভালো দিনগুলো মনে রাখার মতো। আজ কী সাহায্য করল? এক লাইনই যথেষ্ট।')),
        };
        return Screen(back: true, title: t('Mind', 'মন'), action: t('History', 'ইতিহাস'), onAction: () => context.push('/mind/history'), children: [
          Tx(t('How are you feeling right now?', 'এখন কেমন লাগছে?'), (ty) => ty.bodyL, color: ds.text2),
          Box(child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            for (var i = 0; i < 5; i++) InkWell(borderRadius: BorderRadius.circular(16), onTap: () async {
              await attempt(context, () => ref.api.post('/r/moods', {'date': today(), 'mood': i + 1}));
              ref.reload(['/mind', '/home', '/r/moods']);
            }, child: Padding(padding: const EdgeInsets.all(2), child: Column(children: [
              Container(width: 48, height: 48, alignment: Alignment.center, decoration: BoxDecoration(color: tones[i], shape: BoxShape.circle, border: mood == i + 1 ? Border.all(color: ds.accent, width: 2.5) : null),
                  child: Icon(_moodIcons[i], size: 24, color: tone(context, [3, 0, 2, 1, 0][i]).$2)),
              gap4, Tx(names[i], (ty) => ty.caption, color: mood == i + 1 ? ds.brand : ds.text2),
            ]))),
          ])),
          if (reply != null) NoteCard(reply.$1, reply.$2),
          if (m['showSupport'] == true) NoteCard(t('It sounds like things have been heavy', 'মনে হচ্ছে কয়েকদিন ধরে কঠিন যাচ্ছে'), t('A few hard days in a row can happen to anyone. Talking to someone can help.', 'পরপর কয়েকটি কঠিন দিন যে কারও আসতে পারে। কারও সাথে কথা বললে উপকার হয়।'), foot: t('See who you can talk to', 'কার সাথে কথা বলা যায় দেখুন'), color: ds.infoSoft, onTap: () => context.push('/mind/support')),
          Sec(t('Take a moment', 'একটু সময় নিন')),
          for (final (i, x) in [
            (LucideIcons.cloudRain, t('Having a hard day?', 'দিনটা কঠিন যাচ্ছে?'), t('Make today lighter', 'আজকের দিনটা হালকা করুন'), () => context.push('/bad-day')),
            (LucideIcons.wind, t('2-minute breathing', '২ মিনিটের শ্বাস-প্রশ্বাস'), t('Slow down with a guided breath', 'নির্দেশিত শ্বাসে ধীর হোন'), () => showBreathing(context)),
            (LucideIcons.bookOpen, t('Write one line', 'এক লাইন লিখুন'), t('A short note about today', 'আজকের দিন নিয়ে ছোট একটি নোট'), () => context.push('/note')),
            (LucideIcons.sparkles, t('Talk to your companion', 'সঙ্গীর সাথে কথা বলুন'), t('Ask anything, any time', 'যেকোনো সময় যেকোনো কিছু জিজ্ঞেস করুন'), () => context.go('/companion')),
            (LucideIcons.heartHandshake, t('You are not alone', 'আপনি একা নন'), t('People and helplines you can reach', 'যাদের সাথে যোগাযোগ করতে পারেন'), () => context.push('/mind/support')),
          ].indexed) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(x.$2, icon: x.$1, toneIndex: [1, 3, 2, 0, 1][i], sub: x.$3, chev: true, onTap: x.$4)),
        ]);
      });
}

class MoodHistoryScreen extends ConsumerWidget {
  const MoodHistoryScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/mind', (m) {
        final hist = m['history'] as List;
        final names = moodNames();
        final last7 = hist.length > 7 ? hist.sublist(hist.length - 7) : hist;
        final counts = <int, int>{};
        for (final h in hist) { counts[h['mood']] = (counts[h['mood']] ?? 0) + 1; }
        final common = counts.isEmpty ? null : (counts.entries.toList()..sort((a, b) => b.value.compareTo(a.value))).first.key;
        final notes = hist.where((h) => (h['note'] ?? '').toString().isNotEmpty).toList();
        return Screen(back: true, title: t('Your mood', 'আপনার মেজাজ'), children: [
          const Img('art-calm', h: 140),
          if (hist.isEmpty) Empty(t('No check-ins yet', 'এখনো কিছু জানাননি'), t('Tell us how you feel once a day.', 'দিনে একবার জানান কেমন লাগছে।'), icon: LucideIcons.heart)
          else ...[
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Last check-ins', 'সাম্প্রতিক'), (ty) => ty.titleS), gap16,
              Bars([for (final h in last7) (h['mood'] as int) / 5], [for (final h in last7) dayShort(parseDay(h['date'])!)]),
            ])),
            Stats([(common == null ? '–' : names[common - 1], t('Most common', 'সবচেয়ে বেশি')), (n(hist.length), t('Check-ins', 'বার জানিয়েছেন')), (n(notes.length), t('Journal notes', 'নোট'))]),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final h in hist.reversed.take(10)) RowTile(longDate(parseDay(h['date'])!), lead: IconBadge(_moodIcons[(h['mood'] as int) - 1]), sub: (h['note'] ?? '').toString().isEmpty ? names[(h['mood'] as int) - 1] : h['note']),
            ])),
          ],
        ]);
      });
}

class SupportScreen extends ConsumerWidget {
  const SupportScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final help = (ref.watch(configProvider).value?['help'] as List?) ?? const [];
    return Screen(back: true, title: t('You are not alone', 'আপনি একা নন'), children: [
      NoteCard(t('It sounds like things have been heavy', 'মনে হচ্ছে সময়টা কঠিন যাচ্ছে'), t('A few hard days in a row can happen to anyone. Talking to someone can help.', 'পরপর কয়েকটি কঠিন দিন যে কারও আসতে পারে। কারও সাথে কথা বললে উপকার হয়।')),
      Sec(t('Talk to someone', 'কারও সাথে কথা বলুন')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (i, h) in help.indexed) () {
          final phone = (h['phone'] ?? '').toString();
          return RowTile(lx(h['title']), icon: i == 0 ? LucideIcons.heart : i == 1 ? LucideIcons.bell : LucideIcons.user, toneIndex: i, sub: lx(h['detail']), trailText: phone.isEmpty ? null : t('Call $phone', 'কল $phone'), chev: phone.isEmpty,
              onTap: phone.isEmpty ? null : () => launchUrl(Uri.parse('tel:$phone')));
        }(),
      ])),
      Sec(t('Something gentle now', 'এখন হালকা কিছু')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('2 minute breathing', '২ মিনিট শ্বাস-প্রশ্বাস'), icon: LucideIcons.wind, chev: true, onTap: () => showBreathing(context)),
        RowTile(t('Write it out', 'লিখে ফেলুন'), icon: LucideIcons.bookOpen, toneIndex: 2, sub: t('A private note only you can see', 'একটি ব্যক্তিগত নোট, শুধু আপনি দেখবেন'), chev: true, onTap: () => context.push('/note')),
      ])),
      Tx(t('DayScore is not a medical service. If you are in danger, please call emergency services.', 'DayScore কোনো চিকিৎসা সেবা নয়। বিপদে পড়লে অনুগ্রহ করে জরুরি সেবায় কল করুন।'), (ty) => ty.caption, color: ds.text2),
    ]);
  }
}
