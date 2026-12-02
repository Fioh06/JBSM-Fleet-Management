/* ================= INIT ================= */
renderFleetCondition();renderLatestComplaints();renderArmadaTable();renderSopirTable();
renderKanban();renderMaintenanceTable();renderLaporanTable('maintenance');
renderSopirLists();renderPimpinan();renderContactMgmt();initCharts();renderWizard();

if(typeof populateTruckSelect==='function'){populateTruckSelect('ts-truck-select');populateTruckSelect('cm-truck-select'); if(byId('cm-date')&&!byId('cm-date').value)byId('cm-date').value=todayISO();}

// PHP 1:1 API integration is initialized by js/api.js.


/* ================= RESPONSIVE SIDEBAR ================= */
(function initResponsiveSidebar(){
  const app=document.querySelector('#view-app .app');
  const sidebar=document.getElementById('app-sidebar');
  const toggle=document.getElementById('sidebar-toggle');
  const mobileToggle=document.getElementById('mobile-menu-toggle');
  const overlay=document.getElementById('sidebar-overlay');
  if(!app || !sidebar) return;
  const isMobile=()=>window.matchMedia('(max-width: 800px)').matches;
  const setMobileOpen=(open)=>{
    app.classList.toggle('sidebar-mobile-open', open);
    if(mobileToggle) mobileToggle.setAttribute('aria-expanded', String(open));
    if(overlay) overlay.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('sidebar-open-lock', open && isMobile());
  };
  const setDesktopCollapsed=(collapsed)=>{
    app.classList.toggle('sidebar-collapsed', collapsed);
    if(toggle) toggle.setAttribute('aria-expanded', String(!collapsed));
    localStorage.setItem('jbsm-sidebar-collapsed', collapsed?'1':'0');
  };
  if(!isMobile()) setDesktopCollapsed(localStorage.getItem('jbsm-sidebar-collapsed')==='1');
  else setDesktopCollapsed(false);
  toggle?.addEventListener('click',()=>isMobile()?setMobileOpen(false):setDesktopCollapsed(!app.classList.contains('sidebar-collapsed')));
  mobileToggle?.addEventListener('click',()=>setMobileOpen(!app.classList.contains('sidebar-mobile-open')));
  overlay?.addEventListener('click',()=>setMobileOpen(false));
  document.querySelectorAll('.nav-item,[data-nav]').forEach(item=>item.addEventListener('click',()=>{if(isMobile())setMobileOpen(false);}));
  window.addEventListener('resize',()=>{
    if(isMobile()){setDesktopCollapsed(false);}
    else{setMobileOpen(false);setDesktopCollapsed(localStorage.getItem('jbsm-sidebar-collapsed')==='1');}
  });
})();


/* ================= LIVE TABLE SEARCH / FILTER =================
   Search controls filter the currently rendered database-backed rows. */
function initTableSearchAndFilters(){
  const configs=[
    {view:'admin-armada',body:'armada-table-body',search:'Cari nomor polisi atau ID truck',filters:[{index:6,selectText:'Semua kondisi'},{index:7,selectText:'Semua status'}]},
    {view:'admin-maintenance',body:'maintenance-table-body',search:'Cari nomor maintenance atau truck',filters:[{index:6,selectText:'Semua status'}]}
  ];
  configs.forEach(cfg=>{
    const view=document.getElementById(cfg.view), body=document.getElementById(cfg.body); if(!view||!body)return;
    const search=view.querySelector('input.search');
    const selects=[...view.querySelectorAll('select.filter')];
    const apply=()=>{
      const q=(search?.value||'').trim().toLocaleLowerCase('id-ID');
      const rows=[...body.querySelectorAll('tr:not([data-search-empty])')];
      rows.forEach(row=>{
        const text=(row.innerText||row.textContent||'').toLocaleLowerCase('id-ID');
        let show=!q||text.includes(q);
        cfg.filters.forEach((filter,i)=>{
          const sel=selects[i]; const value=sel?.value||'';
          if(value && !value.startsWith('Semua')){
            const cell=(row.cells[filter.index]?.innerText||'').trim().toLocaleLowerCase('id-ID');
            const wanted=value.trim().toLocaleLowerCase('id-ID');
            show=show&&(cell===wanted||cell.includes(wanted));
          }
        });
        row.style.display=show?'':'none';
      });
      let empty=body.querySelector('[data-search-empty]');
      const visible=rows.some(r=>r.style.display!=='none');
      if(!visible && rows.length){if(!empty){empty=document.createElement('tr');empty.dataset.searchEmpty='1';empty.innerHTML=`<td colspan="${rows[0].cells.length||8}" style="text-align:center;padding:22px;color:var(--text-faint);">Tidak ada data yang cocok dengan pencarian/filter.</td>`;body.appendChild(empty);}}else empty?.remove();
    };
    search?.addEventListener('input',apply); selects.forEach(sel=>sel.addEventListener('change',apply));
    // Render ulang tabel setelah data API berubah, lalu pasang filter saat event input/change berikutnya.
    // Abaikan perubahan yang hanya berasal dari baris 'tidak ada data' buatan filter ini sendiri,
    // kalau tidak, filter memicu dirinya sendiri tanpa henti dan halaman membeku.
    const ownOnly=n=>n.nodeType===1&&n.dataset&&n.dataset.searchEmpty;
    const observer=new MutationObserver(muts=>{
      if(muts.every(m=>[...m.addedNodes,...m.removedNodes].every(ownOnly)))return;
      apply();
    });
    observer.observe(body,{childList:true});
  });
}
document.addEventListener('DOMContentLoaded',initTableSearchAndFilters);
