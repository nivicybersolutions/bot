import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Fallback chain: SUPABASE_URL → VITE_SUPABASE_URL
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('[SYSTEM_LOGS] Missing env vars. SUPABASE_URL:', !!process.env.SUPABASE_URL, 'VITE_SUPABASE_URL:', !!process.env.VITE_SUPABASE_URL, 'SERVICE_KEY:', !!supabaseServiceKey)
    return res.status(500).json({ 
      error: 'Server configuration error.',
      details: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in Vercel Environment Variables.'
    })
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { data: logs, error: logsError } = await supabase
      .from('search_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (logsError) {
      console.error('[SYSTEM_LOGS] Query error:', logsError.message)
      throw logsError
    }

    if (!logs || logs.length === 0) {
      return res.status(200).json({ data: [] })
    }

    // Extract unique user_ids
    const userIds = [...new Set(logs.map((l: any) => l.user_id).filter(Boolean))]

    let profilesDict: Record<string, any> = {}
    if (userIds.length > 0) {
      const { data: profiles, error: pError } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .in('id', userIds)

      if (!pError && profiles) {
        profiles.forEach((p: any) => { 
          profilesDict[p.id] = { full_name: p.full_name, role: p.role } 
        })
      }
    }

    const data = logs.map((log: any) => ({
      ...log,
      profiles: log.user_id && profilesDict[log.user_id]
        ? profilesDict[log.user_id]
        : null
    }))

    return res.status(200).json({ data })
  } catch (err: any) {
    console.error('[SYSTEM_LOGS] Fatal:', err.message)
    return res.status(500).json({ error: err.message })
  }
}
