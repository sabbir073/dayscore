import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../ui/kit.dart';

/// App lock (Figma 70, PRD "App lock (PIN)"): a 4-digit PIN kept only on this phone.
/// The app locks on start and after a minute in the background.
String _hash(String pin) => base64Url.encode(utf8.encode('dayscore:$pin').map((b) => (b * 31 + 7) & 0xff).toList());

class AppLock extends Notifier<bool> {
  @override
  bool build() => ref.watch(prefsProvider).getString('lock.pin') != null;
  void set(String pin) { ref.read(prefsProvider).setString('lock.pin', _hash(pin)); state = true; }
  void clear() { ref.read(prefsProvider).remove('lock.pin'); state = false; }
  bool check(String pin) => ref.read(prefsProvider).getString('lock.pin') == _hash(pin);
}

final appLockProvider = NotifierProvider<AppLock, bool>(AppLock.new);

class AppLockGate extends ConsumerStatefulWidget {
  const AppLockGate({super.key, required this.child});
  final Widget child;
  @override
  ConsumerState<AppLockGate> createState() => _AppLockGateState();
}

class _AppLockGateState extends ConsumerState<AppLockGate> with WidgetsBindingObserver {
  late bool locked = ref.read(appLockProvider);
  DateTime? away;

  @override
  void initState() { super.initState(); WidgetsBinding.instance.addObserver(this); }
  @override
  void dispose() { WidgetsBinding.instance.removeObserver(this); super.dispose(); }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.paused || s == AppLifecycleState.hidden) away ??= DateTime.now();
    if (s == AppLifecycleState.resumed) {
      if (away != null && DateTime.now().difference(away!).inSeconds >= 60 && ref.read(appLockProvider)) setState(() => locked = true);
      away = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final on = ref.watch(appLockProvider);
    return Stack(children: [
      widget.child,
      if (on && locked) Positioned.fill(child: PinPad(title: t('Enter your PIN', 'পিন দিন'), onDone: (pin) {
        if (ref.read(appLockProvider.notifier).check(pin)) { setState(() => locked = false); return true; }
        return false;
      })),
    ]);
  }
}

/// Full-screen 4-digit keypad. [onDone] returns false to shake and clear.
class PinPad extends StatefulWidget {
  const PinPad({super.key, required this.title, required this.onDone, this.onCancel});
  final String title;
  final bool Function(String pin) onDone;
  final VoidCallback? onCancel;
  @override
  State<PinPad> createState() => _PinPadState();
}

class _PinPadState extends State<PinPad> {
  String pin = '';
  bool wrong = false;

  void key(String k) {
    HapticFeedback.selectionClick();
    setState(() {
      wrong = false;
      if (k == '<') { if (pin.isNotEmpty) pin = pin.substring(0, pin.length - 1); return; }
      if (pin.length < 4) pin += k;
    });
    if (pin.length == 4) {
      final ok = widget.onDone(pin);
      if (!ok) setState(() { wrong = true; pin = ''; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Material(color: ds.canvas, child: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 360), child: Padding(padding: const EdgeInsets.all(24), child: Column(children: [
      if (widget.onCancel != null) Align(alignment: Alignment.centerLeft, child: CircleBtn(LucideIcons.x, size: 40, onTap: widget.onCancel)),
      const Spacer(),
      Icon(LucideIcons.lock, size: 36, color: ds.brand), gap16,
      Tx(widget.title, (ty) => ty.titleM, align: TextAlign.center), gap8,
      Tx(wrong ? t('That PIN did not match. Try again.', 'পিন মেলেনি। আবার চেষ্টা করুন।') : t('4 digits', '৪ সংখ্যা'), (ty) => ty.bodyS, color: wrong ? Ds.danger : ds.text2),
      gap24,
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var i = 0; i < 4; i++) Container(width: 16, height: 16, margin: const EdgeInsets.symmetric(horizontal: 8),
            decoration: BoxDecoration(shape: BoxShape.circle, color: i < pin.length ? ds.primary : Colors.transparent, border: Border.all(color: ds.primary, width: 2))),
      ]),
      const Spacer(),
      GridView.count(crossAxisCount: 3, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 1.6, children: [
        for (final k in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'])
          k.isEmpty ? const SizedBox.shrink() : Material(color: ds.surface, borderRadius: BorderRadius.circular(16), child: InkWell(borderRadius: BorderRadius.circular(16), onTap: () => key(k),
              child: Center(child: k == '<' ? Icon(LucideIcons.delete, color: ds.text) : Tx(n(k), (ty) => ty.titleM)))),
      ]),
    ]))))));
  }
}
