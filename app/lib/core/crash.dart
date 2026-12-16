import 'dart:async';
import 'dart:convert';
import 'dart:isolate';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

/// Crash reporting (owner 2026-12-16): every uncaught error on a phone is sent to the server with its stack, the app
/// version, the phone, the screen and the last steps before it. Admins read them in Admin → Crash reports.
/// Reports that cannot be sent (no internet) wait on the phone (at most 10) and go with the next app start.
class Crash {
  Crash._();
  static SharedPreferences? _prefs;
  static String? Function()? token;
  static String Function()? locale;
  static String _route = '';
  static final _crumbs = <String>[];
  static final _sentAt = <String, DateTime>{};
  static Map<String, String>? _device;
  static final _dio = Dio(BaseOptions(baseUrl: apiBase, connectTimeout: const Duration(seconds: 10), receiveTimeout: const Duration(seconds: 15),
      headers: {'x-platform': appPlatform, 'x-app-version': appVersion}, validateStatus: (s) => s != null && s < 500));

  /// Network trouble and missing pictures are not bugs in the app.
  static final _noise = RegExp(r'SocketException|HttpException|Failed host lookup|Connection (closed|reset|refused)|NetworkImageLoadException|ClientException|HandshakeException|TimeoutException|DioException');

  static void install(SharedPreferences prefs) {
    _prefs = prefs;
    final shown = FlutterError.onError;
    FlutterError.onError = (d) {
      shown?.call(d);
      report('FLUTTER', d.exception, d.stack, context: d.context?.toDescription(), library: d.library);
    };
    PlatformDispatcher.instance.onError = (e, s) {
      report('PLATFORM', e, s, fatal: true);
      return true;
    };
    if (!kIsWeb) {
      final port = RawReceivePort((dynamic pair) {
        final l = pair as List;
        report('ISOLATE', l.first ?? 'Isolate error', StackTrace.fromString('${l.last ?? ''}'));
      });
      Isolate.current.addErrorListener(port.sendPort);
    }
    Future.delayed(const Duration(seconds: 8), _flush);
  }

  /// Records where the person is; the last 30 steps go with a report.
  static void crumb(String s) {
    _crumbs.add('${DateTime.now().toIso8601String().substring(11, 19)} $s');
    if (_crumbs.length > 30) _crumbs.removeAt(0);
  }

  static void screen(String route) {
    if (route == _route) return;
    _route = route;
    crumb('open $route');
  }

  static Future<Map<String, String>> _deviceInfo() async {
    if (_device != null) return _device!;
    try {
      final p = DeviceInfoPlugin();
      if (kIsWeb) {
        final w = await p.webBrowserInfo;
        return _device = {'device': w.browserName.name, 'osVersion': w.platform ?? ''};
      }
      if (defaultTargetPlatform == TargetPlatform.android) {
        final a = await p.androidInfo;
        return _device = {'device': '${a.manufacturer} ${a.model}', 'osVersion': 'Android ${a.version.release} (SDK ${a.version.sdkInt})'};
      }
      if (defaultTargetPlatform == TargetPlatform.iOS) {
        final i = await p.iosInfo;
        return _device = {'device': i.utsname.machine, 'osVersion': '${i.systemName} ${i.systemVersion}'};
      }
    } catch (_) {}
    return _device = {'device': '', 'osVersion': ''};
  }

  /// Sends one error. Never throws.
  static Future<void> report(String kind, Object error, StackTrace? stack, {bool fatal = false, String? context, String? library}) async {
    try {
      final message = error.toString();
      if (_noise.hasMatch(message)) return;
      final st = (stack ?? StackTrace.current).toString();
      // The same error again within a minute (a widget rebuilding) is sent once.
      final key = '$kind|${message.length > 120 ? message.substring(0, 120) : message}';
      final last = _sentAt[key];
      if (last != null && DateTime.now().difference(last).inSeconds < 60) return;
      _sentAt[key] = DateTime.now();
      if (kDebugMode) debugPrint('Crash report ($kind): $message');
      final d = await _deviceInfo();
      final body = {
        'kind': kind, 'message': message, 'stack': st, 'fatal': fatal, 'appVersion': '$appVersion+$appBuild', 'build': appBuild, 'platform': appPlatform,
        ...d, 'route': _route, 'locale': locale?.call() ?? '', 'breadcrumbs': List.of(_crumbs),
        'extra': {'context': ?context, 'library': ?library, 'debug': kDebugMode},
      };
      if (!await _send(body)) _queue(body);
    } catch (_) {}
  }

  static Future<bool> _send(Map<String, dynamic> body) async {
    try {
      final tok = token?.call();
      final r = await _dio.post('/crash', data: body, options: Options(headers: {if (tok != null) 'authorization': 'Bearer $tok'}));
      return (r.statusCode ?? 500) < 300 || r.statusCode == 400;
    } catch (_) {
      return false;
    }
  }

  static void _queue(Map<String, dynamic> body) {
    final p = _prefs;
    if (p == null) return;
    final q = p.getStringList('crash_queue') ?? [];
    q.add(jsonEncode(body));
    p.setStringList('crash_queue', q.length > 10 ? q.sublist(q.length - 10) : q);
  }

  static Future<void> _flush() async {
    final p = _prefs;
    final q = p?.getStringList('crash_queue') ?? const [];
    if (p == null || q.isEmpty) return;
    final left = <String>[];
    for (final s in q) {
      if (!await _send((jsonDecode(s) as Map).cast<String, dynamic>())) left.add(s);
    }
    await p.setStringList('crash_queue', left);
  }
}
