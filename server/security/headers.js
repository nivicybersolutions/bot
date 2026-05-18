/**
 * Security headers + request tracing for observability.
 */

export function securityHeaders() {
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
    res.setHeader('X-Request-Id', req.requestId || '');

    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }

    // Turnstile + Supabase + Razorpay; tighten script-src in production as you adopt nonces.
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com",
        "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
        "frame-src 'self' https://challenges.cloudflare.com https://checkout.razorpay.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: https://*.supabase.co",
        "font-src 'self' data: https://fonts.gstatic.com",
      ].join('; ')
    );
    next();
  };
}

export function requestTracing() {
  return (req, res, next) => {
    req.requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      if (req.path?.startsWith('/api')) {
        console.log(JSON.stringify({
          level: 'access',
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl || req.url,
          status: res.statusCode,
          ms,
          ip: req.clientIp,
        }));
      }
    });
    next();
  };
}
