import 'dart:ui' show FontVariation;
import 'package:material_ui/material_ui.dart';

/// Design tokens copied from the Figma variables (Color collection, Light and Dark modes).
class Ds extends ThemeExtension<Ds> {
  const Ds({
    required this.canvas, required this.surface, required this.muted, required this.primary, required this.primaryPressed,
    required this.primarySoft, required this.successSoft, required this.warningSoft, required this.infoSoft, required this.dangerSoft,
    required this.text, required this.text2, required this.disabled, required this.brand, required this.textSuccess,
    required this.border, required this.borderStrong, required this.icon, required this.accent, required this.dark,
  });
  final Color canvas, surface, muted, primary, primaryPressed, primarySoft, successSoft, warningSoft, infoSoft, dangerSoft;
  final Color text, text2, disabled, brand, textSuccess, border, borderStrong, icon, accent;
  final bool dark;

  static const success = Color(0xFF5FA67E), warning = Color(0xFFF6C453), info = Color(0xFF4F8FD6), danger = Color(0xFFD9536A);
  static const onPrimary = Color(0xFFFFFFFF);

  static const light = Ds(
    canvas: Color(0xFFFBF9FE), surface: Color(0xFFFFFFFF), muted: Color(0xFFF4F0FB), primary: Color(0xFF7656C9),
    primaryPressed: Color(0xFF5B3FA6), primarySoft: Color(0xFFEFE8FC), successSoft: Color(0xFFDDEFE4), warningSoft: Color(0xFFFFF1CC),
    infoSoft: Color(0xFFDCEBFA), dangerSoft: Color(0xFFFBE0E4), text: Color(0xFF26212F), text2: Color(0xFF5E5470), disabled: Color(0xFF9A8FB0),
    brand: Color(0xFF5B3FA6), textSuccess: Color(0xFF3E7A58), border: Color(0xFFE7E0F3), borderStrong: Color(0xFFD3C9E6),
    icon: Color(0xFF5E5470), accent: Color(0xFF9B7FE6), dark: false,
  );
  static const night = Ds(
    canvas: Color(0xFF18141F), surface: Color(0xFF26212F), muted: Color(0xFF3A3347), primary: Color(0xFF7656C9),
    primaryPressed: Color(0xFF5B3FA6), primarySoft: Color(0xFF3A2C63), successSoft: Color(0xFF23402F), warningSoft: Color(0xFF4A3A14),
    infoSoft: Color(0xFF1F3654), dangerSoft: Color(0xFF4A1F28), text: Color(0xFFFBF9FE), text2: Color(0xFFD3C9E6), disabled: Color(0xFF9A8FB0),
    brand: Color(0xFFC9B6F2), textSuccess: Color(0xFFDDEFE4), border: Color(0xFF3A3347), borderStrong: Color(0xFF5E5470),
    icon: Color(0xFFD3C9E6), accent: Color(0xFFC9B6F2), dark: true,
  );

  /// High-contrast variant (accessibility pack): darkest text, strong borders, deeper purple.
  Ds contrast() => dark
      ? Ds(canvas: const Color(0xFF000000), surface: const Color(0xFF15111C), muted: const Color(0xFF2A2433), primary: const Color(0xFF6A4BD0), primaryPressed: primaryPressed,
          primarySoft: const Color(0xFF2E2350), successSoft: successSoft, warningSoft: warningSoft, infoSoft: infoSoft, dangerSoft: dangerSoft,
          text: const Color(0xFFFFFFFF), text2: const Color(0xFFF0EAFB), disabled: const Color(0xFFC9BEDC), brand: const Color(0xFFE6DAFF), textSuccess: const Color(0xFFE9F7EE),
          border: const Color(0xFFB9ACD0), borderStrong: const Color(0xFFE6DAFF), icon: const Color(0xFFFFFFFF), accent: const Color(0xFFE6DAFF), dark: true)
      : Ds(canvas: const Color(0xFFFFFFFF), surface: const Color(0xFFFFFFFF), muted: const Color(0xFFEDE6F8), primary: const Color(0xFF4B2E99), primaryPressed: const Color(0xFF38217A),
          primarySoft: const Color(0xFFE4D9FA), successSoft: successSoft, warningSoft: warningSoft, infoSoft: infoSoft, dangerSoft: dangerSoft,
          text: const Color(0xFF000000), text2: const Color(0xFF2A2433), disabled: const Color(0xFF5E5470), brand: const Color(0xFF38217A), textSuccess: const Color(0xFF1F5536),
          border: const Color(0xFF6B6080), borderStrong: const Color(0xFF26212F), icon: const Color(0xFF000000), accent: const Color(0xFF4B2E99), dark: false);

  List<BoxShadow> get cardShadow => dark ? const [] : const [BoxShadow(color: Color(0x1426212F), offset: Offset(0, 4), blurRadius: 16)];
  List<BoxShadow> get raisedShadow => const [BoxShadow(color: Color(0x1F26212F), offset: Offset(0, 8), blurRadius: 28)];

  @override
  Ds copyWith() => this;
  @override
  Ds lerp(ThemeExtension<Ds>? other, double t) => other is Ds && t > 0.5 ? other : this;
}

extension DsX on BuildContext {
  Ds get ds => Theme.of(this).extension<Ds>()!;
  Ty get ty { final c = Localizations.localeOf(this).languageCode; return Ty(c == 'bn', ds, other: c != 'bn' && c != 'en'); }
}

/// Text styles from the Figma text styles: en/* uses Nunito, bn/* uses Hind Siliguri with taller lines.
class Ty {
  const Ty(this.bn, this.ds, {this.other = false});
  final bool bn;
  final Ds ds;
  /// Hindi, Urdu and later languages: the phone's own Devanagari/Nastaliq font, with the taller Bangla line heights.
  final bool other;
  TextStyle _s(double en, double enH, int enW, double b, double bH, int bW, [Color? c]) {
    final tall = bn || other;
    final size = bn ? b : en, w = bn ? bW : enW;
    return TextStyle(
      fontFamily: bn ? 'HindSiliguri' : 'Nunito', fontFamilyFallback: [bn ? 'Nunito' : 'HindSiliguri'],
      fontSize: size, height: (tall ? bH * (other ? 1.1 : 1) : enH) / size, fontWeight: FontWeight.values[(w ~/ 100) - 1],
      fontVariations: bn ? null : [FontVariation('wght', w.toDouble())], color: c ?? ds.text, letterSpacing: 0,
    );
  }

  TextStyle get display => _s(34, 42, 800, 32, 44, 700);
  TextStyle get titleL => _s(26, 32, 700, 24, 36, 700);
  TextStyle get titleM => _s(20, 26, 700, 19, 30, 600);
  TextStyle get titleS => _s(17, 22, 700, 17, 26, 600);
  TextStyle get bodyL => _s(17, 24, 400, 17, 28, 400);
  TextStyle get bodyM => _s(15, 22, 400, 15, 24, 400);
  TextStyle get label => _s(14, 18, 600, 14, 22, 600);
  TextStyle get caption => _s(12, 16, 600, 12, 18, 500);
}

extension TsX on TextStyle {
  TextStyle c(Color color) => copyWith(color: color);
}

ThemeData buildTheme(Ds ds, String code) {
  final bn = code == 'bn';
  final ty = Ty(bn, ds, other: !bn && code != 'en');
  final scheme = ColorScheme.fromSeed(seedColor: ds.primary, brightness: ds.dark ? Brightness.dark : Brightness.light).copyWith(
    primary: ds.primary, onPrimary: Ds.onPrimary, surface: ds.surface, onSurface: ds.text, error: Ds.danger, outline: ds.border,
  );
  return ThemeData(
    useMaterial3: true, colorScheme: scheme, scaffoldBackgroundColor: ds.canvas, extensions: [ds],
    fontFamily: bn ? 'HindSiliguri' : 'Nunito', fontFamilyFallback: [bn ? 'Nunito' : 'HindSiliguri'],
    splashFactory: InkSparkle.splashFactory,
    textTheme: TextTheme(bodyLarge: ty.bodyL, bodyMedium: ty.bodyM, titleLarge: ty.titleL, titleMedium: ty.titleM, titleSmall: ty.titleS, labelLarge: ty.label, bodySmall: ty.caption),
    dividerTheme: DividerThemeData(color: ds.border, thickness: 1, space: 1),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: ds.canvas, surfaceTintColor: Colors.transparent, showDragHandle: true,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28)))),
    dialogTheme: DialogThemeData(backgroundColor: ds.surface, surfaceTintColor: Colors.transparent, titleTextStyle: ty.titleM, contentTextStyle: ty.bodyM.c(ds.text2)),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: ds.dark ? ds.muted : const Color(0xFF26212F), contentTextStyle: ty.bodyM.c(Colors.white),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
    timePickerTheme: TimePickerThemeData(backgroundColor: ds.surface),
    datePickerTheme: DatePickerThemeData(backgroundColor: ds.surface, surfaceTintColor: Colors.transparent),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: FadeForwardsPageTransitionsBuilder()}),
  );
}
