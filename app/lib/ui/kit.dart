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
import 'ds.dart';

export 'package:flutter_riverpod/flutter_riverpod.dart';
export 'package:go_router/go_router.dart';
export 'package:lucide_icons_flutter/lucide_icons.dart';
export 'package:material_ui/material_ui.dart';

export '../core/api.dart';
export '../core/features.dart';
export '../core/i18n.dart';
export '../core/state.dart';
export '../core/theme.dart';
export 'ds.dart';
export 'faith_art.dart';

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
      'graduation-cap' => LucideIcons.graduationCap, 'sprout' => LucideIcons.sprout, 'sunrise' => LucideIcons.sunrise, 'flag' => LucideIcons.flag, 'flower' => LucideIcons.flower, 'flower-2' => LucideIcons.flower2,
      'shopping-basket' => LucideIcons.shoppingBasket, 'moon-star' => LucideIcons.moonStar, 'wrench' => LucideIcons.wrench, 'circle-dot' => LucideIcons.circleDot,
      'trash-2' => LucideIcons.trash2, 'shirt' => LucideIcons.shirt, 'pill' => LucideIcons.pill, 'landmark' => LucideIcons.landmark, 'bike' => LucideIcons.bike,
      'droplets' => LucideIcons.droplets, 'eye' => LucideIcons.eye, 'list-checks' => LucideIcons.listChecks, 'phone-off' => LucideIcons.phoneOff, 'brain' => LucideIcons.brain, 'book-open' => LucideIcons.bookOpen, 'activity' => LucideIcons.activity, 'wind' => LucideIcons.wind, 'calendar-heart' => LucideIcons.calendarHeart, 'cup-soda' => LucideIcons.cupSoda, 'smartphone' => LucideIcons.smartphone, 'soup' => LucideIcons.soup, 'thermometer' => LucideIcons.thermometer, 'timer' => LucideIcons.timer,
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
  const Box({super.key, required this.child, this.color, this.pad = const EdgeInsets.all(16), this.radius = 20, this.shadow = false, this.border, this.onTap, this.onLongPress});
  final Widget child;
  final Color? color, border;
  final EdgeInsets pad;
  final double radius;
  /// Figma cards are flat on bg/page; only hero cards (ScoreCard) carry the soft shadow.
  final bool shadow;
  final VoidCallback? onTap, onLongPress;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final r = BorderRadius.circular(radius);
    return DecoratedBox(
      decoration: BoxDecoration(color: color ?? ds.surface, borderRadius: r, boxShadow: shadow ? ds.cardShadow : null,
          border: border != null ? Border.all(color: border!, width: 1.5) : null),
      child: Material(type: MaterialType.transparency, child: InkWell(borderRadius: r, onTap: onTap, onLongPress: onLongPress, child: Padding(padding: pad, child: child))),
    );
  }
}

/// Icon in a soft round badge (Figma ListRow / SelectCard badge).
class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, this.size = 40, this.bg, this.fg});
  final IconData icon;
  final double size;
  final Color? bg, fg;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, alignment: Alignment.center,
      decoration: BoxDecoration(color: bg ?? context.ds.primarySoft, shape: BoxShape.circle),
      child: Icon(icon, size: size / 2, color: fg ?? context.ds.brand));
}

/// Soft colour pairs used for variety on cards and badges, all from the Figma tokens.
(Color, Color) tone(BuildContext c, int i) {
  final ds = c.ds;
  return switch (i % 4) {
    0 => (ds.primarySoft, ds.brand),
    1 => (ds.successSoft, ds.textSuccess),
    2 => (ds.accentSoft, ds.accentStrong),
    _ => (ds.muted, ds.text),
  };
}

/// Figma Button: primary = black pill (bg/inverse), secondary = soft brand fill, ghost = outline, onBrand = white.
/// `secondary` keeps its old meaning (outline) so existing screens map to Figma Ghost.
enum BtnKind { primary, secondary, soft, text, danger, onBrand }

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
      BtnKind.primary => (off ? ds.track : ds.inverse, off ? ds.disabled : ds.onInverse, null),
      BtnKind.secondary => (Colors.transparent, ds.text, ds.border),
      BtnKind.soft => (ds.primarySoft, ds.brand, null),
      BtnKind.text => (Colors.transparent, ds.brand, null),
      BtnKind.danger => (Ds.danger, Colors.white, null),
      BtnKind.onBrand => (Colors.white, const Color(0xFF121217), null),
    };
    final h = kind == BtnKind.text ? 40.0 : 52.0;
    return Material(
      color: bg, shape: StadiumBorder(side: side == null ? BorderSide.none : BorderSide(color: side, width: 1.5)),
      child: InkWell(
        customBorder: const StadiumBorder(), onTap: busy ? null : onTap,
        child: Container(height: h, width: wide ? double.infinity : null, padding: const EdgeInsets.symmetric(horizontal: 24), alignment: wide ? Alignment.center : null,
          child: busy
              ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: fg))
              : Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
                  if (icon != null) ...[Icon(icon, size: 18, color: fg), const SizedBox(width: 8)],
                  Flexible(child: Tx(label, (ty) => kind == BtnKind.text ? ty.label : ty.button, color: fg, max: 1)),
                ])),
      ),
    );
  }
}

/// Figma Chip: surface with a subtle border; selected = brand fill with white text.
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.selected = false, this.onTap, this.icon});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final fg = selected ? Colors.white : ds.text;
    return Material(
      color: selected ? ds.primary : ds.surface,
      shape: StadiumBorder(side: selected ? BorderSide.none : BorderSide(color: ds.border, width: 1.5)),
      child: InkWell(customBorder: const StadiumBorder(), onTap: onTap,
        child: Padding(padding: EdgeInsets.symmetric(horizontal: 16, vertical: selected ? 9.5 : 8), child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 16, color: fg), const SizedBox(width: 6)],
          Tx(label, (ty) => ty.bodyM, color: fg),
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

/// Figma Toggle: 48 × 28, brand when on, track/empty when off.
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
        duration: const Duration(milliseconds: 160), width: 48, height: 28, padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(color: on ? ds.primary : ds.track, borderRadius: BorderRadius.circular(14)),
        child: AnimatedAlign(duration: const Duration(milliseconds: 160), alignment: on ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(width: 22, height: 22, decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle,
                boxShadow: [BoxShadow(color: Color(0x26000000), blurRadius: 2, offset: Offset(0, 1))]))),
      )),
    ));
  }
}

/// Figma SelectCard radio: 22, track ring when off, brand fill with a white tick when on.
class RadioDot extends StatelessWidget {
  const RadioDot(this.on, {super.key});
  final bool on;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(width: 22, height: 22, alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, color: on ? ds.primary : null, border: on ? null : Border.all(color: ds.track, width: 2)),
        child: on ? const Icon(LucideIcons.check, size: 14, color: Colors.white) : null);
  }
}

/// Figma TaskRow check: 28 round, brand fill with a white tick when done, track ring when pending.
class CheckDot extends StatelessWidget {
  const CheckDot(this.on, {super.key, this.size = 28, this.square = false});
  final bool on, square;
  final double size;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(checked: on, child: AnimatedContainer(duration: const Duration(milliseconds: 160), width: size, height: size, alignment: Alignment.center,
        decoration: BoxDecoration(color: on ? ds.primary : Colors.transparent, borderRadius: BorderRadius.circular(square ? 8 : size),
            border: on ? null : Border.all(color: ds.track, width: 2)),
        child: on ? Icon(LucideIcons.check, size: size * .58, color: Colors.white) : null));
  }
}

/// Figma ListRow: icon in a soft circle, title, helper line, value and chevron.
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
    return InkWell(
      onTap: onTap, borderRadius: BorderRadius.circular(14),
      child: Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
        if (lead != null) ...[lead!, gap12] else if (image != null) ...[Img(image, w: 48, h: 48, radius: 14), gap12] else if (icon != null) ...[IconBadge(icon!), gap12],
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(title, (ty) => ty.titleS, color: dim ? ds.disabled : null),
          if (sub != null && sub!.isNotEmpty) Tx(sub!, (ty) => ty.bodyS, color: ds.text2),
        ])),
        if (trailText != null) ...[gap8, Tx(trailText!, (ty) => ty.bodyM, color: trailColor ?? ds.text2)],
        if (trail != null) ...[gap8, trail!],
        if (chev) ...[gap4, Icon(LucideIcons.chevronRight, size: 20, color: ds.text2)],
      ])),
    );
  }
}

/// Figma Input: a 54 px pill with a subtle border; the label sits above it as a caption.
class Field extends StatelessWidget {
  const Field(this.label, this.ctl, {super.key, this.hint, this.obscure = false, this.kb, this.lines = 1, this.onChanged, this.suffix, this.autofocus = false, this.action, this.onSubmit, this.readOnly = false, this.onTap, this.prefix});
  final String label;
  final TextEditingController ctl;
  final String? hint;
  /// Text before a divider inside the pill, e.g. "+৮৮০" on the phone input.
  final String? prefix;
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
    final multi = lines > 1;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
      if (label.isNotEmpty) Padding(padding: const EdgeInsets.only(left: 4, bottom: 6), child: Tx(label, (ty) => ty.caption, color: ds.text2)),
      Container(
        constraints: const BoxConstraints(minHeight: 54), padding: EdgeInsets.fromLTRB(20, multi ? 10 : 0, suffix == null ? 20 : 8, multi ? 10 : 0),
        decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(multi ? 20 : 27), border: Border.all(color: ds.border, width: 1.5)),
        child: Row(children: [
          if (prefix != null) ...[Tx(prefix!, (ty) => ty.titleS), const SizedBox(width: 10), Container(width: 1, height: 20, color: ds.border), const SizedBox(width: 10)],
          Expanded(child: TextField(
            controller: ctl, obscureText: obscure, keyboardType: kb, maxLines: lines, minLines: 1, onChanged: onChanged, autofocus: autofocus,
            textInputAction: action, onSubmitted: onSubmit, readOnly: readOnly, onTap: onTap, style: ty.bodyM, cursorColor: ds.primary,
            decoration: InputDecoration(isDense: true, filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none,
                contentPadding: const EdgeInsets.symmetric(vertical: 14), hintText: hint, hintStyle: ty.bodyM.c(ds.disabled)),
          )),
          if (suffix != null) suffix!,
        ]),
      ),
    ]);
  }
}

/// Section heading (Figma H2) with an optional caption or link on the right.
class Sec extends StatelessWidget {
  const Sec(this.title, {super.key, this.action, this.onAction, this.sub});
  final String title;
  final String? action, sub;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Tx(title, (ty) => ty.titleM)),
          if (action != null) InkWell(onTap: onAction, borderRadius: BorderRadius.circular(8), child: Padding(padding: const EdgeInsets.all(4),
              child: Tx(action!, (ty) => onAction == null ? ty.caption : ty.label.copyWith(fontSize: 13), color: onAction == null ? context.ds.text2 : context.ds.brand))),
        ]),
        if (sub != null) Tx(sub!, (ty) => ty.bodyS),
      ]);
}

/// A row of Figma StatTiles.
class Stats extends StatelessWidget {
  const Stats(this.items, {super.key, this.colored = false, this.icons});
  final List<(String, String)> items;
  final List<IconData>? icons;
  final bool colored;
  @override
  Widget build(BuildContext context) => IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (var i = 0; i < items.length; i++) ...[
          if (i > 0) const SizedBox(width: 10),
          Expanded(child: StatTile(items[i].$1, items[i].$2, icon: icons != null && i < icons!.length ? icons![i] : null)),
        ],
      ]));
}

/// Figma StatTile: optional icon in a soft square, value (Title) and label (Caption).
class StatTile extends StatelessWidget {
  const StatTile(this.value, this.label, {super.key, this.icon, this.onTap});
  final String value, label;
  final IconData? icon;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Box(pad: const EdgeInsets.all(14), radius: 20, onTap: onTap, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (icon != null) ...[
        Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, size: 20, color: ds.brand)),
        gap8,
      ],
      Tx(value, (ty) => ty.titleS),
      Tx(label, (ty) => ty.caption, color: ds.text2),
    ]));
  }
}

/// Progress track (Figma track/empty with a brand fill, 6 px).
class Bar extends StatelessWidget {
  const Bar(this.value, {super.key, this.color, this.h = 6, this.track});
  final double value, h;
  final Color? color, track;
  @override
  Widget build(BuildContext context) => ClipRRect(borderRadius: BorderRadius.circular(h), child: Stack(children: [
        Container(height: h, color: track ?? context.ds.track),
        FractionallySizedBox(widthFactor: value.clamp(0.0, 1.0).toDouble(), child: Container(height: h, decoration: BoxDecoration(color: color ?? context.ds.primary, borderRadius: BorderRadius.circular(h)))),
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
              decoration: BoxDecoration(color: values[i] <= 0 ? ds.track : (i == (highlight ?? values.length - 1) ? ds.primary : ds.primarySoft), borderRadius: BorderRadius.circular(8))),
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
        SizedBox.square(dimension: size, child: CircularProgressIndicator(value: 1, strokeWidth: size * .1, color: ds.track)),
        SizedBox.square(dimension: size, child: CircularProgressIndicator(value: v, strokeWidth: size * .1, color: ds.primary, strokeCap: StrokeCap.round)),
        Column(mainAxisSize: MainAxisSize.min, children: [
          Tx(n(score), (ty) => ty.titleL.copyWith(fontSize: size * .3, height: 1.1)),
          if (label != null) Tx(label!, (ty) => ty.caption.copyWith(fontSize: 9), color: ds.text2),
        ]),
      ])),
    );
  }
}

/// One task of the day as a Figma TaskRow: round tick, title, time on the right.
/// Tap opens the task (why card and details); long-press opens the actions.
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
    final note = waiting ? t('Waiting to sync', 'সিঙ্কের অপেক্ষায়') : rested ? (status == 'MOVED' ? t('Moved to tomorrow', 'আগামীকালে সরানো') : status == 'PAUSED' ? t('Paused', 'বিরতি') : t('Rested', 'বিশ্রাম')) : null;
    return Box(
      pad: const EdgeInsets.fromLTRB(4, 2, 14, 2), radius: 14, onTap: onWhy ?? onMore, onLongPress: onMore,
      child: Row(children: [
        Semantics(button: true, checked: done, label: done ? t('Done: ${lx(task['title'])}. Tap to undo', 'হয়েছে: ${lx(task['title'])}। ফেরাতে চাপুন') : t('Mark done: ${lx(task['title'])}', 'হয়েছে চিহ্ন দিন: ${lx(task['title'])}'),
            excludeSemantics: true, child: InkWell(customBorder: const CircleBorder(), onTap: onToggle, child: Padding(padding: const EdgeInsets.all(10), child: CheckDot(done)))),
        Expanded(child: Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(lx(task['title']), (ty) => ty.titleS, color: rested ? ds.disabled : null),
          if (note != null) Tx(note, (ty) => ty.caption, color: ds.text2),
        ]))),
        if (task['mode'] == 'COUNT' && task['target'] != null && !done) ...[gap8, Tx(t('${task['progress'] ?? 0}/${task['target']}', '${n(task['progress'] ?? 0)}/${n(task['target'])}'), (ty) => ty.caption, color: ds.primary)],
        if (time.isNotEmpty) ...[gap8, Tx(time, (ty) => ty.caption, color: ds.text2)],
      ]),
    );
  }
}

/// Chapter progress at the top of the first-run screens (Figma onboarding header).
class StepBar extends StatelessWidget {
  const StepBar(this.step, this.total, {super.key});
  final int step, total;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (var i = 0; i < total; i++) Expanded(child: AnimatedContainer(duration: const Duration(milliseconds: 200), height: 6, margin: EdgeInsets.only(right: i == total - 1 ? 0 : 6),
            decoration: BoxDecoration(color: i < step ? context.ds.primary : context.ds.track, borderRadius: BorderRadius.circular(3)))),
      ]);
}

/// Round icon button: surface circle (header bell), or the brand square when `filled`.
class CircleBtn extends StatelessWidget {
  const CircleBtn(this.icon, {super.key, this.onTap, this.filled = false, this.size = 44, this.dot = false, this.label, this.bg});
  final IconData icon;
  /// Screen-reader label; common icons get one automatically.
  final String? label;
  final VoidCallback? onTap;
  final bool filled, dot;
  final double size;
  final Color? bg;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Semantics(button: true, label: label ?? iconLabel(icon), excludeSemantics: true, child: Stack(children: [
      Material(color: filled ? ds.inverse : (bg ?? ds.surface), shape: const CircleBorder(), elevation: 0,
          child: InkWell(customBorder: const CircleBorder(), onTap: onTap,
              child: SizedBox.square(dimension: size, child: Icon(icon, size: size * .5, color: filled ? ds.onInverse : ds.icon)))),
      if (dot) Positioned(right: size * .24, top: size * .22, child: Container(width: 9, height: 9, decoration: BoxDecoration(color: Ds.danger, shape: BoxShape.circle, border: Border.all(color: ds.surface, width: 1.5)))),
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
        ? CircleBtn(actionIcon!, onTap: onAction, size: 40, bg: back ? ds.muted : null)
        : action != null ? InkWell(onTap: onAction, borderRadius: BorderRadius.circular(8), child: Padding(padding: const EdgeInsets.all(6), child: Tx(action!, (ty) => ty.label, color: ds.brand))) : null;
    // Figma AppBar: 40 px back button on surface-2, title centred (Title 16), a 40 px spacer or action on the right.
    final head = back
        ? SizedBox(height: 44, child: Row(children: [
            CircleBtn(LucideIcons.chevronLeft, size: 40, bg: ds.muted, onTap: onBack ?? () => context.canPop() ? context.pop() : context.go('/home')), gap8,
            Expanded(child: Tx(title ?? '', (ty) => ty.titleS, max: 1, align: TextAlign.center)), gap8,
            actionW ?? const SizedBox(width: 40),
          ]))
        : title == null ? null : Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (over != null) Tx(over!, (ty) => ty.bodyS, color: ds.text2),
              Tx(title!, (ty) => ty.display),
              if (sub != null) Padding(padding: const EdgeInsets.only(top: 4), child: Tx(sub!, (ty) => ty.bodyS, color: ds.text2)),
            ])),
            ?actionW,
          ]);
    final items = [?top, ?head, ?header, ...children];
    Widget list = ListView.separated(
      padding: EdgeInsets.fromLTRB(16, 8, 16, bottom == null ? 24 : 12), itemCount: items.length,
      separatorBuilder: (_, _) => SizedBox(height: gap), itemBuilder: (_, i) => items[i],
    );
    if (onRefresh != null) list = RefreshIndicator(onRefresh: onRefresh!, color: ds.primary, backgroundColor: ds.surface, child: list);
    return Scaffold(
      backgroundColor: ds.canvas,
      body: SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
        Expanded(child: list),
        if (bottom != null) SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 16), child: Column(mainAxisSize: MainAxisSize.min, children: [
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
    return bare ? Padding(padding: const EdgeInsets.all(32), child: spin) : Scaffold(backgroundColor: context.ds.canvas, body: const SafeArea(child: Skeleton()));
  }
}

/// Figma S03: soft placeholder blocks while a page loads (a big card, a label, four tiles, list rows), gently pulsing.
class Skeleton extends StatefulWidget {
  const Skeleton({super.key});
  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);
  @override
  void dispose() { _c.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    Widget b(double h, {double? w, double r = 16}) => Container(height: h, width: w, decoration: BoxDecoration(color: ds.muted, borderRadius: BorderRadius.circular(r)));
    return Semantics(label: t('Loading', 'লোড হচ্ছে'), child: FadeTransition(opacity: Tween(begin: .55, end: 1.0).animate(_c), child: ListView(
      physics: const NeverScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(16, 56, 16, 16), children: [
        b(200, r: 28), gap24, Align(alignment: Alignment.centerLeft, child: b(22, w: 190, r: 8)), gap16,
        Row(children: [for (var i = 0; i < 4; i++) ...[if (i > 0) gap12, Expanded(child: b(92, r: 20))]]), gap24,
        Align(alignment: Alignment.centerLeft, child: b(22, w: 160, r: 8)), gap16,
        for (var i = 0; i < 4; i++) ...[b(56, r: 16), gap16],
      ],
    )));
  }
}

/// Empty, error and "coming soon" pages share the Figma EmptyState: companion, H2 title, body, optional black button.
class StateView extends StatelessWidget {
  const StateView({super.key, required this.icon, required this.title, required this.body, this.action, this.onAction, this.image, this.mood = 'calm'});
  final IconData icon;
  final String title, body;
  final String? action, image;
  final VoidCallback? onAction;
  /// Companion pose: wave, joy, calm, worried or sad.
  final String mood;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Center(child: SingleChildScrollView(padding: const EdgeInsets.all(32), child: Column(mainAxisSize: MainAxisSize.min, children: [
      if (image != null) Img(image, w: 240, h: 200, fit: BoxFit.contain, tint: Colors.transparent) else Companion(mood: mood, size: 170),
      const SizedBox(height: 10),
      Tx(title, (ty) => ty.titleM, align: TextAlign.center), const SizedBox(height: 10),
      Tx(body, (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
      if (action != null) ...[const SizedBox(height: 14), Btn(action!, onTap: onAction, wide: false)],
    ])));
  }
}

/// Small empty state used inside lists (Figma E01–E12): a smaller companion, title and body.
class Empty extends StatelessWidget {
  const Empty(this.title, this.body, {super.key, this.icon = LucideIcons.leaf, this.mood = 'calm', this.action, this.onAction});
  final String title, body;
  final IconData icon;
  final String mood;
  final String? action;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(vertical: 16), child: Column(children: [
        Companion(mood: mood, size: 130), const SizedBox(height: 6), Tx(title, (ty) => ty.titleM, align: TextAlign.center), gap4,
        Tx(body, (ty) => ty.bodyM, color: context.ds.text2, align: TextAlign.center),
        if (action != null) ...[gap12, Btn(action!, onTap: onAction, wide: false)],
      ]));
}

enum ToastKind { success, error, info, offline }

/// Figma Toast: black bar with an icon, a short message and an optional action, 3 seconds.
void toast(BuildContext context, String msg, {ToastKind kind = ToastKind.info, String? action, VoidCallback? onAction}) {
  final ds = context.ds;
  final (icon, color) = switch (kind) {
    ToastKind.success => (LucideIcons.circleCheck, const Color(0xFF4ADE80)),
    ToastKind.error => (LucideIcons.circleAlert, const Color(0xFFFF6B6B)),
    ToastKind.offline => (LucideIcons.wifiOff, const Color(0xFFFFB27D)),
    ToastKind.info => (LucideIcons.info, const Color(0xFFB9A4FF)),
  };
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      duration: const Duration(seconds: 3), margin: const EdgeInsets.fromLTRB(16, 0, 16, 16), padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      content: Row(children: [Icon(icon, size: 20, color: color), const SizedBox(width: 10), Expanded(child: Text(msg, style: context.ty.bodyS.c(ds.onInverse)))]),
      action: action == null ? null : SnackBarAction(label: action, onPressed: onAction ?? () {}),
    ));
}

/// Runs a change, shows the error as a small message, and returns whether it worked.
Future<bool> attempt(BuildContext context, Future<void> Function() run) async {
  try {
    await run();
    return true;
  } on ApiError catch (e) {
    if (context.mounted) {
      e.offline ? toast(context, t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।'), kind: ToastKind.offline) : toast(context, e.message, kind: ToastKind.error);
    }
    return false;
  }
}

/// Figma Dialog (Default or Danger): icon in a soft circle, H2 title, body, black (or red) button and a ghost cancel.
Future<bool> confirm(BuildContext context, String title, String body, String yes, {bool danger = false, IconData? icon, String? no}) async {
  final r = await showDialog<bool>(context: context, builder: (c) => AppDialog(
    icon: icon ?? (danger ? LucideIcons.trash2 : LucideIcons.info), danger: danger, title: title, body: body,
    actions: [
      Btn(yes, kind: danger ? BtnKind.danger : BtnKind.primary, onTap: () => Navigator.pop(c, true)),
      Btn(no ?? t('Cancel', 'বাতিল'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false)),
    ],
  ));
  return r == true;
}

/// The Figma Dialog body, also used for celebrate popups (a joyful companion instead of the icon).
class AppDialog extends StatelessWidget {
  const AppDialog({super.key, this.icon, required this.title, required this.body, required this.actions, this.danger = false, this.celebrate = false, this.top});
  final IconData? icon;
  final String title, body;
  final List<Widget> actions;
  final bool danger, celebrate;
  final Widget? top;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Dialog(
      backgroundColor: ds.surface, insetPadding: const EdgeInsets.symmetric(horizontal: 32), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 360), child: Padding(padding: const EdgeInsets.all(24), child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (top != null) top!
        else if (celebrate) const Companion(mood: 'joy', size: 140)
        else if (icon != null) Container(width: 56, height: 56, alignment: Alignment.center, decoration: BoxDecoration(color: danger ? ds.dangerSoft : ds.primarySoft, shape: BoxShape.circle),
            child: Icon(icon, size: 28, color: danger ? Ds.danger : ds.brand)),
        const SizedBox(height: 12),
        Tx(title, (ty) => ty.titleM, align: TextAlign.center), const SizedBox(height: 12),
        Tx(body, (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
        const SizedBox(height: 18),
        for (var i = 0; i < actions.length; i++) ...[if (i > 0) gap8, actions[i]],
      ])))),
    );
  }
}

/// Figma SheetHeader: handle (drawn by the sheet), H2 title and a round close button.
class SheetHeader extends StatelessWidget {
  const SheetHeader(this.title, {super.key, this.close = true});
  final String title;
  final bool close;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(bottom: 12), child: Row(children: [
        Expanded(child: Tx(title, (ty) => ty.titleM)),
        if (close) CircleBtn(LucideIcons.x, size: 36, bg: context.ds.muted, onTap: () => Navigator.maybePop(context)),
      ]));
}

/// Bottom sheet with the Figma look (surface, top corners 28, handle, 16 px sides).
Future<T?> sheet<T>(BuildContext context, Widget Function(BuildContext c) builder, {String? title}) => showModalBottomSheet<T>(
    context: context, isScrollControlled: true, useRootNavigator: true,
    builder: (c) => SafeArea(child: Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 16 + MediaQuery.viewInsetsOf(c).bottom),
        child: title == null ? builder(c) : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [SheetHeader(title), Flexible(child: builder(c))]))));


Future<String?> pickTime(BuildContext context, String? current) async {
  final p = (current ?? '07:00').split(':');
  final r = await showTimePicker(context: context, initialTime: TimeOfDay(hour: int.tryParse(p[0]) ?? 7, minute: int.tryParse(p.length > 1 ? p[1] : '0') ?? 0));
  return r == null ? null : '${r.hour.toString().padLeft(2, '0')}:${r.minute.toString().padLeft(2, '0')}';
}

/// Soft card with the companion's portrait and one line of advice (Figma "companion note" at the end of many screens).
class CompanionTip extends StatelessWidget {
  const CompanionTip(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 16, 10),
      decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(24)),
      child: Row(children: [
        const Companion(mood: 'calm', size: 56, portrait: true), const SizedBox(width: 12),
        Expanded(child: Tx(text, (ty) => ty.bodyS, color: ds.text)),
      ]),
    );
  }
}
