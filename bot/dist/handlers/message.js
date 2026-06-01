import { supabase } from '../database/supabase.js';
import { executeIntelligenceQuery } from '../execution-engine/engine.js';
import { formatIntelligenceResult, escapeHTML } from '../formatters/response.js';
import { generateMainMenu } from '../menus/keyboards.js';
/**
 * Handles incoming text messages for search inputs
 */
export async function handleTextMessage(ctx, next) {
    console.log(`[BOT_DEBUG] handleTextMessage received message: "${ctx.message && 'text' in ctx.message ? ctx.message.text : ''}"`);
    if (!ctx.message || !('text' in ctx.message) || !ctx.session || !ctx.profile || !ctx.chat) {
        console.log(`[BOT_DEBUG] handleTextMessage early return. message=${!!ctx.message}, session=${!!ctx.session}, profile=${!!ctx.profile}, chat=${!!ctx.chat}`);
        return next();
    }
    // Bypass processing if it's a command
    if (ctx.message.text.startsWith('/')) {
        return next();
    }
    // Check if we are waiting for search input
    if (ctx.session.searchState !== 'awaiting_input' || !ctx.session.currentSubModuleId) {
        // If not in search state, prompt them to use the menu console
        const keyboard = await generateMainMenu(ctx.profile);
        await ctx.reply(`⚠️ <b>Unrecognized Command</b>\n\n` +
            `Please select an option from the menu console below to begin a query.`, {
            parse_mode: 'HTML',
            reply_markup: keyboard?.reply_markup
        });
        return;
    }
    const queryInput = ctx.message.text.trim();
    const subModuleId = ctx.session.currentSubModuleId;
    // Reset state immediately to prevent double submissions
    ctx.session.searchState = 'idle';
    ctx.session.currentSubModuleId = null;
    let progressMsg;
    try {
        // 1. Fetch SubModule configuration
        const { data: subModule, error: smErr } = await supabase
            .from('sub_modules')
            .select('*')
            .eq('id', subModuleId)
            .maybeSingle();
        if (smErr || !subModule) {
            await ctx.reply(`❌ <b>Operational Fault:</b> Sub-module configuration offline.`, { parse_mode: 'HTML' });
            return;
        }
        // FIX 3: Sanitize and format the input based on submodule configuration.
        // This fixes phone numbers that contain spaces, dashes, or need a country-code prefix.
        let finalInput = queryInput;
        // Step A — Detect if this is a phone-type input
        const isPhoneInput = subModule.input_type?.toLowerCase().includes('phone') ||
            /^[\d\s\+\-\(\)\.]+$/.test(queryInput.trim());
        if (isPhoneInput) {
            const hasPlus = queryInput.trim().startsWith('+');
            // Strip everything except digits; re-attach leading + if present
            const digitsOnly = queryInput.replace(/\D/g, '');
            finalInput = hasPlus ? `+${digitsOnly}` : digitsOnly;
            console.log(`[INPUT_SANITIZE] Phone — raw: "${queryInput}" → sanitized: "${finalInput}"`);
        }
        // Step B — Apply input_format from the DB if one is configured
        // Example: if input_format = "91{input}" and user typed "9848394603", sends "919848394603"
        const inputFormat = subModule.input_format;
        if (inputFormat && inputFormat.includes('{input}')) {
            // Strip any leading + before embedding into the format template
            const baseInput = finalInput.replace(/^\+/, '');
            const formatted = inputFormat.replace('{input}', baseInput);
            console.log(`[INPUT_FORMAT] Pattern "${inputFormat}" applied: "${finalInput}" → "${formatted}"`);
            finalInput = formatted;
        }
        // Final confirmation log so the exact value sent to the API is always visible
        console.log(`[INPUT_FINAL] Value being sent to API: "${finalInput}"`);
        // 2. Fetch Parent Module name
        const { data: moduleRow, error: modErr } = await supabase
            .from('modules')
            .select('*')
            .eq('id', subModule.module_id)
            .maybeSingle();
        if (modErr || !moduleRow) {
            await ctx.reply(`❌ <b>Operational Fault:</b> Parent module offline.`, { parse_mode: 'HTML' });
            return;
        }
        // 3. Re-verify user balance
        if (ctx.profile.credits < subModule.cost) {
            await ctx.reply(`❌ <b>Uplink Request Aborted</b>\n\n` +
                `Insufficient credits for this intelligence scan.\n` +
                `Required: <code>${subModule.cost}</code> | Available: <code>${ctx.profile.credits}</code>`, { parse_mode: 'HTML' });
            return;
        }
        // 4. Send progress notification
        progressMsg = await ctx.reply(`⚡ <b>Establishing Secure Uplink...</b>\n` +
            `Executing vector: <b>${escapeHTML(subModule.name)}</b>\n` +
            `Target search query: <code>${escapeHTML(finalInput)}</code>`, { parse_mode: 'HTML' });
        // Show native "typing" loader on Telegram client while execution runs
        try {
            await ctx.sendChatAction('typing');
        }
        catch (e) {
            console.warn('[BOT_CHAT_ACTION] Failed to send typing action:', e);
        }
        // 5. Execute intelligence search
        const result = await executeIntelligenceQuery(ctx.profile, moduleRow.label, subModule.name, finalInput);
        if (result.success && result.data) {
            // 6. Format and send findings
            const report = formatIntelligenceResult(subModule.name, result.data, result.creditsCharged, result.latency);
            // In-memory credit deduction sync
            ctx.profile.credits = Math.max(0, ctx.profile.credits - result.creditsCharged);
            // Edit progress message with the final OSINT report
            await ctx.telegram.editMessageText(ctx.chat.id, progressMsg.message_id, undefined, report, { parse_mode: 'HTML' });
        }
        else {
            // 7. Format scan failure
            const errorMsg = `❌ <b>Operational Scan Failure</b>\n\n` +
                `<b>Reason:</b> <i>${escapeHTML(result.error || 'Upstream Server Timeout')}</i>\n` +
                `<b>Latency:</b> ${result.latency}ms\n\n` +
                `No credits were deducted from your wallet ledger.`;
            await ctx.telegram.editMessageText(ctx.chat.id, progressMsg.message_id, undefined, errorMsg, { parse_mode: 'HTML' });
        }
        // Show menu console again for subsequent operations
        const freshProfile = await supabase
            .from('profiles')
            .select('*')
            .eq('id', ctx.profile.id)
            .single();
        if (freshProfile.data) {
            ctx.profile = freshProfile.data;
        }
        const menuKeyboard = await generateMainMenu(ctx.profile);
        if (menuKeyboard) {
            await ctx.reply('🌐 <b>Operational Command Console</b>', {
                parse_mode: 'HTML',
                reply_markup: menuKeyboard.reply_markup
            });
        }
    }
    catch (err) {
        console.error('[MESSAGE_HANDLER_FATAL_ERROR]', err.message);
        if (progressMsg) {
            await ctx.telegram.editMessageText(ctx.chat.id, progressMsg.message_id, undefined, `❌ <b>Internal Engine Pipeline Error:</b> ${escapeHTML(err.message)}`, { parse_mode: 'HTML' });
        }
        else {
            await ctx.reply(`❌ <b>Internal Engine Pipeline Error:</b> ${escapeHTML(err.message)}`, { parse_mode: 'HTML' });
        }
    }
}
