import 'dart:async';

import 'package:flutter/services.dart';

import '../ui/kit.dart';

/// Figma brand background: the general purple gradient used before sign-in (no faith is known yet).
class BrandPage extends StatelessWidget {
  const BrandPage({super.key, required this.child, this.back = false, this.dots, this.dot = 0});
  final Widget child;
  final bool back;
  final int? dots;
  final int dot;
  @override
  Widget build(BuildContext context) {
    final ds = Ds.of(Faith.general);
    return Theme(data: Theme.of(context).copyWith(extensions: [ds]), child: Scaffold(
      body: Container(
        decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color.lerp(ds.primary, Colors.white, .22)!, ds.primary])),
        child: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: Column(children: [
          if (back || dots != null) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 40, child: Row(children: [
            if (back) CircleBtn(LucideIcons.chevronLeft, size: 40, bg: Colors.white24, label: t('Back', 'ফিরে যান'), onTap: () => context.canPop() ? context.pop() : context.go('/welcome')) else const SizedBox(width: 40),
            Expanded(child: dots == null ? const SizedBox() : Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var i = 0; i < dots!; i++) Container(width: 6, height: 6, margin: const EdgeInsets.symmetric(horizontal: 3), decoration: BoxDecoration(color: i == dot ? Colors.white : Colors.white54, shape: BoxShape.circle)),
            ])),
            const SizedBox(width: 40),
          ]))),
          Expanded(child: child),
        ])))),
      ),
    ));
  }
}

/// White pill button on the brand background.
Widget whiteBtn(BuildContext context, String label, VoidCallback? onTap, {bool busy = false}) => SizedBox(width: double.infinity, height: 52, child: Material(
      color: onTap == null ? Colors.white60 : Colors.white, shape: const StadiumBorder(),
      child: InkWell(customBorder: const StadiumBorder(), onTap: busy ? null : onTap, child: Center(child: busy
          ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
          : Tx(label, (ty) => ty.button, color: const Color(0xFF121217)))),
    ));

/// Figma 01: splash. The companion waves, the name fades in.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});
  @override
  Widget build(BuildContext context) => BrandPage(child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1), duration: const Duration(milliseconds: 900), curve: Curves.easeOutCubic,
        builder: (_, v, _) => Column(children: [
          const Spacer(flex: 3),
          Transform.translate(offset: Offset(0, 20 * (1 - v)), child: Opacity(opacity: v, child: const Companion(mood: 'wave', size: 170))),
          gap16,
          Opacity(opacity: v, child: Tx('DayScore', (ty) => ty.display, color: Colors.white)),
          Opacity(opacity: v * .9, child: Tx(t('A little better every day, together.', 'প্রতিদিন একটু ভালো — একসাথে।'), (ty) => ty.bodyM, color: Colors.white)),
          const Spacer(flex: 4),
          Opacity(opacity: v * .8, child: Tx('বাংলা · English', (ty) => ty.caption, color: Colors.white)),
          gap24,
        ]),
      ));
}

class LangToggle extends ConsumerWidget {
  const LangToggle({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final code = ref.watch(settingsProvider).locale;
    Widget b(String c, String label) => InkWell(
        onTap: () => ref.read(settingsProvider.notifier).setLocale(c), borderRadius: BorderRadius.circular(20),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8), child: Tx(label, (ty) => code == c ? ty.label : ty.bodyS, color: code == c ? Colors.white : Colors.white70)));
    return Row(mainAxisSize: MainAxisSize.min, children: [b('bn', 'বাংলা'), Tx('·', (ty) => ty.bodyS, color: Colors.white70), b('en', 'English')]);
  }
}

/// Figma 02: welcome.
class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final phone = ref.on('core.auth.phoneOtp');
    return BrandPage(dots: 3, dot: 0, child: Padding(padding: const EdgeInsets.fromLTRB(20, 8, 20, 16), child: Column(children: [
      const Align(alignment: Alignment.centerRight, child: LangToggle()),
      const Spacer(),
      const Companion(mood: 'wave', size: 220), gap16,
      Tx(t('A companion for every day', 'প্রতিদিনের একজন সঙ্গী'), (ty) => ty.h2.copyWith(fontSize: 28), color: Colors.white, align: TextAlign.center), gap8,
      Tx(t('From prayer to exercise, study to family: all of the day in one place, with one score at the end. No pressure, just by your side.',
          'নামাজ থেকে ব্যায়াম, পড়া থেকে পরিবার — দিনের সব কাজ এক জায়গায়, দিন শেষে একটি স্কোর। ধমক নয়, পাশে থাকা।'), (ty) => ty.bodyM, color: Colors.white, align: TextAlign.center),
      const Spacer(),
      whiteBtn(context, t('Get started', 'শুরু করুন'), () => context.push(phone ? '/auth/phone' : '/signup')), gap12,
      InkWell(onTap: () => context.push(phone ? '/auth/phone' : '/signin'), child: Padding(padding: const EdgeInsets.all(8), child: Tx(t('I already have an account', 'আমার অ্যাকাউন্ট আছে'), (ty) => ty.label, color: Colors.white))),
    ])));
  }
}

/// Figma 03: phone number.
class PhoneScreen extends ConsumerStatefulWidget {
  const PhoneScreen({super.key});
  @override
  ConsumerState<PhoneScreen> createState() => _PhoneState();
}

class _PhoneState extends ConsumerState<PhoneScreen> {
  final phone = TextEditingController();
  bool busy = false;
  String? error;

  Future<void> go() async {
    final digits = phone.text.replaceAll(RegExp(r'\D'), '');
    if (!RegExp(r'^0?1[3-9]\d{8}$').hasMatch(digits)) return setState(() => error = t('Please enter a valid mobile number.', 'সঠিক মোবাইল নম্বর লিখুন।'));
    setState(() { busy = true; error = null; });
    try {
      final dev = await ref.read(authProvider.notifier).phoneStart(digits);
      if (mounted) context.push('/auth/otp?phone=$digits${dev == null ? '' : '&dev=$dev'}');
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.offline ? t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।') : e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => BrandPage(back: true, dots: 3, dot: 1, child: ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 16), children: [
        const Center(child: Companion(mood: 'wave', size: 150)), gap16,
        Tx(t('Your phone number', 'আপনার ফোন নম্বর'), (ty) => ty.h2.copyWith(fontSize: 28), color: Colors.white, align: TextAlign.center), gap4,
        Tx(t('We will send a short code to check it.', 'নম্বরটি যাচাই করতে একটি ছোট কোড পাঠাব।'), (ty) => ty.bodyS, color: Colors.white, align: TextAlign.center), gap24,
        Container(height: 54, padding: const EdgeInsets.symmetric(horizontal: 20), decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(27), border: Border.all(color: Colors.white54)),
          child: Row(children: [
            Tx(t('+880', '+৮৮০'), (ty) => ty.label, color: Colors.white), gap12,
            Container(width: 1, height: 22, color: Colors.white54), gap12,
            Expanded(child: TextField(controller: phone, keyboardType: TextInputType.phone, autofocus: true, style: context.ty.bodyM.c(Colors.white), cursorColor: Colors.white,
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9 ]')), LengthLimitingTextInputFormatter(13)], onSubmitted: (_) => go(),
                decoration: InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, filled: true, fillColor: Colors.transparent, isDense: true, contentPadding: EdgeInsets.zero, hintText: '1712 345 678', hintStyle: context.ty.bodyM.c(Colors.white60)))),
          ])),
        if (error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Tx(error!, (ty) => ty.label, color: Colors.white, align: TextAlign.center)),
        gap16,
        whiteBtn(context, t('Send code', 'কোড পাঠান'), go, busy: busy), gap16,
        Center(child: InkWell(onTap: () => context.push('/signin'), child: Padding(padding: const EdgeInsets.all(8), child: Tx(t('Use email instead', 'ইমেইল দিয়ে ঢুকুন'), (ty) => ty.bodyS, color: Colors.white)))),
        gap24,
        Tx(t('By continuing you agree to the terms and privacy policy.', 'চালিয়ে গেলে আপনি শর্তাবলি ও গোপনীয়তা নীতিতে সম্মত হচ্ছেন।'), (ty) => ty.caption, color: Colors.white70, align: TextAlign.center),
      ]));
}

/// Figma 04: the 6-digit code.
class OtpScreen extends ConsumerStatefulWidget {
  const OtpScreen({super.key, required this.phone, this.dev});
  final String phone;
  final String? dev;
  @override
  ConsumerState<OtpScreen> createState() => _OtpState();
}

class _OtpState extends ConsumerState<OtpScreen> {
  late final code = TextEditingController(text: widget.dev ?? '');
  final focus = FocusNode();
  int left = 60;
  Timer? timer;
  bool busy = false;
  String? error;

  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) { if (left > 0 && mounted) setState(() => left--); });
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  Future<void> verify() async {
    if (code.text.length < 6) return;
    setState(() { busy = true; error = null; });
    try {
      await ref.read(authProvider.notifier).phoneVerify(widget.phone, code.text);
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.offline ? t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।') : e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final digits = code.text.padRight(6).split('');
    final shown = widget.phone.replaceFirst(RegExp(r'^0'), '');
    return BrandPage(back: true, dots: 3, dot: 2, child: Padding(padding: const EdgeInsets.fromLTRB(20, 8, 20, 16), child: Column(children: [
      const Companion(mood: 'joy', size: 150), gap16,
      Tx(t('Enter the code', 'কোডটি লিখুন'), (ty) => ty.h2.copyWith(fontSize: 28), color: Colors.white), gap4,
      Tx(t('A 6-digit code was sent to +880 $shown', '+৮৮০ ${n(shown)} নম্বরে ৬ সংখ্যার কোড পাঠানো হয়েছে'), (ty) => ty.bodyS, color: Colors.white, align: TextAlign.center), gap24,
      GestureDetector(onTap: focus.requestFocus, child: Stack(children: [
        Opacity(opacity: 0, child: TextField(controller: code, focusNode: focus, autofocus: true, keyboardType: TextInputType.number, maxLength: 6,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly], onChanged: (v) { setState(() {}); if (v.length == 6) verify(); })),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          for (var i = 0; i < 6; i++) Container(width: 46, height: 56, alignment: Alignment.center,
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(14), border: Border.all(color: i == code.text.length ? Colors.white : Colors.white38, width: i == code.text.length ? 2 : 1)),
              child: Tx(n(digits[i].trim()), (ty) => ty.titleL, color: Colors.white)),
        ]),
      ])),
      gap12,
      if (error != null) Tx(error!, (ty) => ty.label, color: Colors.white),
      left > 0
          ? Tx(t('Send again · 0:${left.toString().padLeft(2, '0')}', 'আবার পাঠান · ${n('0:${left.toString().padLeft(2, '0')}')}'), (ty) => ty.caption, color: Colors.white70)
          : InkWell(onTap: () async { setState(() => left = 60); try { await ref.read(authProvider.notifier).phoneStart(widget.phone); } catch (_) {} },
              child: Padding(padding: const EdgeInsets.all(6), child: Tx(t('Send again', 'আবার পাঠান'), (ty) => ty.label, color: Colors.white))),
      const Spacer(),
      whiteBtn(context, t('Verify', 'যাচাই করুন'), code.text.length < 6 ? null : verify, busy: busy),
    ])));
  }
}

class _AuthPage extends StatelessWidget {
  const _AuthPage({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: context.ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480),
      child: ListView(padding: const EdgeInsets.all(20), children: [
        Align(alignment: Alignment.centerLeft, child: CircleBtn(LucideIcons.chevronLeft, onTap: () => context.canPop() ? context.pop() : context.go('/welcome'))),
        ...children,
      ])))));
}

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});
  @override
  ConsumerState<SignInScreen> createState() => _SignInState();
}

class _SignInState extends ConsumerState<SignInScreen> {
  final email = TextEditingController(), pass = TextEditingController();
  bool busy = false, hide = true;
  String? error;

  Future<void> go() async {
    if (email.text.trim().isEmpty || pass.text.isEmpty) return setState(() => error = t('Enter your email and password.', 'ইমেইল ও পাসওয়ার্ড লিখুন।'));
    setState(() { busy = true; error = null; });
    try {
      await ref.read(authProvider.notifier).signIn(email.text, pass.text);
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.offline ? t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।') : t('That email or password is not right.', 'ইমেইল বা পাসওয়ার্ড ঠিক নয়।'));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return _AuthPage(children: [
      gap24, const Align(alignment: Alignment.centerLeft, child: Logo(size: 48)), gap16,
      Tx(t('Welcome back', 'আবার স্বাগতম'), (ty) => ty.titleL), gap4,
      Tx(t('Sign in to pick up where you left off.', 'যেখানে থেমেছিলেন সেখান থেকে শুরু করতে সাইন ইন করুন।'), (ty) => ty.bodyM, color: ds.text2), gap24,
      AutofillGroup(child: Column(children: [
        Field(t('Email or phone', 'ইমেইল বা ফোন'), email, hint: 'rafi@example.com', kb: TextInputType.emailAddress, action: TextInputAction.next), gap12,
        Field(t('Password', 'পাসওয়ার্ড'), pass, obscure: hide, action: TextInputAction.done, onSubmit: (_) => go(),
            suffix: IconButton(onPressed: () => setState(() => hide = !hide), icon: Icon(hide ? LucideIcons.eye : LucideIcons.eyeOff, size: 20, color: ds.icon))),
      ])),
      if (error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Tx(error!, (ty) => ty.label, color: Ds.danger)),
      Align(alignment: Alignment.centerRight, child: Btn(t('Forgot password?', 'পাসওয়ার্ড ভুলে গেছেন?'), kind: BtnKind.text, wide: false, onTap: () => context.push('/forgot'))),
      gap8, Btn(t('Sign in', 'সাইন ইন'), busy: busy, onTap: go), gap16,
      Row(children: [const Expanded(child: Divider()), Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Tx(t('or', 'অথবা'), (ty) => ty.caption, color: ds.text2)), const Expanded(child: Divider())]), gap16,
      Btn(t('Continue with Google', 'Google দিয়ে চালিয়ে যান'), kind: BtnKind.secondary, onTap: () => toast(context, t('Google sign-in arrives with the store release.', 'Google সাইন-ইন স্টোর রিলিজের সাথে আসবে।'))), gap12,
      Btn(t('Continue with Apple', 'Apple দিয়ে চালিয়ে যান'), kind: BtnKind.secondary, onTap: () => toast(context, t('Apple sign-in arrives with the store release.', 'Apple সাইন-ইন স্টোর রিলিজের সাথে আসবে।'))), gap24,
      Center(child: Btn(t('New here? Create an account', 'নতুন? অ্যাকাউন্ট খুলুন'), kind: BtnKind.text, wide: false, onTap: () => context.pushReplacement('/signup'))),
    ]);
  }
}

class SignUpScreen extends ConsumerStatefulWidget {
  const SignUpScreen({super.key});
  @override
  ConsumerState<SignUpScreen> createState() => _SignUpState();
}

class _SignUpState extends ConsumerState<SignUpScreen> {
  final name = TextEditingController(), email = TextEditingController(), pass = TextEditingController();
  bool busy = false, hide = true;
  String? error;

  Future<void> go() async {
    if (name.text.trim().isEmpty) return setState(() => error = t('Please tell us your name.', 'আপনার নাম লিখুন।'));
    if (!email.text.contains('@')) return setState(() => error = t('Please enter a valid email.', 'সঠিক ইমেইল লিখুন।'));
    if (pass.text.length < 8) return setState(() => error = t('Use at least 8 characters for the password.', 'পাসওয়ার্ডে অন্তত ৮টি অক্ষর দিন।'));
    setState(() { busy = true; error = null; });
    try {
      await ref.read(authProvider.notifier).signUp(name.text, email.text, pass.text);
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.offline ? t('No internet. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।') : e.status == 409 ? t('This email already has an account. Try signing in.', 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। সাইন ইন করুন।') : e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return _AuthPage(children: [
      gap24, const Align(alignment: Alignment.centerLeft, child: Logo(size: 48)), gap16,
      Tx(t('Create your account', 'অ্যাকাউন্ট খুলুন'), (ty) => ty.titleL), gap4,
      Tx(t('It takes a minute. Your data stays yours.', 'এক মিনিট লাগবে। আপনার তথ্য আপনারই থাকবে।'), (ty) => ty.bodyM, color: ds.text2), gap24,
      Field(t('Your name', 'আপনার নাম'), name, hint: t('Rafi Ahmed', 'রাফি আহমেদ'), action: TextInputAction.next), gap12,
      Field(t('Email', 'ইমেইল'), email, hint: 'rafi@example.com', kb: TextInputType.emailAddress, action: TextInputAction.next), gap12,
      Field(t('Password', 'পাসওয়ার্ড'), pass, obscure: hide, hint: t('At least 8 characters', 'অন্তত ৮টি অক্ষর'), onSubmit: (_) => go(),
          suffix: IconButton(onPressed: () => setState(() => hide = !hide), icon: Icon(hide ? LucideIcons.eye : LucideIcons.eyeOff, size: 20, color: ds.icon))),
      if (error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Tx(error!, (ty) => ty.label, color: Ds.danger)),
      gap24, Btn(t('Create account', 'অ্যাকাউন্ট খুলুন'), busy: busy, onTap: go), gap12,
      Tx(t('By continuing you agree to the terms and privacy policy.', 'চালিয়ে গেলে আপনি শর্তাবলি ও গোপনীয়তা নীতিতে সম্মত হচ্ছেন।'), (ty) => ty.caption, color: ds.text2, align: TextAlign.center), gap16,
      Center(child: Btn(t('Already have an account? Sign in', 'অ্যাকাউন্ট আছে? সাইন ইন'), kind: BtnKind.text, wide: false, onTap: () => context.pushReplacement('/signin'))),
    ]);
  }
}

class ForgotScreen extends ConsumerStatefulWidget {
  const ForgotScreen({super.key});
  @override
  ConsumerState<ForgotScreen> createState() => _ForgotState();
}

class _ForgotState extends ConsumerState<ForgotScreen> {
  final who = TextEditingController();
  bool busy = false;
  @override
  Widget build(BuildContext context) => _AuthPage(children: [
        gap24, Tx(t('Reset your password', 'পাসওয়ার্ড রিসেট করুন'), (ty) => ty.titleL), gap4,
        Tx(t('Enter your phone number or email. We will send you a reset code.', 'আপনার ফোন নম্বর বা ইমেইল লিখুন। আমরা একটি রিসেট কোড পাঠাব।'), (ty) => ty.bodyM, color: context.ds.text2), gap24,
        Field(t('Phone or email', 'ফোন বা ইমেইল'), who, hint: 'rafi@example.com', kb: TextInputType.emailAddress), gap24,
        Btn(t('Send reset code', 'রিসেট কোড পাঠান'), busy: busy, onTap: () async {
          if (who.text.trim().isEmpty) return;
          setState(() => busy = true);
          final ok = await attempt(context, () => ref.api.send('POST', '/auth/forgot', {'to': who.text.trim()}, false, false));
          if (!context.mounted) return;
          setState(() => busy = false);
          if (ok) context.push('/verify?to=${Uri.encodeComponent(who.text.trim())}');
        }), gap12,
        Btn(t('Back to sign in', 'সাইন ইনে ফিরে যান'), kind: BtnKind.secondary, onTap: () => context.pop()),
      ]);
}

class VerifyScreen extends ConsumerStatefulWidget {
  const VerifyScreen({super.key, required this.target});
  final String target;
  @override
  ConsumerState<VerifyScreen> createState() => _VerifyState();
}

class _VerifyState extends ConsumerState<VerifyScreen> {
  final code = TextEditingController();
  final focus = FocusNode();
  int left = 60;
  Timer? timer;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) { if (left > 0) setState(() => left--); });
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final digits = code.text.padRight(6).split('');
    return _AuthPage(children: [
      gap24, Tx(t('Enter the code', 'কোডটি লিখুন'), (ty) => ty.titleL), gap4,
      Tx(t('We sent a 6-digit code to ${widget.target}', '${widget.target} ঠিকানায় ৬ সংখ্যার কোড পাঠানো হয়েছে'), (ty) => ty.bodyM, color: ds.text2), gap24,
      GestureDetector(onTap: focus.requestFocus, child: Stack(children: [
        Opacity(opacity: 0, child: TextField(controller: code, focusNode: focus, autofocus: true, keyboardType: TextInputType.number, maxLength: 6,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly], onChanged: (_) => setState(() {}))),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          for (var i = 0; i < 6; i++) Container(width: 48, height: 56, alignment: Alignment.center,
              decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: digits[i].trim().isEmpty ? ds.border : ds.accent, width: digits[i].trim().isEmpty ? 1 : 2)),
              child: Tx(n(digits[i].trim()), (ty) => ty.titleL)),
        ]),
      ])),
      gap16,
      Center(child: left > 0
          ? Tx(t('Resend code in 0:${left.toString().padLeft(2, '0')}', '${n('0:${left.toString().padLeft(2, '0')}')} পরে আবার কোড পাঠান'), (ty) => ty.bodyM, color: ds.text2)
          : Btn(t('Resend code', 'আবার কোড পাঠান'), kind: BtnKind.text, wide: false, onTap: () => setState(() => left = 60))),
      gap24,
      Btn(t('Verify', 'যাচাই করুন'), busy: busy, onTap: code.text.length < 6 ? null : () async {
        setState(() => busy = true);
        final ok = await attempt(context, () => ref.api.send('POST', '/auth/verify', {'to': widget.target, 'code': code.text}, false, false));
        if (!context.mounted) return;
        setState(() => busy = false);
        if (ok) { toast(context, t('Code accepted. Please sign in.', 'কোড গৃহীত হয়েছে। সাইন ইন করুন।')); context.go('/signin'); }
      }),
    ]);
  }
}
