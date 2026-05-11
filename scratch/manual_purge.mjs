import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: '.env' });

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function purgeUser(userId, email) {
  console.log(`[PURGE] Starting for ${email} (${userId})`);
  try {
    // 1. Clear dependent data
    const tables = [
      'credit_transactions',
      'payments',
      'search_history',
      'audit_logs',
      'devices',
      'unbinding_requests'
    ];

    for (const table of tables) {
      const { error } = await supabaseAdmin.from(table).delete().eq('user_id', userId);
      if (error) console.warn(`[PURGE] Warning: Failed to delete from ${table}: ${error.message}`);
      else console.log(`[PURGE] Deleted from ${table}`);
    }

    // Special case for referrals (two columns)
    const { error: refErr } = await supabaseAdmin.from('referrals').delete().or(`referrer_user_id.eq.${userId},referred_user_id.eq.${userId}`);
    if (refErr) console.warn(`[PURGE] Warning: Failed to delete from referrals: ${refErr.message}`);
    else console.log(`[PURGE] Deleted from referrals`);

    // 2. Clear primary tables
    const { error: admErr } = await supabaseAdmin.from('admins').delete().eq('id', userId);
    if (admErr) console.warn(`[PURGE] Warning: Failed to delete from admins: ${admErr.message}`);
    else console.log(`[PURGE] Deleted from admins`);

    const { error: profErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
    if (profErr) throw new Error(`Failed to delete from profiles: ${profErr.message}`);
    console.log(`[PURGE] Deleted from profiles`);

    // 3. Delete from Auth
    const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authErr) console.warn(`[PURGE] Warning: Auth delete failed: ${authErr.message}`);
    else console.log(`[PURGE] Deleted from Auth`);

    console.log(`[PURGE] SUCCESS: ${email} has been erased.`);
  } catch (err) {
    console.error(`[PURGE] FAILED for ${email}:`, err.message);
  }
}

const usersToPurge = [
  { id: '4876ec26-2ad1-41ba-a262-e87f2875634d', email: 'srirani@nivicybersolutions.net' },
  { id: '1d8d8e34-1019-4a19-9be3-892aae0ffe9e', email: 'test@gmail.com' }
];

for (const user of usersToPurge) {
  await purgeUser(user.id, user.email);
}
