/* MarketView · Settings, security, backups, API keys & live data, brokers & banks (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- settings (menu of popups) ----------------
function renderSettings(el) {
  var rows = [
    ['theme', '🎨', 'Theme', 'Colour, grid / layout, navigation, font, pattern, style · now ' + themeSummary()],
    ['appname', '🏷️', 'App name', APP_NAME + ' · ' + APP_FAMILY + ' (the name and the line under it)'],
    ['account', '☁️', 'Account & Google Drive sync', acctStatus()],
    ['downloads', '⬇️', 'Downloads · PDF & Excel (NEW)', 'Detailed family profile, statements, charts / data-only PDFs and multi-sheet Excel workbook'],
    ['family', '👪', 'Persons & folders', (S.persons || []).length + ' persons · ' + S.members.length + ' folders'],
    ['manage', '👥', 'Manage profiles', 'Add, delete, move or reorder main names and sub-folders'],
    ['check', '🩺', 'Check accounts', 'Every sub-folder with broker, holdings and issues'],
    ['nottrading', '💤', 'Not trading', 'Held stocks with no price, no trade for ' + A.NT_DAYS + ' days or zero volume · move them to a sub-folder'],
    ['newlist', '🆕', 'New listings', 'Stocks you hold that listed in the last 12 months'],
    ['sidepanel', '📌', 'Side panel (shortcuts)', S.settings.sidePanel ? 'On · ' + spItems().filter(Boolean).length + ' of 5 slots used' : 'Off · 5 quick shortcuts on the side of the screen'],
    ['codes', '🏷️', 'ISIN & BSE codes', (function () { var n = S.holdings.filter(C.needsCodes).length; return n ? n + ' stocks missing a code · tap to fill from BSE online' : 'Every stock has ISIN and BSE code'; })()],
    ['brokers', '🏦', 'Brokers, banks & accounts', 'Fix which broker / bank each account is with · add new ones'],
    ['ticker', '📡', 'Live ticker', 'Moving ticker on / off and speed · gold ₹, silver ₹, NCDEX pepper futures & spot'],
    ['prices', '⚡', 'Live prices & data sources', S.settings.liveExchange ? 'NSE / BSE first, Yahoo fallback' : 'Yahoo only (~15 min delayed)'],
    ['security', '🔒', 'Security, PIN & fingerprint', S.settings.pin ? 'PIN on' + (window.Secure && Secure.bio.enrolled() ? ' · fingerprint / Face ID on' : '') + (S.settings.lockOnOpen ? ' · locks when opened' : ' · required for profiles') : 'No PIN set'],
    ['apikeys', '🔑', 'API keys & live data', apiKeysSummary()],
    ['appearance', '⚙️', 'Behaviour', 'Back button, side panel' + (S.settings.autoRefresh ? ' · auto-refresh on' : ' · auto-refresh off')],
    ['reminders', '⏰', 'FD maturity reminders', remCfg().on ? remCfg().days.map(function (d) { return d ? d + ' d' : 'same day'; }).join(', ') + ' before' + (remCfg().notify ? ' · notifications on' : '') : 'Off'],
    ['update', '🔄', 'Check for updates', updateInfo ? 'Version ' + updateInfo.version + ' available · tap to update' : 'Installed ' + APP_VERSION],
    ['backup', '💾', 'Privacy, backup & restore', 'Encrypted backup file · Dropbox (your own app folder)' + (dbxConnected() ? ' · connected' : '')],
    ['install', '⬇', 'Install app', isStandalone() ? 'Installed' : 'Phone home screen or PC app'],
    ['about', 'ℹ️', 'About', APP_NAME + ' ' + APP_VERSION]
  ];
  // 4.01: the long Settings list is split into closed blocks (CLAUDE.md › UI rules)
  var SET_GROUPS = [['look', '🎨 Look & feel', ['theme', 'appname', 'sidepanel', 'appearance']], ['people', '👪 People, folders & accounts', ['account', 'family', 'manage', 'check', 'brokers']],
    ['tools', '🧰 Holdings tools', ['downloads', 'nottrading', 'newlist', 'codes']], ['data', '⚡ Prices, data & reminders', ['prices', 'ticker', 'apikeys', 'reminders']],
    ['safe', '🔒 Security & backup', ['security', 'backup']], ['app', 'ℹ️ App', ['update', 'install', 'about']]];
  var rowHtml1 = function (r) {
    var pd = SET_DEST[r[0]];
    return '<button type="button" class="menu-row" data-set="' + r[0] + '"><span class="mr-ic">' + r[1] + '</span><span class="grow"><b>' + esc(r[2]) + '</b><small>' + esc(r[3]) + '</small></span>' + (pd ? pinHtml(pd) : '') + '<span class="muted">›</span></button>';
  };
  var x = SET_GROUPS.map(function (g) {
    var rs = rows.filter(function (r) { return g[2].indexOf(r[0]) >= 0; });
    return '<div class="card set-blk">' + blockHtml('set-' + g[0], esc(g[1]), '<div class="menu-list">' + rs.map(rowHtml1).join('') + '</div>', esc(rs.map(function (r) { return r[2].replace(/ \(NEW\)$/, ''); }).join(' · '))) + '</div>';
  }).join('');
  x += debtSettingsHtml(); // 2.14.6: Show SGBs / Show Bonds
  x += '<div class="card hint">🔒 All portfolio data, profiles and documents are stored only in this browser on this device. Nothing is uploaded unless you turn on an account with Google Drive sync or Dropbox backup (both encrypted on this device first, into your own private app folder). API keys are encrypted here and sent only to the provider / relay you set for them.</div>';
  el.innerHTML = x;
  bindPins(el);
  bindDebtSettings(el);
  $$('[data-set]', el).forEach(function (b) {
    b.onclick = function () {
      var k = b.getAttribute('data-set');
      if (k === 'theme') setTab('themes');
      else if (k === 'downloads') setTab('downloads');
      else if (k === 'family') setTab('family');
      else if (k === 'manage') openManageProfiles();
      else if (k === 'check') openAccountsCheck();
      else if (k === 'nottrading') openNotTrading();
      else if (k === 'newlist') goDest('act:newlist');
      else if (k === 'sidepanel') openSidePanelSettings();
      else if (k === 'prices') openPriceSettings();
      else if (k === 'ticker') { if (window.Market) window.Market.openTickerSettings(); else need('market').then(function () { window.Market.init(window.DP); window.Market.openTickerSettings(); }, function (e) { toast(e.message); }); }
      else if (k === 'brokers') openBrokers();
      else if (k === 'codes') fillCodes({ manual: true }).then(function () { render(true); });
      else if (k === 'security') openSecurity();
      else if (k === 'account') openAccount();
      else if (k === 'apikeys') setTab('apikeys');
      else if (k === 'appearance') openAppearance();
      else if (k === 'appname') openAppNameSettings();
      else if (k === 'backup') openBackup();
      else if (k === 'install') doInstall();
      else if (k === 'reminders') openReminderSettings();
      else if (k === 'update') { if (updateInfo) openUpdateSheet(); else checkForUpdate(true); }
      else openAbout();
    };
  });
}
// 2.13.0: colours, layout, navigation, fonts, patterns and card style all live in Settings > Theme (renderThemesTab);
// this sheet keeps the behaviour switches.
function openAppearance() {
  openSheet('Behaviour', function (body) {
    var x = '<button type="button" class="menu-row card soft" id="bhTheme"><span class="mr-ic">🎨</span><span class="grow"><b>Theme</b><small>Colours, layout, navigation, fonts, patterns and card style are in Settings › Theme</small></span><span class="muted">›</span></button>';
    x += '<div class="field"><label>Back button</label><div class="card soft yn-note">🚪 Back closes popups and returns to the previous screen. On the Home dashboard or through <b>Menu › Exit app</b>, the app closes directly with no confirmation.</div></div>';
    x += '<div class="row between toggle-row"><div><b>Show side panel</b><div class="hint">5 shortcuts on the right edge (Menu › Side panel to fill the slots)</div></div><label class="switch"><input type="checkbox" id="spOn2"' + (S.settings.sidePanel ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="row between toggle-row"><div><b>Auto-refresh prices</b><div class="hint">' + (WEB ? 'Every 5 min' : 'Every 60 s') + ' during NSE hours (9:15–15:30 IST, Mon–Fri, not on exchange holidays)</div></div><label class="switch"><input type="checkbox" id="autoRf"' + (S.settings.autoRefresh ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="row between toggle-row"><div><b>Show selected portfolio in market cube</b><div class="hint">When a person is selected, combines all their accounts; a selected folder shows that account. Hidden for Whole family. Respects Hide amounts.</div></div><label class="switch"><input type="checkbox" id="heroPortfolioOn"' + (S.settings.heroPortfolio ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="row between toggle-row"><div><b>Hide amounts (privacy)</b><div class="hint">Blurs every ₹ amount; the 👁 button in the top bar does the same. Press and hold an amount to peek.</div></div><label class="switch"><input type="checkbox" id="hideAmt"' + (S.settings.hideAmt ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="row between toggle-row"><div><b>Start with amounts hidden</b><div class="hint">Every time the app opens (good when others can see your screen)</div></div><label class="switch"><input type="checkbox" id="hideAmtOpen"' + (S.settings.hideAmtOpen ? ' checked' : '') + '><span></span></label></div>';
    // 2.18.0: exchange holidays (built-in 2026 list + your own dates)
    var todayKey = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10), H = window.Holidays;
    x += '<div class="field"><label>Market holidays</label><div class="card soft"><div class="hint">' + (C.isHoliday(todayKey) ? '<b>Today is an exchange holiday</b>: prices are not refreshed.<br>' : '') + 'Next closures: ' + (H.upcoming(todayKey, 3).map(function (h) { return esc(h[0].split('-').reverse().join('-') + ' ' + h[1]); }).join(' · ') || 'none listed') + '.' + (H.covered(todayKey) ? '' : ' <b>No built-in list for this year yet</b>: add the dates below once NSE publishes its calendar.') + '</div>';
    x += '<textarea id="hdExtra" rows="3" class="input" placeholder="Extra closed days, one per line: 2027-01-26" spellcheck="false" autocapitalize="off">' + esc((S.settings.extraHolidays || []).join('\n')) + '</textarea><button type="button" class="btn sm ghost mt" id="hdSave">Save holidays</button></div></div>';
    body.innerHTML = x;
    $('#hideAmt', body).onchange = function () { S.settings.hideAmt = this.checked; save(); applyPrivacy(); };
    $('#hideAmtOpen', body).onchange = function () { S.settings.hideAmtOpen = this.checked; save(); };
    $('#heroPortfolioOn', body).onchange = function () { S.settings.heroPortfolio = this.checked; save(); render(true); };
    $('#hdSave', body).onclick = function () {
      var raw = $('#hdExtra', body).value.split(/[\s,;]+/).filter(Boolean), ok = C.setExtraHolidays(raw);
      S.settings.extraHolidays = ok; save(); render(true);
      toast(ok.length === raw.length ? (ok.length ? ok.length + ' holiday' + (ok.length === 1 ? '' : 's') + ' saved' : 'No extra holidays') : 'Saved ' + ok.length + ' · ignored ' + (raw.length - ok.length) + ' (use YYYY-MM-DD)');
    };
    $('#bhTheme', body).onclick = function () { while (sheetStack.length) closeTop(); setTab('themes'); };
    $('#autoRf', body).onchange = function () { S.settings.autoRefresh = this.checked; save(); };
    $('#spOn2', body).onchange = function () { S.settings.sidePanel = this.checked; save(); renderSidePanel(); };
  }, '', { size: 'form' });
}
// 3.11: Settings › App name: the title (Home banner, top bar, menu, start screen, PDFs) and the line under it
function openAppNameSettings() {
  openSheet('App name', function (body) {
    var D = AppName, cur = D.get(S.settings);
    var x = '<p class="hint" style="margin-top:0">Shown on the Home banner, top bar, menu, start screen, sign-in screen and PDF downloads. Up to ' + D.MAX + ' characters each; leave empty for the default.</p>';
    x += fld('App name', inp('an_name', cur.name, 'text', 'maxlength="' + D.MAX + '" autocomplete="off" placeholder="' + esc(D.DEFAULT_NAME) + '"'));
    x += fld('Subtitle (line under the name)', inp('an_sub', cur.sub, 'text', 'maxlength="' + D.MAX + '" autocomplete="off" placeholder="' + esc(D.DEFAULT_SUB) + '"'));
    x += '<div class="row" style="gap:8px"><button type="button" class="btn" id="an_save">Save</button><button type="button" class="btn ghost" id="an_reset">Reset to default</button></div>';
    x += '<p class="hint">Default: <b>' + esc(D.DEFAULT_NAME) + '</b> · ' + esc(D.DEFAULT_SUB) + '. The home-screen icon label set at install time does not change.</p>';
    body.innerHTML = x;
    // 4.13: saves on Save, on Enter and when a box loses focus (Android: tapping Save first closes the keyboard and the
    // sheet jumps, so the tap could miss the button). Each refresh step is guarded so one failing screen cannot undo it.
    var last = cur.name + '\u0001' + cur.sub;
    function apply(name, sub, quiet) {
      var v = D.toSettings(name, sub);
      if (v.appName) S.settings.appName = v.appName; else delete S.settings.appName;
      if (v.appSub) S.settings.appSub = v.appSub; else delete S.settings.appSub;
      S.settings.appNameT = Date.now();
      try { localStorage.setItem('fp_app_name', JSON.stringify({ appName: v.appName, appSub: v.appSub, t: S.settings.appNameT })); } catch (e) { }
      save();
      [function () { applyAppName(); }, function () { writeUiHint(); }, function () { applyTheme(); }, function () { render(true); }, function () { renderSideUser(); }, function () { setSyncMsg(syncMsg); }].forEach(function (f) { try { f(); } catch (e) { } });
      var n = D.get(S.settings); last = n.name + '\u0001' + n.sub;
      if (!quiet) { $('#an_name', body).value = n.name; $('#an_sub', body).value = n.sub; }
      toast('Saved: ' + n.name + ' · ' + n.sub);
    }
    function fromBoxes(quiet) {
      var a = $('#an_name', body).value, b = $('#an_sub', body).value, n = D.get(D.toSettings(a, b));
      if (n.name + '\u0001' + n.sub === last && quiet) return;
      apply(a, b, quiet);
    }
    var sv = $('#an_save', body);
    sv.addEventListener('pointerdown', function (e) { e.preventDefault(); }); // keep the keyboard open so the tap lands
    sv.onclick = function () { fromBoxes(false); };
    ['#an_name', '#an_sub'].forEach(function (id) {
      var el = $(id, body);
      el.addEventListener('change', function () { fromBoxes(true); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fromBoxes(false); el.blur(); } });
    });
    $('#an_reset', body).onclick = function () { apply('', ''); };
  }, '', { size: 'form' });
}
function openPriceSettings() {
  openSheet('Live prices & data sources', function (body) {
    var nc = WEB ? window.WebNet.getConfig() : {};
    var x = '<div class="row between toggle-row"><div><b>Prefer NSE / BSE live prices</b><div class="hint">NSE India quote for NSE stocks, BSE India for BSE scrips (and as the second try). Falls back to Yahoo Finance (~15 min delayed) automatically.</div></div><label class="switch"><input type="checkbox" id="liveEx"' + (S.settings.liveExchange ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="card soft"><b>Status</b><div class="hint" id="exStat">' + exStatusHtml() + '</div><button class="btn sm ghost mt" id="exTest" type="button">Test NSE · BSE · Yahoo now</button><div id="exOut" class="hint mt"></div></div>';
    if (WEB) {
      x += '<div class="section-title">Your own proxy (recommended for NSE live)</div>';
      x += '<p class="hint">Through the free public relay (r.jina.ai) NSE / BSE live quotes are fetched for your ' + 10 + ' biggest holdings per refresh (the relay allows ~20 requests a minute); the rest use Yahoo. NSE sometimes blocks public relays; then BSE and Yahoo are used automatically. A free Cloudflare Worker of your own removes the limit and is more reliable (copy-paste script in the README). The proxy only forwards public price requests; your portfolio never leaves the device.</p>';
      x += fld('Custom proxy (tried first)', inp('n_custom', nc.custom, 'text', 'placeholder="https://my-proxy.workers.dev/?url=" autocapitalize="off" spellcheck="false"'));
      x += '<p class="hint" style="margin-top:-6px">Prefix ending in <b>=</b> gets the URL encoded; or use <b>{url}</b> as a placeholder; otherwise the URL is appended as-is.</p>';
      x += '<details class="card soft"><summary><b>Advanced relays</b></summary><div class="mt">' + fld('Public relay prefix', inp('n_relay', nc.relay, 'text', 'autocapitalize="off" spellcheck="false"'));
      x += fld('News converter prefix (rss2json)', inp('n_rss', nc.rss, 'text', 'autocapitalize="off" spellcheck="false"'));
      x += fld('rss2json API key (optional)', inp('n_key', nc.rssKey, 'text', 'autocapitalize="off" spellcheck="false"')) + '</div></details>';
      x += '<div class="row"><button class="btn grow" id="n_save" type="button">Save</button><button class="btn ghost grow" id="n_reset" type="button">Defaults</button></div>';
    }
    x += '<p class="hint mt">Sources: NSE India, BSE India, Yahoo Finance (unofficial), mfapi.in / AMFI for MF NAV, NSE corporate calendar, Google News.</p>';
    body.innerHTML = x;
    $('#liveEx', body).onchange = function () { S.settings.liveExchange = this.checked; save(); if (this.checked) refreshAll({ force: true }); else render(true); };
    var g = function (id) { var e = $('#' + id, body); return e ? e.value.trim() : ''; };
    if (WEB) {
      $('#n_save', body).onclick = function () { window.WebNet.setConfig({ custom: g('n_custom'), relay: g('n_relay'), rss: g('n_rss'), rssKey: g('n_key') }); EX.nseFail = 0; EX.nseDownUntil = 0; toast('Saved'); };
      $('#n_reset', body).onclick = function () { window.WebNet.setConfig({}); closeTop(); openPriceSettings(); toast('Defaults restored'); };
    }
    $('#exTest', body).onclick = function () {
      if (WEB) window.WebNet.setConfig({ custom: g('n_custom'), relay: g('n_relay') || window.WebNet.defaults().relay, rss: g('n_rss') || window.WebNet.defaults().rss, rssKey: g('n_key') });
      var out = $('#exOut', body); out.innerHTML = 'Testing… (can take ~30 s)';
      var h = { symbol: 'RELIANCE', exchange: 'NSE' }, t0;
      var tests = [
        ['NSE India (RELIANCE)', function () { return nseQuote(h); }],
        ['BSE India (500325)', function () { return bseQuote({ symbol: '500325', exchange: 'BSE' }); }],
        ['Yahoo (RELIANCE.NS)', function () { return yahoo('/v8/finance/chart/RELIANCE.NS?range=1d&interval=1d').then(function (t) { var q = C.parseYahooChart(t); q.src = 'yahoo'; return q; }); }]
      ];
      if (WEB) window.WebNet.clearCache();
      pool(tests, 1, function (tt) {
        t0 = Date.now();
        return tt[1]().then(function (q) { return '✅ ' + tt[0] + ': ' + C.fmtINR(q.price) + ' · ' + srcLabel(q) + ' · ' + (Date.now() - t0) + ' ms'; }, function (e) { return '❌ ' + tt[0] + ': ' + e.message; });
      }).then(function (r) {
        if (/❌ NSE/.test(r[0])) { EX.nseFail = 2; EX.nseDownUntil = Date.now() + 30 * 60000; } else { EX.nseFail = 0; EX.nseDownUntil = 0; }
        out.innerHTML = r.map(esc).join('<br>') + (/❌ NSE/.test(r[0]) ? '<br><b>NSE is blocked on this route.</b> BSE live + Yahoo are used instead. Add your own proxy above for NSE live.' : '');
        var st = $('#exStat', body); if (st) st.innerHTML = exStatusHtml();
      });
    };
  }, '', { size: 'form' });
}
function exStatusHtml() {
  var parts = [priceMixText()];
  parts.push(nseAvailable() ? 'NSE route: will be tried' + (EX.nseErr ? ' (last error: ' + esc(EX.nseErr.slice(0, 60)) + ')' : '') : 'NSE route: blocked, paused until ' + clockIST(EX.nseDownUntil) + ' (BSE + Yahoo in use)');
  if (EX.lastRun) parts.push('Last exchange refresh ' + clockIST(EX.lastRun) + ': ' + EX.ok.nse + ' NSE, ' + EX.ok.bse + ' BSE');
  parts.push('Live quotes per refresh: ' + (S.settings.liveExchange ? exchangeBudget() + ' biggest holdings' : 'off'));
  return parts.join('<br>');
}
function openSecurity() {
  openSheet('Security, PIN & fingerprint', function (body) {
    function draw() {
      var on = !!(S.settings.pin && S.settings.pin.hash);
      var bioOn = !!(window.Secure && Secure.bio.enrolled());
      var x = '<div class="card soft"><b>' + (on ? '🔒 App PIN is on' : '🔓 No app PIN') + '</b><div class="hint">' + (on ? 'The PIN is required to open any person\'s profile and documents' + (S.settings.lockOnOpen ? ', and to open the app' : '') + '. It unlocks for 5 minutes.' : 'Set a 4–8 digit PIN to protect profiles (PAN, Aadhaar, bank accounts, documents).') + '</div></div>';
      x += on ? '<div class="row"><button class="btn ghost grow" id="pinChange">Change PIN</button><button class="btn danger grow" id="pinOff">Turn off PIN</button></div><button class="btn ghost block mt" id="pinLock">Lock now</button>' : '<button class="btn block" id="pinSet">Set app PIN</button>';
      if (on) {
        x += '<div class="section-title">Fingerprint / Face ID</div>';
        x += '<div class="row between toggle-row"><div><b>Unlock with fingerprint / Face ID</b><div class="hint" id="bioHint">Uses this device\'s own fingerprint, face or screen lock (WebAuthn, nothing leaves the device). The PIN always keeps working, so you can never be locked out.</div></div><label class="switch"><input type="checkbox" id="bioTg"' + (bioOn ? ' checked' : '') + '><span></span></label></div>';
        x += '<div class="row between toggle-row"><div><b>Ask when the app opens</b><div class="hint">PIN or fingerprint when ' + APP_NAME + ' starts and after 5 minutes in the background.</div></div><label class="switch"><input type="checkbox" id="lockOpen"' + (S.settings.lockOnOpen ? ' checked' : '') + '><span></span></label></div>';
        if (bioOn && window.Secure && Secure.vault.exists()) x += '<button class="btn ghost block mt" id="bioVault">' + (Secure.vault.hasBio() ? '🔑 Fingerprint also unlocks API keys ✓ (tap to unlink)' : '🔑 Also unlock API keys with fingerprint') + '</button>';
      } else x += '<div class="card soft hint mt">Set a PIN first to turn on fingerprint / Face ID unlock (the PIN stays as the fallback).</div>';
      x += '<p class="hint mt">The PIN is stored only as a salted PBKDF2 hash on this device. It is a privacy lock for the app screen: it does not encrypt the browser storage, so keep the device itself locked. API keys and encrypted backups use their own passphrase (AES-256-GCM). If you forget the PIN, delete this site\'s data in the browser and restore a backup. Masked numbers (PAN, Aadhaar, accounts) are shown in full only when tapped and hide again after 20 seconds.</p>';
      body.innerHTML = x;
      if ($('#pinSet', body)) $('#pinSet', body).onclick = function () { newPin(draw); };
      if ($('#pinChange', body)) $('#pinChange', body).onclick = function () { requirePinFresh(function () { newPin(draw); }); };
      if ($('#pinOff', body)) $('#pinOff', body).onclick = function () { requirePinFresh(function () { delete S.settings.pin; S.settings.lockOnOpen = false; if (window.Secure) Secure.bio.remove(); save(); unlockedUntil = 0; toast('PIN turned off (fingerprint unlock removed too)'); draw(); render(true); }); };
      if ($('#pinLock', body)) $('#pinLock', body).onclick = function () { unlockedUntil = 0; if (window.Secure) Secure.vault.lock(); toast('Locked'); if (S.settings.lockOnOpen) { closeTop(); showAppLock(); } };
      var tg = $('#bioTg', body);
      if (tg) {
        if (window.Secure) Secure.bio.supported().then(function (ok) { if (!ok && !bioOn) { tg.disabled = true; var hh = $('#bioHint', body); if (hh) hh.innerHTML = 'Not available here: this browser / device does not offer fingerprint or Face ID to websites (needs Chrome, Edge or Safari with a screen lock set, and the https app address). The PIN keeps working.'; } });
        tg.onchange = function () {
          var want = tg.checked; draw();
          if (!want) return confirmBox('Remove fingerprint / Face ID unlock from this device? The PIN keeps working.', function () { Secure.bio.remove(); toast('Fingerprint unlock removed'); draw(); });
          requirePinFresh(function () {
            Secure.bio.enrol({ displayName: APP_NAME + ' (this device)' }).then(function (rec) {
              toast('Fingerprint / Face ID unlock is on');
              draw();
              if (rec.prf && Secure.vault.isUnlocked()) confirmBox('Also unlock your API keys with the fingerprint?', function () { Secure.vault.linkBio().then(function () { toast('API keys: fingerprint unlock on'); draw(); }, function (e) { toast(e.message); }); });
            }, function (e) { toast(e.message); draw(); });
          });
        };
      }
      var lo = $('#lockOpen', body);
      if (lo) lo.onchange = function () { S.settings.lockOnOpen = lo.checked; save(); toast(lo.checked ? 'The app will ask for the PIN when it opens' : 'No lock when the app opens'); draw(); };
      var bv = $('#bioVault', body);
      if (bv) bv.onclick = function () {
        if (Secure.vault.hasBio()) { Secure.vault.unlinkBio(); toast('API keys: passphrase only'); return draw(); }
        unlockKeys(function () { Secure.vault.linkBio().then(function () { toast('API keys: fingerprint unlock on'); draw(); }, function (e) { toast(e.message); }); });
      };
    }
    draw();
  }, '', { size: 'form' });
}
function requirePinFresh(cb) { unlockedUntil = 0; requirePin('Confirm your current PIN.', cb, { pinOnly: true }); }
function newPin(done) {
  pinPrompt('New PIN', '4–8 digits', function (pin, close1) {
    close1();
    pinPrompt('Confirm PIN', 'Enter the same PIN again', function (pin2, close2) {
      if (pin2 !== pin) return close2('PINs do not match');
      Vault.makePin(pin).then(function (rec) { S.settings.pin = rec; save(); unlockedUntil = Date.now() + 5 * 60000; close2(); toast('App PIN set'); render(true); if (done) done(); }).catch(function (e) { close2(e.message); });
    });
  });
}
// ---------------- 2.6: encrypted backups (local file + Dropbox app folder) ----------------
function dbxConnected() { try { return localStorage.getItem('fp_dbx_on') === '1'; } catch (e) { return false; } }
function buildBackupObj(withDocs, withKeys, selection) {
  var d = new Date();
  var obj = { app: 'DugarPortfolio', version: C.STATE_VERSION, appVersion: APP_VERSION, exportedAt: d.toISOString(), sections: selection ? selection.sections : ['portfolio', 'settings'], state: selection ? selection.state : S };
  if (withKeys && window.Secure) { var rec = Secure.vault.exportRecord(); if (rec) obj.secure = rec; } // stays encrypted with the key-vault passphrase
  return (withDocs && window.Vault ? Vault.exportDocs().then(function (docs) { obj.docs = docs; }) : Promise.resolve()).then(function () { return obj; });
}
function encryptBackup(obj, pass) {
  return Secure.crypto.encryptText(JSON.stringify(obj), pass, { app: 'DugarPortfolio', appVersion: APP_VERSION, exportedAt: obj.exportedAt, hasDocs: !!obj.docs, hasKeys: !!obj.secure });
}
function askBackupPass(cb) {
  passPrompt('Backup passphrase', 'The backup is encrypted on this device with this passphrase (AES-256-GCM). You need it to restore. It is not saved anywhere.', { confirm: true, min: 8, okText: 'Encrypt' }, cb);
}
// restore an encrypted envelope: ask the passphrase, decrypt locally, then hand the JSON to onPlain(text)
function decryptBackupFlow(env, onPlain) {
  passPrompt('Restore encrypted backup', 'Enter the passphrase used when this backup was made' + (env.exportedAt ? ' (' + String(env.exportedAt).slice(0, 10) + ')' : '') + '.', { okText: 'Decrypt' }, function (pass, done) {
    Secure.crypto.decryptText(env, pass).then(function (plain) { done(); onPlain(plain); }, function (e) { done(e.message); });
  });
}
function withDropbox(fn) {
  unlockKeys(function () {
    var cfg = Secure.vault.get().dropbox || {};
    LiveData.Dropbox.token(cfg).then(function (r) {
      var p = r.updates ? (function () { var d = Secure.vault.get(); Object.assign(d.dropbox, r.updates); return Secure.vault.put(d); })() : Promise.resolve();
      return p.then(function () { return fn(r.token, cfg); });
    }).catch(function (e) { toast('Dropbox: ' + e.message); });
  });
}
function dropboxSetup(onDone) {
  var ensureVault = function (cb) {
    if (Secure.vault.exists()) return unlockKeys(cb);
    passPrompt('Create key vault', 'Dropbox access is stored encrypted in the key vault. Choose its passphrase (8+ characters).', { confirm: true, min: 8, okText: 'Create' }, function (pass, done) { Secure.vault.setup(pass).then(function () { done(); cb(); }, function (e) { done(e.message); }); });
  };
  picker('Connect your Dropbox', [
    { label: '🔗 Sign in with my Dropbox app (PKCE)', sub: 'Uses your own app key (App folder access). Recommended: refreshes by itself.', value: 'oauth' },
    { label: '📋 Paste an access token', sub: 'Generated in your Dropbox app console. Short-lived tokens expire after ~4 hours.', value: 'token' }
  ], function (how) {
    ensureVault(function () {
      if (how === 'token') return passPrompt('Dropbox access token', 'From dropbox.com/developers/apps › your app › Generate access token. Stored encrypted on this device.', { okText: 'Save', placeholder: 'sl.…' }, function (tok, done) {
        tok = tok.trim(); var d = Secure.vault.get(); d.dropbox = { mode: 'token', token: tok };
        Secure.vault.put(d).then(function () { localStorage.setItem('fp_dbx_on', '1'); done(); toast('Dropbox connected'); if (onDone) onDone(); }, function (e) { done(e.message); });
      });
      passPrompt('Dropbox app key', 'Create a free app at dropbox.com/developers/apps (Scoped access › App folder; permissions files.content.write + files.content.read). Add this redirect URI in its settings: ' + LiveData.Dropbox.redirectUri(), { okText: 'Continue', placeholder: 'App key' }, function (key, done) {
        LiveData.Dropbox.startAuth(key.trim()).then(function (url) { done(); location.href = url; }, function (e) { done(e.message); });
      });
    });
  });
}
// back from Dropbox with ?code=: unlock the vault, swap the code for tokens, save them encrypted
function finishDropboxAuth() {
  if (!window.LiveData) return;
  var pend = LiveData.Dropbox.pending(); if (!pend) return;
  setTab('settings');
  unlockKeys(function () {
    LiveData.Dropbox.finishAuth(pend).then(function (tk) {
      var d = Secure.vault.get(); d.dropbox = tk; return Secure.vault.put(d);
    }).then(function () { localStorage.setItem('fp_dbx_on', '1'); LiveData.Dropbox.clearPending(); toast('Dropbox connected'); openBackup(); }, function (e) { LiveData.Dropbox.clearPending(); toast('Dropbox sign-in failed: ' + e.message); });
  });
}
// 4.03: 'Delete all data' moved from the Settings page into Privacy, backup & restore (Danger zone)
function wipeAllData() {
    confirmBox('Delete ALL persons, folders, holdings, profiles, documents and saved API keys from this ' + (WEB ? 'browser' : 'phone') + '?', function () {
    confirmBox('This permanently deletes the data on this device, including documents and the automatic local backup. It cannot be undone. Delete everything now?', function () {
      S = C.emptyState(); CACHE = { quotes: {}, navs: {}, news: {} }; memberFilter = ''; personFilter = ''; unlockedUntil = 0;
      if (window.Vault) Vault.clearDocs().catch(function (e) { toast('Could not delete documents: ' + e.message); });
      if (window.Secure) { Secure.vault.reset(); Secure.bio.remove(); } if (window.Account) { Account.clear(); Account.bioForget(); ACC = null; DEK = null; } try { localStorage.removeItem('fp_dbx_on'); } catch (e) { } clsFilter = '';
      save(); try { localStorage.removeItem(AUTO_BACKUP_KEY); } catch (e2) { toast('Could not delete the automatic backup'); }
      while (sheetStack.length) closeTop(); saveCache(); applyTheme(); render(); renderDrawerScope(); toast('All data deleted');
    });
  });
}
function openBackup() {
  openSheet('Privacy, backup & restore', function (body) {
    var prefs = autoBackupPrefs(), autoRaw = null;
    try { autoRaw = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || 'null'); } catch (e) { }
    var autoWhen = autoRaw && isFinite(autoRaw.createdAt) ? new Date(autoRaw.createdAt).toLocaleString('en-IN') : 'No snapshot yet';
    var x = '<div class="card soft hint">🔒 Everything stays on this device (browser storage + IndexedDB for documents). Nothing is public. Backups below are encrypted here before they leave the device; only you have the passphrase.</div>';
    x += '<div class="card soft"><b>Choose backup contents</b><label class="row check-row"><input type="checkbox" id="bkPortfolio" checked> <span>People, profiles, folders and holdings</span></label><label class="row check-row"><input type="checkbox" id="bkSettings" checked> <span>App settings and portfolio options</span></label><div class="hint">Documents and the API-key vault can be selected separately below.</div></div>';
    x += '<div class="card soft"><b>🔐 Encrypted backup file (recommended)</b><div class="hint">Selected contents are encrypted on this device with your passphrase (AES-256-GCM, PBKDF2). Safe to keep in Drive, email or WhatsApp.</div><label class="row check-row"><input type="checkbox" id="bkKeys" checked> <span>Include the API-key vault <small class="muted">(stays locked with its own passphrase)</small></span></label><button class="btn block" id="encExport" type="button">Download encrypted backup (.dpbk)</button><button class="btn ghost block mt" id="encShare" type="button">Share encrypted backup</button></div>';
    x += '<div class="card soft"><b>☁️ Dropbox (your own private app folder)</b><div class="hint" id="dbxStat">' + (dbxConnected() ? 'Connected. Backups go to Apps › <i>your app</i> as encrypted .dpbk files.' : 'Not connected. Optional: uses your own Dropbox app; the file is encrypted before upload.') + '</div>' +
      (dbxConnected() ? '<button class="btn block mt" id="dbxUp" type="button">⬆ Back up to Dropbox now</button><button class="btn ghost block mt" id="dbxDown" type="button">⬇ Restore from Dropbox</button><button class="btn ghost block mt" id="dbxOff" type="button">Disconnect Dropbox</button>' : '<button class="btn ghost block mt" id="dbxOn" type="button">Connect Dropbox</button>') + '</div>';
    x += '<div class="card soft"><b>Export backup (plain JSON)</b><div class="hint">The selected portfolio and settings, plus optional documents, in one JSON file.</div>';
    x += '<label class="row check-row"><input type="checkbox" id="bkDocs"> <span>Include documents <small class="muted" id="bkDocInfo">(checking…)</small></span></label>';
    x += '<button class="btn block" id="exportBtn">Download backup (JSON)</button><button class="btn ghost block mt" id="shareBtn">Share / save to Drive or WhatsApp</button><button class="btn ghost block mt" id="copyBtn">Copy backup as text</button><button class="btn ghost block mt" id="exportCsv">Export holdings (CSV)</button><div class="hint mt">If download does nothing (common inside in-app browsers), use Share or Copy.</div></div>';
    x += '<div class="card soft"><b>Automatic local safety snapshot</b><div class="hint">One rolling snapshot of portfolio data and settings in this browser only. It does not include documents or API keys, is not uploaded, and is lost if browser/site data is cleared. Runs when the app opens or saves data. Dropbox backups remain manual and encrypted.</div><label class="row check-row"><input type="checkbox" id="autoBk"' + (prefs.enabled ? ' checked' : '') + '> <span>Enable local snapshot</span></label><label class="field">Frequency<select id="autoBkFreq" class="input"><option value="daily"' + (prefs.frequency === 'daily' ? ' selected' : '') + '>Daily</option><option value="weekly"' + (prefs.frequency === 'weekly' ? ' selected' : '') + '>Weekly</option></select></label><div class="hint" id="autoBkStatus">Last snapshot: ' + esc(autoWhen) + '</div><button class="btn ghost block mt" id="restoreAuto" type="button"' + (autoRaw ? '' : ' disabled') + '>Restore local snapshot</button></div>';
    x += '<div class="card soft"><b>Restore</b><div class="hint">Works with backups from this app and the older Family Portfolio app (they are upgraded automatically). Choose which sections to replace; unchecked sections stay as they are.</div><label class="row check-row"><input type="checkbox" id="rsPortfolio" checked> <span>People, profiles, folders and holdings</span></label><label class="row check-row"><input type="checkbox" id="rsSettings" checked> <span>App settings</span></label><label class="row check-row"><input type="checkbox" id="rsDocs" checked> <span>Documents (when included in the backup)</span></label><label class="row check-row"><input type="checkbox" id="rsKeys" checked> <span>API-key vault (when included in the encrypted backup)</span></label><label class="row check-row"><input type="checkbox" id="rsSafety" checked> <span>Download an encrypted safety copy before restoring</span></label><button class="btn ghost block mt" id="restoreBtn">Restore from backup file</button><input type="file" id="restoreIn" accept=".json,.txt,.dpbk,application/json,application/octet-stream,text/*" hidden><button class="btn ghost block mt" id="pasteBtn">Paste backup text</button><textarea id="pasteIn" rows="5" placeholder="Paste the copied backup text here" style="display:none;width:100%;margin-top:8px"></textarea><button class="btn block mt" id="pasteGo" style="display:none">Restore pasted backup</button></div>';
    x += '<p class="hint">⚠️ The plain JSON backup contains profile details (PAN, Aadhaar, bank accounts) in readable form; prefer the encrypted backup. Restore accepts both (.dpbk and .json).</p>';
    x += '<div class="card soft"><b>⚠️ Danger zone</b><div class="hint">Take an encrypted backup first. This removes every person, folder, holding, profile, document and saved API key from this ' + (WEB ? 'browser' : 'phone') + '.</div><button class="btn danger block mt" id="wipe" type="button">Delete all data on this device</button></div>';
    body.innerHTML = x;
    $('#wipe', body).onclick = wipeAllData;
    if (window.Vault) Vault.listDocs().then(function (l) { var sz = l.reduce(function (a, d) { return a + (d.size || 0); }, 0); $('#bkDocInfo', body).textContent = '(' + l.length + ' file' + (l.length === 1 ? '' : 's') + ', ' + fmtSize(sz) + (sz > 20 * 1048576 ? ', large' : '') + ')'; if (!l.length) $('#bkDocs', body).disabled = true; }).catch(function () { $('#bkDocInfo', body).textContent = '(unavailable)'; });
    function backupSelection() {
      var sections = [], state = { version: C.STATE_VERSION };
      if ($('#bkPortfolio', body).checked) {
        sections.push('portfolio');
        Object.keys(S).forEach(function (k) { if (k !== 'settings') state[k] = S[k]; });
      }
      if ($('#bkSettings', body).checked) { sections.push('settings'); state.settings = S.settings; }
      if (!sections.length) { toast('Select portfolio data or settings to back up'); return null; }
      return { sections: sections, state: state };
    }
    function buildBackup() {
      var name = 'dugar-portfolio-' + C.isoDate(new Date()) + '.json', selection = backupSelection();
      if (!selection) return Promise.reject(new Error('Choose at least one backup section'));
      var withDocs = $('#bkDocs', body).checked && window.Vault;
      return buildBackupObj(withDocs, false, selection).then(function (obj) { return { name: name, text: JSON.stringify(obj, null, withDocs ? 0 : 2) }; });
    }
    $('#exportBtn', body).onclick = function () {
      buildBackup().then(function (b) { saveFile(b.name, 'application/json', b.text); }).catch(function (e) { toast('Backup failed: ' + e.message); });
    };
    $('#shareBtn', body).onclick = function () {
      buildBackup().then(function (b) {
        var f = null;
        try { f = new File([b.text], b.name.replace(/\.json$/, '.txt'), { type: 'text/plain' }); } catch (e) { }
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: APP_NAME + ' backup' });
        if (navigator.share) return navigator.share({ title: APP_NAME + ' backup', text: b.text });
        saveFile(b.name, 'application/json', b.text);
      }).catch(function (e) { if (e && e.name !== 'AbortError') toast('Share failed: ' + e.message + '. Try Copy.'); });
    };
    $('#copyBtn', body).onclick = function () {
      buildBackup().then(function (b) {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(b.text).then(function () { toast('Backup copied. Paste it in WhatsApp/Notes/Drive to keep it.'); });
        var ta = document.createElement('textarea'); ta.value = b.text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Backup copied');
      }).catch(function (e) { toast('Copy failed: ' + e.message); });
    };
    $('#pasteBtn', body).onclick = function () { $('#pasteIn', body).style.display = ''; $('#pasteGo', body).style.display = ''; $('#pasteIn', body).focus(); };
    $('#pasteGo', body).onclick = function () { var t = $('#pasteIn', body).value.trim(); if (!t) return toast('Paste the backup text first'); restoreText(t); };
    function updateAutoBackupPrefs() {
      S.settings.autoBackup = { enabled: $('#autoBk', body).checked, frequency: $('#autoBkFreq', body).value };
      autoBackupFailed = false; save();
      var saved = null; try { saved = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || 'null'); } catch (e) { }
      $('#autoBkStatus', body).textContent = 'Last snapshot: ' + (saved && isFinite(saved.createdAt) ? new Date(saved.createdAt).toLocaleString('en-IN') : 'No snapshot yet');
    }
    $('#autoBk', body).onchange = updateAutoBackupPrefs;
    $('#autoBkFreq', body).onchange = updateAutoBackupPrefs;
    $('#restoreAuto', body).onclick = function () {
      try {
        var snapshot = localStorage.getItem(AUTO_BACKUP_KEY);
        if (!snapshot) return toast('No local snapshot is available');
        restoreText(snapshot);
      } catch (e) { toast('Could not read local snapshot: ' + e.message); }
    };
    $('#exportCsv', body).onclick = function () {
      var t = C.summarize(S, ctx(), {});
      var lines = [['Person', 'Folder', 'Source', 'Type', 'Name', 'Symbol/Code', 'ISIN', 'BSE code', 'Exchange', 'Position', 'Qty/Units', 'Avg price', 'Purchase date', 'Invested', 'Current value', 'Unrealised P&L (statement)', 'Realised P&L', 'P&L', 'P&L %'].join(',')];
      t.rows.forEach(function (r) {
        var h = r.h, pp = personOf(h.memberId);
        lines.push([pp ? pp.name : '', r.member, h.source || '', C.CLASS_LABEL[r.cls] || r.cls, r.name, h.symbol || h.schemeCode || '', h.isin || '', h.bseCode || '', h.exchange || '', h.position || '', h.qty || h.units || '', h.avgPrice || '', h.buyDate || '', r.type === 'stock' ? r.m.exposure.toFixed(2) : r.invested.toFixed(2), (r.type === 'stock' ? r.m.marketValue : r.value).toFixed(2), h.statementUnrealisedPnl === undefined ? '' : h.statementUnrealisedPnl, h.realizedPnl === undefined ? '' : h.realizedPnl, r.pnl.toFixed(2), r.pnlPct.toFixed(2)].map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','));
      });
      saveFile('dugar-portfolio-' + C.isoDate(new Date()) + '.csv', 'text/csv', lines.join('\n'));
    };
    $('#restoreBtn', body).onclick = function () { $('#restoreIn', body).click(); };
    var encBuild = function (cb) {
      if (!window.Secure) return toast('Encryption is not available in this browser');
      var selection = backupSelection(); if (!selection) return;
      askBackupPass(function (pass, done) {
        buildBackupObj($('#bkDocs', body).checked, $('#bkKeys', body).checked, selection).then(function (obj) { return encryptBackup(obj, pass); }).then(function (env) { done(); cb(JSON.stringify(env), 'dugar-portfolio-' + C.isoDate(new Date()) + '.dpbk'); }, function (e) { done(e.message); });
      });
    };
    $('#encExport', body).onclick = function () { encBuild(function (text, name) { saveFile(name, 'application/octet-stream', text); toast('Encrypted backup saved'); }); };
    $('#encShare', body).onclick = function () {
      encBuild(function (text, name) {
        var f = null; try { f = new File([text], name, { type: 'application/octet-stream' }); } catch (e) { }
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: APP_NAME + ' encrypted backup' }).catch(function () { });
        saveFile(name, 'application/octet-stream', text);
      });
    };
    if ($('#dbxOn', body)) $('#dbxOn', body).onclick = function () { dropboxSetup(function () { closeTop(); openBackup(); }); };
    if ($('#dbxOff', body)) $('#dbxOff', body).onclick = function () {
      confirmBox('Disconnect Dropbox on this device? Files already in your Dropbox stay there.', function () {
        var fin = function () { localStorage.removeItem('fp_dbx_on'); toast('Dropbox disconnected'); closeTop(); openBackup(); };
        if (!window.Secure || !Secure.vault.isUnlocked()) return unlockKeys(function () { var d = Secure.vault.get(); d.dropbox = {}; Secure.vault.put(d).then(fin); });
        var d = Secure.vault.get(), cfg = d.dropbox || {}; d.dropbox = {};
        if (cfg.mode === 'oauth' && cfg.access) LiveData.Dropbox.revoke(cfg.access);
        Secure.vault.put(d).then(fin);
      });
    };
    if ($('#dbxUp', body)) $('#dbxUp', body).onclick = function () {
      withDropbox(function (token) {
        var selection = backupSelection(); if (!selection) return;
        askBackupPass(function (pass, done) {
          buildBackupObj($('#bkDocs', body).checked, $('#bkKeys', body).checked, selection).then(function (obj) { return encryptBackup(obj, pass); }).then(function (env) {
            var name = '/dugar-portfolio-' + C.isoDate(new Date()) + '.dpbk';
            return LiveData.Dropbox.upload(token, name, JSON.stringify(env)).then(function (r) { done(); toast('Uploaded to Dropbox: ' + (r.name || name)); var d = Secure.vault.get(); d.dropbox.lastBackup = Date.now(); Secure.vault.put(d); });
          }).catch(function (e) { done(e.message); });
        });
      });
    };
    if ($('#dbxDown', body)) $('#dbxDown', body).onclick = function () {
      withDropbox(function (token) {
        LiveData.Dropbox.list(token).then(function (files) {
          if (!files.length) return toast('No backups in your Dropbox app folder yet');
          picker('Restore which backup?', files.slice(0, 15).map(function (f) { return { label: f.name, sub: String(f.server_modified || '').replace('T', ' ').replace('Z', ' UTC') + ' · ' + fmtSize(f.size || 0), value: f.path_lower || ('/' + f.name) }; }), function (path) {
            LiveData.Dropbox.download(token, path).then(restoreText, function (e) { toast('Dropbox: ' + e.message); });
          });
        }, function (e) { toast('Dropbox: ' + e.message); });
      });
    };
    $('#restoreIn', body).onchange = function (e) {
      var f = e.target.files[0]; e.target.value = ''; if (!f) return;
      readAsText(f).then(restoreText).catch(function (e2) { toast('Could not read backup: ' + e2.message); });
    };
    function restoreText(t) {
      try {
        var a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a > 0 || z < t.length - 1) t = t.slice(a, z + 1);
        var obj = JSON.parse(t);
        if (window.Secure && Secure.crypto.isEnvelope(obj)) return decryptBackupFlow(obj, restoreText);
        var err = C.validateBackup(obj);
        if (err) return toast('Invalid backup: ' + err);
        var st = JSON.parse(JSON.stringify(obj.state || obj)), docs = Array.isArray(obj.docs) ? obj.docs : null;
        var hasSections = Array.isArray(obj.sections);
        var hasPortfolio = !hasSections || obj.sections.indexOf('portfolio') >= 0;
        var hasSettings = !hasSections || obj.sections.indexOf('settings') >= 0;
        var doPortfolio = $('#rsPortfolio', body).checked && hasPortfolio;
        var doSettings = $('#rsSettings', body).checked && hasSettings;
        var doDocs = $('#rsDocs', body).checked && docs !== null;
        var doKeys = $('#rsKeys', body).checked && !!obj.secure && !!window.Secure;
        var parts = [];
        if (doPortfolio) parts.push('people, folders and holdings');
        if (doSettings) parts.push('settings');
        if (doDocs) parts.push(docs.length + ' documents');
        if (doKeys) parts.push('API-key vault');
        if (!parts.length) return toast('This backup has none of the selected sections');
        var old = (st.version || 1) < C.STATE_VERSION;
        var folders = Array.isArray(st.members) ? st.members.length : 0, holdings = Array.isArray(st.holdings) ? st.holdings.length : 0;
        confirmBox('Restore ' + parts.join(', ') + ' from this backup? Unchecked sections will stay unchanged.' + (doPortfolio ? ' (' + folders + ' folders, ' + holdings + ' holdings' + (old ? ', older format: will be upgraded' : '') + ')' : ''), function () {
          function applyRestore() {
            if (doPortfolio || doSettings) {
              var imported = C.migrate(st), next = JSON.parse(JSON.stringify(S));
              if (doPortfolio) Object.keys(imported).forEach(function (k) { if (k !== 'settings') next[k] = imported[k]; });
              if (doSettings) next.settings = imported.settings;
              S = C.migrate(next);
              mfReclassify(null, true); C.setCustomBrokers(S.customBrokers || []); C.setExtraHolidays(S.settings && S.settings.extraHolidays);
              memberFilter = ''; personFilter = ''; clsFilter = ''; unlockedUntil = 0; save(); applyTheme(); applyLayout();
            }
            function importVault() {
              try { Secure.vault.importRecord(obj.secure); toast('API-key vault restored'); render(true); }
              catch (e3) { toast('Could not restore API-key vault: ' + e3.message); }
            }
            if (doKeys) {
              if (!Secure.vault.exists()) importVault();
              else setTimeout(function () {
                confirmBox('This backup also has an API-key vault. Replace the keys on this device with it?', importVault);
              }, 600);
            }
            var p = doDocs && window.Vault ? Vault.importDocs(docs, true).then(function (n) { return n; }) : Promise.resolve(-1);
            p.then(function (n) { while (sheetStack.length) closeTop(); toast('Backup restored' + (n >= 0 ? ' · ' + n + ' documents' : '')); render(); renderDrawerScope(); refreshAll({ force: true }); })
              .catch(function (e2) { toast('Restored data, but documents failed: ' + e2.message); render(); });
          }
          if (!$('#rsSafety', body).checked) return applyRestore();
          if (!window.Secure) return toast('Encrypted safety copies are unavailable; uncheck the safety-copy option to continue');
          askBackupPass(function (pass, done) {
            buildBackupObj(true, true, { sections: ['portfolio', 'settings'], state: S }).then(function (backup) {
              return encryptBackup(backup, pass);
            }).then(function (envelope) {
              var name = 'dugar-portfolio-before-restore-' + C.isoDate(new Date()) + '.dpbk';
              saveFile(name, 'application/octet-stream', JSON.stringify(envelope)); done(); applyRestore();
            }).catch(function (e3) { done('Could not create the safety copy: ' + e3.message); });
          });
        });
      } catch (e2) { toast('Could not read backup: ' + e2.message); }
    }
  }, '', { size: 'form' });
}
function openAbout() {
  openSheet('About', function (body) {
    setTimeout(function () { var hb = document.createElement('button'); hb.className = 'btn block mt'; hb.type = 'button'; hb.textContent = updateInfo ? '⬇ Update to ' + updateInfo.version : '🔄 Check for updates'; hb.onclick = function () { closeTop(); if (updateInfo) openUpdateSheet(); else checkForUpdate(true); }; body.appendChild(hb); }, 0);
    // 2.19.7: What's new (this version) and earlier updates, read from version.json
    setTimeout(function () {
      var wn = document.createElement('div'); wn.className = 'about-new'; body.insertBefore(wn, body.children[1] || null);
      wn.innerHTML = '<p class="hint">Loading what\u2019s new\u2026</p>';
      fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (v) {
        var list = [{ version: v.version, notes: v.notes || [] }].concat((v.history || []).filter(function (h) { return h.version !== v.version; }));
        var cur = list.filter(function (h) { return h.version === APP_VERSION; })[0] || list[0];
        var ul = function (n) { return '<ul class="about-notes">' + (n || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
        var x = '<h3>What\u2019s new in ' + esc(cur.version) + '</h3>' + ul(cur.notes);
        var older = list.filter(function (h) { return h !== cur; }).slice(0, 6);
        if (older.length) x += '<details class="about-older"><summary>Earlier updates</summary>' + older.map(function (h) { return '<h4>' + esc(h.version) + '</h4>' + ul(h.notes); }).join('') + '</details>';
        wn.innerHTML = x;
      }).catch(function () { wn.innerHTML = '<p class="hint">What\u2019s new could not be loaded (offline?).</p>'; });
    }, 0);
    body.innerHTML = '<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>' + APP_NAME + ' ' + APP_VERSION + '</b><div class="hint">' + (WEB ? 'Web app (PWA)' : 'Android') + '</div></div></div><p class="hint">Prices: NSE India / BSE India where reachable, otherwise Yahoo Finance (unofficial, ~15 min delayed). MF NAV: mfapi.in / AMFI. Events: NSE. News: Google News. For information only, not investment advice.</p><p class="hint">All data stays on this device. Nothing is uploaded to any server; network requests only fetch public prices, NAVs and news. API keys you add are encrypted here and sent only to the provider / relay you set for them; Dropbox backup and the account’s Google Drive sync (both optional) upload a file encrypted on this device to your own app folder.</p>';
  }, '', { size: 'form' });
}

// =====================================================================
// 2.6.0: API keys & live data (encrypted key vault on this device)
// =====================================================================
function apiKeysSummary() {
  if (!window.Secure) return 'Not available in this browser';
  if (!Secure.vault.exists()) return 'Add ICICI Breeze / NSE / BSE / custom keys for live prices';
  if (!Secure.vault.isUnlocked()) return '🔒 Locked · tap to manage';
  var ks = Secure.vault.get().keys, on = ks.filter(LiveData.usable).length;
  return ks.length + ' key' + (ks.length === 1 ? '' : 's') + ' · ' + on + ' in use';
}
function maskSecret(v) { v = String(v || ''); if (!v) return '—'; return v.length <= 6 ? '••••' : v.slice(0, 3) + '••••' + v.slice(-3); }
function personNames(scope) {
  if (!scope || scope === 'all') return 'Whole family (all persons)';
  var n = (S.persons || []).filter(function (p) { return scope.indexOf(p.id) >= 0; }).map(function (p) { return p.name; });
  return n.length ? n.join(', ') : 'No one selected';
}
function renderApiKeys(el) {
  var x = '';
  if (!window.Secure || !window.LiveData || !(window.crypto && crypto.subtle)) {
    el.innerHTML = '<div class="card">This browser cannot encrypt data (needs https and a modern browser), so API keys cannot be stored here.</div>'; return;
  }
  x += '<div class="card soft hint">🔐 Keys are encrypted on this device with AES-256-GCM using a key derived from your vault passphrase (PBKDF2, 310 000 rounds). They are never uploaded anywhere: each key is sent only to the provider or relay URL you set for it. Every person and folder in the family uses the same keys for their prices.</div>';
  if (!Secure.vault.exists()) {
    x += '<div class="card"><h3>Set up the key vault</h3><p class="hint">Choose a passphrase (8+ characters) to encrypt your API keys. It is not stored anywhere: if you forget it, the keys have to be entered again (your portfolio is not affected).</p><button class="btn block" id="kvSetup" type="button">Create key vault</button></div>';
    el.innerHTML = x + liveHelpHtml();
    $('#kvSetup', el).onclick = function () {
      passPrompt('Key-vault passphrase', 'Encrypts your API keys on this device.', { confirm: true, min: 8, okText: 'Create', note: 'Tip: a short sentence is easy to remember and strong.' }, function (pass, done) {
        Secure.vault.setup(pass).then(function () { done(); toast('Key vault created'); render(true); }, function (e) { done(e.message); });
      });
    };
    return;
  }
  if (!Secure.vault.isUnlocked()) {
    x += '<div class="card"><h3>🔒 API keys are locked</h3><p class="hint">Unlock to view, add or use keys. Live prices with your keys run only while the vault is unlocked (until the app is closed or you lock it).</p><button class="btn block" id="kvUnlock" type="button">Unlock' + (Secure.vault.hasBio() ? ' (fingerprint or passphrase)' : '') + '</button></div>';
    el.innerHTML = x + liveHelpHtml();
    $('#kvUnlock', el).onclick = function () { unlockKeys(function () { render(true); }); };
    return;
  }
  var d = Secure.vault.get();
  x += '<div class="card"><h3>Your keys</h3>';
  if (!d.keys.length) x += '<p class="muted small">No keys yet. Add ICICI Breeze, an NSE relay, BSE or any JSON quote API.</p>';
  d.keys.forEach(function (k, i) {
    var p = LiveData.provider(k.provider), st = LIVE.byKey[k.id], dl = LiveData.daysLeft(k);
    var exp = k.expiry ? (LiveData.expired(k) ? '<span class="badge bad">expired ' + esc(k.expiry) + '</span>' : (dl <= 7 ? '<span class="badge warn">expires in ' + dl + ' d</span>' : '<span class="badge">until ' + esc(k.expiry) + '</span>')) : '';
    x += '<div class="key-card' + (k.enabled === false ? ' off' : '') + '"><div class="key-head"><span class="prov">' + esc(p[1]) + '</span><div class="grow"><b>' + esc(k.label || p[1]) + '</b></div><label class="switch"><input type="checkbox" data-ken="' + esc(k.id) + '"' + (k.enabled !== false ? ' checked' : '') + '><span></span></label></div>';
    x += '<div class="key-meta">' + (k.apiKey ? 'Key ' + esc(maskSecret(k.apiKey)) + ' · ' : '') + (k.apiSecret ? 'secret saved · ' : '') + (k.session ? 'session token saved' + (k.provider === 'breeze' && k.sessionDay ? ' (active ' + esc(k.sessionDay) + ')' : '') + ' · ' : '') + (k.relayUrl ? esc(String(k.relayUrl).replace(/^https?:\/\//, '').slice(0, 48)) + ' · ' : '') + 'For: ' + esc(personNames(k.scope)) + ' ' + exp + (i === 0 && d.keys.length > 1 ? ' <span class="badge">tried first</span>' : '') + '</div>';
    if (st) x += '<div class="key-meta">Last run ' + clockIST(st.t) + ': ' + st.ok + ' priced' + (st.fail ? ', ' + st.fail + ' failed' : '') + (st.err ? '<br><span class="warn-t">' + esc(st.err) + '</span>' : '') + '</div>';
    if (k.notes) x += '<div class="key-meta">📝 ' + esc(k.notes) + '</div>';
    x += '<div class="key-actions"><button class="btn sm ghost" data-kedit="' + esc(k.id) + '" type="button">✎ Edit</button><button class="btn sm ghost" data-ktest="' + esc(k.id) + '" type="button">⚡ Test</button>' + (i > 0 ? '<button class="btn sm ghost" data-kup="' + esc(k.id) + '" type="button">↑ Try first</button>' : '') + '<button class="btn sm ghost" data-kdel="' + esc(k.id) + '" type="button">🗑 Delete</button></div><div class="pre-out" id="kout_' + esc(k.id) + '" hidden></div></div>';
  });
  x += '<button class="btn block" id="kAdd" type="button">+ Add API key</button></div>';
  x += '<div class="card"><h3>Live data</h3><div class="hint">' + (LIVE.lastRun ? 'Last run ' + clockIST(LIVE.lastRun) + ': ' + LIVE.ok + ' stocks priced with your keys' + (LIVE.fail ? ', ' + LIVE.fail + ' left to the public routes (NSE / BSE / Yahoo)' : '') : 'Not run yet in this session.') + '</div><button class="btn block mt" id="kRefresh" type="button">⟳ Refresh prices now</button></div>';
  x += '<div class="card"><h3>Vault</h3><div class="row gap wrap"><button class="btn ghost grow" id="kvLock" type="button">🔒 Lock keys now</button><button class="btn ghost grow" id="kvPass" type="button">Change passphrase</button></div>' + (Secure.bio.enrolled() ? '<button class="btn ghost block mt" id="kvBio" type="button">' + (Secure.vault.hasBio() ? '👆 Fingerprint unlock linked ✓ (tap to unlink)' : '👆 Unlock keys with fingerprint too') + '</button>' : '<p class="hint mt">Turn on fingerprint / Face ID in Settings › Security to unlock keys with it (where the browser supports it).</p>') + '<button class="btn danger block mt" id="kvReset" type="button">Delete all saved keys</button></div>';
  el.innerHTML = x + liveHelpHtml();
  $$('[data-ken]', el).forEach(function (c) { c.onchange = function () { saveKey(c.getAttribute('data-ken'), { enabled: c.checked }); }; });
  $$('[data-kedit]', el).forEach(function (b) { b.onclick = function () { openKeyForm(b.getAttribute('data-kedit')); }; });
  $$('[data-kdel]', el).forEach(function (b) { b.onclick = function () { confirmBox('Delete this key from the vault?', function () { var dd = Secure.vault.get(); dd.keys = dd.keys.filter(function (k) { return k.id !== b.getAttribute('data-kdel'); }); Secure.vault.put(dd).then(function () { toast('Key deleted'); render(true); }); }); }; });
  $$('[data-kup]', el).forEach(function (b) { b.onclick = function () { var dd = Secure.vault.get(), id = b.getAttribute('data-kup'), k = dd.keys.filter(function (x) { return x.id === id; })[0]; dd.keys = [k].concat(dd.keys.filter(function (x) { return x.id !== id; })); Secure.vault.put(dd).then(function () { render(true); }); }; });
  $$('[data-ktest]', el).forEach(function (b) {
    b.onclick = function () {
      var id = b.getAttribute('data-ktest'), k = Secure.vault.get().keys.filter(function (x) { return x.id === id; })[0], out = $('#kout_' + id, el);
      out.hidden = false; out.textContent = 'Testing…';
      LiveData.test(k, { bseCode: function (it) { return it.bse ? Promise.resolve(it.bse) : bseCode({ symbol: it.symbol, isin: it.isin }); } }).then(function (r) {
        out.textContent = r.text;
        if (r.updates && Object.keys(r.updates).length) saveKey(id, r.updates, true);
      }, function (e) { out.textContent = '❌ ' + e.message; });
    };
  });
  $('#kAdd', el).onclick = function () { openKeyForm(null); };
  $('#kRefresh', el).onclick = function () { refreshAll({ force: true }).then(function () { render(true); }); };
  $('#kvLock', el).onclick = function () { Secure.vault.lock(); toast('API keys locked'); render(true); };
  $('#kvPass', el).onclick = function () { passPrompt('New key-vault passphrase', 'Re-encrypts the vault key. Your keys stay as they are.', { confirm: true, min: 8, okText: 'Change' }, function (pass, done) { Secure.vault.changePassphrase(pass).then(function () { done(); toast('Passphrase changed'); }, function (e) { done(e.message); }); }); };
  if ($('#kvBio', el)) $('#kvBio', el).onclick = function () { if (Secure.vault.hasBio()) { Secure.vault.unlinkBio(); toast('Fingerprint unlinked from API keys'); render(true); } else Secure.vault.linkBio().then(function () { toast('API keys: fingerprint unlock on'); render(true); }, function (e) { toast(e.message); }); };
  $('#kvReset', el).onclick = function () { confirmBox('Delete the key vault and every saved API key (and the Dropbox connection) from this device?', function () { Secure.vault.reset(); toast('Key vault deleted'); render(true); }); };
}
function liveHelpHtml() {
  return '<details class="card"><summary><b>How live data works · limits</b></summary><div class="hint mt">' +
    '<p><b>ICICI Breeze</b>: create an app at api.icicidirect.com (app key + secret). Each trading day open the Breeze login link, copy the <i>API session</i> value from the address you land on and paste it in the key\'s “Session token”: it is valid for that day only. The checksum is computed on this phone, so the secret is never sent. Breeze uses ICICI\'s own stock codes (e.g. RELIANCE = RELIND): add pairs in “Symbol map” when a stock does not price.</p>' +
    '<p><b>NSE</b>: NSE has no public API keys and blocks browsers from other sites, so quotes go through your own relay (free Cloudflare Worker, script and steps in relay/README.md). NSE sometimes blocks cloud servers too; BSE / Yahoo then take over automatically.</p>' +
    '<p><b>BSE</b>: tried directly from the browser first; bseindia.com normally refuses other sites (CORS), so add the relay URL to the key for reliable BSE prices.</p>' +
    '<p><b>Relay security</b>: the relay accepts requests only from the sites in its <code>ALLOWED_ORIGINS</code> setting and only with your relay token. The current relay/worker.js allows <b>brassberrynine.github.io</b>, <b>brassberrythree-cpu.github.io</b> and <b>brassberryeight.github.io</b> by default. This app is running on <b>' + esc(location.origin) + '</b>: if your relay answers “origin not allowed”, add exactly that origin (no path) to <code>ALLOWED_ORIGINS</code> in Cloudflare (comma-separated) and press Deploy, or redeploy the new worker.js. Order: your keys first (in list order), then the public NSE / BSE / Yahoo routes as before.</p></div></details>';
}
function saveKey(id, patch, quiet) {
  var d = Secure.vault.get(), k = d.keys.filter(function (x) { return x.id === id; })[0];
  if (!k) return Promise.resolve();
  Object.assign(k, patch, { updated: Date.now() });
  return Secure.vault.put(d).then(function () { if (!quiet) { toast('Saved'); render(true); } }, function (e) { toast(e.message); });
}
function openKeyForm(id) {
  var d = Secure.vault.get(), old = id ? d.keys.filter(function (x) { return x.id === id; })[0] : null;
  var k = Object.assign({ id: C.uid(), provider: 'breeze', label: '', apiKey: '', apiSecret: '', session: '', clientCode: '', relayUrl: '', relayToken: '', expiry: '', notes: '', codeMap: '', enabled: true, scope: 'all', created: Date.now() }, old || {});
  openSheet(old ? 'Edit API key' : 'Add API key', function (body) {
    function secretInp(fid, val, ph) { return '<div class="pass-wrap">' + inp(fid, val, 'password', 'autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(ph || '') + '"') + '<button type="button" class="peek" data-peek="' + fid + '">Show</button></div>'; }
    function draw() {
      var p = LiveData.provider(k.provider);
      var x = fld('Provider', '<select id="k_prov">' + LiveData.PROVIDERS.map(function (pp) { return '<option value="' + pp[0] + '"' + (k.provider === pp[0] ? ' selected' : '') + '>' + esc(pp[1]) + '</option>'; }).join('') + '</select>') + '<p class="hint" style="margin-top:-6px">' + esc(p[2]) + '</p>';
      x += fld('Label', inp('k_label', k.label, 'text', 'placeholder="e.g. Rajiv · ICICI Breeze"'));
      x += '<div class="grid2">' + fld(k.provider === 'breeze' ? 'App key (API key)' : 'API key', secretInp('k_key', k.apiKey)) + fld(k.provider === 'breeze' ? 'Secret key' : 'API secret', secretInp('k_secret', k.apiSecret, k.provider === 'breeze' ? 'stays on this device' : '')) + '</div>';
      x += fld(k.provider === 'breeze' ? 'Session token (today\'s API session)' : 'Session / bearer token', secretInp('k_session', k.session, k.provider === 'breeze' ? 'from the Breeze login redirect' : 'optional'));
      x += '<div class="grid2">' + fld('Client / app code', inp('k_client', k.clientCode, 'text', 'autocapitalize="off" spellcheck="false" placeholder="optional"')) + fld('Expiry date', inp('k_expiry', k.expiry, 'date')) + '</div>';
      x += fld(k.provider === 'custom' ? 'Quote URL template' : 'Relay URL', inp('k_relay', k.relayUrl, 'url', 'autocapitalize="off" spellcheck="false" placeholder="' + (k.provider === 'custom' ? 'https://api.example.com/quote?s={symbol}&ex={exchange}' : 'https://dugar-relay.<you>.workers.dev') + '"'));
      if (k.provider !== 'custom' || k.relayToken) x += fld('Relay token (shared secret)', secretInp('k_rtoken', k.relayToken, 'same value as RELAY_TOKEN on the relay'));
      if (k.provider === 'breeze') x += fld('Symbol map (NSE symbol = ICICI code)', '<textarea id="k_map" rows="3" autocapitalize="characters" spellcheck="false" placeholder="RELIANCE=RELIND, INFY=INFTEC, HDFCBANK=HDFBAN">' + esc(k.codeMap || '') + '</textarea>');
      x += fld('Notes', '<textarea id="k_notes" rows="2">' + esc(k.notes || '') + '</textarea>');
      var all = !k.scope || k.scope === 'all';
      x += fld('Use for', '<div class="check-list"><label><input type="checkbox" id="k_all"' + (all ? ' checked' : '') + '> Whole family (all persons)</label>' + (S.persons || []).map(function (pp) { return '<label class="k-person"' + (all ? ' hidden' : '') + '><input type="checkbox" data-kp="' + esc(pp.id) + '"' + (!all && k.scope.indexOf(pp.id) >= 0 ? ' checked' : '') + '> ' + esc(pp.name) + '</label>'; }).join('') + '</div>');
      x += '<div class="row between toggle-row"><div><b>Enabled</b><div class="hint">Use this key for live prices</div></div><label class="switch"><input type="checkbox" id="k_on"' + (k.enabled !== false ? ' checked' : '') + '><span></span></label></div>';
      x += '<div class="row gap"><button class="btn ghost grow" id="k_test" type="button">⚡ Test</button><button class="btn grow" id="k_save" type="button">' + (old ? 'Save' : 'Add key') + '</button></div><div class="pre-out" id="k_out" hidden></div>';
      x += '<p class="hint mt">Encrypted on this device. Sent only to ' + (k.provider === 'custom' ? 'the URL above' : 'the relay above (and from there to ' + (k.provider === 'breeze' ? 'ICICI Breeze' : k.provider === 'nse' ? 'NSE India' : 'BSE India') + ')') + '.</p>';
      body.innerHTML = x;
      $('#k_prov', body).onchange = function () { read(); k.provider = this.value; draw(); };
      $('#k_all', body).onchange = function () { $$('.k-person', body).forEach(function (l) { l.hidden = $('#k_all', body).checked; }); };
      $$('[data-peek]', body).forEach(function (b) { b.onclick = function () { var i = $('#' + b.getAttribute('data-peek'), body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; }; });
      $('#k_test', body).onclick = function () {
        read(); var out = $('#k_out', body); out.hidden = false; out.textContent = 'Testing…';
        LiveData.test(k, { bseCode: function (it) { return it.bse ? Promise.resolve(it.bse) : bseCode({ symbol: it.symbol, isin: it.isin }); } }).then(function (r) { out.textContent = r.text; Object.assign(k, r.updates || {}); }, function (e) { out.textContent = '❌ ' + e.message; });
      };
      $('#k_save', body).onclick = function () {
        read();
        if (k.relayUrl && !/^https:\/\//i.test(k.relayUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(k.relayUrl)) return toast('The relay / API URL must start with https://');
        if (k.provider === 'breeze' && !k.apiKey) return toast('Breeze needs the app key');
        if (k.scope !== 'all' && !k.scope.length) return toast('Choose at least one person, or Whole family');
        var dd = Secure.vault.get(), i = -1;
        dd.keys.forEach(function (x, n) { if (x.id === k.id) i = n; });
        k.updated = Date.now();
        if (k.provider === 'breeze' && old && old.session !== k.session) { delete k.sessionB64; delete k.sessionDay; delete k.sessionFor; }
        if (i >= 0) dd.keys[i] = k; else dd.keys.push(k);
        Secure.vault.put(dd).then(function () { closeTop(); toast(old ? 'Key saved' : 'Key added'); render(true); }, function (e) { toast(e.message); });
      };
    }
    function read() {
      var g = function (fid) { var e = $('#' + fid, body); return e ? e.value.trim() : undefined; };
      k.label = g('k_label') || ''; k.apiKey = g('k_key') || ''; k.apiSecret = g('k_secret') || ''; k.session = g('k_session') || '';
      k.clientCode = g('k_client') || ''; k.expiry = g('k_expiry') || ''; k.relayUrl = (g('k_relay') || '').replace(/\/+$/, '');
      if ($('#k_rtoken', body)) k.relayToken = g('k_rtoken') || '';
      if ($('#k_map', body)) k.codeMap = g('k_map') || '';
      k.notes = g('k_notes') || ''; k.enabled = $('#k_on', body).checked;
      k.scope = $('#k_all', body).checked ? 'all' : $$('[data-kp]', body).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-kp'); });
    }
    draw();
  }, '', { size: 'form' });
}
var BK_KINDS = [['demat', 'Demat / broker'], ['mf', 'Mutual funds'], ['fd', 'Bank / FDs'], ['other', 'Other']];
function openBrokers() {
  openSheet('Brokers, banks & accounts', function (body) {
    function draw() {
      var x = '<p class="hint">Fix which broker or bank each account is with, and add new ones whenever you open an account somewhere new. Statements from these are recognised automatically.</p>';
      x += '<div class="section-title">Your accounts</div>' + (S.persons || []).map(function (p) {
        var fs = personFolders(p.id); if (!fs.length) return '';
        return '<div class="card"><b>' + esc(p.name) + '</b>' + fs.map(function (m) {
          return '<div class="grid2 mt"><div class="field"><label>' + esc(m.name) + '</label><input data-bm="' + esc(m.id) + '" value="' + esc(m.broker || '') + '" list="bkAll" placeholder="Broker / bank"></div><div class="field"><label>Type</label><select data-bk="' + esc(m.id) + '">' + BK_KINDS.map(function (k) { return '<option value="' + k[0] + '"' + ((m.kind || 'demat') === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></div></div>';
        }).join('') + '</div>';
      }).join('');
      x += '<datalist id="bkAll">' + C.brokerLabels().concat(window.FdParse.BANKS).map(function (b) { return '<option value="' + esc(b) + '">'; }).join('') + '</datalist>';
      x += '<div class="section-title">Brokers / banks you added</div><div class="card">' + ((S.customBrokers || []).length ? S.customBrokers.map(function (b, i) { return '<div class="list-item"><div class="grow"><div class="li-title">' + esc(b.name) + '</div><div class="li-sub">' + esc((BK_KINDS.filter(function (k) { return k[0] === b.kind; })[0] || BK_KINDS[0])[1]) + '</div></div><button class="icon-btn" data-bdel="' + i + '">🗑</button></div>'; }).join('') : '<div class="muted small">None yet.</div>') +
        '<div class="grid2 mt"><div class="field"><label>New broker / bank</label><input id="bk_new" placeholder="e.g. Mehta Equities, Kotak Bank"></div><div class="field"><label>Type</label><select id="bk_kind">' + BK_KINDS.map(function (k) { return '<option value="' + k[0] + '">' + k[1] + '</option>'; }).join('') + '</select></div></div><button class="btn ghost block" id="bk_add">+ Add</button></div>';
      x += '<p class="hint">Built in: ' + esc(C.brokerLabels().filter(function (b) { return !(S.customBrokers || []).some(function (c) { return c.name === b; }); }).join(', ')) + '.</p>';
      x += '<div class="sticky-save"><button class="btn block" id="bk_save">Save</button></div>';
      body.innerHTML = x;
      $$('[data-bdel]', body).forEach(function (b) { b.onclick = function () { S.customBrokers.splice(+b.getAttribute('data-bdel'), 1); save(); applyCustomBrokers(); draw(); }; });
      $('#bk_add', body).onclick = function () {
        var n = $('#bk_new', body).value.trim(); if (!n) return toast('Type the broker or bank name');
        S.customBrokers = S.customBrokers || [];
        if (C.brokerLabels().some(function (b) { return b.toLowerCase() === n.toLowerCase(); })) return toast(n + ' is already in the list');
        S.customBrokers.push({ name: n, kind: $('#bk_kind', body).value }); save(); applyCustomBrokers(); draw(); toast(n + ' added');
      };
      $('#bk_save', body).onclick = function () {
        $$('[data-bm]', body).forEach(function (i) {
          var m = member(i.getAttribute('data-bm')); if (!m) return;
          var nb = i.value.trim(), ob = m.broker || '';
          if (nb !== ob) {
            var p = person(m.personId);
            if (p && (m.name === p.name + ' · ' + ob || !ob)) m.name = p.name + ' · ' + (nb || kindLabel(m.kind));
            S.holdings.forEach(function (h) { if (h.memberId === m.id && h.source === ob && ob) h.source = nb; });
            m.broker = nb;
          }
        });
        $$('[data-bk]', body).forEach(function (s) { var m = member(s.getAttribute('data-bk')); if (m) m.kind = s.value; });
        save(); closeTop(); render(true); renderDrawerScope(); toast('Accounts updated');
      };
    }
    draw();
  }, '', { size: 'form' });
}
