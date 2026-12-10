import 'package:flutter/foundation.dart' show Uint8List;
import 'package:flutter/services.dart';

import '../ui/kit.dart';
import '../ui/media.dart' show photoProof;
import '../ui/more.dart';
import 'home.dart';

// ---- Friends and invites (Phase 2 Part 2.1-2.3) --------------------------------------------------------------------

class FriendsScreen extends ConsumerWidget {
  const FriendsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/friends', (f) {
        final ds = context.ds;
        final friends = f['friends'] as List, incoming = f['incoming'] as List, outgoing = f['outgoing'] as List;
        Future<void> reload() => ref.refresh(getProvider('/friends').future);
        return Screen(back: true, title: t('Friends', 'বন্ধুরা'), actionIcon: LucideIcons.userPlus, onAction: () async {
          final code = await askText(context, t('Add a friend by code', 'কোড দিয়ে বন্ধু যোগ করুন'), label: t('Their 6-letter code', 'তাদের ৬ অক্ষরের কোড'), action: t('Send request', 'অনুরোধ পাঠান'));
          if (code == null || code.isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/friends/add', {'code': code}))) { toast(context, t('Request sent', 'অনুরোধ পাঠানো হয়েছে')); reload(); }
        }, onRefresh: reload, children: [
          Box(color: ds.primary, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('YOUR INVITE CODE', 'আপনার আমন্ত্রণ কোড'), (ty) => ty.caption, color: Colors.white70), gap4,
            Row(children: [
              Expanded(child: Tx(f['code'] ?? '', (ty) => ty.display.copyWith(letterSpacing: 4), color: Colors.white)),
              CircleBtn(LucideIcons.copy, onTap: () { Clipboard.setData(ClipboardData(text: f['code'])); toast(context, t('Copied', 'কপি হয়েছে')); }),
            ]),
            gap8, Tx(t('Friends who join with your code start as your friend. You get Premium days when they stay.', 'আপনার কোডে যোগ দিলে তারা সরাসরি বন্ধু হবে। তারা থাকলে আপনি প্রিমিয়াম দিন পাবেন।'), (ty) => ty.bodyM, color: Colors.white), gap12,
            Btn(t('Invite friends', 'বন্ধুদের আমন্ত্রণ'), kind: BtnKind.secondary, icon: LucideIcons.share2, onTap: () => _invite(context, ref)),
          ])),
          LinkGrid([(LucideIcons.usersRound, t('Circles', 'সার্কেল'), '/circles'), (LucideIcons.trophy, t('Leaderboard', 'লিডারবোর্ড'), '/leaderboard')]),
          if (incoming.isNotEmpty) ...[
            Sec(t('Requests', 'অনুরোধ')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final x in incoming) RowTile(x['name'], lead: Avatar(x['name']), sub: t('Wants to be friends', 'বন্ধু হতে চায়'), trail: Row(mainAxisSize: MainAxisSize.min, children: [
                CircleBtn(LucideIcons.x, onTap: () async { await attempt(context, () => ref.api.delete('/friends/${x['id']}')); reload(); }), gap8,
                CircleBtn(LucideIcons.check, filled: true, onTap: () async { final r = await ref.api.post('/friends/${x['id']}/accept'); if (context.mounted) celebrate(context, r); reload(); }),
              ])),
            ])),
          ],
          Sec(t('Your friends · ${friends.length}', 'আপনার বন্ধু · ${n(friends.length)}')),
          if (friends.isEmpty) Empty(t('No friends yet', 'এখনো কোনো বন্ধু নেই'), t('Share your code. Good days are easier together.', 'কোড শেয়ার করুন। একসাথে ভালো দিন গড়া সহজ।'), icon: LucideIcons.users)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final x in friends) RowTile(x['name'], lead: Avatar(x['name'], ring: x['buddy'] == true),
                sub: [t('Today ${x['todayScore']}', 'আজ ${n(x['todayScore'])}'), t('${x['streak']}-day streak', 'টানা ${n(x['streak'])} দিন'), if (x['buddy'] == true) t('Buddy', 'বাডি')].join(' · '),
                trail: CircleBtn(LucideIcons.ellipsis, onTap: () async {
                  if (await confirm(context, t('Remove friend?', 'বন্ধু সরাবেন?'), t('You can add them again with their code.', 'কোড দিয়ে আবার যোগ করা যাবে।'), t('Remove', 'সরান'), danger: true)) { await ref.api.delete('/friends/${x['id']}'); reload(); }
                })),
          ])),
          if (outgoing.isNotEmpty) Tx(t('Waiting for ${outgoing.map((x) => x['name']).join(', ')}', '${outgoing.map((x) => x['name']).join(', ')}-এর উত্তরের অপেক্ষা'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

Future<void> _invite(BuildContext context, WidgetRef ref) async {
  try {
    final r = await ref.api.get('/invite') as Map;
    await shareLink(ref, t('Organise your day with me on DayScore. My code: ${r['code']}', 'DayScore-এ আমার সাথে দিন গোছাও। আমার কোড: ${r['code']}'), r['url'], code: r['code']);
  } catch (e) {
    if (context.mounted) toast(context, e.toString());
  }
}

class InviteScreen extends ConsumerWidget {
  const InviteScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/invite', (r) {
        final ds = context.ds;
        return Screen(back: true, title: t('Invite and earn', 'আমন্ত্রণ ও পুরস্কার'), children: [
          const Img('art-welcome', h: 150, radius: 24),
          Box(color: ds.primarySoft, child: Column(children: [
            Tx(r['code'], (ty) => ty.display.copyWith(letterSpacing: 6), align: TextAlign.center), gap8,
            Tx(t('When a friend joins with your code and uses DayScore for ${3} days, you get ${r['rewardDays']} Premium days.', 'বন্ধু আপনার কোডে যোগ দিয়ে ৩ দিন DayScore ব্যবহার করলে আপনি ${n(r['rewardDays'])} দিনের প্রিমিয়াম পাবেন।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
          ])),
          Stats([(n(r['invited']), t('Joined', 'যোগ দিয়েছে')), (n(r['qualified']), t('Active 3 days', '৩ দিন সক্রিয়')), (n(r['rewarded']), t('Rewards', 'পুরস্কার'))], colored: true),
          Btn(t('Share invite link', 'আমন্ত্রণ লিংক শেয়ার'), icon: LucideIcons.share2, onTap: () => _invite(context, ref)),
          Btn(t('I have a friend’s code', 'আমার কাছে বন্ধুর কোড আছে'), kind: BtnKind.soft, onTap: () async {
            final code = await askText(context, t('Enter invite code', 'আমন্ত্রণ কোড দিন'));
            if (code == null || code.isEmpty || !context.mounted) return;
            if (await attempt(context, () => ref.api.post('/invite/redeem', {'code': code}))) toast(context, t('You are now friends', 'আপনারা এখন বন্ধু'));
          }),
        ]);
      });
}

// ---- Circles (Part 2.4-2.9) ----------------------------------------------------------------------------------------

class CirclesScreen extends ConsumerWidget {
  const CirclesScreen({super.key, this.tab = false});
  final bool tab;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/circles', (rows) {
        final list = rows as List;
        Future<void> reload() => ref.refresh(getProvider('/circles').future);
        return Screen(back: !tab, title: t('Circles', 'সার্কেল'), sub: t('Small groups that follow one plan together.', 'ছোট দল, একসাথে এক প্ল্যান।'), actionIcon: LucideIcons.trophy, onAction: () => context.push('/leaderboard'), onRefresh: reload, children: [
          if (list.isEmpty) const Img('art-welcome', h: 150, radius: 24),
          for (final c in list) Box(onTap: () => context.push('/circles/${c['id']}'), child: Row(children: [
            Container(width: 52, height: 52, alignment: Alignment.center, decoration: BoxDecoration(color: context.ds.primarySoft, borderRadius: BorderRadius.circular(16)), child: Text(c['emoji'] ?? '🌱', style: const TextStyle(fontSize: 26))), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(c['name'], (ty) => ty.titleS), gap4,
              Tx(t('${c['members']} members · group ${c['todayAvg']}% today', '${n(c['members'])} জন · আজ দল ${n(c['todayAvg'])}%'), (ty) => ty.caption, color: context.ds.text2), gap8,
              Bar((c['myToday'] ?? 0) / 100),
            ])),
            gap8, Icon(LucideIcons.chevronRight, size: 20, color: context.ds.icon),
          ])),
          if (list.isEmpty) Empty(t('No circle yet', 'এখনো কোনো সার্কেল নেই'), t('Start one with friends or family, or join with a code.', 'বন্ধু বা পরিবার নিয়ে শুরু করুন, বা কোড দিয়ে যোগ দিন।'), icon: LucideIcons.usersRound),
        ], bottom: [
          Btn(t('Start a circle', 'সার্কেল শুরু করুন'), icon: LucideIcons.plus, onTap: () => context.push('/circles/new')),
          Btn(t('Join with a code', 'কোড দিয়ে যোগ দিন'), kind: BtnKind.soft, onTap: () async {
            final code = await askText(context, t('Circle code', 'সার্কেল কোড'), action: t('Join', 'যোগ দিন'));
            if (code == null || code.isEmpty || !context.mounted) return;
            try {
              final c = await ref.api.post('/circles/join', {'code': code}) as Map;
              ref.reload(['/circles', '/home']);
              if (context.mounted) context.push('/circles/${c['id']}');
            } catch (e) { if (context.mounted) toast(context, e.toString()); }
          }),
        ]);
      });
}

class CircleNewScreen extends ConsumerStatefulWidget {
  const CircleNewScreen({super.key});
  @override
  ConsumerState<CircleNewScreen> createState() => _CircleNewState();
}

class _CircleNewState extends ConsumerState<CircleNewScreen> {
  final name = TextEditingController();
  String? tpl;
  String emoji = '🌱';
  int step = 0, days = 21, target = 70;
  bool busy = false;
  static const emojis = ['🌱', '🌅', '🏃', '💪', '🧘', '📖', '🕌', '🤲', '🍎', '💧', '😴', '📚', '💼', '👨‍👩‍👧', '❤️', '⭐', '🔥', '🌙', '☀️', '🎯'];

  Future<void> _create() async {
    setState(() => busy = true);
    try {
      final c = await ref.api.post('/circles', {'name': name.text.trim().isEmpty ? t('My circle', 'আমার সার্কেল') : name.text.trim(), 'emoji': emoji, 'templateId': ?tpl}) as Map;
      await ref.api.patch('/circles/${c['id']}', {'target': {'days': days, 'value': target}});
      ref.reload(['/circles', '/home']);
      if (mounted) context.pushReplacement(tpl == null ? '/circles/${c['id']}/plan' : '/circles/${c['id']}');
    } catch (e) { if (mounted) toast(context, e.toString()); }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Load('/circles/templates', (rows) {
        final list = rows as List;
        final ds = context.ds;
        final titles = [t('Name and look', 'নাম ও চেহারা'), t('Pick a plan', 'প্ল্যান বাছুন'), t('Set a goal', 'লক্ষ্য ঠিক করুন'), t('Check and create', 'দেখে তৈরি করুন')];
        final chosen = list.where((x) => x['id'] == tpl).firstOrNull;
        final body = switch (step) {
          0 => <Widget>[
              Center(child: Container(width: 88, height: 88, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(28)), child: Text(emoji, style: const TextStyle(fontSize: 44)))),
              Field(t('Circle name', 'সার্কেলের নাম'), name, hint: t('Morning Movers', 'সকালের দল')),
              Sec(t('Choose an emoji', 'একটি ইমোজি বাছুন')),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final e in emojis) InkWell(borderRadius: BorderRadius.circular(14), onTap: () => setState(() => emoji = e), child: Container(width: 48, height: 48, alignment: Alignment.center,
                    decoration: BoxDecoration(color: e == emoji ? ds.primarySoft : ds.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: e == emoji ? ds.accent : ds.border, width: e == emoji ? 2 : 1)), child: Text(e, style: const TextStyle(fontSize: 24)))),
              ]),
            ],
          1 => <Widget>[
              for (final x in list) Box(border: tpl == x['id'] ? ds.accent : null, onTap: () => setState(() { tpl = x['id']; if (name.text.isEmpty) name.text = lx(x['title']); if (x['emoji'] != null) emoji = x['emoji']; final tg = x['target'] as Map?; if (tg != null) { days = num0(tg['days'] ?? days).toInt(); target = num0(tg['value'] ?? target).toInt(); } }), child: Row(children: [
                Text(x['emoji'] ?? '🌱', style: const TextStyle(fontSize: 28)), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(x['title']), (ty) => ty.titleS), gap4, Tx(lx(x['summary']), (ty) => ty.caption, color: ds.text2)])),
                RadioDot(tpl == x['id']),
              ])),
              Box(border: tpl == null ? ds.accent : null, onTap: () => setState(() => tpl = null), child: RowTile(t('Blank plan', 'খালি প্ল্যান'), icon: LucideIcons.pencil, sub: t('Build your own blocks', 'নিজের মতো ব্লক বানান'), trail: RadioDot(tpl == null))),
            ],
          2 => <Widget>[
              Sec(t('How many days?', 'কত দিন?')),
              Chips([for (final d in const [7, 14, 21, 30, 40]) t('$d days', '${n(d)} দিন')], isOn: (i) => const [7, 14, 21, 30, 40][i] == days, onTap: (i) => setState(() => days = const [7, 14, 21, 30, 40][i])),
              Sec(t('Group average to reach', 'দলের যে গড়ে পৌঁছাতে চান')),
              Chips([for (final v in const [50, 60, 70, 80, 90]) n(v)], isOn: (i) => const [50, 60, 70, 80, 90][i] == target, onTap: (i) => setState(() => target = const [50, 60, 70, 80, 90][i])),
              NoteCard(t('Kind goals work best', 'সহজ লক্ষ্যই ভালো কাজ করে'), t('Most groups do well with 21 days at 70. You can change this later.', 'বেশিরভাগ দল ২১ দিন ৭০ গড়ে ভালো করে। পরে বদলাতে পারবেন।'), icon: LucideIcons.target),
            ],
          _ => <Widget>[
              Box(child: Row(children: [
                Container(width: 64, height: 64, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Text(emoji, style: const TextStyle(fontSize: 32))), gap16,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(name.text.trim().isEmpty ? t('My circle', 'আমার সার্কেল') : name.text.trim(), (ty) => ty.titleM), gap4,
                  Tx(chosen == null ? t('Blank plan', 'খালি প্ল্যান') : lx(chosen['title']), (ty) => ty.bodyM, color: ds.text2),
                  Tx(t('Goal: $target average for $days days', 'লক্ষ্য: ${n(days)} দিন গড় ${n(target)}'), (ty) => ty.caption, color: ds.text2),
                ])),
              ])),
              Tx(t('After you create it, share the code so friends can join. Everyone gets the plan as tasks in their day.', 'তৈরি করার পর কোড শেয়ার করুন যাতে বন্ধুরা যোগ দিতে পারে। সবাই প্ল্যানটি দিনের কাজ হিসেবে পাবে।'), (ty) => ty.bodyM, color: ds.text2),
            ],
        };
        return Screen(back: true, title: t('New circle', 'নতুন সার্কেল'), sub: '${t('Step ${step + 1} of 4', 'ধাপ ${n(step + 1)} / ৪')} · ${titles[step]}', children: [
          StepBar(step + 1, 4),
          ...body,
        ], bottom: [
          Row(children: [
            if (step > 0) ...[Expanded(child: Btn(t('Back', 'পেছনে'), kind: BtnKind.soft, onTap: () => setState(() => step--))), gap12],
            Expanded(child: step < 3 ? Btn(t('Next', 'পরবর্তী'), onTap: () => setState(() => step++)) : Btn(t('Create circle', 'সার্কেল তৈরি করুন'), busy: busy, onTap: _create)),
          ]),
        ]);
      });
}

class CircleScreen extends ConsumerStatefulWidget {
  const CircleScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<CircleScreen> createState() => _CircleState();
}

class _CircleState extends ConsumerState<CircleScreen> {
  int tab = 0;
  final msg = TextEditingController();
  String get path => '/circles/${widget.id}';

  @override
  Widget build(BuildContext context) => Load(path, (c) {
        final ds = context.ds;
        final lead = c['role'] == 'LEADER' || c['role'] == 'CO_LEADER';
        final board = c['board'] as List;
        final blocks = (c['plan']?['blocks'] as List?) ?? const [];
        final mine = c['myTasks'] as List;
        Future<void> reload() => ref.refresh(getProvider(path).future);
        final tabs = [t('Today', 'আজ'), t('Plan', 'প্ল্যান'), t('Chat', 'চ্যাট'), t('Log', 'লগ')];
        final body = switch (tab) {
          1 => _plan(blocks, lead, c),
          2 => [_Chat(circleId: widget.id)],
          3 => [Load('$path/log?days=14', (rows) {
              final l = rows as List;
              return Column(children: [
                Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Group average, last 14 days', 'গত ১৪ দিনের দলের গড়'), (ty) => ty.titleS), gap16,
                  Bars([for (final d in l) (d['avg'] as num) / 100], [for (final (i, d) in l.indexed) i % 2 == 1 ? '' : n(parseDay(d['date'])!.day)], h: 110),
                ])), gap16,
                Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                  for (final d in l.reversed.take(7)) RowTile(relDay(parseDay(d['date'])!), sub: t('${d['fullDays']} of ${d['members']} did everything', '${n(d['members'])} জনের ${n(d['fullDays'])} জন সব করেছেন'), trailText: '${n(d['avg'])}%'),
                ])),
              ]);
            }, bare: true)],
          _ => [
              if ((c['pinned'] ?? '').toString().isNotEmpty) NoteCard(t('Pinned', 'পিন করা'), c['pinned'], icon: LucideIcons.pin),
              // 2.13: blocks changed for this person's health profile ("adjusted for you").
              for (final a in ((board.firstWhere((x) => x['me'] == true, orElse: () => const {})['adjusted'] as List?) ?? const []))
                NoteCard(t('Adjusted for you', 'আপনার জন্য বদলানো'), '${lx((blocks.where((x) => x['id'] == a['block']).firstOrNull ?? const {})['title'])}: ${lx(a['note'])}', icon: LucideIcons.heartPulse),
              if (mine.isNotEmpty) ...[
                Sec(t('Your circle tasks', 'আপনার সার্কেলের কাজ')),
                Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
                  for (final m in mine) () {
                    final b = blocks.where((x) => x['id'] == m['blockId']).firstOrNull;
                    return RowTile(lx(b?['title']), lead: InkWell(customBorder: const CircleBorder(), onTap: () async { await logTask(ref, m['id'], m['done'] == true ? 'PENDING' : 'DONE'); reload(); }, child: CheckDot(m['done'] == true)),
                        sub: b == null ? null : clock(_hm(b['startMin'])),
                        trail: m['routineId'] == null ? null : CircleBtn(LucideIcons.play, filled: true, onTap: () => context.push('/play/${m['routineId']}?task=${m['id']}')));
                  }(),
                ])),
              ],
              Sec(t('Members · group ${c['avg']}% today', 'সদস্য · আজ দল ${n(c['avg'])}%')),
              Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
                for (final (i, m) in board.indexed) InkWell(onTap: m['me'] == true && !lead ? null : () => _member(context, c, m as Map, blocks, lead), borderRadius: BorderRadius.circular(12), child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
                  if (c['showRanks'] == true) SizedBox(width: 24, child: Tx(n(i + 1), (ty) => ty.label, color: ds.text2)),
                  Avatar(m['name'], size: 36, ring: m['buddy'] == true), gap8,
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [Flexible(child: Tx(m['me'] == true ? t('You', 'আপনি') : m['name'], (ty) => ty.label, max: 1)), if (m['buddy'] == true) ...[gap4, Tag(t('Buddy', 'বাডি'))], if (m['askedMe'] == true) ...[gap4, Tag(t('Wants to be your buddy', 'আপনার বাডি হতে চায়'), i: 1)], if (m['asked'] == true) ...[gap4, Tag(t('Asked', 'অনুরোধ পাঠানো'), i: 3)], if (m['role'] == 'LEADER') ...[gap4, Tag(t('Leader', 'লিডার'), i: 2)]]),
                    gap4, Wrap(spacing: 4, children: [for (final b in blocks) Icon((m['blocks']?[b['id']] == true) ? LucideIcons.circleCheck : LucideIcons.circle, size: 14, color: (m['blocks']?[b['id']] == true) ? Ds.success : ds.border)]),
                  ])),
                  Tx('${n(m['today'])}%', (ty) => ty.label, color: ds.brand), gap8,
                  if (m['me'] != true && m['full'] != true) CircleBtn(LucideIcons.handHeart, size: 34, onTap: () async {
                    try { final r = await ref.api.post('$path/nudge', {'userId': m['id']}) as Map; if (context.mounted) toast(context, t('Nudge sent. ${r['left']} left today', 'মনে করানো হয়েছে। আজ আর ${n(r['left'] ?? 0)}টি')); } catch (e) { if (context.mounted) toast(context, e.toString()); }
                  })
                  else if (m['askedMe'] == true && c['buddyId'] == null) CircleBtn(LucideIcons.userCheck, size: 34, filled: true, onTap: () async {
                    if (await attempt(context, () => ref.api.post('$path/buddy', {'userId': m['id']}))) { toast(context, t('You are buddies now', 'এখন আপনারা বাডি')); reload(); }
                  })
                  else if (m['me'] != true && m['buddy'] != true && m['asked'] != true && c['buddyId'] == null) CircleBtn(LucideIcons.userPlus, size: 34, onTap: () async {
                    if (await attempt(context, () => ref.api.post('$path/buddy', {'userId': m['id']}))) { toast(context, t('Buddy request sent', 'বাডি অনুরোধ পাঠানো হয়েছে')); reload(); }
                  }) else const SizedBox(width: 34),
                ]))),
              ])),
              _NeedsHelp(circleId: widget.id),
              Tx(t('Nudges are kind reminders. Everyone can send three a day. One buddy per circle; you can change once a week. Tap a member for more.', 'মনে করানো মানে সদয় স্মরণ। প্রত্যেকে দিনে তিনটি পাঠাতে পারেন। প্রতি সার্কেলে একজন বাডি; সপ্তাহে একবার বদলানো যায়। আরও দেখতে সদস্যে ট্যাপ করুন।'), (ty) => ty.caption, color: ds.text2),
            ],
        };
        return Screen(back: true, title: '${c['emoji']} ${c['name']}', actionIcon: LucideIcons.ellipsis, onAction: () => _menu(context, c, lead), onRefresh: reload, children: [
          Box(color: ds.primarySoft, child: Row(children: [
            ScoreRing((c['avg'] as num).round(), size: 72, label: t('Group', 'দল')), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('${board.length} members · code ${c['code']}', '${n(board.length)} জন · কোড ${c['code']}'), (ty) => ty.label), gap4,
              Tx(t('Goal: ${c['target']?['value'] ?? 70} average for ${c['target']?['days'] ?? 21} days', 'লক্ষ্য: ${n(c['target']?['days'] ?? 21)} দিন গড় ${n(c['target']?['value'] ?? 70)}'), (ty) => ty.caption, color: ds.text2), gap8,
              Btn(t('Invite', 'আমন্ত্রণ'), kind: BtnKind.secondary, wide: false, icon: LucideIcons.share2, onTap: () => shareCard(context, ref, 'CIRCLE', {'circle': c['name'], 'code': c['code']}, t('Join my circle "${c['name']}" on DayScore. Code: ${c['code']}', 'DayScore-এ আমার সার্কেল "${c['name']}"-এ যোগ দাও। কোড: ${c['code']}'))),
            ])),
          ])),
          Chips(tabs, isOn: (i) => i == tab, onTap: (i) => setState(() => tab = i)),
          ...body,
        ]);
      });

  List<Widget> _plan(List blocks, bool lead, Map c) => [
        if (blocks.isEmpty) Empty(t('No plan yet', 'এখনো প্ল্যান নেই'), lead ? t('Add blocks and publish. Everyone gets them as tasks.', 'ব্লক যোগ করে প্রকাশ করুন। সবাই কাজ হিসেবে পাবেন।') : t('The leader has not published a plan yet.', 'লিডার এখনো প্ল্যান প্রকাশ করেননি।'), icon: LucideIcons.calendarRange),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
          for (final b in blocks) RowTile(lx(b['title']), icon: ic(b['icon']), sub: [clock(_hm(b['startMin'])), if ((b['weekdays'] as List).isNotEmpty) (b['weekdays'] as List).join(' '), t('+${b['weight']} pts', '+${n(b['weight'])}')].join(' · '),
              trail: b['routineId'] == null ? null : Icon(LucideIcons.play, size: 18, color: context.ds.brand)),
        ])),
        if (c['plan']?['publishedAt'] != null) Tx(t('Version ${c['plan']['version']} · published', 'সংস্করণ ${n(c['plan']['version'])} · প্রকাশিত'), (ty) => ty.caption, color: context.ds.text2),
        if (lead) Btn(t('Edit plan', 'প্ল্যান বদলান'), kind: BtnKind.soft, icon: LucideIcons.pencil, onTap: () => context.push('/circles/${widget.id}/plan')),
      ];

  /// Member actions (2.23): nudge, buddy, and for the leader, move or skip this member's block.
  void _member(BuildContext context, Map c, Map m, List blocks, bool lead) => sheet(context, (s) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [Avatar(m['name'], size: 44), gap12, Expanded(child: Tx(m['me'] == true ? t('You', 'আপনি') : m['name'], (ty) => ty.titleM)), Tx('${n(m['today'])}%', (ty) => ty.titleM, color: s.ds.brand)]), gap12,
        if (m['me'] != true && m['full'] != true) RowTile(t('Send a kind nudge', 'সদয়ভাবে মনে করান'), icon: LucideIcons.handHeart, onTap: () async {
          Navigator.pop(s);
          try { final r = await ref.api.post('$path/nudge', {'userId': m['id']}) as Map; if (context.mounted) toast(context, t('Nudge sent. ${r['left']} left today', 'মনে করানো হয়েছে। আজ আর ${n(r['left'] ?? 0)}টি')); } catch (e) { if (context.mounted) toast(context, e.toString()); }
        }),
        if (m['me'] != true && m['buddy'] != true && c['buddyId'] == null) RowTile(m['askedMe'] == true ? t('Accept as buddy', 'বাডি হিসেবে গ্রহণ') : t('Ask to be buddies', 'বাডি হতে অনুরোধ'), icon: LucideIcons.userPlus, toneIndex: 1,
            sub: t('Buddies see each other’s day and cheer first', 'বাডিরা একে অপরের দিন দেখে, আগে উৎসাহ দেয়'), onTap: () async {
          Navigator.pop(s);
          if (await attempt(context, () => ref.api.post('$path/buddy', {'userId': m['id']}))) { toast(context, m['askedMe'] == true ? t('You are buddies now', 'এখন আপনারা বাডি') : t('Buddy request sent', 'বাডি অনুরোধ পাঠানো হয়েছে')); ref.reload([path]); }
        }),
        if ((lead || m['me'] == true) && blocks.isNotEmpty) ...[
          Sec(m['me'] == true ? t('Move my block', 'আমার ব্লক সরান') : t('Move a block for ${m['name']}', '${m['name']}-এর ব্লক সরান')),
          for (final b in blocks) RowTile(lx(b['title']), icon: ic(b['icon']), sub: clock(_hm(b['startMin'])), chev: true, onTap: () async {
            Navigator.pop(s);
            final choice = await sheet<String>(context, (c2) => Column(mainAxisSize: MainAxisSize.min, children: [
                  RowTile(t('Change the time', 'সময় বদলান'), icon: LucideIcons.clock, onTap: () => Navigator.pop(c2, 'time')),
                  RowTile(t('Skip it tomorrow', 'আগামীকাল বাদ দিন'), icon: LucideIcons.calendarX, toneIndex: 3, onTap: () => Navigator.pop(c2, 'skip')),
                ]));
            if (choice == null || !context.mounted) return;
            Map<String, dynamic> body = {'userId': m['id'], 'blockId': b['id']};
            if (choice == 'time') {
              final v = (b['startMin'] as num).toInt();
              final tm = await showTimePicker(context: context, initialTime: TimeOfDay(hour: v ~/ 60, minute: v % 60));
              if (tm == null) return;
              body['time'] = '${tm.hour.toString().padLeft(2, '0')}:${tm.minute.toString().padLeft(2, '0')}';
            } else {
              final d = DateTime.now().add(const Duration(days: 1));
              body['skipDate'] = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
            }
            if (context.mounted && await attempt(context, () => ref.api.post('$path/reschedule', body))) { toast(context, t('Done', 'হয়ে গেছে')); ref.reload([path, '/home']); }
          }),
        ],
      ]));

  void _menu(BuildContext context, Map c, bool lead) => sheet(context, (s) => Column(mainAxisSize: MainAxisSize.min, children: [
        if (lead) RowTile(t('Pin a message', 'বার্তা পিন করুন'), icon: LucideIcons.pin, onTap: () async {
          Navigator.pop(s);
          final v = await askText(context, t('Pinned message', 'পিন করা বার্তা'), initial: c['pinned'] ?? '');
          if (v != null) { await ref.api.patch(path, {'pinned': v}); ref.reload([path]); }
        }),
        if (lead) RowTile(c['showRanks'] == true ? t('Hide ranks', 'র‍্যাঙ্ক লুকান') : t('Show ranks', 'র‍্যাঙ্ক দেখান'), icon: LucideIcons.listOrdered, toneIndex: 1, onTap: () async { Navigator.pop(s); await ref.api.patch(path, {'showRanks': c['showRanks'] != true}); ref.reload([path]); }),
        if (lead) RowTile((c['rules'] as Map?)?['light'] != null ? t('End festival light plan', 'উৎসবের হালকা প্ল্যান শেষ') : t('Festival light plan', 'উৎসবের হালকা প্ল্যান'), icon: LucideIcons.partyPopper, toneIndex: 4,
            sub: t('Keep only the first two blocks during Eid or a holiday', 'ঈদ বা ছুটিতে শুধু প্রথম দুটি ব্লক থাকবে'), onTap: () async {
          Navigator.pop(s);
          final on = (c['rules'] as Map?)?['light'] == null;
          String? until;
          if (on) {
            final d = await showDatePicker(context: context, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 14)), initialDate: DateTime.now().add(const Duration(days: 3)), helpText: t('Light plan until', 'হালকা প্ল্যান কবে পর্যন্ত'));
            if (d == null) return;
            until = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
          }
          if (context.mounted && await attempt(context, () => ref.api.post('$path/light', {'on': on, 'until': ?until}))) ref.reload([path, '/home']);
        }),
        RowTile(t('Circle leaderboard', 'সার্কেল লিডারবোর্ড'), icon: LucideIcons.trophy, toneIndex: 2, onTap: () { Navigator.pop(s); context.push('/leaderboard?scope=CIRCLE&circleId=${widget.id}'); }),
        if (c['buddyId'] != null) RowTile(t('End buddy pairing', 'বাডি জুটি শেষ করুন'), icon: LucideIcons.userMinus, toneIndex: 3, onTap: () async { Navigator.pop(s); await attempt(context, () => ref.api.post('$path/buddy', {'userId': null})); ref.reload([path]); }),
        RowTile(t('Leave circle', 'সার্কেল ছাড়ুন'), icon: LucideIcons.logOut, onTap: () async {
          Navigator.pop(s);
          if (!await confirm(context, t('Leave this circle?', 'সার্কেল ছাড়বেন?'), t('Its tasks leave your day.', 'এর কাজগুলো আপনার দিন থেকে সরে যাবে।'), t('Leave', 'ছাড়ুন'), danger: true)) return;
          await ref.api.delete('$path/members/me');
          ref.reload(['/circles', '/home']);
          if (context.mounted) context.pop();
        }),
      ]));
}

String _hm(dynamic m) { final v = (m as num).toInt(); return '${(v ~/ 60).toString().padLeft(2, '0')}:${(v % 60).toString().padLeft(2, '0')}'; }

class _Chat extends ConsumerStatefulWidget {
  const _Chat({required this.circleId});
  final String circleId;
  @override
  ConsumerState<_Chat> createState() => _ChatState();
}

class _ChatState extends ConsumerState<_Chat> {
  final ctl = TextEditingController();
  String get path => '/circles/${widget.circleId}/messages';
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Load(path, (rows) {
      final list = rows as List;
      return Column(children: [
        if (list.isEmpty) Empty(t('Say hello', 'হ্যালো বলুন'), t('Cheer each other on here.', 'এখানে একে অপরকে উৎসাহ দিন।'), icon: LucideIcons.messageCircle),
        for (final m in list) Padding(padding: const EdgeInsets.only(bottom: 8), child: switch (m['kind']) {
          'NUDGE' => Center(child: Tx(t('${m['from']?['name']} nudged ${m['to']?['name'] ?? ''} 💜', '${m['from']?['name']} মনে করিয়েছে ${m['to']?['name'] ?? ''}-কে 💜'), (ty) => ty.caption, color: ds.text2)),
          'JOINED' => Center(child: Tx(t('${m['from']?['name']} joined', '${m['from']?['name']} যোগ দিয়েছে'), (ty) => ty.caption, color: ds.text2)),
          'RITE' => Center(child: Tx('🕋 ${m['from']?['name']}: ${m['body']}', (ty) => ty.caption, color: ds.text2)),
          'PHOTO' => _PhotoMsg(circleId: widget.circleId, m: m as Map, onChanged: () => ref.reload([path])),
          _ => Align(alignment: m['mine'] == true ? Alignment.centerRight : Alignment.centerLeft, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 280), child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: m['mine'] == true ? ds.primary : ds.surface, borderRadius: BorderRadius.circular(16), boxShadow: m['mine'] == true ? null : ds.cardShadow),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (m['mine'] != true) Tx(m['from']?['name'] ?? '', (ty) => ty.caption, color: ds.brand),
                Tx(m['body'], (ty) => ty.bodyM, color: m['mine'] == true ? Colors.white : null),
              ])))),
        }),
        gap8,
        Row(children: [
          if (ref.on('social.circles.chatPhotos')) ...[CircleBtn(LucideIcons.imagePlus, onTap: _photo), gap8],
          Expanded(child: Field(t('Message', 'বার্তা'), ctl, action: TextInputAction.send, onSubmit: (_) => _send())), gap8,
          CircleBtn(LucideIcons.send, filled: true, onTap: _send),
        ]),
      ]);
    }, bare: true);
  }

  Future<void> _send() async {
    final text = ctl.text.trim();
    if (text.isEmpty) return;
    ctl.clear();
    if (await attempt(context, () => ref.api.post(path, {'body': text}))) ref.reload([path]);
  }

  /// Photos only, small and compressed; photoProof uploads and returns the new message's photo id.
  Future<void> _photo() async {
    final st = await ref.api.get('/circles/${widget.circleId}/photo-settings') as Map;
    if (st['allowed'] != true) {
      if (mounted) toast(context, t('Photos are off in this circle.', 'এই সার্কেলে ছবি বন্ধ আছে।'));
      return;
    }
    if (!mounted) return;
    final caption = ctl.text.trim();
    try {
      final id = await photoProof(context, ref, '/circles/${widget.circleId}/photos', extra: {'caption': caption}, title: t('Share a photo', 'ছবি শেয়ার করুন'), note: t('Members of this circle can see it. Anyone can report a photo.', 'সার্কেলের সদস্যরা দেখতে পাবেন। যে কেউ ছবি রিপোর্ট করতে পারেন।'));
      if (id != null) { ctl.clear(); ref.reload([path]); }
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
  }
}

class _PhotoMsg extends ConsumerWidget {
  const _PhotoMsg({required this.circleId, required this.m, required this.onChanged});
  final String circleId;
  final Map m;
  final VoidCallback onChanged;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final p = m['photo'] as Map?;
    final mine = m['mine'] == true;
    final shown = p != null && p['show'] == true;
    final waiting = p != null && p['status'] == 'HIDDEN' && mine;
    final bytes = shown ? ref.watch(_photoBytes('/circles/$circleId/photos/${p['id']}')).value : null;
    return Align(alignment: mine ? Alignment.centerRight : Alignment.centerLeft, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 260), child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
      if (!mine) Tx(m['from']?['name'] ?? '', (ty) => ty.caption, color: ds.brand),
      GestureDetector(
        onLongPress: p == null ? null : () async {
          final ok = await confirm(context, mine ? t('Delete this photo?', 'ছবিটি মুছবেন?') : t('Report this photo?', 'ছবিটি রিপোর্ট করবেন?'),
              mine ? '' : t('It is hidden at once and a moderator checks it.', 'এখনই লুকানো হবে, একজন মডারেটর দেখবেন।'), mine ? t('Delete', 'মুছুন') : t('Report', 'রিপোর্ট'), danger: true);
          if (!ok) return;
          await ref.api.post('/circles/$circleId/photos/${p['id']}/report', {});
          onChanged();
        },
        child: ClipRRect(borderRadius: BorderRadius.circular(16), child: shown && bytes != null
            ? Image.memory(bytes, width: 240, fit: BoxFit.cover)
            : Container(width: 240, height: 120, color: ds.muted, alignment: Alignment.center, padding: const EdgeInsets.all(12),
                child: Tx(waiting ? t('Waiting for a check', 'যাচাইয়ের অপেক্ষায়') : t('Photo hidden', 'ছবি লুকানো'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center))),
      ),
      if ((m['body'] ?? '') != '') Padding(padding: const EdgeInsets.only(top: 4), child: Tx(m['body'], (ty) => ty.bodyM)),
    ])));
  }
}

final _photoBytes = FutureProvider.autoDispose.family<Uint8List, String>((ref, path) => ref.read(apiProvider).bytes(path));

/// Leader's plan editor: time blocks with a type, title, weight and optional guided routine.
class CirclePlanScreen extends ConsumerStatefulWidget {
  const CirclePlanScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<CirclePlanScreen> createState() => _CirclePlanState();
}

class _CirclePlanState extends ConsumerState<CirclePlanScreen> {
  List<Map<String, dynamic>>? blocks;
  bool busy = false;
  static const types = ['WAKE', 'PRAYER', 'EXERCISE', 'STEPS', 'WATER', 'MEAL', 'STUDY', 'SLEEP', 'CUSTOM'];
  String typeName(String x) => switch (x) {
        'WAKE' => t('Wake up', 'ঘুম থেকে ওঠা'), 'PRAYER' => t('Prayer', 'নামাজ'), 'EXERCISE' => t('Exercise', 'ব্যায়াম'), 'STEPS' => t('Steps', 'কদম'), 'WATER' => t('Water', 'পানি'),
        'MEAL' => t('Meal', 'খাবার'), 'STUDY' => t('Study', 'পড়া'), 'SLEEP' => t('Sleep', 'ঘুম'), _ => t('Other', 'অন্য'),
      };
  String iconFor(String x) => switch (x) { 'WAKE' => 'sunrise', 'PRAYER' => 'moon', 'EXERCISE' => 'dumbbell', 'STEPS' => 'footprints', 'WATER' => 'droplet', 'MEAL' => 'utensils', 'STUDY' => 'graduation-cap', 'SLEEP' => 'bed', _ => 'check' };

  @override
  Widget build(BuildContext context) => Load('/circles/${widget.id}', (c) {
        blocks ??= [for (final b in (c['plan']?['blocks'] as List? ?? const [])) (b as Map).cast<String, dynamic>()];
        final list = blocks!..sort((a, b) => (a['startMin'] as num).compareTo(b['startMin'] as num));
        return Screen(back: true, title: t('Circle plan', 'সার্কেল প্ল্যান'), sub: t('Everyone gets these blocks as tasks when you publish.', 'প্রকাশ করলে সবাই এগুলো কাজ হিসেবে পাবেন।'), children: [
          for (final (i, b) in list.indexed) Box(pad: const EdgeInsets.fromLTRB(16, 8, 8, 8), child: RowTile(lx(b['title']), icon: ic(b['icon']), toneIndex: i,
              sub: [clock(_hm(b['startMin'])), typeName(b['type']), t('+${b['weight']}', '+${n(b['weight'])}')].join(' · '), onTap: () => _edit(b),
              trail: CircleBtn(LucideIcons.trash2, onTap: () => setState(() => blocks!.remove(b))))),
          Btn(t('Add block', 'ব্লক যোগ করুন'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () => _edit(null)),
        ], bottom: [
          Btn(t('Save and publish', 'সেভ ও প্রকাশ করুন'), busy: busy, onTap: list.isEmpty ? null : () async {
            setState(() => busy = true);
            final ok = await attempt(context, () async {
              await ref.api.put('/circles/${widget.id}/plan', {'blocks': list});
              await ref.api.post('/circles/${widget.id}/publish');
            });
            if (ok) { ref.reload(['/circles/${widget.id}', '/home', '/circles']); if (mounted) context.pop(); }
            if (mounted) setState(() => busy = false);
          }),
        ]);
      });

  Future<void> _edit(Map<String, dynamic>? b) async {
    final title = TextEditingController(text: b == null ? '' : lx(b['title']));
    var type = (b?['type'] ?? 'CUSTOM') as String;
    var start = (b?['startMin'] ?? 420) as num;
    var weight = (b?['weight'] ?? 6) as num;
    final routine = TextEditingController(text: b?['routineId'] ?? '');
    final saved = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(b == null ? t('New block', 'নতুন ব্লক') : t('Edit block', 'ব্লক বদলান'), (ty) => ty.titleM), gap12,
          Chips([for (final x in types) typeName(x)], isOn: (i) => types[i] == type, onTap: (i) => set(() { type = types[i]; if (title.text.isEmpty) title.text = typeName(type); })), gap12,
          Field(t('Title', 'শিরোনাম'), title), gap8,
          RowTile(t('Time', 'সময়'), icon: LucideIcons.clock, trailText: clock(_hm(start)), onTap: () async { final v = await pickTime(c, _hm(start)); if (v != null) set(() => start = int.parse(v.substring(0, 2)) * 60 + int.parse(v.substring(3, 5))); }),
          RowTile(t('Points', 'পয়েন্ট'), icon: LucideIcons.star, toneIndex: 2, trail: Row(mainAxisSize: MainAxisSize.min, children: [
            CircleBtn(LucideIcons.minus, size: 34, onTap: () => set(() => weight = (weight - 1).clamp(1, 10))), gap8, Tx(n(weight), (ty) => ty.titleS), gap8,
            CircleBtn(LucideIcons.plus, size: 34, onTap: () => set(() => weight = (weight + 1).clamp(1, 10))),
          ])),
          if (type == 'EXERCISE' || type == 'PRAYER') ...[gap8, Field(t('Guided routine (optional)', 'গাইডেড রুটিন (ঐচ্ছিক)'), routine, hint: 'full-body-7-beginner')],
          gap16, Btn(t('Done', 'হয়ে গেছে'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (saved != true) return;
    final row = {...?b, 'type': type, 'title': {'en': title.text.trim().isEmpty ? typeName(type) : title.text.trim(), 'bn': title.text.trim().isEmpty ? typeName(type) : title.text.trim()}, 'startMin': start, 'weight': weight, 'icon': iconFor(type), 'routineId': routine.text.trim().isEmpty ? null : routine.text.trim(), 'weekdays': b?['weekdays'] ?? []};
    setState(() { if (b != null) blocks!.remove(b); blocks!.add(row); });
  }
}

// ---- Leaderboards and badges (Part 3) ------------------------------------------------------------------------------

class LeaderboardScreen extends ConsumerStatefulWidget {
  const LeaderboardScreen({super.key, this.scope, this.circleId});
  final String? scope, circleId;
  @override
  ConsumerState<LeaderboardScreen> createState() => _BoardState();
}

class _BoardState extends ConsumerState<LeaderboardScreen> {
  late String scope = widget.scope ?? 'FRIENDS';
  String window = 'WEEK';
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final path = '/leaderboard?scope=$scope&window=$window${scope == 'CIRCLE' && widget.circleId != null ? '&circleId=${widget.circleId}' : ''}';
    final scopes = [('FRIENDS', t('Friends', 'বন্ধু')), if (widget.circleId != null) ('CIRCLE', t('Circle', 'সার্কেল')), ('DISTRICT', t('District', 'জেলা')), ('COUNTRY', t('Bangladesh', 'বাংলাদেশ'))];
    return Screen(back: true, title: t('Leaderboard', 'লিডারবোর্ড'), actionIcon: LucideIcons.settings2, onAction: _settings, children: [
      Chips([for (final s in scopes) s.$2], isOn: (i) => scopes[i].$1 == scope, onTap: (i) => setState(() => scope = scopes[i].$1)),
      Chips([t('This week', 'এই সপ্তাহ'), t('This month', 'এই মাস')], isOn: (i) => (i == 0) == (window == 'WEEK'), onTap: (i) => setState(() => window = i == 0 ? 'WEEK' : 'MONTH')),
      Tx(t('Ranked by your average over the whole period, so steady days beat one big day.', 'পুরো সময়ের গড় দিয়ে র‍্যাঙ্ক, তাই নিয়মিত দিন একটি বড় দিনের চেয়ে এগিয়ে।'), (ty) => ty.caption, color: ds.text2),
      Load(path, (b) {
        final rows = b['rows'] as List;
        final me = b['me'] as Map?;
        return Column(children: [
          if (me != null) Box(color: ds.primary, child: Row(children: [
            Tx('#${n(me['rank'])}', (ty) => ty.display, color: Colors.white), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Your place of ${b['total']}', '${n(b['total'])} জনের মধ্যে আপনার স্থান'), (ty) => ty.label, color: Colors.white),
              Tx(t('Score ${me['score']} · ${me['days']} active days', 'স্কোর ${n(me['score'])} · ${n(me['days'])} দিন সক্রিয়'), (ty) => ty.caption, color: Colors.white70),
            ])),
            CircleBtn(LucideIcons.share2, onTap: () => shareCard(context, ref, 'BOARD', {'rank': me['rank']}, t('I am #${me['rank']} on DayScore this week!', 'এই সপ্তাহে DayScore-এ আমি ${n(me['rank'])}তম!'))),
          ])),
          gap16,
          if (rows.length <= 1) Empty(t('Just you so far', 'এখনো শুধু আপনি'), scope == 'FRIENDS' ? t('Add friends to see how you do together.', 'বন্ধু যোগ করে একসাথে দেখুন।') : t('People appear after 3 active days, and only if they chose to.', 'কেউ ৩ দিন সক্রিয় থাকলে এবং নিজে চাইলে তবেই দেখা যায়।'), icon: LucideIcons.trophy)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
            for (final r in rows) Container(decoration: BoxDecoration(color: r['me'] == true ? ds.primarySoft : null, borderRadius: BorderRadius.circular(12)), padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6), child: Row(children: [
              SizedBox(width: 30, child: r['rank'] <= 3 ? Icon(LucideIcons.medal, size: 20, color: [const Color(0xFFE0A526), const Color(0xFF9AA3AE), const Color(0xFFB87333)][r['rank'] - 1]) : Tx(n(r['rank']), (ty) => ty.label, color: ds.text2)),
              Avatar(r['name'], size: 34), gap8,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(r['me'] == true ? t('You', 'আপনি') : r['name'], (ty) => ty.label), Tx(t('${r['consistency']}% consistent', '${n(r['consistency'])}% নিয়মিত'), (ty) => ty.caption, color: ds.text2)])),
              Tx(n(r['score']), (ty) => ty.titleS, color: ds.brand),
            ])),
          ])),
        ]);
      }, bare: true),
    ]);
  }

  Future<void> _settings() async {
    final me = ref.read(authProvider).user ?? {};
    var country = me['boardCountry'] == true, hidden = me['boardHidden'] == true;
    final alias = TextEditingController(text: me['alias'] ?? ''), district = TextEditingController(text: me['district'] ?? '');
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Leaderboard privacy', 'লিডারবোর্ডের গোপনীয়তা'), (ty) => ty.titleM), gap12,
          RowTile(t('Show me on district and country boards', 'জেলা ও দেশের বোর্ডে আমাকে দেখান'), icon: LucideIcons.globe, trail: Sw(country, onChanged: (v) => set(() => country = v))),
          RowTile(t('Hide me from all boards', 'সব বোর্ড থেকে আমাকে লুকান'), icon: LucideIcons.eyeOff, toneIndex: 3, trail: Sw(hidden, onChanged: (v) => set(() => hidden = v))),
          gap8, Field(t('Name others see', 'অন্যরা যে নাম দেখবে'), alias, hint: t('First name or a nickname', 'নামের প্রথম অংশ বা ডাকনাম')), gap8,
          Field(t('District', 'জেলা'), district, hint: 'Dhaka'), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (ok != true || !mounted) return;
    await attempt(context, () => ref.api.patch('/board/settings', {'boardCountry': country, 'boardHidden': hidden, 'alias': alias.text.trim(), 'district': district.text.trim()}));
    await ref.read(authProvider.notifier).refreshMe();
    setState(() {});
    ref.invalidate(getProvider);
  }
}

class BadgesScreen extends ConsumerWidget {
  const BadgesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/badges', (rows) {
        final ds = context.ds;
        final list = rows as List;
        final earned = list.where((x) => x['earned'] == true).length;
        final kinds = <String>[for (final x in list) x['kind'] as String].toSet().toList();
        String kindName(String k) => switch (k) { 'BOARD' => t('Leaderboard', 'লিডারবোর্ড'), 'CIRCLE' => t('Circles', 'সার্কেল'), 'SOCIAL' => t('Friends', 'বন্ধু'), 'GUIDED' => t('Guided sessions', 'গাইডেড সেশন'), 'PROGRAM' => t('Programs', 'প্রোগ্রাম'), 'FAITH' => t('Faith', 'ইবাদত'), 'FITNESS' => t('Fitness', 'ফিটনেস'), 'FOOD' => t('Food', 'খাবার'), 'MONEY' => t('Money', 'টাকা'), 'CONSISTENCY' => t('Consistency', 'ধারাবাহিকতা'), 'RECOVERY' => t('Comeback', 'ফিরে আসা'), _ => t('Everyday', 'প্রতিদিন') };
        Color tier(String? x) => switch (x) { 'GOLD' => const Color(0xFFE0A526), 'SILVER' => const Color(0xFF9AA3AE), 'PLATINUM' => const Color(0xFF6C8EBF), _ => const Color(0xFFB87333) };
        return Screen(back: true, title: t('Badges', 'ব্যাজ'), sub: t('$earned of ${list.length} earned · tap one to share', '${n(list.length)}টির মধ্যে ${n(earned)}টি পেয়েছেন · শেয়ার করতে ট্যাপ করুন'), children: [
          for (final k in kinds) ...[
            Sec(kindName(k)),
            Grid2([
              for (final x in list.where((x) => x['kind'] == k)) Box(pad: const EdgeInsets.all(12), radius: 16, color: x['earned'] == true ? null : ds.muted,
                  onTap: x['earned'] == true ? () => shareCard(context, ref, 'BADGE', {'badge': x['title']}, t('I earned the “${lx(x['title'])}” badge on DayScore', 'DayScore-এ “${lx(x['title'])}” ব্যাজ পেয়েছি')) : null, child: Column(children: [
                Container(width: 48, height: 48, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: x['earned'] == true ? tier(x['tier']).withValues(alpha: .18) : ds.surface),
                    child: Icon(ic(x['icon']), color: x['earned'] == true ? tier(x['tier']) : ds.disabled)), gap8,
                Tx(lx(x['title']), (ty) => ty.label, align: TextAlign.center, max: 2, color: x['earned'] == true ? null : ds.text2),
              ])),
            ], cols: 3),
          ],
        ]);
      });
}


/// "Who needs help" (2.23): members with no circle task done in the last three days, so others can cheer. Never a ranking.
class _NeedsHelp extends ConsumerWidget {
  const _NeedsHelp({required this.circleId});
  final String circleId;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/circles/$circleId/help', (h) {
        final list = (h['members'] as List?) ?? const [];
        if (list.isEmpty) return const SizedBox.shrink();
        return Box(color: context.ds.warningSoft, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Could use a cheer', 'একটু উৎসাহ দরকার'), (ty) => ty.titleS), gap4,
          Tx(t('No circle task in the last ${h['days']} days. A kind word helps more than a reminder.', 'গত ${n(h['days'])} দিনে সার্কেলের কোনো কাজ হয়নি। মনে করানোর চেয়ে একটি সদয় কথা বেশি কাজে দেয়।'), (ty) => ty.caption, color: context.ds.text2), gap8,
          for (final m in list) RowTile(m['name'], lead: Avatar(m['name'], size: 32), trail: CircleBtn(LucideIcons.handHeart, size: 32, onTap: () async {
            try { await ref.api.post('/circles/$circleId/nudge', {'userId': m['id']}); if (context.mounted) toast(context, t('Sent with care', 'যত্ন নিয়ে পাঠানো হয়েছে')); } catch (e) { if (context.mounted) toast(context, e.toString()); }
          })),
        ]));
      }, bare: true);
}
