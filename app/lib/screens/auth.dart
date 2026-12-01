import 'dart:async';

import 'package:flutter/services.dart';

import '../ui/kit.dart';

/// Animated opening: the ring fills, the tick lands, the name fades in.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Scaffold(
      backgroundColor: ds.primary,
      body: Center(child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1), duration: const Duration(milliseconds: 1100), curve: Curves.easeOutCubic,
        builder: (_, v, _) => Column(mainAxisSize: MainAxisSize.min, children: [
          Transform.scale(scale: .8 + .2 * v, child: Logo(size: 96, progress: v, plain: true)),
          const SizedBox(height: 20),
          Opacity(opacity: v, child: const Text('DayScore', style: TextStyle(fontFamily: 'Nunito', fontSize: 30, fontWeight: FontWeight.w800, color: Colors.white))),
          Opacity(opacity: v * .85, child: Tx(t('Live your day well', 'প্রতিটি দিন ভালোভাবে কাটান'), (ty) => ty.bodyM, color: Colors.white)),
        ]),
      )),
    );
  }
}

class LangToggle extends ConsumerWidget {
  const LangToggle({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final code = ref.watch(settingsProvider).locale;
    Widget b(String c, String label) => InkWell(
        onTap: () => ref.read(settingsProvider.notifier).setLocale(c), borderRadius: BorderRadius.circular(20),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8), child: Tx(label, (ty) => ty.label, color: code == c ? ds.brand : ds.text2)));
    return Container(decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(24), border: Border.all(color: ds.border)),
        padding: const EdgeInsets.symmetric(horizontal: 6), child: Row(mainAxisSize: MainAxisSize.min, children: [b('bn', 'বাংলা'), Container(width: 1, height: 14, color: ds.borderStrong), b('en', 'English')]));
  }
}

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: Padding(padding: const EdgeInsets.all(20), child: Column(children: [
      const Align(alignment: Alignment.centerRight, child: LangToggle()),
      const Spacer(),
      SizedBox(width: 240, height: 220, child: Stack(alignment: Alignment.center, children: [
        Container(width: 200, height: 200, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle)),
        const Logo(size: 120),
        Positioned(right: 14, top: 14, child: Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.warningSoft, shape: BoxShape.circle), alignment: Alignment.center, child: Container(width: 24, height: 24, decoration: const BoxDecoration(color: Ds.warning, shape: BoxShape.circle)))),
        Positioned(left: 8, bottom: 44, child: Container(width: 28, height: 28, decoration: BoxDecoration(color: ds.successSoft, shape: BoxShape.circle), alignment: Alignment.center, child: Container(width: 14, height: 14, decoration: const BoxDecoration(color: Ds.success, shape: BoxShape.circle)))),
        Positioned(right: 24, bottom: 30, child: Container(width: 12, height: 12, decoration: const BoxDecoration(color: Ds.info, shape: BoxShape.circle))),
      ])),
      const SizedBox(height: 28),
      Tx('প্রতিটি দিন ভালোভাবে কাটান', (ty) => ty.titleL, align: TextAlign.center), gap8,
      Tx('Live your day well', (ty) => ty.titleM, color: ds.text2, align: TextAlign.center), gap12,
      Tx(t('A kind companion for your routine, faith, health and money. Small steps, honest scores.', 'আপনার রুটিন, ধর্ম, স্বাস্থ্য ও হিসাবের জন্য একজন আন্তরিক সঙ্গী। ছোট ছোট পদক্ষেপ, সৎ স্কোর।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center),
      const Spacer(),
      Btn(t('Get started', 'শুরু করুন'), onTap: () => context.push('/signup')), gap12,
      Btn(t('I already have an account', 'আমার অ্যাকাউন্ট আছে'), kind: BtnKind.secondary, onTap: () => context.push('/signin')),
    ]))))));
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
