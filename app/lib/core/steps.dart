import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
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
    try {
      await api.post('/steps', {'steps': steps, 'source': 'PHONE', 'date': _day(DateTime.now())});
    } catch (_) {}
  }
}
