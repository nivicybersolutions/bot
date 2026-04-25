import { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { 
    razorpay_order_id, 
    razorpay_payment_id, 
    razorpay_signature,
    userId,
    plan
  } = req.body;

  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  const generated_signature = crypto
    .createHmac('sha256', secret)
    .update(razorpay_order_id + '|' + razorpay_payment_id)
    .digest('hex');

  if (generated_signature !== razorpay_signature) {
    return res.status(400).json({ error: 'Invalid payment signature' });
  }

  // Payment verified, now add credits
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // 1. Add credits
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

    // 2. Log payment
    await supabase.from('payments').insert({
      user_id: userId,
      amount: plan.price,
      credits_added: plan.credits || plan.monthlyCredits,
      plan_name: plan.tag || plan.label,
      status: 'completed',
      razorpay_payment_id: razorpay_payment_id,
      razorpay_order_id: razorpay_order_id
    });

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Payment Verification Update Error:', error);
    return res.status(500).json({ error: 'Payment verified but credit update failed', details: error.message });
  }
}
