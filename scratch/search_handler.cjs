const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '../api/handler.ts');
if (!fs.existsSync(file)) {
  console.log('handler.ts not found');
  return;
}
const content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');

lines.forEach((line, index) => {
  if (line.includes('pending_mfa')) {
    console.log(`Line ${index + 1}: ${line.trim()}`);
  }
});
