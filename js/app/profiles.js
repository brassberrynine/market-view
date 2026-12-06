/* MarketView · Profiles, Documents, PAN / Aadhaar review (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function openProfile(pid) {
  requirePin('Profiles hold PAN, Aadhaar and bank details.', function () {
    var p = person(pid); if (!p) return;
    openSheet(p.name + ' · profile', function (body, entry) {
      function draw() {
        p = person(pid); if (!p) return closeTop();
        var f = p.profile || {};
        var x = '<div class="card prof-head"><div class="avatar lg" style="background:' + esc(p.color || '#999') + '">' + esc(initials(p.name)) + '</div><div class="grow"><div class="li-title">' + esc(f.fullName || p.name) + entityBadge(p) + '</div><div class="li-sub">' + esc([p.entity, p.relation].filter(Boolean).join(' · ')) + '</div></div><button class="btn sm" id="pr_edit">✎ Edit</button><button class="btn sm ghost" id="pr_scan">📷 Scan PAN / Aadhaar</button><input type="file" id="pr_scanIn" accept="application/pdf,image/*" hidden></div>';
        x += '<div class="card"><h3>Personal</h3><div class="kvs">' + kv('Full name', txt(f.fullName)) + kv('Father’s name', txt(f.fatherName)) + kv('Gender', txt(f.gender)) + kv('Entity type', txt(p.entity)) + kv('Relation', txt(p.relation)) + kv(p.entity === 'HUF' ? 'Karta' : 'Date of birth', txt(p.entity === 'HUF' ? f.karta : (f.dob ? C.fmtDate(f.dob) : ''))) + kv('Phone', f.phone ? '<a href="tel:' + esc(f.phone) + '">' + esc(f.phone) + '</a>' : txt('')) + kv('Email', f.email ? '<a href="mailto:' + esc(f.email) + '">' + esc(f.email) + '</a>' : txt('')) + '</div>' + kv('Address', txt(f.address)) + '</div>';
        x += '<div class="card"><h3>IDs <span class="muted small">tap to reveal</span></h3><div class="kvs">' + kv('PAN', maskedHtml(f.pan, 'pan')) + kv('Aadhaar', maskedHtml(f.aadhaar, 'aadhaar')) + (f.ckyc ? kv('CKYC', maskedHtml(f.ckyc)) : '') + '</div></div>';
        x += '<div class="card"><h3>Bank accounts</h3>' + ((f.banks || []).length ? f.banks.map(function (b) { return '<div class="sub-card"><b>' + esc(b.bank || 'Bank') + '</b>' + (b.type ? ' <span class="badge">' + esc(b.type) + '</span>' : '') + '<div class="kvs">' + kv('Account no.', maskedHtml(b.acct)) + kv('IFSC', txt(b.ifsc)) + kv('Branch', txt(b.branch)) + '</div></div>'; }).join('') : '<div class="muted small">None added.</div>') + '</div>';
        x += '<div class="card"><h3>Demat / broker accounts</h3>' + ((f.demats || []).length ? f.demats.map(function (d) { return '<div class="sub-card"><b>' + esc(d.broker || 'Broker') + '</b><div class="kvs">' + kv('Client ID', maskedHtml(d.clientId)) + kv('DP / BO ID', maskedHtml(d.boId)) + kv('Depository', txt(d.dp)) + '</div></div>'; }).join('') : '<div class="muted small">None added.</div>') + '</div>';
        var pfs = personFolders(pid);
        x += '<div class="card"><h3>Broker accounts · sub-folders <span class="muted small">DP ID, Client ID</span></h3>' + (pfs.length ? pfs.map(function (m) { return '<div class="sub-card"><b>' + esc(folderLabel(m, p)) + '</b>' + (m.broker && brokerShort(m.broker) !== folderLabel(m, p) ? ' <span class="badge">' + esc(brokerShort(m.broker)) + '</span>' : '') + '<div class="kvs">' + (showDemat(m) ? kv('Depository', txt(m.depository || (m.dpId ? (/^IN/i.test(m.dpId) ? 'NSDL' : 'CDSL') : ''))) + kv('DP ID', txt(m.dpId)) + kv('Client ID', maskedHtml(m.dpClientId)) : '') + (m.clientId ? kv('Trading / UCC code', maskedHtml(m.clientId)) : '') + '</div><button type="button" class="btn sm ghost" data-pfdm="' + esc(m.id) + '">✎ Edit DP ID / broker</button></div>'; }).join('') : '<div class="muted small">No sub-folders yet.</div>') + '</div>';
        var pmf = C.summarize(S, ctx(), { memberIds: pfs.map(function (m) { return m.id; }) }).rows.filter(function (r) { return r.type === 'mf'; });
        if (pmf.length) x += '<div class="card"><h3>Mutual funds by broker / platform</h3>' + platformGroups(pmf).map(function (g) { return '<div class="sub-card"><b>' + esc(g.label) + '</b> <span class="muted small">' + g.n + (g.n === 1 ? ' scheme' : ' schemes') + ' · ' + C.fmtShort(g.val) + '</span><div class="small">' + g.rows.map(function (r) { return esc(r.name) + (r.h.folio ? ' <span class="muted">· Folio ' + esc(r.h.folio) + '</span>' : ''); }).join('<br>') + '</div></div>'; }).join('') + '</div>';
        var n = f.nominee || {};
        x += '<div class="card"><h3>Nominee</h3><div class="kvs">' + kv('Name', txt(n.name)) + kv('Relation', txt(n.relation)) + kv('Phone', txt(n.phone)) + kv('Share', txt(n.share)) + '</div></div>';
        x += '<div class="card"><h3>Insurance &amp; notes</h3>' + kv('Insurance', '<div class="pre">' + txt(f.insurance) + '</div>') + kv('Other notes', '<div class="pre">' + txt(f.notes) + '</div>') + '</div>';
        x += '<div class="card"><h3>Documents <span class="muted small">stored only on this device</span></h3><div id="docList" class="muted small">Loading…</div><button class="btn ghost block mt" id="docAdd">📎 Attach image / PDF</button><input type="file" id="docIn" accept="image/*,application/pdf" multiple hidden></div>';
        x += '<p class="hint">🔒 Profile details and documents never leave this device. ' + (S.settings.pin ? 'Protected by your app PIN (locks again after 5 minutes).' : 'Set an app PIN in Settings → Security to require it before profiles open.') + '</p>';
        body.innerHTML = x;
        bindMasks(body);
        $('#pr_edit', body).onclick = function () { profileForm(pid); };
        $$('[data-pfdm]', body).forEach(function (b) { b.onclick = function () { editSubFolder(b.getAttribute('data-pfdm')); }; });
        $('#pr_scan', body).onclick = function () { $('#pr_scanIn', body).click(); };
        $('#pr_scanIn', body).onchange = function (e) { var fl = (e.target.files || [])[0]; e.target.value = ''; if (fl) scanIdCard(pid, fl); };
        $('#docAdd', body).onclick = function () { $('#docIn', body).click(); };
        $('#docIn', body).onchange = function (e) { addDocs(pid, Array.prototype.slice.call(e.target.files || [])).then(loadDocs); e.target.value = ''; };
        loadDocs();
      }
      function loadDocs() {
        var box = $('#docList', body); if (!box) return;
        if (!window.Vault) { box.textContent = 'Document storage unavailable.'; return; }
        Vault.listDocs(pid).then(function (l) {
          if (!document.body.contains(box)) return;
          box.classList.remove('muted', 'small');
          box.innerHTML = l.length ? l.map(function (d) { return '<div class="doc"><div class="doc-ic">' + (/^image\//.test(d.type) ? '🖼️' : (/pdf/.test(d.type) ? '📄' : '📎')) + '</div><div class="grow"><div class="li-title">' + esc(d.name) + '</div><div class="li-sub">' + fmtSize(d.size || 0) + ' · ' + fmtDay(d.added) + '</div></div><button class="icon-btn sm" data-doc-view="' + esc(d.id) + '" aria-label="View">👁</button><button class="icon-btn sm" data-doc-dl="' + esc(d.id) + '" aria-label="Download">⬇</button><button class="icon-btn sm danger" data-doc-del="' + esc(d.id) + '" aria-label="Delete">🗑</button></div>'; }).join('') : '<div class="muted small">No documents yet (PAN card, Aadhaar, passbook, policy…).</div>';
          $$('[data-doc-view]', box).forEach(function (b) { b.onclick = function () { viewDoc(b.getAttribute('data-doc-view')); }; });
          $$('[data-doc-dl]', box).forEach(function (b) { b.onclick = function () { downloadDoc(b.getAttribute('data-doc-dl')); }; });
          $$('[data-doc-del]', box).forEach(function (b) { b.onclick = function () { confirmBox('Delete this document from the device?', function () { Vault.delDoc(b.getAttribute('data-doc-del')).then(function () { toast('Document deleted'); loadDocs(); }); }); }; });
        }).catch(function (e) { box.textContent = 'Could not open document storage: ' + e.message; });
      }
      entry.refresh = draw; draw();
    }, '', { size: 'wide' });
  });
}
function addDocs(pid, files) {
  if (!files.length) return Promise.resolve();
  Vault.persist();
  return files.reduce(function (ch, f) {
    return ch.then(function () {
      if (f.size > 25 * 1048576) { toast(f.name + ' is over 25 MB, skipped'); return; }
      return Vault.putDoc({ id: 'd_' + C.uid(), personId: pid, name: f.name || 'document', type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f });
    });
  }, Promise.resolve()).then(function () { toast(files.length + ' document' + (files.length > 1 ? 's' : '') + ' saved on this device'); }).catch(function (e) { toast('Could not save: ' + e.message); });
}
function viewDoc(id) {
  Vault.getDoc(id).then(function (d) {
    if (!d) return;
    var url = URL.createObjectURL(d.blob);
    openSheet(d.name, function (body, entry) {
      body.innerHTML = /^image\//.test(d.type) ? '<img class="doc-img" src="' + url + '" alt="">' : (/pdf/.test(d.type) ? '<iframe class="doc-frame" src="' + url + '" title="document"></iframe><p class="hint">If the PDF does not show here, use Download or Open.</p>' : '<p class="hint">Preview not available.</p>');
      body.innerHTML += '<div class="row mt"><button class="btn ghost grow" id="dv_open">Open in new tab</button><button class="btn grow" id="dv_dl">⬇ Download</button></div>';
      $('#dv_open', body).onclick = function () { window.open(url, '_blank', 'noopener'); };
      $('#dv_dl', body).onclick = function () { downloadDoc(id); };
      entry.onClose = function () { setTimeout(function () { URL.revokeObjectURL(url); }, 60000); };
    }, '', { size: 'wide' });
  });
}
function downloadDoc(id) {
  Vault.getDoc(id).then(function (d) {
    if (!d) return;
    var url = URL.createObjectURL(d.blob), a = document.createElement('a'); a.href = url; a.download = d.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  });
}
function profileForm(pid) {
  var p = person(pid); if (!p) return;
  var f = JSON.parse(JSON.stringify(p.profile || {}));
  f.banks = f.banks || []; f.demats = f.demats || []; f.nominee = f.nominee || {};
  openSheet('Edit profile · ' + p.name, function (body) {
    function rowsHtml() {
      var x = '<div class="section-title">Bank accounts</div>' + f.banks.map(function (b, i) {
        return '<div class="sub-card" data-bank="' + i + '"><div class="grid2">' + fld('Bank', inp('b_bank' + i, b.bank, 'text', 'data-bk="bank"')) + fld('Account type', inp('b_type' + i, b.type, 'text', 'data-bk="type" placeholder="Savings / Current"')) + '</div><div class="grid2">' + fld('Account number', inp('b_acct' + i, b.acct, 'text', 'data-bk="acct" inputmode="numeric" autocomplete="off"')) + fld('IFSC', inp('b_ifsc' + i, b.ifsc, 'text', 'data-bk="ifsc" autocapitalize="characters"')) + '</div>' + fld('Branch', inp('b_br' + i, b.branch, 'text', 'data-bk="branch"')) + '<button type="button" class="btn sm danger" data-rm-bank="' + i + '">Remove</button></div>';
      }).join('') + '<button type="button" class="btn sm ghost" id="addBank">+ Add bank account</button>';
      x += '<div class="section-title">Demat / broker accounts</div>' + f.demats.map(function (d, i) {
        return '<div class="sub-card" data-demat="' + i + '"><div class="grid2">' + fld('Broker', inp('d_br' + i, d.broker, 'text', 'data-dk="broker" list="brokerList"')) + fld('Depository', '<select data-dk="dp"><option value="">—</option><option' + (d.dp === 'CDSL' ? ' selected' : '') + '>CDSL</option><option' + (d.dp === 'NSDL' ? ' selected' : '') + '>NSDL</option></select>') + '</div><div class="grid2">' + fld('Client ID', inp('d_cid' + i, d.clientId, 'text', 'data-dk="clientId" autocomplete="off"')) + fld('DP / BO ID', inp('d_bo' + i, d.boId, 'text', 'data-dk="boId" autocomplete="off"')) + '</div><button type="button" class="btn sm danger" data-rm-demat="' + i + '">Remove</button></div>';
      }).join('') + '<button type="button" class="btn sm ghost" id="addDemat">+ Add demat account</button>';
      return x;
    }
    function collect() {
      $$('[data-bank]', body).forEach(function (c) { var b = f.banks[+c.getAttribute('data-bank')]; $$('[data-bk]', c).forEach(function (i) { b[i.getAttribute('data-bk')] = i.value.trim(); }); });
      $$('[data-demat]', body).forEach(function (c) { var d = f.demats[+c.getAttribute('data-demat')]; $$('[data-dk]', c).forEach(function (i) { d[i.getAttribute('data-dk')] = i.value.trim(); }); });
    }
    function draw() {
      var x = '<datalist id="brokerList">' + C.brokerLabels().map(function (b) { return '<option value="' + esc(b) + '">'; }).join('') + '</datalist>';
      x += '<div class="card soft scan-box"><b>📷 Fill from PAN / Aadhaar</b><div class="hint">Photo or PDF of the card. Read on this device (nothing is uploaded); you check every field before it is saved.</div><button type="button" class="btn sm mt" id="pr_scanF">Choose photo / PDF</button><input type="file" id="pr_scanFIn" accept="application/pdf,image/*" hidden></div>';
      x += fld('Full name', inp('pr_full', f.fullName || p.name));
      x += '<div class="grid2">' + fld('Father’s name', inp('pr_father', f.fatherName)) + fld('Gender', '<select id="pr_gender"><option value="">—</option>' + ['Male', 'Female', 'Transgender'].map(function (o) { return '<option' + (f.gender === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>') + '</div>';
      x += '<div class="grid2">' + (p.entity === 'HUF' ? fld('Karta', inp('pr_karta', f.karta)) : fld('Date of birth', inp('pr_dob', f.dob, 'date'))) + fld('Phone', inp('pr_phone', f.phone, 'tel')) + '</div>';
      x += fld('Email', inp('pr_email', f.email, 'email'));
      x += fld('Address', '<textarea id="pr_addr" class="short">' + esc(f.address || '') + '</textarea>');
      x += '<div class="grid2">' + fld('PAN', inp('pr_pan', f.pan, 'text', 'autocapitalize="characters" autocomplete="off" maxlength="10"')) + fld('Aadhaar', inp('pr_aad', f.aadhaar, 'text', 'inputmode="numeric" autocomplete="off" maxlength="14"')) + '</div>';
      x += rowsHtml();
      x += '<div class="section-title">Nominee</div><div class="grid2">' + fld('Name', inp('pr_nn', f.nominee.name)) + fld('Relation', inp('pr_nr', f.nominee.relation)) + '</div><div class="grid2">' + fld('Phone', inp('pr_np', f.nominee.phone, 'tel')) + fld('Share %', inp('pr_ns', f.nominee.share)) + '</div>';
      x += fld('Insurance (policies, insurer, policy no., sum assured, renewal)', '<textarea id="pr_ins" class="short">' + esc(f.insurance || '') + '</textarea>');
      x += fld('Other notes', '<textarea id="pr_notes" class="short">' + esc(f.notes || '') + '</textarea>');
      x += '<div class="sticky-save"><button class="btn block" id="pr_save">Save profile</button></div>';
      body.innerHTML = x;
      $('#addBank', body).onclick = function () { collect(); f.banks.push({}); keep(); };
      $('#pr_scanF', body).onclick = function () { $('#pr_scanFIn', body).click(); };
      $('#pr_scanFIn', body).onchange = function (e) {
        var fl = (e.target.files || [])[0]; e.target.value = ''; if (!fl) return;
        collect(); top();
        // scan into this unsaved form: the review sheet writes to the profile, then the form reloads from it
        var before = JSON.stringify(p.profile || {});
        scanIdCard(pid, fl);
        var iv = setInterval(function () { if (!document.body.contains(body)) return clearInterval(iv); if (JSON.stringify(p.profile || {}) !== before) { clearInterval(iv); ['fullName', 'fatherName', 'dob', 'gender', 'pan', 'aadhaar', 'address'].forEach(function (k) { if (p.profile[k]) f[k] = p.profile[k]; }); keep(); } }, 500);
        setTimeout(function () { clearInterval(iv); }, 10 * 60000);
      };
      $('#addDemat', body).onclick = function () { collect(); f.demats.push({}); keep(); };
      $$('[data-rm-bank]', body).forEach(function (b) { b.onclick = function () { collect(); f.banks.splice(+b.getAttribute('data-rm-bank'), 1); keep(); }; });
      $$('[data-rm-demat]', body).forEach(function (b) { b.onclick = function () { collect(); f.demats.splice(+b.getAttribute('data-rm-demat'), 1); keep(); }; });
      $('#pr_save', body).onclick = function () {
        collect(); top();
        var pan = (f.pan || '').toUpperCase();
        if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return toast('PAN looks wrong (format ABCDE1234F)');
        var aad = (f.aadhaar || '').replace(/\D/g, '');
        if (aad && aad.length !== 12) return toast('Aadhaar must be 12 digits');
        f.pan = pan; f.aadhaar = aad ? aad.replace(/(\d{4})(?=\d)/g, '$1 ') : '';
        f.banks = f.banks.filter(function (b) { return b.bank || b.acct; }); f.demats = f.demats.filter(function (d) { return d.broker || d.clientId || d.boId; });
        p.profile = f; save(); closeTop(); toast('Profile saved on this device');
        var tp = sheetStack[sheetStack.length - 1]; if (tp && tp.refresh) tp.refresh();
      };
    }
    function top() {
      var g = function (id) { var e = $('#' + id, body); return e ? e.value.trim() : undefined; };
      f.fullName = g('pr_full'); if (g('pr_father') !== undefined) f.fatherName = g('pr_father'); if (g('pr_gender') !== undefined) f.gender = g('pr_gender'); if (g('pr_dob') !== undefined) f.dob = g('pr_dob'); if (g('pr_karta') !== undefined) f.karta = g('pr_karta');
      f.phone = g('pr_phone'); f.email = g('pr_email'); f.address = g('pr_addr'); f.pan = g('pr_pan'); f.aadhaar = g('pr_aad');
      f.nominee = { name: g('pr_nn'), relation: g('pr_nr'), phone: g('pr_np'), share: g('pr_ns') }; f.insurance = g('pr_ins'); f.notes = g('pr_notes');
    }
    function keep() { top(); var y = body.scrollTop; draw(); body.scrollTop = y; }
    draw();
  }, '', { size: 'form' });
}

// ---------------- Profiles screen ----------------
function maskMid(v, keepA, keepB) { v = String(v || ''); if (!v) return ''; if (v.length <= keepA + keepB) return v; return v.slice(0, keepA) + '••••' + v.slice(v.length - keepB); }
function renderProfiles(el) {
  var x = '<div class="card soft hint">🔒 Personal profiles: name, date of birth, PAN, Aadhaar, bank & demat accounts, nominee and documents for every person. Stored only on this device' + (S.settings.pin ? ', opened with your app PIN.' : '. Set an app PIN in Settings › Security to lock them.') + '</div><div class="dgrid">';
  (S.persons || []).forEach(function (p) {
    var f = p.profile || {}, banks = (f.banks || []).length;
    var filled = ['fullName', 'dob', 'pan', 'aadhaar', 'phone'].filter(function (k) { return f[k]; }).length + (banks ? 1 : 0);
    x += '<div class="card prof-card"><div class="pc-head"><div class="avatar lg" style="background:' + esc(p.color || '#999') + '">' + esc(initials(p.name)) + '</div><div class="grow"><div class="li-title">' + esc(f.fullName || p.name) + '</div><div class="li-sub">' + esc([p.relation, p.entity && p.entity !== 'Individual' ? p.entity : ''].filter(Boolean).join(' · ') || 'Person') + '</div>' +
      '<div class="prog mt"><i style="width:' + Math.round(filled / 6 * 100) + '%"></i></div><small class="muted">Profile ' + Math.round(filled / 6 * 100) + '% complete</small></div></div>' +
      '<div class="kvs">' + kv('Date of birth', f.dob ? '••/••/' + String(f.dob).slice(0, 4) : '<span class="muted">—</span>') + kv('PAN', f.pan ? esc(maskMid(f.pan, 2, 1)) : '<span class="muted">—</span>') + kv('Aadhaar', f.aadhaar ? '•••• ' + esc(String(f.aadhaar).replace(/\D/g, '').slice(-4)) : '<span class="muted">—</span>') + kv('Bank accounts', banks ? String(banks) : '<span class="muted">—</span>') + '</div>' +
      '<div class="pc-actions"><button class="btn sm" data-pf-open="' + esc(p.id) + '">🔒 Open</button><button class="btn sm ghost" data-pf-edit="' + esc(p.id) + '">✏️ Edit</button><button class="btn sm ghost" data-pf-scan="' + esc(p.id) + '">📷 Scan PAN / Aadhaar</button></div></div>';
  });
  x += '</div><button class="btn ghost block" id="pfAdd">+ Add person / entity</button><input type="file" id="pfScanIn" accept="application/pdf,image/*" hidden>';
  el.innerHTML = x;
  $$('[data-pf-open]', el).forEach(function (b) { b.onclick = function () { openProfile(b.getAttribute('data-pf-open')); }; });
  $$('[data-pf-edit]', el).forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-pf-edit'); requirePin('Profiles hold PAN, Aadhaar and bank details.', function () { profileForm(id); }); }; });
  var scanFor = null, inp2 = $('#pfScanIn', el);
  $$('[data-pf-scan]', el).forEach(function (b) { b.onclick = function () { scanFor = b.getAttribute('data-pf-scan'); requirePin('Scanning adds ID details to the profile.', function () { inp2.click(); }); }; });
  inp2.onchange = function (e) { var f = (e.target.files || [])[0]; e.target.value = ''; if (f && scanFor) scanIdCard(scanFor, f); };
  $('#pfAdd', el).onclick = function () { personForm(null, function () { render(); }); };
}
function parseIdText(t) {
  var s = String(t || ''), flat = s.replace(/\s+/g, ' '), r = {};
  var pan = flat.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/); if (pan) r.pan = pan[0];
  var aad = flat.match(/\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b/); if (aad) r.aadhaar = aad[0].replace(/\D/g, '');
  var dob = flat.match(/(DOB|D\.O\.B|Date of Birth|Birth|जन्म)[^0-9]{0,20}(\d{2})[\/\-.](\d{2})[\/\-.](\d{4})/i) || flat.match(/\b(\d{2})\/(\d{2})\/(19\d{2}|20\d{2})\b/);
  if (dob) { var d = dob.length === 5 ? [dob[2], dob[3], dob[4]] : [dob[1], dob[2], dob[3]]; r.dob = d[2] + '-' + d[1] + '-' + d[0]; }
  var yob = !r.dob && flat.match(/(Year of Birth|YOB)[^0-9]{0,6}(\d{4})/i); if (yob) r.yob = yob[2];
  return r;
}
function scanIdCard(pid, file) {
  var p = person(pid); if (!p) return;
  toast('Reading ' + (file.name || 'ID card') + '…');
  var save2 = function () {
    if (!window.Vault) return Promise.resolve();
    Vault.persist();
    return Vault.putDoc({ id: 'd_' + C.uid(), personId: pid, folder: 'ID proofs', name: (p.name + ' ID ' + fmtLocal(new Date())).replace(/\s+/g, ' ') + (/pdf/i.test(file.type) ? '.pdf' : ((file.name || '').match(/\.\w+$/) || ['.jpg'])[0]), type: file.type, size: file.size, added: Date.now(), blob: file });
  };
  fileToText(file, function (m) { toast(m); }).then(function (text) {
    var r = parseIdDoc(text);
    if (!r.pan && !r.aadhaar && !r.name && !r.dob) toast('Could not read the card clearly · fill the details by hand or try a sharper photo');
    openIdReview(pid, r, text, file, save2);
  }).catch(function (e) { save2().then(function () { toast(e.message + ' · card saved in Documents'); }); });
}

// ---------------- Documents screen ----------------
var DOC_FOLDERS = ['FD receipts', 'ID proofs', 'Bank', 'Insurance', 'Tax / ITR', 'Property', 'Statements', 'Other'];
var docFilter = { folder: '', person: '' }, docsUnlocked = false;
function docFolderOf(d) { return d.folder || (d.holdingId ? 'FD receipts' : 'Profile documents'); }
function renderDocs(el) {
  if (S.settings.pin && S.settings.pin.hash && !docsUnlocked) {
    el.innerHTML = '<div class="card empty"><div class="em">🔒</div><b>Documents are locked</b><p>FD receipts, ID proofs and other files are protected by your app PIN.</p><button class="btn" id="docUnlock">Unlock</button></div>';
    $('#docUnlock', el).onclick = function () { requirePin('Documents hold ID proofs and receipts.', function () { docsUnlocked = true; setTimeout(function () { docsUnlocked = false; }, 5 * 60000); render(); }); };
    return;
  }
  el.innerHTML = '<div class="card"><div class="muted small">Loading documents…</div></div>';
  if (!window.Vault) { el.innerHTML = '<div class="card">Document storage is not available in this browser.</div>'; return; }
  Vault.listDocs().then(function (all) {
    if (tab !== 'docs') return;
    all = all.filter(function (d) { return !d.trashAt; });
    var folders = {}; all.forEach(function (d) { var k = docFolderOf(d); (folders[k] = folders[k] || []).push(d); });
    var names = Object.keys(folders).sort(function (a, b) { return (DOC_FOLDERS.indexOf(a) + 99) % 99 - (DOC_FOLDERS.indexOf(b) + 99) % 99 || a.localeCompare(b); });
    var list = all.filter(function (d) { return (!docFilter.folder || docFolderOf(d) === docFilter.folder) && (!docFilter.person || d.personId === docFilter.person); });
    var total = all.reduce(function (s, d) { return s + (d.size || 0); }, 0);
    var x = '<div class="card hero"><div class="lbl">Documents · stored only on this device</div><div class="big">' + all.length + ' file' + (all.length === 1 ? '' : 's') + '</div><div class="hero-status"><div class="pstat">' + (total / 1048576).toFixed(1) + ' MB · ' + names.length + ' folder' + (names.length === 1 ? '' : 's') + '</div></div></div>';
    x += '<div class="folder-grid">' + ['<button type="button" class="folder-tile' + (!docFilter.folder ? ' on' : '') + '" data-df=""><span>🗂️</span><b>All</b><small>' + all.length + '</small></button>'].concat(names.map(function (n) { return '<button type="button" class="folder-tile' + (docFilter.folder === n ? ' on' : '') + '" data-df="' + esc(n) + '"><span>' + (n === 'FD receipts' ? '🏦' : n === 'ID proofs' ? '🪪' : '📁') + '</span><b>' + esc(n) + '</b><small>' + folders[n].length + '</small></button>'; })).join('') + '</div>';
    x += '<div class="chips mt"><button type="button" class="chip' + (!docFilter.person ? ' on' : '') + '" data-dp="">Everyone</button>' + (S.persons || []).map(function (p) { return '<button type="button" class="chip' + (docFilter.person === p.id ? ' on' : '') + '" data-dp="' + esc(p.id) + '">' + esc(p.name) + '</button>'; }).join('') + '</div>';
    x += '<div class="card mt">' + (list.length ? list.map(function (d) {
      var p = person(d.personId), hh = d.holdingId && S.holdings.filter(function (q) { return q.id === d.holdingId; })[0];
      return '<div class="doc"><div class="doc-ic">' + (/^image\//.test(d.type) ? '🖼️' : (/pdf/.test(d.type) ? '📄' : '📎')) + '</div><div class="grow"><div class="li-title">' + esc(d.name) + '</div><div class="li-sub">' + esc(docFolderOf(d)) + (p ? ' · ' + esc(p.name) : '') + (hh ? ' · FD ' + esc(hh.bank || '') : '') + ' · ' + ((d.size || 0) / 1024).toFixed(0) + ' KB · ' + fmtLocal(new Date(d.added)) + '</div></div>' +
        '<button class="icon-btn" data-dv="' + esc(d.id) + '" aria-label="View">👁</button><button class="icon-btn" data-dm="' + esc(d.id) + '" aria-label="More">⋯</button></div>';
    }).join('') : '<div class="muted small">No documents here yet.</div>') + '</div>';
    x += '<div class="row wrap-gap"><button class="btn" id="docUp">📎 Add document</button><button class="btn ghost" id="docCam">📷 Camera</button></div><input type="file" id="docIn2" accept="application/pdf,image/*" multiple hidden><input type="file" id="docCam2" accept="image/*" capture="environment" hidden>';
    el.innerHTML = x;
    $$('[data-df]', el).forEach(function (b) { b.onclick = function () { docFilter.folder = b.getAttribute('data-df'); render(true); }; });
    $$('[data-dp]', el).forEach(function (b) { b.onclick = function () { docFilter.person = b.getAttribute('data-dp'); render(true); }; });
    $$('[data-dv]', el).forEach(function (b) { b.onclick = function () { viewDoc(b.getAttribute('data-dv')); }; });
    $$('[data-dm]', el).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-dm');
        picker('Document', [{ label: '⬇ Download', value: 'dl' }, { label: '📁 Move to folder…', value: 'mv' }, { label: '🗑 Delete', value: 'del' }], function (v) {
          if (v === 'dl') downloadDoc(id);
          else if (v === 'del') confirmBox('Delete this document from the device?', function () { Vault.delDoc(id).then(function () { toast('Deleted'); render(true); }); });
          else if (v === 'mv') picker('Move to', DOC_FOLDERS.map(function (f) { return { label: f, value: f }; }), function (f) { Vault.getDoc(id).then(function (d) { d.folder = f; return Vault.putDoc(d); }).then(function () { toast('Moved to ' + f); render(true); }); });
        });
      };
    });
    var upload = function (files) {
      if (!files.length) return;
      picker('Save in folder', DOC_FOLDERS.map(function (f) { return { label: f, value: f, on: f === (docFilter.folder || 'Other') }; }), function (folder) {
        var pickPerson = function (cb) { if (docFilter.person) return cb(docFilter.person); picker('Whose document?', [{ label: 'Family / general', value: '' }].concat((S.persons || []).map(function (p) { return { label: p.name, value: p.id }; })), cb); };
        pickPerson(function (pid) {
          Vault.persist();
          files.reduce(function (ch, f) { return ch.then(function () { if (f.size > 25 * 1048576) { toast(f.name + ' is over 25 MB, skipped'); return; } return Vault.putDoc({ id: 'd_' + C.uid(), personId: pid || '', folder: folder, name: f.name || 'scan.jpg', type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f }); }); }, Promise.resolve())
            .then(function () { toast(files.length + ' saved in ' + folder); render(true); }).catch(function (e) { toast('Could not save: ' + e.message); });
        });
      });
    };
    $('#docUp', el).onclick = function () { $('#docIn2', el).click(); };
    $('#docCam', el).onclick = function () { $('#docCam2', el).click(); };
    ['docIn2', 'docCam2'].forEach(function (id) { $('#' + id, el).onchange = function (e) { var fs = Array.prototype.slice.call(e.target.files || []); e.target.value = ''; upload(fs); }; });
  }).catch(function (e) { el.innerHTML = '<div class="card">Could not open document storage: ' + esc(e.message) + '</div>'; });
}

// ---------------- PAN / Aadhaar: extract, review and edit before saving ----------------
function cleanOcrLine(l) { return String(l || '').replace(/[|\\_~`"“”‘’<>{}\[\]]/g, ' ').replace(/\s{2,}/g, ' ').trim(); }
function isNameLine(l) { return /^[A-Z][A-Za-z.' ]{2,40}$/.test(l) && !/(INCOME|TAX|DEPARTMENT|GOVT|GOVERNMENT|INDIA|PERMANENT|ACCOUNT|NUMBER|CARD|SIGNATURE|FATHER|NAME|DATE|BIRTH|UNIQUE|AUTHORITY|AADHAAR|ENROL|MALE|FEMALE|DOB|YEAR|ADDRESS|HELP|WWW|VID|ISSUE)/i.test(l) && l.replace(/[^A-Za-z]/g, '').length >= 3; }
function parseIdDoc(text) {
  var s = String(text || ''), lines = s.split(/\r?\n/).map(cleanOcrLine).filter(Boolean), flat = lines.join(' '), r = parseIdText(s);
  var up = flat.toUpperCase();
  r.kind = /INCOME\s*TAX|PERMANENT\s*ACCOUNT/.test(up) || (r.pan && !r.aadhaar) ? 'pan' : (/AADHAAR|UNIQUE\s*IDENTIFICATION|आधार|ENROL/.test(up) || r.aadhaar ? 'aadhaar' : '');
  // PAN: O/0 and I/1 mix-ups in the number part
  if (!r.pan) { var pm = up.replace(/[^A-Z0-9 ]/g, ' ').match(/\b([A-Z]{5})([0-9OIL]{4})([A-Z])\b/); if (pm) r.pan = pm[1] + pm[2].replace(/O/g, '0').replace(/[IL]/g, '1') + pm[3]; }
  var g = up.match(/\b(FEMALE|MALE|TRANSGENDER)\b|\/\s*(FEMALE|MALE)\b|महिला|पुरुष/); if (g) r.gender = /FEMALE|महिला/.test(g[0]) ? 'Female' : (/TRANS/.test(g[0]) ? 'Transgender' : 'Male');
  var idx = function (re) { for (var i = 0; i < lines.length; i++) if (re.test(lines[i])) return i; return -1; };
  var after = function (i) { if (i < 0) return ''; for (var k = i + 1; k < Math.min(lines.length, i + 4); k++) { var v = lines[k].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (isNameLine(v)) return v; } return ''; };
  var inl = function (re) { var m = flat.match(re); return m ? m[1].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim() : ''; };
  if (r.kind === 'pan') {
    // new PAN: "Name" / "Father's Name" labels; old PAN: name line, father line, then DOB
    r.name = inl(/\bName\s*[:\-]?\s*([A-Z][A-Z .']{2,40})(?=\s+(?:Father|पिता|Date|\d))/) || after(idx(/^(?:नाम\s*\/\s*)?Name\b/i));
    r.father = inl(/Father'?s?\s*Name\s*[:\-]?\s*([A-Z][A-Z .']{2,40})(?=\s+(?:Date|जन्म|\d))/i) || after(idx(/Father/i));
    if (!r.name || !r.father) {
      var gi = idx(/INCOME\s*TAX|GOVT|GOVERNMENT/i), cand = [];
      for (var i = Math.max(0, gi + 1); i < lines.length && cand.length < 3; i++) { var v = lines[i].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (/\d{2}[\/\-.]\d{2}[\/\-.]\d{4}/.test(lines[i])) break; if (isNameLine(v) && v === v.toUpperCase()) cand.push(v); }
      if (!r.name && cand[0]) r.name = cand[0]; if (!r.father && cand[1] && cand[1] !== r.name) r.father = cand[1];
    }
  } else if (r.kind === 'aadhaar') {
    // front: name is the English line just above "DOB / Year of Birth"; S/O, D/O, W/O, C/O give the father / guardian
    var di = idx(/(DOB|D\.O\.B|Date of Birth|Year of Birth|YOB|जन्म)/i);
    for (var j = di - 1; j >= Math.max(0, di - 3); j--) { var v2 = lines[j].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (isNameLine(v2)) { r.name = v2; break; } }
    var so = flat.match(/\b(S\/O|D\/O|W\/O|C\/O|Son of|Daughter of|Wife of|Care of)\s*[:,]?\s*([A-Z][A-Za-z .']{2,40}?)(?=,|\s{2}|\s\d|$)/i); if (so) { r.father = so[2].trim(); r.relWord = so[1].toUpperCase(); }
    // back: Address: … up to the PIN code
    var am = flat.match(/Address\s*[:\-]?\s*(.{10,260}?\b\d{6}\b)/i);
    if (am) r.address = am[1].replace(/\b(S\/O|D\/O|W\/O|C\/O)\s*[:,]?\s*[A-Za-z .']+,\s*/i, '').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
  }
  var stripLbl = function (v) { return String(v || '').replace(/\s+(date|of birth|birth|father'?s?|name|signature|dob|permanent|account|number|card|gender|male|female)\b.*$/i, '').trim(); };
  r.name = stripLbl(r.name); r.father = stripLbl(r.father);
  if (r.name) r.name = titleCase(r.name); else delete r.name; if (r.father) r.father = titleCase(r.father); else delete r.father;
  return r;
}
function maskAadhaar(a) { var d = String(a || '').replace(/\D/g, ''); return d.length === 12 ? 'XXXX XXXX ' + d.slice(-4) : a || ''; }
function fmtAadhaar(a) { var d = String(a || '').replace(/\D/g, ''); return d ? d.replace(/(\d{4})(?=\d)/g, '$1 ') : ''; }
// review sheet: every field editable, a tick per field to choose what goes into the profile
function openIdReview(pid, r, text, file, saveDoc) {
  var p = person(pid); if (!p) return;
  var f = p.profile || {};
  openSheet('Check details · ' + (r.kind === 'pan' ? 'PAN card' : (r.kind === 'aadhaar' ? 'Aadhaar card' : 'ID card')), function (body) {
    var fields = [
      ['fullName', 'Name (as on card)', r.name || '', 'text'],
      ['fatherName', r.relWord && r.relWord !== 'S/O' && r.relWord !== 'D/O' ? 'Guardian / spouse name (' + r.relWord + ')' : 'Father’s name', r.father || '', 'text'],
      ['dob', 'Date of birth', r.dob || '', 'date'],
      ['gender', 'Gender', r.gender || '', 'select'],
      ['pan', 'PAN', r.pan || '', 'text'],
      ['aadhaar', 'Aadhaar number', r.aadhaar || '', 'aadhaar'],
      ['address', 'Address', r.address || '', 'textarea']
    ];
    if (p.entity === 'HUF') fields = fields.filter(function (x) { return x[0] !== 'dob' && x[0] !== 'gender' && x[0] !== 'aadhaar'; });
    var x = '<div class="card soft hint">🔒 Read on this device only, nothing was uploaded. Check each field, correct anything the scanner misread, untick what should not be saved.</div>';
    fields.forEach(function (fd) {
      var k = fd[0], v = fd[2], had = f[k] ? String(f[k]) : '', on = !!v;
      var input;
      if (fd[3] === 'select') input = '<select data-idf="' + k + '"><option value="">—</option>' + ['Male', 'Female', 'Transgender'].map(function (o) { return '<option' + (v === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
      else if (fd[3] === 'textarea') input = '<textarea class="short" data-idf="' + k + '">' + esc(v) + '</textarea>';
      else if (fd[3] === 'aadhaar') input = '<div class="row gap"><input type="text" class="grow" data-idf="aadhaar" data-real="' + esc(v) + '" value="' + esc(maskAadhaar(v)) + '" inputmode="numeric" autocomplete="off" readonly><button type="button" class="btn sm ghost" id="aadShow">👁 Show</button></div>';
      else input = '<input type="' + fd[3] + '" data-idf="' + k + '" value="' + esc(v) + '"' + (k === 'pan' ? ' autocapitalize="characters" maxlength="10"' : '') + ' autocomplete="off">';
      x += '<div class="field id-f"><label><input type="checkbox" data-idon="' + k + '"' + (on ? ' checked' : '') + '> ' + esc(fd[1]) + (had && v && had.replace(/\s/g, '') !== String(v).replace(/\s/g, '') ? ' <span class="badge warn">replaces saved</span>' : '') + (!v ? ' <span class="muted small">not found, type it if you like</span>' : '') + '</label>' + input + '</div>';
    });
    x += '<details class="mt"><summary>Text read from the card</summary><div class="pre small">' + esc(String(text || '').slice(0, 2500)) + '</div></details>';
    x += '<div class="sticky-save row gap"><button class="btn ghost grow" id="idDocOnly">Only save the card</button><button class="btn grow" id="idSave">Save to profile</button></div>';
    body.innerHTML = x;
    var ai = $('[data-idf="aadhaar"]', body), shown = false;
    if (ai) {
      $('#aadShow', body).onclick = function () {
        shown = !shown;
        if (shown) { ai.readOnly = false; ai.value = fmtAadhaar(ai.getAttribute('data-real')); this.textContent = '🙈 Hide'; }
        else { ai.setAttribute('data-real', ai.value.replace(/\D/g, '')); ai.value = maskAadhaar(ai.getAttribute('data-real')); ai.readOnly = true; this.textContent = '👁 Show'; }
      };
      ai.addEventListener('input', function () { ai.setAttribute('data-real', ai.value.replace(/\D/g, '')); var cb = $('[data-idon="aadhaar"]', body); if (cb) cb.checked = true; });
    }
    $$('[data-idf]', body).forEach(function (i) { if (i !== ai) i.addEventListener('input', function () { var cb = $('[data-idon="' + i.getAttribute('data-idf') + '"]', body); if (cb) cb.checked = !!i.value.trim(); }); });
    $('#idDocOnly', body).onclick = function () { closeTop(); saveDoc().then(function () { toast('Card saved in Documents › ID proofs'); render(true); }); };
    $('#idSave', body).onclick = function () {
      var out = {};
      $$('[data-idon]', body).forEach(function (cb) { if (!cb.checked) return; var k = cb.getAttribute('data-idon'), i = $('[data-idf="' + k + '"]', body); if (!i) return; out[k] = k === 'aadhaar' ? String(i.getAttribute('data-real') || i.value).replace(/\D/g, '') : i.value.trim(); });
      if (out.pan) { out.pan = out.pan.toUpperCase().replace(/\s/g, ''); if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(out.pan)) return toast('PAN looks wrong (format ABCDE1234F)'); }
      if (out.aadhaar !== undefined && out.aadhaar !== '') { if (out.aadhaar.length !== 12) return toast('Aadhaar must be 12 digits'); out.aadhaar = fmtAadhaar(out.aadhaar); }
      var keys = Object.keys(out).filter(function (k) { return out[k]; });
      if (!keys.length) return toast('Nothing ticked to save');
      p.profile = p.profile || {}; keys.forEach(function (k) { p.profile[k] = out[k]; });
      save(); closeTop();
      saveDoc().then(function () { toast('Profile updated (' + keys.length + ' field' + (keys.length === 1 ? '' : 's') + ') · card saved in Documents › ID proofs'); render(true); var tp = sheetStack[sheetStack.length - 1]; if (tp && tp.refresh) tp.refresh(); });
    };
  }, '', { size: 'form' });
}
