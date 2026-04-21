import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';

// Helper to determine risk colors for the PDF
function getRiskColor(score) {
  if (score >= 80) return [239, 68, 68]; // Red
  if (score >= 60) return [249, 115, 22]; // Orange
  if (score >= 40) return [234, 179, 8]; // Yellow
  if (score >= 20) return [59, 130, 246]; // Blue
  return [34, 197, 94]; // Green
}

export async function generateReportPDF(result) {
  const container = document.getElementById('report-capture-container');
  // If no container exists (e.g., from Dashboard), instantly fallback to native PDF
  if (!container) {
    return generateNativePDF(result);
  }

  // Temporarily hide the Actions button container
  const actionsEl = document.getElementById('response-actions-container');
  const originalDisplay = actionsEl ? actionsEl.style.display : null;
  if (actionsEl) actionsEl.style.display = 'none';

  try {
    const scrollPos = window.scrollY;
    // Fix html2canvas scrolling issues
    window.scrollTo(0, 0);

    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true, // Allow external images without breaking
      backgroundColor: '#0f1014', // Match standard UI dark theme to ensure text is visible
      logging: false
    });
    
    window.scrollTo(0, scrollPos);
    if (actionsEl) actionsEl.style.display = originalDisplay;

    const imgData = canvas.toDataURL('image/png', 1.0);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const imgHeight = (canvas.height * pdfWidth) / canvas.width;
    
    // Add simple branding header
    pdf.setFillColor(30, 30, 36);
    pdf.rect(0, 0, pdfWidth, 20, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(16);
    pdf.setFont('helvetica', 'bold');
    pdf.text('FishNet Threat Analysis Report', 15, 13);
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Generated: ${new Date().toLocaleString()}`, pdfWidth - 15, 13, { align: 'right' });

    // Handle pagination if image exceeds A4 height
    const pageHeight = pdf.internal.pageSize.getHeight();
    let yPos = 25;
    let heightLeft = imgHeight;
    let position = yPos;

    pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
    heightLeft -= (pageHeight - yPos); // Correctly subtract only the first page usable height
    
    // Pagination offset logic
    let shiftMultiplier = 1;
    while (heightLeft > 0) {
      pdf.addPage();
      const nextShift = -(pageHeight * shiftMultiplier) + yPos;
      pdf.addImage(imgData, 'PNG', 0, nextShift, pdfWidth, imgHeight);
      heightLeft -= pageHeight;
      shiftMultiplier++;
    }

    const filename = `FishNet_Report_${result.id || result.scanId || Date.now()}.pdf`;
    pdf.save(filename);
  } catch (err) {
    console.error('Error generating Snapshot PDF, falling back to Native PDF:', err);
    if (actionsEl) actionsEl.style.display = originalDisplay;
    // Fallback to Native generator
    generateNativePDF(result);
  }
}

// Beautiful native PDF generator utilizing jsPDF geometry and vector shapes for Cards and Graphs
export function generateNativePDF(result) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = 15;
  const contentWidth = pageWidth - 30;
  let cursorY = 15;

  // Top Dark Header 
  doc.setFillColor(25, 25, 30);
  doc.rect(0, 0, pageWidth, 35, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('FishNet', marginLeft, 18);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 200, 200);
  doc.text('Advanced Threat Analysis', marginLeft, 25);

  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 15, 25, { align: 'right' });

  cursorY = 45;

  // Helper function to draw Card Containers automatically tracking pagination
  function drawCard(title, height) {
    if (cursorY + height > pageHeight - 15) {
      doc.addPage();
      cursorY = 20;
    }
    // Card background
    doc.setFillColor(252, 252, 254);
    doc.setDrawColor(220, 220, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginLeft, cursorY, contentWidth, height, 3, 3, 'FD');
    
    // Card Header text
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(40, 40, 45);
    doc.text(title, marginLeft + 5, cursorY + 8);
    
    // Divider line
    doc.setDrawColor(235, 235, 240);
    doc.line(marginLeft + 5, cursorY + 12, marginLeft + contentWidth - 5, cursorY + 12);
    
    return cursorY + 18; // return new Y position inside the card
  }

  // 1. RISK SCORE SOLID COLOR CARD
  const riskColor = getRiskColor(result.score || result.risk || 0);
  doc.setFillColor(riskColor[0], riskColor[1], riskColor[2]);
  doc.setDrawColor(riskColor[0], riskColor[1], riskColor[2]);
  doc.roundedRect(marginLeft, cursorY, contentWidth, 25, 3, 3, 'FD');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Overall Risk Assessment', marginLeft + 5, cursorY + 10);
  
  doc.setFontSize(28);
  doc.text(`${result.score || result.risk || 0}/100`, marginLeft + contentWidth - 5, cursorY + 16, { align: 'right' });
  
  doc.setFontSize(10);
  doc.text(`${result.level || result.verdict || 'Unknown'} Threat`, marginLeft + 5, cursorY + 17);
  
  cursorY += 35;

  // 2. QUICK STATS PANEL
  let innerY = drawCard('Analysis Details', 25);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 100, 100);
  doc.text('Threat Type:', marginLeft + 5, innerY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.text(String(result.threatType || result.type || 'Unknown').substring(0, 50), marginLeft + 30, innerY);
  
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 100, 100);
  doc.text('Confidence:', marginLeft + 5 + (contentWidth/2), innerY);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.text(`${result.confidence || 0}%`, marginLeft + 30 + (contentWidth/2), innerY);
  cursorY += 35;

  // 3. KEY SIGNALS (BULLET POINTS)
  if (result.signals && result.signals.length > 0) {
     const reqHeight = 20 + (result.signals.length * 8);
     innerY = drawCard('Key Signals Detected', reqHeight);
     doc.setFontSize(9);
     doc.setFont('helvetica', 'normal');
     doc.setTextColor(50, 50, 50);
     result.signals.forEach((sig) => {
        doc.setFillColor(109, 40, 217); // Purple accent dot
        doc.circle(marginLeft + 8, innerY - 1, 1, 'F');
        doc.text(String(sig).substring(0, 90), marginLeft + 13, innerY);
        innerY += 8;
     });
     cursorY += reqHeight + 10;
  }

  // 4. VECTOR GRAPH: FEATURES / MODULE WEIGHTS
  const features = result.features || result.moduleScores || [];
  if (features.length > 0) {
     const reqHeight = 20 + (features.length * 10);
     innerY = drawCard('AI Confidence & Module Factors (Graph)', reqHeight);
     
     features.forEach(f => {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(70, 70, 70);
        doc.text(String(f.name || f.label).substring(0, 30), marginLeft + 5, innerY);
        
        // Bar chart background track
        doc.setFillColor(235, 235, 240);
        doc.roundedRect(marginLeft + 65, innerY - 3, contentWidth - 95, 4, 1.5, 1.5, 'F');
        
        // Bar chart active fill
        const val = Number(f.value || f.score || 0);
        doc.setFillColor(riskColor[0], riskColor[1], riskColor[2]);
        if (val > 0) {
           doc.roundedRect(marginLeft + 65, innerY - 3, (contentWidth - 95) * (val / 100), 4, 1.5, 1.5, 'F');
        }
        
        doc.text(`${val.toFixed(1)}%`, marginLeft + contentWidth - 25, innerY);
        innerY += 10;
     });
     cursorY += reqHeight + 10;
  }
  
  // 5. VECTOR GRAPH: MITRE ATT&CK PROBABILITIES
  if (result.mitrePredictions && result.mitrePredictions.length > 0) {
     const reqHeight = 20 + (result.mitrePredictions.length * 10);
     innerY = drawCard('MITRE ATT&CK® Probabilities', reqHeight);
     
     result.mitrePredictions.forEach(p => {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(70, 70, 70);
        doc.text(String(p.next_tactic).substring(0, 30), marginLeft + 5, innerY);
        
        doc.setFillColor(235, 235, 240);
        doc.roundedRect(marginLeft + 65, innerY - 3, contentWidth - 95, 4, 1.5, 1.5, 'F');
        
        const val = Number(p.probability || 0);
        doc.setFillColor(riskColor[0], riskColor[1], riskColor[2]);
        if (val > 0) {
           doc.roundedRect(marginLeft + 65, innerY - 3, (contentWidth - 95) * (val / 100), 4, 1.5, 1.5, 'F');
        }
        
        doc.text(`${val.toFixed(1)}%`, marginLeft + contentWidth - 25, innerY);
        innerY += 10;
     });
     cursorY += reqHeight + 10;
  }

  // 6. RECOMMENDED ACTIONS / PLAYBOOK
  const recs = result.playbook || result.recommendations;
  if (recs && recs.length > 0) {
     const reqHeight = 20 + (recs.length * 10);
     innerY = drawCard('Recommended Playbook Actions', reqHeight);
     doc.setFontSize(9);
     doc.setTextColor(40, 40, 40);
     recs.forEach((rec, i) => {
        doc.setFont('helvetica', 'bold');
        doc.text(`${i+1}.`, marginLeft + 5, innerY);
        doc.setFont('helvetica', 'normal');
        doc.text(String(rec).substring(0, 95), marginLeft + 12, innerY);
        innerY += 10;
     });
  }

  doc.save(`FishNet_Report_${result.id || result.scanId || Date.now()}.pdf`);
}

export function generateSummaryPDF(stats, incidents) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginLeft = 20;
  let cursorY = 20;

  // -- Header --
  doc.setFillColor(30, 30, 36);
  doc.rect(0, 0, pageWidth, 40, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.text('FishNet', marginLeft, 20);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text('Security Executive Summary', marginLeft, 28);

  const dateStr = new Date().toLocaleString();
  doc.setFontSize(10);
  doc.text(`Generated: ${dateStr}`, pageWidth - 20, 28, { align: 'right' });

  cursorY = 55;

  // -- Executive Stats Panel --
  doc.setFontSize(14);
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.text('Global Threat Telemetry (Today)', marginLeft, cursorY);
  cursorY += 8;

  const statsData = [
    ['Total Threats Analysed', `${stats.threatsToday}`],
    ['High Risk Incidents', `${stats.highRisk}`],
    ['Blocked / Mitigated', `${stats.blockedToday}`],
    ['Pending Review', `${stats.pendingReview}`]
  ];

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginLeft },
    head: [],
    body: statsData,
    theme: 'grid',
    styles: { fontSize: 11, cellPadding: 4, textColor: [50, 50, 50], lineColor: [230, 230, 230] },
    columnStyles: { 
      0: { cellWidth: pageWidth - 100, fontStyle: 'bold' },
      1: { cellWidth: 60, halign: 'right' } 
    },
  });

  cursorY = doc.lastAutoTable.finalY + 15;

  // -- Recent Incidents Table --
  doc.setFontSize(14);
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.text('Recent Security Incidents', marginLeft, cursorY);
  cursorY += 8;

  const incidentData = incidents.slice(0, 15).map(inc => [
    inc.id ? inc.id.slice(0, 6) : '-',
    inc.type || '-',
    inc.risk || 0,
    inc.status || '-',
    inc.formattedTimestamp || new Date(inc.timestamp).toLocaleDateString()
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginLeft },
    head: [['ID', 'Type', 'Risk Score', 'Status', 'Date']],
    body: incidentData,
    theme: 'grid',
    headStyles: { fillColor: [248, 248, 250], textColor: [50, 50, 50], fontStyle: 'bold', lineColor: [220, 220, 220] },
    styles: { fontSize: 9, cellPadding: 4, lineColor: [230, 230, 230] },
  });

  doc.save(`FishNet_Executive_Summary_${Date.now()}.pdf`);
}
