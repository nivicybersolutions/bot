import { Markup } from 'telegraf';
import { supabase } from '../database/supabase.js';
/**
 * Maps database icon names or module IDs to standard operational emojis
 */
function getModuleEmoji(moduleId) {
    const id = moduleId.toLowerCase().trim();
    if (id.includes('phone'))
        return '📱';
    if (id.includes('socials'))
        return '🌐';
    if (id.includes('vehicle'))
        return '🚗';
    if (id.includes('corporate'))
        return '🏢';
    if (id.includes('intel'))
        return '🛡️';
    if (id.includes('standalone'))
        return '🧰';
    return '⚙️';
}
/**
 * Generates the Main Dynamic Keyboard Menu based on the user's RBAC profile
 */
export async function generateMainMenu(profile) {
    // Query all active modules ordered by sort_order
    const { data: dbModules, error } = await supabase
        .from('modules')
        .select('*')
        .order('sort_order', { ascending: true });
    if (error) {
        console.error('[KEYBOARD_ERROR] Failed to fetch modules:', error.message);
        return null;
    }
    // Filter modules based on user access level
    const allowedModules = (dbModules || []).filter((m) => {
        if (profile.is_admin || profile.role?.toLowerCase() === 'admin')
            return true;
        return profile.level >= m.min_level;
    });
    const buttons = [];
    // Add allowed module buttons in a 2-column grid layout
    for (let i = 0; i < allowedModules.length; i += 2) {
        const row = [];
        const mod1 = allowedModules[i];
        row.push(Markup.button.callback(`${getModuleEmoji(mod1.id)} ${mod1.label}`, `mod_${mod1.id}`));
        if (i + 1 < allowedModules.length) {
            const mod2 = allowedModules[i + 1];
            row.push(Markup.button.callback(`${getModuleEmoji(mod2.id)} ${mod2.label}`, `mod_${mod2.id}`));
        }
        buttons.push(row);
    }
    // Add profile, wallet, and history operational buttons
    buttons.push([
        Markup.button.callback('👤 Profile', 'menu_profile'),
        Markup.button.callback('💳 Wallet', 'menu_wallet')
    ]);
    buttons.push([
        Markup.button.callback('📚 Search History', 'menu_history')
    ]);
    // Show Admin Panel option only if the user is verified admin
    if (profile.is_admin || profile.role?.toLowerCase() === 'admin') {
        buttons.push([Markup.button.callback('⚙️ Admin Panel', 'menu_admin')]);
    }
    return Markup.inlineKeyboard(buttons);
}
/**
 * Generates the Submodules inline keyboard for a specific module
 */
export async function generateSubModulesMenu(moduleId) {
    // Query sub_modules matching the module_id
    const { data: dbSubModules, error } = await supabase
        .from('sub_modules')
        .select('*')
        .eq('module_id', moduleId)
        .order('sort_order', { ascending: true });
    if (error) {
        console.error('[KEYBOARD_ERROR] Failed to fetch submodules:', error.message);
        return null;
    }
    const buttons = (dbSubModules || []).map((sm) => {
        return [Markup.button.callback(`🔍 ${sm.name} (${sm.cost}c)`, `sub_${sm.id}`)];
    });
    // Add Back button to return to Main Menu
    buttons.push([Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]);
    return Markup.inlineKeyboard(buttons);
}
/**
 * Generates the Admin Panel Menu keyboard
 */
export function generateAdminMenu() {
    return Markup.inlineKeyboard([
        [Markup.button.callback('👤 View Pending Rebinds', 'admin_list_rebinds')],
        [Markup.button.callback('🔓 List Linked Users', 'admin_list_linked')],
        [Markup.button.callback('⬅️ Back to Main Menu', 'menu_main')]
    ]);
}
