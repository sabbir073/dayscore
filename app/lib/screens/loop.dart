import '../ui/popup_host.dart';
import 'dart:async';

import '../core/live.dart';
import '../core/p4.dart' show LoopReminders, loopChanged;
import '../ui/kit.dart';

/// Master Prompt Part E (M47): the live part of Home ("এখন যা করার", "আসছে", "আজ সময়মতো হয়নি"), the motivation
/// room and tomorrow's changes from the night check-in. Nothing here is red and nothing says "failed" (E.7).

const kAmber = Color(0xFFE5A100);
const _reasons = [('NO_TIME', 'No time', 'সময় ছিল না'), ('SICK', 'Unwell', 'অসুস্থ'), ('FORGOT', 'Forgot', 'ভুলে গেছি'), ('NOT_FELT', 'Did not feel like it', 'ইচ্ছা করেনি'), ('OTHER', 'Other', 'অন্য')];

int _min(String? hm) {
  final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(hm ?? '');
  return m == null ? 0 : int.parse(m.group(1)!) * 60 + int.parse(m.group(2)!);
}

/// Seconds from now until `hm` today on the phone's clock (negative when passed).
int _secsTo(String? hm) {
  final now = DateTime.now();
  return _min(hm) * 60 - (now.hour * 3600 + now.minute * 60 + now.second);
}

/// "১০ মিনিট বাকি", with seconds in the last five minutes (E.2d point 1).
String _left(int secs) {
  if (secs <= 0) return t('time is up', 'সময় শেষ');
  if (secs < 300) return t('${secs ~/ 60}:${(secs % 60).toString().padLeft(2, '0')} left', '${n(secs ~/ 60)}:${n((secs % 60).toString().padLeft(2, '0'))} বাকি');
  final m = (secs / 60).ceil();
  return m >= 120 ? t('${m ~/ 60} h ${m % 60} min left', '${n(m ~/ 60)} ঘণ্টা ${n(m % 60)} মিনিট বাকি') : t('$m min left', '${n(m)} মিনিট বাকি');
}

String _in(int secs) {
  final m = (secs / 60).ceil();
  return m >= 60 ? t('in ${m ~/ 60} h ${m % 60} min', '${n(m ~/ 60)} ঘণ্টা ${n(m % 60)} মিনিট পরে') : t('in $m min', '${n(m)} মিনিট পরে');
}

Future<void> _afterChange(WidgetRef ref) async {
  ref.reload(['/loop/today', '/home', '/loop/room', '/days']);
  unawaited(LoopReminders.sync(ref.read(apiProvider), ref.read(prefsProvider)));
}

/// Marks done (kept on the phone when offline and sent later).
Future<bool> loopDone(BuildContext context, WidgetRef ref, Map item, {bool late = false, String? source}) async {
  var ok = true;
  try {
    await ref.api.sendOrQueue('POST', '/loop/done/${item['id']}', {'late': late, 'source': ?source});
  } catch (e) {
    ok = false;
    if (context.mounted) toast(context, '$e');
  }
  if (ok) await _afterChange(ref);
  return ok;
}

Future<String?> pickReason(BuildContext context) => sheet<String>(context, title: t('Why not today?', 'আজ কেন নয়?'), (c) => Column(mainAxisSize: MainAxisSize.min, children: [
      Tx(t('No points are lost. It just helps me plan better.', 'কোনো পয়েন্ট কাটবে না। শুধু ভালো প্ল্যান করতে সাহায্য করবে।'), (ty) => ty.bodyS), gap12,
      Wrap(spacing: 8, runSpacing: 8, children: [for (final r in _reasons) Pill(t(r.$2, r.$3), onTap: () => Navigator.pop(c, r.$1))]),
      gap16,
    ]));

Future<void> loopSkip(BuildContext context, WidgetRef ref, Map item) async {
  final reason = await pickReason(context);
  if (reason == null || !context.mounted) return;
  try {
    await ref.api.sendOrQueue('POST', '/loop/skip/${item['id']}', {'reason': reason});
    await _afterChange(ref);
  } catch (e) {
    if (context.mounted) toast(context, '$e');
  }
}

/// "পরে করি": a new time today or tomorrow.
Future<void> loopMove(BuildContext context, WidgetRef ref, Map item) async {
  final day = await sheet<String>(context, title: t('When shall we do it?', 'কখন করবেন?'), (c) => Column(mainAxisSize: MainAxisSize.min, children: [
        Btn(t('Later today', 'আজ পরে'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'today')), gap8,
        Btn(t('Tomorrow', 'আগামীকাল'), kind: BtnKind.soft, onTap: () => Navigator.pop(c, 'tomorrow')), gap16,
      ]));
  if (day == null || !context.mounted) return;
  final now = TimeOfDay.now();
  final to = await pickTime(context, day == 'today' ? '${((now.hour + 1) % 24).toString().padLeft(2, '0')}:00' : (item['time'] ?? '09:00'));
  if (to == null || !context.mounted) return;
  final ok = await attempt(context, () async { await ref.api.post('/loop/move/${item['id']}', {'to': to, 'day': day}); });
  if (ok && context.mounted) {
    toast(context, day == 'today' ? t('Moved to ${clock(to)}', '${clock(to)}-এ সরানো হলো') : t('Moved to tomorrow, ${clock(to)}', 'কাল ${clock(to)}-এ সরানো হলো'));
    await _afterChange(ref);
  }
}

/// Home, top: open items as live cards by deadline, then the next three, then what was not done on time.
class NowStack extends ConsumerStatefulWidget {
  const NowStack({super.key});
  @override
  ConsumerState<NowStack> createState() => _NowStackState();
}

class _NowStackState extends ConsumerState<NowStack> {
  Timer? _tick;
  bool more = false;
  final _gone = <String>{};
  int _lastState = -1;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); });
    loopChanged.addListener(_changed);
  }

  void _changed() => ref.reload(['/loop/today', '/home']);

  @override
  void dispose() {
    _tick?.cancel();
    loopChanged.removeListener(_changed);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!ref.on('loop.now')) return const SizedBox.shrink();
    return Load('/loop/today', bare: true, (d) {
      final ds = context.ds;
      final items = ((d['items'] as List?) ?? const []).cast<Map>().where((i) => !_gone.contains(i['id'])).toList();
      // The phone's own clock moves items between coming, open and missed, so the stack is right without a refetch.
      bool pending(Map i) => i['status'] == 'PENDING' && i['windowStart'] != null;
      final open = [for (final i in items) if (pending(i) && _secsTo(i['windowStart']) <= 0 && _secsTo(i['deadline']) > 0) i]..sort((a, b) => _min(a['deadline']).compareTo(_min(b['deadline'])));
      final coming = [for (final i in items) if (pending(i) && _secsTo(i['windowStart']) > 0) i]..sort((a, b) => _min(a['windowStart']).compareTo(_min(b['windowStart'])));
      final missed = [for (final i in items) if (pending(i) && _secsTo(i['deadline']) <= 0) i];
      LiveTask.sync(open, coming, day: '${d['date'] ?? ''}', on: ref.on('loop.liveActivity'));
      // When an item crosses its deadline or opens, tell the rest of Home once.
      final sig = open.length * 1000 + missed.length;
      if (_lastState != -1 && sig != _lastState) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) ref.reload(['/home']); });
      _lastState = sig;
      if (open.isEmpty && coming.isEmpty && missed.isEmpty) return const SizedBox.shrink();
      final shown = more ? open : open.take(3).toList();

      Widget card(Map i) {
        final total = (_min(i['deadline']) - _min(i['windowStart'])) * 60;
        final left = _secsTo(i['deadline']);
        final frac = total <= 0 ? 0.0 : (left / total).clamp(0.0, 1.0);
        final amber = frac <= .25;
        return Box(shadow: true, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            IconBadge(ic(i['icon']), size: 40), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(i['title']), (ty) => ty.titleS, max: 2),
              Tx('${i['why'] ?? ''}${i['food'] == 'BEFORE' ? t(' · before food', ' · খাবারের আগে') : i['food'] == 'AFTER' ? t(' · after food', ' · খাবারের পরে') : ''}', (ty) => ty.caption, color: ds.text2),
            ])),
            Tx(_left(left), (ty) => ty.titleS, color: amber ? kAmber : ds.primary),
          ]),
          gap8,
          ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(value: frac, minHeight: 6, backgroundColor: ds.track, color: amber ? kAmber : ds.primary)),
          gap12,
          Row(children: [
            Expanded(child: UiKey('home.done', child: Btn(t('Done', 'হয়ে গেছে'), onTap: () async {
              setState(() => _gone.add(i['id']));
              if (!await loopDone(context, ref, i, source: 'CARD') && mounted) setState(() => _gone.remove(i['id']));
            }))),
            gap8,
            Pill(t('In 10 min', '১০ মিনিট পরে'), onTap: () {
              unawaited(LoopReminders.snooze('${i['id']}', lx(i['title']), '${d['date']}', ((i['tier'] ?? 2) as num).toInt(), i['deadline'] as String?));
              toast(context, t('I will remind you in 10 minutes', '১০ মিনিট পরে মনে করিয়ে দেব'));
            }),
            gap8,
            Pill(t('Not today', 'আজ না'), onTap: () => loopSkip(context, ref, i)),
          ]),
        ]));
      }

      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (open.isNotEmpty) ...[
          Sec(t('Now', 'এখন যা করার')),
          for (final i in shown) Padding(padding: const EdgeInsets.only(bottom: 10), child: card(i)),
          if (open.length > 3 && !more) Center(child: Btn(t('${open.length - 3} more', 'আরও ${n(open.length - 3)}টা'), kind: BtnKind.text, wide: false, onTap: () => setState(() => more = true))),
        ],
        if (coming.isNotEmpty) ...[
          Sec(t('Coming up', 'আসছে')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final i in coming.take(3)) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
              Icon(ic(i['icon']), size: 18, color: ds.primary), gap12,
              Expanded(child: Tx(lx(i['title']), (ty) => ty.bodyM, max: 1)),
              Tx(clock(i['windowStart']), (ty) => ty.label), gap8,
              Tx(_in(_secsTo(i['windowStart'])), (ty) => ty.caption, color: ds.text2),
            ])),
          ])),
        ],
        if (missed.isNotEmpty) ...[
          gap12,
          Box(color: ds.warningSoft, onTap: ref.on('loop.room') ? () => context.push('/room') : null, child: Row(children: [
            Container(width: 10, height: 10, decoration: const BoxDecoration(color: kAmber, shape: BoxShape.circle)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Not on time today', 'আজ সময়মতো হয়নি'), (ty) => ty.titleS),
              Tx(t('${missed.length} left. Shall we do them together?', '${n(missed.length)}টা কাজ বাকি — আমার সাথে করবেন?'), (ty) => ty.bodyS),
              gap4,
              Tx(missed.take(3).map((i) => '${lx(i['title'])} · ${clock(i['deadline'])}').join('\n'), (ty) => ty.caption, color: ds.text2),
            ])),
            Icon(LucideIcons.chevronRight, size: 20, color: ds.icon),
          ])),
        ],
        gap8,
      ]);
    });
  }
}

/// E.4 the motivation room: a warm amber-and-dark place for what was missed, never red, never shaming.
class MotivationRoomScreen extends ConsumerWidget {
  const MotivationRoomScreen({super.key});
  static const _areas = {'FAITH': ('Faith', 'ইবাদত'), 'HEALTH': ('Health', 'স্বাস্থ্য'), 'FITNESS': ('Fitness', 'ব্যায়াম'), 'FOOD': ('Food', 'খাবার'), 'MONEY': ('Money', 'টাকা'), 'MIND': ('Mind', 'মন'), 'PEOPLE': ('Family', 'পরিবার'), 'WORK': ('Work', 'কাজ'), 'HOME': ('Home', 'ঘর')};

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final base = Ds.of(ref.watch(lookProvider).faith, dark: true);
    return Theme(data: buildTheme(base, Lang.code), child: Builder(builder: (context) {
      final ds = context.ds;
      return Scaffold(backgroundColor: const Color(0xFF1C1508), body: Load('/loop/room', (r) {
        final areas = ((r['areas'] as List?) ?? const []).cast<Map>();
        final hint = r['hint'] as Map?;
        return SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
          Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: Colors.white.withValues(alpha: .08), onTap: () => context.pop()), gap12,
            Expanded(child: Tx(t('Motivation room', 'উৎসাহের ঘর'), (ty) => ty.titleM, color: Colors.white)),
          ]),
          gap12,
          Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(borderRadius: BorderRadius.circular(24), gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5A3D06), Color(0xFF2B1F0A)])),
              child: Row(children: [
                Companion(mood: areas.isEmpty ? 'joy' : 'worried', size: 96), gap12,
                Expanded(child: Tx('${r['line'] ?? ''}', (ty) => ty.bodyL, color: Colors.white)),
              ])),
          if (hint != null) ...[gap12, Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: kAmber.withValues(alpha: .14), borderRadius: BorderRadius.circular(18), border: Border.all(color: kAmber.withValues(alpha: .4))),
              child: Row(children: [const Icon(LucideIcons.lightbulb, color: kAmber, size: 20), gap12, Expanded(child: Tx('${hint['text']}', (ty) => ty.bodyM, color: Colors.white))]))],
          if (areas.isEmpty) ...[gap24, Center(child: Btn(t('Back to Home', 'হোমে ফিরুন'), wide: false, onTap: () => context.pop()))],
          for (final a in areas) ...[
            gap16,
            Tx(t(_areas[a['area']]?.$1 ?? '${a['area']}', _areas[a['area']]?.$2 ?? '${a['area']}'), (ty) => ty.label, color: kAmber),
            for (final i in (a['items'] as List).cast<Map>()) Padding(padding: const EdgeInsets.only(top: 8), child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .06), borderRadius: BorderRadius.circular(20)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Icon(ic(i['icon']), color: kAmber, size: 20), gap12,
                    Expanded(child: Tx(lx(i['title']), (ty) => ty.titleS, color: Colors.white, max: 2)),
                    Tx(t('due ${clock(i['deadline'])}', '${clock(i['deadline'])} পর্যন্ত ছিল'), (ty) => ty.caption, color: Colors.white60),
                  ]),
                  if (i['medicineNote'] == true) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(t('For the next dose, check the medicine leaflet or ask a pharmacist. Never take a double dose.', 'পরের ডোজ নিয়ে কী করবেন, ওষুধের কাগজ বা ফার্মাসিস্টের পরামর্শ দেখুন। কখনো ডাবল ডোজ নয়।'), (ty) => ty.caption, color: Colors.white70)),
                  gap12,
                  Row(children: [
                    Expanded(child: FilledButton(style: FilledButton.styleFrom(backgroundColor: kAmber, foregroundColor: const Color(0xFF1C1508), shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 12)),
                        onPressed: () async {
                          // A guided item opens its own screen; anything else is marked done late for part of its score.
                          final link = i['link'] as String?;
                          if (link != null && link.startsWith('/play/')) { context.push(link); return; }
                          if (await loopDone(context, ref, i, late: true, source: 'ROOM') && context.mounted) toast(context, t('Done late still counts. Well done.', 'দেরিতে হলেও হয়েছে। সাবাশ!'));
                        }, child: Text(t('Do it now', 'এখনই করি'), style: const TextStyle(fontWeight: FontWeight.w700)))),
                    gap8,
                    Expanded(child: OutlinedButton(style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white24), shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(vertical: 12)),
                        onPressed: () => loopMove(context, ref, i), child: Text(t('Later', 'পরে করি')))),
                    gap8,
                    TextButton(onPressed: () => loopSkip(context, ref, i), child: Text(t('Skip', 'বাদ দিই'), style: TextStyle(color: ds.text2))),
                  ]),
                ]))),
          ],
        ]));
      }));
    }));
  }
}

/// E.5 "কাল কি আলাদা কিছু আছে?": chips or a line of text become tomorrow's changes, accepted with one tap.
class TomorrowCard extends ConsumerStatefulWidget {
  const TomorrowCard({super.key});
  @override
  ConsumerState<TomorrowCard> createState() => _TomorrowCardState();
}

class _TomorrowCardState extends ConsumerState<TomorrowCard> {
  static const _chips = [('OFF', 'Day off', 'অফিস বন্ধ'), ('TRAVEL', 'Going out', 'বাইরে যাচ্ছি'), ('GUESTS', 'Guests coming', 'মেহমান আসবে'), ('DOCTOR', 'Doctor visit', 'ডাক্তারের কাছে যাব'), ('EXAM', 'Exam', 'পরীক্ষা'), ('FAST', 'Fasting', 'রোজা রাখব'), ('SICK', 'Unwell', 'অসুস্থ')];
  final picked = <String>{};
  final text = TextEditingController();
  Map? preview;
  bool busy = false, accepted = false;

  @override
  void dispose() { text.dispose(); super.dispose(); }

  Future<void> _see() async {
    setState(() => busy = true);
    Map? r;
    final ok = await attempt(context, () async { r = await ref.api.post('/loop/tomorrow', {'chips': picked.toList(), 'text': text.text.trim()}) as Map; });
    if (!mounted) return;
    setState(() { busy = false; if (ok) preview = r; });
  }

  Future<void> _accept() async {
    setState(() => busy = true);
    final ok = await attempt(context, () async { await ref.api.post('/loop/tomorrow/accept', {}); });
    if (!mounted) return;
    setState(() { busy = false; accepted = ok; });
    if (ok) unawaited(LoopReminders.sync(ref.read(apiProvider), ref.read(prefsProvider)));
  }

  @override
  Widget build(BuildContext context) {
    if (!ref.on('loop.night')) return const SizedBox.shrink();
    final ds = context.ds;
    final p = preview;
    return Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(t('Anything different tomorrow?', 'কাল কি আলাদা কিছু আছে?'), (ty) => ty.titleS), gap8,
      if (accepted) Row(children: [Icon(LucideIcons.circleCheck, color: ds.primary, size: 20), gap8, Expanded(child: Tx(t('Tomorrow’s plan is updated.', 'কালকের প্ল্যান সাজানো হয়েছে।'), (ty) => ty.bodyM))])
      else if (p != null) ...[
        for (final x in ((p['adding'] as List?) ?? const []).cast<Map>()) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Icon(LucideIcons.plus, size: 16, color: ds.primary), gap8, Expanded(child: Tx('${lx(x['title'])}${x['time'] == null ? '' : ' · ${clock(x['time'])}'}', (ty) => ty.bodyM))])),
        for (final x in ((p['resting'] as List?) ?? const []).cast<Map>()) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Icon(LucideIcons.moon, size: 16, color: ds.text2), gap8, Expanded(child: Tx(t('${lx(x['title'])} rests', '${lx(x['title'])} — কাল বিশ্রাম'), (ty) => ty.bodyM, color: ds.text2))])),
        if (((p['adding'] as List?) ?? const []).isEmpty && ((p['resting'] as List?) ?? const []).isEmpty) Tx(t('Nothing changes: the regular plan runs.', 'কিছু বদলাচ্ছে না: নিয়মিত প্ল্যানই চলবে।'), (ty) => ty.bodyS),
        gap12,
        Row(children: [
          Expanded(child: Btn(t('Yes, do this', 'হ্যাঁ, এভাবেই'), busy: busy, onTap: _accept)), gap8,
          Btn(t('Change', 'বদলাই'), kind: BtnKind.text, wide: false, onTap: () => setState(() => preview = null)),
        ]),
      ] else ...[
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final c in _chips) Pill(t(c.$2, c.$3), selected: picked.contains(c.$1), onTap: () => setState(() => picked.contains(c.$1) ? picked.remove(c.$1) : picked.add(c.$1))),
        ]),
        gap8,
        Field('', text, hint: t('Or write: meeting at 8 tomorrow morning', 'অথবা লিখুন: কাল সকাল ৮টায় মিটিং আছে'), onChanged: (_) => setState(() {})),
        gap8,
        Btn(t('Show tomorrow', 'কালকের প্ল্যান দেখাও'), kind: BtnKind.soft, busy: busy, onTap: picked.isEmpty && text.text.trim().isEmpty ? null : _see),
      ],
    ]));
  }
}
