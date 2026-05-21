import { supabase } from '../database/supabase.js';
import { BotContext, Profile } from '../types/index.js';
import { generateMainMenu } from '../menus/keyboards.js';
import { formatUserProfile } from '../formatters/response.js';

/**
 * Handles `/start` command (and deep-linked secure pairing)
 */
export async function handleStartCommand(ctx: BotContext) {
  if (!ctx.from) return;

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
        await ctx.reply(
          `❌ *Uplink Authorization Failed*\n\n` +
          `The pairing token is invalid, already used, or expired.\n\n` +
          `Please log in to the CYBER CHITRAGUPTA web terminal and generate a new pairing link.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      // Check if target profile is already linked
      const { data: targetProfile, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', pairToken.user_id)
        .maybeSingle();

      if (profileErr || !targetProfile) {
        await ctx.reply(`❌ *Operational Fault:* Target profile not found.`, { parse_mode: 'Markdown' });
        return;
      }

      if (targetProfile.telegram_id) {
        await ctx.reply(
          `❌ *Uplink Authorization Blocked*\n\n` +
          `This intelligence profile is already linked to a Telegram ID.\n` +
          `Preventing re-linking. Please contact the administrator.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      // Check if this Telegram ID is already linked to another profile
      const { data: existingTelegramProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('telegram_id', telegramId)
        .maybeSingle();

      if (existingTelegramProfile) {
        await ctx.reply(
          `❌ *Uplink Authorization Blocked*\n\n` +
          `Your Telegram account is already linked to another profile.\n` +
          `Preventing multiple accounts binding. Contact administrator.`,
          { parse_mode: 'Markdown' }
        );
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
        await ctx.reply(`❌ *System Fault:* Failed to record link. Please try again.`, { parse_mode: 'Markdown' });
        return;
      }

      // Mark pairing token as used
      await supabase
        .from('telegram_pairing_tokens')
        .update({ used: true })
        .eq('id', pairToken.id);

      // Log security event or notify admins
      console.log(`[BOT_LINK_SUCCESS] Linked Telegram user ${telegramId} (@${telegramUsername || 'unknown'}) to profile ${targetProfile.id}`);

      await ctx.reply(
        `🟢 *Uplink Established Successfully!*\n\n` +
        `Welcome Agent, *${targetProfile.full_name}*.\n` +
        `Your Telegram account is permanently bound to CYBER CHITRAGUPTA.\n` +
        `Level: *L${targetProfile.level}* | Credits: *${targetProfile.credits}*\n\n` +
        `Select an option from the menu console below to begin.`,
        { parse_mode: 'Markdown' }
      );

      // Attach updated profile to context and display menu
      const { data: updatedProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', targetProfile.id)
        .single();
        
      if (updatedProfile) {
        ctx.profile = updatedProfile as Profile;
        const keyboard = await generateMainMenu(ctx.profile);
        if (keyboard) {
          await ctx.reply('🌐 *Operational Command Console*', keyboard);
        }
      }
      return;
    } catch (err: any) {
      console.error('[BOT_START_PAIRING_FAULT]', err.message);
      await ctx.reply(`❌ *Internal authorization path error.*`, { parse_mode: 'Markdown' });
      return;
    }
  }

  // 2. Normal Welcome Flow
  if (ctx.profile) {
    const keyboard = await generateMainMenu(ctx.profile);
    if (keyboard) {
      await ctx.reply(
        `🌐 *Cyber Chitragupta Secure Access Console*\n\n` +
        `Uplink Status: *ACTIVE*\n` +
        `Agent Identity: *${ctx.profile.full_name}*\n` +
        `Role Class: *${ctx.profile.role.toUpperCase()}*\n\n` +
        `Use the command keyboard to query the dynamic intelligence nodes.`,
        { parse_mode: 'Markdown' }
      );
      await ctx.reply('🌐 *Operational Command Console*', keyboard);
    }
  }
}

/**
 * Handles `/profile` command
 */
export async function handleProfileCommand(ctx: BotContext) {
  if (!ctx.profile) return;
  const profileMsg = formatUserProfile(ctx.profile);
  await ctx.reply(profileMsg, { parse_mode: 'Markdown' });
}

/**
 * Handles `/wallet` command
 */
export async function handleWalletCommand(ctx: BotContext) {
  if (!ctx.profile) return;
  await ctx.reply(
    `💳 *Cyber Chitragupta Wallet Ledger*\n\n` +
    `*Account Name:* ${ctx.profile.full_name}\n` +
    `*Available Credits:* \`${ctx.profile.credits}\` Credits\n` +
    `*Daily Limit:* 300 Credits\n` +
    `*Type:* Operational Balance\n\n` +
    `_Note: Credits are deducted automatically after successful OSINT hits. Failure scans incur no cost._`,
    { parse_mode: 'Markdown' }
  );
}

/**
 * Handles `/history` command (Fetches last 10 successful scans)
 */
export async function handleHistoryCommand(ctx: BotContext) {
  if (!ctx.profile) return;

  try {
    const { data: scans, error } = await supabase
      .from('search_history')
      .select('*')
      .eq('user_id', ctx.profile.id)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;

    if (!scans || scans.length === 0) {
      await ctx.reply('📚 *Search Ledger Empty*\nNo queries found in your operational log file.', { parse_mode: 'Markdown' });
      return;
    }

    let historyMsg = `📚 *Your Search History (Last 10 Scans)*\n\n`;
    scans.forEach((scan, index) => {
      const time = new Date(scan.created_at).toLocaleTimeString();
      const preview = scan.result_summary?.preview || 'N/A';
      historyMsg += `${index + 1}. *[${time}]* [${scan.module}] ➔ ${scan.action}\n   Target: \`${preview}\` | Cost: ${scan.cost}c | Status: *${scan.status}*\n\n`;
    });

    await ctx.reply(historyMsg, { parse_mode: 'Markdown' });
  } catch (err: any) {
    console.error('[BOT_HISTORY_FAULT]', err.message);
    await ctx.reply('❌ Failed to fetch your history ledger.', { parse_mode: 'Markdown' });
  }
}

/**
 * Handles `/help` command
 */
export async function handleHelpCommand(ctx: BotContext) {
  await ctx.reply(
    `🛡️ *Cyber Chitragupta Command Uplink Guide*\n\n` +
    `This Telegram client acts as a secondary secure interface to the central intelligence database.\n\n` +
    `*Available Commands:*\n` +
    `• /start - Wake up the console and view main menu\n` +
    `• /profile - Output your designation and balance stats\n` +
    `• /wallet - View current credits ledger status\n` +
    `• /history - Retrieve your last 10 search queries\n` +
    `• /help - Display this documentation\n\n` +
    `*Operational Workflow:*\n` +
    `1. Select a main module (e.g. 📱 Phone) from the inline keyboard.\n` +
    `2. Select a target submodule scan.\n` +
    `3. When prompted, type the search input (e.g. phone number or email).\n` +
    `4. The engine executes, checks access, charges credits, and formats findings.\n\n` +
    `_Operational Security Warning: All queries are cryptographically logged in the audit database. Sharing accounts is strictly forbidden._`,
    { parse_mode: 'Markdown' }
  );
}
