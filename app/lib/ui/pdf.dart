// A small A4 PDF writer for "print this" buttons. The page content is a picture of a widget the app already drew,
// so Bangla text, the faith theme and the companion look exactly as on screen. No PDF library needed.
import 'dart:convert';
import 'dart:io' show ZLibCodec;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:share_plus/share_plus.dart';

const _pageW = 595.0, _pageH = 842.0, _margin = 28.0; // A4 in points

/// Where to cut a tall picture into pages: at the last plain row (one flat colour) before the page would overflow,
/// so a line of text is never sliced in half.
List<int> pageCuts(Uint8List rgba, int width, int height, int perPage) {
  bool plain(int y) {
    final o = y * width * 4;
    for (var x = 4; x < width; x += 3) {
      final p = o + x * 4;
      if ((rgba[p] - rgba[o]).abs() > 6 || (rgba[p + 1] - rgba[o + 1]).abs() > 6 || (rgba[p + 2] - rgba[o + 2]).abs() > 6) return false;
    }
    return true;
  }
  final cuts = <int>[0];
  while (height - cuts.last > perPage) {
    var y = cuts.last + perPage;
    final stop = cuts.last + (perPage * 0.6).round();
    while (y > stop && !plain(y)) { y--; }
    cuts.add(y > stop ? y : cuts.last + perPage);
  }
  cuts.add(height);
  return cuts;
}

/// One or more A4 pages holding the picture at full width.
Uint8List imagePdf(Uint8List rgba, int width, int height, {String title = 'DayScore'}) {
  final drawW = _pageW - 2 * _margin, scale = drawW / width;
  final perPage = ((_pageH - 2 * _margin) / scale).floor();
  final cuts = pageCuts(rgba, width, height, perPage);
  final out = BytesBuilder();
  final offsets = <int>[];
  void put(String s) => out.add(latin1.encode(s));
  void obj(int n, void Function() body) { offsets.add(out.length); put('$n 0 obj\n'); body(); put('\nendobj\n'); }
  final pages = cuts.length - 1;
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put('<< /Type /Pages /Count $pages /Kids [${[for (var i = 0; i < pages; i++) '${3 + i * 3} 0 R'].join(' ')}] >>'));
  for (var i = 0; i < pages; i++) {
    final from = cuts[i], rows = cuts[i + 1] - from;
    final rgb = Uint8List(rows * width * 3);
    for (var p = 0, q = from * width * 4; p < rgb.length; p += 3, q += 4) { rgb[p] = rgba[q]; rgb[p + 1] = rgba[q + 1]; rgb[p + 2] = rgba[q + 2]; }
    final data = kIsWeb ? rgb : Uint8List.fromList(ZLibCodec().encode(rgb));
    final h = rows * scale;
    final content = 'q $drawW 0 0 ${h.toStringAsFixed(2)} $_margin ${(_pageH - _margin - h).toStringAsFixed(2)} cm /Im0 Do Q';
    final page = 3 + i * 3;
    obj(page, () => put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 $_pageW $_pageH] /Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>'));
    obj(page + 1, () {
      put('<< /Type /XObject /Subtype /Image /Width $width /Height $rows /ColorSpace /DeviceRGB /BitsPerComponent 8${kIsWeb ? '' : ' /Filter /FlateDecode'} /Length ${data.length} >>\nstream\n');
      out.add(data);
      put('\nendstream');
    });
    obj(page + 2, () => put('<< /Length ${content.length} >>\nstream\n$content\nendstream'));
  }
  final info = 3 + pages * 3;
  obj(info, () => put('<< /Title (${title.replaceAll(RegExp(r'[^\x20-\x7E]|[()\\]'), '')}) /Producer (DayScore) >>'));
  final xref = out.length;
  put('xref\n0 ${info + 1}\n0000000000 65535 f \n');
  // Objects were written in number order except that every page's three objects follow each other, which is number order too.
  for (final o in offsets) { put('${o.toString().padLeft(10, '0')} 00000 n \n'); }
  put('trailer\n<< /Size ${info + 1} /Root 1 0 R /Info $info 0 R >>\nstartxref\n$xref\n%%EOF\n');
  return out.toBytes();
}

Future<ui.Image?> _capture(GlobalKey key, double pixelRatio) async {
  final b = key.currentContext?.findRenderObject() as RenderRepaintBoundary?;
  return b?.toImage(pixelRatio: pixelRatio);
}

/// Shares the widget under `key` as an A4 PDF (print, save or send from the phone's share sheet).
Future<void> sharePdf(GlobalKey key, String fileName, {String? text}) async {
  final img = await _capture(key, 2.5);
  if (img == null) return;
  final raw = (await img.toByteData(format: ui.ImageByteFormat.rawRgba))!.buffer.asUint8List();
  final bytes = imagePdf(raw, img.width, img.height, title: fileName);
  await SharePlus.instance.share(ShareParams(files: [XFile.fromData(bytes, mimeType: 'application/pdf', name: '$fileName.pdf')], fileNameOverrides: ['$fileName.pdf'], text: text));
}

/// Shares the widget under `key` as a picture.
Future<void> sharePicture(GlobalKey key, String fileName, {String? text}) async {
  final img = await _capture(key, 2.5);
  if (img == null) return;
  final bytes = (await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
  await SharePlus.instance.share(ShareParams(files: [XFile.fromData(bytes, mimeType: 'image/png', name: '$fileName.png')], fileNameOverrides: ['$fileName.png'], text: text));
}
