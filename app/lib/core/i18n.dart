/// Bangla-first texts. Every string in the app is written as a pair: `t('English', 'বাংলা')`.
/// Texts that come from the server arrive as `{en, bn}` maps and go through [lx].
class Lang {
  static String code = 'bn';
  static bool get bn => code == 'bn';
  /// Admin-managed interface languages (Phase 3 M36): English UI text -> translation. Missing strings stay English.
  static Map<String, String> dict = const {};
  /// Languages with their own fonts and taller lines (Devanagari, Nastaliq).
  static bool get other => code != 'bn' && code != 'en';
  static List<(RegExp, String, bool)> _tpl = const [];
  static final Map<String, String> _memo = {};

  /// Loads a language. Keys with {} are templates for texts built with numbers or names ("{} of {} done");
  /// their translations place the values with {1}, {2}, ...
  static void load(Map<String, String> d) {
    dict = d;
    _memo.clear();
    _tpl = [
      for (final e in d.entries)
        if (e.key.contains('{}'))
          (RegExp('^${e.key.split('{}').map(RegExp.escape).join('(.+?)')}\$', dotAll: true), e.value,
              e.key.replaceAll('{}', '').replaceAll(RegExp(r'[^A-Za-z]'), '').length < 8),
    ]..sort((a, b) => b.$1.pattern.length.compareTo(a.$1.pattern.length));
  }

  static String fill(String en) {
    final hit = _memo[en];
    if (hit != null) return hit;
    var out = en;
    for (final (re, tr, needDigits) in _tpl) {
      final m = re.firstMatch(en);
      if (m == null) continue;
      // short templates like "{} of {}" only match values with numbers, so "Rest of day" is never touched
      if (needDigits && [for (var i = 1; i <= m.groupCount; i++) m.group(i)!].any((g) => !RegExp(r'\d').hasMatch(g))) continue;
      out = tr.replaceAllMapped(RegExp(r'\{(\d)\}'), (x) { final i = int.parse(x[1]!); return i <= m.groupCount ? m.group(i)! : ''; });
      break;
    }
    if (_memo.length > 5000) _memo.clear();
    return _memo[en] = out;
  }
}

String t(String en, String bn) => Lang.bn ? bn : Lang.dict.isEmpty ? _one(en) : (Lang.dict[en] ?? Lang.fill(en));

/// English counts of one read "1 day", not "1 days" (Bangla has no plural, so only English needs this).
final _oneRe = RegExp(r'(^|[^\d.,])1 (day|hour|minute|month|week|year|item|time|member|glass|page|task|ayah|step|book|session|reminder|bill|surah|point|night|people)(s|es)?\b');
String _one(String s) => !s.contains('1 ') ? s : s.replaceAllMapped(_oneRe, (m) => m[3] == null && m[2] != 'people' ? m[0]! : '${m[1]}1 ${switch (m[2]) { 'people' => 'person', final w => w }}');

/// Picks the right language from a server text. Accepts a plain string too.
String lx(dynamic v) {
  if (v == null) return '';
  if (v is String) return v;
  if (v is Map) return (v[Lang.code] ?? v['en'] ?? v['bn'] ?? '').toString();
  return v.toString();
}

const _bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/// Shows digits in Bangla when the app is in Bangla.
String n(Object? v) {
  final s = '$v';
  if (!Lang.bn) return s;
  return s.replaceAllMapped(RegExp(r'\d'), (m) => _bnDigits[int.parse(m[0]!)]);
}

String _group(num v) {
  final neg = v < 0;
  var s = v.abs().round().toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(',');
    b.write(s[i]);
  }
  return '${neg ? '-' : ''}$b';
}

num num0(dynamic v) => v is num ? v : num.tryParse('$v') ?? 0;

/// Money in taka, e.g. `৳ 18,450`.
String taka(dynamic v) => '৳ ${n(_group(num0(v)))}';

const _monthsEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const _monthsBn = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const _daysEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _daysBn = ['সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার', 'রবিবার'];
const _dayShortBn = ['সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি', 'রবি'];

DateTime? parseDay(dynamic v) => v == null ? null : DateTime.tryParse('$v'.length >= 10 ? '$v'.substring(0, 10) : '$v');
String ymd(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
String monthName(int m) => (Lang.bn ? _monthsBn : _monthsEn)[m - 1];
String dayName(DateTime d) => (Lang.bn ? _daysBn : _daysEn)[d.weekday - 1];
String dayShort(DateTime d) => Lang.bn ? _dayShortBn[d.weekday - 1] : _daysEn[d.weekday - 1].substring(0, 3);

/// "Tuesday, 1 December"
String longDate(DateTime d) => '${dayName(d)}, ${n(d.day)} ${monthName(d.month)}';

/// "1 Dec" style short date.
String shortDate(DateTime d) => '${n(d.day)} ${Lang.bn ? monthName(d.month) : monthName(d.month).substring(0, 3)}';

/// Friendly day: Today, Yesterday, Tomorrow or a short date.
String relDay(DateTime d, [DateTime? now]) {
  final a = now ?? DateTime.now();
  final diff = DateTime(d.year, d.month, d.day).difference(DateTime(a.year, a.month, a.day)).inDays;
  if (diff == 0) return t('Today', 'আজ');
  if (diff == -1) return t('Yesterday', 'গতকাল');
  if (diff == 1) return t('Tomorrow', 'আগামীকাল');
  return shortDate(d);
}

/// "05:05" to "5:05 AM".
String clock(dynamic hm) {
  if (hm == null || '$hm'.length < 4) return '';
  final p = '$hm'.split(':');
  final h = int.tryParse(p[0]) ?? 0, m = int.tryParse(p[1]) ?? 0;
  final h12 = h % 12 == 0 ? 12 : h % 12;
  return '${n(h12)}:${n(m.toString().padLeft(2, '0'))} ${h < 12 ? 'AM' : 'PM'}';
}

String clockOf(DateTime d) => clock('${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}');

String catName(String? c) => switch (c) {
      'FAITH' => t('Faith', 'ধর্ম'), 'HEALTH' => t('Health', 'স্বাস্থ্য'), 'FITNESS' => t('Fitness', 'ব্যায়াম'), 'FOOD' => t('Food', 'খাবার'),
      'STUDY' => t('Study', 'পড়াশোনা'), 'FINANCE' || 'MONEY' => t('Money', 'হিসাব'), 'FAMILY' => t('Family', 'পরিবার'), 'MIND' => t('Mind', 'মন'),
      'WORK' => t('Work', 'কাজ'), 'SLEEP' => t('Sleep', 'ঘুম'), 'PHONE' => t('Phone time', 'ফোন ব্যবহার'), _ => t('Personal', 'ব্যক্তিগত'),
    };
