// iOS Live Activity for the open item with the nearest deadline (PRD E.2d point 2). An ordinary iOS notification cannot
// tick, so the Lock Screen card counts down instead. Android already has the chronometer notification, so this does
// nothing there. The Swift side is ios/Runner/AppDelegate.swift and the widget in ios/LiveTask.
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'i18n.dart';

class LiveTask {
  static const _ch = MethodChannel('app.dayscore/live');
  static String _last = '';
  static bool get _ios => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  static DateTime _at(String hm) {
    final p = hm.split(':'), now = DateTime.now();
    return DateTime(now.year, now.month, now.day, int.parse(p[0]), int.parse(p[1]));
  }

  /// [open] is sorted by deadline, [coming] by start time; both are today's items as /loop/today gives them.
  static Future<void> sync(List<Map> open, List<Map> coming, {required String day, required bool on}) async {
    if (!_ios) return;
    if (!on || open.isEmpty) return end();
    final i = open.first;
    final rest = [...open.skip(1), ...coming];
    final next = [for (final x in rest.take(3)) '${x['windowStart']}  ${lx(x['title'])}'];
    final sig = '$day|${i['id']}|${i['deadline']}|${next.join('|')}|${rest.length}';
    if (sig == _last) return;
    _last = sig;
    try {
      await _ch.invokeMethod('sync', {
        'day': day, 'title': lx(i['title']), 'sub': '${i['why'] ?? ''}',
        'start': _at('${i['windowStart']}').millisecondsSinceEpoch, 'end': _at('${i['deadline']}').millisecondsSinceEpoch,
        'next': next, 'more': rest.length > 3 ? rest.length - 3 : 0,
        'lateText': t('Time passed. Open DayScore.', 'সময় পেরিয়েছে। DayScore খুলুন।'),
      });
    } catch (_) {/* no Live Activity on this iPhone: the ordinary reminders still ring */}
  }

  static Future<void> end() async {
    if (!_ios || _last == 'off') return;
    _last = 'off';
    try { await _ch.invokeMethod('end'); } catch (_) {}
  }
}
