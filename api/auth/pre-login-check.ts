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

  const { email, deviceId } = req.body
  if (!email || !deviceId) return res.status(400).json({ error: 'Missing email or deviceId' })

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
    
    // 1. Fetch profile to check identity clearance
    const { data: profile, error: pError } = await supabaseAdmin
      .from('profiles')
      .select('id, is_admin')
      .eq('email', email)
      .single()

    if (pError || !profile) throw new Error("IDENT_NOT_FOUND")

    // 2. Admin Bypass: Administrators have universal hardware clearance
    if (profile.is_admin) {
       return res.status(200).json({ success: true, message: 'Admin Handshake Authorized' })
    }

    // 3. Hardware Fingerprint Validation
    const { data: deviceRecord } = await supabaseAdmin
      .from('devices')
      .select('*')
      .eq('user_id', profile.id)
      .maybeSingle()
    
    if (!deviceRecord) {
       // First Login: Establishing Binding
       await supabaseAdmin.from('devices').insert({
          user_id: profile.id,
          mac_address: deviceId,
          device_name: 'Auth Node',
          status: 'active'
       })
       return res.status(200).json({ success: true, message: 'Node Binding Established' })
    } else if (deviceRecord.status === 'blocked') {
       throw new Error("HARDWARE_BLOCKED")
    } else if (deviceRecord.mac_address !== deviceId) {
       throw new Error("NODE_MISMATCH")
    } else {
       return res.status(200).json({ success: true, message: 'Hardware Verified' })
    }
  } catch (err: any) {
    console.error("[PRE_LOGIN_FAULT]", err.message)
    return res.status(400).json({ error: err.message })
  }
}
