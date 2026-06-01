const { google } = require('googleapis');
const { Readable } = require('stream');
const path = require('path');
const dotenv = require('dotenv');

// Load env
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

console.log('--- GOOGLE DRIVE DIAGNOSTICS ---');
console.log('Client ID:', clientId ? 'Found' : 'MISSING');
console.log('Client Secret:', clientSecret ? 'Found' : 'MISSING');
console.log('Refresh Token:', refreshToken ? 'Found' : 'MISSING');
console.log('Folder ID:', folderId || 'MISSING');

async function testUpload() {
  if (!clientId || !clientSecret || !refreshToken) {
    console.error('CRITICAL: Missing Google credentials in .env');
    return;
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    'https://developers.google.com/oauthplayground'
  );
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  try {
    console.log('\nStep 1: Attempting to refresh access token...');
    const tokenInfo = await oauth2Client.getAccessToken();
    console.log('Token refresh successful! Access token prefix:', tokenInfo.token.substring(0, 10) + '...');
  } catch (err) {
    console.error('ERROR during token refresh:', err.message);
    console.error('Full details:', err);
    return;
  }

  try {
    console.log('\nStep 2: Initializing Drive client and attempting dummy upload...');
    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    
    const bufferStream = new Readable();
    bufferStream.push('This is a test identity proof document uploaded by diagnostics.');
    bufferStream.push(null);

    const driveRes = await drive.files.create({
      requestBody: {
        name: `DIAGNOSTIC-TEST-${Date.now()}.txt`,
        parents: folderId ? [folderId] : [],
      },
      media: { mimeType: 'text/plain', body: bufferStream },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    });

    console.log('SUCCESS! File uploaded successfully.');
    console.log('File ID:', driveRes.data.id);
    console.log('WebView Link:', driveRes.data.webViewLink);
  } catch (err) {
    console.error('ERROR during file upload:', err.message);
    console.error('Full details:', err);
  }
}

testUpload();
