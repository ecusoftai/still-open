// usage: node tests/selection.mjs <lib> <renderer>
// Real mouse double-click / drag on the rendered (visual) cells; checks the copied text (logical).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const bundled = esbuild.buildSync({ entryPoints: ['/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/BidiRowLayout.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' });
const BL = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const [lib = 'after', renderer = 'dom'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1020, height: 1400 }, deviceScaleFactor: 1 });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
const page = await ctx.newPage();
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
const info = await page.evaluate(() => {
  const r = document.querySelector('#term .xterm-screen').getBoundingClientRect();
  const t = window.term, b = t.buffer.active, rows = [];
  for (let y = 0; y < window.LINES.length; y++) { const l = b.getLine(y); const c = []; for (let x = 0; x < t.cols; x++) { const cell = l.getCell(x); c.push({ ch: cell.getChars(), w: cell.getWidth() }); } rows.push(c); }
  return { left: r.left, top: r.top, cellW: window.cellW, cellH: window.cellH, rows };
});
const layout = info.rows.map(c => BL.computeBidiLayout(c.map(x => x.ch), c.map(x => x.w)));
const vcol = (y, lx) => (lib === 'after' && layout[y]) ? layout[y].l2v[lx] : lx;
const pt = (y, vx) => ({ x: info.left + (vx + 0.5) * info.cellW, y: info.top + (y + 0.5) * info.cellH });
const lineText = y => info.rows[y].map(c => c.ch || ' ').join('');
const findL = (y, word) => [...lineText(y)].join('').indexOf(word); // cells are 1 char each in our rows (except emoji/CJK row)

const results = [];
async function dbl(y, word) {
  const lx = findL(y, word) + Math.floor(word.length / 2);
  const p = pt(y, vcol(y, lx));
  await page.mouse.dblclick(p.x, p.y);
  await page.waitForTimeout(80);
  const got = await page.evaluate(() => window.term.getSelection());
  const copied = await copy();
  results.push({ test: `double-click "${word}" (row ${y})`, expected: word, got, copied, ok: got.trim() === word && copied.trim() === word });
}
async function drag(y, from, to) {
  // logical substring from..to inclusive; drag between their visual cells
  const a = findL(y, from), b = findL(y, to) + to.length - 1;
  const expected = lineText(y).slice(a, b + 1);
  const va = vcol(y, a), vb = vcol(y, b);
  const pa = pt(y, va), pb = pt(y, vb);
  // press on the logical-start side of the first cell, release on the logical-end side of the last one
  // (start side = right in a right-to-left run, left in a left-to-right run)
  const isRtl = lx => lib === 'after' && !!layout[y] && layout[y].rtl[layout[y].l2v[lx]] === 1;
  const sA = isRtl(a) ? 1 : -1, sB = isRtl(b) ? -1 : 1;
  await page.mouse.click(5, 5); // clear previous selection
  await page.mouse.move(pa.x + sA * info.cellW * 0.4, pa.y);
  await page.mouse.down();
  await page.mouse.move((pa.x + pb.x) / 2, pa.y, { steps: 4 });
  await page.mouse.move(pb.x + sB * info.cellW * 0.4, pb.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const got = await page.evaluate(() => window.term.getSelection());
  const copied = await copy();
  results.push({ test: `drag "${expected}" (row ${y})`, expected, got, copied, ok: got === expected && copied === expected });
}
async function copy() {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.keyboard.press('Control+Shift+C').catch(() => {});
  // xterm copies on the native copy event of its textarea
  await page.evaluate(() => { const ta = document.querySelector('.xterm-helper-textarea'); ta.focus(); document.execCommand('copy'); });
  return page.evaluate(() => navigator.clipboard.readText());
}
// highlight rectangles must cover exactly the visual cells of the selected logical cells (DOM renderer)
async function highlightCheck(y, word) {
  if (renderer !== 'dom') return;
  const a = findL(y, word);
  const want = new Set(); for (let i = 0; i < word.length; i++) want.add(vcol(y, a + i));
  const rects = await page.evaluate(() => [...document.querySelectorAll('.xterm-selection div')].filter(d => !d.children.length).map(d => { const r = d.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
  const got = new Set();
  for (const [l, t, w, h] of rects) { if (h < 1 || w < 1) continue; const c0 = Math.round((l - info.left) / info.cellW), n = Math.round(w / info.cellW); for (let i = 0; i < n; i++) got.add(c0 + i); }
  const ok = want.size === got.size && [...want].every(v => got.has(v));
  results.push({ test: `highlight covers "${word}" (row ${y})`, expected: [...want].sort((p, q) => p - q).join(','), got: [...got].sort((p, q) => p - q).join(','), ok });
}

await dbl(1, 'عليكم'); await highlightCheck(1, 'عليكم');
await dbl(3, 'بستخدم');
await dbl(3, 'Code');
await dbl(2, 'تفاحات');
await dbl(4, 'الحمراء'); await highlightCheck(4, 'الحمراء');
await dbl(6, 'world');
await dbl(6, 'مرحبا');
await dbl(16, 'ahmed');
await drag(1, 'عليكم', 'ورحمة');
await drag(3, 'بستخدم', 'Code');
await drag(2, '3', 'تفاحات');
await drag(21, 'أحمد', 'أحمد');
await drag(7, 'السعر', 'جنيه');
await drag(6, 'Hello', 'world');
await drag(0, 'مرحبا', 'بالعالم');

for (const r of results) console.log((r.ok ? 'OK  ' : 'FAIL') + ' ' + r.test + (r.ok ? '' : `  expected=${JSON.stringify(r.expected)} got=${JSON.stringify(r.got)} copied=${JSON.stringify(r.copied)}`));
console.log(`SUMMARY ${results.filter(r => r.ok).length}/${results.length}`);
await browser.close();
