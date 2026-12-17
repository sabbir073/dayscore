import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:health/health.dart';
import 'package:home_widget/home_widget.dart';
import 'package:pedometer/pedometer.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'state.dart';

final stepCounterProvider = Provider<StepCounter>((ref) => StepCounter.of(ref.watch(apiProvider), ref.watch(prefsProvider)));

/// Counts steps with the phone's own step sensor and sends today's total to the server.
///
/// The sensor gives a running total since the phone last restarted, so we keep a "base" for today:
/// today's steps = sensor total - base. On a new day the base moves to the current total; after a
/// restart (total goes down) the base moves so that today's count keeps going from where it was.
class StepCounter {
  StepCounter(this.api, this.prefs);
  final Api api;
  final SharedPreferences prefs;

  static StepCounter? _one;
  static StepCounter of(Api api, SharedPreferences prefs) => _one ??= StepCounter(api, prefs);

  final today = ValueNotifier<int?>(null);
  StreamSubscription<StepCount>? _sub;
  Timer? _timer;
  final _health = Health();
  int _goal = 6000;
  String _source = 'PHONE';
  DateTime _lastSent = DateTime(2000);
  int _lastSentSteps = -1;
  bool _asked = false;

  bool get supported => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
  bool get _askedBefore => prefs.getBool('steps_asked') ?? false;
  bool get denied => prefs.getBool('steps_denied') ?? false;

  static String _day(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  /// Starts listening. Asks for the motion permission once; [ask] forces a new request (from the Steps screen).
  Future<void> start({bool ask = false}) async {
    if (!supported || (_sub != null && !ask)) return;
    if (denied && !ask) return;
    // iOS asks for Motion access by itself the first time the step sensor is read.
    if (defaultTargetPlatform == TargetPlatform.android && (!_asked || ask)) {
      _asked = true;
      var st = await Permission.activityRecognition.status;
      if (st.isGranted) { prefs.setBool('steps_denied', false); }
      else if (!ask && _askedBefore) { prefs.setBool('steps_denied', true); return; }
      if (!st.isGranted) { prefs.setBool('steps_asked', true); st = await Permission.activityRecognition.request(); }
      if (ask && st.isPermanentlyDenied) await openAppSettings();
      prefs.setBool('steps_denied', !st.isGranted && !st.isLimited);
      if (!st.isGranted && !st.isLimited) return;
    }
    await _sub?.cancel();
    _sub = Pedometer.stepCountStream.listen(_onCount, onError: (_) {}, cancelOnError: false);
  }

  void _onCount(StepCount c) {
    final total = c.steps;
    final day = _day(DateTime.now());
    var base = prefs.getInt('steps_base') ?? total;
    final last = prefs.getInt('steps_last') ?? total;
    final savedDay = prefs.getString('steps_day');
    if (savedDay != day) {
      // New day (or first run): today starts now. The steps walked since midnight before the app ran are not known.
      final yesterday = _day(DateTime.now().subtract(const Duration(days: 1)));
      base = savedDay == yesterday ? last : total;
      if (total < base) base = 0;
    } else if (total < last) {
      // The phone restarted, so its counter began again at 0. Keep today's count going.
      base = total - (last - base);
    }
    prefs
      ..setString('steps_day', day)
      ..setInt('steps_base', base)
      ..setInt('steps_last', total);
    final steps = (total - base).clamp(0, 100000);
    today.value = steps;
    final now = DateTime.now();
    if (steps != _lastSentSteps && (now.difference(_lastSent).inMinutes >= 15 || _lastSentSteps < 0)) send();
  }

  /// Sends today's count now (the server keeps the highest number of the day).
  Future<void> send() async {
    final steps = today.value;
    if (steps == null || steps <= 0) return;
    _lastSent = DateTime.now();
    _lastSentSteps = steps;
    unawaited(widget());
    try {
      await api.post('/steps', {'steps': steps, 'source': _source, 'date': _day(DateTime.now())});
    } catch (_) {}
  }

  // ---- Phase 4 P0: steps count on their own ---------------------------------------------------------------------------------

  /// Called when the app starts (signed in) and every time it comes back to the front: listen to the step sensor,
  /// read Health Connect / Apple Health if connected, send, and keep sending every 30 minutes while the app is open.
  Future<void> boot() async {
    if (!supported) return;
    await start();
    await syncHealth();
    await send();
    _timer ??= Timer.periodic(const Duration(minutes: 30), (_) async { await syncHealth(); await send(); });
  }

  void stop() { _timer?.cancel(); _timer = null; }

  bool get healthOn => prefs.getBool('hc_on') ?? false;
  /// True once the person saw the explainer (so we do not show it again on every open).
  bool get explained => prefs.getBool('steps_explained') ?? false;
  void markExplained() => prefs.setBool('steps_explained', true);

  /// Connects Health Connect (Android: Google Fit, Samsung Health and most watches write there) or Apple Health.
  /// Returns null when Health Connect has to be installed first (the Play Store opens).
  Future<bool?> connectHealth() async {
    try {
      await _health.configure();
      if (defaultTargetPlatform == TargetPlatform.android) {
        final st = await _health.getHealthConnectSdkStatus();
        if (st != HealthConnectSdkStatus.sdkAvailable) { await _health.installHealthConnect(); return null; }
      }
      final ok = await _health.requestAuthorization([HealthDataType.STEPS], permissions: [HealthDataAccess.READ]);
      if (ok && defaultTargetPlatform == TargetPlatform.android) { try { await _health.requestHealthDataInBackgroundAuthorization(); } catch (_) {} }
      await prefs.setBool('hc_on', ok);
      if (ok) { await syncHealth(); await send(); }
      return ok;
    } catch (_) {
      return false;
    }
  }

  Future<void> disconnectHealth() async { await prefs.setBool('hc_on', false); _source = 'PHONE'; }

  /// Today's steps from Health Connect / Apple Health (all apps and watches). The higher of the two sources wins.
  Future<void> syncHealth() async {
    if (!healthOn) return;
    try {
      await _health.configure();
      final now = DateTime.now();
      final s = await _health.getTotalStepsInInterval(DateTime(now.year, now.month, now.day), now);
      if (s > (today.value ?? 0)) { today.value = s; _source = defaultTargetPlatform == TargetPlatform.iOS ? 'APPLE_HEALTH' : 'HEALTH_CONNECT'; }
    } catch (_) {}
  }

  set goal(int g) { if (g > 0) _goal = g; }

  /// Home-screen widget (6.10).
  Future<void> widget() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    final steps = today.value ?? 0;
    try {
      await HomeWidget.saveWidgetData<String>('steps', steps.toString());
      await HomeWidget.saveWidgetData<int>('stepsPct', (steps * 100 ~/ (_goal == 0 ? 1 : _goal)).clamp(0, 100));
      await HomeWidget.saveWidgetData<String>('stepsGoalLine', 'Goal $_goal');
      await HomeWidget.updateWidget(qualifiedAndroidName: 'app.dayscore.dayscore.StepsWidget');
    } catch (_) {}
  }
}
