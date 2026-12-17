import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, messageShape, newer, topFrame } from './api-crash';

test('same bug with other data is one crash group', () => {
  const s = '#0      _Map.[] (dart:core)\n#1      HomeCard.build (package:dayscore/screens/home.dart:120:14)\n#2      StatelessElement.build';
  assert.equal(topFrame(s), 'HomeCard.build (package:dayscore/screens/home.dart');
  assert.equal(messageShape("Null check at index 12 for 'abc'"), 'Null check at index # for "…"');
  assert.equal(fingerprint('FLUTTER', "RangeError: index 3 of 'x'", s), fingerprint('FLUTTER', "RangeError: index 9 of 'y'", s.replace(':120:14', ':121:2')));
  assert.notEqual(fingerprint('FLUTTER', 'RangeError: a', s), fingerprint('FLUTTER', 'TypeError: a', s));
});

test('a fixed crash opens again only in a newer version', () => {
  assert.equal(newer('1.4.5+10', '1.4.4+9'), true);
  assert.equal(newer('1.4.4', '1.4.4'), false);
  assert.equal(newer('1.4.10', '1.4.9'), true);
});
