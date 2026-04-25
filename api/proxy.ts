import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

// Check if API response means "no data"
const isNoData = (data: any, keywords: string[]) => {
  if (!data) return true
  if (data?.error || data?.data?.error) return true
  if (data?.status === false) return true
  const str = JSON.stringify(data).toLowerCase()
  if (Array.isArray(data) && data.length === 0) return true
  if (data?.data && Array.isArray(data.data) && data.data.length === 0) return true
  
  const safeKeywords = keywords.filter(k => 
    k.toLowerCase() !== 'error' && k.toLowerCase() !== 'failed'
  );
  const allKeywords = [...safeKeywords, 'not available', 'no information found']
  return allKeywords.some(k => str.includes(k.toLowerCase()))
}

const buildFinalUrl = (
  nodeUrl: string | null,
  apiKey: string | null, 
  baseUrl: string | null,
  nodeType: string,
  keyParam: string,
  inputParam: string,
  input: string
) => {
  const safeInput = encodeURIComponent(input);
  const safeKey = apiKey ? encodeURIComponent(apiKey) : '';

  if (nodeType === 'key' || (!nodeUrl && apiKey && baseUrl)) {
    if (!baseUrl) return nodeUrl || '';
    const sep = baseUrl.includes('?') ? '&' : '?'
    return `${baseUrl}${sep}${keyParam}=${safeKey}&${inputParam}=${safeInput}`
  }
  
  const resultUrl = (nodeUrl || '')
    .replace('{term}', safeInput)
    .replace('{{input}}', safeInput)
    .replace('{input}', safeInput)
    .replace('{mobile}', safeInput)
    .replace('{query}', safeInput)
    .replace('{key}', safeKey)
    .replace('{api_key}', safeKey)
    .replace('{token}', safeKey);

  // FIX: Inspect original nodeUrl instead of resultUrl to detect placeholders
  const hasKeyInUrl = (nodeUrl || '').toLowerCase().includes('{key}') || 
                     (nodeUrl || '').toLowerCase().includes('{api_key}') || 
                     (nodeUrl || '').toLowerCase().includes('{token}') ||
                     resultUrl.toLowerCase().includes('key=') || 
                     resultUrl.toLowerCase().includes('api_key=') || 
                     resultUrl.toLowerCase().includes('token=');
                     
  if (apiKey && !hasKeyInUrl && nodeType !== 'key') {
    const separator = resultUrl.includes('?') ? '&' : '?';
    return `${resultUrl}${separator}${keyParam}=${safeKey}`;
  }

  return resultUrl;
}

const resolveBody = (template: string | null, input: string, apiKey: string | null) => {
  if (!template) return undefined;
  const safeKey = apiKey ? encodeURIComponent(apiKey) : '';
  return template
    .replace('{term}', input)
    .replace('{{input}}', input)
    .replace('{input}', input)
    .replace('{key}', safeKey)
    .replace('{api_key}', safeKey)
    .replace('{token}', safeKey);
}

const buildHeaders = (baseHeaders: any, authType: string | null, key: string | null) => {
  return {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    ...(authType === 'bearer' && key ? { 'Authorization': `Bearer ${key}` } : {}),
    ...(authType === 'apikey' && key ? { 'apikey': key } : {}),
    ...(authType === 'x-api-key' && key ? { 'X-API-Key': key } : {}),
    ...(baseHeaders && typeof baseHeaders === 'object' ? baseHeaders : {})
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const startTime = Date.now()
  const { nodeId, input, userId, caseId } = req.body

  if (!nodeId || !input) return res.status(400).json({ error: 'Missing nodeId or input' })

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Supabase configuration error' })
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  try {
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

    if (error || !node) return res.status(404).json({ error: 'Node not found' })

    const keywords = node.no_data_keywords || ['not found', 'no data', 'invalid', 'no result', '[]', '{}']
    
    // Primary Request Config
    const primaryUrl = buildFinalUrl(
      node.url, node.key, node.base_url,
      node.node_type, node.key_param || 'key', 
      node.input_param || 'term', input
    )
    const primaryHeaders = buildHeaders(node.headers, node.auth_type, node.key);
    const primaryBody = resolveBody(node.body_template, input, node.key);
    
    let finalData: any = null
    let shouldChargeCredits = true
    let latency = 0
    let primaryFailed = false

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
      const primaryRes = await fetch(primaryUrl, { 
        method: node.method || 'GET',
        headers: { 'Content-Type': 'application/json', ...primaryHeaders },
        body: primaryBody,
        signal: controller.signal
      })
      clearTimeout(timeout);

      if (primaryRes.ok) {
        const contentType = primaryRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          finalData = await primaryRes.json()
        } else {
          const textData = await primaryRes.text();
          try { finalData = JSON.parse(textData); } catch { primaryFailed = true; }
        }
      } else {
        primaryFailed = true;
      }
      
      latency = Date.now() - startTime

      // Failover to Backup
      if (primaryFailed || isNoData(finalData, keywords)) {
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
          
          // FIX: Rebuild backup-specific headers and body
          const backupHeaders = buildHeaders(node.headers, node.auth_type, node.backup_key || node.key);
          const backupBody = resolveBody(node.body_template, input, node.backup_key || node.key);

          const backupController = new AbortController();
          const backupTimeout = setTimeout(() => backupController.abort(), 30000);
          
          const backupRes = await fetch(backupUrl, { 
            method: node.method || 'GET',
            headers: { 'Content-Type': 'application/json', ...backupHeaders },
            body: backupBody,
            signal: backupController.signal
          })
          clearTimeout(backupTimeout);
          
          let backupData;
          if (backupRes.ok) {
            const bType = backupRes.headers.get('content-type') || '';
            if (bType.includes('application/json')) {
              backupData = await backupRes.json();
            } else {
              try { backupData = JSON.parse(await backupRes.text()); } catch { backupData = { error: 'Invalid JSON' }; }
            }
          } else {
            backupData = { error: 'Backup failed' };
          }

          latency = Date.now() - startTime
          if (isNoData(backupData, keywords)) {
            shouldChargeCredits = false
            await supabase.from('search_history').insert({
              user_id: userId, module: node.module, action: node.action, query: input,
              case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
              latency: latency, result_summary: { preview: 'No data (Primary & Backup)', fields: 0 }
            })
            return res.status(200).json({ noData: true, message: 'No intelligence found.', creditsCharged: 0 })
          }
          finalData = backupData
        } else {
          shouldChargeCredits = false
          await supabase.from('search_history').insert({
            user_id: userId, module: node.module, action: node.action, query: input,
            case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
            latency: latency, result_summary: { preview: 'No data found', fields: 0 }
          })
          return res.status(200).json({ noData: true, message: 'No intelligence found.', creditsCharged: 0 })
        }
      }

      // FIX: Atomic Credit Deduction with Hard Fail
      if (shouldChargeCredits && userId && node.credit_cost > 0) {
        const { error: deductError } = await supabase.rpc('deduct_credits', {
          p_user_id: userId,
          p_amount: node.credit_cost
        })
        if (deductError) {
          console.error('[PROXY] Credit deduction failed:', deductError);
          return res.status(402).json({ error: 'Insufficient credits or deduction failed. Request aborted.' });
        }
      }

      // Final History Log
      await supabase.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input,
        case_id: caseId || null, cost: shouldChargeCredits ? (node.credit_cost || 0) : 0,
        status: 'success', node_id: nodeId, latency: latency,
        result_summary: {
          preview: JSON.stringify(finalData).substring(0, 300),
          fields: Object.keys(finalData?.data?.[0] || finalData || {}).length
        }
      })

      return res.status(200).json({ 
        data: finalData, 
        latency, 
        nodeName: node.name, 
        creditsCharged: shouldChargeCredits ? node.credit_cost : 0 
      })

    } catch (apiErr: any) {
      latency = Date.now() - startTime
      await supabase.from('search_history').insert({
        user_id: userId, module: node.module, action: node.action, query: input,
        case_id: caseId || null, cost: 0, status: 'failed', node_id: nodeId,
        latency: latency, result_summary: { preview: `Fetch Error: ${apiErr.message}`, fields: 0 }
      })
      return res.status(500).json({ error: 'Failed to contact intelligence node' })
    }
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal server error' })
  }
}
