// Launch Radar engine: the model, its held-out tests, the accounting and the board. main.ts runs this file
// to write board.json; the page runs the same file on the same sealed snapshot (data.js), so every number
// on screen is computed here, from the snapshot's own fields. No protocol name is special-cased.
//
//   implied value = launchValue() × tokenOdds()
//   launchValue()  what a token would be worth if one launched: market cap ~ TVL over the tokens that trade
//   tokenOdds()    how often a stand-alone protocol of this size, growth, age, sector and category records a
//                  token: logistic regression over the 442 protocols the house rules leave stand-alone
//   heldOutValue() / heldOutOdds()  every candidate term (TVL, 7-day growth, age with no token, sector,
//                  category, chain count, and a placebo: another protocol's growth) is tried in that fixed
//                  order and kept only if it lowers the error in BOTH held-out tests: leave-one-out (10-fold
//                  for odds) and walk-forward (the older 60% by listing date predict the newer 40%)
//   rangeHonesty() the printed P25–P75 / P10–P90 bands, tested on both held-out sets
//   bootstrapRanks() 100 refits on resampled data: each row's rank range and each coefficient's s.e.
//   verdictFor()   expected drop − fees − capital charge, per hour of the plan's work: FARM / MARGINAL / SKIP,
//                  under the reader's assumptions (never the snapshot's)
(function (root) {
  'use strict';
  const PLANS = typeof module === 'object' && module.exports ? require('./plans.js') : root.RadarPlans;

  const MODEL = { version: 'two-test-5', order: ['size', 'growth', 'age', 'sector', 'category', 'chains', 'placebo'], shrink_grid: [2, 8, 32, 128], folds: 10, newer_share: 0.4, refits: 100, seed: 20261114 };
  const ASSUME = { deposit: 10000, weeks: 12, share: 5, fee: 1, tbill: 4, bar: 20 };
  const TERM = { size: 'TVL, log', growth: '7-day TVL growth vs market', age: 'days tracked with no token, log', sector: 'sector effect, shrunk', category: 'category effect, shrunk', chains: 'chain count, log', placebo: "placebo: another protocol's growth" };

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
    const other = new Map(ordered.map((p, i) => [p.slug, ordered[(i + 379) % ordered.length]]));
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

  // ══ launchValue(): log10 market cap on the kept terms, least squares, over the tokens that trade ══════
  const peerSet = (snap) => snap.protocols.filter((p) => hasToken(p) && p.mcap_usd > 0 && p.tvl_usd > 0);
  function fitValue(rows, terms, k, F) {
    const y = rows.map((p) => Math.log10(p.mcap_usd));
    const plain = terms.filter((t) => t !== 'sector' && t !== 'category');
    const X = rows.map((p) => [1, ...plain.flatMap((t) => F[t](p))]);
    const n = X[0].length;
    const w = solve(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => sum(X.map((x) => x[i] * x[j])) + (i === j && i ? 1e-6 : 0))), Array.from({ length: n }, (_, i) => sum(X.map((x, r) => x[i] * y[r]))));
    const lin = (p) => [1, ...plain.flatMap((t) => F[t](p))].reduce((s, v, j) => s + v * w[j], 0);
    const g = terms.includes('sector') || terms.includes('category') ? groupStats(rows, rows.map((p, i) => y[i] - lin(p)), k) : null;
    const f = (p) => lin(p) + (g && terms.includes('sector') ? g.sector(p) : 0) + (g && terms.includes('category') ? g.category(p) : 0);
    f.w = w;
    f.res = rows.map((p, i) => y[i] - f(p));
    return f;
  }
  const flatValue = (rows) => { const m = quantile(rows.map((p) => Math.log10(p.mcap_usd / p.tvl_usd)), 0.5); return (p) => Math.log10(p.tvl_usd) + m; };

  // heldOutValue(): the ladder. Typical miss = 10^(median |log10 error|), on unseen tokens.
  function heldOutValue(snap, F) {
    const rows = peerSet(snap).sort(bySlug), wf = walkSplit(rows), y = (p) => Math.log10(p.mcap_usd);
    const score = (fit) => {
      const loo = rows.map((p, i) => fit(rows.filter((_, j) => j !== i))(p) - y(p));
      const fw = fit(wf.train), walk = wf.test.map((p) => fw(p) - y(p));
      return { loo, walk, looX: 10 ** quantile(loo.map(Math.abs), 0.5), walkX: 10 ** quantile(walk.map(Math.abs), 0.5) };
    };
    let cur = score(flatValue), terms = [], k = 8;
    const steps = [{ key: 'base', term: 'flat multiple: median cap ÷ TVL', ...cur, kept: null }];
    for (const t of MODEL.order) {
      const grid = t === 'sector' || t === 'category' ? MODEL.shrink_grid : [k];
      const tried = grid.map((g) => [g, score((r) => fitValue(r, [...terms, t], g, F))]).reduce((a, b) => (b[1].looX < a[1].looX ? b : a));
      const kept = tried[1].looX < cur.looX && tried[1].walkX < cur.walkX;
      steps.push({ key: t, k: grid.length > 1 ? tried[0] : null, term: TERM[t] + (grid.length > 1 ? `, k ${tried[0]}` : ''), ...tried[1], kept });
      if (kept) (terms = [...terms, t]), (cur = tried[1]), (k = tried[0]);
    }
    return { n: rows.length, walkN: wf.test.length, walkFrom: wf.from, terms, k, steps, final: cur, wf };
  }
  // rangeHonesty(): the band is the spread of the leave-one-out misses; each held-out set checks it.
  function rangeHonesty(vt) {
    const miss = vt.final.loo.map((e) => -e), walk = vt.final.walk.map((e) => -e);
    const q = { p10: quantile(miss, 0.1), p25: quantile(miss, 0.25), p75: quantile(miss, 0.75), p90: quantile(miss, 0.9) };
    const share = (xs, lo, hi) => xs.filter((m) => m >= lo && m <= hi).length / xs.length;
    const nested = (lo, hi) => miss.filter((m, i) => { const r = miss.filter((_, j) => j !== i); return m >= quantile(r, lo) && m <= quantile(r, hi); }).length / miss.length;
    const t3 = Math.log10(3);
    return { ...q, loo: { x3: share(miss, -t3, t3), p50: nested(0.25, 0.75), p80: nested(0.1, 0.9) }, walk: { x3: share(walk, -t3, t3), p50: share(walk, q.p25, q.p75), p80: share(walk, q.p10, q.p90) } };
  }

  // ══ tokenOdds(): logistic regression of "records a token" over the stand-alone protocols ═══════════
  function fitOdds(rows, terms, k, F) {
    // Sector and category enter as the log-odds of their shrunk token share, fitted on these rows only.
    const Y = rows.map((p) => (hasToken(p) ? 1 : 0)), rate = mean(Y), lg = (x) => Math.log(x / (1 - x)), clip = (x) => Math.min(0.97, Math.max(0.03, x));
    const g = terms.includes('sector') || terms.includes('category') ? groupStats(rows, Y, k) : null;
    const row = (p) => {
      const ss = g ? clip(rate + g.sector(p)) : rate, cs = g ? clip(ss + g.category(p)) : ss;
      return [1, ...terms.flatMap((t) => (t === 'sector' ? [lg(ss) - lg(rate)] : t === 'category' ? [lg(cs) - lg(ss)] : F[t](p)))];
    };
    const X = rows.map(row), n = X[0].length;
    let w = new Array(n).fill(0);
    for (let it = 0; it < 10; it++) {
      const grad = new Array(n).fill(0), H = Array.from({ length: n }, () => new Array(n).fill(0));
      X.forEach((x, i) => {
        const pr = 1 / (1 + Math.exp(-x.reduce((s, v, j) => s + v * w[j], 0))), r = pr * (1 - pr);
        for (let a = 0; a < n; a++) { grad[a] += (pr - Y[i]) * x[a]; for (let b = 0; b < n; b++) H[a][b] += r * x[a] * x[b]; }
      });
      for (let a = 1; a < n; a++) (grad[a] += 0.5 * w[a]), (H[a][a] += 0.5);
      const d = solve(H, grad);
      w = w.map((v, i) => v - d[i]);
    }
    const f = (p) => 1 / (1 + Math.exp(-row(p).reduce((s, v, j) => s + v * w[j], 0)));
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
    const rows = standAlone(snap), wf = walkSplit(rows), y = (p) => (hasToken(p) ? 1 : 0);
    const score = (fit) => {
      let cv = 0, right = 0;
      for (let f = 0; f < MODEL.folds; f++) {
        const m = fit(rows.filter((_, i) => i % MODEL.folds !== f));
        rows.forEach((p, i) => { if (i % MODEL.folds === f) { const q = m(p); cv += (q - y(p)) ** 2; right += (q >= 0.5) === (y(p) === 1); } });
      }
      const m = fit(wf.train), qs = wf.test.map(m);
      return { cv: cv / rows.length, cvRight: right / rows.length, walk: mean(qs.map((q, i) => (q - y(wf.test[i])) ** 2)), walkRight: mean(qs.map((q, i) => +((q >= 0.5) === (y(wf.test[i]) === 1)))) };
    };
    let cur = score((r) => { const rate = mean(r.map(y)); return () => rate; }), terms = [], k = 8;
    const steps = [{ key: 'base', term: 'base rate: share that records a token', ...cur, kept: null }];
    for (const t of MODEL.order) {
      const grid = t === 'sector' || t === 'category' ? MODEL.shrink_grid : [k];
      const tried = grid.map((g) => [g, score((r) => fitOdds(r, [...terms, t], g, F))]).reduce((a, b) => (b[1].cv < a[1].cv ? b : a));
      const kept = tried[1].cv < cur.cv && tried[1].walk < cur.walk;
      steps.push({ key: t, k: grid.length > 1 ? tried[0] : null, term: TERM[t] + (grid.length > 1 ? `, k ${tried[0]}` : ''), ...tried[1], kept });
      if (kept) (terms = [...terms, t]), (cur = tried[1]), (k = tried[0]);
    }
    const age = [[0, 365], [365, 730], [730, 1095], [1095, 1e9]].map(([a, b]) => { const g = rows.filter((p) => p.listed_at !== null && days(p.listed_at, snap.as_of) >= a && days(p.listed_at, snap.as_of) < b); return { from: a, n: g.length, tok: g.filter(hasToken).length }; });
    return { n: rows.length, tokens: rows.filter(hasToken).length, walkN: wf.test.length, walkFrom: wf.from, terms, k, steps, final: cur, age, rows };
  }

  // ══ bootstrapRanks(): refit both models on resampled rows; ranks and coefficients vary as the data does ══
  function bootstrapRanks(snap, F, vt, ot, ranked) {
    const peers = peerSet(snap).sort(bySlug), draw = rng(MODEL.seed), pick = (rows) => rows.map(() => rows[Math.floor(draw() * rows.length)]);
    const pos = ranked.map(() => []), slope = [], oddsW = [];
    for (let b = 0; b < MODEL.refits; b++) {
      const v = fitValue(pick(peers), vt.terms, vt.k, F), o = fitOdds(pick(ot.rows), ot.terms, ot.k, F);
      slope.push(v.w[1]);
      oddsW.push(o.w);
      const val = ranked.map((p) => 10 ** v(p) * o(p));
      const order = val.map((x, i) => [x, i]).sort((a, c) => c[0] - a[0]);
      order.forEach(([, i], r) => pos[i].push(r + 1));
    }
    const sd = (xs) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
    return { ranges: pos.map((r) => [Math.round(quantile(r, 0.05)), Math.round(quantile(r, 0.95))]), slopeSe: sd(slope), oddsSe: oddsW[0].map((_, j) => sd(oddsW.map((w) => w[j]))) };
  }

  // ══ verdictFor(): arithmetic on one row under the reader's assumptions ═══════════════════════════════
  function verdictFor(r, a) {
    const tx = r.totals.tx + 1; // the plan's transactions plus the withdrawal
    const hours = (r.totals.min + r.totals.weekly * a.weeks) / 60;
    const drop = r.implied * (a.share / 100) * (a.deposit / (r.tvl + a.deposit));
    const fees = tx * a.fee, carry = a.deposit * (a.tbill / 100) * (a.weeks / 52);
    const net = drop - fees - carry, perHour = net / hours;
    const breakEven = ((fees + carry) / (r.implied * (a.deposit / (r.tvl + a.deposit)))) * 100; // share needed to cover costs
    return { drop, fees, carry, tx, hours, net, perHour, breakEven, call: net <= 0 ? 'SKIP' : perHour >= a.bar ? 'FARM' : 'MARGINAL' };
  }

  // ══ accountAll() and boardDigest() ═══════════════════════════════════════════════════════════════════
  const BUCKETS = [['priced', 'Token trades, priced peer'], ['capless', 'Token, no usable cap'], ['staking', 'Out: liquid staking'], ['bridge', 'Out: bridge'], ['exchange', 'Out: exchange'], ['wrapped', 'Out: wrapped/staked name'], ['version', 'Out: later version'], ['family', 'Out: same name as a token'], ['watchlist', 'Ranked: watchlist'], ['parent-listed', 'Ranked: parent-listed'], ['early', 'Ranked: early, below floor']];
  function accountAll(snap, rows, excluded) {
    const n = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]));
    const priced = new Set(peerSet(snap).map((p) => p.slug));
    for (const p of snap.protocols) if (hasToken(p)) n[priced.has(p.slug) ? 'priced' : 'capless']++;
    for (const e of excluded) n[e.code]++;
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

  // ══ what is not a launch of its own ════════════════════════════════════════════════════════════════
  // The house watchlist rule restated (its parentProtocol test is the one the snapshot cannot show).
  function ruleExclusion(p) {
    const c = p.category;
    if (c === 'Liquid Staking' || c === 'Liquid Restaking' || c === 'Restaked BTC') return ['staking', `category ${c}: a staked product of an asset that already trades`];
    if (c === 'Bridge' || c === 'Canonical Bridge') return ['bridge', `category ${c}: a bridged product`];
    if (c === 'CEX' || /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/.test(p.name)) return ['exchange', "an exchange's wallets or product"];
    if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return ['wrapped', 'name says wrapped, staked or staking'];
    if (/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return ['version', 'name ends in a version marker'];
    return null;
  }
  // Families: protocols sharing a first name word or slug segment; a pre-token one beside a trading token is its product.
  const GENERIC = new Set('the defi finance protocol capital labs network money stable liquid staked wrapped usd bitcoin btc eth sol open smart super meta yield earn vault vaults swap lend bridge base core prime one pro'.split(' '));
  const familyKeys = (p) => [...new Set([p.name.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, ''), p.slug.split('-')[0].toLowerCase()])].filter((k) => k.length >= 3 && !GENERIC.has(k));
  function families(protocols) {
    const byKey = new Map(), out = new Map();
    for (const p of protocols) for (const k of familyKeys(p)) (byKey.get(k) || byKey.set(k, []).get(k)).push(p);
    for (const p of protocols) {
      const sib = new Map();
      for (const k of familyKeys(p)) for (const q of byKey.get(k)) if (q.slug !== p.slug) sib.set(q.slug, q);
      const list = [...sib.values()].sort(bySlug), tok = list.find(hasToken);
      out.set(p.slug, { siblings: list.map((s) => s.slug), tokenSibling: tok ? tok.name + (tok.symbol ? ` (${tok.symbol})` : '') : null });
    }
    return out;
  }
  function flagsFor(p, segment, tokenSibling, market, d) {
    const f = [], ex = p.change_7d === null ? null : p.change_7d - market;
    if (tokenSibling) f.push(`A protocol sharing its name, ${tokenSibling}, already trades.`);
    if (segment === 'parent-listed') f.push('DefiLlama files it under a parent protocol.');
    if (d === null) f.push('No listing date in the snapshot.');
    else if (d < 90) f.push(`Tracked for only ${d} days: TVL may be points-driven.`);
    if (ex !== null && ex <= -10) f.push(`TVL fell ${(-ex).toFixed(1)} points more than the market in the snapshot week.`);
    if (ex !== null && ex >= 15) f.push(`TVL grew ${ex.toFixed(1)} points faster than the market in the snapshot week.`);
    if (p.chains.length === 1) f.push(`Single chain (${p.chains[0]}).`);
    return f;
  }

  // ══ build(): the board. Segments: watchlist; parent-listed (at or above the floor, passing every name and
  // category rule, yet off the watchlist: only DefiLlama's parent link is left); early (below the floor, same
  // rules, no trading same-name sibling). Every other pre-token protocol is set aside with its reason.
  const CACHE = new WeakMap();
  function build(snap) {
    if (CACHE.has(snap)) return CACHE.get(snap);
    const F = featureSet(snap), vt = heldOutValue(snap, F), ot = heldOutOdds(snap, F), band = rangeHonesty(vt);
    const launch = fitValue(peerSet(snap), vt.terms, vt.k, F), odds = fitOdds(ot.rows, ot.terms, ot.k, F);
    const fam = families(snap.protocols), watch = new Set(snap.watchlist), picked = [], excluded = [];
    for (const p of snap.protocols) {
      if (hasToken(p)) continue;
      const f = fam.get(p.slug);
      const why = watch.has(p.slug) ? null : ruleExclusion(p) || (f.tokenSibling ? ['family', `shares its name with ${f.tokenSibling}, whose token trades`] : null);
      if (why) excluded.push({ slug: p.slug, name: p.name, category: p.category, tvl: p.tvl_usd, code: why[0], why: why[1] });
      else picked.push({ p, segment: watch.has(p.slug) ? 'watchlist' : p.tvl_usd >= snap.floor_usd ? 'parent-listed' : 'early', f });
    }
    const rows = picked.map(({ p, segment, f }) => {
      const lv = 10 ** launch(p), q = odds(p), implied = lv * q, at = (x) => Math.max(1, Math.round(implied * 10 ** x));
      const runwayDays = p.listed_at === null ? null : days(p.listed_at, snap.as_of);
      const plan = PLANS.farmPlan(p, sectorOf(p.category), runwayDays, F.market, F.worst);
      return { slug: p.slug, name: p.name, segment, sector: sectorOf(p.category), category: p.category, chains: p.chains, tvl: p.tvl_usd, change7d: p.change_7d, listedAt: p.listed_at, runwayDays, siblings: f.siblings, launch: lv, odds: q, implied: Math.max(1, Math.round(implied)), low: at(band.p25), high: at(band.p75), p10: at(band.p10), p90: at(band.p90), plan, totals: PLANS.totals(plan), flags: flagsFor(p, segment, f.tokenSibling, F.market, runwayDays), p };
    });
    rows.sort((x, y) => y.implied - x.implied || bySlug(x, y)); // ties go to the slug: two runs write the same bytes
    rows.forEach((r, i) => (r.rank = i + 1));
    const boot = bootstrapRanks(snap, F, vt, ot, rows.map((r) => r.p));
    rows.forEach((r, i) => (r.range = boot.ranges[i]));
    excluded.sort((x, y) => y.tvl - x.tvl || bySlug(x, y));
    const peers = peerSet(snap).sort((a, b) => b.mcap_usd - a.mcap_usd).map((p) => ({ slug: p.slug, name: p.name, symbol: p.symbol, category: p.category, sector: sectorOf(p.category), tvl: p.tvl_usd, mcap: p.mcap_usd, model: 10 ** launch(p) }));
    const out = { F, vt, ot, band, boot, launch, odds, rows, excluded, peers, account: accountAll(snap, rows, excluded), digest: boardDigest(rows) };
    CACHE.set(snap, out);
    return out;
  }

  const api = { MODEL, ASSUME, TERM, BUCKETS, build, verdictFor, boardDigest, sectorOf, usd: PLANS.usd, stepText: PLANS.stepText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Radar = api;
})(typeof globalThis === 'object' ? globalThis : this);
