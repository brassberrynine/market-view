var assert = require('assert');
global.window = global;
require('../js/isinmap.js');
var C = require('../js/core.js'), MFC = require('../js/mfcodes.js'), RC = require('../js/recordcheck.js');
var S = { holdings: [
  { id: 'a', type: 'stock', memberId: 'm', symbol: '', isin: 'INE031A01017', qty: 10, avgPrice: 100 },
  { id: 'b', type: 'stock', memberId: 'm', symbol: 'TCS', isin: '', qty: 5, avgPrice: 0 },
  { id: 'c', type: 'stock', memberId: 'm', symbol: 'SGBAUG28V', name: 'SGB 2020-21 SR V', isin: 'IN0020200153', qty: 4, avgPrice: 5000 },
  { id: 'd', type: 'stock', memberId: 'm', symbol: 'INF179K01UT0', name: 'HDFC Flexi Cap Fund Direct Growth', isin: 'INF179K01UT0', qty: 12, avgPrice: 1500 },
  { id: 'e', type: 'mf', memberId: 'm', name: 'Parag Parikh Flexi Cap', units: 3, invested: 0, schemeCode: '' }
] };
var ctx = { C: C, MFC: MFC, isinNse: global.ISIN_NSE, mfByName: function (n) { return /parag/i.test(n) ? { schemeCode: 122639, schemeName: 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth' } : null; } };
var items = RC.scan(S, ctx), kinds = items.map(function (i) { return i.kind + ':' + i.hid; });
assert(kinds.indexOf('sym:a') >= 0, 'symbol from ISIN');
assert(kinds.indexOf('isin:b') >= 0, 'ISIN from symbol');
assert(kinds.indexOf('nocost:b') >= 0, 'no cost flagged');
assert(kinds.indexOf('sgb:c') >= 0, 'SGB saved as share');
assert(kinds.indexOf('mf:d') >= 0, 'MF saved as share');
assert(kinds.indexOf('mfcode:e') >= 0 && kinds.indexOf('nocost:e') >= 0, 'MF code + no invested');
// apply only some
var pick = items.filter(function (i) { return i.kind === 'sym' || i.kind === 'sgb' || i.kind === 'mfcode'; });
var r = RC.apply(S, pick, ctx);
assert.strictEqual(r.done, 3);
assert.strictEqual(S.holdings[0].symbol, 'HUDCO');
assert.strictEqual(S.holdings[1].isin, '', 'unticked fix left alone');
assert(C.isSgb(S.holdings[2]), 'moved to SGB');
assert.strictEqual(S.holdings[3].type, 'stock', 'unticked MF left as stock');
assert.strictEqual(S.holdings[4].schemeCode, '122639');
r = RC.apply(S, RC.scan(S, ctx).filter(function (i) { return i.kind === 'mf'; }), ctx);
assert.strictEqual(S.holdings[3].type, 'mf');
console.log('recordcheck ok');
