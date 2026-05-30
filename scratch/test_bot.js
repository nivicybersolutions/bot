import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("No TELEGRAM_BOT_TOKEN in .env");
  process.exit(1);
}

async function checkBot() {
  console.log("Using token:", token.substring(0, 10) + "...");
  
  console.log("1. Getting Bot Info...");
  const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  const me = await meRes.json();
  console.log("Bot Info:", JSON.stringify(me, null, 2));

  console.log("\n2. Checking Webhook Info...");
  const webhookRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
  const webhook = await webhookRes.json();
  console.log("Webhook Info:", JSON.stringify(webhook, null, 2));

  if (webhook.result?.url) {
    console.log("\nActive webhook detected. Clearing webhook to allow long-polling...");
    const delRes = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`);
    const del = await delRes.json();
    console.log("Delete Webhook response:", JSON.stringify(del, null, 2));
  } else {
    console.log("\nNo webhook active. Long-polling is clean.");
  }
}

checkBot().catch(console.error);
