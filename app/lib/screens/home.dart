import 'voice.dart';
import 'festival.dart';
import '../ui/popup_host.dart';
import '../core/a11y.dart';
import '../core/native.dart';
import '../core/p4.dart' show updateScoreWidget;
import '../ui/ads.dart';
import '../ui/kit.dart';
import 'lifeq.dart' show LifePlanBanner;
import 'pregnancy.dart' show PregnancyHomeCard;
import 'levels.dart' show BatteryGuideCard, LevelOfferCard;
import 'stories.dart' show StoryHomeCard, WisdomCardTile;
import 'loop.dart';
import '../ui/more.dart' show shareCard;
import 'tasks.dart';
import 'cycle.dart';
import 'meds.dart' show RefillTile;
import 'faith_home.dart';

// ---- Ticking tasks -------------------------------------------------------------------------------------------------

/// Ticks shown before the server has answered (or while offline). id -> status.
class Ticks extends Notifier<Map<String, String>> {
  @override
  Map<String, String> build() => const {};
  void set(String id, String status) => state = {...state, id: status};
  void clear(String id) => state = {...state}..remove(id);
}

final ticksProvider = NotifierProvider<Ticks, Map<String, String>>(Ticks.new);
final waitingProvider = NotifierProvider<Ticks, Map<String, String>>(Ticks.new);

Map<String, dynamic> _withTicks(Map task, Map<String, String> ticks) => {...task, if (ticks[task['id']] != null) 'status': ticks[task['id']]};

/// Score exactly as the server counts it: done weight over done plus pending weight; rested and moved tasks are left out.
({int score, int done, int total}) scoreOf(Iterable<Map> tasks) {
  var d = 0, p = 0, dn = 0, tn = 0;
  for (final x in tasks) {
    final w = (x['weight'] ?? 0) as int;
    if (x['status'] == 'DONE') { d += w; dn++; tn++; } else if (x['status'] == 'PENDING') { p += w; tn++; }
  }
  return (score: d + p == 0 ? 0 : (d * 100 / (d + p)).round(), done: dn, total: tn);
}

/// Saves a tick. The screen changes at once and goes back if the server cannot be reached (online-only).
Future<void> logTask(WidgetRef ref, String id, String status, {String? date}) async {
  final ticks = ref.read(ticksProvider.notifier), waiting = ref.read(waitingProvider.notifier);
  ticks.set(id, status);
  try {
    final r = await ref.api.send('POST', '/tasks/$id/log', {'status': status, 'date': ?date}, true);
    if (r is Map && r['queued'] == true) {
      waiting.set(id, status);
      return; // stays ticked on screen until it is sent
    }
    waiting.clear(id);
    await Future.wait([ref.refresh(getProvider('/home').future), if (date != null) ref.refresh(getProvider('/days/$date').future)]).catchError((_) => const []);
    ticks.clear(id);
  } catch (_) {
    ticks.clear(id);
  }
}

// ---- Home ----------------------------------------------------------------------------------------------------------

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/home', (data) {
        updateScoreWidget(data as Map);
        if (!ref.on('home.voiceEntry')) return _Home(data);
        // Part J 20: one mic button on Today, always in reach above the tab bar.
        return Stack(children: [
          _Home(data),
          Positioned(right: 16, bottom: 16, child: UiKey('home.voice', child: Material(color: context.ds.inverse, shape: const CircleBorder(), elevation: 6, shadowColor: Colors.black38,
              child: InkWell(customBorder: const CircleBorder(), onTap: () => openVoiceEntry(context),
                  child: Semantics(button: true, label: t('Say it or type it', 'বলুন বা লিখুন'), child: SizedBox(width: 56, height: 56, child: Icon(LucideIcons.mic, color: context.ds.onInverse, size: 24))))))),
        ]);
      });
}

class _Home extends ConsumerWidget {
  const _Home(this.h);
  final Map h;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final ticks = ref.watch(ticksProvider), waiting = ref.watch(waitingProvider);
    final rawGroups = {for (final k in ['MORNING', 'AFTERNOON', 'EVENING']) k: [for (final x in (h['groups'][k] as List)) _withTicks(x, ticks)]};
    // Done tasks of a feature admin switched off still count (nobody loses score) but are not shown.
    final sc = scoreOf(rawGroups.values.expand((e) => e));
    final groups = {for (final e in rawGroups.entries) e.key: [for (final x in e.value) if (x['hidden'] != true) x]};
    final all = groups.values.expand((e) => e).toList();
    final left = all.where((x) => x['status'] == 'PENDING').length;
    final date = parseDay(h['date']) ?? DateTime.now();
    final part = h['partOfDay'];
    final hello = switch (part) { 'MORNING' => t('Good morning', 'শুভ সকাল'), 'AFTERNOON' => t('Good afternoon', 'শুভ দুপুর'), 'EVENING' => t('Good evening', 'শুভ সন্ধ্যা'), _ => t('Good night', 'শুভ রাত্রি') };
    final name = (h['name'] ?? '').toString();
    final pending = all.where((x) => x['status'] == 'PENDING').toList();
    final nextUp = h['nextUp'] == null ? null : (pending.where((x) => x['id'] == h['nextUp']['id']).firstOrNull ?? pending.firstOrNull);
    final week = (h['week'] as List);
    final msg = h['companion'] as Map?;
    final tiles = (h['tiles'] as List);
    final survey = h['survey'] as Map?;
    final wide = MediaQuery.sizeOf(context).width >= 720;

    String leftLine() {
      if (all.isEmpty) return t('Nothing planned yet.', 'এখনো কিছু ঠিক করা হয়নি।');
      if (left == 0) return t('All done. Rest well.', 'সব শেষ। ভালো করে বিশ্রাম নিন।');
      if (left == 1) return t('One left. You are close.', 'আর একটি বাকি। প্রায় হয়ে গেছে।');
      return t('$left left. One at a time.', '${n(left)}টি বাকি। একটি একটি করে।');
    }

    // 13.2: circle tasks sit together under their circle, the rest by time of day.
    final circleNames = {for (final c in (h['circles'] as List? ?? const [])) c['id']: '${c['emoji'] ?? '🌱'} ${c['name']}'};
    bool inCircle(Map x) => x['circleId'] != null && circleNames.containsKey(x['circleId']);
    Widget taskList(List<Map> list, String label) {
      if (list.isEmpty) return const SizedBox.shrink();
      final dn = list.where((x) => x['status'] == 'DONE').length;
      return Padding(padding: const EdgeInsets.only(bottom: 16), child: Column(children: [
        Row(children: [Expanded(child: Tx(label, (ty) => ty.caption, color: ds.text2)), Tx(t('$dn of ${list.length}', '${n(dn)}/${n(list.length)}'), (ty) => ty.caption, color: ds.disabled)]),
        for (final x in list) Padding(padding: const EdgeInsets.only(top: 10), child: TaskCard(x, waiting: waiting.containsKey(x['id']),
            onWhy: () => context.push(x['link'] is String ? x['link'] : '/task/${x['id']}'),
            onToggle: () async {
              if (x['mode'] == 'COUNT' && x['status'] != 'DONE') {
                await ref.api.send('POST', '/tasks/${x['id']}/progress', {'add': 1, 'date': h['date']}, true);
                ref.reload(['/home']);
                return;
              }
              final done = x['status'] != 'DONE';
              logTask(ref, x['id'], done ? 'DONE' : 'PENDING', date: h['date']);
              final rest = left + (done ? -1 : 1);
              Voice.speak(done ? '${t('Done', 'হয়েছে')}: ${lx(x['title'])}. ${rest <= 0 ? t('All done for today.', 'আজকের সব শেষ।') : t('$rest left.', '${n(rest)}টি বাকি।')}' : '${t('Undone', 'ফেরানো হয়েছে')}: ${lx(x['title'])}');
            }, onMore: () => showTaskActions(context, ref, x, h['date']))),
      ]));
    }
    Widget circleGroups() => Column(children: [
      for (final e in circleNames.entries) taskList([for (final x in all) if (x['circleId'] == e.key) x.cast<String, dynamic>()], e.value),
    ]);

    Widget taskGroup(String key, String label) {
      final list = [for (final x in groups[key]!) if (!inCircle(x)) x];
      return taskList([for (final x in list) (x as Map)], label);
    }

    final tileTones = [ds.primarySoft, ds.successSoft, ds.infoSoft, ds.warningSoft, ds.successSoft, ds.primarySoft];
    // Figma 11 Home: date line, Display greeting, 44 px bell on surface.
    final header = Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(longDate(date), (ty) => ty.bodyS, color: ds.text2),
        Tx('$hello, $name', (ty) => ty.display, max: 2),
        if (h['identity'] != null) Tx('“${h['identity']}”', (ty) => ty.caption.copyWith(fontStyle: FontStyle.italic), color: ds.brand, max: 1),
      ])),
      if (ref.watch(a11yProvider).voiceFirst && ref.on('platform.a11y.voiceFirst')) ...[CircleBtn(LucideIcons.volume2, bg: ds.surface, label: t('Read my day aloud', 'আমার দিন পড়ে শোনান'), onTap: () => Voice.speak(
          '$hello, $name. ${t('Your score is ${sc.score}.', 'আপনার স্কোর ${n(sc.score)}।')} ${leftLine()} ${pending.take(5).map((x) => lx(x['title'])).join('. ')}', force: true)), gap8],
      UiKey('home.bell', child: CircleBtn(LucideIcons.bell, bg: ds.surface, dot: (h['unread'] ?? 0) > 0, label: t('Notifications', 'নোটিফিকেশন'), onTap: () => context.push('/inbox'))),
    ]);

    // Figma ScoreCard: radius 28, "Today's score" pill, 56 px number over /100, first-task line, streak + 7-day chips, Joy companion top-right.
    final firstLine = nextUp != null
        ? t('Next: ${lx(nextUp['title'])}. I am right here with you.', 'আজ প্রথম কাজ: ${lx(nextUp['title'])}। আমি পাশেই আছি।')
        : leftLine();
    final week7 = [for (final d in week) if (d['score'] != null) (d['score'] as num)];
    final weekAvg = week7.isEmpty ? 0 : (week7.reduce((a, b) => a + b) / week7.length).round();
    final scoreCard0 = GestureDetector(onTap: () => context.go('/report'), child: Stack(clipBehavior: Clip.none, children: [
      Container(
        width: double.infinity, padding: const EdgeInsets.fromLTRB(20, 20, 20, 20),
        decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), boxShadow: ds.cardShadow),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SoftPill(t('Today’s score', 'আজকের স্কোর')), gap8,
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Tx(n(sc.score), (ty) => ty.number),
            Padding(padding: const EdgeInsets.only(left: 6, bottom: 12), child: Tx('/${n(100)}', (ty) => ty.bodyL, color: ds.text2)),
          ]),
          gap4,
          Padding(padding: const EdgeInsets.only(right: 70), child: Tx(firstLine, (ty) => ty.bodyS, color: ds.text2, max: 3)),
          gap12,
          Wrap(spacing: 8, runSpacing: 8, children: [
            SoftPill(t('${h['streak']}-day streak', '${n(h['streak'])} দিনের ধারা'), icon: LucideIcons.flame, bg: ds.accentSoft, fg: ds.accentStrong),
            SoftPill(t('$weekAvg% in 7 days', '৭ দিনে ${n(weekAvg)}%'), icon: LucideIcons.clock, bg: ds.muted, fg: ds.text2),
          ]),
        ]),
      ),
      const Positioned(top: -28, right: 4, child: IgnorePointer(child: Companion(mood: 'joy', size: 150))),
    ]));

    // Figma: "How is your mind today?" with four mood pills (Joy, Calm, Worried, Sad).
    const moodKeys = ['joy', 'calm', 'worried', 'sad'];
    const moodVals = [5, 4, 2, 1];
    final todayMood = h['mood'] as int?;
    final moodIdx = todayMood == null ? -1 : todayMood >= 5 ? 0 : todayMood >= 3 ? 1 : todayMood == 2 ? 2 : 3;
    final moodPills = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Sec(t('How is your mind today?', 'আজ মন কেমন?'), sub: t('Tap one, your companion will reply', 'একটিতে ট্যাপ করুন, সঙ্গী সেভাবে কথা বলবে')), gap12,
      LayoutBuilder(builder: (c, box) {
        final w = ((box.maxWidth - 3 * 10) / 4).clamp(64.0, 96.0);
        return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          for (var i = 0; i < 4; i++) MoodPill(moodNames4()[i], moodKeys[i], width: w, height: w * 1.55, selected: moodIdx == i,
              onTap: () => context.push('/mood?m=${moodVals[i]}')),
        ]);
      }),
    ]);

    final msgCard = msg == null || !ref.on('ai.chat') ? null : Box(onTap: () => context.go('/companion'), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      IconBadge(LucideIcons.sparkles, bg: ds.warningSoft, fg: tone(context, 2).$2), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('FROM YOUR COMPANION', 'আপনার সঙ্গীর কাছ থেকে'), (ty) => ty.caption, color: ds.brand), gap4,
        Tx(lx(msg['body']), (ty) => ty.bodyM),
      ])),
    ]));

    final scoreCard = UiKey('home.score', child: scoreCard0);
    final tasks0 = all.isEmpty
        ? Column(children: [
            Empty(t('Today’s list is still empty', 'আজকের তালিকা এখনো খালি'), t('Pick tasks from a routine, or write your own.', 'রুটিন থেকে কাজ বেছে নিন, অথবা নিজের কাজ লিখুন।'), mood: 'wave'),
            Btn(t('Add a task', 'কাজ যোগ করুন'), onTap: () => context.push('/task/new')), gap8,
            Btn(t('Browse routines', 'রুটিন দেখুন'), kind: BtnKind.secondary, onTap: () => context.go('/programs')),
          ])
        : Column(children: [
            Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(children: [
              Expanded(child: Tx(t('Today’s tasks', 'আজকের কাজ'), (ty) => ty.h2)),
              Tx(t('${sc.done}/${sc.total} done', '${n(sc.done)}/${n(sc.total)} শেষ'), (ty) => ty.bodyS, color: ds.text2),
            ])),
            circleGroups(),
            taskGroup('MORNING', t('Morning', 'সকাল')), taskGroup('AFTERNOON', t('Afternoon', 'দুপুর')), taskGroup('EVENING', t('Evening', 'সন্ধ্যা')),
            Row(children: [
              Expanded(child: UiKey('home.add', child: Btn(t('Add task', 'কাজ যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () => context.push('/task/new')))),
              if (h['closed'] != true && (left == 0 || part == 'EVENING' || part == 'NIGHT')) ...[gap12, Expanded(child: Btn(t('Close your day', 'দিন শেষ করুন'), kind: BtnKind.secondary, onTap: () => context.push('/close-day')))],
            ]),
          ]);
    final tasks = UiKey('home.daylist', child: tasks0);

    final areas = Column(children: [
      Sec(t('Your life areas', 'আপনার জীবনের দিকগুলো'), action: t('See all', 'সব দেখুন'), onAction: () => context.go('/programs')), gap12,
      Grid2([for (final (i, x) in tiles.indexed) PhotoCard(x['image'], catName(x['key']), lx(x['sub']), textBg: tileTones[i % 6], h: 96, onTap: () => context.push(x['route']))], cols: wide ? 3 : 2),
    ]);

    final surveyCard = survey == null || survey['done'] == true || !ref.on('onboarding.survey') ? null : Box(color: ds.infoSoft, onTap: () => context.push('/survey'), child: Row(children: [
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Life Survey · Day ${survey['day']} of ${survey['total']}', 'জীবন জরিপ · ${n(survey['total'])} দিনের ${n(survey['day'])} নম্বর দিন'), (ty) => ty.titleS.copyWith(fontSize: 16)),
        Tx(t('One short question shapes tomorrow’s plan', 'একটি ছোট প্রশ্ন আগামীকালের পরিকল্পনা সাজায়'), (ty) => ty.caption, color: ds.text2),
      ])),
      Icon(LucideIcons.chevronRight, size: 20, color: ds.icon),
    ]));

    final lessonCard = Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
      if (ref.on('onboarding.firstWeek')) RowTile(t('Daily lesson', 'আজকের পাঠ'), icon: LucideIcons.bookOpen, sub: t('Two minutes, one useful idea', 'দুই মিনিটে একটি কাজের ভাবনা'), chev: true, onTap: () => context.push('/lesson')),
      RowTile(t('Weekly review', 'সাপ্তাহিক পর্যালোচনা'), icon: LucideIcons.chartColumn, toneIndex: 1, sub: t('Your last seven days on one page', 'গত সাত দিন এক পাতায়'), chev: true, onTap: () => context.push('/review')),
    ]));

    final easy = h['easyMode'] == true;
    final circles = (h['circles'] as List?) ?? const [];
    // The day's festival colour goes to the theme, and is cleared on a day without one.
    syncFestivalAccent(context, ref, h['festival'] as Map?);
    final banners = <Widget>[
      if (h['festival'] != null) FestivalBanner(h['festival'] as Map),
      const PregnancyHomeCard(),
      const BatteryGuideCard(),
      if (h['lifePlan'] != false) const LevelOfferCard(),
      if (h['lifePlan'] == false && ref.on('core.onboarding')) const LifePlanBanner(),
      if (h['sick'] == true) Box(color: ds.infoSoft, shadow: false, onTap: () => context.push(ref.routeShown('/sick') ? '/sick' : '/me/health/plan'), child: Row(children: [
        const Icon(LucideIcons.thermometer, color: Ds.info), gap12,
        Expanded(child: Tx(t('Feeling unwell: exercise is paused and today is gentle. Get well soon.', 'শরীর খারাপ: ব্যায়াম বন্ধ, আজকের দিন হালকা। দ্রুত সুস্থ হোন।'), (ty) => ty.bodyM)),
      ])),
      if (h['trip'] != null && ref.routeShown('/trips')) Box(color: ds.infoSoft, shadow: false, onTap: () => context.push('/trips/${h['trip']['id']}'), child: Row(children: [
        const Icon(LucideIcons.luggage, color: Ds.info), gap12,
        Expanded(child: Tx(t('On the trip to ${h['trip']['destination']} · day ${h['trip']['day']} of ${h['trip']['days']}. Exercise rests and prayer times follow the place.', '${h['trip']['destination']} ভ্রমণে · দিন ${n(h['trip']['day'])}/${n(h['trip']['days'])}। ব্যায়াম বিশ্রামে, নামাজের সময় ওই জায়গা অনুযায়ী।') + (h['trip']['tz'] == null ? '' : t(' Your day runs on the local time there.', ' আপনার দিন ওখানকার স্থানীয় সময়ে চলছে।')), (ty) => ty.label, max: 4)),
        const Icon(LucideIcons.chevronRight, size: 18),
      ])),
      if (h['recoveryUntil'] != null) Box(color: ds.successSoft, shadow: false, onTap: () => context.push('/me/coach'), child: Row(children: [
        const Icon(LucideIcons.leaf, color: Ds.success), gap12,
        Expanded(child: Tx(t('Recovery mode until ${shortDate(parseDay(h['recoveryUntil'])!)}: just your top 3 tasks count.', '${shortDate(parseDay(h['recoveryUntil'])!)} পর্যন্ত রিকভারি মোড: শুধু সেরা ৩টি কাজ গোনা হবে।'), (ty) => ty.bodyM)),
      ])),
      if (h['ramadan'] != null && ref.on('faith.ramadan')) Box(color: ds.primarySoft, shadow: false, onTap: () => context.push('/festivals'), child: Row(children: [
        Icon(LucideIcons.moonStar, color: ds.brand), gap12,
        Expanded(child: Tx(t('Ramadan Mubarak · day ${h['ramadan']['day']}. Your day follows the Ramadan schedule.', 'রমজান মোবারক · দিন ${n(h['ramadan']['day'])}। আপনার দিন রমজানের সময়সূচিতে চলছে।'), (ty) => ty.bodyM)),
      ])),
      if (h['safety'] != null && h['safety'] != 'GREEN') Box(color: h['safety'] == 'RED' ? ds.dangerSoft : ds.warningSoft, shadow: false, onTap: () => context.push('/me/health/plan'), child: Row(children: [
        Icon(LucideIcons.shieldAlert, color: h['safety'] == 'RED' ? Ds.danger : tone(context, 2).$2), gap12,
        Expanded(child: Tx(h['safety'] == 'RED' ? t('Safety: today’s plan is limited for your health. Tap to see why.', 'নিরাপত্তা: আপনার স্বাস্থ্যের জন্য আজকের পরিকল্পনা সীমিত। কেন, দেখতে ট্যাপ করুন।') : t('Safety: take it easy today. Tap to see what to watch.', 'নিরাপত্তা: আজ একটু ধীরে। কী খেয়াল রাখবেন দেখতে ট্যাপ করুন।'), (ty) => ty.bodyM)),
      ])),
      const ReengageCard(),
      if (ref.on('health.cycle')) const CycleTile(),
      const RefillTile(),
    ];
    final circleRow = circles.isEmpty || !ref.on('social.circles') ? null : SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
      for (final c in circles) Padding(padding: const EdgeInsets.only(right: 8), child: Pill('${c['emoji'] ?? '🌱'} ${c['name']}', onTap: () => context.push('/circles/${c['id']}'))),
      if (ref.on('social.leaderboard')) Pill(t('Leaderboard', 'লিডারবোর্ড'), icon: LucideIcons.trophy, onTap: () => context.push('/leaderboard')),
    ]));

    Future<void> refresh() { ref.reload(['/reengage', '/faith/today']); return ref.refresh(getProvider('/home').future); }
    // M54 (L.2): admin orders and hides the Home sections in App controls -> Home layout (AppConfig home.layout).
    final parts = <String, List<Widget>>{
      'score': [scoreCard], 'now': [const NowStack()], 'mood': [moodPills], 'banners': banners, 'daylist': [tasks], 'circles': [?circleRow], 'companion': [?msgCard],
      'tiles': [areas], 'survey': [?surveyCard], 'lesson': [lessonCard], 'story': [const StoryHomeCard()], 'wisdom': [const WisdomCardTile()],
    };
    final layout = [for (final s in ((ref.watch(configProvider).value?['home.layout']?['sections'] ?? const []) as List)) if (s is Map && parts.containsKey(s['key'])) s];
    final order = [for (final s in layout) if (s['on'] != false) s['key'] as String, for (final k in parts.keys) if (!layout.any((s) => s['key'] == k)) k];
    List<Widget> laid({Set<String> skip = const {}}) => [for (final k in order) if (!skip.contains(k)) ...parts[k]!];
    // Figma F1B-F4B: people with a faith theme get the faith Home on phones.
    final faith = ref.watch(lookProvider).faith;
    if (faith != Faith.general && !wide) {
      final faithTasks = [for (final x in rawGroups.values.expand((e) => e)) if (x['category'] == 'FAITH' && x['hidden'] != true) (x as Map)];
      final rest = easy ? laid(skip: const {'score', 'now', 'circles', 'companion', 'tiles', 'survey', 'lesson', 'wisdom'}) : [...laid(skip: const {'score', 'now'}), const AdBanner('HOME_BANNER')];
      return Scaffold(backgroundColor: ds.canvas, body: RefreshIndicator(onRefresh: refresh, color: ds.primary, edgeOffset: MediaQuery.paddingOf(context).top,
        child: ListView(padding: EdgeInsets.zero, children: [
          FaithHomeTop(h: h, score: sc.score, faithTasks: faithTasks),
          Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(children: [
            for (final (i, w) in rest.indexed) ...[if (i > 0) gap16, w],
          ])),
        ])));
    }
    if (easy && !wide) {
      return MediaQuery(data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(1.15)), child: Screen(onRefresh: refresh, top: header, children: [
        scoreCard, const NowStack(), moodPills, ...banners, tasks,
        Btn(t('Turn off Easy Mode', 'সহজ মোড বন্ধ করুন'), kind: BtnKind.text, onTap: () => context.push('/areas')),
      ]));
    }
    if (wide) {
      return Screen(onRefresh: refresh, top: header, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Column(children: [gap24, scoreCard, gap16, moodPills, gap16, for (final b in banners) Padding(padding: const EdgeInsets.only(bottom: 16), child: b), ?circleRow, if (circleRow != null) gap16, ?msgCard])),
          gap16,
          Expanded(child: tasks),
        ]),
        areas, ?surveyCard, lessonCard, const AdBanner('HOME_BANNER'),
      ]);
    }
    return Screen(onRefresh: refresh, top: header, children: [...laid(), const AdBanner('HOME_BANNER')]);
  }
}

// ---- Score ---------------------------------------------------------------------------------------------------------

class ScoreScreen extends ConsumerWidget {
  const ScoreScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/days', (hist) => Load('/home', (home) {
        final ds = context.ds;
        final days = (hist['days'] as List);
        final last7 = days.length > 7 ? days.sublist(days.length - 7) : days;
        final ticks = ref.watch(ticksProvider);
        final all = [for (final g in (home['groups'] as Map).values) for (final x in g as List) _withTicks(x, ticks)];
        final sc = scoreOf(all);
        final act7 = last7.where((d) => num0(d['done']) > 0).length;
        final c7 = last7.isEmpty ? 0 : (act7 * 100 / 7).round();
        final streak = num0(home['streak']).toInt();
        final orange = ds.accentStrong;
        return Screen(back: true, title: t('Score and streak', 'স্কোর ও ধারা'), children: [
          Box(pad: const EdgeInsets.symmetric(vertical: 24, horizontal: 16), child: Column(children: [
            ScoreRing(sc.score, size: 168), gap12,
            Tx(t('Today’s score · out of 100', 'আজকের স্কোর · ১০০-এর মধ্যে'), (ty) => ty.bodyS, color: ds.text2), gap12,
            Wrap(spacing: 8, children: [
              SoftPill(t('$c7% in 7 days', '৭ দিনে ${n(c7)}%'), bg: ds.muted, fg: ds.text2),
              SoftPill(t('${home['consistency30']}% in 30 days', '৩০ দিনে ${n(home['consistency30'])}%'), bg: ds.muted, fg: ds.text2),
            ]),
          ])),
          Box(color: ds.accentSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: orange, shape: BoxShape.circle), child: const Icon(LucideIcons.flame, color: Colors.white, size: 22)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('$streak-day streak', '${n(streak)} দিনের ধারা'), (ty) => ty.h2),
                Tx(t('Do at least one task a day to keep it going', 'দিনে অন্তত একটি কাজ করলেই ধারা থাকে'), (ty) => ty.bodyS, color: ds.text2),
              ])),
            ]),
            gap16,
            SizedBox(height: 86, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              for (final d in last7) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 5), child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                Container(height: 20 + 46 * (num0(d['score']) / 100).clamp(0, 1).toDouble(), decoration: BoxDecoration(color: num0(d['done']) > 0 ? orange.withValues(alpha: .75) : ds.track, borderRadius: BorderRadius.circular(8))),
                gap4, Tx(dayShort(parseDay(d['date'])!).characters.first, (ty) => ty.caption, color: orange),
              ]))),
            ])),
          ])),
          Group([
            RowTile(t('Streak freezes left', 'ফ্রিজ দিন বাকি'), icon: LucideIcons.shield, sub: t('A missed day uses one, so the streak does not break', 'খারাপ দিনে ধারা ভাঙবে না'),
                trailText: hist['frozenToday'] == true ? t('Resting today', 'আজ বিশ্রাম') : '${n(hist['freezesLeft'] ?? 0)}/${n(hist['freezes'] ?? 2)}',
                onTap: hist['frozenToday'] == true || num0(hist['freezesLeft']) <= 0 ? null : () => useFreeze(context, ref, num0(hist['freezesLeft']).toInt())),
            RowTile(t('How the score works', 'স্কোর কীভাবে হিসাব হয়'), icon: LucideIcons.circleQuestionMark, chev: true, onTap: () => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Each task has points. Your score is the points you finished out of the points planned for today. Rested tasks are left out, so a rest never hurts. Each month you get streak freezes that save your streak on a missed day.',
                  'প্রতিটি কাজের পয়েন্ট আছে। আজকের পরিকল্পিত পয়েন্টের মধ্যে যতটা শেষ করেছেন সেটাই স্কোর। বিশ্রামে রাখা কাজ বাদ যায়, তাই বিশ্রাম নিলে ক্ষতি হয় না। প্রতি মাসে কিছু ফ্রিজ দিন পান, কোনো দিন বাদ গেলে সেটা ধারা বাঁচায়।'), (ty) => ty.bodyM),
              gap16,
            ]), title: t('How the score works', 'স্কোর কীভাবে হিসাব হয়'))),
            if (ref.on('growth.shareCards')) RowTile(t('Share today', 'আজকের স্কোর শেয়ার'), icon: LucideIcons.share2, chev: true, onTap: () => shareCard(context, ref, 'SCORE', {'score': sc.score}, t('My DayScore today: ${sc.score}', 'আজ আমার DayScore: ${sc.score}'))),
          ]),
        ]);
      }));
}

/// Figma 18 · History Calendar: a month of daily scores (weeks start on Saturday) and the picked day below.
class HistoryScreen extends ConsumerStatefulWidget {
  const HistoryScreen({super.key});
  @override
  ConsumerState<HistoryScreen> createState() => _HistoryState();
}

class _HistoryState extends ConsumerState<HistoryScreen> {
  late DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  String? picked;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final last = DateTime(month.year, month.month + 1, 0);
    final now = DateTime.now();
    final today = ymd(now);
    final thisMonth = month.year == now.year && month.month == now.month;
    return Load('/days?from=${ymd(month)}&to=${ymd(last)}', (hist) {
      final byDate = {for (final d in (hist['days'] as List)) d['date'] as String: d};
      final sel = picked ?? (thisMonth ? ymd(now.subtract(const Duration(days: 1))) : byDate.keys.lastOrNull);
      // Saturday-first columns, as in the Figma calendar.
      final lead = (month.weekday + 1) % 7;
      final cells = <DateTime?>[for (var i = 0; i < lead; i++) null, for (var d = 1; d <= last.day; d++) DateTime(month.year, month.month, d)];
      while (cells.length % 7 != 0) { cells.add(null); }
      final heads = Lang.bn ? ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'] : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
      Widget cell(DateTime? d) {
        if (d == null) return const SizedBox(width: 40, height: 40);
        final k = ymd(d);
        final row = byDate[k];
        final future = k.compareTo(today) > 0;
        final score = num0(row?['score']).toInt();
        final has = row != null && num0(row['total']) > 0;
        final (Color bg, Color fg) = future || !has
            ? (ds.muted, ds.disabled)
            : score >= 80 ? (ds.primary, Colors.white) : score >= 60 ? (ds.primary.withValues(alpha: .45), Colors.white) : (ds.primarySoft, ds.text);
        return Semantics(button: true, label: '${longDate(d)}${has ? ', ${t('score', 'স্কোর')} ${n(score)}' : ''}', excludeSemantics: true, child: InkWell(
          borderRadius: BorderRadius.circular(12), onTap: future ? null : () => setState(() => picked = k),
          child: Container(width: 40, height: 40, alignment: Alignment.center,
              decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12), border: k == sel ? Border.all(color: ds.text, width: 2) : null),
              child: Tx(n(d.day), (ty) => ty.bodyS, color: fg)),
        ));
      }
      Widget legend(Color c, String s) => Row(mainAxisSize: MainAxisSize.min, children: [
            Container(width: 12, height: 12, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(4))), const SizedBox(width: 6), Tx(s, (ty) => ty.caption, color: ds.text2)]);
      Widget round(IconData i, VoidCallback? on) => Material(color: ds.muted, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: on,
          child: SizedBox.square(dimension: 34, child: Icon(i, size: 18, color: on == null ? ds.disabled : ds.icon))));
      return Screen(back: true, title: t('History', 'ইতিহাস'), gap: 14, children: [
        Container(
          padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              round(LucideIcons.chevronLeft, () => setState(() { month = DateTime(month.year, month.month - 1); picked = null; })),
              Expanded(child: Tx('${monthName(month.month)} ${n(month.year)}', (ty) => ty.titleS, align: TextAlign.center)),
              round(LucideIcons.chevronRight, thisMonth ? null : () => setState(() { month = DateTime(month.year, month.month + 1); picked = null; })),
            ]),
            const SizedBox(height: 12),
            LayoutBuilder(builder: (_, c) {
              final gap = ((c.maxWidth - 7 * 40) / 6).clamp(2.0, 12.0);
              return Column(children: [
                Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [for (final h in heads) SizedBox(width: 40, child: Tx(h, (ty) => ty.caption, color: ds.disabled, align: TextAlign.center))]),
                for (var w = 0; w < cells.length; w += 7) Padding(padding: EdgeInsets.only(top: gap.clamp(2.0, 6.0)), child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [for (var i = 0; i < 7; i++) cell(cells[w + i])])),
              ]);
            }),
            const SizedBox(height: 12),
            Wrap(spacing: 12, runSpacing: 6, children: [legend(ds.primary, '${n(80)}+'), legend(ds.primary.withValues(alpha: .45), '${n(60)}–${n(79)}'), legend(ds.primarySoft, t('Under 60', '${n(60)}-এর কম'))]),
          ]),
        ),
        if (sel != null && byDate.containsKey(sel)) Load('/days/$sel', bare: true, (day) {
          final tasks = (day['tasks'] as List);
          final done = tasks.where((x) => x['status'] == 'DONE').length;
          final d = parseDay(sel)!;
          return Container(
            padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx('${n(d.day)} ${monthName(d.month)}, ${dayName(d)}', (ty) => ty.titleS),
                  Tx(tasks.isEmpty ? t('Nothing was planned', 'কিছুই পরিকল্পনা ছিল না') : t('$done of ${tasks.length} tasks', '${n(tasks.length)}টির মধ্যে ${n(done)}টি কাজ'), (ty) => ty.bodyS),
                ])),
                ScoreRing(num0(day['score']).toInt(), size: 56),
              ]),
              if (tasks.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final x in tasks) Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                    decoration: BoxDecoration(color: x['status'] == 'DONE' ? ds.primarySoft : ds.muted, borderRadius: BorderRadius.circular(999)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      if (x['status'] == 'DONE') ...[Icon(LucideIcons.check, size: 15, color: ds.primary), const SizedBox(width: 6)],
                      Tx(lx(x['title']), (ty) => ty.caption, color: x['status'] == 'DONE' ? ds.primary : ds.text2),
                    ]),
                  ),
                ]),
              ],
              if ((day['note'] ?? '').toString().isNotEmpty) ...[const SizedBox(height: 10), Tx('“${day['note']}”', (ty) => ty.bodyS)],
            ]),
          );
        }),
      ]);
    });
  }
}

/// Figma 17 · Day Wrap-up (Night): always on the dark theme of the person's faith.
class CloseDayScreen extends ConsumerStatefulWidget {
  const CloseDayScreen({super.key});
  @override
  ConsumerState<CloseDayScreen> createState() => _CloseDayState();
}

class _CloseDayState extends ConsumerState<CloseDayScreen> {
  bool busy = false;
  final moved = <String>{};
  @override
  Widget build(BuildContext context) {
    final faith = ref.watch(lookProvider.select((l) => l.faith));
    final code = Localizations.localeOf(context).languageCode;
    return Theme(data: buildTheme(Ds.of(faith, dark: true), code), child: Builder(builder: (context) => Load('/home', (h) {
          final ds = context.ds;
          final ticks = ref.watch(ticksProvider);
          final all = [for (final g in (h['groups'] as Map).values) for (final x in g as List) _withTicks(x, ticks)];
          final sc = scoreOf(all);
          final done = all.where((x) => x['status'] == 'DONE').toList();
          final open = all.where((x) => x['status'] == 'PENDING').toList();
          final date = h['date'] as String;
          final week = (h['week'] as List? ?? const []);
          final ti = week.indexWhere((d) => d['today'] == true);
          final yest = ti > 0 ? week[ti - 1]['score'] as num? : null;
          final streak = num0(h['streak']).toInt();
          final diff = yest == null ? null : sc.score - yest.toInt();
          final line = [
            if (diff != null && diff > 0) t('$diff more than yesterday.', 'গতকালের চেয়ে ${n(diff)} বেশি।'),
            if (diff != null && diff < 0) t('${-diff} less than yesterday. That is fine.', 'গতকালের চেয়ে ${n(-diff)} কম। সমস্যা নেই।'),
            if (diff == 0) t('Same as yesterday.', 'গতকালের সমান।'),
            if (streak > 1) t('$streak-day streak.', '${n(streak)} দিনের ধারা।'),
            if (diff == null && streak <= 1) t('You finished ${sc.done} of ${sc.total}.', '${n(sc.total)}টির মধ্যে ${n(sc.done)}টি হয়েছে।'),
          ].join(' ');
          final first = open.isEmpty ? null : lx(open.first['title']);
          final say = open.isEmpty
              ? t('Everything is done today. Well done. Now it is time to sleep.', 'আজকের সব কাজ হয়ে গেছে। খুব ভালো। এখন ঘুমের সময়।')
              : open.length == 1
                  ? t('$first is still open. It is written down. I will remind you tomorrow morning. Now it is time to sleep.', '$first বাকি থাকল — এটা লেখা থাকল। কাল সকালে মনে করিয়ে দেব। এখন ঘুমের সময়।')
                  : t('${open.length} things are still open. They are written down. I will remind you tomorrow morning. Now it is time to sleep.', '${n(open.length)}টি কাজ বাকি থাকল — লেখা থাকল। কাল সকালে মনে করিয়ে দেব। এখন ঘুমের সময়।');
          Widget pill(Map x) => Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.check, size: 15, color: ds.primary), const SizedBox(width: 6), Tx(lx(x['title']), (ty) => ty.caption, color: ds.primary)]),
              );
          return Scaffold(
            backgroundColor: ds.canvas,
            body: SafeArea(child: Column(children: [
              Expanded(child: ListView(padding: const EdgeInsets.all(16), children: [
                Column(children: [
                  const Companion(mood: 'calm', size: 120, portrait: true),
                  const SizedBox(height: 4),
                  Tx(t('Let’s wrap up the day', 'দিনটা গুটিয়ে নিই'), (ty) => ty.titleL.copyWith(fontSize: 29), align: TextAlign.center),
                  const SizedBox(height: 4),
                  Tx('${longDate(parseDay(date)!)} · ${clockOf(DateTime.now())}', (ty) => ty.bodyS, color: ds.text2, align: TextAlign.center),
                ]),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
                  child: Row(children: [
                    ScoreRing(sc.score, size: 76), const SizedBox(width: 14),
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Tx(t('Today’s score', 'আজকের স্কোর'), (ty) => ty.titleS), const SizedBox(height: 2),
                      Tx(line, (ty) => ty.bodyS, color: ds.text2),
                    ])),
                  ]),
                ),
                if (done.isNotEmpty) ...[
                  const SizedBox(height: 14), Tx(t('What got done', 'যা হয়েছে'), (ty) => ty.titleS), const SizedBox(height: 14),
                  Wrap(spacing: 8, runSpacing: 8, children: [for (final x in done) pill(x)]),
                ],
                if (open.isNotEmpty) ...[
                  const SizedBox(height: 14), Tx(t('Still open', 'যা বাকি থাকল'), (ty) => ty.titleS),
                  for (final (i, x) in open.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 14 : 8), child: Material(
                    color: ds.surface, borderRadius: BorderRadius.circular(14),
                    child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () => showTaskActions(context, ref, x, date),
                      child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), child: Row(children: [
                        Container(width: 28, height: 28, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: ds.track, width: 2))),
                        const SizedBox(width: 12),
                        Expanded(child: Tx(lx(x['title']), (ty) => ty.titleS)),
                        moved.contains(x['id'])
                            ? Tx(t('Tomorrow', 'কাল'), (ty) => ty.caption, color: ds.primary)
                            : InkWell(onTap: () async {
                                await logTask(ref, x['id'], 'MOVED', date: date);
                                if (mounted) setState(() => moved.add(x['id']));
                              }, child: Tx(t('Tomorrow morning?', 'কাল সকালে?'), (ty) => ty.caption, color: ds.text2)),
                      ]))),
                  )),
                ],
                const SizedBox(height: 14),
                if (h['closed'] != true) ...[const TomorrowCard(), const SizedBox(height: 14)],
                Container(
                  padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Container(width: 26, height: 26, decoration: BoxDecoration(color: ds.primary, borderRadius: BorderRadius.circular(13)), child: const Icon(LucideIcons.sparkles, size: 14, color: Colors.white)),
                      const SizedBox(width: 8), Tx(t('Companion', 'সঙ্গী'), (ty) => ty.titleS),
                    ]),
                    const SizedBox(height: 6),
                    Tx(say, (ty) => ty.bodyM),
                  ]),
                ),
              ])),
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Good night', 'শুভ রাত্রি'), busy: busy, onTap: () async {
                setState(() => busy = true);
                final ok = h['closed'] == true || await attempt(context, () async { await ref.api.post('/days/$date/close', {}); });
                if (ok) popupEvent('day_closed');
                if (!context.mounted) return;
                setState(() => busy = false);
                if (!ok) return;
                ref.reload(['/home', '/days']);
                // Figma P05: a great day gets a celebration with a share button.
                if (sc.score >= 70 && h['closed'] != true) {
                  final share = await showDialog<bool>(context: context, builder: (c) => AppDialog(celebrate: true,
                    title: t('Great! Today’s score ${sc.score}', 'দারুণ! আজকের স্কোর ${n(sc.score)}'),
                    body: streak > 1 ? t('A $streak-day streak is going. Tomorrow will be even better.', 'টানা ${n(streak)} দিনের ধারা চলছে। কাল আরও ভালো হবে।') : t('Tomorrow will be even better.', 'কাল আরও ভালো হবে।'),
                    actions: [Btn(t('Share', 'শেয়ার করুন'), onTap: () => Navigator.pop(c, true)), Btn(t('OK', 'ঠিক আছে'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]));
                  if (!context.mounted) return;
                  if (share == true) await shareCard(context, ref, 'SCORE', {'score': sc.score, 'streak': streak}, t('My DayScore today: ${sc.score}', 'আজ আমার DayScore: ${n(sc.score)}'));
                  if (context.mounted) context.pop();
                  return;
                }
                context.pop();
              })),
            ])),
          );
        })));
  }
}

// ---- Inbox, review, lesson, survey ---------------------------------------------------------------------------------

class ReviewScreen extends ConsumerWidget {
  const ReviewScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/review/weekly', (r) {
        final ds = context.ds;
        final days = r['days'] as List;
        final name = ref.watch(authProvider).firstName;
        final avg = r['avgScore'] as int;
        final title = avg >= 75 ? t('A good week, $name', 'ভালো একটি সপ্তাহ, $name') : avg >= 50 ? t('A steady week, $name', 'স্থির একটি সপ্তাহ, $name') : t('A gentle week, $name', 'হালকা একটি সপ্তাহ, $name');
        final cats = (r['byCategory'] as Map).entries.toList()..sort((a, b) => (b.value as int).compareTo(a.value as int));
        final from = parseDay(r['from'])!, to = parseDay(r['to'])!;
        final well = cats.isEmpty
            ? t('Showing up counts. Pick one small thing for next week.', 'চেষ্টা করাটাই বড় কথা। আগামী সপ্তাহের জন্য একটি ছোট কাজ বেছে নিন।')
            : t('You finished ${r['tasksDone']} tasks. Strongest area: ${catName(cats.first.key)} (${cats.first.value} done).', 'আপনি ${n(r['tasksDone'])}টি কাজ শেষ করেছেন। সবচেয়ে ভালো দিক: ${catName(cats.first.key)} (${n(cats.first.value)}টি)।');
        return Screen(back: true, title: t('Weekly review', 'সাপ্তাহিক পর্যালোচনা'), bottom: [Btn(t('Set next week’s focus', 'আগামী সপ্তাহের লক্ষ্য ঠিক করুন'), onTap: () => context.push('/goals'))], children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx('${shortDate(from)} – ${shortDate(to)}', (ty) => ty.caption, color: ds.text2), Tx(title, (ty) => ty.titleL)]),
          const Img('art-review', h: 150),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(crossAxisAlignment: CrossAxisAlignment.end, children: [Tx(n(avg), (ty) => ty.display), gap8, Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 8), child: Tx(t('average score this week', 'এ সপ্তাহের গড় স্কোর'), (ty) => ty.bodyM, color: ds.text2)))]), gap12,
            Bars([for (final d in days) (d['score'] ?? 0) / 100], [for (final d in days) dayShort(parseDay(d['date'])!).characters.first], highlight: days.indexWhere((d) => d['date'] == r['bestDay']?['date'])),
          ])),
          NoteCard(t('What went well', 'যা ভালো হয়েছে'), well, color: ds.successSoft),
          Stats([(n(r['streak']), t('Day streak', 'টানা দিন')), (r['avgMood'] == null ? '–' : n(r['avgMood']), t('Avg mood of 5', 'গড় মেজাজ (৫-এ)')), (taka(r['spent']), t('Spent', 'খরচ'))]),
          if (cats.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, e) in cats.indexed) RowTile(catName(e.key), icon: catIcon(e.key), toneIndex: i, trailText: t('${e.value} done', '${n(e.value)}টি')),
          ])),
        ]);
      });
}

class LessonScreen extends ConsumerStatefulWidget {
  const LessonScreen({super.key});
  @override
  ConsumerState<LessonScreen> createState() => _LessonState();
}

class _LessonState extends ConsumerState<LessonScreen> {
  int answer = -1;
  bool busy = false;
  @override
  Widget build(BuildContext context) => Load('/lessons/today', (l) {
        final ds = context.ds;
        if (l == null) return Screen(back: true, title: t('Daily lesson', 'আজকের পাঠ'), children: [Empty(t('No lesson today', 'আজ কোনো পাঠ নেই'), t('Come back tomorrow.', 'আগামীকাল আবার দেখুন।'))]);
        final quiz = l['quiz'] as Map?;
        final right = quiz != null && answer == quiz['answer'];
        final done = l['done'] == true;
        return Screen(back: true, title: t('Daily lesson', 'আজকের পাঠ'), action: t('2 min', '২ মিনিট'), bottom: [
          Btn(done ? t('Done for today', 'আজকের পাঠ শেষ') : t('Done · +5 points', 'শেষ · +৫ পয়েন্ট'), busy: busy, onTap: done ? null : () async {
            setState(() => busy = true);
            final ok = await attempt(context, () async { await ref.api.post('/lessons/${l['id']}/done'); });
            if (!context.mounted) return;
            setState(() => busy = false);
            if (ok) { ref.reload(['/lessons/today']); toast(context, t('Nice. +5 points', 'দারুণ। +৫ পয়েন্ট')); }
          }),
        ], children: [
          Img(l['imageKey'], h: 150),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(l['title']), (ty) => ty.titleL), gap4, Tx(t('${catName('${l['topic']}'.toUpperCase())} · lesson ${l['day']}', '${catName('${l['topic']}'.toUpperCase())} · পাঠ ${n(l['day'])}'), (ty) => ty.caption, color: ds.text2)]),
          Tx(lx(l['body']), (ty) => ty.bodyM),
          if (lx(l['tip']).isNotEmpty) NoteCard(t('Try it today', 'আজ চেষ্টা করুন'), lx(l['tip']), color: ds.successSoft),
          if (quiz != null) ...[
            Sec(t('Quick check', 'ছোট্ট যাচাই')),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(quiz['question']), (ty) => ty.titleS.copyWith(fontSize: 16)), gap8,
              for (final (i, o) in (quiz['options'] as List).indexed) InkWell(onTap: () => setState(() => answer = i), child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [Expanded(child: Tx(lx(o), (ty) => ty.bodyM)), RadioDot(answer == i)]))),
              if (answer >= 0) Padding(padding: const EdgeInsets.only(top: 8), child: Tx(right ? t('That is right.', 'ঠিক বলেছেন।') : t('Not quite. Have another look.', 'পুরোপুরি ঠিক নয়। আরেকবার দেখুন।'), (ty) => ty.label, color: right ? ds.textSuccess : Ds.danger)),
            ])),
          ],
        ]);
      });
}

/// Shown on Home after a few quiet days: one kind message at most once a day, with an offer of recovery mode.
class ReengageCard extends ConsumerWidget {
  const ReengageCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/reengage', (r) {
        final ds = context.ds;
        if (r['message'] == null) return const SizedBox.shrink();
        return Box(color: ds.warningSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(r['message']), (ty) => ty.bodyM), gap12,
          if (r['offerRecovery'] == true) Btn(t('Start small: recovery mode', 'ছোট করে শুরু: রিকভারি মোড'), kind: BtnKind.secondary, onTap: () async {
            await ref.api.post('/recovery/start');
            ref.reload(['/home', '/motivation']);
          }),
        ]));
      }, bare: true);
}


// ---- Mood check-in (Figma 12) --------------------------------------------------------------------------------------

List<String> moodNames4() => [t('Joyful', 'আনন্দ'), t('Calm', 'শান্ত'), t('Worried', 'চিন্তিত'), t('Low', 'মন খারাপ')];

class MoodScreen extends ConsumerStatefulWidget {
  const MoodScreen({super.key, this.initial});
  final int? initial;
  @override
  ConsumerState<MoodScreen> createState() => _MoodState();
}

class _MoodState extends ConsumerState<MoodScreen> {
  static const _keys = ['joy', 'calm', 'worried', 'sad'];
  static const _vals = [5, 4, 2, 1];
  int pick = -1;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final m = widget.initial;
    if (m != null) {
      pick = m >= 5 ? 0 : m >= 3 ? 1 : m == 2 ? 2 : 3;
      WidgetsBinding.instance.addPostFrameCallback((_) => _save());
    }
  }

  Future<void> _save() async {
    if (pick < 0) return;
    try { await ref.api.post('/r/moods', {'date': ymd(DateTime.now()), 'mood': _vals[pick]}); } catch (_) {}
    ref.reload(['/home', '/mind', '/r/moods']);
  }

  (String, String?, String?) get _reply => switch (pick) {
        0 => (t('Lovely. Let us use this energy well. Want to start your next task now?', 'দারুণ! এই শক্তিটা কাজে লাগাই। এখনই পরের কাজটা শুরু করবেন?'), t('Go to my tasks', 'আমার কাজে যাই'), null),
        1 => (t('A calm mind is a good place to work from. One task at a time today.', 'শান্ত মন নিয়ে কাজ করা সহজ। আজ একটি একটি করে কাজ।'), t('Go to my tasks', 'আমার কাজে যাই'), null),
        2 => (t('I hear you. Two slow minutes of breathing can loosen the worry a little.', 'বুঝতে পারছি। দুই মিনিট ধীরে শ্বাস নিলে দুশ্চিন্তা একটু হালকা হতে পারে।'), t('Breathe for 2 minutes', '২ মিনিট শ্বাস নিই'), 'breathe'),
        3 => (t('Not a great day, I understand. You do not have to do anything. Could you walk for five minutes? I will wait.', 'আজ মন ভালো নেই, বুঝলাম। কিছু করতে হবে না। পাঁচ মিনিট হেঁটে আসবেন? আমি অপেক্ষা করছি।'), t('Add a 5-minute walk', '৫ মিনিট হাঁটা যোগ করুন'), 'walk'),
        _ => (t('Pick the one closest to how you feel.', 'যেটা আপনার মনের সবচেয়ে কাছাকাছি, সেটা বেছে নিন।'), null, null),
      };

  Future<void> _act(String? kind) async {
    if (kind == 'walk') {
      setState(() => busy = true);
      final ok = await attempt(context, () async {
        await ref.api.post('/tasks', {'title': t('5-minute walk', '৫ মিনিট হাঁটা'), 'category': 'FITNESS', 'weight': 5, 'icon': 'footprints', 'rrule': 'FREQ=ONCE'});
      });
      if (!mounted) return;
      setState(() => busy = false);
      if (ok) { ref.reload(['/home']); toast(context, t('Added to today. Take it slow.', 'আজকের কাজে যোগ হলো। ধীরে ধীরে।'), kind: ToastKind.success); context.go('/home'); }
    } else if (kind == 'breathe') {
      context.push('/mind');
    } else {
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final (msg, act, kind) = _reply;
    return Screen(back: true, bottom: [
      if (act != null) Btn(act, busy: busy, onTap: () => _act(kind)),
      Btn(t('Just write it down', 'শুধু লিখে রাখুন'), kind: BtnKind.secondary, onTap: () => context.push('/notes')),
    ], children: [
      Tx(t('How is your mind today?', 'আজ মন কেমন আছে?'), (ty) => ty.h2.copyWith(fontSize: 28), align: TextAlign.center),
      Center(child: Companion(mood: pick < 0 ? 'wave' : _keys[pick], size: 190)),
      LayoutBuilder(builder: (c, box) {
        final w = ((box.maxWidth - 3 * 10) / 4).clamp(64.0, 96.0);
        return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          for (var i = 0; i < 4; i++) MoodPill(moodNames4()[i], _keys[i], width: w, height: w * 1.55, selected: pick == i, onTap: () { setState(() => pick = i); _save(); }),
        ]);
      }),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [IconBadge(LucideIcons.sparkles, size: 28, bg: ds.primarySoft, fg: ds.brand), gap8, Tx(t('Companion', 'সঙ্গী'), (ty) => ty.titleS)]), gap8,
        Tx(msg, (ty) => ty.bodyM),
      ])),
    ]);
  }
}

/// Figma P02: rest today with a streak freeze.
Future<void> useFreeze(BuildContext context, WidgetRef ref, int left) async {
  final ok = await showDialog<bool>(context: context, builder: (c) => AppDialog(
    icon: LucideIcons.snowflake, title: t('Use a freeze day today?', 'আজ ফ্রিজ দিন ব্যবহার করবেন?'),
    body: t('Your streak will not break. ${left - 1} freeze day${left - 1 == 1 ? '' : 's'} left this month.', 'আপনার ধারা ভাঙবে না। এই মাসে আর ${n(left - 1)}টি ফ্রিজ দিন বাকি থাকবে।'),
    actions: [
      Btn(t('Use a freeze', 'ফ্রিজ ব্যবহার করুন'), onTap: () => Navigator.pop(c, true)),
      Btn(t('No, keep it', 'না, থাক'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false)),
    ],
  ));
  if (ok != true || !context.mounted) return;
  if (await attempt(context, () => ref.api.post('/streak/freeze'))) {
    ref.reload(['/days', '/home']);
    if (context.mounted) toast(context, t('Rest today. Your streak is safe.', 'আজ বিশ্রাম নিন। ধারা নিরাপদ আছে।'), kind: ToastKind.success);
  }
}
