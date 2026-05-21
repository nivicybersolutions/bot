import { Profile } from '../types/index.js';

/**
 * Formats user profile following the operational layout requirement.
 */
export function formatUserProfile(profile: Profile): string {
  const telegramId = profile.telegram_id || 'Not Linked';
  const phone = profile.phone ? `+91${profile.phone.replace(/^\+91/, '')}` : 'N/A';
  const email = profile.email || 'N/A';
  const name = profile.full_name || 'N/A';
  
  // Format role name
  const roleName = profile.role === 'law_enforcement' ? 'Law Enforcement Officer' 
    : profile.role === 'admin' ? 'Administrator'
    : profile.role === 'analyst' ? 'Analyst'
    : profile.role || 'Analyst';

  // Calculate validity
  const createdAt = profile.created_at ? new Date(profile.created_at) : new Date();
  const validityDate = new Date(createdAt);
  validityDate.setFullYear(validityDate.getFullYear() + 1); // 1 year validity default
  
  const now = new Date();
  const diffTime = validityDate.getTime() - now.getTime();
  const daysLeft = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

  return (
    `👤 *Your Profile on Cyber Chitragupta*\n\n` +
    `*Telegram User ID:* \`${telegramId}\`\n` +
    `*Mobile Number:* ${phone}\n` +
    `*Email Address:* ${email}\n\n` +
    `*Name:* ${name}\n` +
    `*Rank/Designation:* ${roleName}\n` +
    `*Department:* ${profile.department || 'Cyber Intelligence'}\n` +
    `*City:* Hyderabad\n` +
    `*State:* Telangana\n` +
    `*Country:* India\n\n` +
    `*Validity:* ${validityDate.getDate().toString().padStart(2, '0')}-${(validityDate.getMonth() + 1).toString().padStart(2, '0')}-${validityDate.getFullYear()}\n` +
    `*Days Left:* ${daysLeft}\n\n` +
    `*OSINT Credits:* ${profile.credits}/300\n` +
    `*Additional Credits:* 0/0\n\n` +
    `*RC Daily Counter:* 5\n` +
    `*Fastag Daily Counter:* 0\n\n` +
    `_Note: For support contact administrator._`
  );
}

/**
 * Formats a single item or key-value pair of data recursively
 */
function formatValue(key: string, val: any, indent: string = ''): string {
  const formattedKey = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  
  if (val === null || val === undefined) {
    return `${indent}▪️ *${formattedKey}:* _N/A_\n`;
  }
  
  if (typeof val === 'object') {
    if (Array.isArray(val)) {
      if (val.length === 0) return `${indent}▪️ *${formattedKey}:* _None_\n`;
      let res = `${indent}▪️ *${formattedKey}:*\n`;
      val.forEach((item, idx) => {
        if (typeof item === 'object') {
          res += `${indent}  *#${idx + 1}:*\n${formatValue('', item, indent + '    ')}`;
        } else {
          res += `${indent}  • ${item}\n`;
        }
      });
      return res;
    } else {
      let res = `${indent}▪️ *${formattedKey}:*\n`;
      Object.entries(val).forEach(([k, v]) => {
        res += formatValue(k, v, indent + '  ');
      });
      return res;
    }
  }

  // Formatting specific fields with emojis
  let emoji = '▪️';
  const lKey = key.toLowerCase();
  if (lKey.includes('name')) emoji = '👤';
  else if (lKey.includes('phone') || lKey.includes('mobile')) emoji = '📞';
  else if (lKey.includes('email')) emoji = '✉️';
  else if (lKey.includes('address') || lKey.includes('city') || lKey.includes('state')) emoji = '📍';
  else if (lKey.includes('amount') || lKey.includes('cost') || lKey.includes('credit')) emoji = '💳';
  else if (lKey.includes('status') || lKey.includes('state')) emoji = '⚙️';
  else if (lKey.includes('date') || lKey.includes('time')) emoji = '📅';

  return `${indent}${emoji} *${formattedKey}:* \`${val}\`\n`;
}

/**
 * Standardizes the layout of intelligence execution results.
 */
export function formatIntelligenceResult(
  subModuleName: string,
  data: any,
  creditsCharged: number,
  latency: number
): string {
  let body = '';
  
  if (typeof data === 'object' && data !== null) {
    // If it's a nested target, e.g. { success: true, data: { ... } } or { records: [...] }
    const rootData = data.data || data.records || data.results || data;
    
    if (Array.isArray(rootData)) {
      if (rootData.length === 0) {
        body = '_No records found matching query._\n';
      } else {
        rootData.slice(0, 10).forEach((record, index) => {
          body += `\n*Record #${index + 1}:*\n`;
          if (typeof record === 'object' && record !== null) {
            Object.entries(record).forEach(([k, v]) => {
              body += formatValue(k, v, '  ');
            });
          } else {
            body += `  • ${record}\n`;
          }
        });
        if (rootData.length > 10) {
          body += `\n_(Showing first 10 of ${rootData.length} records)_\n`;
        }
      }
    } else if (typeof rootData === 'object' && rootData !== null) {
      Object.entries(rootData).forEach(([k, v]) => {
        body += formatValue(k, v);
      });
    } else {
      body = `🔍 *Result:* \`${rootData}\`\n`;
    }
  } else {
    body = `🔍 *Result:* \`${data}\`\n`;
  }

  // Cut text to avoid Telegram 4096 character overflow
  if (body.length > 3500) {
    body = body.substring(0, 3500) + '\n\n⚠️ _[Payload Truncated due to size constraints]_';
  }

  return (
    `🛡️ *CYBER CHITRAGUPTA INTELLIGENCE HIT*\n` +
    `🤖 *Client:* Telegram SecurLink\n` +
    `📈 *Module:* ${subModuleName}\n` +
    `────────────────────────\n` +
    body +
    `────────────────────────\n` +
    `💳 *Credits Deducted:* ${creditsCharged} Credits\n` +
    `⚡ *Scan Latency:* ${latency}ms\n\n` +
    `🟢 _Session verified. Ledger updated._`
  );
}
