/* P2H (Pemeriksaan Harian) untuk truk tangki BBM.
   - Daftar item berbasis kode; tiap item hanya punya kolom yang masuk akal (mis. klakson tidak punya "kebocoran").
   - APAR dan P3K dicek lewat kondisi fisik + tanggal kadaluarsa, bukan uji fungsi.
   - Diisi satu kali per shift sebelum mulai bertugas; setelah disimpan terkunci (juga dijaga di server). */

const P2H_FIELD_LABEL = { cond: 'Kondisi', leak: 'Kebocoran', level: 'Level', func: 'Fungsi', exp: 'Kadaluarsa' };
const P2H_OPTIONS = {
  cond:  [['baik', 'V Baik'], ['masalah', 'X Masalah']],
  leak:  [['normal', 'Normal'], ['bocor', 'Bocor']],
  level: [['normal', 'Normal'], ['kurang', 'Kurang']],
  func:  [['berfungsi', 'Berfungsi'], ['tidak', 'Tidak berfungsi']]
};
const P2H_VALUE_TEXT = { baik: 'Baik', masalah: 'Masalah', na: 'N/A', normal: 'Normal', bocor: 'Bocor', kurang: 'Kurang', berfungsi: 'Berfungsi', tidak: 'Tidak berfungsi' };
const P2H_ITEMS = [
  { code: 'ban', g: 'Ban & roda', name: 'Ban & velg (tekanan, kembang, retak/sobek)', f: ['cond'], crit: true },
  { code: 'baut_roda', g: 'Ban & roda', name: 'Baut/mur roda (kendor atau hilang)', f: ['cond'], crit: true },
  { code: 'ban_cadangan', g: 'Ban & roda', name: 'Ban cadangan, dongkrak & kunci roda', f: ['cond'] },
  { code: 'oli_mesin', g: 'Mesin & cairan', name: 'Oli mesin', f: ['cond', 'leak', 'level'] },
  { code: 'radiator', g: 'Mesin & cairan', name: 'Air radiator / pendingin', f: ['cond', 'leak', 'level'] },
  { code: 'oli_transmisi', g: 'Mesin & cairan', name: 'Oli transmisi / hidrolik / power steering', f: ['cond', 'leak', 'level'] },
  { code: 'rem_cairan', g: 'Mesin & cairan', name: 'Minyak rem & angin rem', f: ['cond', 'leak', 'level'], crit: true },
  { code: 'bbm', g: 'Mesin & cairan', name: 'Bahan bakar kendaraan (solar)', f: ['cond', 'leak', 'level'] },
  { code: 'air_wiper', g: 'Mesin & cairan', name: 'Air wiper', f: ['cond', 'level'] },
  { code: 'suara_mesin', g: 'Mesin & cairan', name: 'Suara & getaran mesin', f: ['cond'] },
  { code: 'aki', g: 'Mesin & cairan', name: 'Aki / baterai & terminal', f: ['cond'] },
  { code: 'kemudi', g: 'Kemudi, rem & suspensi', name: 'Sistem kemudi', f: ['cond', 'func'], crit: true },
  { code: 'rem', g: 'Kemudi, rem & suspensi', name: 'Rem utama & rem parkir', f: ['cond', 'func'], crit: true },
  { code: 'suspensi', g: 'Kemudi, rem & suspensi', name: 'Suspensi / per', f: ['cond'] },
  { code: 'lampu_depan', g: 'Kabin & kelistrikan', name: 'Lampu depan (jauh/dekat) & sein depan', f: ['cond', 'func'], crit: true },
  { code: 'lampu_belakang', g: 'Kabin & kelistrikan', name: 'Lampu belakang, lampu rem & sein belakang', f: ['cond', 'func'] },
  { code: 'lampu_mundur', g: 'Kabin & kelistrikan', name: 'Lampu & alarm mundur', f: ['cond', 'func'] },
  { code: 'klakson', g: 'Kabin & kelistrikan', name: 'Klakson', f: ['cond', 'func'] },
  { code: 'wiper', g: 'Kabin & kelistrikan', name: 'Wiper & kaca depan', f: ['cond', 'func'] },
  { code: 'kaca_spion', g: 'Kabin & kelistrikan', name: 'Kaca samping & spion', f: ['cond'] },
  { code: 'sabuk', g: 'Kabin & kelistrikan', name: 'Sabuk pengaman', f: ['cond'] },
  { code: 'panel', g: 'Kabin & kelistrikan', name: 'Panel instrumen & lampu indikator', f: ['cond', 'func'] },
  { code: 'ac', g: 'Kabin & kelistrikan', name: 'AC / pendingin kabin (jika ada)', f: ['cond', 'func'], na: true },
  { code: 'tangki', g: 'Muatan (tangki BBM)', name: 'Tangki muatan (body, tutup/manhole, segel)', f: ['cond', 'leak'], crit: true },
  { code: 'valve', g: 'Muatan (tangki BBM)', name: 'Valve, selang & sambungan muatan', f: ['cond', 'leak'], crit: true },
  { code: 'pompa', g: 'Muatan (tangki BBM)', name: 'Pompa / PTO muat-bongkar (jika ada)', f: ['cond', 'leak', 'func'], na: true },
  { code: 'grounding', g: 'Muatan (tangki BBM)', name: 'Kabel grounding / bonding', f: ['cond'], crit: true },
  { code: 'apar', g: 'Perlengkapan keselamatan', name: 'APAR (segel, jarum tekanan, selang, tabung)', f: ['cond', 'exp'], crit: true },
  { code: 'segitiga', g: 'Perlengkapan keselamatan', name: 'Segitiga pengaman & ganjal roda', f: ['cond'] },
  { code: 'p3k', g: 'Perlengkapan keselamatan', name: 'Kotak P3K (kelengkapan isi)', f: ['cond', 'exp'] },
  { code: 'rambu_b3', g: 'Perlengkapan keselamatan', name: 'Plat/rambu bahan berbahaya & perlengkapan tumpahan', f: ['cond'] }
];
const P2H_DOCS = { sim: 'SIM', stnk: 'STNK', pajak: 'Pajak', kir: 'KIR', tera: 'TERA' };
const P2H_SHIFTS = [['pagi', 'Pagi'], ['siang', 'Siang'], ['malam', 'Malam']];

/* ---------- ringkasan masalah (dipakai form sopir dan tampilan admin/pimpinan) ---------- */
function p2hIsExpired(dateStr, refDate) {
  if (!dateStr) return false;
  const ref = refDate ? new Date(refDate) : new Date();
  const d = new Date(dateStr + 'T23:59:59');
  return !isNaN(d) && d < ref;
}
function p2hItemProblems(it, data, refDate) {
  const out = [];
  if (data[it.code + '_cond'] === 'masalah') out.push('masalah');
  if (data[it.code + '_leak'] === 'bocor') out.push('bocor');
  if (data[it.code + '_level'] === 'kurang') out.push('level kurang');
  if (data[it.code + '_func'] === 'tidak') out.push('tidak berfungsi');
  if (it.f.includes('exp') && data[it.code + '_cond'] !== 'na' && p2hIsExpired(data[it.code + '_exp'], refDate)) out.push('kadaluarsa');
  return out;
}
function p2hV2Summary(items, docs, refDate) {
  const list = []; let critical = false;
  P2H_ITEMS.forEach(it => { const pr = p2hItemProblems(it, items || {}, refDate); if (pr.length) { list.push({ item: it, problems: pr }); if (it.crit) critical = true; } });
  const docBad = Object.keys(P2H_DOCS).filter(k => (docs || {})[k] === 'tidak_berlaku');
  return { list, critical, docBad, count: list.length + docBad.length };
}

/* ---------- tabel form ---------- */
function buildP2HTable() {
  const body = document.getElementById('p2h-rows'); if (!body || body.dataset.built) return;
  let html = '', group = '', n = 0;
  P2H_ITEMS.forEach(it => {
    if (it.g !== group) { group = it.g; html += `<tr class="p2h-group"><td colspan="6">${escHtml(group)}</td></tr>`; }
    n++;
    const cells = ['cond', 'leak', 'level', 'func'].map(field => {
      if (field === 'func' && it.f.includes('exp')) {
        return `<td><input type="date" name="p2h_${it.code}_exp" data-p2h="${it.code}" data-field="exp" aria-label="Tanggal kadaluarsa ${escHtml(it.name)}"></td>`;
      }
      if (!it.f.includes(field)) return `<td class="p2h-locked" title="Tidak berlaku untuk item ini">—</td>`;
      let opts = '<option value="">—</option>' + P2H_OPTIONS[field].map(o => `<option value="${o[0]}">${o[1]}</option>`).join('');
      if (field === 'cond' && it.na) opts += '<option value="na">N/A (tidak ada)</option>';
      return `<td><select name="p2h_${it.code}_${field}" data-p2h="${it.code}" data-field="${field}" aria-label="${P2H_FIELD_LABEL[field]} ${escHtml(it.name)}">${opts}</select></td>`;
    }).join('');
    html += `<tr data-code="${it.code}"><td>${n}</td><td>${escHtml(it.name)}${it.crit ? ' <span class="p2h-crit" title="Item kritis keselamatan">●</span>' : ''}</td>${cells}</tr>`;
  });
  body.innerHTML = html; body.dataset.built = '1';
  const th = document.getElementById('p2h-th-func'); if (th) th.textContent = 'Fungsi / Kadaluarsa';
}
function p2hCollect(form) {
  const items = { _v: 2 };
  form.querySelectorAll('[data-p2h]').forEach(el => { if (el.value) items[el.dataset.p2h + '_' + el.dataset.field] = el.value; });
  return items;
}
function p2hRefreshLiveSummary() {
  const form = document.getElementById('vehicle-checklist-form'); const box = document.getElementById('p2h-live'); if (!form || !box) return;
  const items = p2hCollect(form); const docs = {};
  form.querySelectorAll('[name^="doc_"]').forEach(el => { docs[el.name.replace('doc_', '')] = el.value; });
  // item N/A tidak dihitung
  P2H_ITEMS.forEach(it => { if (items[it.code + '_cond'] === 'na') it.f.forEach(f => delete items[it.code + '_' + f]); });
  const s = p2hV2Summary(items, docs);
  const sel = form.querySelector('[name="operation_allowed"]');
  if (!s.count) { box.className = 'hint'; box.textContent = 'Belum ada item bermasalah.'; return; }
  box.className = 'p2h-instruction';
  box.innerHTML = `<b>${s.count} temuan:</b> ` + [...s.list.map(x => `${escHtml(x.item.name)} (${x.problems.join(', ')})`), ...s.docBad.map(k => `Surat ${P2H_DOCS[k]} tidak berlaku`)].join('; ') +
    (s.critical ? '<br><b>Ada item kritis bermasalah. Unit sebaiknya dinyatakan TIDAK layak sampai diperbaiki.</b>' : '');
  if (s.critical && sel && sel.value === '') sel.value = 'false';
}

/* ---------- status P2H hari ini (sekali per shift, terkunci setelah diisi) ---------- */
function p2hToday(rows) {
  // "Hari ini" ditentukan server (kolom is_today) agar sama dengan aturan penguncian dan tidak bergantung jam/zona waktu browser.
  const done = {};
  (rows || []).forEach(r => { if (r.is_today && r.shift_name && !done[r.shift_name]) done[r.shift_name] = r; });
  return done;
}
function p2hTimeText(v) { const d = new Date(v); return isNaN(d) ? '' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); }
function applyP2HState(rows) {
  const done = p2hToday(rows);
  const bar = document.getElementById('p2h-status'); const form = document.getElementById('vehicle-checklist-form');
  const sel = form?.querySelector('[name="shift_name"]');
  const filled = Object.keys(done);
  if (bar) {
    if (!filled.length) { bar.className = 'p2h-instruction'; bar.innerHTML = '<b>P2H hari ini belum diisi.</b> Isi sebelum mulai bertugas. P2H cukup sekali per shift. Jika ada masalah di tengah perjalanan, gunakan Laporkan Keluhan.'; }
    else {
      bar.className = 'hint';
      bar.innerHTML = filled.map(sh => { const r = done[sh]; const lay = r.operation_allowed === true ? 'layak operasi' : r.operation_allowed === false ? '<b style="color:#c62828">TIDAK layak operasi</b>' : 'menunggu penilaian'; return `✔ Shift ${escHtml(sh)} sudah diisi pukul ${escHtml(p2hTimeText(r.created_at))} (${lay}). Terkunci dan tidak dapat diubah.`; }).join('<br>');
    }
  }
  if (sel) {
    sel.innerHTML = P2H_SHIFTS.map(s => `<option value="${s[0]}"${done[s[0]] ? ' disabled' : ''}>${s[1]}${done[s[0]] ? ' (sudah diisi)' : ''}</option>`).join('');
    const free = P2H_SHIFTS.find(s => !done[s[0]]);
    if (free) sel.value = free[0];
  }
  const allDone = P2H_SHIFTS.every(s => done[s[0]]);
  const wrap = document.getElementById('p2h-form-wrap'); if (wrap) wrap.style.display = allDone ? 'none' : '';
  const lock = document.getElementById('p2h-locked-note'); if (lock) { lock.style.display = allDone ? '' : 'none'; lock.textContent = 'Semua shift hari ini sudah diisi. Form terkunci sampai besok.'; }
}

/* ---------- kartu "P2H terakhir" untuk sopir ---------- */
function renderP2HLatest(rows) {
  const box = document.getElementById('vehicle-checklist-latest'); if (!box) return;
  if (!Array.isArray(rows) || !rows.length) { box.className = 'empty'; box.textContent = 'Belum ada P2H tersimpan. Isi form di atas sebelum berangkat.'; return; }
  const x = rows[0]; const it = x.p2h_items || {};
  let masalah = '';
  if (it._v === 2) {
    const s = p2hV2Summary(it, x.documents, x.created_at);
    masalah = s.count ? `<div style="margin-top:6px;color:#c62828;"><b>${s.count} temuan:</b> ${[...s.list.map(m => escHtml(m.item.name) + ' (' + m.problems.join(', ') + ')'), ...s.docBad.map(k => 'Surat ' + P2H_DOCS[k] + ' tidak berlaku')].join('; ')}</div>` : '<div style="margin-top:6px;">Semua item dinyatakan baik.</div>';
  }
  const lay = x.operation_allowed === true ? 'Layak operasi' : x.operation_allowed === false ? 'TIDAK layak operasi' : 'Menunggu penilaian';
  box.className = '';
  box.innerHTML = `<div class="panel" style="background:var(--surface-muted,#f5f6f8);padding:12px;border-radius:8px;"><b>P2H terakhir: ${escHtml(p2hDateText ? p2hDateText(x.created_at) : x.created_at)}${x.shift_name ? ' · Shift ' + escHtml(x.shift_name) : ''}</b><div style="margin-top:4px;">${lay}</div>${masalah}${x.km != null ? `<div style="margin-top:6px;font-size:12px;">KM: ${escHtml(Number(x.km).toLocaleString('id-ID'))}</div>` : ''}</div>`;
}

async function loadVehicleChecklistLatest() {
  if (typeof currentUser === 'undefined' || !currentUser || currentUser.role !== 'sopir') return;
  buildP2HTable();
  const dateEl = document.getElementById('p2h-date'); if (dateEl) { const n = new Date(); dateEl.value = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }
  const driverName = document.getElementById('p2h-driver-name'); if (driverName) driverName.value = currentUser.name || currentUser.username || '';
  const unitNo = document.getElementById('p2h-unit-no'); if (unitNo && !unitNo.value && typeof activeDriver === 'function') { const drv = activeDriver(); if (drv?.truck) unitNo.value = drv.truck; }
  try {
    const rows = await apiGet('/vehicle-checklists');
    window.__p2hOwn = Array.isArray(rows) ? rows : [];
    applyP2HState(window.__p2hOwn); renderP2HLatest(window.__p2hOwn); renderSopirP2HBanner();
  } catch (e) { const box = document.getElementById('vehicle-checklist-latest'); if (box) { box.className = 'empty'; box.textContent = 'P2H belum dapat dimuat: ' + e.message; } }
}
function renderSopirP2HBanner() {
  const box = document.getElementById('sopir-p2h-banner'); if (!box) return;
  const done = p2hToday(window.__p2hOwn || []);
  if (Object.keys(done).length) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="p2h-instruction" style="margin-bottom:14px;"><b>P2H hari ini belum diisi.</b> Isi sebelum mulai bertugas. <button class="btn primary sm" data-nav="sopir-truck" type="button" style="margin-left:8px;">Isi P2H sekarang</button></div>';
  box.querySelector('[data-nav]')?.addEventListener('click', () => goView('sopir-truck'));
}

/* ---------- simpan ---------- */
async function submitVehicleChecklist(event) {
  if (event?.preventDefault) event.preventDefault();
  const form = event.currentTarget || document.getElementById('vehicle-checklist-form');
  const d = typeof activeDriver === 'function' ? activeDriver() : null;
  if (!d || !d.truck || String(d.truck).includes('Belum ditugaskan')) { showToast('Akun Sopir belum memiliki kendaraan.'); return; }
  const shift = form.querySelector('[name="shift_name"]')?.value;
  if (!shift) { showToast('Pilih shift terlebih dahulu.'); return; }
  const items = p2hCollect(form);
  for (const it of P2H_ITEMS) {
    const cond = items[it.code + '_cond'];
    if (!cond) { showToast('Lengkapi kondisi: ' + it.name); form.querySelector(`[data-p2h="${it.code}"][data-field="cond"]`)?.focus(); return; }
    if (cond === 'na') { it.f.forEach(f => delete items[it.code + '_' + f]); continue; }
    for (const f of it.f) {
      if (!items[it.code + '_' + f]) { showToast(`Lengkapi ${P2H_FIELD_LABEL[f].toLowerCase()}: ${it.name}`); form.querySelector(`[data-p2h="${it.code}"][data-field="${f}"]`)?.focus(); return; }
    }
  }
  const documents = {};
  for (const k of Object.keys(P2H_DOCS)) {
    const v = form.querySelector(`[name="doc_${k}"]`)?.value;
    if (!v) { showToast('Pilih status surat ' + P2H_DOCS[k] + '.'); form.querySelector(`[name="doc_${k}"]`)?.focus(); return; }
    documents[k] = v;
  }
  const allowed = form.querySelector('[name="operation_allowed"]')?.value;
  if (allowed === '') { showToast('Tentukan apakah unit layak dioperasikan.'); form.querySelector('[name="operation_allowed"]')?.focus(); return; }
  const summary = p2hV2Summary(items, documents);
  if (summary.critical && allowed === 'true' && !confirm('Ada item kritis yang bermasalah, tetapi unit dinyatakan LAYAK. Tetap simpan?')) return;
  if (!confirm('Setelah disimpan, P2H shift ' + shift + ' hari ini tidak dapat diubah. Simpan sekarang?')) return;
  items._v = 2;
  const bad = k => { const c = items[k]; return c === 'masalah' || c === 'bocor' || c === 'kurang' || c === 'tidak'; };
  const anyBad = (...codes) => codes.some(c => ['_cond', '_leak', '_level', '_func'].some(s => bad(c + s)) || (items[c + '_exp'] && p2hIsExpired(items[c + '_exp'])));
  const level = (...codes) => anyBad(...codes) ? 'rusak' : 'baik';
  const km = document.getElementById('checklist-km')?.value;
  const payload = {
    truck: d.truck, km: km === '' || km === undefined ? null : km, shift_name: shift,
    p2h_items: items, documents,
    tires: level('ban', 'baut_roda'), brakes: level('rem', 'rem_cairan'), lights: level('lampu_depan', 'lampu_belakang'), horn: level('klakson'),
    oil: level('oli_mesin'), coolant: level('radiator'),
    leaks: P2H_ITEMS.some(it => items[it.code + '_leak'] === 'bocor') ? 'rusak' : 'baik',
    cabin: level('kaca_spion', 'sabuk', 'panel', 'ac'),
    unit_no: form.querySelector('[name="unit_no"]')?.value || null, model: form.querySelector('[name="model"]')?.value || null,
    project_name: form.querySelector('[name="project_name"]')?.value || null, location_pit: form.querySelector('[name="location_pit"]')?.value || null,
    foreman_name: form.querySelector('[name="foreman_name"]')?.value || null,
    operator_findings: form.querySelector('[name="operator_findings"]')?.value || null, notes: form.querySelector('[name="notes"]')?.value || null,
    operation_allowed: allowed === 'true'
  };
  const btn = document.getElementById('btn-save-vehicle-checklist'); if (btn) btn.disabled = true;
  try {
    await apiPost('/vehicle-checklists', payload);
    form.reset();
    showToast('P2H berhasil disimpan.' + (summary.count ? ' Ada temuan: laporkan lewat Laporkan Keluhan agar admin menindaklanjuti.' : ''));
    await loadVehicleChecklistLatest();
  } catch (e) { showToast('Gagal menyimpan P2H: ' + e.message); await loadVehicleChecklistLatest(); }
  finally { if (btn) btn.disabled = false; }
}
document.addEventListener('submit', e => { if (e.target?.id === 'vehicle-checklist-form') { e.preventDefault(); submitVehicleChecklist({ preventDefault() {}, currentTarget: e.target }); } });
document.addEventListener('click', e => {
  if (e.target.closest('#btn-save-vehicle-checklist')) {
    e.preventDefault();
    const form = document.getElementById('vehicle-checklist-form');
    if (!form) { showToast('Form P2H tidak ditemukan.'); return; }
    submitVehicleChecklist({ preventDefault() {}, currentTarget: form });
  }
  if (e.target.closest('#p2h-all-good')) {
    document.querySelectorAll('#p2h-rows [data-p2h]').forEach(el => {
      if (el.dataset.field === 'exp') return;
      const first = el.querySelector('option:not([value=""])'); if (first && !el.value) el.value = first.value;
    });
    p2hRefreshLiveSummary();
    showToast('Semua isian kosong diisi nilai baik. Ubah item yang bermasalah.');
  }
});
document.addEventListener('change', e => { if (e.target.closest('#vehicle-checklist-form')) p2hRefreshLiveSummary(); });
buildP2HTable();
