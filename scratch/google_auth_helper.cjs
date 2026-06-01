const { google } = require('googleapis');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

/**
 * 1. Create a Project in Google Cloud Console
 * 2. Enable Google Drive API
 * 3. Go to APIs & Services > Credentials
 * 4. Create OAuth 2.0 Client ID (Type: Web Application)
 * 5. Add "http://localhost:3000" (or any dummy URL) to Authorized Redirect URIs
 * 6. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local
 */

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'PASTE_YOUR_CLIENT_ID_HERE';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'PASTE_YOUR_CLIENT_SECRET_HERE';
const REDIRECT_URI = 'urn:ietf:wg:oauth:2.0:oob'; // Use this for local CLI input if supported, otherwise use http://localhost:8080

const oauth2Client = new google.auth.OAuth2(
  CLIENT_ID,
  CLIENT_SECRET,
  'https://developers.google.com/oauthplayground' // Using OAuth Playground as a generic redirect for easier setup
);

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: SCOPES,
  prompt: 'consent'
});

console.log('\n--- CYBER CHITRAGUPTA: GOOGLE AUTH HELPER ---');
console.log('1. Visit this URL in your browser:\n', authUrl);
console.log('\n2. Authorize the application.');
console.log('3. Copy the "Authorization Code" provided.');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question('\n4. Enter the code here: ', async (code) => {
  try {
    const { tokens } = await oauth2Client.getToken(code);
    console.log('\n--- SUCCESS! COPY THESE TO .env ---');
    console.log(`GOOGLE_CLIENT_ID=${CLIENT_ID}`);
    console.log(`GOOGLE_CLIENT_SECRET=${CLIENT_SECRET}`);
    console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
    console.log('\n-----------------------------------------');
  } catch (err) {
    console.error('\nError retrieving access token:', err.message);
  }
  rl.close();
});
