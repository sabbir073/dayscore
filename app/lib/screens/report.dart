import 'dart:math' as math;

import '../ui/kit.dart';
import '../ui/more.dart' show shareCard;
import 'medphoto.dart' show MedReportCard;

/// Figma 48: the Report tab. Week / month / year insights: average score, best streak, share of tasks done,
/// the score trend and completion per module.
class InsightsScreen extends ConsumerStatefulWidget {
  const InsightsScreen({super.key});
  @override
  ConsumerState<InsightsScreen> createState() => _InsightsState();
}

class _InsightsState extends ConsumerState<InsightsScreen> {
  int range = 1;
  static const _ranges = ['week', 'month', 'year'];

  @override
  Widget build(BuildContext context) {
    final path = '/insights?range=${_ranges[range]}';
    return Load(path, (r) {
      final ds = context.ds;
      final trend = [for (final p in (r['trend'] as List)) num0(p['score']).toDouble()];
      final change = num0(r['change']).toInt();
      final mods = (r['modules'] as List);
      final colors = [ds.primary, const Color(0xFF2BB5A0), const Color(0xFFFF8A3D), Color.lerp(ds.primary, Colors.white, .2)!];
      return Screen(title: t('Report', 'রিপোর্ট'), onRefresh: () => ref.refresh(getProvider(path).future),
          header: null, actionIcon: ref.on('growth.shareCards') ? LucideIcons.share2 : null,
          onAction: () => shareCard(context, ref, 'WEEKLY', {'score': r['avgScore'], 'week': r['avgScore'], 'change': '${change >= 0 ? '+' : ''}$change'},
              t('My DayScore average: ${r['avgScore']}', 'আমার DayScore গড়: ${r['avgScore']}')),
          children: [
            _BigSegmented([t('Week', 'সপ্তাহ'), t('Month', 'মাস'), t('Year', 'বছর')], index: range, onChanged: (i) => setState(() => range = i)),
            Row(children: [
              Expanded(child: _Num(n(r['avgScore']), t('Avg score', 'গড় স্কোর'), onTap: () => context.push('/score'))), gap12,
              Expanded(child: _Num(n(r['bestStreak']), t('Best streak', 'সেরা ধারা'))), gap12,
              Expanded(child: _Num('${n(r['donePercent'])}%', t('Tasks done', 'কাজ শেষ'))),
            ]),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Tx(t('Score trend', 'স্কোরের ধারা'), (ty) => ty.titleS)),
                SoftPill('${change >= 0 ? '+' : '−'}${n(change.abs())}%', icon: change >= 0 ? LucideIcons.trendingUp : LucideIcons.trendingDown,
                    bg: change >= 0 ? const Color(0xFFDDF5F1) : ds.dangerSoft, fg: change >= 0 ? const Color(0xFF0E7C5A) : Ds.danger),
              ]),
              gap16,
              SizedBox(height: 120, child: trend.length < 2
                  ? Center(child: Tx(t('A few more days and your trend shows here.', 'আরও কয়েক দিন পর এখানে আপনার ধারা দেখা যাবে।'), (ty) => ty.bodyS, color: ds.text2, align: TextAlign.center))
                  : CustomPaint(size: Size.infinite, painter: _AreaPainter(trend, ds.primary, ds.primarySoft))),
            ])),
            if (mods.isNotEmpty) ...[
              if (ref.routeShown('/health/medicines')) const MedReportCard(),
              Sec(t('By module', 'মডিউল অনুযায়ী')),
              Box(child: Column(children: [
                for (final (i, m) in mods.take(6).indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 14), child: Row(children: [
                  SizedBox(width: 110, child: Tx(catName(m['key']), (ty) => ty.bodyS, max: 1)),
                  Expanded(child: Bar(num0(m['percent']) / 100, h: 8, color: colors[i % colors.length])), gap12,
                  SizedBox(width: 40, child: Tx('${n(m['percent'])}%', (ty) => ty.caption, color: ds.text2, align: TextAlign.right)),
                ])),
              ])),
            ],
            Group([
              RowTile(t('Score and streak', 'স্কোর ও ধারা'), icon: LucideIcons.flame, chev: true, onTap: () => context.push('/score')),
              RowTile(t('Weekly review', 'সাপ্তাহিক রিভিউ'), icon: LucideIcons.calendarRange, chev: true, onTap: () => context.push('/review')),
              RowTile(t('History', 'ইতিহাস'), icon: LucideIcons.history, chev: true, onTap: () => context.push('/history')),
              RowTile(t('Achievements', 'অর্জন'), icon: LucideIcons.award, chev: true, onTap: () => context.push('/achievements')),
            ]),
          ]);
    });
  }
}

class _Num extends StatelessWidget {
  const _Num(this.value, this.label, {this.onTap});
  final String value, label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Box(pad: const EdgeInsets.all(14), onTap: onTap, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(value, (ty) => ty.titleL),
        Tx(label, (ty) => ty.caption, color: context.ds.text2, max: 1),
      ]));
}

/// Figma Segmented (large): surface-2 track, the active option is a surface pill.
class _BigSegmented extends StatelessWidget {
  const _BigSegmented(this.options, {required this.index, required this.onChanged});
  final List<String> options;
  final int index;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(height: 44, padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(14)), child: Row(children: [
      for (var i = 0; i < options.length; i++) Expanded(child: GestureDetector(onTap: () => onChanged(i), behavior: HitTestBehavior.opaque, child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), alignment: Alignment.center,
        decoration: BoxDecoration(color: i == index ? ds.surface : Colors.transparent, borderRadius: BorderRadius.circular(11)),
        child: Tx(options[i], (ty) => i == index ? ty.label : ty.bodyS, color: i == index ? ds.text : ds.text2),
      ))),
    ]));
  }
}

class _AreaPainter extends CustomPainter {
  _AreaPainter(this.v, this.line, this.fill);
  final List<double> v;
  final Color line, fill;
  @override
  void paint(Canvas c, Size s) {
    final lo = math.max(0.0, v.reduce(math.min) - 10), hi = math.min(100.0, v.reduce(math.max) + 5);
    final span = (hi - lo) < 1 ? 1 : hi - lo;
    final pts = [for (var i = 0; i < v.length; i++) Offset(s.width * i / (v.length - 1), 4 + (s.height - 8) * (1 - (v[i] - lo) / span))];
    final path = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (final p in pts.skip(1)) { path.lineTo(p.dx, p.dy); }
    final area = Path.from(path)..lineTo(s.width, s.height)..lineTo(0, s.height)..close();
    c.drawPath(area, Paint()..color = fill);
    c.drawPath(path, Paint()..color = line..strokeWidth = 2.5..style = PaintingStyle.stroke..strokeJoin = StrokeJoin.round..strokeCap = StrokeCap.round);
  }

  @override
  bool shouldRepaint(_AreaPainter o) => o.v != v || o.line != line;
}
