/* ================= DOKUMENTASI / ARSIP BUKTI ================= */
let documentationRows=[];
const docTypeLabels={before:'Foto Sebelum',after:'Foto Sesudah',purchase_receipt:'Bukti Pembelian',sparepart:'Foto Sparepart',damage:'Foto Kerusakan',other:'Dokumen Lainnya'};
const entityLabels={maintenance:'Maintenance',complaint:'Keluhan',fleet_archive:'Arsip Armada'};

function escDoc(v){return String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}
function docQuery(){
  const p=new URLSearchParams();
  const map=[['q','doc-search'],['truck','doc-truck'],['entity_type','doc-entity'],['document_type','doc-type'],['start','doc-start'],['end','doc-end']];
  map.forEach(([key,id])=>{const v=document.getElementById(id)?.value?.trim();if(v)p.set(key,v);});
  return p;
}
function populateDocTruck(){
  const el=document.getElementById('doc-truck'); if(!el)return;
  const current=el.value;
  const rows=Array.isArray(window.fleet)?window.fleet:(typeof fleet!=='undefined'&&Array.isArray(fleet)?fleet:[]);
  const unique=new Map();
  rows.forEach(f=>{const plate=String(f.plate||'').trim();if(plate&&!unique.has(plate))unique.set(plate,f);});
  el.innerHTML='<option value="">Semua unit</option>'+[...unique.values()]
    .sort((a,b)=>String(a.unit||a.plate).localeCompare(String(b.unit||b.plate),'id'))
    .map(f=>`<option value="${escDoc(f.plate)}">${escDoc(f.unit||'Tanpa nomor unit')} — ${escDoc(f.plate)}</option>`).join('');
  if([...el.options].some(o=>o.value===current))el.value=current;else el.value='';
}
function renderDocumentation(){
  const el=document.getElementById('documentation-grid'); if(!el)return;
  const count=document.getElementById('doc-count'); if(count)count.textContent=`${documentationRows.length} dokumentasi`;
  if(!documentationRows.length){el.innerHTML='<div class="doc-empty"><div style="font-size:28px;margin-bottom:8px;">📁</div><b>Belum ada dokumentasi</b><div style="margin-top:5px;">Dokumentasi yang diupload dari Keluhan atau Maintenance akan muncul di sini.</div></div>';return;}
  el.innerHTML=documentationRows.map(r=>{
    const isImage=String(r.mime_type||'').startsWith('image/'); const isVideo=String(r.mime_type||'').startsWith('video/');
    const label=docTypeLabels[r.document_type]||r.document_type||'Dokumen';
    const src=escDoc(attachmentPublicUrl(r));
    return `<article class="doc-card">
      <div class="doc-thumb">${isImage?`<a href="${src}" target="_blank" title="Buka foto"><img src="${src}" alt="${escDoc(r.original_name)}" loading="lazy"></a>`:isVideo?`<video src="${src}" controls style="width:100%;height:100%;object-fit:cover;"></video>`:`<div class="doc-icon">📄</div>`}</div>
      <div class="doc-body">
        <div class="doc-meta"><span class="chip normal">${escDoc(label)}</span><span class="chip done">${escDoc(entityLabels[r.entity_type]||r.entity_type)}</span></div>
        <div class="doc-title">${escDoc(r.original_name)}</div>
        <div class="doc-sub"><b>${escDoc(r.unit||r.truck||'Tanpa unit')}</b> · ${escDoc(r.truck||'—')}<br>${escDoc(r.reference_no||r.entity_no)} · ${escDoc(r.event_date||'—')}<br>${r.file_size?Math.round(Number(r.file_size)/1024)+' KB':'Ukuran tidak tersedia'}</div>
        <div class="doc-actions"><a class="btn sm" href="${src}" target="_blank">Lihat</a><a class="btn sm" href="${src}" download>Download</a></div>
      </div>
    </article>`;
  }).join('');
}
async function loadDocumentation(showToastMessage=false){
  const grid=document.getElementById('documentation-grid');
  if(grid && !documentationRows.length)grid.innerHTML='<div class="doc-empty">Memuat dokumentasi dari database…</div>';
  try{
    const qs=docQuery();
    const rows=await apiGet('/uploads'+(qs.toString()?'?'+qs.toString():''));
    documentationRows=Array.isArray(rows)?rows:[];
    populateDocTruck(); renderDocumentation();
    if(showToastMessage)showToast('Dokumentasi diperbarui dari database.');
  }catch(e){
    if(grid)grid.innerHTML=`<div class="doc-empty"><b>Dokumentasi gagal dimuat</b><div style="margin-top:6px;">${escDoc(e.message)}</div></div>`;
    console.error('[JBSM] documentation load',e);
    if(showToastMessage)showToast('Gagal memuat dokumentasi: '+e.message);
  }
}
function exportDocumentationZip(){
  const qs=docQuery();
  const url=API_BASE_URL+'/uploads/export'+(qs.toString()?'?'+qs.toString():'');
  const a=document.createElement('a'); a.href=url; a.download=''; document.body.appendChild(a); a.click(); a.remove();
}
function initDocumentationBindings(){
  const filter=document.getElementById('btn-filter-dokumentasi');
  if(filter)filter.addEventListener('click',()=>loadDocumentation(true));
  const reset=document.getElementById('btn-reset-dokumentasi');
  if(reset)reset.addEventListener('click',()=>{['doc-search','doc-truck','doc-entity','doc-type','doc-start','doc-end'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});populateDocTruck();loadDocumentation(true);});
  const exp=document.getElementById('btn-export-dokumentasi'); if(exp)exp.addEventListener('click',exportDocumentationZip);
  document.querySelectorAll('[data-view="admin-dokumentasi"]').forEach(n=>n.addEventListener('click',()=>setTimeout(()=>loadDocumentation(),0)));
}


document.getElementById('btn-import-dokumentasi')?.addEventListener('click',()=>document.getElementById('doc-import-file')?.click());
document.getElementById('doc-import-file')?.addEventListener('change',async e=>{
 const files=[...(e.target.files||[])];if(!files.length)return;
 const old=document.getElementById('doc-import-dialog');if(old)old.remove();
 const dialog=document.createElement('div');dialog.id='doc-import-dialog';dialog.className='overlay show';dialog.style.zIndex='99999';dialog.style.alignItems='center';
 dialog.innerHTML=`<div class="modal wide"><div class="modal-head"><h3 style="margin:0">Import Dokumentasi</h3><button type="button" class="modal-close" id="doc-import-cancel">&times;</button></div><div class="modal-body"><p style="color:var(--text-muted,#777);margin:0 0 18px">${files.length} file dipilih. Arsip bisa disimpan langsung ke Armada tanpa membuat data Maintenance/Keluhan. Referensi Keluhan/Maintenance bersifat opsional.</p><div class="field"><label for="doc-import-truck">Pilih Armada</label><select id="doc-import-truck" required></select></div><div class="field" style="margin-top:12px"><label for="doc-import-link-mode">Hubungkan dokumen ke (opsional)</label><select id="doc-import-link-mode"><option value="fleet_archive">Arsip Armada saja</option><option value="maintenance">Maintenance yang sudah ada</option><option value="complaint">Keluhan yang sudah ada</option></select></div><div class="field" id="doc-import-reference-wrap" style="margin-top:12px;display:none"><label for="doc-import-reference">Pilih nomor data</label><select id="doc-import-reference"></select><small>Daftar otomatis disaring berdasarkan armada yang dipilih.</small></div><div class="field" style="margin-top:12px"><label for="doc-import-type">Jenis dokumentasi</label><select id="doc-import-type"><option value="other">Dokumen Lainnya</option><option value="purchase_receipt">Bukti Pembelian</option><option value="sparepart">Foto Sparepart</option><option value="before">Foto Sebelum</option><option value="after">Foto Sesudah</option><option value="damage">Foto Kerusakan</option></select></div><div class="field" style="margin-top:12px"><label for="doc-import-description">Keterangan (opsional)</label><input id="doc-import-description" type="text" placeholder="Contoh: Arsip pembelian sparepart Januari 2026"></div><div style="margin-top:18px;display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" id="doc-import-cancel-2">Batal</button><button type="button" class="btn primary" id="doc-import-submit">Upload ${files.length} file</button></div></div></div>`;
 document.body.appendChild(dialog);
 const mode=dialog.querySelector('#doc-import-link-mode'),ref=dialog.querySelector('#doc-import-reference'),truckSelect=dialog.querySelector('#doc-import-truck'),wrap=dialog.querySelector('#doc-import-reference-wrap');
 truckSelect.innerHTML='<option value="">Pilih armada...</option>'+fleet.map(f=>`<option value="${escDoc(f.plate)}">${escDoc(f.unit)} — ${escDoc(f.plate)}</option>`).join('');
 const options=(rows,type)=>rows.map(r=>{const no=String(r.no||'');const truck=String(r.truck||'—');const date=String(r.date||'—');const desc=type==='maintenance'?String(r.type||'Maintenance'):String(r.title||r.cat||r.category||'Keluhan');return `<option value="${escDoc(no)}">${escDoc(no)} — ${escDoc(truck)} — ${escDoc(desc)} — ${escDoc(date)}</option>`}).join('');
 const fill=()=>{const type=mode.value;wrap.style.display=type==='fleet_archive'?'none':'';if(type==='fleet_archive'){ref.innerHTML='';return;}const plate=truckSelect.value;const source=type==='maintenance'?maintenance:complaints;const rows=source.filter(r=>!plate||String(r.truck||'')===plate);ref.innerHTML='<option value="">Pilih nomor...</option>'+options(rows,type);if(rows.length===0)ref.innerHTML='<option value="">Tidak ada data untuk armada ini</option>';};
 mode.addEventListener('change',fill);truckSelect.addEventListener('change',fill);fill();
 const close=()=>dialog.remove();dialog.querySelector('#doc-import-cancel').addEventListener('click',close);dialog.querySelector('#doc-import-cancel-2').addEventListener('click',close);dialog.addEventListener('click',ev=>{if(ev.target===dialog)close();});
 dialog.querySelector('#doc-import-submit').addEventListener('click',async()=>{
  const selectedMode=mode.value,entityNo=ref.value,docType=dialog.querySelector('#doc-import-type').value,plate=truckSelect.value,description=dialog.querySelector('#doc-import-description').value.trim();
  if(!plate){alert('Pilih armada terlebih dahulu.');return;}if(selectedMode!=='fleet_archive'&&!entityNo){alert('Pilih nomor Keluhan/Maintenance, atau pilih “Arsip Armada saja” jika tidak ada referensi.');return;}
  const dest=selectedMode==='fleet_archive'?`arsip Armada ${plate}`:`${selectedMode==='maintenance'?'Maintenance':'Keluhan'} ${entityNo}`;if(!confirm(`Upload ${files.length} file ke ${dest}?`))return;
  const btn=dialog.querySelector('#doc-import-submit');btn.disabled=true;btn.textContent='Mengunggah…';let ok=0;const errors=[];
  for(const f of files){try{await apiUpload(selectedMode,entityNo,f,docType,description,plate);ok++;}catch(err){errors.push(`${f.name}: ${err.message}`);}}
  close();await loadDocumentation(true);alert(`Upload dokumentasi selesai. Berhasil: ${ok}; gagal: ${errors.length}.`+(errors.length?'\n\n'+errors.join('\n'):''));
 });
});
