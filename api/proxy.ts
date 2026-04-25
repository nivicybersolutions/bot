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

  // Auto-inject key if present but not in URL template
  const hasKeyInUrl = resultUrl.toLowerCase().includes('key=') || 
                     resultUrl.toLowerCase().includes('api_key=') || 
                     resultUrl.toLowerCase().includes('token=') ||
                     resultUrl.includes('{key}') ||
                     resultUrl.includes('{api_key}') ||
                     resultUrl.includes('{token}');
                     
  if (apiKey && !hasKeyInUrl && nodeType !== 'key') {
    const separator = resultUrl.includes('?') ? '&' : '?';
    return `${resultUrl}${separator}${keyParam}=${safeKey}`;
  }

  return resultUrl;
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
    let primaryFailed = false

    // Resolve Body if POST
    let resolvedBody: string | undefined = undefined;
    if (node.method && node.method !== 'GET' && node.method !== 'HEAD' && node.body_template) {
      const safeKey = node.key ? encodeURIComponent(node.key) : '';
      resolvedBody = node.body_template
        .replace('{term}', input)
        .replace('{{input}}', input)
        .replace('{input}', input)
        .replace('{key}', safeKey)
        .replace('{api_key}', safeKey)
        .replace('{token}', safeKey);
    }

    const commonHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      ...(node.auth_type === 'bearer' && node.key ? { 'Authorization': `Bearer ${node.key}` } : {}),
      ...(node.auth_type === 'apikey' && node.key ? { 'apikey': node.key } : {}),
      ...(node.auth_type === 'x-api-key' && node.key ? { 'X-API-Key': node.key } : {}),
      ...(node.headers && typeof node.headers === 'object' ? node.headers : {})
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

    try {
      const primaryRes = await fetch(primaryUrl, { 
        method: node.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...commonHeaders
        },
        body: resolvedBody,
        signal: controller.signal
      })
      clearTimeout(timeout);

      const contentType = primaryRes.headers.get('content-type') || '';
      
      if (primaryRes.ok) {
        if (contentType.includes('application/json')) {
          finalData = await primaryRes.json()
        } else {
          const textData = await primaryRes.text();
          try {
            finalData = JSON.parse(textData);
          } catch {
            console.error(`[PROXY] Failed to parse response as JSON for nodeId ${nodeId}. Body starts with: ${textData.substring(0, 100)}`);
            primaryFailed = true;
          }
        }
      } else {
        const errText = await primaryRes.text().catch(() => 'No body');
        console.error(`[PROXY] Primary API Error ${primaryRes.status} for nodeId ${nodeId}:`, errText.substring(0, 200));
        primaryFailed = true;
      }
      
      latency = Date.now() - startTime

      if (primaryFailed || isNoData(finalData, keywords)) {
        // Try backup if available
        if (node.backup_key || node.backup_url) {
          console.log(`[PROXY] Primary returned no data. Attempting backup for nodeId: ${nodeId}`);
          const backupUrl = buildFinalUrl(
            node.backup_url || node.url,
            node.backup_key || node.key,
            node.backup_base_url || node.base_url,
            node.node_type,
            node.key_param || 'key',
            node.input_param || 'term',
            input
          )
          const backupController = new AbortController();
          const backupTimeout = setTimeout(() => backupController.abort(), 30000);
          
          const backupRes = await fetch(backupUrl, { 
            method: node.method || 'GET',
            headers: {
              'Content-Type': 'application/json',
              ...commonHeaders
            },
            body: resolvedBody,
            signal: backupController.signal
          })
          clearTimeout(backupTimeout);
          
          const backupContentType = backupRes.headers.get('content-type') || '';
          let backupData;

          if (backupRes.ok) {
            if (backupContentType.includes('application/json')) {
              backupData = await backupRes.json();
            } else {
              const bText = await backupRes.text();
              try {
                backupData = JSON.parse(bText);
              } catch {
                backupData = { error: 'Backup returned non-JSON' };
              }
            }
          } else {
            const bErrText = await backupRes.text().catch(() => 'No body');
            console.error(`[PROXY] Backup API Error ${backupRes.status} for nodeId ${nodeId}:`, bErrText.substring(0, 200));
            backupData = { error: `Backup failed with status ${backupRes.status}` };
          }

          latency = Date.now() - startTime

          if (isNoData(backupData, keywords)) {
            shouldChargeCredits = false
            try {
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
            } catch (e) { console.error('[PROXY] History log failed', e); }
            return res.status(200).json({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 })
          }
          finalData = backupData
        } else {
          shouldChargeCredits = false
          try {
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
          } catch (e) { console.error('[PROXY] History log failed', e); }
          return res.status(200).json({ noData: true, message: 'No intelligence found for this target.', creditsCharged: 0 })
        }
      }

      let creditWarning: string | null = null;
      // Deduct credits only if real data returned
      if (shouldChargeCredits && userId && node.credit_cost > 0) {
        try {
          const { error: deductError } = await supabase.rpc('deduct_credits', {
            p_user_id: userId,
            p_amount: node.credit_cost
          })
          if (deductError) throw deductError;
        } catch (e) { 
          console.error('[PROXY] Credit deduction failed', e);
          creditWarning = "Credit deduction failed. Please check balance.";
          // In a real app, you'd enqueue a reconciliation job here
        }
      }

      // Final log
      try {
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
      } catch (e) { console.error('[PROXY] Final history log failed', e); }

      return res.status(200).json({ 
        data: finalData, 
        latency, 
        nodeName: node.name, 
        creditsCharged: shouldChargeCredits ? node.credit_cost : 0,
        warning: creditWarning
      })

    } catch (apiErr: any) {
      latency = Date.now() - startTime
      console.error(`[PROXY] Global Fetch Exception for nodeId ${nodeId}:`, apiErr.message);
      
      try {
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
      } catch (e) { console.error('[PROXY] Error history log failed', e); }
      
      // Return a more user-friendly error instead of raw technical fault
      return res.status(500).json({ 
        error: 'Internal error contacting intelligence node', 
        nodeId: nodeId 
      })
    }

  } catch (err: any) {
    console.error('[PROXY] Outer Catch Fault:', err);
    return res.status(500).json({ error: 'Internal server error' })
  }
}



