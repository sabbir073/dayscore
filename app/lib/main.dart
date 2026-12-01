import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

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
    final bn = s.locale == 'bn';
    return MaterialApp.router(
      title: 'DayScore', debugShowCheckedModeBanner: false,
      routerConfig: ref.watch(routerProvider),
      theme: buildTheme(Ds.light, bn), darkTheme: buildTheme(Ds.night, bn), themeMode: s.mode,
      locale: Locale(s.locale), supportedLocales: const [Locale('bn'), Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      builder: (context, child) => MediaQuery.withClampedTextScaling(maxScaleFactor: 1.3, child: KeyedSubtree(key: ValueKey(s.locale), child: child!)),
    );
  }
}
