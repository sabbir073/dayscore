// Figma 65–76: todo, notes, reminders, life survey, settings, notification settings, language & theme,
// privacy & data, notifications inbox, help, about.
import '../core/push.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/a11y.dart';
import '../core/applock.dart';
import '../core/native.dart';
import '../ui/kit.dart';
import 'community.dart' show ago;
import 'life.dart' show today;
import 'money_ui.dart' show IconDot;
import 'privacy.dart' show syncAppleHealth;
import '../ui/popups.dart';

const _orange = Color(0xFFFF8A3D);
const _teal = Color(0xFF2DB59D);

/// Section caption above a grouped card (Figma 70/71/73: small grey label).
Widget _cap(BuildContext context, String s, {Color? color}) => Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(s, (ty) => ty.caption, color: color ?? context.ds.text2));

/// White grouped card of rows.
Widget _group(List<Widget> rows) => Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: rows));

/// A settings row: tinted round icon, title, optional sub, trailing value/chevron or a switch.
class SetRow extends StatelessWidget {
  const SetRow(this.title, this.icon, {super.key, this.sub, this.value, this.onTap, this.sw, this.onSw, this.color});
  final String title;
  final IconData icon;
  final String? sub, value;
  final VoidCallback? onTap;
  final bool? sw;
  final ValueChanged<bool>? onSw;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return InkWell(onTap: onTap ?? (sw != null && onSw != null ? () => onSw!(!sw!) : null), borderRadius: BorderRadius.circular(12), child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Row(children: [
      IconDot(icon, color ?? ds.brand, size: 38), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(title, (ty) => ty.titleS, max: 2),
        if (sub != null && sub!.isNotEmpty) Tx(sub!, (ty) => ty.caption, color: ds.text2, max: 2),
      ])),
      if (value != null) ...[gap8, Tx(value!, (ty) => ty.caption, color: ds.text2)],
      if (sw != null) Sw(sw!, onChanged: onSw) else if (onTap != null) ...[gap4, Icon(LucideIcons.chevronRight, size: 18, color: ds.icon)],
    ])));
  }
}

// ---- Figma 65: todo ------------------------------------------------------------------------------------------------

/// Reads "tomorrow 10am" / "কাল ১০টায়" style hints from a quick-add line.
({String title, String? date, String? time}) parseQuick(String raw) {
  var s = raw.trim();
  String? date, time;
  final now = DateTime.now();
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  String latin(String x) => x.split('').map((c) => bnDigits.contains(c) ? '${bnDigits.indexOf(c)}' : c).join();
  final dayWords = {'আজ': 0, 'today': 0, 'আগামীকাল': 1, 'কাল': 1, 'tomorrow': 1, 'পরশু': 2};
  for (final e in dayWords.entries) {
    final re = RegExp('(^|\\s)${e.key}(\\s|\$)', caseSensitive: false);
    if (re.hasMatch(s)) { date = ymd(DateTime(now.year, now.month, now.day + e.value)); s = s.replaceFirst(re, ' ').trim(); break; }
  }
  final tm = RegExp(r'(সকাল|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত)?\s*([0-9০-৯]{1,2})(?::([0-9০-৯]{2}))?\s*(টায়|টা|am|pm)?', caseSensitive: false);
  for (final m in tm.allMatches(s)) {
    final suffix = (m.group(4) ?? '').toLowerCase();
    final part = m.group(1);
    if (suffix.isEmpty && part == null) continue;
    var h = int.parse(latin(m.group(2)!));
    final mi = m.group(3) == null ? 0 : int.parse(latin(m.group(3)!));
    if (suffix == 'pm' || (part != null && ['বিকাল', 'বিকেল', 'সন্ধ্যা', 'রাত'].contains(part) && h < 12) || (part == 'দুপুর' && h < 6)) h += 12;
    if (h > 23 || mi > 59) continue;
    time = '${h.toString().padLeft(2, '0')}:${mi.toString().padLeft(2, '0')}';
    s = s.replaceFirst(m.group(0)!, ' ').replaceAll(RegExp(r'\s+'), ' ').trim();
    date ??= ymd(now);
    break;
  }
  return (title: s.isEmpty ? raw.trim() : s, date: date, time: time);
}

class TodosScreen extends ConsumerStatefulWidget {
  const TodosScreen({super.key, this.tab = 0});
  final int tab;
  @override
  ConsumerState<TodosScreen> createState() => _TodosState();
}

class _TodosState extends ConsumerState<TodosScreen> {
  late int tab = widget.tab.clamp(0, 3);
  final quick = TextEditingController();

  Future<void> addQuick() async {
    if (quick.text.trim().isEmpty) return edit();
    final p = parseQuick(quick.text);
    quick.clear();
    await attempt(context, () => ref.api.post('/r/todos', {'title': p.title, 'dueDate': p.date ?? (tab == 0 ? today() : null), 'dueTime': p.time}));
    ref.reload(['/r/todos']);
  }

  Future<void> edit([Map? x]) async {
    final title = TextEditingController(text: x?['title'] ?? '');
    var urgent = x?['priority'] == 'URGENT', counts = x?['countsToScore'] == true;
    String? date = x?['dueDate'] ?? (x == null && tab == 0 ? today() : null), time = x?['dueTime'];
    final ok = await sheet<bool>(context, title: x == null ? t('New to-do', 'নতুন টুডু') : t('Edit to-do', 'টুডু সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Field(t('What needs doing?', 'কী করতে হবে?'), title, autofocus: x == null, hint: t('Call Ammu after Asr', 'আসরের পর আম্মুকে ফোন')), gap8,
          SetRow(t('Date', 'তারিখ'), LucideIcons.calendar, value: date == null ? t('No date', 'তারিখ নেই') : relDay(parseDay(date)!), onTap: () async {
            final now = DateTime.now();
            final d = await showDatePicker(context: c, firstDate: DateTime(now.year - 1), lastDate: DateTime(now.year + 3), initialDate: date == null ? now : parseDay(date)!);
            if (d != null) set(() => date = ymd(d));
          }),
          SetRow(t('Time', 'সময়'), LucideIcons.clock, value: time == null ? t('Any time', 'যেকোনো সময়') : clock(time!), onTap: () async { final v = await pickTime(c, time ?? '10:00'); if (v != null) set(() => time = v); }),
          SetRow(t('Urgent', 'জরুরি'), LucideIcons.flame, color: Ds.danger, sw: urgent, onSw: (v) => set(() => urgent = v)),
          SetRow(t('Count in today’s score', 'আজকের স্কোরে গুনুন'), LucideIcons.target, sw: counts, onSw: (v) => set(() => counts = v)),
          gap12,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
          if (x != null) ...[gap8, Btn(t('Delete', 'মুছুন'), kind: BtnKind.danger, onTap: () async {
            Navigator.pop(c);
            await attempt(context, () => ref.api.delete('/r/todos/${x['id']}'));
            ref.reload(['/r/todos']);
          })],
        ]))));
    if (ok != true || title.text.trim().isEmpty || !mounted) return;
    final body = {'title': title.text.trim(), 'priority': urgent ? 'URGENT' : 'NORMAL', 'dueDate': date, 'dueTime': time, 'countsToScore': counts};
    await attempt(context, () => x == null ? ref.api.post('/r/todos', body) : ref.api.patch('/r/todos/${x['id']}', body));
    ref.reload(['/r/todos', '/home']);
  }

  @override
  Widget build(BuildContext context) => Load('/r/todos', (rows) {
        final ds = context.ds;
        final todayS = today();
        final all = (rows as List).cast<Map>();
        bool due(Map x) => x['dueDate'] != null;
        final list = switch (tab) {
          0 => all.where((x) => x['done'] != true && (!due(x) || (x['dueDate'] as String).compareTo(todayS) <= 0)).toList(),
          1 => all.where((x) => x['done'] != true && due(x) && (x['dueDate'] as String).compareTo(todayS) > 0).toList(),
          2 => all.where((x) => x['done'] != true).toList(),
          _ => all.where((x) => x['done'] == true).toList(),
        }..sort((a, b) => '${a['dueDate'] ?? '9'}${a['dueTime'] ?? ''}'.compareTo('${b['dueDate'] ?? '9'}${b['dueTime'] ?? ''}'));
        // Ticked today stay visible on the Today tab, at the bottom of "general".
        if (tab == 0) list.addAll(all.where((x) => x['done'] == true && x['dueDate'] == todayS));
        final urgent = list.where((x) => x['priority'] == 'URGENT' && x['done'] != true).toList();
        final rest = list.where((x) => !urgent.contains(x)).toList();
        String meta(Map x) {
          final d = x['dueDate'] == null ? null : parseDay(x['dueDate'])!;
          final parts = <String>[
            if (d != null) (DateTime(d.year, d.month, d.day).difference(DateTime.now()).inDays.abs() < 7 && d.isAfter(DateTime.now().add(const Duration(days: 1))) ? dayName(d) : relDay(d)),
            if (x['dueTime'] != null) clock(x['dueTime']),
          ];
          return parts.join(' · ');
        }
        Future<void> toggle(Map x) async { await attempt(context, () => ref.api.patch('/r/todos/${x['id']}', {'done': x['done'] != true})); ref.reload(['/r/todos', '/home']); }
        Widget row(Map x) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Material(color: ds.surface, borderRadius: BorderRadius.circular(16), child: InkWell(
            borderRadius: BorderRadius.circular(16), onTap: () => edit(x),
            child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), child: Row(children: [
              GestureDetector(onTap: () => toggle(x), child: CheckDot(x['done'] == true, size: 24)), gap12,
              Expanded(child: Tx(x['title'], (ty) => ty.titleS.copyWith(decoration: x['done'] == true ? TextDecoration.lineThrough : null, decorationColor: ds.disabled), color: x['done'] == true ? ds.disabled : null, max: 2)),
              Tx(meta(x), (ty) => ty.caption, color: ds.text2),
            ])))));
        return Screen(back: true, title: t('To-do', 'টুডু'), actionIcon: LucideIcons.plus, onAction: () => edit(), bottom: [
          Container(height: 52, padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(26)), child: Row(children: [
            InkWell(onTap: addQuick, child: Icon(LucideIcons.plus, size: 20, color: ds.brand)), gap8,
            Expanded(child: TextField(controller: quick, onSubmitted: (_) => addQuick(), textInputAction: TextInputAction.done, style: context.ty.bodyM,
                decoration: InputDecoration(isDense: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none,
                    hintText: t('Quick add: "doctor tomorrow 10am"', 'দ্রুত যোগ করুন — "কাল ১০টায় ডাক্তার"'), hintStyle: context.ty.bodyS))),
          ])),
        ], children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final (i, l) in [t('Today', 'আজ'), t('Coming up', 'আসছে'), t('All', 'সব'), t('Done', 'শেষ')].indexed) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(l, selected: tab == i, onTap: () => setState(() => tab = i))),
          ])),
          if (list.isEmpty) Empty(t('All done!', 'সব কাজ শেষ!'), t('Today’s to-do list is empty. Take a little rest.', 'আজকের টুডু তালিকা খালি। একটু বিশ্রাম নিন।'), icon: LucideIcons.listTodo, mood: 'joy'),
          if (urgent.isNotEmpty) Column(crossAxisAlignment: CrossAxisAlignment.start, children: [_cap(context, t('Urgent', 'জরুরি'), color: Ds.danger), gap8, for (final x in urgent) row(x)]),
          if (rest.isNotEmpty) Column(crossAxisAlignment: CrossAxisAlignment.start, children: [if (urgent.isNotEmpty) _cap(context, t('General', 'সাধারণ')), if (urgent.isNotEmpty) gap8, for (final x in rest) row(x)]),
        ]);
      });
}

// ---- Figma 66: notes -----------------------------------------------------------------------------------------------

const noteTags = ['PERSONAL', 'WORK', 'READING'];
String noteTagName(String? k) => switch (k) { 'PERSONAL' => t('Personal', 'ব্যক্তিগত'), 'WORK' => t('Work', 'কাজ'), 'READING' => t('Reading', 'পড়া'), _ => t('Other', 'অন্যান্য') };

class NotesScreen extends ConsumerStatefulWidget {
  const NotesScreen({super.key});
  @override
  ConsumerState<NotesScreen> createState() => _NotesState();
}

class _NotesState extends ConsumerState<NotesScreen> {
  int tab = 0;
  bool searching = false;
  final q = TextEditingController();

  @override
  Widget build(BuildContext context) => Load('/r/notes', (rows) {
        final ds = context.ds;
        final colors = [ds.primarySoft, _teal.withValues(alpha: .16), _orange.withValues(alpha: .18), ds.surface];
        final text = q.text.trim().toLowerCase();
        final list = (rows as List).cast<Map>().where((x) => tab == 0 || x['tag'] == noteTags[tab - 1]).where((x) => text.isEmpty || '${x['title']} ${x['body']}'.toLowerCase().contains(text)).toList()
          ..sort((a, b) => (b['pinned'] == true ? 1 : 0).compareTo(a['pinned'] == true ? 1 : 0));
        Widget card(Map x, int i) {
          final body = (x['body'] ?? '').toString();
          return Padding(padding: const EdgeInsets.only(bottom: 10), child: Material(color: colors[i % 4], borderRadius: BorderRadius.circular(20), child: InkWell(borderRadius: BorderRadius.circular(20), onTap: () => context.push('/note?id=${x['id']}'),
              child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Expanded(child: Tx(x['title'] ?? '', (ty) => ty.titleS, max: 2)), if (x['pinned'] == true) Icon(LucideIcons.pin, size: 14, color: ds.text2)]),
                if (body.isNotEmpty) ...[gap4, Tx(body, (ty) => ty.caption, color: ds.text2, max: i % 3 == 0 ? 6 : 4)],
                SizedBox(height: i % 3 == 0 ? 28 : 16),
                Tx(relDay(DateTime.parse(x['updatedAt']).toLocal()), (ty) => ty.caption, color: ds.text2),
              ])))));
        }
        final left = [for (var i = 0; i < list.length; i += 2) card(list[i], i)];
        final right = [for (var i = 1; i < list.length; i += 2) card(list[i], i)];
        return Screen(back: true, title: t('Notes', 'নোট'), top: null, header: null, actionIcon: LucideIcons.plus, onAction: () => context.push('/note${tab > 0 ? '?tag=${noteTags[tab - 1]}' : ''}'), children: [
          Row(children: [
            Expanded(child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
              for (final (i, l) in [t('All', 'সব'), ...noteTags.map(noteTagName)].indexed) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(l, selected: tab == i, onTap: () => setState(() => tab = i))),
            ]))),
            CircleBtn(searching ? LucideIcons.x : LucideIcons.search, size: 40, onTap: () => setState(() { searching = !searching; if (!searching) q.clear(); })),
          ]),
          if (searching) Field(t('Search', 'খুঁজুন'), q, autofocus: true, hint: t('Search notes', 'নোট খুঁজুন'), onChanged: (_) => setState(() {})),
          if (list.isEmpty) Empty(t('No notes', 'কোনো নোট নেই'), t('Ideas, recipes or anything on your mind. Write it down.', 'মাথায় আসা কথা, রেসিপি বা আইডিয়া — লিখে রাখুন।'), icon: LucideIcons.stickyNote, action: t('Write a note', 'নোট লিখুন'), onAction: () => context.push('/note'))
          else Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: Column(children: left)), gap12, Expanded(child: Column(children: right))]),
        ]);
      });
}

class NoteEditScreen extends ConsumerStatefulWidget {
  const NoteEditScreen({super.key, this.id, this.tag});
  final String? id, tag;
  @override
  ConsumerState<NoteEditScreen> createState() => _NoteEditState();
}

class _NoteEditState extends ConsumerState<NoteEditScreen> {
  final title = TextEditingController(), body = TextEditingController();
  bool busy = false, pinned = false;
  late String? tag = widget.tag;
  DateTime when = DateTime.now();

  @override
  void initState() {
    super.initState();
    if (widget.id != null) {
      final rows = ref.read(apiProvider).cached('/r/notes') as List?;
      final x = rows?.where((r) => r['id'] == widget.id).firstOrNull;
      if (x != null) { title.text = x['title'] ?? ''; body.text = x['body'] ?? ''; when = DateTime.parse(x['updatedAt']).toLocal(); tag = x['tag']; pinned = x['pinned'] == true; }
    }
  }

  Future<void> save() async {
    if (title.text.trim().isEmpty && body.text.trim().isEmpty) return context.pop();
    setState(() => busy = true);
    final data = {'title': title.text.trim().isEmpty ? body.text.trim().split('\n').first : title.text.trim(), 'body': body.text, 'tag': tag, 'pinned': pinned};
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
      Row(children: [
        Expanded(child: Tx('${longDate(when)} · ${clockOf(when)}', (ty) => ty.caption, color: ds.text2)),
        InkWell(onTap: () => setState(() => pinned = !pinned), child: Padding(padding: const EdgeInsets.all(6), child: Icon(pinned ? LucideIcons.pinOff : LucideIcons.pin, size: 18, color: pinned ? ds.brand : ds.icon))),
      ]),
      Wrap(spacing: 8, children: [for (final k in noteTags) Pill(noteTagName(k), selected: tag == k, onTap: () => setState(() => tag = tag == k ? null : k))]),
      TextField(controller: title, style: ty.titleL, maxLines: null, cursorColor: ds.primary, decoration: InputDecoration(border: InputBorder.none, isDense: true, filled: false, hintText: t('Title', 'শিরোনাম'), hintStyle: ty.titleL.c(ds.disabled))),
      TextField(controller: body, style: ty.bodyL, maxLines: null, minLines: 8, cursorColor: ds.primary, autofocus: widget.id == null,
          decoration: InputDecoration(border: InputBorder.none, isDense: true, filled: false, hintText: t('Write freely…', 'মন খুলে লিখুন…'), hintStyle: ty.bodyL.c(ds.disabled))),
    ]);
  }
}

// ---- Figma 67: reminders -------------------------------------------------------------------------------------------

const _dayCodes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
String _dayCode(DateTime d) => _dayCodes[d.weekday - 1];
String _dayLabel(String c) => dayShort(DateTime(2024, 1, 1 + _dayCodes.indexOf(c)));

IconData reminderIcon(Map x) => switch (x['kind']) {
      'MEDICINE' => LucideIcons.pill, 'WATER' => LucideIcons.droplet, 'BILL' => LucideIcons.receipt, 'REVIEW' => LucideIcons.chartColumn, 'BIRTHDAY' || 'DATE' => LucideIcons.gift,
      'CHORE' => LucideIcons.house, 'PRAYER' => LucideIcons.moon, _ => switch (x['area']) { 'HEALTH' => LucideIcons.heartPulse, 'MONEY' => LucideIcons.wallet, 'FAITH' => LucideIcons.moon, _ => LucideIcons.bell },
    };

class RemindersScreen extends ConsumerWidget {
  const RemindersScreen({super.key});

  Future<void> _edit(BuildContext context, WidgetRef ref, [Map? x]) async {
    final title = TextEditingController(text: x?['title'] ?? '');
    final on = <String>{...((x?['days'] as List?) ?? const []).cast<String>()};
    final times = <String>[...((x?['times'] as List?) ?? const []).cast<String>()];
    final ok = await sheet<bool>(context, title: x == null ? t('New reminder', 'নতুন রিমাইন্ডার') : t('Edit reminder', 'রিমাইন্ডার সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 24 + MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Field(t('What?', 'কী?'), title, autofocus: x == null, hint: t('Ammu’s medicine', 'আম্মুর ওষুধ')), gap12,
          Tx(t('Times', 'সময়'), (ty) => ty.label), gap8,
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final tm in times) Pill(clock(tm), icon: LucideIcons.x, onTap: () => set(() => times.remove(tm))),
            Pill(t('Add time', 'সময় যোগ'), icon: LucideIcons.plus, onTap: () async { final v = await pickTime(c, '09:00'); if (v != null && !times.contains(v)) set(() => (times..add(v)).sort()); }),
          ]),
          gap12,
          Tx(t('Which days? (none = every day)', 'কোন দিন? (কিছু না = প্রতিদিন)'), (ty) => ty.label), gap8,
          Chips([for (final d in _dayCodes) _dayLabel(d)], isOn: (i) => on.contains(_dayCodes[i]), onTap: (i) => set(() => on.contains(_dayCodes[i]) ? on.remove(_dayCodes[i]) : on.add(_dayCodes[i]))), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
          if (x != null) ...[gap8, Btn(t('Delete', 'মুছুন'), kind: BtnKind.danger, onTap: () async {
            Navigator.pop(c);
            await attempt(context, () => ref.api.delete('/r/reminders/${x['id']}'));
            ref.reload(['/r/reminders']);
          })],
        ]))));
    if (ok != true || title.text.trim().isEmpty || !context.mounted) return;
    final body = {'title': title.text.trim(), 'days': on.toList(), 'times': times};
    if (await attempt(context, () => x == null ? ref.api.post('/r/reminders', {...body, 'kind': 'CUSTOM', 'area': 'HOME', 'active': true}) : ref.api.patch('/r/reminders/${x['id']}', body))) ref.reload(['/r/reminders']);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/reminders', (rows) {
        final ds = context.ds;
        final list = (rows as List).cast<Map>();
        final now = DateTime.now();
        final code = _dayCode(now);
        bool firesToday(Map x) => (x['days'] as List).isEmpty || (x['days'] as List).contains(code);
        final todays = list.where(firesToday).toList(), regular = list.where((x) => !firesToday(x)).toList();
        final hm = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
        final next = [for (final x in todays.where((x) => x['active'] == true)) for (final tm in (x['times'] as List).cast<String>()) if (tm.compareTo(hm) > 0) (tm, x)]..sort((a, b) => a.$1.compareTo(b.$1));
        String sub(Map x) {
          final ts = (x['times'] as List).cast<String>();
          final days = (x['days'] as List).cast<String>();
          return [
            if (ts.isNotEmpty) ts.length > 3 ? t('${ts.length} times', '${n(ts.length)} বার') : ts.map(clock).join(', '),
            days.isEmpty ? t('every day', 'প্রতিদিন') : days.length == 1 ? t('every ${_dayLabel(days.first)}', 'প্রতি ${_dayLabel(days.first)}') : days.map(_dayLabel).join(' '),
          ].join(' · ');
        }
        Widget rowOf(Map x) => SetRow(x['title'], reminderIcon(x), sub: sub(x), onTap: () => _edit(context, ref, x), sw: x['active'] == true,
            onSw: (v) async { await ref.api.patch('/r/reminders/${x['id']}', {'active': v}); ref.reload(['/r/reminders']); });
        return Screen(back: true, title: t('Reminders', 'রিমাইন্ডার'), bottom: [Btn(t('+ New reminder', '+ নতুন রিমাইন্ডার'), onTap: () => _edit(context, ref))], children: [
          if (next.isNotEmpty) Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Row(children: [
            Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle), child: const Icon(LucideIcons.bell, color: Colors.white, size: 20)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Next reminder', 'পরের রিমাইন্ডার'), (ty) => ty.caption, color: ds.text2),
              Tx('${next.first.$2['title']} · ${clock(next.first.$1)}', (ty) => ty.titleS, color: ds.brand, max: 1),
            ])),
          ])),
          if (list.isEmpty) Empty(t('No reminders', 'কোনো রিমাইন্ডার নেই'), t('Add one for anything you tend to forget.', 'যা ভুলে যান তার জন্য একটি যোগ করুন।'), icon: LucideIcons.bell),
          if (todays.isNotEmpty) ...[_cap(context, t('Today', 'আজ')), _group([for (final x in todays) rowOf(x)])],
          if (regular.isNotEmpty) ...[_cap(context, t('Regular', 'নিয়মিত')), _group([for (final x in regular) rowOf(x)])],
        ]);
      });
}

// ---- Figma 68: life survey -----------------------------------------------------------------------------------------

class SurveyScreen extends ConsumerStatefulWidget {
  const SurveyScreen({super.key});
  @override
  ConsumerState<SurveyScreen> createState() => _SurveyState();
}

class _SurveyState extends ConsumerState<SurveyScreen> {
  int pick = -1;
  final text = TextEditingController();
  bool busy = false;

  @override
  Widget build(BuildContext context) => Load('/survey/today', (s) {
        final ds = context.ds;
        final q = s['question'] as Map?;
        if (q == null) {
          return Screen(back: true, title: '', children: [StateView(icon: LucideIcons.partyPopper, title: t('Survey complete', 'জরিপ শেষ'), body: t('Thank you. Your plan now fits you better.', 'ধন্যবাদ। আপনার পরিকল্পনা এখন আরও মানানসই।'), action: t('Back to Home', 'হোমে ফিরুন'), onAction: () => context.pop())]);
        }
        final options = (q['options'] as List?) ?? const [];
        final short = options.isNotEmpty && options.length <= 5 && options.every((o) => lx(o).characters.length <= 3);
        final canSave = options.isEmpty ? text.text.trim().isNotEmpty : pick >= 0;
        final day = (s['day'] as num).toInt(), total = (s['total'] as num).toInt();
        Future<void> save() async {
          setState(() => busy = true);
          final ok = await attempt(context, () async { await ref.api.post('/survey/${q['id']}', {'value': options.isEmpty ? text.text.trim() : lx(options[pick])}); });
          if (!mounted) return;
          setState(() { busy = false; pick = -1; text.clear(); });
          if (ok) { ref.reload(['/survey/today', '/home']); toast(context, t('Saved. See you tomorrow.', 'সেভ হয়েছে। আগামীকাল দেখা হবে।')); context.pop(); }
        }
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
            CircleBtn(LucideIcons.x, size: 40, onTap: () => context.pop()),
            Expanded(child: Tx(t('Life survey', 'জীবন জরিপ'), (ty) => ty.titleS, align: TextAlign.center)),
            const SizedBox(width: 40),
          ]))),
          Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: Row(children: [
            Tx(t('Question $day/$total', 'প্রশ্ন ${n(day)}/${n(total)}'), (ty) => ty.caption, color: ds.text2), gap12,
            Expanded(child: Bar(total == 0 ? 0 : day / total, h: 6)),
          ])),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 8), children: [
            const Center(child: Companion(mood: 'calm', size: 130)),
            gap16,
            Tx(lx(q['question']), (ty) => ty.titleL, align: TextAlign.center),
            gap8,
            Tx(t('Answer honestly. This is only for you.', 'সৎ উত্তর দিন — এটা শুধু আপনার জন্য।'), (ty) => ty.bodyS, color: ds.text2, align: TextAlign.center),
            gap24,
            if (options.isEmpty) Field(t('Your answer', 'আপনার উত্তর'), text, lines: 3, onChanged: (_) => setState(() {}))
            else if (short) Row(children: [
              for (final (i, o) in options.indexed) Expanded(child: Padding(padding: EdgeInsets.only(right: i == options.length - 1 ? 0 : 8), child: Material(
                  color: pick == i ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(16),
                  child: InkWell(borderRadius: BorderRadius.circular(16), onTap: () => setState(() => pick = i), child: SizedBox(height: 56, child: Center(child: Tx(lx(o), (ty) => ty.titleM, color: pick == i ? Colors.white : ds.text))))))),
            ])
            else for (final (i, o) in options.indexed) Padding(padding: const EdgeInsets.only(bottom: 10), child: Material(color: pick == i ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(16),
                child: InkWell(borderRadius: BorderRadius.circular(16), onTap: () => setState(() => pick = i), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), child: Row(children: [
                  Expanded(child: Tx(lx(o), (ty) => ty.titleS, color: pick == i ? Colors.white : ds.text)),
                  if (pick == i) const Icon(LucideIcons.check, size: 20, color: Colors.white),
                ]))))),
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Row(children: [
            Expanded(child: Btn(t('Skip today', 'আজ বাদ দিন'), kind: BtnKind.secondary, onTap: () => context.pop())), gap12,
            Expanded(child: Btn(t('Save answer', 'উত্তর দিন'), busy: busy, onTap: canSave ? save : null)),
          ])),
        ])))));
      });
}

// ---- Figma 70: settings --------------------------------------------------------------------------------------------

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  static Future<void> setPin(BuildContext context, WidgetRef ref) async {
    String? first;
    await Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(fullscreenDialog: true, builder: (c) => StatefulBuilder(builder: (c, set) => PinPad(
        key: ValueKey(first), title: first == null ? t('Choose a 4-digit PIN', '৪ সংখ্যার পিন বাছুন') : t('Enter the PIN again', 'পিনটি আবার দিন'), onCancel: () => Navigator.pop(c),
        onDone: (pin) {
          if (first == null) { set(() => first = pin); return true; }
          if (pin != first) { set(() => first = null); return false; }
          ref.read(appLockProvider.notifier).set(pin);
          Navigator.pop(c);
          toast(context, t('App lock is on.', 'অ্যাপ লক চালু হয়েছে।'));
          return true;
        }))));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(authProvider);
    final s = ref.watch(settingsProvider);
    final lock = ref.watch(appLockProvider);
    final langName = switch (s.locale) { 'bn' => 'বাংলা', 'en' => 'English', _ => s.locale };
    return Screen(back: true, title: t('Settings', 'সেটিংস'), children: [
      _cap(context, t('Account', 'অ্যাকাউন্ট')),
      _group([
        SetRow(t('Personal details', 'ব্যক্তিগত তথ্য'), LucideIcons.user, sub: '${a.user?['email'] ?? ''}', onTap: () => context.push('/profile/edit')),
        if (ref.routeShown('/subscription')) SetRow(t('Subscription', 'সাবস্ক্রিপশন'), LucideIcons.crown, value: a.premium ? t('Premium', 'প্রিমিয়াম') : t('Free', 'ফ্রি'), onTap: () => context.push('/subscription')),
        SetRow(t('Devices', 'ডিভাইস'), LucideIcons.smartphone, onTap: () => context.push('/devices')),
      ]),
      _cap(context, t('App', 'অ্যাপ')),
      _group([
        SetRow(t('My day times', 'আমার দিনের সময়'), LucideIcons.clock, sub: t('Wake, sleep, work and meals', 'ঘুম, কাজ আর খাবারের সময়'), onTap: () => context.push('/settings/times')),
        SetRow(t('Notifications', 'নোটিফিকেশন'), LucideIcons.bell, onTap: () => context.push('/notification-settings')),
        SetRow(t('Language and theme', 'ভাষা ও থিম'), LucideIcons.languages, value: langName, onTap: () => context.push('/settings/appearance')),
        SetRow(t('Modules on/off', 'মডিউল চালু/বন্ধ'), LucideIcons.layers, onTap: () => context.push('/areas')),
        if (ref.routeShown('/prayer-settings')) SetRow(t('Prayer settings', 'নামাজের সেটিংস'), LucideIcons.moon, onTap: () => context.push('/prayer-settings')),
        if (ref.on('platform.a11y')) SetRow(t('Easier to use', 'সহজে ব্যবহার'), LucideIcons.accessibility, sub: t('Large text, high contrast, voice', 'বড় লেখা, উচ্চ কনট্রাস্ট, ভয়েস'), onTap: () => context.push('/me/accessibility')),
        if (AppleHealth.supported && ref.on('platform.appleHealth')) SetRow(t('Apple Health', 'অ্যাপল হেলথ'), LucideIcons.heartPulse, onTap: () async {
          final c = await syncAppleHealth(ref);
          if (context.mounted) toast(context, c == 0 ? t('Nothing to read, or access is off in the Health app.', 'পড়ার কিছু নেই, বা হেলথ অ্যাপে অনুমতি বন্ধ।') : t('Updated from Apple Health.', 'অ্যাপল হেলথ থেকে হালনাগাদ হয়েছে।'));
          ref.invalidate(getProvider);
        }),
      ]),
      _cap(context, t('Safety', 'নিরাপত্তা')),
      _group([
        SetRow(t('Privacy and data', 'গোপনীয়তা ও ডেটা'), LucideIcons.shield, onTap: () => context.push('/privacy')),
        SetRow(t('App lock', 'অ্যাপ লক'), LucideIcons.lock, sub: lock ? t('PIN on this phone', 'এই ফোনে পিন') : null, sw: lock, onSw: (v) async {
          if (v) { await setPin(context, ref); return; }
          if (await confirm(context, t('Turn off app lock?', 'অ্যাপ লক বন্ধ করবেন?'), t('The app will open without a PIN.', 'পিন ছাড়াই অ্যাপ খুলবে।'), t('Turn off', 'বন্ধ করুন'))) ref.read(appLockProvider.notifier).clear();
        }),
      ]),
      _cap(context, t('Other', 'অন্যান্য')),
      _group([
        SetRow(t('Help', 'সাহায্য'), LucideIcons.circleQuestionMark, onTap: () => context.push('/help')),
        SetRow(t('About DayScore', 'DayScore সম্পর্কে'), LucideIcons.info, onTap: () => context.push('/about')),
      ]),
      Center(child: TextButton.icon(onPressed: () async {
        if (await confirm(context, t('Log out?', 'লগআউট করবেন?'), t('All your data stays safe. You can sign in again with your phone number or email.', 'আপনার সব ডেটা নিরাপদ থেকে যাবে। ফোন নম্বর বা ইমেইল দিয়ে আবার ঢুকতে পারবেন।'), t('Log out', 'লগআউট'), danger: true, icon: LucideIcons.logOut)) ref.read(authProvider.notifier).signOut();
      }, icon: const Icon(LucideIcons.logOut, size: 18, color: _orange), label: Tx(t('Log out', 'লগ আউট'), (ty) => ty.button, color: _orange))),
    ]);
  }
}

// ---- Figma 71: notification settings -------------------------------------------------------------------------------

class NotificationSettingsScreen extends ConsumerWidget {
  const NotificationSettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final s = ref.settings;
    final all = s['reminders'] != false;
    final items = [
      ('nPrayer', LucideIcons.bookOpen, t('Prayer and faith', 'নামাজ ও ধর্মীয়'), true), ('nFitness', LucideIcons.activity, t('Fitness', 'ফিটনেস'), true),
      ('nFood', LucideIcons.droplet, t('Water and food', 'পানি ও খাবার'), true), ('nBills', LucideIcons.wallet, t('Money and bills', 'টাকা ও বিল'), true),
      ('nFeed', LucideIcons.messageCircle, t('Feed and chat', 'ফিড ও চ্যাট'), false), ('nTasks', LucideIcons.check, t('Task reminders', 'কাজের রিমাইন্ডার'), true),
      ('nCompanion', LucideIcons.sparkles, t('Companion messages', 'সঙ্গীর বার্তা'), true), ('nReview', LucideIcons.calendar, t('Weekly review', 'সাপ্তাহিক পর্যালোচনা'), false),
    ];
    final quiet = s['quiet'] != false;
    final maxDay = (s['nMaxPerDay'] as num?)?.toInt() ?? 10;
    return Screen(back: true, title: t('Notifications', 'নোটিফিকেশন'), children: [
      _group([SetRow(t('All notifications', 'সব নোটিফিকেশন'), LucideIcons.bell, sub: t('Off means nothing comes', 'বন্ধ করলে কিছুই আসবে না'), sw: all, onSw: (v) async { ref.setSetting('reminders', v); if (v && !kIsWeb) await ensureNotifications(context); })]),
      _cap(context, t('By module', 'মডিউল অনুযায়ী')),
      _group([for (final x in items) SetRow(x.$3, x.$2, sw: all && (s[x.$1] ?? x.$4) == true, onSw: all ? (v) => ref.setSetting(x.$1, v) : null)]),
      _cap(context, t('Quiet time', 'নিরব সময়')),
      _group([
        SetRow(t('No disturbing at sleep time', 'ঘুমের সময় বিরক্ত নয়'), LucideIcons.moon, sub: '${clock(s['quietFrom'] ?? '23:00')} – ${clock(s['quietTo'] ?? '05:00')}', sw: quiet, onSw: (v) => ref.setSetting('quiet', v), onTap: () async {
          final a = await pickTime(context, s['quietFrom'] ?? '23:00');
          if (a == null || !context.mounted) return;
          final b = await pickTime(context, s['quietTo'] ?? '05:00');
          if (b != null) ref.read(authProvider.notifier).saveSettings({'quietFrom': a, 'quietTo': b, 'quiet': true});
        }),
        SetRow(t('Most per day', 'দিনে সর্বোচ্চ'), LucideIcons.timer, value: t('$maxDay', '${n(maxDay)}টি'), onTap: () => sheet(context, title: t('Most per day', 'দিনে সর্বোচ্চ'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final v in [3, 5, 10, 15, 20]) RowTile(t('$v a day', 'দিনে ${n(v)}টি'), trail: RadioDot(v == maxDay), onTap: () { ref.setSetting('nMaxPerDay', v); Navigator.pop(c); }),
        ])))),
        SetRow(t('Reminders arriving late?', 'রিমাইন্ডার দেরিতে আসছে?'), LucideIcons.batteryWarning, sub: t('Stop your phone from holding them back', 'আপনার ফোন যেন এগুলো আটকে না রাখে'), onTap: () => context.push('/battery-guide')),
        if (PushBackup.on) SetRow(t('Test the backup push', 'ব্যাকআপ পুশ পরীক্ষা করুন'), LucideIcons.bellRing, sub: t('Sends one notification to this phone through the server', 'সার্ভার থেকে এই ফোনে একটি নোটিফিকেশন পাঠায়'), onTap: () async {
          try {
            final r = await ref.api.post('/loop/push/test') as Map;
            if (context.mounted) toast(context, (r['sent'] as num? ?? 0) > 0 ? t('Sent. It should arrive in a few seconds.', 'পাঠানো হয়েছে। কয়েক সেকেন্ডে পৌঁছাবে।') : '${r['error'] ?? t('Could not send', 'পাঠানো যায়নি')}');
          } on ApiError catch (e) { if (context.mounted) toast(context, e.message); }
        }),
        if (ref.on('loop.levels')) SetRow(t('Growing my routine', 'রুটিন বাড়ানো'), LucideIcons.trendingUp, sub: t('Levels and step-up offers', 'ধাপ ও বাড়ানোর প্রস্তাব'), onTap: () => context.push('/levels')),
      ]),
      Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Row(children: [
        const SizedBox(width: 40, height: 40, child: Companion(mood: 'wave', size: 40, portrait: true)), gap12,
        Expanded(child: Tx(t('I never remind you of a task more than once a day.', 'কাজপ্রতি দিনে একবারের বেশি মনে করাই না।'), (ty) => ty.bodyS, color: ds.text)),
      ])),
    ]);
  }
}

// ---- Figma 72: language & theme ------------------------------------------------------------------------------------

class AppearanceScreen extends ConsumerWidget {
  const AppearanceScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final s = ref.watch(settingsProvider);
    final a = ref.watch(a11yProvider);
    // Bangla and English always; admin-managed ones (Banglish, Hindi, Urdu, ...) when switched on in Admin.
    final extra = ((ref.watch(getProvider('/i18n')).value as List?) ?? const []).cast<Map>();
    final langs = <(String, String, String)>[('bn', 'বাংলা', 'Bangla'), ('en', 'English', 'ইংরেজি'),
      for (final l in extra) if (ref.on('platform.languages') && (l['featureKey'] == null || ref.on('${l['featureKey']}'))) ('${l['code']}', '${l['nativeName']}', '${l['name'] ?? ''}')];
    Widget themeCard(ThemeMode m, String label) {
      final sel = s.mode == m;
      Widget mock(bool dark) => Container(padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: dark ? const Color(0xFF16131F) : const Color(0xFFF1EFF6), borderRadius: BorderRadius.circular(10)), child: Column(children: [
            Container(height: 22, decoration: BoxDecoration(color: ds.primary, borderRadius: BorderRadius.circular(5))), const SizedBox(height: 6),
            for (var i = 0; i < 2; i++) Container(height: 9, margin: const EdgeInsets.only(bottom: 5), decoration: BoxDecoration(color: dark ? const Color(0xFF2B2738) : Colors.white, borderRadius: BorderRadius.circular(4))),
          ]));
      return Expanded(child: GestureDetector(onTap: () => ref.read(settingsProvider.notifier).setMode(m), child: Container(padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: sel ? ds.primarySoft : ds.surface, borderRadius: BorderRadius.circular(18), border: Border.all(color: sel ? ds.primary : Colors.transparent, width: 2)),
          child: Column(children: [
            SizedBox(height: 92, child: m == ThemeMode.system ? Row(children: [Expanded(child: mock(false)), Expanded(child: mock(true))]) : mock(m == ThemeMode.dark)),
            gap8, Tx(label, (ty) => ty.label, color: sel ? ds.brand : ds.text),
          ]))));
    }
    const sizes = [0.9, 1.0, 1.1, 1.2, 1.3];
    final si = sizes.indexWhere((x) => (x - a.size).abs() < .01).clamp(0, 4);
    return Screen(back: true, title: t('Language and theme', 'ভাষা ও থিম'), children: [
      _cap(context, t('Language', 'ভাষা')),
      _group([
        for (final l in langs) InkWell(onTap: () { if (s.locale != l.$1) { ref.read(settingsProvider.notifier).setLocale(l.$1); ref.invalidate(getProvider); } }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(l.$2, (ty) => ty.titleS), if (l.$3.isNotEmpty) Tx(l.$3, (ty) => ty.caption, color: ds.text2)])),
          RadioDot(s.locale == l.$1),
        ]))),
      ]),
      _cap(context, t('Theme', 'থিম')),
      Row(children: [themeCard(ThemeMode.light, t('Light', 'লাইট')), gap8, themeCard(ThemeMode.dark, t('Dark', 'ডার্ক')), gap8, themeCard(ThemeMode.system, t('System', 'সিস্টেম'))]),
      _cap(context, t('Text size', 'লেখার আকার')),
      Box(child: Column(children: [
        Row(children: [
          Tx(t('A', 'অ'), (ty) => ty.caption, color: ds.text2),
          Expanded(child: SliderTheme(data: SliderTheme.of(context).copyWith(tickMarkShape: SliderTickMarkShape.noTickMark, activeTrackColor: ds.primary, inactiveTrackColor: ds.track, thumbColor: ds.primary),
              child: Slider(value: si.toDouble(), min: 0, max: 4, divisions: 4, onChanged: (v) => ref.read(a11yProvider.notifier).set(size: sizes[v.round()])))),
          Tx(t('A', 'অ'), (ty) => ty.titleL, color: ds.text2),
        ]),
        Align(alignment: Alignment.centerLeft, child: Tx(t('Text will look like this. Have a good day today.', 'এভাবে লেখা দেখাবে — আজকের দিনটা ভালো যাক।'), (ty) => ty.bodyM)),
      ])),
    ]);
  }
}

// ---- Figma 73: privacy & data --------------------------------------------------------------------------------------

class PrivacyDataScreen extends ConsumerWidget {
  const PrivacyDataScreen({super.key});

  Future<void> _scoreSheet(BuildContext context, WidgetRef ref) async {
    final me = ref.read(authProvider).user ?? {};
    final cur = me['boardHidden'] == true ? 2 : me['boardCountry'] == true ? 0 : 1;
    final opts = [t('Everyone on the country board', 'দেশের বোর্ডে সবাই'), t('Friends and my groups', 'বন্ধু ও আমার গ্রুপ'), t('Only me', 'শুধু আমি')];
    final v = await sheet<int>(context, title: t('Who sees my score and streak', 'কে আমার স্কোর ও ধারা দেখবে'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final (i, o) in opts.indexed) RowTile(o, trail: RadioDot(i == cur), onTap: () => Navigator.pop(c, i)),
        ])));
    if (v == null || v == cur || !context.mounted) return;
    if (await attempt(context, () => ref.api.patch('/board/settings', {'boardCountry': v == 0, 'boardHidden': v == 2}))) {
      await ref.read(authProvider.notifier).refreshMe();
      ref.invalidate(getProvider);
    }
  }

  void _info(BuildContext context, String title, String body) => sheet(context, title: title, (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(body, (ty) => ty.bodyM), gap16, Btn(t('OK', 'ঠিক আছে'), onTap: () => Navigator.pop(c)),
      ])));

  Future<void> _download(BuildContext context, WidgetRef ref) async {
    final pdf = await sheet<bool>(context, title: t('Download my data', 'ডেটা ডাউনলোড করুন'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          RowTile(t('Everything (JSON)', 'সব তথ্য (JSON)'), icon: LucideIcons.fileJson, chev: true, onTap: () => Navigator.pop(c, false)),
          RowTile(t('Short summary (PDF)', 'সংক্ষিপ্ত সারাংশ (PDF)'), icon: LucideIcons.fileText, chev: true, onTap: () => Navigator.pop(c, true)),
        ])));
    if (pdf == null || !context.mounted) return;
    await attempt(context, () async {
      if (ref.on('platform.privacyCenter')) {
        final b = await ref.api.bytes(pdf ? '/me/privacy/summary.pdf' : '/me/privacy/export');
        final name = pdf ? 'dayscore-summary.pdf' : 'dayscore-data-${today()}.json';
        await SharePlus.instance.share(ShareParams(files: [XFile.fromData(b, mimeType: pdf ? 'application/pdf' : 'application/json', name: name)], fileNameOverrides: [name]));
      } else {
        final data = await ref.api.get('/me/export');
        await Clipboard.setData(ClipboardData(text: const JsonEncoder.withIndent(' ').convert(data)));
        if (context.mounted) toast(context, t('Your data was copied. Paste it into a file to keep it.', 'আপনার তথ্য কপি হয়েছে। রাখতে চাইলে একটি ফাইলে পেস্ট করুন।'));
      }
      ref.read(authProvider.notifier).saveSettings({'lastExport': today()});
    });
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final s = ref.settings;
    final me = ref.watch(authProvider).user ?? {};
    final scoreWho = me['boardHidden'] == true ? t('Only me', 'শুধু আমি') : me['boardCountry'] == true ? t('Everyone', 'সবাই') : t('Friends', 'শুধু বন্ধুরা');
    final last = s['lastExport'] == null ? null : parseDay(s['lastExport']);
    return Screen(back: true, title: t('Privacy and data', 'গোপনীয়তা ও ডেটা'), children: [
      Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: _teal.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)), child: Row(children: [
        Container(width: 44, height: 44, decoration: const BoxDecoration(color: _teal, shape: BoxShape.circle), child: const Icon(LucideIcons.shield, color: Colors.white, size: 20)), gap12,
        Expanded(child: Tx(t('Your data is encrypted. We never sell it.', 'আপনার ডেটা এনক্রিপ্টেড। আমরা কখনো বিক্রি করি না।'), (ty) => ty.bodyS, color: ds.text)),
      ])),
      _cap(context, t('Who can see', 'কে দেখতে পাবে')),
      _group([
        SetRow(t('Profile', 'প্রোফাইল'), LucideIcons.user, value: t('Friends', 'শুধু বন্ধুরা'), onTap: () => _info(context, t('Profile', 'প্রোফাইল'),
            t('Your name and photo are seen only by friends you accepted and people in groups you joined. Nobody can search for you.', 'আপনার নাম ও ছবি শুধু আপনার গ্রহণ করা বন্ধু আর আপনার যোগ দেওয়া গ্রুপের মানুষ দেখেন। কেউ আপনাকে খুঁজে পায় না।'))),
        if (ref.on('social.leaderboard')) SetRow(t('Score and streak', 'স্কোর ও ধারা'), LucideIcons.chartColumn, value: scoreWho, onTap: () => _scoreSheet(context, ref)),
        SetRow(t('Money and health', 'টাকা ও স্বাস্থ্য'), LucideIcons.lock, value: t('Only me', 'শুধু আমি'), onTap: () => _info(context, t('Money and health', 'টাকা ও স্বাস্থ্য'),
            t('Money, health, period and medicine records are never shown to anyone else, not even friends or groups.', 'টাকা, স্বাস্থ্য, পিরিয়ড ও ওষুধের তথ্য অন্য কাউকে কখনো দেখানো হয় না, বন্ধু বা গ্রুপকেও না।'))),
      ]),
      if (ref.on('ai.chat')) ...[
        _cap(context, t('Companion (AI)', 'সঙ্গী (AI)')),
        _group([SetRow(t('Chat remembers', 'চ্যাট মনে রাখবে'), LucideIcons.messageCircle, sub: t('For better advice', 'ভালো পরামর্শের জন্য'), sw: s['aiMemory'] != false, onSw: (v) => ref.setSetting('aiMemory', v))]),
      ],
      _cap(context, t('Your data', 'আপনার ডেটা')),
      _group([
        SetRow(t('Download data', 'ডেটা ডাউনলোড করুন'), LucideIcons.download, sub: 'JSON / PDF', onTap: () => _download(context, ref)),
        SetRow(t('Backup', 'ব্যাকআপ'), LucideIcons.refreshCw, value: last == null ? t('Never', 'কখনো না') : relDay(last), onTap: () => _info(context, t('Backup', 'ব্যাকআপ'),
            t('Everything is saved to your account as you go, so a new phone gets it all back when you sign in. Download a copy any time above.', 'সবকিছু সাথে সাথে আপনার অ্যাকাউন্টে সেভ হয়, তাই নতুন ফোনে সাইন ইন করলেই সব ফিরে পাবেন। যেকোনো সময় উপরে থেকে একটি কপি ডাউনলোড করুন।'))),
        if (ref.on('platform.privacyCenter')) SetRow(t('Delete one part', 'একটি অংশ মুছুন'), LucideIcons.eraser, sub: t('Period, health, money, children', 'পিরিয়ড, স্বাস্থ্য, টাকা, শিশু'), onTap: () => context.push('/me/privacy')),
        SetRow(t('Personalised tips', 'পরামর্শ সাজাতে তথ্য ব্যবহার'), LucideIcons.heart, sw: s['personalise'] != false, onSw: (v) => ref.setSetting('personalise', v)),
      ]),
      Center(child: TextButton.icon(onPressed: () async {
        if (!await confirm(context, t('Delete your account for good?', 'অ্যাকাউন্ট চিরতরে মুছবেন?'), t('Sign in again within 30 days to cancel. After that all data is deleted.', '৩০ দিনের মধ্যে আবার লগইন করলে মোছা বাতিল হবে। তারপর সব ডেটা মুছে যাবে।'), t('Delete account', 'অ্যাকাউন্ট মুছুন'), danger: true, icon: LucideIcons.triangleAlert)) return;
        if (!context.mounted) return;
        if (await attempt(context, () => ref.api.delete('/me'))) ref.read(authProvider.notifier).signOut();
      }, icon: const Icon(LucideIcons.trash2, size: 18, color: _orange), label: Tx(t('Delete account', 'অ্যাকাউন্ট মুছে ফেলুন'), (ty) => ty.button, color: _orange))),
    ]);
  }
}

// ---- Figma 74: notifications inbox ---------------------------------------------------------------------------------

class InboxScreen extends ConsumerWidget {
  const InboxScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/notifications', (rows) {
        final ds = context.ds;
        final list = (rows as List).cast<Map>();
        final unread = list.where((x) => x['readAt'] == null).toList(), read = list.where((x) => x['readAt'] != null).toList();
        (IconData, Color) look(String? k) => switch (k) {
              'REMINDER' || 'PRAYER' => (LucideIcons.bookOpen, ds.brand), 'LIKE' || 'SOCIAL' || 'FRIEND' => (LucideIcons.heart, _orange), 'BILL' || 'BUDGET' => (LucideIcons.receipt, _orange),
              'REVIEW' => (LucideIcons.chartColumn, _teal), 'STREAK' || 'BADGE' => (LucideIcons.award, ds.brand), 'COMPANION' => (LucideIcons.sparkles, ds.brand), _ => (LucideIcons.bell, ds.brand),
            };
        Future<void> open(Map x) async { await ref.api.post('/notifications/read', {'id': x['id']}); ref.reload(['/notifications', '/home']); }
        Widget card(Map x, bool isNew) {
          final l = look(x['kind']);
          final w = Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            IconDot(l.$1, l.$2, size: 40, square: true), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(x['title']), (ty) => ty.titleS, max: 2),
              if (lx(x['body']).isNotEmpty) Tx(lx(x['body']), (ty) => ty.caption, color: ds.text2, max: 2),
              Tx(ago(x['createdAt']), (ty) => ty.caption, color: ds.disabled),
            ])),
            if (isNew) Container(width: 8, height: 8, margin: const EdgeInsets.only(top: 6, left: 8), decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle)),
          ]);
          return isNew ? Box(onTap: () => open(x), child: w) : Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: w);
        }
        return Screen(back: true, title: t('Notifications', 'নোটিফিকেশন'), actionIcon: LucideIcons.slidersHorizontal, onAction: () => context.push('/notification-settings'), children: [
          if (list.isEmpty) Empty(t('All caught up', 'সব পড়া হয়ে গেছে'), t('We will let you know here when something new comes.', 'নতুন কিছু এলে এখানে জানিয়ে দেব।'), icon: LucideIcons.bell),
          if (unread.isNotEmpty) Row(children: [
            Expanded(child: _cap(context, t('New', 'নতুন'))),
            InkWell(onTap: () async { await attempt(context, () => ref.api.post('/notifications/read', {})); ref.reload(['/notifications', '/home']); },
                child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('Mark all read', 'সব পড়া হয়েছে'), (ty) => ty.caption, color: ds.brand))),
          ]),
          for (final x in unread) card(x, true),
          if (read.isNotEmpty) _cap(context, t('Earlier', 'আগের')),
          for (final x in read.take(40)) card(x, false),
        ]);
      });
}

// ---- Figma 75: help ------------------------------------------------------------------------------------------------

List<(String, String, String)> _faq() => [
      ('score', t('How is the day score counted?', 'দিনের স্কোর কীভাবে গোনা হয়?'), t('Every task has a weight. Your score is the weight you finished out of the weight planned, from 0 to 100. 60 or more counts as a scored day for your streak.', 'প্রতিটি কাজের একটা ভার আছে। যা করলেন তার ভার যোগ করে ১০০-এর মধ্যে স্কোর হয়। ৬০ হলেই স্কোর দিন।')),
      ('score', t('What if I skip a task?', 'একটা কাজ বাদ গেলে কী হয়?'), t('Nothing bad. Rest a task when you need to; a rested task leaves the day’s total, so your score is not hurt. Streak freezes cover a missed day too.', 'কিছুই খারাপ হয় না। দরকার হলে কাজ বিশ্রামে রাখুন; বিশ্রামের কাজ দিনের মোট থেকে বাদ যায়, তাই স্কোর কমে না। ধারা-বরফ একটি বাদ যাওয়া দিনও ঢেকে দেয়।')),
      ('score', t('Is my data there offline?', 'ডেটা কি অফলাইনে থাকে?'), t('Yes. Today’s tasks and recent screens are kept on the phone. Ticks you make offline are sent when you are back online.', 'হ্যাঁ। আজকের কাজ ও সাম্প্রতিক স্ক্রিন ফোনে থাকে। অফলাইনে দেওয়া টিক অনলাইনে ফিরলে পাঠানো হয়।')),
      ('module', t('How do I turn a module off?', 'কোনো মডিউল কীভাবে বন্ধ করব?'), t('Settings → Modules on/off. Turned-off modules leave Home and the Plan tab; your data stays.', 'সেটিংস → মডিউল চালু/বন্ধ। বন্ধ মডিউল হোম ও প্ল্যান থেকে সরে যায়; আপনার তথ্য থেকে যায়।')),
      ('module', t('Can I change my faith or routine later?', 'পরে কি ধর্ম বা রুটিন বদলানো যায়?'), t('Yes, from Profile → Personal details. Your plan is rebuilt from the next day.', 'হ্যাঁ, প্রোফাইল → ব্যক্তিগত তথ্য থেকে। পরের দিন থেকে পরিকল্পনা নতুন করে সাজানো হয়।')),
      ('money', t('Does DayScore hold my money?', 'DayScore কি আমার টাকা রাখে?'), t('No. Money is only a record you keep. Group trip money goes straight to the leader; the app never holds it.', 'না। টাকা শুধু আপনার রাখা হিসাব। গ্রুপ ট্যুরের টাকা সরাসরি লিডারের কাছে যায়; অ্যাপ কখনো টাকা রাখে না।')),
      ('money', t('Who can see my money?', 'আমার টাকার হিসাব কে দেখে?'), t('Only you. Money is never shown to friends or groups.', 'শুধু আপনি। বন্ধু বা গ্রুপকে কখনো টাকার হিসাব দেখানো হয় না।')),
      ('premium', t('What do I get with Premium?', 'প্রিমিয়ামে কী কী পাব?'), t('More companion chats a day, deeper weekly reviews, more streak freezes, no ads and all programs. Everything you need for a good day stays free.', 'দিনে বেশি সঙ্গী-চ্যাট, গভীর সাপ্তাহিক পর্যালোচনা, বেশি ধারা-বরফ, বিজ্ঞাপন নেই ও সব প্রোগ্রাম। ভালো দিনের জন্য যা দরকার তা ফ্রি-ই থাকে।')),
      ('premium', t('How do I cancel?', 'কীভাবে বাতিল করব?'), t('Settings → Subscription. You keep Premium until the end of the paid time.', 'সেটিংস → সাবস্ক্রিপশন। পরিশোধিত সময় শেষ হওয়া পর্যন্ত প্রিমিয়াম থাকবে।')),
    ];

class HelpScreen extends ConsumerStatefulWidget {
  const HelpScreen({super.key});
  @override
  ConsumerState<HelpScreen> createState() => _HelpState();
}

class _HelpState extends ConsumerState<HelpScreen> {
  int topic = 0, open = 0;
  final q = TextEditingController();
  static const topics = ['score', 'module', 'money', 'premium'];

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final app = (ref.watch(configProvider).value?['app'] as Map?) ?? const {};
    final email = '${app['supportEmail'] ?? 'support@dayscore.app'}';
    final text = q.text.trim().toLowerCase();
    final list = _faq().where((f) => text.isNotEmpty ? '${f.$2} ${f.$3}'.toLowerCase().contains(text) : f.$1 == topics[topic]).toList();
    return Screen(back: true, title: t('Help', 'সাহায্য'), bottom: [
      Btn(t('Message support', 'সাপোর্টে মেসেজ দিন'), onTap: () => launchUrl(Uri.parse('mailto:$email?subject=DayScore'))),
    ], children: [
      Container(height: 48, padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Row(children: [
        Icon(LucideIcons.search, size: 18, color: ds.text2), gap8,
        Expanded(child: TextField(controller: q, onChanged: (_) => setState(() => open = 0), style: context.ty.bodyM,
            decoration: InputDecoration(isDense: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, hintText: t('Search a question…', 'প্রশ্ন খুঁজুন…'), hintStyle: context.ty.bodyS))),
      ])),
      if (text.isEmpty) SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
        for (final (i, l) in [t('Score', 'স্কোর'), t('Modules', 'মডিউল'), t('Money', 'টাকা'), t('Premium', 'প্রিমিয়াম')].indexed)
          Padding(padding: const EdgeInsets.only(right: 8), child: Pill(l, selected: topic == i, onTap: () => setState(() { topic = i; open = 0; }))),
      ])),
      if (list.isEmpty) Empty(t('No answer found', 'কোনো উত্তর পাওয়া যায়নি'), t('Write to us and we will help.', 'আমাদের লিখুন, আমরা সাহায্য করব।'), icon: LucideIcons.circleQuestionMark)
      else Box(child: Column(children: [
        for (final (i, f) in list.indexed) InkWell(onTap: () => setState(() => open = open == i ? -1 : i), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: Tx(f.$2, (ty) => ty.titleS)), Icon(open == i ? LucideIcons.x : LucideIcons.plus, size: 18, color: ds.icon)]),
          if (open == i) ...[gap4, Tx(f.$3, (ty) => ty.caption, color: ds.text2)],
        ]))),
      ])),
      Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(20), child: InkWell(borderRadius: BorderRadius.circular(20), onTap: () => launchUrl(Uri.parse('mailto:$email?subject=DayScore')),
          child: Padding(padding: const EdgeInsets.all(14), child: Row(children: [
            const SizedBox(width: 48, height: 48, child: Companion(mood: 'wave', size: 48, portrait: true)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('No answer?', 'উত্তর পাননি?'), (ty) => ty.titleS),
              Tx(t('Talk to us', 'আমাদের সাথে কথা বলুন'), (ty) => ty.caption, color: ds.text2),
            ])),
          ])))),
    ]);
  }
}

// ---- Figma 76: about -----------------------------------------------------------------------------------------------

class AboutScreen extends ConsumerWidget {
  const AboutScreen({super.key});
  static const version = appVersion;

  void _doc(BuildContext context, String title, String body) => sheet(context, title: title, (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(body, (ty) => ty.bodyM), gap16, Btn(t('Close', 'বন্ধ'), onTap: () => Navigator.pop(c)),
      ])));

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final app = (ref.watch(configProvider).value?['app'] as Map?) ?? const {};
    final site = '${app['website'] ?? 'https://dayscore.app'}';
    final storeUrl = '${app['playUrl'] ?? 'https://play.google.com/store/apps/details?id=app.dayscore'}';
    return Screen(back: true, title: t('About DayScore', 'DayScore সম্পর্কে'), children: [
      Column(children: [
        gap8,
        Container(width: 88, height: 88, decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color.lerp(ds.primary, Colors.white, .15)!, ds.primary]), borderRadius: BorderRadius.circular(24)),
            child: const Icon(LucideIcons.sparkle, color: Colors.white, size: 40)),
        gap12,
        Tx('${app['name'] ?? 'DayScore'}', (ty) => ty.titleL),
        Tx(t('Version $version', 'সংস্করণ ${n(version)}'), (ty) => ty.caption, color: ds.text2),
        gap4,
        Tx(t('A little better every day, at your own pace.', 'প্রতিদিন একটু ভালো — আপনার নিজের গতিতে।'), (ty) => ty.bodyS, color: ds.text2, align: TextAlign.center),
      ]),
      _group([
        SetRow(t('Terms of use', 'ব্যবহারের শর্তাবলি'), LucideIcons.fileText, onTap: () => _doc(context, t('Terms of use', 'ব্যবহারের শর্তাবলি'),
            t('DayScore gives general wellbeing guidance. It is not medical, legal, religious-ruling or financial advice. Use it kindly and lawfully, and keep your login to yourself.', 'DayScore সাধারণ সুস্থতার পরামর্শ দেয়। এটি চিকিৎসা, আইনি, ধর্মীয় ফতোয়া বা আর্থিক পরামর্শ নয়। সদয় ও বৈধভাবে ব্যবহার করুন এবং লগইন নিজের কাছে রাখুন।'))),
        SetRow(t('Privacy policy', 'গোপনীয়তা নীতি'), LucideIcons.shield, onTap: () => _doc(context, t('Privacy policy', 'গোপনীয়তা নীতি'),
            t('Your data belongs to you. We store it to run your account, never sell it, and you can download or delete it any time from Privacy and data.', 'আপনার তথ্য আপনারই। অ্যাকাউন্ট চালাতে আমরা তা রাখি, কখনো বিক্রি করি না, এবং “গোপনীয়তা ও ডেটা” থেকে যেকোনো সময় ডাউনলোড বা মুছে ফেলতে পারবেন।'))),
        SetRow(t('Open-source licences', 'ওপেন সোর্স লাইসেন্স'), LucideIcons.bookOpen, onTap: () => showLicensePage(context: context, applicationName: 'DayScore', applicationVersion: version)),
      ]),
      _group([
        SetRow(t('Rate the app', 'অ্যাপ রেটিং দিন'), LucideIcons.star, onTap: () => launchUrl(Uri.parse(storeUrl), mode: LaunchMode.externalApplication)),
        SetRow(t('Share with friends', 'বন্ধুদের সাথে শেয়ার'), LucideIcons.share2, onTap: () => SharePlus.instance.share(ShareParams(text: t('I use DayScore to plan a good day. Try it: $storeUrl', 'ভালো দিন সাজাতে আমি DayScore ব্যবহার করি। দেখো: $storeUrl')))),
        SetRow(t('Website', 'ওয়েবসাইট'), LucideIcons.globe, value: Uri.parse(site).host, onTap: () => launchUrl(Uri.parse(site), mode: LaunchMode.externalApplication)),
      ]),
      Center(child: Tx(t('Made with love in Bangladesh', 'বাংলাদেশে ভালোবাসা দিয়ে তৈরি'), (ty) => ty.caption, color: ds.disabled)),
    ]);
  }
}

// ---------------------------------------------------------------- Part K.2: my day times (the plan's anchors)

/// Wake, sleep, work and meal times. Saving moves every plan item that hangs on them at once (server rebuilds the plan).
class DayTimesScreen extends ConsumerStatefulWidget {
  const DayTimesScreen({super.key});
  @override
  ConsumerState<DayTimesScreen> createState() => _DayTimesState();
}

class _DayTimesState extends ConsumerState<DayTimesScreen> {
  Map<String, String?>? v;
  bool busy = false;

  @override
  Widget build(BuildContext context) {
    final p = (ref.watch(authProvider).user?['profile'] as Map?) ?? const {};
    v ??= {for (final k in ['wakeTime', 'sleepTime', 'workStart', 'workEnd', 'breakfastTime', 'lunchTime', 'dinnerTime']) k: p[k] as String?};
    final rows = [
      ('wakeTime', LucideIcons.sunrise, t('Wake up', 'ঘুম থেকে ওঠা'), '06:00'),
      ('sleepTime', LucideIcons.bed, t('Go to sleep', 'ঘুমাতে যাওয়া'), '23:00'),
      ('workStart', LucideIcons.briefcase, t('Work or study starts', 'কাজ বা পড়া শুরু'), '09:00'),
      ('workEnd', LucideIcons.briefcaseBusiness, t('Work or study ends', 'কাজ বা পড়া শেষ'), '17:00'),
      ('breakfastTime', LucideIcons.coffee, t('Breakfast', 'সকালের নাশতা'), null),
      ('lunchTime', LucideIcons.utensils, t('Lunch', 'দুপুরের খাবার'), null),
      ('dinnerTime', LucideIcons.soup, t('Dinner', 'রাতের খাবার'), null),
    ];
    return Screen(back: true, title: t('My day times', 'আমার দিনের সময়'), children: [
      Tx(t('Your plan follows these times. Change one and every item that depends on it moves with it.', 'আপনার পরিকল্পনা এই সময়গুলো মেনে চলে। একটা বদলালে তার ওপর নির্ভর করা সব কাজ সাথে সাথে সরে যাবে।'), (ty) => ty.bodyS, color: context.ds.text2),
      Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: Column(children: [
        for (final (k, ic, l, def) in rows)
          RowTile(l, icon: ic, sub: v![k] == null && def == null ? t('Follows your wake and sleep time', 'ঘুম থেকে ওঠা ও ঘুমের সময় মেনে') : null,
              trail: Tx(v![k] == null ? (def == null ? t('Auto', 'স্বয়ংক্রিয়') : clock(def)) : clock(v![k]), (ty) => ty.label),
              onTap: () async {
                final x = await pickTime(context, v![k] ?? def ?? '08:00');
                if (x != null) setState(() => v![k] = x);
              }),
      ])),
      Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: () async {
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'profile': {for (final e in v!.entries) if (e.value != null) e.key: e.value}}));
        if (!mounted) return;
        setState(() => busy = false);
        if (ok) {
          ref.reload(['/home', '/today', '/tasks', '/tasks?all=1']);
          toast(context, t('Saved. Your plan moved to your times.', 'সেভ হয়েছে। পরিকল্পনা আপনার সময়ে সরে গেছে।'), kind: ToastKind.success);
          context.pop();
        }
      }),
    ]);
  }
}
