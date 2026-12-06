/* MarketView · Family & profiles screen, person form (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function renderFamily(el) {
  var all = C.summarize(S, ctx(), {});
  var x = '<div class="dgrid">';
  var nSug = organiseSuggestions().length, hasUndo = false; try { hasUndo = !!localStorage.getItem(STATE_KEY + '_pre_org'); } catch (e) { }
  x += '<div class="card span2 org-tools"><h3>Main names &amp; sub-folders</h3><p class="hint" style="margin-top:0">A main name (e.g. Indra Devi Dugar) holds sub-folders (Indra Devi Dugar Kotak, … Mehta, … ICICI, … IFA Planet). Rename anything with ✎, use ⋯ to move an entry under a main name, ↑ ↓ for the order used in the menu. In the menu, long-press a name for the same options.</p><div class="row wrap gap"><button class="btn sm" id="famOrg"' + (nSug ? '' : ' disabled') + '>✨ Organise into main names' + (nSug ? ' (' + nSug + ')' : '') + '</button>' + '<button class="btn sm ghost" id="famCheck">🩺 Check accounts</button><button class="btn sm ghost" id="famFix">🛠️ Check &amp; fix records</button><button class="btn sm ghost" id="famManage">👥 Manage profiles</button>' + (hasUndo || snapList().length ? '<button class="btn sm ghost" id="famUndo">↩ Undo last change</button>' : '') + '</div></div>';
  x += '<div class="card hero span2"><div class="lbl">Family · ' + (S.persons || []).length + ' persons · ' + S.members.length + ' folders</div><div class="big">' + C.fmtINR(all.value, 0) + '</div><div class="grid3"><div><small>Invested</small><b>' + C.fmtShort(all.invested) + '</b></div><div><small>P&amp;L</small><b>' + sgn(all.pnl, C.fmtShort) + '</b><small>' + C.fmtPct(all.pnlPct) + '</small></div><div><small>' + dayWord() + '</small><b>' + sgn(all.dayChange, C.fmtShort) + '</b></div></div></div>';
  (S.persons || []).forEach(function (p) {
    var fs = personFolders(p.id), pt = personTotals(p.id);
    x += '<div class="card pcard"' + retTint(personHeatPct(pt)) + '><div class="pc-head" data-open-person="' + esc(p.id) + '"><div class="avatar lg" style="background:' + esc(p.color || '#999') + '">' + esc(initials(p.name)) + '</div><div class="grow"><div class="li-title">' + esc(p.name) + entityBadge(p) + (p.suggested ? ' <span class="badge">suggested</span>' : '') + '</div><div class="li-sub">' + esc(p.relation || p.entity || '') + ' · ' + fs.length + ' folder' + (fs.length === 1 ? '' : 's') + '</div></div>' + personStatsHtml(pt) + '</div>';
    if (fs.length) {
      x += '<div class="pc-folders">' + fs.map(function (m) {
        var mt = C.summarize(S, ctx(), { memberId: m.id });
        return '<button type="button" class="pc-folder" data-report="' + esc(m.id) + '"><i class="dot" style="background:' + esc(m.color || '#999') + '"></i><span class="grow">' + esc(m.name) + '<small>' + esc(m.broker || kindLabel(m.kind)) + ' · ' + mt.rows.length + '</small></span><b>' + C.fmtShort(mt.value) + '</b></button>';
      }).join('') + '</div>';
    } else x += '<div class="hint" style="margin:6px 0">No folders yet. Add one (e.g. Angel One, Zerodha, MF, FD) to start.</div>';
    var pi = S.persons.indexOf(p);
    x += '<div class="pc-actions"><button class="btn sm" data-view-person="' + esc(p.id) + '"' + (fs.length ? '' : ' disabled') + '>📊 Portfolio</button><button class="btn sm ghost" data-rename-person="' + esc(p.id) + '">✎ Rename</button><button class="btn sm ghost" data-add-folder="' + esc(p.id) + '">+ Sub-folder</button><button class="btn sm ghost" data-pact="' + esc(p.id) + '" aria-label="More options for ' + esc(p.name) + '">⋯</button><button class="btn sm ghost" data-profile="' + esc(p.id) + '">🔒 Profile</button><span class="pc-order"><button class="btn sm ghost" data-pmove="' + esc(p.id) + ':-1"' + (pi > 0 ? '' : ' disabled') + ' aria-label="Move up">↑</button><button class="btn sm ghost" data-pmove="' + esc(p.id) + ':1"' + (pi < S.persons.length - 1 ? '' : ' disabled') + ' aria-label="Move down">↓</button></span></div></div>';
  });
  x += '</div><div class="row wrap-gap"><button class="btn ghost" id="addPerson">+ Add person / entity</button><button class="btn ghost" id="addFolder2">+ Add folder</button></div>';
  var orphan = S.members.filter(function (m) { return !person(m.personId); });
  if (orphan.length) x += '<div class="card warn-card">' + orphan.length + ' folder(s) have no person. Tap one to assign it: ' + orphan.map(function (m) { return '<button class="btn sm ghost" data-edit-member="' + esc(m.id) + '">' + esc(m.name) + '</button>'; }).join(' ') + '</div>';
  el.innerHTML = x;
  $$('[data-open-person]', el).forEach(function (n) { n.onclick = function () { openPerson(n.getAttribute('data-open-person')); }; });
  $$('[data-report]', el).forEach(function (n) {
    var t, lp = false;
    n.onclick = function () { if (lp) { lp = false; return; } openPortfolioReport(n.getAttribute('data-report')); };
    n.addEventListener('touchstart', function () { t = setTimeout(function () { lp = true; scopeActions('f:' + n.getAttribute('data-report')); }, 550); }, { passive: true });
    n.addEventListener('touchend', function () { clearTimeout(t); }); n.addEventListener('touchmove', function () { clearTimeout(t); }, { passive: true });
    n.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(t); scopeActions('f:' + n.getAttribute('data-report')); });
  });
  $$('[data-rename-person]', el).forEach(function (n) { n.onclick = function () { renamePerson(n.getAttribute('data-rename-person')); }; });
  $$('[data-pact]', el).forEach(function (n) { n.onclick = function () { scopeActions('p:' + n.getAttribute('data-pact')); }; });
  $$('[data-pmove]', el).forEach(function (n) { n.onclick = function () { var v = n.getAttribute('data-pmove').split(':'); movePerson(v[0], +v[1]); }; });
  if ($('#famOrg', el)) $('#famOrg', el).onclick = openOrganise;
  if ($('#famUndo', el)) $('#famUndo', el).onclick = function () { undoLast(); };
  $('#famCheck', el).onclick = function () { openAccountsCheck(); };
  $('#famFix', el).onclick = function () { openRecordCheck(); };
  $('#famManage', el).onclick = function () { openManageProfiles(); };
  $$('[data-view-person]', el).forEach(function (n) { n.onclick = function () { setScope('person', n.getAttribute('data-view-person')); setTab('dashboard'); }; });
  $$('[data-profile]', el).forEach(function (n) { n.onclick = function () { openProfile(n.getAttribute('data-profile')); }; });
  $$('[data-add-folder]', el).forEach(function (n) { n.onclick = function () { memberForm(null, null, n.getAttribute('data-add-folder')); }; });
  $$('[data-edit-member]', el).forEach(function (n) { n.onclick = function () { memberForm(member(n.getAttribute('data-edit-member'))); }; });
  $('#addPerson', el).onclick = function () { addProfileForm(); };
  $('#addFolder2', el).onclick = function () { memberForm(null); };
}
function openPerson(pid) {
  var p = person(pid); if (!p) return;
  openSheet(p.name, function (body, entry) {
    function draw() {
      p = person(pid); if (!p) { closeTop(); return; }
      var fs = personFolders(pid), pt = personTotals(pid);
      var x = '<div class="card hero"><div class="lbl">' + esc(p.name) + (p.entity ? ' · ' + esc(p.entity) : '') + ' · ' + fs.length + ' folders · ' + pt.rows.length + ' holdings</div>';
      x += personMetricsBlockHtml(pt) + '</div>';
      x += '<div class="card"><h3>Folders · breakdown</h3>';
      if (!fs.length) x += '<div class="muted small">No folders yet.</div>';
      fs.map(function (m) { return { m: m, t: C.summarize(S, ctx(), { memberId: m.id }) }; }).sort(function (a, b) { return b.t.value - a.t.value; }).forEach(function (o) {
        var srcs = {}; o.t.rows.forEach(function (r) { var k = r.h.source || 'Untagged'; srcs[k] = (srcs[k] || 0) + 1; });
        x += '<div class="list-item" data-report="' + esc(o.m.id) + '"><div class="avatar" style="background:' + esc(o.m.color || '#999') + '">' + esc(initials(o.m.name)) + '</div><div class="grow"><div class="li-title">' + esc(o.m.name) + '</div><div class="li-sub">' + esc(o.m.broker || kindLabel(o.m.kind)) + ' · ' + o.t.rows.length + ' holdings' + (Object.keys(srcs).length > 1 || (Object.keys(srcs)[0] && Object.keys(srcs)[0] !== o.m.broker) ? ' · ' + Object.keys(srcs).map(function (k) { return esc(k) + ' ' + srcs[k]; }).join(', ') : '') + '</div><div class="mini-bar"><i style="width:' + (o.t.value / (pt.value || 1) * 100).toFixed(1) + '%;background:' + esc(o.m.color || '#999') + '"></i></div></div><div class="li-right"><b>' + C.fmtShort(o.t.value) + '</b><span class="' + cls(o.t.pnl) + '">' + sgn(o.t.pnl, C.fmtShort) + ' (' + C.fmtPct(o.t.pnlPct) + ')</span></div></div>';
      });
      x += '</div>';
      var pdm = fs.filter(showDemat);
      if (pdm.length) x += '<div class="card"><h3>Demat accounts <span class="muted small">DP ID · Client ID</span></h3>' + pdm.map(function (m) { return '<div class="dm-row"><b>' + esc(folderLabel(m, p)) + '</b>' + (m.broker && brokerShort(m.broker) !== folderLabel(m, p) ? ' <span class="ac-tag">' + esc(brokerShort(m.broker)) + '</span>' : '') + '<div>' + dematHtml(m) + '</div><button type="button" class="btn sm ghost" data-pdm="' + esc(m.id) + '">✎</button></div>'; }).join('') + '</div>';
      var pmfRows = pt.rows.filter(function (r) { return r.type === 'mf'; });
      if (pmfRows.length) x += '<div class="card"><h3>Mutual funds by broker / platform</h3>' + barsHtml(platformGroups(pmfRows).map(function (g, i) { return { label: g.label, value: g.val, color: Charts.PALETTE[(i + 3) % Charts.PALETTE.length], sub: g.n + (g.n === 1 ? ' scheme' : ' schemes') }; })) + '</div>';
      var clsItems = Object.keys(pt.byClass).map(function (k) { return { label: C.CLASS_LABEL[k] || k, value: pt.byClass[k], color: CLASS_COLOR[k] || '#999' }; }).sort(function (a, b) { return b.value - a.value; });
      if (clsItems.length) x += '<div class="card"><h3>Asset allocation</h3><div class="donut-wrap"><canvas id="ppDonut"></canvas>' + legend(clsItems) + '</div></div>';
      x += '<div class="btn-grid"><button class="btn" id="pp_view"' + (fs.length ? '' : ' disabled') + '>📊 Open combined dashboard</button><button class="btn ghost" id="pp_hold"' + (fs.length ? '' : ' disabled') + '>📋 All holdings</button><button class="btn ghost" id="pp_prof">🔒 Profile &amp; documents</button><button class="btn ghost" id="pp_add">+ Add folder</button><button class="btn ghost" id="pp_edit">✎ Edit person</button></div>';
      body.innerHTML = x;
      if (clsItems.length) Charts.donut($('#ppDonut', body), clsItems, { size: 120 });
      $$('[data-report]', body).forEach(function (n) { n.onclick = function () { openPortfolioReport(n.getAttribute('data-report')); }; });
      $('#pp_view', body).onclick = function () { while (sheetStack.length) closeTop(); personFilter = pid; memberFilter = ''; setTab('dashboard'); renderDrawerScope(); };
      $('#pp_hold', body).onclick = function () { while (sheetStack.length) closeTop(); personFilter = pid; memberFilter = ''; setTab('holdings'); renderDrawerScope(); };
      $('#pp_prof', body).onclick = function () { openProfile(pid); };
      $('#pp_add', body).onclick = function () { memberForm(null, null, pid); };
      $('#pp_edit', body).onclick = function () { personForm(p); };
      bindMasks(body);
      $$('[data-pdm]', body).forEach(function (b) { b.onclick = function () { editSubFolder(b.getAttribute('data-pdm')); }; });
    }
    entry.refresh = draw; draw();
  }, '', { size: 'wide' });
}
var ENT_REL = ['Self', 'Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Other'];
function personForm(p, onSaved, presetName) {
  var isNew = !p;
  p = p ? JSON.parse(JSON.stringify(p)) : { id: 'p_' + C.uid(), name: presetName || '', entity: C.entityGuess(presetName || ''), relation: '', color: Charts.PALETTE[(S.persons || []).length % Charts.PALETTE.length], profile: {} };
  openSheet(isNew ? 'Add person / entity' : 'Edit ' + p.name, function (body) {
    var x = fld('Holder name (exact, as on statements)', inp('pf_name', p.name, 'text', 'placeholder="e.g. Rajiv Dugar HUF"'));
    x += '<p class="hint" style="margin-top:-6px">Folders are grouped by this exact name. "Rajiv Dugar" and "Rajiv Dugar HUF" are separate persons.</p>';
    x += '<div class="grid2">' + fld('Entity type', '<select id="pf_ent">' + C.ENTITIES.map(function (e) { return '<option' + (p.entity === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>') + fld('Relation', '<select id="pf_rel"><option value="">—</option>' + ENT_REL.map(function (r) { return '<option' + (p.relation === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>') + '</div>';
    x += fld('Colour', '<div class="swatches">' + Charts.PALETTE.map(function (c) { return '<button type="button" data-c="' + c + '" class="sw' + (p.color === c ? ' on' : '') + '" style="background:' + c + '" aria-label="colour ' + c + '"></button>'; }).join('') + '</div>');
    x += '<button class="btn block" id="pf_save">' + (isNew ? 'Add person' : 'Save') + '</button>';
    if (!isNew) x += '<button class="btn danger block mt" id="pf_del">Remove person</button>';
    body.innerHTML = x;
    $$('[data-c]', body).forEach(function (b) { b.onclick = function () { p.color = b.getAttribute('data-c'); $$('[data-c]', body).forEach(function (o) { o.classList.toggle('on', o === b); }); }; });
    $('#pf_name', body).oninput = function () { if (/\bHUF\b/i.test(this.value)) $('#pf_ent', body).value = 'HUF'; };
    $('#pf_save', body).onclick = function () {
      p.name = $('#pf_name', body).value.trim().replace(/\s+/g, ' '); p.entity = $('#pf_ent', body).value; p.relation = $('#pf_rel', body).value;
      if (!p.name) return toast('Enter the holder name');
      var dup = (S.persons || []).filter(function (o) { return o.id !== p.id && C.personKey(o.name) === C.personKey(p.name); })[0];
      if (dup) return toast('"' + dup.name + '" already exists');
      delete p.suggested;
      var i = S.persons.findIndex(function (o) { return o.id === p.id; });
      if (i >= 0) { p.profile = S.persons[i].profile || p.profile; S.persons[i] = p; } else S.persons.push(p);
      save(); closeTop(); render(true); renderDrawerScope(); toast('Saved');
      if (onSaved) onSaved(p);
    };
    if ($('#pf_del', body)) $('#pf_del', body).onclick = function () { closeTop(); deleteProfileFlow(p.id); };
  }, '', { size: 'form' });
}
