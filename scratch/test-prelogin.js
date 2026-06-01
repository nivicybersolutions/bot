import axios from 'axios';

try {
  const res = await axios.post('http://localhost:3001/api/auth/pre-login-check', {
    email: '06srirani@gmail.com',
    deviceId: 'test-device-id'
  }, {
    headers: {
      'Content-Type': 'application/json'
    }
  });
  console.log('Response Status:', res.status);
  console.log('Response Data:', res.data);
} catch (err) {
  if (err.response) {
    console.error('Response Status:', err.response.status);
    console.error('Response Data:', err.response.data);
  } else {
    console.error('Error:', err.message);
  }
}
