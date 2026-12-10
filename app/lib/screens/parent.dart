import 'dart:typed_data';

import '../ui/kit.dart';
import '../ui/media.dart';
import '../ui/more.dart';

// Parent controls (Phase 3 M38): a child's day plan from a template, today's progress, confirm and photo proof,
// shabash, stars and rewards, homework and reading, the weekly report, linking a teen, and starting Kid Mode.
// Children are never shamed: a miss reads "try again tomorrow", and parents get neutral notes.

const dayTypes = ['SCHOOL', 'HOLIDAY', 'EXAM', 'RAMADAN'];
String dayTypeName(String? d) => switch (d) { 'HOLIDAY' => t('Holiday', 'ছুটির দিন'), 'EXAM' => t('Exam week', 'পরীক্ষার সপ্তাহ'), 'RAMADAN' => t('Ramadan', 'রমজান'), _ => t('School day', 'স্কুলের দিন') };
String doneModeName(String? m) => switch (m) { 'CONFIRM' => t('Child ticks, parent confirms', 'শিশু টিক দেবে, বাবা-মা নিশ্চিত করবেন'), 'PHOTO' => t('Photo proof (kept 7 days)', 'ছবি দিয়ে প্রমাণ (৭ দিন থাকে)'), 'ROUTINE' => t('Done when the guided routine ends', 'গাইডেড রুটিন শেষ হলে'), _ => t('Child ticks', 'শিশু টিক দেবে') };
const _week = [(0, 'Sun', 'রবি'), (1, 'Mon', 'সোম'), (2, 'Tue', 'মঙ্গল'), (3, 'Wed', 'বুধ'), (4, 'Thu', 'বৃহ'), (5, 'Fri', 'শুক্র'), (6, 'Sat', 'শনি')];

void reloadParent(WidgetRef ref, [String? sk]) => ref.reload(['/parent', '/kids', if (sk != null) ...['/parent/s/$sk', '/parent/s/$sk/study', '/parent/s/$sk/report', for (final d in dayTypes) '/parent/s/$sk/plan/$d']]);

String stateName(String s) => switch (s) { 'DONE' => t('Done', 'শেষ'), 'WAITING' => t('Check it', 'দেখে নিন'), 'MISSED' => t('Try again tomorrow', 'কাল আবার চেষ্টা'), _ => t('To do', 'বাকি') };
int stateTone(String s) => switch (s) { 'DONE' => 1, 'WAITING' => 2, 'MISSED' => 3, _ => 0 };

/// Today's ring and counts for one child or teen, as on the /kids dashboard.
class DayRing extends StatelessWidget {
  const DayRing(this.p, {super.key, this.size = 56});
  final Map p;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final pct = num0(p['pct']).toDouble();
    return SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
      SizedBox.square(dimension: size, child: CircularProgressIndicator(value: 1, strokeWidth: size * .11, color: ds.primarySoft)),
      SizedBox.square(dimension: size, child: CircularProgressIndicator(value: (pct / 100).clamp(0, 1), strokeWidth: size * .11, color: p['allDone'] == true ? Ds.success : ds.accent, strokeCap: StrokeCap.round)),
      Tx('${n(p['done'])}/${n(p['total'])}', (ty) => ty.label.copyWith(fontSize: size * .22)),
    ]));
  }
}

/// The parent part of a child's card on /kids. Shows nothing when parent controls are off.
class ParentCardPart extends ConsumerWidget {
  const ParentCardPart(this.c, {super.key});
  final Map c;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final p = c['progress'] as Map;
    final sk = '${c['sk']}';
    if (c['hasPlan'] != true) {
      if (c['band'] == null || c['canEdit'] != true) return const SizedBox.shrink();
      return Padding(padding: const EdgeInsets.only(top: 10), child: Btn(t('Make a daily plan', 'দৈনিক পরিকল্পনা বানান'), kind: BtnKind.soft, icon: LucideIcons.listPlus, onTap: () => context.push('/kids/s/$sk/plan')));
    }
    final next = c['next'] as Map?;
    return Padding(padding: const EdgeInsets.only(top: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      InkWell(onTap: () => context.push('/kids/s/$sk'), child: Row(children: [
        DayRing(p), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${dayTypeName(c['dayType'])} · ${t('${p['done']} done, ${p['remaining']} left', '${n(p['done'])}টি শেষ, ${n(p['remaining'])}টি বাকি')}${num0(p['missed']) > 0 ? t(', ${p['missed']} for tomorrow', ', ${n(p['missed'])}টি কালকের জন্য') : ''}', (ty) => ty.bodyM),
          if (next != null) Tx('${t('Next', 'পরের কাজ')}: ${next['emoji'] ?? ''} ${lx(next['title'])}${next['time'] != null ? ' · ${kidClock(next['time'])}' : ''}', (ty) => ty.caption, color: ds.text2, max: 1),
          gap4,
          Wrap(spacing: 6, runSpacing: 4, children: [
            Tag('⭐ ${n(c['stars'])}', i: 2),
            if (num0(c['streak']) > 0) Tag('🔥 ${t('${c['streak']} days', '${n(c['streak'])} দিন')}', i: 1),
            if (num0(c['waiting']) > 0) Tag(t('${c['waiting']} to check', '${n(c['waiting'])}টি দেখতে হবে'), i: 3),
            if (num0(c['claims']) > 0) Tag(t('${c['claims']} reward asks', '${n(c['claims'])}টি পুরস্কারের অনুরোধ'), i: 0),
          ]),
        ])),
      ])),
      gap12,
      Row(children: [
        if (ref.on('kids.praise')) Expanded(child: Btn(t('Shabash', 'শাবাশ'), kind: BtnKind.soft, icon: LucideIcons.partyPopper, onTap: () => praiseSheet(context, ref, sk))),
        if (c['kind'] == 'child' && ref.on('kids.kidMode') && c['canEdit'] == true) ...[gap8, Expanded(child: Btn(t('Kid Mode', 'কিড মোড'), kind: BtnKind.secondary, icon: LucideIcons.smile, onTap: () => startKidMode(context, ref, c)))],
      ]),
      if ((c['kidMode'] as List?)?.isNotEmpty == true) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(t('Kid Mode is on on ${(c['kidMode'] as List).length} phone(s)', '${n((c['kidMode'] as List).length)}টি ফোনে কিড মোড চালু'), (ty) => ty.caption, color: ds.text2)),
    ]));
  }
}

String kidClock(dynamic hhmm) {
  final p = '$hhmm'.split(':');
  final h = int.tryParse(p[0]) ?? 0, m = int.tryParse(p.length > 1 ? p[1] : '0') ?? 0;
  if (Lang.bn) {
    final part = h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
    final hh = h % 12 == 0 ? 12 : h % 12;
    return '$part ${n(hh)}${m > 0 ? ':${n(m.toString().padLeft(2, '0'))}' : 'টা'}';
  }
  final hh = h % 12 == 0 ? 12 : h % 12;
  return '$hh${m > 0 ? ':${m.toString().padLeft(2, '0')}' : ''} ${h < 12 ? 'am' : 'pm'}';
}

/// The parent's area on /kids: teens, codes and the PIN. Children cards are drawn by KidsScreen.
class ParentExtras extends ConsumerWidget {
  const ParentExtras(this.d, {super.key});
  final Map d;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final teens = (d['cards'] as List).where((c) => c['kind'] == 'teen').toList();
    final invites = d['invites'] as List;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (teens.isNotEmpty) ...[
        Sec(t('Teens', 'কিশোর-কিশোরী')), gap8,
        for (final c in teens) Padding(padding: const EdgeInsets.only(bottom: 12), child: Box(onTap: () => context.push('/kids/s/${c['sk']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Avatar('${c['name']}', size: 44), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx('${c['name']}', (ty) => ty.titleS), Tx(t('Their own account · you see only the tasks you gave', 'নিজের অ্যাকাউন্ট · শুধু আপনার দেওয়া কাজ দেখেন'), (ty) => ty.caption, color: ds.text2),
          ])), Icon(LucideIcons.chevronRight, color: ds.icon)]),
          ParentCardPart(c),
        ]))),
      ],
      for (final i in invites) Padding(padding: const EdgeInsets.only(bottom: 8), child: Box(color: ds.primarySoft, shadow: false, child: Row(children: [
        Icon(i['kind'] == 'TEEN' ? LucideIcons.link : LucideIcons.userPlus, color: ds.brand), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(i['kind'] == 'TEEN' ? t('Code for your teen', 'কিশোর সন্তানের জন্য কোড') : t('Code for a co-parent', 'আরেকজন অভিভাবকের কোড'), (ty) => ty.caption, color: ds.text2),
          Tx('${i['code']}', (ty) => ty.titleM.copyWith(letterSpacing: 3)),
        ])),
        IconButton(tooltip: t('Cancel', 'বাতিল'), icon: const Icon(LucideIcons.x), onPressed: () async { if (await attempt(context, () => ref.api.delete('/parent/invites/${i['id']}'))) reloadParent(ref); }),
      ]))),
      gap8,
      Wrap(spacing: 8, runSpacing: 8, children: [
        if (ref.on('kids.teenLink')) Pill(t('Link a teen (13-17)', 'কিশোর সন্তান যুক্ত করুন'), icon: LucideIcons.link, onTap: () => teenInvite(context, ref)),
        Pill(t('I have a parent code', 'আমার কাছে কোড আছে'), icon: LucideIcons.keyRound, onTap: () async {
          final code = await askText(context, t('Co-parent code', 'অভিভাবকের কোড'), action: t('Join', 'যোগ দিন'));
          if (code == null || code.isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/parent/join', {'code': code}))) { reloadParent(ref); if (context.mounted) toast(context, t('You now co-manage this child', 'এখন আপনিও সন্তানটির দেখাশোনা করবেন')); }
        }),
        if (ref.on('kids.kidMode')) Pill(d['hasPin'] == true ? t('Change parent PIN', 'অভিভাবক পিন বদলান') : t('Set parent PIN', 'অভিভাবক পিন দিন'), icon: LucideIcons.lock, onTap: () => pinSheet(context, ref, d['hasPin'] == true)),
      ]),
    ]);
  }
}

Future<void> teenInvite(BuildContext context, WidgetRef ref) async {
  final r = await ref.api.post('/parent/teen-invite') as Map;
  reloadParent(ref);
  if (!context.mounted) return;
  await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Link your teen', 'কিশোর সন্তানকে যুক্ত করুন'), (ty) => ty.titleM), gap8,
        Tx(t('On their own phone: Me → My parents → enter this code. They will see exactly what you can see before they accept.', 'তার নিজের ফোনে: আমি → আব্বু-আম্মু → এই কোড দিন। গ্রহণের আগে সে দেখবে আপনি ঠিক কী দেখতে পাবেন।'), (ty) => ty.bodyM, color: c.ds.text2), gap16,
        Center(child: Tx('${r['code']}', (ty) => ty.titleL.copyWith(fontSize: 36, letterSpacing: 6))), gap16,
        Btn(t('Share the code', 'কোড শেয়ার করুন'), icon: LucideIcons.share2, onTap: () => shareLink(ref, t('Link with me on DayScore with this code: ${r['code']}', 'DayScore-এ এই কোড দিয়ে আমার সাথে যুক্ত হও: ${r['code']}'), 'https://dayscore.app')),
      ]));
}

Future<void> pinSheet(BuildContext context, WidgetRef ref, bool has) async {
  final v = await askFields(context, t('Parent PIN for Kid Mode', 'কিড মোডের অভিভাবক পিন'), [if (has) (t('Current PIN', 'বর্তমান পিন'), TextInputType.number), (t('New PIN (4 to 6 digits)', 'নতুন পিন (৪-৬ সংখ্যা)'), TextInputType.number)], action: t('Save PIN', 'পিন সেভ করুন'));
  if (v == null || !context.mounted) return;
  if (await attempt(context, () => ref.api.put('/parent/pin', {'pin': v.last, if (has) 'old': v.first}))) { reloadParent(ref); if (context.mounted) toast(context, t('PIN saved', 'পিন সেভ হয়েছে')); }
}

Future<void> startKidMode(BuildContext context, WidgetRef ref, Map c) async {
  final d = ref.read(getProvider('/parent')).value as Map?;
  if (d?['hasPin'] != true) {
    await pinSheet(context, ref, false);
    final again = await ref.api.get('/parent') as Map;
    if (again['hasPin'] != true) return;
  }
  if (!context.mounted) return;
  final ok = await confirm(context, t('Start Kid Mode for ${c['name']}?', '${c['name']}-এর জন্য কিড মোড চালু করবেন?'),
      t('This phone will show only ${c['name']}\'s tasks. Your account is signed out here until you enter your parent PIN. No ads, no chat, no other screens.', 'এই ফোনে শুধু ${c['name']}-এর কাজ দেখাবে। পিন না দেওয়া পর্যন্ত এখানে আপনার অ্যাকাউন্ট বন্ধ থাকবে। বিজ্ঞাপন, চ্যাট বা অন্য স্ক্রিন থাকবে না।'), t('Start', 'চালু করুন'));
  if (!ok || !context.mounted) return;
  await attempt(context, () => ref.read(authProvider.notifier).enterKidMode('${c['id']}'));
}

/// Stickers or a 10-second voice note that appear on the child's screen.
Future<void> praiseSheet(BuildContext context, WidgetRef ref, String sk, {String? taskId}) async {
  final stickers = await _stickers(ref);
  if (!context.mounted) return;
  final pick = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Send a shabash', 'শাবাশ পাঠান'), (ty) => ty.titleM), gap12,
        GridView.count(crossAxisCount: 4, shrinkWrap: true, mainAxisSpacing: 8, crossAxisSpacing: 8, physics: const NeverScrollableScrollPhysics(), children: [
          for (final s in stickers) Box(pad: const EdgeInsets.all(6), radius: 16, onTap: () => Navigator.pop(c, 's:${s['id']}'), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            Text('${s['emoji']}', style: const TextStyle(fontSize: 30)), Tx(Lang.bn ? '${s['bn']}' : '${s['en']}', (ty) => ty.caption.copyWith(fontSize: 10), max: 1, align: TextAlign.center),
          ])),
        ]),
        gap12,
        Btn(t('Record a voice note', 'ভয়েস নোট রেকর্ড করুন'), kind: BtnKind.secondary, icon: LucideIcons.mic, onTap: () => Navigator.pop(c, 'voice')),
      ]));
  if (pick == null || !context.mounted) return;
  String? voice;
  if (pick == 'voice') {
    voice = await recordPraise(context, ref);
    if (voice == null) return;
  }
  if (!context.mounted) return;
  if (await attempt(context, () => ref.api.post('/parent/s/$sk/praise', {if (voice != null) 'voiceKey': voice else 'sticker': pick.substring(2), 'taskId': ?taskId}))) {
    reloadParent(ref, sk);
    if (context.mounted) toast(context, t('Sent! It shows on their screen.', 'পাঠানো হয়েছে! তার স্ক্রিনে দেখাবে।'));
  }
}

List<Map> _stickerCache = const [];
Future<List<Map>> _stickers(WidgetRef ref) async {
  if (_stickerCache.isNotEmpty) return _stickerCache;
  try {
    final d = await ref.api.get('/parent') as Map;
    final list = d['stickers'] as List?;
    if (list != null && list.isNotEmpty) return _stickerCache = list.cast<Map>();
  } catch (_) {}
  return _fallbackStickers.cast<Map>();
}
const _fallbackStickers = [
  {'id': 'star', 'emoji': '🌟', 'en': 'Superstar', 'bn': 'সুপারস্টার'}, {'id': 'clap', 'emoji': '👏', 'en': 'Clap clap!', 'bn': 'হাততালি!'}, {'id': 'heart', 'emoji': '❤️', 'en': 'Love you', 'bn': 'ভালোবাসি'}, {'id': 'trophy', 'emoji': '🏆', 'en': 'Champion', 'bn': 'চ্যাম্পিয়ন'},
  {'id': 'rocket', 'emoji': '🚀', 'en': 'Zoom!', 'bn': 'ঝুম!'}, {'id': 'muscle', 'emoji': '💪', 'en': 'Strong!', 'bn': 'শক্তিশালী!'}, {'id': 'rainbow', 'emoji': '🌈', 'en': 'Beautiful', 'bn': 'সুন্দর'}, {'id': 'lion', 'emoji': '🦁', 'en': 'Brave', 'bn': 'সাহসী'},
  {'id': 'books', 'emoji': '📚', 'en': 'Smart', 'bn': 'বুদ্ধিমান'}, {'id': 'sun', 'emoji': '☀️', 'en': 'Bright day', 'bn': 'ঝলমলে দিন'}, {'id': 'hug', 'emoji': '🤗', 'en': 'Big hug', 'bn': 'বড় আদর'}, {'id': 'medal', 'emoji': '🥇', 'en': 'Number one', 'bn': 'এক নম্বর'},
];

// ---- One child or teen: today ------------------------------------------------------------------------------------------

class SubjectScreen extends ConsumerWidget {
  const SubjectScreen({super.key, required this.sk});
  final String sk;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/parent/s/$sk', (o) {
        final ds = context.ds;
        final d = o as Map;
        final s = d['subject'] as Map;
        final p = d['progress'] as Map;
        final teen = s['kind'] == 'teen';
        final edit = s['canEdit'] == true;
        final tasks = d['tasks'] as List;
        final proposed = d['proposed'] as List;
        final waiting = d['waiting'] as List;
        final claims = (d['claims'] as List).where((c) => c['status'] == 'ASKED').toList();
        return Screen(back: true, title: '${s['name']}', onRefresh: () async => reloadParent(ref, sk), children: [
          Box(color: ds.primarySoft, shadow: false, child: Row(children: [
            DayRing(p, size: 72), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx('${dayTypeName(d['dayType'])} · ${shortDate(parseDay(d['date'])!)}', (ty) => ty.caption, color: ds.text2),
              Tx(p['allDone'] == true ? t('All done today!', 'আজ সব শেষ!') : t('${p['done']} of ${p['total']} done', '${n(p['total'])}টির মধ্যে ${n(p['done'])}টি শেষ'), (ty) => ty.titleM),
              gap4, Wrap(spacing: 6, runSpacing: 4, children: [Tag('⭐ ${n(d['stars'])}', i: 2), if (num0(d['streak']) > 0) Tag('🔥 ${t('${d['streak']} days', '${n(d['streak'])} দিন')}', i: 1)]),
            ])),
          ])),
          if (ref.on('kids.praise')) Btn(t('Send a shabash', 'শাবাশ পাঠান'), icon: LucideIcons.partyPopper, onTap: () => praiseSheet(context, ref, sk)),
          if (waiting.isNotEmpty) ...[
            Sec(t('Check and confirm', 'দেখে নিশ্চিত করুন')),
            for (final w in waiting) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [Text('${w['task']?['emoji'] ?? '⭐'}', style: const TextStyle(fontSize: 26)), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(w['task']?['title']), (ty) => ty.titleS), Tx(shortDate(parseDay(w['date'])!), (ty) => ty.caption, color: ds.text2),
              ]))]),
              if (w['proof'] == true) ...[gap8, _Proof(sk: sk, logId: '${w['id']}')],
              gap8,
              Row(children: [
                Expanded(child: Btn(t('Not yet', 'এখনো না'), kind: BtnKind.secondary, onTap: () async { if (await attempt(context, () => ref.api.post('/parent/s/$sk/logs/${w['id']}/confirm', {'ok': false}))) reloadParent(ref, sk); })), gap8,
                Expanded(child: Btn(t('Yes, done', 'হ্যাঁ, হয়েছে'), icon: LucideIcons.check, onTap: () async { if (await attempt(context, () => ref.api.post('/parent/s/$sk/logs/${w['id']}/confirm', {'ok': true}))) reloadParent(ref, sk); })),
              ]),
            ])),
          ],
          if (claims.isNotEmpty) ...[
            Sec(t('Reward asks', 'পুরস্কারের অনুরোধ')),
            for (final c in claims) Box(child: Row(children: [
              Text('${c['reward']?['emoji'] ?? '🎁'}', style: const TextStyle(fontSize: 26)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(lx(c['reward']?['title']), (ty) => ty.titleS), Tx('⭐ ${n(c['stars'])}', (ty) => ty.caption, color: ds.text2)])),
              TextButton(onPressed: () async { if (await attempt(context, () => ref.api.post('/parent/s/$sk/claims/${c['id']}', {'give': false}))) reloadParent(ref, sk); }, child: Text(t('Not now', 'এখন না'))),
              FilledButton(onPressed: () async { if (await attempt(context, () => ref.api.post('/parent/s/$sk/claims/${c['id']}', {'give': true}))) reloadParent(ref, sk); }, child: Text(t('Give', 'দিন'))),
            ])),
          ],
          if (teen && proposed.isNotEmpty) ...[
            Sec(t('Waiting for ${s['name']}', '${s['name']}-এর উত্তরের অপেক্ষায়')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final x in proposed) RowTile(lx(x['title']), lead: Text('${x['emoji']}', style: const TextStyle(fontSize: 24)),
                  sub: x['status'] == 'CHANGE_ASKED' ? '${t('Asked to change', 'বদল চেয়েছে')}: ${x['teenNote'] ?? ''}' : t('Suggested, not accepted yet', 'প্রস্তাব, এখনো নেয়নি'),
                  trail: x['status'] == 'CHANGE_ASKED' ? Tag(t('Change?', 'বদল?'), i: 2) : null, onTap: edit ? () => taskSheet(context, ref, sk, '${d['dayType']}', task: x) : null),
            ])),
          ],
          Sec(t('Today', 'আজ'), action: edit ? t('Edit plan', 'পরিকল্পনা বদলান') : null, onAction: () => context.push('/kids/s/$sk/plan?day=${d['dayType']}')),
          if (tasks.isEmpty) Empty(t('No plan for ${dayTypeName(d['dayType']).toLowerCase()}', '${dayTypeName(d['dayType'])}-এর পরিকল্পনা নেই'), t('Start from a ready plan in a minute.', 'তৈরি পরিকল্পনা থেকে এক মিনিটে শুরু করুন।'), icon: LucideIcons.listPlus)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final x in tasks) RowTile(lx(x['title']), lead: Text('${x['emoji']}', style: const TextStyle(fontSize: 24)),
                sub: [if (x['time'] != null) kidClock(x['time']), '⭐ ${n(x['stars'])}', if (x['doneMode'] != 'TICK') doneModeName(x['doneMode'])].join(' · '),
                trail: Tag(stateName('${x['state']}'), i: stateTone('${x['state']}')),
                onTap: !teen && edit && x['state'] != 'DONE' ? () async {
                  if (await confirm(context, t('Mark as done?', 'শেষ হিসেবে চিহ্নিত করবেন?'), t('Use this when ${s['name']} did it but could not tick.', '${s['name']} কাজটা করেছে কিন্তু টিক দিতে পারেনি, তখন এটা ব্যবহার করুন।'), t('Done', 'শেষ'))) {
                    if (context.mounted && await attempt(context, () => ref.api.post('/parent/s/$sk/tasks/${x['id']}/done'))) reloadParent(ref, sk);
                  }
                } : null),
          ])),
          LinkGrid([
            if (edit) (LucideIcons.calendarCog, t('Plan and day types', 'পরিকল্পনা ও দিনের ধরন'), '/kids/s/$sk/plan?day=${d['dayType']}'),
            (LucideIcons.gift, t('Stars and rewards', 'তারা ও পুরস্কার'), '/kids/s/$sk/rewards'),
            (LucideIcons.bookOpen, t('Homework and reading', 'হোমওয়ার্ক ও পড়া'), '/kids/s/$sk/study'),
            (LucideIcons.chartColumn, t('Weekly report', 'সাপ্তাহিক রিপোর্ট'), '/kids/s/$sk/report'),
          ]),
          if (teen) ...[
            _SharedCard(d['shared'] as Map, name: '${s['name']}', teenView: false),
            Btn(t('End the link', 'লিংক বন্ধ করুন'), kind: BtnKind.text, onTap: () async {
              if (!await confirm(context, t('End the link with ${s['name']}?', '${s['name']}-এর সাথে লিংক বন্ধ করবেন?'), t('You will no longer see the tasks you gave.', 'আপনার দেওয়া কাজগুলো আর দেখতে পাবেন না।'), t('End', 'বন্ধ করুন'), danger: true)) return;
              if (context.mounted && await attempt(context, () => ref.api.delete('/parent/s/$sk/link'))) { reloadParent(ref); if (context.mounted) context.pop(); }
            }),
          ] else if (edit) Btn(t('Add a co-parent', 'আরেকজন অভিভাবক যোগ করুন'), kind: BtnKind.text, icon: LucideIcons.userPlus, onTap: () async {
            final r = await ref.api.post('/parent/child/${s['id']}/co-parent') as Map;
            reloadParent(ref);
            if (!context.mounted) return;
            await sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  gap16, Tx(t('Co-parent code', 'অভিভাবকের কোড'), (ty) => ty.titleM), gap8,
                  Tx(t('The other parent or a grandparent enters it under Children → I have a parent code.', 'অন্য অভিভাবক বা নানা-দাদু "সন্তান → আমার কাছে কোড আছে"-তে এটা দেবেন।'), (ty) => ty.bodyM, color: c.ds.text2), gap16,
                  Center(child: Tx('${r['code']}', (ty) => ty.titleL.copyWith(fontSize: 36, letterSpacing: 6))), gap16,
                ]));
          }),
        ]);
      });
}

class _Proof extends ConsumerWidget {
  const _Proof({required this.sk, required this.logId});
  final String sk, logId;
  @override
  Widget build(BuildContext context, WidgetRef ref) => FutureBuilder<Uint8List>(
        future: ref.api.bytes('/parent/s/$sk/logs/$logId/proof'),
        builder: (c, s) => s.hasData ? ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(s.data!, height: 180, fit: BoxFit.cover)) : SizedBox(height: 40, child: Center(child: Tx(s.hasError ? t('Photo is gone (kept 7 days)', 'ছবি নেই (৭ দিন থাকে)') : '…', (ty) => ty.caption))),
      );
}

/// "What my parents can see" — the same list on both sides, so nothing is hidden from the teen.
class _SharedCard extends StatelessWidget {
  const _SharedCard(this.s, {required this.name, required this.teenView});
  final Map s;
  final String name;
  final bool teenView;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Tx(teenView ? t('What Abbu and Ammu can see', 'আব্বু-আম্মু কী দেখতে পান') : t('What you can see of $name', '$name-এর কী আপনি দেখতে পান'), (ty) => ty.titleS), gap8,
      for (final x in s['yes'] as List) Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Icon(LucideIcons.eye, size: 16, color: Ds.success), gap8, Expanded(child: Tx(lx(x), (ty) => ty.bodyM))])),
      gap8, Tx(t('Never shared', 'কখনো শেয়ার হয় না'), (ty) => ty.label, color: ds.text2), gap4,
      for (final x in s['no'] as List) Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.eyeOff, size: 16, color: ds.icon), gap8, Expanded(child: Tx(lx(x), (ty) => ty.bodyM, color: ds.text2))])),
      gap4, Tx(t('The link ends by itself at 18.', '১৮ বছরে লিংক নিজে থেকেই শেষ হয়ে যায়।'), (ty) => ty.caption, color: ds.text2),
    ]));
  }
}

// ---- Plan editor -------------------------------------------------------------------------------------------------------

class PlanScreen extends ConsumerStatefulWidget {
  const PlanScreen({super.key, required this.sk, this.day});
  final String sk;
  final String? day;
  @override
  ConsumerState<PlanScreen> createState() => _PlanState();
}

class _PlanState extends ConsumerState<PlanScreen> {
  late String day = dayTypes.contains(widget.day) ? widget.day! : 'SCHOOL';
  @override
  Widget build(BuildContext context) {
    final sk = widget.sk;
    return Load('/parent/s/$sk', (o) {
      final subj = (o as Map)['subject'] as Map;
      final settings = o['settings'] as Map;
      return Load('/parent/s/$sk/plan/$day', (pl) {
        final ds = context.ds;
        final plan = pl as Map;
        final tasks = plan['tasks'] as List;
        final teen = subj['kind'] == 'teen';
        return Screen(back: true, title: t('${subj['name']}\'s plan', '${subj['name']}-এর পরিকল্পনা'), children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [for (final x in dayTypes) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(dayTypeName(x), selected: day == x, onTap: () => setState(() => day = x)))])),
          if (teen) Tx(t('Tasks go to ${subj['name']} as suggestions. They accept or ask for a change.', 'কাজগুলো ${subj['name']}-এর কাছে প্রস্তাব হিসেবে যাবে। সে নেবে বা বদল চাইবে।'), (ty) => ty.caption, color: ds.text2),
          if (tasks.isEmpty) Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Start from a ready plan', 'তৈরি পরিকল্পনা থেকে শুরু করুন'), (ty) => ty.titleS), gap4,
            Tx(t('Made for ${subj['band'] ?? ''} years, ${dayTypeName(day).toLowerCase()}. Edit anything after.', '${subj['band'] ?? ''} বছর, ${dayTypeName(day)}-এর জন্য। পরে যেকোনো কিছু বদলাতে পারবেন।'), (ty) => ty.caption, color: ds.text2), gap12,
            Btn(t('Choose a template', 'টেমপ্লেট বাছুন'), icon: LucideIcons.layoutTemplate, onTap: () => _template(subj, false)),
            if (day != 'SCHOOL') ...[gap8, Btn(t('Copy the school-day plan', 'স্কুলের দিনের পরিকল্পনা কপি'), kind: BtnKind.secondary, onTap: () async { if (await attempt(context, () => ref.api.post('/parent/s/$sk/plan', {'dayType': day, 'copyFrom': 'SCHOOL'}))) reloadParent(ref, sk); })],
          ]))
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final x in tasks) RowTile(lx(x['title']), lead: Text('${x['emoji']}', style: const TextStyle(fontSize: 24)),
                sub: [if (x['time'] != null) kidClock(x['time']), '⭐ ${n(x['stars'])}', doneModeName(x['doneMode']), if (x['key'] == true) t('key task', 'গুরুত্বপূর্ণ'), if (x['status'] != 'ACCEPTED') x['status'] == 'PROPOSED' ? t('suggested', 'প্রস্তাবিত') : t('change asked', 'বদল চাওয়া')].join(' · '),
                chev: true, onTap: () => taskSheet(context, ref, sk, day, task: x)),
          ])),
          Row(children: [
            Expanded(child: Btn(t('Add task', 'কাজ যোগ'), icon: LucideIcons.plus, onTap: () => taskSheet(context, ref, sk, day))),
            if (tasks.isNotEmpty) ...[gap8, Expanded(child: Btn(t('Replace', 'বদলে দিন'), kind: BtnKind.secondary, icon: LucideIcons.layoutTemplate, onTap: () => _template(subj, true)))],
          ]),
          Sec(t('Which days are school days', 'কোন দিন স্কুল')),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final (i, en, bn) in _week) Pill(t(en, bn), selected: (settings['schoolDays'] as List).contains(i), onTap: () async {
              final cur = [...(settings['schoolDays'] as List)];
              cur.contains(i) ? cur.remove(i) : cur.add(i);
              if (await attempt(context, () => ref.api.patch('/parent/s/$sk/settings', {'schoolDays': cur}))) reloadParent(ref, sk);
            }),
          ]),
          Box(onTap: () => _special(settings), child: Row(children: [
            const Icon(LucideIcons.calendarRange), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Exam week, Ramadan or a holiday', 'পরীক্ষা, রমজান বা ছুটি'), (ty) => ty.titleS),
              Tx((settings['override'] as Map?)?['dayType'] != null ? '${dayTypeName(settings['override']['dayType'])}: ${shortDate(parseDay(settings['override']['from'])!)} – ${shortDate(parseDay(settings['override']['to'] ?? settings['override']['from'])!)}' : t('Set dates and that plan runs on those days', 'তারিখ দিন, ওই দিনগুলোতে সেই পরিকল্পনা চলবে'), (ty) => ty.caption, color: ds.text2),
            ])),
            const Icon(LucideIcons.chevronRight),
          ])),
          Sec(t('Tell me when', 'কখন জানাবে')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final (k, en, bn) in [('keyDone', 'A key task is done', 'গুরুত্বপূর্ণ কাজ শেষ হলে'), ('missed', 'A key task is not ticked by its time', 'সময়মতো গুরুত্বপূর্ণ কাজে টিক না পড়লে'), ('dayEnd', 'Day-end summary (8 pm)', 'দিনের শেষে সারাংশ (রাত ৮টা)'), ('weekly', 'Weekly report (Friday)', 'সাপ্তাহিক রিপোর্ট (শুক্রবার)')])
              Row(children: [Expanded(child: Tx(t(en, bn), (ty) => ty.bodyM)), Sw((settings['notify'] as Map?)?[k] != false, onChanged: (v) async { if (await attempt(context, () => ref.api.patch('/parent/s/$sk/settings', {'notify': {k: v}}))) reloadParent(ref, sk); })]),
          ])),
        ]);
      });
    });
  }

  Future<void> _template(Map subj, bool replace) async {
    final list = await ref.api.get('/parent/templates?dayType=$day') as List;
    if (!mounted) return;
    final band = subj['band'];
    list.sort((a, b) => (a['ageBand'] == band ? 0 : 1).compareTo(b['ageBand'] == band ? 0 : 1));
    final id = await sheet<String>(context, (c) => ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .8), child: ListView(shrinkWrap: true, children: [
          gap16, Tx(t('Ready plans', 'তৈরি পরিকল্পনা'), (ty) => ty.titleM), gap12,
          for (final x in list) Padding(padding: const EdgeInsets.only(bottom: 8), child: Box(border: x['ageBand'] == band ? c.ds.accent : null, onTap: () => Navigator.pop(c, '${x['id']}'), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(x['name']), (ty) => ty.titleS), gap4,
            Tx((x['tasks'] as List).map((y) => '${y['emoji']} ${lx(y['title'])}').join('  ·  '), (ty) => ty.caption, color: c.ds.text2, max: 3),
          ]))),
        ])));
    if (id == null || !mounted) return;
    if (replace && !await confirm(context, t('Replace this plan?', 'এই পরিকল্পনা বদলাবেন?'), t('Today\'s ticks stay. The old tasks are removed from the plan.', 'আজকের টিক থাকবে। পুরনো কাজগুলো পরিকল্পনা থেকে সরবে।'), t('Replace', 'বদলান'))) return;
    if (mounted && await attempt(context, () => ref.api.post('/parent/s/${widget.sk}/plan', {'templateId': id, 'dayType': day, 'replace': replace}))) reloadParent(ref, widget.sk);
  }

  Future<void> _special(Map settings) async {
    var type = (settings['override'] as Map?)?['dayType'] as String? ?? 'EXAM';
    DateTimeRange? range;
    final r = await sheet<String>(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          gap16, Tx(t('Special days', 'বিশেষ দিন'), (ty) => ty.titleM), gap12,
          Chips([for (final x in ['EXAM', 'RAMADAN', 'HOLIDAY']) dayTypeName(x)], isOn: (i) => type == ['EXAM', 'RAMADAN', 'HOLIDAY'][i], onTap: (i) => set(() => type = ['EXAM', 'RAMADAN', 'HOLIDAY'][i])), gap12,
          Box(onTap: () async { final now = DateTime.now(); final x = await showDateRangePicker(context: c, firstDate: now.subtract(const Duration(days: 1)), lastDate: now.add(const Duration(days: 90))); if (x != null) set(() => range = x); }, child: Row(children: [
            const Icon(LucideIcons.calendar), gap12, Expanded(child: Tx(range == null ? t('Pick the dates', 'তারিখ বাছুন') : '${shortDate(range!.start)} – ${shortDate(range!.end)}', (ty) => ty.bodyL)),
          ])), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: range == null ? null : () => Navigator.pop(c, 'save')),
          if ((settings['override'] as Map?)?['dayType'] != null) ...[gap8, Btn(t('Back to normal days', 'সাধারণ দিনে ফিরুন'), kind: BtnKind.text, onTap: () => Navigator.pop(c, 'clear'))],
        ])));
    if (r == null || !mounted) return;
    final body = r == 'clear' ? {'override': null} : {'override': {'dayType': type, 'from': ymd(range!.start), 'to': ymd(range!.end)}};
    if (await attempt(context, () => ref.api.patch('/parent/s/${widget.sk}/settings', body))) reloadParent(ref, widget.sk);
  }
}

/// Add or edit one task: name, emoji, time, stars, how it counts as done, routine, key task.
Future<void> taskSheet(BuildContext context, WidgetRef ref, String sk, String day, {Map? task}) async {
  final title = TextEditingController(text: task == null ? '' : lx(task['title']));
  final emoji = TextEditingController(text: task?['emoji'] ?? '⭐');
  String? time = task?['time'];
  var stars = num0(task?['stars'] ?? 1).toInt();
  var mode = task?['doneMode'] ?? 'TICK';
  String? routine = task?['routineSlug'];
  var key = task?['key'] == true;
  const routines = [('kids-brush-2min', '🪥 Brush teeth, 2 min~দাঁত ব্রাশ, ২ মিনিট'), ('kids-fun', '🦸 Superhero playtime~সুপারহিরো খেলা'), ('calm-breathing', '🎈 Calm breathing~শান্ত শ্বাস'), ('wudu-learn', '💧 Wudu step by step~ধাপে ধাপে অজু'), ('salah-fajr-learn', '🤲 Learn Fajr prayer~ফজরের নামাজ শেখা')];
  final r = await sheet<String>(context, (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(task == null ? t('New task', 'নতুন কাজ') : t('Edit task', 'কাজ বদলান'), (ty) => ty.titleM), gap12,
        Row(children: [SizedBox(width: 72, child: Field(t('Icon', 'চিহ্ন'), emoji)), gap8, Expanded(child: Field(t('Task', 'কাজ'), title))]), gap8,
        Box(onTap: () async { final x = await pickTime(c, time); set(() => time = x); }, child: Row(children: [const Icon(LucideIcons.clock), gap12, Expanded(child: Tx(time == null ? t('Any time', 'যেকোনো সময়') : kidClock(time), (ty) => ty.bodyL)), if (time != null) IconButton(icon: const Icon(LucideIcons.x), onPressed: () => set(() => time = null))])), gap8,
        Row(children: [Expanded(child: Tx(t('Stars', 'তারা'), (ty) => ty.bodyL)), IconButton(icon: const Icon(LucideIcons.minus), onPressed: () => set(() => stars = (stars - 1).clamp(0, 20))), Tx('⭐ ${n(stars)}', (ty) => ty.titleS), IconButton(icon: const Icon(LucideIcons.plus), onPressed: () => set(() => stars = (stars + 1).clamp(0, 20)))]),
        Tx(t('How it counts as done', 'কীভাবে শেষ ধরা হবে'), (ty) => ty.label), gap4,
        for (final m in ['TICK', 'CONFIRM', 'PHOTO', 'ROUTINE']) RowTile(doneModeName(m), lead: RadioDot(mode == m), onTap: () => set(() => mode = m)),
        if (mode == 'ROUTINE') Wrap(spacing: 6, runSpacing: 6, children: [for (final (slug, l) in routines) Pill(lx({'en': l.split('~')[0], 'bn': l.split('~')[1]}), selected: routine == slug, onTap: () => set(() => routine = slug))]),
        Row(children: [Expanded(child: Tx(t('Key task: tell me when done or missed', 'গুরুত্বপূর্ণ: শেষ হলে বা বাদ গেলে জানাও'), (ty) => ty.bodyM)), Sw(key, onChanged: (v) => set(() => key = v))]),
        gap12, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, 'save')),
        if (task != null) ...[gap8, Btn(t('Remove from plan', 'পরিকল্পনা থেকে সরান'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, 'del'))],
      ]))));
  if (r == null || !context.mounted) return;
  if (r == 'del') {
    if (await attempt(context, () => ref.api.delete('/parent/s/$sk/tasks/${task!['id']}'))) reloadParent(ref, sk);
    return;
  }
  if (title.text.trim().isEmpty) return toast(context, t('Give the task a name', 'কাজের নাম দিন'));
  if (mode == 'ROUTINE' && routine == null) return toast(context, t('Pick a routine', 'একটা রুটিন বাছুন'));
  final name = title.text.trim();
  final body = {'title': task == null ? name : {...(task['title'] as Map), (Lang.bn ? 'bn' : 'en'): name}, 'emoji': emoji.text.trim(), 'time': time, 'stars': stars, 'doneMode': mode, 'routineSlug': mode == 'ROUTINE' ? routine : null, 'key': key};
  if (await attempt(context, () => task == null ? ref.api.post('/parent/s/$sk/plan/$day/tasks', body) : ref.api.patch('/parent/s/$sk/tasks/${task['id']}', body))) reloadParent(ref, sk);
}

// ---- Rewards -----------------------------------------------------------------------------------------------------------

class RewardsScreen extends ConsumerWidget {
  const RewardsScreen({super.key, required this.sk});
  final String sk;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/parent/s/$sk', (o) {
        final ds = context.ds;
        final d = o as Map;
        final s = d['subject'] as Map;
        final rewards = d['rewards'] as List;
        final claims = d['claims'] as List;
        return Screen(back: true, title: t('Stars and rewards', 'তারা ও পুরস্কার'), children: [
          Box(color: ds.warningSoft, shadow: false, child: Row(children: [
            const Text('⭐', style: TextStyle(fontSize: 40)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('${s['name']} has ${d['stars']} stars', '${s['name']}-এর ${n(d['stars'])} তারা'), (ty) => ty.titleM), Tx(t('Stars come from tasks. Nothing is bought in the app.', 'তারা আসে কাজ থেকে। অ্যাপে কিছু কেনা হয় না।'), (ty) => ty.caption, color: ds.text2)])),
          ])),
          Sec(t('Rewards', 'পুরস্কার'), action: s['canEdit'] == true ? t('Add', 'যোগ') : null, onAction: () => _addReward(context, ref, s)),
          if (rewards.isEmpty) Empty(t('No rewards yet', 'এখনো পুরস্কার নেই'), t('Pick from ideas like a park trip or a new book.', 'পার্কে যাওয়া বা নতুন বইয়ের মতো আইডিয়া থেকে বাছুন।'), icon: LucideIcons.gift)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final r in rewards) RowTile(lx(r['title']), lead: Text('${r['emoji']}', style: const TextStyle(fontSize: 26)), sub: [if (r['pocketTaka'] != null) t('pays ${taka(r['pocketTaka'])} to pocket money', 'হাতখরচে ${taka(r['pocketTaka'])} যাবে')].join(), trailText: '⭐ ${n(r['stars'])}',
                onTap: s['canEdit'] == true ? () async { if (await confirm(context, t('Remove this reward?', 'পুরস্কারটি সরাবেন?'), lx(r['title']), t('Remove', 'সরান'), danger: true) && context.mounted && await attempt(context, () => ref.api.delete('/parent/s/$sk/rewards/${r['id']}'))) reloadParent(ref, sk); } : null),
          ])),
          if (claims.isNotEmpty) ...[
            Sec(t('History', 'ইতিহাস')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final c in claims) RowTile(lx(c['reward']?['title']), lead: Text('${c['reward']?['emoji'] ?? '🎁'}', style: const TextStyle(fontSize: 22)), sub: shortDate(DateTime.parse('${c['createdAt']}').toLocal()),
                  trail: Tag(switch (c['status']) { 'GIVEN' => t('Given', 'দেওয়া হয়েছে'), 'NOT_NOW' => t('Not now', 'এখন না'), _ => t('Asked', 'চাওয়া হয়েছে') }, i: c['status'] == 'GIVEN' ? 1 : c['status'] == 'ASKED' ? 2 : 0)),
            ])),
          ],
        ]);
      });

  Future<void> _addReward(BuildContext context, WidgetRef ref, Map s) async {
    final ideas = await ref.api.get('/parent/reward-ideas?band=${s['band'] ?? ''}') as List;
    if (!context.mounted) return;
    final pick = await sheet<Map>(context, (c) => ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .8), child: ListView(shrinkWrap: true, children: [
          gap16, Tx(t('Pick a reward', 'পুরস্কার বাছুন'), (ty) => ty.titleM), gap8,
          Btn(t('Write my own', 'নিজে লিখি'), kind: BtnKind.secondary, icon: LucideIcons.pencil, onTap: () => Navigator.pop(c, {'own': true})), gap8,
          for (final x in ideas) RowTile(lx(x['title']), lead: Text('${x['emoji']}', style: const TextStyle(fontSize: 24)), trailText: '⭐ ${n(x['stars'])}', onTap: () => Navigator.pop(c, x as Map)),
        ])));
    if (pick == null || !context.mounted) return;
    final v = await askFields(context, t('Reward', 'পুরস্কার'), [(t('Name', 'নাম'), null), (t('Stars', 'তারা'), TextInputType.number), (t('Pocket money (taka, optional)', 'হাতখরচ (টাকা, ঐচ্ছিক)'), TextInputType.number)],
        initial: pick['own'] == true ? null : [lx(pick['title']), '${pick['stars']}', '']);
    if (v == null || !context.mounted) return;
    final body = {'title': pick['own'] == true || v[0] != lx(pick['title']) ? v[0] : pick['title'], 'emoji': pick['emoji'] ?? '🎁', 'stars': int.tryParse(v[1]) ?? 0, 'pocketTaka': int.tryParse(v[2])};
    if (await attempt(context, () => ref.api.post('/parent/s/$sk/rewards', body))) reloadParent(ref, sk);
  }
}

// ---- Homework, exams, reading -------------------------------------------------------------------------------------------

class KidStudyScreen extends ConsumerWidget {
  const KidStudyScreen({super.key, required this.sk});
  final String sk;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/parent/s/$sk/study', (o) {
        final ds = context.ds;
        final d = o as Map;
        final hw = d['homework'] as List, exams = d['exams'] as List, reading = d['reading'] as List;
        final rw = d['readingWeek'] as Map;
        return Screen(back: true, title: t('Homework and reading', 'হোমওয়ার্ক ও পড়া'), children: [
          if (exams.isNotEmpty) Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Exams', 'পরীক্ষা'), (ty) => ty.titleS), gap8,
            for (final e in exams) Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [
              Container(width: 54, padding: const EdgeInsets.symmetric(vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(12)), child: Column(children: [Tx(n(e['daysLeft']), (ty) => ty.titleM), Tx(t('days', 'দিন'), (ty) => ty.caption)])), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx('${e['subject']}', (ty) => ty.titleS), Tx('${shortDate(parseDay(e['date'])!)}${'${e['note']}'.isNotEmpty ? ' · ${e['note']}' : ''}', (ty) => ty.caption, color: ds.text2)])),
              IconButton(icon: const Icon(LucideIcons.trash2, size: 18), onPressed: () async { if (await attempt(context, () => ref.api.delete('/parent/s/$sk/exams/${e['id']}'))) reloadParent(ref, sk); }),
            ])),
          ])),
          Sec(t('Homework', 'হোমওয়ার্ক'), action: t('Add', 'যোগ'), onAction: () async {
            final v = await askFields(context, t('Homework', 'হোমওয়ার্ক'), [(t('Subject', 'বিষয়'), null), (t('What to do', 'কী করতে হবে'), null), (t('Due in how many days', 'কত দিন পর জমা'), TextInputType.number)], initial: ['', '', '1']);
            if (v == null || !context.mounted) return;
            final due = ymd(DateTime.now().add(Duration(days: int.tryParse(v[2]) ?? 1)));
            if (await attempt(context, () => ref.api.post('/parent/s/$sk/homework', {'subject': v[0], 'title': v[1], 'due': due}))) reloadParent(ref, sk);
          }),
          if (hw.isEmpty) Empty(t('No homework listed', 'কোনো হোমওয়ার্ক নেই'), t('Add it by subject with a due date.', 'বিষয় ও জমার তারিখসহ যোগ করুন।'), icon: LucideIcons.notebookPen)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final h in hw) RowTile('${h['title']}', lead: CheckDot(h['done'] == true), sub: '${h['subject']} · ${num0(h['daysLeft']) == 0 ? t('today', 'আজ') : num0(h['daysLeft']) == 1 ? t('tomorrow', 'আগামীকাল') : shortDate(parseDay(h['due'])!)}', dim: h['done'] == true,
                onTap: () async { if (await attempt(context, () => ref.api.patch('/parent/s/$sk/homework/${h['id']}', {'done': h['done'] != true}))) reloadParent(ref, sk); }),
          ])),
          Btn(t('Add an exam date', 'পরীক্ষার তারিখ যোগ'), kind: BtnKind.secondary, icon: LucideIcons.calendarPlus, onTap: () async {
            final v = await askFields(context, t('Exam', 'পরীক্ষা'), [(t('Subject', 'বিষয়'), null), (t('In how many days', 'কত দিন পর'), TextInputType.number), (t('Note (optional)', 'নোট (ঐচ্ছিক)'), null)]);
            if (v == null || !context.mounted) return;
            if (await attempt(context, () => ref.api.post('/parent/s/$sk/exams', {'subject': v[0], 'date': ymd(DateTime.now().add(Duration(days: int.tryParse(v[1]) ?? 7))), 'note': v[2]}))) reloadParent(ref, sk);
          }),
          Sec(t('Reading log', 'পড়ার লগ'), action: t('Add', 'যোগ'), onAction: () => readingSheet(context, ref, '/parent/s/$sk/reading', () => reloadParent(ref, sk))),
          Tx(t('This week: ${rw['minutes']} minutes, ${rw['pages']} pages', 'এই সপ্তাহে: ${n(rw['minutes'])} মিনিট, ${n(rw['pages'])} পৃষ্ঠা'), (ty) => ty.bodyM, color: ds.text2),
          if (reading.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final r in reading.take(10)) RowTile('${r['book']}', icon: LucideIcons.bookOpen, sub: shortDate(parseDay(r['date'])!), trailText: t('${r['minutes']} min', '${n(r['minutes'])} মিনিট')),
          ])),
        ]);
      });
}

Future<void> readingSheet(BuildContext context, WidgetRef ref, String path, VoidCallback done) async {
  final v = await askFields(context, t('What did you read?', 'কী পড়লে?'), [(t('Book', 'বই'), null), (t('Pages', 'পৃষ্ঠা'), TextInputType.number), (t('Minutes', 'মিনিট'), TextInputType.number)]);
  if (v == null || !context.mounted) return;
  if (await attempt(context, () => ref.api.post(path, {'book': v[0], 'pages': int.tryParse(v[1]) ?? 0, 'minutes': int.tryParse(v[2]) ?? 0}))) done();
}

// ---- Weekly report -------------------------------------------------------------------------------------------------------

String kidCatName(String c) => switch (c) { 'STUDY' => t('Study', 'পড়াশোনা'), 'READING' => t('Reading', 'বই পড়া'), 'EXERCISE' => t('Exercise', 'ব্যায়াম'), 'FAITH' => t('Prayer and faith', 'নামাজ ও ধর্ম'), 'HYGIENE' => t('Brushing and bath', 'দাঁত ব্রাশ ও গোসল'), 'CHORE' => t('Chores', 'ঘরের কাজ'), 'SLEEP' => t('Sleep', 'ঘুম'), 'SCREEN' => t('Screen pledge', 'স্ক্রিনের প্রতিজ্ঞা'), 'FOOD' => t('Meals', 'খাবার'), 'SCHOOL' => t('School', 'স্কুল'), 'PLAY' => t('Play', 'খেলা'), 'MIND' => t('Calm', 'শান্ত থাকা'), _ => t('Home', 'বাড়ি') };

class ReportScreen extends ConsumerWidget {
  const ReportScreen({super.key, required this.sk});
  final String sk;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/parent/s/$sk/report', (o) {
        final ds = context.ds;
        final r = o as Map;
        final days = r['byDay'] as List;
        final cats = (r['byCategory'] as List).toList()..sort((a, b) => num0(b['total']).compareTo(num0(a['total'])));
        final sug = r['suggestion'] as Map?;
        return Screen(back: true, title: t('${r['name']}\'s week', '${r['name']}-এর সপ্তাহ'), sub: '${shortDate(parseDay(r['from'])!)} – ${shortDate(parseDay(r['to'])!)}', children: [
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Each day', 'প্রতিদিন'), (ty) => ty.titleS), gap12,
            Bars([for (final d in days) num0(d['pct']) / 100], [for (final d in days) dayName(parseDay(d['date'])!).characters.take(Lang.bn ? 2 : 3).toString()], highlight: days.indexWhere((d) => d['date'] == r['best']?['date'])),
            if (r['best'] != null) ...[gap8, Tx(t('Best day: ${dayName(parseDay(r['best']['date'])!)} (${r['best']['pct']}%)', 'সেরা দিন: ${dayName(parseDay(r['best']['date'])!)} (${n(r['best']['pct'])}%)'), (ty) => ty.caption, color: ds.text2)],
          ])),
          Grid2([
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('📖', style: TextStyle(fontSize: 24)), Tx(t('${r['readingMin']} min', '${n(r['readingMin'])} মিনিট'), (ty) => ty.titleM), Tx(t('reading', 'পড়া'), (ty) => ty.caption, color: ds.text2)])),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('🏃', style: TextStyle(fontSize: 24)), Tx(n(r['exercise']), (ty) => ty.titleM), Tx(t('exercise sessions', 'ব্যায়ামের সেশন'), (ty) => ty.caption, color: ds.text2)])),
          ]),
          if (sug != null) Box(color: ds.successSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(LucideIcons.lightbulb), gap12,
            Expanded(child: Tx(t('"${lx(sug['title'])}" gets done more around ${kidClock('${sug['hour']}:00')}. Moving it there may work better.', '"${lx(sug['title'])}" বেশি হচ্ছে ${kidClock('${sug['hour']}:00')}-এর দিকে। ওই সময়ে সরালে ভালো হতে পারে।'), (ty) => ty.bodyM)),
          ])),
          Sec(t('By kind of task', 'কাজের ধরন অনুযায়ী')),
          Box(child: Column(children: [
            for (final c in cats) Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [Expanded(child: Tx(kidCatName('${c['category']}'), (ty) => ty.bodyM)), Tx('${n(c['done'])}/${n(c['total'])}', (ty) => ty.label)]), gap4,
              ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: num0(c['pct']) / 100, minHeight: 8, color: ds.accent, backgroundColor: ds.primarySoft)),
            ])),
          ])),
          Tx(t('Missed tasks are just for tomorrow. Praise what went well.', 'বাদ পড়া কাজ শুধু কালকের জন্য। যা ভালো হয়েছে তার প্রশংসা করুন।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

// ---- The teen's own screen --------------------------------------------------------------------------------------------------

class TeenScreen extends ConsumerWidget {
  const TeenScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/teen', (o) {
        final ds = context.ds;
        final d = o as Map;
        void reload() => ref.reload(['/teen']);
        if (d['linked'] != true) {
          return Screen(back: true, title: t('My parents', 'আব্বু-আম্মু'), children: [
            Tx(t('If your parent gave you a code, you can link your account. Here is exactly what they will see.', 'আব্বু-আম্মু কোড দিলে অ্যাকাউন্ট যুক্ত করতে পারো। তাঁরা ঠিক কী দেখবেন, নিচে আছে।'), (ty) => ty.bodyM, color: ds.text2),
            _SharedCard(d['shared'] as Map, name: '', teenView: true),
            Btn(t('Enter the code', 'কোড দাও'), icon: LucideIcons.link, onTap: () async {
              final v = await askFields(context, t('Link with my parent', 'আব্বু-আম্মুর সাথে যুক্ত হই'), [(t('Code', 'কোড'), null), (t('My birth date (YYYY-MM-DD)', 'আমার জন্মতারিখ (YYYY-MM-DD)'), TextInputType.datetime)], action: t('Accept and link', 'রাজি, যুক্ত করো'));
              if (v == null || !context.mounted) return;
              if (await attempt(context, () => ref.api.post('/teen/link', {'code': v[0], 'birthDate': v[1]}))) reload();
            }),
          ]);
        }
        final tasks = d['tasks'] as List;
        final proposed = d['proposed'] as List;
        final p = d['progress'] as Map;
        return Screen(back: true, title: t('From my parents', 'আব্বু-আম্মুর দেওয়া'), onRefresh: () async => reload(), children: [
          Box(color: ds.primarySoft, shadow: false, child: Row(children: [
            DayRing(p, size: 64), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('${p['done']} of ${p['total']} done', '${n(p['total'])}টির মধ্যে ${n(p['done'])}টি শেষ'), (ty) => ty.titleM),
              Tx('⭐ ${n(d['stars'])} · ${t('your own tasks stay private', 'তোমার নিজের কাজ গোপন থাকে')}', (ty) => ty.caption, color: ds.text2),
            ])),
          ])),
          for (final pr in (d['praise'] as List).take(1)) Box(color: ds.warningSoft, shadow: false, child: Row(children: [
            Text(pr['kind'] == 'VOICE' ? '🎙️' : _stickerEmoji('${pr['sticker']}'), style: const TextStyle(fontSize: 30)), gap12,
            Expanded(child: Tx(t('Shabash from ${pr['fromName']}!', '${pr['fromName']}-এর কাছ থেকে শাবাশ!'), (ty) => ty.titleS)),
            if (pr['kind'] == 'VOICE') IconButton(icon: const Icon(LucideIcons.play), onPressed: () async { final b = await ref.api.bytes('/teen/blob/${pr['voiceKey']}'); await playBytes(b, 'audio/wav'); }),
          ])),
          if (proposed.isNotEmpty) ...[
            Sec(t('Suggested by your parents', 'আব্বু-আম্মুর প্রস্তাব'), action: proposed.any((x) => x['status'] == 'PROPOSED') ? t('Accept all', 'সব নাও') : null, onAction: () async { if (await attempt(context, () => ref.api.post('/teen/tasks/accept-all'))) reload(); }),
            for (final x in proposed) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [Text('${x['emoji']}', style: const TextStyle(fontSize: 24)), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(x['title']), (ty) => ty.titleS), Tx([if (x['time'] != null) kidClock(x['time']), '⭐ ${n(x['stars'])}'].join(' · '), (ty) => ty.caption, color: ds.text2),
                if (x['status'] == 'CHANGE_ASKED') Tx('${t('You asked', 'তুমি চেয়েছ')}: ${x['teenNote'] ?? ''}', (ty) => ty.caption, color: ds.brand),
              ]))]),
              gap8,
              Row(children: [
                Expanded(child: Btn(t('Ask to change', 'বদল চাই'), kind: BtnKind.secondary, onTap: () async {
                  final note = await askText(context, t('What would work better?', 'কী হলে ভালো হয়?'), action: t('Send', 'পাঠাও'));
                  if (note == null || note.isEmpty || !context.mounted) return;
                  if (await attempt(context, () => ref.api.post('/teen/tasks/${x['id']}/change', {'note': note}))) reload();
                })), gap8,
                Expanded(child: Btn(t('Accept', 'নিলাম'), onTap: () async { if (await attempt(context, () => ref.api.post('/teen/tasks/${x['id']}/accept'))) reload(); })),
              ]),
            ])),
          ],
          Sec(t('Today', 'আজ')),
          if (tasks.isEmpty) Empty(t('Nothing from your parents today', 'আজ আব্বু-আম্মুর দেওয়া কিছু নেই'), t('Your own tasks are on your Home screen.', 'তোমার নিজের কাজ হোম স্ক্রিনে।'), icon: LucideIcons.sun)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final x in tasks) RowTile(lx(x['title']), lead: Text('${x['emoji']}', style: const TextStyle(fontSize: 24)), sub: [if (x['time'] != null) kidClock(x['time']), '⭐ ${n(x['stars'])}'].join(' · '),
                trail: x['state'] == 'DONE' || x['state'] == 'WAITING' ? Tag(stateName('${x['state']}'), i: stateTone('${x['state']}')) : Btn(t('Done', 'শেষ'), wide: false, kind: BtnKind.soft, onTap: () async {
                  String? proof;
                  if (x['doneMode'] == 'PHOTO') { proof = await photoProof(context, ref, '/teen/blob'); if (proof == null) return; }
                  if (context.mounted && await attempt(context, () => ref.api.post('/teen/tasks/${x['id']}/done', {'proofKey': ?proof}))) reload();
                })),
          ])),
          if ((d['rewards'] as List).isNotEmpty) ...[
            Sec(t('Rewards', 'পুরস্কার')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final r in d['rewards'] as List) RowTile(lx(r['title']), lead: Text('${r['emoji']}', style: const TextStyle(fontSize: 24)), sub: '⭐ ${n(r['stars'])}',
                  trail: num0(d['stars']) >= num0(r['stars']) ? Btn(t('Ask', 'চাই'), wide: false, kind: BtnKind.soft, onTap: () async { if (await attempt(context, () => ref.api.post('/teen/rewards/${r['id']}/claim'))) { reload(); if (context.mounted) toast(context, t('Sent to your parents', 'আব্বু-আম্মুর কাছে পাঠানো হয়েছে')); } }) : Tx(t('${num0(r['stars']) - num0(d['stars'])} more', 'আর ${n(num0(r['stars']) - num0(d['stars']))}'), (ty) => ty.caption)),
            ])),
          ],
          _SharedCard(d['shared'] as Map, name: '', teenView: true),
          for (final pa in d['parents'] as List) Btn(t('End the link with ${pa['name']}', '${pa['name']}-এর সাথে লিংক বন্ধ'), kind: BtnKind.text, onTap: () async {
            if (!await confirm(context, t('End the link?', 'লিংক বন্ধ করবে?'), t('${pa['name']} will be told. Talk together first if you can.', '${pa['name']}-কে জানানো হবে। পারলে আগে কথা বলে নাও।'), t('End', 'বন্ধ করো'), danger: true)) return;
            if (context.mounted && await attempt(context, () => ref.api.delete('/teen/links/${pa['id']}'))) reload();
          }),
        ]);
      });
}

String _stickerEmoji(String id) => (_fallbackStickers.firstWhere((s) => s['id'] == id, orElse: () => const {'emoji': '🌟'}))['emoji'] as String;
