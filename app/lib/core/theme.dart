import 'package:material_ui/material_ui.dart';

/// The five faith themes from the Figma "DayScore / Faith" variable collection (PRD Part D.3).
enum Faith { general, islam, sanatan, buddhist, christian }

/// Maps the server's religion code to a faith theme. Other and "prefer not to say" use the general theme.
Faith faithOf(String? religionCode) => switch (religionCode) {
      'ISLAM' => Faith.islam,
      'HINDUISM' || 'SANATAN' => Faith.sanatan,
      'BUDDHISM' => Faith.buddhist,
      'CHRISTIANITY' => Faith.christian,
      _ => Faith.general,
    };

/// Brand colours for one faith theme, light and dark (Figma "DayScore / Faith" modes).
class FaithPalette {
  const FaithPalette(this.primary, this.soft, this.darkPrimary, this.darkSoft, this.deep, this.accent);
  final Color primary, soft, darkPrimary, darkSoft;
  /// Deep tone for gradients and themed heroes, and the faith's second accent (gold, lotus pink).
  final Color deep, accent;

  static const general = FaithPalette(Color(0xFF6A2BFF), Color(0xFFECE5FF), Color(0xFF8B5CFF), Color(0xFF2A2045), Color(0xFF2A0E7A), Color(0xFFFF8A3D));
  static const islam = FaithPalette(Color(0xFF0E7C5A), Color(0xFFDDF1E8), Color(0xFF1FA37A), Color(0xFF12302A), Color(0xFF06362A), Color(0xFFD4A63A));
  static const sanatan = FaithPalette(Color(0xFFE8541C), Color(0xFFFDE6DA), Color(0xFFFF7A45), Color(0xFF3A1E12), Color(0xFF6E1414), Color(0xFFFFB627));
  static const buddhist = FaithPalette(Color(0xFFC27F14), Color(0xFFF7EBD3), Color(0xFFE0A030), Color(0xFF33270F), Color(0xFF3A2610), Color(0xFFEE8FB3));
  static const christian = FaithPalette(Color(0xFF2456C8), Color(0xFFE2E9FA), Color(0xFF5B86F0), Color(0xFF16223F), Color(0xFF0C1A45), Color(0xFFE0B23A));

  static FaithPalette of(Faith f) => switch (f) {
        Faith.general => general,
        Faith.islam => islam,
        Faith.sanatan => sanatan,
        Faith.buddhist => buddhist,
        Faith.christian => christian,
      };
}

/// Design tokens from the Figma variables (DayScore / Color, Light and Dark; DayScore / Faith).
///
/// The older names (`canvas`, `muted`, `brand`...) stay so every screen picks up the new look at once:
/// canvas = bg/page, surface = bg/surface, muted = bg/surface-2, primary = brand/primary, text2 = text/secondary,
/// disabled = text/tertiary, border = border/subtle, borderStrong = track/empty.
class Ds extends ThemeExtension<Ds> {
  const Ds({
    required this.canvas, required this.surface, required this.muted, required this.primary, required this.primaryPressed,
    required this.primarySoft, required this.successSoft, required this.warningSoft, required this.infoSoft, required this.dangerSoft,
    required this.text, required this.text2, required this.disabled, required this.brand, required this.textSuccess,
    required this.border, required this.borderStrong, required this.icon, required this.accent, required this.dark,
    required this.inverse, required this.onInverse, required this.track, required this.accentStrong, required this.accentSoft,
    required this.deep, required this.faithAccent, this.faith = Faith.general,
  });
  final Color canvas, surface, muted, primary, primaryPressed, primarySoft, successSoft, warningSoft, infoSoft, dangerSoft;
  final Color text, text2, disabled, brand, textSuccess, border, borderStrong, icon, accent;
  /// bg/inverse (black pill buttons, toasts), text on it, track/empty, text/accent-strong, brand/accent-soft (streak chip).
  final Color inverse, onInverse, track, accentStrong, accentSoft;
  /// Deep faith tone for themed heroes and the faith's second accent colour.
  final Color deep, faithAccent;
  final bool dark;
  final Faith faith;

  static const success = Color(0xFF1F9D63), warning = Color(0xFFE5A100), info = Color(0xFF2F7FD8), danger = Color(0xFFD93B3B);
  static const onPrimary = Color(0xFFFFFFFF);
  static const scrim = Color(0x8C0F0F14);

  /// Light and dark tokens for a faith theme.
  factory Ds.of(Faith faith, {bool dark = false}) {
    final p = FaithPalette.of(faith);
    if (!dark) {
      return Ds(
        canvas: const Color(0xFFEEEDF3), surface: const Color(0xFFFAFAFC), muted: const Color(0xFFE6E4EE), primary: p.primary,
        primaryPressed: Color.lerp(p.primary, Colors.black, .18)!, primarySoft: p.soft, successSoft: const Color(0xFFDDF3E8),
        warningSoft: const Color(0xFFFFF1CC), infoSoft: const Color(0xFFDDEBFB), dangerSoft: const Color(0xFFFCEBEB),
        text: const Color(0xFF121217), text2: const Color(0xFF6E6C7A), disabled: const Color(0xFFA3A1AE), brand: p.primary,
        textSuccess: const Color(0xFF157A4B), border: const Color(0xFFE2E1EA), borderStrong: const Color(0xFFDEDCE8),
        icon: const Color(0xFF121217), accent: p.primary, inverse: const Color(0xFF0F0F14), onInverse: Colors.white,
        track: const Color(0xFFDEDCE8), accentStrong: const Color(0xFFB4500E), accentSoft: const Color(0xFFFFE9D9),
        deep: p.deep, faithAccent: p.accent, dark: false, faith: faith,
      );
    }
    return Ds(
      canvas: const Color(0xFF0E0D14), surface: const Color(0xFF1A1924), muted: const Color(0xFF252331), primary: p.darkPrimary,
      primaryPressed: Color.lerp(p.darkPrimary, Colors.black, .18)!, primarySoft: p.darkSoft, successSoft: const Color(0xFF15372A),
      warningSoft: const Color(0xFF3A2E10), infoSoft: const Color(0xFF14273F), dangerSoft: const Color(0xFF3D1A1A),
      text: const Color(0xFFF4F3F8), text2: const Color(0xFFA9A6B8), disabled: const Color(0xFF6F6C80), brand: p.darkPrimary,
      textSuccess: const Color(0xFF6FD3A0), border: const Color(0xFF2C2A3A), borderStrong: const Color(0xFF34314A),
      icon: const Color(0xFFF4F3F8), accent: p.darkPrimary, inverse: const Color(0xFFF4F3F8), onInverse: const Color(0xFF0F0F14),
      track: const Color(0xFF34314A), accentStrong: const Color(0xFFFFB27D), accentSoft: const Color(0xFF3A2618),
      deep: p.deep, faithAccent: p.accent, dark: true, faith: faith,
    );
  }

  /// Master Prompt D.9: inside /trips the tour theme (deep green, lime) replaces the faith colour; leaving restores it.
  factory Ds.tour({bool dark = false, Faith faith = Faith.general}) {
    const green = Color(0xFF1E4A34), deep = Color(0xFF2B5E43), lime = Color(0xFFD2F05A), soft = Color(0xFFF0FAD0);
    if (dark) {
      return Ds(
        canvas: const Color(0xFF0E1511), surface: const Color(0xFF17211B), muted: const Color(0xFF213027), primary: lime, primaryPressed: const Color(0xFFB9D646),
        primarySoft: const Color(0xFF26331C), successSoft: const Color(0xFF15372A), warningSoft: const Color(0xFF3A2E10), infoSoft: const Color(0xFF14273F), dangerSoft: const Color(0xFF3D1A1A),
        text: const Color(0xFFF1F6EC), text2: const Color(0xFFA6B3A8), disabled: const Color(0xFF6E7C71), brand: lime, textSuccess: const Color(0xFF6FD3A0),
        border: const Color(0xFF26342B), borderStrong: const Color(0xFF34453A), icon: const Color(0xFFF1F6EC), accent: lime, inverse: lime, onInverse: const Color(0xFF16301F),
        track: const Color(0xFF34453A), accentStrong: const Color(0xFFFFB27D), accentSoft: const Color(0xFF3A2618), deep: deep, faithAccent: lime, dark: true, faith: faith,
      );
    }
    return Ds(
      canvas: const Color(0xFFF4F7EE), surface: Colors.white, muted: const Color(0xFFEAF0E1), primary: green, primaryPressed: const Color(0xFF163826),
      primarySoft: soft, successSoft: const Color(0xFFDDF3E8), warningSoft: const Color(0xFFFFF1CC), infoSoft: const Color(0xFFDDEBFB), dangerSoft: const Color(0xFFFCEBEB),
      text: const Color(0xFF16301F), text2: const Color(0xFF66735F), disabled: const Color(0xFFA2AD9C), brand: green, textSuccess: const Color(0xFF157A4B),
      border: const Color(0xFFE3EAD8), borderStrong: const Color(0xFFD5DEC8), icon: const Color(0xFF16301F), accent: lime, inverse: green, onInverse: Colors.white,
      track: const Color(0xFFE3EAD8), accentStrong: const Color(0xFFB4500E), accentSoft: const Color(0xFFFFE9D9), deep: deep, faithAccent: lime, dark: false, faith: faith,
    );
  }

  static final light = Ds.of(Faith.general);
  static final night = Ds.of(Faith.general, dark: true);

  /// The same theme with another accent for one day (a festival). Strong and soft tones are made from the colour so text on
  /// the soft chip stays readable in light and dark.
  Ds withAccent(Color c) => Ds(
        canvas: canvas, surface: surface, muted: muted, primary: primary, primaryPressed: primaryPressed, primarySoft: primarySoft, successSoft: successSoft,
        warningSoft: warningSoft, infoSoft: infoSoft, dangerSoft: dangerSoft, text: text, text2: text2, disabled: disabled, brand: brand, textSuccess: textSuccess,
        border: border, borderStrong: borderStrong, icon: icon, accent: dark ? Color.lerp(c, Colors.white, .25)! : c, inverse: inverse, onInverse: onInverse, track: track,
        accentStrong: dark ? Color.lerp(c, Colors.white, .45)! : Color.lerp(c, Colors.black, .38)!, accentSoft: dark ? Color.lerp(c, surface, .78)! : Color.lerp(c, Colors.white, .84)!,
        deep: deep, faithAccent: faithAccent, dark: dark, faith: faith,
      );

  /// High-contrast variant (accessibility pack): darkest text, strong borders.
  Ds contrast() => Ds(
        canvas: dark ? Colors.black : Colors.white, surface: surface, muted: muted, primary: primaryPressed, primaryPressed: primaryPressed,
        primarySoft: primarySoft, successSoft: successSoft, warningSoft: warningSoft, infoSoft: infoSoft, dangerSoft: dangerSoft,
        text: dark ? Colors.white : Colors.black, text2: dark ? const Color(0xFFE6E4EE) : const Color(0xFF2A2933), disabled: dark ? const Color(0xFFC4C2D0) : const Color(0xFF55535F),
        brand: primaryPressed, textSuccess: textSuccess, border: dark ? const Color(0xFFB9B7C6) : const Color(0xFF6E6C7A),
        borderStrong: dark ? Colors.white : const Color(0xFF121217), icon: dark ? Colors.white : Colors.black, accent: primaryPressed,
        inverse: inverse, onInverse: onInverse, track: track, accentStrong: accentStrong, accentSoft: accentSoft,
        deep: deep, faithAccent: faithAccent, dark: dark, faith: faith,
      );

  /// Tokens for content on a full brand-colour page (Figma 25 audio player, 33 session player): white text and glassy cards.
  Ds onBrand() {
    const w = Colors.white;
    return Ds(
      canvas: primary, surface: w.withValues(alpha: .14), muted: w.withValues(alpha: .18), primary: w, primaryPressed: w.withValues(alpha: .85),
      primarySoft: w.withValues(alpha: .2), successSoft: w.withValues(alpha: .2), warningSoft: w.withValues(alpha: .2), infoSoft: w.withValues(alpha: .2), dangerSoft: w.withValues(alpha: .2),
      text: w, text2: w.withValues(alpha: .78), disabled: w.withValues(alpha: .5), brand: w, textSuccess: w,
      border: w.withValues(alpha: .28), borderStrong: w.withValues(alpha: .4), icon: w, accent: faithAccent, inverse: w, onInverse: primary,
      track: w.withValues(alpha: .3), accentStrong: w, accentSoft: w.withValues(alpha: .2), deep: deep, faithAccent: faithAccent, dark: true, faith: faith,
    );
  }

  /// Card shadow from Figma (ScoreCard: 0 10 15 #40268010).
  List<BoxShadow> get cardShadow => dark ? const [] : const [BoxShadow(color: Color(0x0F402680), offset: Offset(0, 10), blurRadius: 15)];
  List<BoxShadow> get raisedShadow => const [BoxShadow(color: Color(0x14332666), offset: Offset(0, 8), blurRadius: 12)];

  @override
  Ds copyWith() => this;
  @override
  Ds lerp(ThemeExtension<Ds>? other, double t) => other is Ds && t > 0.5 ? other : this;
}

extension DsX on BuildContext {
  Ds get ds => Theme.of(this).extension<Ds>()!;
  Ty get ty { final c = Localizations.localeOf(this).languageCode; return Ty(c == 'bn', ds, other: c != 'bn' && c != 'en'); }
}

/// Font families bundled in the app (Figma handoff: Anek Bangla for display and headings, Hind Siliguri for the rest).
const kDisplayFont = 'Anek Bangla', kBodyFont = 'Hind Siliguri';

/// Text styles from the Figma text styles (PRD Part D.2). Both fonts carry Latin too, so English uses the same families.
class Ty {
  const Ty(this.bn, this.ds, {this.other = false});
  final bool bn;
  final Ds ds;
  /// Hindi, Urdu and later languages: the phone's own Devanagari/Nastaliq font with a little more line height.
  final bool other;

  TextStyle _s(String family, double size, int weight, double height, {double track = 0, Color? c}) => TextStyle(
        fontFamily: family, fontFamilyFallback: const [kBodyFont], fontSize: size, height: other ? height * 1.08 : height,
        fontWeight: FontWeight.values[(weight ~/ 100) - 1], letterSpacing: track * size / 100, color: c ?? ds.text,
      );

  /// Display: Anek Bangla Medium 36 / 1.2, tracking -1%.
  TextStyle get display => _s(kDisplayFont, 36, 500, 1.2, track: -1);
  /// Big score numbers (ScoreCard 56 SemiBold).
  TextStyle get number => _s(kDisplayFont, 56, 600, 1.1, track: -1);
  /// Large page heading (Anek Bangla Medium 28).
  TextStyle get titleL => _s(kDisplayFont, 28, 500, 1.25, track: -1);
  /// Heading/H2: Anek Bangla Medium 22 / 1.3.
  TextStyle get titleM => _s(kDisplayFont, 22, 500, 1.3, track: -1);
  TextStyle get h2 => titleM;
  /// Title: Hind Siliguri SemiBold 16 / 1.45.
  TextStyle get titleS => _s(kBodyFont, 16, 600, 1.45);
  /// Body large (Hind Siliguri 16 / 1.55).
  TextStyle get bodyL => _s(kBodyFont, 16, 400, 1.55);
  /// Body: Hind Siliguri Regular 15 / 1.55.
  TextStyle get bodyM => _s(kBodyFont, 15, 400, 1.55);
  /// Body/Small: Hind Siliguri Regular 13 / 1.5.
  TextStyle get bodyS => _s(kBodyFont, 13, 400, 1.5, c: ds.text2);
  /// Label for small links and chips (Hind Siliguri SemiBold 14).
  TextStyle get label => _s(kBodyFont, 14, 600, 1.45);
  /// Label/Button: Hind Siliguri SemiBold 16 / 1.4.
  TextStyle get button => _s(kBodyFont, 16, 600, 1.4);
  /// Caption: Hind Siliguri Medium 12 / 1.45.
  TextStyle get caption => _s(kBodyFont, 12, 500, 1.45);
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
    fontFamily: kBodyFont, fontFamilyFallback: const [kDisplayFont],
    splashFactory: InkSparkle.splashFactory,
    textTheme: TextTheme(bodyLarge: ty.bodyL, bodyMedium: ty.bodyM, titleLarge: ty.titleL, titleMedium: ty.titleM, titleSmall: ty.titleS, labelLarge: ty.label, bodySmall: ty.caption),
    dividerTheme: DividerThemeData(color: ds.border, thickness: 1, space: 1),
    // Figma SheetHeader: bg/surface, top corners 28, handle 40×5 drawn by the sheet itself.
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: ds.surface, surfaceTintColor: Colors.transparent, showDragHandle: true,
        dragHandleColor: ds.border, dragHandleSize: const Size(40, 5), modalBarrierColor: Ds.scrim,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28)))),
    // Figma Dialog: surface, radius 28, padding 24, H2 title centred.
    dialogTheme: DialogThemeData(backgroundColor: ds.surface, surfaceTintColor: Colors.transparent, barrierColor: Ds.scrim,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)), titleTextStyle: ty.titleM, contentTextStyle: ty.bodyM.c(ds.text2)),
    // Figma Toast: bg/inverse, radius 16, Body/Small white text.
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: ds.inverse, contentTextStyle: ty.bodyS.c(ds.onInverse),
        actionTextColor: ds.dark ? ds.primary : const Color(0xFFECE5FF), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: ds.primary, linearTrackColor: ds.track, circularTrackColor: ds.track),
    switchTheme: SwitchThemeData(
      thumbColor: const WidgetStatePropertyAll(Colors.white),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? ds.primary : ds.track),
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
    ),
    checkboxTheme: CheckboxThemeData(fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? ds.primary : Colors.transparent),
        side: BorderSide(color: ds.track, width: 2), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6))),
    radioTheme: RadioThemeData(fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? ds.primary : ds.track)),
    sliderTheme: SliderThemeData(activeTrackColor: ds.primary, inactiveTrackColor: ds.track, thumbColor: ds.primary),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: ds.surface, hintStyle: ty.bodyM.c(ds.disabled),
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 15),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.border, width: 1.5)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.border, width: 1.5)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(27), borderSide: BorderSide(color: ds.primary, width: 1.5)),
    ),
    timePickerTheme: TimePickerThemeData(backgroundColor: ds.surface),
    datePickerTheme: DatePickerThemeData(backgroundColor: ds.surface, surfaceTintColor: Colors.transparent),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: FadeForwardsPageTransitionsBuilder()}),
  );
}
