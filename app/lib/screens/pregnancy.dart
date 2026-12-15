// M50 (Master Part G): pregnancy, birth and the first year. Everything here is private to her: nothing on these
// screens goes to circles, leaderboards or share cards, and family members see only what she switches on.
import 'dart:async';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../ui/kit.dart';
import '../ui/pdf.dart';

const _p = '/pregnancy';
Future<void> _call(String number) => launchUrl(Uri.parse('tel:$number'));
String _day(dynamic iso) { final d = parseDay(iso); return d == null ? '' : shortDate(d); }
String _iso(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
String _dur(int sec) => sec >= 60 ? t('${sec ~/ 60} min ${sec % 60} s', '${n(sec ~/ 60)} মি ${n(sec % 60)} সে') : t('$sec s', '${n(sec)} সে');
double? _num(TextEditingController c) => double.tryParse(c.text.trim().replaceAll(',', '.'));

/// Runs a write, then refreshes the pregnancy state and the day list. Returns the answer, or null when it failed.
Future<dynamic> _send(BuildContext context, WidgetRef ref, Future<dynamic> Function() run, {bool features = false}) async {
  dynamic out;
  final ok = await attempt(context, () async { out = await run(); });
  ref.reload([_p, '/home', '/tasks/today', '/loop/today']);
  if (features) await ref.read(featuresProvider.notifier).load();
  return ok ? out : null;
}

/// The red card: what is wrong, what to do now, and one tap to call.
class RedFlagCard extends StatelessWidget {
  const RedFlagCard(this.flag, {super.key});
  final Map flag;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds, f = flag['facility'] as Map?;
    return Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.dangerSoft, borderRadius: BorderRadius.circular(20), border: Border.all(color: Ds.danger, width: 1.5)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Row(children: [const Icon(LucideIcons.siren, size: 22, color: Ds.danger), gap8, Expanded(child: Tx(lx(flag['title']), (ty) => ty.titleS, color: Ds.danger, max: 3))]),
          gap8, Tx(lx(flag['body']), (ty) => ty.bodyM, max: 8),
          gap12, Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('${flag['call'] ?? '999'}')),
          if (f != null && '${f['phone'] ?? ''}'.isNotEmpty) ...[gap8, Btn(t('Call ${f['name']}', '${f['name']}-এ কল করুন'), kind: BtnKind.secondary, icon: LucideIcons.hospital, onTap: () => _call('${f['phone']}'))],
          if (f != null && '${f['mapUrl'] ?? ''}'.startsWith('https://')) ...[gap8, Btn(t('Open the map', 'ম্যাপ খুলুন'), kind: BtnKind.text, icon: LucideIcons.mapPin, onTap: () => launchUrl(Uri.parse('${f['mapUrl']}'), mode: LaunchMode.externalApplication))],
        ]));
  }
}

Future<void> showRedFlag(BuildContext context, Map flag) => sheet<void>(context, (c) => Padding(padding: const EdgeInsets.only(top: 16), child: RedFlagCard(flag)));

Widget _source(BuildContext context, Map row) {
  final src = (row['sources'] as List?) ?? const [];
  if (src.isEmpty) return const SizedBox.shrink();
  return Padding(padding: const EdgeInsets.only(top: 6), child: Tx(t('Source: ${src.map((x) => x['name']).join(', ')}', 'সূত্র: ${src.map((x) => x['name']).join(', ')}'), (ty) => ty.caption, color: context.ds.text2, max: 2));
}

/// Home card: this week at a glance, or the day count after birth.
class PregnancyHomeCard extends ConsumerWidget {
  const PregnancyHomeCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('pregnancy')) return const SizedBox.shrink();
    final v = ref.watch(getProvider(_p)).value;
    if (v is! Map || v['active'] != true) return const SizedBox.shrink();
    final ds = context.ds, post = v['status'] == 'POSTPARTUM', st = v['stage'] as Map?, next = v['next'] as Map?;
    final flags = (v['redFlags'] as List?) ?? const [];
    return Box(color: flags.isNotEmpty ? ds.dangerSoft : ds.primarySoft, onTap: () => context.push(_p), child: Row(children: [
      IconBadge(LucideIcons.baby, size: 44, bg: ds.surface, fg: flags.isNotEmpty ? Ds.danger : ds.brand), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(post ? t('Day ${v['days']} after birth', 'প্রসবের পর দিন ${n(v['days'])}') : t('Week ${st?['week']} · ${st?['daysLeft']} days to go', 'সপ্তাহ ${n(st?['week'])} · আর ${n(st?['daysLeft'])} দিন'), (ty) => ty.titleS),
        Tx(flags.isNotEmpty ? lx(flags.first['title']) : next != null ? t('Next check-up: ${_day(next['date'])}', 'পরের চেকআপ: ${_day(next['date'])}') : post ? t('Rest, feed, and ask for help.', 'বিশ্রাম নিন, খাওয়ান, সাহায্য চান।') : t('Tap to see this week', 'এই সপ্তাহ দেখতে ট্যাপ করুন'), (ty) => ty.caption, color: flags.isNotEmpty ? Ds.danger : ds.text2, max: 2),
        if (!post && st != null) ...[gap8, Bar(((st['percent'] as num?) ?? 0) / 100, color: ds.brand)],
      ])),
      const Icon(LucideIcons.chevronRight, size: 18),
    ]));
  }
}

class PregnancyScreen extends ConsumerWidget {
  const PregnancyScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_p, (s) => s['active'] != true ? _Start(s as Map) : s['status'] == 'POSTPARTUM' ? _After(s as Map) : _Home(s as Map));
}

// ---- Not in pregnancy mode: start it, or join someone's with a code --------------------------------------------------
class _Start extends ConsumerStatefulWidget {
  const _Start(this.s);
  final Map s;
  @override
  ConsumerState<_Start> createState() => _StartState();
}

class _StartState extends ConsumerState<_Start> {
  bool byDue = false, busy = false;
  DateTime? date;
  int td = 0;
  final kg = TextEditingController(), code = TextEditingController();

  Future<void> _pick() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: date ?? (byDue ? now.add(const Duration(days: 120)) : now.subtract(const Duration(days: 42))),
        firstDate: byDue ? now.subtract(const Duration(days: 14)) : now.subtract(const Duration(days: 300)), lastDate: byDue ? now.add(const Duration(days: 290)) : now);
    if (d != null) setState(() => date = d);
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds, can = widget.s['canStart'] == true;
    return Screen(back: true, title: t('Pregnancy', 'গর্ভকাল'), children: [
      if (can) ...[
        Center(child: Companion(mood: 'calm', size: 120)),
        Tx(t('Expecting a baby?', 'বাচ্চা আসছে?'), (ty) => ty.titleL),
        Tx(t('Your day becomes gentler: week-by-week notes, check-up dates, a movement counter and danger signs with one-tap calling. Only you see this.', 'আপনার দিন হবে আরও সহজ: সপ্তাহের খবর, চেকআপের তারিখ, নড়াচড়া গোনা আর বিপদচিহ্নে এক ট্যাপে কল। এসব শুধু আপনিই দেখবেন।'), (ty) => ty.bodyM, color: ds.text2, max: 6),
        Row(children: [Expanded(child: Pill(t('Last period date', 'শেষ মাসিকের তারিখ'), selected: !byDue, onTap: () => setState(() { byDue = false; date = null; }))), gap8, Expanded(child: Pill(t('Due date from doctor', 'ডাক্তারের দেওয়া তারিখ'), selected: byDue, onTap: () => setState(() { byDue = true; date = null; })))]),
        Box(onTap: _pick, child: Row(children: [Icon(LucideIcons.calendar, color: ds.brand), gap12, Expanded(child: Tx(date == null ? (byDue ? t('Pick the due date', 'সম্ভাব্য তারিখ বাছুন') : t('Pick the first day of your last period', 'শেষ মাসিকের প্রথম দিন বাছুন')) : longDate(date!), (ty) => ty.bodyL)), const Icon(LucideIcons.chevronRight, size: 18)])),
        Field(t('Weight before pregnancy, kg (optional)', 'গর্ভের আগের ওজন, কেজি (ঐচ্ছিক)'), kg, kb: const TextInputType.numberWithOptions(decimal: true)),
        Tx(t('Td (tetanus) doses you have had before', 'আগে কয়টি টিডি (টিটেনাস) টিকা নিয়েছেন'), (ty) => ty.label),
        Wrap(spacing: 8, children: [for (var i = 0; i <= 5; i++) Pill(n(i), selected: td == i, onTap: () => setState(() => td = i))]),
        Btn(t('Start pregnancy mode', 'গর্ভকালীন মোড চালু করুন'), busy: busy, onTap: date == null ? null : () async {
          setState(() => busy = true);
          await _send(context, ref, () => ref.api.post('$_p/start', {byDue ? 'dueDate' : 'lmp': _iso(date!), if (_num(kg) != null) 'weightKg': _num(kg), 'tdHad': td}), features: true);
          if (mounted) setState(() => busy = false);
        }),
        NoteCard(t('Not a doctor', 'ডাক্তারের বিকল্প নয়'), t('DayScore gives reminders and general guidance from WHO and DGHS. Your doctor or health worker decides your care.', 'DayScore মনে করিয়ে দেয় আর WHO ও স্বাস্থ্য অধিদপ্তরের সাধারণ পরামর্শ দেখায়। চিকিৎসার সিদ্ধান্ত আপনার ডাক্তার বা স্বাস্থ্যকর্মীর।'), icon: LucideIcons.info),
      ],
      Sec(t('Someone in your family is expecting?', 'পরিবারের কেউ সন্তানসম্ভবা?'), sub: t('Enter the code she gave you.', 'তিনি যে কোড দিয়েছেন তা লিখুন।')),
      Field(t('Family code', 'পরিবারের কোড'), code, hint: 'A1B2C3D4'),
      Btn(t('Join', 'যুক্ত হোন'), kind: BtnKind.secondary, onTap: () async {
        if (code.text.trim().isEmpty) return;
        final ok = await attempt(context, () => ref.api.post('$_p/join', {'code': code.text.trim().toUpperCase()}));
        if (ok) { code.clear(); ref.invalidate(getProvider('$_p/shared')); }
      }),
      const SharedList(),
    ]);
  }
}

/// What a husband or family member sees: only the parts she shares, his own tasks, and the danger signs.
class SharedList extends ConsumerWidget {
  const SharedList({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('$_p/shared', bare: true, (r) {
        final rows = (r['rows'] as List?) ?? const [];
        final ds = context.ds;
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final m in rows) ...[
            Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx('${m['her']}', (ty) => ty.titleM),
              if (m['stage'] != null) Tx(t('Week ${m['stage']['week']} · due ${_day(m['due'])}', 'সপ্তাহ ${n(m['stage']['week'])} · সম্ভাব্য তারিখ ${_day(m['due'])}'), (ty) => ty.bodyM),
              if (m['weekInfo'] != null) ...[gap8, Tx(t('The baby is about the size of ${lx(m['weekInfo']['size'])}.', 'বাচ্চা এখন প্রায় ${lx(m['weekInfo']['size'])}-এর মতো।'), (ty) => ty.bodyS, color: ds.text2, max: 3), Tx(lx(m['weekInfo']['mother']), (ty) => ty.bodyS, color: ds.text2, max: 6)],
              if (m['next'] != null) ...[gap8, Row(children: [Icon(LucideIcons.stethoscope, size: 16, color: ds.brand), gap8, Expanded(child: Tx(t('Next check-up ${_day(m['next']['date'])}. Go with her if you can.', 'পরের চেকআপ ${_day(m['next']['date'])}। পারলে সাথে যান।'), (ty) => ty.label, max: 2))])],
            ])),
            gap12,
            if ((m['myTasks'] as List).isNotEmpty) Group([
              for (final x in m['myTasks'] as List) RowTile(lx(x['title']), sub: x['due'] == true ? null : t('From week ${x['week']}', 'সপ্তাহ ${n(x['week'])} থেকে'), icon: x['done'] == true ? LucideIcons.circleCheck : LucideIcons.circle, dim: x['done'] == true,
                  onTap: () async { await attempt(context, () => ref.api.post('$_p/shared/${m['memberId']}/tasks/${x['key']}', {'done': x['done'] != true})); ref.invalidate(getProvider('$_p/shared')); }),
            ], title: t('What you can do', 'আপনি যা করতে পারেন')),
            gap12,
            Box(color: ds.dangerSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Icon(LucideIcons.siren, size: 20, color: Ds.danger), gap8, Expanded(child: Tx(t('Take her to hospital at once if', 'এসব হলে সাথে সাথে হাসপাতালে নিন'), (ty) => ty.titleS, color: Ds.danger))]),
              for (final d in (m['danger'] as List)) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('• ${lx(d['title'])}', (ty) => ty.bodyM)),
              gap12, Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('999')),
            ])),
            gap16,
          ],
        ]);
      });
}

// ---- Pregnant -------------------------------------------------------------------------------------------------------
class _Home extends ConsumerWidget {
  const _Home(this.s);
  final Map s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds, st = s['stage'] as Map, wk = s['weekInfo'] as Map?, next = s['next'] as Map?, kicks = s['kicks'] as Map?, w = s['weight'] as Map?, bp = s['bp'] as Map?, sugar = s['sugar'] as Map?;
    final flags = (s['redFlags'] as List?) ?? const [], tasks = ((s['tasks'] as List?) ?? const []).where((x) => x['due'] == true || x['done'] == true).toList(), faith = (s['faith'] as List?) ?? const [];
    final labour = s['labour'] == true;
    Widget tile(String title, String sub, IconData icon, String route, {Color? color}) => Expanded(child: Box(color: color, pad: const EdgeInsets.all(12), onTap: () => context.push(route), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, color: color == null ? ds.brand : Ds.danger), gap8, Tx(title, (ty) => ty.label, max: 2), Tx(sub, (ty) => ty.caption, color: ds.text2, max: 2),
        ])));
    return Screen(back: true, title: t('Pregnancy', 'গর্ভকাল'), actionIcon: LucideIcons.settings2, onAction: () => _settings(context, ref, s), onRefresh: () async => ref.invalidate(getProvider(_p)), children: [
      for (final f in flags) RedFlagCard(f as Map),
      Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Tx(t('Week ${st['week']}', 'সপ্তাহ ${n(st['week'])}'), (ty) => ty.display), gap8,
          Padding(padding: const EdgeInsets.only(bottom: 6), child: Tx(t('day ${st['day']} · trimester ${st['trimester']}', 'দিন ${n(st['day'])} · ট্রাইমেস্টার ${n(st['trimester'])}'), (ty) => ty.bodyS, color: ds.text2)),
        ]),
        gap8, Bar(((st['percent'] as num?) ?? 0) / 100, color: ds.brand, h: 8),
        gap8, Tx(st['overdue'] == true ? t('Past the due date (${_day(s['due'])}). See your doctor this week.', 'সম্ভাব্য তারিখ (${_day(s['due'])}) পার হয়েছে। এই সপ্তাহেই ডাক্তার দেখান।') : t('${st['daysLeft']} days to go · due ${_day(s['due'])}', 'আর ${n(st['daysLeft'])} দিন · সম্ভাব্য তারিখ ${_day(s['due'])}'), (ty) => ty.label),
        if (wk != null) ...[
          gap12, Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_weekPic(context, wk), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('About the size of ${lx(wk['size'])}', 'প্রায় ${lx(wk['size'])}-এর মতো'), (ty) => ty.titleS, max: 2),
            if (wk['lengthCm'] != null) Tx(t('${wk['lengthCm']} cm · ${wk['weightG']} g', '${n(wk['lengthCm'])} সেমি · ${n(wk['weightG'])} গ্রাম'), (ty) => ty.caption, color: ds.text2),
          ]))]),
          gap8, Tx(lx(wk['baby']), (ty) => ty.bodyM, max: 8),
        ],
      ])),
      if (wk != null) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('You this week', 'এই সপ্তাহে আপনি'), (ty) => ty.titleS), gap4, Tx(lx(wk['mother']), (ty) => ty.bodyM, max: 10), if (wk['tip'] != null) ...[gap8, Tx(lx(wk['tip']), (ty) => ty.bodyS, color: ds.text2, max: 6)], _source(context, wk)])),
      if (next != null && ref.on('pregnancy.visits')) Box(color: (next['inDays'] as num) < 0 ? ds.warningSoft : ds.infoSoft, onTap: () => context.push('$_p/visits'), child: Row(children: [
        const Icon(LucideIcons.stethoscope, color: Ds.info), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(next['kind'] == 'TD' ? t('Td vaccine, dose ${next['n']}', 'টিডি টিকা, ডোজ ${n(next['n'])}') : t('Check-up', 'চেকআপ'), (ty) => ty.titleS),
          Tx((next['inDays'] as num) < 0 ? t('Was due ${_day(next['date'])}. Go as soon as you can.', '${_day(next['date'])} তারিখে ছিল। যত দ্রুত পারেন যান।') : (next['inDays'] as num) == 0 ? t('Today', 'আজ') : t('${_day(next['date'])} · in ${next['inDays']} days', '${_day(next['date'])} · ${n(next['inDays'])} দিন পর'), (ty) => ty.caption, color: ds.text2, max: 2),
        ])),
        const Icon(LucideIcons.chevronRight, size: 18),
      ])),
      if (labour && ref.on('pregnancy.labour')) Btn(t('Labour mode', 'প্রসবের সময়'), kind: BtnKind.danger, icon: LucideIcons.siren, onTap: () => context.push('$_p/labour')),
      Row(children: [
        if (kicks != null && ref.on('pregnancy.kicks')) ...[tile(t('Count movements', 'নড়াচড়া গুনুন'), kicks['status'] == 'OK' ? t('Done today: ${kicks['today']}', 'আজ হয়েছে: ${n(kicks['today'])}') : t('${kicks['today']} of ${kicks['target']} today', 'আজ ${n(kicks['today'])}/${n(kicks['target'])}'), LucideIcons.footprints, '$_p/kicks'), gap12],
        if (ref.on('pregnancy.contractions')) ...[tile(t('Contraction timer', 'ব্যথার টাইমার'), t('Time each pain', 'প্রতিটি ব্যথা মাপুন'), LucideIcons.timer, '$_p/contractions'), gap12],
        if (ref.on('pregnancy.plan')) tile(t('Delivery plan', 'প্রসবের প্রস্তুতি'), '${s['plan']?['facility'] ?? ''}'.isEmpty ? t('Choose the facility', 'কোথায় হবে ঠিক করুন') : '${s['plan']['facility']}', LucideIcons.clipboardList, '$_p/plan'),
      ]),
      Sec(t('Today', 'আজ')),
      Group([
        RowTile(t('How do you feel?', 'কেমন লাগছে?'), icon: LucideIcons.heartPulse, sub: ((s['symptoms']?['today'] as List?) ?? const []).isEmpty ? t('Tap what you feel, get a safe tip', 'যা লাগছে বেছে নিন, নিরাপদ পরামর্শ পান') : t('Logged today', 'আজ লেখা হয়েছে'), chev: true, onTap: () => _symptoms(context, ref, s)),
        RowTile(t('Mood', 'মন'), icon: LucideIcons.smile, toneIndex: 1, trailText: s['mood']?['today'] == null ? null : n(s['mood']['today']), chev: true, onTap: () => _mood(context, ref)),
        RowTile(t('Weight', 'ওজন'), icon: LucideIcons.scale, toneIndex: 2, sub: w?['last'] == null ? t('Once a week is enough', 'সপ্তাহে একবারই যথেষ্ট') : w!['gain'] == null ? t('${w['last']} kg', '${n(w['last'])} কেজি') : t('${w['last']} kg · gained ${w['gain']} kg (usual by now ${w['low']}-${w['high']})', '${n(w['last'])} কেজি · বেড়েছে ${n(w['gain'])} কেজি (এ সময়ে সাধারণত ${n(w['low'])}-${n(w['high'])})'), chev: true, onTap: () => _value(context, ref, 'WEIGHT')),
        RowTile(t('Blood pressure', 'ব্লাড প্রেসার'), icon: LucideIcons.activity, toneIndex: 3, sub: bp == null ? t('Add a reading from the clinic or home', 'ক্লিনিক বা বাসার মাপ লিখুন') : '${n(bp['sys'])}/${n(bp['dia'])} · ${_day(bp['date'])}', trailText: bp != null && bp['level'] != 'OK' ? t('High', 'বেশি') : null, trailColor: Ds.danger, chev: true, onTap: () => _value(context, ref, 'BP')),
        RowTile(t('Blood sugar', 'ব্লাড সুগার'), icon: LucideIcons.droplet, sub: sugar == null ? t('Only if your doctor asked you to check', 'ডাক্তার মাপতে বললে তবেই') : '${n(sugar['mmol'])} mmol/L · ${_day(sugar['date'])}', trailText: sugar != null && sugar['level'] != null && sugar['level'] != 'OK' ? t('High', 'বেশি') : null, trailColor: Ds.danger, chev: true, onTap: () => _value(context, ref, 'SUGAR')),
      ]),
      if (tasks.isNotEmpty && ref.on('pregnancy.plan')) Group([
        for (final x in tasks) RowTile(lx(x['title']), icon: x['done'] == true ? LucideIcons.circleCheck : LucideIcons.circle, dim: x['done'] == true, trailText: x['who'] == 'FAMILY' ? t('Family', 'পরিবার') : null, trailColor: ds.text2,
            onTap: () => _send(context, ref, () => ref.api.post('$_p/plan/tasks/${x['key']}', {'done': x['done'] != true}))),
      ], title: t('Getting ready for the birth', 'প্রসবের প্রস্তুতি')),
      Sec(t('Guides', 'গাইড')),
      Group([
        RowTile(t('Can I eat this?', 'এটা কি খেতে পারি?'), icon: LucideIcons.utensils, chev: true, onTap: () => context.push('$_p/guide?kind=FOOD')),
        RowTile(t('Safe exercise', 'নিরাপদ ব্যায়াম'), icon: LucideIcons.footprints, toneIndex: 1, chev: true, onTap: () => context.push('$_p/guide?kind=EXERCISE')),
        RowTile(t('Danger signs', 'বিপদচিহ্ন'), icon: LucideIcons.siren, toneIndex: 3, chev: true, onTap: () => context.push('$_p/guide?kind=DANGER')),
        if (ref.watch(lookProvider).faith != Faith.general) RowTile(fastWord(ref.watch(lookProvider).faith), sub: t('Your choice, and a list of missed days', 'আপনার সিদ্ধান্ত ও ছুটে যাওয়া দিনের তালিকা'), icon: LucideIcons.moonStar, toneIndex: 4, chev: true, onTap: () => context.push('$_p/fasting')),
        if (ref.on('pregnancy.visits')) RowTile(t('Check-ups and Td vaccine', 'চেকআপ ও টিডি টিকা'), icon: LucideIcons.calendarCheck, toneIndex: 2, chev: true, onTap: () => context.push('$_p/visits')),
        if (ref.on('pregnancy.family')) RowTile(t('Share with family', 'পরিবারের সাথে ভাগ'), icon: LucideIcons.users, sub: t('${(s['family'] as List).length} invited', '${n((s['family'] as List).length)} জনকে দেওয়া হয়েছে'), chev: true, onTap: () => context.push('$_p/family')),
      ]),
      for (final f in faith) NoteCard(lx(f['title']), lx(f['body']), icon: LucideIcons.moonStar, color: ds.primarySoft),
      Tx(t('General guidance from WHO and DGHS. It does not replace your doctor.', 'WHO ও স্বাস্থ্য অধিদপ্তরের সাধারণ পরামর্শ। এটি ডাক্তারের বিকল্প নয়।'), (ty) => ty.caption, color: ds.text2, max: 3),
    ]);
  }
}

Future<void> _after(BuildContext context, dynamic r) async {
  if (r is! Map || !context.mounted) return;
  if (r['redFlag'] != null) return showRedFlag(context, r['redFlag'] as Map);
  final tips = (r['tips'] as List?) ?? const [];
  if (tips.isEmpty) { toast(context, t('Saved', 'সেভ হয়েছে')); return; }
  await sheet<void>(context, title: t('What can help', 'যা করলে আরাম পাবেন'), (c) => ListView(shrinkWrap: true, children: [
        for (final x in tips) Padding(padding: const EdgeInsets.only(bottom: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(x['title']), (ty) => ty.titleS), gap4, Tx(lx(x['body']), (ty) => ty.bodyM, max: 10)])),
        Tx(t('If it gets worse or you are worried, see your doctor.', 'বেড়ে গেলে বা চিন্তা হলে ডাক্তার দেখান।'), (ty) => ty.caption, color: c.ds.text2, max: 2),
      ]));
}

Future<void> _symptoms(BuildContext context, WidgetRef ref, Map s) async {
  final chips = [...((s['symptoms']?['chips'] as List?) ?? const [])];
  final picked = <String>{...(((s['symptoms']?['today'] as List?) ?? const []).map((x) => '$x'))};
  final ids = await sheet<List<String>>(context, title: t('How do you feel today?', 'আজ কেমন লাগছে?'), (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Flexible(child: SingleChildScrollView(child: Wrap(spacing: 8, runSpacing: 8, children: [for (final x in chips) Pill(lx(x['title']), selected: picked.contains(x['id']), icon: x['tag'] == 'DANGER' ? LucideIcons.triangleAlert : null, onTap: () => set(() => picked.contains(x['id']) ? picked.remove(x['id']) : picked.add('${x['id']}')))]))),
        gap16, Btn(t('Save', 'সেভ করুন'), onTap: picked.isEmpty ? null : () => Navigator.pop(c, picked.toList())),
      ])));
  if (ids == null || !context.mounted) return;
  final r = await _send(context, ref, () => ref.api.post('$_p/logs', {'kind': 'SYMPTOM', 'ids': ids}));
  if (context.mounted) await _after(context, r);
}

const _moods = [(1, LucideIcons.frown, 'Very low', 'খুব খারাপ'), (2, LucideIcons.annoyed, 'Low', 'খারাপ'), (3, LucideIcons.meh, 'Okay', 'মোটামুটি'), (4, LucideIcons.smile, 'Good', 'ভালো'), (5, LucideIcons.laugh, 'Very good', 'খুব ভালো')];

Future<void> _mood(BuildContext context, WidgetRef ref) async {
  final m = await sheet<int>(context, title: t('How is your mood today?', 'আজ মন কেমন?'), (c) => Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        for (final x in _moods) InkWell(borderRadius: BorderRadius.circular(16), onTap: () => Navigator.pop(c, x.$1), child: Padding(padding: const EdgeInsets.all(6), child: Column(children: [Icon(x.$2, size: 32, color: c.ds.brand), gap4, Tx(t(x.$3, x.$4), (ty) => ty.caption)]))),
      ]));
  if (m == null || !context.mounted) return;
  final r = await _send(context, ref, () => ref.api.post('$_p/logs', {'kind': 'MOOD', 'mood': m}));
  if (context.mounted) await _after(context, r);
}

Future<void> _value(BuildContext context, WidgetRef ref, String kind) async {
  final a = TextEditingController(), b = TextEditingController();
  var when = 'FASTING';
  final body = await sheet<Map<String, dynamic>>(context, title: kind == 'WEIGHT' ? t('Weight today', 'আজকের ওজন') : kind == 'BP' ? t('Blood pressure', 'ব্লাড প্রেসার') : t('Blood sugar', 'ব্লাড সুগার'), (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (kind == 'WEIGHT') Field(t('Weight (kg)', 'ওজন (কেজি)'), a, kb: const TextInputType.numberWithOptions(decimal: true), autofocus: true),
        if (kind == 'BP') Row(children: [Expanded(child: Field(t('Upper', 'উপরের'), a, kb: TextInputType.number, hint: '120', autofocus: true)), gap12, Expanded(child: Field(t('Lower', 'নিচের'), b, kb: TextInputType.number, hint: '80'))]),
        if (kind == 'SUGAR') ...[
          Field('mmol/L', a, kb: const TextInputType.numberWithOptions(decimal: true), autofocus: true), gap12,
          Wrap(spacing: 8, runSpacing: 8, children: [for (final x in const [('FASTING', 'Empty stomach', 'খালি পেটে'), ('AFTER1H', '1 hour after food', 'খাওয়ার ১ ঘণ্টা পর'), ('AFTER2H', '2 hours after food', 'খাওয়ার ২ ঘণ্টা পর')]) Pill(t(x.$2, x.$3), selected: when == x.$1, onTap: () => set(() => when = x.$1))]),
        ],
        gap16,
        Btn(t('Save', 'সেভ করুন'), onTap: () {
          final x = _num(a), y = _num(b);
          if (x == null || (kind == 'BP' && y == null)) return;
          Navigator.pop(c, kind == 'WEIGHT' ? {'kind': kind, 'kg': x} : kind == 'BP' ? {'kind': kind, 'sys': x, 'dia': y} : {'kind': kind, 'mmol': x, 'when': when});
        }),
      ])));
  if (body == null || !context.mounted) return;
  final r = await _send(context, ref, () => ref.api.post('$_p/logs', body));
  if (context.mounted) await _after(context, r);
}

Future<void> _settings(BuildContext context, WidgetRef ref, Map s) => sheet<void>(context, title: t('Pregnancy settings', 'গর্ভকালের সেটিংস'), (c) => Column(mainAxisSize: MainAxisSize.min, children: [
      RowTile(t('Change the due date', 'সম্ভাব্য তারিখ বদলান'), icon: LucideIcons.calendar, sub: t('Use the date your doctor gave after the scan', 'স্ক্যানের পর ডাক্তার যে তারিখ দিয়েছেন'), onTap: () async {
        final now = DateTime.now();
        final d = await showDatePicker(context: c, initialDate: parseDay(s['due']) ?? now, firstDate: now.subtract(const Duration(days: 21)), lastDate: now.add(const Duration(days: 290)));
        if (d == null || !c.mounted) return;
        Navigator.pop(c);
        await _send(context, ref, () => ref.api.patch(_p, {'dueDate': _iso(d)}));
      }),
      RowTile(t('The baby is born', 'বাচ্চা হয়েছে'), icon: LucideIcons.baby, toneIndex: 1, onTap: () { Navigator.pop(c); _born(context, ref); }),
      RowTile(t('This pregnancy has ended', 'এই গর্ভকাল শেষ হয়েছে'), icon: LucideIcons.circleStop, toneIndex: 3, sub: t('Turns everything off quietly', 'সবকিছু নীরবে বন্ধ হবে'), onTap: () async {
        Navigator.pop(c);
        final yes = await confirm(context, t('Turn pregnancy mode off?', 'গর্ভকালীন মোড বন্ধ করবেন?'), t('The reminders, tasks and week notes stop today. Your notes are kept unless you erase them. We are here for you.', 'রিমাইন্ডার, কাজ আর সপ্তাহের খবর আজ থেকে বন্ধ হবে। আপনি না মুছলে আপনার লেখা থেকে যাবে। আমরা আপনার পাশে আছি।'), t('Turn off', 'বন্ধ করুন'), no: t('Keep it on', 'চালু থাকুক'));
        if (!yes || !context.mounted) return;
        final erase = await confirm(context, t('Erase the pregnancy notes too?', 'গর্ভকালের লেখাগুলোও মুছবেন?'), t('Weight, blood pressure, symptoms, visits and family codes are deleted for good.', 'ওজন, প্রেসার, উপসর্গ, চেকআপ আর পরিবারের কোড স্থায়ীভাবে মুছে যাবে।'), t('Erase', 'মুছে দিন'), danger: true, no: t('Keep my notes', 'লেখা থাকুক'));
        if (!context.mounted) return;
        await _send(context, ref, () => ref.api.post('$_p/end', {'erase': erase}), features: true);
      }),
    ]));

Future<void> _born(BuildContext context, WidgetRef ref) async {
  final name = TextEditingController(), kg = TextEditingController();
  var date = DateTime.now(), sex = '', type = 'NORMAL';
  final body = await sheet<Map<String, dynamic>>(context, title: t('Congratulations!', 'অভিনন্দন!'), (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Field(t('Baby\'s name (you can add it later)', 'বাচ্চার নাম (পরে দিলেও চলবে)'), name), gap12,
        Box(onTap: () async { final d = await showDatePicker(context: c, initialDate: date, firstDate: DateTime.now().subtract(const Duration(days: 60)), lastDate: DateTime.now()); if (d != null) set(() => date = d); }, child: Row(children: [const Icon(LucideIcons.calendar), gap12, Expanded(child: Tx(t('Born on ${longDate(date)}', 'জন্ম ${longDate(date)}'), (ty) => ty.bodyL))])), gap12,
        Field(t('Birth weight, kg (optional)', 'জন্মের ওজন, কেজি (ঐচ্ছিক)'), kg, kb: const TextInputType.numberWithOptions(decimal: true)), gap12,
        Wrap(spacing: 8, children: [for (final x in const [('FEMALE', 'Girl', 'মেয়ে'), ('MALE', 'Boy', 'ছেলে')]) Pill(t(x.$2, x.$3), selected: sex == x.$1, onTap: () => set(() => sex = x.$1))]), gap12,
        Wrap(spacing: 8, children: [for (final x in const [('NORMAL', 'Normal delivery', 'নরমাল ডেলিভারি'), ('CAESAREAN', 'Caesarean', 'সিজার')]) Pill(t(x.$2, x.$3), selected: type == x.$1, onTap: () => set(() => type = x.$1))]), gap16,
        Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, {'name': name.text.trim(), 'birthDate': _iso(date), if (_num(kg) != null) 'weightKg': _num(kg), if (sex.isNotEmpty) 'sex': sex, 'deliveryType': type})),
      ]))));
  if (body == null || !context.mounted) return;
  await _send(context, ref, () => ref.api.post('$_p/born', body), features: true);
}

// ---- Movement counter -----------------------------------------------------------------------------------------------
class KickScreen extends ConsumerStatefulWidget {
  const KickScreen({super.key});
  @override
  ConsumerState<KickScreen> createState() => _KickState();
}

class _KickState extends ConsumerState<KickScreen> {
  Map? live;
  Timer? tick;
  bool shown = false;
  @override
  void initState() { super.initState(); tick = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted && live?['running'] != null) setState(() {}); }); }
  @override
  void dispose() { tick?.cancel(); super.dispose(); }

  Future<void> _do(String action) async {
    if (action == 'TAP') HapticFeedback.mediumImpact();
    dynamic r;
    final ok = await attempt(context, () async { r = await ref.api.post('$_p/kicks', {'action': action}); });
    if (!ok || !mounted) return;
    setState(() => live = r['kicks'] as Map?);
    if (action == 'STOP') ref.reload([_p, '/home']);
    if (r['redFlag'] != null && !shown) { shown = true; await showRedFlag(context, r['redFlag'] as Map); }
  }

  @override
  Widget build(BuildContext context) => Load(_p, (s) {
        final ds = context.ds, k = live ?? s['kicks'] as Map?;
        if (k == null) return Screen(back: true, title: t('Count movements', 'নড়াচড়া গুনুন'), children: [Empty(t('From week ${s['kicksFromWeek'] ?? 28}', 'সপ্তাহ ${n(s['kicksFromWeek'] ?? 28)} থেকে'), t('Counting starts when the baby\'s movements become regular.', 'বাচ্চার নড়াচড়া নিয়মিত হলে গোনা শুরু হবে।'), icon: LucideIcons.footprints)]);
        final run = k['running'] as Map?, count = (run?['count'] ?? 0) as num, target = (k['target'] ?? 10) as num;
        final since = run == null ? 0 : DateTime.now().difference(DateTime.parse('${run['startedAt']}')).inSeconds;
        final days = (k['days'] as List?) ?? const [];
        final top = days.fold<num>(target, (m, d) => (d['count'] as num) > m ? d['count'] as num : m);
        return Screen(back: true, title: t('Count movements', 'নড়াচড়া গুনুন'), children: [
          Tx(t('Lie on your left side after a meal. Tap once for every kick, roll or push. $target movements within ${(k['windowMin'] as num) ~/ 60} hours is reassuring.', 'খাওয়ার পর বাম কাতে শুয়ে নিন। প্রতিটি লাথি, নড়া বা ঠেলায় একবার ট্যাপ করুন। ${n((k['windowMin'] as num) ~/ 60)} ঘণ্টার মধ্যে ${n(target)} বার নড়লে ভালো লক্ষণ।'), (ty) => ty.bodyM, color: ds.text2, max: 6),
          Center(child: GestureDetector(onTap: () => _do('TAP'), child: Container(width: 210, height: 210, decoration: BoxDecoration(shape: BoxShape.circle, color: count >= target ? Ds.success : ds.primary, boxShadow: [BoxShadow(color: ds.primary.withValues(alpha: .25), blurRadius: 24, offset: const Offset(0, 10))]),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Tx(n(count), (ty) => ty.display.copyWith(fontSize: 64), color: Ds.onPrimary),
                Tx(run == null ? t('Tap to start', 'শুরু করতে ট্যাপ করুন') : count >= target ? t('Well done', 'খুব ভালো') : t('of $target · tap', '${n(target)}-এর মধ্যে · ট্যাপ'), (ty) => ty.label, color: Ds.onPrimary),
              ])))),
          if (run != null) Center(child: Tx(t('Counting for ${since ~/ 60} min', '${n(since ~/ 60)} মিনিট ধরে গুনছেন'), (ty) => ty.bodyS, color: ds.text2)),
          if (run != null) Row(children: [Expanded(child: Btn(t('Undo', 'ভুল হয়েছে'), kind: BtnKind.secondary, icon: LucideIcons.undo2, onTap: count > 0 ? () => _do('UNDO') : null)), gap12, Expanded(child: Btn(t('Finish', 'শেষ'), onTap: () => _do('STOP')))]),
          if (k['redFlag'] == true) RedFlagCard({'title': {'en': 'The baby is moving less than usual', 'bn': 'বাচ্চা স্বাভাবিকের চেয়ে কম নড়ছে'}, 'body': {'en': 'Do not wait until tomorrow. Go to your facility now to have the baby checked.', 'bn': 'কালকের জন্য অপেক্ষা করবেন না। এখনই হাসপাতালে গিয়ে বাচ্চাকে দেখান।'}, 'call': '999', 'facility': s['plan']?['facility'] == null || '${s['plan']['facility']}'.isEmpty ? null : {'name': s['plan']['facility'], 'phone': s['plan']['facilityPhone'], 'mapUrl': s['plan']['mapUrl']}}),
          Sec(t('Last 7 days', 'গত ৭ দিন')),
          Box(child: SizedBox(height: 110, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            for (final d in days) Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
              Tx(n(d['count']), (ty) => ty.caption), gap4,
              Container(height: 8 + 60 * ((d['count'] as num) / top).clamp(0, 1).toDouble(), margin: const EdgeInsets.symmetric(horizontal: 6), decoration: BoxDecoration(color: (d['count'] as num) >= target ? Ds.success : ds.primarySoft, borderRadius: BorderRadius.circular(6))),
              gap4, Tx(n(parseDay(d['date'])?.day ?? ''), (ty) => ty.caption, color: ds.text2),
            ])),
          ]))),
          NoteCard(t('When to go', 'কখন যাবেন'), t('Fewer than $target movements in ${(k['windowMin'] as num) ~/ 60} hours, or clearly less than the baby\'s usual: go to the facility the same day.', '${n((k['windowMin'] as num) ~/ 60)} ঘণ্টায় ${n(target)} বারের কম নড়লে, বা স্বাভাবিকের চেয়ে স্পষ্ট কম নড়লে সেদিনই হাসপাতালে যান।'), icon: LucideIcons.info),
        ]);
      });
}

// ---- Contraction timer ----------------------------------------------------------------------------------------------
class ContractionScreen extends ConsumerStatefulWidget {
  const ContractionScreen({super.key});
  @override
  ConsumerState<ContractionScreen> createState() => _ConState();
}

class _ConState extends ConsumerState<ContractionScreen> {
  Map? live;
  Timer? tick;
  bool shown = false;
  @override
  void initState() { super.initState(); tick = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); }); }
  @override
  void dispose() { tick?.cancel(); super.dispose(); }

  Future<void> _do(String action) async {
    HapticFeedback.mediumImpact();
    dynamic r;
    final ok = await attempt(context, () async { r = await ref.api.post('$_p/contractions', {'action': action}); });
    if (!ok || !mounted) return;
    setState(() => live = r as Map);
    if (r['redFlag'] != null && !shown) { shown = true; await showRedFlag(context, r['redFlag'] as Map); }
  }

  @override
  Widget build(BuildContext context) => Load('$_p/contractions', (first) {
        final ds = context.ds, c = live ?? first as Map, v = c['view'] as Map, rule = c['rule'] as Map, list = (c['list'] as List?) ?? const [];
        final running = c['running'] == null ? null : DateTime.parse('${c['running']}');
        final sec = running == null ? 0 : DateTime.now().difference(running).inSeconds;
        return Screen(back: true, title: t('Contraction timer', 'ব্যথার টাইমার'), actionIcon: list.isEmpty ? null : LucideIcons.trash2, onAction: list.isEmpty ? null : () async { if (await confirm(context, t('Clear the list?', 'তালিকা মুছবেন?'), t('Today\'s timings are removed.', 'আজকের সময়গুলো মুছে যাবে।'), t('Clear', 'মুছুন'), danger: true)) _do('CLEAR'); }, children: [
          if (c['redFlag'] != null) RedFlagCard(c['redFlag'] as Map),
          Tx(t('Press when a pain starts and again when it ends.', 'ব্যথা শুরু হলে চাপুন, শেষ হলে আবার চাপুন।'), (ty) => ty.bodyM, color: ds.text2, max: 3),
          Center(child: GestureDetector(onTap: () => _do(running == null ? 'START' : 'STOP'), child: Container(width: 210, height: 210, decoration: BoxDecoration(shape: BoxShape.circle, color: running == null ? ds.primary : Ds.danger),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                if (running != null) Tx('${n(sec ~/ 60)}:${n((sec % 60).toString().padLeft(2, '0'))}', (ty) => ty.display.copyWith(fontSize: 52), color: Ds.onPrimary),
                Tx(running == null ? t('Pain started', 'ব্যথা শুরু') : t('Pain ended', 'ব্যথা শেষ'), (ty) => running == null ? ty.titleL : ty.label, color: Ds.onPrimary),
              ])))),
          Row(children: [
            for (final x in [(t('In the last hour', 'গত এক ঘণ্টায়'), n(v['perHour'] ?? 0)), (t('Each lasts', 'প্রতিটি থাকে'), v['avgSec'] == null ? '–' : _dur((v['avgSec'] as num).round())), (t('Apart', 'পরপর'), v['avgGapMin'] == null ? '–' : t('${v['avgGapMin']} min', '${n(v['avgGapMin'])} মি'))])
              Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Box(pad: const EdgeInsets.all(12), child: Column(children: [Tx(x.$2, (ty) => ty.titleM), Tx(x.$1, (ty) => ty.caption, color: ds.text2, max: 2)])))),
          ]),
          NoteCard(t('When to go', 'কখন যাবেন'), t('Pains every ${rule['everyMin']} minutes, each lasting ${rule['lastSec']} seconds, for ${rule['forMin']} minutes: go to the facility. Go at once if your water breaks, you bleed, or the baby moves less.', '${n(rule['everyMin'])} মিনিট পরপর ব্যথা, প্রতিটি ${n(rule['lastSec'])} সেকেন্ড, ${n(rule['forMin'])} মিনিট ধরে চললে হাসপাতালে যান। পানি ভাঙলে, রক্ত গেলে বা বাচ্চা কম নড়লে সাথে সাথে যান।'), icon: LucideIcons.info),
          if (list.isNotEmpty) Group([
            for (final x in list) RowTile(clockOf(DateTime.parse('${x['start']}').toLocal()), icon: LucideIcons.timer, trailText: x['end'] == null ? t('now', 'চলছে') : _dur(DateTime.parse('${x['end']}').difference(DateTime.parse('${x['start']}')).inSeconds), trailColor: ds.text2),
          ], title: t('Today', 'আজ')),
        ]);
      });
}

// ---- Labour mode: one screen with everything needed on the day ---------------------------------------------------------
class BagList extends ConsumerWidget {
  const BagList({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('$_p/labour', bare: true, (l) => Group([
        for (final x in (l['bag'] as List)) RowTile(lx(x['title']), icon: x['done'] == true ? LucideIcons.circleCheck : LucideIcons.circle, dim: x['done'] == true,
            onTap: () async { await attempt(context, () => ref.api.post('$_p/plan/tasks/${x['id']}', {'bag': true, 'done': x['done'] != true})); ref.invalidate(getProvider('$_p/labour')); }),
      ], title: t('Hospital bag', 'হাসপাতালের ব্যাগ')));
}

class LabourScreen extends ConsumerWidget {
  const LabourScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('$_p/labour', (l) {
        final ds = context.ds, plan = l['plan'] as Map, calls = (l['calls'] as List?) ?? const [], con = l['contractions'] as Map;
        return Screen(back: true, title: t('Labour mode', 'প্রসবের সময়'), children: [
          if (con['redFlag'] != null) RedFlagCard(con['redFlag'] as Map),
          Btn(t('Time the contractions', 'ব্যথার সময় মাপুন'), icon: LucideIcons.timer, onTap: () => context.push('$_p/contractions')),
          Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx('${plan['facility'] ?? ''}'.isEmpty ? t('No facility chosen yet', 'হাসপাতাল এখনো ঠিক হয়নি') : '${plan['facility']}', (ty) => ty.titleM),
            if ('${plan['transport'] ?? ''}'.isNotEmpty) Tx(t('Transport: ${plan['transport']}', 'যানবাহন: ${plan['transport']}'), (ty) => ty.bodyM),
            if ('${plan['bloodGroup'] ?? ''}'.isNotEmpty) Tx(t('Blood group ${plan['bloodGroup']}${'${plan['donor'] ?? ''}'.isEmpty ? '' : ' · donor ${plan['donor']}'}', 'রক্তের গ্রুপ ${plan['bloodGroup']}${'${plan['donor'] ?? ''}'.isEmpty ? '' : ' · রক্তদাতা ${plan['donor']}'}'), (ty) => ty.bodyM),
            if ('${plan['mapUrl'] ?? ''}'.startsWith('https://')) Btn(t('Open the map', 'ম্যাপ খুলুন'), kind: BtnKind.text, icon: LucideIcons.mapPin, onTap: () => launchUrl(Uri.parse('${plan['mapUrl']}'), mode: LaunchMode.externalApplication)),
            if ('${plan['facility'] ?? ''}'.isEmpty) Btn(t('Fill the delivery plan', 'প্রসবের প্রস্তুতি লিখুন'), kind: BtnKind.text, onTap: () => context.push('$_p/plan')),
          ])),
          for (final x in calls.where((x) => '${x['phone']}' != '999')) Btn(t('Call ${x['name']}', '${x['name']}-কে কল করুন'), kind: BtnKind.secondary, icon: LucideIcons.phone, onTap: () => _call('${x['phone']}')),
          Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('999')),
          const BagList(),
          Box(color: ds.dangerSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Go at once, do not wait, if', 'অপেক্ষা না করে এখনই যান, যদি'), (ty) => ty.titleS, color: Ds.danger),
            for (final d in (l['danger'] as List)) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('• ${lx(d['title'])}', (ty) => ty.bodyM)),
          ])),
        ]);
      });
}

// ---- Check-ups ------------------------------------------------------------------------------------------------------
class PregVisitsScreen extends ConsumerWidget {
  const PregVisitsScreen({super.key});

  Future<void> _open(BuildContext context, WidgetRef ref, Map v) async {
    final w = TextEditingController(text: '${v['results']?['weight'] ?? ''}'), sys = TextEditingController(text: '${v['results']?['sys'] ?? ''}'), dia = TextEditingController(text: '${v['results']?['dia'] ?? ''}'), hb = TextEditingController(text: '${v['results']?['hb'] ?? ''}'), notes = TextEditingController(text: '${v['results']?['notes'] ?? ''}');
    final ask = (v['ask'] as List?) ?? const [];
    await sheet<void>(context, title: '${v['kind'] == 'TD' ? t('Td vaccine', 'টিডি টিকা') : t('Check-up', 'চেকআপ')} · ${_day(v['date'])}', (c) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (ask.isNotEmpty) ...[Tx(t('Ask or expect at this visit', 'এই চেকআপে যা জিজ্ঞেস করবেন বা হবে'), (ty) => ty.titleS), for (final q in ask) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('• ${lx(q)}', (ty) => ty.bodyM, max: 4)), gap16],
          Btn(t('Change the date', 'তারিখ বদলান'), kind: BtnKind.secondary, icon: LucideIcons.calendar, onTap: () async {
            final d = await showDatePicker(context: c, initialDate: parseDay(v['date']) ?? DateTime.now(), firstDate: DateTime.now().subtract(const Duration(days: 280)), lastDate: DateTime.now().add(const Duration(days: 300)));
            if (d == null || !c.mounted) return;
            Navigator.pop(c);
            await _send(context, ref, () => ref.api.patch('$_p/visits/${v['key']}', {'date': _iso(d)}));
          }),
          if (v['kind'] != 'TD') ...[
            gap16, Tx(t('What the doctor found (optional)', 'ডাক্তার যা পেয়েছেন (ঐচ্ছিক)'), (ty) => ty.titleS), gap8,
            Row(children: [Expanded(child: Field(t('Weight kg', 'ওজন কেজি'), w, kb: const TextInputType.numberWithOptions(decimal: true))), gap8, Expanded(child: Field('Hb', hb, kb: const TextInputType.numberWithOptions(decimal: true)))]), gap8,
            Row(children: [Expanded(child: Field(t('BP upper', 'প্রেসার উপরের'), sys, kb: TextInputType.number)), gap8, Expanded(child: Field(t('BP lower', 'প্রেসার নিচের'), dia, kb: TextInputType.number))]), gap8,
            Field(t('Notes', 'নোট'), notes, lines: 3),
          ],
          gap16,
          Btn(v['doneAt'] == null ? t('Mark as done', 'হয়ে গেছে') : t('Save', 'সেভ করুন'), onTap: () async {
            Navigator.pop(c);
            await _send(context, ref, () => ref.api.patch('$_p/visits/${v['key']}', {'done': true, if (v['kind'] != 'TD') 'results': {'weight': _num(w), 'sys': _num(sys), 'dia': _num(dia), 'hb': _num(hb), 'notes': notes.text.trim()}}));
          }),
          if (v['doneAt'] != null) Btn(t('Not done yet', 'এখনো হয়নি'), kind: BtnKind.text, onTap: () async { Navigator.pop(c); await _send(context, ref, () => ref.api.patch('$_p/visits/${v['key']}', {'done': false})); }),
        ])));
  }

  Future<void> _summary(BuildContext context, WidgetRef ref) async {
    dynamic r;
    if (!await attempt(context, () async { r = await ref.api.get('$_p/summary'); }) || !context.mounted) return;
    final w = r['weight'] as Map?, st = r['stage'] as Map?;
    Widget line(String a, String b) => Padding(padding: const EdgeInsets.only(top: 8), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [SizedBox(width: 120, child: Tx(a, (ty) => ty.caption, color: context.ds.text2, max: 2)), Expanded(child: Tx(b, (ty) => ty.bodyM, max: 6))]));
    final key = GlobalKey();
    await sheet<void>(context, title: t('Show this to your doctor', 'ডাক্তারকে এটি দেখান'), (c) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          RepaintBoundary(key: key, child: Container(color: c.ds.surface, padding: const EdgeInsets.symmetric(vertical: 8), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Pregnancy summary · DayScore', 'গর্ভকালের সারাংশ · DayScore'), (ty) => ty.titleS, color: c.ds.brand),
          line(t('Name', 'নাম'), '${r['name']}'),
          if (st != null) line(t('Pregnancy', 'গর্ভকাল'), t('Week ${st['week']}, day ${st['day']} · due ${_day(r['due'])}', 'সপ্তাহ ${n(st['week'])}, দিন ${n(st['day'])} · সম্ভাব্য তারিখ ${_day(r['due'])}')),
          if (w?['last'] != null) line(t('Weight', 'ওজন'), t('${w!['last']} kg (start ${w['start'] ?? '–'}, gain ${w['gain'] ?? '–'})', '${n(w['last'])} কেজি (শুরু ${n(w['start'] ?? '–')}, বেড়েছে ${n(w['gain'] ?? '–')})')),
          if ((r['bp'] as List).isNotEmpty) line(t('Blood pressure', 'ব্লাড প্রেসার'), (r['bp'] as List).take(6).map((x) => '${x['sys']}/${x['dia']} (${_day(x['date'])})').join(', ')),
          if ((r['sugar'] as List).isNotEmpty) line(t('Blood sugar', 'ব্লাড সুগার'), (r['sugar'] as List).take(6).map((x) => '${x['mmol']} (${_day(x['date'])})').join(', ')),
          if ((r['kicks'] as List).any((x) => (x['count'] as num) > 0)) line(t('Movements', 'নড়াচড়া'), (r['kicks'] as List).map((x) => '${x['count']}').join(', ')),
          if ((r['symptoms'] as List).isNotEmpty) line(t('Felt this week', 'এ সপ্তাহে যা লেগেছে'), (r['symptoms'] as List).map((x) => x is Map ? lx(x['title'] ?? x) : '$x').toSet().join(', ')),
          for (final v in (r['visits'] as List)) line(t('Visit ${_day(v['date'])}', 'চেকআপ ${_day(v['date'])}'), [if (v['results']?['weight'] != null) '${v['results']['weight']} kg', if (v['results']?['sys'] != null) '${v['results']['sys']}/${v['results']['dia']}', if (v['results']?['hb'] != null) 'Hb ${v['results']['hb']}', if ('${v['results']?['notes'] ?? ''}'.isNotEmpty) '${v['results']['notes']}'].join(' · ')),
            line(t('Made on', 'তৈরির তারিখ'), longDate(DateTime.now())),
          ]))),
          gap12,
          Row(children: [
            Expanded(child: Btn(t('PDF (A4)', 'PDF (A4)'), icon: LucideIcons.fileText, onTap: () => sharePdf(key, 'dayscore-pregnancy-summary'))), gap8,
            Expanded(child: Btn(t('Picture', 'ছবি'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: () => sharePicture(key, 'dayscore-pregnancy-summary'))),
          ]),
        ])));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_p, (s) {
        final ds = context.ds, visits = (s['visits'] as List?) ?? const [], today = '${s['today']}';
        return Screen(back: true, title: t('Check-ups', 'চেকআপ'), actionIcon: LucideIcons.plus, onAction: () async {
          final d = await showDatePicker(context: context, initialDate: DateTime.now(), firstDate: DateTime.now().subtract(const Duration(days: 280)), lastDate: DateTime.now().add(const Duration(days: 300)));
          if (d != null && context.mounted) await _send(context, ref, () => ref.api.post('$_p/visits', {'date': _iso(d)}));
        }, children: [
          Tx(s['status'] == 'POSTPARTUM' ? t('Check-ups for you and the baby after birth.', 'প্রসবের পর আপনার ও বাচ্চার চেকআপ।') : t('WHO advises 8 check-ups in a pregnancy. The dates are a guide: follow your doctor\'s dates.', 'WHO গর্ভকালে ৮ বার চেকআপের পরামর্শ দেয়। তারিখগুলো ধারণা মাত্র: ডাক্তার যে তারিখ দেন সেটাই মানুন।'), (ty) => ty.bodyM, color: ds.text2, max: 4),
          if (s['status'] != 'POSTPARTUM') Btn(t('Summary card for the doctor', 'ডাক্তারের জন্য সারাংশ'), kind: BtnKind.secondary, icon: LucideIcons.fileText, onTap: () => _summary(context, ref)),
          Group([
            for (final v in visits) RowTile(v['kind'] == 'TD' ? t('Td vaccine, dose ${v['n']}', 'টিডি টিকা, ডোজ ${n(v['n'])}') : v['kind'] == 'PNC' ? t('Check-up after birth', 'প্রসবের পর চেকআপ') : (v['n'] as num) > 0 ? t('Check-up ${v['n']}', 'চেকআপ ${n(v['n'])}') : t('Extra visit', 'বাড়তি চেকআপ'),
                sub: '${_day(v['date'])}${v['week'] != null ? t(' · week ${v['week']}', ' · সপ্তাহ ${n(v['week'])}') : ''}', icon: v['doneAt'] != null ? LucideIcons.circleCheck : v['kind'] == 'TD' ? LucideIcons.syringe : LucideIcons.stethoscope, dim: v['doneAt'] != null,
                trailText: v['doneAt'] != null ? t('Done', 'হয়েছে') : '${v['date']}'.compareTo(today) < 0 ? t('Missed', 'বাদ পড়েছে') : null, trailColor: v['doneAt'] != null ? Ds.success : Ds.warning, chev: true, onTap: () => _open(context, ref, v as Map)),
          ]),
        ]);
      });
}

// ---- Guides: food check, exercise, danger signs ---------------------------------------------------------------------
class PregGuideScreen extends ConsumerStatefulWidget {
  const PregGuideScreen(this.kind, {super.key});
  final String kind;
  @override
  ConsumerState<PregGuideScreen> createState() => _GuideState();
}

class _GuideState extends ConsumerState<PregGuideScreen> {
  final q = TextEditingController();
  String find = '';
  Timer? wait;
  @override
  void dispose() { wait?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds, food = widget.kind == 'FOOD', danger = widget.kind.contains('DANGER');
    final title = food ? t('Can I eat this?', 'এটা কি খেতে পারি?') : widget.kind == 'EXERCISE' ? t('Safe exercise', 'নিরাপদ ব্যায়াম') : danger ? t('Danger signs', 'বিপদচিহ্ন') : t('Guide', 'গাইড');
    return Load('$_p/guide?kind=${widget.kind}${find.isEmpty ? '' : '&q=${Uri.encodeQueryComponent(find)}'}', (g) {
      final rows = (g['rows'] as List?) ?? const [];
      (String, Color, Color) tag(String? x) => x == 'AVOID' ? (t('Avoid', 'খাবেন না'), ds.dangerSoft, Ds.danger) : x == 'LIMIT' ? (t('A little', 'অল্প করে'), ds.warningSoft, Ds.warning) : (t('Good to eat', 'খেতে পারেন'), ds.successSoft, Ds.success);
      return Screen(back: true, title: title, children: [
        if (food) Field(t('Search a food', 'খাবার খুঁজুন'), q, hint: t('papaya, tea, fish…', 'পেঁপে, চা, মাছ…'), onChanged: (v) { wait?.cancel(); wait = Timer(const Duration(milliseconds: 500), () { if (mounted) setState(() => find = v.trim()); }); }),
        if (g['note'] != null) Tx(lx(g['note']), (ty) => ty.bodyS, color: ds.text2, max: 4),
        if (danger) Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('999')),
        if (rows.isEmpty) Empty(t('Nothing found', 'কিছু পাওয়া যায়নি'), t('Ask your doctor about this one.', 'এটি নিয়ে ডাক্তারকে জিজ্ঞেস করুন।'), icon: LucideIcons.search),
        for (final x in rows) Box(color: danger ? ds.dangerSoft : null, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Tx(lx(x['title']), (ty) => ty.titleS, max: 3)),
            if (food) Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: tag(x['tag'] as String?).$2, borderRadius: BorderRadius.circular(99)), child: Tx(tag(x['tag'] as String?).$1, (ty) => ty.caption, color: tag(x['tag'] as String?).$3)),
          ]),
          gap4, Tx(lx(x['body']), (ty) => ty.bodyM, max: 10), _source(context, x as Map),
        ])),
      ]);
    });
  }
}

// ---- Delivery plan --------------------------------------------------------------------------------------------------
class DeliveryPlanScreen extends ConsumerStatefulWidget {
  const DeliveryPlanScreen({super.key});
  @override
  ConsumerState<DeliveryPlanScreen> createState() => _PlanState();
}

class _PlanState extends ConsumerState<DeliveryPlanScreen> {
  final c = <String, TextEditingController>{};
  String group = '';
  bool filled = false, busy = false;
  TextEditingController f(String k) => c.putIfAbsent(k, TextEditingController.new);

  @override
  Widget build(BuildContext context) => Load(_p, (s) {
        final plan = (s['plan'] as Map?) ?? const {};
        if (!filled) { filled = true; for (final k in const ['facility', 'facilityPhone', 'mapUrl', 'transport', 'transportPhone', 'donor', 'donorPhone', 'documents', 'notes']) { f(k).text = '${plan[k] ?? ''}'; } f('budget').text = plan['budget'] == null ? '' : '${plan['budget']}'; group = '${plan['bloodGroup'] ?? ''}'; }
        return Screen(back: true, title: t('Delivery plan', 'প্রসবের প্রস্তুতি'), bottom: [Btn(t('Save', 'সেভ করুন'), busy: busy, onTap: () async {
          setState(() => busy = true);
          final r = await _send(context, ref, () => ref.api.put('$_p/plan', {for (final k in c.keys) if (k != 'budget') k: c[k]!.text.trim(), 'budget': _num(f('budget')), 'bloodGroup': group, 'calls': plan['calls'] ?? const []}));
          if (mounted) { setState(() => busy = false); if (r != null) { ref.invalidate(getProvider('$_p/labour')); toast(context, t('Saved', 'সেভ হয়েছে')); } }
        })], children: [
          Tx(t('Decide these before week 36. A planned birth at a facility is the safest for you and the baby.', '৩৬ সপ্তাহের আগেই এগুলো ঠিক করুন। পরিকল্পনা করে হাসপাতালে প্রসব আপনার ও বাচ্চার জন্য সবচেয়ে নিরাপদ।'), (ty) => ty.bodyM, color: context.ds.text2, max: 4),
          Field(t('Hospital or clinic', 'হাসপাতাল বা ক্লিনিক'), f('facility')),
          Field(t('Its phone number', 'সেখানকার ফোন নম্বর'), f('facilityPhone'), kb: TextInputType.phone),
          Field(t('Map link (optional)', 'ম্যাপের লিংক (ঐচ্ছিক)'), f('mapUrl'), hint: 'https://maps.app.goo.gl/…'),
          Field(t('Transport (who, what vehicle)', 'যানবাহন (কে, কোন গাড়ি)'), f('transport')),
          Field(t('Driver\'s phone', 'চালকের ফোন'), f('transportPhone'), kb: TextInputType.phone),
          Tx(t('Your blood group', 'আপনার রক্তের গ্রুপ'), (ty) => ty.label),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final g in const ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']) Pill(g, selected: group == g, onTap: () => setState(() => group = group == g ? '' : g))]),
          Field(t('Blood donor\'s name', 'রক্তদাতার নাম'), f('donor')),
          Field(t('Donor\'s phone', 'রক্তদাতার ফোন'), f('donorPhone'), kb: TextInputType.phone),
          Field(t('Money to keep ready (৳)', 'যত টাকা প্রস্তুত রাখবেন (৳)'), f('budget'), kb: TextInputType.number),
          if (_num(f('budget')) != null) Tx(t('A savings goal "Delivery cost" follows this amount.', '"প্রসবের খরচ" নামে একটি সঞ্চয় লক্ষ্য এই অঙ্ক ধরে চলবে।'), (ty) => ty.caption, color: context.ds.text2, max: 2),
          Field(t('Papers to carry', 'যে কাগজ সাথে নেবেন'), f('documents'), lines: 2),
          Field(t('Notes', 'নোট'), f('notes'), lines: 3),
          const BagList(),
        ]);
      });
}

// ---- Family ---------------------------------------------------------------------------------------------------------
class PregFamilyScreen extends ConsumerWidget {
  const PregFamilyScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_p, (s) {
        final ds = context.ds, fam = (s['family'] as List?) ?? const [], share = Map<String, dynamic>.from((s['share'] as Map?) ?? const {});
        Widget sw(String key, String title, String sub) => RowTile(title, sub: sub, trail: Switch(value: share[key] == true, onChanged: (v) => _send(context, ref, () => ref.api.patch(_p, {'share': {...share, key: v}}))));
        return Screen(back: true, title: t('Share with family', 'পরিবারের সাথে ভাগ'), actionIcon: LucideIcons.userPlus, onAction: () async {
          final name = TextEditingController();
          var role = 'HUSBAND';
          final body = await sheet<Map<String, dynamic>>(context, title: t('Invite a family member', 'পরিবারের একজনকে যুক্ত করুন'), (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Field(t('Name', 'নাম'), name, autofocus: true), gap12,
                Wrap(spacing: 8, children: [for (final x in const [('HUSBAND', 'Husband', 'স্বামী'), ('MOTHER', 'Mother', 'মা'), ('OTHER', 'Someone else', 'অন্য কেউ')]) Pill(t(x.$2, x.$3), selected: role == x.$1, onTap: () => set(() => role = x.$1))]), gap16,
                Btn(t('Make a code', 'কোড তৈরি করুন'), onTap: () { if (name.text.trim().isNotEmpty) Navigator.pop(c, {'name': name.text.trim(), 'role': role}); }),
              ])));
          if (body != null && context.mounted) await _send(context, ref, () => ref.api.post('$_p/family', body));
        }, children: [
          Tx(t('They open Profile → Pregnancy in their own DayScore and type the code. They see only what you switch on below, their own tasks, and the danger signs.', 'তাঁরা নিজেদের DayScore-এ প্রোফাইল → গর্ভকাল খুলে কোডটি লিখবেন। নিচে আপনি যা চালু রাখবেন শুধু সেটুকু, তাঁদের নিজেদের কাজ আর বিপদচিহ্ন দেখবেন।'), (ty) => ty.bodyM, color: ds.text2, max: 6),
          if (fam.isEmpty) Empty(t('No one invited yet', 'এখনো কাউকে যুক্ত করেননি'), t('Tap + to make a code for your husband or mother.', 'স্বামী বা মায়ের জন্য কোড বানাতে + চাপুন।'), icon: LucideIcons.users),
          if (fam.isNotEmpty) Group([
            for (final m in fam) RowTile('${m['name']}', sub: m['joined'] == true ? t('Joined', 'যুক্ত হয়েছেন') : t('Code ${m['code']} · tap to copy', 'কোড ${m['code']} · কপি করতে ট্যাপ'), icon: LucideIcons.userRound,
                trail: IconButton(icon: const Icon(LucideIcons.trash2, size: 18), onPressed: () async { if (await confirm(context, t('Remove ${m['name']}?', '${m['name']}-কে সরাবেন?'), t('They stop seeing your pregnancy.', 'তিনি আর আপনার গর্ভকালের কিছু দেখবেন না।'), t('Remove', 'সরান'), danger: true) && context.mounted) await _send(context, ref, () => ref.api.delete('$_p/family/${m['id']}')); }),
                onTap: () { Clipboard.setData(ClipboardData(text: '${m['code']}')); toast(context, t('Code copied', 'কোড কপি হয়েছে')); }),
          ]),
          Group([
            sw('week', t('Week and baby\'s size', 'সপ্তাহ ও বাচ্চার আকার'), t('Which week you are in and the due date', 'কোন সপ্তাহ চলছে আর সম্ভাব্য তারিখ')),
            sw('visits', t('Check-up dates', 'চেকআপের তারিখ'), t('So they can come with you', 'যাতে তাঁরা সাথে যেতে পারেন')),
            sw('tasks', t('Getting-ready tasks', 'প্রস্তুতির কাজ'), t('Transport, blood donor, money, bag', 'যানবাহন, রক্তদাতা, টাকা, ব্যাগ')),
            sw('logs', t('Weight and blood pressure', 'ওজন ও ব্লাড প্রেসার'), t('Off unless you choose to share', 'আপনি না চাইলে বন্ধ থাকে')),
            if (ref.on('pregnancy.familyAlerts')) sw('alerts', t('Messages on their phone', 'তাঁদের ফোনে খবর'), t('When it may be time for the hospital, when a check-up date is set, and when the baby is born. Nothing from your logs.', 'হাসপাতালে যাওয়ার সময় হলে, চেকআপের তারিখ ঠিক হলে, আর বাবু হলে। আপনার খাতার কিছু যায় না।')),
          ], title: t('What they can see', 'তাঁরা যা দেখতে পাবেন')),
        ]);
      });
}

/// The admin's picture for this week when there is one, otherwise the baby icon.
Widget _weekPic(BuildContext context, Map wk) {
  final ds = context.ds, key = wk['image'] as String?, icon = IconBadge(LucideIcons.baby, size: 40, bg: ds.surface, fg: ds.brand);
  if (key == null || key.isEmpty) return icon;
  return ClipRRect(borderRadius: BorderRadius.circular(18), child: CachedNetworkImage(imageUrl: mediaUrl(key), width: 84, height: 84, fit: BoxFit.cover, memCacheWidth: 252,
      fadeInDuration: const Duration(milliseconds: 150), placeholder: (_, _) => SizedBox(width: 84, height: 84, child: Center(child: icon)), errorWidget: (_, _, _) => icon));
}

// ---- After the birth ------------------------------------------------------------------------------------------------
class _After extends ConsumerWidget {
  const _After(this.s);
  final Map s;

  Future<void> _baby(BuildContext context, WidgetRef ref, Map<String, dynamic> body) async {
    await attempt(context, () => ref.api.post('$_p/baby/logs', body));
    ref.invalidate(getProvider(_p));
  }

  Future<void> _feed(BuildContext context, WidgetRef ref) async {
    var side = 'LEFT';
    final min = TextEditingController(), ml = TextEditingController();
    final body = await sheet<Map<String, dynamic>>(context, title: t('Feed', 'খাওয়ানো'), (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 8, runSpacing: 8, children: [for (final x in const [('LEFT', 'Left breast', 'বাম স্তন'), ('RIGHT', 'Right breast', 'ডান স্তন'), ('BOTH', 'Both', 'দুটোই'), ('BOTTLE', 'Bottle or cup', 'বোতল বা কাপ')]) Pill(t(x.$2, x.$3), selected: side == x.$1, onTap: () => set(() => side = x.$1))]), gap12,
          Field(t('Minutes (optional)', 'মিনিট (ঐচ্ছিক)'), min, kb: TextInputType.number),
          if (side == 'BOTTLE') ...[gap12, Field('ml', ml, kb: TextInputType.number)],
          gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, {'kind': 'FEED', 'side': side, if (_num(min) != null) 'minutes': _num(min), if (_num(ml) != null) 'ml': _num(ml)})),
        ])));
    if (body != null && context.mounted) await _baby(context, ref, body);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds, baby = s['baby'] as Map?, bt = s['babyToday'] as Map?, next = s['next'] as Map?, care = (s['care'] as List?) ?? const [], danger = (s['danger'] as List?) ?? const [];
    final babyOn = ref.on('pregnancy.baby') && baby != null && bt != null;
    Widget stat(String v, String label) => Expanded(child: Column(children: [Tx(v, (ty) => ty.titleL), Tx(label, (ty) => ty.caption, color: ds.text2, max: 2)]));
    return Screen(back: true, title: t('After the birth', 'প্রসবের পর'), actionIcon: LucideIcons.settings2, onRefresh: () async => ref.invalidate(getProvider(_p)), onAction: () async {
      if (await confirm(context, t('Turn this mode off?', 'এই মোড বন্ধ করবেন?'), t('The after-birth reminders stop. The baby\'s profile and logs stay.', 'প্রসব-পরবর্তী রিমাইন্ডার বন্ধ হবে। বাচ্চার প্রোফাইল ও খাতা থেকে যাবে।'), t('Turn off', 'বন্ধ করুন'), no: t('Keep it on', 'চালু থাকুক')) && context.mounted) await _send(context, ref, () => ref.api.post('$_p/end', {'erase': false}), features: true);
    }, children: [
      if (s['safety'] != null) RedFlagCard(s['safety'] as Map),
      Box(color: ds.primarySoft, child: Row(children: [
        IconBadge(LucideIcons.baby, size: 48, bg: ds.surface, fg: ds.brand), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Day ${s['days']} after birth', 'প্রসবের পর দিন ${n(s['days'])}'), (ty) => ty.titleL),
          Tx('${baby?['name'] ?? ''}'.isEmpty ? t('Rest when the baby rests. Ask for help with the house.', 'বাচ্চা ঘুমালে আপনিও বিশ্রাম নিন। ঘরের কাজে সাহায্য চান।') : t('${baby!['name']} · week ${s['weeks']}', '${baby['name']} · সপ্তাহ ${n(s['weeks'])}'), (ty) => ty.bodyS, color: ds.text2, max: 3),
        ])),
      ])),
      if (babyOn) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(t('Baby today', 'আজ বাচ্চা'), (ty) => ty.titleS), gap12,
        Row(children: [stat(n(bt['feeds']), t('feeds', 'বার খেয়েছে')), stat(n(bt['wet']), t('wet nappies', 'ভেজা ন্যাপি')), stat(n(bt['dirty']), t('dirty', 'পায়খানা')), stat(t('${(bt['sleepMin'] as num) ~/ 60}h ${(bt['sleepMin'] as num) % 60}m', '${n((bt['sleepMin'] as num) ~/ 60)}ঘ ${n((bt['sleepMin'] as num) % 60)}মি'), t('sleep', 'ঘুম'))]),
        if (bt['low'] == true) ...[gap12, Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: ds.warningSoft, borderRadius: BorderRadius.circular(14)), child: Tx(t('Fewer than 8 feeds or 6 wet nappies today. Offer the breast more often, and see a health worker if it stays low.', 'আজ ৮ বারের কম খেয়েছে বা ৬টির কম ন্যাপি ভিজেছে। আরও ঘন ঘন বুকের দুধ দিন; কম থাকলে স্বাস্থ্যকর্মী দেখান।'), (ty) => ty.bodyS, max: 5))],
        gap12,
        Row(children: [
          Expanded(child: Btn(t('Feed', 'খাওয়ানো'), kind: BtnKind.soft, onTap: () => _feed(context, ref))), gap8,
          Expanded(child: Btn(t('Nappy', 'ন্যাপি'), kind: BtnKind.soft, onTap: () async {
            final r = await sheet<Map<String, dynamic>>(context, title: t('Nappy', 'ন্যাপি'), (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Btn(t('Wet', 'ভেজা'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, {'kind': 'NAPPY', 'wet': true, 'dirty': false})), gap8,
                  Btn(t('Dirty', 'পায়খানা'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, {'kind': 'NAPPY', 'wet': false, 'dirty': true})), gap8,
                  Btn(t('Both', 'দুটোই'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, {'kind': 'NAPPY', 'wet': true, 'dirty': true})),
                ]));
            if (r != null && context.mounted) await _baby(context, ref, r);
          })), gap8,
          Expanded(child: Btn(bt['sleeping'] != null ? t('Woke up', 'জেগেছে') : t('Asleep', 'ঘুমিয়েছে'), kind: BtnKind.soft, onTap: () => _baby(context, ref, {'kind': 'SLEEP'}))),
        ]),
      ])),
      if (next != null && ref.on('pregnancy.visits')) Box(color: ds.infoSoft, onTap: () => context.push('$_p/visits'), child: Row(children: [const Icon(LucideIcons.stethoscope, color: Ds.info), gap12, Expanded(child: Tx(t('Check-up for you and the baby: ${_day(next['date'])}', 'আপনার ও বাচ্চার চেকআপ: ${_day(next['date'])}'), (ty) => ty.label, max: 2)), const Icon(LucideIcons.chevronRight, size: 18)])),
      Group([
        RowTile(t('How is your mood today?', 'আজ মন কেমন?'), icon: LucideIcons.smile, sub: t('Feeling low after birth is common and can be treated', 'প্রসবের পর মন খারাপ হওয়া স্বাভাবিক, এর চিকিৎসা আছে'), trailText: s['mood']?['today'] == null ? null : n(s['mood']['today']), chev: true, onTap: () => _mood(context, ref)),
        if (ref.on('pregnancy.visits')) RowTile(t('Check-ups after birth', 'প্রসবের পর চেকআপ'), icon: LucideIcons.calendarCheck, toneIndex: 2, chev: true, onTap: () => context.push('$_p/visits')),
        if (babyOn && ref.routeShown('/kids')) RowTile(t('Growth and vaccines', 'বৃদ্ধি ও টিকা'), icon: LucideIcons.chartLine, toneIndex: 1, chev: true, onTap: () => context.push('/kids')),
      ]),
      if (care.isNotEmpty) Sec(t('Looking after yourself', 'নিজের যত্ন')),
      for (final x in care) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(x['title']), (ty) => ty.titleS, max: 3), gap4, Tx(lx(x['body']), (ty) => ty.bodyM, max: 12), _source(context, x as Map)])),
      Box(color: ds.dangerSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [const Icon(LucideIcons.siren, size: 20, color: Ds.danger), gap8, Expanded(child: Tx(t('Go to hospital at once if', 'এসব হলে সাথে সাথে হাসপাতালে যান'), (ty) => ty.titleS, color: Ds.danger))]),
        for (final d in danger) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('• ${d['kind'] == 'NEWBORN_DANGER' ? t('Baby: ', 'বাচ্চা: ') : ''}${lx(d['title'])}', (ty) => ty.bodyM, max: 3)),
        gap12, Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('999')),
      ])),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Expanded(child: Tx(t('Planning the next pregnancy', 'পরের সন্তানের পরিকল্পনা'), (ty) => ty.titleS)), Switch(value: s['spacingOptIn'] == true, onChanged: (v) => _send(context, ref, () => ref.api.patch(_p, {'spacingOptIn': v})))]),
        Tx(t('Off by default. Turn on to read what doctors advise about spacing.', 'সাধারণত বন্ধ থাকে। বিরতি নিয়ে ডাক্তারদের পরামর্শ পড়তে চালু করুন।'), (ty) => ty.caption, color: ds.text2, max: 3),
        for (final x in (s['spacing'] as List?) ?? const []) Padding(padding: const EdgeInsets.only(top: 8), child: Tx(lx(x['body']), (ty) => ty.bodyM, max: 10)),
      ])),
    ]);
  }
}


// ---- Fasting in pregnancy (Part G: "fasting is the woman's and her doctor's decision, with a reviewed note and a
// missed-fast tracker if she chooses") ---------------------------------------------------------------------------------

String fastWord(Faith f) => f == Faith.islam ? t('Fasting (roza)', 'রোজা') : t('Fasts and vows', 'উপবাস ও ব্রত');

class PregFastingScreen extends ConsumerWidget {
  const PregFastingScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(_p, (s) {
        final ds = context.ds;
        final islam = ref.watch(lookProvider).faith == Faith.islam;
        final f = (s['fasting'] as Map?) ?? const {};
        final choice = f['choice'] as String?;
        final missed = [...((f['missed'] as List?) ?? const []).map((e) => '$e')]..sort();
        final notes = ((s['faith'] as List?) ?? const []).where((x) => '${x['id']}'.contains('fast') || '${lx(x['title'])}'.toLowerCase().contains('fast') || lx(x['title']).contains('রোজা') || lx(x['title']).contains('উপবাস')).toList();
        Future<void> save({String? c, List<String>? m}) async {
          if (await attempt(context, () => ref.api.patch(_p, {'fasting': {'choice': c ?? choice ?? 'ASK', 'missed': m ?? missed}}))) ref.invalidate(getProvider(_p));
        }
        Future<void> addDay() async {
          final now = DateTime.now();
          final d = await showDatePicker(context: context, initialDate: now, firstDate: now.subtract(const Duration(days: 300)), lastDate: now);
          if (d == null) return;
          final k = ymd(d);
          if (missed.contains(k)) { if (context.mounted) toast(context, t('That day is already on the list', 'ওই দিনটি আগে থেকেই তালিকায় আছে')); return; }
          if (missed.length >= 60) { if (context.mounted) toast(context, t('The list holds up to 60 days', 'তালিকায় সর্বোচ্চ ৬০ দিন রাখা যায়')); return; }
          await save(m: [...missed, k]);
        }
        const keys = ['FAST', 'NOT', 'ASK'];
        return Screen(back: true, title: fastWord(ref.watch(lookProvider).faith), children: [
          Tx(islam ? t('Fasting is your decision with your doctor. The app does not decide for you.', 'রোজা রাখা আপনার ও আপনার ডাক্তারের সিদ্ধান্ত। অ্যাপ আপনার হয়ে ঠিক করে না।')
              : t('A fast or a vow is your decision with your doctor. The app does not decide for you.', 'উপবাস বা ব্রত আপনার ও আপনার ডাক্তারের সিদ্ধান্ত। অ্যাপ আপনার হয়ে ঠিক করে না।'), (ty) => ty.bodyM, color: ds.text2),
          Tx(t('What have you decided for now?', 'এখন কী ঠিক করেছেন?'), (ty) => ty.label),
          Chips([islam ? t('I am fasting', 'রোজা রাখছি') : t('I am keeping fasts', 'উপবাস রাখছি'), islam ? t('Not fasting now', 'এখন রাখছি না') : t('Not now', 'এখন রাখছি না'), t('I will ask my doctor', 'ডাক্তারকে জিজ্ঞেস করব')],
              isOn: (i) => keys[i] == choice, onTap: (i) => save(c: keys[i])),
          if (choice == 'FAST') ...[
            gap16,
            NoteCard(t('Listen to your body', 'শরীরের কথা শুনুন'), t('If you feel unwell, the baby moves less than usual, or you notice any danger sign, stop the fast and contact your doctor or the nearest health centre.', 'অসুস্থ লাগলে, বাচ্চার নড়াচড়া স্বাভাবিকের চেয়ে কমে গেলে, বা কোনো বিপদচিহ্ন দেখলে ${islam ? 'রোজা' : 'উপবাস'} ভেঙে ডাক্তার বা কাছের স্বাস্থ্যকেন্দ্রে যোগাযোগ করুন।'),
                icon: LucideIcons.heartPulse, color: ds.warningSoft, foot: t('See the danger signs', 'বিপদচিহ্ন দেখুন'), onTap: () => context.push('$_p/guide?kind=DANGER')),
          ],
          if (choice == 'ASK') ...[gap16, NoteCard(t('For your next visit', 'পরের চেকআপের জন্য'), t('Ask whether fasting is safe for you this trimester, and what to do about your medicines and meal times.', 'এই সময়ে রোজা বা উপবাস আপনার জন্য নিরাপদ কি না, আর ওষুধ ও খাবারের সময় কীভাবে মিলাবেন, তা জিজ্ঞেস করুন।'), icon: LucideIcons.stethoscope, color: ds.infoSoft)],
          for (final x in notes) ...[gap12, NoteCard(lx(x['title']), lx(x['body']), icon: LucideIcons.moonStar, color: ds.primarySoft)],
          gap24,
          Row(children: [Expanded(child: Tx(islam ? t('Missed fasts', 'ছুটে যাওয়া রোজা') : t('Missed days', 'ছুটে যাওয়া দিন'), (ty) => ty.titleS)), Tx(t('${missed.length} days', '${n(missed.length)} দিন'), (ty) => ty.label, color: ds.brand)]),
          gap4, Tx(t('Only you see this list. Add a day you left, and take it off when you have made it up.', 'এই তালিকা শুধু আপনি দেখেন। যে দিনটি ছেড়েছেন সেটি যোগ করুন, আদায় হলে তুলে দিন।'), (ty) => ty.caption, color: ds.text2), gap12,
          if (missed.isEmpty) Tx(t('No days on the list.', 'তালিকায় কোনো দিন নেই।'), (ty) => ty.bodyS, color: ds.text2),
          for (final (i, d) in missed.indexed) RowTile(longDate(parseDay(d)!), icon: LucideIcons.calendar, toneIndex: i, trailText: t('Made up', 'আদায় হয়েছে'), trailColor: Ds.success, onTap: () async {
            if (await confirm(context, t('Made up this day?', 'এই দিনটি আদায় হয়েছে?'), t('It will be taken off the list.', 'এটি তালিকা থেকে উঠে যাবে।'), t('Yes, take it off', 'হ্যাঁ, তুলে দিন'))) await save(m: [...missed]..remove(d));
          }),
          gap12,
          Row(children: [
            Expanded(child: Btn(t('Add today', 'আজকের দিন যোগ'), kind: BtnKind.soft, onTap: missed.contains(ymd(DateTime.now())) ? null : () => save(m: [...missed, ymd(DateTime.now())]))), gap8,
            Expanded(child: Btn(t('Pick a date', 'তারিখ বেছে নিন'), kind: BtnKind.secondary, onTap: addDay)),
          ]),
        ]);
      });
}
