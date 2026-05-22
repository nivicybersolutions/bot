/**
 * Security headers + request tracing for observability.
 */

export function securityHeaders() {
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
    res.setHeader('X-Request-Id', req.requestId || '');
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://*.razorpay.com https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.cloudflare.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: https://*",
        "font-src 'self' data: https://fonts.gstatic.com",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com https://cdnjs.cloudflare.com",
        "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://challenges.cloudflare.com https://*.cloudflare.com",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'"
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
