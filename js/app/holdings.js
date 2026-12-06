/* MarketView · Holdings list, folders tree, combined view, portfolio rows, Not trading folder, SGB / bond helpers
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ================= 2.7.9: "Not trading" virtual folder =================
// Held stocks with no price ever found, no trade for 90 days, or zero volume over 3 months. A virtual view: data stays in its folder
// unless the user moves it to a real "Not trading" sub-folder.
var volJob = null, VOL_TTL = 7 * 86400000;
var volTried = {};
function ensureVol(force) {
  if (volJob) return volJob;
  CACHE.vol3m = CACHE.vol3m || {};
  var syms = A.volumeCandidates(C.summarize(S, ctx(), {}).rows, CACHE.quotes).filter(function (sy) { var v = CACHE.vol3m[sy]; return force || ((!v || Date.now() - v.ts > VOL_TTL) && !(Date.now() - (volTried[sy] || 0) < 5 * 60000)); });
  if (!syms.length) return Promise.resolve();
  syms.forEach(function (sy) { volTried[sy] = Date.now(); });
  var batches = [], need = []; for (var i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  function put(sy, v) { CACHE.vol3m[sy] = { ts: Date.now(), sum: v.sum, bars: v.bars }; }
  volJob = pool(batches, 2, function (b) {
    return yahoo('/v7/finance/spark?symbols=' + b.map(encodeURIComponent).join(',') + '&range=3mo&interval=1d').then(function (t) {
      var m = A.parseVolume3m(t);
      b.forEach(function (sy) { var v = m[sy]; if (v && v.bars > 0) put(sy, v); else need.push(sy); });
    }, function () { need = need.concat(b); });
  }).then(function () {
    // spark gave no volume: weekly chart per symbol (at most 40 per run; the rest next time)
    return pool(need.slice(0, 40), 2, function (sy) {
      return yahoo('/v8/finance/chart/' + encodeURIComponent(sy) + '?range=3mo&interval=1wk').then(function (t) { var m = A.parseVolume3m(t), k = Object.keys(m)[0]; if (k) put(sy, m[k]); });
    });
  }).then(function () {
    volJob = null; saveCache();
    if (tab === 'reports') render(true); else refreshSheets();
    renderDrawerScope();
  }, function () { volJob = null; });
  return volJob;
}
function isNtFolder(m) { return !!m && (m.notTrading || /^not trading$/i.test(folderLabel(m))); }
function notTradingList(opts) {
  var rows = C.summarize(S, ctx(), opts || {}).rows;
  return A.notTrading(rows, CACHE.quotes, CACHE.vol3m || {}, { refreshed: !!CACHE.lastRefresh });
}
function ntQty(r) { return C.fmtNum(r.h.qty, 4) + (r.h.position === 'short' ? ' sh short' : ' sh'); }

function legend(items) {
  var tot = items.reduce(function (a, b) { return a + b.value; }, 0) || 1;
  return '<div class="legend">' + items.map(function (it) {
    var pc = it.value / tot * 100;
    return '<div><i style="background:' + esc(it.color) + ';--c:' + esc(it.color) + ';--p:' + pc.toFixed(1) + '"></i><span>' + esc(it.label) + '</span><span class="v">' + pc.toFixed(1) + '%</span></div>';
  }).join('') + '</div>';
}

function hasImportedPnl(h, key) { return h[key] !== undefined && h[key] !== null && h[key] !== '' && isFinite(+h[key]); }
// 3.14: today's ₹ move per share / unit of one holding row (LTP / NAV minus previous close); NaN when unknown
function rowUnitMove(r) { return (r.type === 'stock' || r.type === 'mf') && r.m.hasPrice ? unitMove(r.m.price, r.m.prevClose, r.m.dayKnown) : NaN; }
function day3Html(r) {
  var u = rowUnitMove(r), known = r.m.dayKnown !== false;
  return '<span class="day3"><span class="d3u ' + (isFinite(u) ? cls(unitMoveRound(u, r.type === 'mf').v) : 'muted') + '">' + fmtUnitMove(u, r.type === 'mf') + '</span>' +
    '<span class="d3p ' + (known ? cls(r.dayChangePct) : 'muted') + '">' + (known ? C.fmtPct(r.dayChangePct) : '—') + '</span>' +
    '<b class="' + (known ? cls(r.dayChange) : 'muted') + '">' + (known ? sgn(r.dayChange, function (v) { return C.fmtINR(v, 0); }) : '—') + '</b></span>';
}
function rowHtml(r, mode) {
  var icon = CLASS_ICON[r.cls] || '💼';
  var mkt = r.type === 'stock' || r.type === 'mf';
  var money0 = function (v) { return C.fmtINR(v, 0); };
  var pc = function (v) { return '<i class="pc">' + (Math.abs(v) >= 100 ? (v > 0 ? '+' : '') + Math.round(v) + '%' : C.fmtPct(v)) + '</i>'; };
  var right, foot = '';
  var badge = r.type === 'stock' && r.h.position === 'short' ? ' <span class="badge short">SHORT</span>' : '';
  if (r.type === 'stock') badge += priceTag(r.m.priceSource);
  var liveDay = mkt && r.m.hasPrice && r.m.priceSource !== 'file' && r.m.priceSource !== 'manual' && r.m.priceSource !== 'cost';
  var price = r.type === 'stock' && r.m.hasPrice ? 'LTP ' + C.fmtINR(r.m.price) : (r.type === 'mf' && r.m.hasPrice ? 'NAV ' + C.fmtNum(r.m.price, 4) : '');
  // 2.18.1: average cost per share / unit next to the price
  var units = r.type === 'stock' ? +r.h.qty : (r.type === 'mf' ? +(r.h.units || r.h.qty) : 0);
  var avg = r.type === 'stock' ? +r.h.avgPrice : (units > 0 && +r.invested > 0 ? +r.invested / units : 0);
  var avgTxt = mkt && avg > 0 ? 'Avg ' + (r.type === 'mf' ? C.fmtNum(avg, 4) : C.fmtINR(avg)) : (mkt ? 'Avg —' : '');
  var src = r.type === 'stock' && r.m.hasPrice ? srcTag(CACHE.quotes[C.yahooSymbol(r.h.symbol, r.h.exchange)]) : '';
  if (mode === 'day') {
    right = '<b>' + (r.m.hasPrice ? C.fmtINR(r.m.price) : '—') + '</b><span class="' + cls(r.dayChangePct) + '">' + C.fmtPct(r.dayChangePct) + '</span>';
  } else if (mkt) {
    // 2.18.1: three lines on the right: total value, today's change (middle), overall gain
    var val = r.type === 'stock' && r.h.position === 'short' ? r.m.marketValue : r.value;
    right = '<div class="metric-line"><small>Value</small><b>' + money0(val) + '</b></div>' +
      // 3.14: Today = 3 stacked rows: ₹ move per share / unit, % change, total ₹ change for the holding
      '<div class="metric-line ml-day"><small>Today</small>' + (liveDay ? day3Html(r) : '<b class="muted">—</b>') + '</div>' +
      '<div class="metric-line"><small>Gain</small><b class="' + cls(r.pnl) + '">' + sgn(r.pnl, money0) + ' ' + pc(r.pnlPct) + '</b></div>';
  } else {
    right = '<b>' + money0(r.value) + '</b><span class="' + cls(r.pnl) + '">' + sgn(r.pnl, money0) + ' (' + C.fmtPct(r.pnlPct) + ')</span>';
  }
  // 2.18.1: unrealised and realised P&L together on one line under the row
  var hasU = hasImportedPnl(r.h, 'statementUnrealisedPnl'), hasR = hasImportedPnl(r.h, 'realizedPnl');
  if (mode !== 'day' && (hasU || hasR)) {
    var u = hasU ? +r.h.statementUnrealisedPnl : r.pnl;
    foot = '<div class="li-pnl"><span' + (hasU ? ' title="Unrealised P&amp;L as per the imported statement"' : '') + '><small>Unrealised</small> <b class="' + cls(u) + '">' + sgn(u, money0) + '</b></span>' +
      '<span><small>Realised</small> <b class="' + (hasR ? cls(+r.h.realizedPnl) : 'muted') + '">' + (hasR ? sgn(+r.h.realizedPnl, money0) : '—') + '</b></span></div>';
  }
  return '<div class="list-item' + (r.type === 'mf' ? ' mf-holding-row' : '') + (mkt && mode !== 'day' ? ' hold3' : '') + '" data-id="' + esc(r.id) + '"><div class="avatar" style="background:' + (CLASS_COLOR[r.cls] || '#999') + '22;font-size:18px">' + icon + '</div>' +
    '<div class="grow"><div class="li-title' + (r.type === 'mf' ? ' mf-holding-name' : '') + '">' + esc(r.name) + badge + '</div><div class="li-sub">' + esc(memberFilter ? '' : r.member + ' · ') + esc(r.sub) + (r.type === 'mf' ? (mfPlatformOf(r.h) ? ' · <span class="mf-plat">via ' + esc(mfPlatformOf(r.h)) + '</span>' : '') : (r.h.source && r.h.source !== 'Manual' ? ' · ' + esc(r.h.source) : '')) + '</div>' +
    (price ? '<div class="li-sub li-price">' + price + '</div>' : '') + (r.type === 'mf' && mfStarBadge(r.h) ? '<div class="li-sub li-stars">' + mfStarBadge(r.h) + '</div>' : '') + (avgTxt && mode !== 'day' ? '<div class="li-sub li-avg">' + avgTxt + '</div>' : '') + (src ? '<div class="li-sub">' + src + '</div>' : '') + '</div>' +
    '<div class="li-right' + (mkt && mode !== 'day' ? ' three-lines' : '') + '">' + right + '</div>' + foot + '</div>';
}

function bindCommon(el) {
  bindIndexTiles(el);
  $$('[data-id]', el).forEach(function (n) { n.onclick = function () { openHolding(n.getAttribute('data-id')); }; });
  $$('[data-member]', el).forEach(function (n) { n.onclick = function () { setScope('folder', n.getAttribute('data-member')); }; });
  $$('[data-act="add"]', el).forEach(function (n) { n.onclick = chooseAddType; });
  bindFdActs(el);
  $$('[data-act="remset"]', el).forEach(function (n) { n.onclick = openReminderSettings; });
  $$('[data-act="openreminders"]', el).forEach(function (n) { n.onclick = function () { setTab('reminders'); }; });
  bindDpReminderActions(el);
  $$('[data-act="goimport"]', el).forEach(function (n) { n.onclick = function () { setTab('import'); }; });
  $$('[data-empty-journey]', el).forEach(function (n) { n.onclick = function () { startEmptyJourney(n.getAttribute('data-empty-journey')); }; });
}

var EMPTY_JOURNEYS = [
  ['setup', '👥', 'Set up people & accounts', 'Create a family profile and at least one broker, fund or FD account.'],
  ['add', '➕', 'Add holdings manually', 'Enter a stock, mutual fund, fixed deposit or other investment.'],
  ['import', '📥', 'Import a statement', 'Load a broker export, CAS, FD receipt, PDF, spreadsheet or CSV.'],
  ['mf', '🧺', 'Add a mutual fund & folio', 'Choose a scheme and enter units, invested amount and folio number.'],
  ['fd', '🏦', 'Add or scan a fixed deposit', 'Enter FD details or scan a receipt to calculate today’s value.'],
  ['search', '🔎', 'Search everything', 'Find screens and reports now; holdings appear here after you add them.'],
  ['downloads', '📄', 'Download PDFs', 'Open family profiles, statements and reports for PDF or ZIP export.'],
  ['backup', '🔐', 'Back up or restore', 'Create an encrypted backup or restore a file from another device.'],
  ['sync', '☁️', 'Set up Google Drive sync', 'Optionally sync an encrypted copy through your own Google Drive.']
];
function startEmptySetup(after) {
  function addFolder(pid) { memberForm(null, function () { if (after) after(); else setTab('family'); }, pid); }
  if (S.members.length) { if (after) after(); else setTab('family'); return; }
  if (S.persons.length) {
    return picker('Choose a person for the first account', S.persons.map(function (p) { return { label: p.name, sub: p.entity || 'Individual', value: p.id }; }), addFolder);
  }
  addProfileForm(function (p) {
    if (personFolders(p.id).length) { if (after) after(); else setTab('family'); }
    else addFolder(p.id);
  });
}
function startEmptyJourney(id) {
  if (id === 'setup') return startEmptySetup();
  if (id === 'add') return S.members.length ? chooseAddType() : startEmptySetup(chooseAddType);
  if (id === 'import') return setTab('import');
  if (id === 'mf' || id === 'fd') {
    var type = id;
    return S.members.length ? openForm(type, null) : startEmptySetup(function () { openForm(type, null); });
  }
  if (id === 'search') return openGlobalSearch();
  if (id === 'downloads') return setTab('downloads');
  if (id === 'backup') return openBackup();
  if (id === 'sync') return openAccount();
}

// ---------------- holdings ----------------
var SORTS = [['value', 'Value'], ['name', 'Name'], ['pnl', 'P&L'], ['pnlPct', 'P&L %'], ['day', 'Day change'], ['dayPct', 'Day change %'], ['invested', 'Invested'], ['member', 'Member'], ['type', 'Asset type'], ['broker', 'Broker / platform']];
function brokerKeyOf(r) { return r.type === 'mf' ? (mfPlatformOf(r.h) || '~Broker not set') : (r.h.source && r.h.source !== 'Manual' ? brokerShort(r.h.source) : ((member(r.memberId) || {}).broker ? brokerShort(member(r.memberId).broker) : '~No broker')); }
var holdLimit = 150;
// Unlisted / delisted / suspended / zero-value holdings get their own section.
var DEAD_LABEL = { unlisted: 'Unlisted', delisted: 'Delisted', suspended: 'Suspended', zero: 'Zero value', auto: 'No market price' };
function deadKind(r) {
  if (!r || r.type !== 'stock') return '';
  var st = r.h.status || '';
  if (st === 'listed') return '';
  if (st) return st;
  var q = r.m || {};
  if (q.hasPrice && q.priceSource !== 'cost' && +q.price > 0 && +q.price <= 2) return 'zero';
  if (q.priceSource === 'cost' && CACHE.lastRefresh && !(+r.h.avgPrice > 0) && !(+r.h.lastPrice > 2)) return 'auto';
  return '';
}
function deadSectionHtml(dead) {
  if (!dead.length) return '';
  var tv = 0, ti = 0; dead.forEach(function (r) { tv += Math.max(0, r.value || 0); ti += r.invested || 0; });
  var open = S.settings.deadOpen !== 0;
  var h = '<div class="section-title" id="deadHead" style="margin:16px 0 6px;cursor:pointer">' + (open ? '▾' : '▸') + ' 🗃 Unlisted, delisted &amp; zero-value · ' + dead.length + ' · ' + C.fmtShort(tv) + '</div>';
  if (!open) return h;
  h += '<div class="card" style="padding:4px 14px"><p class="hint" style="margin:6px 0">Kept out of the main list. Invested ' + C.fmtShort(ti) + '. Tap a holding to change its status.</p>';
  var groups = {}, order = [];
  dead.forEach(function (r) { if (!groups[r.member]) { groups[r.member] = []; order.push(r.member); } groups[r.member].push(r); });
  order.forEach(function (g) {
    h += '<div class="section-title" style="margin:10px 0 0">' + esc(g) + '</div>';
    groups[g].forEach(function (r) { h += rowHtml(r).replace('</div><div class="li-sub">', ' <span class="badge">' + esc(DEAD_LABEL[deadKind(r)] || '') + '</span></div><div class="li-sub">'); });
  });
  return h + '</div>';
}

// 4.01: holdings sold in full stay in the data (C.soldOut) with their trades; listed here with the realised P&L
function soldSectionHtml(lock) {
  var sold = C.summarize(S, ctx(), Object.assign({}, scopeOpts(), { includeClosed: true })).rows.filter(function (r) { return C.soldOut(r.h) && (!lock || r.type === lock); });
  if (!sold.length) return '';
  var tot = 0; sold.forEach(function (r) { tot += +r.h.realizedPnl || 0; });
  var money0 = function (v) { return C.fmtINR(v, 0); };
  return '<div class="card" style="padding:4px 14px;margin-top:12px">' + blockHtml('sold', '✅ Sold holdings · ' + sold.length, sold.map(function (r) {
    return '<div class="list-item" data-id="' + esc(r.id) + '"><div class="grow"><div class="li-title">' + esc(r.name) + '</div><div class="li-sub">' + esc(r.member) + ' · sold ' + C.fmtDate(r.h.soldOut) + '</div></div><div class="li-right"><b class="' + cls(+r.h.realizedPnl || 0) + '">' + sgn(+r.h.realizedPnl || 0, money0) + '</b><span class="muted">realised</span></div></div>';
  }).join(''), 'Realised <b class="' + cls(tot) + '">' + sgn(tot, money0) + '</b> · tap one for its trades') + '</div>';
}
// opts (v2.5): { lock: 'stock' | 'mf', filter, top: html above the list, after: fn } for the Stocks / Mutual funds menus
function renderHoldings(el, opts) {
  opts = opts || {};
  holdFilter = opts.filter || mainHoldFilter;
  var lock = opts.lock || '';
  if (lock) holdFilter.cls = lock;
  var again = function () { renderHoldings(el, opts); };
  var t = C.summarize(S, ctx(), scopeOpts());
  var rows = C.filterRows(t.rows, holdFilter.cls === 'dead' ? Object.assign({}, holdFilter, { cls: 'all' }) : holdFilter);
  if (lock === 'stock' && holdFilter.cap && holdFilter.cap !== 'all') rows = rows.filter(function (r) { return capOfH(r.h) === holdFilter.cap; });
  rows = C.sortRows(rows, S.settings.sort, S.settings.sortDir);
  var mfAll = lock === 'mf' ? rows.slice() : null;
  if (lock === 'mf' && holdFilter.plat) rows = rows.filter(function (r) { return (mfPlatformOf(r.h) || '__none') === holdFilter.plat; });
  if (S.settings.sort === 'broker') { var bdir = S.settings.sortDir === 'desc' ? -1 : 1; rows = rows.slice().sort(function (a, b) { return bdir * brokerKeyOf(a).localeCompare(brokerKeyOf(b)) || b.value - a.value; }); }
  var deadRows = rows.filter(function (r) { return deadKind(r); });
  if (holdFilter.cls === 'dead') { rows = deadRows; }
  else rows = rows.filter(function (r) { return !deadKind(r); });
  var inv = 0, val = 0, pnl = 0, day = 0;
  rows.forEach(function (r) { inv += r.invested; val += r.value; pnl += r.pnl; day += r.dayChange; });
  var h = (opts.top || '') + '<div class="toolbar"><input class="search" id="hq" placeholder="Search ' + (lock === 'stock' ? 'stocks' : (lock === 'mf' ? 'mutual funds' : 'holdings')) + '" value="' + esc(holdFilter.q) + '">';
  h += '<button class="btn ghost sm" id="sortBtn">⇅ ' + esc((SORTS.filter(function (s) { return s[0] === S.settings.sort; })[0] || SORTS[0])[1]) + (S.settings.sortDir === 'asc' ? ' ↑' : ' ↓') + '</button></div>';
  holdView = S.settings.holdView === 'combined' ? 'combined' : (S.settings.holdView === 'folders' ? 'folders' : 'list');
  var comb = holdView === 'combined';
  var foldersOn = holdView === 'folders';
  h += '<div class="seg hv-seg"><button type="button" data-hv="list" class="' + (holdView === 'list' ? 'on' : '') + '">☰ List</button><button type="button" data-hv="folders" class="' + (foldersOn ? 'on' : '') + '">📁 Folders</button><button type="button" data-hv="combined" class="' + (comb ? 'on' : '') + '">⧉ Combined</button></div>';
  var chips = comb ? [['all', 'All'], ['stock', 'Stocks'], ['mf', 'Mutual funds']] : [['all', 'All'], ['stock', 'Stocks'], ['mf', 'Mutual funds'], ['fd', 'FDs']].concat(['sgb', 'bond'].filter(function (k) { return debtShown(k); }).map(function (k) { return [k, k === 'sgb' ? 'SGBs' : 'Bonds']; })).concat([['others', 'Others'], ['dead', '🗃 Unlisted/zero']]);
  if (comb && holdFilter.cls !== 'all' && holdFilter.cls !== 'stock' && holdFilter.cls !== 'mf') holdFilter.cls = 'all';
  if (lock === 'stock') chips = [['all', 'All caps']].concat(['large', 'mid', 'small', 'micro', 'etf', 'none'].map(function (k) { return [k, C.CAP_LABEL[k].replace(' / index fund', '')]; }));
  else if (lock) chips = [];
  if (lock === 'mf' && mfAll) {
    var pg = platformGroups(mfAll);
    if (holdFilter.plat && !pg.some(function (g) { return g.key === holdFilter.plat; })) holdFilter.plat = '';
    if (pg.length) h += '<div class="chips mf-plat-chips" aria-label="Broker / platform"><button class="chip' + (!holdFilter.plat ? ' on' : '') + '" data-mfplat="">All brokers</button>' + pg.map(function (g) { return '<button class="chip' + (holdFilter.plat === g.key ? ' on' : '') + '" data-mfplat="' + esc(g.key) + '">' + esc(g.label) + ' <small>' + g.n + '</small></button>'; }).join('') + '</div>';
  }
  h += '<div class="chips">' + chips.map(function (c) { return lock === 'stock' ? '<button class="chip' + ((holdFilter.cap || 'all') === c[0] ? ' on' : '') + '" data-cap="' + c[0] + '">' + c[1] + '</button>' : '<button class="chip' + (holdFilter.cls === c[0] ? ' on' : '') + '" data-cls="' + c[0] + '">' + c[1] + '</button>'; }).join('');
  if (lock !== 'mf') h += '<button class="chip' + (holdFilter.position === 'short' ? ' on' : '') + '" data-pos="short">Short only</button>';
  h += '<button class="chip' + (holdFilter.pnl === 'gain' ? ' on' : '') + '" data-pnl="gain">Gainers</button>';
  h += '<button class="chip' + (holdFilter.pnl === 'loss' ? ' on' : '') + '" data-pnl="loss">Losers</button></div>';
  if (comb) h += renderCombined(t);
  else h += '<div class="sum-strip"><div><span class="muted">Value</span><b>' + C.fmtShort(val) + '</b></div><div><span class="muted">Invested</span><b>' + C.fmtShort(inv) + '</b></div><div><span class="muted">P&amp;L</span><b class="' + cls(pnl) + '">' + sgn(pnl, C.fmtShort) + '</b></div><div><span class="muted">' + dayWord() + '</span><b class="' + cls(day) + '">' + sgn(day, C.fmtShort) + '</b></div></div>';
  if (comb) { }
  else if (!rows.length) h += '<div class="card empty"><div class="em">📭</div>' + (S.holdings.length ? 'No holdings match these filters.' : 'No holdings yet. Tap + to add one, or use Import.') + '</div>';
  else if (foldersOn || S.settings.sort === 'member') h += foldTreeHtml(rows);
  else {
    if (isWide()) {
      h += '<div class="card wide">' + tableHtml('hold', holdCols(), rows, { sort: 'value', rowAttr: function (r) { return ' data-id="' + esc(r.id) + '"'; } }) + '</div>';
      h += '<p class="hint">Click a column to sort. Short positions add only their unrealised P&amp;L to net worth; the amount shown is market exposure.</p>';
    } else {
    var lastGroup = null, lh = '';
    var shownRows = rows.slice(0, holdLimit);
    shownRows.forEach(function (r) {
      if (S.settings.sort === 'member' && r.member !== lastGroup) { lastGroup = r.member; lh += '<div class="section-title" style="margin:12px 0 0">' + esc(r.member) + '</div>'; }
      if (S.settings.sort === 'broker' && brokerKeyOf(r) !== lastGroup) { lastGroup = brokerKeyOf(r); lh += '<div class="section-title" style="margin:12px 0 0">' + esc(lastGroup.replace(/^~/, '')) + '</div>'; }
      if (S.settings.sort === 'type' && r.cls !== lastGroup) { lastGroup = r.cls; lh += '<div class="section-title" style="margin:12px 0 0">' + esc(C.CLASS_LABEL[r.cls] || r.cls) + '</div>'; }
      lh += rowHtml(r);
    });
    h += '<div class="card" style="padding:4px 14px">' + cboxHtml('hold-' + (lock || 'all'), lh, shownRows.length) + '</div>'; // 4.01: compact box
    if (rows.length > holdLimit) h += '<button class="btn block ghost" id="moreRows">Show more (' + (rows.length - holdLimit) + ' more)</button>';
    h += '<p class="hint">Short positions add only their unrealised P&amp;L to net worth; the amount shown is market exposure.</p>';
    }
  }
  if (!comb && holdFilter.cls !== 'dead') h += deadSectionHtml(deadRows);
  if (!comb) h += soldSectionHtml(lock);
  el.innerHTML = h;
  bindTables(el, function () { again(); });
  bindCommon(el);
  bindFoldTree(el);
  var dh = $('#deadHead', el); if (dh) dh.onclick = function () { S.settings.deadOpen = S.settings.deadOpen === 0 ? 1 : 0; save(); again(); };
  var mb = $('#moreRows', el); if (mb) mb.onclick = function () { holdLimit += 150; again(); };
  $$('[data-hid]', el).forEach(function (n) { n.onclick = function () { openStockSheet(n.getAttribute('data-hid')); }; });
  $$('[data-hv]', el).forEach(function (b) { b.onclick = function () { S.settings.holdView = b.getAttribute('data-hv'); save(); again(); }; });
  var q = $('#hq', el);
  q.oninput = function () { holdFilter.q = q.value; var pos = q.selectionStart; again(); var nq = $('#hq', el); nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) { } };
  $$('[data-cls]', el).forEach(function (b) { b.onclick = function () { holdFilter.cls = b.getAttribute('data-cls'); holdFilter.position = ''; again(); }; });
  $$('[data-cap]', el).forEach(function (b) { b.onclick = function () { holdFilter.cap = b.getAttribute('data-cap'); again(); }; });
  $$('[data-mfplat]', el).forEach(function (b) { b.onclick = function () { holdFilter.plat = b.getAttribute('data-mfplat'); again(); }; });
  $$('[data-pnl]', el).forEach(function (b) { b.onclick = function () { var v = b.getAttribute('data-pnl'); holdFilter.pnl = holdFilter.pnl === v ? '' : v; again(); }; });
  $$('[data-pos]', el).forEach(function (b) { b.onclick = function () { holdFilter.position = holdFilter.position ? '' : 'short'; if (holdFilter.position && !lock) holdFilter.cls = 'all'; again(); }; });
  $('#sortBtn', el).onclick = function () {
    picker('Sort holdings by', SORTS.map(function (s) {
      var on = S.settings.sort === s[0];
      return { label: s[1] + (on ? (S.settings.sortDir === 'asc' ? '  ↑ (tap to flip)' : '  ↓ (tap to flip)') : ''), on: on, value: s[0] };
    }), function (v) {
      if (S.settings.sort === v) S.settings.sortDir = S.settings.sortDir === 'asc' ? 'desc' : 'asc';
      else { S.settings.sort = v; S.settings.sortDir = (v === 'name' || v === 'member' || v === 'type') ? 'asc' : 'desc'; }
      save(); again();
    });
  };
  if (opts.after) opts.after();
}

// 2.19.5: holdings table columns (desktop list and each folder in the Folders view)
function holdCols() {
  return [
    { k: 'name', label: 'Holding', v: function (r) { return r.name.toLowerCase(); }, td: function (r) { return '<td class="nm"><b>' + esc(r.type === 'stock' ? C.stockLabel(r.h) : r.name) + '</b>' + (r.type === 'stock' && r.h.position === 'short' ? ' <span class="badge short">SHORT</span>' : '') + (r.type === 'stock' ? priceTag(r.m.priceSource) : '') + '<small>' + esc(r.type === 'stock' ? r.name : (C.CLASS_LABEL[r.cls] || '')) + '</small></td>'; } },
    { k: 'cap', label: 'Cap', v: function (r) { return r.type === 'stock' ? C.CAP_ORDER.indexOf(capOfH(r.h)) : 99; }, td: function (r) { return '<td>' + (r.type === 'stock' ? capBadge(r.h) : '<span class="muted">—</span>') + '</td>'; } },
    { k: 'member', label: 'Folder', v: function (r) { return r.member; }, td: function (r) { var src = r.type === 'mf' ? (mfPlatformOf(r.h) ? 'via ' + mfPlatformOf(r.h) : '') : (r.h.source && r.h.source !== 'Manual' ? r.h.source : ''); return '<td class="pf">' + memberDot(r.memberId) + esc(r.member) + (src ? '<small>' + esc(src) + '</small>' : '') + '</td>'; } },
    { k: 'qty', label: 'Qty', num: 1, v: function (r) { return +(r.h.qty || r.h.units) || 0; }, td: function (r) { return '<td class="num">' + C.fmtNum(r.h.qty || r.h.units, 3) + '</td>'; } },
    { k: 'avg', label: 'Avg cost', num: 1, v: function (r) { return +r.h.avgPrice || NaN; }, td: function (r) { return '<td class="num">' + (r.h.avgPrice ? C.fmtNum(r.h.avgPrice) : '—') + '</td>'; } },
    { k: 'ltp', label: 'LTP', num: 1, v: function (r) { return r.m.price; }, td: function (r) { return '<td class="num">' + (r.m.hasPrice ? C.fmtNum(r.m.price) : '—') + (r.type === 'stock' ? '<small>' + srcTag(CACHE.quotes[C.yahooSymbol(r.h.symbol, r.h.exchange)]) + '</small>' : '') + '</td>'; } },
    { k: 'dayPct', label: 'Today', num: 1, v: function (r) { return r.m.hasPrice && r.m.dayKnown !== false ? r.dayChangePct : NaN; }, td: function (r) { return dayPctCell(r.m.hasPrice && r.m.dayKnown !== false ? r.dayChangePct : NaN, rowUnitMove(r), r.type === 'mf'); } },
    { k: 'day', label: 'Day P&amp;L', num: 1, v: function (r) { return r.dayChange; }, td: function (r) { return '<td class="num ' + cls(r.dayChange) + '">' + moneyS(r.dayChange) + '</td>'; } },
    { k: 'invested', label: 'Invested', num: 1, v: function (r) { return r.invested; }, td: function (r) { return '<td class="num">' + money(r.type === 'stock' ? r.m.exposure : r.invested) + '</td>'; } },
    { k: 'value', label: 'Value', num: 1, v: function (r) { return r.value; }, td: function (r) { return '<td class="num"><b>' + money(r.type === 'stock' && r.h.position === 'short' ? r.m.marketValue : r.value) + '</b></td>'; } },
    { k: 'pnl', label: 'P&amp;L', num: 1, v: function (r) { return r.pnl; }, td: function (r) { return '<td class="num ' + cls(r.pnl) + '">' + moneyS(r.pnl) + '</td>'; } },
    { k: 'realized', label: 'Realised P&amp;L', num: 1, v: function (r) { return hasImportedPnl(r.h, 'realizedPnl') ? +r.h.realizedPnl : NaN; }, td: function (r) { return '<td class="num ' + (hasImportedPnl(r.h, 'realizedPnl') ? cls(+r.h.realizedPnl) : '') + '">' + (hasImportedPnl(r.h, 'realizedPnl') ? moneyS(+r.h.realizedPnl) : '—') + '</td>'; } },
    { k: 'pnlPct', label: 'P&amp;L %', num: 1, v: function (r) { return r.pnlPct; }, td: function (r) { return fmtPctCell(r.pnlPct, 60); } }
  ];
}
// 2.19.5: Folders view (and sort by Folder): main name › sub-folder groups, collapsed by default, each with totals.
// Open groups are remembered in S.settings.foldOpen (js/foldtree.js); toggling only flips the DOM (no re-render).
function foldInfo(mid) {
  var m = member(mid), p = m ? person(m.personId) : null;
  return { personId: p ? p.id : '', personName: p ? p.name : '', folderName: m ? folderLabel(m, p) : 'No folder' };
}
function foldTotsHtml(t) {
  return '<span class="fold-tot"><b data-amt>' + C.fmtShort(t.value) + '</b><small class="' + cls(t.pnl) + '" data-amt>' + sgn(t.pnl, C.fmtShort) + ' (' + C.fmtPct(t.pnlPct) + ')</small><small class="' + cls(t.day) + '" data-amt>' + sgn(t.day, C.fmtShort) + ' ' + dayWord(true) + '</small></span>';
}
function foldTreeHtml(rows) {
  var tree = FoldTree.build(rows, foldInfo), map = S.settings.foldOpen || {}, all = FoldTree.keys(tree), wide = isWide(), allOn = FoldTree.allOpen(map, all);
  var nF = tree.reduce(function (n, p) { return n + p.folders.length; }, 0);
  var x = '<div class="fold-bar"><span class="muted small">' + tree.length + (tree.length === 1 ? ' name' : ' names') + ' · ' + nF + (nF === 1 ? ' folder' : ' folders') + ' · ' + rows.length + ' holdings</span>' +
    '<button type="button" class="btn ghost sm" id="foldAll" data-open="' + (allOn ? '1' : '0') + '">' + (allOn ? '⊟ Collapse all' : '⊞ Expand all') + '</button></div>';
  x += '<div class="fold-tree">';
  tree.forEach(function (p, pi) {
    var po = FoldTree.isOpen(map, p.key), pp = p.id !== '__none' ? person(p.id) : null;
    x += '<section class="card fold fold-p' + (po ? ' open' : '') + '"><button type="button" class="fold-h" data-fold="' + esc(p.key) + '" aria-expanded="' + po + '" aria-controls="fd_p' + pi + '"><span class="fold-chev" aria-hidden="true">›</span><i class="dot" style="background:' + esc((pp && pp.color) || '#999') + '"></i><span class="fold-nm"><b>' + esc(p.name) + '</b><small>' + p.folders.length + (p.folders.length === 1 ? ' folder' : ' folders') + ' · ' + p.tot.n + (p.tot.n === 1 ? ' holding' : ' holdings') + '</small></span>' + foldTotsHtml(p.tot) + '</button>';
    x += '<div class="fold-b" id="fd_p' + pi + '"' + (po ? '' : ' hidden') + '>';
    p.folders.forEach(function (f, fi) {
      var fo = FoldTree.isOpen(map, f.key), m = member(f.id);
      x += '<div class="fold fold-f' + (fo ? ' open' : '') + '"><button type="button" class="fold-h" data-fold="' + esc(f.key) + '" aria-expanded="' + fo + '" aria-controls="fd_f' + pi + '_' + fi + '"><span class="fold-chev" aria-hidden="true">›</span><i class="dot" style="background:' + esc((m && m.color) || '#999') + '"></i><span class="fold-nm"><b>' + esc(f.name) + '</b><small>' + (m && (m.broker || kindLabel(m.kind)) && (m.broker || kindLabel(m.kind)) !== f.name ? esc(m.broker || kindLabel(m.kind)) + ' · ' : '') + f.tot.n + (f.tot.n === 1 ? ' holding' : ' holdings') + '</small></span>' + foldTotsHtml(f.tot) + '</button>';
      x += '<div class="fold-b fold-rows" id="fd_f' + pi + '_' + fi + '"' + (fo ? '' : ' hidden') + '>';
      if (wide) x += tableHtml('hold', holdCols(), f.rows, { sort: 'value', rowAttr: function (r) { return ' data-id="' + esc(r.id) + '"'; } }).replace(/^<div class="tbl-sort">[\s\S]*?<\/div>/, '');
      else x += cboxHtml('f-' + f.key, f.rows.map(function (r) { return rowHtml(r); }).join(''), f.rows.length); // 4.01: compact box
      x += '</div></div>';
    });
    x += '</div></section>';
  });
  x += '</div><p class="hint">Tap a name or folder (›) to open or close it, or use Expand all / Collapse all. Each one stays the way you left it.' + (wide ? ' Click a column title to sort inside the folders.' : '') + '</p>';
  return x;
}
function bindFoldTree(el) {
  if (!$('.fold-tree', el)) return;
  var keysNow = function () { return $$('[data-fold]', el).map(function (n) { return n.getAttribute('data-fold'); }); };
  var setBtn = function () {
    var b = $('#foldAll', el); if (!b) return;
    var on = FoldTree.allOpen(S.settings.foldOpen, keysNow());
    b.setAttribute('data-open', on ? '1' : '0'); b.textContent = on ? '⊟ Collapse all' : '⊞ Expand all';
  };
  var apply = function (n, open) {
    n.setAttribute('aria-expanded', open ? 'true' : 'false');
    var body = document.getElementById(n.getAttribute('aria-controls'));
    if (n.parentNode) n.parentNode.classList.toggle('open', open);
    if (body) { if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', ''); }
  };
  $$('[data-fold]', el).forEach(function (n) {
    n.onclick = function () {
      var k = n.getAttribute('data-fold'), open = !FoldTree.isOpen(S.settings.foldOpen, k);
      S.settings.foldOpen = FoldTree.setOpen(S.settings.foldOpen, k, open); save();
      apply(n, open); setBtn();
    };
  });
  var all = $('#foldAll', el);
  if (all) all.onclick = function () {
    var open = all.getAttribute('data-open') !== '1';
    S.settings.foldOpen = FoldTree.setAll(S.settings.foldOpen, keysNow(), open); save();
    $$('[data-fold]', el).forEach(function (n) { apply(n, open); }); setBtn();
  };
}

// ---------------- combined holdings: one stock / fund across every person and folder ----------------
var holdView = 'list'; // 'list' | 'combined'
var gsTab = 'holders';  // last tab used in the stock sheet
function nameKey(n) {
  return String(n || '').toLowerCase().replace(/\((nse|bse)\)/g, ' ').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|ltd|limited|pvt|private|co|company|corp|corporation|inc|eq|nse|bse)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
// Union-find over all stock / MF holdings. Stocks link by ISIN, exchange-free symbol, BSE scrip code
// (a 6-digit symbol, the cached BSE search, or the code on the live quote) and normalised company name,
// so NSE RELIANCE and BSE 500325 land in one group. Funds link by scheme code, then ISIN, then name.
function groupIndex() {
  var parent = {}, keyOf = {}, bse = CACHE.bse || {};
  function add(x) { if (!(x in parent)) parent[x] = x; }
  function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  function link(a, b) { add(a); add(b); var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
  S.holdings.forEach(function (h) {
    var node = 'h:' + h.id; add(node);
    if (h.type === 'stock') {
      var sym = C.cleanSymbol(h.symbol || ''), q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)] || {};
      if (h.isin) link(node, 'SI:' + String(h.isin).toUpperCase());
      if (/^\d{6}$/.test(sym)) link(node, 'SB:' + sym);
      else if (sym) { link(node, 'SY:' + sym); if (bse[sym]) link(node, 'SB:' + bse[sym]); }
      if (q.exCode) link(node, 'SB:' + q.exCode);
      var nk = nameKey(h.name); if (nk.length >= 3) link(node, 'SN:' + nk);
    } else if (h.type === 'mf') {
      if (h.schemeCode) link(node, 'M:' + h.schemeCode);
      if (h.msId) link(node, 'MS:' + h.msId);
      if (h.isin) link(node, 'MI:' + String(h.isin).toUpperCase());
      if (!h.schemeCode && !h.isin && nameKey(h.name)) link(node, 'MN:' + nameKey(h.name));
    }
  });
  S.holdings.forEach(function (h) { if (h.type === 'stock' || h.type === 'mf') keyOf[h.id] = find('h:' + h.id); });
  return keyOf;
}
function buildGroups(rows, keyOf) {
  var by = {}, list = [];
  rows.forEach(function (r) {
    if (r.type !== 'stock' && r.type !== 'mf') return;
    var k = keyOf[r.id]; if (!k) return;
    var g = by[k];
    if (!g) { g = by[k] = { key: k, type: r.type, rows: [], longQty: 0, shortQty: 0, longCost: 0, shortCost: 0, shortMv: 0, exposure: 0, invested: 0, value: 0, mv: 0, pnl: 0, day: 0, persons: [], folders: [] }; list.push(g); }
    g.rows.push(r);
    var p = personOf(r.memberId), pid = p ? p.id : '_none';
    if (g.persons.indexOf(pid) < 0) g.persons.push(pid);
    if (g.folders.indexOf(r.memberId) < 0) g.folders.push(r.memberId);
    if (r.type === 'stock') {
      var q = +r.h.qty || 0;
      if (r.h.position === 'short') { g.shortQty += q; g.shortCost += r.m.exposure; g.shortMv += r.m.marketValue; }
      else { g.longQty += q; g.longCost += r.m.exposure; g.mv += r.m.marketValue; }
      g.exposure += r.m.exposure;
    } else { g.longQty += +r.h.units || 0; g.longCost += r.invested; g.exposure += r.invested; g.mv += r.value; }
    g.invested += r.invested; g.value += r.value; g.pnl += r.pnl; g.day += r.dayChange;
  });
  list.forEach(function (g) {
    var pick = function (f) { return g.rows.filter(f)[0]; };
    var rep = g.type === 'stock'
      ? (pick(function (r) { return r.m.priceSource === 'live' && (r.h.exchange || 'NSE') === 'NSE' && !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)); }) || pick(function (r) { return r.m.priceSource === 'live'; }) || pick(function (r) { return r.m.hasPrice; }) || g.rows[0])
      : (pick(function (r) { return r.m.hasPrice; }) || g.rows[0]);
    var named = g.type === 'stock' ? (pick(function (r) { return !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)) && (r.h.exchange || 'NSE') === 'NSE'; }) || pick(function (r) { return !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)); }) || rep) : rep;
    g.rep = rep; g.repId = rep.id;
    g.symbol = g.type === 'stock' ? named.h.symbol : '';
    g.label = g.type === 'stock' ? (g.rows.map(function (r) { return C.stockLabel(r.h); }).filter(function (l) { return !C.isCodeLike(l); })[0] || C.stockLabel(named.h)) : '';
    g.name = (named.h.name && !C.isCodeLike(named.h.name) && !/\((bse|nse)\)/i.test(named.h.name)) ? named.h.name : (g.rows.map(function (r) { return r.type === 'stock' ? C.stockName(r.h) : r.h.name; }).filter(function (n) { return n && !C.isCodeLike(n) && !/\((bse|nse)\)/i.test(n); }).sort(function (a, b) { return b.length - a.length; })[0] || named.name);
    g.ys = g.type === 'stock' ? C.yahooSymbol(rep.h.symbol, rep.h.exchange) : '';
    g.quote = g.type === 'stock' ? CACHE.quotes[g.ys] : CACHE.navs[rep.h.schemeCode];
    g.price = rep.m.price; g.hasPrice = rep.m.hasPrice; g.priceSource = rep.m.priceSource;
    g.dayPct = rep.m.hasPrice && rep.m.dayKnown !== false ? (g.type === 'stock' && rep.h.position === 'short' ? -rep.dayChangePct : rep.dayChangePct) : NaN;
    g.chg = rowUnitMove(rep); // 3.14: today's ₹ move per share / unit
    g.avg = g.longQty ? g.longCost / g.longQty : NaN;
    g.shortAvg = g.shortQty ? g.shortCost / g.shortQty : NaN;
    g.pnlPct = g.exposure ? g.pnl / g.exposure * 100 : 0;
    var ex = {}; g.rows.forEach(function (r) { if (r.type === 'stock') ex[(r.h.exchange || (/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)) ? 'BSE' : 'NSE'))] = 1; });
    g.exchanges = Object.keys(ex).sort().reverse();
    g.isin = (g.rows.filter(function (r) { return r.h.isin; })[0] || { h: {} }).h.isin || '';
    g.searchText = (g.symbol + ' ' + (g.label || '') + ' ' + g.name + ' ' + (g.isin || '') + ' ' + g.rows.map(function (r) { return r.h.symbol || ''; }).join(' ')).toLowerCase();
  });
  return list;
}
function personDots(g) {
  return g.persons.map(function (pid) { var p = person(pid); return '<i class="dot" title="' + esc(p ? p.name : 'Unassigned') + '" style="background:' + esc((p && p.color) || '#999') + '"></i>'; }).join('');
}
function holdersText(g) { return g.persons.length + (g.persons.length === 1 ? ' person' : ' people') + ' · ' + g.folders.length + (g.folders.length === 1 ? ' folder' : ' folders'); }
function qtyUnit(g) { return g.type === 'mf' ? 'units' : 'sh'; }
function groupQtyHtml(g) {
  var x = C.fmtNum(g.longQty, g.type === 'mf' ? 3 : 4);
  if (g.shortQty) x = (g.longQty ? x + ' ' : '') + '<span class="badge short">SHORT ' + C.fmtNum(g.shortQty, 4) + '</span>';
  return x;
}
function sortGroups(list) {
  var key = S.settings.sort, d = S.settings.sortDir === 'asc' ? 1 : -1;
  var get = { name: function (g) { return (g.label || g.symbol || g.name).toLowerCase(); }, value: function (g) { return g.value; }, invested: function (g) { return g.invested; }, pnl: function (g) { return g.pnl; }, pnlPct: function (g) { return g.pnlPct; }, day: function (g) { return g.day; }, dayPct: function (g) { return isFinite(g.dayPct) ? g.dayPct : -1e9; }, member: function (g) { return g.persons.length * 1000 + g.folders.length; }, type: function (g) { return g.type + '\u0000' + (g.symbol || g.name).toLowerCase(); } }[key] || function (g) { return g.value; };
  return list.slice().sort(function (a, b) { var x = get(a), y = get(b); return x < y ? -d : (x > y ? d : 0); });
}
function renderCombined(t) {
  var keyOf = groupIndex();
  var capF = holdFilter.cap && holdFilter.cap !== 'all' && holdFilter.cls === 'stock' ? holdFilter.cap : '';
  var rows = t.rows.filter(function (r) { return (r.type === 'stock' || r.type === 'mf') && (holdFilter.cls === 'all' || holdFilter.cls === r.type) && (!capF || capOfH(r.h) === capF); });
  var groups = buildGroups(rows, keyOf);
  var q = (holdFilter.q || '').toLowerCase();
  groups = groups.filter(function (g) {
    if (q && g.searchText.indexOf(q) < 0) return false;
    if (holdFilter.pnl === 'gain' && g.pnl < 0) return false;
    if (holdFilter.pnl === 'loss' && g.pnl >= 0) return false;
    if (holdFilter.position === 'short' && !g.shortQty) return false;
    return true;
  });
  groups = sortGroups(groups);
  var inv = 0, val = 0, pnl = 0, day = 0;
  groups.forEach(function (g) { inv += g.invested; val += g.value; pnl += g.pnl; day += g.day; });
  var nS = groups.filter(function (g) { return g.type === 'stock'; }).length, nM = groups.length - nS, multi = groups.filter(function (g) { return g.folders.length > 1; }).length;
  var h = '<div class="sum-strip"><div><span class="muted">Value</span><b>' + C.fmtShort(val) + '</b></div><div><span class="muted">Invested</span><b>' + C.fmtShort(inv) + '</b></div><div><span class="muted">P&amp;L</span><b class="' + cls(pnl) + '">' + sgn(pnl, C.fmtShort) + '</b></div><div><span class="muted">' + dayWord() + '</span><b class="' + cls(day) + '">' + sgn(day, C.fmtShort) + '</b></div></div>';
  h += '<p class="hint comb-note">' + nS + ' stock' + (nS === 1 ? '' : 's') + (nM ? ' · ' + nM + ' fund' + (nM === 1 ? '' : 's') : '') + ' combined across ' + esc(scopeName() === 'Whole family' ? 'the whole family' : scopeName()) + (multi ? ' · ' + multi + ' held in more than one folder' : '') + '. Tap one to see who holds how much.' + (holdFilter.cls !== 'all' && holdFilter.cls !== 'stock' && holdFilter.cls !== 'mf' ? '' : '') + '</p>';
  if (!groups.length) return h + '<div class="card empty"><div class="em">📭</div>' + (holdFilter.cls === 'fd' || holdFilter.cls === 'others' ? 'The combined view covers stocks and mutual funds. Switch to List for FDs and other assets.' : 'No stocks or funds match these filters.') + '</div>';
  if (isWide()) {
    h += '<div class="card wide">' + tableHtml('comb', [
      { k: 'name', label: 'Stock / fund', v: function (g) { return (g.label || g.symbol || g.name).toLowerCase(); }, td: function (g) { return '<td class="nm"><b>' + esc(g.type === 'stock' ? (g.label || g.symbol) : g.name) + '</b>' + (g.shortQty ? ' <span class="badge short">SHORT</span>' : '') + (g.type === 'stock' ? priceTag(g.priceSource) : '') + '<small>' + esc(g.type === 'stock' ? g.name : 'Mutual fund · ' + (g.rep.h.schemeCode || '')) + '</small></td>'; } },
      { k: 'holders', label: 'Held by', v: function (g) { return g.persons.length * 1000 + g.folders.length; }, td: function (g) { return '<td class="pf"><span class="pdots">' + personDots(g) + '</span>' + g.persons.length + (g.persons.length === 1 ? ' person' : ' people') + '<small>' + g.folders.length + (g.folders.length === 1 ? ' folder' : ' folders') + '</small></td>'; } },
      { k: 'qty', label: 'Qty', num: 1, v: function (g) { return g.longQty - g.shortQty; }, td: function (g) { return '<td class="num"><b>' + groupQtyHtml(g) + '</b></td>'; } },
      { k: 'avg', label: 'Avg cost', num: 1, v: function (g) { return g.avg; }, td: function (g) { return '<td class="num">' + (isFinite(g.avg) ? C.fmtNum(g.avg, g.type === 'mf' ? 4 : 2) : (isFinite(g.shortAvg) ? C.fmtNum(g.shortAvg) + '<small>sell</small>' : '—')) + '</td>'; } },
      { k: 'ltp', label: 'LTP', num: 1, v: function (g) { return g.price; }, td: function (g) { return '<td class="num">' + (g.hasPrice ? C.fmtNum(g.price, g.type === 'mf' ? 4 : 2) : '—') + (g.type === 'stock' ? '<small>' + srcTag(g.quote) + '</small>' : '<small>NAV</small>') + '</td>'; } },
      { k: 'dayPct', label: 'Today', num: 1, v: function (g) { return g.dayPct; }, td: function (g) { return dayPctCell(g.dayPct, g.chg, g.type === 'mf'); } },
      { k: 'invested', label: 'Invested', num: 1, v: function (g) { return g.exposure; }, td: function (g) { return '<td class="num">' + money(g.exposure) + '</td>'; } },
      { k: 'value', label: 'Value', num: 1, v: function (g) { return g.value; }, td: function (g) { return '<td class="num"><b>' + money(g.value) + '</b></td>'; } },
      { k: 'pnl', label: 'P&amp;L', num: 1, v: function (g) { return g.pnl; }, td: function (g) { return '<td class="num ' + cls(g.pnl) + '">' + moneyS(g.pnl) + '</td>'; } },
      { k: 'pnlPct', label: 'P&amp;L %', num: 1, v: function (g) { return g.pnlPct; }, td: function (g) { return fmtPctCell(g.pnlPct, 60); } }
    ], groups, { sort: 'value', rowAttr: function (g) { return ' data-hid="' + esc(g.repId) + '"'; } }) + '</div>';
  } else {
    h += '<div class="card" style="padding:4px 14px">' + groups.map(function (g) {
      var sub2 = (g.longQty || !g.shortQty ? C.fmtNum(g.longQty, g.type === 'mf' ? 3 : 4) + ' ' + qtyUnit(g) : '') + (g.shortQty ? ' <span class="badge short">SHORT ' + C.fmtNum(g.shortQty, 4) + '</span>' : '') + (isFinite(g.avg) ? ' · avg ' + C.fmtINR(g.avg, g.type === 'mf' ? 2 : 2) : '') + (g.hasPrice ? ' · ' + (g.type === 'mf' ? 'NAV ' + C.fmtNum(g.price, 2) : C.fmtINR(g.price) + ' ' + srcTag(g.quote)) : '');
      return '<div class="list-item cg" data-hid="' + esc(g.repId) + '"><div class="avatar" style="background:' + (CLASS_COLOR[g.type] || '#999') + '22;font-size:18px">' + (CLASS_ICON[g.type] || '💼') + '</div>' +
        '<div class="grow"><div class="li-title">' + esc(g.type === 'stock' ? (g.label || g.symbol) : g.name) + (g.type === 'stock' ? priceTag(g.priceSource) : '') + '</div>' +
        (g.type === 'stock' ? '<div class="li-sub">' + esc(g.name) + '</div>' : '') +
        '<div class="li-sub">' + sub2 + '</div>' +
        '<div class="li-sub cg-holders"><span class="pdots">' + personDots(g) + '</span>' + holdersText(g) + (isFinite(g.dayPct) ? ' · ' + (isFinite(g.chg) ? unitMoveHtml(g.chg, g.type === 'mf') + ' · ' : '') + '<span class="' + cls(g.dayPct) + '">' + C.fmtPct(g.dayPct) + ' today</span>' : '') + '</div></div>' +
        '<div class="li-right"><b>' + C.fmtINR(g.value, 0) + '</b><span class="' + cls(g.pnl) + '">' + sgn(g.pnl, function (v) { return C.fmtINR(v, 0); }) + ' (' + C.fmtPct(g.pnlPct) + ')</span></div></div>';
    }).join('') + '</div>';
  }
  h += '<p class="hint">The same company is merged across NSE and BSE (by ISIN, BSE scrip code or name) and across every folder; funds by scheme code. Average cost is quantity-weighted.</p>';
  return h;
}
function bindFdActs(el) {
  $$('[data-fdact]', el).forEach(function (b) {
    b.onclick = function (e) {
      e.stopPropagation(); e.preventDefault();
      var a = b.getAttribute('data-fdact'), id = b.getAttribute('data-fid');
      if (a === 'closed' || a === 'withdrawn') setFdStatus(id, 'closed');
      else if (a === 'renewed' || a === 'autorenewed') { setFdStatus(id, 'renewed'); openRenewedFd(id); }
      else if (a === 'renewadd') openRenewedFd(id);
      else if (a === 'reopen') setFdStatus(id, '');
      else if (a === 'goto') openHolding(id);
      else if (a === 'viewren') viewRenewalCopy(id);
      else if (a === 'attachren') attachRenewalCopy(id);
      else if (a === 'early') openFdEarly(id); // 4.01
    };
  });
}
// ======================= 2.14.6: Sovereign Gold Bonds (SGBs) and bonds =======================
// Own classes (C.viewClass 'sgb' / 'bond'), own screens (tabs 'sgbs' / 'bonds'), own forms. A screen / tile shows
// automatically when the portfolio holds one; otherwise only after ticking Settings > Show SGBs / Show Bonds.
// "Add SGB" / "Add bond" are always in the + menus. Matured ones stay in net worth until marked Redeemed.
var DEBT = { sgb: { tab: 'sgbs', icon: '🪙', one: 'SGB', many: 'SGBs', long: 'Sovereign Gold Bonds', set: 'showSgb' }, bond: { tab: 'bonds', icon: '📜', one: 'bond', many: 'Bonds', long: 'Bonds', set: 'showBond' } };
var debtShowRedeemed = { sgb: false, bond: false };
function debtHeld(kind) { return C.hasDebt(S, kind); }
function debtShown(kind) { return !!S && !!S.settings && (debtHeld(kind) || !!S.settings[DEBT[kind].set]); }
function debtTabShown(t) { return t === 'sgbs' ? debtShown('sgb') : (t === 'bonds' ? debtShown('bond') : true); }
// drawer menu entries; the rail is rebuilt when they change
function syncDebtNav() {
  var ch = false;
  $$('#tabbar [data-tab="sgbs"], #tabbar [data-tab="bonds"]').forEach(function (b) { var hid = !debtTabShown(b.getAttribute('data-tab')); if (b.hidden !== hid) { b.hidden = hid; ch = true; } });
  if (ch) { var rail = $('#navRail'); if (rail) { rail.innerHTML = ''; if (!rail.hidden) applyMenuLayout(); } }
}
function debtSymbols() {
  var set = {};
  S.holdings.forEach(function (h) { if (C.isDebt(h) && h.symbol && !C.debtRedeemed(h)) set[C.yahooSymbol(h.symbol, h.exchange)] = 1; });
  return Object.keys(set);
}
function toastAction(msg, label, fn, ms) {
  var t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span> <button type="button" class="toast-undo">' + esc(label) + '</button>';
  t.classList.add('show', 'has-btn');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show', 'has-btn'); }, ms || 10000);
  $('.toast-undo', t).onclick = function () { clearTimeout(t._h); t.classList.remove('show', 'has-btn'); fn(); };
}
function debtMovedText(moved) {
  var n = { sgb: 0, bond: 0 }; moved.forEach(function (x) { n[x.kind]++; });
  return [n.sgb ? n.sgb + ' SGB' + (n.sgb === 1 ? '' : 's') : '', n.bond ? n.bond + ' bond' + (n.bond === 1 ? '' : 's') : ''].filter(Boolean).join(' and ');
}
function undoDebtMoves(ids) {
  var n = 0; S.holdings.forEach(function (h) { if (ids.indexOf(h.id) >= 0 && C.undoDebt(h)) n++; });
  if (S.settings.debt2146) S.settings.debt2146.undone = (S.settings.debt2146.undone || 0) + n;
  save(); render(true); toast(n ? n + ' moved back' : 'Nothing to move back');
}
// one-time notice for the 2.14.6 move (C.migrate sets pending); shown once the app is unlocked and the cover is gone
function debtMigNotice() {
  var mg = S.settings.debt2146;
  if (!mg || !mg.pending || appLocked || document.querySelector('#splash:not(.out)')) return;
  mg.pending = 0; save();
  var moved = (mg.moved || []).filter(function (x) { return S.holdings.some(function (h) { return h.id === x.id && C.isDebt(h); }); });
  if (!moved.length) return;
  setTimeout(function () { toastAction(debtMovedText(moved) + ' found in your holdings: now under SGBs / Bonds (nothing deleted)', 'Undo', function () { undoDebtMoves(moved.map(function (x) { return x.id; })); }, 12000); }, 600);
}
// after an import: SGB / bond rows that came in as stocks (C.toDebt in draftToHolding)
function debtImportNotice(ids) {
  if (!ids.length) return;
  var moved = S.holdings.filter(function (h) { return ids.indexOf(h.id) >= 0 && C.isDebt(h); }).map(function (h) { return { id: h.id, kind: h.subtype }; });
  if (moved.length) setTimeout(function () { toastAction(debtMovedText(moved) + ' imported under SGBs / Bonds', 'Keep as stocks', function () { undoDebtMoves(moved.map(function (x) { return x.id; })); }); }, 2600);
}
function debtSettingsHtml() {
  return '<div class="card"><h3>SGBs &amp; bonds</h3>' + ['sgb', 'bond'].map(function (k) {
    var held = debtHeld(k), D = DEBT[k];
    return '<label class="row check-row"><input type="checkbox" data-dshow="' + k + '"' + (held || S.settings[D.set] ? ' checked' : '') + (held ? ' disabled' : '') + '> <span><b>Show ' + D.many + '</b><small class="hint" style="display:block">' + (held ? 'Shown automatically: your portfolio holds ' + D.many + '.' : 'Tick to add the ' + D.long + ' screen and tile' + (k === 'sgb' ? ' (Sovereign Gold Bonds: 2.5% interest, 8-year term)' : ' (bonds, NCDs, G-secs, T-bills)') + '. “Add ' + D.one + '” is always in the + menu.') + '</small></span></label>';
  }).join('') + '</div>';
}
function bindDebtSettings(el) {
  $$('[data-dshow]', el).forEach(function (c) { c.onchange = function () { var k = c.getAttribute('data-dshow'); S.settings[DEBT[k].set] = c.checked ? 1 : 0; save(); render(true); if (c.checked) toast(DEBT[k].long + ' screen added · Menu › Home tiles'); }; });
}
