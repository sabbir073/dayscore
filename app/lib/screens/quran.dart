import 'dart:async';

import 'package:flutter/services.dart';
import 'package:just_audio/just_audio.dart';

import '../ui/kit.dart';
import '../ui/more.dart';

// Quran reader v2 (Phase 3 M29): surah, juz and page views, word by word, tafsir notes, reciters with repeat and
// speed, search, highlights and notes, khatm count, reports and the hifz plan. Every text comes from admin-managed,
// licensed sources and shows its attribution; anything not yet approved by two reviewers carries the review note.

const _hl = ['amber', 'green', 'blue', 'pink'];
Color _hlColor(BuildContext c, String? k) => switch (k) {
      'amber' => const Color(0x33F5B400), 'green' => const Color(0x3334A853), 'blue' => const Color(0x334285F4), 'pink' => const Color(0x33E91E63), _ => Colors.transparent,
    };

/// Reader settings, kept on the server with the person's Quran state.
class QPrefs {
  const QPrefs(this.m);
  final Map m;
  bool get wbw => m['wbw'] != false;
  // auto | bn | en | both | none. The admin default may be saved as true/false: true means "my language", false means off.
  String get tr => switch (m['tr']) { final String s => s, false => 'none', _ => 'auto' };
  double get size => ((m['size'] is num ? m['size'] as num : num.tryParse('${m['size'] ?? ''}')) ?? 26).toDouble();
  String? get reciter => m['reciter'] as String?;
  double get speed => ((m['speed'] as num?) ?? 1).toDouble();
  int get repeat => ((m['repeat'] as num?) ?? 1).toInt();
  bool get hideTr => m['hideTr'] == true;
  bool showLang(String lang) => switch (tr) { 'none' => false, 'both' => true, 'bn' => lang == 'bn', 'en' => lang == 'en', _ => lang == (Lang.bn ? 'bn' : 'en') };
}

final qStateProvider = FutureProvider.autoDispose<Map>((ref) async => (await ref.watch(apiProvider).get('/quran/state')) as Map);
final qConfigProvider = FutureProvider<Map>((ref) async => (await ref.watch(apiProvider).get('/quran/config')) as Map);
final qSurahsProvider = FutureProvider<List>((ref) async => (await ref.watch(apiProvider).get('/quran/surahs')) as List);

Future<void> _saveSettings(WidgetRef ref, Map patch) async {
  final cur = ((ref.read(qStateProvider).value?['settings'] as Map?) ?? const {});
  await ref.api.post('/quran/state', {'settings': {...cur, ...patch}});
  ref.invalidate(qStateProvider);
}

void _lastRead(WidgetRef ref, int s, int a) => ref.api.post('/quran/state', {'lastSurah': s, 'lastAyah': a}).ignore();

// ---- Audio: one player for the app, playing a queue of ayahs with repeat and speed ------------------------------------

class QuranAudio extends ChangeNotifier {
  QuranAudio._();
  static final I = QuranAudio._();
  AudioPlayer? _p;
  List<(int, int)> queue = const [];
  int index = -1, _done = 0, repeat = 1;
  bool playing = false, loading = false;
  String pattern = '';
  StreamSubscription? _sub;
  WidgetRef? _ref;

  (int, int)? get current => index >= 0 && index < queue.length ? queue[index] : null;

  static String url(String pattern, int s, int a) => pattern.replaceAll('{sss}', s.toString().padLeft(3, '0')).replaceAll('{aaa}', a.toString().padLeft(3, '0'));

  Future<void> play(WidgetRef ref, List<(int, int)> q, int start, {required String pattern, double speed = 1, int repeat = 1}) async {
    _ref = ref;
    this.pattern = pattern; this.repeat = repeat; queue = q; index = start; _done = 0;
    final p = _p ??= AudioPlayer();
    _sub ??= p.playerStateStream.listen((s) {
      playing = s.playing && s.processingState != ProcessingState.completed;
      loading = s.processingState == ProcessingState.loading || s.processingState == ProcessingState.buffering;
      if (s.processingState == ProcessingState.completed) _next();
      notifyListeners();
    });
    await p.setSpeed(speed);
    await _load();
  }

  Future<void> _load() async {
    final c = current;
    if (c == null) return stop();
    _ref?.let((r) => _lastRead(r, c.$1, c.$2));
    notifyListeners();
    try {
      await _p!.setUrl(url(pattern, c.$1, c.$2));
      unawaited(_p!.play());
    } catch (_) {
      playing = false; notifyListeners();
    }
  }

  void _next() {
    _done++;
    if (_done < repeat) { _p?.seek(Duration.zero); _p?.play(); return; }
    _done = 0; index++;
    if (index >= queue.length) { stop(); return; }
    _load();
  }

  void toggle() { final p = _p; if (p == null) return; p.playing ? p.pause() : p.play(); }
  void skip(int d) { if (queue.isEmpty) return; index = (index + d).clamp(0, queue.length - 1); _done = 0; _load(); }
  Future<void> setSpeed(double s) async => _p?.setSpeed(s);
  void stop() { _p?.stop(); queue = const []; index = -1; playing = false; notifyListeners(); }
}

extension _Let<T> on T { R let<R>(R Function(T) f) => f(this); }

// ---- Home of the Quran: continue, surah / juz / page lists, hifz, search ----------------------------------------------

class QuranScreen extends ConsumerStatefulWidget {
  const QuranScreen({super.key});
  @override
  ConsumerState<QuranScreen> createState() => _QuranState();
}

class _QuranState extends ConsumerState<QuranScreen> {
  final q = TextEditingController();
  int tab = 0;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final surahs = ref.watch(qSurahsProvider);
    final st = ref.watch(qStateProvider).value;
    if (!surahs.hasValue) return Load('/quran/surahs', (_) => const SizedBox.shrink());
    final all = surahs.value!;
    final s = q.text.trim().toLowerCase();
    final list = s.isEmpty ? all : all.where((x) => '${x['number']} ${(x['name'] as Map).values.join(' ')} ${(x['meaning'] as Map).values.join(' ')} ${x['nameAr']}'.toLowerCase().contains(s)).toList();
    final last = st == null ? null : all.firstWhere((x) => x['number'] == st['lastSurah'], orElse: () => null);
    return Screen(back: true, title: t('Quran', 'কুরআন'), actionIcon: ref.on('faith.quran.search') ? LucideIcons.search : null, onAction: () => context.push('/quran/search'), children: [
      if (last != null && (st!['lastSurah'] != 1 || st['lastAyah'] != 1))
        Box(color: ds.primary, onTap: () => context.push('/quran/${st['lastSurah']}?a=${st['lastAyah']}'), child: Row(children: [
          const Icon(LucideIcons.bookOpenText, color: Colors.white), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Continue reading', 'পড়া চালিয়ে যান'), (ty) => ty.caption, color: Colors.white70),
            Tx('${lx(last['name'])} · ${t('ayah ${st['lastAyah']}', 'আয়াত ${n(st['lastAyah'])}')}', (ty) => ty.titleS, color: Colors.white),
          ])),
          const Icon(LucideIcons.chevronRight, color: Colors.white),
        ])),
      LinkGrid([
        (LucideIcons.brain, t('Hifz (memorise)', 'হিফজ (মুখস্থ)'), '/hifz'),
        (LucideIcons.bookmark, t('Bookmarks and notes', 'বুকমার্ক ও নোট'), '/quran/saved'),
        (LucideIcons.calendarCheck, t('Reading plans', 'পড়ার পরিকল্পনা'), '/reading-plans'),
        (LucideIcons.bookHeart, t('Dua book', 'দোয়ার বই'), '/dua-book'),
      ]),
      if (st != null) Box(child: Row(children: [
        IconBadge(LucideIcons.award, size: 40), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Completed readings (khatm)', 'খতম সম্পন্ন'), (ty) => ty.caption, color: ds.text2),
          Tx(n(st['khatms'] ?? 0), (ty) => ty.titleM),
        ])),
        Btn(t('I finished one', 'একটি খতম শেষ'), kind: BtnKind.soft, wide: false, onTap: () async {
          if (!await confirm(context, t('Mark a khatm complete?', 'খতম সম্পন্ন চিহ্নিত করবেন?'), t('Alhamdulillah. This adds one to your count.', 'আলহামদুলিল্লাহ। আপনার গণনায় একটি যোগ হবে।'), t('Yes', 'হ্যাঁ'))) return;
          await ref.api.post('/quran/khatm', {});
          ref.invalidate(qStateProvider);
        }),
      ])),
      Chips([t('Surah', 'সূরা'), t('Juz', 'পারা'), if (ref.on('faith.quran.mushaf')) t('Page', 'পৃষ্ঠা')], isOn: (i) => i == tab, onTap: (i) => setState(() => tab = i)),
      if (tab == 0) ...[
        Field(t('Find a surah', 'সূরা খুঁজুন'), q, hint: t('Name or number', 'নাম বা নম্বর'), onChanged: (_) => setState(() {})),
        Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
          for (final x in list) RowTile(lx(x['name']), onTap: () => context.push('/quran/${x['number']}'),
              lead: Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(10)), child: Tx(n(x['number']), (ty) => ty.label)),
              sub: '${lx(x['meaning'])} · ${t('${x['ayahs']} ayahs', '${n(x['ayahs'])} আয়াত')} · ${x['revelation'] == 'MECCAN' ? t('Makki', 'মাক্কী') : t('Madani', 'মাদানী')}',
              trail: Text(x['nameAr'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 18, color: ds.brand))),
        ])),
      ],
      if (tab == 1) Grid2([
        for (var j = 1; j <= 30; j++) Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push('/quran/juz/$j'), child: Row(children: [
          Container(width: 34, height: 34, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(n(j), (ty) => ty.label)), gap8,
          Expanded(child: Tx(t('Juz $j', 'পারা ${n(j)}'), (ty) => ty.label)),
        ])),
      ]),
      if (tab == 2) _PageJump(),
      _Attribution(),
    ]);
  }
}

class _PageJump extends ConsumerStatefulWidget {
  @override
  ConsumerState<_PageJump> createState() => _PageJumpState();
}

class _PageJumpState extends ConsumerState<_PageJump> {
  final c = TextEditingController(text: '1');
  @override
  Widget build(BuildContext context) => Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(t('Madani mushaf page (1 to 604)', 'মাদানী মুসহাফের পৃষ্ঠা (১ থেকে ৬০৪)'), (ty) => ty.bodyM), gap8,
        Field(t('Page', 'পৃষ্ঠা'), c, kb: TextInputType.number), gap12,
        Btn(t('Open page', 'পৃষ্ঠা খুলুন'), onTap: () { final p = int.tryParse(c.text) ?? 1; context.push('/quran/page/${p.clamp(1, 604)}'); }),
      ]));
}

/// Which text, translation, word data and reciter this is, from whom, under which licence.
class _Attribution extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cfg = ref.watch(qConfigProvider).value;
    if (cfg == null) return const SizedBox.shrink();
    final ds = context.ds;
    final lines = <String>[
      if (cfg['edition'] != null) '${lx(cfg['edition']['name'])}: ${cfg['edition']['source']} (${cfg['edition']['licence']})',
      for (final tr in (cfg['translations'] as List? ?? const [])) '${lx(tr['name'])}: ${tr['source']}',
      for (final w in (cfg['wordSets'] as List? ?? const [])) '${lx(w['name'])}: ${w['source']}',
      for (final r in (cfg['reciters'] as List? ?? const [])) '${lx(r['name'])}: ${r['source']}',
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('Sources', 'উৎস'), (ty) => ty.label, color: ds.text2), gap4,
      for (final l in lines) Padding(padding: const EdgeInsets.only(bottom: 2), child: Tx(l, (ty) => ty.caption, color: ds.text2)),
    ]);
  }
}

// ---- Reader: a surah, a juz or a mushaf page ---------------------------------------------------------------------------

class QuranReader extends ConsumerStatefulWidget {
  const QuranReader({super.key, this.surah, this.juz, this.page, this.from});
  final int? surah, juz, page, from;
  @override
  ConsumerState<QuranReader> createState() => _ReaderState();
}

class _ReaderState extends ConsumerState<QuranReader> {
  int? from;
  @override
  void initState() {
    super.initState();
    from = widget.from;
    QuranAudio.I.addListener(_tick);
    if (widget.surah != null) WidgetsBinding.instance.addPostFrameCallback((_) => _lastRead(ref, widget.surah!, widget.from ?? 1));
  }

  @override
  void dispose() { QuranAudio.I.removeListener(_tick); super.dispose(); }
  void _tick() { if (mounted) setState(() {}); }

  String get base => widget.surah != null ? '/quran/surahs/${widget.surah}' : widget.juz != null ? '/quran/juz/${widget.juz}' : '/quran/page/${widget.page}';

  @override
  Widget build(BuildContext context) {
    final stv = ref.watch(qStateProvider);
    if (!stv.hasValue) return Load('/quran/state', (_) => const SizedBox.shrink());
    final disp = (ref.watch(qConfigProvider).value?['display'] as Map?) ?? const {};
    final prefs = QPrefs({
      if (disp['wordByWord'] != null) 'wbw': disp['wordByWord'], if (disp['translation'] != null) 'tr': disp['translation'], if (disp['fontSize'] != null) 'size': disp['fontSize'],
      ...((stv.value!['settings'] as Map?) ?? const {}),
    });
    final wbw = prefs.wbw && ref.on('faith.quran.wordByWord');
    return Load('$base?words=${wbw ? 1 : 0}', (d) => _body(context, d as Map, prefs, stv.value!));
  }

  Widget _body(BuildContext context, Map d, QPrefs prefs, Map st) {
    final ds = context.ds;
    final cfg = ref.watch(qConfigProvider).value;
    final surahs = ref.watch(qSurahsProvider).value ?? const [];
    Map? sur(int s) => surahs.cast<Map?>().firstWhere((x) => x?['number'] == s, orElse: () => null);
    final all = (d['ayahs'] as List?) ?? const [];
    final ayahs = from == null ? all : all.where((a) => (a['ayah'] as int) >= from!).toList();
    final marks = ref.watch(getProvider('/quran/bookmarks')).value as List? ?? const [];
    final marked = {for (final m in marks) '${m['surah']}:${m['ayah']}'};
    final hls = {for (final h in (st['highlights'] as List? ?? const [])) '${h['surah']}:${h['ayah']}': h['color'] as String?};
    final notes = {for (final h in (st['notes'] as List? ?? const [])) '${h['surah']}:${h['ayah']}': h['text'] as String?};
    final pending = cfg != null && (cfg['edition']?['pendingReview'] == true || (cfg['translations'] as List? ?? const []).any((x) => x['pendingReview'] == true));
    final reciters = (cfg?['reciters'] as List?) ?? const [];
    final reciter = reciters.cast<Map?>().firstWhere((r) => r?['id'] == prefs.reciter, orElse: () => reciters.cast<Map?>().firstWhere((r) => r?['isDefault'] == true, orElse: () => reciters.isEmpty ? null : reciters.first));
    final queue = [for (final a in all) (a['surah'] as int, a['ayah'] as int)];
    final audio = QuranAudio.I;
    final canAudio = reciter != null && ref.on('faith.quran.audio');

    void play(int i) => audio.play(ref, queue, i, pattern: reciter!['baseUrl'], speed: prefs.speed, repeat: prefs.repeat);

    final title = widget.surah != null ? lx(d['name']) : widget.juz != null ? t('Juz ${widget.juz}', 'পারা ${n(widget.juz)}') : t('Page ${widget.page}', 'পৃষ্ঠা ${n(widget.page)}');
    final children = <Widget>[
      if (widget.surah != null) ...[
        Center(child: Text(d['nameAr'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 30, color: ds.brand))),
        Center(child: Tx('${lx(d['meaning'])} · ${t('${all.length} ayahs', '${n(all.length)} আয়াত')}', (ty) => ty.caption, color: ds.text2)),
      ],
      if (pending) const ReviewNote(faith: true),
      if (from != null && from! > 1) Btn(t('Show from the start', 'শুরু থেকে দেখুন'), kind: BtnKind.text, icon: LucideIcons.arrowUp, onTap: () => setState(() => from = null)),
      if (widget.surah != null && widget.surah != 1 && widget.surah != 9 && (from ?? 1) <= 1) _Basmala(size: prefs.size),
      for (final a in ayahs) ...[
        if (widget.surah == null && a['ayah'] == 1) ...[
          _SurahHead(sur(a['surah'] as int)),
          if (a['surah'] != 1 && a['surah'] != 9) _Basmala(size: prefs.size),
        ],
        _AyahCard(a: a as Map, prefs: prefs, showKey: widget.surah == null, surahName: lx(sur(a['surah'] as int)?['name']), marked: marked.contains(a['key']), hl: hls[a['key']], note: notes[a['key']],
            playing: audio.current == (a['surah'], a['ayah']), onPlay: canAudio ? () => play(queue.indexOf((a['surah'] as int, a['ayah'] as int))) : null,
            onChanged: () { ref.invalidate(qStateProvider); ref.reload(['/quran/bookmarks']); }),
      ],
      Row(children: [
        if (_prev() != null) Expanded(child: Btn(t('Previous', 'আগের'), kind: BtnKind.secondary, icon: LucideIcons.chevronLeft, onTap: () => context.pushReplacement(_prev()!))),
        if (_prev() != null && _next() != null) gap12,
        if (_next() != null) Expanded(child: Btn(t('Next', 'পরের'), kind: BtnKind.soft, icon: LucideIcons.chevronRight, onTap: () => context.pushReplacement(_next()!))),
      ]),
      Tx(t('Translation is for understanding; recite from the Arabic.', 'অনুবাদ বোঝার জন্য; তিলাওয়াত আরবিতে করুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
      _Attribution(),
    ];
    return Screen(back: true, title: title, actionIcon: LucideIcons.settings2, onAction: () => _settings(context, prefs, reciters), gap: 12,
        bottom: audio.current != null && canAudio ? [_MiniPlayer(surahs: surahs)] : null, children: children);
  }

  String? _prev() {
    if (widget.surah != null) return widget.surah! > 1 ? '/quran/${widget.surah! - 1}' : null;
    if (widget.juz != null) return widget.juz! > 1 ? '/quran/juz/${widget.juz! - 1}' : null;
    return widget.page! > 1 ? '/quran/page/${widget.page! - 1}' : null;
  }

  String? _next() {
    if (widget.surah != null) return widget.surah! < 114 ? '/quran/${widget.surah! + 1}' : null;
    if (widget.juz != null) return widget.juz! < 30 ? '/quran/juz/${widget.juz! + 1}' : null;
    return widget.page! < 604 ? '/quran/page/${widget.page! + 1}' : null;
  }

  void _settings(BuildContext context, QPrefs p, List reciters) => sheet(context, (c) => StatefulBuilder(builder: (c, set) {
        var m = Map.of(p.m);
        Future<void> save(Map patch) async { m = {...m, ...patch}; set(() {}); await _saveSettings(ref, patch); }
        final q = QPrefs(m);
        final trs = ['auto', 'bn', 'en', 'both', 'none'];
        return SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Reading settings', 'পড়ার সেটিংস'), (ty) => ty.titleM), gap12,
          Tx(t('Translation', 'অনুবাদ'), (ty) => ty.label), gap8,
          Chips([t('My language', 'আমার ভাষা'), 'বাংলা', 'English', t('Both', 'দুটোই'), t('Off', 'বন্ধ')], isOn: (i) => trs[i] == q.tr, onTap: (i) => save({'tr': trs[i]})), gap12,
          if (ref.on('faith.quran.wordByWord')) Row(children: [Expanded(child: Tx(t('Word by word meaning', 'শব্দে শব্দে অর্থ'), (ty) => ty.bodyM)), Sw(q.wbw, onChanged: (v) => save({'wbw': v}))]),
          Tx(t('Arabic size', 'আরবি লেখার আকার'), (ty) => ty.label),
          Slider(value: q.size, min: 20, max: 40, divisions: 10, label: n(q.size.round()), onChanged: (v) => set(() => m = {...m, 'size': v}), onChangeEnd: (v) => save({'size': v})),
          if (reciters.isNotEmpty && ref.on('faith.quran.audio')) ...[
            Tx(t('Reciter', 'ক্বারী'), (ty) => ty.label), gap8,
            Chips([for (final r in reciters) lx(r['name'])], isOn: (i) => (q.reciter ?? reciters.firstWhere((r) => r['isDefault'] == true, orElse: () => reciters.first)['id']) == reciters[i]['id'], onTap: (i) => save({'reciter': reciters[i]['id']})), gap12,
            Tx(t('Speed', 'গতি'), (ty) => ty.label), gap8,
            Chips(['0.75×', '1×', '1.25×'], isOn: (i) => [0.75, 1.0, 1.25][i] == q.speed, onTap: (i) { save({'speed': [0.75, 1.0, 1.25][i]}); QuranAudio.I.setSpeed([0.75, 1.0, 1.25][i]); }), gap12,
            Tx(t('Repeat each ayah', 'প্রতি আয়াত পুনরাবৃত্তি'), (ty) => ty.label), gap8,
            Chips(['1', '3', '5', '7'].map(n).toList(), isOn: (i) => [1, 3, 5, 7][i] == q.repeat, onTap: (i) { save({'repeat': [1, 3, 5, 7][i]}); QuranAudio.I.repeat = [1, 3, 5, 7][i]; }),
          ],
          gap16, Btn(t('Done', 'ঠিক আছে'), onTap: () => Navigator.pop(c)),
        ]));
      }));
}

class _Basmala extends StatelessWidget {
  const _Basmala({required this.size});
  final double size;
  @override
  Widget build(BuildContext context) => Center(child: Text('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', textDirection: TextDirection.rtl, style: TextStyle(fontSize: size - 2, color: context.ds.text)));
}

class _SurahHead extends StatelessWidget {
  const _SurahHead(this.s);
  final Map? s;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (s == null) return const SizedBox.shrink();
    return Container(padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(16)),
        child: Row(children: [
          Expanded(child: Tx('${n(s!['number'])}. ${lx(s!['name'])}', (ty) => ty.titleS)),
          Text(s!['nameAr'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 20, color: ds.brand)),
        ]));
  }
}

class _MiniPlayer extends StatelessWidget {
  const _MiniPlayer({required this.surahs});
  final List surahs;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final a = QuranAudio.I;
    final c = a.current!;
    final name = lx(surahs.cast<Map?>().firstWhere((x) => x?['number'] == c.$1, orElse: () => null)?['name']);
    return Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Row(children: [
      Icon(LucideIcons.audioLines, color: ds.brand), gap8,
      Expanded(child: Tx('$name ${n(c.$1)}:${n(c.$2)}${a.repeat > 1 ? ' · ${n(a.repeat)}×' : ''}', (ty) => ty.label, max: 1)),
      IconButton(icon: const Icon(LucideIcons.skipBack), onPressed: () => a.skip(-1)),
      a.loading ? const Padding(padding: EdgeInsets.all(12), child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)))
          : IconButton(icon: Icon(a.playing ? LucideIcons.pause : LucideIcons.play, color: ds.brand), onPressed: a.toggle),
      IconButton(icon: const Icon(LucideIcons.skipForward), onPressed: () => a.skip(1)),
      IconButton(icon: const Icon(LucideIcons.x), onPressed: a.stop),
    ]));
  }
}

class _AyahCard extends ConsumerWidget {
  const _AyahCard({required this.a, required this.prefs, required this.showKey, required this.surahName, required this.marked, required this.hl, required this.note, required this.playing, required this.onPlay, required this.onChanged});
  final Map a;
  final QPrefs prefs;
  final bool showKey, marked, playing;
  final String surahName;
  final String? hl, note;
  final VoidCallback? onPlay;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final words = a['words'] as List?;
    final trs = ((a['translations'] as List?) ?? const []).where((x) => prefs.showLang(x['language'] ?? '') && (x['text'] ?? '').toString().isNotEmpty).toList();
    return Container(
      decoration: BoxDecoration(color: hl != null ? _hlColor(context, hl) : null, borderRadius: BorderRadius.circular(22), border: playing ? Border.all(color: ds.accent, width: 2) : null),
      child: Box(color: hl != null ? Colors.transparent : null, shadow: hl == null, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Container(height: 30, constraints: const BoxConstraints(minWidth: 30), padding: const EdgeInsets.symmetric(horizontal: 8), alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(15)),
              child: Tx(showKey ? '${n(a['surah'])}:${n(a['ayah'])}' : n(a['ayah']), (ty) => ty.caption)),
          if (marked) ...[gap8, Icon(LucideIcons.bookmarkCheck, size: 16, color: ds.brand)],
          const Spacer(),
          if (a['tafsir'] == true && ref.on('faith.quran.tafsir')) TextButton.icon(onPressed: () => _tafsir(context, ref), icon: Icon(LucideIcons.lightbulb, size: 16, color: ds.brand), label: Tx(t('Note', 'ব্যাখ্যা'), (ty) => ty.caption, color: ds.brand)),
          if (onPlay != null) IconButton(icon: Icon(playing ? LucideIcons.audioLines : LucideIcons.play, size: 18, color: ds.brand), tooltip: t('Listen', 'শুনুন'), onPressed: onPlay),
          IconButton(icon: Icon(LucideIcons.ellipsis, size: 18, color: ds.icon), onPressed: () => _actions(context, ref)),
        ]),
        gap8,
        if (words != null && words.isNotEmpty)
          Directionality(textDirection: TextDirection.rtl, child: Wrap(spacing: 10, runSpacing: 10, children: [
            for (final w in words) InkWell(borderRadius: BorderRadius.circular(10), onTap: () => _word(context, ref, w as Map), child: Padding(padding: const EdgeInsets.all(2), child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text(w['ar'] ?? '', style: TextStyle(fontSize: prefs.size, height: 1.7, color: ds.text)),
              ConstrainedBox(constraints: const BoxConstraints(maxWidth: 110), child: Text(Lang.bn ? (w['bn'] ?? '') : (w['en'] ?? ''), textAlign: TextAlign.center, textDirection: TextDirection.ltr, style: TextStyle(fontSize: 11, color: ds.text2))),
            ]))),
          ]))
        else
          Text(a['arabic'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, style: TextStyle(fontSize: prefs.size, height: 1.9, color: ds.text)),
        for (final tr in trs) ...[gap8, Tx(tr['text'], (ty) => ty.bodyM, color: ds.text2)],
        if (note != null && note!.isNotEmpty) ...[gap8, Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(12)),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.notebookPen, size: 16, color: ds.brand), gap8, Expanded(child: Tx(note!, (ty) => ty.caption))]))],
      ])),
    );
  }

  String get _ref => '$surahName ${a['surah']}:${a['ayah']}';

  void _actions(BuildContext context, WidgetRef ref) => sheet(context, (c) {
        final ds = c.ds;
        Widget row(IconData icon, String label, VoidCallback tap, {int tn = 0}) => RowTile(label, icon: icon, toneIndex: tn, onTap: () { Navigator.pop(c); tap(); });
        final s = a['surah'], ay = a['ayah'];
        return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(_ref, (ty) => ty.titleM), gap12,
          if (ref.on('faith.quran.bookmarks')) ...[
            row(marked ? LucideIcons.bookmarkX : LucideIcons.bookmarkPlus, marked ? t('Remove bookmark', 'বুকমার্ক সরান') : t('Bookmark', 'বুকমার্ক করুন'), () async {
              marked ? await ref.api.delete('/quran/bookmarks/$s/$ay') : await ref.api.post('/quran/bookmarks', {'surah': s, 'ayah': ay});
              onChanged();
            }),
            Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
              IconBadge(LucideIcons.highlighter, bg: tone(c, 1).$1, fg: tone(c, 1).$2), gap12,
              for (final k in _hl) Padding(padding: const EdgeInsets.only(right: 8), child: InkWell(customBorder: const CircleBorder(), onTap: () async {
                Navigator.pop(c); await ref.api.post('/quran/highlights', {'surah': s, 'ayah': ay, 'color': k}); onChanged();
              }, child: Container(width: 30, height: 30, decoration: BoxDecoration(color: _hlColor(c, k).withValues(alpha: 0.6), shape: BoxShape.circle, border: Border.all(color: hl == k ? ds.brand : ds.border, width: 2))))),
              if (hl != null) TextButton(onPressed: () async { Navigator.pop(c); await ref.api.post('/quran/highlights', {'surah': s, 'ayah': ay, 'color': null}); onChanged(); }, child: Text(t('Clear', 'মুছুন'))),
            ])),
            row(LucideIcons.notebookPen, note == null ? t('Add a private note', 'ব্যক্তিগত নোট লিখুন') : t('Edit note', 'নোট সম্পাদনা'), () async {
              final v = await askText(context, t('Your note', 'আপনার নোট'), initial: note ?? '');
              if (v == null) return;
              await ref.api.post('/quran/highlights', {'surah': s, 'ayah': ay, 'note': v.isEmpty ? null : v});
              onChanged();
            }, tn: 2),
          ],
          row(LucideIcons.flag, t('Mark as last read', 'শেষ পড়া হিসেবে রাখুন'), () { _lastRead(ref, s, ay); ref.invalidate(qStateProvider); toast(context, t('Saved', 'সেভ হয়েছে')); }, tn: 3),
          row(LucideIcons.copy, t('Copy', 'কপি করুন'), () {
            final tr = ((a['translations'] as List?) ?? const []).where((x) => prefs.showLang(x['language'] ?? '')).map((x) => x['text']).join('\n');
            Clipboard.setData(ClipboardData(text: '${a['arabic']}\n$tr\n($_ref)')); toast(context, t('Copied', 'কপি হয়েছে'));
          }),
          if (ref.on('faith.quran.report')) row(LucideIcons.messageSquareWarning, t('Report a mistake', 'ভুল জানান'), () => reportSheet(context, ref, s, ay), tn: 4),
        ]);
      });

  Future<void> _tafsir(BuildContext context, WidgetRef ref) async {
    final r = await ref.api.get('/quran/tafsir/${a['surah']}/${a['ayah']}');
    if (r == null || !context.mounted) return;
    sheet(context, (c) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${t('Explanation', 'ব্যাখ্যা')} · $_ref', (ty) => ty.titleM), gap12,
          if (r['pendingReview'] == true) ...[const ReviewNote(faith: true), gap12],
          Tx(lx(r['text']), (ty) => ty.bodyL), gap12,
          Tx('${t('Source', 'উৎস')}: ${r['source']}', (ty) => ty.caption, color: c.ds.text2), gap16,
          Btn(t('Close', 'বন্ধ করুন'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c)),
        ])));
  }

  void _word(BuildContext context, WidgetRef ref, Map w) => sheet(context, (c) {
        final ds = c.ds;
        Widget line(String k, String? v) => v == null || v.isEmpty ? const SizedBox.shrink() : Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(width: 110, child: Tx(k, (ty) => ty.caption, color: ds.text2)), Expanded(child: Tx(v, (ty) => ty.bodyM)),
            ]));
        return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Center(child: Text(w['ar'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 40, color: ds.brand))), gap8,
          Center(child: Tx('$_ref · ${t('word ${w['p']}', 'শব্দ ${n(w['p'])}')}', (ty) => ty.caption, color: ds.text2)), gap16,
          line(t('Pronunciation', 'উচ্চারণ'), w['tr']),
          line('বাংলা', w['bn']),
          line('English', w['en']),
          line(t('Root', 'মূল ধাতু'), w['root']),
          line(t('Base word', 'মূল শব্দ'), w['lemma']),
          if (ref.on('faith.quran.report')) Btn(t('Report this word', 'এই শব্দের ভুল জানান'), kind: BtnKind.text, icon: LucideIcons.flag, onTap: () { Navigator.pop(c); reportSheet(context, ref, a['surah'], a['ayah'], word: w['p']); }),
        ]);
      });
}

/// The person tells reviewers about a possible mistake; they are thanked and later see what was done.
Future<void> reportSheet(BuildContext context, WidgetRef ref, int surah, int ayah, {int? word}) {
  final kinds = ['TYPO', 'MEANING', 'TRANSLATION', 'AUDIO', 'OTHER'];
  final names = [t('Spelling in Arabic', 'আরবি বানান'), t('Word meaning', 'শব্দের অর্থ'), t('Translation', 'অনুবাদ'), t('Audio', 'অডিও'), t('Other', 'অন্য কিছু')];
  var kind = word != null ? 'MEANING' : 'TRANSLATION';
  final msg = TextEditingController();
  return sheet(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(t('Report a mistake', 'ভুল জানান'), (ty) => ty.titleM), gap4,
        Tx('${n(surah)}:${n(ayah)}${word != null ? ' · ${t('word $word', 'শব্দ ${n(word)}')}' : ''}', (ty) => ty.caption, color: c.ds.text2), gap12,
        Chips(names, isOn: (i) => kinds[i] == kind, onTap: (i) => set(() => kind = kinds[i])), gap12,
        Field(t('What looks wrong?', 'কী ভুল মনে হচ্ছে?'), msg, lines: 3), gap16,
        Btn(t('Send to reviewers', 'যাচাইকারীদের পাঠান'), onTap: () async {
          final ok = await attempt(c, () async {
            final r = await ref.api.post('/quran/reports', {'surah': surah, 'ayah': ayah, 'wordPosition': ?word, 'kind': kind, 'message': msg.text.trim()});
            if (c.mounted) toast(c, lx((r as Map)['message']));
          });
          if (ok && c.mounted) Navigator.pop(c);
        }),
      ])));
}

// ---- Bookmarks, notes and my reports -----------------------------------------------------------------------------------

class QuranSavedScreen extends ConsumerWidget {
  const QuranSavedScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final st = ref.watch(qStateProvider).value;
    final surahs = ref.watch(qSurahsProvider).value ?? const [];
    String name(int s) => lx(surahs.cast<Map?>().firstWhere((x) => x?['number'] == s, orElse: () => null)?['name']);
    return Load('/quran/bookmarks', (b) => Screen(back: true, title: t('Bookmarks and notes', 'বুকমার্ক ও নোট'), children: [
          Sec(t('Bookmarks', 'বুকমার্ক')),
          if ((b as List).isEmpty) Empty(t('No bookmarks yet', 'এখনো বুকমার্ক নেই'), t('Tap ⋯ on an ayah to bookmark it.', 'কোনো আয়াতে ⋯ চেপে বুকমার্ক করুন।'), icon: LucideIcons.bookmark),
          if (b.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
            for (final m in b) RowTile('${lx(m['name'])} ${n(m['surah'])}:${n(m['ayah'])}', icon: LucideIcons.bookmark, chev: true, onTap: () => context.push('/quran/${m['surah']}?a=${m['ayah']}')),
          ])),
          if (st != null && (st['notes'] as List? ?? const []).isNotEmpty) ...[
            Sec(t('My notes', 'আমার নোট')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
              for (final x in (st['notes'] as List)) RowTile('${name(x['surah'])} ${n(x['surah'])}:${n(x['ayah'])}', sub: x['text'], icon: LucideIcons.notebookPen, toneIndex: 2, chev: true, onTap: () => context.push('/quran/${x['surah']}?a=${x['ayah']}')),
            ])),
          ],
          if (ref.on('faith.quran.report')) Load('/quran/reports/mine', (r) {
            final rows = r as List;
            if (rows.isEmpty) return const SizedBox.shrink();
            String status(String s) => switch (s) { 'ACCEPTED' => t('Fixed, thank you', 'ঠিক করা হয়েছে, ধন্যবাদ'), 'REJECTED' => t('Checked: not a mistake', 'যাচাই হয়েছে: ভুল নয়'), _ => t('Waiting for review', 'যাচাইয়ের অপেক্ষায়') };
            return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Sec(t('My reports', 'আমার পাঠানো ভুল')), gap8,
              Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
                for (final x in rows) RowTile('${name(x['surah'])} ${n(x['surah'])}:${n(x['ayah'])}', sub: '${status(x['status'])}${x['reason'] != null ? ' · ${x['reason']}' : ''}', icon: LucideIcons.flag, toneIndex: x['status'] == 'OPEN' ? 3 : 1),
              ])),
            ]);
          }, bare: true),
          Tx(t('Notes and highlights are private to you.', 'নোট ও হাইলাইট শুধু আপনি দেখতে পান।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]));
  }
}

// ---- Search ------------------------------------------------------------------------------------------------------------

class QuranSearchScreen extends ConsumerStatefulWidget {
  const QuranSearchScreen({super.key});
  @override
  ConsumerState<QuranSearchScreen> createState() => _SearchState();
}

class _SearchState extends ConsumerState<QuranSearchScreen> {
  final q = TextEditingController();
  Map? res;
  bool busy = false;
  Timer? _deb;

  void _run(String v) {
    _deb?.cancel();
    _deb = Timer(const Duration(milliseconds: 400), () async {
      if (v.trim().length < 2) { setState(() => res = null); return; }
      setState(() => busy = true);
      try { final r = await ref.api.get('/quran/search?q=${Uri.encodeQueryComponent(v.trim())}'); if (mounted) setState(() => res = r as Map); } catch (_) {}
      if (mounted) setState(() => busy = false);
    });
  }

  @override
  void dispose() { _deb?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final surahs = (res?['surahs'] as List?) ?? const [];
    final ayahs = (res?['ayahs'] as List?) ?? const [];
    return Screen(back: true, title: t('Search the Quran', 'কুরআনে খুঁজুন'), children: [
      Field(t('Word or phrase', 'শব্দ বা বাক্যাংশ'), q, hint: t('Arabic, Bangla or English', 'আরবি, বাংলা বা ইংরেজি'), autofocus: true, onChanged: _run),
      if (busy) const LinearProgressIndicator(minHeight: 2),
      if (res != null && surahs.isEmpty && ayahs.isEmpty) Empty(t('Nothing found', 'কিছু পাওয়া যায়নি'), t('Try a shorter word.', 'ছোট কোনো শব্দ দিয়ে চেষ্টা করুন।'), icon: LucideIcons.searchX),
      for (final s in surahs) RowTile(lx(s['name']), sub: lx(s['meaning']), icon: LucideIcons.bookOpenText, chev: true, onTap: () => context.push('/quran/${s['number']}')),
      if (ayahs.isNotEmpty) Tx(t('${ayahs.length} ayahs', '${n(ayahs.length)}টি আয়াত'), (ty) => ty.label, color: ds.text2),
      for (final a in ayahs) Box(onTap: () => context.push('/quran/${a['surah']}?a=${a['ayah']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx('${n(a['surah'])}:${n(a['ayah'])}', (ty) => ty.caption, color: ds.brand), gap4,
        Text(a['arabic'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, maxLines: 3, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 20, height: 1.8, color: ds.text)), gap4,
        Tx(Lang.bn ? a['bn'] : a['en'], (ty) => ty.bodyM, color: ds.text2, max: 3),
      ])),
    ]);
  }
}

// ---- Hifz: spaced revision of memorised ranges, Juz Amma first -----------------------------------------------------------

class HifzScreen extends ConsumerWidget {
  const HifzScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/quran/hifz', (d) {
        final ds = context.ds;
        final items = (d['items'] as List?) ?? const [];
        final suggest = (d['suggest'] as List?) ?? const [];
        final due = items.where((i) => i['due'] == true).toList();
        Future<void> add(int surah, {int? from, int? to}) async {
          if (await attempt(context, () => ref.api.post('/quran/hifz', {'surah': surah, 'from': ?from, 'to': ?to}))) ref.reload(['/quran/hifz', '/home']);
        }
        return Screen(back: true, title: t('Hifz', 'হিফজ'), sub: t('Memorise a little, revise at the right time', 'অল্প অল্প মুখস্থ, সঠিক সময়ে রিভিশন'), children: [
          Box(color: ds.primarySoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(LucideIcons.brain, color: ds.brand), gap12,
            Expanded(child: Tx(t('Each range comes back for revision after 1, 2, 4, 7, 15, 30, 60 and 120 days. If you forget, it comes back tomorrow and steps back a little. The revision shows on your Today list.',
                'প্রতিটি অংশ ১, ২, ৪, ৭, ১৫, ৩০, ৬০ ও ১২০ দিন পর রিভিশনে ফিরে আসে। ভুলে গেলে কালই আবার আসবে, একটু পিছিয়ে। রিভিশন আপনার আজকের তালিকায় দেখাবে।'), (ty) => ty.bodyM)),
          ])),
          if (due.isNotEmpty) Sec(t('Revise today', 'আজকের রিভিশন')),
          for (final i in due) _HifzCard(i as Map),
          if (items.length > due.length) Sec(t('Coming up', 'সামনে')),
          for (final i in items.where((i) => i['due'] != true)) _HifzCard(i as Map),
          if (items.isEmpty) Empty(t('Start with a short surah', 'একটি ছোট সূরা দিয়ে শুরু করুন'), t('Juz Amma is a good place to begin.', 'আমপারা দিয়ে শুরু করা ভালো।'), icon: LucideIcons.sprout),
          if (suggest.isNotEmpty) ...[
            Sec(t('Add next (Juz Amma)', 'এরপর যোগ করুন (আমপারা)')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
              for (final s in suggest) RowTile(lx(s['name']), sub: t('${s['ayahs']} ayahs', '${n(s['ayahs'])} আয়াত'), icon: LucideIcons.plus, toneIndex: 1, onTap: () => add(s['surah'])),
            ])),
          ],
          Btn(t('Add another range', 'অন্য অংশ যোগ করুন'), kind: BtnKind.secondary, icon: LucideIcons.plus, onTap: () async {
            final v = await askFields(context, t('Add a range', 'অংশ যোগ করুন'), [(t('Surah number', 'সূরা নম্বর'), TextInputType.number), (t('From ayah', 'যে আয়াত থেকে'), TextInputType.number), (t('To ayah', 'যে আয়াত পর্যন্ত'), TextInputType.number)], action: t('Add', 'যোগ করুন'));
            if (v == null || int.tryParse(v[0]) == null) return;
            await add(int.parse(v[0]), from: int.tryParse(v[1]), to: int.tryParse(v[2]));
          }),
        ]);
      });
}

class _HifzCard extends ConsumerWidget {
  const _HifzCard(this.i);
  final Map i;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final next = DateTime.tryParse(i['nextReviewAt'] ?? '')?.toLocal();
    final days = next == null ? 0 : next.difference(DateTime.now()).inHours / 24;
    final when = i['due'] == true ? t('Due now', 'এখন রিভিশন') : t('In ${days.ceil()} days', '${n(days.ceil())} দিন পর');
    Future<void> review(String r) async {
      final ok = await attempt(context, () async {
        final res = await ref.api.post('/quran/hifz/${i['id']}/review', {'result': r}) as Map;
        if (context.mounted) toast(context, r == 'AGAIN' ? t('No problem. It comes back tomorrow.', 'সমস্যা নেই। কাল আবার আসবে।') : t('Next revision in ${res['nextIn']} days', 'পরের রিভিশন ${n(res['nextIn'])} দিন পর'));
      });
      if (ok) ref.reload(['/quran/hifz', '/home']);
    }
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${lx(i['name'])} ${n(i['fromAyah'])}–${n(i['toAyah'])}', (ty) => ty.titleS),
          Tx('${t('Stage ${(i['stage'] as int) + 1} of 8', 'ধাপ ${n((i['stage'] as int) + 1)}/৮')} · $when', (ty) => ty.caption, color: i['due'] == true ? ds.brand : ds.text2),
        ])),
        IconButton(icon: Icon(LucideIcons.bookOpenText, color: ds.brand), tooltip: t('Practise', 'অনুশীলন'), onPressed: () => context.push('/quran/${i['surah']}?a=${i['fromAyah']}')),
        IconButton(icon: Icon(LucideIcons.trash2, size: 18, color: ds.icon), onPressed: () async {
          if (!await confirm(context, t('Stop revising this?', 'এটির রিভিশন বন্ধ করবেন?'), t('Its revision task leaves your Today list.', 'এর রিভিশন কাজটি আজকের তালিকা থেকে সরে যাবে।'), t('Stop', 'বন্ধ করুন'), danger: true)) return;
          await ref.api.delete('/quran/hifz/${i['id']}');
          ref.reload(['/quran/hifz', '/home']);
        }),
      ]),
      ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: ((i['stage'] as int) + 1) / 8, minHeight: 6, color: ds.accent, backgroundColor: ds.primarySoft)),
      if (i['due'] == true) ...[gap12, Row(children: [
        Expanded(child: Btn(t('Forgot some', 'কিছু ভুলেছি'), kind: BtnKind.secondary, onTap: () => review('AGAIN'))), gap12,
        Expanded(child: Btn(t('I remember', 'মনে আছে'), onTap: () => review('REMEMBERED'))),
      ])],
    ]));
  }
}
