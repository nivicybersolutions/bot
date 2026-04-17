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

  const { requestId, userId } = req.body
  if (!requestId || !userId) return res.status(400).json({ error: 'Missing parameters' })

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'System configuration error.' })
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
    
    // 1. Flush hardware binding records for this user
    const { error: dError } = await supabaseAdmin
      .from('devices')
      .delete()
      .eq('user_id', userId)

    if (dError) throw dError

    // 2. Clear hardware UID from profile cache
    const { error: pError } = await supabaseAdmin
      .from('profiles')
      .update({ hardware_uid: null }) 
      .eq('id', userId)

    if (pError) throw pError

    // 3. Finalize clearance in the request queue
    const { error: rError } = await supabaseAdmin
      .from('unbinding_requests')
      .update({ 
         status: 'approved',
         resolved_at: new Date().toISOString()
      })
      .eq('id', requestId)

    if (rError) throw rError

    return res.status(200).json({ success: true, message: 'Node clearance finalized.' })
  } catch (err: any) {
    console.error("[UNBINDING_APPROVE_FAULT]", err.message)
    return res.status(400).json({ error: err.message })
  }
}
