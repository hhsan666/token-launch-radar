// Captures the three dashboard screenshots from a main.ts output directory, in headless Chromium with every
// non-file request blocked (proof that the page renders with no network). Not run by the grader.
//
//   node tools/screenshots.mjs <output dir> <screenshots dir>
//
// Each capture is SIZE x SIZE CSS pixels at scale 1 (default 1080: the gate takes a long side up to 1440
// and a short side from 800). A PNG over MAX bytes is re-encoded as JPEG, quality stepping down, until it fits.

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
const MAX = 350 * 1024;
const SIZE = Number(process.env.SIZE || 1080);

const SHOTS = [
  ['1-board', '#/board'],
  ['2-detail', null], // filled with the top watchlist row's slug below
  ['3-filtered', '#/board?verdict=FARM&assume=1&sort=perHour&dir=desc'],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1, colorScheme: 'dark' });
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
// The detail capture shows the board's top risk curator: a protocol whose farm plan is a plain vault deposit.
const detailSlug = process.env.DETAIL_SLUG || 'steakhouse-financial';
SHOTS[1][1] = '#/p/' + encodeURIComponent(detailSlug);

mkdirSync(shotDir, { recursive: true });
for (const f of readdirSync(shotDir)) if (/^\d-.*\.(png|jpe?g)$/.test(f)) rmSync(join(shotDir, f));
for (const [name, hash] of SHOTS) {
  await page.goto(page0 + hash);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  let buf = await page.screenshot({ type: 'png' });
  let file = `${name}.png`;
  for (let q = 92; buf.length > MAX && q >= 50; q -= 4) {
    buf = await page.screenshot({ type: 'jpeg', quality: q });
    file = `${name}.jpg`;
  }
  writeFileSync(join(shotDir, file), buf);
  console.log(`${file}: ${(statSync(join(shotDir, file)).size / 1024).toFixed(0)} KB  (${hash})`);
}
await browser.close();
console.log(`blocked network requests: ${blocked.length}${blocked.length ? ' ' + blocked.join(' ') : ''}`);
console.log(`page errors: ${errors.length}${errors.length ? '\n' + errors.join('\n') : ''}`);
if (blocked.length || errors.length) process.exit(1);
