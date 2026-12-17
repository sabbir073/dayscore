import 'dart:async';
import 'dart:math' as math;

import 'package:adhan_dart/adhan_dart.dart';
import 'package:geolocator/geolocator.dart';

import '../core/p4.dart';
import 'package:flutter/services.dart';

import '../ui/compass.dart';
import '../ui/kit.dart';
import 'faith3.dart';
import '../ui/more.dart' show ReviewNote, shareCard;
import 'faith2.dart' show RamadanCard;
import 'home.dart' show logTask;
import 'faith_home.dart' show FaithWords;
import 'quran.dart' show QuranAudio;

const _prayerKeys = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
List<String> prayerNames() => [t('Fajr', 'ফজর'), t('Dhuhr', 'যোহর'), t('Asr', 'আসর'), t('Maghrib', 'মাগরিব'), t('Isha', 'এশা')];

/// Prayer times are worked out on the phone (no internet needed) from the place and method the backend gives.
List<DateTime> prayerTimes(Map cfg, Map<String, dynamic> settings, [DateTime? day]) {
  final method = (settings['prayerMethod'] ?? cfg['method'] ?? 'KARACHI').toString();
  final params = switch (method) {
    'MWL' => CalculationMethodParameters.muslimWorldLeague(), 'UMM_AL_QURA' => CalculationMethodParameters.ummAlQura(), 'EGYPT' => CalculationMethodParameters.egyptian(),
    'DUBAI' => CalculationMethodParameters.dubai(), 'SINGAPORE' => CalculationMethodParameters.singapore(), _ => CalculationMethodParameters.karachi(),
  };
  params.madhab = (settings['madhab'] ?? cfg['madhab']) == 'SHAFI' ? Madhab.shafi : Madhab.hanafi;
  final p = PrayerTimes(date: day ?? DateTime.now(), coordinates: Coordinates((cfg['lat'] as num).toDouble(), (cfg['lng'] as num).toDouble()), calculationParameters: params);
  return [p.fajr, p.dhuhr, p.asr, p.maghrib, p.isha].map((d) => d.toLocal()).toList();
}

class FaithScreen extends ConsumerWidget {
  const FaithScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) {
        final faith = ref.watch(lookProvider).faith;
        if (faith == Faith.general && f['layout'] != 'PRAYER_TIMES') return ReflectionBody(f as Map, tab: true);
        return FaithHub(f as Map);
      });
}

/// Figma F1C-F4C (Prayer & Worship / Puja & Rituals / Vandana & Meditation): the arch hero with the next prayer or ritual and a
/// live countdown, then "Today's routine" as a timeline, the counter button, and the faith tools below.
class FaithHub extends ConsumerStatefulWidget {
  const FaithHub(this.f, {super.key});
  final Map f;
  @override
  ConsumerState<FaithHub> createState() => _FaithHubState();
}

class _Step {
  _Step(this.at, this.title, this.sub, this.task);
  final DateTime at;
  final String title, sub;
  final Map? task;
  bool get done => task?['status'] == 'DONE';
}

class _FaithHubState extends ConsumerState<FaithHub> {
  Timer? timer;
  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); });
  }
  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final f = widget.f;
    final ds = context.ds;
    final faith = ref.watch(lookProvider).faith == Faith.general ? Faith.islam : ref.watch(lookProvider).faith;
    final pal = FaithPalette.of(faith);
    final words = FaithWords.of(faith);
    final inset = MediaQuery.paddingOf(context).top;
    final now = DateTime.now();
    final tasks = [for (final x in f['tasks'] as List) (x as Map)];
    DateTime at(Map x) {
      final p = (x['time'] ?? '23:59').toString().split(':');
      return DateTime(now.year, now.month, now.day, int.tryParse(p[0]) ?? 23, int.tryParse(p.length > 1 ? p[1] : '0') ?? 59);
    }

    // The day's steps: the five prayers (worked out on the phone) for Muslims, plus every other faith task, by time.
    final steps = <_Step>[];
    final used = <Map>{};
    DateTime? tomorrowFajr;
    if (f['layout'] == 'PRAYER_TIMES') {
      final times = prayerTimes(f['prayer'] as Map, ref.settings);
      final names = prayerNames();
      final rakat = [t('2 rakat fard', '২ রাকাত ফরজ'), t('4 rakat fard', '৪ রাকাত ফরজ'), t('4 rakat fard', '৪ রাকাত ফরজ'), t('3 rakat fard', '৩ রাকাত ফরজ'), t('4 rakat fard · witr', '৪ রাকাত ফরজ · বিতর')];
      for (var i = 0; i < 5; i++) {
        final task = tasks.where((x) => (x['title']?['en'] ?? '').toString().toLowerCase().startsWith(_prayerKeys[i].toLowerCase())).firstOrNull;
        if (task != null) used.add(task);
        steps.add(_Step(times[i], names[i], rakat[i], task));
      }
      if (times.every((x) => x.isBefore(now))) tomorrowFajr = prayerTimes(f['prayer'] as Map, ref.settings, now.add(const Duration(days: 1))).first;
    }
    for (final x in tasks) {
      if (!used.contains(x)) steps.add(_Step(at(x), lx(x['title']), x['minutes'] != null ? t('${x['minutes']} min', '${n(x['minutes'])} মিনিট') : '', x));
    }
    steps.sort((a, b) => a.at.compareTo(b.at));
    final doneN = steps.where((s) => s.done).length;
    final nextIdx = steps.indexWhere((s) => !s.done && s.at.isAfter(now.subtract(const Duration(minutes: 30))));
    final next = nextIdx < 0 ? null : steps[nextIdx];
    final target = next?.at ?? tomorrowFajr;
    final left = target?.difference(now);
    String hms(Duration d) => '${d.inHours}:${(d.inMinutes % 60).toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

    final title = switch (faith) { Faith.sanatan => t('Puja & rituals', 'পূজা ও আচার'), Faith.buddhist => t('Vandana & meditation', 'বন্দনা ও ধ্যান'), Faith.christian => t('Prayer & worship', 'প্রার্থনা ও উপাসনা'), _ => t('Prayer & worship', 'নামাজ ও ইবাদত') };
    Widget glass(IconData icon, VoidCallback onTap, String label) => Semantics(button: true, label: label, child: GestureDetector(onTap: onTap, child: Container(width: 40, height: 40,
        decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .12), border: Border.all(color: Colors.white.withValues(alpha: .22))),
        child: Icon(icon, size: 20, color: Colors.white))));
    TextStyle disp(double size, FontWeight w, Color c) => TextStyle(fontFamily: kDisplayFont, fontFamilyFallback: const [kBodyFont], fontSize: size, fontWeight: w, color: c, height: 1.2);
    TextStyle body(double size, FontWeight w, Color c) => TextStyle(fontFamily: kBodyFont, fontSize: size, fontWeight: w, color: c, height: 1.4);

    final hero = SizedBox(height: inset + 336, child: Stack(clipBehavior: Clip.none, children: [
      Positioned(left: 0, right: 0, top: 0, height: inset + 376, child: FaithBg(faith, alignment: Alignment.topCenter)),
      Positioned(top: inset + 8, left: 16, right: 16, child: Row(children: [
        glass(LucideIcons.chevronLeft, () => context.canPop() ? context.pop() : context.go('/home'), t('Back', 'ফিরে যান')),
        Expanded(child: Text(title, textAlign: TextAlign.center, style: disp(17, FontWeight.w700, Colors.white))),
        if (f['layout'] == 'PRAYER_TIMES') glass(LucideIcons.slidersHorizontal, () => context.push('/prayer-settings'), t('Prayer settings', 'নামাজের সেটিংস')) else const SizedBox(width: 40),
      ])),
      Positioned(top: inset + 68, left: 0, right: 0, child: Center(child: SizedBox(width: 208, height: 262, child: ArchWindow(faith: faith,
        child: Container(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [pal.primary.withValues(alpha: .9), pal.deep.withValues(alpha: .2)])),
          padding: const EdgeInsets.only(top: 38),
          child: Column(children: [
            Icon(faithSymbol(faith), size: 30, color: pal.accent), const SizedBox(height: 14),
            Text(next == null && tomorrowFajr == null ? t('ALL DONE TODAY', 'আজকের সব সম্পন্ন') : words.next, style: disp(12.5, FontWeight.w600, Colors.white.withValues(alpha: .8)).copyWith(letterSpacing: .75)),
            Text(next?.title ?? (tomorrowFajr != null ? prayerNames()[0] : '✓'), textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: disp(34, FontWeight.w800, Colors.white)),
            if (target != null) Text(clockOf(target), style: disp(22, FontWeight.w700, pal.accent)),
            const SizedBox(height: 6),
            if (left != null && !left.isNegative) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), color: Colors.white.withValues(alpha: .14), border: Border.all(color: Colors.white.withValues(alpha: .25))),
                child: Text(t('${hms(left)} left', '${n(hms(left))} বাকি'), style: body(12, FontWeight.w500, Colors.white))),
          ]),
        ),
      )))),
      Positioned(right: 10, top: inset + 218, width: 104, height: 104, child: const IgnorePointer(child: Companion(mood: 'wave', size: 104, portrait: true))),
    ]));

    final sheet = Container(
      decoration: BoxDecoration(color: ds.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(32)), boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: .12), blurRadius: 30, offset: const Offset(0, -10))]),
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 24),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(t('Today’s routine', 'আজকের রুটিন'), style: disp(20, FontWeight.w700, ds.text))),
          Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(999)),
              child: Text(t('$doneN/${steps.length} done', '${n(doneN)}/${n(steps.length)} সম্পন্ন'), style: disp(13, FontWeight.w600, ds.dark ? ds.text : pal.deep))),
        ]),
        const SizedBox(height: 10),
        if (steps.isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Text(t('No practice planned today. Add one from Plan.', 'আজ কোনো আচার ঠিক করা নেই। প্ল্যান থেকে যোগ করুন।'), style: body(14, FontWeight.w400, ds.text2))),
        for (final (i, s) in steps.indexed) IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(width: 48, child: Center(child: Text(clockOf(s.at).replaceAll(RegExp(r'\s?(AM|PM|am|pm)$'), ''), textAlign: TextAlign.right, style: disp(12.5, FontWeight.w600, i == nextIdx ? ds.brand : ds.disabled)))),
          const SizedBox(width: 12),
          SizedBox(width: 26, child: Stack(alignment: Alignment.center, children: [
            Column(children: [
              Expanded(child: Container(width: 2, color: i == 0 ? Colors.transparent : (s.done || i <= nextIdx) && steps[i - 1].done ? ds.brand : ds.border)),
              Expanded(child: Container(width: 2, color: i == steps.length - 1 ? Colors.transparent : s.done && (steps[i + 1].done || i + 1 == nextIdx) ? ds.brand : ds.border)),
            ]),
            if (s.done) Container(width: 26, height: 26, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.brand), child: const Icon(LucideIcons.check, size: 14, color: Colors.white))
            else if (i == nextIdx) Container(width: 26, height: 26, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.surface, border: Border.all(color: pal.accent, width: 3), boxShadow: [BoxShadow(color: pal.accent.withValues(alpha: .35), blurRadius: 10)]),
                child: Center(child: Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: pal.accent))))
            else Container(width: 26, height: 26, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.muted)),
          ])),
          const SizedBox(width: 12),
          Expanded(child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: s.task == null ? null : () async { await logTask(ref, s.task!['id'], s.done ? 'PENDING' : 'DONE'); ref.reload(['/faith/today', '/home']); },
            child: Container(
              margin: const EdgeInsets.symmetric(vertical: 2), padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
              decoration: BoxDecoration(color: i == nextIdx ? ds.primarySoft : null, borderRadius: BorderRadius.circular(16)),
              child: Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(s.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: disp(15, FontWeight.w600, s.done ? ds.disabled : ds.text)),
                  if (s.sub.isNotEmpty) Text(s.sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: body(12, FontWeight.w400, ds.disabled)),
                ])),
                if (s.done) Text(t('Done', 'সম্পন্ন'), style: body(12, FontWeight.w600, ds.brand))
                else if (i == nextIdx && s.task != null) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: ds.brand, borderRadius: BorderRadius.circular(999)),
                    child: Text(t('Mark done', 'হয়েছে'), style: body(12, FontWeight.w600, Colors.white))),
              ]),
            ),
          )),
        ])),
        const SizedBox(height: 14),
        GestureDetector(onTap: () => context.push('/dhikr'), child: Container(height: 52, width: double.infinity,
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), gradient: LinearGradient(colors: [pal.primary, pal.deep])),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            Icon(faithSymbol(faith), size: 20, color: pal.accent), const SizedBox(width: 10),
            Text(t('Start ${words.tool.toLowerCase()}', '${words.tool} গণনা শুরু করুন'), style: disp(15.5, FontWeight.w700, Colors.white)),
          ]))),
      ]),
    );

    final daily = f['daily'] as Map?;
    final guides = f['guides'] as List;
    final islam = f['layout'] == 'PRAYER_TIMES';
    final tools = [
      if (islam) ...[(LucideIcons.bookOpenText, t('Quran', 'কুরআন'), '/quran'), (LucideIcons.calendarCheck, t('Reading plans', 'পড়ার পরিকল্পনা'), '/reading-plans'),
        (LucideIcons.graduationCap, t('Learn to pray', 'নামাজ শিখুন'), '/routines?type=PRAYER'), (LucideIcons.bookHeart, t('Dua book', 'দোয়ার বই'), '/dua-book'),
        (LucideIcons.scrollText, t('Hadith', 'হাদিস'), '/hadith'), (LucideIcons.compass, t('Qibla', 'কিবলা'), '/qibla'), (LucideIcons.heart, t('Duas', 'দোয়া'), '/duas')],
      if (const {'HINDUISM', 'CHRISTIANITY', 'BUDDHISM'}.contains(f['religionCode']) && ref.routeShown('/reading-plans')) (LucideIcons.calendarCheck, t('Reading plans', 'পড়ার পরিকল্পনা'), '/reading-plans'),
      (LucideIcons.circleDot, words.tool, '/dhikr'), (LucideIcons.sparkles, t('Days ahead', 'সামনের দিন'), '/festivals'), (LucideIcons.lightbulb, t('Learning library', 'শেখার লাইব্রেরি'), '/faith/learn'),
      if (ref.routeShown('/stories')) (LucideIcons.bookHeart, t('Good people', 'ভালো মানুষ'), '/stories'), (LucideIcons.bookOpen, t('Today’s message', 'আজকের বাণী'), '/verse'), (LucideIcons.notebookPen, t('Daily lesson', 'দিনের পাঠ'), '/faith/lesson/today'),
      if (islam && ref.on('faith.quran.audio')) (LucideIcons.headphones, t('Listen', 'শুনুন'), '/quran/listen/1'),
      if (islam && ref.routeShown('/hajj-umrah')) (LucideIcons.mapPin, t('Hajj & Umrah', 'হজ ও উমরাহ'), '/hajj-umrah'), if (islam && ref.routeShown('/qada')) (LucideIcons.history, t('Qada prayers', 'কাজা নামাজ'), '/qada'),
      if (guides.isNotEmpty) (LucideIcons.graduationCap, lx(guides.first['title']), '/guide/${guides.first['id']}'), (LucideIcons.leaf, t('Reflection', 'ভাবনা'), '/reflection'),
    ];
    return Scaffold(backgroundColor: ds.surface, body: RefreshIndicator(
      onRefresh: () => ref.refresh(getProvider('/faith/today').future), edgeOffset: inset,
      child: ListView(padding: EdgeInsets.zero, children: [
        hero,
        sheet,
        Container(color: ds.surface, padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (daily != null) Box(color: ds.primarySoft, onTap: () => context.push('/verse'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TODAY’S MESSAGE', 'আজকের বাণী'), (ty) => ty.caption, color: ds.brand), gap8,
            Tx(lx(daily['body']), (ty) => ty.bodyL.copyWith(fontStyle: FontStyle.italic)), gap8,
            Tx(daily['reference'] ?? '', (ty) => ty.caption, color: ds.brand),
          ])),
          gap16,
          if (islam) ...[const RamadanCard(), if (ref.on('faith.qadaPrayer')) ...[gap16, const QadaCard()], gap16],
          Grid2([
            for (final (i, x) in tools.indexed)
              Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push(x.$3), child: Row(children: [IconBadge(x.$1, size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8, Expanded(child: Tx(x.$2, (ty) => ty.label, max: 2))])),
          ]),
        ])),
      ]),
    ));
  }
}

/// The Faith page for people of any belief (and for those who prefer not to say): a quiet thought and simple practices.
class ReflectionBody extends ConsumerWidget {
  const ReflectionBody(this.f, {super.key, this.tab = false});
  final Map f;
  final bool tab;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final daily = f['daily'] as Map?;
    final religions = (ref.watch(configProvider).value?['religions'] as List?) ?? const [];
    final current = f['religionCode'];
    final practice = [
      (LucideIcons.heart, t('Gratitude', 'কৃতজ্ঞতা'), t('Write 3 things you are thankful for', 'যে ৩টি বিষয়ে কৃতজ্ঞ তা লিখুন'), '/note'),
      (LucideIcons.moon, t('Quiet time', 'নীরব সময়'), t('5 minutes of silence or prayer', '৫ মিনিট নীরবতা বা প্রার্থনা'), '/mind'),
      (LucideIcons.bookOpen, t('Reading', 'পড়া'), t('A page from a book that matters to you', 'প্রিয় কোনো বই থেকে এক পৃষ্ঠা'), '/verse'),
      (LucideIcons.sparkles, t('Kind act', 'ভালো কাজ'), t('One small good thing today', 'আজ একটি ছোট ভালো কাজ'), '/task/new'),
    ];
    return Screen(back: !tab, title: t('Reflection', 'ভাবনা'), sub: tab ? t('A quiet moment for your day', 'আপনার দিনের জন্য একটি শান্ত মুহূর্ত') : null, children: [
      if (daily != null) NoteCard(t('Today’s thought', 'আজকের ভাবনা'), lx(daily['body']), foot: [lx(daily['thought']), daily['reference'] ?? ''].where((x) => x.isNotEmpty).join('\n')),
      Sec(t('Your practice', 'আপনার চর্চা')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (i, p) in practice.indexed) RowTile(p.$2, icon: p.$1, toneIndex: i, sub: p.$3, chev: true, onTap: () => context.push(p.$4)),
      ])),
      Sec(t('Your tradition', 'আপনার ধর্মবিশ্বাস')),
      Chips([for (final r in religions) lx(r['name'])], isOn: (i) => religions[i]['code'] == (current ?? 'NONE'), onTap: (i) async {
        if (religions[i]['code'] == current) return;
        if (await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'profile': {'religionCode': religions[i]['code']}})) && context.mounted) afterFaithChange(context, ref);
      }),
      Tx(t('Changing this updates daily moments, festivals and readings across the app. Plan items and programs of the previous faith are hidden, not deleted, and come back if you switch back.', 'এটি বদলালে অ্যাপজুড়ে প্রতিদিনের মুহূর্ত, উৎসব ও পাঠ বদলে যাবে। আগের ধর্মের প্ল্যান ও প্রোগ্রাম লুকানো থাকবে, মুছে যাবে না; আবার আগের ধর্মে ফিরলে ফিরে আসবে।'), (ty) => ty.caption, color: ds.text2),
    ]);
  }
}

class ReflectionScreen extends ConsumerWidget {
  const ReflectionScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) => ReflectionBody(f as Map));
}

class QiblaScreen extends ConsumerStatefulWidget {
  const QiblaScreen({super.key});
  @override
  ConsumerState<QiblaScreen> createState() => _QiblaState();
}

/// Live Qibla compass: the dial turns with the phone so N always points to true north and the arrow always points
/// to the Qibla. Without a compass (web, some tablets) the fixed dial is shown as before.
class _QiblaState extends ConsumerState<QiblaScreen> {
  StreamSubscription<Heading>? _sub;
  Heading? _h;
  String? _at;
  bool _aligned = false;

  void _listen(double lat, double lng) {
    final at = '$lat,$lng';
    if (_at == at) return;
    _at = at;
    _sub?.cancel();
    _sub = trueHeading(lat, lng).listen((h) {
      if (!mounted) return;
      setState(() => _h = h);
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Load('/faith/today', (f) {
        final ds = context.ds;
        final cfg = (f['prayer'] as Map?) ?? const {'lat': 23.8103, 'lng': 90.4125, 'city': 'Dhaka'};
        final lat = (cfg['lat'] as num).toDouble(), lng = (cfg['lng'] as num).toDouble();
        _listen(lat, lng);
        final deg = Qibla.qibla(Coordinates(lat, lng));
        final h = _h;
        final dir = [t('North', 'উত্তর'), t('North-east', 'উত্তর-পূর্ব'), t('East', 'পূর্ব'), t('South-east', 'দক্ষিণ-পূর্ব'), t('South', 'দক্ষিণ'), t('South-west', 'দক্ষিণ-পশ্চিম'), t('West', 'পশ্চিম'), t('North-west', 'উত্তর-পশ্চিম')][((deg + 22.5) % 360) ~/ 45];
        // Live: the whole dial turns by -heading, so N sits on real north and the arrow on the real Qibla.
        final dial = h == null ? 0.0 : -h.deg * math.pi / 180;
        final off = h == null ? null : angleDiff(deg, h.deg);
        final aligned = off != null && off.abs() <= 4;
        if (aligned && !_aligned) HapticFeedback.mediumImpact();
        _aligned = aligned;
        final turn = off == null ? null : off > 0 ? t('Turn right ${n(off.round())}°', 'ডানে ${n(off.round())}° ঘুরুন') : t('Turn left ${n((-off).round())}°', 'বামে ${n((-off).round())}° ঘুরুন');
        return Screen(back: true, title: t('Qibla direction', 'কিবলার দিক'), children: [
          Center(child: SizedBox.square(dimension: 240, child: Stack(alignment: Alignment.center, children: [
            Container(decoration: BoxDecoration(color: ds.surface, shape: BoxShape.circle, border: Border.all(color: aligned ? ds.accent : ds.primarySoft, width: 10))),
            Container(width: 150, height: 150, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle)),
            Transform.rotate(angle: dial, child: Stack(alignment: Alignment.center, children: [
              for (final (l, a) in [('N', Alignment.topCenter), ('E', Alignment.centerRight), ('S', Alignment.bottomCenter), ('W', Alignment.centerLeft)]) Align(alignment: a, child: Padding(padding: const EdgeInsets.all(16), child: Transform.rotate(angle: -dial, child: Tx(l, (ty) => ty.label, color: l == 'N' && h != null ? ds.brand : ds.text2)))),
              Transform.rotate(angle: deg * math.pi / 180, child: SizedBox(width: 28, height: 190, child: Column(children: [CustomPaint(size: const Size(28, 95), painter: _Needle(ds.accent)), const SizedBox(height: 95)]))),
            ])),
            Container(width: 20, height: 20, decoration: BoxDecoration(color: ds.accent, shape: BoxShape.circle)),
          ]))),
          Big('${n(deg.round())}°', sub: '$dir · ${cfg['city']}'),
          if (h != null) Center(child: SoftPill(aligned ? t('You are facing the Qibla', 'আপনি কিবলার দিকে মুখ করে আছেন') : turn!, icon: aligned ? LucideIcons.circleCheck : LucideIcons.navigation, bg: aligned ? ds.accentSoft : ds.muted, fg: aligned ? ds.accentStrong : ds.text2)),
          if (h?.poor == true) NoteCard('', t('The compass needs calibrating: move the phone in a figure 8 a few times, away from metal and magnets.', 'কম্পাস ঠিক করতে ফোনটি কয়েকবার ৮-এর মতো ঘোরান, ধাতু ও চুম্বক থেকে দূরে রাখুন।'), color: ds.warningSoft),
          NoteCard('', h != null
              ? t('Hold the phone flat. The dial turns with you: N always points north and the arrow points to the Qibla. Face the way the arrow points.', 'ফোনটি সমান করে ধরুন। ডায়াল আপনার সাথে ঘোরে: N সবসময় উত্তর দেখায় আর তীর কিবলার দিক দেখায়। তীরের দিকে মুখ করুন।')
              : t('The arrow shows the Qibla measured from north. Turn so that the top of the dial (N) points north, then face where the arrow points.', 'তীরটি উত্তর দিক থেকে মাপা কিবলার দিক দেখায়। ডায়ালের উপরের দিক (N) উত্তরে রাখুন, তারপর তীরের দিকে মুখ করুন।'), color: ds.infoSoft),
        ]);
      });
}

class _Needle extends CustomPainter {
  _Needle(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size s) => canvas.drawPath(Path()..moveTo(s.width / 2, 0)..lineTo(s.width, s.height)..lineTo(0, s.height)..close(), Paint()..color = color);
  @override
  bool shouldRepaint(_Needle o) => o.color != color;
}

class DuasScreen extends ConsumerStatefulWidget {
  const DuasScreen({super.key});
  @override
  ConsumerState<DuasScreen> createState() => _DuasState();
}

class _DuasState extends ConsumerState<DuasScreen> {
  String? cat;
  @override
  Widget build(BuildContext context) => Load('/faith/content?type=DUA', (rows) {
        final ds = context.ds;
        final all = rows as List;
        final cats = <String>[for (final d in all) if (d['category'] != null) d['category'] as String].toSet().toList();
        String cn(String c) => switch (c) { 'MORNING' => t('Morning', 'সকাল'), 'EVENING' => t('Evening', 'সন্ধ্যা'), 'FOOD' => t('Food', 'খাবার'), 'TRAVEL' => t('Travel', 'ভ্রমণ'), 'SLEEP' => t('Sleep', 'ঘুম'), _ => c };
        final list = all.where((d) => cat == null || d['category'] == cat).toList();
        return Screen(back: true, title: t('Duas', 'দোয়া'), children: [
          Tx(t('Short prayers for every part of the day.', 'দিনের প্রতিটি সময়ের জন্য ছোট ছোট দোয়া।'), (ty) => ty.bodyM, color: ds.text2),
          Chips([t('All', 'সব'), for (final c in cats) cn(c)], isOn: (i) => i == 0 ? cat == null : cats[i - 1] == cat, onTap: (i) => setState(() => cat = i == 0 ? null : cats[i - 1])),
          const Img('tasbih', h: 120),
          if (all.any((d) => d['reviewedById'] == null)) const ReviewNote(faith: true),
          if (list.isEmpty) Empty(t('Nothing here yet', 'এখানে এখনো কিছু নেই'), t('More will be added after review.', 'পর্যালোচনার পর আরও যোগ হবে।')),
          for (final d in list) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(d['title']), (ty) => ty.titleS), gap8,
            Tx(lx(d['body']), (ty) => ty.bodyL),
            if (lx(d['thought']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(lx(d['thought']), (ty) => ty.bodyM, color: ds.text2)),
            gap8, Tx([if (d['category'] != null) cn(d['category']), d['reference'] ?? ''].where((x) => x.toString().isNotEmpty).join(' · '), (ty) => ty.caption, color: ds.text2),
          ])),
        ]);
      });
}

class PrayerSettingsScreen extends ConsumerWidget {
  const PrayerSettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) {
        final cfg = (f['prayer'] as Map?) ?? const {'lat': 23.8103, 'lng': 90.4125, 'city': 'Dhaka', 'method': 'KARACHI', 'madhab': 'HANAFI'};
        final set = ref.settings;
        final times = prayerTimes(cfg, set);
        final names = prayerNames();
        const methods = {'KARACHI': ('University of Islamic Sciences, Karachi', 'ইসলামিক সায়েন্সেস বিশ্ববিদ্যালয়, করাচি'), 'MWL': ('Muslim World League', 'মুসলিম ওয়ার্ল্ড লীগ'), 'UMM_AL_QURA': ('Umm al-Qura, Makkah', 'উম্মুল কুরা, মক্কা'), 'EGYPT': ('Egyptian General Authority', 'মিশরীয় কর্তৃপক্ষ')};
        final method = (set['prayerMethod'] ?? cfg['method'] ?? 'KARACHI').toString();
        final madhab = (set['madhab'] ?? cfg['madhab'] ?? 'HANAFI').toString();
        final off = ((set['prayerRemindersOff'] as List?) ?? const []).cast<String>();
        Future<void> reschedule() async { try { await PrayerAlerts.schedule(ref); } catch (_) {} }
        Future<void> choose(String key, Map<String, String> options, String current) => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
              for (final e in options.entries) RowTile(e.value, trail: RadioDot(e.key == current), onTap: () async { await ref.setSetting(key, e.key); if (c.mounted) Navigator.pop(c); reschedule(); }),
            ]));
        return Load('/me/prayer-alerts', (al) {
          final pr = (al['prayers'] as Map).cast<String, dynamic>();
          final sounds = (al['sounds'] as List).cast<Map>();
          final offsets = (al['offsets'] as List).map((e) => num0(e).toInt()).toList();
          final extra = (al['extra'] as Map).cast<String, dynamic>();
          Future<void> put(Map<String, dynamic> body) async {
            if (await attempt(context, () => ref.api.put('/me/prayer-alerts', body))) { ref.reload(['/me/prayer-alerts', '/home', '/today']); reschedule(); }
          }
          String modeName(String m) => switch (m) { 'VIBRATE' => t('Vibrate', 'কম্পন'), 'SILENT' => t('Silent', 'নীরব'), _ => t('Sound', 'শব্দ') };
          String soundName(String id) => lx(sounds.firstWhere((s) => s['id'] == id, orElse: () => {'title': {'en': id, 'bn': id}})['title']);
          String offName(int o) => o == 0 ? t('On time', 'ঠিক সময়ে') : o < 0 ? t('${-o} min before', '${n(-o)} মিনিট আগে') : t('$o min after', '${n(o)} মিনিট পরে');
          Future<void> edit(int i) {
            final k = _prayerKeys[i].toLowerCase();
            final p = (pr[k] as Map?) ?? const {};
            return sheet(context, (c) => StatefulBuilder(builder: (c, setS) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Tx(names[i], (ty) => ty.titleL), gap12,
                  Tx(t('Alert', 'সতর্কতা'), (ty) => ty.titleS), gap8,
                  Chips([for (final m in (al['modes'] as List)) modeName('$m')], isOn: (x) => x == (al['modes'] as List).indexOf(p['mode'] ?? 'SOUND'), onTap: (x) { Navigator.pop(c); put({'prayers': {k: {'mode': (al['modes'] as List)[x]}}}); }),
                  gap16, Tx(t('Sound', 'শব্দ'), (ty) => ty.titleS), gap8,
                  Chips([for (final s in sounds) lx(s['title'])], isOn: (x) => sounds[x]['id'] == (p['sound'] ?? 'adhan'), onTap: (x) { Navigator.pop(c); put({'prayers': {k: {'sound': sounds[x]['id']}}}); }),
                  gap16, Tx(t('When', 'কখন'), (ty) => ty.titleS), gap8,
                  Chips([for (final o in offsets) offName(o)], isOn: (x) => offsets[x] == num0(p['offset']).toInt(), onTap: (x) { Navigator.pop(c); put({'prayers': {k: {'offset': offsets[x]}}}); }),
                ])));
          }
          final religions = (ref.watch(configProvider).value?['religions'] as List?) ?? const [];
          final relName = lx((religions.cast<Map>().where((r) => r['code'] == f['religionCode']).firstOrNull ?? const {})['name']);
          final goal = num0(set['dhikrGoal'] ?? 33).toInt();
          return Screen(back: true, title: t('Faith settings', 'ধর্মীয় সেটিংস'), children: [
            Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(t('Faith and method', 'ধর্ম ও পদ্ধতি'), (ty) => ty.caption, color: context.ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              RowTile(t('Faith', 'ধর্ম'), icon: LucideIcons.bookOpen, trailText: relName, chev: true, onTap: () => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
                for (final r in religions) RowTile(lx(r['name']), trail: RadioDot(r['code'] == f['religionCode']), onTap: () async {
                  Navigator.pop(c);
                  if (r['code'] == f['religionCode']) return;
                  if (await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'profile': {'religionCode': r['code']}})) && context.mounted) afterFaithChange(context, ref);
                }),
              ]))),
              RowTile(t('Calculation method', 'হিসাবের পদ্ধতি'), icon: LucideIcons.calendar, sub: t(methods[method]?.$1 ?? method, methods[method]?.$2 ?? method), chev: true, onTap: () => choose('prayerMethod', {for (final e in methods.entries) e.key: t(e.value.$1, e.value.$2)}, method)),
              RowTile(t('Asr method', 'আসরের পদ্ধতি'), icon: LucideIcons.moon, toneIndex: 3, sub: madhab == 'SHAFI' ? t('Shafi', 'শাফেয়ী') : t('Hanafi', 'হানাফী'), chev: true, onTap: () => choose('madhab', {'HANAFI': t('Hanafi', 'হানাফী'), 'SHAFI': t('Shafi', 'শাফেয়ী')}, madhab)),
              RowTile(t('Location', 'অবস্থান'), icon: LucideIcons.house, toneIndex: 1, sub: '${cfg['city']}, ${t('Bangladesh', 'বাংলাদেশ')}', chev: true, onTap: () => pickPrayerPlace(context, ref).then((_) => reschedule())),
            ])),
            Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(t('Reminders', 'মনে করানো'), (ty) => ty.caption, color: context.ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              RowTile(t('Daily lesson', 'দিনের পাঠ'), icon: LucideIcons.sparkles, sub: t('Morning reminder', 'সকালে মনে করানো'), trail: Sw(set['lessonReminder'] != false, onChanged: (v) => ref.setSetting('lessonReminder', v))),
            ])),
            Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(t('Dhikr goal', 'জিকির লক্ষ্য'), (ty) => ty.caption, color: context.ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              RowTile(t('Daily dhikr', 'দৈনিক জিকির'), icon: LucideIcons.target, trailText: t('$goal times', '${n(goal)} বার'), chev: true,
                  onTap: () => choose('dhikrGoal', {for (final g in const [33, 99, 100, 300, 500]) '$g': t('$g times', '${n(g)} বার')}, '$goal')),
            ])),
            Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(t('Adhan and alerts', 'আযান ও সতর্কতা'), (ty) => ty.caption, color: context.ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (var i = 0; i < 5; i++) () {
                final k = _prayerKeys[i].toLowerCase();
                final p = (pr[k] as Map?) ?? const {};
                final on = !off.contains(_prayerKeys[i]);
                return RowTile(names[i], icon: (p['mode'] ?? 'SOUND') == 'SOUND' ? LucideIcons.bellRing : (p['mode'] == 'VIBRATE' ? LucideIcons.vibrate : LucideIcons.bellOff),
                    sub: '${clockOf(times[i])} · ${on ? '${modeName('${p['mode'] ?? 'SOUND'}')}${(p['mode'] ?? 'SOUND') == 'SOUND' ? ' (${soundName('${p['sound'] ?? 'adhan'}')})' : ''} · ${offName(num0(p['offset']).toInt())}' : t('Off', 'বন্ধ')}',
                    onTap: on ? () => edit(i) : null,
                    trail: Sw(on, onChanged: (v) async { await ref.setSetting('prayerRemindersOff', v ? (off.toList()..remove(_prayerKeys[i])) : [...off, _prayerKeys[i]]); reschedule(); }));
              }(),
            ])),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              RowTile(t('Answer the adhan', 'আযানের জবাব'), icon: LucideIcons.mic, sub: t('Tapping the alert opens the words to repeat and the dua after the adhan', 'সতর্কতায় ট্যাপ করলে আযানের জবাব ও পরের দোয়া খুলবে'), trail: Sw(al['adhanAnswer'] != false, onChanged: (v) => put({'adhanAnswer': v}))),
              RowTile(t('Allow alerts', 'সতর্কতার অনুমতি'), icon: LucideIcons.bell, sub: t('So the adhan plays on time, even when the phone is idle', 'যাতে ফোন অলস থাকলেও আযান ঠিক সময়ে বাজে'), chev: true, onTap: () async { await PrayerAlerts.ask(); await reschedule(); if (context.mounted) toast(context, t('Alerts set for the next 7 days', 'আগামী ৭ দিনের সতর্কতা ঠিক হয়েছে')); }),
            ])),
            Padding(padding: const EdgeInsets.only(left: 4, bottom: 0), child: Tx(t('Extra prayers', 'অতিরিক্ত নামাজ'), (ty) => ty.caption, color: context.ds.text2)),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (k, en, bn, en2, bn2) in const [('tahajjud', 'Tahajjud', 'তাহাজ্জুদ', 'Last third of the night', 'রাতের শেষ তৃতীয়াংশে'), ('ishraq', 'Ishraq', 'ইশরাক', 'About 15 minutes after sunrise', 'সূর্যোদয়ের প্রায় ১৫ মিনিট পরে'), ('duha', 'Duha', 'চাশত (দুহা)', 'Mid-morning, before Dhuhr', 'সকাল, যোহরের আগে')])
                RowTile(t(en, bn), icon: LucideIcons.sparkles, sub: t('$en2 · adds a task to your day', '$bn2 · দিনে একটি কাজ যোগ হবে'), trail: Sw(extra[k] == true, onChanged: (v) => put({'extra': {k: v}}))),
            ])),
            CompanionTip(t('You can turn the faith module off at any time. You decide how it counts in your score.', 'ধর্মীয় মডিউল যেকোনো সময় বন্ধ করা যায়। স্কোরে প্রভাব আপনিই ঠিক করবেন।')),
          ]);
        });
      });
}

/// Figma F1D-F4D "Today's message": the reading inside a large arch on the faith background, with the Arabic ayah and recitation
/// for Muslims (Quran ayah of the day), a thought for today, bookmark, share and "Read done" with a reading streak.
class VerseScreen extends ConsumerWidget {
  const VerseScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) {
        final d = f['daily'] as Map?;
        final islam = f['layout'] == 'PRAYER_TIMES';
        final quranOn = islam && ref.on('faith.quran.reader');
        // The page opens the same message the Home and Faith cards show: today's reading, with its Arabic and audio
        // when it is a Qur'an verse ("Qur'an 94:5"). Only without a reading does it fall back to the ayah of the day.
        final refM = RegExp(r'(\d{1,3})\s*:\s*(\d{1,3})').firstMatch('${d?['reference'] ?? ''}');
        final quranRef = d != null && refM != null && RegExp(r'qur|কুরআন|কোরআন', caseSensitive: false).hasMatch('${d['reference']}') ? (int.parse(refM[1]!), int.parse(refM[2]!)) : null;
        final q = quranOn && d == null ? ref.watch(getProvider('/quran/today')).value as Map? : null;
        final surahRows = quranOn && quranRef != null && quranRef.$1 >= 1 && quranRef.$1 <= 114 ? ((ref.watch(getProvider('/quran/surahs/${quranRef.$1}?words=0')).value as Map?)?['ayahs'] as List?) : null;
        final ayah = (q?['ayah'] as Map?) ?? surahRows?.cast<Map>().where((a) => a['ayah'] == quranRef!.$2).firstOrNull;
        if (d == null && ayah == null) return Screen(back: true, title: t('Today’s message', 'আজকের বাণী'), children: [Empty(t('Nothing for today', 'আজ কিছু নেই'), t('Please come back tomorrow.', 'আগামীকাল আবার দেখুন।'))]);
        final faith = ref.watch(lookProvider).faith == Faith.general ? (islam ? Faith.islam : Faith.general) : ref.watch(lookProvider).faith;
        final pal = FaithPalette.of(faith);
        final now = DateTime.now();
        final dayNo = now.difference(DateTime(now.year)).inDays + 1;

        // Text: the Quran ayah of the day (Arabic + translation) for Muslims, else the reviewed daily reading.
        String? arabic;
        String body, reference;
        if (ayah != null) {
          final tr = (ayah['translations'] as List? ?? const []).cast<Map>();
          body = (tr.where((x) => x['language'] == (Lang.bn ? 'bn' : 'en')).firstOrNull ?? tr.firstOrNull)?['text']?.toString() ?? '';
          arabic = ayah['arabic']?.toString();
          final surahs = ref.watch(getProvider('/quran/surahs')).value as List?;
          final sMeta = surahs?.cast<Map>().where((x) => x['number'] == ayah['surah']).firstOrNull;
          final sName = sMeta == null ? '' : lx(sMeta['name']);
          reference = sName.isEmpty ? t('Quran ${ayah['surah']}:${ayah['ayah']}', 'কুরআন ${n(ayah['surah'])}:${n(ayah['ayah'])}') : t('Surah $sName · ayah ${ayah['ayah']}', 'সূরা $sName · আয়াত ${n(ayah['ayah'])}');
        } else {
          final both = d!['body'] is Map ? d['body'] as Map : {'en': d['body'], 'bn': d['body']};
          body = lx(both);
          reference = (d['reference'] ?? '').toString();
        }
        final thought = lx(q?['note']).isNotEmpty ? lx(q?['note']) : lx(d?['thought']);
        final read = (f['read'] as Map?) ?? const {};
        final cfg = quranOn && ref.on('faith.quran.audio') ? ref.watch(getProvider('/quran/config')).value as Map? : null;
        final reciters = (cfg?['reciters'] as List?)?.cast<Map>() ?? const [];
        final reciter = reciters.where((r) => r['isDefault'] == true).firstOrNull ?? reciters.firstOrNull;

        TextStyle disp(double size, FontWeight w, Color c, {double h = 1.2}) => TextStyle(fontFamily: kDisplayFont, fontFamilyFallback: const [kBodyFont], fontSize: size, fontWeight: w, color: c, height: h);
        TextStyle body2(double size, FontWeight w, Color c, {double h = 1.45}) => TextStyle(fontFamily: kBodyFont, fontSize: size, fontWeight: w, color: c, height: h);
        Widget glass(IconData icon, VoidCallback onTap, String label, {double size = 40}) => Semantics(button: true, label: label, child: GestureDetector(onTap: onTap,
            child: Container(width: size, height: size, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .12), border: Border.all(color: Colors.white.withValues(alpha: .22))),
                child: Icon(icon, size: 20, color: Colors.white))));
        final shareText = [?arabic, body, if (reference.isNotEmpty) '— $reference'].join('\n');
        void share() => shareCard(context, ref, ayah != null ? 'AYAH' : 'VERSE', {'text': body, 'reference': reference, if (ayah != null) 'key': ayah['key']}, shareText);
        final cream = Color.lerp(Colors.white, pal.soft, .45)!;

        final arch = SizedBox(width: double.infinity, height: 520, child: Stack(clipBehavior: Clip.none, children: [
          Positioned.fill(child: ArchWindow(faith: faith, fill: cream, child: Padding(padding: const EdgeInsets.fromLTRB(20, 64, 20, 0), child: SingleChildScrollView(padding: const EdgeInsets.only(bottom: 96), child: Column(children: [
            Container(width: 54, height: 54, decoration: BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [pal.primary, pal.deep]),
                boxShadow: [BoxShadow(color: pal.deep.withValues(alpha: .25), blurRadius: 14, offset: const Offset(0, 6))]), child: Icon(faithSymbol(faith), size: 28, color: pal.accent)),
            const SizedBox(height: 14),
            if (reference.isNotEmpty) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5), decoration: BoxDecoration(color: pal.primary.withValues(alpha: .1), borderRadius: BorderRadius.circular(999)),
                child: Text(reference, textAlign: TextAlign.center, style: body2(12, FontWeight.w600, pal.primary))),
            if (arabic != null) ...[const SizedBox(height: 14), Text(arabic, textAlign: TextAlign.center, textDirection: TextDirection.rtl, style: TextStyle(fontSize: arabic.length > 90 ? 24 : 30, height: 1.7, color: pal.deep))],
            const SizedBox(height: 14),
            Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 54, height: 1.2, color: pal.accent), const SizedBox(width: 10), Icon(faithSymbol(faith), size: 14, color: pal.accent), const SizedBox(width: 10), Container(width: 54, height: 1.2, color: pal.accent)]),
            const SizedBox(height: 14),
            Text(body, textAlign: TextAlign.center, style: body2(arabic == null ? (body.length > 160 ? 18 : 22) : (body.length > 120 ? 16 : 20), FontWeight.w500, Color.lerp(pal.deep, pal.primary, .3)!, h: 1.5)),
            if (thought.isNotEmpty) ...[const SizedBox(height: 14), Container(width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(color: pal.primary.withValues(alpha: .07), borderRadius: BorderRadius.circular(16)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(t('A THOUGHT FOR TODAY', 'আজকের ভাবনা'), style: disp(11.5, FontWeight.w600, pal.primary).copyWith(letterSpacing: .69)),
                  const SizedBox(height: 2),
                  Text(thought, style: body2(13, FontWeight.w400, const Color(0xFF3A3946))),
                ]))],
          ]))))),
          Positioned(left: -10, bottom: -30, width: 118, height: 118, child: const IgnorePointer(child: Companion(mood: 'wave', size: 118, portrait: true))),
        ]));

        final audio = reciter == null || ayah == null ? null : ListenableBuilder(listenable: QuranAudio.I, builder: (context, _) {
          final on = QuranAudio.I.playing && QuranAudio.I.current == (ayah['surah'] as int, ayah['ayah'] as int);
          return Container(height: 56, padding: const EdgeInsets.fromLTRB(6, 6, 16, 6),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), color: Colors.white.withValues(alpha: .1), border: Border.all(color: Colors.white.withValues(alpha: .2))),
            child: Row(children: [
              GestureDetector(onTap: () => on ? QuranAudio.I.stop() : QuranAudio.I.play(ref, [(ayah['surah'] as int, ayah['ayah'] as int)], 0, pattern: reciter['baseUrl']),
                child: Container(width: 44, height: 44, decoration: BoxDecoration(shape: BoxShape.circle, color: pal.accent), child: Icon(on ? LucideIcons.square : LucideIcons.play, size: 18, color: pal.deep))),
              const SizedBox(width: 12),
              Expanded(child: LayoutBuilder(builder: (c, box) {
                const hs = <double>[8, 14, 20, 12, 24, 18, 10, 22, 16, 26, 12, 18, 8, 20, 14, 24, 10, 16, 12, 8, 18, 22, 10, 14, 8, 12];
                final count = (box.maxWidth / 6).floor().clamp(0, hs.length);
                return Row(children: [for (var i = 0; i < count; i++) Padding(padding: const EdgeInsets.only(right: 3), child: Container(width: 3, height: hs[i], decoration: BoxDecoration(borderRadius: BorderRadius.circular(2), color: i < 9 || on ? pal.accent : Colors.white.withValues(alpha: .45))))]);
              })),
              Text(lx(reciter['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: disp(12, FontWeight.w600, Colors.white.withValues(alpha: .8))),
            ]));
        });

        final done = read['today'] == true;
        return Scaffold(backgroundColor: pal.deep, body: Stack(children: [
          Positioned.fill(child: FaithBg(faith, alignment: Alignment.topCenter)),
          SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 20), children: [
            Row(children: [
              glass(LucideIcons.x, () => context.canPop() ? context.pop() : context.go('/home'), t('Close', 'বন্ধ')),
              Expanded(child: Column(children: [
                Text(t('Today’s message', 'আজকের বাণী'), style: disp(17, FontWeight.w700, Colors.white)),
                Text(t('${dayName(now)} · day $dayNo', '${dayName(now)} · দিন ${n(dayNo)}'), style: body2(11.5, FontWeight.w400, Colors.white.withValues(alpha: .65))),
              ])),
              if (ref.on('growth.shareCards')) glass(LucideIcons.share2, share, t('Share', 'শেয়ার')) else const SizedBox(width: 40),
            ]),
            const SizedBox(height: 18),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: arch),
            const SizedBox(height: 26),
            ?audio,
            if (audio != null) const SizedBox(height: 16),
            Row(children: [
              if (ayah != null && ref.on('faith.quran.bookmarks')) ...[glass(LucideIcons.bookmark, () async {
                await attempt(context, () => ref.api.post('/quran/bookmarks', {'surah': ayah['surah'], 'ayah': ayah['ayah']}));
                ref.reload(['/quran/bookmarks']);
                if (context.mounted) toast(context, t('Bookmarked', 'বুকমার্ক করা হয়েছে'));
              }, t('Bookmark', 'বুকমার্ক'), size: 52), const SizedBox(width: 10)],
              if (ref.on('growth.shareCards')) ...[glass(LucideIcons.share2, share, t('Share', 'শেয়ার'), size: 52), const SizedBox(width: 10)],
              Expanded(child: GestureDetector(onTap: done ? null : () async {
                final ok = await attempt(context, () => ref.api.post('/faith/read'));
                if (ok) ref.reload(['/faith/today']);
              }, child: Container(height: 52, decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), color: done ? Colors.white.withValues(alpha: .16) : pal.accent),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Icon(LucideIcons.check, size: 18, color: done ? Colors.white : pal.deep), const SizedBox(width: 8),
                  Text(done ? t('Read today', 'আজ পড়া হয়েছে') : t('Read done', 'পড়া শেষ'), style: disp(16, FontWeight.w700, done ? Colors.white : pal.deep)),
                ])))),
            ]),
            const SizedBox(height: 14),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(LucideIcons.flame, size: 14, color: pal.accent), const SizedBox(width: 6),
              Text(t('Reading streak · ${read['streak'] ?? 0} days', 'পাঠের ধারা · ${n(read['streak'] ?? 0)} দিন'), style: body2(12.5, FontWeight.w500, Colors.white.withValues(alpha: .75))),
            ]),
            const SizedBox(height: 10),
            Center(child: Text(t('Every text shows its source and is checked by a reviewer.', 'প্রতিটি লেখার সূত্র দেওয়া আছে এবং একজন পর্যালোচক তা যাচাই করেন।'), textAlign: TextAlign.center, style: body2(11, FontWeight.w400, Colors.white.withValues(alpha: .55)))),
          ])),
        ]));
      });
}


/// Prayer settings → Location: the phone's own location, or one of the 64 district towns. Prayer times, qibla and the
/// day plan follow it (before, every place used Dhaka's times).
Future<void> pickPrayerPlace(BuildContext context, WidgetRef ref) async {
  final places = (await ref.api.get('/faith/places') as List).cast<Map>();
  if (!context.mounted) return;
  final q = ValueNotifier('');
  final search = TextEditingController();
  Future<void> done() async { ref.reload(['/faith/today', '/home', '/today']); }
  await sheet(context, (c) => SizedBox(height: MediaQuery.sizeOf(c).height * .75, child: Column(children: [
    RowTile(t('Use my location', 'আমার অবস্থান ব্যবহার করুন'), icon: LucideIcons.locateFixed, sub: t('Asked once; only the town-level position is kept.', 'একবার অনুমতি চাওয়া হবে; শুধু এলাকার অবস্থান রাখা হয়।'), onTap: () async {
      try {
        var p = await Geolocator.checkPermission();
        if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
        if (p == LocationPermission.denied || p == LocationPermission.deniedForever) throw t('Location permission is off.', 'অবস্থানের অনুমতি বন্ধ আছে।');
        final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, timeLimit: Duration(seconds: 20)));
        double r(double v) => (v * 100).round() / 100; // about 1 km: enough for prayer times
        await ref.read(authProvider.notifier).saveSettings({'lat': r(pos.latitude), 'lng': r(pos.longitude), 'placeName': t('My location', 'আমার অবস্থান')});
        await done();
        if (c.mounted) Navigator.pop(c);
      } catch (e) {
        if (c.mounted) toast(c, '$e'.replaceFirst('Exception: ', ''), kind: ToastKind.error);
      }
    }),
    Padding(padding: const EdgeInsets.fromLTRB(4, 8, 4, 8), child: Field(t('District', 'জেলা'), search, hint: t('Search a district', 'জেলা খুঁজুন'), onChanged: (v) => q.value = v.trim().toLowerCase())),
    Expanded(child: ValueListenableBuilder<String>(valueListenable: q, builder: (c2, s, _) {
      final rows = places.where((p) => s.isEmpty || '${p['en']} ${p['bn']}'.toLowerCase().contains(s)).toList();
      return ListView(children: [for (final p in rows) RowTile(lx({'en': p['en'], 'bn': p['bn']}), onTap: () async {
        await ref.read(authProvider.notifier).saveSettings({'lat': null, 'lng': null, 'placeName': null});
        await attempt(c2, () => ref.read(authProvider.notifier).saveProfile({'profile': {'city': p['en']}}));
        await done();
        if (c.mounted) Navigator.pop(c);
      })]);
    })),
  ])));
  q.dispose();
  search.dispose();
}

/// After a faith change the server hides the old faith's plan items and programs (kept, not deleted).
/// Everything on screen is read again so only the new faith shows, and the person can add new items from the plan builder.
void afterFaithChange(BuildContext context, WidgetRef ref) {
  ref.invalidate(getProvider);
  ref.read(featuresProvider.notifier).load();
  toast(context, t('Faith changed. Items of your previous faith are hidden (not deleted). Add new ones from Plan.', 'ধর্ম বদলানো হয়েছে। আগের ধর্মের কাজগুলো লুকানো হয়েছে (মুছে ফেলা হয়নি)। প্ল্যান থেকে নতুন কাজ যোগ করুন।'), kind: ToastKind.success);
}
