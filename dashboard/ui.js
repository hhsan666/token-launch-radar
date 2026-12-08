// Launch Radar page: draws what engine.js computes on the sealed snapshot (data.js), checks and charts included.
// Views are links (#/board?…, #/p/<slug>); the reader's assumptions live in the link.
(() => {
'use strict';
const app = document.getElementById('app'), KPIS = document.getElementById('kpis');
const SNAP = window.SNAPSHOT, BOARD = window.BOARD_CHECK, E = window.Radar;
if (!SNAP || !E) return void (app.innerHTML = '<p class="empty">No data.js beside the page: run main.ts first.</p>');
const R = E.build(SNAP);
const { vt: VT, ot: OT, band: BAND, boot: BOOT, rows: ROWS, peers: PEERS, excluded: ASIDE, account: ACC } = R;
const BY = new Map(ROWS.map((r) => [r.slug, r]));

// ── formatting
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const usd = E.usd;
const money = (x, d = 0) => (x <= -0.5 / 10 ** d ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const sgn = (x, d = 1, u = '') => (x === null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d) + u);
const cls = (x) => (x === null ? 'mut' : x >= 0 ? 'up' : 'down');
const pc = (x) => Math.round(x * 100) + '%', p1 = (x) => (x * 100).toFixed(1) + '%', N = E.MODEL.resamples.toLocaleString('en-US');
const ago = (d) => (d === null ? '–' : d >= 365 ? (d / 365).toFixed(1) + ' yr' : d + ' d');
const SEG = { watchlist: 'Watchlist', 'parent-listed': 'Parent-listed', early: 'Early' };
const seg = (s) => `<span class="seg ${s}">${SEG[s]}</span>`;
const kept = (k) => `<span class="tag ${k === null ? 'base">baseline' : k ? 'yes">kept' : 'no">not kept'}</span>`;
const call = (v) => `<span class="call ${v.call}">${v.call}</span>`;
const facts = (list, c = '') => `<div class="facts${c}">${list.map(([k, x, b = '']) => `<div><span>${k}</span><b class="${b}">${x}</b></div>`).join('')}</div>`;
const td = (x) => `<td class="r num">${x}</td>`, th = (x) => `<th class="r">${x}</th>`;
const count = (f) => ROWS.filter(f).length;

// ── charts, on log10 dollar axes: grid lines at powers of ten (every second one up the side)
const tick = (e) => '$' + ['1', '10', '100'][e % 3] + ['', 'K', 'M', 'B'][Math.floor(e / 3)];
const dot = (c, x, y, r) => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
function axes(W, H, x0, x1, y0, y1, xl, yl) {
  const L = 54, T = 8, B = 28;
  const sx = (x) => +(L + ((x - x0) / (x1 - x0)) * (W - L - 8)).toFixed(1), sy = (y) => +(H - B - ((y - y0) / (y1 - y0)) * (H - T - B)).toFixed(1);
  let g = `<text x="${(L + W) / 2}" y="${H - 2}" text-anchor="middle">${xl}</text><text transform="translate(9 ${(H - B) / 2}) rotate(-90)" text-anchor="middle">${yl}</text>`;
  for (let e = Math.ceil(x0); e <= x1; e++) g += `<line class="gl" x1="${sx(e)}" x2="${sx(e)}" y1="${T}" y2="${H - B}"/><text x="${sx(e)}" y="${H - B + 12}" text-anchor="middle">${tick(e)}</text>`;
  for (let e = Math.floor(y0 / 2) * 2 + 2; e <= y1; e += 2) g += `<line class="gl" x1="${L}" x2="${W - 8}" y1="${sy(e)}" y2="${sy(e)}"/><text x="${L - 4}" y="${sy(e) + 3}" text-anchor="end">${tick(e)}</text>`;
  return { sx, sy, svg: (label, body) => `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${g}${body}</svg>` };
}

// The traded peers' caps against TVL, the fitted curve with its P25–P75 band, and this protocol on it.
function curve(r) {
  const A = axes(520, 250, 6, 10.5, 4, 10.5, 'TVL', 'market cap'), w = R.launch.w, at = (x, d) => `${A.sx(x)} ${A.sy(w[0] + w[1] * (x - 7.5) + d)}`;
  const x = A.sx(Math.log10(r.tvl)), lv = A.sy(Math.log10(r.launch)), iv = A.sy(Math.log10(r.implied));
  return A.svg(`Traded peers' cap against TVL, the launch curve and ${esc(r.name)}`, `<path class="bandp" d="M${at(6, BAND.p75)} L${at(10.5, BAND.p75)} L${at(10.5, BAND.p25)} L${at(6, BAND.p25)} Z"/><path class="fit" d="M${at(6, 0)} L${at(10.5, 0)}"/>
    ${PEERS.map((p) => dot('pd', A.sx(Math.log10(p.tvl)), A.sy(Math.log10(p.mcap)), 3)).join('')}<line class="me" x1="${x}" x2="${x}" y1="${lv}" y2="${iv}"/>${dot('lv', x, lv, 6)}${dot('iv', x, iv, 5)}`) +
    `<p class="legend2"><i class="pd"></i>${PEERS.length} traded tokens at their cap <i class="fitk"></i>launchValue() curve, P25–P75 shaded <i class="lvk"></i>${esc(r.name)} if it launches <i class="ivk"></i>× ${pc(r.odds)} odds = implied</p>`;
}

// Each traded token's model value from a fit that left it out, and the newest ones' from older listings
// only, against the real cap: on the dashed line the model is exact, inside the band within ×3.
function heldOut() {
  const A = axes(330, 262, 4.5, 10.5, 4.5, 10.5, 'model value, never fitted on it', 'real market cap'), t3 = Math.log10(3), y = (p) => Math.log10(p.mcap_usd);
  const at = (u, v) => `${A.sx(u)} ${A.sy(v)}`, pts = (rows, miss, c) => rows.map((p, i) => dot(c, A.sx(y(p) + miss[i]), A.sy(y(p)), 2.6)).join('');
  return A.svg('Held-out model value against the real market cap', `<path class="bandp" d="M${at(4.5, 4.5 + t3)} L${at(10.5 - t3, 10.5)} L${at(10.5, 10.5)} L${at(10.5, 10.5 - t3)} L${at(4.5 + t3, 4.5)} L${at(4.5, 4.5)} Z"/><path class="fit" d="M${at(4.5, 4.5)} L${at(10.5, 10.5)}"/>${pts(VT.rows, VT.final.loo, 'pd')}${pts(VT.wf.test, VT.final.walk, 'wd')}`) +
    `<p class="legend2"><i class="pd"></i>${VT.rows.length} left out of their own fit <i class="wdk"></i>${VT.wf.test.length} newest, from older listings <i class="fitk"></i>exact; band ×3, holding ${pc(BAND.loo.x3)} · ${pc(BAND.walk.x3)}</p>`;
}

// ── the reader's assumptions: in the URL, labelled as theirs
const KNOBS = [['deposit', 'Deposit', 1000, 100000, 1000, usd], ['weeks', 'Hold', 2, 52, 1, (v) => v + ' wk'], ['share', 'Drop to depositors', 1, 20, 0.5, (v) => v + '%'], ['fee', 'Fee a transaction', 0, 20, 0.25, (v) => '$' + v], ['tbill', 'T-bill', 0, 10, 0.5, (v) => v + '%'], ['bar', 'Your time', 0, 100, 5, (v) => '$' + v + '/h']];
const assume = (q) => Object.fromEntries(KNOBS.map(([k]) => [k, q.has(k) ? +q.get(k) : E.ASSUME[k]]));

// ── checks recomputed in this page from the engine's own output
const total = ROWS.reduce((t, r) => t + r.implied, 0), nSteps = ROWS.map((r) => r.plan.length);
const checks = [
  [`this table = board.json: ${ROWS.length} of ${BOARD ? BOARD.rows : '?'} rows recomputed here, digest ${R.digest}, total ${money(total)}`, !!BOARD && BOARD.rows === ROWS.length && BOARD.digest === R.digest && BOARD.total === total],
  [`ranks 1–${ROWS.length} in order, values never rise`, ROWS.every((r, i) => r.rank === i + 1 && (!i || r.implied <= ROWS[i - 1].implied))],
  [`watchlist ${SNAP.watchlist.filter((w) => BY.has(w)).length} of ${SNAP.watchlist.length} ranked`, SNAP.watchlist.every((w) => BY.has(w))],
  [`ledger ${ACC.sum} of ${ACC.total} protocols`, ACC.ok],
  ['no ranked row records a token', ROWS.every((r) => r.p.symbol === null && r.p.gecko_id === null)],
  [`a costed, timed plan on every row (${Math.min(...nSteps)}–${Math.max(...nSteps)} steps)`, Math.min(...nSteps) >= 3 && Math.max(...nSteps) <= 12],
];
const badges = () => `<div class="checks">${checks.map(([t, ok]) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${esc(t)}</span>`).join('')}</div>`;
const args = (t) => t.terms.map((k) => E.TERM[k]).join(', ');
document.querySelector('h1 span').textContent = `implied = launchValue(${args(VT)}) × tokenOdds(${args(OT)})`;
document.getElementById('meta').textContent = `${SNAP.source} · model ${E.MODEL.version}, refitted in this page`;

function kpis(a) {
  const flat = VT.steps[0], v = VT.final, o = OT.final, base = OT.steps[0], farm = ROWS.filter((r) => E.verdictFor(r, a).call === 'FARM').length;
  return [
    ['Watchlist ranked', `${count((r) => r.segment === 'watchlist')} / ${SNAP.watchlist.length}`, `+ ${count((r) => r.segment === 'parent-listed')} parent-listed, ${count((r) => r.segment === 'early')} early`],
    ['Held-out miss, walk-forward', '×' + v.walkX.toFixed(2), `vs ×${flat.walkX.toFixed(2)} flat; wins ${p1(VT.wins[1])} of ${N} resamples`],
    ['Is the printed range honest?', `${pc(BAND.walk.p50)} · ${pc(BAND.walk.p80)}`, `newer caps in P25–75 · P10–90; aim 50 · 80, left out ${Math.round(BAND.loo.p50 * 100)} · ${pc(BAND.loo.p80)}`],
    ['Token odds, Brier', o.walk.toFixed(3), `walk-forward vs ${base.walk.toFixed(3)} base; wins ${p1(OT.wins[1])} of ${N} resamples`],
    ['Token odds, AUC', `${OT.auc.cv.toFixed(2)} · ${OT.auc.walk.toFixed(2)}`, `10-fold · walk-forward; 0.50 is a coin flip; ${OT.terms.length}/${OT.steps.length - 1} terms kept`],
    ['Worth farming, your scenario', `${farm} of ${ROWS.length}`, `beats a ${a.tbill}% T-bill after fees, at $${a.bar}/h or better`],
  ].map(([k, v2, e]) => `<div class="kpi"><span>${k}</span><b>${v2}</b><em>${e}</em></div>`).join('');
}

// ── routing
function route() {
  const [path, qs] = (location.hash.slice(1) || '/board').split('?'), [view, id] = path.split('/').filter(Boolean);
  return { view, id: id && decodeURIComponent(id), q: new URLSearchParams(qs) };
}
const go = (view, q) => (location.hash = '#/' + view + (q && q.toString() ? '?' + q : ''));
function render() {
  const { view, id, q } = route(), p = view === 'p' && BY.get(id);
  KPIS.hidden = !!p;
  p ? detail(p, q) : board(q);
  scrollTo(0, 0);
}
addEventListener('hashchange', render);
app.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('[tabindex]')) e.target.click(); }; // returns nothing, so typing is never cancelled

// ── the board: accounting, evidence, controls, table
function accounting() {
  const bar = ACC.buckets.map((b, i) => `<i class="b${i}" style="width:${((b.n / ACC.total) * 100).toFixed(2)}%"></i>`).join('');
  return `<section class="panel"><h2>accountAll() · all ${ACC.total} snapshot protocols, each in one group: ${ROWS.length} ranked, ${ACC.buckets[0].n + ACC.buckets[1].n} record a token, ${ASIDE.length} set aside by the house's own rules</h2>
    <div class="pad"><div class="stack">${bar}</div><ul class="legend">${ACC.buckets.map((b, i) => `<li><i class="b${i}"></i>${esc(b.label)} <b>${b.n}</b></li>`).join('')}</ul>${badges()}</div></section>`;
}
function evidence() {
  const row = (s, a, b) => `<tr class="${s.kept ? 'k' : ''}"><td>${esc(s.term)}</td>${td(a)}${td(b)}<td>${kept(s.kept)}</td></tr>`;
  const head = (a, b) => `<thead><tr><th>Term, added in order</th>${th(a)}${th(b)}<th></th></tr></thead>`;
  const v = VT.steps.map((s) => row(s, '×' + s.looX.toFixed(2), '×' + s.walkX.toFixed(2))).join('');
  const o = OT.steps.map((s) => row(s, s.cv.toFixed(4), s.walk.toFixed(4))).join('');
  const cal = (j) => pc(OT.final.cvPairs.reduce((t, x) => t + x[j], 0) / OT.final.cvPairs.length), [young, old] = OT.age;
  return `<section class="panel"><h2>Held-out tests · a term stays only if it lowers the error both left out and walk-forward (older listings predict the newer)</h2><div class="cols3">
    <div><h3>heldOutValue() · typical miss on ${VT.n} traded tokens; walk-forward on the ${VT.walkN} listed from ${VT.walkFrom}</h3><table class="mini">${head('Left out', 'Walk-fwd')}<tbody>${v}</tbody></table></div>
    <div><h3>heldOutOdds() · Brier score on ${OT.n} stand-alone protocols; walk-forward on the ${OT.walkN} newest</h3><table class="mini">${head('10-fold', 'Walk-fwd')}<tbody>${o}</tbody></table></div>
    <div><h3>The value model on caps it never saw</h3>${heldOut()}</div></div>
    <p class="note">Reading it: k is the shrink: a group of n rows moves n/(n+k) of its gap. On unseen tokens only TVL prices a launch. 7-day growth and days with no token fail there but tell who records a token (${pc(old.tok / old.n)} of peers tracked 3+ years, ${pc(young.tok / young.n)} under one), so they enter through the odds; the placebo (another protocol's growth) fails both, as it should. Across 10 folds the odds average ${cal(0)} and ${cal(1)} record a token. Left out and 10-fold, the kept terms win ${p1(VT.wins[0])} and ${p1(OT.wins[0])} of ${N} resampled test sets. ${E.MODEL.refits} bootstrap refits put ± ${BOOT.slopeSe.toFixed(3)} on the size slope and give each row its rank range.</p></section>`;
}

const COLS = [['rank', '# · range', (r) => r.rank, '90% rank range across bootstrap refits under it'], ['name', 'Protocol', (r) => r.name.toLowerCase()], ['tvl', 'TVL', (r) => r.tvl], ['change7d', '7d', (r) => (r.change7d === null ? -999 : r.change7d)], ['runwayDays', 'No token for', (r) => (r.runwayDays === null ? -1 : r.runwayDays), 'Days since DefiLlama listed it, no token recorded'], ['odds', 'Token odds', (r) => r.odds, 'How often stand-alone peers like it record a token'], ['launch', 'If it launches', (r) => r.launch, 'Market cap its TVL implies if a token launches'], ['implied', 'Implied value · P25–P75', (r) => r.implied, 'If it launches × token odds; bar = P25–P75'], ['net', 'Verdict · net of costs', (r) => r.v.net, 'Modelled drop − fees, your assumptions'], ['perHour', 'Net / hour', (r) => r.v.perHour, 'Net ÷ hands-on hours']];
const LO = Math.log10(Math.min(...ROWS.map((r) => r.low))), HI = Math.log10(Math.max(...ROWS.map((r) => r.high)));
const pos = (x) => (((Math.log10(x) - LO) / (HI - LO)) * 100).toFixed(1);
const SECTORS = [...new Set(ROWS.map((r) => r.sector))].sort();
const CHAINS = [...ROWS.flatMap((r) => r.chains).reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 25);
const opt = (k, q, list, any) => `<select data-q="${k}"><option value="">${any}</option>${list.map(([v, l]) => `<option value="${esc(v)}"${q.get(k) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const inList = (q, k, v) => !q.get(k) || q.get(k).split(',').includes(v);

function board(q) {
  const a = assume(q);
  KPIS.innerHTML = kpis(a);
  for (const r of ROWS) r.v = E.verdictFor(r, a);
  const key = q.get('sort') || 'rank', asc = q.get('dir') ? q.get('dir') === 'asc' : key === 'rank' || key === 'name';
  const col = COLS.find((c) => c[0] === key) || COLS[0], text = (q.get('q') || '').toLowerCase();
  const base = ROWS.filter((r) => inList(q, 'seg', r.segment) && inList(q, 'sec', r.sector) && (!q.get('chain') || r.chains.includes(q.get('chain'))) && (!text || (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().includes(text)));
  const rows = base.filter((r) => inList(q, 'verdict', r.v.call)).sort((x, y) => { const s = col[2](x), t = col[2](y); return (s < t ? -1 : s > t ? 1 : x.rank - y.rank) * (asc ? 1 : -1); });
  const shown = q.get('all') ? rows : rows.slice(0, 50), open = q.get('assume') === '1';
  const vtab = (v, l) => `<button class="tab${(q.get('verdict') || '') === v ? ' on' : ''}" data-v="${v}">${l} <b>${v ? base.filter((r) => v.split(',').includes(r.v.call)).length : base.length}</b></button>`;
  app.innerHTML = `${accounting()}${evidence()}
    <section class="panel"><div class="bar"><div class="tabs">${vtab('', 'All')}${vtab('FARM', 'Farm')}${vtab('MARGINAL', 'Marginal')}${vtab('SKIP', 'Skip')}</div>
      ${opt('seg', q, Object.entries(SEG), 'All tiers')}${opt('sec', q, SECTORS.map((s) => [s, s]), 'All sectors')}${opt('chain', q, CHAINS.map(([c, n]) => [c, `${c} (${n})`]), 'All chains')}
      <input type="search" data-q="q" placeholder="Search" value="${esc(q.get('q') || '')}"><span class="sp"></span><span class="mut"><b class="t2">${rows.length}</b> of ${ROWS.length} · ${usd(rows.reduce((t, r) => t + r.implied, 0))} implied</span></div>
      <div class="assume${open ? ' open' : ''}"><button data-t>${open ? '▾' : '▸'} Your assumptions</button>${KNOBS.map(([k, l, lo, hi, st, f]) => (open ? `<label>${l} <output>${f(a[k])}</output><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${a[k]}"></label>` : `<span>${l} <b>${f(a[k])}</b></span>`)).join('')}
        <em>verdictFor(): drop = implied × share × deposit ÷ (TVL + deposit); net = drop − fees; FARM when net beats a T-bill on the deposit and pays your time. Your assumptions, not the snapshot's; not advice.</em></div>
      <p class="first">Farm first, under these assumptions: ${ROWS.filter((r) => r.v.call === 'FARM').sort((x, y) => y.v.perHour - x.v.perHour).slice(0, 4).map((r) => `<a href="#/p/${encodeURIComponent(r.slug)}">${esc(r.name)}</a> ${money(r.v.perHour, 2)}/h`).join(' · ') || 'nothing clears your bar; lower it or raise the deposit'}</p>
      <table class="grid"><thead><tr>${COLS.map(([k, l, , t]) => `<th data-k="${k}" tabindex="0" title="${t || ''}" class="${['tvl', 'change7d', 'runwayDays', 'launch', 'perHour'].includes(k) ? 'r ' : ''}${k === key ? 'sorted' + (asc ? ' asc' : '') : ''}">${l}</th>`).join('')}</tr></thead>
      <tbody>${shown.map(rowHtml).join('') || '<tr><td colspan="10" class="empty">No protocol matches.</td></tr>'}</tbody></table>${rows.length > shown.length ? `<button class="more" data-all>Show all ${rows.length}</button>` : ''}</section>`;
  const set = (k, v) => { const n = new URLSearchParams(q); n.delete('all'); v === '' ? n.delete(k) : n.set(k, v); go('board', n); };
  app.oninput = ({ target: t }) => t.dataset.k && (t.previousElementSibling.textContent = KNOBS.find((x) => x[0] === t.dataset.k)[5](+t.value));
  app.onchange = ({ target: t }) => (t.dataset.q ? set(t.dataset.q, t.value.trim()) : t.dataset.k && set(t.dataset.k, t.value));
  app.onclick = (e) => {
    const t = e.target.closest('button,th[data-k],tr[data-s]'), d = t ? t.dataset : {};
    if ('v' in d) set('verdict', d.v);
    else if ('t' in d) set('assume', open ? '' : '1');
    else if ('all' in d) set('all', '1');
    else if (d.k) { const n = new URLSearchParams(q); n.set('sort', d.k); n.set('dir', (d.k === key ? !asc : d.k === 'rank' || d.k === 'name') ? 'asc' : 'desc'); go('board', n); }
    else if (d.s) go('p/' + encodeURIComponent(d.s), q);
  };
}

function rowHtml(r) {
  const v = r.v;
  return `<tr data-s="${esc(r.slug)}" tabindex="0"><td class="rank"><b>${r.rank}</b><small>${r.range[0]}–${r.range[1]}</small></td>
    <td class="pname"><b>${esc(r.name)}</b><small>${seg(r.segment)} ${esc(r.category || 'No category')} · ${esc(r.chains[0] || '')}${r.chains.length > 1 ? ' +' + (r.chains.length - 1) : ''}</small></td>
    ${td(usd(r.tvl))}<td class="r num ${cls(r.change7d)}">${sgn(r.change7d, 1, '%')}</td>${td(ago(r.runwayDays))}
    <td><div class="odds"><i style="width:${(r.odds * 100).toFixed(0)}%"></i></div><small class="num">${pc(r.odds)}</small></td>
    ${td(usd(r.launch))}
    <td class="vcell"><span class="num">${usd(r.implied)}</span><small class="num mut">${usd(r.low)}–${usd(r.high)}</small><div class="band"><i style="left:${pos(r.low)}%;width:${(pos(r.high) - pos(r.low)).toFixed(1)}%"></i><b style="left:calc(${pos(r.implied)}% - 1px)"></b></div></td>
    <td>${call(v)} <span class="num ${cls(v.net)}">${money(v.net)}</span><small>${money(v.drop)} drop − ${money(v.fees)} fees</small></td>
    <td class="r num ${cls(v.perHour)}">${money(v.perHour, 2)}<small>${r.plan.length} steps · ${v.hours.toFixed(1)} h</small></td></tr>`;
}

// ── one protocol: the figure, the verdict, the plan
function detail(r, q) {
  const a = assume(q), v = E.verdictFor(r, a), parts = R.odds.parts(r.p);
  let acc = 0;
  const steps = parts.map(([t, s]) => { acc += s; return `<tr><td>${t === 'base' ? 'base rate (intercept)' : '+ ' + esc(E.TERM[t])}</td><td class="r num ${cls(s)}">${sgn(s, 2)}</td>${td(pc(E.logistic(acc)))}</tr>`; }).join('');
  const deps = [a.deposit / 10, a.deposit / 3, a.deposit, a.deposit * 3].map(Math.round);
  const grid = [a.share / 2, a.share, a.share * 2].map((s) => `<tr><td class="num">${s}%</td>${deps.map((d) => { const x = E.verdictFor(r, { ...a, share: s, deposit: d }); return `<td class="r num ${x.call} pick" tabindex="0" data-d="${d}" data-s="${s}">${money(x.net)}</td>`; }).join('')}</tr>`).join('');
  const why = v.call === 'SKIP' ? 'fees exceed the drop.' : v.call === 'FARM' ? `net beats a ${a.tbill}% T-bill (${money(v.carry, 2)}) and $${a.bar}/h.` : `covers fees but ${v.net <= v.carry ? `trails a ${a.tbill}% T-bill (${money(v.carry, 2)})` : `pays under $${a.bar}/h`}.`;
  const near = PEERS.filter((p) => p.sector === r.sector).map((p) => [p, Math.abs(Math.log10(p.tvl / r.tvl))]).sort((x, y) => x[1] - y[1]).slice(0, 5).map((x) => x[0]);
  const back = q.toString() ? '?' + q : '', nb = (d, n = ROWS[r.rank - 1 + d]) => (n ? `<a href="#/p/${encodeURIComponent(n.slug)}${back}">${d < 0 ? '‹ #' + n.rank : '#' + n.rank + ' ›'}</a>` : '');
  app.innerHTML = `<div class="detail"><section class="panel"><div class="pad"><a href="#/board${back}">← Board</a><span class="nb">${nb(-1)}${nb(1)}</span><p class="kick">#${r.rank} of ${ROWS.length} by implied value · rank ${r.range[0]}–${r.range[1]} across ${E.MODEL.refits} bootstrap refits</p>
      <h2 class="name">${esc(r.name)}</h2><p>${seg(r.segment)} ${call(v)} <span class="mut">${esc(r.category || 'No category')} · ${esc(r.sector)} · ${r.chains.map(esc).join(', ')}</span></p>
      ${facts([['TVL', usd(r.tvl)], ['7-day change', sgn(r.change7d, 1, '%'), cls(r.change7d)], ['Listed since', r.listedAt || 'unknown'], ['No token for', ago(r.runwayDays)]])}</div></section>
    <section class="panel"><div class="pad"><span class="kick">Implied value · a model estimate</span><b class="big">${money(r.implied)}</b>
      ${facts([['If a token launches', usd(r.launch)], ['Token odds', pc(r.odds)], ['P25–P75', usd(r.low) + '–' + usd(r.high)], ['P10–P90', usd(r.p10) + '–' + usd(r.p90)]])}
      <p class="okline">✓ Recomputed here; equals its board.json row (digest ${R.digest}). DefiLlama records no token for it; that is not proof it has none.</p></div></section>
    <div class="col"><section class="panel"><h2>How the figure is made</h2><table class="mini"><tbody>
      <tr><td>launchValue(): cap = 10^(${R.launch.w[0].toFixed(3)} + ${R.launch.w[1].toFixed(3)} × (log10 TVL − 7.5)), TVL ${usd(r.tvl)} on DefiLlama ${SNAP.as_of}; slope ± ${BOOT.slopeSe.toFixed(3)}</td><td class="r num" colspan="2"><b>${usd(r.launch)}</b></td></tr>
      <tr class="sub"><td>tokenOdds(): each kept term's push on the log-odds</td><td class="r">push</td><td class="r">odds so far</td></tr>${steps}
      <tr class="k"><td>Implied value = ${usd(r.launch)} × ${pc(r.odds)}; band from the held-out misses</td><td class="r num" colspan="2"><b>${usd(r.implied)}</b></td></tr></tbody></table></section>
      <section class="panel"><h2>Where it sits on the launch curve</h2><div class="pad">${curve(r)}</div></section>
      <section class="panel"><h2>Nearest priced peers · ${esc(r.sector)} · their tokens trade</h2><table class="mini"><thead><tr><th>Token</th>${th('TVL')}${th('Cap')}${th('Cap ÷ TVL')}${th('Cap ÷ model')}</tr></thead><tbody>${near.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mut">${esc(p.symbol || '')}</span></td>${td(usd(p.tvl))}${td(usd(p.mcap))}${td('×' + (p.mcap / p.tvl).toFixed(2))}${td('×' + (p.mcap / p.model).toFixed(2))}</tr>`).join('')}</tbody></table></section></div>
    <div class="col"><section class="panel"><h2>verdictFor() · ${call(v)} · ${usd(a.deposit)}, ${a.share}% drop share, ${a.weeks} weeks: your assumptions</h2><div class="pad">
      ${facts([['At risk', usd(a.deposit)], [`Fees, ${v.tx} tx`, money(v.fees, 2)], ['Modelled drop', money(v.drop, 2)], ['Net of fees', money(v.net, 2), cls(v.net)], ['Hands-on', v.hours.toFixed(1) + ' h'], ['Net per hour', money(v.perHour, 2), cls(v.perHour)]], ' six')}
      <p class="say">${v.call}: ${why} Drop = ${usd(r.implied)} × ${a.share}% × ${usd(a.deposit)} ÷ (${usd(r.tvl)} + ${usd(a.deposit)}); yield earned meanwhile is left out.</p>
      <table class="mini"><thead><tr><th>Net: drop share × deposit</th>${deps.map((d) => th(usd(d))).join('')}</tr></thead><tbody>${grid}</tbody></table>
      <p class="small">Fees are covered from a ${v.breakEven.toFixed(2)}% share, the T-bill beaten from ${v.tbillEven.toFixed(2)}%. Click a cell to use it.</p></div></section>
      <section class="panel"><h2>Farm plan · ${r.plan.length} steps · ~${r.totals.min} min to set up, ${r.totals.weekly} min a week, ${r.totals.tx} transactions</h2><ol class="steps">${r.plan.map((s) => `<li><span class="when">${esc(s.when)}${s.weekly ? ' ×' + a.weeks : ''}</span>${esc(s.do)}<div class="meta"><span><b>Cost</b> ${esc(s.cost)}${s.tx ? ` · ${money(s.tx * a.fee, 2)} at your fee` : ''}</span><span><b>Time</b> ${esc(s.time)}</span></div></li>`).join('')}</ol>
      <p class="allin">All in: ${r.plan.length} steps over ${a.weeks} weeks · ${r.totals.min} min to set up + ${r.totals.weekly} min × ${a.weeks} weeks = ${v.hours.toFixed(1)} h · ${v.tx} transactions with the exit = ${money(v.fees, 2)} at $${a.fee} · ${usd(a.deposit)} of capital at risk</p>
      <p class="note">Not advice: farming can lose the whole deposit; no token, allocation or launch is known.</p></section></div></div>`;
  app.onclick = (e) => { const c = e.target.closest('td.pick'), n = new URLSearchParams(q); if (c) n.set('deposit', c.dataset.d), n.set('share', c.dataset.s), go('p/' + encodeURIComponent(r.slug), n); };
}

render();
})();
