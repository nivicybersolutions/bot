import { BotContext } from '../types/index.js';

interface RateLimitData {
  count: number;
  resetTime: number;
}

const userLimits = new Map<number, RateLimitData>();

const LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS = 30; // Max 30 requests per minute

export async function rateLimitMiddleware(ctx: BotContext, next: () => Promise<void>) {
  if (!ctx.from) return next();

  const telegramId = ctx.from.id;
  const now = Date.now();
  const userData = userLimits.get(telegramId);

  if (!userData) {
    userLimits.set(telegramId, { count: 1, resetTime: now + LIMIT_WINDOW_MS });
    return next();
  }

  if (now > userData.resetTime) {
    userData.count = 1;
    userData.resetTime = now + LIMIT_WINDOW_MS;
    return next();
  }

  userData.count += 1;

  if (userData.count > MAX_REQUESTS) {
    console.warn(`[RATE_LIMIT] Blocked user ${telegramId} (${ctx.from.username || 'unknown'})`);
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('⚠️ Operational safety: Rate limit exceeded.', { show_alert: true });
    } else {
      await ctx.reply('⚠️ <b>Operational Safety Protocol</b>\nRequest rate limit exceeded. Please wait a moment before trying again.', {
        parse_mode: 'HTML'
      });
    }
    return;
  }

  return next();
}
