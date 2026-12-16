import 'dart:async';

import 'screens/festival.dart';
import 'ui/popup_host.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/a11y.dart';
import 'core/applock.dart';
import 'core/crash.dart';
import 'core/p4.dart';
import 'core/router.dart';
import 'core/state.dart';
import 'core/theme.dart';

Future<void> main() async {
  await runZonedGuarded(() async {
    WidgetsFlutterBinding.ensureInitialized();
    final prefs = await SharedPreferences.getInstance();
    Crash.install(prefs);
    runApp(ProviderScope(overrides: [prefsProvider.overrideWithValue(prefs)], child: const DayScoreApp()));
  }, (e, s) => Crash.report('ZONE', e, s));
}

class DayScoreApp extends ConsumerStatefulWidget {
  const DayScoreApp({super.key});
  @override
  ConsumerState<DayScoreApp> createState() => _DayScoreAppState();
}

class _DayScoreAppState extends ConsumerState<DayScoreApp> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    Crash.token = () => ref.read(apiProvider).accessToken;
    Crash.locale = () => ref.read(settingsProvider).locale;
    final router = ref.read(routerProvider);
    router.routerDelegate.addListener(() {
      try { Crash.screen(router.routerDelegate.currentConfiguration.uri.toString()); } catch (_) {}
    });
    Future.microtask(() => ref.read(authProvider.notifier).start());
    // Widget taps, shortcuts and prayer alerts ask for a screen; open it once the router is ready.
    pendingRoute.addListener(_openPending);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    pendingRoute.removeListener(_openPending);
    super.dispose();
  }

  void _openPending() {
    final r = pendingRoute.value;
    final a = ref.read(authProvider);
    if (r == null || !a.signedIn || !a.onboarded) return;
    pendingRoute.value = null;
    ref.read(routerProvider).push(r);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    Crash.crumb('app ${state.name}');
    if (state == AppLifecycleState.resumed) Boot.resumed(ref);
  }

  @override
  Widget build(BuildContext context) {
    // Phase 4: once signed in and set up, steps, prayer alerts, widgets and shortcuts start by themselves.
    ref.listen(authProvider, (prev, next) {
      if (next.signedIn && next.onboarded && !(prev?.signedIn == true && prev?.onboarded == true)) {
        Boot.signedIn(ref);
        Future.delayed(const Duration(seconds: 2), _openPending);
      }
    });
    final s = ref.watch(settingsProvider);
    final a = ref.watch(a11yProvider);
    // Faith and gender set the theme at the app root (Figma handoff, PRD D.3); it changes the moment the profile does.
    final faith = ref.watch(lookProvider.select((l) => l.faith));
    // A festival day changes the accent colour only (never with high contrast on).
    final fest = ref.watch(festivalAccentProvider);
    final l0 = fest == null ? Ds.of(faith) : Ds.of(faith).withAccent(fest), n0 = fest == null ? Ds.of(faith, dark: true) : Ds.of(faith, dark: true).withAccent(fest);
    final light = a.highContrast ? l0.contrast() : l0, night = a.highContrast ? n0.contrast() : n0;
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
          data: mq.copyWith(disableAnimations: mq.disableAnimations || a.reducedMotion, highContrast: mq.highContrast || a.highContrast,
              textScaler: a.size == 1 ? mq.textScaler : TextScaler.linear(mq.textScaler.scale(1) * a.size)),
          child: MediaQuery.withClampedTextScaling(minScaleFactor: a.largeText ? 1.3 : 0, maxScaleFactor: a.largeText ? 2.0 : 1.3,
              child: AppLockGate(child: PopupHost(child: KeyedSubtree(key: ValueKey(s.locale), child: child!)))),
        );
      },
    );
  }
}
