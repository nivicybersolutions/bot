async function testUpstream() {
  const url = 'https://leakinfoapi.noobgamingv40.workers.dev/api?key=Xy8kL9mN2pQr5tUv&type=leakk&term=919848394603';
  console.log(`Probing upstream URL: ${url}`);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'
      }
    });

    console.log(`Status: ${res.status} ${res.statusText}`);
    console.log(`Response Headers:`, Object.fromEntries(res.headers.entries()));
    const body = await res.text();
    console.log(`Body:`, body);
  } catch (err) {
    console.error('Fetch error:', err.message);
  }
}

testUpstream();
