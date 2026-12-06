/* MarketView · scanner / OCR, FD receipt reading, FD holder and folder (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/fdparse.js and js/fdocr.js; pdf.js and Tesseract load when used. */
'use strict';
function readPdf(f) { return need('pdfjs').then(function () { return readPdf0(f); }); } /* 3.13: pdf.js loads on first use */ function readPdf0(f) {
  var lib = window.pdfjsLib;
  if (!lib) return Promise.reject(new Error('PDF reader not loaded'));
  lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  return readAsArrayBuffer(f).then(function (buf) {
    var task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
    task.onPassword = function (cb, reason) {
      var pw = window.prompt(reason === 2 ? 'Wrong password. Try again (CAS password is usually PAN in caps, or as set by you):' : 'This PDF is password-protected. Enter password (for CAS: usually your PAN in capitals):');
      if (pw === null) { task.destroy(); return; }
      cb(pw);
    };
    return task.promise;
  }).then(function (pdf) {
    var pages = [];
    for (var i = 1; i <= pdf.numPages; i++) pages.push(i);
    return pool(pages, 2, function (n) { return pdf.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { return C.pdfItemsToLines(tc.items); }); })
      .then(function (res) { var all = []; res.forEach(function (r) { if (Array.isArray(r)) all = all.concat(r); }); return all; });
  });
}

// ---------------- scanner ----------------
// OCR engine (tesseract.js) is bundled in lib/ocr and loaded only when you scan; cached for offline use after the first scan
var OCR_DIR = 'lib/ocr/', ocrLoad = null, ocrWorker = null, ocrProg = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (ocrLoad) return ocrLoad;
  ocrLoad = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = OCR_DIR + 'tesseract.min.js'; s.async = true;
    s.onload = function () { window.Tesseract ? res(window.Tesseract) : rej(new Error('Scanner failed to start')); };
    s.onerror = function () { ocrLoad = null; rej(new Error('Could not load the scanner')); };
    document.head.appendChild(s);
  });
  return ocrLoad;
}
function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  ocrWorker = loadTesseract().then(function (T) {
    var base = new URL(OCR_DIR, location.href).href;
    return T.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: true,
      logger: function (m) { if (ocrProg && m.status === 'recognizing text') ocrProg(Math.round(m.progress * 100)); }
    }).then(function (w) { return Promise.resolve(w.setParameters && w.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' })).then(function () { return w; }, function () { return w; }); });
  });
  ocrWorker.catch(function () { ocrWorker = null; });
  return ocrWorker;
}
// shrink big phone photos before OCR (faster, same accuracy)
function imageToCanvas(file, maxW) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var sc = Math.min(1, (maxW || 2200) / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not open the image')); };
    img.src = url;
  });
}
function ocrCanvas(c, onProg) {
  return getOcrWorker().then(function (w) { ocrProg = onProg; return w.recognize(c); }).then(function (r) { ocrProg = null; return (r && r.data && r.data.text) || ''; });
}
function pdfToCanvases(file, maxPages, scale) { return need('pdfjs').then(function () { return pdfToCanvases0(file, maxPages, scale); }); } function pdfToCanvases0(file, maxPages, scale) {
  var lib = window.pdfjsLib; if (!lib) return Promise.reject(new Error('PDF reader not loaded'));
  lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  return readAsArrayBuffer(file).then(function (buf) {
    var task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
    task.onPassword = function (cb) { var pw = window.prompt('This PDF is password-protected. Enter the password:'); if (pw === null) { task.destroy(); return; } cb(pw); };
    return task.promise;
  }).then(function (pdf) {
    var out = [], n = Math.min(pdf.numPages, maxPages || 3), ch = Promise.resolve();
    for (var i = 1; i <= n; i++) (function (k) {
      ch = ch.then(function () { return pdf.getPage(k); }).then(function (pg) {
        var vp = pg.getViewport({ scale: scale || 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { out.push(c); });
      });
    })(i);
    return ch.then(function () { return out; });
  });
}
// text of a PDF (text layer, or OCR when it is a scanned PDF) or of a photo (OCR)
function fileToText(file, onStatus) {
  onStatus = onStatus || function () { };
  var isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  if (isPdf) {
    onStatus('Reading PDF…');
    return readPdf(file).then(function (lines) {
      var t = (lines || []).join('\n');
      if (t.replace(/\s/g, '').length >= 40) return t;
      onStatus('Scanned PDF · starting scanner…');
      return pdfToCanvases(file, 3).then(function (cs) {
        var all = '', ch = Promise.resolve();
        cs.forEach(function (c, i) { ch = ch.then(function () { return ocrCanvas(c, function (p) { onStatus('Scanning page ' + (i + 1) + ' / ' + cs.length + ' · ' + p + '%'); }); }).then(function (tx) { all += tx + '\n'; }); });
        return ch.then(function () { return all; });
      });
    });
  }
  onStatus('Starting scanner…');
  return imageToCanvas(file).then(function (c) { return ocrCanvas(c, function (p) { onStatus('Scanning photo · ' + p + '%'); }); });
}

// ---------------- FD receipt parsing (2.8.0: moved to js/fdparse.js so it can be tested with node) ----------------
var FP = window.FdParse, BANKS = FP.BANKS, parseFdText = FP.parseFdText, tenureBetween = FP.tenureBetween;

// ---------------- 2.8.1: FD receipt OCR pipeline ----------------
// Phone screenshots of bank advices are small and the values are light grey italic in a table (header row above
// the value row). Raw OCR reads only the bold labels and the FD number. So: 1) upscale 2-3x, grey + contrast
// stretch + darken light grey (js/fdocr.js), read the page; 2) find the FD table's value row, cut it into cells
// at the table borders and read each cell on its own (single-line mode), retrying an empty cell thresholded;
// 3) only if still few fields: a thresholded full-page pass and the sparse-text pass. PDFs: text layer first.
var FO = window.FdOcr;
function fdImageCanvas(file) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var sc = FO.scaleFor(img.width, img.height);
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
      var g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not open the image')); };
    img.src = url;
  });
}
function dataToCanvas(data, w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); return c; }
function ocrRead(src, psm, onProg) {
  return getOcrWorker().then(function (w) {
    return Promise.resolve(w.setParameters({ tessedit_pageseg_mode: String(psm || 3) })).then(function () { ocrProg = onProg || null; return w.recognize(src); })
      .then(function (r) { ocrProg = null; var d = (r && r.data) || {}; return Promise.resolve(psm && psm !== 3 ? w.setParameters({ tessedit_pageseg_mode: '3' }) : null).then(function () { return d; }); },
        function (e) { ocrProg = null; return Promise.resolve(w.setParameters({ tessedit_pageseg_mode: '3' })).then(function () { throw e; }); });
  });
}
// 2.19.17: keep scanning (more passes) until the money fields are found, not just any five fields
function fdComplete(r) { return !!(r && r.bank && r.rate > 0 && r.startDate && r.maturityDate && (r.principal > 0 || r.maturityAmount > 0) && (r.maturityAmount > 0 || (r.principal > 0 && !r.principalDerived))); }
// canvas (photo, or a rendered PDF page) -> OCR text for the FD parser
function fdOcrCanvas(c, onStatus, label) {
  onStatus = onStatus || function () { };
  var W = c.width, H = c.height, orig = c.getContext('2d').getImageData(0, 0, W, H).data;
  var p1 = new Uint8ClampedArray(orig); FO.prep(p1, W, H, { mode: 'stretch' });
  var text = '', lines = [];
  return ocrRead(dataToCanvas(p1, W, H), 3, function (p) { onStatus((label || 'Scanning') + ' · ' + p + '%'); }).then(function (d) {
    text = d.text || ''; lines = d.lines || [];
    var r = parseFdText(text);
    if (r.tableRow && r.principal > 0 && r.maturityAmount > 0 && r.rate > 0 && r.maturityDate) return '';
    var L = FO.valueRowLine(lines);
    if (!L) return '';
    onStatus('Reading the FD table…');
    var lh = Math.max(8, L.bbox.y1 - L.bbox.y0), y0 = Math.max(0, Math.round(L.bbox.y0 - lh * 0.5)), y1 = Math.min(H, Math.round(L.bbox.y1 + lh * 0.5));
    var cells = FO.bandCells(p1, W, H, y0, y1, lh);
    if (cells.length < 3) {
      var band = FO.crop(orig, W, H, { x: 0, y: y0, w: W, h: y1 - y0 }, 2); FO.prep(band.data, band.w, band.h, { mode: 'stretch' });
      return ocrRead(dataToCanvas(band.data, band.w, band.h), 7).then(function (d2) { return 'FD table row: ' + String(d2.text || '').replace(/\n+/g, ' '); });
    }
    var vals = [];
    return cells.reduce(function (ch, cb, i) {
      return ch.then(function () {
        var k = cb.h < 60 ? 2 : 1, cr = FO.crop(orig, W, H, cb, k); FO.prep(cr.data, cr.w, cr.h, { mode: 'stretch' });
        return ocrRead(dataToCanvas(cr.data, cr.w, cr.h), 7).then(function (d3) {
          var t = String(d3.text || '').replace(/\s+/g, ' ').trim();
          if (t) { vals[i] = t; return; }
          var cr2 = FO.crop(orig, W, H, cb, k); FO.prep(cr2.data, cr2.w, cr2.h, { mode: 'binary', thr: 170 });
          return ocrRead(dataToCanvas(cr2.data, cr2.w, cr2.h), 7).then(function (d4) { vals[i] = String(d4.text || '').replace(/\s+/g, ' ').trim(); });
        });
      });
    }, Promise.resolve()).then(function () { return 'FD table row: ' + vals.map(function (v) { return v || ''; }).join(' | '); });
  }).then(function (row) {
    var all = text + (row ? '\n' + row : '');
    if (fdComplete(parseFdText(all))) return all;
    // still thin: thresholded full page, then sparse text (cells anywhere on the page)
    onStatus('Reading the page again…');
    // 2.19.15: dark text only (thr 80) – tables with tinted label cells (Union Bank 'Fixed Deposit Details')
    // are skipped by the scanner after the contrast stretch turns the tint grey
    var pd = new Uint8ClampedArray(orig); FO.prep(pd, W, H, { mode: 'binary', thr: 80 });
    return ocrRead(dataToCanvas(pd, W, H), 3).then(function (d0) {
      all += '\n' + (d0.text || '');
      if (fdComplete(parseFdText(all))) return all;
      return more();
    }, more);
    function more() {
    var p2 = new Uint8ClampedArray(orig); FO.prep(p2, W, H, { mode: 'binary', thr: 215 });
    var pc = dataToCanvas(p2, W, H);
    return ocrRead(pc, 3).then(function (d5) {
      all += '\n' + (d5.text || '');
      if (fdComplete(parseFdText(all))) return all;
      return ocrRead(pc, 11).then(function (d6) { return all + '\n' + (d6.text || ''); });
    }).catch(function () { return all; });
    }
  });
}
// FD receipt file -> text: PDF text layer first (OCR of the rendered pages only when it has too little),
// photos through fdOcrCanvas
function fdFileToText(file, onStatus) {
  onStatus = onStatus || function () { };
  var isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  if (isPdf) {
    onStatus('Reading PDF…');
    return readPdf(file).then(function (lines) { return (lines || []).join('\n'); }, function () { return ''; }).then(function (t) {
      if (t.replace(/\s/g, '').length >= 40 && fdComplete(parseFdText(t))) return t;
      onStatus('Scanned PDF · starting scanner…');
      return pdfToCanvases(file, 2, 3).then(function (cs) {
        var all = t, ch = Promise.resolve();
        cs.forEach(function (c, i) { ch = ch.then(function () { return fdOcrCanvas(c, onStatus, 'Scanning page ' + (i + 1) + ' / ' + cs.length); }).then(function (tx) { all += '\n' + tx; }); });
        return ch.then(function () { return all; });
      });
    });
  }
  onStatus('Starting scanner…');
  return fdImageCanvas(file).then(function (c) { return fdOcrCanvas(c, onStatus, 'Scanning photo'); });
}

// FD form scanner block (called from openForm for type 'fd')
function fdScanHtml(h) {
  var ren = !!h.renewedFrom;
  return '<div class="card soft scan-box' + (ren ? ' ren-box' : '') + '">' + (ren ? '<b>📎 Renewal advice copy</b><div class="hint">Scan or attach the bank’s renewal advice (PDF / photo). The new FD is filled in from it (same person and bank; new principal is usually the old maturity value, new dates) and the copy is saved with both the old and the new FD.</div>' : '<b>📷 Scan FD receipt</b><div class="hint">PDF or photo of the FD receipt / advice. It is read on this device and the details are filled in below; the file is saved in Documents › FD receipts.</div>') +
    '<div class="row mt"><button type="button" class="btn sm grow" id="fd_pick">📄 Choose PDF / photo</button><button type="button" class="btn sm ghost grow" id="fd_camb">📷 Camera</button></div>' +
    '<input type="file" id="fd_file" accept="application/pdf,image/*" hidden><input type="file" id="fd_cam" accept="image/*" capture="environment" hidden>' +
    '<div id="fd_scan_out" class="hint mt"></div><div id="fd_docs" class="mt"></div></div>';
}
function bindFdScan(body, h, st) {
  var out = $('#fd_scan_out', body);
  var setV = function (id, v) { var e = $('#' + id, body); if (e && v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && isNaN(v))) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
  function handle(file) {
    if (!file) return;
    if (file.size > 25 * 1048576) return toast('File is over 25 MB');
    st.files.push(file);
    out.innerHTML = '⏳ Reading ' + esc(file.name || 'file') + '…';
    fdFileToText(file, function (msg) { out.textContent = '⏳ ' + msg; }).then(function (text) {
      var r = parseFdText(text), got = [];
      if (r.bank) { setV('f_bank', r.bank); got.push('bank'); }
      if (r.principal) { setV('f_p', r.principal); got.push((r.principalDerived ? 'principal (calculated, edit if different) ' : 'principal ') + C.fmtINR(r.principal, 0)); }
      if (r.rate) { setV('f_rate', r.rate); got.push(r.rate + '%'); }
      if (r.startDate) { setV('f_start', isoDay(r.startDate)); got.push('start ' + fmtLocal(r.startDate)); }
      if (r.maturityDate) { setV('f_mdate', isoDay(r.maturityDate)); got.push('maturity ' + fmtLocal(r.maturityDate)); }
      if (r.tenureMonths !== undefined) { setV('f_tm', r.tenureMonths); setV('f_td', r.tenureDays || 0); }
      if (r.compounding) { var sc = $('#f_comp', body); if (sc) { sc.value = r.compounding; sc.dispatchEvent(new Event('change', { bubbles: true })); } }
      if (r.fdNo) { setV('f_fdno', r.fdNo); got.push('FD no. ' + r.fdNo); }
      if (r.nominee) { setV('f_nominee', r.nominee); got.push('nominee ' + r.nominee); }
      if (r.maturityAmount) { setV('f_mamt', r.maturityAmount); got.push('maturity amount ' + C.fmtINR(r.maturityAmount, 0)); }
      if (r.maturityInstr) { setV('f_minstr', r.maturityInstr); got.push('on maturity: ' + fdInstrLabel(r.maturityInstr).toLowerCase()); }
      if (r.holder) got.push('holder ' + r.holder);
      if (r.tenurePrinted) got.push('tenure ' + [r.tenurePrinted.m ? r.tenurePrinted.m + ' months' : '', r.tenurePrinted.d ? r.tenurePrinted.d + ' days' : ''].filter(Boolean).join(' '));
      if (r.renewal) got.push('renewal advice' + (r.firstValueDate ? ' (first deposited ' + fmtLocal(r.firstValueDate) + ', this term starts ' + fmtLocal(r.startDate) + ')' : ''));
      // 2.8.1: keep the extra receipt facts in Notes when it is empty
      var nb = $('#f_notes', body);
      if (nb && !nb.value) { var extra = [r.renewal ? 'Renewal' : '', r.firstValueDate ? 'first deposit ' + isoDay(r.firstValueDate) : '', r.cif ? 'CIF ' + r.cif : '', r.payoutAccount ? 'proceeds to a/c ' + r.payoutAccount : ''].filter(Boolean).join(' · '); if (extra) setV('f_notes', extra); }
      out.innerHTML = got.length ? '✅ Found: ' + esc(got.join(' · ')) + '. <b>Please check the fields before saving.</b>' :
        '⚠️ Could not read FD details from this file. The file will still be saved with the FD; fill the fields by hand.';
      out.innerHTML += '<details class="mt"><summary>Text read from the file</summary><div class="pre small">' + esc(text.slice(0, 3000)) + '</div></details>';
      // 2.8.2: the holder name on the receipt picks the person (fuzzy, OCR slips tolerated); unsure -> ask
      if (r.holder) { setV('f_holder', r.holder); if (st.matchHolder) st.matchHolder(r.holder, true); }
      drawDocs();
    }).catch(function (e) { out.textContent = '⚠️ ' + e.message + ' · the file will still be saved with the FD.'; drawDocs(); });
  }
  function drawDocs() {
    var box = $('#fd_docs', body); if (!box) return;
    var pend = st.files.map(function (f) { return '<div class="doc"><div class="doc-ic">' + (/pdf/i.test(f.type) ? '📄' : '🖼️') + '</div><div class="grow"><div class="li-title">' + esc(f.name || 'scan') + '</div><div class="li-sub">will be saved with this FD</div></div></div>'; }).join('');
    if (!window.Vault) { box.innerHTML = pend; return; }
    Vault.listDocs().then(function (l) {
      var mine = l.filter(function (d) { return d.holdingId === h.id || (d.linkedHoldingIds || []).indexOf(h.id) >= 0; });
      box.innerHTML = mine.map(function (d) { return '<div class="doc"><div class="doc-ic">' + (/pdf/i.test(d.type) ? '📄' : '🖼️') + '</div><div class="grow"><div class="li-title">' + esc(d.name) + '</div><div class="li-sub">' + (d.kind === 'renewal' ? 'renewal copy · ' : '') + 'saved · ' + fmtLocal(new Date(d.added)) + '</div></div><button type="button" class="btn sm ghost" data-fdv="' + esc(d.id) + '">View</button></div>'; }).join('') + pend;
      $$('[data-fdv]', box).forEach(function (b) { b.onclick = function () { viewDoc(b.getAttribute('data-fdv')); }; });
    }).catch(function () { box.innerHTML = pend; });
  }
  st.handle = handle;
  $('#fd_pick', body).onclick = function () { $('#fd_file', body).click(); };
  $('#fd_camb', body).onclick = function () { $('#fd_cam', body).click(); };
  ['fd_file', 'fd_cam'].forEach(function (id) { $('#' + id, body).onchange = function (e) { handle((e.target.files || [])[0]); e.target.value = ''; }; });
  // maturity date <-> tenure
  var md = $('#f_mdate', body);
  if (md) md.addEventListener('change', function () {
    var a = C.parseDate($('#f_start', body).value), b = C.parseDate(md.value);
    if (a && b && b > a) { var t = tenureBetween(a, b); $('#f_tm', body).value = t.m; $('#f_td', body).value = t.d; $('#f_tm', body).dispatchEvent(new Event('input', { bubbles: true })); }
  });
  // calendar buttons when editing an existing FD
  var cg = $('#fd_gcal', body); if (cg) cg.onclick = function () { var u = fdGcalUrl(h); if (u) window.open(u, '_blank', 'noopener'); else toast('Save the FD with dates first'); };
  var ci = $('#fd_ics', body); if (ci) ci.onclick = function () { exportFdIcs([h]); };
  drawDocs();
}
// ---------------- 2.8.2: FD holder (person) + folder ----------------
function fdFolderFor(pid) {
  var fs = personFolders(pid);
  return fs.filter(function (m) { return m.kind === 'fd' && !m.notTrading; })[0] || fs.filter(function (m) { return /\b(fd|fds|fixed|bank|banks)\b/i.test(m.name) || /^bank\s*\/\s*fd$/i.test(m.broker || ''); })[0] || null;
}
function ensureFdFolder(pid) {
  var f = fdFolderFor(pid); if (f) return f.id;
  var p = person(pid), used = {}; S.members.forEach(function (o) { used[o.color] = 1; });
  var m = { id: C.uid(), name: p.name + ' · FD', relation: p.relation || '', color: Charts.PALETTE.filter(function (c) { return !used[c]; })[0] || '#95a5a6', personId: p.id, kind: 'fd', broker: 'Bank/FD', fromName: p.name };
  S.members.push(m); return m.id;
}
function addPersonAlias(pid, name) {
  var p = person(pid); if (!p || !name) return;
  var k = C.personKey(name); if (!k || C.personKey(p.name) === k) return;
  p.aliases = p.aliases || []; if (!p.aliases.some(function (a) { return C.personKey(a) === k; })) p.aliases.push(titleCase(name));
}
function personOptions(sel) {
  return (S.persons || []).map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + (p.entity && p.entity !== 'Individual' ? ' (' + esc(p.entity) + ')' : '') + '</option>'; }).join('') + '<option value="__new">+ New person…</option>';
}
function fdFolderOptions(pid, sel, keep) {
  var fs = personFolders(pid), ff = fdFolderFor(pid);
  if (!keep || !fs.some(function (m) { return m.id === sel; })) sel = ff ? ff.id : '__newfd';
  var p = person(pid);
  return fs.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === sel ? ' selected' : '') + '>' + esc(m.name) + (m === ff ? ' (FDs)' : '') + '</option>'; }).join('') +
    (ff ? '' : '<option value="__newfd"' + (sel === '__newfd' ? ' selected' : '') + '>New folder “' + esc(p ? p.name : '') + ' · FD”</option>');
}
function fdHolderHtml(h, isNew) {
  var m = member(h.memberId), pid = (m && m.personId) || ((S.persons || [])[0] || {}).id;
  return '<div class="grid2">' + fld('Holder (person)', '<select id="f_person">' + personOptions(pid) + '</select>') + fld('Folder', '<select id="f_member">' + fdFolderOptions(pid, h.memberId, !isNew || !!h.renewedFrom) + '</select>') + '</div>' +
    fld('Name on receipt', inp('f_holder', h.holderName || '', 'text', 'autocapitalize="characters" autocomplete="off" placeholder="as printed on the FD (optional)"')) + '<div id="f_hmatch"></div>';
}
function bindFdHolder(body, h, st) {
  var ps = $('#f_person', body), fs = $('#f_member', body), hn = $('#f_holder', body), box = $('#f_hmatch', body), last = ps.value;
  function setPerson(pid, keep) {
    ps.innerHTML = personOptions(pid); ps.value = pid; last = pid;
    fs.innerHTML = fdFolderOptions(pid, fs.value, keep);
  }
  function newPerson(name) {
    personForm(null, function (p) { setPerson(p.id); box.innerHTML = '<div class="hint">✅ New person <b>' + esc(p.name) + '</b>: the FD goes in their FD folder.</div>'; }, name ? titleCase(name) : '');
  }
  ps.onchange = function () {
    if (ps.value === '__new') { ps.value = last; newPerson(hn.value.trim()); return; }
    setPerson(ps.value); st.aliasFor = ''; box.innerHTML = '';
  };
  // name on the receipt -> person. Confident: switch (unless this is a renewal of an FD already filed). Unsure: ask.
  st.matchHolder = function (name, fromScan) {
    name = String(name || '').trim(); if (!name) { box.innerHTML = ''; return; }
    var res = FdGroup.matchPerson(name, S.persons || []), cur = person(ps.value);
    if (res.confident) {
      var exact = C.personKey(res.person.name) === C.personKey(name);
      if (!cur || cur.id !== res.person.id) {
        if (h.renewedFrom && cur) { box.innerHTML = '<div class="card soft hint mt">⚠️ Name on the advice looks like <b>' + esc(res.person.name) + '</b>, the earlier FD is filed under <b>' + esc(cur.name) + '</b>. <button type="button" class="btn sm" id="hm_sw">Use ' + esc(res.person.name) + '</button></div>'; $('#hm_sw', box).onclick = function () { setPerson(res.person.id); box.innerHTML = ''; }; return; }
        setPerson(res.person.id);
      }
      box.innerHTML = '<div class="hint">✅ Holder: <b>' + esc(res.person.name) + '</b>' + (exact ? '' : ' (read as “' + esc(name) + '”)') + '</div>';
      return;
    }
    var cands = res.candidates.filter(function (c) { return c.score >= 0.5; }).slice(0, 3);
    box.innerHTML = '<div class="card soft mt fd-hask"><b>Who is “' + esc(name) + '”?</b><div class="hint">No sure match among your persons. Pick the holder or add a new person.</div><div class="row wrap gap mt">' +
      cands.map(function (c) { return '<button type="button" class="btn sm ghost" data-hpick="' + esc(c.person.id) + '">' + esc(c.person.name) + '</button>'; }).join('') +
      '<button type="button" class="btn sm" id="hm_new">+ New person “' + esc(titleCase(name)) + '”</button>' + (cur ? '<button type="button" class="btn sm ghost" id="hm_keep">Keep ' + esc(cur.name) + '</button>' : '') + '</div></div>';
    $$('[data-hpick]', box).forEach(function (b) { b.onclick = function () { var pid = b.getAttribute('data-hpick'); setPerson(pid); st.aliasFor = pid; box.innerHTML = '<div class="hint">✅ Holder: <b>' + esc(person(pid).name) + '</b> · “' + esc(name) + '” will be remembered for this person.</div>'; }; });
    $('#hm_new', box).onclick = function () { newPerson(name); };
    var kp = $('#hm_keep', box); if (kp) kp.onclick = function () { st.aliasFor = ''; box.innerHTML = ''; };
    if (fromScan) toast('Check the FD holder');
  };
  hn.addEventListener('change', function () { st.matchHolder(hn.value, false); });
}
function saveFdDocs(h, files) {
  if (!files || !files.length || !window.Vault) return Promise.resolve();
  var m = member(h.memberId), pid = m && m.personId;
  Vault.persist();
  var ren = !!h.renewedFrom, ids = [];
  var base = ((ren ? 'FD renewal ' : 'FD ') + (h.bank || '') + ' ' + (h.fdNo || '') + ' ' + (h.startDate || '')).replace(/\s+/g, ' ').trim();
  return files.reduce(function (ch, f, i) {
    return ch.then(function () {
      var ext = (/pdf/i.test(f.type) ? '.pdf' : ((f.name || '').match(/\.\w+$/) || ['.jpg'])[0]), id = 'd_' + C.uid();
      var doc = { id: id, personId: pid || '', holdingId: h.id, folder: 'FD receipts', name: base + (files.length > 1 ? ' (' + (i + 1) + ')' : '') + ext, type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f };
      if (ren) { doc.kind = 'renewal'; doc.linkedHoldingIds = [h.renewedFrom, h.id]; }
      return Vault.putDoc(doc).then(function () { ids.push(id); });
    });
  }, Promise.resolve()).then(function () {
    if (ren) { linkRenewalDocs(h.id, ids); toast('Renewal copy saved with the old and the new FD (Documents › FD receipts)'); }
    else toast('FD receipt saved in Documents › FD receipts');
    return ids;
  }).catch(function (e) { toast('Could not save receipt: ' + e.message); });
}
