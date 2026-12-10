import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../core/a11y.dart';
import '../core/native.dart';
import '../ui/kit.dart';
import '../ui/more.dart' show askFields;
import 'life.dart' show today;

// Phase 3 M36: the privacy center (download, delete by area, consent log, devices, who sees what) and the
// accessibility pack settings.

class PrivacyCenterScreen extends ConsumerWidget {
  const PrivacyCenterScreen({super.key});

  Future<void> _download(BuildContext context, WidgetRef ref, bool pdf) async {
    await attempt(context, () async {
      final b = await ref.api.bytes(pdf ? '/me/privacy/summary.pdf' : '/me/privacy/export');
      final name = pdf ? 'dayscore-summary.pdf' : 'dayscore-data-${today()}.json';
      await SharePlus.instance.share(ShareParams(files: [XFile.fromData(b, mimeType: pdf ? 'application/pdf' : 'application/json', name: name)], fileNameOverrides: [name]));
      ref.read(authProvider.notifier).saveSettings({'lastExport': today()});
    });
  }

  Future<void> _deleteArea(BuildContext context, WidgetRef ref, Map a) async {
    final label = lx(a['label']);
    final typed = await askFields(context, t('Delete $label data?', '$label-এর তথ্য মুছবেন?'), [(t('Type "$label" to confirm', 'নিশ্চিত করতে "$label" লিখুন'), null)],
        action: t('Delete now', 'এখনই মুছুন'));
    if (typed == null || !context.mounted) return;
    if (typed.first.trim().toLowerCase() != label.toLowerCase()) { toast(context, t('The word did not match. Nothing was deleted.', 'শব্দটি মেলেনি। কিছু মোছা হয়নি।')); return; }
    if (await attempt(context, () => ref.api.post('/me/privacy/delete', {'area': a['key'], 'confirm': true}))) {
      ref.reload(['/me/privacy']);
      ref.invalidate(getProvider);
      if (context.mounted) toast(context, t('$label data deleted.', '$label-এর তথ্য মুছে ফেলা হয়েছে।'));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/me/privacy', (d) {
        final ds = context.ds;
        final areas = (d['areas'] as List? ?? const []).cast<Map>();
        final consents = (d['consents'] as List? ?? const []).cast<Map>();
        final sessions = (d['sessions'] as List? ?? const []).cast<Map>();
        final sees = (d['sees'] as List? ?? const []).cast<Map>();
        String when(dynamic v) { final x = DateTime.tryParse('$v')?.toLocal(); return x == null ? '' : '${shortDate(x)} ${x.year}'; }
        return Screen(back: true, title: t('Privacy center', 'প্রাইভেসি সেন্টার'), sub: t('Your data, your choice.', 'আপনার তথ্য, আপনার সিদ্ধান্ত।'), children: [
          if (d['deleteAfter'] != null) NoteCard(t('Your account is set to be deleted', 'আপনার অ্যাকাউন্ট মুছে ফেলার জন্য ঠিক করা আছে'),
              t('On ${when(d['deleteAfter'])}. Tap here to keep it.', '${when(d['deleteAfter'])} তারিখে। রাখতে চাইলে এখানে চাপুন।'), color: ds.warningSoft,
              onTap: () async { if (await attempt(context, () => ref.api.post('/me/privacy/keep-account'))) ref.reload(['/me/privacy']); }),
          Sec(t('Download', 'ডাউনলোড')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            RowTile(t('All my data (JSON)', 'আমার সব তথ্য (JSON)'), icon: LucideIcons.fileJson, sub: t('Every record, health and cycle values opened', 'প্রতিটি রেকর্ড, স্বাস্থ্য ও পিরিয়ডের মানসহ'), chev: true, onTap: () => _download(context, ref, false)),
            RowTile(t('Short summary (PDF)', 'সংক্ষিপ্ত সারাংশ (PDF)'), icon: LucideIcons.fileText, toneIndex: 1, sub: t('What we hold, counted by type', 'কী কী তথ্য আছে, ধরন অনুযায়ী গোনা'), chev: true, onTap: () => _download(context, ref, true)),
          ])),
          Sec(t('Delete one area', 'একটি অংশ মুছুন')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, a) in areas.indexed)
              RowTile(lx(a['label']), icon: [LucideIcons.flower2, LucideIcons.heartPulse, LucideIcons.wallet, LucideIcons.baby][i % 4], toneIndex: i, sub: lx(a['what']),
                  trailText: (a['count'] ?? 0) == 0 ? t('Empty', 'খালি') : t('Delete', 'মুছুন'), trailColor: (a['count'] ?? 0) == 0 ? ds.disabled : Ds.danger,
                  onTap: (a['count'] ?? 0) == 0 ? null : () => _deleteArea(context, ref, a)),
          ])),
          Sec(t('Who can see what', 'কে কী দেখতে পায়')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            if (sees.isEmpty) RowTile(t('Only you', 'শুধু আপনি'), icon: LucideIcons.lock, sub: t('You are not in a circle, family or institution.', 'আপনি কোনো সার্কেল, পরিবার বা প্রতিষ্ঠানে নেই।')),
            for (final (i, s) in sees.indexed) RowTile(lx(s['who']), icon: LucideIcons.eye, toneIndex: i, sub: lx(s['what'])),
            RowTile(t('DayScore staff', 'DayScore কর্মী'), icon: LucideIcons.shieldCheck, toneIndex: 2, sub: lx(d['admins'])),
          ])),
          Sec(t('Consent log', 'সম্মতির তালিকা')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final c in consents) RowTile(lx(c['label']), icon: c['granted'] == true ? LucideIcons.circleCheck : LucideIcons.circleX, toneIndex: c['granted'] == true ? 1 : 3,
                sub: '${c['granted'] == true ? t('Given', 'দেওয়া হয়েছে') : t('Taken back', 'ফিরিয়ে নেওয়া')} · ${when(c['at'])}',
                trailText: c['granted'] == true && ['HEALTH', 'CYCLE', 'FOOD_PHOTO', 'AI', 'ADS_PERSONAL'].contains(c['kind']) && consents.firstWhere((x) => x['kind'] == c['kind']) == c ? t('Take back', 'ফিরিয়ে নিন') : null,
                onTap: c['granted'] == true && consents.firstWhere((x) => x['kind'] == c['kind']) == c && c['kind'] != 'TERMS' ? () async {
                  if (!await confirm(context, t('Take back this consent?', 'এই সম্মতি ফিরিয়ে নেবেন?'), t('The feature stops using this data. Your old records stay until you delete them above.', 'ফিচারটি আর এই তথ্য ব্যবহার করবে না। পুরোনো তথ্য ওপরে মুছে না দেওয়া পর্যন্ত থাকবে।'), t('Take back', 'ফিরিয়ে নিন'))) return;
                  if (context.mounted && await attempt(context, () => ref.api.post('/me/privacy/consent', {'kind': c['kind'], 'granted': false}))) ref.reload(['/me/privacy']);
                } : null),
          ])),
          Sec(t('Signed-in devices', 'সাইন ইন করা ডিভাইস')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            for (final (i, s) in sessions.indexed) RowTile(s['deviceName'] ?? t('Unknown device', 'অজানা ডিভাইস'), icon: s['platform'] == 'web' ? LucideIcons.laptop : LucideIcons.smartphone, toneIndex: i,
                sub: s['current'] == true ? t('This device', 'এই ডিভাইস') : '${t('Last seen', 'শেষ দেখা')} ${when(s['lastSeenAt'])}${s['city'] != null ? ' · ${s['city']}' : ''}',
                trailText: s['current'] == true ? null : t('Sign out', 'সাইন আউট'),
                onTap: s['current'] == true ? null : () async { if (await attempt(context, () => ref.api.delete('/me/privacy/sessions/${s['id']}'))) ref.reload(['/me/privacy']); }),
          ])),
          Sec(t('Whole account', 'পুরো অ্যাকাউন্ট')),
          NoteCard(t('Delete everything', 'সব মুছে ফেলুন'), t('Your account and all data are erased 30 days after you ask. Sign in before then to cancel.', 'চাওয়ার ৩০ দিন পর অ্যাকাউন্ট ও সব তথ্য মুছে যাবে। তার আগে সাইন ইন করলে বাতিল হবে।'), color: ds.dangerSoft),
          Btn(t('Delete my account', 'আমার অ্যাকাউন্ট মুছুন'), kind: BtnKind.danger, onTap: () async {
            if (!await confirm(context, t('Delete your account?', 'অ্যাকাউন্ট মুছবেন?'), t('You will be signed out now. Everything is erased after 30 days.', 'এখনই সাইন আউট হবেন। ৩০ দিন পর সব মুছে যাবে।'), t('Delete', 'মুছুন'), danger: true)) return;
            if (context.mounted && await attempt(context, () => ref.api.delete('/me'))) ref.read(authProvider.notifier).signOut();
          }),
        ]);
      });
}

class AccessibilityScreen extends ConsumerWidget {
  const AccessibilityScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(a11yProvider);
    final c = ref.read(a11yProvider.notifier);
    return Screen(back: true, title: t('Easier to use', 'সহজে ব্যবহার'), sub: t('Make DayScore easier to see, hear and use.', 'DayScore দেখা, শোনা ও ব্যবহার আরও সহজ করুন।'), children: [
      Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
        if (ref.on('platform.a11y.largeText')) RowTile(t('Large text', 'বড় লেখা'), icon: LucideIcons.aLargeSmall, sub: t('Bigger letters on every screen', 'সব স্ক্রিনে বড় অক্ষর'), trail: Sw(a.largeText, onChanged: (v) => c.set(largeText: v))),
        if (ref.on('platform.a11y.highContrast')) RowTile(t('High contrast', 'উচ্চ কনট্রাস্ট'), icon: LucideIcons.contrast, toneIndex: 1, sub: t('Darker text and stronger lines', 'গাঢ় লেখা ও স্পষ্ট রেখা'), trail: Sw(a.highContrast, onChanged: (v) => c.set(highContrast: v))),
        if (ref.on('platform.a11y.reducedMotion')) RowTile(t('Less motion', 'কম নড়াচড়া'), icon: LucideIcons.pause, toneIndex: 2, sub: t('Still pictures instead of animations and videos', 'অ্যানিমেশন ও ভিডিওর বদলে স্থির ছবি'), trail: Sw(a.reducedMotion, onChanged: (v) => c.set(reducedMotion: v))),
        if (ref.on('platform.a11y.voiceFirst')) RowTile(t('Voice-first', 'ভয়েস-প্রথম'), icon: LucideIcons.volume2, toneIndex: 3, sub: t('A button on Home reads your day aloud, and every tick is spoken', 'হোমের একটি বোতাম আপনার দিন পড়ে শোনায়, প্রতিটি টিক বলে দেয়'),
            trail: Sw(a.voiceFirst, onChanged: (v) { c.set(voiceFirst: v); if (v) Voice.speak(t('Voice-first is on.', 'ভয়েস-প্রথম চালু হয়েছে।'), force: true); })),
      ])),
      NoteCard(t('Screen readers', 'স্ক্রিন রিডার'), t('TalkBack and VoiceOver read every button by name. Your phone’s own text size and motion settings are followed too.', 'টকব্যাক ও ভয়েসওভার প্রতিটি বোতামের নাম পড়ে। ফোনের নিজের লেখার আকার ও মোশন সেটিংসও মানা হয়।')),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Preview', 'নমুনা'), (ty) => ty.caption, color: context.ds.text2), gap8,
        Tx(t('Good morning. 3 small tasks today.', 'শুভ সকাল। আজ ৩টি ছোট কাজ।'), (ty) => ty.titleS),
        Tx(t('One at a time is enough.', 'একটি একটি করে যথেষ্ট।'), (ty) => ty.bodyM, color: context.ds.text2),
      ])),
    ]);
  }
}

/// Apple Health on iPhone: read steps and sleep for the last week and send them like the phone's own counts.
Future<int> syncAppleHealth(WidgetRef ref) async {
  if (!AppleHealth.supported || !await AppleHealth.authorize()) return 0;
  var n = 0;
  for (final d in await AppleHealth.steps()) {
    if ((d['steps'] ?? 0) > 0) { await ref.api.post('/steps', {'date': d['date'], 'steps': d['steps'], 'source': 'APPLE_HEALTH'}).catchError((_) => null); n++; }
  }
  for (final s in await AppleHealth.sleep()) {
    await ref.api.put('/sleep', {'date': s['date'], 'bedTime': s['bedTime'], 'wakeTime': s['wakeTime']}).catchError((_) => null);
    n++;
  }
  HapticFeedback.lightImpact();
  return n;
}
