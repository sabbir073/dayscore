import 'package:url_launcher/url_launcher.dart';

import '../ui/ads.dart';
import '../ui/kit.dart';
import '../ui/more.dart';

// ---- Life areas, Easy Mode and coach style (Phase 2 Part 20.1-20.2, 11) ---------------------------------------------

String coachName(String? s) => switch (s) { 'GENTLE' => t('Gentle', 'কোমল'), 'DIRECT' => t('Direct', 'সোজাসাপ্টা'), 'FIRM' => t('Firm', 'কড়া'), _ => t('Gentle', 'কোমল') };

class AreasScreen extends ConsumerWidget {
  const AreasScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/areas', (a) {
        final ds = context.ds;
        final areas = a['areas'] as List;
        Future<void> save(Map<String, dynamic> b) async { await ref.api.patch('/me/life', b); ref.reload(['/areas', '/home', '/motivation']); }
        return Screen(back: true, title: t('Life areas', 'জীবনের দিকগুলো'), sub: t('Turn on the parts of life you want DayScore to help with.', 'যে দিকগুলোতে সাহায্য চান সেগুলো চালু করুন।'), children: [
          Box(child: Row(children: [
            const IconBadge(LucideIcons.squareDashedMousePointer), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Easy Mode', 'সহজ মোড'), (ty) => ty.label), Tx(t('Bigger text, fewer things on Home.', 'বড় লেখা, হোমে কম জিনিস।'), (ty) => ty.caption, color: ds.text2)])),
            Sw(a['easyMode'] == true, onChanged: (v) => save({'easyMode': v})),
          ])),
          Sec(t('Coach style', 'কোচের ধরন')),
          Chips([for (final s in ['GENTLE', 'DIRECT', 'FIRM']) coachName(s)], isOn: (i) => a['coachStyle'] == ['GENTLE', 'DIRECT', 'FIRM'][i], onTap: (i) => save({'coachStyle': ['GENTLE', 'DIRECT', 'FIRM'][i]})),
          Tx(t('Changes how reminders and messages sound.', 'রিমাইন্ডার ও বার্তার সুর বদলায়।'), (ty) => ty.caption, color: ds.text2),
          Sec(t('Areas', 'দিকসমূহ')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, x) in areas.indexed) RowTile(lx(x['name']), icon: ic(x['icon']), toneIndex: i, sub: x['tasks'] == 0 ? t('No tasks today', 'আজ কোনো কাজ নেই') : t('${x['done']} of ${x['tasks']} done today', 'আজ ${n(x['tasks'])}টির ${n(x['done'])}টি শেষ'),
                trail: Sw(x['on'] == true, onChanged: (v) => save({'areasOn': [for (final y in areas) if (y['code'] == x['code'] ? v : y['on'] == true) y['code']]}))),
          ])),
          Btn(t('Choose a life template', 'জীবনের টেমপ্লেট বাছুন'), kind: BtnKind.soft, icon: LucideIcons.userRoundCog, onTap: () => context.push('/personas')),
        ]);
      });
}

class PersonasScreen extends ConsumerWidget {
  const PersonasScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/personas', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Life templates', 'জীবনের টেমপ্লেট'), sub: t('Pick the one closest to your days. It adds a starter routine you can change.', 'আপনার দিনের সবচেয়ে কাছেরটি বাছুন। একটি শুরুর রুটিন যোগ হবে, পরে বদলানো যাবে।'), children: [
          for (final (i, p) in list.indexed) Box(onTap: () => _apply(context, ref, p), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [IconBadge(ic(p['icon']), bg: tone(context, i).$1, fg: tone(context, i).$2), gap12, Expanded(child: Tx(lx(p['name']), (ty) => ty.titleS)), Icon(LucideIcons.chevronRight, size: 20, color: context.ds.icon)]),
            gap8, Tx(lx(p['summary']), (ty) => ty.bodyM, color: context.ds.text2), gap8,
            Wrap(spacing: 6, runSpacing: 6, children: [for (final s in (p['skeleton'] as List).take(4)) Tag('${s['time']} ${lx(s['title'])}', i: i)]),
          ])),
        ]);
      });

  Future<void> _apply(BuildContext context, WidgetRef ref, Map p) async {
    if (!await confirm(context, t('Use “${lx(p['name'])}”?', '“${lx(p['name'])}” ব্যবহার করবেন?'), t('We add its daily tasks and starter items. Your current tasks stay.', 'এর দৈনিক কাজ ও শুরুর জিনিস যোগ হবে। আপনার আগের কাজ থাকবে।'), t('Use it', 'ব্যবহার করুন')) || !context.mounted) return;
    if (await attempt(context, () => ref.api.post('/personas/${p['code']}/apply', {'programs': true}))) {
      ref.reload(['/home', '/areas', '/people', '/reading-plans']);
      if (context.mounted) { toast(context, t('Added to your day', 'আপনার দিনে যোগ হয়েছে')); context.go('/home'); }
    }
  }
}

// ---- Routine templates and quiz (Part 20.6) ------------------------------------------------------------------------

class RoutineTemplatesScreen extends ConsumerWidget {
  const RoutineTemplatesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/routine-templates', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Daily routines', 'দৈনিক রুটিন'), sub: t('Ready-made mornings, evenings and workdays.', 'তৈরি সকাল, সন্ধ্যা ও কর্মদিবস।'), actionIcon: LucideIcons.sparkles, onAction: () => _quiz(context, ref), children: [
          Box(color: context.ds.primarySoft, onTap: () => _quiz(context, ref), child: Row(children: [const Icon(LucideIcons.sparkles), gap12, Expanded(child: Tx(t('Not sure? Answer 10 quick questions.', 'নিশ্চিত নন? ১০টি ছোট প্রশ্নের উত্তর দিন।'), (ty) => ty.label))])),
          for (final x in list) _TemplateCard(x),
        ]);
      });

  Future<void> _quiz(BuildContext context, WidgetRef ref) async {
    final qs = (ref.read(configProvider).value?['routineQuiz'] as List?) ?? const [];
    final answers = <String>[];
    for (final (qi, q) in qs.indexed) {
      if (!context.mounted) return;
      final a = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Tx(t('Question ${qi + 1} of ${qs.length}', 'প্রশ্ন ${n(qi + 1)} / ${n(qs.length)}'), (ty) => ty.caption, color: c.ds.text2), gap4,
            Bar((qi + 1) / qs.length), gap12,
            Tx(lx(q['q']), (ty) => ty.titleM), gap12,
            for (final o in (q['a'] as List)) Padding(padding: const EdgeInsets.only(bottom: 8), child: Btn(lx(o[0]), kind: BtnKind.soft, onTap: () => Navigator.pop(c, o[1] as String))),
          ]));
      if (a == null) return;
      answers.add(a);
    }
    final r = await ref.api.post('/routine-quiz', {'answers': answers}) as Map;
    if (!context.mounted) return;
    sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('We suggest', 'আমাদের পরামর্শ'), (ty) => ty.titleM), gap12,
          for (final x in (r['templates'] as List)) _TemplateCard(x),
        ]));
  }
}

class _TemplateCard extends ConsumerWidget {
  const _TemplateCard(this.x);
  final dynamic x;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Padding(padding: const EdgeInsets.only(bottom: 4), child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Expanded(child: Tx(lx(x['name']), (ty) => ty.titleS)), if (x['userId'] != null) Tag(t('Mine', 'আমার'), i: 2)]), gap8,
        for (final i in (x['items'] as List)) Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(children: [
          SizedBox(width: 56, child: Tx(clock(i['time']), (ty) => ty.caption, color: context.ds.text2)), Icon(ic(i['icon']), size: 16, color: context.ds.brand), gap8, Expanded(child: Tx(lx(i['title']), (ty) => ty.bodyM)),
        ])),
        gap8, Btn(t('Add to my day', 'আমার দিনে যোগ করুন'), kind: BtnKind.secondary, onTap: () async {
          final r = await ref.api.post('/routine-templates/${x['id']}/apply', {});
          ref.reload(['/home']);
          if (context.mounted) toast(context, t('Added ${(r as Map)['added'] ?? ''} tasks', '${n(r['added'] ?? '')}টি কাজ যোগ হয়েছে'));
        }),
      ])));
}

// ---- Self-care articles (Part 20.7) --------------------------------------------------------------------------------

class ArticlesScreen extends ConsumerWidget {
  const ArticlesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/articles', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Read and learn', 'পড়ুন ও শিখুন'), sub: t('Two-minute reads, each with a source.', 'দুই মিনিটের লেখা, প্রতিটির সূত্রসহ।'), children: [
          for (final (i, a) in list.indexed) RowTile(lx(a['title']), icon: LucideIcons.bookOpen, toneIndex: i, sub: t('${a['minutes']} min read', '${n(a['minutes'])} মিনিটের পড়া'), chev: true, onTap: () => context.push('/articles/${a['id']}')),
        ]);
      });
}

class ArticleScreen extends ConsumerWidget {
  const ArticleScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/articles/$id', (a) => Screen(back: true, title: lx(a['title']), children: [
        if (a['reviewedById'] == null) const ReviewNote(),
        Tx(lx(a['body']), (ty) => ty.bodyL),
        for (final s in (a['sources'] as List? ?? const [])) RowTile(s['name'] ?? '', icon: LucideIcons.link, sub: s['url'], onTap: s['url'] == null ? null : () => launchUrl(Uri.parse(s['url']))),
      ]));
}

// ---- Coach, identity and recovery (Part 10-11) ---------------------------------------------------------------------

class CoachScreen extends ConsumerWidget {
  const CoachScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/motivation', (m) {
        final ds = context.ds;
        final ids = m['identity'] as List;
        final rec = m['recovery'] as Map?;
        return Screen(back: true, title: t('Motivation', 'অনুপ্রেরণা'), actionIcon: LucideIcons.settings2, onAction: () => context.push('/areas'), onRefresh: () => ref.refresh(getProvider('/motivation').future), children: [
          Box(color: ds.primary, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TODAY’S INTENTION', 'আজকের সংকল্প'), (ty) => ty.caption, color: Colors.white70), gap4,
            Tx(lx(m['intention']), (ty) => ty.titleM, color: Colors.white),
          ])),
          Stats([('${n(m['discipline'])}%', t('Discipline (14 days)', 'শৃঙ্খলা (১৪ দিন)')), (n(m['activeDays14']), t('Active days', 'সক্রিয় দিন')), (coachName(m['coachStyle']), t('Coach', 'কোচ'))], colored: true),
          Sec(t('Who I am becoming', 'আমি যা হয়ে উঠছি'), action: t('Add', 'যোগ'), onAction: () => _addIdentity(context, ref, m['suggestions'] as List)),
          if (ids.isEmpty) Tx(t('Write one line like “I am someone who walks every day.”', '“আমি প্রতিদিন হাঁটি এমন একজন” এমন একটি লাইন লিখুন।'), (ty) => ty.bodyM, color: ds.text2),
          for (final x in ids) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: RowTile(x['text'], icon: LucideIcons.sparkle, trail: CircleBtn(LucideIcons.x, size: 30, onTap: () async { await ref.api.delete('/identity/${x['id']}'); ref.reload(['/motivation', '/home']); }))),
          if (m['quote'] != null) NoteCard('“${lx(m['quote']['text'])}”', '— ${m['quote']['author'] ?? ''}${m['quote']['source'] != null ? ' (${m['quote']['source']})' : ''}', icon: LucideIcons.quote),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Tough few days?', 'কঠিন কয়েকটা দিন?'), (ty) => ty.titleS), gap4,
            Tx(rec != null ? t('Recovery mode is on until ${shortDate(parseDay(rec['until'])!)}. Only your 3 most important tasks count.', '${shortDate(parseDay(rec['until'])!)} পর্যন্ত রিকভারি মোড চালু। শুধু সবচেয়ে জরুরি ৩টি কাজ গোনা হবে।')
                : t('Recovery mode keeps only your 3 most important tasks for 3 days, so the streak is safe.', 'রিকভারি মোডে ৩ দিন শুধু সবচেয়ে জরুরি ৩টি কাজ থাকে, তাই ধারাবাহিকতা নষ্ট হয় না।'), (ty) => ty.bodyM, color: ds.text2), gap12,
            Btn(rec != null ? t('Stop recovery mode', 'রিকভারি মোড বন্ধ') : t('Start recovery mode', 'রিকভারি মোড চালু'), kind: BtnKind.soft, onTap: () async {
              final r = await ref.api.post(rec != null ? '/recovery/stop' : '/recovery/start');
              ref.reload(['/motivation', '/home']);
              if (context.mounted && (r as Map)['message'] != null) toast(context, lx(r['message']));
            }),
          ])),
          LinkGrid([(LucideIcons.flag, t('Next steps', 'পরের ধাপ'), '/milestones'), (LucideIcons.chartLine, t('Progress', 'অগ্রগতি'), '/progress'), (LucideIcons.bookOpen, t('Read and learn', 'পড়ুন ও শিখুন'), '/articles'), (LucideIcons.medal, t('Badges', 'ব্যাজ'), '/badges')]),
        ]);
      });

  Future<void> _addIdentity(BuildContext context, WidgetRef ref, List sugg) async {
    final ctl = TextEditingController();
    final v = await sheet<String>(context, (c) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('I am someone who…', 'আমি এমন একজন যে…'), (ty) => ty.titleM), gap12,
          Field(t('Your line', 'আপনার লাইন'), ctl, autofocus: true), gap12,
          Wrap(spacing: 8, runSpacing: 8, children: [for (final s in sugg.take(8)) Pill(lx(s['text']), onTap: () => Navigator.pop(c, lx(s['text'])))]), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, ctl.text.trim())),
        ])));
    if (v == null || v.isEmpty || !context.mounted) return;
    if (await attempt(context, () => ref.api.post('/identity', {'text': v}))) ref.reload(['/motivation', '/home']);
  }
}

// ---- People (Part 20.4) --------------------------------------------------------------------------------------------

class PeopleScreen extends ConsumerWidget {
  const PeopleScreen({super.key});
  static List<(String, String)> rels() => [('PARENT', t('Parent', 'মা-বাবা')), ('SPOUSE', t('Spouse', 'স্বামী/স্ত্রী')), ('CHILD', t('Child', 'সন্তান')), ('SIBLING', t('Sibling', 'ভাই-বোন')), ('RELATIVE', t('Relative', 'আত্মীয়')), ('FRIEND', t('Friend', 'বন্ধু')), ('OTHER', t('Other', 'অন্যান্য'))];
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/people', (rows) {
        final list = rows as List;
        final due = list.where((x) => x['due'] == true).toList();
        return Screen(back: true, title: t('My people', 'আমার মানুষেরা'), sub: t('Remember to call, and never miss a birthday.', 'ফোন করতে মনে রাখুন, জন্মদিন ভুলবেন না।'), actionIcon: LucideIcons.userPlus, onAction: () => _edit(context, ref, null), children: [
          if (due.isNotEmpty) Box(color: context.ds.warningSoft, shadow: false, child: Tx(t('Time to call: ${due.map((x) => x['name']).join(', ')}', 'ফোন করার সময়: ${due.map((x) => x['name']).join(', ')}'), (ty) => ty.label)),
          for (final p in list) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Avatar(p['name']), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(p['name'], (ty) => ty.titleS),
                Tx([rels().firstWhere((r) => r.$1 == p['relation'], orElse: () => ('', '')).$2, if ((p['city'] ?? '').isNotEmpty) p['city'], if (p['daysSince'] != null) t('last call ${p['daysSince']} d ago', '${n(p['daysSince'])} দিন আগে কথা')].where((s) => s.isNotEmpty).join(' · '), (ty) => ty.caption, color: context.ds.text2),
              ])),
              CircleBtn(LucideIcons.pencil, size: 34, onTap: () => _edit(context, ref, p)),
            ]),
            if (p['birthday'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Tag('🎂 ${shortDate(parseDay(p['birthday'])!)}', i: 1)),
            gap12,
            Row(children: [
              if ((p['phone'] ?? '').isNotEmpty) ...[Expanded(child: Btn(t('Call', 'ফোন'), kind: BtnKind.soft, icon: LucideIcons.phone, onTap: () async { await launchUrl(Uri.parse('tel:${p['phone']}')); await ref.api.post('/people/${p['id']}/contacted'); ref.reload(['/people']); })), gap8],
              Expanded(child: Btn(t('Talked today', 'আজ কথা হয়েছে'), kind: BtnKind.secondary, icon: LucideIcons.check, onTap: () async { await ref.api.post('/people/${p['id']}/contacted'); ref.reload(['/people']); })),
            ]),
          ])),
          if (list.isEmpty) Empty(t('Add your people', 'আপনার মানুষদের যোগ করুন'), t('Parents, family and close friends. We remind you to stay in touch.', 'মা-বাবা, পরিবার ও কাছের বন্ধু। যোগাযোগ রাখতে মনে করিয়ে দেব।'), icon: LucideIcons.heartHandshake),
        ]);
      });

  Future<void> _edit(BuildContext context, WidgetRef ref, Map? p) async {
    var rel = p?['relation'] ?? 'PARENT';
    final name = TextEditingController(text: p?['name']), phone = TextEditingController(text: p?['phone']), city = TextEditingController(text: p?['city']), every = TextEditingController(text: '${p?['callEvery'] ?? 7}'), bday = TextEditingController(text: p?['birthday'] ?? '');
    final ok = await sheet<String>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(p == null ? t('Add a person', 'মানুষ যোগ করুন') : p['name'], (ty) => ty.titleM), gap12,
          Field(t('Name', 'নাম'), name, autofocus: p == null), gap8,
          Chips([for (final r in rels()) r.$2], isOn: (i) => rel == rels()[i].$1, onTap: (i) => set(() => rel = rels()[i].$1)), gap8,
          Field(t('Phone', 'ফোন'), phone, kb: TextInputType.phone), gap8,
          Field(t('City', 'শহর'), city), gap8,
          Field(t('Birthday (YYYY-MM-DD)', 'জন্মদিন (YYYY-MM-DD)'), bday, kb: TextInputType.datetime), gap8,
          Field(t('Remind me to call every … days', 'প্রতি … দিনে ফোনের কথা মনে করান'), every, kb: TextInputType.number), gap16,
          Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, 'save')),
          if (p != null) Btn(t('Remove', 'সরান'), kind: BtnKind.text, onTap: () => Navigator.pop(c, 'delete')),
        ])))));
    if (ok == null || !context.mounted) return;
    if (ok == 'delete') { await ref.api.delete('/people/${p!['id']}'); ref.reload(['/people']); return; }
    final body = {'name': name.text.trim(), 'relation': rel, 'phone': phone.text.trim(), 'city': city.text.trim(), 'callEvery': int.tryParse(every.text), 'birthday': bday.text.trim().isEmpty ? null : bday.text.trim()};
    if (await attempt(context, () => p == null ? ref.api.post('/people', body) : ref.api.patch('/people/${p['id']}', body))) ref.reload(['/people']);
  }
}

// ---- Trips (Part 20.5) ---------------------------------------------------------------------------------------------

String purposeName(String? p) => switch (p) { 'HOLIDAY' => t('Holiday', 'ছুটি'), 'WORK' => t('Work', 'কাজ'), 'UMRAH' => t('Umrah / Hajj', 'উমরাহ / হজ'), _ => t('Family visit', 'পরিবারের কাছে') };

class TripsScreen extends ConsumerWidget {
  const TripsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/trips', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Trips', 'ভ্রমণ'), sub: t('Packing lists and plans for every trip.', 'প্রতিটি ভ্রমণের গোছানোর তালিকা ও পরিকল্পনা।'), children: [
          for (final (i, x) in list.indexed) Box(onTap: () => context.push('/trips/${x['id']}'), child: Row(children: [
            IconBadge(LucideIcons.luggage, bg: tone(context, i).$1, fg: tone(context, i).$2), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(x['destination'], (ty) => ty.titleS),
              Tx('${purposeName(x['purpose'])} · ${shortDate(parseDay(x['startDate'])!)} – ${shortDate(parseDay(x['endDate'])!)}', (ty) => ty.caption, color: context.ds.text2), gap8,
              Bar(x['total'] == 0 ? 0 : num0(x['done']) / num0(x['total'])),
            ])),
          ])),
          if (list.isEmpty) Empty(t('No trips yet', 'এখনো কোনো ভ্রমণ নেই'), t('Plan your next trip and we make the packing list.', 'পরের ভ্রমণের পরিকল্পনা করুন, গোছানোর তালিকা আমরা বানাব।'), icon: LucideIcons.plane),
        ], bottom: [Btn(t('Plan a trip', 'ভ্রমণের পরিকল্পনা'), icon: LucideIcons.plus, onTap: () => _new(context, ref))]);
      });

  Future<void> _new(BuildContext context, WidgetRef ref) async {
    var purpose = 'FAMILY';
    final dest = TextEditingController(), from = TextEditingController(text: ymd(DateTime.now().add(const Duration(days: 7)))), to = TextEditingController(text: ymd(DateTime.now().add(const Duration(days: 9)))), budget = TextEditingController();
    final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('New trip', 'নতুন ভ্রমণ'), (ty) => ty.titleM), gap12,
          Field(t('Where to?', 'কোথায়?'), dest, autofocus: true), gap8,
          Chips([for (final p in ['FAMILY', 'HOLIDAY', 'WORK', 'UMRAH']) purposeName(p)], isOn: (i) => purpose == ['FAMILY', 'HOLIDAY', 'WORK', 'UMRAH'][i], onTap: (i) => set(() => purpose = ['FAMILY', 'HOLIDAY', 'WORK', 'UMRAH'][i])), gap8,
          Row(children: [Expanded(child: Field(t('From', 'শুরু'), from)), gap8, Expanded(child: Field(t('To', 'শেষ'), to))]), gap8,
          Field(t('Budget (৳, optional)', 'বাজেট (৳, ঐচ্ছিক)'), budget, kb: TextInputType.number), gap16,
          Btn(t('Create', 'তৈরি করুন'), onTap: () => Navigator.pop(c, true)),
        ]))));
    if (ok != true || !context.mounted) return;
    try {
      final r = await ref.api.post('/trips', {'destination': dest.text.trim(), 'purpose': purpose, 'startDate': from.text.trim(), 'endDate': to.text.trim(), 'budget': ?num.tryParse(budget.text)}) as Map;
      ref.reload(['/trips']);
      if (context.mounted) context.push('/trips/${r['id']}');
    } catch (e) { if (context.mounted) toast(context, e.toString()); }
  }
}

class TripScreen extends ConsumerWidget {
  const TripScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/trips/$id', (x) {
        final items = x['items'] as List;
        return Screen(back: true, title: x['destination'], sub: '${purposeName(x['purpose'])} · ${shortDate(parseDay(x['startDate'])!)} – ${shortDate(parseDay(x['endDate'])!)}${x['budget'] != null ? ' · ${taka(x['budget'])}' : ''}',
            actionIcon: LucideIcons.trash2, onAction: () async {
              if (await confirm(context, t('Delete this trip?', 'ভ্রমণ মুছবেন?'), t('The list is removed too.', 'তালিকাও মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) { await ref.api.delete('/trips/$id'); ref.reload(['/trips']); if (context.mounted) context.pop(); }
            }, children: [
          Tx(t('${items.where((i) => i['done'] == true).length} of ${items.length} packed', '${n(items.length)}টির ${n(items.where((i) => i['done'] == true).length)}টি গোছানো'), (ty) => ty.label),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final i in items) InkWell(onTap: () async { await ref.api.patch('/trip-items/${i['id']}', {'done': i['done'] != true}); ref.reload(['/trips/$id', '/trips']); },
                child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [CheckDot(i['done'] == true, size: 22), gap12, Expanded(child: Tx(i['title'], (ty) => ty.bodyM, color: i['done'] == true ? context.ds.text2 : null))]))),
          ])),
        ], bottom: [Btn(t('Add item', 'জিনিস যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          final v = await askText(context, t('Add to the list', 'তালিকায় যোগ'));
          if (v == null || v.isEmpty) return;
          await ref.api.post('/trips/$id/items', {'title': v});
          ref.reload(['/trips/$id', '/trips']);
        })]);
      });
}

// ---- Monthly bazar (Part 20.10) ------------------------------------------------------------------------------------

class BazarScreen extends ConsumerWidget {
  const BazarScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/bazar', (b) {
        final ds = context.ds;
        final items = b['items'] as List;
        final runs = [('MONTHLY', t('Monthly', 'মাসিক')), ('WEEKLY', t('Weekly', 'সাপ্তাহিক')), ('DAILY', t('Daily', 'দৈনিক'))];
        void reload() => ref.reload(['/bazar']);
        return Screen(back: true, title: t('Monthly bazar', 'মাসের বাজার'), sub: t('For ${b['familySize']} people · this month', '${n(b['familySize'])} জনের জন্য · এই মাস'), actionIcon: LucideIcons.users, onAction: () async {
          final v = await askText(context, t('How many people at home?', 'বাসায় কতজন?'), initial: '${b['familySize']}', kb: TextInputType.number);
          if (v == null || int.tryParse(v) == null) return;
          await ref.api.put('/bazar', {'familySize': int.parse(v)});
          reload();
        }, children: [
          Stats([(taka(b['estimate']), t('Estimate', 'আনুমানিক')), (taka(b['bought']), t('Bought', 'কেনা হয়েছে')), ('${items.where((i) => i['done'] == true).length}/${items.length}', t('Items', 'জিনিস'))], colored: true),
          for (final r in runs) if (items.any((i) => i['run'] == r.$1)) ...[
            Sec(r.$2, action: t('To shopping list', 'কেনাকাটার তালিকায়'), onAction: () async { final x = await ref.api.post('/bazar/to-shopping', {'run': r.$1}); if (context.mounted) toast(context, t('${(x as Map)['added'] ?? ''} items added', '${n(x['added'] ?? '')}টি যোগ হয়েছে')); }),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [
              for (final i in items.where((i) => i['run'] == r.$1)) InkWell(onTap: () async { await ref.api.patch('/bazar/items/${i['id']}', {'done': i['done'] != true}); reload(); },
                  onLongPress: () async {
                    final v = await askText(context, t('Price paid (৳)', 'দাম (৳)'), initial: '${i['price'] ?? ''}', kb: TextInputType.number);
                    if (v == null || num.tryParse(v) == null) return;
                    await ref.api.patch('/bazar/items/${i['id']}', {'price': num.parse(v)});
                    reload();
                  },
                  child: Padding(padding: const EdgeInsets.symmetric(vertical: 9), child: Row(children: [
                    CheckDot(i['done'] == true, size: 22), gap12,
                    Expanded(child: Tx(i['name'], (ty) => ty.bodyM, color: i['done'] == true ? ds.text2 : null)),
                    Tx('${n(i['qty'])} ${i['unit']}', (ty) => ty.caption, color: ds.text2), gap12,
                    SizedBox(width: 72, child: Tx(i['price'] == null ? '' : taka(i['price']), (ty) => ty.label, align: TextAlign.right)),
                  ]))),
            ])),
          ],
          Tx(t('Tap to tick. Press and hold to change the price; we remember it for next month.', 'টিক দিতে চাপুন। দাম বদলাতে চেপে ধরুন; পরের মাসে মনে রাখব।'), (ty) => ty.caption, color: ds.text2),
        ], bottom: [Btn(t('Add item', 'জিনিস যোগ'), kind: BtnKind.soft, icon: LucideIcons.plus, onTap: () async {
          final v = await askFields(context, t('Add to bazar', 'বাজারে যোগ'), [(t('Name', 'নাম'), null), (t('Quantity', 'পরিমাণ'), TextInputType.number), (t('Unit (kg, L, pcs)', 'একক (কেজি, লিটার, পিস)'), null)]);
          if (v == null || v[0].isEmpty) return;
          await ref.api.post('/bazar/items', {'name': v[0], 'qty': num.tryParse(v[1]) ?? 1, 'unit': v[2].isEmpty ? 'pcs' : v[2]});
          reload();
        })]);
      });
}

// ---- Chores (Part 20.10) -------------------------------------------------------------------------------------------

class ChoresScreen extends ConsumerStatefulWidget {
  const ChoresScreen({super.key});
  @override
  ConsumerState<ChoresScreen> createState() => _ChoresState();
}

class _ChoresState extends ConsumerState<ChoresScreen> {
  final picked = <String>{};
  bool busy = false;
  @override
  Widget build(BuildContext context) => Load('/list-templates?kind=CHORE', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Home chores', 'ঘরের কাজ'), sub: t('Pick the chores to add to your days. Each repeats on its usual days.', 'দিনে যোগ করার কাজ বাছুন। প্রতিটি নিজের দিনে ফিরে আসবে।'), children: [
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final x in list) InkWell(onTap: () => setState(() => picked.contains(x['id']) ? picked.remove(x['id']) : picked.add(x['id'])), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
              CheckDot(picked.contains(x['id']), square: true), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(x['title']), (ty) => ty.label),
                Tx((x['items'] as List).map((i) => (i['days'] as List? ?? const []).join(' ')).join(' · '), (ty) => ty.caption, color: context.ds.text2),
              ])),
            ]))),
          ])),
        ], bottom: [Btn(t('Add ${picked.length} chores', '${n(picked.length)}টি কাজ যোগ করুন'), busy: busy, onTap: picked.isEmpty ? null : () async {
          setState(() => busy = true);
          final ok = await attempt(context, () => ref.api.post('/chores/apply', {'ids': picked.toList()}));
          if (!context.mounted) return;
          setState(() => busy = false);
          if (ok) { ref.reload(['/home']); toast(context, t('Added to your days', 'আপনার দিনে যোগ হয়েছে')); context.pop(); }
        })]);
      });
}

// ---- Reminders (Part 20.12) ----------------------------------------------------------------------------------------

class RemindersScreen extends ConsumerWidget {
  const RemindersScreen({super.key});
  static const days = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/r/reminders', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Reminders', 'রিমাইন্ডার'), sub: t('Bills, medicine, filters, calls: anything that repeats.', 'বিল, ওষুধ, ফিল্টার, ফোন: যা বারবার আসে।'), children: [
          for (final (i, x) in list.indexed) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: RowTile(x['title'], icon: LucideIcons.bellRing, toneIndex: i, dim: x['active'] != true,
              sub: (x['days'] as List).isEmpty ? t('Every day', 'প্রতিদিন') : (x['days'] as List).join(' '),
              trail: Row(mainAxisSize: MainAxisSize.min, children: [
                Sw(x['active'] == true, onChanged: (v) async { await ref.api.patch('/r/reminders/${x['id']}', {'active': v}); ref.reload(['/r/reminders']); }), gap4,
                CircleBtn(LucideIcons.trash2, size: 32, onTap: () async { await ref.api.delete('/r/reminders/${x['id']}'); ref.reload(['/r/reminders']); }),
              ]))),
          if (list.isEmpty) Empty(t('No reminders', 'কোনো রিমাইন্ডার নেই'), t('Add one for anything you tend to forget.', 'যা ভুলে যান তার জন্য একটি যোগ করুন।'), icon: LucideIcons.bell),
        ], bottom: [Btn(t('Add reminder', 'রিমাইন্ডার যোগ'), icon: LucideIcons.plus, onTap: () async {
          final title = TextEditingController();
          final on = <String>{};
          final ok = await sheet<bool>(context, (c) => StatefulBuilder(builder: (c, set) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Tx(t('New reminder', 'নতুন রিমাইন্ডার'), (ty) => ty.titleM), gap12,
                Field(t('What?', 'কী?'), title, autofocus: true), gap12,
                Tx(t('Which days? (none = every day)', 'কোন দিন? (কিছু না = প্রতিদিন)'), (ty) => ty.label), gap8,
                Chips(days, isOn: (i) => on.contains(days[i]), onTap: (i) => set(() => on.contains(days[i]) ? on.remove(days[i]) : on.add(days[i]))), gap16,
                Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
              ]))));
          if (ok != true || title.text.trim().isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/r/reminders', {'title': title.text.trim(), 'days': on.toList(), 'kind': 'CUSTOM', 'area': 'HOME', 'active': true}))) ref.reload(['/r/reminders']);
        })]);
      });
}

// ---- Progress and weekly review (Part 20.8-20.9) -------------------------------------------------------------------

class ProgressScreen extends ConsumerWidget {
  const ProgressScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/progress', (p) {
        final all = p['days'] as List;
        final days = all.length > 14 ? all.sublist(all.length - 14) : all;
        final areas = p['byArea'] as List;
        final top = areas.fold<num>(1, (a, x) => num0(x['done']) > a ? num0(x['done']) : a);
        return Screen(back: true, title: t('Progress', 'অগ্রগতি'), sub: t('Last 30 days', 'গত ৩০ দিন'), actionIcon: LucideIcons.calendarRange, onAction: () => context.push('/review/week'), children: [
          Stats([(n(p['avgScore']), t('Avg score', 'গড় স্কোর')), ('${n(p['consistency'])}%', t('Consistency', 'ধারাবাহিকতা')), (n(p['streak']), t('Streak', 'টানা দিন'))], colored: true),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Daily score · last 2 weeks', 'দৈনিক স্কোর · গত ২ সপ্তাহ'), (ty) => ty.titleS), gap12,
            Bars([for (final d in days) num0(d['score']) / 100], [for (final d in days) n(parseDay(d['date'])!.day)], highlight: days.length - 1),
          ])),
          const RewardedRestCard(),
          Stats([(n(p['sessions']), t('Guided sessions', 'গাইডেড সেশন')), (p['steps'] == null ? '–' : n(p['steps']), t('Steps a day', 'দিনে স্টেপ')), (n(p['badges']), t('Badges', 'ব্যাজ'))]),
          Sec(t('Tasks done by area', 'দিক অনুযায়ী শেষ কাজ')),
          Box(child: Column(children: [
            for (final (i, a) in areas.indexed) Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(children: [
              Icon(ic(a['icon']), size: 18, color: tone(context, i).$2), gap8, SizedBox(width: 96, child: Tx(lx(a['name']), (ty) => ty.caption)),
              Expanded(child: Bar(num0(a['done']) / top, color: tone(context, i).$2)), gap8, Tx(n(a['done']), (ty) => ty.label),
            ])),
          ])),
          Btn(t('Share my progress', 'অগ্রগতি শেয়ার'), kind: BtnKind.soft, icon: LucideIcons.share2, onTap: () => shareCard(context, ref, 'STREAK', {'streak': p['streak'], 'days': p['streak'], 'score': p['avgScore']}, t('${p['streak']} days in a row on DayScore!', 'DayScore-এ টানা ${n(p['streak'])} দিন!'))),
          const AdBanner('PROGRESS_NATIVE'),
        ]);
      });
}

class WeekReviewScreen extends ConsumerWidget {
  const WeekReviewScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/review/week', (w) {
        final days = w['days'] as List;
        final up = num0(w['change']) >= 0;
        return Screen(back: true, title: t('Your week', 'আপনার সপ্তাহ'), sub: lx(w['intro']), children: [
          Box(color: context.ds.primary, child: Row(children: [
            ScoreRing(num0(w['now']).toInt(), size: 80), gap16,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(up ? t('Up ${w['change']} from last week', 'গত সপ্তাহের চেয়ে ${n(w['change'])} বেশি') : t('Down ${num0(w['change']).abs()} from last week', 'গত সপ্তাহের চেয়ে ${n(num0(w['change']).abs())} কম'), (ty) => ty.titleS, color: Colors.white), gap4,
              Tx(lx(w['message']), (ty) => ty.bodyM, color: Colors.white),
            ])),
          ])),
          Box(child: Bars([for (final d in days) num0(d['score']) / 100], [for (final d in days) dayShort(parseDay(d['date'])!)])),
          Stats([(n(w['sessions']), t('Sessions', 'সেশন')), (taka(w['spent']), t('Spent', 'খরচ')), (w['best'] == null ? '–' : dayShort(parseDay(w['best']['date'])!), t('Best day', 'সেরা দিন'))], colored: true),
        ]);
      });
}

// ---- Global search (Part 20.11) ------------------------------------------------------------------------------------

class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key});
  @override
  ConsumerState<SearchScreen> createState() => _SearchState();
}

class _SearchState extends ConsumerState<SearchScreen> {
  final q = TextEditingController();
  Map? res;
  int seq = 0;
  static String kindName(String k) => switch (k) {
        'TASK' => t('Tasks', 'কাজ'), 'NOTE' => t('Notes', 'নোট'), 'TODO' => t('To-dos', 'করণীয়'), 'PERSON' => t('People', 'মানুষ'), 'FOOD' => t('Foods', 'খাবার'),
        'ROUTINE' => t('Routines', 'রুটিন'), 'DUA' => t('Duas', 'দোয়া'), 'ARTICLE' => t('Articles', 'লেখা'), _ => k,
      };
  Future<void> run(String v) async {
    final my = ++seq;
    if (v.trim().length < 2) return setState(() => res = null);
    await Future<void>.delayed(const Duration(milliseconds: 250));
    if (my != seq) return;
    final r = await ref.api.get('/search?q=${Uri.encodeQueryComponent(v.trim())}');
    if (my == seq && mounted) setState(() => res = r as Map);
  }

  @override
  Widget build(BuildContext context) {
    final groups = (res?['groups'] as List?) ?? const [];
    return Screen(back: true, title: t('Search', 'খুঁজুন'), children: [
      Field(t('Search everything', 'সব জায়গায় খুঁজুন'), q, autofocus: true, hint: t('fajr, rice, Ma…', 'ফজর, ভাত, মা…'), onChanged: run),
      for (final g in groups) ...[
        Sec(kindName(g['kind'])),
        Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Column(children: [
          for (final x in g['items']) RowTile(x['title'] is String ? x['title'] : lx(x['title']), chev: true, onTap: () => context.push(x['link'])),
        ])),
      ],
      if (res != null && groups.isEmpty) Empty(t('Nothing found', 'কিছু পাওয়া যায়নি'), t('Try a shorter word.', 'ছোট শব্দে চেষ্টা করুন।'), icon: LucideIcons.searchX),
    ]);
  }
}
