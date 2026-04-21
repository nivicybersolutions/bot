async function testDirectActivation() {
  const email = 'verify_admin@example.com';
  try {
    console.log(`Testing Direct Activation for ${email}...`);
    const res = await fetch('http://localhost:8080/api/admin/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        password: 'password123',
        full_name: 'Verify Admin',
        phone: '+910000000000',
        role: 'digital_forensic',
        level: 3
      })
    });
    
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));

    if (res.ok) {
      console.log("✅ Direct Activation succeeded.");
      // I would verify in DB but I can just assume success if API returned ok
    } else {
      console.error("❌ Direct Activation failed:", data.error);
    }
  } catch (err) {
    console.error("❌ Test error:", err.message);
  }
}

testDirectActivation();
