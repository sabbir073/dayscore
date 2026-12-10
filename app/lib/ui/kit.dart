import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/state.dart';
import '../core/theme.dart';

export 'package:flutter_riverpod/flutter_riverpod.dart';
export 'package:go_router/go_router.dart';
export 'package:lucide_icons_flutter/lucide_icons.dart';
export 'package:material_ui/material_ui.dart';

export '../core/api.dart';
export '../core/features.dart';
export '../core/i18n.dart';
export '../core/state.dart';
export '../core/theme.dart';

// ---- Icons ---------------------------------------------------------------------------------------------------------

/// Icon names used by the backend, mapped to Lucide icons.
IconData ic(String? name) => switch (name) {
      'home' || 'house' => LucideIcons.house, 'moon' => LucideIcons.moon, 'sun' => LucideIcons.sun, 'heart' => LucideIcons.heart,
      'wallet' || 'money' => LucideIcons.wallet, 'book' => LucideIcons.bookOpen, 'drop' || 'droplet' || 'water' => LucideIcons.droplet,
      'dumbbell' => LucideIcons.dumbbell, 'flame' => LucideIcons.flame, 'footprints' || 'walk' => LucideIcons.footprints,
      'check' => LucideIcons.check, 'calendar' => LucideIcons.calendar, 'sparkle' || 'sparkles' => LucideIcons.sparkles, 'user' => LucideIcons.user,
      'users' || 'family' => LucideIcons.users, 'bell' => LucideIcons.bell, 'utensils' || 'food' => LucideIcons.utensils, 'star' => LucideIcons.star,
      'trophy' => LucideIcons.trophy, 'target' => LucideIcons.target, 'clock' => LucideIcons.clock, 'bed' || 'sleep' => LucideIcons.bed,
      'bus' || 'transport' => LucideIcons.bus, 'gift' => LucideIcons.gift, 'cart' || 'shopping' => LucideIcons.shoppingCart, 'phone' => LucideIcons.phone,
      'briefcase' || 'work' => LucideIcons.briefcase, 'graduation' || 'study' => LucideIcons.graduationCap, 'piggy' || 'savings' => LucideIcons.piggyBank,
      'receipt' || 'bill' => LucideIcons.receipt, 'smile' => LucideIcons.smile, 'leaf' => LucideIcons.leaf, 'pencil' || 'note' => LucideIcons.pencil,
      'shield' => LucideIcons.shield, 'coffee' => LucideIcons.coffee, 'plus' => LucideIcons.plus, 'health' => LucideIcons.heartPulse,
      'grid' => LucideIcons.layoutGrid, 'banknote' || 'income' => LucideIcons.banknote, 'zap' => LucideIcons.zap, 'tractor' => LucideIcons.tractor,
      'car' => LucideIcons.car, 'store' => LucideIcons.store, 'laptop' => LucideIcons.laptop, 'school' => LucideIcons.school,
      'heart-pulse' => LucideIcons.heartPulse, 'shopping-bag' => LucideIcons.shoppingBag, 'circle' => LucideIcons.circle, 'piggy-bank' => LucideIcons.piggyBank,
      'graduation-cap' => LucideIcons.graduationCap, 'sprout' => LucideIcons.sprout, 'sunrise' => LucideIcons.sunrise,
      'shopping-basket' => LucideIcons.shoppingBasket, 'moon-star' => LucideIcons.moonStar, 'wrench' => LucideIcons.wrench, 'circle-dot' => LucideIcons.circleDot,
      'trash-2' => LucideIcons.trash2, 'shirt' => LucideIcons.shirt, 'pill' => LucideIcons.pill, 'landmark' => LucideIcons.landmark, 'bike' => LucideIcons.bike,
      _ => LucideIcons.sparkles,
    };

IconData catIcon(String? c) => switch (c) {
      'FAITH' => LucideIcons.moon, 'HEALTH' => LucideIcons.droplet, 'FITNESS' => LucideIcons.dumbbell, 'FOOD' => LucideIcons.utensils,
      'STUDY' => LucideIcons.bookOpen, 'FINANCE' || 'MONEY' => LucideIcons.wallet, 'FAMILY' => LucideIcons.users, 'MIND' => LucideIcons.heart,
      'WORK' => LucideIcons.briefcase, 'SLEEP' => LucideIcons.bed, 'PHONE' => LucideIcons.smartphone, _ => LucideIcons.sparkles,
    };

// ---- Pictures ------------------------------------------------------------------------------------------------------

/// A photo or illustration from the backend. Shows a soft block while loading or when offline.
class Img extends StatelessWidget {
  const Img(this.name, {super.key, this.w, this.h, this.radius = 20, this.fit = BoxFit.cover, this.tint});
  final String? name;
  final double? w, h;
  final double radius;
  final BoxFit fit;
  final Color? tint;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final blank = Container(width: w, height: h, color: tint ?? ds.primarySoft, alignment: Alignment.center,
        child: Icon(LucideIcons.image, color: ds.accent.withValues(alpha: .5), size: 22));
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: name == null || name!.isEmpty
          ? blank
          : CachedNetworkImage(imageUrl: mediaUrl(name!), width: w, height: h, fit: fit, fadeInDuration: const Duration(milliseconds: 150),
              placeholder: (_, _) => Container(width: w, height: h, color: tint ?? ds.primarySoft), errorWidget: (_, _, _) => blank),
    );
  }
}

/// The DayScore mark: a soft ring with a tick, drawn in code so no image file is needed.
class Logo extends StatelessWidget {
  const Logo({super.key, this.size = 44, this.progress = .82, this.plain = false});
  final double size, progress;
  final bool plain;
  @override
  Widget build(BuildContext context) => CustomPaint(size: Size.square(size), painter: _LogoPainter(context.ds, progress, plain));
}

class _LogoPainter extends CustomPainter {
  _LogoPainter(this.ds, this.progress, this.plain);
  final Ds ds;
  final double progress;
  final bool plain;
  @override
  void paint(Canvas canvas, Size s) {
    final c = s.center(Offset.zero), r = s.width / 2, w = s.width * .11;
    final track = Paint()..style = PaintingStyle.stroke..strokeWidth = w..color = plain ? Colors.white24 : ds.primarySoft;
    final arc = Paint()..style = PaintingStyle.stroke..strokeWidth = w..strokeCap = StrokeCap.round..color = plain ? Colors.white : ds.accent;
    canvas.drawCircle(c, r - w / 2, track);
    canvas.drawArc(Rect.fromCircle(center: c, radius: r - w / 2), -math.pi / 2, math.pi * 2 * progress, false, arc);
    final tick = Paint()..style = PaintingStyle.stroke..strokeWidth = w..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round..color = plain ? Colors.white : Ds.warning;
    canvas.drawPath(Path()..moveTo(c.dx - r * .34, c.dy + r * .02)..lineTo(c.dx - r * .08, c.dy + r * .28)..lineTo(c.dx + r * .40, c.dy - r * .26), tick);
  }

  @override
  bool shouldRepaint(_LogoPainter o) => o.progress != progress || o.ds != ds;
}

// ---- Building blocks -----------------------------------------------------------------------------------------------

const gap4 = SizedBox(height: 4, width: 4), gap8 = SizedBox(height: 8, width: 8), gap12 = SizedBox(height: 12, width: 12);
const gap16 = SizedBox(height: 16, width: 16), gap24 = SizedBox(height: 24, width: 24);

/// Text helper: `Tx('Hello', (ty) => ty.titleS)`.
class Tx extends StatelessWidget {
  const Tx(this.text, this.style, {super.key, this.color, this.align, this.max});
  final String text;
  final TextStyle Function(Ty ty) style;
  final Color? color;
  final TextAlign? align;
  final int? max;
  @override
  Widget build(BuildContext context) {
    // Server texts may be in the other language than the app; use the matching font metrics.
    final bnText = RegExp(r'[ঀ-৿]').hasMatch(text);
    final s = style(Ty(bnText, context.ds));
    return Text(text, style: color == null ? s : s.copyWith(color: color), textAlign: align, maxLines: max, overflow: max == null ? null : TextOverflow.ellipsis);
  }
}

class Box extends StatelessWidget {
  const Box({super.key, required this.child, this.color, this.pad = const EdgeInsets.all(16), this.radius = 20, this.shadow = true, this.border, this.onTap});
  final Widget child;
  final Color? color, border;
  final EdgeInsets pad;
  final double radius;
  final bool shadow;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final plain = color == null;
    final r = BorderRadius.circular(radius);
    return DecoratedBox(
      decoration: BoxDecoration(color: color ?? ds.surface, borderRadius: r, boxShadow: plain && shadow ? ds.cardShadow : null,
          border: border != null ? Border.all(color: border!, width: 1.5) : null),
      child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: r, onTap: onTap, child: Padding(padding: pad, child: child))),
    );
  }
}

class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, this.size = 40, this.bg, this.fg});
  final IconData icon;
  final double size;
  final Color? bg, fg;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, alignment: Alignment.center,
      decoration: BoxDecoration(color: bg ?? context.ds.primarySoft, borderRadius: BorderRadius.circular(size * .32)),
      child: Icon(icon, size: size / 2, color: fg ?? context.ds.brand));
}

/// Soft colour pairs used for variety on cards and badges.
(Color, Color) tone(BuildContext c, int i) {
  final ds = c.ds;
  return switch (i % 4) { 0 => (ds.primarySoft, ds.brand), 1 => (ds.successSoft, ds.textSuccess), 2 => (ds.warningSoft, ds.dark ? Ds.warning : const Color(0xFFA9791A)), _ => (ds.infoSoft, Ds.info) };
}

enum BtnKind { primary, secondary, soft, text, danger }

class Btn extends StatelessWidget {
  const Btn(this.label, {super.key, this.onTap, this.kind = BtnKind.primary, this.busy = false, this.icon, this.wide = true});
  final String label;
  final VoidCallback? onTap;
  final BtnKind kind;
  final bool busy, wide;
  final IconData? icon;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final off = onTap == null && !busy;
    final (bg, fg, side) = switch (kind) {
      BtnKind.primary => (off ? ds.borderStrong : ds.primary, Ds.onPrimary, null),
      BtnKind.secondary => (ds.surface, ds.text, ds.borderStrong),
      BtnKind.soft => (ds.primarySoft, ds.brand, null),
      BtnKind.text => (Colors.transparent, ds.brand, null),
      BtnKind.danger => (ds.surface, Ds.danger, ds.borderStrong),
    };
    final h = kind == BtnKind.text ? 40.0 : 52.0;
    return Material(
      color: bg, shape: StadiumBorder(side: side == null ? BorderSide.none : BorderSide(color: side, width: 1.5)),
      child: InkWell(
        customBorder: const StadiumBorder(), onTap: busy ? null : onTap,
        child: Container(height: h, width: wide ? double.infinity : null, padding: const EdgeInsets.symmetric(horizontal: 22), alignment: wide ? Alignment.center : null,
          child: busy
              ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: fg))
              : Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
                  if (icon != null) ...[Icon(icon, size: 18, color: fg), const SizedBox(width: 8)],
                  Flexible(child: Tx(label, (ty) => kind == BtnKind.text ? ty.label : ty.titleS.copyWith(fontSize: 16), color: fg, max: 1)),
                ])),
      ),
    );
  }
}

class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.selected = false, this.onTap, this.icon});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Material(
      color: selected ? ds.primarySoft : ds.surface,
      shape: StadiumBorder(side: BorderSide(color: selected ? ds.accent : ds.border, width: 1.5)),
      child: InkWell(customBorder: const StadiumBorder(), onTap: onTap,
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9), child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 16, color: selected ? ds.brand : ds.icon), const SizedBox(width: 6)],
          Tx(label, (ty) => ty.label, color: selected ? ds.brand : ds.text),
        ]))),
    );
  }
}

/// A wrapping row of choice chips.
class Chips extends StatelessWidget {
  const Chips(this.labels, {super.key, required this.isOn, required this.onTap});
  final List<String> labels;
  final bool Function(int i) isOn;
  final void Function(int i) onTap;
  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, runSpacing: 8, children: [for (var i = 0; i < labels.length; i++) Pill(labels[i], selected: isOn(i), onTap: () => onTap(i))]);
}

class Sw extends StatelessWidget {
  const Sw(this.on, {super.key, this.onChanged});
  final bool on;
  final ValueChanged<bool>? onChanged;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(toggled: on, child: GestureDetector(
      onTap: onChanged == null ? null : () => onChanged!(!on), behavior: HitTestBehavior.opaque,
      child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: AnimatedContainer(
        duration: const Duration(milliseconds: 160), width: 46, height: 28, padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(color: on ? ds.accent : ds.borderStrong, borderRadius: BorderRadius.circular(14)),
        child: AnimatedAlign(duration: const Duration(milliseconds: 160), alignment: on ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(width: 22, height: 22, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle))),
      )),
    ));
  }
}

class RadioDot extends StatelessWidget {
  const RadioDot(this.on, {super.key});
  final bool on;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(width: 22, height: 22, alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: on ? ds.accent : ds.borderStrong, width: 2)),
        child: on ? Container(width: 12, height: 12, decoration: BoxDecoration(color: ds.accent, shape: BoxShape.circle)) : null);
  }
}

class CheckDot extends StatelessWidget {
  const CheckDot(this.on, {super.key, this.size = 26, this.square = false});
  final bool on, square;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(checked: on, child: AnimatedContainer(duration: const Duration(milliseconds: 160), width: size, height: size, alignment: Alignment.center,
        decoration: BoxDecoration(color: on ? Ds.success : Colors.transparent, borderRadius: BorderRadius.circular(square ? 7 : size),
            border: on ? null : Border.all(color: ds.borderStrong, width: 2)),
        child: on ? Icon(LucideIcons.check, size: size * .62, color: Colors.white) : null));
  }
}

/// A list row: leading icon or picture, title, small line, trailing text / chevron / switch.
class RowTile extends StatelessWidget {
  const RowTile(this.title, {super.key, this.sub, this.icon, this.image, this.lead, this.trail, this.trailText, this.chev = false, this.onTap, this.toneIndex = 0, this.trailColor, this.dim = false});
  final String title;
  final String? sub, image, trailText;
  final IconData? icon;
  final Widget? lead, trail;
  final bool chev, dim;
  final VoidCallback? onTap;
  final int toneIndex;
  final Color? trailColor;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final (bg, fg) = tone(context, toneIndex);
    return InkWell(
      onTap: onTap, borderRadius: BorderRadius.circular(12),
      child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
        if (lead != null) ...[lead!, gap12] else if (image != null) ...[Img(image, w: 48, h: 48, radius: 12), gap12] else if (icon != null) ...[IconBadge(icon!, bg: bg, fg: fg), gap12],
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(title, (ty) => ty.titleS.copyWith(fontSize: 16), color: dim ? ds.disabled : null),
          if (sub != null && sub!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Tx(sub!, (ty) => ty.caption, color: ds.text2)),
        ])),
        if (trailText != null) ...[gap8, Tx(trailText!, (ty) => ty.label, color: trailColor ?? ds.brand)],
        if (trail != null) ...[gap8, trail!],
        if (chev) ...[gap4, Icon(LucideIcons.chevronRight, size: 20, color: ds.icon)],
      ])),
    );
  }
}

/// A labelled text box, as in the Figma "Field" block.
class Field extends StatelessWidget {
  const Field(this.label, this.ctl, {super.key, this.hint, this.obscure = false, this.kb, this.lines = 1, this.onChanged, this.suffix, this.autofocus = false, this.action, this.onSubmit, this.readOnly = false, this.onTap});
  final String label;
  final TextEditingController ctl;
  final String? hint;
  final bool obscure, autofocus, readOnly;
  final TextInputType? kb;
  final int lines;
  final ValueChanged<String>? onChanged, onSubmit;
  final Widget? suffix;
  final TextInputAction? action;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds, ty = context.ty;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 10, 8, 8),
      decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: ds.border)),
      child: Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(label, (ty) => ty.caption, color: ds.text2),
          TextField(
            controller: ctl, obscureText: obscure, keyboardType: kb, maxLines: lines, minLines: 1, onChanged: onChanged, autofocus: autofocus,
            textInputAction: action, onSubmitted: onSubmit, readOnly: readOnly, onTap: onTap, style: ty.bodyL, cursorColor: ds.primary,
            decoration: InputDecoration(isDense: true, border: InputBorder.none, contentPadding: const EdgeInsets.symmetric(vertical: 4), hintText: hint, hintStyle: ty.bodyL.c(ds.disabled)),
          ),
        ])),
        if (suffix != null) suffix!,
      ]),
    );
  }
}

/// Section title with an optional action on the right.
class Sec extends StatelessWidget {
  const Sec(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) => Row(children: [
        Expanded(child: Tx(title, (ty) => ty.titleS)),
        if (action != null) InkWell(onTap: onAction, borderRadius: BorderRadius.circular(8), child: Padding(padding: const EdgeInsets.all(4), child: Tx(action!, (ty) => ty.label, color: context.ds.brand))),
      ]);
}

class Stats extends StatelessWidget {
  const Stats(this.items, {super.key, this.colored = false});
  final List<(String, String)> items;
  final bool colored;
  @override
  Widget build(BuildContext context) => IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (var i = 0; i < items.length; i++) ...[
          if (i > 0) gap12,
          Expanded(child: Box(pad: const EdgeInsets.all(12), radius: 16, color: colored ? tone(context, i == 0 ? 2 : i == 1 ? 0 : 3).$1 : null,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(items[i].$1, (ty) => ty.titleM), gap4, Tx(items[i].$2, (ty) => ty.caption, color: context.ds.text2)]))),
        ],
      ]));
}

class Bar extends StatelessWidget {
  const Bar(this.value, {super.key, this.color, this.h = 8, this.track});
  final double value, h;
  final Color? color, track;
  @override
  Widget build(BuildContext context) => ClipRRect(borderRadius: BorderRadius.circular(h), child: Stack(children: [
        Container(height: h, color: track ?? context.ds.primarySoft),
        FractionallySizedBox(widthFactor: value.clamp(0.0, 1.0).toDouble(), child: Container(height: h, decoration: BoxDecoration(color: color ?? context.ds.accent, borderRadius: BorderRadius.circular(h)))),
      ]));
}

/// Simple bar chart: values between 0 and 1, a label under each bar, one bar highlighted.
class Bars extends StatelessWidget {
  const Bars(this.values, this.labels, {super.key, this.highlight, this.h = 90});
  final List<double> values;
  final List<String> labels;
  final int? highlight;
  final double h;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.end, children: [
      for (var i = 0; i < values.length; i++)
        Column(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 26, height: math.max(6, values[i].clamp(0, 1) * h),
              decoration: BoxDecoration(color: values[i] <= 0 ? ds.muted : (i == (highlight ?? values.length - 1) ? ds.accent : ds.primarySoft), borderRadius: BorderRadius.circular(8))),
          const SizedBox(height: 6),
          Tx(i < labels.length ? labels[i] : '', (ty) => ty.caption, color: ds.text2),
        ]),
    ]);
  }
}

class Big extends StatelessWidget {
  const Big(this.value, {super.key, this.sub});
  final String value;
  final String? sub;
  @override
  Widget build(BuildContext context) => Column(children: [
        Tx(value, (ty) => ty.display, align: TextAlign.center),
        if (sub != null) Tx(sub!, (ty) => ty.bodyM, color: context.ds.text2, align: TextAlign.center),
      ]);
}

/// Coloured note card: title, body and a small footer line.
class NoteCard extends StatelessWidget {
  const NoteCard(this.title, this.body, {super.key, this.foot, this.color, this.onTap, this.icon});
  final String title, body;
  final String? foot;
  final Color? color;
  final VoidCallback? onTap;
  final IconData? icon;
  @override
  Widget build(BuildContext context) => SizedBox(width: double.infinity, child: Box(color: color ?? context.ds.primarySoft, onTap: onTap, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (icon != null) ...[IconBadge(icon!, bg: context.ds.surface), gap12],
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (title.isNotEmpty) Tx(title, (ty) => ty.titleS),
          if (body.isNotEmpty) Padding(padding: EdgeInsets.only(top: title.isEmpty ? 0 : 6), child: Tx(body, (ty) => ty.bodyM, color: context.ds.text2)),
          if (foot != null && foot!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Tx(foot!, (ty) => ty.caption, color: context.ds.text2)),
        ])),
      ])));
}

/// Card with a picture on top and two lines of text, used in two-column grids.
class PhotoCard extends StatelessWidget {
  const PhotoCard(this.image, this.title, this.sub, {super.key, this.onTap, this.h = 100, this.textBg});
  final String? image, sub;
  final String title;
  final VoidCallback? onTap;
  final double h;
  final Color? textBg;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return DecoratedBox(
      decoration: BoxDecoration(color: textBg ?? ds.surface, borderRadius: BorderRadius.circular(20), boxShadow: ds.cardShadow),
      child: ClipRRect(borderRadius: BorderRadius.circular(20), child: Material(type: MaterialType.transparency, child: InkWell(onTap: onTap, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Img(image, h: h, radius: 0),
        Padding(padding: const EdgeInsets.fromLTRB(12, 10, 12, 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(title, (ty) => ty.titleS.copyWith(fontSize: 16), max: 2),
          if (sub != null) Padding(padding: const EdgeInsets.only(top: 2), child: Tx(sub!, (ty) => ty.caption, color: ds.text2, max: 2)),
        ])),
      ])))),
    );
  }
}

/// Lays children out in rows of two with equal widths.
class Grid2 extends StatelessWidget {
  const Grid2(this.children, {super.key, this.cols = 2});
  final List<Widget> children;
  final int cols;
  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < children.length; i += cols) ...[
          if (i > 0) gap12,
          IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (var j = i; j < i + cols; j++) ...[if (j > i) gap12, Expanded(child: j < children.length ? children[j] : const SizedBox())],
          ])),
        ],
      ]);
}

class ScoreRing extends StatelessWidget {
  const ScoreRing(this.score, {super.key, this.size = 92, this.label});
  final int score;
  final double size;
  final String? label;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: score / 100), duration: const Duration(milliseconds: 700), curve: Curves.easeOutCubic,
      builder: (_, v, _) => SizedBox.square(dimension: size, child: Stack(alignment: Alignment.center, children: [
        SizedBox.square(dimension: size, child: CircularProgressIndicator(value: 1, strokeWidth: size * .1, color: ds.primarySoft)),
        SizedBox.square(dimension: size, child: CircularProgressIndicator(value: v, strokeWidth: size * .1, color: ds.accent, strokeCap: StrokeCap.round)),
        Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(n(score), (ty) => ty.titleL.copyWith(fontSize: size * .3, height: 1.1)),
          if (label != null) Tx(label!, (ty) => ty.caption.copyWith(fontSize: 9), color: ds.text2),
        ]),
      ])),
    );
  }
}

/// One task of the day with its tick circle and points.
class TaskCard extends StatelessWidget {
  const TaskCard(this.task, {super.key, required this.onToggle, this.onMore, this.onWhy, this.waiting = false});
  final Map task;
  final VoidCallback onToggle;
  final VoidCallback? onMore;
  /// Phase 4 11.3: one tap opens the "why" card.
  final VoidCallback? onWhy;
  final bool waiting;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final status = task['status'], done = status == 'DONE', rested = status == 'RESTED' || status == 'MOVED' || status == 'PAUSED';
    final time = clock(task['time']);
    final sub = [if (time.isNotEmpty) time, if (waiting) t('Waiting to sync', 'সিঙ্কের অপেক্ষায়') else if (rested) (status == 'MOVED' ? t('Moved to tomorrow', 'আগামীকালে সরানো') : status == 'PAUSED' ? t('Paused', 'বিরতি') : t('Rested', 'বিশ্রাম')) else catName(task['category'])].join(' · ');
    return Box(
      pad: const EdgeInsets.fromLTRB(4, 4, 14, 4), onTap: onMore,
      child: Row(children: [
        Semantics(button: true, checked: done, label: done ? t('Done: ${lx(task['title'])}. Tap to undo', 'হয়েছে: ${lx(task['title'])}। ফেরাতে চাপুন') : t('Mark done: ${lx(task['title'])}', 'হয়েছে চিহ্ন দিন: ${lx(task['title'])}'),
            excludeSemantics: true, child: InkWell(customBorder: const CircleBorder(), onTap: onToggle, child: Padding(padding: const EdgeInsets.all(12), child: CheckDot(done)))),
        Expanded(child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(task['title']), (ty) => ty.bodyM.copyWith(fontWeight: FontWeight.w600), color: rested ? ds.disabled : null),
          const SizedBox(height: 2),
          Tx(sub, (ty) => ty.caption, color: ds.text2),
        ]))),
        if (onWhy != null) Semantics(button: true, label: t('Why this task?', 'কেন এই কাজ?'), excludeSemantics: true, child: InkWell(customBorder: const CircleBorder(), onTap: onWhy,
            child: Padding(padding: const EdgeInsets.all(8), child: Icon(LucideIcons.info, size: 18, color: ds.icon)))),
        Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: done ? ds.successSoft : ds.primarySoft, borderRadius: BorderRadius.circular(10)),
            child: Tx('+${n(task['weight'] ?? 0)}', (ty) => ty.caption, color: done ? ds.textSuccess : ds.brand)),
      ]),
    );
  }
}

/// Step dots at the top of the first-run screens.
class StepBar extends StatelessWidget {
  const StepBar(this.step, this.total, {super.key});
  final int step, total;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (var i = 0; i < total; i++) Expanded(child: Container(height: 4, margin: EdgeInsets.only(right: i == total - 1 ? 0 : 6),
            decoration: BoxDecoration(color: i < step ? context.ds.accent : context.ds.border, borderRadius: BorderRadius.circular(2)))),
      ]);
}

class CircleBtn extends StatelessWidget {
  const CircleBtn(this.icon, {super.key, this.onTap, this.filled = false, this.size = 40, this.dot = false, this.label});
  final IconData icon;
  /// Screen-reader label; common icons get one automatically.
  final String? label;
  final VoidCallback? onTap;
  final bool filled, dot;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(button: true, label: label ?? iconLabel(icon), excludeSemantics: true, child: Stack(children: [
      Material(color: filled ? ds.primary : ds.surface, shape: filled ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)) : const CircleBorder(), elevation: 0,
          child: InkWell(customBorder: filled ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)) : const CircleBorder(), onTap: onTap,
              child: SizedBox.square(dimension: size, child: Icon(icon, size: 20, color: filled ? Colors.white : ds.icon)))),
      if (dot) Positioned(right: 9, top: 9, child: Container(width: 9, height: 9, decoration: BoxDecoration(color: Ds.danger, shape: BoxShape.circle, border: Border.all(color: ds.surface, width: 1.5)))),
    ]));
  }
}

/// Spoken names for icon-only buttons (screen readers).
String? iconLabel(IconData i) {
  if (i == LucideIcons.chevronLeft || i == LucideIcons.arrowLeft) return t('Back', 'পেছনে');
  if (i == LucideIcons.x) return t('Close', 'বন্ধ');
  if (i == LucideIcons.plus) return t('Add', 'যোগ করুন');
  if (i == LucideIcons.bell) return t('Notifications', 'নোটিফিকেশন');
  if (i == LucideIcons.settings) return t('Settings', 'সেটিংস');
  if (i == LucideIcons.search) return t('Search', 'খুঁজুন');
  if (i == LucideIcons.pencil || i == LucideIcons.pen) return t('Edit', 'সম্পাদনা');
  if (i == LucideIcons.trash2) return t('Delete', 'মুছুন');
  if (i == LucideIcons.share2) return t('Share', 'শেয়ার');
  if (i == LucideIcons.play) return t('Play', 'চালান');
  if (i == LucideIcons.pause) return t('Pause', 'থামান');
  if (i == LucideIcons.skipForward) return t('Next', 'পরেরটি');
  if (i == LucideIcons.skipBack) return t('Previous', 'আগেরটি');
  if (i == LucideIcons.volume2) return t('Read aloud', 'পড়ে শোনান');
  if (i == LucideIcons.ellipsis || i == LucideIcons.ellipsisVertical) return t('More options', 'আরও');
  if (i == LucideIcons.calendar) return t('Calendar', 'ক্যালেন্ডার');
  if (i == LucideIcons.refreshCw) return t('Refresh', 'রিফ্রেশ');
  return null;
}

// ---- Page shells ---------------------------------------------------------------------------------------------------

/// Standard screen: either a big heading (tab pages) or a back bar (inner pages), a scrolling column with 16px gaps,
/// and an optional fixed bottom area for the main button.
class Screen extends StatelessWidget {
  const Screen({super.key, this.title, this.sub, this.over, this.back = false, this.action, this.onAction, this.actionIcon, this.header,
      required this.children, this.bottom, this.onRefresh, this.gap = 16, this.top, this.onBack});
  final String? title, sub, over, action;
  final bool back;
  final VoidCallback? onAction, onBack;
  final IconData? actionIcon;
  final Widget? header, top;
  final List<Widget> children;
  final List<Widget>? bottom;
  final Future<void> Function()? onRefresh;
  final double gap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final actionW = actionIcon != null
        ? CircleBtn(actionIcon!, onTap: onAction, filled: true)
        : action != null ? InkWell(onTap: onAction, borderRadius: BorderRadius.circular(8), child: Padding(padding: const EdgeInsets.all(6), child: Tx(action!, (ty) => ty.label, color: ds.brand))) : null;
    final head = back
        ? Row(children: [
            CircleBtn(LucideIcons.chevronLeft, onTap: onBack ?? () => context.canPop() ? context.pop() : context.go('/home')), gap12,
            Expanded(child: Tx(title ?? '', (ty) => ty.titleM, max: 1)), ?actionW,
          ])
        : title == null ? null : Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (over != null) Padding(padding: const EdgeInsets.only(bottom: 2), child: Tx(over!, (ty) => ty.caption, color: ds.text2)),
              Tx(title!, (ty) => ty.titleL),
              if (sub != null) Padding(padding: const EdgeInsets.only(top: 4), child: Tx(sub!, (ty) => ty.bodyM, color: ds.text2)),
            ])),
            ?actionW,
          ]);
    final items = [?top, ?head, ?header, ...children];
    Widget list = ListView.separated(
      padding: EdgeInsets.fromLTRB(16, 16, 16, bottom == null ? 24 : 12), itemCount: items.length,
      separatorBuilder: (_, _) => SizedBox(height: gap), itemBuilder: (_, i) => items[i],
    );
    if (onRefresh != null) list = RefreshIndicator(onRefresh: onRefresh!, color: ds.primary, backgroundColor: ds.surface, child: list);
    return Scaffold(
      backgroundColor: ds.canvas,
      body: SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
        Expanded(child: list),
        if (bottom != null) SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 14), child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (var i = 0; i < bottom!.length; i++) ...[if (i > 0) gap8, bottom![i]],
        ]))),
      ])))),
    );
  }
}

/// Loads one backend path and shows a spinner, the friendly error page, or the content.
class Load extends ConsumerWidget {
  const Load(this.path, this.builder, {super.key, this.bare = false});
  final String path;
  final Widget Function(dynamic data) builder;
  final bool bare;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final v = ref.watch(getProvider(path));
    if (v.hasValue) return builder(v.value);
    if (v.hasError) {
      final err = v.error;
      final off = err is ApiError && err.offline;
      final body = StateView(
        icon: off ? LucideIcons.wifiOff : LucideIcons.cloudAlert,
        title: off ? t('You are offline', 'আপনি অফলাইনে আছেন') : t('Something went wrong', 'কিছু একটা ঠিক হয়নি'),
        body: off ? t('DayScore needs the internet. Check your connection and try again.', 'DayScore চালাতে ইন্টারনেট লাগে। সংযোগ দেখে আবার চেষ্টা করুন।') : t('It is not you, it is us. Please try again in a moment.', 'ভুলটা আমাদের। একটু পরে আবার চেষ্টা করুন।'),
        action: t('Try again', 'আবার চেষ্টা করুন'), onAction: () => ref.invalidate(getProvider(path)),
      );
      return bare ? body : Scaffold(backgroundColor: context.ds.canvas, body: SafeArea(child: body));
    }
    final spin = Center(child: SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3, color: context.ds.accent)));
    return bare ? Padding(padding: const EdgeInsets.all(32), child: spin) : Scaffold(backgroundColor: context.ds.canvas, body: spin);
  }
}

/// Empty, error and "coming soon" pages share this layout.
class StateView extends StatelessWidget {
  const StateView({super.key, required this.icon, required this.title, required this.body, this.action, this.onAction, this.image});
  final IconData icon;
  final String title, body;
  final String? action, image;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
      if (image != null) Img(image, w: 240, h: 200, fit: BoxFit.contain, tint: Colors.transparent) else Container(width: 96, height: 96, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Icon(icon, size: 40, color: ds.accent)),
      gap24,
      Tx(title, (ty) => ty.titleM, align: TextAlign.center), gap8,
      Tx(body, (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
      if (action != null) ...[gap24, Btn(action!, onTap: onAction, wide: false)],
    ])));
  }
}

/// Small empty state used inside lists.
class Empty extends StatelessWidget {
  const Empty(this.title, this.body, {super.key, this.icon = LucideIcons.leaf});
  final String title, body;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(vertical: 28), child: Column(children: [
        IconBadge(icon, size: 64), gap12, Tx(title, (ty) => ty.titleS, align: TextAlign.center), gap4,
        Tx(body, (ty) => ty.bodyM, color: context.ds.text2, align: TextAlign.center),
      ]));
}

void toast(BuildContext context, String msg) => ScaffoldMessenger.of(context)..hideCurrentSnackBar()..showSnackBar(SnackBar(content: Text(msg), duration: const Duration(seconds: 2)));

/// Runs a change, shows the error as a small message, and returns whether it worked.
Future<bool> attempt(BuildContext context, Future<void> Function() run) async {
  try {
    await run();
    return true;
  } on ApiError catch (e) {
    if (context.mounted) toast(context, e.offline ? t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।') : e.message);
    return false;
  }
}

Future<bool> confirm(BuildContext context, String title, String body, String yes, {bool danger = false}) async {
  final r = await showDialog<bool>(context: context, builder: (c) => AlertDialog(
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)), title: Text(title), content: Text(body),
    actions: [
      TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('Cancel', 'বাতিল'), style: TextStyle(color: c.ds.text2))),
      TextButton(onPressed: () => Navigator.pop(c, true), child: Text(yes, style: TextStyle(color: danger ? Ds.danger : c.ds.brand, fontWeight: FontWeight.w700))),
    ],
  ));
  return r == true;
}

/// Bottom sheet with the app's look.
Future<T?> sheet<T>(BuildContext context, Widget Function(BuildContext c) builder) => showModalBottomSheet<T>(
    context: context, isScrollControlled: true, useRootNavigator: true,
    builder: (c) => SafeArea(child: Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(c).bottom), child: builder(c))));

Future<String?> pickTime(BuildContext context, String? current) async {
  final p = (current ?? '07:00').split(':');
  final r = await showTimePicker(context: context, initialTime: TimeOfDay(hour: int.tryParse(p[0]) ?? 7, minute: int.tryParse(p.length > 1 ? p[1] : '0') ?? 0));
  return r == null ? null : '${r.hour.toString().padLeft(2, '0')}:${r.minute.toString().padLeft(2, '0')}';
}
