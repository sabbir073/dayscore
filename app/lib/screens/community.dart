// Figma 49–55: community feed, new post, friends, groups, chat list and 1:1 conversation.
// Posts are seen only by friends or one circle (Master Prompt D.9); never public.
import 'dart:convert';

import 'package:flutter/foundation.dart' show Uint8List;
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import '../ui/more.dart';
import 'companion.dart' show companionName;
import '../ui/popups.dart';

const _teal = Color(0xFF2DB59D);
const _orange = Color(0xFFFF8A3D);

String ago(dynamic iso) {
  final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
  if (d == null) return '';
  final m = DateTime.now().difference(d).inMinutes;
  if (m < 1) return t('just now', 'এইমাত্র');
  if (m < 60) return t('$m min ago', '${n(m)} মিনিট আগে');
  if (m < 24 * 60) return t('${m ~/ 60} h ago', '${n(m ~/ 60)} ঘণ্টা আগে');
  if (m < 48 * 60) return t('yesterday', 'গতকাল');
  return t('${m ~/ 1440} days ago', '${n(m ~/ 1440)} দিন আগে');
}

/// Chat-list time: clock for today, "yesterday", else the weekday.
String chatTime(dynamic iso) {
  final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
  if (d == null) return '';
  final now = DateTime.now();
  final days = DateTime(now.year, now.month, now.day).difference(DateTime(d.year, d.month, d.day)).inDays;
  if (days == 0) return clockOf(d);
  if (days == 1) return t('yesterday', 'গতকাল');
  return dayName(d);
}

final _postPhoto = FutureProvider.autoDispose.family<Uint8List, String>((ref, id) => ref.read(apiProvider).bytes('/feed/$id/photo'));

/// Small ring with a number, used on score cards inside posts and chat.
class MiniRing extends StatelessWidget {
  const MiniRing(this.score, {super.key, this.size = 44, this.onBrand = false});
  final num score;
  final double size;
  final bool onBrand;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
      Container(decoration: BoxDecoration(color: onBrand ? Colors.white : ds.surface, shape: BoxShape.circle)),
      Padding(padding: const EdgeInsets.all(3), child: SizedBox.expand(child: CircularProgressIndicator(value: (score / 100).clamp(0, 1).toDouble(), strokeWidth: size * .1, color: ds.primary, backgroundColor: ds.primarySoft, strokeCap: StrokeCap.round))),
      Tx(n(score.round()), (ty) => ty.label.copyWith(fontSize: size * .3), color: ds.text),
    ]));
  }
}

// ---- Figma 49: community feed --------------------------------------------------------------------------------------

class CommunityScreen extends ConsumerStatefulWidget {
  const CommunityScreen({super.key});
  @override
  ConsumerState<CommunityScreen> createState() => _CommunityState();
}

class _CommunityState extends ConsumerState<CommunityScreen> {
  static const tabs = ['FRIENDS', 'GROUPS', 'POPULAR'];
  int tab = 0, pages = 1;

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final popular = ref.on('community.popular');
    final me = ref.watch(authProvider).firstName;
    final labels = [t('Friends', 'বন্ধুরা'), t('Groups', 'গ্রুপ'), if (popular) t('Popular', 'জনপ্রিয়')];
    return Screen(onRefresh: () async { for (var p = 0; p < pages; p++) { ref.invalidate(getProvider('/feed?tab=${tabs[tab]}&page=$p')); } },
      children: [
        Row(children: [
          Expanded(child: Tx(t('Community', 'কমিউনিটি'), (ty) => ty.display)),
          CircleBtn(LucideIcons.search, onTap: () => context.push('/friends')), gap8,
          CircleBtn(LucideIcons.bell, onTap: () => context.push('/notifications')),
        ]),
        Material(color: ds.surface, borderRadius: BorderRadius.circular(24), child: InkWell(borderRadius: BorderRadius.circular(24), onTap: () => context.push('/community/new').then((_) => ref.invalidate(getProvider('/feed?tab=${tabs[tab]}&page=0'))),
            child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
              Avatar(me, size: 40, url: ref.watch(authProvider).user?['avatarUrl']), gap12,
              Expanded(child: Tx(t('What did you get done today?', 'আজ কী অর্জন করলেন?'), (ty) => ty.bodyM, color: ds.text2)),
              Icon(LucideIcons.image, color: ds.brand),
            ])))),
        Wrap(spacing: 8, children: [for (var i = 0; i < labels.length; i++) Pill(labels[i], selected: i == tab, onTap: () => setState(() { tab = i; pages = 1; }))]),
        for (var p = 0; p < pages; p++) Load('/feed?tab=${tabs[tab]}&page=$p', bare: true, (r) {
          final items = (r['items'] as List).cast<Map>();
          if (p == 0 && items.isEmpty) {
            return Empty(t('The feed is still empty', 'ফিড এখনো ফাঁকা'), tab == 1 ? t('Posts in your circles show up here.', 'আপনার গ্রুপের পোস্ট এখানে দেখা যাবে।') : t('Add friends or a group and their posts come here.', 'বন্ধু বা গ্রুপ যোগ করলে তাদের পোস্ট এখানে আসবে।'), icon: LucideIcons.users);
          }
          return Column(children: [
            for (final x in items) Padding(padding: const EdgeInsets.only(bottom: 16), child: PostCard(x, onChanged: () => ref.invalidate(getProvider('/feed?tab=${tabs[tab]}&page=$p')))),
            if (r['more'] == true && p == pages - 1) Btn(t('Show more', 'আরও দেখুন'), kind: BtnKind.soft, onTap: () => setState(() => pages++)),
          ]);
        }),
      ]);
  }
}

class PostCard extends ConsumerWidget {
  const PostCard(this.p, {super.key, required this.onChanged});
  final Map p;
  final VoidCallback onChanged;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final a = p['author'] as Map;
    final card = p['card'] as Map?;
    final circle = p['circle'] as Map?;
    final photo = p['photo'] == true ? ref.watch(_postPhoto(p['id'])).value : null;
    return Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Avatar(a['name'] ?? '', size: 40, url: a['avatarUrl']), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(a['name'] ?? '', (ty) => ty.titleS),
          Tx([ago(p['createdAt']), if (circle != null) circle['name'], if (p['waiting'] == true) t('waiting for a check', 'যাচাইয়ের অপেক্ষায়')].join(' · '), (ty) => ty.caption, color: ds.text2),
        ])),
        IconButton(icon: Icon(LucideIcons.ellipsis, color: ds.text2), tooltip: t('More', 'আরও'), onPressed: () async {
          final mine = p['mine'] == true;
          final ok = await confirm(context, mine ? t('Delete this post?', 'পোস্টটি মুছবেন?') : t('Report this post?', 'পোস্টটি রিপোর্ট করবেন?'),
              mine ? '' : t('A moderator will look at it.', 'একজন মডারেটর দেখবেন।'), mine ? t('Delete', 'মুছুন') : t('Report', 'রিপোর্ট'), danger: true);
          if (!ok || !context.mounted) return;
          await attempt(context, () => mine ? ref.api.delete('/feed/${p['id']}') : ref.api.post('/feed/${p['id']}/report', {}));
          if (!mine && context.mounted) toast(context, t('Thanks. We will look at it.', 'ধন্যবাদ। আমরা দেখব।'));
          onChanged();
        }),
      ]),
      if ((p['body'] ?? '').toString().isNotEmpty) ...[gap8, Tx(p['body'], (ty) => ty.bodyM)],
      if (photo != null) ...[gap12, ClipRRect(borderRadius: BorderRadius.circular(16), child: Image.memory(photo, width: double.infinity, fit: BoxFit.cover))],
      if (card != null) ...[
        gap12,
        Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(16)), child: Row(children: [
          MiniRing(num0(card['score'])), gap12,
          Expanded(child: Tx(t('Shared today’s score', 'আজকের স্কোর শেয়ার করেছেন'), (ty) => ty.bodyS, color: ds.brand)),
        ])),
      ],
      gap12,
      Row(children: [
        _act(context, p['liked'] == true ? LucideIcons.heart : LucideIcons.heart, '${n(p['likes'])}', p['liked'] == true ? Ds.danger : ds.text2, () async {
          await attempt(context, () => ref.api.post('/feed/${p['id']}/like', {}));
          onChanged();
        }, filled: p['liked'] == true),
        const SizedBox(width: 18),
        _act(context, LucideIcons.messageCircle, '${n(p['comments'])}', ds.text2, () => _comments(context, ref, p['id']).then((_) => onChanged())),
        const SizedBox(width: 18),
        _act(context, LucideIcons.share2, '', ds.text2, () => SharePlus.instance.share(ShareParams(text: '${a['name']}: ${p['body'] ?? ''}${card == null ? '' : '\n${t('Score', 'স্কোর')} ${n(num0(card['score']).round())}'}\n— DayScore'))),
      ]),
    ]));
  }

  Widget _act(BuildContext context, IconData i, String label, Color c, VoidCallback onTap, {bool filled = false}) => InkWell(borderRadius: BorderRadius.circular(8), onTap: onTap, child: Padding(padding: const EdgeInsets.all(4), child: Row(mainAxisSize: MainAxisSize.min, children: [
        filled ? Icon(Icons.favorite, size: 20, color: c) : Icon(i, size: 20, color: c),
        if (label.isNotEmpty) ...[gap4, Tx(label, (ty) => ty.caption, color: c)],
      ])));
}

Future<void> _comments(BuildContext context, WidgetRef ref, String id) => sheet(context, title: t('Comments', 'মন্তব্য'), (c) => _Comments(id: id));

class _Comments extends ConsumerStatefulWidget {
  const _Comments({required this.id});
  final String id;
  @override
  ConsumerState<_Comments> createState() => _CommentsState();
}

class _CommentsState extends ConsumerState<_Comments> {
  final ctl = TextEditingController();
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final path = '/feed/${widget.id}/comments';
    return Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom), child: Column(mainAxisSize: MainAxisSize.min, children: [
      ConstrainedBox(constraints: const BoxConstraints(maxHeight: 360), child: Load(path, bare: true, (rows) {
        final list = (rows as List).cast<Map>();
        if (list.isEmpty) return Padding(padding: const EdgeInsets.all(16), child: Tx(t('Be the first to cheer.', 'প্রথম উৎসাহটা আপনিই দিন।'), (ty) => ty.bodyM, color: context.ds.text2));
        return ListView(shrinkWrap: true, children: [
          for (final x in list) RowTile(x['author']['name'], lead: Avatar(x['author']['name'], size: 34, url: x['author']['avatarUrl']), sub: x['body']),
        ]);
      })),
      gap8,
      Row(children: [
        Expanded(child: Field('', ctl, hint: t('Write a kind word…', 'সুন্দর কিছু লিখুন…'))), gap8,
        CircleBtn(LucideIcons.send, filled: true, onTap: busy ? null : () async {
          if (ctl.text.trim().isEmpty) return;
          setState(() => busy = true);
          await attempt(context, () => ref.api.post(path, {'body': ctl.text.trim()}));
          ctl.clear();
          ref.invalidate(getProvider(path));
          if (mounted) setState(() => busy = false);
        }),
      ]),
    ]));
  }
}

// ---- Figma 50: new post --------------------------------------------------------------------------------------------

class NewPostScreen extends ConsumerStatefulWidget {
  const NewPostScreen({super.key});
  @override
  ConsumerState<NewPostScreen> createState() => _NewPostState();
}

class _NewPostState extends ConsumerState<NewPostScreen> {
  final body = TextEditingController();
  bool card = true, busy = false;
  String? circleId, circleName;
  Uint8List? photo;
  String? mime;

  Future<void> _pick(ImageSource src) async {
    final f = await pickPhoto(context, src, size: 1280, quality: 65);
    if (f == null) return;
    final b = await f.readAsBytes();
    setState(() { photo = b; mime = f.mimeType ?? (f.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'); });
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final me = ref.watch(authProvider).firstName;
    final cardData = ref.watch(getProvider('/feed/card')).value as Map?;
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
        CircleBtn(LucideIcons.x, size: 40, onTap: () => context.pop()), gap8,
        Expanded(child: Tx(t('New post', 'নতুন পোস্ট'), (ty) => ty.titleS, align: TextAlign.center)), gap8,
        const SizedBox(width: 40),
      ]))),
      Expanded(child: ListView(padding: const EdgeInsets.all(16), children: [
        Row(children: [
          Avatar(me, size: 40, url: ref.watch(authProvider).user?['avatarUrl']), gap12,
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(me, (ty) => ty.titleS),
            GestureDetector(onTap: () async {
              final list = (await ref.api.get('/circles') as List).cast<Map>();
              if (!context.mounted) return;
              final pick = await sheet<Map>(context, title: t('Who can see it?', 'কে দেখতে পারবে?'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                    RowTile(t('Only friends', 'শুধু বন্ধুরা'), icon: LucideIcons.users, onTap: () => Navigator.pop(c, const {'id': null})),
                    for (final x in list) RowTile(x['name'], icon: LucideIcons.usersRound, sub: t('Members of this group', 'এই গ্রুপের সদস্যরা'), onTap: () => Navigator.pop(c, x)),
                  ])));
              if (pick != null) setState(() { circleId = pick['id']; circleName = pick['name']; });
            }, child: Container(margin: const EdgeInsets.only(top: 2), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.users, size: 13, color: ds.text2), gap4, Tx(circleName ?? t('Only friends', 'শুধু বন্ধুরা'), (ty) => ty.caption, color: ds.text2)]))),
          ]),
        ]),
        gap16,
        Container(constraints: const BoxConstraints(minHeight: 190), padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)),
            child: TextField(controller: body, maxLines: null, minLines: 6, maxLength: 1000, style: context.ty.bodyM,
                decoration: InputDecoration(isCollapsed: true, filled: false, counterText: '', border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none,
                    hintText: t('Share a small win…', 'ছোট একটা সাফল্যের কথা লিখুন…'), hintStyle: context.ty.bodyM.c(ds.text2)))),
        if (photo != null) ...[
          gap12,
          Stack(children: [
            ClipRRect(borderRadius: BorderRadius.circular(16), child: Image.memory(photo!, width: double.infinity, height: 180, fit: BoxFit.cover)),
            Positioned(right: 8, top: 8, child: CircleBtn(LucideIcons.x, size: 32, onTap: () => setState(() => photo = null))),
          ]),
        ],
        if (card && cardData != null) ...[
          gap12,
          Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Row(children: [
            MiniRing(num0(cardData['score']), size: 52), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Today’s score attached', 'আজকের স্কোর যুক্ত হয়েছে'), (ty) => ty.titleS),
              Tx(lx(cardData['line']), (ty) => ty.caption, color: ds.text2, max: 1),
            ])),
            IconButton(icon: Icon(LucideIcons.x, color: ds.text2), tooltip: t('Remove', 'সরান'), onPressed: () => setState(() => card = false)),
          ])),
        ],
        gap16,
        Row(children: [
          CircleBtn(LucideIcons.image, label: t('Photo', 'ছবি'), onTap: () => _pick(ImageSource.gallery)), gap12,
          CircleBtn(LucideIcons.camera, label: t('Camera', 'ক্যামেরা'), onTap: () => _pick(ImageSource.camera)), gap12,
          CircleBtn(LucideIcons.smile, label: t('Emoji', 'ইমোজি'), onTap: () async {
            final e = await sheet<String>(context, (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 24), child: Wrap(spacing: 10, runSpacing: 10, children: [
                  for (final e in ['🎉', '💪', '🙏', '❤️', '😊', '🔥', '🌙', '☀️', '🏃', '📚', '🥗', '💧']) InkWell(onTap: () => Navigator.pop(c, e), child: Padding(padding: const EdgeInsets.all(6), child: Text(e, style: const TextStyle(fontSize: 28)))),
                ])));
            if (e != null) setState(() => body.text = '${body.text}$e');
          }), gap12,
          CircleBtn(LucideIcons.chartColumn, label: t('Score card', 'স্কোর কার্ড'), bg: card ? ds.primarySoft : null, onTap: () => setState(() => card = !card)),
        ]),
        gap12,
        Tx(t('Private details (spending, health) are never shared on their own.', 'ব্যক্তিগত তথ্য (খরচ, স্বাস্থ্য) কখনো স্বয়ংক্রিয়ভাবে শেয়ার হয় না।'), (ty) => ty.caption, color: ds.text2),
      ])),
      SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Btn(t('Post', 'পোস্ট করুন'), busy: busy, onTap: () async {
        if (body.text.trim().isEmpty && !card && photo == null) return toast(context, t('Write something first.', 'আগে কিছু লিখুন।'));
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.post('/feed', {
              'body': body.text.trim(), 'audience': circleId == null ? 'FRIENDS' : 'CIRCLE', 'circleId': ?circleId, 'card': card,
              if (photo != null) 'photo': {'mime': mime, 'data': base64Encode(photo!)},
            }));
        if (!context.mounted) return;
        setState(() => busy = false);
        if (ok) context.pop();
      }))),
    ])));
  }
}

// ---- Figma 51: friends ---------------------------------------------------------------------------------------------

class FriendsScreen extends ConsumerStatefulWidget {
  const FriendsScreen({super.key});
  @override
  ConsumerState<FriendsScreen> createState() => _FriendsState();
}

class _FriendsState extends ConsumerState<FriendsScreen> {
  String q = '';
  @override
  Widget build(BuildContext context) => Load('/friends', (f) {
        final ds = context.ds;
        final friends = (f['friends'] as List).cast<Map>().where((x) => q.isEmpty || '${x['name']}'.toLowerCase().contains(q)).toList()
          ..sort((a, b) => num0(b['todayScore']).compareTo(num0(a['todayScore'])));
        final incoming = (f['incoming'] as List).cast<Map>();
        Future<void> reload() => ref.refresh(getProvider('/friends').future);
        Future<void> add() => sheet(context, title: t('Add a friend', 'বন্ধু যোগ করুন'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
              Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(20)), child: Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Your code', 'আপনার কোড'), (ty) => ty.caption, color: ds.text2),
                  Tx(f['code'] ?? '', (ty) => ty.titleL.copyWith(letterSpacing: 4)),
                ])),
                CircleBtn(LucideIcons.copy, label: t('Copy', 'কপি'), onTap: () { Clipboard.setData(ClipboardData(text: f['code'])); toast(context, t('Copied', 'কপি হয়েছে')); }),
              ])),
              gap12,
              Btn(t('Invite friends', 'বন্ধুদের আমন্ত্রণ'), icon: LucideIcons.share2, onTap: () async {
                Navigator.pop(c);
                try {
                  final r = await ref.api.get('/invite') as Map;
                  await shareLink(ref, t('Organise your day with me on DayScore. My code: ${r['code']}', 'DayScore-এ আমার সাথে দিন গোছাও। আমার কোড: ${r['code']}'), r['url'], code: r['code']);
                } catch (e) { if (context.mounted) toast(context, e.toString()); }
              }),
              gap8,
              Btn(t('I have a friend’s code', 'আমার কাছে বন্ধুর কোড আছে'), kind: BtnKind.soft, onTap: () async {
                Navigator.pop(c);
                final code = await askText(context, t('Add a friend by code', 'কোড দিয়ে বন্ধু যোগ করুন'), label: t('Their 6-letter code', 'তাদের ৬ অক্ষরের কোড'), action: t('Send request', 'অনুরোধ পাঠান'));
                if (code == null || code.isEmpty || !context.mounted) return;
                if (await attempt(context, () => ref.api.post('/friends/add', {'code': code}))) { if (context.mounted) toast(context, t('Request sent', 'অনুরোধ পাঠানো হয়েছে')); reload(); }
              }),
            ])));
        return Screen(back: true, title: t('Friends', 'বন্ধুরা'), actionIcon: LucideIcons.plus, onAction: add, onRefresh: reload, children: [
          Container(height: 48, padding: const EdgeInsets.symmetric(horizontal: 16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(999)), child: Row(children: [
            Icon(LucideIcons.search, size: 18, color: ds.text2), gap8,
            Expanded(child: TextField(onChanged: (v) => setState(() => q = v.trim().toLowerCase()), style: context.ty.bodyM,
                decoration: InputDecoration(isCollapsed: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, hintText: t('Name…', 'নাম খুঁজুন…'), hintStyle: context.ty.bodyM.c(ds.text2)))),
          ])),
          if (incoming.isNotEmpty) Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Friend requests (${incoming.length})', 'বন্ধুত্বের অনুরোধ (${n(incoming.length)})'), (ty) => ty.titleS, color: ds.brand),
            gap8,
            for (final x in incoming) RowTile(x['name'], lead: Avatar(x['name'], url: x['avatarUrl']), sub: t('Wants to be friends', 'বন্ধু হতে চায়'), trail: Row(mainAxisSize: MainAxisSize.min, children: [
              Material(color: ds.primary, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: () async { await attempt(context, () => ref.api.post('/friends/${x['id']}/accept')); reload(); },
                  child: const SizedBox.square(dimension: 36, child: Icon(LucideIcons.check, size: 18, color: Colors.white)))),
              gap8,
              CircleBtn(LucideIcons.x, size: 36, onTap: () async { await attempt(context, () => ref.api.delete('/friends/${x['id']}')); reload(); }),
            ])),
          ])),
          Tx(t('Everyone (${friends.length})', 'সবাই (${n(friends.length)})'), (ty) => ty.titleL),
          if (friends.isEmpty) Empty(t('No friends yet', 'এখনো কোনো বন্ধু নেই'), t('Add friends and build good habits together.', 'বন্ধুদের যোগ করে একসাথে ভালো অভ্যাস গড়ুন।'), icon: LucideIcons.users)
          else Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Column(children: [
            for (final x in friends) InkWell(onTap: () => context.push('/chat/${x['id']}'), onLongPress: () async {
              if (await confirm(context, t('Remove friend?', 'বন্ধু সরাবেন?'), t('You can add them again with their code.', 'কোড দিয়ে আবার যোগ করা যাবে।'), t('Remove', 'সরান'), danger: true)) { await ref.api.delete('/friends/${x['id']}'); reload(); }
            }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
              Avatar(x['name'], size: 44, ring: x['buddy'] == true, url: x['avatarUrl']), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(x['name'], (ty) => ty.titleS),
                Row(children: [const Icon(LucideIcons.flame, size: 14, color: _orange), gap4, Tx(t('${x['streak']}-day streak', '${n(x['streak'])} দিনের ধারা'), (ty) => ty.caption, color: ds.text2)]),
              ])),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Tx(n(x['todayScore']), (ty) => ty.titleL, color: ds.brand),
                Tx(t('today', 'আজ'), (ty) => ty.caption, color: ds.text2),
              ]),
            ]))),
          ])),
        ]);
      });
}

// ---- Figma 52: groups ----------------------------------------------------------------------------------------------

IconData purposeIcon(String? p) => switch (p) { 'FAITH' => LucideIcons.sun, 'FITNESS' => LucideIcons.activity, 'STUDY' => LucideIcons.bookOpen, 'MONEY' || 'SAVINGS' => LucideIcons.coins, _ => LucideIcons.usersRound };

class GroupsScreen extends ConsumerStatefulWidget {
  const GroupsScreen({super.key});
  @override
  ConsumerState<GroupsScreen> createState() => _GroupsState();
}

class _GroupsState extends ConsumerState<GroupsScreen> {
  @override
  Widget build(BuildContext context) => Load('/circles', (rows) {
        final ds = context.ds;
        final list = (rows as List).cast<Map>();
        final tints = [(ds.primarySoft, ds.brand), (const Color(0xFFDDF5F1), _teal), (const Color(0xFFFFE9D9), _orange)];
        Future<void> join() async {
          final code = await askText(context, t('Find a group by its code', 'কোড দিয়ে গ্রুপ খুঁজুন'), label: t('Group code', 'গ্রুপ কোড'), action: t('Join', 'যোগ দিন'));
          if (code == null || code.isEmpty || !context.mounted) return;
          try {
            final c = await ref.api.post('/circles/join', {'code': code}) as Map;
            ref.reload(['/circles', '/home']);
            if (context.mounted) context.push('/circles/${c['id']}');
          } catch (e) { if (context.mounted) toast(context, e.toString()); }
        }
        return Screen(back: true, title: t('Groups', 'গ্রুপ'), actionIcon: LucideIcons.plus, onAction: () => context.push('/circles/new'), onRefresh: () => ref.refresh(getProvider('/circles').future), children: [
          Wrap(spacing: 8, children: [Pill(t('My groups', 'আমার গ্রুপ'), selected: true), Pill(t('Find', 'খুঁজুন'), onTap: join)]),
          if (list.isEmpty) Empty(t('No group yet', 'এখনো কোনো গ্রুপ নেই'), t('Start one with friends or family, or join with a code.', 'বন্ধু বা পরিবার নিয়ে শুরু করুন, বা কোড দিয়ে যোগ দিন।'), icon: LucideIcons.usersRound),
          for (final (i, c) in list.indexed) () {
            final tint = tints[i % 3];
            final days = num0((c['target'] as Map?)?['days']).toInt();
            final day = days == 0 ? 0 : (DateTime.now().difference(DateTime.parse(c['createdAt'])).inDays + 1).clamp(1, days);
            final unread = num0(c['unread']).toInt();
            return Material(color: ds.surface, borderRadius: BorderRadius.circular(24), child: InkWell(borderRadius: BorderRadius.circular(24), onTap: () => context.push('/circles/${c['id']}'),
                child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
                  Container(width: 52, height: 52, decoration: BoxDecoration(color: tint.$1, borderRadius: BorderRadius.circular(16)), child: Icon(purposeIcon(c['purpose']), color: tint.$2)),
                  gap12,
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Tx(c['name'], (ty) => ty.titleS),
                    Tx([t('${c['members']} members', '${n(c['members'])} জন সদস্য'), if (days > 0) t('day $day/$days', 'দিন ${n(day)}/${n(days)}') else t('${c['todayAvg']}% today', 'আজ ${n(c['todayAvg'])}%')].join(' · '), (ty) => ty.caption, color: ds.text2),
                  ])),
                  if (unread > 0) Container(constraints: const BoxConstraints(minWidth: 24), height: 24, padding: const EdgeInsets.symmetric(horizontal: 6), alignment: Alignment.center,
                      decoration: BoxDecoration(color: ds.primary, borderRadius: BorderRadius.circular(12)), child: Tx(n(unread), (ty) => ty.caption, color: Colors.white))
                  else Icon(LucideIcons.chevronRight, size: 20, color: ds.text2),
                ]))));
          }(),
          Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(24), child: InkWell(borderRadius: BorderRadius.circular(24), onTap: () => context.push('/circles/new'),
              child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
                const Companion(mood: 'joy', size: 64), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('Start your own group', 'নিজের গ্রুপ খুলুন'), (ty) => ty.titleS, color: ds.brand),
                  Tx(t('A challenge together with friends', 'বন্ধুদের সাথে একসাথে চ্যালেঞ্জ'), (ty) => ty.caption, color: ds.text2),
                ])),
              ])))),
        ]);
      });
}

// ---- Figma 54: chat list -------------------------------------------------------------------------------------------

class ChatsScreen extends ConsumerWidget {
  const ChatsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/chats', (rows) {
        final ds = context.ds;
        final list = (rows as List).cast<Map>();
        final buddy = companionName(ref);
        Future<void> newChat() async {
          final f = await ref.api.get('/friends') as Map;
          if (!context.mounted) return;
          final pick = await sheet<String>(context, title: t('New chat', 'নতুন চ্যাট'), (c) => Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                if ((f['friends'] as List).isEmpty) Tx(t('Add friends first.', 'আগে বন্ধু যোগ করুন।'), (ty) => ty.bodyM, color: ds.text2),
                for (final x in f['friends'] as List) RowTile(x['name'], lead: Avatar(x['name']), onTap: () => Navigator.pop(c, x['id'] as String)),
              ])));
          if (pick != null && context.mounted) context.push('/chat/$pick');
        }
        return Screen(onRefresh: () => ref.refresh(getProvider('/chats').future), children: [
          Row(children: [
            Expanded(child: Tx(t('Chats', 'চ্যাট'), (ty) => ty.display)),
            CircleBtn(LucideIcons.search, onTap: () => context.push('/friends')), gap8,
            CircleBtn(LucideIcons.pencil, label: t('New chat', 'নতুন চ্যাট'), onTap: newChat),
          ]),
          Material(color: ds.primarySoft, borderRadius: BorderRadius.circular(24), child: InkWell(borderRadius: BorderRadius.circular(24), onTap: () => context.go('/companion'),
              child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
                Container(width: 48, height: 48, clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: ds.surface, shape: BoxShape.circle), child: const Companion(mood: 'wave', size: 48, portrait: true)),
                gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx(t('$buddy (companion)', '$buddy (সঙ্গী)'), (ty) => ty.titleS, color: ds.brand),
                  Tx(t('Ask anything, any time', 'যেকোনো সময় যেকোনো কিছু'), (ty) => ty.caption, color: ds.text2),
                ])),
              ])))),
          if (list.isEmpty) Empty(t('No chats', 'কোনো চ্যাট নেই'), t('Message a friend to start. Your companion is always here too!', 'বন্ধুকে মেসেজ দিয়ে কথা শুরু করুন। সঙ্গী তো সবসময় আছেই!'), icon: LucideIcons.messageCircle)
          else Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Column(children: [
            for (final c in list) InkWell(onTap: () => context.push(c['kind'] == 'DM' ? '/chat/${c['id']}' : '/circles/${c['id']}').then((_) => ref.invalidate(getProvider('/chats'))),
                child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
                  Avatar(c['name'], size: 48), gap12,
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Tx(c['name'], (ty) => ty.titleS, max: 1),
                    Tx(c['card'] == true ? t('Shared today’s score', 'আজকের স্কোর শেয়ার করেছে') : (c['last'] ?? ''), (ty) => ty.caption, color: ds.text2, max: 1),
                  ])),
                  gap8,
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Tx(chatTime(c['at']), (ty) => ty.caption, color: num0(c['unread']) > 0 ? ds.brand : ds.text2),
                    if (num0(c['unread']) > 0) Container(margin: const EdgeInsets.only(top: 4), constraints: const BoxConstraints(minWidth: 22), height: 22, alignment: Alignment.center, padding: const EdgeInsets.symmetric(horizontal: 6),
                        decoration: BoxDecoration(color: ds.primary, borderRadius: BorderRadius.circular(11)), child: Tx(n(c['unread']), (ty) => ty.caption, color: Colors.white)),
                  ]),
                ]))),
          ])),
        ]);
      });
}

// ---- Figma 55: conversation ----------------------------------------------------------------------------------------

class ConversationScreen extends ConsumerStatefulWidget {
  const ConversationScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<ConversationScreen> createState() => _ConversationState();
}

class _ConversationState extends ConsumerState<ConversationScreen> {
  final ctl = TextEditingController();
  bool busy = false;
  String get path => '/dm/${widget.id}';

  Future<void> _send({bool card = false}) async {
    final text = ctl.text.trim();
    if (text.isEmpty && !card) return;
    setState(() => busy = true);
    final ok = await attempt(context, () => ref.api.post(path, {'body': text, 'card': card}));
    if (ok && !card) ctl.clear();
    ref.invalidate(getProvider(path));
    ref.invalidate(getProvider('/chats'));
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Load(path, (r) {
        final ds = context.ds;
        final msgs = (r['messages'] as List).cast<Map>();
        final name = (r['with'] as Map)['name'] ?? '';
        Widget bubble(Map m) {
          final me = m['mine'] == true;
          final card = m['card'] as Map?;
          final radius = BorderRadius.only(topLeft: const Radius.circular(20), topRight: const Radius.circular(20), bottomLeft: Radius.circular(me ? 20 : 6), bottomRight: Radius.circular(me ? 6 : 20));
          return Align(alignment: me ? Alignment.centerRight : Alignment.centerLeft, child: Container(
            margin: const EdgeInsets.only(bottom: 10), padding: EdgeInsets.symmetric(horizontal: card != null ? 12 : 14, vertical: card != null ? 12 : 10),
            constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width.clamp(0, 640) * .76),
            decoration: BoxDecoration(color: me ? ds.primary : ds.surface, borderRadius: radius),
            child: card != null
                ? Row(mainAxisSize: MainAxisSize.min, children: [
                    MiniRing(num0(card['score']), size: 44, onBrand: me), gap12,
                    Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                      Tx(t('Today’s score', 'আজকের স্কোর'), (ty) => ty.caption, color: me ? Colors.white70 : ds.text2),
                      Tx(t('${card['streak']}-day streak 🔥', '${n(card['streak'])} দিনের ধারা 🔥'), (ty) => ty.titleS, color: me ? Colors.white : ds.text),
                    ]),
                  ])
                : Tx(m['body'] ?? '', (ty) => ty.bodyM, color: me ? Colors.white : ds.text),
          ));
        }
        String? lastDay;
        final items = <Widget>[];
        for (final m in msgs) {
          final d = DateTime.tryParse('${m['createdAt']}')?.toLocal();
          final day = d == null ? '' : ymd(d);
          if (day != lastDay && d != null) { items.add(Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Center(child: Tx(relDay(d), (ty) => ty.caption, color: ds.text2)))); lastDay = day; }
          items.add(bubble(m));
        }
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, onTap: () => context.pop()), gap8,
            Expanded(child: Tx(name, (ty) => ty.titleS, align: TextAlign.center)), gap8,
            CircleBtn(LucideIcons.chartColumn, size: 40, label: t('Send today’s score', 'আজকের স্কোর পাঠান'), onTap: busy ? null : () => _send(card: true)),
          ]))),
          Expanded(child: msgs.isEmpty
              ? Center(child: Tx(t('Say hello to $name', '$name-কে শুভেচ্ছা জানান'), (ty) => ty.bodyM, color: ds.text2))
              : ListView(reverse: true, padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), children: items.reversed.toList())),
          Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 12), child: Row(children: [
            Expanded(child: Container(height: 48, padding: const EdgeInsets.symmetric(horizontal: 16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(999)),
                child: Center(child: TextField(controller: ctl, textInputAction: TextInputAction.send, onSubmitted: (_) => _send(), style: context.ty.bodyM,
                    decoration: InputDecoration(isCollapsed: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, hintText: t('Write a message…', 'মেসেজ লিখুন…'), hintStyle: context.ty.bodyM.c(ds.text2)))))),
            gap12,
            Material(color: ds.primary, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: busy ? null : () => _send(),
                child: const SizedBox.square(dimension: 48, child: Icon(LucideIcons.send, size: 20, color: Colors.white)))),
          ])),
        ])))));
      });
}
