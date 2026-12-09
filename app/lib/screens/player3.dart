import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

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

class _PlayerState extends ConsumerState<PlayerScreen> {
  Map? r;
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
    ref.read(apiProvider).get('/routines/${widget.slug}${widget.keep ? '?keep=1' : ''}').then((v) => setState(() => r = v as Map), onError: (e) => setState(() => err = e));
    _voice();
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
    setState(() => busy = true);
    try {
      if (!widget.kid) {
        final s = await ref.api.post('/sessions', {'routine': r?['slug'] ?? widget.slug, 'userTaskId': ?widget.taskId}) as Map;
        sessionId = s['id'];
      }
      started = DateTime.now();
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
    if (set == 0) { say('${lx(item['name'])}। ${cue?['bn'] ?? ''}', '${lx(item['name'])}. ${cue?['en'] ?? ''}'); }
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
    if (plan == null) return; // at your own pace: the Done button moves on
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
      if (mounted) toast(context, t('Stop this movement for today. If pain stays, talk to a doctor.', 'আজ এই ব্যায়ামটি থামান। ব্যথা থাকলে ডাক্তারের সাথে কথা বলুন।'));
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
    return PopScope(canPop: false, onPopInvokedWithResult: (did, _) { if (!did) _stop(); }, child: Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        CircleBtn(LucideIcons.x, onTap: _stop),
        gap12, Expanded(child: StepBar(i + 1, steps.length)), gap12,
        Tx('${n(i + 1)}/${n(steps.length)}', (ty) => ty.label, color: ds.text2),
        if (ref.shown('programs.player.voiceCount')) ...[gap8, CircleBtn(prefs.voice ? LucideIcons.volume2 : LucideIcons.volumeX, size: 36, onTap: () { ref.read(demoPrefsProvider.notifier).set(voice: !prefs.voice); tts.stop(); setState(() {}); })],
      ]),
      gap8,
      // 1. Demo animation (about 45% of the screen)
      if (showing['video'] is Map && ref.on('fitness.videos') && ph != _Ph.rest) ActivityVideo(showing['video'] as Map, key: ValueKey('v-${showing['id']}'), height: h * 0.36, playing: !paused)
      else if (a != null && demoOn) Stack(children: [
        PoseDemo(a, key: ValueKey('${showing['id']}-$set-$slow-$front-$mirror'), height: h * (ph == _Ph.rest ? 0.26 : 0.36), playing: !paused, speed: ph == _Ph.ready && set == 0 ? 0.6 : slow ? 0.5 : 1, mirror: mirror, projectFront: front),
        Positioned(right: 0, top: 0, child: Column(children: [
          _mini(LucideIcons.flipHorizontal2, mirror, () => setState(() => mirror = !mirror), t('Mirror', 'আয়না')),
          _mini(LucideIcons.snail, slow, () => setState(() => slow = !slow), t('Slow motion', 'ধীর গতি')),
          if (a['view'] == 'side') _mini(LucideIcons.rotate3d, front, () => setState(() => front = !front), t('Front view', 'সামনে থেকে')),
        ])),
      ]) else if (ph != _Ph.rest) Img(r!['coverKey'] ?? 'art-plank', h: h * 0.22, radius: 24),
      gap8,
      // 2. Name and one-line instruction
      if (ph == _Ph.rest) Tx(t('Rest', 'বিশ্রাম'), (ty) => ty.titleL, align: TextAlign.center)
      else if (ph == _Ph.next) Tx(t('Next: ${lx(it['name'])}', 'পরের ব্যায়াম: ${lx(it['name'])}'), (ty) => ty.titleM, align: TextAlign.center, max: 2)
      else ...[
        Tx(lx(it['name']), (ty) => ty.titleM, align: TextAlign.center, max: 2),
        if (_line(it) != null) Tx(_line(it)!, (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center, max: 2),
        if (it['original'] != null) ...[gap8, Text(it['original'], textAlign: TextAlign.center, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 24, height: 1.6, color: ds.text))],
      ],
      const Spacer(),
      // 3. Counter block
      Center(child: _counter(context)),
      const Spacer(),
      // 4. Controls
      ..._controls(context),
    ])))))));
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
    final ds = context.ds;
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
    if (plan == null) {
      final c = step['count'] as int?;
      if (c != null) {
        return GestureDetector(onTap: () { setState(() => count++); HapticFeedback.lightImpact(); if (count >= c) _endSet(); },
            child: _ring(count / c, Column(mainAxisSize: MainAxisSize.min, children: [Tx(n(count), (ty) => ty.display), Tx(t('of ${n(c)} · tap', '${n(c)}-এর মধ্যে · চাপুন'), (ty) => ty.caption, color: ds.text2)])));
      }
      return Container(width: 170, height: 170, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.primarySoft), child: Tx(t('At your pace', 'নিজের গতিতে'), (ty) => ty.titleM, align: TextAlign.center));
    }
    final setLine = Tx(t('Set ${set + 1} of $sets', 'সেট ${n(set + 1)} / ${n(sets)}'), (ty) => ty.label, color: ds.text2);
    if (unit == 'sec') {
      return Column(mainAxisSize: MainAxisSize.min, children: [
        _ring(elapsed / (target == 0 ? 1 : target), Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(minSec(elapsed), (ty) => ty.display),
          Tx('/ ${minSec(target)}', (ty) => ty.bodyM, color: ds.text2),
        ])),
        gap8, setLine,
      ]);
    }
    final self = prefs.selfCount || ref.feat('programs.player.repCounter') == 'OFF';
    return Column(mainAxisSize: MainAxisSize.min, children: [
      GestureDetector(onTap: self ? () => _rep(1) : null, child: Semantics(label: t('$count of $target', '${n(count)} / ${n(target)}'), liveRegion: true, child: RichText(text: TextSpan(children: [
        TextSpan(text: n(count), style: TextStyle(fontSize: 72, fontWeight: FontWeight.w800, color: ds.text, height: 1)),
        TextSpan(text: ' / ${n(target)}', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w600, color: ds.text2)),
      ])))),
      gap8, setLine, gap12,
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
    return [
      Row(children: [
        if (reps) ...[CircleBtn(LucideIcons.minus, size: 52, onTap: () => _rep(-1)), gap12],
        Expanded(child: Btn(paused ? t('Resume', 'চালু') : t('Pause', 'বিরতি'), kind: BtnKind.soft, icon: paused ? LucideIcons.play : LucideIcons.pause, onTap: _togglePause)),
        if (reps) ...[gap12, CircleBtn(LucideIcons.plus, size: 52, onTap: () => _rep(1))],
      ]),
      gap8,
      Row(children: [
        Expanded(child: Btn(t("I can't", 'পারছি না'), kind: BtnKind.secondary, onTap: () => _endSet(cantDo: true))), gap12,
        Expanded(child: Btn(t('Skip', 'বাদ দিন'), kind: BtnKind.text, onTap: _skip)),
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
    final opts = [('TOO_EASY', t('Too easy', 'খুব সহজ')), ('JUST_RIGHT', t('Just right', 'ঠিকঠাক')), ('TOO_HARD', t('Too hard', 'খুব কঠিন'))];
    final rateOpts = [('EASY', t('Easy', 'সহজ')), ('OK', t('OK', 'ঠিক আছে')), ('HARD', t('Hard', 'কঠিন')), ('CANT', t("Couldn't", 'পারিনি'))];
    final journeySteps = steps.cast<Map>().where((s) => s['plan']?['fromJourney'] != null).toList();
    final doneSets = log.where((l) => l['skipped'] != true).length;
    return Screen(title: t('Well done!', 'দারুণ!'), sub: t('You did $doneSets sets in ${n(steps.length - skipped.length)} of ${n(steps.length)} exercises.', '${n(steps.length)}টির মধ্যে ${n(steps.length - skipped.length)}টি ব্যায়ামে ${n(doneSets)} সেট করেছেন।'), children: [
      const Img('art-welcome', h: 150, radius: 24),
      Sec(t('How did it feel?', 'কেমন লাগল?')),
      Chips([for (final o in opts) o.$2], isOn: (k) => feedback == opts[k].$1, onTap: (k) => setState(() => feedback = opts[k].$1)),
      Tx(t('We adjust the next session by about 10% from your answer.', 'আপনার উত্তরে পরের বার প্রায় ১০% বাড়ানো বা কমানো হবে।'), (ty) => ty.caption, color: context.ds.text2),
      if (journeySteps.isNotEmpty) ...[
        Sec(t('Your journey', 'আপনার যাত্রা')),
        for (final s in journeySteps) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(s['item']?['name']), (ty) => ty.titleS), gap8,
          if (ratings[s['itemSlug']] == 'PAIN') Tx(t('Paused because of pain', 'ব্যথার কারণে থামানো'), (ty) => ty.bodyM, color: Ds.danger)
          else Chips([for (final o in rateOpts) o.$2], isOn: (k) => ratings[s['itemSlug']] == rateOpts[k].$1, onTap: (k) => setState(() => ratings[s['itemSlug']] = rateOpts[k].$1)),
        ])),
        Tx(t('Easy or OK weeks grow a little; two hard ones step back.', 'সহজ বা ঠিক থাকলে একটু বাড়বে; পরপর দুবার কঠিন হলে এক ধাপ কমবে।'), (ty) => ty.caption, color: context.ds.text2),
      ],
    ], bottom: [
      Btn(t('Save and finish', 'সেভ করে শেষ করুন'), busy: busy, onTap: sessionId == null ? () => context.pop() : finish),
      Btn(t('Share', 'শেয়ার'), kind: BtnKind.soft, icon: LucideIcons.share2, onTap: () => shareCard(context, ref, 'SESSION', {'title': lx(r!['title']), 'minutes': r!['durationMin']}, t('I just finished “${lx(r!['title'])}” on DayScore.', 'DayScore-এ “${lx(r!['title'])}” শেষ করলাম।'))),
    ]);
  }
}
