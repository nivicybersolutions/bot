const fs = require('fs');
const path = require('path');

const dir = path.resolve(__dirname, '../supabase/migrations');
const files = fs.readdirSync(dir);

files.forEach(file => {
  if (file.endsWith('.sql')) {
    const filePath = path.join(dir, file);
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.toLowerCase().includes('get_profile_precheck')) {
      console.log(`Match in ${file}:`);
      const lines = content.split('\n');
      lines.forEach((line, index) => {
        if (line.toLowerCase().includes('get_profile_precheck')) {
          console.log(`  Line ${index + 1}: ${line.trim()}`);
        }
      });
    }
  }
});
