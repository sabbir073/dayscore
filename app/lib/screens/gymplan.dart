// M48 (Master Part F.6): gym setup, the program, and the session with one tick box per set.
import '../ui/popup_host.dart';
import 'dart:async';
import '../ui/kit.dart';

const _places = [('HOME', 'Home only', 'শুধু বাসায়', LucideIcons.house), ('GYM', 'Gym', 'জিমে', LucideIcons.dumbbell), ('BOTH', 'Both', 'দুটোই', LucideIcons.repeat)];
const _levels = [('NEW', 'New', 'নতুন'), ('MID', 'Some experience', 'কিছুদিন করছি'), ('EXPERT', 'Experienced', 'অভিজ্ঞ')];
const _goals = [('LOSS', 'Lose weight', 'ওজন কমানো'), ('MUSCLE', 'Build muscle', 'পেশি বাড়ানো'), ('STRENGTH', 'Get stronger', 'শক্তি বাড়ানো'), ('FITNESS', 'Stay fit', 'ফিট থাকা')];
// 0 = Sunday, shown Saturday first.
const _week = [(6, 'Sat', 'শনি'), (0, 'Sun', 'রবি'), (1, 'Mon', 'সোম'), (2, 'Tue', 'মঙ্গল'), (3, 'Wed', 'বুধ'), (4, 'Thu', 'বৃহ'), (5, 'Fri', 'শুক্র')];

String _dur(dynamic unit, dynamic v) => unit == 'SEC' ? t('$v sec', '${n(v)} সেকেন্ড') : t('$v min', '${n(v)} মিনিট');
String _kg(num v) => v == v.roundToDouble() ? n(v.round()) : n(v);

class GymSetupScreen extends ConsumerStatefulWidget {
  const GymSetupScreen({super.key});
  @override
  ConsumerState<GymSetupScreen> createState() => _GymSetupState();
}

class _GymSetupState extends ConsumerState<GymSetupScreen> {
  String? place, level, goal, time;
  Set<int>? days;
  Set<String>? gear;
  int? travel;
  bool busy = false, edit = false;

  Future<void> _save(Map data) async {
    final p = data['program'] as Map?;
    setState(() => busy = true);
    dynamic r;
    await attempt(context, () async => r = await ref.api.put('/gym/program', {
          'place': place ?? p?['place'] ?? 'GYM', 'experience': level ?? p?['experience'] ?? 'NEW', 'goal': goal ?? p?['goal'] ?? 'FITNESS', 'time': time ?? p?['time'] ?? '18:30',
          'weekdays': (days ?? {...((p?['weekdays'] as List?) ?? const [6, 1, 3]).map((x) => (x as num).toInt())}).toList(), 'travelMin': travel ?? p?['travelMin'] ?? 30,
          'equipment': (gear ?? {...((p?['equipment'] as List?) ?? const []).map((x) => '$x')}).toList(),
        }));
    if (!mounted) return;
    setState(() { busy = false; if (r != null) edit = false; });
    if (r == null) return;
    ref.reload(['/gym/program', '/gym/session', '/tasks/today', '/home', '/loop/today']);
    ref.invalidate(getProvider('/gym/program'));
    if ((r as Map)['needsClearance'] == true) toast(context, t('Please check with your doctor before heavy training.', 'ভারী ব্যায়ামের আগে ডাক্তারের সাথে কথা বলে নিন।'), kind: ToastKind.info);
  }

  @override
  Widget build(BuildContext context) => Load('/gym/program', (d) {
        final data = d as Map, p = data['program'] as Map?;
        return p != null && !edit ? _program(context, data, p) : _form(context, data, p);
      });

  Widget _pick<T>(List<(T, String, String)> opts, T? cur, void Function(T) on) => Wrap(spacing: 8, runSpacing: 8, children: [
        for (final o in opts) Pill(t(o.$2, o.$3), selected: cur == o.$1, onTap: () => setState(() => on(o.$1))),
      ]);

  Widget _form(BuildContext context, Map data, Map? p) {
    final ds = context.ds;
    final pl = place ?? p?['place'] ?? 'GYM';
    final dd = days ?? {...((p?['weekdays'] as List?) ?? const [6, 1, 3]).map((x) => (x as num).toInt())};
    final gg = gear ?? {...((p?['equipment'] as List?) ?? const []).map((x) => '$x')};
    final tm = time ?? '${p?['time'] ?? '18:30'}';
    final tr = travel ?? num0(p?['travelMin'] ?? 30).toInt();
    final home = pl == 'HOME';
    final ok = home || (dd.length >= 2 && gg.isNotEmpty);
    return Screen(back: true, onBack: p != null && edit ? () => setState(() => edit = false) : null, title: t('Gym plan', 'জিম প্ল্যান'), sub: t('Tell me about your gym and I will write the program.', 'জিমের কথা বলুন, প্রোগ্রাম আমি সাজিয়ে দেব।'),
        bottom: [Btn(home ? t('Save', 'সেভ করুন') : t('Build my program', 'আমার প্রোগ্রাম বানাও'), busy: busy, onTap: ok ? () => _save(data) : null)], children: [
      Tx(t('Tell me about your gym and I will write the program.', 'জিমের কথা বলুন, প্রোগ্রাম আমি সাজিয়ে দেব।'), (ty) => ty.bodyM, color: ds.text2),
      Sec(t('Where do you exercise?', 'কোথায় ব্যায়াম করেন?')),
      Row(children: [
        for (final o in _places) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Box(color: pl == o.$1 ? ds.primarySoft : ds.surface, onTap: () => setState(() => place = o.$1),
            child: Column(children: [Icon(o.$4, color: pl == o.$1 ? ds.brand : ds.text2), gap8, Tx(t(o.$2, o.$3), (ty) => ty.bodyS, align: TextAlign.center)])))),
      ]),
      if (home) NoteCard(t('Home only', 'শুধু বাসায়'), t('Gym screens stay hidden. Your home workouts continue as before.', 'জিমের স্ক্রিন লুকানো থাকবে। বাসার ব্যায়াম আগের মতোই চলবে।'), icon: LucideIcons.house),
      if (!home) ...[
        Sec(t('Which days?', 'কোন কোন দিন?')),
        Row(children: [
          for (final w in _week) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 2), child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () => setState(() { final s = {...dd}; s.contains(w.$1) ? s.remove(w.$1) : (s.length < 6 ? s.add(w.$1) : null); days = s; }),
              child: Container(height: 48, alignment: Alignment.center, decoration: BoxDecoration(color: dd.contains(w.$1) ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(14)), child: Tx(t(w.$2, w.$3), (ty) => ty.caption, color: dd.contains(w.$1) ? Colors.white : ds.text))))),
        ]),
        if (dd.length < 2) Tx(t('Pick at least 2 days.', 'অন্তত ২ দিন বেছে নিন।'), (ty) => ty.caption, color: Ds.warning),
        Row(children: [
          Expanded(child: Box(onTap: () async { final r = await pickTime(context, tm); if (r != null) setState(() => time = r); }, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Gym time', 'জিমের সময়'), (ty) => ty.caption, color: ds.text2), gap4, Tx(clock(tm), (ty) => ty.titleS)]))), gap12,
          Expanded(child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Travel time', 'যেতে সময়'), (ty) => ty.caption, color: ds.text2), gap4,
            Row(children: [
              Expanded(child: Tx(t('$tr min', '${n(tr)} মিনিট'), (ty) => ty.titleS)),
              InkWell(onTap: () => setState(() => travel = (tr - 5).clamp(0, 120)), child: Icon(LucideIcons.circleMinus, color: ds.text2)), gap8,
              InkWell(onTap: () => setState(() => travel = (tr + 5).clamp(0, 120)), child: Icon(LucideIcons.circlePlus, color: ds.brand)),
            ])]))),
        ]),
        Sec(t('Your experience', 'অভিজ্ঞতা')), _pick(_levels, level ?? '${p?['experience'] ?? 'NEW'}', (v) => level = v),
        Sec(t('Your goal', 'লক্ষ্য')), _pick(_goals, goal ?? '${p?['goal'] ?? 'FITNESS'}', (v) => goal = v),
        Sec(t('What does your gym have?', 'আপনার জিমে কী কী আছে?')),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final q in (data['equipment'] as List)) Pill(lx(q['label']), selected: gg.contains(q['key']), icon: gg.contains(q['key']) ? LucideIcons.check : null,
              onTap: () => setState(() { final s = {...gg}; s.contains(q['key']) ? s.remove(q['key']) : s.add('${q['key']}'); gear = s; })),
        ]),
        if (gg.isEmpty) Tx(t('Tick what you see in your gym.', 'জিমে যা যা দেখেন সেগুলোতে টিক দিন।'), (ty) => ty.caption, color: ds.text2),
      ],
    ]);
  }

  Widget _program(BuildContext context, Map data, Map p) {
    final ds = context.ds;
    final plan = (p['plan'] as List).cast<Map>();
    final wd = ((p['weekdays'] as List?) ?? const []).map((x) => (x as num).toInt()).toList();
    final home = p['place'] == 'HOME';
    String dayName(int i) { if (i >= wd.length) return ''; final w = _week.firstWhere((x) => x.$1 == wd[i]); return t(w.$2, w.$3); }
    return Screen(back: true, title: t('Gym plan', 'জিম প্ল্যান'), sub: home ? t('Home only', 'শুধু বাসায়') : t('${wd.length} days a week · ${clock('${p['time']}')}', 'সপ্তাহে ${n(wd.length)} দিন · ${clock('${p['time']}')}'),
        actionIcon: LucideIcons.settings2, onAction: () => setState(() => edit = true),
        bottom: home ? null : [Btn(t("Open today's session", 'আজকের সেশন খুলুন'), icon: LucideIcons.play, onTap: () => context.push('/gym/session'))], children: [
      if (home) Empty(t('Gym plan is off', 'জিম প্ল্যান বন্ধ'), t('You chose home only. Tap the settings icon to add a gym.', 'আপনি শুধু বাসা বেছেছেন। জিম যোগ করতে উপরের সেটিংস আইকনে চাপুন।'), icon: LucideIcons.house),
      if (!home) Tx(t('${wd.length} days a week · ${clock('${p['time']}')}', 'সপ্তাহে ${n(wd.length)} দিন · ${clock('${p['time']}')}'), (ty) => ty.bodyM, color: ds.text2),
      if (!home) Box(color: ds.warningSoft, shadow: false, child: Row(children: [const Icon(LucideIcons.triangleAlert, size: 18, color: Ds.warning), gap8, Expanded(child: Tx(lx(data['stop']), (ty) => ty.bodyS))])),
      for (final (i, d) in plan.indexed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBadge(LucideIcons.dumbbell, bg: ds.primarySoft), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(d['title']), (ty) => ty.titleS), Tx([dayName(i), t('${d['minutes']} min', '${n(d['minutes'])} মিনিট')].where((x) => x.isNotEmpty).join(' · '), (ty) => ty.caption, color: ds.text2)])),
          Btn(t('Start', 'শুরু'), kind: BtnKind.soft, wide: false, onTap: () => context.push('/gym/session?start=${d['key']}')),
        ]),
        for (final x in (d['items'] as List)) Padding(padding: const EdgeInsets.only(top: 10), child: Row(children: [
          Expanded(child: Tx(lx(x['name']), (ty) => ty.bodyM)),
          Tx(x['unit'] == 'REPS' ? '${n(x['sets'])} × ${n(x['reps'])}' : x['unit'] == 'SEC' ? '${n(x['sets'])} × ${_dur('SEC', x['reps'])}' : _dur(x['unit'], x['reps']), (ty) => ty.bodyS, color: ds.text2),
        ])),
      ])),
      if (!home) Btn(t('Gym log and best lifts', 'জিম লগ ও সেরা ওজন'), kind: BtnKind.text, onTap: () => context.push('/gym')),
    ]);
  }
}

class GymSessionScreen extends ConsumerStatefulWidget {
  const GymSessionScreen({super.key, this.start});
  final String? start;
  @override
  ConsumerState<GymSessionScreen> createState() => _GymSessionState();
}

class _GymSessionState extends ConsumerState<GymSessionScreen> {
  Map? data, session;
  Object? error;
  bool busy = false;
  int rest = 0, restOf = 0, open = 0, waiting = 0;
  Timer? timer;

  @override
  void initState() { super.initState(); _load(widget.start); }
  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  Future<void> _load([String? start]) async {
    try {
      final r = await ref.api.get('/gym/session${start == null ? '' : '?start=$start'}') as Map;
      if (!mounted) return;
      setState(() { data = r; session = r['session'] as Map?; error = null; open = _firstOpen(); });
    } catch (e) { if (mounted) setState(() => error = e); }
  }

  List<Map> get items => ((session?['items'] as List?) ?? const []).cast<Map>();
  int _firstOpen() { final i = items.indexWhere((x) => x['skipped'] != true && (x['sets'] as List).any((s) => s['done'] != true)); return i < 0 ? 0 : i; }

  void _rest(int sec) {
    timer?.cancel();
    setState(() { rest = sec; restOf = sec; });
    timer = Timer.periodic(const Duration(seconds: 1), (tm) { if (!mounted) return tm.cancel(); setState(() => rest--); if (rest <= 0) tm.cancel(); });
  }

  /// Ticks are shown at once and sent in the background; with no connection they wait in the app's queue.
  Future<void> _set(Map it, int index, {bool? done, int? reps, double? kg}) async {
    final sets = it['sets'] as List;
    setState(() {
      final s = sets[index] as Map;
      if (done != null) s['done'] = done;
      if (reps != null) s['reps'] = reps;
      if (kg != null) { s['kg'] = kg; if (index == 0) for (final x in sets.skip(1)) { if (x['done'] != true) x['kg'] = kg; } }
      it['skipped'] = false;
      final all = items.fold<int>(0, (m, i) => m + (i['sets'] as List).length), dn = items.fold<int>(0, (m, i) => m + (i['skipped'] == true ? 0 : (i['sets'] as List).where((x) => x['done'] == true).length));
      session!['progress'] = {'done': dn, 'total': all};
    });
    if (done == true) { _rest(num0(it['restSec'] ?? 60).toInt()); if (sets.every((s) => s['done'] == true)) setState(() => open = _firstOpen()); }
    try {
      final r = await ref.api.sendOrQueue('POST', '/gym/session/${session!['id']}/set', {'slug': it['slug'], 'index': index, 'done': ?done, 'reps': ?reps, 'kg': ?kg});
      if (r == null && mounted) setState(() => waiting++);
    } catch (_) { if (mounted) toast(context, t('Could not save that set. Please tap again.', 'সেটটি সেভ হয়নি। আবার চাপুন।'), kind: ToastKind.error); }
  }

  Future<void> _act(String what, Map body) async {
    if (busy) return;
    setState(() => busy = true);
    dynamic r;
    await attempt(context, () async => r = await ref.api.post('/gym/session/${session!['id']}/$what', body));
    if (!mounted) return;
    setState(() { busy = false; if (r is Map) { session = r; if (what != 'finish') open = open.clamp(0, items.length - 1); } });
    if (r is Map && what == 'finish') { popupEvent('gym_done'); timer?.cancel(); setState(() => rest = 0); ref.reload(['/tasks/today', '/home', '/loop/today', '/gym/logs']); }
  }

  void _edit(Map it, int index) {
    final s = (it['sets'] as List)[index] as Map;
    var reps = num0(s['reps']).toInt();
    var kg = num0(s['kg']).toDouble();
    Widget step(String label, String value, VoidCallback minus, VoidCallback plus) => Row(children: [
          Expanded(child: Tx(label, (ty) => ty.bodyM)),
          CircleBtn(LucideIcons.minus, onTap: minus, label: t('Less', 'কম')), SizedBox(width: 84, child: Tx(value, (ty) => ty.titleM, align: TextAlign.center)), CircleBtn(LucideIcons.plus, onTap: plus, filled: true, label: t('More', 'বেশি')),
        ]);
    sheet(context, title: t('Set ${index + 1}', 'সেট ${n(index + 1)}'), (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, children: [
          if (it['unit'] == 'REPS') step(t('Weight', 'ওজন'), t('${_kg(kg)} kg', '${_kg(kg)} কেজি'), () => set(() => kg = (kg - 2.5).clamp(0, 500)), () => set(() => kg = (kg + 2.5).clamp(0, 500))),
          gap12,
          step(it['unit'] == 'REPS' ? t('Reps', 'বার') : it['unit'] == 'SEC' ? t('Seconds', 'সেকেন্ড') : t('Minutes', 'মিনিট'), n(reps), () => set(() => reps = (reps - (it['unit'] == 'SEC' ? 5 : 1)).clamp(0, 999)), () => set(() => reps = (reps + (it['unit'] == 'SEC' ? 5 : 1)).clamp(0, 999))),
          gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () { Navigator.pop(c); _set(it, index, reps: reps, kg: it['unit'] == 'REPS' ? kg : null); }),
        ])));
  }

  void _skip(Map it) => sheet(context, title: t('Skip this exercise?', 'এই ব্যায়াম বাদ দেবেন?'), (c) => Column(mainAxisSize: MainAxisSize.min, children: [
        for (final r in [('PAIN', 'It hurts', 'ব্যথা লাগছে'), ('BUSY', 'Machine is busy', 'মেশিন খালি নেই'), ('TIME', 'No time today', 'আজ সময় নেই'), ('TIRED', 'Too tired', 'খুব ক্লান্ত')])
          Padding(padding: const EdgeInsets.only(bottom: 8), child: Btn(t(r.$2, r.$3), kind: BtnKind.secondary, onTap: () { Navigator.pop(c); _act('skip', {'slug': it['slug'], 'reason': r.$1}); })),
      ]));

  void _stop() => sheet(context, title: t('Stop the session?', 'সেশন থামাবেন?'), (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(lx(session?['stop']), (ty) => ty.bodyM), gap16,
        Btn(t('I do not feel well, stop now', 'শরীর খারাপ লাগছে, এখনই থামাও'), kind: BtnKind.danger, onTap: () { Navigator.pop(c); _act('finish', {'stopped': 'UNWELL'}); }), gap8,
        Btn(t('Finish with what I did', 'যতটুকু হয়েছে তাতেই শেষ'), kind: BtnKind.secondary, onTap: () { Navigator.pop(c); _act('finish', {}); }), gap8,
        Btn(t('Keep going', 'চালিয়ে যাই'), kind: BtnKind.text, onTap: () => Navigator.pop(c)),
      ]));

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final d = data;
    if (d == null) return Screen(back: true, title: t('Gym session', 'জিম সেশন'), children: [error == null ? const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator())) : Empty(t('Could not open the session', 'সেশন খোলা গেল না'), t('Check the connection and try again.', 'সংযোগ দেখে আবার চেষ্টা করুন।'), icon: LucideIcons.wifiOff), if (error != null) Btn(t('Try again', 'আবার চেষ্টা'), onTap: () => _load(widget.start))]);
    if (d['gym'] != true) {
      return Screen(back: true, title: t('Gym session', 'জিম সেশন'), children: [
        Empty(t('No gym plan yet', 'এখনো জিম প্ল্যান নেই'), t('Tell me your gym days and equipment and I will write the program.', 'জিমের দিন আর যন্ত্রপাতি জানালে প্রোগ্রাম সাজিয়ে দেব।'), icon: LucideIcons.dumbbell),
        Btn(t('Set up gym plan', 'জিম প্ল্যান সাজান'), onTap: () => context.pushReplacement('/gym/setup')),
      ]);
    }
    final s = session;
    if (s == null) {
      return Screen(back: true, title: t('Rest day', 'আজ বিশ্রামের দিন'), children: [
        Tx(t('Muscles grow while you rest. You can still train if you want.', 'বিশ্রামেই পেশি তৈরি হয়। চাইলে আজও করতে পারেন।'), (ty) => ty.bodyM, color: ds.text2),
        for (final x in (d['days'] as List? ?? const [])) Box(onTap: () { setState(() => data = null); _load('${x['key']}'); }, child: Row(children: [
          IconBadge(LucideIcons.dumbbell, bg: ds.primarySoft), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(x['title']), (ty) => ty.titleS), Tx(t('${x['minutes']} min', '${n(x['minutes'])} মিনিট'), (ty) => ty.caption, color: ds.text2)])),
          Icon(LucideIcons.play, color: ds.brand),
        ])),
      ]);
    }
    if (s['status'] == 'DONE') return _summary(context, s);
    final pr = s['progress'] as Map;
    final total = num0(pr['total']).toInt(), done = num0(pr['done']).toInt();
    return Screen(back: true, title: lx(s['title']), sub: t('$done of $total sets done', '${n(total)}টির মধ্যে ${n(done)}টি সেট শেষ'), actionIcon: LucideIcons.octagonX, onAction: _stop,
        bottom: [
          if (rest > 0) Padding(padding: const EdgeInsets.only(bottom: 10), child: Box(color: ds.infoSoft, shadow: false, child: Row(children: [
            const Icon(LucideIcons.timer, color: Ds.info), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Tx(t('Rest ${rest ~/ 60}:${(rest % 60).toString().padLeft(2, '0')}', 'বিশ্রাম ${n(rest ~/ 60)}:${n(rest % 60).padLeft(2, n(0))}'), (ty) => ty.titleS), gap4, Bar(restOf == 0 ? 0 : 1 - rest / restOf, color: Ds.info, h: 4)])),
            gap8, Btn(t('+30 s', '+৩০ সে'), kind: BtnKind.text, wide: false, onTap: () => setState(() { rest += 30; restOf += 30; })),
            Btn(t('Skip', 'বাদ'), kind: BtnKind.text, wide: false, onTap: () { timer?.cancel(); setState(() => rest = 0); }),
          ]))),
          Btn(done >= total ? t('Finish session', 'সেশন শেষ করুন') : t('Finish early', 'আগেই শেষ করুন'), busy: busy, kind: done >= total ? BtnKind.primary : BtnKind.secondary, onTap: () => done >= total ? _act('finish', {}) : _stop()),
        ], children: [
      Row(children: [Expanded(child: Bar(total == 0 ? 0 : done / total, color: ds.primary, h: 8)), gap12, Tx(t('$done of $total sets', '${n(done)}/${n(total)} সেট'), (ty) => ty.bodyS, color: ds.text2)]),
      if (waiting > 0) Box(color: ds.warningSoft, shadow: false, child: Row(children: [const Icon(LucideIcons.wifiOff, size: 18, color: Ds.warning), gap8, Expanded(child: Tx(t('No connection. Your ticks are saved on the phone and will sync later.', 'সংযোগ নেই। টিকগুলো ফোনে রাখা আছে, পরে সিঙ্ক হবে।'), (ty) => ty.bodyS))])),
      NoteCard(t('Warm up first', 'আগে ওয়ার্ম-আপ'), lx(s['warmup']), icon: LucideIcons.flame),
      for (final (i, it) in items.indexed) _exercise(context, it, i),
      NoteCard(t('Cool down', 'শেষে কুল-ডাউন'), lx(s['cooldown']), icon: LucideIcons.wind),
      Box(color: ds.warningSoft, shadow: false, child: Row(children: [const Icon(LucideIcons.triangleAlert, size: 18, color: Ds.warning), gap8, Expanded(child: Tx(lx(s['stop']), (ty) => ty.bodyS))])),
    ]);
  }

  Widget _exercise(BuildContext context, Map it, int i) {
    final ds = context.ds;
    final sets = (it['sets'] as List).cast<Map>();
    final skipped = it['skipped'] == true;
    final all = sets.every((s) => s['done'] == true);
    final reps = it['unit'] == 'REPS';
    final isOpen = open == i;
    return Box(color: skipped ? ds.track : ds.surface, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      InkWell(onTap: () => setState(() => open = isOpen ? -1 : i), child: Row(children: [
        IconBadge(all ? LucideIcons.check : LucideIcons.dumbbell, bg: all ? ds.successSoft : ds.primarySoft), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(it['name']), (ty) => ty.titleS),
          Tx(skipped ? t('Skipped', 'বাদ দেওয়া হয়েছে') : reps ? t('${sets.length} sets × ${it['targetReps']} · rest ${it['restSec']} s', '${n(sets.length)} সেট × ${n(it['targetReps'])} · বিশ্রাম ${n(it['restSec'])} সে') : it['unit'] == 'SEC' ? '${n(sets.length)} × ${_dur('SEC', it['targetReps'])}' : _dur(it['unit'], it['targetReps']), (ty) => ty.caption, color: ds.text2),
        ])),
        Icon(isOpen ? LucideIcons.chevronUp : LucideIcons.chevronDown, color: ds.text2),
      ])),
      if (isOpen) ...[
        if (lx(it['note']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Tx(lx(it['note']), (ty) => ty.bodyS, color: it['findWeight'] == true ? Ds.info : ds.text2)),
        for (final c in ((it['cues'] as List?) ?? const []).take(2)) Padding(padding: const EdgeInsets.only(top: 6), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.dot, size: 16, color: ds.text2), Expanded(child: Tx(lx(c), (ty) => ty.bodyS, color: ds.text2))])),
        gap8,
        for (final (k, s) in sets.indexed) Padding(padding: const EdgeInsets.only(top: 8), child: Row(children: [
          SizedBox(width: 56, child: Tx(t('Set ${k + 1}', 'সেট ${n(k + 1)}'), (ty) => ty.bodyS, color: ds.text2)),
          Expanded(child: InkWell(borderRadius: BorderRadius.circular(12), onTap: () => _edit(it, k), child: Container(height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: ds.canvas, borderRadius: BorderRadius.circular(12)),
              child: Tx(reps ? (num0(s['kg']) > 0 ? t('${_kg(num0(s['kg']))} kg × ${s['reps']}', '${_kg(num0(s['kg']))} কেজি × ${n(s['reps'])}') : t('${s['reps']} reps', '${n(s['reps'])} বার')) : _dur(it['unit'], s['reps']), (ty) => ty.bodyM)))),
          gap12,
          Semantics(button: true, checked: s['done'] == true, label: t('Set ${k + 1} done', 'সেট ${n(k + 1)} শেষ'), child: InkWell(customBorder: const CircleBorder(), onTap: () => _set(it, k, done: s['done'] != true),
              child: Container(width: 44, height: 44, decoration: BoxDecoration(shape: BoxShape.circle, color: s['done'] == true ? Ds.success : ds.surface, border: Border.all(color: s['done'] == true ? Ds.success : ds.border, width: 2)),
                  child: s['done'] == true ? const Icon(LucideIcons.check, color: Colors.white, size: 22) : null))),
        ])),
        gap8,
        Row(children: [
          if (reps) Expanded(child: Btn(t('Machine busy', 'মেশিন খালি নেই'), kind: BtnKind.text, icon: LucideIcons.repeat, onTap: busy ? null : () => _act('swap', {'slug': it['slug']}))),
          Expanded(child: Btn(t('Skip', 'বাদ দিন'), kind: BtnKind.text, icon: LucideIcons.skipForward, onTap: busy ? null : () => _skip(it))),
        ]),
      ],
    ]));
  }

  Widget _summary(BuildContext context, Map s) {
    final ds = context.ds;
    final sum = (s['summary'] as Map?) ?? const {};
    final names = (s['names'] as Map?) ?? const {};
    final bests = ((sum['bests'] as List?) ?? const []);
    Widget stat(String v, String label) => Expanded(child: Column(children: [Tx(v, (ty) => ty.titleL), gap4, Tx(label, (ty) => ty.caption, color: ds.text2, align: TextAlign.center)]));
    return Screen(back: true, title: t('Session done', 'সেশন শেষ'), sub: lx(s['title']), bottom: [Btn(t('Done', 'ঠিক আছে'), onTap: () => context.canPop() ? context.pop() : context.go('/home'))], children: [
      Center(child: Companion(mood: sum['stopped'] != null ? 'calm' : 'cheer', size: 120)),
      Tx(lx(sum['line']), (ty) => ty.titleS, align: TextAlign.center),
      Box(child: Row(children: [
        stat(n(sum['minutes'] ?? 0), t('minutes', 'মিনিট')),
        stat('${n(sum['sets'] ?? 0)}/${n(sum['totalSets'] ?? 0)}', t('sets', 'সেট')),
        stat(n(sum['volumeKg'] ?? 0), t('kg lifted', 'কেজি তোলা')),
      ])),
      if (bests.isNotEmpty) Box(color: ds.successSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [const Icon(LucideIcons.trophy, color: Ds.success), gap8, Tx(t('New personal best', 'নতুন সেরা'), (ty) => ty.titleS)]),
        for (final b in bests) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(lx(names[b]).isEmpty ? '$b' : lx(names[b]), (ty) => ty.bodyM)),
      ])),
      if (sum['stopped'] != null) NoteCard(t('Take care', 'যত্ন নিন'), lx(s['stop']), icon: LucideIcons.heartPulse, color: ds.warningSoft),
    ]);
  }
}

/// Fitness hub card: set up the gym plan, or open today's session. Hidden for people who train at home only.
class GymEntry extends ConsumerWidget {
  const GymEntry({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/gym/program', (d) {
        final p = (d as Map)['program'] as Map?;
        if (p != null && p['place'] == 'HOME') return const SizedBox.shrink();
        return Padding(padding: const EdgeInsets.only(top: 14), child: NoteCard(
            p == null ? t('Going to a gym?', 'জিমে যান?') : t('Gym plan', 'জিম প্ল্যান'),
            p == null ? t('Tell me your days and equipment. I will write the program and count every set.', 'দিন আর যন্ত্রপাতি জানান। প্রোগ্রাম সাজিয়ে দেব, প্রতিটি সেট গুনে রাখব।') : t("Open today's session or see the week.", 'আজকের সেশন খুলুন বা সপ্তাহের প্ল্যান দেখুন।'),
            icon: LucideIcons.bicepsFlexed, onTap: () => context.push('/gym/setup')));
      }, bare: true);
}
