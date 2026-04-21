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

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Missing environment variables.' })
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { level } = req.query

    let query = supabase.from('profiles').select('*').order('created_at', { ascending: false })
    
    if (level && level !== 'all') {
      query = query.eq('level', parseInt(level as string))
    }

    const { data, error } = await query
    if (error) throw error

    return res.status(200).json(data || [])
  } catch (err: any) {
    console.error('[API_LIST_SUBJECTS_FAULT]', err.message)
    return res.status(500).json({ error: err.message })
  }
}
