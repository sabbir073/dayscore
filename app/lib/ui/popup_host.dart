import 'package:lottie/lottie.dart';
import 'dart:async';
import 'dart:convert';

import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:video_player/video_player.dart';

import '../core/api.dart';
import '../core/features.dart';
import '../core/i18n.dart';
import '../core/router.dart';
import '../core/state.dart';
import '../core/theme.dart';
import 'ds.dart';
import 'kit.dart';

/// Master Prompt L.1 (M54): popups built in admin. One host sits above every screen. It reads the popup set at launch,
/// on resume and once a minute (the last answer is kept for offline use), then checks page, trigger, frequency and the
/// never-shown rules on the phone and draws one popup at a time. The server already chose audience, dates and A/B version.

/// Marks a widget a pointer tip can point at. The same keys are listed for admin in server/src/ui-keys.ts.
class UiKey extends StatefulWidget {
  const UiKey(this.id, {super.key, required this.child});
  final String id;
  final Widget child;
  static final _mounted = <String, List<GlobalKey>>{};

  /// Where the widget is on screen right now, or null when it is not shown.
  static Rect? rectOf(String id) {
    for (final k in _mounted[id] ?? const <GlobalKey>[]) {
      final box = k.currentContext?.findRenderObject();
      if (box is RenderBox && box.attached && box.hasSize) {
        final r = box.localToGlobal(Offset.zero) & box.size;
        final view = box.owner?.rootNode?.paintBounds;
        if (view == null || (r.overlaps(view) && r.width > 0)) return r;
      }
    }
    return null;
  }

  static Future<void> reveal(String id) async {
    for (final k in _mounted[id] ?? const <GlobalKey>[]) {
      final c = k.currentContext;
      if (c != null) { await Scrollable.ensureVisible(c, alignment: .4, duration: const Duration(milliseconds: 250)); return; }
    }
  }

  @override
  State<UiKey> createState() => _UiKeyState();
}

class _UiKeyState extends State<UiKey> {
  final _key = GlobalKey();
  @override
  void initState() { super.initState(); (UiKey._mounted[widget.id] ??= []).add(_key); }
  @override
  void dispose() { UiKey._mounted[widget.id]?.remove(_key); super.dispose(); }
  @override
  Widget build(BuildContext context) => KeyedSubtree(key: _key, child: widget.child);
}

/// Something happened that a popup can wait for ("after an event"): plan_saved, gym_done, med_added, day_closed.
/// missed3, festival and app_update are raised by the host itself.
final popupEvents = ValueNotifier<String?>(null);
void popupEvent(String name) { popupEvents.value = null; popupEvents.value = name; }

// ---- Rules (the same as server/src/popup-rules.ts mayShow) -------------------------------------------------------------

bool popupMayShow(Map? frequency, Map? seen, String today) {
  final count = (seen?['count'] ?? 0) as int;
  if (count == 0) return true;
  final kind = frequency?['kind'] ?? 'ONCE';
  final nn = ((frequency?['n'] ?? 1) as num).round().clamp(1, 365);
  final last = (seen?['lastAt'] ?? '').toString();
  final gap = last.length >= 10 ? DateTime.parse('${today}T00:00:00Z').difference(DateTime.parse('${last.substring(0, 10)}T00:00:00Z')).inDays : 9999;
  return switch (kind) { 'ONCE' => false, 'DAILY' => gap >= 1, 'EVERY_N_DAYS' => gap >= nn, _ => count < nn && gap >= 1 };
}

bool _under(String loc, List routes) => routes.any((r) => loc == r || loc.startsWith('$r/'));

class PopupHost extends ConsumerStatefulWidget {
  const PopupHost({super.key, required this.child});
  final Widget child;
  @override
  ConsumerState<PopupHost> createState() => _PopupHostState();
}

class _PopupHostState extends ConsumerState<PopupHost> with WidgetsBindingObserver {
  Map<String, dynamic>? _set;
  Map<String, dynamic>? _active;
  int _step = 0;
  bool _tipAsModal = false;
  String _loc = '';
  Timer? _poll, _delay, _flush, _settle;
  final _session = <String>{};
  final _delayed = <String>{};
  final _pending = <Map<String, dynamic>>[];
  GoRouter? _router;
  ChildBackButtonDispatcher? _back;

  SharedPreferences get _prefs => ref.read(prefsProvider);
  Map<String, dynamic> _json(String k) { try { return (jsonDecode(_prefs.getString(k) ?? '{}') as Map).cast<String, dynamic>(); } catch (_) { return {}; } }
  String get _today { final d = DateTime.now(); return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}'; }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    popupEvents.addListener(_onEvent);
    _poll = Timer.periodic(const Duration(seconds: 60), (_) => _load());
    try { _pending.addAll((jsonDecode(_prefs.getString('pop_out') ?? '[]') as List).cast<Map<String, dynamic>>()); } catch (_) {}
    Future.microtask(() {
      _router = ref.read(routerProvider);
      _router!.routerDelegate.addListener(_onRoute);
      _onRoute();
      _load();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    popupEvents.removeListener(_onEvent);
    _router?.routerDelegate.removeListener(_onRoute);
    for (final x in [_poll, _delay, _flush, _settle]) { x?.cancel(); }
    _release();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) { if (state == AppLifecycleState.resumed) _load(); }

  bool get _ready { final a = ref.read(authProvider); return a.signedIn && ref.on('popups'); }

  Future<void> _load() async {
    if (!mounted || !_ready) return;
    try {
      final r = (await ref.read(apiProvider).get('/popups') as Map).cast<String, dynamic>();
      _set = r;
      // What the server has seen wins when it is ahead (another phone, a reinstall).
      final seen = _json('pop_seen');
      ((r['seen'] ?? {}) as Map).forEach((k, v) { if (((seen[k]?['count'] ?? 0) as int) < (v['count'] as int)) seen[k] = v; });
      await _prefs.setString('pop_seen', jsonEncode(seen));
      final facts = (r['facts'] ?? {}) as Map;
      if (facts['missed3'] == true) _raise('missed3');
      if (((facts['festival'] ?? []) as List).isNotEmpty) _raise('festival');
      const v = appVersion; final was = _prefs.getString('pop_version');
      if (was != null && was != v) _raise('app_update');
      if (was != v) await _prefs.setString('pop_version', v);
      // A popup that is no longer offered (paused, ended, edited) goes away at once.
      if (_active != null && !((r['popups'] ?? []) as List).any((p) => p['id'] == _active!['id'] && p['version'] == _active!['version'])) _close('CLOSED', send: false);
      _check();
    } catch (_) {/* offline with nothing saved yet: try again on the next poll */}
  }

  void _raise(String event) { final ev = _json('pop_ev'); ev[event] = _today; _prefs.setString('pop_ev', jsonEncode(ev)); }
  void _onEvent() { final e = popupEvents.value; if (e == null) return; _raise(e); _settle?.cancel(); _settle = Timer(const Duration(milliseconds: 600), _check); }

  void _onRoute() {
    final loc = _router?.routerDelegate.currentConfiguration.uri.path ?? '';
    if (loc == _loc || loc.isEmpty) return;
    _loc = loc;
    _delay?.cancel(); _delayed.clear();
    final visits = _json('pop_visits'); visits[loc] = ((visits[loc] ?? 0) as int) + 1; _prefs.setString('pop_visits', jsonEncode(visits));
    // A single popup belongs to its page; a tour may walk on to the next page it names.
    if (_active != null && !((_active!['pages'] ?? []) as List).contains(loc)) _close('CLOSED');
    _settle?.cancel();
    _settle = Timer(const Duration(milliseconds: 700), _check);
  }

  bool _triggersHold(Map p) {
    final now = DateTime.now(), hm = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    for (final g in (p['triggers'] ?? []) as List) {
      final a = (g['params'] ?? {}) as Map;
      switch (g['kind']) {
        case 'DELAY':
          if (_delayed.contains(p['id'])) break;
          final id = p['id'] as String, at = _loc;
          _delay ??= Timer(Duration(seconds: ((a['seconds'] ?? 3) as num).round()), () { _delay = null; if (_loc == at) { _delayed.add(id); _check(); } });
          return false;
        case 'NTH_VISIT': if (((_json('pop_visits')[_loc] ?? 0) as int) < ((a['n'] ?? 2) as num)) return false;
        case 'EVENT':
          // The event counts for the day it happened and the day after.
          final on = _json('pop_ev')[a['event']];
          if (on == null || DateTime.parse('${_today}T00:00:00Z').difference(DateTime.parse('${on}T00:00:00Z')).inDays > 1) return false;
        case 'TIME':
          final from = (a['from'] ?? '00:00').toString(), to = (a['to'] ?? '23:59').toString();
          if (from.compareTo(to) <= 0 ? (hm.compareTo(from) < 0 || hm.compareTo(to) > 0) : (hm.compareTo(from) < 0 && hm.compareTo(to) > 0)) return false;
      }
    }
    return true;
  }

  void _check() {
    if (!mounted || _active != null || _set == null || !_ready || _loc.isEmpty) return;
    final s = _set!;
    if (_under(_loc, (s['never'] ?? []) as List)) return;
    final day = _json('pop_day'), shownToday = day['date'] == _today ? (day['n'] ?? 0) as int : 0;
    final seen = _json('pop_seen');
    final list = [for (final p in (s['popups'] ?? []) as List) if (((p['pages'] ?? []) as List).contains(_loc)) p as Map]
      ..sort((a, b) => ((b['priority'] ?? 0) as int).compareTo((a['priority'] ?? 0) as int));
    for (final p in list) {
      final id = p['id'] as String, test = p['test'] == true;
      // A test popup shows once each time the app is opened, whatever the frequency, so it can be checked again and again.
      if (_session.contains('$id:${p['version']}')) continue;
      if (!test && (shownToday >= ((s['maxPerDay'] ?? 2) as num) || !popupMayShow(p['frequency'] as Map?, seen[id] as Map?, _today))) continue;
      if (!_triggersHold(p)) continue;
      _open(p.cast<String, dynamic>());
      return;
    }
  }

  void _open(Map<String, dynamic> p, {bool count = true}) {
    final id = p['id'] as String;
    _session.add('$id:${p['version']}');
    if (count && p['test'] != true) {
      final seen = _json('pop_seen');
      seen[id] = {'count': ((seen[id]?['count'] ?? 0) as int) + 1, 'lastAt': _today};
      _prefs.setString('pop_seen', jsonEncode(seen));
      final day = _json('pop_day');
      _prefs.setString('pop_day', jsonEncode({'date': _today, 'n': (day['date'] == _today ? (day['n'] ?? 0) as int : 0) + 1}));
    }
    // The system back button closes the popup first (always on, for accessibility).
    final root = _router?.backButtonDispatcher;
    if (root != null) { _back = ChildBackButtonDispatcher(root)..addCallback(_onBack)..takePriority(); }
    setState(() { _active = p; _step = 0; });
    _showStep();
  }

  Future<bool> _onBack() async { if (_active == null) return false; _close('CLOSED'); return true; }
  void _release() { final b = _back; if (b != null) { b.removeCallback(_onBack); b.parent.forget(b); _back = null; } }

  List get _steps => (_active?['steps'] ?? []) as List;

  Future<void> _showStep() async {
    final s = _steps[_step] as Map;
    _tipAsModal = false;
    if (s['kind'] == 'TIP') {
      final key = (s['uiKey'] ?? '').toString();
      await UiKey.reveal(key);
      await Future<void>.delayed(const Duration(milliseconds: 300));
      // The element is not on this screen (hidden feature, other layout): the step still shows, as a plain card.
      _tipAsModal = UiKey.rectOf(key) == null;
    }
    if (!mounted || _active == null) return;
    setState(() {});
    _log('SHOWN');
    final title = lx(((s['content'] ?? {}) as Map)['title']);
    if (title.isNotEmpty) SemanticsService.sendAnnouncement(View.of(context), title, Directionality.of(context));
  }

  void _log(String action, {String? meta}) {
    final p = _active;
    if (p == null) return;
    _pending.add({'popupId': p['id'], 'variant': p['variant'] ?? 'A', 'step': _step, 'action': action, 'meta': ?meta, 'at': DateTime.now().toUtc().toIso8601String()});
    _prefs.setString('pop_out', jsonEncode(_pending));
    _flush?.cancel();
    _flush = Timer(const Duration(seconds: 2), _send);
  }

  Future<void> _send() async {
    if (_pending.isEmpty) return;
    final batch = List.of(_pending.take(100));
    try {
      await ref.read(apiProvider).post('/popups/events', {'events': batch});
      _pending.removeRange(0, batch.length);
      await _prefs.setString('pop_out', jsonEncode(_pending));
    } catch (_) {/* kept on the phone and sent with the next batch */}
  }

  void _close(String action, {bool send = true}) {
    if (_active == null) return;
    if (send) _log(action);
    _release();
    if (mounted) setState(() { _active = null; _step = 0; });
  }

  void _go(int d) {
    final next = _step + d;
    if (next < 0) return;
    if (next >= _steps.length) return _close('DONE');
    _log(d > 0 ? 'NEXT' : 'BACK');
    setState(() => _step = next);
    _showStep();
  }

  Future<void> _button(Map b) async {
    final value = (b['value'] ?? '').toString(), action = b['action'];
    _log('BUTTON', meta: ((b['label'] ?? {}) as Map)['en']?.toString().isNotEmpty == true ? b['label']['en'].toString() : action.toString());
    switch (action) {
      case 'NEXT': _go(1);
      case 'PAGE' || 'FEATURE':
        _close('DONE');
        if (value.startsWith('/') && ref.routeShown(value)) _router?.push(value);
      case 'LINK':
        _close('DONE');
        if (value.startsWith('https://')) await launchUrl(Uri.parse(value), mode: LaunchMode.externalApplication);
      case 'DONE_ITEM':
        _close('DONE');
        try {
          final home = await ref.read(apiProvider).get('/home') as Map;
          final task = [for (final g in ((home['groups'] ?? {}) as Map).values) ...(g as List)].cast<Map?>().firstWhere((x) => x?['catalogId'] == value || x?['id'] == value, orElse: () => null);
          if (task != null && task['status'] == 'PENDING') { await ref.read(apiProvider).sendOrQueue('POST', '/tasks/${task['id']}/log', {'status': 'DONE'}); ref.invalidate(getProvider('/home')); }
        } catch (_) {}
      case 'POPUP':
        final other = [for (final p in (_set?['popups'] ?? []) as List) if (p['id'] == value) (p as Map).cast<String, dynamic>()];
        _close('DONE');
        if (other.isNotEmpty) _open(other.first);
      default: _close(_step >= _steps.length - 1 ? 'DONE' : 'CLOSED');
    }
  }

  @override
  Widget build(BuildContext context) {
    // Signing in or the feature switching on starts the host without waiting for the next poll.
    ref.listen(authProvider.select((a) => a.signedIn), (_, on) { if (on) { _load(); } else { _set = null; _close('CLOSED', send: false); } });
    final p = _active;
    return Stack(children: [
      // While a dimmed popup is up, screen readers only read the popup.
      ExcludeSemantics(excluding: p != null && _kind != 'BANNER', child: widget.child),
      if (p != null) Positioned.fill(child: _PopupView(
        key: ValueKey('${p['id']}:$_step'), step: (_steps[_step] as Map).cast<String, dynamic>(), kind: _kind, index: _step, total: _steps.length, tour: p['type'] == 'TOUR',
        outsideCloses: ((p['look'] ?? {}) as Map)['outsideCloses'] != false, onClose: () => _close('CLOSED'), onSkip: () => _close('SKIP'), onGo: _go, onButton: _button,
      )),
    ]);
  }

  String get _kind { if (_active == null) return ''; final k = (_steps[_step] as Map)['kind'] ?? 'MODAL'; return k == 'TIP' && _tipAsModal ? 'MODAL' : k.toString(); }
}

// ---- Drawing -----------------------------------------------------------------------------------------------------------

class _PopupView extends ConsumerWidget {
  const _PopupView({super.key, required this.step, required this.kind, required this.index, required this.total, required this.tour, required this.outsideCloses, required this.onClose, required this.onSkip, required this.onGo, required this.onButton});
  final Map<String, dynamic> step;
  final String kind;
  final int index, total;
  final bool tour, outsideCloses;
  final VoidCallback onClose, onSkip;
  final void Function(int) onGo;
  final void Function(Map) onButton;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final style = (step['style'] ?? {}) as Map;
    // "App theme" keeps the neutral look on every faith theme; "faith theme" follows the person's own colours.
    final dark = Theme.of(context).brightness == Brightness.dark;
    final ds = style['theme'] == 'FAITH' ? context.ds : Ds.of(Faith.general, dark: dark);
    final ty = context.ty;
    final content = (step['content'] ?? {}) as Map;
    final title = lx(content['title']), body = lx(content['body']);
    final buttons = [for (final b in (step['buttons'] ?? []) as List) if (lx(b['label']).isNotEmpty) b as Map];
    final size = MediaQuery.sizeOf(context), pad = MediaQuery.paddingOf(context);
    final width = switch (style['size']) { 'S' => 280.0, 'L' => 380.0, _ => 330.0 }.clamp(240.0, size.width - 32);

    Widget btn(Map b) {
      final main = b['primary'] == true;
      return Material(color: main ? ds.text : ds.muted, borderRadius: BorderRadius.circular(999), child: InkWell(borderRadius: BorderRadius.circular(999), onTap: () => onButton(b),
        child: Container(constraints: const BoxConstraints(minHeight: 48), alignment: Alignment.center, padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          child: Text(lx(b['label']), textAlign: TextAlign.center, style: ty.titleS.copyWith(color: main ? ds.surface : ds.text)))));
    }
    Widget textBtn(String label, VoidCallback onTap, {bool main = false}) => Material(color: main ? ds.text : Colors.transparent, borderRadius: BorderRadius.circular(999), child: InkWell(borderRadius: BorderRadius.circular(999), onTap: onTap,
      child: Container(constraints: const BoxConstraints(minHeight: 44, minWidth: 64), alignment: Alignment.center, padding: const EdgeInsets.symmetric(horizontal: 18),
        child: Text(label, style: ty.titleS.copyWith(color: main ? ds.surface : ds.text2)))));

    final card = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (step['media'] != null && step['media'].toString().isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: _Media(step['media'].toString(), small: kind == 'TIP' || kind == 'BANNER')),
      if (title.isNotEmpty) Semantics(header: true, child: Text(title, style: (kind == 'FULL' ? ty.display : ty.h2).copyWith(color: ds.text), textAlign: kind == 'TIP' || kind == 'BANNER' ? TextAlign.start : TextAlign.center)),
      if (body.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: _Rich(body, ty.bodyM.copyWith(color: ds.text2), ds.brand, center: kind != 'TIP' && kind != 'BANNER')),
      if (tour) Padding(padding: const EdgeInsets.only(top: 14), child: Semantics(label: t('Step ${index + 1} of $total', 'ধাপ ${n(index + 1)}/${n(total)}'), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var i = 0; i < total; i++) AnimatedContainer(duration: const Duration(milliseconds: 200), margin: const EdgeInsets.symmetric(horizontal: 3), width: i == index ? 18 : 7, height: 7, decoration: BoxDecoration(color: i == index ? ds.text : ds.border, borderRadius: BorderRadius.circular(4))),
      ]))),
      if (buttons.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 14), child: buttons.length == 2 && kind != 'TIP'
          ? Row(children: [Expanded(child: btn(buttons[1])), const SizedBox(width: 8), Expanded(child: btn(buttons[0]))])
          : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (i, b) in buttons.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 8), child: btn(b))])),
      // A tour always has Back / Skip and Next, whatever buttons admin added.
      if (tour) Padding(padding: const EdgeInsets.only(top: 8), child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        index > 0 ? textBtn(t('Back', 'পেছনে'), () => onGo(-1)) : textBtn(t('Skip', 'বাদ দিন'), onSkip),
        if (!buttons.any((b) => b['action'] == 'NEXT')) textBtn(index == total - 1 ? t('Done', 'শেষ') : t('Next', 'পরের'), () => onGo(1), main: buttons.isEmpty),
      ])),
      if (!tour && buttons.isEmpty && kind != 'BANNER') Padding(padding: const EdgeInsets.only(top: 12), child: Center(child: textBtn(t('OK', 'ঠিক আছে'), onClose, main: true))),
    ]);
    Widget surface(Widget child, {BorderRadius? radius, EdgeInsets padding = const EdgeInsets.all(20)}) => Semantics(scopesRoute: true, namesRoute: true, explicitChildNodes: true, liveRegion: true, label: title,
      child: FocusScope(autofocus: true, child: Material(color: ds.surface, elevation: 12, shadowColor: Colors.black38, borderRadius: radius ?? BorderRadius.circular(20), clipBehavior: Clip.antiAlias,
        child: Padding(padding: padding, child: ConstrainedBox(constraints: BoxConstraints(maxHeight: size.height * .78), child: SingleChildScrollView(child: card))))));
    final barrier = Positioned.fill(child: Semantics(button: true, label: t('Close', 'বন্ধ করুন'), child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: outsideCloses ? onClose : null, child: const ColoredBox(color: Color(0x8018141F)))));
    final x = Positioned(top: pad.top + 8, right: 12, child: CircleBtn(LucideIcons.x, size: 40, bg: ds.surface, label: t('Close', 'বন্ধ করুন'), onTap: onClose));

    switch (kind) {
      case 'BANNER':
        return Stack(children: [Positioned(left: 12, right: 12, top: pad.top + 8, child: Dismissible(key: const ValueKey('banner'), direction: DismissDirection.up, onDismissed: (_) => onClose(),
          child: surface(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: card), GestureDetector(onTap: onClose, child: Semantics(button: true, label: t('Close', 'বন্ধ করুন'), child: Padding(padding: const EdgeInsets.only(left: 8), child: Icon(LucideIcons.x, size: 20, color: ds.text2))))]), radius: BorderRadius.circular(16), padding: const EdgeInsets.all(14))))]);
      case 'SHEET':
        return Stack(children: [barrier, Positioned(left: 0, right: 0, bottom: 0, child: surface(Column(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 40, height: 4, margin: const EdgeInsets.only(bottom: 14), decoration: BoxDecoration(color: ds.border, borderRadius: BorderRadius.circular(2))), card,
        ]), radius: const BorderRadius.vertical(top: Radius.circular(28)), padding: EdgeInsets.fromLTRB(20, 10, 20, 20 + pad.bottom)))]);
      case 'FULL':
        return Stack(children: [Positioned.fill(child: Material(color: ds.surface, child: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(28), child: Semantics(scopesRoute: true, namesRoute: true, label: title, child: card)))))), x]);
      case 'TIP':
        final r = UiKey.rectOf((step['uiKey'] ?? '').toString()) ?? Rect.fromCenter(center: size.center(Offset.zero), width: 0, height: 0);
        final hole = r.inflate(6), below = hole.center.dy < size.height * .55;
        final w = (size.width - 32).clamp(220.0, 320.0);
        final left = (hole.center.dx - w / 2).clamp(16.0, size.width - w - 16);
        return Stack(children: [
          Positioned.fill(child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: outsideCloses ? onClose : null, child: CustomPaint(painter: _Spot(hole, ds.brand)))),
          Positioned(left: left, width: w, top: below ? hole.bottom + 12 : null, bottom: below ? null : size.height - hole.top + 12, child: surface(card, radius: BorderRadius.circular(16), padding: const EdgeInsets.all(16))),
        ]);
      default:
        return Stack(children: [barrier, Center(child: SizedBox(width: width, child: surface(card)))]);
    }
  }
}

/// The dimmed screen with a bright hole around the element the tip points at.
class _Spot extends CustomPainter {
  _Spot(this.hole, this.ring);
  final Rect hole;
  final Color ring;
  @override
  void paint(Canvas canvas, Size size) {
    final r = RRect.fromRectAndRadius(hole, const Radius.circular(14));
    canvas.drawPath(Path.combine(PathOperation.difference, Path()..addRect(Offset.zero & size), Path()..addRRect(r)), Paint()..color = const Color(0x9918141F));
    canvas.drawRRect(r, Paint()..style = PaintingStyle.stroke..strokeWidth = 2.5..color = ring);
  }
  @override
  bool shouldRepaint(_Spot old) => old.hole != hole;
}

/// **bold**, [link](https://...) and "- " list lines, as typed in admin.
class _Rich extends StatelessWidget {
  const _Rich(this.text, this.style, this.link, {this.center = false});
  final String text;
  final TextStyle style;
  final Color link;
  final bool center;
  static final _re = RegExp(r'\*\*([^*]+)\*\*|\[([^\]]+)\]\((https://[^)\s]+)\)');
  List<InlineSpan> _spans(String s) {
    final out = <InlineSpan>[];
    var at = 0;
    for (final m in _re.allMatches(s)) {
      if (m.start > at) out.add(TextSpan(text: s.substring(at, m.start)));
      out.add(m[1] != null
          ? TextSpan(text: m[1], style: const TextStyle(fontWeight: FontWeight.w700))
          : TextSpan(text: m[2], style: TextStyle(color: link, decoration: TextDecoration.underline), semanticsLabel: m[2], recognizer: TapGestureRecognizer()..onTap = () => launchUrl(Uri.parse(m[3]!), mode: LaunchMode.externalApplication)));
      at = m.end;
    }
    if (at < s.length) out.add(TextSpan(text: s.substring(at)));
    return out;
  }
  @override
  Widget build(BuildContext context) {
    final lines = text.split('\n');
    final list = lines.any((l) => l.startsWith('- '));
    return Column(crossAxisAlignment: center && !list ? CrossAxisAlignment.center : CrossAxisAlignment.start, children: [
      for (final l in lines) if (l.startsWith('- '))
        Padding(padding: const EdgeInsets.only(top: 2), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('•  ', style: style), Expanded(child: Text.rich(TextSpan(children: _spans(l.substring(2))), style: style))]))
      else if (l.trim().isEmpty) const SizedBox(height: 6)
      else Text.rich(TextSpan(children: _spans(l)), style: style, textAlign: center && !list ? TextAlign.center : TextAlign.start),
    ]);
  }
}

/// "pose:<mood>" is the person's own companion; a link is a picture, a short silent looping video when it ends in .mp4,
/// or a Lottie animation when it ends in .json or .lottie (a still first frame when the phone asks for less motion).
class _Media extends StatefulWidget {
  const _Media(this.src, {this.small = false});
  final String src;
  final bool small;
  @override
  State<_Media> createState() => _MediaState();
}

class _MediaState extends State<_Media> {
  VideoPlayerController? _video;
  bool get _isVideo => RegExp(r'\.(mp4|webm)(\?|$)', caseSensitive: false).hasMatch(widget.src);
  @override
  void initState() {
    super.initState();
    if (widget.src.startsWith('https://') && _isVideo) {
      _video = VideoPlayerController.networkUrl(Uri.parse(widget.src))..setLooping(true)..setVolume(0)
        ..initialize().then((_) { if (mounted) { setState(() {}); _video!.play(); } }).catchError((_) {});
    }
  }
  @override
  void dispose() { _video?.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final s = widget.src;
    if (s.startsWith('pose:')) return ExcludeSemantics(child: Center(child: Companion(mood: s.substring(5), size: widget.small ? 72 : 130)));
    if (!s.startsWith('https://')) return const SizedBox.shrink();
    final h = widget.small ? 90.0 : 160.0;
    if (RegExp(r'\.(json|lottie)(\?|$)', caseSensitive: false).hasMatch(s)) {
      final still = MediaQuery.disableAnimationsOf(context);
      return ExcludeSemantics(child: Center(child: Lottie.network(s, height: h, fit: BoxFit.contain, animate: !still, repeat: true,
          decoder: s.toLowerCase().contains('.lottie') ? LottieComposition.decodeZip : null, errorBuilder: (_, _, _) => const SizedBox.shrink())));
    }
    if (_isVideo) {
      final v = _video;
      return ClipRRect(borderRadius: BorderRadius.circular(14), child: v != null && v.value.isInitialized ? AspectRatio(aspectRatio: v.value.aspectRatio, child: VideoPlayer(v)) : SizedBox(height: h));
    }
    return ExcludeSemantics(child: ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.network(s, height: h, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox.shrink())));
  }
}
