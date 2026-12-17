#!/usr/bin/env python3
# Part L.2 "admin:coverage" string check: every text a person reads in the app must go through t('English', 'বাংলা'),
# so it has a Bangla form and an admin can change or translate it (UiLocale). A plain quoted string handed straight
# to a text widget is reported.
#
#   python3 tools/lint-strings.py <repo root>            report, exit 1 when a string is not in the baseline
#   python3 tools/lint-strings.py <repo root> --update   rewrite tools/strings-baseline.json (after a review)
#
# The baseline lists strings that were accepted on purpose (brand names, units, phone makers). New ones fail.
import glob, json, os, re, sys

root = sys.argv[1] if len(sys.argv) > 1 else '.'
update = '--update' in sys.argv
WIDGETS = r"(?:Tx|Text|Btn|RowTile|SetRow|Sec|Pill|Field|Empty|NoteCard|Group|SheetHeader)"
STR = r"'((?:[^'\\$]|\\.)*)'"
pats = [
    re.compile(r"\b" + WIDGETS + r"\(\s*" + STR),
    re.compile(r"\btoast\(\s*\w+\s*,\s*" + STR),
    re.compile(r"\b(?:title|sub|hint|hintText|label|labelText|tooltip|semanticLabel|trailText|helperText|errorText)\s*:\s*" + STR),
]
LETTERS = re.compile(r"[A-Za-zঀ-৿]{2,}")
# Things that are the same in every language.
SAME = re.compile(r"^(?:DayScore|PDF \(A4\)|kcal|km|kg|cm|ml|mmol|bpm|AM|PM|OK|Hb|BMI|Wi-Fi|bKash|Nagad|Rocket|Google|Apple|SMS|PIN|QR|CSV|PDF|[A-Z]{1,4}\d*|https?://\S+|[\w.+-]+@[\w.-]+|\+?[\d\s-]+)$")

found = {}
for f in sorted(glob.glob(os.path.join(root, 'app/lib/**/*.dart'), recursive=True)):
    rel = os.path.relpath(f, root)
    for no, line in enumerate(open(f, encoding='utf8'), 1):
        if line.lstrip().startswith('//'): continue
        for p in pats:
            for m in p.finditer(line):
                s = m.group(1).strip()
                if not LETTERS.search(s) or SAME.match(s): continue
                found.setdefault(f'{rel}::{s}', no)

base_path = os.path.join(root, 'tools/strings-baseline.json')
if update:
    json.dump(sorted(found), open(base_path, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(f'baseline written: {len(found)} accepted strings')
    sys.exit(0)
base = set(json.load(open(base_path, encoding='utf8'))) if os.path.exists(base_path) else set()
new = {k: v for k, v in found.items() if k not in base}
for k, no in sorted(new.items()):
    f, s = k.split('::', 1)
    print(f'{f}:{no}: text without t(): {s!r}')
print(f'{len(found)} plain strings, {len(found) - len(new)} accepted, {len(new)} new')
sys.exit(1 if new else 0)
