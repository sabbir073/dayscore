import '../core/router.dart';
import '../core/steps.dart';
import '../ui/kit.dart';
import 'smsimport.dart';
import '../ui/popups.dart';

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
    // Figma P09: a newer version set by the admin (AppConfig 'app.version') asks once per launch.
    final cfg = ref.watch(configProvider).value;
    if (cfg != null) Future.microtask(() { if (context.mounted) checkAppUpdate(context, cfg); });
    // Owner 2026-12-14: the Figma tabs on the Figma bar (PRD Part C.1): Home, Plan, Companion, Report, Profile.
    final paths = ['/home', '/plan', '/companion', '/report', '/profile'];
    final active = tabFor(location);
    // M54 (L.2): admin can rename the tabs in App controls -> Home layout (AppConfig home.layout.tabs).
    final names = (cfg?['home.layout']?['tabs'] ?? const {}) as Map;
    // Owner 2026-12-16: "Companion" was cut off under the icon; the tab is "Chat". An old saved name is read as the new one.
    String tab(String key, String en, String bn) { final v = lx(names[key]); return v.isEmpty || v == 'Companion' || v == 'সঙ্গী' ? t(en, bn) : v; }
    final items = [
      (LucideIcons.house, tab('home', 'Home', 'হোম')), (LucideIcons.layers, tab('plan', 'Plan', 'প্ল্যান')), (LucideIcons.messageCircle, tab('companion', 'Chat', 'চ্যাট')),
      (LucideIcons.chartNoAxesColumn, tab('report', 'Report', 'রিপোর্ট')), (LucideIcons.user, tab('profile', 'Profile', 'প্রোফাইল')),
    ];
    final wide = MediaQuery.sizeOf(context).width >= 720;
    final tabs = [for (var i = 0; i < 5; i++) if (ref.routeShown(paths[i])) i];
    // Figma NavItem: 24 px icon over a Caption label, brand when active, text/tertiary otherwise.
    Widget item(int i, {bool rail = false}) {
      final on = i == active;
      final c = on ? ds.brand : ds.disabled;
      final w = Semantics(selected: on, button: true, child: InkWell(
        onTap: () => context.go(paths[i]), borderRadius: BorderRadius.circular(14),
        child: Padding(padding: EdgeInsets.symmetric(vertical: rail ? 10 : 4, horizontal: 4), child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(items[i].$1, size: 24, color: c),
          const SizedBox(height: 2),
          Text(items[i].$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.ty.caption.c(c)),
        ])),
      ));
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
    // Figma BottomNav: full width, bg/surface, a 1 px border/subtle line on top, 84 px with the home-indicator space.
    return Scaffold(
      backgroundColor: ds.canvas, body: body,
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(color: ds.surface, border: Border(top: BorderSide(color: ds.border))),
        child: SafeArea(top: false, minimum: const EdgeInsets.only(bottom: 8), child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 6, 12, 0),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final i in tabs) item(i)]),
        )),
      ),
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
