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

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ 
      error: 'Missing Supabase environment variables on Vercel.',
      details: 'Please ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in the Vercel dashboard.'
    })
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { email, password, full_name, phone, role, ncs_id, id_proof_url, id_proof_drive_id, level } = req.body

    if (!email || !password) {
      return res.status(400).json({ error: 'Missing email or password' })
    }

    if (role === 'digital_forensic') {
      // ─── DIRECT ACTIVATION FOR ADMINS ───
      // 1. Auth Handshake
      const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name, role }
      })
      
      if (authErr && !authErr.message.includes('already')) throw authErr
      
      let userId = authData?.user?.id
      if (!userId) {
        // Find existing user if creation skipped due to conflict
        const { data: listData } = await supabase.auth.admin.listUsers()
        userId = (listData?.users || []).find((u: any) => u.email === email)?.id
      }
      
      if (!userId) throw new Error("IDENT_AUTH_FAULT: Could not establish auth link.")

      // 2. Profile Handshake
      const { error: profErr } = await supabase.from('profiles').upsert({
        id: userId,
        full_name,
        email,
        phone: phone || '',
        role: role || 'digital_forensic',
        level: level || 3,
        status: 'active',
        credits: 1000000,
        ncs_id: ncs_id || null,
        id_proof_url: id_proof_url || null,
        id_proof_drive_id: id_proof_drive_id || null
      }, { onConflict: 'id' })

      if (profErr) throw profErr

      // 3. Authority table link
      const { error: adminErr } = await supabase.from('admins').upsert({
        id: userId,
        full_name,
        email,
        phone: phone || null
      }, { onConflict: 'id' })

      if (adminErr) throw adminErr

      return res.status(200).json({ success: true, user: { id: userId, email } })
    }

    // ─── PENDING REGISTRATION FOR SUBJECTS ───
    const { data: pData, error: pError } = await supabase
      .from('pending_registrations')
      .insert({
        email,
        password,
        full_name,
        phone,
        role: role || 'student',
        level: level || 1,
        ncs_id: ncs_id || null,
        id_proof_url: id_proof_url || null,
        id_proof_drive_id: id_proof_drive_id || null
      })
      .select()
      .single()

    if (pError) {
      // Graceful fallback for missing level column in production
      if (pError.message?.includes('column "level"')) {
        const { data: fallbackData, error: fallbackErr } = await supabase
          .from('pending_registrations')
          .insert({
            email, password, full_name, phone,
            role: role || 'student',
            ncs_id: ncs_id || null,
            id_proof_url: id_proof_url || null
          })
          .select()
          .single()
        if (fallbackErr) throw fallbackErr
        return res.status(200).json({ success: true, user: { id: fallbackData?.id, email } })
      }
      throw pError
    }

    return res.status(200).json({ success: true, user: { id: pData?.id, email } })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
