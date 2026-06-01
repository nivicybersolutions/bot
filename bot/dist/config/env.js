import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// On Vercel, environment variables are injected directly into process.env.
// dotenv.config() is only needed for local development.
if (!process.env.VERCEL) {
    dotenv.config({ path: path.resolve(__dirname, '..', '..', '..', '.env') });
}
const botToken = process.env.TELEGRAM_BOT_TOKEN;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const port = parseInt(process.env.TELEGRAM_BOT_PORT || process.env.PORT || '3002', 10);
if (!botToken) {
    throw new Error('CRITICAL_CONFIG_ERROR: TELEGRAM_BOT_TOKEN is not defined in environment.');
}
if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('CRITICAL_CONFIG_ERROR: Supabase credentials are not defined in environment.');
}
export const config = {
    botToken,
    supabaseUrl,
    supabaseServiceKey,
    port,
};
