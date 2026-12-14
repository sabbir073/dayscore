import '../ui/popup_host.dart';
import '../ui/kit.dart';

/// Master Prompt K.3: "build my own plan". Every eligible feature's items, grouped by the nine life areas, with the
/// AI picks for this person on top (K.5). Adding an item puts it on the plan at the time that follows the person's day.
class PlanBuilderScreen extends ConsumerStatefulWidget {
  const PlanBuilderScreen({super.key});
  @override
  ConsumerState<PlanBuilderScreen> createState() => _PlanBuilderState();
}

String areaLabel(String a) => switch (a) {
      'FAITH' => t('Faith', 'ধর্ম'), 'HEALTH' => t('Health', 'স্বাস্থ্য'), 'FITNESS' => t('Fitness', 'ব্যায়াম'), 'FOOD' => t('Food', 'খাবার'),
      'MONEY' => t('Money', 'টাকা'), 'MIND' => t('Mind', 'মন'), 'PEOPLE' => t('People', 'মানুষ'), 'WORK' => t('Work and study', 'কাজ ও পড়া'),
      'HOME' => t('Home and goals', 'ঘর ও লক্ষ্য'), _ => a,
    };

IconData areaIcon(String a) => switch (a) {
      'FAITH' => LucideIcons.moon, 'HEALTH' => LucideIcons.heartPulse, 'FITNESS' => LucideIcons.dumbbell, 'FOOD' => LucideIcons.utensils,
      'MONEY' => LucideIcons.wallet, 'MIND' => LucideIcons.heart, 'PEOPLE' => LucideIcons.users, 'WORK' => LucideIcons.briefcase,
      _ => LucideIcons.house,
    };

IconData _icon(String? name) => switch (name) {
      'book-open' => LucideIcons.bookOpen, 'brain' => LucideIcons.brain, 'soup' => LucideIcons.soup, 'wind' => LucideIcons.wind,
      'droplets' => LucideIcons.droplets, 'timer' => LucideIcons.timer, 'thermometer' => LucideIcons.thermometer, 'backpack' => LucideIcons.backpack,
      'list-checks' => LucideIcons.listChecks, 'square-check' => LucideIcons.squareCheck, 'cup-soda' => LucideIcons.cupSoda,
      'calendar-heart' => LucideIcons.calendarHeart, 'eye' => LucideIcons.eye, 'users-round' => LucideIcons.usersRound, 'smartphone' => LucideIcons.smartphone,
      _ => ic(name),
    };

class _PlanBuilderState extends ConsumerState<PlanBuilderScreen> {
  final q = TextEditingController();
  String query = '';
  String? area;
  final busy = <String>{};

  String get path => query.isEmpty ? '/plan/catalog' : '/plan/catalog?q=${Uri.encodeQueryComponent(query)}';

  Future<void> add(Map item) async {
    setState(() => busy.add(item['id']));
    final ok = await attempt(context, () => ref.api.post('/plan/add', {'id': item['id']}));
    if (ok) popupEvent('plan_saved');
    if (!mounted) return;
    setState(() => busy.remove(item['id']));
    if (ok) {
      ref.reload([path, '/plan/catalog', '/home', '/today', '/tasks', '/tasks?all=1']);
      toast(context, t('Added to your plan at ${clock(item['time'])}', 'আপনার প্ল্যানে যোগ হয়েছে, ${clock(item['time'])}'), kind: ToastKind.success);
    }
  }

  @override
  void dispose() {
    q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Load(path, (d) {
      final areas = ((d['areas'] as List?) ?? const []).cast<Map>();
      final picks = ((d['suggestions'] as List?) ?? const []).cast<Map>().where((x) => x['added'] != true).toList();
      final shown = area == null ? areas : areas.where((a) => a['area'] == area).toList();
      return Screen(back: true, title: t('Build my own plan', 'নিজের প্ল্যান তৈরি'), children: [
        Field('', q, hint: t('Search: water, Quran, walk, bill…', 'খুঁজুন: পানি, কুরআন, হাঁটা, বিল…'), action: TextInputAction.search,
            suffix: Icon(LucideIcons.search, size: 20, color: ds.text2), onSubmit: (v) => setState(() => query = v.trim()),
            onChanged: (v) { if (v.isEmpty && query.isNotEmpty) setState(() => query = ''); }),
        if (picks.isNotEmpty && query.isEmpty && area == null) ...[
          Row(children: [Icon(LucideIcons.sparkles, size: 18, color: ds.brand), gap8, Expanded(child: Tx(t('AI picks for you', 'আপনার জন্য AI-এর পরামর্শ'), (ty) => ty.titleM))]),
          for (final p in picks) _ItemTile(p, busy: busy.contains(p['id']), why: lx(p['why']), onAdd: () => add(p)),
        ],
        SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
          Pill(t('All', 'সব'), selected: area == null, onTap: () => setState(() => area = null)),
          for (final a in areas) ...[gap8, Pill('${areaLabel(a['area'])} ${n(a['count'])}', icon: areaIcon(a['area']), selected: area == a['area'], onTap: () => setState(() => area = a['area']))],
        ])),
        for (final a in shown) ...[
          Row(children: [
            IconBadge(areaIcon(a['area']), size: 32), gap8,
            Expanded(child: Tx(areaLabel(a['area']), (ty) => ty.titleM)),
            Tx(t('${a['count']} items', '${n(a['count'])}টি'), (ty) => ty.caption, color: ds.text2),
          ]),
          if ((a['items'] as List).isEmpty)
            NoteCard(query.isEmpty ? t('Nothing here yet', 'এখানে এখনো কিছু নেই') : t('No match here', 'এখানে মিল নেই'),
                query.isEmpty && a['empty'] != null ? lx(a['empty']['text']) : t('Try another word.', 'অন্য শব্দে খুঁজে দেখুন।'),
                onTap: query.isEmpty && a['empty'] != null ? () => context.push(a['empty']['link']) : null)
          else
            for (final i in (a['items'] as List).cast<Map>()) _ItemTile(i, busy: busy.contains(i['id']), onAdd: () => add(i)),
        ],
      ]);
    });
  }
}

class _ItemTile extends StatelessWidget {
  const _ItemTile(this.item, {required this.onAdd, this.busy = false, this.why});
  final Map item;
  final VoidCallback onAdd;
  final bool busy;
  final String? why;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final added = item['added'] == true;
    final sub = [if (item['time'] != null) clock(item['time']), if (item['sub'] != null) lx(item['sub'])].join(' · ');
    return Box(pad: const EdgeInsets.fromLTRB(12, 10, 10, 10), radius: 16, child: Row(children: [
      IconBadge(_icon(item['icon']), size: 40), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(lx(item['title']), (ty) => ty.titleS),
        if (sub.isNotEmpty) Tx(sub, (ty) => ty.caption, color: ds.text2),
        if (why != null && why!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Tx(why!, (ty) => ty.caption, color: ds.brand)),
      ])),
      gap8,
      added
          ? Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.check, size: 16, color: ds.textSuccess), gap4, Tx(t('Added', 'যোগ হয়েছে'), (ty) => ty.caption, color: ds.textSuccess)])
          : busy
              ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: ds.primary))
              : CircleBtn(LucideIcons.plus, size: 36, bg: ds.primarySoft, onTap: onAdd, label: t('Add ${lx(item['title'])}', '${lx(item['title'])} যোগ করুন')),
    ]));
  }
}
