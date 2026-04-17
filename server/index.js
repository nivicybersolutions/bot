import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';

// Load .env.local if not in production
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env.local') });

const app = express();
app.use(cors());
app.use(express.json());

// Content Security Policy for Production
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*.supabase.co; font-src 'self' data: https://fonts.gstatic.com"
  );
  next();
});

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('[SERVER] Critical: Missing Supabase environment variables');
}

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// SMTP Fallback Configuration (Safety Net)
export const smtpTransport = nodemailer.createTransport({
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true, // Implicit SSL for Port 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: {
    rejectUnauthorized: true,
  },
});

/**
 * AUTO-REPAIR / SYNC LOGIC
 * Fetches an existing user from Auth if creation fails due to duplication.
 */
async function getOrCreateUser(email, password, full_name, role) {
  // Try to create first
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, role }
  });

  if (authError) {
    if (authError.message.includes('already') || authError.status === 422) {
      console.log(`[SERVER] User ${email} already in Auth. Initiating Super-Handshake...`);
      
      // 🛡️ Super-handshake: pinpoint UID bypassing listUsers
      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: email
      });

      if (linkError) {
        console.error('[SERVER] Fallback failed:', linkError.message);
        throw authError; // rethrow original for clarity
      }
      
      return linkData.user.id;
    }
    throw authError;
  }

  return authData.user.id;
}

// Endpoint to create or REPAIR a user securely via admin API
app.post('/api/admin/create-user', async (req, res) => {
  try {
    const { email, password, full_name, phone, role, level, department } = req.body;

    if (!email || !full_name) {
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    console.log(`[SERVER] Handshake: ${email} | Tier: ${department || 'L1'}`);

    // 1. Get User ID (Create or Retrieve Existing)
    let userId;
    try {
      userId = await getOrCreateUser(email, password || 'TemporaryPass123!', full_name, role);
    } catch (err) {
      console.error('[SERVER] Auth Logic Fault:', err.message);
      return res.status(500).json({ error: err.message });
    }

    // 2. Sync Profiles Table (Upsert)
    // - Subjects start as 'pending' for review
    // - Admins are 'active' immediately
    const initialStatus = role === 'digital_forensic' ? 'active' : 'pending';

    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name,
      email,
      phone,
      role: role || 'STUDENT',
      level: level || 1,
      status: initialStatus,
      credits: 1000000
    }, { onConflict: 'id' });

    if (profileError) {
      console.error('[SERVER] Profile Sync Fault:', profileError.message);
    }

    // 3. Sync Admins Table (Upsert)
    // Note: We check if the user SHOULD be an admin
    if (role === 'digital_forensic' || (department && department.startsWith('L'))) {
       const { error: adminError } = await supabaseAdmin.from('admins').upsert({
         id: userId,
         full_name,
         email,
         phone,
         department: department || 'ADMIN'
       }, { onConflict: 'id' });

       if (adminError) {
         console.warn('[SERVER] Admins Table Sync Fault:', adminError.message);
         // If columns are still missing after user's SQL run, this will log but process continues
       }
    }

    return res.status(200).json({ 
      success: true,
      message: 'Protocol Synchronized', 
      user: { id: userId, email } 
    });

  } catch (err) {
    console.error('[SERVER] Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

// Endpoint to register a new user securely via admin API
app.post('/api/auth/register', async (req, res) => {
  try {
    const payload = req.body;
    const { email, password, full_name, role } = payload;

    if (!email || !password || !full_name) {
      return res.status(400).json({ error: 'Missing required credentials' });
    }

    console.log(`[SERVER] Registration: ${email} | Role: ${role || 'student'}`);

    const userMetadata = { ...payload };
    delete userMetadata.email;
    delete userMetadata.password;

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: userMetadata
    });

    if (authError) {
      console.error('[SERVER] Auth Registration Fault:', authError.message);
      return res.status(400).json({ error: authError.message });
    }

    return res.status(200).json({ 
      success: true,
      user_id: authData.user.id 
    });

  } catch (err) {
    console.error('[SERVER] Registration Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

// Endpoint to permanently PURGE a user (Auth + Profile)
app.post('/api/admin/delete-user', async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'Identity ID required' });
    }

    console.log(`[SERVER] Purge Instruction: ${userId}`);

    // 1. Delete from Auth (Admin API)
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authError) {
      console.error('[SERVER] Auth Purge Fault:', authError.message);
      // We continue to profile deletion anyway to ensure cleanup
    }

    // 2. Delete from Profiles (Cascades/Cleanup)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('id', userId);

    if (profileError) {
      console.error('[SERVER] Profile Purge Fault:', profileError.message);
      return res.status(500).json({ error: profileError.message });
    }

    return res.status(200).json({ success: true, message: 'Identity Purged' });

  } catch (err) {
    console.error('[SERVER] Purge Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

export default app;
