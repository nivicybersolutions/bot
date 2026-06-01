import { Markup } from 'telegraf';
import { supabase } from '../database/supabase.js';
import { generateMainMenu, generateSubModulesMenu, generateAdminMenu } from '../menus/keyboards.js';
import { formatUserProfile, escapeHTML } from '../formatters/response.js';
import { checkAccess } from '../middlewares/rbac.js';
/**
 * Registers all callback query action handlers for the Telegraf bot.
 */
export function registerActionHandlers(bot) {
    // 1. Back to Main Menu
    bot.action('menu_main', async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile)
                return;
            // Reset search session state
            if (ctx.session) {
                ctx.session.currentModuleId = null;
                ctx.session.currentSubModuleId = null;
                ctx.session.searchState = 'idle';
            }
            const keyboard = await generateMainMenu(ctx.profile);
            if (!keyboard)
                return;
            await ctx.editMessageText(`🌐 <b>Cyber Chitragupta Secure Access Console</b>\n\n` +
                `Uplink Status: <b>ACTIVE</b>\n` +
                `Agent Identity: <b>${escapeHTML(ctx.profile.full_name)}</b>\n` +
                `Role Class: <b>${escapeHTML(ctx.profile.role.toUpperCase())}</b>\n\n` +
                `Use the command keyboard to query the dynamic intelligence nodes.`, { parse_mode: 'HTML', reply_markup: keyboard.reply_markup });
        }
        catch (err) {
            console.error('[ACTION_MENU_MAIN_FAULT]', err.message);
        }
    });
    // 2. Profile Action
    bot.action('menu_profile', async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile)
                return;
            const profileMsg = formatUserProfile(ctx.profile);
            await ctx.editMessageText(profileMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard([
                    [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
                ]).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_PROFILE_FAULT]', err.message);
        }
    });
    // 3. Wallet Action
    bot.action('menu_wallet', async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile)
                return;
            const walletMsg = `💳 <b>Cyber Chitragupta Wallet Ledger</b>\n\n` +
                `<b>Account Name:</b> ${escapeHTML(ctx.profile.full_name)}\n` +
                `<b>Available Credits:</b> <code>${ctx.profile.credits}</code> Credits\n` +
                `<b>Daily Limit:</b> 300 Credits\n` +
                `<b>Type:</b> Operational Balance\n\n` +
                `<i>Note: Credits are deducted automatically after successful OSINT hits. Failure scans incur no cost.</i>`;
            await ctx.editMessageText(walletMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard([
                    [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
                ]).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_WALLET_FAULT]', err.message);
        }
    });
    // 4. Paginated History Action
    bot.action(/^(menu_history|hist_prev|hist_next)$/, async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile || !ctx.session)
                return;
            const action = ctx.match[0];
            if (action === 'menu_history') {
                ctx.session.historyPage = 1;
            }
            else if (action === 'hist_prev') {
                ctx.session.historyPage = Math.max(1, ctx.session.historyPage - 1);
            }
            else if (action === 'hist_next') {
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
            if (error)
                throw error;
            if (!scans || scans.length === 0) {
                if (ctx.session.historyPage > 1) {
                    ctx.session.historyPage -= 1; // Revert page update
                    return;
                }
                await ctx.editMessageText('📚 <b>Search Ledger Empty</b>\nNo queries found in your operational log file.', {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
                    ]).reply_markup
                });
                return;
            }
            let historyMsg = `📚 <b>Your Search History (Page ${ctx.session.historyPage})</b>\n\n`;
            scans.forEach((scan, index) => {
                const time = new Date(scan.created_at).toLocaleTimeString();
                const preview = scan.result_summary?.preview || 'N/A';
                historyMsg += `${offset + index + 1}. <b>[${time}]</b> [${escapeHTML(scan.module)}] ➔ ${escapeHTML(scan.action)}\n   Target: <code>${escapeHTML(preview)}</code> | Cost: ${scan.cost}c | Status: <b>${escapeHTML(scan.status)}</b>\n\n`;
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
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard(keyboardRows).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_HISTORY_FAULT]', err.message);
        }
    });
    // 5. Module Selection Action (Lists submodules)
    bot.action(/^mod_(.+)$/, async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile)
                return;
            const moduleId = ctx.match[1];
            // RBAC validation
            const hasAccess = await checkAccess(ctx, moduleId);
            if (!hasAccess) {
                await ctx.editMessageText(`❌ <b>Access Denied: Clearance Level Insufficient</b>\n\n` +
                    `Your profile clearance level (L${ctx.profile.level}) is insufficient to query this module.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
                    ]).reply_markup
                });
                return;
            }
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
            await ctx.editMessageText(`🛰️ <b>${escapeHTML(moduleName)} Intelligence Sub-modules</b>\n\n` +
                `Clearance: <b>L${ctx.profile.level} APPROVED</b>\n` +
                `Please select the target intelligence query vector below:`, { parse_mode: 'HTML', reply_markup: keyboard.reply_markup });
        }
        catch (err) {
            console.error('[ACTION_MODULE_SELECT_FAULT]', err.message);
        }
    });
    // 6. Submodule Selection Action (Prompts user for text input)
    bot.action(/^sub_(.+)$/, async (ctx) => {
        try {
            await ctx.answerCbQuery().catch(() => { });
            if (!ctx.profile)
                return;
            const subModuleId = ctx.match[1];
            // Fetch Submodule details
            const { data: subModule, error } = await supabase
                .from('sub_modules')
                .select('*')
                .eq('id', subModuleId)
                .maybeSingle();
            if (error || !subModule) {
                await ctx.editMessageText(`❌ <b>Operational Fault</b>\n\n` +
                    `Intelligence sub-module configuration offline.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
                    ]).reply_markup
                });
                return;
            }
            // Check balance
            if (ctx.profile.credits < subModule.cost) {
                await ctx.editMessageText(`❌ <b>Uplink Request Aborted: Insufficient Credits</b>\n\n` +
                    `This scan requires <b>${subModule.cost}</b> credits, but you only have <b>${ctx.profile.credits}</b> credits remaining in your ledger.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back', `mod_${subModule.module_id}`)]
                    ]).reply_markup
                });
                return;
            }
            if (ctx.session) {
                ctx.session.currentSubModuleId = subModuleId;
                ctx.session.searchState = 'awaiting_input';
            }
            const inputInstruction = subModule.input_explanation
                ? `ℹ️ ${subModule.input_explanation}`
                : `Enter a ${subModule.input_type || 'search term'} to query the intelligence network.`;
            await ctx.editMessageText(`🔍 <b>Selected Vector:</b> ${escapeHTML(subModule.name)}\n` +
                `💳 <b>Execution Cost:</b> <code>${subModule.cost}</code> Credits\n\n` +
                `📥 <b>Enter your target:</b>\n` +
                `${escapeHTML(inputInstruction)}\n\n` +
                `<i>Send the search query directly as a text message. All scans are cryptographically logged.</i>`, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard([
                    [Markup.button.callback('❌ Cancel Search', `mod_${subModule.module_id}`)]
                ]).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_SUBMODULE_SELECT_FAULT]', err.message);
        }
    });
    // 7. Admin Panel Entrypoint
    bot.action('menu_admin', async (ctx) => {
        try {
            if (!ctx.profile)
                return;
            const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
            if (!isAdmin) {
                await ctx.answerCbQuery('❌ Security Fault: Admin clearance required.', { show_alert: true });
                return;
            }
            await ctx.answerCbQuery().catch(() => { });
            await ctx.editMessageText(`⚙️ <b>CYBER CHITRAGUPTA ADMIN PANEL</b>\n\n` +
                `Access Node: <b>AUTHORIZED</b>\n` +
                `Admin Identity: <b>${escapeHTML(ctx.profile.full_name)}</b>\n\n` +
                `Manage linked devices, Telegram binds, and operational security states.`, { parse_mode: 'HTML', reply_markup: generateAdminMenu().reply_markup });
        }
        catch (err) {
            console.error('[ACTION_ADMIN_MENU_FAULT]', err.message);
        }
    });
    // 8. Admin List Linked Users Action
    bot.action('admin_list_linked', async (ctx) => {
        try {
            if (!ctx.profile)
                return;
            const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
            if (!isAdmin) {
                await ctx.answerCbQuery('❌ Admin authorization check failed.', { show_alert: true });
                return;
            }
            await ctx.answerCbQuery().catch(() => { });
            const { data: users, error } = await supabase
                .from('profiles')
                .select('id, full_name, role, level, telegram_username, telegram_id')
                .eq('telegram_verified', true)
                .not('telegram_id', 'is', null)
                .order('full_name', { ascending: true })
                .limit(10);
            if (error)
                throw error;
            if (!users || users.length === 0) {
                await ctx.editMessageText(`🔓 <b>Linked Users Directory</b>\n\n` +
                    `No active Telegram bounds registered in the system.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
                    ]).reply_markup
                });
                return;
            }
            let userListMsg = `🔓 <b>Linked Users Directory (Active Bounds)</b>\n\n`;
            const buttons = [];
            users.forEach((u, i) => {
                const usernameStr = u.telegram_username ? `@${escapeHTML(u.telegram_username)}` : 'N/A';
                userListMsg += `${i + 1}. <b>${escapeHTML(u.full_name)}</b> (L${u.level})\n   Username: ${usernameStr} | ID: <code>${u.telegram_id}</code>\n\n`;
                buttons.push([Markup.button.callback(`🔌 Unlink ${u.full_name.substring(0, 15)}`, `unlink_${u.id}`)]);
            });
            buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);
            await ctx.editMessageText(userListMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard(buttons).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_ADMIN_LIST_LINKED_FAULT]', err.message);
        }
    });
    // 9. Admin View Pending Rebinds (Unverified bounds or requested rebinds)
    bot.action('admin_list_rebinds', async (ctx) => {
        try {
            if (!ctx.profile)
                return;
            const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
            if (!isAdmin) {
                await ctx.answerCbQuery('❌ Admin authorization check failed.', { show_alert: true });
                return;
            }
            await ctx.answerCbQuery().catch(() => { });
            // Query profiles where telegram_id is set but verified is false
            const { data: pendingUsers, error } = await supabase
                .from('profiles')
                .select('id, full_name, telegram_username, telegram_id')
                .not('telegram_id', 'is', null)
                .eq('telegram_verified', false)
                .limit(10);
            if (error)
                throw error;
            if (!pendingUsers || pendingUsers.length === 0) {
                await ctx.editMessageText(`👤 <b>Pending Rebinding/Uplink Requests</b>\n\n` +
                    `No pending bindings found in the operational queue.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
                    ]).reply_markup
                });
                return;
            }
            let pendingMsg = `👤 <b>Pending Rebinding/Uplink Requests</b>\n\n`;
            const buttons = [];
            pendingUsers.forEach((u, i) => {
                const usernameStr = u.telegram_username ? `@${escapeHTML(u.telegram_username)}` : 'N/A';
                pendingMsg += `${i + 1}. <b>${escapeHTML(u.full_name)}</b>\n   TG User: ${usernameStr} | ID: <code>${u.telegram_id}</code>\n\n`;
                buttons.push([
                    Markup.button.callback(`✅ Approve Link: ${u.full_name.substring(0, 10)}`, `approve_${u.id}`),
                    Markup.button.callback(`❌ Reject`, `unlink_${u.id}`)
                ]);
            });
            buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);
            await ctx.editMessageText(pendingMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard(buttons).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_ADMIN_LIST_REBINDS_FAULT]', err.message);
        }
    });
    // 10. Dynamic Unlink Handler
    bot.action(/^unlink_(.+)$/, async (ctx) => {
        try {
            if (!ctx.profile)
                return;
            const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
            if (!isAdmin) {
                await ctx.answerCbQuery('❌ Security clearance required.', { show_alert: true });
                return;
            }
            const targetUserId = ctx.match[1];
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
            if (error)
                throw error;
            await ctx.answerCbQuery(`🔌 ${name} unlinked successfully!`, { show_alert: true });
            // Auto-refresh the previous linked menu list
            const { data: remainingUsers } = await supabase
                .from('profiles')
                .select('id, full_name, role, level, telegram_username, telegram_id')
                .eq('telegram_verified', true)
                .not('telegram_id', 'is', null)
                .limit(10);
            if (!remainingUsers || remainingUsers.length === 0) {
                await ctx.editMessageText(`🔓 <b>Linked Users Directory</b>\n\n` +
                    `No active Telegram bounds registered in the system.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
                    ]).reply_markup
                });
                return;
            }
            let userListMsg = `🔓 <b>Linked Users Directory (Active Bounds)</b>\n\n`;
            const buttons = [];
            remainingUsers.forEach((u, i) => {
                const usernameStr = u.telegram_username ? `@${escapeHTML(u.telegram_username)}` : 'N/A';
                userListMsg += `${i + 1}. <b>${escapeHTML(u.full_name)}</b> (L${u.level})\n   Username: ${usernameStr} | ID: <code>${u.telegram_id}</code>\n\n`;
                buttons.push([Markup.button.callback(`🔌 Unlink ${u.full_name.substring(0, 15)}`, `unlink_${u.id}`)]);
            });
            buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);
            await ctx.editMessageText(userListMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard(buttons).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_UNLINK_FAULT]', err.message);
        }
    });
    // 11. Dynamic Approve Link Handler
    bot.action(/^approve_(.+)$/, async (ctx) => {
        try {
            if (!ctx.profile)
                return;
            const isAdmin = ctx.profile.is_admin || ctx.profile.role?.toLowerCase() === 'admin';
            if (!isAdmin) {
                await ctx.answerCbQuery('❌ Security clearance required.', { show_alert: true });
                return;
            }
            const targetUserId = ctx.match[1];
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
            if (error)
                throw error;
            await ctx.answerCbQuery(`✅ Binding approved for ${name}!`, { show_alert: true });
            // Auto-refresh pending queue list
            const { data: remainingPending } = await supabase
                .from('profiles')
                .select('id, full_name, telegram_username, telegram_id')
                .not('telegram_id', 'is', null)
                .eq('telegram_verified', false)
                .limit(10);
            if (!remainingPending || remainingPending.length === 0) {
                await ctx.editMessageText(`👤 <b>Pending Rebinding/Uplink Requests</b>\n\n` +
                    `No pending bindings found in the operational queue.`, {
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]
                    ]).reply_markup
                });
                return;
            }
            let pendingMsg = `👤 <b>Pending Rebinding/Uplink Requests</b>\n\n`;
            const buttons = [];
            remainingPending.forEach((u, i) => {
                const usernameStr = u.telegram_username ? `@${escapeHTML(u.telegram_username)}` : 'N/A';
                pendingMsg += `${i + 1}. <b>${escapeHTML(u.full_name)}</b>\n   TG User: ${usernameStr} | ID: <code>${u.telegram_id}</code>\n\n`;
                buttons.push([
                    Markup.button.callback(`✅ Approve Link: ${u.full_name.substring(0, 10)}`, `approve_${u.id}`),
                    Markup.button.callback(`❌ Reject`, `unlink_${u.id}`)
                ]);
            });
            buttons.push([Markup.button.callback('⬅️ Back to Admin Panel', 'menu_admin')]);
            await ctx.editMessageText(pendingMsg, {
                parse_mode: 'HTML',
                reply_markup: Markup.inlineKeyboard(buttons).reply_markup
            });
        }
        catch (err) {
            console.error('[ACTION_APPROVE_FAULT]', err.message);
        }
    });
}
