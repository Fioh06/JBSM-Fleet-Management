/* ================= LAPORAN: DATE RANGE PICKER ================= */
const TODAY_REF = new Date(); TODAY_REF.setHours(0,0,0,0);
const idMonths = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function fmtID(d){return String(d.getDate()).padStart(2,'0')+' '+idMonths[d.getMonth()]+' '+d.getFullYear();}
function toInputVal(d){return d.toISOString().slice(0,10);}

function applyQuickRange(range){
  if(range==='all'){ document.getElementById('laporan-start').value=''; document.getElementById('laporan-end').value=''; updateLaporanLabel(); return; }
  let start, end = new Date(TODAY_REF);
  if(range==='today'){ start = new Date(TODAY_REF); }
  else if(range==='week'){ start = new Date(TODAY_REF); const day = (start.getDay()+6)%7; start.setDate(start.getDate()-day); }
  else if(range==='month'){ start = new Date(TODAY_REF.getFullYear(), TODAY_REF.getMonth(), 1); }
  else if(range==='3months'){ start = new Date(TODAY_REF); start.setMonth(start.getMonth()-3); }
  else if(range==='year'){ start = new Date(TODAY_REF.getFullYear(), 0, 1); }
  document.getElementById('laporan-start').value = toInputVal(start);
  document.getElementById('laporan-end').value = toInputVal(end);
  updateLaporanLabel();
}
document.querySelectorAll('.qr-btn').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.qr-btn').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');
  applyQuickRange(b.dataset.range);
  renderLaporanTable(currentReportType);
}));
function updateLaporanLabel(){
  const s = document.getElementById('laporan-start').value;
  const e = document.getElementById('laporan-end').value;
  if(!s && !e){ document.getElementById('laporan-range-label').textContent='Menampilkan semua riwayat yang tersedia'; }
  else if(s && e){
    document.getElementById('laporan-range-label').textContent =
      'Menampilkan data '+fmtID(new Date(s+'T00:00:00'))+' – '+fmtID(new Date(e+'T00:00:00'));
  }
}
document.getElementById('laporan-start').addEventListener('change',()=>{
  document.querySelectorAll('.qr-btn').forEach(x=>x.classList.remove('active'));
  updateLaporanLabel();
  renderLaporanTable(currentReportType);
});
document.getElementById('laporan-end').addEventListener('change',()=>{
  document.querySelectorAll('.qr-btn').forEach(x=>x.classList.remove('active'));
  updateLaporanLabel();
  renderLaporanTable(currentReportType);
});
document.getElementById('btn-apply-laporan').addEventListener('click',()=>{
  const s = document.getElementById('laporan-start').value;
  const e = document.getElementById('laporan-end').value;
  if(!s || !e){ showToast('Pilih tanggal mulai dan tanggal akhir terlebih dahulu.'); return; }
  if(new Date(s) > new Date(e)){ showToast('Tanggal mulai tidak boleh setelah tanggal akhir.'); return; }
  updateLaporanLabel();
  renderLaporanTable(currentReportType);
  showToast('Laporan diperbarui untuk rentang '+fmtID(new Date(s+'T00:00:00'))+' – '+fmtID(new Date(e+'T00:00:00'))+'.');
});
document.querySelectorAll('.report-tile').forEach(t=>t.addEventListener('click',()=>renderLaporanTable(t.dataset.report)));
document.getElementById('laporan-unit-select').innerHTML = fleet.map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.plate)} — ${escHtml(f.type)}</option>`).join('');
document.getElementById('cm-truck-select').innerHTML = fleet.map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.unit)} — ${escHtml(f.plate)} (${escHtml(f.id)})</option>`).join('');
document.getElementById('ts-truck-select').innerHTML = fleet.map(f=>`<option value="${escHtml(f.plate)}">${escHtml(f.unit)} — ${escHtml(f.plate)}</option>`).join('') + '<option value="— Belum ditugaskan —">— Belum ditugaskan —</option>';
document.getElementById('laporan-scope-select').addEventListener('change',()=>renderLaporanTable(currentReportType));
document.getElementById('laporan-unit-select').addEventListener('change',()=>renderLaporanTable(currentReportType));
document.getElementById('laporan-status-select').addEventListener('change',()=>renderLaporanTable(currentReportType));

