import 'package:flutter/services.dart';

import '../ui/kit.dart';
import 'money2.dart' show accountIcon, reloadMoney2;

// Money import from SMS (Phase 3 M34). DayScore never asks for SMS permission: the user shares a bKash/Nagad/bank SMS to
// the app or pastes it. The server reads it with admin-edited patterns and forgets the text; the user confirms one card.

const _share = MethodChannel('app.dayscore/share');

/// Text shared to the app from another app (Android share sheet), once. Null on other platforms or when nothing waits.
Future<String?> takeSharedText() async {
  try {
    return await _share.invokeMethod<String>('takeText');
  } catch (_) {
    return null;
  }
}

class SmsImportScreen extends ConsumerStatefulWidget {
  const SmsImportScreen({super.key, this.text});
  final String? text;
  @override
  ConsumerState<SmsImportScreen> createState() => _SmsImportState();
}

class _SmsImportState extends ConsumerState<SmsImportScreen> {
  final sms = TextEditingController();
  String? sender;
  Map? parsed;
  bool reading = false, failed = false;

  @override
  void initState() {
    super.initState();
    if ((widget.text ?? '').trim().isNotEmpty) {
      sms.text = widget.text!;
      WidgetsBinding.instance.addPostFrameCallback((_) => _read());
    }
  }

  Future<void> _paste() async {
    final d = await Clipboard.getData(Clipboard.kTextPlain);
    if ((d?.text ?? '').trim().isEmpty) {
      if (mounted) toast(context, t('Copy the SMS first, then tap Paste.', 'আগে SMS কপি করুন, তারপর পেস্ট চাপুন।'));
      return;
    }
    setState(() => sms.text = d!.text!);
    await _read();
  }

  Future<void> _read() async {
    if (sms.text.trim().isEmpty) return;
    setState(() { reading = true; failed = false; parsed = null; });
    try {
      final r = await ref.api.post('/finance/sms/parse', {'text': sms.text, 'sender': ?sender}) as Map;
      setState(() { if (r['ok'] == true) { parsed = Map.of(r); } else { failed = true; } });
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
    if (mounted) setState(() => reading = false);
  }

  void _done() {
    sms.clear();
    setState(() { parsed = null; failed = false; });
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final senders = ref.watch(getProvider('/finance/sms/senders')).value;
    return Screen(back: true, title: t('Add from SMS', 'SMS থেকে হিসাব'), sub: t('Share a bKash, Nagad, Rocket or bank SMS to DayScore, or paste it here.', 'বিকাশ, নগদ, রকেট বা ব্যাংকের SMS DayScore-এ শেয়ার করুন, বা এখানে পেস্ট করুন।'), children: [
      if (parsed == null) ...[
        Field(t('The SMS', 'SMS টি'), sms, lines: 5, hint: t('You have sent Tk 500.00 to …', 'You have sent Tk 500.00 to …')),
        Row(children: [
          Expanded(child: Btn(t('Paste', 'পেস্ট'), kind: BtnKind.secondary, icon: LucideIcons.clipboardPaste, onTap: _paste)), gap8,
          Expanded(child: Btn(t('Read it', 'পড়ুন'), icon: LucideIcons.scanText, busy: reading, onTap: _read)),
        ]),
        if (senders is List && senders.isNotEmpty) ...[
          Tx(t('From (optional)', 'কোথা থেকে (ঐচ্ছিক)'), (ty) => ty.caption, color: ds.text2),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final s in senders) Pill('$s', selected: sender == s, onTap: () => setState(() => sender = sender == s ? null : '$s'))]),
        ],
        if (failed) Box(color: ds.warningSoft, shadow: false, child: Tx(t('This SMS could not be read. Check that it is a money SMS, or add it by hand.', 'এই SMS পড়া গেল না। টাকার SMS কি না দেখুন, বা হাতে লিখে যোগ করুন।'), (ty) => ty.bodyM)),
      ] else _ConfirmCard(parsed!, onDone: _done),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(LucideIcons.lock, size: 16, color: ds.text2), gap8,
        Expanded(child: Tx(t('DayScore does not read your messages. The text you share is read once and not saved.', 'DayScore আপনার মেসেজ পড়ে না। আপনি যা শেয়ার করেন তা একবার পড়া হয়, সেভ হয় না।'), (ty) => ty.caption, color: ds.text2)),
      ]),
    ]);
  }
}

class _ConfirmCard extends ConsumerStatefulWidget {
  const _ConfirmCard(this.p, {required this.onDone});
  final Map p;
  final VoidCallback onDone;
  @override
  ConsumerState<_ConfirmCard> createState() => _ConfirmState();
}

class _ConfirmState extends ConsumerState<_ConfirmCard> {
  late final amount = TextEditingController(text: '${widget.p['amount']}');
  late final fee = TextEditingController(text: num0(widget.p['fee']) > 0 ? '${widget.p['fee']}' : '');
  late final note = TextEditingController();
  late String type = widget.p['txType'];
  late String? account = widget.p['accountId'], toAccount = widget.p['toAccountId'], category = widget.p['categoryId'];
  bool busy = false;

  Future<void> _add({bool force = false}) async {
    setState(() => busy = true);
    try {
      await ref.api.post('/finance/sms/confirm', {
        'sender': widget.p['sender'], 'txType': type, 'amount': num.tryParse(amount.text) ?? 0, 'fee': num.tryParse(fee.text) ?? 0, 'balance': widget.p['balance'],
        'trxId': widget.p['trxId'], 'party': widget.p['party'], 'label': lx(widget.p['label']), 'accountId': ?account, 'toAccountId': ?toAccount, 'categoryId': ?category,
        'note': note.text.trim(), 'date': widget.p['date'], 'force': force,
      });
      reloadMoney2(ref);
      if (mounted) toast(context, t('Added to your money', 'হিসাবে যোগ হয়েছে'));
      widget.onDone();
    } on ApiError catch (e) {
      if (!mounted) return;
      if (e.status == 409) {
        if (await confirm(context, t('Already added?', 'আগেই যোগ করা?'), t('This SMS looks added before. Add it again?', 'এই SMS আগে যোগ হয়েছে মনে হচ্ছে। আবার যোগ করবেন?'), t('Add again', 'আবার যোগ'))) return _add(force: true);
      } else {
        toast(context, e.message);
      }
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final p = widget.p;
    final accs = ref.watch(getProvider('/finance/accounts')).value;
    final fin = ref.watch(getProvider('/finance/summary')).value;
    final accounts = accs is Map ? (accs['accounts'] as List).cast<Map>() : const <Map>[];
    final cats = fin is Map ? (fin['categories'] as List).cast<Map>().where((c) => c['hidden'] != true && c['type'] == (type == 'INCOME' ? 'INCOME' : 'EXPENSE')).toList() : const <Map>[];
    final types = [('EXPENSE', t('Spending', 'খরচ')), ('INCOME', t('Income', 'আয়')), ('TRANSFER', t('Transfer', 'ট্রান্সফার'))];
    Widget accPick(String label, String? v, ValueChanged<String?> on) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx(label, (ty) => ty.caption, color: ds.text2), gap4,
          Wrap(spacing: 8, runSpacing: 8, children: [for (final a in accounts) Pill(a['name'], icon: accountIcon(a['kind']), selected: v == a['id'], onTap: () => on(v == a['id'] ? null : a['id']))]),
        ]);
    return Box(border: ds.accent, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        IconBadge(type == 'INCOME' ? LucideIcons.arrowDownLeft : type == 'TRANSFER' ? LucideIcons.arrowLeftRight : LucideIcons.arrowUpRight), gap12,
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Tx('${p['sender']} · ${lx(p['label'])}', (ty) => ty.titleS),
          Tx([if ((p['party'] ?? '') != '') p['party'], if ((p['trxId'] ?? '') != '') 'TrxID ${p['trxId']}', if (p['balance'] != null) '${t('Balance', 'ব্যালান্স')} ${taka(p['balance'])}'].join(' · '), (ty) => ty.caption, color: ds.text2),
        ])),
      ]),
      if (p['duplicate'] == true) ...[gap8, Tx(t('This SMS looks added already.', 'এই SMS আগেই যোগ হয়েছে মনে হচ্ছে।'), (ty) => ty.label, color: Ds.danger)],
      gap12,
      Row(children: [
        Expanded(flex: 2, child: Field(t('Amount (৳)', 'টাকা (৳)'), amount, kb: const TextInputType.numberWithOptions(decimal: true))), gap8,
        Expanded(child: Field(t('Fee (৳)', 'চার্জ (৳)'), fee, kb: const TextInputType.numberWithOptions(decimal: true))),
      ]),
      gap12,
      Chips([for (final x in types) x.$2], isOn: (i) => types[i].$1 == type, onTap: (i) => setState(() { type = types[i].$1; category = null; })),
      gap12,
      accPick(type == 'TRANSFER' ? t('From', 'থেকে') : type == 'INCOME' ? t('Into', 'কোথায় এল') : t('Paid from', 'কোথা থেকে গেল'), account, (v) => setState(() => account = v)),
      if (type == 'TRANSFER') ...[gap12, accPick(t('To', 'কোথায়'), toAccount, (v) => setState(() => toAccount = v))],
      if (type != 'TRANSFER' && cats.isNotEmpty) ...[
        gap12, Tx(t('Category', 'খাত'), (ty) => ty.caption, color: ds.text2), gap4,
        Wrap(spacing: 8, runSpacing: 8, children: [for (final c in cats) Pill(lx(c['name']), selected: category == c['id'], onTap: () => setState(() => category = c['id']))]),
      ],
      gap12, Field(t('Note (optional)', 'নোট (ঐচ্ছিক)'), note),
      gap16,
      Btn(t('Add to my money', 'হিসাবে যোগ করুন'), icon: LucideIcons.check, busy: busy, onTap: _add),
      gap8, Btn(t('Cancel', 'বাতিল'), kind: BtnKind.text, onTap: widget.onDone),
    ]));
  }
}

/// Sits in the signed-in shell: when an SMS is shared to DayScore (on start or on return), opens the import screen with it.
class ShareWatcher extends ConsumerStatefulWidget {
  const ShareWatcher({super.key});
  @override
  ConsumerState<ShareWatcher> createState() => _ShareWatcherState();
}

class _ShareWatcherState extends ConsumerState<ShareWatcher> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _check();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) { if (s == AppLifecycleState.resumed) _check(); }

  Future<void> _check() async {
    final text = await takeSharedText();
    if (text == null || text.trim().isEmpty || !mounted) return;
    if (ref.read(featuresProvider)['money.smsImport'] == 'OFF') return;
    context.push('/finance/import', extra: text);
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
