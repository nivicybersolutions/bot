import { BotContext } from '../types/index.js';
import { supabase } from '../database/supabase.js';

/**
 * Checks if the user has access to a specific module based on RBAC rules.
 * Admins bypass all RBAC checks.
 */
export async function checkAccess(ctx: BotContext, moduleId: string): Promise<boolean> {
  const profile = ctx.profile;
  if (!profile) return false;

  // Admin bypass
  if (profile.is_admin || profile.role?.toLowerCase() === 'admin') {
    return true;
  }

  // Fetch minimum level required for the module from the database
  const { data: moduleRow, error } = await supabase
    .from('modules')
    .select('min_level')
    .eq('id', moduleId)
    .maybeSingle();

  if (error || !moduleRow) {
    console.error(`[RBAC_ERROR] Failed to fetch module ${moduleId} access requirements:`, error?.message);
    return false;
  }

  return profile.level >= moduleRow.min_level;
}
