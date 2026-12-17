// Figma 77–86: group tours. Home, AI planner, new tour, map, trip detail, fund ledger, split, my contribution,
// payment record and memories. Master Prompt D.9: inside /trips the tour theme and a floating TourNav replace the
// faith colour and the main tab bar; the app never holds money (members pay the leader directly).
import 'dart:async';
import 'dart:convert';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../ui/kit.dart';
import 'finance.dart' show askText;
import '../ui/popups.dart';

/// Refreshes the tour lists (and one tour's pages when [id] is given).
void reloadTours(WidgetRef ref, [String? id]) => ref.reload(['/tours/home', '/tours/memories/all', if (id != null) ...['/tours/$id', '/tours/$id/fund', '/tours/$id/split']]);

const _lime = Color(0xFFD2F05A);
const _onLime = Color(0xFF16301F);
const _green = Color(0xFF1E4A34);
const _orange = Color(0xFFE8742C);
const _red = Color(0xFFD93B3B);

/// Wraps a tour page in the tour theme (deep green + lime). Leaving /trips drops it, so the user's theme returns.
class TourTheme extends StatelessWidget {
  const TourTheme(this.child, {super.key});
  final Widget child;
  @override
  Widget build(BuildContext context) {
    final base = context.ds;
    final ds = Ds.tour(dark: base.dark, faith: base.faith);
    return Theme(data: Theme.of(context).copyWith(extensions: [ds], scaffoldBackgroundColor: ds.canvas, colorScheme: Theme.of(context).colorScheme.copyWith(primary: ds.primary)), child: child);
  }
}

/// Floating TourNav (Figma 77/80/86): home, tours, the AI button in the middle, map, memories.
class TourNav extends StatelessWidget {
  const TourNav(this.index, {super.key});
  final int index;
  @override
  Widget build(BuildContext context) {
    final items = [
      (LucideIcons.house, t('Home', 'হোম'), '/home'), (LucideIcons.planeTakeoff, t('Tours', 'ট্যুর'), '/trips'), (LucideIcons.sparkles, '', '/trips/ai'),
      (LucideIcons.mapPin, t('Map', 'ম্যাপ'), '/trips/map'), (LucideIcons.camera, t('Memories', 'স্মৃতি'), '/trips/memories'),
    ];
    Widget item(int i) {
      final (icon, label, path) = items[i];
      void go() => i == 0 ? context.go('/home') : i == 2 ? context.push(path) : context.go(path);
      if (i == 2) {
        return Semantics(button: true, label: t('AI tour planner', 'এআই ট্যুর প্ল্যানার'), child: GestureDetector(onTap: go, child: Container(width: 52, height: 52,
            decoration: BoxDecoration(color: _lime, shape: BoxShape.circle, border: Border.all(color: _green, width: 3), boxShadow: const [BoxShadow(color: Color(0x40D2F05A), blurRadius: 12)]),
            child: const Icon(LucideIcons.sparkles, color: _onLime, size: 24))));
      }
      final on = i == index;
      return Semantics(button: true, selected: on, label: label, child: GestureDetector(onTap: go, behavior: HitTestBehavior.opaque, child: AnimatedContainer(
        duration: const Duration(milliseconds: 180), height: 44, padding: EdgeInsets.symmetric(horizontal: on ? 14 : 8),
        decoration: BoxDecoration(color: on ? _lime : Colors.transparent, borderRadius: BorderRadius.circular(22)),
        child: on
            ? Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 20, color: _onLime), const SizedBox(width: 6), Text(label, style: context.ty.label.c(_onLime))])
            : Column(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, size: 20, color: Colors.white.withValues(alpha: .85)), Text(label, style: context.ty.caption.copyWith(fontSize: 10, color: Colors.white.withValues(alpha: .8)))]),
      )));
    }

    return SafeArea(top: false, minimum: const EdgeInsets.only(bottom: 12), child: Container(
      margin: const EdgeInsets.symmetric(horizontal: 16), height: 68, padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(34), boxShadow: const [BoxShadow(color: Color(0x33163826), blurRadius: 20, offset: Offset(0, 8))]),
      child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [for (var i = 0; i < 5; i++) item(i)]),
    ));
  }
}

/// A tour page with the floating nav over the content.
class _NavPage extends StatelessWidget {
  const _NavPage({required this.index, required this.child});
  final int index;
  final Widget child;
  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: context.ds.canvas, extendBody: true,
        body: child, bottomNavigationBar: TourNav(index),
      );
}

/// A list body for tour pages: safe area, 16 px sides, room for the floating nav.
Widget _list(BuildContext context, List<Widget> items, {Future<void> Function()? onRefresh, double bottom = 110}) {
  Widget l = ListView.separated(
    padding: EdgeInsets.fromLTRB(16, 8, 16, bottom), itemCount: items.length,
    separatorBuilder: (_, _) => const SizedBox(height: 16), itemBuilder: (_, i) => items[i],
  );
  if (onRefresh != null) l = RefreshIndicator(onRefresh: onRefresh, color: context.ds.primary, child: l);
  return SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: l)));
}

DateTime _day(dynamic v) => parseDay(v) ?? DateTime.now();

String _dm(String ymdS) {
  final d = _day(ymdS);
  return '${n(d.day)} ${monthName(d.month).substring(0, Lang.bn ? 3 : 3)}';
}

String _range(Map x) => '${_dm(x['startDate'])} – ${_dm(x['endDate'])}';
String _transport(String? k) => switch (k) {
      'TRAIN' => t('train', 'ট্রেন'), 'PLANE' => t('plane', 'প্লেন'), 'OWN' => t('own car', 'নিজের গাড়ি'), _ => t('bus', 'বাস'),
    };
String _people(num c) => t('${n(c)} people', '${n(c)} জন');
String _short(num v) => v >= 1000 ? '৳${n((v / 1000).toStringAsFixed(v % 1000 == 0 ? 0 : 1))}k' : taka(v);

/// A place photo from the server, or a soft green block with a mountain when the place has none.
class _PlaceImg extends StatelessWidget {
  const _PlaceImg(this.image, {this.w, this.h, this.radius = 16});
  final String? image;
  final double? w, h, radius;
  @override
  Widget build(BuildContext context) {
    if (image != null) return Img(image!, w: w, h: h, radius: radius ?? 16);
    return Container(width: w, height: h, decoration: BoxDecoration(borderRadius: BorderRadius.circular(radius ?? 16),
        gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF9CCB7A), Color(0xFF2B5E43)])),
        child: const Icon(LucideIcons.mountainSnow, color: Colors.white70, size: 30));
  }
}

/// Initial-letter avatar in a rotating colour.
class _Ava extends StatelessWidget {
  const _Ava(this.name, this.i, {this.size = 40});
  final String name;
  final int i;
  final double size;
  static const _c = [Color(0xFF1E4A34), Color(0xFF7C4DFF), Color(0xFF2E7D5B), Color(0xFF26A69A), Color(0xFFD93B3B), Color(0xFFE8742C), Color(0xFF2F7FD8)];
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, alignment: Alignment.center,
      decoration: BoxDecoration(color: _c[i % _c.length], shape: BoxShape.circle),
      child: Text(name.isEmpty ? '?' : name.characters.first, style: context.ty.label.c(Colors.white)));
}

class _LimePill extends StatelessWidget {
  const _LimePill(this.label, {this.icon, this.bg = _lime, this.fg = _onLime});
  final String label;
  final IconData? icon;
  final Color bg, fg;
  @override
  Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [if (icon != null) ...[Icon(icon, size: 13, color: fg), const SizedBox(width: 4)], Text(label, style: context.ty.caption.c(fg).copyWith(fontWeight: FontWeight.w600))]));
}

/// The rule from Master Prompt D.9, shown wherever money is mentioned.
class _MoneyNote extends StatelessWidget {
  const _MoneyNote(this.text, {this.icon = LucideIcons.lock, this.plain = false});
  final String text;
  final IconData icon;
  final bool plain;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final row = Row(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: plain ? MainAxisAlignment.center : MainAxisAlignment.start, children: [
      Icon(icon, size: 16, color: ds.text2), gap8, Flexible(child: Tx(text, (ty) => ty.caption, color: plain ? ds.text2 : ds.text)),
    ]);
    if (plain) return row;
    return Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(16)), child: row);
  }
}

// ---------------------------------------------------------------- 77 Tour home

class TourHomeScreen extends ConsumerWidget {
  const TourHomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    return TourTheme(_NavPage(index: 1, child: Builder(builder: (context) => Load('/tours/home', (d) {
      final stats = d['stats'] as Map;
      final tours = d['tours'] as List;
      final places = d['places'] as List;
      final me = ref.watch(authProvider).user;
      return _list(context, onRefresh: () async => reloadTours(ref), [
        Row(children: [
          Container(width: 48, height: 48, decoration: const BoxDecoration(color: Color(0xFFF0FAD0), shape: BoxShape.circle), clipBehavior: Clip.antiAlias, child: const Companion(size: 48, portrait: true)), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Your location', 'আপনার অবস্থান'), (ty) => ty.caption, color: context.ds.text2),
            Row(children: [Icon(LucideIcons.mapPin, size: 16, color: context.ds.text), const SizedBox(width: 4), Flexible(child: Tx(lx(me?['city']).isEmpty ? t('Dhaka, Bangladesh', 'ঢাকা, বাংলাদেশ') : lx(me?['city']), (ty) => ty.titleS, max: 1))]),
          ])),
          CircleBtn(LucideIcons.bell, size: 44, bg: context.ds.surface, onTap: () => context.push('/inbox')),
        ]),
        _SearchBar(onTap: () => context.go('/trips/map')),
        _AiHero(onTap: () => context.push('/trips/ai')),
        Container(padding: const EdgeInsets.symmetric(vertical: 16), decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(24)), child: IntrinsicHeight(child: Row(children: [
          for (final (i, (v, l)) in [(stats['visited'], t('Places visited', 'ঘোরা জায়গা')), (stats['saved'], t('Saved spots', 'সেভ করা স্পট')), (stats['upcoming'], t('Upcoming tours', 'আসন্ন ট্যুর'))].indexed) ...[
            if (i > 0) VerticalDivider(color: _onLime.withValues(alpha: .2), width: 1, indent: 8, endIndent: 8),
            Expanded(child: Column(children: [Text(n(v), style: context.ty.display.c(_onLime).copyWith(fontSize: 26)), Tx(l, (ty) => ty.caption, color: _onLime.withValues(alpha: .8))])),
          ],
        ]))),
        Row(children: [
          Expanded(child: Tx(t('My tours', 'আমার ট্যুর'), (ty) => ty.titleL)),
          InkWell(onTap: () => context.go('/trips/memories?tab=1'), child: Padding(padding: const EdgeInsets.all(4), child: Tx(t('See all', 'সব দেখুন'), (ty) => ty.caption, color: context.ds.text2))),
        ]),
        if (tours.isEmpty)
          TourEmpty(t('No tour yet', 'এখনো কোনো ট্যুর নেই'), t('Plan your first tour with friends or family. AI sets the budget, roadmap and hotel.', 'বন্ধু বা পরিবারের সাথে প্রথম ট্যুরটা প্ল্যান করুন। AI বাজেট, রাস্তা আর হোটেল সাজিয়ে দেবে।'),
              action: t('Plan with AI', 'AI দিয়ে ট্যুর প্ল্যান করুন'), actionIcon: LucideIcons.sparkles, onAction: () => context.push('/trips/ai'), second: t('Make it yourself', 'নিজে বানান'), onSecond: () => context.push('/trips/new'))
        else
          for (final x in tours) _TourCard(x),
        if (tours.isNotEmpty) Btn(t('Plan a new tour', 'নতুন ট্যুর প্ল্যান করুন'), kind: BtnKind.secondary, icon: LucideIcons.plus, onTap: () => context.push('/trips/new')),
        if (places.isNotEmpty) ...[
          Tx(t('Go somewhere', 'ঘুরে আসুন'), (ty) => ty.titleL),
          SizedBox(height: 236, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: places.length, separatorBuilder: (_, _) => gap12,
              itemBuilder: (_, i) => SizedBox(width: 176, child: _PlaceCard(places[i])))),
        ],
        if (ds.dark) const SizedBox.shrink(),
      ]);
    }))));
  }
}

class _SearchBar extends StatelessWidget {
  const _SearchBar({this.onTap});
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return GestureDetector(onTap: onTap, child: Container(height: 52, padding: const EdgeInsets.fromLTRB(16, 4, 4, 4),
        decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(18)),
        child: Row(children: [
          Icon(LucideIcons.search, size: 20, color: ds.text2), gap12,
          Expanded(child: Tx(t('Where do you want to go?', 'কোথায় যেতে চান?'), (ty) => ty.bodyM, color: ds.disabled)),
          Container(width: 44, height: 44, decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(14)), child: const Icon(LucideIcons.funnel, size: 20, color: _onLime)),
        ])));
  }
}

class _AiHero extends StatelessWidget {
  const _AiHero({required this.onTap});
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ty = context.ty;
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 20, 8, 20), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(28)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _LimePill(t('AI tour planner', 'AI ট্যুর প্ল্যানার'), icon: LucideIcons.sparkles), gap12,
          Text.rich(TextSpan(style: ty.titleL.c(Colors.white).copyWith(fontSize: 22, height: 1.3), children: [
            TextSpan(text: t('Your perfect ', 'কয়েক সেকেন্ডে আপনার পারফেক্ট ')),
            TextSpan(text: t('tour plan', 'ট্যুর প্ল্যান'), style: const TextStyle(color: _lime)),
            TextSpan(text: t(' in seconds', '')),
          ])), gap8,
          Tx(t('Tell me your budget, time and taste. I will build the roadmap.', 'বাজেট, সময় আর পছন্দ বলুন — রোডম্যাপ বানিয়ে দেব।'), (ty) => ty.bodyS, color: Colors.white.withValues(alpha: .75)), gap16,
          GestureDetector(onTap: onTap, child: Container(padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12), decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(24)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [Text(t('Start a plan', 'প্ল্যান শুরু করুন'), style: ty.button.c(_onLime)), const SizedBox(width: 6), const Icon(LucideIcons.arrowRight, size: 18, color: _onLime)]))),
        ])),
        const Companion(size: 112),
      ]),
    );
  }
}

class _TourCard extends StatelessWidget {
  const _TourCard(this.x);
  final Map x;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final left = x['daysLeft'] as int;
    final f = x['fund'] as Map;
    final planning = x['status'] == 'PLANNING';
    return Box(onTap: () => context.push('/trips/${x['id']}'), pad: const EdgeInsets.all(12), radius: 24, child: Row(children: [
      _PlaceImg(x['image'], w: 92, h: 92), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        planning
            ? _LimePill(t('Planning', 'পরিকল্পনা চলছে'), bg: ds.primarySoft, fg: ds.text)
            : _LimePill(left > 0 ? t('${n(left)} days left', '${n(left)} দিন বাকি') : left == 0 ? t('Today', 'আজ') : t('On the way', 'চলছে')),
        const SizedBox(height: 6),
        Tx(x['title'], (ty) => ty.titleM, max: 1),
        Tx('${_range(x)} · ${_people(x['members'])}', (ty) => ty.caption, color: ds.text2, max: 1),
        if (f['on'] == true) ...[
          gap8,
          Row(children: [Expanded(child: Tx(t('Fund', 'চাঁদা'), (ty) => ty.caption, color: ds.text2)), Tx('${taka(f['collected'])} / ${taka(f['target'])}', (ty) => ty.caption.copyWith(fontWeight: FontWeight.w600))]),
          const SizedBox(height: 4),
          Bar(num0(f['target']) == 0 ? 0 : num0(f['collected']) / num0(f['target']), color: _green, h: 6),
        ],
      ])),
    ]));
  }
}

class _PlaceCard extends ConsumerStatefulWidget {
  const _PlaceCard(this.p, {super.key});
  final Map p;
  @override
  ConsumerState<_PlaceCard> createState() => _PlaceCardState();
}

class _PlaceCardState extends ConsumerState<_PlaceCard> {
  late bool saved = widget.p['saved'] == true;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final p = widget.p;
    return Box(pad: const EdgeInsets.all(8), radius: 22, onTap: () => placeSheet(context, ref, p['slug']), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Stack(children: [
        _PlaceImg(p['image'], h: 120, w: double.infinity),
        Positioned(right: 8, top: 8, child: GestureDetector(
          onTap: () async {
            final r = await ref.api.post('/tours/places/${p['slug']}/save') as Map;
            setState(() => saved = r['saved'] == true);
            ref.reload(['/tours/home']);
          },
          child: Container(width: 32, height: 32, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
              child: Icon(saved ? LucideIcons.bookmarkCheck : LucideIcons.bookmark, size: 16, color: _green)),
        )),
      ]),
      gap8,
      Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(lx(p['name']), (ty) => ty.titleS, max: 1),
        Tx(t('${lx(p['district'])} · from ${taka(p['costFrom'])}', '${lx(p['district'])} · ${taka(p['costFrom'])} থেকে'), (ty) => ty.caption, color: ds.text2, max: 1),
        const SizedBox(height: 4),
        Row(children: [const Icon(LucideIcons.star, size: 14, color: _orange), const SizedBox(width: 4), Tx(t('${n(p['rating'])} · ${n(p['reviews'])} reviews', '${n(p['rating'])} · ${n(p['reviews'])} রিভিউ'), (ty) => ty.caption)]),
      ])),
    ]));
  }
}

/// A place's spots and "plan this tour".
Future<void> placeSheet(BuildContext context, WidgetRef ref, String slug) async {
  final p = await ref.api.get('/tours/places/$slug') as Map;
  if (!context.mounted) return;
  await sheet(context, (c) => TourTheme(Builder(builder: (c) {
    final ds = c.ds;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap8,
      _PlaceImg(p['image'], h: 160, w: double.infinity, radius: 20), gap12,
      Tx(lx(p['name']), (ty) => ty.titleL),
      Tx(t('${lx(p['district'])} · ${n(p['days'])} days · from ${taka(p['costFrom'])} per person', '${lx(p['district'])} · ${n(p['days'])} দিন · জনপ্রতি ${taka(p['costFrom'])} থেকে'), (ty) => ty.bodyS, color: ds.text2), gap12,
      for (final s in (p['spots'] as List).where((s) => s['kind'] == 'SEE').take(5))
        Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [const Icon(LucideIcons.mapPin, size: 16, color: _green), gap8, Expanded(child: Tx(lx(s['title']), (ty) => ty.bodyM))])),
      gap12,
      Btn(t('Plan this tour', 'এই ট্যুর প্ল্যান করুন'), icon: LucideIcons.sparkles, onTap: () { Navigator.pop(c); context.push('/trips/new?place=$slug'); }),
    ]);
  })));
}

// ---------------------------------------------------------------- 78 AI planner

class TourAiScreen extends ConsumerStatefulWidget {
  const TourAiScreen({super.key});
  @override
  ConsumerState<TourAiScreen> createState() => _TourAiState();
}

class _TourAiState extends ConsumerState<TourAiScreen> {
  final _ctl = TextEditingController();
  final _msgs = <Map>[];
  bool _busy = false;

  Future<void> _send([String? text]) async {
    final q = (text ?? _ctl.text).trim();
    if (q.isEmpty || _busy) return;
    _ctl.clear();
    final prev = _msgs.where((m) => m['me'] == true).map((m) => m['text']).join('. ');
    setState(() { _msgs.add({'me': true, 'text': q}); _busy = true; });
    try {
      final r = await ref.api.post('/tours/ai', {'text': prev.isEmpty ? q : '$prev. $q'}) as Map;
      if (mounted) setState(() => _msgs.add({'me': false, 'reply': r['reply'], 'options': r['options']}));
    } catch (e) {
      if (mounted) toast(context, t('Could not plan now. Try again.', 'এখন প্ল্যান করা গেল না। আবার চেষ্টা করুন।'), kind: ToastKind.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => TourTheme(Builder(builder: (context) {
        final ds = context.ds;
        Widget bot(Widget child) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(width: 32, height: 32, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: const Icon(LucideIcons.sparkles, size: 16, color: _onLime)), gap8,
              Flexible(child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.surface, borderRadius: const BorderRadius.only(topRight: Radius.circular(20), bottomLeft: Radius.circular(20), bottomRight: Radius.circular(20), topLeft: Radius.circular(6))), child: child)),
              const SizedBox(width: 24),
            ]);
        final items = <Widget>[
          bot(Tx(t('Where, when and how many of you? Tell me and I will arrange the rest.', 'কোথায়, কবে আর কতজন যাচ্ছেন? যা জানেন বলুন — বাকিটা আমি সাজিয়ে দেব।'), (ty) => ty.bodyM)),
          for (final m in _msgs)
            if (m['me'] == true)
              Align(alignment: Alignment.centerRight, child: Container(margin: const EdgeInsets.only(left: 48), padding: const EdgeInsets.all(14),
                  decoration: const BoxDecoration(color: _green, borderRadius: BorderRadius.only(topLeft: Radius.circular(20), bottomLeft: Radius.circular(20), topRight: Radius.circular(20), bottomRight: Radius.circular(6))),
                  child: Tx(m['text'], (ty) => ty.bodyM, color: Colors.white)))
            else
              bot(_Options(m)),
          if (_busy) bot(const SizedBox(width: 40, height: 16, child: LinearProgressIndicator(color: _green, backgroundColor: Color(0xFFF0FAD0)))),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (icon, s) in [(LucideIcons.sparkles, t('Lower the budget', 'বাজেট কমাও')), (null, t('With family', 'পরিবারের সাথে')), (null, t('By train', 'ট্রেনে যাব'))])
              GestureDetector(onTap: () => _send(s), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [if (icon != null) ...[Icon(icon, size: 14, color: ds.text), const SizedBox(width: 4)], Tx(s, (ty) => ty.caption)]))),
          ]),
        ];
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 8), child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.surface, onTap: () => context.canPop() ? context.pop() : context.go('/trips')),
            Expanded(child: Tx(t('AI tour planner', 'AI ট্যুর প্ল্যানার'), (ty) => ty.titleS, align: TextAlign.center)),
            CircleBtn(LucideIcons.ellipsis, size: 40, bg: ds.surface, onTap: () => setState(_msgs.clear)),
          ])),
          Expanded(child: ListView.separated(padding: const EdgeInsets.all(16), itemCount: items.length, separatorBuilder: (_, _) => gap16, itemBuilder: (_, i) => items[i])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: Container(padding: const EdgeInsets.fromLTRB(16, 4, 6, 4), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28)), child: Row(children: [
            Expanded(child: TextField(controller: _ctl, onSubmitted: (_) => _send(), textInputAction: TextInputAction.send,
                decoration: InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false, isDense: true, hintText: t('Write or say…', 'লিখুন বা বলুন…'), hintStyle: context.ty.bodyM.c(ds.disabled)))),
            CircleBtn(LucideIcons.mic, size: 44, bg: ds.muted, onTap: () => toast(context, t('Use the keyboard mic to speak.', 'বলতে কিবোর্ডের মাইক ব্যবহার করুন।'))), gap8,
            GestureDetector(onTap: _send, child: Container(width: 48, height: 48, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: const Icon(LucideIcons.send, size: 20, color: _onLime))),
          ]))),
        ])));
      }));
}

class _Options extends StatelessWidget {
  const _Options(this.m);
  final Map m;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final opts = m['options'] as List;
    final tags = [(t('Best match', 'সেরা মিল'), _lime), (t('Saver', 'সাশ্রয়ী'), ds.primarySoft), (t('Comfort', 'আরাম'), ds.muted)];
    String tagName(List tg) => tg.isEmpty ? '' : switch (tg.first) {
          'beach' => t('sea', 'সমুদ্র'), 'hill' => t('hills', 'পাহাড়'), 'tea' => t('tea gardens', 'চা-বাগান'), 'forest' => t('forest', 'বন'), 'water' => t('water', 'নদী-হ্রদ'), _ => t('heritage', 'ঐতিহ্য'),
        };
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Tx(t('${n(opts.length)} plans for you', 'আপনার জন্য ${n(opts.length)}টা প্ল্যান'), (ty) => ty.titleS),
      Tx(lx(m['reply']), (ty) => ty.caption, color: ds.text2), gap12,
      for (final (i, o) in opts.indexed)
        InkWell(onTap: () => context.push('/trips/new?place=${o['slug']}&days=${o['days']}&tier=${o['tier']}'), child: Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(children: [
          _PlaceImg(o['image'], w: 48, h: 48, radius: 12), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx('${lx(o['name'])} · ${t('${n(o['days'])} days', '${n(o['days'])} দিন')}', (ty) => ty.label, max: 1),
            Tx(t('~${taka(o['cost'])} per person · ${tagName(o['tags'])}', 'জনপ্রতি ~${taka(o['cost'])} · ${tagName(o['tags'])}'), (ty) => ty.caption, color: ds.text2, max: 1),
          ])),
          _LimePill(tags[i % 3].$1, bg: tags[i % 3].$2, fg: ds.text),
        ]))),
      if (opts.isNotEmpty) ...[
        gap4,
        Btn(t('Open the ${lx(opts.first['name'])} plan', '${lx(opts.first['name'])} প্ল্যান খুলুন'), icon: LucideIcons.arrowRight,
            onTap: () => context.push('/trips/new?place=${opts.first['slug']}&days=${opts.first['days']}&tier=${opts.first['tier']}')),
      ],
    ]);
  }
}

// ---------------------------------------------------------------- 79 New tour

class NewTourScreen extends ConsumerStatefulWidget {
  const NewTourScreen({super.key, this.place, this.days, this.tier});
  final String? place, tier;
  final int? days;
  @override
  ConsumerState<NewTourScreen> createState() => _NewTourState();
}

class _NewTourState extends ConsumerState<NewTourScreen> {
  int step = 1;
  Map? place;
  String dest = '';
  late DateTime start = DateTime.now().add(const Duration(days: 30));
  late DateTime end = start.add(Duration(days: (widget.days ?? 3) - 1));
  late String tier = widget.tier ?? 'STANDARD';
  num? cost;
  String transport = 'BUS';
  bool fundOn = true;
  num monthly = 2000;
  final prefs = <String>{'sea', 'halal'};
  final members = <Map>[]; // {name, userId?}
  final payNumber = TextEditingController(), payName = TextEditingController();
  bool busy = false;

  @override
  void initState() {
    super.initState();
    if (widget.place != null) _loadPlace(widget.place!);
    final me = ref.read(authProvider).user;
    payName.text = '${me?['alias'] ?? me?['name'] ?? ''}';
  }

  Future<void> _loadPlace(String slug) async {
    final p = await ref.api.get('/tours/places/$slug') as Map;
    if (!mounted) return;
    setState(() { place = p; dest = lx(p['name']); if (widget.days == null) end = start.add(Duration(days: (p['days'] as int) - 1)); });
  }

  int get days => end.difference(start).inDays + 1;
  static const _x = {'SAVER': .75, 'STANDARD': 1.0, 'COMFORT': 1.6};
  num get estimate => cost ?? (place == null ? 0 : ((num0(place!['costFrom']) * _x[tier]! * days / num0(place!['days'])) / 100).round() * 100);

  Future<void> _pickDest() async {
    final list = await ref.api.get('/tours/places') as List;
    if (!mounted) return;
    final r = await sheet<Object>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Destination', 'গন্তব্য'), (ty) => ty.titleM), gap12,
          ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .55), child: ListView(shrinkWrap: true, children: [
            for (final p in list) RowTile(lx(p['name']), sub: lx(p['district']), icon: LucideIcons.mapPin, onTap: () => Navigator.pop(c, p)),
          ])),
          gap8,
          Btn(t('Somewhere else…', 'অন্য কোথাও…'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, 'other')),
        ]));
    if (r is Map) {
      setState(() { place = null; cost = null; });
      await _loadPlace(r['slug']);
    } else if (r == 'other' && mounted) {
      final s = await askText(context, t('Destination', 'গন্তব্য'), t('Where are you going?', 'কোথায় যাচ্ছেন?'));
      if (s != null && s.trim().isNotEmpty) setState(() { place = null; dest = s.trim(); });
    }
  }

  Future<void> _pickDates() async {
    final r = await showDateRangePicker(context: context, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 730)), initialDateRange: DateTimeRange(start: start, end: end));
    if (r != null) setState(() { start = r.start; end = r.end.difference(r.start).inDays > 29 ? r.start.add(const Duration(days: 29)) : r.end; });
  }

  Future<void> _pickPeople() async {
    Map? friendsData;
    try { friendsData = await ref.api.get('/friends') as Map; } catch (_) {}
    if (!mounted) return;
    final friends = (friendsData?['friends'] as List?) ?? const [];
    await sheet(context, (c) => StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Who is going?', 'কারা যাচ্ছেন?'), (ty) => ty.titleM), gap4,
          Tx(t('Friends get the plan in their app. Others can be added by name.', 'বন্ধুরা অ্যাপে প্ল্যান দেখবেন। অন্যদের নাম লিখে যোগ করুন।'), (ty) => ty.caption, color: c.ds.text2), gap12,
          ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .45), child: ListView(shrinkWrap: true, children: [
            for (final f in friends)
              RowTile('${f['name']}', icon: LucideIcons.user, trail: CheckDot(members.any((m) => m['userId'] == f['id'])), onTap: () {
                set(() => members.any((m) => m['userId'] == f['id']) ? members.removeWhere((m) => m['userId'] == f['id']) : members.add({'name': f['name'], 'userId': f['id']}));
                setState(() {});
              }),
            for (final m in members.where((m) => m['userId'] == null))
              RowTile('${m['name']}', icon: LucideIcons.userRound, trail: const Icon(LucideIcons.x, size: 18), onTap: () { set(() => members.remove(m)); setState(() {}); }),
          ])),
          gap8,
          Btn(t('Add by name', 'নাম দিয়ে যোগ করুন'), kind: BtnKind.secondary, icon: LucideIcons.userPlus, onTap: () async {
            final s = await askText(c, t('Add a person', 'একজন যোগ করুন'), t('Name', 'নাম'));
            if (s != null && s.trim().isNotEmpty) { set(() => members.add({'name': s.trim()})); setState(() {}); }
          }),
          gap8, Btn(t('Done', 'হয়ে গেছে'), onTap: () => Navigator.pop(c)),
        ])));
  }

  Future<void> _create() async {
    if (dest.isEmpty) { toast(context, t('Choose a destination', 'গন্তব্য বেছে নিন')); return; }
    setState(() => busy = true);
    Map? r;
    final wait = Future<void>.delayed(const Duration(milliseconds: 2600));
    await attempt(context, () async => r = await ref.api.post('/tours', {
        'destination': dest, 'placeSlug': place?['slug'], 'startDate': ymd(start), 'endDate': ymd(end), 'tier': tier, 'perPersonCost': estimate,
        'transport': transport, 'fundOn': fundOn, 'fundMonthly': fundOn ? monthly : null, 'prefs': prefs.toList(),
        'payNumber': payNumber.text.trim(), 'payName': payName.text.trim(), 'members': members,
      }) as Map);
    if (r != null) await wait;
    if (!mounted) return;
    setState(() => busy = false);
    if (r != null) { reloadTours(ref); context.pushReplacement('/trips/${r!['id']}'); }
  }

  @override
  Widget build(BuildContext context) => TourTheme(Builder(builder: (context) {
        final ds = context.ds;
        // Figma TL: a full green "AI is building your roadmap" screen while the tour is made.
        if (busy) {
          return Scaffold(backgroundColor: _green, body: TourBuilding(sub: '$dest · ${t('${n(end.difference(start).inDays + 1)} days', '${n(end.difference(start).inDays + 1)} দিন')} · ${_people(members.length + 1)} · ${t('budget', 'বাজেট')} ${taka(estimate)}'));
        }
        Widget white(Widget child, {VoidCallback? onTap}) => GestureDetector(onTap: onTap, child: Container(width: double.infinity, padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(18)), child: child));
        Widget lbl(String s) => Tx(s, (ty) => ty.caption, color: ds.text2);
        final prefList = [('sea', t('By the sea', 'সমুদ্রের পাশে')), ('halal', t('Halal food', 'হালাল খাবার')), ('prayer', t('Prayer place', 'নামাজের জায়গা')), ('kids', t('Child friendly', 'শিশু-বান্ধব')), ('lesswalk', t('Less walking', 'কম হাঁটা'))];
        final names = [t('Me', 'আমি'), ...members.map((m) => '${m['name']}')];
        if (step == 2) {
          return Screen(back: true, onBack: () => setState(() => step = 1), title: t('New tour', 'নতুন ট্যুর'), children: [
            Tx(t('Step 2/2 · Where members send money', 'ধাপ ২/২ · সদস্যরা টাকা কোথায় পাঠাবেন'), (ty) => ty.caption, color: ds.text2),
            Field(t('bKash / Nagad number (yours)', 'বিকাশ / নগদ নম্বর (আপনার)'), payNumber, kb: TextInputType.phone, hint: '01XXXXXXXXX'),
            Field(t('Name on the account', 'অ্যাকাউন্টের নাম'), payName),
            const _MoneyNote('টাকা অ্যাপের বাইরে আপনার নম্বরে আসবে। সদস্যরা TrxID দেবেন, আপনি বা অ্যাডমিন Paid মার্ক করবেন। কার্ড নম্বর কখনো চাওয়া হয় না।'),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(dest, (ty) => ty.titleM),
              Tx('${n(days)} ${t('days', 'দিন')} · ${_people(names.length)} · ${t('per person', 'জনপ্রতি')} ${taka(estimate)}', (ty) => ty.caption, color: ds.text2),
            ])),
          ], bottom: [Btn(t('Create the tour', 'ট্যুর তৈরি করুন'), icon: LucideIcons.sparkles, busy: busy, onTap: _create)]);
        }
        return Screen(back: true, title: t('New tour', 'নতুন ট্যুর'), children: [
          Tx(t('Step 1/2 · The basics — AI arranges the rest', 'ধাপ ১/২ · মৌলিক তথ্য — বাকিটা AI সাজাবে'), (ty) => ty.caption, color: ds.text2),
          Container(padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(26)), child: Column(children: [
            white(onTap: _pickDest, Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              lbl(t('Destination', 'গন্তব্য')), gap4,
              Row(children: [Icon(LucideIcons.mapPin, size: 18, color: ds.text), gap8, Expanded(child: Tx(dest.isEmpty ? t('Choose a place', 'জায়গা বেছে নিন') : place == null ? dest : '$dest, ${lx(place!['district'])}', (ty) => ty.titleS, color: dest.isEmpty ? ds.disabled : null))]),
            ])), gap8,
            white(onTap: _pickDates, Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              lbl(t('Dates & length', 'তারিখ ও সময়কাল')), gap4,
              Row(children: [Icon(LucideIcons.calendar, size: 18, color: ds.text), gap8, Expanded(child: Tx('${_dm(ymd(start))} – ${_dm(ymd(end))} (${n(days)} ${t('days', 'দিন')})', (ty) => ty.titleS))]),
            ])), gap8,
            white(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: lbl(t('Budget (per person)', 'বাজেট (জনপ্রতি)'))), GestureDetector(onTap: () async {
                final s = await askText(context, t('Budget per person', 'জনপ্রতি বাজেট'), t('Amount', 'টাকা'), number: true, initial: '${estimate.round()}');
                if (s != null && num.tryParse(s) != null) setState(() => cost = num.parse(s));
              }, child: Tx(taka(estimate), (ty) => ty.label))]),
              gap8,
              Row(children: [
                for (final (k, icon, l) in [('SAVER', LucideIcons.wallet, t('Saver', 'সাশ্রয়ী')), ('STANDARD', LucideIcons.star, t('Standard', 'স্ট্যান্ডার্ড')), ('COMFORT', LucideIcons.sparkles, t('Comfort', 'আরাম'))]) ...[
                  if (k != 'SAVER') const SizedBox(width: 6),
                  Expanded(child: GestureDetector(onTap: () => setState(() { tier = k; cost = null; }), child: Container(height: 40, decoration: BoxDecoration(color: tier == k ? _green : ds.muted, borderRadius: BorderRadius.circular(14)),
                      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, size: 14, color: tier == k ? _lime : ds.text2), const SizedBox(width: 4), Flexible(child: Text(l, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.ty.caption.c(tier == k ? Colors.white : ds.text2)))])))),
                ],
              ]),
            ])),
          ])),
          Box(onTap: _pickPeople, child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Who is going', 'কারা যাচ্ছেন'), (ty) => ty.titleS),
              Tx('${_people(names.length)}${members.any((m) => m['userId'] != null) ? t(' · friends', ' · বন্ধুরা') : ''}', (ty) => ty.caption, color: ds.text2),
            ])),
            SizedBox(width: 28.0 * (names.length.clamp(1, 4)) + 14, height: 36, child: Stack(children: [
              for (final (i, s) in names.take(4).indexed) Positioned(left: i * 24.0, child: Container(padding: const EdgeInsets.all(2), decoration: BoxDecoration(color: ds.surface, shape: BoxShape.circle), child: _Ava(s, i, size: 32))),
              if (names.length > 4) Positioned(left: 4 * 24.0, child: Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: _green, shape: BoxShape.circle, border: Border.all(color: ds.surface, width: 2)), child: Text('+${n(names.length - 4)}', style: context.ty.caption.c(_lime)))),
            ])),
          ])),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            lbl(t('Transport', 'যাতায়াত')), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final (k, icon) in [('BUS', LucideIcons.busFront), ('TRAIN', LucideIcons.trainFront), ('PLANE', LucideIcons.plane), ('OWN', LucideIcons.car)])
                GestureDetector(onTap: () => setState(() => transport = k), child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), decoration: BoxDecoration(color: transport == k ? _green : ds.surface, borderRadius: BorderRadius.circular(20)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 15, color: transport == k ? Colors.white : ds.text), const SizedBox(width: 6), Text(_transport(k), style: context.ty.caption.c(transport == k ? Colors.white : ds.text))]))),
            ]),
          ]),
          Box(child: Row(children: [
            Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(LucideIcons.piggyBank, size: 20, color: ds.text)), gap12,
            Expanded(child: GestureDetector(onTap: !fundOn ? null : () async {
              final s = await askText(context, t('Monthly saving per person', 'জনপ্রতি মাসিক সঞ্চয়'), t('Amount', 'টাকা'), number: true, initial: '${monthly.round()}');
              if (s != null && num.tryParse(s) != null) setState(() => monthly = num.parse(s));
            }, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('Turn on group saving', 'দলীয় সঞ্চয় চালু করুন'), (ty) => ty.titleS),
              Tx(t('Each person saves ${taka(monthly)} a month', 'প্রতি মাসে জনপ্রতি ${taka(monthly)} করে জমবে'), (ty) => ty.caption, color: ds.text2),
            ]))),
            Sw(fundOn, onChanged: (v) => setState(() => fundOn = v)),
          ])),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            lbl(t('Special wishes (AI remembers)', 'বিশেষ পছন্দ (AI মনে রাখবে)')), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final (k, l) in prefList)
                GestureDetector(onTap: () => setState(() => prefs.contains(k) ? prefs.remove(k) : prefs.add(k)), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(color: prefs.contains(k) ? ds.primarySoft : ds.surface, borderRadius: BorderRadius.circular(20)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [if (prefs.contains(k)) ...[Icon(LucideIcons.check, size: 14, color: ds.text), const SizedBox(width: 4)], Text(l, style: context.ty.caption.c(ds.text))]))),
            ]),
          ]),
        ], bottom: [Btn(t('Build the roadmap with AI', 'AI দিয়ে রোডম্যাপ বানান'), icon: LucideIcons.sparkles, onTap: () {
          if (dest.isEmpty) { toast(context, t('Choose a destination', 'গন্তব্য বেছে নিন')); return; }
          fundOn ? setState(() => step = 2) : _create();
        })]);
      }));
}

// ---------------------------------------------------------------- 80 Map

/// OpenStreetMap tiles kept in the phone's image cache once seen, so an open trip's map still shows offline (D.9).
class _CachedTiles extends TileProvider {
  _CachedTiles() : super(headers: {'User-Agent': 'app.dayscore'});
  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) => CachedNetworkImageProvider(getTileUrl(coordinates, options), headers: headers);
}

class TourMapScreen extends ConsumerStatefulWidget {
  const TourMapScreen({super.key});
  @override
  ConsumerState<TourMapScreen> createState() => _TourMapState();
}

class _TourMapState extends ConsumerState<TourMapScreen> {
  String tag = 'all';
  int sort = 0;
  String? selected;
  final map = MapController();

  @override
  Widget build(BuildContext context) => TourTheme(_NavPage(index: 3, child: Builder(builder: (context) {
        final ds = context.ds;
        final cats = [('all', LucideIcons.layoutGrid, t('All', 'সব')), ('beach', LucideIcons.waves, t('Sea', 'সমুদ্র')), ('hill', LucideIcons.mountain, t('Hills', 'পাহাড়')),
          ('tea', LucideIcons.leaf, t('Tea', 'চা-বাগান')), ('forest', LucideIcons.treePine, t('Forest', 'বন')), ('water', LucideIcons.sailboat, t('Lakes', 'নদী-হ্রদ')), ('heritage', LucideIcons.landmark, t('Heritage', 'ঐতিহ্য'))];
        return Load('/tours/places${tag == 'all' ? '' : '?tag=$tag'}', bare: true, (rows) {
          final list = [...rows as List];
          if (sort == 1) list.sort((a, b) => num0(a['costFrom']).compareTo(num0(b['costFrom'])));
          if (sort == 2) list.sort((a, b) => num0(a['days']).compareTo(num0(b['days'])));
          if (sort == 3) list.sort((a, b) => (b['saved'] == true ? 1 : 0).compareTo(a['saved'] == true ? 1 : 0));
          final pts = [for (final p in list) LatLng(num0(p['lat']).toDouble(), num0(p['lng']).toDouble())];
          final sel = list.where((p) => p['slug'] == selected).firstOrNull ?? list.firstOrNull;
          return Stack(children: [
            Positioned.fill(bottom: MediaQuery.sizeOf(context).height * .42, child: FlutterMap(
              mapController: map,
              options: MapOptions(
                initialCenter: const LatLng(23.4, 90.6), initialZoom: 6.4,
                initialCameraFit: pts.length > 1 ? CameraFit.coordinates(coordinates: pts, padding: const EdgeInsets.fromLTRB(40, 150, 40, 60)) : null,
                interactionOptions: const InteractionOptions(flags: InteractiveFlag.drag | InteractiveFlag.pinchZoom | InteractiveFlag.doubleTapZoom),
              ),
              children: [
                TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'app.dayscore', tileProvider: _CachedTiles(), maxZoom: 18),
                MarkerLayer(markers: [
                  for (final p in list)
                    if (p == sel)
                      Marker(point: LatLng(num0(p['lat']).toDouble(), num0(p['lng']).toDouble()), width: 170, height: 96, alignment: Alignment.topCenter, child: Column(children: [
                        Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(14)),
                            child: Text('${lx(p['name'])} · ${_short(num0(p['costFrom']))}', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.ty.caption.c(Colors.white))),
                        const SizedBox(height: 4),
                        Container(width: 48, height: 48, decoration: BoxDecoration(color: _lime, shape: BoxShape.circle, border: Border.all(color: _green, width: 3)), child: const Icon(LucideIcons.waves, color: _onLime, size: 22)),
                      ]))
                    else
                      Marker(point: LatLng(num0(p['lat']).toDouble(), num0(p['lng']).toDouble()), width: 38, height: 38, child: GestureDetector(onTap: () => setState(() => selected = p['slug']),
                          child: Container(decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle, border: Border.all(color: _green, width: 2)), child: const Icon(LucideIcons.mapPin, size: 18, color: _green)))),
                ]),
                const RichAttributionWidget(attributions: [TextSourceAttribution('OpenStreetMap contributors')]),
              ],
            )),
            SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Column(children: [
              Container(height: 56, padding: const EdgeInsets.symmetric(horizontal: 6), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), boxShadow: ds.raisedShadow), child: Row(children: [
                CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.muted, onTap: () => context.go('/trips')), gap12,
                Expanded(child: Tx(sel == null ? t('Places', 'জায়গা') : t('Around ${lx(sel['name'])}', '${lx(sel['name'])}ের আশেপাশে'), (ty) => ty.bodyM, max: 1)),
                Container(width: 44, height: 44, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: const Icon(LucideIcons.funnel, size: 18, color: _onLime)),
              ])),
              gap12,
              SizedBox(height: 36, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: cats.length, separatorBuilder: (_, _) => gap8, itemBuilder: (_, i) {
                final (k, icon, l) = cats[i];
                final on = tag == k;
                return GestureDetector(onTap: () => setState(() { tag = k; selected = null; }), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12), decoration: BoxDecoration(color: on ? _green : ds.surface, borderRadius: BorderRadius.circular(18), boxShadow: ds.cardShadow),
                    child: Row(children: [Icon(icon, size: 14, color: on ? Colors.white : ds.text), const SizedBox(width: 6), Text(l, style: context.ty.caption.c(on ? Colors.white : ds.text))])));
              })),
            ]))),
            Positioned(left: 0, right: 0, bottom: 0, height: MediaQuery.sizeOf(context).height * .44, child: Container(
              decoration: BoxDecoration(color: ds.canvas, borderRadius: const BorderRadius.vertical(top: Radius.circular(28))),
              child: ListView(padding: const EdgeInsets.fromLTRB(16, 10, 16, 110), children: [
                Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: ds.track, borderRadius: BorderRadius.circular(2)))), gap12,
                Row(children: [Expanded(child: Tx(t('Best places near you', 'কাছের সেরা জায়গা'), (ty) => ty.titleL)), Tx(t('${n(list.length)} places', '${n(list.length)}টি জায়গা'), (ty) => ty.caption, color: ds.text2)]),
                gap12,
                Wrap(spacing: 8, children: [
                  for (final (i, l) in [t('Popular', 'জনপ্রিয়'), t('Saver', 'সাশ্রয়ী'), t('Short trips', 'কম দিনে'), t('Saved', 'সেভ করা')].indexed)
                    GestureDetector(onTap: () => setState(() => sort = i), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: sort == i ? _lime : ds.surface, borderRadius: BorderRadius.circular(16)),
                        child: Text(l, style: context.ty.caption.c(sort == i ? _onLime : ds.text2)))),
                ]),
                gap12,
                if (list.isEmpty) TourEmpty(t('Nothing found', 'কিছু পাওয়া যায়নি'), t('No places near here for this filter. Clear the filter or ask the AI.', 'এই ফিল্টারে কাছাকাছি কিছু নেই। ফিল্টার মুছুন বা AI-কে জিজ্ঞেস করুন।'), mood: 'worried',
                    action: t('Clear filter', 'ফিল্টার মুছুন'), actionIcon: LucideIcons.funnel, onAction: () => setState(() => tag = 'all'), second: t('Ask the AI', 'AI-কে জিজ্ঞেস করুন'), onSecond: () => context.push('/trips/ai'))
                else SizedBox(height: 236, child: ListView.separated(scrollDirection: Axis.horizontal, itemCount: list.length, separatorBuilder: (_, _) => gap12,
                    itemBuilder: (_, i) => SizedBox(width: 176, child: _PlaceCard(list[i], key: ValueKey(list[i]['slug']))))),
              ]),
            )),
          ]);
        });
      })));
}

// ---------------------------------------------------------------- 81 Trip detail

class TourScreen extends ConsumerStatefulWidget {
  const TourScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<TourScreen> createState() => _TourScreenState();
}

class _TourScreenState extends ConsumerState<TourScreen> {
  int day = 0;

  @override
  Widget build(BuildContext context) => TourTheme(Builder(builder: (context) => Load('/tours/${widget.id}', (x) {
        final ds = context.ds;
        final roadmap = x['roadmap'] as List;
        final d = roadmap.isEmpty ? null : roadmap[day.clamp(0, roadmap.length - 1)] as Map;
        final admin = (x['me'] as Map)['admin'] == true;
        final status = x['status'] as String;
        return Scaffold(backgroundColor: ds.canvas, body: Stack(children: [
          _PlaceImg(x['image'], h: 300, w: double.infinity, radius: 0),
          ListView(padding: EdgeInsets.zero, children: [
            const SizedBox(height: 210),
            Container(margin: const EdgeInsets.symmetric(horizontal: 16), padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), boxShadow: ds.cardShadow), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Tx(x['title'], (ty) => ty.titleL.copyWith(fontSize: 24))),
                if (status == 'CONFIRMED') _LimePill(t('Confirmed', 'নিশ্চিত'), icon: LucideIcons.check)
                else if (status == 'DONE') _LimePill(t('Done', 'শেষ'), bg: ds.muted, fg: ds.text)
                else _LimePill(t('Planning', 'পরিকল্পনা'), bg: ds.primarySoft, fg: ds.text),
              ]),
              Tx('${_range(x)} · ${_people((x['members'] as List).length)} · ${_transport(x['transport'])}', (ty) => ty.caption, color: ds.text2), gap16,
              Row(children: [
                for (final (i, (v, l)) in [(t('${n(x['days'])} days', '${n(x['days'])} দিন'), t('Length', 'সময়')), (taka(x['perPersonCost']).replaceAll(' ', ''), t('Per person', 'জনপ্রতি')), (t('${n(x['spots'])} spots', '${n(x['spots'])}টা স্পট'), t('Spots', 'স্পট'))].indexed) ...[
                  if (i > 0) gap8,
                  Expanded(child: Container(padding: const EdgeInsets.symmetric(vertical: 12), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(16)),
                      child: Column(children: [FittedBox(child: Text(v, style: context.ty.titleL.c(ds.text))), Tx(l, (ty) => ty.caption, color: ds.text2)]))),
                ],
              ]),
            ])),
            Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 0), child: Row(children: [
              for (final (i, (icon, l, path)) in [
                (LucideIcons.wallet, t('Fund', 'চাঁদা'), admin ? 'fund' : 'mine'), (LucideIcons.split, t('Split', 'খরচ ভাগ'), 'split'),
                (LucideIcons.backpack, t('Packing', 'প্যাকিং'), ''), (LucideIcons.users, t('People', 'সদস্য'), 'people'),
              ].indexed) ...[
                if (i > 0) gap8,
                Expanded(child: Box(pad: const EdgeInsets.symmetric(vertical: 12), radius: 16, onTap: () => path.isEmpty ? _packing(x) : path == 'people' ? tourMembersSheet(context, ref, widget.id) : context.push('/trips/${widget.id}/$path'),
                    child: Column(children: [Icon(icon, size: 20, color: ds.text), gap4, Tx(l, (ty) => ty.caption, max: 1)]))),
              ],
            ])),
            if (roadmap.isNotEmpty) ...[
              gap16,
              SizedBox(height: 44, child: ListView.separated(padding: const EdgeInsets.symmetric(horizontal: 16), scrollDirection: Axis.horizontal, itemCount: roadmap.length, separatorBuilder: (_, _) => gap8, itemBuilder: (_, i) =>
                  GestureDetector(onTap: () => setState(() => day = i), child: Container(width: 84, alignment: Alignment.center, decoration: BoxDecoration(color: i == day ? _green : ds.surface, borderRadius: BorderRadius.circular(22)),
                      child: Text(t('Day ${n(i + 1)}', 'দিন ${n(i + 1)}'), style: context.ty.label.c(i == day ? Colors.white : ds.text2)))))),
              gap16,
              Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Column(children: [
                if ((d!['items'] as List).isEmpty) Tx(t('Nothing planned for this day yet.', 'এই দিনের জন্য এখনো কিছু নেই।'), (ty) => ty.bodyS, color: ds.text2),
                for (final s in d['items'] as List) _Stop(s, x),
              ])),
            ],
            if (admin) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Btn(t('Add a stop', 'একটা স্টপ যোগ করুন'), kind: BtnKind.secondary, icon: LucideIcons.plus, onTap: () => _addStop(x, day))),
            const SizedBox(height: 40),
          ]),
          SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 44, bg: Colors.white, onTap: () => context.canPop() ? context.pop() : context.go('/trips')),
            const Spacer(),
            CircleBtn(LucideIcons.ellipsis, size: 44, bg: Colors.white, onTap: () => _more(x)), gap8,
            CircleBtn(LucideIcons.share2, size: 44, bg: Colors.white, onTap: () => SharePlus.instance.share(ShareParams(text: _shareText(x)))),
          ]))),
        ]));
      })));

  Future<void> _save(Map body) async {
    final ok = await attempt(context, () => ref.api.patch('/tours/${widget.id}', body));
    reloadTours(ref, widget.id);
    if (ok && body['status'] == 'DONE' && mounted) {
      final x = await ref.api.get('/tours/${widget.id}') as Map;
      if (mounted) await tourFinished(context, ref, x);
    }
  }

  Future<void> _addStop(Map x, int day) async {
    final s = await askText(context, t('Add a stop', 'একটা স্টপ যোগ করুন'), t('What and where', 'কী এবং কোথায়'));
    if (s == null || s.trim().isEmpty || !mounted) return;
    final time = await pickTime(context, '10:00') ?? '10:00';
    final rm = [for (final d in x['roadmap'] as List) {...d as Map, 'items': [...d['items'] as List]}];
    (rm[day]['items'] as List).add({'title': {'en': s.trim(), 'bn': s.trim()}, 'kind': 'SEE', 'time': time});
    (rm[day]['items'] as List).sort((a, b) => '${a['time']}'.compareTo('${b['time']}'));
    await _save({'roadmap': rm});
  }

  /// TS04 trip options.
  Future<void> _more(Map x) async {
    final me = x['me'] as Map;
    final admin = me['admin'] == true;
    final members = x['members'] as List;
    final adminNames = members.where((m) => m['role'] != 'MEMBER').map((m) => m['name']).join(', ');
    Widget row(BuildContext c, IconData ic, String title, String sub, String v, {bool red = false}) => InkWell(onTap: () => Navigator.pop(c, v), child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
          Container(width: 40, height: 40, decoration: BoxDecoration(color: red ? const Color(0xFFFCEBEB) : c.ds.muted, borderRadius: BorderRadius.circular(12)), child: Icon(ic, size: 18, color: red ? _red : c.ds.text)), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(title, (ty) => ty.label, color: red ? _red : null), Tx(sub, (ty) => ty.caption, color: c.ds.text2)])),
          if (!red) Icon(LucideIcons.chevronRight, size: 18, color: c.ds.disabled),
        ])));
    final r = await sheet<String>(context, (c) => TourTheme(Builder(builder: (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SheetHeader(t('Tour options', 'ট্যুরের অপশন')),
          if (admin) row(c, LucideIcons.pencil, t('Edit the tour', 'ট্যুর এডিট করুন'), t('Name, dates, budget, status', 'নাম, তারিখ, বাজেট, অবস্থা বদলান'), 'edit'),
          row(c, LucideIcons.users, t('Members & roles', 'সদস্য ও ভূমিকা'), t('${n(members.length)} people · admins: $adminNames', '${n(members.length)} জন · অ্যাডমিন: $adminNames'), 'people'),
          row(c, LucideIcons.share2, t('Share the roadmap', 'রোডম্যাপ শেয়ার'), t('As text to any app', 'যেকোনো অ্যাপে লেখা হিসেবে'), 'share'),
          row(c, LucideIcons.wifiOff, t('Save offline', 'অফলাইন সেভ'), t('See the roadmap and fund without internet', 'নেট ছাড়াও রোডম্যাপ ও হিসাব দেখুন'), 'offline'),
          Divider(height: 16, color: c.ds.border),
          row(c, LucideIcons.logOut, t('Leave the tour', 'ট্যুর থেকে বের হন'), me['role'] == 'LEADER' ? t('Hand over to someone first', 'আগে কাউকে দায়িত্ব দিতে হবে') : t('A refund of what you paid needs an admin', 'চাঁদা ফেরতের জন্য অ্যাডমিনের অনুমোদন লাগবে'), 'leave', red: true),
          if (me['role'] == 'LEADER') row(c, LucideIcons.trash2, t('Delete the tour', 'ট্যুর মুছুন'), t('For everyone, with the fund records', 'সবার জন্য, চাঁদার হিসাবসহ'), 'delete', red: true),
        ]))));
    if (!mounted || r == null) return;
    switch (r) {
      case 'edit': return _edit(x);
      case 'people': return tourMembersSheet(context, ref, widget.id);
      case 'share': await SharePlus.instance.share(ShareParams(text: _shareText(x))); return;
      case 'offline':
        final ok = await attempt(context, () async { for (final p in ['/tours/${widget.id}', '/tours/${widget.id}/fund', '/tours/${widget.id}/split', '/tours/home']) { await ref.api.get(p); } });
        if (ok && mounted) toast(context, t('Saved. You can open this tour offline. The map shows the parts you have viewed.', 'সেভ হয়েছে। নেট ছাড়াও এই ট্যুর খুলতে পারবেন। ম্যাপে আগে দেখা অংশ দেখা যাবে।'), kind: ToastKind.success);
        return;
      case 'leave': return leaveTour(context, ref, x);
      case 'delete':
        if (await confirm(context, t('Delete this tour?', 'ট্যুরটি মুছবেন?'), t('The plan, fund records and photos go for everyone.', 'প্ল্যান, চাঁদার হিসাব আর ছবি সবার জন্য মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true) && mounted) {
          await ref.api.delete('/tours/${widget.id}');
          reloadTours(ref);
          if (mounted) context.go('/trips');
        }
    }
  }

  String _shareText(Map x) => '${x['title']} · ${_range(x)}\n${(x['roadmap'] as List).map((d) => '${t('Day', 'দিন')} ${n(d['day'])}: ${(d['items'] as List).map((s) => lx(s['title'])).join(', ')}').join('\n')}';

  Future<void> _edit(Map x) async {
    final r = await sheet<String>(context, (c) => TourTheme(Column(mainAxisSize: MainAxisSize.min, children: [
          SheetHeader(t('Edit the tour', 'ট্যুর এডিট করুন')),
          RowTile(t('Name', 'নাম'), sub: '${x['title']}', icon: LucideIcons.pencil, onTap: () => Navigator.pop(c, 'name')),
          RowTile(t('Dates', 'তারিখ'), sub: _range(x), icon: LucideIcons.calendar, onTap: () => Navigator.pop(c, 'dates')),
          RowTile(t('Budget per person', 'জনপ্রতি বাজেট'), sub: taka(x['perPersonCost']), icon: LucideIcons.wallet, onTap: () => Navigator.pop(c, 'budget')),
          RowTile(t('Payment number', 'পেমেন্ট নম্বর'), sub: '${x['payNumber'] ?? '—'}', icon: LucideIcons.smartphone, onTap: () => Navigator.pop(c, 'pay')),
          if (x['status'] != 'CONFIRMED') RowTile(t('Mark as confirmed', 'নিশ্চিত হিসেবে মার্ক করুন'), icon: LucideIcons.circleCheck, onTap: () => Navigator.pop(c, 'CONFIRMED')),
          if (x['status'] != 'DONE') RowTile(t('Mark as finished', 'শেষ হিসেবে মার্ক করুন'), icon: LucideIcons.flag, onTap: () => Navigator.pop(c, 'DONE')),
        ])));
    if (!mounted || r == null) return;
    if (r == 'CONFIRMED' || r == 'DONE') return _save({'status': r});
    if (r == 'name') {
      final s = await askText(context, t('Name', 'নাম'), t('Tour name', 'ট্যুরের নাম'), initial: '${x['title']}');
      if (s != null && s.trim().isNotEmpty) await _save({'title': s.trim()});
      return;
    }
    if (r == 'budget') {
      final s = await askText(context, t('Budget per person', 'জনপ্রতি বাজেট'), '৳', initial: '${x['perPersonCost'] ?? ''}');
      final v = num.tryParse(s?.trim() ?? '');
      if (v != null) await _save({'perPersonCost': v});
      return;
    }
    if (r == 'dates') {
      final d = await showDateRangePicker(context: context, firstDate: DateTime.now().subtract(const Duration(days: 365)), lastDate: DateTime.now().add(const Duration(days: 730)),
          initialDateRange: DateTimeRange(start: _day(x['startDate']), end: _day(x['endDate'])));
      if (d != null) await _save({'startDate': ymd(d.start), 'endDate': ymd(d.end)});
    }
    if (r == 'pay') {
      if (!mounted) return;
      final s = await askText(context, t('Payment number', 'পেমেন্ট নম্বর'), t('bKash / Nagad number', 'বিকাশ / নগদ নম্বর'), initial: '${x['payNumber'] ?? ''}');
      if (s != null) await _save({'payNumber': s.trim()});
    }
  }

  Future<void> _packing(Map x) async {
    final list = [for (final p in x['packing'] as List) {...p as Map}];
    await sheet(context, (c) => TourTheme(StatefulBuilder(builder: (c, set) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Tx(t('Packing list', 'প্যাকিং তালিকা'), (ty) => ty.titleM),
          Tx(t('${n(list.where((p) => p['done'] == true).length)} of ${n(list.length)} packed', '${n(list.length)}টির মধ্যে ${n(list.where((p) => p['done'] == true).length)}টি গোছানো'), (ty) => ty.caption, color: c.ds.text2), gap12,
          ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .5), child: ListView(shrinkWrap: true, children: [
            for (final p in list) RowTile(lx(p['title']), trail: CheckDot(p['done'] == true, square: true), onTap: () { set(() => p['done'] = p['done'] != true); ref.api.patch('/tours/${widget.id}', {'packing': list}).ignore(); }),
          ])),
          gap8,
          Btn(t('Add an item', 'একটা জিনিস যোগ করুন'), kind: BtnKind.secondary, icon: LucideIcons.plus, onTap: () async {
            final s = await askText(c, t('Add an item', 'একটা জিনিস যোগ করুন'), t('Item', 'জিনিস'));
            if (s != null && s.trim().isNotEmpty) { set(() => list.add({'title': {'en': s.trim(), 'bn': s.trim()}, 'group': 'EXTRA', 'done': false})); ref.api.patch('/tours/${widget.id}', {'packing': list}).ignore(); }
          }),
        ]))));
    reloadTours(ref, widget.id);
  }
}

class _Stop extends StatelessWidget {
  const _Stop(this.s, this.tour);
  final Map s, tour;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final time = '${s['time']}';
    final h = int.tryParse(time.split(':').first) ?? 12;
    final part = h < 5 ? t('night', 'রাত') : h < 12 ? t('morning', 'সকাল') : h < 15 ? t('noon', 'দুপুর') : h < 18 ? t('afternoon', 'বিকেল') : h < 20 ? t('evening', 'সন্ধ্যা') : t('night', 'রাত');
    final icon = switch (s['kind']) { 'MOVE' => LucideIcons.busFront, 'STAY' => LucideIcons.bedDouble, 'FOOD' => LucideIcons.utensils, 'PRAY' => LucideIcons.moon, _ => LucideIcons.waves };
    final move = s['kind'] == 'MOVE';
    final sub = lx(s['sub']);
    final hhmm = clock(time).split(' ').first;
    return Padding(padding: const EdgeInsets.only(bottom: 12), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SizedBox(width: 52, child: Padding(padding: const EdgeInsets.only(top: 14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(hhmm, (ty) => ty.caption), Tx(part, (ty) => ty.caption.copyWith(fontSize: 11), color: ds.disabled)]))),
      Expanded(child: move
          ? Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(20)), child: Row(children: [
              Container(width: 40, height: 40, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: Icon(icon, size: 18, color: _onLime)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(s['title']), (ty) => ty.titleS, color: Colors.white),
                Tx([_transport(tour['transport']), if (sub.isNotEmpty) sub].join(' · '), (ty) => ty.caption, color: Colors.white.withValues(alpha: .75)),
              ])),
            ]))
          : Box(pad: const EdgeInsets.all(12), child: Row(children: [
              Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(14)), child: Icon(icon, size: 20, color: ds.text)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(s['title']), (ty) => ty.titleS),
                if (sub.isNotEmpty) Tx(sub, (ty) => ty.caption, color: ds.text2),
              ])),
              Icon(LucideIcons.chevronRight, size: 18, color: ds.disabled),
            ]))),
    ]));
  }
}

// ---------------------------------------------------------------- 82 Fund ledger (leader / admin)

String _method(String? m) => switch (m) { 'BKASH' => t('bKash', 'বিকাশ'), 'NAGAD' => t('Nagad', 'নগদ'), 'BANK' => t('bank', 'ব্যাংক'), _ => t('cash', 'ক্যাশ') };

class TourFundScreen extends ConsumerWidget {
  const TourFundScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => TourTheme(Builder(builder: (context) => Load('/tours/$id/fund', (f) {
        final ds = context.ds;
        final members = f['members'] as List;
        final pct = num0(f['target']) == 0 ? 0.0 : (num0(f['collected']) / num0(f['target'])).clamp(0, 1).toDouble();
        final unpaid = members.where((m) => num0(m['due']) > 0).toList();
        final admins = members.where((m) => m['role'] != 'MEMBER').map((m) => m['name']).join(', ');
        final pending = (f['contributions'] as List).where((c) => c['status'] == 'PENDING').toList();
        final admin = f['admin'] == true;
        final counts = (members.where((m) => m['status'] == 'PAID').length, members.where((m) => m['status'] == 'PARTIAL').length, members.where((m) => m['status'] == 'UNPAID').length);
        return Screen(back: true, title: t('Fund ledger', 'চাঁদার খাতা'), actionIcon: LucideIcons.ellipsis, onAction: () => context.push('/trips/$id/mine'), onRefresh: () async => reloadTours(ref, id), children: [
          Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(28)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('${f['title']} · group saving', '${f['title']} · দলীয় সঞ্চয়'), (ty) => ty.caption, color: Colors.white.withValues(alpha: .8)), gap8,
            Text(taka(f['collected']).replaceAll(' ', ''), style: context.ty.display.c(_lime).copyWith(fontSize: 40)), gap4,
            Tx(t('${n((pct * 100).round())}% of ${taka(f['target'])} · ${taka(f['perPerson'])} each', '${taka(f['target'])} লক্ষ্যের ${n((pct * 100).round())}% জমা · জনপ্রতি ${taka(f['perPerson'])}'), (ty) => ty.caption, color: Colors.white.withValues(alpha: .85)), gap12,
            Bar(pct, color: _lime, track: Colors.white.withValues(alpha: .2), h: 8), gap12,
            Wrap(spacing: 8, runSpacing: 8, children: [
              _LimePill(t('${n(unpaid.length)} left · ${taka(unpaid.fold<num>(0, (s, m) => s + num0(m['due'])))}', '${n(unpaid.length)} জন বাকি · ${taka(unpaid.fold<num>(0, (s, m) => s + num0(m['due'])))}'), icon: LucideIcons.clock, bg: Colors.white.withValues(alpha: .14), fg: Colors.white),
              if (admin) _LimePill(t('You are an admin', 'আপনি অ্যাডমিন'), icon: LucideIcons.users, bg: Colors.white.withValues(alpha: .14), fg: Colors.white),
            ]),
          ])),
          if (admin) Row(children: [
            Expanded(child: GestureDetector(onTap: () => context.push('/trips/$id/pay'), child: Container(height: 52, decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(26)),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Icon(LucideIcons.plus, size: 18, color: _onLime), gap8, Text(t('Add payment', 'পেমেন্ট যোগ করুন'), style: context.ty.button.c(_onLime))])))),
            gap12,
            Expanded(child: GestureDetector(onTap: () => tourRemindSheet(context, ref, f), child: Container(height: 52, decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(26)),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(LucideIcons.bell, size: 18, color: ds.text), gap8, Text(t('Remind', 'মনে করান'), style: context.ty.button.c(ds.text))])))),
          ]),
          _MoneyNote('টাকা অ্যাপের বাইরে নেওয়া হয়। শুধু ${n(members.where((m) => m['role'] != 'MEMBER').length)} জন অ্যাডমিন ($admins) Paid মার্ক করতে পারবেন — তার আগ পর্যন্ত Unpaid।'),
          if ((f['contributions'] as List).isEmpty && num0(f['collected']) == 0)
            TourEmpty(t('No one has paid yet', 'এখনো কেউ চাঁদা দেয়নি'), t('Payments show here once someone pays. Until an admin marks Paid, everyone shows Unpaid.', 'কেউ টাকা দিলে এখানে রেকর্ড করুন। অ্যাডমিন Paid মার্ক না করা পর্যন্ত সবাই Unpaid দেখাবে।'),
                icon: LucideIcons.wallet, action: admin ? t('Add members', 'সদস্য যোগ করুন') : null, actionIcon: LucideIcons.userPlus,
                onAction: () async { final x = await ref.api.get('/tours/$id') as Map; if (context.mounted) await tourInviteSheet(context, ref, x); },
                second: admin ? t('Add payment', 'পেমেন্ট যোগ করুন') : null, onSecond: () => context.push('/trips/$id/pay')),
          if (admin && pending.isNotEmpty) ...[
            Tx(t('To confirm (${n(pending.length)})', 'যাচাই বাকি (${n(pending.length)})'), (ty) => ty.titleM),
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: Column(children: [
              for (final c in pending) RowTile('${c['name']} · ${taka(c['amount'])}', sub: '${_method(c['method'])}${c['trxId'] != null ? ' · TrxID ${c['trxId']}' : ''}', icon: LucideIcons.hourglass,
                  trail: GestureDetector(onTap: () async {
                    if (await attempt(context, () => ref.api.post('/tours/$id/contributions/${c['id']}/confirm'))) reloadTours(ref, id);
                  }, child: _LimePill(t('Confirm', 'নিশ্চিত করুন'), icon: LucideIcons.check))),
            ])),
          ],
          Row(children: [
            Expanded(child: Tx(t('Members (${n(members.length)})', 'সদস্য (${n(members.length)})'), (ty) => ty.titleM)),
            Tx('${n(counts.$1)} Paid · ${n(counts.$2)} ${t('partial', 'আংশিক')} · ${n(counts.$3)} Unpaid', (ty) => ty.caption, color: ds.text2),
          ]),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: Column(children: [
            for (final (i, m) in members.indexed) ...[
              if (i > 0) Divider(height: 1, color: ds.border),
              _MemberRow(m, i, f, onPay: admin && num0(m['due']) > 0 ? () => context.push('/trips/$id/pay?member=${m['id']}') : null),
            ],
          ])),
        ]);
      })));
}

class _MemberRow extends StatelessWidget {
  const _MemberRow(this.m, this.i, this.f, {this.onPay});
  final Map m, f;
  final int i;
  final VoidCallback? onPay;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final last = (f['contributions'] as List).where((c) => c['memberId'] == m['id'] && c['status'] == 'CONFIRMED').firstOrNull;
    final status = m['status'];
    final pill = switch (status) {
      'PAID' => _LimePill('Paid', icon: LucideIcons.check, bg: ds.primarySoft, fg: ds.text),
      'PARTIAL' => _LimePill(t('partial', 'আংশিক'), bg: const Color(0xFFFFE9D9), fg: _orange),
      _ => _LimePill('Unpaid', bg: const Color(0xFFFCEBEB), fg: _red),
    };
    final sub = status == 'PAID'
        ? '${_method(last?['method'])} · ${last == null ? '' : relDay(DateTime.parse(last['paidAt']).toLocal())}'
        : status == 'PARTIAL' ? t('${taka(m['paid'])} paid · ${taka(m['due'])} left', '${taka(m['paid'])} দিয়েছেন · ${taka(m['due'])} বাকি') : t('Not paid yet · ${taka(m['due'])} left', 'এখনো দেননি · ${taka(m['due'])} বাকি');
    return Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
      _Ava('${m['name']}', i), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Tx('${m['name']}', (ty) => ty.label),
          if (m['role'] == 'LEADER') _LimePill(t('Leader', 'লিডার'), bg: _green, fg: Colors.white),
          if (m['role'] == 'ADMIN') Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(border: Border.all(color: _green), borderRadius: BorderRadius.circular(20)), child: Text(t('Admin', 'অ্যাডমিন'), style: context.ty.caption.c(_green))),
          pill,
        ]),
        Tx(sub, (ty) => ty.caption, color: status == 'PAID' ? ds.text2 : status == 'PARTIAL' ? _orange : _red),
      ])),
      if (onPay != null)
        GestureDetector(onTap: onPay, child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(18)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(LucideIcons.check, size: 14, color: Colors.white), const SizedBox(width: 4), Text(t('Mark paid', 'Paid করুন'), style: context.ty.caption.c(Colors.white))])))
      else
        Tx(taka(m['paid']), (ty) => ty.label),
    ]));
  }
}

// ---------------------------------------------------------------- 83 Split

class TourSplitScreen extends ConsumerWidget {
  const TourSplitScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => TourTheme(Builder(builder: (context) => Load('/tours/$id/split', (s) {
        final ds = context.ds;
        final me = (s['me'] as Map)['memberId'];
        final settle = s['settle'] as List;
        final ex = s['expenses'] as List;
        final members = s['members'] as List;
        int idx(String? mid) => members.indexWhere((m) => m['id'] == mid);
        if (ex.isEmpty) {
          return Screen(back: true, title: t('Split costs', 'খরচ ভাগ'), children: [
            const SizedBox(height: 40),
            TourEmpty(t('No costs written yet', 'কোনো খরচ লেখা হয়নি'), t('Note food, transport or hotel bills. The app works out who paid how much and who owes whom.', 'খাবার, যাতায়াত বা হোটেলের বিল লিখে রাখুন। কে কত দিল, আর কে কাকে কত দেবে, অ্যাপ নিজেই হিসাব করবে।'), mood: 'calm',
                action: t('Write the first cost', 'প্রথম খরচ লিখুন'), actionIcon: LucideIcons.plus, onAction: () => _addExpense(context, ref, members)),
          ]);
        }
        return Screen(back: true, title: t('Split costs', 'খরচ ভাগ'), actionIcon: LucideIcons.plus, onAction: () => _addExpense(context, ref, members), onRefresh: () async => ref.reload(['/tours/$id/split']), children: [
          Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(28)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Total spent', 'মোট খরচ'), (ty) => ty.caption, color: _onLime.withValues(alpha: .8)),
            Text(taka(s['total']).replaceAll(' ', ''), style: context.ty.display.c(_onLime).copyWith(fontSize: 38)),
            Tx(t('${taka(s['perHead'])} each · split equally by ${n(members.length)}', 'জনপ্রতি ${taka(s['perHead'])} · ${n(members.length)} জনে সমান ভাগ'), (ty) => ty.caption, color: _onLime.withValues(alpha: .8)), gap12,
            Row(children: [
              Expanded(child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(18)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('You get', 'আপনি পাবেন'), (ty) => ty.caption, color: Colors.white70), Text(taka(s['me']['get']).replaceAll(' ', ''), style: context.ty.titleL.c(_lime)),
              ]))),
              gap12,
              Expanded(child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('You owe', 'আপনি দেবেন'), (ty) => ty.caption, color: ds.text2), Text(taka(s['me']['owe']).replaceAll(' ', ''), style: context.ty.titleL.c(_onLime)),
              ]))),
            ]),
          ])),
          Row(children: [Expanded(child: Tx(t('Settle up', 'হিসাব মেলান'), (ty) => ty.titleL)), Tx(t('fewest transfers', 'সবচেয়ে কম লেনদেনে'), (ty) => ty.caption, color: ds.text2)]),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: settle.isEmpty
              ? Padding(padding: const EdgeInsets.all(12), child: Tx(t('Everyone is even.', 'সবার হিসাব মিলে গেছে।'), (ty) => ty.bodyS, color: ds.text2))
              : Column(children: [
                  for (final (i, p) in settle.indexed) ...[
                    if (i > 0) Divider(height: 1, color: ds.border),
                    Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
                      _Ava('${p['from']['name']}', idx(p['from']['id']), size: 36), gap12,
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Tx(p['to']['id'] == me ? t('${p['from']['name']} pays you', '${p['from']['name']} দেবে আপনাকে') : p['from']['id'] == me ? t('You pay ${p['to']['name']}', 'আপনি দেবেন ${p['to']['name']}কে') : t('${p['from']['name']} pays ${p['to']['name']}', '${p['from']['name']} দেবে ${p['to']['name']}কে'), (ty) => ty.label),
                        Tx(taka(p['amount']), (ty) => ty.caption, color: ds.text2),
                      ])),
                      if (p['to']['id'] == me)
                        GestureDetector(onTap: () async {
                          await attempt(context, () => ref.api.post('/tours/$id/remind', {'memberId': p['from']['id'], 'kind': 'SETTLE'}));
                          if (context.mounted) toast(context, t('Reminder sent', 'মনে করানো হলো'), kind: ToastKind.success);
                        }, child: _LimePill(t('Remind', 'মনে করান'), icon: LucideIcons.bell)),
                    ])),
                  ],
                ])),
          Row(children: [Expanded(child: Tx(t('Expenses', 'খরচের তালিকা'), (ty) => ty.titleL)), Tx(t('${n(ex.length)} items', '${n(ex.length)}টি খরচ'), (ty) => ty.caption, color: ds.text2)]),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), child: ex.isEmpty
              ? const SizedBox.shrink()
              : Column(children: [
                  for (final (i, e) in ex.indexed) ...[
                    if (i > 0) Divider(height: 1, color: ds.border),
                    InkWell(onLongPress: () async {
                      if (await confirm(context, t('Delete this expense?', 'খরচটি মুছবেন?'), t('"${e['title']} · ${taka(e['amount'])}" will go and everyone\'s share is worked out again. Members get a notice.', '"${e['title']} · ${taka(e['amount'])}" মুছলে সবার ভাগ নতুন করে হিসাব হবে। সদস্যরা নোটিফিকেশন পাবে।'), t('Yes, delete', 'মুছে ফেলুন'), danger: true) && context.mounted) {
                        await attempt(context, () => ref.api.delete('/tours/$id/expenses/${e['id']}'));
                        ref.reload(['/tours/$id/split']);
                      }
                    }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Row(children: [
                      Container(width: 40, height: 40, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle),
                          child: Icon(switch (e['kind']) { 'HOTEL' => LucideIcons.bedDouble, 'TRANSPORT' => LucideIcons.busFront, 'FOOD' => LucideIcons.utensils, 'TICKET' => LucideIcons.ticket, _ => LucideIcons.receipt }, size: 18, color: ds.text)), gap12,
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Tx(e['title'], (ty) => ty.label),
                        Tx(t('Paid by ${e['paidBy']['name']} · split by ${n(e['shares'])}', 'দিয়েছে ${e['paidBy']['name']} · ${n(e['shares'])} জনে ভাগ'), (ty) => ty.caption, color: ds.text2),
                      ])),
                      Tx(taka(e['amount']).replaceAll(' ', ''), (ty) => ty.titleS),
                    ]))),
                  ],
                ])),
        ]);
      })));

  /// TS02 add an expense: big amount, kind, who paid, and who shares it.
  Future<void> _addExpense(BuildContext context, WidgetRef ref, List members) async {
    final title = TextEditingController(), amount = TextEditingController();
    String kind = 'FOOD';
    String paidBy = '${(members.firstWhere((m) => m['me'] == true, orElse: () => members.first) as Map)['id']}';
    bool equal = true;
    final share = {for (final m in members) m['id'] as String};
    final ok = await sheet<bool>(context, (c) => TourTheme(StatefulBuilder(builder: (c, set) {
          final ds = c.ds;
          final amt = num.tryParse(amount.text.trim()) ?? 0;
          final count = equal ? members.length : share.length;
          return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            SheetHeader(t('Add an expense', 'খরচ যোগ করুন')),
            Container(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), decoration: BoxDecoration(color: const Color(0xFFF0FAD0), borderRadius: BorderRadius.circular(20)), child: Column(children: [
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Text('৳', style: c.ty.display.c(_onLime).copyWith(fontSize: 34)),
                IntrinsicWidth(child: TextField(controller: amount, autofocus: true, keyboardType: TextInputType.number, onChanged: (_) => set(() {}),
                    style: c.ty.display.c(_onLime).copyWith(fontSize: 34), decoration: InputDecoration(hintText: '0', hintStyle: c.ty.display.c(_onLime.withValues(alpha: .35)).copyWith(fontSize: 34), border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false, isDense: true))),
              ]),
              TextField(controller: title, textAlign: TextAlign.center, style: c.ty.bodyS.c(ds.text2),
                  decoration: InputDecoration(hintText: t('What for (e.g. seafood dinner)', 'কীসের খরচ (যেমন সমুদ্রের খাবার)'), border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false, isDense: true)),
            ])),
            gap12,
            Tx(t('Kind', 'ধরন'), (ty) => ty.caption, color: ds.text2), gap8,
            SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
              for (final (k, ic, l) in [('FOOD', LucideIcons.utensils, t('Food', 'খাবার')), ('TRANSPORT', LucideIcons.busFront, t('Transport', 'যাতায়াত')), ('HOTEL', LucideIcons.bedDouble, t('Hotel', 'হোটেল')), ('TICKET', LucideIcons.ticket, t('Tickets', 'টিকিট')), ('OTHER', LucideIcons.ellipsis, t('Other', 'অন্যান্য'))])
                Padding(padding: const EdgeInsets.only(right: 8), child: GestureDetector(onTap: () => set(() => kind = k), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(color: kind == k ? _lime : ds.muted, borderRadius: BorderRadius.circular(20)),
                    child: Row(children: [Icon(ic, size: 14, color: _onLime), const SizedBox(width: 6), Text(l, style: c.ty.caption.c(_onLime))])))),
            ])),
            gap12,
            Tx(t('Who paid', 'কে দিয়েছেন'), (ty) => ty.caption, color: ds.text2), gap8,
            SizedBox(height: 62, child: ListView(scrollDirection: Axis.horizontal, children: [
              for (final (i, m) in members.indexed)
                Padding(padding: const EdgeInsets.only(right: 10), child: GestureDetector(onTap: () => set(() => paidBy = m['id']), child: Column(children: [
                  Container(padding: const EdgeInsets.all(2), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: paidBy == m['id'] ? _green : Colors.transparent, width: 2.5)), child: _Ava('${m['name']}', i, size: 38)),
                  SizedBox(width: 52, child: Text('${m['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: c.ty.caption.copyWith(fontSize: 10))),
                ]))),
            ])),
            gap8,
            Tx(t('Shared by', 'কার মধ্যে ভাগ'), (ty) => ty.caption, color: ds.text2), gap8,
            Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(24)), child: Row(children: [
              for (final (v, l) in [(true, t('Everyone equally', 'সবার মধ্যে সমান')), (false, t('Choose people', 'নিজে ঠিক করুন'))])
                Expanded(child: GestureDetector(onTap: () => set(() => equal = v), child: Container(height: 38, alignment: Alignment.center, decoration: BoxDecoration(color: equal == v ? _green : Colors.transparent, borderRadius: BorderRadius.circular(20)),
                    child: Text(l, style: c.ty.caption.c(equal == v ? Colors.white : ds.text))))),
            ])),
            if (!equal) ...[gap8, Wrap(spacing: 8, runSpacing: 8, children: [
              for (final m in members) Pill('${m['name']}', selected: share.contains(m['id']), onTap: () => set(() => share.contains(m['id']) ? share.remove(m['id']) : share.add(m['id']))),
            ])],
            gap8,
            Row(children: [Icon(LucideIcons.split, size: 14, color: ds.text2), const SizedBox(width: 6), Tx(t('${n(count)} people · ${taka(count == 0 ? 0 : (amt / count).round())} each', '${n(count)} জন · জনপ্রতি ${taka(count == 0 ? 0 : (amt / count).round())}'), (ty) => ty.caption, color: ds.text2)]),
            gap12,
            Btn(t('Add expense', 'খরচ যোগ করুন'), icon: LucideIcons.plus, onTap: amt <= 0 || count == 0 ? null : () => Navigator.pop(c, true)),
          ]);
        })));
    if (ok != true || !context.mounted) return;
    final label = title.text.trim().isEmpty ? switch (kind) { 'HOTEL' => t('Hotel', 'হোটেল'), 'TRANSPORT' => t('Transport', 'যাতায়াত'), 'TICKET' => t('Tickets', 'টিকিট'), 'OTHER' => t('Other', 'অন্যান্য'), _ => t('Food', 'খাবার') } : title.text.trim();
    if (await attempt(context, () => ref.api.post('/tours/$id/expenses', {'title': label, 'amount': num.tryParse(amount.text.trim()) ?? 0, 'kind': kind, 'paidById': paidBy, if (!equal) 'shareIds': share.toList()}))) {
      ref.reload(['/tours/$id/split', '/tours/memories/all']);
      if (context.mounted) toast(context, t('Expense added', 'খরচ যোগ হয়েছে'), kind: ToastKind.success);
    }
  }
}

// ---------------------------------------------------------------- 84 My contribution

class MyTourShareScreen extends ConsumerWidget {
  const MyTourShareScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => TourTheme(Builder(builder: (context) => Load('/tours/$id/fund', (f) {
        final ds = context.ds;
        final me = f['me'] as Map;
        final mine = (f['contributions'] as List).where((c) => c['memberId'] == me['memberId']).toList();
        final per = num0(f['perPerson']);
        final status = me['status'];
        final num_ = '${f['payNumber'] ?? ''}';
        final spaced = num_.replaceAll(RegExp(r'\D'), '').replaceAllMapped(RegExp(r'^(\d{5})(\d{3})(\d+)$'), (m) => '${m[1]} ${m[2]} ${m[3]}');
        final deadline = _day(me['startDate']).subtract(const Duration(days: 7));
        return Screen(back: true, title: t('My share', 'আমার চাঁদা'), onRefresh: () async => reloadTours(ref, id), children: [
          Container(height: 220, decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(28)), clipBehavior: Clip.antiAlias, child: Stack(children: [
            Positioned(left: 18, top: 50, child: Transform.rotate(angle: -.12, child: Container(width: 250, height: 150, decoration: BoxDecoration(color: const Color(0xFF7C4DFF), borderRadius: BorderRadius.circular(22))))),
            Positioned(left: 70, top: 14, child: Transform.rotate(angle: .08, child: Container(width: 250, height: 150, decoration: BoxDecoration(color: const Color(0xFFFF7A45), borderRadius: BorderRadius.circular(22))))),
            Positioned(left: 30, top: 30, right: 30, child: Container(height: 160, padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(22), boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 16, offset: Offset(0, 8))]),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Container(width: 34, height: 26, decoration: BoxDecoration(color: const Color(0xFFE9B949), borderRadius: BorderRadius.circular(6))), gap8,
                    const Icon(LucideIcons.nfc, color: Colors.white70, size: 18), gap8,
                    Flexible(child: Tx(t('Mobile wallet · leader', 'মোবাইল ওয়ালেট · লিডার'), (ty) => ty.caption, color: Colors.white70, max: 1)),
                  ]),
                  const Spacer(),
                  Text(spaced.isEmpty ? t('No number yet', 'নম্বর দেওয়া হয়নি') : n(spaced), style: context.ty.titleL.c(Colors.white).copyWith(letterSpacing: 2)),
                  gap4,
                  Row(children: [
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Tx('${f['payName'] ?? ''}', (ty) => ty.caption, color: Colors.white),
                      Tx(t('Personal · fastest', 'পার্সোনাল · সবচেয়ে দ্রুত'), (ty) => ty.caption.copyWith(fontSize: 11), color: Colors.white60),
                    ])),
                  ]),
                ]))),
            Positioned(right: 14, top: 18, child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                child: Column(children: [Tx(t('Due', 'বাকি'), (ty) => ty.caption, color: _orange), Text(taka(me['due']).replaceAll(' ', ''), style: context.ty.titleM.c(_onLime))]))),
            if (num_.isNotEmpty) Positioned(right: 16, bottom: 16, child: GestureDetector(onTap: () async {
              await Clipboard.setData(ClipboardData(text: num_.replaceAll(RegExp(r'\D'), '')));
              if (context.mounted) toast(context, t('Number copied', 'নম্বর কপি হয়েছে'), kind: ToastKind.success);
            }, child: Container(width: 52, height: 52, decoration: BoxDecoration(color: _lime, shape: BoxShape.circle, border: Border.all(color: _green, width: 3)), child: const Icon(LucideIcons.copy, color: _onLime, size: 20)))),
          ])),
          Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(t('Your status', 'আপনার অবস্থা'), (ty) => ty.caption, color: ds.text2),
                Text('${taka(me['paid']).replaceAll(' ', '')} / ${taka(per).replaceAll(' ', '')}', style: context.ty.titleL),
              ])),
              switch (status) {
                'PAID' => _LimePill('Paid', icon: LucideIcons.check),
                'PARTIAL' => _LimePill(t('Partly paid', 'আংশিক Paid'), bg: const Color(0xFFFFE9D9), fg: _orange),
                _ => _LimePill('Unpaid', bg: const Color(0xFFFCEBEB), fg: _red),
              },
            ]),
            gap12,
            Bar(per == 0 ? 0 : num0(me['paid']) / per, color: status == 'PAID' ? _green : _orange, h: 8), gap8,
            Tx(t('${taka(me['due'])} left · due ${n(deadline.day)} ${monthName(deadline.month)}${num0(me['pending']) > 0 ? ' · ${taka(me['pending'])} waiting for admin' : ''}',
                '${taka(me['due'])} বাকি · শেষ তারিখ ${n(deadline.day)} ${monthName(deadline.month)}${num0(me['pending']) > 0 ? ' · ${taka(me['pending'])} যাচাইয়ের অপেক্ষায়' : ''}'), (ty) => ty.caption, color: ds.text2),
          ])),
          Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(22)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('How to pay', 'কীভাবে দেবেন'), (ty) => ty.titleM), gap12,
            for (final (i, s) in [
              t('Send money to the number above, or hand cash to an admin', 'ওপরের যেকোনো নম্বরে টাকা পাঠান বা অ্যাডমিনকে হাতে দিন'),
              t('Tell the admin the transaction ID or a screenshot', 'ট্রানজেকশন আইডি বা স্ক্রিনশট অ্যাডমিনকে জানান'),
              t('When the admin gets it they mark Paid, and it updates here', 'অ্যাডমিন টাকা পেলে Paid মার্ক করবেন — তখন এখানে আপডেট হবে'),
            ].indexed)
              Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(width: 22, height: 22, alignment: Alignment.center, decoration: const BoxDecoration(color: _green, shape: BoxShape.circle), child: Text(n(i + 1), style: context.ty.caption.c(Colors.white).copyWith(fontSize: 11))), gap12,
                Expanded(child: Tx(s, (ty) => ty.bodyS)),
              ])),
          ])),
          for (final c in mine)
            Box(child: Row(children: [
              Container(width: 40, height: 40, decoration: BoxDecoration(color: c['status'] == 'CONFIRMED' ? ds.primarySoft : const Color(0xFFFFF1CC), borderRadius: BorderRadius.circular(12)),
                  child: Icon(c['status'] == 'CONFIRMED' ? LucideIcons.check : LucideIcons.hourglass, size: 18, color: ds.text)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx('${taka(c['amount'])} · ${_method(c['method'])}', (ty) => ty.label),
                Tx('${relDay(DateTime.parse(c['paidAt']).toLocal())} · ${c['status'] == 'CONFIRMED' ? t('marked paid', 'Paid মার্ক হয়েছে') : t('waiting for admin', 'অ্যাডমিনের যাচাইয়ের অপেক্ষায়')}', (ty) => ty.caption, color: ds.text2),
              ])),
              if (c['proof'] == true) Icon(LucideIcons.camera, size: 18, color: ds.text2),
            ])),
          const _MoneyNote('অ্যাপের ভেতরে কোনো টাকা লেনদেন হয় না', plain: true),
        ], bottom: [
          if (status != 'PAID') Btn(t('Tell the admin', 'অ্যাডমিনকে জানান'), icon: LucideIcons.send, onTap: () => context.push('/trips/$id/pay?self=1')),
        ]);
      })));
}

// ---------------------------------------------------------------- 85 Payment record

class TourPaymentScreen extends ConsumerStatefulWidget {
  const TourPaymentScreen({super.key, required this.id, this.member, this.self = false});
  final String id;
  final String? member;
  final bool self;
  @override
  ConsumerState<TourPaymentScreen> createState() => _TourPaymentState();
}

class _TourPaymentState extends ConsumerState<TourPaymentScreen> {
  String? memberId;
  num? amount;
  String method = 'NAGAD';
  final trx = TextEditingController();
  Uint8List? proof;
  String? proofName, proofMime;
  DateTime paidAt = DateTime.now();
  bool busy = false;

  Future<void> _save(Map f) async {
    final m = memberId ?? widget.member ?? (widget.self ? (f['me'] as Map)['memberId'] : null);
    if (m == null) { toast(context, t('Choose who paid', 'কে দিয়েছেন বেছে নিন')); return; }
    if ((amount ?? 0) <= 0) { toast(context, t('Enter the amount', 'টাকার পরিমাণ দিন')); return; }
    final adminEntry = f['admin'] == true && !widget.self;
    if (adminEntry) {
      // Figma TP02: an admin's entry counts as Paid at once, so check it first.
      final mm = (f['members'] as List).firstWhere((x) => x['id'] == m, orElse: () => const {}) as Map;
      final left = num0(mm['due']) - amount!;
      final yes = await _tourDialog<bool>(context, (c) => AppDialog(top: _limeTop(LucideIcons.check), title: t('Mark ${mm['name']} as paid?', '${mm['name']}কে Paid মার্ক করবেন?'),
          body: t('Make sure the money reached you or your account.', 'আপনি নিশ্চিত যে টাকাটা হাতে বা আপনার একাউন্টে এসেছে।'), actions: [
            Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: c.ds.muted, borderRadius: BorderRadius.circular(14)), child: Column(children: [
              for (final (k, v) in [
                (t('Amount', 'পরিমাণ'), taka(amount)),
                (t('Method', 'মাধ্যম'), '${_method(method)}${trx.text.trim().isEmpty ? '' : ' · TrxID ${trx.text.trim()}'}'),
                if (proof != null) (t('Proof', 'প্রমাণ'), proofName ?? t('photo', 'ছবি')),
                (t('Left after this', 'এরপর বাকি'), left <= 0 ? t('nothing (fully paid)', '০ (পুরো পরিশোধ)') : taka(left)),
              ]) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Tx(k, (ty) => ty.caption, color: c.ds.text2), const Spacer(), Flexible(child: Tx(v, (ty) => ty.caption, max: 1))])),
            ])),
            Btn(t('Yes, mark paid', 'হ্যাঁ, Paid করুন'), icon: LucideIcons.check, onTap: () => Navigator.pop(c, true)),
            Btn(t('Check again', 'আবার দেখি'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false)),
          ]));
      if (yes != true || !mounted) return;
    }
    setState(() => busy = true);
    Map? res;
    final api = ref.api;
    final container = ProviderScope.containerOf(context, listen: false);
    final ok = await attempt(context, () async => res = await ref.api.post('/tours/${widget.id}/contributions', {
          'memberId': m, 'amount': amount, 'method': method, 'trxId': trx.text.trim().isEmpty ? null : trx.text.trim(), 'paidAt': paidAt.toUtc().toIso8601String(),
          if (proof != null) 'proof': {'mime': proofMime ?? 'image/jpeg', 'data': base64Encode(proof!), 'name': proofName},
        }) as Map);
    if (mounted) setState(() => busy = false);
    if (ok && mounted) {
      reloadTours(ref, widget.id);
      if (adminEntry) {
        final name = ((f['members'] as List).firstWhere((x) => x['id'] == m, orElse: () => const {}) as Map)['name'] ?? '';
        final cid = res?['id'];
        final tid = widget.id;
        // Figma TT: undo deletes the record again.
        toast(context, t('${taka(amount)} from $name saved as Paid', '$name-এর ${taka(amount)} Paid হিসেবে সেভ হয়েছে'), kind: ToastKind.success, action: t('Undo', 'আনডু'), onAction: () async {
          try { await api.delete('/tours/$tid/contributions/$cid'); } catch (_) {}
          for (final p in ['/tours/home', '/tours/$tid', '/tours/$tid/fund']) { container.invalidate(getProvider(p)); }
        });
      } else {
        toast(context, t('Sent to the admin to confirm', 'যাচাইয়ের জন্য অ্যাডমিনকে পাঠানো হয়েছে'), kind: ToastKind.success);
      }
      context.pop();
    }
  }

  Future<void> _proof() async {
    final f = await pickPhoto(context, ImageSource.gallery, size: 1280, quality: 70);
    if (f == null) return;
    final b = await f.readAsBytes();
    setState(() { proof = b; proofName = f.name; proofMime = f.mimeType ?? (f.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'); });
  }

  @override
  Widget build(BuildContext context) => TourTheme(Builder(builder: (context) => Load('/tours/${widget.id}/fund', (f) {
        final ds = context.ds;
        final members = f['members'] as List;
        final admin = f['admin'] == true && !widget.self;
        final mid = memberId ?? widget.member ?? (admin ? (members.where((m) => num0(m['due']) > 0).firstOrNull ?? members.first)['id'] : (f['me'] as Map)['memberId']);
        final m = members.firstWhere((x) => x['id'] == mid, orElse: () => members.first) as Map;
        final mi = members.indexOf(m);
        final due = num0(m['due']);
        amount ??= due > 0 ? due : num0(f['perPerson']);
        final quick = <num>{if (due >= 1000) 1000, if (due > 4000) (due / 2 / 500).round() * 500, if (due > 0) due}.toList();
        return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 8), child: Row(children: [
            CircleBtn(LucideIcons.x, size: 40, bg: ds.surface, onTap: () => context.pop()),
            Expanded(child: Tx(admin ? t('Record a payment', 'পেমেন্ট রেকর্ড') : t('Tell the admin', 'অ্যাডমিনকে জানান'), (ty) => ty.titleS, align: TextAlign.center)),
            SizedBox(width: 64, child: admin ? Align(alignment: Alignment.centerRight, child: _LimePill(t('Admin', 'অ্যাডমিন'))) : null),
          ])),
          Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), children: [
            Tx(t('Who paid', 'কে দিয়েছেন'), (ty) => ty.caption, color: ds.text2), gap8,
            Box(onTap: !admin ? null : () async {
              final r = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
                    for (final (i, x) in members.indexed) RowTile('${x['name']}', lead: _Ava('${x['name']}', i), sub: num0(x['due']) > 0 ? t('${taka(x['due'])} left', '${taka(x['due'])} বাকি') : 'Paid', onTap: () => Navigator.pop(c, x['id'] as String)),
                  ]));
              if (r != null) setState(() { memberId = r; amount = null; });
            }, child: Row(children: [
              _Ava('${m['name']}', mi, size: 44), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx('${m['name']}', (ty) => ty.titleS),
                Tx(m['status'] == 'PAID' ? 'Paid' : '${m['status'] == 'PARTIAL' ? t('Partly paid', 'আংশিক') : 'Unpaid'} · ${t('${taka(due)} left', '${taka(due)} বাকি')}', (ty) => ty.caption, color: m['status'] == 'PAID' ? ds.text2 : _red),
              ])),
              if (admin) Icon(LucideIcons.chevronRight, size: 18, color: ds.disabled),
            ])),
            gap16,
            Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)), child: Column(children: [
              Tx(admin ? t('How much did you get', 'কত টাকা পেয়েছেন') : t('How much did you send', 'কত টাকা পাঠিয়েছেন'), (ty) => ty.caption, color: ds.text2), gap4,
              GestureDetector(onTap: () async {
                final s = await askText(context, t('Amount', 'টাকা'), t('Amount', 'টাকা'), number: true, initial: '${amount!.round()}');
                if (s != null && num.tryParse(s) != null) setState(() => amount = num.parse(s));
              }, child: Text(taka(amount).replaceAll(' ', ' '), style: context.ty.display.c(ds.text).copyWith(fontSize: 40))),
              gap12,
              Wrap(spacing: 8, runSpacing: 8, alignment: WrapAlignment.center, children: [
                for (final q in quick) GestureDetector(onTap: () => setState(() => amount = q), child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(color: amount == q ? _green : Colors.white, borderRadius: BorderRadius.circular(16)),
                    child: Text(q == due ? t('All ${taka(q)}', 'পুরো ${taka(q)}') : taka(q), style: context.ty.caption.c(amount == q ? Colors.white : ds.text)))),
              ]),
            ])),
            gap16,
            Tx(t('How was it paid', 'কীভাবে দিয়েছেন'), (ty) => ty.caption, color: ds.text2), gap8,
            Wrap(spacing: 8, runSpacing: 8, children: [
              // The card option stays hidden until admin adds a licensed partner (Master Prompt D.9).
              for (final (k, icon) in [('NAGAD', LucideIcons.smartphone), ('BKASH', LucideIcons.smartphone), ('CASH', LucideIcons.banknote), ('BANK', LucideIcons.landmark)])
                GestureDetector(onTap: () => setState(() => method = k), child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), decoration: BoxDecoration(color: method == k ? _green : ds.surface, borderRadius: BorderRadius.circular(20)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(method == k ? LucideIcons.check : icon, size: 14, color: method == k ? Colors.white : ds.text), const SizedBox(width: 6), Text(_method(k), style: context.ty.caption.c(method == k ? Colors.white : ds.text))]))),
            ]),
            gap16,
            Container(padding: const EdgeInsets.symmetric(horizontal: 14), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: ds.border)), child: Row(children: [
              Icon(LucideIcons.receiptText, size: 18, color: ds.text2), gap8,
              Expanded(child: TextField(controller: trx, decoration: InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: false, isDense: true, hintText: 'TrxID', hintStyle: context.ty.bodyM.c(ds.disabled)))),
              Tx(method == 'CASH' || admin ? t('optional', 'ঐচ্ছিক') : t('needed', 'দরকার'), (ty) => ty.caption, color: ds.disabled),
            ])),
            gap16,
            Tx(t('Proof (screenshot or receipt)', 'প্রমাণ (স্ক্রিনশট বা রসিদ)'), (ty) => ty.caption, color: ds.text2), gap8,
            GestureDetector(onTap: _proof, child: CustomPaint(painter: _Dashed(ds.text2), child: Padding(padding: const EdgeInsets.all(14), child: Row(children: [
              Container(width: 52, height: 64, decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(10)), clipBehavior: Clip.antiAlias,
                  child: proof != null ? Image.memory(proof!, fit: BoxFit.cover) : const Icon(LucideIcons.fileImage, color: _lime)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(proofName ?? t('Add a photo', 'ছবি যোগ করুন'), (ty) => ty.label, max: 1),
                if (proof != null) Row(children: [const Icon(LucideIcons.check, size: 14, color: Color(0xFF1F9D63)), const SizedBox(width: 4), Tx(t('Uploaded · ${n((proof!.length / 1024).round())} KB', 'আপলোড হয়েছে · ${n((proof!.length / 1024).round())} KB'), (ty) => ty.caption, color: ds.text2)])
                else Tx(t('Optional', 'ঐচ্ছিক'), (ty) => ty.caption, color: ds.text2),
              ])),
              Tx(proof == null ? t('Choose', 'বাছুন') : t('Change', 'বদলান'), (ty) => ty.label),
            ])))),
            gap16,
            Row(children: [
              Icon(LucideIcons.calendar, size: 18, color: ds.text2), gap8,
              Expanded(child: Tx(t('Paid: ${relDay(paidAt)}, ${n(paidAt.day)} ${monthName(paidAt.month)} · ${clockOf(paidAt)}', 'পেয়েছেন: ${relDay(paidAt)}, ${n(paidAt.day)} ${monthName(paidAt.month)} · ${clockOf(paidAt)}'), (ty) => ty.caption, color: ds.text2)),
              GestureDetector(onTap: () async {
                final d = await showDatePicker(context: context, firstDate: DateTime.now().subtract(const Duration(days: 365)), lastDate: DateTime.now(), initialDate: paidAt);
                if (d != null) setState(() => paidAt = DateTime(d.year, d.month, d.day, paidAt.hour, paidAt.minute));
              }, child: Tx(t('Change', 'বদলান'), (ty) => ty.label)),
            ]),
          ])),
          Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: Column(children: [
            _MoneyNote(admin ? t('${m['name']} gets a notification · you can change it later', '${m['name']} নোটিফিকেশন পাবেন · পরে বদলানো যাবে') : t('The admin gets a notification and marks it paid', 'অ্যাডমিন নোটিফিকেশন পাবেন এবং Paid মার্ক করবেন'), icon: LucideIcons.bell, plain: true),
            gap12,
            Btn(admin ? t('Save as paid', 'Paid হিসেবে সেভ করুন') : t('Send to the admin', 'অ্যাডমিনকে পাঠান'), icon: admin ? LucideIcons.check : LucideIcons.send, busy: busy, onTap: () => _save(f)),
          ])),
        ])));
      })));
}

class _Dashed extends CustomPainter {
  _Dashed(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = 1.4;
    final path = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(18)));
    for (final m in path.computeMetrics()) {
      for (double d = 0; d < m.length; d += 10) { canvas.drawPath(m.extractPath(d, d + 6), p); }
    }
  }
  @override
  bool shouldRepaint(_Dashed o) => o.color != color;
}

// ---------------------------------------------------------------- 86 Memories

class TourMemoriesScreen extends ConsumerStatefulWidget {
  const TourMemoriesScreen({super.key, this.tab = 0});
  final int tab;
  @override
  ConsumerState<TourMemoriesScreen> createState() => _MemoriesState();
}

class _MemoriesState extends ConsumerState<TourMemoriesScreen> {
  late int tab = widget.tab;
  String tag = 'all';
  @override
  Widget build(BuildContext context) => TourTheme(_NavPage(index: 4, child: Builder(builder: (context) => Load('/tours/memories/all', (d) {
        final ds = context.ds;
        final stats = d['stats'] as Map;
        var list = (tab == 0 ? d['done'] : d['planned']) as List;
        if (tag != 'all') list = list.where((x) => (x['tags'] as List).contains(tag)).toList();
        return _list(context, onRefresh: () async => ref.reload(['/tours/memories/all']), [
          Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.surface, onTap: () => context.go('/trips')),
            Expanded(child: Tx(t('Tour memories', 'ট্যুরের স্মৃতি'), (ty) => ty.titleS, align: TextAlign.center)),
            CircleBtn(LucideIcons.share2, size: 40, bg: ds.surface, onTap: () => SharePlus.instance.share(ShareParams(text: t('${n(stats['tours'])} tours, ${n(stats['places'])} places, ${n(stats['days'])} days on the road — with DayScore', '${n(stats['tours'])}টি ট্যুর, ${n(stats['places'])}টি জায়গা, ${n(stats['days'])} দিন পথে — DayScore এর সাথে')))),
          ]),
          Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24)), child: Row(children: [
            for (final (i, l) in [t('Finished', 'শেষ হওয়া'), t('Planned', 'পরিকল্পনা')].indexed)
              Expanded(child: GestureDetector(onTap: () => setState(() => tab = i), child: Container(height: 40, alignment: Alignment.center, decoration: BoxDecoration(color: tab == i ? _lime : Colors.transparent, borderRadius: BorderRadius.circular(20)),
                  child: Text(l, style: context.ty.label.c(tab == i ? _onLime : ds.text2))))),
          ])),
          Wrap(spacing: 8, children: [
            for (final (k, l) in [('all', t('All', 'সব')), ('beach', t('Sea', 'সমুদ্র')), ('hill', t('Hills', 'পাহাড়')), ('forest', t('Forest', 'বন'))])
              GestureDetector(onTap: () => setState(() => tag = k), child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7), decoration: BoxDecoration(color: tag == k ? _green : ds.surface, borderRadius: BorderRadius.circular(18)),
                  child: Text(l, style: context.ty.caption.c(tag == k ? Colors.white : ds.text)))),
          ]),
          Container(padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8), decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(24)), child: IntrinsicHeight(child: Row(children: [
            for (final (i, (v, l)) in [(n(stats['tours']), t('Tours', 'ট্যুর')), (n(stats['places']), t('Places', 'জায়গা')), (_short(num0(stats['spent'])), t('Total spent', 'মোট খরচ'))].indexed) ...[
              if (i > 0) VerticalDivider(color: _onLime.withValues(alpha: .2), width: 1),
              Expanded(child: Column(crossAxisAlignment: i == 2 ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
                Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Text(v, style: context.ty.display.c(_onLime).copyWith(fontSize: 26))),
                Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Tx(l, (ty) => ty.caption, color: _onLime.withValues(alpha: .8))),
              ])),
            ],
          ]))),
          if (list.isEmpty)
            TourEmpty(tab == 0 ? t('No memories yet', 'স্মৃতির খাতা ফাঁকা') : t('No planned tour', 'কোনো পরিকল্পিত ট্যুর নেই'),
                tab == 0 ? t('When a tour ends, its photos, costs and plan are kept here.', 'ট্যুর শেষ হলে ছবি, খরচ আর পরিকল্পনা এখানে জমা থাকবে।') : t('Plan one with friends or family.', 'বন্ধু বা পরিবারের সাথে একটা প্ল্যান করুন।'),
                icon: tab == 0 ? LucideIcons.camera : null, action: t('Plan a tour', 'ট্যুর প্ল্যান করুন'), actionIcon: LucideIcons.planeTakeoff, onAction: () => context.push('/trips/new')),
          for (final (i, x) in list.indexed) i == 0 && tab == 0 ? _Album(x) : _AlbumRow(x),
        ]);
      }))));
}

String _monthYear(String s) { final d = _day(s); return '${monthName(d.month)} ${n(d.year)}'; }

class _Album extends ConsumerWidget {
  const _Album(this.x);
  final Map x;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    return Box(pad: const EdgeInsets.all(10), radius: 26, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Stack(children: [
        x['cover'] != null ? _TourPhoto(x['id'], x['cover'], h: 170) : _PlaceImg(x['image'], h: 170, w: double.infinity, radius: 20),
        Positioned(left: 10, top: 10, child: _LimePill(t('${n(x['photos'])} photos', '${n(x['photos'])} ছবি'), icon: LucideIcons.camera)),
      ]),
      Padding(padding: const EdgeInsets.fromLTRB(6, 12, 6, 6), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Expanded(child: Tx(x['title'], (ty) => ty.titleL)), _LimePill(_monthYear(x['startDate']), bg: ds.primarySoft, fg: ds.text)]),
        Tx('${_people(x['members'])} · ${t('${n(x['days'])} days', '${n(x['days'])} দিন')} · ${t('per person', 'জনপ্রতি')} ${taka(x['perPersonCost'])}', (ty) => ty.caption, color: ds.text2), gap12,
        Row(children: [
          Expanded(child: GestureDetector(onTap: () => context.push('/trips/${x['id']}/album'), child: Container(height: 46, alignment: Alignment.center, decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(23)),
              child: Text(t('See memories', 'স্মৃতি দেখুন'), style: context.ty.button.c(_onLime))))),
          gap12,
          Expanded(child: GestureDetector(onTap: () async {
            final r = await ref.api.post('/tours/${x['id']}/again', {}) as Map;
            reloadTours(ref);
            if (context.mounted) context.push('/trips/${r['id']}');
          }, child: Container(height: 46, decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(23)),
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(LucideIcons.plus, size: 16, color: ds.text), const SizedBox(width: 6), Text(t('Go again', 'আবার যাব'), style: context.ty.button.c(ds.text))])))),
        ]),
      ])),
    ]));
  }
}

class _AlbumRow extends StatelessWidget {
  const _AlbumRow(this.x);
  final Map x;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Box(pad: const EdgeInsets.all(10), onTap: () => context.push(x['done'] == true ? '/trips/${x['id']}/album' : '/trips/${x['id']}'), child: Row(children: [
      _PlaceImg(x['image'], w: 64, h: 64, radius: 14), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(x['title'], (ty) => ty.titleS),
        Tx('${_monthYear(x['startDate'])} · ${_people(x['members'])} · ${t('${n(x['days'])} days', '${n(x['days'])} দিন')}', (ty) => ty.caption, color: ds.text2),
      ])),
      Icon(LucideIcons.chevronRight, size: 18, color: ds.disabled),
    ]));
  }
}

final _photo = FutureProvider.autoDispose.family<Uint8List, String>((ref, path) => ref.read(apiProvider).bytes(path));

class _TourPhoto extends ConsumerWidget {
  const _TourPhoto(this.tour, this.id, {this.h});
  final String tour, id;
  final double? h;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = ref.watch(_photo('/tours/$tour/photos/$id')).value;
    return ClipRRect(borderRadius: BorderRadius.circular(18), child: SizedBox(height: h, width: double.infinity,
        child: b == null ? ColoredBox(color: context.ds.muted) : Image.memory(b, fit: BoxFit.cover, gaplessPlayback: true)));
  }
}

/// A tour's shared photo album.
class TourAlbumScreen extends ConsumerWidget {
  const TourAlbumScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => TourTheme(Builder(builder: (context) => Load('/tours/$id/photos', (rows) {
        final list = rows as List;
        Future<void> add() async {
          final f = await pickPhoto(context, ImageSource.gallery, size: 1600, quality: 72);
          if (f == null) return;
          final b = await f.readAsBytes();
          if (!context.mounted) return;
          if (await attempt(context, () => ref.api.post('/tours/$id/photos', {'mime': f.mimeType ?? 'image/jpeg', 'data': base64Encode(b)}))) ref.reload(['/tours/$id/photos', '/tours/memories/all']);
        }
        return Screen(back: true, title: t('Album', 'অ্যালবাম'), actionIcon: LucideIcons.imagePlus, onAction: add, children: [
          if (list.isEmpty) Empty(t('No photos yet', 'এখনো কোনো ছবি নেই'), t('Everyone on the tour can add photos here.', 'ট্যুরের সবাই এখানে ছবি যোগ করতে পারবেন।'), icon: LucideIcons.camera, action: t('Add a photo', 'ছবি যোগ করুন'), onAction: add)
          else GridView.count(crossAxisCount: 3, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), mainAxisSpacing: 6, crossAxisSpacing: 6, children: [
            for (final p in list) GestureDetector(
              onLongPress: () async {
                if (await confirm(context, t('Remove this photo?', 'ছবিটি সরাবেন?'), '', t('Remove', 'সরান'), danger: true) && context.mounted) {
                  await attempt(context, () => ref.api.delete('/tours/$id/photos/${p['id']}'));
                  ref.reload(['/tours/$id/photos', '/tours/memories/all']);
                }
              },
              child: _TourPhoto(id, p['id'])),
          ]),
        ]);
      })));
}


// ---------------------------------------------------------------- page 02 section F: tour popups (TP), sheets (TS), loading (TL), empty states (TE)

/// TE: tour empty state, a big lime circle with the companion or an icon.
class TourEmpty extends StatelessWidget {
  const TourEmpty(this.title, this.body, {super.key, this.icon, this.mood = 'wave', this.action, this.actionIcon, this.onAction, this.second, this.onSecond});
  final String title, body;
  final IconData? icon;
  final String mood;
  final String? action, second;
  final IconData? actionIcon;
  final VoidCallback? onAction, onSecond;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 8), child: Column(children: [
        Container(width: 160, height: 160, alignment: icon == null ? Alignment.bottomCenter : Alignment.center, clipBehavior: Clip.antiAlias, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle),
            child: icon == null ? Companion(mood: mood, size: 150) : Container(width: 76, height: 76, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle), child: Icon(icon, size: 32, color: _onLime))),
        gap16,
        Tx(title, (ty) => ty.titleL, align: TextAlign.center), gap8,
        Tx(body, (ty) => ty.bodyM, color: context.ds.text2, align: TextAlign.center),
        if (action != null) ...[gap16, Btn(action!, icon: actionIcon, onTap: onAction, wide: false)],
        if (second != null) ...[gap8, Btn(second!, kind: BtnKind.secondary, onTap: onSecond, wide: false)],
      ]));
}

/// Lime round button used on tour dialogs and sheets.
class _LimeBtn extends StatelessWidget {
  const _LimeBtn(this.label, {this.onTap});
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => GestureDetector(onTap: onTap, child: Container(height: 52, alignment: Alignment.center, decoration: BoxDecoration(color: _lime, borderRadius: BorderRadius.circular(26)),
      child: Text(label, style: context.ty.button.c(_onLime))));
}

Widget _limeTop(IconData icon) => Container(width: 56, height: 56, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: Icon(icon, size: 26, color: _onLime));

Future<T?> _tourDialog<T>(BuildContext context, Widget Function(BuildContext c) b) => showDialog<T>(context: context, builder: (c) => TourTheme(Builder(builder: b)));

String _roleName(String? r) => switch (r) { 'LEADER' => t('Creator', 'ক্রিয়েটর'), 'ADMIN' => t('Admin', 'অ্যাডমিন'), _ => t('Member', 'সদস্য') };

/// TP01 leave a tour (TP06 first when the creator leaves).
Future<void> leaveTour(BuildContext context, WidgetRef ref, Map x) async {
  final me = x['me'] as Map;
  final id = x['id'];
  if (me['role'] == 'LEADER') return handOverTour(context, ref, x);
  num paid = 0;
  try { paid = num0(((await ref.api.get('/tours/$id/fund') as Map)['me'] as Map)['paid']); } catch (_) {}
  if (!context.mounted) return;
  final ok = await _tourDialog<bool>(context, (c) => AppDialog(icon: LucideIcons.logOut, danger: true, title: t('Leave the tour?', 'ট্যুর থেকে বের হবেন?'),
      body: t('You will leave ${x['title']}.${paid > 0 ? ' Getting back the ${taka(paid)} you paid needs an admin.' : ''}', 'আপনি ${x['title']} থেকে বের হয়ে যাবেন।${paid > 0 ? ' দেওয়া চাঁদা ${taka(paid)} ফেরত পেতে অ্যাডমিনের অনুমোদন লাগবে।' : ''}'),
      actions: [Btn(t('Leave', 'বের হয়ে যান'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, true)), Btn(t('Stay', 'থাকুন'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]));
  if (ok != true || !context.mounted) return;
  if (await attempt(context, () => ref.api.delete('/tours/$id/members/${me['memberId']}')) && context.mounted) {
    reloadTours(ref);
    toast(context, t('You left the tour', 'আপনি ট্যুর থেকে বের হয়েছেন'), kind: ToastKind.success);
    context.go('/trips');
  }
}

/// TP06 the creator picks who takes over, then leaves.
Future<void> handOverTour(BuildContext context, WidgetRef ref, Map x) async {
  final me = x['me'] as Map;
  final id = x['id'];
  final list = [for (final m in x['members'] as List) if (m['me'] != true && m['hasAccount'] == true) m]..sort((a, b) => (a['role'] == 'ADMIN' ? 0 : 1).compareTo(b['role'] == 'ADMIN' ? 0 : 1));
  if (list.isEmpty) {
    toast(context, t('Add someone with the app first, or delete the tour.', 'আগে অ্যাপ আছে এমন কাউকে যোগ করুন, অথবা ট্যুরটি মুছুন।'));
    return;
  }
  String pick = list.first['id'];
  final all = x['members'] as List;
  final ok = await _tourDialog<bool>(context, (c) => StatefulBuilder(builder: (c, set) {
        final ds = c.ds;
        final who = list.firstWhere((m) => m['id'] == pick);
        return AppDialog(top: _limeTop(LucideIcons.award), title: t('Who takes over as creator?', 'ক্রিয়েটরের দায়িত্ব কাকে দেবেন?'),
            body: t('You are the creator of this trip. Pick someone before you leave.', 'আপনি এই ট্রিপের ক্রিয়েটর। বের হওয়ার আগে কাউকে দায়িত্ব দিতে হবে।'), actions: [
              for (final m in list.take(4))
                GestureDetector(onTap: () => set(() => pick = m['id']), child: Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: pick == m['id'] ? const Color(0xFFF0FAD0) : ds.muted, borderRadius: BorderRadius.circular(16), border: Border.all(color: pick == m['id'] ? _green : Colors.transparent, width: 1.5)),
                    child: Row(children: [
                      _Ava('${m['name']}', all.indexOf(m), size: 34), gap8,
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [Flexible(child: Tx('${m['name']}', (ty) => ty.label, max: 1)), if (m['role'] == 'ADMIN') ...[gap4, _LimePill(t('Admin', 'অ্যাডমিন'), bg: Colors.white, fg: _green)]]),
                        Tx(m['role'] == 'ADMIN' ? t('Admin now · recommended', 'এখন অ্যাডমিন · সাজেস্টেড') : t('Member → admin + creator', 'সদস্য → অ্যাডমিন + ক্রিয়েটর হবেন'), (ty) => ty.caption, color: ds.text2),
                      ])),
                      CheckDot(pick == m['id'], size: 22),
                    ]))),
              Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(14)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                for (final (ic, s) in [
                  (LucideIcons.award, t('${who['name']} becomes the new creator', '${who['name']} হবেন নতুন ক্রিয়েটর')),
                  (LucideIcons.logOut, t('You leave the trip', 'আপনি ট্রিপ থেকে বের হয়ে যাবেন')),
                  (LucideIcons.wallet, t('Your payments stay in the ledger', 'আপনার দেওয়া টাকা হিসাবে থেকে যাবে')),
                ]) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Icon(ic, size: 14, color: ds.text2), gap8, Expanded(child: Tx(s, (ty) => ty.caption, color: ds.text2))])),
              ])),
              Btn(t('Hand over to ${who['name']} and leave', '${who['name']}কে দিয়ে বের হন'), kind: BtnKind.danger, icon: LucideIcons.logOut, onTap: () => Navigator.pop(c, true)),
              Btn(t('Stay', 'থাকুন'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false)),
            ]);
      }));
  if (ok != true || !context.mounted) return;
  final done = await attempt(context, () async {
    await ref.api.patch('/tours/$id/members/$pick', {'role': 'LEADER'});
    await ref.api.delete('/tours/$id/members/${me['memberId']}');
  });
  if (done && context.mounted) {
    reloadTours(ref);
    toast(context, t('Handed over. You left the tour.', 'দায়িত্ব দেওয়া হয়েছে। আপনি ট্যুর থেকে বের হয়েছেন।'), kind: ToastKind.success);
    context.go('/trips');
  }
}

/// TP05 make someone an admin (at most 2 admins, the creator included).
Future<bool> makeTourAdmin(BuildContext context, WidgetRef ref, Map x, Map m) async {
  final admins = (x['members'] as List).where((e) => e['role'] != 'MEMBER').length;
  if (admins >= 2) {
    toast(context, t('A trip can have 2 admins. Remove one first.', 'এক ট্রিপে সর্বোচ্চ ২ জন অ্যাডমিন। আগে একজনকে সরান।'));
    return false;
  }
  final ok = await _tourDialog<bool>(context, (c) => AppDialog(top: _limeTop(LucideIcons.users), title: t('Make ${m['name']} an admin?', '${m['name']}কে অ্যাডমিন বানাবেন?'),
      body: t('${m['name']} can mark payments as paid, edit the tour and send reminders. Changing admins and deleting the tour stay with you.', '${m['name']} চাঁদা Paid মার্ক করতে, ট্যুর এডিট করতে আর রিমাইন্ডার পাঠাতে পারবেন। অ্যাডমিন বদলানো আর ট্যুর মোছা শুধু আপনার হাতেই থাকবে।'), actions: [
        Center(child: _LimePill(t('Admins will be ${n(admins + 1)}/2${admins + 1 >= 2 ? ' (max)' : ''}', 'অ্যাডমিন হবে ${n(admins + 1)}/২${admins + 1 >= 2 ? ' (সর্বোচ্চ)' : ''}'), icon: LucideIcons.lock, bg: const Color(0xFFF0FAD0), fg: _onLime)),
        Btn(t('Yes, make admin', 'হ্যাঁ, অ্যাডমিন বানান'), icon: LucideIcons.check, onTap: () => Navigator.pop(c, true)),
        Btn(t('Cancel', 'বাতিল'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false)),
      ]));
  if (ok != true || !context.mounted) return false;
  final r = await attempt(context, () => ref.api.patch('/tours/${x['id']}/members/${m['id']}', {'role': 'ADMIN'}));
  if (r && context.mounted) toast(context, t('${m['name']} is now an admin', '${m['name']} এখন অ্যাডমিন'), kind: ToastKind.success);
  return r;
}

/// TS05 members and roles.
Future<void> tourMembersSheet(BuildContext context, WidgetRef outer, String id) => sheet(context, (c) => TourTheme(Consumer(builder: (c, ref, _) => Load('/tours/$id', (x) {
      final ds = c.ds;
      final members = x['members'] as List;
      final me = x['me'] as Map;
      final leader = me['role'] == 'LEADER';
      final admins = members.where((m) => m['role'] != 'MEMBER').length;
      final full = admins >= 2;
      return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SheetHeader(t('Members & roles', 'সদস্য ও ভূমিকা')),
        Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFF0FAD0), borderRadius: BorderRadius.circular(16)), child: Row(children: [
          Container(width: 32, height: 32, decoration: const BoxDecoration(color: _green, shape: BoxShape.circle), child: const Icon(LucideIcons.lock, size: 16, color: _lime)), gap12,
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Admins ${n(admins)}/2${full ? ' · full' : ''}', 'অ্যাডমিন ${n(admins)}/২${full ? ' · পূর্ণ' : ''}'), (ty) => ty.label),
            Tx(t('At most 2 admins per trip, the creator included', 'ক্রিয়েটরসহ এক ট্রিপে সর্বোচ্চ ২ জন অ্যাডমিন'), (ty) => ty.caption, color: ds.text2),
          ])),
        ])),
        gap8,
        ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .5), child: ListView(shrinkWrap: true, children: [
          for (final (i, m) in members.indexed)
            InkWell(onTap: !(me['admin'] == true) || m['role'] == 'LEADER' || m['me'] == true ? null : () async {
              if (await confirm(c, t('Remove ${m['name']}?', '${m['name']}কে সরাবেন?'), t('They leave the trip. Paid records must be settled first.', 'তিনি ট্রিপ থেকে বাদ যাবেন। টাকা দিয়ে থাকলে আগে হিসাব মেটাতে হবে।'), t('Remove', 'সরান'), danger: true, icon: LucideIcons.userMinus) && c.mounted) {
                await attempt(c, () => ref.api.delete('/tours/$id/members/${m['id']}'));
                reloadTours(ref, id);
              }
            }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
              _Ava('${m['name']}', i, size: 38), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  Tx('${m['name']}', (ty) => ty.label),
                  if (m['role'] == 'LEADER') _LimePill(_roleName('LEADER'), bg: _green, fg: Colors.white),
                  if (m['role'] == 'ADMIN') Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1), decoration: BoxDecoration(border: Border.all(color: _green), borderRadius: BorderRadius.circular(20)), child: Text(_roleName('ADMIN'), style: c.ty.caption.c(_green))),
                ]),
                Tx(switch (m['role']) {
                  'LEADER' => m['me'] == true ? t('You · made the trip', 'আপনি · ট্রিপ বানিয়েছেন') : t('Made the trip', 'ট্রিপ বানিয়েছেন'),
                  'ADMIN' => t('Mark paid, edit, reminders', 'Paid মার্ক, এডিট, রিমাইন্ডার'),
                  _ => m['hasAccount'] == true ? t('Member', 'সদস্য') : t('Member · added by name', 'সদস্য · নাম দিয়ে যোগ'),
                }, (ty) => ty.caption, color: ds.text2),
              ])),
              if (m['role'] == 'LEADER') Icon(LucideIcons.lock, size: 16, color: ds.disabled)
              else if (leader && m['role'] == 'ADMIN')
                GestureDetector(onTap: () async {
                  if (await attempt(c, () => ref.api.patch('/tours/$id/members/${m['id']}', {'role': 'MEMBER'}))) reloadTours(ref, id);
                }, child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: const Color(0xFFFCEBEB), borderRadius: BorderRadius.circular(16)), child: Text(t('Remove', 'সরান'), style: c.ty.caption.c(_red))))
              else if (leader && m['hasAccount'] == true)
                GestureDetector(onTap: full ? () => toast(c, t('Remove an admin first', 'আগে একজন অ্যাডমিন সরান')) : () async {
                  if (await makeTourAdmin(c, ref, x, m)) reloadTours(ref, id);
                }, child: Text(t('+ Make admin', '+ অ্যাডমিন বানান'), style: c.ty.caption.c(full ? ds.disabled : _green))),
            ]))),
        ])),
        gap8,
        Row(children: [Icon(LucideIcons.info, size: 14, color: ds.text2), gap8, Expanded(child: Tx(t('To make someone new an admin, remove one first. Only the creator can change admins.', 'নতুন কাউকে অ্যাডমিন বানাতে আগে কাউকে সরান। শুধু ক্রিয়েটর অ্যাডমিন বদলাতে পারেন।'), (ty) => ty.caption, color: ds.text2))]),
        if (me['admin'] == true) ...[gap12, Btn(t('Add members', 'সদস্য যোগ করুন'), icon: LucideIcons.userPlus, onTap: () { Navigator.pop(c); tourInviteSheet(context, outer, x); })],
      ]);
    }))));

/// TS01 invite members: app link, share, QR, and friends to add.
Future<void> tourInviteSheet(BuildContext context, WidgetRef ref, Map x) {
  final id = x['id'];
  return sheet(context, (c) => TourTheme(Consumer(builder: (c, ref, _) {
        final ds = c.ds;
        final inv = ref.watch(getProvider('/invite')).value as Map?;
        final link = '${inv?['url'] ?? 'https://play.google.com/store/apps/details?id=app.dayscore'}';
        final msg = t('Join our trip "${x['title']}" (${_range(x)}) on DayScore. Install with my link and I will add you: $link', 'DayScore-এ আমাদের "${x['title']}" ট্রিপে (${_range(x)}) যোগ দিন। আমার লিংক দিয়ে অ্যাপ নিন, আমি আপনাকে যোগ করে দেব: $link');
        Future<void> copy() async {
          await Clipboard.setData(ClipboardData(text: msg));
          if (c.mounted) toast(c, t('Invite link copied', 'ইনভাইট লিংক কপি হয়েছে'), kind: ToastKind.success);
        }
        final friends = ref.watch(getProvider('/friends')).value as Map?;
        final tour = ref.watch(getProvider('/tours/$id')).value as Map? ?? x;
        final inTour = {for (final m in tour['members'] as List) m['name']};
        Widget round(IconData ic, String l, VoidCallback onTap) => GestureDetector(onTap: onTap, child: Column(children: [
              Container(width: 52, height: 52, decoration: BoxDecoration(color: ds.muted, shape: BoxShape.circle), child: Icon(ic, size: 20, color: ds.text)), gap4, Tx(l, (ty) => ty.caption, color: ds.text2)]));
        return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SheetHeader(t('Add members', 'সদস্য যোগ করুন')),
          Container(padding: const EdgeInsets.fromLTRB(14, 10, 8, 10), decoration: BoxDecoration(color: const Color(0xFFF0FAD0), borderRadius: BorderRadius.circular(16)), child: Row(children: [
            Icon(LucideIcons.link, size: 18, color: ds.text), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(t('Invite link', 'ইনভাইট লিংক'), (ty) => ty.caption, color: ds.text2), Tx(link.replaceFirst(RegExp('^https?://'), ''), (ty) => ty.label, max: 1)])),
            GestureDetector(onTap: copy, child: Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(18)), child: Text(t('Copy', 'কপি'), style: c.ty.caption.c(Colors.white)))),
          ])),
          gap16,
          Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [
            round(LucideIcons.send, t('Message', 'মেসেজ'), () => SharePlus.instance.share(ShareParams(text: msg))),
            round(LucideIcons.link, t('Link', 'লিংক'), copy),
            round(LucideIcons.qrCode, t('QR code', 'QR কোড'), () => showDialog(context: c, builder: (d) => Dialog(backgroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
                child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Tx(x['title'], (ty) => ty.titleM), gap12,
                  QrImageView(data: link, size: 220, eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.circle, color: _green), dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.circle, color: _onLime)),
                  gap8, Tx(t('Scan to get DayScore', 'স্ক্যান করে DayScore নিন'), (ty) => ty.caption),
                ]))))),
            round(LucideIcons.ellipsis, t('More', 'আরও'), () => SharePlus.instance.share(ShareParams(text: msg))),
          ]),
          gap16,
          Tx(t('From your friends', 'পরিচিতদের থেকে'), (ty) => ty.caption, color: ds.text2), gap8,
          ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .32), child: ListView(shrinkWrap: true, children: [
            if (friends != null && (friends['friends'] as List).isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Tx(t('No friends on DayScore yet. Share the link above.', 'DayScore-এ এখনো কোনো বন্ধু নেই। ওপরের লিংক শেয়ার করুন।'), (ty) => ty.bodyS, color: ds.text2)),
            for (final (i, f) in ((friends?['friends'] as List?) ?? const []).indexed)
              Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
                _Ava('${f['name']}', i, size: 38), gap12,
                Expanded(child: Tx('${f['name']}', (ty) => ty.label, max: 1)),
                if (inTour.contains(f['name']))
                  _LimePill(t('Added', 'যোগ হয়েছে'), icon: LucideIcons.check, bg: ds.muted, fg: ds.text)
                else
                  GestureDetector(onTap: () async {
                    if (await attempt(c, () => ref.api.post('/tours/$id/members', {'userId': f['id']}))) {
                      reloadTours(ref, id);
                      if (c.mounted) toast(c, t('${f['name']} added', '${f['name']} যোগ হয়েছেন'), kind: ToastKind.success);
                    }
                  }, child: _LimePill(t('Add', 'যোগ করুন'), icon: LucideIcons.plus)),
              ])),
          ])),
          gap8,
          Btn(t('Add by name (no app)', 'নাম দিয়ে যোগ করুন (অ্যাপ ছাড়া)'), kind: BtnKind.secondary, icon: LucideIcons.userPlus, onTap: () async {
            final s = await askText(c, t('Add a person', 'একজন যোগ করুন'), t('Name', 'নাম'));
            if (s != null && s.trim().isNotEmpty && c.mounted && await attempt(c, () => ref.api.post('/tours/$id/members', {'name': s.trim()}))) reloadTours(ref, id);
          }),
        ]);
      })));
}

/// TS03 payment reminder: pick who to remind.
Future<void> tourRemindSheet(BuildContext context, WidgetRef ref, Map f) async {
  final id = f['tourId'];
  final members = f['members'] as List;
  final unpaid = members.where((m) => num0(m['due']) > 0 && m['me'] != true).toList();
  if (unpaid.isEmpty) { toast(context, t('Everyone has paid', 'সবাই চাঁদা দিয়েছেন'), kind: ToastKind.success); return; }
  final on = {for (final m in unpaid) if (m['hasAccount'] == true) m['id'] as String};
  final total = unpaid.fold<num>(0, (s, m) => s + num0(m['due']));
  final r = await sheet<String>(context, (c) => TourTheme(StatefulBuilder(builder: (c, set) {
        final ds = c.ds;
        return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SheetHeader(t('Fund reminder', 'চাঁদার রিমাইন্ডার')),
          Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: _green, borderRadius: BorderRadius.circular(20)), child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('${n(unpaid.length)} people still owe', '${n(unpaid.length)} জনের চাঁদা বাকি'), (ty) => ty.caption, color: Colors.white70),
              Text(taka(total).replaceAll(' ', ''), style: c.ty.display.c(_lime).copyWith(fontSize: 28)),
            ])),
            Container(width: 44, height: 44, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: const Icon(LucideIcons.bell, size: 20, color: _onLime)),
          ])),
          gap12,
          ConstrainedBox(constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(c).height * .35), child: ListView(shrinkWrap: true, children: [
            for (final m in unpaid)
              InkWell(onTap: m['hasAccount'] != true ? null : () => set(() => on.contains(m['id']) ? on.remove(m['id']) : on.add(m['id'])), child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
                CheckDot(on.contains(m['id']), size: 22, square: true), gap12,
                _Ava('${m['name']}', members.indexOf(m), size: 36), gap12,
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Tx('${m['name']}', (ty) => ty.label),
                  Tx(m['hasAccount'] == true ? t('${taka(m['due'])} left', '${taka(m['due'])} বাকি') : t('${taka(m['due'])} left · not on the app, share the message', '${taka(m['due'])} বাকি · অ্যাপে নেই, মেসেজ শেয়ার করুন'), (ty) => ty.caption, color: _red),
                ])),
              ]))),
          ])),
          gap8,
          Tx(t('Message', 'মেসেজ'), (ty) => ty.caption, color: ds.text2), gap4,
          Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(14)),
              child: Tx(t('${f['title']}: your share is still due.${f['payNumber'] != null ? ' Send it to ${f['payName'] ?? 'the leader'} at ${f['payNumber']}.' : ''}', '${f['title']} ট্রিপের চাঁদা বাকি।${f['payNumber'] != null ? ' ${f['payName'] ?? 'লিডার'}কে ${f['payNumber']} নম্বরে পাঠিয়ে দিন।' : ''}'), (ty) => ty.bodyS)),
          gap12,
          Btn(t('Send reminder to ${n(on.length)}', '${n(on.length)} জনকে রিমাইন্ডার পাঠান'), icon: LucideIcons.send, onTap: on.isEmpty ? null : () => Navigator.pop(c, 'send')),
          if (unpaid.any((m) => m['hasAccount'] != true)) ...[gap8, Btn(t('Share the message', 'মেসেজ শেয়ার করুন'), kind: BtnKind.secondary, icon: LucideIcons.share2, onTap: () => Navigator.pop(c, 'share'))],
        ]);
      })));
  if (!context.mounted || r == null) return;
  if (r == 'share') {
    await SharePlus.instance.share(ShareParams(text: '${f['title']} ট্রিপের চাঁদা বাকি।${f['payNumber'] != null ? ' ${f['payName'] ?? 'লিডার'}কে ${f['payNumber']} নম্বরে পাঠিয়ে দিন।' : ''}'));
    return;
  }
  Map? res;
  if (await attempt(context, () async => res = await ref.api.post('/tours/$id/remind', {'memberIds': on.toList()}) as Map) && context.mounted) {
    toast(context, t('Reminder sent to ${n(res?['sent'] ?? 0)} people', '${n(res?['sent'] ?? 0)} জনকে রিমাইন্ডার পাঠানো হয়েছে'), kind: ToastKind.success);
  }
}

/// TP04 trip finished.
Future<void> tourFinished(BuildContext context, WidgetRef ref, Map x) async {
  num spent = 0;
  try { spent = num0((await ref.api.get('/tours/${x['id']}/split') as Map)['total']); } catch (_) {}
  if (!context.mounted) return;
  await _tourDialog(context, (c) => AppDialog(celebrate: true, title: t('Trip done, what a time!', 'ট্যুর শেষ, দারুণ কাটলো!'),
      body: t('${x['title']} is finished. Save the photos and the costs as a memory?', '${x['title']} সফলভাবে শেষ। ছবি আর খরচের হিসাব স্মৃতিতে সেভ করে রাখবেন?'), actions: [
        Wrap(alignment: WrapAlignment.center, spacing: 6, runSpacing: 6, children: [
          _LimePill(t('${n(x['days'])} days', '${n(x['days'])} দিন'), bg: const Color(0xFFF0FAD0), fg: _onLime),
          _LimePill(_people((x['members'] as List).length), bg: const Color(0xFFF0FAD0), fg: _onLime),
          if (spent > 0) _LimePill(taka(spent).replaceAll(' ', ''), bg: const Color(0xFFF0FAD0), fg: _onLime),
        ]),
        _LimeBtn(t('Save to memories', 'স্মৃতিতে সেভ করুন'), onTap: () { Navigator.pop(c); context.push('/trips/${x['id']}/album'); }),
        Btn(t('Later', 'পরে করব'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c)),
      ]));
}

/// TL: "AI is building your roadmap" while a tour is being made.
class TourBuilding extends StatefulWidget {
  const TourBuilding({super.key, required this.sub, this.onCancel});
  final String sub;
  final VoidCallback? onCancel;
  @override
  State<TourBuilding> createState() => _TourBuildingState();
}

class _TourBuildingState extends State<TourBuilding> {
  int step = 0;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(milliseconds: 900), (_) { if (mounted && step < 3) setState(() => step++); });
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final steps = [t('Matched the budget', 'বাজেট মিলিয়ে দেখা হলো'), t('Checked bus and train times', 'বাস/ট্রেনের সময় খোঁজা হলো'), t('Choosing a hotel…', 'হোটেল বাছাই হচ্ছে…'), t('Day by day plan', 'দিনভিত্তিক প্ল্যান')];
    return Container(color: _green, alignment: Alignment.center, padding: const EdgeInsets.all(32), child: SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 150, height: 150, decoration: BoxDecoration(color: Colors.white.withValues(alpha: .08), shape: BoxShape.circle), alignment: Alignment.center,
          child: Container(width: 96, height: 96, decoration: const BoxDecoration(color: _lime, shape: BoxShape.circle), child: const Icon(LucideIcons.sparkles, size: 40, color: _onLime))),
      gap24,
      Tx(t('AI is building your roadmap…', 'AI আপনার রোডম্যাপ বানাচ্ছে…'), (ty) => ty.titleM, color: Colors.white, align: TextAlign.center), gap8,
      Tx(widget.sub, (ty) => ty.caption, color: _lime, align: TextAlign.center), gap12,
      SizedBox(width: 180, child: Bar((step + 1) / 4, color: _lime, track: Colors.white.withValues(alpha: .2), h: 6)), gap16,
      Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .08), borderRadius: BorderRadius.circular(18)), child: Column(children: [
        for (final (i, s) in steps.indexed) Padding(padding: const EdgeInsets.symmetric(vertical: 5), child: Row(children: [
          Icon(i < step ? LucideIcons.circleCheck : LucideIcons.circle, size: 18, color: i <= step ? _lime : Colors.white38), gap8,
          Expanded(child: Tx(s, (ty) => ty.caption, color: i <= step ? Colors.white : Colors.white38)),
        ])),
      ])),
      gap12,
      Tx(t('Usually takes 10-15 seconds', 'সাধারণত ১০-১৫ সেকেন্ড লাগে'), (ty) => ty.caption, color: Colors.white54),
      if (widget.onCancel != null) ...[gap16, TextButton(onPressed: widget.onCancel, child: Text(t('Cancel', 'বাতিল করুন'), style: context.ty.button.c(Colors.white)))],
    ])));
  }
}
