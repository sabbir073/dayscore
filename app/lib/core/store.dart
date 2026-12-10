import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:in_app_purchase/in_app_purchase.dart';

import 'api.dart';

/// Google Play Billing and App Store purchases (Phase 3 M33). The store does the paying; our server then asks
/// Google or Apple about the purchase and switches Premium on. A purchase is only finished with the store once our
/// server has seen it, so a network drop never loses one (the store hands it back on the next launch).
class StoreBilling {
  static StreamSubscription<List<PurchaseDetails>>? _sub;
  static final results = StreamController<Map<String, dynamic>>.broadcast();
  static bool get supported => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
  static bool get ios => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
  static String get platform => kIsWeb ? 'web' : ios ? 'ios' : defaultTargetPlatform == TargetPlatform.android ? 'android' : 'other';

  static void start(Api api) {
    if (!supported || _sub != null) return;
    try {
      _sub = InAppPurchase.instance.purchaseStream.listen((list) async { for (final p in list) await _handle(api, p); }, onError: (_) {});
    } catch (_) {/* store plugin missing (tests, desktop) */}
  }

  static Future<void> _handle(Api api, PurchaseDetails p) async {
    final iap = InAppPurchase.instance;
    if (p.status == PurchaseStatus.pending) return results.add({'status': 'PENDING'});
    if (p.status == PurchaseStatus.error || p.status == PurchaseStatus.canceled) {
      results.add({'status': p.status == PurchaseStatus.canceled ? 'CANCELED' : 'FAILED', 'message': p.error?.message});
      if (p.pendingCompletePurchase) await iap.completePurchase(p);
      return;
    }
    try {
      final r = ios
          ? await api.post('/billing/appstore/verify', {'transactionId': p.purchaseID})
          : await api.post('/billing/play/verify', {'token': p.verificationData.serverVerificationData, 'productId': p.productID});
      results.add({'status': 'PAID', if (r is Map) ...r.cast<String, dynamic>()});
      if (p.pendingCompletePurchase) await iap.completePurchase(p);
    } catch (e) {
      // Not finished with the store: it comes back on the next launch and we try again.
      results.add({'status': 'FAILED', 'message': '$e'});
    }
  }

  /// Opens the store's own buy sheet. Returns an error text, or null when the sheet opened.
  static Future<String?> buy(String productId, String? userId) async {
    final iap = InAppPurchase.instance;
    if (!await iap.isAvailable()) return 'STORE_UNAVAILABLE';
    final r = await iap.queryProductDetails({productId});
    if (r.productDetails.isEmpty) return 'NO_PRODUCT';
    await iap.buyNonConsumable(purchaseParam: PurchaseParam(productDetails: r.productDetails.first, applicationUserName: userId));
    return null;
  }

  static Future<void> restore() async { if (supported) await InAppPurchase.instance.restorePurchases(); }
}
