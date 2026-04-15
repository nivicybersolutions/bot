import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const { email, password, full_name, phone, role, ncs_id, id_proof_url } = req.body

    if (!email || !password) {
      return res.status(400).json({ error: 'Missing email or password' })
    }

    const { data: pData, error: pError } = await supabase
      .from('pending_registrations')
      .insert({
        email,
        password,
        full_name,
        phone,
        role: role || 'student',
        ncs_id: ncs_id || null,
        id_proof_url: id_proof_url || null
      })
      .select()
      .single()

    if (pError) throw pError

    return res.status(200).json({ success: true, user: { id: pData?.id, email } })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
