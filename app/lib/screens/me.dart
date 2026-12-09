import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ui/kit.dart';
import 'finance.dart' show askText;
import 'life.dart' show today;

class MeScreen extends ConsumerWidget {
  const MeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final a = ref.watch(authProvider);
    final stats = ref.watch(getProvider('/days')).value as Map?;
    final city = a.user?['profile']?['city'] ?? '';
    final rows = [
      (LucideIcons.wallet, t('Money', 'হিসাব'), '/finance'), (LucideIcons.house, t('Family', 'পরিবার'), '/family'), (LucideIcons.baby, t('Children', 'সন্তান'), '/kids'), (LucideIcons.link, t('My parents', 'আব্বু-আম্মু'), '/teen'), (LucideIcons.listTodo, t('Todos and notes', 'করণীয় ও নোট'), '/todos'), (LucideIcons.target, t('Goals', 'লক্ষ্য'), '/goals'),
      (LucideIcons.calendar, t('Important dates', 'গুরুত্বপূর্ণ তারিখ'), '/dates'), (LucideIcons.trophy, t('Achievements', 'অর্জন'), '/achievements'),
      (LucideIcons.users, t('Friends', 'বন্ধুরা'), '/friends'), (LucideIcons.usersRound, t('Circles', 'সার্কেল'), '/circles'), (LucideIcons.chartNoAxesColumn, t('Leaderboard', 'লিডারবোর্ড'), '/leaderboard'),
      (LucideIcons.medal, t('Badges', 'ব্যাজ'), '/badges'), (LucideIcons.chartLine, t('Progress', 'অগ্রগতি'), '/progress'), (LucideIcons.sparkle, t('Motivation and coach', 'অনুপ্রেরণা ও কোচ'), '/me/coach'),
      (LucideIcons.heartPulse, t('Health profile', 'স্বাস্থ্য প্রোফাইল'), '/me/health/plan'), (LucideIcons.layoutGrid, t('Life areas and Easy Mode', 'জীবনের দিক ও সহজ মোড'), '/areas'),
      (LucideIcons.heartHandshake, t('My people', 'আমার মানুষেরা'), '/people'), (LucideIcons.luggage, t('Trips', 'ভ্রমণ'), '/trips'), (LucideIcons.shoppingBasket, t('Monthly bazar', 'মাসের বাজার'), '/bazar'),
      (LucideIcons.house, t('Home chores', 'ঘরের কাজ'), '/chores'), (LucideIcons.sunrise, t('Daily routines', 'দৈনিক রুটিন'), '/routine-templates'), (LucideIcons.bookOpen, t('Read and learn', 'পড়ুন ও শিখুন'), '/articles'),
      (LucideIcons.bellRing, t('Reminders', 'রিমাইন্ডার'), '/reminders'), (LucideIcons.bell, t('Notifications and quiet hours', 'নোটিফিকেশন ও নীরব সময়'), '/notification-settings'),
      (LucideIcons.gift, t('Invite friends', 'বন্ধুদের আমন্ত্রণ'), '/invite'), (LucideIcons.shieldPlus, t('Safety and emergency', 'নিরাপত্তা ও জরুরি'), '/safety'),
      (LucideIcons.settings, t('Settings', 'সেটিংস'), '/settings'),
    ];
    return Screen(onRefresh: () async { await ref.read(authProvider.notifier).refreshMe(); ref.invalidate(getProvider('/days')); }, children: [
      InkWell(onTap: () => context.push('/profile'), borderRadius: BorderRadius.circular(16), child: Row(children: [
        Container(width: 56, height: 56, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(a.name.isEmpty ? '?' : a.name.characters.first.toUpperCase(), (ty) => ty.titleL, color: ds.brand)), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(a.user?['name'] ?? '', (ty) => ty.titleM),
          Tx('${a.premium ? t('Premium', 'প্রিমিয়াম') : t('Free plan', 'ফ্রি প্ল্যান')}${city.toString().isEmpty ? '' : ' · $city'}', (ty) => ty.caption, color: ds.text2),
        ])),
        Icon(LucideIcons.pencil, size: 18, color: ds.icon),
      ])),
      Stats([(n(stats?['streak'] ?? '–'), t('Day streak', 'টানা দিন')), (n(stats?['avgScore30'] ?? '–'), t('Avg score', 'গড় স্কোর')), (n(stats?['activeDays30'] ?? '–'), t('Active days', 'সক্রিয় দিন'))], colored: true),
      if (!a.premium) Box(color: ds.primary, onTap: () => context.push('/premium'), child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Try Premium', 'প্রিমিয়াম ব্যবহার করুন'), (ty) => ty.titleS, color: Colors.white), gap4,
          Tx(t('More companion messages, deeper reviews and unlimited goals.', 'আরও বেশি সঙ্গীর বার্তা, গভীর পর্যালোচনা ও সীমাহীন লক্ষ্য।'), (ty) => ty.caption, color: Colors.white70),
        ])),
        const Icon(LucideIcons.chevronRight, color: Colors.white, size: 20),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (i, r) in rows.where((r) => ref.routeShown(r.$3)).indexed) RowTile(r.$2, icon: r.$1, toneIndex: i, chev: true, onTap: () => context.push(r.$3)),
      ])),
    ]);
  }
}

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(authProvider);
    final s = ref.watch(settingsProvider);
    final modeName = switch (s.mode) { ThemeMode.light => t('Light', 'লাইট'), ThemeMode.dark => t('Dark', 'ডার্ক'), _ => t('Same as phone', 'ফোনের মতো') };
    return Screen(back: true, title: t('Settings', 'সেটিংস'), children: [
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('Account', 'অ্যাকাউন্ট'), icon: LucideIcons.user, sub: '${a.user?['name'] ?? ''} · ${a.user?['email'] ?? ''}', chev: true, onTap: () => context.push('/profile')),
        RowTile(t('Notifications', 'নোটিফিকেশন'), icon: LucideIcons.bell, toneIndex: 2, sub: t('Prayer, tasks, bills', 'নামাজ, কাজ, বিল'), chev: true, onTap: () => context.push('/notification-settings')),
        RowTile(t('Appearance', 'চেহারা'), icon: LucideIcons.sparkles, sub: modeName, chev: true, onTap: () => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
          for (final (m, label) in [(ThemeMode.system, t('Same as phone', 'ফোনের মতো')), (ThemeMode.light, t('Light', 'লাইট')), (ThemeMode.dark, t('Dark', 'ডার্ক'))])
            RowTile(label, trail: RadioDot(s.mode == m), onTap: () { ref.read(settingsProvider.notifier).setMode(m); Navigator.pop(c); }),
        ]))),
        RowTile(t('Language', 'ভাষা'), icon: LucideIcons.languages, toneIndex: 3, sub: s.locale == 'bn' ? 'বাংলা' : 'English', chev: true, onTap: () => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
          for (final (code, label) in [('bn', 'বাংলা'), ('en', 'English')]) RowTile(label, trail: RadioDot(s.locale == code), onTap: () { Navigator.pop(c); ref.read(settingsProvider.notifier).setLocale(code); ref.invalidate(getProvider); }),
        ]))),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('Prayer settings', 'নামাজের সেটিংস'), icon: LucideIcons.moon, chev: true, onTap: () => context.push('/prayer-settings')),
        RowTile(t('Subscription', 'সাবস্ক্রিপশন'), icon: LucideIcons.crown, toneIndex: 2, sub: a.premium ? t('Premium', 'প্রিমিয়াম') : t('Free plan', 'ফ্রি প্ল্যান'), chev: true, onTap: () => context.push('/premium')),
        RowTile(t('Devices', 'ডিভাইস'), icon: LucideIcons.smartphone, toneIndex: 3, chev: true, onTap: () => context.push('/devices')),
        RowTile(t('Privacy and data', 'গোপনীয়তা ও তথ্য'), icon: LucideIcons.shield, toneIndex: 1, chev: true, onTap: () => context.push('/data')),
        RowTile(t('Help and about', 'সাহায্য ও পরিচিতি'), icon: LucideIcons.circleQuestionMark, chev: true, onTap: () => context.push('/help')),
      ])),
      Btn(t('Sign out', 'সাইন আউট'), kind: BtnKind.secondary, onTap: () async {
        if (await confirm(context, t('Sign out?', 'সাইন আউট করবেন?'), t('Your data stays safe in your account.', 'আপনার তথ্য অ্যাকাউন্টে নিরাপদ থাকবে।'), t('Sign out', 'সাইন আউট'))) ref.read(authProvider.notifier).signOut();
      }),
    ]);
  }
}

class NotificationSettingsScreen extends ConsumerWidget {
  const NotificationSettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.settings;
    final items = [
      ('nPrayer', LucideIcons.moon, t('Prayer times', 'নামাজের সময়'), t('5 reminders a day', 'দিনে ৫টি রিমাইন্ডার'), true), ('nTasks', LucideIcons.check, t('Task reminders', 'কাজের রিমাইন্ডার'), t('At the time you set', 'আপনার ঠিক করা সময়ে'), true),
      ('nBills', LucideIcons.wallet, t('Bills due', 'বিলের সময়'), t('2 days before', '২ দিন আগে'), true), ('nCompanion', LucideIcons.sparkles, t('Companion messages', 'সঙ্গীর বার্তা'), t('One a day', 'দিনে একটি'), true),
      ('nReview', LucideIcons.calendar, t('Weekly review', 'সাপ্তাহিক পর্যালোচনা'), t('Friday 8:00 PM', 'শুক্রবার রাত ৮টা'), false),
    ];
    return Screen(back: true, title: t('Notifications', 'নোটিফিকেশন'), children: [
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('All reminders', 'সব রিমাইন্ডার'), icon: LucideIcons.bellRing, sub: t('Turn everything on or off', 'সব চালু বা বন্ধ করুন'), trail: Sw(s['reminders'] != false, onChanged: (v) => ref.setSetting('reminders', v))),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        for (final (i, x) in items.indexed) RowTile(x.$3, icon: x.$2, toneIndex: i, sub: x.$4, dim: s['reminders'] == false, trail: Sw((s[x.$1] ?? x.$5) == true && s['reminders'] != false, onChanged: s['reminders'] == false ? null : (v) => ref.setSetting(x.$1, v))),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(t('Quiet hours', 'নীরব সময়'), icon: LucideIcons.moon, toneIndex: 3, sub: '${clock(s['quietFrom'] ?? '22:30')} – ${clock(s['quietTo'] ?? '05:00')}', chev: true, onTap: () async {
        final a = await pickTime(context, s['quietFrom'] ?? '22:30');
        if (a == null || !context.mounted) return;
        final b = await pickTime(context, s['quietTo'] ?? '05:00');
        if (b != null) ref.read(authProvider.notifier).saveSettings({'quietFrom': a, 'quietTo': b});
      })),
      Tx(t('Your choices are saved to your account. Phone notifications switch on with the store release of the app.', 'আপনার পছন্দ অ্যাকাউন্টে সেভ থাকে। ফোনের নোটিফিকেশন অ্যাপের স্টোর রিলিজের সাথে চালু হবে।'), (ty) => ty.caption, color: context.ds.text2),
    ]);
  }
}

class AchievementsScreen extends ConsumerWidget {
  const AchievementsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/achievements', (rows) {
        final ds = context.ds;
        final list = rows as List;
        final streak = (ref.watch(getProvider('/days')).value as Map?)?['streak'];
        final next = list.where((a) => a['earned'] != true).firstOrNull;
        final earned = list.where((a) => a['earned'] == true).length;
        return Screen(back: true, title: t('Achievements', 'অর্জন'), children: [
          Box(color: ds.primarySoft, child: Column(children: [Big(n(streak ?? earned), sub: streak != null ? t('day streak · keep it going', 'টানা দিন · চালিয়ে যান') : t('badges earned', 'ব্যাজ অর্জিত'))])),
          Sec(t('Badges · $earned of ${list.length}', 'ব্যাজ · ${n(list.length)}টির মধ্যে ${n(earned)}টি')),
          Grid2([
            for (final a in list) Box(pad: const EdgeInsets.all(12), radius: 16, child: Column(children: [
              IconBadge(ic(a['icon']), size: 52, bg: a['earned'] == true ? ds.primarySoft : ds.muted, fg: a['earned'] == true ? ds.brand : ds.disabled), gap8,
              Tx(lx(a['title']), (ty) => ty.caption, color: a['earned'] == true ? ds.text : ds.disabled, align: TextAlign.center, max: 2),
            ])),
          ], cols: 3),
          if (next != null) Box(child: RowTile(t('Next badge', 'পরের ব্যাজ'), icon: ic(next['icon']), sub: lx(next['title']))),
        ]);
      });
}

class GoalsScreen extends ConsumerStatefulWidget {
  const GoalsScreen({super.key});
  @override
  ConsumerState<GoalsScreen> createState() => _GoalsState();
}

class _GoalsState extends ConsumerState<GoalsScreen> {
  int tab = 0;
  @override
  Widget build(BuildContext context) => Load('/r/goals', (rows) {
        final ds = context.ds;
        final scope = tab == 0 ? 'MONTH' : 'YEAR';
        final list = (rows as List).where((g) => g['scope'] == scope).toList();
        Future<void> add() async {
          final title = await askText(context, t('New goal', 'নতুন লক্ষ্য'), t('What do you want to reach?', 'কী অর্জন করতে চান?'), hint: t('Walk on 20 days', '২০ দিন হাঁটা'));
          if (title == null || title.isEmpty || !context.mounted) return;
          final target = int.tryParse(await askText(context, title, t('Target number', 'লক্ষ্য সংখ্যা'), number: true, hint: '20') ?? '');
          if (target == null || !context.mounted) return;
          await attempt(context, () => ref.api.post('/r/goals', {'scope': scope, 'title': title, 'target': target, 'progress': 0, 'unit': t('times', 'বার'), 'icon': 'target'}));
          ref.reload(['/r/goals']);
        }
        return Screen(back: true, title: t('Goals', 'লক্ষ্য'), action: t('Add', 'যোগ'), onAction: add, children: [
          Chips([t('This month', 'এই মাস'), t('This year', 'এই বছর')], isOn: (i) => i == tab, onTap: (i) => setState(() => tab = i)),
          if (list.isEmpty) Empty(t('No goals here yet', 'এখানে এখনো কোনো লক্ষ্য নেই'), t('One clear goal is better than five vague ones.', 'পাঁচটি অস্পষ্ট লক্ষ্যের চেয়ে একটি স্পষ্ট লক্ষ্য ভালো।'), icon: LucideIcons.target),
          for (final (i, g) in list.indexed) () {
            final target = (g['target'] as num), prog = (g['progress'] as num);
            final pct = target == 0 ? 0 : (prog * 100 / target).round().clamp(0, 100);
            return Box(child: Column(children: [
              RowTile(g['title'], icon: ic(g['icon']), toneIndex: i, sub: t('$prog of $target ${g['unit'] ?? ''}', '${n(target)}-এর মধ্যে ${n(prog)} ${g['unit'] ?? ''}'), trailText: '${n(pct)}%'), gap8,
              Bar(pct / 100), gap8,
              Row(children: [
                Expanded(child: Btn(t('+1 progress', '+১ অগ্রগতি'), kind: BtnKind.soft, onTap: prog >= target ? null : () async { await attempt(context, () => ref.api.patch('/r/goals/${g['id']}', {'progress': prog + 1})); ref.reload(['/r/goals']); })),
                IconButton(onPressed: () async {
                  if (!await confirm(context, t('Remove this goal?', 'এই লক্ষ্যটি মুছবেন?'), g['title'], t('Remove', 'মুছুন'), danger: true)) return;
                  await ref.api.delete('/r/goals/${g['id']}'); ref.reload(['/r/goals']);
                }, icon: Icon(LucideIcons.trash2, size: 18, color: ds.icon)),
              ]),
            ]));
          }(),
          NoteCard(t('Companion tip', 'সঙ্গীর পরামর্শ'), t('Small daily steps reach big goals. Tie each goal to one task in your day.', 'প্রতিদিনের ছোট পদক্ষেপেই বড় লক্ষ্য পূরণ হয়। প্রতিটি লক্ষ্যকে দিনের একটি কাজের সাথে যুক্ত করুন।')),
        ]);
      });
}

class DatesScreen extends ConsumerWidget {
  const DatesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/dates', (rows) {
        final ds = context.ds;
        final now = DateTime.now(), day0 = DateTime(now.year, now.month, now.day);
        DateTime nextOf(Map x) {
          final d = parseDay(x['date'])!;
          if (x['repeatYearly'] != true) return d;
          var nx = DateTime(now.year, d.month, d.day);
          if (nx.isBefore(day0)) nx = DateTime(now.year + 1, d.month, d.day);
          return nx;
        }
        final list = [...rows as List]..sort((a, b) => nextOf(a).compareTo(nextOf(b)));
        final todays = list.where((x) => nextOf(x) == day0).toList();
        final coming = list.where((x) => nextOf(x).isAfter(day0)).toList();
        final set = ref.settings;
        Future<void> add() async {
          final title = await askText(context, t('New date', 'নতুন তারিখ'), t('What is the occasion?', 'উপলক্ষ কী?'), hint: t('Ma’s birthday', 'মায়ের জন্মদিন'));
          if (title == null || title.isEmpty || !context.mounted) return;
          final d = await showDatePicker(context: context, initialDate: now, firstDate: DateTime(now.year - 1), lastDate: DateTime(now.year + 3));
          if (d == null || !context.mounted) return;
          await attempt(context, () => ref.api.post('/r/dates', {'title': title, 'date': ymd(d), 'kind': 'PERSONAL', 'repeatYearly': true}));
          ref.reload(['/r/dates']);
        }
        return Screen(back: true, title: t('Important dates', 'গুরুত্বপূর্ণ তারিখ'), action: t('Add', 'যোগ'), onAction: add, children: [
          for (final x in todays) NoteCard(t('Today · ${lx(x['title'])}', 'আজ · ${lx(x['title'])}'), (x['greeting'] ?? '').toString().isEmpty ? t('Send a warm wish today.', 'আজ একটি আন্তরিক শুভেচ্ছা পাঠান।') : '“${x['greeting']}”', foot: t('Tap to copy the greeting', 'শুভেচ্ছা কপি করতে চাপুন'), onTap: () async {
            await Clipboard.setData(ClipboardData(text: (x['greeting'] ?? lx(x['title'])).toString()));
            if (context.mounted) toast(context, t('Greeting copied.', 'শুভেচ্ছা কপি হয়েছে।'));
          }),
          Sec(t('Coming up', 'সামনে আসছে')),
          if (coming.isEmpty) Empty(t('Nothing coming up', 'সামনে কিছু নেই'), t('Add birthdays and special days.', 'জন্মদিন ও বিশেষ দিনগুলো যোগ করুন।'), icon: LucideIcons.calendar)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, x) in coming.indexed) () {
              final d = nextOf(x), inDays = d.difference(day0).inDays;
              return RowTile(lx(x['title']), icon: x['kind'] == 'PERSONAL' ? LucideIcons.gift : LucideIcons.calendar, toneIndex: i,
                  sub: '${n(d.day)} ${monthName(d.month)} · ${x['kind'] == 'PERSONAL' ? t('in $inDays days', '${n(inDays)} দিন পরে') : t('public day · in $inDays days', 'সরকারি দিবস · ${n(inDays)} দিন পরে')}',
                  onTap: x['kind'] != 'PERSONAL' ? null : () async {
                    if (!await confirm(context, t('Remove this date?', 'এই তারিখটি মুছবেন?'), lx(x['title']), t('Remove', 'মুছুন'), danger: true)) return;
                    await ref.api.delete('/r/dates/${x['id']}'); ref.reload(['/r/dates']);
                  });
            }(),
          ])),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            RowTile(t('Remind me a day before', 'এক দিন আগে মনে করিয়ে দিন'), icon: LucideIcons.bell, trail: Sw(set['dateRemind'] != false, onChanged: (v) => ref.setSetting('dateRemind', v))),
            RowTile(t('Suggest a greeting', 'শুভেচ্ছা বার্তার পরামর্শ দিন'), icon: LucideIcons.sparkles, toneIndex: 2, trail: Sw(set['dateGreeting'] != false, onChanged: (v) => ref.setSetting('dateGreeting', v))),
          ])),
          Tx(t('Dates that follow the moon may shift by a day.', 'চাঁদ দেখার ওপর নির্ভরশীল তারিখ এক দিন এদিক-ওদিক হতে পারে।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

class DevicesScreen extends ConsumerWidget {
  const DevicesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/auth/sessions', (rows) {
        final ds = context.ds;
        final list = rows as List;
        String seen(Map s) { final d = DateTime.parse(s['lastSeenAt']).toLocal(); return '${relDay(d)} · ${clockOf(d)}'; }
        return Screen(back: true, title: t('Devices', 'ডিভাইস'), bottom: [
          if (list.length > 1) Btn(t('Sign out of all other devices', 'অন্য সব ডিভাইস থেকে সাইন আউট'), kind: BtnKind.soft, onTap: () async { await attempt(context, () => ref.api.delete('/auth/sessions/others')); ref.reload(['/auth/sessions']); }),
        ], children: [
          Tx(t('These devices are signed in to your account.', 'এই ডিভাইসগুলো আপনার অ্যাকাউন্টে সাইন ইন করা আছে।'), (ty) => ty.bodyM, color: ds.text2),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, s) in list.indexed) RowTile(s['deviceName'] ?? t('Unknown device', 'অজানা ডিভাইস'), icon: s['platform'] == 'web' ? LucideIcons.laptop : LucideIcons.smartphone, toneIndex: i,
                sub: s['current'] == true ? t('This device · active now', 'এই ডিভাইস · এখন সক্রিয়') : seen(s), trailText: s['current'] == true ? null : t('Sign out', 'সাইন আউট'),
                onTap: s['current'] == true ? null : () async { await attempt(context, () => ref.api.delete('/auth/sessions/${s['id']}')); ref.reload(['/auth/sessions']); }),
          ])),
          NoteCard(t('Don’t recognise a device?', 'কোনো ডিভাইস চিনতে পারছেন না?'), t('Sign it out, then change your password.', 'সেটি থেকে সাইন আউট করুন, তারপর পাসওয়ার্ড বদলান।'), color: ds.warningSoft),
        ]);
      });
}

class DataScreen extends ConsumerWidget {
  const DataScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final s = ref.settings;
    return Screen(back: true, title: t('Your data', 'আপনার তথ্য'), children: [
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('Download my data', 'আমার তথ্য ডাউনলোড'), icon: LucideIcons.download, sub: t('Tasks, notes, scores and money records', 'কাজ, নোট, স্কোর ও হিসাবের তথ্য'), chev: true, onTap: () async {
          await attempt(context, () async {
            final data = await ref.api.get('/me/export');
            await Clipboard.setData(ClipboardData(text: const JsonEncoder.withIndent(' ').convert(data)));
            ref.read(authProvider.notifier).saveSettings({'lastExport': today()});
            if (context.mounted) toast(context, t('Your data was copied. Paste it into a file to keep it.', 'আপনার তথ্য কপি হয়েছে। রাখতে চাইলে একটি ফাইলে পেস্ট করুন।'));
          });
        }),
        RowTile(t('Last export', 'সর্বশেষ এক্সপোর্ট'), icon: LucideIcons.calendar, toneIndex: 1, sub: s['lastExport'] == null ? t('Never', 'কখনো না') : relDay(parseDay(s['lastExport'])!)),
      ])),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('Use my data to personalise tips', 'পরামর্শ সাজাতে আমার তথ্য ব্যবহার'), icon: LucideIcons.heart, trail: Sw(s['personalise'] != false, onChanged: (v) => ref.setSetting('personalise', v))),
        RowTile(t('Share anonymous usage to improve the app', 'অ্যাপ উন্নত করতে বেনামি ব্যবহার-তথ্য দিন'), icon: LucideIcons.sparkles, toneIndex: 2, trail: Sw(s['analytics'] == true, onChanged: (v) => ref.setSetting('analytics', v))),
      ])),
      Sec(t('Delete account', 'অ্যাকাউন্ট মুছুন')),
      NoteCard(t('This cannot be undone', 'এটি আর ফেরানো যাবে না'), t('Your account and all data are removed after 30 days. Sign in again before then to cancel.', '৩০ দিন পর আপনার অ্যাকাউন্ট ও সব তথ্য মুছে যাবে। বাতিল করতে চাইলে তার আগে আবার সাইন ইন করুন।'), color: ds.warningSoft),
      Btn(t('Delete my account', 'আমার অ্যাকাউন্ট মুছুন'), kind: BtnKind.danger, onTap: () async {
        if (!await confirm(context, t('Delete your account?', 'অ্যাকাউন্ট মুছবেন?'), t('You will be signed out now. Everything is removed after 30 days.', 'এখনই সাইন আউট হবেন। ৩০ দিন পর সব মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
        if (!context.mounted) return;
        if (await attempt(context, () => ref.api.delete('/me'))) ref.read(authProvider.notifier).signOut();
      }),
    ]);
  }
}

class HelpScreen extends ConsumerWidget {
  const HelpScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final app = (ref.watch(configProvider).value?['app'] as Map?) ?? const {};
    void info(String title, String body) => showDialog(context: context, builder: (c) => AlertDialog(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)), title: Text(title), content: SingleChildScrollView(child: Text(body)),
        actions: [TextButton(onPressed: () => Navigator.pop(c), child: Text(t('Close', 'বন্ধ'), style: TextStyle(color: c.ds.brand)))]));
    return Screen(back: true, title: t('Help and about', 'সাহায্য ও পরিচিতি'), children: [
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile(t('How DayScore works', 'DayScore যেভাবে কাজ করে'), icon: LucideIcons.bookOpen, chev: true, onTap: () => info(t('How DayScore works', 'DayScore যেভাবে কাজ করে'),
            t('1. Pick a few small tasks for your day.\n2. Tick them as you go. Each has points.\n3. Your day score is the points you finished out of the points planned.\n4. Rest a task when you need to. Rest never hurts your consistency.\n5. Close the day in the evening and see your week on Friday.', '১. দিনের জন্য কয়েকটি ছোট কাজ বেছে নিন।\n২. করার সাথে সাথে টিক দিন। প্রতিটির পয়েন্ট আছে।\n৩. পরিকল্পিত পয়েন্টের মধ্যে যতটা শেষ করেছেন সেটাই দিনের স্কোর।\n৪. দরকার হলে কাজ বিশ্রামে রাখুন। বিশ্রামে ধারাবাহিকতা নষ্ট হয় না।\n৫. সন্ধ্যায় দিন শেষ করুন, শুক্রবারে সপ্তাহ দেখুন।'))),
        RowTile(t('Contact support', 'সাপোর্টে যোগাযোগ'), icon: LucideIcons.mail, toneIndex: 1, sub: '${app['supportEmail'] ?? ''}', chev: true, onTap: () => launchUrl(Uri.parse('mailto:${app['supportEmail'] ?? 'support@dayscore.app'}'))),
        RowTile(t('Rate the app', 'অ্যাপটি রেট করুন'), icon: LucideIcons.star, toneIndex: 2, chev: true, onTap: () => toast(context, t('Rating opens once the app is in the store.', 'অ্যাপ স্টোরে এলে রেটিং চালু হবে।'))),
        RowTile(t('Terms and privacy', 'শর্তাবলি ও গোপনীয়তা'), icon: LucideIcons.shield, toneIndex: 3, chev: true, onTap: () => info(t('Terms and privacy', 'শর্তাবলি ও গোপনীয়তা'),
            t('Your data belongs to you. We store it to run your account, never sell it, and you can download or delete it at any time from Privacy and data. DayScore gives general wellbeing guidance and is not medical, legal or financial advice.', 'আপনার তথ্য আপনারই। অ্যাকাউন্ট চালানোর জন্য আমরা তা সংরক্ষণ করি, কখনো বিক্রি করি না, এবং “গোপনীয়তা ও তথ্য” থেকে যেকোনো সময় ডাউনলোড বা মুছে ফেলতে পারবেন। DayScore সাধারণ সুস্থতার পরামর্শ দেয়; এটি চিকিৎসা, আইনি বা আর্থিক পরামর্শ নয়।'))),
      ])),
      Center(child: Column(children: [const Logo(size: 40), gap8, Tx('${app['name'] ?? 'DayScore'} 1.0.0', (ty) => ty.caption, color: context.ds.text2)])),
    ]);
  }
}

class PremiumScreen extends ConsumerStatefulWidget {
  const PremiumScreen({super.key});
  @override
  ConsumerState<PremiumScreen> createState() => _PremiumState();
}

class _PremiumState extends ConsumerState<PremiumScreen> {
  String? pick;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final cfg = ref.watch(configProvider).value ?? const {};
    final plans = ((cfg['plans'] as List?) ?? const []).where((p) => p['code'] != 'FREE').toList()..sort((a, b) => (b['priceBdt'] as num).compareTo(a['priceBdt'] as num));
    final features = <String>{for (final p in plans.reversed) for (final f in p['features'] as List) lx(f)}.toList();
    pick ??= plans.isEmpty ? null : plans.first['code'];
    final premium = ref.watch(authProvider).premium;
    return Screen(back: true, title: '', bottom: [
      Btn(premium ? t('You are on Premium', 'আপনি প্রিমিয়ামে আছেন') : t('Start Premium', 'প্রিমিয়াম শুরু করুন'), onTap: premium || pick == null ? null : () => context.push('/checkout?plan=$pick')),
      Btn(t('Maybe later', 'পরে দেখব'), kind: BtnKind.text, onTap: () => context.pop()),
    ], children: [
      const Img('art-premium', h: 170, fit: BoxFit.contain, tint: Colors.transparent),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Go further with Premium', 'প্রিমিয়ামে আরও এগিয়ে যান'), (ty) => ty.titleL), gap4,
        Tx(t('Free stays free. Premium adds more room to grow. No tricks, cancel any time.', 'ফ্রি সবসময় ফ্রি থাকবে। প্রিমিয়ামে আরও সুযোগ মেলে। কোনো ফাঁকি নেই, যেকোনো সময় বাতিল করুন।'), (ty) => ty.bodyM, color: ds.text2),
      ]),
      Column(children: [for (final f in features) Padding(padding: const EdgeInsets.symmetric(vertical: 5), child: Row(children: [Icon(LucideIcons.check, size: 18, color: Ds.success), gap12, Expanded(child: Tx(f, (ty) => ty.bodyM))]))]),
      Grid2([
        for (final p in plans) Box(color: pick == p['code'] ? ds.primarySoft : ds.surface, border: pick == p['code'] ? ds.accent : ds.border, radius: 16, pad: const EdgeInsets.all(12), onTap: () => setState(() => pick = p['code']),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(p['title']), (ty) => ty.caption, color: ds.text2), gap4, Tx(taka(p['priceBdt']), (ty) => ty.titleM), gap4,
              Tx(p['period'] == 'YEAR' ? t('per year', 'প্রতি বছর') : t('per month', 'প্রতি মাস'), (ty) => ty.caption, color: ds.brand),
            ])),
      ]),
      Tx(lx(cfg['texts']?['premium.note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
    ]);
  }
}

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key, required this.plan});
  final String plan;
  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutState();
}

class _CheckoutState extends ConsumerState<CheckoutScreen> {
  int store = 0;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final cfg = ref.watch(configProvider).value ?? const {};
    final p = ((cfg['plans'] as List?) ?? const []).where((x) => x['code'] == widget.plan).firstOrNull as Map?;
    if (p == null) return Screen(back: true, title: t('Checkout', 'চেকআউট'), children: [Empty(t('Plan not found', 'প্ল্যান পাওয়া যায়নি'), '')]);
    final per = p['period'] == 'YEAR' ? t('per year', 'প্রতি বছর') : t('per month', 'প্রতি মাস');
    return Screen(back: true, title: t('Checkout', 'চেকআউট'), bottom: [
      Btn(t('Pay ${taka(p['priceBdt'])}', '${taka(p['priceBdt'])} পরিশোধ করুন'), onTap: () => showDialog(context: context, builder: (c) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)), title: Text(t('Store billing is not live yet', 'স্টোর বিলিং এখনো চালু হয়নি')),
        content: Text(lx(cfg['texts']?['premium.note'])), actions: [TextButton(onPressed: () => Navigator.pop(c), child: Text(t('Okay', 'ঠিক আছে'), style: TextStyle(color: c.ds.brand)))]))),
      Tx(lx(cfg['texts']?['premium.note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
    ], children: [
      NoteCard('DayScore ${t('Premium', 'প্রিমিয়াম')}', '${lx(p['title'])} · ${taka(p['priceBdt'])} $per'),
      Sec(t('You pay through your app store', 'আপনার অ্যাপ স্টোরের মাধ্যমে পরিশোধ করবেন')),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        RowTile('Google Play', icon: LucideIcons.smartphone, sub: t('On Android phones and tablets', 'অ্যান্ড্রয়েড ফোন ও ট্যাবলেটে'), trail: RadioDot(store == 0), onTap: () => setState(() => store = 0)),
        RowTile('App Store', icon: LucideIcons.tablet, toneIndex: 3, sub: t('On iPhone and iPad', 'আইফোন ও আইপ্যাডে'), trail: RadioDot(store == 1), onTap: () => setState(() => store = 1)),
      ])),
      Box(child: Row(children: [Expanded(child: Tx(t('Total', 'মোট'), (ty) => ty.titleS)), Tx(taka(p['priceBdt']), (ty) => ty.label, color: ds.brand)])),
    ]);
  }
}

class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});
  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileState();
}

class _EditProfileState extends ConsumerState<EditProfileScreen> {
  late final u = ref.read(authProvider).user ?? const {};
  late final name = TextEditingController(text: u['name'] ?? ''), nick = TextEditingController(text: u['nickname'] ?? ''), phone = TextEditingController(text: u['phone'] ?? '');
  late final email = TextEditingController(text: u['email'] ?? ''), city = TextEditingController(text: u['profile']?['city'] ?? '');
  late String? profession = u['profile']?['professionCode'];
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final profs = (ref.watch(configProvider).value?['professions'] as List?) ?? const [];
    Future<void> save() async {
      if (name.text.trim().isEmpty) return toast(context, t('Name cannot be empty.', 'নাম খালি রাখা যাবে না।'));
      setState(() => busy = true);
      final ok = await attempt(context, () => ref.read(authProvider.notifier).saveProfile({'name': name.text.trim(), 'nickname': nick.text.trim().isEmpty ? null : nick.text.trim(), 'phone': phone.text.trim().isEmpty ? null : phone.text.trim(),
        'profile': {'city': city.text.trim(), 'professionCode': profession}}));
      if (!context.mounted) return;
      setState(() => busy = false);
      if (ok) { ref.reload(['/home']); context.pop(); }
    }
    return Screen(back: true, title: t('Edit profile', 'প্রোফাইল সম্পাদনা'), action: t('Save', 'সেভ'), onAction: save, bottom: [Btn(t('Save changes', 'পরিবর্তন সেভ করুন'), busy: busy, onTap: save)], children: [
      Center(child: Container(width: 88, height: 88, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(name.text.trim().isEmpty ? '?' : name.text.trim().characters.first.toUpperCase(), (ty) => ty.display, color: ds.brand))),
      Field(t('Name', 'নাম'), name, onChanged: (_) => setState(() {})),
      Field(t('Nickname', 'ডাকনাম'), nick, hint: t('What friends call you', 'বন্ধুরা যে নামে ডাকে')),
      Field(t('Phone', 'ফোন'), phone, kb: TextInputType.phone, hint: '+880 1712 345 456'),
      Field(t('Email', 'ইমেইল'), email, readOnly: true),
      Field(t('City', 'শহর'), city, hint: t('Dhaka', 'ঢাকা')),
      Sec(t('Profession', 'পেশা')),
      Chips([for (final p in profs) lx(p['name'])], isOn: (i) => profs[i]['code'] == profession, onTap: (i) => setState(() => profession = profs[i]['code'])),
    ]);
  }
}

class ComingSoonScreen extends ConsumerWidget {
  const ComingSoonScreen({super.key, this.what});
  final String? what;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final body = lx(ref.watch(configProvider).value?['texts']?['comingSoon.body']);
    final on = ref.settings['notifySoon'] == true;
    return Screen(back: true, title: '', bottom: [Btn(t('Back to Home', 'হোমে ফিরুন'), kind: BtnKind.soft, onTap: () => context.go('/home'))], children: [
      const SizedBox(height: 40),
      Center(child: Container(width: 96, height: 96, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(LucideIcons.sparkles, size: 40, color: ds.accent))),
      Tx(what ?? t('Coming soon', 'শীঘ্রই আসছে'), (ty) => ty.titleL, align: TextAlign.center),
      Tx(body.isEmpty ? t('We are still building this part.', 'এই অংশটি এখনো তৈরি হচ্ছে।') : body, (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: RowTile(t('Tell me when it is ready', 'তৈরি হলে আমাকে জানান'), icon: LucideIcons.bell, trail: Sw(on, onChanged: (v) => ref.setSetting('notifySoon', v)))),
    ]);
  }
}
