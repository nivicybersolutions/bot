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
    return res.status(500).json({ 
      error: 'Missing Supabase environment variables on Vercel.',
      details: 'Please ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in the Vercel dashboard.'
    })
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { data: history, error: hError } = await supabase
      .from('search_history')
      .select('*')
      .order('created_at', { ascending: true })

    if (hError) throw hError

    const { data: nodes, error: nError } = await supabase
      .from('api_nodes')
      .select('id')

    if (nError) throw nError

    const totalQueries = history.length
    const creditsUsed = history.reduce((acc: number, h: any) => acc + (h.cost || 0), 0)
    const securityFlags = history.filter((h: any) => h.status === 'failed').length
    const activeNodes = nodes.length

    // Fetch user roles
    const userIds = [...new Set(history.map((h: any) => h.user_id).filter(Boolean))]
    let roleMap: Record<string, string> = {}
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, role')
        .in('id', userIds)
      if (profiles) {
        profiles.forEach((p: any) => { roleMap[p.id] = p.role })
      }
    }

    const hours: Record<string, { active: number, error: number, latencySum: number, count: number }> = {}
    const modules: Record<string, number> = {}
    const roles: Record<string, number> = { 'Subject': 0, 'Officer': 0, 'Forensic': 0 }

    history.forEach((h: any) => {
      const date = new Date(h.created_at)
      const hour = `${date.getHours().toString().padStart(2, '0')}:00`

      if (!hours[hour]) hours[hour] = { active: 0, error: 0, latencySum: 0, count: 0 }
      if (h.status === 'success') hours[hour].active += 1
      else hours[hour].error += 1

      if (h.latency) {
        hours[hour].latencySum += h.latency
        hours[hour].count += 1
      }

      if (h.module) {
        modules[h.module] = (modules[h.module] || 0) + (h.cost || 0)
      }

      const role = roleMap[h.user_id] || 'Subject'
      if (role.toLowerCase().includes('forensic')) roles['Forensic'] += 1
      else if (role.toLowerCase().includes('admin')) roles['Officer'] += 1
      else roles['Subject'] += 1
    })

    const queryData = Object.keys(hours).map(h => ({
      time: h,
      active: hours[h].active,
      error: hours[h].error
    })).slice(-7)

    const latencyData = Object.keys(hours).map(h => ({
      time: h,
      ms: hours[h].count > 0 ? Math.round(hours[h].latencySum / hours[h].count) : 0
    })).slice(-7)

    const allocationData = Object.keys(modules).map((m, i) => ({
      module: m,
      credits: modules[m],
      color: i % 2 === 0 ? '#B0E4CC' : '#6c63ff'
    }))

    const relData = [
      { subject: 'Uptime', value: totalQueries > 0 ? Math.round((totalQueries - securityFlags) / totalQueries * 100) : 100, color: '#B0E4CC' },
      { subject: 'Accuracy', value: 92, color: '#6c63ff' },
      { subject: 'Speed', value: 85, color: '#B0E4CC' },
      { subject: 'Security', value: 99, color: '#6c63ff' },
      { subject: 'Stability', value: 90, color: '#B0E4CC' },
    ]

    const agentData = [
      { name: 'Subject', value: roles['Subject'], color: '#ffffff30' },
      { name: 'Officer', value: roles['Officer'], color: '#B0E4CC' },
      { name: 'Forensic', value: roles['Forensic'], color: '#6c63ff' },
    ]

    return res.status(200).json({
      summary: { totalQueries, activeNodes, securityFlags, creditsUsed },
      queryData,
      latencyData,
      allocationData,
      reliabilityData: relData,
      agentData
    })
  } catch (err: any) {
    console.error('Reports Stats Error:', err)
    return res.status(500).json({ error: err.message, stack: process.env.NODE_ENV === 'development' ? err.stack : undefined })
  }
}
