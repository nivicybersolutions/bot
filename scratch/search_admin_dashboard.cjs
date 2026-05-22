const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '../src/pages/admin/AdminDashboard.tsx');
if (!fs.existsSync(file)) {
  console.log('AdminDashboard.tsx not found');
  return;
}
const content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');

lines.forEach((line, index) => {
  if (line.includes('activeTab') || line.includes('useState') || line.includes('<UserManagement') || line.includes('<APIManagement')) {
    console.log(`Line ${index + 1}: ${line.trim().slice(0, 120)}`);
  }
});
