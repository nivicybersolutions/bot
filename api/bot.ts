import { VercelRequest, VercelResponse } from '@vercel/node';
import { Telegraf } from 'telegraf';

const token = process.env.TELEGRAM_BOT_TOKEN;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!token) {
    return res.status(500).json({ error: 'TELEGRAM_BOT_TOKEN is not set in environment variables.' });
  }

  // GET: Register the webhook URL with Telegram
  if (req.method === 'GET') {
    try {
      const bot = new Telegraf(token);
      const host = req.headers.host;
      const protocol = (req.headers['x-forwarded-proto'] as string) || 'https';
      const webhookUrl = `${protocol}://${host}/api/bot`;
      await bot.telegram.setWebhook(webhookUrl);
      return res.status(200).json({
        success: true,
        message: 'Telegram webhook registered successfully.',
        url: webhookUrl,
      });
    } catch (err: any) {
      console.error('[BOT_WEBHOOK_REGISTER_ERROR]', err.message);
      return res.status(500).json({ error: err.message || 'Failed to register webhook' });
    }
  }

  // POST: Handle incoming Telegram updates
  if (req.method === 'POST') {
    try {
      // Dynamically load the full bot (with all commands/handlers) from the compiled bot dist
      const botModule = await import('../bot/dist/index.js' as string);
      const bot: Telegraf = botModule.bot;
      await bot.handleUpdate(req.body as any, res as any);
    } catch (err: any) {
      console.error('[BOT_WEBHOOK_HANDLER_ERROR]', err.message);
      // Always return 200 to Telegram so it doesn't retry
      return res.status(200).json({ ok: true });
    }
    return;
  }

  return res.status(405).json({ error: 'Method not allowed' });
}