import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';

// Load .env.local if not in production
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const app = express();
app.use(cors());
app.use(express.json());

// Content Security Policy for Production
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://*.supabase.co; font-src 'self' data: https://fonts.gstatic.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com"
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
      return res.status(500).json({ error: `Auth Failure: ${err.message}` });
    }

    // 🛡️ TIER & STATUS SYNC: Partitioning Subject vs. Master Admin logic
    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
    let enforcedLevel = level || 1;
    let initialStatus = 'pending'; // Default for regular subjects

    // If it's a System Admin (via Role or L-Dept)
    if (role === 'digital_forensic' || (department && department.match(/^L[1-3]$/))) {
       initialStatus = 'active'; // 🚀 NO APPROVAL REQUIRED FOR ADMINS
       if (department && levelMap[department]) {
          enforcedLevel = levelMap[department];
          console.log(`[SERVER] Admin Promotion Detected: Level ${enforcedLevel} (Tier ${department})`);
       }
    } else if (level && level > 1) {
       // Regular subjects with high levels still start as pending
       enforcedLevel = level;
    }

    // 2. Sync Profiles Table (Strict)
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name,
      email,
      phone,
      role: role || 'student',
      level: enforcedLevel,
      status: initialStatus,
      credits: 1000000
    }, { onConflict: 'id' });

    if (profileError) {
      console.error('[SERVER] Profile Sync Fault:', profileError.message);
      return res.status(500).json({ error: `Profile Propagation Failed: ${profileError.message}` });
    }

    // 3. Sync Admins Table (Strict for L-Tiers / Digital Forensic)
    if (role === 'digital_forensic' || (department && department.match(/^L[1-3]$/))) {
       const { error: adminError } = await supabaseAdmin.from('admins').upsert({
         id: userId,
         full_name,
         email,
         phone,
         department: department || 'ADMIN'
       }, { onConflict: 'id' });

       if (adminError) {
         console.warn('[SERVER] Admins Table Sync Fault:', adminError.message);
         return res.status(500).json({ error: `Admin Authority Sync Failed: ${adminError.message}` });
       }
    }

    console.log(`[SERVER] Protocol Synchronized: ${email}`);
    return res.status(200).json({ 
      success: true,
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

// Endpoint to fetch pending registrations
app.get('/api/admin/pending-users', async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return res.status(200).json({ data });
  } catch (err) {
    console.error('[SERVER] Pending Fetch Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to APPROVE a user and synchronize their identity
app.post('/api/admin/approve-user', async (req, res) => {
  try {
    const { pendingId } = req.body;
    if (!pendingId) return res.status(400).json({ error: 'Pending ID required' });

    console.log(`[SERVER] Approval Instruction: ${pendingId}`);

    // 1. Fetch pending data
    const { data: pending, error: pErr } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .eq('id', pendingId)
      .single();

    if (pErr || !pending) return res.status(404).json({ error: 'Pending identity not found' });

    // 2. Map Role/Level (Harden against "Level 1" defaults)
    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3 };
    let targetLevel = 1;
    if (pending.role === 'digital_forensic' || (pending.department && pending.department.match(/^L[1-3]$/))) {
       targetLevel = levelMap[pending.department] || 3;
    }

    // 3. Create Auth Account
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: pending.email,
      password: pending.password || 'TemporaryPass123!',
      email_confirm: true,
      user_metadata: { full_name: pending.full_name, role: pending.role }
    });

    if (authErr && !authErr.message.includes('already')) throw authErr;
    const userId = authData?.user?.id || pendingId;

    // 4. Synchronize Profiles (Direct Activation)
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pending.full_name,
      email: pending.email,
      phone: pending.phone || '',
      role: pending.role || 'student',
      level: targetLevel,
      status: 'active',
      credits: 1000000
    }, { onConflict: 'id' });

    if (profErr) throw profErr;

    // 5. If Admin role, synchronize Admins table
    if (pending.role === 'digital_forensic' || (pending.department && pending.department.match(/^L[1-3]$/))) {
      await supabaseAdmin.from('admins').upsert({
        id: userId,
        full_name: pending.full_name,
        email: pending.email,
        phone: pending.phone || '',
        department: pending.department || 'L3'
      }, { onConflict: 'id' });
    }

    // 6. Cleanup Pending Entry
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);

    return res.status(200).json({ success: true, userId });
  } catch (err) {
    console.error('[SERVER] Approval Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to REJECT and purge a pending registration
app.post('/api/admin/reject-user', async (req, res) => {
  try {
    const { pendingId } = req.body;
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId);
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[SERVER] Rejection Fault:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to permanently PURGE a user (Auth + Profile)
app.post('/api/admin/delete-user', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Identity ID required' });

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    await supabaseAdmin.from('profiles').delete().eq('id', userId);
    await supabaseAdmin.from('admins').delete().eq('id', userId);

    return res.status(200).json({ success: true, message: 'Identity Purged' });
  } catch (err) {
    console.error('[SERVER] Purge Global Fault:', err.message);
    return res.status(500).json({ error: 'Internal Matrix Error' });
  }
});

// ─── RAZORPAY PAYMENT ENDPOINTS ──────────────────────────────────────
import Razorpay from 'razorpay';
import crypto from 'crypto';

app.post('/api/payments/create-order', async (req, res) => {
  try {
    console.log('[SERVER] Payment order request:', req.body);
    const { amount, credits, userId, type } = req.body;
    
    if (!amount) {
      return res.status(400).json({ success: false, error: 'Missing amount' });
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({ success: false, error: 'Razorpay keys not configured' });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET
    });

    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: 'INR',
      notes: {
        userId: String(userId || ''),
        credits: String(credits || 0),
        type: String(type || '')
      }
    });

    console.log('[SERVER] Order created:', order.id);
    return res.json(order);
  } catch (error) {
    console.error('[SERVER] Razorpay create-order error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Unknown error creating order' });
  }
});

app.post('/api/payments/verify-payment', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan } = req.body;
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];
    
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid session' });
    const userId = user.id;

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + '|' + razorpay_payment_id)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Invalid signature' });
    }

    const creditsAdded = plan.credits || plan.monthlyCredits || 0;

    if (plan.credits) {
      await supabaseAdmin.rpc('add_credits', { p_user_id: userId, p_amount: plan.credits });
    } else if (plan.monthlyCredits) {
      await supabaseAdmin.rpc('activate_subscription', { p_user_id: userId, p_level: plan.level, p_bonus_credits: plan.monthlyCredits });
    }

    await supabaseAdmin.from('payments').insert({
      user_id: userId,
      amount: plan.price,
      credits_added: creditsAdded,
      type: plan.tag || plan.label || plan.type,
      status: 'completed',
      razorpay_payment_id: razorpay_payment_id,
      razorpay_order_id: razorpay_order_id
    });

    await supabaseAdmin.from('credit_transactions').insert({
      user_id: userId,
      amount: creditsAdded,
      type: 'credit',
      description: `Recharge: ${creditsAdded} credits via Razorpay (${plan.tag || plan.label || plan.type})`,
      created_at: new Date().toISOString()
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('[SERVER] Payment verify error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ONLINE',
    razorpay: !!process.env.RAZORPAY_KEY_ID ? 'CONFIGURED' : 'MISSING'
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`[SERVER] Running on port ${PORT}`);
});

export default app;
