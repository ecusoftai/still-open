// usage: node compare.mjs <lib> <renderer> [--json]
// Compares every terminal row with the browser's own rendering of the same text (#ref).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const [lib = 'after', renderer = 'dom'] = process.argv.slice(2);
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const bundled = esbuild.buildSync({ entryPoints: ['/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/BidiRowLayout.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' });
const BL = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1020, height: 1400 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}&ref=1`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });

// ---------- 1) browser reference: visual order of graphemes per row ----------
const ref = await page.evaluate(() => {
  const seg = new Intl.Segmenter('ar', { granularity: 'grapheme' });
  return [...document.querySelectorAll('#ref > div')].map(div => {
    const out = [];
    for (const span of div.children) {
      const tn = span.firstChild; if (!tn) continue;
      const items = [];
      for (const g of seg.segment(tn.data)) {
        const r = document.createRange(); r.setStart(tn, g.index); r.setEnd(tn, g.index + g.segment.length);
        const rects = [...r.getClientRects()];
        if (!rects.length) continue;
        const x = rects.reduce((a, b) => a + b.left + b.width / 2, 0) / rects.length;
        items.push({ g: g.segment, x });
      }
      items.sort((a, b) => a.x - b.x);
      out.push(...items.map(i => i.g));
    }
    return out;
  });
});

// ---------- 2) terminal: what is displayed at each visual cell ----------
const term = await page.evaluate((renderer) => {
  const t = window.term; const buf = t.buffer.active; const cellW = window.cellW;
  const rows = [];
  for (let y = 0; y < window.LINES.length; y++) {
    const line = buf.getLine(y);
    const logical = [];
    for (let x = 0; x < t.cols; x++) { const c = line.getCell(x); logical.push({ ch: c.getChars(), w: c.getWidth() }); }
    let visual = null;
    if (renderer === 'dom') {
      const rowEl = document.querySelectorAll('.xterm-rows > div')[y];
      const left0 = rowEl.getBoundingClientRect().left;
      visual = [];
      for (const sp of rowEl.children) {
        const r = sp.getBoundingClientRect();
        const col = Math.round((r.left - left0) / cellW);
        // nested shaped span or plain text
        const inner = sp.querySelector('span');
        visual.push({ col, text: inner ? inner.textContent : sp.textContent, shaped: !!inner, span: Math.round(r.width / cellW), rtl: inner ? 1 : 0 });
      }
    }
    rows.push({ logical, visual });
  }
  return rows;
}, renderer);

const strip = s => s.replace(/[\u200d\u0640\uFDD0-\uFDD3\s]/g, '').replace(/\p{M}/gu, '');
const BR = s => s.replace(/[()\[\]{}<>]/g, '•');
function termSeq(row) {
  // returns visual sequence of base characters
  const seq = [];
  for (const v of row.visual) {
    let t = v.text;
    if (!t) continue;
    let chars = [...strip(t)];
    if (v.shaped && chars.length > 1) chars = chars.reverse(); // RTL ligature (lam-alef) drawn as one
    if (!v.shaped && chars.length > 1 && v.span === undefined) chars = chars;
    seq.push(...chars);
  }
  return seq;
}
function refSeq(gs) { const s = []; for (const g of gs) s.push(...[...strip(g)]); return s; }

const results = [];
const LINES = await page.evaluate(() => window.LINES.map(l => l[0]));
for (let y = 0; y < LINES.length; y++) {
  const r = { row: y, label: LINES[y] };
  const exp = BR(refSeq(ref[y]).join(''));
  if (renderer === 'dom') {
    const got = BR(termSeq(term[y]).join(''));
    r.order = got === exp ? 'OK' : 'DIFF';
    if (got !== exp) { r.expected = exp; r.got = got; }
    // table: box chars must stay on their logical column
    const boxLogical = []; term[y].logical.forEach((c, x) => { if (/[\u2500-\u257f|]/.test(c.ch)) boxLogical.push(x); });
    if (boxLogical.length) {
      const boxVisual = [];
      for (const v of term[y].visual) { let col = v.col; for (const ch of v.text) { if (/[\u2500-\u257f|]/.test(ch)) boxVisual.push(col); col++; } }
      r.table = JSON.stringify(boxLogical) === JSON.stringify(boxVisual) ? 'OK' : 'MOVED';
    }
  }
  results.push(r);
}

// ---------- 3) joining by pixels ----------
const R = new Set([...'اأإآٱدذرزوؤةژڈڑ']); const U = new Set([...'ءـ']);
const isAr = c => /[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FF]/.test(c);
const shot = await (await page.$('#term .xterm-screen')).screenshot();
const { PNG } = await (async () => { try { return require('/home/user/arabic-terminal/xterm.js/node_modules/pngjs'); } catch { return {}; } })();
let join = null;
if (PNG) {
  const img = PNG.sync.read(shot);
  const lum = (x, y) => { const i = (y * img.width + x) * 4; return 0.3 * img.data[i] + 0.59 * img.data[i + 1] + 0.11 * img.data[i + 2]; };
  const cellW = await page.evaluate(() => window.cellW), cellH = await page.evaluate(() => window.cellH);
  // need visual->logical map: from DOM for dom renderer, from page layout otherwise (same algorithm)
  const v2lRows = await page.evaluate(() => window.__v2l || null);
  const layouts = term.map(row => { const ch = row.logical.map(c => c.ch); const w = row.logical.map(c => c.w); try { return BL.computeBidiLayout(ch, w); } catch (e) { return null; } });
  join = { expected: 0, joined: 0, falseJoin: 0, notExpected: 0, misses: [] };
  for (let y = 0; y < LINES.length; y++) {
    const seq = ref[y];
    // logical letters in reading order within each Arabic word; check pixels between visual neighbours
    // We use the browser reference order: adjacent letters in an RTL word appear right-to-left.
    const text = term[y].logical.map(c => c.ch || ' ');
    // positions of each logical column on screen: find via v2l from DOM (dom) or assume mirrored order per word using ref
    let l2v = null;
    if (term[y].visual) {
      // reconstruct l2v by matching DOM cell columns: every bidi cell is 1 span per cell
      // fallback: skip rows that are pure LTR (no Arabic)
    }
    if (!text.some(isAr)) continue;
    // Arabic words: maximal runs of Arabic letters/marks in logical order
    for (let x = 0; x < text.length - 1; x++) {
      const a = text[x], b = text[x + 1];
      if (!isAr(a[0]) || !isAr(b[0])) continue;
      const shouldJoin = !R.has(a[0]) && !U.has(a[0]) && !U.has(b[0]);
      // in visual RTL run, logical x is right of x+1: boundary between them is at the visual column of x (its left edge)
      const L = layouts[y];
      if (!L) continue;
      const vx = lib === 'before' ? x + 1 : L.l2v[x];  // left edge of x in RTL run (before: LTR, boundary after x)
      const bx = Math.round(vx * cellW);
      let ink = 0;
      const y0 = Math.round(y * cellH + cellH * 0.45), y1 = Math.round(y * cellH + cellH * 0.9);
      for (let yy = y0; yy < y1; yy++) { if (lum(bx - 1, yy) > 90 && lum(bx, yy) > 90) ink++; }
      if (shouldJoin) { join.expected++; if (ink > 0) join.joined++; else if (join.misses.length < 12) join.misses.push(`${y}:${a}${b}`); }
      else { join.notExpected++; if (ink > 0) join.falseJoin++; }
    }
  }
}

{
  const fs = require('fs');
  const shotPath = `/tmp/cmp-${lib}-${renderer}.png`;
  fs.writeFileSync(shotPath, shot);
  const cw = await page.evaluate(() => [window.cellW, window.cellH]);
  const cur = await page.evaluate(() => { const t = window.term, cs = t._core.coreService; return { y: t.buffer.active.cursorY, x: cs.isCursorInitialized && !cs.isCursorHidden ? t.buffer.active.cursorX : -1 }; });
  const lay = term.map((row, yy) => { const ch = row.logical.map(c => c.ch); const w = row.logical.map(c => c.w); let L = null; try { L = BL.computeBidiLayout(ch, w, undefined, yy === cur.y ? cur.x : -1); } catch {} return { chars: ch, l2v: L ? Array.from(L.l2v) : null, v2l: L ? Array.from(L.v2l) : null }; });
  fs.writeFileSync(`/tmp/cmp-${lib}-${renderer}.json`, JSON.stringify({ cellW: cw[0], cellH: cw[1], rows: lay, shot: shotPath }));
}
console.log(JSON.stringify({ lib, renderer, results, join }, null, 0).replace(/},{"row"/g, '},\n{"row"'));
await browser.close();
