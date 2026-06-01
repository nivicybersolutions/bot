import { supabase } from '../database/supabase.js';
import { generateMainMenu } from '../menus/keyboards.js';
import { formatUserProfile, escapeHTML } from '../formatters/response.js';
/**
 * Handles `/start` command (and deep-linked secure pairing)
 */
export async function handleStartCommand(ctx) {
    if (!ctx.from)
        return;
    const text = ctx.message && 'text' in ctx.message ? ctx.message.text : '';
    const args = text.split(' ');
    const pairingArg = args[1];
    // 1. Deep-linked Pairing Flow
    if (pairingArg && pairingArg.startsWith('secure_pair_')) {
        const rawToken = pairingArg.replace('secure_pair_', '');
        const telegramId = ctx.from.id;
        const telegramUsername = ctx.from.username || null;
        try {
            console.log(`[BOT_LINKING] Pairing request received. Token: ${rawToken.substring(0, 8)}...`);
            // Find token in database
            const { data: pairToken, error: tokenErr } = await supabase
                .from('telegram_pairing_tokens')
                .select('*')
                .eq('token', rawToken)
                .eq('used', false)
                .gt('expires_at', new Date().toISOString())
                .maybeSingle();
            if (tokenErr || !pairToken) {
                await ctx.reply(`❌ <b>Uplink Authorization Failed</b>\n\n` +
                    `The pairing token is invalid, already used, or expired.\n\n` +
                    `Please log in to the CYBER CHITRAGUPTA web terminal and generate a new pairing link.`, { parse_mode: 'HTML' });
                return;
            }
            // Check if target profile is already linked
            const { data: targetProfile, error: profileErr } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', pairToken.user_id)
                .maybeSingle();
            if (profileErr || !targetProfile) {
                await ctx.reply(`❌ <b>Operational Fault:</b> Target profile not found.`, { parse_mode: 'HTML' });
                return;
            }
            if (targetProfile.telegram_id) {
                await ctx.reply(`❌ <b>Uplink Authorization Blocked</b>\n\n` +
                    `This intelligence profile is already linked to a Telegram ID.\n` +
                    `Preventing re-linking. Please contact the administrator.`, { parse_mode: 'HTML' });
                return;
            }
            // Check if this Telegram ID is already linked to another profile
            const { data: existingTelegramProfile } = await supabase
                .from('profiles')
                .select('id')
                .eq('telegram_id', telegramId)
                .maybeSingle();
            if (existingTelegramProfile) {
                await ctx.reply(`❌ <b>Uplink Authorization Blocked</b>\n\n` +
                    `Your Telegram account is already linked to another profile.\n` +
                    `Preventing multiple accounts binding. Contact administrator.`, { parse_mode: 'HTML' });
                return;
            }
            // Perform atomic binding update
            const { error: bindErr } = await supabase
                .from('profiles')
                .update({
                telegram_id: telegramId,
                telegram_username: telegramUsername,
                telegram_verified: true,
                telegram_linked_at: new Date().toISOString()
            })
                .eq('id', pairToken.user_id);
            if (bindErr) {
                console.error('[BOT_LINK_FAULT] Database update failed:', bindErr.message);
                await ctx.reply(`❌ <b>System Fault:</b> Failed to record link. Please try again.`, { parse_mode: 'HTML' });
                return;
            }
            // Mark pairing token as used
            await supabase
                .from('telegram_pairing_tokens')
                .update({ used: true })
                .eq('id', pairToken.id);
            // Log security event or notify admins
            console.log(`[BOT_LINK_SUCCESS] Linked Telegram user ${telegramId} (@${telegramUsername || 'unknown'}) to profile ${targetProfile.id}`);
            await ctx.reply(`🟢 <b>Uplink Established Successfully!</b>\n\n` +
                `Welcome Agent, <b>${escapeHTML(targetProfile.full_name)}</b>.\n` +
                `Your Telegram account is permanently bound to CYBER CHITRAGUPTA.\n` +
                `Level: <b>L${targetProfile.level}</b> | Credits: <b>${targetProfile.credits}</b>\n\n` +
                `Select an option from the menu console below to begin.`, { parse_mode: 'HTML' });
            // Attach updated profile to context and display menu
            const { data: updatedProfile } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', targetProfile.id)
                .single();
            if (updatedProfile) {
                ctx.profile = updatedProfile;
                const keyboard = await generateMainMenu(ctx.profile);
                if (keyboard) {
                    await ctx.reply('🌐 <b>Operational Command Console</b>', {
                        parse_mode: 'HTML',
                        ...keyboard
                    });
                }
            }
            return;
        }
        catch (err) {
            console.error('[BOT_START_PAIRING_FAULT]', err.message);
            await ctx.reply(`❌ *Internal authorization path error.*`, { parse_mode: 'Markdown' });
            return;
        }
    }
    // 2. Normal Welcome Flow
    if (ctx.profile) {
        const keyboard = await generateMainMenu(ctx.profile);
        if (keyboard) {
            await ctx.reply(`🌐 <b>Cyber Chitragupta Secure Access Console</b>\n\n` +
                `Uplink Status: <b>ACTIVE</b>\n` +
                `Agent Identity: <b>${escapeHTML(ctx.profile.full_name)}</b>\n` +
                `Role Class: <b>${escapeHTML(ctx.profile.role.toUpperCase())}</b>\n\n` +
                `Use the command keyboard to query the dynamic intelligence nodes.`, { parse_mode: 'HTML' });
            await ctx.reply('🌐 <b>Operational Command Console</b>', {
                parse_mode: 'HTML',
                ...keyboard
            });
        }
    }
}
/**
 * Handles `/profile` command
 */
export async function handleProfileCommand(ctx) {
    if (!ctx.profile)
        return;
    const profileMsg = formatUserProfile(ctx.profile);
    await ctx.reply(profileMsg, { parse_mode: 'HTML' });
}
/**
 * Handles `/wallet` command
 */
export async function handleWalletCommand(ctx) {
    if (!ctx.profile)
        return;
    await ctx.reply(`💳 <b>Cyber Chitragupta Wallet Ledger</b>\n\n` +
        `<b>Account Name:</b> ${escapeHTML(ctx.profile.full_name)}\n` +
        `<b>Available Credits:</b> <code>${ctx.profile.credits}</code> Credits\n` +
        `<b>Daily Limit:</b> 300 Credits\n` +
        `<b>Type:</b> Operational Balance\n\n` +
        `<i>Note: Credits are deducted automatically after successful OSINT hits. Failure scans incur no cost.</i>`, { parse_mode: 'HTML' });
}
/**
 * Handles `/history` command (Fetches last 10 successful scans)
 */
export async function handleHistoryCommand(ctx) {
    if (!ctx.profile)
        return;
    try {
        const { data: scans, error } = await supabase
            .from('search_history')
            .select('*')
            .eq('user_id', ctx.profile.id)
            .order('created_at', { ascending: false })
            .limit(10);
        if (error)
            throw error;
        if (!scans || scans.length === 0) {
            await ctx.reply('📚 <b>Search Ledger Empty</b>\nNo queries found in your operational log file.', { parse_mode: 'HTML' });
            return;
        }
        let historyMsg = `📚 <b>Your Search History (Last 10 Scans)</b>\n\n`;
        scans.forEach((scan, index) => {
            const time = new Date(scan.created_at).toLocaleTimeString();
            const preview = scan.result_summary?.preview || 'N/A';
            historyMsg += `${index + 1}. <b>[${time}]</b> [${escapeHTML(scan.module)}] ➔ ${escapeHTML(scan.action)}\n   Target: <code>${escapeHTML(preview)}</code> | Cost: ${scan.cost}c | Status: <b>${escapeHTML(scan.status)}</b>\n\n`;
        });
        await ctx.reply(historyMsg, { parse_mode: 'HTML' });
    }
    catch (err) {
        console.error('[BOT_HISTORY_FAULT]', err.message);
        await ctx.reply('❌ Failed to fetch your history ledger.', { parse_mode: 'HTML' });
    }
}
/**
 * Handles `/help` command
 */
export async function handleHelpCommand(ctx) {
    await ctx.reply(`🛡️ <b>Cyber Chitragupta Command Uplink Guide</b>\n\n` +
        `This Telegram client acts as a secondary secure interface to the central intelligence database.\n\n` +
        `<b>Available Commands:</b>\n` +
        `• /start - Wake up the console and view main menu\n` +
        `• /profile - Output your designation and balance stats\n` +
        `• /wallet - View current credits ledger status\n` +
        `• /history - Retrieve your last 10 search queries\n` +
        `• /help - Display this documentation\n\n` +
        `<b>Operational Workflow:</b>\n` +
        `1. Select a main module (e.g. 📱 Phone) from the inline keyboard.\n` +
        `2. Select a target submodule scan.\n` +
        `3. When prompted, type the search input (e.g. phone number or email).\n` +
        `4. The engine executes, checks access, charges credits, and formats findings.\n\n` +
        `<i>Operational Security Warning: All queries are cryptographically logged in the audit database. Sharing accounts is strictly forbidden.</i>`, { parse_mode: 'HTML' });
}
