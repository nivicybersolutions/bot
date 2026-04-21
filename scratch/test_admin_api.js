async function testEndpoints() {
  try {
    console.log("Testing /api/admin/pending-users...");
    const res = await fetch('http://localhost:8080/api/admin/pending-users');
    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
    
    if (res.ok) {
      console.log("✅ /api/admin/pending-users is working correctly.");
    } else {
      console.error("❌ /api/admin/pending-users failed with status:", res.status);
    }

    console.log("\nTesting /api/admin/create-user...");
    const createRes = await fetch('http://localhost:8080/api/admin/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'test_admin@example.com',
        password: 'password123',
        full_name: 'Test Admin',
        phone: '+919999999999',
        role: 'digital_forensic'
      })
    });
    const createData = await createRes.json();
    console.log("Response:", JSON.stringify(createData, null, 2));

    if (createRes.ok) {
      console.log("✅ /api/admin/create-user is working correctly.");
    } else {
      console.error("❌ /api/admin/create-user failed with status:", createRes.status);
    }
  } catch (err) {
    console.error("❌ Test failed:", err.message);
  }
}

testEndpoints();
