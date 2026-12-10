import 'dart:async';

import '../ui/kit.dart';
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
          Btn(t('Build my own plan', 'নিজের পরিকল্পনা তৈরি করুন'), kind: BtnKind.soft, icon: LucideIcons.sparkles, onTap: () => context.push('/program-wizard')),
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

/// Four steps: goal, your life, plan preview, schedule.
class ProgramWizardScreen extends ConsumerStatefulWidget {
  const ProgramWizardScreen({super.key, this.programId});
  final String? programId;
  @override
  ConsumerState<ProgramWizardScreen> createState() => _WizardState();
}

class _WizardState extends ConsumerState<ProgramWizardScreen> {
  late int step = widget.programId == null ? 0 : 1;
  late String? pid = widget.programId;
  int minutes = 20, perWeek = 5, level = 0, tod = 0;
  final keep = <int>{};
  final notes = TextEditingController();
  Set<String> days = {'SA', 'SU', 'MO', 'WE', 'TH'};
  String time = '06:30';
  DateTime start = DateTime.now();
  bool remind = true, clearPrayer = true, busy = false;

  @override
  Widget build(BuildContext context) => Load('/programs', (rows) {
        final ds = context.ds;
        final all = rows as List;
        final p = all.where((x) => x['id'] == pid).firstOrNull as Map?;
        final head = Column(children: [
          Row(children: [
            CircleBtn(LucideIcons.chevronLeft, onTap: () => step == 0 || (step == 1 && widget.programId != null) ? context.pop() : setState(() => step--)), gap12,
            Expanded(child: Tx(t('New program · ${step + 1} of 4', 'নতুন প্রোগ্রাম · ${n(step + 1)} / ৪'), (ty) => ty.titleM)),
          ]), gap12, StepBar(step + 1, 4),
        ]);
        Widget title(String a, String b) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(a, (ty) => ty.titleL), gap4, Tx(b, (ty) => ty.bodyM, color: ds.text2)]);
        switch (step) {
          case 0:
            return Screen(top: head, bottom: [Btn(t('Next', 'পরবর্তী'), onTap: pid == null ? null : () => setState(() => step = 1))], children: [
              title(t('What do you want to work on?', 'কোন বিষয়ে কাজ করতে চান?'), t('Pick one goal. You can run more programs later.', 'একটি লক্ষ্য বেছে নিন। পরে আরও প্রোগ্রাম চালাতে পারবেন।')),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                for (final (i, x) in all.indexed) RowTile(lx(x['title']), icon: catIcon(x['category']), toneIndex: i, sub: lx(x['summary']), trail: RadioDot(pid == x['id']),
                    onTap: () => setState(() { pid = x['id']; minutes = x['minutes'] ?? 20; })),
              ])),
            ]);
          case 1:
            const mins = [10, 20, 30, 45];
            final lv = [t('Just starting', 'সবে শুরু'), t('Some experience', 'কিছু অভিজ্ঞতা'), t('Regular', 'নিয়মিত')];
            final km = [t('Knee pain', 'হাঁটুর ব্যথা'), t('Back pain', 'পিঠের ব্যথা'), t('No equipment', 'সরঞ্জাম নেই'), t('Fasting days', 'রোজার দিন')];
            return Screen(top: head, bottom: [Btn(t('Build my plan', 'আমার পরিকল্পনা তৈরি করুন'), onTap: () => setState(() => step = 2))], children: [
              title(t('Make it fit your life', 'আপনার জীবনের সাথে মানিয়ে নিন'), t('So the plan is realistic for you.', 'যাতে পরিকল্পনাটি আপনার জন্য বাস্তবসম্মত হয়।')),
              Sec(t('Time each day', 'প্রতিদিনের সময়')),
              Chips([for (final m in mins) m == 45 ? t('45 min+', '৪৫ মিনিট+') : t('$m min', '${n(m)} মিনিট')], isOn: (i) => mins[i] == minutes, onTap: (i) => setState(() => minutes = mins[i])),
              Sec(t('Days per week', 'সপ্তাহে কত দিন')),
              Chips([for (var d = 3; d <= 7; d++) n(d)], isOn: (i) => i + 3 == perWeek, onTap: (i) => setState(() { perWeek = i + 3; days = dayCodes.take(perWeek).toSet(); })),
              Sec(t('Your level', 'আপনার স্তর')),
              Chips(lv, isOn: (i) => i == level, onTap: (i) => setState(() => level = i)),
              Sec(t('Anything to keep in mind?', 'কিছু মাথায় রাখতে হবে?')),
              Chips(km, isOn: keep.contains, onTap: (i) => setState(() => keep.contains(i) ? keep.remove(i) : keep.add(i))),
              Field(t('Other notes (optional)', 'অন্য কিছু (ঐচ্ছিক)'), notes, hint: t('Tell us anything else', 'আর কিছু থাকলে জানান')),
            ]);
          case 2:
            return Load('/programs/$pid', (d) {
              final steps = (d['steps'] as List?) ?? const [];
              final weeks = ((d['durationDays'] as int) / 7).ceil();
              return Screen(top: head, bottom: [Btn(t('Looks good', 'ঠিক আছে'), onTap: () => setState(() => step = 3)), Btn(t('Change my answers', 'উত্তর বদলান'), kind: BtnKind.secondary, onTap: () => setState(() => step = 1))], children: [
                title(t('Your $weeks week plan', 'আপনার ${n(weeks)} সপ্তাহের পরিকল্পনা'), t('A gentle start, then a little more each week.', 'হালকা শুরু, তারপর প্রতি সপ্তাহে একটু একটু বেশি।')),
                Stats([(n(weeks), t('Weeks', 'সপ্তাহ')), (n(perWeek), t('Days / week', 'দিন / সপ্তাহ')), (t('$minutes min', '${n(minutes)} মিনিট'), t('Per day', 'প্রতিদিন'))]),
                Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                  for (final (i, s) in steps.indexed) RowTile(t('Week ${s['week']} · ${lx(s['title'])}', 'সপ্তাহ ${n(s['week'])} · ${lx(s['title'])}'), icon: LucideIcons.flame, toneIndex: i, sub: lx(s['detail'])),
                ])),
                NoteCard(t('This is general guidance', 'এটি সাধারণ পরামর্শ'), t('Please check with a doctor first if you have a health condition.', 'কোনো শারীরিক সমস্যা থাকলে আগে ডাক্তারের পরামর্শ নিন।'), color: ds.infoSoft),
              ]);
            });
          default:
            final labels = dayLabels();
            const tods = ['MORNING', 'AFTERNOON', 'EVENING'];
            return Screen(top: head, bottom: [
              Btn(t('Start program', 'প্রোগ্রাম শুরু করুন'), busy: busy, onTap: days.isEmpty ? null : () async {
                setState(() => busy = true);
                final ok = await attempt(context, () async {
                  await ref.api.post('/programs/$pid/enroll', {'days': dayCodes.where(days.contains).toList(), 'minutes': minutes, 'timeOfDay': tods[tod], 'time': time, 'startDate': ymd(start),
                    'answers': {'level': level, 'keepInMind': keep.toList(), 'notes': notes.text.trim(), 'remind': remind, 'clearOfPrayer': clearPrayer}});
                });
                if (!context.mounted) return;
                setState(() => busy = false);
                if (ok) { ref.reload(['/programs', '/home', '/programs/$pid']); toast(context, t('Program started. It is in your day now.', 'প্রোগ্রাম শুরু হয়েছে। এটি এখন আপনার দিনে আছে।')); context.pop(); }
              }),
            ], children: [
              title(t('When should it happen?', 'কখন করবেন?'), t('We add these to your day and remind you.', 'আমরা এগুলো আপনার দিনে যোগ করি এবং মনে করিয়ে দিই।')),
              if (p != null) Tx(lx(p['title']), (ty) => ty.label, color: ds.brand),
              Sec(t('Days', 'দিন')),
              Chips(labels, isOn: (i) => days.contains(dayCodes[i]), onTap: (i) => setState(() => days.contains(dayCodes[i]) ? days.remove(dayCodes[i]) : days.add(dayCodes[i]))),
              Sec(t('Time', 'সময়')),
              Chips([t('Morning', 'সকাল'), t('Afternoon', 'দুপুর'), t('Evening', 'সন্ধ্যা')], isOn: (i) => i == tod, onTap: (i) => setState(() { tod = i; time = ['06:30', '15:00', '18:30'][i]; })),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                RowTile(t('Start time', 'শুরুর সময়'), icon: LucideIcons.clock, trailText: clock(time), onTap: () async { final v = await pickTime(context, time); if (v != null) setState(() => time = v); }),
                RowTile(t('Start date', 'শুরুর তারিখ'), icon: LucideIcons.calendar, toneIndex: 1, trailText: relDay(start), onTap: () async {
                  final v = await showDatePicker(context: context, initialDate: start, firstDate: DateTime.now().subtract(const Duration(days: 1)), lastDate: DateTime.now().add(const Duration(days: 60)));
                  if (v != null) setState(() => start = v);
                }),
              ])),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                RowTile(t('Remind me', 'মনে করিয়ে দিন'), icon: LucideIcons.bell, sub: t('10 minutes before', '১০ মিনিট আগে'), trail: Sw(remind, onChanged: (v) => setState(() => remind = v))),
                RowTile(t('Keep clear of prayer times', 'নামাজের সময় এড়িয়ে চলুন'), icon: LucideIcons.moon, toneIndex: 3, sub: t('Moves the reminder to after prayer', 'রিমাইন্ডার নামাজের পরে সরিয়ে দেয়'), trail: Sw(clearPrayer, onChanged: (v) => setState(() => clearPrayer = v))),
              ])),
            ]);
        }
      });
}

// ---- Fitness -------------------------------------------------------------------------------------------------------

class FitnessScreen extends ConsumerWidget {
  const FitnessScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/programs', (rows) => Load('/exercises', (ex) => Load('/r/workouts', (logs) {
        final ds = context.ds;
        final p = (rows as List).where((x) => x['category'] == 'FITNESS' && x['enrollment']?['status'] == 'ACTIVE').firstOrNull;
        final list = (ex as List).take(4).toList();
        final today = ymd(DateTime.now());
        final doneToday = (logs as List).where((w) => w['date'] == today).toList();
        final mins = p?['enrollment']?['minutes'] ?? 20;
        return Screen(back: true, title: t('Today’s session', 'আজকের সেশন'), action: t('Library', 'সব ব্যায়াম'), onAction: () => context.push('/workouts'), bottom: [
          Btn(doneToday.isEmpty ? t('Start session', 'সেশন শুরু করুন') : t('Do it again', 'আবার করুন'), onTap: () => context.push('/fitness/session')),
        ], children: [
          if (p != null) Tx(t('DAY ${p['enrollment']['day']} OF ${p['enrollment']['of']} · ${lx(p['title'])}', '${n(p['enrollment']['of'])} দিনের ${n(p['enrollment']['day'])} নম্বর দিন · ${lx(p['title'])}'), (ty) => ty.caption, color: ds.brand)
          else NoteCard(t('No fitness program yet', 'এখনো কোনো ব্যায়াম প্রোগ্রাম নেই'), t('You can still do today’s short session, or start a program for a daily plan.', 'তবু আজকের ছোট সেশনটি করতে পারেন, অথবা প্রতিদিনের পরিকল্পনার জন্য একটি প্রোগ্রাম শুরু করুন।'), onTap: () => context.go('/programs')),
          Img(p?['imageKey'] ?? 'art-walk', h: 150),
          Stats([(t('$mins min', '${n(mins)} মিনিট'), t('Total time', 'মোট সময়')), (n(list.length), t('Exercises', 'ব্যায়াম')), ('+${n(8)}', t('Score', 'স্কোর'))], colored: true),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, e) in list.indexed) RowTile(lx(e['title']), icon: i == 0 ? LucideIcons.footprints : i == 1 ? LucideIcons.flame : LucideIcons.heart, toneIndex: i, sub: exAmount(e),
                trailText: doneToday.isNotEmpty ? t('Done', 'সম্পন্ন') : i == 0 ? t('Next', 'পরবর্তী') : null, trailColor: ds.text2, onTap: () => context.push('/exercise/${e['slug']}')),
          ])),
          if (doneToday.isNotEmpty) NoteCard(t('Done for today', 'আজকের জন্য শেষ'), t('${doneToday.first['title']} · ${doneToday.first['minutes']} min. Well done.', '${doneToday.first['title']} · ${n(doneToday.first['minutes'])} মিনিট। দারুণ।'), color: ds.successSoft),
        ]);
      })));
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
