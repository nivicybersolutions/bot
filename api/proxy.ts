import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { nodeUrl, input } = req.body;

    if (!nodeUrl || !input) {
      return res.status(400).json({ error: 'Missing nodeUrl or input' });
    }

    // Replace template placeholders with encoded input
    const finalUrl = nodeUrl
      .replace('{term}', encodeURIComponent(input))
      .replace('{{input}}', encodeURIComponent(input))
      .replace('{input}', encodeURIComponent(input));

    console.log(`[VERCEL_PROXY] Secure Handshake: ${finalUrl.split('?')[0]}`);

    const startTime = Date.now();
    const apiRes = await fetch(finalUrl);
    const latency = Date.now() - startTime;

    if (!apiRes.ok) {
       // We still want to return the structured error if possible
       const errorText = await apiRes.text();
       try {
         const errorJson = JSON.parse(errorText);
         return res.status(apiRes.status).json({ data: errorJson, latency });
       } catch {
         return res.status(apiRes.status).json({ error: `API returned ${apiRes.status}`, text: errorText });
       }
    }

    const data = await apiRes.json();
    
    // Return the same structure as local proxy for frontend compatibility
    return res.status(200).json({ data, latency });

  } catch (err: any) {
    console.error("[VERCEL_PROXY_FAULT]", err.message);
    return res.status(500).json({ error: err.message });
  }
}
