import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

interface Profile {
  full_name?: string;
  role?: string;
  department?: string;
  email?: string;
  phone?: string;
  hardware_uid?: string;
}

// CLASSIC EXECUTIVE PALETTE
const NAVY = [2, 28, 68] as [number, number, number]      
const GOLD = [184, 134, 11] as [number, number, number]     
const IVORY = [252, 251, 245] as [number, number, number]   
const TEXT_MAIN = [15, 20, 35] as [number, number, number]   
const TEXT_MUTED = [100, 105, 120] as [number, number, number] 

const flattenObject = (obj: any, prefix = ''): [string, string][] => {
  if (obj === null || obj === undefined) return []
  
  /**
   * Cleans internal metadata noise from keys.
   */
  const formatKey = (p: string) => {
    // 1. Remove initial array noise like RESULT[0], [0], RESULT
    let clean = p.replace(/^(RESULT\[\d+\]|\[\d+\]|RESULT)\s*-\s*/i, '');
    
    // 2. Remove numeric prefixes like "0 - ", "1 - ", "0-", "1-"
    clean = clean.replace(/^\d+\s*-\s*/, '');
    
    return clean.toUpperCase().replace(/_/g, ' ');
  }

  // Handle Arrays safely including sparse arrays
  if (Array.isArray(obj)) {
    const validItems = obj.filter(item => item !== undefined);
    if (validItems.length === 0) return [];
    if (validItems.length === 1) return flattenObject(validItems[0], prefix)
    return validItems.flatMap((item, index) => flattenObject(item, prefix ? `${prefix}[${index}]` : `[${index}]`))
  }

  // Handle Objects
  if (typeof obj === 'object' && obj !== null) {
    return Object.entries(obj).flatMap(([key, value]) => {
      // Case-insensitive "RESULT" wrapper handling
      if (key.toUpperCase() === 'RESULT' && Array.isArray(value)) {
        const validValue = value.filter(v => v !== undefined);
        if (validValue.length === 1) return flattenObject(validValue[0], prefix)
      }

      const fullKey = prefix ? `${prefix} - ${key}` : key
      
      if (Array.isArray(value)) {
        const validValue = value.filter(v => v !== undefined);
        if (validValue.length === 1) return flattenObject(validValue[0], fullKey)
        return validValue.flatMap((item, index) => flattenObject(item, `${fullKey}[${index}]`))
      }
      
      if (value && typeof value === 'object') {
        return flattenObject(value, fullKey)
      }
      
      return [[formatKey(fullKey), (value === null || value === undefined || value === '') ? 'N/A' : String(value)]] as [string, string][]
    })
  }
  
  return [[formatKey(prefix), String(obj)]]
}

const addClassicElements = (doc: jsPDF, pageW: number, pageH: number, logoBase64: string, user: any, skipBackground = false) => {
  // 1. PREMIUM BACKGROUND
  if (!skipBackground) {
    doc.setFillColor(...IVORY)
    doc.rect(0, 0, pageW, pageH, 'F')
  }

  // 2. DOUBLE GOLD PAGE BORDER (Classic Touch)
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.4)
  doc.rect(5, 5, pageW - 10, pageH - 10, 'S')
  doc.setLineWidth(0.15)
  doc.rect(6.2, 6.2, pageW - 12.4, pageH - 12.4, 'S')

  // 3. ROYAL WATERMARK
  if (logoBase64) {
    doc.saveGraphicsState()
    doc.setGState(new (doc as any).GState({ opacity: 0.025 }))
    try {
      doc.addImage(logoBase64, 'PNG', pageW/2 - 45, pageH/2 - 45, 90, 90)
    } catch (e) { console.warn(e) }
    doc.restoreGraphicsState()
  }

  // 4. EXECUTIVE HEADER
  doc.setFillColor(...NAVY)
  doc.rect(5, 5, pageW - 10, 30, 'F')
  
  // GOLD ACCENT
  doc.setFillColor(...GOLD)
  doc.rect(5, 34.5, pageW - 10, 0.8, 'F')

  if (logoBase64) {
    try { doc.addImage(logoBase64, 'PNG', 12, 8, 24, 24) } catch (e) { console.warn(e) }
  }

  // TITLE
  doc.setFont('times', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(255, 255, 255)
  doc.text('CYBER CHITRAGUPTA', pageW/2 + 6, 16, { align: 'center' })
  
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...GOLD)
  doc.text('CLASSIC INTELLIGENCE DOSSIER  |  SUPREME EXECUTIVE PROTOCOL', pageW/2 + 6, 23, { align: 'center' })

  // TOP SECRET SEAL
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.5)
  doc.roundedRect(pageW - 38, 12, 28, 8, 1, 1, 'S')
  doc.setFontSize(7)
  doc.setTextColor(...GOLD)
  doc.setFont('helvetica', 'bold')
  doc.text('TOP SECRET', pageW - 24, 17.5, { align: 'center' })

  // 5. FOOTER (Hard Margin Fix)
  doc.setFillColor(248, 247, 242)
  doc.rect(5, pageH - 18, pageW - 10, 13, 'F')
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(0.6)
  doc.line(5, pageH - 18, pageW - 5, pageH - 18)

  doc.setFontSize(7)
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.text('CYBER CHITRAGUPTA AUTHENTICATED INTELLIGENCE  |  CERTIFIED SECURE', pageW/2, pageH - 12.5, { align: 'center' })
  
  doc.setFontSize(6)
  doc.setTextColor(...TEXT_MUTED)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `EXTRACTED: ${new Date().toLocaleString()}  |  OPERATOR: ${user?.full_name?.toUpperCase() ?? 'CLASSIFIED'}  |  SIGNATURE: ${user?.hardware_uid?.substring(0, 8) ?? 'UNBOUND'}`,
    pageW/2, pageH - 8, { align: 'center' }
  )
}

export async function generatePDF({ result, query, module, subModule, user, logoBase64 }: {
  result: any; query: string; module: string; subModule: string; user: Profile; logoBase64: string;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()

  addClassicElements(doc, pageW, pageH, logoBase64, user)

  let y = 42

  // ── SECTION: OFFICER AUTHENTICATION ──
  doc.setFillColor(...GOLD)
  doc.rect(12, y, pageW - 24, 7, 'F')
  doc.setFontSize(8.5)
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')
  doc.text('I. AUTHORIZING OFFICER IDENTIFICATION', 17, y + 5)
  
  doc.setFillColor(255, 255, 255)
  doc.rect(12, y + 7, pageW - 24, 45, 'F')
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.3)
  doc.rect(12, y + 7, pageW - 24, 45, 'S')

  const officerData = [
    ['AUTHORIZING AGENT', user.full_name ?? 'CLASSIFIED'],
    ['CLEARANCE ROLE', (user.role ?? 'LEVEL_ALPHA').toUpperCase()],
    ['DEPARTMENT UNIT', user.department ?? 'SYSTEMS_INTEL'],
    ['SECURE EMAIL', user.email ?? 'ENCRYPTED_NODE'],
    ['HARDWARE SIGNATURE', user.hardware_uid ? user.hardware_uid.substring(0, 16) + '...' : 'UNBOUND'],
    ['SESSION TIMESTAMP', new Date().toLocaleString()],
  ]

  let oy = y + 14
  officerData.forEach(([label, value]) => {
    doc.setFontSize(7)
    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'normal')
    doc.text(label, 18, oy)
    doc.setTextColor(...NAVY)
    doc.setFont('helvetica', 'bold')
    doc.text(String(value), 85, oy)
    oy += 5.5
  })

  y += 58

  // ── SECTION: TARGET PROFILE ──
  doc.setFillColor(...NAVY)
  doc.rect(12, y, pageW - 24, 7, 'F')
  doc.setFontSize(8.5)
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')
  doc.text('II. TARGET INTELLIGENCE PARAMETERS', 17, y + 5)
  
  doc.setFillColor(255, 255, 255)
  doc.rect(12, y + 7, pageW - 24, 30, 'F')
  doc.setDrawColor(...NAVY)
  doc.rect(12, y + 7, pageW - 24, 30, 'S')

  const targetData = [
    ['INTEL QUERY', query],
    ['DOMAIN MODULE', module.toUpperCase()],
    ['ACTIVE PROTOCOL', subModule.toUpperCase()],
    ['EXTRACTION STATUS', 'VERIFIED_SUCCESS'],
  ]

  let ty = y + 14
  targetData.forEach(([label, value]) => {
    doc.setFontSize(7)
    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'normal')
    doc.text(label, 18, ty)
    doc.setTextColor(...TEXT_MAIN)
    doc.setFont('helvetica', 'bold')
    doc.text(String(value), 85, ty)
    ty += 5.5
  })

  y += 42

  // ── SECTION: INTELLIGENCE FINDINGS ──
  const rows = flattenObject(result)

  autoTable(doc, {
    startY: y,
    head: [['PARAMETER NODE', 'EXTRACTION CONTENT']],
    body: rows,
    theme: 'grid',
    margin: { top: 40, bottom: 25, left: 12, right: 12 },
    styles: {
      fontSize: 8,
      cellPadding: 3.5,
      textColor: [...TEXT_MAIN],
      fillColor: [255, 255, 255],
      lineColor: [210, 210, 200],
      lineWidth: 0.1,
      font: 'helvetica'
    },
    headStyles: {
      fillColor: [...NAVY],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    alternateRowStyles: {
      fillColor: [252, 251, 248]
    },
    columnStyles: {
      0: { cellWidth: 75, textColor: [...NAVY], fontStyle: 'bold' },
      1: { cellWidth: 'auto', textColor: [...TEXT_MAIN] }
    },
    didDrawPage: (data) => { 
      addClassicElements(doc, pageW, pageH, logoBase64, user, true) 
      // PAGE NUMBER (Classic Gold)
      doc.setFontSize(7)
      doc.setTextColor(...GOLD)
      doc.setFont('times', 'bold')
      doc.text(`SUPREME SUMMARY - PAGE ${doc.getNumberOfPages()}`, pageW - 12, pageH - 8, { align: 'right' })
    }
  })

  // ── SECTION: LEGAL DISCLAIMER PAGE ──
  doc.addPage()
  addClassicElements(doc, pageW, pageH, logoBase64, user)

  // Header Title for the slide
  doc.setFillColor(...NAVY)
  doc.rect(12, 42, pageW - 24, 7, 'F')
  doc.setFontSize(8.5)
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')
  doc.text('III. LEGAL DISCLAIMER', 17, 47)

  // Intro text box
  doc.setFillColor(252, 251, 245)
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.3)
  doc.roundedRect(12, 53, pageW - 24, 15, 1, 1, 'FD')

  doc.setFontSize(6.5)
  doc.setTextColor(...TEXT_MAIN)
  doc.setFont('helvetica', 'bold')
  const introTxt = doc.splitTextToSize(
    "This Open Source Intelligence (OSINT) report has been prepared solely for law enforcement, investigative, and authorized research purposes. By accessing this document, the recipient acknowledges and agrees to the following terms and conditions in their entirety.",
    pageW - 32
  )
  doc.text(introTxt, 16, 57.5)

  // List of items
  const disclaimerItems = [
    ['01', 'Source of Information', 'All data contained herein is sourced from open-source and linked digital footprint intelligence sources.'],
    ['02', 'Authorized Access Only', 'This report is intended only for authorized investigative or analytical use.'],
    ['03', 'Accuracy Notice', 'Information may change over time and should be independently verified before operational use.'],
    ['04', 'Privacy & Compliance', 'Users of this report are responsible for ensuring lawful and policy-compliant usage.'],
    ['05', 'Restricted Circulation', 'Redistribution, publication, or unauthorized sharing of this report is prohibited.'],
    ['06', 'Purpose & Scope', 'This Open Source Intelligence (OSINT) Report is prepared exclusively for use by law enforcement agencies in India. The report is based solely on publicly available information at the time of its creation and does not include any confidential or proprietary data.'],
    ['07', 'No Warranty', 'The accuracy, completeness, and reliability of the information contained in this report may change over time and cannot be guaranteed. The authors, contributors, and affiliated parties make no representations or warranties regarding the same.'],
    ['08', 'No Legal Advice', 'The content of this report is not intended to constitute legal or investigative expert advice. Law enforcement agencies should seek professional legal counsel before making decisions based on this information.'],
    ['09', 'Usage Responsibility', 'Use of this report is at the sole risk of the authorized law enforcement user. All usage must comply with applicable Indian laws and regulations. The authors, contributors shall not be liable for any loss or damage arising from reliance on this report.'],
    ['10', 'Updates & Revisions', 'This disclaimer may be updated periodically to reflect changes in legal requirements or operational practices. Users are advised to review it regularly.']
  ]

  let dy = 71
  disclaimerItems.forEach(([num, title, text]) => {
    const textLines = doc.splitTextToSize(text, pageW - 74)
    const lineCount = textLines.length
    const boxHeight = Math.max(12, 4.5 + lineCount * 3.3)

    if (dy + boxHeight > pageH - 25) {
      doc.addPage()
      addClassicElements(doc, pageW, pageH, logoBase64, user)
      dy = 42
      doc.setFillColor(...NAVY)
      doc.rect(12, dy, pageW - 24, 7, 'F')
      doc.setFontSize(8.5)
      doc.setTextColor(255, 255, 255)
      doc.setFont('times', 'bold')
      doc.text('III. LEGAL DISCLAIMER (CONTINUED)', 17, dy + 5)
      dy += 11
    }

    // Single row wrapper
    doc.setFillColor(254, 254, 251)
    doc.setDrawColor(...GOLD)
    doc.setLineWidth(0.15)
    doc.rect(12, dy - 3.2, pageW - 24, boxHeight, 'S')

    // Numbering col
    doc.setFont('times', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(...GOLD)
    doc.text(num, 15.5, dy + 3.5)

    // Title col
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...NAVY)
    doc.text(`${title}:`, 24, dy + 2)

    // Body col
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.2)
    doc.setTextColor(...TEXT_MAIN)
    doc.text(textLines, 64, dy + 1.8)

    dy += boxHeight
  })

  // Bottom footer label line
  if (dy + 10 > pageH - 25) {
    doc.addPage()
    addClassicElements(doc, pageW, pageH, logoBase64, user)
    dy = 42
  }

  doc.setFillColor(252, 251, 245)
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.3)
  doc.rect(12, dy + 1, pageW - 24, 8, 'FD')

  doc.setFontSize(7.5)
  doc.setFont('times', 'bold')
  doc.setTextColor(...GOLD)
  doc.text('Internal Intelligence Use Only • Handle with Care • Digital Trace Report', pageW/2, dy + 6.5, { align: 'center' })

  // Page numbering fix for final disclaimer
  doc.setFontSize(7)
  doc.setTextColor(...GOLD)
  doc.setFont('times', 'bold')
  doc.text(`SUPREME SUMMARY - PAGE ${doc.getNumberOfPages()}`, pageW - 12, pageH - 8, { align: 'right' })

  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '')
  const safeQuery = String(query || 'TARGET').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 15)
  const safeModule = String(module || 'MODULE').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 15)
  const filename = `CC_SUPREME_DOSSIER_${safeModule.toUpperCase()}_${safeQuery.toUpperCase()}_${dateStr}.pdf`
  
  doc.save(filename)
}
