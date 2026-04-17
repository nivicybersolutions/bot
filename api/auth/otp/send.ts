import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { email } = req.body
  if (!email) return res.status(400).json({ error: 'Missing email' })

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ 
      error: 'Missing Supabase environment variables on Vercel.',
      details: 'Please ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.'
    })
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
    
    // Trigger OTP dispatch. 
    // IMPORTANT: Ensure your Supabase dashboard is configured to send a 6-digit code for the "Magic Link" template!
    const { error } = await supabaseAdmin.auth.signInWithOtp({ 
       email,
       options: { 
          shouldCreateUser: false
       }
    })

    if (error) throw error

    return res.status(200).json({ success: true })
  } catch (err: any) {
    console.error("[OTP_SEND_FAULT]", err.message)
    return res.status(500).json({ error: err.message })
  }
}
