import 'dart:math' as math;

import 'package:adhan_dart/adhan_dart.dart';

import '../core/p4.dart';
import '../ui/kit.dart';
import 'faith3.dart';
import '../ui/more.dart' show ReviewNote;
import 'faith2.dart' show RamadanCard;
import 'home.dart' show logTask;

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
        if (f['layout'] != 'PRAYER_TIMES') return ReflectionBody(f as Map, tab: true);
        final ds = context.ds;
        final cfg = f['prayer'] as Map;
        final times = prayerTimes(cfg, ref.settings);
        final names = prayerNames();
        final now = DateTime.now();
        var next = times.indexWhere((x) => x.isAfter(now));
        final tomorrow = next < 0;
        final nextTime = tomorrow ? prayerTimes(cfg, ref.settings, now.add(const Duration(days: 1))).first : times[next];
        if (tomorrow) next = 0;
        final mins = nextTime.difference(now).inMinutes;
        final inText = mins >= 60 ? t('in ${mins ~/ 60} h ${mins % 60} min', '${n(mins ~/ 60)} ঘণ্টা ${n(mins % 60)} মিনিট পরে') : t('in $mins minutes', '${n(mins)} মিনিট পরে');
        final tasks = f['tasks'] as List;
        Map? taskFor(int i) => tasks.where((x) => (x['title']?['en'] ?? '').toString().toLowerCase().startsWith(_prayerKeys[i].toLowerCase())).firstOrNull;
        final daily = f['daily'] as Map?;
        final guides = f['guides'] as List;
        return Screen(over: '${cfg['city']} · ${longDate(now)}', title: t('Faith', 'ধর্ম'), onRefresh: () => ref.refresh(getProvider('/faith/today').future), children: [
          Box(color: ds.primary, pad: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('NEXT PRAYER', 'পরবর্তী নামাজ'), (ty) => ty.caption, color: Colors.white70), gap4,
            Tx(names[next], (ty) => ty.display, color: Colors.white), gap4,
            Tx('${clockOf(nextTime)} · $inText', (ty) => ty.bodyL, color: Colors.white),
          ])),
          Box(pad: const EdgeInsets.all(8), child: Column(children: [
            for (var i = 0; i < 5; i++) () {
              final task = taskFor(i);
              final done = task?['status'] == 'DONE';
              final isNext = !tomorrow && i == next;
              return Container(decoration: BoxDecoration(color: isNext ? ds.primarySoft : null, borderRadius: BorderRadius.circular(12)), child: InkWell(
                borderRadius: BorderRadius.circular(12), onTap: task == null ? null : () async { await logTask(ref, task['id'], done ? 'PENDING' : 'DONE'); ref.reload(['/faith/today']); },
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10), child: Row(children: [
                  CheckDot(done), gap12,
                  Expanded(child: Tx(names[i], (ty) => isNext ? ty.titleS : ty.bodyL)),
                  Tx(clockOf(times[i]), (ty) => ty.label, color: isNext ? ds.brand : ds.text2),
                ])),
              ));
            }(),
          ])),
          if (daily != null) Box(color: ds.muted, onTap: () => context.push('/verse'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TODAY’S REMINDER', 'আজকের স্মরণ'), (ty) => ty.caption, color: ds.text2), gap8,
            Tx(lx(daily['body']), (ty) => ty.bodyL), gap8,
            Tx(daily['reference'] ?? '', (ty) => ty.caption, color: ds.brand),
          ])),
          const RamadanCard(),
          if (ref.on('faith.qadaPrayer')) const QadaCard(),
          Grid2([
            for (final (i, x) in [(LucideIcons.bookOpenText, t('Quran', 'কুরআন'), '/quran'), (LucideIcons.calendarCheck, t('Reading plans', 'পড়ার পরিকল্পনা'), '/reading-plans'), (LucideIcons.circleDot, t('Dhikr counter', 'জিকির কাউন্টার'), '/dhikr'),
              (LucideIcons.graduationCap, t('Learn to pray', 'নামাজ শিখুন'), '/routines?type=PRAYER'), (LucideIcons.bookHeart, t('Dua book', 'দোয়ার বই'), '/dua-book'), (LucideIcons.sparkles, t('Days ahead', 'সামনের দিন'), '/festivals'),
              (LucideIcons.scrollText, t('Hadith', 'হাদিস'), '/hadith'), (LucideIcons.lightbulb, t('Learn', 'শিখুন'), '/faith/learn'),
              (LucideIcons.compass, t('Qibla', 'কিবলা'), '/qibla'), (LucideIcons.heart, t('Duas', 'দোয়া'), '/duas'), (LucideIcons.bookOpen, t('Daily verse', 'আজকের আয়াত'), '/verse'),
              if (ref.routeShown('/hajj-umrah')) (LucideIcons.mapPin, t('Hajj & Umrah', 'হজ ও উমরাহ'), '/hajj-umrah'), if (ref.routeShown('/qada')) (LucideIcons.history, t('Qada prayers', 'কাজা নামাজ'), '/qada'),
              if (guides.isNotEmpty) (LucideIcons.graduationCap, lx(guides.first['title']), '/guide/${guides.first['id']}'), (LucideIcons.settings, t('Prayer settings', 'নামাজের সেটিংস'), '/prayer-settings'), (LucideIcons.leaf, t('Reflection', 'ভাবনা'), '/reflection')].indexed)
              Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push(x.$3), child: Row(children: [IconBadge(x.$1, size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8, Expanded(child: Tx(x.$2, (ty) => ty.label, max: 2))])),
          ]),
        ]);
      });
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
        await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'profile': {'religionCode': religions[i]['code']}}));
        ref.reload(['/faith/today', '/faith/content', '/home']);
      }),
      Tx(t('Changing this updates daily moments, festivals and readings across the app.', 'এটি বদলালে অ্যাপজুড়ে প্রতিদিনের মুহূর্ত, উৎসব ও পাঠ বদলে যাবে।'), (ty) => ty.caption, color: ds.text2),
    ]);
  }
}

class ReflectionScreen extends ConsumerWidget {
  const ReflectionScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) => ReflectionBody(f as Map));
}

class QiblaScreen extends ConsumerWidget {
  const QiblaScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) {
        final ds = context.ds;
        final cfg = (f['prayer'] as Map?) ?? const {'lat': 23.8103, 'lng': 90.4125, 'city': 'Dhaka'};
        final deg = Qibla.qibla(Coordinates((cfg['lat'] as num).toDouble(), (cfg['lng'] as num).toDouble()));
        final dir = [t('North', 'উত্তর'), t('North-east', 'উত্তর-পূর্ব'), t('East', 'পূর্ব'), t('South-east', 'দক্ষিণ-পূর্ব'), t('South', 'দক্ষিণ'), t('South-west', 'দক্ষিণ-পশ্চিম'), t('West', 'পশ্চিম'), t('North-west', 'উত্তর-পশ্চিম')][((deg + 22.5) % 360) ~/ 45];
        return Screen(back: true, title: t('Qibla direction', 'কিবলার দিক'), children: [
          Center(child: SizedBox.square(dimension: 240, child: Stack(alignment: Alignment.center, children: [
            Container(decoration: BoxDecoration(color: ds.surface, shape: BoxShape.circle, border: Border.all(color: ds.primarySoft, width: 10))),
            Container(width: 150, height: 150, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle)),
            for (final (l, a) in [('N', Alignment.topCenter), ('E', Alignment.centerRight), ('S', Alignment.bottomCenter), ('W', Alignment.centerLeft)]) Align(alignment: a, child: Padding(padding: const EdgeInsets.all(16), child: Tx(l, (ty) => ty.label, color: ds.text2))),
            Transform.rotate(angle: deg * math.pi / 180, child: SizedBox(width: 28, height: 190, child: Column(children: [CustomPaint(size: const Size(28, 95), painter: _Needle(ds.accent)), const SizedBox(height: 95)]))),
            Container(width: 20, height: 20, decoration: BoxDecoration(color: ds.accent, shape: BoxShape.circle)),
          ]))),
          Big('${n(deg.round())}°', sub: '$dir · ${cfg['city']}'),
          NoteCard('', t('The arrow shows the Qibla measured from north. Turn so that the top of the dial (N) points north, then face where the arrow points.', 'তীরটি উত্তর দিক থেকে মাপা কিবলার দিক দেখায়। ডায়ালের উপরের দিক (N) উত্তরে রাখুন, তারপর তীরের দিকে মুখ করুন।'), color: ds.infoSoft),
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
          return Screen(back: true, title: t('Prayer settings', 'নামাজের সেটিংস'), children: [
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              RowTile(t('Calculation method', 'হিসাবের পদ্ধতি'), icon: LucideIcons.calendar, sub: t(methods[method]?.$1 ?? method, methods[method]?.$2 ?? method), chev: true, onTap: () => choose('prayerMethod', {for (final e in methods.entries) e.key: t(e.value.$1, e.value.$2)}, method)),
              RowTile(t('Asr method', 'আসরের পদ্ধতি'), icon: LucideIcons.moon, toneIndex: 3, sub: madhab == 'SHAFI' ? t('Shafi', 'শাফেয়ী') : t('Hanafi', 'হানাফী'), chev: true, onTap: () => choose('madhab', {'HANAFI': t('Hanafi', 'হানাফী'), 'SHAFI': t('Shafi', 'শাফেয়ী')}, madhab)),
              RowTile(t('Location', 'অবস্থান'), icon: LucideIcons.house, toneIndex: 1, sub: '${cfg['city']}, ${t('Bangladesh', 'বাংলাদেশ')}'),
            ])),
            Sec(t('Adhan and alerts', 'আযান ও সতর্কতা')),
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
            Sec(t('Extra prayers', 'অতিরিক্ত নামাজ')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (k, en, bn, en2, bn2) in const [('tahajjud', 'Tahajjud', 'তাহাজ্জুদ', 'Last third of the night', 'রাতের শেষ তৃতীয়াংশে'), ('ishraq', 'Ishraq', 'ইশরাক', 'About 15 minutes after sunrise', 'সূর্যোদয়ের প্রায় ১৫ মিনিট পরে'), ('duha', 'Duha', 'চাশত (দুহা)', 'Mid-morning, before Dhuhr', 'সকাল, যোহরের আগে')])
                RowTile(t(en, bn), icon: LucideIcons.sparkles, sub: t('$en2 · adds a task to your day', '$bn2 · দিনে একটি কাজ যোগ হবে'), trail: Sw(extra[k] == true, onChanged: (v) => put({'extra': {k: v}}))),
            ])),
          ]);
        });
      });
}

class VerseScreen extends ConsumerWidget {
  const VerseScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/today', (f) {
        final ds = context.ds;
        final d = f['daily'] as Map?;
        final set = ref.settings;
        if (d == null) return Screen(back: true, title: t('Daily reading', 'আজকের পাঠ'), children: [Empty(t('Nothing for today', 'আজ কিছু নেই'), t('Please come back tomorrow.', 'আগামীকাল আবার দেখুন।'))]);
        final both = d['body'] is Map ? d['body'] as Map : {'en': d['body'], 'bn': d['body']};
        return Screen(back: true, title: f['layout'] == 'PRAYER_TIMES' ? t('Daily verse', 'আজকের আয়াত') : t('Daily reading', 'আজকের পাঠ'), children: [
          const Img('quran', h: 150),
          Box(child: Column(children: [
            Tx('${both['en']}', (ty) => ty.titleM, align: TextAlign.center), gap12,
            Tx('${both['bn']}', (ty) => ty.bodyL, color: ds.text2, align: TextAlign.center), gap12,
            Tx(d['reference'] ?? '', (ty) => ty.caption, color: ds.brand),
          ])),
          if (lx(d['thought']).isNotEmpty) NoteCard(t('A thought for today', 'আজকের ভাবনা'), lx(d['thought'])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(t('A verse every morning', 'প্রতিদিন সকালে একটি আয়াত'), icon: LucideIcons.bell, sub: clock(set['verseAt'] ?? '07:00'), trail: Sw(set['verseReminder'] == true, onChanged: (v) => ref.setSetting('verseReminder', v)))),
          Tx(t('Every text shows its reference and is checked by a second reviewer.', 'প্রতিটি লেখার সূত্র দেওয়া আছে এবং দ্বিতীয় একজন পর্যালোচক তা যাচাই করেন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}

class GuideScreen extends ConsumerStatefulWidget {
  const GuideScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<GuideScreen> createState() => _GuideState();
}

class _GuideState extends ConsumerState<GuideScreen> {
  int i = 0;
  @override
  Widget build(BuildContext context) => Load('/faith/content/${widget.id}', (g) {
        final ds = context.ds;
        final steps = (g['steps'] as List?) ?? const [];
        if (steps.isEmpty) return Screen(back: true, title: lx(g['title']), children: [NoteCard(lx(g['title']), lx(g['body']))]);
        final s = steps[i] as Map;
        return Screen(back: true, title: t('${lx(g['title'])} · ${i + 1} of ${steps.length}', '${lx(g['title'])} · ${n(i + 1)} / ${n(steps.length)}'), bottom: [
          Btn(i + 1 < steps.length ? t('Next step', 'পরের ধাপ') : t('Finish', 'শেষ'), onTap: () => i + 1 < steps.length ? setState(() => i++) : context.pop()),
          if (i > 0) Btn(t('Back', 'পেছনে'), kind: BtnKind.secondary, onTap: () => setState(() => i--)),
        ], children: [
          StepBar(i + 1, steps.length),
          Img(g['imageKey'], h: 150),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(s['title']), (ty) => ty.titleL), gap8, Tx(lx(s['body']), (ty) => ty.bodyL, color: ds.text2)]),
          Tx(t('Source: ${g['reference'] ?? ''}. Every step shows its reference and is checked by a second reviewer.', 'সূত্র: ${g['reference'] ?? ''}। প্রতিটি ধাপের সূত্র দেওয়া আছে এবং দ্বিতীয় একজন পর্যালোচক তা যাচাই করেন।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}
