// M48 (Master Part F.5, F.7): sick-day care and the calm safety card.
import 'package:url_launcher/url_launcher.dart';
import '../ui/kit.dart';

const _feelIcon = <String, IconData>{
  'thermometer': LucideIcons.thermometer, 'droplets': LucideIcons.droplets, 'wind': LucideIcons.wind, 'flame': LucideIcons.flame, 'brain': LucideIcons.brain, 'stethoscope': LucideIcons.stethoscope,
};
const _since = [('TODAY', 'Today', 'আজ থেকে'), ('YESTERDAY', 'Yesterday', 'গতকাল থেকে'), ('DAYS_2_3', '2 to 3 days', '২-৩ দিন'), ('DAYS_4_PLUS', '4 days or more', '৪ দিন বা বেশি')];

Future<void> _call(String number) => launchUrl(Uri.parse('tel:$number'));

/// The calm card shown when words of self-harm or an emergency appear in chat, and when a sick check-in says "worse".
class SafetyCard extends StatelessWidget {
  const SafetyCard({super.key, required this.sheet, this.kind = 'SELF_HARM'});
  final Map sheet;
  final String kind;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final contacts = (sheet['emergency'] as List?) ?? const [{'label': {'en': 'National emergency', 'bn': 'জাতীয় জরুরি সেবা'}, 'number': '999'}];
    return Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(20), border: Border.all(color: Ds.danger.withValues(alpha: .5), width: 1.5)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [const Icon(LucideIcons.heartHandshake, size: 20, color: Ds.danger), gap8, Expanded(child: Tx(kind == 'SELF_HARM' ? t('You are not alone', 'আপনি একা নন') : t('Get help now', 'এখনই সাহায্য নিন'), (ty) => ty.titleS))]),
          gap8,
          Tx(kind == 'SELF_HARM' ? t('Please talk to someone right now. These lines are there for you.', 'এখনই কারও সাথে কথা বলুন। এই নম্বরগুলো আপনার জন্যই।') : t('Do not wait. Call, or go to the nearest hospital.', 'দেরি করবেন না। কল করুন, বা কাছের হাসপাতালে যান।'), (ty) => ty.bodyS, color: ds.text2),
          for (final e in contacts) Padding(padding: const EdgeInsets.only(top: 8), child: Material(color: ds.dangerSoft, borderRadius: BorderRadius.circular(14), child: InkWell(borderRadius: BorderRadius.circular(14), onTap: () => _call('${e['number']}'),
              child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10), child: Row(children: [
                const Icon(LucideIcons.phone, size: 18, color: Ds.danger), gap8, Expanded(child: Tx(lx(e['label']), (ty) => ty.label, max: 2)), Tx('${e['number']}', (ty) => ty.titleS, color: Ds.danger),
              ]))))),
          gap8,
          Btn(t('Call someone I trust', 'বিশ্বাসের কাউকে কল করি'), kind: BtnKind.secondary, icon: LucideIcons.userRound, onTap: () => context.push('/people')),
        ]));
  }
}

/// A small card in chat that opens sick-day care.
class SickChatCard extends StatelessWidget {
  const SickChatCard({super.key});
  @override
  Widget build(BuildContext context) => Box(color: context.ds.infoSoft, shadow: false, onTap: () => context.push('/sick'), child: Row(children: [
        const Icon(LucideIcons.thermometer, size: 22, color: Ds.info), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('I am not well today', 'আজ শরীর ভালো নেই'), (ty) => ty.titleS),
          Tx(t('Two taps, then a rest plan and a care guide.', 'দুই ট্যাপে বিশ্রামের প্ল্যান আর যত্নের গাইড।'), (ty) => ty.caption, color: context.ds.text2),
        ])),
        const Icon(LucideIcons.chevronRight, size: 18),
      ]));
}

class SickScreen extends ConsumerStatefulWidget {
  const SickScreen({super.key});
  @override
  ConsumerState<SickScreen> createState() => _SickState();
}

class _SickState extends ConsumerState<SickScreen> {
  static const path = '/health/sick-care';
  String? feel, since;
  final temp = TextEditingController();
  bool busy = false;

  Future<void> _post(String url, Map<String, dynamic> body) async {
    if (busy) return;
    setState(() => busy = true);
    await attempt(context, () => ref.api.post(url, body));
    ref.reload([path, '/home', '/loop/today', '/tasks/today']);
    ref.invalidate(getProvider(path));
    if (mounted) setState(() => busy = false);
  }

  Widget _lines(BuildContext context, List items, {Color? color, IconData? icon}) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final x in items) Padding(padding: const EdgeInsets.only(top: 8), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 3), child: Icon(icon ?? LucideIcons.dot, size: 16, color: color ?? context.ds.text2)), gap8, Expanded(child: Tx(lx(x), (ty) => ty.bodyM)),
        ])),
      ]);

  @override
  Widget build(BuildContext context) => Load(path, (s) {
        final ds = context.ds;
        final active = s['active'] == true, watching = s['watching'] == true, back = s['recovering'] == true;
        if (!active && !watching && !back) return _start(context, s as Map);
        final g = s['guide'] as Map?, ep = s['episode'] as Map, doc = s['doctorCard'] as Map?;
        final fever = ep['feel'] == 'fever';
        return Screen(back: true, title: active ? t('Sick-day care', 'অসুস্থ দিনের যত্ন') : t('Getting back gently', 'ধীরে ধীরে ফেরা'), sub: g == null ? null : '${lx(g['title'])} · ${t('day ${ep['day']}', 'দিন ${n(ep['day'])}')}', children: [
          // Hospital signs always come first.
          if (g != null) Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: ds.dangerSoft, borderRadius: BorderRadius.circular(20), border: Border.all(color: Ds.danger, width: 1.5)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [const Icon(LucideIcons.siren, size: 20, color: Ds.danger), gap8, Expanded(child: Tx(t('Go to hospital now if', 'এখনই হাসপাতালে যান, যদি'), (ty) => ty.titleS, color: Ds.danger))]),
            _lines(context, g['hospital'] as List, color: Ds.danger, icon: LucideIcons.triangleAlert),
            gap12, Btn(t('Call 999', '৯৯৯-এ কল করুন'), kind: BtnKind.danger, icon: LucideIcons.phone, onTap: () => _call('999')),
          ])),
          if (s['safety'] != null) SafetyCard(sheet: (s['safety']['sheet'] as Map?) ?? const {}, kind: 'EMERGENCY'),
          if (doc != null) Box(color: ds.warningSoft, shadow: false, child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(LucideIcons.stethoscope, size: 22, color: Ds.warning), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tx(t('See a doctor', 'ডাক্তার দেখান'), (ty) => ty.titleS), gap4, Tx(lx(doc['text']), (ty) => ty.bodyM),
              if (ref.routeShown('/health/visits')) Padding(padding: const EdgeInsets.only(top: 8), child: Btn(t('Questions for the doctor', 'ডাক্তারকে যা জিজ্ঞেস করব'), kind: BtnKind.secondary, wide: false, onTap: () => context.push('/health/visits'))),
            ])),
          ])),
          if (s['ask'] != null) Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [const Companion(mood: 'calm', size: 44), gap12, Expanded(child: Tx(t('How do you feel today?', 'আজ কেমন লাগছে?'), (ty) => ty.titleS))]),
            if (fever) ...[gap8, Field('', temp, kb: const TextInputType.numberWithOptions(decimal: true), hint: t('Temperature in °C (optional)', 'তাপমাত্রা °সে (ঐচ্ছিক)'))],
            gap12,
            Row(children: [
              for (final (v, label, kind) in [('BETTER', t('Better', 'ভালো'), BtnKind.soft), ('SAME', t('Same', 'একই'), BtnKind.secondary), ('WORSE', t('Worse', 'খারাপ'), BtnKind.danger)])
                Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 3), child: Btn(label, kind: kind, busy: busy, onTap: () => _post('$path/checkin', {'state': v, if (double.tryParse(temp.text.replaceAll(',', '.')) != null) 'temp': double.parse(temp.text.replaceAll(',', '.'))})))),
            ]),
          ])),
          if (watching) NoteCard(t('I will keep asking for ${s['watchLeft']} more days', 'আরও ${n(s['watchLeft'])} দিন খোঁজ নেব'), t('The risky time can come after the fever goes down. Watch for the hospital signs above.', 'জ্বর নামার পরও ঝুঁকির সময় আসতে পারে। উপরের বিপদ চিহ্নগুলো খেয়াল রাখুন।'), icon: LucideIcons.eye),
          if (back && !watching) NoteCard(t('Welcome back', 'ফিরে আসায় স্বাগত'), t('For two days exercise stays resting, so your body can catch up.', 'দুই দিন ব্যায়াম বিরতিতে থাকবে, যাতে শরীর সামলে নিতে পারে।'), icon: LucideIcons.sprout),
          if (active && g != null) ...[
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Row(children: [const Icon(LucideIcons.house, size: 18), gap8, Tx(t('Care at home', 'ঘরে যত্ন'), (ty) => ty.titleS)]), _lines(context, g['homeCare'] as List)])),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Icon(LucideIcons.soup, size: 18), gap8, Tx(t('Food and drink while sick', 'অসুস্থ অবস্থায় খাবার ও পানীয়'), (ty) => ty.titleS)]), _lines(context, g['food'] as List),
              if ((s['softMeals'] as List).isNotEmpty) ...[gap12, Wrap(spacing: 6, runSpacing: 6, children: [for (final d in (s['softMeals'] as List)) Pill(lx(d['name']), icon: LucideIcons.utensils)])],
            ])),
            Box(color: ds.warningSoft, shadow: false, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Row(children: [const Icon(LucideIcons.stethoscope, size: 18, color: Ds.warning), gap8, Tx(t('See a doctor if', 'ডাক্তার দেখান, যদি'), (ty) => ty.titleS)]), _lines(context, g['doctorWhen'] as List)])),
            Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [const Icon(LucideIcons.bed, size: 18), gap8, Expanded(child: Tx(t('Today is a rest day', 'আজ বিশ্রামের দিন'), (ty) => ty.titleS))]),
              gap4, Tx(lx(s['paused']), (ty) => ty.bodyS, color: ds.text2),
              for (final p in _next(s['plan'] as List)) Padding(padding: const EdgeInsets.only(top: 8), child: Row(children: [
                SizedBox(width: 74, child: Tx(clock(p['at']), (ty) => ty.label, color: ds.brand)),
                Icon(switch (p['kind']) { 'FLUID' => LucideIcons.glassWater, 'REST' => LucideIcons.bed, 'LOG' => LucideIcons.clipboardPen, _ => LucideIcons.soup }, size: 16, color: ds.text2), gap8,
                Expanded(child: Tx(lx(p['title']), (ty) => ty.bodyS)),
              ])),
              gap8, Tx(t('A quiet reminder to drink comes every hour while you are awake. Your medicines stay as they are.', 'জেগে থাকা অবস্থায় প্রতি ঘণ্টায় পানি পানের নীরব রিমাইন্ডার আসবে। আপনার ওষুধ আগের মতোই থাকবে।'), (ty) => ty.caption, color: ds.text2),
            ])),
            Btn(t('I am well now', 'সুস্থ হয়েছি'), icon: LucideIcons.smile, busy: busy, onTap: () => _post('$path/recover', {})),
            Tx(lx(s['note']), (ty) => ty.caption, color: ds.text2, align: TextAlign.center),
            Tx(t('Sources: ', 'সূত্র: ') + [for (final x in (g['sources'] as List)) '${x['title']}'].join('; '), (ty) => ty.caption.copyWith(fontSize: 10), color: ds.text2, align: TextAlign.center, max: 4),
          ],
        ]);
      });

  /// The next few items of the rest plan from now.
  List _next(List plan) {
    final now = TimeOfDay.now();
    final m = now.hour * 60 + now.minute;
    int mins(String s) => int.parse(s.substring(0, 2)) * 60 + int.parse(s.substring(3, 5));
    final later = plan.where((p) => mins('${p['at']}') >= m).toList();
    return (later.isEmpty ? plan : later).take(5).toList();
  }

  Widget _start(BuildContext context, Map s) {
    final ds = context.ds;
    return Screen(back: true, title: t('Not feeling well?', 'শরীর ভালো নেই?'), bottom: [Btn(t('Show my care guide', 'আমার যত্নের গাইড দেখাও'), busy: busy, onTap: feel == null ? null : () => _post('$path/start', {'feel': feel, 'since': since ?? 'TODAY'}))], children: [
      Row(children: [const Companion(mood: 'calm', size: 72), gap12, Expanded(child: Tx(t('I am sorry you are unwell. Two taps and I will turn today into a rest day.', 'শরীর খারাপ শুনে খারাপ লাগছে। দুই ট্যাপেই আজকের দিনটা বিশ্রামের দিন করে দেব।'), (ty) => ty.bodyM))]),
      Sec(t('What do you feel?', 'কী হচ্ছে?')),
      GridView.count(crossAxisCount: 2, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 2.6, children: [
        for (final g in (s['guides'] as List)) GestureDetector(onTap: () => setState(() => feel = g['id']), child: AnimatedContainer(duration: const Duration(milliseconds: 150), padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(color: feel == g['id'] ? ds.primarySoft : ds.surface, borderRadius: BorderRadius.circular(18), border: Border.all(color: feel == g['id'] ? ds.primary : ds.border, width: feel == g['id'] ? 1.5 : 1)),
            child: Row(children: [Icon(_feelIcon[g['icon']] ?? LucideIcons.stethoscope, size: 20, color: ds.brand), gap8, Expanded(child: Tx(lx(g['title']), (ty) => ty.label, max: 2))]))),
      ]),
      Sec(t('Since when?', 'কবে থেকে?')),
      Wrap(spacing: 8, runSpacing: 8, children: [for (final (k, en, bn) in _since) Pill(t(en, bn), selected: (since ?? 'TODAY') == k, onTap: () => setState(() => since = k))]),
      Tx(t('I never name a disease or a dose. I show care advice from WHO, DGHS and NHS, with the hospital signs first.', 'আমি কখনো রোগের নাম বা ওষুধের মাত্রা বলি না। WHO, DGHS ও NHS-এর যত্নের পরামর্শ দেখাই, সবার আগে বিপদ চিহ্ন।'), (ty) => ty.caption, color: ds.text2),
    ]);
  }
}
