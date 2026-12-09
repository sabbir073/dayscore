import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ui/kit.dart';
import '../ui/more.dart';

// ---- Quran reader (Phase 2 Part 14) --------------------------------------------------------------------------------

class QuranScreen extends ConsumerStatefulWidget {
  const QuranScreen({super.key});
  @override
  ConsumerState<QuranScreen> createState() => _QuranState();
}

class _QuranState extends ConsumerState<QuranScreen> {
  final q = TextEditingController();
  @override
  Widget build(BuildContext context) => Load('/quran/surahs', (rows) {
        final all = rows as List;
        final s = q.text.trim().toLowerCase();
        final list = s.isEmpty ? all : all.where((x) => '${x['number']} ${(x['name'] as Map).values.join(' ')} ${(x['meaning'] as Map).values.join(' ')}'.toLowerCase().contains(s)).toList();
        return Screen(back: true, title: t('Quran', 'কুরআন'), children: [
          Load('/quran/bookmarks', (b) {
            final bs = b as List;
            if (bs.isEmpty) return const SizedBox.shrink();
            final last = bs.first;
            return Box(color: context.ds.primary, onTap: () => context.push('/quran/${last['surah']}'), child: Row(children: [
              const Icon(LucideIcons.bookmark, color: Colors.white), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('Continue reading', 'পড়া চালিয়ে যান'), (ty) => ty.caption, color: Colors.white70),
                Tx('${lx(last['name'])} · ${t('ayah ${last['ayah']}', 'আয়াত ${n(last['ayah'])}')}', (ty) => ty.titleS, color: Colors.white),
              ])),
              const Icon(LucideIcons.chevronRight, color: Colors.white),
            ]));
          }, bare: true),
          LinkGrid([(LucideIcons.calendarCheck, t('Reading plans', 'পড়ার পরিকল্পনা'), '/reading-plans'), (LucideIcons.bookHeart, t('Dua book', 'দোয়ার বই'), '/dua-book')]),
          Field(t('Find a surah', 'সূরা খুঁজুন'), q, hint: t('Name or number', 'নাম বা নম্বর'), onChanged: (_) => setState(() {})),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Column(children: [
            for (final x in list) RowTile(lx(x['name']), onTap: () => context.push('/quran/${x['number']}'),
                lead: Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: context.ds.primarySoft, borderRadius: BorderRadius.circular(10)), child: Tx(n(x['number']), (ty) => ty.label)),
                sub: '${lx(x['meaning'])} · ${t('${x['ayahs']} ayahs', '${n(x['ayahs'])} আয়াত')} · ${x['revelation'] == 'MECCAN' ? t('Makki', 'মাক্কী') : t('Madani', 'মাদানী')}',
                trail: Text(x['nameAr'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 18, color: context.ds.brand))),
          ])),
        ]);
      });
}

class SurahScreen extends ConsumerWidget {
  const SurahScreen({super.key, required this.n_});
  final int n_;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/quran/surahs/$n_', (s) {
        final ds = context.ds;
        final ayahs = (s['ayahs'] is List) ? s['ayahs'] as List : const [];
        final marks = Set<int>.from((s['bookmarks'] as List?) ?? const []);
        return Screen(back: true, title: lx(s['name']), sub: lx(s['meaning']), children: [
          Center(child: Text(s['nameAr'] ?? '', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 30, color: ds.brand))),
          if (n_ != 1 && n_ != 9) Center(child: Text('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', textDirection: TextDirection.rtl, style: TextStyle(fontSize: 22, color: ds.text))),
          if (ayahs.isNotEmpty && ref.watch(configProvider).value?['review']?['quranTranslation'] != true) const ReviewNote(faith: true),
          if (ayahs.isEmpty) NoteCard(t('Read the full surah', 'পুরো সূরা পড়ুন'), t('The full text of this surah opens on Quran.com with Bangla and English translation.', 'এই সূরার পুরো লেখা Quran.com-এ বাংলা ও ইংরেজি অনুবাদসহ খুলবে।'), icon: LucideIcons.externalLink,
              onTap: () => launchUrl(Uri.parse(s['external'] ?? 'https://quran.com/$n_'), mode: LaunchMode.externalApplication)),
          for (final a in ayahs) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Container(width: 30, height: 30, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(n(a['ayah']), (ty) => ty.caption)),
              const Spacer(),
              IconButton(icon: Icon(LucideIcons.copy, size: 18, color: ds.icon), onPressed: () { Clipboard.setData(ClipboardData(text: '${a['arabic']}\n${lx({'en': a['en'], 'bn': a['bn']})}\n(${lx(s['name'])} ${a['ayah']})')); toast(context, t('Copied', 'কপি হয়েছে')); }),
              IconButton(icon: Icon(marks.contains(a['ayah']) ? LucideIcons.bookmarkCheck : LucideIcons.bookmark, size: 18, color: marks.contains(a['ayah']) ? ds.brand : ds.icon), onPressed: () async {
                marks.contains(a['ayah']) ? await ref.api.delete('/quran/bookmarks/$n_/${a['ayah']}') : await ref.api.post('/quran/bookmarks', {'surah': n_, 'ayah': a['ayah']});
                ref.reload(['/quran/surahs/$n_', '/quran/bookmarks']);
              }),
            ]),
            gap8, Text(a['arabic'] ?? '', textAlign: TextAlign.right, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 24, height: 1.9, color: ds.text)),
            gap8, Tx(lx({'en': a['en'], 'bn': a['bn']}), (ty) => ty.bodyM, color: ds.text2),
          ])),
          if (ayahs.isNotEmpty) Tx(t('Translation is for understanding; recite from the Arabic.', 'অনুবাদ বোঝার জন্য; তিলাওয়াত আরবিতে করুন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}

// ---- Reading plans (Part 14.3) -------------------------------------------------------------------------------------

class ReadingPlansScreen extends ConsumerWidget {
  const ReadingPlansScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/reading-plans', (rows) {
        final list = rows as List;
        final mine = list.where((x) => x['mine']?['active'] == true).toList(), rest = list.where((x) => x['mine']?['active'] != true).toList();
        return Screen(back: true, title: t('Reading plans', 'পড়ার পরিকল্পনা'), sub: t('A little every day adds up.', 'প্রতিদিন একটু করে অনেক হয়।'), children: [
          for (final x in mine) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Expanded(child: Tx(lx(x['title']), (ty) => ty.titleS)), CircleBtn(LucideIcons.x, size: 32, onTap: () async {
              if (await confirm(context, t('Stop this plan?', 'প্ল্যান বন্ধ করবেন?'), t('Your place is not kept.', 'আপনার অবস্থান থাকবে না।'), t('Stop', 'বন্ধ'))) { await ref.api.delete('/reading-plans/${x['id']}'); ref.reload(['/reading-plans', '/home']); }
            })]),
            gap4, Tx(t('Day ${x['mine']['dayIndex'] + 1} of ${x['days']}', '${n(x['days'])} দিনের ${n(x['mine']['dayIndex'] + 1)}তম দিন'), (ty) => ty.caption, color: context.ds.text2), gap8,
            Bar((num0(x['mine']['dayIndex']) / num0(x['days'])).clamp(0, 1).toDouble()), gap12,
            Btn(parseDay(x['mine']['lastAt']) != null && ymd(parseDay(x['mine']['lastAt'])!) == ymd(DateTime.now()) ? t('Read today ✓', 'আজ পড়া হয়েছে ✓') : t('Mark today as read', 'আজ পড়া হয়েছে'), kind: BtnKind.secondary, onTap: () async {
              final r = await ref.api.post('/reading-plans/${x['id']}/read');
              ref.reload(['/reading-plans', '/home']);
              if (context.mounted) celebrate(context, r);
            }),
          ])),
          if (rest.isNotEmpty) Sec(t('More plans', 'আরও পরিকল্পনা')),
          for (final x in rest) Box(child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Flexible(child: Tx(lx(x['title']), (ty) => ty.titleS)), if (x['forYou'] == true) ...[gap8, Tag(t('For you', 'আপনার জন্য'), i: 2)]]), gap4,
              Tx(lx(x['summary']), (ty) => ty.caption, color: context.ds.text2),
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
  static const sets = [('سُبْحَانَ ٱللَّٰهِ', 'SubhanAllah', 33), ('ٱلْحَمْدُ لِلَّٰهِ', 'Alhamdulillah', 33), ('ٱللَّٰهُ أَكْبَرُ', 'Allahu Akbar', 34), ('أَسْتَغْفِرُ ٱللَّٰهَ', 'Astaghfirullah', 100), ('لَا إِلَٰهَ إِلَّا ٱللَّٰهُ', 'La ilaha illallah', 100)];
  int k = 0, count = 0, total = 0;
  bool busy = false;

  void tap() {
    HapticFeedback.selectionClick();
    setState(() { count++; total++; });
    if (count >= sets[k].$3) {
      HapticFeedback.mediumImpact();
      if (k < 2) setState(() { k++; count = 0; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final s = sets[k];
    return Screen(back: true, title: t('Dhikr counter', 'জিকির কাউন্টার'), children: [
      Wrap(spacing: 8, runSpacing: 8, children: [for (final (i, x) in sets.indexed) Pill(x.$2, selected: k == i, onTap: () => setState(() { k = i; count = 0; }))]),
      gap12,
      Center(child: Text(s.$1, textDirection: TextDirection.rtl, style: TextStyle(fontSize: 32, color: ds.brand))),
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
            celebrate(context, r);
            toast(context, t('Saved. May it be accepted.', 'সেভ হয়েছে। কবুল হোক।'));
            context.pop();
          } catch (e) { setState(() => busy = false); if (context.mounted) toast(context, e.toString()); }
        })),
      ]),
    ]);
  }
}
