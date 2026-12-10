import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/a11y.dart';
import 'core/router.dart';
import 'core/state.dart';
import 'core/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  runApp(ProviderScope(overrides: [prefsProvider.overrideWithValue(prefs)], child: const DayScoreApp()));
}

class DayScoreApp extends ConsumerStatefulWidget {
  const DayScoreApp({super.key});
  @override
  ConsumerState<DayScoreApp> createState() => _DayScoreAppState();
}

class _DayScoreAppState extends ConsumerState<DayScoreApp> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(authProvider.notifier).start());
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(settingsProvider);
    final a = ref.watch(a11yProvider);
    final light = a.highContrast ? Ds.light.contrast() : Ds.light, night = a.highContrast ? Ds.night.contrast() : Ds.night;
    return MaterialApp.router(
      title: 'DayScore', debugShowCheckedModeBanner: false,
      routerConfig: ref.watch(routerProvider),
      theme: buildTheme(light, s.locale), darkTheme: buildTheme(night, s.locale), themeMode: s.mode,
      locale: Locale(s.locale), supportedLocales: const [Locale('bn'), Locale('en'), Locale('hi'), Locale('ur')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      builder: (context, child) {
        final mq = MediaQuery.of(context);
        // Large text: at least 1.3x and up to 2x; reduced motion: the same switch the system setting uses.
        return MediaQuery(
          data: mq.copyWith(disableAnimations: mq.disableAnimations || a.reducedMotion, highContrast: mq.highContrast || a.highContrast),
          child: MediaQuery.withClampedTextScaling(minScaleFactor: a.largeText ? 1.3 : 0, maxScaleFactor: a.largeText ? 2.0 : 1.3,
              child: KeyedSubtree(key: ValueKey(s.locale), child: child!)),
        );
      },
    );
  }
}
