import { VercelRequest, VercelResponse } from '@vercel/node';
import Razorpay from 'razorpay';

const MIN_AMOUNT = 1;
const MAX_AMOUNT = 100000;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Auth Guard: Ensure Authorization header is present
  // In production, this should verify a JWT via Supabase or another provider
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
  }

  // Validate Environment Variables
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    console.error('CRITICAL: Razorpay environment variables are missing');
    return res.status(500).json({ error: 'Payment gateway configuration error' });
  }

  const { amount, currency = 'INR', receipt = 'receipt_' + Date.now() } = req.body;

  // Amount Validation & Normalization
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < MIN_AMOUNT || parsedAmount > MAX_AMOUNT) {
    return res.status(400).json({ 
      error: `Invalid amount. Must be a number between ${MIN_AMOUNT} and ${MAX_AMOUNT} ${currency}.` 
    });
  }

  const instance = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  try {
    const order = await instance.orders.create({
      amount: Math.round(parsedAmount * 100), // Razorpay expects amount in paise
      currency,
      receipt,
      notes: {
        timestamp: new Date().toISOString()
      }
    });

    return res.status(200).json(order);
  } catch (error: any) {
    console.error('Razorpay Order Error:', error);
    // Generic error response to avoid exposing internal details
    return res.status(500).json({ 
      error: 'Failed to create order'
    });
  }
}
