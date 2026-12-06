/* MarketView · UI shell: scope and filters, themes and layouts, splash, header, render() / setTab(), shared table / chart helpers, app updates, install, pull to refresh
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- UI shell ----------------
var tab = 'dashboard';
var stockAnalysisTicker = '', stockAnalysisData = null, stockAnalysisFund = null, stockAnalysisLoading = false, stockAnalysisFundLoading = false, stockAnalysisError = '', stockAnalysisRequest = 0, stockAnalysisScores = {};
var candleFilter = 'all', candleScanLoading = false, candleScanError = '', candleScanResults = [], candleScanRequest = 0, candleScanDone = false;
var fundamentalSection = 'stock';
var memberFilter = '';   // one folder (account) id, or ''
var personFilter = '';   // one person id (all of that person's folders), or ''
function person(id) { return (S.persons || []).filter(function (p) { return p.id === id; })[0]; }
function personOf(mid) { var m = member(mid); return m ? person(m.personId) : null; }
function personFolders(pid) { return S.members.filter(function (m) { return m.personId === pid; }); }
function scopeIds() { if (memberFilter) return [memberFilter]; if (personFilter) return personFolders(personFilter).map(function (m) { return m.id; }); return null; }
// 2.6: asset-class view filter ('' = all, 'stock', 'mf', 'fd'), combinable with the person / folder filter.
// The Stocks, Mutual funds and Fixed deposits screens are one class already, so they ignore it.
var clsFilter = '';
var VIEW_CLS0 = [['', 'All'], ['stock', '📈 Stocks'], ['mf', '🧺 Mutual funds'], ['fd', '🏦 FDs'], ['sgb', '🪙 SGBs'], ['bond', '📜 Bonds']];
var VIEW_CLS = VIEW_CLS0;
// 2.14.6: SGBs / Bonds only when held or ticked in Settings
function viewClsList() { return VIEW_CLS0.filter(function (c) { return (c[0] !== 'sgb' && c[0] !== 'bond') || debtShown(c[0]); }); }
function viewClsLabel(c) { return ({ stock: 'Stocks', mf: 'Mutual funds', fd: 'FDs', sgb: 'SGBs', bond: 'Bonds', other: 'Other' })[c] || 'All assets'; }
function oneClassTab(t) { return t === 'stocks' || t === 'mfs' || t === 'fds' || t === 'sgbs' || t === 'bonds'; }
function clsApplies() { return !!clsFilter && !oneClassTab(tab); }
function scopeOpts(cardCls) {
  var o = memberFilter ? { memberId: memberFilter } : (personFilter ? { memberIds: scopeIds() } : {});
  var c = cardCls !== undefined && cardCls !== null && cardCls !== 'inherit' ? cardCls : (clsApplies() ? clsFilter : '');
  if (c) o.cls = c;
  return o;
}
function setClsFilter(c) { clsFilter = c || ''; if (S.settings.cardCls) S.settings.cardCls = {}; render(); renderDrawerScope(); }
function inScope(mid) { var ids = scopeIds(); return !ids || ids.indexOf(mid) >= 0; }
function isScoped() { return !!(memberFilter || personFilter); }
function scopeName() { var m = member(memberFilter); if (m) return m.name; var p = person(personFilter); return p ? p.name : 'Whole family'; }
function scopeColor() { var m = member(memberFilter); if (m) return m.color; var p = person(personFilter); return p ? p.color : ''; }
function setScope(kind, id) { memberFilter = kind === 'folder' ? id : ''; personFilter = kind === 'person' ? id : ''; holdLimit = 150; render(); renderDrawerScope(); }
function defaultFolderId() { if (memberFilter) return memberFilter; if (personFilter) { var f = personFolders(personFilter)[0]; if (f) return f.id; } return S.members[0] && S.members[0].id; }
var mainHoldFilter = { cls: 'all', q: '', pnl: '', position: '' };
var holdFilter = mainHoldFilter; // points at the filter of the list on screen (Holdings, Stocks or Mutual funds)
var sheetStack = [];

function toast(msg) {
  var t = $('#toast'); t.textContent = msg; t.classList.remove('has-btn'); t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2400);
}
// Themes: id -> label, dark base?, status-bar colour, preview swatch [bg, accent, accent2]
var THEMES = [
  ['auto', 'Classic (as before)', null, '', ['#f4f6fb', '#3d6bff', '#0d1017']],
  // 2.6: four designer themes modelled on the reference screens (gradient cards, ring donuts, glowing charts)
  // 2.7: three 3D themes (layered depth, inner highlights, gradient borders, glowing allocation rings) on every screen
  ['neon3d', 'Neon 3D Dark', true, '#151331', ['#151331', '#ff4fd8', '#6c5cff']],
  ['dialglow', 'Dial Glow', true, '#0a0920', ['#0a0920', '#ff7a45', '#3d8bff']],
  ['lav3d', 'Lavender 3D', false, '#e6e9f7', ['#e6e9f7', '#5b4ee8', '#7b6cff']],
  ['neon', 'Neon pulse', true, '#262537', ['#262537', '#e040d0', '#7c3aed']],
  ['dial', 'Midnight dial', true, '#0b0a24', ['#0b0a24', '#ff6b3d', '#e2448f']],
  ['violet', 'Violet night', true, '#1c1b29', ['#1c1b29', '#3d7dff', '#a855f7']],
  ['softindigo', 'Soft indigo', false, '#e4e9f4', ['#e4e9f4', '#4f46e5', '#6d5dfc']],
  ['light', 'Light', false, '#f4f6fb', ['#f4f6fb', '#3d6bff', '#7c4dff']],
  ['dark', 'Dark', true, '#0d1017', ['#0d1017', '#6b8cff', '#a685ff']],
  ['ocean', 'Ocean', false, '#eef7fb', ['#eef7fb', '#0077b6', '#00b4d8']],
  ['forest', 'Forest', false, '#f1f7f2', ['#f1f7f2', '#2d6a4f', '#52b788']],
  ['sunset', 'Sunset', false, '#fff6ef', ['#fff6ef', '#e85d04', '#f48c06']],
  ['rose', 'Rose', false, '#fdf2f6', ['#fdf2f6', '#d6336c', '#f06595']],
  ['lavender', 'Lavender', false, '#f5f3ff', ['#f5f3ff', '#6d28d9', '#a78bfa']],
  ['sand', 'Sand', false, '#f7f3ea', ['#f7f3ea', '#8a5a2b', '#c08a4e']],
  ['amoled', 'AMOLED black', true, '#000000', ['#000000', '#4d8bff', '#9b6bff']],
  ['midnight', 'Midnight blue', true, '#0b1426', ['#0b1426', '#4cc9f0', '#4361ee']],
  ['emerald', 'Emerald night', true, '#07150f', ['#07150f', '#34d399', '#10b981']],
  ['dracula', 'Dracula', true, '#1e1f29', ['#1e1f29', '#ff79c6', '#bd93f9']],
  ['mocha', 'Mocha', true, '#1c1714', ['#1c1714', '#e0a458', '#c97b4a']],
  // 2.7.9: light fintech mint (charcoal top, mint-to-teal cards) and dark navy with green accent + orange chips
  ['mint', 'Mint', false, '#1f2229', ['#f5f7f8', '#3ee0a1', '#16b8a6']],
  ['navy', 'Midnight', false, '#f3f4f8', ['#f3f4f8', '#13223a', '#1fb07a']],
  // 2.8.0: Atom (fintech kit: charcoal header band, white rounded cards, mint-to-teal accents, Poppins) and
  // Gadget (shop kit: deep navy panels, white cards, green buttons, orange / purple icon chips, pill inputs, Montserrat)
  ['atom', 'Atom', false, '#1c1d21', ['#f2f4f5', '#2fd6a0', '#13b3a4']],
  ['gadget', 'Gadget', false, '#ffffff', ['#f4f5f9', '#0f1f3d', '#1aa37a']],
  // 2.12.0: modern theme kits with distinct typography and navigation patterns
  ['aurora', 'Aurora Glass', true, '#0b1021', ['#0b1021', '#38bdf8', '#a78bfa']],
  ['carbon', 'Carbon Lime', true, '#10130f', ['#10130f', '#a3e635', '#22c55e']],
  ['blossom', 'Blossom', false, '#fff7fa', ['#fff7fa', '#ec4899', '#fb7185']],
  ['cobalt', 'Cobalt Paper', false, '#f5f7ff', ['#f5f7ff', '#2563eb', '#06b6d4']],
  // 2.13.0: Harbor restored (green and blue, rounded cards, bundled Poppins) from the unmerged 2.12.0 Harbor branch
  ['harbor', 'Harbor', false, '#f9fcfa', ['#f4f7f6', '#12665d', '#2856a3']],
  // 2.14.0: seven more kits, each with its own colour, shape, depth and touch feedback (css/themes2.css)
  ['ledger', 'Ledger Paper', false, '#f6f1e7', ['#f6f1e7', '#8c2f1b', '#1d1a16']],
  ['terminal', 'Terminal', true, '#04080a', ['#04080a', '#39ff88', '#ffb000']],
  ['royal', 'Royal Gold', true, '#0b1020', ['#0b1020', '#d4af37', '#f6e27a']],
  ['sakura', 'Sakura Pop', false, '#fff0f6', ['#fff0f6', '#ff6fa5', '#b794f6']],
  ['cyber', 'Cyber Edge', true, '#0a0a12', ['#0a0a12', '#fcee0a', '#00f0ff']],
  ['nordic', 'Nordic Frost', false, '#e5e9f0', ['#eceff4', '#5e81ac', '#88c0d0']],
  ['solar', 'Solar Flare', false, '#fff3d6', ['#fff3d6', '#ff6b00', '#ffb300']],
  // 2.18.0: three more kits (css/kits-2-18.css): warm Indian ivory with Hindi-friendly type, a dark flat "night reading" slate, and an AAA high-contrast theme
  ['saffron', 'Saffron Ivory', false, '#8c2f12', ['#fff8ec', '#b4520a', '#e8870e']],
  ['slate', 'Monsoon Slate', true, '#0b121a', ['#0f1720', '#2dd4bf', '#f59e0b']],
  ['access', 'High Contrast', false, '#000000', ['#ffffff', '#0033cc', '#ffd400']],
  // 3.15: five kits modelled on the user's reference screens (css/kits-3-15.css)
  ['wallet', 'Wallet Night', true, '#2b2f45', ['#2b2f45', '#ff5a1f', '#ff8a3d']],
  ['coral', 'Coral Teal', false, '#ff7a5c', ['#f7f2ef', '#ff7a5c', '#00897b']],
  ['lavsoft', 'Lavender Soft', false, '#e9e8f5', ['#e9e8f5', '#6c2bd9', '#ff4d5e']],
  ['graphite', 'Graphite Neon', true, '#1c1e21', ['#1c1e21', '#2ee6b0', '#ff9a3c']],
  ['mgold', 'Midnight Gold', true, '#1a1d24', ['#1a1d24', '#f2b53a', '#ffd27a']],
  // 3.16: eight light-shadow kits modelled on the user's reference screens (css/kits-3-16.css)
  ['forest', 'Forest Leaf', true, '#2f5d46', ['#2f5d46', '#8a5a3c', '#e8913a']],
  ['vcream', 'Vision Cream', false, '#efe9e2', ['#efe9e2', '#f07f1d', '#0e7a5a']],
  ['neuteal', 'Neu Teal', false, '#e4ebf1', ['#e4ebf1', '#43b4d6', '#1f7fa3']],
  ['pearl', 'Pearl Glow', false, '#e6e8ef', ['#e6e8ef', '#1d2547', '#ffa860']],
  ['lilac', 'Lilac Docs', false, '#dcdcf2', ['#dcdcf2', '#2e2d63', '#7a6bff']],
  ['ocean', 'Ocean Glass', true, '#22406b', ['#22406b', '#a9bde0', '#f6c344']],
  ['sage', 'Sage Productive', false, '#cfd9d7', ['#cfd9d7', '#18535c', '#f6a01a']],
  ['orix', 'Orix', false, '#e9e5df', ['#e9e5df', '#312c51', '#f0c38e']],
  // 4.02: seven kits modelled on the user's reference screens (css/kits-4-02.css): pill buttons with glow, chips, toggles, tabs, icon tiles
  ['mintneu', 'Mint Neu', false, '#e9ecea', ['#e9ecea', '#8ee0c4', '#0f7a5f']],
  ['frostglass', 'Frost Glass', false, '#2c3e56', ['#b9c7d3', '#1f6f7a', '#aea9dc']],
  ['grglow', 'Graphite Glow', true, '#2a2d33', ['#2a2d33', '#3d6bff', '#ff2a3d']],
  ['clay', 'Clay Icons', false, '#eceef1', ['#eceef1', '#2b3240', '#3a56c8']],
  ['neonring', 'Neon Ring', true, '#1e2130', ['#1e2130', '#a78bfa', '#2dd4bf']],
  ['dusk', 'Lavender Dusk', true, '#24253a', ['#2b2d42', '#9dbbff', '#e7e2fd']],
  ['chgold', 'Charcoal Gold', true, '#1f2124', ['#1f2124', '#e2b552', '#2c4a7c']]
];
var FX3D = ['neon3d', 'dialglow', 'lav3d'];
function themeInfo(id) { return THEMES.filter(function (t) { return t[0] === id; })[0] || THEMES[0]; }
// ---------------- layouts (structure, separate from colour themes) ----------------
// classic: side menu + full cards (as before) · compact: dense lists, smaller cards and type ·
// grid: big tile dashboard with quick tiles; primary navigation is selected separately below
var LAYOUTS = [['classic', 'Classic', 'Full-size cards and comfortable spacing'], ['compact', 'Compact', 'Dense lists, smaller cards and text: more on one screen'], ['grid', 'Cards / grid', 'Big tile dashboard with quick-access tiles']];
function layoutInfo(v) { return LAYOUTS.filter(function (l) { return l[0] === v; })[0] || LAYOUTS[0]; }
function layoutName() { return layoutInfo(S && S.settings && S.settings.layout)[0]; }
function isGridLayout() { return layoutName() === 'grid'; }
// 2.13.0: eight styles like the reference sheet (grid menu, side menu, tab bar, FAB menu, bottom sheet,
// three dots, rectangular side rail, rudder). Phones / tablets only: a wide window always shows the sidebar.
var MENU_LAYOUTS = [
  ['side', 'Side menu', 'Drawer that slides in from the left'],
  ['grid', 'Grid menu', 'Drawer with big icon tiles'],
  ['tabs', 'Tab bar', 'Key screens in a bottom bar'],
  ['fab', 'FAB menu', 'A floating button opens the menu'],
  ['sheet', 'Bottom sheet', 'Menu slides up from the bottom'],
  ['overflow', 'Three dots', 'Menu under ⋮ at the top'],
  ['rail', 'Side rail', 'Slim rectangular icon rail, always on'],
  ['rudder', 'Rudder', 'Centre button with screens either side']
];
function menuLayoutInfo(v) { return MENU_LAYOUTS.filter(function (x) { return x[0] === v; })[0] || MENU_LAYOUTS[0]; }
function menuLayout() {
  var saved = S && S.settings && S.settings.menuLayout;
  return menuLayoutInfo(saved || (layoutName() === 'grid' ? 'tabs' : 'side'))[0];
}
function applyMenuLayout() {
  var style = menuLayout();
  MENU_LAYOUTS.forEach(function (x) { document.body.classList.toggle('nav-style-' + x[0], style === x[0]); });
  closeDrawer();
  setDrawerMenuMode(style === 'grid');
  var bn = $('#bottomNav'); if (bn) bn.hidden = style !== 'tabs';
  var navFab = $('#navFab'); if (navFab) navFab.hidden = style !== 'fab';
  var rail = $('#navRail'); if (rail) { rail.hidden = style !== 'rail'; if (style === 'rail' && !rail.innerHTML) rail.innerHTML = navigationRoutes().map(function (r) { return '<button type="button" data-navroute="' + esc(r.tab) + '" title="' + esc(r.label) + '">' + r.icon + '<span>' + esc(railLabel(r)) + '</span></button>'; }).join(''); }
  var rud = $('#navRudder'); if (rud) rud.hidden = style !== 'rudder';
  closeNavFabMenu();
  closeOverflowMenu(false);
  syncBottomNav();
}
function applyLayout() {
  var b = document.body, cur = layoutName();
  LAYOUTS.forEach(function (l) { b.classList.toggle('layout-' + l[0], l[0] === cur); });
  applyMenuLayout();
  writeUiHint();
  if (isWide()) closeDrawer();
  syncBottomNav();
  setTimeout(measureBottomNav, 60);
}
function syncBottomNav() {
  $$('#bottomNav [data-bn], #navRudder [data-rd], #navRail [data-navroute]').forEach(function (b) { var on = (b.getAttribute('data-bn') || b.getAttribute('data-rd') || b.getAttribute('data-navroute')) === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}
var RAIL_SHORT = { dashboard: 'Home', fundamentals: 'Fundamentals', mfs: 'Funds', fds: 'FDs', sgbs: 'SGBs', bonds: 'Bonds', holdings: 'Holdings', analysis: 'Sectors', family: 'Family', docs: 'Docs', downloads: 'Export', import: 'Import', apikeys: 'API keys' };
function railLabel(r) { return RAIL_SHORT[r.tab] || r.label; }
var QUICK_TILES = [['market', '📡', 'Live market'], ['stocks', '📈', 'Stocks'], ['fundamentals', '🏛️', 'Fundamental & stock analysis'], ['mfs', '🧺', 'Mutual funds'], ['fds', '🏦', 'FDs'], ['sgbs', '🪙', 'SGBs'], ['bonds', '📜', 'Bonds'], ['holdings', '🗂️', 'All holdings'], ['reports', '📊', 'Reports'], ['signals', '📐', 'Signals'], ['analysis', '🧭', 'Analysis'], ['family', '👪', 'Family'], ['profiles', '🪪', 'Profiles'], ['docs', '📁', 'Documents'], ['downloads', '⬇️', 'Downloads'], ['reminders', '⏰', 'Reminders'], ['news', '📰', 'News'], ['import', '📥', 'Import'], ['apikeys', '🔑', 'API keys'], ['settings', '⚙️', 'Settings']];
function quickTilesHtml() {
  return '<div class="qtiles span2">' + QUICK_TILES.filter(function (q) { return debtTabShown(q[0]); }).map(function (q) { return '<button type="button" class="qtile" data-qt="' + q[0] + '"><span class="qi">' + q[1] + '</span><span>' + esc(q[2]) + '</span></button>'; }).join('') + '</div>';
}
// ---------------- bull & bear cover start-up splash (2.14.4) (markup in index.html so it paints before the app loads) ----------------
function hideSplash(now, done) {
  var sp = $('#splash');
  if (done) hideSplash._done = done;
  if (!sp) { if (hideSplash._done) { hideSplash._done(); hideSplash._done = null; } return; }
  if (sp.classList.contains('out')) {
    var alreadyDone = hideSplash._done; hideSplash._done = null;
    if (alreadyDone) alreadyDone();
    return;
  }
  var t0 = window.__splashT0 || Date.now(), wait = now ? 0 : Math.max(0, 7000 - (Date.now() - t0));
  clearTimeout(hideSplash._t);
  hideSplash._t = setTimeout(function () {
    sp.classList.add('out'); updateThemeColor();
    setTimeout(function () {
      if (sp.parentNode) sp.parentNode.removeChild(sp);
      var after = hideSplash._done; hideSplash._done = null;
      if (after) after();
    }, 450);
  }, wait);
}
function updateThemeColor() {
  var th = themeInfo(S.settings.theme || 'auto');
  var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var dark = th[2] === null ? sysDark : th[2];
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.setAttribute('content', th[3] || (dark ? '#0d1017' : '#f4f6fb'));
}
function menuColorMode() {
  var mode = S && S.settings && S.settings.menuColor;
  return mode === 'dark' || mode === 'light' || mode === 'custom' ? mode : 'default';
}
function menuIconColorMode() {
  var mode = S && S.settings && S.settings.menuIconColor;
  return mode === 'theme' || mode === 'colorful' ? mode : 'default';
}
function menuCustomColor() {
  var color = S && S.settings && S.settings.menuCustomColor;
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#2b3040';
}
function applyMenuColor() {
  var d = document.documentElement, mode = menuColorMode();
  d.classList.toggle('menu-dark', mode === 'dark');
  d.classList.toggle('menu-light', mode === 'light');
  d.classList.toggle('menu-custom', mode === 'custom');
  d.setAttribute('data-menu-icons', menuIconColorMode());
  ['--menu-bg', '--menu-card', '--menu-text', '--menu-muted', '--menu-line'].forEach(function (name) { d.style.removeProperty(name); });
  if (mode === 'custom') {
    var hex = menuCustomColor(), r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    var light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
    d.style.setProperty('--menu-bg', hex);
    d.style.setProperty('--menu-card', 'color-mix(in srgb, var(--menu-bg) 90%, var(--menu-text))');
    d.style.setProperty('--menu-text', light ? '#202633' : '#eef2f8');
    d.style.setProperty('--menu-muted', light ? '#606a78' : '#a4aec1');
    d.style.setProperty('--menu-line', light ? 'rgba(20,30,45,.16)' : 'rgba(255,255,255,.16)');
  }
}
function applyAppName() {
  if (!window.AppName || !S) return;
  var n = AppName.get(S.settings);
  APP_NAME = n.name; APP_FAMILY = n.sub;
  var t = $('#tbTitle'); if (t && tab === 'dashboard') t.textContent = APP_NAME;
  var ts = $('#tbSub'); if (ts) ts.textContent = APP_FAMILY;
  var sb = $('.side-brand b'); if (sb) sb.textContent = APP_NAME;
  var ss = $('.side-brand .sb-sub'); if (ss) ss.textContent = APP_FAMILY;
  var hn = $('#mktHero .mh-gold'); if (hn) hn.textContent = APP_NAME;
  var hs = $('#mktHero .mh-sub'); if (hs) hs.textContent = APP_FAMILY;
  if (tab === 'dashboard') document.title = APP_NAME + ' · ' + APP_FAMILY;
}
function applyTheme() {
  applyAppName();
  applyDataStyle();
  var th = S.settings.theme || 'auto', ti = themeInfo(th);
  var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var dark = ti[2] === null ? sysDark : ti[2];
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.setAttribute('data-theme', ti[2] === null ? (dark ? 'dark' : 'light') : ti[0]);
  document.documentElement.classList.toggle('fx3d', FX3D.indexOf(ti[0]) >= 0);
  applyMenuColor();
  refreshNavThemeControls();
  if (document.body) THEMES.forEach(function (t) { document.body.classList.toggle('theme-' + t[0], t[0] === ti[0]); });
  if (Bridge && Bridge.setStatusBar) try { Bridge.setStatusBar(dark); } catch (e) { }
  var splash = $('#splash');
  if (!splash || splash.classList.contains('out')) updateThemeColor();
  applyAppearance();
  applyPrivacy();
  writeUiHint();
  setTimeout(measureBottomNav, 60); // icon tiles make the bottom bar taller in some themes
}
// 2.18.0: privacy mode. An eye in the top bar blurs every amount (css/kits-2-18.css, body.amt-hide); press and hold an
// amount to peek. settings.hideAmt = on now, settings.hideAmtOpen = start hidden every time the app opens.
function applyPrivacy() {
  if (!S || !document.body) return;
  var on = !!S.settings.hideAmt, eye = $('#btnEye');
  document.body.classList.toggle('amt-hide', on);
  if (!eye) {
    eye = document.createElement('button'); eye.type = 'button'; eye.id = 'btnEye'; eye.className = 'icon-btn';
    eye.onclick = function () { S.settings.hideAmt = !S.settings.hideAmt; save(); applyPrivacy(); toast(S.settings.hideAmt ? 'Amounts hidden' : 'Amounts shown'); };
    var right = $('.tb-right'); if (right) right.insertBefore(eye, right.firstChild);
  }
  eye.textContent = on ? '🙈' : '👁';
  eye.setAttribute('aria-pressed', String(on)); eye.setAttribute('aria-label', on ? 'Show amounts' : 'Hide amounts'); eye.title = on ? 'Show amounts' : 'Hide amounts';
}
// 2.13.0: Settings > Theme extras (font, background pattern, card style, corners, side-menu tone, desktop sidebar).
// Pure attribute / CSS-variable changes on <html>: no re-render, so switching is instant.
function applyAppearance() {
  if (!S || !window.ThemeOpts) return;
  var a = ThemeOpts.appearance(S.settings), d = document.documentElement;
  if (a.font) d.style.setProperty('--font', a.font); else d.style.removeProperty('--font');
  d.setAttribute('data-pattern', a.pattern);
  d.setAttribute('data-cstyle', a.cardStyle);
  d.setAttribute('data-corners', a.corners);
  if (a.sideTone) d.setAttribute('data-side', a.sideTone); else d.removeAttribute('data-side');
  d.classList.toggle('side-rail', a.sidebar === 'rail');
  d.classList.toggle('carved-title', a.carved === 'on'); // 3.16: opt-in carved app name (css/kits-3-16.css)
}
// what the inline script in index.html applies before the app loads (no flash of the wrong theme / font)
function writeUiHint() {
  if (!S) return;
  var d = document.documentElement, a = window.ThemeOpts ? ThemeOpts.appearance(S.settings) : {};
  try { localStorage.setItem('fp_ui_hint', JSON.stringify({ appName: APP_NAME, appSub: APP_FAMILY, appCover: (S.settings && S.settings.appCover) || '', dark: d.classList.contains('dark'), theme: d.getAttribute('data-theme') || '', layout: layoutName(), font: a.font || '', pattern: a.pattern || '', cstyle: a.cardStyle || '', corners: a.corners || '', side: a.sideTone || '', rail: a.sidebar === 'rail', carved: a.carved === 'on', menuColor: menuColorMode(), menuCustomColor: menuColorMode() === 'custom' ? menuCustomColor() : '', menuIconColor: menuIconColorMode(), menuDark: menuColorMode() === 'dark' })); } catch (e) { }
}
// 2.13.0: appearance taps are saved on this device only, coalesced (one write for a burst of taps). They do not
// mark the portfolio as changed, so no encrypted Google Drive upload of the whole portfolio runs per tap; the
// choice still travels with the next real data sync.
var uiSaveT = 0;
function saveUi() {
  clearTimeout(uiSaveT);
  uiSaveT = setTimeout(flushUi, 400);
}
function flushUi() {
  if (!uiSaveT) return; clearTimeout(uiSaveT); uiSaveT = 0;
  try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: device storage is full'); }
}
function ctx() { return { quotes: CACHE.quotes, navs: CACHE.navs }; }
function member(id) { return S.members.filter(function (m) { return m.id === id; })[0]; }
function memberColor(id, i) { var m = member(id); return (m && m.color) || Charts.PALETTE[(i || 0) % Charts.PALETTE.length]; }
function initials(n) { return String(n || '?').split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
var CLASS_COLOR = { stock: '#3d6bff', mf: '#00b894', fd: '#fdcb6e', ppf: '#e17055', epf: '#a685ff', nps: '#00cec9', gold: '#f1c40f', sgb: '#d4a017', bond: '#636e72', realestate: '#fd79a8', crypto: '#ff9f43', other: '#95a5a6' };
var CLASS_ICON = { stock: '📈', mf: '🧺', fd: '🏦', ppf: '🛡️', epf: '🏢', nps: '👴', gold: '🪙', sgb: '🪙', bond: '📜', realestate: '🏠', crypto: '₿', other: '💼' };

function updateHeader() {
  var titles = { dashboard: APP_NAME, stocks: 'Stocks', fundamentals: 'Fundamental & stock analysis', mfs: 'Mutual funds', fds: 'Fixed deposits', sgbs: 'Sovereign Gold Bonds', bonds: 'Bonds', holdings: 'Holdings', reports: 'Reports', signals: 'Signals', news: 'News', import: 'Import', settings: 'Settings', family: 'Family', analysis: 'Analysis', profiles: 'Profiles', docs: 'Documents', apikeys: 'API keys & live data', themes: 'Theme', market: 'Live market', downloads: 'Downloads', reminders: 'Reminders' };
  $('#tbTitle').textContent = titles[tab] || APP_NAME;
  var tbs = $('#tbSub'); if (tbs) tbs.hidden = tab !== 'dashboard';
  document.body.classList.toggle('on-home', tab === 'dashboard');
  document.title = tab !== 'dashboard' && titles[tab] ? titles[tab] + ' · ' + APP_NAME : APP_NAME + ' · ' + APP_FAMILY;
  $('#memberChipLabel').textContent = (personFilter ? '👤 ' : (memberFilter ? '📁 ' : '')) + scopeName() + (clsApplies() ? ' · ' + viewClsLabel(clsFilter) : '');
  $('#memberChip').style.display = (tab === 'dashboard' || tab === 'holdings' || tab === 'stocks' || tab === 'mfs' || tab === 'fds' || tab === 'sgbs' || tab === 'bonds' || tab === 'reports' || tab === 'signals' || tab === 'news' || tab === 'analysis') ? '' : 'none';
  var open = C.isMarketOpen();
  var ms = $('#mktStatus'); ms.textContent = open ? '● Market open' : 'Market closed'; ms.classList.toggle('open', open);
}

var renderSummaryMemo = null;
function summarizeForRender(opts) {
  var options = opts || {};
  if (!renderSummaryMemo) return C.summarize(S, ctx(), options);
  var key = JSON.stringify([
    options.memberId || '',
    options.memberIds ? options.memberIds.slice().sort() : null,
    options.cls || '',
    !!options.includeClosed,
    options.asOf || null
  ]);
  if (!Object.prototype.hasOwnProperty.call(renderSummaryMemo, key)) renderSummaryMemo[key] = C.summarize(S, ctx(), options);
  return renderSummaryMemo[key];
}
function render(keepScroll) {
  var previousSummaryMemo = renderSummaryMemo;
  renderSummaryMemo = {};
  try { renderContent(keepScroll); }
  finally { renderSummaryMemo = previousSummaryMemo; }
}
// 2.19.2: today's profit / loss on every screen (the dashboard already shows it in its hero)
function todayStrip(main) {
  var old = $('#todayStrip'); if (old) old.remove();
  if (tab === 'dashboard' || !S.holdings || !S.holdings.length) return;
  var t; try { t = C.summarize(S, ctx(), scopeOpts()); } catch (e) { return; }
  if (!t || !t.rows || !t.rows.length) return;
  var d = +t.dayChange || 0, c = cls(d);
  var el = document.createElement('div'); el.id = 'todayStrip'; el.className = 'today-strip';
  el.innerHTML = '<span>' + esc(dayWord()) + (isScoped() ? ' · ' + esc(scopeName()) : '') + '</span><b class="' + c + '">' + sgn(d, function (v) { return C.fmtINR(v, 0); }) + ' <small>' + C.fmtPct(t.dayChangePct) + '</small></b><span class="muted">Total ' + sgn(t.pnl, C.fmtShort) + '</span>';
  el.onclick = function () { setTab('dashboard'); };
  main.insertBefore(el, main.firstChild);
}
function renderContent(keepScroll) {
  if (mfReclassify()) save();
  updateHeader();
  var y = window.scrollY;
  var main = $('#main');
  var lzg = lazyGroupOf(tab); if (lzg && !needReady(lzg)) lazyScreen(main, lzg); /* 3.13: a screen whose code is not loaded yet shows Loading… and renders when it arrives */ else if (tab === 'dashboard') renderDashboard(main);
  else if (tab === 'holdings') renderHoldings(main);
  else if (tab === 'stocks') renderStocks(main);
  else if (tab === 'fundamentals') renderFundamentalAnalysis(main);
  else if (tab === 'mfs') renderMfs(main);
  else if (tab === 'fds') renderFds(main);
  else if (tab === 'sgbs') renderDebt(main, 'sgb');
  else if (tab === 'bonds') renderDebt(main, 'bond');
  else if (tab === 'reports') renderReports(main);
  else if (tab === 'signals') renderSignals(main);
  else if (tab === 'news') renderNews(main);
  else if (tab === 'import') renderImport(main);
  else if (tab === 'family') renderFamily(main);
  else if (tab === 'analysis') renderAnalysis(main);
  else if (tab === 'profiles') renderProfiles(main);
  else if (tab === 'docs') renderDocs(main);
  else if (tab === 'apikeys') renderApiKeys(main);
  else if (tab === 'themes') renderThemesTab(main);
  else if (tab === 'market') { if (window.Market) window.Market.renderTab(main); else { main.innerHTML = '<div class="card"><div class="muted">Loading live market…</div></div>'; need('market').then(function () { window.Market.init(window.DP); if (tab === 'market') render(true); }, function (e) { main.innerHTML = '<div class="card loss">Live market could not load: ' + esc(e.message) + '</div>'; }); } }
  else if (tab === 'downloads') renderDownloads(main);
  else if (tab === 'reminders') renderReminders(main);
  else renderSettings(main);
  todayStrip(main);
  syncFab();
  syncDebtNav();
  debtMigNotice();
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  var top = sheetStack[sheetStack.length - 1];
  if (top && top.refresh) top.refresh();
  syncBackGuard();
}

var tabHist = [];
function setTab(t, fromBack) {
  if (t === 'stockanalysis') { t = 'fundamentals'; fundamentalSection = 'stock'; }
  else if (t === 'candles') { t = 'fundamentals'; fundamentalSection = 'candles'; }
  if (!fromBack && t !== tab) { tabHist.push(tab); if (tabHist.length > 30) tabHist.shift(); }
  if (t === 'dashboard') tabHist = [];
  tab = t;
  try { sessionStorage.setItem('b2_tab', t); } catch (e) { } // 2.19.7: a reload comes back to this screen
  $$('#tabbar button').forEach(function (b) { var on = b.getAttribute('data-tab') === t; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  var main = $('#main'); main.classList.remove('fade-in'); void main.offsetWidth; main.classList.add('fade-in');
  syncBottomNav();
  render();
  if (S.settings.sidePanel) renderSidePanel();
  if ($('#drawerRp') && S.settings.drawerRpOpen) renderDrawerReports();
}

// ---------------- shared UI helpers (tables, bars, treemap, heat) ----------------
var A = window.Analytics;
function isWide() { return !!(window.matchMedia && window.matchMedia('(min-width: 1000px)').matches); }
function isDark() { return document.documentElement.classList.contains('dark'); }
function applyDataStyle() { document.documentElement.setAttribute('data-style', S && S.settings.dataStyle === 'column' ? 'column' : 'heat'); }
function heatBg(pct, cap) {
  if (dataStyle() === 'column') return '';
  if (pct === null || pct === undefined || isNaN(pct) || !pct) return '';
  var a = Math.min(1, Math.abs(pct) / (cap || 5)); a = 0.08 + a * 0.32;
  return 'background:' + (pct > 0 ? 'rgba(16,163,94,' : 'rgba(224,56,74,') + a.toFixed(2) + ')';
}
// 2.7.9: folder / person rows tinted by overall return (heat style only): green gain, red loss, min alpha .10, full at ~100%
function retTint(pct) {
  if (dataStyle() !== 'heat' || pct === null || pct === undefined || !isFinite(pct) || !pct) return '';
  var a = 0.10 + Math.min(1, Math.abs(pct) / 100) * 0.30;
  return ' style="background:' + (pct > 0 ? 'rgba(16,163,94,' : 'rgba(224,56,74,') + a.toFixed(2) + ')"';
}
function tintCls(pct) { return dataStyle() === 'heat' && isFinite(pct) && pct ? ' ret-tint' : ''; }
function fmtPctCell(v, cap) { return '<td class="num" style="' + heatBg(v, cap) + '"><span class="' + cls(v) + '">' + C.fmtPct(v) + '</span></td>'; }
// 3.14: Today column: today's ₹ move per share / unit on top, % change under it (the Day P&L column next to it has the total)
function dayPctCell(v, chg, nav) { return '<td class="num" style="' + heatBg(v, 5) + '">' + (isFinite(chg) ? '<small class="d-u">' + unitMoveHtml(chg, nav) + '</small>' : '') + '<span class="' + cls(v) + '">' + C.fmtPct(v) + '</span></td>'; }
function money(v) { return C.fmtINR(v, 0); }
function moneyS(v) { return sgn(v, function (x) { return C.fmtINR(x, 0); }); }
function istDayKey(ms) { return new Date((ms || Date.now()) + 5.5 * 3600000).toISOString().slice(0, 10); }
function fmtDay(ms) { return ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—'; }
function fmtTime(ms) { return ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—'; }
function memberDot(id) { var m = member(id); return '<i class="dot" style="background:' + esc((m && m.color) || '#999') + '"></i>'; }
function priceTag(src) { if (src === 'manual') return ' <span class="badge" title="No market price: value per share set by you">YOUR VALUE</span>'; if (src === 'file') return ' <span class="badge" title="Price from the imported statement">STATEMENT PRICE</span>'; return src === 'cost' ? ' <span class="badge warn" title="No price loaded: valued at cost">AT COST</span>' : (src === 'stale' ? ' <span class="badge" title="Latest refresh failed: last known price">LAST KNOWN</span>' : ''); }

// Sortable table. cols: [{k, label, v(item) -> sort value, td(item) -> '<td>..</td>', hideSm}]
var TSORT = {};
function tableHtml(id, cols, items, opts) {
  opts = opts || {};
  var st = TSORT[id] || (TSORT[id] = { k: opts.sort || cols[0].k, dir: opts.dir || 'desc' });
  var col = cols.filter(function (c) { return c.k === st.k; })[0] || cols[0];
  var list = items.slice();
  if (col.v) list.sort(function (a, b) {
    var x = col.v(a), y = col.v(b);
    var xn = x === null || x === undefined || (typeof x === 'number' && isNaN(x)), yn = y === null || y === undefined || (typeof y === 'number' && isNaN(y));
    if (xn && yn) return 0; if (xn) return 1; if (yn) return -1;
    if (typeof x === 'string') return st.dir === 'asc' ? x.localeCompare(y) : y.localeCompare(x);
    return st.dir === 'asc' ? x - y : y - x;
  });
  if (opts.limit) list = list.slice(0, opts.limit);
  var sortable = cols.filter(function (c) { return c.v; });
  var h = sortable.length > 1 ? '<div class="tbl-sort"><button type="button" class="chip" data-tsort="' + esc(id) + '">⇅ ' + stripTags(col.label) + (st.dir === 'asc' ? ' ↑' : ' ↓') + '</button></div>' : '';
  h += '<div class="tbl-wrap cardwrap"><table class="tbl cardify" data-tbl="' + esc(id) + '"><thead><tr>';
  cols.forEach(function (c) { h += '<th class="' + (c.num ? 'num ' : '') + (c.hideSm ? 'hide-sm ' : '') + (c.v ? 'sortable' : '') + (st.k === c.k ? ' on' : '') + '"' + (c.v ? ' data-sort="' + c.k + '"' : '') + '>' + c.label + (st.k === c.k ? (st.dir === 'asc' ? ' ▲' : ' ▼') : '') + '</th>'; });
  h += '</tr></thead><tbody>';
  if (!list.length) h += '<tr><td colspan="' + cols.length + '" class="muted" style="text-align:center;padding:18px">' + esc(opts.empty || 'Nothing to show') + '</td></tr>';
  list.forEach(function (it) {
    var attr = opts.rowAttr ? opts.rowAttr(it) : '';
    h += '<tr' + attr + '>' + cols.map(function (c) { var td = c.td(it).replace(/^<td/, '<td data-label="' + esc(stripTags(c.label)) + '"'); return c.hideSm ? td.replace(/^<td( class=")?/, function (m0, q) { return q ? '<td class="hide-sm ' : '<td class="hide-sm"'; }) : td; }).join('') + '</tr>';
  });
  if (opts.foot) { var fi = 0; h += '<tr class="tfoot">' + opts.foot.replace(/<td/g, function () { var c = cols[fi++]; return c ? '<td data-label="' + esc(stripTags(c.label)) + '"' : '<td'; }) + '</tr>'; }
  return h + '</tbody></table></div>';
}
function stripTags(s) { var d = document.createElement('div'); d.innerHTML = String(s); return d.textContent; }
function bindTables(el, rerender) {
  $$('[data-tsort]', el).forEach(function (b) {
    b.onclick = function () {
      var id = b.getAttribute('data-tsort'), st = TSORT[id], tbl = $('table[data-tbl="' + id + '"]', el); if (!tbl) return;
      var opts = $$('th[data-sort]', tbl).map(function (th) { var k = th.getAttribute('data-sort'); return { label: th.textContent.replace(/ [▲▼]$/, '') + (st.k === k ? (st.dir === 'asc' ? '  ↑ (tap to flip)' : '  ↓ (tap to flip)') : ''), value: k, on: st.k === k }; });
      picker('Sort by', opts, function (k) { if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.k = k; st.dir = 'desc'; } rerender(); });
    };
  });
  $$('th[data-sort]', el).forEach(function (th) {
    th.onclick = function () {
      var id = th.closest('table').getAttribute('data-tbl'), k = th.getAttribute('data-sort'), st = TSORT[id];
      if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.k = k; st.dir = 'desc'; }
      rerender();
    };
  });
  $$('tr[data-sym]', el).forEach(function (tr) { tr.onclick = function () { openStockBySym(tr.getAttribute('data-sym')); }; });
  $$('tr[data-pf]', el).forEach(function (tr) { tr.onclick = function () { openPortfolioReport(tr.getAttribute('data-pf')); }; });
  $$('tr[data-id]', el).forEach(function (tr) { tr.onclick = function () { openHolding(tr.getAttribute('data-id')); }; });
}
function openStockBySym(ys) {
  var h = S.holdings.filter(function (x) { return x.type === 'stock' && C.yahooSymbol(x.symbol, x.exchange) === ys && inScope(x.memberId); })[0] ||
    S.holdings.filter(function (x) { return x.type === 'stock' && C.yahooSymbol(x.symbol, x.exchange) === ys; })[0];
  if (h) openStockSheet(h.id);
}
function stockNameTd(a) {
  var nm = a.name && a.name !== a.label ? a.name : '', code = a.isin && C.isCodeLike(a.symbol) ? a.isin : (C.isCodeLike(a.symbol) ? C.cleanSymbol(a.symbol) : '');
  return '<td class="nm"><b>' + esc(a.label || a.symbol) + '</b>' + priceTag(a.priceSource) + '<small>' + esc([nm, code].filter(Boolean).join(' · ')) + (a.memberIds && a.memberIds.length && !memberFilter ? ' · ' + a.memberIds.map(memberDot).join('') : '') + '</small></td>';
}
// 3.14: today's move per share / unit in ₹ (LTP or NAV minus the previous close). NaN when the day move is unknown
// (no current quote, no real previous close, implausible move), so it shows nothing rather than ₹0.
function unitMove(price, prev, known) { return known && price > 0 && prev > 0 ? price - prev : NaN; }
function unitMoveRound(d, nav) { var dec = nav && Math.abs(d) < 1 ? 4 : 2, f = Math.pow(10, dec), v = Math.round(d * f) / f; return { v: v === 0 ? 0 : v, dec: dec }; }
function fmtUnitMove(d, nav) {
  if (!isFinite(d)) return '—';
  var u = unitMoveRound(d, nav);
  return (u.v > 0 ? '+' : '') + C.fmtINR(u.v, u.dec);
}
function unitMoveHtml(d, nav, wrap) {
  if (!isFinite(d)) return '';
  var t = fmtUnitMove(d, nav);
  return '<span class="umv ' + cls(unitMoveRound(d, nav).v) + '">' + (wrap ? '(' + t + ')' : t) + '</span>';
}
function barsHtml(items, fmt) {
  var max = Math.max.apply(null, items.map(function (i) { return Math.abs(i.value); }).concat([1]));
  return '<div class="bars">' + items.map(function (i) {
    return '<div class="bar-row"' + (i.attr || '') + '><div class="bar-lbl" title="' + esc(i.label) + '">' + (i.dot || '') + esc(i.label) + '</div><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(1, Math.abs(i.value) / max * 100).toFixed(1) + '%;background:' + esc(i.color || 'var(--accent)') + '"></div></div><div class="bar-v">' + (fmt || C.fmtShort)(i.value) + ('inv' in i ? '<small class="bar-inv">Inv ' + (i.inv > 0 ? C.fmtShort(i.inv) : '—') + (i.sub ? ' · ' + i.sub : '') + '</small>' : (i.sub ? '<small>' + i.sub + '</small>' : '')) + '</div></div>';
  }).join('') + '</div>';
}
// Treemap: tile size = value, colour = % change (today's by default; cap = % for full colour).
// items: {ys (stock) | hid (holding) | pid (person), label, value, pct, chg (3.14: today's ₹ move per share / unit, optional)}
function drawTreemap(box, items, cap) {
  if (!box) return;
  var tkey = box.id || '';
  if (dataStyle(tkey ? 'tm:' + tkey : '') === 'column') return drawColumns(box, items, cap);
  box.classList.remove('as-cols');
  var W = box.clientWidth || 320, big = box.classList.contains('big'), H = Math.max(big ? 320 : 220, Math.min(big ? 640 : 460, Math.round(W * (big ? 0.6 : 0.55))));
  if (box.classList.contains('fam-tm')) H = Math.max(140, Math.min(240, Math.round(W * 0.32)));
  box.style.height = H + 'px';
  var rects = A.squarify(items, W, H), dark = isDark();
  box.innerHTML = rects.map(function (r) {
    var it = r.item, big = r.w > 64 && r.h > 34;
    var key = it.pid ? ' data-tpid="' + esc(it.pid) + '"' : (it.hid ? ' data-thid="' + esc(it.hid) + '"' : ' data-sym="' + esc(it.ys) + '"');
    return '<div class="tm-cell"' + key + ' title="' + esc(it.label + ' ' + C.fmtPct(it.pct) + ' · ' + C.fmtShort(it.value)) + '" style="left:' + r.x.toFixed(1) + 'px;top:' + r.y.toFixed(1) + 'px;width:' + Math.max(0, r.w - 2).toFixed(1) + 'px;height:' + Math.max(0, r.h - 2).toFixed(1) + 'px;background:' + A.heatColor(it.pct, cap || 4, dark) + '">' +
      (big ? '<b>' + esc(it.label) + '</b><span>' + C.fmtPct(it.pct) + '</span>' + (isFinite(it.chg) && r.h > 50 && r.w > 70 ? '<span class="tm-chg">' + fmtUnitMove(it.chg, it.ltpKind === 'NAV') + '</span>' : '') : (r.w > 34 && r.h > 16 ? '<b class="s">' + esc(it.label) + '</b>' : '')) + '</div>';
  }).join('');
  $$('.tm-cell', box).forEach(function (c) { c.onclick = function () { var pid = c.getAttribute('data-tpid'), hid = c.getAttribute('data-thid'); if (pid) setScope('person', pid); else if (hid) openHolding(hid); else openStockBySym(c.getAttribute('data-sym')); }; });
  if (tkey && rects.length) {
    var fb = document.createElement('button'); fb.type = 'button'; fb.className = 'tm-flip'; fb.title = 'Show as columns here'; fb.textContent = '📊';
    fb.onclick = function (e) { e.stopPropagation(); styleOverride['tm:' + tkey] = 'column'; drawTreemap(box, items, cap); };
    box.appendChild(fb);
  }
}
// 2.7 Column style: the same items as sorted bar columns (length = % change, label + value), tap opens the same thing.
function drawColumns(box, items, cap) {
  var list = items.filter(function (it) { return it && it.value > 0; }).slice().sort(function (a, b) { return (isFinite(b.pct) ? b.pct : -1e9) - (isFinite(a.pct) ? a.pct : -1e9); });
  var max = list.reduce(function (m, it) { return isFinite(it.pct) ? Math.max(m, Math.abs(it.pct)) : m; }, 0) || (cap || 4);
  box.classList.add('as-cols'); box.style.height = 'auto';
  var tkey = box.id ? 'tm:' + box.id : '';
  box.innerHTML = '<div class="cols-head"><span>' + list.length + ' · sorted by % change</span>' + (tkey ? '<button type="button" class="cols-flip" title="Show as heatmap here">🔥 Heat</button>' : '') + '</div><div class="cols-list">' + list.map(function (it) {
    var key = it.pid ? ' data-tpid="' + esc(it.pid) + '"' : (it.hid ? ' data-thid="' + esc(it.hid) + '"' : ' data-sym="' + esc(it.ys) + '"');
    var p = isFinite(it.pct) ? it.pct : 0, w = Math.min(100, Math.abs(p) / max * 100);
    var bar = '<span class="cr-bar"><i class="' + (p >= 0 ? 'up' : 'dn') + '" style="width:' + Math.max(2, w).toFixed(1) + '%"></i></span>', pv = '<b class="cr-v ' + cls(p) + '">' + (isFinite(it.pct) ? C.fmtPct(it.pct) : '—') + '</b>';
    if ('amt' in it) {
      // 3.12 / 3.14: left = name, holding value, LTP (NAV for funds); right = 3 stacked rows: today's ₹ move per share / unit
      // (Today mode only), % change, total ₹ change for the holding (overall ₹ P&L in Overall mode)
      var lt = it.ltpKind && isFinite(it.ltp) ? '<small class="cr-ltp">' + it.ltpKind + ' ' + (it.ltpKind === 'NAV' ? '₹' + C.fmtNum(it.ltp, it.ltp < 100 ? 4 : 2) : C.fmtINR(it.ltp)) + '</small>' : '';
      var u = it.day ? '<span class="cr-u ' + (isFinite(it.chg) ? cls(unitMoveRound(it.chg, it.ltpKind === 'NAV').v) : 'muted') + '">' + fmtUnitMove(it.chg, it.ltpKind === 'NAV') + '</span>' : '';
      var a = '<span class="cr-a ' + (isFinite(it.amt) ? cls(it.amt) : 'muted') + '"' + (isFinite(it.amt) ? ' data-amt' : '') + '>' + (isFinite(it.amt) ? moneyS(it.amt) : '—') + '</span>';
      return '<div class="col-row cr2 tm-cell"' + key + '><span class="cr-l">' + esc(it.label) + '<small data-amt>' + C.fmtShort(it.value) + '</small>' + lt + '</span>' + bar + '<span class="cr-r">' + u + pv + a + '</span></div>';
    }
    return '<div class="col-row tm-cell"' + key + '><span class="cr-l">' + esc(it.label) + '<small data-amt>' + C.fmtShort(it.value) + '</small></span>' + bar + pv + '</div>';
  }).join('') + '</div>';
  $$('.tm-cell', box).forEach(function (c) { c.onclick = function () { var pid = c.getAttribute('data-tpid'), hid = c.getAttribute('data-thid'); if (pid) setScope('person', pid); else if (hid) openHolding(hid); else openStockBySym(c.getAttribute('data-sym')); }; });
  var fl = $('.cols-flip', box); if (fl) fl.onclick = function (e) { e.stopPropagation(); styleOverride[tkey] = 'heat'; box.classList.remove('as-cols'); drawTreemap(box, items, cap); };
}
function treemapItems(rows, n) {
  var agg = A.aggregateStocks(rows, CACHE.quotes, CACHE.stats);
  return agg.filter(function (a) { return a.value > 0; }).sort(function (a, b) { return b.value - a.value; }).slice(0, n || 60)
    .map(function (a) { return { ys: a.ys, label: a.label || a.symbol, value: a.value, pct: a.priceSource === 'cost' ? NaN : a.dayPct, chg: a.priceSource === 'cost' ? NaN : unitMove(a.price, a.prevClose, isFinite(a.dayPct)) }; });
}
function priceStatusHtml(t, compact) {
  var x = '';
  if (quoteProgress) x += '<div class="pstat">⏳ Loading prices ' + quoteProgress.done + ' / ' + quoteProgress.total + '<div class="prog"><i style="width:' + (quoteProgress.total ? quoteProgress.done / quoteProgress.total * 100 : 0).toFixed(0) + '%"></i></div></div>';
  if (t.unpriced) x += '<button class="pstat warn" data-act="unpriced" type="button">⚠️ ' + t.unpriced + ' holding' + (t.unpriced > 1 ? 's' : '') + ' without live price · counted at cost (' + C.fmtShort(t.unpricedValue) + ')</button>';
  if (t.stale) x += '<button class="pstat" data-act="unpriced" type="button">🕘 ' + t.stale + ' at last known price (latest refresh failed)</button>';
  if (EX.running || LIVE.running) x += '<div class="pstat">⚡ Fetching live NSE / BSE prices' + (LIVE.running ? ' with your API keys' : '') + '…</div>';
  else if (window.Secure && Secure.vault.exists() && !Secure.vault.isUnlocked() && S.settings.liveKeysHint !== false) x += '<button class="pstat" data-act="unlockkeys" type="button">🔑 API keys locked: tap to unlock for live prices</button>';
  if (!compact) x += '<div class="pstat muted">' + priceMixText() + (CACHE.lastRefresh ? ' · updated ' + fmtTime(CACHE.lastRefresh) : '') + '</div>';
  return x;
}
function priceMixText() {
  var n = { nse: 0, bse: 0, yahoo: 0 }, seen = {}, keyed = 0;
  S.holdings.forEach(function (h) {
    if (h.type !== 'stock' || !h.symbol) return;
    var ys = C.yahooSymbol(h.symbol, h.exchange); if (seen[ys]) return; seen[ys] = 1;
    var q = CACHE.quotes[ys]; if (q && isFinite(q.price)) { n[q.src === 'nse' || q.src === 'bse' ? q.src : 'yahoo']++; if (q.via && (q.src === 'nse' || q.src === 'bse')) keyed++; }
  });
  var parts = [];
  if (n.nse) parts.push(n.nse + ' NSE live');
  if (n.bse) parts.push(n.bse + ' BSE live');
  if (n.yahoo) parts.push(n.yahoo + ' Yahoo (~15 min delayed)');
  if (keyed) parts.push(keyed + ' via your API keys');
  return 'Prices: ' + (parts.length ? parts.join(' · ') : 'NSE / BSE, fallback Yahoo');
}
function showUnpriced() {
  var t = C.summarize(S, ctx(), scopeOpts());
  var rows = t.rows.filter(function (r) { return r.type === 'stock' && r.m.priceSource !== 'live'; });
  openSheet('Holdings without live price', function (body) {
    var x = '<div class="card"><p class="hint">These are counted in net worth at <b>cost</b> (no price ever loaded) or at their <b>last known price</b> (latest refresh failed). Pull to refresh or tap ⟳ to retry; check the symbol if one never loads.</p>';
    x += tableHtml('unp', [
      { k: 'n', label: 'Holding', v: function (r) { return r.name; }, td: function (r) { return '<td class="nm"><b>' + esc(r.type === 'stock' ? C.stockLabel(r.h) : r.h.symbol) + '</b>' + priceTag(r.m.priceSource) + '<small>' + esc(r.member) + '</small></td>'; } },
      { k: 'v', label: 'Counted at', num: 1, v: function (r) { return r.value; }, td: function (r) { return '<td class="num">' + money(r.value) + '</td>'; } },
      { k: 't', label: 'Price time', v: function (r) { return r.m.priceTime || 0; }, td: function (r) { return '<td>' + (r.m.priceTime ? fmtTime(r.m.priceTime) : '—') + '</td>'; } }
    ], rows, { rowAttr: function (r) { return ' data-id="' + esc(r.id) + '"'; }, empty: 'All holdings have live prices.' });
    body.innerHTML = x + '</div>'; bindTables(body, function () { closeTop(); showUnpriced(); });
  });
}

// 2.14.5: while NSE is closed (evenings, weekends, before 9:15) the day change is the last session's, not today's
function dayWord(lower) { var w = C.isMarketOpen() ? 'Today' : 'Last session'; return lower ? w.toLowerCase() : w; }

// ---------------- advances / declines detail ----------------
// 2.7: global data style (Settings › Appearance): 'heat' = heatmap tiles / coloured % cells, 'column' = bar columns + plain tables.
// A local toggle on a screen overrides it only until the app is reopened (styleOverride, not saved).
var styleOverride = {};
function dataStyle(key) { var o = key && styleOverride[key]; return o || (S.settings.dataStyle === 'column' ? 'column' : 'heat'); }
function breadthView() { return dataStyle('breadth') === 'heat' ? 'heat' : 'table'; }

// ---------------- app updates (web) ----------------
var updateInfo = null; // {version, notes} when a newer build is on the server
function verNewer(a, b) { a = String(a || '0').split('.').map(Number); b = String(b || '0').split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) return true; if ((a[i] || 0) < (b[i] || 0)) return false; } return false; }
function checkForUpdate(manual) {
  if (location.protocol === 'file:') { if (manual) toast('Updates work on the installed web app'); return Promise.resolve(false); }
  if (manual) toast('Checking for updates…');
  return fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (v) {
    try { localStorage.setItem('fp_upd_check', String(Date.now())); } catch (e) { }
    if (v && verNewer(v.version, APP_VERSION)) { updateInfo = v; renderUpdateBadge(); if (manual) openUpdateSheet(); else toast('Update ' + v.version + ' available · Menu › Update'); return true; }
    updateInfo = null; renderUpdateBadge();
    if (manual) toast('You have the latest version (' + APP_VERSION + ')');
    return false;
  }).catch(function () { if (manual) toast('Could not check for updates (offline?)'); return false; });
}
function applyUpdate() {
  toast('Updating…');
  var done = false, finish = function () { if (done) return; done = true; allowUnload = true; location.reload(); };
  var wipe = function () {
    var p = window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('b2-web-') === 0; }).map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
    return p.catch(function () { });
  };
  if (!('serviceWorker' in navigator)) return wipe().then(finish);
  navigator.serviceWorker.addEventListener('controllerchange', finish);
  navigator.serviceWorker.getRegistration().then(function (reg) {
    if (!reg) return wipe().then(finish);
    if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    return reg.update().then(function () {
      var w = reg.installing || reg.waiting;
      if (w) { w.postMessage({ type: 'SKIP_WAITING' }); setTimeout(function () { wipe().then(finish); }, 8000); }
      else wipe().then(finish); // same service worker: drop the cached shell so the reload pulls fresh files
    });
  }).catch(function () { wipe().then(finish); });
}
function openUpdateSheet() {
  openSheet('App update', function (body) {
    var x = '<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>Installed: ' + APP_VERSION + '</b><div class="hint">' + (updateInfo ? 'New version ' + esc(updateInfo.version) + ' is ready' : 'You are on the latest version') + '</div></div></div>';
    if (updateInfo) {
      // only the versions newer than the one installed, newest first
      var groups = (updateInfo.history || []).filter(function (h) { return h && verNewer(h.version, APP_VERSION) && h.notes && h.notes.length; });
      if (!groups.length && updateInfo.notes && updateInfo.notes.length) groups = [{ version: updateInfo.version, notes: updateInfo.notes }];
      if (groups.length) x += '<div class="card soft"><b>What\'s new since ' + esc(APP_VERSION) + '</b>' + groups.map(function (h) { return (groups.length > 1 ? '<div class="upd-ver">' + esc(h.version) + '</div>' : '') + '<ul class="upd-notes">' + h.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>'; }).join('') + '</div>';
    }
    x += updateInfo ? '<button class="btn block" id="u_go" type="button">⬇ Update now</button><p class="hint">Your portfolio, profiles and documents stay on this device; only the app files are refreshed.</p>' : '<button class="btn ghost block" id="u_chk" type="button">🔄 Check again</button>';
    body.innerHTML = x;
    var g = $('#u_go', body); if (g) g.onclick = applyUpdate;
    var c = $('#u_chk', body); if (c) c.onclick = function () { closeTop(); checkForUpdate(true); };
  }, '', { size: 'form' });
}
function renderUpdateBadge() {
  var b = $('#drawerUpdate'); if (b) { b.textContent = updateInfo ? '⬇ Update to ' + updateInfo.version : '🔄 Check for updates'; b.classList.toggle('has-upd', !!updateInfo); }
  var t = $('#updDot'); if (t) t.hidden = !updateInfo;
}
// 2.19.1: is today's daily candle formed? (IST clock, NSE 9:15 am - 3:30 pm, weekends and holidays.js)
function isTradingDay(k) { var wd = new Date(Date.parse(k + 'T00:00:00Z')).getUTCDay(); return wd !== 0 && wd !== 6 && !(window.Holidays && Holidays.isHoliday(k)); }
function prevTradingDay(k) { var d = new Date(Date.parse(k + 'T00:00:00Z')); for (var g = 0; g < 15; g++) { d.setUTCDate(d.getUTCDate() - 1); var x = d.toISOString().slice(0, 10); if (isTradingDay(x)) return x; } return k; }
function shortDay(k) { return k ? fmtDay(Date.parse(k + 'T00:00:00Z')).replace(/ \d{4}$/, '') : '—'; }
// latestDay: newest candle date in the data ('YYYY-MM-DD'). Returns { session, text, kind: live|formed|pending|closed|early }
function candleState(latestDay) {
  var ist = new Date(Date.now() + 19800000), today = ist.toISOString().slice(0, 10), mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  var trading = isTradingDay(today), prev = prevTradingDay(today), session = trading && mins >= 555 ? today : prev;
  var has = latestDay && latestDay >= session, lastTxt = latestDay ? shortDay(latestDay) : '—';
  if (!trading) return { session: session, kind: 'closed', text: '🕯️ No candle today: market closed (' + (window.Holidays && Holidays.name(today) ? Holidays.name(today) : 'weekend') + '). Latest candle ' + lastTxt + (has ? ', formed.' : ' (the ' + shortDay(session) + ' candle is not in the data yet).') };
  if (mins < 555) return { session: session, kind: 'early', text: '🕯️ Today\'s candle not formed yet: market opens 9:15 am. Using the ' + lastTxt + ' candle' + (has ? '.' : ' (the ' + shortDay(session) + ' candle is not in the data yet).') };
  if (mins < 930) return { session: session, kind: 'live', text: '🕯️ Today\'s candle is still forming (live, about 15 min delayed). Signals confirm only after the 3:30 pm close.' };
  return has ? { session: session, kind: 'formed', text: '🕯️ Today\'s candle formed (closed 3:30 pm).' } : { session: session, kind: 'pending', text: '🕯️ Today\'s candle not in the data yet: using ' + lastTxt + '. Tap Rescan after about 4 pm.' };
}

// ---------------- web-only settings: install + relays ----------------
var installEvt = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; renderInstall(); });
window.addEventListener('appinstalled', function () { installEvt = null; toast('App installed'); renderInstall(); });
function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
function renderInstallTop() {
  var b = $('#installTop'); if (b) { b.hidden = !installEvt || isStandalone(); b.onclick = doInstall; }
  var d = $('#drawerInstall'); if (d) { d.hidden = isStandalone(); d.onclick = function () { if (drawerIsOverlay()) closeDrawer(); doInstall(); }; }
}
function renderInstall() { renderInstallTop(); }

// ---------------- install (Android / iOS / desktop) ----------------
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function doInstall() {
  if (isStandalone()) return toast(APP_NAME + ' is already installed');
  if (installEvt) {
    var ev = installEvt; installEvt = null;
    ev.prompt();
    (ev.userChoice || Promise.resolve()).then(function (c) { if (c && c.outcome === 'accepted') toast('Installing ' + APP_NAME + '…'); renderInstall(); });
    return;
  }
  showInstallHelp();
}
function showInstallHelp() {
  var ua = navigator.userAgent, ios = isIOS(), android = /android/i.test(ua), edge = /Edg\//.test(ua), firefox = /firefox|fxios/i.test(ua), safariMac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
  openSheet('Install ' + APP_NAME, function (body) {
    var x = '<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>' + APP_NAME + '</b><div class="hint">Opens full-screen like an app, works offline for viewing. Data stays on this device.</div></div></div>';
    if (ios) x += '<div class="card"><h3>iPhone / iPad</h3><ol class="steps"><li>Open this page in <b>Safari</b>' + (/CriOS|FxiOS|EdgiOS/.test(ua) ? ' (on iOS 16.4+ Chrome/Edge also work via their Share menu)' : '') + '.</li><li>Tap the <b>Share</b> button <span class="kbd">⬆︎</span> (bottom bar, or top on iPad).</li><li>Scroll and tap <b>Add to Home Screen</b> <span class="kbd">＋</span>.</li><li>Keep the name <b>' + APP_NAME + '</b> and tap <b>Add</b>.</li></ol></div>';
    else if (android) x += '<div class="card"><h3>Android</h3><ol class="steps"><li>Open in <b>Chrome</b> (or Edge / Samsung Internet).</li><li>Tap the menu <span class="kbd">⋮</span>.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b> → Install).</li></ol><p class="hint">If the option is missing, reload the page once and wait a few seconds.</p></div>';
    else if (safariMac) x += '<div class="card"><h3>Mac · Safari</h3><ol class="steps"><li>Menu <b>File → Add to Dock…</b> (Safari 17+).</li><li>Or use Chrome / Edge for the Install button.</li></ol></div>';
    else if (firefox) x += '<div class="card"><h3>Firefox</h3><p class="hint">Firefox on desktop cannot install web apps. Open this page in <b>Chrome</b> or <b>Edge</b> and use Install.</p></div>';
    else x += '<div class="card"><h3>' + (edge ? 'Microsoft Edge' : 'Chrome') + ' on PC / Mac</h3><ol class="steps"><li>Click the install icon <span class="kbd">⊕</span> at the right end of the address bar,</li><li>or open the menu <span class="kbd">' + (edge ? '…' : '⋮') + '</span> → <b>' + (edge ? 'Apps → Install this site as an app' : 'Cast, save and share → Install page as app') + '</b>.</li><li>Click <b>Install</b>. It appears in the Start menu / Applications.</li></ol></div>';
    x += '<details class="card"><summary><b>Other devices</b></summary><div class="hint mt">iPhone/iPad: Safari → Share → Add to Home Screen.<br>Android: Chrome menu ⋮ → Install app.<br>Windows/Mac/Linux: Chrome or Edge → install icon in the address bar.</div></details>';
    body.innerHTML = x;
  }, '', { size: 'form' });
}

// ---------------- file save (native SAF, browser fallback) ----------------
window.__nativeSaved = function (ok, msg) { toast(ok ? 'Saved ' + (msg || '') : ('Not saved' + (msg ? ': ' + msg : ''))); };
function saveFile(name, mime, content) {
  if (Bridge && Bridge.saveFile) { Bridge.saveFile(name, mime, content); return; }
  var href = URL.createObjectURL(new Blob([content], { type: mime }));
  var a = document.createElement('a'); a.href = href; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(href); }, 30000);
  toast('Downloaded ' + name);
}

// ---------------- pull to refresh ----------------
function setupPTR() {
  var startY = null, dist = 0, ptr = $('#ptr');
  document.addEventListener('touchstart', function (e) { if (window.scrollY <= 0 && !sheetStack.length && !document.body.classList.contains('drawer-open')) startY = e.touches[0].clientY; else startY = null; }, { passive: true });
  document.addEventListener('touchmove', function (e) { if (startY === null) return; dist = e.touches[0].clientY - startY; if (dist > 0) ptr.style.height = Math.min(70, dist / 2) + 'px'; }, { passive: true });
  document.addEventListener('touchend', function () {
    if (startY === null) return;
    if (dist > 120) {
      ptr.classList.add('loading'); ptr.style.height = '50px';
      if (tab === 'news') { CACHE.news = {}; renderNews($('#main')); }
      refreshAll({ force: true }).then(function () { ptr.classList.remove('loading'); ptr.style.height = '0'; });
      if (tab === 'news') setTimeout(function () { ptr.classList.remove('loading'); ptr.style.height = '0'; }, 1200);
    } else ptr.style.height = '0';
    startY = null; dist = 0;
  });
}


// =====================================================================
// v2.2: scanner (PDF text / OCR), FD receipts, maturity reminders,
//       Profiles & Documents screens, Analysis (sector-wise etc.)
// =====================================================================
var DAYMS = 86400000;
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function isoDay(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function compactDay(d) { return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
function downloadBlob(blob, name) {
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

// ---------------- brokers & banks ----------------
function applyCustomBrokers() { C.setCustomBrokers(S.customBrokers || []); C.setExtraHolidays(S.settings && S.settings.extraHolidays); }

// ---------------- Stocks / Mutual funds menus (own list + totals + charts) ----------------
var stockFilter = { cls: 'stock', q: '', pnl: '', position: '', cap: 'all' };
var mfFilter = { cls: 'mf', q: '', pnl: '', position: '', plat: '' };
