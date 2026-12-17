import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter_compass/flutter_compass.dart';
import 'package:geomag/geomag.dart';

/// One compass reading: degrees from TRUE north (0..360) and the sensor's error in degrees (null when unknown).
class Heading {
  const Heading(this.deg, this.accuracy);
  final double deg;
  final double? accuracy;
  /// The phone needs a figure-8 calibration.
  bool get poor => accuracy != null && accuracy! > 25;
}

/// Live heading from the phone's fused rotation sensor (Android) or Core Location heading (iOS).
/// Android reports magnetic north, so the World Magnetic Model (WMM-2025) declination for this place is added,
/// iOS already reports true north. Readings are smoothed on the circle so the dial does not shake.
/// Emits nothing on the web or on a phone without a compass; callers then show the fixed dial.
Stream<Heading> trueHeading(double lat, double lng) {
  final src = kIsWeb ? null : FlutterCompass.events;
  if (src == null) return const Stream.empty();
  final android = defaultTargetPlatform == TargetPlatform.android;
  final dec = android ? GeoMag().calculate(lat, lng, 0, DateTime.now()).dec : 0.0;
  double? sx, sy;
  return src.where((e) => e.heading != null).map((e) {
    final h = (e.heading! + dec) * math.pi / 180;
    // Low-pass filter on sin/cos so 359° -> 1° does not swing the needle the long way round.
    const k = .18;
    sx = sx == null ? math.cos(h) : sx! + k * (math.cos(h) - sx!);
    sy = sy == null ? math.sin(h) : sy! + k * (math.sin(h) - sy!);
    final deg = (math.atan2(sy!, sx!) * 180 / math.pi + 360) % 360;
    return Heading(deg, e.accuracy);
  });
}

/// Smallest signed difference a - b in degrees (-180..180).
double angleDiff(double a, double b) => ((a - b + 540) % 360) - 180;
