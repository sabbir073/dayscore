// Phase 4 background pieces: things that run without a screen open.
//  * steps start counting on their own when the app opens and comes back (P0)
//  * prayer alerts with the adhan, per prayer sound / vibrate / silent and an offset (7.1, 7.2)
//  * home-screen widgets and long-press shortcuts (6.10)
//  * the Play install referrer applies an invite code by itself (21.16)
import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:home_widget/home_widget.dart';
import 'package:quick_actions/quick_actions.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../screens/faith.dart' show prayerTimes;
import '../screens/tasks.dart' show TaskReminders;
import 'api.dart';
import 'i18n.dart';
import 'state.dart';
import 'steps.dart';

final _notes = FlutterLocalNotificationsPlugin();
bool _notesReady = false;
const _referrer = MethodChannel('app.dayscore/referrer');
bool get _android => !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
bool get _mobile => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);

/// A route the app should open (from a widget, a shortcut or a tapped prayer alert). The router listens to it.
final pendingRoute = ValueNotifier<String?>(null);

class Boot {
  static bool _started = false;

  /// After sign-in (and onboarding): everything that should simply work without the person opening a screen.
  static Future<void> signedIn(WidgetRef ref) async {
    if (!_mobile) return;
    final api = ref.read(apiProvider);
    unawaited(ref.read(stepCounterProvider).boot());
    if (_started) return;
    _started = true;
    unawaited(_shortcuts());
    unawaited(_widgetClicks());
    unawaited(applyReferrer(api, ref.read(prefsProvider)));
    unawaited(PrayerAlerts.schedule(ref).catchError((_) {}));
    unawaited(TaskReminders.sync(ref));
  }

  /// The app came back to the front.
  static Future<void> resumed(WidgetRef ref) async {
    if (!_mobile || !ref.read(authProvider).signedIn) return;
    await ref.read(stepCounterProvider).boot();
  }

  static Future<void> _shortcuts() async {
    const qa = QuickActions();
    await qa.initialize((type) => pendingRoute.value = switch (type) { 'steps' => '/steps', 'workout' => '/fitness/session', 'qibla' => '/qibla', 'quran' => '/quran', _ => '/home' });
    await qa.setShortcutItems([
      ShortcutItem(type: 'steps', localizedTitle: t('Steps today', 'আজকের স্টেপ')),
      ShortcutItem(type: 'workout', localizedTitle: t('Start workout', 'ব্যায়াম শুরু')),
      ShortcutItem(type: 'quran', localizedTitle: t('Read Qur’an', 'কুরআন পড়ুন')),
      ShortcutItem(type: 'qibla', localizedTitle: t('Qibla', 'কিবলা')),
    ]);
  }

  static Future<void> _widgetClicks() async {
    if (!_android) return;
    void go(Uri? u) { if (u != null) pendingRoute.value = u.host == 'steps' ? '/steps' : '/home'; }
    go(await HomeWidget.initiallyLaunchedFromHomeWidget());
    HomeWidget.widgetClicked.listen(go);
  }
}

/// Writes today's score to the home-screen widget. Called whenever Home loads.
Future<void> updateScoreWidget(Map home) async {
  if (!_android) return;
  try {
    final score = num0(home['score']).toInt();
    await HomeWidget.saveWidgetData<String>('score', '$score');
    await HomeWidget.saveWidgetData<int>('scorePct', score.clamp(0, 100));
    await HomeWidget.saveWidgetData<String>('scoreLabel', t('Today’s score', 'আজকের স্কোর'));
    await HomeWidget.saveWidgetData<String>('tasksLine', t('${home['done']} of ${home['total']} done', '${n(home['done'])}/${n(home['total'])} সম্পন্ন'));
    await HomeWidget.saveWidgetData<String>('stepsLabel', t('Steps today', 'আজকের স্টেপ'));
    await HomeWidget.updateWidget(qualifiedAndroidName: 'app.dayscore.dayscore.ScoreWidget');
  } catch (_) {}
}


/// 21.16: the Play Store passes "code=XXXX" from the invite link. It is read once, kept, and redeemed after sign-in.
Future<void> applyReferrer(Api api, SharedPreferences prefs) async {
  if (!_android) return;
  try {
    var code = prefs.getString('ref_code');
    if (code == null && prefs.getBool('ref_read') != true) {
      final raw = await _referrer.invokeMethod<String>('get');
      prefs.setBool('ref_read', true);
      code = raw == null ? null : Uri.splitQueryString(raw)['code'];
      if (code != null && code.isNotEmpty) prefs.setString('ref_code', code);
      if (code != null) unawaited(api.post('/share/events', {'code': code, 'event': 'INSTALL', 'channel': 'PLAY'}).then((_) {}, onError: (_) {}));
    }
    if (code == null || prefs.getBool('ref_done') == true) return;
    await api.post('/invite/redeem', {'code': code, 'source': 'REFERRER'});
    prefs.setBool('ref_done', true);
  } catch (_) {}
}

/// 7.1 + 7.2: local prayer alerts for the next 7 days, rescheduled whenever the app opens or settings change.
class PrayerAlerts {
  static const _keys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  static const _names = [('Fajr', 'ফজর'), ('Dhuhr', 'যোহর'), ('Asr', 'আসর'), ('Maghrib', 'মাগরিব'), ('Isha', 'এশা')];

  static Future<void> _init() async {
    if (_notesReady) return;
    tzdata.initializeTimeZones();
    try { tz.setLocalLocation(tz.getLocation((await FlutterTimezone.getLocalTimezone()).identifier)); } catch (_) { tz.setLocalLocation(tz.getLocation('Asia/Dhaka')); }
    await _notes.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher'), iOS: DarwinInitializationSettings(requestAlertPermission: false, requestSoundPermission: false, requestBadgePermission: false)),
      onDidReceiveNotificationResponse: (r) { if (r.payload != null) pendingRoute.value = r.payload; },
    );
    final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (a != null) {
      for (final c in [
        const AndroidNotificationChannel('prayer_adhan', 'Prayer: adhan', importance: Importance.high, sound: RawResourceAndroidNotificationSound('adhan'), audioAttributesUsage: AudioAttributesUsage.alarm),
        const AndroidNotificationChannel('prayer_adhan_fajr', 'Prayer: short adhan', importance: Importance.high, sound: RawResourceAndroidNotificationSound('adhan_fajr'), audioAttributesUsage: AudioAttributesUsage.alarm),
        const AndroidNotificationChannel('prayer_chime', 'Prayer: soft chime', importance: Importance.high),
        const AndroidNotificationChannel('prayer_vibrate', 'Prayer: vibrate only', importance: Importance.high, playSound: false),
        const AndroidNotificationChannel('task_reminders', 'Task reminders', importance: Importance.high),
        const AndroidNotificationChannel('prayer_silent', 'Prayer: silent', importance: Importance.low, playSound: false, enableVibration: false),
      ]) { await a.createNotificationChannel(c); }
    }
    _notesReady = true;
  }

  /// Asks for notification permission (Android 13+ / iOS) and for exact alarms (so the adhan is on time).
  static Future<void> ask() async {
    await _init();
    final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await a?.requestNotificationsPermission();
    if (a != null && (await a.canScheduleExactNotifications()) != true) await a.requestExactAlarmsPermission();
    await _notes.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>()?.requestPermissions(alert: true, sound: true, badge: false);
  }

  static Future<void> schedule(WidgetRef ref) async {
    if (!_mobile) return;
    final api = ref.read(apiProvider);
    final faith = await api.get('/faith/today') as Map;
    if (faith['layout'] != 'PRAYER_TIMES') return; // not a Muslim profile: no prayer alerts
    final alerts = await api.get('/me/prayer-alerts') as Map;
    final settings = (ref.read(authProvider).user?['profile']?['settings'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{};
    final off = ((settings['prayerRemindersOff'] as List?) ?? const []).map((e) => '$e'.toLowerCase()).toSet();
    await _init();
    for (var i = 101; i <= 135; i++) { await _notes.cancel(id: i); }
    final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    final exact = a == null || (await a.canScheduleExactNotifications()) == true;
    final cfg = faith['prayer'] as Map;
    final now = DateTime.now();
    var id = 100;
    for (var d = 0; d < 7; d++) {
      final times = prayerTimes(cfg, settings, now.add(Duration(days: d)));
      for (var i = 0; i < 5; i++) {
        final k = _keys[i];
        final p = (alerts['prayers'] as Map)[k] as Map? ?? const {};
        final at = times[i].add(Duration(minutes: num0(p['offset']).toInt()));
        id++;
        if (off.contains(k) || at.isBefore(now)) continue;
        final mode = '${p['mode'] ?? 'SOUND'}';
        final sound = '${p['sound'] ?? 'adhan'}';
        final channel = mode == 'SILENT' ? 'prayer_silent' : mode == 'VIBRATE' ? 'prayer_vibrate' : sound == 'adhan_fajr' ? 'prayer_adhan_fajr' : sound == 'chime' ? 'prayer_chime' : 'prayer_adhan';
        final (en, bn) = _names[i];
        final details = NotificationDetails(
          android: AndroidNotificationDetails(channel, channel, importance: mode == 'SILENT' ? Importance.low : Importance.high, priority: Priority.high, category: AndroidNotificationCategory.reminder),
          iOS: DarwinNotificationDetails(presentSound: mode == 'SOUND', sound: mode == 'SOUND' && sound != 'chime' ? '$sound.caf' : null),
        );
        final shift = num0(p['offset']).toInt();
        await _notes.zonedSchedule(
          id: id, scheduledDate: tz.TZDateTime.from(at, tz.local), notificationDetails: details,
          androidScheduleMode: exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
          title: t('$en prayer', '$bn নামাজ'),
          body: shift < 0 ? t('In ${-shift} minutes', '${n(-shift)} মিনিট পরে') : t('It is time for $en. Tap to answer the adhan.', '$bn-এর সময় হয়েছে। আযানের জবাব দিতে ট্যাপ করুন।'),
          payload: alerts['adhanAnswer'] == false ? '/faith' : '/play/azan-answer',
        );
      }
    }
  }
}

/// Task reminders, 15 minutes before each timed task, for today and tomorrow. Ids 1000-1199 belong to tasks.
Future<void> scheduleTaskReminders(List<({String id, String title, String time, String rrule, String start})> tasks) async {
  if (!_mobile) return;
  await PrayerAlerts._init();
  for (var i = 1000; i < 1200; i++) { await _notes.cancel(id: i); }
  final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
  final exact = a == null || (await a.canScheduleExactNotifications()) == true;
  const codes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  final now = DateTime.now();
  var id = 1000;
  for (var d = 0; d < 2 && id < 1200; d++) {
    final day = DateTime(now.year, now.month, now.day).add(Duration(days: d));
    for (final x in tasks) {
      if (id >= 1200) break;
      final hm = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(x.time);
      if (hm == null) continue;
      final start = DateTime.tryParse(x.start);
      if (start != null && day.isBefore(DateTime(start.year, start.month, start.day))) continue;
      if (x.rrule.startsWith('FREQ=ONCE') && start != null && !(start.year == day.year && start.month == day.month && start.day == day.day)) continue;
      final by = RegExp(r'BYDAY=([A-Z,]+)').firstMatch(x.rrule);
      if (by != null && !by.group(1)!.split(',').contains(codes[day.weekday - 1])) continue;
      final at = day.add(Duration(hours: int.parse(hm.group(1)!), minutes: int.parse(hm.group(2)!))).subtract(const Duration(minutes: 15));
      if (at.isBefore(now)) continue;
      await _notes.zonedSchedule(
        id: id++, scheduledDate: tz.TZDateTime.from(at, tz.local),
        notificationDetails: const NotificationDetails(
          android: AndroidNotificationDetails('task_reminders', 'Task reminders', importance: Importance.high, priority: Priority.high, category: AndroidNotificationCategory.reminder),
          iOS: DarwinNotificationDetails(presentSound: true),
        ),
        androidScheduleMode: exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
        title: x.title,
        body: t('Starts in 15 minutes', '১৫ মিনিট পরে শুরু'),
        payload: '/task/${x.id}',
      );
    }
  }
}

/// Figma 39 "remind me every 2 hours": daily drink-water nudges at 8, 10 … 22 (ids 1200–1207).
Future<void> scheduleWaterReminders(bool on) async {
  if (!_mobile) return;
  await PrayerAlerts._init();
  for (var i = 1200; i < 1208; i++) { await _notes.cancel(id: i); }
  if (!on) return;
  final now = DateTime.now();
  for (var k = 0; k < 8; k++) {
    var at = DateTime(now.year, now.month, now.day, 8 + k * 2);
    if (at.isBefore(now)) at = at.add(const Duration(days: 1));
    await _notes.zonedSchedule(
      id: 1200 + k, scheduledDate: tz.TZDateTime.from(at, tz.local),
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails('water_reminders', 'Water reminders', importance: Importance.defaultImportance, category: AndroidNotificationCategory.reminder),
        iOS: DarwinNotificationDetails(presentSound: true),
      ),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      matchDateTimeComponents: DateTimeComponents.time,
      title: t('Time for a glass of water', 'এক গ্লাস পানি খাওয়ার সময়'),
      body: t('A small sip keeps you going.', 'অল্প একটু পানি, শরীর থাকবে চাঙা।'),
      payload: '/water',
    );
  }
}

/// One daily local nudge at `hm` ("HH:mm"); `hm == null` cancels it. Ids 1210–1219 are for these.
Future<void> scheduleDailyNudge(int id, String? hm, String title, String body, String payload) async {
  if (!_mobile) return;
  await PrayerAlerts._init();
  await _notes.cancel(id: id);
  final m = hm == null ? null : RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(hm);
  if (m == null) return;
  final now = DateTime.now();
  var at = DateTime(now.year, now.month, now.day, int.parse(m.group(1)!), int.parse(m.group(2)!));
  if (at.isBefore(now)) at = at.add(const Duration(days: 1));
  await _notes.zonedSchedule(
    id: id, scheduledDate: tz.TZDateTime.from(at, tz.local),
    notificationDetails: const NotificationDetails(
      android: AndroidNotificationDetails('daily_nudges', 'Daily nudges', importance: Importance.defaultImportance, category: AndroidNotificationCategory.reminder),
      iOS: DarwinNotificationDetails(presentSound: true),
    ),
    androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
    matchDateTimeComponents: DateTimeComponents.time,
    title: title, body: body, payload: payload,
  );
}
