import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';

import 'kit.dart';

/// AdMob (Phase 2, Part 12). Ads show only to free users, never in faith, health or chat screens, never in the first
/// week, and are capped per day: the server decides through GET /ads/can-show. Ad unit ids come from the server's
/// `ads` config, so admin can swap Google's test units for the real ones without a new app build.
class Ads {
  static bool _started = false;
  static bool get supported => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);

  static Future<void> start() async {
    if (!supported || _started) return;
    _started = true;
    try {
      await MobileAds.instance.initialize();
    } catch (_) {}
  }

  static String? unit(dynamic units, String kind) {
    final os = defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';
    final v = (units is Map ? units[os] : null) is Map ? units[os][kind] : null;
    return v is String && v.isNotEmpty ? v : null;
  }
}

/// A banner for [placement] (HOME_BANNER or PROGRESS_NATIVE). Takes no space when no ad may be shown.
class AdBanner extends ConsumerStatefulWidget {
  const AdBanner(this.placement, {super.key});
  final String placement;
  @override
  ConsumerState<AdBanner> createState() => _AdBannerState();
}

class _AdBannerState extends ConsumerState<AdBanner> {
  BannerAd? ad;
  bool loaded = false, asked = false;

  @override
  void dispose() {
    ad?.dispose();
    super.dispose();
  }

  Future<void> _load(dynamic units) async {
    asked = true;
    final id = Ads.unit(units, 'banner');
    if (id == null) return;
    await Ads.start();
    if (!mounted) return;
    final width = MediaQuery.sizeOf(context).width.truncate() - 40;
    final size = await AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(width) ?? AdSize.banner;
    ad = BannerAd(
      adUnitId: id, size: size, request: const AdRequest(),
      listener: BannerAdListener(
        onAdLoaded: (_) {
          if (!mounted) return;
          setState(() => loaded = true);
          ref.api.post('/ads/impression', {'placement': widget.placement}).ignore();
        },
        onAdFailedToLoad: (a, _) => a.dispose(),
      ),
    )..load();
  }

  @override
  Widget build(BuildContext context) {
    if (!Ads.supported) return const SizedBox.shrink();
    final v = ref.watch(getProvider('/ads/can-show?placement=${widget.placement}')).value;
    if (v is Map && v['show'] == true && !asked) Future.microtask(() => _load(v['units']));
    if (!loaded || ad == null) return const SizedBox.shrink();
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Align(alignment: Alignment.centerLeft, child: Tx(t('Ad · Premium has no ads', 'বিজ্ঞাপন · প্রিমিয়ামে বিজ্ঞাপন নেই'), (ty) => ty.caption, color: context.ds.text2)),
      const SizedBox(height: 6),
      ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: ad!.size.width.toDouble(), height: ad!.size.height.toDouble(), child: AdWidget(ad: ad!))),
    ]);
  }
}

/// "Watch a short ad to rest today": a rewarded ad that marks today's open tasks as rest, so the streak is kept.
class RewardedRestCard extends ConsumerStatefulWidget {
  const RewardedRestCard({super.key});
  @override
  ConsumerState<RewardedRestCard> createState() => _RewardedRestState();
}

class _RewardedRestState extends ConsumerState<RewardedRestCard> {
  bool busy = false;

  Future<void> _watch(dynamic units) async {
    final id = Ads.unit(units, 'rewarded');
    if (id == null) return;
    setState(() => busy = true);
    await Ads.start();
    await RewardedAd.load(adUnitId: id, request: const AdRequest(), rewardedAdLoadCallback: RewardedAdLoadCallback(
      onAdLoaded: (ad) async {
        String? imp;
        try {
          imp = (await ref.api.post('/ads/impression', {'placement': 'REWARDED_STREAK', 'rewarded': true}))['id'] as String?;
        } catch (_) {}
        ad.fullScreenContentCallback = FullScreenContentCallback(onAdDismissedFullScreenContent: (a) => a.dispose(), onAdFailedToShowFullScreenContent: (a, _) => a.dispose());
        if (mounted) setState(() => busy = false);
        await ad.show(onUserEarnedReward: (_, _) async {
          if (imp == null) return;
          try {
            await ref.api.post('/ads/reward', {'impressionId': imp});
            ref.reload(['/home', '/progress', '/ads/can-show?placement=REWARDED_STREAK']);
            if (mounted) toast(context, t('Today is a rest day. Your streak is safe.', 'আজ বিশ্রামের দিন। আপনার ধারা নিরাপদ।'));
          } catch (e) {
            if (mounted) toast(context, e.toString());
          }
        });
      },
      onAdFailedToLoad: (_) {
        if (!mounted) return;
        setState(() => busy = false);
        toast(context, t('No ad right now. Try again later.', 'এখন কোনো বিজ্ঞাপন নেই। পরে চেষ্টা করুন।'));
      },
    ));
  }

  @override
  Widget build(BuildContext context) {
    if (!Ads.supported) return const SizedBox.shrink();
    final v = ref.watch(getProvider('/ads/can-show?placement=REWARDED_STREAK')).value;
    if (v is! Map || v['show'] != true || Ads.unit(v['units'], 'rewarded') == null) return const SizedBox.shrink();
    return Box(child: Row(children: [
      Icon(LucideIcons.shieldCheck, color: context.ds.brand), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Need a rest day?', 'বিশ্রামের দিন দরকার?'), (ty) => ty.titleS),
        Tx(t('Watch a short ad and today counts as rest. Your streak stays.', 'ছোট একটি বিজ্ঞাপন দেখুন, আজ বিশ্রাম ধরা হবে। ধারা থাকবে।'), (ty) => ty.caption, color: context.ds.text2),
      ])), gap8,
      Btn(t('Watch', 'দেখুন'), wide: false, kind: BtnKind.soft, busy: busy, onTap: () => _watch(v['units'])),
    ]));
  }
}
