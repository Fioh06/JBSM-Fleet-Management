/* ================= CRUD UI HELPERS =================
   Database CRUD is handled only by frontend/js/api.js.
   This file must not mutate application data directly.
*/
let currentCrudId=null;
const byId=id=>document.getElementById(id);
const showModal=id=>byId(id)?.classList.add('show');

function openArmadaEditModal(id){
  const f=fleet.find(x=>x.id===id); if(!f)return;
  currentCrudId=id;
  byId('ea-id').value=f.id; byId('ea-unit').value=f.unit; byId('ea-plate').value=f.plate;
  byId('ea-type').value=f.type; byId('ea-kap').value=f.kap; byId('ea-year').value=f.year??'';
  byId('ea-km').value=f.km??''; byId('ea-cond').value=['normal','periksa'].includes(f.cond)?f.cond:'periksa';
  byId('ea-status').value=f.status||'Aktif'; showModal('modal-edit-armada');
}
function openArmadaDeleteModal(id){
  currentCrudId=id; const f=fleet.find(x=>x.id===id);
  byId('delete-armada-text').textContent=`Hapus armada ${f?f.plate:id}? Data terkait dapat membatasi penghapusan.`;
  showModal('modal-hapus-armada');
}
function openSopirEditModal(id){
  const d=drivers.find(x=>x.id===id); if(!d)return;
  currentCrudId=id; byId('ed-id').value=d.id; byId('ed-name').value=d.name; byId('ed-phone').value=d.phone||''; byId('ed-status').value=d.status||'Aktif';
  byId('ed-truck').innerHTML='<option value="">— Belum ditugaskan —</option>'+fleet.map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.plate)}</option>`).join('');
  byId('ed-truck').value=d.truck==='— Belum ditugaskan —'?'':d.truck||''; showModal('modal-edit-sopir');
}
function openSopirDeleteModal(id){
  currentCrudId=id; const d=drivers.find(x=>x.id===id);
  byId('delete-sopir-text').textContent=`Hapus data sopir ${d?d.name:id}?`; showModal('modal-hapus-sopir');
}
function updateEditSparepartRow(row){
  const buy=Number(row.querySelector('.emi-buy')?.value)||0;
  const use=Number(row.querySelector('.emi-use')?.value)||0;
  const price=Number(row.querySelector('.emi-price')?.value)||0;
  const remain=Math.max(buy-use,0);
  const rem=row.querySelector('.emi-remain'); if(rem) rem.textContent=remain;
  const sub=row.querySelector('.emi-subtotal'); if(sub) sub.textContent=fmtRp(Number(buy*price)||0);
  row.dataset.invalid=use>buy?'1':'0';
  updateEditSparepartTotal();
}
function updateEditSparepartTotal(){
  let total=0;
  document.querySelectorAll('#em-items .li-row.sparepart-line').forEach(row=>{total+=(Number(row.querySelector('.emi-buy')?.value)||0)*(Number(row.querySelector('.emi-price')?.value)||0);});
  const el=byId('em-total-cost'); if(el) el.textContent=fmtRp(total);
}
function renderEditItems(items){
  const wrap=byId('em-items'); if(!wrap)return; wrap.innerHTML='';
  const head=document.createElement('div'); head.className='li-row head'; head.innerHTML='<div>Sparepart</div><div>Dibeli</div><div>Terpakai</div><div>Sisa</div><div>Harga</div><div>Nilai Beli</div><div></div>'; wrap.appendChild(head);
  (items.length?items:[{name:'',qtyBeli:0,qtyPakai:0,price:0}]).forEach(addEditItem);
  const total=document.createElement('div'); total.className='li-total'; total.innerHTML='<span style="color:var(--text-faint);">Total Pembelian</span><b id="em-total-cost">Rp0</b>'; wrap.appendChild(total);
  updateEditSparepartTotal();
}
function addEditItem(it){
  const row=document.createElement('div'); row.className='li-row sparepart-line';
  row.innerHTML=`<input class="emi-name" type="text" placeholder="Nama sparepart" value="${escHtml(it.name||'')}"><input class="emi-buy" type="number" min="0" value="${escHtml(it.qtyBeli??0)}" title="Dibeli"><input class="emi-use" type="number" min="0" value="${escHtml(it.qtyPakai??0)}" title="Terpakai"><div class="emi-remain" style="font-family:'Oswald';font-size:12.5px;">${Math.max(Number(it.qtyBeli??0)-Number(it.qtyPakai??0),0)}</div><input class="emi-price" type="number" min="0" value="${escHtml(it.price??0)}" title="Harga"><div class="emi-subtotal" style="font-family:'Oswald';font-size:12.5px;">Rp0</div><button class="li-remove" type="button" aria-label="Hapus sparepart">&times;</button>`;
  byId('em-items').appendChild(row);
  row.querySelectorAll('.emi-buy,.emi-use,.emi-price').forEach(i=>i.addEventListener('input',()=>updateEditSparepartRow(row)));
  row.querySelector('.li-remove').onclick=()=>{row.remove();updateEditSparepartTotal();};
  updateEditSparepartRow(row);
}
function openMaintenanceEditModal(no){
  const m=maintenance.find(x=>x.no===no); if(!m)return; currentCrudId=no;
  const x=maintenanceDetailExtra[no]||{items:[]}; byId('em-no').value=no;
  byId('em-truck').innerHTML=fleet.map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.plate)}</option>`).join(''); byId('em-truck').value=m.truck;
  byId('em-date').value=toInputDate(m.date); byId('em-km').value=m.km??''; byId('em-type').value=m.type; byId('em-performer').value=m.performer;
  const statusSel=byId('em-status');
  if(statusSel){
    if(![...statusSel.options].some(o=>o.value===m.status)){
      const o=document.createElement('option'); o.value=m.status; o.textContent=m.status==='selesai'?'Selesai (dikonfirmasi sopir)':m.status; o.disabled=true; statusSel.appendChild(o);
    }
    statusSel.value=m.status;
  }
  if(typeof populateMaintenanceComplaintSelect==='function') populateMaintenanceComplaintSelect(m.keluhanNo||'');
  byId('em-source').value=m.keluhanNo||'';
  if(typeof applyComplaintToMaintenance==='function'&&m.keluhanNo) applyComplaintToMaintenance('em',m.keluhanNo);
  if(typeof window.refreshMaintenanceBeforeLink==='function') window.refreshMaintenanceBeforeLink('em');
  if(typeof loadEditMaintenanceAttachments==='function') loadEditMaintenanceAttachments(no);
  byId('em-kerusakan').value=x.kerusakan||''; byId('em-tindakan').value=x.tindakan||''; byId('em-hasil').value=x.hasil||''; byId('em-supplier').value=x.supplier||'';
  if(typeof resetFilePicker==='function'){resetFilePicker('em-nota');resetFilePicker('em-foto-sparepart');resetFilePicker('em-foto-before');}
  renderEditItems(x.items||[]); showModal('modal-edit-maintenance');
}
function toInputDate(v){
  if(!v)return '';
  const value=String(v).trim();
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  const months={Jan:0,Feb:1,Mar:2,Apr:3,Mei:4,May:4,Jun:5,Jul:6,Agu:7,Aug:7,Sep:8,Okt:9,Oct:9,Nov:10,Des:11,Dec:11};
  let m=value.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if(m && months[m[2]]!==undefined){
    const d=new Date(Number(m[3]),months[m[2]],Number(m[1]));
    if(d.getFullYear()===Number(m[3]) && d.getMonth()===months[m[2]] && d.getDate()===Number(m[1])) return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  const parsed=new Date(value);
  return Number.isNaN(parsed.getTime())?'':`${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`;
}
function openMaintenanceDeleteModal(no){
  currentCrudId=no; const m=maintenance.find(x=>x.no===no);
  byId('delete-maint-text').textContent=`Hapus ${no} untuk ${m?m.truck:''}? Data sparepart transaksi juga akan dihapus.`; showModal('modal-hapus-maintenance');
}
function populateTruckSelect(id, includeAll=true){
  const el=byId(id); if(!el)return;
  const prev=el.value;
  el.innerHTML=(includeAll?'<option value="">— Pilih truck —</option>':'')+fleet.filter(f=>f.status==='Aktif').map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.unit||f.plate)} · ${escHtml(f.plate)}</option>`).join('');
  if(prev&&[...el.options].some(o=>o.value===prev)) el.value=prev;
}
function todayISO(){return new Date().toISOString().slice(0,10);}
function fmtIdDate(iso){const d=new Date(iso+'T00:00:00');return String(d.getDate()).padStart(2,'0')+' '+idMonths[d.getMonth()]+' '+d.getFullYear();}

if(byId('em-add-item')) byId('em-add-item').addEventListener('click',()=>addEditItem({name:'',qtyBeli:0,qtyPakai:0,price:0}));
