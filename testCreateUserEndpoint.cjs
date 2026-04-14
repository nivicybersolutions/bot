

async function run() {
  try {
    console.log("Sending POST to http://localhost:8080/api/admin/create-user");
    const res = await fetch('http://localhost:8080/api/admin/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `student_${Date.now()}@test.com`,
        password: "Password123!",
        full_name: "Test Student",
        phone: "1231231234",
        role: "student",
        level: 1
      })
    });
    
    const text = await res.text();
    console.log("Status:", res.status);
    console.log("Response:", text);
  } catch(e) {
    console.error(e);
  }
}
run();
