/* ================= RENDER HELPERS ================= */
function fmtRp(n){return 'Rp'+n.toLocaleString('id-ID');}

function renderFleetCondition(){
  document.getElementById('fleet-condition-list').innerHTML = fleet.slice(0,4).map(f=>`
    <div class="row-item"><div class="plate">${escHtml(f.plate)}</div>
      <div class="meta"><div class="t1">${escHtml(f.type)}</div><div class="t2">${f.km!=null?f.km.toLocaleString('id-ID')+' km':'Tidak tersedia'}</div></div>
      <span class="chip ${escHtml(condChipClass[f.cond]||'normal')}">${escHtml(condLabel[f.cond]||f.cond||'Tidak tersedia')}</span></div>`).join('');
}
function renderLatestComplaints(){
  const list = complaints.filter(c=>c.status==='wait').concat(complaints.filter(c=>c.status!=='wait')).slice(0,4);
  document.getElementById('latest-complaints-list').innerHTML = list.map(c=>`
    <div class="row-item">
      <div class="meta"><div class="t1">${escHtml(c.no)}<span style="margin-left:8px;"><span class="plate" style="font-size:10px;padding:3px 6px;">${escHtml(c.truck)}</span></span></div><div class="t2">${escHtml(c.title)} — ${escHtml(c.date)}</div></div>
      <span class="chip ${escHtml(c.status)}">${escHtml(statusLabel[c.status].toUpperCase())}</span>
    </div>`).join('');
}
function renderArmadaTable(){
 const el=document.getElementById('armada-table-body');
 el.innerHTML=fleet.map(f=>`<tr data-id="${escHtml(f.id)}" class="clickable-row"><td><b>${escHtml(f.unit)}</b></td><td><span class="plate">${escHtml(f.plate)}</span></td><td>${escHtml(f.type)}</td><td>${escHtml(f.kap)}</td><td>${escHtml(f.year??'Tidak tersedia')}</td><td>${f.km!=null?f.km.toLocaleString('id-ID')+' km':'Tidak tersedia'}</td><td><span class="chip ${escHtml(condChipClass[f.cond]||'normal')}">${escHtml(condLabel[f.cond]||f.cond||'Tidak tersedia')}</span></td><td><span class="chip ${f.status==='Aktif'?'normal':'done'}">${escHtml(f.status)}</span></td><td><div class="action-cell"><button class="btn sm" data-edit-fleet="${escHtml(f.id)}">Edit</button><button class="btn sm danger" data-delete-fleet="${escHtml(f.id)}">Hapus</button></div></td></tr>`).join('');
 el.querySelectorAll('tr').forEach(tr=>tr.addEventListener('click',e=>{if(e.target.closest('.action-cell'))return;openArmadaDetail(tr.dataset.id)}));
 el.querySelectorAll('[data-edit-fleet]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openArmadaEditModal(b.dataset.editFleet)}));
 el.querySelectorAll('[data-delete-fleet]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openArmadaDeleteModal(b.dataset.deleteFleet)}));
}
function renderSopirTable(){
 const el=document.getElementById('sopir-table-body');
 el.innerHTML=drivers.map(d=>`<tr data-id="${escHtml(d.id)}" class="clickable-row"><td>${escHtml(d.id)}</td><td><b>${escHtml(d.name)}</b></td><td>${escHtml(d.phone)}</td><td>${escHtml(d.truck)}</td><td><span class="chip ${d.status==='Aktif'?'normal':'done'}">${escHtml(d.status)}</span></td><td><div class="action-cell"><button class="btn sm" data-edit-driver="${escHtml(d.id)}">Edit</button><button class="btn sm danger" data-delete-driver="${escHtml(d.id)}">Hapus</button></div></td></tr>`).join('');
 el.querySelectorAll('tr').forEach(tr=>tr.addEventListener('click',e=>{if(e.target.closest('.action-cell'))return;openSopirDetail(tr.dataset.id)}));
 el.querySelectorAll('[data-edit-driver]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openSopirEditModal(b.dataset.editDriver)}));
 el.querySelectorAll('[data-delete-driver]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openSopirDeleteModal(b.dataset.deleteDriver)}));
}
function renderKanban(){
  const cols = [{key:'wait',label:'Menunggu Review'},{key:'maint',label:'Maintenance'},{key:'done',label:'Selesai'}];
  document.getElementById('kanban-keluhan').innerHTML = cols.map(col=>{
    const items = complaints.filter(c=>c.status===col.key);
    return `<div><div class="kcol-head"><h4>${escHtml(col.label)}</h4><span class="n">${items.length}</span></div>
      ${items.map(c=>`<div class="kcard" data-no="${escHtml(c.no)}" style="border-left-color:${sevColor(c.sev)}">
        <div class="top"><span class="cat">${escHtml(c.cat.toUpperCase())}</span><span class="chip ${c.sev==='Berat'?'mendesak':c.sev==='Sedang'?'periksa':'normal'}">${escHtml(c.sev)}</span></div>
        <div class="title">${escHtml(c.title)}</div><div class="foot"><span>${escHtml(c.truck)}</span><span>${escHtml(c.date)}</span></div></div>`).join('')}
    </div>`;
  }).join('');
  document.querySelectorAll('#kanban-keluhan .kcard').forEach(card=>{
    card.addEventListener('click',()=>openKeluhanDetail(card.dataset.no));
  });
  // Re-attach click on "Keluhan Terbaru" dashboard rows too
  document.querySelectorAll('#latest-complaints-list .row-item').forEach((row,i)=>{
    const list = complaints.filter(c=>c.status==='wait').concat(complaints.filter(c=>c.status!=='wait')).slice(0,4);
    if(list[i]){ row.style.cursor='pointer'; row.addEventListener('click',()=>openKeluhanDetail(list[i].no)); }
  });
  // Re-attach click on "Fleet Snapshot" dashboard rows too
  document.querySelectorAll('#fleet-condition-list .row-item').forEach((row,i)=>{
    const list = fleet.slice(0,4);
    if(list[i]){ row.style.cursor='pointer'; row.addEventListener('click',()=>openArmadaDetail(list[i].id)); }
  });
}

