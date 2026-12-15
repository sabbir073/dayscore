// Master Part E.6 (level offers) and E.2b point 6 (battery guide).
import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:permission_handler/permission_handler.dart';

import '../core/p4.dart' show LoopReminders;
import '../ui/kit.dart';

const _levels = '/loop/levels';

String areaLabel(String a) => switch (a) {
      'FAITH' => t('Faith', 'ইবাদত'), 'HEALTH' => t('Health', 'স্বাস্থ্য'), 'FITNESS' => t('Exercise', 'ব্যায়াম'), 'FOOD' => t('Food', 'খাবার'), 'MONEY' => t('Money', 'হিসাব'),
      'MIND' => t('Mind', 'মন'), 'PEOPLE' => t('Family and people', 'পরিবার ও মানুষ'), 'WORK' => t('Work and study', 'কাজ ও পড়াশোনা'), _ => t('Home and self', 'ঘর ও নিজের কাজ'),
    };
IconData _areaIcon(String a) => switch (a) {
      'FAITH' => LucideIcons.moon, 'HEALTH' => LucideIcons.heartPulse, 'FITNESS' => LucideIcons.dumbbell, 'FOOD' => LucideIcons.utensils, 'MONEY' => LucideIcons.wallet,
      'MIND' => LucideIcons.brain, 'PEOPLE' => LucideIcons.users, 'WORK' => LucideIcons.briefcase, _ => LucideIcons.house,
    };

/// Home card: one open offer at a time, in the companion's voice. Never red, never "failed".
class LevelOfferCard extends ConsumerWidget {
  const LevelOfferCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('loop.levels')) return const SizedBox.shrink();
    final list = ref.watch(getProvider(_levels)).value as List?;
    final o = list?.where((x) => x['offer'] != null).firstOrNull;
    if (o == null) return const SizedBox.shrink();
    final ds = context.ds;
    final up = o['offer'] == 'UP', area = areaLabel(o['area'] as String);
    return Box(color: up ? ds.successSoft : ds.infoSoft, shadow: false, onTap: () => context.push('/levels'), child: Row(children: [
      Icon(up ? LucideIcons.trendingUp : LucideIcons.feather, color: up ? Ds.success : Ds.info), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(up ? t('$area: ready for the next step?', '$area: পরের ধাপে যাবেন?') : t('$area: shall we make it lighter?', '$area: একটু হালকা করি?'), (ty) => ty.titleS),
        Tx(up ? t('${o['rate']}% done over two weeks. You choose.', 'দুই সপ্তাহে ${n(o['rate'])}% হয়েছে। সিদ্ধান্ত আপনার।') : t('This week was heavy. A smaller plan is still a plan.', 'এ সপ্তাহটা ভারী গেছে। ছোট পরিকল্পনাও পরিকল্পনা।'), (ty) => ty.bodyS, color: ds.text2, max: 2),
      ])),
      Icon(LucideIcons.chevronRight, size: 18, color: ds.text2),
    ]));
  }
}

class LevelsScreen extends ConsumerStatefulWidget {
  const LevelsScreen({super.key});
  @override
  ConsumerState<LevelsScreen> createState() => _LevelsState();
}

class _LevelsState extends ConsumerState<LevelsScreen> {
  String? busy;

  Future<void> answer(Map o, String answer, [String? id]) async {
    setState(() => busy = o['area'] as String);
    final ok = await attempt(context, () => ref.api.post('$_levels/${o['area']}', {'answer': answer, 'id': ?id}));
    if (!mounted) return;
    setState(() => busy = null);
    if (!ok) return;
    ref.reload([_levels, '/home', '/loop/today', '/days', '/plan/catalog']);
    toast(context, switch (answer) {
      'UP' => t('Added to your plan from today.', 'আজ থেকে আপনার পরিকল্পনায় যোগ হয়েছে।'),
      'DOWN' => t('Paused. Turn it back on any time from your plan.', 'বন্ধ রাখা হয়েছে। পরিকল্পনা থেকে যেকোনো সময় আবার চালু করতে পারবেন।'),
      _ => t('Kept as it is. I will not ask again for two weeks.', 'যেমন আছে তেমনই থাকল। দুই সপ্তাহ আর জিজ্ঞেস করব না।'),
    });
  }

  @override
  Widget build(BuildContext context) => Load(_levels, (d) {
        final ds = context.ds;
        final list = (d as List).cast<Map>();
        final offers = list.where((o) => o['offer'] != null).toList(), rest = list.where((o) => o['offer'] == null).toList();
        Widget steps(int level) => Row(mainAxisSize: MainAxisSize.min, children: [
              for (var i = 1; i <= 3; i++) Container(width: 18, height: 6, margin: const EdgeInsets.only(right: 3), decoration: BoxDecoration(color: i <= level ? ds.brand : ds.primarySoft, borderRadius: BorderRadius.circular(3))),
            ]);
        Widget head(Map o) => Row(children: [
              IconBadge(_areaIcon(o['area'] as String)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(areaLabel(o['area'] as String), (ty) => ty.titleS),
                Row(children: [steps((o['level'] as num).toInt()), gap4, Tx(lx(o['levelName']), (ty) => ty.caption, color: ds.text2)]),
              ])),
              Tx('${n(o['rate'])}%', (ty) => ty.titleS, color: ds.text2),
            ]);
        return Screen(back: true, title: t('Growing my routine', 'রুটিন বাড়ানো'), children: [
          Tx(t('Each part of your day has three levels: starting, steady and advanced. After two good weeks I offer one more step; after a hard week, an easier one. You always choose.', 'আপনার দিনের প্রতিটি অংশের তিনটি ধাপ: শুরু, নিয়মিত, এগিয়ে। দুটি ভালো সপ্তাহের পর আমি এক ধাপ বাড়ানোর প্রস্তাব দিই; কঠিন সপ্তাহের পর সহজ করার। সিদ্ধান্ত সবসময় আপনার।'), (ty) => ty.bodyS, color: ds.text2, max: 6),
          if (list.isEmpty) Empty(t('Nothing to show yet', 'এখনো দেখানোর কিছু নেই'), t('Once your plan has run for a few days, the levels appear here.', 'আপনার পরিকল্পনা কয়েক দিন চললে ধাপগুলো এখানে দেখাবে।'), icon: LucideIcons.trendingUp),
          for (final o in offers) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            head(o), gap12,
            Tx(o['offer'] == 'UP' ? t('You kept this up for two weeks. Pick one thing to add, or keep it as it is.', 'দুই সপ্তাহ ধরে এটা ধরে রেখেছেন। একটি জিনিস যোগ করুন, অথবা যেমন আছে রাখুন।') : t('This week was hard here. Pause one thing for now; your streak is not judged by it.', 'এ সপ্তাহে এখানে কষ্ট হয়েছে। আপাতত একটি জিনিস বন্ধ রাখুন; এতে আপনার ধারাবাহিকতা কমবে না।'), (ty) => ty.bodyS, color: ds.text2, max: 4),
            gap8,
            for (final c in o['choices'] as List) RowTile(lx(c['title']), icon: ic(c['icon'] as String?), sub: c['note'] == null ? null : lx(c['note']),
                trailText: o['offer'] == 'UP' ? t('Add', 'যোগ করুন') : t('Pause', 'বন্ধ রাখুন'), trailColor: ds.brand, onTap: busy != null ? null : () => answer(o, o['offer'] as String, c['id'] as String)),
            gap8,
            Btn(t('Keep it as it is', 'যেমন আছে থাকুক'), kind: BtnKind.soft, busy: busy == o['area'], onTap: () => answer(o, 'STAY')),
          ])),
          if (rest.isNotEmpty) Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [for (final o in rest) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: head(o))])),
        ]);
      });
}

// ---- Battery guide -------------------------------------------------------------------------------------------------

/// Steps per phone maker. Menu names differ a little between Android versions, so each list ends with what to look for.
const _brands = <(String, String, List<(String, String)>)>[
  ('xiaomi', 'Xiaomi / Redmi / Poco', [
    ('Settings → Apps → Manage apps → DayScore → Battery saver → No restrictions', 'সেটিংস → অ্যাপস → ম্যানেজ অ্যাপস → DayScore → ব্যাটারি সেভার → No restrictions'),
    ('On the same page turn on Autostart', 'একই পাতায় Autostart চালু করুন'),
    ('Open recent apps, long-press DayScore and tap the lock', 'রিসেন্ট অ্যাপস খুলে DayScore চেপে ধরে তালা চিহ্নে ট্যাপ করুন'),
  ]),
  ('samsung', 'Samsung', [
    ('Settings → Apps → DayScore → Battery → Unrestricted', 'সেটিংস → অ্যাপস → DayScore → ব্যাটারি → Unrestricted'),
    ('Settings → Battery → Background usage limits → Never sleeping apps → add DayScore', 'সেটিংস → ব্যাটারি → Background usage limits → Never sleeping apps → DayScore যোগ করুন'),
  ]),
  ('oppo', 'Oppo / Realme / OnePlus', [
    ('Settings → Battery → More settings → Optimise battery use → DayScore → Don\'t optimise', 'সেটিংস → ব্যাটারি → More settings → Optimise battery use → DayScore → Don\'t optimise'),
    ('Settings → Apps → Auto launch → turn on DayScore', 'সেটিংস → অ্যাপস → Auto launch → DayScore চালু করুন'),
    ('Open recent apps, tap ⋮ on DayScore and choose Lock', 'রিসেন্ট অ্যাপস খুলে DayScore-এর ⋮ চেপে Lock বেছে নিন'),
  ]),
  ('vivo', 'Vivo / iQOO', [
    ('Settings → Battery → Background power consumption management → DayScore → Don\'t restrict', 'সেটিংস → ব্যাটারি → Background power consumption management → DayScore → Don\'t restrict'),
    ('Settings → Apps → Autostart → turn on DayScore', 'সেটিংস → অ্যাপস → Autostart → DayScore চালু করুন'),
  ]),
  ('transsion', 'Tecno / Infinix / itel', [
    ('Phone Master → App management → Auto-start management → turn on DayScore', 'Phone Master → App management → Auto-start management → DayScore চালু করুন'),
    ('Settings → Battery → App battery saver (or Battery Lab) → DayScore → No restriction', 'সেটিংস → ব্যাটারি → App battery saver (বা Battery Lab) → DayScore → No restriction'),
  ]),
  ('huawei', 'Huawei / Honor', [
    ('Settings → Battery → App launch → DayScore → Manage manually, and keep all three switches on', 'সেটিংস → ব্যাটারি → App launch → DayScore → Manage manually, তিনটি সুইচই চালু রাখুন'),
  ]),
  ('other', 'Other Android', [
    ('Settings → Apps → DayScore → Battery → Unrestricted (or "Don\'t optimise")', 'সেটিংস → অ্যাপস → DayScore → ব্যাটারি → Unrestricted (বা "Don\'t optimise")'),
    ('Settings → Apps → Special access → Alarms and reminders → allow DayScore', 'সেটিংস → অ্যাপস → Special access → Alarms and reminders → DayScore-কে অনুমতি দিন'),
  ]),
];

String brandKey(String maker) {
  final m = maker.toLowerCase();
  if (RegExp('xiaomi|redmi|poco').hasMatch(m)) return 'xiaomi';
  if (m.contains('samsung')) return 'samsung';
  if (RegExp('oppo|realme|oneplus').hasMatch(m)) return 'oppo';
  if (RegExp('vivo|iqoo').hasMatch(m)) return 'vivo';
  if (RegExp('tecno|infinix|itel|transsion').hasMatch(m)) return 'transsion';
  if (RegExp('huawei|honor').hasMatch(m)) return 'huawei';
  return 'other';
}

/// Home card, shown only after reminders were late twice and until the guide has been opened once.
class BatteryGuideCard extends ConsumerWidget {
  const BatteryGuideCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!LoopReminders.guideDue(ref.watch(prefsProvider))) return const SizedBox.shrink();
    final ds = context.ds;
    return Box(color: ds.warningSoft, shadow: false, onTap: () => context.push('/battery-guide'), child: Row(children: [
      const Icon(LucideIcons.batteryWarning, color: Ds.warning), gap12,
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('Some reminders came late', 'কিছু রিমাইন্ডার দেরিতে এসেছে'), (ty) => ty.titleS),
        Tx(t('Your phone is holding them back to save battery. Two minutes fixes it.', 'ব্যাটারি বাঁচাতে আপনার ফোন এগুলো আটকে রাখছে। দুই মিনিটে ঠিক করা যায়।'), (ty) => ty.bodyS, color: ds.text2, max: 2),
      ])),
      Icon(LucideIcons.chevronRight, size: 18, color: ds.text2),
    ]));
  }
}

class BatteryGuideScreen extends ConsumerStatefulWidget {
  const BatteryGuideScreen({super.key});
  @override
  ConsumerState<BatteryGuideScreen> createState() => _BatteryGuideState();
}

class _BatteryGuideState extends ConsumerState<BatteryGuideScreen> {
  String brand = 'other';
  bool get _android => !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  @override
  void initState() {
    super.initState();
    LoopReminders.guideSeen(ref.read(prefsProvider));
    if (_android) {
      DeviceInfoPlugin().androidInfo.then((i) { if (mounted) setState(() => brand = brandKey('${i.manufacturer} ${i.brand}')); }).catchError((_) {});
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final b = _brands.firstWhere((x) => x.$1 == brand);
    return Screen(back: true, title: t('Reminders on time', 'রিমাইন্ডার সময়মতো'), children: [
      Tx(t('Many phones stop apps in the background to save battery. Then a medicine or prayer reminder can ring late. Tell your phone to leave DayScore alone:', 'অনেক ফোন ব্যাটারি বাঁচাতে পেছনের অ্যাপ বন্ধ করে দেয়। তখন ওষুধ বা নামাজের রিমাইন্ডার দেরিতে বাজতে পারে। আপনার ফোনকে বলুন DayScore-কে যেন না থামায়:'), (ty) => ty.bodyM, max: 6),
      Sec(t('Your phone', 'আপনার ফোন')),
      Wrap(spacing: 8, runSpacing: 8, children: [for (final x in _brands) Pill(x.$1 == 'other' ? t('Other Android', 'অন্য অ্যান্ড্রয়েড') : x.$2, selected: x.$1 == brand, onTap: () => setState(() => brand = x.$1))]),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (i, s) in b.$3.indexed) Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(width: 24, height: 24, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: Tx(n(i + 1), (ty) => ty.caption, color: ds.brand)), gap12,
          Expanded(child: Tx(t(s.$1, s.$2), (ty) => ty.bodyM, max: 5)),
        ])),
        gap8,
        Tx(t('Menu names change a little between models. Look for "Battery", "Autostart" or "Background" under the app\'s settings.', 'মডেলভেদে মেনুর নাম একটু আলাদা হয়। অ্যাপের সেটিংসে "Battery", "Autostart" বা "Background" খুঁজুন।'), (ty) => ty.caption, color: ds.text2, max: 4),
        gap12,
        Btn(t('Open DayScore app settings', 'DayScore অ্যাপের সেটিংস খুলুন'), kind: BtnKind.secondary, onTap: () => openAppSettings()),
      ])),
      NoteCard(t('Works without internet', 'ইন্টারনেট ছাড়াও চলে'), t('Reminders are kept on the phone for the next 48 hours, so they ring even with data off.', 'পরের ৪৮ ঘণ্টার রিমাইন্ডার ফোনেই রাখা থাকে, তাই ডেটা বন্ধ থাকলেও বাজে।'), icon: LucideIcons.wifiOff),
    ]);
  }
}
