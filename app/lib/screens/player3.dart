import 'dart:async';

import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ui/kit.dart';
import '../ui/more.dart';
import '../ui/pose.dart';
import '../ui/video.dart';

/// Guided player v3 (Phase 3 Part 9): animated demo, rep counter, sets, automatic rest and auto-next.
/// A step runs: get ready (3-2-1) -> counted reps or a timer per set -> rest -> next set ... -> next exercise preview.
/// Every pause, -/+ correction, "I can't" and skip is written to the session log.
class PlayerScreen extends ConsumerStatefulWidget {
  const PlayerScreen({super.key, required this.slug, this.taskId, this.keep = false, this.kidTaskId});
  final String slug;
  final String? taskId;
  /// Kid Mode: the child's task this routine completes (no personal session is recorded).
  final String? kidTaskId;
  bool get kid => kidTaskId != null;
  /// Keep the original routine on a period day instead of the gentle swap (Phase 3 Part 4.3).
  final bool keep;
  @override
  ConsumerState<PlayerScreen> createState() => _PlayerState();
}

enum _Ph { intro, ready, work, rest, next, done }

const _bnWords = ['শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়', 'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ', 'বিশ'];

class _PlayerState extends ConsumerState<PlayerScreen> with WidgetsBindingObserver {
  Map? r;
  /// Phase 4 4.14: prayer routines run in Learn mode (full text, read aloud, your pace) or Practice mode (timed, auto-next).
  bool learn = true;
  /// Phase 4 4.7: a saved spot from an earlier exit, offered as "Continue".
  Map? resume;
  List? checks;
  final answers = <int, int>{};
  Object? err;
  String? sessionId;
  _Ph ph = _Ph.intro;
  int i = 0, set = 0, count = 0, elapsed = 0, left = 0, pauses = 0, adjusted = 0, restTotal = 0;
  bool paused = false, busy = false, mirror = false, slow = false, front = false;
  Timer? tick, repTimer;
  DateTime? started, pausedAt;
  int pausedMs = 0;
  String? feedback;
  final log = <Map<String, dynamic>>[];
  final skipped = <String>[];
  final ratings = <String, String>{};
  final cant = <String>{};
  final tts = FlutterTts();
  bool bnVoice = false;

  List get steps => (r?['steps'] as List?) ?? const [];
  Map get step => steps[i] as Map;
  Map get item => (step['item'] as Map?) ?? const {};
  Map? get anim => step['animation'] as Map?;
  Map? get plan => step['plan'] as Map?;
  String get unit => plan?['unit'] ?? 'reps';
  int get sets => (plan?['sets'] as int?) ?? 1;
  int get target { final p = (plan?['perSet'] as List?) ?? const []; return p.isEmpty ? 0 : (p[set.clamp(0, p.length - 1)] as num).toInt(); }
  int get repMs => ((anim?['repDurationMs'] as num?) ?? 2000).toInt();
  bool get hold => anim?['hold'] == true || unit == 'sec';
  DemoPrefs get prefs => ref.read(demoPrefsProvider);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    ref.read(apiProvider).get('/routines/${widget.slug}${widget.keep ? '?keep=1' : ''}').then((v) => setState(() { r = v as Map; resume = _saved(); }), onError: (e) => setState(() => err = e));
    _voice();
  }

  // ---- 4.7 resume after exit ------------------------------------------------------------------------------------------
  String get _key => 'player_${widget.slug}';
  Map? _saved() {
    if (widget.kid) return null;
    final raw = ref.read(prefsProvider).getString(_key);
    if (raw == null) return null;
    try {
      final m = jsonDecode(raw) as Map;
      final at = DateTime.tryParse('${m['at']}');
      if (at == null || DateTime.now().difference(at).inHours >= 12 || (m['i'] as int) >= steps.length) return null;
      return m;
    } catch (_) { return null; }
  }
  void _save() {
    if (widget.kid || sessionId == null) return;
    ref.read(prefsProvider).setString(_key, jsonEncode({'i': i, 'set': set, 'session': sessionId, 'log': log, 'skipped': skipped, 'started': started?.toIso8601String(), 'at': DateTime.now().toIso8601String(), 'learn': learn}));
  }
  void _clearSaved() => ref.read(prefsProvider).remove(_key);

  Future<void> _resume() async {
    final m = resume!;
    setState(() {
      sessionId = m['session'];
      i = m['i'] as int; set = (m['set'] as int?) ?? 0;
      log..clear()..addAll(((m['log'] as List?) ?? const []).map((e) => (e as Map).cast<String, dynamic>()));
      skipped..clear()..addAll(((m['skipped'] as List?) ?? const []).cast<String>());
      started = DateTime.tryParse('${m['started']}') ?? DateTime.now();
      learn = m['learn'] != false;
      resume = null;
    });
    _ready(first: true);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Leaving the app pauses the session and keeps the spot, so it can continue later.
    if (state == AppLifecycleState.paused && (ph == _Ph.work || ph == _Ph.rest || ph == _Ph.ready)) {
      if (!paused) _togglePause();
      _save();
    }
  }

  /// 4.7: about how long is left, from the plan of the steps still to come.
  int get _secondsLeft {
    var sec = 0;
    for (var k = i; k < steps.length; k++) {
      final s = steps[k] as Map;
      final p = s['plan'] as Map?;
      final a = s['animation'] as Map?;
      final from = k == i ? set : 0;
      if (p == null) { sec += ((s['durationSec'] as num?) ?? 30).toInt(); continue; }
      final per = ((p['perSet'] as List?) ?? const []).map((x) => (x as num).toInt()).toList();
      for (var z = from; z < per.length; z++) {
        sec += p['unit'] == 'sec' ? per[z] : (per[z] * (((a?['repDurationMs'] as num?) ?? 2000) / 1000)).round();
        if (z < per.length - 1) sec += ((s['restSec'] as num?) ?? 30).toInt();
      }
    }
    return sec;
  }

  bool get isPrayer => r?['type'] == 'PRAYER';

  // ---- 4.15 sick check before exercise and recovery --------------------------------------------------------------------
  Future<bool> _sickCheck() async {
    final type = r?['type'];
    if (widget.kid || (type != 'EXERCISE' && type != 'RECOVERY' && type != 'STRETCH')) return true;
    final prefs = ref.read(prefsProvider);
    final today = DateTime.now().toIso8601String().substring(0, 10);
    if (prefs.getString('sickcheck_day') == today) return true;
    final picked = <String>{};
    final items = [('fever', t('Fever', 'জ্বর')), ('pain', t('New pain or injury', 'নতুন ব্যথা বা চোট')), ('dizzy', t('Dizzy or faint', 'মাথা ঘোরা বা দুর্বল')), ('chest', t('Chest pain', 'বুকে ব্যথা')), ('breath', t('Short of breath at rest', 'বিশ্রামেও শ্বাসকষ্ট'))];
    final go = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(t('Quick check before you start', 'শুরুর আগে ছোট্ট যাচাই'), (ty) => ty.titleM), gap4,
      Tx(t('Tick anything you have today.', 'আজ যা আছে তাতে টিক দিন।'), (ty) => ty.bodyM, color: c.ds.text2), gap12,
      for (final (k, l) in items) RowTile(l, trail: Sw(picked.contains(k), onChanged: (v) => set(() => v ? picked.add(k) : picked.remove(k)))),
      gap12,
      Btn(picked.isEmpty ? t('I feel fine, start', 'ভালো আছি, শুরু করি') : t('Continue', 'এগিয়ে যান'), onTap: () => Navigator.pop(c, true)),
    ])));
    if (go != true) return false;
    final res = await ref.api.post('/health/sick-check', {for (final k in picked) k: true}) as Map;
    prefs.setString('sickcheck_day', today);
    if (res['go'] == true) return true;
    if (!mounted) return false;
    ref.reload(['/home']);
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [Icon(res['urgent'] == true ? LucideIcons.siren : LucideIcons.bedDouble, color: res['urgent'] == true ? Ds.danger : Ds.info), gap12, Expanded(child: Tx(res['urgent'] == true ? t('Please get help now', 'এখনই সাহায্য নিন') : t('Rest today', 'আজ বিশ্রাম নিন'), (ty) => ty.titleM))]),
      gap12, Tx(lx(res['message']), (ty) => ty.bodyM), gap16,
      if (res['urgent'] == true) ...[Btn(t('Call 999', '৯৯৯-এ কল করুন'), icon: LucideIcons.phone, onTap: () => launchUrl(Uri.parse('tel:999'))), gap8],
      Btn(t('OK', 'ঠিক আছে'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c)),
    ]));
    return false;
  }

  // ---- 4.6 pain stops the session and opens the safety sheet -------------------------------------------------------------
  Future<void> _painStop() async {
    tick?.cancel();
    repTimer?.cancel();
    tts.stop();
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [const Icon(LucideIcons.shieldAlert, color: Ds.danger), gap12, Expanded(child: Tx(t('We stopped the session', 'সেশন থামানো হলো'), (ty) => ty.titleM))]),
      gap12,
      Tx(t('Pain is a signal to stop. Rest, and do not push through it today.', 'ব্যথা মানে থামার সংকেত। বিশ্রাম নিন, আজ জোর করে চালিয়ে যাবেন না।'), (ty) => ty.bodyM), gap8,
      Tx(t('Get help now if you have chest pain, trouble breathing, fainting, or pain that is severe or does not ease.', 'বুকে ব্যথা, শ্বাসকষ্ট, অজ্ঞান ভাব, বা তীব্র অথবা না কমা ব্যথা হলে এখনই সাহায্য নিন।'), (ty) => ty.bodyM, color: c.ds.text2), gap16,
      Btn(t('Rest today (pause exercise)', 'আজ বিশ্রাম (ব্যায়াম থামান)'), icon: LucideIcons.bedDouble, onTap: () async { Navigator.pop(c); await ref.api.post('/health/sick-check', {'pain': true}); ref.reload(['/home']); }), gap8,
      Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.secondary, icon: LucideIcons.phone, onTap: () => launchUrl(Uri.parse('tel:999'))), gap8,
      Btn(t('Close', 'বন্ধ করুন'), kind: BtnKind.text, onTap: () => Navigator.pop(c)),
    ]));
    _finishUi();
  }

  /// 4.5: two to four plain lines on what this routine does (no promises), with references where the content has them.
  List<String> get _benefits {
    final out = <String>[];
    for (final s in steps) {
      for (final b in (((s as Map)['item']?['benefits'] as List?) ?? const [])) {
        final x = lx(b);
        if (x.isNotEmpty && !out.contains(x)) out.add(x);
        if (out.length >= 4) return out;
      }
    }
    return out;
  }

  /// 4.16: a video link (YouTube or any https video) from admin, opened at its start second.
  Map? get _link {
    final a = anim;
    if (a == null || a['linkUrl'] == null || a['linkOk'] == false) return null;
    return a;
  }
  Future<void> _openLink(Map a) async {
    var u = Uri.parse(a['linkUrl']);
    final st = (a['linkStart'] as num?)?.toInt();
    if (st != null && st > 0) u = u.replace(queryParameters: {...u.queryParameters, 't': '$st', 'start': '$st'});
    if (!paused) _togglePause();
    await launchUrl(u, mode: LaunchMode.externalApplication);
  }

  Future<void> _voice() async {
    try {
      if (Lang.bn) bnVoice = (await tts.isLanguageAvailable('bn-BD')) == true || (await tts.isLanguageAvailable('bn-IN')) == true;
      await tts.setLanguage(bnVoice ? 'bn-BD' : 'en-US');
      await tts.setSpeechRate(0.5);
    } catch (_) {/* no voice on this device: counting still shows on screen */}
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    tick?.cancel();
    repTimer?.cancel();
    tts.stop();
    super.dispose();
  }

  bool get _voiceOn => prefs.voice && ref.read(featuresProvider)['programs.player.voiceCount'] != 'OFF';
  void say(String bn, String en) { if (_voiceOn) tts.speak(bnVoice ? bn : en); }
  String _word(int k) => bnVoice ? (k < _bnWords.length ? _bnWords[k] : n(k)) : '$k';

  // ---- flow --------------------------------------------------------------------------------------------------------

  Future<void> start() async {
    if (!await _sickCheck()) return;
    setState(() => busy = true);
    try {
      if (!widget.kid) {
        final s = await ref.api.post('/sessions', {'routine': r?['slug'] ?? widget.slug, 'userTaskId': ?widget.taskId}) as Map;
        sessionId = s['id'];
      }
      started = DateTime.now();
      _clearSaved();
      setState(() { busy = false; i = 0; set = 0; });
      _ready(first: true);
    } catch (e) {
      setState(() => busy = false);
      if (mounted) toast(context, e.toString());
    }
  }

  void _countdown(int secs, void Function() onEnd, {void Function(int left)? each}) {
    tick?.cancel();
    left = secs;
    tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (paused || !mounted) return;
      setState(() => left--);
      each?.call(left);
      if (left <= 0) { tick?.cancel(); onEnd(); }
    });
  }

  /// Get ready: the demo plays slowly, the voice says the key cue, then 3-2-1.
  void _ready({bool first = false}) {
    repTimer?.cancel();
    setState(() { ph = _Ph.ready; count = 0; elapsed = 0; });
    final cue = _cue();
    _save();
    if (set == 0) {
      // 4.16 text + voice fallback: in Learn mode, or when there is no demo, the whole instruction is read aloud.
      final full = isPrayer && learn || (anim == null && step['video'] == null);
      final lines = ((item['steps'] as List?) ?? const []).map((x) => (x as Map)['text']).toList();
      if (full && lines.isNotEmpty) { say('${lx(item['name'])}। ${lines.map((x) => (x as Map?)?['bn'] ?? '').join('। ')}', '${lx(item['name'])}. ${lines.map((x) => (x as Map?)?['en'] ?? '').join('. ')}'); }
      else { say('${lx(item['name'])}। ${cue?['bn'] ?? ''}', '${lx(item['name'])}. ${cue?['en'] ?? ''}'); }
    }
    _countdown(set == 0 ? 5 : 3, _work, each: (l) { if (l > 0 && l <= 3) { HapticFeedback.selectionClick(); if (set > 0 || l < 3) say(_word(l), '$l'); } });
  }

  Map? _cue() {
    final fc = item['formCue'];
    if (fc is Map) return fc;
    for (final f in (anim?['keyframes'] as List?) ?? const []) { if ((f as Map)['cue'] != null) return f['cue'] as Map; }
    return null;
  }

  void _work() {
    tick?.cancel();
    setState(() { ph = _Ph.work; count = 0; elapsed = 0; pauses = 0; adjusted = 0; pausedMs = 0; });
    if (plan == null) {
      // Practice mode (prayer): each step gets its own time, then moves on by itself. Learn mode: your pace, tap Done.
      if (isPrayer && !learn) {
        final secs = ((step['durationSec'] as num?) ?? 20).toInt();
        restTotal = secs;
        _countdown(secs, _endSet);
      }
      return;
    }
    if (unit == 'sec') {
      say('শুরু', 'Go');
      tick = Timer.periodic(const Duration(seconds: 1), (_) {
        if (paused || !mounted) return;
        setState(() => elapsed++);
        final rem = target - elapsed;
        if (rem == 10 && target >= 20) say('আর দশ সেকেন্ড', 'Ten seconds left');
        if (rem > 0 && rem <= 3) HapticFeedback.selectionClick();
        if (elapsed >= target) _endSet();
      });
      return;
    }
    final auto = !prefs.selfCount && ref.read(featuresProvider)['programs.player.repCounter'] != 'OFF';
    if (auto) {
      repTimer = Timer.periodic(Duration(milliseconds: repMs * (slow ? 2 : 1)), (_) {
        if (paused || !mounted) return;
        _rep(1);
      });
    }
  }

  void _rep(int d) {
    setState(() {
      count = (count + d).clamp(0, 999);
      if (d != 1 || repTimer == null) adjusted += d.abs();
    });
    if (d > 0) {
      HapticFeedback.lightImpact();
      say(_word(count), '$count');
    }
    if (count >= target && target > 0) _endSet();
  }

  void _endSet({bool cantDo = false}) {
    tick?.cancel();
    repTimer?.cancel();
    repTimer = null;
    final slug = step['itemSlug'] as String;
    log.add({'item': slug, 'set': set + 1, 'of': sets, 'unit': unit, 'target': target, 'done': unit == 'sec' ? elapsed : count, 'cant': cantDo, 'pauses': pauses, 'pausedMs': pausedMs, 'adjusted': adjusted});
    if (cantDo) cant.add(slug);
    final restOn = ref.read(featuresProvider)['programs.player.autoRest'] != 'OFF';
    if (set < sets - 1 && !cantDo) {
      final rest = ((step['restSec'] as num?) ?? 30).toInt();
      if (!restOn || rest <= 0) { set++; return _ready(); }
      restTotal = rest;
      setState(() => ph = _Ph.rest);
      say('বিশ্রাম', 'Rest');
      _countdown(rest, () { set++; _ready(); }, each: (l) { if (l > 0 && l <= 3) { SystemSound.play(SystemSoundType.click); HapticFeedback.mediumImpact(); } });
      return;
    }
    _endExercise();
  }

  void _endExercise() {
    tick?.cancel();
    repTimer?.cancel();
    if (i >= steps.length - 1) return _finishUi();
    setState(() => ph = _Ph.next);
    if (ref.read(featuresProvider)['programs.player.autoNext'] != 'OFF') _countdown(8, _goNext);
  }

  void _goNext() {
    tick?.cancel();
    setState(() { i++; set = 0; });
    _ready();
  }

  void _finishUi() {
    tick?.cancel();
    repTimer?.cancel();
    _clearSaved();
    if (!widget.kid && '${r?['slug']}'.endsWith('-learn')) {
      ref.api.get('/routines/${r!['slug']}/check').then((v) { if (mounted) setState(() => checks = v as List); }, onError: (_) {});
    }
    say('দারুণ! শেষ হয়েছে।', 'Well done! All finished.');
    setState(() {
      ph = _Ph.done;
      for (final s in steps) {
        final m = s as Map;
        if (m['plan']?['fromJourney'] != null) ratings.putIfAbsent(m['itemSlug'], () => cant.contains(m['itemSlug']) ? 'CANT' : 'OK');
      }
    });
  }

  void _togglePause() {
    setState(() {
      paused = !paused;
      if (paused) { pauses++; pausedAt = DateTime.now(); tts.stop(); } else if (pausedAt != null) { pausedMs += DateTime.now().difference(pausedAt!).inMilliseconds; }
    });
  }

  Future<void> _skip() async {
    final reasons = [('PAIN', t('It hurts', 'ব্যথা লাগছে')), ('TOO_HARD', t('Too hard for now', 'এখন খুব কঠিন')), ('NO_SPACE', t('No space or equipment', 'জায়গা বা সরঞ্জাম নেই')), ('LATER', t('I will do it later', 'পরে করব')), ('OTHER', t('Something else', 'অন্য কারণ'))];
    final why = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Tx(t('Why skip this one?', 'কেন বাদ দিচ্ছেন?'), (ty) => ty.titleM)),
      for (final (k, l) in reasons) RowTile(l, onTap: () => Navigator.pop(c, k)),
    ]));
    if (why == null) return;
    final slug = step['itemSlug'] as String;
    skipped.add(slug);
    log.add({'item': slug, 'set': set + 1, 'of': sets, 'skipped': true, 'reason': why, 'done': unit == 'sec' ? elapsed : count, 'target': target});
    if (why == 'PAIN') {
      ratings[slug] = 'PAIN';
      return _painStop();
    }
    _endExercise();
  }

  Future<void> finish() async {
    setState(() => busy = true);
    try {
      final mins = started == null ? 1 : (DateTime.now().difference(started!).inSeconds / 60).ceil();
      final doneSteps = steps.where((s) => !skipped.contains(s['itemSlug']) && log.any((l) => l['item'] == s['itemSlug'] && l['skipped'] != true) || ((s as Map)['plan'] == null && !skipped.contains(s['itemSlug']))).length;
      if (widget.kid) {
        await ref.api.post('/kid/tasks/${widget.kidTaskId}/done', {'routine': true});
        ref.reload(['/kid']);
        if (mounted) context.pop(true);
        return;
      }
      final res = await ref.api.post('/sessions/$sessionId/finish', {'stepsDone': doneSteps, 'skipped': skipped, 'feedback': ?feedback, 'minutes': mins, 'log': log, 'ratings': ratings}) as Map;
      ref.reload(['/home', '/fitness', '/sessions', '/milestones', '/journey']);
      if (!mounted) return;
      celebrate(context, res);
      final msg = res['message'];
      if (msg != null) toast(context, lx(msg));
      if ((res['paused'] as List?)?.isNotEmpty == true) toast(context, t('We paused that movement on your journey. Rest it until it feels fine.', 'যাত্রায় ওই ব্যায়ামটি থামিয়ে রাখা হলো। ভালো না লাগা পর্যন্ত বিশ্রাম দিন।'));
      context.pop();
    } catch (e) {
      setState(() => busy = false);
      if (mounted) toast(context, e.toString());
    }
  }

  // ---- screens -----------------------------------------------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    if (err != null) return Screen(back: true, title: t('Routine', 'রুটিন'), children: [Empty(t('Could not open this routine', 'রুটিনটি খোলা যায়নি'), err.toString(), icon: LucideIcons.circleAlert)]);
    if (r == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return switch (ph) { _Ph.intro => _intro(context), _Ph.done => _done(context), _ => _play(context) };
  }

  String _dose(Map s) {
    final p = s['plan'] as Map?;
    if (p != null) {
      final per = (p['perSet'] as List).map((x) => (x as num).toInt()).toList();
      final same = per.every((x) => x == per.first);
      final each = p['unit'] == 'sec' ? (same ? minSec(per.first) : per.map(minSec).join(' + ')) : (same ? t('${per.first} reps', '${n(per.first)} বার') : per.map(n).join(' + '));
      return [
        if (per.length > 1 && same) '${n(per.length)} × $each' else each,
        if (p['fromJourney'] != null) t('your level', 'আপনার লেভেল'),
        if (s['side'] != null && s['side'] != 'NONE') t('each side', 'প্রতি পাশে'),
      ].join(' · ');
    }
    return [
      if (s['count'] != null) t('Count ${s['count']}', '${n(s['count'])} বার গুনুন'),
      if (s['side'] != null && s['side'] != 'NONE') t('each side', 'প্রতি পাশে'),
      if (s['count'] == null) t('At your pace', 'নিজের গতিতে'),
    ].join(' · ');
  }

  Widget _intro(BuildContext context) {
    final ds = context.ds;
    final safety = r!['safety'] as Map?;
    final red = safety?['level'] == 'RED';
    final swap = r!['swap'] as Map?;
    final first = steps.isEmpty ? null : (steps.first as Map)['animation'] as Map?;
    final demoOn = ref.on('programs.player.demoAnimation');
    final dp = ref.watch(demoPrefsProvider);
    return Screen(back: true, title: lx(r!['title']), sub: lx(r!['summary']), children: [
      if (first != null && demoOn) Box(pad: const EdgeInsets.fromLTRB(8, 12, 8, 4), child: PoseDemo(first, height: 180)) else Img(r!['coverKey'] ?? 'art-plank', h: 170, radius: 24),
      Stats([(t('${r!['durationMin']} min', '${n(r!['durationMin'])} মিনিট'), t('Time', 'সময়')), (n(steps.length), t('Steps', 'ধাপ')), (r!['factor'] == 1 || r!['factor'] == 1.0 ? t('Normal', 'স্বাভাবিক') : '×${n(r!['factor'])}', t('Your dose', 'আপনার মাত্রা'))]),
      if (r!['reviewed'] == false) ReviewNote(faith: r!['type'] == 'PRAYER'),
      if (r!['cycleSwap'] != null) Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Icon(LucideIcons.flower2, color: ds.brand), gap8, Expanded(child: Tx(lx(r!['cycleSwap']['reason']), (ty) => ty.bodyM))]),
        gap8, Btn(t('Do “${lx(r!['cycleSwap']['from']['title'])}” anyway', 'তবুও “${lx(r!['cycleSwap']['from']['title'])}” করুন'), kind: BtnKind.text,
            onTap: () => context.pushReplacement('/play/${r!['cycleSwap']['from']['slug']}?keep=1${widget.taskId == null ? '' : '&task=${widget.taskId}'}')),
      ])),
      if (r!['cycleLight'] == true) Box(color: ds.primarySoft, shadow: false, child: Row(children: [
        Icon(LucideIcons.flower2, color: ds.brand), gap8,
        Expanded(child: Tx(t('Period day: about 30% lighter today.', 'পিরিয়ডের দিন: আজ প্রায় ৩০% হালকা।'), (ty) => ty.bodyM)),
        TextButton(onPressed: () => context.pushReplacement('/play/${widget.slug}?keep=1${widget.taskId == null ? '' : '&task=${widget.taskId}'}'), child: Text(t('Full dose', 'পূর্ণ মাত্রা'))),
      ])),
      if (safety != null && safety['level'] != 'GREEN') Box(color: red ? ds.dangerSoft : ds.warningSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SafetyBadge(safety['level']), gap8,
        for (final x in (safety['reasons'] as List? ?? const [])) Padding(padding: const EdgeInsets.only(bottom: 4), child: Tx('• ${lx(x)}', (ty) => ty.bodyM)),
        if (swap != null) ...[gap8, Btn(t('Try “${lx(swap['title'])}” instead', 'এর বদলে “${lx(swap['title'])}” করুন'), kind: BtnKind.secondary, onTap: () => context.pushReplacement('/play/${swap['slug']}${widget.taskId == null ? '' : '?task=${widget.taskId}'}'))],
      ])),
      if (resume != null) Box(color: ds.primarySoft, shadow: false, child: Row(children: [
        Icon(LucideIcons.history, color: ds.brand), gap12,
        Expanded(child: Tx(t('You stopped at step ${(resume!['i'] as int) + 1} of ${steps.length}. Continue from there?', '${n(steps.length)}টির মধ্যে ${n((resume!['i'] as int) + 1)} নম্বর ধাপে থেমেছিলেন। সেখান থেকে চালাবেন?'), (ty) => ty.bodyM)),
        TextButton(onPressed: _resume, child: Text(t('Continue', 'চালিয়ে যান'))),
      ])),
      if (_benefits.isNotEmpty) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [const IconBadge(LucideIcons.heartHandshake, size: 32), gap12, Expanded(child: Tx(isPrayer ? t('About this', 'এ সম্পর্কে') : t('What it does', 'এটি কী করে'), (ty) => ty.titleS))]), gap8,
        for (final b in _benefits) Padding(padding: const EdgeInsets.only(bottom: 4), child: Tx('• $b', (ty) => ty.bodyM)),
        Tx(isPrayer ? t('From the Qur’an and hadith where a reference is shown.', 'যেখানে সূত্র দেওয়া আছে তা কুরআন ও হাদিস থেকে।') : t('General benefits, not a promise of results.', 'সাধারণ উপকার, ফলাফলের প্রতিশ্রুতি নয়।'), (ty) => ty.caption, color: ds.text2),
      ])),
      if (isPrayer) ...[
        Sec(t('How do you want to go?', 'কীভাবে করবেন?')),
        Row(children: [
          Expanded(child: Box(color: learn ? ds.primarySoft : null, shadow: !learn, onTap: () => setState(() => learn = true), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(LucideIcons.bookOpen, color: ds.brand), gap8, Tx(t('Learn', 'শিখুন'), (ty) => ty.titleS),
            Tx(t('Full words, meaning and voice. Your pace.', 'পূর্ণ শব্দ, অর্থ ও উচ্চারণ। নিজের গতিতে।'), (ty) => ty.caption, color: ds.text2),
          ]))),
          gap12,
          Expanded(child: Box(color: !learn ? ds.primarySoft : null, shadow: learn, onTap: () => setState(() => learn = false), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(LucideIcons.repeat, color: ds.brand), gap8, Tx(t('Practice', 'অনুশীলন'), (ty) => ty.titleS),
            Tx(t('Short cues, moves on by itself.', 'ছোট ইঙ্গিত, নিজে থেকেই এগোয়।'), (ty) => ty.caption, color: ds.text2),
          ]))),
        ]),
      ],
      Sec(t('What you will do', 'যা করবেন')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (k, s) in steps.indexed) RowTile(lx(s['item']?['name']), lead: IconBadge(LucideIcons.listOrdered, size: 36, bg: tone(context, k).$1, fg: tone(context, k).$2), sub: _dose(s)),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [
        RowTile(t('Count for me', 'আমার হয়ে গুনুন'), sub: t('Off: tap the counter yourself', 'বন্ধ থাকলে নিজে চেপে গুনবেন'), trail: Sw(!dp.selfCount, onChanged: (v) => ref.read(demoPrefsProvider.notifier).set(selfCount: !v))),
        if (ref.shown('programs.player.voiceCount')) RowTile(t('Voice counting', 'ভয়েসে গণনা'), trail: Sw(dp.voice, onChanged: (v) => ref.read(demoPrefsProvider.notifier).set(voice: v))),
        RowTile(t('Modest clothing in demos', 'ডেমোতে শালীন পোশাক'), trail: Sw(dp.modest, onChanged: (v) => ref.read(demoPrefsProvider.notifier).set(modest: v))),
        RowTile(t('Still pictures instead of motion', 'চলন্ত ছবির বদলে স্থির ছবি'), trail: Sw(dp.still, onChanged: (v) => ref.read(demoPrefsProvider.notifier).set(still: v))),
      ])),
      Tx(t('Stop if you feel pain, dizziness or chest discomfort.', 'ব্যথা, মাথা ঘোরা বা বুকে অস্বস্তি হলে থামুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
    ], bottom: [
      Btn(red ? t('Start anyway', 'তবুও শুরু করুন') : t('Start', 'শুরু করুন'), kind: red ? BtnKind.soft : BtnKind.primary, icon: LucideIcons.play, busy: busy, onTap: steps.isEmpty ? null : start),
    ]);
  }

  Widget _play(BuildContext context) {
    final ds = context.ds;
    final h = MediaQuery.sizeOf(context).height;
    final demoOn = ref.on('programs.player.demoAnimation');
    final nextStep = i < steps.length - 1 ? steps[i + 1] as Map : null;
    final showing = ph == _Ph.next ? nextStep! : step;
    final a = showing['animation'] as Map?;
    final it = (showing['item'] as Map?) ?? const {};
    // Figma 33: the whole player sits on the brand colour, white text, glassy cards.
    final brand = ds.onBrand();
    final safetyLine = it['safetyNote'] != null ? lx(it['safetyNote']) : it['mistake'] != null ? lx(it['mistake']) : null;
    return Theme(data: buildTheme(brand, Lang.code), child: Builder(builder: (context) => PopScope(canPop: false, onPopInvokedWithResult: (did, _) { if (!did) _stop(); }, child: Scaffold(backgroundColor: brand.canvas, body: Container(
      decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color.lerp(ds.primary, Colors.white, .12)!, ds.primary, Color.lerp(ds.primary, ds.deep, .25)!])),
      child: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Padding(padding: const EdgeInsets.fromLTRB(16, 6, 16, 12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        CircleBtn(LucideIcons.x, size: 40, onTap: _stop, label: t('Stop', 'থামুন')),
        Expanded(child: Column(children: [
          Tx(t('Exercise ${i + 1}/${steps.length}', 'ব্যায়াম ${n(i + 1)}/${n(steps.length)}'), (ty) => ty.titleS, color: Colors.white),
          Tx(t('~${(_secondsLeft / 60).ceil()} min left', 'আর ~${n((_secondsLeft / 60).ceil())} মিনিট'), (ty) => ty.caption.copyWith(fontSize: 11), color: Colors.white70),
        ])),
        if (ref.shown('programs.player.voiceCount')) CircleBtn(prefs.voice ? LucideIcons.volume2 : LucideIcons.volumeX, size: 40, onTap: () { ref.read(demoPrefsProvider.notifier).set(voice: !prefs.voice); tts.stop(); setState(() {}); }) else const SizedBox(width: 40),
      ]),
      const SizedBox(height: 14),
      Row(children: [for (var k = 0; k < steps.length; k++) Expanded(child: Container(height: 4, margin: EdgeInsets.only(right: k == steps.length - 1 ? 0 : 6),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(2), color: k <= i ? Colors.white : Colors.white.withValues(alpha: .3))))]),
      const SizedBox(height: 14),
      // 1. Demo animation (about 45% of the screen)
      Container(decoration: BoxDecoration(color: Colors.white.withValues(alpha: .14), borderRadius: BorderRadius.circular(28)), clipBehavior: Clip.antiAlias, child:
      showing['video'] is Map && ref.on('fitness.videos') && ph != _Ph.rest ? ActivityVideo(showing['video'] as Map, key: ValueKey('v-${showing['id']}'), height: h * 0.32, playing: !paused)
      : a != null && demoOn ? Stack(children: [
        PoseDemo(a, key: ValueKey('${showing['id']}-$set-$slow-$front-$mirror'), height: h * (ph == _Ph.rest ? 0.22 : 0.32), playing: !paused, speed: ph == _Ph.ready && set == 0 ? 0.6 : slow ? 0.5 : 1, mirror: mirror, projectFront: front),
        Positioned(right: 0, top: 0, child: Column(children: [
          _mini(LucideIcons.flipHorizontal2, mirror, () => setState(() => mirror = !mirror), t('Mirror', 'আয়না')),
          _mini(LucideIcons.snail, slow, () => setState(() => slow = !slow), t('Slow motion', 'ধীর গতি')),
          if (a['view'] == 'side') _mini(LucideIcons.rotate3d, front, () => setState(() => front = !front), t('Front view', 'সামনে থেকে')),
        ])),
      ]) : SizedBox(height: h * (ph == _Ph.rest ? 0.2 : 0.3), child: Center(child: Companion(mood: ph == _Ph.rest ? 'calm' : 'joy', size: h * (ph == _Ph.rest ? 0.18 : 0.27))))),
      const SizedBox(height: 14),
      // 2. Name and one-line instruction
      if (ph == _Ph.rest) Tx(t('Rest', 'বিশ্রাম'), (ty) => ty.titleL, align: TextAlign.center)
      else if (ph == _Ph.next) Tx(t('Next: ${lx(it['name'])}', 'পরের ব্যায়াম: ${lx(it['name'])}'), (ty) => ty.titleM, align: TextAlign.center, max: 2)
      else ...[
        Tx(lx(it['name']), (ty) => ty.titleL, align: TextAlign.center, max: 2),
        if (plan != null && ph == _Ph.work) Tx(t('Set ${set + 1}/$sets · ${unit == 'sec' ? minSec(target) : '$target reps'}', 'সেট ${n(set + 1)}/${n(sets)} · ${unit == 'sec' ? minSec(target) : '${n(target)} বার'}'), (ty) => ty.bodyS, color: Colors.white, align: TextAlign.center),
        if (isPrayer && learn && ((it['steps'] as List?) ?? const []).length > 1)
          for (final x in (it['steps'] as List)) Tx(lx((x as Map)['text']), (ty) => ty.bodyM, color: Colors.white70, align: TextAlign.center, max: 3)
        else if (_line(it) != null) Tx(_line(it)!, (ty) => ty.bodyM, color: Colors.white70, align: TextAlign.center, max: (a == null && showing['video'] == null) ? 5 : 2),
        if (ph == _Ph.work && _link != null) Center(child: TextButton.icon(onPressed: () => _openLink(_link!), icon: const Icon(LucideIcons.circlePlay, size: 18), label: Text(t('Watch the video demo', 'ভিডিও ডেমো দেখুন')))),
        if (it['original'] != null) ...[gap8, Text(it['original'], textAlign: TextAlign.center, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 24, height: 1.6, color: Colors.white))],
      ],
      const Spacer(),
      // 3. Counter block
      Center(child: _counter(context)),
      const Spacer(),
      // 4. Controls
      ..._controls(context),
      if (safetyLine != null && safetyLine.isNotEmpty && ph == _Ph.work) ...[
        const SizedBox(height: 10),
        Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .14), borderRadius: BorderRadius.circular(16)),
          child: Row(children: [const Icon(LucideIcons.info, size: 15, color: Colors.white), const SizedBox(width: 8), Expanded(child: Tx(safetyLine, (ty) => ty.caption, color: Colors.white, max: 2))])),
      ],
    ]))))))))));
  }

  String? _line(Map it) {
    final st = (it['steps'] as List?) ?? const [];
    if (st.isNotEmpty) return lx((st.first as Map)['text']);
    return it['formCue'] == null ? null : lx(it['formCue']);
  }

  Widget _mini(IconData icon, bool on, VoidCallback tap, String label) => Padding(padding: const EdgeInsets.only(bottom: 6), child: Semantics(label: label, button: true, toggled: on, child: Material(
      color: on ? context.ds.primarySoft : context.ds.surface, shape: const CircleBorder(),
      child: InkWell(customBorder: const CircleBorder(), onTap: tap, child: SizedBox.square(dimension: 34, child: Icon(icon, size: 16, color: on ? context.ds.brand : context.ds.icon))))));

  Widget _ring(double value, Widget child, {Color? color, double size = 170}) => SizedBox(width: size, height: size, child: Stack(alignment: Alignment.center, children: [
        SizedBox(width: size, height: size, child: CircularProgressIndicator(value: value.clamp(0.0, 1.0), strokeWidth: 10, color: color ?? context.ds.primary, backgroundColor: context.ds.muted, strokeCap: StrokeCap.round)),
        child,
      ]));

  Widget _counter(BuildContext context) {
    final ds = context.ds.onBrand();
    switch (ph) {
      case _Ph.ready:
        return _ring(left / (set == 0 ? 5 : 3), Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(left <= 3 ? n(left) : t('Get ready', 'প্রস্তুত হোন'), (ty) => left <= 3 ? ty.display : ty.titleM),
          if (set > 0) Tx(t('Set ${set + 1} of $sets', 'সেট ${n(set + 1)} / ${n(sets)}'), (ty) => ty.caption, color: ds.text2),
        ]), color: Ds.warning);
      case _Ph.rest:
        return _ring(left / (restTotal == 0 ? 1 : restTotal), Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(minSec(left), (ty) => ty.display),
          Tx(t('Next: set ${set + 2} of $sets', 'পরের: সেট ${n(set + 2)} / ${n(sets)}'), (ty) => ty.caption, color: ds.text2),
        ]), color: Ds.info);
      case _Ph.next:
        final ns = steps[i + 1] as Map;
        return Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(_dose(ns), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center), gap12,
          if (ref.feat('programs.player.autoNext') != 'OFF') _ring(left / 8, Tx(n(left), (ty) => ty.display), size: 110, color: ds.accent),
        ]);
      default:
        break;
    }
    if (plan == null && isPrayer && !learn) {
      return _ring(left / (restTotal == 0 ? 1 : restTotal), Column(mainAxisSize: MainAxisSize.min, children: [Tx(minSec(left), (ty) => ty.display), Tx(t('then the next step', 'তারপর পরের ধাপ'), (ty) => ty.caption, color: ds.text2)]), color: ds.accent);
    }
    if (plan == null) {
      final c = step['count'] as int?;
      if (c != null) {
        return GestureDetector(onTap: () { setState(() => count++); HapticFeedback.lightImpact(); if (count >= c) _endSet(); },
            child: _ring(count / c, Column(mainAxisSize: MainAxisSize.min, children: [Tx(n(count), (ty) => ty.display), Tx(t('of ${n(c)} · tap', '${n(c)}-এর মধ্যে · চাপুন'), (ty) => ty.caption, color: ds.text2)])));
      }
      return Container(width: 170, height: 170, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.primarySoft), child: Tx(t('At your pace', 'নিজের গতিতে'), (ty) => ty.titleM, align: TextAlign.center));
    }
    if (unit == 'sec') {
      final rest = (target - elapsed).clamp(0, 1 << 20);
      return Semantics(liveRegion: true, label: t('${minSec(rest)} left', 'আর ${minSec(rest)}'), child: Text(n('${(rest ~/ 60).toString().padLeft(2, '0')}:${(rest % 60).toString().padLeft(2, '0')}'),
          style: context.ty.number.copyWith(fontSize: 64, color: Colors.white)));
    }
    final self = prefs.selfCount || ref.feat('programs.player.repCounter') == 'OFF';
    return Column(mainAxisSize: MainAxisSize.min, children: [
      GestureDetector(onTap: self ? () => _rep(1) : null, child: Semantics(label: t('$count of $target', '${n(count)} / ${n(target)}'), liveRegion: true, child: RichText(text: TextSpan(children: [
        TextSpan(text: n(count), style: TextStyle(fontSize: 72, fontWeight: FontWeight.w800, color: ds.text, height: 1)),
        TextSpan(text: ' / ${n(target)}', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w600, color: ds.text2)),
      ])))),
      gap12,
      // Tempo bar: fills once per rep at the prescribed pace.
      SizedBox(width: 220, child: ClipRRect(borderRadius: BorderRadius.circular(6), child: TweenAnimationBuilder<double>(
        key: ValueKey('$count-$paused'), tween: Tween(begin: 0, end: paused || self ? 0 : 1), duration: Duration(milliseconds: repMs * (slow ? 2 : 1)),
        builder: (_, v, _) => LinearProgressIndicator(value: v, minHeight: 8, color: ds.accent, backgroundColor: ds.muted),
      ))),
      if (self) ...[gap8, Tx(t('Tap the number after each rep', 'প্রতিবার শেষে সংখ্যায় চাপুন'), (ty) => ty.caption, color: ds.text2)],
    ]);
  }

  List<Widget> _controls(BuildContext context) {
    switch (ph) {
      case _Ph.rest:
        return [Row(children: [
          Expanded(child: Btn(t('+10 sec', '+১০ সেকেন্ড'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () => setState(() { left += 10; restTotal += 10; }))), gap12,
          Expanded(child: Btn(t('Rest over', 'বিশ্রাম শেষ'), icon: LucideIcons.play, onTap: () { tick?.cancel(); set++; _ready(); })),
        ])];
      case _Ph.next:
        return [Btn(t('Start now', 'এখনই শুরু'), icon: LucideIcons.play, onTap: _goNext)];
      case _Ph.ready:
        return [Btn(t('Skip the countdown', 'গণনা বাদ দিন'), kind: BtnKind.soft, onTap: _work)];
      default:
        break;
    }
    if (plan == null) {
      return [Btn(t('Done', 'হয়েছে'), icon: LucideIcons.check, onTap: _endSet), gap8, Btn(t('Skip this step', 'এই ধাপ বাদ দিন'), kind: BtnKind.text, onTap: _skip)];
    }
    final reps = unit != 'sec';
    Widget icon(IconData ic, String label, VoidCallback on) => Semantics(button: true, label: label, child: IconButton(onPressed: on, iconSize: 28, icon: Icon(ic, color: Colors.white)));
    return [
      Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
        reps ? icon(LucideIcons.minus, t('One less', 'একটি কম'), () => _rep(-1)) : icon(LucideIcons.skipBack, t('Start the set again', 'সেট আবার শুরু'), () => setState(() => elapsed = 0)),
        Semantics(button: true, label: paused ? t('Resume', 'চালু') : t('Pause', 'বিরতি'), child: Material(color: Colors.white, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: _togglePause,
            child: SizedBox.square(dimension: 72, child: Icon(paused ? LucideIcons.play : LucideIcons.pause, size: 30, color: context.ds.onInverse))))),
        reps ? icon(LucideIcons.plus, t('One more', 'একটি বেশি'), () => _rep(1)) : icon(LucideIcons.skipForward, t('Skip', 'বাদ দিন'), _skip),
      ]),
      gap8,
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        TextButton(onPressed: () => _endSet(cantDo: true), child: Tx(t("I can't", 'পারছি না'), (ty) => ty.label, color: Colors.white70)),
        if (reps) TextButton(onPressed: _skip, child: Tx(t('Skip', 'বাদ দিন'), (ty) => ty.label, color: Colors.white70)),
      ]),
    ];
  }

  Future<void> _stop() async {
    final wasPaused = paused;
    if (!paused) _togglePause();
    if (await confirm(context, t('Stop the routine?', 'রুটিন থামাবেন?'), t('Your progress so far is kept.', 'এখন পর্যন্ত যা করেছেন তা থাকবে।'), t('Stop', 'থামুন'))) {
      paused = false;
      _finishUi();
    } else if (!wasPaused) {
      _togglePause();
    }
  }

  Widget _done(BuildContext context) {
    if (widget.kid) {
      return Screen(children: [
        gap24, const Center(child: Text('🎉', style: TextStyle(fontSize: 96))), gap16,
        Tx(t('Well done!', 'শাবাশ!'), (ty) => ty.titleL, align: TextAlign.center),
        Tx(lx(r!['title']), (ty) => ty.bodyL, color: context.ds.text2, align: TextAlign.center),
      ], bottom: [Btn(t('Get my stars', 'তারা নাও'), icon: LucideIcons.star, busy: busy, onTap: finish)]);
    }
    final rateOpts = [('EASY', t('Easy', 'সহজ')), ('OK', t('OK', 'ঠিক আছে')), ('HARD', t('Hard', 'কঠিন')), ('CANT', t("Couldn't", 'পারিনি'))];
    final journeySteps = steps.cast<Map>().where((s) => s['plan']?['fromJourney'] != null).toList();
    final doneSets = log.where((l) => l['skipped'] != true).length;
    final checkBox = checks == null || checks!.isEmpty ? null : Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const IconBadge(LucideIcons.circleHelp, size: 32), gap12, Expanded(child: Tx(t('Quick check', 'ছোট্ট যাচাই'), (ty) => ty.titleS))]), gap8,
      for (final q in checks!) ...[
        Tx(lx(q['q']), (ty) => ty.bodyM.copyWith(fontWeight: FontWeight.w600)), gap8,
        Chips([for (final o in (q['options'] as List)) lx(o)], isOn: (k) => answers[q['i']] == k, onTap: (k) async {
          setState(() => answers[q['i'] as int] = k);
          final res = await ref.api.post('/routines/${r!['slug']}/check', {'answers': [for (var z = 0; z < checks!.length; z++) answers[z] ?? -1]}) as Map;
          final ok = ((res['results'] as List)[q['i'] as int] as Map)['ok'] == true;
          if (mounted) toast(context, ok ? t('Correct. Well remembered!', 'সঠিক। ভালো মনে রেখেছেন!') : t('Not quite. Look at that step again next time.', 'ঠিক হয়নি। পরের বার ধাপটি আবার দেখুন।'));
        }), gap8,
      ],
    ]));
    final ds = context.ds;
    final mins = started == null ? 1 : (DateTime.now().difference(started!).inSeconds / 60).ceil().clamp(1, 600);
    final doneEx = steps.length - skipped.length;
    final kg = num0(r!['weightKg'] ?? 60).toDouble();
    final met = steps.cast<Map>().map((s) => num0(s['item']?['met'] ?? 4).toDouble()).fold<double>(0, (a, b) => a + b) / (steps.isEmpty ? 1 : steps.length);
    final kcal = (met * 3.5 * kg / 200 * mins).round();
    Widget stat(IconData i, String v, String l) => Expanded(child: Container(
          padding: const EdgeInsets.symmetric(vertical: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)),
          child: Column(children: [
            Container(width: 30, height: 30, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(i, size: 16, color: ds.primary)),
            const SizedBox(height: 6), Tx(v, (ty) => ty.titleM), Tx(l, (ty) => ty.caption, color: ds.text2),
          ]),
        ));
    final feel = [('TOO_EASY', t('Easy', 'সহজ')), ('JUST_RIGHT', t('Just right', 'ঠিকঠাক')), ('TOO_HARD', t('Hard', 'কঠিন'))];
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
      Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 16), children: [
        const Center(child: Companion(mood: 'joy', size: 170)),
        Tx(t('Session done, great!', 'সেশন শেষ, দারুণ!'), (ty) => ty.titleL, align: TextAlign.center),
        const SizedBox(height: 6),
        Tx(t('You did $doneSets sets. It counts towards today’s score.', '${n(doneSets)} সেট করেছেন। আজকের স্কোরে যোগ হবে।'), (ty) => ty.bodyS, align: TextAlign.center),
        const SizedBox(height: 16),
        Row(children: [
          stat(LucideIcons.timer, n(mins), t('minutes', 'মিনিট')), const SizedBox(width: 10),
          stat(LucideIcons.dumbbell, '${n(doneEx)}/${n(steps.length)}', t('exercises', 'ব্যায়াম')), const SizedBox(width: 10),
          stat(LucideIcons.flame, n(kcal), t('calories', 'ক্যালরি')),
        ]),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('How did it feel?', 'কেমন লাগল?'), (ty) => ty.titleS), const SizedBox(height: 12),
            Row(children: [
              for (final (k, (key, label)) in feel.indexed) ...[
                if (k > 0) const SizedBox(width: 8),
                Expanded(child: GestureDetector(onTap: () => setState(() => feedback = key), child: AnimatedContainer(duration: const Duration(milliseconds: 150), height: 40, alignment: Alignment.center,
                    decoration: BoxDecoration(color: feedback == key ? ds.primary : ds.muted, borderRadius: BorderRadius.circular(12)),
                    child: Tx(label, (ty) => ty.caption, color: feedback == key ? Colors.white : ds.text2)))),
              ],
            ]),
            const SizedBox(height: 8),
            Tx(t('We adjust the next session by about 10% from your answer.', 'আপনার উত্তরে পরের বার প্রায় ১০% বাড়ানো বা কমানো হবে।'), (ty) => ty.caption, color: ds.text2),
          ]),
        ),
        if (checkBox != null) ...[const SizedBox(height: 14), checkBox],
        if (journeySteps.isNotEmpty) ...[
          Sec(t('Your journey', 'আপনার যাত্রা')),
          for (final s in journeySteps) Padding(padding: const EdgeInsets.only(bottom: 10), child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(s['item']?['name']), (ty) => ty.titleS), gap8,
            if (ratings[s['itemSlug']] == 'PAIN') Tx(t('Paused because of pain', 'ব্যথার কারণে থামানো'), (ty) => ty.bodyM, color: Ds.danger)
            else Chips([for (final o in rateOpts) o.$2], isOn: (k) => ratings[s['itemSlug']] == rateOpts[k].$1, onTap: (k) => setState(() => ratings[s['itemSlug']] = rateOpts[k].$1)),
          ]))),
          Tx(t('Easy or OK weeks grow a little; two hard ones step back.', 'সহজ বা ঠিক থাকলে একটু বাড়বে; পরপর দুবার কঠিন হলে এক ধাপ কমবে।'), (ty) => ty.caption, color: ds.text2),
        ],
      ])),
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Column(children: [
        Btn(t('Back to home', 'হোমে ফিরুন'), busy: busy, onTap: sessionId == null ? () => context.pop() : finish),
        gap8,
        Btn(t('Share', 'শেয়ার করুন'), kind: BtnKind.secondary, onTap: () => shareCard(context, ref, 'SESSION', {'title': lx(r!['title']), 'minutes': r!['durationMin']}, t('I just finished “${lx(r!['title'])}” on DayScore.', 'DayScore-এ “${lx(r!['title'])}” শেষ করলাম।'))),
      ])),
    ])));
  }
}
