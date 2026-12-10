import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/store.dart';
import '../ui/kit.dart';
import '../ui/more.dart';

// Payments and institutions (Phase 3 M33). Android pays through Google Play, iPhone through the App Store, and the web
// through bKash, Nagad or cards (SSLCommerz). The server confirms every payment with the provider before Premium turns on.

String _per(String? p) => switch (p) { 'YEAR' => t('per year', 'প্রতি বছর'), 'WEEK' => t('per week', 'প্রতি সপ্তাহ'), _ => t('per month', 'প্রতি মাস') };
String _money(Map? price) => price == null ? '' : price['currency'] == 'BDT' || price['currency'] == null ? taka(price['amount']) : '${n(price['amount'])} ${price['currency']}';
String methodName(String id) => switch (id) { 'googlePlay' => 'Google Play', 'appStore' => 'App Store', 'bkash' => t('bKash', 'বিকাশ'), 'nagad' => t('Nagad', 'নগদ'), 'sslcommerz' => t('Card or bank', 'কার্ড বা ব্যাংক'), _ => id };
String _source(Map e) => switch (e['source']) {
      'PERSONAL' => e['status'] == 'TRIAL' ? t('Free trial', 'ফ্রি ট্রায়াল') : t('Your plan', 'আপনার প্ল্যান'),
      'FAMILY' => t('Family plan', 'ফ্যামিলি প্ল্যান'),
      'ORG' => t('From your institution', 'আপনার প্রতিষ্ঠান থেকে'),
      'GRANT' => t('Gift days', 'উপহারের দিন'),
      _ => t('Free plan', 'ফ্রি প্ল্যান'),
    };
String _until(dynamic iso) => iso == null ? t('no end date', 'শেষ তারিখ নেই') : t('until ${shortDate(DateTime.parse('$iso').toLocal())}', '${shortDate(DateTime.parse('$iso').toLocal())} পর্যন্ত');
String _status(String? s) => switch (s) {
      'PAID' => t('Paid', 'পরিশোধিত'), 'PENDING' => t('Checking', 'যাচাই হচ্ছে'), 'FAILED' => t('Did not go through', 'সম্পন্ন হয়নি'), 'CANCELED' => t('Cancelled', 'বাতিল'),
      'REFUNDED' => t('Refunded', 'ফেরত দেওয়া হয়েছে'), 'PARTLY_REFUNDED' => t('Partly refunded', 'আংশিক ফেরত'), 'GRACE' => t('Payment issue, still on', 'পেমেন্টে সমস্যা, এখনো চালু'),
      'ON_HOLD' => t('On hold', 'স্থগিত'), 'ACTIVE' => t('Active', 'চালু'), 'TRIAL' => t('Trial', 'ট্রায়াল'), 'EXPIRED' => t('Ended', 'শেষ'), 'REVOKED' => t('Stopped', 'বন্ধ'), _ => s ?? '' };
int _tone(String? s) => switch (s) { 'PAID' || 'ACTIVE' || 'TRIAL' => 1, 'PENDING' || 'GRACE' => 2, 'FAILED' || 'ON_HOLD' => 3, _ => 0 };

List _methodsHere(Map d) => (d['methods'] as List).where((m) => (m['platforms'] as List).contains(StoreBilling.platform)).toList();

class PremiumScreen extends ConsumerStatefulWidget {
  const PremiumScreen({super.key});
  @override
  ConsumerState<PremiumScreen> createState() => _PremiumState();
}

class _PremiumState extends ConsumerState<PremiumScreen> {
  String? pick;
  @override
  Widget build(BuildContext context) => Load('/billing', (o) {
        final ds = context.ds;
        final d = o as Map;
        final cfg = ref.watch(configProvider).value ?? const {};
        final e = d['entitlement'] as Map;
        final plans = (d['plans'] as List).toList();
        final features = <String>{for (final p in plans.where((p) => p['kind'] != 'FAMILY')) for (final f in p['features'] as List) lx(f)}.toList();
        pick ??= plans.isEmpty ? null : plans.firstWhere((p) => p['code'] == 'PREMIUM_YEARLY', orElse: () => plans.first)['code'];
        final chosen = plans.where((p) => p['code'] == pick).firstOrNull as Map?;
        Widget card(Map p) => Box(color: pick == p['code'] ? ds.primarySoft : ds.surface, border: pick == p['code'] ? ds.accent : ds.border, radius: 16, pad: const EdgeInsets.all(12), onTap: () => setState(() => pick = p['code']),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(lx(p['title']), (ty) => ty.caption, color: ds.text2), gap4, Tx(_money(p['price']), (ty) => ty.titleM), gap4,
              Tx(_per(p['period']), (ty) => ty.caption, color: ds.brand),
              if (p['trial'] == true) ...[gap4, Tag(t('${p['trialDays']} days free', '${n(p['trialDays'])} দিন ফ্রি'), i: 1)],
            ]));
        final personal = plans.where((p) => p['kind'] != 'FAMILY').toList(), family = plans.where((p) => p['kind'] == 'FAMILY').toList();
        return Screen(back: true, title: '', bottom: [
          if (e['premium'] == true) Btn(t('Manage subscription', 'সাবস্ক্রিপশন দেখুন'), onTap: () => context.push('/subscription'))
          else ...[
            if (chosen?['trial'] == true) Btn(t('Start ${chosen!['trialDays']}-day free trial', '${n(chosen['trialDays'])} দিনের ফ্রি ট্রায়াল শুরু করুন'), onTap: () async {
              if (await attempt(context, () => ref.api.post('/billing/trial', {'plan': pick}))) { await ref.read(authProvider.notifier).refreshMe(); ref.reload(['/billing', '/home']); if (context.mounted) toast(context, t('Premium is on. Enjoy!', 'প্রিমিয়াম চালু হয়েছে। উপভোগ করুন!')); }
            }),
            Btn(t('Continue', 'এগিয়ে যান'), kind: chosen?['trial'] == true ? BtnKind.secondary : BtnKind.primary, onTap: pick == null ? null : () => context.push('/checkout?plan=$pick')),
          ],
        ], children: [
          const Img('art-premium', h: 160, fit: BoxFit.contain, tint: Colors.transparent),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Tx(t('Go further with Premium', 'প্রিমিয়ামে আরও এগিয়ে যান'), (ty) => ty.titleL), gap4,
            Tx(t('Free stays free. Premium adds more room to grow. No tricks, cancel any time.', 'ফ্রি সবসময় ফ্রি থাকবে। প্রিমিয়ামে আরও সুযোগ মেলে। কোনো ফাঁকি নেই, যেকোনো সময় বাতিল করুন।'), (ty) => ty.bodyM, color: ds.text2),
          ]),
          if (e['premium'] == true) NoteCard(t('You have Premium', 'আপনার প্রিমিয়াম চালু'), '${_source(e)} · ${_until(e['until'])}', icon: LucideIcons.crown),
          Column(children: [for (final f in features) Padding(padding: const EdgeInsets.symmetric(vertical: 5), child: Row(children: [Icon(LucideIcons.check, size: 18, color: Ds.success), gap12, Expanded(child: Tx(f, (ty) => ty.bodyM))]))]),
          if (personal.isNotEmpty) Grid2([for (final p in personal) card(p)]),
          if (family.isNotEmpty) ...[
            Sec(t('For the whole family', 'পুরো পরিবারের জন্য')),
            Tx(lx((family.first['features'] as List).first), (ty) => ty.caption, color: ds.text2),
            Grid2([for (final p in family) card(p)]),
            if (d['canFamily'] != true && family.any((p) => p['code'] == pick)) Tx(t('Only the family owner can buy this. Create a family in Family first.', 'শুধু পরিবারের মালিক এটি কিনতে পারেন। আগে "পরিবার" থেকে পরিবার তৈরি করুন।'), (ty) => ty.caption, color: Ds.warning),
          ],
          if (d['promoCodes'] == true) Center(child: TextButton(onPressed: () => redeemCode(context, ref), child: Text(t('Have a code?', 'কোড আছে?'), style: TextStyle(color: ds.brand)))),
          Tx(lx(cfg['texts']?['premium.note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
        ]);
      });
}

Future<void> redeemCode(BuildContext context, WidgetRef ref) async {
  final code = await askText(context, t('Redeem a code', 'কোড ব্যবহার করুন'), label: t('Code', 'কোড'), action: t('Redeem', 'ব্যবহার করুন'));
  if (code == null || code.trim().isEmpty || !context.mounted) return;
  try {
    final r = await ref.api.post('/billing/promo', {'code': code.trim()}) as Map;
    await ref.read(authProvider.notifier).refreshMe();
    ref.reload(['/billing', '/home']);
    if (context.mounted) toast(context, t('${r['days']} free days added', '${n(r['days'])} দিন ফ্রি যোগ হয়েছে'));
  } on ApiError catch (e) {
    if (context.mounted) toast(context, (e.data is Map && e.data['code'] == 'NEEDS_PURCHASE') ? t('Use this code at checkout.', 'চেকআউটে এই কোডটি দিন।') : t('This code does not work.', 'এই কোডটি কাজ করছে না।'));
  } catch (e) {
    if (context.mounted) toast(context, '$e');
  }
}

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key, required this.plan, this.invoice});
  final String plan;
  final String? invoice;
  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutState();
}

class _CheckoutState extends ConsumerState<CheckoutScreen> with WidgetsBindingObserver {
  String? method, promo;
  Map? quote;
  bool busy = false;
  String? payId;
  Timer? poll;
  StreamSubscription? storeSub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    StoreBilling.start(ref.read(apiProvider));
    storeSub = StoreBilling.results.stream.listen(_onStore);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    poll?.cancel();
    storeSub?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) { if (s == AppLifecycleState.resumed && payId != null) _check(); }

  Future<void> _done(bool ok, [String? msg]) async {
    poll?.cancel();
    if (!mounted) return;
    setState(() { busy = false; payId = null; });
    if (ok) {
      await ref.read(authProvider.notifier).refreshMe();
      ref.reload(['/billing', '/home', '/org']);
      if (!mounted) return;
      await showDialog(context: context, builder: (c) => AlertDialog(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          title: Text(t('Premium is on 🎉', 'প্রিমিয়াম চালু হয়েছে 🎉')), content: Text(t('Thank you for supporting DayScore.', 'DayScore-এর পাশে থাকার জন্য ধন্যবাদ।')),
          actions: [TextButton(onPressed: () => Navigator.pop(c), child: Text(t('Great', 'দারুণ'), style: TextStyle(color: c.ds.brand)))]));
      if (mounted) context.pop();
    } else if (msg != null) {
      toast(context, msg);
    }
  }

  void _onStore(Map<String, dynamic> r) {
    switch (r['status']) {
      case 'PAID': _done(r['premium'] != false);
      case 'PENDING': if (mounted) toast(context, t('The store is still processing the payment.', 'স্টোর এখনো পেমেন্ট প্রসেস করছে।'));
      case 'CANCELED': _done(false);
      default: _done(false, t('The purchase did not go through.', 'কেনাকাটা সম্পন্ন হয়নি।'));
    }
  }

  Future<void> _check() async {
    if (payId == null) return;
    try {
      final r = await ref.api.get('/billing/payments/$payId') as Map;
      if (r['status'] == 'PAID') return await _done(true);
      if (r['status'] == 'FAILED' || r['status'] == 'CANCELED') return await _done(false, r['status'] == 'CANCELED' ? t('Payment cancelled. No money was taken.', 'পেমেন্ট বাতিল হয়েছে। কোনো টাকা কাটা হয়নি।') : t('The payment did not go through.', 'পেমেন্ট সম্পন্ন হয়নি।'));
    } catch (_) {}
  }

  Future<void> _quote() async {
    try { final q = await ref.api.post('/billing/quote', {'plan': widget.plan, 'promo': ?promo}) as Map; if (mounted) setState(() => quote = q); } catch (_) {}
  }

  Future<void> _pay(Map d) async {
    if (method == null) return;
    setState(() => busy = true);
    try {
      if (method == 'googlePlay' || method == 'appStore') {
        final plan = (d['plans'] as List).firstWhere((p) => p['code'] == widget.plan) as Map;
        final pid = (plan['storeIds'] as Map?)?[method] as String?;
        final err = pid == null ? 'NO_PRODUCT' : await StoreBilling.buy(pid, ref.read(authProvider).user?['id']);
        if (err != null) return await _done(false, err == 'NO_PRODUCT' ? t('This plan is not in the store yet.', 'এই প্ল্যানটি এখনো স্টোরে নেই।') : t('The store is not available on this phone.', 'এই ফোনে স্টোর পাওয়া যাচ্ছে না।'));
        return; // the store sheet answers through StoreBilling.results
      }
      final r = await ref.api.post('/billing/checkout', {'gateway': method, if (widget.invoice != null) 'invoiceId': widget.invoice else 'plan': widget.plan, 'promo': ?promo}) as Map;
      if (r['status'] == 'PAID') return await _done(true);
      payId = r['id'] ?? r['paymentId'];
      await launchUrl(Uri.parse(r['url']), mode: kIsWeb ? LaunchMode.platformDefault : LaunchMode.externalApplication, webOnlyWindowName: '_blank');
      poll?.cancel();
      var tries = 0;
      poll = Timer.periodic(const Duration(seconds: 4), (_) { if (++tries > 225) { _done(false); } else { _check(); } });
    } catch (e) {
      _done(false, e is ApiError ? e.message : '$e');
    }
  }

  @override
  Widget build(BuildContext context) => Load('/billing', (o) {
        final ds = context.ds;
        final d = o as Map;
        final methods = _methodsHere(d);
        if (widget.invoice != null) methods.removeWhere((m) => m['id'] == 'googlePlay' || m['id'] == 'appStore');
        method ??= methods.isEmpty ? null : methods.first['id'];
        final p = (d['plans'] as List).where((x) => x['code'] == widget.plan).firstOrNull as Map?;
        if (p == null && widget.invoice == null) return Screen(back: true, title: t('Checkout', 'চেকআউট'), children: [Empty(t('Plan not found', 'প্ল্যান পাওয়া যায়নি'), '')]);
        if (quote == null && widget.invoice == null) { _quote(); }
        final store = method == 'googlePlay' || method == 'appStore';
        final Map? listPrice = p?['price'];
        final Map? total = (store || quote == null) ? listPrice : {'amount': quote!['amount'], 'currency': quote!['currency']};
        final sandbox = d['sandbox']?[method] == true;
        return Screen(back: true, title: t('Checkout', 'চেকআউট'), bottom: [
          if (payId != null) Box(color: ds.primarySoft, shadow: false, child: Row(children: [
            const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)), gap12,
            Expanded(child: Tx(t('Finish paying on the page that opened. We will switch Premium on as soon as it is confirmed.', 'যে পাতাটি খুলেছে সেখানে পেমেন্ট শেষ করুন। নিশ্চিত হলেই প্রিমিয়াম চালু হবে।'), (ty) => ty.caption)),
          ])),
          if (methods.isNotEmpty) Btn(widget.invoice != null ? t('Pay invoice', 'ইনভয়েস পরিশোধ করুন') : t('Pay ${_money(total)}', '${_money(total)} পরিশোধ করুন'), busy: busy, onTap: busy ? null : () => _pay(d)),
        ], children: [
          if (p != null) NoteCard('DayScore ${lx(p['title'])}', '${_money(p['price'])} ${_per(p['period'])}', icon: LucideIcons.crown),
          if (methods.isEmpty) ...[
            NoteCard(t('Payments are not open here yet', 'এখানে এখনো পেমেন্ট চালু হয়নি'), StoreBilling.supported
                ? t('Paying in the app opens once the store is connected. You can also pay on the DayScore website, or use a code.', 'স্টোর যুক্ত হলে অ্যাপে পেমেন্ট চালু হবে। ওয়েবসাইট থেকেও পরিশোধ করা যায়, অথবা কোড ব্যবহার করুন।')
                : t('Online payment opens once it is set up. Meanwhile you can use a code.', 'অনলাইন পেমেন্ট চালু হলে এখানে দেখাবে। ততক্ষণ কোড ব্যবহার করতে পারেন।'), icon: LucideIcons.info),
            if (d['promoCodes'] == true) Btn(t('Redeem a code', 'কোড ব্যবহার করুন'), kind: BtnKind.secondary, onTap: () => redeemCode(context, ref)),
          ] else ...[
            Sec(t('Pay with', 'যেভাবে পরিশোধ করবেন')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
              for (final m in methods) RowTile(methodName(m['id']), icon: switch (m['id']) { 'googlePlay' => LucideIcons.smartphone, 'appStore' => LucideIcons.tablet, 'sslcommerz' => LucideIcons.creditCard, _ => LucideIcons.wallet },
                  toneIndex: (methods.indexOf(m)) % 4, sub: switch (m['id']) { 'googlePlay' || 'appStore' => t('Renews until you cancel in the store', 'স্টোরে বাতিল না করা পর্যন্ত নবায়ন হয়'), _ => t('One payment, does not renew by itself', 'একবারের পেমেন্ট, নিজে থেকে নবায়ন হয় না') },
                  trail: RadioDot(method == m['id']), onTap: () => setState(() => method = m['id'])),
            ])),
            if (sandbox) Tag(t('Test mode: no real money moves', 'টেস্ট মোড: আসল টাকা কাটবে না'), i: 2),
            if (!store && widget.invoice == null && d['promoCodes'] == true) Box(child: Row(children: [
              Expanded(child: Tx(promo == null ? t('Promo code', 'প্রোমো কোড') : '${t('Code', 'কোড')}: $promo', (ty) => ty.titleS)),
              TextButton(onPressed: () async {
                final c = await askText(context, t('Promo code', 'প্রোমো কোড'), initial: promo ?? '', action: t('Apply', 'প্রয়োগ করুন'));
                if (c == null) return;
                promo = c.trim().isEmpty ? null : c.trim().toUpperCase();
                await _quote();
                if (mounted && quote?['promoError'] != null) { toast(context, t('This code does not work.', 'এই কোডটি কাজ করছে না।')); promo = null; await _quote(); }
              }, child: Text(promo == null ? t('Add', 'যোগ করুন') : t('Change', 'বদলান'), style: TextStyle(color: ds.brand))),
            ])),
            if (!store && quote != null && (quote!['discount'] as num? ?? 0) > 0) Box(child: Column(children: [
              Row(children: [Expanded(child: Tx(t('Price', 'দাম'), (ty) => ty.bodyM)), Tx(taka(quote!['list']), (ty) => ty.bodyM)]), gap8,
              Row(children: [Expanded(child: Tx(t('Discount', 'ছাড়'), (ty) => ty.bodyM, color: Ds.success)), Tx('− ${taka(quote!['discount'])}', (ty) => ty.bodyM, color: Ds.success)]),
            ])),
            if (!store && quote != null && (quote!['freeDays'] as num? ?? 0) > 0) Tag(t('+${quote!['freeDays']} free days', '+${n(quote!['freeDays'])} দিন ফ্রি'), i: 1),
            if (p != null) Box(child: Row(children: [Expanded(child: Tx(t('Total', 'মোট'), (ty) => ty.titleS)), Tx(_money(total), (ty) => ty.label, color: ds.brand)])),
          ],
        ]);
      });
}

class SubscriptionScreen extends ConsumerWidget {
  const SubscriptionScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/billing', (o) {
        final ds = context.ds;
        final d = o as Map;
        final e = d['entitlement'] as Map;
        final subs = d['subs'] as List, pays = d['payments'] as List;
        final store = subs.where((s) => s['provider'] == 'GOOGLE_PLAY' || s['provider'] == 'APP_STORE').firstOrNull as Map?;
        return Screen(back: true, title: t('Subscription', 'সাবস্ক্রিপশন'), onRefresh: () async => ref.reload(['/billing']), children: [
          Box(color: e['premium'] == true ? ds.primarySoft : ds.surface, shadow: false, child: Row(children: [
            IconBadge(LucideIcons.crown), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(e['premium'] == true ? t('Premium', 'প্রিমিয়াম') : t('Free plan', 'ফ্রি প্ল্যান'), (ty) => ty.titleM),
              Tx(e['premium'] == true ? '${_source(e)} · ${_until(e['until'])}' : t('Everything free stays free.', 'ফ্রি সবকিছু ফ্রি-ই থাকবে।'), (ty) => ty.caption, color: ds.text2),
              if (e['status'] == 'GRACE') Tx(t('The store could not take the last payment. Update your payment method to keep Premium.', 'স্টোর শেষ পেমেন্ট নিতে পারেনি। প্রিমিয়াম রাখতে পেমেন্ট পদ্ধতি হালনাগাদ করুন।'), (ty) => ty.caption, color: Ds.warning),
            ])),
          ])),
          if (e['premium'] != true) Btn(t('See Premium plans', 'প্রিমিয়াম প্ল্যান দেখুন'), onTap: () => context.push('/premium')),
          if (e['premium'] == true && (e['source'] == 'PERSONAL' || e['source'] == 'GRANT') && ['bkash', 'nagad', 'sslcommerz'].any((g) => _methodsHere(d).any((m) => m['id'] == g)))
            Btn(t('Renew early', 'আগেই নবায়ন করুন'), kind: BtnKind.secondary, onTap: () => context.push('/checkout?plan=${e['planCode'] ?? 'PREMIUM_MONTHLY'}')),
          if (store != null && StoreBilling.supported) RowTile(StoreBilling.ios ? t('Manage in the App Store', 'অ্যাপ স্টোরে দেখুন') : t('Manage in Google Play', 'গুগল প্লে-তে দেখুন'), icon: LucideIcons.externalLink, chev: true,
              onTap: () => launchUrl(Uri.parse(StoreBilling.ios ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions?sku=${store['productId']}&package=app.dayscore'), mode: LaunchMode.externalApplication)),
          if (StoreBilling.supported) RowTile(t('Restore purchases', 'কেনাকাটা ফিরিয়ে আনুন'), icon: LucideIcons.rotateCcw, chev: true, onTap: () async {
            StoreBilling.start(ref.read(apiProvider));
            await StoreBilling.restore();
            await attempt(context, () => ref.api.post('/billing/restore'));
            await ref.read(authProvider.notifier).refreshMe();
            ref.reload(['/billing']);
          }),
          if (d['promoCodes'] == true) RowTile(t('Redeem a code', 'কোড ব্যবহার করুন'), icon: LucideIcons.ticket, chev: true, onTap: () => redeemCode(context, ref)),
          if (ref.routeShown('/org')) RowTile(t('My institution', 'আমার প্রতিষ্ঠান'), icon: LucideIcons.school, chev: true, sub: t('School, office or madrasa seat', 'স্কুল, অফিস বা মাদ্রাসার সিট'), onTap: () => context.push('/org')),
          if (subs.isNotEmpty) ...[
            Sec(t('Plans', 'প্ল্যান')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final s in subs) RowTile('${s['planCode']}'.replaceAll('_', ' ').toLowerCase(), sub: '${methodName(switch (s['provider']) { 'GOOGLE_PLAY' => 'googlePlay', 'APP_STORE' => 'appStore', 'BKASH' => 'bkash', 'NAGAD' => 'nagad', 'SSLCOMMERZ' => 'sslcommerz', 'MANUAL' => t('Given by DayScore', 'DayScore-এর দেওয়া'), 'TRIAL' => t('Free trial', 'ফ্রি ট্রায়াল'), _ => '${s['provider']}' })} · ${_until(s['endsAt'])}',
                  trail: Tag(_status(s['status']), i: _tone(s['status']))),
            ])),
          ],
          if (pays.isNotEmpty) ...[
            Sec(t('Payments', 'পেমেন্ট')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
              for (final p in pays) RowTile('${taka(p['amount'])} · ${methodName(switch (p['provider']) { 'GOOGLE_PLAY' => 'googlePlay', 'APP_STORE' => 'appStore', 'BKASH' => 'bkash', 'NAGAD' => 'nagad', 'SSLCOMMERZ' => 'sslcommerz', _ => t('Code', 'কোড') })}',
                  sub: shortDate(DateTime.parse('${p['createdAt']}').toLocal()), trail: Tag(_status(p['status']), i: _tone(p['status']))),
            ])),
          ],
        ]);
      });
}

// ---- Institutions ---------------------------------------------------------------------------------------------------

String orgKind(String? k) => switch (k) { 'SCHOOL' => t('School', 'স্কুল'), 'COLLEGE' => t('College', 'কলেজ'), 'MADRASA' => t('Madrasa', 'মাদ্রাসা'), 'OFFICE' => t('Office', 'অফিস'), 'NGO' => t('NGO', 'এনজিও'), _ => t('Institution', 'প্রতিষ্ঠান') };

class OrgScreen extends ConsumerWidget {
  const OrgScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/org', (o) {
        final ds = context.ds;
        final list = o as List;
        void reload() => ref.reload(['/org', '/billing']);
        Future<void> join() async {
          final v = await askFields(context, t('Join your institution', 'প্রতিষ্ঠানে যোগ দিন'), [(t('Institution code', 'প্রতিষ্ঠানের কোড'), null), (t('Class or team (optional)', 'ক্লাস বা দল (ঐচ্ছিক)'), null)], action: t('Join', 'যোগ দিন'));
          if (v == null || v[0].trim().isEmpty || !context.mounted) return;
          if (await attempt(context, () => ref.api.post('/org/join', {'code': v[0].trim(), 'group': v[1].trim()}))) { await ref.read(authProvider.notifier).refreshMe(); reload(); }
        }
        return Screen(back: true, title: t('My institution', 'আমার প্রতিষ্ঠান'), onRefresh: () async => reload(), bottom: [Btn(t('Join with a code', 'কোড দিয়ে যোগ দিন'), icon: LucideIcons.plus, kind: list.isEmpty ? BtnKind.primary : BtnKind.secondary, onTap: join)], children: [
          if (list.isEmpty) ...[
            Empty(t('Not part of an institution', 'কোনো প্রতিষ্ঠানে নেই'), t('Schools, colleges, madrasas and offices can give their people DayScore Premium. Ask yours for the code.', 'স্কুল, কলেজ, মাদ্রাসা ও অফিস তাদের মানুষদের DayScore প্রিমিয়াম দিতে পারে। আপনারটির কাছে কোড চেয়ে নিন।'), icon: LucideIcons.school),
          ],
          for (final s in list) ...[
            Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [IconBadge(LucideIcons.school), gap12, Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx('${s['org']['name']}', (ty) => ty.titleM),
                Tx([orgKind(s['org']['kind']), if ('${s['group']}'.isNotEmpty) '${s['group']}', if (s['role'] == 'ADMIN') t('Admin', 'অ্যাডমিন')].join(' · '), (ty) => ty.caption, color: ds.text2),
              ]))]),
              gap8,
              Tx(s['org']['status'] == 'ACTIVE' ? t('Premium and no ads, from your institution.', 'আপনার প্রতিষ্ঠান থেকে প্রিমিয়াম, বিজ্ঞাপন ছাড়া।') : t('Your institution\'s plan is paused.', 'প্রতিষ্ঠানের প্ল্যান এখন বন্ধ।'), (ty) => ty.bodyM),
              gap4,
              Tx(t('Your institution only sees group totals for 10 or more people. It never sees your health, cycle, money, mood or faith.', 'আপনার প্রতিষ্ঠান শুধু ১০ জন বা বেশির দলের মোট হিসাব দেখে। আপনার স্বাস্থ্য, মাসিক, টাকা, মন বা ধর্মচর্চার তথ্য কখনো দেখে না।'), (ty) => ty.caption, color: ds.text2),
              if (s['role'] == 'ADMIN') ...[gap12, Btn(t('Open admin portal', 'অ্যাডমিন পোর্টাল খুলুন'), icon: LucideIcons.layoutDashboard, onTap: () => context.push('/org/${s['org']['id']}'))],
            ])),
            if ((s['circles'] as List).isNotEmpty) ...[
              Sec(t('Circles', 'সার্কেল')),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
                for (final c in s['circles']) RowTile('${c['emoji']} ${c['name']}', trail: c['joined'] == true ? Tag(t('Joined', 'যুক্ত'), i: 1) : Btn(t('Join', 'যোগ দিন'), wide: false, kind: BtnKind.soft, onTap: () async {
                  if (await attempt(context, () => ref.api.post('/org/${s['org']['id']}/circles/${c['id']}/join'))) { ref.reload(['/org', '/circles']); }
                }), onTap: c['joined'] == true ? () => context.push('/circles/${c['id']}') : null),
              ])),
            ],
            if ((s['templates'] as List).isNotEmpty) ...[
              Sec(t('Routines from your institution', 'প্রতিষ্ঠানের রুটিন')),
              Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
                for (final tp in s['templates']) RowTile(lx(tp['name']), sub: t('${(tp['items'] as List).length} tasks', '${n((tp['items'] as List).length)}টি কাজ'), trail: Btn(t('Use', 'ব্যবহার'), wide: false, kind: BtnKind.soft, onTap: () async {
                  if (await attempt(context, () => ref.api.post('/routine-templates/${tp['id']}/apply', {}))) { ref.reload(['/home']); if (context.mounted) toast(context, t('Added to your days', 'আপনার দিনে যোগ হয়েছে')); }
                })),
              ])),
            ],
            if (s['role'] != 'ADMIN') TextButton(onPressed: () async {
              if (!await confirm(context, t('Leave this institution?', 'প্রতিষ্ঠান ছাড়বেন?'), t('Your seat is freed and Premium from it stops.', 'আপনার সিট খালি হবে এবং এর প্রিমিয়াম বন্ধ হবে।'), t('Leave', 'ছাড়ুন'), danger: true)) return;
              if (context.mounted && await attempt(context, () => ref.api.delete('/org/${s['org']['id']}/leave'))) { await ref.read(authProvider.notifier).refreshMe(); reload(); }
            }, child: Text(t('Leave institution', 'প্রতিষ্ঠান ছাড়ুন'), style: const TextStyle(color: Ds.danger))),
          ],
        ]);
      });
}

class OrgAdminScreen extends ConsumerWidget {
  const OrgAdminScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/org/$id/admin', (o) {
        final ds = context.ds;
        final d = o as Map;
        final org = d['org'] as Map, rep = d['report'] as Map;
        void reload() => ref.reload(['/org/$id/admin', '/org']);
        Widget stat(Map g) => Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Tx(g['group'] == 'Everyone' ? t('Everyone', 'সবাই') : g['group'] == 'Other' ? t('Smaller groups together', 'ছোট দলগুলো একসাথে') : '${g['group']}', (ty) => ty.titleS)), Tx(t('${g['people']} people', '${n(g['people'])} জন'), (ty) => ty.caption, color: ds.text2)]),
              gap12,
              Stats([('${n(g['activePct'])}%', t('active this week', 'এই সপ্তাহে সক্রিয়')), ('${n(g['avgConsistency'])}%', t('avg. consistency', 'গড় ধারাবাহিকতা')), (n(g['programsFinished']), t('programs finished', 'প্রোগ্রাম শেষ'))]),
            ]));
        final due = (d['invoices'] as List).where((i) => i['status'] == 'DUE').toList();
        return Screen(back: true, title: '${org['name']}', sub: orgKind(org['kind']), onRefresh: () async => reload(), children: [
          Box(color: ds.primarySoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [Expanded(child: Tx(t('Join code', 'যোগদানের কোড'), (ty) => ty.caption, color: ds.text2)), Tx(org['endsAt'] == null ? '' : _until(org['endsAt']), (ty) => ty.caption, color: ds.text2)]),
            Row(children: [
              Expanded(child: Tx('${org['code']}', (ty) => ty.display, color: ds.brand)),
              IconButton(icon: const Icon(LucideIcons.share2), onPressed: () => SharePlus.instance.share(ShareParams(text: t('Join ${org['name']} on DayScore. Code: ${org['code']}', 'DayScore-এ ${org['name']}-এ যোগ দিন। কোড: ${org['code']}')))),
            ]),
            gap8,
            Bar((d['used'] as num) / (org['seats'] as num)), gap4,
            Tx(t('${d['used']} of ${org['seats']} seats used', '${n(org['seats'])}টি সিটের ${n(d['used'])}টি ব্যবহৃত'), (ty) => ty.caption, color: ds.text2),
          ])),
          Sec(t('How your people are doing', 'আপনার মানুষেরা কেমন করছে')),
          Tx(t('Only totals for groups of ${rep['min']} or more. No one\'s personal data is ever shown.', 'শুধু ${n(rep['min'])} জন বা বেশির দলের মোট হিসাব। কারো ব্যক্তিগত তথ্য কখনো দেখানো হয় না।'), (ty) => ty.caption, color: ds.text2),
          if (rep['overall'] == null) Empty(t('Not enough people yet', 'এখনো যথেষ্ট মানুষ নেই'), t('Reports start when ${rep['min']} people have joined.', '${n(rep['min'])} জন যোগ দিলে রিপোর্ট শুরু হবে।'), icon: LucideIcons.users)
          else ...[
            stat(rep['overall'] as Map),
            for (final g in rep['groups'] as List) stat(g as Map),
            if ((rep['hiddenPeople'] as num) > 0) Tx(t('${rep['hiddenPeople']} people are in groups too small to show.', '${n(rep['hiddenPeople'])} জন এমন দলে আছেন যা দেখানোর জন্য খুব ছোট।'), (ty) => ty.caption, color: ds.text2),
          ],
          Sec(t('Seats', 'সিট'), action: t('Download list', 'তালিকা নামান'), onAction: () async {
            try {
              final b = await ref.api.bytes('/org/$id/seats.csv');
              await SharePlus.instance.share(ShareParams(files: [XFile.fromData(b, mimeType: 'text/csv', name: '${org['code']}-seats.csv')], fileNameOverrides: ['${org['code']}-seats.csv']));
            } catch (e) { if (context.mounted) toast(context, '$e'); }
          }),
          RowTile(t('Members and groups', 'সদস্য ও দল'), icon: LucideIcons.users, chev: true, sub: t('Move people between classes or free a seat', 'ক্লাস বদল বা সিট খালি করুন'), onTap: () => _members(context, ref, id)),
          Sec(t('Private circles', 'নিজস্ব সার্কেল'), action: t('New', 'নতুন'), onAction: () async {
            final name = await askText(context, t('Circle name', 'সার্কেলের নাম'), action: t('Create', 'তৈরি করুন'));
            if (name == null || name.trim().isEmpty || !context.mounted) return;
            if (await attempt(context, () => ref.api.post('/org/$id/circles', {'name': name.trim()}))) reload();
          }),
          if ((d['circles'] as List).isEmpty) Tx(t('Make a circle for a class or team. Only your members can join.', 'কোনো ক্লাস বা দলের জন্য সার্কেল বানান। শুধু আপনার সদস্যরা যোগ দিতে পারবে।'), (ty) => ty.caption, color: ds.text2)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [for (final c in d['circles']) RowTile('${c['emoji']} ${c['name']}', sub: t('${c['members']} members · code ${c['code']}', '${n(c['members'])} সদস্য · কোড ${c['code']}'))])),
          Sec(t('Routine templates', 'রুটিন টেমপ্লেট'), action: t('New', 'নতুন'), onAction: () => _newTemplate(context, ref, id)),
          if ((d['templates'] as List).isEmpty) Tx(t('Give your members a ready routine they can add with one tap.', 'সদস্যদের জন্য তৈরি রুটিন দিন, এক ট্যাপে যোগ করতে পারবে।'), (ty) => ty.caption, color: ds.text2)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final tp in d['templates']) RowTile(lx(tp['name']), sub: t('${(tp['items'] as List).length} tasks', '${n((tp['items'] as List).length)}টি কাজ'), trail: IconButton(icon: const Icon(LucideIcons.trash2, size: 18), onPressed: () async {
              if (await attempt(context, () => ref.api.delete('/org/$id/templates/${tp['id']}'))) reload();
            })),
          ])),
          Sec(t('Invoices', 'ইনভয়েস')),
          if ((d['invoices'] as List).isEmpty) Tx(t('No invoices yet.', 'এখনো কোনো ইনভয়েস নেই।'), (ty) => ty.caption, color: ds.text2)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 6), child: Column(children: [
            for (final i in d['invoices']) RowTile('${i['number']} · ${taka(i['total'])}', sub: t('${i['seats']} seats · ${i['months']} months · VAT ${i['vatPct']}%', '${n(i['seats'])} সিট · ${n(i['months'])} মাস · ভ্যাট ${n(i['vatPct'])}%'),
                trail: i['status'] == 'DUE' ? Btn(t('Pay', 'পরিশোধ'), wide: false, kind: BtnKind.soft, onTap: () => context.push('/checkout?plan=ORG_SEAT&invoice=${i['id']}')) : Tag(i['status'] == 'PAID' ? t('Paid', 'পরিশোধিত') : t('Void', 'বাতিল'), i: i['status'] == 'PAID' ? 1 : 0)),
          ])),
          if (due.isNotEmpty) Tx(t('You can also pay by bank transfer. DayScore marks the invoice paid when it arrives.', 'ব্যাংক ট্রান্সফারেও পরিশোধ করা যায়। টাকা পৌঁছালে DayScore ইনভয়েসটি পরিশোধিত দেখাবে।'), (ty) => ty.caption, color: ds.text2),
        ]);
      });
}

Future<void> _members(BuildContext context, WidgetRef ref, String id) => sheet(context, (c) => Consumer(builder: (c, ref, _) {
      final ds = c.ds;
      final m = ref.watch(getProvider('/org/$id/members'));
      return Padding(padding: const EdgeInsets.fromLTRB(20, 8, 20, 24), child: m.when(loading: () => const Center(child: CircularProgressIndicator()), error: (e, _) => Text('$e'), data: (list) => ListView(shrinkWrap: true, children: [
        Tx(t('Members', 'সদস্য'), (ty) => ty.titleM), gap8,
        for (final x in list as List) RowTile('${x['name']}', sub: ['${x['group']}'.isEmpty ? t('No group', 'দল নেই') : '${x['group']}', if (x['role'] == 'ADMIN') t('Admin', 'অ্যাডমিন')].join(' · '), trail: Row(mainAxisSize: MainAxisSize.min, children: [
          IconButton(icon: Icon(LucideIcons.pencil, size: 18, color: ds.text2), onPressed: () async {
            final g = await askText(c, t('Class or team', 'ক্লাস বা দল'), initial: '${x['group']}', action: t('Save', 'সেভ'));
            if (g == null || !c.mounted) return;
            if (await attempt(c, () => ref.api.patch('/org/$id/members/${x['id']}', {'group': g}))) ref.reload(['/org/$id/members', '/org/$id/admin']);
          }),
          if (x['me'] != true) IconButton(icon: const Icon(LucideIcons.userMinus, size: 18, color: Ds.danger), onPressed: () async {
            if (!await confirm(c, t('Free this seat?', 'সিটটি খালি করবেন?'), t('${x['name']} loses Premium from your institution.', '${x['name']} আপনার প্রতিষ্ঠানের প্রিমিয়াম হারাবেন।'), t('Free seat', 'খালি করুন'), danger: true)) return;
            if (c.mounted && await attempt(c, () => ref.api.delete('/org/$id/members/${x['id']}'))) ref.reload(['/org/$id/members', '/org/$id/admin']);
          }),
        ])),
      ])));
    }));

Future<void> _newTemplate(BuildContext context, WidgetRef ref, String id) async {
  final v = await askFields(context, t('New routine template', 'নতুন রুটিন টেমপ্লেট'), [
    (t('Name', 'নাম'), null),
    (t('One task per line: 07:00 Breakfast', 'প্রতি লাইনে একটি কাজ: 07:00 নাশতা'), TextInputType.multiline),
  ], action: t('Save', 'সেভ'));
  if (v == null || v[0].trim().isEmpty || !context.mounted) return;
  final items = [
    for (final line in v[1].split('\n'))
      if (RegExp(r'^\s*(\d{1,2}):(\d{2})\s+(.+)$').firstMatch(line) case final m?) {'time': '${m.group(1)!.padLeft(2, '0')}:${m.group(2)}', 'title': m.group(3)!.trim()},
  ];
  if (items.isEmpty) return toast(context, t('Write each task as "07:00 Breakfast".', 'প্রতিটি কাজ লিখুন "07:00 নাশতা" এভাবে।'));
  if (await attempt(context, () => ref.api.post('/org/$id/templates', {'name': v[0].trim(), 'items': items}))) ref.reload(['/org/$id/admin', '/org']);
}
