import 'package:flutter/services.dart';

import '../ui/kit.dart';
import '../ui/more.dart';

// Quran reader and hifz moved to quran.dart (Phase 3 M29).

// ---- Reading plans (Part 14.3) -------------------------------------------------------------------------------------

class ReadingPlansScreen extends ConsumerWidget {
  const ReadingPlansScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/reading-plans', (rows) {
        final list = rows as List;
        final mine = list.where((x) => x['mine']?['active'] == true).toList(), rest = list.where((x) => x['mine']?['active'] != true).toList();
        return Screen(back: true, title: t('Reading plans', 'পড়ার পরিকল্পনা'), sub: t('A little every day adds up.', 'প্রতিদিন একটু করে অনেক হয়।'), children: [
          if (list.isEmpty) Empty(t('No reading plan yet', 'এখনো পড়ার পরিকল্পনা নেই'), t('There is no plan for your faith setting yet. More will be added.', 'আপনার ধর্মের সেটিংয়ের জন্য এখনো পরিকল্পনা নেই। সামনে যোগ হবে।'), icon: LucideIcons.bookOpen),
          for (final x in mine) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Expanded(child: Tx(lx(x['title']), (ty) => ty.titleS)), CircleBtn(LucideIcons.x, size: 32, onTap: () async {
              if (await confirm(context, t('Stop this plan?', 'প্ল্যান বন্ধ করবেন?'), t('Your place is not kept.', 'আপনার অবস্থান থাকবে না।'), t('Stop', 'বন্ধ'))) { await ref.api.delete('/reading-plans/${x['id']}'); ref.reload(['/reading-plans', '/home']); }
            })]),
            gap4, Tx(t('Day ${x['mine']['dayIndex'] + 1} of ${x['days']}', '${n(x['days'])} দিনের ${n(x['mine']['dayIndex'] + 1)}তম দিন'), (ty) => ty.caption, color: context.ds.text2), gap8,
            Bar((num0(x['mine']['dayIndex']) / num0(x['days'])).clamp(0, 1).toDouble()), gap12,
            if (x['portion'] != null) ...[
              Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: context.ds.primarySoft, borderRadius: BorderRadius.circular(14)), child: Row(children: [
                Icon(LucideIcons.bookOpen, size: 18, color: context.ds.brand), gap8,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(x['readToday'] == true ? t('Next reading', 'পরের পাঠ') : t('Today\'s reading', 'আজকের পাঠ'), (ty) => ty.caption, color: context.ds.text2),
                  Tx(lx(x['portion']), (ty) => ty.label, max: 2),
                ])),
              ])),
              gap4, Tx(t('Read it from your own book or a translation you trust.', 'নিজের বই বা আস্থার অনুবাদ থেকে পড়ুন।'), (ty) => ty.caption, color: context.ds.text2), gap12,
            ],
            Btn(parseDay(x['mine']['lastAt']) != null && ymd(parseDay(x['mine']['lastAt'])!) == ymd(DateTime.now()) ? t('Read today ✓', 'আজ পড়া হয়েছে ✓') : t('Mark today as read', 'আজ পড়া হয়েছে'), kind: BtnKind.secondary, onTap: () async {
              final r = await ref.api.post('/reading-plans/${x['id']}/read');
              ref.reload(['/reading-plans', '/home']);
              if (context.mounted) celebrate(context, r);
              if (context.mounted && r is Map && r['finished'] == true) toast(context, t('You finished this plan. Well done.', 'আপনি এই পরিকল্পনা শেষ করেছেন। অভিনন্দন।'));
            }),
          ])),
          if (rest.isNotEmpty) Sec(t('More plans', 'আরও পরিকল্পনা')),
          for (final x in rest) Box(child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Flexible(child: Tx(lx(x['title']), (ty) => ty.titleS)), if (x['forYou'] == true) ...[gap8, Tag(t('For you', 'আপনার জন্য'), i: 2)]]), gap4,
              Tx(lx(x['summary']), (ty) => ty.caption, color: context.ds.text2),
              if (x['finished'] == true) Tx(t('Finished. You can start again.', 'শেষ হয়েছে। আবার শুরু করতে পারেন।'), (ty) => ty.caption, color: Ds.success),
            ])),
            gap8, Btn(t('Start', 'শুরু'), wide: false, kind: BtnKind.soft, onTap: () async { if (await attempt(context, () => ref.api.post('/reading-plans/${x['id']}/start'))) ref.reload(['/reading-plans', '/home']); }),
          ])),
        ]);
      });
}

// ---- Dua book (Part 14.4) ------------------------------------------------------------------------------------------

class DuaBookScreen extends ConsumerStatefulWidget {
  const DuaBookScreen({super.key});
  @override
  ConsumerState<DuaBookScreen> createState() => _DuaBookState();
}

class _DuaBookState extends ConsumerState<DuaBookScreen> {
  String sit = 'ALL';
  @override
  Widget build(BuildContext context) => Load('/duas', (rows) {
        final ds = context.ds;
        final all = rows as List;
        final sits = ['ALL', ...{for (final x in all) x['situation'] as String}];
        final list = sit == 'ALL' ? all : all.where((x) => x['situation'] == sit).toList();
        return Screen(back: true, title: t('Dua book', 'দোয়ার বই'), sub: t('Short duas for daily moments, with references.', 'দৈনন্দিন মুহূর্তের ছোট দোয়া, সূত্রসহ।'), children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (final s in sits) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(s == 'ALL' ? t('All', 'সব') : s[0] + s.substring(1).toLowerCase().replaceAll('_', ' '), selected: sit == s, onTap: () => setState(() => sit = s))),
          ])),
          if (all.any((d) => d['reviewedById'] == null)) const ReviewNote(faith: true),
          for (final d in list) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [Expanded(child: Tx(lx(d['title']), (ty) => ty.titleS)), if (d['reviewedById'] == null) const ReviewNote(faith: true, compact: true)]), gap12,
            Text(d['original'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 22, height: 1.8, color: ds.text)), gap8,
            if (d['translit'] != null) Tx(d['translit'], (ty) => ty.bodyM.copyWith(fontStyle: FontStyle.italic), color: ds.text2),
            gap4, Tx(lx({'en': d['en'], 'bn': d['bn']}), (ty) => ty.bodyM), gap8,
            Row(children: [
              Expanded(child: Tx(d['reference'] ?? '', (ty) => ty.caption, color: ds.brand)),
              IconButton(icon: Icon(LucideIcons.share2, size: 18, color: ds.icon), onPressed: () => shareCard(context, ref, 'DUA', {'title': lx(d['title']), 'id': d['id']}, '${d['original']}\n${lx({'en': d['en'], 'bn': d['bn']})}\n— ${d['reference']}')),
            ]),
          ])),
        ]);
      });
}

// ---- Festivals and Ramadan (Part 14.6) -----------------------------------------------------------------------------

class FestivalsScreen extends ConsumerWidget {
  const FestivalsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/festivals', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Days ahead', 'সামনের দিনগুলো'), sub: t('Festivals and national days. Islamic dates depend on the moon.', 'উৎসব ও জাতীয় দিবস। ইসলামি তারিখ চাঁদ দেখার ওপর নির্ভর করে।'), children: [
          RamadanCard(),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, f) in list.indexed) RowTile(lx(f['title']), icon: f['kind'] == 'NATIONAL' ? LucideIcons.flag : f['mode'] == 'RAMADAN' ? LucideIcons.moon : LucideIcons.sparkles, toneIndex: i,
                sub: '${shortDate(parseDay(f['date'])!)}${f['endDate'] != null ? ' – ${shortDate(parseDay(f['endDate'])!)}' : ''}${f['note'] != null ? ' · ${lx(f['note'])}' : ''}',
                trailText: num0(f['inDays']) <= 0 ? t('Now', 'এখন') : t('in ${f['inDays']} d', '${n(f['inDays'])} দিন পর')),
          ])),
        ]);
      });
}

class RamadanCard extends ConsumerWidget {
  const RamadanCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/ramadan', (r) {
        final ds = context.ds;
        if (r['active'] != true && num0(r['startsIn']) > 45) return const SizedBox.shrink();
        return Box(color: ds.primary, child: Row(children: [
          const Icon(LucideIcons.moonStar, color: Colors.white, size: 28), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(r['active'] == true ? t('Ramadan · day ${r['day']} of ${r['of']}', 'রমজান · ${n(r['of'])}-এর ${n(r['day'])}তম দিন') : t('Ramadan in ${r['startsIn']} days', '${n(r['startsIn'])} দিন পর রমজান'), (ty) => ty.titleS, color: Colors.white),
            if (r['message'] != null) Tx(lx(r['message']), (ty) => ty.caption, color: Colors.white70)
            else Tx(t('Your routines switch to the Ramadan schedule automatically.', 'রমজানে আপনার রুটিন নিজে থেকেই বদলে যাবে।'), (ty) => ty.caption, color: Colors.white70),
          ])),
        ]));
      }, bare: true);
}

// ---- Dhikr counter (Part 14.5) -------------------------------------------------------------------------------------

class DhikrScreen extends ConsumerStatefulWidget {
  const DhikrScreen({super.key});
  @override
  ConsumerState<DhikrScreen> createState() => _DhikrState();
}

class _DhikrState extends ConsumerState<DhikrScreen> {
  static const islam = [('سُبْحَانَ ٱللَّٰهِ', 'SubhanAllah', 33), ('ٱلْحَمْدُ لِلَّٰهِ', 'Alhamdulillah', 33), ('ٱللَّٰهُ أَكْبَرُ', 'Allahu Akbar', 34), ('أَسْتَغْفِرُ ٱللَّٰهَ', 'Astaghfirullah', 100), ('لَا إِلَٰهَ إِلَّا ٱللَّٰهُ', 'La ilaha illallah', 100)];
  // Figma F2B-F4B: the same counter is the japa mala (108 beads) for Sanatan and Buddhist users and prayer beads for Christians.
  static const sanatan = [('হরে কৃষ্ণ হরে কৃষ্ণ কৃষ্ণ কৃষ্ণ হরে হরে', 'Hare Krishna', 108), ('ওঁ নমঃ শিবায়', 'Om Namah Shivaya', 108), ('ওঁ', 'Om', 108)];
  static const buddhist = [('বুদ্ধং শরণং গচ্ছামি', 'Buddham saranam', 108), ('ধম্মং শরণং গচ্ছামি', 'Dhammam saranam', 108), ('সংঘং শরণং গচ্ছামি', 'Sangham saranam', 108)];
  static const christian = [('প্রভু যীশু খ্রীষ্ট, আমার প্রতি দয়া করো', 'Jesus Prayer', 50), ('প্রণাম মারীয়া', 'Hail Mary', 50), ('পিতা, তোমাকে ধন্যবাদ', 'Thank you, Father', 33)];
  List<(String, String, int)> get sets => switch (ref.read(lookProvider).faith) { Faith.sanatan => sanatan, Faith.buddhist => buddhist, Faith.christian => christian, _ => islam };
  int k = 0, count = 0, total = 0;
  bool busy = false;

  void tap() {
    HapticFeedback.selectionClick();
    setState(() { count++; total++; });
    if (count >= sets[k].$3) {
      HapticFeedback.mediumImpact();
      if (k < sets.length - 1 && sets == islam && k < 2) setState(() { k++; count = 0; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final s = sets[k];
    final f = ref.watch(lookProvider).faith;
    final title = switch (f) { Faith.sanatan => t('Japa mala', 'জপমালা'), Faith.buddhist => t('Chanting', 'জপ'), Faith.christian => t('Prayer beads', 'প্রার্থনা জপ'), _ => t('Dhikr counter', 'জিকির কাউন্টার') };
    return Screen(back: true, title: title, children: [
      Wrap(spacing: 8, runSpacing: 8, children: [for (final (i, x) in sets.indexed) Pill(x.$2, selected: k == i, onTap: () => setState(() { k = i; count = 0; }))]),
      gap12,
      Center(child: Text(s.$1, textAlign: TextAlign.center, textDirection: sets == islam ? TextDirection.rtl : TextDirection.ltr, style: TextStyle(fontSize: sets == islam ? 32 : 24, color: ds.brand))),
      Center(child: GestureDetector(onTap: tap, child: Container(width: 240, height: 240, alignment: Alignment.center,
          decoration: BoxDecoration(shape: BoxShape.circle, color: ds.primarySoft, border: Border.all(color: count >= s.$3 ? Ds.success : ds.primary, width: 8)),
          child: Column(mainAxisSize: MainAxisSize.min, children: [Tx(n(count), (ty) => ty.display.copyWith(fontSize: 56)), Tx('/ ${n(s.$3)}', (ty) => ty.titleS, color: ds.text2), gap4, Tx(t('Tap anywhere in the circle', 'বৃত্তে চাপুন'), (ty) => ty.caption, color: ds.text2)])))),
      Tx(t('Total this time: ${n(total)}', 'এবার মোট: ${n(total)}'), (ty) => ty.label, align: TextAlign.center),
    ], bottom: [
      Row(children: [
        Expanded(child: Btn(t('Reset', 'রিসেট'), kind: BtnKind.soft, icon: LucideIcons.rotateCcw, onTap: () => setState(() { count = 0; total = 0; k = 0; }))), gap12,
        Expanded(child: Btn(t('Save', 'সেভ'), busy: busy, onTap: total == 0 ? null : () async {
          setState(() => busy = true);
          try {
            final r = await ref.api.post('/dhikr', {'count': total});
            if (!context.mounted) return;
            ref.reload(['/home']);
            celebrate(context, r);
            toast(context, t('Saved. May it be accepted.', 'সেভ হয়েছে। কবুল হোক।'));
            context.pop();
          } catch (e) { setState(() => busy = false); if (context.mounted) toast(context, e.toString()); }
        })),
      ]),
    ]);
  }
}
