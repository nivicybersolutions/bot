/**
 * Escapes HTML characters to prevent Telegram formatting parser crashes
 */
export function escapeHTML(text) {
    if (!text)
        return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
/**
 * Formats user profile following the operational layout requirement.
 */
export function formatUserProfile(profile) {
    const telegramId = escapeHTML(String(profile.telegram_id || 'Not Linked'));
    const phone = escapeHTML(profile.phone ? `+91${profile.phone.replace(/^\+91/, '')}` : 'N/A');
    const email = escapeHTML(profile.email || 'N/A');
    const name = escapeHTML(profile.full_name || 'N/A');
    // Format role name
    const roleName = escapeHTML(profile.role === 'law_enforcement' ? 'Law Enforcement Officer'
        : profile.role === 'admin' ? 'Administrator'
            : profile.role === 'analyst' ? 'Analyst'
                : profile.role || 'Analyst');
    const department = escapeHTML(profile.department || 'Cyber Intelligence');
    // Calculate validity
    const createdAt = profile.created_at ? new Date(profile.created_at) : new Date();
    const validityDate = new Date(createdAt);
    validityDate.setFullYear(validityDate.getFullYear() + 1); // 1 year validity default
    const now = new Date();
    const diffTime = validityDate.getTime() - now.getTime();
    const daysLeft = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    return (`👤 <b>Your Profile on Cyber Chitragupta</b>\n\n` +
        `<b>Telegram User ID:</b> <code>${telegramId}</code>\n` +
        `<b>Mobile Number:</b> ${phone}\n` +
        `<b>Email Address:</b> ${email}\n\n` +
        `<b>Name:</b> ${name}\n` +
        `<b>Rank/Designation:</b> ${roleName}\n` +
        `<b>Department:</b> ${department}\n` +
        `<b>City:</b> Hyderabad\n` +
        `<b>State:</b> Telangana\n` +
        `<b>Country:</b> India\n\n` +
        `<b>Validity:</b> ${validityDate.getDate().toString().padStart(2, '0')}-${(validityDate.getMonth() + 1).toString().padStart(2, '0')}-${validityDate.getFullYear()}\n` +
        `<b>Days Left:</b> ${daysLeft}\n\n` +
        `<b>OSINT Credits:</b> ${profile.credits}/300\n` +
        `<b>Additional Credits:</b> 0/0\n\n` +
        `<b>RC Daily Counter:</b> 5\n` +
        `<b>Fastag Daily Counter:</b> 0\n\n` +
        `<i>Note: For support contact administrator.</i>`);
}
/**
 * Formats a single item or key-value pair of data recursively
 */
function formatValue(key, val, indent = '') {
    const formattedKey = escapeHTML(key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
    if (val === null || val === undefined) {
        return `${indent}▪️ <b>${formattedKey}:</b> <i>N/A</i>\n`;
    }
    if (typeof val === 'object') {
        if (Array.isArray(val)) {
            if (val.length === 0)
                return `${indent}▪️ <b>${formattedKey}:</b> <i>None</i>\n`;
            let res = `${indent}▪️ <b>${formattedKey}:</b>\n`;
            val.forEach((item, idx) => {
                if (typeof item === 'object') {
                    res += `${indent}  <b>#${idx + 1}:</b>\n${formatValue('', item, indent + '    ')}`;
                }
                else {
                    res += `${indent}  • ${escapeHTML(String(item))}\n`;
                }
            });
            return res;
        }
        else {
            let res = `${indent}▪️ <b>${formattedKey}:</b>\n`;
            Object.entries(val).forEach(([k, v]) => {
                res += formatValue(k, v, indent + '  ');
            });
            return res;
        }
    }
    // Formatting specific fields with emojis
    let emoji = '▪️';
    const lKey = key.toLowerCase();
    if (lKey.includes('name'))
        emoji = '👤';
    else if (lKey.includes('phone') || lKey.includes('mobile'))
        emoji = '📞';
    else if (lKey.includes('email'))
        emoji = '✉️';
    else if (lKey.includes('address') || lKey.includes('city') || lKey.includes('state'))
        emoji = '📍';
    else if (lKey.includes('amount') || lKey.includes('cost') || lKey.includes('credit'))
        emoji = '💳';
    else if (lKey.includes('status') || lKey.includes('state'))
        emoji = '⚙️';
    else if (lKey.includes('date') || lKey.includes('time'))
        emoji = '📅';
    return `${indent}${emoji} <b>${formattedKey}:</b> <code>${escapeHTML(String(val))}</code>\n`;
}
/**
 * Standardizes the layout of intelligence execution results.
 */
export function formatIntelligenceResult(subModuleName, data, creditsCharged, latency) {
    let body = '';
    const safeSubModuleName = escapeHTML(subModuleName);
    if (typeof data === 'object' && data !== null) {
        const rootData = data.data || data.records || data.results || data;
        if (Array.isArray(rootData)) {
            if (rootData.length === 0) {
                body = '<i>No records found matching query.</i>\n';
            }
            else {
                rootData.slice(0, 10).forEach((record, index) => {
                    body += `\n<b>Record #${index + 1}:</b>\n`;
                    if (typeof record === 'object' && record !== null) {
                        Object.entries(record).forEach(([k, v]) => {
                            body += formatValue(k, v, '  ');
                        });
                    }
                    else {
                        body += `  • ${escapeHTML(String(record))}\n`;
                    }
                });
                if (rootData.length > 10) {
                    body += `\n<i>(Showing first 10 of ${rootData.length} records)</i>\n`;
                }
            }
        }
        else if (typeof rootData === 'object' && rootData !== null) {
            Object.entries(rootData).forEach(([k, v]) => {
                body += formatValue(k, v);
            });
        }
        else {
            body = `🔍 <b>Result:</b> <code>${escapeHTML(String(rootData))}</code>\n`;
        }
    }
    else {
        body = `🔍 <b>Result:</b> <code>${escapeHTML(String(data))}</code>\n`;
    }
    // Cut text to avoid Telegram 4096 character overflow
    if (body.length > 3500) {
        body = body.substring(0, 3500) + '\n\n⚠️ <i>[Payload Truncated due to size constraints]</i>';
    }
    return (`🛡️ <b>CYBER CHITRAGUPTA INTELLIGENCE HIT</b>\n` +
        `🤖 <b>Client:</b> Telegram SecurLink\n` +
        `📈 <b>Module:</b> ${safeSubModuleName}\n` +
        `────────────────────────\n` +
        body +
        `────────────────────────\n` +
        `💳 <b>Credits Deducted:</b> ${creditsCharged} Credits\n` +
        `⚡ <b>Scan Latency:</b> ${latency}ms\n\n` +
        `🟢 <i>Session verified. Ledger updated.</i>`);
}
