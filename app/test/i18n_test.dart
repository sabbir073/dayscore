import 'package:flutter_test/flutter_test.dart';
import 'package:dayscore/core/i18n.dart';

void main() {
  test('admin languages: exact strings, templates with numbers and names, and no false matches', () {
    Lang.code = 'hi';
    Lang.load({'Save': 'सेव करें', '{} of {} done': '{2} में से {1} पूरे', 'A good week, {}': 'एक अच्छा हफ़्ता, {1}', '{} of {}': '{2} में से {1}'});
    expect(t('Save', 'সেভ'), 'सेव करें');
    expect(t('4 of 13 done', '৪/১৩'), '13 में से 4 पूरे');
    expect(t('A good week, Rafi', ''), 'एक अच्छा हफ़्ता, Rafi');
    expect(t('Rest of day', ''), 'Rest of day');
    expect(t('Not translated', ''), 'Not translated');
    Lang.code = 'bn';
    expect(t('Save', 'সেভ'), 'সেভ');
  });
}
