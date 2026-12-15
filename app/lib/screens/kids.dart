import 'dart:convert';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import '../ui/more.dart';
import 'parent.dart';

// Child growth, vaccines and development (Phase 3 M32): WHO percentile charts in plain words, the Bangladesh EPI
// schedule from the birth date, and a calm milestone checklist. Private to the parents; no ads on these screens.

void reloadKids(WidgetRef ref, [String? id]) => ref.reload(['/kids', if (id != null) ...['/kids/$id', '/kids/$id/vaccines', '/kids/$id/milestones', for (final i in _inds) '/kids/$id/growth?indicator=$i'], '/family', '/home']);
const _inds = ['wfa', 'hfa', 'hcfa', 'bfa'];

String ageText(num days) {
  final m = (days / 30.4375).floor();
  if (m < 1) return t('${days.toInt()} days', '${n(days.toInt())} দিন');
  if (m < 24) return t('$m months', '${n(m)} মাস');
  final y = m ~/ 12, r = m % 12;
  return r == 0 ? t('$y years', '${n(y)} বছর') : t('$y years $r months', '${n(y)} বছর ${n(r)} মাস');
}

String indName(String i) => switch (i) { 'wfa' => t('Weight', 'ওজন'), 'hfa' => t('Height', 'উচ্চতা'), 'hcfa' => t('Head size', 'মাথার মাপ'), 'bfa' => t('BMI', 'বিএমআই'), 'wfh' => t('Weight for height', 'উচ্চতা অনুযায়ী ওজন'), _ => i };
String _unit(String i) => switch (i) { 'wfa' => t('kg', 'কেজি'), 'bfa' => '', _ => t('cm', 'সেমি') };

/// "Weight for age is at the 25th percentile, which means heavier than 25 of 100 children" in plain words, no labels.
String plainPct(String name, Map p) {
  final pct = num0(p['pct']).round().clamp(1, 99);
  final what = switch (p['indicator']) { 'wfa' => t('weight', 'ওজন'), 'hfa' => t('height', 'উচ্চতা'), 'hcfa' => t('head size', 'মাথার মাপ'), 'bfa' => t('body mass (BMI)', 'বিএমআই'), _ => t('weight for height', 'উচ্চতা অনুযায়ী ওজন') };
  return t('$name\'s $what is about the ${pct}th percentile for age: more than $pct of 100 children the same age.', '$name-এর $what বয়স অনুযায়ী প্রায় পারসেন্টাইল ${n(pct)}: একই বয়সের ১০০ জনের মধ্যে ${n(pct)} জনের চেয়ে বেশি।');
}

Future<String?> _pickDate(BuildContext context, {DateTime? initial, DateTime? first}) async {
  final now = DateTime.now();
  final d = await showDatePicker(context: context, initialDate: initial ?? now, firstDate: first ?? DateTime(now.year - 18), lastDate: now);
  return d == null ? null : ymd(d);
}

/// Add a child, or fill in what an older profile is missing (birth date, sex, weeks at birth).
Future<void> childSheet(BuildContext context, WidgetRef ref, {Map? child}) async {
  final name = TextEditingController(text: child?['name'] ?? '');
  final weeks = TextEditingController(text: child?['gestationWeeks'] == null ? '' : '${child!['gestationWeeks']}');
  String? birth = child?['birthDate'];
  String? sex = child?['sex'];
  var early = child?['gestationWeeks'] != null;
  final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(child == null ? t('Add a child', 'সন্তান যোগ করুন') : t('About ${child['name']}', '${child['name']} সম্পর্কে'), (ty) => ty.titleM), gap12,
        Field(t('Name', 'নাম'), name), gap12,
        Box(onTap: () async { final d = await _pickDate(c, initial: parseDay(birth)); if (d != null) set(() => birth = d); }, child: Row(children: [
          const Icon(LucideIcons.cake), gap12, Expanded(child: Tx(birth == null ? t('Birth date', 'জন্মতারিখ') : longDate(parseDay(birth)!), (ty) => ty.bodyL)), const Icon(LucideIcons.chevronRight),
        ])), gap12,
        Chips([t('Boy', 'ছেলে'), t('Girl', 'মেয়ে')], isOn: (i) => sex == (i == 0 ? 'MALE' : 'FEMALE'), onTap: (i) => set(() => sex = i == 0 ? 'MALE' : 'FEMALE')), gap12,
        Row(children: [Expanded(child: Tx(t('Born early (before 37 weeks)?', 'আগে জন্ম (৩৭ সপ্তাহের আগে)?'), (ty) => ty.bodyM)), Sw(early, onChanged: (v) => set(() => early = v))]),
        if (early) ...[gap8, Field(t('Weeks of pregnancy at birth', 'জন্মের সময় গর্ভের সপ্তাহ'), weeks, kb: TextInputType.number), gap4,
          Tx(t('Until 24 months we use the corrected age on the charts.', '২৪ মাস পর্যন্ত চার্টে সংশোধিত বয়স ধরা হবে।'), (ty) => ty.caption, color: c.ds.text2)],
        gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
      ]))));
  if (ok != true || !context.mounted) return;
  if (name.text.trim().isEmpty || birth == null) return toast(context, t('Name and birth date are needed', 'নাম ও জন্মতারিখ দিন'));
  final body = {'name': name.text.trim(), 'birthDate': birth, 'sex': sex, 'gestationWeeks': early ? int.tryParse(weeks.text) : null};
  if (await attempt(context, () => child == null ? ref.api.post('/kids', body) : ref.api.patch('/kids/${child['id']}', body))) reloadKids(ref, child?['id']);
}

class _StdNote extends StatelessWidget {
  const _StdNote(this.s);
  final Map? s;
  @override
  Widget build(BuildContext context) => s?['status'] == 'PUBLISHED' ? const SizedBox.shrink() : const ReviewNote();
}

// ---- List of children -------------------------------------------------------------------------------------------------

class KidsScreen extends ConsumerWidget {
  const KidsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/kids', (o) {
        final ds = context.ds;
        final list = (o as Map)['children'] as List;
        final pc = ref.on('kids.parentControls') ? ref.watch(getProvider('/parent')).value as Map? : null;
        Map? cardFor(Map c) => (pc?['cards'] as List?)?.cast<Map>().where((x) => x['kind'] == 'child' && x['id'] == c['id']).firstOrNull;
        return Screen(back: true, title: t('Children', 'সন্তানেরা'), actionIcon: LucideIcons.plus, onAction: () => childSheet(context, ref), children: [
          if (list.isEmpty) Empty(t('Add your child', 'সন্তানকে যোগ করুন'), t('Growth charts, the vaccine schedule and milestones, private to you.', 'বৃদ্ধির চার্ট, টিকার সময়সূচি ও বিকাশের ধাপ — শুধু আপনার জন্য।'), icon: LucideIcons.baby),
          for (final (i, c) in list.indexed) Box(onTap: () => context.push('/kids/${c['id']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Avatar('${c['name']}', size: 44), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx('${c['name']}', (ty) => ty.titleS),
                Tx(c['needsSetup'] == true ? t('Add birth date and sex to start', 'শুরু করতে জন্মতারিখ ও লিঙ্গ দিন') : ageText(num0(c['ageDays'])), (ty) => ty.caption, color: ds.text2),
              ])),
              if (num0(c['alerts']) > 0) Tag(t('Show the doctor', 'ডাক্তারকে দেখান'), i: 2),
              Icon(LucideIcons.chevronRight, color: ds.icon),
            ]),
            if (c['nextVaccine'] != null) ...[gap8, Row(children: [
              Icon(LucideIcons.syringe, size: 16, color: tone(context, i).$2), gap8,
              Expanded(child: Tx('${lx(c['nextVaccine']['name'])} · ${shortDate(parseDay(c['nextVaccine']['due'])!)}', (ty) => ty.caption, max: 1)),
            ])],
            if (cardFor(c) != null) ParentCardPart(cardFor(c)!),
          ])),
          if (pc != null) ParentExtras(pc),
          Tx(t('Only you (and family adults you allow) can see these records. No ads here.', 'শুধু আপনি (আর আপনি অনুমতি দিলে পরিবারের বড়রা) এই তথ্য দেখতে পান। এখানে কোনো বিজ্ঞাপন নেই।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

// ---- One child ------------------------------------------------------------------------------------------------------------

class ChildScreen extends ConsumerWidget {
  const ChildScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/kids/$id', (o) {
        final ds = context.ds;
        final c = o as Map;
        final last = c['last'] as Map?;
        final nv = c['nextVaccine'] as Map?;
        final ms = c['milestones'] as Map;
        return Screen(back: true, title: '${c['name']}', sub: c['needsSetup'] == true ? null : ageText(num0(c['ageDays'])), actionIcon: c['parent'] == true ? LucideIcons.pencil : null, onAction: () => childSheet(context, ref, child: c), children: [
          if (c['needsSetup'] == true) Box(color: ds.warningSoft, shadow: false, onTap: () => childSheet(context, ref, child: c), child: Row(children: [
            const Icon(LucideIcons.info), gap12, Expanded(child: Tx(t('Add the birth date and sex so we can draw the charts and the vaccine dates.', 'চার্ট ও টিকার তারিখের জন্য জন্মতারিখ ও লিঙ্গ দিন।'), (ty) => ty.bodyM)),
          ])),
          if (num0(c['alerts']) > 0) Box(color: ds.warningSoft, shadow: false, onTap: () => context.push('/kids/$id/growth'), child: Row(children: [
            const Icon(LucideIcons.stethoscope), gap12, Expanded(child: Tx(t('Show the chart to your doctor at the next check-up.', 'পরের চেকআপে ডাক্তারকে চার্টটা দেখান।'), (ty) => ty.bodyM)),
          ])),
          if (ref.on('kids.parentControls') && num0(c['ageDays']) >= 3 * 365) Box(color: ds.primarySoft, shadow: false, onTap: () => context.push('/kids/s/child:$id'), child: Row(children: [
            IconBadge(LucideIcons.listChecks, bg: ds.surface), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Daily plan and stars', 'দৈনিক পরিকল্পনা ও তারা'), (ty) => ty.titleS),
              Tx(t('Today, rewards, homework and the weekly report', 'আজকের কাজ, পুরস্কার, হোমওয়ার্ক ও সাপ্তাহিক রিপোর্ট'), (ty) => ty.caption, color: ds.text2),
            ])),
            Icon(LucideIcons.chevronRight, color: ds.icon),
          ])),
          Box(onTap: () => context.push('/kids/$id/growth'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [IconBadge(LucideIcons.chartLine, bg: tone(context, 0).$1, fg: tone(context, 0).$2), gap12, Expanded(child: Tx(t('Growth', 'বৃদ্ধি'), (ty) => ty.titleS)), Icon(LucideIcons.chevronRight, color: ds.icon)]),
            gap8,
            if (last == null) Tx(t('No measurements yet. Add weight and height.', 'এখনো মাপ নেই। ওজন ও উচ্চতা যোগ করুন।'), (ty) => ty.bodyM, color: ds.text2)
            else ...[
              Tx('${t('Last measured', 'শেষ মাপ')} ${shortDate(parseDay(last['date'])!)}: ${[if (last['weightKg'] != null) '${n(last['weightKg'])} ${t('kg', 'কেজি')}', if (last['heightCm'] != null) '${n(last['heightCm'])} ${t('cm', 'সেমি')}'].join(' · ')}', (ty) => ty.bodyM),
              for (final p in (last['points'] as List).where((p) => p['indicator'] == 'wfa' || p['indicator'] == 'hfa')) Padding(padding: const EdgeInsets.only(top: 4), child: Tx(plainPct('${c['name']}', p), (ty) => ty.caption, color: ds.text2)),
            ],
            gap8, Tx(t('Next measurement: ${shortDate(parseDay(c['nextCheck'])!)}', 'পরের মাপ: ${shortDate(parseDay(c['nextCheck'])!)}'), (ty) => ty.caption, color: ds.brand),
          ])),
          Box(onTap: () => context.push('/kids/$id/vaccines'), child: Row(children: [
            IconBadge(LucideIcons.syringe, bg: tone(context, 1).$1, fg: tone(context, 1).$2), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Vaccines', 'টিকা'), (ty) => ty.titleS),
              Tx(nv == null ? t('All EPI vaccines so far are done', 'এ পর্যন্ত সব ইপিআই টিকা দেওয়া হয়েছে') : '${lx(nv['name'])} · ${shortDate(parseDay(nv['due'])!)}', (ty) => ty.caption, color: ds.text2),
              if (num0(c['overdue']) > 0) Tx(t('${c['overdue']} waiting: ask at your nearest EPI centre', '${n(c['overdue'])}টি বাকি: কাছের EPI কেন্দ্রে জিজ্ঞেস করুন'), (ty) => ty.caption, color: tone(context, 2).$2),
            ])),
            Icon(LucideIcons.chevronRight, color: ds.icon),
          ])),
          Box(onTap: () => context.push('/kids/$id/milestones'), child: Row(children: [
            IconBadge(LucideIcons.sprout, bg: tone(context, 2).$1, fg: tone(context, 2).$2), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Milestones', 'বিকাশের ধাপ'), (ty) => ty.titleS),
              Tx(t('${ms['band']} months: ${ms['done']} of ${ms['of']}', '${n(ms['band'])} মাস: ${n(ms['of'])}টির মধ্যে ${n(ms['done'])}টি'), (ty) => ty.caption, color: ds.text2),
            ])),
            Icon(LucideIcons.chevronRight, color: ds.icon),
          ])),
          Row(children: [
            Expanded(child: Btn(t('Download record', 'রেকর্ড নামান'), kind: BtnKind.secondary, icon: LucideIcons.download, onTap: () async {
              final x = await ref.api.get('/kids/$id/export') as Map;
              await SharePlus.instance.share(ShareParams(files: [XFile.fromData(utf8.encode('${x['csv']}'), mimeType: 'text/csv', name: 'child-record.csv')], fileNameOverrides: ['child-record.csv']));
            })),
          ]),
          if (c['parent'] == true) Btn(t('Delete this child\'s record', 'এই সন্তানের রেকর্ড মুছুন'), kind: BtnKind.text, onTap: () async {
            if (!await confirm(context, t('Delete everything?', 'সব মুছবেন?'), t('Measurements, vaccines, milestones and the profile are deleted for good.', 'মাপ, টিকা, বিকাশের ধাপ ও প্রোফাইল চিরতরে মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
            if (context.mounted && await attempt(context, () => ref.api.delete('/kids/$id/record?profile=1'))) { reloadKids(ref); if (context.mounted) context.pop(); }
          }),
        ]);
      });
}

// ---- Growth chart ---------------------------------------------------------------------------------------------------------

class GrowthScreen extends ConsumerStatefulWidget {
  const GrowthScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<GrowthScreen> createState() => _GrowthState();
}

class _GrowthState extends ConsumerState<GrowthScreen> {
  String ind = 'wfa';
  final chartKey = GlobalKey();

  Future<void> _share(String name) async {
    final b = chartKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (b == null) return;
    final img = await b.toImage(pixelRatio: 2.5);
    final bytes = (await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
    await SharePlus.instance.share(ShareParams(files: [XFile.fromData(bytes, mimeType: 'image/png', name: 'growth-chart.png')], fileNameOverrides: ['growth-chart.png'], text: t('$name growth chart', '$name-এর বৃদ্ধির চার্ট')));
  }

  @override
  Widget build(BuildContext context) => Load('/kids/${widget.id}', (c) => Load('/kids/${widget.id}/growth?indicator=$ind', (o) {
        final ds = context.ds;
        final g = o as Map;
        final name = '${(c as Map)['name']}';
        final rs = (g['readings'] as List).reversed.toList();
        final last = rs.isEmpty ? null : rs.first as Map;
        final al = g['alerts'] as List;
        final avail = _inds.where((i) => i != 'hcfa' || num0(g['ageDays']) <= 1856).toList();
        return Screen(back: true, title: t('$name · growth', '$name · বৃদ্ধি'), actionIcon: LucideIcons.share2, onAction: () => _share(name), children: [
          _StdNote(g['standards'] as Map?),
          Chips([for (final i in avail) indName(i)], isOn: (k) => avail[k] == ind, onTap: (k) => setState(() => ind = avail[k])),
          RepaintBoundary(key: chartKey, child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx('$name · ${indName(ind)}${_unit(ind).isEmpty ? '' : ' (${_unit(ind)})'}', (ty) => ty.label),
            if (g['corrected'] == true) Tx(t('Corrected age (born early)', 'সংশোধিত বয়স (আগে জন্ম)'), (ty) => ty.caption, color: ds.text2),
            gap8,
            SizedBox(height: 260, child: CustomPaint(painter: _ChartPainter(g['curves'] as List, (g['readings'] as List), ind, ds.text2, ds.accent, ds.border, ds.dark), size: Size.infinite)),
            gap8,
            Wrap(spacing: 12, children: [for (final p in ['3', '15', '50', '85', '97']) Tx('P$p', (ty) => ty.caption, color: p == '50' ? ds.brand : ds.text2), Tx(t('● your child', '● আপনার সন্তান'), (ty) => ty.caption, color: ds.accent)]),
            Tx(t('WHO Child Growth Standards', 'WHO শিশু বৃদ্ধির মান'), (ty) => ty.caption.copyWith(fontSize: 10), color: ds.text2),
          ]))),
          if (last != null) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final p in (last['points'] as List)) Padding(padding: const EdgeInsets.only(bottom: 6), child: Tx(plainPct(name, p), (ty) => ty.bodyM)),
          ])),
          for (final a in al) Box(color: ds.warningSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Icon(LucideIcons.stethoscope, size: 20), gap12, Expanded(child: Tx(lx(a['message']), (ty) => ty.bodyM))])),
          Sec(t('Measurements', 'মাপসমূহ')),
          if (rs.isEmpty) Empty(t('No measurements yet', 'এখনো মাপ নেই'), t('Add weight and height every month in the first year.', 'প্রথম বছর প্রতি মাসে ওজন ও উচ্চতা দিন।'), icon: LucideIcons.ruler)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final r in rs) RowTile(shortDate(parseDay(r['date'])!), sub: '${ageText(num0(r['ageDays']))}${r['where'] == 'CLINIC' ? ' · ${t('clinic', 'ক্লিনিক')}' : ''}', icon: LucideIcons.ruler,
                trailText: [if (r['weightKg'] != null) '${n(r['weightKg'])} ${t('kg', 'কেজি')}', if (r['heightCm'] != null) '${n(r['heightCm'])} ${t('cm', 'সেমি')}', if (r['headCm'] != null) '${t('head', 'মাথা')} ${n(r['headCm'])}'].join(' · '),
                onTap: () async {
                  if (await confirm(context, t('Delete this measurement?', 'এই মাপ মুছবেন?'), shortDate(parseDay(r['date'])!), t('Delete', 'মুছুন'), danger: true) && context.mounted) {
                    if (await attempt(context, () => ref.api.delete('/kids/${widget.id}/growth/${r['id']}'))) reloadKids(ref, widget.id);
                  }
                }),
          ])),
          Tx(t('Next measurement: ${shortDate(parseDay(g['nextCheck'])!)}', 'পরের মাপ: ${shortDate(parseDay(g['nextCheck'])!)}'), (ty) => ty.caption, color: ds.text2),
        ], bottom: [Btn(t('Add measurement', 'মাপ যোগ করুন'), icon: LucideIcons.plus, onTap: () => _add(context, num0(g['ageDays'])))]);
      }));

  Future<void> _add(BuildContext context, num ageDays) async {
    final w = TextEditingController(), h = TextEditingController(), hc = TextEditingController();
    var lying = ageDays < 731, clinic = false;
    String date = ymd(DateTime.now());
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Tx(t('New measurement', 'নতুন মাপ'), (ty) => ty.titleM), gap12,
          Box(onTap: () async { final d = await _pickDate(c, initial: parseDay(date)); if (d != null) set(() => date = d); }, pad: const EdgeInsets.all(12), child: Row(children: [const Icon(LucideIcons.calendar, size: 18), gap8, Tx(longDate(parseDay(date)!), (ty) => ty.bodyM)])), gap12,
          Field(t('Weight (kg)', 'ওজন (কেজি)'), w, kb: const TextInputType.numberWithOptions(decimal: true), autofocus: true), gap8,
          Field(t('Length or height (cm)', 'দৈর্ঘ্য বা উচ্চতা (সেমি)'), h, kb: const TextInputType.numberWithOptions(decimal: true)), gap8,
          if (ageDays <= 1856) ...[Field(t('Head size (cm)', 'মাথার মাপ (সেমি)'), hc, kb: const TextInputType.numberWithOptions(decimal: true)), gap8],
          Chips([t('Lying down', 'শুইয়ে'), t('Standing', 'দাঁড়িয়ে')], isOn: (i) => (i == 0) == lying, onTap: (i) => set(() => lying = i == 0)), gap8,
          Chips([t('At home', 'বাসায়'), t('At a clinic', 'ক্লিনিকে')], isOn: (i) => (i == 1) == clinic, onTap: (i) => set(() => clinic = i == 1)), gap12,
          Box(color: c.ds.infoSoft, shadow: false, pad: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('How to measure', 'কীভাবে মাপবেন'), (ty) => ty.label), gap4,
            Tx(lying
                ? t('Under 2: lay the baby flat on a firm surface, head against a wall or board, legs straight, and measure from the top of the head to the heels.', '২ বছরের নিচে: শক্ত জায়গায় সোজা শুইয়ে দিন, মাথা দেয়াল বা বোর্ডে ঠেকিয়ে, পা সোজা করে মাথার তালু থেকে গোড়ালি পর্যন্ত মাপুন।')
                : t('From 2: stand barefoot with heels, back and head against a wall, look straight ahead, and mark the top of the head with a flat book.', '২ বছর থেকে: খালি পায়ে দেয়ালে গোড়ালি, পিঠ ও মাথা ঠেকিয়ে সোজা তাকিয়ে দাঁড়াক; মাথার ওপর একটা বই রেখে দাগ দিন।'), (ty) => ty.caption),
            gap4, Tx(t('Head: tape around the widest part, just above the eyebrows and ears.', 'মাথা: ভুরু ও কানের ঠিক ওপরে সবচেয়ে চওড়া জায়গায় ফিতা ঘুরিয়ে মাপুন।'), (ty) => ty.caption),
          ])),
          gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (ok != true || !context.mounted) return;
    num? p(TextEditingController x) => num.tryParse(x.text.replaceAll(',', '.'));
    if (await attempt(context, () => ref.api.post('/kids/${widget.id}/growth', {'date': date, 'weightKg': p(w), 'heightCm': p(h), 'headCm': p(hc), 'lying': lying, 'where': clinic ? 'CLINIC' : 'HOME'}))) {
      reloadKids(ref, widget.id);
      if (context.mounted) toast(context, t('Saved', 'সেভ হয়েছে'));
    }
  }
}

class _ChartPainter extends CustomPainter {
  _ChartPainter(this.curves, this.readings, this.ind, this.text, this.accent, this.grid, this.dark);
  final List curves, readings;
  final String ind;
  final Color text, accent, grid;
  final bool dark;

  double? _val(Map r) {
    final p = (r['points'] as List).where((p) => p['indicator'] == ind).firstOrNull;
    return p == null ? null : num0(p['value']).toDouble();
  }

  @override
  void paint(Canvas canvas, Size size) {
    if (curves.isEmpty) return;
    const left = 34.0, bottom = 20.0;
    final w = size.width - left - 6, h = size.height - bottom - 6;
    final x0 = num0(curves.first['day']).toDouble(), x1 = num0(curves.last['day']).toDouble();
    final pts = [for (final r in readings) if (_val(r) != null && num0(r['chartAge']) >= x0 && num0(r['chartAge']) <= x1) Offset(num0(r['chartAge']).toDouble(), _val(r)!)];
    var y0 = double.infinity, y1 = -double.infinity;
    for (final c in curves) { for (final v in c['values'] as List) { y0 = math.min(y0, num0(v).toDouble()); y1 = math.max(y1, num0(v).toDouble()); } }
    for (final p in pts) { y0 = math.min(y0, p.dy); y1 = math.max(y1, p.dy); }
    final pad = (y1 - y0) * .05; y0 -= pad; y1 += pad;
    Offset at(double x, double y) => Offset(left + (x - x0) / (x1 - x0) * w, 6 + h - (y - y0) / (y1 - y0) * h);
    final gp = Paint()..color = grid..strokeWidth = 1;
    final tp = TextPainter(textDirection: TextDirection.ltr);
    void label(String s, Offset o, {bool right = false}) {
      tp.text = TextSpan(text: s, style: TextStyle(color: text, fontSize: 9));
      tp.layout();
      tp.paint(canvas, right ? o - Offset(tp.width + 4, tp.height / 2) : o);
    }
    for (var i = 0; i <= 4; i++) {
      final y = y0 + (y1 - y0) * i / 4;
      canvas.drawLine(at(x0, y), at(x1, y), gp);
      label(y.toStringAsFixed(y1 - y0 > 20 ? 0 : 1), Offset(left, at(x0, y).dy), right: true);
    }
    final months = (x1 - x0) / 30.4375;
    final stepM = months > 60 ? 24 : months > 24 ? 12 : 3;
    for (var m = (x0 / 30.4375 / stepM).ceil() * stepM; m * 30.4375 <= x1; m += stepM) {
      final x = m * 30.4375;
      canvas.drawLine(at(x, y0), at(x, y1), gp..color = grid.withValues(alpha: .5));
      label(m >= 24 ? t('${m ~/ 12}y', '${n(m ~/ 12)}ব') : t('${m}m', '${n(m)}মা'), at(x, y0) + const Offset(-6, 4));
    }
    const colors = [0.35, 0.55, 1.0, 0.55, 0.35];
    for (var k = 0; k < 5; k++) {
      final path = Path();
      for (final (i, c) in curves.indexed) {
        final o = at(num0(c['day']).toDouble(), num0((c['values'] as List)[k]).toDouble());
        i == 0 ? path.moveTo(o.dx, o.dy) : path.lineTo(o.dx, o.dy);
      }
      canvas.drawPath(path, Paint()..style = PaintingStyle.stroke..strokeWidth = k == 2 ? 2 : 1.2..color = (k == 2 ? accent : text).withValues(alpha: colors[k] * (dark ? .9 : .7)));
    }
    if (pts.isNotEmpty) {
      final line = Path();
      for (final (i, p) in pts.indexed) { final o = at(p.dx, p.dy); i == 0 ? line.moveTo(o.dx, o.dy) : line.lineTo(o.dx, o.dy); }
      canvas.drawPath(line, Paint()..style = PaintingStyle.stroke..strokeWidth = 2.2..color = accent);
      for (final p in pts) { canvas.drawCircle(at(p.dx, p.dy), 4.2, Paint()..color = accent); canvas.drawCircle(at(p.dx, p.dy), 2, Paint()..color = Colors.white); }
    }
  }

  @override
  bool shouldRepaint(covariant _ChartPainter o) => o.curves != curves || o.readings != readings || o.ind != ind;
}

// ---- Vaccines -------------------------------------------------------------------------------------------------------------

class VaccinesScreen extends ConsumerWidget {
  const VaccinesScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/kids/$id', (c) => Load('/kids/$id/vaccines', (o) {
        final ds = context.ds;
        final v = o as Map;
        final items = v['items'] as List;
        final epi = items.where((i) => i['optional'] != true && i['status'] != 'CAMPAIGN').toList();
        final opt = items.where((i) => i['optional'] == true).toList();
        final camp = items.where((i) => i['status'] == 'CAMPAIGN').toList();
        Widget row(Map i, int k) {
          final st = '${i['status']}';
          final (label, tag) = switch (st) {
            'GIVEN' => (t('Given ${shortDate(parseDay(i['givenOn'])!)}', 'দেওয়া হয়েছে ${shortDate(parseDay(i['givenOn'])!)}'), 1),
            'DUE' => (t('Due now', 'এখন দেওয়ার সময়'), 0),
            'OVERDUE' => (t('Waiting', 'বাকি আছে'), 2),
            'CAMPAIGN' => (t('Campaign day', 'ক্যাম্পেইনের দিন'), 3),
            _ => (i['due'] == null ? '' : shortDate(parseDay(i['due'])!), 3),
          };
          return RowTile(lx(i['name']), icon: st == 'GIVEN' ? LucideIcons.circleCheck : LucideIcons.syringe, toneIndex: tag,
              sub: [if (i['due'] != null && st != 'GIVEN') shortDate(parseDay(i['due'])!), lx(i['notes']), if (st == 'GIVEN' && (i['place'] ?? '') != '') '${i['place']}', if (i['reviewed'] != true) t('pending review', 'যাচাই বাকি')].where((s) => s.isNotEmpty).join(' · '),
              trail: Tag(label, i: tag), onTap: st == 'CAMPAIGN' ? null : () => _mark(context, ref, i));
        }
        return Screen(back: true, title: t('${(c as Map)['name']} · vaccines', '${c['name']} · টিকা'), sub: t('${v['given']} of ${v['of']} EPI vaccines given', '${n(v['of'])}টির মধ্যে ${n(v['given'])}টি ইপিআই টিকা দেওয়া হয়েছে'), children: [
          if (v['needsBirth'] == true) Box(color: ds.warningSoft, shadow: false, onTap: () => childSheet(context, ref, child: c), child: Tx(t('Add the birth date to see the dates.', 'তারিখ দেখতে জন্মতারিখ দিন।'), (ty) => ty.bodyM)),
          if (epi.any((i) => i['reviewed'] != true)) const ReviewNote(),
          if (epi.any((i) => i['status'] == 'OVERDUE')) Box(color: ds.warningSoft, shadow: false, child: Row(children: [const Icon(LucideIcons.mapPin), gap12, Expanded(child: Tx(t('Some vaccines are still waiting. It is usually fine to give them late: ask at your nearest EPI centre.', 'কিছু টিকা এখনো বাকি। দেরিতে দেওয়াও সাধারণত চলে: কাছের EPI কেন্দ্রে জিজ্ঞেস করুন।'), (ty) => ty.bodyM))])),
          if (camp.isNotEmpty) ...[Sec(t('Campaign days', 'ক্যাম্পেইনের দিন')), Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final (k, i) in camp.indexed) row(i, k)]))],
          Sec(t('Bangladesh EPI schedule', 'বাংলাদেশ ইপিআই সময়সূচি')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final (k, i) in epi.indexed) row(i, k)])),
          if (opt.isNotEmpty) ...[Sec(t('On a doctor\'s advice', 'ডাক্তারের পরামর্শে')), Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final (k, i) in opt.indexed) row(i, k)]))],
          Tx(t('Reminders come 7 days and 1 day before each date.', 'প্রতিটি তারিখের ৭ দিন ও ১ দিন আগে মনে করিয়ে দেওয়া হবে।'), (ty) => ty.caption, color: ds.text2),
        ]);
      }));

  Future<void> _mark(BuildContext context, WidgetRef ref, Map i) async {
    if (i['status'] == 'GIVEN') {
      if (await confirm(context, lx(i['name']), t('Mark as not given?', 'দেওয়া হয়নি হিসেবে চিহ্ন দেবেন?'), t('Undo', 'ফিরিয়ে নিন')) && context.mounted) {
        if (await attempt(context, () => ref.api.delete('/kids/$id/vaccines/${i['id']}'))) reloadKids(ref, id);
      }
      return;
    }
    final place = TextEditingController();
    String date = ymd(DateTime.now());
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Tx(lx(i['name']), (ty) => ty.titleM), gap12,
          Box(onTap: () async { final d = await _pickDate(c, initial: parseDay(date)); if (d != null) set(() => date = d); }, pad: const EdgeInsets.all(12), child: Row(children: [const Icon(LucideIcons.calendar, size: 18), gap8, Tx(t('Given on ${longDate(parseDay(date)!)}', 'দেওয়া হয়েছে ${longDate(parseDay(date)!)}'), (ty) => ty.bodyM)])), gap12,
          Field(t('Where (optional)', 'কোথায় (ঐচ্ছিক)'), place, hint: t('e.g. Mirpur EPI centre', 'যেমন: মিরপুর EPI কেন্দ্র')), gap16,
          Btn(t('Mark as given', 'দেওয়া হয়েছে'), onTap: () => Navigator.pop(c, true)),
        ])));
    if (ok == true && context.mounted && await attempt(context, () => ref.api.post('/kids/$id/vaccines/${i['id']}', {'givenOn': date, 'place': place.text.trim()}))) reloadKids(ref, id);
  }
}

// ---- Milestones -----------------------------------------------------------------------------------------------------------

class ChildMilestonesScreen extends ConsumerStatefulWidget {
  const ChildMilestonesScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<ChildMilestonesScreen> createState() => _ChildMilestonesState();
}

class _ChildMilestonesState extends ConsumerState<ChildMilestonesScreen> {
  int? open;
  @override
  Widget build(BuildContext context) => Load('/kids/${widget.id}', (c) => Load('/kids/${widget.id}/milestones', (o) {
        final ds = context.ds;
        final m = o as Map;
        final bands = m['bands'] as List;
        final cur = open ?? num0(m['current']).toInt();
        String dom(String d) => switch (d) { 'SOCIAL' => t('Feelings and people', 'অনুভূতি ও মানুষ'), 'LANGUAGE' => t('Talking and understanding', 'কথা ও বোঝা'), 'THINKING' => t('Thinking and learning', 'চিন্তা ও শেখা'), _ => t('Moving', 'নড়াচড়া') };
        return Screen(back: true, title: t('${(c as Map)['name']} · milestones', '${c['name']} · বিকাশের ধাপ'), sub: t('Tick what your child does. Nothing is scored or compared.', 'সন্তান যা পারে টিক দিন। কোনো নম্বর বা তুলনা নেই।'), children: [
          if (m['reviewed'] != true) const ReviewNote(),
          if ((m['concern'] as List).isNotEmpty) Box(color: ds.infoSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(LucideIcons.messageCircleHeart, color: Ds.info), gap12,
            Expanded(child: Tx(t('A few things from an earlier age are not ticked yet. Every child grows at their own pace; it can help to talk about it with your doctor at the next visit.', 'আগের বয়সের কয়েকটি জিনিস এখনো টিক দেওয়া হয়নি। প্রতিটি শিশু নিজের গতিতে বড় হয়; পরের বার ডাক্তারের সাথে কথা বললে উপকার হতে পারে।'), (ty) => ty.bodyM)),
          ])),
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final b in bands) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(num0(b['band']) >= 24 && num0(b['band']) % 12 == 0 ? t('${num0(b['band']) ~/ 12} years', '${n(num0(b['band']) ~/ 12)} বছর') : t('${b['band']} months', '${n(b['band'])} মাস'), selected: num0(b['band']) == cur, onTap: () => setState(() => open = num0(b['band']).toInt()))),
          ])),
          for (final b in bands.where((b) => num0(b['band']) == cur)) ...[
            for (final d in ['SOCIAL', 'LANGUAGE', 'THINKING', 'MOVEMENT']) if ((b['items'] as List).any((i) => i['domain'] == d)) ...[
              Sec(dom(d)),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
                for (final i in (b['items'] as List).where((i) => i['domain'] == d)) InkWell(
                  onTap: () async { await ref.api.post('/kids/${widget.id}/milestones/${i['id']}', {'done': i['done'] != true}); ref.reload(['/kids/${widget.id}/milestones', '/kids/${widget.id}']); },
                  child: Padding(padding: const EdgeInsets.symmetric(vertical: 9), child: Row(children: [CheckDot(i['done'] == true, size: 24), gap12, Expanded(child: Tx(lx(i['text']), (ty) => ty.bodyM))])),
                ),
              ])),
            ],
          ],
          if ((m['ideas'] as List).isNotEmpty) ...[
            Sec(t('Play ideas for now', 'এখনকার খেলার আইডিয়া')),
            for (final i in m['ideas'] as List) Box(child: Row(children: [
              const Icon(LucideIcons.lightbulb), gap12, Expanded(child: Tx(lx(i['text']), (ty) => ty.bodyM)),
              Btn(t('Add as task', 'কাজে যোগ'), kind: BtnKind.text, wide: false, onTap: () async { if (await attempt(context, () => ref.api.post('/kids/${widget.id}/ideas/${i['id']}/task'))) { ref.reload(['/home']); if (context.mounted) toast(context, t('Added to your week', 'আপনার সপ্তাহে যোগ হয়েছে')); } }),
            ])),
          ],
        ]);
      }));
}
