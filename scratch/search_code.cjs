const fs = require('fs');
const path = require('path');

const files = [
  path.resolve(__dirname, '../server/index.js'),
  path.resolve(__dirname, '../api/handler.ts')
];

const patterns = [
  /totp/i,
  /otp/i,
  /pairing/i,
  /verifySessionAndDevice/i,
  /is_admin/i,
  /rls/i,
  /rateLimit/i,
  /execute/i,
  /proxy/i
];

files.forEach(file => {
  if (!fs.existsSync(file)) {
    console.log(`File not found: ${file}`);
    return;
  }
  console.log(`\n=== Scanning ${path.basename(file)} ===`);
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    let matched = false;
    patterns.forEach(pattern => {
      if (pattern.test(line) && !matched) {
        console.log(`Line ${index + 1}: ${line.trim().slice(0, 100)}`);
        matched = true;
      }
    });
  });
});
