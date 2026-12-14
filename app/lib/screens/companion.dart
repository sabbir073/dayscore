import '../ui/popup_host.dart';
import '../ui/kit.dart';
import 'finance.dart' show askText;
import 'care.dart';
import 'chart.dart' show DietChatCard;

class CompanionScreen extends ConsumerStatefulWidget {
  const CompanionScreen({super.key});
  @override
  ConsumerState<CompanionScreen> createState() => _CompanionState();
}

class _CompanionState extends ConsumerState<CompanionScreen> {
  final input = TextEditingController();
  final scroll = ScrollController();
  List<Map<String, dynamic>>? messages;
  /// Figma P06: today's free messages are used up.
  Future<void> _limit() async {
    final go = await showDialog<bool>(context: context, builder: (c) => AppDialog(
      icon: LucideIcons.lock, title: t('Today’s $limit questions are done', 'আজকের ${n(limit)}টি প্রশ্ন শেষ'),
      body: t('Let’s talk again tomorrow! Premium gives 100 messages a day.', 'কাল আবার কথা হবে! প্রিমিয়ামে দিনে ১০০ বার কথা বলা যায়।'),
      actions: [Btn(t('See Premium', 'প্রিমিয়াম দেখুন'), onTap: () => Navigator.pop(c, true)), Btn(t('Talk tomorrow', 'কাল কথা হবে'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]));
    if (go == true && mounted) context.push('/subscription');
  }

  int left = 0, limit = 10;
  bool sending = false;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final r = await ref.read(apiProvider).get('/companion') as Map;
      if (!mounted) return;
      setState(() { messages = [for (final m in r['messages'] as List) (m as Map).cast<String, dynamic>()]; left = r['left']; limit = r['limit']; error = null; });
      _down();
    } on ApiError catch (e) {
      if (mounted) setState(() { messages ??= []; error = e.offline ? t('You are offline. Your companion needs internet.', 'আপনি অফলাইনে। সঙ্গীর জন্য ইন্টারনেট দরকার।') : e.message; });
    }
  }

  void _down() => WidgetsBinding.instance.addPostFrameCallback((_) { if (scroll.hasClients) scroll.animateTo(scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut); });

  Future<void> send([String? preset]) async {
    final text = (preset ?? input.text).trim();
    if (text.isEmpty || sending) return;
    if (left <= 0) { _limit(); return; }
    input.clear();
    final reply = <String, dynamic>{'role': 'assistant', 'content': ''};
    setState(() { sending = true; messages = [...?messages, {'role': 'user', 'content': text}, reply]; });
    _down();
    try {
      await for (final ev in ref.read(apiProvider).chat(text)) {
        if (!mounted) return;
        if (ev['limitReached'] == true) {
          setState(() { messages = messages!.sublist(0, messages!.length - 2); left = 0; });
          _limit();
          break;
        }
        if (ev['delta'] != null) setState(() => reply['content'] = '${reply['content']}${ev['delta']}');
        if (ev['done'] == true) setState(() { left = ev['left'] ?? left - 1; limit = ev['limit'] ?? limit; reply['safety'] = ev['safety']; reply['card'] = ev['card']; });
        _down();
      }
    } catch (_) {
      if (mounted) setState(() => reply['content'] = t('I could not answer just now. Please try again.', 'এই মুহূর্তে উত্তর দিতে পারিনি। আবার চেষ্টা করুন।'));
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds, ty = context.ty;
    final name = ref.watch(authProvider).firstName;
    final buddy = companionName(ref);
    final list = messages;
    Widget bubble(Map m) {
      final me = m['role'] == 'user';
      final text = (m['content'] ?? '').toString();
      return Align(alignment: me ? Alignment.centerRight : Alignment.centerLeft, child: Container(
        margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width.clamp(0, 640) * .76),
        decoration: BoxDecoration(color: me ? ds.primary : ds.surface,
            borderRadius: BorderRadius.only(topLeft: const Radius.circular(20), topRight: const Radius.circular(20), bottomLeft: Radius.circular(me ? 20 : 6), bottomRight: Radius.circular(me ? 6 : 20))),
        child: text.isEmpty ? SizedBox(width: 28, height: 14, child: Center(child: LinearProgressIndicator(color: ds.primary, backgroundColor: ds.primarySoft, minHeight: 3))) : Tx(text, (ty) => ty.bodyM, color: me ? Colors.white : ds.text),
      ));
    }
    final last = list?.lastOrNull;
    final when = DateTime.tryParse('${last?['createdAt'] ?? ''}')?.toLocal();
    final quick = [t('Plan my day', 'আজকের পরিকল্পনা'), t('I feel tired', 'ক্লান্ত লাগছে'), t('How can I save money?', 'টাকা জমাব কীভাবে?'), t('Help me sleep better', 'ভালো ঘুমের উপায়')];

    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
      // Figma 44: title bar, then the companion's portrait, name and status.
      Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: SizedBox(height: 44, child: Row(children: [
        if (ref.routeShown('/faith')) CircleBtn(LucideIcons.moonStar, bg: ds.surface, label: t('Faith', 'ধর্ম'), onTap: () => context.push('/faith')) else const SizedBox(width: 44),
        Expanded(child: Tx(t('Companion', 'সঙ্গী'), (ty) => ty.titleS, align: TextAlign.center)),
        UiKey('companion.menu', child: CircleBtn(LucideIcons.ellipsis, bg: ds.surface, label: t('More', 'আরও'), onTap: () => _more(context))),
      ]))),
      Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), child: InkWell(borderRadius: BorderRadius.circular(16), onTap: () => context.push('/companion/profile'), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        Container(width: 52, height: 52, clipBehavior: Clip.antiAlias, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle), child: const Companion(mood: 'wave', size: 52, portrait: true)), gap12,
        Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Tx(buddy, (ty) => ty.titleM),
          Row(children: [Container(width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFF22B07D), shape: BoxShape.circle)), gap4,
            Tx(t('Online · by your side · $left left today', 'অনলাইন · আপনার পাশে · আজ ${n(left)}টি বাকি'), (ty) => ty.caption, color: ds.text2)]),
        ]),
      ]))),
      if (when != null) Padding(padding: const EdgeInsets.only(top: 6), child: Tx('${relDay(when)}, ${clockOf(when)}', (ty) => ty.caption, color: ds.text2)),
      Expanded(child: list == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 12, 16, 8), children: [
              if (error != null) NoteCard('', error!, color: ds.warningSoft, onTap: load),
              if (list.isEmpty && error == null) bubble({'role': 'assistant', 'content': t('Hello $name, I am $buddy. I am here to help you plan your day, reflect, or just talk. What is on your mind?', 'আসসালামু আলাইকুম $name, আমি $buddy। দিনের পরিকল্পনা, ভাবনা বা শুধু কথা বলার জন্য আমি আছি। কী ভাবছেন?')}),
              for (final m in list) ...[
                bubble(m),
                if (m['safety'] is Map) Padding(padding: const EdgeInsets.only(bottom: 12), child: SafetyCard(sheet: (m['safety'] as Map)['sheet'] as Map? ?? const {}, kind: '${(m['safety'] as Map)['kind'] ?? ''}')),
                if (m['card'] == 'DIET_CHART') const Padding(padding: EdgeInsets.only(bottom: 12), child: DietChatCard()),
                if (m['card'] == 'SICK') const Padding(padding: EdgeInsets.only(bottom: 12), child: SickChatCard()),
              ],
              if (!sending && list.lastOrNull?['safety'] == null) Wrap(spacing: 8, runSpacing: 8, children: [
                for (final s in quick) Material(color: Colors.transparent, shape: StadiumBorder(side: BorderSide(color: ds.primary, width: 1.2)), child: InkWell(customBorder: const StadiumBorder(), onTap: () => send(s),
                    child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), child: Tx(s, (ty) => ty.bodyS, color: ds.brand)))),
              ]),
            ])),
      Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 12), child: Row(children: [
        Expanded(child: Container(
          height: 52, padding: const EdgeInsets.fromLTRB(20, 0, 8, 0), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(26)),
          child: Row(children: [
            Expanded(child: UiKey('companion.input', child: TextField(controller: input, style: ty.bodyM, minLines: 1, maxLines: 3, cursorColor: ds.primary, textInputAction: TextInputAction.send, onSubmitted: (_) => send(),
                decoration: InputDecoration(border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none, isDense: true, filled: true, fillColor: Colors.transparent, contentPadding: EdgeInsets.zero, hintText: t('Write something…', 'কিছু লিখুন…'), hintStyle: ty.bodyM.c(ds.disabled))))),
            Icon(LucideIcons.mic, size: 20, color: ds.text2), gap8,
          ]),
        )), gap8,
        Material(color: sending ? ds.borderStrong : ds.primary, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: sending ? null : send,
            child: const SizedBox.square(dimension: 52, child: Icon(LucideIcons.send, color: Colors.white, size: 22)))),
      ])),
    ])))));
  }

  void _more(BuildContext context) => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
        RowTile(t('Your companion', 'আপনার সঙ্গী'), icon: LucideIcons.smile, chev: true, onTap: () { Navigator.pop(c); context.push('/companion/profile'); }),
        if (ref.routeShown('/sick')) RowTile(t('I am not feeling well today', 'আজ শরীর ভালো নেই'), icon: LucideIcons.thermometer, chev: true, onTap: () { Navigator.pop(c); context.push('/sick'); }),
        if (ref.routeShown('/diet/chart')) RowTile(t("Today's plate", 'আজকের প্লেট'), icon: LucideIcons.utensils, chev: true, onTap: () { Navigator.pop(c); context.push('/diet/chart'); }),
        if (ref.routeShown('/faith')) RowTile(t('Faith', 'ধর্ম'), icon: LucideIcons.moonStar, chev: true, onTap: () { Navigator.pop(c); context.push('/faith'); }),
        if (ref.routeShown('/community')) RowTile(t('Community', 'কমিউনিটি'), icon: LucideIcons.newspaper, chev: true, onTap: () { Navigator.pop(c); context.push('/community'); }),
        if (ref.routeShown('/chats')) RowTile(t('Chats', 'চ্যাট'), icon: LucideIcons.messagesSquare, chev: true, onTap: () { Navigator.pop(c); context.push('/chats'); }),
        if (ref.routeShown('/circles')) RowTile(t('Groups', 'গ্রুপ'), icon: LucideIcons.usersRound, chev: true, onTap: () { Navigator.pop(c); context.push('/circles'); }),
        if (ref.routeShown('/friends')) RowTile(t('Friends', 'বন্ধুরা'), icon: LucideIcons.users, chev: true, onTap: () { Navigator.pop(c); context.push('/friends'); }),
      ]), title: t('More', 'আরও'));
}

String companionName(WidgetRef ref) {
  final s = ref.watch(authProvider.notifier).settings;
  final v = '${s['companionName'] ?? ''}'.trim();
  return v.isEmpty ? t('Mithu', 'মিঠু') : v;
}

String companionTone(String? v) => switch (v) { 'COACH' => t('Like a coach', 'কোচের মতো'), 'ELDER' => t('Like an elder', 'বড় ভাই-বোনের মতো'), _ => t('Like a friend', 'বন্ধুর মতো') };

/// Figma 45: the companion's page: big hero, how it feels now, tone and name.
class CompanionProfileScreen extends ConsumerWidget {
  const CompanionProfileScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ds = context.ds;
    final a = ref.watch(authProvider);
    final s = ref.watch(authProvider.notifier).settings;
    final buddy = companionName(ref);
    final since = DateTime.tryParse('${a.user?['createdAt']}');
    final days = since == null ? 1 : DateTime.now().difference(since).inDays + 1;
    final home = ref.watch(getProvider('/home')).value as Map?;
    final score = num0(home?['score']).toInt();
    final now = score >= 70 ? 0 : score >= 40 ? 1 : score >= 15 ? 2 : 3;
    const moods = ['joy', 'calm', 'worried', 'sad'];
    final names = [t('Happy', 'খুশি'), t('Calm', 'শান্ত'), t('Worried', 'চিন্তিত'), t('Low', 'মন খারাপ')];
    return Screen(back: true, title: t('Your companion', 'আপনার সঙ্গী'), children: [
      Container(
        width: double.infinity, padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(28), gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color.lerp(ds.primary, Colors.white, .16)!, ds.primary])),
        child: Column(children: [
          Companion(mood: moods[now], size: 190),
          Tx(buddy, (ty) => ty.display, color: Colors.white),
          Tx(t('With you for $days days', '${n(days)} দিন ধরে আপনার সাথে'), (ty) => ty.bodyS, color: Colors.white),
        ]),
      ),
      Box(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Tx(t('How $buddy feels now', '$buddy-র মন এখন'), (ty) => ty.titleS), gap12,
        Row(children: [
          for (var i = 0; i < 4; i++) ...[
            if (i > 0) gap8,
            Expanded(child: Container(
              padding: const EdgeInsets.only(top: 6, bottom: 8),
              decoration: BoxDecoration(color: i == now ? ds.primarySoft : ds.muted, borderRadius: BorderRadius.circular(16), border: i == now ? Border.all(color: ds.primary, width: 2) : null),
              child: Column(children: [Companion(mood: moods[i], size: 48, portrait: true), gap4, Tx(names[i], (ty) => ty.caption, color: i == now ? ds.brand : ds.text2)]),
            )),
          ],
        ]),
        gap12,
        Tx(t('When your score is good, $buddy is happy. On hard days $buddy stays by your side.', 'আপনার স্কোর ভালো থাকলে $buddy খুশি থাকে। খারাপ দিনে সে আপনার পাশে থাকে।'), (ty) => ty.bodyS, color: ds.text2),
      ])),
      Group([
        RowTile(t('How it talks', 'কথা বলার ধরন'), icon: LucideIcons.messageCircle, trailText: companionTone(s['companionTone'] as String?), trailColor: ds.text2, chev: true, onTap: () => sheet(context, (c) => Column(mainAxisSize: MainAxisSize.min, children: [
          for (final v in ['FRIEND', 'COACH', 'ELDER']) RowTile(companionTone(v), trail: RadioDot((s['companionTone'] ?? 'FRIEND') == v), onTap: () {
            ref.read(authProvider.notifier).saveSettings({'companionTone': v});
            Navigator.pop(c);
          }),
        ]), title: t('How it talks', 'কথা বলার ধরন'))),
        RowTile(t('Change name', 'নাম বদলান'), icon: LucideIcons.pencil, trailText: buddy, trailColor: ds.text2, chev: true, onTap: () async {
          final v = await askText(context, t('Companion’s name', 'সঙ্গীর নাম'), t('Name', 'নাম'), initial: buddy);
          if (v != null && v.trim().isNotEmpty) ref.read(authProvider.notifier).saveSettings({'companionName': v.trim()});
        }),
      ]),
    ]);
  }
}

class ChatLimitScreen extends ConsumerWidget {
  const ChatLimitScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Load('/companion', (c) {
        final ds = context.ds;
        final limit = c['limit'], used = c['used'];
        return Screen(back: true, title: t('Companion', 'সঙ্গী'), children: [
          Box(child: Column(children: [
            Tx(t('You have used today’s $limit free messages', 'আজকের ${n(limit)}টি ফ্রি বার্তা শেষ হয়েছে'), (ty) => ty.titleM, align: TextAlign.center), gap8,
            Tx(t('Your companion will be back tomorrow morning. Your tasks, notes and reminders work as usual.', 'আপনার সঙ্গী আগামীকাল সকালে ফিরবে। আপনার কাজ, নোট ও রিমাইন্ডার আগের মতোই চলবে।'), (ty) => ty.bodyM, color: ds.text2, align: TextAlign.center), gap12,
            Bar((used as num) / (limit as num)), gap8,
            Tx(t('$used of $limit messages · resets at 12:00 AM', '${n(limit)}টির মধ্যে ${n(used)}টি · রাত ১২টায় নতুন করে শুরু'), (ty) => ty.caption, color: ds.text2),
          ])),
          if (c['plan'] != 'PREMIUM') Box(color: ds.primarySoft, child: Column(children: [
            RowTile(t('Premium', 'প্রিমিয়াম'), icon: LucideIcons.sparkles, sub: t('Longer chats, weekly review, deeper plans', 'লম্বা আলাপ, সাপ্তাহিক পর্যালোচনা, গভীর পরিকল্পনা')), gap8,
            Btn(t('See Premium', 'প্রিমিয়াম দেখুন'), onTap: () => context.push('/premium')),
          ])),
          Sec(t('Still available today', 'আজ যা করতে পারেন')),
          Box(pad: const EdgeInsets.symmetric(horizontal: 16, vertical: 8), child: Column(children: [
            RowTile(t('Daily lesson', 'আজকের পাঠ'), icon: LucideIcons.bookOpen, chev: true, onTap: () => context.push('/lesson')),
            RowTile(t('Your tasks and reminders', 'আপনার কাজ ও রিমাইন্ডার'), icon: LucideIcons.check, toneIndex: 1, chev: true, onTap: () => context.go('/home')),
            RowTile(t('Mood check-in', 'মন কেমন জানান'), icon: LucideIcons.heart, toneIndex: 2, chev: true, onTap: () => context.push('/mind')),
          ])),
        ]);
      });
}
