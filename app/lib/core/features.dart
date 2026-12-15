import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'state.dart';

/// Phase 3 Control Center, app side. The effective feature map comes from the server at launch, on resume and every
/// minute while the app is open; nothing is cached across restarts (online-only rule). Values: ON, OFF, SOON, RO, LOCKED.
class FeaturesCtl extends Notifier<Map<String, String>> {
  Timer? _timer;
  AppLifecycleListener? _life;
  Object? _version;

  @override
  Map<String, String> build() {
    ref.listen(authProvider.select((a) => a.signedIn), (_, signedIn) => load());
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => load());
    _life = AppLifecycleListener(onResume: load);
    ref.onDispose(() { _timer?.cancel(); _life?.dispose(); });
    Future.microtask(load);
    ref.read(apiProvider).onFeatureOff = load;
    return const {};
  }

  Future<void> load() async {
    try {
      final r = await ref.read(apiProvider).get('/features', auth: ref.read(authProvider).signedIn);
      final m = ((r as Map)['features'] as Map).map((k, v) => MapEntry(k.toString(), v.toString()));
      // M54 (L.2): a setting changed in admin moves the version; the app then reads its settings again (within the 60 s poll).
      final v = r['version'];
      if (_version != null && v != _version) ref.invalidate(configProvider);
      _version = v;
      if (!_same(m)) state = m;
    } catch (_) {/* keep the last map; the next poll tries again */}
  }

  bool _same(Map<String, String> m) => m.length == state.length && m.entries.every((e) => state[e.key] == e.value);
}

final featuresProvider = NotifierProvider<FeaturesCtl, Map<String, String>>(FeaturesCtl.new);

/// Route prefix -> feature key. A direct link to an off feature lands on the friendly "turned off" page.
const routeKeys = <String, String>{
  '/quran': 'faith.quran.reader', '/hifz': 'faith.quran.hifz', '/reading-plans': 'faith.quran.plans', '/duas': 'faith.duas', '/dua-book': 'faith.duas', '/qibla': 'faith.qibla',
  '/festivals': 'faith.hijri', '/dhikr': 'faith.adhkar', '/prayer-settings': 'faith.prayerTimes', '/verse': 'faith.dailyVerse', '/hajj-umrah': 'faith.hajjUmrah', '/me/privacy': 'platform.privacyCenter', '/me/accessibility': 'platform.a11y', '/qada': 'faith.qadaPrayer',
  '/faith': 'area.faith', '/fitness': 'fitness.hub', '/workouts': 'fitness.routines', '/steps': 'fitness.steps', '/run': 'fitness.run', '/gym': 'fitness.gym', '/gym/setup': 'fitness.gymPlan', '/gym/session': 'fitness.gymPlan', '/sick': 'health.sickCare', '/stories': 'faith.stories', '/pregnancy/kicks': 'pregnancy.kicks', '/pregnancy/contractions': 'pregnancy.contractions', '/pregnancy/labour': 'pregnancy.labour', '/pregnancy/visits': 'pregnancy.visits', '/pregnancy/plan': 'pregnancy.plan', '/pregnancy/family': 'pregnancy.family', '/pregnancy/guide': 'pregnancy', '/pregnancy/fasting': 'pregnancy', '/pregnancy': 'health.profile', '/diet/chart': 'food.chart', '/diet/body': 'food.chart', '/diet/rules': 'food.chart', '/food/check': 'food.check', '/routines': 'fitness.routines',
  '/food': 'food.library', '/water': 'food.water', '/meal-plan': 'food.mealPlanner', '/study': 'work.study', '/notes': 'work.notes', '/todos': 'work.todos',
  '/levels': 'loop.levels', '/diet/print': 'food.chart', '/finance/categories': 'money.ownLists', '/finance/items': 'money.ownLists', '/finance/accounts': 'money.accounts', '/finance/debts': 'money.debts', '/finance/zakat': 'money.zakat', '/finance/occasions': 'money.occasions', '/finance/budget': 'money.budgets',
  '/finance/bills': 'money.bills', '/finance/savings': 'money.savings', '/finance/reports': 'money.reports', '/finance/import': 'money.smsImport', '/finance': 'area.money',
  '/companion': 'ai.chat', '/mind': 'mind.mood', '/articles': 'mind.articles', '/friends': 'social.friends', '/invite': 'social.invites', '/circles': 'social.circles', '/community': 'community.feed', '/chats': 'community.chat', '/chat': 'community.chat',
  '/leaderboard': 'social.leaderboard', '/badges': 'social.badges', '/people': 'people.list', '/trips': 'tours', '/bazar': 'home.bazarPlanner', '/chores': 'home.chores',
  '/reminders': 'home.reminders', '/health/cycle': 'health.cycle', '/health/medicines': 'health.medicines', '/health/prescriptions': 'health.prescriptions', '/health/visits': 'health.doctorVisits', '/health/care': 'health.caregiver', '/health': 'health.profile',
  '/family': 'family.group', '/family/money': 'family.wallets', '/family/budget': 'family.budgets', '/family/requests': 'family.requests', '/family/bills': 'family.bills', '/family/chores': 'family.routines', '/family/bazar': 'family.bazar', '/family/settle': 'family.contributions', '/family/pocket': 'family.pocketMoney', '/kids': 'kids.profiles', '/kids/s': 'kids.parentControls', '/teen': 'kids.teenLink', '/kid-mode': 'kids.kidMode', '/journey': 'programs.journeyScreen', '/programs': 'programs.list', '/player': 'programs.player',
  '/hadith': 'faith.hadith', '/faith/learn': 'faith.learn', '/share-cards': 'growth.shareCards',
  '/personas': 'onboarding.persona', '/routine-templates': 'tasks.routineBuilder', '/privacy': 'platform.privacyCenter', '/org': 'platform.institutions', '/premium': 'monetization.paywall', '/checkout': 'monetization.plans', '/subscription': 'monetization.plans',
};

/// The key that guards a location, longest prefix first.
String? keyFor(String loc) {
  String? best;
  for (final p in routeKeys.keys) {
    if ((loc == p || loc.startsWith('$p/') || loc.startsWith('$p?')) && (best == null || p.length > best.length)) best = p;
  }
  return best == null ? null : routeKeys[best];
}

extension FeaturesX on WidgetRef {
  /// Effective state of a key; unknown keys (or before the first load) count as ON so nothing flickers away.
  String feat(String key) => watch(featuresProvider)[key] ?? 'ON';
  /// True when the feature is usable (ON or premium-locked, where the screen shows the upgrade).
  bool on(String key) { final s = feat(key); return s == 'ON' || s == 'LOCKED'; }
  /// Visible at all (ON, locked, read-only or "coming soon").
  bool shown(String key) => feat(key) != 'OFF';
  /// A link to `route` is shown unless its feature is switched off (HIDE).
  bool routeShown(String route) { final k = keyFor(route); return k == null || shown(k); }
}
