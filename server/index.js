import express from 'express';
import PDFDocument from 'pdfkit';
import cors from 'cors';

const app = express();
const port = 3001;

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Request Logger for Diagnostics
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health Check
app.get('/', (req, res) => {
  res.send('Chitragupta Backend is Online');
});

// Mock Data (Matched with Frontend)
const queryData = [
  { time: '00:00', active: 2400, error: 400 }, { time: '04:00', active: 1398, error: 210 },
  { time: '08:00', active: 9800, error: 2290 }, { time: '12:00', active: 3908, error: 2000 },
  { time: '16:00', active: 4800, error: 181 }, { time: '20:00', active: 3800, error: 250 },
  { time: '23:00', active: 4300, error: 210 },
];

const latencyData = [
  { time: '00:00', ms: 120 }, { time: '04:00', ms: 140 }, { time: '08:00', ms: 450 },
  { time: '12:00', ms: 310 }, { time: '16:00', ms: 180 }, { time: '20:00', ms: 150 },
  { time: '23:00', ms: 130 },
];

const allocationData = [
  { module: 'Phone', credits: 400 }, { module: 'Vehicle', credits: 300 },
  { module: 'Corp', credits: 200 }, { module: 'Email', credits: 278 },
  { module: 'Standalone', credits: 189 },
];

app.get('/api/reports/download', (req, res) => {
  const doc = new PDFDocument({ margin: 50 });

  // Stream the PDF directly to the response
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=Reports.pdf');

  doc.pipe(res);

  // Styling properties
  const primaryColor = '#B0E4CC';
  const secondaryColor = '#6c63ff';

  // --- HEADER ---
  doc
    .fillColor('#000000')
    .rect(0, 0, 612, 120)
    .fill();

  doc
    .fillColor(primaryColor)
    .fontSize(24)
    .text('CHITRAGUPTA', 50, 45, { characterSpacing: 2 })
    .fontSize(10)
    .fillColor('#666666')
    .text('INTELLIGENCE DOSSIER // NODE STATUS: ONLINE', 50, 75);

  doc
    .strokeColor(primaryColor)
    .lineWidth(2)
    .moveTo(50, 95)
    .lineTo(562, 95)
    .stroke();

  // --- SECTION 1: INTEL QUERIES ---
  doc.moveDown(4);
  doc
    .fillColor('#333333')
    .fontSize(14)
    .text('01. PROTOCOL INTERACTION MATRIX', 50)
    .moveDown(0.5);

  doc
    .fontSize(10)
    .fillColor('#000000');

  // Table Header
  const tableTop = doc.y;
  doc.text('TIME', 50, tableTop);
  doc.text('ACTIVE QUERIES', 150, tableTop);
  doc.text('ERROR RATE', 300, tableTop);
  doc.text('STATUS', 450, tableTop);

  doc
    .moveTo(50, tableTop + 15)
    .lineTo(562, tableTop + 15)
    .lineWidth(1)
    .stroke();

  let rowY = tableTop + 25;
  queryData.forEach(item => {
    doc.text(item.time, 50, rowY);
    doc.text(item.active.toString(), 150, rowY);
    doc.text(item.error.toString(), 300, rowY);
    doc.fillColor(item.error > 1000 ? '#ef4444' : '#22c55e').text(item.error > 1000 ? 'WARNING' : 'STABLE', 450, rowY).fillColor('#000000');
    rowY += 20;
  });

  // --- SECTION 2: LATENCY & CREDIT VECTORS ---
  if (rowY > 650) {
    doc.addPage();
    rowY = 50;
  } else {
    rowY += 30;
  }

  doc
    .fillColor('#333333')
    .fontSize(14)
    .text('02. CREDIT ALLOCATION VECTORS', 50, rowY)
    .moveDown(0.5);

  rowY = doc.y;
  doc.fontSize(10).fillColor('#000000');
  
  allocationData.forEach(entry => {
    doc.text(`${entry.module}:`, 50, rowY);
    doc.rect(150, rowY - 2, entry.credits / 2, 8).fill(primaryColor);
    doc.fillColor('#000000').text(`${entry.credits} units`, 400, rowY);
    rowY += 25;
  });

  // --- FOOTER ---
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .fontSize(8)
      .fillColor('#999999')
      .text(
        `Generated: ${new Date().toLocaleString()} | Security Clearance: Level 3 | Page ${i + 1} of ${range.count}`,
        50,
        750,
        { align: 'center', width: 512 }
      );
  }

  doc.end();
});

app.listen(port, '127.0.0.1', () => {
  console.log(`Backend server running at http://127.0.0.1:${port}`);
});
