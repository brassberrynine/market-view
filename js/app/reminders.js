/* MarketView · FD maturity and demat reminders
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- FD maturity reminders ----------------
function remCfg() { var r = S.settings.fdRemind || (S.settings.fdRemind = { on: true, days: [30, 7, 1], notify: false }); r.days = r.days || [30, 7, 1]; return r; }
function allFdRows() { return C.summarize(S, ctx(), {}).rows.filter(function (r) { return r.type === 'fd' && r.m.fd && r.m.fd.maturityDate && r.h.remind !== false; }); }
function dueFds() {
  var cfg = remCfg(); if (!cfg.on) return [];
  var maxD = Math.max.apply(null, cfg.days.concat([0])), now = Date.now();
  return allFdRows().filter(function (r) { var f = r.m.fd; return (!f.matured && f.daysLeft <= maxD) || (f.matured && now - f.maturityDate < 10 * DAYMS); })
    .sort(function (a, b) { return a.m.fd.maturityDate - b.m.fd.maturityDate; });
}
function dpPendingFolders() {
  var hasStocks = {};
  S.holdings.forEach(function (h) { if (h.type === 'stock') hasStocks[h.memberId] = true; });
  return S.members.filter(function (m) { return needsDemat(m) && !m.dpId && (hasStocks[m.id] || m.kind === 'demat'); });
}
function dpReminderRowsHtml(folders) {
  return folders.map(function (m) {
    var p = person(m.personId);
    return '<div class="list-item"><div class="avatar">🆔</div><div class="grow"><div class="li-title">' + esc(folderLabel(m, p)) + '</div><div class="li-sub">' + esc(p ? p.name : 'Unassigned') + (m.broker ? ' · ' + esc(brokerShort(m.broker)) : '') + ' · DP ID not added</div></div><button type="button" class="btn sm ghost" data-dpremind-edit="' + esc(m.id) + '">Add DP ID</button></div>';
  }).join('');
}
function bindDpReminderActions(root) {
  $$('[data-dpremind-edit]', root).forEach(function (b) { b.onclick = function () { editSubFolder(b.getAttribute('data-dpremind-edit')); }; });
}
function reminderCardHtml() {
  var due = dueFds(), pending = dpPendingFolders(); if (!due.length && !pending.length) return '';
  var x = '<div class="card span2 rem-card reminder-glass"><h3>⏰ Reminders</h3>';
  if (due.length) x += '<div class="section-title">FD maturity · next ' + Math.max.apply(null, remCfg().days.concat([0])) + ' days</div>' + due.map(function (r) {
    var f = r.m.fd, p = person((member(r.memberId) || {}).personId);
    return '<div class="list-item" data-id="' + esc(r.id) + '"><div class="rem-d ' + (f.matured ? 'past' : (f.daysLeft <= 7 ? 'soon' : '')) + '"><b>' + (f.matured ? '✓' : f.daysLeft) + '</b><span>' + (f.matured ? 'matured' : (f.daysLeft === 1 ? 'day' : 'days')) + '</span></div><div class="grow"><div class="li-title">' + esc(r.name) + (r.h.fdNo ? ' · ' + esc(r.h.fdNo) : '') + '</div><div class="li-sub">' + esc(p ? p.name : r.member) + ' · ' + C.fmtDate(f.maturityDate) + '</div></div><div class="li-right"><b>' + C.fmtINR(r.h.maturityAmount || f.maturity, 0) + '</b><span class="muted">' + (+r.h.rate || 0) + '%</span></div></div>';
  }).join('');
  if (pending.length) x += '<div class="section-title">DP ID pending · ' + pending.length + '</div>' + dpReminderRowsHtml(pending);
  x += '<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-act="openreminders">All reminders ›</button>' + (due.length ? '<button type="button" class="btn ghost sm" data-act="remset">FD reminder settings ›</button>' : '') + '</div></div>';
  return x;
}
function renderReminders(el) {
  var due = dueFds(), pending = dpPendingFolders();
  var dueIds = {}; due.forEach(function (r) { dueIds[r.id] = true; });
  var upcoming = allFdRows().filter(function (r) { return !r.m.fd.matured && !dueIds[r.id]; }).sort(function (a, b) { return a.m.fd.maturityDate - b.m.fd.maturityDate; }).slice(0, 20);
  var x = '<div class="card reminder-glass"><div class="row between"><div><h2 style="margin:0">⏰ Reminders</h2><div class="hint">FD maturities and demat details that still need attention.</div></div><button type="button" class="btn sm ghost" data-rem-settings>FD settings</button></div></div>';
  x += '<details class="card rem-group reminder-glass" open><summary><span>FD maturity</span><b>' + due.length + ' due</b></summary>';
  if (due.length) x += due.map(function (r) {
    var f = r.m.fd, p = person((member(r.memberId) || {}).personId);
    return '<div class="list-item" data-id="' + esc(r.id) + '"><div class="rem-d ' + (f.matured ? 'past' : (f.daysLeft <= 7 ? 'soon' : '')) + '"><b>' + (f.matured ? '✓' : f.daysLeft) + '</b><span>' + (f.matured ? 'matured' : (f.daysLeft === 1 ? 'day' : 'days')) + '</span></div><div class="grow"><div class="li-title">' + esc(r.name) + (r.h.fdNo ? ' · ' + esc(r.h.fdNo) : '') + '</div><div class="li-sub">' + esc(p ? p.name : r.member) + ' · ' + C.fmtDate(f.maturityDate) + '</div></div><div class="li-right"><b>' + C.fmtINR(r.h.maturityAmount || f.maturity, 0) + '</b></div></div>';
  }).join('');
  else x += '<p class="muted small">No FD maturities currently due.</p>';
  x += '<div class="section-title">Upcoming maturities</div>' + (upcoming.length ? upcoming.map(function (r) {
    return '<div class="list-item" data-id="' + esc(r.id) + '"><div class="grow"><div class="li-title">' + esc(r.name) + '</div><div class="li-sub">' + esc(r.member) + ' · ' + C.fmtDate(r.m.fd.maturityDate) + '</div></div><div class="li-right"><b>' + r.m.fd.daysLeft + ' days</b></div></div>';
  }).join('') : '<div class="muted small">No upcoming FD maturities with reminders enabled.</div>') + '</details>';
  x += '<details class="card rem-group reminder-glass" open><summary><span>DP ID pending</span><b>' + pending.length + '</b></summary>' +
    (pending.length ? dpReminderRowsHtml(pending) : '<p class="muted small">No demat accounts are missing a DP ID.</p>') + '</details>';
  el.innerHTML = x;
  $$('[data-rem-settings]', el).forEach(function (b) { b.onclick = openReminderSettings; });
  $$('[data-id]', el).forEach(function (b) { b.onclick = function () { openHolding(b.getAttribute('data-id')); }; });
  bindDpReminderActions(el);
}
function notifyDueFds() {
  var cfg = remCfg(); if (!cfg.on || !cfg.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  var sent = S.settings.fdNotified || (S.settings.fdNotified = {}), changed = false;
  allFdRows().forEach(function (r) {
    var f = r.m.fd, thr = cfg.days.slice().sort(function (a, b) { return a - b; }).filter(function (d) { return f.daysLeft <= d; })[0];
    if (f.matured) thr = 0; if (thr === undefined) return;
    var key = r.id + '|' + compactDay(f.maturityDate) + '|' + thr; if (sent[key]) return;
    sent[key] = Date.now(); changed = true;
    var title = f.matured ? 'FD matured: ' + r.name : 'FD matures in ' + f.daysLeft + ' day' + (f.daysLeft === 1 ? '' : 's');
    var bodyT = r.name + (r.h.fdNo ? ' (' + r.h.fdNo + ')' : '') + ' · ' + C.fmtINR(r.h.maturityAmount || f.maturity, 0) + ' on ' + C.fmtDate(f.maturityDate) + ' · ' + r.member;
    var opt = { body: bodyT, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'fd-' + r.id };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.showNotification(title, opt); else new Notification(title, opt); }).catch(function () { });
    else try { new Notification(title, opt); } catch (e) { }
  });
  if (changed) save();
}
function fdGcalUrl(h) {
  var f = C.fdValue(h); if (!f.maturityDate) return '';
  var d = f.maturityDate, d2 = new Date(+d + DAYMS), m = member(h.memberId);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('FD maturity: ' + (h.bank || 'FD') + (h.fdNo ? ' ' + h.fdNo : '')) +
    '&dates=' + compactDay(d) + '/' + compactDay(d2) + '&details=' + encodeURIComponent((m ? m.name + '\n' : '') + 'Principal ' + C.fmtINR(+h.principal || 0, 0) + ' @ ' + (+h.rate || 0) + '%\nMaturity value ' + C.fmtINR(h.maturityAmount || f.maturity, 0) + '\n(' + APP_NAME + ')');
}
function exportFdIcs(list) {
  var cfg = remCfg(), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MarketView//FD reminders//EN', 'CALSCALE:GREGORIAN'], n = 0;
  var esc2 = function (t) { return String(t).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); };
  list.forEach(function (h) {
    var f = C.fdValue(h); if (!f.maturityDate) return; n++;
    var m = member(h.memberId), d = f.maturityDate;
    lines.push('BEGIN:VEVENT', 'UID:fd-' + h.id + '@dugar-portfolio', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART;VALUE=DATE:' + compactDay(d), 'DTEND;VALUE=DATE:' + compactDay(new Date(+d + DAYMS)),
      'SUMMARY:' + esc2('FD maturity: ' + (h.bank || 'FD') + (h.fdNo ? ' ' + h.fdNo : '') + ' · ' + C.fmtINR(h.maturityAmount || f.maturity, 0)),
      'DESCRIPTION:' + esc2((m ? m.name + '\n' : '') + 'Principal ' + C.fmtINR(+h.principal || 0, 0) + ' @ ' + (+h.rate || 0) + '%\nMaturity value ' + C.fmtINR(h.maturityAmount || f.maturity, 0)));
    cfg.days.forEach(function (dd) { lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc2('FD matures ' + (dd ? 'in ' + dd + ' days' : 'today')), 'TRIGGER:-P' + dd + 'DT-9H', 'END:VALARM'); });
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  if (!n) return toast('No FDs with a maturity date');
  downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/calendar' }), n === 1 ? 'fd-maturity.ics' : 'fd-maturities.ics');
  toast(n + ' FD reminder' + (n > 1 ? 's' : '') + ' exported · open the file to add to your calendar');
}
function openReminderSettings() {
  openSheet('FD maturity reminders', function (body) {
    function draw() {
      var cfg = remCfg(), perm = ('Notification' in window) ? Notification.permission : 'unsupported';
      var x = '<div class="row between toggle-row"><div><b>Show maturity reminders</b><div class="hint">On the dashboard, before each FD matures.</div></div><label class="switch"><input type="checkbox" id="rm_on"' + (cfg.on ? ' checked' : '') + '><span></span></label></div>';
      x += '<div class="field"><label>Remind me (days before maturity)</label><div class="chips" id="rm_days">' + [90, 60, 30, 15, 7, 3, 1, 0].map(function (d) { return '<button type="button" class="chip' + (cfg.days.indexOf(d) >= 0 ? ' on' : '') + '" data-d="' + d + '">' + (d ? d + ' d' : 'On the day') + '</button>'; }).join('') + '</div></div>';
      x += '<div class="row between toggle-row"><div><b>Phone notifications</b><div class="hint">' + (perm === 'denied' ? 'Blocked in browser settings. Allow notifications for this site to use it.' : (perm === 'unsupported' ? 'Not supported in this browser.' : 'Shown when you open the app on or after a reminder day. Install the app for best results.')) + '</div></div><label class="switch"><input type="checkbox" id="rm_nt"' + (cfg.notify && perm === 'granted' ? ' checked' : '') + (perm === 'denied' || perm === 'unsupported' ? ' disabled' : '') + '><span></span></label></div>';
      x += '<div class="card soft"><b>📅 Reminders that ring even when the app is closed</b><div class="hint">Add FD maturities to your phone calendar, with alerts on the days chosen above.</div><button type="button" class="btn block mt" id="rm_ics">Export all FD maturities (.ics)</button><div class="hint mt">Or open an FD and tap “Google Calendar”.</div></div>';
      var up = allFdRows().filter(function (r) { return !r.m.fd.matured; }).sort(function (a, b) { return a.m.fd.maturityDate - b.m.fd.maturityDate; }).slice(0, 12);
      x += '<div class="section-title">Upcoming maturities</div>' + (up.length ? up.map(function (r) { return '<div class="list-item" data-id="' + esc(r.id) + '"><div class="grow"><div class="li-title">' + esc(r.name) + '</div><div class="li-sub">' + esc(r.member) + ' · in ' + r.m.fd.daysLeft + ' days</div></div><div class="li-right"><b>' + C.fmtINR(r.h.maturityAmount || r.m.fd.maturity, 0) + '</b><span class="muted">' + C.fmtDate(r.m.fd.maturityDate) + '</span></div></div>'; }).join('') : '<div class="muted small">No upcoming FD maturities.</div>');
      body.innerHTML = x;
      $('#rm_on', body).onchange = function () { cfg.on = this.checked; save(); render(true); };
      $$('#rm_days .chip', body).forEach(function (b) { b.onclick = function () { var d = +b.getAttribute('data-d'), i = cfg.days.indexOf(d); if (i >= 0) { if (cfg.days.length > 1) cfg.days.splice(i, 1); } else cfg.days.push(d); cfg.days.sort(function (a, b2) { return b2 - a; }); save(); draw(); }; });
      var nt = $('#rm_nt', body); nt.onchange = function () {
        var on = this.checked;
        if (!on) { cfg.notify = false; save(); return; }
        Notification.requestPermission().then(function (p) { cfg.notify = p === 'granted'; save(); draw(); if (p === 'granted') { toast('Notifications on'); notifyDueFds(); } else toast('Notifications not allowed'); });
      };
      $('#rm_ics', body).onclick = function () { exportFdIcs(S.holdings.filter(function (h) { return h.type === 'fd' && !C.fdInactive(h); })); };
      $$('[data-id]', body).forEach(function (n) { n.onclick = function () { openHolding(n.getAttribute('data-id')); }; });
    }
    draw();
  }, '', { size: 'form' });
}
