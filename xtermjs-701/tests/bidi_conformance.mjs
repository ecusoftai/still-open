// Runs UnicodeBidi.ts against the official BidiCharacterTest.txt
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const esbuild = require('/home/user/arabic-terminal/xterm.js/node_modules/esbuild');
const out = esbuild.buildSync({ entryPoints: ['/home/user/arabic-terminal/xterm.js/src/browser/renderer/shared/bidi/UnicodeBidi.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral' });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const lines = readFileSync('/home/user/arabic-terminal/ucd/BidiCharacterTest.txt', 'utf8').split('\n');
let pass = 0, fail = 0; const fails = [];
for (const line of lines) {
  if (!line || line.startsWith('#')) continue;
  const f = line.split(';');
  if (f.length < 5) continue;
  const cps = f[0].trim().split(/\s+/).map(h => parseInt(h, 16));
  const dir = +f[1];
  const expPara = +f[2];
  const expLevels = f[3].trim().split(/\s+/);
  const expOrder = f[4].trim() ? f[4].trim().split(/\s+/).map(Number) : [];
  const r = mod.resolveBidiLevels(cps, dir);
  let ok = r.paraLevel === expPara;
  for (let i = 0; i < cps.length && ok; i++) {
    if (expLevels[i] === 'x') continue;
    if (r.levels[i] !== +expLevels[i]) ok = false;
  }
  if (ok) {
    const lv = Array.from(r.levels);
    const order = mod.reorderVisual(lv).filter(i => expLevels[i] !== 'x');
    if (order.join(' ') !== expOrder.join(' ')) ok = false;
  }
  if (ok) pass++; else { fail++; if (fails.length < 8) fails.push({ line, got: Array.from(r.levels).join(' '), para: r.paraLevel }); }
}
console.log(JSON.stringify({ pass, fail, fails }, null, 1));
