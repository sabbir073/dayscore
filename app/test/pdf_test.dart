import 'dart:convert';
import 'dart:typed_data';

import 'package:dayscore/ui/pdf.dart';
import 'package:flutter_test/flutter_test.dart';

Uint8List picture(int w, int h, bool Function(int y) ink) {
  final b = Uint8List(w * h * 4)..fillRange(0, w * h * 4, 255);
  for (var y = 0; y < h; y++) {
    if (!ink(y)) continue;
    for (var x = 10; x < w - 10; x++) { final p = (y * w + x) * 4; b[p] = 0; b[p + 1] = 0; b[p + 2] = 0; }
  }
  return b;
}

void main() {
  test('pages are cut on a plain row, never through a line of text', () {
    // "Text" on rows 90..109 of every 120: a cut at 500 would slice the block 450..469? no: block rows are 90-109, 210-229, 330-349, 450-469, 570-589.
    final img = picture(40, 1000, (y) => y % 120 >= 90 && y % 120 < 110);
    final cuts = pageCuts(img, 40, 1000, 460);
    expect(cuts.first, 0);
    expect(cuts.last, 1000);
    for (final c in cuts.skip(1).take(cuts.length - 2)) { expect(c % 120 >= 90 && c % 120 < 110, isFalse, reason: 'cut $c is inside text'); }
    for (var i = 1; i < cuts.length; i++) { expect(cuts[i] - cuts[i - 1] <= 460, isTrue); }
  });

  test('the PDF has one page object per cut and a valid cross-reference table', () {
    final img = picture(40, 1000, (y) => y % 120 >= 90 && y % 120 < 110);
    final pdf = imagePdf(img, 40, 1000);
    final text = latin1.decode(pdf);
    expect(text.startsWith('%PDF-1.4'), isTrue);
    expect(text.trimRight().endsWith('%%EOF'), isTrue);
    expect(RegExp(r'/Type /Page ').allMatches(text).length, greaterThan(1));
    // Every offset in the table points at "<n> 0 obj".
    final start = int.parse(RegExp(r'startxref\n(\d+)').firstMatch(text)!.group(1)!);
    final rows = RegExp(r'(\d{10}) 00000 n ').allMatches(text.substring(start)).map((m) => int.parse(m.group(1)!)).toList();
    for (final (i, o) in rows.indexed) { expect(text.substring(o).startsWith('${i + 1} 0 obj'), isTrue, reason: 'object ${i + 1}'); }
  });
}
