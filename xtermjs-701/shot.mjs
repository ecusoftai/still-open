// usage: node shot.mjs <lib> <renderer> <out.png> [ref]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/user/arabic-terminal/xterm.js/node_modules/playwright');
const [lib = 'before', renderer = 'dom', out = 'shot.png', ref = '0'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1020, height: 1400 }, deviceScaleFactor: 1 });
page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text()); });
page.on('pageerror', e => console.error('pageerror:', e.message));
await page.goto(`http://127.0.0.1:8765/demo.html?lib=${lib}&renderer=${renderer}&ref=${ref}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
if (ref !== '1') { await page.evaluate(() => window.term.focus()); await page.waitForTimeout(150); }
const el = await page.$(ref === '1' ? 'body' : '#term');
await (ref === '1' ? page.screenshot({ path: out, fullPage: true }) : el.screenshot({ path: out }));
console.log('saved', out);
await browser.close();
