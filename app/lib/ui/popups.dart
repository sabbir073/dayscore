// Figma page 02, dialogs P07–P11: notifications off, leave without saving, app update, sign in again, camera permission.
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';

import 'kit.dart';

/// P07: reminders are on in the app but the phone blocks notifications.
Future<void> notificationsOffDialog(BuildContext context) async {
  final go = await showDialog<bool>(context: context, builder: (c) => AppDialog(
    icon: LucideIcons.bell, title: t('Reminders are off', 'রিমাইন্ডার বন্ধ আছে'),
    body: t('Turn on notifications so we can remind you of prayers, water and tasks on time.', 'নামাজ, পানি আর কাজের সময় মনে করাতে নোটিফিকেশন চালু করুন।'),
    actions: [Btn(t('Go to settings', 'সেটিংসে যান'), onTap: () => Navigator.pop(c, true)), Btn(t('Later', 'পরে'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]));
  if (go == true) await openAppSettings();
}

/// Checks the phone's notification permission and shows P07 when it is blocked. Returns whether notifications are allowed.
Future<bool> ensureNotifications(BuildContext context) async {
  var s = await Permission.notification.status;
  if (s.isDenied) s = await Permission.notification.request();
  if (s.isGranted || s.isLimited || s.isProvisional) return true;
  if (context.mounted) await notificationsOffDialog(context);
  return false;
}

/// P08: the person leaves a form with changes. Returns true when it is fine to leave.
Future<bool> leaveWithoutSaving(BuildContext context, {Future<bool> Function()? save}) async {
  final r = await showDialog<String>(context: context, builder: (c) => AppDialog(
    icon: LucideIcons.triangleAlert, title: t('Changes not saved', 'পরিবর্তন সেভ হয়নি'),
    body: t('If you leave now, what you wrote will be lost.', 'এখন বের হলে লেখা কাজটি হারিয়ে যাবে।'),
    actions: [
      if (save != null) Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, 'save')),
      Btn(t('Leave without saving', 'সেভ না করে বের হন'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, 'leave')),
    ]));
  if (r == 'save' && save != null) return save();
  return r == 'leave';
}

int _ver(String v) {
  final p = v.split('+').first.split('.').map((x) => int.tryParse(x) ?? 0).toList();
  while (p.length < 3) { p.add(0); }
  return p[0] * 1000000 + p[1] * 1000 + p[2];
}

bool _askedUpdate = false;

/// P09: admin sets AppConfig 'app.version' {latest, min, url}. Newer than this build shows the update dialog once per launch;
/// older than `min` cannot be skipped.
Future<void> checkAppUpdate(BuildContext context, Map? config) async {
  final v = config?['app.version'];
  if (_askedUpdate || v is! Map || v['latest'] == null) return;
  if (_ver('${v['latest']}') <= _ver(appVersion)) return;
  _askedUpdate = true;
  final must = v['min'] != null && _ver('${v['min']}') > _ver(appVersion);
  final url = '${v['url'] ?? 'https://play.google.com/store/apps/details?id=app.dayscore'}';
  final go = await showDialog<bool>(context: context, barrierDismissible: !must, builder: (c) => PopScope(canPop: !must, child: AppDialog(
    icon: LucideIcons.download, title: t('A new update is here', 'নতুন আপডেট এসেছে'),
    body: '${lx(v['note']).isEmpty ? t('New features and faster.', 'নতুন ফিচার আর আরও দ্রুত অ্যাপ।') : lx(v['note'])} ${t('It takes about a minute.', 'আপডেট হতে ১ মিনিট লাগবে।')}',
    actions: [Btn(t('Update', 'আপডেট করুন'), onTap: () => Navigator.pop(c, true)), if (!must) Btn(t('Later', 'পরে'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]))); 
  if (go == true) await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
}

/// P10: the session ended (signed in elsewhere long ago or the password changed).
Future<void> signInAgainDialog(BuildContext context) => showDialog<void>(context: context, builder: (c) => AppDialog(
      icon: LucideIcons.lock, title: t('Please sign in again for safety', 'নিরাপত্তার জন্য আবার লগইন করুন'),
      body: t('You have not opened the app for a while. Sign in again with your phone or email; it takes a minute.', 'অনেকদিন পর অ্যাপ খুলেছেন। ফোন নম্বর বা ইমেইল দিয়ে এক মিনিটেই ঢুকে যাবেন।'),
      actions: [Btn(t('Sign in', 'লগইন করুন'), onTap: () => Navigator.pop(c))]));

/// P11: the camera (or photos) permission is blocked.
Future<void> cameraDeniedDialog(BuildContext context) async {
  final go = await showDialog<bool>(context: context, builder: (c) => AppDialog(
    icon: LucideIcons.camera, title: t('Camera permission needed', 'ক্যামেরার অনুমতি দরকার'),
    body: t('To take a photo and post it, allow the camera.', 'ছবি তুলে পোস্ট করতে ক্যামেরা ব্যবহারের অনুমতি দিন।'),
    actions: [Btn(t('Allow', 'অনুমতি দিন'), onTap: () => Navigator.pop(c, true)), Btn(t('Not now', 'এখন না'), kind: BtnKind.secondary, onTap: () => Navigator.pop(c, false))]));
  if (go == true) await openAppSettings();
}

/// Picks or takes a photo; a blocked camera or photo library shows P11 instead of failing silently.
Future<XFile?> pickPhoto(BuildContext context, ImageSource source, {double size = 1280, int quality = 70}) async {
  try {
    return await ImagePicker().pickImage(source: source, maxWidth: size, maxHeight: size, imageQuality: quality);
  } on PlatformException catch (e) {
    if (context.mounted && (e.code.contains('denied') || e.code.contains('access'))) await cameraDeniedDialog(context);
    return null;
  }
}
