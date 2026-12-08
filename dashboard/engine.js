// Launch Radar engine. main.ts runs it to write board.json; the page runs it again on the same snapshot.
//   implied value = launchValue(TVL) × tokenOdds(TVL, 7-day growth, days with no token, sector, category): kept terms
//   launchValue()  log10 market cap on TVL, fitted on the tokens that trade: what a launch would be worth
//   tokenOdds()    logistic odds that a stand-alone protocol like this one records a token
//   ladder()       candidate terms in a fixed order, each kept only if it lowers the error in both held-out
//                  tests: left out (10-fold for odds) and walk-forward (the older 60% by listing predict the newer)
//   resampleWins(), rangeHonesty(), bootstrapRanks()  redraw the test sets, test the bands, range each rank
//   verdictFor()   net = drop − fees under the reader's assumptions; FARM beats a T-bill and their hourly bar
(function (root) {
'use strict';
const PLANS = typeof module === 'object' && module.exports ? require('./plans.js') : root.RadarPlans;

const MODEL = { version: 'two-test-5', order: ['size', 'growth', 'age', 'sector', 'category', 'chains', 'placebo'], shrink_grid: [2, 8, 32, 128], folds: 10, newer_share: 0.4, refits: 100, resamples: 1000, seed: 20261114 };
const ASSUME = { deposit: 10000, weeks: 12, share: 5, fee: 1, tbill: 4, bar: 20 };
const TERM = { size: 'TVL', growth: '7-day growth', age: 'days with no token', sector: 'sector', category: 'category', chains: 'chain count', placebo: 'placebo' };

// DefiLlama categories grouped into sectors whose peers price alike.
const SECTORS = {
  'Vaults & curation': ['Risk Curators', 'Onchain Capital Allocator', 'Yield', 'Yield Aggregator', 'Liquidity Manager', 'Leveraged Farming', 'Farm', 'Options Vault', 'Indexes'],
  'Yield dollars': ['Basis Trading', 'Stablecoin Wrapper', 'CDP', 'CDP Manager', 'Dual-Token Stablecoin', 'Algo-Stables', 'Stablecoin Issuer', 'Reserve Currency'],
  'Lending & credit': ['Lending', 'Uncollateralized Lending', 'Collateral Markets', 'Collateral Management', 'Interest Rate Derivatives'],
  Trading: ['Dexs', 'Derivatives', 'Options', 'Synthetics', 'Prediction Market', 'OTC Marketplace', 'NFT Marketplace', 'Launchpad'],
  'Real-world assets': ['RWA'],
  'Staking & BTC': ['Liquid Staking', 'Liquid Restaking', 'Restaking', 'Restaked BTC', 'Staking Pool', 'Anchor BTC', 'Decentralized BTC'],
  'Chains & infra': ['Chain', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Payments', 'Privacy', 'Crypto Card Issuer', 'Token Locker', 'DOR', 'AI Agents', 'Decentralized AI', 'Governance Incentives', 'Insurance', 'CeDeFi', 'CEX'],
};
const SECTOR_OF = new Map();
for (const s of Object.keys(SECTORS)) for (const c of SECTORS[s]) SECTOR_OF.set(c, s);
const sectorOf = (cat) => (cat !== null && SECTOR_OF.get(cat)) || 'Other';
const hasToken = (p) => p.gecko_id !== null || p.symbol !== null;

// ── numbers
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const mean = (xs) => sum(xs) / (xs.length || 1);
const quantile = (xs, q) => {
  const b = [...xs].sort((x, y) => x - y), at = (b.length - 1) * q, lo = Math.floor(at);
  return b.length ? b[lo] + (b[Math.min(lo + 1, b.length - 1)] - b[lo]) * (at - lo) : 0;
};
const miss = (e) => quantile(e.map(Math.abs), 0.5); // median |log10 error|
const sq = (ps) => ps.map(([q, y]) => (q - y) ** 2); // their mean is the Brier score
const wsum = (x, w) => x.reduce((s, v, j) => s + v * w[j], 0);
const logistic = (s) => 1 / (1 + Math.exp(-s));
// AUC: the share of (records a token, records none) pairs that the odds put in the right order, ties half.
const auc = (ps) => { let s = 0, n = 0; for (const [a, u] of ps) for (const [b, v] of ps) if (u && !v) { s += a > b ? 1 : a === b ? 0.5 : 0; n++; } return s / n; };
const days = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
const bySlug = (a, b) => (a.slug < b.slug ? -1 : 1);
function solve(A, b) {
  const k = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map((r, i) => r[k] / r[i]);
}
function rng(seed) { // mulberry32: the same draws in Node and in the browser
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Older-to-newer split by listing date: the newest share is the walk-forward test set.
function walkSplit(rows) {
  const dated = rows.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at < b.listed_at ? -1 : a.listed_at > b.listed_at ? 1 : bySlug(a, b)));
  const test = dated.slice(Math.floor(dated.length * (1 - MODEL.newer_share)));
  const set = new Set(test.map((p) => p.slug));
  return { train: rows.filter((p) => !set.has(p.slug)), test, from: test[0].listed_at };
}

// ── features: the same snapshot fields feed both models
function featureSet(snap) {
  const moved = snap.protocols.filter((p) => p.change_7d !== null).map((p) => p.change_7d);
  const market = quantile(moved, 0.5);
  const ordered = [...snap.protocols].sort(bySlug);
  const other = new Map(ordered.map((p, i) => [p.slug, ordered[(i + Math.floor(ordered.length / 2)) % ordered.length]])); // placebo partner: half the list away
  const growth = (p) => (p.change_7d === null ? 0 : Math.max(-30, Math.min(30, p.change_7d - market)) / 10);
  return {
    market,
    worst: quantile(moved, 0.05), // a week worse than 95% of the snapshot's protocols: the plans' exit line
    size: (p) => [Math.log10(p.tvl_usd) - 7.5],
    growth: (p) => [growth(p)],
    age: (p) => (p.listed_at === null ? [0, 1] : [Math.log10(1 + days(p.listed_at, snap.as_of)) - 2.5, 0]),
    chains: (p) => [Math.log10(p.chains.length || 1)],
    placebo: (p) => [growth(other.get(p.slug))],
  };
}
// Sector and category enter as shrunk group statistics fitted on the training rows only (no leakage):
// a group of n rows moves its value by n/(n+k) of its gap, its category by the same rule inside the sector.
function groupStats(rows, y, k) {
  const base = mean(y), sec = {}, cat = {};
  rows.forEach((p, i) => { const s = (sec[sectorOf(p.category)] ||= [0, 0]); s[0] += y[i]; s[1]++; });
  const sEff = (s) => { const g = sec[s]; return g ? (g[0] + k * base) / (g[1] + k) : base; };
  rows.forEach((p, i) => { const c = (cat[p.category] ||= [0, 0]); c[0] += y[i]; c[1]++; });
  const cEff = (p) => { const g = cat[p.category], s = sEff(sectorOf(p.category)); return g ? (g[0] + k * s) / (g[1] + k) - s : 0; };
  return { sector: (p) => sEff(sectorOf(p.category)) - base, category: cEff };
}

// ══ launchValue() = fitValue(peers): log10 market cap on the kept terms, least squares, over traded tokens
const peerSet = (snap) => snap.protocols.filter((p) => hasToken(p) && p.mcap_usd > 0 && p.tvl_usd > 0);
function fitValue(rows, terms, k, F) {
  const y = rows.map((p) => Math.log10(p.mcap_usd));
  const plain = terms.filter((t) => t !== 'sector' && t !== 'category');
  const row = (p) => [1, ...plain.flatMap((t) => F[t](p))], X = rows.map(row);
  const n = X[0].length;
  const w = solve(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => sum(X.map((x) => x[i] * x[j])) + (i === j && i ? 1e-6 : 0))), Array.from({ length: n }, (_, i) => sum(X.map((x, r) => x[i] * y[r]))));
  const lin = (p) => wsum(row(p), w);
  const g = terms.includes('sector') || terms.includes('category') ? groupStats(rows, rows.map((p, i) => y[i] - lin(p)), k) : null;
  const f = (p) => lin(p) + (terms.includes('sector') ? g.sector(p) : 0) + (terms.includes('category') ? g.category(p) : 0);
  f.w = w;
  f.res = rows.map((p, i) => y[i] - f(p));
  return f;
}
const flatValue = (rows) => { const m = quantile(rows.map((p) => Math.log10(p.mcap_usd / p.tvl_usd)), 0.5); return (p) => Math.log10(p.tvl_usd) + m; };

// ladder(): from the baseline, try each candidate term in MODEL.order (sector and category at each shrink k)
// and keep it only if it lowers both held-out errors, a (left out or 10-fold) and b (walk-forward).
function ladder(baseline, name, score, fit, a, b) {
  let cur = score(baseline), terms = [], k = 8;
  const steps = [{ key: 'base', term: name, ...cur, kept: null }];
  for (const t of MODEL.order) {
    const grid = t === 'sector' || t === 'category' ? MODEL.shrink_grid : [k];
    const [g, s] = grid.map((g) => [g, score((r) => fit(r, [...terms, t], g))]).reduce((x, y) => (y[1][a] < x[1][a] ? y : x));
    const kept = s[a] < cur[a] && s[b] < cur[b];
    steps.push({ key: t, term: '+ ' + TERM[t] + (grid.length > 1 ? ` k${g}` : ''), ...s, kept });
    if (kept) (terms = [...terms, t]), (cur = s), (k = g);
  }
  return { terms, k, steps, final: cur };
}
// resampleWins(): share of held-out sets redrawn with replacement (same rows for both) where the kept model errs less.
function resampleWins(base, kept, err) {
  const draw = rng(MODEL.seed + 1);
  let w = 0;
  for (let i = 0; i < MODEL.resamples; i++) { const ix = base.map(() => Math.floor(draw() * base.length)); w += err(ix.map((j) => kept[j])) < err(ix.map((j) => base[j])); }
  return w / MODEL.resamples;
}
// heldOutValue(): typical miss = 10^(median |log10 error|) on tokens the fit never saw.
function heldOutValue(snap, F) {
  const rows = peerSet(snap).sort(bySlug), wf = walkSplit(rows), y = (p) => Math.log10(p.mcap_usd);
  const score = (fit) => {
    const loo = rows.map((p, i) => fit(rows.filter((_, j) => j !== i))(p) - y(p));
    const fw = fit(wf.train), walk = wf.test.map((p) => fw(p) - y(p));
    return { loo, walk, looX: 10 ** miss(loo), walkX: 10 ** miss(walk) };
  };
  const L = ladder(flatValue, 'flat multiple of TVL', score, (r, t, g) => fitValue(r, t, g, F), 'looX', 'walkX'), b = L.steps[0];
  return { n: rows.length, walkN: wf.test.length, walkFrom: wf.from, ...L, wins: [resampleWins(b.loo, L.final.loo, miss), resampleWins(b.walk, L.final.walk, miss)], wf, rows };
}
// rangeHonesty(): the band is the spread of the leave-one-out misses; each held-out set checks it.
function rangeHonesty(vt) {
  const loo = vt.final.loo.map((e) => -e), walk = vt.final.walk.map((e) => -e);
  const q = { p10: quantile(loo, 0.1), p25: quantile(loo, 0.25), p75: quantile(loo, 0.75), p90: quantile(loo, 0.9) };
  const share = (xs, lo, hi) => xs.filter((m) => m >= lo && m <= hi).length / xs.length;
  const nested = (lo, hi) => loo.filter((m, i) => { const r = loo.filter((_, j) => j !== i); return m >= quantile(r, lo) && m <= quantile(r, hi); }).length / loo.length;
  const t3 = Math.log10(3);
  return { ...q, loo: { x3: share(loo, -t3, t3), p50: nested(0.25, 0.75), p80: nested(0.1, 0.9) }, walk: { x3: share(walk, -t3, t3), p50: share(walk, q.p25, q.p75), p80: share(walk, q.p10, q.p90) } };
}

// ══ tokenOdds() = fitOdds(stand-alone rows): logistic regression of "records a token"
function fitOdds(rows, terms, k, F) {
  // Sector and category enter as the log-odds of their shrunk token share, fitted on these rows only.
  const Y = rows.map((p) => (hasToken(p) ? 1 : 0)), rate = mean(Y), logit = (x) => Math.log(x / (1 - x)), clip = (x) => Math.min(0.97, Math.max(0.03, x));
  const g = terms.includes('sector') || terms.includes('category') ? groupStats(rows, Y, k) : null;
  const row = (p) => {
    const ss = g ? clip(rate + g.sector(p)) : rate, cs = g ? clip(ss + g.category(p)) : ss;
    return [1, ...terms.flatMap((t) => (t === 'sector' ? [logit(ss) - logit(rate)] : t === 'category' ? [logit(cs) - logit(ss)] : F[t](p)))];
  };
  const X = rows.map(row), n = X[0].length;
  let w = new Array(n).fill(0);
  for (let it = 0; it < 10; it++) {
    const grad = new Array(n).fill(0), H = Array.from({ length: n }, () => new Array(n).fill(0));
    X.forEach((x, i) => {
      const pr = logistic(wsum(x, w)), r = pr * (1 - pr);
      for (let a = 0; a < n; a++) { grad[a] += (pr - Y[i]) * x[a]; for (let b = 0; b < n; b++) H[a][b] += r * x[a] * x[b]; }
    });
    for (let a = 1; a < n; a++) (grad[a] += 0.5 * w[a]), (H[a][a] += 0.5);
    const d = solve(H, grad);
    w = w.map((v, i) => v - d[i]);
  }
  const f = (p) => logistic(wsum(row(p), w));
  f.w = w;
  // Each kept term's push on the log-odds for one protocol, the intercept first: the detail view lists them.
  f.parts = (p) => {
    const x = row(p);
    let j = 1;
    return [['base', w[0]], ...terms.map((t) => { let s = 0; for (const n = j + (t === 'sector' || t === 'category' ? 1 : F[t](p).length); j < n; j++) s += x[j] * w[j]; return [t, s]; })];
  };
  return f;
}
const standAlone = (snap) => snap.protocols.filter((p) => !ruleExclusion(p)).sort(bySlug);
// heldOutOdds(): the same ladder on Brier score (mean squared error of the probability), 10-fold and walk-forward.
function heldOutOdds(snap, F) {
  const rows = standAlone(snap), wf = walkSplit(rows), y = (p) => (hasToken(p) ? 1 : 0), newest = new Set(wf.test.map((p) => p.slug));
  const score = (fit) => {
    const cvPairs = []; // [odds, outcome, newest?]
    for (let f = 0; f < MODEL.folds; f++) {
      const m = fit(rows.filter((_, i) => i % MODEL.folds !== f));
      rows.forEach((p, i) => i % MODEL.folds === f && cvPairs.push([m(p), y(p), newest.has(p.slug)]));
    }
    const m = fit(wf.train), pairs = wf.test.map((p) => [m(p), y(p)]);
    return { cv: mean(sq(cvPairs)), walk: mean(sq(pairs)), pairs, cvPairs };
  };
  const L = ladder((r) => { const rate = mean(r.map(y)); return () => rate; }, 'base rate of peers', score, (r, t, g) => fitOdds(r, t, g, F), 'cv', 'walk');
  const age = [[0, 365], [1095, 1e9]].map(([a, b]) => { const g = rows.filter((p) => p.listed_at !== null && days(p.listed_at, snap.as_of) >= a && days(p.listed_at, snap.as_of) < b); return { from: a, n: g.length, tok: g.filter(hasToken).length }; });
  const b = L.steps[0], wins = [resampleWins(sq(b.cvPairs), sq(L.final.cvPairs), mean), resampleWins(sq(b.pairs), sq(L.final.pairs), mean)];
  return { n: rows.length, walkN: wf.test.length, walkFrom: wf.from, ...L, auc: { cv: auc(L.final.cvPairs), walk: auc(L.final.pairs) }, wins, age, rows };
}

// ══ bootstrapRanks(): refit both models on resampled rows; ranks and coefficients vary as the data does
function bootstrapRanks(snap, F, vt, ot, ranked) {
  const peers = peerSet(snap).sort(bySlug), draw = rng(MODEL.seed), pick = (rows) => rows.map(() => rows[Math.floor(draw() * rows.length)]);
  const pos = ranked.map(() => []), slope = [];
  for (let b = 0; b < MODEL.refits; b++) {
    const v = fitValue(pick(peers), vt.terms, vt.k, F), o = fitOdds(pick(ot.rows), ot.terms, ot.k, F);
    slope.push(v.w[1]);
    const val = ranked.map((p) => 10 ** v(p) * o(p));
    const order = val.map((x, i) => [x, i]).sort((a, c) => c[0] - a[0]);
    order.forEach(([, i], r) => pos[i].push(r + 1));
  }
  const sd = (xs) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
  return { ranges: pos.map((r) => [Math.round(quantile(r, 0.05)), Math.round(quantile(r, 0.95))]), slopeSe: sd(slope) };
}

// ══ verdictFor(): arithmetic on one row under the reader's assumptions
function verdictFor(r, a) {
  const tx = r.totals.tx + 1; // the plan's transactions plus the withdrawal
  const hours = (r.totals.min + r.totals.weekly * a.weeks) / 60;
  const drop = r.implied * (a.share / 100) * (a.deposit / (r.tvl + a.deposit));
  const fees = tx * a.fee, carry = a.deposit * (a.tbill / 100) * (a.weeks / 52); // carry: the same deposit in a T-bill
  const net = drop - fees, perHour = net / hours, slice = r.implied * (a.deposit / (r.tvl + a.deposit)) / 100;
  const breakEven = fees / slice, tbillEven = (fees + carry) / slice; // drop shares (%) that cover the fees, and beat the T-bill
  return { drop, fees, carry, tx, hours, net, perHour, breakEven, tbillEven, call: net <= 0 ? 'SKIP' : net > carry && perHour >= a.bar ? 'FARM' : 'MARGINAL' };
}

// ══ accountAll() and boardDigest()
const BUCKETS = [['priced', 'Token trades, priced peer'], ['capless', 'Token, no usable cap'], ['staking', 'Out: liquid staking'], ['bridge', 'Out: bridge'], ['exchange', 'Out: exchange'], ['wrapped', 'Out: wrapped/staked name'], ['version', 'Out: later version'], ['family', 'Out: same name as a token'], ['watchlist', 'Ranked: watchlist'], ['parent-listed', 'Ranked: parent-listed'], ['early', 'Ranked: early, below floor']];
function accountAll(snap, rows, excluded) {
  const n = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]));
  const priced = new Set(peerSet(snap).map((p) => p.slug));
  for (const p of snap.protocols) if (hasToken(p)) n[priced.has(p.slug) ? 'priced' : 'capless']++;
  for (const e of excluded) n[e]++;
  for (const r of rows) n[r.segment]++;
  const total = sum(Object.values(n));
  return { buckets: BUCKETS.map(([k, label]) => ({ k, label, n: n[k] })), sum: total, total: snap.protocols.length, ok: total === snap.protocols.length };
}
// FNV-1a over "rank,slug,implied" lines: main.ts writes it from board.json; the page recomputes it.
function boardDigest(rows) {
  let h = 0x811c9dc5;
  for (const ch of rows.map((r) => `${r.rank},${r.slug},${r.implied}\n`).join('')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

// ══ what is not a launch of its own: the house watchlist rule restated (its parentProtocol test is the one
// the snapshot cannot show). Staked, bridged and exchange products ride on an asset or venue that already trades.
function ruleExclusion(p) {
  const c = p.category;
  if (c === 'Liquid Staking' || c === 'Liquid Restaking' || c === 'Restaked BTC') return 'staking';
  if (c === 'Bridge' || c === 'Canonical Bridge') return 'bridge';
  if (c === 'CEX') return 'exchange';
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return 'wrapped';
  if (/\s([Vv]\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return 'version';
  return null;
}
// Families: protocols sharing a first name word or slug segment; a pre-token one beside a trading token is its product.
const GENERIC = new Set('the defi finance protocol capital labs network money stable liquid staked wrapped usd bitcoin btc eth sol open smart super meta yield earn vault vaults swap lend bridge base core prime one pro'.split(' '));
const familyKeys = (p) => [...new Set([p.name.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, ''), p.slug.split('-')[0].toLowerCase()])].filter((k) => k.length >= 3 && !GENERIC.has(k));
function tokenSiblings(protocols) {
  const byKey = new Map();
  for (const p of protocols) for (const k of familyKeys(p)) (byKey.get(k) || byKey.set(k, []).get(k)).push(p);
  return new Set(protocols.filter((p) => familyKeys(p).some((k) => byKey.get(k).some((q) => q.slug !== p.slug && hasToken(q)))).map((p) => p.slug));
}

// ══ build(): the board. Segments: watchlist; parent-listed (over the floor and every rule but off the list,
// so only DefiLlama's parent link can explain it); early (below the floor, same rules). The rest: set aside.
const CACHE = new WeakMap();
function build(snap) {
  if (CACHE.has(snap)) return CACHE.get(snap);
  const F = featureSet(snap), vt = heldOutValue(snap, F), ot = heldOutOdds(snap, F), band = rangeHonesty(vt);
  const launchValue = fitValue(peerSet(snap), vt.terms, vt.k, F), tokenOdds = fitOdds(ot.rows, ot.terms, ot.k, F);
  const sib = tokenSiblings(snap.protocols), watch = new Set(snap.watchlist), picked = [], excluded = [];
  for (const p of snap.protocols) {
    if (hasToken(p)) continue;
    const out = watch.has(p.slug) ? null : ruleExclusion(p) || (sib.has(p.slug) ? 'family' : null);
    if (out) excluded.push(out);
    else picked.push({ p, segment: watch.has(p.slug) ? 'watchlist' : p.tvl_usd >= snap.floor_usd ? 'parent-listed' : 'early' });
  }
  const rows = picked.map(({ p, segment }) => {
    const lv = 10 ** launchValue(p), q = tokenOdds(p), implied = lv * q, at = (x) => Math.max(1, Math.round(implied * 10 ** x));
    const runwayDays = p.listed_at === null ? null : days(p.listed_at, snap.as_of);
    const plan = PLANS.farmPlan(p, sectorOf(p.category), runwayDays, F.market, F.worst);
    return { slug: p.slug, name: p.name, segment, sector: sectorOf(p.category), category: p.category, chains: p.chains, tvl: p.tvl_usd, change7d: p.change_7d, listedAt: p.listed_at, runwayDays, launch: lv, odds: q, implied: Math.max(1, Math.round(implied)), low: at(band.p25), high: at(band.p75), p10: at(band.p10), p90: at(band.p90), plan, totals: PLANS.totals(plan), p };
  });
  rows.sort((x, y) => y.implied - x.implied || bySlug(x, y)); // ties go to the slug: two runs write the same bytes
  rows.forEach((r, i) => (r.rank = i + 1));
  const boot = bootstrapRanks(snap, F, vt, ot, rows.map((r) => r.p));
  rows.forEach((r, i) => (r.range = boot.ranges[i]));
  const peers = peerSet(snap).sort((a, b) => b.mcap_usd - a.mcap_usd).map((p) => ({ name: p.name, symbol: p.symbol, sector: sectorOf(p.category), tvl: p.tvl_usd, mcap: p.mcap_usd, model: 10 ** launchValue(p) }));
  const out = { F, vt, ot, band, boot, launch: launchValue, odds: tokenOdds, rows, excluded, peers, account: accountAll(snap, rows, excluded), digest: boardDigest(rows) };
  CACHE.set(snap, out);
  return out;
}

const api = { MODEL, ASSUME, TERM, build, verdictFor, boardDigest, logistic, usd: PLANS.usd };
if (typeof module === 'object' && module.exports) module.exports = api;
else root.Radar = api;
})(typeof globalThis === 'object' ? globalThis : this);
