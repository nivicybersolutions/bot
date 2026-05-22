/**
 * Abuse scoring and security event hooks (Sentry / PostHog / Grafana compatible).
 * Scores are stored in Redis or memory; never trust client-reported abuse flags.
 */

export function createAbuseTracker(supabaseAdmin, redis) {
  const memoryScores = new Map();

  async function getScore(key) {
    if (redis) {
      const v = await redis.get(`abuse:${key}`);
      return v ? parseInt(v, 10) : 0;
    }
    return memoryScores.get(key) || 0;
  }

  async function incrementScore(key, delta = 1, ttlSeconds = 3600) {
    if (redis) {
      const n = await redis.incrby(`abuse:${key}`, delta);
      if (n === delta) await redis.expire(`abuse:${key}`, ttlSeconds);
      return n;
    }
    const next = (memoryScores.get(key) || 0) + delta;
    memoryScores.set(key, next);
    return next;
  }

  async function recordSecurityEvent({
    eventType,
    ip,
    emailHash = null,
    userId = null,
    metadata = {},
  }) {
    const payload = {
      event_type: eventType,
      ip_address: ip?.slice(0, 45) || null,
      email_hash: emailHash,
      user_id: userId,
      metadata,
    };

    try {
      await supabaseAdmin.from('auth_security_events').insert(payload);
    } catch (e) {
      console.warn('[SECURITY] auth_security_events insert failed:', e?.message || e);
    }

    // Structured log for external collectors (Sentry, Grafana Loki, etc.)
    console.warn(JSON.stringify({ level: 'security', ...payload, ts: new Date().toISOString() }));
  }

  return { getScore, incrementScore, recordSecurityEvent };
}
