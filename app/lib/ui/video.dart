import 'package:video_player/video_player.dart';

import 'kit.dart';

// Phase 3 M35: activity videos. A short loop plays silently on repeat; a longer (HLS) video shows play/pause.

String videoUrl(String u) => u.startsWith('http') ? u : '$apiBase$u';

class ActivityVideo extends StatefulWidget {
  const ActivityVideo(this.video, {super.key, this.height = 220, this.playing = true});
  final Map video;
  final double height;
  final bool playing;
  @override
  State<ActivityVideo> createState() => _ActivityVideoState();
}

class _ActivityVideoState extends State<ActivityVideo> {
  late final VideoPlayerController c = VideoPlayerController.networkUrl(Uri.parse(videoUrl('${widget.video['url']}')),
      formatHint: '${widget.video['url']}'.contains('.m3u8') ? VideoFormat.hls : null, videoPlayerOptions: VideoPlayerOptions(mixWithOthers: true));
  bool get loop => widget.video['kind'] == 'LOOP';
  bool failed = false;

  @override
  void initState() {
    super.initState();
    c.initialize().then((_) async {
      if (!mounted) return;
      if (loop) { await c.setLooping(true); await c.setVolume(0); }
      // reduced motion: the loop waits for a tap instead of playing by itself
      if (widget.playing && loop && !MediaQuery.of(context).disableAnimations) await c.play();
      setState(() {});
    }).catchError((_) { if (mounted) setState(() => failed = true); });
  }

  @override
  void didUpdateWidget(ActivityVideo old) {
    super.didUpdateWidget(old);
    if (loop && c.value.isInitialized) widget.playing && !MediaQuery.of(context).disableAnimations ? c.play() : c.pause();
  }

  @override
  void dispose() { c.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    if (failed) return SizedBox(height: widget.height, child: Center(child: Icon(LucideIcons.videoOff, color: ds.icon)));
    if (!c.value.isInitialized) return SizedBox(height: widget.height, child: Center(child: CircularProgressIndicator(strokeWidth: 2.5, color: ds.accent)));
    return ClipRRect(borderRadius: BorderRadius.circular(20), child: Container(height: widget.height, color: Colors.black, child: Stack(alignment: Alignment.center, children: [
      Center(child: AspectRatio(aspectRatio: c.value.aspectRatio, child: VideoPlayer(c))),
      if (!loop || MediaQuery.of(context).disableAnimations) ValueListenableBuilder(valueListenable: c, builder: (_, v, _) => Material(color: Colors.black38, shape: const CircleBorder(), child: IconButton(
        tooltip: v.isPlaying ? t('Pause', 'বিরতি') : t('Play', 'চালু'), iconSize: 36, color: Colors.white,
        icon: Icon(v.isPlaying ? LucideIcons.pause : LucideIcons.play), onPressed: () => v.isPlaying ? c.pause() : c.play()))),
    ])));
  }
}
