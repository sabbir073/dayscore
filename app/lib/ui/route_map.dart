import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import 'kit.dart';

/// A run or walk route on free OpenStreetMap tiles (no key, no account).
/// [route] is a list of [lat, lng] pairs. With [follow] the map keeps the latest point in view (live run).
class RouteMap extends StatelessWidget {
  const RouteMap(this.route, {super.key, this.h = 220, this.follow = false, this.controller});
  final List route;
  final double h;
  final bool follow;
  final MapController? controller;

  static List<LatLng> points(List? route) => [
        for (final p in route ?? const [])
          if (p is List && p.length >= 2) LatLng((p[0] as num).toDouble(), (p[1] as num).toDouble()),
      ];

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final pts = points(route);
    if (pts.isEmpty) return const SizedBox.shrink();
    final fit = pts.length > 1 && !follow;
    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: SizedBox(
        height: h,
        child: FlutterMap(
          mapController: controller,
          options: MapOptions(
            initialCenter: pts.last,
            initialZoom: 16,
            initialCameraFit: fit ? CameraFit.coordinates(coordinates: pts, padding: const EdgeInsets.all(28), maxZoom: 17) : null,
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.drag | InteractiveFlag.pinchZoom | InteractiveFlag.doubleTapZoom),
          ),
          children: [
            TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'app.dayscore', maxZoom: 19),
            if (pts.length > 1) PolylineLayer(polylines: [Polyline(points: pts, strokeWidth: 5, color: ds.brand, borderStrokeWidth: 2, borderColor: Colors.white)]),
            MarkerLayer(markers: [
              if (pts.length > 1) Marker(point: pts.first, width: 14, height: 14, child: _dot(Colors.white, ds.brand)),
              Marker(point: pts.last, width: 18, height: 18, child: _dot(ds.brand, Colors.white)),
            ]),
            RichAttributionWidget(attributions: [
              TextSourceAttribution('OpenStreetMap contributors', onTap: () => launchUrl(Uri.parse('https://openstreetmap.org/copyright'))),
            ]),
          ],
        ),
      ),
    );
  }

  Widget _dot(Color fill, Color edge) => DecoratedBox(decoration: BoxDecoration(color: fill, shape: BoxShape.circle, border: Border.all(color: edge, width: 3)));
}
