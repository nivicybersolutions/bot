import { Telegraf, session } from 'telegraf';
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { config } from './config/env.js';
import { authMiddleware } from './middlewares/auth.js';
import { rateLimitMiddleware } from './middlewares/rateLimit.js';
import { supabase } from './database/supabase.js';
import { handleStartCommand, handleProfileCommand, handleWalletCommand, handleHistoryCommand, handleHelpCommand } from './handlers/commands.js';
import { registerActionHandlers } from './handlers/actions.js';
import { handleTextMessage } from './handlers/message.js';
// 1. Initialize Telegraf Bot Client
const bot = new Telegraf(config.botToken);
// Dynamic Bot Username lookup for constructing deep pairing links
let botUsername = '';
async function getBotUsername() {
    if (botUsername)
        return botUsername;
    try {
        const info = await bot.telegram.getMe();
        botUsername = info.username;
        console.log(`[BOT_STARTUP] Resolved Bot username dynamically: @${botUsername}`);
        return botUsername;
    }
    catch (err) {
        console.error('[BOT_STARTUP_FAULT] Failed to obtain bot username dynamically from Telegram:', err.message);
        return 'osint_cyberchitragupta_bot';
    }
}
if (!process.env.VERCEL) {
    getBotUsername().catch(() => { });
}
// 2. Initialize Express Microservice
const app = express();
app.use(cors());
app.use(express.json());
// Express REST API Endpoint: Generate pairing token & link
app.post('/api/telegram/pairing-token', async (req, res) => {
    const { userId, sessionId, deviceId } = req.body;
    if (!userId) {
        return res.status(400).json({ error: 'Missing required parameter: userId' });
    }
    try {
        console.log(`[PAIRING_API] Generation request received for user: ${userId}`);
        // Check if the user is already linked
        const { data: profile, error: profileErr } = await supabase
            .from('profiles')
            .select('telegram_id, telegram_verified')
            .eq('id', userId)
            .maybeSingle();
        if (profileErr) {
            console.error('[PAIRING_API_FAULT] Profile check failed:', profileErr.message);
            return res.status(500).json({ error: 'Failed to verify user profile state' });
        }
        if (profile?.telegram_verified && profile?.telegram_id) {
            return res.status(400).json({ error: 'This profile is already linked to a Telegram client.' });
        }
        // Generate secure one-time pairing token
        const token = crypto.randomBytes(16).toString('hex');
        const expiresAt = new Date(Date.now() + 120 * 1000).toISOString(); // 2 minutes expiry
        const { error: insertErr } = await supabase
            .from('telegram_pairing_tokens')
            .insert({
            user_id: userId,
            token,
            session_id: sessionId || null,
            device_id: deviceId || null,
            expires_at: expiresAt,
            used: false
        });
        if (insertErr) {
            console.error('[PAIRING_API_FAULT] Token insertion failed:', insertErr.message);
            return res.status(500).json({ error: 'Failed to record pairing token in ledger' });
        }
        const resolvedUsername = await getBotUsername();
        const pairingLink = `https://t.me/${resolvedUsername}?start=secure_pair_${token}`;
        console.log(`[PAIRING_API_SUCCESS] Token generated successfully. Token: ${token.substring(0, 8)}...`);
        return res.json({
            success: true,
            token,
            pairingLink,
            expiresAt
        });
    }
    catch (err) {
        console.error('[PAIRING_API_FATAL_ERROR]', err.message);
        return res.status(500).json({ error: 'Internal pairing gateway error' });
    }
});
// Start Express Server
const serverPort = config.port;
if (!process.env.VERCEL) {
    app.listen(serverPort, () => {
        console.log(`[BOT_SERVER] Express pairing microservice listening on port ${serverPort}`);
    });
}
// 3. Register Telegraf Middlewares & Handlers
// Session setup
bot.use(session());
bot.use((ctx, next) => {
    ctx.session = ctx.session ?? {
        currentModuleId: null,
        currentSubModuleId: null,
        searchState: 'idle',
        historyPage: 1
    };
    return next();
});
// Security middlewares
bot.use(rateLimitMiddleware);
bot.use(authMiddleware);
// Bot Commands
bot.command('start', handleStartCommand);
bot.command('profile', handleProfileCommand);
bot.command('wallet', handleWalletCommand);
bot.command('history', handleHistoryCommand);
bot.command('help', handleHelpCommand);
// Dynamic Actions Callbacks
registerActionHandlers(bot);
// Text messages (handling search query terms)
bot.on('text', handleTextMessage);
// 4. Start Bot polling
if (!process.env.VERCEL) {
    bot.launch()
        .then(() => {
        console.log('[BOT_SERVICE] Cyber Chitragupta Telegram Bot is running in long-polling mode.');
    })
        .catch((err) => {
        console.error('[BOT_SERVICE_FATAL] Telegraf initialization failure:', err.message);
    });
    // Enable graceful stop protocols
    process.once('SIGINT', () => {
        console.log('[BOT_SHUTDOWN] Terminating polling session (SIGINT)...');
        bot.stop('SIGINT');
    });
    process.once('SIGTERM', () => {
        console.log('[BOT_SHUTDOWN] Terminating polling session (SIGTERM)...');
        bot.stop('SIGTERM');
    });
}
export { bot, app };
