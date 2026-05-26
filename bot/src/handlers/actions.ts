import { Markup } from 'telegraf';
import { supabase } from '../database/supabase.js';
import { BotContext, Profile, SubModule } from '../types/index.js';
import { generateMainMenu, generateSubModulesMenu, generateAdminMenu } from '../menus/keyboards.js';
import { formatUserProfile } from '../formatters/response.js';
import { checkAccess } from '../middlewares/rbac.js';

/**
 * Registers all callback query action handlers for the Telegraf bot.
 */
export function registerActionHandlers(bot: any) {
  // 1. Back to Main Menu
  bot.action('menu_main', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      
      // Reset search session state
      if (ctx.session) {
        ctx.session.currentModuleId = null;
        ctx.session.currentSubModuleId = null;
        ctx.session.searchState = 'idle';
      }

      const keyboard = await generateMainMenu(ctx.profile);
      if (!keyboard) {
        await ctx.answerCbQuery('❌ Failed to construct main command console.');
        return;
      }

      await ctx.editMessageText(
        `🌐 *Cyber Chitragupta Secure Access Console*\n\n` +
        `Uplink Status: *ACTIVE*\n` +
        `Agent Identity: *${ctx.profile.full_name}*\n` +
        `Role Class: *${ctx.profile.role.toUpperCase()}*\n\n` +
        `Use the command keyboard to query the dynamic intelligence nodes.`,
        { parse_mode: 'Markdown', reply_markup: keyboard.reply_markup }
      );
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_MENU_MAIN_FAULT]', err.message);
      await ctx.answerCbQuery('❌ UI transition failed.');
    }
  });

  // 2. Profile Action
  bot.action('menu_profile', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const profileMsg = formatUserProfile(ctx.profile);
      await ctx.editMessageText(profileMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard([
          [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
        ]).reply_markup
      });
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_PROFILE_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to render profile.');
    }
  });

  // 3. Wallet Action
  bot.action('menu_wallet', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const walletMsg = 
        `💳 *Cyber Chitragupta Wallet Ledger*\n\n` +
        `*Account Name:* ${ctx.profile.full_name}\n` +
        `*Available Credits:* \`${ctx.profile.credits}\` Credits\n` +
        `*Daily Limit:* 300 Credits\n` +
        `*Type:* Operational Balance\n\n` +
        `_Note: Credits are deducted automatically after successful OSINT hits. Failure scans incur no cost._`;

      await ctx.editMessageText(walletMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard([
          [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
        ]).reply_markup
      });
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_WALLET_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to render ledger.');
    }
  });

  // 4. Paginated History Action
  bot.action(/^(menu_history|hist_prev|hist_next)$/, async (ctx: BotContext) => {
    try {
      if (!ctx.profile || !ctx.session) return;

      const action = (ctx as any).match[0];
      if (action === 'menu_history') {
        ctx.session.historyPage = 1;
      } else if (action === 'hist_prev') {
        ctx.session.historyPage = Math.max(1, ctx.session.historyPage - 1);
      } else if (action === 'hist_next') {
        ctx.session.historyPage += 1;
      }

      const limit = 5;
      const offset = (ctx.session.historyPage - 1) * limit;

      const { data: scans, error } = await supabase
        .from('search_history')
        .select('*')
        .eq('user_id', ctx.profile.id)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit);

      if (error) throw error;

      if (!scans || scans.length === 0) {
        if (ctx.session.historyPage > 1) {
          ctx.session.historyPage -= 1; // Revert page update
          await ctx.answerCbQuery('⚠️ No more search history records.');
          return;
        }
        await ctx.editMessageText(
          '📚 *Search Ledger Empty*\nNo queries found in your operational log file.',
          {
            parse_mode: 'Markdown',
            reply_markup: Markup.inlineKeyboard([
              [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
            ]).reply_markup
          }
        );
        await ctx.answerCbQuery();
        return;
      }

      let historyMsg = `📚 *Your Search History (Page ${ctx.session.historyPage})*\n\n`;
      scans.forEach((scan, index) => {
        const time = new Date(scan.created_at).toLocaleTimeString();
        const preview = scan.result_summary?.preview || 'N/A';
        historyMsg += `${offset + index + 1}. *[${time}]* [${scan.module}] ➔ ${scan.action}\n   Target: \`${preview}\` | Cost: ${scan.cost}c | Status: *${scan.status}*\n\n`;
      });

      const navButtons = [];
      if (ctx.session.historyPage > 1) {
        navButtons.push(Markup.button.callback('⬅️ Prev', 'hist_prev'));
      }
      // If we fetched the limit, assume there is a next page
      if (scans.length === limit) {
        navButtons.push(Markup.button.callback('Next ➡️', 'hist_next'));
      }

      const keyboardRows = [];
      if (navButtons.length > 0) {
        keyboardRows.push(navButtons);
      }
      keyboardRows.push([Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]);

      await ctx.editMessageText(historyMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard(keyboardRows).reply_markup
      });
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_HISTORY_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to fetch history page.');
    }
  });

  // 5. Module Selection Action (Lists submodules)
  bot.action(/^mod_(.+)$/, async (ctx: BotContext) => {
    try {
      if (!ctx.profile) {
        // Always answer to prevent Telegram from showing the button as stuck
        await ctx.answerCbQuery();
        return;
      }
      const moduleId = (ctx as any).match[1];

      // RBAC validation — answer with alert if denied (must be first answerCbQuery call)
      const hasAccess = await checkAccess(ctx, moduleId);
      if (!hasAccess) {
        await ctx.answerCbQuery('❌ Access Denied: Security Clearance Level Insufficient.', { show_alert: true });
        return;
      }

      // FIX 1: Answer the callback query immediately after access is confirmed.
      // This dismisses the button loading spinner in one tap instead of two.
      await ctx.answerCbQuery();

      // Fetch Module details for UX display
      const { data: moduleRow } = await supabase
        .from('modules')
        .select('label')
        .eq('id', moduleId)
        .maybeSingle();

      const moduleName = moduleRow?.label || 'Intelligence';

      if (ctx.session) {
        ctx.session.currentModuleId = moduleId;
        ctx.session.currentSubModuleId = null;
        ctx.session.searchState = 'idle';
      }

      const keyboard = await generateSubModulesMenu(moduleId);
      if (!keyboard) {
        await ctx.reply('❌ Failed to load submodules.');
        return;
      }

      await ctx.editMessageText(
        `🛰️ *${moduleName} Intelligence Sub-modules*\n\n` +
        `Clearance: *L${ctx.profile.level} APPROVED*\n` +
        `Please select the target intelligence query vector below:`,
        { parse_mode: 'Markdown', reply_markup: keyboard.reply_markup }
      );
    } catch (err: any) {
      console.error('[ACTION_MODULE_SELECT_FAULT]', err.message);
      // Wrap in try/catch — if we already answered above, this will silently fail (correct)
      try { await ctx.answerCbQuery('❌ Transition to submodule console failed.'); } catch {}
    }
  });

  // 6. Submodule Selection Action (Prompts user for text input)
  bot.action(/^sub_(.+)$/, async (ctx: BotContext) => {
    try {
      if (!ctx.profile) {
        // Always answer to prevent Telegram from showing the button as stuck
        await ctx.answerCbQuery();
        return;
      }
      const subModuleId = (ctx as any).match[1];

      // Fetch Submodule details
      const { data: subModule, error } = await supabase
        .from('sub_modules')
        .select('*')
        .eq('id', subModuleId)
        .maybeSingle();

      if (error || !subModule) {
        await ctx.answerCbQuery('❌ Intelligence sub-module configuration offline.');
        return;
      }

      // Check balance — show_alert keeps this as a popup overlay (must be first answerCbQuery call)
      if (ctx.profile.credits < subModule.cost) {
        await ctx.answerCbQuery(`❌ Insufficient credits! This scan requires ${subModule.cost}c (You have ${ctx.profile.credits}c).`, { show_alert: true });
        return;
      }

      // FIX 1: Answer the callback query immediately after balance is confirmed.
      // This dismisses the button loading spinner in one tap instead of two.
      await ctx.answerCbQuery();

      if (ctx.session) {
        ctx.session.currentSubModuleId = subModuleId;
        ctx.session.searchState = 'awaiting_input';
      }

      // FIX 2: Use input_explanation from the database as the instruction text.
      // Falls back to a generic message if the field is empty or null.
      const inputInstruction = subModule.input_explanation
        ? `ℹ️ ${subModule.input_explanation}`
        : `Enter a ${subModule.input_type || 'search term'} to query the intelligence network.`;

      await ctx.editMessageText(
        `🔍 *Selected Vector:* ${subModule.name}\n` +
        `💳 *Execution Cost:* \`${subModule.cost}\` Credits\n\n` +
        `📥 *Enter your target:*\n` +
        `${inputInstruction}\n\n` +
        `_Send the search query directly as a text message. All scans are cryptographically logged._`,
        {
          parse_mode: 'Markdown',
          reply_markup: Markup.inlineKeyboard([
            [Markup.button.callback('❌ Cancel Search', `mod_${subModule.module_id}`)]
          ]).reply_markup
        }
      );
    } catch (err: any) {
      console.error('[ACTION_SUBMODULE_SELECT_FAULT]', err.message);
      // Wrap in try/catch — if we already answered above, this will silently fail (correct)
      try { await ctx.answerCbQuery('❌ Input hook setup failed.'); } catch {}
    }
  });

  // 7. Admin Panel Entrypoint
  bot.action('menu_admin', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      
      const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
      if (!isAdmin) {
        await ctx.answerCbQuery('❌ Security Fault: Admin clearance required.', { show_alert: true });
        return;
      }

      await ctx.editMessageText(
        `⚙️ *CYBER CHITRAGUPTA ADMIN PANEL*\n\n` +
        `Access Node: *AUTHORIZED*\n` +
        `Admin Identity: *${ctx.profile.full_name}*\n\n` +
        `Manage linked devices, Telegram binds, and operational security states.`,
        { parse_mode: 'Markdown', reply_markup: generateAdminMenu().reply_markup }
      );
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_ADMIN_MENU_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Transition to admin console failed.');
    }
  });

  // 8. Admin List Linked Users Action
  bot.action('admin_list_linked', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
      if (!isAdmin) {
        await ctx.answerCbQuery('❌ Admin authorization check failed.', { show_alert: true });
        return;
      }

      const { data: users, error } = await supabase
        .from('profiles')
        .select('id, full_name, role, level, telegram_username, telegram_id')
        .eq('telegram_verified', true)
        .not('telegram_id', 'is', null)
        .order('full_name', { ascending: true })
        .limit(10);

      if (error) throw error;

      if (!users || users.length === 0) {
        await ctx.editMessageText(
          `🔓 *Linked Users Directory*\n\n` +
          `No active Telegram bounds registered in the system.`,
          {
            parse_mode: 'Markdown',
            reply_markup: Markup.inlineKeyboard([
              [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
            ]).reply_markup
          }
        );
        await ctx.answerCbQuery();
        return;
      }

      let userListMsg = `🔓 *Linked Users Directory (Active Bounds)*\n\n`;
      const buttons = [];
      
      users.forEach((u, i) => {
        const usernameStr = u.telegram_username ? `@${u.telegram_username}` : 'N/A';
        userListMsg += `${i + 1}. *${u.full_name}* (L${u.level})\n   Username: ${usernameStr} | ID: \`${u.telegram_id}\`\n\n`;
        // One unlink button row per user to keep it clean
        buttons.push([Markup.button.callback(`🔌 Unlink ${u.full_name.substring(0, 15)}`, `unlink_${u.id}`)]);
      });

      buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);

      await ctx.editMessageText(userListMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard(buttons).reply_markup
      });
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_ADMIN_LIST_LINKED_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to query active bounds.');
    }
  });

  // 9. Admin View Pending Rebinds (Unverified bounds or requested rebinds)
  bot.action('admin_list_rebinds', async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
      if (!isAdmin) {
        await ctx.answerCbQuery('❌ Admin authorization check failed.', { show_alert: true });
        return;
      }

      // Query profiles where telegram_id is set but verified is false
      const { data: pendingUsers, error } = await supabase
        .from('profiles')
        .select('id, full_name, telegram_username, telegram_id')
        .not('telegram_id', 'is', null)
        .eq('telegram_verified', false)
        .limit(10);

      if (error) throw error;

      if (!pendingUsers || pendingUsers.length === 0) {
        await ctx.editMessageText(
          `👤 *Pending Rebinding/Uplink Requests*\n\n` +
          `No pending bindings found in the operational queue.`,
          {
            parse_mode: 'Markdown',
            reply_markup: Markup.inlineKeyboard([
              [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
            ]).reply_markup
          }
        );
        await ctx.answerCbQuery();
        return;
      }

      let pendingMsg = `👤 *Pending Rebinding/Uplink Requests*\n\n`;
      const buttons = [];

      pendingUsers.forEach((u, i) => {
        const usernameStr = u.telegram_username ? `@${u.telegram_username}` : 'N/A';
        pendingMsg += `${i + 1}. *${u.full_name}*\n   TG User: ${usernameStr} | ID: \`${u.telegram_id}\`\n\n`;
        buttons.push([
          Markup.button.callback(`✅ Approve Link: ${u.full_name.substring(0, 10)}`, `approve_${u.id}`),
          Markup.button.callback(`❌ Reject`, `unlink_${u.id}`)
        ]);
      });

      buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);

      await ctx.editMessageText(pendingMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard(buttons).reply_markup
      });
      await ctx.answerCbQuery();
    } catch (err: any) {
      console.error('[ACTION_ADMIN_LIST_REBINDS_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to query pending rebinds.');
    }
  });

  // 10. Dynamic Unlink Handler
  bot.action(/^unlink_(.+)$/, async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
      if (!isAdmin) {
        await ctx.answerCbQuery('❌ Security clearance required.', { show_alert: true });
        return;
      }

      const targetUserId = (ctx as any).match[1];

      // Fetch user profile first to log name
      const { data: targetUser } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', targetUserId)
        .maybeSingle();

      const name = targetUser?.full_name || 'Unknown User';

      const { error } = await supabase
        .from('profiles')
        .update({
          telegram_id: null,
          telegram_username: null,
          telegram_verified: false,
          telegram_linked_at: null
        })
        .eq('id', targetUserId);

      if (error) throw error;

      await ctx.answerCbQuery(`🔌 ${name} unlinked successfully!`, { show_alert: true });
      
      // Auto-refresh the previous linked menu list
      const { data: remainingUsers } = await supabase
        .from('profiles')
        .select('id, full_name, role, level, telegram_username, telegram_id')
        .eq('telegram_verified', true)
        .not('telegram_id', 'is', null)
        .limit(10);

      if (!remainingUsers || remainingUsers.length === 0) {
        await ctx.editMessageText(
          `🔓 *Linked Users Directory*\n\n` +
          `No active Telegram bounds registered in the system.`,
          {
            parse_mode: 'Markdown',
            reply_markup: Markup.inlineKeyboard([
              [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
            ]).reply_markup
          }
        );
        return;
      }

      let userListMsg = `🔓 *Linked Users Directory (Active Bounds)*\n\n`;
      const buttons = [];
      
      remainingUsers.forEach((u, i) => {
        const usernameStr = u.telegram_username ? `@${u.telegram_username}` : 'N/A';
        userListMsg += `${i + 1}. *${u.full_name}* (L${u.level})\n   Username: ${usernameStr} | ID: \`${u.telegram_id}\`\n\n`;
        buttons.push([Markup.button.callback(`🔌 Unlink ${u.full_name.substring(0, 15)}`, `unlink_${u.id}`)]);
      });

      buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);

      await ctx.editMessageText(userListMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard(buttons).reply_markup
      });
    } catch (err: any) {
      console.error('[ACTION_UNLINK_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to unlink user.');
    }
  });

  // 11. Dynamic Approve Link Handler
  bot.action(/^approve_(.+)$/, async (ctx: BotContext) => {
    try {
      if (!ctx.profile) return;
      const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
      if (!isAdmin) {
        await ctx.answerCbQuery('❌ Security clearance required.', { show_alert: true });
        return;
      }

      const targetUserId = (ctx as any).match[1];

      const { data: targetUser } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', targetUserId)
        .maybeSingle();

      const name = targetUser?.full_name || 'Unknown User';

      const { error } = await supabase
        .from('profiles')
        .update({
          telegram_verified: true,
          telegram_linked_at: new Date().toISOString()
        })
        .eq('id', targetUserId);

      if (error) throw error;

      await ctx.answerCbQuery(`✅ Binding approved for ${name}!`, { show_alert: true });
      
      // Auto-refresh pending queue list
      const { data: remainingPending } = await supabase
        .from('profiles')
        .select('id, full_name, telegram_username, telegram_id')
        .not('telegram_id', 'is', null)
        .eq('telegram_verified', false)
        .limit(10);

      if (!remainingPending || remainingPending.length === 0) {
        await ctx.editMessageText(
          `👤 *Pending Rebinding/Uplink Requests*\n\n` +
          `No pending bindings found in the operational queue.`,
          {
            parse_mode: 'Markdown',
            reply_markup: Markup.inlineKeyboard([
              [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
            ]).reply_markup
          }
        );
        return;
      }

      let pendingMsg = `👤 *Pending Rebinding/Uplink Requests*\n\n`;
      const buttons = [];

      remainingPending.forEach((u, i) => {
        const usernameStr = u.telegram_username ? `@${u.telegram_username}` : 'N/A';
        pendingMsg += `${i + 1}. *${u.full_name}*\n   TG User: ${usernameStr} | ID: \`${u.telegram_id}\`\n\n`;
        buttons.push([
          Markup.button.callback(`✅ Approve Link: ${u.full_name.substring(0, 10)}`, `approve_${u.id}`),
          Markup.button.callback(`❌ Reject`, `unlink_${u.id}`)
        ]);
      });

      buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);

      await ctx.editMessageText(pendingMsg, {
        parse_mode: 'Markdown',
        reply_markup: Markup.inlineKeyboard(buttons).reply_markup
      });
    } catch (err: any) {
      console.error('[ACTION_APPROVE_FAULT]', err.message);
      await ctx.answerCbQuery('❌ Failed to approve user.');
    }
  });
}
