/* MarketView · Stocks and Mutual funds screens (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function assetSummaryHtml(rows, label) {
  var inv = 0, val = 0, pnl = 0, day = 0;
  rows.forEach(function (r) { inv += r.invested; val += r.value; pnl += r.pnl; day += r.dayChange; });
  var prev = val - day;
  return '<div class="kpis asset-kpis"><div class="kpi k1"><small>' + esc(label) + ' value</small><b>' + C.fmtShort(val) + '</b><span>' + rows.length + ' holdings · ' + esc(scopeName()) + '</span></div>' +
    '<div class="kpi k2"><small>Invested</small><b>' + C.fmtShort(inv) + '</b><span>cost</span></div>' +
    '<div class="kpi ' + (pnl >= 0 ? 'k2' : 'k5') + '"><small>Total P&amp;L</small><b>' + sgn(pnl, C.fmtShort) + '</b><span>' + C.fmtPct(inv ? pnl / inv * 100 : 0) + '</span></div>' +
    '<div class="kpi ' + (day >= 0 ? 'k3' : 'k5') + '"><small>' + dayWord() + '</small><b>' + sgn(day, C.fmtShort) + '</b><span>' + C.fmtPct(prev ? day / prev * 100 : 0) + '</span></div></div>';
}
function renderStocks(el) {
  var t = C.summarize(S, ctx(), scopeOpts());
  var rows = t.rows.filter(function (r) { return r.type === 'stock'; });
  var agg = A.aggregateStocks(rows, CACHE.quotes, CACHE.stats).filter(function (a) { return a.value > 0; });
  var top = '<div class="dgrid">' + assetSummaryHtml(rows, 'Stocks').replace('class="kpis asset-kpis"', 'class="kpis asset-kpis span2"');
  if (rows.length) {
    top += capCardHtml(agg, 'stCap');
    top += '<div class="card"><h3>Returns · stocks</h3>' + '<div class="hero-mini">' + heroReturnsHtml(rows) + '</div></div>';
    top += heatCardHtml('stTm', 'stocks');
  }
  top += '</div>';
  renderHoldings(el, { lock: 'stock', filter: stockFilter, top: top, after: function () {
    bindCapCard(el, agg, 'stCap'); bindHeatCard(el, 'stTm', rows, 'stocks');
  } });
  if (Date.now() - (renderDashboard._st || 0) > 10 * 60000) { renderDashboard._st = Date.now(); ensureStats(); }
}
function renderMfs(el) {
  var t = C.summarize(S, ctx(), scopeOpts());
  var rows = t.rows.filter(function (r) { return r.type === 'mf'; });
  var top = '<div class="dgrid">' + mfMigNoticeHtml() + mfPickHtml() + assetSummaryHtml(rows, 'Mutual funds').replace('class="kpis asset-kpis"', 'class="kpis asset-kpis span2"');
  if (rows.length) {
    top += '<div class="card"><h3>Returns · mutual funds</h3><div class="hero-mini">' + heroReturnsHtml(rows) + '</div></div>';
    var byP = {}; rows.forEach(function (r) { var m = member(r.memberId), p = m && person(m.personId); var k = p ? p.name : 'Unassigned'; byP[k] = (byP[k] || 0) + r.value; });
    var pi = Object.keys(byP).map(function (k, i) { return { label: k, value: byP[k], color: Charts.PALETTE[i % Charts.PALETTE.length] }; }).sort(function (a, b) { return b.value - a.value; });
    top += '<div class="card"><h3>By person</h3><div class="donut-wrap"><canvas id="mfP"></canvas>' + legend(pi) + '</div></div>';
    var pgs = platformGroups(rows);
    top += '<div class="card"><h3>By broker / platform <span class="muted small">tap to filter</span></h3>' + barsHtml(pgs.map(function (g, i) { return { label: g.label, value: g.val, color: Charts.PALETTE[(i + 3) % Charts.PALETTE.length], sub: g.n + ' · ' + C.fmtPct(g.inv ? (g.val - g.inv) / g.inv * 100 : 0), attr: ' data-mfplatbar="' + esc(g.key) + '"' }; })) + '</div>';
    top += heatCardHtml('mfTm', 'mf');
  }
  top += '</div>';
  renderHoldings(el, { lock: 'mf', filter: mfFilter, top: top, after: function () {
    var c = $('#mfP', el); if (c) Charts.donut(c, pi, { size: 120 });
    bindHeatCard(el, 'mfTm', rows, 'mf');
    bindMigNotice(el);
    $$('[data-mfplatbar]', el).forEach(function (n) { n.onclick = function () { var k = n.getAttribute('data-mfplatbar'); mfFilter.plat = mfFilter.plat === k ? '' : k; render(true); }; });
  } });
  ensureMfRefs(); ensureMfCodes();
  setTimeout(function () { if (tab === 'mfs') ensureMfStars(); }, 1200); // 2.20.0: star ratings, behind the NAV refresh
}
