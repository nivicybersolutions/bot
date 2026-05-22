const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '../src/pages/Login.tsx');
if (!fs.existsSync(file)) {
  console.log('Login.tsx not found');
  return;
}
const content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');
console.log('Login.tsx total lines:', lines.length);

const patterns = [
  /verifyOtp/i,
  /login/i,
  /handleVerify/i,
  /handleLogin/i,
  /authStep/i,
  /AuthStep/i,
  /OTP/i,
  /Authenticator/i
];

lines.forEach((line, index) => {
  patterns.forEach(pattern => {
    if (pattern.test(line)) {
      console.log(`Line ${index + 1}: ${line.trim().slice(0, 100)}`);
    }
  });
});
