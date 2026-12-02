/* Alur maintenance: foto sebelum otomatis dari laporan sopir, foto sesudah diunggah sopir, status selesai otomatis. */
(function () {
  const $ = id => document.getElementById(id);

  /* ---------- Admin: form maintenance baru/edit, tautan foto sebelum ---------- */
  async function refreshBeforeLink(prefix = 'cm') {
    const src = $(prefix + '-source'), hint = $(prefix + '-before-link'), manual = $(prefix + '-before-manual');
    if (!src || !hint || !manual) return;
    const no = (src.value || '').trim();
    if (!no) {
      manual.style.display = 'block';
      hint.textContent = 'Tanpa keluhan: foto kondisi awal boleh diunggah manual (opsional). Jika maintenance berasal dari keluhan sopir, pilih No. Keluhan agar foto kerusakan dari sopir otomatis dipakai.';
      return;
    }
    manual.style.display = 'none';
    hint.textContent = 'Memeriksa foto kerusakan pada keluhan ' + no + '…';
    try {
      const rows = await apiGet('/uploads?entity_type=complaint&entity_no=' + encodeURIComponent(no));
      hint.textContent = rows.length
        ? `Foto sebelum otomatis diambil dari ${rows.length} foto/video kerusakan yang dikirim sopir pada keluhan ${no}.`
        : `Keluhan ${no} tidak memiliki foto dari sopir. Foto sebelum tidak tersedia.`;
    } catch (e) { hint.textContent = 'Foto sebelum akan diambil dari keluhan ' + no + '.'; }
  }
  window.refreshMaintenanceBeforeLink = refreshBeforeLink;
  ['input', 'change'].forEach(ev => {
    $('cm-source')?.addEventListener(ev, () => refreshBeforeLink('cm'));
    $('em-source')?.addEventListener(ev, () => refreshBeforeLink('em'));
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-create-maintenance], #btn-open-create-maintenance, [data-open-modal="modal-maintenance"], [data-modal="modal-maintenance"], [data-edit-maint], #btn-edit-maintenance')) {
      setTimeout(() => { refreshBeforeLink('cm'); refreshBeforeLink('em'); }, 150);
    }
  });
  ['modal-maintenance', 'modal-edit-maintenance'].forEach(id => {
    const modal = $(id); if (!modal) return;
    new MutationObserver(() => {
      if (modal.classList.contains('show')) { refreshBeforeLink('cm'); refreshBeforeLink('em'); }
    }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---------- Sopir: daftar maintenance yang harus diselesaikan ---------- */
  window.renderSopirMaintenanceTodo = function () {
    const box = $('sopir-maint-todo'); if (!box) return;
    const role = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.role : null;
    if (role !== 'sopir') { box.innerHTML = ''; return; }
    const pending = (typeof maintenance !== 'undefined' ? maintenance : []).filter(m => m.status === 'rencana' || m.status === 'proses');
    if (!pending.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="panel" style="margin-bottom:16px;border-left:4px solid #c62828;">
      <div class="panel-head"><h3>Maintenance yang harus dikerjakan</h3><span class="chip mendesak">${pending.length} menunggu</span></div>
      <div class="panel-body pad">` + pending.map(m => {
        const c = (typeof complaints !== 'undefined' ? complaints : []).find(x => x.no === m.keluhanNo);
        const extra = (typeof maintenanceDetailExtra !== 'undefined' && maintenanceDetailExtra[m.no]) || {};
        const items = (extra.items || []).map(i => `${escHtml(i.name)} (${escHtml(i.qtyBeli)})`).join(', ');
        return `<div style="padding:10px 0;border-bottom:1px solid var(--line,#e5e7eb);">
          <div><b>${escHtml(m.no)}</b> · ${escHtml(m.date||'')}${c ? ' · Keluhan: ' + escHtml(c.title) : ''}</div>
          ${extra.kerusakan ? `<div style="font-size:12.5px;margin-top:3px;">Kerusakan: ${escHtml(extra.kerusakan)}</div>` : ''}
          ${items ? `<div style="font-size:12.5px;margin-top:3px;">Sparepart dari admin: ${items}</div>` : ''}
          <button class="btn primary sm" style="margin-top:8px;" data-sm-open="${escHtml(m.no)}">Upload foto sesudah &amp; selesaikan</button></div>`;
      }).join('') + '</div></div>';
  };

  let pickerBound = false;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-sm-open]');
    if (!b) return;
    $('sm-no').value = b.dataset.smOpen; $('sm-note').value = '';
    if (!pickerBound && typeof bindPreviewPicker === 'function') { bindPreviewPicker('sm-after', 'sm-after-name', 'sm-after-preview', 10); pickerBound = true; }
    else if (typeof resetFilePicker === 'function') resetFilePicker('sm-after');
    else if (typeof renderLocalFilePreview === 'function') { $('sm-after').value = ''; renderLocalFilePreview($('sm-after')); }
    $('modal-sopir-maintenance').classList.add('show');
  });

  document.addEventListener('click', async e => {
    const btn = e.target.closest('#sm-submit');
    if (!btn) return;
    const no = $('sm-no').value, input = $('sm-after');
    if (!input.files?.length) { showToast('Foto atau video sesudah perbaikan wajib diunggah.'); return; }
    btn.disabled = true; btn.textContent = 'Mengirim…';
    try {
      await uploadSelected('maintenance', no, input, 'after');
      await apiPost('/maintenance/' + encodeURIComponent(no) + '/complete', { note: $('sm-note').value.trim() });
      $('modal-sopir-maintenance').classList.remove('show');
      await loadAllFromApi(false);
      showToast('Maintenance ' + no + ' ditandai selesai. Terima kasih!');
    } catch (err) { showToast('Gagal menyelesaikan maintenance: ' + err.message); }
    finally { btn.disabled = false; btn.innerHTML = 'Kirim &amp; Selesaikan'; }
  });
})();
