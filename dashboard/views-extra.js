// Launch Radar extras: the CSV and JSON export of what the board shows, and the lists of the protocols kept
// off it (the traded peers that price launchValue(), and the ones set aside with their reason).
(function (root) {
  'use strict';
  root.RadarExtras = ({ app, E, PEERS, ASIDE, esc, usd }) => {
    // Export what the table shows, with the verdict under the current assumptions.
    function save(kind, rows, a) {
      const recs = rows.map((r) => ({ rank: r.rank, rank_range: r.range.join('-'), slug: r.slug, name: r.name, segment: r.segment, tvl_usd: r.tvl, launch_value_usd: Math.round(r.launch), token_odds: +r.odds.toFixed(4), implied_value_usd: r.implied, p25_usd: r.low, p75_usd: r.high, verdict: r.v.call, drop_usd: +r.v.drop.toFixed(2), fees_usd: +r.v.fees.toFixed(2), tbill_usd: +r.v.carry.toFixed(2), net_usd: +r.v.net.toFixed(2), net_per_hour_usd: +r.v.perHour.toFixed(2), hours: +r.v.hours.toFixed(2), steps: r.plan.length }));
      const body = kind === 'json' ? JSON.stringify({ assumptions: a, model: E.MODEL.version, rows: recs }, null, 1) : [Object.keys(recs[0] || {}).join(','), ...recs.map((x) => Object.values(x).map((v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(','))].join('\n');
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/csv' })), download: `launch-radar.${kind}` });
      link.click();
      URL.revokeObjectURL(link.href);
    }

    // ── the protocols kept off the board
    function list(title, note, head, rows) {
      app.innerHTML = `<section class="panel"><h2>${title}</h2><p class="pad mut">${note}</p><table class="grid"><thead><tr>${head.map((h, i) => `<th class="${i > 1 ? 'r' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
    }
    const peers = () => list(`Traded peers · ${PEERS.length} tokens with a usable market cap price launchValue()`, 'They fit the curve and are never ranked: a token that already trades is not a launch to come.', ['Token', 'Category', 'TVL', 'Market cap', 'Cap ÷ model'],
      PEERS.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td><td>${esc(p.category || '–')}</td><td class="r num">${usd(p.tvl)}</td><td class="r num">${usd(p.mcap)}</td><td class="r num">×${(p.mcap / p.model).toFixed(2)}</td></tr>`));
    const aside = () => list(`Set aside · ${ASIDE.length} record no token but are not a launch of their own`, "The house rule's name and category tests, plus protocols sharing a name with a trading token. Watchlist slugs are never set aside.", ['Protocol', 'Category', 'TVL', 'Reason'],
      ASIDE.map((e) => `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.category || '–')}</td><td class="r num">${usd(e.tvl)}</td><td class="r t2">${esc(e.why)}</td></tr>`));
    return { save, peers, aside };
  };
})(typeof globalThis === 'object' ? globalThis : this);
