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
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
    const { pendingId } = req.body

    if (!pendingId) {
      return res.status(400).json({ error: 'Missing pendingId' })
    }

    // 1. Fetch pending registration
    const { data: pendingData, error: pendErr } = await supabaseAdmin
      .from('pending_registrations')
      .select('*')
      .eq('id', pendingId)
      .single()

    if (pendErr || !pendingData) {
      throw new Error('Pending identity not found.')
    }

    // 2. Create auth user
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: pendingData.email,
      password: pendingData.password,
      email_confirm: true,
      user_metadata: { full_name: pendingData.full_name, role: pendingData.role }
    })

    if (authErr && !authErr.message.includes('already')) throw authErr

    const userId = authData?.user?.id || pendingId

    // 3. Insert into profiles
    const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
      id: userId,
      full_name: pendingData.full_name,
      email: pendingData.email,
      phone: pendingData.phone || '',
      role: pendingData.role || 'student',
      level: 1,
      status: 'active',
      credits: 1000000,
      ncs_id: pendingData.ncs_id || null,
      id_proof_url: pendingData.id_proof_url || null
    }, { onConflict: 'id' })

    if (profErr) throw profErr

    // 4. Delete from pending_registrations
    await supabaseAdmin.from('pending_registrations').delete().eq('id', pendingId)

    return res.status(200).json({ success: true, userId })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
