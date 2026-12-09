# Extracts every t('English', 'বাংলা') pair from the Flutter app into server/data/i18n/keys.json.
# Interpolated strings become templates: each $name or ${expr} is written as {} (translations use {1}, {2}, ...).
# Each key lists every screen (file) that uses it.
import re, glob, json, os, sys
root = sys.argv[1]
pat = re.compile(r"\bt\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*\)")
interp = re.compile(r"\$\{(?:[^{}]|\{[^{}]*\})*\}|\$[A-Za-z_][A-Za-z0-9_]*")
un = lambda x: x.replace("\\n", "\n").replace("\\'", "'").replace("\\\\", "\\")
seen = {}
for f in sorted(glob.glob(os.path.join(root, 'app/lib/**/*.dart'), recursive=True)):
    screen = os.path.splitext(os.path.basename(f))[0]
    for m in pat.finditer(open(f, encoding='utf8').read()):
        en = un(m.group(1)); bn = un(m.group(2))
        tpl = '$' in en
        if tpl: en = interp.sub('{}', en); bn = interp.sub('{}', bn)
        if not re.search(r'[A-Za-z]', en.replace('{}', '')): continue
        k = seen.setdefault(en, {'en': en, 'bn': bn, 'screen': screen, 'screens': [], **({'template': True} if tpl else {})})
        if screen not in k['screens']: k['screens'].append(screen)
out = sorted(seen.values(), key=lambda k: (k['screen'], k['en']))
json.dump(out, open(os.path.join(root, 'server/data/i18n/keys.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(out), 'keys,', sum(1 for k in out if k.get('template')), 'templates')
