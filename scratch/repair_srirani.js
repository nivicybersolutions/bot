import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const emailToFix = 'srirani@nivicyblersolutions.net';

async function repair() {
  console.log(`Searching for identity: ${emailToFix}...`);
  
  const { data: profile, error: pErr } = await supabase
    .from('profiles')
    .select('id, full_name, role, level')
    .eq('email', emailToFix)
    .maybeSingle();
    
  if (pErr) {
    console.error('Database Fault:', pErr.message);
    return;
  }
  
  if (!profile) {
    console.log(`Identity ${emailToFix} NOT found in profiles table.`);
    // Try without the 'l' in 'cyblersolutions' just in case of a typo
    const alternateEmail = 'srirani@nivicybersolutions.net';
    console.log(`Checking alternate: ${alternateEmail}...`);
    const { data: altProfile } = await supabase.from('profiles').select('id, full_name, role, level').eq('email', alternateEmail).maybeSingle();
    
    if (altProfile) {
       await fix(altProfile, alternateEmail);
    } else {
       console.log('No matching identity found to repair.');
    }
    return;
  }

  await fix(profile, emailToFix);
}

async function fix(profile, email) {
  console.log(`Found ${email} (${profile.id}). Current Level: ${profile.level}, Role: ${profile.role}`);
  
  console.log('Commencing repair to Level 3 + Admin table link...');
  
  // 1. Update Profile to Level 3
  const { error: upErr } = await supabase
    .from('profiles')
    .update({ level: 3, role: 'digital_forensic', status: 'active' })
    .eq('id', profile.id);
    
  if (upErr) console.error('Profile Update Failed:', upErr.message);
  else console.log('✅ Profile upgraded to Level 3 / Forensic.');

  // 2. Ensure Admin Table Entry
  const { error: admErr } = await supabase
    .from('admins')
    .upsert({
      id: profile.id,
      full_name: profile.full_name,
      email: email
    }, { onConflict: 'id' });
    
  if (admErr) console.error('Admin Table Fault:', admErr.message);
  else console.log('✅ Master Authority established in admins table.');
}

repair();
