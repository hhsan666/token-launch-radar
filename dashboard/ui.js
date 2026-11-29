// Launch Radar page: runs engine.js on the sealed snapshot (data.js) and renders what it returns. The board
// opens with the evidence (held-out tests), the accounting of all protocols and checks recomputed here,
// including this table against board.json's digest. Views are links: #/board?…, #/p/<slug>, #/peers, #/aside.
(() => {
  'use strict';
  const app = document.getElementById('app');
  const SNAP = window.SNAPSHOT, BOARD = window.BOARD_CHECK, E = window.Radar;
  if (!SNAP || !E) return void (app.innerHTML = '<p class="empty">No data.js beside the page: run main.ts first.</p>');
  const R = E.build(SNAP);
  const { vt: VT, ot: OT, rows: ROWS, peers: PEERS, excluded: ASIDE, account: ACC, fit: F } = R;
  const BY = new Map(ROWS.map((r) => [r.slug, r]));

  // ── formatting
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const usd = E.usd;
  const sgn = (x, d = 1) => (x === null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d));
  const cls = (x) => (x === null ? 'mut' : x >= 0 ? 'up' : 'down');
  const pc = (x) => Math.round(x * 100) + '%';
  const ago = (d) => (d === null ? '<span class="mut">?</span>' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd');
  const SEG = { watchlist: 'Watchlist', 'parent-listed': 'Parent-listed', early: 'Early' };
  const seg = (s) => `<span class="seg ${s}">${SEG[s]}</span>`;
  const badge = (ok) => (ok === null ? '<span class="tag base">base</span>' : ok ? '<span class="tag yes">kept</span>' : '<span class="tag no">dropped</span>');
  const money = (x, d = 0) => (x < 0 ? '−$' : '$') + Math.abs(x).toFixed(d);
  const call = (v) => `<span class="call ${v.call}">${v.call}</span>`;
  const count = (f) => ROWS.filter(f).length;

  // ── assumptions: the reader's, in the URL, never the snapshot's
  const KNOBS = [['deposit', 'Deposit', 500, 50000, 500, (v) => usd(v)], ['weeks', 'Hold', 2, 52, 1, (v) => v + ' wk'], ['share', 'Share to depositors', 1, 20, 0.5, (v) => v + '%'], ['fee', 'Fee per tx', 0, 20, 0.5, (v) => '$' + v], ['bar', 'Your bar', 0, 100, 5, (v) => '$' + v + '/h']];
  const assume = (q) => Object.fromEntries(KNOBS.map(([k]) => [k, q.has(k) ? +q.get(k) : E.ASSUME[k]]));

  // ── header, KPIs and the checks, all recomputed from the engine's output
  const used = VT.used, flat = VT.flat;
  const checks = [
    [`Table = board.json: ${ROWS.length} rows, digest ${R.digest}`, !!BOARD && BOARD.rows === ROWS.length && BOARD.digest === R.digest],
    [`${ACC.total} = ${ACC.buckets.map((b) => b.n).join(' + ')}`, ACC.ok],
    [`Watchlist ${SNAP.watchlist.filter((w) => BY.has(w)).length}/${SNAP.watchlist.length} ranked`, SNAP.watchlist.every((w) => BY.has(w))],
    [`Ranks 1–${ROWS.length}, value never rises`, ROWS.every((r, i) => r.rank === i + 1 && (!i || r.implied <= ROWS[i - 1].implied))],
    ['No ranked row records a token', ROWS.every((r) => !SNAP.protocols.find((p) => p.slug === r.slug).symbol)],
    [`${Math.min(...ROWS.map((r) => r.plan.length))}–${Math.max(...ROWS.map((r) => r.plan.length))} farm steps a row, each with cost and time`, ROWS.every((r) => r.plan.length >= 3 && r.plan.length <= 12)],
  ];
  document.getElementById('meta').textContent = `${SNAP.source} · floor ${usd(SNAP.floor_usd)} · ${E.MODEL.version}, computed in this page`;
  function kpis(a) {
    const farm = ROWS.filter((r) => E.verdict(r, a).call === 'FARM').length;
    return [
      ['Ranked pre-token', ROWS.length, `of ${SNAP.protocols.length - ACC.buckets[0].n} with no token recorded`],
      ['Watchlist', `${count((r) => r.segment === 'watchlist')}/${SNAP.watchlist.length}`, 'every house slug ranked'],
      ['Value, held-out miss', '×' + used.medianX.toFixed(2), `flat multiple ×${flat.medianX.toFixed(2)} (LOO, ${VT.n})`],
      ['Band hit rate', `${pc(VT.hit50)} · ${pc(VT.hit80)}`, 'P25–75 · P10–90, nested held-out'],
      ['Token odds, Brier', OT.brier.toFixed(3), `base rate ${OT.base.toFixed(3)}: ${pc(OT.skill)} better (10-fold)`],
      ['FARM calls', farm, 'under your assumptions below'],
    ].map(([k, v, e]) => `<div class="kpi"><span>${k}</span><b>${v}</b><em>${e}</em></div>`).join('');
  }

  // ── routing
  function route() {
    const [path, qs] = (location.hash.slice(1) || '/board').split('?');
    const parts = path.split('/').filter(Boolean);
    return { view: parts[0] || 'board', id: parts[1] ? decodeURIComponent(parts[1]) : null, q: new URLSearchParams(qs || '') };
  }
  const go = (view, q) => (location.hash = '#/' + view + (q && q.toString() ? '?' + q : ''));
  function render() {
    const r = route();
    for (const t of document.querySelectorAll('#tabs a')) t.classList.toggle('on', t.dataset.view === (r.view === 'p' ? 'board' : r.view));
    if (r.view === 'p' && BY.has(r.id)) detail(BY.get(r.id), r.q);
    else if (r.view === 'peers') peers();
    else if (r.view === 'aside') aside();
    else board(r.q);
    scrollTo(0, 0);
  }
  addEventListener('hashchange', render);

  // ── the board: evidence, accounting, assumptions, table
  function evidence() {
    const v = VT.terms.map(([n, x, ok]) => `<tr><td>${esc(n)}</td><td class="r num">×${x.medianX.toFixed(2)}</td><td class="r num">${x.mae.toFixed(3)}</td><td class="r num">${x.rho.toFixed(2)}</td><td>${badge(ok)}</td></tr>`).join('');
    let kept = OT.base;
    const o = OT.steps.map(([n, b, ok]) => { const d = b - kept; if (ok) kept = b; return `<tr><td>${esc(n)}</td><td class="r num">${b.toFixed(4)}</td><td class="r num" colspan="2">${ok === null ? '' : (d < 0 ? '−' : '+') + Math.abs(d).toFixed(4)}</td><td>${badge(ok)}</td></tr>`; }).join('');
    return `<section class="panel ev"><h2>Evidence · every term kept only if it wins out of sample</h2><table class="mini">
      <thead><tr><th>Value model · leave-one-out over ${VT.n} traded tokens</th><th class="r">Median miss</th><th class="r">|log err|</th><th class="r">Rank corr</th><th></th></tr></thead><tbody>${v}</tbody>
      <thead><tr><th>Token odds · 10-fold CV over ${OT.n} protocols</th><th class="r">Brier</th><th class="r" colspan="2">Δ (keep ≤ −0.0005)</th><th></th></tr></thead><tbody>${o}</tbody></table>
      <p class="note">Bands: ${pc(VT.hit50)} of held-out tokens fall in P25–P75 (×${(10 ** VT.p25).toFixed(2)}–×${(10 ** VT.p75).toFixed(2)}), ${pc(VT.hit80)} in P10–P90, each judged by a band built without it. Momentum (×${Math.min(...ROWS.map((r) => r.momentumX)).toFixed(2)}–×${Math.max(...ROWS.map((r) => r.momentumX)).toFixed(2)}) and runway (×${E.MODEL.runway_floor}–×1) cannot be tested on tokens that already trade: stated, bounded adjustments.</p></section>`;
  }
  function accounting() {
    const bar = ACC.buckets.map((b, i) => `<i class="b${i}" style="width:${((b.n / ACC.total) * 100).toFixed(2)}%" title="${esc(b.label)}: ${b.n}"></i>`).join('');
    const legend = ACC.buckets.map((b, i) => `<li><i class="b${i}"></i>${esc(b.label)}<b>${b.n}</b></li>`).join('');
    return `<section class="panel acc"><h2>All ${ACC.total} protocols accounted for</h2><div class="pad"><div class="stack">${bar}</div><ul class="legend2">${legend}</ul>
      <ul class="checks">${checks.map(([t, ok]) => `<li class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${esc(t)}</li>`).join('')}</ul></div></section>`;
  }
  const COLS = [['rank', '#', (r) => r.rank], ['name', 'Protocol', (r) => r.name.toLowerCase()], ['segment', 'Segment', (r) => r.segment], ['tvl', 'TVL', (r) => r.tvl], ['excess', '7d vs mkt', (r) => (r.excess === null ? -999 : r.excess)], ['implied', 'Implied value · band', (r) => r.implied], ['odds', 'Odds', (r) => r.odds], ['perHour', 'Verdict · $/h', (r) => r.v.perHour], ['plan', 'Farm plan', (r) => r.totals.min]];
  const LO = Math.log10(Math.min(...ROWS.map((r) => r.low))), HI = Math.log10(Math.max(...ROWS.map((r) => r.high)));
  const pos = (x) => (((Math.log10(x) - LO) / (HI - LO)) * 100).toFixed(1);
  const SECTORS = [...new Set(ROWS.map((r) => r.sector))].sort();
  const CHAINS = [...ROWS.flatMap((r) => r.chains).reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 25);
  const opt = (k, q, list, any) => `<select data-q="${k}"><option value="">${any}</option>${list.map(([v, l]) => `<option value="${esc(v)}"${q.get(k) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

  function board(q) {
    const a = assume(q);
    document.getElementById('kpis').innerHTML = kpis(a);
    document.getElementById('kpis').hidden = false;
    for (const r of ROWS) r.v = E.verdict(r, a);
    const key = q.get('sort') || 'rank', asc = q.get('dir') ? q.get('dir') === 'asc' : key === 'rank' || key === 'name';
    const col = COLS.find((c) => c[0] === key) || COLS[0];
    const text = (q.get('q') || '').toLowerCase();
    const rows = ROWS.filter((r) => (!q.get('seg') || q.get('seg').split(',').includes(r.segment)) && (!q.get('sec') || r.sector === q.get('sec')) && (!q.get('chain') || r.chains.includes(q.get('chain'))) && (!q.get('verdict') || r.v.call === q.get('verdict')) && (!text || (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().includes(text)))
      .sort((x, y) => { const s = col[2](x), t = col[2](y); return (s < t ? -1 : s > t ? 1 : x.rank - y.rank) * (asc ? 1 : -1); });
    const shown = q.get('all') ? rows : rows.slice(0, 40);
    const open = q.get('assume') === '1';
    app.innerHTML = `<div class="top2">${evidence()}${accounting()}</div>
      <section class="panel"><div class="bar">
        <input type="search" data-q="q" placeholder="Search" value="${esc(q.get('q') || '')}">
        ${opt('seg', q, Object.entries(SEG), 'All segments')}${opt('sec', q, SECTORS.map((s) => [s, s]), 'All sectors')}${opt('chain', q, CHAINS.map(([c, n]) => [c, `${c} (${n})`]), 'All chains')}${opt('verdict', q, ['FARM', 'MARGINAL', 'SKIP'].map((v) => [v, v]), 'All verdicts')}
        <span class="sp"></span><span class="mut"><b class="t2">${rows.length}</b> of ${ROWS.length}</span><button data-x="csv">CSV</button><button data-x="json">JSON</button></div>
        <div class="assume${open ? ' open' : ''}"><button data-t>${open ? '▾' : '▸'} Your assumptions</button>${KNOBS.map(([k, l, lo, hi, st, f]) => open ? `<label>${l} <output>${f(a[k])}</output><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${a[k]}"></label>` : `<span>${l} <b>${f(a[k])}</b></span>`).join('')}
          <em>Verdict = token odds × share × implied value × deposit ÷ TVL, minus fees, per hour of the plan's work. Not the snapshot's, not advice.</em></div>
        <table class="grid"><thead><tr>${COLS.map(([k, l]) => `<th data-k="${k}" class="${['tvl', 'excess', 'odds'].includes(k) ? 'r ' : ''}${k === key ? 'sorted' + (asc ? ' asc' : '') : ''}">${l}</th>`).join('')}</tr></thead>
        <tbody>${shown.map(rowHtml).join('') || '<tr><td colspan="9" class="empty">No protocol matches.</td></tr>'}</tbody></table>${rows.length > shown.length ? `<button class="more" data-all>Show all ${rows.length}</button>` : ''}</section>`;
    const set = (k, v) => { const n = new URLSearchParams(q); v === '' || v === null ? n.delete(k) : n.set(k, v); n.delete('all'); go('board', n); };
    app.querySelectorAll('[data-q]').forEach((el) => el.addEventListener('change', () => set(el.dataset.q, el.value.trim())));
    app.querySelectorAll('[data-k]').forEach((el) => {
      if (el.tagName === 'TH') return el.addEventListener('click', () => { const n = new URLSearchParams(q), k = el.dataset.k; n.set('sort', k); n.set('dir', k === key ? (asc ? 'desc' : 'asc') : k === 'rank' || k === 'name' ? 'asc' : 'desc'); go('board', n); });
      const knob = KNOBS.find((x) => x[0] === el.dataset.k);
      el.addEventListener('input', () => (el.previousElementSibling.textContent = knob[5](+el.value)));
      el.addEventListener('change', () => set(el.dataset.k, el.value));
    });
    app.querySelector('[data-t]').addEventListener('click', () => set('assume', open ? '' : '1'));
    const more = app.querySelector('[data-all]');
    if (more) more.addEventListener('click', () => set('all', '1'));
    app.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => save(b.dataset.x, rows, a)));
    app.querySelectorAll('tbody tr[data-s]').forEach((tr) => tr.addEventListener('click', () => go('p/' + encodeURIComponent(tr.dataset.s), q)));
  }

  function rowHtml(r) {
    return `<tr data-s="${esc(r.slug)}"><td class="rank">${r.rank}</td>
      <td class="pname"><b>${esc(r.name)}</b>${r.flags.length ? ` <span class="flag" title="${esc(r.flags.join(' '))}">⚑${r.flags.length}</span>` : ''}<small>${esc(r.category || 'No category')} · ${r.chains.length === 1 ? esc(r.chains[0]) : r.chains.length + ' chains'} · ${ago(r.runwayDays)}</small></td>
      <td>${seg(r.segment)}</td><td class="r num">${usd(r.tvl)}</td><td class="r num ${cls(r.excess)}">${sgn(r.excess)}</td>
      <td class="vcell"><span class="num">${usd(r.implied)}</span><small class="num mut">${usd(r.low)}–${usd(r.high)}</small><div class="band"><i style="left:${pos(r.low)}%;width:${(pos(r.high) - pos(r.low)).toFixed(1)}%"></i><b style="left:calc(${pos(r.implied)}% - 1px)"></b></div></td>
      <td class="r num">${pc(r.odds)}</td><td>${call(r.v)} <span class="num ${cls(r.v.perHour)}">${money(r.v.perHour)}</span></td>
      <td class="plan1">${r.plan.length} steps<small>~${r.totals.min} min · ${r.totals.tx} tx · ${r.totals.weekly} min/wk</small></td></tr>`;
  }

  // Export what the table shows, with the verdict under the current assumptions.
  function save(kind, rows, a) {
    const recs = rows.map((r) => ({ rank: r.rank, slug: r.slug, name: r.name, segment: r.segment, sector: r.sector, tvl_usd: r.tvl, implied_value_usd: r.implied, band_p25_usd: r.low, band_p75_usd: r.high, token_odds: +r.odds.toFixed(4), verdict: r.v.call, net_usd: +r.v.net.toFixed(2), net_per_hour_usd: +r.v.perHour.toFixed(2), setup_minutes: r.totals.min, transactions: r.v.tx }));
    const body = kind === 'json' ? JSON.stringify({ assumptions: a, model: E.MODEL.version, rows: recs }, null, 1) : [Object.keys(recs[0] || {}).join(','), ...recs.map((x) => Object.values(x).map((v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(','))].join('\n');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/csv' })), download: `launch-radar.${kind}` });
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── one protocol
  function detail(r, q) {
    document.getElementById('kpis').hidden = true;
    const a = assume(q), v = E.verdict(r, a);
    const steps = [['Size curve', r.base, `10^(${F.a.toFixed(3)} + ${F.b.toFixed(3)} · log10 TVL)`], [`${r.sector}`, r.base * r.sectorX, `×${r.sectorX.toFixed(2)} sector effect, k = ${VT.k}`], ['Momentum', r.base * r.sectorX * r.momentumX, r.excess === null ? '×1.00: no 7-day change' : `×${r.momentumX.toFixed(2)}: ${sgn(r.excess)} pts vs market`], ['Runway → implied', r.implied, `×${r.runwayX.toFixed(2)}: ${r.runwayDays === null ? 'date unknown' : r.runwayDays + ' days, no token'}`]];
    const lo = Math.log10(Math.min(...steps.map((s) => s[1])) / 2), hi = Math.log10(Math.max(...steps.map((s) => s[1])) * 1.1);
    const same = PEERS.filter((p) => p.sector === r.sector);
    const near = (same.length >= 3 ? same : PEERS).map((p) => [p, Math.abs(Math.log10(p.tvl / r.tvl))]).sort((x, y) => x[1] - y[1]).slice(0, 4).map((x) => x[0]);
    const back = new URLSearchParams(q);
    app.innerHTML = `<div class="detail"><section class="panel wide"><div class="dhead"><div><a href="#/board${back.toString() ? '?' + back : ''}">← Board</a> · ${seg(r.segment)} <span class="mut">rank #${r.rank} of ${ROWS.length}</span>
        <h2>${esc(r.name)}</h2><div class="t2">${esc(r.category || 'No category')} · ${esc(r.sector)} · ${r.chains.map(esc).join(', ')}</div></div>
        <div class="hero"><span>Implied value at launch</span><b>${usd(r.implied)}</b><span>P25–P75 ${usd(r.low)}–${usd(r.high)} · P10–P90 ${usd(r.p10)}–${usd(r.p90)}</span></div></div>
      <div class="facts"><div><span>TVL</span><b>${usd(r.tvl)}</b></div><div><span>7d TVL change</span><b class="${cls(r.change7d)}">${sgn(r.change7d)}%</b> <small class="mut">market ${sgn(F.market)}%</small></div><div><span>Runway, no token</span><b>${r.runwayDays === null ? 'unknown' : r.runwayDays + ' d'}</b></div><div><span>Token odds</span><b>${pc(r.odds)}</b> <small class="mut">Brier-tested</small></div><div><span>Verdict · your assumptions</span>${call(v)} <b class="num">${money(v.perHour, 1)}/h</b></div></div></section>
      <div class="col"><section class="panel"><h2>How the value is built</h2><div class="pad wf">${steps.map(([k, x, why], i) => `<div class="row${i === 3 ? ' total' : ''}"><div>${esc(k)}<small>${esc(why)}</small></div><div class="bar2"><i style="width:${Math.max(2, ((Math.log10(x) - lo) / (hi - lo)) * 100).toFixed(1)}%"></i></div><div class="num r">${usd(x)}</div></div>`).join('')}</div></section>
        <section class="panel"><h2>Verdict under your assumptions</h2><table class="mini"><tbody>
          <tr><td>Expected airdrop share: ${pc(r.odds)} odds × ${a.share}% × ${usd(r.implied)} × ${usd(a.deposit)} ÷ ${usd(r.tvl)}</td><td class="r num">$${v.expected.toFixed(2)}</td></tr>
          <tr><td>Fees: ${v.tx} transactions × $${a.fee}</td><td class="r num">−$${v.cost.toFixed(2)}</td></tr>
          <tr><td>Work: ${r.totals.min} min once + ${r.totals.weekly} min × ${a.weeks} weeks</td><td class="r num">${v.hours.toFixed(1)} h</td></tr>
          <tr class="me"><td>Net ${v.net >= 0 ? '' : '(a loss) '}and per hour, against your $${a.bar}/h bar</td><td class="r num">${money(v.net, 2)} · ${money(v.perHour, 1)}/h ${call(v)}</td></tr></tbody></table></section>
        <section class="panel"><h2>Nearest traded peers · ${esc(same.length >= 3 ? r.sector : 'all sectors')}</h2><table class="mini"><thead><tr><th>Peer</th><th class="r">TVL</th><th class="r">Mcap</th><th class="r">Mcap ÷ TVL</th></tr></thead><tbody>${near.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td><td class="r num">${usd(p.tvl)}</td><td class="r num">${usd(p.mcap)}</td><td class="r num">${p.multiple.toFixed(2)}</td></tr>`).join('')}<tr class="me"><td><b>${esc(r.name)}</b> <span class="mut">implied</span></td><td class="r num">${usd(r.tvl)}</td><td class="r num">${usd(r.implied)}</td><td class="r num">${r.perTvl.toFixed(2)}</td></tr></tbody></table></section></div>
      <div class="col"><section class="panel"><h2>Farm plan · ${r.plan.length} steps</h2><div class="totals"><div><b>~${r.totals.min} min</b><span>to set up</span></div><div><b>${r.totals.tx} + 1</b><span>transactions with exit</span></div><div><b>~${r.totals.weekly} min</b><span>a week</span></div></div>
        <ol class="steps">${r.plan.map((s) => `<li><p>${esc(s.do)}</p><div class="meta"><span><b>Cost</b> ${esc(s.cost)}</span><span><b>Time</b> ${esc(s.time)}</span></div></li>`).join('')}</ol>
        <p class="note">${r.flags.map(esc).join(' ')} Not advice: farming can lose the whole deposit; no token, allocation or launch is known.</p></section></div></div>`;
  }

  // ── the protocols kept off the board
  function list(title, note, head, rows) {
    document.getElementById('kpis').hidden = true;
    app.innerHTML = `<section class="panel"><h2>${title}</h2><p class="pad mut">${note}</p><table class="grid"><thead><tr>${head.map((h, i) => `<th class="${i > 1 && i < 4 ? 'r' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  }
  const peers = () => list(`Traded peers · ${PEERS.length} tokens that price the curve`, 'Each carries a token with a positive market cap. They fit the curve and are never ranked.', ['Protocol', 'Category', 'TVL', 'Market cap', 'vs curve'],
    [...PEERS].sort((a, b) => b.mcap - a.mcap).map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td><td>${esc(p.category || '–')}</td><td class="r num">${usd(p.tvl)}</td><td class="r num">${usd(p.mcap)}</td><td class="num ${cls(p.residual)}">×${(10 ** p.residual).toFixed(2)}</td></tr>`));
  const aside = () => list(`Set aside · ${ASIDE.length} with no token recorded, not a launch of their own`, "The house rule's name and category tests, plus protocols sharing a name with a trading token. Watchlist slugs are never set aside.", ['Protocol', 'Category', 'TVL', 'Reason'],
    ASIDE.map((e) => `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.category || '–')}</td><td class="r num">${usd(e.tvl)}</td><td class="t2">${esc(e.why)}</td></tr>`));

  render();
})();
