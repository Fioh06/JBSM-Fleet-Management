function escapeDiaryText(value){
  return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function formatDiaryDate(value){
  const d=new Date(value);
  if(Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'});
}

/* ================= DETAIL ARMADA (full page) ================= */
function openArmadaDetail(id){
  const f = fleet.find(x=>x.id===id);
  if(!f) return;
  document.getElementById('da-plate').textContent = f.plate;
  document.getElementById('da-plate2').textContent = f.plate;
  document.getElementById('da-type-sub').textContent = f.unit+' · '+f.type+' · '+(f.year??'Usia tidak tersedia');
  const condKey=f.cond||'';
  document.getElementById('da-status-chip').className = 'chip '+(condChipClass[condKey]||'normal');
  document.getElementById('da-status-chip').textContent = condLabel[condKey]||'Tidak tersedia';
  const daCond=document.getElementById('da-cond'); if(daCond) daCond.textContent = condLabel[condKey]||'Tidak tersedia';
  document.getElementById('da-id').textContent = f.id;
  document.getElementById('da-unit').textContent = f.unit;
  document.getElementById('da-type').textContent = f.type;
  document.getElementById('da-kap').textContent = f.kap;
  document.getElementById('da-year').textContent = f.year ? f.year+' (data aset)' : 'Tidak tersedia';
  document.getElementById('da-km').textContent = (f.km!=null?f.km.toLocaleString('id-ID')+' km':'Tidak tersedia');
  document.getElementById('da-src').textContent = kmSourceLabel(f.src);
  document.getElementById('da-opstatus').textContent = f.status;

  // Wire action buttons on the detail page every time a record is opened.
  // The list page already has its own handlers, but detail pages need their
  // own handlers because these buttons are static elements in index.html.
  const editBtn=document.getElementById('btn-edit-armada');
  const deleteBtn=document.getElementById('btn-delete-armada');
  if(editBtn) editBtn.onclick=()=>openArmadaEditModal(id);
  if(deleteBtn) deleteBtn.onclick=()=>openArmadaDeleteModal(id);

  // Riwayat historis hanya ditampilkan jika memang tersedia. Untuk versi database
  // yang belum menyimpan histori penugasan, tampilkan penugasan aktif dari data sopir.
  const histRecs = (Array.isArray(assignmentHistory)?assignmentHistory:[])
    .filter(a=>String(a.truck||a.plate||'').trim().toUpperCase()===String(f.plate||'').trim().toUpperCase())
    .sort((a,b)=>new Date(b.from||b.start_date||0)-new Date(a.from||a.start_date||0));
  const currentAssigned = drivers.filter(d=>String(d.truck||'').trim().toUpperCase()===String(f.plate||'').trim().toUpperCase() && String(d.status||'Aktif').toLowerCase()!=='nonaktif');
  const driverRows = histRecs.length ? histRecs.map(a=>({name:a.driver||a.driver_name||a.name||'Sopir',from:a.from||a.start_date,to:a.to||a.end_date||null}))
    : currentAssigned.map(d=>({name:d.name,from:null,to:null,current:true}));
  document.getElementById('da-driver-history').innerHTML = driverRows.length ? driverRows.map(a=>`
    <div class="row-item"><div class="meta"><div class="t1">${escapeDiaryText(a.name)}</div><div class="t2">${a.from?fmtIdDate(a.from):a.current?'Penugasan aktif saat ini':'Tanggal penugasan tidak tersedia'}${a.to?' — '+fmtIdDate(a.to):a.current?'':' — Sekarang'}</div></div><span class="chip ${a.to?'done':'normal'}">${a.to?'Selesai':'Aktif'}</span></div>`).join('')
    : '<div class="panel-body empty">Belum ada sopir yang ditugaskan ke truck ini.</div>';

  renderArmadaForecast(f);

  // Ringkasan dan daftar maintenance dari data aplikasi yang sudah dimuat dari API.
  const vehicleMaintenances = maintenance.filter(m=>String(m.truck||'').trim().toUpperCase()===String(f.plate||'').trim().toUpperCase())
    .slice().sort((a,b)=>new Date(toInputDate(b.date)||0)-new Date(toInputDate(a.date)||0));
  const countEl=document.getElementById('da-maintenance-count'); if(countEl)countEl.textContent=vehicleMaintenances.length+' kali';
  const totalEl=document.getElementById('da-maintenance-total'); if(totalEl)totalEl.textContent=vehicleMaintenances.length+' kali';
  const histEl=document.getElementById('da-maintenance-history');
  if(histEl)histEl.innerHTML=vehicleMaintenances.length?vehicleMaintenances.map(m=>`<div class="row-item"><div class="meta"><div class="t1">${escapeDiaryText(m.no||'Maintenance')} · ${escapeDiaryText(m.type||'Perbaikan')}</div><div class="t2">${escapeDiaryText(m.date||'Tanggal tidak tersedia')} · ${escapeDiaryText(m.performer||'Pelaksana tidak tercatat')} · ${escapeDiaryText(fmtRp(m.cost||0))}</div></div><span class="chip ${maintChip(m.status)}">${escapeDiaryText(maintLabel(m.status))}</span></div>`).join(''):'<div class="empty">Belum ada riwayat maintenance untuk armada ini.</div>';

  const activeComplaints = complaints.filter(c=>c.truck===f.plate && c.status!=='done');
  document.getElementById('da-complaints-list').innerHTML = activeComplaints.length ? activeComplaints.map(c=>`
    <div class="row-item"><div class="meta"><div class="t1">${escHtml(c.title)}</div><div class="t2">Dilaporkan ${escHtml(c.date)}</div></div><span class="chip ${escHtml(c.status)}">${escHtml(statusLabel[c.status])}</span></div>`).join('')
    : '<div class="panel-body empty">Tidak ada keluhan aktif untuk truck ini.</div>';

  renderArmadaDiary(f);
  loadArmadaP2H(f);
  goView('detail-armada');
}


/* ================= RIWAYAT P2H DI DETAIL ARMADA (admin & pimpinan) ================= */
const P2H_ITEM_NAMES = {"1": "BAN / BAUT RODA / VELG (RIM) / SPRING", "2": "OLI (HIDROLIK / TRANSMISI)", "3": "OLI (MESIN / REM / STEERING)", "4": "AIR RADIATOR", "5": "AIR WIPER", "6": "BAHAN BAKAR SOLAR", "7": "AKSES TANGGA & PEGANGAN", "8": "KACA KABIN DAN SPION", "9": "PEMADAM API", "10": "KLAKSON (HORN)", "11": "SUARA ENGINE ATAU TIDAK BIASA", "12": "PANEL INSTRUMENT", "13": "PENDINGIN INSTRUMENT (AC)", "14": "LAMPU DEPAN & SIGN RH / LH", "15": "LAMPU BELAKANG & SIGN RH / LH", "16": "LAMPU KERJA ALKON", "17": "ROTARY LAMP", "18": "SABUK PENGAMAN", "19": "SISTEM KEMUDI", "20": "ALARM MUNDUR & LAMPU MUNDUR", "21": "SISTEM REM & PARKING BREAK", "22": "ALKON", "23": "OLI ALKON", "24": "TALI ALKON", "25": "BENSIN ALKON DAN CADANGAN"};
const P2H_COND = {baik:'Baik',masalah:'Masalah',na:'N/A'};
const P2H_LEAK = {normal:'Normal',bocor:'Bocor',na:'N/A'};
const P2H_DOC  = {berlaku:'Masih berlaku',tidak_berlaku:'Tidak berlaku',na:'Tidak berlaku untuk unit'};
function p2hSummary(r){
  const it=(r&&r.p2h_items)||{}, docs=(r&&r.documents)||{};
  if(it._v===2 && typeof p2hV2Summary==='function'){
    const s=p2hV2Summary(it,docs,r.created_at);
    return {masalah:s.list.length,bocor:0,docBad:s.docBad.length,problems:s.count,critical:s.critical};
  }
  let masalah=0,bocor=0;
  Object.keys(it).forEach(k=>{ if(k.endsWith('_condition')&&it[k]==='masalah')masalah++; if(k.endsWith('_leak')&&it[k]==='bocor')bocor++; });
  const docBad=Object.keys(docs).filter(k=>docs[k]==='tidak_berlaku').length;
  return {masalah,bocor,docBad,problems:masalah+bocor+docBad,critical:false};
}
function p2hDateText(v){
  if(!v)return 'Tanggal tidak tersedia';
  const d=new Date(v); if(isNaN(d))return String(v);
  return d.toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function p2hDetailHtml(r){
  const it=r.p2h_items||{}, docs=r.documents||{};
  const td='padding:3px 6px;';
  let rows;
  if(it._v===2 && typeof P2H_ITEMS!=='undefined'){
    let n=0, grp='';
    rows=P2H_ITEMS.map(x=>{
      n++;
      const probs=p2hItemProblems(x,it,r.created_at), na=it[x.code+'_cond']==='na';
      const cell=f=>{
        if(!x.f.includes(f)&&!(f==='func'&&x.f.includes('exp')))return '<span style="color:#9aa3b2;">—</span>';
        if(f==='func'&&x.f.includes('exp')){const e=it[x.code+'_exp'];return e?escHtml(e)+(p2hIsExpired(e,r.created_at)?' <b style="color:#c62828;">(kadaluarsa)</b>':''):'—';}
        const v=it[x.code+'_'+f]; return v?escHtml(P2H_VALUE_TEXT[v]||v):'—';
      };
      const head=x.g!==grp?(grp=x.g,`<tr><td colspan="6" style="${td}background:#f3f5f9;font-weight:700;font-size:11px;text-transform:uppercase;">${escHtml(x.g)}</td></tr>`):'';
      return head+`<tr style="${probs.length?'background:rgba(220,38,38,.08);font-weight:600;':''}"><td style="${td}">${n}</td><td style="${td}">${escHtml(x.name)}</td><td style="${td}">${cell('cond')}</td><td style="${td}">${cell('leak')}</td><td style="${td}">${cell('level')}</td><td style="${td}">${na?'—':cell('func')}</td></tr>`;
    }).join('');
    rows=`<thead><tr style="text-align:left;color:var(--text-faint);"><th style="${td}">No</th><th style="${td}">Item</th><th style="${td}">Kondisi</th><th style="${td}">Kebocoran</th><th style="${td}">Level</th><th style="${td}">Fungsi / Kadaluarsa</th></tr></thead><tbody>${rows}</tbody>`;
  } else {
    rows=`<thead><tr style="text-align:left;color:var(--text-faint);"><th style="${td}">No</th><th style="${td}">Item</th><th style="${td}">Kondisi</th><th style="${td}">Kebocoran</th></tr></thead><tbody>`+Object.keys(P2H_ITEM_NAMES).map(n=>{
      const c=it['p2h_'+n.padStart(2,'0')+'_condition']||'', l=it['p2h_'+n.padStart(2,'0')+'_leak']||'';
      const bad=c==='masalah'||l==='bocor';
      return `<tr style="${bad?'background:rgba(220,38,38,.08);font-weight:600;':''}"><td style="${td}">${n}</td><td style="${td}">${escHtml(P2H_ITEM_NAMES[n])}</td><td style="${td}">${escHtml(P2H_COND[c]||'—')}</td><td style="${td}">${escHtml(P2H_LEAK[l]||'—')}</td></tr>`;
    }).join('')+'</tbody>';
  }
  const docLabels={sim:'SIM',stnk:'STNK',pajak:'Pajak',kir:'KIR',tera:'TERA'};
  const docRows=Object.keys(docLabels).map(k=>`<span style="margin-right:12px;white-space:nowrap;">${docLabels[k]}: <b>${escHtml(P2H_DOC[docs[k]]||'—')}</b></span>`).join('');
  const meta=[['Merek / Model',r.model],['Tujuan / Rute',r.project_name],['Lokasi pemeriksaan',r.location_pit],['Pengawas',r.foreman_name],['KM Odometer',r.km!=null?Number(r.km).toLocaleString('id-ID')+' km':'tidak diisi']]
    .filter(x=>x[1]).map(x=>`<span style="margin-right:12px;white-space:nowrap;">${x[0]}: <b>${escHtml(x[1])}</b></span>`).join('');
  const txt=(label,v)=>v?`<div style="margin-top:6px;"><b>${label}:</b> ${escHtml(v)}</div>`:'';
  return `<div style="font-size:12px;padding:8px 2px;">
    <div style="margin-bottom:6px;">${meta||''}</div>
    <div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:11.5px;">${rows}</table></div>
    <div style="margin-top:8px;">${docRows}</div>
    ${txt('Temuan operator',r.operator_findings)}${txt('Rekomendasi mekanik',r.mechanic_recommendation)}${txt('Catatan',(r.notes||'').replace(/^\[DUMMY\]\s*/,''))}
  </div>`;
}
function renderArmadaP2H(plate,rows){
  const list=document.getElementById('da-p2h-list'), cnt=document.getElementById('da-p2h-count'), last=document.getElementById('da-p2h-last');
  if(!list)return;
  if(cnt)cnt.textContent=rows.length+' kali';
  if(!rows.length){ if(last)last.textContent='Belum ada P2H yang diisi untuk armada ini.'; list.innerHTML=''; return; }
  const r0=rows[0];
  if(last)last.innerHTML=`Terakhir diisi: <b>${escHtml(p2hDateText(r0.created_at))}</b> oleh <b>${escHtml(r0.driver_name||'Sopir')}</b>`;
  list.innerHTML=rows.slice(0,10).map(r=>{
    const sm=p2hSummary(r);
    const layak=r.operation_allowed===true?['normal','Layak operasi']:r.operation_allowed===false?['mendesak','Tidak layak']:['wait','Menunggu penilaian'];
    return `<details class="p2h-entry" style="border-bottom:1px solid var(--border,#e5e7eb);padding:6px 0;">
      <summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;list-style:none;">
        <span><b>${escHtml(p2hDateText(r.created_at))}</b><br><span style="font-size:11.5px;color:var(--text-faint);">${escHtml(r.driver_name||'Sopir')}${r.shift_name?' · Shift '+escHtml(r.shift_name):''} · ${sm.problems?escHtml(String(sm.problems))+' item bermasalah':'semua item baik'}</span></span>
        <span class="chip ${layak[0]}">${layak[1]}</span>
      </summary>${p2hDetailHtml(r)}</details>`;
  }).join('')+(rows.length>10?`<div class="hint" style="margin-top:8px;">Menampilkan 10 P2H terbaru dari ${rows.length}.</div>`:'');
}
async function loadArmadaP2H(f){
  const plate=f.plate;
  window.__p2hCache=window.__p2hCache||{};
  const role=(typeof currentUser!=='undefined'&&currentUser)?currentUser.role:null;
  if(role!=='admin'&&role!=='pimpinan')return;
  const list=document.getElementById('da-p2h-list'), last=document.getElementById('da-p2h-last');
  if(last)last.textContent='Memuat riwayat P2H…'; if(list)list.innerHTML='';
  try{
    const rows=await apiGet('/vehicle-checklists?truck='+encodeURIComponent(plate));
    window.__p2hCache[plate]=Array.isArray(rows)?rows:[];
    if(document.getElementById('da-plate')?.textContent!==plate)return; // pengguna sudah membuka armada lain
    renderArmadaP2H(plate,window.__p2hCache[plate]);
    renderArmadaDiary(f);
  }catch(e){ if(last)last.textContent='Riwayat P2H belum dapat dimuat: '+e.message; }
}
function renderArmadaDiary(f){
  // Vehicle Diary dirakit dari aktivitas yang benar-benar ada di data API.
  // Jangan membuat tanggal atau aktivitas contoh ketika datanya kosong.
  const diary=[];
  const dateValue=x=>x?.date||x?.created_at||x?.reported_at||x?.updated_at||x?.tanggal||null;
  const addDiary=(date,title,desc)=>diary.push({date:date||null,title,desc:desc||''});
  complaints.filter(c=>String(c.truck||'').trim().toUpperCase()===String(f.plate||'').trim().toUpperCase())
    .forEach(c=>addDiary(dateValue(c), 'Keluhan dilaporkan', `${c.no?c.no+' · ':''}${c.title||c.cat||'Keluhan kendaraan'}${c.status?' · '+(statusLabel[c.status]||c.status):''}`));
  maintenance.filter(m=>String(m.truck||'').trim().toUpperCase()===String(f.plate||'').trim().toUpperCase())
    .forEach(m=>addDiary(dateValue(m), 'Aktivitas maintenance', `${m.no?m.no+' · ':''}${m.description||m.title||m.sparepart||m.name||'Maintenance kendaraan'}${m.status?' · '+(typeof maintLabel==='function'?maintLabel(m.status):m.status):''}`));
  (window.__p2hCache&&window.__p2hCache[f.plate]||[]).forEach(r=>{
    const sm=p2hSummary(r);
    addDiary(r.created_at,'P2H diisi',`${r.driver_name||'Sopir'}${r.shift_name?' · Shift '+r.shift_name:''} · ${sm.problems?sm.problems+' item bermasalah':'semua item baik'}${r.operation_allowed===true?' · layak operasi':r.operation_allowed===false?' · TIDAK layak operasi':''}`);
  });
  if(f.km!==null && f.km!==undefined && String(f.km)!=='') {
    addDiary(null,'KM terakhir tersimpan',`${Number(f.km).toLocaleString('id-ID')} km · ${kmSourceLabel(f.src)}`);
  }
  diary.sort((a,b)=>{
    const da=a.date?new Date(a.date).getTime():0, db=b.date?new Date(b.date).getTime():0;
    return db-da;
  });
  const diaryEl=document.getElementById('da-diary');
  diaryEl.innerHTML=diary.length?diary.map(a=>`<div class="t-item"><div class="date">${a.date?escapeDiaryText(formatDiaryDate(a.date)):'Tanggal tidak tersedia'}</div><div class="desc"><strong>${escapeDiaryText(a.title)}</strong>${a.desc?' — '+escapeDiaryText(a.desc):''}</div></div>`).join(''):'<div class="empty">Belum ada riwayat aktivitas yang tercatat untuk truck ini.</div>';

}

/* ================= DETAIL SOPIR (full page) ================= */
function openSopirDetail(id){
  const d = drivers.find(x=>x.id===id);
  if(!d) return;
  document.getElementById('ds-name').textContent = d.name;
  document.getElementById('ds-id-sub').textContent = d.id+' · Sopir';
  document.getElementById('ds-status-chip').className = 'chip '+(d.status==='Aktif'?'normal':'done');
  document.getElementById('ds-status-chip').textContent = d.status;
  document.getElementById('ds-id').textContent = d.id;
  document.getElementById('ds-name2').textContent = d.name;
  document.getElementById('ds-phone').textContent = d.phone;
  document.getElementById('ds-truck').textContent = d.truck;
  document.getElementById('ds-status').textContent = d.status;

  // Wire action buttons on the driver detail page.
  const editBtn=document.getElementById('btn-edit-sopir');
  const deleteBtn=document.getElementById('btn-delete-sopir');
  if(editBtn) editBtn.onclick=()=>openSopirEditModal(id);
  if(deleteBtn) deleteBtn.onclick=()=>openSopirDeleteModal(id);

  const list = complaints.filter(c=>c.truck===d.truck);
  document.getElementById('ds-complaints-list').innerHTML = list.length ? list.map(c=>`
    <div class="row-item"><div class="meta"><div class="t1">${escHtml(c.title)}</div><div class="t2">${escHtml(c.date)} · ${escHtml(c.cat)}</div></div><span class="chip ${escHtml(c.status)}">${escHtml(statusLabel[c.status])}</span></div>`).join('')
    : '<div class="panel-body empty">Belum ada keluhan yang dilaporkan sopir ini.</div>';

  goView('detail-sopir');
}

/* ================= KELUHAN DETAIL / STATUS UPDATE (full page) ================= */
function openKeluhanDetail(no){
  const c = complaints.find(x=>x.no===no);
  if(!c) return;
  document.getElementById('sk-no').textContent = c.no;
  document.getElementById('sk-truck-sub').textContent = c.truck+' · '+c.cat;
  document.getElementById('sk-status-chip').className = 'chip ' + c.status;
  document.getElementById('sk-status-chip').textContent = statusLabel[c.status];
  document.getElementById('sk-truck').textContent = c.truck;
  document.getElementById('sk-cat').textContent = c.cat;
  document.getElementById('sk-sev').textContent = c.sev;
  document.getElementById('sk-date').textContent = c.date;
  document.getElementById('sk-title').textContent = c.title;
  document.getElementById('sk-status-select').value = c.status;
  const canManage = window.currentUser?.role === 'admin';
  const statusPanel = document.getElementById('sk-save-status')?.closest('.panel');
  if(statusPanel) statusPanel.style.display = canManage ? '' : 'none';
  document.getElementById('sk-buat-maintenance').style.display = (canManage && (c.status==='wait'||c.status==='done')) ? 'none' : 'flex';
  if(!canManage) document.getElementById('sk-buat-maintenance').style.display = 'none';
  loadComplaintAttachments(c.no);

  const linkedMaint = maintenance.find(m=>m.keluhanNo===c.no);
  const maintPanel = document.getElementById('sk-maint-panel');
  if(linkedMaint){
    maintPanel.style.display='block';
    const extra = maintenanceDetailExtra[linkedMaint.no] || {items:[]};
    const itemsHtml = extra.items.length ? extra.items.map(it=>`
      <div class="row-item"><div class="meta"><div class="t1">${escHtml(it.name)}</div><div class="t2">Beli ${escHtml(it.qtyBeli)} · Pakai ${escHtml(it.qtyPakai)} · Sisa ${escHtml(it.qtySisa)} — ${fmtRp(it.price)}/unit</div></div></div>`).join('')
      : '<div class="panel-body empty">Belum ada sparepart tercatat.</div>';
    document.getElementById('sk-maint-body').innerHTML = `
      <div class="row-item" style="cursor:pointer;" data-open-maint="${escHtml(linkedMaint.no)}"><div class="meta"><div class="t1">${escHtml(linkedMaint.no)} — ${escHtml(linkedMaint.type)}</div><div class="t2">${escHtml(linkedMaint.date)} · ${escHtml(linkedMaint.performer)}</div></div><span class="chip ${maintChip(linkedMaint.status)}">${maintLabel(linkedMaint.status)}</span></div>
      <div style="font-size:10.5px;color:var(--text-faint);font-weight:700;letter-spacing:.5px;margin:12px 0 4px;">SPAREPART DIGUNAKAN</div>
      ${itemsHtml}
      <div style="text-align:right;font-size:12.5px;margin-top:8px;"><b>Total Biaya: ${fmtRp(linkedMaint.cost)}</b></div>`;
    const linkedRow = document.querySelector('#sk-maint-body [data-open-maint]');
    if(linkedRow) linkedRow.addEventListener('click',()=>openMaintenanceDetail(linkedRow.dataset.openMaint));
  } else {
    maintPanel.style.display='none';
  }

  document.getElementById('sk-save-status').onclick = ()=>{
    const newStatus = document.getElementById('sk-status-select').value;
    c.status = newStatus;
    showToast('Status keluhan '+c.no+' diperbarui menjadi "'+statusLabel[newStatus]+'".');
    renderLatestComplaints();
    renderKanban();
    openKeluhanDetail(c.no);
  };
  goView('detail-keluhan');
}
function sevColor(s){return s==='Berat'?'var(--red)':s==='Sedang'?'var(--amber)':'var(--green)';}
function renderMaintenanceTable(){
 const el=document.getElementById('maintenance-table-body');
 el.innerHTML=maintenance.map(m=>`<tr data-no="${escHtml(m.no)}" class="clickable-row"><td><b>${escHtml(m.no)}</b></td><td>${escHtml(fleet.find(f=>f.plate===m.truck)?.unit||m.truck)}</td><td>${escHtml(m.date)}</td><td>${escHtml(m.type)}</td><td>${escHtml(m.performer)}</td><td>${fmtRp(m.cost)}</td><td><span class="chip ${maintChip(m.status)}">${maintLabel(m.status)}</span></td><td><div class="action-cell"><button class="btn sm" data-edit-maint="${escHtml(m.no)}">Edit</button><button class="btn sm danger" data-delete-maint="${escHtml(m.no)}">Hapus</button></div></td></tr>`).join('');
 el.querySelectorAll('tr').forEach(tr=>tr.addEventListener('click',e=>{if(e.target.closest('.action-cell'))return;openMaintenanceDetail(tr.dataset.no)}));
 el.querySelectorAll('[data-edit-maint]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openMaintenanceEditModal(b.dataset.editMaint)}));
 el.querySelectorAll('[data-delete-maint]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openMaintenanceDeleteModal(b.dataset.deleteMaint)}));
}
/* ================= DETAIL MAINTENANCE (full page) ================= */
const maintenanceDetailExtra = {};

async function loadMaintenanceAttachments(no){
  const el=document.getElementById('dm-nota'), photos=document.getElementById('dm-photos');
  const m=maintenance.find(x=>x.no===no);
  const thumb=r=>{
    const src=attachmentPublicUrl(r), image=String(r.mime_type||'').startsWith('image/'), video=String(r.mime_type||'').startsWith('video/');
    const media=image?`<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${escHtml(r.original_name||'')}" style="width:100%;height:90px;object-fit:cover;display:block;"></a>`:video?`<video src="${src}" controls style="width:100%;height:90px;"></video>`:`<a href="${src}" target="_blank" rel="noopener" style="display:flex;height:90px;align-items:center;justify-content:center;font-size:24px;">📄</a>`;
    return `<div style="border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--panel);">${media}<div style="padding:4px 6px;font-size:10.5px;word-break:break-word;">${escHtml(r.original_name||'')}</div></div>`;
  };
  const group=(title,rows,empty)=>`<div style="margin-bottom:12px;"><b>${title}</b>${rows.length?`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:6px;">${rows.map(thumb).join('')}</div>`:`<div style="color:var(--text-faint);margin-top:4px;">${empty}</div>`}</div>`;
  if(el)el.textContent='Memuat…'; if(photos)photos.textContent='Memuat dokumentasi…';
  try{
    const own=await apiGet(`/uploads?entity_type=maintenance&entity_no=${encodeURIComponent(no)}`);
    const nota=own.filter(x=>x.document_type==='purchase_receipt'), after=own.filter(x=>x.document_type==='after'), beforeOwn=own.filter(x=>x.document_type==='before'), sparepart=own.filter(x=>x.document_type==='sparepart');
    let beforeLinked=[];
    if(m&&m.keluhanNo){ try{ beforeLinked=await apiGet('/uploads?entity_type=complaint&entity_no='+encodeURIComponent(m.keluhanNo)); }catch{} }
    if(el)el.innerHTML=nota.length?nota.map(x=>`<a href="${attachmentPublicUrl(x)}" target="_blank" rel="noopener" style="color:var(--red);text-decoration:underline;display:block;">📎 ${escHtml(x.original_name)}</a>`).join(''):'—';
    if(photos)photos.innerHTML=
      group('Foto Sebelum'+(m&&m.keluhanNo?' (dari laporan sopir, keluhan '+escHtml(m.keluhanNo)+')':''),[...beforeLinked,...beforeOwn],m&&m.keluhanNo?'Sopir tidak mengirim foto pada keluhan ini.':'Tidak ada foto kondisi awal.')+
      group('Foto Sparepart',sparepart,'Tidak ada foto sparepart.')+
      group('Foto Sesudah (diunggah sopir)',after,m&&m.status==='selesai'?'Tidak ada foto sesudah.':'Menunggu sopir menyelesaikan pengerjaan dan mengunggah foto sesudah.');
  }catch(e){ if(el)el.textContent='—'; if(photos)photos.textContent='Dokumentasi gagal dimuat: '+e.message; }
}

function openMaintenanceDetail(no){
  const m = maintenance.find(x=>x.no===no);
  if(!m) return;
  const extra = maintenanceDetailExtra[no] || {kerusakan:'—',tindakan:'—',hasil:'—',items:[],supplier:'—',nota:[],fotoSebelum:[],fotoSesudah:[]};
  document.getElementById('dm-no').textContent = m.no;
  document.getElementById('dm-truck-sub').textContent = m.truck+' · '+m.date;
  document.getElementById('dm-status-chip').className = 'chip '+maintChip(m.status);
  document.getElementById('dm-status-chip').textContent = maintLabel(m.status);
  document.getElementById('dm-truck').textContent = m.truck;
  document.getElementById('dm-date').textContent = m.date;
  document.getElementById('dm-type').textContent = m.type;
  document.getElementById('dm-performer').textContent = m.performer;
  document.getElementById('dm-cost').textContent = fmtRp(m.cost);
  document.getElementById('dm-kerusakan').textContent = extra.kerusakan;
  document.getElementById('dm-tindakan').textContent = extra.tindakan;
  document.getElementById('dm-hasil').textContent = extra.hasil;
  document.getElementById('dm-supplier').textContent = extra.supplier || '—';
  document.getElementById('dm-nota').innerHTML = extra.nota && extra.nota.length ? extra.nota.map(n=>`<a href="#" style="color:var(--red);text-decoration:underline;display:block;">📎 ${escHtml(n.filename)}</a>`).join('') : '—';
  loadMaintenanceAttachments(no);
  const totalSisaQty = extra.items.reduce((a,it)=>a+(Number(it.qtySisa)||0),0);
  document.getElementById('dm-sisa-summary').textContent = totalSisaQty ? totalSisaQty+' item masih tersisa dari pengadaan' : 'Tidak ada sisa';
  document.getElementById('dm-sparepart-body').innerHTML = extra.items.length ? extra.items.map(it=>`
    <tr><td data-label="Sparepart">${escHtml(it.name)}</td><td data-label="Dibeli">${escHtml(it.qtyBeli)}</td><td data-label="Terpakai">${escHtml(it.qtyPakai)}</td><td data-label="Sisa">${escHtml(it.qtySisa)}</td><td data-label="Harga">${fmtRp(it.price)}</td><td data-label="Nilai Beli">${fmtRp(it.qtyBeli*it.price)}</td></tr>`).join('')
    : '<tr><td colspan="6" class="sub">Tidak ada sparepart tercatat.</td></tr>';

  // Action buttons on the detail page must be wired every time the detail is opened.
  // This also keeps the buttons working after navigating back and opening another maintenance.
  const editBtn=document.getElementById('btn-edit-maintenance');
  const deleteBtn=document.getElementById('btn-delete-maintenance');
  if(editBtn) editBtn.onclick=()=>openMaintenanceEditModal(no);
  if(deleteBtn) deleteBtn.onclick=()=>openMaintenanceDeleteModal(no);

  goView('detail-maintenance');
}



async function loadComplaintAttachments(no){
  const box=document.getElementById('sk-attachments'); if(!box)return;
  box.innerHTML='<div class="empty">Memuat foto bukti dari database…</div>';
  try{
    const rows=await apiGet('/uploads?entity_type=complaint&entity_no='+encodeURIComponent(no));
    if(!rows.length){box.innerHTML='<div class="empty">Sopir tidak mengirim foto bukti pada keluhan ini.</div>';return;}
    const labels={damage:'Foto Kerusakan',before:'Foto Sebelum',after:'Foto Sesudah',purchase_receipt:'Bukti Pembelian',sparepart:'Foto Sparepart',other:'Dokumen'};
    box.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;">'+rows.map(r=>{
      const src=attachmentPublicUrl(r); const image=String(r.mime_type||'').startsWith('image/'); const video=String(r.mime_type||'').startsWith('video/');
      return `<div style="border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--panel);">
        <div style="height:120px;background:var(--surface);display:flex;align-items:center;justify-content:center;">${image?`<a href="${src}" target="_blank"><img src="${src}" alt="${escHtml(r.original_name)}" style="width:100%;height:120px;object-fit:cover;"></a>`:video?`<video src="${src}" controls style="width:100%;height:120px;object-fit:cover;"></video>`:'📄'}</div>
        <div style="padding:8px;font-size:11px;"><b>${escHtml(labels[r.document_type]||r.document_type)}</b><div style="margin-top:3px;color:var(--text-faint);word-break:break-word;">${escHtml(r.original_name)}</div><a href="${src}" target="_blank" download>Download</a></div>
      </div>`;
    }).join('')+'</div>';
  }catch(e){box.innerHTML='<div class="empty">Foto gagal dimuat: '+escHtml(String(e.message||e))+'</div>';}
}
