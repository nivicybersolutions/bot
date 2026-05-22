import fs from 'fs';
import path from 'path';

const srcDir = './src';

function scanDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDir(fullPath);
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('fetch(') || content.includes('fetch =')) {
        // Let's analyze fetch calls in this file
        console.log(`File: ${fullPath}`);
        // Simple search for fetch blocks
        const matches = content.match(/fetch\s*\(\s*['"`][^'`"]+['"`]/g);
        if (matches) {
          console.log(`  Matches:`, matches);
        }
      }
    }
  }
}

scanDir(srcDir);
