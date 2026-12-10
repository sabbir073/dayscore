import 'dart:math' as math;

import 'kit.dart';

/// Phase 3 Part 9.3: the in-house pose renderer. Each exercise demo is a list of keyframes of joint angles for one 2D
/// skeleton (authored on the server, editable in admin). Angles in degrees:
///  tor = torso from vertical up (+ leans forward), hd = head tilt; la/ra = upper arm from straight down (+ forward/up),
///  le/re = elbow bend added; lh/rh = thigh from straight down (+ forward), lk/rk = knee bend (shin = thigh - knee).
/// Front view: the same numbers with + meaning outward. Each frame is grounded so its lowest point touches the floor;
/// `lift` raises it (jumps), `x` shifts it sideways, `sh` nudges the shoulders (breathing, shrugs).

// ---- Settings: modest clothing, still frames, voice and self-count ------------------------------------------------

class DemoPrefs {
  const DemoPrefs({this.modest = false, this.still = false, this.voice = true, this.selfCount = false});
  final bool modest, still, voice, selfCount;
}

class DemoPrefsCtl extends Notifier<DemoPrefs> {
  @override
  DemoPrefs build() {
    final p = ref.read(prefsProvider);
    return DemoPrefs(modest: p.getBool('demo.modest') ?? false, still: p.getBool('demo.still') ?? false, voice: p.getBool('demo.voice') ?? true, selfCount: p.getBool('demo.self') ?? false);
  }

  void set({bool? modest, bool? still, bool? voice, bool? selfCount}) {
    final p = ref.read(prefsProvider);
    if (modest != null) p.setBool('demo.modest', modest);
    if (still != null) p.setBool('demo.still', still);
    if (voice != null) p.setBool('demo.voice', voice);
    if (selfCount != null) p.setBool('demo.self', selfCount);
    state = DemoPrefs(modest: modest ?? state.modest, still: still ?? state.still, voice: voice ?? state.voice, selfCount: selfCount ?? state.selfCount);
  }
}

final demoPrefsProvider = NotifierProvider<DemoPrefsCtl, DemoPrefs>(DemoPrefsCtl.new);

// ---- Pose maths ------------------------------------------------------------------------------------------------------

const _keys = ['x', 'lift', 'sh', 'tor', 'hd', 'la', 'le', 'ra', 're', 'lh', 'lk', 'rh', 'rk'];

double _num(Object? v) => v is num ? v.toDouble() : 0;

/// The pose at loop position [t] (0..1), eased between keyframes.
Map<String, double> poseAt(List frames, double t) {
  if (frames.isEmpty) return {for (final k in _keys) k: 0};
  Map a = frames.first as Map, b = frames.last as Map;
  for (var i = 0; i < frames.length - 1; i++) {
    final f0 = frames[i] as Map, f1 = frames[i + 1] as Map;
    if (t >= _num(f0['t']) && t <= _num(f1['t'])) { a = f0; b = f1; break; }
  }
  final span = _num(b['t']) - _num(a['t']);
  var u = span <= 0 ? 0.0 : ((t - _num(a['t'])) / span).clamp(0.0, 1.0);
  u = u * u * (3 - 2 * u); // smoothstep
  final pa = (a['p'] as Map?) ?? const {}, pb = (b['p'] as Map?) ?? const {};
  return {for (final k in _keys) k: _num(pa[k]) + (_num(pb[k]) - _num(pa[k])) * u};
}

/// The frame that carries the cue nearest to [t], if any is close.
Map? cueAt(List frames, double t) {
  Map? best;
  var d = 0.2;
  for (final f in frames) {
    final m = f as Map;
    if (m['cue'] == null) continue;
    final dd = (_num(m['t']) - t).abs();
    if (dd < d) { d = dd; best = m; }
  }
  return best;
}

class _Body {
  const _Body(this.torso, this.neck, this.head, this.upper, this.fore, this.thigh, this.shin);
  final double torso, neck, head, upper, fore, thigh, shin;
  static const adult = _Body(0.30, 0.035, 0.065, 0.16, 0.15, 0.245, 0.245);
  static const kid = _Body(0.26, 0.03, 0.08, 0.135, 0.125, 0.2, 0.2);
}

/// Joint positions in body units (y up), before grounding.
class Skeleton {
  Skeleton(this.j, this.front);
  final Map<String, Offset> j;
  final bool front;
  Iterable<Offset> get points => j.values;
}

Offset _dir(double deg) { final r = deg * math.pi / 180; return Offset(math.sin(r), -math.cos(r)); }

Skeleton skeleton(Map<String, double> p, {required bool front, bool kid = false, bool projectFront = false}) {
  final b = kid ? _Body.kid : _Body.adult;
  final j = <String, Offset>{};
  const hip = Offset.zero;
  if (!front) {
    final td = Offset(math.sin(p['tor']! * math.pi / 180), math.cos(p['tor']! * math.pi / 180));
    final sh = Offset(0, p['sh']!);
    final neck = hip + td * b.torso + sh;
    final hd = _dir(180 - p['tor']! - p['hd']!);
    j['hip'] = hip; j['neck'] = neck; j['head'] = neck + hd * (b.neck + b.head);
    for (final s in ['l', 'r']) {
      final a = p['${s}a']!, e = p['${s}e']!, h = p['${s}h']!, k = p['${s}k']!;
      j['${s}Elbow'] = neck + _dir(a) * b.upper; j['${s}Hand'] = j['${s}Elbow']! + _dir(a + e) * b.fore;
      j['${s}Knee'] = hip + _dir(h) * b.thigh; j['${s}Foot'] = j['${s}Knee']! + _dir(h - k) * b.shin;
      j['${s}Sh'] = neck; j['${s}Hip'] = hip;
    }
    if (projectFront) {
      // Seen from the front: keep heights, put each side on its own line (limbs foreshorten as they swing forward).
      final out = <String, Offset>{};
      j.forEach((k, v) {
        final side = k.startsWith('l') ? -1 : k.startsWith('r') ? 1 : 0;
        final w = k.endsWith('Sh') || k.endsWith('Elbow') || k.endsWith('Hand') ? 0.1 : 0.055;
        out[k] = Offset(side * w * (k.endsWith('Hand') ? 1.15 : 1), v.dy);
      });
      return Skeleton(out, true);
    }
    return Skeleton(j, false);
  }
  final lean = p['tor']!;
  final td = Offset(math.sin(lean * math.pi / 180), math.cos(lean * math.pi / 180));
  final neck = hip + td * b.torso + Offset(0, p['sh']!);
  j['hip'] = hip; j['neck'] = neck; j['head'] = neck + _dir(180 - lean - p['hd']!) * (b.neck + b.head);
  for (final s in ['l', 'r']) {
    final sign = s == 'l' ? -1.0 : 1.0;
    Offset d(double deg) { final v = _dir(deg); return Offset(v.dx * sign, v.dy); }
    final shp = neck + Offset(sign * 0.1, -0.02), hp = hip + Offset(sign * 0.055, 0);
    final a = p['${s}a']!, e = p['${s}e']!, h = p['${s}h']!, k = p['${s}k']!;
    j['${s}Sh'] = shp; j['${s}Hip'] = hp;
    j['${s}Elbow'] = shp + d(a) * b.upper; j['${s}Hand'] = j['${s}Elbow']! + d(a + e) * b.fore;
    j['${s}Knee'] = hp + d(h) * b.thigh; j['${s}Foot'] = j['${s}Knee']! + d(h - k) * b.shin;
  }
  return Skeleton(j, true);
}

/// Grounds a skeleton: lowest point on the floor (y = 0), then lift and sideways shift.
Skeleton grounded(Skeleton s, Map<String, double> p, {required bool kid}) {
  final headR = kid ? _Body.kid.head : _Body.adult.head;
  var minY = double.infinity;
  s.j.forEach((k, v) => minY = math.min(minY, k == 'head' ? v.dy - headR : v.dy));
  final shift = Offset(p['x']!, -minY + p['lift']!);
  return Skeleton(s.j.map((k, v) => MapEntry(k, v + shift)), s.front);
}

// ---- Painter ---------------------------------------------------------------------------------------------------------

const _hlParts = <String, List<String>>{
  'legs': ['lThigh', 'rThigh', 'lShin', 'rShin'], 'calves': ['lShin', 'rShin'], 'feet': ['lShin', 'rShin'], 'glutes': ['hipJ', 'lThigh', 'rThigh'], 'hips': ['hipJ', 'lThigh', 'rThigh'],
  'arms': ['lUpper', 'rUpper', 'lFore', 'rFore'], 'hands': ['lFore', 'rFore'], 'shoulders': ['lUpper', 'rUpper', 'shoulders'], 'chest': ['torso', 'lUpper', 'rUpper'],
  'core': ['torso'], 'back': ['torso'], 'neck': ['neck'],
  'full': ['torso', 'lThigh', 'rThigh', 'lShin', 'rShin', 'lUpper', 'rUpper', 'lFore', 'rFore'],
};

class PosePainter extends CustomPainter {
  PosePainter({required this.anim, required this.t, required this.ds, this.mirror = false, this.projectFront = false, this.modest = false, this.pulse = 0, this.bounds});
  final Map anim;
  final double t, pulse;
  final Ds ds;
  final bool mirror, projectFront, modest;
  final Rect? bounds;

  bool get kid => anim['character'] == 'kid';
  bool get senior => anim['character'] == 'senior';
  bool get front => anim['view'] == 'front';

  Skeleton at(double tt) {
    final p = poseAt((anim['keyframes'] as List?) ?? const [], tt);
    return grounded(skeleton(p, front: front, kid: kid, projectFront: projectFront && !front), p, kid: kid);
  }

  /// One box that holds every keyframe, so the figure keeps its size and place across the loop.
  static Rect boxOf(Map anim, {bool projectFront = false}) {
    final pp = PosePainter(anim: anim, t: 0, ds: Ds.light, projectFront: projectFront);
    final frames = (anim['keyframes'] as List?) ?? const [];
    var r = Rect.zero;
    var first = true;
    for (var i = 0; i <= 12; i++) {
      final s = pp.at(frames.isEmpty ? 0 : i / 12);
      for (final o in s.points) {
        final pr = Rect.fromCircle(center: o, radius: 0.09);
        r = first ? pr : r.expandToInclude(pr);
        first = false;
      }
    }
    for (final pr in (anim['props'] as List?) ?? const []) {
      if ((pr as Map)['type'] == 'chair' && pr['anchor'] == 'front') r = r.expandToInclude(Rect.fromLTWH(r.right, 0, 0.3, 0.5));
      if (pr['type'] == 'wall') r = r.inflate(0.05);
    }
    return r.expandToInclude(Rect.fromLTWH(r.left, 0, 0.01, 0.01));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final box = bounds ?? boxOf(anim, projectFront: projectFront);
    final bw = math.max(box.width, 0.55), bh = math.max(box.height, 0.55);
    final scale = math.min(size.width * 0.86 / bw, size.height * 0.84 / bh);
    final floorY = size.height * 0.94;
    final cx = size.width / 2 - (box.left + box.right) / 2 * scale;
    Offset map(Offset o) {
      final x = cx + o.dx * scale;
      return Offset(mirror ? size.width - x : x, floorY - o.dy * scale);
    }

    final s = at(t);
    final j = s.j.map((k, v) => MapEntry(k, map(v)));
    final unit = scale;

    // Floor and soft shadow.
    final floor = Paint()..color = ds.border..strokeWidth = 3..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(size.width * 0.08, floorY + 2), Offset(size.width * 0.92, floorY + 2), floor);
    final xs = s.j.values.map((o) => map(Offset(o.dx, 0)).dx);
    final minX = xs.reduce(math.min), maxX = xs.reduce(math.max);
    canvas.drawOval(Rect.fromCenter(center: Offset((minX + maxX) / 2, floorY + 2), width: (maxX - minX) + unit * 0.15, height: unit * 0.035), Paint()..color = ds.text.withValues(alpha: 0.08));

    _props(canvas, j, size, floorY, unit);

    final hl = _hlParts[anim['keyframes'] is List && (anim['keyframes'] as List).isNotEmpty ? ((anim['keyframes'] as List).first as Map)['hl'] : null] ?? const <String>[];
    final shirt = kid ? const Color(0xFF9B7FE6) : const Color(0xFF7656C9);
    const pants = Color(0xFF3D3550);
    const skin = Color(0xFFE2AE8A);
    final hair = senior ? const Color(0xFFC9C2D3) : const Color(0xFF2B2233);
    const scarf = Color(0xFF5B3FA6);
    final glow = const Color(0xFFF6C453).withValues(alpha: 0.35 + 0.35 * pulse);
    Color far(Color c) => Color.lerp(c, ds.canvas, 0.35)!;

    void seg(String part, Offset a, Offset b, double w, Color c) {
      if (hl.contains(part)) canvas.drawLine(a, b, Paint()..color = glow..strokeWidth = w + unit * 0.06..strokeCap = StrokeCap.round);
      canvas.drawLine(a, b, Paint()..color = c..strokeWidth = w..strokeCap = StrokeCap.round);
    }

    final sideView = !s.front;
    final limb = unit * (kid ? 0.065 : 0.07), body = unit * (kid ? 0.11 : 0.12);
    // Far side first (side view), then torso, then near side.
    void arm(String s, bool isFar) {
      final c = isFar ? far(shirt) : shirt;
      seg('${s}Upper', j['${s}Sh']!, j['${s}Elbow']!, limb, c);
      seg('${s}Fore', j['${s}Elbow']!, j['${s}Hand']!, limb * 0.92, modest ? c : (isFar ? far(skin) : skin));
      canvas.drawCircle(j['${s}Hand']!, limb * 0.55, Paint()..color = isFar ? far(skin) : skin);
    }
    void leg(String s, bool isFar) {
      final c = isFar ? far(pants) : pants;
      seg('${s}Thigh', j['${s}Hip']!, j['${s}Knee']!, limb * 1.15, c);
      seg('${s}Shin', j['${s}Knee']!, j['${s}Foot']!, limb, c);
      final f = j['${s}Foot']!;
      canvas.drawLine(f, f + Offset(sideView ? (mirror ? -1 : 1) * unit * 0.05 : 0, 0), Paint()..color = isFar ? far(const Color(0xFF26212F)) : const Color(0xFF26212F)..strokeWidth = limb * 0.8..strokeCap = StrokeCap.round);
    }
    if (sideView) { leg('r', true); arm('r', true); } else { leg('l', false); leg('r', false); }
    // torso and neck
    if (hl.contains('hipJ')) canvas.drawCircle(j['hip']!, body * 0.8, Paint()..color = glow);
    seg('torso', j['hip']!, j['neck']!, body, shirt);
    if (!sideView) seg('shoulders', j['lSh']!, j['rSh']!, limb * 1.1, shirt);
    seg('neck', j['neck']!, Offset.lerp(j['neck']!, j['head']!, 0.45)!, limb * 0.8, modest ? scarf : skin);
    // head
    final hr = unit * (kid ? 0.08 : 0.065);
    final hc = j['head']!;
    if (modest) {
      canvas.drawCircle(hc, hr * 1.22, Paint()..color = scarf);
      canvas.drawCircle(hc + (sideView ? Offset((mirror ? -1 : 1) * hr * 0.25, 0) : Offset.zero), hr * 0.78, Paint()..color = skin);
    } else {
      canvas.drawCircle(hc, hr, Paint()..color = skin);
      final hairPath = Path()..addArc(Rect.fromCircle(center: hc, radius: hr), math.pi * (sideView ? (mirror ? 1.6 : 0.9) : 1.0), math.pi * (sideView ? 1.1 : 1.0));
      canvas.drawPath(hairPath, Paint()..color = hair..style = PaintingStyle.stroke..strokeWidth = hr * 0.5);
    }
    if (sideView) { leg('l', false); arm('l', false); } else { arm('l', false); arm('r', false); }
  }

  void _props(Canvas canvas, Map<String, Offset> j, Size size, double floorY, double unit) {
    final paint = Paint()..color = ds.borderStrong..strokeWidth = unit * 0.03..strokeCap = StrokeCap.round..style = PaintingStyle.stroke;
    final fill = Paint()..color = ds.muted;
    final dirX = mirror ? -1.0 : 1.0;
    for (final pr in (anim['props'] as List?) ?? const []) {
      final type = (pr as Map)['type'], anchor = pr['anchor'];
      if (type == 'chair') {
        final seatY = anchor == 'hip' ? j['hip']!.dy + unit * 0.04 : floorY - unit * 0.45;
        final cx = anchor == 'hip' ? j['hip']!.dx : (j['lHand']!.dx + j['rHand']!.dx) / 2 + dirX * unit * 0.05;
        final w = unit * 0.32;
        final seat = Rect.fromCenter(center: Offset(cx, seatY), width: w, height: unit * 0.04);
        canvas.drawRRect(RRect.fromRectAndRadius(seat, Radius.circular(unit * 0.02)), fill);
        canvas.drawLine(Offset(seat.left + w * 0.1, seatY), Offset(seat.left + w * 0.1, floorY), paint);
        canvas.drawLine(Offset(seat.right - w * 0.1, seatY), Offset(seat.right - w * 0.1, floorY), paint);
        final backX = anchor == 'hip' ? (mirror ? seat.right : seat.left) : (mirror ? seat.left : seat.right);
        canvas.drawLine(Offset(backX, seatY), Offset(backX, seatY - unit * 0.35), paint);
      } else if (type == 'wall') {
        final xs = j.values.map((o) => o.dx);
        final x = anchor == 'hands' ? (mirror ? xs.reduce(math.min) - unit * 0.03 : xs.reduce(math.max) + unit * 0.03) : (mirror ? xs.reduce(math.max) + unit * 0.03 : xs.reduce(math.min) - unit * 0.03);
        canvas.drawRect(Rect.fromLTRB(math.min(x, x + dirX * (anchor == 'hands' ? unit * 0.06 : -unit * 0.06)), floorY - unit * 1.05, math.max(x, x + dirX * (anchor == 'hands' ? unit * 0.06 : -unit * 0.06)), floorY), fill);
      } else if (type == 'step') {
        final cx = anchor == 'feet' ? (j['lFoot']!.dx + j['rFoot']!.dx) / 2 : j['lFoot']!.dx + dirX * unit * 0.2;
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset(cx, floorY - unit * 0.04), width: unit * 0.34, height: unit * 0.08), Radius.circular(unit * 0.02)), fill);
      } else if (type == 'bag') {
        final h = Offset.lerp(j['lHand']!, j['rHand']!, 0.5)!;
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: h + Offset(0, unit * 0.05), width: unit * 0.14, height: unit * 0.12), Radius.circular(unit * 0.03)), Paint()..color = const Color(0xFF4F8FD6));
      } else if (type == 'book') {
        final h = Offset.lerp(j['lHand']!, j['rHand']!, 0.5)!;
        final r = Rect.fromCenter(center: h + Offset(dirX * unit * 0.02, -unit * 0.02), width: unit * 0.16, height: unit * 0.11);
        canvas.drawRRect(RRect.fromRectAndRadius(r, Radius.circular(unit * 0.01)), Paint()..color = const Color(0xFF2E7D5B));
        canvas.drawLine(r.topCenter, r.bottomCenter, Paint()..color = const Color(0xFFF3E9C6)..strokeWidth = unit * 0.01);
      } else if (type == 'mat') {
        final xs = j.values.map((o) => o.dx);
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTRB(xs.reduce(math.min) - unit * 0.12, floorY - unit * 0.012, xs.reduce(math.max) + unit * 0.12, floorY + unit * 0.012), Radius.circular(unit * 0.01)), Paint()..color = const Color(0xFF7656C9).withValues(alpha: 0.35));
      } else if (type == 'bike') {
        final hp = j['hip']!;
        for (final dx in [-0.22, 0.22]) canvas.drawCircle(Offset(hp.dx + dx * unit, floorY - unit * 0.13), unit * 0.13, paint);
        canvas.drawLine(Offset(hp.dx, hp.dy), Offset(hp.dx, floorY - unit * 0.13), paint);
      }
    }
  }

  @override
  bool shouldRepaint(PosePainter old) => old.t != t || old.mirror != mirror || old.modest != modest || old.projectFront != projectFront || old.anim != anim || old.pulse != pulse || old.ds != ds;
}

// ---- Widget ----------------------------------------------------------------------------------------------------------

/// A looping demo of one correct repetition at the prescribed tempo, with the form cue on the frame where it matters.
/// Reduced motion (system setting or the app's "still pictures") shows three still frames instead.
class PoseDemo extends ConsumerStatefulWidget {
  const PoseDemo(this.anim, {super.key, this.height = 260, this.playing = true, this.speed = 1, this.mirror = false, this.projectFront = false, this.showCue = true, this.compact = false});
  final Map anim;
  final double height, speed;
  final bool playing, mirror, projectFront, showCue, compact;
  @override
  ConsumerState<PoseDemo> createState() => _PoseDemoState();
}

class _PoseDemoState extends ConsumerState<PoseDemo> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: _dur);
  Rect? box;

  Duration get _dur => Duration(milliseconds: (_num(widget.anim['repDurationMs']).clamp(400, 10000) / widget.speed).round());

  @override
  void initState() {
    super.initState();
    if (widget.playing) c.repeat();
  }

  @override
  void didUpdateWidget(PoseDemo old) {
    super.didUpdateWidget(old);
    if (old.anim != widget.anim || old.projectFront != widget.projectFront) box = null;
    if (old.speed != widget.speed || old.anim != widget.anim) c.duration = _dur;
    if (widget.playing && !c.isAnimating) c.repeat();
    if (!widget.playing && c.isAnimating) c.stop();
  }

  @override
  void dispose() { c.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final prefs = ref.watch(demoPrefsProvider);
    final frames = (widget.anim['keyframes'] as List?) ?? const [];
    box ??= PosePainter.boxOf(widget.anim, projectFront: widget.projectFront);
    final still = prefs.still || MediaQuery.of(context).disableAnimations;
    if (still) {
      // Three still frames: start, the cue frame (or middle), and the frame before the return.
      final cueF = frames.cast<Map>().where((f) => f['cue'] != null).map((f) => _num(f['t'])).firstOrNull ?? 0.5;
      final ts = [0.0, cueF, cueF < 0.5 ? 0.75 : 0.25];
      return Semantics(label: lx(cueAt(frames, cueF)?['cue']), child: Column(children: [
        SizedBox(height: widget.height * 0.8, child: Row(children: [
          for (final tt in ts) Expanded(child: CustomPaint(painter: PosePainter(anim: widget.anim, t: tt, ds: ds, mirror: widget.mirror, projectFront: widget.projectFront, modest: prefs.modest, bounds: box))),
        ])),
        if (widget.showCue && cueAt(frames, cueF) != null) _Cue(lx(cueAt(frames, cueF)!['cue'])),
      ]));
    }
    return AnimatedBuilder(animation: c, builder: (context, _) {
      final cue = widget.showCue ? cueAt(frames, c.value) : null;
      final pulse = (math.sin(c.value * math.pi * 2) + 1) / 2;
      return Column(mainAxisSize: MainAxisSize.min, children: [
        SizedBox(height: widget.height, width: double.infinity, child: CustomPaint(painter: PosePainter(anim: widget.anim, t: c.value, ds: ds, mirror: widget.mirror, projectFront: widget.projectFront, modest: prefs.modest, pulse: pulse, bounds: box))),
        if (widget.showCue && !widget.compact) SizedBox(height: 34, child: AnimatedSwitcher(duration: const Duration(milliseconds: 200), child: cue == null ? const SizedBox.shrink() : _Cue(lx(cue['cue']), key: ValueKey(cue['t'])))),
      ]);
    });
  }
}

class _Cue extends StatelessWidget {
  const _Cue(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(color: const Color(0xFFFFF1CC), borderRadius: BorderRadius.circular(20)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(LucideIcons.sparkle, size: 14, color: Color(0xFF8A6A12)), gap4, Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: Color(0xFF5C4708), fontWeight: FontWeight.w600)))]),
      );
}
