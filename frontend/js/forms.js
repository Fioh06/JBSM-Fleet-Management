/* ================= MODALS ================= */
document.querySelectorAll('[data-open-modal]').forEach(b=>b.addEventListener('click',()=>{document.getElementById(b.dataset.openModal).classList.add('show');}));
document.getElementById('btn-add-sopir').addEventListener('click',()=>document.getElementById('modal-tambah-sopir').classList.add('show'));
document.getElementById('btn-add-contact').addEventListener('click',()=>document.getElementById('modal-tambah-kontak').classList.add('show'));
document.querySelectorAll('[data-close-modal]').forEach(b=>b.addEventListener('click',(e)=>{
  const overlay = e.target.closest('.overlay'); overlay.classList.remove('show');
  if(e.target.dataset.toast) showToast(e.target.dataset.toast);
}));
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',(e)=>{if(e.target===o)o.classList.remove('show');}));
document.querySelectorAll('[data-toast]:not([data-close-modal])').forEach(b=>b.addEventListener('click',()=>showToast(b.dataset.toast)));

function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = '✓ '+msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),3200);
}

/* ================= FORM INTERACTIONS ================= */
document.querySelectorAll('.cat-pill').forEach(p=>p.addEventListener('click',()=>{p.parentElement.querySelectorAll('.cat-pill').forEach(x=>x.classList.remove('sel'));p.classList.add('sel');}));
document.querySelectorAll('.sev-pill').forEach(p=>p.addEventListener('click',()=>{p.parentElement.querySelectorAll('.sev-pill').forEach(x=>x.classList.remove('sel'));p.classList.add('sel');}));
document.querySelectorAll('.switch').forEach(s=>s.addEventListener('click',()=>s.classList.toggle('on')));

/* ================= COMPLAINT WIZARD =================
   Navigation is deliberately kept separate from API submission.
   api.js replaces only the final button handler, while this renderer
   updates the visible step and Back/Next labels. */
let wizStep = 1;
function renderWizard(){
  const panes=document.querySelectorAll('.wizard-pane');
  panes.forEach(p=>p.classList.toggle('active', Number(p.dataset.pane)===wizStep));
  document.querySelectorAll('[data-wstep]').forEach(n=>{
    const step=Number(n.dataset.wstep);
    n.classList.toggle('active',step===wizStep);
    n.classList.toggle('done',step<wizStep);
  });
  const back=byId('wiz-back'), next=byId('wiz-next');
  if(back){back.style.visibility=wizStep>1?'visible':'hidden';}
  if(next){next.textContent=wizStep>=3?'Kirim Keluhan':'Lanjut';}
  const me=window.currentUser?.driver_id?drivers.find(x=>x.id===window.currentUser.driver_id):drivers[0];
  const truck=me?.truck && me.truck!=='— Belum ditugaskan —'?me.truck:null;
  const rvTruck=byId('wiz-review-truck'); if(rvTruck) rvTruck.textContent=(truck||'Belum ada truck yang ditugaskan')+' · KM '+(byId('wiz-km')?.value||'tidak diisi');
  const rvTitle=byId('wiz-review-title'); if(rvTitle) rvTitle.textContent=byId('wiz-title')?.value.trim()||'—';
  const rvCat=byId('wiz-review-category'); if(rvCat) rvCat.textContent='Akan ditentukan sistem · '+(document.querySelector('.sev-pill.sel')?.textContent.trim()||'Sedang');
}

const wizBack=byId('wiz-back');
if(wizBack) wizBack.addEventListener('click',()=>{if(wizStep>1){wizStep--;renderWizard();}});
renderWizard();

/* Maintenance sparepart lines: purchase/use/remaining */
function fmtRpSafe(n){ return fmtRp(Number(n)||0); }
function updateSparepartLine(row){
  const buy=Number(row.querySelector('.sp-buy')?.value)||0;
  const use=Number(row.querySelector('.sp-use')?.value)||0;
  const price=Number(row.querySelector('.sp-price')?.value)||0;
  const remain=Math.max(buy-use,0);
  row.querySelector('.sp-remain').textContent=remain;
  row.querySelector('.sp-subtotal').textContent=fmtRpSafe(buy*price);
  row.dataset.invalid=use>buy?'1':'0';
  updateSparepartTotal();
}
function updateSparepartTotal(){
  let total=0;
  document.querySelectorAll('#li-container .sparepart-line').forEach(row=>{total+=(Number(row.querySelector('.sp-buy')?.value)||0)*(Number(row.querySelector('.sp-price')?.value)||0);});
  const el=document.getElementById('li-total-cost'); if(el) el.textContent=fmtRpSafe(total);
}
function bindSparepartLine(row){
  row.querySelectorAll('.sp-buy,.sp-use,.sp-price').forEach(i=>i.addEventListener('input',()=>updateSparepartLine(row)));
  row.querySelector('.li-remove')?.addEventListener('click',(e)=>{e.preventDefault();e.stopPropagation();row.remove();updateSparepartTotal();});
  updateSparepartLine(row);
}
const firstSparepartLine=document.querySelector('#li-container .sparepart-line');
if(firstSparepartLine) bindSparepartLine(firstSparepartLine);

// Kosongkan seluruh baris sparepart saat form maintenance dibuka, agar tidak
// menampilkan nilai bawaan (dibeli/terpakai/harga) sebelum admin mengisinya.
window.resetCreateLineItems=function(){
  const container=document.getElementById('li-container'); if(!container)return;
  const rows=[...container.querySelectorAll('.sparepart-line')];
  rows.slice(1).forEach(r=>r.remove());
  const row=rows[0];
  if(row){
    row.querySelectorAll('input').forEach(i=>{ i.value=''; });
    updateSparepartLine(row);
  }
  updateSparepartTotal();
};

// Use event delegation so the controls keep working even if the modal/form is
// re-rendered by another module after this file has loaded.
document.addEventListener('click',(e)=>{
  const add=e.target.closest('#btn-add-line');
  if(add){
    e.preventDefault(); e.stopPropagation();
    const container=document.getElementById('li-container');
    if(!container)return;
    const row=document.createElement('div'); row.className='li-row sparepart-line';
    row.innerHTML=`<input class="sp-name" type="text" placeholder="Nama sparepart">
      <input class="sp-buy" type="number" min="0" placeholder="0"><input class="sp-use" type="number" min="0" placeholder="0"><div class="sp-remain" style="font-family:'Oswald';font-size:12.5px;">0</div>
      <input class="sp-price" type="number" min="0" placeholder="0"><div class="sp-subtotal" style="font-family:'Oswald';font-size:12.5px;">Rp0</div><button type="button" class="li-remove" aria-label="Hapus sparepart">&times;</button>`;
    container.appendChild(row); bindSparepartLine(row); return;
  }
  const remove=e.target.closest('#li-container .li-remove');
  if(remove){
    e.preventDefault(); e.stopPropagation();
    const row=remove.closest('.sparepart-line');
    if(row){row.remove();updateSparepartTotal();}
  }
});

/* Tabs (riwayat) */
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{
  t.parentElement.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
  t.classList.add('active');
  document.querySelectorAll('.tabpane').forEach(p=>p.classList.toggle('active',p.id===t.dataset.tab));
}));



/* Saran nama sparepart berdasarkan riwayat input dan transaksi yang sudah ada */
(function initSparepartAutocomplete(){
  const list=document.getElementById('sparepart-name-suggestions');
  if(!list)return;
  const norm=v=>String(v||'').trim();
  function refresh(){
    const names=new Set();
    try{(maintenance||[]).forEach(m=>(m.spareparts||[]).forEach(p=>{if(norm(p.name))names.add(norm(p.name));}));}catch{}
    try{JSON.parse(localStorage.getItem('jbsm_sparepart_names')||'[]').forEach(n=>{if(norm(n))names.add(norm(n));});}catch{}
    list.innerHTML=[...names].sort((a,b)=>a.localeCompare(b,'id')).map(n=>`<option value="${String(n).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}"></option>`).join('');
  }
  document.addEventListener('input',e=>{
    if(!e.target.matches('.sp-name'))return;
    refresh();
    const v=norm(e.target.value);
    if(v.length>=2){
      const names=[...list.options].map(o=>o.value);
      const hit=names.find(n=>n.toLocaleLowerCase('id').startsWith(v.toLocaleLowerCase('id')));
      // Native datalist presents matching suggestions without forcing a selection.
      if(hit)e.target.setAttribute('title','Saran tersedia: '+hit);
    }
  });
  document.addEventListener('change',e=>{
    if(!e.target.matches('.sp-name'))return;
    const v=norm(e.target.value); if(!v)return;
    try{
      const arr=JSON.parse(localStorage.getItem('jbsm_sparepart_names')||'[]');
      if(!arr.some(n=>String(n).toLowerCase()===v.toLowerCase()))arr.push(v);
      localStorage.setItem('jbsm_sparepart_names',JSON.stringify(arr.slice(-300)));
    }catch{}
    refresh();
  });
  document.addEventListener('focusin',e=>{if(e.target.matches('.sp-name'))refresh();});
  refresh();
})();


/* Autocomplete lintas form yang ringan: event delegation tanpa MutationObserver.
   Saran berasal dari data aplikasi + nilai yang dipelajari dari API.
   Nilai baru tidak dikunci; request disimpan dengan debounce agar tidak membebani server. */
(function initJbsmFormSuggestions(){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=s=>String(s??'').trim();
 const keyFor=el=>{const t=[el.id,el.name,el.placeholder,el.getAttribute('aria-label'),el.closest('.field')?.querySelector('label')?.textContent,el.closest('label')?.textContent].filter(Boolean).join(' ').toLocaleLowerCase('id');
  if(/sparepart|nama barang|nama item|barang/.test(t))return 'part';
  if(/nomor unit|no unit|unit truck|unit armada|unit kendaraan/.test(t))return 'unit';
  if(/nomor polisi|nopol|plat nomor|plate/.test(t))return 'plate';
  if(/driver|sopir|nama pengemudi/.test(t))return 'driver';
  if(/nomor keluhan|no keluhan|keluhan/.test(t))return 'complaint';
  if(/maintenance/.test(t)&&/nomor|no\b/.test(t))return 'maintenance';
  if(/jenis mobil|tipe kendaraan|jenis kendaraan/.test(t))return 'type';
  if(/kapasitas|kap tangki/.test(t))return 'capacity';
  if(/nama mitra|supplier|vendor/.test(t))return 'supplier';
  return null;
 };
 const baseValues=k=>{let out=[];try{switch(k){
  case'part':out=[...(window.reportSparepartRows||[]).map(x=>x.name),...(window.sparepartReport||[]).map(x=>x.name),...(window.maintenance||[]).flatMap(m=>(m.spareparts||[]).map(p=>p.name))];break;
  case'unit':out=(window.fleet||[]).map(x=>x.unit);out.push(...(window.reportSparepartRows||[]).map(x=>x.unit_no));break;
  case'plate':out=(window.fleet||[]).map(x=>x.plate);out.push(...(window.reportSparepartRows||[]).map(x=>x.truck));break;
  case'driver':out=(window.drivers||[]).map(x=>x.name);out.push(...(window.reportSparepartRows||[]).map(x=>x.driver_name));break;
  case'complaint':out=(window.complaints||[]).map(x=>x.no);break;
  case'maintenance':out=(window.maintenance||[]).map(x=>x.no);break;
  case'type':out=(window.fleet||[]).map(x=>x.type);out.push(...(window.reportSparepartRows||[]).map(x=>x.vehicle_type));break;
  case'capacity':out=(window.fleet||[]).map(x=>x.kap||x.capacity);out.push(...(window.reportSparepartRows||[]).map(x=>x.capacity));break;
  case'supplier':out=(window.reportSparepartRows||[]).map(x=>x.supplier);out.push(...(window.maintenance||[]).map(x=>x.supplier));break;
 }}catch{}return out.map(norm).filter(Boolean);};
 let learned={}; let learnedReady=false; let loadPromise=null; const listIds={};
 function readLocal(){try{const raw=JSON.parse(localStorage.getItem('jbsm_input_suggestions_v2')||'{}');Object.keys(raw).forEach(k=>{if(!Array.isArray(raw[k]))raw[k]=[];});return raw;}catch{return {};}}
 const local=readLocal();
 async function loadLearned(){if(learnedReady)return learned;if(loadPromise)return loadPromise;loadPromise=(async()=>{try{if(typeof apiGet==='function'){const r=await apiGet('/suggestions');learned=r?.suggestions||{};}}catch(e){/* Offline/API lama: gunakan saran lokal. */}learnedReady=true;return learned;})();return loadPromise;}
 function allValues(k){const rank=new Map();for(const v of baseValues(k)){const n=norm(v);if(n&&!rank.has(n.toLocaleLowerCase('id')))rank.set(n.toLocaleLowerCase('id'),{value:n,count:0});}for(const v of (learned[k]||[])){const n=norm(typeof v==='string'?v:v.value);if(!n)continue;const key=n.toLocaleLowerCase('id'),count=Number(v?.count||0);const old=rank.get(key);rank.set(key,{value:n,count:Math.max(count,old?.count||0)});}for(const v of (local[k]||[])){const n=norm(typeof v==='string'?v:v.value);if(!n)continue;const key=n.toLocaleLowerCase('id'),count=Number(v?.count||1);const old=rank.get(key);rank.set(key,{value:n,count:Math.max(count,old?.count||0)});}return [...rank.values()].sort((a,b)=>b.count-a.count||a.value.localeCompare(b.value,'id')).slice(0,80).map(x=>x.value);}
 function getList(k){let list=listIds[k]&&document.getElementById(listIds[k]);if(!list){const id='jbsm-suggest-'+k;list=document.getElementById(id);if(!list){list=document.createElement('datalist');list.id=id;document.body.appendChild(list);}listIds[k]=id;}return list;}
 function refresh(el,k){const list=getList(k);const prefix=norm(el.value).toLocaleLowerCase('id');const vals=allValues(k);const matching=prefix?vals.filter(v=>v.toLocaleLowerCase('id').includes(prefix)):vals;list.innerHTML=matching.slice(0,30).map(v=>`<option value="${esc(v)}"></option>`).join('');el.setAttribute('list',list.id);el.setAttribute('autocomplete','off');}
 const timers=new WeakMap(), lastSent=new WeakMap();
 function remember(el){const k=keyFor(el),value=norm(el.value);if(!k||!value||value.length>250||el.disabled||el.readOnly)return;const old=lastSent.get(el);if(old===value)return;lastSent.set(el,value);
  const arr=Array.isArray(local[k])?local[k]:[];const found=arr.find(x=>norm(typeof x==='string'?x:x.value).toLocaleLowerCase('id')===value.toLocaleLowerCase('id'));if(found&&typeof found==='object')found.count=(Number(found.count)||0)+1;else arr.push({value,count:1});local[k]=arr.slice(-300);try{localStorage.setItem('jbsm_input_suggestions_v2',JSON.stringify(local));}catch{}
  clearTimeout(timers.get(el));timers.set(el,setTimeout(async()=>{try{if(typeof apiPost==='function'){await apiPost('/suggestions',{category:k,value});const r=await apiGet('/suggestions');learned=r?.suggestions||learned;learnedReady=true;}}catch{/* Fallback lokal tetap aktif bila endpoint belum tersedia. */}},900));
 }
 function eligible(el){return el instanceof HTMLInputElement&&['text','search',''].includes(el.type)&&!el.disabled&&!el.readOnly&&el.type!=='password'&&el.type!=='email'&&el.type!=='date'&&el.type!=='number'&&!el.closest('[data-no-suggestions]');}
 document.addEventListener('focusin',e=>{const el=e.target;if(!eligible(el))return;const k=keyFor(el);if(k){refresh(el,k);loadLearned().then(()=>{if(document.activeElement===el)refresh(el,k);});}});
 document.addEventListener('input',e=>{const el=e.target;if(!eligible(el))return;const k=keyFor(el);if(k)refresh(el,k);});
 document.addEventListener('change',e=>{const el=e.target;if(eligible(el))remember(el);});
 document.addEventListener('focusout',e=>{const el=e.target;if(eligible(el))remember(el);});
 loadLearned();
})();
