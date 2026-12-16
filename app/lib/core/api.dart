import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'i18n.dart';

const apiBase = String.fromEnvironment('API_URL', defaultValue: 'https://dayscore-api.gamesyap.com/v1');

/// Sent with every request so the Control Center can target platforms and app versions.
const appVersion = '1.4.6';
const appBuild = '11';
String get appPlatform => kIsWeb ? 'web' : defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';

/// Address of a picture served by the backend (photos and illustrations are not bundled, to keep the app small).
String mediaUrl(String key) => '$apiBase/media/$key';

class ApiError implements Exception {
  ApiError(this.message, {this.status, this.offline = false, this.data});
  final String message;
  final int? status;
  final bool offline;
  final dynamic data;
  @override
  String toString() => message;
}

/// Talks to the DayScore backend. Keeps the sign-in fresh and remembers the last answer of every read so screens still
/// open for a moment without internet. The app is online-only for changes (Phase 2 PRD 20.12): nothing is queued.
class Api {
  Api(this.prefs) {
    dio = Dio(BaseOptions(
      baseUrl: apiBase, connectTimeout: const Duration(seconds: 12), receiveTimeout: const Duration(seconds: 25),
      headers: {'accept': 'application/json', 'x-platform': appPlatform, 'x-app-version': appVersion}, validateStatus: (s) => s != null && s < 500,
    ));
  }
  final SharedPreferences prefs;
  late final Dio dio;
  static const _secure = FlutterSecureStorage();
  String? _access, _refresh;
  /// The person's sign-in token (not a Kid Mode token), for crash reports.
  String? get accessToken => _access;
  Future<bool>? _refreshing;

  /// True while the last request could not reach the server.
  final offline = ValueNotifier<bool>(false);

  /// Number of ticks waiting to be sent.
  final pending = ValueNotifier<int>(0);
  void Function()? onSignedOut;
  /// Called when the server says a feature was switched off, so the app refreshes its feature map.
  void Function()? onFeatureOff;

  bool get hasSession => _refresh != null || _kid != null;

  /// Kid Mode (Phase 3 Part 8): the phone holds only a token scoped to one child; the parent's sign-in is dropped
  /// and comes back only when the parent's PIN ends Kid Mode.
  String? _kid;
  bool get kidMode => _kid != null;
  void Function()? onKidEnded;

  Future<void> enterKid(String token) async {
    await setTokens(null, null);
    _kid = token;
    try { await _secure.write(key: 'kid', value: token); } catch (_) { await prefs.setString('kid_fallback', token); }
  }

  Future<void> leaveKid() async {
    _kid = null;
    try { await _secure.delete(key: 'kid'); } catch (_) {}
    await prefs.remove('kid_fallback');
  }

  /// Raw bytes of a private file (photo proof, voice praise), with the sign-in attached.
  Future<Uint8List> bytes(String path) async {
    final r = await _raw('GET', path, type: ResponseType.bytes);
    if ((r.statusCode ?? 500) >= 300) throw ApiError('Not found', status: r.statusCode);
    return Uint8List.fromList(r.data as List<int>);
  }

  /// Sends a file as the raw request body (profile picture and other photos the server resizes).
  Future<dynamic> postBytes(String path, Uint8List data, String mime) async => _unwrap(await _raw('POST', path, body: data, contentType: mime));

  /// A fresh access token, for links the phone opens itself (for example the money CSV download).
  Future<String?> token() async {
    if (_access == null) await refreshNow();
    return _access;
  }

  Future<void> restore() async {
    try {
      _refresh = await _secure.read(key: 'refresh');
      _kid = await _secure.read(key: 'kid');
    } catch (_) {
      _refresh = prefs.getString('refresh_fallback');
    }
    _kid ??= prefs.getString('kid_fallback');
    pending.value = _queue.length;
  }

  Future<void> setTokens(String? access, String? refresh) async {
    _access = access;
    _refresh = refresh;
    try {
      if (refresh == null) {
        await _secure.delete(key: 'refresh');
      } else {
        await _secure.write(key: 'refresh', value: refresh);
      }
    } catch (_) {
      refresh == null ? await prefs.remove('refresh_fallback') : await prefs.setString('refresh_fallback', refresh);
    }
  }

  Future<bool> _doRefresh() async {
    if (_refresh == null) return false;
    try {
      final r = await dio.post('/auth/refresh', data: {'refreshToken': _refresh});
      if (r.statusCode != null && r.statusCode! < 300 && r.data is Map && r.data['accessToken'] != null) {
        await setTokens(r.data['accessToken'], r.data['refreshToken'] ?? _refresh);
        return true;
      }
      await setTokens(null, null);
      onSignedOut?.call();
      return false;
    } on DioException {
      return false; // offline: keep the session, try again later
    }
  }

  Future<bool> refreshNow() => _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);

  Future<Response<dynamic>> _raw(String method, String path, {Object? body, bool auth = true, ResponseType? type, String? contentType}) async {
    if (_kid != null) {
      final r = await dio.request(path, data: body, options: Options(method: method, responseType: type, contentType: contentType, headers: {if (auth) 'authorization': 'Bearer $_kid'}));
      if (r.statusCode == 401 && auth) onKidEnded?.call();
      return r;
    }
    Future<Response<dynamic>> go() => dio.request(path,
        data: body is Uint8List ? Stream.fromIterable([body]) : body,
        options: Options(method: method, responseType: type, contentType: contentType, headers: {if (auth && _access != null) 'authorization': 'Bearer $_access', if (body is Uint8List) Headers.contentLengthHeader: body.length}));
    if (auth && _access == null && _refresh != null) await refreshNow();
    var r = await go();
    if (r.statusCode == 401 && auth && await refreshNow()) r = await go();
    return r;
  }

  dynamic _unwrap(Response<dynamic> r) {
    final s = r.statusCode ?? 0;
    if (s >= 200 && s < 300) return r.data;
    final d = r.data;
    var msg = d is Map ? d['message'] : null;
    if (msg is List) msg = msg.join('\n');
    if (d is Map && d['code'] == 'FEATURE_OFF') { onFeatureOff?.call(); msg = t('This part is turned off right now.', 'এই অংশটি এখন বন্ধ আছে।'); }
    if (d is Map && d['code'] == 'PREMIUM_REQUIRED') msg = t('This part is in Premium.', 'এই অংশটি প্রিমিয়ামে আছে।');
    throw ApiError((msg ?? 'Something went wrong').toString(), status: s, data: d);
  }

  /// Reads data. Falls back to the last saved answer when the phone is offline.
  Future<dynamic> get(String path, {bool auth = true}) async {
    try {
      final data = _unwrap(await _raw('GET', path, auth: auth));
      _online();
      unawaited(prefs.setString('c:$path', jsonEncode(data)));
      return data;
    } on DioException catch (e) {
      offline.value = true;
      final saved = prefs.getString('c:$path');
      if (saved != null) return jsonDecode(saved);
      throw ApiError(e.message ?? 'No connection', offline: true);
    }
  }

  dynamic cached(String path) {
    final saved = prefs.getString('c:$path');
    return saved == null ? null : jsonDecode(saved);
  }

  /// Sends a change. With [queue] the change is kept and sent again later if the phone is offline.
  Future<dynamic> send(String method, String path, [Object? body, bool queue = false, bool auth = true]) async {
    try {
      final data = _unwrap(await _raw(method, path, body: body, auth: auth));
      _online();
      return data;
    } on DioException catch (e) {
      offline.value = true;
      throw ApiError(e.message ?? 'No connection', offline: true);
    }
  }

  /// M47 E.2b point 8: a tick made without internet is kept on the phone and sent when the connection returns.
  /// Returns null when it was queued.
  Future<dynamic> sendOrQueue(String method, String path, [Object? body]) async {
    try {
      return await send(method, path, body);
    } on ApiError catch (e) {
      if (!e.offline) rethrow;
      _queue = [..._queue, jsonEncode({'m': method, 'p': path, 'b': body})];
      return null;
    }
  }

  /// Picks up ticks a notification button queued while the app was closed, then sends them.
  Future<void> reloadQueue() async {
    await prefs.reload();
    pending.value = _queue.length;
    if (_queue.isNotEmpty) await flush();
  }

  Future<dynamic> post(String path, [Object? body]) => send('POST', path, body);
  Future<dynamic> patch(String path, [Object? body]) => send('PATCH', path, body);
  Future<dynamic> put(String path, [Object? body]) => send('PUT', path, body);
  Future<dynamic> delete(String path) => send('DELETE', path);

  List<String> get _queue => prefs.getStringList('queue') ?? const [];
  set _queue(List<String> v) {
    prefs.setStringList('queue', v);
    pending.value = v.length;
  }

  void _online() {
    if (offline.value) offline.value = false;
    if (_queue.isNotEmpty) unawaited(flush());
  }

  bool _flushing = false;

  /// Sends the saved offline changes in order. Stops at the first one that still cannot be sent.
  Future<void> flush() async {
    if (_flushing) return;
    _flushing = true;
    try {
      while (_queue.isNotEmpty) {
        final item = jsonDecode(_queue.first) as Map;
        try {
          await _raw(item['m'], item['p'], body: item['b']);
        } on DioException {
          offline.value = true;
          break;
        }
        _queue = _queue.sublist(1);
      }
    } finally {
      _flushing = false;
    }
  }

  /// Companion chat. Yields `{delta}` pieces while the reply is written, then `{done, left, limit}`.
  /// Yields `{limitReached: true}` when today's messages are used up.
  Stream<Map<String, dynamic>> chat(String text) async* {
    final r = await _raw('POST', '/companion/chat', body: {'text': text}, type: ResponseType.stream);
    final body = r.data as ResponseBody;
    if (r.statusCode == 429) {
      final raw = await utf8.decodeStream(body.stream);
      yield {'limitReached': true, ...(jsonDecode(raw) as Map).cast<String, dynamic>()};
      return;
    }
    if ((r.statusCode ?? 500) >= 300) throw ApiError('Could not send', status: r.statusCode);
    var buf = '';
    await for (final chunk in body.stream.cast<List<int>>().transform(utf8.decoder)) {
      buf += chunk;
      while (true) {
        final i = buf.indexOf('\n\n');
        if (i < 0) break;
        final line = buf.substring(0, i).trim();
        buf = buf.substring(i + 2);
        if (line.startsWith('data:')) yield (jsonDecode(line.substring(5).trim()) as Map).cast<String, dynamic>();
      }
    }
  }
}
