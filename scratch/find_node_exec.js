import fs from 'fs';
const content = fs.readFileSync('server/index.js', 'utf8');
const lines = content.split('\n');
lines.forEach((line, index) => {
  if (line.includes('executeNode') || line.includes('execute_sql')) {
    console.log(`${index + 1}: ${line.trim()}`);
  }
});
