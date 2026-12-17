import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/state.dart';
import '../core/theme.dart';

/// Figma DS5: the companion in a mood (wave, joy, calm, worried, sad), dressed for the user's faith and gender.
/// Images live in assets/character/<faith>-<m|f>-<mood>.webp (PRD Part D); admin can replace them later through CompanionAsset rows.
class Companion extends ConsumerWidget {
  const Companion({super.key, this.mood = 'wave', this.size = 170, this.look, this.portrait = false});
  final String mood;
  final double size;
  /// A fixed look (for faith previews); the user's own look when null.
  final Look? look;
  /// Chest-up crop for avatars, chips and small cards (Figma "Companion Portrait").
  final bool portrait;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final Look l = look ?? ref.watch(lookProvider);
    final img = Image.asset(l.companion(mood), fit: BoxFit.contain, filterQuality: FilterQuality.medium, gaplessPlayback: true,
        cacheWidth: (size * (portrait ? 1.5 : 1) * MediaQuery.devicePixelRatioOf(context)).round().clamp(64, 480),
        errorBuilder: (_, _, _) => Icon(LucideIcons.smile, size: size * .5, color: context.ds.primary));
    final child = portrait
        // Figma mask: image at 150 % width, 7 % from the top, centred.
        ? ClipRect(child: SizedBox.square(dimension: size, child: Stack(clipBehavior: Clip.hardEdge, children: [
            Positioned(left: -size * .25, top: size * .07, width: size * 1.5, height: size * 1.5, child: img),
          ])))
        : SizedBox.square(dimension: size, child: Padding(padding: EdgeInsets.fromLTRB(size * .05, size * .08, size * .05, size * .02), child: img));
    return Semantics(image: true, label: t('Your companion', 'আপনার সঙ্গী'), excludeSemantics: true, child: child);
  }
}

/// Small rounded label (Figma "pill" on the score card): soft fill, caption text.
class SoftPill extends StatelessWidget {
  const SoftPill(this.label, {super.key, this.icon, this.bg, this.fg, this.onTap});
  final String label;
  final IconData? icon;
  final Color? bg, fg;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final f = fg ?? ds.brand;
    return Material(color: bg ?? ds.primarySoft, shape: const StadiumBorder(), child: InkWell(customBorder: const StadiumBorder(), onTap: onTap,
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5), child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 15, color: f), const SizedBox(width: 6)],
          Text(label, style: context.ty.caption.c(f)),
        ]))));
  }
}

/// Figma SelectCard: icon in a soft circle, title, one helper line, radio on the right.
class SelectCard extends StatelessWidget {
  const SelectCard(this.title, {super.key, this.desc, this.icon, this.lead, required this.selected, this.onTap, this.multi = false});
  final String title;
  final String? desc;
  final IconData? icon;
  final Widget? lead;
  final bool selected, multi;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final r = BorderRadius.circular(20);
    return Semantics(button: true, selected: selected, child: AnimatedContainer(
      duration: const Duration(milliseconds: 160),
      decoration: BoxDecoration(color: selected ? ds.primarySoft : ds.surface, borderRadius: r, border: Border.all(color: selected ? ds.primary : ds.border, width: selected ? 2 : 1.5)),
      child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: r, onTap: onTap, child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
        if (lead != null) lead!
        else if (icon != null) Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: selected ? ds.surface : ds.muted, shape: BoxShape.circle),
            child: Icon(icon, size: 24, color: selected ? ds.brand : ds.text)),
        if (lead != null || icon != null) const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: context.ty.titleS),
          if (desc != null && desc!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(desc!, style: context.ty.bodyS)),
        ])),
        const SizedBox(width: 10),
        Container(width: 22, height: 22, alignment: Alignment.center,
            decoration: BoxDecoration(color: selected ? ds.primary : null, borderRadius: BorderRadius.circular(multi ? 7 : 11), border: selected ? null : Border.all(color: ds.track, width: 2)),
            child: selected ? const Icon(LucideIcons.check, size: 14, color: Colors.white) : null),
      ])))),
    ));
  }
}

/// Figma Tile: a 56 px choice tile, selected = brand border and soft fill with a small tick.
class ChoiceTile extends StatelessWidget {
  const ChoiceTile(this.label, {super.key, required this.selected, this.onTap, this.icon});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final r = BorderRadius.circular(14);
    return Semantics(button: true, selected: selected, child: AnimatedContainer(
      duration: const Duration(milliseconds: 160), constraints: const BoxConstraints(minHeight: 56),
      decoration: BoxDecoration(color: selected ? ds.primarySoft : ds.surface, borderRadius: r, border: Border.all(color: selected ? ds.primary : ds.border, width: selected ? 2 : 1.5)),
      child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: r, onTap: onTap, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            if (selected) ...[Container(width: 18, height: 18, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle),
                child: const Icon(LucideIcons.check, size: 12, color: Colors.white)), const SizedBox(width: 6)]
            else if (icon != null) ...[Icon(icon, size: 18, color: ds.text), const SizedBox(width: 6)],
            Flexible(child: Text(label, textAlign: TextAlign.center, style: context.ty.titleS.c(selected ? ds.brand : ds.text))),
          ])))),
    ));
  }
}

/// Figma MoodPill: a tall rounded tile with the companion's portrait in that mood; selected = brand fill.
class MoodPill extends StatelessWidget {
  const MoodPill(this.label, this.mood, {super.key, required this.selected, this.onTap, this.width = 80, this.height = 124});
  final String label, mood;
  final bool selected;
  final VoidCallback? onTap;
  final double width, height;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final r = BorderRadius.circular(width / 2);
    return Semantics(button: true, selected: selected, label: label, excludeSemantics: true, child: AnimatedContainer(
      duration: const Duration(milliseconds: 180), width: width, height: height,
      decoration: BoxDecoration(color: selected ? ds.primary : ds.surface, borderRadius: r, border: selected ? null : Border.all(color: ds.border)),
      child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: r, onTap: onTap, child: Padding(padding: const EdgeInsets.only(top: 10, bottom: 14),
          child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
            Companion(mood: mood, size: width * .8, portrait: true),
            const SizedBox(height: 4),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.ty.caption.c(selected ? Colors.white : ds.text)),
          ])))),
    ));
  }
}

/// Figma GoalBubble: a large circle with a label; selected = soft radial brand fill and a tick.
class GoalBubble extends StatelessWidget {
  const GoalBubble(this.label, {super.key, required this.selected, this.onTap, this.size = 110});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(button: true, selected: selected, child: GestureDetector(onTap: onTap, child: AnimatedContainer(
      duration: const Duration(milliseconds: 180), width: size, height: size, padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(shape: BoxShape.circle, color: selected ? null : ds.surface, boxShadow: ds.raisedShadow,
          gradient: selected ? RadialGradient(colors: [ds.primarySoft, Color.lerp(ds.primarySoft, ds.primary, .15)!]) : null),
      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        Text(label, textAlign: TextAlign.center, maxLines: 2, style: context.ty.titleS.copyWith(fontSize: size < 100 ? 14 : 16)),
        if (selected) ...[const SizedBox(height: 6), Container(width: 22, height: 22, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle),
            child: const Icon(LucideIcons.check, size: 13, color: Colors.white))],
      ]),
    )));
  }
}

/// Figma Segmented: 2–4 small options in a pill; `onBrand` for gradient heroes.
class Segmented extends StatelessWidget {
  const Segmented(this.options, {super.key, required this.index, required this.onChanged, this.onBrand = false, this.expand = false});
  final List<String> options;
  final int index;
  final ValueChanged<int> onChanged;
  final bool onBrand, expand;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget opt(int i) {
      final on = i == index;
      final w = GestureDetector(onTap: () => onChanged(i), behavior: HitTestBehavior.opaque, child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5), alignment: expand ? Alignment.center : null,
        decoration: BoxDecoration(color: on ? (onBrand ? Colors.white : ds.primary) : Colors.transparent, borderRadius: BorderRadius.circular(999)),
        child: Text(options[i], maxLines: 1, style: (on ? context.ty.caption.copyWith(fontWeight: FontWeight.w600) : context.ty.caption)
            .c(on ? (onBrand ? ds.primary : Colors.white) : (onBrand ? Colors.white : ds.text2))),
      ));
      return expand ? Expanded(child: w) : w;
    }
    return Container(padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(color: onBrand ? Colors.white.withValues(alpha: .18) : ds.muted, borderRadius: BorderRadius.circular(999)),
        child: Row(mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min, children: [for (var i = 0; i < options.length; i++) ...[if (i > 0) const SizedBox(width: 2), opt(i)]]));
  }
}

/// Figma ProgramTabs: a surface pill with tabs; the active one is a brand pill with an icon.
class PillTabs extends StatelessWidget {
  const PillTabs(this.tabs, {super.key, required this.index, required this.onChanged});
  final List<(IconData, String)> tabs;
  final int index;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(height: 44, padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(999)),
      child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
        for (var i = 0; i < tabs.length; i++)
          GestureDetector(onTap: () => onChanged(i), behavior: HitTestBehavior.opaque, child: AnimatedContainer(
            duration: const Duration(milliseconds: 160), padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
            decoration: BoxDecoration(color: i == index ? ds.primary : Colors.transparent, borderRadius: BorderRadius.circular(999)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              if (i == index) ...[Icon(tabs[i].$1, size: 16, color: Colors.white), const SizedBox(width: 5)],
              Text(tabs[i].$2, style: (i == index ? context.ty.caption.copyWith(fontWeight: FontWeight.w600) : context.ty.caption).c(i == index ? Colors.white : ds.text2)),
            ]),
          )),
      ])),
    );
  }
}

/// Figma PlanCard: status tag, name, meta line, progress, and a round minutes badge.
class PlanCard extends StatelessWidget {
  const PlanCard({super.key, required this.title, this.meta, this.status, this.progress, this.minutes, this.badgeLabel, this.onTap});
  final String title;
  final String? meta, status, minutes, badgeLabel;
  final double? progress;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final r = BorderRadius.circular(24);
    return Material(color: ds.surface, borderRadius: r, child: InkWell(borderRadius: r, onTap: onTap, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12), child: Row(children: [
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (status != null) ...[
          Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: ds.dark ? ds.successSoft : const Color(0xFFDDF5F1), borderRadius: BorderRadius.circular(999)),
              child: Text(status!, style: context.ty.caption.copyWith(fontWeight: FontWeight.w600))),
          const SizedBox(height: 4),
        ],
        Text(title, style: context.ty.titleS),
        if (meta != null) Text(meta!, style: context.ty.caption.c(ds.text2)),
        if (progress != null) ...[const SizedBox(height: 6), ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: progress!.clamp(0, 1), minHeight: 6, color: ds.primary, backgroundColor: ds.track))],
      ])),
      if (minutes != null) ...[
        const SizedBox(width: 14),
        Container(width: 72, height: 72, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text(minutes!, style: context.ty.titleM.copyWith(fontWeight: FontWeight.w600, color: ds.brand, height: 1.1)),
              Text(badgeLabel ?? t('min', 'মিনিট'), style: context.ty.caption.c(ds.brand)),
            ])),
      ],
    ]))));
  }
}

/// A soft card grouping list rows (Figma settings and profile groups): surface, radius 20, thin dividers.
class Group extends StatelessWidget {
  const Group(this.children, {super.key, this.title});
  final List<Widget> children;
  final String? title;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (title != null) Padding(padding: const EdgeInsets.only(left: 4, bottom: 8), child: Text(title!, style: context.ty.caption.c(ds.text2))),
      Container(decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20)), padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Column(children: [for (var i = 0; i < children.length; i++) ...[if (i > 0) Divider(height: 1, color: ds.border), children[i]]])),
    ]);
  }
}

/// Figma tab pill on a muted track (Report, Goals, Study): the active tab is a white rounded chip.
class SoftTabs extends StatelessWidget {
  const SoftTabs(this.labels, {super.key, required this.index, required this.onChanged});
  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(16)), child: Row(children: [
      for (var i = 0; i < labels.length; i++) Expanded(child: Semantics(button: true, selected: i == index, child: GestureDetector(onTap: () => onChanged(i), behavior: HitTestBehavior.opaque,
          child: AnimatedContainer(duration: const Duration(milliseconds: 160), height: 36, alignment: Alignment.center,
              decoration: BoxDecoration(color: i == index ? ds.surface : Colors.transparent, borderRadius: BorderRadius.circular(12)),
              child: Text(labels[i], style: context.ty.caption.c(i == index ? ds.text : ds.text2)))))),
    ]));
  }
}
