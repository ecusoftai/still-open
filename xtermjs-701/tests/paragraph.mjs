// usage: node tests/paragraph.mjs
// Paragraph direction of a row. Runs of 2+ spaces only split a row so columns stay in place; they
// must NOT start a new paragraph direction. Otherwise the `ls -l` line
//   -rw-r--r-- 1 ahmed ahmed  1204 ملف_عربي.txt
// gets an RTL paragraph for "1204 ملف_عربي.txt" and is shown as "txt.ملف_عربي 1204" (reported by
// the user in VSCodium). A cell of a box-drawn table (between │ or |) is its own paragraph.
// Expected strings are the visual order left to right (Arabic letters listed in the order they
// appear on screen), as Chrome shows the row with dir=auto.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const src = process.env.BIDI_SRC || '/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/BidiRowLayout.ts';
const out = esbuild.buildSync({ entryPoints: [src], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const rev = s => Array.from(s).reverse().join('');
const cases = [
  ['ls -l line', '-rw-r--r-- 1 ahmed ahmed  1204 ملف_عربي.txt', '-rw-r--r-- 1 ahmed ahmed  1204 ' + rev('ملف_عربي') + '.txt'],
  ['ls columns', 'a.txt  ملف_عربي.txt  b.log', 'a.txt  ' + rev('ملف_عربي') + '.txt  b.log'],
  ['du line', '4.0K    تقرير_2026.pdf', '4.0K    2026_' + rev('تقرير') + '.pdf'],
  // unchanged behaviour
  ['arabic row', 'عندي 25 سنة', rev('سنة') + ' 25 ' + rev('عندي')],
  ['mixed LTR row', 'Hello مرحبا world', 'Hello ' + rev('مرحبا') + ' world'],
  ['table cell auto', '│ محمد Ali     │ 41 │', '│ Ali ' + rev('محمد') + '     │ 41 │'],
  ['rtl row, spaced columns', 'الاسم        العمر     City', rev('الاسم') + '        ' + rev('العمر') + '     City'],
  ['rtl row, ltr-led column', 'الملف:  file.txt جديد', ':' + rev('الملف') + '  ' + rev('جديد') + ' file.txt'],
];
let fail = 0;
for (const [name, s, expRaw] of cases) {
  const chars = Array.from(s);
  const L = m.computeBidiLayout(chars, chars.map(() => 1));
  const got = L ? Array.from(L.v2l).map(l => chars[l]).join('') : s;
  // mirrored characters: compare the logical characters (mirroring is checked elsewhere)
  const ok = got === expRaw;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}\n   got ${JSON.stringify(got)}\n   exp ${JSON.stringify(expRaw)}`);
}
console.log(`SUMMARY paragraph ${cases.length - fail}/${cases.length} ${fail ? 'FAIL' : 'PASS'}`);
process.exit(fail ? 1 : 0);
