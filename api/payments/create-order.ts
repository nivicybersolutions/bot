import { VercelRequest, VercelResponse } from '@vercel/node';
import Razorpay from 'razorpay';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { amount, currency = 'INR', receipt = 'receipt_' + Date.now() } = req.body;

  if (!amount) {
    return res.status(400).json({ error: 'Amount is required' });
  }

  const instance = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || '',
    key_secret: process.env.RAZORPAY_KEY_SECRET || '',
  });

  try {
    const order = await instance.orders.create({
      amount: Math.round(amount * 100), // Razorpay expects amount in paise
      currency,
      receipt,
      notes: {
        timestamp: new Date().toISOString()
      }
    });

    return res.status(200).json(order);
  } catch (error: any) {
    console.error('Razorpay Order Error:', error);
    return res.status(500).json({ 
      error: 'Failed to create order', 
      details: error.message 
    });
  }
}
