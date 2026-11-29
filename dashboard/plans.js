// Launch Radar farm plans: what a reader does to farm one pre-token protocol, step by step. Built from the
// snapshot's facts (chains, TVL, 7-day change, days tracked, sector) and general on-chain practice only: no
// URL, date or figure the snapshot does not carry. Each step: when, what, its cost and time in words, then
// its minutes once, its transactions and its minutes a week, which the page and verdictFor() add up.
(function (root) {
  'use strict';
  const usd = (n) => (n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(0) + 'K' : '$' + Math.round(n));
  const pct = (x) => x.toFixed(Math.max(2, 1 - Math.floor(Math.log10(x)))) + '%';
  const gas = (c) => (c === 'Ethereum' ? 'Ethereum mainnet gas (the costliest tier)' : c === 'Bitcoin' ? 'a Bitcoin on-chain fee' : `${c} gas (a low-fee chain)`);
  const step = (when, d, cost, time, min = 0, tx = 0, weekly = 0) => ({ when, do: d, cost, time, min, tx, weekly });
  const totals = (plan) => plan.reduce((t, s) => ({ min: t.min + s.min, tx: t.tx + s.tx, weekly: t.weekly + s.weekly }), { min: 0, tx: 0, weekly: 0 });

  // The sector's core actions: how capital is put to work in that kind of protocol.
  function core(p, sector, ch) {
    const g = gas(ch), n = p.name;
    switch (sector) {
      case 'Vaults & curation': return [
        step('Day 0', `Pick one ${n} vault on ${ch} whose deposit asset you already hold. Read its strategy: where it allocates, its fee, whether withdrawals are instant or queued.`, 'free', '~15 min', 15),
        step('Day 0', 'Approve and deposit a test amount, withdraw it once to prove the exit, then deposit the size you chose.', `${g}: 3 transactions`, '~10 min', 10, 3),
        step('Weekly', "Check the vault's allocation: a curator moves deposits between markets, so your risk changes without a transaction of yours.", 'free', '~5 min a week', 0, 0, 5)];
      case 'Yield dollars': return [
        step('Day 0', `Get the stablecoin ${n} accepts on ${ch} and read how redemption works: instant, queued or with a cooldown.`, `a swap fee if you must convert, plus ${g}`, '~15 min', 15, 1),
        step('Day 0', `Mint ${n}'s yield-bearing dollar with a test amount, redeem it once, then mint your size and keep the receipt in the same wallet.`, `${g}: 4 transactions`, '~20 min', 20, 4),
        step('Day 1', 'Use at most one integration the app lists (a market or pool that accepts its dollar), after reading its own risk notes.', `${g}: 1 transaction`, '~15 min', 15, 1)];
      case 'Lending & credit': return [
        step('Day 0', `Supply a major asset to ${n} on ${ch}. Supplying alone carries no liquidation risk; check the market's utilisation first.`, `${g}: approve + supply`, '~10 min', 10, 2),
        step('Day 0', 'Optionally borrow a little against it, keeping the loan-to-value at a quarter of the liquidation threshold the app shows; a borrow can be liquidated.', `${g}: 1 borrow; interest on the loan`, '~5 min, then a daily glance', 5, 1),
        step('Day 0', 'Set a price alert on your collateral, or skip borrowing if you cannot watch it.', 'free', '~5 min', 5)];
      case 'Trading': return [
        step('Day 0', `Fund ${n} on ${ch} with a small balance. On a pool exchange, add liquidity to its deepest major pair instead of trading: fees accrue while you hold.`, `${g}: 2 transactions; impermanent loss on a pool`, '~15 min', 15, 2),
        step('Weekly', 'If you trade, keep leverage at 2x or less and trade only pairs you would trade anyway: volume points rarely repay fees and slippage.', 'trading fees and slippage per trade', 'a few trades a week', 0, 0, 15),
        step('Weekly', 'Keep a fee log (date, size, fee) to compare what farming costs with anything it later earns.', 'free', '~5 min a week', 0, 0, 5)];
      case 'Real-world assets': return [
        step('Day 0', `Check eligibility first: RWA products often require KYC, a jurisdiction list and a minimum ticket. Read ${n}'s terms before moving funds.`, 'free; identity documents if KYC applies', '~30 min, plus review time', 30),
        step('Day 1', `Subscribe a test amount on ${ch}, note the redemption schedule (daily, weekly or monthly windows are common), then subscribe your size.`, `${g}; any fee the terms state`, '~20 min', 20, 2),
        step('Day 1', 'Diarise the next redemption window: an RWA product can be slower to exit than a DeFi pool.', 'free', '~5 min', 5)];
      case 'Staking & BTC': return [
        step('Day 0', `Stake the asset ${n} supports on ${ch}. Read the unbonding delay first: it is how long your capital is locked when you want out.`, `${g}: approve + stake`, '~10 min, plus unbonding to exit', 10, 2),
        step('Day 0', 'Keep the receipt token in the same wallet; moving it can drop you from points tracking.', 'free', '~2 min', 2)];
      case 'Chains & infra': return [
        step('Day 0', `Bridge a small balance to ${ch} through the official bridge its docs name, keeping native gas for a few weeks of use.`, `bridge fee plus ${g}`, '~20 min', 20, 1),
        step('Weekly', `Use ${n} for what it is built for, spread over weeks rather than one burst: networks tend to reward sustained use.`, `${g} per transaction`, '~10 min a week', 0, 0, 10)];
      default: return [
        step('Day 0', `Find ${n}'s core action in its docs (deposit, stake, trade or use), do it once with a test amount on ${ch}, and exit once to prove the way out.`, `${g}: 3 transactions`, '~20 min', 20, 3),
        step('Day 0', 'Repeat the core action at your chosen size and keep the position in one wallet.', g, '~10 min', 10, 1)];
    }
  }

  function farmPlan(p, sector, runwayDays, market, worst) {
    const ch = p.chains.find((c) => c !== 'Ethereum' && c !== 'Bitcoin') || p.chains[0] || 'its home chain';
    const list = p.chains.length > 3 ? `${p.chains.slice(0, 3).join(', ')} and ${p.chains.length - 3} more` : p.chains.join(', ');
    const d7 = p.change_7d === null ? 'by an unreported amount' : (p.change_7d >= 0 ? '+' : '') + p.change_7d.toFixed(1) + '%';
    const plan = [
      step('Day 0', `Find ${p.name}'s official app through its DefiLlama listing (slug ${p.slug}) and confirm the domain on the team's own channel before connecting a wallet; never follow links from replies or DMs.`, 'free', '~10 min', 10),
      step('Day 0', `Use a dedicated wallet holding only what you will deposit. ${p.name} is listed on ${list}; start on ${ch}.`, `one transfer to ${ch} plus ${gas(ch)}`, '~10 min', 10, 1),
      step('Day 0', `Size it from the snapshot: TVL is ${usd(p.tvl_usd)}, so $1,000 is ${pct((1e3 / p.tvl_usd) * 100)} of the pool and $10,000 is ${pct((1e4 / p.tvl_usd) * 100)}. Deposit only what you can lose entirely.`, 'free', '~5 min', 5),
      ...core(p, sector, ch),
      step('Weekly', 'Log every deposit (date, amount, transaction hash) and check the app for a points page. Hold for weeks, not days: deposit programs usually weight time as well as size.', `opportunity cost of the capital in ${p.name}`, '~5 min a week, 4 weeks or more', 0, 0, 5),
      step('Exit rule', `Withdraw if TVL prints below ${usd(p.tvl_usd * (1 + worst / 100))} (${worst.toFixed(1)}% in a week, worse than 95% of this snapshot's protocols; its own last week was ${d7}, the median ${market.toFixed(1)}%), the terms change, or an exploit is reported.`, `${gas(ch)} for the withdrawal`, '~5 min', 5),
      step('If a token', 'Claim only through the official app, read every signature request, and set your sell-or-hold rule before claiming. Nothing here says a token will launch.', `${gas(ch)} for the claim`, '~10 min'),
    ];
    if (runwayDays !== null && runwayDays < 120)
      plan.splice(3, 0, step('Day 0', `Its DefiLlama record is ${runwayDays} days old: young TVL can leave as fast as it came. Start smaller and add only after a few weeks of stable TVL.`, 'free', 'revisit in 2 to 4 weeks'));
    return plan;
  }
  const stepText = (s) => `${s.when}: ${s.do} Cost: ${s.cost}. Time: ${s.time}.`.slice(0, 600).trim();

  const api = { farmPlan, totals, stepText, usd };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarPlans = api;
})(typeof globalThis === 'object' ? globalThis : this);
