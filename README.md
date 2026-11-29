# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hhsan666/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hhsan666/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Radar** ranks DeFi protocols whose DefiLlama record carries no token by what a token would be worth if the protocol's record stayed as it is, shows the held-out evidence for every term of that value, accounts for all 758 protocols in the snapshot, and gives each ranked protocol a farm plan with the cost and time of every step and a FARM / MARGINAL / SKIP verdict under assumptions the reader sets. It reads only the sealed snapshot (`/input/snapshot.json`, DefiLlama `/protocols`, fetched 2026-11-14), runs with Node 22's standard library and no network, and writes a ranked `board.json`, a static offline dashboard and the judge's `dossier.json`.

![The board](screenshots/1-board.png)

## One engine, two runs

`dashboard/engine.js` holds the model, its held-out tests, the accounting and the farm plans. `main.ts` runs it to write `board.json`; the page runs the same file on the same snapshot (written beside it as `data.js`). `main.ts` reads `board.json` back, digests its rows (FNV-1a over rank, slug and value) and writes the digest into `data.js`; the page recomputes the digest from its own run and shows whether its table is that board.

## What it finds (all 758 protocols)

| Bucket | Rule (all from the snapshot) | Count |
| --- | --- | --- |
| Token recorded | `gecko_id` or `symbol` set | 416 |
| Set aside | liquid staking or restaking (43), bridge (43), exchange by category or name (42), wrapped or staked by name (5), later version by name (11), shares its name with a trading token (6) | 150 |
| Ranked: watchlist | the house's 40 slugs | 40 |
| Ranked: parent-listed | TVL ≥ $50M, no token, passes every name and category rule, yet off the watchlist (DefiLlama files it under a parent) | 19 |
| Ranked: early | below the floor, same rules, no same-name trading token | 133 |

## The value model and its tests

```
implied = 10^(a + b·log10 TVL + sector) × momentum × runway
```

- **Size curve**: least squares of log market cap on log TVL over the 128 tokens that trade with a positive market cap (a = 3.025, b = 0.522).
- **Sector**: the peers' mean residual in the sector, shrunk by n/(n+k); k = 8 is picked from 0–32 by leave-one-out error.
- **Momentum**: 7-day TVL change minus the snapshot's median (−8.2%), capped at ±30 points, elasticity 0.5 (×0.84 to ×1.14 on this board).
- **Runway**: days tracked with no token, 0.7 for a new listing rising on a log curve to 1.0 at two years.

Each term is kept only if it lowers the leave-one-out error (each traded token's market cap predicted by a fit that never saw it):

| Value model | Median miss | Mean abs log10 error | Rank corr | |
| --- | --- | --- | --- | --- |
| Flat multiple (median mcap ÷ TVL) | ×5.07 | 0.785 | 0.42 | base |
| + size curve | ×3.40 | 0.693 | 0.40 | kept |
| + sector effect, k = 8 | ×3.26 | 0.669 | 0.44 | kept |
| + category inside the sector | ×3.55 | 0.678 | 0.42 | dropped |

The value band is the spread of those held-out misses: P25–P75 (×0.32 to ×3.31) and P10–P90 (×0.10 to ×8.60). Tested nested, each held-out token against a band built without it, 50% fall inside P25–P75 and 80% inside P10–P90. Momentum and runway cannot be tested on tokens that already trade; they are stated, bounded adjustments.

## Token odds

A ridge-penalised logistic regression of "records a token" on all 758 protocols, its terms picked by forward selection on 10-fold cross-validated Brier score (a term must lower it by at least 0.0005):

| Token odds | Brier | Change | |
| --- | --- | --- | --- |
| Base rate | 0.2484 | | base |
| + age (days tracked) | 0.2199 | −0.0286 | kept |
| + sector | 0.2092 | −0.0107 | kept |
| + chain count | 0.2092 | −0.0000 | dropped |
| + log TVL | 0.2095 | +0.0003 | dropped |

16% better than the base rate. For a pre-token protocol the odds read as: how often protocols with its age and sector carry a token.

## Farm plans and the verdict

Every plan has 8 to 10 steps; each step says what to do, what it costs, how long it takes, and carries its minutes, transactions and weekly minutes, which the page adds up. Steps come from the protocol's own facts (chains, TVL and the share of the pool a deposit is, its 7-day change against the market, how long it has been tracked, its sector) and general on-chain practice; no URL, date or figure the snapshot does not carry is made up.

The verdict is arithmetic on each row: expected = token odds × share to depositors × implied value × deposit ÷ TVL; net = expected − transactions × fee; per hour = net ÷ (setup minutes + weekly minutes × weeks). FARM when per hour clears the reader's bar, MARGINAL when net is positive, SKIP otherwise. The deposit ($5,000), weeks (12), share (5%), fee ($1 a transaction) and bar ($20/h) are the reader's assumptions, set with sliders and kept in the link; they are not from the snapshot and the verdict is not advice. CSV and JSON export what the table shows.

## The dashboard

Plain HTML, CSS and JavaScript, no framework, no external file, no network. The board opens with six summary cards, the evidence tables, the accounting bar with checks recomputed in the page (table = board.json, accounting adds up, watchlist 40/40, ranks and order, no ranked row with a token, steps per row), the assumptions and the table (sortable; filters for segment, sector, chain and verdict; search). A row opens its detail: the value built step by step, the verdict's arithmetic, the nearest traded peers and the farm plan with its totals. Traded peers and Set aside list the protocols kept off the board.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
# open out/dashboard/index.html; screenshots: node tools/screenshots.mjs out screenshots; gate re-check: node tools/gate.mjs out /path/to/snapshot.json
```

Implied values are this board's own estimate, not a forecast that any token will launch, and not investment advice. Farming carries smart-contract, custody and liquidation risk; you can lose everything you deposit.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
