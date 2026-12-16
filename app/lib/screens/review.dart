// Figma 46 weekly review and 47 goals.
import '../ui/kit.dart';
import 'companion.dart' show companionName;

const _teal = Color(0xFF2DB59D);
const _orange = Color(0xFFFF8A3D);

// ---- Figma 46: weekly review ---------------------------------------------------------------------------------------

class WeekReviewScreen extends ConsumerWidget {
  const WeekReviewScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/review/week', (w) {
        final ds = context.ds;
        final days = (w['days'] as List).cast<Map>();
        final change = num0(w['change']).round();
        final from = parseDay(w['from'] ?? days.first['date'])!, to = parseDay(w['to'] ?? days.last['date'])!;
        final range = from.month == to.month ? '${n(from.day)}–${n(to.day)} ${monthName(to.month)}' : '${n(from.day)} ${monthName(from.month)} – ${n(to.day)} ${monthName(to.month)}';
        final top = w['top'] as Map?, weak = w['weak'] as Map?;
        final q = w['question'] as Map?;

        Widget mini(IconData icon, Color bg, Color fg, String label, String value) => Expanded(child: Container(padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(width: 32, height: 32, decoration: BoxDecoration(color: bg, shape: BoxShape.circle), child: Icon(icon, size: 16, color: fg)),
              gap12,
              Tx(label, (ty) => ty.caption, color: ds.text2),
              Tx(value, (ty) => ty.titleS, max: 2),
            ])));

        Future<void> answer() async {
          final c = TextEditingController();
          final text = await sheet<String>(context, title: q == null ? t('Your answer', 'আপনার উত্তর') : lx(q), (s) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                Field(t('Your answer', 'আপনার উত্তর'), c, lines: 4, autofocus: true), gap12,
                Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(s, c.text.trim())),
              ])));
          if (text == null || text.isEmpty || !context.mounted) return;
          final ok = await attempt(context, () => ref.api.post('/r/notes', {'title': t('Week of $range', '$range সপ্তাহ'), 'body': '${q == null ? '' : '${lx(q)}\n'}$text'}));
          if (ok && context.mounted) { toast(context, t('Saved to your notes.', 'আপনার নোটে সেভ হয়েছে।')); context.pop(); }
        }

        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
            CircleBtn(LucideIcons.x, size: 40, onTap: () => context.canPop() ? context.pop() : context.go('/report')), gap8,
            Expanded(child: Tx(t('Weekly review', 'সাপ্তাহিক রিভিউ'), (ty) => ty.titleS, align: TextAlign.center)), gap8,
            const SizedBox(width: 40),
          ]))),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 16), children: [
            Tx(range, (ty) => ty.caption, color: ds.text2),
            gap12,
            Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Row(children: [
              SizedBox.square(dimension: 84, child: Stack(alignment: Alignment.center, children: [
                SizedBox.square(dimension: 84, child: CircularProgressIndicator(value: num0(w['now']) / 100, strokeWidth: 10, color: ds.primary, backgroundColor: ds.track, strokeCap: StrokeCap.round)),
                Tx(n(num0(w['now']).round()), (ty) => ty.titleL),
              ])),
              gap16,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('Average score', 'গড় স্কোর'), (ty) => ty.caption, color: ds.text2),
                Tx(change >= 0 ? t('+$change on last week', 'আগের সপ্তাহের চেয়ে +${n(change)}') : t('$change on last week', 'আগের সপ্তাহের চেয়ে −${n(change.abs())}'), (ty) => ty.titleS),
                if (w['bestWeek'] == true) ...[
                  gap8,
                  Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: const Color(0xFFFFE9D9), borderRadius: BorderRadius.circular(999)),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(LucideIcons.award, size: 14, color: Color(0xFFD9601A)), gap4, Tx(t('Best week', 'সেরা সপ্তাহ'), (ty) => ty.caption, color: const Color(0xFFD9601A))])),
                ],
              ])),
            ])),
            gap16,
            Container(padding: const EdgeInsets.fromLTRB(16, 20, 16, 12), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: SizedBox(height: 110, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              for (final d in days) Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                Container(width: 28, height: 76 * (num0(d['score']) / 100).clamp(.12, 1).toDouble(),
                    decoration: BoxDecoration(color: num0(d['score']) >= 80 ? ds.primary : Color.lerp(ds.primary, ds.surface, .55), borderRadius: BorderRadius.circular(8))),
                gap8,
                Tx(dayShort(parseDay(d['date'])!).characters.first, (ty) => ty.caption, color: ds.text2),
              ])),
            ]))),
            gap16,
            Row(children: [
              mini(LucideIcons.award, ds.successSoft, ds.textSuccess, t('Went best', 'সবচেয়ে ভালো'), top == null ? '–' : '${catName(top['category'])} ${n(top['done'])}/${n(top['due'])}'),
              gap12,
              mini(LucideIcons.flame, const Color(0xFFFFE9D9), _orange, t('Needs work', 'উন্নতি দরকার'), weak == null ? '–' : '${catName(weak['category'])} ${n(weak['done'])}/${n(weak['due'])}'),
            ]),
            gap16,
            if (q != null) Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Companion(mood: 'wave', size: 36, portrait: true), gap8, Tx(t('${companionName(ref)}’s question', '${companionName(ref)}র প্রশ্ন'), (ty) => ty.titleS)]),
              gap8,
              Tx(lx(q), (ty) => ty.bodyM),
            ])),
          ])),
          SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Write an answer', 'উত্তর লিখুন'), onTap: answer))),
        ])));
      });
}

// ---- Figma 47: goals -----------------------------------------------------------------------------------------------

class GoalsScreen extends ConsumerStatefulWidget {
  const GoalsScreen({super.key});
  @override
  ConsumerState<GoalsScreen> createState() => _GoalsState();
}

class _GoalsState extends ConsumerState<GoalsScreen> {
  int tab = 0;
  static const _icons = [('book', LucideIcons.bookOpen), ('activity', LucideIcons.activity), ('wallet', LucideIcons.coins), ('target', LucideIcons.target), ('moon', LucideIcons.moon), ('heart', LucideIcons.heart)];

  static String _iconLabel(String k) => switch (k) {
        'book' => t('Study', 'পড়াশোনা'), 'activity' => t('Fitness', 'ফিটনেস'), 'wallet' => t('Money', 'টাকা'),
        'target' => t('Other', 'অন্যান্য'), 'moon' => t('Faith', 'ধর্ম'), 'heart' => t('Health', 'স্বাস্থ্য'), _ => k };
  IconData _icon(String? k) => _icons.firstWhere((x) => x.$1 == k, orElse: () => ('', ic(k))).$2;

  Future<void> _edit(String scope, [Map? g]) async {
    final title = TextEditingController(text: g?['title'] ?? ''), target = TextEditingController(text: g == null ? '' : '${g['target']}'), unit = TextEditingController(text: g?['unit'] ?? '');
    var icon = (g?['icon'] as String?) ?? 'target';
    final ok = await sheet<bool>(context, title: g == null ? t('New goal', 'নতুন লক্ষ্য') : t('Edit goal', 'লক্ষ্য সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Field(t('Goal', 'লক্ষ্য'), title, hint: t('Pray 100 times in congregation', '১০০ বার নামাজ জামাতে')), gap12,
            Row(children: [
              Expanded(child: Field(t('Target', 'লক্ষ্য সংখ্যা'), target, kb: TextInputType.number, hint: '100')), gap12,
              Expanded(child: Field(t('Unit', 'একক'), unit, hint: t('times', 'বার'))),
            ]),
            gap12,
            // Owner 2026-12-16: each picture says what kind of goal it is.
            Wrap(spacing: 8, runSpacing: 10, children: [for (final x in _icons) GestureDetector(onTap: () => set(() => icon = x.$1), child: SizedBox(width: 64, child: Column(children: [
              Container(width: 44, height: 44,
                decoration: BoxDecoration(color: icon == x.$1 ? context.ds.primary : context.ds.muted, shape: BoxShape.circle), child: Icon(x.$2, size: 20, color: icon == x.$1 ? Colors.white : context.ds.icon)),
              gap4,
              Tx(_iconLabel(x.$1), (ty) => ty.caption, color: icon == x.$1 ? context.ds.primary : context.ds.text2, align: TextAlign.center, max: 1),
            ])))]),
            gap16,
            Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
          ]))));
    final tgt = num.tryParse(target.text.trim());
    if (ok != true || title.text.trim().isEmpty || tgt == null || !mounted) return;
    final body = {'scope': scope, 'title': title.text.trim(), 'target': tgt, 'unit': unit.text.trim(), 'icon': icon};
    await attempt(context, () => g == null ? ref.api.post('/r/goals', {...body, 'progress': 0}) : ref.api.patch('/r/goals/${g['id']}', body));
    ref.reload(['/r/goals']);
  }

  void _open(Map g, String scope) => sheet(context, title: g['title'], (c) {
        final prog = num0(g['progress']), target = num0(g['target']);
        Future<void> setP(num v) async { Navigator.pop(c); await attempt(context, () => ref.api.patch('/r/goals/${g['id']}', {'progress': v.clamp(0, target)})); ref.reload(['/r/goals']); }
        return Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
          Row(children: [
            Expanded(child: Btn('−1', kind: BtnKind.soft, onTap: prog <= 0 ? null : () => setP(prog - 1))), gap8,
            Expanded(child: Btn('+1', onTap: prog >= target ? null : () => setP(prog + 1))), gap8,
            Expanded(child: Btn('+10', kind: BtnKind.soft, onTap: prog >= target ? null : () => setP(prog + 10))),
          ]),
          gap8,
          Btn(t('Edit goal', 'লক্ষ্য সম্পাদনা'), kind: BtnKind.secondary, onTap: () { Navigator.pop(c); _edit(scope, g); }),
          gap8,
          Btn(t('Remove goal', 'লক্ষ্য মুছুন'), kind: BtnKind.danger, onTap: () async {
            Navigator.pop(c);
            await attempt(context, () => ref.api.delete('/r/goals/${g['id']}'));
            ref.reload(['/r/goals']);
          }),
        ]));
      });

  @override
  Widget build(BuildContext context) => Load('/r/goals', (rows) {
        final ds = context.ds;
        final scope = tab == 0 ? 'MONTH' : 'YEAR';
        final list = (rows as List).cast<Map>().where((g) => g['scope'] == scope).toList();
        final now = DateTime.now();
        final end = tab == 0 ? DateTime(now.year, now.month + 1, 0) : DateTime(now.year, 12, 31);
        final left = end.difference(DateTime(now.year, now.month, now.day)).inDays;
        final colors = [ds.primary, _teal, _orange];
        return Screen(back: true, title: t('Goals', 'লক্ষ্য'), actionIcon: LucideIcons.plus, onAction: () => _edit(scope), children: [
          SoftTabs([t('This month', 'এই মাস'), t('This year', 'এই বছর')], index: tab, onChanged: (i) => setState(() => tab = i)),
          if (list.isEmpty) Empty(t('No goals here yet', 'এখানে এখনো কোনো লক্ষ্য নেই'), t('One clear goal is better than five vague ones.', 'পাঁচটি অস্পষ্ট লক্ষ্যের চেয়ে একটি স্পষ্ট লক্ষ্য ভালো।'), icon: LucideIcons.target),
          for (final (i, g) in list.indexed) () {
            final target = num0(g['target']), prog = num0(g['progress']);
            final pct = target == 0 ? 0 : (prog * 100 / target).round().clamp(0, 100);
            final c = colors[i % 3];
            final unit = (g['unit'] ?? '').toString();
            return Box(onTap: () => _open(g, scope), child: Column(children: [
              Row(children: [
                Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(_icon(g['icon']), size: 20, color: c == ds.primary ? ds.brand : c)),
                gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(g['title'], (ty) => ty.titleS, max: 2),
                  Tx('${n(prog)}/${n(target)}${unit.isEmpty ? '' : ' $unit'}', (ty) => ty.caption, color: ds.text2),
                ])),
                Tx('${n(pct)}%', (ty) => ty.titleS, color: c == ds.primary ? ds.brand : c),
              ]),
              gap12,
              ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: pct / 100, minHeight: 8, color: c, backgroundColor: ds.track)),
            ]));
          }(),
          Tx(tab == 0 ? t('$left days left in ${monthName(now.month)}', '${monthName(now.month)} শেষ হতে ${n(left)} দিন বাকি') : t('$left days left this year', 'বছর শেষ হতে ${n(left)} দিন বাকি'),
              (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}
