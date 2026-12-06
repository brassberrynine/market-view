/* 4.06: Check & fix records - preview every fix with a tick box, Apply only the ticked ones (Undo via doChange). */
var RF_KINDS = [['mf', '📦 Mutual funds saved as shares'], ['sgb', '🪙 SGBs saved as shares'], ['bond', '📜 Govt bonds saved as shares'], ['sym', '🔤 NSE symbol missing'], ['isin', '🆔 ISIN missing'], ['mfcode', '🔢 AMFI scheme code missing'], ['bse', '🏷️ BSE code missing'], ['nocost', '💸 No buy price / invested'], ['noprice', '❓ No price source']];
function rfCtx() {
  var L = window.MFLIST;
  return {
    C: C, MFC: window.MfCodes, isinNse: window.ISIN_NSE || {}, mfMap: mfMap(), listed: mfListed,
    folder: function (mid) { try { return folderPathOf(mid); } catch (e) { return ''; } },
    mfByIsin: L && L.byIsin ? function (i) { return L.byIsin(i); } : null,
    mfByName: L && L.searchNow && window.MfCodes && MfCodes.pickScheme ? function (n) { if (!n || String(n).length < 6) return null; try { return MfCodes.pickScheme(L.searchNow(MfCodes.searchQuery(n)), n) || null; } catch (e) { return null; } } : null
  };
}
function recordIssueCount() { try { return RecordCheck.scan(S, rfCtx()).filter(function (x) { return x.fix && x.auto; }).length; } catch (e) { return 0; } }
function openRecordCheck() {
  var ready = window.MFLIST && MFLIST.load ? MFLIST.load().catch(function () { }) : Promise.resolve();
  openSheet('Check & fix records', function (body, entry) {
    body.innerHTML = '<div class="muted">Checking all records…</div>';
    function draw() {
      var items = RecordCheck.scan(S, rfCtx()), sel = {};
      items.forEach(function (it) { if (it.fix) sel[it.key] = true; });
      if (!items.length) { body.innerHTML = '<div class="card"><b>✅ All records look fine.</b><p class="hint">No funds or SGBs saved as shares, no missing codes, every row has a price source and a buy cost.</p></div>'; return; }
      var nFix = items.filter(function (x) { return x.fix; }).length;
      var x = '<p class="hint" style="margin-top:0">' + items.length + ' things found. Tick the fixes you want, then tap Apply. Rows without a box need a hand edit. Undo is available after Apply.</p>';
      x += '<div class="row wrap gap" style="margin-bottom:8px"><button class="btn sm ghost" id="rfAll">Tick all</button><button class="btn sm ghost" id="rfNone">Untick all</button></div>';
      RF_KINDS.forEach(function (k) {
        var g = items.filter(function (it) { return it.kind === k[0]; }); if (!g.length) return;
        x += '<h4 class="rf-h">' + esc(k[1]) + ' <small class="muted">' + g.length + '</small></h4><div class="rf-list">';
        g.forEach(function (it) {
          x += '<label class="rf-row' + (it.fix ? '' : ' rf-info') + '">' + (it.fix ? '<input type="checkbox" data-rf="' + esc(it.key) + '" checked>' : '<span class="rf-dot">•</span>') +
            '<span class="rf-t"><b>' + esc(it.name) + '</b><small>' + esc(it.detail) + (it.where ? ' · ' + esc(it.where) : '') + '</small>' + (it.fix ? '<small class="rf-fix">→ ' + esc(it.fix) + '</small>' : '') + '</span></label>';
        });
        x += '</div>';
      });
      x += '<div class="row gap" style="position:sticky;bottom:0;padding:10px 0;background:inherit"><button class="btn primary" id="rfApply"' + (nFix ? '' : ' disabled') + '>Apply selected (<span id="rfN">' + nFix + '</span>)</button><button class="btn ghost" id="rfCancel">Cancel</button></div>';
      body.innerHTML = x;
      function count() { var n = Object.keys(sel).filter(function (k) { return sel[k]; }).length; $('#rfN', body).textContent = n; $('#rfApply', body).disabled = !n; }
      $$('[data-rf]', body).forEach(function (cb) { cb.onchange = function () { sel[cb.getAttribute('data-rf')] = cb.checked; count(); }; });
      $('#rfAll', body).onclick = function () { $$('[data-rf]', body).forEach(function (cb) { cb.checked = true; sel[cb.getAttribute('data-rf')] = true; }); count(); };
      $('#rfNone', body).onclick = function () { $$('[data-rf]', body).forEach(function (cb) { cb.checked = false; sel[cb.getAttribute('data-rf')] = false; }); count(); };
      $('#rfCancel', body).onclick = function () { closeEntry(entry); };
      $('#rfApply', body).onclick = function () {
        var pick = items.filter(function (it) { return it.fix && sel[it.key]; }); if (!pick.length) return;
        var res = null;
        doChange('Check & fix records', function () { res = RecordCheck.apply(S, pick, rfCtx()); }, pick.length + ' fixes applied');
        closeEntry(entry);
        if (res && res.online.length && typeof fillCodes === 'function') fillCodes({ manual: true });
        if (typeof ensureMfCodes === 'function') try { ensureMfCodes(true); } catch (e) { }
      };
    }
    ready.then(draw, draw);
  });
}
