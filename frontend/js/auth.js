/* ================= LOGIN ================= */
// Login menggunakan kredensial yang dimasukkan pengguna. Role ditentukan oleh server setelah login berhasil.
// The final API binding is installed by js/api.js after all scripts load.

/* ================= NAV / ROLE ================= */
const roleConfig = {
  admin:{navId:'nav-admin',user:['Farel Fadillah','ADMIN','FF'],firstView:'admin-dashboard'},
  sopir:{navId:'nav-sopir',user:['Budi Santoso','DRIVER','BS'],firstView:'sopir-dashboard'},
  pimpinan:{navId:'nav-pimpinan',user:['Ir. Justin Bintang','MANAGEMENT','JB'],firstView:'pimpinan-dashboard'}
};
const titles = {
  'admin-dashboard':['DASHBOARD OPERASIONAL','Overview Armada JBSM'],
  'admin-armada':['MANAJEMEN ASET','Data Armada'],
  'admin-sopir':['SUMBER DAYA','Data Sopir'],
  'admin-keluhan':['PENANGANAN LAPANGAN','Keluhan'],
  'admin-maintenance':['RIWAYAT PERBAIKAN','Maintenance'],
  'admin-prediksi':['PERKIRAAN (STATISTIK SEDERHANA)','Perkiraan Biaya Pemeliharaan'],
  'admin-laporan':['EKSPOR DATA','Laporan'],
  'admin-pengaturan':['KONFIGURASI SISTEM','Pengaturan'],
  'profile':['AKUN PENGGUNA','Profil Saya'],
  'admin-dokumentasi':['ARSIP BUKTI','Dokumentasi'],
  'sopir-dashboard':['',''],
  'sopir-truck':['KENDARAAN TUGAS','Truk Saya'],
  'sopir-lapor':['PELAPORAN','Laporkan Keluhan'],
  'sopir-riwayat':['MODE BACA SAJA','Riwayat'],
  'pimpinan-dashboard':['EXECUTIVE COMMAND CENTER','Dashboard Pimpinan']
};

function setRole(role){
  ['admin','sopir','pimpinan'].forEach(r=>{const n=document.getElementById(roleConfig[r].navId); if(n) n.style.display = r===role?'block':'none';});
  const cfg = roleConfig[role];
  document.getElementById('user-name').textContent = cfg.user[0];
  document.getElementById('user-role').textContent = cfg.user[1];
  document.getElementById('user-avatar').textContent = cfg.user[2];
  goView(cfg.firstView);
}
// Detail pages keep their parent sidebar menu highlighted.
const navParentView = {
  'detail-armada':'admin-armada',
  'detail-sopir':'admin-sopir',
  'detail-keluhan':'admin-keluhan',
  'detail-maintenance':'admin-maintenance',
  'sopir-detail-keluhan':'sopir-riwayat'
};
function goView(viewId){
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===viewId));
  const navView = navParentView[viewId] || viewId;
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.view===navView));
  window.scrollTo(0,0);
}
document.querySelectorAll('.nav-item').forEach(n=>n.addEventListener('click',()=>goView(n.dataset.view)));
document.querySelectorAll('[data-nav]').forEach(n=>n.addEventListener('click',()=>{goView(n.dataset.nav);if(n.dataset.reportTarget)renderLaporanTable(n.dataset.reportTarget);}));

