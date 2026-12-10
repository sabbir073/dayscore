import 'dart:async';

import '../ui/kit.dart';
import '../ui/media.dart';
import '../ui/more.dart' show Tag;
import 'parent.dart' show kidClock, readingSheet;

// Kid Mode (Phase 3 Part 8.4): big picture cards, one task at a time, a Bangla voice, a star jar that fills,
// a cheer on every tick and "আজ সব শেষ!" at the end. No scores against other children, no boards, no chat, no ads.
// Leaving needs the parent's PIN.

class KidModeScreen extends ConsumerStatefulWidget {
  const KidModeScreen({super.key});
  @override
  ConsumerState<KidModeScreen> createState() => _KidState();
}

class _KidState extends ConsumerState<KidModeScreen> {
  final voice = KidVoice();
  final page = PageController(viewportFraction: .88);
  int at = -1;
  bool busy = false, praised = false, greeted = false;
  String? cheer;
  int cheerStars = 0;

  @override
  void dispose() { voice.stop(); page.dispose(); super.dispose(); }

  Map? get d => ref.read(getProvider('/kid')).value as Map?;

  void _arrive(Map d) {
    final tasks = d['tasks'] as List;
    if (at < 0) {
      final i = tasks.indexWhere((x) => x['state'] == 'OPEN');
      at = i >= 0 ? i : tasks.indexWhere((x) => x['state'] != 'DONE');
      if (at < 0) at = 0;
      WidgetsBinding.instance.addPostFrameCallback((_) { if (page.hasClients) page.jumpToPage(at); });
    }
    if (!greeted) { greeted = true; voice.say(d['voice']?['KID_HELLO']); }
    if (!praised && (d['praise'] as List).isNotEmpty) { praised = true; WidgetsBinding.instance.addPostFrameCallback((_) => _showPraise(d)); }
  }

  Future<void> _showPraise(Map d) async {
    for (final p in d['praise'] as List) {
      if (!mounted) return;
      final st = (d['stickers'] as List).cast<Map>().firstWhere((s) => s['id'] == p['sticker'], orElse: () => {'emoji': '🌟', 'en': 'Shabash!', 'bn': 'শাবাশ!'});
      voice.say(d['voice']?['KID_PRAISE']);
      await showDialog(context: context, builder: (c) => Dialog(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(32)), child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(p['kind'] == 'VOICE' ? '🎙️' : '${st['emoji']}', style: const TextStyle(fontSize: 96)), gap12,
            Tx(t('Shabash from ${p['fromName']}!', '${p['fromName']}-এর শাবাশ!'), (ty) => ty.titleL, align: TextAlign.center),
            if (p['kind'] != 'VOICE') Tx(Lang.bn ? '${st['bn']}' : '${st['en']}', (ty) => ty.titleM, color: c.ds.brand),
            if (p['kind'] == 'VOICE') ...[gap12, Btn(t('Listen', 'শোনো'), icon: LucideIcons.volume2, onTap: () async { try { final b = await ref.api.bytes('/kid/blob/${p['voiceKey']}'); await playBytes(b, 'audio/wav'); } catch (_) {} })],
            gap16, Btn(t('Thank you!', 'ধন্যবাদ!'), onTap: () => Navigator.pop(c)),
          ]))));
      ref.api.post('/kid/praise/${p['id']}/seen').ignore();
    }
  }

  Future<void> _done(Map task) async {
    if (busy) return;
    if (task['doneMode'] == 'ROUTINE' && task['routineSlug'] != null) {
      await context.push('/kid-mode/play/${task['routineSlug']}?task=${task['id']}');
      final fresh = await ref.refresh(getProvider('/kid').future) as Map;
      final t2 = (fresh['tasks'] as List).firstWhere((x) => x['id'] == task['id'], orElse: () => null);
      if (t2?['state'] == 'DONE') _celebrate(fresh, num0(task['stars']).toInt());
      return;
    }
    String? proof;
    if (task['doneMode'] == 'PHOTO') {
      try { proof = await photoProof(context, ref, '/kid/blob'); } on ApiError catch (e) { if (mounted) toast(context, e.message); }
      if (proof == null) return;
    }
    setState(() => busy = true);
    try {
      final r = await ref.api.post('/kid/tasks/${task['id']}/done', {'proofKey': ?proof}) as Map;
      final fresh = await ref.refresh(getProvider('/kid').future) as Map;
      if (r['status'] == 'WAITING') {
        voice.say({'en': 'Great! Abbu or Ammu will check.', 'bn': 'দারুণ! আব্বু-আম্মু দেখে নেবেন।'});
        _next(fresh);
      } else {
        _celebrate(fresh, num0(r['earned']).toInt());
      }
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _celebrate(Map fresh, int stars) {
    final all = (fresh['progress'] as Map)['allDone'] == true;
    setState(() { cheer = all ? 'ALL' : 'ONE'; cheerStars = stars; });
    final lines = fresh['voice'] as Map?;
    voice.say(lines?[all ? 'KID_ALLDONE' : stars > 0 ? 'KID_STAR' : 'KID_DONE']);
    Timer(Duration(milliseconds: all ? 3200 : 1600), () {
      if (!mounted) return;
      setState(() => cheer = null);
      if (!all) _next(fresh);
    });
  }

  void _next(Map fresh) {
    final tasks = fresh['tasks'] as List;
    var i = tasks.indexWhere((x) => x['state'] == 'OPEN');
    if (i < 0) i = tasks.indexWhere((x) => x['state'] == 'MISSED');
    if (i >= 0 && page.hasClients) { page.animateToPage(i, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic); voice.say(fresh['voice']?['KID_NEXT']); }
  }

  Future<void> _exit() async {
    final pin = await sheet<String>(context, (c) => const _PinPad());
    if (pin == null || !mounted) return;
    voice.stop();
    if (await attempt(context, () => ref.read(authProvider.notifier).exitKidMode(pin)) && mounted) context.go('/kids');
  }

  @override
  Widget build(BuildContext context) {
    final v = ref.watch(getProvider('/kid'));
    final ds = context.ds;
    final d = v.value as Map?;
    if (d == null) {
      return Scaffold(backgroundColor: ds.primarySoft, body: Center(child: v.hasError
          ? Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Text('🙈', style: TextStyle(fontSize: 72)), gap12, Tx(t('Could not load. Try again.', 'লোড হয়নি। আবার চেষ্টা করো।'), (ty) => ty.titleM), gap16,
              Btn(t('Try again', 'আবার চেষ্টা'), wide: false, onTap: () => ref.invalidate(getProvider('/kid'))), gap8, TextButton(onPressed: _exit, child: Text(t('Parent: unlock', 'অভিভাবক: আনলক'))),
            ]))
          : const CircularProgressIndicator()));
    }
    _arrive(d);
    final tasks = d['tasks'] as List;
    final p = d['progress'] as Map;
    final jar = d['jar'] as Map;
    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: ds.primarySoft,
        body: SafeArea(child: Stack(children: [
          Column(children: [
            Padding(padding: const EdgeInsets.fromLTRB(20, 12, 8, 0), child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('Hi ${d['child']['name']}!', 'হাই ${d['child']['name']}!'), (ty) => ty.titleL.copyWith(fontSize: 28)),
                Tx(t('${p['done']} of ${p['total']} done', '${n(p['total'])}টির মধ্যে ${n(p['done'])}টি শেষ'), (ty) => ty.bodyL, color: ds.text2),
              ])),
              _Jar(stars: num0(d['stars']).toInt(), target: num0(jar['target']).toInt(), reward: jar['reward'] as Map?, onTap: () => _rewards(d)),
              IconButton(tooltip: t('Parent', 'অভিভাবক'), icon: Icon(LucideIcons.lock, color: ds.icon, size: 20), onPressed: _exit),
            ])),
            gap12,
            SizedBox(height: 18, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 20), children: [
              for (final (i, x) in tasks.indexed) GestureDetector(onTap: () => page.animateToPage(i, duration: const Duration(milliseconds: 350), curve: Curves.easeOut), child: AnimatedContainer(
                duration: const Duration(milliseconds: 250), margin: const EdgeInsets.only(right: 6), width: i == at ? 26 : 14, height: 14,
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(8), color: x['state'] == 'DONE' ? Ds.success : x['state'] == 'WAITING' ? Ds.warning : i == at ? ds.primary : ds.surface, border: Border.all(color: ds.border)),
              )),
            ])),
            Expanded(child: p['allDone'] == true && cheer == null ? _AllDone(d: d) : PageView.builder(
              controller: page, itemCount: tasks.length, onPageChanged: (i) => setState(() => at = i),
              itemBuilder: (_, i) => _TaskCard(task: tasks[i] as Map, busy: busy, onDone: () => _done(tasks[i] as Map), onSpeak: () => voice.say(tasks[i]['title'])),
            )),
            Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 12), child: Row(children: [
              Expanded(child: _BigChip('🎁', t('Rewards', 'পুরস্কার'), () => _rewards(d))),
              gap8, Expanded(child: _BigChip('📖', t('I read', 'আমি পড়েছি'), () => readingSheet(context, ref, '/kid/reading', () { ref.invalidate(getProvider('/kid')); voice.say(d['voice']?['KID_DONE']); }))),
              if ((d['homework'] as List).isNotEmpty || (d['exams'] as List).isNotEmpty) ...[gap8, Expanded(child: _BigChip('📚', t('Homework', 'হোমওয়ার্ক'), () => _study(d)))],
            ])),
          ]),
          if (cheer != null) Positioned.fill(child: IgnorePointer(child: _Cheer(all: cheer == 'ALL', stars: cheerStars))),
        ])),
      ),
    );
  }

  Future<void> _rewards(Map d) async {
    final stars = num0(d['stars']);
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Tx(t('My stars: $stars', 'আমার তারা: ${n(stars)}'), (ty) => ty.titleL, align: TextAlign.center), gap12,
          if ((d['rewards'] as List).isEmpty) Tx(t('Ask Abbu or Ammu to add rewards.', 'আব্বু-আম্মুকে পুরস্কার যোগ করতে বলো।'), (ty) => ty.bodyL, align: TextAlign.center),
          for (final r in d['rewards'] as List) Padding(padding: const EdgeInsets.only(bottom: 8), child: Box(child: Row(children: [
            Text('${r['emoji']}', style: const TextStyle(fontSize: 36)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(r['title']), (ty) => ty.titleS), Tx('⭐ ${n(r['stars'])}', (ty) => ty.bodyM)])),
            if (r['asked'] == true) Tag(t('Asked', 'চাওয়া হয়েছে'), i: 2)
            else if (stars >= num0(r['stars'])) Btn(t('I want this!', 'এটা চাই!'), wide: false, onTap: () async {
              Navigator.pop(c);
              if (await attempt(context, () => ref.api.post('/kid/rewards/${r['id']}/claim'))) { voice.say(d['voice']?['KID_CLAIM']); ref.invalidate(getProvider('/kid')); }
            })
            else Tx(t('${num0(r['stars']) - stars} more', 'আর ${n(num0(r['stars']) - stars)}'), (ty) => ty.label, color: c.ds.text2),
          ]))),
        ]));
  }

  Future<void> _study(Map d) async {
    await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Tx(t('Homework', 'হোমওয়ার্ক'), (ty) => ty.titleL), gap8,
          for (final h in d['homework'] as List) RowTile('${h['title']}', lead: const Text('📝', style: TextStyle(fontSize: 24)), sub: '${h['subject']} · ${num0(h['daysLeft']) <= 0 ? t('today', 'আজ') : num0(h['daysLeft']) == 1 ? t('tomorrow', 'আগামীকাল') : t('in ${h['daysLeft']} days', '${n(h['daysLeft'])} দিন পর')}'),
          for (final e in d['exams'] as List) RowTile(t('${e['subject']} exam', '${e['subject']} পরীক্ষা'), lead: const Text('🗓️', style: TextStyle(fontSize: 24)), trailText: t('${e['daysLeft']} days', '${n(e['daysLeft'])} দিন')),
        ]));
  }
}

class _TaskCard extends StatelessWidget {
  const _TaskCard({required this.task, required this.busy, required this.onDone, required this.onSpeak});
  final Map task;
  final bool busy;
  final VoidCallback onDone, onSpeak;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final st = '${task['state']}';
    final done = st == 'DONE';
    final label = switch (task['doneMode']) { 'PHOTO' => t('Show with a photo', 'ছবি তুলে দেখাও'), 'ROUTINE' => t('Let\'s start!', 'চলো শুরু করি!'), _ => t('I did it!', 'হয়ে গেছে!') };
    return Padding(padding: const EdgeInsets.fromLTRB(6, 16, 6, 16), child: Container(
      decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(36), boxShadow: ds.cardShadow, border: done ? Border.all(color: Ds.success, width: 3) : null),
      padding: const EdgeInsets.all(20),
      child: Column(children: [
        Row(children: [
          if (task['time'] != null) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(14)), child: Tx(kidClock(task['time']), (ty) => ty.label, color: ds.brand)),
          const Spacer(),
          IconButton(tooltip: t('Hear it', 'শোনো'), onPressed: onSpeak, icon: Icon(LucideIcons.volume2, color: ds.brand)),
        ]),
        Expanded(child: Center(child: FittedBox(child: Text('${task['emoji']}', style: const TextStyle(fontSize: 140))))),
        Tx(lx(task['title']), (ty) => ty.titleL.copyWith(fontSize: 26), align: TextAlign.center), gap8,
        Tx(t('+${task['stars']} stars', '+${n(task['stars'])} তারা'), (ty) => ty.titleS, color: const Color(0xFFD99A00)), gap16,
        if (done) Container(height: 64, alignment: Alignment.center, decoration: BoxDecoration(color: ds.successSoft, borderRadius: BorderRadius.circular(32)), child: Tx(t('Done! ✓', 'শেষ! ✓'), (ty) => ty.titleM, color: ds.textSuccess))
        else if (st == 'WAITING') Container(height: 64, alignment: Alignment.center, decoration: BoxDecoration(color: ds.warningSoft, borderRadius: BorderRadius.circular(32)), child: Tx(t('Abbu or Ammu will check', 'আব্বু-আম্মু দেখে নেবেন'), (ty) => ty.titleS))
        else ...[
          if (st == 'MISSED') Padding(padding: const EdgeInsets.only(bottom: 8), child: Tx(t('Try again tomorrow, or do it now!', 'কাল আবার চেষ্টা, নয়তো এখনই করো!'), (ty) => ty.bodyM, color: ds.text2)),
          SizedBox(height: 64, width: double.infinity, child: FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: ds.primary, shape: const StadiumBorder()),
            onPressed: busy ? null : onDone,
            icon: Icon(task['doneMode'] == 'PHOTO' ? LucideIcons.camera : task['doneMode'] == 'ROUTINE' ? LucideIcons.play : LucideIcons.check, size: 28, color: Colors.white),
            label: Tx(label, (ty) => ty.titleM, color: Colors.white),
          )),
        ],
      ]),
    ));
  }
}

class _Jar extends StatelessWidget {
  const _Jar({required this.stars, required this.target, required this.reward, required this.onTap});
  final int stars, target;
  final Map? reward;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final f = target <= 0 ? 0.0 : (stars / target).clamp(0.0, 1.0);
    return GestureDetector(onTap: onTap, child: Column(children: [
      SizedBox(width: 52, height: 60, child: Stack(alignment: Alignment.bottomCenter, children: [
        Container(width: 52, height: 60, decoration: BoxDecoration(color: ds.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(12), bottom: Radius.circular(18)), border: Border.all(color: ds.borderStrong, width: 2))),
        TweenAnimationBuilder<double>(tween: Tween(begin: 0, end: f), duration: const Duration(milliseconds: 800), curve: Curves.easeOutBack, builder: (_, v, _) => Container(
          width: 46, height: 54 * v, margin: const EdgeInsets.only(bottom: 3), decoration: BoxDecoration(color: const Color(0xFFFFD45C), borderRadius: const BorderRadius.vertical(bottom: Radius.circular(15), top: Radius.circular(4))),
        )),
        const Positioned(top: 14, child: Text('⭐', style: TextStyle(fontSize: 20))),
      ])),
      Tx(n(stars), (ty) => ty.label),
    ]));
  }
}

class _BigChip extends StatelessWidget {
  const _BigChip(this.emoji, this.label, this.onTap);
  final String emoji, label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(color: context.ds.surface, borderRadius: BorderRadius.circular(22), child: InkWell(borderRadius: BorderRadius.circular(22), onTap: onTap, child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Column(children: [
        Text(emoji, style: const TextStyle(fontSize: 28)), Tx(label, (ty) => ty.label, max: 1),
      ]))));
}

class _Cheer extends StatelessWidget {
  const _Cheer({required this.all, required this.stars});
  final bool all;
  final int stars;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: .2, end: 1), duration: const Duration(milliseconds: 600), curve: Curves.elasticOut,
        builder: (_, v, _) => Container(color: Colors.black.withValues(alpha: .25), alignment: Alignment.center, child: Transform.scale(scale: v, child: Container(
          padding: const EdgeInsets.all(28), decoration: BoxDecoration(color: context.ds.surface, borderRadius: BorderRadius.circular(40)),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(all ? '🏆' : '🎉', style: const TextStyle(fontSize: 96)),
            Tx(all ? t('All done today!', 'আজ সব শেষ!') : t('Shabash!', 'শাবাশ!'), (ty) => ty.titleL.copyWith(fontSize: 30)),
            if (stars > 0) Tx(t('+$stars stars', '+${n(stars)} তারা'), (ty) => ty.titleM, color: const Color(0xFFD99A00)),
          ]),
        ))),
      );
}

class _AllDone extends StatelessWidget {
  const _AllDone({required this.d});
  final Map d;
  @override
  Widget build(BuildContext context) => Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Text('🏆', style: TextStyle(fontSize: 120)), gap12,
        Tx(t('All done today!', 'আজ সব শেষ!'), (ty) => ty.titleL.copyWith(fontSize: 32), align: TextAlign.center), gap8,
        Tx(t('You collected ${d['stars']} stars. Rest well!', 'তুমি ${n(d['stars'])}টি তারা জমিয়েছ। ভালো করে বিশ্রাম নাও!'), (ty) => ty.bodyL, color: context.ds.text2, align: TextAlign.center),
      ])));
}

/// Parent PIN pad. Wrong tries lock for a few minutes (checked on the server).
class _PinPad extends StatefulWidget {
  const _PinPad();
  @override
  State<_PinPad> createState() => _PinPadState();
}

class _PinPadState extends State<_PinPad> {
  var pin = '';
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget key(String k) => Expanded(child: Padding(padding: const EdgeInsets.all(6), child: Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(18), child: InkWell(borderRadius: BorderRadius.circular(18), onTap: () {
          setState(() { if (k == '⌫') { if (pin.isNotEmpty) pin = pin.substring(0, pin.length - 1); } else if (pin.length < 6) { pin += k; } });
        }, child: SizedBox(height: 58, child: Center(child: Tx(k == '⌫' ? k : n(k), (ty) => ty.titleL)))))));
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap16, Tx(t('Parent PIN', 'অভিভাবক পিন'), (ty) => ty.titleM, align: TextAlign.center), gap4,
      Tx(t('Only a parent can leave Kid Mode.', 'শুধু অভিভাবক কিড মোড থেকে বের হতে পারেন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center), gap12,
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [for (var i = 0; i < 6; i++) Container(margin: const EdgeInsets.all(5), width: 14, height: 14, decoration: BoxDecoration(shape: BoxShape.circle, color: i < pin.length ? ds.primary : ds.border))]),
      gap8,
      for (final row in [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', '⌫']]) Row(children: [for (final k in row) k.isEmpty ? const Expanded(child: SizedBox()) : key(k)]),
      gap8, Btn(t('Unlock', 'আনলক'), icon: LucideIcons.lockOpen, onTap: pin.length >= 4 ? () => Navigator.pop(context, pin) : null),
    ]);
  }
}
