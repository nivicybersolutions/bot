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
    const { userId } = req.body

    if (!userId) {
      return res.status(400).json({ error: 'Missing userId' })
    }

    // Exhaustive cleanup of all suspected identity tables
    const potentialTables = [
      { name: 'search_history', col: 'user_id' },
      { name: 'devices', col: 'user_id' },
      { name: 'mac_bindings', col: 'user_id' },
      { name: 'audit_logs', col: 'user_id' },
      { name: 'search_logs', col: 'user_id' },
      { name: 'admin_notifications', col: 'user_id' },
      { name: 'admins', col: 'id' }
    ]

    for (const table of potentialTables) {
      try {
        await supabaseAdmin.from(table.name).delete().eq(table.col, userId)
      } catch (e) {
        console.warn(`[PURGE] Skip ${table.name}:`, e)
      }
    }

    // 2. Delete from profiles (Primary FK anchor)
    const { error: profErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId)
    if (profErr) {
      console.error('[PURGE_FAULT] Profile deletion failed:', profErr)
      return res.status(500).json({ error: 'Profiles Integrity Violation', details: profErr.message, code: profErr.code })
    }

    // 3. Delete from Supabase Auth
    const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId)
    if (authErr && !authErr.message.includes('found')) {
      console.error('[PURGE_FAULT] Auth deletion failed:', authErr)
      return res.status(500).json({ error: 'Auth Handshake Failed', details: authErr.message })
    }

    return res.status(200).json({ success: true })

  } catch (err: any) {
    console.error('[DELETE_USER_FATAL]', err)
    return res.status(500).json({ error: 'Purge Matrix Fatal', details: err.message })
  }
}
