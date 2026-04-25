import { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 1. Validate Environment Variables
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!supabaseUrl || !supabaseServiceKey || !razorpaySecret) {
    console.error('CRITICAL: Missing required environment variables (SUPABASE or RAZORPAY)');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  // 2. Input Validation & Sanitization
  const { 
    razorpay_order_id, 
    razorpay_payment_id, 
    razorpay_signature,
    plan
  } = req.body;

  if (
    typeof razorpay_order_id !== 'string' || !razorpay_order_id ||
    typeof razorpay_payment_id !== 'string' || !razorpay_payment_id ||
    typeof razorpay_signature !== 'string' || !razorpay_signature ||
    !plan || typeof plan !== 'object'
  ) {
    return res.status(400).json({ error: 'Invalid input parameters' });
  }

  // 3. Authentication (Derive userId from Token)
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return res.status(401).json({ error: 'Invalid session' });
  }
  const userId = user.id;

  // 4. Signature Verification (Timing Safe)
  const expectedSignature = crypto
    .createHmac('sha256', razorpaySecret)
    .update(razorpay_order_id + '|' + razorpay_payment_id)
    .digest('hex');

  const expectedBuffer = Buffer.from(expectedSignature, 'hex');
  const actualBuffer = Buffer.from(razorpay_signature, 'hex');

  if (expectedBuffer.length !== actualBuffer.length || !crypto.timingSafeEqual(expectedBuffer, actualBuffer)) {
    return res.status(400).json({ error: 'Invalid payment signature' });
  }

  try {
    // 5. Idempotency Check: Ensure payment hasn't been processed
    const { data: existingPayment } = await supabase
      .from('payments')
      .select('status')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();

    if (existingPayment?.status === 'completed') {
      return res.status(200).json({ success: true, message: 'Already processed' });
    }

    // 6. Add Credits / Activate Subscription
    let creditsAdded = plan.credits || plan.monthlyCredits || 0;
    
    if (plan.credits) {
      const { error: creditError } = await supabase.rpc('add_credits', { 
        p_user_id: userId, 
        p_amount: plan.credits 
      });
      if (creditError) throw creditError;
    } else if (plan.monthlyCredits) {
      const { error: subError } = await supabase.rpc('activate_subscription', { 
        p_user_id: userId, 
        p_level: plan.level,
        p_bonus_credits: plan.monthlyCredits
      });
      if (subError) throw subError;
    }

    // 7. Log payment and handle insertion failure (Consistency)
    const { error: insertError } = await supabase.from('payments').insert({
      user_id: userId,
      amount: plan.price,
      credits_added: creditsAdded,
      plan_name: plan.tag || plan.label || plan.type,
      status: 'completed',
      razorpay_payment_id: razorpay_payment_id,
      razorpay_order_id: razorpay_order_id
    });

    if (insertError) {
      console.error('Payment Log Failure (Attempting Rollback):', insertError, { userId, razorpay_payment_id });
      
      // Attempt compensating transaction (Rollback credits)
      if (plan.credits) {
        await supabase.rpc('deduct_credits', { p_user_id: userId, p_amount: plan.credits });
      } else if (plan.monthlyCredits) {
        // Complex sub rollback might need manual intervention, but we log it at least
        console.warn('Subscription rollback required for user:', userId);
      }
      
      throw new Error('Failed to record payment record');
    }

    // Also log to credit_transactions (only when credits were actually added)
    if (creditsAdded > 0) {
      const txDescription = plan.monthlyCredits
        ? `Subscription activation: ${creditsAdded} credits (${plan.label || plan.tag || 'subscription'})`
        : `Recharge: ${creditsAdded} credits via Razorpay (${plan.tag || plan.label || plan.type})`;

      const { error: txError } = await supabase.from('credit_transactions').insert({
        user_id: userId,
        amount: creditsAdded,
        type: 'credit',
        description: txDescription
      });

      if (txError) {
        console.error('credit_transactions insert failed, rolling back:', txError, { userId, razorpay_payment_id });
        // Rollback: delete payment record and reverse credits
        await supabase.from('payments').delete().eq('razorpay_payment_id', razorpay_payment_id);
        if (plan.credits) {
          await supabase.rpc('deduct_credits', { p_user_id: userId, p_amount: plan.credits });
        }
        throw new Error('Failed to record credit transaction');
      }
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Payment Verification Update Error:', error);
    // Mask internal details for client response
    return res.status(500).json({ error: 'Payment verified but credit update failed' });
  }
}
