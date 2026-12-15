import '../ui/popup_host.dart';
import '../ui/kit.dart';
import 'lifeq.dart' show LifePlanBanner;
import 'pregnancy.dart' show PregnancyHomeCard;
import 'loop.dart' show NowStack;
import 'home.dart' show logTask;

/// Words that change with the faith theme (Figma F1B-F4B, F1C-F4C).
class FaithWords {
  const FaithWords(this.hello, this.next, this.unit, this.tool, this.toolSub);
  final String hello, next, unit, tool, toolSub;

  static FaithWords of(Faith f) => switch (f) {
        Faith.islam => FaithWords(t('Assalamu alaikum,', 'আসসালামু আলাইকুম,'), t('NEXT PRAYER', 'পরের নামাজ'), t('prayed', 'আদায়'), t('Tasbih', 'তাসবিহ'), t('Dhikr today', 'আজকের জিকির')),
        Faith.sanatan => FaithWords(t('Namaskar,', 'নমস্কার,'), t('NEXT RITUAL', 'পরের আচার'), t('done', 'সম্পন্ন'), t('Japa mala', 'জপমালা'), t('Name japa today', 'আজকের নামজপ')),
        Faith.buddhist => FaithWords(t('Namo Buddhaya,', 'নমো বুদ্ধায়,'), t('NEXT PRACTICE', 'পরের অনুশীলন'), t('done', 'সম্পন্ন'), t('Chanting', 'জপ'), t('Chants today', 'আজকের জপ')),
        _ => FaithWords(t('Peace be with you,', 'শান্তি আপনার সাথে থাকুক,'), t('NEXT PRAYER', 'পরের প্রার্থনা'), t('done', 'সম্পন্ন'), t('Prayer beads', 'প্রার্থনা জপ'), t('Prayers today', 'আজকের প্রার্থনা')),
      };
}

/// Figma F1B-F4B faith Home: the patterned faith hero with greeting, gold name, score and streak, the companion in the
/// arch, then the next-ritual card, today's verse and the tool / tasks / water bento. The rest of Home follows below.
class FaithHomeTop extends ConsumerWidget {
  const FaithHomeTop({super.key, required this.h, required this.score, required this.faithTasks});
  final Map h;
  final int score;
  final List<Map> faithTasks;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final look = ref.watch(lookProvider);
    final f = look.faith;
    final pal = FaithPalette.of(f);
    final w = FaithWords.of(f);
    final inset = MediaQuery.paddingOf(context).top;
    final date = parseDay(h['date']) ?? DateTime.now();
    final name = (h['name'] ?? '').toString();
    final ty = Theme.of(context).extension<Ds>()!;
    TextStyle disp(double size, FontWeight wt, Color c, {double height = 1.15}) =>
        TextStyle(fontFamily: kDisplayFont, fontFamilyFallback: const [kBodyFont], fontSize: size, fontWeight: wt, color: c, height: height);
    TextStyle body(double size, FontWeight wt, Color c) => TextStyle(fontFamily: kBodyFont, fontSize: size, fontWeight: wt, color: c, height: 1.4);

    // ---- Hero -------------------------------------------------------------------------------------------------------
    final hero = SizedBox(height: inset + 276, child: Stack(children: [
      Positioned.fill(child: ClipRRect(borderRadius: const BorderRadius.vertical(bottom: Radius.circular(40)), child: FaithBg(f, alignment: Alignment.topLeft))),
      Positioned(right: 18, top: inset + 58, width: 158, height: 240, child: ArchWindow(faith: f, fill: Colors.white.withValues(alpha: .05), child: const SizedBox.expand())),
      Positioned(right: 1, top: inset + 84, width: 190, height: 190, child: const IgnorePointer(child: Companion(mood: 'wave', size: 190))),
      Positioned(left: 20, right: 70, top: inset + 10, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(longDate(date), style: body(12.5, FontWeight.w400, Colors.white70), maxLines: 1, overflow: TextOverflow.ellipsis),
        const SizedBox(height: 2),
        Text(w.hello, style: disp(18, FontWeight.w600, Colors.white)),
        Text(name, style: disp(30, FontWeight.w800, pal.accent, height: 1.1), maxLines: 1, overflow: TextOverflow.ellipsis),
      ])),
      Positioned(right: 16, top: inset + 12, child: UiKey('home.bell', child: Semantics(button: true, label: t('Notifications', 'নোটিফিকেশন'), child: GestureDetector(
        onTap: () => context.push('/inbox'),
        child: Container(width: 42, height: 42, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: .12), border: Border.all(color: Colors.white.withValues(alpha: .22))),
            child: Stack(alignment: Alignment.center, children: [
              const Icon(LucideIcons.bell, size: 20, color: Colors.white),
              if ((h['unread'] ?? 0) > 0) Positioned(top: 10, right: 11, child: Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: pal.accent))),
            ])),
      )))),
      Positioned(left: 20, top: inset + 113, child: UiKey('home.score', child: GestureDetector(onTap: () => context.push('/score'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t('TODAY’S SCORE', 'আজকের স্কোর'), style: disp(12, FontWeight.w600, Colors.white70).copyWith(letterSpacing: .72)),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(n(score), style: disp(72, FontWeight.w800, Colors.white, height: 1)),
          const SizedBox(width: 4),
          Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('/${n(100)}', style: disp(18, FontWeight.w600, Colors.white60))),
        ]),
        const SizedBox(height: 6),
        Container(padding: const EdgeInsets.fromLTRB(10, 6, 12, 6), decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), color: Colors.white.withValues(alpha: .12), border: Border.all(color: Colors.white.withValues(alpha: .2))),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(LucideIcons.flame, size: 15, color: pal.accent), const SizedBox(width: 6),
              Text(t('${h['streak']}-day streak', '${n(h['streak'])} দিনের ধারা'), style: body(12.5, FontWeight.w500, Colors.white)),
            ])),
      ])))),
    ]));

    // ---- Next ritual card -------------------------------------------------------------------------------------------
    final now = DateTime.now();
    final hm = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final pending = faithTasks.where((x) => x['status'] == 'PENDING').toList();
    final doneN = faithTasks.length - pending.length;
    final next = pending.where((x) => (x['time'] ?? '99:99').toString().compareTo(hm) >= 0).firstOrNull ?? pending.firstOrNull;
    String? inText;
    if (next?['time'] != null) {
      final p = (next!['time'] as String).split(':');
      final at = DateTime(now.year, now.month, now.day, int.parse(p[0]), int.parse(p[1]));
      final mins = at.difference(now).inMinutes;
      if (mins > 0) inText = mins >= 60 ? t('in ${mins ~/ 60} h ${mins % 60} min', '${n(mins ~/ 60)} ঘণ্টা ${n(mins % 60)} মিনিট পর') : t('in $mins min', '${n(mins)} মিনিট পর');
    }
    String strip(String s) => s.replaceAll(RegExp(r'(prayer|নামাজ|নামায)$', caseSensitive: false), '').replaceAll(RegExp(r'ের\s*$'), '').trim();
    final title = next == null ? t('All done today', 'আজকের সব সম্পন্ন') : (f == Faith.islam ? strip(lx(next['title'])) : lx(next['title']));
    final ritual = Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), boxShadow: [BoxShadow(color: pal.deep.withValues(alpha: .14), blurRadius: 34, offset: const Offset(0, 14))]),
      child: Row(children: [
        SizedBox(width: 54, height: 66, child: ArchWindow(faith: f, outline: false, fill: Colors.transparent, child: Container(
          decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [pal.primary, pal.deep])),
          alignment: const Alignment(0, .35), child: Icon(faithSymbol(f), size: 20, color: pal.accent)))),
        const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(w.next, style: disp(12, FontWeight.w600, ds.brand).copyWith(letterSpacing: .48)),
          const SizedBox(height: 3),
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Flexible(child: Text(title, style: disp(19, FontWeight.w700, ds.text), maxLines: 1, overflow: TextOverflow.ellipsis)),
            if (next?['time'] != null) ...[const SizedBox(width: 8), Text(clock(next!['time']), style: disp(19, FontWeight.w800, ds.brand))],
          ]),
          const SizedBox(height: 3),
          Text([?inText, t('$doneN/${faithTasks.length} ${w.unit}', '${n(doneN)}/${n(faithTasks.length)} ${w.unit}')].join(' · '), style: body(12, FontWeight.w400, ds.text2)),
          const SizedBox(height: 6),
          Row(children: [
            for (var i = 0; i < faithTasks.length && i < 7; i++) Padding(padding: const EdgeInsets.only(right: 5), child: Container(
              width: faithTasks[i] == next ? 10 : faithTasks[i]['status'] == 'DONE' ? 22 : 10, height: 6,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(999),
                  color: faithTasks[i] == next ? pal.accent : faithTasks[i]['status'] == 'DONE' ? ds.brand : ds.borderStrong))),
          ]),
        ])),
        const SizedBox(width: 14),
        Semantics(button: true, label: t('Mark done', 'সম্পন্ন করুন'), child: GestureDetector(
          onTap: next == null ? () => context.push('/faith') : () => logTask(ref, next['id'], 'DONE', date: h['date']),
          child: Container(width: 44, height: 44, decoration: BoxDecoration(shape: BoxShape.circle, color: ds.brand, boxShadow: [BoxShadow(color: ds.brand.withValues(alpha: .3), blurRadius: 14, offset: const Offset(0, 6))]),
              child: Icon(next == null ? LucideIcons.chevronRight : LucideIcons.check, size: 20, color: Colors.white)),
        )),
      ]),
    );

    // ---- Today's verse ----------------------------------------------------------------------------------------------
    final faithDay = ref.on('faith.dailyVerse') ? ref.watch(getProvider('/faith/today')).value as Map? : null;
    final daily = faithDay?['daily'] as Map?;
    final verse = daily == null ? null : GestureDetector(onTap: () => context.push('/verse'), child: Container(
      clipBehavior: Clip.antiAlias, width: double.infinity,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(24), border: Border.all(color: ds.brand.withValues(alpha: .14)),
          gradient: LinearGradient(colors: [ds.primarySoft, ds.surface])),
      child: Stack(children: [
        Positioned(right: -8, top: -7, child: Icon(faithSymbol(f), size: 110, color: ds.brand.withValues(alpha: .08))),
        Padding(padding: const EdgeInsets.fromLTRB(18, 14, 18, 16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('TODAY’S MESSAGE', 'আজকের বাণী'), style: disp(11.5, FontWeight.w600, ds.brand).copyWith(letterSpacing: .92)),
          const SizedBox(height: 6),
          Text(lx(daily['body']), style: body(17, FontWeight.w400, ty.dark ? ds.text : pal.deep).copyWith(fontStyle: FontStyle.italic), maxLines: 4, overflow: TextOverflow.ellipsis),
          const SizedBox(height: 6),
          if ((daily['reference'] ?? '').toString().isNotEmpty) Text('— ${daily['reference']}', style: body(12, FontWeight.w600, ds.brand)),
        ])),
      ]),
    ));

    // ---- Bento: faith counter, today's tasks, water -----------------------------------------------------------------
    final count = (h['dhikrToday'] ?? 0) as num;
    final tool = GestureDetector(onTap: () => context.push('/dhikr'), child: SizedBox(height: 186, child: FaithBg(f, radius: 24, alignment: Alignment.topLeft, child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(faithSymbol(f), size: 30, color: pal.accent),
        const Spacer(),
        Text(w.tool, style: disp(14, FontWeight.w600, Colors.white.withValues(alpha: .85))),
        Text(n(count), style: disp(44, FontWeight.w800, Colors.white, height: 1)),
        const SizedBox(height: 2),
        Text(f == Faith.sanatan && count >= 108 ? t('${w.toolSub} · ${count ~/ 108} malas', '${w.toolSub} · ${n(count ~/ 108)} মালা') : w.toolSub,
            style: body(11.5, FontWeight.w400, Colors.white.withValues(alpha: .75)), maxLines: 2),
      ]),
    ))));
    Widget mini(IconData icon, String label, String value, double frac, String route) => GestureDetector(onTap: () => context.push(route), child: Container(
      height: 87, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(22), boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: .06), blurRadius: 18, offset: const Offset(0, 6))]),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Row(children: [Icon(icon, size: 16, color: ds.brand), const SizedBox(width: 6), Expanded(child: Text(label, style: body(12.5, FontWeight.w500, ds.text2), maxLines: 1))]),
        Text(value, style: disp(20, FontWeight.w700, ds.text, height: 1.1)),
        ClipRRect(borderRadius: BorderRadius.circular(999), child: LinearProgressIndicator(value: frac.clamp(0, 1).toDouble(), minHeight: 6, backgroundColor: ds.primarySoft, color: ds.brand)),
      ]),
    ));
    final done = (h['done'] ?? 0) as num, total = (h['total'] ?? 0) as num;
    final water = (h['water'] as Map?) ?? const {'glasses': 0, 'goal': 8};
    final bento = Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(child: tool), const SizedBox(width: 12),
      Expanded(child: Column(children: [
        mini(LucideIcons.listChecks, t('Today’s tasks', 'আজকের কাজ'), '${n(done)}/${n(total)}', total == 0 ? 0 : done / total, '/plan'),
        const SizedBox(height: 12),
        mini(LucideIcons.droplet, t('Water', 'পানি'), t('${water['glasses']}/${water['goal']} glasses', '${n(water['glasses'])}/${n(water['goal'])} গ্লাস'),
            (water['goal'] ?? 0) == 0 ? 0 : (water['glasses'] as num) / (water['goal'] as num), '/water'),
      ])),
    ]);

    return Column(children: [
      hero,
      Transform.translate(offset: const Offset(0, -24), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Column(children: [
        ritual,
        const Padding(padding: EdgeInsets.only(top: 6), child: NowStack()),
        const Padding(padding: EdgeInsets.only(top: 14), child: PregnancyHomeCard()),
        if (h['lifePlan'] == false && ref.on('core.onboarding')) ...[const SizedBox(height: 14), const LifePlanBanner()],
        if (verse != null) ...[const SizedBox(height: 14), verse],
        const SizedBox(height: 14),
        bento,
      ]))),
    ]);
  }
}
