import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const key = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

if (!key) {
    console.error('ERROR: GOOGLE_SERVICE_ACCOUNT_KEY not found in .env.local');
    process.exit(1);
}

let cleaned = key.trim();
if ((cleaned.startsWith("'") && cleaned.endsWith("'")) || (cleaned.startsWith('"') && cleaned.endsWith('"'))) {
    cleaned = cleaned.substring(1, cleaned.length - 1);
}

try {
    const parsed = JSON.parse(cleaned);
    fs.writeFileSync('google-credentials.json', JSON.stringify(parsed, null, 2));
    console.log('SUCCESS: google-credentials.json created successfully.');
} catch (e) {
    console.error('ERROR: Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY as JSON:', e.message);
    process.exit(1);
}
