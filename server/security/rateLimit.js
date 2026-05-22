/**
 * Distributed rate limiting (Redis) with in-memory fallback for local dev.
 * Used for OTP, auth, and API abuse mitigation.
 */

const memoryStore = new Map();

export function createRateLimiter(redis) {
  async function isLimited(key, limit, windowSeconds) {
    if (redis) {
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, windowSeconds);
      return count > limit;
    }
    const now = Date.now();
    const record = memoryStore.get(key) || { count: 0, expiresAt: now + windowSeconds * 1000 };
    if (now > record.expiresAt) {
      record.count = 1;
      record.expiresAt = now + windowSeconds * 1000;
    } else {
      record.count += 1;
    }
    memoryStore.set(key, record);
    return record.count > limit;
  }

  async function resetKey(key) {
    if (redis) await redis.del(key);
    memoryStore.delete(key);
  }

  // Periodic memory cleanup
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of memoryStore.entries()) {
      if (now > v.expiresAt) memoryStore.delete(k);
    }
  }, 60_000).unref?.();

  return { isLimited, resetKey };
}

/** Progressive limits: stricter after abuse score crosses thresholds. */
export function resolveLimit(baseLimit, abuseScore = 0) {
  if (abuseScore >= 50) return Math.max(1, Math.floor(baseLimit / 4));
  if (abuseScore >= 25) return Math.max(1, Math.floor(baseLimit / 2));
  return baseLimit;
}
