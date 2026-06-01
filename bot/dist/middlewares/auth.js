import { supabase } from '../database/supabase.js';
import { escapeHTML } from '../formatters/response.js';
export async function authMiddleware(ctx, next) {
    if (!ctx.from)
        return;
    const telegramId = ctx.from.id;
    // Let the pairing flow pass through /start or callback query
    const text = ctx.message && 'text' in ctx.message ? ctx.message.text : '';
    const isStartPairing = text.startsWith('/start secure_pair');
    // Query profile by telegram_id
    const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('telegram_id', telegramId)
        .eq('telegram_verified', true)
        .maybeSingle();
    if (error) {
        console.error('[AUTH_MIDDLEWARE_ERROR] Database query failure:', error.message);
        await ctx.reply('⚠️ <b>Operational System Error</b>\nFailed to verify your credentials. Please try again later.', {
            parse_mode: 'HTML'
        });
        return;
    }
    if (!profile) {
        // If not linked and not starting the pairing sequence, block and instruct
        if (isStartPairing) {
            return next();
        }
        await ctx.reply(`🌐 <b>Cyber Chitragupta Secure Access Console</b>\n\n` +
            `❌ <b>Access Denied: Telegram Client Unlinked</b>\n\n` +
            `Your Telegram account is not bound to any active intelligence profile.\n\n` +
            `<b>To establish a secure uplink:</b>\n` +
            `1. Log in to the CYBER CHITRAGUPTA web terminal.\n` +
            `2. Navigate to <b>Profile</b> ➔ <b>Linked Accounts</b>.\n` +
            `3. Select <b>Telegram</b> and click <b>Generate Pairing Token</b>.\n` +
            `4. Follow the pairing link to authorize this terminal.\n\n` +
            `<i>Note: For security reasons, pairing tokens expire after 2 minutes.</i>`, { parse_mode: 'HTML' });
        return;
    }
    // Account status check
    if (profile.status !== 'active') {
        await ctx.reply(`🔒 <b>Operational Alert</b>\n\n` +
            `Your intelligence profile is currently status: <b>${escapeHTML(profile.status.toUpperCase())}</b>.\n` +
            `Access to the secure uplink has been restricted.\n\n` +
            `Please contact the system administrator to restore access.`, { parse_mode: 'HTML' });
        return;
    }
    // Attach profile to ctx
    ctx.profile = profile;
    return next();
}
