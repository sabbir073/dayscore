import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_tts/flutter_tts.dart';
import 'package:image_picker/image_picker.dart';
import 'package:just_audio/just_audio.dart';
import 'package:record/record.dart';

import 'kit.dart';

// Phase 3 M38 media: photo proof for a task, a 10-second voice praise, playback of private bytes, and a Bangla voice.

/// Takes (or picks) a small photo and uploads it as private proof. Returns the file id, or null.
Future<String?> photoProof(BuildContext context, WidgetRef ref, String uploadPath, {Map<String, dynamic>? extra, String? title, String? note}) async {
  final src = await sheet<ImageSource>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(title ?? t('Show it with a photo', 'ছবি দিয়ে দেখাও'), (ty) => ty.titleM), gap4,
        Tx(note ?? t('Only your parents see it, and it is deleted after 7 days.', 'শুধু আব্বু-আম্মু দেখবেন, ৭ দিন পর মুছে যাবে।'), (ty) => ty.caption, color: c.ds.text2), gap16,
        Btn(t('Take a photo', 'ছবি তোলো'), icon: LucideIcons.camera, onTap: () => Navigator.pop(c, ImageSource.camera)), gap8,
        Btn(t('Pick from gallery', 'গ্যালারি থেকে'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: () => Navigator.pop(c, ImageSource.gallery)),
      ]));
  if (src == null) return null;
  final f = await ImagePicker().pickImage(source: src, maxWidth: 1024, maxHeight: 1024, imageQuality: 60);
  if (f == null) return null;
  final bytes = await f.readAsBytes();
  final mime = f.mimeType ?? (f.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  final r = await ref.api.post(uploadPath, {'kind': 'PHOTO', 'mime': mime, 'data': base64Encode(bytes), ...?extra}) as Map;
  return (r['id'] ?? (r['photo'] as Map?)?['id']) as String?;
}

// ignore_for_file: experimental_member_use

/// Plays private audio bytes (voice praise) without writing a file.
class BytesSource extends StreamAudioSource {
  BytesSource(this.bytes, this.type);
  final Uint8List bytes;
  final String type;
  @override
  Future<StreamAudioResponse> request([int? start, int? end]) async {
    start ??= 0;
    end ??= bytes.length;
    return StreamAudioResponse(sourceLength: bytes.length, contentLength: end - start, offset: start, stream: Stream.value(bytes.sublist(start, end)), contentType: type);
  }
}

final _player = AudioPlayer();
Future<void> playBytes(Uint8List bytes, String type) async {
  await _player.stop();
  await _player.setAudioSource(BytesSource(bytes, type));
  await _player.play();
}

/// WAV header around 16-bit mono PCM, so any phone can play it back.
Uint8List _wav(List<int> pcm, int rate) {
  final b = BytesBuilder();
  void s(String x) => b.add(ascii.encode(x));
  void u32(int v) => b.add(Uint8List(4)..buffer.asByteData().setUint32(0, v, Endian.little));
  void u16(int v) => b.add(Uint8List(2)..buffer.asByteData().setUint16(0, v, Endian.little));
  s('RIFF'); u32(36 + pcm.length); s('WAVE'); s('fmt '); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16); s('data'); u32(pcm.length);
  b.add(pcm);
  return b.toBytes();
}

/// Records up to 10 seconds and uploads it. Returns the file id, or null.
Future<String?> recordPraise(BuildContext context, WidgetRef ref) async {
  final rec = AudioRecorder();
  if (!await rec.hasPermission()) {
    if (context.mounted) toast(context, t('Allow the microphone to record a voice praise.', 'ভয়েস শাবাশের জন্য মাইক্রোফোনের অনুমতি দিন।'));
    return null;
  }
  const rate = 16000;
  final pcm = <int>[];
  Uint8List? done;
  final id = await sheet<String>(context, (c) => _Recorder(rec: rec, rate: rate, onChunk: pcm.addAll, onStop: () => done = _wav(pcm, rate), upload: () async {
        if (done == null) return null;
        final r = await ref.api.post('/parent/blob', {'kind': 'VOICE', 'mime': 'audio/wav', 'data': base64Encode(done!)}) as Map;
        return r['id'] as String?;
      }, preview: () => done == null ? null : playBytes(done!, 'audio/wav')));
  await rec.dispose();
  return id;
}

class _Recorder extends StatefulWidget {
  const _Recorder({required this.rec, required this.rate, required this.onChunk, required this.onStop, required this.upload, required this.preview});
  final AudioRecorder rec;
  final int rate;
  final void Function(List<int>) onChunk;
  final VoidCallback onStop;
  final Future<String?> Function() upload;
  final Future<void>? Function() preview;
  @override
  State<_Recorder> createState() => _RecorderState();
}

class _RecorderState extends State<_Recorder> {
  var secs = 0;
  var on = false, has = false, busy = false;
  Timer? timer;
  StreamSubscription<Uint8List>? sub;

  Future<void> start() async {
    final st = await widget.rec.startStream(RecordConfig(encoder: AudioEncoder.pcm16bits, sampleRate: widget.rate, numChannels: 1));
    sub = st.listen(widget.onChunk);
    setState(() { on = true; secs = 0; });
    timer = Timer.periodic(const Duration(seconds: 1), (_) { setState(() => secs++); if (secs >= 10) stop(); });
  }

  Future<void> stop() async {
    timer?.cancel();
    await widget.rec.stop();
    await sub?.cancel();
    widget.onStop();
    if (mounted) setState(() { on = false; has = true; });
  }

  @override
  void dispose() { timer?.cancel(); sub?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      gap16, Tx(t('Voice shabash (10 seconds)', 'ভয়েস শাবাশ (১০ সেকেন্ড)'), (ty) => ty.titleM), gap16,
      Center(child: GestureDetector(onTap: on ? stop : (has ? null : start), child: Container(width: 96, height: 96, decoration: BoxDecoration(color: on ? Ds.danger : ds.primary, shape: BoxShape.circle),
          child: Icon(on ? LucideIcons.square : LucideIcons.mic, color: Colors.white, size: 40)))),
      gap12, Tx(on ? t('Recording… ${10 - secs}', 'রেকর্ড হচ্ছে… ${n(10 - secs)}') : has ? t('Ready to send', 'পাঠানোর জন্য তৈরি') : t('Tap to start', 'শুরু করতে চাপুন'), (ty) => ty.bodyL, align: TextAlign.center),
      gap16,
      if (has) ...[
        Btn(t('Listen', 'শুনুন'), kind: BtnKind.secondary, icon: LucideIcons.play, onTap: () => widget.preview()), gap8,
        Btn(t('Send', 'পাঠান'), icon: LucideIcons.send, busy: busy, onTap: () async {
          setState(() => busy = true);
          try {
            final id = await widget.upload();
            if (context.mounted) Navigator.pop(context, id);
          } on ApiError catch (e) {
            if (context.mounted) toast(context, e.message);
            setState(() => busy = false);
          }
        }),
      ],
    ]);
  }
}

/// The phone's own voice, in Bangla when the phone has it (Kid Mode instructions and cheers).
class KidVoice {
  final tts = FlutterTts();
  bool bn = false, ready = false;
  Future<void> init() async {
    if (ready) return;
    ready = true;
    try {
      if (Lang.bn) bn = (await tts.isLanguageAvailable('bn-BD')) == true || (await tts.isLanguageAvailable('bn-IN')) == true;
      await tts.setLanguage(bn ? 'bn-BD' : 'en-US');
      await tts.setSpeechRate(0.45);
      await tts.setPitch(1.1);
    } catch (_) {}
  }
  Future<void> say(dynamic line) async {
    if (line == null) return;
    await init();
    final m = line is Map ? line : {'en': '$line', 'bn': '$line'};
    try { await tts.stop(); await tts.speak('${bn ? m['bn'] : m['en']}'); } catch (_) {}
  }
  void stop() { try { tts.stop(); } catch (_) {} }
}
