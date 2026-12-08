# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hhsan666/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hhsan666/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Radar** ranks the DeFi protocols whose DefiLlama record carries no token by an implied value, `launchValue() × tokenOdds()`, in which every term was kept only because it lowered the error on unseen data in two held-out tests. It accounts for all 758 protocols in the sealed snapshot, prints how honest its value range is, and gives each ranked protocol a timed farm plan and a FARM / MARGINAL / SKIP verdict net of costs under assumptions the reader sets. It reads only `/input/snapshot.json` (DefiLlama `/protocols`, fetched 2026-11-14), runs with Node 22's standard library and no network, and writes `board.json`, a static offline dashboard and the judge's `dossier.json`.

![The board](screenshots/1-board.jpg)

Three captures, 1080 pixels wide: the board, a protocol's detail, and all 31 FARM rows under the default assumptions (from the table down).

## One engine, two runs

`dashboard/engine.js` (the model, its tests, the accounting), `dashboard/plans.js` (the farm plans) and `dashboard/ui.js` (the views and charts) run on the same snapshot; the engine and the plans run twice: in `main.ts`, which writes `board.json`, and in the page, which gets the snapshot as `data.js`. `main.ts` reads `board.json` back and writes its row count, digest (FNV-1a over rank, slug and value) and total into `data.js`; the page recomputes all three from its own run and shows whether its table is that board.

## The model and its tests

```
implied value = launchValue() × tokenOdds()
```

Candidate terms are tried in a fixed order: TVL, 7-day TVL growth against the market median, days tracked with no token, sector, category (both as shrunk group effects), chain count, and a placebo (another protocol's growth, which must not help). A term is kept only if it lowers the error in **both** tests: leave-one-out (10-fold for the odds) and walk-forward, where protocols listed earlier predict those listed later.

**launchValue()**: log market cap on the kept terms, over the 128 tokens that trade with a positive market cap. Typical miss on unseen tokens:

| Term, added in order | Left out | Walk-forward | |
| --- | --- | --- | --- |
| flat multiple: median cap ÷ TVL | ×5.07 | ×4.86 | baseline |
| + TVL, log (slope 0.522 ± 0.086) | ×3.40 | ×2.99 | kept |
| + 7-day TVL growth vs market | ×3.79 | ×3.32 | not kept |
| + days tracked with no token | ×3.48 | ×3.63 | not kept |
| + sector effect | ×3.13 | ×3.94 | not kept |
| + category effect | ×3.47 | ×2.98 | not kept |
| + chain count | ×3.80 | ×3.64 | not kept |
| + placebo | ×3.67 | ×3.17 | not kept |

Fitting the same line by least absolute deviations instead of least squares was tried: ×3.68 left out and ×2.84 walk-forward, worse on one test, so least squares stays.

**tokenOdds()**: logistic regression of "records a token" over the 442 protocols the house rules leave stand-alone (244 record one). Brier score:

| Term, added in order | 10-fold | Walk-forward | |
| --- | --- | --- | --- |
| base rate | 0.2476 | 0.3364 | baseline |
| + TVL, log | 0.2440 | 0.3318 | kept |
| + 7-day TVL growth vs market | 0.2301 | 0.2932 | kept |
| + days tracked with no token | 0.2005 | 0.2447 | kept |
| + sector effect | 0.1980 | 0.2405 | kept |
| + category effect | 0.1940 | 0.2356 | kept |
| + chain count | 0.1944 | 0.2359 | not kept |
| + placebo | 0.1943 | 0.2350 | not kept |

So TVL prices a launch, and TVL, 7-day growth and days with no token, with sector and category, tell how often such a protocol records a token. The odds are the peers' record, not a forecast. They rank a protocol that records a token above one that does not 77% of the time across 10 folds (AUC 0.77) and 62% walk-forward. Calibration on left-out protocols: across 10 folds the odds average 55% and 55% record a token (35% and 33% on the 154 newest); fitted on older listings only, the newest get 18% while 33% record one, because their age lies outside the older fit. The board's fit uses all 442.

**rangeHonesty()**: the printed band is the spread of the left-out misses, P25–P75 (×0.31 to ×4.20) and P10–P90 (×0.06 to ×8.63). Share of real caps inside it: left out 49% and 80% (stated 50% and 80%), walk-forward 55% and 74%; within ×3 of the model, 42% and 50%.

**bootstrapRanks()**: 100 refits of both models on resampled rows give the size slope its standard error (±0.086) and each row its 90% rank range, shown beside its rank.

**resampleWins()**: is a gain more than the luck of one test set? Each held-out set is redrawn 1,000 times with replacement, the same rows for the kept model and its baseline. The kept value model has the smaller typical miss on 99.7% of the left-out redraws and 96.0% of the walk-forward ones; the kept odds have the lower Brier score on all 1,000 10-fold redraws and 99.6% of the walk-forward ones.

## What it finds (all 758 protocols)

| Group | Count |
| --- | --- |
| Token trades with a usable market cap (the priced peers) | 128 |
| Token recorded, no usable market cap | 288 |
| Set aside: liquid staking 43, bridge 43, exchange 42, wrapped or staked by name 5, later version 11, shares a name with a trading token 6 | 150 |
| Ranked: the house watchlist | 40 |
| Ranked: at or above the $50M floor, passing every name and category rule, off the watchlist (filed under a parent) | 19 |
| Ranked: below the floor, same rules, no same-name trading token | 133 |

## Farm plans and the verdict

Every plan has 8 to 10 steps, each with when (Day 0, Day 1, Weekly, Exit rule, If a token), what to do, what it costs, how long it takes, and its minutes, transactions and weekly minutes. Steps come from the protocol's own facts (chains, TVL and the share of the pool a deposit is, its 7-day change, how long it has been tracked, its sector); the exit line is TVL falling by the snapshot's 5th-percentile week (−17.0%). No URL, date or figure the snapshot does not carry is made up.

`verdictFor()`: drop = implied × drop share × deposit ÷ (TVL + deposit); net = drop − transactions × fee; FARM when net beats what the same deposit earns in a T-bill and pays the reader's hourly bar, MARGINAL when it covers its fees, SKIP when it does not. The defaults ($10,000, 12 weeks, 5% drop share, $1 a transaction, 4% T-bill, $20/h) are the reader's to change with sliders and are kept in the link; under them 31 rows are FARM, 159 MARGINAL and 2 SKIP, and the board names the best four. The detail view shows six figures (at risk, fees, modelled drop, net, hands-on hours, net per hour), the drop formula with the row's numbers, a grid of net by drop share and deposit (a click on a cell applies it) and the drop shares that cover the fees and beat the T-bill. Weekly steps are marked with the number of weeks, and an all-in line adds up steps, hours, transactions and fees. Yield earned on the deposit is left out.

## The dashboard

Plain HTML, CSS and JavaScript, no framework, no external file, no network. The board opens with six summary cards, the accounting bar with its checks, the held-out tests (both term ladders, and each traded token's held-out model value against its real cap), the assumptions and the sortable, filterable table (verdict tabs, tier, sector, chain, search, show all). A row opens its detail, with links to the ranks either side: how the figure is made term by term, the verdict and its sensitivity, where it sits on the launch curve, its nearest priced peers and its plan. Every view is a link, assumptions included. Column headers explain themselves on hover; Tab and Enter sort, open rows and pick sensitivity cells. On a phone the panels stack and the table scrolls sideways. The dashboard's source is under 64 KiB, so the judge's dossier carries every file whole.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
# open out/dashboard/index.html; screenshots: node tools/screenshots.mjs out screenshots; gate re-check: node tools/gate.mjs out /path/to/snapshot.json
```

Implied values are this board's own estimate, not a forecast that any token will launch, and not investment advice. Farming carries smart-contract, custody and liquidation risk; you can lose everything you deposit.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
