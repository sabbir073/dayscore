"""Turn Lucide SVG icons into Android vector drawables (res/drawable/ic_<name>.xml).

Usage: python3 -I tools/lucide2vd.py <lucide-static/icons dir> <res/drawable dir> name [name ...]
Icons are stroked black at 24 dp; Compose's Icon tints them.
"""
import re, sys, xml.etree.ElementTree as ET

def f(v): return float(v or 0)

def rect(a):
    x, y, w, h = f(a.get('x')), f(a.get('y')), f(a.get('width')), f(a.get('height'))
    rx = f(a.get('rx') or a.get('ry')); ry = f(a.get('ry') or a.get('rx'))
    if not rx:
        return f'M{x},{y}h{w}v{h}h{-w}z'
    return (f'M{x+rx},{y}h{w-2*rx}a{rx},{ry} 0 0 1 {rx},{ry}v{h-2*ry}a{rx},{ry} 0 0 1 {-rx},{ry}'
            f'h{-(w-2*rx)}a{rx},{ry} 0 0 1 {-rx},{-ry}v{-(h-2*ry)}a{rx},{ry} 0 0 1 {rx},{-ry}z')

def ellipse(cx, cy, rx, ry):
    return f'M{cx-rx},{cy}a{rx},{ry} 0 1 0 {2*rx},0a{rx},{ry} 0 1 0 {-2*rx},0'

def pts(a, close):
    p = re.split(r'[\s,]+', a.get('points').strip())
    xy = list(zip(p[0::2], p[1::2]))
    return 'M' + 'L'.join(f'{x},{y}' for x, y in xy) + ('z' if close else '')

def convert(svg):
    root = ET.fromstring(re.sub(r'<!--.*?-->', '', svg, flags=re.S))
    out = []
    for el in root.iter():
        t = el.tag.split('}')[-1]; a = el.attrib
        if t == 'path': d = a['d']
        elif t == 'circle': d = ellipse(f(a.get('cx')), f(a.get('cy')), f(a.get('r')), f(a.get('r')))
        elif t == 'ellipse': d = ellipse(f(a.get('cx')), f(a.get('cy')), f(a.get('rx')), f(a.get('ry')))
        elif t == 'rect': d = rect(a)
        elif t == 'line': d = f"M{a['x1']},{a['y1']}L{a['x2']},{a['y2']}"
        elif t == 'polyline': d = pts(a, False)
        elif t == 'polygon': d = pts(a, True)
        else: continue
        out.append(f'    <path android:pathData="{d}" android:strokeColor="#FF000000" android:strokeWidth="2" '
                   f'android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000"/>')
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- Lucide (ISC license) -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" '
            'android:viewportWidth="24" android:viewportHeight="24">\n' + '\n'.join(out) + '\n</vector>\n')

src, dst, names = sys.argv[1], sys.argv[2], sys.argv[3:]
for n in names:
    with open(f'{src}/{n}.svg') as fh: svg = fh.read()
    with open(f"{dst}/ic_{n.replace('-', '_')}.xml", 'w') as fh: fh.write(convert(svg))
print(len(names), 'icons')
