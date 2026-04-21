import { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { google } from 'googleapis'
import { Readable } from 'stream'
import fs from 'fs'
import path from 'path'

// Robust Double-Pass JSON Parser for environment fallback
const safeAuthParse = (str: string): any => {
  try {
    const cleaned = str.trim().replace(/^['"]|['"]$/g, '')
    const parsed = JSON.parse(cleaned)
    if (typeof parsed === 'string') return safeAuthParse(parsed)
    return parsed
  } catch (e) {
    try { return JSON.parse(str) } catch { return null }
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const googleCredsRaw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID

  if (!supabaseUrl || !supabaseServiceKey || !googleCredsRaw) {
    return res.status(500).json({ error: 'Missing environment variables.' })
  }

  try {
    const { file, fileName, email, docType } = req.body
    if (!file || !email) {
      return res.status(400).json({ error: 'Missing file or email' })
    }

    // 1. Setup Google Auth: Hybrid protocol (OAuth2 User-Mode OR Service Account)
    let auth
    const clientId = process.env.GOOGLE_CLIENT_ID
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN

    if (clientId && clientSecret && refreshToken) {
      const oauth2Client = new google.auth.OAuth2(clientId, clientSecret)
      oauth2Client.setCredentials({ refresh_token: refreshToken })
      auth = oauth2Client
    } else {
      let creds = null
      const credPath = path.resolve(process.cwd(), 'google-credentials.json')

      if (fs.existsSync(credPath)) {
        try {
          creds = JSON.parse(fs.readFileSync(credPath, 'utf8'))
        } catch (e) {
          console.warn('[AUTH_WARN] Failed to parse google-credentials.json, trying env fallback')
        }
      }

      if (!creds && googleCredsRaw) {
        creds = safeAuthParse(googleCredsRaw)
      }

      if (!creds || !creds.client_email || !creds.private_key) {
        throw new Error("CRITICAL DRIVE AUTH FAULT: Credentials incomplete. Please set GOOGLE_REFRESH_TOKEN for personal accounts.")
      }

      auth = new google.auth.JWT({
        email: creds.client_email,
        key: creds.private_key.replace(/\\n/g, '\n'),
        scopes: ['https://www.googleapis.com/auth/drive.file']
      })
      await auth.authorize()
    }

    const drive = google.drive({ version: 'v3', auth })

    // 2. Prepare File
    const base64Data = file.split(';base64,').pop()
    const buffer = Buffer.from(base64Data, 'base64')
    const bufferStream = new Readable()
    bufferStream.push(buffer)
    bufferStream.push(null)

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const username = email.split('@')[0]
    const driveFileName = `${username}-${docType || 'ID'}-${timestamp}`

    // 3. Upload to Drive
    const driveRes = await drive.files.create({
      requestBody: {
        name: driveFileName,
        parents: [folderId || ''],
      },
      media: {
        mimeType: 'application/octet-stream',
        body: bufferStream,
      },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    })

    const fileId = driveRes.data.id
    const webViewLink = driveRes.data.webViewLink

    // 4. Set permissions to anyone with link (view only)
    await drive.permissions.create({
      fileId: fileId || '',
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
      supportsAllDrives: true,
    })

    // 5. Update Supabase
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const { error: dbError } = await supabase
      .from('pending_registrations')
      .update({ 
        id_proof_url: webViewLink,
        id_proof_drive_id: fileId 
      })
      .eq('email', email)

    if (dbError) throw dbError

    return res.status(200).json({ success: true, fileId, link: webViewLink })
  } catch (err: any) {
    console.error('[API_UPLOAD_FAULT]', err.message)
    return res.status(500).json({ error: err.message })
  }
}
