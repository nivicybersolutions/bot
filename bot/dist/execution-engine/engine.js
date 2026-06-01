import { supabase } from '../database/supabase.js';
/**
 * Detects input type for tracking purposes
 */
function detectInputType(input) {
    const str = String(input).trim();
    const upperStr = str.toUpperCase();
    if (/^\d{10,12}$/.test(str) || /^[\d+ ]+$/.test(str))
        return 'phone';
    if (str.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str))
        return 'email';
    if (/^[a-zA-Z0-9.-]+@[a-zA-Z0-9.-]+$/.test(str))
        return 'upi';
    if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-/.test(str))
        return 'uuid';
    if (/^[A-Z]{2}\d{2}[A-Z]{1,2}\d{4}$/.test(upperStr))
        return 'vehicle';
    if (/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(upperStr))
        return 'gst';
    return 'general';
}
/**
 * Builds final query URL with parameter placeholders resolved
 */
function buildFinalUrl(node, input) {
    const safeInput = encodeURIComponent(input);
    const safeKey = node.key ? encodeURIComponent(node.key) : '';
    const isKeyMode = node.node_type === 'key' || (!node.url && node.key && node.base_url);
    if (isKeyMode && node.base_url) {
        const separator = node.base_url.includes('?') ? '&' : '?';
        return `${node.base_url}${separator}${node.key_param || 'key'}=${safeKey}&${node.input_param || 'term'}=${safeInput}`;
    }
    if (!node.url)
        return '';
    let url = node.url
        .replace(/\{input\}|\{\{input\}\}|\{term\}|\{mobile\}|\{query\}|\{phone\}/g, safeInput)
        .replace(/\{key\}|\{api_key\}|\{token\}/g, safeKey);
    const hasKeyInUrl = /key=|api_key=|token=|\{key\}|{api_key}|{token}/i.test(url);
    if (node.key && !hasKeyInUrl) {
        const separator = url.includes('?') ? '&' : '?';
        url += `${separator}${node.key_param || 'key'}=${safeKey}`;
    }
    return url.replace(/([^:])\/\//g, '$1/');
}
/**
 * Analyzes response payload to determine if it is empty/no-hit
 */
function isNoData(data, keywords = []) {
    if (!data)
        return true;
    if (data?.error || data?.status === false || data?.success === false) {
        const msg = (data?.message || data?.error || "").toLowerCase();
        if (msg.includes('not found') || msg.includes('no data') || msg.includes('does not exist'))
            return true;
        return false;
    }
    // Explicit empty checks
    if (Array.isArray(data) && data.length === 0)
        return true;
    if (data?.data && Array.isArray(data.data) && data.data.length === 0)
        return true;
    if (typeof data === 'object' && data !== null && Object.keys(data).length === 0)
        return true;
    if (data?.data && typeof data.data === 'object' && data.data !== null && Object.keys(data.data).length === 0)
        return true;
    const str = JSON.stringify(data).toLowerCase();
    // Filter out any '[]' or '{}' placeholders configured in database keywords
    const cleanKeywords = keywords.filter(k => k !== '[]' && k !== '{}');
    const markers = [...cleanKeywords, 'not available', 'no information found', 'record not found', 'no data found'];
    return markers.some(k => str.includes(k.toLowerCase()));
}
/**
 * Core Node Execution Rest Proxy
 */
async function executeNode(node, input) {
    const startTime = Date.now();
    const method = node.method || 'GET';
    const normalizedInput = input.trim();
    // FIX 3: Log the exact input value arriving at the node executor
    console.log(`[ENGINE_INPUT] Node: "${node.name}" | Raw input: "${input}" | Normalized: "${normalizedInput}"`);
    try {
        const finalUrl = buildFinalUrl(node, normalizedInput);
        if (!finalUrl)
            throw new Error('MALFORMED_URL: Node config missing URL/BaseURL');
        console.log(`[BOT_HANDSHAKE] Executing REST Proxy: ${node.name} -> ${finalUrl}`);
        const fetchHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"Windows"'
        };
        // SECURE AUTH PROXIFICATION
        const authType = String(node.auth_type || '').toLowerCase();
        if (authType === 'bearer' && node.key) {
            fetchHeaders['Authorization'] = `Bearer ${node.key}`;
        }
        else if (authType === 'x-api-key' && node.key) {
            fetchHeaders['X-API-Key'] = node.key;
        }
        else if (authType === 'apikey' && node.key) {
            fetchHeaders['apikey'] = node.key;
        }
        if (node.headers) {
            try {
                const customHeaders = typeof node.headers === 'string' ? JSON.parse(node.headers) : node.headers;
                Object.entries(customHeaders).forEach(([k, v]) => {
                    fetchHeaders[k] = String(v).replace(/\{key\}|\{token\}|\{api_key\}/g, node.key || '');
                });
            }
            catch (e) {
                console.warn("[BOT_SERVER] Custom headers parse fault:", e.message);
            }
        }
        const fetchOptions = {
            method,
            headers: fetchHeaders,
            signal: AbortSignal.timeout(30000)
        };
        if (method === 'POST' && node.body_template) {
            fetchOptions.body = node.body_template
                .replace(/\{term\}|\{input\}|\{mobile\}|\{query\}|\{phone\}/g, input)
                .replace(/\{key\}|\{api_key\}|\{token\}/g, node.key || '');
        }
        let response;
        let attempts = 0;
        const maxAttempts = 2;
        while (attempts < maxAttempts) {
            try {
                response = await fetch(finalUrl, fetchOptions);
                break;
            }
            catch (fetchErr) {
                attempts++;
                console.error(`[BOT_HANDSHAKE_FAULT] Attempt ${attempts}/${maxAttempts} failed for ${finalUrl.split('?')[0]}:`, fetchErr.message);
                if (attempts >= maxAttempts) {
                    if (node.backup_url || node.backup_key) {
                        console.log(`[BOT_SERVER] Network Fault. Attempting backup node...`);
                        const backupNode = {
                            ...node,
                            url: node.backup_url || node.url,
                            key: node.backup_key || node.key,
                            base_url: node.backup_base_url || node.base_url
                        };
                        return executeNode(backupNode, normalizedInput);
                    }
                    return { error: `NETWORK_FAULT: ${fetchErr.message}`, latency: Date.now() - startTime };
                }
                await new Promise(r => setTimeout(r, 1000));
            }
        }
        const latency = Date.now() - startTime;
        if (!response) {
            return { error: 'No response received from target', latency };
        }
        const text = await response.text().catch(() => "");
        if (!response.ok) {
            console.warn(`[BOT_HANDSHAKE_FAIL] Upstream HTTP ${response.status} from ${finalUrl.split('?')[0]}`);
            // Self-healing: if +91 failed, try raw input
            if (normalizedInput.startsWith('+91') && (response.status === 502 || response.status === 404 || response.status === 429)) {
                console.log(`[BOT_SERVER] Regional format failed (HTTP ${response.status}). Retrying raw input: ${input.trim()}`);
                return executeNode({ ...node, status: 'CONNECTED' }, input.trim());
            }
            if (node.backup_url || node.backup_key) {
                console.log(`[BOT_SERVER] Primary HTTP ${response.status}. Attempting backup node...`);
                const backupNode = {
                    ...node,
                    url: node.backup_url || node.url,
                    key: node.backup_key || node.key,
                    base_url: node.backup_base_url || node.base_url
                };
                return executeNode(backupNode, normalizedInput);
            }
            return { error: `HTTP ${response.status} (${text.substring(0, 100) || "Unknown Error"})`, latency };
        }
        let data;
        try {
            data = JSON.parse(text);
        }
        catch (e) {
            const start = text.indexOf('{'), end = text.lastIndexOf('}');
            if (start !== -1 && end !== -1) {
                data = JSON.parse(text.substring(start, end + 1));
            }
            else {
                throw new Error('INVALID_RESPONSE: Node returned non-JSON payload.');
            }
        }
        if (isNoData(data, node.no_data_keywords || [])) {
            if (node.backup_url || node.backup_key) {
                console.log(`[BOT_SERVER] Primary returned empty data. Attempting backup node...`);
                const backupNode = {
                    ...node,
                    url: node.backup_url || node.url,
                    key: node.backup_key || node.key,
                    base_url: node.backup_base_url || node.base_url
                };
                return executeNode(backupNode, normalizedInput);
            }
        }
        return { data, latency };
    }
    catch (err) {
        return { error: err.message, latency: Date.now() - startTime };
    }
}
/**
 * Main Centralized Execution Orchestrator
 */
export async function executeIntelligenceQuery(profile, moduleLabel, subModuleName, input) {
    try {
        // 1. Fetch the active API Node
        const { data: node, error: nodeErr } = await supabase
            .from('api_nodes')
            .select('*')
            .ilike('module', `%${moduleLabel.trim()}%`)
            .ilike('action', `%${subModuleName.trim()}%`)
            .eq('status', 'CONNECTED')
            .maybeSingle();
        if (nodeErr || !node) {
            console.error(`[ENGINE_ERROR] API Node for ${moduleLabel} -> ${subModuleName} not found or active.`);
            return { success: false, error: 'Intelligence Node offline or unavailable', creditsCharged: 0, latency: 0 };
        }
        // 2. Resolve cost
        let creditCost = Number(node.credit_cost) || 0;
        // Look up sub_modules table to verify cost if configured there
        const { data: modRow } = await supabase
            .from('modules')
            .select('id')
            .ilike('label', `%${moduleLabel.trim()}%`)
            .maybeSingle();
        if (modRow?.id) {
            const { data: sm } = await supabase
                .from('sub_modules')
                .select('cost')
                .eq('module_id', modRow.id)
                .ilike('name', `%${subModuleName.trim()}%`)
                .maybeSingle();
            if (sm && typeof sm.cost === 'number') {
                creditCost = sm.cost;
            }
        }
        // 3. Balance verification
        if (profile.credits < creditCost) {
            return { success: false, error: 'Insufficient credits for this intelligence scan', creditsCharged: 0, latency: 0 };
        }
        // 4. Input detection
        const inputType = detectInputType(input);
        // 5. Execute API
        const result = await executeNode(node, input);
        if (result.error) {
            return { success: false, error: `Upstream Neural Fault: ${result.error}`, creditsCharged: 0, latency: result.latency };
        }
        // 6. Check for empty results
        const noData = isNoData(result.data, node.no_data_keywords || []);
        if (noData) {
            return { success: false, error: 'NO_DATA: No intelligence resolved for the target query.', creditsCharged: 0, latency: result.latency };
        }
        // 7. Deduct credits
        let creditsCharged = 0;
        if (creditCost > 0) {
            const { error: deductErr } = await supabase.rpc('deduct_credits', {
                p_user_id: profile.id,
                p_amount: creditCost
            });
            if (deductErr) {
                console.error(`[ENGINE_CREDIT_FAULT] Failed to deduct credits:`, deductErr.message);
                return { success: false, error: 'Transaction ledger sync failed', creditsCharged: 0, latency: result.latency };
            }
            creditsCharged = creditCost;
        }
        // 8. Log to search_history
        const safeQuery = input.trim();
        const safePreview = `Target: ${safeQuery.substring(0, 4)}...${safeQuery.slice(-2)}`;
        await supabase.from('search_history').insert({
            user_id: profile.id,
            module: node.module,
            action: node.action,
            query: safeQuery,
            case_id: null,
            cost: creditsCharged,
            status: 'success',
            node_id: node.id,
            latency: result.latency,
            ip_address: 'telegram',
            mac_address: String(profile.telegram_id || 'UNKNOWN'),
            result_summary: { preview: safePreview, type: inputType, pii_masked: false }
        });
        return {
            success: true,
            data: result.data,
            creditsCharged,
            latency: result.latency
        };
    }
    catch (err) {
        console.error('[ENGINE_FATAL_ERROR]', err.message);
        return { success: false, error: 'Internal Central Engine Fault', creditsCharged: 0, latency: 0 };
    }
}
