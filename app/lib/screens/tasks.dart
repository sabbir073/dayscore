import 'dart:async';

import '../core/p4.dart' show scheduleTaskReminders;
import '../ui/kit.dart';
import 'home.dart';
import 'onboarding.dart' show dayCodes, dayLabels;

const taskCats = ['FAITH', 'FITNESS', 'FOOD', 'STUDY', 'FINANCE', 'FAMILY', 'MIND', 'WORK', 'SLEEP', 'CUSTOM'];

/// The sheet that opens when a task is tapped: done, move, rest, edit or remove.
/// Phase 4 11.3: the one-tap "why" card. Lines come from the task's template, circle, program, routine and health profile.
Future<void> showWhy(BuildContext context, WidgetRef ref, Map task) => sheet(context, (c) => Load('/tasks/${task['id']}/why', bare: true, (w) {
      final lines = (w['lines'] as List);
      final label = {'TEMPLATE': t('Why it helps', 'কেন উপকারী'), 'CATEGORY': t('Why it helps', 'কেন উপকারী'), 'BENEFIT': t('What it does', 'এটি কী করে'), 'CIRCLE': t('Your circle', 'আপনার সার্কেল'), 'PROGRAM': t('Your program', 'আপনার প্রোগ্রাম'), 'ADJUSTED': t('Made for you', 'আপনার জন্য')};
      return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [const IconBadge(LucideIcons.lightbulb), gap12, Expanded(child: Tx(lx(task['title']), (ty) => ty.titleM))]), gap16,
        for (final l in lines) Padding(padding: const EdgeInsets.only(bottom: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(label[l['kind']] ?? '', (ty) => ty.caption, color: c.ds.brand), gap4, Tx(lx(l['text']), (ty) => ty.bodyM),
        ])),
        Tx(t('Worth +${w['weight']} points in today’s score.', 'আজকের স্কোরে +${n(w['weight'])} পয়েন্ট।'), (ty) => ty.caption, color: c.ds.text2), gap12,
        Btn(t('Got it', 'বুঝেছি'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c)),
      ]);
    }));

Future<void> showTaskActions(BuildContext context, WidgetRef ref, Map task, String date) => sheet(context, (c) {
      final ds = c.ds;
      final done = task['status'] == 'DONE';
      Widget row(IconData icon, String label, String? sub, VoidCallback tap, {int tn = 0, bool chev = false}) =>
          RowTile(label, icon: icon, sub: sub, toneIndex: tn, chev: chev, onTap: () { Navigator.pop(c); tap(); });
      final time = clock(task['time']);
      return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(lx(task['title']), (ty) => ty.titleM), gap4,
        Tx('${catName(task['category'])}${time.isEmpty ? '' : ' · ${t('today', 'আজ')}, $time'} · +${n(task['weight'])}', (ty) => ty.caption, color: ds.text2), gap12,
        row(LucideIcons.info, t('Why this task?', 'কেন এই কাজ?'), null, () => showWhy(context, ref, task), tn: 3, chev: true),
        if (task['routineId'] != null && !done) row(LucideIcons.play, t('Start guided session', 'গাইডেড সেশন শুরু'), t('Timer and steps; marks it done at the end', 'টাইমার ও ধাপসহ; শেষে নিজেই সম্পন্ন হবে'), () => context.push('/play/${task['routineId']}?task=${task['id']}'), tn: 2, chev: true),
        if (task['hifzId'] != null && !done) row(LucideIcons.brain, t('Open hifz revision', 'হিফজ রিভিশন খুলুন'), t('Marks it done when you revise', 'রিভিশন দিলে নিজেই সম্পন্ন হবে'), () => context.push('/hifz'), tn: 2, chev: true),
        if (task['circleId'] != null) row(LucideIcons.usersRound, t('Open circle', 'সার্কেল খুলুন'), null, () => context.push('/circles/${task['circleId']}'), chev: true),
        row(done ? LucideIcons.undo2 : LucideIcons.check, done ? t('Mark as not done', 'হয়নি হিসেবে চিহ্নিত করুন') : t('Mark as done', 'সম্পন্ন হিসেবে চিহ্নিত করুন'), null, () => logTask(ref, task['id'], done ? 'PENDING' : 'DONE', date: date), tn: 1),
        row(LucideIcons.calendar, t('Move to tomorrow', 'আগামীকালে সরান'), t('It leaves today’s score', 'আজকের স্কোর থেকে বাদ যাবে'), () => logTask(ref, task['id'], 'MOVED', date: date)),
        row(LucideIcons.moon, t('Rest today', 'আজ বিশ্রাম'), t('Does not hurt your consistency', 'আপনার ধারাবাহিকতায় প্রভাব ফেলে না'), () => logTask(ref, task['id'], 'RESTED', date: date), tn: 3),
        row(LucideIcons.chartColumn, t('See this habit', 'এই অভ্যাসটি দেখুন'), null, () => context.push('/habit/${task['id']}'), tn: 2, chev: true),
        row(LucideIcons.pencil, t('Edit task', 'কাজ সম্পাদনা'), null, () => context.push('/task/new?id=${task['id']}'), chev: true),
        row(LucideIcons.trash2, t('Remove task', 'কাজ মুছুন'), null, () async {
          if (!await confirm(context, t('Remove this task?', 'এই কাজটি মুছবেন?'), t('It will no longer appear in your day. Past days stay as they were.', 'এটি আর আপনার দিনে দেখা যাবে না। আগের দিনগুলো যেমন ছিল তেমনই থাকবে।'), t('Remove', 'মুছুন'), danger: true)) return;
          if (!context.mounted) return;
          await attempt(context, () => ref.api.delete('/tasks/${task['id']}'));
          ref.reload(['/home', '/tasks']);
        }),
        gap8, Btn(t('Cancel', 'বাতিল'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c)),
      ]);
    });

/// Parts of the day in the Figma "Add task" chips, with the default time each one starts at.
const _parts = [('DAWN', 'MORNING', '05:00'), ('MORNING', 'MORNING', '08:00'), ('NOON', 'MIDDAY', '13:00'), ('AFTERNOON', 'AFTERNOON', '16:00'), ('EVENING', 'EVENING', '18:30'), ('NIGHT', 'NIGHT', '21:00')];
List<String> _partNames() => [t('Dawn', 'ভোর'), t('Morning', 'সকাল'), t('Noon', 'দুপুর'), t('Afternoon', 'বিকেল'), t('Evening', 'সন্ধ্যা'), t('Night', 'রাত')];
int _partOf(String? hm) {
  final h = int.tryParse((hm ?? '').split(':').first);
  if (h == null) return 1;
  return h < 7 ? 0 : h < 12 ? 1 : h < 15 ? 2 : h < 18 ? 3 : h < 20 ? 4 : 5;
}

String repeatText(String? rrule) {
  final r = rrule ?? 'FREQ=DAILY';
  if (r == 'FREQ=DAILY') return t('Every day', 'প্রতিদিন');
  if (r.startsWith('FREQ=ONCE')) return t('Once', 'একবার');
  final m = RegExp(r'BYDAY=([A-Z,]+)').firstMatch(r);
  if (m == null) return t('Every day', 'প্রতিদিন');
  final labels = dayLabels();
  return dayCodes.indexed.where((e) => m[1]!.split(',').contains(e.$2)).map((e) => labels[e.$1]).join(', ');
}

String weightText(num w) => w >= 5 ? t('$w (main task)', '${n(w)} (মূল কাজ)') : t('$w', n(w));

/// Figma 14 "New task": name, how it is done (one tap, timer, count), part of day, then time, repeat, weight and reminder.
class TaskEditScreen extends ConsumerStatefulWidget {
  const TaskEditScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<TaskEditScreen> createState() => _TaskEditState();
}

class _TaskEditState extends ConsumerState<TaskEditScreen> {
  final title = TextEditingController();
  String cat = 'CUSTOM', mode = 'TAP';
  int target = 10, part = 1;
  String? time;
  int weight = 4;
  bool remind = true;
  Set<String> days = {...dayCodes};
  bool busy = false, loaded = false;

  @override
  void initState() {
    super.initState();
    if (widget.id == null) { loaded = true; return; }
    Future.microtask(() async {
      try {
        final rows = await ref.api.get('/tasks?all=1') as List;
        final x = rows.firstWhere((r) => r['id'] == widget.id, orElse: () => null);
        if (x != null) {
          title.text = lx(x['title']); cat = x['category']; time = x['time']; weight = x['weight']; part = _partOf(time);
          mode = x['mode'] ?? 'TAP'; target = x['target'] ?? target; remind = x['remind'] != false;
          final m = RegExp(r'BYDAY=([A-Z,]+)').firstMatch(x['rrule'] ?? '');
          if (m != null) days = m[1]!.split(',').toSet();
        }
      } catch (_) {}
      if (mounted) setState(() => loaded = true);
    });
  }

  Future<void> save() async {
    if (title.text.trim().isEmpty) return toast(context, t('Give the task a name.', 'কাজটির একটি নাম দিন।'));
    setState(() => busy = true);
    final at = time ?? _parts[part].$3;
    final body = {
      'title': title.text.trim(), 'category': cat, 'time': at, 'timeOfDay': _parts[part].$2, 'weight': weight, 'icon': _iconFor(cat),
      'mode': mode, 'target': target, 'remind': remind,
      'rrule': days.length == 7 || days.isEmpty ? 'FREQ=DAILY' : 'FREQ=WEEKLY;BYDAY=${dayCodes.where(days.contains).join(',')}',
    };
    final ok = await attempt(context, () async { widget.id == null ? await ref.api.post('/tasks', body) : await ref.api.patch('/tasks/${widget.id}', body); });
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { ref.reload(['/home', '/tasks', '/tasks?all=1', if (widget.id != null) '/tasks/${widget.id}/stats']); unawaited(TaskReminders.sync(ref)); context.pop(); }
  }

  String _iconFor(String c) => switch (c) { 'FAITH' => 'moon', 'FITNESS' => 'dumbbell', 'FOOD' => 'utensils', 'STUDY' => 'book', 'FINANCE' => 'wallet', 'FAMILY' => 'users', 'MIND' => 'heart', 'WORK' => 'briefcase', 'SLEEP' => 'bed', _ => 'check' };

  Future<void> pickRepeat() async {
    final labels = dayLabels();
    await sheet(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('Repeat on', 'যেদিন হবে'), (ty) => ty.titleM), gap12,
      Chips(labels, isOn: (i) => days.contains(dayCodes[i]), onTap: (i) { set(() => days.contains(dayCodes[i]) ? days.remove(dayCodes[i]) : days.add(dayCodes[i])); setState(() {}); }),
      gap16, Btn(t('Done', 'ঠিক আছে'), onTap: () => Navigator.pop(c)),
    ])));
  }

  Future<void> pickWeight() async {
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('Importance (weight)', 'গুরুত্ব (ওজন)'), (ty) => ty.titleM), gap4,
      Tx(t('Heavier tasks count for more of your day score.', 'বেশি ওজনের কাজ দিনের স্কোরে বেশি গোনা হয়।'), (ty) => ty.bodyS), gap12,
      Wrap(spacing: 8, runSpacing: 8, children: [for (var w = 1; w <= 10; w++) Pill(n(w), selected: w == weight, onTap: () { setState(() => weight = w); Navigator.pop(c); })]),
    ]));
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (!loaded) return Scaffold(backgroundColor: ds.canvas, body: const Center(child: CircularProgressIndicator()));
    final parts = _partNames();
    Widget label(String s) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Tx(s, (ty) => ty.caption, color: ds.text2));
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
        CircleBtn(LucideIcons.x, size: 40, bg: ds.surface, label: t('Close', 'বন্ধ'), onTap: () => context.pop()),
        Expanded(child: Tx(widget.id == null ? t('New task', 'নতুন কাজ') : t('Edit task', 'কাজ সম্পাদনা'), (ty) => ty.titleS, align: TextAlign.center)),
        const SizedBox(width: 40),
      ]))),
      Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 16), children: [
        label(t('Task name', 'কাজের নাম')),
        TextField(controller: title, autofocus: widget.id == null, style: context.ty.bodyM,
            decoration: InputDecoration(hintText: t('Read 30 minutes', 'বই পড়া ৩০ মিনিট'), filled: true, fillColor: ds.surface, contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.border)), enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.border)),
                focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.primary, width: 1.5)))),
        gap16,
        label(t('How it is done', 'কীভাবে শেষ হবে')),
        Wrap(spacing: 8, runSpacing: 8, children: [
          Pill(t('One tap', 'এক ট্যাপ'), selected: mode == 'TAP', onTap: () => setState(() => mode = 'TAP')),
          Pill(t('Timer', 'টাইমার'), selected: mode == 'TIMER', onTap: () => setState(() { mode = 'TIMER'; target = target > 120 ? 10 : target; })),
          Pill(t('Count (e.g. 8 glasses)', 'গণনা (যেমন ৮ গ্লাস)'), selected: mode == 'COUNT', onTap: () => setState(() { mode = 'COUNT'; target = target > 50 ? 8 : target; })),
        ]),
        if (mode != 'TAP') Padding(padding: const EdgeInsets.only(top: 12), child: Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: RowTile(
          mode == 'TIMER' ? t('Minutes', 'মিনিট') : t('Target count', 'লক্ষ্য সংখ্যা'), icon: mode == 'TIMER' ? LucideIcons.timer : LucideIcons.hash,
          trail: Row(mainAxisSize: MainAxisSize.min, children: [
            IconButton(onPressed: target > 1 ? () => setState(() => target -= mode == 'TIMER' && target > 5 ? 5 : 1) : null, icon: Icon(LucideIcons.minus, size: 18, color: ds.icon)),
            Tx(n(target), (ty) => ty.label, color: ds.brand),
            IconButton(onPressed: () => setState(() => target += mode == 'TIMER' && target >= 5 ? 5 : 1), icon: Icon(LucideIcons.plus, size: 18, color: ds.icon)),
          ]),
        ))),
        gap16,
        label(t('Part of the day', 'দিনের কোন সময়')),
        Wrap(spacing: 8, runSpacing: 8, children: [for (var i = 0; i < parts.length; i++) Pill(parts[i], selected: part == i, onTap: () => setState(() { part = i; time = null; }))]),
        gap16,
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
          RowTile(t('Set time', 'নির্দিষ্ট সময়'), icon: LucideIcons.clock, trailText: clock(time ?? _parts[part].$3), chev: true, onTap: () async {
            final v = await pickTime(context, time ?? _parts[part].$3);
            if (v != null) setState(() { time = v; part = _partOf(v); });
          }),
          RowTile(t('Repeat', 'পুনরাবৃত্তি'), icon: LucideIcons.repeat, trailText: days.length == 7 || days.isEmpty ? t('Every day', 'প্রতিদিন') : repeatText('FREQ=WEEKLY;BYDAY=${dayCodes.where(days.contains).join(',')}'), chev: true, onTap: pickRepeat),
          RowTile(t('Importance (weight)', 'গুরুত্ব (ওজন)'), icon: LucideIcons.star, trailText: n(weight), chev: true, onTap: pickWeight),
          RowTile(t('Reminder', 'রিমাইন্ডার'), icon: LucideIcons.bell, trail: Sw(remind, onChanged: (v) => setState(() => remind = v))),
        ])),
        gap16,
        label(t('Area', 'ক্ষেত্র')),
        Chips([for (final c in taskCats) catName(c)], isOn: (i) => taskCats[i] == cat, onTap: (i) => setState(() => cat = taskCats[i])),
      ])),
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(widget.id == null ? t('Add task', 'কাজ যোগ করুন') : t('Save changes', 'পরিবর্তন সেভ করুন'), busy: busy, onTap: save)),
    ])));
  }
}

/// Figma 13 "Task detail": the task card, the last 7 days, reminder / repeat / weight, then Done (or the timer / counter) and Skip today.
class TaskDetailScreen extends ConsumerStatefulWidget {
  const TaskDetailScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<TaskDetailScreen> createState() => _TaskDetailState();
}

class _TaskDetailState extends ConsumerState<TaskDetailScreen> {
  Timer? timer;
  int left = 0;
  bool running = false;

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  void reload() => ref.reload(['/tasks/${widget.id}/stats', '/home', '/faith/today']);

  void startTimer(int minutes, String date) {
    setState(() { running = true; left = left > 0 ? left : minutes * 60; });
    timer?.cancel();
    timer = Timer.periodic(const Duration(seconds: 1), (_) async {
      if (!mounted) return;
      if (left <= 1) {
        timer?.cancel();
        setState(() { running = false; left = 0; });
        await logTask(ref, widget.id, 'DONE', date: date);
        reload();
        if (mounted) toast(context, t('Time is up. Marked done.', 'সময় শেষ। সম্পন্ন হিসেবে চিহ্নিত হয়েছে।'));
        return;
      }
      setState(() => left--);
    });
  }

  @override
  Widget build(BuildContext context) => Load('/tasks/${widget.id}/stats', (s) {
        final ds = context.ds;
        final task = s['task'] as Map;
        final week = s['week'] as List;
        final today = (s['today'] as Map?) ?? const {};
        final date = (s['date'] ?? ymd(DateTime.now())).toString();
        final done = today['status'] == 'DONE';
        final mode = (task['mode'] ?? 'TAP').toString();
        final target = (task['target'] ?? 1) as int;
        final progress = (today['progress'] ?? 0) as int;
        final doneDays = week.where((d) => d['status'] == 'DONE').length;
        final planned = week.where((d) => d['status'] != null).length;
        final time = clock(task['time']);
        final remindAt = task['time'] == null ? null : () {
          final p = (task['time'] as String).split(':');
          final d = DateTime(2000, 1, 1, int.parse(p[0]), int.parse(p[1])).subtract(const Duration(minutes: 15));
          return clockOf(d);
        }();
        final dayNames = [for (final d in week) dayShort(parseDay(d['date'])!)];
        String mmss(int sec) => '${sec ~/ 60}:${(sec % 60).toString().padLeft(2, '0')}';

        final primary = done
            ? Btn(t('Done today · undo', 'আজ হয়ে গেছে · ফেরান'), kind: BtnKind.secondary, icon: LucideIcons.undo2, onTap: () async { await logTask(ref, widget.id, 'PENDING', date: date); reload(); })
            : mode == 'TIMER'
                ? Btn(running ? t('Pause · ${mmss(left)}', 'থামান · ${n(mmss(left))}') : left > 0 ? t('Resume · ${mmss(left)}', 'আবার শুরু · ${n(mmss(left))}') : t('Start ${target}-minute timer', '${n(target)} মিনিটের টাইমার শুরু'),
                    icon: running ? LucideIcons.pause : LucideIcons.play, onTap: () { if (running) { timer?.cancel(); setState(() => running = false); } else { startTimer(target, date); } })
                : mode == 'COUNT'
                    ? Btn(t('+1 · $progress of $target', '+১ · ${n(target)}-এর ${n(progress)}'), icon: LucideIcons.plus, onTap: () async {
                        await attempt(context, () => ref.api.post('/tasks/${widget.id}/progress', {'add': 1, 'date': date}));
                        reload();
                      })
                    : Btn(t('Done', 'হয়ে গেছে'), onTap: () async { await logTask(ref, widget.id, 'DONE', date: date); reload(); if (context.mounted) context.pop(); });

        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.surface, onTap: () => context.pop()),
            const Spacer(),
            CircleBtn(LucideIcons.ellipsis, size: 40, bg: ds.surface, label: t('More', 'আরও'), onTap: () => showTaskActions(context, ref, {...task, 'status': today['status'] ?? 'PENDING'}, date)),
          ])),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 16), children: [
            Container(padding: const EdgeInsets.fromLTRB(20, 20, 20, 20), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), boxShadow: ds.cardShadow), child: Column(children: [
              Container(width: 64, height: 64, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.primarySoft), child: Icon(ic(task['icon']), size: 28, color: ds.brand)),
              gap12,
              Tx(lx(task['title']), (ty) => ty.titleL, align: TextAlign.center),
              gap12,
              Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8, children: [
                if (time.isNotEmpty) SoftPill(time, icon: LucideIcons.clock, bg: ds.muted, fg: ds.text2),
                SoftPill(catName(task['category'])),
                SoftPill(t('Weight ${task['weight']}${(task['weight'] as num) >= 5 ? ' · main' : ''}', 'ওজন ${n(task['weight'])}${(task['weight'] as num) >= 5 ? ' · মূল' : ''}'), icon: LucideIcons.star, bg: ds.accentSoft, fg: ds.accentStrong),
                if (mode == 'COUNT') SoftPill(t('$progress/$target today', 'আজ ${n(progress)}/${n(target)}'), icon: LucideIcons.hash, bg: ds.infoSoft, fg: Ds.info),
                if (mode == 'TIMER') SoftPill(t('$target min', '${n(target)} মিনিট'), icon: LucideIcons.timer, bg: ds.infoSoft, fg: Ds.info),
              ]),
            ])),
            gap24,
            Row(children: [
              Expanded(child: Tx(t('Last 7 days', 'শেষ ৭ দিন'), (ty) => ty.h2)),
              Tx('${n(doneDays)}/${n(planned)}', (ty) => ty.bodyS, color: ds.text2),
            ]),
            gap12,
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 14), child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
              for (final (i, d) in week.indexed) Column(children: [
                Container(width: 34, height: 34, decoration: BoxDecoration(shape: BoxShape.circle, color: d['status'] == 'DONE' ? ds.primary : d['status'] == 'RESTED' ? ds.primarySoft : ds.track),
                    child: d['status'] == 'DONE' ? const Icon(LucideIcons.check, size: 18, color: Colors.white) : null),
                gap4,
                Tx(dayNames[i], (ty) => ty.caption, color: ds.text2),
              ]),
            ])),
            gap16,
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              RowTile(t('Reminder', 'রিমাইন্ডার'), icon: LucideIcons.bell, sub: remindAt == null ? t('Set a time to get a reminder', 'রিমাইন্ডারের জন্য সময় দিন') : t('15 minutes before · $remindAt', '১৫ মিনিট আগে · $remindAt'),
                  trail: Sw(task['remind'] != false, onChanged: (v) async {
                    await attempt(context, () => ref.api.patch('/tasks/${widget.id}', {'remind': v}));
                    reload();
                    unawaited(TaskReminders.sync(ref));
                  })),
              RowTile(t('Repeat', 'পুনরাবৃত্তি'), icon: LucideIcons.repeat, trailText: repeatText(task['rrule']), chev: true, onTap: () => context.push('/task/new?id=${widget.id}')),
              RowTile(t('Score weight', 'স্কোরে ওজন'), icon: LucideIcons.star, trailText: weightText(task['weight'] as num), chev: true, onTap: () => context.push('/task/new?id=${widget.id}')),
            ])),
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Column(children: [
            primary,
            if (!done) ...[gap8, Btn(t('Skip today', 'আজ বাদ দিন'), kind: BtnKind.secondary, onTap: () async {
              timer?.cancel();
              await logTask(ref, widget.id, 'RESTED', date: date);
              reload();
              if (context.mounted) context.pop();
            })],
          ])),
        ])));
      });
}

/// Figma 15 "My task list": every task by part of the day, each with an on/off switch (off = paused, not deleted).
class ManageTasksScreen extends ConsumerWidget {
  const ManageTasksScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/tasks?all=1', (rows) {
        final ds = context.ds;
        final list = [for (final x in rows as List) (x as Map)];
        final parts = _partNames();
        final groups = <int, List<Map>>{};
        for (final x in list) { groups.putIfAbsent(x['time'] == null ? 1 : _partOf(x['time']), () => []).add(x); }
        return Screen(back: true, title: t('My task list', 'আমার কাজের তালিকা'), actionIcon: LucideIcons.plus, onAction: () => context.push('/task/new'), children: [
          Box(color: ds.primarySoft, shadow: false, pad: const EdgeInsets.all(14), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(LucideIcons.info, size: 20, color: ds.brand), gap12,
            Expanded(child: Tx(t('This list was made from your faith, work and goals. Switch tasks on or off, or change their time.', 'তালিকাটি আপনার ধর্ম, পেশা ও লক্ষ্য দেখে সাজানো। চালু/বন্ধ করুন, সময় বদলান।'), (ty) => ty.bodyS, color: ds.text)),
          ])),
          if (list.isEmpty) Empty(t('No tasks yet', 'এখনো কোনো কাজ নেই'), t('Add the first one with +.', '+ চেপে প্রথম কাজটি যোগ করুন।')),
          for (final g in groups.keys.toList()..sort()) Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(parts[g], (ty) => ty.titleS, color: ds.text2), gap8,
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final x in groups[g]!) RowTile(lx(x['title']), icon: ic(x['icon']),
                  sub: [if (x['time'] != null) clock(x['time']) else t('All day', 'সারাদিন'), t('weight ${x['weight']}', 'ওজন ${n(x['weight'])}')].join(' · '),
                  onTap: () => context.push('/task/${x['id']}'),
                  trail: Sw(x['paused'] != true, onChanged: (v) async {
                    await attempt(context, () => ref.api.patch('/tasks/${x['id']}', {'paused': !v}));
                    ref.reload(['/tasks?all=1', '/tasks', '/home']);
                    unawaited(TaskReminders.sync(ref));
                  })),
            ])),
          ]),
        ]);
      });
}

/// Phone reminders for timed tasks (15 minutes before), for today and tomorrow; rescheduled when tasks change or the app opens.
class TaskReminders {
  static Future<void> sync(WidgetRef ref) async {
    try {
      final rows = await ref.api.get('/tasks') as List;
      await scheduleTaskReminders([
        for (final x in rows) if (x['remind'] != false && x['time'] != null) (id: '${x['id']}', title: lx(x['title']), time: '${x['time']}', rrule: '${x['rrule'] ?? 'FREQ=DAILY'}', start: '${x['startDate'] ?? ''}'),
      ]);
    } catch (_) {}
  }
}

class HabitScreen extends ConsumerWidget {
  const HabitScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/tasks/$id/stats', (s) {
        final task = s['task'] as Map;
        final week = s['week'] as List;
        return Screen(back: true, title: lx(task['title']), children: [
          Stats([(t('${s['streak']} days', '${n(s['streak'])} দিন'), t('Current streak', 'চলতি ধারা')), (t('${s['best']} days', '${n(s['best'])} দিন'), t('Best streak', 'সেরা ধারা')), ('${n(s['monthPercent'])}%', t('Last 30 days', 'গত ৩০ দিন'))]),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('This week', 'এই সপ্তাহ'), (ty) => ty.titleS), gap16,
            Bars([for (final d in week) d['status'] == 'DONE' ? 1.0 : d['status'] == 'RESTED' ? .35 : 0.0], [for (final d in week) dayShort(parseDay(d['date'])!)]),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(t('Reminder', 'রিমাইন্ডার'), icon: LucideIcons.bell,
              sub: task['time'] == null ? t('No time set', 'সময় ঠিক করা নেই') : t('At ${clock(task['time'])}', '${clock(task['time'])} এ'), trailText: '+${n(task['weight'])}')),
          Btn(t('Edit habit', 'অভ্যাস সম্পাদনা'), kind: BtnKind.soft, onTap: () => context.push('/task/new?id=$id')),
        ]);
      });
}

// ---- Todos, notes ---------------------------------------------------------------------------------------------------

class TodosScreen extends ConsumerStatefulWidget {
  const TodosScreen({super.key, this.tab = 0});
  final int tab;
  @override
  ConsumerState<TodosScreen> createState() => _TodosState();
}

class _TodosState extends ConsumerState<TodosScreen> {
  late int tab = widget.tab;

  Future<void> add() async {
    if (tab == 1) { context.push('/note'); return; }
    if (tab == 2) { context.push('/dates'); return; }
    final ctl = TextEditingController();
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('New to-do', 'নতুন করণীয়'), (ty) => ty.titleM), gap12,
      Field(t('What needs doing?', 'কী করতে হবে?'), ctl, autofocus: true, hint: t('Call Ammu after Asr', 'আসরের পর আম্মুকে ফোন')), gap12,
      Btn(t('Add', 'যোগ করুন'), onTap: () async {
        if (ctl.text.trim().isEmpty) return;
        Navigator.pop(c);
        await attempt(context, () => ref.api.post('/r/todos', {'title': ctl.text.trim()}));
        ref.reload(['/r/todos']);
      }),
    ]));
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Screen(title: t('Todos and notes', 'করণীয় ও নোট'), back: true, actionIcon: LucideIcons.plus, onAction: add, children: [
      Chips([t('Todos', 'করণীয়'), t('Notes', 'নোট'), t('Important dates', 'গুরুত্বপূর্ণ তারিখ')], isOn: (i) => i == tab, onTap: (i) => setState(() => tab = i)),
      if (tab == 0) Load('/r/todos', bare: true, (rows) {
        final list = [...rows as List]..sort((a, b) => (a['done'] == true ? 1 : 0).compareTo(b['done'] == true ? 1 : 0));
        if (list.isEmpty) return Empty(t('Nothing to do', 'কোনো করণীয় নেই'), t('Add small one-off things here.', 'ছোট এককালীন কাজগুলো এখানে যোগ করুন।'), icon: LucideIcons.listTodo);
        return Box(pad: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), child: Column(children: [
          for (final x in list) Dismissible(key: ValueKey(x['id']), direction: DismissDirection.endToStart,
              background: Container(alignment: Alignment.centerRight, padding: const EdgeInsets.only(right: 16), child: const Icon(LucideIcons.trash2, color: Ds.danger)),
              onDismissed: (_) async { await ref.api.delete('/r/todos/${x['id']}'); ref.reload(['/r/todos']); },
              child: InkWell(onTap: () async { await attempt(context, () => ref.api.patch('/r/todos/${x['id']}', {'done': x['done'] != true})); ref.reload(['/r/todos']); },
                  child: Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10), child: Row(children: [
                    CheckDot(x['done'] == true, size: 22, square: true), gap12,
                    Expanded(child: Tx(x['title'], (ty) => ty.bodyM, color: x['done'] == true ? ds.disabled : null)),
                    if (x['dueDate'] != null) Tx(relDay(parseDay(x['dueDate'])!), (ty) => ty.caption, color: ds.text2),
                  ])))),
        ]));
      }),
      if (tab == 1) const NotesList(),
      if (tab == 2) Load('/r/dates', bare: true, (rows) => Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (i, x) in (rows as List).indexed) RowTile(lx(x['title']), icon: LucideIcons.calendar, toneIndex: i, sub: longDate(parseDay(x['date'])!), chev: true, onTap: () => context.push('/dates')),
      ]))),
    ]);
  }
}

class NotesList extends ConsumerWidget {
  const NotesList({super.key, this.query = ''});
  final String query;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/notes', bare: true, (rows) {
        final ds = context.ds;
        final colors = [ds.warningSoft, ds.successSoft, ds.infoSoft, ds.primarySoft];
        final list = (rows as List).where((x) => query.isEmpty || '${x['title']} ${x['body']}'.toLowerCase().contains(query.toLowerCase())).toList();
        if (list.isEmpty) return Empty(t('No notes yet', 'এখনো কোনো নোট নেই'), t('Thoughts, lists and small wins live here.', 'ভাবনা, তালিকা আর ছোট ছোট সাফল্য এখানে থাকে।'), icon: LucideIcons.stickyNote);
        return Column(children: [
          for (final (i, x) in list.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 12), child: NoteCard(x['title'] ?? '', (x['body'] ?? '').toString().split('\n').take(2).join(' '),
              foot: relDay(DateTime.parse(x['updatedAt']).toLocal()), color: colors[i % 4], onTap: () => context.push('/note?id=${x['id']}'))),
        ]);
      });
}

class NotesScreen extends ConsumerStatefulWidget {
  const NotesScreen({super.key});
  @override
  ConsumerState<NotesScreen> createState() => _NotesState();
}

class _NotesState extends ConsumerState<NotesScreen> {
  final search = TextEditingController();
  @override
  Widget build(BuildContext context) => Screen(back: true, title: t('Notes', 'নোট'), bottom: [Btn(t('New note', 'নতুন নোট'), onTap: () => context.push('/note'))], children: [
        Tx(t('Thoughts, lists and small wins.', 'ভাবনা, তালিকা আর ছোট ছোট সাফল্য।'), (ty) => ty.bodyM, color: context.ds.text2),
        Field(t('Search', 'খুঁজুন'), search, hint: t('Search notes', 'নোট খুঁজুন'), onChanged: (_) => setState(() {})),
        NotesList(query: search.text.trim()),
      ]);
}

class NoteEditScreen extends ConsumerStatefulWidget {
  const NoteEditScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<NoteEditScreen> createState() => _NoteEditState();
}

class _NoteEditState extends ConsumerState<NoteEditScreen> {
  final title = TextEditingController(), body = TextEditingController();
  bool busy = false;
  DateTime when = DateTime.now();

  @override
  void initState() {
    super.initState();
    if (widget.id != null) {
      final rows = ref.read(apiProvider).cached('/r/notes') as List?;
      final x = rows?.where((r) => r['id'] == widget.id).firstOrNull;
      if (x != null) { title.text = x['title'] ?? ''; body.text = x['body'] ?? ''; when = DateTime.parse(x['updatedAt']).toLocal(); }
    }
  }

  Future<void> save() async {
    if (title.text.trim().isEmpty && body.text.trim().isEmpty) return context.pop();
    setState(() => busy = true);
    final data = {'title': title.text.trim().isEmpty ? body.text.trim().split('\n').first : title.text.trim(), 'body': body.text};
    final ok = await attempt(context, () async { widget.id == null ? await ref.api.post('/r/notes', data) : await ref.api.patch('/r/notes/${widget.id}', data); });
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { ref.reload(['/r/notes']); context.pop(); }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds, ty = context.ty;
    return Screen(back: true, title: '', action: busy ? null : t('Done', 'শেষ'), onAction: save, bottom: widget.id == null ? null : [
      Btn(t('Delete note', 'নোট মুছুন'), kind: BtnKind.danger, onTap: () async {
        if (!await confirm(context, t('Delete this note?', 'এই নোটটি মুছবেন?'), t('This cannot be undone.', 'এটি আর ফেরানো যাবে না।'), t('Delete', 'মুছুন'), danger: true)) return;
        if (!context.mounted) return;
        await attempt(context, () => ref.api.delete('/r/notes/${widget.id}'));
        ref.reload(['/r/notes']);
        if (context.mounted) context.pop();
      }),
    ], children: [
      Tx('${longDate(when)} · ${clockOf(when)}', (ty) => ty.caption, color: ds.text2),
      TextField(controller: title, style: ty.titleL, maxLines: null, cursorColor: ds.primary, decoration: InputDecoration(border: InputBorder.none, isDense: true, hintText: t('Title', 'শিরোনাম'), hintStyle: ty.titleL.c(ds.disabled))),
      TextField(controller: body, style: ty.bodyL, maxLines: null, minLines: 8, cursorColor: ds.primary, autofocus: widget.id == null,
          decoration: InputDecoration(border: InputBorder.none, isDense: true, hintText: t('Write freely…', 'মন খুলে লিখুন…'), hintStyle: ty.bodyL.c(ds.disabled))),
    ]);
  }
}
