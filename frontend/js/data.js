function escHtml(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
/* ================= APPLICATION STATE =================
   No operational dummy/mock records are stored here.
   Data is loaded from the PHP API + PostgreSQL by api.js.
*/
const fleet = [];
const complaints = [];
const maintenance = [];
const drivers = [];
const assignmentHistory = [];
const emergencyContacts = [];
let sparepartReport = [];
window.fleet = fleet;
window.complaints = complaints;
window.maintenance = maintenance;
window.drivers = drivers;
window.assignmentHistory = assignmentHistory;
window.emergencyContacts = emergencyContacts;
Object.defineProperty(window, 'sparepartReport', { get: () => sparepartReport, configurable: true });
window.reportComplaintRows = [];
window.reportFleetRows = window.reportFleetRows || [];
window.reportMaintenanceRows = window.reportMaintenanceRows || [];
window.reportSparepartRows = window.reportSparepartRows || [];

const condLabel = {normal:'Normal',periksa:'Perlu Diperiksa',maintenance:'Maintenance',mendesak:'Mendesak'};
const condChipClass = {normal:'normal',periksa:'periksa',maintenance:'maint',mendesak:'mendesak'};
const statusLabel = {wait:'Menunggu Review',proses:'Maintenance',maint:'Maintenance',done:'Selesai'}; /* 'proses' hanya untuk data lama; sekarang dianggap Maintenance */
const maintStatusMeta = {
  rencana:{label:'Menunggu Pengerjaan',chip:'rencana'},
  proses:{label:'Menunggu Pengerjaan',chip:'rencana'}, /* data lama */
  ditunda:{label:'Ditunda',chip:'rencana'},
  selesai:{label:'Selesai',chip:'selesai'}
};
function maintLabel(s){ return (maintStatusMeta[s]||maintStatusMeta.rencana).label; }
function maintChip(s){ return (maintStatusMeta[s]||maintStatusMeta.rencana).chip; }

function driverAtDate(truckPlate, dateStr){
  const cur = drivers.find(x=>x.truck===truckPlate);
  return cur ? cur.name : '—';
}

/* Keterangan KM: aplikasi tidak mengambil KM dari GPS/telematika, hanya dicatat manual jika odometer berfungsi. */
function kmSourceLabel(src){ return (!src || src==='Tidak tersedia') ? 'Odometer tidak berfungsi / KM tidak dicatat' : 'KM dicatat manual'; }
