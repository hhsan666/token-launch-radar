// Launch Radar charts: the pictures of the evidence engine.js computes. curve() places one protocol on the
// launch curve its peers fit; proofHtml() draws the held-out caps against the model, the odds against what
// happened on the newest listings, and the bootstrap rank ranges. Every point is a number from engine.js.
(function (root) {
  'use strict';
  root.RadarCharts = ({ R, VT, OT, BAND, ROWS, PEERS, E, esc, pc }) => {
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

    // ── the evidence as pictures: held-out caps against the model, the odds against what happened, rank ranges
    function svgAxes(W, H, L, B, x0, x1, y0, y1, xt, yt, xl, yl) {
      const sx = (x) => L + ((x - x0) / (x1 - x0)) * (W - L - 10), sy = (y) => H - B - ((y - y0) / (y1 - y0)) * (H - B - 10);
      let g = '';
      for (const [v, t] of xt) g += `<line class="gl" x1="${sx(v)}" x2="${sx(v)}" y1="10" y2="${H - B}"/><text x="${sx(v)}" y="${H - B + 13}" text-anchor="middle">${t}</text>`;
      for (const [v, t] of yt) g += `<line class="gl" x1="${L}" x2="${W - 10}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${L - 4}" y="${sy(v) + 3}" text-anchor="end">${t}</text>`;
      return { sx, sy, g: g + `<text x="${(L + W) / 2}" y="${H - 2}" text-anchor="middle">${xl}</text><text transform="translate(10 ${(H - B) / 2}) rotate(-90)" text-anchor="middle">${yl}</text>` };
    }
    function proofHtml() {
      const dec = (e) => '$' + ['1', '10', '100'][e % 3] + ['', 'K', 'M', 'B'][Math.floor(e / 3)];
      const ticks = [5, 6, 7, 8, 9, 10].map((e) => [e, dec(e)]);
      const A = svgAxes(520, 330, 46, 30, 4.5, 10.5, 4.5, 10.5, ticks, ticks, 'model, never fitted on that token', 'real market cap');
      const y = (p) => Math.log10(p.mcap_usd), t3 = Math.log10(3);
      const loo = VT.rows.map((p, i) => [y(p) + VT.final.loo[i], y(p)]), walk = VT.wf.test.map((p, i) => [y(p) + VT.final.walk[i], y(p)]);
      const diag = (d) => `M${A.sx(4.5)} ${A.sy(4.5 + d)} L${A.sx(10.5)} ${A.sy(10.5 + d)}`;
      const capChart = `<svg class="chart" viewBox="0 0 520 330" role="img" aria-label="Held-out model value against the real market cap">${A.g}<path class="bandp" d="${diag(t3)} L${A.sx(10.5)} ${A.sy(10.5 - t3)} L${A.sx(4.5)} ${A.sy(4.5 - t3)} Z"/><path class="fit" d="${diag(0)}"/>
        ${loo.map(([m, a]) => `<circle class="pd" cx="${A.sx(m).toFixed(1)}" cy="${A.sy(a).toFixed(1)}" r="3"/>`).join('')}${walk.map(([m, a]) => `<circle class="wd" cx="${A.sx(m).toFixed(1)}" cy="${A.sy(a).toFixed(1)}" r="3.5"/>`).join('')}</svg>
        <p class="legend2"><i class="pd"></i>${loo.length} tokens, each left out of its own fit <i class="wdk"></i>${walk.length} newest, predicted from older listings only <i class="fitk"></i>model = real, band ×3</p>`;
      const bins = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.01]].map(([a, b]) => { const g = OT.final.pairs.filter(([q]) => q >= a && q < b); return { a, b, n: g.length, pred: g.length ? g.reduce((s, x) => s + x[0], 0) / g.length : null, seen: g.length ? g.reduce((s, x) => s + x[1], 0) / g.length : null }; });
      const C = svgAxes(520, 330, 46, 30, 0, 1, 0, 1, [0, 0.25, 0.5, 0.75, 1].map((v) => [v, pc(v)]), [0, 0.25, 0.5, 0.75, 1].map((v) => [v, pc(v)]), 'token odds the model gave', 'share that records a token');
      const calChart = `<svg class="chart" viewBox="0 0 520 330" role="img" aria-label="Token odds against the share that records a token on the newest listings">${C.g}<path class="fit" d="M${C.sx(0)} ${C.sy(0)} L${C.sx(1)} ${C.sy(1)}"/>${bins.filter((g) => g.n).map((g) => `<circle class="wd" cx="${C.sx(g.pred).toFixed(1)}" cy="${C.sy(g.seen).toFixed(1)}" r="${(3 + Math.sqrt(g.n)).toFixed(1)}"/><text x="${(C.sx(g.pred) + 6 + Math.sqrt(g.n)).toFixed(1)}" y="${(C.sy(g.seen) + 3).toFixed(1)}">${g.n}</text>`).join('')}</svg>`;
      const all = OT.final.pairs, predAll = all.reduce((s, x) => s + x[0], 0) / all.length, seenAll = all.reduce((s, x) => s + x[1], 0) / all.length;
      const top = ROWS.slice(0, 24), RW = 1040, RH = 15 * top.length + 30, worst = Math.max(...top.map((r) => r.range[1])), rx = (k) => 230 + ((k - 1) / (worst - 1 || 1)) * (RW - 250);
      const rankChart = `<svg class="chart" viewBox="0 0 ${RW} ${RH}" role="img" aria-label="Rank range across bootstrap refits for the top rows">${top.map((r, i) => `<text x="0" y="${18 + i * 15}">${r.rank}. ${esc(r.name.slice(0, 30))}</text><line class="rr" x1="${rx(r.range[0]).toFixed(1)}" x2="${rx(r.range[1]).toFixed(1)}" y1="${14 + i * 15}" y2="${14 + i * 15}"/><circle class="iv" cx="${rx(r.rank).toFixed(1)}" cy="${14 + i * 15}" r="3.5"/>`).join('')}<text x="230" y="${RH - 4}">rank 1</text><text x="${RW - 10}" y="${RH - 4}" text-anchor="end">rank ${worst}</text></svg>`;
      return `<div class="detail"><section class="panel"><h2>heldOutValue() · the model against real caps it never saw · ${pc(BAND.loo.x3)} of left-out and ${pc(BAND.walk.x3)} of walk-forward caps land within ×3</h2><div class="pad">${capChart}</div></section>
        <section class="panel"><h2>heldOutOdds() · odds against what happened, ${all.length} newest listings</h2><div class="pad">${calChart}<p class="small">Dots are bands of odds, sized by count. On the newest listings the odds run low (${pc(predAll)} given, ${pc(seenAll)} recorded a token) yet beat the base rate (Brier ${OT.final.walk.toFixed(3)} vs ${OT.steps[0].walk.toFixed(3)}): read them as a floor.</p></div></section>
        <section class="panel" style="grid-column:1/-1"><h2>bootstrapRanks() · the top 24 by implied value: the dot is the rank on this snapshot, the bar its 90% range across ${E.MODEL.refits} refits on resampled data</h2><div class="pad">${rankChart}</div></section></div>`;
    }

    return { curve, proofHtml };
  };
})(typeof globalThis === 'object' ? globalThis : this);
