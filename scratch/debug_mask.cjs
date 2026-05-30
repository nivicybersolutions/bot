const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

function maskEmail(email) {
  if (!email) return '';
  const idx = email.indexOf('@');
  if (idx <= 0) return email;
  const local = email.substring(0, idx);
  const domain = email.substring(idx);
  const prefix = local.length > 2 ? local.substring(0, 2) : local;
  return `${prefix}***${domain}`;
}

function maskPhone(phone) {
  if (!phone) return '';
  const str = String(phone).trim();
  if (str.length <= 4) {
    return str.substring(0, 2) + '****';
  }
  return str.substring(0, 2) + '******' + str.substring(str.length - 2);
}

async function test() {
  const { data, error } = await supabase.from('profiles').select('*');
  if (error) {
    console.error(error);
    return;
  }
  console.log(`Fetched ${data.length} profiles.`);
  for (const p of data) {
    try {
      console.log(`Masking email for ${p.full_name}: raw="${p.email}"`);
      const me = maskEmail(p.email);
      console.log(`Masked email: "${me}"`);
      console.log(`Masking phone for ${p.full_name}: raw="${p.phone}"`);
      const mp = maskPhone(p.phone);
      console.log(`Masked phone: "${mp}"`);
    } catch (e) {
      console.error(`CRASH for user ${p.full_name}:`, e);
    }
  }
}
test();
