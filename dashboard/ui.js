// Launch Radar page: runs engine.js on the sealed snapshot (data.js) and shows what it returns. The board opens
// with the held-out evidence (heldOutValue, heldOutOdds, rangeHonesty, bootstrapRanks), the accounting of all
// 758 protocols (accountAll) and checks recomputed here, this table against board.json's digest included.
// Views are links: #/board?…, #/p/<slug>, #/peers, #/aside. Assumptions live in the link, never in the snapshot.
(() => {
  'use strict';
  const app = document.getElementById('app');
  const SNAP = window.SNAPSHOT, BOARD = window.BOARD_CHECK, E = window.Radar;
  if (!SNAP || !E) return void (app.innerHTML = '<p class="empty">No data.js beside the page: run main.ts first.</p>');
  const R = E.build(SNAP);
  const { vt: VT, ot: OT, band: BAND, boot: BOOT, rows: ROWS, peers: PEERS, excluded: ASIDE, account: ACC } = R;
  const BY = new Map(ROWS.map((r) => [r.slug, r]));

  // ── formatting
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const usd = E.usd;
  const money = (x, d = 0) => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  const sgn = (x, d = 1) => (x === null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d));
  const cls = (x) => (x === null ? 'mut' : x >= 0 ? 'up' : 'down');
  const pc = (x) => Math.round(x * 100) + '%';
  const ago = (d) => (d === null ? '?' : d >= 365 ? (d / 365).toFixed(1) + ' yr' : d + ' d');
  const SEG = { watchlist: 'Watchlist', 'parent-listed': 'Parent-listed', early: 'Early' };
  const seg = (s) => `<span class="seg ${s}">${SEG[s]}</span>`;
  const kept = (k) => (k === null ? '<span class="tag base">baseline</span>' : k ? '<span class="tag yes">kept</span>' : '<span class="tag no">not kept</span>');
  const call = (v) => `<span class="call ${v.call}">${v.call}</span>`;
  const count = (f) => ROWS.filter(f).length;
  const termsKept = (t) => t.steps.filter((s) => s.kept).length + '/' + (t.steps.length - 1);
  const SHORT = { size: 'TVL, log', growth: '7-day growth vs market', age: 'days with no token, log', sector: 'sector, shrunk', category: 'category, shrunk', chains: 'chain count, log', placebo: "placebo: another row's growth" };
  const label = (s, base) => (s.key === 'base' ? base : '+ ' + SHORT[s.key] + (s.k ? ` k${s.k}` : ''));

  // ── the reader's assumptions: in the URL, labelled as theirs
  const KNOBS = [['deposit', 'Deposit', 1000, 100000, 1000, (v) => usd(v)], ['weeks', 'Hold', 2, 52, 1, (v) => v + ' wk'], ['share', 'Drop to depositors', 1, 20, 0.5, (v) => v + '%'], ['fee', 'Fee a transaction', 0, 20, 0.25, (v) => '$' + v], ['tbill', 'T-bill', 0, 10, 0.5, (v) => v + '%'], ['bar', 'Your time', 0, 100, 5, (v) => '$' + v + '/h']];
  const assume = (q) => Object.fromEntries(KNOBS.map(([k]) => [k, q.has(k) ? +q.get(k) : E.ASSUME[k]]));

  // ── checks recomputed in this page from the engine's own output
  const total = ROWS.reduce((t, r) => t + r.implied, 0);
  const checks = [
    [`this table = board.json: ${ROWS.length} of ${BOARD ? BOARD.rows : '?'} rows recomputed here, digest ${R.digest}`, !!BOARD && BOARD.rows === ROWS.length && BOARD.digest === R.digest],
    [`totals equal: ${money(total)}`, !!BOARD && BOARD.total === total],
    [`ranks 1–${ROWS.length} in order, values never rise`, ROWS.every((r, i) => r.rank === i + 1 && (!i || r.implied <= ROWS[i - 1].implied))],
    [`watchlist ${SNAP.watchlist.filter((w) => BY.has(w)).length} of ${SNAP.watchlist.length} ranked`, SNAP.watchlist.every((w) => BY.has(w))],
    [`ledger ${ACC.sum} of ${ACC.total} protocols`, ACC.ok],
    ['no ranked row records a token', ROWS.every((r) => r.p.symbol === null && r.p.gecko_id === null)],
    [`a costed, timed plan on every row (${Math.min(...ROWS.map((r) => r.plan.length))}–${Math.max(...ROWS.map((r) => r.plan.length))} steps)`, ROWS.every((r) => r.plan.length >= 3 && r.plan.length <= 12)],
  ];
  const badges = () => `<div class="checks">${checks.map(([t, ok]) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${esc(t)}</span>`).join('')}</div>`;
  document.getElementById('meta').textContent = `${SNAP.source} · model ${E.MODEL.version}, refitted in this page`;

  function kpis(a) {
    const flat = VT.steps[0], v = VT.final, o = OT.final, base = OT.steps[0], farm = ROWS.filter((r) => E.verdictFor(r, a).call === 'FARM').length;
    return [
      ['Held-out miss, walk-forward', '×' + v.walkX.toFixed(2), `vs ×${flat.walkX.toFixed(2)} flat; left out ×${v.looX.toFixed(2)} vs ×${flat.looX.toFixed(2)}`],
      ['Is the printed range honest?', `${pc(BAND.walk.p50)} · ${pc(BAND.walk.p80)}`, `newer caps inside P25–75 · P10–90 (stated 50 · 80); left out ${pc(BAND.loo.p50)} · ${pc(BAND.loo.p80)}`],
      ['Token odds, Brier', o.walk.toFixed(3), `walk-forward vs ${base.walk.toFixed(3)} base; 10-fold ${o.cv.toFixed(3)} vs ${base.cv.toFixed(3)}`],
      ['Terms that survived both tests', `${termsKept(VT)} · ${termsKept(OT)}`, 'value · odds; the rest are shown, not used'],
      ['Worth farming, your scenario', `${farm} of ${ROWS.length}`, `net of fees and a ${a.tbill}% T-bill, at ${'$' + a.bar}/h or better`],
      ['Watchlist ranked', `${count((r) => r.segment === 'watchlist')} / ${SNAP.watchlist.length}`, `plus ${count((r) => r.segment === 'parent-listed')} parent-listed and ${count((r) => r.segment === 'early')} early`],
    ].map(([k, v2, e]) => `<div class="kpi"><span>${k}</span><b>${v2}</b><em>${e}</em></div>`).join('');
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
    document.getElementById('kpis').hidden = r.view !== 'board';
    if (r.view === 'p' && BY.has(r.id)) detail(BY.get(r.id), r.q);
    else if (r.view === 'peers') peers();
    else if (r.view === 'aside') aside();
    else board(r.q);
    scrollTo(0, 0);
  }
  addEventListener('hashchange', render);

  // ── the board: accounting, evidence, controls, table
  function accounting() {
    const bar = ACC.buckets.map((b, i) => `<i class="b${i}" style="width:${((b.n / ACC.total) * 100).toFixed(2)}%" title="${esc(b.label)}: ${b.n}"></i>`).join('');
    return `<section class="panel"><h2>accountAll() · all ${ACC.total} snapshot protocols, each in exactly one group: ${ROWS.length} ranked, ${ACC.buckets[0].n + ACC.buckets[1].n} record a token, ${ASIDE.length} set aside by the house's own rules</h2>
      <div class="pad"><div class="stack">${bar}</div><ul class="legend">${ACC.buckets.map((b, i) => `<li><i class="b${i}"></i>${esc(b.label)} <b>${b.n}</b></li>`).join('')}</ul>${badges()}</div></section>`;
  }
  function evidence() {
    const v = VT.steps.map((s) => `<tr class="${s.kept ? 'k' : ''}"><td>${esc(label(s, 'flat multiple of TVL'))}</td><td class="r num">×${s.looX.toFixed(2)}</td><td class="r num">×${s.walkX.toFixed(2)}</td><td>${kept(s.kept)}</td></tr>`).join('');
    const o = OT.steps.map((s) => `<tr class="${s.kept ? 'k' : ''}"><td>${esc(label(s, 'base rate of peers'))}</td><td class="r num">${s.cv.toFixed(4)} <small>${pc(s.cvRight)}</small></td><td class="r num">${s.walk.toFixed(4)} <small>${pc(s.walkRight)}</small></td><td>${kept(s.kept)}</td></tr>`).join('');
    const h = [['within ×3 of the model', 'x3', null], ['inside P25–P75', 'p50', '50%'], ['inside P10–P90', 'p80', '80%']].map(([l, k, st]) => `<tr><td>${l}${st ? ` <small>stated ${st}</small>` : ''}</td><td class="r num">${pc(BAND.loo[k])}</td><td class="r num">${pc(BAND.walk[k])}</td></tr>`).join('');
    const ages = OT.age.map((g) => `<tr><td>${g.from / 365}${g.from >= 1095 ? '+' : '–' + (g.from / 365 + 1)} yr</td><td class="r num">${g.n}</td><td class="r num">${pc(g.tok / g.n)}</td></tr>`).join('');
    return `<section class="panel ev"><h2>Out-of-sample evidence · a term is kept only if it lowers the held-out error in both tests: left out, and walk-forward (older listings predict the newer)</h2><div class="cols3">
      <div><h3>heldOutValue() · value if a token launches · typical miss on ${VT.n} traded tokens; walk-forward holds out the ${VT.walkN} listed from ${VT.walkFrom}</h3><table class="mini"><thead><tr><th>Term, added in order</th><th class="r">Left out</th><th class="r">Walk-fwd</th><th></th></tr></thead><tbody>${v}</tbody></table></div>
      <div><h3>heldOutOdds() · token odds · Brier (share called right) on ${OT.n} stand-alone protocols; walk-forward holds out the ${OT.walkN} newest</h3><table class="mini"><thead><tr><th>Term, added in order</th><th class="r">10-fold</th><th class="r">Walk-fwd</th><th></th></tr></thead><tbody>${o}</tbody></table></div>
      <div><h3>rangeHonesty() · is the printed range honest?</h3><table class="mini"><thead><tr><th>Share of real caps</th><th class="r">Left out</th><th class="r">Walk-fwd</th></tr></thead><tbody>${h}</tbody></table>
        <h3>bootstrapRanks() · ${E.MODEL.refits} refits</h3><p class="small">Size slope ${R.launch.w[1].toFixed(3)} ± ${BOOT.slopeSe.toFixed(3)}; odds terms ± ${BOOT.oddsSe.slice(1).map((x) => x.toFixed(2)).join(', ')}. Each row's 90% rank range is in the # column.</p>
        <h3>The record behind the odds</h3><table class="mini"><thead><tr><th>Tracked</th><th class="r">Protocols</th><th class="r">Record a token</th></tr></thead><tbody>${ages}</tbody></table></div></div>
      <p class="note">Reading it: on unseen tokens only TVL prices a launch; 7-day growth and days with no token fail there but help tell who records a token, so they enter through the odds. The odds are the peers' record, not a forecast.</p></section>`;
  }

  const COLS = [['rank', '# · range', (r) => r.rank], ['name', 'Protocol', (r) => r.name.toLowerCase()], ['tvl', 'TVL', (r) => r.tvl], ['change7d', '7d', (r) => (r.change7d === null ? -999 : r.change7d)], ['runwayDays', 'No token for', (r) => (r.runwayDays === null ? -1 : r.runwayDays)], ['odds', 'Token odds', (r) => r.odds], ['launch', 'If it launches', (r) => r.launch], ['implied', 'Implied value · P25–P75', (r) => r.implied], ['net', 'Verdict · net of costs', (r) => r.v.net], ['perHour', 'Net / hour', (r) => r.v.perHour]];
  const LO = Math.log10(Math.min(...ROWS.map((r) => r.low))), HI = Math.log10(Math.max(...ROWS.map((r) => r.high)));
  const pos = (x) => (((Math.log10(x) - LO) / (HI - LO)) * 100).toFixed(1);
  const SECTORS = [...new Set(ROWS.map((r) => r.sector))].sort();
  const CHAINS = [...ROWS.flatMap((r) => r.chains).reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 25);
  const opt = (k, q, list, any) => `<select data-q="${k}"><option value="">${any}</option>${list.map(([v, l]) => `<option value="${esc(v)}"${q.get(k) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const inList = (q, k, v) => !q.get(k) || q.get(k).split(',').includes(v);

  function board(q) {
    const a = assume(q);
    document.getElementById('kpis').innerHTML = kpis(a);
    for (const r of ROWS) r.v = E.verdictFor(r, a);
    const key = q.get('sort') || 'rank', asc = q.get('dir') ? q.get('dir') === 'asc' : key === 'rank' || key === 'name';
    const col = COLS.find((c) => c[0] === key) || COLS[0], text = (q.get('q') || '').toLowerCase();
    const base = ROWS.filter((r) => inList(q, 'seg', r.segment) && (!q.get('sec') || r.sector === q.get('sec')) && (!q.get('chain') || r.chains.includes(q.get('chain'))) && (!text || (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().includes(text)));
    const rows = base.filter((r) => inList(q, 'verdict', r.v.call)).sort((x, y) => { const s = col[2](x), t = col[2](y); return (s < t ? -1 : s > t ? 1 : x.rank - y.rank) * (asc ? 1 : -1); });
    const shown = q.get('all') ? rows : rows.slice(0, 50), open = q.get('assume') === '1';
    const vtab = (v, l) => `<button class="tab${(q.get('verdict') || '') === v ? ' on' : ''}" data-v="${v}">${l} <b>${v ? base.filter((r) => v.split(',').includes(r.v.call)).length : base.length}</b></button>`;
    app.innerHTML = `${accounting()}${evidence()}
      <section class="panel"><div class="bar"><div class="tabs2">${vtab('', 'All')}${vtab('FARM', 'Farm')}${vtab('FARM,MARGINAL', 'Farm or marginal')}${vtab('SKIP', 'Skip')}</div>
        ${opt('seg', q, Object.entries(SEG), 'All tiers')}${opt('sec', q, SECTORS.map((s) => [s, s]), 'All sectors')}${opt('chain', q, CHAINS.map(([c, n]) => [c, `${c} (${n})`]), 'All chains')}
        <input type="search" data-q="q" placeholder="Search" value="${esc(q.get('q') || '')}"><span class="sp"></span><span class="mut"><b class="t2">${rows.length}</b> of ${ROWS.length} · ${usd(rows.reduce((t, r) => t + r.implied, 0))} implied</span><button data-x="csv">CSV</button><button data-x="json">JSON</button></div>
        <div class="assume${open ? ' open' : ''}"><button data-t>${open ? '▾' : '▸'} Your assumptions</button>${KNOBS.map(([k, l, lo, hi, st, f]) => (open ? `<label>${l} <output>${f(a[k])}</output><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${a[k]}"></label>` : `<span>${l} <b>${f(a[k])}</b></span>`)).join('')}
          <em>verdictFor(): drop = implied × share × deposit ÷ (TVL + deposit); net = drop − fees − T-bill; FARM when net per hour of work beats your time. Your assumptions, not the snapshot's; not advice.</em></div>
        <table class="grid"><thead><tr>${COLS.map(([k, l]) => `<th data-k="${k}" class="${['tvl', 'change7d', 'runwayDays', 'launch', 'perHour'].includes(k) ? 'r ' : ''}${k === key ? 'sorted' + (asc ? ' asc' : '') : ''}">${l}</th>`).join('')}</tr></thead>
        <tbody>${shown.map(rowHtml).join('') || '<tr><td colspan="10" class="empty">No protocol matches.</td></tr>'}</tbody></table>${rows.length > shown.length ? `<button class="more" data-all>Show all ${rows.length}</button>` : ''}</section>`;
    const set = (k, v) => { const n = new URLSearchParams(q); v === '' || v === null ? n.delete(k) : n.set(k, v); n.delete('all'); go('board', n); };
    app.querySelectorAll('[data-q]').forEach((el) => el.addEventListener('change', () => set(el.dataset.q, el.value.trim())));
    app.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => set('verdict', b.dataset.v)));
    app.querySelectorAll('th[data-k]').forEach((th) => th.addEventListener('click', () => { const n = new URLSearchParams(q), k = th.dataset.k; n.set('sort', k); n.set('dir', k === key ? (asc ? 'desc' : 'asc') : k === 'rank' || k === 'name' ? 'asc' : 'desc'); go('board', n); }));
    app.querySelectorAll('input[data-k]').forEach((el) => {
      const f = KNOBS.find((x) => x[0] === el.dataset.k)[5];
      el.addEventListener('input', () => (el.previousElementSibling.textContent = f(+el.value)));
      el.addEventListener('change', () => set(el.dataset.k, el.value));
    });
    app.querySelector('[data-t]').addEventListener('click', () => set('assume', open ? '' : '1'));
    const more = app.querySelector('[data-all]');
    if (more) more.addEventListener('click', () => set('all', '1'));
    app.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => save(b.dataset.x, rows, a)));
    app.querySelectorAll('tbody tr[data-s]').forEach((tr) => tr.addEventListener('click', () => go('p/' + encodeURIComponent(tr.dataset.s), q)));
  }

  function rowHtml(r) {
    const v = r.v;
    return `<tr data-s="${esc(r.slug)}"><td class="rank"><b>${r.rank}</b><small>${r.range[0]}–${r.range[1]}</small></td>
      <td class="pname"><b>${esc(r.name)}</b> ${seg(r.segment)}${r.flags.length ? ` <span class="flag" title="${esc(r.flags.join(' '))}">⚑${r.flags.length}</span>` : ''}<small>${esc(r.category || 'No category')} · ${esc(r.chains[0] || '')}${r.chains.length > 1 ? ' +' + (r.chains.length - 1) : ''}</small></td>
      <td class="r num">${usd(r.tvl)}</td><td class="r num ${cls(r.change7d)}">${sgn(r.change7d)}%</td><td class="r num">${ago(r.runwayDays)}</td>
      <td><div class="odds"><i style="width:${(r.odds * 100).toFixed(0)}%"></i></div><small class="num">${pc(r.odds)}</small></td>
      <td class="r num">${usd(r.launch)}</td>
      <td class="vcell"><span class="num">${usd(r.implied)}</span><small class="num mut">${usd(r.low)}–${usd(r.high)}</small><div class="band"><i style="left:${pos(r.low)}%;width:${(pos(r.high) - pos(r.low)).toFixed(1)}%"></i><b style="left:calc(${pos(r.implied)}% - 1px)"></b></div></td>
      <td>${call(v)} <span class="num ${cls(v.net)}">${money(v.net)}</span><small>${money(v.drop)} drop − ${money(v.fees + v.carry)} costs</small></td>
      <td class="r num ${cls(v.perHour)}">${money(v.perHour, 2)}<small>${r.plan.length} steps · ${v.hours.toFixed(1)} h</small></td></tr>`;
  }

  // Export what the table shows, with the verdict under the current assumptions.
  function save(kind, rows, a) {
    const recs = rows.map((r) => ({ rank: r.rank, rank_range: r.range.join('-'), slug: r.slug, name: r.name, segment: r.segment, tvl_usd: r.tvl, launch_value_usd: Math.round(r.launch), token_odds: +r.odds.toFixed(4), implied_value_usd: r.implied, p25_usd: r.low, p75_usd: r.high, verdict: r.v.call, drop_usd: +r.v.drop.toFixed(2), costs_usd: +(r.v.fees + r.v.carry).toFixed(2), net_usd: +r.v.net.toFixed(2), net_per_hour_usd: +r.v.perHour.toFixed(2), hours: +r.v.hours.toFixed(2), steps: r.plan.length }));
    const body = kind === 'json' ? JSON.stringify({ assumptions: a, model: E.MODEL.version, rows: recs }, null, 1) : [Object.keys(recs[0] || {}).join(','), ...recs.map((x) => Object.values(x).map((v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(','))].join('\n');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/csv' })), download: `launch-radar.${kind}` });
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── one protocol: how the figure is made, the verdict and its sensitivity, the plan with its costs
  function detail(r, q) {
    const a = assume(q), v = E.verdictFor(r, a), parts = R.odds.parts(r.p), lg = (s) => 1 / (1 + Math.exp(-s));
    let acc = 0;
    const steps = parts.map(([t, s]) => { acc += s; return `<tr><td>${t === 'base' ? 'base rate (intercept)' : '+ ' + esc(E.TERM[t])}</td><td class="r num ${cls(s)}">${sgn(s, 2)}</td><td class="r num">${pc(lg(acc))}</td></tr>`; }).join('');
    const grid = [a.share / 2, a.share, a.share * 2].map((s) => `<tr><td class="num">${s}%</td>${[a.deposit / 10, a.deposit / 3, a.deposit, a.deposit * 3].map((d) => { const x = E.verdictFor(r, { ...a, share: s, deposit: d }); return `<td class="r num ${x.call}">${money(x.net)}</td>`; }).join('')}</tr>`).join('');
    const near = PEERS.filter((p) => p.sector === r.sector).map((p) => [p, Math.abs(Math.log10(p.tvl / r.tvl))]).sort((x, y) => x[1] - y[1]).slice(0, 5).map((x) => x[0]);
    const back = q.toString() ? '?' + q : '';
    app.innerHTML = `<div class="detail"><section class="panel"><div class="pad"><a href="#/board${back}">← Board</a><p class="kick">#${r.rank} of ${ROWS.length} by implied value · rank ${r.range[0]}–${r.range[1]} across ${E.MODEL.refits} bootstrap refits</p>
        <h2 class="name">${esc(r.name)}</h2><p>${seg(r.segment)} ${call(v)} <span class="mut">${esc(r.category || 'No category')} · ${esc(r.sector)} · ${r.chains.map(esc).join(', ')}</span></p>
        <div class="facts"><div><span>TVL</span><b>${usd(r.tvl)}</b></div><div><span>7-day change</span><b class="${cls(r.change7d)}">${sgn(r.change7d)}%</b></div><div><span>Listed since</span><b>${r.listedAt || 'unknown'}</b></div><div><span>No token for</span><b>${ago(r.runwayDays)}</b></div></div></div></section>
      <section class="panel hero"><div class="pad"><span class="kick">Implied value · a model estimate</span><b class="big">${money(r.implied)}</b>
        <div class="facts"><div><span>If a token launches</span><b>${usd(r.launch)}</b></div><div><span>Token odds</span><b>${pc(r.odds)}</b></div><div><span>P25–P75</span><b>${usd(r.low)}–${usd(r.high)}</b></div><div><span>P10–P90</span><b>${usd(r.p10)}–${usd(r.p90)}</b></div></div>
        <p class="okline">✓ Recomputed in this browser; equals its board.json row (digest ${R.digest}). DefiLlama records no token for it, which is not proof it has none.</p></div></section>
      <div class="col"><section class="panel"><h2>How the figure is made</h2><table class="mini"><tbody>
        <tr><td>TVL, DefiLlama ${SNAP.as_of}</td><td class="r num" colspan="2">${usd(r.tvl)}</td></tr>
        <tr><td>launchValue(): cap = 10^(${R.launch.w[0].toFixed(3)} + ${R.launch.w[1].toFixed(3)} × (log10 TVL − 7.5)); slope ± ${BOOT.slopeSe.toFixed(3)}; held-out miss ×${VT.final.looX.toFixed(2)} left out, ×${VT.final.walkX.toFixed(2)} walk-forward</td><td class="r num" colspan="2"><b>${usd(r.launch)}</b></td></tr>
        <tr class="sub"><td>tokenOdds(): each kept term's push on the log-odds</td><td class="r">push</td><td class="r">odds so far</td></tr>${steps}
        <tr class="k"><td>Implied value = ${usd(r.launch)} × ${pc(r.odds)}; band from the held-out misses</td><td class="r num" colspan="2"><b>${usd(r.implied)}</b></td></tr></tbody></table></section>
        <section class="panel"><h2>Where it sits on the launch curve</h2><div class="pad">${curve(r)}</div></section>
        <section class="panel"><h2>Nearest priced peers · ${esc(r.sector)} · their tokens trade</h2><table class="mini"><thead><tr><th>Token</th><th class="r">TVL</th><th class="r">Cap</th><th class="r">Cap ÷ TVL</th><th class="r">Cap ÷ model</th></tr></thead><tbody>${near.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td><td class="r num">${usd(p.tvl)}</td><td class="r num">${usd(p.mcap)}</td><td class="r num">×${(p.mcap / p.tvl).toFixed(2)}</td><td class="r num">×${(p.mcap / p.model).toFixed(2)}</td></tr>`).join('')}</tbody></table></section></div>
      <div class="col"><section class="panel"><h2>Farm verdict · ${call(v)} · ${usd(a.deposit)}, ${a.share}% drop share, ${a.weeks} weeks</h2><div class="pad">
        <p class="say">${usd(a.deposit)} for ${a.weeks} weeks buys a modelled drop of ${money(v.drop, 2)} for ${money(v.fees, 2)} of fees (${v.tx} transactions at $${a.fee}) and ${money(v.carry, 2)} of T-bill forgone, over ${v.hours.toFixed(1)} h of work: net ${money(v.net, 2)}, ${money(v.perHour, 2)} an hour against your $${a.bar}. It breaks even at a ${v.breakEven.toFixed(2)}% drop share.</p>
        <table class="mini sens"><thead><tr><th>Net by drop share × deposit</th>${[a.deposit / 10, a.deposit / 3, a.deposit, a.deposit * 3].map((d) => `<th class="r">${usd(d)}</th>`).join('')}</tr></thead><tbody>${grid}</tbody></table></div></section>
        <section class="panel"><h2>Farm plan · ${r.plan.length} steps · ~${r.totals.min} min to set up, ${r.totals.weekly} min a week, ${r.totals.tx} transactions</h2><ol class="steps">${r.plan.map((s) => `<li><span class="when">${esc(s.when)}</span>${esc(s.do)}<div class="meta"><span><b>Cost</b> ${esc(s.cost)}${s.tx ? ` · ${money(s.tx * a.fee, 2)} at your fee` : ''}</span><span><b>Time</b> ${esc(s.time)}</span></div></li>`).join('')}</ol>
        <p class="note">${r.flags.map(esc).join(' ')} Not advice: farming can lose the whole deposit; no token, allocation or launch is known.</p></section></div></div>`;
  }

  // The traded peers' caps against TVL, the fitted curve with its P25–P75 band, and this protocol on it.
  function curve(r) {
    const W = 520, H = 250, L = 44, T = 10, B = 26, x0 = 6, x1 = 10.5, y0 = 4, y1 = 10.5;
    const sx = (x) => (L + ((x - x0) / (x1 - x0)) * (W - L - 8)).toFixed(1), sy = (y) => (H - B - ((y - y0) / (y1 - y0)) * (H - T - B)).toFixed(1);
    const line = (d) => [x0, x1].map((x, i) => `${i ? 'L' : 'M'}${sx(x)} ${sy(R.launch.w[0] + R.launch.w[1] * (x - 7.5) + d)}`).join(' ');
    const tick = (e) => '$' + ['1', '10', '100'][e % 3] + ['', 'K', 'M', 'B'][Math.floor(e / 3)];
    let g = '';
    for (let e = 6; e <= 10; e++) g += `<line class="gl" x1="${sx(e)}" x2="${sx(e)}" y1="${T}" y2="${H - B}"/><text x="${sx(e)}" y="${H - 8}" text-anchor="middle">${tick(e)}</text>`;
    for (let e = 4; e <= 10; e += 2) g += `<line class="gl" x1="${L}" x2="${W - 8}" y1="${sy(e)}" y2="${sy(e)}"/><text x="${L - 4}" y="${+sy(e) + 3}" text-anchor="end">${tick(e)}</text>`;
    const band = `<path class="bandp" d="${line(BAND.p75)} L${sx(x1)} ${sy(R.launch.w[0] + R.launch.w[1] * (x1 - 7.5) + BAND.p25)} L${sx(x0)} ${sy(R.launch.w[0] + R.launch.w[1] * (x0 - 7.5) + BAND.p25)} Z"/>`;
    const dots = PEERS.map((p) => `<circle class="pd" cx="${sx(Math.log10(p.tvl))}" cy="${sy(Math.log10(p.mcap))}" r="3"/>`).join('');
    const lx = sx(Math.log10(r.tvl));
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Traded peers' market cap against TVL, the fitted launch curve, and ${esc(r.name)}">${g}${band}<path class="fit" d="${line(0)}"/>${dots}
      <line class="me" x1="${lx}" x2="${lx}" y1="${sy(Math.log10(r.launch))}" y2="${sy(Math.log10(r.implied))}"/><circle class="lv" cx="${lx}" cy="${sy(Math.log10(r.launch))}" r="6"/><circle class="iv" cx="${lx}" cy="${sy(Math.log10(r.implied))}" r="5"/></svg>
      <p class="legend2"><i class="pd"></i>${PEERS.length} traded tokens at their cap <i class="fitk"></i>launchValue() curve, P25–P75 shaded <i class="lvk"></i>${esc(r.name)} if it launches <i class="ivk"></i>× ${pc(r.odds)} odds = implied</p>`;
  }

  // ── the protocols kept off the board
  function list(title, note, head, rows) {
    app.innerHTML = `<section class="panel"><h2>${title}</h2><p class="pad mut">${note}</p><table class="grid"><thead><tr>${head.map((h, i) => `<th class="${i > 1 ? 'r' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  }
  const peers = () => list(`Traded peers · ${PEERS.length} tokens with a usable market cap price launchValue()`, 'They fit the curve and are never ranked: a token that already trades is not a launch to come.', ['Token', 'Category', 'TVL', 'Market cap', 'Cap ÷ model'],
    PEERS.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td><td>${esc(p.category || '–')}</td><td class="r num">${usd(p.tvl)}</td><td class="r num">${usd(p.mcap)}</td><td class="r num">×${(p.mcap / p.model).toFixed(2)}</td></tr>`));
  const aside = () => list(`Set aside · ${ASIDE.length} record no token but are not a launch of their own`, "The house rule's name and category tests, plus protocols sharing a name with a trading token. Watchlist slugs are never set aside.", ['Protocol', 'Category', 'TVL', 'Reason'],
    ASIDE.map((e) => `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.category || '–')}</td><td class="r num">${usd(e.tvl)}</td><td class="r t2">${esc(e.why)}</td></tr>`));

  render();
})();
