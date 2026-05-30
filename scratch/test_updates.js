import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("No TELEGRAM_BOT_TOKEN in .env");
  process.exit(1);
}

async function checkUpdates() {
  console.log("Calling getUpdates for bot token...");
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=1`);
  const data = await res.json();
  console.log("getUpdates Response:", JSON.stringify(data, null, 2));
}

checkUpdates().catch(console.error);
