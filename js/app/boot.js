/* MarketView · start-up: js/market.js bridge, boot(), window.__app (loaded last)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// 2.19.1: once the scans have been used, keep them current in the background (after the close it picks up the formed candle).
// 3.13: ensureSignals here is the stub from js/app/lazy.js, so the Signals code loads only when there are saved scans
setTimeout(function bgSig() { try { if (CACHE.sig && Object.keys(CACHE.sig).length && !document.hidden) ensureSignals(false, true); } catch (e) { } setTimeout(bgSig, 20 * 60000); }, 30000);


// ================= 2.13.0: bridge for js/market.js (live bar, Live market screen, extra search engines) =================
let liveRepaintAt = 0;
function exposeBridge() {
  window.DP = {
    yahoo(path) { return WEB ? window.WebNet.get(`https://query1.finance.yahoo.com${path}`, { ttl: 0 }) : yahoo(path); },
    get(url, o) { return WEB ? window.WebNet.get(url, Object.assign({ ttl: 0 }, o || {})) : httpGet(url); },
    // 2.16.0: the user's own relay (relay/worker.js) from an unlocked NSE / Breeze / BSE key, for NCDEX / IBJA pages
    relay() { if (!WEB) return null; const k = liveKeys().filter(x => x.provider !== 'custom' && /^https:\/\//i.test(x.relayUrl || '') && x.relayToken)[0]; return k ? { url: String(k.relayUrl).replace(/\/+$/, ''), token: k.relayToken } : null; },
    toast, openSheet, esc, setTab,
    openSearch(q, eng) { return openGlobalSearch(q || '', eng || 'all'); },
    heldSymbols() { return stockSymbols(); },
    isHeld(ys) { return stockSymbols().indexOf(ys) >= 0; },
    heldQuotes() {
      const nm = {};
      S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol) { const k = C.yahooSymbol(h.symbol, h.exchange); if (!nm[k]) nm[k] = C.stockLabel ? C.stockLabel(h) : h.symbol; } });
      return stockSymbols().map(ys => { const q = CACHE.quotes[ys]; return q && isFinite(q.price) && q.prevClose > 0 ? { sym: ys, name: nm[ys] || ys, price: q.price, pct: (q.price - q.prevClose) / q.prevClose * 100 } : null; }).filter(Boolean);
    },
    openHolding(ys) {
      const h = S.holdings.filter(x => x.type === 'stock' && x.symbol && C.yahooSymbol(x.symbol, x.exchange) === ys)[0];
      if (!h) return;
      while (sheetStack.length) closeTop();
      openHolding(h.id);
    },
    // live prices for the stocks you hold flow into the same cache the portfolio uses, then the open screen repaints
    applyQuotes(m, syms) {
      const mine = {}; stockSymbols().forEach(s => { mine[s] = 1; });
      let n = 0;
      (syms || Object.keys(m)).forEach(s => { if (mine[s] && m[s] && isFinite(m[s].price)) { const q = Object.assign({}, m[s]); delete q.series; applySparkQuote(s, q); n++; } });
      if (!n) return;
      CACHE.lastRefresh = Date.now(); saveCache();
      const t = Date.now();
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (t - liveRepaintAt > 8000 && !sheetStack.length && !typing && !document.hidden && /^(dashboard|stocks|holdings)$/.test(tab)) { liveRepaintAt = t; render(true); }
    }
  };
}

function boot() {
  load(); maybeAutoBackup(); applyTheme(); applyLayout(); bindFab(); bindOverflowMenu();
  window.addEventListener('pagehide', flushUi); document.addEventListener('visibilitychange', function () { if (document.hidden) flushUi(); }); setTimeout(purgeTrash, 5000); setTimeout(function () { ensureMfCodes(); }, 2500);
  document.addEventListener('click', function (e) {
    var tile = e.target && e.target.closest && e.target.closest('.qtile, [data-tab], [data-navroute], .nav-route, .drawer-nav button, .fund-sections button, .candle-types button, .menu-row, .bottom-nav button, .nav-rail button, .nav-rudder button');
    if (!tile || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    tile.classList.remove('menu-tile-click');
    void tile.offsetWidth;
    tile.classList.add('menu-tile-click');
    tile.addEventListener('animationend', function () { tile.classList.remove('menu-tile-click'); }, { once: true });
    setTimeout(function () { tile.classList.remove('menu-tile-click'); }, 320);
  });
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('[data-mspick]'); if (b) { e.preventDefault(); chooseMfScheme(b.getAttribute('data-mspick')); return; } var u = e.target && e.target.closest && e.target.closest('[data-msuse]'); if (u) { e.preventDefault(); var k = u.getAttribute('data-msuse'), sg = ((CACHE.msTry || {})[k] || {}).suggest; if (sg) { rememberMfCode(k, sg.code, sg.name, 'user'); save(); toast('Saved: ' + sg.name); render(true); refreshAll(); } } });
  var sp = $('#splash'); if (sp) { sp.onclick = function () { hideSplash(true); }; }
  $$('#bottomNav [data-bn]').forEach(function (b) { b.onclick = function () { var t = b.getAttribute('data-bn'); if (t === 'menu') { openNavSheet(); return; } closeDrawer(); setTab(t); }; });
  $$('#navRudder [data-rd]').forEach(function (b) { b.onclick = function () { var t = b.getAttribute('data-rd'); if (t === 'menu') { openNavSheet(); return; } while (sheetStack.length) closeTop(); setTab(t); }; });
  var nrl = $('#navRail'); if (nrl) nrl.onclick = function (e) { var b = e.target.closest('[data-navroute]'); if (!b) return; while (sheetStack.length) closeTop(); setTab(b.getAttribute('data-navroute')); };
  var dx = $('#drawerExit'); if (dx) dx.onclick = function () { closeDrawer(); askExit(); };
  if (S.settings.dashAlloc) dashAlloc = S.settings.dashAlloc;
  if (S.settings.heatMode === 'pnl') heatMode = 'pnl';
  if (S.settings.heatScope === 'all') heatScope = 'all';
  $$('#tabbar button').forEach(function (b) { b.onclick = function () { while (sheetStack.length) closeTop(); if (drawerIsOverlay()) closeDrawer(); setTab(b.getAttribute('data-tab')); }; });
  initSidePanel();
  $('#menuBtn').onclick = function () { if (document.body.classList.contains('drawer-open')) closeDrawer(); else openPrimaryNav(); };
  $('#drawerMenuMode').onclick = function () { setDrawerMenuMode(!drawerGridMode); };
  var navFab = $('#navFab'); if (navFab) navFab.onclick = function (e) { e.stopPropagation(); openNavFabMenu(); };
  var navFabMenu = $('#navFabMenu'); if (navFabMenu) navFabMenu.onclick = function (e) {
    var b = e.target.closest('[data-navroute]'); if (!b) return;
    var destination = b.getAttribute('data-navroute'); closeNavFabMenu(); setTab(destination);
  };
  $('#drawerClose').onclick = closeDrawer;
  var stg = $('#sideToggle'); if (stg) stg.onclick = function () { toggleSideRail(); };
  syncSideToggle();
  var ssb = $('#sideScopeBtn'); if (ssb) ssb.onclick = function () { if (document.documentElement.classList.contains('side-rail')) toggleSideRail(false); var open = !document.body.classList.contains('side-scope-open'); document.body.classList.toggle('side-scope-open', open); ssb.setAttribute('aria-expanded', String(open)); };
  $$('#tabbar [data-tab]').forEach(function (b) { var l = $('span', b); if (l && !b.title) b.title = l.textContent; });
  $('#scrim').onclick = closeDrawer;
  $('#drawerVer').textContent = APP_NAME + ' ' + APP_VERSION + (WEB ? ' · web' : '');
  // swipe the drawer closed
  var dx0 = null, drw = $('#drawer');
  drw.addEventListener('touchstart', function (e) { dx0 = e.touches[0].clientX; }, { passive: true });
  drw.addEventListener('touchend', function (e) { if (dx0 !== null && dx0 - ((e.changedTouches[0] || {}).clientX || dx0) > 60 && drawerIsOverlay()) closeDrawer(); dx0 = null; });
  $('#btnRefresh').onclick = function () { if (tab === 'news') { CACHE.news = {}; renderNews($('#main')); } refreshAll({ force: true }); };
  $('#memberChip').onclick = chooseMember;
  var bs = $('#btnSearch'); if (bs) bs.onclick = function () { openGlobalSearch(); };
  var dsr = $('#drawerSearch'); if (dsr) dsr.onclick = function () { openGlobalSearch(); };
  document.addEventListener('keydown', function (e) { var t = e.target, typing = t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable); if (appLocked) return; if (((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) || (e.key === '/' && !typing && !sheetStack.length)) { e.preventDefault(); openGlobalSearch(); } });
  if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', applyTheme); }
  setupPTR();
  var wasWide = isWide(), rzT;
  // 2.13.0: only a real width change re-renders; phones fire height-only resizes while scrolling (address bar,
  // keyboard), which used to rebuild the whole dashboard again and again and made the app feel stuck.
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(function () { var w = isWide(), vw = window.innerWidth; if (w !== wasWide) { wasWide = w; lastW = vw; closeDrawer(); render(true); } else if (Math.abs(vw - lastW) > 40 && (tab === 'dashboard' || tab === 'reports')) { lastW = vw; render(true); } }, 200); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (sheetStack.length || $('.modal-bg') || document.body.classList.contains('drawer-open') || ($('#overflowMenu') && !$('#overflowMenu').hidden))) window.__onBack(); });
  var qt = (location.search.match(/[?&]tab=(\w+)/) || [])[1];
  if (qt && /^(dashboard|holdings|stocks|fundamentals|stockanalysis|mfs|fds|sgbs|bonds|reports|signals|news|import|settings|family|analysis|profiles|docs|apikeys|downloads|themes|candles|reminders)$/.test(qt)) tab = qt;
  else { var lt = ''; try { lt = sessionStorage.getItem('b2_tab') || ''; } catch (e) { } if (lt && /^(dashboard|holdings|stocks|fundamentals|stockanalysis|mfs|fds|sgbs|bonds|reports|signals|news|import|settings|family|analysis|profiles|docs|apikeys|downloads|themes|candles|reminders)$/.test(lt)) tab = lt; } // 2.19.7: stay on the same screen after a reload
  setTab(tab); var stale = !CACHE.lastRefresh || Date.now() - CACHE.lastRefresh > 60000; exposeBridge(); if (stale) refreshAll(); /* 3.13: prices start right after the first render */ renderDrawerScope(); renderInstallTop();
  acctBoot(); // 2.9.0: account sign-in screen when this device has an account
  hideSplash(false, showAppLock); // show the app PIN / fingerprint prompt only after the opening screen
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('[data-act="unlockkeys"]'); if (b) { e.preventDefault(); unlockKeys(function () { refreshAll({ force: true }); }); } });
  if (/[?&]code=/.test(location.search)) setTimeout(finishDropboxAuth, appLocked ? 0 : 300);
  setupBack();
  setTimeout(notifyDueFds, 2500);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) notifyDueFds(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) processMfSips(false); });
  setTimeout(function () { processMfSips(false); }, 3500);
  var du = $('#drawerUpdate'); if (du) du.onclick = function () { if (drawerIsOverlay()) closeDrawer(); if (updateInfo) openUpdateSheet(); else checkForUpdate(true); };
  renderUpdateBadge();
  var lastChk = +(localStorage.getItem('fp_upd_check') || 0);
  setTimeout(function () { checkForUpdate(false); }, 4000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - (+(localStorage.getItem('fp_upd_check') || 0)) > 6 * 3600000) checkForUpdate(false); });
  // 3.13: the stale check, the market bridge and the first price refresh run right after setTab() above


  setTimeout(function () { need('market').then(function () { window.Market.init(window.DP); }, function () { }); }, 1200);
  setTimeout(function () { resolveStockNames().catch(function () { }); }, 3000);
  setInterval(function () {
    updateHeader();
    if (Date.now() - sipLastCheckAt >= 3600000) processMfSips(false);
    if (S.settings.autoRefresh && C.isMarketOpen() && !document.hidden) refreshAll();
  }, 60000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && CACHE.lastRefresh && Date.now() - CACHE.lastRefresh > 60000 && (C.isMarketOpen() || Date.now() - CACHE.lastRefresh > 3600000)) refreshAll();
  });
}
window.__app = { secure: function () { return window.Secure; }, live: function () { return LIVE; }, setCls: function (c) { setClsFilter(c); }, sectorOf: function (ys, sym) { return sectorOf(ys, sym); }, appLocked: function () { return appLocked; }, unlockKeys: function (cb) { unlockKeys(cb); }, state: function () { return S; }, openForm: function (t, h) { openForm(t, h); }, refreshAll: refreshAll, httpGet: httpGet, exchangeQuote: exchangeQuote, EX: EX, setScope: setScope, setTab: function (t) { setTab(t); }, openProfile: function (id) { openProfile(id); }, openSyncPreview: openSyncPreview, openPreview: function (r) { openPreview(r); }, openStockSheet: function (id, o) { openStockSheet(id, o); }, setHoldView: function (v) { S.settings.holdView = v; render(); }, cache: function () { return CACHE; } };
Object.assign(window.__app, { openAccountsCheck: function (pid) { openAccountsCheck(pid); }, openManageProfiles: function () { openManageProfiles(); }, addProfile: function () { addProfileForm(); }, audit: function () { return accountsAudit(true); }, undoLast: function (q) { undoLast(q); }, snaps: function () { return snapList().map(function (r) { return r.label; }); }, editSubFolder: function (id) { editSubFolder(id); }, deleteProfile: function (id) { deleteProfileFlow(id); }, deleteFolder: function (id) { deleteFolderFlow(id); }, moveHoldings: function (id) { moveHoldingsFlow(id); }, folderLabel: function (id) { return folderLabel(member(id)); } });
Object.assign(window.__app, { makePdf: function (ids, mode) { return need('downloads').then(function () { var env0 = { S: S, quotes: CACHE.quotes, navs: CACHE.navs, now: Date.now() }; var it = PdfDocs.catalog(env0, dlScopeVal()).filter(function (x) { return ids.indexOf(x.id) >= 0; }); makePdf(it, mode || 'one'); }); }, pdfBlob: function (ids, scope) { return need('downloads').then(ensurePdfLib).then(function () { return pdfEnv(true); }).then(function (env) { var c = PdfDocs.catalog(env, scope || { type: 'family' }).filter(function (x) { return ids.indexOf(x.id) >= 0; }); var col = pdfColors(); return PdfDocs.toBlob(c.map(function (x) { return x.build(); }), { accent: col.accent, accent2: col.accent2, appVersion: APP_VERSION, appName: APP_NAME, appSub: APP_FAMILY }); }); }, setDlScope: function (s) { dlScope = s; }, ensureMfCodes: ensureMfCodes, chooseMfScheme: chooseMfScheme });
Object.assign(window.__app, { openNotTrading: function () { openNotTrading(); }, openRenewedFd: function (id) { openRenewedFd(id); }, goDest: function (id) { goDest(id); }, pinToPanel: function (id) { pinToPanel(id); }, navDests: function () { return navDests(); } });
Object.assign(window.__app, { openOrganise: function () { openOrganise(); }, scopeActions: function (v) { scopeActions(v); }, undoOrganise: function () { undoLast(); }, openAppearance: function () { openAppearance(); }, suggestions: function () { return organiseSuggestions(); }, drawerEdit: function (on) { drawerEdit = !!on; renderDrawerScope(); } });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
