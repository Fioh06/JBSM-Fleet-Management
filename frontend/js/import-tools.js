/* Import Armada & Sopir: template Excel (.xlsx) dengan penjelasan di sebelah kanan, bisa membaca .xlsx maupun .csv. */
(() => {
  let kind = 'fleet', parsed = [];
  const $ = id => document.getElementById(id);
  const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  /* Nama kolom yang dikenali (Indonesia maupun nama lama berbahasa Inggris) -> kunci internal. */
  const HEADER_ALIAS = {
    nomorunit:'unit', nounit:'unit', unit:'unit',
    nomorpolisi:'plate', nopol:'plate', plate:'plate', nomorpolisitruk:'plate', nomorpolisitruck:'plate',
    tipe:'type', jenis:'type', type:'type',
    kapasitas:'capacity', capacity:'capacity',
    tahun:'year', year:'year',
    km:'km', kmterakhir:'km', odometer:'km',
    kmsource:'km_source', sumberkm:'km_source',
    kondisi:'condition', condition:'condition',
    status:'status', statusoperasional:'status',
    nama:'name', namasopir:'name', name:'name',
    telepon:'phone', nomortelepon:'phone', nohp:'phone', phone:'phone'
  };
  const COND_MAP = { normal:'normal', periksa:'periksa', perludiperiksa:'periksa', maintenance:'maintenance', perawatan:'maintenance', mendesak:'mendesak' };
  const STATUS_MAP = { aktif:'Aktif', nonaktif:'Nonaktif', tidakaktif:'Nonaktif' };

  /* Definisi template: kolom + keterangan yang ditulis di sebelah kanan tabel. */
  const TEMPLATES = {
    fleet: {
      title: 'Armada', file: 'template-armada-jbsm.xlsx', sheet: 'Template Armada',
      columns: [
        { label:'Nomor Unit',   width:16, required:true,  desc:'Kode/nomor lambung kendaraan di perusahaan. Boleh mengandung huruf dan angka.', example:'JBSM-01' },
        { label:'Nomor Polisi', width:16, required:true,  desc:'Plat nomor kendaraan. Harus unik; nomor yang sudah terdaftar tidak akan dimasukkan lagi.', example:'KT 1234 XX' },
        { label:'Tipe',         width:18, required:true,  desc:'Jenis kendaraan.', example:'Truk Tangki' },
        { label:'Kapasitas',    width:14, required:false, desc:'Kapasitas tangki. Jika kosong, sistem memakai 5.000 Ltr.', example:'16.000 Ltr' },
        { label:'Tahun',        width:10, required:false, desc:'Tahun pembuatan, 4 angka.', example:'2022' },
        { label:'KM',           width:14, required:false, desc:'Angka odometer saat ini, hanya angka. KOSONGKAN jika odometer tidak berfungsi atau KM tidak diketahui; sistem akan mencatatnya sebagai "KM tidak tersedia".', example:'120500' },
        { label:'Kondisi',      width:14, required:false, desc:'Kondisi kendaraan saat ini. Pilih dari daftar (lihat arti tiap nilai di bawah). Jika kosong dianggap normal.', example:'normal', list:['normal','periksa','maintenance','mendesak'] },
        { label:'Status',       width:14, required:false, desc:'Status operasional unit. Pilih dari daftar (lihat arti di bawah). Jika kosong dianggap Aktif.', example:'Aktif', list:['Aktif','Nonaktif'] }
      ],
      values: [
        ['Kondisi', 'normal', 'Kendaraan siap operasi. Tidak ada keluhan terbuka dan tidak ada gejala kerusakan.'],
        ['Kondisi', 'periksa', 'Perlu Diperiksa: ada gejala atau keluhan ringan. Masih bisa jalan, tetapi perlu dicek mekanik.'],
        ['Kondisi', 'maintenance', 'Sedang dalam perbaikan/pemeliharaan, tidak dipakai sampai selesai.'],
        ['Kondisi', 'mendesak', 'Kerusakan serius. Sebaiknya tidak dioperasikan sampai diperbaiki.'],
        ['Status', 'Aktif', 'Unit masih dioperasikan dan dapat ditugaskan kepada sopir.'],
        ['Status', 'Nonaktif', 'Unit tidak dioperasikan untuk sementara (misalnya disimpan atau menunggu keputusan manajemen). Data dan riwayatnya tetap tersimpan.']
      ]
    },
    drivers: {
      title: 'Sopir', file: 'template-sopir-jbsm.xlsx', sheet: 'Template Sopir',
      columns: [
        { label:'Nama Sopir',        width:24, required:true,  desc:'Nama lengkap sopir.', example:'Budi Santoso' },
        { label:'Nomor Telepon',     width:18, required:false, desc:'Nomor HP yang bisa dihubungi. Tulis sebagai teks, boleh diawali 0.', example:'081234567890' },
        { label:'Nomor Polisi Truk', width:20, required:false, desc:'Plat truk yang dibawa sopir. Harus sama persis dengan Nomor Polisi di Data Armada (impor armada lebih dulu). Kosongkan jika belum ditugaskan.', example:'KT 1234 XX' },
        { label:'Status',            width:14, required:false, desc:'Status sopir. Pilih dari daftar. Jika kosong dianggap Aktif.', example:'Aktif', list:['Aktif','Nonaktif'] }
      ],
      values: [
        ['Status', 'Aktif', 'Sopir bertugas dan dapat menerima penugasan truk.'],
        ['Status', 'Nonaktif', 'Sopir tidak bertugas (misalnya cuti panjang atau berhenti). Data dan riwayatnya tetap tersimpan.']
      ]
    }
  };

  async function downloadTemplate(k) {
    const t = TEMPLATES[k];
    if (!window.ExcelJS) { showToast('Pustaka Excel belum termuat. Periksa koneksi internet lalu coba lagi.'); return; }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(t.sheet, { views: [{ state: 'frozen', ySplit: 1 }] });
    const n = t.columns.length;
    t.columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width;
      const cell = ws.getCell(1, i + 1);
      cell.value = c.label;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? 'FFC62828' : 'FF37474F' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      if (c.label === 'Nomor Telepon' || c.label === 'Nomor Polisi' || c.label === 'Nomor Polisi Truk') {
        for (let r = 2; r <= 501; r++) ws.getCell(r, i + 1).numFmt = '@';
      }
      if (c.list) {
        for (let r = 2; r <= 501; r++) {
          ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + c.list.join(',') + '"'], showErrorMessage: true, errorTitle: 'Nilai tidak dikenal', error: 'Pilih salah satu: ' + c.list.join(', ') };
        }
      }
    });
    ws.getRow(1).height = 30;
    /* Kolom n+1 dikosongkan sebagai pemisah; keterangan dimulai dari kolom K (n+2). */
    const k0 = n + 2;
    ws.getColumn(n + 1).width = 3;
    ws.getColumn(k0).width = 24; ws.getColumn(k0 + 1).width = 10; ws.getColumn(k0 + 2).width = 70; ws.getColumn(k0 + 3).width = 20;
    const put = (r, c, v, o = {}) => { const cell = ws.getCell(r, k0 + c); cell.value = v; cell.alignment = { vertical: 'top', wrapText: true }; if (o.bold) cell.font = { bold: true, color: o.color ? { argb: o.color } : undefined }; if (o.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } }; return cell; };
    let r = 1;
    put(r, 0, 'PETUNJUK PENGISIAN', { bold: true }); r++;
    put(r, 0, 'Isi data mulai baris 2 pada kolom di sebelah kiri (judul merah = wajib diisi). Jangan mengubah atau menghapus baris judul. Bagian keterangan di sebelah kanan ini tidak ikut diimpor.'); ws.mergeCells(r, k0, r, k0 + 3); ws.getRow(r).height = 32; r += 2;
    ['Kolom', 'Wajib?', 'Penjelasan', 'Contoh'].forEach((h, i) => put(r, i, h, { bold: true, fill: 'FFE0E0E0' })); r++;
    t.columns.forEach(c => { put(r, 0, c.label); put(r, 1, c.required ? 'Ya' : 'Tidak'); put(r, 2, c.desc); put(r, 3, c.example); r++; });
    r++;
    ['Kolom', 'Nilai', 'Artinya'].forEach((h, i) => put(r, i, h, { bold: true, fill: 'FFE0E0E0' })); r++;
    t.values.forEach(v => { put(r, 0, v[0]); put(r, 1, v[1]); put(r, 2, v[2]); r++; });
    r++;
    put(r, 0, 'Catatan: nomor polisi yang sudah terdaftar tidak dimasukkan lagi, dan baris yang salah akan dilaporkan setelah impor. Maksimal 1.000 baris per impor.'); ws.mergeCells(r, k0, r, k0 + 3); ws.getRow(r).height = 32;
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = t.file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function parseCSV(text) {
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"') quoted = true;
      else if (c === ',' || c === ';') { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); if (row.some(x => x !== '')) rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    row.push(cell.trim()); if (row.some(x => x !== '')) rows.push(row);
    if (!rows.length) return [];
    const headers = rows.shift().map(x => x.replace(/^\ufeff/, ''));
    return rows.map((r, i) => ({ _row: i + 2, ...Object.fromEntries(headers.map((h, j) => [h, r[j] ?? ''])) }));
  }

  async function parseXlsx(file) {
    if (!window.ExcelJS) throw Error('Pustaka Excel belum termuat. Periksa koneksi internet atau simpan file sebagai CSV.');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) throw Error('File Excel kosong.');
    const text = c => {
      let v = c.value;
      if (v === null || v === undefined) return '';
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      if (typeof v === 'object') { if (v.richText) v = v.richText.map(t => t.text).join(''); else if ('result' in v) v = v.result; else if (v.text) v = v.text; else v = ''; }
      return String(v ?? '').trim();
    };
    const headers = [];
    for (let col = 1; col <= ws.columnCount; col++) { const h = text(ws.getRow(1).getCell(col)); if (!h) break; headers.push(h); }
    const rows = [];
    for (let r = 2; r <= ws.rowCount; r++) {
      const o = { _row: r };
      headers.forEach((h, i) => { o[h] = text(ws.getRow(r).getCell(i + 1)); });
      if (headers.some(h => o[h] !== '')) rows.push(o);
    }
    return rows;
  }

  /* Samakan nama kolom & nilai ke bentuk yang dipakai server. */
  function normalizeRows(rows) {
    return rows.map(r => {
      const o = { _row: r._row };
      for (const [h, v] of Object.entries(r)) {
        if (h === '_row') continue;
        const key = HEADER_ALIAS[norm(h)];
        if (key) o[key] = v;
      }
      if (o.condition) o.condition = COND_MAP[norm(o.condition)] || o.condition;
      if (o.status) o.status = STATUS_MAP[norm(o.status)] || o.status;
      return o;
    });
  }

  function open(k) {
    kind = k; parsed = [];
    $('import-title').textContent = 'Import ' + TEMPLATES[k].title;
    $('import-file').value = '';
    $('import-preview').textContent = 'Belum ada file dipilih.';
    $('import-result').textContent = '';
    $('btn-run-import').disabled = true;
    $('modal-import-csv').classList.add('show');
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-import-template]');
    if (t) downloadTemplate(t.dataset.importTemplate).catch(err => showToast('Gagal membuat template: ' + err.message));
    const o = e.target.closest('[data-import-open]');
    if (o) open(o.dataset.importOpen);
    if (e.target.closest('[data-import-close]')) $('modal-import-csv').classList.remove('show');
  });

  $('import-file')?.addEventListener('change', async e => {
    const f = e.target.files?.[0];
    parsed = []; $('btn-run-import').disabled = true;
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { $('import-preview').textContent = 'File terlalu besar (maksimal 5 MB).'; return; }
    try {
      const isXlsx = /\.xlsx$/i.test(f.name);
      if (!isXlsx && !/\.csv$/i.test(f.name)) throw Error('Gunakan file Excel (.xlsx) dari template atau file CSV.');
      parsed = normalizeRows(isXlsx ? await parseXlsx(f) : parseCSV(await f.text()));
      if (!parsed.length) throw Error('Tidak ada baris data. Isi data mulai baris 2 pada template.');
      const required = kind === 'fleet' ? ['unit', 'plate', 'type'] : ['name'];
      const missing = required.filter(h => !parsed.some(r => r[h] !== undefined));
      if (missing.length) throw Error('Kolom wajib tidak ditemukan. Unduh template dan jangan mengubah baris judul.');
      const cols = [...new Set(parsed.flatMap(r => Object.keys(r)).filter(k => k !== '_row'))];
      const show = parsed.slice(0, 3).map(r => cols.map(c => `${c}: ${r[c] ?? ''}`).join(' | '));
      $('import-preview').innerHTML = `<b>${parsed.length} baris siap diperiksa</b><br><small>Pratinjau 3 baris pertama:</small><pre style="white-space:pre-wrap">${escHtml(show.join('\n'))}</pre>`;
      $('btn-run-import').disabled = false;
    } catch (err) { $('import-preview').textContent = err.message; }
  });

  $('btn-run-import')?.addEventListener('click', async () => {
    if (!parsed.length) return;
    const btn = $('btn-run-import'); btn.disabled = true; btn.textContent = 'Memproses…'; $('import-result').textContent = '';
    try {
      const result = await apiPost('/imports/' + (kind === 'fleet' ? 'fleet' : 'drivers'), { rows: parsed });
      let msg = `Selesai. Berhasil: ${result.inserted}; gagal/dilewati: ${result.failed}.`;
      if (result.errors?.length) msg += '\n\nBaris bermasalah:\n' + result.errors.map(x => `Baris ${x.row}: ${x.reason}`).join('\n');
      $('import-result').textContent = msg;
      if (result.inserted) {
        if (typeof loadFleet === 'function') await loadFleet().catch(() => {});
        if (typeof loadDrivers === 'function') await loadDrivers().catch(() => {});
        if (typeof loadArmada === 'function') await loadArmada().catch(() => {});
        if (typeof loadSopir === 'function') await loadSopir().catch(() => {});
      }
    } catch (err) { $('import-result').textContent = 'Impor gagal: ' + err.message; }
    finally { btn.disabled = false; btn.textContent = 'Validasi & Impor'; }
  });
})();
