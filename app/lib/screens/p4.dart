// Phase 4 screens: share studio (21.x), daily hadith (7.5), Islamic articles with a check question (7.18),
// my QR code (2.4), milestones path with "why" (5.5) and the skincare checklist (6.4).
import 'dart:typed_data';

import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import '../ui/more.dart' show ReviewNote, Tag, shareLink;

// ---- Share studio --------------------------------------------------------------------------------------------------

/// Card types the server renders. Other things (a session, a dua) map onto the closest card or share as text only.
const _cardTypes = {'INVITE', 'CIRCLE', 'SCORE', 'STREAK', 'WEEKLY', 'BOARD', 'BADGE', 'MILESTONE'};

/// Lets the person pick a theme and one of three headlines, edit the caption, choose whether faith items show,
/// then shares the picture with the link. Sharing never gives points (21.11) and private data never goes on a card (21.18).
Future<void> shareStudio(BuildContext context, WidgetRef ref, String type, Map<String, dynamic> payload, String fallback) async {
  if (type == 'SESSION') { type = 'MILESTONE'; payload = {'milestone': payload['title'], 'title': payload['title']}; }
  if (!_cardTypes.contains(type)) {
    await SharePlus.instance.share(ShareParams(text: fallback));
    return;
  }
  Map? opts;
  try {
    opts = await ref.api.get('/share/options?type=$type') as Map;
  } catch (_) {}
  if (!context.mounted) return;
  await showModalBottomSheet(context: context, isScrollControlled: true, backgroundColor: context.ds.surface, showDragHandle: true,
      builder: (c) => _Studio(type: type, payload: payload, fallback: fallback, opts: opts ?? const {}));
}

class _Studio extends ConsumerStatefulWidget {
  const _Studio({required this.type, required this.payload, required this.fallback, required this.opts});
  final String type, fallback;
  final Map<String, dynamic> payload;
  final Map opts;
  @override
  ConsumerState<_Studio> createState() => _StudioState();
}

class _StudioState extends ConsumerState<_Studio> {
  String theme = 'light';
  int variant = 0;
  late bool faith = widget.opts['shareFaith'] == true;
  Map? card;
  Uint8List? image;
  final caption = TextEditingController();
  bool busy = false;

  List get themes => (widget.opts['themes'] as List?) ?? const [];
  List get headlines => (widget.opts['headlines'] as List?) ?? const [];
  bool get hasFaith => widget.payload.containsKey('prayers');

  Color _hex(String h) => Color(int.parse('FF${h.substring(1)}', radix: 16));

  String _fill(String s) => s.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) {
        final v = widget.payload[m[1]];
        return v is Map ? lx(v) : '${v ?? ''}';
      });

  Future<void> _make() async {
    setState(() => busy = true);
    try {
      if (hasFaith && faith != (widget.opts['shareFaith'] == true)) await ref.api.put('/me/share-faith', {'on': faith});
      final r = await ref.api.post('/share/cards', {'type': widget.type, 'theme': theme, 'variant': variant, 'faith': faith, 'payload': widget.payload}) as Map;
      card = r;
      caption.text = lx(r['caption']);
      try {
        image = await ref.api.bytes('/c/${r['id']}/og.png');
      } catch (_) {}
    } catch (e) {
      if (mounted) toast(context, e.toString());
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> _share() async {
    final c = card!;
    ref.api.post('/share/events', {'cardId': c['id'], 'event': 'SHARE', 'channel': 'SHEET'}).ignore();
    if (image != null && image!.isNotEmpty) {
      await SharePlus.instance.share(ShareParams(text: caption.text, files: [XFile.fromData(image!, mimeType: 'image/png', name: 'dayscore.png')]));
    } else {
      await SharePlus.instance.share(ShareParams(text: caption.text));
    }
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final th = themes.where((x) => x['id'] == theme).firstOrNull as Map?;
    return Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.viewInsetsOf(context).bottom), child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(card == null ? t('Make a share card', 'শেয়ার কার্ড বানান') : t('Ready to share', 'শেয়ারের জন্য তৈরি'), (ty) => ty.titleM), gap12,
      if (card == null) ...[
        // A quick preview in the chosen colours; the real picture is drawn by the server.
        AspectRatio(aspectRatio: 1200 / 630, child: Container(
          decoration: BoxDecoration(color: th == null ? ds.primarySoft : _hex(th['bg']), borderRadius: BorderRadius.circular(16)),
          padding: const EdgeInsets.all(18),
          child: Container(alignment: Alignment.center, padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: th == null ? ds.surface : _hex(th['card']), borderRadius: BorderRadius.circular(12)),
              child: Tx(headlines.isEmpty ? widget.fallback : _fill(lx(headlines[variant.clamp(0, headlines.length - 1)])), (ty) => ty.titleM, align: TextAlign.center, max: 3, color: th == null ? null : _hex(th['accent']))),
        )),
        gap16, Tx(t('Theme', 'থিম'), (ty) => ty.titleS), gap8,
        Wrap(spacing: 10, runSpacing: 10, children: [
          for (final x in themes) InkWell(borderRadius: BorderRadius.circular(20), onTap: x['locked'] == true ? () => toast(context, t('This theme comes with Premium', 'এই থিম প্রিমিয়ামে পাওয়া যায়')) : () => setState(() => theme = x['id']),
              child: Container(width: 40, height: 40, decoration: BoxDecoration(color: _hex(x['bg']), shape: BoxShape.circle, border: Border.all(color: x['id'] == theme ? ds.accent : ds.border, width: x['id'] == theme ? 3 : 1)),
                  child: x['locked'] == true ? Icon(LucideIcons.lock, size: 16, color: _hex(x['accent'])) : Center(child: Container(width: 14, height: 14, decoration: BoxDecoration(color: _hex(x['accent']), shape: BoxShape.circle))))),
        ]),
        if (headlines.length > 1) ...[
          gap16, Tx(t('Headline', 'শিরোনাম'), (ty) => ty.titleS), gap8,
          for (final (i, h) in headlines.indexed) RowTile(_fill(lx(h)), trail: RadioDot(i == variant), onTap: () => setState(() => variant = i)),
        ],
        if (hasFaith) RowTile(t('Show my prayers on the card', 'কার্ডে আমার নামাজ দেখান'), icon: LucideIcons.moon, sub: t('Off by default. Your faith stays private unless you choose.', 'সাধারণত বন্ধ। আপনি না চাইলে ধর্মীয় তথ্য গোপন থাকে।'), trail: Sw(faith, onChanged: (v) => setState(() => faith = v))),
        gap8, Tx(t('Only your first name, score or streak go on the card. Never your health, money or family details.', 'কার্ডে শুধু আপনার প্রথম নাম, স্কোর বা ধারাবাহিকতা থাকে। স্বাস্থ্য, টাকা বা পরিবারের তথ্য কখনো নয়।'), (ty) => ty.caption, color: ds.text2),
        gap16, Btn(t('Make card', 'কার্ড বানান'), busy: busy, icon: LucideIcons.image, onTap: _make),
      ] else ...[
        ClipRRect(borderRadius: BorderRadius.circular(16), child: image != null && image!.isNotEmpty ? Image.memory(image!, fit: BoxFit.cover) : AspectRatio(aspectRatio: 1200 / 630, child: Container(color: ds.primarySoft, alignment: Alignment.center, child: const Icon(LucideIcons.image)))),
        gap12, Field(t('Caption (you can change it)', 'ক্যাপশন (বদলাতে পারেন)'), caption, lines: 3),
        gap8, Tx(t('Sharing gives no points or rewards. It is just for fun.', 'শেয়ার করলে কোনো পয়েন্ট বা পুরস্কার নেই। শুধুই আনন্দের জন্য।'), (ty) => ty.caption, color: ds.text2),
        gap16, Btn(t('Share', 'শেয়ার'), icon: LucideIcons.share2, onTap: _share),
        gap8, Btn(t('Delete this card', 'এই কার্ড মুছুন'), kind: BtnKind.soft, onTap: () async {
          await ref.api.delete('/share/cards/${card!['id']}');
          if (context.mounted) { toast(context, t('Deleted. The link now opens the app page.', 'মুছে ফেলা হয়েছে। লিংকটি এখন অ্যাপের পাতা খুলবে।')); Navigator.pop(context); }
        }),
      ],
    ])));
  }
}

/// My shared cards, with delete (21.21).
class MyCardsScreen extends ConsumerWidget {
  const MyCardsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/share/cards', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('My share cards', 'আমার শেয়ার কার্ড'), children: [
          if (list.isEmpty) Empty(t('No cards yet', 'এখনো কোনো কার্ড নেই'), t('Share your streak or a badge to make one.', 'ধারাবাহিকতা বা ব্যাজ শেয়ার করলে কার্ড তৈরি হবে।'), icon: LucideIcons.image),
          for (final c in list) RowTile('${c['type']}', icon: LucideIcons.image, sub: shortDate(DateTime.parse(c['createdAt']).toLocal()), trail: CircleBtn(LucideIcons.trash2, size: 32, onTap: () async {
            if (!await confirm(context, t('Delete this card?', 'কার্ডটি মুছবেন?'), t('People who open the link will see the app page instead.', 'লিংক খুললে মানুষ অ্যাপের পাতা দেখবে।'), t('Delete', 'মুছুন'), danger: true)) return;
            await ref.api.delete('/share/cards/${c['id']}');
            ref.reload(['/share/cards']);
          })),
        ]);
      });
}

// ---- QR on /me (2.4) -----------------------------------------------------------------------------------------------

Future<void> showMyQr(BuildContext context, WidgetRef ref) => sheet(context, (c) => Load('/invite', (inv) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(t('My DayScore code', 'আমার DayScore কোড'), (ty) => ty.titleL, align: TextAlign.center), gap4,
      Tx(t('A friend scans this with the phone camera to add you.', 'বন্ধু ফোনের ক্যামেরায় স্ক্যান করলে আপনাকে যোগ করতে পারবে।'), (ty) => ty.bodyM, color: c.ds.text2, align: TextAlign.center), gap16,
      Center(child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
          child: QrImageView(data: inv['url'] ?? 'https://dayscore-api.gamesyap.com/v1/i/${inv['code']}', size: 220, eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.circle, color: Color(0xFF5A3FA8)), dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.circle, color: Color(0xFF2B2340))))),
      gap12, Tx(inv['code'] ?? '', (ty) => ty.display.copyWith(letterSpacing: 4), align: TextAlign.center),
      gap16, Btn(t('Share my link', 'আমার লিংক শেয়ার'), icon: LucideIcons.share2, onTap: () => shareLink(ref, t('Join me on DayScore', 'DayScore-এ আমার সাথে যোগ দাও'), inv['url'], code: inv['code'])),
    ]), bare: true));

// ---- Daily hadith (7.5) ----------------------------------------------------------------------------------------------

class HadithScreen extends ConsumerStatefulWidget {
  const HadithScreen({super.key});
  @override
  ConsumerState<HadithScreen> createState() => _HadithState();
}

class _HadithState extends ConsumerState<HadithScreen> {
  final q = TextEditingController();
  String? topic;
  String query = '';

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final path = '/hadith?q=${Uri.encodeQueryComponent(query)}${topic == null ? '' : '&topic=$topic'}';
    return Screen(back: true, title: t('Hadith', 'হাদিস'), children: [
      Load('/hadith/today', (h) => h == null ? const SizedBox.shrink() : Box(color: ds.primary, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('TODAY’S HADITH', 'আজকের হাদিস'), (ty) => ty.caption, color: Colors.white70), gap8,
            Tx(lx(h['text']), (ty) => ty.bodyL, color: Colors.white), gap8,
            Tx('${lx(h['narrator'])} · ${h['collection']} ${h['number']} · ${h['grade']}', (ty) => ty.caption, color: Colors.white70),
            if (h['pendingReview'] == true) ...[gap8, const ReviewNote(faith: true, compact: true)],
          ])), bare: true),
      Field(t('Search', 'খুঁজুন'), q, hint: t('patience, prayer, Bukhari…', 'ধৈর্য, নামাজ, বুখারি…'), onSubmit: (v) => setState(() => query = v.trim())),
      Load(path, (r) {
        final topics = (r['topics'] as List).cast<String>();
        final rows = r['rows'] as List;
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            Padding(padding: const EdgeInsets.only(right: 8), child: Pill(t('All', 'সব'), selected: topic == null, onTap: () => setState(() => topic = null))),
            for (final x in topics) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(_topic(x), selected: topic == x, onTap: () => setState(() => topic = x))),
          ])), gap12,
          if (rows.isEmpty) Empty(t('Nothing found', 'কিছু পাওয়া যায়নি'), t('Try another word.', 'অন্য শব্দ দিয়ে খুঁজুন।'), icon: LucideIcons.search),
          for (final h in rows) Padding(padding: const EdgeInsets.only(bottom: 8), child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(lx(h['text']), (ty) => ty.bodyM), gap8,
            Row(children: [Expanded(child: Tx('${lx(h['narrator'])} · ${h['collection']} ${h['number']}', (ty) => ty.caption, color: ds.text2)), Tag(h['grade'] ?? '', i: 2)]),
          ]))),
          if (rows.any((h) => h['pendingReview'] == true)) const ReviewNote(faith: true),
        ]);
      }, bare: true),
    ]);
  }

  String _topic(String x) => switch (x) {
        'PRAYER' => t('Prayer', 'নামাজ'), 'CHARACTER' => t('Character', 'চরিত্র'), 'HEALTH' => t('Health', 'স্বাস্থ্য'), 'FAMILY' => t('Family', 'পরিবার'),
        'KNOWLEDGE' => t('Knowledge', 'জ্ঞান'), 'CHARITY' => t('Charity', 'দান'), 'PATIENCE' => t('Patience', 'ধৈর্য'), 'INTENTION' => t('Intention', 'নিয়ত'),
        'DHIKR' => t('Dhikr', 'যিকির'), 'FASTING' => t('Fasting', 'রোজা'), 'QURAN' => t('Qur’an', 'কুরআন'), 'WORK' => t('Work', 'কাজ'),
        _ => x[0] + x.substring(1).toLowerCase(),
      };
}

// ---- Islamic articles with a check question (7.18) --------------------------------------------------------------------

class FaithArticlesScreen extends ConsumerWidget {
  const FaithArticlesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/articles', (rows) {
        final list = rows as List;
        return Screen(back: true, title: t('Learn', 'শিখুন'), sub: t('Short reads, each with one question at the end.', 'ছোট লেখা, শেষে একটি প্রশ্ন।'), children: [
          for (final (i, a) in list.indexed) RowTile(lx(a['title']), icon: LucideIcons.bookOpen, toneIndex: i, sub: '${t('${a['minutes']} min read', '${n(a['minutes'])} মিনিটের পড়া')}${a['pendingReview'] == true ? ' · ${t('pending review', 'যাচাই বাকি')}' : ''}', chev: true, onTap: () => context.push('/faith/learn/${a['id']}')),
          if (list.isEmpty) Empty(t('Coming soon', 'শিগগির আসছে'), t('Articles appear here after review.', 'যাচাইয়ের পর লেখা এখানে আসবে।'), icon: LucideIcons.bookOpen),
        ]);
      });
}

class FaithArticleScreen extends ConsumerWidget {
  const FaithArticleScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/faith/articles', (rows) {
        final a = (rows as List).firstWhere((x) => x['id'] == id, orElse: () => null);
        if (a == null) return Screen(back: true, title: '', children: [Empty(t('Not found', 'পাওয়া যায়নি'), '', icon: LucideIcons.bookOpen)]);
        return Screen(back: true, title: lx(a['title']), children: [
          if (a['pendingReview'] == true) const ReviewNote(faith: true),
          Tx(lx(a['body']), (ty) => ty.bodyL),
        ], bottom: [Btn(t('Check what I learned', 'যা শিখলাম যাচাই করি'), icon: LucideIcons.circleHelp, onTap: () => learnCheck(context, ref, id))]);
      });
}

/// One-question check after a lesson or article (7.18). Returns silently when there is no question.
Future<void> learnCheck(BuildContext context, WidgetRef ref, String key) async {
  final qs = await ref.api.get('/routines/$key/check') as List;
  if (qs.isEmpty || !context.mounted) return;
  final answers = <int>[];
  for (final q in qs) {
    if (!context.mounted) return;
    final a = await sheet<int>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(lx(q['q']), (ty) => ty.titleM), gap12,
          for (final (i, o) in (q['options'] as List).indexed) Padding(padding: const EdgeInsets.only(bottom: 8), child: Btn(lx(o), kind: BtnKind.soft, onTap: () => Navigator.pop(c, i))),
        ]));
    if (a == null) return;
    answers.add(a);
  }
  final r = await ref.api.post('/routines/$key/check', {'answers': answers}) as Map;
  if (!context.mounted) return;
  final ok = r['correct'] == r['of'];
  sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Icon(ok ? LucideIcons.partyPopper : LucideIcons.lightbulb, size: 44, color: ok ? Ds.success : Ds.warning), gap12,
        Tx(ok ? t('Correct, well done!', 'সঠিক, চমৎকার!') : t('Not quite', 'পুরোপুরি ঠিক নয়'), (ty) => ty.titleL, align: TextAlign.center), gap8,
        if (!ok) for (final (i, res) in (r['results'] as List).indexed) if (res['ok'] != true)
          Tx(t('The answer is: ', 'সঠিক উত্তর: ') + lx((qs[i]['options'] as List)[res['answer']]), (ty) => ty.bodyM, align: TextAlign.center, color: c.ds.text2),
        gap16, Btn(t('Close', 'বন্ধ'), onTap: () => Navigator.pop(c)),
      ]));
}

// ---- Milestones path (5.5) -----------------------------------------------------------------------------------------

class MilestonePathScreen extends ConsumerWidget {
  const MilestonePathScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/milestones', (m) {
        final ds = context.ds;
        final b = m['baseline'] as Map;
        final next = m['milestones'] as List;
        final reached = (m['reached'] as List?) ?? const [];
        String why(Map x) {
          final base = (x['reason'] as Map?)?['base'] as Map? ?? b;
          return switch (x['type']) {
            'VOLUME' when '${x['ruleCode']}'.contains('STEP') => t('Your last 4 weeks averaged ${base['stepsPerDay'] ?? '–'} steps a day, so this is the next small step up.', 'গত ৪ সপ্তাহে দিনে গড়ে ${n(base['stepsPerDay'] ?? '–')} স্টেপ, তাই এটাই পরের ছোট ধাপ।'),
            'CONSISTENCY' => t('Your average score is ${base['avgScore']}. Keeping good days in a row builds the habit.', 'আপনার গড় স্কোর ${n(base['avgScore'])}। পরপর ভালো দিন অভ্যাস গড়ে তোলে।'),
            'BODY' => t('Safe pace: never more than 0.5 kg a week. Talk to your doctor before big changes.', 'নিরাপদ গতি: সপ্তাহে ০.৫ কেজির বেশি নয়। বড় পরিবর্তনের আগে ডাক্তারের সাথে কথা বলুন।'),
            _ => t('Made from your own last 4 weeks (${base['sessionsPerWeek']} sessions a week), not from anyone else’s.', 'আপনার নিজের গত ৪ সপ্তাহ থেকে তৈরি (সপ্তাহে ${n(base['sessionsPerWeek'])} সেশন), অন্য কারো থেকে নয়।'),
          };
        }
        Widget node(Map x, int k, {required bool done, required bool last}) => IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(width: 44, child: Column(children: [
                Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: done ? Ds.success : tone(context, k).$1, shape: BoxShape.circle),
                    child: Icon(done ? LucideIcons.check : ic(x['icon']), size: 18, color: done ? Colors.white : tone(context, k).$2)),
                if (!last) Expanded(child: Container(width: 3, margin: const EdgeInsets.symmetric(vertical: 4), decoration: BoxDecoration(color: done ? Ds.success : ds.border, borderRadius: BorderRadius.circular(2)))),
              ])),
              gap8,
              Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 16), child: Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(x['title']), (ty) => ty.titleS),
                if (x['copy'] != null) ...[gap4, Tx(lx(x['copy']), (ty) => ty.bodyM, color: ds.text2)],
                if (!done) ...[gap8, Bar(num0(x['progress']).toDouble().clamp(0, 1)), gap4, Tx('${n((num0(x['progress']) * 100).round())}%', (ty) => ty.caption, color: ds.text2)],
                if (done && x['reachedAt'] != null) ...[gap4, Row(children: [
                  Expanded(child: Tx(t('Reached ${shortDate(DateTime.parse(x['reachedAt']).toLocal())}', '${shortDate(DateTime.parse(x['reachedAt']).toLocal())} তারিখে পৌঁছেছেন'), (ty) => ty.caption, color: Ds.success)),
                  CircleBtn(LucideIcons.share2, size: 30, onTap: () => shareStudio(context, ref, 'MILESTONE', {'milestone': x['title']}, t('Milestone reached on DayScore: ${lx(x['title'])}', 'DayScore-এ মাইলস্টোন: ${lx(x['title'])}'))),
                ])],
                if (!done) ...[gap8, Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(LucideIcons.info, size: 14, color: ds.brand), gap4, Expanded(child: Tx(why(x), (ty) => ty.caption, color: ds.text2))])],
              ])))),
            ]));
        final all = [for (final x in reached) (x as Map, true), for (final x in next) (x as Map, x['status'] == 'REACHED')];
        return Screen(back: true, title: t('Your path', 'আপনার পথ'), sub: t('Next steps made from your own last 4 weeks.', 'আপনার গত ৪ সপ্তাহ থেকে তৈরি পরের ধাপ।'), children: [
          Stats([(n(b['avgScore']), t('Avg score', 'গড় স্কোর')), (b['stepsPerDay'] == null ? '–' : n(b['stepsPerDay']), t('Steps a day', 'দিনে স্টেপ')), (n(b['sessionsPerWeek']), t('Sessions a week', 'সপ্তাহে সেশন'))], colored: true),
          for (final (k, (x, done)) in all.indexed) node(x, k, done: done, last: k == all.length - 1),
          if (all.isEmpty) Empty(t('Keep going', 'চালিয়ে যান'), t('A few more days of use and we will suggest your next step.', 'আরও কয়েক দিন ব্যবহার করলে পরের ধাপ দেখাব।'), icon: LucideIcons.flag),
        ]);
      });
}

// ---- Face yoga and skincare checklist (6.4) ------------------------------------------------------------------------

class SkincareScreen extends ConsumerStatefulWidget {
  const SkincareScreen({super.key});
  @override
  ConsumerState<SkincareScreen> createState() => _SkincareState();
}

class _SkincareState extends ConsumerState<SkincareScreen> {
  static final _am = [('cleanse', 'Gentle face wash', 'হালকা ফেসওয়াশ'), ('moist', 'Moisturiser', 'ময়েশ্চারাইজার'), ('spf', 'Sunscreen SPF 30+', 'সানস্ক্রিন SPF ৩০+'), ('water', 'A glass of water', 'এক গ্লাস পানি')];
  static final _pm = [('remove', 'Remove dust and sunscreen', 'ধুলো ও সানস্ক্রিন তুলুন'), ('cleanse_pm', 'Gentle face wash', 'হালকা ফেসওয়াশ'), ('moist_pm', 'Moisturiser', 'ময়েশ্চারাইজার'), ('yoga', 'Face yoga (5 minutes)', 'ফেস ইয়োগা (৫ মিনিট)'), ('pillow', 'Clean pillow cover (weekly)', 'বালিশের কভার পরিষ্কার (সাপ্তাহিক)')];
  String get _day { final d = DateTime.now(); return '${d.year}-${d.month}-${d.day}'; }
  Set<String> get _done => (ref.read(prefsProvider).getStringList('skin_$_day') ?? const []).toSet();
  void _toggle(String k) {
    final s = _done;
    s.contains(k) ? s.remove(k) : s.add(k);
    ref.read(prefsProvider).setStringList('skin_$_day', s.toList());
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final done = _done;
    final total = _am.length + _pm.length;
    Widget list(List<(String, String, String)> xs) => Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
          for (final (k, en, bn) in xs) RowTile(t(en, bn), lead: InkWell(customBorder: const CircleBorder(), onTap: () => _toggle(k), child: CheckDot(done.contains(k))), onTap: () => _toggle(k)),
        ]));
    return Screen(back: true, title: t('Skincare', 'ত্বকের যত্ন'), sub: t('Simple steps, morning and night.', 'সকাল ও রাতের সহজ ধাপ।'), children: [
      Box(child: Column(children: [Tx('${n(done.length)} / ${n(total)}', (ty) => ty.display), gap8, Bar(done.length / total, h: 10)])),
      Sec(t('Morning', 'সকাল')), list(_am),
      Sec(t('Night', 'রাত')), list(_pm),
      RowTile(t('Face yoga with a guide', 'গাইডসহ ফেস ইয়োগা'), icon: LucideIcons.smile, sub: t('Follow along, step by step', 'ধাপে ধাপে অনুসরণ করুন'), chev: true, onTap: () => context.push('/play/face-yoga')),
      RowTile(t('Daily skincare routine', 'প্রতিদিনের ত্বকের যত্ন'), icon: LucideIcons.sparkles, toneIndex: 1, chev: true, onTap: () => context.push('/play/skincare-day')),
      Tx(t('Patch-test new products. See a doctor for rashes, acne that hurts, or a mole that changes.', 'নতুন পণ্য আগে অল্প জায়গায় পরীক্ষা করুন। র‍্যাশ, ব্যথাযুক্ত ব্রণ বা তিল বদলালে ডাক্তার দেখান।'), (ty) => ty.caption, color: context.ds.text2),
    ]);
  }
}
