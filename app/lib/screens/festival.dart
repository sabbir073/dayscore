// Festival accents (Master Part H.3): on a festival of the person's own faith or a national day, Home shows a greeting
// and the app's accent colour changes for that day. A day of remembrance gets a quiet line and no colour.
import 'package:flutter/scheduler.dart';
import '../ui/kit.dart';

/// The accent for today, kept on the phone with its date so the colour is there at the next start, before Home loads.
class FestivalAccentCtl extends Notifier<Color?> {
  static const _key = 'festival_accent';
  static String _today() { final d = DateTime.now(); return '${d.year}-${d.month}-${d.day}'; }
  @override
  Color? build() {
    final v = ref.watch(prefsProvider).getString(_key)?.split('|');
    if (v == null || v.length != 2 || v[0] != _today()) return null;
    return _hex(v[1]);
  }
  static Color? _hex(String? h) => h == null || !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(h) ? null : Color(int.parse('FF${h.substring(1)}', radix: 16));
  void set(String? hex) {
    final c = _hex(hex);
    if (c == state) return;
    final p = ref.read(prefsProvider);
    if (c == null) { p.remove(_key); } else { p.setString(_key, '${_today()}|$hex'); }
    state = c;
  }
}
final festivalAccentProvider = NotifierProvider<FestivalAccentCtl, Color?>(FestivalAccentCtl.new);

/// Hands the day's accent to the theme. Runs after the frame: a provider must not change while widgets are building.
void syncFestivalAccent(BuildContext context, WidgetRef ref, Map? festival) {
  final hex = festival?['accent'] as String?;
  SchedulerBinding.instance.addPostFrameCallback((_) { if (context.mounted) ref.read(festivalAccentProvider.notifier).set(hex); });
}

/// The greeting on Home.
class FestivalBanner extends ConsumerWidget {
  const FestivalBanner(this.festival, {super.key});
  final Map festival;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final f = festival;
    final ds = context.ds;
    final solemn = f['solemn'] == true;
    final days = (f['days'] as num?)?.toInt() ?? 1, day = (f['day'] as num?)?.toInt() ?? 1;
    final sub = [lx(f['title']), if (days > 1) t('day $day of $days', '${n(days)} দিনের ${n(day)}')].join(' · ');
    return Semantics(container: true, label: '${lx(f['greeting'])}. $sub', child: ExcludeSemantics(child: Box(
      color: solemn ? ds.muted : ds.accentSoft, shadow: false, onTap: ref.routeShown('/festivals') ? () => context.push('/festivals') : null,
      child: Row(children: [
        Container(width: 40, height: 40, decoration: BoxDecoration(color: solemn ? ds.surface : ds.accent.withValues(alpha: .18), shape: BoxShape.circle),
            child: Icon(ic(f['icon'] ?? 'sparkles'), size: 20, color: solemn ? ds.text2 : ds.accentStrong)),
        gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(f['greeting']), (ty) => ty.titleS, color: ds.text, max: 2),
          Tx(sub, (ty) => ty.caption, color: ds.text2, max: 1),
        ])),
      ]),
    )));
  }
}
