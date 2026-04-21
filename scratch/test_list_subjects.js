async function testListSubjects() {
  try {
    console.log("Testing /api/admin/list-subjects...");
    const res = await fetch('http://localhost:8080/api/admin/list-subjects?level=all');
    const data = await res.json();
    console.log(`Retrieved ${data.length} subjects.`);
    
    if (data.length > 0) {
      console.log("Sample User:", data[0].full_name);
      console.log("✅ API is returning profiles (RLS Bypass active).");
    } else {
      console.warn("⚠️ API returned 0 subjects. Verify if profiles table is truly empty or if there is a query error.");
    }
  } catch (err) {
    console.error("❌ Test failed:", err.message);
  }
}

testListSubjects();
