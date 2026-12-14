import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/theme.dart';

/// Figma faith art: the patterned gradient background (pattern/<Faith>, exported from Figma) and the arch window
/// (arch/<Faith>), drawn from the Figma vector paths so it stays sharp at any size.
class FaithBg extends StatelessWidget {
  const FaithBg(this.faith, {super.key, this.child, this.radius = 0, this.alignment = Alignment.topCenter});
  final Faith faith;
  final Widget? child;
  final double radius;
  final Alignment alignment;
  @override
  Widget build(BuildContext context) {
    final p = FaithPalette.of(faith);
    final bg = faith == Faith.general
        ? BoxDecoration(borderRadius: BorderRadius.circular(radius), gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [p.deep, p.primary]))
        : BoxDecoration(borderRadius: BorderRadius.circular(radius), color: p.deep,
            image: DecorationImage(image: AssetImage('assets/faith/${faith.name}-bg.webp'), fit: BoxFit.cover, alignment: alignment));
    return Container(clipBehavior: radius > 0 ? Clip.antiAlias : Clip.none, decoration: bg, child: child);
  }
}

/// The arch shape of each faith, on a 300 x 392 canvas (Figma arch/<Faith>).
Path archPath(Faith f, Size s) {
  final sx = s.width / 300, sy = s.height / 392;
  final p = Path();
  void m(double x, double y) => p.moveTo(x * sx, y * sy);
  void l(double x, double y) => p.lineTo(x * sx, y * sy);
  void c(double a, double b, double c1, double d, double e, double f) => p.cubicTo(a * sx, b * sy, c1 * sx, d * sy, e * sx, f * sy);
  switch (f) {
    case Faith.islam:
      m(0, 392); l(0, 180.3); c(0, 78.4, 108, 58.8, 150, 0); c(192, 58.8, 300, 78.4, 300, 180.3); l(300, 392);
    case Faith.sanatan:
      m(0, 392); l(0, 196); l(21, 196); l(21, 156.8); l(48, 156.8); c(54, 86.2, 114, 47, 138, 23.5); l(150, 0); l(162, 23.5); c(186, 47, 246, 86.2, 252, 156.8); l(279, 156.8); l(279, 196); l(300, 196); l(300, 392);
    case Faith.buddhist:
      m(0, 392); l(0, 196); c(0, 117.6, 60, 78.4, 126, 74.5); l(126, 54.9); l(138, 54.9); l(150, 0); l(162, 54.9); l(174, 54.9); l(174, 74.5); c(240, 78.4, 300, 117.6, 300, 196); l(300, 392);
    case Faith.christian || Faith.general:
      m(0, 392); l(0, 150); c(0, 110.2, 15.8, 72.1, 43.9, 43.9); c(72.1, 15.8, 110.2, 0, 150, 0); c(189.8, 0, 227.9, 15.8, 256.1, 43.9); c(284.2, 72.1, 300, 110.2, 300, 150); l(300, 392);
  }
  return p..close();
}

/// Arch stroke colour per faith (Figma: gold, saffron, lotus pink, gold).
Color archStroke(Faith f) => switch (f) {
      Faith.islam => const Color(0xFFD8A444),
      Faith.sanatan => const Color(0xFFFFB72B),
      Faith.buddhist => const Color(0xFFF08DAA),
      _ => const Color(0xFFE6B547),
    };

class _ArchClip extends CustomClipper<Path> {
  _ArchClip(this.f);
  final Faith f;
  @override
  Path getClip(Size size) => archPath(f, size);
  @override
  bool shouldReclip(_ArchClip o) => o.f != f;
}

class _ArchLine extends CustomPainter {
  _ArchLine(this.f, this.color);
  final Faith f;
  final Color color;
  @override
  void paint(Canvas c, Size s) => c.drawPath(archPath(f, s), Paint()..style = PaintingStyle.stroke..strokeWidth = 2.4..color = color.withValues(alpha: .5));
  @override
  bool shouldRepaint(_ArchLine o) => o.f != f || o.color != color;
}

/// An arch window: [fill] inside the faith arch, with its thin gold outline.
class ArchWindow extends StatelessWidget {
  const ArchWindow({super.key, required this.faith, required this.child, this.fill, this.outline = true});
  final Faith faith;
  final Widget child;
  final Color? fill;
  final bool outline;
  @override
  Widget build(BuildContext context) => CustomPaint(
        foregroundPainter: outline ? _ArchLine(faith, archStroke(faith)) : null,
        child: ClipPath(clipper: _ArchClip(faith), child: Container(color: fill ?? Colors.white.withValues(alpha: .08), child: child)),
      );
}

/// The faith symbol shown in the gold disc at the top of an arch.
IconData faithSymbol(Faith f) => switch (f) {
      Faith.islam => LucideIcons.moonStar,
      Faith.sanatan => LucideIcons.flame,
      Faith.buddhist => LucideIcons.flower2,
      Faith.christian => LucideIcons.cross,
      Faith.general => LucideIcons.sparkles,
    };
