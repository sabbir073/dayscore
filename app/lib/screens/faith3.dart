import 'package:flutter/services.dart';
import '../ui/kit.dart';
import '../ui/more.dart';

// Faith completions (Phase 3 M35): the Hajj and Umrah guide (rites in order with counters, duas, verses and a checklist,
// optional group mode with a circle) and a private qada prayer tracker with gentle words only.

class PilgrimageScreen extends ConsumerStatefulWidget {
  const PilgrimageScreen({super.key, this.kind = 'UMRAH'});
  final String kind;
  @override
  ConsumerState<PilgrimageScreen> createState() => _PilgrimageState();
}

class _PilgrimageState extends ConsumerState<PilgrimageScreen> {
  late String kind = widget.kind;
  String get path => '/hajj-umrah?kind=$kind';

  Future<Map> _trip(Map g) async {
    if (g['trip'] != null) return g['trip'] as Map;
    final r = await ref.api.post('/hajj-umrah/trip', {'kind': kind}) as Map;
    ref.reload([path]);
    return r;
  }

  @override
  Widget build(BuildContext context) => Load(path, (o) {
        final ds = context.ds;
        final g = o as Map;
        final rites = (g['rites'] as List).cast<Map>();
        final trip = g['trip'] as Map?;
        final done = ((trip?['done'] as List?) ?? const []).cast<String>().toSet();
        final days = <int, List<Map>>{};
        for (final r in rites) { (days[(r['day'] as num).toInt()] ??= []).add(r); }
        return Screen(back: true, title: t('Hajj and Umrah', 'হজ ও উমরাহ'), onRefresh: () async => ref.reload([path]), children: [
          Chips([t('Umrah', 'উমরাহ'), t('Hajj', 'হজ')], isOn: (i) => (i == 0 ? 'UMRAH' : 'HAJJ') == kind, onTap: (i) => setState(() => kind = i == 0 ? 'UMRAH' : 'HAJJ')),
          if (g['reviewed'] != true) const ReviewNote(faith: true),
          if (rites.isNotEmpty) Box(color: ds.primarySoft, shadow: false, child: Row(children: [
            const Icon(LucideIcons.listChecks), gap12,
            Expanded(child: Tx(t('${done.length} of ${rites.length} steps done', '${n(rites.length)}টির মধ্যে ${n(done.length)}টি ধাপ সম্পন্ন'), (ty) => ty.label)),
            Tx('${n(((done.length / rites.length) * 100).round())}%', (ty) => ty.titleS, color: ds.brand),
          ])),
          for (final e in days.entries) ...[
            if (kind == 'HAJJ') Sec(t('${e.key} Dhul Hijjah', '${n(e.key)} জিলহজ')),
            // The order of the rites, drawn as a simple line of steps.
            for (final (i, r) in e.value.indexed) _RiteRow(r, first: i == 0, last: i == e.value.length - 1, done: done.contains(r['id']), onTap: () async {
              final tr = await _trip(g);
              if (context.mounted) await context.push('/hajj-umrah/rite', extra: {'rite': r, 'trip': tr, 'kind': kind});
              ref.reload([path]);
            }),
          ],
          Sec(t('Before you go', 'যাওয়ার আগে')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
            for (final c in (g['checklist'] as List).cast<Map>()) InkWell(onTap: () async {
              final tr = await _trip(g);
              await ref.api.post('/hajj-umrah/trip/${tr['id']}/check/${c['id']}', {});
              ref.reload([path]);
            }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
              CheckDot(((trip?['checklist'] as List?) ?? const []).contains(c['id']), square: true), gap12, Expanded(child: Tx(lx(c['text']), (ty) => ty.bodyM)),
            ]))),
          ])),
          Sec(t('Go together', 'একসাথে যান')),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Link a circle (your group or family). When you finish a step, they see a short "done" line.', 'একটি সার্কেল যুক্ত করুন (আপনার দল বা পরিবার)। কোনো ধাপ শেষ করলে তারা ছোট্ট "সম্পন্ন" বার্তা দেখবে।'), (ty) => ty.bodyM), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final c in (g['circles'] as List).cast<Map>()) Pill('${c['emoji'] ?? ''} ${c['name']}', selected: trip?['circleId'] == c['id'], onTap: () async {
                await ref.api.post('/hajj-umrah/trip', {'kind': kind, 'circleId': trip?['circleId'] == c['id'] ? null : c['id']});
                ref.reload([path]);
              }),
              if ((g['circles'] as List).isEmpty) Btn(t('Make a circle', 'সার্কেল বানান'), kind: BtnKind.soft, wide: false, onTap: () => context.push('/circles')),
            ]),
          ])),
          Tx('${t('Sources', 'সূত্র')}: ${g['sources'] ?? ''}', (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

class _RiteRow extends StatelessWidget {
  const _RiteRow(this.r, {required this.first, required this.last, required this.done, required this.onTap});
  final Map r;
  final bool first, last, done;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(12), child: IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SizedBox(width: 32, child: Column(children: [
        Expanded(child: Container(width: 2, color: first ? Colors.transparent : ds.border)),
        Container(width: 28, height: 28, alignment: Alignment.center, decoration: BoxDecoration(color: done ? Ds.success : ds.primarySoft, shape: BoxShape.circle),
            child: done ? const Icon(LucideIcons.check, size: 16, color: Colors.white) : Tx(n(((r['sortOrder'] as num?) ?? 0).toInt() % 100 + 1), (ty) => ty.caption, color: ds.brand)),
        Expanded(child: Container(width: 2, color: last ? Colors.transparent : ds.border)),
      ])),
      gap12,
      Expanded(child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
        Tx(lx(r['title']), (ty) => ty.titleS, color: done ? ds.text2 : null),
        if (r['place'] != null) Tx(lx(r['place']), (ty) => ty.caption, color: ds.text2, max: 1),
      ]))),
      Icon(LucideIcons.chevronRight, color: ds.icon),
    ])));
  }
}

/// One rite: how to do it, the duas and verses, a round counter where it has rounds, and "done".
class RiteScreen extends ConsumerStatefulWidget {
  const RiteScreen({super.key, required this.data});
  final Map data;
  @override
  ConsumerState<RiteScreen> createState() => _RiteState();
}

class _RiteState extends ConsumerState<RiteScreen> {
  Map get r => widget.data['rite'] as Map;
  Map get trip => widget.data['trip'] as Map;
  late int count = (((trip['counts'] as Map?) ?? const {})[r['id']] as num?)?.toInt() ?? 0;
  late bool done = ((trip['done'] as List?) ?? const []).contains(r['id']);

  Future<void> _count(int v) async {
    final max = (r['count'] as num).toInt();
    setState(() => count = v.clamp(0, max));
    HapticFeedback.selectionClick();
    await ref.api.post('/hajj-umrah/trip/${trip['id']}/count/${r['id']}', {'count': count});
    if (count == max && !done && mounted) toast(context, t('All rounds done', 'সব চক্কর শেষ'));
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final max = (r['count'] as num?)?.toInt();
    return Screen(back: true, title: lx(r['title']), children: [
      if (r['status'] != 'PUBLISHED') const ReviewNote(faith: true),
      if (r['place'] != null) Row(children: [Icon(LucideIcons.mapPin, size: 18, color: ds.brand), gap8, Expanded(child: Tx(lx(r['place']), (ty) => ty.label))]),
      Box(child: Tx(lx(r['how']), (ty) => ty.bodyL)),
      if (r['note'] != null) NoteCard(t('Keep in mind', 'মনে রাখুন'), lx(r['note']), icon: LucideIcons.info),
      if (max != null) Box(color: ds.primarySoft, shadow: false, child: Column(children: [
        Tx(max == 21 ? t('Pebbles today', 'আজকের কংকর') : t('Rounds', 'চক্কর'), (ty) => ty.label), gap8,
        Tx('${n(count)} / ${n(max)}', (ty) => ty.display, color: ds.brand), gap12,
        Row(children: [
          CircleBtn(LucideIcons.minus, onTap: count > 0 ? () => _count(count - 1) : null), gap12,
          Expanded(child: Btn(t('One more', 'আরও একটি'), icon: LucideIcons.plus, onTap: count < max ? () => _count(count + 1) : null)), gap12,
          CircleBtn(LucideIcons.rotateCcw, onTap: () => _count(0)),
        ]),
      ])),
      for (final v in (r['verses'] as List? ?? const []).cast<Map>()) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(v['arabic'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 24, height: 1.8, color: ds.text)), gap8,
        Tx(Lang.bn ? v['bn'] ?? '' : v['en'] ?? '', (ty) => ty.bodyM), gap4,
        Tx(t('Quran ${v['surah']}:${v['ayah']}', 'কুরআন ${n(v['surah'])}:${n(v['ayah'])}'), (ty) => ty.caption, color: ds.brand),
      ])),
      for (final d in (r['duas'] as List? ?? const []).cast<Map>()) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(lx(d['title']), (ty) => ty.titleS), gap8,
        Text(d['original'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 24, height: 1.8, color: ds.text)),
        if ((d['translit'] ?? '') != '') ...[gap8, Tx(d['translit'], (ty) => ty.caption, color: ds.text2)],
        gap8, Tx(Lang.bn ? d['bn'] ?? '' : d['en'] ?? '', (ty) => ty.bodyM), gap4,
        Tx(d['reference'] ?? '', (ty) => ty.caption, color: ds.brand),
      ])),
      Tx('${t('Source', 'সূত্র')}: ${r['source'] ?? ''}', (ty) => ty.caption, color: ds.text2),
    ], bottom: [
      Btn(done ? t('Done ✓ (tap to undo)', 'সম্পন্ন ✓ (ফেরাতে চাপুন)') : t('Mark as done', 'সম্পন্ন হয়েছে'), kind: done ? BtnKind.secondary : BtnKind.primary, onTap: () async {
        await ref.api.post('/hajj-umrah/trip/${trip['id']}/rite/${r['id']}', {'done': !done});
        setState(() => done = !done);
        if (done && context.mounted) context.pop();
      }),
    ]);
  }
}

// ---- Qada prayers --------------------------------------------------------------------------------------------------------

class QadaScreen extends ConsumerWidget {
  const QadaScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/qada', (o) {
        final ds = context.ds;
        final q = o as Map;
        final list = (q['prayers'] as List).cast<Map>();
        Future<void> made(String p, {bool undo = false}) async {
          if (await attempt(context, () => ref.api.post('/qada/made', {'prayer': p, 'undo': undo}))) ref.reload(['/qada']);
        }
        Future<void> edit(Map p) async {
          final v = await askFields(context, lx(p['name']), [(t('How many to make up in total', 'মোট কতটি কাজা'), TextInputType.number), (t('Already made up', 'ইতিমধ্যে আদায়'), TextInputType.number), (t('How many a day', 'দিনে কয়টি'), TextInputType.number)],
              initial: ['${p['owed']}', '${p['made']}', '${p['perDay']}'], action: t('Save', 'সেভ'));
          if (v == null || !context.mounted) return;
          if (await attempt(context, () => ref.api.put('/qada', {'prayer': p['prayer'], 'owed': int.tryParse(v[0]) ?? 0, 'made': int.tryParse(v[1]) ?? 0, 'perDay': int.tryParse(v[2]) ?? 1}))) ref.reload(['/qada']);
        }
        final total = num0(q['total']);
        return Screen(back: true, title: t('Qada prayers', 'কাজা নামাজ'), sub: t('Private. Only you see this. Write an estimate; you can change it any time.', 'গোপন। শুধু আপনি দেখবেন। আনুমানিক সংখ্যা লিখুন; যেকোনো সময় বদলাতে পারবেন।'), children: [
          if (total > 0) Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('${q['made']} of ${q['total']} made up', '${n(q['total'])}টির মধ্যে ${n(q['made'])}টি আদায় হয়েছে'), (ty) => ty.titleS), gap8,
            Bar(total == 0 ? 0 : (num0(q['made']) / total).clamp(0, 1).toDouble(), h: 10), gap8,
            if (q['suggestion'] != null) Tx(lx(q['suggestion']), (ty) => ty.bodyM),
          ])),
          if (total == 0) Empty(t('Nothing to make up yet', 'এখনো কোনো কাজা লেখা নেই'), t('Tap a prayer to write how many you want to make up. A little each day is enough.', 'কোনো নামাজে চাপ দিয়ে কতটি কাজা আদায় করতে চান লিখুন। প্রতিদিন একটু করে যথেষ্ট।'), icon: LucideIcons.moon),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, p) in list.indexed) RowTile(lx(p['name']), icon: LucideIcons.moon, toneIndex: i, onTap: () => edit(p),
              sub: p['owed'] == 0 ? t('Tap to set', 'সেট করতে চাপুন') : t('${p['left']} left · today ${p['today']}', '${n(p['left'])}টি বাকি · আজ ${n(p['today'])}টি'),
              trail: p['left'] == 0 ? null : Row(mainAxisSize: MainAxisSize.min, children: [
                if ((p['today'] as num) > 0) CircleBtn(LucideIcons.undo2, size: 34, onTap: () => made(p['prayer'], undo: true)), gap8,
                CircleBtn(LucideIcons.plus, size: 34, filled: true, onTap: () => made(p['prayer'])),
              ])),
          ])),
          NoteCard(t('A gentle reminder', 'একটি কোমল কথা'), t('Allah loves the deeds done regularly, even if small. Make up what you can, next to the prayer of the time, without pressure.', 'আল্লাহ নিয়মিত আমল ভালোবাসেন, তা অল্প হলেও। চাপ ছাড়া, ওয়াক্তের নামাজের পাশে যতটুকু পারেন আদায় করুন।'), icon: LucideIcons.heart),
        ]);
      });
}

/// Small card for the faith screen when qada is set up.
class QadaCard extends ConsumerWidget {
  const QadaCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('faith.qadaPrayer')) return const SizedBox.shrink();
    final v = ref.watch(getProvider('/qada')).value;
    if (v is! Map || v['suggestion'] == null) return const SizedBox.shrink();
    return Box(onTap: () => context.push('/qada'), child: Row(children: [
      const IconBadge(LucideIcons.moon), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Qada prayers', 'কাজা নামাজ'), (ty) => ty.label), Tx(lx(v['suggestion']), (ty) => ty.caption, color: context.ds.text2)])),
      Icon(LucideIcons.chevronRight, color: context.ds.icon),
    ]));
  }
}
