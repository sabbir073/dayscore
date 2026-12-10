import '../core/router.dart';
import '../core/steps.dart';
import '../ui/kit.dart';
import 'smsimport.dart';

/// Bottom tab bar on phones, side rail on tablets, with the offline notice on top.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.location, required this.child});
  final String location;
  final Widget child;


  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final steps = ref.read(stepCounterProvider);
    Future.microtask(steps.start);
    // Owner 2026-12-10: keep the original five tabs (Companion third). Circles open from Me and Home.
    final paths = ['/home', '/programs', '/companion', '/faith', '/me'];
    final active = tabFor(location, circles: false);
    final items = [
      (LucideIcons.house, t('Home', 'হোম')), (LucideIcons.layoutGrid, t('Programs', 'প্রোগ্রাম')), (LucideIcons.sparkles, t('Companion', 'সঙ্গী')),
      (LucideIcons.moon, t('Faith', 'ধর্ম')), (LucideIcons.user, t('Me', 'আমি')),
    ];
    final wide = MediaQuery.sizeOf(context).width >= 720;
    final tabs = [for (var i = 0; i < 5; i++) if (ref.routeShown(paths[i])) i];
    Widget item(int i, {bool rail = false}) {
      final on = i == active;
      final w = InkWell(
        onTap: () => context.go(paths[i]), borderRadius: BorderRadius.circular(16),
        child: Padding(padding: EdgeInsets.symmetric(vertical: rail ? 10 : 2, horizontal: rail ? 6 : 0), child: Column(mainAxisSize: MainAxisSize.min, children: [
          AnimatedContainer(duration: const Duration(milliseconds: 160), width: 48, height: 30, alignment: Alignment.center,
              decoration: BoxDecoration(color: on ? ds.primarySoft : Colors.transparent, borderRadius: BorderRadius.circular(15)),
              child: Icon(items[i].$1, size: 21, color: on ? ds.brand : ds.icon)),
          const SizedBox(height: 3),
          Tx(items[i].$2, (ty) => ty.caption.copyWith(fontSize: 11), color: on ? ds.brand : ds.text2, max: 1),
        ])),
      );
      return rail ? w : Expanded(child: w);
    }

    final body = Column(children: [const OfflineNotice(), const ShareWatcher(), Expanded(child: child)]);
    if (wide) {
      return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Row(children: [
        Container(width: 92, decoration: BoxDecoration(color: ds.surface, border: Border(right: BorderSide(color: ds.border))),
            child: Column(children: [const SizedBox(height: 20), const Logo(size: 40), const SizedBox(height: 24), for (final i in tabs) SizedBox(width: 80, child: item(i, rail: true))])),
        Expanded(child: body),
      ])));
    }
    return Scaffold(
      backgroundColor: ds.canvas, body: body,
      bottomNavigationBar: SafeArea(top: false, minimum: const EdgeInsets.only(bottom: 10), child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 4, 14, 0),
        child: Container(
          decoration: BoxDecoration(
            color: ds.surface, borderRadius: BorderRadius.circular(28), border: Border.all(color: ds.border),
            boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 18, offset: const Offset(0, 6))],
          ),
          child: ClipRRect(borderRadius: BorderRadius.circular(28), child: Padding(padding: const EdgeInsets.fromLTRB(6, 8, 6, 8), child: Row(children: [for (final i in tabs) item(i)]))),
        ),
      )),
    );
  }
}

class OfflineNotice extends ConsumerWidget {
  const OfflineNotice({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.watch(apiProvider);
    return ListenableBuilder(listenable: Listenable.merge([api.offline, api.pending]), builder: (context, _) {
      if (!api.offline.value) return const SizedBox.shrink();
      final ds = context.ds;
      return SafeArea(bottom: false, child: Container(
        margin: const EdgeInsets.fromLTRB(16, 8, 16, 0), padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: ds.warningSoft, borderRadius: BorderRadius.circular(14)),
        child: Row(children: [
          Icon(LucideIcons.bellRing, size: 18, color: tone(context, 2).$2), gap8,
          Expanded(child: Tx(t('You’re offline. Your ticks are saved and will sync later.', 'আপনি অফলাইনে আছেন। আপনার টিকগুলো সেভ আছে, পরে সিঙ্ক হবে।'), (ty) => ty.caption)),
          InkWell(onTap: () => api.get('/health', auth: false).ignore(), child: Padding(padding: const EdgeInsets.all(4), child: Icon(LucideIcons.refreshCw, size: 16, color: ds.icon))),
        ]),
      ));
    });
  }
}
