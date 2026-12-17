// Phase 4 background pieces: things that run without a screen open.
//  * steps start counting on their own when the app opens and comes back (P0)
//  * prayer alerts with the adhan, per prayer sound / vibrate / silent and an offset (7.1, 7.2)
//  * home-screen widgets and long-press shortcuts (6.10)
//  * the Play install referrer applies an invite code by itself (21.16)
import 'push.dart';
import 'dart:async';
import 'dart:convert';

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
    unawaited(LoopReminders.sync(api, ref.read(prefsProvider)).then((ok) { if (!ok) unawaited(TaskReminders.sync(ref)); }));
    // E.2b point 4: push is the backup path; it starts only when admin has saved the push keys.
    PushBackup.onForeground = PrayerAlerts.showPush;
    unawaited(PushBackup.start(api));
  }

  /// The app came back to the front.
  static Future<void> resumed(WidgetRef ref) async {
    if (!_mobile || !ref.read(authProvider).signedIn) return;
    await ref.read(stepCounterProvider).boot();
    // Ticks made from a notification while the app was closed, then a fresh 48 hours of reminders (M47 E.2b).
    final api = ref.read(apiProvider);
    try { await api.reloadQueue(); } catch (_) {}
    unawaited(LoopReminders.sync(api, ref.read(prefsProvider)));
    loopChanged.value++;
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
      onDidReceiveNotificationResponse: (r) {
        final p = r.payload;
        if (p == null) return;
        if (p.startsWith('{')) { LoopReminders.tapped(r); } else { pendingRoute.value = p; }
      },
      onDidReceiveBackgroundNotificationResponse: loopNotificationAction,
    );
    final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (a != null) {
      for (final c in [
        const AndroidNotificationChannel('prayer_adhan', 'Prayer: adhan', importance: Importance.high, sound: RawResourceAndroidNotificationSound('adhan'), audioAttributesUsage: AudioAttributesUsage.alarm),
        const AndroidNotificationChannel('prayer_adhan_fajr', 'Prayer: short adhan', importance: Importance.high, sound: RawResourceAndroidNotificationSound('adhan_fajr'), audioAttributesUsage: AudioAttributesUsage.alarm),
        const AndroidNotificationChannel('prayer_chime', 'Prayer: soft chime', importance: Importance.high),
        const AndroidNotificationChannel('prayer_vibrate', 'Prayer: vibrate only', importance: Importance.high, playSound: false),
        const AndroidNotificationChannel('task_reminders', 'Task reminders', importance: Importance.high),
        // M47 E.2c: one channel per tier, so a whole tier can be muted in system settings.
        const AndroidNotificationChannel('loop_care', 'ওষুধ ও নামাজ · Medicines and prayers', importance: Importance.high),
        const AndroidNotificationChannel('loop_plan', 'প্ল্যান · Plan', importance: Importance.defaultImportance),
        const AndroidNotificationChannel('loop_nudge', 'উৎসাহ · Nudges', importance: Importance.low),
        const AndroidNotificationChannel('loop_quiet', 'নামাজের কাউন্টডাউন · Prayer countdown', importance: Importance.low, playSound: false, enableVibration: false),
        const AndroidNotificationChannel('prayer_silent', 'Prayer: silent', importance: Importance.low, playSound: false, enableVibration: false),
      ]) { await a.createNotificationChannel(c); }
    }
    _notesReady = true;
  }

  /// A push that arrives while the app is open: Firebase does not show it by itself, so we do.
  static Future<void> showPush(String title, String body, String? link) async {
    await _init();
    await _notes.show(id: DateTime.now().millisecondsSinceEpoch ~/ 1000 % 100000 + 900000, title: title, body: body,
      notificationDetails: const NotificationDetails(android: AndroidNotificationDetails('task_reminders', 'Task reminders', importance: Importance.high, priority: Priority.high),
        iOS: DarwinNotificationDetails(presentAlert: true, presentSound: true)), payload: link ?? '/home');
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


/// Bumped when a tick may have changed the day outside the screen (notification button, app resume); Home listens.
final loopChanged = ValueNotifier<int>(0);

/// A notification button pressed while the app is not in front (M47 E.2d point 3). Runs in its own isolate, so it only
/// writes the tick into the offline queue and clears the item's other notifications; the app sends it on next open.
@pragma('vm:entry-point')
Future<void> loopNotificationAction(NotificationResponse r) async {
  final p = r.payload;
  if (p == null || !p.startsWith('{')) return;
  final m = jsonDecode(p) as Map;
  final items = ((m['items'] as List?) ?? const []).map((e) => '$e').toList();
  final prefs = await SharedPreferences.getInstance();
  await prefs.reload();
  final plugin = FlutterLocalNotificationsPlugin();
  Future<void> clear() async {
    for (final id in ((m['sibs'] as List?) ?? const [])) { await plugin.cancel(id: (id as num).toInt()); }
  }
  Future<void> queue(String path, Map body) async {
    await prefs.setStringList('queue', [...(prefs.getStringList('queue') ?? const []), for (final id in items) jsonEncode({'m': 'POST', 'p': '$path/$id', 'b': body})]);
  }
  switch (r.actionId) {
    case 'done':
      await queue('/loop/done', {'date': m['date'], 'source': 'NOTIFICATION'});
      await clear();
    case 'skip':
      await queue('/loop/skip', {'date': m['date'], 'reason': 'OTHER'});
      await clear();
    case 'snooze':
      // ১০ মিনিট পরে: the next reminder moves, never the deadline.
      tzdata.initializeTimeZones();
      await plugin.zonedSchedule(
        id: (m['nid'] as num).toInt() + 7, scheduledDate: tz.TZDateTime.now(tz.UTC).add(const Duration(minutes: 10)),
        notificationDetails: LoopReminders.details('${m['title'] ?? ''}', (m['tier'] as num?)?.toInt() ?? 2, null, null, true),
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle, title: '${m['title'] ?? ''}', body: '${m['body'] ?? ''}', payload: p,
      );
  }
}

/// M47 E.2b: the server's next 48 hours of reminders, kept on the phone so medicines and prayers ring without internet.
class LoopReminders {
  static const _key = 'loop.nids';
  static const _times = 'loop.times', _lateCount = 'loop.lateCount', _lateAt = 'loop.lateAt', _guideSeen = 'loop.batteryGuideSeen';

  /// E.2b point 6: the battery guide is due once reminders were late twice, and only until the person has opened it.
  static bool guideDue(SharedPreferences prefs) => (prefs.getInt(_lateCount) ?? 0) >= 2 && prefs.getBool(_guideSeen) != true;
  static Future<void> guideSeen(SharedPreferences prefs) => prefs.setBool(_guideSeen, true);

  /// A reminder whose time passed more than ten minutes ago but is still waiting in the phone's alarm list did not
  /// ring on time (battery saver or a brand's app killer held it). Counted at most once an hour.
  static Future<void> _noteLate(SharedPreferences prefs) async {
    final times = prefs.getStringList(_times) ?? const <String>[];
    if (times.isEmpty || !_android) return;
    final now = DateTime.now().millisecondsSinceEpoch;
    if (now - (prefs.getInt(_lateAt) ?? 0) < 3600000) return;
    final waiting = {for (final p in await _notes.pendingNotificationRequests()) p.id};
    final late = times.any((s) {
      final parts = s.split('|');
      final id = int.tryParse(parts.first), at = int.tryParse(parts.last);
      return id != null && at != null && waiting.contains(id) && now - at > 600000 && now - at < 43200000;
    });
    if (!late) return;
    await prefs.setInt(_lateAt, now);
    await prefs.setInt(_lateCount, (prefs.getInt(_lateCount) ?? 0) + 1);
  }

  static NotificationDetails details(String title, int tier, DateTime? at, DateTime? until, bool actions) {
    final channel = tier <= 1 ? 'loop_care' : tier == 2 ? 'loop_plan' : 'loop_nudge';
    return NotificationDetails(
      android: AndroidNotificationDetails(
        channel, channel, importance: tier <= 1 ? Importance.high : tier == 2 ? Importance.defaultImportance : Importance.low,
        priority: tier <= 1 ? Priority.high : Priority.defaultPriority, category: AndroidNotificationCategory.reminder, groupKey: 'dayscore.loop',
        // E.2d point 2: the time field counts down to the deadline, and the notification leaves when the window closes.
        usesChronometer: until != null, chronometerCountDown: until != null, when: until?.millisecondsSinceEpoch,
        timeoutAfter: at != null && until != null && until.isAfter(at) ? until.difference(at).inMilliseconds : null,
        actions: !actions ? null : [
          AndroidNotificationAction('done', t('Done', 'হয়ে গেছে'), cancelNotification: true),
          AndroidNotificationAction('snooze', t('In 10 minutes', '১০ মিনিট পরে'), cancelNotification: true),
          AndroidNotificationAction('skip', t('Not today', 'আজ না'), cancelNotification: true),
        ],
      ),
      iOS: DarwinNotificationDetails(presentSound: tier <= 2, interruptionLevel: tier <= 1 ? InterruptionLevel.timeSensitive : InterruptionLevel.active),
    );
  }

  /// ১০ মিনিট পরে from a Home card: one more reminder in ten minutes; the deadline does not move.
  static Future<void> snooze(String id, String title, String date, int tier, String? deadline) async {
    if (!_mobile) return;
    await PrayerAlerts._init();
    final at = DateTime.now().add(const Duration(minutes: 10));
    final hm = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(deadline ?? '');
    final until = hm == null ? null : DateTime(at.year, at.month, at.day, int.parse(hm.group(1)!), int.parse(hm.group(2)!));
    final nid = 8000 + (id.hashCode.abs() % 900);
    await _notes.zonedSchedule(
      id: nid, scheduledDate: tz.TZDateTime.from(at, tz.local), notificationDetails: details(title, tier, at, until != null && until.isAfter(at) ? until : null, true),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle, title: title, body: t('Still to do', 'এখনো বাকি আছে'),
      payload: jsonEncode({'items': [id], 'date': date, 'nid': nid, 'tier': tier, 'title': title, 'body': t('Still to do', 'এখনো বাকি আছে'), 'sibs': [nid]}),
    );
  }

  /// A tap on the notification body opens Home, where the live card is.
  static void tapped(NotificationResponse r) {
    if (r.actionId != null && r.actionId!.isNotEmpty) { unawaited(loopNotificationAction(r).then((_) => loopChanged.value++)); return; }
    pendingRoute.value = '/home';
  }

  /// Downloads and schedules. Returns false when this server has no loop (older server) so the old reminders stay.
  static Future<bool> sync(Api api, SharedPreferences prefs) async {
    if (!_mobile) return true;
    Map r;
    try {
      r = await api.get('/loop/reminders') as Map;
    } on ApiError catch (e) {
      return e.offline; // offline: what is scheduled stays; no loop on the server: fall back
    } catch (_) {
      return false;
    }
    await PrayerAlerts._init();
    try { await _noteLate(prefs); } catch (_) {/* counting late reminders must never stop a sync */}
    for (final id in prefs.getStringList(_key) ?? const <String>[]) { await _notes.cancel(id: int.parse(id)); }
    for (var i = 1000; i < 1200; i++) { await _notes.cancel(id: i); } // the old 15-minute task reminders
    final a = _notes.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    final exact = a != null && (await a.canScheduleExactNotifications()) == true;
    var list = ((r['reminders'] as List?) ?? const []).cast<Map>();
    // Prayer adhan alerts already ring from PrayerAlerts; the loop adds the countdown card but not a second sound.
    // iOS keeps the soonest 64 per app (E.2b point 7): care items first, then the rest, 28 in all.
    if (!_android) {
      list = [...list.where((x) => x['critical'] == true), ...list.where((x) => x['critical'] != true)].take(28).toList();
    }
    final now = DateTime.now();
    DateTime? at(Map x, String k) {
      final hm = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch('${x[k] ?? ''}');
      final d = DateTime.tryParse('${x['date']}');
      return hm == null || d == null ? null : DateTime(d.year, d.month, d.day, int.parse(hm.group(1)!), int.parse(hm.group(2)!));
    }
    // Every notification of one item, so pressing "done" on one clears the rest.
    final sibs = <String, List<int>>{};
    for (final x in list) { for (final id in (x['items'] as List? ?? const [])) { (sibs['${x['date']}|$id'] ??= []).add((x['nid'] as num).toInt()); } }
    final ids = <String>[];
    final times = <String>[];
    for (var i = 0; i < list.length; i++) {
      final x = list[i];
      final when = at(x, 'at');
      if (when == null || !when.isAfter(now)) continue;
      final items = (x['items'] as List? ?? const []).map((e) => '$e').toList();
      final nid = (x['nid'] as num).toInt();
      final tier = (x['tier'] as num?)?.toInt() ?? 2;
      final live = x['kind'] == 'MAIN' || x['kind'] == 'REPEAT';
      // A repeat replaces the one before it: each lives until the next notification of the same item, the last until the deadline.
      DateTime? until = live ? at(x, 'deadline') : null;
      if (live && items.length == 1) {
        final next = list.skip(i + 1).firstWhere((y) => y['date'] == x['date'] && (y['items'] as List? ?? const []).contains(items.first), orElse: () => const {});
        final nextAt = next.isEmpty ? null : at(next, 'at');
        if (nextAt != null && until != null && nextAt.isBefore(until)) {
          await _schedule(nid, when, details('${x['title']}', tier, when, until, true).android!, until, nextAt, x, items, sibs, tier <= 1 && exact, tier);
          ids.add('$nid'); times.add('$nid|${when.millisecondsSinceEpoch}');
          continue;
        }
      }
      await _schedule(nid, when, details('${x['title']}', tier, when, until, live && items.isNotEmpty).android!, until, until, x, items, sibs, tier <= 1 && exact, tier);
      ids.add('$nid'); times.add('$nid|${when.millisecondsSinceEpoch}');
    }
    await prefs.setStringList(_key, ids);
    await prefs.setStringList(_times, times);
    try { await api.post('/loop/synced', {'at': DateTime.now().toUtc().toIso8601String()}); } catch (_) {}
    return true;
  }

  static Future<void> _schedule(int nid, DateTime when, AndroidNotificationDetails base, DateTime? countTo, DateTime? leaveAt, Map x, List<String> items, Map<String, List<int>> sibs, bool exact, int tier) async {
    final android = AndroidNotificationDetails(
      x['quiet'] == true ? 'loop_quiet' : base.channelId, x['quiet'] == true ? 'loop_quiet' : base.channelName, importance: x['quiet'] == true ? Importance.low : base.importance, priority: base.priority, category: base.category, groupKey: base.groupKey,
      usesChronometer: countTo != null, chronometerCountDown: countTo != null, when: countTo?.millisecondsSinceEpoch,
      timeoutAfter: leaveAt != null && leaveAt.isAfter(when) ? leaveAt.difference(when).inMilliseconds : null, actions: base.actions,
      onlyAlertOnce: x['kind'] == 'REPEAT' && tier > 1,
    );
    final payload = jsonEncode({'items': items, 'date': x['date'], 'nid': nid, 'tier': tier, 'title': x['title'], 'body': x['body'],
      'sibs': {for (final id in items) ...(sibs['${x['date']}|$id'] ?? const <int>[])}.toList()});
    await _notes.zonedSchedule(
      id: nid, scheduledDate: tz.TZDateTime.from(when, tz.local),
      notificationDetails: NotificationDetails(android: android, iOS: DarwinNotificationDetails(presentSound: tier <= 2, interruptionLevel: tier <= 1 ? InterruptionLevel.timeSensitive : InterruptionLevel.active)),
      // E.2b point 5: exact only when the person granted it; otherwise inexact, allowed while idle.
      androidScheduleMode: exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
      title: '${x['title'] ?? ''}', body: '${x['body'] ?? ''}', payload: payload,
    );
  }
}
