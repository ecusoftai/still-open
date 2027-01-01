// usage: node tests/gaps.mjs <lib> <renderer> [--verbose]
// Measures, by pixels of the real screenshot, the blank gap between every two neighbouring letters
// of a word that do NOT join (e.g. the alef of al- and an isolated lam-alef in الاسم). A lam-alef
// box (2 cells) is one unit. Each gap is compared with the same two letters drawn by the browser.
// FAIL when an in-word gap is wider than 0.75 cell (reads like a space; a real space is ~1.3 cell
// of blank) or when two non-joining letters touch (gap < 1px reads as a false join).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const [lib = 'after', renderer = 'dom'] = process.argv.slice(2);
const verbose = process.argv.includes('--verbose');
const bundled = esbuild.buildSync({ entryPoints: ['/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/BidiRowLayout.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' });
const BL = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1020, height: 1400 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
const info = await page.evaluate(() => {
  const t = window.term, b = t.buffer.active;
  const rows = [];
  for (let y = 0; y < window.LINES.length; y++) {
    const line = b.getLine(y); const chars = [], widths = [], styles = [];
    for (let x = 0; x < t.cols; x++) {
      const c = line.getCell(x); chars.push(c.getChars()); widths.push(c.getWidth());
      styles.push(((c.getFgColor() + 1000 * c.getFgColorMode()) ^ ((c.getBgColor() + 1000 * c.getBgColorMode()) * 31)) >>> 0);
    }
    rows.push({ chars, widths, styles, label: window.LINES[y][0] });
  }
  const cs = t._core.coreService; const curOn = cs.isCursorInitialized && !cs.isCursorHidden;
  return { rows, cursorX: curOn ? b.cursorX : -1, cursorY: b.cursorY, cellW: window.cellW, cellH: window.cellH, font: `${t.options.fontSize}px ${t.options.fontFamily}` };
});

// Units (in visual order) and the non-joining in-word pairs to measure. The layout of the PATCHED
// code defines letters/joins (independent of the lib under test, so before/after measure the same pairs).
const ZWJ = '\u200d';
const pairs = [];
info.rows.forEach((r, y) => {
  if (y === info.cursorY) return; // the cursor block would be read as ink
  const L = BL.computeBidiLayout(r.chars, r.widths, r.styles, -1);
  if (!L) return;
  const units = []; // {v0, span, base, joinPrev, joinNext}
  for (let v = 0; v < L.text.length; v++) {
    const t = L.text[v];
    const s = t && BL.isShapedText(t) ? BL.parseShapedText(t) : undefined;
    if (!s || !s.draw) { units.push(null); continue; }
    const base = s.measure.replace(/\u200d/g, '');
    const joinPrev = s.measure.startsWith(ZWJ);
    const joinNext = s.span === 1 && s.draw.endsWith('\u0640');
    units.push({ v0: v, span: s.span, base, joinPrev, joinNext });
    if (s.span === 2) { units.push('cont'); v++; }
  }
  // neighbours: unit A at visual v (left), unit B immediately right of A's box
  for (let i = 0; i < units.length; i++) {
    const A = units[i]; if (!A || A === 'cont') continue;
    const B = units[A.v0 + A.span]; if (!B || B === 'cont') continue;
    if (B.joinNext && A.joinPrev) continue; // joined
    if (A.joinPrev || B.joinNext) continue;
    // logical order: B comes first (it is on the right)
    const ref = (B.joinPrev ? ZWJ : '') + B.base + A.base + (A.joinNext ? ZWJ : '');
    pairs.push({ y, label: r.label, left: A, right: B, ref, word: B.base + A.base });
  }
});

const shot = await (await page.$('#term .xterm-screen')).screenshot();
const res = await page.evaluate(async ({ png, pairs, cellW, cellH, font }) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
  const cv = new OffscreenCanvas(img.width, img.height); const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
  const D = cx.getImageData(0, 0, img.width, img.height);
  const bgR = D.data[0], bgG = D.data[1], bgB = D.data[2];
  const inkAt = (x, y) => { if (x < 0 || y < 0 || x >= D.width || y >= D.height) return 0; const i = (y * D.width + x) * 4; return Math.max(Math.abs(D.data[i] - bgR), Math.abs(D.data[i + 1] - bgG), Math.abs(D.data[i + 2] - bgB)) > 60 ? 1 : 0; };
  const colInk = (x, y0) => { for (let yy = 0; yy < Math.ceil(cellH); yy++) if (inkAt(x, y0 + yy)) return 1; return 0; };
  const rc = new OffscreenCanvas(300, 80); const r = rc.getContext('2d', { willReadFrequently: true });
  function refGap(text) {
    r.clearRect(0, 0, 300, 80); r.font = font; r.direction = 'rtl'; r.textAlign = 'left'; r.fillStyle = '#fff'; r.fillText(text, 50, 50);
    const d = r.getImageData(0, 0, 300, 80).data; const cols = [];
    for (let x = 0; x < 300; x++) { let a = 0; for (let yy = 0; yy < 80; yy++) if (d[(yy * 300 + x) * 4 + 3] > 110) { a = 1; break; } cols.push(a); }
    const f = cols.indexOf(1), l = cols.lastIndexOf(1); let best = 0, run = 0;
    for (let x = f; x <= l; x++) { if (!cols[x]) { run++; best = Math.max(best, run); } else run = 0; }
    return best;
  }
  return pairs.map(p => {
    const y0 = Math.round(p.y * cellH);
    const aL = Math.round(p.left.v0 * cellW), aR = Math.round((p.left.v0 + p.left.span) * cellW);
    const bL = aR, bR = Math.round((p.right.v0 + p.right.span) * cellW);
    let aInk = -1; for (let x = aR - 1; x >= aL; x--) if (colInk(x, y0)) { aInk = x; break; }
    let bInk = -1; for (let x = bL; x < bR; x++) if (colInk(x, y0)) { bInk = x; break; }
    // DOM cells start at fractional pixels: an edge-clipped stroke anti-aliases the pixel shared by
    // both cells. So take the blank run (columns without ink) nearest to the exact cell boundary;
    // none within 2px of it means the two letters touch.
    const bx = (p.left.v0 + p.left.span) * cellW;
    let gap = -1;
    if (aInk >= 0 && bInk >= 0) {
      let best = null; let x = aL;
      while (x < bR) {
        if (colInk(x, y0)) { x++; continue; }
        const s0 = x; while (x < bR && !colInk(x, y0)) x++;
        if (s0 === aL || x === bR) continue; // blank at the outer ends is not between the letters
        const d = bx < s0 ? s0 - bx : bx > x ? bx - x : 0;
        if (!best || d < best.d) best = { d, len: x - s0 };
      }
      gap = best && best.d <= 2 ? best.len : 0;
    }
    return { y: p.y, label: p.label, word: p.word, lig: p.left.span === 2 || p.right.span === 2, ligRight: p.right.span === 2, gap, ref: refGap(p.ref), aEnd: aInk - aR, bStart: bInk - bL };
  });
}, { png: shot.toString('base64'), pairs, cellW: info.cellW, cellH: info.cellH, font: info.font });

const maxGap = 0.75 * info.cellW;
// too wide: wider than 0.75 cell AND clearly wider than the browser draws the same two letters
const tooWide = r => r.gap > Math.max(maxGap, r.ref + 0.3 * info.cellW);
// touching: no blank column although the browser leaves >= 2px (letters whose tails overlap in the
// browser too, like ر before ح, are not a false join)
const touching = r => r.gap >= 0 && r.gap < 1 && r.ref >= 2;
// after lam-alef (lam-alef is the RIGHT unit, the next letter in reading order is on its left): the
// user reported this gap as clearly too wide; allow at most 0.25 cell more than the browser
const afterLig = r => r.ligRight && r.gap > r.ref + 0.25 * info.cellW;
const bad = res.filter(r => tooWide(r) || touching(r) || afterLig(r));
const ligs = res.filter(r => r.lig);
if (verbose) for (const r of res) console.log(r.y, r.label, r.word, `gap=${r.gap}px browser=${r.ref}px leftInkEnd=${r.aEnd} rightInkStart=${r.bStart}`);
console.log(`GAPS ${lib}/${renderer}: in-word non-joined pairs ${res.length}, too wide ${res.filter(tooWide).length}, touching ${res.filter(touching).length}, after lam-alef too wide ${res.filter(afterLig).length}`);
const la = res.filter(r => r.ligRight), lb = res.filter(r => r.lig && !r.ligRight);
const avg = a => a.length ? (a.reduce((s, r) => s + r.gap - r.ref, 0) / a.length).toFixed(1) : '-';
console.log(`  mean extra vs browser: after lam-alef ${avg(la)}px (${la.length}), before lam-alef ${avg(lb)}px (${lb.length})`);
console.log(`  lam-alef pairs: ${ligs.map(r => `${r.word}=${r.gap}px(browser ${r.ref})`).join(' ')}`);
if (bad.length) console.log('  bad:', bad.map(r => `${r.label}:${r.word}=${r.gap}px(browser ${r.ref})`).join(' '));
console.log(`SUMMARY gaps ${bad.length === 0 ? 'PASS' : 'FAIL'}`);
await browser.close();
process.exit(bad.length ? 1 : 0);
