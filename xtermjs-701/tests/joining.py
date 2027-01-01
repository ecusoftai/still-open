# usage: python3 tests/joining.py <lib> <renderer>   (run compare.mjs first; it writes /tmp/cmp-*.png/json)
# Pixel check of Arabic joining: between two logically adjacent Arabic letters that must join, the
# boundary between their screen cells must carry ink (the joining stroke); where they must NOT join
# there must be none.
import json, sys
from PIL import Image
lib, rend = (sys.argv[1:] + ['after', 'dom'])[:2]
J = json.load(open(f'/tmp/cmp-{lib}-{rend}.json')); im = Image.open(J['shot']).convert('RGB')
cw, ch = J['cellW'], J['cellH']
RJ = set('اأإآٱدذرزوؤةژڈڑ'); U = set('ءـ')
isar = lambda c: bool(c) and ('\u0620' <= c[0] <= '\u064A' or '\u066E' <= c[0] <= '\u06D3' or '\u06FA' <= c[0] <= '\u06FF')
lum = lambda x, y: max(im.getpixel((x, y)))  # strongest channel: red/green colored text counts as ink too
exp = ok = nexp = false = 0; miss = []; fj = []
for y, row in enumerate(J['rows']):
    t = row['chars']; l2v = row['l2v']
    for x in range(len(t) - 1):
        a, b = t[x], t[x+1]
        if not (isar(a) and isar(b)): continue
        if lib == 'before': vx = x + 1
        else:
            if not l2v: continue
            vx = l2v[x]
        # lam-alef ligature: one glyph over 2 cells, nothing to check between them
        if lib != 'before' and a[0] == 'ل' and b[0] in 'اأإآ': continue
        bx = round(vx * cw); ink = sum(1 for yy in range(round(y*ch + ch*.45), round(y*ch + ch*.9)) if lum(bx-1, yy) > 90 and lum(bx, yy) > 90)
        should = a[0] not in RJ and a[0] not in U and b[0] not in U
        if should:
            exp += 1
            if ink: ok += 1
            else: miss.append(f'{y}:{a}{b}')
        else:
            nexp += 1
            if ink: false += 1; fj.append(f'{y}:{a}{b}')
print(f'JOIN {lib}/{rend}: joined {ok}/{exp}, false joins {false}/{nexp}')
if miss: print('  missing joins:', ' '.join(miss[:15]))
if fj: print('  false joins:', ' '.join(fj[:15]))
print('SUMMARY joining', 'PASS' if ok == exp and false == 0 else 'FAIL')
