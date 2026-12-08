// Captures the three dashboard screenshots (the board, a protocol's detail, a filtered view) from a main.ts
// output directory, in headless Chromium with every non-file request blocked (proof that the page renders with
// no network). Not run by the grader.
//
//   node tools/screenshots.mjs <output dir> <screenshots dir>
//
// Each capture is WIDTH x HEIGHT CSS pixels at scale 1 (default 1080 x 1440, portrait: the gate takes a long
// side up to 1440 and a short side from 800). A capture with a start selector begins at that element's panel,
// as if scrolled there: the FARM list starts at the table so every FARM row fits. Each is a PNG if one fits in
// MAX bytes, else the best JPEG quality that does: the rules ask 300 to 350 KB a screenshot, and three at MAX
// keep the dossier under its 1.5 MiB.

import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [outDir, shotDir] = process.argv.slice(2).map((p) => resolve(p));
if (!outDir || !shotDir) {
  console.error('usage: node tools/screenshots.mjs <output dir> <screenshots dir>');
  process.exit(2);
}
const page0 = pathToFileURL(join(outDir, 'dashboard', 'index.html')).href;
const MAX = 350_000; // bytes: inside 300 to 350 KB however a KB is counted
const WIDTH = Number(process.env.WIDTH || 1080);
const HEIGHT = Number(process.env.HEIGHT || 1440);

const SHOTS = [
  ['1-board', '#/board'],
  ['2-detail', null], // filled below with the row that nets the most per hour under the default assumptions
  ['3-filtered', '#/board?verdict=FARM&assume=1&sort=perHour&dir=desc', '.bar'],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: 'dark' });
const blocked = [];
await ctx.route('**/*', (route) => {
  const url = route.request().url();
  if (url.startsWith('file:')) return route.continue();
  blocked.push(url);
  return route.abort();
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(page0 + '#/board');
// The detail capture shows the row with the best net per hour under the default assumptions (a FARM call).
const detailSlug = process.env.DETAIL_SLUG || (await page.evaluate(() => {
  const R = window.Radar.build(window.SNAPSHOT);
  return R.rows.map((r) => [r, window.Radar.verdictFor(r, window.Radar.ASSUME)]).sort((a, b) => b[1].perHour - a[1].perHour)[0][0].slug;
}));
SHOTS[1][1] = '#/p/' + encodeURIComponent(detailSlug);

mkdirSync(shotDir, { recursive: true });
for (const f of readdirSync(shotDir)) if (/^\d-.*\.(png|jpe?g)$/.test(f)) rmSync(join(shotDir, f));
for (const [name, hash, from] of SHOTS) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT });
  await page.goto(page0 + hash);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  // A view shorter than HEIGHT is captured at its own height, never under the gate's 800-pixel short side.
  const top = from ? await page.evaluate((sel) => Math.floor(document.querySelector(sel).closest('section').getBoundingClientRect().top + window.scrollY - 10), from) : 0;
  const h = Math.max(800, Math.min(HEIGHT, await page.evaluate(() => Math.ceil(document.querySelector('.foot').getBoundingClientRect().bottom + 12)) - top));
  if (h !== HEIGHT && !from) await page.setViewportSize({ width: WIDTH, height: h });
  const opt = from ? { fullPage: true, clip: { x: 0, y: top, width: WIDTH, height: h } } : {};
  let buf = await page.screenshot({ type: 'png', ...opt });
  let file = `${name}.png`;
  for (let q = 98; buf.length > MAX && q >= 50; q -= 2) {
    buf = await page.screenshot({ type: 'jpeg', quality: q, ...opt });
    file = `${name}.jpg`;
  }
  writeFileSync(join(shotDir, file), buf);
  console.log(`${file}: ${(statSync(join(shotDir, file)).size / 1024).toFixed(0)} KB  (${hash})`);
}
await browser.close();
console.log(`blocked network requests: ${blocked.length}${blocked.length ? ' ' + blocked.join(' ') : ''}`);
console.log(`page errors: ${errors.length}${errors.length ? '\n' + errors.join('\n') : ''}`);
if (blocked.length || errors.length) process.exit(1);
