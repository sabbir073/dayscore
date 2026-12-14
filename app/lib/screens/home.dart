import '../core/a11y.dart';
import '../core/native.dart';
import '../core/p4.dart' show updateScoreWidget;
import '../ui/ads.dart';
import '../ui/kit.dart';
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
        return _Home(data);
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
            onWhy: () => context.push('/task/${x['id']}'),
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
      CircleBtn(LucideIcons.bell, bg: ds.surface, dot: (h['unread'] ?? 0) > 0, label: t('Notifications', 'নোটিফিকেশন'), onTap: () => context.push('/inbox')),
    ]);

    // Figma ScoreCard: radius 28, "Today's score" pill, 56 px number over /100, first-task line, streak + 7-day chips, Joy companion top-right.
    final firstLine = nextUp != null
        ? t('Next: ${lx(nextUp['title'])}. I am right here with you.', 'আজ প্রথম কাজ: ${lx(nextUp['title'])}। আমি পাশেই আছি।')
        : leftLine();
    final week7 = [for (final d in week) if (d['score'] != null) (d['score'] as num)];
    final weekAvg = week7.isEmpty ? 0 : (week7.reduce((a, b) => a + b) / week7.length).round();
    final scoreCard = GestureDetector(onTap: () => context.go('/report'), child: Stack(clipBehavior: Clip.none, children: [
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

    final tasks = all.isEmpty
        ? Column(children: [
            Empty(t('A quiet day is fine too', 'শান্ত একটি দিনও ভালো'), t('Add one small thing you want to do today, or pick a ready routine.', 'আজ করতে চান এমন একটি ছোট কাজ যোগ করুন, অথবা তৈরি রুটিন বেছে নিন।')),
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
              Expanded(child: Btn(t('Add task', 'কাজ যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () => context.push('/task/new'))),
              if (h['closed'] != true && (left == 0 || part == 'EVENING' || part == 'NIGHT')) ...[gap12, Expanded(child: Btn(t('Close your day', 'দিন শেষ করুন'), kind: BtnKind.secondary, onTap: () => context.push('/close-day')))],
            ]),
          ]);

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
    final banners = <Widget>[
      if (h['sick'] == true) Box(color: ds.infoSoft, shadow: false, onTap: () => context.push('/me/health/plan'), child: Row(children: [
        const Icon(LucideIcons.thermometer, color: Ds.info), gap12,
        Expanded(child: Tx(t('Feeling unwell: exercise is paused and today is gentle. Get well soon.', 'শরীর খারাপ: ব্যায়াম বন্ধ, আজকের দিন হালকা। দ্রুত সুস্থ হোন।'), (ty) => ty.bodyM)),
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
    // Figma F1B-F4B: people with a faith theme get the faith Home on phones.
    final faith = ref.watch(lookProvider).faith;
    if (faith != Faith.general && !wide) {
      final faithTasks = [for (final x in rawGroups.values.expand((e) => e)) if (x['category'] == 'FAITH' && x['hidden'] != true) (x as Map)];
      final rest = easy ? [moodPills, ...banners, tasks] : [moodPills, ...banners, tasks, ?circleRow, ?msgCard, areas, ?surveyCard, lessonCard, const AdBanner('HOME_BANNER')];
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
        scoreCard, moodPills, ...banners, tasks,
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
    return Screen(onRefresh: refresh, top: header, children: [
      scoreCard, moodPills, ...banners, tasks, ?circleRow, ?msgCard, areas, ?surveyCard, lessonCard, const AdBanner('HOME_BANNER'),
    ]);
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
                trailText: '${n(hist['freezesLeft'] ?? 0)}/${n(hist['freezes'] ?? 2)}'),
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

class HistoryScreen extends ConsumerStatefulWidget {
  const HistoryScreen({super.key});
  @override
  ConsumerState<HistoryScreen> createState() => _HistoryState();
}

class _HistoryState extends ConsumerState<HistoryScreen> {
  String? picked;
  @override
  Widget build(BuildContext context) => Load('/days', (hist) {
        final ds = context.ds;
        final days = (hist['days'] as List);
        final sel = picked ?? (days.isEmpty ? null : days.last['date'] as String);
        Color shade(dynamic d) {
          final s = (d['score'] ?? 0) as num;
          if ((d['total'] ?? 0) == 0 || s == 0) return ds.muted;
          return Color.lerp(ds.primarySoft, ds.accent, (s / 100).clamp(0.15, 1.0).toDouble())!;
        }
        return Screen(back: true, title: t('History', 'ইতিহাস'), children: [
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Last 30 days', 'গত ৩০ দিন'), (ty) => ty.titleS), gap12,
            Wrap(spacing: 6, runSpacing: 6, children: [
              for (final d in days) InkWell(onTap: () => setState(() => picked = d['date']), borderRadius: BorderRadius.circular(8),
                  child: Container(width: 26, height: 26, decoration: BoxDecoration(color: shade(d), borderRadius: BorderRadius.circular(7), border: d['date'] == sel ? Border.all(color: ds.brand, width: 2) : null))),
            ]), gap12,
            Tx(t('Darker means a fuller day. Light days are rest days.', 'গাঢ় রং মানে ভরপুর দিন। হালকা রঙের দিনগুলো বিশ্রামের।'), (ty) => ty.caption, color: ds.text2),
          ])),
          Stats([('${n(hist['consistency30'])}%', t('Consistency', 'ধারাবাহিকতা')), (n(hist['activeDays30']), t('Active days', 'সক্রিয় দিন')), (n(hist['avgScore30']), t('Avg score', 'গড় স্কোর'))]),
          if (sel != null) ...[
            Sec(longDate(parseDay(sel)!)),
            Load('/days/$sel', bare: true, (day) {
              final tasks = (day['tasks'] as List);
              if (tasks.isEmpty) return Empty(t('Nothing was planned', 'কিছুই পরিকল্পনা ছিল না'), t('A free day.', 'একটি মুক্ত দিন।'));
              return Column(children: [
                Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                  for (final (i, x) in tasks.indexed) RowTile(lx(x['title']), icon: x['status'] == 'DONE' ? LucideIcons.check : catIcon(x['category']), toneIndex: i, dim: x['status'] != 'DONE',
                      sub: switch (x['status']) { 'DONE' => '${t('Done', 'সম্পন্ন')}${x['time'] != null ? ' · ${clock(x['time'])}' : ''}', 'RESTED' => t('Rested', 'বিশ্রাম'), 'PAUSED' => t('Paused', 'বিরতি'), 'MOVED' => t('Moved', 'সরানো হয়েছে'), _ => t('Not done', 'হয়নি') },
                      trailText: x['status'] == 'DONE' ? '+${n(x['points'])}' : '—', trailColor: x['status'] == 'DONE' ? null : ds.disabled),
                ])),
                if ((day['note'] ?? '').toString().isNotEmpty) ...[gap16, NoteCard(t('Your note', 'আপনার নোট'), day['note'])],
              ]);
            }),
          ],
        ]);
      });
}

class CloseDayScreen extends ConsumerStatefulWidget {
  const CloseDayScreen({super.key});
  @override
  ConsumerState<CloseDayScreen> createState() => _CloseDayState();
}

class _CloseDayState extends ConsumerState<CloseDayScreen> {
  int feel = -1;
  final note = TextEditingController();
  bool busy = false;
  static const _feels = ['GREAT', 'GOOD', 'OKAY', 'TIRED', 'HARD'];
  @override
  Widget build(BuildContext context) => Load('/home', (h) {
        final ds = context.ds;
        final ticks = ref.watch(ticksProvider);
        final all = [for (final g in (h['groups'] as Map).values) for (final x in g as List) _withTicks(x, ticks)];
        final sc = scoreOf(all);
        final open = all.where((x) => x['status'] == 'PENDING').toList();
        final date = h['date'] as String;
        final words = sc.score >= 85 ? t('A strong day.', 'দারুণ একটি দিন।') : sc.score >= 60 ? t('A steady day.', 'স্থির একটি দিন।') : t('Tomorrow is a fresh start.', 'আগামীকাল নতুন শুরু।');
        return Screen(title: t('Close your day', 'দিন শেষ করুন'), sub: longDate(parseDay(date)!), bottom: [
          Btn(t('Close the day', 'দিন শেষ করুন'), busy: busy, onTap: () async {
            setState(() => busy = true);
            final ok = await attempt(context, () async { await ref.api.post('/days/$date/close', {'feel': feel < 0 ? null : _feels[feel], 'note': note.text.trim().isEmpty ? null : note.text.trim()}); });
            if (!context.mounted) return;
            setState(() => busy = false);
            if (ok) { ref.reload(['/home', '/days']); toast(context, t('Day closed. Rest well.', 'দিন শেষ হয়েছে। ভালো করে বিশ্রাম নিন।')); context.pop(); }
          }),
          Btn(t('Not yet', 'এখনো নয়'), kind: BtnKind.secondary, onTap: () => context.pop()),
        ], children: [
          Box(child: Column(children: [
            Big(n(sc.score), sub: t('Today’s score', 'আজকের স্কোর')), gap8,
            Tx(t('You finished ${sc.done} of ${sc.total} tasks. $words', '${n(sc.total)}টির মধ্যে ${n(sc.done)}টি কাজ শেষ করেছেন। $words'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
          ])),
          if (open.isNotEmpty) ...[
            Sec(t('Still open', 'এখনো বাকি')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (i, x) in open.indexed) RowTile(lx(x['title']), icon: ic(x['icon']), toneIndex: i, sub: t('Tap to move or rest', 'সরাতে বা বিশ্রামে রাখতে চাপুন'), chev: true, onTap: () => showTaskActions(context, ref, x, date)),
            ])),
          ],
          Sec(t('How was today?', 'আজ দিনটা কেমন গেল?')),
          Chips([t('Great', 'দারুণ'), t('Good', 'ভালো'), t('Okay', 'মোটামুটি'), t('Tired', 'ক্লান্ত'), t('Hard', 'কঠিন')], isOn: (i) => i == feel, onTap: (i) => setState(() => feel = i)),
          Field(t('One line about today (optional)', 'আজকের দিন নিয়ে এক লাইন (ঐচ্ছিক)'), note, hint: t('What went well?', 'কী ভালো হলো?'), lines: 3),
        ]);
      });
}

// ---- Inbox, review, lesson, survey ---------------------------------------------------------------------------------

class InboxScreen extends ConsumerWidget {
  const InboxScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/notifications', (rows) {
        final list = rows as List;
        final now = DateTime.now();
        final groups = <String, List>{};
        for (final x in list) {
          final d = DateTime.parse(x['createdAt']).toLocal();
          final diff = DateTime(now.year, now.month, now.day).difference(DateTime(d.year, d.month, d.day)).inDays;
          groups.putIfAbsent(diff <= 0 ? t('Today', 'আজ') : diff == 1 ? t('Yesterday', 'গতকাল') : t('Earlier', 'আগের'), () => []).add(x);
        }
        IconData icon(String? k) => switch (k) { 'REMINDER' => LucideIcons.bell, 'BILL' || 'BUDGET' => LucideIcons.wallet, 'STREAK' => LucideIcons.flame, 'COMPANION' => LucideIcons.sparkles, _ => LucideIcons.calendar };
        return Screen(title: t('Inbox', 'ইনবক্স'), back: true, action: list.any((x) => x['readAt'] == null) ? t('Mark all read', 'সব পড়া হয়েছে') : null, onAction: () async {
          await attempt(context, () => ref.api.post('/notifications/read', {}));
          ref.reload(['/notifications', '/home']);
        }, children: [
          if (list.isEmpty) Empty(t('All quiet', 'সব শান্ত'), t('Reminders and gentle nudges will show up here.', 'রিমাইন্ডার ও ছোট ছোট বার্তা এখানে দেখা যাবে।'), icon: LucideIcons.bell),
          for (final g in groups.entries) ...[
            Sec(g.key),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final (i, x) in g.value.indexed) RowTile(lx(x['title']), icon: icon(x['kind']), toneIndex: i, sub: lx(x['body']), trailText: clockOf(DateTime.parse(x['createdAt']).toLocal()),
                  trailColor: x['readAt'] == null ? null : context.ds.text2, onTap: () async { await ref.api.post('/notifications/read', {'id': x['id']}); ref.reload(['/notifications', '/home']); }),
            ])),
          ],
        ]);
      });
}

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

class SurveyScreen extends ConsumerStatefulWidget {
  const SurveyScreen({super.key});
  @override
  ConsumerState<SurveyScreen> createState() => _SurveyState();
}

class _SurveyState extends ConsumerState<SurveyScreen> {
  int pick = -1;
  final text = TextEditingController();
  bool busy = false;
  @override
  Widget build(BuildContext context) => Load('/survey/today', (s) {
        final ds = context.ds;
        final q = s['question'] as Map?;
        if (q == null) {
          return Screen(back: true, title: '', children: [StateView(icon: LucideIcons.partyPopper, title: t('Survey complete', 'জরিপ শেষ'), body: t('Thank you. Your plan now fits you better.', 'ধন্যবাদ। আপনার পরিকল্পনা এখন আরও মানানসই।'), action: t('Back to Home', 'হোমে ফিরুন'), onAction: () => context.pop())]);
        }
        final options = (q['options'] as List?) ?? const [];
        final canSave = options.isEmpty ? text.text.trim().isNotEmpty : pick >= 0;
        return Screen(back: true, title: '', bottom: [
          Btn(t('Save answer', 'উত্তর সেভ করুন'), busy: busy, onTap: !canSave ? null : () async {
            setState(() => busy = true);
            final ok = await attempt(context, () async { await ref.api.post('/survey/${q['id']}', {'value': options.isEmpty ? text.text.trim() : lx(options[pick])}); });
            if (!context.mounted) return;
            setState(() { busy = false; pick = -1; text.clear(); });
            if (ok) { ref.reload(['/survey/today', '/home']); toast(context, t('Saved. See you tomorrow.', 'সেভ হয়েছে। আগামীকাল দেখা হবে।')); context.pop(); }
          }),
          Btn(t('Skip for today', 'আজ বাদ দিন'), kind: BtnKind.text, onTap: () => context.pop()),
        ], children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('LIFE SURVEY · DAY ${s['day']} OF ${s['total']}', 'জীবন জরিপ · দিন ${n(s['day'])} / ${n(s['total'])}'), (ty) => ty.caption, color: ds.brand), gap4,
            Tx(lx(q['question']), (ty) => ty.titleL), gap8,
            Tx(t('One or two short questions a day help us shape your plan. Skip any time.', 'প্রতিদিন এক-দুটি ছোট প্রশ্ন আপনার পরিকল্পনা সাজাতে সাহায্য করে। যেকোনো সময় বাদ দিতে পারেন।'), (ty) => ty.bodyM, color: ds.text2),
          ]),
          if (options.isEmpty) Field(t('Your answer', 'আপনার উত্তর'), text, lines: 3, onChanged: (_) => setState(() {})),
          for (final (i, o) in options.indexed) Box(color: pick == i ? ds.primarySoft : ds.surface, border: pick == i ? ds.accent : ds.border, radius: 16, onTap: () => setState(() => pick = i),
              child: Row(children: [Expanded(child: Tx(lx(o), (ty) => ty.titleS.copyWith(fontSize: 16))), if (pick == i) Icon(LucideIcons.check, size: 20, color: ds.brand)])),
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
