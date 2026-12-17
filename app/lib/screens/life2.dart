// Figma 40–43: focus timer, sleep & phone, study & skill, bad-day support.
import 'dart:async';
import 'dart:math' as math;

import '../core/p4.dart' show scheduleDailyNudge;
import '../ui/kit.dart';
import 'life.dart' show showBreathing;

String _today() => ymd(DateTime.now());
const _orange = Color(0xFFFF8A3D);
const _teal = Color(0xFF2DB59D);

/// "6 h 45 m" in the short Figma form.
String shortHours(num h) {
  final m = (h * 60).round();
  return t('${m ~/ 60} h ${m % 60} m', '${n(m ~/ 60)} ঘ. ${n(m % 60)} মি.');
}


// ---- Figma 40: focus timer -----------------------------------------------------------------------------------------

class FocusScreen extends ConsumerStatefulWidget {
  const FocusScreen({super.key, this.label, this.minutes = 25, this.kind = 'STUDY'});
  final String? label;
  final int minutes;
  final String kind;
  @override
  ConsumerState<FocusScreen> createState() => _FocusState();
}

class _FocusState extends ConsumerState<FocusScreen> {
  late int work = widget.minutes, sessions = 4;
  late String label = widget.label?.trim().isNotEmpty == true ? widget.label!.trim() : t('Focus', 'মনোযোগ');
  int session = 1;
  bool onBreak = false, paused = false;
  late int left = work * 60;
  int savedMin = 0;
  Timer? timer;

  int get total => (onBreak ? (session % sessions == 0 ? 15 : 5) : work) * 60;

  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (paused) return;
      if (left <= 1) { _next(); return; }
      setState(() => left--);
    });
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  Future<void> _save() async {
    if (onBreak) return;
    final mins = ((total - left) / 60).round();
    if (mins < 1) return;
    savedMin += mins;
    try {
      await ref.api.post('/r/study', {'date': _today(), 'subject': label, 'minutes': mins, 'kind': widget.kind});
      ref.reload(['/r/study', '/home']);
    } catch (_) {}
  }

  Future<void> _next() async {
    await _save();
    if (!mounted) return;
    setState(() {
      if (onBreak) {
        onBreak = false;
        session = session >= sessions ? 1 : session + 1;
      } else {
        onBreak = true;
      }
      left = total;
    });
  }

  Future<void> _leave() async {
    timer?.cancel();
    await _save();
    if (!mounted) return;
    if (savedMin > 0) toast(context, t('$savedMin minutes saved. Well done.', '${n(savedMin)} মিনিট সেভ হয়েছে। দারুণ।'));
    context.canPop() ? context.pop() : context.go('/plan');
  }

  void _settings() => sheet(context, title: t('Focus settings', 'ফোকাস সেটিংস'), (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Tx(t('Session length', 'সেশনের দৈর্ঘ্য'), (ty) => ty.titleS), gap8,
          Chips([for (final m in [15, 25, 45, 50]) t('$m min', '${n(m)} মিনিট')], isOn: (i) => [15, 25, 45, 50][i] == work, onTap: (i) {
            set(() {});
            setState(() { work = [15, 25, 45, 50][i]; if (!onBreak) left = work * 60; });
          }),
          gap16,
          Tx(t('Sessions', 'সেশন সংখ্যা'), (ty) => ty.titleS), gap8,
          Chips([for (final s in [2, 3, 4, 6]) n(s)], isOn: (i) => [2, 3, 4, 6][i] == sessions, onTap: (i) {
            set(() {});
            setState(() { sessions = [2, 3, 4, 6][i]; if (session > sessions) session = sessions; });
          }),
        ]),
      )));

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final brand = ds.onBrand();
    final mm = (left ~/ 60).toString().padLeft(2, '0'), ss = (left % 60).toString().padLeft(2, '0');
    return Theme(data: buildTheme(brand, Lang.code), child: Builder(builder: (context) => PopScope(
      canPop: false, onPopInvokedWithResult: (did, _) { if (!did) _leave(); },
      child: Scaffold(backgroundColor: ds.primary, body: Container(
        decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color.lerp(ds.primary, Colors.white, .12)!, ds.primary, Color.lerp(ds.primary, ds.deep, .25)!])),
        child: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Column(children: [
          Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: Colors.white.withValues(alpha: .18), onTap: _leave),
            Expanded(child: Tx(t('Focus', 'ফোকাস'), (ty) => ty.titleS, color: Colors.white, align: TextAlign.center)),
            CircleBtn(LucideIcons.slidersHorizontal, size: 40, bg: Colors.white.withValues(alpha: .18), onTap: _settings, label: t('Settings', 'সেটিংস')),
          ]),
          gap24,
          GestureDetector(onTap: () async {
            final c = TextEditingController(text: label);
            final v = await sheet<String>(context, title: t('What are you working on?', 'কী নিয়ে কাজ করছেন?'), (s) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Field(t('Task', 'কাজ'), c, hint: t('Office report', 'অফিসের রিপোর্ট লেখা')), gap12,
                  Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(s, c.text.trim())),
                ])));
            if (v != null && v.isNotEmpty) setState(() => label = v);
          }, child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .2), borderRadius: BorderRadius.circular(999)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(LucideIcons.bookOpen, size: 16, color: Colors.white), gap8,
                Flexible(child: Tx(onBreak ? t('Break time', 'বিরতির সময়') : label, (ty) => ty.bodyS, color: Colors.white, max: 1)),
              ]))),
          const Spacer(),
          SizedBox.square(dimension: 260, child: Stack(alignment: Alignment.center, children: [
            SizedBox.square(dimension: 260, child: CircularProgressIndicator(value: 1 - left / total, strokeWidth: 10, color: Colors.white, backgroundColor: Colors.white.withValues(alpha: .22), strokeCap: StrokeCap.round)),
            Column(mainAxisSize: MainAxisSize.min, children: [
              Tx(n('$mm:$ss'), (ty) => ty.number.copyWith(fontSize: 64), color: Colors.white),
              Tx(onBreak ? t('Short break', 'ছোট বিরতি') : t('of $work minutes', '${n(work)} মিনিটের মধ্যে'), (ty) => ty.bodyS, color: Colors.white.withValues(alpha: .85)),
            ]),
          ])),
          gap24,
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (var i = 1; i <= sessions; i++) Container(width: 10, height: 10, margin: const EdgeInsets.only(right: 6),
                decoration: BoxDecoration(shape: BoxShape.circle, color: i <= session ? Colors.white : Colors.white.withValues(alpha: .35))),
            gap4,
            Tx(t('Session $session/$sessions', 'সেশন ${n(session)}/${n(sessions)}'), (ty) => ty.caption, color: Colors.white),
          ]),
          gap24,
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            _round(LucideIcons.refreshCw, 52, t('Restart', 'আবার শুরু'), () => setState(() => left = total)),
            const SizedBox(width: 28),
            Semantics(button: true, label: paused ? t('Resume', 'চালিয়ে যান') : t('Pause', 'থামান'), child: Material(color: Colors.white, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(),
                onTap: () => setState(() => paused = !paused),
                child: SizedBox.square(dimension: 76, child: Icon(paused ? LucideIcons.play : LucideIcons.pause, size: 32, color: ds.primary))))),
            const SizedBox(width: 28),
            _round(LucideIcons.skipForward, 52, t('Skip', 'এড়িয়ে যান'), _next),
          ]),
          const Spacer(),
          Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(16)),
              child: Row(children: [
                const Icon(LucideIcons.smartphone, size: 18, color: Colors.white), gap12,
                Expanded(child: Tx(t('Turn on Do Not Disturb so notifications stay quiet', 'বিরক্ত করবেন না চালু রাখুন — নোটিফিকেশন বন্ধ'), (ty) => ty.bodyS, color: Colors.white)),
              ])),
        ]))))),
      )),
    )));
  }

  Widget _round(IconData i, double size, String label, VoidCallback onTap) => Semantics(button: true, label: label, child: Material(color: Colors.white.withValues(alpha: .2), shape: const CircleBorder(),
      child: InkWell(customBorder: const CircleBorder(), onTap: onTap, child: SizedBox.square(dimension: size, child: Icon(i, size: 22, color: Colors.white)))));
}

// ---- Figma 41: sleep & phone (always dark) -------------------------------------------------------------------------

class SleepScreen extends ConsumerStatefulWidget {
  const SleepScreen({super.key});
  @override
  ConsumerState<SleepScreen> createState() => _SleepState();
}

class _SleepState extends ConsumerState<SleepScreen> {
  @override
  Widget build(BuildContext context) {
    final faith = ref.watch(lookProvider.select((l) => l.faith));
    return Theme(data: buildTheme(Ds.of(faith, dark: true), Lang.code), child: Builder(builder: (context) => Load('/sleep', (s) {
      final ds = context.ds;
      final set = ref.settings;
      final prof = (ref.watch(authProvider).user?['profile'] as Map?) ?? const {};
      Future<void> saveTime(String key, String now) async {
        final v = await pickTime(context, now);
        if (v == null || !context.mounted) return;
        final ok = await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'profile': {key: v}}));
        if (ok) {
          await ref.setSetting(key == 'wakeTime' ? 'wakeAlarmAt' : 'bedReminderAt', v);
          ref.reload(['/home', '/today', '/tasks', '/sleep']);
          if (context.mounted) toast(context, t('Saved. Your plan follows the new time.', 'সেভ হয়েছে। পরিকল্পনা নতুন সময় মেনে চলবে।'), kind: ToastKind.success);
        }
      }
      final prefs = ref.watch(prefsProvider);
      final nights = (s['nights'] as List).cast<Map>();
      final last = nights.isEmpty ? null : nights.last;
      final goal = (set['sleepGoal'] as num?) ?? 7;
      final limit = (set['screenLimitMin'] as num?)?.toInt() ?? 180;
      final used = prefs.getInt('screen.${_today()}') ?? 0;
      final breakAt = (set['phoneBreakAt'] as String?) ?? '22:30';
      final breakOn = set['phoneBreak'] == true;

      Future<void> log() async {
        final bed = await pickTime(context, last?['bedTime'] ?? '23:00');
        if (bed == null || !context.mounted) return;
        final wake = await pickTime(context, last?['wakeTime'] ?? '06:30');
        if (wake == null || !context.mounted) return;
        await attempt(context, () => ref.api.put('/sleep', {'bedTime': bed, 'wakeTime': wake}));
        ref.reload(['/sleep']);
      }

      Future<void> screenSheet() => sheet(context, title: t('Screen time', 'স্ক্রিন টাইম'), (c) => StatefulBuilder(builder: (c, st) {
            final u = prefs.getInt('screen.${_today()}') ?? 0;
            final l = (ref.read(authProvider).user?['profile']?['settings']?['screenLimitMin'] as num?)?.toInt() ?? limit;
            return Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Tx(t('Today so far (from your phone’s screen-time page)', 'আজ এখন পর্যন্ত (ফোনের স্ক্রিন টাইম দেখে লিখুন)'), (ty) => ty.titleS), gap8,
              Row(children: [
                CircleBtn(LucideIcons.minus, size: 40, onTap: u <= 0 ? null : () async { await prefs.setInt('screen.${_today()}', math.max(0, u - 15)); st(() {}); setState(() {}); }),
                Expanded(child: Tx(shortHours(u / 60), (ty) => ty.titleL, align: TextAlign.center)),
                CircleBtn(LucideIcons.plus, size: 40, onTap: () async { await prefs.setInt('screen.${_today()}', u + 15); st(() {}); setState(() {}); }),
              ]),
              gap16,
              Tx(t('Daily limit', 'দৈনিক সীমা'), (ty) => ty.titleS), gap8,
              Chips([for (final m in [60, 120, 180, 240]) shortHours(m / 60)], isOn: (i) => [60, 120, 180, 240][i] == l, onTap: (i) async {
                await ref.setSetting('screenLimitMin', [60, 120, 180, 240][i]);
                st(() {});
              }),
            ]));
          }));

      final maxH = math.max(9.0, nights.fold<double>(0, (a, x) => math.max(a, (x['hours'] as num).toDouble())));
      return Screen(back: true, title: t('Sleep & phone', 'ঘুম ও ফোন'), children: [
        Box(onTap: log, child: Row(children: [
          const Companion(mood: 'calm', size: 84),
          gap16,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Last night’s sleep', 'গত রাতের ঘুম'), (ty) => ty.caption, color: ds.text2),
            Tx(last == null ? t('Tap to log', 'লিখতে চাপুন') : shortHours(last['hours'] as num), (ty) => ty.titleL.copyWith(fontSize: 30)),
            gap4,
            GestureDetector(onTap: () => sheet(context, title: t('Sleep goal', 'ঘুমের লক্ষ্য'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                child: Chips([for (final h in [6, 7, 8, 9]) t('$h hours', '${n(h)} ঘণ্টা')], isOn: (i) => [6, 7, 8, 9][i] == goal, onTap: (i) { Navigator.pop(c); ref.setSetting('sleepGoal', [6, 7, 8, 9][i]); }))),
              child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(999)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.moon, size: 14, color: ds.brand), gap4, Tx(t('Goal $goal hours', 'লক্ষ্য ${n(goal)} ঘণ্টা'), (ty) => ty.caption, color: ds.brand)]))),
          ])),
        ])),
        Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('This week', 'এই সপ্তাহ'), (ty) => ty.titleS), gap16,
          SizedBox(height: 120, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            for (final x in nights.length > 7 ? nights.sublist(nights.length - 7) : nights) Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
              Container(width: 26, height: 90 * ((x['hours'] as num) / maxH).clamp(.08, 1),
                  decoration: BoxDecoration(color: (x['hours'] as num) >= goal ? ds.primary : Color.lerp(ds.primary, ds.surface, .55), borderRadius: BorderRadius.circular(8))),
              gap8,
              Tx(dayShort(parseDay(x['date'])!).characters.first, (ty) => ty.caption, color: ds.text2),
            ])),
          ])),
        ])),
        Tx(t('Routine', 'রুটিন'), (ty) => ty.caption, color: ds.text2),
        Group([
          // One wake-up and one bedtime for the whole app: the same values as Settings → My day times (profile).
          RowTile(t('Bedtime', 'ঘুমানোর সময়'), icon: LucideIcons.moon, trailText: clock(prof['sleepTime'] ?? set['bedReminderAt'] ?? '23:00'), chev: true,
              onTap: () => saveTime('sleepTime', prof['sleepTime'] ?? set['bedReminderAt'] ?? '23:00')),
          RowTile(t('Wake-up time', 'ওঠার সময়'), icon: LucideIcons.sun, trailText: clock(prof['wakeTime'] ?? set['wakeAlarmAt'] ?? '06:00'), chev: true,
              onTap: () => saveTime('wakeTime', prof['wakeTime'] ?? set['wakeAlarmAt'] ?? '06:00')),
        ]),
        Tx(t('Phone limit', 'ফোন সীমা'), (ty) => ty.caption, color: ds.text2),
        Box(onTap: screenSheet, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Tx(t('Screen time today', 'আজ স্ক্রিন টাইম'), (ty) => ty.titleS)),
            Tx('${shortHours(used / 60)} / ${shortHours(limit / 60)}', (ty) => ty.caption, color: ds.text2),
          ]),
          gap12,
          ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: (used / limit).clamp(0, 1), minHeight: 8, color: used > limit ? Ds.danger : _orange, backgroundColor: ds.track)),
        ])),
        Box(child: Row(children: [
          Container(width: 40, height: 40, decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(12)), child: Icon(LucideIcons.smartphone, size: 20, color: ds.brand)),
          gap12,
          Expanded(child: GestureDetector(onTap: () async {
            final v = await pickTime(context, breakAt);
            if (v == null) return;
            await ref.setSetting('phoneBreakAt', v);
            if (breakOn) await _nudge(v);
          }, child: Tx(t('Phone break after ${clock(breakAt)}', '${clock(breakAt)} এর পর ফোন বিরতি'), (ty) => ty.titleS))),
          Sw(breakOn, onChanged: (v) async {
            await ref.setSetting('phoneBreak', v);
            await _nudge(v ? breakAt : null);
          }),
        ])),
      ]);
    })));
  }

  Future<void> _nudge(String? at) => scheduleDailyNudge(1210, at, t('Phone break time', 'ফোন বিরতির সময়'),
      t('Put the phone away and let your mind slow down.', 'ফোনটা দূরে রাখুন, মনকে একটু বিশ্রাম দিন।'), '/sleep');
}

// ---- Figma 42: study & skill ---------------------------------------------------------------------------------------

class StudyScreen extends ConsumerStatefulWidget {
  const StudyScreen({super.key});
  @override
  ConsumerState<StudyScreen> createState() => _StudyState();
}

class _StudyState extends ConsumerState<StudyScreen> {
  static const kinds = ['STUDY', 'SKILL', 'BOOK'];
  int tab = 0;

  @override
  Widget build(BuildContext context) => Load('/r/study', (rows) {
        final ds = context.ds;
        final kind = kinds[tab];
        final set = ref.settings;
        final targets = ((set['studyTargets'] as Map?) ?? const {}).cast<String, dynamic>();
        final list = (rows as List).cast<Map>().where((s) => (s['kind'] ?? 'STUDY') == kind).toList();
        final mins = <String, int>{};
        for (final k in targets.keys.where((k) => k.startsWith('$kind:'))) { mins[k.substring(kind.length + 1)] = 0; }
        for (final s in list) { mins[s['subject']] = (mins[s['subject']] ?? 0) + (s['minutes'] as int); }
        double goalH(String sub) => ((targets['$kind:$sub'] as num?) ?? 10).toDouble();
        final subjects = mins.keys.toList()..sort((a, b) => (mins[a]! / goalH(a)).compareTo(mins[b]! / goalH(b)));
        final next = subjects.isEmpty ? null : subjects.first;
        final note = (set['studyNext.$kind'] as String?) ?? '';
        final exam = parseDay(set['examDate'] as String?);
        final daysToExam = exam?.difference(DateTime.now()).inDays;
        final colors = [ds.primary, _teal, _orange];
        final noun = [t('subject', 'বিষয়'), t('skill', 'দক্ষতা'), t('book', 'বই')][tab];

        Future<void> addSubject() async {
          final name = TextEditingController(), hours = TextEditingController(text: '10');
          final ok = await sheet<bool>(context, title: t('Add a $noun', '$noun যোগ করুন'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                Field(t('Name', 'নাম'), name, hint: [t('Math', 'গণিত'), t('Guitar', 'গিটার'), t('A book title', 'বইয়ের নাম')][tab]), gap12,
                Field(t('Goal (hours)', 'লক্ষ্য (ঘণ্টা)'), hours, kb: TextInputType.number), gap12,
                Btn(t('Add', 'যোগ করুন'), onTap: () => Navigator.pop(c, true)),
              ])));
          if (ok != true || name.text.trim().isEmpty) return;
          await ref.setSetting('studyTargets', {...targets, '$kind:${name.text.trim()}': num.tryParse(hours.text) ?? 10});
        }

        Future<void> open(String sub) => sheet(context, title: sub, (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
              Btn(t('Start a focus session', 'ফোকাস সেশন শুরু করুন'), icon: LucideIcons.play, onTap: () { Navigator.pop(c); context.push('/focus?label=${Uri.encodeComponent(sub)}&min=45&kind=$kind'); }),
              gap8,
              Btn(t('Log 30 minutes', '৩০ মিনিট লিখুন'), kind: BtnKind.soft, onTap: () async {
                Navigator.pop(c);
                await attempt(context, () => ref.api.post('/r/study', {'date': _today(), 'subject': sub, 'minutes': 30, 'kind': kind}));
                ref.reload(['/r/study', '/home']);
              }),
              gap8,
              Btn(t('Change goal', 'লক্ষ্য বদলান'), kind: BtnKind.secondary, onTap: () {
                Navigator.pop(c);
                sheet(context, title: t('Goal (hours)', 'লক্ষ্য (ঘণ্টা)'), (c2) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    child: Chips([for (final h in [5, 10, 20, 40, 80]) t('$h h', '${n(h)} ঘণ্টা')], isOn: (i) => [5, 10, 20, 40, 80][i] == goalH(sub), onTap: (i) {
                      Navigator.pop(c2);
                      ref.setSetting('studyTargets', {...targets, '$kind:$sub': [5, 10, 20, 40, 80][i]});
                    })));
              }),
            ])));

        return Screen(back: true, title: t('Study & skills', 'পড়া ও দক্ষতা'), actionIcon: LucideIcons.plus, onAction: addSubject, children: [
          SoftTabs([t('Study', 'পড়াশোনা'), t('Skills', 'দক্ষতা'), t('Books', 'বই')], index: tab, onChanged: (i) => setState(() => tab = i)),
          GestureDetector(
            onTap: next == null ? addSubject : () => context.push('/focus?label=${Uri.encodeComponent(note.isEmpty ? next : '$next — $note')}&min=45&kind=$kind'),
            onLongPress: next == null ? null : () async {
              final c = TextEditingController(text: note);
              final v = await sheet<String>(context, title: t('What’s next?', 'এরপর কী?'), (s) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Field(t('Chapter or topic', 'অধ্যায় বা বিষয়'), c, hint: t('Chapter 4', 'অধ্যায় ৪')), gap12,
                    Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(s, c.text.trim())),
                  ])));
              if (v != null) ref.setSetting('studyNext.$kind', v);
            },
            child: Container(padding: const EdgeInsets.fromLTRB(20, 18, 8, 18), decoration: BoxDecoration(borderRadius: BorderRadius.circular(24),
                gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [ds.primary, Color.lerp(ds.primary, Colors.white, .22)!])),
                child: Row(children: [
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Tx([t('Today’s study', 'আজকের পড়া'), t('Today’s practice', 'আজকের চর্চা'), t('Today’s reading', 'আজকের বই পড়া')][tab], (ty) => ty.caption, color: Colors.white.withValues(alpha: .85)),
                    gap4,
                    Tx(next == null ? t('Add your first $noun', 'প্রথম $noun যোগ করুন') : note.isEmpty ? next : '$next — $note', (ty) => ty.titleL, color: Colors.white, max: 2),
                    gap8,
                    Tx(next == null ? t('Tap to start', 'শুরু করতে চাপুন') : t('45 minutes · tap to focus', '৪৫ মিনিট · ফোকাস শুরু করতে চাপুন'), (ty) => ty.bodyS, color: Colors.white.withValues(alpha: .9)),
                  ])),
                  const Companion(mood: 'wave', size: 104),
                ])),
          ),
          Row(children: [
            Expanded(child: Tx([t('Progress by subject', 'বিষয়ভিত্তিক অগ্রগতি'), t('Skill progress', 'দক্ষতার অগ্রগতি'), t('Reading progress', 'বই পড়ার অগ্রগতি')][tab], (ty) => ty.titleM)),
            if (tab == 0) GestureDetector(onTap: () async {
              final d = await showDatePicker(context: context, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 730)), initialDate: exam ?? DateTime.now().add(const Duration(days: 30)));
              if (d != null) ref.setSetting('examDate', ymd(d));
            }, child: Tx(daysToExam == null || daysToExam < 0 ? t('Set exam date', 'পরীক্ষার তারিখ দিন') : t('Exam: $daysToExam days', 'পরীক্ষা: ${n(daysToExam)} দিন'), (ty) => ty.caption, color: ds.text2)),
          ]),
          if (subjects.isEmpty) Empty(t('Nothing here yet', 'এখনো কিছু নেই'), t('Tap + to add a $noun and set a goal.', '+ চেপে $noun যোগ করুন, লক্ষ্য ঠিক করুন।'), icon: LucideIcons.bookOpen),
          for (final (i, sub) in (subjects.toList()..sort((a, b) => mins[b]!.compareTo(mins[a]!))).indexed) () {
            final p = (mins[sub]! / (goalH(sub) * 60)).clamp(0.0, 1.0);
            return Box(onTap: () => open(sub), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Tx(sub, (ty) => ty.titleS)), Tx('${n((p * 100).round())}%', (ty) => ty.caption, color: ds.text2)]),
              gap12,
              ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: p, minHeight: 8, color: colors[i % 3], backgroundColor: ds.track)),
            ]));
          }(),
        ]);
      });
}

// ---- Figma 43: bad-day support -------------------------------------------------------------------------------------

class BadDayScreen extends ConsumerStatefulWidget {
  const BadDayScreen({super.key});
  @override
  ConsumerState<BadDayScreen> createState() => _BadDayState();
}

class _BadDayState extends ConsumerState<BadDayScreen> {
  bool busy = false;

  /// Rests every open task today except the `keep` most important ones; the score never counts rested tasks.
  Future<void> _rest(int keep) async {
    setState(() => busy = true);
    final ok = await attempt(context, () async {
      final h = await ref.api.get('/home') as Map;
      final open = [for (final g in (h['groups'] as Map).values) ...(g as List).cast<Map>().where((x) => x['status'] == 'PENDING')]
        ..sort((a, b) => (b['weight'] as num).compareTo(a['weight'] as num));
      for (final x in open.skip(keep)) { await ref.api.post('/tasks/${x['id']}/log', {'status': 'RESTED', 'date': h['date']}); }
    });
    ref.reload(['/home']);
    if (!mounted) return;
    setState(() => busy = false);
    if (!ok) return;
    toast(context, keep == 0 ? t('Today is a rest day. Your streak is safe.', 'আজ বিশ্রামের দিন। আপনার ধারা নিরাপদ।') : t('Only the 2 most important tasks are left today.', 'আজ শুধু সবচেয়ে জরুরি ২টি কাজ রইল।'));
    context.go('/home');
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget option(IconData icon, Color bg, Color fg, String title, String sub, VoidCallback onTap) {
      final r = BorderRadius.circular(24);
      return Material(color: ds.surface, borderRadius: r, child: InkWell(borderRadius: r, onTap: busy ? null : onTap, child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
        Container(width: 44, height: 44, decoration: BoxDecoration(color: bg, shape: BoxShape.circle), child: Icon(icon, size: 20, color: fg)),
        gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(title, (ty) => ty.titleS), Tx(sub, (ty) => ty.bodyS, color: ds.text2)])),
        Icon(LucideIcons.chevronRight, size: 20, color: ds.text2),
      ]))));
    }

    return Screen(top: Align(alignment: Alignment.centerLeft, child: CircleBtn(LucideIcons.x, size: 40, onTap: () => context.canPop() ? context.pop() : context.go('/home'))),
      bottom: [Btn(t('Keep today as a rest day', 'আজ বিশ্রামের দিন হিসেবে রাখুন'), kind: BtnKind.secondary, busy: busy, onTap: () => _rest(0))],
      children: [
        const Center(child: Companion(mood: 'worried', size: 150)),
        Column(children: [
          Tx(t('Is today a hard day?', 'আজ দিনটা কঠিন যাচ্ছে?'), (ty) => ty.display.copyWith(fontSize: 30), align: TextAlign.center),
          gap8,
          Tx(t('That’s okay. No need to think about the score today. Let’s just do one small thing.', 'ঠিক আছে। আজ স্কোর নিয়ে ভাবতে হবে না — শুধু ছোট একটা কিছু করি।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
        ]),
        option(LucideIcons.sparkles, ds.primarySoft, ds.brand, t('2-minute breathing', '২ মিনিট শ্বাসের ব্যায়াম'), t('Breathe in slowly, let it out', 'ধীরে শ্বাস নিন, ছাড়ুন'), () => showBreathing(context)),
        option(LucideIcons.messageCircleMore, const Color(0xFFDDF5F1), _teal, t('Talk to your companion', 'সঙ্গীর সাথে কথা বলুন'), t('Write down what’s on your mind', 'যা মনে আছে লিখে ফেলুন'), () => context.go('/companion')),
        option(LucideIcons.listChecks, const Color(0xFFFFE9D9), _orange, t('Make today lighter', 'আজকের কাজ হালকা করুন'), t('Keep only 2 important tasks', 'শুধু ২টি জরুরি কাজ রাখি'), () => _rest(2)),
        Material(color: const Color(0xFFFFE9D9), borderRadius: BorderRadius.circular(20), child: InkWell(borderRadius: BorderRadius.circular(20), onTap: () => context.push('/mind/support'),
            child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), child: Row(children: [
              const Icon(LucideIcons.phone, size: 18, color: Color(0xFFD9601A)), gap12,
              Expanded(child: Tx(t('If you feel very low, call someone close or a helpline.', 'খুব খারাপ লাগলে কাছের কাউকে বা হেল্পলাইনে ফোন করুন।'), (ty) => ty.bodyS, color: const Color(0xFFB4501A))),
            ])))),
      ]);
  }
}
