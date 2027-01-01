// usage: node tests/glyphs.mjs <lib> <renderer> [--verbose]
// Checks, by pixels of the real screenshot, that every shaped Arabic cell actually shows its own
// letter (not only a joining stroke / tatweel), and measures the blank gap left of lam-alef.
// The reference glyph is drawn independently on a canvas: the letter alone in its contextual form
// (ZWJ on the joined sides) with the same font. Only the part of the letter that lies outside the
// tatweel stroke band is compared, so a cell that shows only a tatweel scores ~0.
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
// hide cursor influence: blur so the cursor is an outline only on the last row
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
  return { rows, cursorX: curOn ? b.cursorX : -1, cursorY: b.cursorY, curOn, cellW: window.cellW, cellH: window.cellH, font: `${t.options.fontSize}px ${t.options.fontFamily}` };
});

// cells to check
const ZWJ = '\u200d';
const cells = [];
info.rows.forEach((r, y) => {
  const L = BL.computeBidiLayout(r.chars, r.widths, r.styles, y === info.cursorY ? info.cursorX : -1);
  if (!L) return;
  for (let v = 0; v < L.text.length; v++) {
    const t = L.text[v];
    if (!t || !BL.isShapedText(t)) continue;
    const s = BL.parseShapedText(t);
    if (!s.draw) continue;
    const base = s.measure.replace(/\u200d/g, '');
    const joinPrev = s.measure.startsWith(ZWJ);
    const joinNext = s.draw.endsWith('\u0640') && !(s.span === 2);
    cells.push({ y, v, span: s.span, ref: (joinPrev ? ZWJ : '') + base + (joinNext ? ZWJ : ''), base, joinPrev, label: r.label });
  }
});

const shot = await (await page.$('#term .xterm-screen')).screenshot();
const res = await page.evaluate(async ({ png, cells, cellW, cellH, font }) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
  const cv = new OffscreenCanvas(img.width, img.height); const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
  const D = cx.getImageData(0, 0, img.width, img.height);
  const bgR = D.data[0], bgG = D.data[1], bgB = D.data[2];
  const inkAt = (x, y) => { if (x < 0 || y < 0 || x >= D.width || y >= D.height) return 0; const i = (y * D.width + x) * 4; return Math.max(Math.abs(D.data[i] - bgR), Math.abs(D.data[i + 1] - bgG), Math.abs(D.data[i + 2] - bgB)) > 60 ? 1 : 0; };
  // reference canvas
  const PAD = 12, H = Math.ceil(cellH) + 2 * PAD;
  const rc = new OffscreenCanvas(200, H); const r = rc.getContext('2d', { willReadFrequently: true });
  r.font = font; r.direction = 'rtl'; r.textBaseline = 'alphabetic';
  // baseline estimate: draw 'H' in the terminal font is not available; use tatweel band of reference vs screen search instead
  const BASE = PAD + Math.round(cellH * 0.78);
  function refMask(text, boxW) {
    r.clearRect(0, 0, rc.width, rc.height);
    const w = r.measureText(text).width; const k = w > boxW ? boxW / w : 1;
    r.save(); r.translate(PAD + boxW / 2, 0); r.scale(k, 1); r.textAlign = 'center'; r.fillText(text, 0, BASE); r.restore();
    const d = r.getImageData(0, 0, rc.width, rc.height).data; const pts = [];
    for (let yy = 0; yy < rc.height; yy++) for (let xx = 0; xx < rc.width; xx++) if (d[(yy * rc.width + xx) * 4 + 3] > 110) pts.push([xx, yy]);
    return pts;
  }
  // tatweel band
  const tp = refMask('\u0640\u0640\u0640', 1000);
  const tTop = Math.min(...tp.map(p => p[1])), tBot = Math.max(...tp.map(p => p[1]));
  const out = [];
  for (const c of cells) {
    const boxW = cellW * c.span, x0 = Math.round(c.v * cellW), y0 = Math.round(c.y * cellH);
    const pts = refMask(c.ref, boxW).filter(p => p[1] < tTop - 1 || p[1] > tBot + 1);
    if (pts.length < 6) { out.push({ ...c, skip: true, n: pts.length }); continue; }
    // dilated screen ink of the box (letters may not leave the box: clip)
    const bw = Math.ceil(boxW), bh = Math.ceil(cellH);
    const A = new Uint8Array(bw * bh);
    for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
      let v = 0; for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1 && !v; dx++) v = inkAt(x0 + xx + dx, y0 + yy + dy);
      A[yy * bw + xx] = v;
    }
    let best = 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -Math.ceil(boxW); dx <= Math.ceil(boxW); dx++) {
      let hit = 0;
      for (const [px, py] of pts) {
        const xx = px - PAD + dx, yy = py - PAD + dy;
        if (xx >= 0 && yy >= 0 && xx < bw && yy < bh && A[yy * bw + xx]) hit++;
      }
      if (hit > best) best = hit;
    }
    const o = { ...c, recall: best / pts.length, n: pts.length };
    if (c.span === 2) {
      // blank columns at the left/right of the ligature box (gap)
      let first = -1, last = -1;
      for (let xx = 0; xx < bw; xx++) { let any = 0; for (let yy = 0; yy < bh; yy++) if (inkAt(x0 + xx, y0 + yy)) { any = 1; break; } if (any) { if (first < 0) first = xx; last = xx; } }
      o.leftGap = first; o.rightGap = first < 0 ? -1 : bw - 1 - last;
    }
    out.push(o);
  }
  return out;
}, { png: shot.toString('base64'), cells, cellW: info.cellW, cellH: info.cellH, font: info.font });

const checked = res.filter(r => !r.skip);
const bad = checked.filter(r => r.recall < 0.7);
const ligs = res.filter(r => r.span === 2);
const ligJoinedBad = ligs.filter(r => r.joinPrev && (r.leftGap > 3 || r.rightGap > 1));
if (verbose) for (const r of res) console.log(r.y, r.v, r.label, JSON.stringify(r.base), r.skip ? 'skip' : r.recall.toFixed(2), r.span === 2 ? `gapL=${r.leftGap} gapR=${r.rightGap} joinPrev=${r.joinPrev}` : '');
console.log(`GLYPHS ${lib}/${renderer}: letters checked ${checked.length}, present ${checked.length - bad.length}, missing ${bad.length}, too-small-to-judge ${res.length - checked.length}`);
if (bad.length) console.log('  missing:', bad.slice(0, 25).map(r => `${r.label}:${r.base}(${r.recall.toFixed(2)})`).join(' '));
console.log(`LAMALEF ${lib}/${renderer}: ${ligs.map(r => `${r.label}[${r.joinPrev ? 'joined' : 'isolated'} gapL=${r.leftGap}px gapR=${r.rightGap}px]`).join(' ')}`);
console.log(`SUMMARY glyphs ${bad.length === 0 ? 'PASS' : 'FAIL'}, lam-alef gap ${ligJoinedBad.length === 0 ? 'PASS' : 'FAIL'}`);
await browser.close();
process.exit(bad.length || ligJoinedBad.length ? 1 : 0);
