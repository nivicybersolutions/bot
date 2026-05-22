import fs from 'fs';
import path from 'path';

const [file, query] = process.argv.slice(2);
if (!file || !query) {
  console.error("Usage: node scratch/search.js <file_path> <query>");
  process.exit(1);
}

try {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  let found = false;
  lines.forEach((line, idx) => {
    if (line.toLowerCase().includes(query.toLowerCase())) {
      console.log(`${idx + 1}: ${line.trim()}`);
      found = true;
    }
  });
  if (!found) {
    console.log("No matches found.");
  }
} catch (err) {
  console.error("Error reading file:", err.message);
}
