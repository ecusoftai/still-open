// usage: node dump.mjs <lib> <renderer> <rowIndex...>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const [lib = 'before', renderer = 'dom', ...rows] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1020, height: 1400 } });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
const res = await page.evaluate((rows) => {
  const out = { cellW: window.cellW, cellH: window.cellH };
  const rowEls = document.querySelectorAll('.xterm-rows > div');
  out.rows = rows.map(r => ({ r, html: rowEls[+r]?.outerHTML }));
  return out;
}, rows);
console.log(JSON.stringify(res, null, 1));
await browser.close();
