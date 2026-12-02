/* ================= CHARTS ================= */
function initCharts(){
  Chart.defaults.color = '#98A1AC';
  Chart.defaults.font.family = "Inter";
  Chart.defaults.font.size = 11;
  const grid = '#EEF0F4';
  if(!window._pEmptyPlugin){
    window._pEmptyPlugin={id:'jbsmEmptyState',afterDraw(chart){
      const data=chart.data?.datasets?.[0]?.data||[];
      if(data.length||!chart.chartArea)return;
      const {ctx,chartArea:{left,right,top,bottom}}=chart;
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#98A1AC';ctx.font='12px Inter, sans-serif';
      ctx.fillText('Belum ada data',(left+right)/2,(top+bottom)/2);ctx.restore();
    }};
    Chart.register(window._pEmptyPlugin);
  }

  const parseDate = txt => {
    const months={Jan:0,Feb:1,Mar:2,Apr:3,Mei:4,Jun:5,Jul:6,Agu:7,Sep:8,Okt:9,Nov:10,Des:11};
    const p=String(txt||'').split(' ');
    if(p.length===3 && months[p[1]]!==undefined) return new Date(+p[2],months[p[1]],+p[0]);
    return new Date(txt);
  };
  const periodEl=document.getElementById('pimpinan-period');
  const getData=()=>{
    let d=maintenance.slice();
    const v=periodEl?periodEl.value:'6';
    if(v!=='all'){
      const dates=d.map(x=>parseDate(x.date)).filter(x=>!isNaN(x)).sort((a,b)=>b-a);
      if(dates.length){const latest=dates[0], start=new Date(latest);start.setMonth(start.getMonth()-Number(v));d=d.filter(x=>{const z=parseDate(x.date);return z>=start&&z<=latest;});}
    }
    return d;
  };
  const rupiahShort=n=>n>=1000000?'Rp '+(n/1000000).toFixed(1)+' jt':n>=1000?'Rp '+Math.round(n/1000)+' rb':'Rp '+n;
  const topSpare=d=>{
    const m={};d.forEach(x=>{const ex=maintenanceDetailExtra[x.no];(ex&&ex.items||[]).forEach(it=>{const k=it.name||'Tidak diketahui';m[k]=(m[k]||0)+(Number(it.qtyPakai)||0);});});
    return Object.entries(m).map(([name,qty])=>({name,qty})).sort((a,b)=>b.qty-a.qty).slice(0,5);
  };
  const topTruck=d=>{const m={};d.forEach(x=>m[x.truck]=(m[x.truck]||0)+1);return Object.entries(m).map(([truck,count])=>({truck,count})).sort((a,b)=>b.count-a.count).slice(0,5);};
  const truckCost=d=>{const m={};d.forEach(x=>m[x.truck]=(m[x.truck]||0)+(Number(x.cost)||0));return Object.entries(m).map(([truck,cost])=>({truck,cost})).sort((a,b)=>b.cost-a.cost).slice(0,5);};
  const trend=d=>{const names=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'],m={};d.forEach(x=>{const z=parseDate(x.date);if(isNaN(z))return;const k=z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0');m[k]=m[k]||{month:z.getMonth(),year:z.getFullYear(),count:0};m[k].count++;});return Object.values(m).sort((a,b)=>a.year-b.year||a.month-b.month).slice(-6).map(x=>({label:names[x.month]+' '+x.year,count:x.count}));};
  const destroy=id=>{if(window._pCharts&&window._pCharts[id])window._pCharts[id].destroy();window._pCharts=window._pCharts||{};};
  window._pCharts=window._pCharts||{};
  const d=getData(),sp=topSpare(d),tr=topTruck(d),tc=truckCost(d),tm=trend(d);

  const normal=fleet.filter(f=>f.cond==='normal').length;
  const availability=fleet.length?Math.round(normal/fleet.length*100):0;
  const totalCost=d.reduce((a,x)=>a+(Number(x.cost)||0),0);
  document.getElementById('p-kpi-availability').innerHTML=availability+'<small>%</small>';
  document.getElementById('p-kpi-maintenance').textContent=d.length;
  document.getElementById('p-kpi-cost').innerHTML=rupiahShort(totalCost);

  destroy('sp');window._pCharts.sp=new Chart(document.getElementById('chart-sparepart'),{type:'bar',data:{labels:sp.map(x=>x.name),datasets:[{data:sp.map(x=>x.qty),backgroundColor:'#2E56C9',borderRadius:4,barThickness:18}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+c.raw+' unit terpakai'}}},scales:{x:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}},y:{grid:{display:false}}}}});
  destroy('tr');window._pCharts.tr=new Chart(document.getElementById('chart-truck-maintenance'),{type:'bar',data:{labels:tr.map(x=>x.truck),datasets:[{data:tr.map(x=>x.count),backgroundColor:'#E12B22',borderRadius:4,barThickness:18}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+c.raw+' kali maintenance'}}},scales:{x:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}},y:{grid:{display:false}}}}});
  destroy('tm');window._pCharts.tm=new Chart(document.getElementById('chart-tren-maintenance'),{type:'line',data:{labels:tm.map(x=>x.label),datasets:[{data:tm.map(x=>x.count),borderColor:'#12A26A',backgroundColor:'rgba(18,162,106,.08)',fill:true,tension:.35,pointRadius:4,pointBackgroundColor:'#12A26A'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}}}}});
  destroy('tc');window._pCharts.tc=new Chart(document.getElementById('chart-biaya-truck'),{type:'bar',data:{labels:tc.map(x=>x.truck),datasets:[{data:tc.map(x=>x.cost),backgroundColor:'#182F66',borderRadius:4,barThickness:18}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+fmtRp(c.raw)}}},scales:{x:{beginAtZero:true,grid:{color:grid},ticks:{callback:v=>rupiahShort(v)}},y:{grid:{display:false}}}}});

  const list=document.getElementById('pimpinan-repeat-list');
  if(list)list.innerHTML=tr.map((x,i)=>`<div class="row-item"><div class="meta"><div class="t1"><span class="plate">${escHtml(x.truck)}</span></div><div class="t2">Riwayat maintenance tercatat</div></div><span class="chip ${x.count>=3?'mendesak':'periksa'}">${escHtml(x.count)}x</span></div>`).join('')||'<div class="empty">Belum ada data maintenance.</div>';
  const a=tr[0],b=sp[0];
  const e1=document.getElementById('summary-top-truck'),e2=document.getElementById('summary-top-truck-note'),e3=document.getElementById('summary-top-sparepart'),e4=document.getElementById('summary-top-sparepart-note'),e5=document.getElementById('summary-attention');
  if(e1)e1.textContent=a?a.truck:'—'; if(e2)e2.textContent=a?a.count+' kali maintenance tercatat':'Belum ada data'; if(e3)e3.textContent=b?b.name:'—'; if(e4)e4.textContent=b?b.qty+' unit terpakai':'Belum ada data'; if(e5)e5.textContent=tr.filter(x=>x.count>=3).length+' Truck';
  if(periodEl)periodEl.onchange=initCharts;
}

