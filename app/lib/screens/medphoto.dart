// M49 (Master Part F.4): medicines with a photo. Photo -> printed words read on the phone -> matched to the registered
// medicine list -> the person confirms one -> picks times. The app never proposes a dose.
import '../ui/popup_host.dart';
import 'dart:convert';
import 'dart:typed_data';
import 'package:image_picker/image_picker.dart';
import '../core/ocr.dart';
import '../ui/kit.dart';
import '../ui/more.dart';
import '../ui/popups.dart';

const _medPaths = ['/health/medicines', '/health/stock', '/tasks/today', '/home', '/loop/today', '/health/medicines/adherence?days=30'];
const _slots = [('MORNING', 'Morning', 'সকাল', LucideIcons.sunrise), ('NOON', 'Noon', 'দুপুর', LucideIcons.sun), ('NIGHT', 'Night', 'রাত', LucideIcons.moon)];
const _foods = [('BEFORE', 'Before food', 'খাবারের আগে'), ('AFTER', 'After food', 'খাবারের পরে'), ('ANY', 'Any time', 'যেকোনো সময়')];
const _reasons = [('FORGOT', 'I forgot', 'ভুলে গেছি'), ('NOT_HOME', 'Not with me', 'সাথে ছিল না'), ('RAN_OUT', 'Ran out', 'শেষ হয়ে গেছে'), ('SIDE_EFFECT', 'It made me feel bad', 'খেলে খারাপ লাগে'), ('DOCTOR_SAID', 'Doctor said to stop', 'ডাক্তার বন্ধ করতে বলেছেন'), ('OTHER', 'Other', 'অন্য কারণ')];

String _slotName(Map d) => d['label'] != null ? lx(d['label']) : clock('${d['time'] ?? ''}');
String _foodName(dynamic f) => f == 'BEFORE' ? t('before food', 'খাবারের আগে') : f == 'AFTER' ? t('after food', 'খাবারের পরে') : '';

/// The person's own photo of the pack; a pill icon until there is one.
class MedPhoto extends ConsumerWidget {
  const MedPhoto(this.id, {super.key, this.has = true, this.size = 56, this.bytes});
  final String? id;
  final bool has;
  final double size;
  final Uint8List? bytes;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final b = bytes ?? (has && id != null ? ref.watch(_photoProvider(id!)).value : null);
    return Container(width: size, height: size, clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(size * .28)),
        child: b != null && b.isNotEmpty ? Image.memory(b, fit: BoxFit.cover, gaplessPlayback: true, semanticLabel: t('Photo of the medicine', 'ওষুধের ছবি')) : Icon(LucideIcons.pill, color: ds.brand, size: size * .45));
  }
}

final _photoProvider = FutureProvider.family<Uint8List, String>((ref, id) => ref.read(apiProvider).bytes('/health/medicines/$id/photo').catchError((_) => Uint8List(0)));

Future<void> _dose(BuildContext context, WidgetRef ref, String id, Map d, String status, [String? reason]) async {
  Map? r;
  final ok = await attempt(context, () async => r = await ref.api.post('/health/medicines/$id/dose', {'slot': d['slot'], 'status': status, 'reason': ?reason}) as Map);
  ref.reload(_medPaths);
  ref.invalidate(getProvider('/health/medicines/$id'));
  if (ok && context.mounted && r?['tip'] != null) toast(context, lx(r!['tip']), kind: ToastKind.info);
}

void _skipSheet(BuildContext context, WidgetRef ref, String id, Map d) => sheet(context, title: t('Why not this time?', 'এবার কেন নয়?'), (c) => Column(mainAxisSize: MainAxisSize.min, children: [
      for (final r in _reasons) Padding(padding: const EdgeInsets.only(bottom: 8), child: Btn(t(r.$2, r.$3), kind: BtnKind.secondary, onTap: () { Navigator.pop(c); _dose(context, ref, id, d, 'SKIPPED', r.$1); })),
    ]));

/// One time of today: tap to mark taken, the small button skips with a reason.
class _DoseRow extends ConsumerWidget {
  const _DoseRow(this.id, this.d);
  final String id;
  final Map d;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final st = d['status'];
    final taken = st == 'TAKEN', skipped = st == 'SKIPPED', off = st == 'OFF';
    final food = _foodName(d['food']);
    return Padding(padding: const EdgeInsets.only(top: 10), child: Row(children: [
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx([_slotName(d), if (d['label'] != null && d['time'] != null) clock('${d['time']}')].join(' · '), (ty) => ty.bodyM),
        if (food.isNotEmpty || skipped) Tx(skipped ? t('Skipped today', 'আজ বাদ') : food, (ty) => ty.caption, color: skipped ? Ds.warning : ds.text2),
      ])),
      if (!off && !taken && !skipped) Btn(t('Skip', 'বাদ'), kind: BtnKind.text, wide: false, onTap: () => _skipSheet(context, ref, id, d)),
      if (!off) Semantics(button: true, checked: taken, label: t('Taken', 'খেয়েছি'), child: InkWell(customBorder: const StadiumBorder(), onTap: () => _dose(context, ref, id, d, taken || skipped ? 'UNDO' : 'TAKEN'),
          child: Container(height: 40, padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: taken ? Ds.success : skipped ? ds.track : ds.primarySoft, borderRadius: BorderRadius.circular(20)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(taken ? LucideIcons.check : skipped ? LucideIcons.undo2 : LucideIcons.pill, size: 16, color: taken ? Colors.white : ds.brand), gap4,
                Tx(taken ? t('Taken', 'খেয়েছি') : skipped ? t('Undo', 'ফেরান') : t('Take', 'খেলাম'), (ty) => ty.label, color: taken ? Colors.white : ds.brand),
              ])))),
    ]));
  }
}

class MedicineListScreen extends ConsumerWidget {
  const MedicineListScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/medicines', (o) {
        final ds = context.ds;
        final items = ((o as Map)['items'] as List).cast<Map>();
        final active = items.where((x) => x['active'] == true).toList();
        final done = items.where((x) => x['active'] != true).toList();
        final a = o['adherence'] as Map?;
        final photo = o['photo'] == true;
        return Screen(back: true, title: t('Medicines', 'ওষুধ'), onRefresh: () async => ref.reload(_medPaths), bottom: [
          if (photo) Btn(t('Take a photo of the medicine', 'ওষুধের ছবি তুলুন'), icon: LucideIcons.camera, onTap: () => context.push('/health/medicines/add?mode=photo')),
          if (photo) gap8,
          UiKey('meds.add', child: Btn(t('Type the name', 'নাম লিখে যোগ করুন'), kind: photo ? BtnKind.secondary : BtnKind.primary, icon: LucideIcons.keyboard, onTap: () => context.push('/health/medicines/add?mode=type'))),
        ], children: [
          if (a?['percent'] != null) Box(color: ds.primarySoft, shadow: false, child: Row(children: [
            SizedBox(width: 56, height: 56, child: Stack(alignment: Alignment.center, children: [
              SizedBox(width: 56, height: 56, child: CircularProgressIndicator(value: num0(a!['percent']) / 100, strokeWidth: 6, color: ds.primary, backgroundColor: ds.surface)),
              Tx('${n(a['percent'])}%', (ty) => ty.label),
            ])), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Taken on time, last 30 days', 'গত ৩০ দিনে সময়মতো খাওয়া'), (ty) => ty.titleS),
              Tx(t('${a['taken']} of ${a['planned']} times', '${n(a['planned'])} বারের মধ্যে ${n(a['taken'])} বার'), (ty) => ty.bodyS, color: ds.text2),
            ])),
          ])),
          if (items.isEmpty) Empty(t('No medicines yet', 'এখনো কোনো ওষুধ নেই'), t('Take a photo of the strip or box. I will find its name, and remind you at the times you pick.', 'পাতা বা বাক্সের ছবি তুলুন। নাম খুঁজে দেব, আপনার বেছে নেওয়া সময়ে মনে করিয়ে দেব।'), icon: LucideIcons.pill),
          for (final m in active) _MedCard(m),
          if (done.isNotEmpty) ...[Sec(t('Finished or stopped', 'শেষ বা বন্ধ')), for (final m in done) _MedCard(m)],
          LinkGrid([
            (LucideIcons.fileText, t('Prescriptions', 'প্রেসক্রিপশন'), '/health/prescriptions'),
            (LucideIcons.stethoscope, t('Doctor visits', 'ডাক্তার দেখানো'), '/health/visits'),
            (LucideIcons.users, t('Family medicines', 'পরিবারের ওষুধ'), '/health/care'),
          ]),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.info, size: 16, color: ds.text2), gap8, Expanded(child: Tx(lx(o['note']), (ty) => ty.caption, color: ds.text2))]),
        ]);
      });
}

class _MedCard extends ConsumerWidget {
  const _MedCard(this.m);
  final Map m;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final id = '${m['id']}';
    final doses = (m['doses'] as List).cast<Map>();
    final on = m['active'] == true;
    return Box(color: on ? ds.surface : ds.track, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      InkWell(onTap: () => context.push('/health/medicines/$id'), child: Row(children: [
        MedPhoto(id, has: m['hasPhoto'] == true), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx([m['name'], m['strength']].where((x) => '${x ?? ''}'.isNotEmpty).join(' '), (ty) => ty.titleS, max: 2),
          if ('${m['generic'] ?? ''}'.isNotEmpty) Tx('${m['generic']}${'${m['form'] ?? ''}'.isEmpty ? '' : ' · ${m['form']}'}', (ty) => ty.caption, color: ds.text2, max: 1),
          if (m['low'] == true) Tx(t('About ${m['daysLeft']} days left. Time to buy.', 'আর প্রায় ${n(m['daysLeft'])} দিনের আছে। কেনার সময় হয়েছে।'), (ty) => ty.caption, color: Ds.warning),
          if (m['ended'] == true) Tx(t('Course finished', 'কোর্স শেষ'), (ty) => ty.caption, color: ds.text2),
        ])),
        Icon(LucideIcons.chevronRight, color: ds.text2),
      ])),
      if (on && doses.isEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Btn(t('Set the times', 'সময় ঠিক করুন'), kind: BtnKind.soft, onTap: () => context.push('/health/medicines/$id'))),
      if (on) for (final d in doses) _DoseRow(id, d),
    ]));
  }
}

/// The times the person picks. Nothing here suggests how much to take.
class ScheduleEditor extends StatefulWidget {
  const ScheduleEditor({super.key, required this.value, required this.onChanged});
  final Map value;
  final ValueChanged<Map> onChanged;
  @override
  State<ScheduleEditor> createState() => _ScheduleEditorState();
}

class _ScheduleEditorState extends State<ScheduleEditor> {
  late List<Map> slots = ((widget.value['slots'] as List?) ?? const []).map((x) => {...(x as Map)}).toList();
  late int? days = (widget.value['days'] as num?)?.toInt();
  void _emit() => widget.onChanged({'slots': slots, 'days': days, if (widget.value['start'] != null) 'start': widget.value['start']});
  Map? _of(String key) => slots.where((s) => s['key'] == key).firstOrNull;

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final custom = slots.where((s) => !_slots.any((x) => x.$1 == s['key'])).toList();
    Widget food(Map s) => Padding(padding: const EdgeInsets.only(top: 8, bottom: 4), child: Wrap(spacing: 8, runSpacing: 8, children: [
          for (final f in _foods) Pill(t(f.$2, f.$3), selected: (s['food'] ?? 'ANY') == f.$1, onTap: () { setState(() => s['food'] = f.$1); _emit(); }),
        ]));
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        for (final o in _slots) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Box(color: _of(o.$1) != null ? ds.primarySoft : ds.surface, onTap: () { setState(() { final s = _of(o.$1); s != null ? slots.remove(s) : slots.add({'key': o.$1, 'food': 'AFTER'}); }); _emit(); },
            child: Column(children: [Icon(o.$4, color: _of(o.$1) != null ? ds.brand : ds.text2), gap8, Tx(t(o.$2, o.$3), (ty) => ty.bodyS)])))),
      ]),
      for (final o in _slots) if (_of(o.$1) != null) ...[gap12, Tx(t(o.$2, o.$3), (ty) => ty.label), food(_of(o.$1)!)],
      for (final s in custom) ...[gap12, Row(children: [Expanded(child: Tx(clock('${s['time']}'), (ty) => ty.label)), InkWell(onTap: () { setState(() => slots.remove(s)); _emit(); }, child: Icon(LucideIcons.x, size: 18, color: ds.text2))]), food(s)],
      gap8,
      Btn(t('Add my own time', 'নিজের সময় যোগ করুন'), kind: BtnKind.text, icon: LucideIcons.clock, onTap: () async {
        final r = await pickTime(context, '08:00');
        if (r == null) return;
        setState(() { if (!slots.any((s) => s['time'] == r)) slots.add({'key': 'T${r.replaceAll(':', '')}', 'time': r, 'food': 'ANY'}); });
        _emit();
      }),
      Sec(t('For how long?', 'কত দিন?')),
      Wrap(spacing: 8, runSpacing: 8, children: [
        Pill(t('Ongoing', 'চলবে'), selected: days == null, onTap: () { setState(() => days = null); _emit(); }),
        for (final d in const [3, 5, 7, 10, 14, 30]) Pill(t('$d days', '${n(d)} দিন'), selected: days == d, onTap: () { setState(() => days = d); _emit(); }),
      ]),
    ]);
  }
}

class MedicineAddScreen extends ConsumerStatefulWidget {
  const MedicineAddScreen({super.key, this.mode = 'photo'});
  final String mode;
  @override
  ConsumerState<MedicineAddScreen> createState() => _MedicineAddState();
}

class _MedicineAddState extends ConsumerState<MedicineAddScreen> {
  // steps: pick (photo or typing) -> matches -> schedule
  String step = 'pick';
  Uint8List? shot;
  Map? photo; // {mime, data}
  String read = '';
  List<Map> matches = [];
  Map? note, chosen;
  bool busy = false, needConsent = false, typing = false;
  final name = TextEditingController(), pills = TextEditingController();
  Map schedule = {'slots': [], 'days': null};

  @override
  void initState() { super.initState(); typing = widget.mode == 'type'; }
  @override
  void dispose() { name.dispose(); pills.dispose(); super.dispose(); }

  Future<void> _take(ImageSource src) async {
    // 1280 px and quality 70 keeps the upload near 150 KB (Part D.7) and still sharp enough to read.
    final f = await pickPhoto(context, src, size: 1280, quality: 70);
    if (f == null || !mounted) return;
    setState(() => busy = true);
    final b = await f.readAsBytes();
    final text = await readPrintedText(f.path);
    if (!mounted) return;
    setState(() { shot = b; photo = {'mime': f.mimeType ?? (f.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'), 'data': base64Encode(b)}; read = text; });
    await _scan(false);
  }

  Future<void> _scan(bool consent) async {
    setState(() => busy = true);
    Map? r;
    await attempt(context, () async => r = await ref.api.post('/health/medicines/scan', {'text': read, if (photo != null) 'photo': photo, 'consent': consent}) as Map);
    if (!mounted) return;
    setState(() {
      busy = false;
      if (r == null) return;
      needConsent = r!['needConsent'] == true; note = r!['note'] as Map?;
      matches = ((r!['matches'] as List?) ?? const []).cast<Map>();
      if ('${r!['text'] ?? ''}'.isNotEmpty) read = '${r!['text']}';
      step = needConsent ? 'pick' : 'matches';
    });
  }

  Future<void> _search() async {
    final q = name.text.trim();
    if (q.length < 2) return;
    setState(() => busy = true);
    Map? r;
    await attempt(context, () async => r = await ref.api.get('/health/medicines/search?q=${Uri.encodeQueryComponent(q)}') as Map);
    if (!mounted) return;
    setState(() { busy = false; matches = ((r?['matches'] as List?) ?? const []).cast<Map>(); note = null; step = 'matches'; });
  }

  Future<void> _save() async {
    setState(() => busy = true);
    Map? r;
    final ok = await attempt(context, () async => r = await ref.api.post('/health/medicines', {
          if (chosen != null) 'drugId': chosen!['drugId'] else 'name': name.text.trim(),
          'photo': ?photo, 'schedule': schedule, if (int.tryParse(pills.text.trim()) != null) 'pillsLeft': int.parse(pills.text.trim()), 'confirmed': true,
        }) as Map);
    if (!mounted) return;
    setState(() => busy = false);
    if (!ok || r == null) return;
    popupEvent('med_added');
    ref.reload(_medPaths);
    toast(context, t('Saved. I will remind you at these times.', 'সেভ হয়েছে। এই সময়গুলোতে মনে করিয়ে দেব।'), kind: ToastKind.success);
    context.pushReplacement('/health/medicines/${r!['id']}');
  }

  @override
  Widget build(BuildContext context) => switch (step) { 'matches' => _matches(context), 'schedule' => _schedule(context), _ => _pick(context) };

  Widget _pick(BuildContext context) {
    final ds = context.ds;
    if (typing) {
      return Screen(back: true, title: t('Add a medicine', 'ওষুধ যোগ করুন'), bottom: [Btn(t('Find it', 'খুঁজে দেখুন'), busy: busy, onTap: _search)], children: [
        Tx(t('Type the name printed on the pack.', 'প্যাকেটে লেখা নামটা টাইপ করুন।'), (ty) => ty.bodyM, color: ds.text2),
        Field(t('Medicine name', 'ওষুধের নাম'), name, hint: t('For example: Napa 500', 'যেমন: Napa 500'), onChanged: (_) => setState(() {})),
        if (ref.on('health.medPhoto')) Btn(t('Take a photo instead', 'বরং ছবি তুলি'), kind: BtnKind.text, icon: LucideIcons.camera, onTap: () => setState(() => typing = false)),
      ]);
    }
    return Screen(back: true, title: t('Photo of the medicine', 'ওষুধের ছবি'), bottom: [
      if (needConsent) Btn(t('Yes, let the AI helper read it', 'হ্যাঁ, AI সহকারী পড়ুক'), busy: busy, onTap: () => _scan(true))
      else Btn(t('Take a photo', 'ছবি তুলুন'), icon: LucideIcons.camera, busy: busy, onTap: () => _take(ImageSource.camera)),
      gap8,
      if (needConsent) Btn(t('No, I will type the name', 'না, নাম লিখে দিই'), kind: BtnKind.secondary, onTap: () => setState(() { typing = true; needConsent = false; }))
      else Btn(t('Pick from gallery', 'গ্যালারি থেকে'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: busy ? null : () => _take(ImageSource.gallery)),
    ], children: [
      if (shot != null) Center(child: ClipRRect(borderRadius: BorderRadius.circular(24), child: Image.memory(shot!, height: 220, fit: BoxFit.cover)))
      else Center(child: Container(width: 160, height: 160, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(LucideIcons.scanLine, size: 64, color: ds.brand))),
      if (needConsent) NoteCard(t('The phone could not read it', 'ফোন পড়তে পারেনি'), lx(note), icon: LucideIcons.sparkles)
      else ...[
        Tx(t('Photograph the strip, the box, or one line of the prescription.', 'পাতা, বাক্স বা প্রেসক্রিপশনের একটি লাইনের ছবি তুলুন।'), (ty) => ty.titleS, align: TextAlign.center),
        for (final x in [
          (LucideIcons.type, t('The printed name should be clear and in light.', 'ছাপা নামটা যেন পরিষ্কার ও আলোতে থাকে।')),
          (LucideIcons.shieldCheck, t('You confirm the name before anything is saved.', 'সেভ হওয়ার আগে নামটা আপনিই নিশ্চিত করবেন।')),
          (LucideIcons.image, t('Your own photo becomes the picture on the card.', 'আপনার তোলা ছবিই কার্ডের ছবি হবে।')),
        ]) Row(children: [Icon(x.$1, size: 18, color: ds.brand), gap12, Expanded(child: Tx(x.$2, (ty) => ty.bodyM))]),
        Btn(t('Type the name instead', 'বরং নাম লিখে দিই'), kind: BtnKind.text, onTap: () => setState(() => typing = true)),
      ],
    ]);
  }

  Widget _matches(BuildContext context) {
    final ds = context.ds;
    return Screen(back: true, onBack: () => setState(() { step = 'pick'; needConsent = false; }), title: t('Which one is it?', 'কোনটা আপনার?'), bottom: [
      if (matches.isEmpty && name.text.trim().isNotEmpty) Btn(t('Save "${name.text.trim()}" as I typed it', '"${name.text.trim()}" এভাবেই সেভ করুন'), onTap: () => setState(() { chosen = null; step = 'schedule'; }))
      else if (!typing || matches.isEmpty) Btn(t('Type the name instead', 'নাম লিখে খুঁজি'), kind: BtnKind.secondary, onTap: () => setState(() { typing = true; step = 'pick'; })),
    ], children: [
      if (shot != null) Row(children: [MedPhoto(null, bytes: shot, size: 64), gap12, Expanded(child: Tx(lx(note), (ty) => ty.bodyM))])
      else if (matches.isNotEmpty) Tx(t('Pick the one that matches your pack. Nothing is saved until you confirm.', 'আপনার প্যাকেটের সাথে যেটা মেলে সেটা বেছে নিন। নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।'), (ty) => ty.bodyM, color: ds.text2),
      if (matches.isEmpty) Empty(t('Not found in the list', 'তালিকায় পাইনি'), t('Check the spelling, or save it with the name you typed.', 'বানান দেখে নিন, অথবা আপনার লেখা নামেই সেভ করুন।'), icon: LucideIcons.searchX),
      for (final m in matches) Box(onTap: () => setState(() { chosen = m; step = 'schedule'; }), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${m['brand']} ${m['strength']}'.trim(), (ty) => ty.titleS, max: 2),
          Tx(['${m['generic']}', '${m['form']}'].where((x) => x.isNotEmpty).join(' · '), (ty) => ty.bodyS, color: ds.text2),
          if ('${m['company'] ?? ''}'.isNotEmpty) Tx('${m['company']}', (ty) => ty.caption, color: ds.text2, max: 1),
        ])),
        Icon(LucideIcons.chevronRight, color: ds.text2),
      ])),
      if (read.isNotEmpty && shot != null) Tx(t('Words read from the photo: ', 'ছবি থেকে পড়া লেখা: ') + read.replaceAll('\n', ' · '), (ty) => ty.caption, color: ds.text2, max: 3),
    ]);
  }

  Widget _schedule(BuildContext context) {
    final ds = context.ds;
    final c = chosen;
    final has = (schedule['slots'] as List).isNotEmpty;
    return Screen(back: true, onBack: () => setState(() => step = 'matches'), title: t('When do you take it?', 'কখন খান?'), bottom: [Btn(t('Confirm and save', 'নিশ্চিত করে সেভ করুন'), busy: busy, onTap: has ? _save : null)], children: [
      Box(color: ds.primarySoft, shadow: false, child: Row(children: [
        MedPhoto(null, bytes: shot, has: false, size: 64), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(c == null ? name.text.trim() : '${c['brand']} ${c['strength']}'.trim(), (ty) => ty.titleS, max: 2),
          if (c != null) Tx(['${c['generic']}', '${c['form']}'].where((x) => x.isNotEmpty).join(' · '), (ty) => ty.bodyS, color: ds.text2),
          for (final u in ((c?['uses'] as List?) ?? const []).take(2)) Padding(padding: const EdgeInsets.only(top: 4), child: Tx(lx(u), (ty) => ty.bodyS)),
        ])),
      ])),
      Tx(t('Pick the times your doctor or the label gave you.', 'ডাক্তার বা লেবেল যে সময় বলেছে সেগুলো বেছে নিন।'), (ty) => ty.bodyM, color: ds.text2),
      ScheduleEditor(value: schedule, onChanged: (v) => setState(() => schedule = v)),
      Field(t('How many do you have now? (optional)', 'এখন কয়টা আছে? (ঐচ্ছিক)'), pills, hint: t('To remind you before it runs out', 'ফুরানোর আগে মনে করাতে'), kb: TextInputType.number),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.info, size: 16, color: ds.text2), gap8, Expanded(child: Tx(t('DayScore never suggests a dose. Take it as your doctor or the label says.', 'DayScore কখনো ডোজ বলে না। ডাক্তার বা লেবেল যেভাবে বলেছে সেভাবে খান।'), (ty) => ty.caption, color: ds.text2))]),
    ]);
  }
}

class MedicineDetailScreen extends ConsumerStatefulWidget {
  const MedicineDetailScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<MedicineDetailScreen> createState() => _MedicineDetailState();
}

class _MedicineDetailState extends ConsumerState<MedicineDetailScreen> {
  Map? edit; // schedule being changed
  bool busy = false;
  String get path => '/health/medicines/${widget.id}';

  Future<void> _patch(Map<String, dynamic> body) async {
    setState(() => busy = true);
    final ok = await attempt(context, () => ref.api.send('PATCH', path, body));
    ref.reload(_medPaths); ref.invalidate(getProvider(path));
    if (mounted) setState(() { busy = false; if (ok) edit = null; });
  }

  Future<void> _count(Map m) async {
    final c = TextEditingController(text: m['pillsNow'] == null ? '' : '${num0(m['pillsNow']).round()}');
    await sheet(context, title: t('How many are left?', 'কয়টা বাকি আছে?'), (x) => Column(mainAxisSize: MainAxisSize.min, children: [
          Field(t('Count now', 'এখন আছে'), c, kb: TextInputType.number), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () { final v = int.tryParse(c.text.trim()); if (v == null) return; Navigator.pop(x); _patch({'pillsLeft': v}); }),
        ]));
  }

  @override
  Widget build(BuildContext context) => Load(path, (o) {
        final ds = context.ds;
        final m = o as Map;
        final doses = (m['doses'] as List).cast<Map>();
        final about = (m['about'] as List).cast<Map>();
        final a = m['adherence'] as Map?;
        final on = m['active'] == true;
        final hist = (m['history'] as List).cast<Map>();
        return Screen(back: true, title: t('Medicine', 'ওষুধ'), actionIcon: LucideIcons.trash2, onAction: () async {
          if (!await confirm(context, t('Remove this medicine?', 'এই ওষুধ মুছবেন?'), t('Its reminders stop. This does not change what your doctor told you.', 'এর রিমাইন্ডার বন্ধ হবে। ডাক্তার যা বলেছেন তা এতে বদলায় না।'), t('Remove', 'মুছুন'), danger: true)) return;
          if (!context.mounted) return;
          final ok = await attempt(context, () => ref.api.send('DELETE', path));
          ref.reload(_medPaths);
          if (ok && context.mounted) context.pop();
        }, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            MedPhoto(widget.id, has: m['hasPhoto'] == true, size: 96), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx([m['name'], m['strength']].where((x) => '${x ?? ''}'.isNotEmpty).join(' '), (ty) => ty.titleM, max: 3),
              if ('${m['generic'] ?? ''}'.isNotEmpty) Tx('${m['generic']}', (ty) => ty.bodyM, color: ds.text2),
              if ('${m['form'] ?? ''}'.isNotEmpty) Tx('${m['form']}', (ty) => ty.bodyS, color: ds.text2),
              if ('${m['company'] ?? ''}'.isNotEmpty) Tx('${m['company']}', (ty) => ty.caption, color: ds.text2, max: 2),
            ])),
          ]),
          for (final g in about) if (g['uses'] != null || g['caution'] != null || g['label'] != null) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('What ${lx(g['generic'])} is for', '${lx(g['generic'])} কীসের জন্য'), (ty) => ty.label, color: ds.text2), gap4,
            if (g['uses'] != null) Tx(lx(g['uses']), (ty) => ty.bodyM),
            if (g['caution'] != null) Padding(padding: const EdgeInsets.only(top: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Icon(LucideIcons.triangleAlert, size: 16, color: Ds.warning), gap8, Expanded(child: Tx('${lx(g['caution'])} ${lx(m['ask'])}', (ty) => ty.bodyS))])),
            if (g['label'] is Map) ...[
              for (final k in [if (g['label']['showPregnancy'] == true) ('pregnancy', t('Pregnancy and breastfeeding (from the label)', 'গর্ভাবস্থা ও বুকের দুধ (লেবেল থেকে)')), ('interactions', t('With other medicines (from the label)', 'অন্য ওষুধের সাথে (লেবেল থেকে)'))])
                if ('${g['label'][k.$1] ?? ''}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(k.$2, (ty) => ty.label, color: Ds.warning), gap4, Tx('${g['label'][k.$1]}', (ty) => ty.caption, max: 6), gap4, Tx(lx(m['ask']), (ty) => ty.label),
                ])),
              Padding(padding: const EdgeInsets.only(top: 8), child: Tx(t('Label text: openFDA (US FDA), public domain.', 'লেবেলের লেখা: openFDA (মার্কিন FDA), সবার জন্য উন্মুক্ত।'), (ty) => ty.caption, color: ds.text2)),
            ],
          ])),
          Sec(t('Today', 'আজ')),
          if (edit != null) ...[
            ScheduleEditor(value: edit!, onChanged: (v) => edit = v),
            Btn(t('Save times', 'সময় সেভ করুন'), busy: busy, onTap: () => _patch({'schedule': edit})),
            Btn(t('Cancel', 'বাতিল'), kind: BtnKind.text, onTap: () => setState(() => edit = null)),
          ] else Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (doses.isEmpty) Tx(t('No times set yet.', 'এখনো সময় ঠিক করা হয়নি।'), (ty) => ty.bodyM, color: ds.text2),
            if (on) for (final d in doses) _DoseRow(widget.id, d)
            else Tx(m['ended'] == true ? t('Course finished.', 'কোর্স শেষ।') : t('Stopped. No reminders.', 'বন্ধ আছে। রিমাইন্ডার যাবে না।'), (ty) => ty.bodyM, color: ds.text2),
            if (m['until'] != null && on) Padding(padding: const EdgeInsets.only(top: 10), child: Tx(t('Until ${m['until']}', '${n('${m['until']}'.substring(8))} তারিখ পর্যন্ত'), (ty) => ty.caption, color: ds.text2)),
            gap8,
            Btn(t('Change times', 'সময় বদলান'), kind: BtnKind.text, icon: LucideIcons.clock, onTap: () => setState(() => edit = {...(m['schedule'] as Map)})),
          ])),
          Row(children: [
            Expanded(child: Box(onTap: () => _count(m), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Left', 'বাকি আছে'), (ty) => ty.caption, color: ds.text2), gap4,
              Tx(m['pillsNow'] == null ? t('Count', 'গুনে লিখুন') : n(num0(m['pillsNow']).round()), (ty) => ty.titleS, color: m['low'] == true ? Ds.warning : null),
              if (m['daysLeft'] != null) Tx(t('about ${m['daysLeft']} days', 'প্রায় ${n(m['daysLeft'])} দিন'), (ty) => ty.caption, color: ds.text2),
            ]))), gap12,
            Expanded(child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Taken, 30 days', 'খাওয়া, ৩০ দিন'), (ty) => ty.caption, color: ds.text2), gap4,
              Tx(a?['percent'] == null ? '—' : '${n(a!['percent'])}%', (ty) => ty.titleS),
              if (a?['planned'] != null && num0(a!['planned']) > 0) Tx(t('${a['taken']} of ${a['planned']}', '${n(a['planned'])} বারে ${n(a['taken'])}'), (ty) => ty.caption, color: ds.text2),
            ]))),
          ]),
          if (hist.isNotEmpty) ...[
            Sec(t('Recent', 'সাম্প্রতিক')),
            Box(child: Column(children: [
              for (final h in hist.take(8)) Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
                Icon(h['status'] == 'TAKEN' ? LucideIcons.circleCheck : LucideIcons.circleSlash, size: 18, color: h['status'] == 'TAKEN' ? Ds.success : Ds.warning), gap12,
                Expanded(child: Tx(relDay(parseDay(h['date'])!), (ty) => ty.bodyM)),
                Tx(h['status'] == 'TAKEN' ? t('Taken', 'খেয়েছি') : (() { final r = _reasons.where((x) => x.$1 == h['reason']).firstOrNull; return r == null ? t('Skipped', 'বাদ') : t(r.$2, r.$3); })(), (ty) => ty.bodyS, color: ds.text2),
              ])),
            ])),
          ],
          if (!m['ended']) Btn(on ? t('Stop this medicine in the app', 'অ্যাপে এই ওষুধ বন্ধ রাখুন') : t('Start again', 'আবার চালু করুন'), kind: BtnKind.secondary, busy: busy, onTap: () => _patch({'active': !on})),
          if (m['source'] != null) Tx(lx(m['source']), (ty) => ty.caption, color: ds.text2),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.info, size: 16, color: ds.text2), gap8, Expanded(child: Tx(lx(m['note']), (ty) => ty.caption, color: ds.text2))]),
        ]);
      });
}

/// Report tab: how regularly medicines were taken. Hidden when the person has none.
class MedReportCard extends ConsumerWidget {
  const MedReportCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/health/medicines/adherence?days=30', (o) {
        final ds = context.ds;
        final a = o as Map;
        if (a['has'] != true || num0(a['planned']) == 0) return const SizedBox.shrink();
        final days = (a['byDay'] as List).cast<Map>();
        final top = days.fold<num>(1, (m, d) => num0(d['taken']) + num0(d['skipped']) > m ? num0(d['taken']) + num0(d['skipped']) : m);
        return Box(onTap: () => context.push('/health/medicines'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            IconBadge(LucideIcons.pill, bg: ds.primarySoft), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Medicines', 'ওষুধ'), (ty) => ty.titleS),
              Tx(t('${a['taken']} of ${a['planned']} times in 30 days', '৩০ দিনে ${n(a['planned'])} বারের মধ্যে ${n(a['taken'])} বার'), (ty) => ty.caption, color: ds.text2),
            ])),
            Tx('${n(a['percent'])}%', (ty) => ty.titleL, color: num0(a['percent']) >= 80 ? Ds.success : Ds.warning),
          ]),
          gap12,
          SizedBox(height: 44, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            for (final d in days) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 2), child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
              if (num0(d['skipped']) > 0) Container(height: 40 * num0(d['skipped']) / top, decoration: BoxDecoration(color: Ds.warning, borderRadius: BorderRadius.circular(3))),
              Container(height: (40 * num0(d['taken']) / top).clamp(2, 40).toDouble(), decoration: BoxDecoration(color: num0(d['taken']) > 0 ? ds.primary : ds.track, borderRadius: BorderRadius.circular(3))),
            ]))),
          ])),
        ]));
      }, bare: true);
}
