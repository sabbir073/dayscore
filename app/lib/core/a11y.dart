import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'native.dart';
import 'state.dart';

/// Accessibility pack (Phase 3 M36), kept on the phone: large text, high contrast, reduced motion, voice-first.
class A11y {
  const A11y({this.largeText = false, this.highContrast = false, this.reducedMotion = false, this.voiceFirst = false, this.size = 1});
  final bool largeText, highContrast, reducedMotion, voiceFirst;
  /// Text size from Language & theme (Figma 72): 0.9 to 1.3, times the phone's own setting.
  final double size;
  A11y copy({bool? largeText, bool? highContrast, bool? reducedMotion, bool? voiceFirst, double? size}) => A11y(
      largeText: largeText ?? this.largeText, highContrast: highContrast ?? this.highContrast,
      reducedMotion: reducedMotion ?? this.reducedMotion, voiceFirst: voiceFirst ?? this.voiceFirst, size: size ?? this.size);
}

class A11yCtl extends Notifier<A11y> {
  @override
  A11y build() {
    final p = ref.watch(prefsProvider);
    final a = A11y(largeText: p.getBool('a11y.large') ?? false, highContrast: p.getBool('a11y.contrast') ?? false,
        reducedMotion: p.getBool('a11y.still') ?? false, voiceFirst: p.getBool('a11y.voice') ?? false, size: p.getDouble('a11y.size') ?? 1);
    Voice.on = a.voiceFirst;
    return a;
  }

  void set({bool? largeText, bool? highContrast, bool? reducedMotion, bool? voiceFirst, double? size}) {
    final p = ref.read(prefsProvider);
    if (size != null) p.setDouble('a11y.size', size);
    if (largeText != null) p.setBool('a11y.large', largeText);
    if (highContrast != null) p.setBool('a11y.contrast', highContrast);
    if (reducedMotion != null) p.setBool('a11y.still', reducedMotion);
    if (voiceFirst != null) p.setBool('a11y.voice', voiceFirst);
    state = state.copy(largeText: largeText, highContrast: highContrast, reducedMotion: reducedMotion, voiceFirst: voiceFirst, size: size);
    Voice.on = state.voiceFirst;
  }
}

final a11yProvider = NotifierProvider<A11yCtl, A11y>(A11yCtl.new);
