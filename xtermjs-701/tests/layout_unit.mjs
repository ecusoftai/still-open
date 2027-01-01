import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const out = esbuild.buildSync({ entryPoints: ['/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/BidiRowLayout.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel:'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const tests = process.argv.slice(2).length ? process.argv.slice(2) : [
 'مرحبا بالعالم',
 'عندي 25 سنة و 3 قطط',
 'افتح ملف config.json الآن',
 'السعر (100) جنيه',
 'لا إله إلا الله',
 '│ الاسم        │ السن   │ المدينة      │',
 'Hello مرحبا world',
];
for (const s of tests) {
  const chars = Array.from(s); const w = chars.map(()=>1);
  const L = m.computeBidiLayout(chars, w);
  const vis = L ? Array.from(L.v2l).map((l,v)=> L.text[v] ? (m.parseShapedText(L.text[v])?.draw ?? L.text[v]) : chars[l]) : chars;
  console.log(JSON.stringify(s)); console.log('  v2l', L ? Array.from(L.v2l).join(',') : '-');
  console.log('  vis', JSON.stringify(vis.map(x=>x.replace(/\u200d/g,'+').replace(/\u0640+/g,'~')).join('|')));
}
