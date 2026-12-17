import 'dart:convert';
import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';

import '../ui/kit.dart';
import '../ui/more.dart';
import '../ui/popups.dart';

// Medicine assistant v2 (Phase 3 M34): pills left and refill reminders, the prescription vault (photo plus the medicines
// the user types), a doctor-visit log with questions to ask, and a caregiver view. The app never suggests a dose.

const _medPaths = ['/health/stock', '/health/prescriptions', '/health/visits', '/r/reminders'];
void _reloadMeds(WidgetRef ref) => ref.reload(_medPaths);

String _daysLine(Map s) {
  final d = s['daysLeft'];
  if (d == null) return t('No daily use set', 'দৈনিক পরিমাণ দেওয়া নেই');
  if (d <= 0) return t('Runs out today', 'আজ শেষ হবে');
  return t('Runs out in $d day${d == 1 ? '' : 's'}', '${n(d)} দিনে শেষ হবে');
}

String _num(dynamic v) { final x = num0(v); return x == x.roundToDouble() ? n(x.round()) : n(x.toStringAsFixed(1)); }

Future<String?> _pickDate(BuildContext context, {String? initial, bool future = false}) async {
  final now = DateTime.now();
  final d = await showDatePicker(context: context, initialDate: parseDay(initial) ?? now, firstDate: DateTime(now.year - 10), lastDate: future ? DateTime(now.year + 3) : now);
  return d == null ? null : ymd(d);
}

class _DoseNote extends StatelessWidget {
  const _DoseNote();
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(LucideIcons.info, size: 16, color: context.ds.text2), gap8,
        Expanded(child: Tx(t('DayScore counts what you type and reminds you. It never suggests a medicine or a dose: follow your doctor.', 'DayScore শুধু আপনার লেখা হিসাব রাখে ও মনে করিয়ে দেয়। কোনো ওষুধ বা ডোজ বলে না: ডাক্তারের কথা মানুন।'), (ty) => ty.caption, color: context.ds.text2)),
      ]);
}

// ---- Medicines and refills ----------------------------------------------------------------------------------------------

class MedicinesScreen extends ConsumerWidget {
  const MedicinesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/stock', (o) {
        final ds = context.ds;
        final items = (o['items'] as List).cast<Map>();
        final active = items.where((x) => x['active'] == true).toList();
        final paused = items.where((x) => x['active'] != true).toList();
        final low = active.where((x) => x['low'] == true).toList();
        return Screen(back: true, title: t('Medicines', 'ওষুধ'), actionIcon: LucideIcons.plus, onAction: () => stockSheet(context, ref, o), onRefresh: () async => _reloadMeds(ref), children: [
          if (low.isNotEmpty) Box(color: ds.warningSoft, shadow: false, child: Row(children: [
            const Icon(LucideIcons.pill), gap12,
            Expanded(child: Tx(t('${low.length} medicine${low.length == 1 ? '' : 's'} to buy soon', '${n(low.length)}টি ওষুধ শিগগির কিনতে হবে'), (ty) => ty.label)),
          ])),
          if (items.isEmpty) Empty(t('No medicines yet', 'এখনো কোনো ওষুধ নেই'), t('Add one to count pills and get a reminder before it runs out.', 'যোগ করুন: বড়ি গুনে রাখবে, ফুরানোর আগে মনে করাবে।'), icon: LucideIcons.pill),
          for (final s in active) _StockCard(s, o),
          if (paused.isNotEmpty) ...[Sec(t('Stopped', 'বন্ধ')), for (final s in paused) _StockCard(s, o)],
          LinkGrid([
            (LucideIcons.fileText, t('Prescriptions', 'প্রেসক্রিপশন'), '/health/prescriptions'),
            (LucideIcons.stethoscope, t('Doctor visits', 'ডাক্তার দেখানো'), '/health/visits'),
            (LucideIcons.users, t('Family medicines', 'পরিবারের ওষুধ'), '/health/care'),
          ]),
          if (ref.on('health.interactions') && active.length > 1) Btn(t('Check for interactions', 'পারস্পরিক ক্রিয়া দেখুন'), kind: BtnKind.soft, icon: LucideIcons.shieldAlert, onTap: () => _interactions(context, ref)),
          const _DoseNote(),
        ]);
      });
}

class _StockCard extends ConsumerWidget {
  const _StockCard(this.s, this.all);
  final Map s, all;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final low = s['low'] == true && s['active'] == true;
    final times = (s['times'] as List? ?? const []).cast<String>();
    return Box(border: low ? Ds.warning : null, onTap: () => stockSheet(context, ref, all, s: s), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        IconBadge(LucideIcons.pill, bg: low ? ds.warningSoft : null), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(s['name'] ?? '', (ty) => ty.titleS, color: s['active'] == true ? null : ds.disabled),
          Tx('${t('About', 'প্রায়')} ${_num(s['pillsNow'])} ${t('left', 'টি বাকি')} · ${_num(s['perDay'])}/${t('day', 'দিন')}', (ty) => ty.caption, color: ds.text2),
        ])),
        if (s['active'] == true) Tx(_daysLine(s), (ty) => ty.label, color: low ? (ds.dark ? Ds.warning : const Color(0xFFA9791A)) : ds.brand),
      ]),
      if (times.isNotEmpty || (s['pharmacy'] ?? '') != '') ...[gap8, Wrap(spacing: 6, runSpacing: 6, children: [
        for (final x in times) Tag(n(x), i: 0),
        if ((s['pharmacy'] ?? '') != '') Tag(s['pharmacy'], i: 3),
      ])],
      if (s['active'] == true) ...[gap12, Row(children: [
        Expanded(child: Btn(t('Bought more', 'আরও কিনেছি'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          final v = await askText(context, t('How many did you buy?', 'কয়টি কিনেছেন?'), kb: TextInputType.number, action: t('Add', 'যোগ করুন'));
          final x = num.tryParse(v ?? '');
          if (x == null || x <= 0 || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/health/stock/${s['id']}/refill', {'added': x}))) _reloadMeds(ref);
        })),
        gap8,
        Expanded(child: Btn(t('Count again', 'আবার গুনুন'), kind: BtnKind.secondary, onTap: () async {
          final v = await askText(context, t('How many are left now?', 'এখন কয়টি আছে?'), kb: TextInputType.number, action: t('Save', 'সেভ'));
          final x = num.tryParse(v ?? '');
          if (x == null || x < 0 || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/health/stock/${s['id']}/count', {'pillsLeft': x}))) _reloadMeds(ref);
        })),
      ])],
    ]));
  }
}

/// Add or edit one medicine: daily use, count, reminder times, pharmacy, warning days and caregivers.
Future<void> stockSheet(BuildContext context, WidgetRef ref, Map all, {Map? s, Map? prefill, String? prescriptionId}) async {
  final name = TextEditingController(text: s?['name'] ?? prefill?['name'] ?? '');
  final perDay = TextEditingController(text: '${s?['perDay'] ?? 1}');
  final left = TextEditingController();
  final warn = TextEditingController(text: '${s?['warnDays'] ?? 5}');
  final pharmacy = TextEditingController(text: s?['pharmacy'] ?? '');
  final times = <String>[...((s?['times'] as List?) ?? const []).cast<String>()];
  final care = <String>{...((s?['caregiverIds'] as List?) ?? const []).cast<String>()};
  final people = (all['caregivers'] as List? ?? const []).cast<Map>();
  final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(s == null ? t('Add a medicine', 'ওষুধ যোগ করুন') : t('Edit medicine', 'ওষুধ বদলান'), (ty) => ty.titleM), gap12,
        Field(t('Name (as on the strip)', 'নাম (পাতায় যেমন লেখা)'), name), gap8,
        Row(children: [
          Expanded(child: Field(t('Taken per day', 'দিনে কয়টি'), perDay, kb: const TextInputType.numberWithOptions(decimal: true))), gap8,
          if (s == null) Expanded(child: Field(t('Pills you have now', 'এখন কয়টি আছে'), left, kb: TextInputType.number)),
        ]),
        gap8,
        Row(children: [
          Expanded(child: Field(t('Warn me days before', 'কত দিন আগে জানাবে'), warn, kb: TextInputType.number)), gap8,
          Expanded(child: Field(t('Pharmacy (optional)', 'ফার্মেসি (ঐচ্ছিক)'), pharmacy)),
        ]),
        gap12, Tx(t('Reminder times', 'মনে করানোর সময়'), (ty) => ty.label), gap8,
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final x in times) Pill('${n(x)}  ✕', selected: true, onTap: () => set(() => times.remove(x))),
          Pill(t('Add time', 'সময় যোগ'), icon: LucideIcons.alarmClock, onTap: () async {
            final v = await pickTime(c, times.isEmpty ? '08:00' : times.last);
            if (v != null && !times.contains(v)) set(() => times..add(v)..sort());
          }),
        ]),
        if (people.isNotEmpty && ref.on('health.caregiver')) ...[
          gap12, Tx(t('Also tell (refill alerts)', 'আরও জানাবে (ফুরানোর খবর)'), (ty) => ty.label), gap8,
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in people) Pill(p['name'], icon: LucideIcons.heartHandshake, selected: care.contains(p['userId']), onTap: () => set(() => care.contains(p['userId']) ? care.remove(p['userId']) : care.add(p['userId']))),
          ]),
        ],
        gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
        if (s != null) ...[gap8, Row(children: [
          Expanded(child: Btn(s['active'] == true ? t('Stopped taking it', 'খাওয়া বন্ধ') : t('Taking it again', 'আবার খাচ্ছি'), kind: BtnKind.secondary, onTap: () async {
            Navigator.pop(c);
            await attempt(context, () => ref.api.patch('/health/stock/${s['id']}', {'active': s['active'] != true}));
            _reloadMeds(ref);
          })),
          gap8,
          Expanded(child: Btn(t('Delete', 'মুছুন'), kind: BtnKind.danger, onTap: () async {
            Navigator.pop(c);
            if (!await confirm(context, t('Delete this medicine?', 'এই ওষুধ মুছবেন?'), t('Its count and reminder are removed.', 'হিসাব ও রিমাইন্ডার মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
            await ref.api.delete('/health/stock/${s['id']}');
            _reloadMeds(ref);
          })),
        ])],
      ]))));
  if (ok != true || name.text.trim().isEmpty || !context.mounted) return;
  final body = {
    'name': name.text.trim(), 'perDay': num.tryParse(perDay.text) ?? 1, 'warnDays': int.tryParse(warn.text) ?? 5, 'pharmacy': pharmacy.text.trim(), 'times': times,
    if (people.isNotEmpty) 'caregiverIds': care.toList(),
  };
  final saved = await attempt(context, () async {
    if (s == null) {
      await ref.api.post('/health/stock', {...body, 'pillsLeft': num.tryParse(left.text) ?? 0, 'prescriptionId': ?prescriptionId});
    } else {
      await ref.api.patch('/health/stock/${s['id']}', body);
    }
  });
  if (saved) {
    _reloadMeds(ref);
    if (context.mounted) toast(context, t('Saved', 'সেভ হয়েছে'));
  }
}

Future<void> _interactions(BuildContext context, WidgetRef ref) async {
  Map? r;
  final ok = await attempt(context, () async => r = await ref.api.post('/health/interactions', {}) as Map);
  if (!ok || r == null || !context.mounted) return;
  final list = (r!['interactions'] as List? ?? const []).cast<Map>();
  await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Interactions', 'পারস্পরিক ক্রিয়া'), (ty) => ty.titleM), gap8,
        if (list.isEmpty) Tx(t('The licensed source found nothing between your medicines.', 'লাইসেন্সকৃত উৎসে আপনার ওষুধগুলোর মধ্যে কিছু পাওয়া যায়নি।'), (ty) => ty.bodyM),
        for (final x in list) Padding(padding: const EdgeInsets.only(bottom: 8), child: Box(color: x['severity'] == 'MAJOR' || x['severity'] == 'HIGH' ? c.ds.dangerSoft : c.ds.warningSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${(x['drugs'] as List).join(' + ')} · ${x['severity']}', (ty) => ty.label), gap4, Tx(x['description'] ?? '', (ty) => ty.bodyM),
        ]))),
        gap8, Tx(lx(r!['note']), (ty) => ty.caption, color: c.ds.text2), gap16,
      ]));
}

// ---- Prescription vault -------------------------------------------------------------------------------------------------

class PrescriptionsScreen extends ConsumerWidget {
  const PrescriptionsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/prescriptions', (o) {
        final list = (o as List).cast<Map>();
        return Screen(back: true, title: t('Prescriptions', 'প্রেসক্রিপশন'), sub: t('A photo and the medicines you typed. Only you can open them.', 'ছবি আর আপনার লেখা ওষুধের নাম। শুধু আপনি খুলতে পারবেন।'),
            actionIcon: LucideIcons.plus, onAction: () => context.push('/health/prescriptions/new'), children: [
          if (list.isEmpty) Empty(t('Nothing saved yet', 'এখনো কিছু রাখা হয়নি'), t('Keep every prescription here, so it is with you at the next visit.', 'সব প্রেসক্রিপশন এখানে রাখুন, পরের বার দেখানোর সময় সাথে থাকবে।'), icon: LucideIcons.fileText),
          for (final r in list) Box(onTap: () => context.push('/health/prescriptions/${r['id']}'), child: RowTile(
            (r['doctor'] ?? '').toString().isEmpty ? t('Prescription', 'প্রেসক্রিপশন') : r['doctor'], icon: r['hasPhoto'] == true ? LucideIcons.image : LucideIcons.fileText,
            sub: '${shortDate(parseDay(r['date'])!)} · ${(r['medicines'] as List).map((m) => m['name']).join(', ')}', chev: true)),
          const _DoseNote(),
        ]);
      });
}

class PrescriptionScreen extends ConsumerStatefulWidget {
  const PrescriptionScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<PrescriptionScreen> createState() => _PrescriptionState();
}

class _PrescriptionState extends ConsumerState<PrescriptionScreen> {
  final doctor = TextEditingController(), notes = TextEditingController();
  String date = ymd(DateTime.now());
  final meds = <({TextEditingController name, TextEditingController strength, TextEditingController how})>[];
  Map? photo; // {mime, data} for a new photo
  Uint8List? shown;
  bool hasPhoto = false, loading = true, busy = false;

  void _addMed([Map? m]) => meds.add((name: TextEditingController(text: m?['name'] ?? ''), strength: TextEditingController(text: m?['strength'] ?? ''), how: TextEditingController(text: m?['howTaken'] ?? '')));

  @override
  void initState() {
    super.initState();
    if (widget.id == null) { _addMed(); loading = false; return; }
    () async {
      final all = (await ref.read(apiProvider).get('/health/prescriptions') as List).cast<Map>();
      final r = all.where((x) => x['id'] == widget.id).firstOrNull;
      if (r == null) { if (mounted) context.pop(); return; }
      doctor.text = r['doctor'] ?? ''; notes.text = r['notes'] ?? ''; date = r['date']; hasPhoto = r['hasPhoto'] == true;
      for (final m in r['medicines'] as List) { _addMed(m as Map); }
      if (meds.isEmpty) _addMed();
      if (hasPhoto) shown = await ref.read(apiProvider).bytes('/health/prescriptions/${widget.id}/photo').catchError((_) => Uint8List(0));
      if (mounted) setState(() => loading = false);
    }();
  }

  Future<void> _photo() async {
    final src = await sheet<ImageSource>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Btn(t('Take a photo', 'ছবি তুলুন'), icon: LucideIcons.camera, onTap: () => Navigator.pop(c, ImageSource.camera)), gap8,
          Btn(t('Pick from gallery', 'গ্যালারি থেকে'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: () => Navigator.pop(c, ImageSource.gallery)), gap8,
        ]));
    if (src == null) return;
    final f = await pickPhoto(context, src, size: 1600, quality: 70);
    if (f == null) return;
    final b = await f.readAsBytes();
    setState(() { shown = b; photo = {'mime': f.mimeType ?? (f.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'), 'data': base64Encode(b)}; });
  }

  Future<void> _save() async {
    setState(() => busy = true);
    final body = {
      'doctor': doctor.text.trim(), 'date': date, 'notes': notes.text.trim(),
      'medicines': [for (final m in meds) if (m.name.text.trim().isNotEmpty) {'name': m.name.text.trim(), 'strength': m.strength.text.trim(), 'howTaken': m.how.text.trim()}],
      'photo': ?photo,
    };
    final ok = await attempt(context, () => widget.id == null ? ref.api.post('/health/prescriptions', body) : ref.api.patch('/health/prescriptions/${widget.id}', body));
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { _reloadMeds(ref); context.pop(); }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return Load('/health/prescriptions', (_) => const SizedBox());
    final ds = context.ds;
    return Screen(back: true, title: widget.id == null ? t('New prescription', 'নতুন প্রেসক্রিপশন') : t('Prescription', 'প্রেসক্রিপশন'), children: [
      Box(pad: EdgeInsets.zero, onTap: _photo, child: ClipRRect(borderRadius: BorderRadius.circular(20), child: shown != null && shown!.isNotEmpty
          ? Image.memory(shown!, height: 260, fit: BoxFit.cover, width: double.infinity)
          : SizedBox(height: 140, child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
              Icon(LucideIcons.camera, color: ds.brand, size: 32), gap8, Tx(t('Add a photo of the prescription', 'প্রেসক্রিপশনের ছবি যোগ করুন'), (ty) => ty.label, color: ds.brand),
            ]))))),
      Field(t('Doctor', 'ডাক্তার'), doctor),
      Box(onTap: () async { final d = await _pickDate(context, initial: date); if (d != null) setState(() => date = d); }, child: RowTile(t('Date', 'তারিখ'), icon: LucideIcons.calendar, trailText: shortDate(parseDay(date)!))),
      Sec(t('Medicines on it', 'যে ওষুধ লেখা আছে'), action: t('Add', 'যোগ'), onAction: () => setState(_addMed)),
      Tx(t('Type them from the paper; the app does not read handwriting.', 'কাগজ দেখে লিখুন; অ্যাপ হাতের লেখা পড়ে না।'), (ty) => ty.caption, color: ds.text2),
      for (final (i, m) in meds.indexed) Box(child: Column(children: [
        Row(children: [Expanded(child: Field(t('Medicine', 'ওষুধ'), m.name)), IconButton(onPressed: () => setState(() => meds.removeAt(i)), icon: Icon(LucideIcons.x, color: ds.icon))]), gap8,
        Row(children: [Expanded(child: Field(t('Strength', 'মাত্রা'), m.strength, hint: t('500 mg', '৫০০ মি.গ্রা.'))), gap8, Expanded(flex: 2, child: Field(t('How to take (as written)', 'কীভাবে খাবেন (যেমন লেখা)'), m.how, hint: t('1+0+1 after food', '১+০+১ খাবার পর')))]),
        if (widget.id != null && m.name.text.trim().isNotEmpty && ref.routeShown('/health/medicines')) Align(alignment: Alignment.centerRight, child: Btn(t('Track pills', 'বড়ি গুনে রাখুন'), kind: BtnKind.text, wide: false, onTap: () async {
          final all = await ref.read(apiProvider).get('/health/stock') as Map;
          if (context.mounted) await stockSheet(context, ref, all, prefill: {'name': m.name.text.trim()}, prescriptionId: widget.id);
        })),
      ])),
      Field(t('Notes (private)', 'নোট (গোপন)'), notes, lines: 3),
      const _DoseNote(),
    ], bottom: [
      Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: _save),
      if (widget.id != null) Btn(t('Delete', 'মুছুন'), kind: BtnKind.text, onTap: () async {
        if (!await confirm(context, t('Delete this prescription?', 'এই প্রেসক্রিপশন মুছবেন?'), t('The photo is deleted too.', 'ছবিও মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
        await ref.api.delete('/health/prescriptions/${widget.id}');
        _reloadMeds(ref);
        if (context.mounted) context.pop();
      }),
    ]);
  }
}

// ---- Doctor visits ------------------------------------------------------------------------------------------------------

class VisitsScreen extends ConsumerWidget {
  const VisitsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/visits', (o) {
        final list = (o as List).cast<Map>();
        final today = ymd(DateTime.now());
        final next = list.where((v) => v['nextVisit'] != null && (v['nextVisit'] as String).compareTo(today) >= 0).map((v) => v['nextVisit'] as String).toList()..sort();
        return Screen(back: true, title: t('Doctor visits', 'ডাক্তার দেখানো'), actionIcon: LucideIcons.plus, onAction: () => context.push('/health/visits/new'), children: [
          if (next.isNotEmpty) Box(color: context.ds.primarySoft, shadow: false, child: RowTile(t('Next visit', 'পরের বার দেখানো'), icon: LucideIcons.calendarClock, trailText: shortDate(parseDay(next.first)!))),
          if (list.isEmpty) Empty(t('No visits yet', 'এখনো কিছু নেই'), t('Before a visit, write what you want to ask. After it, note what the doctor said.', 'দেখানোর আগে কী জিজ্ঞেস করবেন লিখুন। পরে ডাক্তার কী বললেন লিখে রাখুন।'), icon: LucideIcons.stethoscope),
          for (final v in list) Box(onTap: () => context.push('/health/visits/${v['id']}'), child: RowTile(
            (v['doctor'] ?? '').toString().isEmpty ? t('Visit', 'ডাক্তার দেখানো') : v['doctor'], icon: LucideIcons.stethoscope,
            sub: '${shortDate(parseDay(v['date'])!)}${(v['reason'] ?? '') != '' ? ' · ${v['reason']}' : ''}', chev: true,
            trailText: (v['questions'] as List).isEmpty ? null : '${n((v['questions'] as List).where((q) => q['done'] == true).length)}/${n((v['questions'] as List).length)}')),
        ]);
      });
}

class VisitScreen extends ConsumerStatefulWidget {
  const VisitScreen({super.key, this.id});
  final String? id;
  @override
  ConsumerState<VisitScreen> createState() => _VisitState();
}

class _VisitState extends ConsumerState<VisitScreen> {
  final doctor = TextEditingController(), place = TextEditingController(), reason = TextEditingController(), notes = TextEditingController();
  String date = ymd(DateTime.now());
  String? nextVisit;
  String topic = 'general';
  List<Map<String, dynamic>> qs = [];
  bool loading = true, busy = false, drafting = false;

  @override
  void initState() {
    super.initState();
    if (widget.id == null) { loading = false; return; }
    () async {
      final all = (await ref.read(apiProvider).get('/health/visits') as List).cast<Map>();
      final v = all.where((x) => x['id'] == widget.id).firstOrNull;
      if (v == null) { if (mounted) context.pop(); return; }
      doctor.text = v['doctor'] ?? ''; place.text = v['place'] ?? ''; reason.text = v['reason'] ?? ''; notes.text = v['notes'] ?? '';
      date = v['date']; nextVisit = v['nextVisit'];
      qs = [for (final q in v['questions'] as List) Map<String, dynamic>.from(q as Map)];
      if (mounted) setState(() => loading = false);
    }();
  }

  Future<void> _draft() async {
    setState(() => drafting = true);
    try {
      final r = await ref.api.post('/health/visits/questions', {'reason': reason.text.trim(), 'topic': topic, 'lang': Lang.code}) as Map;
      final have = qs.map((q) => q['q']).toSet();
      setState(() { for (final q in (r['questions'] as List).cast<String>()) { if (!have.contains(q)) qs.add({'q': q, 'done': false, 'answer': ''}); } });
      if (mounted && r['source'] == 'ai') toast(context, t('Drafted by the AI helper. Edit freely.', 'এআই সহকারী লিখেছে। ইচ্ছামতো বদলান।'));
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
    if (mounted) setState(() => drafting = false);
  }

  Future<void> _save() async {
    setState(() => busy = true);
    final body = {'doctor': doctor.text.trim(), 'place': place.text.trim(), 'reason': reason.text.trim(), 'notes': notes.text.trim(), 'date': date, 'nextVisit': nextVisit, 'questions': qs};
    final ok = await attempt(context, () => widget.id == null ? ref.api.post('/health/visits', body) : ref.api.patch('/health/visits/${widget.id}', body));
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) { ref.reload(['/health/visits']); context.pop(); }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return Load('/health/visits', (_) => const SizedBox());
    final ds = context.ds;
    final topics = [('general', t('General', 'সাধারণ')), ('newMedicine', t('New medicine', 'নতুন ওষুধ')), ('followUp', t('Follow-up', 'ফলো-আপ')), ('tests', t('Test results', 'রিপোর্ট')), ('child', t('My child', 'সন্তান'))];
    return Screen(back: true, title: widget.id == null ? t('New visit', 'নতুন ভিজিট') : t('Visit', 'ভিজিট'), children: [
      Row(children: [Expanded(child: Field(t('Doctor', 'ডাক্তার'), doctor)), gap8, Expanded(child: Field(t('Place', 'জায়গা'), place))]),
      Box(onTap: () async { final d = await _pickDate(context, initial: date, future: true); if (d != null) setState(() => date = d); }, child: RowTile(t('Date', 'তারিখ'), icon: LucideIcons.calendar, trailText: shortDate(parseDay(date)!))),
      Field(t('Why are you going? (private)', 'কেন দেখাবেন? (গোপন)'), reason, lines: 2),
      Sec(t('Questions to ask', 'যা জিজ্ঞেস করবেন'), action: t('Add', 'যোগ'), onAction: () async {
        final v = await askText(context, t('Your question', 'আপনার প্রশ্ন'), action: t('Add', 'যোগ'));
        if (v != null && v.trim().isNotEmpty) setState(() => qs.add({'q': v.trim(), 'done': false, 'answer': ''}));
      }),
      Chips([for (final x in topics) x.$2], isOn: (i) => topics[i].$1 == topic, onTap: (i) => setState(() => topic = topics[i].$1)),
      Btn(t('Suggest questions', 'প্রশ্ন সাজিয়ে দিন'), kind: BtnKind.soft, icon: LucideIcons.sparkles, busy: drafting, onTap: _draft),
      if (reason.text.trim().isNotEmpty) Tx(t('If an AI helper is set up, only the reason you typed is sent to it.', 'এআই সহকারী চালু থাকলে শুধু আপনার লেখা কারণটি পাঠানো হয়।'), (ty) => ty.caption, color: ds.text2),
      for (final (i, q) in qs.indexed) Box(pad: const EdgeInsets.fromLTRB(12, 8, 8, 8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          InkWell(onTap: () => setState(() => q['done'] = q['done'] != true), child: CheckDot(q['done'] == true)), gap8,
          Expanded(child: Tx(q['q'], (ty) => ty.bodyM)),
          IconButton(onPressed: () => setState(() => qs.removeAt(i)), icon: Icon(LucideIcons.x, size: 18, color: ds.icon)),
        ]),
        if (q['done'] == true || (q['answer'] ?? '') != '') InkWell(onTap: () async {
          final v = await askText(context, t('What the doctor said', 'ডাক্তার যা বললেন'), initial: q['answer'] ?? '', action: t('Save', 'সেভ'));
          if (v != null) setState(() => q['answer'] = v.trim());
        }, child: Padding(padding: const EdgeInsets.fromLTRB(32, 0, 8, 6), child: Tx((q['answer'] ?? '') == '' ? t('+ Note the answer', '+ উত্তর লিখুন') : q['answer'], (ty) => ty.caption, color: (q['answer'] ?? '') == '' ? ds.brand : ds.text2))),
      ])),
      Field(t('Notes after the visit (private)', 'দেখানোর পরের নোট (গোপন)'), notes, lines: 3),
      Box(onTap: () async { final d = await _pickDate(context, initial: nextVisit, future: true); setState(() => nextVisit = d); }, child: RowTile(t('Next visit', 'পরের বার'), icon: LucideIcons.calendarClock, trailText: nextVisit == null ? t('Not set', 'ঠিক হয়নি') : shortDate(parseDay(nextVisit)!))),
      const _DoseNote(),
    ], bottom: [
      Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: _save),
      if (widget.id != null) Btn(t('Delete', 'মুছুন'), kind: BtnKind.text, onTap: () async {
        if (!await confirm(context, t('Delete this visit?', 'এই ভিজিট মুছবেন?'), '', t('Delete', 'মুছুন'), danger: true)) return;
        await ref.api.delete('/health/visits/${widget.id}');
        ref.reload(['/health/visits']);
        if (context.mounted) context.pop();
      }),
    ]);
  }
}

// ---- Caregiver view -----------------------------------------------------------------------------------------------------

class CareScreen extends ConsumerWidget {
  const CareScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/care', (o) {
        final people = (o as List).cast<Map>();
        return Screen(back: true, title: t('Family medicines', 'পরিবারের ওষুধ'), sub: t('Medicines family members chose to share with you, so you can help them refill on time.', 'পরিবারের যাঁরা আপনাকে দেখাতে চেয়েছেন তাঁদের ওষুধ, যাতে সময়মতো কিনে দিতে পারেন।'), children: [
          if (people.isEmpty) Empty(t('Nothing shared with you', 'আপনার সাথে কিছু শেয়ার করা নেই'), t('A family member can add you as a caregiver from their medicine list.', 'পরিবারের কেউ তাঁর ওষুধের তালিকা থেকে আপনাকে যত্নকারী হিসেবে যোগ করতে পারেন।'), icon: LucideIcons.heartHandshake),
          for (final p in people) ...[
            Sec(p['name'] ?? ''),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final s in (p['items'] as List).cast<Map>()) RowTile(s['name'], icon: LucideIcons.pill, sub: '${t('About', 'প্রায়')} ${_num(s['pillsNow'])} ${t('left', 'টি বাকি')}', trailText: _daysLine(s), trailColor: s['low'] == true ? Ds.danger : null),
            ])),
          ],
        ]);
      });
}

/// Small Home/health card: medicines about to run out.
class RefillTile extends ConsumerWidget {
  const RefillTile({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('health.refills')) return const SizedBox.shrink();
    final v = ref.watch(getProvider('/health/stock')).value;
    final low = v is Map ? (v['items'] as List).cast<Map>().where((x) => x['low'] == true && x['active'] == true).toList() : const <Map>[];
    if (low.isEmpty) return const SizedBox.shrink();
    return Box(color: context.ds.warningSoft, shadow: false, onTap: () => context.push('/health/medicines'), child: Row(children: [
      const Icon(LucideIcons.pill), gap12,
      Expanded(child: Tx(low.map((s) => '${s['name']}: ${_daysLine(s)}').join('\n'), (ty) => ty.label)),
      Icon(LucideIcons.chevronRight, color: context.ds.icon),
    ]));
  }
}
