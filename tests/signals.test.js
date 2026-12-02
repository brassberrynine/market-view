// 2.19.0: technical scans + FII / DII parsers
const assert = require('assert');
const S = require('../js/signals.js');
function mk(closes) { const t0 = Date.UTC(2026, 0, 1) / 1000; return { chart: { result: [{ meta: { symbol: 'X.NS' }, timestamp: closes.map((_, i) => t0 + i * 86400), indicators: { quote: [{ close: closes }] } }] } }; }
// steady uptrend then a strong breakout day -> Cannon
let c = []; for (let i = 0; i < 120; i++) c.push(100 + i * 0.25 + Math.sin(i / 2) * 2.5);
c.push(Math.max(...c.slice(-20)) * 1.02);
let b = S.bars(mk(c))['X.NS'];
assert.ok(b && b.c.length === 121);
assert.ok(S.strategies(b).some(x => x.k === 'cannon'), 'cannon on breakout');
// downtrend then breakdown -> bearish momentum
c = []; for (let i = 0; i < 120; i++) c.push(200 - i * 0.3 + Math.sin(i / 2) * 2.5);
c.push(Math.min(...c.slice(-20)) * 0.98);
b = S.bars(mk(c))['X.NS'];
assert.ok(S.strategies(b).some(x => x.k === 'bcannon'), 'breakdown');
// double bottom
c = []; for (let i = 0; i < 130; i++) { const x = i % 40; c.push(i < 40 ? 150 - i : (i < 60 ? 110 + (i - 40) * 0.8 : (i < 80 ? 126 - (i - 60) * 0.8 : 110 + (i - 80) * 0.5))); }
b = S.bars(mk(c.slice(0, 98)))['X.NS'];
const pats = S.patterns(b);
assert.ok(pats.some(p => p.name === 'Double bottom'), 'double bottom ' + JSON.stringify(pats));
// short history -> nothing
assert.deepStrictEqual(S.strategies(S.bars(mk([1, 2, 3]))['X.NS']), []);
// spark form + today's bar from meta
const sp = { spark: { result: [{ symbol: 'Y.NS', response: [{ meta: { regularMarketPrice: 105, regularMarketTime: Date.UTC(2026, 0, 3, 10) / 1000 }, timestamp: [Date.UTC(2026, 0, 1, 4) / 1000, Date.UTC(2026, 0, 2, 4) / 1000], indicators: { quote: [{ close: [100, 101] }] } }] }] } };
assert.deepStrictEqual(S.bars(sp)['Y.NS'].c, [100, 101, 105]);
// FII / DII
const f = S.parseFiiDii(JSON.stringify([{ category: 'DII **', date: '02-Dec-2026', buyValue: '14,223.10', sellValue: '11955.07', netValue: '2268.03' }, { category: 'FII/FPI *', date: '02-Dec-2026', buyValue: '12456.20', sellValue: '11167.80', netValue: '1288.40' }]));
assert.strictEqual(f.fii.net, 1288.4); assert.strictEqual(f.dii.buy, 14223.1); assert.strictEqual(f.date, '02-Dec-2026');
assert.throws(() => S.parseFiiDii('[]'));
const oi = S.parseParticipantOI('"Participant wise Open Interest (no. of contracts) in Equity Derivatives as on Dec 02, 2026"\nClient Type,Future Index Long,Future Index Short,Future Stock Long,Future Stock Short,Option Index Call Long,Option Index Put Long,Option Index Call Short,Option Index Put Short\nFII,61234,198765,100,50,10,20,30,40\nTOTAL,1,1,1,1,1,1,1,1\n');
assert.strictEqual(oi.fii.idxFutLong, 61234); assert.strictEqual(oi.fii.idxPutShort, 40); assert.strictEqual(oi.asOn, 'Dec 02, 2026');
console.log('signals ok');
