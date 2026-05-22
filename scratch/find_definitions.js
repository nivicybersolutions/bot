import fs from 'fs';

function findDefinitions(filePath) {
  console.log(`=== Definitions in ${filePath} ===`);
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    if (line.includes('handlePreLoginCheck') || line.includes('handleOtpSend') || line.includes('handleOtpVerify') || line.includes('verifySessionAndDevice')) {
      console.log(`${index + 1}: ${line.trim()}`);
    }
  });
}

findDefinitions('api/handler.ts');
