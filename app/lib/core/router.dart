import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../screens/auth.dart';
import '../screens/companion.dart';
import '../screens/lifeq.dart';
import '../screens/loop.dart';
import '../screens/p4.dart';
import '../screens/faith.dart';
import '../screens/faith2.dart';
import '../screens/faith3.dart';
import '../screens/privacy.dart';
import '../screens/finance.dart';
import '../screens/ownlists.dart';
import '../screens/levels.dart';
import '../screens/money_ui.dart';
import '../screens/utility_ui.dart';
import '../screens/tours.dart';
import '../screens/health.dart';
import '../screens/home.dart';
import '../screens/life.dart';
import '../screens/lifeos.dart';
import '../screens/me.dart';
import '../screens/money2.dart';
import '../screens/onboarding.dart';
import '../screens/player.dart';
import '../screens/player3.dart';
import '../screens/journey.dart';
import '../screens/quran.dart';
import '../screens/cycle.dart';
import '../screens/meds.dart';
import '../screens/smsimport.dart';
import '../screens/family.dart';
import '../screens/kids.dart';
import '../screens/kidmode.dart';
import '../screens/parent.dart';
import '../screens/programs.dart';
import '../screens/plan.dart';
import '../screens/report.dart';
import '../screens/shell.dart';
import '../screens/billing.dart';
import '../screens/social.dart';
import '../screens/tasks.dart';
import '../screens/faith_learn.dart';
import '../screens/diet.dart';
import '../screens/chart.dart';
import '../screens/medphoto.dart';
import '../screens/care.dart';
import '../screens/pregnancy.dart';
import '../screens/stories.dart';
import '../screens/gymplan.dart';
import '../screens/life2.dart';
import '../screens/review.dart';
import '../screens/community.dart';
import '../screens/builder.dart';
import '../ui/kit.dart';
import 'features.dart';
import 'state.dart';

final _root = GlobalKey<NavigatorState>();
final _shell = GlobalKey<NavigatorState>();

/// Which bottom tab is lit for a given page (Figma tabs: Home, Plan, Companion, Report, Profile; PRD Part C.2).
int tabFor(String loc) {
  bool p(List<String> xs) => xs.any((x) => loc == x || loc.startsWith('$x/') || loc.startsWith('$x?'));
  if (p(['/plan', '/programs', '/fitness', '/workouts', '/exercise', '/exercises', '/food', '/diet', '/water', '/focus', '/meal-plan', '/study', '/sleep', '/routines', '/milestones',
      '/skincare', '/journey', '/steps', '/run', '/gym', '/tasks/manage', '/health/medicines', '/health/cycle', '/routine', '/finance', '/money', '/bazar', '/todos', '/todo', '/notes', '/reminders'])) { return 1; }
  if (p(['/companion', '/faith', '/hadith', '/qibla', '/duas', '/prayer-settings', '/verse', '/reflection', '/guide', '/quran', '/hifz', '/reading-plans', '/dua-book',
      '/festivals', '/dhikr', '/hajj-umrah', '/qada', '/feed', '/friends', '/groups', '/chats', '/chat', '/community', '/circles', '/leaderboard', '/invite', '/badges'])) { return 2; }
  if (p(['/report', '/score', '/history', '/review', '/goals', '/insights', '/progress', '/achievements', '/health/log'])) { return 3; }
  if (p(['/profile', '/me', '/settings', '/dates', '/devices', '/data', '/help', '/about', '/privacy', '/notification-settings', '/soon',
      '/safety', '/areas', '/personas', '/routine-templates', '/articles', '/people', '/chores', '/family', '/kids', '/teen', '/health',
      '/share-cards', '/subscription'])) { return 4; }
  return 0;
}

final routerProvider = Provider<GoRouter>((ref) {
  final tick = ValueNotifier(0);
  ref.listen(authProvider, (_, _) => tick.value++);
  ref.listen(featuresProvider, (_, _) => tick.value++);
  ref.onDispose(tick.dispose);

  GoRoute tab(String path, Widget Function(GoRouterState s) b) => GoRoute(path: path, pageBuilder: (c, s) => NoTransitionPage(key: s.pageKey, child: b(s)));
  GoRoute inner(String path, Widget Function(GoRouterState s) b) => GoRoute(path: path, builder: (c, s) => b(s));
  GoRoute full(String path, Widget Function(GoRouterState s) b) => GoRoute(path: path, parentNavigatorKey: _root, builder: (c, s) => b(s));
  String? q(GoRouterState s, String k) => s.uri.queryParameters[k];

  return GoRouter(
    navigatorKey: _root, initialLocation: '/splash', refreshListenable: tick,
    errorBuilder: (c, s) => Scaffold(body: SafeArea(child: StateView(icon: LucideIcons.compass, title: t('Page not found', 'পাতাটি পাওয়া যায়নি'), body: t('This page may have moved.', 'পাতাটি হয়তো সরানো হয়েছে।'), action: t('Back to home', 'হোমে ফিরুন'), onAction: () => c.go('/home')))),
    redirect: (context, state) {
      final a = ref.read(authProvider);
      final loc = state.matchedLocation;
      const open = ['/welcome', '/signin', '/signup', '/forgot', '/verify', '/auth/phone', '/auth/otp'];
      if (!a.ready) return loc == '/splash' ? null : '/splash';
      // Kid Mode: the phone shows only the child's screens until a parent's PIN ends it.
      if (a.kid != null) return loc.startsWith('/kid-mode') ? null : '/kid-mode';
      if (loc.startsWith('/kid-mode')) return '/home';
      if (!a.signedIn) return open.contains(loc) ? null : '/welcome';
      // A new email account confirms its address first (only while the admin has email verification on and keys saved).
      final verify = a.user?['emailVerified'] == false && ref.read(featuresProvider)['core.auth.emailVerify'] == 'ON';
      if (verify) return loc == '/verify-email' ? null : '/verify-email';
      if (loc == '/verify-email') return a.onboarded ? '/home' : '/onboarding';
      if (!a.onboarded) return loc == '/onboarding' ? null : '/onboarding';
      if (loc == '/splash' || loc == '/onboarding' || open.contains(loc)) return '/home';
      // Control Center: a switched-off feature never shows an error, only the friendly "turned off" page.
      final key = keyFor(state.uri.path);
      if (key != null && loc != '/off') {
        final f = ref.read(featuresProvider)[key];
        if (f == 'OFF' || f == 'SOON') return '/off?key=$key&s=$f';
      }
      return null;
    },
    routes: [
      full('/splash', (_) => const SplashScreen()),
      // Figma 77–86 tours: own theme and floating TourNav, outside the main tab bar (Master Prompt D.9).
      full('/trips', (_) => const TourHomeScreen()),
      full('/trips/ai', (_) => const TourAiScreen()),
      full('/trips/new', (s) => NewTourScreen(place: q(s, 'place'), days: int.tryParse(q(s, 'days') ?? ''), tier: q(s, 'tier'))),
      full('/trips/map', (_) => const TourMapScreen()),
      full('/trips/memories', (s) => TourMemoriesScreen(tab: q(s, 'tab') == '1' ? 1 : 0)),
      full('/trips/:id', (s) => TourScreen(id: s.pathParameters['id']!)),
      full('/trips/:id/fund', (s) => TourFundScreen(id: s.pathParameters['id']!)),
      full('/trips/:id/split', (s) => TourSplitScreen(id: s.pathParameters['id']!)),
      full('/trips/:id/mine', (s) => MyTourShareScreen(id: s.pathParameters['id']!)),
      full('/trips/:id/pay', (s) => TourPaymentScreen(id: s.pathParameters['id']!, member: q(s, 'member'), self: q(s, 'self') == '1')),
      full('/trips/:id/album', (s) => TourAlbumScreen(id: s.pathParameters['id']!)),
      full('/welcome', (_) => const WelcomeScreen()),
      full('/signin', (_) => const SignInScreen()),
      full('/auth/phone', (_) => const PhoneScreen()),
      full('/auth/otp', (s) => OtpScreen(phone: q(s, 'phone') ?? '', dev: q(s, 'dev'))),
      full('/signup', (_) => const SignUpScreen()),
      full('/forgot', (_) => const ForgotScreen()),
      full('/verify', (s) => VerifyScreen(target: q(s, 'to') ?? '', dev: q(s, 'dev'))),
      full('/verify-email', (_) => const VerifyEmailScreen()),
      full('/onboarding', (_) => const OnboardingScreen()),
      full('/off', (s) => FeatureOffScreen(soon: q(s, 's') == 'SOON')),
      full('/kid-mode', (_) => const KidModeScreen()),
      full('/kid-mode/play/:slug', (s) => PlayerScreen(slug: s.pathParameters['slug']!, kidTaskId: q(s, 'task'))),
      ShellRoute(
        navigatorKey: _shell,
        builder: (c, s, child) => AppShell(location: s.uri.path, child: child),
        routes: [
          tab('/home', (_) => const HomeScreen()),
          tab('/plan', (s) => PlanTabScreen(key: ValueKey('plan-${q(s, 't')}'), tab: int.tryParse(q(s, 't') ?? '') ?? 0)),
          // Figma handoff routes for the program tabs.
          GoRoute(path: '/programs/steps', redirect: (_, _) => '/plan?t=1'),
          GoRoute(path: '/programs/health', redirect: (_, _) => '/plan?t=2'),
          GoRoute(path: '/programs/gym', redirect: (_, _) => '/plan?t=3'),
          GoRoute(path: '/programs/my-plans', redirect: (_, _) => '/plan?t=4'),
          tab('/companion', (_) => const CompanionScreen()),
          tab('/report', (_) => const InsightsScreen()),
          tab('/profile', (_) => const MeScreen()),
          // Older tab routes keep working (PRD rule: an old route redirects to its new one).
          GoRoute(path: '/me', redirect: (_, _) => '/profile'),
          // Short names that older screens and server links used: never a "page not found".
          GoRoute(path: '/meds', redirect: (_, _) => '/health/medicines'),
          GoRoute(path: '/medicines', redirect: (_, _) => '/health/medicines'),
          GoRoute(path: '/visits', redirect: (_, _) => '/health/visits'),
          GoRoute(path: '/health', redirect: (_, _) => '/plan?t=2'),
          inner('/score', (_) => const ScoreScreen()),
          GoRoute(path: '/insights', redirect: (_, _) => '/report'),
          inner('/programs', (_) => const ProgramsScreen()),
          inner('/circles', (_) => const GroupsScreen()),
          inner('/community', (_) => const CommunityScreen()),
          inner('/chats', (_) => const ChatsScreen()),
          inner('/faith', (_) => const FaithScreen()),
          // Home area
          inner('/history', (_) => const HistoryScreen()),
          inner('/inbox', (_) => const InboxScreen()),
          inner('/habit/:id', (s) => HabitScreen(id: s.pathParameters['id']!)),
          inner('/review', (_) => const ReviewScreen()),
          inner('/mind', (_) => const MindScreen()),
          inner('/mind/history', (_) => const MoodHistoryScreen()),
          inner('/mind/support', (_) => const SupportScreen()),
          inner('/lesson', (_) => const LessonScreen()),
          // Programs area
          inner('/programs/:id', (s) => ProgramDetailScreen(id: s.pathParameters['id']!)),
          inner('/fitness', (_) => const FitnessScreen()),
          inner('/workouts', (_) => const WorkoutsScreen()),
          inner('/food', (_) => const FoodScreen()),
          inner('/meal-plan', (_) => const MealPlanScreen()),
          GoRoute(path: '/diet', redirect: (_, _) => '/diet/chart'),
          inner('/diet/chart', (_) => const DietChartScreen()),
          inner('/diet/body', (_) => const DietBodyScreen()),
          inner('/diet/rules', (_) => const DietRulesScreen()),
          inner('/diet/print', (_) => const DietPrintScreen()),
          inner('/food/check', (_) => const FoodCheckScreen()),
          inner('/study', (_) => const StudyScreen()),
          // Faith area
          inner('/qibla', (_) => const QiblaScreen()),
          inner('/duas', (_) => const DuasScreen()),
          inner('/prayer-settings', (_) => const PrayerSettingsScreen()),
          inner('/reflection', (_) => const ReflectionScreen()),
          // Me area
          inner('/finance', (_) => const FinanceScreen()),
          inner('/finance/transactions', (s) => TransactionsScreen(type: q(s, 'type'))),
          inner('/levels', (_) => const LevelsScreen()),
          inner('/battery-guide', (_) => const BatteryGuideScreen()),
          inner('/finance/budget', (_) => const BudgetScreen()),
          inner('/finance/categories', (s) => CategoriesScreen(tab: q(s, 'tab'))),
          inner('/finance/items', (_) => const MyItemsScreen()),
          inner('/finance/bills', (_) => const BillsScreen()),
          inner('/finance/savings', (_) => const SavingsScreen()),
          inner('/finance/reports', (_) => const ReportsScreen()),
          inner('/finance/report', (s) => ReportDetailScreen(month: q(s, 'month'))),
          inner('/settings', (_) => const SettingsScreen()),
          inner('/settings/appearance', (_) => const AppearanceScreen()),
          inner('/settings/times', (_) => const DayTimesScreen()),
          inner('/privacy', (_) => const PrivacyDataScreen()),
          inner('/about', (_) => const AboutScreen()),
          inner('/notification-settings', (_) => const NotificationSettingsScreen()),
          inner('/achievements', (_) => const AchievementsScreen()),
          inner('/goals', (_) => const GoalsScreen()),
          inner('/dates', (_) => const DatesScreen()),
          inner('/devices', (_) => const DevicesScreen()),
          inner('/data', (_) => const DataScreen()),
          inner('/me/privacy', (_) => const PrivacyCenterScreen()),
          inner('/me/accessibility', (_) => const AccessibilityScreen()),
          inner('/help', (_) => const HelpScreen()),
          inner('/notes', (_) => const NotesScreen()),
          inner('/todos', (s) => TodosScreen(tab: int.tryParse(q(s, 'tab') ?? '') ?? 0)),
          inner('/soon', (s) => ComingSoonScreen(what: q(s, 'what'))),
          // Phase 2: social
          inner('/friends', (_) => const FriendsScreen()),
          inner('/invite', (_) => const InviteScreen()),
          inner('/circles/new', (_) => const CircleNewScreen()),
          inner('/circles/:id', (s) => CircleScreen(id: s.pathParameters['id']!)),
          inner('/leaderboard', (s) => LeaderboardScreen(scope: q(s, 'scope'), circleId: q(s, 'circle'))),
          inner('/badges', (_) => const BadgesScreen()),
          // Phase 2: guided routines and fitness
          inner('/routines', (s) => RoutinesScreen(type: q(s, 'type'))),
          inner('/milestones', (_) => const MilestonePathScreen()),
          inner('/journey', (_) => const JourneyScreen()),
          inner('/steps', (_) => const StepsScreen()),
          inner('/gym', (_) => const GymScreen()),
          // Phase 2: health and food
          inner('/me/health', (_) => const HealthProfileScreen()),
          inner('/me/health/plan', (_) => const HealthPlanScreen()),
          inner('/safety', (_) => const SafetyScreen()),
          inner('/food/library', (_) => const FoodLibraryScreen()),
          inner('/food/item/:id', (s) => FoodItemScreen(id: s.pathParameters['id']!)),
          inner('/food/log', (_) => const FoodLogScreen()),
          // Phase 2: faith
          inner('/quran', (_) => const QuranScreen()),
          inner('/quran/search', (_) => const QuranSearchScreen()),
          inner('/quran/saved', (_) => const QuranSavedScreen()),
          inner('/quran/juz/:j', (s) => QuranReader(juz: (int.tryParse(s.pathParameters['j']!) ?? 1).clamp(1, 30))),
          inner('/quran/page/:p', (s) => QuranReader(page: (int.tryParse(s.pathParameters['p']!) ?? 1).clamp(1, 604))),
          inner('/quran/:n', (s) => QuranReader(surah: (int.tryParse(s.pathParameters['n']!) ?? 1).clamp(1, 114), from: int.tryParse(s.uri.queryParameters['a'] ?? ''))),
          inner('/hifz', (_) => const HifzScreen()),
          inner('/hajj-umrah', (s) => PilgrimageScreen(kind: s.uri.queryParameters['kind'] ?? 'UMRAH')),
          GoRoute(path: '/hajj-umrah/rite', redirect: (_, s) => s.extra is Map ? null : '/hajj-umrah', builder: (c, s) => RiteScreen(data: s.extra as Map)),
          inner('/qada', (_) => const QadaScreen()),
          inner('/health/cycle', (_) => const CycleScreen()),
          // Phase 3 M34: medicines, prescriptions, doctor visits, caregiver view, SMS import
          inner('/health/medicines', (_) => const MedicineListScreen()),
          inner('/health/medicines/add', (s) => MedicineAddScreen(mode: q(s, 'mode') ?? 'photo')),
          inner('/health/medicines/:id', (s) => MedicineDetailScreen(id: s.pathParameters['id']!)),
          inner('/health/prescriptions', (_) => const PrescriptionsScreen()),
          inner('/health/prescriptions/new', (_) => const PrescriptionScreen()),
          inner('/health/prescriptions/:id', (s) => PrescriptionScreen(id: s.pathParameters['id'])),
          inner('/health/visits', (_) => const VisitsScreen()),
          inner('/health/visits/new', (_) => const VisitScreen()),
          inner('/health/visits/:id', (s) => VisitScreen(id: s.pathParameters['id'])),
          inner('/health/care', (_) => const CareScreen()),
          inner('/finance/import', (s) => SmsImportScreen(text: s.extra is String ? s.extra as String : null)),
          // Phase 3: family hub
          inner('/family', (_) => const FamilyScreen()),
          inner('/family/money', (s) => FamilyMoneyScreen(wallet: s.uri.queryParameters['wallet'])),
          inner('/family/budget', (_) => const FamilyBudgetScreen()),
          inner('/family/categories', (_) => const FamilyCategoriesScreen()),
          inner('/family/requests', (_) => const FamilyRequestsScreen()),
          inner('/family/bills', (_) => const FamilyBillsScreen()),
          inner('/family/chores', (_) => const FamilyChoresScreen()),
          inner('/family/bazar', (_) => const FamilyBazarScreen()),
          inner('/family/settle', (_) => const FamilySettleScreen()),
          inner('/family/pocket', (s) => FamilyPocketScreen(member: s.uri.queryParameters['member'])),
          inner('/family/settings', (_) => const FamilySettingsScreen()),
          // Phase 3: children's growth, vaccines, milestones
          inner('/kids', (_) => const KidsScreen()),
          // Phase 3 M38: parent controls (child or linked teen, by subject key) and the teen's own side
          inner('/kids/s/:sk', (s) => SubjectScreen(sk: s.pathParameters['sk']!)),
          inner('/kids/s/:sk/plan', (s) => PlanScreen(sk: s.pathParameters['sk']!, day: q(s, 'day'))),
          inner('/kids/s/:sk/rewards', (s) => RewardsScreen(sk: s.pathParameters['sk']!)),
          inner('/kids/s/:sk/study', (s) => KidStudyScreen(sk: s.pathParameters['sk']!)),
          inner('/kids/s/:sk/report', (s) => ReportScreen(sk: s.pathParameters['sk']!)),
          inner('/teen', (_) => const TeenScreen()),
          inner('/kids/:id', (s) => ChildScreen(id: s.pathParameters['id']!)),
          inner('/kids/:id/growth', (s) => GrowthScreen(id: s.pathParameters['id']!)),
          inner('/kids/:id/vaccines', (s) => VaccinesScreen(id: s.pathParameters['id']!)),
          inner('/kids/:id/milestones', (s) => ChildMilestonesScreen(id: s.pathParameters['id']!)),
          inner('/reading-plans', (_) => const ReadingPlansScreen()),
          inner('/dua-book', (_) => const DuaBookScreen()),
          inner('/festivals', (_) => const FestivalsScreen()),
          // Phase 2: Life OS
          inner('/areas', (_) => const AreasScreen()),
          inner('/personas', (_) => const PersonasScreen()),
          inner('/routine-templates', (_) => const RoutineTemplatesScreen()),
          inner('/articles', (_) => const ArticlesScreen()),
          inner('/hadith', (_) => const HadithScreen()),
          inner('/faith/learn', (_) => const LearningLibraryScreen()),
          inner('/faith/articles', (_) => const FaithArticlesScreen()),
          inner('/faith/learn/:id', (s) => FaithArticleScreen(id: s.pathParameters['id']!)),
          inner('/skincare', (_) => const SkincareScreen()),
          inner('/share-cards', (_) => const MyCardsScreen()),
          inner('/articles/:id', (s) => ArticleScreen(id: s.pathParameters['id']!)),
          inner('/me/coach', (_) => const CoachScreen()),
          inner('/people', (_) => const PeopleScreen()),
          inner('/bazar', (_) => const BazarScreen()),
          inner('/chores', (_) => const ChoresScreen()),
          inner('/reminders', (_) => const RemindersScreen()),
          inner('/progress', (_) => const ProgressScreen()),
          inner('/search', (_) => const SearchScreen()),
          // Phase 2: money
          inner('/finance/accounts', (_) => const WalletsScreen()),
          inner('/finance/debts', (_) => const DebtsScreen()),
          inner('/finance/occasions', (_) => const OccasionsScreen()),
          inner('/finance/recurring', (_) => const RecurringScreen()),
          inner('/finance/zakat', (_) => const ZakatScreen()),
        ],
      ),
      // Full-screen pages (no tab bar): forms, wizards, timers.
      full('/companion/profile', (_) => const CompanionProfileScreen()),
      full('/modules', (_) => const ModulesScreen()),
      full('/verse', (_) => const VerseScreen()),
      full('/mood', (s) => MoodScreen(initial: int.tryParse(q(s, 'm') ?? ''))),
      full('/diet/setup', (_) => const DietSetupScreen()),
      full('/water', (_) => const WaterScreen()),
      full('/meal/pick', (s) => MealPickerScreen(mealId: q(s, 'id') ?? '', slot: q(s, 'slot') ?? 'LUNCH')),
      full('/task/new', (s) => TaskEditScreen(id: q(s, 'id'))),
      full('/faith/lesson/today', (_) => const DailyLessonScreen()),
      full('/guide/:id', (s) => StepLessonScreen(id: s.pathParameters['id']!)),
      full('/quran/listen/:n', (s) => SurahPlayerScreen(surah: (int.tryParse(s.pathParameters['n']!) ?? 1).clamp(1, 114))),
      full('/close-day', (_) => const CloseDayScreen()),
      full('/day/wrap-up', (_) => const CloseDayScreen()),
      full('/tasks/manage', (_) => const ManageTasksScreen()),
      full('/task/:id', (s) => TaskDetailScreen(id: s.pathParameters['id']!)),
      full('/survey', (_) => const SurveyScreen()),
      full('/note', (s) => NoteEditScreen(id: q(s, 'id'), tag: q(s, 'tag'))),
      full('/program-wizard', (s) => ProgramWizardScreen(programId: q(s, 'id'))),
      full('/plan/builder', (_) => const PlanBuilderScreen()),
      full('/life', (_) => const LifePlanFlow()),
      full('/room', (_) => const MotivationRoomScreen()),
      full('/fitness/session', (_) => const TodaySessionScreen()),
      full('/activity/:slug', (s) => ActivityDetailScreen(slug: s.pathParameters['slug']!)),
      full('/exercise/:slug', (s) => ExerciseScreen(slug: s.pathParameters['slug']!)),
      full('/food/add', (s) => AddMealScreen(slot: q(s, 'slot'), date: q(s, 'date'))),
      full('/study/timer', (s) => FocusScreen(label: q(s, 'subject'), minutes: int.tryParse(q(s, 'min') ?? '') ?? 25)),
      full('/focus', (s) => FocusScreen(label: q(s, 'label'), minutes: int.tryParse(q(s, 'min') ?? '') ?? 25, kind: q(s, 'kind') ?? 'STUDY')),
      full('/sleep', (_) => const SleepScreen()),
      full('/sick', (_) => const SickScreen()),
      full('/stories', (_) => const StoriesScreen()),
      full('/stories/:id', (s) => StoryScreen(s.pathParameters['id']!)),
      full('/pregnancy', (_) => const PregnancyScreen()),
      full('/pregnancy/kicks', (_) => const KickScreen()),
      full('/pregnancy/contractions', (_) => const ContractionScreen()),
      full('/pregnancy/labour', (_) => const LabourScreen()),
      full('/pregnancy/visits', (_) => const PregVisitsScreen()),
      full('/pregnancy/fasting', (_) => const PregFastingScreen()),
      full('/pregnancy/guide', (s) => PregGuideScreen(s.uri.queryParameters['kind'] ?? 'FOOD')),
      full('/pregnancy/plan', (_) => const DeliveryPlanScreen()),
      full('/pregnancy/family', (_) => const PregFamilyScreen()),
      full('/gym/setup', (_) => const GymSetupScreen()),
      full('/gym/session', (s) => GymSessionScreen(start: q(s, 'start'))),
      full('/bad-day', (_) => const BadDayScreen()),
      full('/review/week', (_) => const WeekReviewScreen()),
      full('/community/new', (_) => const NewPostScreen()),
      full('/chat/:id', (s) => ConversationScreen(id: s.pathParameters['id']!)),
      full('/finance/bill', (s) => BillEditScreen(id: q(s, 'id'))),
      full('/finance/add', (s) => AddMoneyScreen(type: q(s, 'type'))),
      full('/finance/budget-setup', (_) => const BudgetSetupScreen()),
      full('/finance/shopping', (_) => const ShoppingScreen()),
      full('/finance/market', (_) => const MarketScreen()),
      full('/premium', (_) => const PremiumScreen()),
      full('/checkout', (s) => CheckoutScreen(plan: q(s, 'plan') ?? 'PREMIUM_YEARLY', invoice: q(s, 'invoice'))),
      full('/subscription', (_) => const SubscriptionScreen()),
      full('/org', (_) => const OrgScreen()),
      full('/org/:id', (s) => OrgAdminScreen(id: s.pathParameters['id']!)),
      full('/profile/edit', (_) => const EditProfileScreen()),
      full('/companion/limit', (_) => const ChatLimitScreen()),
      full('/circles/:id/plan', (s) => CirclePlanScreen(id: s.pathParameters['id']!)),
      full('/play/:slug', (s) => PlayerScreen(slug: s.pathParameters['slug']!, taskId: q(s, 'task'), keep: q(s, 'keep') == '1')),
      full('/run', (_) => const RunScreen()),
      full('/dhikr', (_) => const DhikrScreen()),
    ],
  );
});

/// Shown for a direct link to a feature the admin switched off (Part 2.3): never an error.
class FeatureOffScreen extends StatelessWidget {
  const FeatureOffScreen({super.key, this.soon = false});
  final bool soon;
  @override
  Widget build(BuildContext context) => Scaffold(body: SafeArea(child: StateView(
        icon: soon ? LucideIcons.sparkles : LucideIcons.moon,
        title: soon ? t('Coming soon', 'শিগগিরই আসছে') : t('This part is turned off right now', 'এই অংশটি এখন বন্ধ আছে'),
        body: soon ? t('We are getting this ready for you.', 'আমরা এটি আপনার জন্য তৈরি করছি।') : t('Your data is safe and will be here when it is back.', 'আপনার তথ্য নিরাপদ আছে, ফিরে এলে সব আগের মতো পাবেন।'),
        action: t('Back to home', 'হোমে ফিরুন'), onAction: () => context.go('/home'))));
}
