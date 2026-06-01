async function testWebhook() {
  console.log('=== Testing /api/telegram/webhook ===');
  try {
    const res = await fetch('https://osint.cyberchitragupta.com/api/telegram/webhook');
    console.log('Status:', res.status);
    const body = await res.text();
    console.log('Body:', body);
  } catch (err) {
    console.error('Error:', err.message);
  }
  
  console.log('\n=== Testing /api/health ===');
  try {
    const res = await fetch('https://osint.cyberchitragupta.com/api/health');
    console.log('Status:', res.status);
    const body = await res.text();
    console.log('Body:', body);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

testWebhook();
