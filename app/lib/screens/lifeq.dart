import '../ui/kit.dart';

/// Master Prompt Part B.2 screens 7-19: the life questions. Every question, option and show-if rule comes from admin
/// (GET /onboarding/questions), each answer saves at once, changing an answer re-checks which questions follow, and
/// anything that is not required can wait ("পরে বলব").
class LifeQuestions extends ConsumerStatefulWidget {
  const LifeQuestions({super.key, required this.onDone, this.onBack, this.review = false});
  final VoidCallback onDone;
  /// true opens at the first question even when all are answered (to change answers later).
  final bool review;
  final VoidCallback? onBack;
  @override
  ConsumerState<LifeQuestions> createState() => _LifeQuestionsState();
}

const _chapters = {
  'about': ('About you', 'আপনার কথা'), 'family': ('Family', 'পরিবার'), 'work': ('Work', 'কাজ'), 'health': ('Health', 'স্বাস্থ্য'),
  'food': ('Food', 'খাবার'), 'sleep': ('Sleep and phone', 'ঘুম ও ফোন'), 'story': ('Your day', 'আপনার দিন'),
};

class _LifeQuestionsState extends ConsumerState<LifeQuestions> {
  List<Map> qs = const [];
  bool loading = true, busy = false;
  int at = 0;
  dynamic draft;
  /// Screen 18: times the AI read from the day story, waiting for the person to confirm.
  Map<String, String?>? storyTimes;

  List<Map> get shown => [for (final q in qs) if (q['show'] == true) q];
  Map? get q => at < shown.length ? shown[at] : null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      qs = ((await ref.api.get('/onboarding/questions')) as List).cast<Map>();
    } catch (_) {
      qs = const [];
    }
    if (!mounted) return;
    // Resume at the first question without an answer (B.1: stop and continue on any device).
    final i = shown.indexWhere((x) => x['answer'] == null && x['skipped'] != true);
    setState(() { loading = false; });
    if (shown.isEmpty || (i < 0 && !widget.review)) return widget.onDone();
    _go(i < 0 ? 0 : i);
  }

  dynamic _copy(dynamic v) => v is Map ? {for (final e in v.entries) e.key: _copy(e.value)} : v is List ? [for (final x in v) _copy(x)] : v;

  void _go(int i) {
    if (i >= shown.length) return widget.onDone();
    if (i < 0) return widget.onBack?.call();
    final x = shown[i];
    var v = _copy(x['answer']);
    v ??= switch (x['type']) {
      'CHILDREN' || 'MEDICINES' || 'CONDITIONS' || 'MULTI' => <dynamic>[],
      'TIMES' => {for (final o in (x['options'] as List? ?? const [])) o['v']: _defaultTime(o['v'])},
      'BODY' || 'EYES' => <String, dynamic>{},
      _ => null,
    };
    setState(() { at = i; draft = v; storyTimes = null; });
  }

  String _defaultTime(String k) => const {'workStart': '09:00', 'workEnd': '17:00', 'breakfastTime': '07:30', 'lunchTime': '13:30', 'dinnerTime': '21:00', 'wakeTime': '06:00', 'sleepTime': '23:00'}[k] ?? '08:00';

  bool get _ready {
    final x = q;
    if (x == null) return false;
    return switch (x['type']) {
      'MULTI' => (draft as List).isNotEmpty,
      'CHILDREN' || 'MEDICINES' || 'CONDITIONS' || 'TIMES' => true,
      'BODY' => (draft as Map)['heightCm'] != null || (draft as Map)['weightKg'] != null,
      'EYES' => (draft as Map)['glasses'] != null,
      'STORY' => '${draft ?? ''}'.trim().length >= 10,
      _ => draft != null && '$draft'.isNotEmpty,
    };
  }

  Future<void> _put(String key, Map body) async {
    final r = await ref.api.put('/onboarding/answers/$key', body) as List;
    qs = r.cast<Map>();
  }

  Future<void> _save({bool skip = false}) async {
    final x = q!;
    final key = x['key'] as String;
    if (!skip && x['type'] == 'STORY' && storyTimes == null) return _readStory();
    setState(() => busy = true);
    final ok = await attempt(context, () async {
      if (x['type'] == 'STORY' && !skip) {
        final t = {for (final e in storyTimes!.entries) if (e.value != null) e.key: e.value};
        if (t.isNotEmpty) await _put('storyTimes', {'value': t});
      } else {
        await _put(key, skip ? {'skipped': true} : {'value': _clean(x['type'], draft)});
      }
    });
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) _go(shown.indexWhere((y) => y['key'] == key) + 1);
  }

  /// Drops empty rows so a half-filled child or medicine is not saved.
  dynamic _clean(String type, dynamic v) => switch (type) {
        'MEDICINES' => [for (final m in v as List) if ('${m['name'] ?? ''}'.trim().isNotEmpty) m],
        _ => v,
      };

  /// Screen 18: the AI pulls the times out of the person's own words, then asks them to confirm.
  Future<void> _readStory() async {
    setState(() => busy = true);
    Map? r;
    final ok = await attempt(context, () async { r = await ref.api.post('/onboarding/story', {'text': '$draft'.trim()}) as Map; });
    if (!mounted) return;
    setState(() {
      busy = false;
      if (ok) storyTimes = {for (final e in ((r!['times'] as Map?) ?? const {}).entries) '${e.key}': e.value as String?};
    });
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final x = q;
    if (loading || x == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final chapters = <String>[];
    for (final y in shown) { if (!chapters.contains(y['chapter'])) chapters.add(y['chapter']); }
    final ci = chapters.indexOf(x['chapter']);
    final inChapter = [for (final y in shown) if (y['chapter'] == x['chapter']) y];
    final frac = (inChapter.indexOf(x) + 1) / inChapter.length;
    final ch = _chapters[x['chapter']];

    final top = SizedBox(height: 56, child: Row(children: [
      CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.surface, onTap: () => storyTimes != null ? setState(() => storyTimes = null) : _go(at - 1)), gap12,
      Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          for (var i = 0; i < chapters.length; i++) Expanded(child: Container(height: 6, margin: const EdgeInsets.symmetric(horizontal: 2), clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(color: ds.track, borderRadius: BorderRadius.circular(3)),
              child: FractionallySizedBox(alignment: Alignment.centerLeft, widthFactor: i < ci ? 1 : i == ci ? frac : 0, child: Container(color: ds.primary)))),
        ]),
        gap4,
        Tx(ch == null ? '' : t('${ch.$1} · ${ci + 1} of ${chapters.length}', '${ch.$2} · ${n(ci + 1)}/${n(chapters.length)}'), (ty) => ty.caption, color: ds.text2),
      ])),
    ]));

    final head = <Widget>[
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Companion(mood: x['type'] == 'CONSENT' ? 'calm' : busy ? 'think' : 'wave', size: 84), gap12,
        if (x['line'] != null) Expanded(child: Container(padding: const EdgeInsets.all(12), margin: const EdgeInsets.only(bottom: 18),
            decoration: BoxDecoration(color: ds.primarySoft, borderRadius: const BorderRadius.only(topLeft: Radius.circular(16), topRight: Radius.circular(16), bottomRight: Radius.circular(16), bottomLeft: Radius.circular(4))),
            child: Tx(lx(x['line']), (ty) => ty.bodyS))),
      ]),
      Tx(lx(x['text']), (ty) => ty.h2.copyWith(fontSize: 26)),
      if (x['help'] != null) Tx(lx(x['help']), (ty) => ty.caption, color: ds.text2),
    ];

    final bottom = <Widget>[
      Btn(x['type'] == 'STORY' && storyTimes == null ? t('Read my day', 'আমার দিন পড়ো') : t('Next', 'পরের ধাপ'), busy: busy, onTap: _ready ? _save : null),
      if (x['required'] != true) Btn(t('Tell later', 'পরে বলব'), kind: BtnKind.text, onTap: busy ? null : () => _save(skip: true)),
    ];
    return Screen(top: top, bottom: bottom, children: [...head, ..._body(context, x)]);
  }

  void _set(dynamic v) => setState(() => draft = v);

  List<Widget> _body(BuildContext context, Map x) {
    final ds = context.ds;
    final opts = (x['options'] as List? ?? const []).cast<Map>();
    switch (x['type']) {
      case 'DATE':
        final d = parseDay(draft);
        final now = DateTime.now();
        final dob = x['key'] == 'dob';
        return [
          Box(border: ds.border, onTap: () async {
            final v = await showDatePicker(context: context, initialDate: d ?? (dob ? DateTime(now.year - 28) : now),
                firstDate: dob ? DateTime(now.year - 100) : DateTime(now.year - 1), lastDate: dob ? now : DateTime(now.year + 1), initialEntryMode: DatePickerEntryMode.calendar);
            if (v != null) _set(ymd(v));
          }, child: Row(children: [
            Icon(LucideIcons.calendar, color: ds.primary), gap12,
            Expanded(child: Tx(d == null ? t('Pick a date', 'তারিখ বেছে নিন') : '${n(d.day)} ${monthName(d.month)} ${n(d.year)}', (ty) => ty.titleM)),
            if (dob && d != null) Tx(t('${_age(d)} years', '${n(_age(d))} বছর'), (ty) => ty.label, color: ds.text2),
          ])),
          if (dob && d != null && _age(d) < 13) NoteCard(t('DayScore is for 13 and over', 'DayScore ১৩ বছর বা বেশি বয়সীদের জন্য'), t('A parent can add a child from Family.', 'বাবা-মা Family থেকে সন্তান যোগ করতে পারেন।'), icon: LucideIcons.info),
        ];
      case 'SINGLE':
        return [for (final o in opts) SelectCard(lx(o), icon: o['icon'] == null ? null : ic(o['icon']), selected: '$draft' == '${o['v']}', onTap: () => _set(o['v']))];
      case 'CONSENT':
        return [
          for (final (ic0, a, b) in [(LucideIcons.lock, 'Only you see it', 'শুধু আপনি দেখবেন'), (LucideIcons.users, 'Family sees it only if you choose', 'পরিবার দেখবে কেবল আপনি চাইলে'), (LucideIcons.stethoscope, 'This app is not a doctor', 'এই অ্যাপ ডাক্তার নয়')])
            Row(children: [IconBadge(ic0, size: 36), gap12, Expanded(child: Tx(t(a, b), (ty) => ty.bodyM))]),
          for (final o in opts) SelectCard(lx(o), selected: draft == (o['v'] == 'YES'), onTap: () => _set(o['v'] == 'YES')),
        ];
      case 'MULTI':
      case 'CONDITIONS':
        final list = (draft as List).map((e) => '$e').toList();
        const solo = {'NONE', 'ALONE', 'SKIP'};
        void flip(String v) {
          final next = [...list];
          if (next.contains(v)) {
            next.remove(v);
          } else {
            if (solo.contains(v)) next.clear();
            next.removeWhere(solo.contains);
            next.add(v);
          }
          _set(next);
        }
        return [
          Wrap(spacing: 8, runSpacing: 8, children: [
            if (x['type'] == 'CONDITIONS') Pill(t('None', 'নেই'), selected: list.isEmpty, onTap: () => _set(<dynamic>[])),
            for (final o in opts) Pill(lx(o), icon: o['icon'] == null ? null : ic(o['icon']), selected: list.contains('${o['v']}'), onTap: () => flip('${o['v']}')),
          ]),
          if (x['type'] == 'CONDITIONS' && list.isNotEmpty) Tx(t('Your doctor’s advice always comes first.', 'সবসময় ডাক্তারের পরামর্শ আগে।'), (ty) => ty.caption, color: ds.text2),
        ];
      case 'TIMES':
        final m = draft as Map;
        return [Group([
          for (final o in opts) RowTile(lx(o), icon: LucideIcons.clock, trail: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(999)), child: Tx(clock(m[o['v']]), (ty) => ty.label)), onTap: () async {
            final v = await pickTime(context, m[o['v']]);
            if (v != null) _set({...m, o['v']: v});
          }),
        ])];
      case 'BODY':
        final m = draft as Map;
        final waistIn = m['waistCm'] == null ? null : ((m['waistCm'] as num) / 2.54).round();
        return [
          Row(children: [
            Expanded(child: _Num(t('Height (cm)', 'উচ্চতা (সেমি)'), m['heightCm'], (v) => _set({...m, 'heightCm': v}))), gap12,
            Expanded(child: _Num(t('Weight (kg)', 'ওজন (কেজি)'), m['weightKg'], (v) => _set({...m, 'weightKg': v}))),
          ]),
          _Num(t('Belly size (inches)', 'পেটের মাপ (ইঞ্চি)'), waistIn, (v) => _set({...m, 'waistCm': v == null ? null : (v * 2.54).roundToDouble()})),
          Sec(t('How active is your day?', 'দিনে কতটা চলাফেরা করেন?')),
          for (final o in opts) SelectCard(lx(o), selected: m['activity'] == o['v'], onTap: () => _set({...m, 'activity': o['v']})),
        ];
      case 'EYES':
        final m = draft as Map;
        return [
          Row(children: [
            Expanded(child: ChoiceTile(t('Yes', 'হ্যাঁ'), selected: m['glasses'] == true, onTap: () => _set({...m, 'glasses': true}))), gap12,
            Expanded(child: ChoiceTile(t('No', 'না'), selected: m['glasses'] == false, onTap: () => _set({'glasses': false}))),
          ]),
          if (m['glasses'] == true) ...[
            Sec(t('Power, if you know it', 'পাওয়ার, জানা থাকলে'), sub: t('From your prescription (SPH)', 'প্রেসক্রিপশন থেকে (SPH)')),
            Row(children: [
              Expanded(child: _Num(t('Right eye', 'ডান চোখ'), m['rightSph'], (v) => _set({...m, 'rightSph': v}), signed: true)), gap12,
              Expanded(child: _Num(t('Left eye', 'বাম চোখ'), m['leftSph'], (v) => _set({...m, 'leftSph': v}), signed: true)),
            ]),
            Box(border: ds.border, onTap: () async {
              final now = DateTime.now();
              final v = await showDatePicker(context: context, initialDate: parseDay(m['lastTest']) ?? now, firstDate: DateTime(now.year - 15), lastDate: now);
              if (v != null) _set({...m, 'lastTest': ymd(v)});
            }, child: Row(children: [
              Icon(LucideIcons.calendar, color: ds.primary), gap12,
              Expanded(child: Tx(m['lastTest'] == null ? t('Last eye test (optional)', 'শেষ চোখ পরীক্ষা (ঐচ্ছিক)') : t('Last test: ${m['lastTest']}', 'শেষ পরীক্ষা: ${n(m['lastTest'])}'), (ty) => ty.bodyM)),
            ])),
          ],
        ];
      case 'CHILDREN':
        final list = (draft as List).cast<Map>();
        void upd(int i, Map c) => _set([for (var j = 0; j < list.length; j++) j == i ? c : list[j]]);
        return [
          for (final (i, c) in list.indexed) Box(border: ds.border, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Tx(t('Child ${i + 1}', 'সন্তান ${n(i + 1)}'), (ty) => ty.titleS)),
              CircleBtn(LucideIcons.trash2, size: 34, onTap: () => _set([...list]..removeAt(i))),
            ]), gap8,
            _Text(t('Name (optional)', 'নাম (ঐচ্ছিক)'), c['name'], (v) => upd(i, {...c, 'name': v})), gap8,
            Row(children: [
              Expanded(child: ChoiceTile(t('Son', 'ছেলে'), selected: c['sex'] != 'FEMALE', onTap: () => upd(i, {...c, 'sex': 'MALE'}))), gap8,
              Expanded(child: ChoiceTile(t('Daughter', 'মেয়ে'), selected: c['sex'] == 'FEMALE', onTap: () => upd(i, {...c, 'sex': 'FEMALE'}))),
            ]), gap8,
            Row(children: [
              Expanded(child: Tx(t('Age', 'বয়স'), (ty) => ty.bodyM)),
              CircleBtn(LucideIcons.minus, size: 34, onTap: () => upd(i, {...c, 'age': ((c['age'] ?? 0) as num).toInt() > 0 ? ((c['age'] ?? 0) as num).toInt() - 1 : 0})),
              SizedBox(width: 56, child: Tx(t('${c['age'] ?? 0} y', '${n(c['age'] ?? 0)} বছর'), (ty) => ty.titleS, align: TextAlign.center)),
              CircleBtn(LucideIcons.plus, size: 34, onTap: () => upd(i, {...c, 'age': (((c['age'] ?? 0) as num).toInt() + 1).clamp(0, 30)})),
            ]), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              Pill(t('Goes to school', 'স্কুলে যায়'), icon: LucideIcons.school, selected: c['school'] == true, onTap: () => upd(i, {...c, 'school': c['school'] != true})),
              Pill(t('Uses a phone or tablet', 'ফোন/ট্যাব ব্যবহার করে'), icon: LucideIcons.tabletSmartphone, selected: c['device'] == true, onTap: () => upd(i, {...c, 'device': c['device'] != true})),
            ]),
          ])),
          Btn(t('Add a child', 'সন্তান যোগ করুন'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: list.length >= 12 ? null : () => _set([...list, {'sex': 'MALE', 'age': 5, 'school': true}])),
          if (list.isEmpty) Tx(t('No children? Just tap Next.', 'সন্তান নেই? শুধু "পরের ধাপ" চাপুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ];
      case 'MEDICINES':
        final list = (draft as List).cast<Map>();
        void upd(int i, Map c) => _set([for (var j = 0; j < list.length; j++) j == i ? c : list[j]]);
        final slots = [('08:00', 'Morning', 'সকাল'), ('14:00', 'Noon', 'দুপুর'), ('21:00', 'Night', 'রাত')];
        return [
          for (final (i, m) in list.indexed) Box(border: ds.border, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: _Text(t('Medicine name', 'ওষুধের নাম'), m['name'], (v) => upd(i, {...m, 'name': v}))), gap8,
              CircleBtn(LucideIcons.trash2, size: 34, onTap: () => _set([...list]..removeAt(i))),
            ]), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final s in slots) Pill(t(s.$2, s.$3), selected: (m['times'] as List? ?? const []).contains(s.$1), onTap: () {
                final ts = [...(m['times'] as List? ?? const [])];
                ts.contains(s.$1) ? ts.remove(s.$1) : ts.add(s.$1);
                upd(i, {...m, 'times': ts});
              }),
              for (final x0 in (m['times'] as List? ?? const []).where((x0) => !slots.any((s) => s.$1 == x0)))
                Pill(clock(x0), selected: true, onTap: () => upd(i, {...m, 'times': [...(m['times'] as List)]..remove(x0)})),
              Pill(t('Other time', 'অন্য সময়'), icon: LucideIcons.plus, onTap: () async {
                final v = await pickTime(context, '10:00');
                if (v != null) upd(i, {...m, 'times': {...(m['times'] as List? ?? const []), v}.toList()});
              }),
            ]), gap8,
            Wrap(spacing: 8, children: [
              Pill(t('Before food', 'খাবারের আগে'), selected: m['food'] == 'BEFORE', onTap: () => upd(i, {...m, 'food': 'BEFORE'})),
              Pill(t('After food', 'খাবারের পরে'), selected: m['food'] == 'AFTER', onTap: () => upd(i, {...m, 'food': 'AFTER'})),
            ]),
          ])),
          Btn(t('Add a medicine', 'ওষুধ যোগ করুন'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: list.length >= 20 ? null : () => _set([...list, {'name': '', 'times': <String>['08:00']}])),
          if (list.isEmpty) Tx(t('No regular medicine? Just tap Next.', 'নিয়মিত ওষুধ নেই? শুধু "পরের ধাপ" চাপুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ];
      case 'STORY':
        if (storyTimes != null) {
          final st = storyTimes!;
          const names = {'wakeTime': ('Wake up', 'ঘুম থেকে ওঠা'), 'breakfastTime': ('Breakfast', 'নাশতা'), 'workStart': ('Work starts', 'কাজ শুরু'), 'lunchTime': ('Lunch', 'দুপুরের খাবার'),
            'workEnd': ('Work ends', 'কাজ শেষ'), 'dinnerTime': ('Dinner', 'রাতের খাবার'), 'sleepTime': ('Sleep', 'ঘুম')};
          return [
            NoteCard(t('Did I get it right?', 'ঠিক বুঝেছি তো?'), t('Fix any time, then tap Next.', 'কোনো সময় ভুল হলে ঠিক করে দিন, তারপর "পরের ধাপ"।'), icon: LucideIcons.sparkles),
            Group([
              for (final e in names.entries) RowTile(t(e.value.$1, e.value.$2), icon: LucideIcons.clock, trail: Tx(st[e.key] == null ? '—' : clock(st[e.key]), (ty) => ty.label), onTap: () async {
                final v = await pickTime(context, st[e.key] ?? _defaultTime(e.key));
                if (v != null) setState(() => st[e.key] = v);
              }),
            ]),
          ];
        }
        return [
          _Text(t('Example: I wake at 6, pray, have breakfast at 7:30, office from 9 to 5...', 'যেমন: ৬টায় উঠি, নামাজ পড়ি, ৭:৩০-এ নাশতা, ৯টা-৫টা অফিস...'), draft, _set, lines: 6),
        ];
    }
    return [Tx(t('Please update the app to answer this.', 'এই প্রশ্নের উত্তর দিতে অ্যাপ আপডেট করুন।'), (ty) => ty.bodyM)];
  }

  int _age(DateTime d) {
    final now = DateTime.now();
    var a = now.year - d.year;
    if (now.month < d.month || (now.month == d.month && now.day < d.day)) a--;
    return a;
  }
}

/// A text box that owns its controller, for answers kept in a map.
class _Text extends StatefulWidget {
  const _Text(this.hint, this.value, this.onChanged, {this.lines = 1});
  final String hint;
  final dynamic value;
  final ValueChanged<String> onChanged;
  final int lines;
  @override
  State<_Text> createState() => _TextState();
}

class _TextState extends State<_Text> {
  late final c = TextEditingController(text: '${widget.value ?? ''}');
  @override
  void dispose() { c.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Field('', c, hint: widget.hint, lines: widget.lines, onChanged: widget.onChanged);
}

class _Num extends StatefulWidget {
  const _Num(this.label, this.value, this.onChanged, {this.signed = false});
  final String label;
  final dynamic value;
  final ValueChanged<double?> onChanged;
  final bool signed;
  @override
  State<_Num> createState() => _NumState();
}

class _NumState extends State<_Num> {
  late final c = TextEditingController(text: widget.value == null ? '' : '${widget.value}'.replaceAll(RegExp(r'\.0$'), ''));
  @override
  void dispose() { c.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(widget.label, (ty) => ty.label, color: context.ds.text2), gap4,
        Field('', c, kb: TextInputType.numberWithOptions(decimal: true, signed: widget.signed), onChanged: (v) => widget.onChanged(double.tryParse(v.trim().replaceAll(',', '.')))),
      ]);
}

/// Part B.3 / screen 20-21: the life analysis summary, then the routine timeline the person approves.
class LifeAnalysisScreen extends ConsumerStatefulWidget {
  const LifeAnalysisScreen({super.key, required this.onApproved, this.onBack});
  final void Function(List<Map> plan) onApproved;
  final VoidCallback? onBack;
  @override
  ConsumerState<LifeAnalysisScreen> createState() => _LifeAnalysisState();
}

class _LifeAnalysisState extends ConsumerState<LifeAnalysisScreen> {
  Map? a;
  String? error;
  bool routine = false, busy = false;
  final skip = <String>{};

  @override
  void initState() {
    super.initState();
    _run();
  }

  Future<void> _run() async {
    setState(() { a = null; error = null; });
    try {
      final r = await ref.api.post('/onboarding/analysis', {}) as Map;
      if (mounted) setState(() => a = r);
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    }
  }

  Future<void> _approve() async {
    setState(() => busy = true);
    final ok = await attempt(context, () async { await ref.api.post('/onboarding/approve', {'id': a!['id'], 'skip': skip.toList()}); });
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) widget.onApproved([for (final p in (a!['plan'] as List).cast<Map>()) if (!skip.contains(p['id'])) p]);
  }

  static String _bmiWords(num b) => b < 18.5
      ? t('a little under the healthy range', 'সুস্থ মাত্রার চেয়ে একটু কম')
      : b < 23 ? t('in the healthy range', 'সুস্থ মাত্রায়') : b < 25 ? t('a little above the healthy range', 'সুস্থ মাত্রার চেয়ে একটু বেশি') : t('above the healthy range', 'সুস্থ মাত্রার চেয়ে বেশি');

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (error != null) {
      return Screen(back: true, onBack: widget.onBack, children: [Empty(icon: LucideIcons.wifiOff, t('Could not make your plan', 'পরিকল্পনা তৈরি হয়নি'), t('Check the internet and try again.', 'ইন্টারনেট দেখে আবার চেষ্টা করুন।')), Btn(t('Try again', 'আবার চেষ্টা'), onTap: _run)]);
    }
    if (a == null) {
      return Scaffold(body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Companion(mood: 'think', size: 150), gap16,
        Tx(t('Looking at your answers...', 'আপনার উত্তরগুলো দেখছি...'), (ty) => ty.titleM), gap8,
        Tx(t('Shaping a day that fits your life', 'আপনার জীবনের সাথে মিলিয়ে দিন সাজাচ্ছি'), (ty) => ty.bodyS, color: ds.text2), gap16,
        const SizedBox(width: 160, child: LinearProgressIndicator()),
      ])));
    }
    final plan = (a!['plan'] as List).cast<Map>();
    if (routine) {
      return Screen(title: t('Your routine', 'আপনার রুটিন'),
          back: true, onBack: () => setState(() => routine = false),
          bottom: [Btn(t('Approve my day (${plan.length - skip.length})', 'আমার দিন ঠিক আছে (${n(plan.length - skip.length)})'), busy: busy, onTap: plan.length == skip.length ? null : _approve)],
          children: [
            Tx(t('Tap a block to leave it out. You can change everything later in Plan.', 'বাদ দিতে চাইলে ব্লকে ট্যাপ করুন। পরে Plan থেকে সব বদলানো যাবে।'), (ty) => ty.bodyS),
            for (final p in plan) _Block(p, off: skip.contains(p['id']), onTap: () => setState(() => skip.contains(p['id']) ? skip.remove(p['id']) : skip.add(p['id']))),
          ]);
    }
    final lines = ((a!['summary']?['lines'] as List?) ?? const []).cast<Map>();
    final focus = ((a!['focus'] as List?) ?? const []).cast<Map>();
    final bmi = a!['bmi'] as num?;
    return Screen(back: widget.onBack != null, onBack: widget.onBack, bottom: [Btn(t('See my routine', 'আমার রুটিন দেখি'), onTap: () => setState(() => routine = true))], children: [
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        const Companion(mood: 'joy', size: 96), gap12,
        Expanded(child: Tx(t('Here is what I noticed', 'আমি যা বুঝলাম'), (ty) => ty.h2.copyWith(fontSize: 26))),
      ]),
      if (bmi != null) Box(color: ds.primarySoft, child: Row(children: [
        Column(children: [Tx(n(bmi.toStringAsFixed(1)), (ty) => ty.display.copyWith(fontSize: 34), color: ds.primary), Tx('BMI', (ty) => ty.caption, color: ds.text2)]), gap16,
        Expanded(child: Tx(t('Your weight is ${_bmiWords(bmi)}. Small steps every day are enough.', 'আপনার ওজন ${_bmiWords(bmi)}। প্রতিদিন ছোট ছোট পদক্ষেপই যথেষ্ট।'), (ty) => ty.bodyM)),
      ])),
      if (focus.isNotEmpty) Sec(t('Three things to start with', 'শুরুতে তিনটি বিষয়')),
      for (final (i, f) in focus.indexed) Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(width: 28, height: 28, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle), child: Tx(n(i + 1), (ty) => ty.label, color: Colors.white)), gap12,
        Expanded(child: Tx(n(lx(f['text'])), (ty) => ty.bodyM)),
      ]),
      if (lines.isNotEmpty) Box(border: ds.border, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Icon(LucideIcons.sparkles, size: 16, color: ds.primary), gap8, Tx(t('From your companion', 'আপনার সঙ্গীর কথা'), (ty) => ty.titleS)]), gap8,
        for (final l in lines) Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Tx(n('• ${l['text']}'), (ty) => ty.bodyS)),
      ])),
      if (a!['doctor'] == true) NoteCard(t('Talk to your doctor', 'ডাক্তারের সাথে কথা বলুন'), t('Some of this needs a doctor’s advice. DayScore is not a doctor.', 'এর কিছু বিষয়ে ডাক্তারের পরামর্শ দরকার। DayScore ডাক্তার নয়।'), icon: LucideIcons.stethoscope, color: ds.warningSoft),
    ]);
  }
}

class _Block extends StatelessWidget {
  const _Block(this.p, {required this.off, required this.onTap});
  final Map p;
  final bool off;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(16), child: Opacity(opacity: off ? .45 : 1, child: Row(children: [
      SizedBox(width: 64, child: Tx(p['time'] == null ? '' : clock(p['time']), (ty) => ty.label, color: ds.text2)),
      Container(width: 2, height: 48, color: ds.track), gap12,
      IconBadge(ic(p['icon']), size: 38), gap12,
      Expanded(child: Tx(lx(p['title']), (ty) => ty.titleS.copyWith(decoration: off ? TextDecoration.lineThrough : null), max: 2)),
      Icon(off ? LucideIcons.circlePlus : LucideIcons.circleCheck, color: off ? ds.text2 : ds.primary),
    ])));
  }
}

/// From Home: finish (or redo) the life questions and approve a new routine after onboarding.
class LifePlanFlow extends ConsumerStatefulWidget {
  const LifePlanFlow({super.key});
  @override
  ConsumerState<LifePlanFlow> createState() => _LifePlanFlowState();
}

class _LifePlanFlowState extends ConsumerState<LifePlanFlow> {
  bool questions = true;
  @override
  Widget build(BuildContext context) => questions
      ? LifeQuestions(onBack: () => context.pop(), onDone: () => setState(() => questions = false))
      : LifeAnalysisScreen(onBack: () => setState(() => questions = true), onApproved: (_) {
          ref.reload(['/home', '/days/today', '/tasks']);
          toast(context, t('Your new routine is in your day', 'নতুন রুটিন আপনার দিনে যোগ হয়েছে'));
          context.go('/home');
        });
}

/// Home card until a life-analysis routine is approved (M46).
class LifePlanBanner extends StatelessWidget {
  const LifePlanBanner({super.key});
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Box(color: ds.primarySoft, onTap: () => context.push('/life'), child: Row(children: [
      const Companion(mood: 'wave', size: 52), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Let me know you better', 'আপনাকে আরও ভালো করে জানি'), (ty) => ty.titleS),
        Tx(t('A few questions about family, health and food, then a routine made for you.', 'পরিবার, স্বাস্থ্য আর খাবার নিয়ে কয়েকটি প্রশ্ন, তারপর আপনার জন্য রুটিন।'), (ty) => ty.bodyS),
      ])),
      Icon(LucideIcons.chevronRight, size: 20, color: ds.icon),
    ]));
  }
}
