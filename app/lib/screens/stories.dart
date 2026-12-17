// M52 (Master Part H.3): stories of good people and the wisdom card for today. Reviewed text from the server only.
import '../core/native.dart';
import '../ui/kit.dart';
import '../ui/more.dart' show shareCard;

const _virtue = <String, (String, String, IconData)>{
  'HONESTY': ('Honesty', 'সততা', LucideIcons.scale), 'PATIENCE': ('Patience', 'ধৈর্য', LucideIcons.hourglass), 'KINDNESS': ('Kindness', 'দয়া', LucideIcons.heartHandshake),
  'HARD_WORK': ('Hard work', 'পরিশ্রম', LucideIcons.hammer), 'PARENTS': ('Caring for parents', 'মা-বাবার সেবা', LucideIcons.users),
};
const _situation = <String, (String, String)>{
  'SICK': ('For a sick day', 'অসুস্থ দিনের জন্য'), 'PREGNANT': ('For these months', 'এই সময়ের জন্য'), 'RECOVERY': ('For a slow day', 'ধীর দিনের জন্য'),
  'EXAM': ('For exam week', 'পরীক্ষার সপ্তাহের জন্য'), 'MISSED': ('After a missed day', 'গতকাল না পারলে'), 'ANY': ('For today', 'আজকের জন্য'),
};
String _v(dynamic code) { final x = _virtue['$code']; return x == null ? '' : t(x.$1, x.$2); }

/// Today's saying, matched to the person's situation; one tap shares it as a card.
class WisdomCardTile extends ConsumerWidget {
  const WisdomCardTile({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('faith.wisdom')) return const SizedBox.shrink();
    final w = ref.watch(getProvider('/wisdom/today')).value;
    final card = w is Map ? w['card'] as Map? : null;
    if (card == null) return const SizedBox.shrink();
    final ds = context.ds, sit = _situation['${w['situation']}'] ?? _situation['ANY']!;
    final text = lx(card['text']), reference = '${card['reference']}';
    return Box(color: ds.accentSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [Icon(LucideIcons.quote, size: 18, color: ds.accentStrong), gap8, Expanded(child: Tx(t(sit.$1, sit.$2).toUpperCase(), (ty) => ty.caption, color: ds.accentStrong)),
        if (ref.on('growth.shareCards')) InkWell(borderRadius: BorderRadius.circular(99), onTap: () => shareCard(context, ref, 'VERSE', {'text': text, 'reference': reference}, '$text\n— $reference'), child: Padding(padding: const EdgeInsets.all(6), child: Icon(LucideIcons.share2, size: 18, color: ds.accentStrong)))]),
      gap8, Tx(text, (ty) => ty.bodyL.copyWith(fontStyle: FontStyle.italic), max: 6),
      gap8, Tx('— $reference', (ty) => ty.caption, color: ds.text2, max: 2),
    ]));
  }
}

/// Home card: today's story in one line.
class StoryHomeCard extends ConsumerWidget {
  const StoryHomeCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('faith.stories')) return const SizedBox.shrink();
    final v = ref.watch(getProvider('/stories')).value;
    final s = v is Map ? v['today'] as Map? : null;
    if (s == null) return const SizedBox.shrink();
    final ds = context.ds;
    return Box(onTap: () => context.push('/stories/${s['id']}'), child: Row(children: [
      IconBadge(_virtue['${s['virtue']}']?.$3 ?? LucideIcons.bookOpen, size: 44, bg: ds.primarySoft, fg: ds.brand), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('STORY OF A GOOD PERSON', 'ভালো মানুষের গল্প'), (ty) => ty.caption, color: ds.brand),
        Tx(lx(s['title']), (ty) => ty.titleS, max: 2),
        Tx(s['read'] == true ? t('Read · ${_v(s['virtue'])}', 'পড়া হয়েছে · ${_v(s['virtue'])}') : t('${s['minutes']} min · ${_v(s['virtue'])}', '${n(s['minutes'])} মিনিট · ${_v(s['virtue'])}'), (ty) => ty.caption, color: ds.text2),
      ])),
      const Icon(LucideIcons.chevronRight, size: 18),
    ]));
  }
}

class StoriesScreen extends ConsumerStatefulWidget {
  const StoriesScreen({super.key});
  @override
  ConsumerState<StoriesScreen> createState() => _StoriesState();
}

class _StoriesState extends ConsumerState<StoriesScreen> {
  String virtue = '';
  @override
  Widget build(BuildContext context) => Load('/stories', (d) {
        final ds = context.ds, today = d['today'] as Map?, virtues = (d['virtues'] as List?) ?? const [];
        final rows = ((d['rows'] as List?) ?? const []).where((r) => virtue.isEmpty || r['virtue'] == virtue).toList();
        return Screen(back: true, title: t('Stories of good people', 'ভালো মানুষের গল্প'), onRefresh: () async => ref.invalidate(getProvider('/stories')), children: [
          if (today == null) Empty(t('No stories yet', 'এখনো গল্প নেই'), t('New stories appear here after they are reviewed.', 'যাচাইয়ের পর নতুন গল্প এখানে আসবে।'), icon: LucideIcons.bookOpen),
          if (today != null) Box(color: ds.primarySoft, onTap: () => context.push('/stories/${today['id']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TODAY', 'আজকের গল্প'), (ty) => ty.caption, color: ds.brand), gap4,
            Tx(lx(today['title']), (ty) => ty.titleL, max: 3), gap4,
            Tx(lx(today['lesson']), (ty) => ty.bodyM, color: ds.text2, max: 3), gap12,
            Row(children: [Icon(LucideIcons.clock, size: 14, color: ds.text2), gap4, Tx(t('${today['minutes']} min', '${n(today['minutes'])} মিনিট'), (ty) => ty.caption, color: ds.text2), gap12, Tx(_v(today['virtue']), (ty) => ty.caption, color: ds.brand)]),
          ])),
          const WisdomCardTile(),
          if (virtues.length > 1) SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            Pill(t('All', 'সব'), selected: virtue.isEmpty, onTap: () => setState(() => virtue = '')),
            for (final v in virtues) Padding(padding: const EdgeInsets.only(left: 8), child: Pill(_v(v), selected: virtue == v, onTap: () => setState(() => virtue = '$v'))),
          ])),
          if (rows.isNotEmpty) Group([
            for (final (i, r) in rows.indexed) RowTile(lx(r['title']), sub: '${_v(r['virtue'])} · ${t('${r['minutes']} min', '${n(r['minutes'])} মিনিট')}', icon: _virtue['${r['virtue']}']?.$3 ?? LucideIcons.bookOpen, toneIndex: i,
                trail: r['read'] == true ? const Icon(LucideIcons.circleCheck, size: 18, color: Ds.success) : null, chev: r['read'] != true, onTap: () => context.push('/stories/${r['id']}')),
          ]),
        ]);
      });
}

class StoryScreen extends ConsumerStatefulWidget {
  const StoryScreen(this.id, {super.key});
  final String id;
  @override
  ConsumerState<StoryScreen> createState() => _StoryState();
}

class _StoryState extends ConsumerState<StoryScreen> {
  bool speaking = false, busy = false, marked = false;
  String get path => '/stories/${widget.id}';
  @override
  void dispose() { Voice.stop(); super.dispose(); }

  Future<void> _read({bool action = false}) async {
    if (busy) return;
    setState(() => busy = true);
    final ok = await attempt(context, () => ref.api.post('$path/read', {'action': action}));
    ref.reload([path, '/stories', if (action) '/home', if (action) '/tasks/today', if (action) '/loop/today']);
    if (mounted) { setState(() { busy = false; marked = true; }); if (ok && action) toast(context, t('Added to today', 'আজকের তালিকায় যোগ হয়েছে')); }
  }

  @override
  Widget build(BuildContext context) => Load(path, (s) {
        final ds = context.ds, body = lx(s['body']), action = s['action'];
        return Screen(back: true, title: _v(s['virtue']), actionIcon: speaking ? LucideIcons.square : LucideIcons.volume2, onAction: () async {
          if (speaking) { await Voice.stop(); setState(() => speaking = false); } else { setState(() => speaking = true); await Voice.speak('${lx(s['title'])}. $body ${lx(s['lesson'])}', force: true); }
        }, bottom: [
          if (action != null && s['actionToday'] != true) Btn(lx(action), icon: LucideIcons.plus, busy: busy, onTap: () => _read(action: true)),
          if (action != null && s['actionToday'] == true) Btn(t('In today\'s list', 'আজকের তালিকায় আছে'), kind: BtnKind.soft, icon: LucideIcons.check, onTap: () => context.go('/home')),
          if (s['read'] != true && !marked) Btn(t('I have read it', 'পড়া হয়েছে'), kind: BtnKind.secondary, onTap: () => _read()),
        ], children: [
          Tx(lx(s['title']), (ty) => ty.titleL, max: 4),
          Row(children: [Icon(LucideIcons.clock, size: 14, color: ds.text2), gap4, Tx(t('${s['minutes']} min read', '${n(s['minutes'])} মিনিটের পড়া'), (ty) => ty.caption, color: ds.text2)]),
          Tx(body, (ty) => ty.bodyL.copyWith(height: 1.7), max: 200),
          Box(color: ds.primarySoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('THE LESSON', 'শিক্ষা'), (ty) => ty.caption, color: ds.brand), gap4, Tx(lx(s['lesson']), (ty) => ty.titleS, max: 5),
          ])),
          Tx(t('Source: ${s['reference']}', 'সূত্র: ${s['reference']}'), (ty) => ty.caption, color: ds.text2, max: 3),
        ]);
      });
}
