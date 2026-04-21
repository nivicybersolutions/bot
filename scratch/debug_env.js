import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(process.cwd(), '.env.local') });

const key = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

console.log('--- DEBUG INFO ---');
console.log('Key defined:', !!key);
if (key) {
    console.log('Key starting chars:', key.substring(0, 50));
    console.log('Key ending chars:', key.substring(key.length - 20));
    console.log('Key length:', key.length);
    
    try {
        let cleaned = key.trim();
        if ((cleaned.startsWith("'") && cleaned.endsWith("'")) || (cleaned.startsWith('"') && cleaned.endsWith('"'))) {
            cleaned = cleaned.substring(1, cleaned.length - 1);
        }
        const parsed = JSON.parse(cleaned);
        console.log('Parsed successfully:', !!parsed);
        console.log('Keys found:', Object.keys(parsed));
        console.log('client_email present:', !!parsed.client_email);
        console.log('private_key present:', !!parsed.private_key);
    } catch (e) {
        console.log('Parse error:', e.message);
    }
}
