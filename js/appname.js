/* MarketView 3.11 - the app's display name and the line under it (Settings › App name). Pure helpers, browser
 * (window.AppName) and Node (module.exports). Values live in the shared settings (S.settings.appName / appSub), so
 * they sync and back up with the other settings; empty or missing values fall back to the defaults. */
(function (root) {
  'use strict';
  var DEFAULT_NAME = 'MarketView', DEFAULT_SUB = 'Dugar Family', DEFAULT_COVER = 'FACTOR 68', MAX = 30;
  // trim, collapse spaces, drop control characters, cap at MAX characters; '' -> fallback
  function clean(v, fallback) {
    var s = typeof v === 'string' ? v : (v === undefined || v === null ? '' : String(v));
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > MAX) s = Array.from(s).slice(0, MAX).join('').trim();
    return s || fallback;
  }
  function get(settings) {
    settings = settings || {};
    return { name: clean(settings.appName, DEFAULT_NAME), sub: clean(settings.appSub, DEFAULT_SUB), cover: clean(settings.appCover, DEFAULT_COVER) };
  }
  // what to store: '' when the value equals the default, so a later change of default still applies
  // 4.07: cover = the big lettering on the start screen (default "FACTOR 68", drawn from its image)
  function toSettings(name, sub, cover) {
    var n = clean(name, DEFAULT_NAME), s = clean(sub, DEFAULT_SUB), o = { appName: n === DEFAULT_NAME ? '' : n, appSub: s === DEFAULT_SUB ? '' : s };
    if (cover !== undefined) { var c = clean(cover, DEFAULT_COVER); o.appCover = c === DEFAULT_COVER ? '' : c; }
    return o;
  }
  var AppName = { DEFAULT_NAME: DEFAULT_NAME, DEFAULT_SUB: DEFAULT_SUB, DEFAULT_COVER: DEFAULT_COVER, MAX: MAX, clean: clean, get: get, toSettings: toSettings };
  if (typeof module !== 'undefined' && module.exports) module.exports = AppName;
  else root.AppName = AppName;
})(typeof window !== 'undefined' ? window : this);
