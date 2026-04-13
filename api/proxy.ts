import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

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

  try {
    const { nodeId, input } = req.body

    if (!nodeId || !input) {
      return res.status(400).json({ error: 'Missing nodeId or input' })
    }

    const { data: node, error } = await supabase
      .from('api_nodes')
      .select(`
        url, key, method, name,
        node_type, base_url, key_param, input_param,
        headers, body_template, auth_type
      `)
      .eq('id', nodeId)
      .single()

    if (error || !node) {
      return res.status(404).json({ error: 'Node not found' })
    }

    let finalUrl = ''
    const method = node.method || 'GET'

    // Determine mode
    const isKeyMode = node.node_type === 'key' || 
                      (!node.url && node.key && node.base_url)

    if (isKeyMode) {
      // KEY MODE: build URL from parts
      const keyParam   = node.key_param   || 'key'
      const inputParam = node.input_param || 'term'
      const base       = node.base_url

      if (!base) {
        return res.status(400).json({
          error: 'Node is in key mode but base_url is missing. ' +
                 'Please add base_url in Supabase api_nodes table.'
        })
      }

      if (!node.key) {
        return res.status(400).json({
          error: 'Node is in key mode but key is missing. ' +
                 'Please add the API key in Supabase api_nodes table.'
        })
      }

      // Check if base_url already has query params
      const separator = base.includes('?') ? '&' : '?'
      finalUrl = `${base}${separator}${keyParam}=${encodeURIComponent(node.key)}&${inputParam}=${encodeURIComponent(input)}`

    } else {
      // URL MODE: replace placeholder in template
      if (!node.url) {
        return res.status(400).json({ error: 'Node has no url configured' })
      }

      finalUrl = node.url
        .replace('{term}',    encodeURIComponent(input))
        .replace('{{input}}', encodeURIComponent(input))
        .replace('{input}',   encodeURIComponent(input))
        .replace('{mobile}',  encodeURIComponent(input))
        .replace('{number}',  encodeURIComponent(input))
        .replace('{query}',   encodeURIComponent(input))
        .replace('{phone}',   encodeURIComponent(input))
    }

    // Build headers
    let fetchHeaders: Record<string, string> = {
      'Content-Type': 'application/json'
    }

    // If auth_type is bearer, add Authorization header
    if (node.auth_type === 'bearer' && node.key) {
      fetchHeaders['Authorization'] = `Bearer ${node.key}`
    }

    // Merge any custom headers from DB
    if (node.headers && typeof node.headers === 'object') {
      fetchHeaders = { ...fetchHeaders, ...node.headers }
    }

    const startTime = Date.now()

    const fetchOptions: RequestInit = {
      method,
      headers: fetchHeaders,
    }

    // For POST requests use body_template if provided
    if (method === 'POST' && node.body_template) {
      fetchOptions.body = node.body_template
        .replace('{term}',    input)
        .replace('{input}',   input)
        .replace('{mobile}',  input)
        .replace('{query}',   input)
    }

    const apiRes = await fetch(finalUrl, fetchOptions)
    const latency = Date.now() - startTime

    if (!apiRes.ok) {
      return res.status(apiRes.status).json({
        error: `API returned HTTP ${apiRes.status}`
      })
    }

    const data = await apiRes.json()
    return res.status(200).json({ data, latency, nodeName: node.name })

  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
