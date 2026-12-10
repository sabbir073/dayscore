import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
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
  static const types = [null, 'EXERCISE', 'STRETCH', 'BREATHING', 'PRAYER', 'FACE', 'KIDS', 'RECOVERY'];
  @override
  Widget build(BuildContext context) => Load('/routines', (rows) {
        final all = rows as List;
        final list = type == null ? all : all.where((x) => x['type'] == type).toList();
        return Screen(back: true, title: t('Guided routines', 'গাইডেড রুটিন'), sub: t('Follow along, step by step, with a timer.', 'টাইমারসহ ধাপে ধাপে অনুসরণ করুন।'),
            actionIcon: LucideIcons.flag, onAction: () => context.push('/milestones'), children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final x in types) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(routineType(x), selected: type == x, onTap: () => setState(() => type = x))),
          ])),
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

class MilestonesScreen extends ConsumerWidget {
  const MilestonesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/milestones', (m) {
        final b = m['baseline'] as Map, list = m['milestones'] as List;
        return Screen(back: true, title: t('Your next steps', 'আপনার পরের ধাপ'), sub: t('Goals made from your own last 4 weeks.', 'আপনার গত ৪ সপ্তাহ থেকে তৈরি লক্ষ্য।'), children: [
          Stats([(n(b['avgScore']), t('Avg score', 'গড় স্কোর')), (b['stepsPerDay'] == null ? '–' : n(b['stepsPerDay']), t('Steps a day', 'দিনে স্টেপ')), (n(b['sessionsPerWeek']), t('Sessions a week', 'সপ্তাহে সেশন'))], colored: true),
          for (final (k, x) in list.indexed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              IconBadge(ic(x['icon']), bg: tone(context, k).$1, fg: tone(context, k).$2), gap12,
              Expanded(child: Tx(lx(x['title']), (ty) => ty.titleS)),
              if (x['status'] == 'REACHED') const Icon(LucideIcons.circleCheck, color: Ds.success),
            ]),
            gap8, Tx(lx(x['copy']), (ty) => ty.bodyM, color: context.ds.text2), gap12,
            Bar(num0(x['progress']).toDouble().clamp(0, 1)), gap4,
            Tx('${n((num0(x['progress']) * 100).round())}%', (ty) => ty.caption, color: context.ds.text2),
          ])),
          if (list.isEmpty) Empty(t('Keep going', 'চালিয়ে যান'), t('A few more days of use and we will suggest your next step.', 'আরও কয়েক দিন ব্যবহার করলে পরের ধাপ দেখাব।'), icon: LucideIcons.flag),
        ]);
      });
}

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
      await c.start();
      await c.send();
      if (mounted) ref.reload(['/fitness']);
    });
  }

  @override
  Widget build(BuildContext context) {
    final counter = ref.watch(stepCounterProvider);
    return Load('/fitness', (f) {
      final today = f['today'] as Map?;
      final days = (f['steps'] as List);
      final goal = num0(today?['goal'] ?? 6000).toInt();
      return ValueListenableBuilder<int?>(valueListenable: counter.today, builder: (context, live, _) {
        final steps = [num0(today?['steps']).toInt(), live ?? 0].reduce((a, b) => a > b ? a : b);
        final auto = counter.supported && !counter.denied;
        return Screen(back: true, title: t('Steps', 'স্টেপ'), children: [
          Box(child: Column(children: [
            Tx(n(steps), (ty) => ty.display), Tx(t('of ${n(goal)} today', 'আজ ${n(goal)}-এর মধ্যে'), (ty) => ty.bodyM, color: context.ds.text2), gap12,
            Bar((steps / (goal == 0 ? 1 : goal)).clamp(0, 1).toDouble(), h: 12), gap8,
            Tx(t('About ${(steps * 0.75 / 1000).toStringAsFixed(1)} km', 'প্রায় ${n((steps * 0.75 / 1000).toStringAsFixed(1))} কিমি'), (ty) => ty.caption, color: context.ds.text2),
          ])),
          const CoachLine('steps'),
          if (days.isNotEmpty) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Last 2 weeks', 'গত ২ সপ্তাহ'), (ty) => ty.titleS), gap12,
            Bars([for (final d in days) (num0(d['steps']) / (goal == 0 ? 1 : goal)).clamp(0, 1.5).toDouble() / 1.5], [for (final d in days) n(parseDay(d['date'])?.day ?? '')], highlight: days.length - 1),
          ])),
          if (auto)
            NoteCard(t('Counting on its own', 'নিজে থেকেই গোনা হচ্ছে'), t('Your phone counts your steps while it is with you. Steps walked before you first opened DayScore today may be missing; you can type a higher number below.', 'ফোন সঙ্গে থাকলে স্টেপ নিজে থেকেই গোনা হয়। আজ DayScore প্রথম খোলার আগের স্টেপ বাদ পড়তে পারে; নিচে বেশি সংখ্যাটি লিখে দিতে পারেন।'), icon: LucideIcons.footprints)
          else if (counter.supported)
            NoteCard(t('Turn on step counting', 'স্টেপ গোনা চালু করুন'), t('Allow “Physical activity” so DayScore can count your steps. Or type the number yourself.', '“শারীরিক কার্যকলাপ” অনুমতি দিন, তাহলে DayScore স্টেপ গুনবে। অথবা নিজে সংখ্যা লিখুন।'), icon: LucideIcons.footprints, foot: t('Tap to allow', 'অনুমতি দিতে ট্যাপ করুন'), onTap: () async {
              await counter.start(ask: true);
              if (mounted) setState(() {});
            })
          else
            NoteCard(t('Counting steps', 'স্টেপ গোনা'), t('Steps are counted on the phone app. Here you can type the number from your phone or watch.', 'ফোনের অ্যাপে স্টেপ নিজে থেকে গোনা হয়। এখানে ফোন বা ঘড়ির সংখ্যাটি লিখতে পারেন।'), icon: LucideIcons.footprints),
        ], bottom: [
          Btn(t('Enter today’s steps', 'আজকের স্টেপ লিখুন'), kind: auto ? BtnKind.secondary : BtnKind.primary, icon: LucideIcons.pencil, onTap: () async {
            final v = await askFields(context, t('Today’s steps', 'আজকের স্টেপ'), [(t('Steps', 'স্টেপ'), TextInputType.number), (t('Daily goal', 'দৈনিক লক্ষ্য'), TextInputType.number)], initial: ['${steps == 0 ? '' : steps}', '$goal']);
            if (v == null || !context.mounted) return;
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

class _RunState extends ConsumerState<RunScreen> {
  bool running = false, paused = false, busy = false;
  int sec = 0;
  double meters = 0;
  final splits = <int>[];
  final route = <List<double>>[];
  final mapCtl = MapController();
  bool mapReady = false;
  Position? last;
  Timer? timer;
  StreamSubscription<Position>? sub;
  String? gpsNote;

  @override
  void dispose() {
    timer?.cancel();
    sub?.cancel();
    super.dispose();
  }

  Future<void> start() async {
    if (!kIsWeb) {
      try {
        var p = await Geolocator.checkPermission();
        if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
        if (p == LocationPermission.denied || p == LocationPermission.deniedForever || !await Geolocator.isLocationServiceEnabled()) {
          gpsNote = t('Location is off, so only time is recorded. You can type the distance at the end.', 'লোকেশন বন্ধ, তাই শুধু সময় রাখা হচ্ছে। শেষে দূরত্ব লিখতে পারবেন।');
        } else {
          sub = Geolocator.getPositionStream(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 5)).listen(_onPos);
        }
      } catch (_) {
        gpsNote = t('GPS is not available on this device.', 'এই ডিভাইসে GPS নেই।');
      }
    } else {
      gpsNote = t('GPS works in the phone app. Here only time is recorded.', 'GPS ফোনের অ্যাপে কাজ করে। এখানে শুধু সময় রাখা হচ্ছে।');
    }
    timer = Timer.periodic(const Duration(seconds: 1), (_) { if (!paused && mounted) setState(() => sec++); });
    setState(() => running = true);
  }

  void _onPos(Position p) {
    if (paused) return;
    if (p.accuracy > 30) return;
    if (last != null) {
      final d = Geolocator.distanceBetween(last!.latitude, last!.longitude, p.latitude, p.longitude);
      if (d < 100) {
        final before = meters ~/ 1000;
        meters += d;
        if (meters ~/ 1000 > before) splits.add(sec - splits.fold(0, (a, b) => a + b));
      }
    }
    last = p;
    if (route.length < 2000) route.add([double.parse(p.latitude.toStringAsFixed(5)), double.parse(p.longitude.toStringAsFixed(5))]);
    if (mapReady) {
      try {
        mapCtl.move(LatLng(p.latitude, p.longitude), mapCtl.camera.zoom);
      } catch (_) {}
    }
    setState(() {});
  }

  Future<void> stop() async {
    timer?.cancel();
    await sub?.cancel();
    if (!mounted) return;
    var dist = meters;
    if (dist < 50) {
      final v = await askText(context, t('How far did you go? (km)', 'কত দূর গেলেন? (কিমি)'), kb: const TextInputType.numberWithOptions(decimal: true));
      dist = (double.tryParse(v ?? '') ?? 0) * 1000;
    }
    if (!mounted) return;
    setState(() => busy = true);
    try {
      await ref.api.post('/runs', {'durationSec': sec, 'distanceM': dist.round(), 'splits': splits, if (route.length > 1) 'route': route});
      ref.reload(['/fitness', '/home']);
      if (mounted) { toast(context, t('Run saved', 'দৌড় সেভ হয়েছে')); context.pop(); }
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
          Tx(t('We record time, distance and pace. Your route stays on your account only.', 'সময়, দূরত্ব ও গতি রাখা হয়। আপনার পথ শুধু আপনার অ্যাকাউন্টে থাকে।'), (ty) => ty.bodyM, color: ds.text2),
          const CoachLine('run'),
          if (runs.isNotEmpty) ...[
            Sec(t('Recent', 'সাম্প্রতিক')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final x in runs) RowTile('${n((num0(x['distanceM']) / 1000).toStringAsFixed(2))} ${t('km', 'কিমি')} · ${minSec(x['durationSec'])}', icon: (x['route'] as List?)?.isNotEmpty == true ? LucideIcons.map : LucideIcons.footprints,
                  sub: '${relDay(parseDay(x['date'])!)} · ${x['avgPaceSec'] == null ? '' : '${minSec(x['avgPaceSec'])} /${t('km', 'কিমি')}'}', chev: (x['route'] as List?)?.isNotEmpty == true,
                  onTap: (x['route'] as List?)?.isNotEmpty == true ? () => _showRun(context, x) : null),
            ])),
          ],
        ], bottom: [Btn(t('Start', 'শুরু করুন'), icon: LucideIcons.play, onTap: start)]);
      });
    }
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Padding(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(paused ? t('Paused', 'বিরতি') : t('Moving', 'চলছে'), (ty) => ty.titleM, align: TextAlign.center),
      if (route.isNotEmpty) ...[gap16, RouteMap(route, h: 200, follow: true, controller: mapCtl)],
      const Spacer(),
      Tx(minSec(sec), (ty) => ty.display.copyWith(fontSize: 64), align: TextAlign.center), gap24,
      Stats([(n(km.toStringAsFixed(2)), t('km', 'কিমি')), (pace == 0 ? '–' : minSec(pace), t('min / km', 'মিনিট / কিমি')), (n(splits.length), t('Splits', 'স্প্লিট'))], colored: true),
      if (gpsNote != null) ...[gap16, Tx(gpsNote!, (ty) => ty.caption, color: ds.text2, align: TextAlign.center)],
      const Spacer(),
      Row(children: [
        Expanded(child: Btn(paused ? t('Resume', 'চালু') : t('Pause', 'বিরতি'), kind: BtnKind.soft, icon: paused ? LucideIcons.play : LucideIcons.pause, onTap: () => setState(() => paused = !paused))), gap12,
        Expanded(child: Btn(t('Finish', 'শেষ'), icon: LucideIcons.square, busy: busy, onTap: stop)),
      ]),
    ]))));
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
