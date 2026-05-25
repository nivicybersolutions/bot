import crypto from 'crypto';

// ─── BASE32 ENCODER AND DECODER (RFC 4648) ───────────────────────────
export function base32Decode(str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = str.toUpperCase().replace(/=+$/, '');
  const length = cleaned.length;
  let bits = 0;
  let value = 0;
  let index = 0;
  const buffer = Buffer.alloc(Math.floor((length * 5) / 8));
  for (let i = 0; i < length; i++) {
    const val = alphabet.indexOf(cleaned[i]);
    if (val === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      buffer[index++] = (value >> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return buffer;
}

export function base32Encode(buffer) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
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

// ─── TOTP ENGINE (RFC 6238) ──────────────────────────────────────────
export function generateHotp(key, counter, digits = 6) {
  const counterBuffer = Buffer.alloc(8);
  let temp = counter;
  for (let i = 7; i >= 0; i--) {
    counterBuffer[i] = temp & 0xff;
    temp = temp >> 8;
  }
  const hmac = crypto.createHmac('sha1', key);
  hmac.update(counterBuffer);
  const hmacResult = hmac.digest();
  const offset = hmacResult[hmacResult.length - 1] & 0xf;
  const binary =
    ((hmacResult[offset] & 0x7f) << 24) |
    ((hmacResult[offset + 1] & 0xff) << 16) |
    ((hmacResult[offset + 2] & 0xff) << 8) |
    (hmacResult[offset + 3] & 0xff);
  const otp = binary % Math.pow(10, digits);
  return otp.toString().padStart(digits, '0');
}

export function verifyTOTP(token, secretBase32, window = 1, timeStep = 30, digits = 6) {
  try {
    const key = base32Decode(secretBase32);
    const currentCounter = Math.floor(Date.now() / 1000 / timeStep);
    const tokenStr = String(token).trim();
    for (let i = -window; i <= window; i++) {
      const calculated = generateHotp(key, currentCounter + i, digits);
      if (calculated === tokenStr) {
        return true;
      }
    }
    return false;
  } catch (err) {
    console.error('[SECURITY_ENGINE] TOTP Verification Error:', err.message);
    return false;
  }
}

// ─── AES-256-GCM SECRET STORAGE ──────────────────────────────────────
function getEncryptionKey(secretKey) {
  return crypto.createHash('sha256').update(secretKey).digest();
}

export function encryptSecret(text, secretKey) {
  const key = getEncryptionKey(secretKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptSecret(encryptedData, secretKey) {
  if (!encryptedData) return '';
  const parts = encryptedData.split(':');
  if (parts.length !== 3) {
    // Graceful fallback for legacy unencrypted secrets
    return encryptedData;
  }
  const key = getEncryptionKey(secretKey);
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encryptedText = parts[2];
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// ─── JWT SIGNER/VERIFIER (HS256) ─────────────────────────────────────
function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

export function signDeviceToken(payload, secretKey) {
  // Access tokens: expiresIn: '1h' (3600 seconds)
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const enrichedPayload = { ...payload, exp: payload.exp || exp };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const data = base64UrlEncode(JSON.stringify(enrichedPayload));
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(`${header}.${data}`)
    .digest();
  const signatureBase64Url = signature
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${data}.${signatureBase64Url}`;
}

export function verifyDeviceToken(token, secretKey) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = parts[0];
    const data = parts[1];
    const signature = parts[2];
    const expectedSignature = crypto
      .createHmac('sha256', secretKey)
      .update(`${header}.${data}`)
      .digest();
    const expectedSignatureBase64Url = expectedSignature
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    if (signature !== expectedSignatureBase64Url) return null;
    const payload = JSON.parse(base64UrlDecode(data));
    
    // Validate token expiry (Fix 6)
    if (payload && payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
      console.warn('[SECURITY] JWT Device Token Expired');
      return null;
    }
    
    return payload;
  } catch (err) {
    return null;
  }
}

// ─── RECOVERY CODE GENERATION & HASHING ──────────────────────────────
export function hashRecoveryCode(code) {
  return crypto.createHash('sha256').update(String(code).trim().toLowerCase()).digest('hex');
}

export function generateRecoveryCodes() {
  const codes = [];
  for (let i = 0; i < 8; i++) {
    // Standard format: xxxx-xxxx hex
    const part1 = crypto.randomBytes(2).toString('hex');
    const part2 = crypto.randomBytes(2).toString('hex');
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}
