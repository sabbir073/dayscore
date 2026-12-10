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

String _todOf(String? hm) {
  final h = int.tryParse((hm ?? '').split(':').first);
  if (h == null) return 'ANY';
  return h < 11 ? 'MORNING' : h < 14 ? 'MIDDAY' : h < 17 ? 'AFTERNOON' : h < 20 ? 'EVENING' : 'NIGHT';
}

class TaskEditScreen extends ConsumerStatefulWidget {
  const TaskEditScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<TaskEditScreen> createState() => _TaskEditState();
}

class _TaskEditState extends ConsumerState<TaskEditScreen> {
  final title = TextEditingController();
  String cat = 'CUSTOM';
  String? time;
  int weight = 5;
  Set<String> days = {...dayCodes};
  bool busy = false, loaded = false;

  @override
  void initState() {
    super.initState();
    if (widget.id == null) { loaded = true; return; }
    Future.microtask(() async {
      try {
        final rows = await ref.api.get('/tasks') as List;
        final x = rows.firstWhere((r) => r['id'] == widget.id, orElse: () => null);
        if (x != null) {
          title.text = lx(x['title']); cat = x['category']; time = x['time']; weight = x['weight'];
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
    final body = {
      'title': title.text.trim(), 'category': cat, 'time': time, 'timeOfDay': _todOf(time), 'weight': weight, 'icon': _iconFor(cat),
      'rrule': days.length == 7 || days.isEmpty ? 'FREQ=DAILY' : 'FREQ=WEEKLY;BYDAY=${dayCodes.where(days.contains).join(',')}',
    };
    final ok = await attempt(context, () async { widget.id == null ? await ref.api.post('/tasks', body) : await ref.api.patch('/tasks/${widget.id}', body); });
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { ref.reload(['/home', '/tasks']); context.pop(); }
  }

  String _iconFor(String c) => switch (c) { 'FAITH' => 'moon', 'FITNESS' => 'dumbbell', 'FOOD' => 'utensils', 'STUDY' => 'book', 'FINANCE' => 'wallet', 'FAMILY' => 'users', 'MIND' => 'heart', 'WORK' => 'briefcase', 'SLEEP' => 'bed', _ => 'check' };

  @override
  Widget build(BuildContext context) {
    if (!loaded) return Scaffold(backgroundColor: context.ds.canvas, body: const Center(child: CircularProgressIndicator()));
    final ds = context.ds;
    final labels = dayLabels();
    final repeat = days.length == 7 ? t('Every day', 'প্রতিদিন') : dayCodes.indexed.where((e) => days.contains(e.$2)).map((e) => labels[e.$1]).join(', ');
    return Screen(back: true, title: widget.id == null ? t('New task', 'নতুন কাজ') : t('Edit task', 'কাজ সম্পাদনা'), action: t('Save', 'সেভ'), onAction: save,
        bottom: [Btn(widget.id == null ? t('Add task', 'কাজ যোগ করুন') : t('Save changes', 'পরিবর্তন সেভ করুন'), busy: busy, onTap: save)], children: [
      Field(t('Task', 'কাজ'), title, hint: t('Read 10 pages', '১০ পৃষ্ঠা পড়া'), autofocus: widget.id == null),
      Sec(t('Area', 'ক্ষেত্র')),
      Chips([for (final c in taskCats) catName(c)], isOn: (i) => taskCats[i] == cat, onTap: (i) => setState(() => cat = taskCats[i])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('Reminder', 'রিমাইন্ডার'), icon: LucideIcons.bell, sub: t('Time of day for this task', 'এই কাজের সময়'), trailText: time == null ? t('Any time', 'যেকোনো সময়') : clock(time), onTap: () async {
          final v = await pickTime(context, time);
          if (v != null) setState(() => time = v);
        }),
        RowTile(t('Repeat', 'পুনরাবৃত্তি'), icon: LucideIcons.flame, toneIndex: 2, sub: t('Builds a streak', 'ধারাবাহিকতা তৈরি করে'), trailText: repeat),
        Padding(padding: const EdgeInsets.only(left: 52, bottom: 8), child: Chips(labels, isOn: (i) => days.contains(dayCodes[i]), onTap: (i) => setState(() => days.contains(dayCodes[i]) ? days.remove(dayCodes[i]) : days.add(dayCodes[i])))),
        RowTile(t('Points', 'পয়েন্ট'), icon: LucideIcons.sparkles, toneIndex: 1, sub: t('Added to your day score', 'আপনার দিনের স্কোরে যোগ হয়'), trail: Row(mainAxisSize: MainAxisSize.min, children: [
          IconButton(onPressed: weight > 1 ? () => setState(() => weight--) : null, icon: Icon(LucideIcons.minus, size: 18, color: ds.icon)),
          Tx('+${n(weight)}', (ty) => ty.label, color: ds.brand),
          IconButton(onPressed: weight < 10 ? () => setState(() => weight++) : null, icon: Icon(LucideIcons.plus, size: 18, color: ds.icon)),
        ])),
      ])),
    ]);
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
