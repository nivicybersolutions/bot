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

  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ 
      error: 'Missing Supabase environment variables on Vercel.',
      details: 'Please ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in the Vercel dashboard.'
    })
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { data: logs, error: logsError } = await supabase
      .from('search_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (logsError) throw logsError

    // Extract unique user_ids
    const userIds = [...new Set(logs.map((l: any) => l.user_id).filter(Boolean))]

    let profilesDict: Record<string, string> = {}
    if (userIds.length > 0) {
      const { data: profiles, error: pError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', userIds)

      if (!pError && profiles) {
        profiles.forEach((p: any) => { profilesDict[p.id] = p.full_name })
      }
    }

    const data = logs.map((log: any) => ({
      ...log,
      profiles: log.user_id && profilesDict[log.user_id]
        ? { full_name: profilesDict[log.user_id] }
        : null
    }))

    return res.status(200).json({ data })
  } catch (err: any) {
    console.error('System Logs Error:', err)
    return res.status(500).json({ error: err.message })
  }
}
