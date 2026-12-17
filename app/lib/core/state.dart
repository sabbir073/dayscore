import 'live.dart';
import 'push.dart';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'store.dart';
import 'i18n.dart';
import 'theme.dart';

final prefsProvider = Provider<SharedPreferences>((_) => throw UnimplementedError());
final apiProvider = Provider<Api>((ref) => Api(ref.watch(prefsProvider)));

// ---- Language and theme ------------------------------------------------------------------------------------------

class Settings {
  const Settings(this.locale, this.mode);
  final String locale;
  final ThemeMode mode;
}

class SettingsCtl extends Notifier<Settings> {
  @override
  Settings build() {
    final p = ref.watch(prefsProvider);
    final s = Settings(p.getString('locale') ?? 'bn', ThemeMode.values[p.getInt('theme') ?? 0]);
    Lang.code = s.locale;
    _dict(s.locale);
    if (Lang.other) Future.microtask(() => _fetch(s.locale));
    return s;
  }

  /// Saved translations for hi/ur (and any later admin-added language).
  void _dict(String code) {
    if (code == 'bn' || code == 'en') { Lang.load(const {}); return; }
    try { Lang.load((jsonDecode(ref.read(prefsProvider).getString('i18n.$code') ?? '{}') as Map).cast<String, String>()); } catch (_) { Lang.load(const {}); }
  }

  Future<void> _fetch(String code) async {
    try {
      final r = await ref.read(apiProvider).send('GET', '/i18n/$code', null, false, false) as Map;
      final strings = (r['strings'] as Map? ?? const {}).map((k, v) => MapEntry('$k', '$v'));
      ref.read(prefsProvider).setString('i18n.$code', jsonEncode(strings));
      if (Lang.code == code) { Lang.load(strings); state = Settings(code, state.mode); }
    } catch (_) {}
  }

  void setLocale(String code, {bool sync = true}) {
    Lang.code = code;
    _dict(code);
    ref.read(prefsProvider).setString('locale', code);
    state = Settings(code, state.mode);
    if (Lang.other) _fetch(code);
    if (sync && ref.read(authProvider).signedIn) ref.read(apiProvider).patch('/me', {'locale': code}).ignore();
  }

  void setMode(ThemeMode m) {
    ref.read(prefsProvider).setInt('theme', m.index);
    state = Settings(state.locale, m);
  }
}

final settingsProvider = NotifierProvider<SettingsCtl, Settings>(SettingsCtl.new);

// ---- Sign-in ------------------------------------------------------------------------------------------------------

class Auth {
  const Auth({this.ready = false, this.user, this.onboarded = false, this.guestStep = 0, this.kid});
  final bool ready;
  /// Set while this phone is in Kid Mode: `{id, name}` of the child.
  final Map<String, dynamic>? kid;
  final Map<String, dynamic>? user;
  final bool onboarded;
  final int guestStep;
  bool get signedIn => user != null;
  String get name => (user?['nickname'] ?? user?['name'] ?? '').toString();
  String get firstName => name.split(' ').first;
  bool get premium => user?['plan'] == 'PREMIUM' || (DateTime.tryParse('${user?['premiumUntil']}')?.isAfter(DateTime.now()) ?? false);
}

class AuthCtl extends Notifier<Auth> {
  Api get _api => ref.read(apiProvider);

  @override
  Auth build() {
    ref.read(apiProvider).onSignedOut = () { sessionExpired = true; state = const Auth(ready: true); };
    ref.read(apiProvider).onKidEnded = () async { await _api.leaveKid(); state = const Auth(ready: true); };
    return const Auth();
  }

  /// Runs once at start: picks up the saved session, if there is one.
  Future<void> start() async {
    await _api.restore();
    if (_api.kidMode) {
      try {
        final k = (await _api.get('/kid') as Map).cast<String, dynamic>();
        state = Auth(ready: true, kid: (k['child'] as Map).cast<String, dynamic>());
      } catch (e) {
        // Offline: stay locked in Kid Mode with the last saved view.
        final saved = _api.cached('/kid');
        if (saved != null) { state = Auth(ready: true, kid: ((saved as Map)['child'] as Map).cast<String, dynamic>()); } else { await _api.leaveKid(); state = const Auth(ready: true); }
      }
      return;
    }
    // Local screenshot builds only: --dart-define=AUTO_SIGNIN=email:password signs in at start (empty in store builds).
    const auto = String.fromEnvironment('AUTO_SIGNIN');
    if (!_api.hasSession && auto.contains(':')) {
      try { await signIn(auto.split(':').first, auto.split(':').skip(1).join(':')); return; } catch (_) {}
    }
    if (!_api.hasSession) {
      state = const Auth(ready: true);
      return;
    }
    try {
      final me = (await _api.get('/me') as Map).cast<String, dynamic>();
      _signedIn(me, me['profile']?['onboardingDone'] == true);
    } catch (_) {
      state = const Auth(ready: true);
    }
  }

  void _signedIn(Map<String, dynamic> user, bool onboarded) {
    final loc = user['locale'];
    final prefs = ref.read(prefsProvider);
    if (loc is String && prefs.getString('locale') == null) ref.read(settingsProvider.notifier).setLocale(loc, sync: false);
    state = Auth(ready: true, user: user, onboarded: onboarded);
    _api.flush();
    StoreBilling.start(_api);
  }

  Map<String, String> get _device => {'platform': kIsWeb ? 'web' : defaultTargetPlatform.name, 'deviceName': kIsWeb ? 'Web browser' : switch (defaultTargetPlatform) { TargetPlatform.android => 'Android phone', TargetPlatform.iOS => 'iPhone', _ => 'This device' }};

  /// Phone code sign-in (Figma 03-04). Returns the development code when the server shows it.
  Future<String?> phoneStart(String phone) async {
    final r = await _api.send('POST', '/auth/phone/start', {'phone': phone, 'locale': Lang.code}, false, false) as Map;
    return r['devCode'] as String?;
  }

  Future<void> phoneVerify(String phone, String code) async {
    final r = await _api.send('POST', '/auth/phone/verify', {'phone': phone, 'code': code, 'locale': Lang.code, ..._device}, false, false) as Map;
    await _api.setTokens(r['accessToken'], r['refreshToken']);
    _signedIn((r['user'] as Map).cast<String, dynamic>(), r['onboardingDone'] == true);
  }

  Future<void> signIn(String email, String password) async {
    final r = await _api.send('POST', '/auth/login', {'email': email.trim(), 'password': password, ..._device}, false, false) as Map;
    await _api.setTokens(r['accessToken'], r['refreshToken']);
    _signedIn((r['user'] as Map).cast<String, dynamic>(), r['onboardingDone'] == true);
    await refreshMe();
  }

  /// The verification code a development server shows back after sign-up (null on a real server).
  String? devCode;

  Future<void> signUp(String name, String email, String password) async {
    final r = await _api.send('POST', '/auth/register', {'name': name.trim(), 'email': email.trim(), 'password': password, 'locale': Lang.code, ..._device}, false, false) as Map;
    devCode = r['devCode'] as String?;
    await _api.setTokens(r['accessToken'], r['refreshToken']);
    _signedIn((r['user'] as Map).cast<String, dynamic>(), false);
  }

  /// Email verification (redesign): ask for a new code, then confirm it.
  Future<String?> sendEmailCode() async => ((await _api.post('/auth/email/send') as Map)['devCode']) as String?;
  Future<void> verifyEmail(String code) async {
    await _api.post('/auth/email/verify', {'code': code});
    state = Auth(ready: true, user: {...?state.user, 'emailVerified': true}, onboarded: state.onboarded);
  }

  bool _googleReady = false;

  /// Google sign-in: Google gives the app an ID token, the server checks it. Returns false when the person closes Google's sheet.
  Future<bool> googleSignIn() async {
    final g = (await ref.read(configProvider.future))['google'] as Map?;
    if (g == null) throw ApiError(t('Google sign-in is not set up yet.', 'Google সাইন-ইন এখনো চালু হয়নি।'));
    final gs = GoogleSignIn.instance;
    if (!_googleReady) {
      await gs.initialize(serverClientId: g['webClientId'] as String?, clientId: defaultTargetPlatform == TargetPlatform.iOS ? g['iosClientId'] as String? : null);
      _googleReady = true;
    }
    final GoogleSignInAccount acc;
    try {
      acc = await gs.authenticate();
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled || e.code == GoogleSignInExceptionCode.interrupted) return false;
      throw ApiError(t('Google sign-in did not finish. Please try again.', 'Google সাইন-ইন শেষ হয়নি। আবার চেষ্টা করুন।'));
    }
    final r = await _api.send('POST', '/auth/google', {'idToken': acc.authentication.idToken, 'locale': Lang.code, ..._device}, false, false) as Map;
    await _api.setTokens(r['accessToken'], r['refreshToken']);
    _signedIn((r['user'] as Map).cast<String, dynamic>(), r['onboardingDone'] == true);
    return true;
  }

  Future<void> refreshMe() async {
    final me = (await _api.get('/me') as Map).cast<String, dynamic>();
    state = Auth(ready: true, user: me, onboarded: me['profile']?['onboardingDone'] == true);
  }

  Map<String, dynamic>? _afterOnboarding;

  /// Saves the first-run answers. The app still shows the last first-run page until [completeOnboarding].
  Future<void> saveOnboarding(Map<String, dynamic> answers, Map<String, dynamic> settings) async {
    _afterOnboarding = (await _api.post('/me/onboarding', answers) as Map).cast<String, dynamic>();
    await _api.patch('/me', {'profile': {'settings': settings}});
  }

  Future<void> completeOnboarding(Map<String, dynamic> settings) async {
    try {
      _afterOnboarding = (await _api.patch('/me', {'profile': {'settings': settings}}) as Map).cast<String, dynamic>();
    } catch (_) {}
    state = Auth(ready: true, user: _afterOnboarding ?? state.user, onboarded: true);
  }

  Map<String, dynamic> get settings => ((state.user?['profile']?['settings'] as Map?) ?? const {}).cast<String, dynamic>();

  /// Saves one or more personal settings (kept on the server so they follow the user to a new phone).
  Future<void> saveSettings(Map<String, dynamic> change) async {
    final next = {...settings, ...change};
    final user = {...?state.user, 'profile': {...?(state.user?['profile'] as Map?), 'settings': next}};
    state = Auth(ready: true, user: user, onboarded: state.onboarded);
    try {
      await _api.patch('/me', {'profile': {'settings': next}});
    } catch (_) {}
  }

  Future<void> saveProfile(Map<String, dynamic> body) async {
    final me = (await _api.patch('/me', body) as Map).cast<String, dynamic>();
    state = Auth(ready: true, user: me, onboarded: state.onboarded);
  }

  /// Locks this phone to one child (Phase 3 Part 8.1). Needs the parent's PIN to leave.
  Future<void> enterKidMode(String childId) async {
    final r = await _api.post('/parent/kid-mode', {'childId': childId, ..._device}) as Map;
    await _api.enterKid(r['token'] as String);
    state = Auth(ready: true, kid: (r['child'] as Map).cast<String, dynamic>());
  }

  Future<void> exitKidMode(String pin) async {
    final r = await _api.post('/kid/exit', {'pin': pin, ..._device}) as Map;
    await _api.leaveKid();
    await _api.setTokens(r['accessToken'], r['refreshToken']);
    _signedIn((r['user'] as Map).cast<String, dynamic>(), r['onboardingDone'] == true);
    await refreshMe();
  }

  Future<void> signOut() async {
    // This phone stops getting the account's push reminders (needs the session, so it runs before logout).
    await PushBackup.stop(_api);
    await LiveTask.end();
    try {
      await _api.post('/auth/logout');
    } catch (_) {}
    if (_googleReady) { try { await GoogleSignIn.instance.signOut(); } catch (_) {} }
    await _api.setTokens(null, null);
    final p = ref.read(prefsProvider);
    for (final k in p.getKeys().where((k) => k.startsWith('c:')).toList()) {
      await p.remove(k);
    }
    state = const Auth(ready: true);
  }
}

final authProvider = NotifierProvider<AuthCtl, Auth>(AuthCtl.new);

// ---- Data ---------------------------------------------------------------------------------------------------------

/// One read of the backend, by path. Screens watch it; after a change they call `ref.invalidate(getProvider(path))`.
final getProvider = FutureProvider.autoDispose.family<dynamic, String>((ref, path) => ref.watch(apiProvider).get(path));

/// Public app settings from the backend: texts, limits, feature flags, plans and pick lists.
/// Set when the server ends the session; the sign-in page then shows Figma P10 once.
bool sessionExpired = false;

final configProvider = FutureProvider<Map<String, dynamic>>((ref) async => (await ref.watch(apiProvider).get('/config', auth: false) as Map).cast<String, dynamic>());

extension RefX on WidgetRef {
  Api get api => read(apiProvider);
  void reload(List<String> paths) {
    for (final p in paths) {
      invalidate(getProvider(p));
    }
  }

  Map<String, dynamic> get settings => watch(authProvider.select((a) => (a.user?['profile']?['settings'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{}));
  Future<void> setSetting(String key, Object? value) => read(authProvider.notifier).saveSettings({key: value});
  bool flag(String key) => watch(configProvider).value?['flags']?[key] == true;
}

// ---- Look: faith theme and companion (PRD Part D.3, D.6) -----------------------------------------------------------

/// The user's faith theme and companion: picked from the profile, or previewed during onboarding before it is saved.
class Look {
  const Look(this.faith, {this.female = false, this.hijab = true});
  final Faith faith;
  final bool female;
  /// Faith dress is offered, never assumed (PRD D.6): `false` shows the general outfit even with a faith theme.
  final bool hijab;

  /// Asset path of the companion in a mood: wave, joy, calm, worried or sad.
  String companion(String mood) {
    final f = hijab ? faith.name : Faith.general.name;
    // Only these five pictures exist for each look; other names fall back to the nearest one.
    final m = switch (mood) { 'calm' || 'joy' || 'sad' || 'wave' || 'worried' => mood, 'happy' => 'joy', 'think' => 'calm', _ => 'wave' };
    return 'assets/character/$f-${female ? 'f' : 'm'}-$m.webp';
  }
}

class LookCtl extends Notifier<Look?> {
  @override
  Look? build() => null;
  /// Onboarding sets this the moment a religion or gender is tapped, so the theme changes on that screen (Figma F0).
  void preview(Look? l) => state = l;
}

final lookPreviewProvider = NotifierProvider<LookCtl, Look?>(LookCtl.new);

final lookProvider = Provider<Look>((ref) {
  final preview = ref.watch(lookPreviewProvider);
  if (preview != null) return preview;
  final p = ref.watch(authProvider.select((a) => a.user?['profile'] as Map?));
  final s = (p?['settings'] as Map?) ?? const {};
  final g = '${p?['gender'] ?? s['gender'] ?? ''}'.toUpperCase();
  return Look(faithOf(p?['religionCode'] as String?), female: g == 'FEMALE' || g == 'F', hijab: s['faithDress'] != false);
});
