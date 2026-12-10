import '../ui/kit.dart';

class CompanionScreen extends ConsumerStatefulWidget {
  const CompanionScreen({super.key});
  @override
  ConsumerState<CompanionScreen> createState() => _CompanionState();
}

class _CompanionState extends ConsumerState<CompanionScreen> {
  final input = TextEditingController();
  final scroll = ScrollController();
  List<Map<String, dynamic>>? messages;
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
    if (left <= 0) { context.push('/companion/limit'); return; }
    input.clear();
    final reply = <String, dynamic>{'role': 'assistant', 'content': ''};
    setState(() { sending = true; messages = [...?messages, {'role': 'user', 'content': text}, reply]; });
    _down();
    try {
      await for (final ev in ref.read(apiProvider).chat(text)) {
        if (!mounted) return;
        if (ev['limitReached'] == true) {
          setState(() { messages = messages!.sublist(0, messages!.length - 2); left = 0; });
          context.push('/companion/limit');
          break;
        }
        if (ev['delta'] != null) setState(() => reply['content'] = '${reply['content']}${ev['delta']}');
        if (ev['done'] == true) setState(() { left = ev['left'] ?? left - 1; limit = ev['limit'] ?? limit; });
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
    final list = messages;
    Widget bubble(Map m) {
      final me = m['role'] == 'user';
      final text = (m['content'] ?? '').toString();
      return Align(alignment: me ? Alignment.centerRight : Alignment.centerLeft, child: Container(
        margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width.clamp(0, 640) * .78),
        decoration: BoxDecoration(color: me ? ds.primary : ds.surface, boxShadow: me ? null : ds.cardShadow,
            borderRadius: BorderRadius.only(topLeft: const Radius.circular(18), topRight: const Radius.circular(18), bottomLeft: Radius.circular(me ? 18 : 6), bottomRight: Radius.circular(me ? 6 : 18))),
        child: text.isEmpty ? SizedBox(width: 28, height: 14, child: Center(child: LinearProgressIndicator(color: ds.accent, backgroundColor: ds.primarySoft, minHeight: 3))) : Tx(text, (ty) => ty.bodyM, color: me ? Colors.white : ds.text),
      ));
    }

    return Scaffold(backgroundColor: ds.canvas, body: SafeArea(bottom: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 8), child: Row(children: [
        const IconBadge(LucideIcons.sparkles, size: 44), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(t('Your companion', 'আপনার সঙ্গী'), (ty) => ty.titleM),
          Tx(t('$left of $limit messages left today', 'আজ ${n(limit)}টির মধ্যে ${n(left)}টি বার্তা বাকি'), (ty) => ty.caption, color: ds.text2),
        ])),
      ])),
      Expanded(child: list == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 8, 16, 8), children: [
              if (error != null) NoteCard('', error!, color: ds.warningSoft, onTap: load),
              if (list.isEmpty && error == null) bubble({'role': 'assistant', 'content': t('Hello $name. I am here to help you plan your day, reflect, or just talk. What is on your mind?', 'আসসালামু আলাইকুম $name। দিনের পরিকল্পনা, ভাবনা বা শুধু কথা বলার জন্য আমি আছি। কী ভাবছেন?')}),
              for (final m in list) bubble(m),
            ])),
      if (!sending) SingleChildScrollView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 16), child: Row(children: [
        for (final s in [t('Plan my day', 'আজকের পরিকল্পনা'), t('I feel tired', 'ক্লান্ত লাগছে'), t('How can I save money?', 'টাকা জমাব কীভাবে?'), t('Help me sleep better', 'ভালো ঘুমের উপায়')]) Padding(padding: const EdgeInsets.only(right: 8), child: Pill(s, onTap: () => send(s))),
      ])),
      Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 12), child: Container(
        padding: const EdgeInsets.fromLTRB(18, 4, 4, 4), decoration: BoxDecoration(color: ds.surface, borderRadius: BorderRadius.circular(28), border: Border.all(color: ds.border)),
        child: Row(children: [
          Expanded(child: TextField(controller: input, style: ty.bodyM, minLines: 1, maxLines: 4, cursorColor: ds.primary, textInputAction: TextInputAction.send, onSubmitted: (_) => send(),
              decoration: InputDecoration(border: InputBorder.none, isDense: true, hintText: t('Ask anything…', 'যা ইচ্ছা জিজ্ঞেস করুন…'), hintStyle: ty.bodyM.c(ds.disabled)))),
          Material(color: sending ? ds.borderStrong : ds.primary, shape: const CircleBorder(), child: InkWell(customBorder: const CircleBorder(), onTap: sending ? null : send,
              child: const SizedBox.square(dimension: 40, child: Icon(LucideIcons.arrowUp, color: Colors.white, size: 20)))),
        ]),
      )),
    ])))));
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
