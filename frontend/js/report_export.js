/* ================= LAPORAN: EXPORT EXCEL / PDF / PRINT ================= */
function laporanCellText(td){ return td.innerText.replace(/\u00a0/g,' ').replace(/[ \t]+\n/g,'\n').trim(); }
function getLaporanExportData(){
  const title=document.getElementById('laporan-table-title').textContent.trim();
  const countText=document.getElementById('laporan-table-count').textContent.trim();
  const period=document.getElementById('laporan-range-label').textContent.replace('Menampilkan data ','').trim();
  const headCells=[...document.querySelectorAll('#laporan-thead th')].map(th=>th.textContent.trim());
  const bodyRows=[...document.querySelectorAll('#laporan-table-body tr')]
    .filter(tr=>!tr.querySelector('td[colspan]'))
    .map(tr=>[...tr.children].map(laporanCellText));
  const summary=[...document.querySelectorAll('#laporan-summary-wrap .s-item')]
    .map(s=>[s.querySelector('.l')?.textContent.trim()||'', s.querySelector('.v')?.textContent.trim()||'']);
  return { title, countText, period, headCells, bodyRows, summary };
}
// Penamaan file mengikuti konvensi mitra:
//  - Per Unit  -> "{No Unit} {Nama Driver}"           mis. "JBSM 02 Jay"
//  - Semua Unit -> "Lap {Jenis Laporan} {Bulan} {Tahun}"  mis. "Lap Belanja Spareparts Januari 2026"
function laporanFileBaseName(){
  const scope=document.getElementById('laporan-scope-select').value;
  const plate=document.getElementById('laporan-unit-select').value;
  const reportNames={maintenance:'Maintenance', kerusakan:'Kerusakan', sparepart:'Belanja Spareparts', armada:'Armada'};
  const reportName=reportNames[currentReportType]||'Laporan';
  let base;
  if(scope==='unit'){
    const f=fleet.find(x=>x.plate===plate);
    const drv=drivers.find(d=>d.truck===plate);
    base=(f?f.unit:plate)+(drv?' '+drv.name:'');
  }else{
    const startVal=document.getElementById('laporan-start').value;
    const d=startVal?new Date(startVal+'T00:00:00'):new Date();
    base='Lap '+reportName+' '+idMonthsFull[d.getMonth()]+' '+d.getFullYear();
  }
  return base.replace(/[\\/:*?"<>|]+/g,'').trim();
}

async function exportLaporanExcel(){
  if(typeof ExcelJS==='undefined'){ showToast('Library Excel belum termuat, cek koneksi internet lalu coba lagi.'); return; }
  const d=getLaporanExportData();
  const wb=new ExcelJS.Workbook();
  const ws=wb.addWorksheet('Laporan');
  const colCount=d.headCells.length;
  const thin={style:'thin',color:{argb:'FF000000'}};
  const allBorders={top:thin,left:thin,bottom:thin,right:thin};

  // Judul (mirip format mitra: bold, huruf besar, rata tengah, di-merge selebar tabel)
  ws.mergeCells(1,1,1,colCount);
  const titleCell=ws.getCell(1,1);
  titleCell.value=d.title.toUpperCase();
  titleCell.font={bold:true,size:13};
  titleCell.alignment={horizontal:'center',vertical:'middle'};
  ws.getRow(1).height=22;

  ws.mergeCells(2,1,2,colCount);
  const subCell=ws.getCell(2,1);
  subCell.value='PT. Justin Bintang Samudera Mandiri  ·  Periode: '+d.period+'  ·  '+d.countText;
  subCell.font={italic:true,size:9,color:{argb:'FF555555'}};
  subCell.alignment={horizontal:'center'};

  // Baris kosong
  const headerRowIdx=4;
  // Header tabel — background biru muda seperti contoh mitra, border semua sisi, bold
  const headerRow=ws.getRow(headerRowIdx);
  d.headCells.forEach((h,i)=>{
    const c=headerRow.getCell(i+1);
    c.value=h;
    c.font={bold:true,size:10};
    c.alignment={horizontal:'center',vertical:'middle',wrapText:true};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFB8CCE4'}};
    c.border=allBorders;
  });
  headerRow.height=26;

  // Baris data — border semua sisi
  d.bodyRows.forEach((row,ri)=>{
    const r=ws.getRow(headerRowIdx+1+ri);
    row.forEach((val,ci)=>{
      const c=r.getCell(ci+1);
      const num=Number(String(val).replace(/[^\d.-]/g,''));
      c.value=val;
      c.font={size:9.5};
      c.alignment={vertical:'middle',horizontal:/^Rp/.test(val)||(!isNaN(num)&&val!==''&&/^[\d.,\s]+$/.test(val))?'right':'left',wrapText:true};
      c.border=allBorders;
    });
  });

  // Ringkasan di bawah tabel
  if(d.summary.length){
    let ry=headerRowIdx+1+d.bodyRows.length+1;
    ws.mergeCells(ry,1,ry,colCount);
    ws.getCell(ry,1).value='RINGKASAN';
    ws.getCell(ry,1).font={bold:true,size:10};
    ry++;
    d.summary.forEach(([l,v])=>{
      ws.getCell(ry,1).value=l;
      ws.getCell(ry,1).font={size:9.5,bold:true};
      ws.getCell(ry,2).value=v;
      ws.getCell(ry,2).font={size:9.5};
      ry++;
    });
  }

  // Lebar kolom menyesuaikan isi (mirip Excel asli, tidak seragam sempit)
  d.headCells.forEach((h,i)=>{
    let maxLen=h.length;
    d.bodyRows.forEach(row=>{ const v=String(row[i]||''); v.split('\n').forEach(line=>{ if(line.length>maxLen) maxLen=line.length; }); });
    ws.getColumn(i+1).width=Math.min(Math.max(maxLen+2,10),40);
  });

  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=laporanFileBaseName()+'.xlsx'; a.click();
  URL.revokeObjectURL(url);
  showToast('File Excel "'+laporanFileBaseName()+'.xlsx" berhasil diunduh.');
}

function exportLaporanPDF(){
  if(typeof window.jspdf==='undefined'){ showToast('Library PDF belum termuat, cek koneksi internet lalu coba lagi.'); return; }
  const d=getLaporanExportData();
  const { jsPDF }=window.jspdf;
  const doc=new jsPDF({ orientation: d.headCells.length>6?'landscape':'portrait', unit:'pt' });
  const pageW=doc.internal.pageSize.getWidth();
  doc.setFont('helvetica','bold'); doc.setFontSize(13);
  doc.text(d.title.toUpperCase(), pageW/2, 40, { align:'center' });
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(90);
  doc.text('PT. Justin Bintang Samudera Mandiri  ·  Periode: '+d.period+'  ·  '+d.countText, pageW/2, 56, { align:'center' });
  doc.autoTable({
    head:[d.headCells], body:d.bodyRows, startY:70,
    theme:'grid',
    styles:{ fontSize:8, cellPadding:5, lineColor:[0,0,0], lineWidth:0.5 },
    headStyles:{ fillColor:[184,204,228], textColor:[0,0,0], fontStyle:'bold', halign:'center' },
    alternateRowStyles:{ fillColor:[248,249,251] },
  });
  if(d.summary.length){
    let y=doc.lastAutoTable.finalY+20;
    doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(20);
    doc.text('Ringkasan', 40, y); y+=14;
    doc.setFont('helvetica','normal'); doc.setFontSize(9);
    d.summary.forEach(([l,v])=>{ doc.text(l+': '+v, 40, y); y+=14; });
  }
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text('Dicetak: '+new Date().toLocaleString('id-ID'), 40, doc.internal.pageSize.getHeight()-20);
  doc.save(laporanFileBaseName()+'.pdf');
  showToast('File PDF "'+laporanFileBaseName()+'.pdf" berhasil diunduh.');
}

function printLaporan(){
  const d=getLaporanExportData();
  document.getElementById('ph-report-title').textContent=d.title;
  document.getElementById('ph-report-period').textContent='Periode: '+d.period+' · '+d.countText;
  document.getElementById('ph-report-generated').textContent='Dicetak: '+new Date().toLocaleString('id-ID');
  window.print();
}

document.getElementById('btn-export-excel').addEventListener('click', exportLaporanExcel);
document.getElementById('btn-export-pdf').addEventListener('click', exportLaporanPDF);
document.getElementById('btn-print-laporan').addEventListener('click', printLaporan);

