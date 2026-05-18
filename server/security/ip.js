/**
 * Real client IP behind Cloudflare / reverse proxies.
 * trust proxy must be enabled on Express (see server/index.js).
 */

const CF_HEADERS = [
  'cf-connecting-ip',
  'x-real-ip',
  'x-forwarded-for',
];

export function getClientIp(req) {
  for (const h of CF_HEADERS) {
    const v = req.headers[h];
    if (!v) continue;
    if (h === 'x-forwarded-for') {
      const first = String(v).split(',')[0].trim();
      if (first) return first;
    }
    return String(v).trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function getRequestFingerprint(req) {
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 256);
  return `${ip}|${ua}`;
}
