import 'dart:async';

import '../ui/kit.dart';
import 'gymplan.dart' show GymEntry;
import '../ui/pose.dart';
import 'onboarding.dart' show dayCodes, dayLabels;

String levelName(String? l) => switch (l) { 'BEGINNER' => t('Beginner', 'শুরুর স্তর'), 'INTERMEDIATE' => t('Intermediate', 'মাঝারি'), 'ADVANCED' => t('Advanced', 'উন্নত'), _ => t('Easy', 'সহজ') };
String exAmount(Map e) => e['seconds'] != null
    ? ((e['seconds'] as int) >= 120 ? t('${(e['seconds'] as int) ~/ 60} min', '${n((e['seconds'] as int) ~/ 60)} মিনিট') : t('${e['seconds']} sec', '${n(e['seconds'])} সেকেন্ড'))
    : t('× ${e['reps'] ?? 10}', '× ${n(e['reps'] ?? 10)}');

class ProgramsScreen extends ConsumerStatefulWidget {
  const ProgramsScreen({super.key});
  @override
  ConsumerState<ProgramsScreen> createState() => _ProgramsState();
}

class _ProgramsState extends ConsumerState<ProgramsScreen> {
  String? cat;
  @override
  Widget build(BuildContext context) => Load('/programs', (rows) {
        final ds = context.ds;
        final all = rows as List;
        final cats = <String>[for (final p in all) p['category'] as String].toSet().toList();
        final active = all.where((p) => p['enrollment']?['status'] == 'ACTIVE').toList();
        final list = all.where((p) => cat == null || p['category'] == cat).toList();
        final wide = MediaQuery.sizeOf(context).width >= 720;
        return Screen(title: t('Programs', 'প্রোগ্রাম'), sub: t('Set a plan once. We turn it into daily steps.', 'একবার পরিকল্পনা করুন। আমরা সেটিকে প্রতিদিনের ধাপে ভাগ করি।'),
            onRefresh: () => ref.refresh(getProvider('/programs').future), children: [
          Chips([t('All', 'সব'), for (final c in cats) catName(c)], isOn: (i) => i == 0 ? cat == null : cats[i - 1] == cat, onTap: (i) => setState(() => cat = i == 0 ? null : cats[i - 1])),
          for (final p in active) Box(color: ds.primarySoft, onTap: () => context.push(p['category'] == 'FITNESS' ? '/fitness' : '/programs/${p['id']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('ACTIVE · DAY ${p['enrollment']['day']} OF ${p['enrollment']['of']}', 'চলমান · ${n(p['enrollment']['of'])} দিনের ${n(p['enrollment']['day'])} নম্বর দিন'), (ty) => ty.caption, color: ds.brand), gap8,
            Tx(lx(p['title']), (ty) => ty.titleM), gap12,
            Bar((p['enrollment']['percent'] ?? 0) / 100, track: ds.surface), gap12,
            Row(children: [Expanded(child: Tx(t('Today: ${p['enrollment']['minutes']}-minute session', 'আজ: ${n(p['enrollment']['minutes'])} মিনিটের সেশন'), (ty) => ty.bodyM, color: ds.text2)), Icon(LucideIcons.chevronRight, size: 20, color: ds.brand)]),
          ])),
          Sec(t('Daily tools', 'প্রতিদিনের টুল')),
          Grid2([
            for (final (i, x) in [(LucideIcons.route, t('My journey', 'আমার যাত্রা'), '/journey'), (LucideIcons.playCircle, t('Guided routines', 'গাইডেড রুটিন'), '/routines'), (LucideIcons.dumbbell, t('Workouts', 'ব্যায়াম'), '/workouts'), (LucideIcons.footprints, t('Steps', 'স্টেপ'), '/steps'), (LucideIcons.timer, t('Walk or run', 'হাঁটা বা দৌড়'), '/run'),
              (LucideIcons.bicepsFlexed, t('Gym log', 'জিম লগ'), '/gym'), (LucideIcons.utensils, t('Food and water', 'খাবার ও পানি'), '/food'), (LucideIcons.apple, t('Food library', 'খাবারের তালিকা'), '/food/library'), (LucideIcons.notebookPen, t('Food diary', 'খাবারের ডায়েরি'), '/food/log'),
              (LucideIcons.flag, t('Next steps', 'পরের ধাপ'), '/milestones'), (LucideIcons.heartPulse, t('Health profile', 'স্বাস্থ্য প্রোফাইল'), '/me/health/plan'), (LucideIcons.bookOpen, t('Study', 'পড়াশোনা'), '/study'), (LucideIcons.bed, t('Sleep', 'ঘুম'), '/sleep')].where((x) => ref.routeShown(x.$3)).indexed)
              Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push(x.$3), child: Row(children: [IconBadge(x.$1, size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8, Expanded(child: Tx(x.$2, (ty) => ty.label))])),
          ], cols: wide ? 4 : 2),
          Sec(t('Popular', 'জনপ্রিয়')),
          Grid2([for (final p in list) PhotoCard(p['imageKey'], lx(p['title']), t('${p['durationDays']} days · Free', '${n(p['durationDays'])} দিন · ফ্রি'), onTap: () => context.push('/programs/${p['id']}'))], cols: wide ? 3 : 2),
          Btn(t('Build my own plan', 'নিজের পরিকল্পনা তৈরি করুন'), kind: BtnKind.soft, icon: LucideIcons.sparkles, onTap: () => context.push('/plan/builder')),
        ]);
      });
}

class ProgramDetailScreen extends ConsumerWidget {
  const ProgramDetailScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/programs/$id', (p) {
        final ds = context.ds;
        final e = p['enrollment'] as Map?;
        final steps = (p['steps'] as List?) ?? const [];
        Future<void> setStatus(String s) async {
          await attempt(context, () => ref.api.patch('/enrollments/${e!['id']}', {'status': s}));
          ref.reload(['/programs/$id', '/programs', '/home']);
        }
        return Screen(back: true, title: catName(p['category']), bottom: [
          if (e == null) Btn(t('Start this program', 'এই প্রোগ্রাম শুরু করুন'), onTap: () => context.push('/program-wizard?id=${p['id']}'))
          else if (e['status'] == 'ACTIVE') ...[
            if (p['category'] == 'FITNESS') Btn(t('Open today’s session', 'আজকের সেশন খুলুন'), onTap: () => context.push('/fitness')),
            Btn(t('Pause program', 'প্রোগ্রাম থামান'), kind: BtnKind.secondary, onTap: () => setStatus('PAUSED')),
          ] else ...[
            Btn(t('Resume program', 'আবার শুরু করুন'), onTap: () => setStatus('ACTIVE')),
            Btn(t('End program', 'প্রোগ্রাম শেষ করুন'), kind: BtnKind.danger, onTap: () => setStatus('ENDED')),
          ],
        ], children: [
          Img(p['imageKey'], h: 170),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(p['title']), (ty) => ty.titleL), gap8, Tx(lx(p['summary']), (ty) => ty.bodyM, color: ds.text2)]),
          Stats([(n(p['durationDays']), t('Days', 'দিন')), (t('${p['minutes']} min', '${n(p['minutes'])} মিনিট'), t('Per day', 'প্রতিদিন')), (levelName(p['level']), t('Level', 'স্তর'))]),
          if (e != null) Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(e['status'] == 'ACTIVE' ? t('DAY ${e['day']} OF ${e['of']}', '${n(e['of'])} দিনের ${n(e['day'])} নম্বর দিন') : t('PAUSED', 'থামানো আছে'), (ty) => ty.caption, color: ds.brand), gap8,
            Bar((e['percent'] ?? 0) / 100, track: ds.surface),
          ])),
          if (steps.isNotEmpty) ...[
            Sec(t('What you will do', 'আপনি যা করবেন')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (i, s) in steps.indexed) RowTile(t('Week ${s['week']} · ${lx(s['title'])}', 'সপ্তাহ ${n(s['week'])} · ${lx(s['title'])}'), icon: LucideIcons.flame, toneIndex: i, sub: lx(s['detail'])),
            ])),
          ],
          NoteCard(t('This is general guidance', 'এটি সাধারণ পরামর্শ'), t('Please check with a doctor first if you have a health condition.', 'কোনো শারীরিক সমস্যা থাকলে আগে ডাক্তারের পরামর্শ নিন।'), color: ds.infoSoft),
        ]);
      });
}

/// Figma 28-31, "New program" in four steps: goal, health conditions and level, arrange exercises, when.
class ProgramWizardScreen extends ConsumerStatefulWidget {
  const ProgramWizardScreen({super.key, this.programId});
  final String? programId;
  @override
  ConsumerState<ProgramWizardScreen> createState() => _WizardState();
}

/// Goals on step 1 and the program each one starts (the first that exists).
const _goals = [
  ('LOSE', LucideIcons.flame, ('Lose weight', 'ওজন কমানো'), ('Walking + light cardio', 'হাঁটা + হালকা কার্ডিও'), ['p2_core4w', 'prg_morning-walk']),
  ('STRENGTH', LucideIcons.dumbbell, ('Build strength', 'শক্তি বাড়ানো'), ('Exercise at home', 'ঘরে বসে ব্যায়াম'), ['prg_home-workout', 'p2_fb7_beg']),
  ('FLEX', LucideIcons.activity, ('Flexibility', 'নমনীয়তা'), ('Stretching and yoga', 'স্ট্রেচ ও যোগব্যায়াম'), ['p2_posture']),
  ('ACTIVE', LucideIcons.heart, ('Just stay active', 'শুধু সক্রিয় থাকা'), ('15-20 minutes a day', 'দিনে ১৫–২০ মিনিট'), ['p2_fb7_beg', 'prg_morning-walk']),
];
const _conditions = [
  ('NONE', ('Nothing', 'কিছু নেই')), ('KNEE', ('Knee pain', 'হাঁটু ব্যথা')), ('BACK', ('Back pain', 'পিঠ ব্যথা')), ('BP', ('High blood pressure', 'উচ্চ রক্তচাপ')),
  ('DIABETES', ('Diabetes', 'ডায়াবেটিস')), ('ASTHMA', ('Asthma', 'হাঁপানি')), ('PREGNANCY', ('Pregnancy', 'গর্ভাবস্থা')), ('OTHER', ('Something else', 'অন্য কিছু')),
];

class _WizardState extends ConsumerState<ProgramWizardScreen> {
  late int step = widget.programId == null ? 0 : 1;
  late String? pid = widget.programId;
  String? goal;
  int level = 0, tod = 0;
  final conds = <String>{'NONE'};
  List<Map>? moves;
  Set<String> days = {'SA', 'SU', 'MO', 'WE'};
  String time = '06:30';
  bool remind = true, addToDay = true, busy = false;

  Future<void> _loadMoves(Map program) async {
    final schedule = ((program['schedule'] as List?) ?? const []).whereType<String>().toList();
    final slug = schedule.isNotEmpty ? schedule.first : 'full-body-7-beginner';
    try {
      final r = await ref.api.get('/routines/$slug') as Map;
      if (mounted) setState(() => moves = [for (final s in (r['steps'] as List)) {'itemSlug': s['itemSlug'], 'reps': s['reps'], 'sets': s['sets'], 'durationSec': s['durationSec'], 'item': s['item']}]);
    } catch (_) { if (mounted) setState(() => moves = []); }
  }

  String _dose(Map m) {
    final sets = num0(m['sets']).toInt();
    if (m['durationSec'] != null) {
      final sec = num0(m['durationSec']).toInt();
      return sec >= 60 ? t('${(sec / 60).round()} min', '${n((sec / 60).round())} মিনিট') : t('$sec sec', '${n(sec)} সেকেন্ড');
    }
    final reps = num0(m['reps'] ?? 10).toInt();
    return sets > 1 ? t('$sets × $reps reps', '${n(sets)} × ${n(reps)} বার') : t('$reps reps', '${n(reps)} বার');
  }

  @override
  Widget build(BuildContext context) => Load('/programs', (rows) {
        final ds = context.ds;
        final all = (rows as List).cast<Map>();
        final p = all.where((x) => x['id'] == pid).firstOrNull;
        Widget card(Widget child, {bool on = false, VoidCallback? onTap, double pad = 16}) => Material(
              color: on ? ds.primarySoft : ds.surface,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: on ? ds.primary : ds.border, width: on ? 2 : 1.5)),
              child: InkWell(borderRadius: BorderRadius.circular(20), onTap: onTap, child: Padding(padding: EdgeInsets.all(pad), child: child)));
        Widget iconDot(IconData i, {Color? bg}) => Container(width: 44, height: 44, decoration: BoxDecoration(color: bg ?? ds.primarySoft, shape: BoxShape.circle), child: Icon(i, size: 20, color: ds.primary));
        Widget title(String a, String b) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(a, (ty) => ty.titleL), const SizedBox(height: 8), Tx(b, (ty) => ty.bodyS)]);
        Widget page(List<Widget> children, String button, VoidCallback? onNext) => Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
              Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Row(children: [
                CircleBtn(LucideIcons.x, size: 40, label: t('Close', 'বন্ধ'), onTap: () => context.pop()),
                Expanded(child: Tx(t('New program', 'নতুন প্রোগ্রাম'), (ty) => ty.titleS, align: TextAlign.center)),
                const SizedBox(width: 40),
              ])),
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Row(children: [
                GestureDetector(onTap: step > (widget.programId == null ? 0 : 1) ? () => setState(() => step--) : null,
                    child: Tx(t('Step ${step + 1}/4', 'ধাপ ${n(step + 1)}/৪'), (ty) => ty.caption, color: ds.text2)),
                const SizedBox(width: 12),
                Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(minHeight: 6, value: (step + 1) / 4, color: ds.primary, backgroundColor: ds.track))),
              ])),
              Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 22, 16, 16), children: children)),
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(button, busy: busy, onTap: onNext)),
            ])));

        switch (step) {
          case 0:
            return page([
              title(t('What is your goal?', 'আপনার লক্ষ্য কী?'), t('Pick one. You can change it later.', 'একটি বেছে নিন — পরে বদলানো যাবে।')),
              const SizedBox(height: 18),
              for (final g in _goals) Padding(padding: const EdgeInsets.only(bottom: 12), child: card(on: goal == g.$1, onTap: () => setState(() {
                    goal = g.$1;
                    pid = g.$5.firstWhere((id) => all.any((x) => x['id'] == id), orElse: () => all.firstWhere((x) => x['category'] == 'FITNESS', orElse: () => all.first)['id'] as String);
                    moves = null;
                  }), Row(children: [
                    iconDot(g.$2, bg: goal == g.$1 ? ds.surface : ds.muted), const SizedBox(width: 14),
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t(g.$3.$1, g.$3.$2), (ty) => ty.titleS), Tx(t(g.$4.$1, g.$4.$2), (ty) => ty.bodyS)])),
                    goal == g.$1
                        ? Container(width: 24, height: 24, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle), child: const Icon(LucideIcons.check, size: 15, color: Colors.white))
                        : Container(width: 24, height: 24, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: ds.track, width: 2))),
                  ]))),
            ], t('Next step', 'পরের ধাপ'), pid == null || goal == null ? null : () => setState(() => step = 1));
          case 1:
            final levels = [t('Starting', 'শুরু'), t('Medium', 'মাঝারি'), t('Regular', 'নিয়মিত')];
            return page([
              title(t('Any health conditions?', 'কোনো শারীরিক সমস্যা আছে?'), t('We pick exercises with these in mind. This stays on your phone and your account only.', 'এগুলো দেখে ব্যায়াম বাছাই করা হবে। তথ্য শুধু আপনার ফোনে থাকে।')),
              const SizedBox(height: 18),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final c in _conditions) Pill(t(c.$2.$1, c.$2.$2), selected: conds.contains(c.$1), onTap: () => setState(() {
                      if (c.$1 == 'NONE') { conds..clear()..add('NONE'); return; }
                      conds.remove('NONE');
                      conds.contains(c.$1) ? conds.remove(c.$1) : conds.add(c.$1);
                      if (conds.isEmpty) conds.add('NONE');
                    })),
              ]),
              const SizedBox(height: 18),
              Container(
                padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Fitness level now', 'এখনকার ফিটনেস লেভেল'), (ty) => ty.titleS), const SizedBox(height: 12),
                  Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(14)), child: Row(children: [
                    for (var i = 0; i < 3; i++) Expanded(child: GestureDetector(onTap: () => setState(() => level = i), child: AnimatedContainer(duration: const Duration(milliseconds: 150), height: 36, alignment: Alignment.center,
                        decoration: BoxDecoration(color: i == level ? ds.surface : Colors.transparent, borderRadius: BorderRadius.circular(10)),
                        child: Tx(levels[i], (ty) => ty.caption, color: i == level ? ds.primary : ds.text2)))),
                  ])),
                ]),
              ),
              if (!conds.contains('NONE')) ...[
                const SizedBox(height: 14),
                Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), decoration: BoxDecoration(color: ds.accentSoft, borderRadius: BorderRadius.circular(999)),
                  child: Row(children: [Icon(LucideIcons.info, size: 16, color: ds.accentStrong), const SizedBox(width: 8),
                    Expanded(child: Tx(t('With a serious condition, please ask a doctor before you start.', 'গুরুতর সমস্যা থাকলে শুরুর আগে ডাক্তারের পরামর্শ নিন।'), (ty) => ty.caption, color: ds.accentStrong))])),
              ],
            ], t('Next step', 'পরের ধাপ'), () { setState(() => step = 2); if (p != null && moves == null) _loadMoves(p); });
          case 2:
            if (moves == null && p != null) { _loadMoves(p); }
            final list = moves ?? const <Map>[];
            final total = list.fold<int>(0, (s, m) => s + (m['durationSec'] != null ? num0(m['durationSec']).toInt() : num0(m['reps'] ?? 10).toInt() * 3 * (num0(m['sets']).toInt().clamp(1, 10))));
            return page([
              title(t('Arrange the exercises', 'ব্যায়াম সাজান'), t('Drag to change the order. About ${(total / 60).ceil()} minutes in all.', 'টেনে ক্রম বদলান। মোট ${n((total / 60).ceil())} মিনিট।')),
              const SizedBox(height: 18),
              if (moves == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
              else ReorderableListView(
                shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), buildDefaultDragHandles: false,
                onReorderItem: (a, b) => setState(() { final m = moves!.removeAt(a); moves!.insert(b, m); }),
                children: [
                  for (final (i, m) in list.indexed) Padding(key: ValueKey('${m['itemSlug']}-$i'), padding: const EdgeInsets.only(bottom: 10), child: Container(
                    padding: const EdgeInsets.fromLTRB(8, 12, 8, 12), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)),
                    child: Row(children: [
                      ReorderableDragStartListener(index: i, child: Padding(padding: const EdgeInsets.all(8), child: Icon(LucideIcons.gripVertical, size: 18, color: ds.disabled))),
                      iconDot(catIcon('FITNESS')), const SizedBox(width: 12),
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(m['item']?['name'] ?? m['itemSlug']), (ty) => ty.titleS, max: 1), Tx(_dose(m), (ty) => ty.caption, color: ds.text2)])),
                      IconButton(tooltip: t('Remove', 'সরান'), onPressed: list.length <= 1 ? null : () => setState(() => moves!.removeAt(i)), icon: Icon(LucideIcons.x, size: 18, color: ds.text2)),
                    ]),
                  )),
                ],
              ),
              if (moves != null) InkWell(borderRadius: BorderRadius.circular(20), onTap: () async {
                final picked = await sheet<Map>(context, (c) => SizedBox(height: MediaQuery.sizeOf(c).height * .6, child: Load('/activities?kind=EXERCISE', bare: true, (acts) => ListView(children: [
                      Tx(t('Add an exercise', 'ব্যায়াম যোগ করুন'), (ty) => ty.titleM), const SizedBox(height: 8),
                      for (final a in (acts as List)) RowTile(lx(a['name']), icon: LucideIcons.plus, onTap: () => Navigator.pop(c, a as Map)),
                    ]))));
                if (picked != null) setState(() => moves!.add({'itemSlug': picked['slug'], 'reps': picked['dose']?['sec'] == null ? (picked['dose']?['reps'] ?? 10) : null, 'sets': picked['dose']?['sets'] ?? 1, 'durationSec': picked['dose']?['sec'], 'item': picked}));
              }, child: DottedBox(child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(LucideIcons.plus, size: 18, color: ds.primary), const SizedBox(width: 8), Tx(t('Add exercise', 'ব্যায়াম যোগ করুন'), (ty) => ty.titleS, color: ds.primary)]))),
            ], t('Next step', 'পরের ধাপ'), moves == null || list.isEmpty ? null : () => setState(() => step = 3));
          default:
            final short = Lang.bn ? ['শ', 'র', 'সো', 'ম', 'বু', 'বৃ', 'শু'] : ['S', 'S', 'M', 'T', 'W', 'T', 'F'];
            const tods = ['MORNING', 'AFTERNOON', 'EVENING'];
            final todNames = [t('Morning', 'সকাল'), t('Afternoon', 'বিকেল'), t('Evening', 'সন্ধ্যা')];
            final hh = int.parse(time.split(':')[0]), mm = time.split(':')[1];
            return page([
              title(t('When will you do it?', 'কখন করবেন?'), ''),
              Container(
                padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Days of the week', 'সপ্তাহের দিন'), (ty) => ty.titleS), const SizedBox(height: 12),
                  Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                    for (var i = 0; i < 7; i++) Semantics(button: true, selected: days.contains(dayCodes[i]), label: dayLabels()[i], child: GestureDetector(
                      onTap: () => setState(() => days.contains(dayCodes[i]) ? days.remove(dayCodes[i]) : days.add(dayCodes[i])),
                      child: Container(width: 40, height: 40, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: days.contains(dayCodes[i]) ? ds.primary : ds.muted),
                          child: Tx(short[i], (ty) => ty.caption, color: days.contains(dayCodes[i]) ? Colors.white : ds.text2)))),
                  ]),
                  const SizedBox(height: 10),
                  Tx(t('${days.length} days a week', 'সপ্তাহে ${n(days.length)} দিন'), (ty) => ty.caption, color: ds.text2),
                ]),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Time', 'সময়'), (ty) => ty.titleS), const SizedBox(height: 12),
                  Row(children: [
                    for (var i = 0; i < 3; i++) ...[
                      if (i > 0) const SizedBox(width: 8),
                      Expanded(child: GestureDetector(onTap: () => setState(() { tod = i; time = ['06:30', '16:30', '19:00'][i]; }), child: Container(height: 48, alignment: Alignment.center,
                          decoration: BoxDecoration(color: i == tod ? ds.primarySoft : ds.muted, borderRadius: BorderRadius.circular(14), border: i == tod ? Border.all(color: ds.primary, width: 2) : null),
                          child: Tx(todNames[i], (ty) => ty.titleS, color: i == tod ? ds.primary : ds.text2)))),
                    ],
                  ]),
                  const SizedBox(height: 16),
                  Center(child: InkWell(borderRadius: BorderRadius.circular(12), onTap: () async { final v = await pickTime(context, time); if (v != null) setState(() => time = v); },
                    child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
                      Tx(n('${(hh % 12 == 0 ? 12 : hh % 12).toString().padLeft(2, '0')}:$mm'), (ty) => ty.number.copyWith(fontSize: 36)), const SizedBox(width: 8),
                      Padding(padding: const EdgeInsets.only(bottom: 8), child: Tx(hh < 12 ? t('am', 'সকাল') : hh < 17 ? t('pm', 'বিকেল') : t('pm', 'সন্ধ্যা'), (ty) => ty.bodyS)),
                    ])))),
                ]),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                child: Column(children: [
                  RowTile(t('Remind me 15 minutes before', '১৫ মিনিট আগে মনে করান'), icon: LucideIcons.bell, trail: Sw(remind, onChanged: (v) => setState(() => remind = v))),
                  RowTile(t('Add to my schedule', 'সময়সূচিতে যোগ করুন'), icon: LucideIcons.calendar, trail: Sw(addToDay, onChanged: (v) => setState(() => addToDay = v))),
                ]),
              ),
            ], t('Create program', 'প্রোগ্রাম তৈরি করুন'), days.isEmpty ? null : () async {
              setState(() => busy = true);
              final ok = await attempt(context, () async {
                await ref.api.post('/programs/$pid/enroll', {
                  'days': dayCodes.where(days.contains).toList(), 'minutes': p?['minutes'] ?? 20, 'timeOfDay': tods[tod], 'time': time, 'startDate': ymd(DateTime.now()), 'addToDay': addToDay,
                  if (moves != null) 'custom': [for (final m in moves!) {'itemSlug': m['itemSlug'], 'reps': m['reps'], 'sets': m['sets'], 'durationSec': m['durationSec']}],
                  'answers': {'goal': goal, 'level': level, 'conditions': conds.toList(), 'remind': remind},
                });
              });
              if (!context.mounted) return;
              setState(() => busy = false);
              if (ok) { ref.reload(['/programs', '/home', '/tasks', '/programs/$pid']); toast(context, t('Program created. It is in your day now.', 'প্রোগ্রাম তৈরি হয়েছে। এটি এখন আপনার দিনে আছে।')); context.pop(); }
            });
        }
      });
}

/// Dashed outline button area (Figma "Add exercise").
class DottedBox extends StatelessWidget {
  const DottedBox({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => CustomPaint(
        painter: _Dash(context.ds.primary),
        child: SizedBox(height: 52, child: Center(child: child)),
      );
}

class _Dash extends CustomPainter {
  _Dash(this.c);
  final Color c;
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = c..style = PaintingStyle.stroke..strokeWidth = 1.5;
    final path = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(20)));
    for (final m in path.computeMetrics()) {
      for (double d = 0; d < m.length; d += 10) { canvas.drawPath(m.extractPath(d, d + 5), paint); }
    }
  }
  @override
  bool shouldRepaint(_Dash o) => o.c != c;
}

// ---- Fitness -------------------------------------------------------------------------------------------------------

/// Figma 32 · Program Overview: progress ring, this week's sessions, today's exercises and "Start session".
class FitnessScreen extends ConsumerWidget {
  const FitnessScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/programs', (rows) => Load('/fitness/today-session', (today) => Load('/sessions?days=30', (sess) {
        final ds = context.ds;
        final p = (rows as List).where((x) => x['category'] == 'FITNESS' && x['enrollment']?['status'] == 'ACTIVE').firstOrNull as Map?;
        final e = p?['enrollment'] as Map?;
        final slug = today['slug'] as String?;
        final rest = today['rest'] == true;
        final r = slug == null ? null : ref.watch(getProvider('/routines/$slug')).value as Map?;
        final steps = (r?['steps'] as List?)?.cast<Map>() ?? const <Map>[];
        final doneDates = {for (final x in (sess as List)) x['date'] as String};
        final now = DateTime.now();
        final todayKey = ymd(now);
        // Saturday-first week, as in Figma.
        final sat = DateTime(now.year, now.month, now.day).subtract(Duration(days: (now.weekday + 1) % 7));
        final planDays = ((e?['days'] as List?) ?? const []).map((x) => '$x').toSet();
        final short = Lang.bn ? ['শ', 'র', 'সো', 'ম', 'বু', 'বৃ', 'শু'] : ['S', 'S', 'M', 'T', 'W', 'T', 'F'];
        final day = num0(e?['day'] ?? 0).toInt(), of = num0(e?['of'] ?? 0).toInt();
        var done = 0, missed = 0;
        if (e != null) {
          final start = parseDay(e['startDate']) ?? now;
          for (var d = start; !ymd(d).startsWith(todayKey) && d.isBefore(now); d = d.add(const Duration(days: 1))) {
            final code = dayCodes[(d.weekday + 1) % 7];
            if (planDays.isNotEmpty && !planDays.contains(code)) continue;
            doneDates.contains(ymd(d)) ? done++ : missed++;
          }
        }
        var streak = 0;
        for (var d = DateTime(now.year, now.month, now.day).subtract(Duration(days: doneDates.contains(todayKey) ? 0 : 1)); doneDates.contains(ymd(d)); d = d.subtract(const Duration(days: 1))) { streak++; }
        String dose(Map s) {
          final pl = s['plan'] as Map?;
          if (pl == null) return '';
          final per = (pl['perSet'] as List).map((x) => num0(x).toInt()).toList();
          if (pl['unit'] == 'sec') { final tot = per.fold<int>(0, (a, b) => a + b); return tot >= 60 ? t('${(tot / 60).round()} min', '${n((tot / 60).round())} মিনিট') : t('$tot sec', '${n(tot)} সেকেন্ড'); }
          return per.length > 1 ? '${n(per.length)} × ${n(per.first)}' : t('${per.first} reps', '${n(per.first)} বার');
        }
        Future<void> menu() => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
              RowTile(t('Pause program', 'প্রোগ্রাম থামান'), icon: LucideIcons.pause, onTap: () async { Navigator.pop(c); await attempt(context, () => ref.api.patch('/enrollments/${e!['id']}', {'status': 'PAUSED'})); ref.reload(['/programs', '/home']); }),
              RowTile(t('End program', 'প্রোগ্রাম শেষ করুন'), icon: LucideIcons.circleStop, onTap: () async { Navigator.pop(c); await attempt(context, () => ref.api.patch('/enrollments/${e!['id']}', {'status': 'ENDED'})); ref.reload(['/programs', '/home']); }),
              if (ref.routeShown('/gym/setup')) RowTile(t('Gym plan', 'জিম প্ল্যান'), icon: LucideIcons.bicepsFlexed, onTap: () { Navigator.pop(c); context.push('/gym/setup'); }),
              RowTile(t('All exercises', 'সব ব্যায়াম'), icon: LucideIcons.dumbbell, onTap: () { Navigator.pop(c); context.push('/workouts'); }),
            ]));
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, label: t('Back', 'পেছনে'), onTap: () => context.canPop() ? context.pop() : context.go('/plan')),
            Expanded(child: Tx(p == null ? t('Today’s session', 'আজকের সেশন') : lx(p['title']), (ty) => ty.titleS, align: TextAlign.center, max: 1)),
            CircleBtn(LucideIcons.ellipsis, size: 40, label: t('More', 'আরও'), onTap: e == null ? () => context.push('/workouts') : menu),
          ])),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), children: [
            if (e != null) Container(
              padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
              child: Row(children: [
                SizedBox.square(dimension: 96, child: Stack(alignment: Alignment.center, children: [
                  SizedBox.square(dimension: 96, child: CircularProgressIndicator(value: of == 0 ? 0 : day / of, strokeWidth: 10, color: ds.primary, backgroundColor: ds.track, strokeCap: StrokeCap.round)),
                  Tx('${n(day)}/${n(of)}', (ty) => ty.titleM),
                ])),
                const SizedBox(width: 16),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(missed > done ? t('Keep going', 'চালিয়ে যান') : t('Going great!', 'দারুণ চলছে!'), (ty) => ty.titleM),
                  Tx(t('$done days done, $missed missed.', '${n(done)} দিন করেছেন, ${n(missed)} দিন বাদ গেছে।'), (ty) => ty.caption, color: ds.text2),
                  if (streak > 0) ...[const SizedBox(height: 8), Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: ds.accentSoft, borderRadius: BorderRadius.circular(999)),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.flame, size: 14, color: ds.accentStrong), const SizedBox(width: 4), Tx(t('$streak-day streak', '${n(streak)} দিনের ধারা'), (ty) => ty.caption, color: ds.accentStrong)]))],
                ])),
              ]),
            )
            else NoteCard(t('No fitness program yet', 'এখনো কোনো ব্যায়াম প্রোগ্রাম নেই'), t('You can still do today’s short session, or start a program for a daily plan.', 'তবু আজকের ছোট সেশনটি করতে পারেন, অথবা প্রতিদিনের পরিকল্পনার জন্য একটি প্রোগ্রাম শুরু করুন।'), onTap: () => context.push('/program-wizard')),
            if (ref.routeShown('/gym/setup')) const GymEntry(),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('This week', 'এই সপ্তাহ'), (ty) => ty.titleS), const SizedBox(height: 12),
                Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                  for (var k = 0; k < 7; k++) () {
                    final d = sat.add(Duration(days: k));
                    final key = ymd(d);
                    final isToday = key == todayKey, ok = doneDates.contains(key);
                    return Column(children: [
                      Tx(short[k], (ty) => ty.caption, color: ds.text2), const SizedBox(height: 6),
                      Container(width: 36, height: 36, alignment: Alignment.center,
                          decoration: BoxDecoration(shape: BoxShape.circle, color: ok ? ds.primary : isToday ? ds.primarySoft : ds.muted, border: isToday && !ok ? Border.all(color: ds.primary, width: 2) : null),
                          child: ok ? const Icon(LucideIcons.check, size: 16, color: Colors.white) : isToday ? Tx(t('Today', 'আজ'), (ty) => ty.caption.copyWith(fontSize: 9), color: ds.primary) : Tx('–', (ty) => ty.caption, color: ds.disabled)),
                    ]);
                  }(),
                ]),
              ]),
            ),
            const SizedBox(height: 14),
            Row(children: [
              Expanded(child: Tx(rest ? t('Rest day today', 'আজ বিশ্রামের দিন') : t('Today’s session', 'আজকের সেশন'), (ty) => ty.titleM)),
              if (r != null && !rest) Tx(t('${r['durationMin']} min', '${n(r['durationMin'])} মিনিট'), (ty) => ty.caption, color: ds.text2),
            ]),
            const SizedBox(height: 10),
            if (rest) NoteCard(t('Rest is part of getting stronger', 'বিশ্রামও শক্তি বাড়ানোর অংশ'), t('A short stretch is fine if you feel like moving.', 'নড়াচড়া করতে চাইলে ছোট একটা স্ট্রেচ করতে পারেন।'))
            else if (r == null) const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))
            else Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
              child: Column(children: [
                for (final s in steps) RowTile(lx(s['item']?['name'] ?? s['itemSlug']), icon: LucideIcons.dumbbell, trailText: dose(s), onTap: () => context.push('/activity/${s['itemSlug']}')),
              ]),
            ),
            const SizedBox(height: 14),
            Btn(rest ? t('Do a 3-minute stretch', '৩ মিনিটের স্ট্রেচ করুন') : doneDates.contains(todayKey) ? t('Do it again', 'আবার করুন') : t('Start session', 'সেশন শুরু করুন'),
                onTap: () => context.push(rest ? '/play/warmup-3' : '/play/$slug')),
          ])),
        ])));
      })));
}

/// Figma 34 · Exercise Detail: demo, name, area / level / dose pills, how-to steps, safety note, "Start this exercise".
class ActivityDetailScreen extends ConsumerWidget {
  const ActivityDetailScreen({super.key, required this.slug});
  final String slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/activities/$slug', (a) {
        final ds = context.ds;
        final steps = ((a['steps'] as List?) ?? const []).cast<Map>();
        final anim = a['animation'] as Map?;
        final dose = (a['dose'] as Map?) ?? const {};
        final area = ((a['bodyAreas'] as List?) ?? const []).map((x) => '$x').where((x) => x != 'LOW_IMPACT').firstOrNull;
        final level = num0(a['difficulty'] ?? 1).toInt();
        final doseText = dose['sec'] != null
            ? (num0(dose['sec']) >= 60 ? t('${(num0(dose['sec']) / 60).round()} min', '${n((num0(dose['sec']) / 60).round())} মিনিট') : t('${dose['sec']} sec', '${n(dose['sec'])} সেকেন্ড'))
            : dose['sets'] != null ? '${n(dose['sets'])} × ${n(dose['reps'] ?? 10)}' : t('${dose['reps'] ?? 10} reps', '${n(dose['reps'] ?? 10)} বার');
        final saved = ref.read(prefsProvider).getStringList('savedMoves') ?? const <String>[];
        final caution = a['safetyNote'] != null ? lx(a['safetyNote']) : a['mistake'] != null ? lx(a['mistake']) : '';
        String areaName(String x) => switch (x) { 'LEGS' => t('Legs and hips', 'পা ও কোমর'), 'CORE' => t('Core', 'পেট'), 'ARMS' => t('Arms', 'হাত'), 'BACK' => t('Back', 'পিঠ'), 'SHOULDERS' => t('Shoulders', 'কাঁধ'), 'CHEST' => t('Chest', 'বুক'), 'FULL_BODY' => t('Full body', 'পুরো শরীর'), 'NECK' => t('Neck', 'ঘাড়'), _ => x[0] + x.substring(1).toLowerCase().replaceAll('_', ' ') };
        Widget pill(String text, Color bg, Color fg) => Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)), child: Tx(text, (ty) => ty.caption, color: fg));
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, label: t('Back', 'পেছনে'), onTap: () => context.pop()),
            Expanded(child: Tx(t('Exercise details', 'ব্যায়ামের বিবরণ'), (ty) => ty.titleS, align: TextAlign.center)),
            StatefulBuilder(builder: (c, set) {
              final on = (ref.read(prefsProvider).getStringList('savedMoves') ?? saved).contains(slug);
              return CircleBtn(on ? LucideIcons.bookmarkCheck : LucideIcons.bookmark, size: 40, label: t('Save', 'সংরক্ষণ'), onTap: () async {
                final p = ref.read(prefsProvider);
                final list = {...(p.getStringList('savedMoves') ?? const <String>[])};
                on ? list.remove(slug) : list.add(slug);
                await p.setStringList('savedMoves', list.toList());
                set(() {});
              });
            }),
          ])),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), children: [
            Container(
              height: 220, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), clipBehavior: Clip.antiAlias,
              child: anim != null ? Padding(padding: const EdgeInsets.all(8), child: PoseDemo(anim, height: 204)) : Center(child: Container(width: 64, height: 64, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle), child: const Icon(LucideIcons.play, color: Colors.white, size: 28))),
            ),
            const SizedBox(height: 18),
            Tx(lx(a['name']), (ty) => ty.titleL),
            const SizedBox(height: 10),
            Wrap(spacing: 6, runSpacing: 6, children: [
              if (area != null) pill(areaName(area), ds.primarySoft, ds.primary),
              pill(level <= 1 ? t('Beginner', 'শুরু') : level == 2 ? t('Medium', 'মাঝারি') : t('Harder', 'কঠিন'), ds.successSoft, ds.textSuccess),
              pill(doseText, ds.muted, ds.text2),
            ]),
            if (steps.isNotEmpty) ...[
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('How to do it', 'কীভাবে করবেন'), (ty) => ty.titleS), const SizedBox(height: 10),
                  for (final (i, s) in steps.indexed) Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(width: 24, height: 24, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle), child: Tx(n(i + 1), (ty) => ty.caption.copyWith(fontSize: 11), color: Colors.white)),
                    const SizedBox(width: 10),
                    Expanded(child: Tx(lx(s['text']), (ty) => ty.bodyM)),
                  ])),
                ]),
              ),
            ],
            if (caution.isNotEmpty) ...[
              const SizedBox(height: 14),
              Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), decoration: BoxDecoration(color: ds.accentSoft, borderRadius: BorderRadius.circular(18)),
                child: Row(children: [Icon(LucideIcons.info, size: 16, color: ds.accentStrong), const SizedBox(width: 8), Expanded(child: Tx(caution, (ty) => ty.caption, color: ds.accentStrong))])),
            ],
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Start this exercise', 'এই ব্যায়াম শুরু করুন'), onTap: () => context.push('/play/one-$slug'))),
        ])));
      });
}

class WorkoutsScreen extends ConsumerStatefulWidget {
  const WorkoutsScreen({super.key});
  @override
  ConsumerState<WorkoutsScreen> createState() => _WorkoutsState();
}

class _WorkoutsState extends ConsumerState<WorkoutsScreen> {
  String? level;
  @override
  Widget build(BuildContext context) => Load('/exercises', (rows) {
        final all = rows as List;
        final levels = <String>[for (final e in all) e['level'] as String].toSet().toList();
        final list = all.where((e) => level == null || e['level'] == level).toList();
        return Screen(back: true, title: t('Workouts', 'ব্যায়াম'), children: [
          Tx(t('No equipment needed.', 'কোনো সরঞ্জাম লাগবে না।'), (ty) => ty.bodyM, color: context.ds.text2),
          Chips([t('All', 'সব'), for (final l in levels) levelName(l)], isOn: (i) => i == 0 ? level == null : levels[i - 1] == level, onTap: (i) => setState(() => level = i == 0 ? null : levels[i - 1])),
          Grid2([for (final e in list) PhotoCard(e['imageKey'], lx(e['title']), '${exAmount(e)} · ${levelName(e['level'])}', onTap: () => context.push('/exercise/${e['slug']}'))], cols: MediaQuery.sizeOf(context).width >= 720 ? 3 : 2),
          Btn(t('Start today’s session', 'আজকের সেশন শুরু করুন'), onTap: () => context.push('/fitness/session')),
        ]);
      });
}

class ExerciseScreen extends ConsumerWidget {
  const ExerciseScreen({super.key, required this.slug});
  final String slug;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/exercises/$slug', (e) {
        final ds = context.ds;
        final steps = (e['steps'] as List?) ?? const [];
        return Screen(back: true, title: t('Exercise', 'ব্যায়াম'), bottom: [Btn(t('Start a session', 'সেশন শুরু করুন'), onTap: () => context.pushReplacement('/fitness/session'))], children: [
          // Phase 4 P0: the how-to demo, not just a picture.
          FutureBuilder(future: ref.read(apiProvider).get('/activities/${_exItem[slug] ?? slug}').then((v) => v as Map?, onError: (_) => null), builder: (c, snap) {
            final a = snap.data?['animation'] as Map?;
            return a == null ? Img(e['imageKey'], h: 150) : Box(pad: const EdgeInsets.fromLTRB(8, 12, 8, 4), child: PoseDemo(a, height: 200));
          }),
          NoteCard(lx(e['title']), lx(e['summary'])),
          Wrap(spacing: 8, runSpacing: 8, children: [Pill(levelName(e['level'])), if (lx(e['area']).isNotEmpty) Pill(lx(e['area'])), Pill(exAmount(e)), Pill(t('No equipment', 'সরঞ্জাম ছাড়া'))]),
          Sec(t('How to do it', 'যেভাবে করবেন')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, s) in steps.indexed) RowTile('${n(i + 1)}. ${lx(s)}', icon: LucideIcons.check, toneIndex: 0),
          ])),
          NoteCard(t('Take care', 'সাবধানে'), t('Stop if you feel sharp pain. Slower is better than faster.', 'তীব্র ব্যথা লাগলে থেমে যান। দ্রুত করার চেয়ে ধীরে করা ভালো।'), color: ds.warningSoft),
        ]);
      });
}

/// Walks through today's exercises one by one with a countdown.
/// Phase 4 P0: "Start today's session" opens the guided player with today's routine (program day, or a starter routine).
class TodaySessionScreen extends ConsumerWidget {
  const TodaySessionScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/fitness/today-session', (d) {
        if (d['slug'] != null && d['rest'] != true) {
          WidgetsBinding.instance.addPostFrameCallback((_) { if (context.mounted) context.pushReplacement('/play/${d['slug']}'); });
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        return Screen(back: true, title: t('Rest day', 'বিশ্রামের দিন'), children: [
          const Img('art-welcome', h: 150, radius: 24),
          NoteCard(t('Today is a rest day in your program', 'আজ আপনার প্রোগ্রামে বিশ্রামের দিন'), t('Rest is part of getting stronger. A short stretch is fine if you feel like moving.', 'বিশ্রামও শক্তি বাড়ানোর অংশ। নড়াচড়া করতে চাইলে ছোট একটা স্ট্রেচ করতে পারেন।')),
        ], bottom: [Btn(t('Do a 3-minute stretch', '৩ মিনিটের স্ট্রেচ করুন'), kind: BtnKind.soft, onTap: () => context.pushReplacement('/play/warmup-3'))]);
      });
}

/// Phase 1 exercise slugs that have a guided item with a demo under another name.
const _exItem = {'wall-push-up': 'pushup-wall', 'side-stretch': 'chair-side-bend'};

class SessionPlayerScreen extends ConsumerStatefulWidget {
  const SessionPlayerScreen({super.key});
  @override
  ConsumerState<SessionPlayerScreen> createState() => _SessionState();
}

class _SessionState extends ConsumerState<SessionPlayerScreen> {
  List? list;
  int i = 0, left = 0, elapsed = 0;
  bool paused = false, saving = false, finished = false;
  Timer? timer;

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      try {
        final ex = (await ref.api.get('/exercises') as List).take(4).toList();
        if (!mounted) return;
        setState(() { list = ex; left = _secs(ex.first); });
        timer = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
      } catch (_) {
        if (mounted) setState(() => list = const []);
      }
    });
  }

  int _secs(Map e) => ((e['seconds'] as int?) ?? 40).clamp(10, 90);

  void _tick() {
    if (paused || finished || list == null) return;
    setState(() { elapsed++; left--; });
    if (left <= 0) _next();
  }

  void _next() {
    if (i + 1 >= list!.length) { _finish(); return; }
    setState(() { i++; left = _secs(list![i]); });
  }

  Future<void> _finish() async {
    timer?.cancel();
    setState(() { finished = true; saving = true; });
    final mins = (elapsed / 60).ceil().clamp(1, 120);
    await attempt(context, () async {
      await ref.api.post('/r/workouts', {'date': ymd(DateTime.now()), 'title': lx(list!.first['title']), 'minutes': mins});
      final home = await ref.api.get('/home') as Map;
      final task = [for (final g in (home['groups'] as Map).values) ...(g as List)].where((x) => x['category'] == 'FITNESS' && x['status'] == 'PENDING').firstOrNull;
      if (task != null) await ref.api.post('/tasks/${task['id']}/log', {'status': 'DONE'});
    });
    ref.reload(['/r/workouts', '/home']);
    if (mounted) setState(() => saving = false);
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (list == null) return Scaffold(backgroundColor: ds.canvas, body: const Center(child: CircularProgressIndicator()));
    if (list!.isEmpty) return Screen(back: true, title: '', children: [Empty(t('No exercises yet', 'এখনো কোনো ব্যায়াম নেই'), t('Please try again later.', 'পরে আবার চেষ্টা করুন।'))]);
    if (finished) {
      return Screen(children: [StateView(icon: LucideIcons.partyPopper, title: t('Session complete', 'সেশন শেষ'), body: t('${(elapsed / 60).ceil()} minutes of movement. Your day score went up.', '${n((elapsed / 60).ceil())} মিনিট নড়াচড়া। আপনার দিনের স্কোর বেড়েছে।'),
          action: saving ? null : t('Back to my day', 'আমার দিনে ফিরুন'), onAction: () => context.go('/home'))]);
    }
    final e = list![i] as Map;
    final total = _secs(e);
    final mm = (left ~/ 60).toString(), ss = (left % 60).toString().padLeft(2, '0');
    return Screen(back: true, title: t('Session · ${i + 1} of ${list!.length}', 'সেশন · ${n(i + 1)} / ${n(list!.length)}'), action: t('End', 'শেষ'), onAction: _finish, top: null, bottom: [
      Btn(paused ? t('Resume', 'চালিয়ে যান') : t('Pause', 'থামান'), onTap: () => setState(() => paused = !paused)),
      Btn(t('Skip this move', 'এটি বাদ দিন'), kind: BtnKind.secondary, onTap: _next),
    ], children: [
      Bar((i + 1) / list!.length),
      Center(child: SizedBox.square(dimension: 190, child: Stack(alignment: Alignment.center, children: [
        SizedBox.square(dimension: 190, child: CircularProgressIndicator(value: 1, strokeWidth: 10, color: ds.primarySoft)),
        SizedBox.square(dimension: 190, child: CircularProgressIndicator(value: 1 - left / total, strokeWidth: 10, color: ds.accent, strokeCap: StrokeCap.round)),
        Column(mainAxisSize: MainAxisSize.min, children: [Tx(n('$mm:$ss'), (ty) => ty.display), Tx(t('seconds left', 'সময় বাকি'), (ty) => ty.caption, color: ds.text2)]),
      ]))),
      Column(children: [Tx(lx(e['title']), (ty) => ty.titleL, align: TextAlign.center), gap8, Tx(lx(e['summary']), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center)]),
      Stats([(exAmount(e), t('Target', 'লক্ষ্য')), ('${n(i + 1)} / ${n(list!.length)}', t('Move', 'ধাপ')), (n('${elapsed ~/ 60}:${(elapsed % 60).toString().padLeft(2, '0')}'), t('Elapsed', 'পার হয়েছে'))]),
      if (i + 1 < list!.length) NoteCard(t('Next up', 'এরপর'), t('Rest a moment, then ${lx(list![i + 1]['title'])}', 'একটু বিশ্রাম, তারপর ${lx(list![i + 1]['title'])}')),
    ]);
  }
}
