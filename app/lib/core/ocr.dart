// M49: reads the printed words on a photo on the phone itself (no upload). Not available in a browser.
import 'package:flutter/foundation.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

/// The printed text of the photo at [path], line by line; empty when nothing could be read or the device cannot read.
Future<String> readPrintedText(String path) async {
  if (kIsWeb || !(defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS)) return '';
  final r = TextRecognizer(script: TextRecognitionScript.latin);
  try {
    final out = await r.processImage(InputImage.fromFilePath(path));
    return out.blocks.expand((b) => b.lines).map((l) => l.text.trim()).where((l) => l.isNotEmpty).take(40).join('\n');
  } catch (_) {
    return '';
  } finally {
    await r.close();
  }
}
