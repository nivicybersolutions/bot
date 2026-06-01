import fs from 'fs';
import path from 'path';

const creds = {
  "type": "service_account",
  "project_id": process.env.GOOGLE_PROJECT_ID || "cyber-chitragupta",
  "private_key_id": process.env.GOOGLE_PRIVATE_KEY_ID || "YOUR_PRIVATE_KEY_ID",
  "private_key": process.env.GOOGLE_PRIVATE_KEY || "-----BEGIN PRIVATE KEY-----\nYOUR_PRIVATE_KEY\n-----END PRIVATE KEY-----\n",
  "client_email": process.env.GOOGLE_CLIENT_EMAIL || "YOUR_CLIENT_EMAIL",
  "client_id": process.env.GOOGLE_CLIENT_ID || "YOUR_CLIENT_ID",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
  "client_x509_cert_url": process.env.GOOGLE_CLIENT_X509_CERT_URL || "YOUR_CLIENT_X509_CERT_URL",
  "universe_domain": "googleapis.com"
};

const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || "YOUR_GOOGLE_DRIVE_FOLDER_ID";

const envPath = '.env.local';
let content = '';
try {
  content = fs.readFileSync(envPath, 'utf8');
} catch (e) {
  content = '';
}

// Append if not present
if (!content.includes('GOOGLE_SERVICE_ACCOUNT_KEY')) {
  content += `\nGOOGLE_SERVICE_ACCOUNT_KEY='${JSON.stringify(creds)}'\n`;
  content += `GOOGLE_DRIVE_FOLDER_ID='${folderId}'\n`;
  fs.writeFileSync(envPath, content);
  console.log('✅ Updated .env.local with Google credentials.');
} else {
  console.log('⚠️ GOOGLE_SERVICE_ACCOUNT_KEY already exists in .env.local');
}
