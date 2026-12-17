// Server push backup (Master Part E.2b point 4). The phone's own schedule stays the main path for reminders; push is
// the backup when that schedule has gone stale. Firebase is started only when the admin has saved the push keys
// (Admin → Integrations → Push): the app gets the public start values from the server, so no rebuild is needed and,
// with no keys, no Firebase code runs at all.
import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'api.dart';

class PushBackup {
  static bool _started = false;
  static bool get _android => defaultTargetPlatform == TargetPlatform.android;
  static bool get _ios => defaultTargetPlatform == TargetPlatform.iOS;
  static bool get on => _started;
  static StreamSubscription<String>? _sub;
  static StreamSubscription<RemoteMessage>? _fg;
  /// Shows a push that arrives while the app is open (set by Boot; uses the app's own notification channels).
  static Future<void> Function(String title, String body, String? link)? onForeground;

  /// Called once after sign-in. Never throws: push is a backup and must not get in the way of the app starting.
  static Future<void> start(Api api) async {
    if (kIsWeb || _started || !(_android || _ios)) return;
    _started = true;
    try {
      final c = await api.get('/loop/push/config') as Map;
      if (c['ready'] != true) { _started = false; return; }
      final appId = _ios ? c['iosAppId'] as String? : c['appId'] as String?;
      if (appId == null || appId.isEmpty) return;
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp(options: FirebaseOptions(apiKey: '${c['apiKey']}', appId: appId, messagingSenderId: '${c['senderId']}', projectId: '${c['projectId']}'));
      }
      final fm = FirebaseMessaging.instance;
      // The app's own explainer already asked for notifications; this does not show a second dialog on Android.
      final token = await fm.getToken();
      if (token != null) await api.post('/loop/push/token', {'token': token});
      // Android 13+: make sure notifications are allowed (no dialog if the app's explainer already granted it).
      try { await fm.requestPermission(); } catch (_) {}
      await fm.setForegroundNotificationPresentationOptions(alert: true, sound: true);
      // While the app is open Firebase hands the message to the app instead of showing it; show it ourselves.
      _fg ??= FirebaseMessaging.onMessage.listen((m) {
        final n = m.notification;
        if (n != null && !_ios) unawaited(onForeground?.call(n.title ?? 'DayScore', n.body ?? '', m.data['link'] as String?));
      });
      _sub ??= fm.onTokenRefresh.listen((t) { unawaited(api.post('/loop/push/token', {'token': t}).catchError((_) => null)); });
    } catch (_) {
      _started = false;
    }
  }

  /// On sign-out: this phone stops getting the account's reminders.
  static Future<void> stop(Api api) async {
    if (kIsWeb) return;
    try { await api.post('/loop/push/token', {'token': ''}); } catch (_) {}
    try { if (Firebase.apps.isNotEmpty) await FirebaseMessaging.instance.deleteToken(); } catch (_) {}
    _started = false;
  }
}
