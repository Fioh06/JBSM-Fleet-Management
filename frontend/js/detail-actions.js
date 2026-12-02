(function(){
  function bind(id, fn){
    const el=document.getElementById(id); if(!el)return;
    el.type='button'; el.style.pointerEvents='auto';
    el.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();try{fn();}catch(err){console.error('[JBSM detail action]',id,err);if(typeof showToast==='function')showToast('Aksi tidak dapat dijalankan: '+(err.message||err));}},true);
  }
  const fleetId=()=>{const v=document.getElementById('da-id')?.textContent?.trim()||'';return v==='—'?'':v;};
  const driverId=()=>{const v=document.getElementById('ds-id')?.textContent?.trim()||'';return v==='—'?'':v;};
  const maintNo=()=>document.getElementById('dm-no')?.textContent?.trim()||'';
  bind('btn-edit-armada',()=>{const id=fleetId();if(!id)throw new Error('ID armada tidak ditemukan.');openArmadaEditModal(id);});
  bind('btn-delete-armada',()=>{const id=fleetId();if(!id)throw new Error('ID armada tidak ditemukan.');openArmadaDeleteModal(id);});
  bind('btn-edit-sopir',()=>{const id=driverId();if(!id)throw new Error('ID sopir tidak ditemukan.');openSopirEditModal(id);});
  bind('btn-delete-sopir',()=>{const id=driverId();if(!id)throw new Error('ID sopir tidak ditemukan.');openSopirDeleteModal(id);});
  bind('btn-edit-maintenance',()=>{const no=maintNo();if(!no)throw new Error('Nomor maintenance tidak ditemukan.');openMaintenanceEditModal(no);});
  bind('btn-delete-maintenance',()=>{const no=maintNo();if(!no)throw new Error('Nomor maintenance tidak ditemukan.');openMaintenanceDeleteModal(no);});
  bind('btn-edit-status',()=>{const no=maintNo();if(!no)throw new Error('Nomor maintenance tidak ditemukan.');if(typeof openEditStatusModal!=='function')throw new Error('Form status maintenance belum siap.');openEditStatusModal(no);});
  window.jbsmDetailActionBindingsReady=true;
})();
