// usage: node tests/cursor.mjs <lib> <renderer>
// Real typing test for the cursor. Letters are typed with the keyboard (Playwright), the terminal
// echoes them like a shell line editor does (redraws the line), and the last typed letter is drawn
// yellow. Positions are then read from the PIXELS of the screenshot, independently of the layout
// code: the cursor is the cell whose background is the white block cursor, the last letter is the
// cell with the most yellow ink.
// Expectation (what a browser text field does): after typing a right-to-left letter the cursor
// stands directly LEFT of it, after a left-to-right letter directly RIGHT of it.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const [lib = 'after', renderer = 'dom'] = process.argv.slice(2);
const verbose = process.argv.includes('--verbose');

const CASES = [
  { name: 'start', prefix: '', text: 'مرحبا يا أحمد' },
  { name: 'prompt', prefix: 'ahmed@pc:~$ ', text: 'مرحبا يا أحمد' },
  { name: 'echo', prefix: 'ahmed@pc:~$ echo ', text: 'صباح الخير' },
  { name: 'ar-then-en', prefix: '', text: 'مرحبا hello' },
  { name: 'en-then-ar', prefix: '', text: 'git commit -m تجربة' },
  // a closing neutral typed after Arabic keeps the paragraph (LTR) level, like a browser field:
  // the quote/bracket stands RIGHT of the Arabic and the cursor right of it
  { name: 'quote', prefix: 'ahmed@pc:~$ echo "', text: 'سلام"', neutralLtr: true },
  { name: 'paren', prefix: 'ahmed@pc:~$ ', text: 'ls (ملف)', neutralLtr: true },
];
const isRtl = ch => /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(ch);
const isLtr = ch => /[A-Za-z0-9]/.test(ch);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1020, height: 1400 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
await page.evaluate(() => {
  const t = window.term;
  window.echo = { prefix: '', typed: '', writes: 0 };
  t.onData(d => {
    const e = window.echo; e.typed += d;
    const s = [...e.typed]; const last = s.pop();
    t.write('\r\x1b[2K' + e.prefix + s.join('') + '\x1b[33m' + last + '\x1b[0m', () => { e.writes++; });
  });
});

async function settle() {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
}

async function measure() {
  const g = await page.evaluate(() => {
    const t = window.term; const d = t._core._renderService.dimensions.css;
    const r = document.querySelector('#term .xterm-screen').getBoundingClientRect();
    return { left: r.left, top: r.top, cw: d.cell.width, ch: d.cell.height, y: t.buffer.active.cursorY, cols: t.cols };
  });
  const clip = { x: Math.floor(g.left), y: Math.floor(g.top + g.y * g.ch), width: Math.ceil(g.cw * 40), height: Math.floor(g.ch) };
  const png = await page.screenshot({ clip });
  const cells = await page.evaluate(async ({ b64, cw, n, ox }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const out = [];
    for (let col = 0; col < n; col++) {
      const x0 = Math.ceil(col * cw - ox + 1), x1 = Math.floor((col + 1) * cw - ox - 1);
      let white = 0, yellow = 0, tot = 0;
      for (let yy = 1; yy < c.height - 1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * c.width + xx) * 4; tot++;
        const R = d[i], G = d[i + 1], B = d[i + 2];
        if (R > 200 && G > 200 && B > 200) white++;
        if (R > 90 && G > 70 && B < 40 && R + G > 220) yellow++; // ANSI yellow, also thin anti-aliased strokes; white text fringes keep B >= 40
      }
      out.push({ white: white / Math.max(1, tot), yellow });
    }
    return out;
  }, { b64: png.toString('base64'), cw: g.cw, n: 40, ox: g.left - Math.floor(g.left) });
  const cursorCols = cells.map((c, i) => c.white > 0.5 ? i : -1).filter(i => i >= 0);
  let letterCol = -1, best = 0;
  cells.forEach((c, i) => { if (c.yellow > best) { best = c.yellow; letterCol = i; } });
  return { cursorCols, letterCol, cells };
}

let pass = 0, fail = 0;
const failures = [];
await page.locator('#term .xterm-helper-textarea').focus();
for (const tc of CASES) {
  await page.evaluate(async (prefix) => {
    const t = window.term; t.reset();
    window.echo.prefix = prefix; window.echo.typed = '';
    await new Promise(r => t.write(prefix, r));
  }, tc.prefix);
  await page.locator('#term .xterm-helper-textarea').focus();
  const chars = [...tc.text];
  for (let k = 0; k < chars.length; k++) {
    const ch = chars[k];
    const before = await page.evaluate(() => window.echo.writes);
    await page.keyboard.type(ch);
    await page.waitForFunction(b => window.echo.writes > b, before, { timeout: 5000 });
    await settle();
    if (ch === ' ') continue;
    const m = await measure();
    let ok, want;
    if (m.cursorCols.length !== 1 || m.letterCol < 0) { ok = false; want = 'one cursor + one yellow letter'; }
    else if (isRtl(ch)) { want = `cursor at ${m.letterCol - 1}`; ok = m.cursorCols[0] === m.letterCol - 1; }
    else if (isLtr(ch)) { want = `cursor at ${m.letterCol + 1}`; ok = m.cursorCols[0] === m.letterCol + 1; }
    else if (tc.neutralLtr) { want = `cursor at ${m.letterCol + 1} (neutral right of the Arabic)`; ok = m.cursorCols[0] === m.letterCol + 1; }
    else continue;
    const desc = `${tc.name}:${tc.text.slice(0, k + 1)}| letter=${m.letterCol} cursor=${m.cursorCols.join(',')} want ${want}`;
    if (ok) pass++; else { fail++; failures.push(desc + (verbose ? ' cells=' + JSON.stringify(m.cells.slice(0, 22).map(c => [Math.round(c.white * 100), c.yellow])) : '')); await page.screenshot({ path: `/tmp/cursor-fail-${renderer}-${fail}.png`, clip: { x: 0, y: 0, width: 760, height: 90 } }); }
    if (verbose) console.log((ok ? 'ok   ' : 'FAIL ') + desc);
  }
  if (tc.name === 'start' || tc.name === 'en-then-ar') {
    await page.screenshot({ path: `/tmp/cursor-${lib}-${renderer}-${tc.name}.png`, clip: await page.evaluate(() => { const r = document.querySelector('#term .xterm-screen').getBoundingClientRect(); return { x: r.left, y: r.top, width: 700, height: 30 }; }) });
  }
}
console.log(`CURSOR ${lib}/${renderer}: checks ${pass + fail}, pass ${pass}, fail ${fail}`);
for (const f of failures.slice(0, 12)) console.log('  ' + f);
console.log(`SUMMARY cursor ${fail === 0 ? 'PASS' : 'FAIL'}`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
