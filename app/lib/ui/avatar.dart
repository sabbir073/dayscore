import 'package:cached_network_image/cached_network_image.dart';
import 'package:image_picker/image_picker.dart';

import 'kit.dart';
import 'popups.dart';

/// Full address of a user's picture: a Google picture is used as is, our own uploads live under /media/a/.
String? avatarSrc(Object? url) {
  final s = '${url ?? ''}';
  if (s.isEmpty || s == 'null') return null;
  if (s.startsWith('http')) return s;
  return '$apiBase${s.startsWith('/') ? s : '/$s'}';
}

/// Round profile picture, or the first letter of the name when there is none.
class ProfilePic extends StatelessWidget {
  const ProfilePic({super.key, required this.url, required this.name, this.size = 64, this.edit = false});
  final Object? url;
  final String name;
  final double size;
  final bool edit;
  @override
  Widget build(BuildContext context) {
    final ds = context.ds;
    final src = avatarSrc(url);
    final letter = Container(width: size, height: size, alignment: Alignment.center, decoration: BoxDecoration(color: ds.primarySoft, shape: BoxShape.circle),
        child: Tx(name.trim().isEmpty ? '?' : name.trim().characters.first.toUpperCase(), (ty) => size > 80 ? ty.display : ty.titleL, color: ds.brand));
    final pic = src == null
        ? letter
        : ClipOval(child: CachedNetworkImage(imageUrl: src, width: size, height: size, fit: BoxFit.cover, memCacheWidth: (size * 3).round(),
            placeholder: (_, _) => letter, errorWidget: (_, _, _) => letter));
    if (!edit) return pic;
    return Stack(clipBehavior: Clip.none, children: [
      pic,
      Positioned(right: -2, bottom: -2, child: Container(width: size * .34, height: size * .34, alignment: Alignment.center,
          decoration: BoxDecoration(color: ds.primary, shape: BoxShape.circle, border: Border.all(color: ds.surface, width: 2)),
          child: Icon(LucideIcons.camera, size: size * .17, color: Colors.white))),
    ]);
  }
}

/// Lets the person take or pick a new profile picture (or remove it) and uploads it. Returns true when it changed.
Future<bool> changeAvatar(BuildContext context, WidgetRef ref) async {
  final has = avatarSrc(ref.read(authProvider).user?['avatarUrl']) != null;
  final src = await sheet<String>(context, (c) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        gap16, Tx(t('Profile picture', 'প্রোফাইল ছবি'), (ty) => ty.titleM), gap16,
        Btn(t('Take a photo', 'ছবি তুলুন'), icon: LucideIcons.camera, onTap: () => Navigator.pop(c, 'camera')), gap8,
        Btn(t('Pick from gallery', 'গ্যালারি থেকে'), kind: BtnKind.secondary, icon: LucideIcons.image, onTap: () => Navigator.pop(c, 'gallery')),
        if (has) ...[gap8, Btn(t('Remove picture', 'ছবি সরান'), kind: BtnKind.soft, icon: LucideIcons.trash2, onTap: () => Navigator.pop(c, 'remove'))],
      ]));
  if (src == null || !context.mounted) return false;
  if (src == 'remove') {
    final ok = await attempt(context, () => ref.api.delete('/me/avatar'));
    if (ok) await ref.read(authProvider.notifier).refreshMe();
    return ok;
  }
  final f = await pickPhoto(context, src == 'camera' ? ImageSource.camera : ImageSource.gallery, size: 800, quality: 80);
  if (f == null || !context.mounted) return false;
  final bytes = await f.readAsBytes();
  final name = f.name.toLowerCase();
  final mime = f.mimeType ?? (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  if (!context.mounted) return false;
  final ok = await attempt(context, () => ref.api.postBytes('/me/avatar', bytes, mime));
  if (ok) {
    await ref.read(authProvider.notifier).refreshMe();
    if (context.mounted) toast(context, t('Picture saved.', 'ছবি সেভ হয়েছে।'));
  }
  return ok;
}
