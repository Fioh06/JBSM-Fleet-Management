function renderSopirLists(){
  const me=currentUser?.driver_id?drivers.find(d=>d.id===currentUser.driver_id):drivers[0];
  const plate=me?.truck && me.truck!=='— Belum ditugaskan —' ? me.truck : '';
  const myComplaints=complaints.filter(c=>(me?.id && c.driver_id===me.id) || (plate && c.truck===plate));
  const active=myComplaints.filter(c=>!['done','selesai','closed'].includes(String(c.status||'').toLowerCase()));
  const activeBox=document.getElementById('sopir-active-complaint');
  if(activeBox){
    if(!active.length){ activeBox.innerHTML='<div class="empty">Belum ada keluhan aktif pada database.</div>'; }
    else {
      activeBox.innerHTML=active.slice(0,3).map(c=>{
        const order={wait:1,proses:2,maint:2,done:3}; const current=order[c.status]||1;
        return `<div><div style="font-size:12px;color:var(--text-faint);font-family:'Inter',sans-serif;margin-bottom:14px;">${escHtml(c.no)} · ${escHtml(c.title)}</div><div class="stepper-row">${[['wait','MENUNGGU<br>REVIEW'],['maint','MAINTENANCE'],['done','SELESAI']].map((x,i)=>`<div class="stepnum-wrap"><div class="stepnum ${i+1===current?'active':''} ${i+1<current?'done':''}">${i+1}</div><div class="slabel">${x[1]}</div></div>`).join('')}</div></div>`;
      }).join('');
    }
  }
  document.getElementById('sopir-km-history').innerHTML = plate && me?.id ? '<div class="empty">Riwayat KM belum tersedia di database.</div>' : '<div class="empty">Belum ada truck yang ditugaskan.</div>';
  document.getElementById('riw-keluhan-body').innerHTML = myComplaints.map(c=>`<tr><td>${escHtml(c.date)}</td><td>${escHtml(c.cat)}</td><td>${escHtml(c.title)}</td><td><span class="chip ${escHtml(c.status)}">${escHtml(statusLabel[c.status]||c.status)}</span></td></tr>`).join('') || '<tr><td colspan="4" class="sub">Belum ada riwayat keluhan.</td></tr>';
  document.getElementById('riw-maint-body').innerHTML = (plate?maintenance.filter(m=>m.truck===plate):[]).map(m=>`<tr><td>${escHtml(m.date)}</td><td>${escHtml(m.type)}</td><td class="sub">${m.status==='selesai'?'Sistem kembali normal':'—'}</td><td><span class="chip ${m.status==='selesai'?'normal':'proses'}">${escHtml(maintLabel(m.status))}</span></td></tr>`).join('') || '<tr><td colspan="4" class="sub">Belum ada riwayat maintenance.</td></tr>';
  document.getElementById('riw-km-body').innerHTML = '<tr><td colspan="3" class="sub">Riwayat KM belum tersedia di database.</td></tr>';
}
function renderPimpinan(){
  const list = fleet.filter(f=>f.cond==='mendesak'||f.cond==='periksa');
  document.getElementById('pimpinan-attention-list').innerHTML = list.map(f=>`<div class="row-item" data-id="${escHtml(f.id)}" style="cursor:pointer;"><span class="plate">${escHtml(f.plate)}</span>
      <div class="meta"><div class="t1">${escHtml(f.type)}</div><div class="t2">Kondisi: ${escHtml(condLabel[f.cond]||f.cond)}</div></div>
      <span class="chip ${f.cond==='mendesak'?'mendesak':'periksa'}">${escHtml((condLabel[f.cond]||f.cond).toUpperCase())}</span></div>`).join('')||'<div class="empty">Tidak ada unit yang perlu perhatian khusus.</div>';
  document.querySelectorAll('#pimpinan-attention-list .row-item').forEach(row=>{
    row.addEventListener('click',()=>openArmadaDetail(row.dataset.id));
  });
}
function renderContactMgmt(){
  document.getElementById('contact-mgmt-list').innerHTML = emergencyContacts.map(c=>`
    <div class="contact-mgmt-row">
      <div class="cm-avatar">${c.name.split(' ').map(w=>w[0]).slice(0,2).join('')}</div>
      <div class="cm-info"><div class="n">${escHtml(c.name)}</div><div class="r">${escHtml(c.role)}</div></div>
      <div class="cm-phone">${escHtml(c.phone)}</div>
      <span class="${c.primary?'badge-primary':'badge-backup'}">${c.primary?'UTAMA':'CADANGAN'}</span>
    </div>`).join('');
}

