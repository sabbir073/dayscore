import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform, TargetPlatform;
import 'package:flutter_tts/flutter_tts.dart';
import 'package:geolocator/geolocator.dart';

import '../core/steps.dart';
import 'package:flutter_map/flutter_map.dart' show MapController;
import 'package:latlong2/latlong.dart' show LatLng;

import '../ui/kit.dart';
import '../ui/route_map.dart';
import '../ui/more.dart';

// ---- Guided routines library (Phase 2 Part 4) ----------------------------------------------------------------------

String routineType(String? t) => switch (t) {
      'EXERCISE' => t_('Exercise', 'ব্যায়াম'),
      'STRETCH' => t_('Stretch', 'স্ট্রেচ'),
      'BREATHING' => t_('Breathing', 'শ্বাস'),
      'PRAYER' => t_('Prayer', 'নামাজ'),
      'FACE' => t_('Face', 'মুখ'),
      'KIDS' => t_('Kids', 'শিশু'),
      'RECOVERY' => t_('Recovery', 'বিশ্রাম'),
      _ => t_('All', 'সব'),
    };
String t_(String en, String bn) => t(en, bn);

class RoutinesScreen extends ConsumerStatefulWidget {
  const RoutinesScreen({super.key, this.type});
  final String? type;
  @override
  ConsumerState<RoutinesScreen> createState() => _RoutinesState();
}

class _RoutinesState extends ConsumerState<RoutinesScreen> {
  late String? type = widget.type;
  String who = 'ALL';
  static const types = [null, 'EXERCISE', 'STRETCH', 'BREATHING', 'PRAYER', 'FACE', 'KIDS', 'RECOVERY'];
  /// 6.9: filters for women's low-impact and kids' routines.
  static bool _fits(Map r, String who) => switch (who) {
        'WOMEN' => r['audience'] == 'WOMEN' || ((r['targetAreas'] as List?) ?? const []).contains('LOW_IMPACT'),
        'KIDS' => r['audience'] == 'KIDS' || r['type'] == 'KIDS',
        'LOW' => ((r['targetAreas'] as List?) ?? const []).contains('LOW_IMPACT') || r['difficulty'] == 'BEGINNER' && r['type'] != 'PRAYER',
        _ => true,
      };
  @override
  Widget build(BuildContext context) => Load('/routines', (rows) {
        final all = rows as List;
        final list = all.where((x) => (type == null || x['type'] == type) && _fits(x as Map, who)).toList();
        return Screen(back: true, title: t('Guided routines', 'গাইডেড রুটিন'), sub: t('Follow along, step by step, with a timer.', 'টাইমারসহ ধাপে ধাপে অনুসরণ করুন।'),
            actionIcon: LucideIcons.flag, onAction: () => context.push('/milestones'), children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final x in types) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(routineType(x), selected: type == x, onTap: () => setState(() => type = x))),
          ])),
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final (k, label) in [('ALL', t('Everyone', 'সবার জন্য')), ('WOMEN', t('Women · low impact', 'নারী · কম ঝাঁকুনি')), ('LOW', t('Gentle', 'হালকা')), ('KIDS', t('Kids', 'শিশু'))])
              Padding(padding: const EdgeInsets.only(right: 8), child: Pill(label, selected: who == k, onTap: () => setState(() => who = k))),
          ])),
          if (type == 'FACE') RowTile(t('Skincare checklist', 'ত্বকের যত্নের তালিকা'), icon: LucideIcons.listChecks, sub: t('Morning and night, tick as you go', 'সকাল ও রাত, করতে করতে টিক দিন'), chev: true, onTap: () => context.push('/skincare')),
          for (final r in list) _RoutineCard(r),
          if (list.isEmpty) Empty(t('Nothing here yet', 'এখানে এখনো কিছু নেই'), t('Try another type.', 'অন্য ধরন দেখুন।'), icon: LucideIcons.playCircle),
        ]);
      });
}

class _RoutineCard extends StatelessWidget {
  const _RoutineCard(this.r);
  final dynamic r;
  @override
  Widget build(BuildContext context) {
    final level = r['safety']?['level'];
    return Box(onTap: () => context.push('/play/${r['slug']}'), child: Row(children: [
      Img(r['coverKey'] ?? 'art-plank', w: 64, h: 64, radius: 16), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(lx(r['title']), (ty) => ty.titleS, max: 2), gap4,
        Tx('${routineType(r['type'])} · ${t('${r['durationMin']} min', '${n(r['durationMin'])} মিনিট')} · ${t('${r['steps']} steps', '${n(r['steps'])} ধাপ')}', (ty) => ty.caption, color: context.ds.text2),
        if (level != null && level != 'GREEN') ...[gap8, SafetyBadge(level)],
      ])),
      if (r['premium'] == true) const Padding(padding: EdgeInsets.only(left: 8), child: Icon(LucideIcons.crown, size: 18, color: Ds.warning)),
      gap8, Icon(LucideIcons.play, size: 20, color: context.ds.brand),
    ]));
  }
}

// ---- Milestones (Part 5) -------------------------------------------------------------------------------------------

// ---- Fitness v2: steps, run, gym (Part 13) -------------------------------------------------------------------------

class StepsScreen extends ConsumerStatefulWidget {
  const StepsScreen({super.key});
  @override
  ConsumerState<StepsScreen> createState() => _StepsState();
}

class _StepsState extends ConsumerState<StepsScreen> {
  @override
  void initState() {
    super.initState();
    final c = ref.read(stepCounterProvider);
    Future.microtask(() async {
      if (!c.explained && c.supported && mounted) await _explain();
      await c.start(ask: c.explained);
      if (c.healthOn) await c.syncHealth();
      await c.send();
      if (mounted) ref.reload(['/fitness']);
    });
  }

  /// Permission explainer shown once before the system asks (PRD 4.2).
  Future<void> _explain() => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const IconBadge(LucideIcons.footprints, size: 56), gap16,
        Tx(t('Count steps by itself', 'স্টেপ নিজে থেকেই গুনুন'), (ty) => ty.titleL, align: TextAlign.center), gap8,
        Tx(t('DayScore reads only your step count. It does not see where you go. The number is saved to your account so your score and milestones stay right, and you can turn this off in Settings any time.',
            'DayScore শুধু আপনার স্টেপ সংখ্যা পড়ে। আপনি কোথায় যান তা দেখে না। সংখ্যাটি আপনার অ্যাকাউন্টে রাখা হয় যাতে স্কোর ও মাইলস্টোন ঠিক থাকে। সেটিংসে যেকোনো সময় বন্ধ করতে পারবেন।'), (ty) => ty.bodyM, color: c.ds.text2, align: TextAlign.center), gap16,
        Btn(t('Continue', 'চালিয়ে যান'), onTap: () { ref.read(stepCounterProvider).markExplained(); Navigator.pop(c); }),
      ]));

  @override
  Widget build(BuildContext context) {
    final counter = ref.watch(stepCounterProvider);
    final android = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    return Load('/fitness', (f) {
      final today = f['today'] as Map?;
      final days = (f['steps'] as List);
      final goal = num0(today?['goal'] ?? 6000).toInt();
      return ValueListenableBuilder<int?>(valueListenable: counter.today, builder: (context, live, _) {
        final steps = [num0(today?['steps']).toInt(), live ?? 0].reduce((a, b) => a > b ? a : b);
        final auto = counter.supported && !counter.denied;
        return Screen(back: true, title: t('Steps', 'স্টেপ'), onRefresh: () async { await counter.syncHealth(); await counter.send(); }, children: [
          Box(child: Column(children: [
            Tx(n(steps), (ty) => ty.display), Tx(t('of ${n(goal)} today', 'আজ ${n(goal)}-এর মধ্যে'), (ty) => ty.bodyM, color: context.ds.text2), gap12,
            Bar((steps / (goal == 0 ? 1 : goal)).clamp(0, 1).toDouble(), h: 12), gap8,
            Tx(t('About ${(steps * 0.75 / 1000).toStringAsFixed(1)} km · ${(steps * 0.04).round()} kcal', 'প্রায় ${n((steps * 0.75 / 1000).toStringAsFixed(1))} কিমি · ${n((steps * 0.04).round())} ক্যালরি'), (ty) => ty.caption, color: context.ds.text2),
          ])),
          const CoachLine('steps'),
          if (days.isNotEmpty) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Last 2 weeks', 'গত ২ সপ্তাহ'), (ty) => ty.titleS), gap12,
            Bars([for (final d in days) (num0(d['steps']) / (goal == 0 ? 1 : goal)).clamp(0, 1.5).toDouble() / 1.5], [for (final d in days) n(parseDay(d['date'])?.day ?? '')], highlight: days.length - 1),
          ])),
          if (counter.supported && !counter.healthOn)
            NoteCard(android ? t('Connect Health Connect', 'Health Connect যুক্ত করুন') : t('Connect Apple Health', 'Apple Health যুক্ত করুন'),
                t('Get every step of the day, even before you open DayScore, and steps from your watch. Synced when you open the app and every 30 minutes.', 'দিনের সব স্টেপ পান, DayScore খোলার আগেরগুলোও, ঘড়ির স্টেপসহ। অ্যাপ খুললে ও প্রতি ৩০ মিনিটে মিলিয়ে নেওয়া হয়।'),
                icon: LucideIcons.heartPulse, foot: t('Tap to connect', 'যুক্ত করতে ট্যাপ করুন'), onTap: () async {
              final ok = await counter.connectHealth();
              if (!context.mounted) return;
              if (ok == null) { toast(context, t('Install Health Connect from Play Store, then try again.', 'Play Store থেকে Health Connect ইনস্টল করে আবার চেষ্টা করুন।')); return; }
              toast(context, ok ? t('Connected', 'যুক্ত হয়েছে') : t('Permission not given', 'অনুমতি দেওয়া হয়নি'));
              if (ok) { await counter.send(); ref.reload(['/fitness', '/home']); }
              setState(() {});
            }),
          if (counter.healthOn)
            RowTile(android ? 'Health Connect' : 'Apple Health', icon: LucideIcons.heartPulse, sub: t('Connected · steps sync on their own', 'যুক্ত · স্টেপ নিজে থেকেই মিলছে'), trail: TextButton(onPressed: () async { await counter.disconnectHealth(); setState(() {}); }, child: Text(t('Turn off', 'বন্ধ')))),
          if (auto)
            NoteCard(t('Counting on its own', 'নিজে থেকেই গোনা হচ্ছে'), t('Your phone counts your steps while it is with you, and DayScore saves them when you open the app and every 30 minutes.', 'ফোন সঙ্গে থাকলে স্টেপ নিজে থেকেই গোনা হয়; অ্যাপ খুললে ও প্রতি ৩০ মিনিটে DayScore সেভ করে।'), icon: LucideIcons.footprints)
          else if (counter.supported)
            NoteCard(t('Turn on step counting', 'স্টেপ গোনা চালু করুন'), t('Allow “Physical activity” so DayScore can count your steps.', '“শারীরিক কার্যকলাপ” অনুমতি দিন, তাহলে DayScore স্টেপ গুনবে।'), icon: LucideIcons.footprints, foot: t('Tap to allow', 'অনুমতি দিতে ট্যাপ করুন'), onTap: () async {
              await counter.start(ask: true);
              if (mounted) setState(() {});
            })
          else
            NoteCard(t('Counting steps', 'স্টেপ গোনা'), t('Steps are counted on the phone app. Here you can type the number from your phone or watch.', 'ফোনের অ্যাপে স্টেপ নিজে থেকে গোনা হয়। এখানে ফোন বা ঘড়ির সংখ্যাটি লিখতে পারেন।'), icon: LucideIcons.footprints),
        ], bottom: [
          Btn(auto ? t('Add steps from another device', 'অন্য ডিভাইসের স্টেপ যোগ') : t('Enter today’s steps', 'আজকের স্টেপ লিখুন'), kind: auto ? BtnKind.secondary : BtnKind.primary, icon: LucideIcons.pencil, onTap: () async {
            final v = await askFields(context, t('Today’s steps', 'আজকের স্টেপ'), [(t('Steps', 'স্টেপ'), TextInputType.number), (t('Daily goal', 'দৈনিক লক্ষ্য'), TextInputType.number)], initial: ['${steps == 0 ? '' : steps}', '$goal']);
            if (v == null || !context.mounted) return;
            counter.goal = int.tryParse(v[1]) ?? goal;
            if (await attempt(context, () => ref.api.post('/steps', {'steps': int.tryParse(v[0]) ?? 0, 'goal': int.tryParse(v[1]) ?? goal, 'source': 'MANUAL'}))) ref.reload(['/fitness', '/home', '/milestones']);
          }),
        ]);
      });
    });
  }
}

class RunScreen extends ConsumerStatefulWidget {
  const RunScreen({super.key});
  @override
  ConsumerState<RunScreen> createState() => _RunState();
}

/// Walk/run tracker (PRD P0 4.3): foreground GPS with a notification, accuracy and speed-jump filters, splits, voice per km,
/// pause/resume, indoor mode from steps x stride, no manual distance, ticks today's walk task when it is long enough.
class _RunState extends ConsumerState<RunScreen> with WidgetsBindingObserver {
  bool running = false, paused = false, busy = false, indoor = false, voice = true;
  int sec = 0, steps0 = -1, steps = 0;
  double meters = 0, stride = 0.72;
  final splits = <int>[];
  final route = <List<double>>[];
  final mapCtl = MapController();
  final tts = FlutterTts();
  bool mapReady = false;
  Position? last;
  Timer? timer;
  StreamSubscription<Position>? sub;
  String? gpsNote;
  VoidCallback? _stepL;

  @override
  void initState() {
    super.initState();
    voice = ref.read(prefsProvider).getBool('run_voice') ?? true;
    indoor = ref.read(prefsProvider).getBool('run_indoor') ?? false;
    stride = ref.read(prefsProvider).getDouble('run_stride') ?? 0.72;
    Future.microtask(() async {
      try {
        final hp = await ref.api.get('/health/profile');
        final h = num0((hp as Map?)?['heightCm']);
        if (h > 100 && ref.read(prefsProvider).getDouble('run_stride') == null && mounted) setState(() => stride = (h * 0.415 / 100));
      } catch (_) {}
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    sub?.cancel();
    if (_stepL != null) ref.read(stepCounterProvider).today.removeListener(_stepL!);
    tts.stop();
    super.dispose();
  }

  bool get _bn => Localizations.localeOf(context).languageCode == 'bn';

  Future<void> _say(String en, String bn) async {
    if (!voice) return;
    try {
      await tts.setLanguage(_bn ? 'bn-BD' : 'en-US');
      await tts.speak(_bn ? bn : en);
    } catch (_) {}
  }

  Future<void> start() async {
    final counter = ref.read(stepCounterProvider);
    // Steps during the session (both modes); indoor distance = steps x stride.
    await counter.start(ask: true);
    _stepL = () {
      final v = counter.today.value;
      if (v == null || paused) return;
      if (steps0 < 0) steps0 = v - steps;
      final s = v - steps0;
      if (s >= steps) {
        final before = (indoor ? meters : 0) ~/ 1000;
        steps = s;
        if (indoor) {
          meters = steps * stride;
          if (meters ~/ 1000 > before) _split();
        }
        if (mounted) setState(() {});
      }
    };
    counter.today.addListener(_stepL!);
    if (indoor) {
      gpsNote = counter.supported && !counter.denied
          ? t('Indoor mode: distance comes from your steps (stride ${(stride * 100).round()} cm).', 'ঘরের ভেতর মোড: দূরত্ব আসছে স্টেপ থেকে (এক পা ${n((stride * 100).round())} সেমি)।')
          : t('Allow “Physical activity” to measure indoor distance.', 'ঘরের ভেতরের দূরত্ব মাপতে “শারীরিক কার্যকলাপ” অনুমতি দিন।');
    } else if (!kIsWeb) {
      try {
        var p = await Geolocator.checkPermission();
        if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
        if (p == LocationPermission.denied || p == LocationPermission.deniedForever || !await Geolocator.isLocationServiceEnabled()) {
          gpsNote = t('Location is off. Turn it on, or switch to indoor mode to measure by steps.', 'লোকেশন বন্ধ। চালু করুন, অথবা স্টেপ দিয়ে মাপতে ঘরের ভেতর মোড নিন।');
        } else {
          final LocationSettings ls = defaultTargetPlatform == TargetPlatform.android
              ? AndroidSettings(accuracy: LocationAccuracy.best, distanceFilter: 3, intervalDuration: const Duration(seconds: 2),
                  foregroundNotificationConfig: ForegroundNotificationConfig(notificationTitle: t('DayScore is tracking your walk', 'DayScore আপনার হাঁটা মাপছে'), notificationText: t('Tap to come back', 'ফিরে যেতে ট্যাপ করুন'), enableWakeLock: true, setOngoing: true))
              : AppleSettings(accuracy: LocationAccuracy.best, distanceFilter: 3, activityType: ActivityType.fitness, pauseLocationUpdatesAutomatically: false, showBackgroundLocationIndicator: true, allowBackgroundLocationUpdates: true);
          sub = Geolocator.getPositionStream(locationSettings: ls).listen(_onPos, onError: (_) {});
        }
      } catch (_) {
        gpsNote = t('GPS is not available on this device. Switch to indoor mode.', 'এই ডিভাইসে GPS নেই। ঘরের ভেতর মোড নিন।');
      }
    } else {
      gpsNote = t('GPS works in the phone app. Here only time is recorded.', 'GPS ফোনের অ্যাপে কাজ করে। এখানে শুধু সময় রাখা হচ্ছে।');
    }
    timer = Timer.periodic(const Duration(seconds: 1), (_) { if (!paused && mounted) setState(() => sec++); });
    setState(() => running = true);
    _say('Started. Have a good ${indoor ? 'walk' : 'one'}.', 'শুরু হলো।');
  }

  void _split() {
    splits.add(sec - splits.fold(0, (a, b) => a + b));
    final k = splits.length;
    final last = splits.last;
    _say('$k kilometre${k > 1 ? 's' : ''}. Last kilometre ${last ~/ 60} minutes ${last % 60} seconds.', '$k কিলোমিটার। শেষ কিলোমিটার ${last ~/ 60} মিনিট ${last % 60} সেকেন্ড।');
  }

  void _onPos(Position p) {
    if (paused || indoor) return;
    if (p.accuracy > 20) return; // weak fix
    if (last != null) {
      final d = Geolocator.distanceBetween(last!.latitude, last!.longitude, p.latitude, p.longitude);
      final dt = p.timestamp.difference(last!.timestamp).inMilliseconds / 1000;
      final speed = dt > 0 ? d / dt : 0;
      if (speed > 8.5) return; // jump: faster than a sprint, ignore this point
      if (d < 2) return; // standing still jitter
      final before = meters ~/ 1000;
      meters += d;
      if (meters ~/ 1000 > before) _split();
    }
    last = p;
    if (route.length < 3000) route.add([double.parse(p.latitude.toStringAsFixed(5)), double.parse(p.longitude.toStringAsFixed(5))]);
    if (mapReady) {
      try {
        mapCtl.move(LatLng(p.latitude, p.longitude), mapCtl.camera.zoom);
      } catch (_) {}
    }
    setState(() {});
  }

  void _pause() {
    setState(() => paused = !paused);
    if (paused) {
      last = null; // do not count the gap between pause and resume
      _say('Paused', 'বিরতি');
    } else {
      steps0 = -1;
      _say('Going again', 'আবার শুরু');
    }
  }

  Future<void> stop() async {
    timer?.cancel();
    await sub?.cancel();
    if (!mounted) return;
    if (sec < 30) { context.pop(); return; }
    setState(() => busy = true);
    try {
      final r = await ref.api.post('/runs', {'durationSec': sec, 'distanceM': meters.round(), 'splits': splits, 'mode': indoor ? 'INDOOR' : 'OUTDOOR', 'steps': steps, if (!indoor && route.length > 1) 'route': route});
      ref.reload(['/fitness', '/home', '/today']);
      await _say('Done. ${(meters / 1000).toStringAsFixed(2)} kilometres.', 'শেষ। ${(meters / 1000).toStringAsFixed(2)} কিলোমিটার।');
      if (mounted) {
        toast(context, (r as Map?)?['completed'] != null ? t('Saved, and today’s walk is ticked', 'সেভ হয়েছে, আজকের হাঁটা টিক হয়েছে') : t('Run saved', 'দৌড় সেভ হয়েছে'));
        context.pop();
      }
    } catch (e) {
      setState(() => busy = false);
      if (mounted) toast(context, e.toString());
    }
  }

  void _showRun(BuildContext context, Map x) => showModalBottomSheet(context: context, isScrollControlled: true, backgroundColor: context.ds.surface, showDragHandle: true,
      builder: (c) => Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 28), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(relDay(parseDay(x['date'])!), (ty) => ty.titleM), gap12,
            RouteMap(x['route'] as List, h: 300), gap16,
            Stats([(n((num0(x['distanceM']) / 1000).toStringAsFixed(2)), t('km', 'কিমি')), (minSec(x['durationSec']), t('Time', 'সময়')), (x['avgPaceSec'] == null ? '–' : minSec(x['avgPaceSec']), t('min / km', 'মিনিট / কিমি'))]),
            if ((x['splits'] as List?)?.isNotEmpty == true) ...[gap12, for (final (i, sp) in (x['splits'] as List).indexed) RowTile('${t('Km', 'কিমি')} ${n(i + 1)}', icon: LucideIcons.flag, trail: Tx(minSec(sp), (ty) => ty.bodyM))],
          ])));

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (route.isNotEmpty && !mapReady) WidgetsBinding.instance.addPostFrameCallback((_) => mapReady = true);
    final km = meters / 1000;
    final pace = km > 0.05 ? (sec / km).round() : 0;
    if (!running) {
      return Load('/fitness', (f) {
        final runs = f['runs'] as List;
        return Screen(back: true, title: t('Walk or run', 'হাঁটা বা দৌড়'), children: [
          const Img('art-walk', h: 150, radius: 24),
          Tx(t('We record time, distance, pace and steps. Your route stays on your account only.', 'সময়, দূরত্ব, গতি ও স্টেপ রাখা হয়। আপনার পথ শুধু আপনার অ্যাকাউন্টে থাকে।'), (ty) => ty.bodyM, color: ds.text2),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [
            RowTile(t('Indoor (treadmill or at home)', 'ঘরের ভেতর (ট্রেডমিল বা বাসায়)'), icon: LucideIcons.house, sub: t('Distance from steps × stride ${(stride * 100).round()} cm', 'দূরত্ব = স্টেপ × ${n((stride * 100).round())} সেমি'),
                trail: Sw(indoor, onChanged: (v) { ref.read(prefsProvider).setBool('run_indoor', v); setState(() => indoor = v); })),
            if (indoor) RowTile(t('Change stride length', 'পায়ের দৈর্ঘ্য বদলান'), icon: LucideIcons.ruler, chev: true, onTap: () async {
              final v = await askText(context, t('Stride in cm', 'এক পা কত সেমি'), kb: TextInputType.number, initial: '${(stride * 100).round()}');
              final c = int.tryParse(v ?? '');
              if (c != null && c >= 30 && c <= 150) { ref.read(prefsProvider).setDouble('run_stride', c / 100); setState(() => stride = c / 100); }
            }),
            RowTile(t('Voice each kilometre', 'প্রতি কিলোমিটারে কণ্ঠ'), icon: LucideIcons.volume2, trail: Sw(voice, onChanged: (v) { ref.read(prefsProvider).setBool('run_voice', v); setState(() => voice = v); })),
          ])),
          const CoachLine('run'),
          if (runs.isNotEmpty) ...[
            Sec(t('Recent', 'সাম্প্রতিক')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final x in runs) RowTile('${n((num0(x['distanceM']) / 1000).toStringAsFixed(2))} ${t('km', 'কিমি')} · ${minSec(x['durationSec'])}', icon: x['planCode'] == 'INDOOR' ? LucideIcons.house : (x['route'] as List?)?.isNotEmpty == true ? LucideIcons.map : LucideIcons.footprints,
                  sub: '${relDay(parseDay(x['date'])!)} · ${x['avgPaceSec'] == null || x['avgPaceSec'] == 0 ? '' : '${minSec(x['avgPaceSec'])} /${t('km', 'কিমি')}'}${x['caloriesEst'] == null ? '' : ' · ${n(x['caloriesEst'])} ${t('kcal', 'ক্যালরি')}'}', chev: true,
                  onTap: () => _showRun(context, x)),
            ])),
          ],
        ], bottom: [Btn(t('Start', 'শুরু করুন'), icon: LucideIcons.play, onTap: start)]);
      });
    }
    return PopScope(canPop: false, onPopInvokedWithResult: (did, _) async {
      if (did) return;
      final leave = await confirm(context, t('Finish this session?', 'এই সেশন শেষ করবেন?'), t('Your time and distance so far will be saved.', 'এখন পর্যন্ত সময় ও দূরত্ব সেভ হবে।'), t('Finish', 'শেষ'));
      if (leave) stop();
    }, child: Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Padding(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(paused ? t('Paused', 'বিরতি') : indoor ? t('Indoor', 'ঘরের ভেতর') : t('Moving', 'চলছে'), (ty) => ty.titleM, align: TextAlign.center),
      if (route.isNotEmpty) ...[gap16, RouteMap(route, h: 200, follow: true, controller: mapCtl)],
      const Spacer(),
      Tx(minSec(sec), (ty) => ty.display.copyWith(fontSize: 64), align: TextAlign.center), gap24,
      Stats([(n(km.toStringAsFixed(2)), t('km', 'কিমি')), (pace == 0 ? '–' : minSec(pace), t('min / km', 'মিনিট / কিমি')), (n(steps), t('Steps', 'স্টেপ'))], colored: true), gap12,
      Stats([(n(splits.length), t('Splits', 'স্প্লিট')), (splits.isEmpty ? '–' : minSec(splits.last), t('Last km', 'শেষ কিমি')), (n((km * 60).round()), t('kcal (est.)', 'ক্যালরি (আনুমানিক)'))]),
      if (gpsNote != null) ...[gap16, Tx(gpsNote!, (ty) => ty.caption, color: ds.text2, align: TextAlign.center)],
      const Spacer(),
      Row(children: [
        Expanded(child: Btn(paused ? t('Resume', 'চালু') : t('Pause', 'বিরতি'), kind: BtnKind.soft, icon: paused ? LucideIcons.play : LucideIcons.pause, onTap: _pause)), gap12,
        Expanded(child: Btn(t('Finish', 'শেষ'), icon: LucideIcons.square, busy: busy, onTap: stop)),
      ]),
    ])))));
  }
}

class GymScreen extends ConsumerStatefulWidget {
  const GymScreen({super.key});
  @override
  ConsumerState<GymScreen> createState() => _GymState();
}

class _GymState extends ConsumerState<GymScreen> {
  String group = 'ALL';
  @override
  Widget build(BuildContext context) => Load('/gym/exercises', (rows) {
        final all = rows as List;
        final groups = ['ALL', ...{for (final x in all) x['muscleGroup'] as String}];
        final list = group == 'ALL' ? all : all.where((x) => x['muscleGroup'] == group).toList();
        return Screen(back: true, title: t('Gym log', 'জিম লগ'), sub: t('Log sets and see your best lifts.', 'সেট লিখুন, সেরা ওজন দেখুন।'), children: [
          Load('/gym/logs', (logs) {
            final ls = logs as List;
            if (ls.isEmpty) return const SizedBox.shrink();
            final byEx = {for (final x in all) x['id']: x};
            return Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final l in ls.take(4)) RowTile(lx(byEx[l['exerciseId']]?['name']), icon: LucideIcons.dumbbell,
                  sub: '${relDay(parseDay(l['date'])!)} · ${(l['sets'] as List).map((s) => '${n(s['reps'])}×${n(s['kg'])}kg').join(', ')}', trailText: l['oneRm'] == null ? null : '1RM ${n(l['oneRm'])}'),
            ]));
          }, bare: true),
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final g in groups) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(g == 'ALL' ? t('All', 'সব') : g[0] + g.substring(1).toLowerCase(), selected: group == g, onTap: () => setState(() => group = g))),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final x in list) RowTile(lx(x['name']), sub: '${x['muscleGroup']} · ${x['equipment']}', chev: true, onTap: () => _log(context, x)),
          ])),
        ]);
      });

  Future<void> _log(BuildContext context, Map ex) async {
    final sets = <(TextEditingController, TextEditingController)>[(TextEditingController(text: '10'), TextEditingController())];
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(lx(ex['name']), (ty) => ty.titleM), gap4,
          for (final cue in (ex['cues'] as List? ?? const [])) Tx('• ${lx(cue)}', (ty) => ty.caption, color: c.ds.text2),
          gap12,
          for (final (k, s) in sets.indexed) Padding(padding: const EdgeInsets.only(bottom: 8), child: Row(children: [
            Tx(t('Set ${k + 1}', 'সেট ${n(k + 1)}'), (ty) => ty.label), gap12,
            Expanded(child: Field(t('Reps', 'বার'), s.$1, kb: TextInputType.number)), gap8,
            Expanded(child: Field('kg', s.$2, kb: const TextInputType.numberWithOptions(decimal: true))),
          ])),
          Btn(t('Add set', 'সেট যোগ'), kind: BtnKind.text, icon: LucideIcons.plus, onTap: () => set(() => sets.add((TextEditingController(text: sets.last.$1.text), TextEditingController(text: sets.last.$2.text))))),
          gap8, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (ok != true || !context.mounted) return;
    final body = [for (final s in sets) if ((int.tryParse(s.$1.text) ?? 0) > 0) {'reps': int.parse(s.$1.text), 'kg': double.tryParse(s.$2.text) ?? 0}];
    if (body.isEmpty) return;
    try {
      final r = await ref.api.post('/gym/logs', {'exerciseId': ex['id'], 'sets': body}) as Map;
      ref.reload(['/gym/logs', '/fitness']);
      if (!context.mounted) return;
      toast(context, r['pr'] == true ? t('New personal best! 💪', 'নতুন ব্যক্তিগত রেকর্ড! 💪') : t('Saved', 'সেভ হয়েছে'));
      celebrate(context, r);
    } catch (e) {
      if (context.mounted) toast(context, e.toString());
    }
  }
}
