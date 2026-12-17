import '../ui/kit.dart';
import 'auth.dart' show BrandPage, whiteBtn;
import 'faith_home.dart' show FaithWords;
import 'lifeq.dart';

const _goals = [
  ('Sleep better', 'ভালো ঘুম'), ('Pray on time', 'নিয়মিত নামাজ'), ('Lose weight', 'ওজন কমানো'), ('Save money', 'টাকা জমানো'),
  ('Read more', 'পড়ার অভ্যাস'), ('Feel calmer', 'মন ভালো রাখা'), ('Drink more water', 'বেশি পানি'), ('Family time', 'পরিবারকে সময়'),
  ('Less phone time', 'ফোন কম'), ('Eat healthier', 'স্বাস্থ্যকর খাবার'), ('Learn a skill', 'নতুন দক্ষতা'), ('Quit a habit', 'একটি অভ্যাস ছাড়া'),
];
const dayCodes = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];
List<String> dayLabels() => [t('Sat', 'শনি'), t('Sun', 'রবি'), t('Mon', 'সোম'), t('Tue', 'মঙ্গল'), t('Wed', 'বুধ'), t('Thu', 'বৃহঃ'), t('Fri', 'শুক্র')];

/// Figma 05-10, 19, 20: language, about you, faith, work, goals, day times, reminders, ready.
/// The faith pick previews its colour theme at once (Figma F0).
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});
  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingState();
}

class _OnboardingState extends ConsumerState<OnboardingScreen> {
  int step = 0;
  bool busy = false;
  late final name = TextEditingController(text: _initialName());
  String? religion, profession;
  bool female = false;
  int mood = -1;
  final times = {'wakeTime': '05:00', 'workStart': '09:00', 'workEnd': '18:00', 'sleepTime': '22:30', 'checkinTime': '21:00'};
  final workDays = {'SU', 'MO', 'TU', 'WE', 'TH'};
  final goals = <int>{};
  List<Map>? ready;
  bool reminders = true;
  /// Figma F1A-F4A: the "companion is ready" page shown once after a faith is picked.
  bool faithWelcome = false;

  static const total = 6; // steps with the progress bar (0-5)

  String _initialName() {
    final n = '${ref.read(authProvider).user?['name'] ?? ''}';
    return n.startsWith('+') ? '' : n; // phone sign-up puts the number in the name
  }

  void _preview() => _look.preview(Look(religion == null ? Faith.general : faithOf(religion), female: female));

  late final LookCtl _look = ref.read(lookPreviewProvider.notifier);

  @override
  void dispose() {
    // The real look takes over once the profile is saved.
    final l = _look;
    Future.microtask(() => l.preview(null));
    super.dispose();
  }

  void next() => setState(() => step++);

  Future<void> save() async {
    setState(() => busy = true);
    final ok = await attempt(context, () async {
      await ref.read(authProvider.notifier).saveOnboarding({
        'name': name.text.trim().isEmpty ? null : name.text.trim(), 'locale': Lang.code,
        'religionCode': religion, 'professionCode': profession, for (final k in ['wakeTime', 'workStart', 'workEnd', 'sleepTime']) k: times[k],
        'goals': [for (final i in goals) _goals[i].$1],
      }..removeWhere((k, v) => v == null && k != 'religionCode' && k != 'professionCode'),
          {'workDays': workDays.toList(), 'gender': female ? 'FEMALE' : 'MALE', 'checkinTime': times['checkinTime']});
      if (mood >= 0) { try { await ref.api.post('/r/moods', {'date': ymd(DateTime.now()), 'mood': const [5, 4, 2, 1][mood]}); } catch (_) {} }
    });
    if (!mounted) return;
    setState(() { busy = false; if (ok) step = 10; });
  }

  Future<void> finish() async {
    setState(() => busy = true);
    await ref.read(authProvider.notifier).completeOnboarding({'reminders': reminders, 'quietFrom': times['sleepTime'], 'quietTo': times['wakeTime'], 'workDays': workDays.toList(), 'gender': female ? 'FEMALE' : 'MALE'});
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final cfg = ref.watch(configProvider).value ?? const {};
    if (step == 7) return _ready(context);
    // Part B.2 screens 7-21: life questions from admin, then the life analysis and the routine to approve.
    if (step == 10) return LifeQuestions(onBack: () => setState(() => step = 5), onDone: () => setState(() => step = 11));
    if (step == 11) return LifeAnalysisScreen(onBack: () => setState(() => step = 10), onApproved: (plan) => setState(() { ready = plan; step = 6; }));
    if (faithWelcome) return _faithWelcome(context);

    // Figma progress: small dots, the current step a longer pill.
    final dots = Row(mainAxisAlignment: MainAxisAlignment.center, children: [
      for (var i = 0; i < total; i++) AnimatedContainer(duration: const Duration(milliseconds: 200), width: i == step ? 22 : 6, height: 6, margin: const EdgeInsets.symmetric(horizontal: 2.5),
          decoration: BoxDecoration(color: i <= step ? ds.primary : ds.track, borderRadius: BorderRadius.circular(3))),
    ]);
    final top = step >= 6 ? null : SizedBox(height: 40, child: Row(children: [
      if (step > 0) CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.surface, onTap: () => setState(() => step--)) else const SizedBox(width: 40),
      Expanded(child: dots),
      const SizedBox(width: 40),
    ]));
    Widget head(String mood, String a, String b, {bool companion = true}) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (companion) Center(child: Companion(mood: mood, size: 120)),
          if (companion) gap8,
          Tx(a, (ty) => ty.h2.copyWith(fontSize: 28)), gap4,
          Tx(b, (ty) => ty.bodyS, color: ds.text2),
        ]);

    late final List<Widget> body;
    late final List<Widget> bottom;
    switch (step) {
      case 0:
        final code = ref.watch(settingsProvider).locale;
        body = [
          head('wave', t('Which language shall we talk in?', 'কোন ভাষায় কথা বলব?'), t('You can change it any time in settings.', 'পরে সেটিংস থেকে যেকোনো সময় বদলানো যাবে।')),
          SelectCard('বাংলা', desc: 'সব লেখা, বার্তা ও সংখ্যা বাংলায়', icon: LucideIcons.languages, selected: code == 'bn', onTap: () => ref.read(settingsProvider.notifier).setLocale('bn')),
          SelectCard('English', desc: 'All text and messages in English', icon: LucideIcons.languages, selected: code == 'en', onTap: () => ref.read(settingsProvider.notifier).setLocale('en')),
        ];
        bottom = [Btn(t('Next', 'পরের ধাপ'), onTap: next)];
      case 1:
        const moods = ['joy', 'calm', 'worried', 'sad'];
        final names = [t('Joyful', 'আনন্দ'), t('Calm', 'শান্ত'), t('Worried', 'চিন্তিত'), t('Low', 'মন খারাপ')];
        body = [
          head('wave', t('Tell us about you', 'আপনার সম্পর্কে বলুন'), t('It helps us shape the day the way you like it.', 'আপনার দিনটা আপনার মতো করে সাজাতে সাহায্য করবে।')),
          Field('', name, hint: t('Your name', 'আপনার নাম'), onChanged: (_) => setState(() {})),
          Row(children: [
            Expanded(child: ChoiceTile(t('Man', 'পুরুষ'), selected: !female, onTap: () => setState(() { female = false; _preview(); }))), gap12,
            Expanded(child: ChoiceTile(t('Woman', 'নারী'), selected: female, onTap: () => setState(() { female = true; _preview(); }))),
          ]),
          Sec(t('How do you feel today?', 'আজ মন কেমন?'), sub: t('Tap one; we look at it every day to start gently', 'একটিতে ট্যাপ করুন, প্রতিদিন মুড দেখেই শুরু করব')),
          LayoutBuilder(builder: (c, box) {
            final w = ((box.maxWidth - 30) / 4).clamp(64.0, 96.0);
            return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
              for (var i = 0; i < 4; i++) MoodPill(names[i], moods[i], width: w, height: w * 1.55, selected: mood == i, onTap: () => setState(() => mood = i)),
            ]);
          }),
        ];
        bottom = [Btn(t('Next', 'পরের ধাপ'), onTap: name.text.trim().isEmpty ? null : next)];
      case 2:
        // Figma F0: four picture cards, each in its faith's colours with the companion in that faith's dress.
        final codes = {for (final r in (cfg['religions'] as List?) ?? const []) r['code']: r};
        Widget card(String code, Faith f, String sub) {
          final on = religion == code;
          return GestureDetector(onTap: () => setState(() { religion = code; _preview(); }), child: AnimatedContainer(
            duration: const Duration(milliseconds: 160), height: 196,
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), border: Border.all(color: on ? FaithPalette.of(f).accent : Colors.transparent, width: 3)),
            child: FaithBg(f, radius: 20, alignment: Alignment.bottomCenter, child: Stack(children: [
              Positioned.fill(top: 8, bottom: 40, child: Companion(mood: 'wave', size: 140, look: Look(f, female: female))),
              Positioned(left: 12, right: 12, bottom: 10, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Icon(faithSymbol(f), size: 16, color: FaithPalette.of(f).accent), gap4, Expanded(child: Tx(lx(codes[code]?['name'] ?? code), (ty) => ty.titleS, color: Colors.white, max: 1))]),
                Tx(sub, (ty) => ty.caption, color: Colors.white70, max: 1),
              ])),
              if (on) Positioned(top: 10, right: 10, child: Container(width: 26, height: 26, decoration: BoxDecoration(color: FaithPalette.of(f).accent, shape: BoxShape.circle), child: const Icon(LucideIcons.check, size: 16, color: Colors.white))),
            ])),
          ));
        }
        final others = [for (final r in (cfg['religions'] as List?) ?? const []) if (!['ISLAM', 'HINDUISM', 'BUDDHISM', 'CHRISTIANITY', 'OTHER'].contains(r['code'])) r];
        body = [
          Tx(t('Choose your faith', 'আপনার বিশ্বাস বেছে নিন'), (ty) => ty.display),
          Tx(t('Your companion’s dress, colours, routine and daily words all follow your faith.', 'সঙ্গীর পোশাক, রঙ, রুটিন আর প্রতিদিনের বাণী — সব আপনার বিশ্বাস অনুযায়ী সাজবে।'), (ty) => ty.bodyS, color: ds.text2),
          Row(children: [
            Expanded(child: card('ISLAM', Faith.islam, t('Prayer · Quran · fasting', 'নামাজ · কুরআন · রোজা'))), gap12,
            Expanded(child: card('HINDUISM', Faith.sanatan, t('Puja · Gita · aarti', 'পূজা · গীতা · আরতি'))),
          ]),
          Row(children: [
            Expanded(child: card('BUDDHISM', Faith.buddhist, t('Chanting · meditation · sila', 'বন্দনা · ধ্যান · শীল'))), gap12,
            Expanded(child: card('CHRISTIANITY', Faith.christian, t('Prayer · Bible · grace', 'প্রার্থনা · বাইবেল · গ্রেস'))),
          ]),
          Box(child: Column(children: [
            for (final r in others) InkWell(onTap: () => setState(() { religion = r['code']; _preview(); }), child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
              IconBadge(r['code'] == 'NONE' ? LucideIcons.eyeOff : LucideIcons.sparkles, size: 36), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(r['name']), (ty) => ty.titleS),
                Tx(t('Simple look · general routine', 'সাধারণ লুক · সার্বজনীন রুটিন'), (ty) => ty.caption, color: ds.text2),
              ])),
              RadioDot(religion == r['code']),
            ]))),
          ])),
        ];
        bottom = [Btn(religion == null ? t('Next', 'পরের ধাপ') : t('Continue with ${lx(codes[religion]?['name'] ?? '')}', '${lx(codes[religion]?['name'] ?? '')} দিয়ে এগিয়ে যান'), icon: null, onTap: religion == null ? null : () => faithOf(religion) == Faith.general ? next() : setState(() => faithWelcome = true)),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(LucideIcons.lock, size: 12, color: ds.text2), gap4, Tx(t('Used only to shape your routine', 'এই তথ্য শুধু আপনার রুটিন সাজাতে কাজে লাগে'), (ty) => ty.caption, color: ds.text2)])];
      case 3:
        final list = (cfg['professions'] as List?) ?? const [];
        String desc(String? c) => switch (c) {
          'OFFICE' => t('Routine, focus blocks, an evening walk', 'রুটিন, ফোকাস ব্লক, ৫ সেকেন্ড খরচ লেখা'),
          'STUDENT' => t('Study timer, study goals, exam plan', 'পড়ার টাইমার, পড়ার সীমা, স্কিল প্ল্যান'),
          'HOMEMAKER' => t('Family routine, meal plan, bazar list', 'পরিবার রুটিন, মিল-প্ল্যান, বাজারের লিস্ট'),
          'BUSINESS' => t('Separate wallets, budget, follow-ups', 'আলাদা ওয়ালেট, বাজেট, ফিটনেস'),
          'TEACHER' => t('Class times, lesson prep, rest', 'ক্লাসের সময়, পাঠ প্রস্তুতি, বিশ্রাম'),
          'FREELANCER' => t('Deep work, client follow-ups, breaks', 'গভীর কাজ, ক্লায়েন্ট, বিরতি'),
          'FARMER' => t('Early start, weather, market days', 'ভোরে শুরু, আবহাওয়া, হাটবার'),
          _ => t('We will shape it as we go', 'চলতে চলতে সাজিয়ে নেব'),
        };
        body = [
          head('joy', t('What do you do?', 'আপনি কী করেন?'), t('Focus blocks, study time and reminders follow your work.', 'পেশা অনুযায়ী ফোকাস ব্লক, পড়ার সময় আর রিমাইন্ডার সাজানো হবে।')),
          for (final p in list) SelectCard(lx(p['name']), desc: desc(p['code']), icon: ic(p['icon']), selected: profession == p['code'], onTap: () => setState(() => profession = p['code'])),
        ];
        bottom = [Btn(t('Next', 'পরের ধাপ'), onTap: profession == null ? null : next)];
      case 4:
        body = [
          head('', t('What shall we work on now?', 'এখন কী নিয়ে কাজ করবেন?'), t('Pick one or more', 'এক বা একাধিক বেছে নিন'), companion: false),
          Wrap(alignment: WrapAlignment.center, spacing: 10, runSpacing: 10, children: [
            for (final (i, g) in _goals.indexed) GoalBubble(t(g.$1, g.$2), size: [120.0, 100.0, 86.0][i % 3], selected: goals.contains(i), onTap: () => setState(() => goals.contains(i) ? goals.remove(i) : goals.add(i))),
          ]),
        ];
        bottom = [Center(child: Tx(t('${goals.length} selected', '${n(goals.length)}টি বেছে নিয়েছেন'), (ty) => ty.caption, color: ds.text2)), Btn(t('Next', 'পরের ধাপ'), onTap: goals.isEmpty ? null : next)];
      case 5:
        Widget row(IconData icon, String label, String key) => RowTile(label, icon: icon, trail: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(999)), child: Tx(clock(times[key]), (ty) => ty.label)), onTap: () async {
              final v = await pickTime(context, times[key]);
              if (v != null) setState(() => times[key] = v);
            });
        body = [
          head('calm', t('When does your day start?', 'আপনার দিন কখন শুরু হয়?'), t('Morning greetings and the night check-in come at these times.', 'এই সময় ধরে সকালের শুভেচ্ছা আর রাতের দিন-গোছানো আসবে।')),
          Group([
            row(LucideIcons.sun, t('Wake up', 'ঘুম থেকে ওঠা'), 'wakeTime'),
            row(LucideIcons.moon, t('Go to sleep', 'ঘুমাতে যাওয়া'), 'sleepTime'),
            row(LucideIcons.bell, t('Night check-in', 'রাতের দিন-গোছানো'), 'checkinTime'),
          ]),
        ];
        bottom = [Btn(t('Next', 'পরের ধাপ'), busy: busy, onTap: save)];
      default: // 6: reminders (Figma 19)
        body = [
          const Center(child: Companion(mood: 'wave', size: 150)),
          Tx(t('Reminders at the right time', 'সময়মতো মনে করিয়ে দেব'), (ty) => ty.h2.copyWith(fontSize: 28), align: TextAlign.center),
          Tx(t('No nagging, just a nudge. You decide when they come.', 'ধমক নয়, শুধু মনে করানো। কখন কী আসবে তা আপনিই ঠিক করবেন।'), (ty) => ty.bodyS, color: ds.text2, align: TextAlign.center),
          Box(shadow: true, child: Row(children: [
            Container(width: 40, height: 40, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primary, borderRadius: BorderRadius.circular(12)), child: const Icon(LucideIcons.sparkles, color: Colors.white, size: 20)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('DayScore · now', 'DayScore · এখন'), (ty) => ty.caption, color: ds.text2),
              Tx(t('Time for your first task. I am right here.', 'প্রথম কাজের সময় হয়েছে। আমি পাশেই আছি।'), (ty) => ty.bodyM),
            ])),
          ])),
          for (final x in [t('At most once per task a day', 'দিনে কাজপ্রতি একবারের বেশি নয়'), t('Tasks within 15 minutes come in one message', '১৫ মিনিটের মধ্যের কাজ এক বার্তায়'), t('Nothing during your sleep time', 'ঘুমের সময় কোনো বিরক্ত নয়')])
            Row(children: [Icon(LucideIcons.check, size: 18, color: ds.brand), gap8, Expanded(child: Tx(x, (ty) => ty.bodyS))]),
        ];
        bottom = [
          Btn(t('Turn on notifications', 'নোটিফিকেশন চালু করুন'), onTap: () => setState(() { reminders = true; step = 7; })),
          Btn(t('Later', 'পরে করব'), kind: BtnKind.secondary, onTap: () => setState(() { reminders = false; step = 7; })),
        ];
    }
    return Screen(top: top, bottom: bottom, children: body);
  }

  /// Figma 20: the day is ready.
  Widget _faithWelcome(BuildContext context) {
    final f = faithOf(religion);
    final pal = FaithPalette.of(f);
    final w = FaithWords.of(f);
    final chips = switch (f) {
      Faith.islam => [t('5 daily prayers', '৫ ওয়াক্ত নামাজ'), t('Quran verses', 'কুরআনের আয়াত'), t('Ramadan mode', 'রমজান মোড')],
      Faith.sanatan => [t('Puja & aarti', 'পূজা ও আরতি'), t('Gita verses', 'গীতার শ্লোক'), t('Festival days', 'উৎসবের দিন')],
      Faith.buddhist => [t('Vandana', 'বন্দনা'), t('Meditation', 'ধ্যান'), t('Dhammapada', 'ধম্মপদ')],
      _ => [t('Daily prayer', 'প্রতিদিনের প্রার্থনা'), t('Bible verses', 'বাইবেলের পদ'), t('Sunday service', 'রবিবারের সার্ভিস')],
    };
    TextStyle disp(double size, FontWeight wt, Color c, {double h = 1.08}) => TextStyle(fontFamily: kDisplayFont, fontFamilyFallback: const [kBodyFont], fontSize: size, fontWeight: wt, color: c, height: h);
    final nm = name.text.trim();
    void back() => setState(() => faithWelcome = false);
    return PopScope(canPop: false, onPopInvokedWithResult: (_, _) => back(), child: Scaffold(backgroundColor: pal.deep, body: Stack(children: [
      Positioned.fill(child: FaithBg(f)),
      SafeArea(child: LayoutBuilder(builder: (c, box) => SingleChildScrollView(child: ConstrainedBox(constraints: BoxConstraints(minHeight: box.maxHeight), child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          GestureDetector(onTap: back, child: Container(width: 40, height: 40, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .12), border: Border.all(color: Colors.white.withValues(alpha: .22))),
              child: const Icon(LucideIcons.chevronLeft, size: 20, color: Colors.white))),
          const Spacer(),
          Text('${n(3)}/${n(total)}', style: disp(14, FontWeight.w600, Colors.white70)),
        ]),
        Center(child: SizedBox(width: 300, height: 410, child: Stack(clipBehavior: Clip.none, alignment: Alignment.topCenter, children: [
          Positioned(left: 15, right: 15, top: 30, bottom: 20, child: ArchWindow(faith: f, fill: Colors.transparent, child: Container(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [pal.primary.withValues(alpha: .95), pal.primary.withValues(alpha: .35)]))))),
          Positioned(top: 70, child: Companion(mood: 'wave', size: 300, look: Look(f, female: female))),
          Positioned(top: 0, child: Container(width: 60, height: 60, decoration: BoxDecoration(shape: BoxShape.circle, color: pal.accent, border: Border.all(color: pal.deep, width: 4), boxShadow: [BoxShadow(color: pal.accent.withValues(alpha: .4), blurRadius: 16)]),
              child: Icon(faithSymbol(f), size: 30, color: pal.deep))),
        ]))),
        const SizedBox(height: 12),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('YOUR COMPANION IS READY', 'আপনার সঙ্গী প্রস্তুত'), style: disp(13, FontWeight.w600, pal.accent, h: 1.3).copyWith(letterSpacing: .78)),
          const SizedBox(height: 10),
          Text(w.hello, style: disp(32, FontWeight.w800, Colors.white)),
          if (nm.isNotEmpty) Text(nm, style: disp(32, FontWeight.w800, pal.accent)),
          const SizedBox(height: 10),
          Text(t('Your companion now dresses for your faith. Your day will be shaped around it too.', 'আপনার সঙ্গী এখন আপনার বিশ্বাসের সাজে। আপনার দিনও সাজবে আপনার বিশ্বাস অনুযায়ী।'),
              style: const TextStyle(fontFamily: kBodyFont, fontSize: 14, height: 1.5, color: Color(0xC7FFFFFF))),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final c in chips) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), color: Colors.white.withValues(alpha: .1), border: Border.all(color: Colors.white.withValues(alpha: .22))),
              child: Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 6, height: 6, decoration: BoxDecoration(shape: BoxShape.circle, color: pal.accent)), const SizedBox(width: 6),
                Text(c, style: const TextStyle(fontFamily: kBodyFont, fontSize: 12.5, fontWeight: FontWeight.w500, color: Colors.white))]))]),
          const SizedBox(height: 22),
          SizedBox(width: double.infinity, height: 56, child: FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: pal.deep, shape: const StadiumBorder()),
            onPressed: () => setState(() { faithWelcome = false; step++; }),
            child: Row(mainAxisSize: MainAxisSize.min, children: [Text(t('Let’s begin', 'চলুন শুরু করি'), style: disp(17, FontWeight.w700, pal.deep, h: 1.2)), const SizedBox(width: 8), Icon(LucideIcons.arrowRight, size: 20, color: pal.deep)]),
          )),
        ])),
      ])))))),
    ])));
  }

  Widget _ready(BuildContext context) {
    final list = ready ?? const [];
    return BrandPage(child: Padding(padding: const EdgeInsets.fromLTRB(20, 24, 20, 16), child: Column(children: [
      const Spacer(),
      const Companion(mood: 'joy', size: 190), gap16,
      Tx(t('Your day is ready!', 'আপনার দিন তৈরি!'), (ty) => ty.h2.copyWith(fontSize: 28), color: Colors.white), gap8,
      Tx(t('${list.length} tasks are set. You do not have to do them all: 60 is a good day.', '${n(list.length)}টি কাজ সাজানো হয়েছে। সব করতে হবে না — স্কোর ৬০ হলেই ভালো দিন।'), (ty) => ty.bodyS, color: Colors.white, align: TextAlign.center), gap16,
      if (list.isNotEmpty) Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(20)), child: Column(children: [
        for (final r in list.take(3)) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
          Container(width: 22, height: 22, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2))), gap12,
          Expanded(child: Tx(lx(r['title']), (ty) => ty.titleS, color: Colors.white, max: 1)),
          if (r['time'] != null) Tx(clock(r['time']), (ty) => ty.caption, color: Colors.white70),
        ])),
      ])),
      const Spacer(),
      whiteBtn(context, t('Start today', 'আজকের দিন শুরু করুন'), finish, busy: busy),
    ])));
  }
}
