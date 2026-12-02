/* Perkiraan biaya pemeliharaan bulan depan (metode statistik sederhana, bukan machine learning).
   Data dari GET /forecast/overview (hanya admin & pimpinan). Perhitungan ada di fleet_api/forecast.py. */
window.__forecast = null;
let __fcChart = null;

async function loadForecast() {
  const role = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.role : null;
  if (role !== 'admin' && role !== 'pimpinan') { window.__forecast = null; return; }
  try { window.__forecast = await apiGet('/forecast/overview'); window.__forecastError = null; }
  catch (e) { window.__forecast = null; window.__forecastError = e.message; }
}
function fcRp(n) { return n === null || n === undefined ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID'); }
function fcMonthText(label) {
  const [y, m] = String(label).split('-'); const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return (names[Number(m) - 1] || m) + ' ' + String(y).slice(2);
}
const FC_TREND = { Naik: ['mendesak', 'Naik'], Turun: ['normal', 'Turun'], Stabil: ['periksa', 'Stabil'] };

function renderForecastKpis() {
  const v = window.__forecast?.fleet_cost?.forecast;
  ['admin-kpi-forecast', 'p-kpi-forecast'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    if (v === null || v === undefined) el.textContent = '—';
    else el.innerHTML = typeof rupiahShort === 'function' ? rupiahShort(v) : escHtml(fcRp(v));
  });
}

function renderForecastPage() {
  const root = document.getElementById('fc-root'); if (!root) return;
  const role = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.role : null;
  if (role !== 'admin' && role !== 'pimpinan') return;
  const f = window.__forecast;
  if (!f) { root.innerHTML = `<div class="empty">Perkiraan belum dapat dimuat${window.__forecastError ? ': ' + escHtml(window.__forecastError) : ''}.</div>`; return; }
  const fl = f.fleet_cost, units = f.units || [];
  const withData = units.filter(u => u.cost_forecast !== null).length;
  const trend = FC_TREND[fl.trend];
  const cards = `<div class="kpi-row" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px;">
    <div class="kpi b-red"><div class="kpi-top"><div class="kpi-label">PERKIRAAN BIAYA ARMADA BULAN DEPAN</div></div>
      <div class="kpi-value" style="font-size:22px;">${fl.forecast === null ? '—' : escHtml(fcRp(fl.forecast))}</div>
      <div class="hint" style="margin-top:6px;">${fl.forecast === null ? 'Data belum cukup (butuh minimal 3 bulan riwayat biaya).' : (fl.low !== null ? 'Kisaran ' + escHtml(fcRp(fl.low)) + ' sampai ' + escHtml(fcRp(fl.high)) + '. ' : '') + 'Metode: ' + escHtml(fl.method)}</div></div>
    <div class="kpi"><div class="kpi-top"><div class="kpi-label">TREN BIAYA</div></div>
      <div class="kpi-value" style="font-size:22px;">${trend ? `<span class="chip ${trend[0]}">${trend[1]}</span>` : '—'}</div>
      <div class="hint" style="margin-top:6px;">Rata-rata 3 bulan terakhir dibanding 3 bulan sebelumnya${trend ? '' : ' (butuh minimal 6 bulan data)'}.</div></div>
    <div class="kpi"><div class="kpi-top"><div class="kpi-label">KECUKUPAN DATA</div></div>
      <div class="kpi-value" style="font-size:22px;">${escHtml(fl.months)} bulan</div>
      <div class="hint" style="margin-top:6px;">${escHtml(withData)} dari ${escHtml(units.length)} unit punya riwayat cukup untuk diperkirakan.</div></div>
  </div>`;
  const sorted = units.slice().sort((a, b) => (b.cost_forecast ?? -1) - (a.cost_forecast ?? -1));
  const rows = sorted.map(u => {
    const t = FC_TREND[u.cost_trend];
    return `<tr${u.cost_forecast === null ? ' style="color:var(--text-faint);"' : ''}>
      <td><b>${escHtml(u.plate)}</b><div class="sub">${escHtml(u.unit || '')}${u.unit_status && u.unit_status !== 'Aktif' ? ' · ' + escHtml(u.unit_status) : ''}</div></td>
      <td>${escHtml(u.history_months)} bln</td><td>${escHtml(fcRp(u.avg_monthly))}</td>
      <td><b>${u.cost_forecast === null ? 'Data belum cukup' : escHtml(fcRp(u.cost_forecast))}</b></td>
      <td>${u.cost_low === null ? '—' : escHtml(fcRp(u.cost_low)) + ' – ' + escHtml(fcRp(u.cost_high))}</td>
      <td>${t ? `<span class="chip ${t[0]}">${t[1]}</span>` : '—'}</td></tr>`;
  }).join('');
  const table = `<div class="panel" style="margin-bottom:16px;"><div class="panel-head"><h3>Perkiraan per Unit</h3></div>
    <div class="table-wrap"><table><thead><tr><th>Unit</th><th>Riwayat</th><th>Rata-rata/bulan</th><th>Perkiraan bulan depan</th><th>Kisaran</th><th>Tren</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="sub">Belum ada armada.</td></tr>'}</tbody></table></div></div>`;
  const chart = fl.series.length ? `<div class="panel" style="margin-bottom:16px;"><div class="panel-head"><h3>Biaya Pemeliharaan Armada per Bulan</h3></div><div class="panel-body pad"><div style="height:220px;"><canvas id="fc-chart"></canvas></div></div></div>` : '';
  const ev = f.evaluation.units.tests ? f.evaluation.units : f.evaluation.fleet;
  const scope = f.evaluation.units.tests ? 'seluruh unit' : 'total armada';
  let evalHtml;
  if (!ev.tests) {
    evalHtml = `<div class="hint">${escHtml(ev.note || 'Belum ada pengujian.')}</div>`;
  } else {
    evalHtml = `<div class="hint" style="margin-bottom:8px;">Setiap bulan diperkirakan hanya dari bulan-bulan sebelumnya, lalu dibandingkan dengan biaya sebenarnya (${escHtml(ev.tests)} pengujian pada ${escHtml(scope)}). Makin kecil galat rata-rata, makin akurat.</div>
      <div class="table-wrap"><table><thead><tr><th>Metode</th><th>Galat rata-rata</th><th></th></tr></thead><tbody>${ev.candidates.map(c => `<tr><td>${escHtml(c.label)}</td><td>${escHtml(fcRp(Math.round(c.mae)))}</td><td>${c.key === ev.chosen ? '<span class="chip normal">dipakai</span>' : (c.key === 'last' ? '<span class="sub">tebakan paling sederhana</span>' : '')}</td></tr>`).join('')}</tbody></table></div>
      <div style="margin-top:10px;"><b>${escHtml(ev.verdict)}</b>${ev.improvement_pct !== null ? ' (selisih galat ' + escHtml(ev.improvement_pct) + '%)' : ''}. ${escHtml(ev.note)}</div>
      <div class="hint" style="margin-top:6px;">Metode dipilih dari pengujian pada data yang sama, sehingga hasilnya cenderung sedikit lebih optimistis daripada kenyataan.</div>`;
  }
  root.innerHTML = cards + chart + table +
    `<div class="panel"><div class="panel-head"><h3>Seberapa Akurat Perkiraan Ini?</h3></div><div class="panel-body pad">${evalHtml}</div></div>`;
  try {
    if (__fcChart) { __fcChart.destroy(); __fcChart = null; }
    const cv = document.getElementById('fc-chart');
    if (cv && window.Chart) {
      const last = fl.labels.slice(-12), vals = fl.series.slice(-12);
      const labels = last.map(fcMonthText).concat(fl.forecast === null ? [] : ['Perkiraan']);
      const data = vals.concat(fl.forecast === null ? [] : [fl.forecast]);
      __fcChart = new Chart(cv, { type: 'bar', data: { labels, datasets: [{ label: 'Biaya (Rp)', data, backgroundColor: data.map((_, i) => i === data.length - 1 && fl.forecast !== null ? '#c62828' : '#90a4ae') }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } } });
    }
  } catch (e) { /* grafik opsional */ }
}

function renderArmadaForecast(f) {
  const main = document.getElementById('da-fc-main'), note = document.getElementById('da-fc-note'); if (!main || !note) return;
  const role = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.role : null;
  const u = (window.__forecast?.units || []).find(x => x.plate === f.plate);
  if (role === 'sopir') { main.textContent = '—'; note.textContent = 'Informasi biaya hanya untuk admin dan pimpinan.'; return; }
  if (!u) { main.textContent = '—'; note.textContent = window.__forecast ? 'Unit ini belum ada di data perkiraan.' : 'Perkiraan belum dapat dimuat.'; return; }
  if (u.cost_forecast === null) { main.textContent = 'Data belum cukup'; note.textContent = `Riwayat biaya ${u.history_months} bulan. Perkiraan membutuhkan minimal 3 bulan.`; return; }
  const t = FC_TREND[u.cost_trend];
  main.textContent = fcRp(u.cost_forecast);
  note.textContent = `Perkiraan biaya pemeliharaan bulan depan${u.cost_low !== null ? ' (kisaran ' + fcRp(u.cost_low) + ' – ' + fcRp(u.cost_high) + ')' : ''}. Rata-rata ${fcRp(u.avg_monthly)} per bulan dari ${u.history_months} bulan riwayat${t ? '; tren ' + t[1].toLowerCase() : ''}. Metode: ${u.cost_method}. Informasi pendukung, bukan keputusan.`;
}
