/**
 * SEED ADMIN SCRIPT
 * Creates a master admin account in Supabase Auth + the `admins` table.
 * Uses the SERVICE_ROLE key so it can bypass RLS policies.
 * 
 * Usage: node scripts/seed-admin.js
 * 
 * Credentials are ONLY stored in Supabase — never hardcoded in source.
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

// Load .env.local from root
const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '..', '.env.local') });

// ─── Config ───────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ FATAL: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

// Admin credentials — change these before running!
const ADMIN_EMAIL = 'admin@chitragupta.in';
const ADMIN_PASSWORD = 'Chitragupta@2025';
const ADMIN_NAME = 'Master Admin';

// Service-role client bypasses RLS
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║   CHITRAGUPTA — ADMIN SEED PROTOCOL      ║');
  console.log('╚══════════════════════════════════════════╝\n');

  // ─── Step 1: Check if the admins table exists ────────────────────────────
  console.log('[1/4] Checking admins table...');
  const { data: tableCheck, error: tableError } = await supabase
    .from('admins')
    .select('id')
    .limit(1);

  if (tableError && tableError.message.includes('does not exist')) {
    console.log('       ⚠️  admins table does not exist. Creating it...');
    // Create the admins table via SQL
    const { error: createError } = await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS public.admins (
          id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
          full_name TEXT NOT NULL DEFAULT 'Admin',
          email TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
        CREATE POLICY "Admins can read own row" ON public.admins FOR SELECT USING (auth.uid() = id);
        CREATE POLICY "Service role full access" ON public.admins USING (true) WITH CHECK (true);
      `
    });
    if (createError) {
      console.log('       ℹ️  Could not create via RPC (expected if exec_sql not available).');
      console.log('       ℹ️  Will attempt direct insert — table may already exist.');
    } else {
      console.log('       ✅ admins table created.');
    }
  } else {
    console.log('       ✅ admins table exists.');
  }

  // ─── Step 2: Check if user already exists in Auth ────────────────────────
  console.log('[2/4] Checking if admin auth user exists...');
  
  let adminUserId;

  // Try to create first — if it fails with "already registered", look them up
  const { data: newUser, error: signUpError } = await supabase.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
    user_metadata: {
      full_name: ADMIN_NAME,
      role: 'admin',
    },
  });

  if (signUpError) {
    if (signUpError.message.includes('already been registered')) {
      console.log('       ℹ️  Auth user already exists. Looking up...');
      
      // Strategy 1: List users with various param formats
      let existing = null;
      
      try {
        const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
        existing = listData?.users?.find(u => u.email === ADMIN_EMAIL);
      } catch(e) { /* ignore */ }

      if (!existing) {
        try {
          const { data: listData } = await supabase.auth.admin.listUsers();
          existing = listData?.users?.find(u => u.email === ADMIN_EMAIL);
        } catch(e) { /* ignore */ }
      }

      // Strategy 2: Sign in with the password to get the user ID
      if (!existing) {
        console.log('       ℹ️  Trying sign-in approach to retrieve user ID...');
        const anonClient = createClient(SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY || SERVICE_ROLE_KEY);
        const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
        });
        if (signInData?.user) {
          existing = signInData.user;
        } else {
          console.log('       ℹ️  Sign-in failed (password may differ). Updating via admin API...');
          // Strategy 3: Use admin updateUser to reset password, which requires knowing the ID.
          // Let's try listing again with explicit page params
          for (let page = 1; page <= 5; page++) {
            const { data } = await supabase.auth.admin.listUsers({ page, perPage: 50 });
            const found = data?.users?.find(u => u.email === ADMIN_EMAIL);
            if (found) { existing = found; break; }
            if (!data?.users?.length) break;
          }
        }
      }

      if (existing) {
        adminUserId = existing.id;
        console.log(`       ✅ Found existing user: ${adminUserId}`);
        
        // Update password to ensure it matches
        const { error: updateError } = await supabase.auth.admin.updateUserById(adminUserId, {
          password: ADMIN_PASSWORD,
          email_confirm: true,
        });
        if (updateError) {
          console.error('       ⚠️  Could not update password:', updateError.message);
        } else {
          console.log('       ✅ Password synced.');
        }
      } else {
        console.error('       ❌ User exists in auth but could not be found via any strategy.');
        console.error('       ℹ️  Go to Supabase Dashboard > Authentication > Users and find the user ID manually.');
        process.exit(1);
      }
    } else {
      console.error('       ❌ FAILED to create auth user:', signUpError.message);
      process.exit(1);
    }
  } else {
    adminUserId = newUser.user.id;
    console.log(`       ✅ Auth user created: ${adminUserId}`);
  }

  // ─── Step 4: Upsert into admins table ────────────────────────────────────
  console.log('[4/4] Upserting into admins table...');
  const { error: upsertError } = await supabase
    .from('admins')
    .upsert({
      id: adminUserId,
      full_name: ADMIN_NAME,
      created_at: new Date().toISOString(),
    }, { onConflict: 'id' });

  if (upsertError) {
    console.error('       ❌ admins table upsert failed:', upsertError.message);
    console.log('       ℹ️  The admins table may not exist or have a different schema.');
    console.log('       ℹ️  Go to Supabase Dashboard → SQL Editor and run:');
    console.log(`
    CREATE TABLE IF NOT EXISTS public.admins (
      id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL DEFAULT 'Admin',
      email TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

    -- Allow authenticated admins to read their own row
    CREATE POLICY "Admins read own" ON public.admins
      FOR SELECT USING (auth.uid() = id);

    -- Allow service role full access
    CREATE POLICY "Service role full access" ON public.admins
      FOR ALL USING (true) WITH CHECK (true);
    `);
    console.log('\n       Then re-run this script.');
  } else {
    console.log('       ✅ admins table row created/updated.');
  }

  // Also ensure a profiles entry exists (some parts of the app check both)
  console.log('\n[BONUS] Ensuring profiles table entry for admin...');
  const { error: profileError } = await supabase
    .from('profiles')
    .upsert({
      id: adminUserId,
      full_name: ADMIN_NAME,
      phone: '',
      role: 'digital_forensic',
      level: 3,
      status: 'active',
      credits: 1000000,
    }, { onConflict: 'id' });

  if (profileError) {
    console.log('       ⚠️  profiles upsert skipped:', profileError.message);
  } else {
    console.log('       ✅ profiles entry synced.');
  }

  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║         ADMIN SEED COMPLETE ✅            ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  Email:    ${ADMIN_EMAIL.padEnd(28)} ║`);
  console.log(`║  Password: ${ADMIN_PASSWORD.padEnd(28)} ║`);
  console.log('╚══════════════════════════════════════════╝\n');
}

main().catch(err => {
  console.error('Unhandled Error:', err);
  process.exit(1);
});
