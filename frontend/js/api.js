/* ================= JBSM PostgreSQL API INTEGRATION ================= */
const API_BASE_URL = window.JBSM_API_BASE_URL || (() => {
  // Docker serves frontend and PHP API from the same document root.
  // In Laragon the frontend is normally opened from /<project>/frontend/,
  // so the API must stay inside that same project folder.
  const path = window.location.pathname || '';
  const marker = '/frontend/';
  if (path.includes(marker)) return path.slice(0, path.indexOf(marker)) + '/api/v1';
  return '/api/v1';
})();
let apiOnline = false;
let currentUser = window.currentUser || null;
window.jbsmApiStatus = () => ({online: apiOnline, baseUrl: API_BASE_URL});
console.info('[JBSM API] Base URL:', API_BASE_URL);
function publicAssetUrl(path){ const value=String(path||''); if(!value)return ''; if(/^https?:\/\//i.test(value))return value; const base=API_BASE_URL.replace(/\/api\/v1\/?$/,''); return base+(value.startsWith('/')?value:'/'+value); }
function attachmentPublicUrl(row){ return row?.id ? API_BASE_URL+'/uploads/file/'+encodeURIComponent(row.id) : publicAssetUrl(row?.file_path||''); }
function readCookie(name){
  const prefix=encodeURIComponent(name)+'=';
  const found=String(document.cookie||'').split('; ').find(part=>part.startsWith(prefix));
  return found?decodeURIComponent(found.slice(prefix.length)):'';
}
function csrfHeaders(){
  const token=readCookie('jbsm_csrf');
  return token?{'X-CSRF-Token':token}:{};
}

async function apiRequest(path, options = {}) {
  const method=String(options.method||'GET').toUpperCase();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'same-origin',
    ...options,
    headers: {
      Accept: 'application/json',
      ...(!['GET','HEAD','OPTIONS'].includes(method)?csrfHeaders():{}),
      ...(options.body ? {'Content-Type':'application/json'} : {}),
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = {detail:text}; }
  if (!response.ok) {
    console.error('[JBSM API]', options.method||'GET', path, response.status, data);
    if(response.status===401){
      localStorage.removeItem('jbsm-current-user');
      window.currentUser=null;
      if(typeof currentUser!=='undefined') currentUser=null;
      document.dispatchEvent(new CustomEvent('jbsm-session-expired'));
    }
    if(typeof data?.detail==='string' && /^\s*<(!doctype|html)/i.test(data.detail)) data={detail:`Terjadi kesalahan di server (HTTP ${response.status}). Coba lagi atau hubungi admin.`};
    const detail = Array.isArray(data?.detail) ? data.detail.map(x=>x.msg||JSON.stringify(x)).join(', ') : (data?.detail || `HTTP ${response.status}`);
    throw new Error(detail);
  }
  return data;
}
const apiGet = p => apiRequest(p);
const apiPost = (p,b) => apiRequest(p,{method:'POST',body:JSON.stringify(b)});
const apiPatch = (p,b) => apiRequest(p,{method:'PATCH',body:JSON.stringify(b)});
const apiDelete = p => apiRequest(p,{method:'DELETE'});
async function apiUpload(entityType, entityNo, file, documentType='other', description='', fleetPlate=''){
  const fd=new FormData(); fd.append('entity_type',entityType); fd.append('entity_no',entityNo||''); if(fleetPlate)fd.append('fleet_plate',fleetPlate); fd.append('document_type',documentType); if(description)fd.append('description',description); fd.append('file',file);
  const response=await fetch(`${API_BASE_URL}/uploads`,{method:'POST',body:fd,credentials:'same-origin',headers:{Accept:'application/json',...csrfHeaders()}});
  const text=await response.text(); let data=null; try{data=text?JSON.parse(text):null;}catch{data={detail:text};}
  if(!response.ok) throw new Error(data?.detail||`HTTP ${response.status}`); return data;
}
async function uploadSelected(entityType, entityNo, input, documentType='other', description=''){
  if(!input?.files?.length)return [];
  const files=[...input.files]; if(files.some(f=>f.size>50*1024*1024)) throw new Error('Ada file lebih dari 50 MB.');
  const out=[]; for(const file of files) out.push(await apiUpload(entityType,entityNo,file,documentType,description)); return out;
}
function bindFileName(inputId,nameId){
  const input=byId(inputId), label=byId(nameId); if(!input||!label)return;
  input.addEventListener('change',()=>{const files=[...input.files]; label.textContent=files.length?files.map(f=>f.name).join(', '):'Belum ada file';});
}
function renderLocalFilePreview(input){
  const previewId=input?.dataset.preview; const box=previewId?byId(previewId):null; if(!input||!box)return;
  const files=[...input.files]; box.innerHTML='';
  const maxFiles=Number(input.dataset.max||20); const maxSize=50*1024*1024;
  if(files.length>maxFiles){
    const dt=new DataTransfer(); files.slice(0,maxFiles).forEach(f=>dt.items.add(f)); input.files=dt.files;
    input._jbsmFiles=[...input.files];
    showToast(`Maksimal ${maxFiles} file untuk kolom ini.`);
  }
  [...input.files].forEach((file,index)=>{
    const card=document.createElement('div'); card.className='file-preview-card';
    const media=document.createElement('div'); media.className='file-preview-media';
    if(file.size>maxSize){card.dataset.invalid='1'; media.textContent='File > 50 MB';}
    else if(file.type.startsWith('image/')){const img=document.createElement('img');img.src=URL.createObjectURL(file);img.onload=()=>URL.revokeObjectURL(img.src);media.appendChild(img);}
    else if(file.type.startsWith('video/')){const v=document.createElement('video');v.src=URL.createObjectURL(file);v.muted=true;v.controls=true;media.appendChild(v);}
    else {media.innerHTML='<span style="font-size:28px;">📄</span>';}
    const info=document.createElement('div'); info.className='file-preview-info'; info.textContent=`${file.name} · ${(file.size/1024/1024).toFixed(1)} MB`;
    const rm=document.createElement('button'); rm.type='button'; rm.className='file-preview-remove'; rm.title='Batalkan file ini'; rm.innerHTML='&times;';
    rm.onclick=()=>{
      const current=[...input.files];const dt=new DataTransfer();current.forEach((f,i)=>{if(i!==index)dt.items.add(f)});
      input.files=dt.files;input._jbsmFiles=[...input.files];input.dataset.synthetic='1';
      input.dispatchEvent(new Event('change',{bubbles:true}));
    };
    card.append(media,info,rm); box.appendChild(card);
  });
  const label=byId(input.dataset.name); if(label) label.textContent=input.files.length?[...input.files].map(f=>f.name).join(', '):'Belum ada file';
}
function bindPreviewPicker(inputId,nameId,previewId,maxFiles=20){
  const input=byId(inputId); if(!input)return; input.dataset.preview=previewId;input.dataset.name=nameId;input.dataset.max=String(maxFiles);
  input._jbsmFiles=[...input.files];
  input.addEventListener('change',()=>{
    if(input.dataset.synthetic==='1'){
      input.dataset.synthetic='';
    }else{
      const merged=input._jbsmFiles?[...input._jbsmFiles]:[];
      [...input.files].forEach(f=>{if(!merged.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))merged.push(f);});
      const max=Number(input.dataset.max||maxFiles);
      if(merged.length>max)showToast(`Maksimal ${max} file untuk kolom ini.`);
      const dt=new DataTransfer(); merged.slice(0,max).forEach(f=>dt.items.add(f));
      input.files=dt.files;
    }
    input._jbsmFiles=[...input.files];
    renderLocalFilePreview(input);
  });
  renderLocalFilePreview(input);
}
function resetFilePicker(inputId){
  const input=byId(inputId); if(!input)return;
  input.value=''; input._jbsmFiles=[];
  renderLocalFilePreview(input);
}
function initFilePickers(){
  bindPreviewPicker('wiz-photo','wiz-photo-name','wiz-photo-preview',5);
  bindPreviewPicker('cm-nota','cm-nota-name','cm-nota-preview',10);
  bindPreviewPicker('cm-foto-sparepart','cm-foto-sparepart-name','cm-foto-sparepart-preview',10);
  bindPreviewPicker('cm-foto-before','cm-foto-before-name','cm-foto-before-preview',10);
  bindPreviewPicker('cm-foto-after','cm-foto-after-name','cm-foto-after-preview',10);
  bindPreviewPicker('em-nota','em-nota-name','em-nota-preview',10);
  bindPreviewPicker('em-foto-sparepart','em-foto-sparepart-name','em-foto-sparepart-preview',10);
  bindPreviewPicker('em-foto-before','em-foto-before-name','em-foto-before-preview',10);
}


// Shared date parser for API-loaded maintenance data.
// dashboard.js has its own renderer-local parser, so API code must not depend on it.
function apiParseDate(value){
  if(value instanceof Date) return value;
  if(!value) return new Date(NaN);
  const d = new Date(value);
  if(!Number.isNaN(d.getTime())) return d;
  const m = String(value).match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if(m) return new Date(Number(m[3]), Number(m[2])-1, Number(m[1]));
  return new Date(NaN);
}

function apiDateLabel(v){
  if(!v) return '-';
  const s=String(v).trim();
  if(/^\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}$/.test(s)) return s;
  try { const out=fmtIdDate(s); return out && !/NaN/.test(out) ? out : s; } catch { return s; }
}
function fleetFromApi(x){ return {id:x.id,unit:x.unit,plate:x.plate,type:x.type,kap:x.capacity??'—',year:x.year??null,km:x.km??null,src:x.km_source??'Tidak tersedia',cond:String(x.condition||'normal').toLowerCase(),status:x.status??'Aktif'}; }
function driverFromApi(x){ return {id:x.id,name:x.name,phone:x.phone||'—',truck:x.plate||'— Belum ditugaskan —',status:x.status||'Aktif'}; }
function complaintFromApi(x){ return {no:x.no,truck:x.truck,cat:x.category,title:x.title,description:x.description||'',sev:x.severity||'Ringan',status:x.status||'wait',date:apiDateLabel(x.date),km:x.km??null,location:x.location||'—',driver_id:x.driver_id||null}; }
function maintenanceFromApi(x){
  const items=(x.spareparts||[]).map(s=>({name:s.name,qtyBeli:Number(s.qty||0),qtyPakai:Number(s.qty_used??0),qtySisa:Number(s.qty_remaining??Math.max(Number(s.qty||0)-Number(s.qty_used??0),0)),unit:s.unit,price:Number(s.price||0),supplier:s.supplier||x.supplier||'—',nota:s.nota||'—'}));
  maintenanceDetailExtra[x.no]={kerusakan:x.damage||'',tindakan:x.action||'',hasil:x.result||'',supplier:x.supplier||'',items,nota:items.map(s=>s.nota)};
  return {no:x.no,truck:x.truck,date:apiDateLabel(x.date),km:x.km??null,type:x.type,performer:x.performer,cost:Number(x.cost||0),status:x.status,keluhanNo:x.complaint_no||null};
}

async function loadAllFromApi(showMessage=false){
  const results = await Promise.allSettled([
    apiGet('/fleet'),apiGet('/drivers'),apiGet('/complaints'),apiGet('/maintenance'),...(currentUser?.role==='sopir'?[Promise.resolve([]),Promise.resolve([]),Promise.resolve([])]:[apiGet('/reports/spareparts'),apiGet('/reports/maintenance'),apiGet('/reports/fleet')])
  ]);
  const names=['fleet','drivers','complaints','maintenance','spareparts','report-maintenance','report-fleet'];
  results.forEach((r,i)=>{ if(r.status==='rejected') console.error(`[JBSM API] GET /${names[i]} gagal:`,r.reason); });
  if(results[0].status==='rejected' || results[1].status==='rejected' || results[2].status==='rejected' || results[3].status==='rejected') {
    const failed=results.filter(r=>r.status==='rejected').map((r,i)=>`${names[i]}: ${r.reason?.message||r.reason}`).join(' | ');
    throw new Error(`Sinkronisasi database gagal — ${failed}`);
  }
  const [fs,ds,cs,ms] = results.slice(0,4).map(r=>r.value);
  const sps = results[4].status==='fulfilled' ? results[4].value : [];
  window.reportMaintenanceRows = results[5].status==='fulfilled' ? results[5].value : [];
  window.reportFleetRows = results[6].status==='fulfilled' ? results[6].value : [];
  window.reportSparepartRows = sps;
  fleet.splice(0,fleet.length,...fs.map(fleetFromApi));
  drivers.splice(0,drivers.length,...ds.map(driverFromApi));
  complaints.splice(0,complaints.length,...cs.map(complaintFromApi));
  Object.keys(maintenanceDetailExtra).forEach(k=>delete maintenanceDetailExtra[k]);
  maintenance.splice(0,maintenance.length,...ms.map(maintenanceFromApi));
  populateMaintenanceComplaintSelect();
  if(typeof populateReportUnitSelect==='function') populateReportUnitSelect();
  sparepartReport.splice(0,sparepartReport.length,...sps.map(s=>({no:s.maintenance_no,truck:s.truck,date:apiDateLabel(s.date),name:s.name,cat:'Lainnya',qtyBeli:Number(s.qty||0),qtyPakai:Number(s.qty_used??0),qtySisa:Number(s.qty_remaining??Math.max(Number(s.qty||0)-Number(s.qty_used??0),0)),unit:s.unit,price:s.price,supplier:s.supplier||'—',nota:s.nota||'—'})));
  apiOnline=true;
  console.info('[JBSM API] Sinkronisasi berhasil:', {fleet: fleet.length, drivers: drivers.length, complaints: complaints.length, maintenance: maintenance.length});
  await loadForecast();
  refreshViews();
  if(showMessage) showToast('Data berhasil disinkronkan dari PostgreSQL.');
}
function refreshViews(){
  // Semua angka dashboard admin berasal dari array hasil GET API/PostgreSQL.
  // Jangan menyimpan angka statis di HTML.
  const total=fleet.length;
  const normal=fleet.filter(f=>String(f.cond||'').toLowerCase()==='normal').length;
  const inMaintenance=fleet.filter(f=>{ const p=String(f.cond||'').toLowerCase(); return p.includes('maintenance') || p.includes('perlu') && maintenance.some(m=>m.truck===f.plate && ['proses','dikerjakan'].includes(String(m.status||'').toLowerCase())); }).length;
  const activeComplaints=complaints.filter(c=>!['done','selesai','closed'].includes(String(c.status||'').toLowerCase())).length;
  const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=String(value);};
  setText('admin-kpi-total',total);
  setText('admin-kpi-normal',normal);
  setText('admin-kpi-maintenance',inMaintenance);
  setText('admin-kpi-complaints',activeComplaints);
  setText('admin-armada-subtitle',`${total} unit truck terdaftar`);

  try{renderFleetCondition();}catch{}
  try{renderLatestComplaints();}catch{}
  try{renderArmadaTable();}catch{}
  try{renderSopirTable();}catch{}
  try{renderKanban();}catch{}
  try{renderMaintenanceTable();}catch{}
  // Perbarui chip status pada halaman detail yang sedang terbuka tanpa mengubah posisi scroll.
  try{
    if(document.getElementById('detail-maintenance')?.classList.contains('active')){
      const no=document.getElementById('dm-no')?.textContent?.trim();
      const m=maintenance.find(x=>x.no===no);
      if(m){
        const chip=document.getElementById('dm-status-chip');
        if(chip){chip.className='chip '+maintChip(m.status);chip.textContent=maintLabel(m.status);}
        setText('dm-cost',fmtRp(m.cost));
        const extra=maintenanceDetailExtra[no];
        if(extra)setText('dm-hasil',extra.hasil||'—');
      }
    }
    if(document.getElementById('detail-keluhan')?.classList.contains('active')){
      const no=document.getElementById('sk-no')?.textContent?.trim();
      const c=complaints.find(x=>x.no===no);
      if(c){
        const chip=document.getElementById('sk-status-chip');
        if(chip){chip.className='chip '+c.status;chip.textContent=statusLabel[c.status];}
        const sel=document.getElementById('sk-status-select');if(sel)sel.value=c.status;
      }
    }
  }catch{}
  try{renderForecastPage();renderForecastKpis();}catch{}
  try{renderLaporanTable(document.querySelector('.report-tile.active')?.dataset.report||'maintenance');}catch{}
  try{renderSopirLists();}catch{}
  try{renderSopirMaintenanceTodo();}catch{}
  try{
    const me=currentUser?.driver_id?drivers.find(d=>d.id===currentUser.driver_id):drivers[0];
    const truck=me?.truck && me.truck!=='— Belum ditugaskan —'?fleet.find(f=>f.plate===me.truck):null;
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
    set('sopir-name',me?.name||'—'); set('sopir-plate',truck?.plate||'Belum ditugaskan'); set('sopir-truck-heading',truck?.plate||'—'); set('sopir-truck-id',truck?.id||'—'); set('sopir-truck-plate',truck?.plate||'—'); set('sopir-truck-type',truck?.type||'—'); set('sopir-truck-detail-type',truck?.type||'—'); set('sopir-truck-km',truck?.km!=null?Number(truck.km).toLocaleString('id-ID')+' KM':'Tidak tersedia'); set('sopir-truck-km-source',kmSourceLabel(truck?.src)); set('sopir-odometer',truck?.km!=null?Number(truck.km).toLocaleString('id-ID')+' KM':'Tidak tersedia');
    const cond=truck?.cond||''; const condText=condLabel[cond]||'Tidak tersedia'; const condEl=document.getElementById('sopir-truck-condition'); if(condEl){condEl.textContent=condText;condEl.className='chip '+(condChipClass[cond]||'normal');} set('sopir-lapor-truck',truck?`Truck: ${truck.plate} · ${truck.unit}`:'Belum ada truck yang ditugaskan');
    const active=truck?complaints.filter(c=>c.truck===truck.plate&&!['done','selesai','closed'].includes(String(c.status||'').toLowerCase())).length:0;
    set('sopir-maint-status',active?`${active} keluhan aktif`:'Tidak ada keluhan aktif');
  }catch{}
  try{renderPimpinan();}catch{}
  try{initCharts();}catch{}
  try{populateTruckSelect('ts-truck-select');populateTruckSelect('cm-truck-select');}catch{}
}

function setButtonHandler(id, handler){
  const el = byId(id);
  if(!el){
    console.warn('[JBSM CRUD] Tombol tidak ditemukan:', id);
    return null;
  }
  // Jangan cloneNode(): modal/button bisa dibuat ulang atau memiliki listener lain.
  // onclick memastikan handler CRUD selalu terpasang pada elemen yang sedang tampil.
  el.onclick = handler;
  console.info('[JBSM CRUD] Handler terpasang:', id);
  return el;
}
function formFleetCreate(){
  const km=byId('ta-km').value.trim(),year=byId('ta-year').value.trim();
  return {unit:byId('ta-unit').value.trim(),plate:byId('ta-plate').value.trim(),type:byId('ta-type').value.trim(),capacity:byId('ta-kap').value.trim()||'5.000 Ltr',year:year?Number(year):null,km:km?Number(km):null,km_source:km?'Manual':'Tidak tersedia',condition:byId('ta-cond').value||'normal',status:byId('ta-status')?.value||'Aktif'};
}
function formFleetEdit(){
  const km=byId('ea-km').value.trim(),year=byId('ea-year').value.trim();
  return {unit:byId('ea-unit').value.trim(),type:byId('ea-type').value.trim(),capacity:byId('ea-kap').value.trim()||'5.000 Ltr',year:year?Number(year):null,km:km?Number(km):null,km_source:km?'Manual':'Tidak tersedia',condition:byId('ea-cond').value,status:byId('ea-status').value};
}
async function createFleetApi(event){
  if(event){event.preventDefault();event.stopPropagation();}
  console.info('[JBSM CRUD] Klik Simpan Truck');
  const payload=formFleetCreate();
  console.info('[JBSM CRUD] Data armada:', payload);
  if(!payload.unit || !payload.plate){showToast('No. Unit dan Nomor Polisi wajib diisi.');return false;}
  if(!payload.type || payload.type==='—'){showToast('Tipe kendaraan wajib diisi, contoh: Mitsubishi Canter FE 74.');return false;}
  try{
    console.info('[JBSM CRUD] POST /fleet dimulai');
    const saved=await apiPost('/fleet',payload);
    console.info('[JBSM CRUD] POST /fleet berhasil:',saved);
    if(!saved || !saved.id) {
      console.error('[JBSM CRUD] Response POST /fleet tidak sesuai:', saved);
      throw new Error('Server tidak mengembalikan ID armada yang baru disimpan. Response: '+JSON.stringify(saved));
    }
    byId('modal-tambah-armada').classList.remove('show');
    await loadAllFromApi();
    const verified=fleet.find(f=>String(f.plate).toLowerCase()===String(payload.plate).toLowerCase());
    if(!verified) throw new Error('INSERT berhasil dijawab server, tetapi data tidak ditemukan saat dibaca ulang dari PostgreSQL.');
    showToast('Armada berhasil disimpan dan diverifikasi di PostgreSQL.');
  }catch(e){
    console.error('[JBSM CRUD] Tambah armada gagal:',e);
    showToast('Gagal menambah armada: '+e.message);
  }
  return false;
}
async function updateFleetApi(){
  const f=fleet.find(x=>x.id===currentCrudId);if(!f)return;
  try{const payload=formFleetEdit();if(!payload.type||payload.type==='—'){showToast('Tipe kendaraan wajib diisi.');return;}await apiPatch(`/fleet/${encodeURIComponent(f.plate)}`,payload);byId('modal-edit-armada').classList.remove('show');await loadAllFromApi();openArmadaDetail(currentCrudId);showToast('Data armada berhasil diperbarui.');}catch(e){showToast('Gagal memperbarui armada: '+e.message);}
}
async function deleteFleetApi(){
  const f=fleet.find(x=>x.id===currentCrudId);if(!f)return;
  try{await apiDelete(`/fleet/${encodeURIComponent(f.plate)}`);byId('modal-hapus-armada').classList.remove('show');await loadAllFromApi();goView('admin-armada');showToast('Armada dihapus dari tampilan. Data tetap tersimpan di database.');}catch(e){showToast('Armada tidak dapat dihapus: '+e.message);}
}

async function createDriverApi(){
  const name=byId('ts-name').value.trim(),phone=byId('ts-phone').value.trim(),plate=byId('ts-truck-select').value||null;
  if(!name){showToast('Nama sopir wajib diisi.');return;}
  try{await apiPost('/drivers',{name,phone:phone||'—',plate:plate||null,status:'Aktif'});byId('modal-tambah-sopir').classList.remove('show');await loadAllFromApi();goView('admin-sopir');showToast('Sopir berhasil disimpan ke database.');}catch(e){showToast('Gagal menambah sopir: '+e.message);}
}
async function updateDriverApi(){
  const id=currentCrudId;if(!id)return;
  try{await apiPatch(`/drivers/${encodeURIComponent(id)}`,{name:byId('ed-name').value.trim(),phone:byId('ed-phone').value.trim(),plate:byId('ed-truck').value==='— Belum ditugaskan —'?null:byId('ed-truck').value,status:byId('ed-status').value});byId('modal-edit-sopir').classList.remove('show');await loadAllFromApi();openSopirDetail(id);showToast('Data sopir, status, dan penugasan diperbarui.');}catch(e){showToast('Gagal memperbarui sopir: '+e.message);}
}
async function deleteDriverApi(){try{await apiDelete(`/drivers/${encodeURIComponent(currentCrudId)}`);byId('modal-hapus-sopir').classList.remove('show');await loadAllFromApi();goView('admin-sopir');showToast('Sopir dihapus dari tampilan. Data tetap tersimpan di database.');}catch(e){showToast('Gagal menghapus sopir: '+e.message);}}

function sparepartLineFilled(r){
  return !!(r.querySelector('.sp-name')?.value.trim()||Number(r.querySelector('.sp-buy')?.value)||Number(r.querySelector('.sp-use')?.value)||Number(r.querySelector('.sp-price')?.value));
}
function maintenancePayload(){
  const rows=[...document.querySelectorAll('#li-container .sparepart-line')].filter(sparepartLineFilled);
  const spareparts=rows.map(r=>({name:r.querySelector('.sp-name').value.trim(),unit:'pcs',qty:Number(r.querySelector('.sp-buy').value)||0,qty_used:Number(r.querySelector('.sp-use').value)||0,price:Number(r.querySelector('.sp-price').value)||0,supplier:byId('cm-supplier').value.trim()||null}));
  const cost=spareparts.reduce((a,s)=>a+(Number(s.qty)||0)*(Number(s.price)||0),0);
  return {truck:byId('cm-truck-select').value,date:byId('cm-date').value,km:byId('cm-km')?.value?Number(byId('cm-km').value):null,type:byId('cm-type').value,performer:byId('cm-performer').value,damage:byId('cm-damage').value.trim(),action:byId('cm-action').value.trim(),result:byId('cm-result').value.trim(),supplier:byId('cm-supplier').value.trim(),status:byId('cm-status').value,complaint_no:(byId('cm-source')?.value||'').trim()||window.currentComplaintNo||null,cost,spareparts};
}
async function createMaintenanceApi(){
  if(!byId('cm-nota')?.files?.length){showToast('Foto/bukti nota pembelian wajib diunggah.');return;}
  const p=maintenancePayload();if(!p.truck||!p.date){showToast('Truck dan tanggal maintenance wajib diisi.');return;}
  const rows=[...document.querySelectorAll('#li-container .sparepart-line')].filter(sparepartLineFilled);if(rows.some(r=>!r.querySelector('.sp-name')?.value.trim())){showToast('Nama sparepart wajib diisi jika baris sparepart digunakan.');return;} if(rows.some(r=>(+r.querySelector('.sp-use').value||0)>(+r.querySelector('.sp-buy').value||0))){showToast('Qty terpakai tidak boleh lebih besar dari qty dibeli.');return;}
  try{const saved=await apiPost('/maintenance',p); const no=saved?.no; const files=[['cm-nota',byId('cm-nota'),'purchase_receipt'],['cm-foto-sparepart',byId('cm-foto-sparepart'),'sparepart']]; if(!p.complaint_no)files.push(['cm-foto-before',byId('cm-foto-before'),'before']); let uploaded=0; for(const [,input,type] of files){const rows=await uploadSelected('maintenance',no,input,type); uploaded+=rows.length;} ['cm-nota','cm-foto-sparepart','cm-foto-before'].forEach(resetFilePicker); byId('modal-maintenance').classList.remove('show');await loadAllFromApi();goView('admin-maintenance');showToast(`Maintenance ${no} berhasil disimpan ke database${uploaded?` dan ${uploaded} file diupload.`:'.'}`);}catch(e){showToast('Gagal menyimpan maintenance: '+e.message);console.error('[JBSM] maintenance save/upload',e);}
}
function editMaintenancePayload(){
  const rows=[...byId('em-items').querySelectorAll('.li-row.sparepart-line')];
  const spareparts=rows.map(r=>({name:r.querySelector('.emi-name')?.value.trim()||'',unit:'pcs',qty:Number(r.querySelector('.emi-buy')?.value)||0,qty_used:Number(r.querySelector('.emi-use')?.value)||0,price:Number(r.querySelector('.emi-price')?.value)||0,supplier:byId('em-supplier').value.trim()||null})).filter(s=>s.name);
  const cost=spareparts.reduce((a,s)=>a+(Number(s.qty)||0)*(Number(s.price)||0),0);
  return {truck:byId('em-truck').value,date:byId('em-date').value,km:byId('em-km')?.value?Number(byId('em-km').value):null,type:byId('em-type').value,performer:byId('em-performer').value,status:byId('em-status').value,complaint_no:(byId('em-source')?.value||'').trim()||null,damage:byId('em-kerusakan').value.trim(),action:byId('em-tindakan').value.trim(),result:byId('em-hasil').value.trim(),supplier:byId('em-supplier').value.trim(),cost,spareparts};
}
async function updateMaintenanceApi(){
  try{
    const no=currentCrudId; if(!no) throw new Error('Nomor maintenance tidak ditemukan.');
    const rows=[...byId('em-items').querySelectorAll('.li-row.sparepart-line')];
    const named=rows.filter(r=>r.querySelector('.emi-name')?.value.trim());
    if(named.some(r=>(Number(r.querySelector('.emi-use')?.value)||0)>(Number(r.querySelector('.emi-buy')?.value)||0))) throw new Error('Qty terpakai tidak boleh lebih besar dari qty dibeli.');
    const payload=editMaintenancePayload();
    await apiPatch(`/maintenance/${encodeURIComponent(no)}`,payload);
    const files=[['em-nota',byId('em-nota'),'purchase_receipt'],['em-foto-sparepart',byId('em-foto-sparepart'),'sparepart']];
    if(!payload.complaint_no)files.push(['em-foto-before',byId('em-foto-before'),'before']);
    let uploaded=0; for(const [,input,type] of files){const rows=await uploadSelected('maintenance',no,input,type);uploaded+=rows.length;}
    ['em-nota','em-foto-sparepart','em-foto-before'].forEach(resetFilePicker);
    byId('modal-edit-maintenance').classList.remove('show'); await loadAllFromApi();
    openMaintenanceDetail(no);
    showToast(`Maintenance ${no} berhasil diperbarui${uploaded?` dan ${uploaded} file diupload.`:'.'}`);
  }catch(e){console.error('[JBSM] maintenance edit',e);showToast('Gagal memperbarui maintenance: '+e.message);}
}
async function deleteMaintenanceApi(){try{await apiDelete(`/maintenance/${encodeURIComponent(currentCrudId)}`);byId('modal-hapus-maintenance').classList.remove('show');await loadAllFromApi();goView('admin-maintenance');showToast('Maintenance dihapus dari tampilan. Data tetap tersimpan di database.');}catch(e){showToast('Gagal menghapus maintenance: '+e.message);}}
async function updateMaintenanceStatusApi(){const no=currentEditMaintenanceNo;if(!no)return;try{const m=maintenance.find(x=>x.no===no);await apiPatch(`/maintenance/${encodeURIComponent(no)}`,{status:byId('es-status').value,complaint_no:m?.keluhanNo||null});byId('modal-edit-status').classList.remove('show');await loadAllFromApi();showToast('Status maintenance diperbarui.');}catch(e){showToast('Gagal memperbarui status: '+e.message);}}

async function submitComplaintApi(){
  const d=currentUser?.driver_id?drivers.find(x=>x.id===currentUser.driver_id):drivers.find(x=>x.id==='DRV-01');
  const truck=d?.truck && d.truck!=='— Belum ditugaskan —'?d.truck:'';
  if(!truck){showToast('Sopir belum memiliki truck yang ditugaskan.');return;}
  const cat=''; // backend menentukan kategori otomatis dari master kategori database
  const sevMap={ringan:'Ringan',sedang:'Sedang',berat:'Berat'};
  const sev=sevMap[document.querySelector('.sev-pill.sel')?.dataset.lv||'sedang']||'Sedang';
  const title=byId('wiz-title')?.value.trim()||'Keluhan kendaraan';
  const description=byId('wiz-desc')?.value.trim()||'';const km=byId('wiz-km')?.value.trim();const location=byId('wiz-location')?.value.trim()||null;
  try{const saved=await apiPost('/complaints',{truck,category:cat,title,description,severity:sev,km:km?Number(km):null,location,driver_id:d?.id||null}); const files=[...(byId('wiz-photo')?.files||[])].slice(0,5); for(const file of files) await apiUpload('complaint',saved.no,file,'damage'); resetFilePicker('wiz-photo'); await loadAllFromApi();showToast(`Keluhan ${saved.no} berhasil dikirim ke Admin${files.length?` dan ${files.length} foto diupload.`:'.'}`);wizStep=1;renderWizard();goView('sopir-dashboard');}catch(e){showToast('Gagal mengirim keluhan: '+e.message);console.error('[JBSM] complaint save/upload',e);}
}
async function saveComplaintStatusApi(){const c=complaints.find(x=>x.no===currentComplaintNo);if(!c)return;try{await apiPatch(`/complaints/${encodeURIComponent(c.no)}/status`,{status:byId('sk-status-select').value,note:''});await loadAllFromApi();showToast('Status keluhan diperbarui.');openKeluhanDetail(c.no);}catch(e){showToast('Gagal memperbarui keluhan: '+e.message);}}
async function updateKmApi(){const v=byId('input-km-update').value.trim();if(!v){showToast('KM dikosongkan. Tidak ada perubahan.');return;}const d=currentUser?.driver_id?drivers.find(x=>x.id===currentUser.driver_id):drivers[0];const f=fleet.find(x=>x.plate===d?.truck);if(!f){showToast('Truck sopir tidak ditemukan.');return;}try{await apiPatch(`/fleet/${encodeURIComponent(f.plate)}`,{km:Number(v),km_source:'Manual'});await loadAllFromApi();showToast('KM berhasil diperbarui.');}catch(e){showToast('Gagal memperbarui KM: '+e.message);}}

function overrideRoleUser(user){
  currentUser=user;window.currentUser=user;
  if(roleConfig[user.role]){roleConfig[user.role].user=[user.name,user.role==='sopir'?'DRIVER':user.role==='admin'?'ADMIN':'MANAGEMENT',(user.name||'JB').split(' ').map(x=>x[0]).slice(0,2).join('')];}
  setRole(user.role);
}
async function loginApi(){
  const username=byId('login-email').value.trim(),password=byId('login-pass').value;
  if(!username||!password){showToast('Username dan password wajib diisi.');return;}
  let r;
  try{
    r=await apiPost('/auth/login',{username,password});
  }catch(e){
    showToast('Login gagal: '+e.message);
    return;
  }
  localStorage.setItem('jbsm-current-user',JSON.stringify(r.user));
  overrideRoleUser(r.user);
  
// Pindahkan tampilan dari halaman login ke aplikasi/dashboard
document.getElementById('view-login').style.display = 'none';
document.getElementById('view-app').classList.add('show');

showToast('Login berhasil.');
  try{
    await loadAllFromApi(false);
  }catch(e){
    apiOnline=false;
    console.warn('[JBSM] Sinkronisasi data gagal setelah login:',e);
    showToast('Login berhasil, tetapi data belum tersinkron. Cek API PHP dan refresh.');
  }
}

async function loadEditMaintenanceAttachments(no){
  const box=byId('em-existing-files'); if(!box)return;
  box.innerHTML='<div class="empty">Memuat dokumentasi tersimpan…</div>';
  try{
    const rows=await apiGet('/uploads?entity_type=maintenance&entity_no='+encodeURIComponent(no));
    if(!rows.length){box.innerHTML='<div class="empty">Belum ada dokumentasi tersimpan untuk maintenance ini.</div>';return;}
    const label={before:'Foto Sebelum',after:'Foto Sesudah',purchase_receipt:'Nota / Bukti',sparepart:'Foto Sparepart',damage:'Foto Kerusakan',other:'Dokumen'};
    box.innerHTML=rows.map(r=>{
      const src=attachmentPublicUrl(r), image=String(r.mime_type||'').startsWith('image/'), video=String(r.mime_type||'').startsWith('video/');
      const thumb=image?`<img src="${src}" alt="${escHtml(r.original_name)}">`:video?`<video src="${src}" muted></video>`:'<span style="font-size:22px;">📄</span>';
      return `<div class="existing-file"><div class="existing-file-thumb">${thumb}</div><div class="existing-file-info"><b>${escHtml(label[r.document_type]||r.document_type)}</b><br>${escHtml(r.original_name)}<br><span style="color:var(--text-faint);">${Math.round(Number(r.file_size||0)/1024)} KB</span></div><div class="existing-file-actions"><a class="btn sm" href="${src}" target="_blank">Lihat</a><button class="btn sm danger" type="button" data-del-attachment="${escHtml(r.id)}">Hapus</button></div></div>`;
    }).join('');
    box.querySelectorAll('[data-del-attachment]').forEach(btn=>btn.addEventListener('click',async()=>{
      if(!confirm('Hapus dokumentasi ini dari tampilan?'))return;
      try{await apiDelete('/uploads/'+btn.dataset.delAttachment);await loadEditMaintenanceAttachments(no);await loadDocumentation?.();showToast('Dokumentasi dihapus dari data aktif.');}catch(e){showToast('Gagal menghapus dokumentasi: '+e.message);}
    }));
  }catch(e){box.innerHTML='<div class="empty">Dokumentasi gagal dimuat: '+escHtml(String(e.message||e))+'</div>';}
}

const MAINT_LINK_FIELDS={cm:{truck:'cm-truck-select',source:'cm-source',damage:'cm-damage'},em:{truck:'em-truck',source:'em-source',damage:'em-kerusakan'}};
function complaintsForTruck(plate){
  const key=String(plate||'').trim().toUpperCase();
  return complaints
    .filter(c=>!key||String(c.truck||'').trim().toUpperCase()===key)
    .slice()
    .sort((a,b)=>String(b.no||'').localeCompare(String(a.no||''))||String(b.date||'').localeCompare(String(a.date||'')));
}
function findComplaintByNo(no){
  const key=String(no||'').trim().toLowerCase();
  if(!key)return null;
  return complaints.find(c=>String(c.no||'').trim().toLowerCase()===key)||null;
}
function fillMaintenanceSourceOptions(prefix){
  const map=MAINT_LINK_FIELDS[prefix]; if(!map)return;
  const truckEl=byId(map.truck), srcEl=byId(map.source); if(!truckEl||!srcEl)return;
  const listId=srcEl.getAttribute('list')||prefix+'-source-options';
  let list=byId(listId);
  if(!list){ list=document.createElement('datalist'); list.id=listId; srcEl.parentElement.appendChild(list); }
  list.innerHTML=complaintsForTruck(truckEl.value).map(c=>{
    const no=String(c.no||''), title=String(c.title||''), truck=String(c.truck||'');
    return `<option value="${escHtml(no)}">${escHtml(no)} · ${escHtml(title)}${truck?' · '+escHtml(truck):''}</option>`;
  }).join('');
}
function complaintDamageText(c){ return [c?.title,c?.description].filter(Boolean).join(' — '); }
function fillMaintenanceDamage(prefix,complaint){
  const map=MAINT_LINK_FIELDS[prefix]; if(!map||!complaint)return;
  const el=byId(map.damage); if(!el)return;
  const current=el.value.trim();
  const autoValues=complaints.map(complaintDamageText).filter(Boolean);
  if(!current||autoValues.includes(current)) el.value=complaintDamageText(complaint);
}
function selectLatestComplaintForTruck(prefix){
  const map=MAINT_LINK_FIELDS[prefix]; if(!map)return;
  const truckEl=byId(map.truck), srcEl=byId(map.source); if(!truckEl||!srcEl)return;
  const rows=complaintsForTruck(truckEl.value);
  const active=rows.find(c=>!['done','selesai','closed'].includes(String(c.status||'').toLowerCase()));
  const pick=active||rows[0]||null;
  srcEl.value=pick?pick.no:'';
  if(pick) fillMaintenanceDamage(prefix,pick);
  fillMaintenanceSourceOptions(prefix);
  if(typeof window.refreshMaintenanceBeforeLink==='function') window.refreshMaintenanceBeforeLink(prefix);
}
function applyComplaintToMaintenance(prefix,no){
  const map=MAINT_LINK_FIELDS[prefix]; if(!map)return;
  const truckEl=byId(map.truck), srcEl=byId(map.source); if(!truckEl||!srcEl)return;
  const c=findComplaintByNo(no);
  if(c&&c.truck&&[...truckEl.options].some(o=>String(o.value).toUpperCase()===String(c.truck).toUpperCase())) truckEl.value=c.truck;
  if(c) fillMaintenanceDamage(prefix,c);
  fillMaintenanceSourceOptions(prefix);
  if(typeof window.refreshMaintenanceBeforeLink==='function') window.refreshMaintenanceBeforeLink(prefix);
}
function bindMaintenanceAutoLink(){
  Object.keys(MAINT_LINK_FIELDS).forEach(prefix=>{
    const map=MAINT_LINK_FIELDS[prefix];
    const truckEl=byId(map.truck), srcEl=byId(map.source);
    if(truckEl&&!truckEl.dataset.autolink){
      truckEl.dataset.autolink='1';
      truckEl.addEventListener('change',()=>selectLatestComplaintForTruck(prefix));
    }
    if(srcEl&&!srcEl.dataset.autolink){
      srcEl.dataset.autolink='1';
      const sync=()=>{ if(findComplaintByNo(srcEl.value)) applyComplaintToMaintenance(prefix,srcEl.value); else fillMaintenanceSourceOptions(prefix); };
      srcEl.addEventListener('change',sync);
      srcEl.addEventListener('input',sync);
    }
  });
}
function populateMaintenanceComplaintSelect(selected='') {
  Object.keys(MAINT_LINK_FIELDS).forEach(prefix=>{
    const el=byId(MAINT_LINK_FIELDS[prefix].source); if(!el)return;
    fillMaintenanceSourceOptions(prefix);
    if(selected) el.value=selected;
  });
}


async function refreshReportsFromApi(show=true){
  try{
    const [rm,rs,rf,rc]=await Promise.all([apiGet('/reports/maintenance'),apiGet('/reports/spareparts'),apiGet('/reports/fleet'),apiGet('/complaints')]);
    window.reportMaintenanceRows=rm||[];window.reportSparepartRows=rs||[];window.reportFleetRows=rf||[];window.reportComplaintRows=rc||[];
    sparepartReport.splice(0,sparepartReport.length,...(rs||[]).map(s=>({no:s.maintenance_no,truck:s.truck,date:apiDateLabel(s.date),name:s.name,cat:'Lainnya',qtyBeli:Number(s.qty||0),qtyPakai:Number(s.qty_used??0),qtySisa:Number(s.qty_remaining??Math.max(Number(s.qty||0)-Number(s.qty_used??0),0)),unit:s.unit,price:Number(s.price||0),supplier:s.supplier||'—',nota:s.nota||'—'})));
    renderLaporanTable(currentReportType);
    if(show)showToast('Laporan diperbarui langsung dari database.');
  }catch(e){if(show)showToast('Gagal memperbarui laporan: '+e.message);}
}

document.addEventListener('jbsm-session-expired',()=>{
  const app=document.getElementById('view-app'),login=document.getElementById('view-login');
  if(app)app.classList.remove('show'); if(login)login.style.display='flex';
  showToast('Sesi login sudah berakhir. Silakan login kembali.');
});

function setupFinalBindings(){
  initFilePickers();
  setButtonHandler('btn-login',loginApi);
  ['login-email','login-pass'].forEach(id=>{
    const el=byId(id);
    if(el&&!el.dataset.enterLogin){
      el.dataset.enterLogin='1';
      el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();byId('btn-login')?.click();}});
    }
  });
  setButtonHandler('btn-logout',async()=>{
    try{await apiPost('/auth/logout',{});}catch(e){console.warn('[JBSM] logout server gagal',e);}
    currentUser=null;window.currentUser=null;
    localStorage.removeItem('jbsm-current-user');
    document.getElementById('view-app').classList.remove('show');
    document.getElementById('view-login').style.display='flex';
  });
  setButtonHandler('save-tambah-armada',createFleetApi);
  setButtonHandler('save-edit-armada',updateFleetApi);
  setButtonHandler('confirm-delete-armada',deleteFleetApi);
  setButtonHandler('save-tambah-sopir',createDriverApi);
  setButtonHandler('save-edit-sopir',updateDriverApi);
  setButtonHandler('confirm-delete-sopir',deleteDriverApi);
  setButtonHandler('save-create-maintenance',createMaintenanceApi);
  document.querySelectorAll('[data-open-modal="modal-maintenance"]').forEach(btn=>btn.addEventListener('click',()=>{
    const fromComplaint=btn.id==='sk-buat-maintenance';
    if(typeof resetCreateLineItems==='function') resetCreateLineItems();
    if(!fromComplaint){
      window.currentComplaintNo=null;
      const src=byId('cm-source'); if(src)src.value='';
      const truck=byId('cm-truck-select'); if(truck)truck.value='';
      const damage=byId('cm-damage'); if(damage)damage.value='';
      const action=byId('cm-action'); if(action)action.value='';
      const km=byId('cm-km'); if(km)km.value='';
    }
    resetFilePicker('cm-nota'); resetFilePicker('cm-foto-sparepart'); resetFilePicker('cm-foto-before');
    setTimeout(()=>{
      populateMaintenanceComplaintSelect(window.currentComplaintNo||'');
      if(fromComplaint&&window.currentComplaintNo) applyComplaintToMaintenance('cm',window.currentComplaintNo);
    },0);
  }));
  bindMaintenanceAutoLink();
  setButtonHandler('save-edit-maintenance',updateMaintenanceApi);
  setButtonHandler('confirm-delete-maintenance',deleteMaintenanceApi);
  setButtonHandler('btn-save-status',updateMaintenanceStatusApi);
  document.querySelectorAll('[data-view="admin-laporan"]').forEach(n=>n.addEventListener('click',()=>setTimeout(()=>refreshReportsFromApi(false),120)));
  setButtonHandler('btn-update-km',updateKmApi);
  setButtonHandler('btn-refresh-laporan',()=>refreshReportsFromApi(true));
  // Replace wizard final action without touching its navigation behavior.
  const wiz=byId('wiz-next'); if(wiz){const clone=wiz.cloneNode(true);wiz.replaceWith(clone);clone.addEventListener('click',()=>{if(wizStep<3){if(wizStep===1&&!byId('wiz-title')?.value.trim()){showToast('Judul keluhan wajib diisi.');return;}wizStep++;renderWizard();}else submitComplaintApi();});}
}

// Dynamic complaint detail uses the API for status changes.
const _openKeluhanDetailOriginal=window.openKeluhanDetail;
window.openKeluhanDetail=function(no){
  window.currentComplaintNo=no;
  const c=complaints.find(x=>x.no===no);
  applyComplaintToMaintenance('cm',no);
  if(c){
    const dateEl=byId('cm-date'); if(dateEl&&!dateEl.value) dateEl.value=todayISO();
  }
  if(typeof _openKeluhanDetailOriginal==='function') _openKeluhanDetailOriginal(no);
  const btn=byId('sk-save-status'); if(btn) btn.onclick=saveComplaintStatusApi;
};


/* P2H (form, status per shift, penyimpanan) kini ada di p2h.js */

function activeDriver(){
  return currentUser?.driver_id ? drivers.find(d=>d.id===currentUser.driver_id) : drivers[0];
}
renderSopirLists=function(){
  const d=activeDriver(), plate=d?.truck;
  const myComplaints=complaints.filter(c=>(d?.id && c.driver_id===d.id) || (plate && c.truck===plate));
  const active=myComplaints.filter(c=>!['done','selesai','closed'].includes(String(c.status||'').toLowerCase()));
  const activeBox=document.getElementById('sopir-active-complaint');
  if(activeBox){
    activeBox.innerHTML=active.length?active.slice(0,3).map(c=>{
      const order={wait:1,proses:2,maint:2,done:3};
      const current=order[String(c.status||'').toLowerCase()]||1;
      const steps=[['wait','MENUNGGU<br>REVIEW'],['maint','MAINTENANCE'],['done','SELESAI']];
      return `<div style="margin-bottom:18px;"><div style="font-size:12px;color:var(--text-faint);font-family:'Inter',sans-serif;margin-bottom:14px;"><b>${escHtml(c.no)}</b> · ${escHtml(c.title)}</div><div class="stepper-row">${steps.map((x,i)=>`<div class="stepnum-wrap"><div class="stepnum ${i+1===current?'active':''} ${i+1<current?'done':''}">${i+1}</div><div class="slabel">${x[1]}</div></div>`).join('')}</div></div>`;
    }).join(''):'<div class="empty">Belum ada keluhan aktif pada database.</div>';
  }
  const kmRows=[['—','Data KM hanya ditampilkan jika tersedia','Tidak tersedia']];
  const kh=document.getElementById('sopir-km-history'); if(kh) kh.innerHTML=kmRows.map(r=>`<div class="row-item"><div class="meta"><div class="t1">${escHtml(r[1])}</div><div class="t2">${escHtml(r[0])}</div></div><span class="chip done">${escHtml(r[2])}</span></div>`).join('');
  const kb=document.getElementById('riw-keluhan-body'); if(kb) {
    kb.innerHTML=myComplaints.map(c=>`<tr data-sopir-complaint="${escHtml(c.no)}" class="clickable-row" title="Buka detail keluhan"><td>${escHtml(c.date)}</td><td>${escHtml(c.cat)}</td><td><b>${escHtml(c.title)}</b><div class="sub">${escHtml(c.no)}</div></td><td><span class="chip ${escHtml(c.status)}">${escHtml(statusLabel[c.status]||c.status)}</span></td></tr>`).join('')||'<tr><td colspan="4">Belum ada keluhan.</td></tr>';
    kb.querySelectorAll('[data-sopir-complaint]').forEach(row=>row.addEventListener('click',()=>openSopirComplaintDetail(row.dataset.sopirComplaint)));
  }
  const mb=document.getElementById('riw-maint-body'); if(mb) mb.innerHTML=maintenance.filter(m=>m.truck===plate).map(m=>`<tr><td>${escHtml(m.date)}</td><td>${escHtml(m.type)}</td><td class="sub">${m.status==='selesai'?'Sistem kembali normal':'—'}</td><td><span class="chip ${m.status==='selesai'?'normal':'proses'}">${escHtml(maintLabel(m.status))}</span></td></tr>`).join('')||'<tr><td colspan="4">Belum ada riwayat maintenance.</td></tr>';
  const rb=document.getElementById('riw-km-body'); if(rb) {
    const kmRows=myComplaints.filter(c=>c.km!==null && c.km!==undefined && c.km!=='').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    rb.innerHTML=kmRows.map(c=>`<tr><td>${escHtml(c.date||'—')}</td><td>${Number(c.km).toLocaleString('id-ID')} KM</td><td>${escHtml(c.no)}</td></tr>`).join('')||'<tr><td colspan="3">Belum ada KM pada keluhan. Isi KM saat melaporkan keluhan agar masuk riwayat.</td></tr>';
  }
  const kmBox=document.getElementById('sopir-km-history');
  if(kmBox){
    const kmRows=myComplaints.filter(c=>c.km!==null && c.km!==undefined && c.km!=='').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const truckNow=fleet.find(f=>f.plate===plate);
    kmBox.innerHTML=(truckNow?.km!==null && truckNow?.km!==undefined ? `<div class="row-list-item"><div><b>KM terakhir kendaraan</b><div class="sub">${escHtml(kmSourceLabel(truckNow.src))}</div></div><span class="chip normal">${Number(truckNow.km).toLocaleString('id-ID')} KM</span></div>`:'')+
      kmRows.slice(0,8).map(c=>`<div class="row-list-item"><div><b>${escHtml(c.date||'—')} · ${escHtml(c.no)}</b><div class="sub">KM dari laporan keluhan</div></div><span class="chip">${Number(c.km).toLocaleString('id-ID')} KM</span></div>`).join('') ||
      '<div class="empty">Belum ada riwayat KM. KM akan tercatat ketika Sopir mengisi KM pada keluhan.</div>';
  }
  loadVehicleChecklistLatest();
};
async function openSopirComplaintDetail(no){
  const c=complaints.find(x=>x.no===no); if(!c)return;
  byId('srk-no').textContent=c.no;
  byId('srk-sub').textContent=(c.truck||'—')+' · '+(c.cat||'—');
  byId('srk-status').className='chip '+(c.status||'wait');
  byId('srk-status').textContent=statusLabel[c.status]||c.status||'—';
  byId('srk-date').textContent=c.date||'—';
  byId('srk-truck').textContent=c.truck||'—';
  byId('srk-cat').textContent=c.cat||'—';
  byId('srk-sev').textContent=c.sev||'—';
  byId('srk-location').textContent=c.location||'—';
  byId('srk-title').textContent=c.title||'—';
  byId('srk-description').textContent=c.description||'Tidak ada deskripsi tambahan.';
  const box=byId('srk-attachments');
  box.innerHTML='<div class="empty">Memuat foto/video…</div>';
  try{
    const rows=await apiGet('/uploads?entity_type=complaint&entity_no='+encodeURIComponent(no));
    if(!rows.length){box.innerHTML='<div class="empty">Tidak ada foto atau video yang dilampirkan pada keluhan ini.</div>';}
    else {
      const labels={damage:'Foto Kerusakan',before:'Foto Sebelum',after:'Foto Sesudah',purchase_receipt:'Bukti Pembelian',sparepart:'Foto Sparepart',other:'Dokumen'};
      box.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;">'+rows.map(r=>{
        const src=attachmentPublicUrl(r), mime=String(r.mime_type||'').toLowerCase(), image=mime.startsWith('image/'), video=mime.startsWith('video/');
        const media=image?`<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${escHtml(r.original_name||'')}" style="width:100%;height:140px;object-fit:cover;display:block;"></a>`:video?`<video src="${src}" controls style="width:100%;height:140px;object-fit:cover;background:#111;"></video>`:`<div style="height:140px;display:flex;align-items:center;justify-content:center;font-size:42px;">📄</div>`;
        return `<div style="border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--panel);"><div style="background:var(--surface);">${media}</div><div style="padding:8px;font-size:11px;"><b>${escHtml(labels[r.document_type]||r.document_type||'Dokumen')}</b><div style="margin-top:3px;color:var(--text-faint);word-break:break-word;">${escHtml(r.original_name||'File')}</div><a href="${src}" target="_blank" rel="noopener" download>Lihat / Download</a></div></div>`;
      }).join('')+'</div>';
    }
  }catch(e){box.innerHTML='<div class="empty">Foto/video gagal dimuat: '+escHtml(String(e.message||e))+'</div>';}
  goView('sopir-detail-keluhan');
}


// Semua peran mendapat sinkronisasi ringan agar status maintenance/keluhan mengikuti database tanpa reload manual.
setInterval(async()=>{ if(currentUser && document.getElementById('view-app')?.classList.contains('show')) { try{ await loadAllFromApi(false); }catch(e){ console.warn('[JBSM] auto-sync gagal',e); } } }, 15000);

(async function restoreSession(){
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem('jbsm-current-user')||'null');}catch(e){}
  if(!saved) return;
  try{
    const me=await apiGet('/auth/me');
    const user={username:me.username,name:me.name,role:me.role,driver_id:me.driver_id,phone:me.phone};
    localStorage.setItem('jbsm-current-user',JSON.stringify(user));
    overrideRoleUser(user);
    document.getElementById('view-login').style.display='none';
    document.getElementById('view-app').classList.add('show');
    await loadAllFromApi(false);
  }catch(e){
    localStorage.removeItem('jbsm-current-user');
    document.getElementById('view-app').classList.remove('show');
    document.getElementById('view-login').style.display='flex';
  }
})();

(async function initFinalApi(){
  setupFinalBindings();
  initDocumentationBindings();
})();
