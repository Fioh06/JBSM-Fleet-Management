/* ================= EDIT STATUS MAINTENANCE ================= */
let currentEditMaintenanceNo = null;
function openEditStatusModal(no){
  const m = maintenance.find(x=>x.no===no);
  if(!m) return;
  currentEditMaintenanceNo = no;
  document.getElementById('es-no').value = m.no;
  const statusSel = document.getElementById('es-status');
  if(statusSel){
    if(![...statusSel.options].some(o=>o.value===m.status)){
      const o=document.createElement('option'); o.value=m.status; o.textContent=m.status==='selesai'?'Selesai (dikonfirmasi sopir)':m.status; o.disabled=true; statusSel.appendChild(o);
    }
    statusSel.value = m.status;
  }
  document.getElementById('es-note').value = '';
  document.getElementById('modal-edit-status').classList.add('show');
}
document.getElementById('btn-edit-status').addEventListener('click', ()=>{
  if(document.getElementById('dm-no').textContent!=='—') openEditStatusModal(document.getElementById('dm-no').textContent);
});

function getKerusakanReport(){
  const source=(Array.isArray(window.reportComplaintRows)&&window.reportComplaintRows.length)?window.reportComplaintRows:complaints;
  return source.map(c=>{
    const no=c.no, truck=c.truck, cat=c.cat??c.category??'Lainnya';
    const sev=c.sev??c.severity??'Ringan', status=c.status??'wait';
    const date=c.date?apiDateLabel(c.date):'—';
    const linked=maintenance.find(m=>m.keluhanNo===no);
    return {no,truck,date,cat,sev,status,followUp:linked?linked.no:(status==='maint'||status==='proses'?'Menunggu maintenance':'—')};
  });
}
function reportDate(str){ if(!str)return new Date(NaN); if(/^\d{4}-\d{2}-\d{2}/.test(String(str)))return new Date(String(str).slice(0,10)+'T00:00:00'); const m=String(str).match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des)\s+(\d{4})/);return m?new Date(+m[3],idMonths.indexOf(m[2]),+m[1]):new Date(0); }
const idDayNames=['Minggu','Senin','Selasa','Rabu','Kamis',"Jum'at",'Sabtu'];
const idMonthsFull=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function hariTanggal(str){const d=reportDate(str);return idDayNames[d.getDay()]+', '+str;}
let currentReportType = 'maintenance';
function localISODate(d=new Date()){const x=new Date(d);x.setMinutes(x.getMinutes()-x.getTimezoneOffset());return x.toISOString().slice(0,10);}
function initReportDateRange(){const start=document.getElementById('laporan-start'),end=document.getElementById('laporan-end');if(!start||!end)return;const allBtn=document.querySelector('.qr-btn[data-range="all"]');if(allBtn&&allBtn.classList.contains('active')){start.value='';end.value='';}else{const now=new Date(),first=new Date(now.getFullYear(),now.getMonth(),1);start.value=localISODate(first);end.value=localISODate(now);}if(typeof updateLaporanLabel==='function')updateLaporanLabel();}
initReportDateRange();
function populateReportUnitSelect(){
 const el=document.getElementById('laporan-unit-select'); if(!el)return;
 const cur=el.value;
 el.innerHTML='<option value="">— Pilih unit —</option>'+fleet.filter(f=>f.status!=='Nonaktif').map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.unit)} — ${escHtml(f.plate)}</option>`).join('');
 if(cur && fleet.some(f=>f.plate===cur)) el.value=cur;
}
function reportFiltered(rows,dateField='date',truckField='truck'){
 const start=document.getElementById('laporan-start').value?new Date(document.getElementById('laporan-start').value+'T00:00:00'):new Date(2000,0,1);
 const end=document.getElementById('laporan-end').value?new Date(document.getElementById('laporan-end').value+'T23:59:59'):new Date(2100,0,1);
 const scope=document.getElementById('laporan-scope-select').value, plate=document.getElementById('laporan-unit-select').value;
 const status=document.getElementById('laporan-status-select')?.value||'all';
 return rows.filter(r=>{const d=reportDate(r[dateField]);if(!Number.isNaN(d.getTime())&&(d<start||d>end))return false;if(scope==='unit'){const selected=fleet.find(f=>String(f.plate)===String(plate));const matchTruck=String(r[truckField]||'')===String(plate);const matchUnit=selected&&String(r.unit_no||r.unit||'').trim().toLocaleLowerCase('id')===String(selected.unit||'').trim().toLocaleLowerCase('id');if(!matchTruck&&!matchUnit)return false;}if(status!=='all'&&r.status&&r.status!==status)return false;return true;});
}
function reportPartsForMaintenance(no){const rows=(Array.isArray(window.reportSparepartRows)&&window.reportSparepartRows.length)?window.reportSparepartRows:sparepartReport;return rows.filter(x=>(x.maintenance_no||x.no)===no).map(x=>`${escHtml(x.name)} (beli ${escHtml(x.qty??x.qtyBeli??0)}, pakai ${escHtml(x.qty_used??x.qtyPakai??0)}, sisa ${escHtml(x.qty_remaining??x.qtySisa??0)})`).join('<br>');}
function renderLaporanTable(type){
 currentReportType = type;
 document.querySelectorAll('.report-tile').forEach(t=>t.classList.toggle('active',t.dataset.report===type));
 const title=document.getElementById('laporan-table-title'),count=document.getElementById('laporan-table-count'),thead=document.getElementById('laporan-thead'),tbody=document.getElementById('laporan-table-body'),summary=document.getElementById('laporan-summary-wrap');
 const scope=document.getElementById('laporan-scope-select').value,plate=document.getElementById('laporan-unit-select').value;document.getElementById('laporan-unit-field').style.display=scope==='unit'?'':'none';
 if(type==='maintenance'){
  const reportRows=(Array.isArray(window.reportMaintenanceRows)&&window.reportMaintenanceRows.length)?window.reportMaintenanceRows.map(x=>({...x,date:apiDateLabel(x.date),cost:Number(x.cost||0)})):maintenance; const recs=reportFiltered(reportRows,'date');title.textContent=scope==='unit'?'Laporan Maintenance — '+plate:'Laporan Maintenance';count.textContent=recs.length+' data';
  thead.innerHTML='<tr><th>No. Maintenance</th><th>No Unit</th><th>Nopol</th><th>Tanggal</th><th>Jenis</th><th>Pelaksana</th><th>Sparepart Digunakan</th><th>Biaya</th><th>Status</th></tr>';
  tbody.innerHTML=recs.map(m=>{const f=fleet.find(ff=>ff.plate===m.truck)||{};return `<tr class="clickable-row" data-maint-report="${escHtml(m.no)}"><td><b>${escHtml(m.no)}</b></td><td>${escHtml(f.unit||'—')}</td><td><span class="plate">${escHtml(m.truck)}</span></td><td>${escHtml(m.date)}</td><td>${escHtml(m.type)}</td><td>${escHtml(m.performer)}</td><td>${reportPartsForMaintenance(m.no)||'—'}</td><td>${fmtRp(m.cost)}</td><td><span class="chip ${maintChip(m.status)}">${maintLabel(m.status)}</span></td></tr>`;}).join('')||'<tr><td colspan="9" class="sub">Tidak ada data pada filter ini.</td></tr>';
  summary.innerHTML=`<div class="laporan-summary"><div class="s-item"><div class="l">TOTAL RECORD</div><div class="v">${recs.length}</div></div><div class="s-item"><div class="l">SELESAI</div><div class="v">${recs.filter(x=>x.status==='selesai').length}</div></div><div class="s-item"><div class="l">TOTAL BIAYA</div><div class="v">${fmtRp(recs.reduce((a,x)=>a+x.cost,0))}</div></div></div>`;
 }else if(type==='kerusakan'){
  const recs=reportFiltered(getKerusakanReport(),'date');title.textContent=scope==='unit'?'Laporan Kerusakan — '+plate:'Laporan Kerusakan';count.textContent=recs.length+' data';
  thead.innerHTML='<tr><th>No. Keluhan</th><th>No Unit</th><th>Nopol</th><th>Tanggal</th><th>Kategori</th><th>Tingkat</th><th>Status</th><th>Tindak Lanjut</th></tr>';
  tbody.innerHTML=recs.map(k=>{const f=fleet.find(ff=>ff.plate===k.truck)||{};return `<tr class="clickable-row" data-complaint-report="${escHtml(k.no)}"><td><b>${escHtml(k.no)}</b></td><td>${escHtml(f.unit||'—')}</td><td><span class="plate">${escHtml(k.truck)}</span></td><td>${escHtml(k.date)}</td><td>${escHtml(k.cat)}</td><td><span class="chip ${k.sev==='Berat'?'mendesak':k.sev==='Sedang'?'periksa':'normal'}">${escHtml(k.sev)}</span></td><td><span class="chip ${escHtml(k.status)}">${escHtml(statusLabel[k.status])}</span></td><td>${escHtml(k.followUp)}</td></tr>`;}).join('')||'<tr><td colspan="8" class="sub">Tidak ada data pada filter ini.</td></tr>';
  summary.innerHTML=`<div class="laporan-summary"><div class="s-item"><div class="l">TOTAL LAPORAN</div><div class="v">${recs.length}</div></div><div class="s-item"><div class="l">TINGKAT BERAT</div><div class="v">${recs.filter(x=>x.sev==='Berat').length}</div></div><div class="s-item"><div class="l">BELUM SELESAI</div><div class="v">${recs.filter(x=>x.status!=='done').length}</div></div></div>`;
 }else if(type==='sparepart'){
  const reportRows=(Array.isArray(window.reportSparepartRows)&&window.reportSparepartRows.length)?window.reportSparepartRows.map(x=>({no:x.maintenance_no,truck:x.truck,date:apiDateLabel(x.date),name:x.name,cat:'Lainnya',qtyBeli:Number(x.qty||0),qtyPakai:Number(x.qty_used??0),qtySisa:Number(x.qty_remaining??Math.max(Number(x.qty||0)-Number(x.qty_used??0),0)),unit:x.unit,price:x.price===null||x.price===undefined||x.price===''?null:Number(x.price),total:x.total===null||x.total===undefined?null:Number(x.total),supplier:x.supplier||'—',unit_no:x.unit_no||'',driver_name:x.driver_name||'',vehicle_type:x.vehicle_type||'',capacity:x.capacity||'',note:x.note||x.nota||'',is_partner:Boolean(x.is_partner)||String(x.maintenance_no||'').startsWith('MITRA-')})):sparepartReport; const recs=reportFiltered(reportRows,'date');title.textContent=scope==='unit'?'Laporan Belanja Sparepart — '+plate:'Laporan Belanja Sparepart — Semua Unit';count.textContent=recs.length+' item';
  thead.innerHTML='<tr><th>No</th><th>Hari/Tanggal</th><th>ID Maintenance</th><th>No Unit</th><th>Driver</th><th>Nopol</th><th>Jenis Mobil</th><th>Kap</th><th>Nama Barang</th><th>Jml</th><th>Satuan</th><th>Harga Satuan</th><th>Subtotal</th><th>Keterangan</th><th>Terpakai</th><th>Sisa</th><th>Aksi</th></tr>';
  tbody.innerHTML=recs.map((x,i)=>{const f=fleet.find(ff=>ff.plate===x.truck||ff.unit===x.unit_no)||{};const partner=String(x.no||'').startsWith('MITRA-');const partnerId=partner?String(x.no).slice(6):'';const unitNo=x.unit_no||f.unit||'—';const driverName=x.driver_name||driverAtDate(x.truck,x.date)||'—';const vehicleType=x.vehicle_type||f.type||'—';const capacity=x.capacity||f.kap||f.capacity||'—';const priceLabel=x.price===null?'Belum tersedia':fmtRp(x.price);const totalLabel=x.total===null?'—':fmtRp(x.total);const note=x.note||x.supplier||'—';return `<tr class="${partner?'':'clickable-row'}" ${partner?'':'data-maint-report="'+escHtml(x.no)+'"'}><td>${i+1}.</td><td>${x.date&&x.date!=='—'?hariTanggal(x.date):'—'}</td><td><b>${escHtml(x.no)}</b></td><td><b>${escHtml(unitNo)}</b></td><td>${escHtml(driverName)}</td><td><span class="plate">${escHtml(x.truck||'—')}</span></td><td>${escHtml(vehicleType)}</td><td>${escHtml(capacity)}</td><td><b>${escHtml(x.name)}</b><div class="report-detail">${escHtml(x.cat)}</div></td><td>${escHtml(x.qtyBeli)}</td><td>${escHtml(x.unit||'—')}</td><td>${escHtml(priceLabel)}</td><td><b>${escHtml(totalLabel)}</b></td><td>${escHtml(note)}</td><td>${escHtml(x.qtyPakai)} ${escHtml(x.unit||'')}</td><td><span class="chip ${x.qtySisa?'periksa':'normal'}">${escHtml(x.qtySisa)} ${escHtml(x.unit||'')}</span></td><td>${partner?`<button type="button" class="btn sm danger" data-delete-partner="${escHtml(partnerId)}">Hapus</button>`:'—'}</td></tr>`;}).join('')||'<tr><td colspan="17" class="sub">Tidak ada data pada filter ini.</td></tr>';
  tbody.querySelectorAll('[data-delete-partner]').forEach(btn=>btn.addEventListener('click',async ev=>{ev.stopPropagation();const id=btn.dataset.deletePartner;if(!confirm('Hapus riwayat impor mitra ini dari laporan? Tindakan ini tidak menghapus data maintenance internal.'))return;try{btn.disabled=true;btn.textContent='Menghapus…';await apiDelete('/imports/partner-spareparts/'+encodeURIComponent(id));const row=btn.closest('tr');if(row)row.remove();window.reportSparepartRows=(window.reportSparepartRows||[]).filter(x=>String(x.maintenance_no||x.no||'')!=='MITRA-'+id);sparepartReport=(sparepartReport||[]).filter(x=>String(x.no||x.maintenance_no||'')!=='MITRA-'+id);renderLaporanTable('sparepart');showToast('Riwayat impor mitra dihapus.');}catch(err){btn.disabled=false;btn.textContent='Hapus';alert('Gagal menghapus riwayat: '+err.message);}}));
  summary.innerHTML=`<div class="laporan-summary"><div class="s-item"><div class="l">TOTAL ITEM</div><div class="v">${recs.length}</div></div><div class="s-item"><div class="l">TOTAL DIBELI</div><div class="v">${recs.reduce((a,x)=>a+x.qtyBeli,0)}</div></div><div class="s-item"><div class="l">TOTAL TERPAKAI</div><div class="v">${recs.reduce((a,x)=>a+x.qtyPakai,0)}</div></div><div class="s-item"><div class="l">TOTAL SISA</div><div class="v">${recs.reduce((a,x)=>a+x.qtySisa,0)}</div></div><div class="s-item"><div class="l">NILAI PEMBELIAN</div><div class="v">${fmtRp(recs.reduce((a,x)=>a+(x.total===null?(x.price===null?0:x.qtyBeli*x.price):x.total),0))}</div></div></div><div class="sub" style="margin-top:6px">Nilai pembelian menjumlahkan baris yang memiliki harga. Data mitra tanpa harga ditampilkan sebagai “Belum tersedia”, bukan Rp0.</div>`;
 }else if(type==='armada'){
  const rawFleetRows=(Array.isArray(window.reportFleetRows)&&window.reportFleetRows.length)?window.reportFleetRows:fleet;
  // /reports/fleet returns database field names (capacity/condition), while the UI uses
  // normalized names (kap/cond). Normalize here so both V29/MySQL and V30/PostgreSQL
  // render the same data and never show "undefined".
  const fleetRows=rawFleetRows.map(f=>({
    ...f,
    kap:f.kap??f.capacity??'—',
    cond:f.cond??f.condition??'normal',
    unit:f.unit??'—',
    plate:f.plate??'—',
    type:f.type??'—',
    status:f.status??'Aktif'
  }));
  const units=scope==='unit'?fleetRows.filter(f=>f.plate===plate):fleetRows;title.textContent=scope==='unit'?'Laporan Armada — '+plate:'Laporan Armada';count.textContent=units.length+' data';
  thead.innerHTML='<tr><th>No Unit</th><th>Nomor Polisi</th><th>Tipe</th><th>Kapasitas</th><th>Tahun</th><th>KM Terakhir</th><th>Jml Maintenance</th><th>Total Biaya</th><th>Kondisi</th><th>Status</th></tr>';
  tbody.innerHTML=units.map(f=>{const ms=maintenance.filter(m=>m.truck===f.plate);return `<tr class="clickable-row" data-fleet-report="${escHtml(f.id)}"><td><b>${escHtml(f.unit)}</b></td><td><span class="plate">${escHtml(f.plate)}</span></td><td>${escHtml(f.type)}</td><td>${escHtml(f.kap)}</td><td>${escHtml(f.year??'Tidak tersedia')}</td><td>${f.km!=null?f.km.toLocaleString('id-ID')+' km':'Tidak tersedia'}</td><td>${ms.length}</td><td>${fmtRp(ms.reduce((a,m)=>a+m.cost,0))}</td><td><span class="chip ${escHtml(condChipClass[f.cond]||'normal')}">${escHtml(condLabel[f.cond]||f.cond||'Tidak tersedia')}</span></td><td>${escHtml(f.status)}</td></tr>`}).join('');
  summary.innerHTML=`<div class="laporan-summary"><div class="s-item"><div class="l">TOTAL ARMADA</div><div class="v">${units.length}</div></div><div class="s-item"><div class="l">AKTIF</div><div class="v">${units.filter(f=>f.status==='Aktif').length}</div></div><div class="s-item"><div class="l">NONAKTIF</div><div class="v">${units.filter(f=>f.status==='Nonaktif').length}</div></div></div>`;
 }
 tbody.querySelectorAll('[data-maint-report]').forEach(r=>r.addEventListener('click',()=>openMaintenanceDetail(r.dataset.maintReport)));
 tbody.querySelectorAll('[data-complaint-report]').forEach(r=>r.addEventListener('click',()=>openKeluhanDetail(r.dataset.complaintReport)));
 tbody.querySelectorAll('[data-fleet-report]').forEach(r=>r.addEventListener('click',()=>openArmadaDetail(r.dataset.fleetReport)));
}




/* Import historical sparepart rows from partner CSV into the same Sparepart Report. */
const reportImportInput=document.getElementById('report-import-file');
document.getElementById('btn-import-laporan')?.addEventListener('click',()=>reportImportInput?.click());
function csvCell(value){const s=String(value??'');return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
document.getElementById('btn-download-partner-template')?.addEventListener('click',()=>{
 const rows=[
  ['Tanggal','Nomor Unit','Nama Sopir','Nomor Polisi','Jenis Mobil','Kapasitas','Nama Barang','Jumlah','Satuan','Harga Satuan','Supplier','Keterangan'],
  ['2026-01-15','TRUK-001','Budi Santoso','KT 1234 AB','Truck Tangki 5000','5000','Filter Oli','2','pcs','125000','Toko A','Bukti pembelian sparepart'],
  ['2026-01-15','TRUK-001','Budi Santoso','KT 1234 AB','Truck Tangki 5000','5000','Oli Mesin','4','liter','85000','Toko A','Penggantian rutin']
 ];
 const csv='\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
 const a=document.createElement('a');a.href=url;a.download='template-import-laporan-mitra.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function parsePartnerCsv(text){
 const lines=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if((c===','||c===';'||c==='\t')&&!quoted){row.push(cell.trim());cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());if(row.some(x=>x!==''))lines.push(row);row=[];cell='';}else cell+=c;}
 row.push(cell.trim());if(row.some(x=>x!==''))lines.push(row);if(lines.length<2)throw Error('File CSV tidak memiliki baris data.');
 const norm=s=>s.replace(/^\uFEFF/,'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const aliases={transaction_date:['tanggal','hari tanggal','hari tanggal transaksi','tanggal transaksi','tgl','date'],unit_no:['nomor unit','no unit','unit','no truk','nomor truck'],driver_name:['nama sopir','nama driver','driver','sopir'],plate:['nomor polisi','no polisi','nopol','plat','nomor kendaraan'],vehicle_type:['jenis mobil','tipe kendaraan','tipe mobil','model','jenis kendaraan'],capacity:['kap','kap tangki','kapasitas','kapasitas tangki','kap ltr'],item_name:['nama barang','nama sparepart','sparepart','nama item','barang','item'],quantity:['jumlah','jml','qty','volume'],unit_name:['satuan','unit barang'],unit_price:['harga','harga satuan','harga barang','price'],supplier:['supplier','toko','nama toko','vendor'],note:['keterangan','catatan','nota','no nota']};
 const map={};for(const [key,names] of Object.entries(aliases)){const idx=headersIndex(lines[0],names,norm);if(idx>=0)map[key]=idx;}
 if(map.item_name===undefined)throw Error('Kolom nama barang/sparepart tidak ditemukan.');
 const carryKeys=['transaction_date','unit_no','driver_name','plate','vehicle_type','capacity'];const previous={};return lines.slice(1).map(cells=>{const o={};for(const [key,idx] of Object.entries(map)){let value=(cells[idx]||'').trim();if(carryKeys.includes(key)){if(value)previous[key]=value;else value=previous[key]||'';}o[key]=value;}return o;}).filter(o=>o.item_name);
}
function headersIndex(header,names,norm){const headers=header.map(norm);return headers.findIndex(h=>names.includes(h));}
reportImportInput?.addEventListener('change',async e=>{
 const f=e.target.files?.[0];if(!f)return;
 try{
  if(!f.name.toLowerCase().endsWith('.csv'))throw Error('Import historis membutuhkan CSV UTF-8. Dari Word/Excel, salin tabel ke Excel lalu pilih Simpan Sebagai → CSV UTF-8.');
  const rows=parsePartnerCsv(await f.text());
  const preview=rows.slice(0,5).map(r=>`${r.transaction_date||'—'} | ${r.unit_no||r.plate||'—'} | ${r.item_name} | ${r.quantity||0} ${r.unit_name||''}`).join('\n');
  if(!confirm(`Pratinjau import data mitra\nFile: ${f.name}\nJumlah baris: ${rows.length}\n\n${preview}\n\nLanjutkan? Baris identik yang sudah diimpor akan dilewati.`))return;
  const result=await apiPost('/imports/partner-spareparts',{rows:rows.map(r=>({...r,import_batch:f.name}))});
  let msg=`Import selesai. Berhasil: ${result.inserted}; duplikat dilewati: ${result.duplicates}; gagal: ${result.failed}.`;
  if(result.errors?.length)msg+='\n\nBaris bermasalah:\n'+result.errors.map(x=>`Baris ${x.row}: ${x.reason}`).join('\n');
  alert(msg);if(typeof loadAllFromApi==='function')await loadAllFromApi();if(typeof loadReports==='function')await loadReports();if(typeof renderLaporanTable==='function')renderLaporanTable('sparepart');
 }catch(err){alert('Import laporan gagal: '+err.message);}finally{e.target.value='';}
});

// Remove only imported partner history; internal maintenance spareparts are untouched.
document.getElementById('btn-clear-partner-import')?.addEventListener('click',async()=>{
 if(!confirm('Hapus SELURUH riwayat impor mitra dari laporan? Data Maintenance internal tidak akan dihapus. Tindakan ini tidak dapat dibatalkan.'))return;
 if(!confirm('Konfirmasi terakhir: hapus semua data di tabel riwayat mitra agar file dapat diimpor ulang dengan pemetaan terbaru?'))return;
 const btn=document.getElementById('btn-clear-partner-import');if(btn){btn.disabled=true;btn.textContent='Menghapus…';}
 try{const r=await apiDelete('/imports/partner-spareparts');if(typeof loadAllFromApi==='function')await loadAllFromApi();if(typeof loadReports==='function')await loadReports();showToast(`Riwayat mitra dihapus: ${r.deleted||0} baris. Data Maintenance internal tetap aman.`);}
 catch(err){alert('Gagal menghapus data mitra: '+err.message);}
 finally{if(btn){btn.disabled=false;btn.textContent='Bersihkan Data Mitra';}}
});

// Terapkan cakupan laporan secara langsung saat pilihan berubah.
document.getElementById('laporan-scope-select')?.addEventListener('change',()=>{const field=document.getElementById('laporan-unit-field');if(field)field.style.display=document.getElementById('laporan-scope-select').value==='unit'?'':'none';if(document.getElementById('laporan-unit-select')?.value)renderLaporanTable(currentReportType);});
document.getElementById('laporan-unit-select')?.addEventListener('change',()=>renderLaporanTable(currentReportType));
