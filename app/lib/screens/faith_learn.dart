import 'dart:async';

import '../ui/kit.dart';
import '../ui/more.dart' show ReviewNote;
import 'quran.dart' show QuranAudio, qSurahsProvider;

/// Steps reached in each step-by-step guide, kept on the phone (Figma 23 progress bars).
int guideStep(WidgetRef ref, String id) => ref.read(prefsProvider).getInt('guide.$id') ?? 0;
Future<void> _saveGuideStep(WidgetRef ref, String id, int step) async {
  final p = ref.read(prefsProvider);
  if (step > (p.getInt('guide.$id') ?? 0)) await p.setInt('guide.$id', step);
}

/// Simple top bar from the Figma screens: round back button, centred title, optional round action.
class _Bar extends StatelessWidget {
  const _Bar(this.title, {this.icon, this.onAction, this.close = false, this.label});
  final String title;
  final IconData? icon;
  final VoidCallback? onAction;
  final bool close;
  final String? label;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget round(IconData i, VoidCallback? on, String l) => Semantics(button: true, label: l, child: Material(color: ds.surface, shape: const CircleBorder(),
        child: InkWell(customBorder: const CircleBorder(), onTap: on, child: SizedBox.square(dimension: 40, child: Icon(i, size: 20, color: ds.icon)))));
    return Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Row(children: [
      round(close ? LucideIcons.x : LucideIcons.chevronLeft, () => context.canPop() ? context.pop() : context.go('/faith'), close ? t('Close', 'বন্ধ') : t('Back', 'পেছনে')),
      const SizedBox(width: 8),
      Expanded(child: Tx(title, (ty) => ty.titleS, align: TextAlign.center, max: 1)),
      const SizedBox(width: 8),
      if (icon != null) round(icon!, onAction, label ?? '') else const SizedBox(width: 40),
    ]));
  }
}

Widget _pill(BuildContext context, String text, {IconData? icon, bool brand = false}) {
  final ds = context.ds;
  return Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
    decoration: BoxDecoration(color: brand ? ds.primarySoft : ds.muted, borderRadius: BorderRadius.circular(999)),
    child: Row(mainAxisSize: MainAxisSize.min, children: [
      if (icon != null) ...[Icon(icon, size: 15, color: brand ? ds.primary : ds.text2), const SizedBox(width: 6)],
      Tx(text, (ty) => ty.caption, color: brand ? ds.primary : ds.text2),
    ]),
  );
}

// ---- Figma 22 · Daily Lesson ---------------------------------------------------------------------------------------

/// Today's lesson: the ayah of the day (Arabic, meaning, source) for Muslims, else the reviewed daily reading,
/// recitation, the person's own note and "Lesson done" (counts towards the reading streak).
class DailyLessonScreen extends ConsumerStatefulWidget {
  const DailyLessonScreen({super.key});
  @override
  ConsumerState<DailyLessonScreen> createState() => _DailyLessonState();
}

class _DailyLessonState extends ConsumerState<DailyLessonScreen> {
  final note = TextEditingController();
  bool loaded = false, busy = false;
  @override
  void dispose() { note.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) => Load('/faith/today', (f) {
        final ds = context.ds;
        final d = f['daily'] as Map?;
        final islam = f['layout'] == 'PRAYER_TIMES';
        final quranOn = islam && ref.on('faith.quran.reader');
        final q = quranOn ? ref.watch(getProvider('/quran/today')).value as Map? : null;
        final ayah = q?['ayah'] as Map?;
        final read = (f['read'] as Map?) ?? const {};
        if (!loaded) { loaded = true; note.text = (read['note'] ?? '').toString(); }
        String? arabic;
        String body = '', reference = '';
        if (ayah != null) {
          final tr = (ayah['translations'] as List? ?? const []).cast<Map>();
          body = (tr.where((x) => x['language'] == (Lang.bn ? 'bn' : 'en')).firstOrNull ?? tr.firstOrNull)?['text']?.toString() ?? '';
          arabic = ayah['arabic']?.toString();
          final surahs = ref.watch(qSurahsProvider).value;
          final s = surahs?.cast<Map>().where((x) => x['number'] == ayah['surah']).firstOrNull;
          reference = s == null
              ? t('Quran ${ayah['surah']}:${ayah['ayah']}', 'কুরআন ${n(ayah['surah'])}:${n(ayah['ayah'])}')
              : t('Surah ${lx(s['name'])} ${ayah['surah']}:${ayah['ayah']}', 'সূরা ${lx(s['name'])} ${n(ayah['surah'])}:${n(ayah['ayah'])}');
        } else if (d != null) {
          body = lx(d['body'] is Map ? d['body'] : {'en': d['body'], 'bn': d['body']});
          reference = (d['reference'] ?? '').toString();
        }
        final cfg = ayah != null && ref.on('faith.quran.audio') ? ref.watch(getProvider('/quran/config')).value as Map? : null;
        final reciters = (cfg?['reciters'] as List?)?.cast<Map>() ?? const [];
        final reciter = reciters.where((r) => r['isDefault'] == true).firstOrNull ?? reciters.firstOrNull;
        final done = read['today'] == true;
        final dayNo = num0(read['count']).toInt() + (done ? 0 : 1);
        final minutes = ((body.length + (arabic?.length ?? 0)) / 400).ceil().clamp(1, 10);
        final pending = ayah != null ? (q?['pendingReview'] == true) : d?['status'] == 'REVIEW';

        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          _Bar(t('Daily lesson', 'দিনের পাঠ'), icon: ayah != null && ref.on('faith.quran.bookmarks') ? LucideIcons.bookmark : null, label: t('Bookmark', 'বুকমার্ক'), onAction: ayah == null ? null : () async {
            await attempt(context, () => ref.api.post('/quran/bookmarks', {'surah': ayah['surah'], 'ayah': ayah['ayah']}));
            ref.reload(['/quran/bookmarks']);
            if (context.mounted) toast(context, t('Bookmarked', 'বুকমার্ক করা হয়েছে'));
          }),
          Expanded(child: body.isEmpty
              ? Padding(padding: const EdgeInsets.all(16), child: Empty(t('Nothing for today', 'আজ কিছু নেই'), t('Please come back tomorrow.', 'আগামীকাল আবার দেখুন।')))
              : ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), children: [
                  Row(children: [_pill(context, t('Day $dayNo', 'দিন ${n(dayNo)}'), brand: true), const SizedBox(width: 6), _pill(context, t('$minutes min', '${n(minutes)} মিনিট'), icon: LucideIcons.clock)]),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      if (arabic != null) ...[Text(arabic, textAlign: TextAlign.center, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 30, height: 1.6, color: ds.text)), const SizedBox(height: 14)],
                      Tx(body, (ty) => ty.titleM),
                      if (reference.isNotEmpty) ...[
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(14)),
                          child: Row(children: [Icon(LucideIcons.info, size: 16, color: ds.text2), const SizedBox(width: 8),
                            Expanded(child: Tx(t('Source: $reference · ${pending ? 'review pending' : 'checked content'}', 'সূত্র: $reference · ${pending ? 'যাচাই বাকি' : 'যাচাইকৃত কনটেন্ট'}'), (ty) => ty.caption, color: ds.text2))]),
                        ),
                      ],
                    ]),
                  ),
                  if (reciter != null && ayah != null) ...[
                    const SizedBox(height: 14),
                    ListenableBuilder(listenable: QuranAudio.I, builder: (context, _) {
                      final key = (ayah['surah'] as int, ayah['ayah'] as int);
                      final on = QuranAudio.I.current == key && QuranAudio.I.playing;
                      return Container(
                        padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                        child: Row(children: [
                          Semantics(button: true, label: on ? t('Stop', 'থামান') : t('Play', 'চালান'), child: Material(color: ds.primary, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(),
                              onTap: () => on ? QuranAudio.I.stop() : QuranAudio.I.play(ref, [key], 0, pattern: reciter['baseUrl']),
                              child: SizedBox.square(dimension: 48, child: Icon(on ? LucideIcons.pause : LucideIcons.play, size: 22, color: Colors.white))))),
                          const SizedBox(width: 12),
                          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Tx(t('Listen to the recitation', 'তিলাওয়াত শুনুন'), (ty) => ty.titleS), const SizedBox(height: 6),
                            ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(minHeight: 6, value: on ? null : 0, color: ds.primary, backgroundColor: ds.track)),
                          ])),
                          const SizedBox(width: 12),
                          Tx(lx(reciter['name']).split(' ').first, (ty) => ty.caption, color: ds.text2),
                        ]),
                      );
                    }),
                  ],
                  const SizedBox(height: 14),
                  Tx(t('Your own note', 'নিজের নোট'), (ty) => ty.caption, color: ds.text2),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                    decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(18), border: Border.all(color: ds.border, width: 1.5)),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Padding(padding: const EdgeInsets.only(top: 14), child: Icon(LucideIcons.pencil, size: 18, color: ds.disabled)), const SizedBox(width: 8),
                      Expanded(child: TextField(controller: note, minLines: 1, maxLines: 5, style: context.ty.bodyM,
                          decoration: InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false,
                              hintText: t('What you want to remember from today’s lesson…', 'আজকের পাঠ থেকে যা মনে রাখতে চান…'), hintStyle: context.ty.bodyM.copyWith(color: ds.disabled)))),
                    ]),
                  ),
                  if (pending) ...[const SizedBox(height: 14), const ReviewNote(faith: true)],
                ])),
          if (body.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(done ? t('Save note', 'নোট সংরক্ষণ') : t('Lesson done', 'পাঠ শেষ'), busy: busy, onTap: () async {
            setState(() => busy = true);
            final ok = await attempt(context, () => ref.api.post('/faith/read', {'note': note.text, if (done) 'onlyNote': true}));
            if (!context.mounted) return;
            setState(() => busy = false);
            if (ok) {
              ref.reload(['/faith/today', '/home']);
              toast(context, done ? t('Note saved', 'নোট সংরক্ষিত') : t('Well done. See you tomorrow.', 'চমৎকার। আগামীকাল আবার দেখা হবে।'));
              if (!done) context.pop();
            }
          })),
        ])));
      });
}

// ---- Figma 23 · Learning Library -------------------------------------------------------------------------------------

/// Step-by-step guides, short surahs with audio, daily duas and short articles, with a filter row and progress.
class LearningLibraryScreen extends ConsumerStatefulWidget {
  const LearningLibraryScreen({super.key});
  @override
  ConsumerState<LearningLibraryScreen> createState() => _LibraryState();
}

class _LibraryState extends ConsumerState<LearningLibraryScreen> {
  String filter = 'ALL';
  @override
  Widget build(BuildContext context) => Load('/faith/content', (rows) {
        final ds = context.ds;
        final items = (rows as List).cast<Map>();
        final guides = items.where((x) => (x['steps'] as List?)?.isNotEmpty == true).toList();
        final duas = items.where((x) => x['type'] == 'DUA').toList();
        final islam = items.any((x) => x['religionCode'] == 'ISLAM') && ref.on('faith.quran.reader');
        final articles = ref.on('faith.articles') ? (ref.watch(getProvider('/faith/articles')).value as List?)?.cast<Map>() ?? const <Map>[] : const <Map>[];
        final surahs = islam ? ref.watch(qSurahsProvider).value : null;
        final shortSurahs = surahs?.cast<Map>().where((s) => (s['number'] as int) >= 85).toList() ?? const <Map>[];
        final heard = ref.read(prefsProvider).getStringList('quran.heardShort') ?? const <String>[];

        // Each card: (filter, icon, tone, title, sub, progress or null, progress label, route).
        final cards = <(String, IconData, Color, String, String, double?, String?, String)>[
          for (final g in guides) () {
            final steps = (g['steps'] as List).length;
            final at = guideStep(ref, '${g['id']}');
            final p = steps == 0 ? 0.0 : (at / steps).clamp(0.0, 1.0);
            return ('GUIDE', LucideIcons.sprout, ds.primarySoft, lx(g['title']), t('$steps steps · with pictures', '${n(steps)} ধাপ · ছবি সহ'), p,
                p >= 1 ? t('Done', 'শেষ হয়েছে') : t('${(p * 100).round()}% done', '${n((p * 100).round())}% শেষ'), '/guide/${g['id']}');
          }(),
          if (shortSurahs.isNotEmpty) () {
            final p = heard.length / shortSurahs.length;
            return ('SURAH', LucideIcons.headphones, ds.accentSoft, t('${shortSurahs.length} short surahs', '${n(shortSurahs.length)}টি ছোট সূরা'), t('With audio', 'অডিও সহ'), p.clamp(0.0, 1.0),
                t('${(p * 100).round()}% done', '${n((p * 100).round())}% শেষ'), '/quran/listen/${shortSurahs.firstWhere((s) => !heard.contains('${s['number']}'), orElse: () => shortSurahs.first)['number']}');
          }(),
          if (duas.isNotEmpty) ('DUA', LucideIcons.sparkles, ds.primarySoft, t('Daily duas', 'দৈনন্দিন দোয়া'), t('${duas.length} · read and keep', '${n(duas.length)}টি · পড়ুন ও রাখুন'), null, null, '/duas'),
          for (final a in articles) ('READ', LucideIcons.bookOpen, ds.infoSoft, lx(a['title']), t('${a['minutes']} min read', '${n(a['minutes'])} মিনিটের পড়া'), null, null, '/faith/learn/${a['id']}'),
        ];
        final filters = [
          ('ALL', t('All', 'সব')),
          if (guides.isNotEmpty) ('GUIDE', t('Guides', 'নিয়ম')),
          if (shortSurahs.isNotEmpty) ('SURAH', t('Short surahs', 'ছোট সূরা')),
          if (duas.isNotEmpty) ('DUA', t('Duas', 'দোয়া')),
          if (articles.isNotEmpty) ('READ', t('Reads', 'লেখা')),
        ];
        final shown = cards.where((c) => filter == 'ALL' || c.$1 == filter).toList();
        Widget card((String, IconData, Color, String, String, double?, String?, String) c) => Material(
              color: ds.surface, borderRadius: BorderRadius.circular(24),
              child: InkWell(borderRadius: BorderRadius.circular(24), onTap: () async { await context.push(c.$8); if (mounted) setState(() {}); },
                child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Container(width: 56, height: 56, decoration: BoxDecoration(color: c.$3, borderRadius: BorderRadius.circular(16)), child: Icon(c.$2, size: 24, color: c.$1 == 'SURAH' ? ds.accentStrong : ds.primary)),
                  const SizedBox(height: 12),
                  Tx(c.$4, (ty) => ty.titleS, max: 2),
                  Tx(c.$5, (ty) => ty.caption, color: ds.text2, max: 1),
                  if (c.$6 != null) ...[
                    const SizedBox(height: 10),
                    ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(minHeight: 6, value: c.$6, color: ds.primary, backgroundColor: ds.track)),
                    const SizedBox(height: 6),
                    Tx(c.$7!, (ty) => ty.caption, color: ds.primary),
                  ],
                ]))),
            );
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          _Bar(t('Learning library', 'শেখার লাইব্রেরি'), icon: LucideIcons.search, label: t('Search', 'খুঁজুন'), onAction: islam ? () => context.push('/quran/search') : null),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), children: [
            Wrap(spacing: 8, runSpacing: 8, children: [for (final (k, l) in filters) Pill(l, selected: k == filter, onTap: () => setState(() => filter = k))]),
            const SizedBox(height: 14),
            if (shown.isEmpty) Empty(t('Coming soon', 'শিগগির আসছে'), t('Lessons appear here after review.', 'যাচাইয়ের পর পাঠ এখানে আসবে।'), icon: LucideIcons.bookOpen),
            LayoutBuilder(builder: (_, box) {
              final w = (box.maxWidth - 12) / 2;
              return Wrap(spacing: 12, runSpacing: 12, children: [for (final c in shown) SizedBox(width: w, child: card(c))]);
            }),
            const SizedBox(height: 14),
            CompanionTip(t('There is a fair library for every faith. Every piece of content is checked, with its source.', 'সব ধর্মের জন্য সমতুল্য লাইব্রেরি আছে। সব কনটেন্ট সূত্রসহ যাচাই করা।')),
          ])),
        ])));
      });
}

// ---- Figma 24 · Step Lesson ------------------------------------------------------------------------------------------

/// One guide, one step at a time: progress bar, picture, step title and text, source line, Back / Next step.
class StepLessonScreen extends ConsumerStatefulWidget {
  const StepLessonScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<StepLessonScreen> createState() => _StepLessonState();
}

class _StepLessonState extends ConsumerState<StepLessonScreen> {
  int? i;
  @override
  Widget build(BuildContext context) => Load('/faith/content/${widget.id}', (g) {
        final ds = context.ds;
        final steps = (g['steps'] as List?) ?? const [];
        final reviewed = g['reviewedById'] != null || g['status'] == 'PUBLISHED';
        final ref0 = (g['reference'] ?? '').toString();
        if (steps.isEmpty) {
          return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
            _Bar(lx(g['title']), close: true),
            Expanded(child: ListView(padding: const EdgeInsets.all(16), children: [Tx(lx(g['body']), (ty) => ty.bodyL)])),
          ])));
        }
        final at = (i ??= guideStep(ref, widget.id).clamp(0, steps.length - 1));
        final s = steps[at] as Map;
        final img = (s['imageKey'] ?? g['imageKey'] ?? '').toString();
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          _Bar(lx(g['title']), close: true),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: [
            Row(children: [
              Tx(t('Step ${at + 1}/${steps.length}', 'ধাপ ${n(at + 1)}/${n(steps.length)}'), (ty) => ty.caption, color: ds.text2), const SizedBox(width: 10),
              Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(minHeight: 6, value: (at + 1) / steps.length, color: ds.primary, backgroundColor: ds.track))),
            ]),
            const SizedBox(height: 18),
            Container(
              height: 280, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), clipBehavior: Clip.antiAlias,
              child: img.isNotEmpty ? Img(img, h: 280, radius: 24)
                  : Center(child: Container(width: 120, height: 120, decoration: BoxDecoration(color: ds.surface.withValues(alpha: .7), shape: BoxShape.circle), child: Icon(LucideIcons.sprout, size: 56, color: ds.primary))),
            ),
            const SizedBox(height: 18),
            Tx(lx(s['title']), (ty) => ty.titleL),
            const SizedBox(height: 10),
            Tx(lx(s['body']), (ty) => ty.bodyM, color: ds.text2),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(999), border: Border.all(color: ds.border)),
              child: Row(children: [Icon(LucideIcons.info, size: 15, color: ds.text2), const SizedBox(width: 6),
                Expanded(child: Tx('${reviewed ? t('Checked content', 'যাচাইকৃত কনটেন্ট') : t('Review pending', 'যাচাই বাকি')}${ref0.isEmpty ? '' : t(' · Source: $ref0', ' · সূত্র: $ref0')}', (ty) => ty.caption, color: ds.text2, max: 2))]),
            ),
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Row(children: [
            Expanded(child: Btn(t('Back', 'আগের'), kind: BtnKind.secondary, onTap: at == 0 ? null : () => setState(() => i = at - 1))),
            const SizedBox(width: 12),
            Expanded(child: Btn(at + 1 < steps.length ? t('Next step', 'পরের ধাপ') : t('Finish', 'শেষ'), onTap: () async {
              await _saveGuideStep(ref, widget.id, at + 1);
              if (!context.mounted) return;
              if (at + 1 < steps.length) { setState(() => i = at + 1); } else { toast(context, t('Well done. Guide finished.', 'চমৎকার। নিয়মটি শেষ হলো।')); context.pop(); }
            })),
          ])),
        ])));
      });
}

// ---- Figma 25 · Audio Player -----------------------------------------------------------------------------------------

/// Full-screen surah player: the companion listening, surah name, progress by ayah, repeat / previous / play / next / mute, speed.
class SurahPlayerScreen extends ConsumerStatefulWidget {
  const SurahPlayerScreen({super.key, required this.surah});
  final int surah;
  @override
  ConsumerState<SurahPlayerScreen> createState() => _SurahPlayerState();
}

class _SurahPlayerState extends ConsumerState<SurahPlayerScreen> {
  double speed = 1;
  bool loop = false, started = false;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final surahs = ref.watch(qSurahsProvider).value;
    final cfg = ref.watch(getProvider('/quran/config')).value as Map?;
    final s = surahs?.cast<Map>().where((x) => x['number'] == widget.surah).firstOrNull;
    final reciters = (cfg?['reciters'] as List?)?.cast<Map>() ?? const [];
    final reciter = reciters.where((r) => r['isDefault'] == true).firstOrNull ?? reciters.firstOrNull;
    final count = num0(s?['ayahs']).toInt();
    final queue = [for (var a = 1; a <= count; a++) (widget.surah, a)];
    void start(int from) {
      if (reciter == null || queue.isEmpty) return;
      started = true;
      QuranAudio.I.play(ref, queue, from, pattern: reciter['baseUrl'], speed: speed, repeat: loop ? 3 : 1);
      if (widget.surah >= 85) {
        final p = ref.read(prefsProvider);
        final heard = {...(p.getStringList('quran.heardShort') ?? const <String>[]), '${widget.surah}'};
        unawaited(p.setStringList('quran.heardShort', heard.toList()));
      }
    }
    const white = Colors.white;
    Widget ctl(IconData i, String label, VoidCallback? on, {double size = 26, Color? color}) => Semantics(button: true, label: label,
        child: IconButton(onPressed: on, icon: Icon(i, size: size, color: color ?? white)));
    return Scaffold(backgroundColor: ds.primary, body: SafeArea(child: ListenableBuilder(listenable: QuranAudio.I, builder: (context, _) {
      final a = QuranAudio.I;
      final mine = a.queue.isNotEmpty && a.queue.first.$1 == widget.surah && a.queue.length == queue.length;
      final idx = mine ? a.index : 0;
      final playing = mine && a.playing;
      return Column(children: [
        Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Row(children: [
          Material(color: white.withValues(alpha: .18), shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: () => context.pop(),
              child: const SizedBox.square(dimension: 40, child: Icon(LucideIcons.chevronLeft, size: 20, color: white)))),
          Expanded(child: Tx(t('Now playing', 'এখন শুনছেন'), (ty) => ty.titleS, color: white, align: TextAlign.center)),
          Material(color: white.withValues(alpha: .18), shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: () => context.push('/quran/${widget.surah}'),
              child: const SizedBox.square(dimension: 40, child: Icon(LucideIcons.bookOpen, size: 18, color: white)))),
        ])),
        Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 18, 16, 16), children: [
          AspectRatio(aspectRatio: 358 / 300, child: Container(
            decoration: BoxDecoration(color: white.withValues(alpha: .14), borderRadius: BorderRadius.circular(28)),
            child: const Center(child: Companion(mood: 'calm', size: 260)),
          )),
          const SizedBox(height: 22),
          Tx(s == null ? '' : t('Surah ${lx(s['name'])}', 'সূরা ${lx(s['name'])}'), (ty) => ty.titleL.copyWith(fontSize: 29), color: white),
          Tx(t('Recitation · ${reciter == null ? '' : lx(reciter['name'])}', 'তিলাওয়াত · ${reciter == null ? '' : lx(reciter['name'])}'), (ty) => ty.bodyS, color: white.withValues(alpha: .8)),
          const SizedBox(height: 20),
          ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(minHeight: 5, value: count == 0 ? 0 : (idx + (playing ? .5 : 0)) / count, color: white, backgroundColor: white.withValues(alpha: .3))),
          const SizedBox(height: 6),
          Row(children: [
            Tx(t('Ayah ${idx + 1}', 'আয়াত ${n(idx + 1)}'), (ty) => ty.caption, color: white.withValues(alpha: .8)),
            const Spacer(),
            Tx(t('of $count', '${n(count)}টির'), (ty) => ty.caption, color: white.withValues(alpha: .8)),
          ]),
          const SizedBox(height: 22),
          Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
            ctl(LucideIcons.repeat, t('Repeat each ayah', 'প্রতি আয়াত পুনরাবৃত্তি'), () { setState(() => loop = !loop); if (mine) start(idx); }, color: loop ? white : white.withValues(alpha: .55)),
            ctl(LucideIcons.skipBack, t('Previous ayah', 'আগের আয়াত'), mine ? () => a.skip(-1) : null),
            Semantics(button: true, label: playing ? t('Pause', 'থামান') : t('Play', 'চালান'), child: Material(color: white, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(),
                onTap: reciter == null ? null : () => mine && started ? a.toggle() : start(mine ? idx : 0),
                child: SizedBox.square(dimension: 72, child: a.loading && mine ? Padding(padding: const EdgeInsets.all(24), child: CircularProgressIndicator(strokeWidth: 2.4, color: ds.primary)) : Icon(playing ? LucideIcons.pause : LucideIcons.play, size: 30, color: ds.primary))))),
            ctl(LucideIcons.skipForward, t('Next ayah', 'পরের আয়াত'), mine ? () => a.skip(1) : null),
            ctl(LucideIcons.square, t('Stop', 'বন্ধ'), mine ? a.stop : null, size: 22),
          ]),
          const SizedBox(height: 26),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (final sp in const [0.75, 1.0, 1.25]) Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Material(
              color: sp == speed ? white : white.withValues(alpha: .18), shape: const StadiumBorder(),
              child: InkWell(customBorder: const StadiumBorder(), onTap: () { setState(() => speed = sp); a.setSpeed(sp); },
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6), child: Tx(sp == 1 ? t('1x', '১x') : t('${sp}x', '${n(sp)}x'), (ty) => ty.caption, color: sp == speed ? ds.primary : white))),
            )),
          ]),
        ])),
      ]);
    })));
  }
}
