import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

// supabase client will be initialized inside handler to catch missing env vars

// Check if API response means "no data"
const isNoData = (data: any, keywords: string[]) => {
  if (!data) return true
  if (data?.error || data?.data?.error) return true
  if (data?.status === false) return true
  const str = JSON.stringify(data).toLowerCase()
  if (Array.isArray(data) && data.length === 0) return true
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true
  
  // Remove overly broad keywords from the raw string search
  const safeKeywords = keywords.filter(k => 
    k.toLowerCase() !== 'error' && k.toLowerCase() !== 'failed'
  );
  const allKeywords = [...safeKeywords, 'not available', 'no information found']
  return allKeywords.some(k => str.includes(k.toLowerCase()))
}

// Build final URL helper
const buildFinalUrl = (
  nodeUrl: string | null,
  apiKey: string | null, 
  baseUrl: string | null,
  nodeType: string,
  keyParam: string,
  inputParam: string,
  input: string
) => {
  if (nodeType === 'key' || (!nodeUrl && apiKey && baseUrl)) {
    const sep = baseUrl!.includes('?') ? '&' : '?'
    return `${baseUrl}${sep}${keyParam}=${apiKey}&${inputParam}=${encodeURIComponent(input)}`
  }
  return (nodeUrl || '')
    .replace('{term}', encodeURIComponent(input))
    .replace('{{input}}', encodeURIComponent(input))
    .replace('{input}', encodeURIComponent(input))
    .replace('{mobile}', encodeURIComponent(input))
    .replace('{query}', encodeURIComponent(input))
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const startTime = Date.now()
  const { nodeId, input, userId, caseId } = req.body

  if (!nodeId || !input) {
    return res.status(400).json({ error: 'Missing nodeId or input' })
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
    const { data: node, error } = await supabase
      .from('api_nodes')
      .select(`
        id, name, url, key, method, module, action,
        node_type, base_url, key_param, input_param,
        headers, body_template, auth_type,
        backup_key, backup_url, backup_base_url, credit_cost, no_data_keywords
      `)
      .eq('id', nodeId)
      .single()

    if (error || !node) {
      return res.status(404).json({ error: 'Node not found' })
    }

    const keywords = node.no_data_keywords || ['not found', 'no data', 'invalid', 'no result', '[]', '{}']
    
    // Primary call
    const primaryUrl = buildFinalUrl(
      node.url, node.key, node.base_url,
      node.node_type, node.key_param || 'key', 
      node.input_param || 'term', input
    )
    
    let finalData: any = null
    let shouldChargeCredits = true
    let latency = 0

    try {
      const primaryRes = await fetch(primaryUrl, { 
        method: node.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(node.auth_type === 'bearer' && node.key ? { 'Authorization': `Bearer ${node.key}` } : {}),
          ...(typeof node.headers === 'object' ? node.headers : {})
        }
      })
      finalData = await primaryRes.json()
      latency = Date.now() - startTime

      if (isNoData(finalData, keywords)) {
        // Try backup if available
        if (node.backup_key || node.backup_url) {
          const backupUrl = buildFinalUrl(
            node.backup_url || node.url,
            node.backup_key || node.key,
            node.backup_base_url || node.base_url,
            node.node_type,
            node.key_param || 'key',
            node.input_param || 'term',
            input
          )
          const backupRes = await fetch(backupUrl, { 
            method: node.method || 'GET',
            headers: {
              'Content-Type': 'application/json',
              ...(node.auth_type === 'bearer' && node.key ? { 'Authorization': `Bearer ${node.key}` } : {}),
              ...(typeof node.headers === 'object' ? node.headers : {})
            }
          })
          const backupData = await backupRes.json()
          latency = Date.now() - startTime

          if (isNoData(backupData, keywords)) {
            shouldChargeCredits = false
            await supabase.from('search_history').insert({
              user_id: userId,
              module: node.module,
              action: node.action,
              query: input,
              case_id: caseId || null,
              cost: 0,
              status: 'failed',
              node_id: nodeId,
              latency: latency,
              result_summary: { preview: 'No data found (Both primary & backup)', fields: 0 }
            })
            return res.status(200).json({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 })
          }
          finalData = backupData
        } else {
          shouldChargeCredits = false
          await supabase.from('search_history').insert({
            user_id: userId,
            module: node.module,
            action: node.action,
            query: input,
            case_id: caseId || null,
            cost: 0,
            status: 'failed',
            node_id: nodeId,
            latency: latency,
            result_summary: { preview: 'No data found', fields: 0 }
          })
          return res.status(200).json({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 })
        }
      }

      // Deduct credits only if real data returned
      if (shouldChargeCredits && userId && node.credit_cost > 0) {
        await supabase.rpc('deduct_credits', {
          p_user_id: userId,
          p_amount: node.credit_cost
        })
      }

      // Final log
      await supabase.from('search_history').insert({
        user_id: userId,
        module: node.module,
        action: node.action,
        query: input,
        case_id: caseId || null,
        cost: shouldChargeCredits ? (node.credit_cost || 0) : 0,
        status: 'success',
        node_id: nodeId,
        latency: latency,
        result_summary: {
          preview: JSON.stringify(finalData).substring(0, 300),
          fields: Object.keys(finalData?.data?.[0] || finalData || {}).length
        }
      })

      return res.status(200).json({ data: finalData, latency, nodeName: node.name, creditsCharged: shouldChargeCredits ? node.credit_cost : 0 })

    } catch (apiErr: any) {
      latency = Date.now() - startTime
      await supabase.from('search_history').insert({
        user_id: userId,
        module: node.module,
        action: node.action,
        query: input,
        case_id: caseId || null,
        cost: 0,
        status: 'failed',
        node_id: nodeId,
        latency: latency,
        result_summary: { preview: `Error: ${apiErr.message}`, fields: 0 }
      })
      return res.status(500).json({ error: apiErr.message })
    }

  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}

