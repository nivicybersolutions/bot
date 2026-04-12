import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: ['.env.local', '.env'] });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function syncNodes() {
  console.log('Syncing API Nodes with new ZEPH-GY74H key...');
  
  const { data: nodes, error: fetchError } = await supabase
    .from('api_nodes')
    .select('*');

  if (fetchError) {
    console.error('Fetch error:', fetchError);
    return;
  }

  for (const node of nodes) {
    if (node.url.includes('zephrexdigital.site')) {
      const updatedUrl = node.url.replace(/key=ZEPH-[^&]*/, 'key=ZEPH-GY74H');
      const updatedKey = node.key ? 'ZEPH-GY74H' : node.key;
      
      console.log(`Updating node: ${node.name} (${node.id})`);
      const { error: updateError } = await supabase
        .from('api_nodes')
        .update({ url: updatedUrl, key: updatedKey })
        .eq('id', node.id);
        
      if (updateError) console.error(`Error updating ${node.id}:`, updateError);
      else console.log(`Successfully updated ${node.id}`);
    }
  }
}

syncNodes();
