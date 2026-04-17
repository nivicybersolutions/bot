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

  const { requestId } = req.body
  if (!requestId) return res.status(400).json({ error: 'Missing requestId' })

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'System configuration error.' })
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
    
    // Finalize dismissal in the request queue
    const { error: rError } = await supabaseAdmin
      .from('unbinding_requests')
      .update({ 
         status: 'rejected',
         resolved_at: new Date().toISOString()
      })
      .eq('id', requestId)

    if (rError) throw rError

    return res.status(200).json({ success: true, message: 'Request dismissed.' })
  } catch (err: any) {
    console.error("[UNBINDING_REJECT_FAULT]", err.message)
    return res.status(400).json({ error: err.message })
  }
}
