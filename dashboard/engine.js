// Launch Radar engine: the model, its held-out tests, the accounting and the farm plans. main.ts runs this
// file to write board.json; the page runs the same file on the same sealed snapshot (data.js), so every
// number on screen is computed here, from the snapshot's own fields. No protocol name is special-cased.
//
//   VALUE    implied = 10^(a + b·log10 TVL + sector) × momentum × runway
//            a, b: least squares of log market cap on log TVL over the tokens that trade (the peers)
//            sector: the peers' mean residual in the sector × n/(n+k); k picked by leave-one-out
//            every term is kept only if it lowers the leave-one-out error (testValue); category was not
//            band: P25–P75 and P10–P90 of the held-out misses; their hit rates are tested nested
//   ODDS     P(a token is recorded | log TVL, sector, age, chains): logistic regression on all protocols,
//            terms picked by forward selection on 10-fold cross-validated Brier score (testOdds)
//   VERDICT  expected = odds × share to depositors × implied × deposit ÷ TVL; net = expected − fees;
//            FARM when net per hour of work clears your bar, MARGINAL when positive, SKIP otherwise.
//            The deposit, weeks, share, fee and bar are the reader's assumptions, never the snapshot's.
(function (root) {
  'use strict';

  const MODEL = { version: 'peer-curve-4', shrink_grid: [0, 1, 2, 4, 8, 16, 32], momentum_cap: 30, momentum_elasticity: 0.5, runway_floor: 0.7, runway_full_days: 730, folds: 10 };
  const ASSUME = { deposit: 5000, weeks: 12, share: 5, fee: 1, bar: 20 };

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
  const SECTOR_NAMES = [...Object.keys(SECTORS), 'Other'];
  const SECTOR_OF = new Map();
  for (const s of Object.keys(SECTORS)) for (const c of SECTORS[s]) SECTOR_OF.set(c, s);
  const sectorOf = (cat) => (cat !== null && SECTOR_OF.get(cat)) || 'Other';
  const hasToken = (p) => p.gecko_id !== null || p.symbol !== null;

  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  const quantile = (xs, q) => {
    const b = [...xs].sort((x, y) => x - y);
    const at = (b.length - 1) * q, lo = Math.floor(at);
    return b.length ? b[lo] + (b[Math.min(lo + 1, b.length - 1)] - b[lo]) * (at - lo) : 0;
  };
  const days = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
  function ols(xs, ys) {
    const mx = mean(xs), my = mean(ys);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < xs.length; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
      syy += (ys[i] - my) ** 2;
    }
    const b = sxx ? sxy / sxx : 0;
    return { a: my - b * mx, b, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
  }
  function spearman(xs, ys) {
    const rank = (v) => v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]).reduce((r, [, i], k) => ((r[i] = k), r), []);
    const rx = rank(xs), ry = rank(ys), n = xs.length;
    return 1 - (6 * rx.reduce((t, r, i) => t + (r - ry[i]) ** 2, 0)) / (n * (n * n - 1));
  }

  // ══ VALUE: the peer curve and its leave-one-out test ══════════════════════════════════════════════
  const peerSet = (snap) => snap.protocols.filter((p) => hasToken(p) && p.mcap_usd > 0 && p.tvl_usd > 0);

  // The curve and the sector effects from a set of peers; `cat` also fits a category effect inside the sector.
  function fitCore(raw, k, cat) {
    const xs = raw.map((p) => Math.log10(p.tvl_usd)), ys = raw.map((p) => Math.log10(p.mcap_usd));
    const f = ols(xs, ys);
    const res = raw.map((p, i) => ys[i] - f.a - f.b * xs[i]);
    const group = (key) => raw.reduce((g, p, i) => ((g[key(p)] ||= []).push(res[i]), g), {});
    const bySector = group((p) => sectorOf(p.category));
    f.sector = {};
    for (const s of SECTOR_NAMES) {
      const rs = bySector[s] || [];
      f.sector[s] = { n: rs.length, effect: rs.reduce((t, r) => t + r, 0) / (rs.length + k) };
    }
    f.category = {};
    if (cat) for (const [c, rs] of Object.entries(group((p) => p.category))) {
      const s = f.sector[sectorOf(c === 'null' ? null : c)].effect;
      f.category[c] = rs.reduce((t, r) => t + r - s, 0) / (rs.length + k);
    }
    f.res = res;
    return f;
  }
  const predictValue = (f, p) => f.a + f.b * Math.log10(p.tvl_usd) + f.sector[sectorOf(p.category)].effect + (f.category[p.category] || 0);

  // Each peer's market cap predicted by a fit that never saw it. A term is adopted only when it lowers the
  // mean absolute log error of the model before it; the band is the spread of these held-out misses.
  function testValue(snap) {
    const raw = peerSet(snap), actual = raw.map((p) => Math.log10(p.mcap_usd));
    const loo = (fn) => {
      const pred = raw.map((p, i) => fn(raw.filter((_, j) => j !== i), p));
      const err = pred.map((y, i) => actual[i] - y);
      const abs = err.map(Math.abs);
      return { mae: mean(abs), medianX: 10 ** quantile(abs, 0.5), rho: spearman(pred, actual), err };
    };
    const flat = loo((rest, p) => Math.log10(p.tvl_usd) + quantile(rest.map((q) => Math.log10(q.mcap_usd / q.tvl_usd)), 0.5));
    const curve = loo((rest, p) => { const f = ols(rest.map((q) => Math.log10(q.tvl_usd)), rest.map((q) => Math.log10(q.mcap_usd))); return f.a + f.b * Math.log10(p.tvl_usd); });
    const byK = MODEL.shrink_grid.map((k) => [k, loo((rest, p) => predictValue(fitCore(rest, k), p))]);
    const [k, sector] = byK.reduce((m, x) => (x[1].mae < m[1].mae ? x : m));
    const category = loo((rest, p) => predictValue(fitCore(rest, k, true), p));
    const terms = [['Flat multiple (median mcap ÷ TVL)', flat, null], ['+ size curve (log TVL slope)', curve, curve.mae < flat.mae], [`+ sector effect, k = ${k}`, sector, sector.mae < curve.mae], ['+ category inside the sector', category, category.mae < sector.mae]];
    const miss = sector.err;
    // Nested hit rate: each miss is checked against a band built from the other misses only.
    const hit = (lo, hi) => miss.filter((m, i) => { const rest = miss.filter((_, j) => j !== i); return m >= quantile(rest, lo) && m <= quantile(rest, hi); }).length / miss.length;
    return { n: raw.length, k, terms, used: sector, flat, p25: quantile(miss, 0.25), p75: quantile(miss, 0.75), p10: quantile(miss, 0.1), p90: quantile(miss, 0.9), hit50: hit(0.25, 0.75), hit80: hit(0.1, 0.9) };
  }

  // ══ ODDS: how often a protocol with this profile carries a token, tested by cross-validated Brier ══
  const ODDS_TERMS = ['age', 'sector', 'tvl', 'chains'];
  function oddsFeatures(snap) {
    const aged = snap.protocols.filter((p) => p.listed_at !== null).map((p) => Math.log10(1 + days(p.listed_at, snap.as_of)));
    const ageMean = mean(aged);
    return (p, terms) => {
      const f = [1];
      if (terms.includes('tvl')) f.push(Math.log10(p.tvl_usd) - 7.5);
      if (terms.includes('age')) f.push(p.listed_at ? Math.log10(1 + days(p.listed_at, snap.as_of)) - ageMean : 0, p.listed_at ? 0 : 1);
      if (terms.includes('chains')) f.push(Math.log10(p.chains.length || 1));
      if (terms.includes('sector')) for (const s of SECTOR_NAMES) f.push(sectorOf(p.category) === s ? 1 : 0);
      return f;
    };
  }
  // Ridge-penalised logistic regression by Newton steps (the intercept unpenalised); returns p ↦ probability.
  function fitLogit(rows, terms, feat) {
    const X = rows.map((p) => feat(p, terms)), Y = rows.map((p) => (hasToken(p) ? 1 : 0)), k = X[0].length;
    let w = new Array(k).fill(0);
    for (let it = 0; it < 12; it++) {
      const g = new Array(k).fill(0), H = Array.from({ length: k }, () => new Array(k).fill(0));
      X.forEach((x, i) => {
        const pr = 1 / (1 + Math.exp(-x.reduce((t, v, j) => t + v * w[j], 0))), r = pr * (1 - pr);
        for (let a = 0; a < k; a++) {
          g[a] += (pr - Y[i]) * x[a];
          for (let b = 0; b < k; b++) H[a][b] += r * x[a] * x[b];
        }
      });
      for (let a = 1; a < k; a++) (g[a] += w[a]), (H[a][a] += 1);
      const A = H.map((row, i) => [...row, g[i]]);
      for (let c = 0; c < k; c++) {
        let piv = c;
        for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
        [A[c], A[piv]] = [A[piv], A[c]];
        for (let r = 0; r < k; r++) if (r !== c) { const m = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= m * A[c][j]; }
      }
      w = w.map((v, i) => v - A[i][k] / A[i][i]);
    }
    return (p) => 1 / (1 + Math.exp(-feat(p, terms).reduce((t, v, j) => t + v * w[j], 0)));
  }
  function testOdds(snap) {
    const feat = oddsFeatures(snap);
    const all = [...snap.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
    const y = (p) => (hasToken(p) ? 1 : 0);
    const brier = (terms) => {
      let s = 0;
      for (let f = 0; f < MODEL.folds; f++) {
        const train = all.filter((_, i) => i % MODEL.folds !== f);
        const rate = mean(train.map(y));
        const m = terms.length ? fitLogit(train, terms, feat) : () => rate;
        all.forEach((p, i) => { if (i % MODEL.folds === f) s += (m(p) - y(p)) ** 2; });
      }
      return s / all.length;
    };
    // Forward selection: add the term that lowers the held-out Brier most; stop when none lowers it by 0.0005.
    const base = brier([]);
    const steps = [['Base rate (share of all protocols with a token)', base, null]];
    let used = [], best = base, left = [...ODDS_TERMS];
    while (left.length) {
      const tried = left.map((t) => [t, brier([...used, t])]).sort((a, b) => a[1] - b[1]);
      const [t, b] = tried[0];
      if (b > best - 0.0005) { for (const [r, rb] of tried) steps.push([`+ ${r}`, rb, false]); break; }
      steps.push([`+ ${t}`, b, true]);
      used.push(t), (best = b), (left = left.filter((x) => x !== t));
    }
    return { n: all.length, terms: used, steps, base, brier: best, skill: 1 - best / base, predict: fitLogit(all, used, feat) };
  }

  // ══ one protocol: value, odds and the verdict ═════════════════════════════════════════════════════
  function runwayFactor(d) {
    const span = 1 - MODEL.runway_floor;
    if (d === null) return MODEL.runway_floor + span / 2;
    return MODEL.runway_floor + span * Math.min(1, Math.log(1 + Math.max(0, d) / 30) / Math.log(1 + MODEL.runway_full_days / 30));
  }
  function value(p, fit, vt, asOf) {
    const base = 10 ** (fit.a + fit.b * Math.log10(p.tvl_usd));
    const sectorX = 10 ** fit.sector[sectorOf(p.category)].effect;
    const excess = p.change_7d === null ? null : Math.max(-MODEL.momentum_cap, Math.min(MODEL.momentum_cap, p.change_7d - fit.market));
    const momentumX = excess === null ? 1 : (1 + excess / 100) ** MODEL.momentum_elasticity;
    const runwayDays = p.listed_at === null ? null : days(p.listed_at, asOf);
    const runwayX = runwayFactor(runwayDays);
    const implied = base * sectorX * momentumX * runwayX;
    const at = (q) => Math.max(1, Math.round(implied * 10 ** q));
    return { base, sectorX, excess, momentumX, runwayDays, runwayX, perTvl: implied / p.tvl_usd, implied: Math.max(1, Math.round(implied)), low: at(vt.p25), high: at(vt.p75), p10: at(vt.p10), p90: at(vt.p90) };
  }
  // The verdict under the reader's assumptions: arithmetic on the row's own implied value, odds, TVL and plan.
  function verdict(r, a) {
    const tx = r.totals.tx + 1; // the plan's transactions plus the withdrawal
    const hours = (r.totals.min + r.totals.weekly * a.weeks) / 60;
    const expected = r.odds * (a.share / 100) * r.implied * (a.deposit / r.tvl);
    const net = expected - tx * a.fee;
    const perHour = net / hours;
    return { expected, cost: tx * a.fee, tx, hours, net, perHour, call: net <= 0 ? 'SKIP' : perHour >= a.bar ? 'FARM' : 'MARGINAL' };
  }

  // ══ accounting and the board check ═══════════════════════════════════════════════════════════════
  // Every snapshot protocol lands in exactly one bucket; the page re-adds them to the snapshot's count.
  const BUCKETS = [
    ['token', 'Token recorded (trades or listed)'], ['staking', 'Liquid staking or restaking product'], ['bridge', 'Bridge'], ['exchange', 'Exchange (CEX category or name)'],
    ['wrapped', 'Wrapped or staked by name'], ['version', 'Later version by name'], ['family', 'Shares a name with a trading token'],
    ['watchlist', 'Ranked: house watchlist'], ['parent-listed', 'Ranked: above floor, parent-listed'], ['early', 'Ranked: below floor, early'],
  ];
  function accounting(snap, rows, excluded) {
    const n = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]));
    n.token = snap.protocols.filter(hasToken).length;
    for (const e of excluded) n[e.code]++;
    for (const r of rows) n[r.segment]++;
    const sum = Object.values(n).reduce((t, x) => t + x, 0);
    return { buckets: BUCKETS.map(([k, label]) => ({ k, label, n: n[k] })), sum, total: snap.protocols.length, ok: sum === snap.protocols.length };
  }
  // FNV-1a over "rank,slug,implied" lines: main.ts writes it beside board.json; the page recomputes it.
  function digest(rows) {
    let h = 0x811c9dc5;
    for (const ch of rows.map((r) => `${r.rank},${r.slug},${r.implied}\n`).join('')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  }

  // ══ what is not a launch of its own ═══════════════════════════════════════════════════════════════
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
  // Families: protocols sharing a first name word or first slug segment. A pre-token protocol whose family
  // holds a trading token is treated as that token's product.
  const GENERIC = new Set('the defi finance protocol capital labs network money stable liquid staked wrapped usd bitcoin btc eth sol open smart super meta yield earn vault vaults swap lend bridge base core prime one pro'.split(' '));
  function familyKeys(p) {
    const word = p.name.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    return [...new Set([word, p.slug.split('-')[0].toLowerCase()])].filter((k) => k.length >= 3 && !GENERIC.has(k));
  }
  function families(protocols) {
    const byKey = new Map();
    for (const p of protocols) for (const k of familyKeys(p)) (byKey.get(k) || byKey.set(k, []).get(k)).push(p);
    const out = new Map();
    for (const p of protocols) {
      const sib = new Map();
      for (const k of familyKeys(p)) for (const q of byKey.get(k)) if (q.slug !== p.slug) sib.set(q.slug, q);
      const list = [...sib.values()].sort((x, y) => (x.slug < y.slug ? -1 : 1));
      const tok = list.find(hasToken);
      out.set(p.slug, { siblings: list.map((s) => s.slug), tokenSibling: tok ? tok.name + (tok.symbol ? ` (${tok.symbol})` : '') : null });
    }
    return out;
  }

  // ══ farm plans ════════════════════════════════════════════════════════════════════════════════════
  // From the snapshot's facts (chains, TVL, 7d change, runway, sector) and general on-chain practice only:
  // no URL, date or figure the snapshot does not carry. Each step: what, cost, time, then minutes once,
  // transactions and minutes a week, which the totals and the verdict add up.
  const usd = (n) => (n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(0) + 'K' : '$' + Math.round(n));
  const pct = (x) => x.toFixed(Math.max(2, 1 - Math.floor(Math.log10(x)))) + '%';
  const gas = (c) => (c === 'Ethereum' ? 'Ethereum mainnet gas (the costliest tier)' : c === 'Bitcoin' ? 'a Bitcoin on-chain fee' : `${c} gas (a low-fee chain)`);
  const step = (d, cost, time, min = 0, tx = 0, weekly = 0) => ({ do: d, cost, time, min, tx, weekly });
  const totals = (plan) => plan.reduce((t, s) => ({ min: t.min + s.min, tx: t.tx + s.tx, weekly: t.weekly + s.weekly }), { min: 0, tx: 0, weekly: 0 });

  function coreSteps(p, sector, ch) {
    const g = gas(ch), n = p.name;
    switch (sector) {
      case 'Vaults & curation': return [
        step(`Pick one ${n} vault on ${ch} whose deposit asset you already hold. Read its strategy: where it allocates, its fee, and whether withdrawals are instant or queued.`, 'free', '~15 min', 15),
        step('Approve and deposit a test amount, withdraw it once to prove the exit, then deposit the size you chose.', `${g}: 3 transactions`, '~10 min', 10, 3),
        step("Check the vault's allocation weekly: a curator moves deposits between markets, so your risk changes without a transaction of yours.", 'free', '~5 min a week', 0, 0, 5)];
      case 'Yield dollars': return [
        step(`Get the stablecoin ${n} accepts on ${ch} and read how redemption works: instant, queued or with a cooldown.`, `a swap fee if you must convert, plus ${g}`, '~15 min', 15, 1),
        step(`Mint ${n}'s yield-bearing dollar with a test amount, redeem it once, then mint your chosen size and keep the receipt in the same wallet.`, `${g}: 4 transactions`, '~20 min', 20, 4),
        step('Use at most one integration the app lists (a market or pool that accepts its dollar), after reading its own risk notes.', `${g}: 1 transaction`, '~15 min', 15, 1)];
      case 'Lending & credit': return [
        step(`Supply a major asset to ${n} on ${ch}. Supplying alone carries no liquidation risk; check the market's utilisation before you size it.`, `${g}: approve + supply`, '~10 min', 10, 2),
        step('Optionally borrow a little against it, keeping the loan-to-value at a quarter of the liquidation threshold the app shows; a borrow can be liquidated.', `${g}: 1 borrow; interest on the loan`, '~5 min, then a daily glance', 5, 1),
        step('Set a price alert on your collateral, or skip borrowing if you cannot watch it.', 'free', '~5 min', 5)];
      case 'Trading': return [
        step(`Fund ${n} on ${ch} with a small balance. On a pool exchange, add liquidity to its deepest major pair instead of trading: fees accrue while you hold.`, `${g}: 2 transactions; impermanent loss on a pool`, '~15 min', 15, 2),
        step('If you trade, keep leverage at 2x or less and trade only pairs you would trade anyway: volume points rarely repay fees and slippage.', 'trading fees and slippage per trade', 'a few trades a week', 0, 0, 15),
        step('Keep a fee log (date, size, fee) to compare what farming costs with anything it later earns.', 'free', '~5 min a week', 0, 0, 5)];
      case 'Real-world assets': return [
        step(`Check eligibility first: RWA products often require KYC, a jurisdiction list and a minimum ticket. Read ${n}'s terms before moving funds.`, 'free; identity documents if KYC applies', '~30 min, plus review time', 30),
        step(`Subscribe a test amount on ${ch}, note the redemption schedule (daily, weekly or monthly windows are common), then subscribe your size.`, `${g}; any fee the terms state`, '~20 min', 20, 2),
        step('Diarise the next redemption window: an RWA product can be slower to exit than a DeFi pool.', 'free', '~5 min', 5)];
      case 'Staking & BTC': return [
        step(`Stake the asset ${n} supports on ${ch}. Read the unbonding delay first: it is how long your capital is locked when you want out.`, `${g}: approve + stake`, '~10 min, plus unbonding to exit', 10, 2),
        step('Keep the receipt token in the same wallet; moving it can drop you from points tracking.', 'free', '~2 min', 2)];
      case 'Chains & infra': return [
        step(`Bridge a small balance to ${ch} through the official bridge its docs name, keeping native gas for a few weeks of use.`, `bridge fee plus ${g}`, '~20 min', 20, 1),
        step(`Use ${n} for what it is built for, spread over several weeks rather than one burst: networks tend to reward sustained use.`, `${g} per transaction`, '~10 min a week', 0, 0, 10)];
      default: return [
        step(`Find ${n}'s core action in its docs (deposit, stake, trade or use), do it once with a test amount on ${ch}, and exit once to prove the way out.`, `${g}: 3 transactions`, '~20 min', 20, 3),
        step('Repeat the core action at your chosen size and keep the position in one wallet.', g, '~10 min', 10, 1)];
    }
  }
  function farmPlan(p, sector, v, market) {
    const ch = p.chains.find((c) => c !== 'Ethereum' && c !== 'Bitcoin') || p.chains[0] || 'its home chain';
    const list = p.chains.length > 3 ? `${p.chains.slice(0, 3).join(', ')} and ${p.chains.length - 3} more` : p.chains.join(', ');
    const d7 = p.change_7d === null ? 'by an unreported amount' : (p.change_7d >= 0 ? '+' : '') + p.change_7d.toFixed(1) + '%';
    const plan = [
      step(`Find ${p.name}'s official app through its DefiLlama listing (slug ${p.slug}) and confirm the domain on the team's own channel before connecting a wallet; never follow links from replies or DMs.`, 'free', '~10 min', 10),
      step(`Use a dedicated wallet holding only what you will deposit. ${p.name} is listed on ${list}; start on ${ch}.`, `one transfer to ${ch} plus ${gas(ch)}`, '~10 min', 10, 1),
      step(`Size it from the snapshot: TVL is ${usd(p.tvl_usd)}, so $1,000 is ${pct((1e3 / p.tvl_usd) * 100)} of the pool and $10,000 is ${pct((1e4 / p.tvl_usd) * 100)}. Deposit only what you can lose entirely.`, 'free', '~5 min', 5),
      ...coreSteps(p, sector, ch),
      step('Log every deposit (date, amount, transaction hash) and check the app for a points page. Hold for weeks, not days: deposit programs usually weight time as well as size.', `opportunity cost of the capital in ${p.name}`, '~5 min a week, 4 weeks or more', 0, 0, 5),
      step(`Set an exit rule now: its TVL moved ${d7} in the snapshot week against a market median of ${market.toFixed(1)}%. Withdraw if TVL falls sharply in a week, the terms change, or an exploit is reported.`, `${gas(ch)} for the withdrawal`, '~5 min', 5),
      step('If a token is ever announced, claim only through the official app, read every signature request, and set your sell-or-hold rule before claiming. Nothing here says a token will launch.', `${gas(ch)} for the claim`, '~10 min'),
    ];
    if (v.runwayDays !== null && v.runwayDays < 120)
      plan.splice(3, 0, step(`Its DefiLlama record is ${v.runwayDays} days old: young TVL can leave as fast as it came. Start smaller and add only after a few weeks of stable TVL.`, 'free', 'revisit in 2 to 4 weeks'));
    return plan;
  }
  const stepText = (s) => `${s.do} Cost: ${s.cost}. Time: ${s.time}.`.slice(0, 600).trim();

  // ══ the board ═════════════════════════════════════════════════════════════════════════════════════
  function flagsFor(p, v, fit, tokenSibling, segment) {
    const f = [];
    const ex = p.change_7d === null ? null : p.change_7d - fit.market;
    if (tokenSibling) f.push(`A protocol sharing its name, ${tokenSibling}, already trades: a token may already cover it.`);
    if (segment === 'parent-listed') f.push('DefiLlama files it under a parent protocol (the only watchlist rule it fails).');
    if (v.runwayDays === null) f.push('No listing date in the snapshot: runway set to the midpoint.');
    else if (v.runwayDays < 90) f.push(`Tracked for only ${v.runwayDays} days: TVL may be points-driven.`);
    if (ex !== null && ex <= -10) f.push(`TVL fell ${(-ex).toFixed(1)} points more than the market in the snapshot week.`);
    if (ex !== null && ex >= 15) f.push(`TVL grew ${ex.toFixed(1)} points faster than the market in the snapshot week.`);
    if (ex === null) f.push('No 7-day change reported: momentum left neutral.');
    if (p.chains.length === 1) f.push(`Single chain (${p.chains[0]}): its fate is tied to that chain.`);
    return f;
  }

  // Segments: watchlist (the house list), parent-listed (at or above the floor, passing every name and
  // category rule, yet off the watchlist: only DefiLlama's parent link is left), early (below the floor,
  // same rules, no trading same-name sibling). Every other pre-token protocol is set aside with its reason.
  const CACHE = new WeakMap();
  function build(snap) {
    if (CACHE.has(snap)) return CACHE.get(snap);
    const raw = peerSet(snap);
    const vt = testValue(snap);
    const fit = fitCore(raw, vt.k);
    fit.market = quantile(snap.protocols.filter((p) => p.change_7d !== null).map((p) => p.change_7d), 0.5);
    const ot = testOdds(snap);
    const fam = families(snap.protocols);
    const watch = new Set(snap.watchlist);
    const picked = [], excluded = [];
    for (const p of snap.protocols) {
      if (hasToken(p)) continue;
      const f = fam.get(p.slug);
      const why = watch.has(p.slug) ? null : ruleExclusion(p) || (f.tokenSibling ? ['family', `shares its name with ${f.tokenSibling}, whose token trades`] : null);
      if (why) excluded.push({ slug: p.slug, name: p.name, category: p.category, tvl: p.tvl_usd, code: why[0], why: why[1] });
      else picked.push({ p, segment: watch.has(p.slug) ? 'watchlist' : p.tvl_usd >= snap.floor_usd ? 'parent-listed' : 'early', f });
    }
    const rows = picked.map(({ p, segment, f }) => {
      const v = value(p, fit, vt, snap.as_of);
      const sector = sectorOf(p.category);
      const plan = farmPlan(p, sector, v, fit.market);
      return Object.assign({ slug: p.slug, name: p.name, segment, sector, category: p.category, chains: p.chains, tvl: p.tvl_usd, change7d: p.change_7d, listedAt: p.listed_at, siblings: f.siblings }, v, {
        odds: ot.predict(p), plan, totals: totals(plan), flags: flagsFor(p, v, fit, f.tokenSibling, segment),
      });
    });
    // Rank by implied value; ties go to the slug so two runs write the same bytes.
    rows.sort((x, y) => y.implied - x.implied || (x.slug < y.slug ? -1 : 1));
    rows.forEach((r, i) => (r.rank = i + 1));
    excluded.sort((x, y) => y.tvl - x.tvl || (x.slug < y.slug ? -1 : 1));
    const peers = raw.map((p, i) => ({ slug: p.slug, name: p.name, symbol: p.symbol, category: p.category, sector: sectorOf(p.category), tvl: p.tvl_usd, mcap: p.mcap_usd, multiple: p.mcap_usd / p.tvl_usd, residual: fit.res[i] }));
    const out = { fit, vt, ot, rows, excluded, peers, account: accounting(snap, rows, excluded), digest: digest(rows) };
    CACHE.set(snap, out);
    return out;
  }

  const api = { MODEL, ASSUME, SECTORS, BUCKETS, build, verdict, digest, stepText, usd };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Radar = api;
})(typeof globalThis === 'object' ? globalThis : this);
