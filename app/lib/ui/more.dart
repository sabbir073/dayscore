import 'package:cached_network_image/cached_network_image.dart';
import 'package:share_plus/share_plus.dart';

import '../screens/p4.dart' show shareStudio;

import 'avatar.dart' show avatarSrc;
import 'kit.dart';

/// Shared pieces for the Phase 2 screens.

/// A grid of small icon links (used on hubs such as Programs, Faith and Money).
class LinkGrid extends ConsumerWidget {
  const LinkGrid(this.items, {super.key, this.cols});
  final List<(IconData, String, String)> items;
  final int? cols;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Grid2([
        for (final (i, x) in items.where((x) => ref.routeShown(x.$3)).indexed)
          Box(pad: const EdgeInsets.all(12), radius: 16, onTap: () => context.push(x.$3), child: Row(children: [
            IconBadge(x.$1, size: 36, bg: tone(context, i).$1, fg: tone(context, i).$2), gap8, Expanded(child: Tx(x.$2, (ty) => ty.label, max: 2)),
          ])),
      ], cols: cols ?? (MediaQuery.sizeOf(context).width >= 720 ? 4 : 2));
}

/// A round letter avatar.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 40, this.ring = false, this.url});
  final String name;
  /// The person's own picture (avatarUrl), when they added one.
  final Object? url;
  final double size;
  final bool ring;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final i = name.isEmpty ? 0 : name.codeUnitAt(0);
    final (bg, fg) = tone(context, i);
    final src = avatarSrc(url);
    if (src != null) {
      return Container(width: size, height: size, decoration: BoxDecoration(shape: BoxShape.circle, border: ring ? Border.all(color: ds.accent, width: 2) : null),
          child: ClipOval(child: CachedNetworkImage(imageUrl: src, width: size, height: size, fit: BoxFit.cover, memCacheWidth: (size * 3).round(),
              errorWidget: (_, _, _) => Container(color: bg))));
    }
    return Container(width: size, height: size, alignment: Alignment.center,
        decoration: BoxDecoration(color: bg, shape: BoxShape.circle, border: ring ? Border.all(color: ds.accent, width: 2) : null),
        child: Tx(name.isEmpty ? '?' : name.characters.first.toUpperCase(), (ty) => ty.titleS.copyWith(fontSize: size * .4), color: fg));
  }
}

/// Green / amber / red safety label from the health rules.
class SafetyBadge extends StatelessWidget {
  const SafetyBadge(this.level, {super.key, this.label});
  final String? level;
  final String? label;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (level == null || level == 'GREEN') return const SizedBox.shrink();
    final red = level == 'RED';
    return Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: red ? Ds.danger.withValues(alpha: .12) : ds.warningSoft, borderRadius: BorderRadius.circular(12)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(red ? LucideIcons.shieldAlert : LucideIcons.shield, size: 14, color: red ? Ds.danger : tone(context, 2).$2), gap4,
          Tx(label ?? (red ? t('Not for you right now', 'এখন আপনার জন্য নয়') : t('Go gently', 'আস্তে করুন')), (ty) => ty.caption, color: red ? Ds.danger : null),
        ]));
  }
}

/// A small coloured tag.
class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.i = 0});
  final String text;
  final int i;
  @override
  Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: tone(context, i).$1, borderRadius: BorderRadius.circular(999)), child: Tx(text, (ty) => ty.caption, color: tone(context, i).$2));
}

/// Shows a list of earned badges as a friendly toast.
void celebrate(BuildContext context, dynamic r) {
  final earned = (r is Map ? r['earned'] as List? : null) ?? const [];
  if (earned.isNotEmpty && context.mounted) toast(context, t('New badge earned! 🎉', 'নতুন ব্যাজ পেয়েছেন! 🎉'));
}

/// A text box in a bottom sheet. Returns the text, or null when cancelled.
Future<String?> askText(BuildContext context, String title, {String label = '', String initial = '', TextInputType? kb, String? action}) {
  final ctl = TextEditingController(text: initial);
  return sheet<String>(context, (c) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(title, (ty) => ty.titleM), gap12,
        Field(label.isEmpty ? title : label, ctl, autofocus: true, kb: kb, onSubmit: (v) => Navigator.pop(c, v.trim())), gap16,
        Btn(action ?? t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, ctl.text.trim())),
      ])));
}

/// Several labelled fields in one sheet. Returns the values in order.
Future<List<String>?> askFields(BuildContext context, String title, List<(String, TextInputType?)> fields, {String? action, List<String>? initial}) {
  final ctls = [for (final (i, _) in fields.indexed) TextEditingController(text: initial != null && i < initial.length ? initial[i] : '')];
  return sheet<List<String>>(context, (c) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Tx(title, (ty) => ty.titleM), gap12,
        for (final (i, f) in fields.indexed) ...[Field(f.$1, ctls[i], kb: f.$2, autofocus: i == 0), gap8],
        gap8, Btn(action ?? t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, [for (final x in ctls) x.text.trim()])),
      ])));
}

/// Opens the phone's share sheet with a short message and a link, and tells the server for the invite counts.
Future<void> shareLink(WidgetRef ref, String text, String url, {String? cardId, String? code}) async {
  ref.api.post('/share/events', {'cardId': ?cardId, 'code': ?code, 'event': 'SHARE', 'channel': 'SHEET'}).ignore();
  await SharePlus.instance.share(ShareParams(text: '$text\n$url'));
}

/// Makes a share card on the server (theme, headline, caption, picture) and opens the share sheet.
Future<void> shareCard(BuildContext context, WidgetRef ref, String type, Map<String, dynamic> payload, String text) => shareStudio(context, ref, type, payload, text);

String minSec(int s) => '${n(s ~/ 60)}:${n((s % 60).toString().padLeft(2, '0'))}';

/// Shown on health and faith content a qualified person has not checked yet (owner decision 2026-12-09:
/// show it now with a clear note; admin marks it reviewed from the review queue).
class ReviewNote extends StatelessWidget {
  const ReviewNote({super.key, this.faith = false, this.compact = false});
  final bool faith, compact;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final text = faith
        ? t('Waiting for review by a qualified scholar. If you are unsure, please check with your imam or teacher.', 'যোগ্য আলেমের যাচাইয়ের অপেক্ষায়। সন্দেহ হলে আপনার ইমাম বা শিক্ষকের কাছে মিলিয়ে নিন।')
        : t('General guidance, not medical advice. Waiting for a doctor’s review. Follow your own doctor first.', 'সাধারণ পরামর্শ, চিকিৎসা পরামর্শ নয়। ডাক্তারের যাচাইয়ের অপেক্ষায়। আগে নিজের ডাক্তারের কথা মানুন।');
    if (compact) return Tag(t('Pending review', 'যাচাই বাকি'), i: 3);
    return Container(
      width: double.infinity, padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: ds.warningSoft, borderRadius: BorderRadius.circular(14)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(LucideIcons.info, size: 18, color: ds.text), gap8,
        Expanded(child: Tx(text, (ty) => ty.caption, color: ds.text)),
      ]),
    );
  }
}

/// A short coach tip for the Steps and Run screens, from config `fitnessLines` (`steps` or `run`), one per day.
class CoachLine extends ConsumerWidget {
  const CoachLine(this.kind, {super.key});
  final String kind;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lines = (ref.watch(configProvider).value?['fitnessLines'] as Map?)?[kind] as List?;
    if (lines == null || lines.isEmpty) return const SizedBox.shrink();
    final d = DateTime.now();
    final line = lines[(d.year * 400 + d.month * 31 + d.day) % lines.length];
    return Row(children: [
      Icon(LucideIcons.sparkles, size: 18, color: context.ds.primary), const SizedBox(width: 8),
      Expanded(child: Tx(lx(line), (ty) => ty.bodyM, color: context.ds.text2)),
    ]);
  }
}
