import '../ui/kit.dart';

const _goals = [
  ('Pray on time', 'সময়মতো নামাজ/প্রার্থনা'), ('Sleep better', 'ভালো ঘুম'), ('Lose weight', 'ওজন কমানো'), ('Eat healthier', 'স্বাস্থ্যকর খাবার'),
  ('Read more', 'বেশি পড়া'), ('Less phone time', 'ফোন কম ব্যবহার'), ('Save money', 'টাকা জমানো'), ('Learn a skill', 'নতুন দক্ষতা শেখা'),
  ('Feel calmer', 'মন শান্ত রাখা'), ('Family time', 'পরিবারকে সময় দেওয়া'), ('Drink more water', 'বেশি পানি পান'), ('Quit a habit', 'একটি অভ্যাস ছাড়া'),
];
const dayCodes = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];
List<String> dayLabels() => [t('Sat', 'শনি'), t('Sun', 'রবি'), t('Mon', 'সোম'), t('Tue', 'মঙ্গল'), t('Wed', 'বুধ'), t('Thu', 'বৃহঃ'), t('Fri', 'শুক্র')];

/// First run: eight short steps. Nothing is saved until the starter tasks are confirmed.
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});
  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingState();
}

class _OnboardingState extends ConsumerState<OnboardingScreen> {
  int step = 0;
  bool busy = false;
  late final name = TextEditingController(text: ref.read(authProvider).user?['name'] ?? '');
  final nick = TextEditingController();
  String? religion, profession;
  bool religionChosen = false;
  final times = {'wakeTime': '06:00', 'workStart': '09:00', 'workEnd': '18:00', 'sleepTime': '23:00'};
  final workDays = {'SU', 'MO', 'TU', 'WE', 'TH'};
  final goals = <int>{};
  List<dynamic>? starter;
  final picked = <String>{};
  String quietFrom = '22:30', quietTo = '05:00';

  static const total = 8;

  Future<void> loadStarter() async {
    setState(() => starter = null);
    try {
      final rows = await ref.api.get('/onboarding/starter?religion=${religion ?? ''}&profession=${profession ?? ''}') as List;
      picked..clear()..addAll(rows.where((r) => r['preselected'] == true).take(5).map((r) => r['id'] as String));
      if (mounted) setState(() => starter = rows);
    } catch (_) {
      if (mounted) setState(() => starter = const []);
    }
  }

  void next() {
    if (step == 5) loadStarter();
    setState(() => step++);
  }

  Future<void> save() async {
    setState(() => busy = true);
    final ok = await attempt(context, () async {
      await ref.read(authProvider.notifier).saveOnboarding({
        'name': name.text.trim().isEmpty ? null : name.text.trim(), 'nickname': nick.text.trim().isEmpty ? null : nick.text.trim(), 'locale': Lang.code,
        'religionCode': religion, 'professionCode': profession, ...times, 'goals': [for (final i in goals) _goals[i].$1], 'templateIds': picked.toList(),
      }..removeWhere((k, v) => v == null && k != 'religionCode' && k != 'professionCode'), {'workDays': workDays.toList()});
    });
    if (!mounted) return;
    setState(() { busy = false; if (ok) step = 7; });
  }

  Future<void> finish(bool reminders) async {
    setState(() => busy = true);
    await ref.read(authProvider.notifier).completeOnboarding({'reminders': reminders, 'quietFrom': quietFrom, 'quietTo': quietTo, 'workDays': workDays.toList()});
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final cfg = ref.watch(configProvider).value ?? const {};
    final head = <Widget>[
      Row(children: [
        if (step > 0 && step < 7) CircleBtn(LucideIcons.chevronLeft, onTap: () => setState(() => step--)) else const SizedBox(height: 40),
        gap12,
        Expanded(child: Tx(t('Step ${step + 1} of $total', 'ধাপ ${n(step + 1)} / ${n(total)}'), (ty) => ty.label, color: ds.brand)),
        if (step == 1 || step == 3 || step == 5) Btn(t('Skip', 'বাদ দিন'), kind: BtnKind.text, wide: false, onTap: next),
      ]),
      StepBar(step + 1, total),
    ];
    Widget title(String a, String b) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(a, (ty) => ty.titleL), gap4, Tx(b, (ty) => ty.bodyM, color: ds.text2)]);
    Widget option(String label, bool on, VoidCallback tap, {String? sub}) => Box(
        color: on ? ds.primarySoft : ds.surface, border: on ? ds.accent : ds.border, radius: 16, pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), onTap: tap,
        child: Row(children: [Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(label, (ty) => ty.bodyL), if (sub != null) Tx(sub, (ty) => ty.caption, color: ds.text2)])), RadioDot(on)]));

    late final List<Widget> body;
    late final List<Widget> bottom;
    switch (step) {
      case 0:
        final code = ref.watch(settingsProvider).locale;
        body = [
          title(t('Choose your language', 'ভাষা বেছে নিন'), t('You can change this any time in settings.', 'সেটিংস থেকে যেকোনো সময় বদলাতে পারবেন।')),
          option('বাংলা', code == 'bn', () => ref.read(settingsProvider.notifier).setLocale('bn'), sub: 'Bangla'),
          option('English', code == 'en', () => ref.read(settingsProvider.notifier).setLocale('en'), sub: 'English'),
        ];
        bottom = [Btn(t('Continue', 'এগিয়ে যান'), onTap: next)];
      case 1:
        final initial = name.text.trim().isEmpty ? '?' : name.text.trim().characters.first.toUpperCase();
        body = [
          title(t('What should we call you?', 'আপনাকে কী নামে ডাকব?'), t('Your name and photo are only used inside your account.', 'আপনার নাম ও ছবি শুধু আপনার অ্যাকাউন্টেই ব্যবহার হয়।')),
          Center(child: Container(width: 88, height: 88, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(initial, (ty) => ty.display, color: ds.brand))),
          Field(t('Your name', 'আপনার নাম'), name, onChanged: (_) => setState(() {})),
          Field(t('Nickname (optional)', 'ডাকনাম (ঐচ্ছিক)'), nick, hint: t('What friends call you', 'বন্ধুরা যে নামে ডাকে')),
        ];
        bottom = [Btn(t('Continue', 'এগিয়ে যান'), onTap: name.text.trim().isEmpty ? null : next)];
      case 2:
        final list = (cfg['religions'] as List?) ?? const [];
        body = [
          title(t('What guides your day?', 'আপনার দিন কী দিয়ে চলে?'), t('We use this to suggest routines. You can change it any time.', 'এটি দিয়ে আমরা রুটিন সাজাই। যেকোনো সময় বদলাতে পারবেন।')),
          for (final r in list) option(lx(r['name']), religionChosen && religion == r['code'], () => setState(() { religion = r['code']; religionChosen = true; })),
        ];
        bottom = [Btn(t('Continue', 'এগিয়ে যান'), onTap: religionChosen ? next : null)];
      case 3:
        final list = (cfg['professions'] as List?) ?? const [];
        body = [
          title(t('What do you do?', 'আপনি কী করেন?'), t('We shape your day around your work.', 'আপনার কাজ অনুযায়ী দিনটি সাজাই।')),
          const Img('laptop', h: 150),
          Chips([for (final p in list) lx(p['name'])], isOn: (i) => profession == list[i]['code'], onTap: (i) => setState(() => profession = list[i]['code'])),
        ];
        bottom = [Btn(t('Continue', 'এগিয়ে যান'), onTap: profession == null ? null : next)];
      case 4:
        Widget row(IconData icon, String label, String key, int tn) => RowTile(label, icon: icon, toneIndex: tn, trailText: clock(times[key]), onTap: () async {
              final v = await pickTime(context, times[key]);
              if (v != null) setState(() => times[key] = v);
            });
        final labels = dayLabels();
        body = [
          title(t('Your usual day', 'আপনার সাধারণ দিন'), t('Rough times are fine. We plan around them.', 'মোটামুটি সময় দিলেই চলবে। আমরা সে অনুযায়ী সাজাব।')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            row(LucideIcons.sun, t('Wake up', 'ঘুম থেকে ওঠা'), 'wakeTime', 2), row(LucideIcons.briefcase, t('Work starts', 'কাজ শুরু'), 'workStart', 0),
            row(LucideIcons.house, t('Work ends', 'কাজ শেষ'), 'workEnd', 1), row(LucideIcons.moon, t('Sleep', 'ঘুম'), 'sleepTime', 3),
          ])),
          Sec(t('Work days', 'কাজের দিন')),
          Chips(labels, isOn: (i) => workDays.contains(dayCodes[i]), onTap: (i) => setState(() => workDays.contains(dayCodes[i]) ? workDays.remove(dayCodes[i]) : workDays.add(dayCodes[i]))),
        ];
        bottom = [Btn(t('Continue', 'এগিয়ে যান'), onTap: next)];
      case 5:
        body = [
          title(t('What would you like to work on?', 'কোন বিষয়ে উন্নতি করতে চান?'), t('Pick as many as you like. Start small, add more later.', 'যতগুলো ইচ্ছা বেছে নিন। ছোট করে শুরু করুন, পরে বাড়ান।')),
          Chips([for (final g in _goals) t(g.$1, g.$2)], isOn: goals.contains, onTap: (i) => setState(() => goals.contains(i) ? goals.remove(i) : goals.add(i))),
        ];
        bottom = [Center(child: Tx(t('${goals.length} selected', '${n(goals.length)}টি বাছাই করা হয়েছে'), (ty) => ty.caption, color: ds.text2)), Btn(t('Continue', 'এগিয়ে যান'), onTap: next)];
      case 6:
        body = [
          title(t('Start with a few small tasks', 'কয়েকটি ছোট কাজ দিয়ে শুরু করুন'), t('We picked these from your answers. Change them any time.', 'আপনার উত্তর থেকে এগুলো বেছেছি। যেকোনো সময় বদলাতে পারবেন।')),
          if (starter == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, r) in starter!.indexed) RowTile(lx(r['title']), icon: ic(r['icon']), toneIndex: i,
                sub: '${catName(r['category'])}${r['time'] != null ? ' · ${clock(r['time'])}' : ''}', trail: CheckDot(picked.contains(r['id']), size: 22),
                onTap: () => setState(() => picked.contains(r['id']) ? picked.remove(r['id']) : picked.add(r['id']))),
          ])),
          Center(child: Tx(t('${picked.length} tasks chosen. A short list is easier to keep.', '${n(picked.length)}টি কাজ বাছাই করা হয়েছে। ছোট তালিকা মেনে চলা সহজ।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center)),
        ];
        bottom = [Btn(t('Add these to my day', 'আমার দিনে যোগ করুন'), busy: busy, onTap: starter == null ? null : save)];
      default:
        body = [
          const Img('art-reminder', h: 220, fit: BoxFit.contain, tint: Colors.transparent),
          Tx(t('Gentle reminders, on your terms', 'নরম রিমাইন্ডার, আপনার মতো করে'), (ty) => ty.titleL, align: TextAlign.center),
          Tx(t('We remind you at the times you choose and stay quiet at night. No spam, ever.', 'আপনার বেছে নেওয়া সময়ে মনে করিয়ে দিই, রাতে চুপ থাকি। অপ্রয়োজনীয় বার্তা কখনোই নয়।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(t('Quiet hours', 'নীরব সময়'), icon: LucideIcons.moon, sub: '${clock(quietFrom)} – ${clock(quietTo)}', trailText: t('Change', 'বদলান'), onTap: () async {
            final a = await pickTime(context, quietFrom);
            if (a == null || !context.mounted) return;
            final b = await pickTime(context, quietTo);
            if (b != null) setState(() { quietFrom = a; quietTo = b; });
          })),
        ];
        bottom = [Btn(t('Turn on reminders', 'রিমাইন্ডার চালু করুন'), busy: busy, onTap: () => finish(true)), Btn(t('Not now', 'এখন নয়'), kind: BtnKind.secondary, onTap: busy ? null : () => finish(false))];
    }
    return Screen(top: Column(children: [head[0], gap12, head[1]]), bottom: bottom, children: body);
  }
}
