import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'native.dart';
import 'state.dart';

/// Accessibility pack (Phase 3 M36), kept on the phone: large text, high contrast, reduced motion, voice-first.
class A11y {
  const A11y({this.largeText = false, this.highContrast = false, this.reducedMotion = false, this.voiceFirst = false});
  final bool largeText, highContrast, reducedMotion, voiceFirst;
  A11y copy({bool? largeText, bool? highContrast, bool? reducedMotion, bool? voiceFirst}) => A11y(
      largeText: largeText ?? this.largeText, highContrast: highContrast ?? this.highContrast,
      reducedMotion: reducedMotion ?? this.reducedMotion, voiceFirst: voiceFirst ?? this.voiceFirst);
}

class A11yCtl extends Notifier<A11y> {
  @override
  A11y build() {
    final p = ref.watch(prefsProvider);
    final a = A11y(largeText: p.getBool('a11y.large') ?? false, highContrast: p.getBool('a11y.contrast') ?? false,
        reducedMotion: p.getBool('a11y.still') ?? false, voiceFirst: p.getBool('a11y.voice') ?? false);
    Voice.on = a.voiceFirst;
    return a;
  }

  void set({bool? largeText, bool? highContrast, bool? reducedMotion, bool? voiceFirst}) {
    final p = ref.read(prefsProvider);
    if (largeText != null) p.setBool('a11y.large', largeText);
    if (highContrast != null) p.setBool('a11y.contrast', highContrast);
    if (reducedMotion != null) p.setBool('a11y.still', reducedMotion);
    if (voiceFirst != null) p.setBool('a11y.voice', voiceFirst);
    state = state.copy(largeText: largeText, highContrast: highContrast, reducedMotion: reducedMotion, voiceFirst: voiceFirst);
    Voice.on = state.voiceFirst;
  }
}

final a11yProvider = NotifierProvider<A11yCtl, A11y>(A11yCtl.new);
