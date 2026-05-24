const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}

function getEncryptionKey(secretKey) {
  return crypto.createHash('sha256').update(secretKey).digest();
}

function encryptSecret(text, secretKey) {
  const key = getEncryptionKey(secretKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing env vars');
  process.exit(1);
}

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const email = 'spmteja@nivicybersolutions.net';
const userId = 'f8c20966-c569-4b3b-9837-926cd1596f48';

async function test() {
  const start = Date.now();
  try {
    console.log('Generating secret base32...');
    const secretBuffer = crypto.randomBytes(20);
    const secretBase32 = base32Encode(secretBuffer);
    console.log('Secret base32:', secretBase32);

    const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const encryptedSecret = encryptSecret(secretBase32, secretKey);
    console.log('Encrypted secret:', encryptedSecret);

    console.log('Updating profiles in database...');
    const updateStart = Date.now();
    const { error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update({
        totp_secret: encryptedSecret,
        mfa_enabled: false,
        mfa_migration_completed: false
      })
      .eq('id', userId);
    console.log(`DB Update finished in ${Date.now() - updateStart}ms`);

    if (updateErr) throw updateErr;

    console.log('Generating QR code...');
    const qrStart = Date.now();
    const otpauthUrl = `otpauth://totp/Chitragupta:${encodeURIComponent(email)}?secret=${secretBase32}&issuer=Chitragupta`;
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
    console.log(`QR Code generated in ${Date.now() - qrStart}ms`);
    console.log('QR Code length:', qrCodeDataUrl.length);

  } catch (err) {
    console.error('Error:', err);
  }
  console.log(`Total time: ${Date.now() - start}ms`);
}

test();
