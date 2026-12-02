/* ================= JBSM ACCOUNT / PROFILE V21 ================= */
(function(){
  const $=id=>document.getElementById(id);
  const roleLabel={admin:'ADMIN',pimpinan:'PIMPINAN',sopir:'SOPIR'};
  const esc=v=>String(v??'').replace(/[&<>'"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]));
  function openModal(){ $('modal-account')?.classList.add('show'); }
  function closeModal(){ $('modal-account')?.classList.remove('show'); }
  function toggleDriver(){ const wrap=$('account-driver-wrap'),role=$('account-role'); if(!wrap||!role)return; wrap.style.display=role.value==='sopir'?'block':'none'; }
  function driverLabel(d){
    const truck=d.truck&&d.truck!=='— Belum ditugaskan —'?` · ${d.truck}`:'';
    return `${d.id} · ${d.name}${truck}`;
  }
  function fillDriverOptions(selected=''){
    const el=$('account-driver'); if(!el)return;
    const active=drivers.filter(d=>d.status==='Aktif');
    el.innerHTML='<option value="">— Pilih Data Sopir —</option>'+active.map(d=>`<option value="${esc(d.id)}">${esc(driverLabel(d))}</option>`).join('');
    el.value=selected||'';
  }
  function vehicleText(u){
    if(u.role!=='sopir') return '—';
    if(u.driver_truck) return `${u.driver_truck}${u.driver_unit?` · ${u.driver_unit}`:''}`;
    return 'Belum ditugaskan';
  }
  async function loadAccounts(){
    const body=$('account-table-body'); if(!body||currentUser?.role!=='admin')return;
    body.innerHTML='<tr><td colspan="7">Memuat akun…</td></tr>';
    try{
      const rows=await apiGet('/users');
      const filter=($('account-status-filter')?.value||'all');
      const filtered=rows.filter(u=>filter==='all'||(filter==='active'?Number(u.is_active)===1:Number(u.is_active)===0));
      body.innerHTML=filtered.map(u=>`<tr>
        <td><b>${esc(u.name)}</b><div class="sub">${esc(u.phone||'')}</div></td>
        <td>${esc(u.username)}</td>
        <td><span class="chip ${u.role==='admin'?'mendesak':u.role==='pimpinan'?'normal':'proses'}">${roleLabel[u.role]||esc(u.role)}</span></td>
        <td>${u.role==='sopir'?`<b>${esc(u.driver_id||'—')}</b><div class="sub">${esc(u.driver_name||'Data sopir tidak ditemukan')}</div>`:'—'}</td>
        <td>${u.role==='sopir'?esc(vehicleText(u)):'—'}</td>
        <td><span class="chip ${Number(u.is_active)?'normal':'done'}">${Number(u.is_active)?'Aktif':'Nonaktif'}</span></td>
        <td><div class="account-actions"><button class="btn sm" data-account-edit="${esc(u.username)}">Edit</button>${Number(u.is_active)?`<button class="btn sm danger" data-account-deactivate="${esc(u.username)}">Nonaktifkan</button>`:`<button class="btn sm primary" data-account-activate="${esc(u.username)}">Aktifkan</button><button class="btn sm danger" data-account-delete="${esc(u.username)}">Hapus Permanen</button>`}</div></td>
      </tr>`).join('')||'<tr><td colspan="7">Tidak ada akun pada filter ini.</td></tr>';
      body.querySelectorAll('[data-account-edit]').forEach(b=>b.onclick=()=>editAccount(b.dataset.accountEdit));
      body.querySelectorAll('[data-account-deactivate]').forEach(b=>b.onclick=()=>setAccountStatus(b.dataset.accountDeactivate,'deactivate'));
      body.querySelectorAll('[data-account-activate]').forEach(b=>b.onclick=()=>setAccountStatus(b.dataset.accountActivate,'activate'));
      body.querySelectorAll('[data-account-delete]').forEach(b=>b.onclick=()=>deleteAccount(b.dataset.accountDelete));
    }catch(e){body.innerHTML=`<tr><td colspan="7">${esc(e.message)}</td></tr>`;}
  }
  async function editAccount(username){
    try{
      const rows=await apiGet('/users'),u=rows.find(x=>x.username===username); if(!u)return;
      $('account-modal-title').textContent='Edit Akun Pengguna'; $('account-edit-username').value=u.username;
      $('account-username').value=u.username; $('account-username').disabled=(u.username===currentUser?.username);
      $('account-name').value=u.name||''; $('account-phone').value=u.phone||''; $('account-role').value=u.role; $('account-active').value=String(u.is_active?1:0);
      $('account-password').value=''; fillDriverOptions(u.driver_id||''); toggleDriver(); openModal();
    }catch(e){showToast('Gagal memuat akun: '+e.message);}
  }
  function newAccount(){
    $('account-modal-title').textContent='Tambah Akun Pengguna'; $('account-edit-username').value=''; $('account-username').disabled=false;
    $('account-name').value=''; $('account-phone').value=''; $('account-role').value='admin'; $('account-active').value='1'; $('account-password').value='';
    fillDriverOptions(''); toggleDriver(); openModal();
  }
  async function saveAccount(){
    const edit=$('account-edit-username').value.trim();
    const payload={name:$('account-name').value.trim(),username:$('account-username').value.trim(),phone:$('account-phone').value.trim()||null,
      role:$('account-role').value,driver_id:$('account-role').value==='sopir'?($('account-driver').value||null):null,
      is_active:Number($('account-active').value),password:$('account-password').value};
    if(!payload.name||!payload.username){showToast('Nama dan username wajib diisi.');return;}
    if(!edit&&!payload.password){showToast('Password wajib diisi saat membuat akun.');return;}
    if(payload.password && payload.password.length<10){showToast('Password minimal 10 karakter.');return;}
    if(payload.role==='sopir'&&!payload.driver_id){showToast('Pilih Data Sopir untuk akun Sopir.');return;}
    try{
      if(edit) await apiPatch('/users/'+encodeURIComponent(edit),payload); else await apiPost('/users',payload);
      closeModal(); await loadAccounts(); showToast(edit?'Akun berhasil diperbarui.':'Akun berhasil dibuat.');
    }catch(e){showToast('Gagal menyimpan akun: '+String(e.message||e));}
  }
  async function setAccountStatus(username,action){
    const u=(await apiGet('/users')).find(x=>x.username===username); if(!u)return;
    const text=action==='deactivate'?`Nonaktifkan akun ${u.username}? Akun tidak dapat login, tetapi data historis tetap tersimpan.`:`Aktifkan kembali akun ${u.username}?`;
    if(!confirm(text))return;
    try{await apiPatch('/users/'+encodeURIComponent(username)+'/'+action,{});await loadAccounts();showToast(action==='deactivate'?'Akun berhasil dinonaktifkan.':'Akun berhasil diaktifkan kembali.');}
    catch(e){showToast('Gagal mengubah status akun: '+String(e.message||e));}
  }
  async function deleteAccount(username){
    const u=(await apiGet('/users')).find(x=>x.username===username); if(!u)return;
    if(!confirm(`Hapus permanen akun ${u.username}? Data login akan dihapus dan username dapat digunakan kembali. Data Sopir, Armada, Keluhan, dan Maintenance tidak ikut dihapus.`))return;
    try{await apiDelete('/users/'+encodeURIComponent(username));await loadAccounts();showToast('Akun berhasil dihapus permanen.');}
    catch(e){showToast('Gagal menghapus akun: '+String(e.message||e));}
  }
  async function loadProfile(){
    if(!currentUser)return;
    try{
      const u=await apiGet('/auth/me'); currentUser=u;window.currentUser=u;localStorage.setItem('jbsm-current-user',JSON.stringify(u));
      $('profile-name').value=u.name||''; $('profile-username').value=u.username||''; $('profile-role').value=roleLabel[u.role]||u.role||''; $('profile-phone').value=u.phone||'';
      $('profile-driver').value=u.driver_id?`${u.driver_id} · ${u.driver_name||'Nama tidak tersedia'}`:'Tidak terhubung';
      $('profile-vehicle').value=u.driver_truck?(u.driver_unit?`${u.driver_truck} · ${u.driver_unit}`:u.driver_truck):'Belum ditugaskan';
      $('profile-driver-status').textContent=u.role==='sopir'?(u.driver_id?`Akun ini terhubung ke data sopir ${u.driver_id}.`:'Akun Sopir belum terhubung ke Data Sopir.'):'Role ini tidak memerlukan ID Sopir.';
      $('user-name').textContent=u.name||'—'; $('user-role').textContent=roleLabel[u.role]||u.role||''; $('user-avatar').textContent=(u.name||'JB').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
    }catch(e){showToast('Gagal memuat profil: '+e.message);}
  }
  async function saveProfile(){try{const u=await apiPatch('/auth/me',{name:$('profile-name').value.trim(),phone:$('profile-phone').value.trim()||null});currentUser=u;window.currentUser=u;localStorage.setItem('jbsm-current-user',JSON.stringify(u));$('user-name').textContent=u.name;$('user-role').textContent=roleLabel[u.role]||u.role;$('user-avatar').textContent=(u.name||'JB').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();showToast('Profil berhasil diperbarui.');}catch(e){showToast('Gagal memperbarui profil: '+e.message);}}
  async function changePassword(){const old_password=$('profile-old-password').value,new_password=$('profile-new-password').value,confirm_password=$('profile-confirm-password').value;try{await apiPost('/auth/me/password',{old_password,new_password,confirm_password});$('profile-old-password').value='';$('profile-new-password').value='';$('profile-confirm-password').value='';showToast('Password berhasil diubah.');}catch(e){showToast('Gagal mengganti password: '+e.message);}}
  window.openProfile=()=>{goView('profile');loadProfile();}; window.loadAccounts=loadAccounts;
  document.querySelectorAll('[data-toggle-password]').forEach(b=>b.addEventListener('click',()=>{const input=$(b.dataset.togglePassword);if(!input)return;input.type=input.type==='password'?'text':'password';b.setAttribute('aria-label',input.type==='password'?'Tampilkan password':'Sembunyikan password');}));
  $('account-role')?.addEventListener('change',toggleDriver); $('account-status-filter')?.addEventListener('change',loadAccounts); $('btn-add-account')?.addEventListener('click',newAccount); $('save-account')?.addEventListener('click',saveAccount); $('save-profile')?.addEventListener('click',saveProfile); $('change-password')?.addEventListener('click',changePassword);
  document.querySelectorAll('[data-nav="profile"]').forEach(el=>el.addEventListener('click',()=>window.openProfile()));
  const observer=new MutationObserver(()=>{if(document.getElementById('admin-pengaturan')?.classList.contains('active'))loadAccounts();}); const target=document.querySelector('.content'); if(target)observer.observe(target,{subtree:true,attributes:true,attributeFilter:['class']});
  setTimeout(()=>{if(currentUser?.role==='admin')loadAccounts();},500);
})();
