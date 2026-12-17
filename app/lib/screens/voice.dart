// Voice entry (Part J 20): one mic button. Say or type one line ("২০০ টাকা বাজার", "পানি খেলাম", "লবণ লাগবে"); the app
// shows what it understood as a card and saves it with one tap. Speech becomes text on the phone; no audio is uploaded.
import 'package:speech_to_text/speech_to_text.dart';
import '../ui/kit.dart';

Future<void> openVoiceEntry(BuildContext context) => sheet<void>(context, (c) => const _VoiceSheet());

class _VoiceSheet extends ConsumerStatefulWidget {
  const _VoiceSheet();
  @override
  ConsumerState<_VoiceSheet> createState() => _VoiceState();
}

class _VoiceState extends ConsumerState<_VoiceSheet> {
  final _stt = SpeechToText();
  final _text = TextEditingController();
  bool _ready = false, _listening = false, _busy = false, _denied = false;
  Map? _res; // { intent, category }

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final ok = await _stt.initialize(onStatus: (s) { if (mounted && (s == 'done' || s == 'notListening')) _stopped(); }, onError: (e) { if (mounted) setState(() { _listening = false; if (e.permanent && e.errorMsg.contains('permission')) _denied = true; }); });
      if (mounted) setState(() => _ready = ok);
      if (ok && mounted) _listen();
    } catch (_) {
      if (mounted) setState(() => _ready = false);
    }
  }

  Future<void> _listen() async {
    if (!_ready || _listening) return;
    setState(() { _listening = true; _res = null; });
    final bn = Lang.bn;
    try {
      final locales = await _stt.locales();
      final want = bn ? 'bn' : 'en';
      final id = locales.where((l) => l.localeId.toLowerCase().startsWith(want)).map((l) => l.localeId).firstOrNull;
      await _stt.listen(
        localeId: id, listenFor: const Duration(seconds: 15), pauseFor: const Duration(seconds: 3),
        onResult: (r) { if (!mounted) return; setState(() => _text.text = r.recognizedWords); if (r.finalResult) _stopped(); },
        listenOptions: SpeechListenOptions(partialResults: true, cancelOnError: true),
      );
    } catch (_) {
      if (mounted) setState(() => _listening = false);
    }
  }

  void _stopped() {
    if (!_listening) return;
    setState(() => _listening = false);
    if (_text.text.trim().isNotEmpty && _res == null && !_busy) _understand();
  }

  Future<void> _understand() async {
    final line = _text.text.trim();
    if (line.isEmpty || _busy) return;
    if (_listening) { await _stt.stop(); if (mounted) setState(() => _listening = false); }
    setState(() => _busy = true);
    try {
      final r = await ref.api.post('/voice/parse', {'text': line}) as Map;
      if (mounted) setState(() => _res = r['intent'] == null ? null : r);
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// What the card says, and the icon beside it.
  (IconData, String, String) _card(Map i) {
    final cat = _res?['category'] as Map?;
    switch (i['kind']) {
      case 'MONEY':
        final inc = i['type'] == 'INCOME';
        return (inc ? LucideIcons.arrowDownLeft : LucideIcons.receipt, '${inc ? t('Income', 'আয়') : t('Expense', 'খরচ')} ${taka(i['amount'])}',
            [if (cat != null) lx(cat['name']) else t('No category', 'খাত ছাড়া'), if ('${i['note']}'.isNotEmpty && (cat == null || '${i['note']}' != lx(cat['name']))) '${i['note']}'].join(' · '));
      case 'WATER':
        final g = (i['glasses'] as num).toInt();
        return (LucideIcons.droplet, t('Water: $g ${g == 1 ? 'glass' : 'glasses'}', 'পানি: ${n(g)} গ্লাস'), t('Added to today.', 'আজকের হিসাবে যোগ হবে।'));
      case 'MOOD':
        final m = (i['mood'] as num).toInt();
        return (LucideIcons.smile, t('Mood: ', 'মন: ') + [t('Very low', 'খুব খারাপ'), t('Low', 'খারাপ'), t('Okay', 'মোটামুটি'), t('Good', 'ভালো'), t('Very good', 'খুব ভালো')][(m - 1).clamp(0, 4)], t('Saved in today\'s mood.', 'আজকের মনের খাতায় থাকবে।'));
      case 'SHOPPING':
        return (LucideIcons.shoppingBasket, '${i['title']}', t('Added to the bazar list.', 'বাজারের তালিকায় যোগ হবে।'));
      case 'TODO':
        return (LucideIcons.squareCheck, '${i['title']}', t('Added to your to-do list.', 'করণীয় তালিকায় যোগ হবে।'));
      default:
        return (LucideIcons.notebookPen, '${i['text']}', t('Saved as a note.', 'নোট হিসেবে থাকবে।'));
    }
  }

  Future<void> _save({String? as}) async {
    final i = Map<String, dynamic>.from(_res!['intent'] as Map);
    final kind = as ?? i['kind'];
    final line = _text.text.trim();
    setState(() => _busy = true);
    final ok = await attempt(context, () async {
      switch (kind) {
        case 'MONEY':
          await ref.api.post('/r/transactions', {'type': i['type'], 'amount': i['amount'], 'categoryId': i['categoryId'], 'note': i['note'], 'date': ymd(DateTime.now())});
          ref.reload(['/finance', '/r/transactions', '/home']);
        case 'WATER':
          final w = await ref.api.get('/water') as Map;
          await ref.api.put('/water', {'glasses': ((w['glasses'] as num?) ?? 0).toInt() + (i['glasses'] as num).toInt()});
          ref.reload(['/water', '/home']);
        case 'MOOD':
          await ref.api.post('/r/moods', {'date': ymd(DateTime.now()), 'mood': i['mood']});
          ref.reload(['/home', '/mind', '/r/moods']);
        case 'SHOPPING':
          await ref.api.post('/r/shopping', {'title': i['title'], 'group': 'bz_other'});
          ref.reload(['/r/shopping']);
        case 'TODO':
          await ref.api.post('/r/todos', {'title': i['title'] ?? line});
          ref.reload(['/r/todos', '/home']);
        default:
          await ref.api.post('/r/notes', {'title': line.length > 40 ? '${line.substring(0, 40)}…' : line, 'body': line});
          ref.reload(['/r/notes']);
      }
    });
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) { Navigator.pop(context); toast(context, t('Saved', 'সেভ হয়েছে')); }
  }

  @override
  void dispose() {
    _stt.cancel();
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final i = _res?['intent'] as Map?;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap16, Tx(t('Say it or type it', 'বলুন বা লিখুন'), (ty) => ty.titleM), gap4,
      Tx(t('One line, like "200 taka bazar", "drank water" or "need salt".', 'এক লাইনে, যেমন "২০০ টাকা বাজার", "পানি খেলাম" বা "লবণ লাগবে"।'), (ty) => ty.bodyS, color: ds.text2), gap16,
      if (_ready) Center(child: Semantics(button: true, label: _listening ? t('Stop listening', 'শোনা বন্ধ করুন') : t('Start speaking', 'বলা শুরু করুন'), child: GestureDetector(
        onTap: _listening ? () async { await _stt.stop(); _stopped(); } : _listen,
        child: AnimatedContainer(duration: const Duration(milliseconds: 200), width: 76, height: 76,
            decoration: BoxDecoration(shape: BoxShape.circle, color: _listening ? ds.primary : ds.primarySoft, border: Border.all(color: _listening ? ds.primarySoft : Colors.transparent, width: 6)),
            child: Icon(_listening ? LucideIcons.square : LucideIcons.mic, size: 30, color: _listening ? Ds.onPrimary : ds.brand)),
      ))),
      if (_ready) ...[gap8, Center(child: Tx(_listening ? t('Listening…', 'শুনছি…') : t('Tap the mic and speak', 'মাইকে চাপ দিয়ে বলুন'), (ty) => ty.caption, color: ds.text2))],
      if (!_ready) NoteCard(t('Type it instead', 'লিখে দিন'), _denied ? t('The microphone is not allowed for DayScore. You can type the line here, or allow it in the phone settings.', 'DayScore-এর জন্য মাইক্রোফোনের অনুমতি নেই। এখানে লিখে দিতে পারেন, বা ফোনের সেটিংসে অনুমতি দিন।') : t('This phone has no speech-to-text ready, so type the line here.', 'এই ফোনে কথা থেকে লেখা চালু নেই, তাই এখানে লিখে দিন।')),
      gap12,
      Field(t('Your line', 'আপনার কথা'), _text, hint: t('200 taka bazar', '২০০ টাকা বাজার')),
      gap12,
      if (i == null) Btn(t('Understand', 'বুঝে নিন'), busy: _busy, onTap: _understand)
      else ...[
        Builder(builder: (context) {
          final (icon, title, sub) = _card(i);
          return Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: ds.primarySoft, borderRadius: BorderRadius.circular(16)), child: Row(children: [
            Container(width: 44, height: 44, decoration: BoxDecoration(color: ds.surface, shape: BoxShape.circle), child: Icon(icon, size: 22, color: ds.brand)), gap12,
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Tx(title, (ty) => ty.titleS, max: 3), Tx(sub, (ty) => ty.caption, color: ds.text2, max: 2)])),
          ]));
        }),
        gap12,
        Btn(t('Save', 'সেভ করুন'), busy: _busy, onTap: _save),
        gap8,
        Row(children: [
          Expanded(child: Btn(t('Try again', 'আবার বলুন'), kind: BtnKind.soft, onTap: () { setState(() { _res = null; _text.clear(); }); if (_ready) _listen(); })),
          if (i['kind'] != 'NOTE') ...[gap8, Expanded(child: Btn(t('Save as a note', 'নোট হিসেবে রাখুন'), kind: BtnKind.text, onTap: () => _save(as: 'NOTE')))],
        ]),
      ],
      gap8,
    ]);
  }
}
