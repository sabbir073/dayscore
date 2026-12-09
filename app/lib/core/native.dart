import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

import 'i18n.dart';

/// Voice-first mode (Phase 3 M36): reads text aloud with the phone's speech engine in the app language.
class Voice {
  static final _tts = FlutterTts();
  static bool on = false;
  static String? _lang;
  static Future<void> speak(String text, {bool force = false}) async {
    if ((!on && !force) || text.trim().isEmpty) return;
    try {
      final want = switch (Lang.code) { 'bn' => 'bn-BD', 'hi' => 'hi-IN', 'ur' => 'ur-PK', _ => 'en-US' };
      if (_lang != want) { _lang = want; await _tts.setLanguage(want); }
      await _tts.stop();
      await _tts.speak(text);
    } catch (_) {}
  }
  static Future<void> stop() async { try { await _tts.stop(); } catch (_) {} }
}

/// Apple Health, read-only (iPhone only): steps per day and nights of sleep.
class AppleHealth {
  static const _ch = MethodChannel('app.dayscore/health');
  static bool get supported => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
  static Future<bool> authorize() async {
    if (!supported) return false;
    try { return await _ch.invokeMethod<bool>('authorize') ?? false; } catch (_) { return false; }
  }
  static Future<List<Map>> steps({int days = 7}) => _list('steps', days);
  static Future<List<Map>> sleep({int days = 7}) => _list('sleep', days);
  static Future<List<Map>> _list(String m, int days) async {
    if (!supported) return const [];
    try { return ((await _ch.invokeMethod<List>(m, {'days': days})) ?? const []).cast<Map>(); } catch (_) { return const []; }
  }
}
