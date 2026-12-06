/* MarketView · prices: quote / NAV refresh, NSE / BSE exchange prices, API-key live prices, stock names
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- data refresh ----------------
var refreshing = false;
function stockSymbols() {
  var set = {};
  S.holdings.forEach(function (h) { if (h.type === 'stock' && h.symbol) set[C.yahooSymbol(h.symbol, h.exchange)] = 1; });
  return Object.keys(set);
}
// 2.19.6: one network request per symbol at a time; screens asking for the same quote share it
var quoteInflight = {};
function fetchQuote(ys) {
  if (quoteInflight[ys]) return quoteInflight[ys];
  var p = fetchQuoteNet(ys);
  quoteInflight[ys] = p;
  var done = function () { if (quoteInflight[ys] === p) delete quoteInflight[ys]; };
  p.then(done, done);
  return p;
}
function fetchQuoteNet(ys) {
  return yahoo('/v8/finance/chart/' + encodeURIComponent(ys) + '?range=1d&interval=1d').then(function (t) {
    var q = C.parseYahooChart(t); delete q.series; q.ts = Date.now(); q.src = 'yahoo';
    var old = CACHE.quotes[ys];
    if (old && (old.src === 'nse' || old.src === 'bse') && old.time >= q.time) { q.price = old.price; q.time = old.time; q.src = old.src; q.exCode = old.exCode; q.via = old.via; }
    CACHE.quotes[ys] = q; logCandle(ys); return q;
  });
}
// Web: batch quotes through Yahoo spark (20 symbols per request = Yahoo's max) to stay inside relay rate limits.
// v7 spark returns full chart meta per symbol (price, prev close, day high/low, volume, 52-week range).
// Failed batches are retried (2 more rounds); symbols still missing fall back to one chart call each.
// Symbols that could not be refreshed keep their last known price, flagged stale; never-priced ones count at cost.
var quoteProgress = null; // {done, total} while a web quote refresh runs
function applySparkQuote(s, q) {
  var old = CACHE.quotes[s] || {};
  var np = Object.assign({}, q, { ts: Date.now(), src: 'yahoo' });
  // 2.8.0: carry an older previous close over only from a quote of the same IST trading day (never from yesterday's quote)
  if (!(typeof np.prevClose === 'number' && np.prevClose > 0)) np.prevClose = (old.time && np.time && istDayKey(old.time) === istDayKey(np.time) && old.prevClose > 0) ? old.prevClose : NaN;
  if ((old.src === 'nse' || old.src === 'bse') && old.time >= (np.time || 0) && isFinite(old.price)) {
    // keep the fresher exchange price; take only the extra market data from Yahoo
    np.price = old.price; np.time = old.time; np.src = old.src; np.ts = old.ts; np.exCode = old.exCode; np.via = old.via;
    if (isFinite(old.dayHigh)) { np.dayHigh = old.dayHigh; np.dayLow = old.dayLow; }
  }
  delete np.stale; delete np.series;
  if (!isFinite(np.open) && isFinite(old.open) && old.time && np.time && istDayKey(old.time) === istDayKey(np.time)) np.open = old.open;
  CACHE.quotes[s] = np; logCandle(s);
}
function sparkBatch(b) {
  var qs = 'symbols=' + b.map(encodeURIComponent).join(',') + '&range=1d&interval=1d';
  return yahoo('/v7/finance/spark?' + qs).then(function (t) { return C.parseYahooSpark(t); }).catch(function () {
    return yahoo('/v8/finance/spark?' + qs).then(function (t) { return C.parseYahooSpark(t); });
  });
}
function fetchQuotesWeb(syms, onProgress) {
  var batches = []; for (var i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  var got = {}, done = 0;
  quoteProgress = { done: 0, total: syms.length };
  function tick() { quoteProgress = { done: Object.keys(got).length, total: syms.length }; if (onProgress) onProgress(quoteProgress); }
  function round(list) {
    var failed = [];
    return pool(list, 2, function (b) {
      return sparkBatch(b).then(function (m) {
        b.forEach(function (s) { if (m[s]) { applySparkQuote(s, m[s]); got[s] = 1; } });
        tick();
      }, function () { failed.push(b); });
    }).then(function () { return failed; });
  }
  return round(batches).then(function (f) { return f.length ? round(f) : f; }).then(function (f) { return f.length ? round(f) : f; }).then(function () {
    var dsy = debtSymbols();
    // 2.14.6: Yahoo has no SGB / bond quotes ("No data found"), so they get no one-by-one retry; NSE / BSE price them
    var missing = syms.filter(function (s) { return !got[s] && dsy.indexOf(s) < 0; });
    var errs = 0;
    return pool(missing.slice(0, 25), 2, function (s) {
      return fetchQuote(s).then(function () { got[s] = 1; delete CACHE.quotes[s].stale; tick(); }, function () { errs++; });
    }).then(function () {
      var still = syms.filter(function (s) { return !got[s]; });
      // 2.19.8: a quote NSE / BSE gave in the last 30 minutes is fresh, even when Yahoo failed for it
      still.forEach(function (s) { var cq = CACHE.quotes[s]; if (cq && !((cq.src === 'nse' || cq.src === 'bse') && Date.now() - (+cq.ts || 0) < 30 * 60000)) cq.stale = true; });
      still = still.filter(function (s) { return CACHE.quotes[s] && CACHE.quotes[s].stale || !CACHE.quotes[s]; });
      CACHE.quoteStatus = { t: Date.now(), total: syms.length, ok: syms.length - still.length, failed: still };
      quoteProgress = null;
      return still.length;
    });
  });
}
// 2.14.5: '/latest' has only one NAV, so funds never had a previous NAV (no day change). Ask for the last 14 days
// (startDate / endDate, IST dates) to get the previous NAV too; fall back to '/latest', keeping a cached NAV of the
// NAV day just before (<= 7 days older) as the previous NAV.
function fetchNav(code) {
  var u = 'https://api.mfapi.in/mf/' + encodeURIComponent(code), now = Date.now();
  return httpGet(u + '?startDate=' + istDayKey(now - 14 * 86400000) + '&endDate=' + istDayKey(now)).then(function (t) { return C.parseMfLatest(t); })
    .catch(function () {
      return httpGet(u + '/latest').then(function (t) {
        var n = C.parseMfLatest(t); n.prevNav = amfiPrevNav(CACHE.navs[code], n); return n;
      });
    })
    .then(function (n) { n.ts = Date.now(); CACHE.navs[code] = n; return n; });
}
var sipUpdatePromise = null;
var sipLastCheckAt = 0;
function processMfSips(notify) {
  if (sipUpdatePromise) return sipUpdatePromise;
  if (!notify && Date.now() - sipLastCheckAt < 3600000) return Promise.resolve();
  var active = S.holdings.filter(function (h) { return h.type === 'mf' && h.sipActive && h.schemeCode; });
  var codes = active.map(function (h) { return String(h.schemeCode); }).filter(function (code, i, all) { return all.indexOf(code) === i; });
  if (!codes.length) return Promise.resolve();
  sipLastCheckAt = Date.now();
  var added = 0, failed = [];
  sipUpdatePromise = codes.reduce(function (chain, code) {
    return chain.then(function () {
      return httpGet('https://api.mfapi.in/mf/' + encodeURIComponent(code)).then(function (text) {
        var response = JSON.parse(text), history = response && response.data;
        if (!Array.isArray(history)) throw new Error('No historical NAV data returned');
        active.filter(function (h) { return String(h.schemeCode) === code; }).forEach(function (h) {
          var result = C.applyMfSipSchedule(h, history, istDayKey());
          if (result.added) added += result.added;
        });
      }).catch(function (error) { failed.push({ code: code, message: error.message || 'NAV lookup failed' }); });
    });
  }, Promise.resolve()).then(function () {
    sipUpdatePromise = null;
    if (added) {
      save();
      if (notify) toast(added + ' SIP installment' + (added === 1 ? '' : 's') + ' added using historical NAV');
      render(true);
    }
    failed.forEach(function (error) { toast('SIP NAV update failed for scheme ' + error.code + ': ' + error.message); });
  }, function (error) { sipUpdatePromise = null; throw error; });
  return sipUpdatePromise;
}
// 2.8.0: AMFI has no previous NAV; use the cached one only when it is the NAV of the trading day just before
// (2.14.5: within 7 days, e.g. a long weekend + holiday)
function amfiPrevNav(old, cur) {
  if (!old || !(old.nav > 0)) return NaN;
  var ko = C.navDayKey(old.date), kn = C.navDayKey(cur.date);
  if (!ko || !kn) return NaN;
  if (ko === kn) return old.prevNav > 0 ? old.prevNav : NaN;
  var gap = (Date.parse(kn) - Date.parse(ko)) / 86400000;
  return gap > 0 && gap <= 7 ? old.nav : NaN;
}
// the newest NAV day that can exist: the last weekday before today (IST); AMCs publish a day's NAV that night
function navExpectedKey() {
  // 2.18.0: skips NSE / BSE holidays as well as weekends (no NAV is published for a closed day)
  return C.prevWeekdayKey(new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10));
}
function fetchAmfi(codes) {
  return httpGet('https://www.amfiindia.com/spages/NAVAll.txt').then(function (t) {
    var m = C.parseAmfiNav(t, codes);
    Object.keys(m).forEach(function (c) {
      var old = CACHE.navs[c];
      // 2.17.1: never replace a newer NAV with an older one
      if (old && C.navDayKey(old.date) && C.navDayKey(m[c].date) && C.navDayKey(m[c].date) < C.navDayKey(old.date)) { delete m[c]; return; }
      if (old && C.navDayKey(old.date) === C.navDayKey(m[c].date)) { m[c].prevNav = old.prevNav; } else m[c].prevNav = amfiPrevNav(old, m[c]);
      m[c].ts = Date.now(); CACHE.navs[c] = m[c];
    });
    return m;
  });
}
// ---------------- live exchange prices (NSE / BSE), Yahoo as automatic fallback ----------------
// NSE: www.nseindia.com/api/quote-equity (bot-protected; works through the user's own proxy, usually not via public relays)
// BSE: api.bseindia.com getScripHeaderData (works via r.jina.ai with a bseindia.com Referer); code lookup cached forever.
// Through the shared public relay only the biggest holdings get an exchange quote per refresh (relay rate limit);
// with an own proxy every stock does. Anything that fails keeps the Yahoo price (~15 min delayed).
var EX = { nseFail: 0, nseDownUntil: 0, nseErr: '', bseErr: '', lastRun: 0, ok: { nse: 0, bse: 0 }, running: false };
function exSym(h) { return C.cleanSymbol(h.symbol || ''); }
function isBseScrip(h) { return (h.exchange || 'NSE') === 'BSE' || /^\d{6}$/.test(exSym(h)); }
// NSE: the new site API (getSymbolData) first, the classic quote-equity API second (the latter is Akamai-blocked on public relays)
function nseQuote(h) {
  var sym = encodeURIComponent(exSym(h)), ser = C.isSgb(h) ? 'GB' : (h.nseSeries || 'EQ'); // 2.14.6: SGBs trade in NSE series GB
  return httpGet('https://www.nseindia.com/api/NextApi/apiClient/GetQuoteApi?functionName=getSymbolData&marketType=N&series=' + ser + '&symbol=' + sym).then(function (t) { return C.parseNseQuote(t); })
    .catch(function () { return httpGet('https://www.nseindia.com/api/quote-equity?symbol=' + sym).then(function (t) { return C.parseNseQuote(t); }); });
}
// 2.19.12: the four codes of a stock: NSE symbol (Yahoo .NS), BSE code (number), BSE symbol (Yahoo .BO), ISIN
function stockCodes(h) {
  var i = C.listedInfo(h.isin) || C.listedInfo(h.bseCode) || C.listedInfo(h.symbol) || C.listedInfo(h.name) || C.listedByName(h.name) || C.listedByName(h.symbol) || {};
  var sy = C.cleanSymbol(h.symbol || ''), nse = i.nse || ((h.exchange || 'NSE') !== 'BSE' && sy && !/^\d{6}$/.test(sy) && !/^IN[A-Z0-9]{10}$/.test(sy) ? sy : '');
  var bt = h.bseSymbol || i.bseTicker || ((h.exchange === 'BSE' && sy && !/^\d{6}$/.test(sy)) ? sy : '');
  return { nse: nse, yNs: nse ? nse + '.NS' : '', bseCode: h.bseCode || i.bseCode || '', bseSym: bt, yBo: bt ? bt + '.BO' : '', isin: h.isin || i.isin || '' };
}
function stockCodesHtml(h, inline) {
  var c = stockCodes(h), cell = function (k, v) { return '<div><div class="muted small">' + k + '</div><b>' + esc(v || '—') + '</b></div>'; };
  return '<div class="' + (inline ? '' : 'card') + '" style="' + (inline ? 'margin:8px 0;padding-top:8px;border-top:1px solid var(--line, rgba(128,128,128,.25))' : '') + '"><div class="muted small" style="margin-bottom:6px">Codes</div><div class="grid2">' + cell('NSE symbol', c.nse) + cell('Yahoo NSE', c.yNs) + cell('BSE code', c.bseCode) + cell('BSE symbol', c.bseSym) + cell('Yahoo BSE', c.yBo) + cell('ISIN', c.isin) + '</div></div>';
}
function bseCode(h) {
  CACHE.bse = CACHE.bse || {};
  var key = exSym(h);
  if (/^\d{6}$/.test(C.cleanSymbol(h.bseCode || ''))) return Promise.resolve(C.cleanSymbol(h.bseCode));
  if (/^\d{6}$/.test(key)) return Promise.resolve(key);
  if (CACHE.bse[key]) return Promise.resolve(CACHE.bse[key]);
  var q = h.isin || key;
  return httpGet('https://api.bseindia.com/Msource/1D/getQouteSearch.aspx?Type=EQ&text=' + encodeURIComponent(q) + '&flag=site').then(function (t) {
    var code = C.parseBseSearch(t, key, h.isin);
    if (!code) throw new Error('BSE code not found for ' + key);
    CACHE.bse[key] = code; saveCache(); return code;
  });
}
// 2.15.0: fill missing ISIN and BSE scrip code of every stock from BSE's search (one lookup gives both).
// A valid ISIN / code already saved is kept; only empty or malformed ones are filled. Found codes are cached.
var CODEFILL = { running: false, lastAuto: 0 };
function lookupCodes(h) {
  CACHE.codes = CACHE.codes || {};
  var key = exSym(h), okIsin = /^IN[A-Z0-9]{10}$/.test(String(h.isin || '').toUpperCase());
  var ck = okIsin ? String(h.isin).toUpperCase() : key;
  if (CACHE.codes[ck]) return Promise.resolve(CACHE.codes[ck]);
  var tries = [okIsin ? h.isin : null, /^\d{6}$/.test(key) ? key : null, key, h.name].filter(function (q, i, a) { return q && a.indexOf(q) === i; });
  function next(i) {
    if (i >= tries.length) return Promise.reject(new Error('not found'));
    return httpGet('https://api.bseindia.com/Msource/1D/getQouteSearch.aspx?Type=EQ&text=' + encodeURIComponent(tries[i]) + '&flag=site').then(function (t) {
      var o = C.parseBseSearchFull(t, key, okIsin ? String(h.isin).toUpperCase() : '');
      if (!o && /^\d{6}$/.test(key)) { var all = C.parseBseSearchFull(t, '', ''); if (all && all.code === key) o = all; }
      if (!o) return next(i + 1);
      CACHE.codes[ck] = o; return o;
    }, function () { return next(i + 1); });
  }
  return next(0);
}
function fillCodes(opts) {
  opts = opts || {};
  if (CODEFILL.running) return Promise.resolve(null);
  var todo = S.holdings.filter(C.needsCodes);
  if (!todo.length) { if (opts.manual) toast('All stocks already have ISIN and BSE code'); return Promise.resolve({ filled: 0, missing: 0 }); }
  CODEFILL.running = true;
  var filled = 0, missing = [];
  if (opts.manual) toast('Looking up ISIN / BSE codes for ' + todo.length + ' stocks…');
  return pool(todo, 2, function (h) {
    return lookupCodes(h).then(function (o) {
      var ch = false;
      if (!/^IN[A-Z0-9]{10}$/.test(String(h.isin || '').toUpperCase()) && o.isin) { h.isin = o.isin; ch = true; }
      if (!/^\d{6}$/.test(String(h.bseCode || '').trim()) && o.code) { h.bseCode = o.code; ch = true; }
      if (ch) filled++;
      if (C.needsCodes(h)) missing.push(h);
    }, function () { missing.push(h); });
  }).then(function () {
    CODEFILL.running = false; saveCache();
    if (filled) { save(); render(true); }
    if (opts.manual) toast(filled + ' stocks updated' + (missing.length ? ' · ' + missing.length + ' not found online (delisted / suspended?)' : ''));
    return { filled: filled, missing: missing.length };
  });
}
function bseQuote(h) {
  return bseCode(h).then(function (code) {
    return httpGet('https://api.bseindia.com/BseIndiaAPI/api/getScripHeaderData/w?Debtflag=&scripcode=' + code + '&seriesid=').then(function (t) {
      var q = C.parseBseHeader(t); q.exCode = code; return q;
    });
  });
}
function nseAvailable() { return Date.now() > EX.nseDownUntil; }
// NSE first for NSE stocks, BSE for BSE scrips (and as the second try for dual-listed NSE stocks)
function exchangeQuote(h) {
  if (!isBseScrip(h) && nseAvailable()) {
    return nseQuote(h).then(function (q) { EX.nseFail = 0; EX.nseErr = ''; return q; }, function (e) {
      EX.nseFail++; EX.nseErr = e.message;
      if (EX.nseFail >= 2) EX.nseDownUntil = Date.now() + 30 * 60000; // stop hammering a blocked route
      return bseQuote(h);
    });
  }
  return bseQuote(h);
}
function applyExchangeQuote(ys, q) {
  var old = CACHE.quotes[ys] || {};
  var nq = Object.assign({}, old, { price: q.price, time: q.time, src: q.src, ts: Date.now(), exCode: q.exCode || old.exCode, via: q.via || '' });
  if (typeof q.prevClose === 'number' && q.prevClose > 0) nq.prevClose = q.prevClose;
  else if (!(old.time && q.time && istDayKey(old.time) === istDayKey(q.time))) nq.prevClose = NaN; // 2.8.0: no stale previous close
  if (isFinite(q.dayHigh)) { nq.dayHigh = q.dayHigh; nq.dayLow = q.dayLow; }
  if (isFinite(q.open) && q.open > 0) nq.open = q.open; else if (!(old.time && q.time && istDayKey(old.time) === istDayKey(q.time))) nq.open = NaN;
  if (isFinite(q.volume) && q.volume > 0) nq.volume = q.volume;
  if (isFinite(q.high52)) { nq.high52 = q.high52; nq.low52 = q.low52; }
  if (!nq.name && q.name) nq.name = q.name;
  if (q.isin) nq.isin = q.isin;
  delete nq.stale;
  CACHE.quotes[ys] = nq; logCandle(ys);
}
// 2.19.1: keep each day's real candle (open / high / low / close / volume) from exchange quotes for the scans: { ys: { day: [o,h,l,c,v] } }; 2.19.6: last 60 days
var CANDLE_DAYS = 60;
function logCandle(ys) {
  var q = CACHE.quotes[ys];
  if (!q || !(q.price > 0) || !q.time) return;
  var d = istDayKey(q.time), wd = new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
  if (wd === 0 || wd === 6 || (window.Holidays && Holidays.isHoliday(d))) return;
  var L = (CACHE.candles = CACHE.candles || {})[ys] || (CACHE.candles[ys] = {});
  var old = L[d] || [], pos = function (v) { return isFinite(v) && v > 0 ? +v : null; };
  // a close-only quote keeps the open / high / low / volume already saved for that day
  L[d] = [pos(q.open) || old[0] || null, pos(q.dayHigh) || old[1] || null, pos(q.dayLow) || old[2] || null, +q.price, pos(q.volume) || old[4] || null];
  var ks = Object.keys(L).sort(); while (ks.length > CANDLE_DAYS) delete L[ks.shift()];
}
function exchangeBudget() {
  if (!WEB) return 300;
  return window.WebNet.getConfig().custom ? 200 : 10;
}
// stocks whose exchange quote is due, biggest value first
function exchangeDue(force) {
  if (!S.settings.liveExchange) return [];
  var ttl = force ? 30000 : quoteTtl(), seen = {}, list = [];
  C.summarize(S, ctx(), {}).rows.forEach(function (r) {
    if (!(r.type === 'stock' || ((r.cls === 'sgb' || r.cls === 'bond') && !r.m.legacy && !r.m.matured)) || !r.h.symbol) return;
    var ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
    if (seen[ys]) { seen[ys].v += Math.abs(r.m.marketValue || 0); return; }
    seen[ys] = { ys: ys, h: r.h, v: Math.abs(r.m.marketValue || 0) }; list.push(seen[ys]);
  });
  return list.filter(function (x) {
    var q = CACHE.quotes[x.ys];
    return !q || !(q.src === 'nse' || q.src === 'bse') || Date.now() - (q.ts || 0) > ttl;
  }).sort(function (a, b) { return b.v - a.v; }).slice(0, exchangeBudget());
}
function refreshExchange(force) {
  var due = exchangeDue(force);
  if (!due.length || EX.running) return Promise.resolve(0);
  EX.running = true; EX.ok = { nse: 0, bse: 0 };
  return pool(due, 2, function (x) {
    return exchangeQuote(x.h).then(function (q) { applyExchangeQuote(x.ys, q); EX.ok[q.src]++; }, function (e) { EX.bseErr = e.message; });
  }).then(function () { EX.running = false; EX.lastRun = Date.now(); saveCache(); return EX.ok.nse + EX.ok.bse; });
}
// ---------------- 2.6: live prices with the user's own API keys (Breeze / NSE relay / BSE / custom) ----------------
// Keys are read from the encrypted vault (only while it is unlocked). Keys are tried in list order; a stock that
// one key could not price is offered to the next key that covers its person, then to the public NSE/BSE/Yahoo
// routes as before. One quote per symbol serves every person / folder holding it (the whole family shares keys).
var LIVE = { running: false, lastRun: 0, ok: 0, fail: 0, byKey: {} };
function liveKeys() {
  if (!window.Secure || !window.LiveData || !Secure.vault.isUnlocked()) return [];
  try { return Secure.vault.get().keys.filter(LiveData.usable); } catch (e) { return []; }
}
function liveDue(force) {
  var keys = liveKeys(); if (!keys.length) return [];
  var ttl = force ? 30000 : quoteTtl(), seen = {}, list = [];
  S.holdings.forEach(function (h) {
    if (h.type !== 'stock' || !h.symbol) return;
    var ys = C.yahooSymbol(h.symbol, h.exchange), p = personOf(h.memberId), pid = p ? p.id : '';
    if (seen[ys]) { if (seen[ys].pids.indexOf(pid) < 0) seen[ys].pids.push(pid); return; }
    seen[ys] = { ys: ys, h: h, pids: [pid], symbol: exSym(h), exchange: isBseScrip(h) ? 'BSE' : 'NSE', isin: h.isin || '' }; list.push(seen[ys]);
  });
  return list.filter(function (x) { var q = CACHE.quotes[x.ys]; return !q || !q.via || Date.now() - (q.ts || 0) > ttl; }).slice(0, 300);
}
function refreshLive(force) {
  var keys = liveKeys(), todo = liveDue(force);
  if (!keys.length || !todo.length || LIVE.running) return Promise.resolve(0);
  LIVE.running = true; LIVE.ok = 0; LIVE.fail = 0;
  var ctxL = { bseCode: function (it) { return bseCode(it.h); } }, saves = {};
  var chain = keys.reduce(function (p, k) {
    return p.then(function () {
      var mine = todo.filter(function (it) { return it.pids.some(function (pid) { return LiveData.covers(k, pid); }) && LiveData.supports(k, it); });
      if (!mine.length) return;
      return LiveData.quotes(k, mine, ctxL).then(function (r) {
        var ok = 0, errs = [];
        Object.keys(r.quotes).forEach(function (ys) { applyExchangeQuote(ys, r.quotes[ys]); ok++; });
        Object.keys(r.errors).forEach(function (ys) { errs.push(ys.replace(/\.(NS|BO)$/, '') + ': ' + r.errors[ys]); });
        todo = todo.filter(function (it) { return !r.quotes[it.ys]; });
        LIVE.ok += ok; LIVE.byKey[k.id] = { t: Date.now(), ok: ok, fail: errs.length, err: errs.slice(0, 3).join(' · ') };
        if (Object.keys(r.updates).length) saves[k.id] = r.updates;
      });
    });
  }, Promise.resolve());
  return chain.then(function () {
    LIVE.fail = todo.length;
    var ids = Object.keys(saves);
    if (ids.length && Secure.vault.isUnlocked()) {
      var d = Secure.vault.get();
      d.keys.forEach(function (k) { if (saves[k.id]) Object.assign(k, saves[k.id]); });
      return Secure.vault.put(d).catch(function () { });
    }
  }).then(function () { LIVE.running = false; LIVE.lastRun = Date.now(); saveCache(); return LIVE.ok; }, function (e) { LIVE.running = false; throw e; });
}
function refreshDashboardPriceStatus() {
  var hs = $('.hero-status');
  if (hs && tab === 'dashboard') {
    hs.innerHTML = priceStatusHtml(C.summarize(S, ctx(), scopeOpts()));
    $$('[data-act="unpriced"]', hs).forEach(function (n) { n.onclick = showUnpriced; });
  }
}
// "NSE live · 3:41 PM" / "BSE · 27 Nov, 4:00 PM" / "Yahoo ~15m · 3:26 PM"
function clockIST(ms) {
  if (!ms) return '—';
  var d = new Date(ms), sameDay = istDayKey(ms) === istDayKey(Date.now());
  var o = { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' };
  if (!sameDay) { o.day = 'numeric'; o.month = 'short'; }
  return d.toLocaleString('en-IN', o).replace(/\b(am|pm)\b/, function (x) { return x.toUpperCase(); });
}
var VIA_LABEL = { breeze: 'Breeze', custom: 'API', relay: 'relay', direct: '' };
function srcName(q) { if (!q) return ''; var n = q.src === 'nse' ? 'NSE' : (q.src === 'bse' ? 'BSE' : 'Yahoo'); var v = (q.src === 'nse' || q.src === 'bse') && q.via && VIA_LABEL[q.via] ? ' (' + VIA_LABEL[q.via] + ')' : ''; return n + v; }
function srcLabel(q) {
  if (!q || !isFinite(q.price)) return '';
  var ex = q.src === 'nse' || q.src === 'bse';
  var fresh = ex && C.isMarketOpen() && Date.now() - (q.time || 0) < 20 * 60000;
  return srcName(q) + (ex ? (fresh ? ' live' : '') : ' ~15m') + ' · ' + clockIST(q.time) + (q.stale ? ' · old' : '');
}
function srcTag(q) { var l = srcLabel(q); return l ? '<span class="src src-' + esc(q.src || 'yahoo') + '">' + esc(l) + '</span>' : ''; }

function refreshAll(opts) {
  opts = opts || {};
  if (refreshing) return Promise.resolve();
  var syms = stockSymbols().concat(debtSymbols().filter(function (s) { return stockSymbols().indexOf(s) < 0; })); // 2.14.6: listed SGBs / bonds
  if (WEB) {
    // respect cache lifetimes: 5 min in market hours, 15 min otherwise; a manual refresh still skips quotes < 20 s old
    var ttl = opts.force ? 20000 : quoteTtl();
    syms = syms.filter(function (s) { var q = CACHE.quotes[s]; return !q || !q.ts || Date.now() - q.ts > ttl; });
  }
  var codes = {}; S.holdings.forEach(function (h) { if (h.type === 'mf' && h.schemeCode) codes[h.schemeCode] = 1; });
  codes = Object.keys(codes);
  var navCodes = codes.filter(function (c) { var n = CACHE.navs[c]; return opts.force || !n || Date.now() - n.ts > 3 * 3600000; });
  if (!syms.length && !navCodes.length) {
    if (opts.force && !exchangeDue(true).length && !liveDue(true).length) toast('Nothing to refresh');
    else if ((exchangeDue(opts.force).length || liveDue(opts.force).length) && !refreshing) { refreshing = true; $('#btnRefresh').classList.add('spin'); return refreshLive(opts.force).catch(function () { }).then(function () { return refreshExchange(opts.force); }).catch(function () { }).then(function () { refreshing = false; $('#btnRefresh').classList.remove('spin'); saveCache(); render(true); if (opts.force) toast('Live prices updated'); }); }
    return Promise.resolve();
  }
  refreshing = true; $('#btnRefresh').classList.add('spin');
  var errs = 0;
  var onProg = refreshDashboardPriceStatus;
  if (WEB) loadIndices(opts.force);
  var p1 = WEB ? fetchQuotesWeb(syms, onProg).then(function (n) { errs += n; }, function () { errs += syms.length; })
    : pool(syms, 4, function (s) { return fetchQuote(s).catch(function () { errs++; }); });
  var p2 = pool(navCodes, 4, function (c) { return fetchNav(c).catch(function () { return 'fail:' + c; }); }).then(function (res) {
    var failed = res.filter(function (r) { return typeof r === 'string'; }).map(function (r) { return r.slice(5); });
    if (failed.length) return fetchAmfi(failed).catch(function () { errs++; });
  }).then(function () {
    // 2.17.1: mfapi.in is often a day behind AMFI (at night it still had the day-before NAV). When a fund's NAV is
    // older than the last weekday's, read AMFI's NAVAll once and take its NAV where it is newer.
    var want = navExpectedKey(), stale = codes.filter(function (c) { var n = CACHE.navs[c]; return n && C.navDayKey(n.date) && C.navDayKey(n.date) < want; });
    if (stale.length) return fetchAmfi(stale).catch(function () { });
  });
  // 2.6: your API keys run alongside Yahoo / NAVs (they do not wait for the public relays)
  var p0 = refreshLive(opts.force).then(function (n) { if (n) render(true); }, function () { });
  return Promise.all([p0, p1, p2]).then(function () {
    render(true);
    return refreshExchange(opts.force).catch(function () { });
  }).then(function (exchangeUpdated) {
    CACHE.lastRefresh = Date.now(); saveCache();
    if (exchangeUpdated) render(true);
    // 2.15.0: quietly fill missing ISIN / BSE codes (at most every 6 h; new imports get theirs on the next refresh)
    if (Date.now() - CODEFILL.lastAuto > 6 * 3600000 && S.holdings.some(C.needsCodes)) { CODEFILL.lastAuto = Date.now(); fillCodes().catch(function () { }); }
    else refreshDashboardPriceStatus();
    refreshing = false; $('#btnRefresh').classList.remove('spin');
    resolveStockNames().catch(function () { });
    resolveIsinTickers().catch(function () { });
    if (opts.force) toast(errs ? ('Updated (' + errs + ' failed' + (WEB ? ', price relay busy – try again in a minute' : '') + ')') : 'Prices updated');
    else if (errs && WEB && !refreshAll._warned) { refreshAll._warned = 1; toast('Some prices could not be loaded (relay busy). Showing last known values.'); }
  });
}


// ---------------- readable stock names (ISIN / numeric code -> company name) ----------------
// Order: name in the import file -> names already resolved on this device (S.names) -> built-in list (Core) ->
// name from the price quote (Yahoo / NSE / BSE) -> Yahoo search by ISIN / code (network). Results are kept in S.names.
var nameJob = null;
function nameKeysOf(h) { return [C.cleanSymbol(h.isin), C.cleanSymbol(h.symbol)].filter(function (k) { return k && C.isCodeLike(k); }); }
function rememberName(h, name) {
  name = String(name || '').trim();
  if (!name || C.isCodeLike(name)) return false;
  S.names = S.names || {};
  nameKeysOf(h).forEach(function (k) { S.names[k] = name; });
  if (!h.isin && C.isIsin(h.symbol)) h.isin = C.cleanSymbol(h.symbol);
  if (!h.name || C.isCodeLike(h.name) || C.cleanSymbol(h.name) === C.cleanSymbol(h.symbol)) h.name = name;
  return true;
}
function resolveStockNames() {
  S.names = S.names || {}; C.setNameMap(S.names); S.isinSym = S.isinSym || {}; C.setIsinMap(S.isinSym);
  var changed = false, todo = [], seen = {};
  S.holdings.forEach(function (h) {
    if (h.type !== 'stock') return;
    // the import file's own name, when it is a real name, is remembered for the codes it came with
    if (h.name && !C.isCodeLike(h.name) && nameKeysOf(h).some(function (k) { return !S.names[k]; })) { nameKeysOf(h).forEach(function (k) { if (!S.names[k]) { S.names[k] = String(h.name).trim(); changed = true; } }); }
    if (!h.name || C.isCodeLike(h.name)) {
      var known = C.knownName(h.isin) || C.knownName(h.symbol);
      var q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)];
      var qn = q && q.name && !C.isCodeLike(q.name) && !/\.(NS|BO)$/i.test(q.name) ? q.name : '';
      if (known || qn) { if (rememberName(h, known || qn)) changed = true; return; }
      var key = nameKeysOf(h)[0];
      if (key && !seen[key]) { seen[key] = 1; todo.push(h); }
    }
  });
  if (changed) save();
  if (!todo.length || nameJob) return Promise.resolve(changed);
  CACHE.nameMiss = CACHE.nameMiss || {};
  todo = todo.filter(function (h) { var t = CACHE.nameMiss[nameKeysOf(h)[0]]; return !t || Date.now() - t > 24 * 3600000; }).slice(0, 15);
  if (!todo.length) return Promise.resolve(changed);
  nameJob = pool(todo, 1, function (h) {
    var key = nameKeysOf(h)[0];
    return yahoo('/v1/finance/search?q=' + encodeURIComponent(key) + '&quotesCount=6&newsCount=0').then(function (t) {
      var r = C.parseYahooSearch(t).filter(function (x) { return /\.(NS|BO)$/.test(x.yahoo) && x.name && !C.isCodeLike(x.name); });
      var pick = r.filter(function (x) { return /\.NS$/.test(x.yahoo); })[0] || r[0];
      if (!pick) throw new Error('not found');
      // every holding with the same code gets the name
      S.holdings.forEach(function (o) { if (o.type === 'stock' && nameKeysOf(o).indexOf(key) >= 0) rememberName(o, pick.name); });
      S.names[key] = pick.name; changed = true;
    }).catch(function () { CACHE.nameMiss[key] = Date.now(); });
  }).then(function () { nameJob = null; saveCache(); if (changed) { save(); render(true); } return changed; });
  return nameJob;
}

// 2.19.9: stocks whose symbol is only an ISIN (some broker statements) had no Yahoo price, so they showed
// "valued at cost" / no change today. Look up the NSE (else BSE) ticker for each ISIN once and keep it in
// S.isinSym; Core.yahooSymbol then prices the holding through that ticker. The holding itself is not changed,
// so statement re-imports still match it.
var isinJob = null;
function resolveIsinTickers() {
  S.isinSym = S.isinSym || {}; C.setIsinMap(S.isinSym);
  if (isinJob) return isinJob;
  CACHE.isinMiss = CACHE.isinMiss || {};
  var todo = [], seen = {};
  S.holdings.forEach(function (h) {
    if (h.type !== 'stock' || C.debtKind(h)) return;
    var k = C.cleanSymbol(h.symbol || '');
    if (!C.isIsin(k) || S.isinSym[k] || seen[k]) return;
    var t = CACHE.isinMiss[k]; if (t && Date.now() - t < 24 * 3600000) return;
    seen[k] = 1; todo.push(k);
  });
  if (!todo.length) return Promise.resolve(0);
  var found = 0;
  isinJob = pool(todo.slice(0, 60), 1, function (k) {
    return yahoo('/v1/finance/search?q=' + encodeURIComponent(k) + '&quotesCount=6&newsCount=0').then(function (t) {
      var r = C.parseYahooSearch(t).filter(function (x) { return /\.(NS|BO)$/.test(x.yahoo); });
      var pick = r.filter(function (x) { return /\.NS$/.test(x.yahoo); })[0] || r[0];
      if (!pick) throw new Error('not found');
      S.isinSym[k] = String(pick.yahoo).toUpperCase(); found++;
    }).catch(function () { CACHE.isinMiss[k] = Date.now(); });
  }).then(function () {
    isinJob = null; saveCache();
    if (found) { save(); refreshAll({ force: true }); }
    return found;
  }, function () { isinJob = null; return found; });
  return isinJob;
}
