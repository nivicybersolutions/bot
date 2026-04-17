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
    return res.status(500).json({ error: 'System configuration error.' })
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
    
    // 1. Resolve user identity
    const { data: profile, error: pError } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single()

    if (pError || !profile) throw new Error("IDENT_NOT_FOUND")

    // 2. Transmit unbinding request into the secure queue
    const { error: rError } = await supabaseAdmin
      .from('unbinding_requests')
      .insert({
         user_id: profile.id,
         status: 'pending'
      })

    if (rError) throw rError

    return res.status(200).json({ success: true })
  } catch (err: any) {
    console.error("[UNBINDING_REQ_FAULT]", err.message)
    return res.status(400).json({ error: err.message })
  }
}
