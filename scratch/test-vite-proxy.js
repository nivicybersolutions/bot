import axios from 'axios';

try {
  const res = await axios.post('http://localhost:5173/api/auth/pre-login-check', {
    email: '06srirani@gmail.com',
    deviceId: 'test-device-id'
  }, {
    headers: {
      'Content-Type': 'application/json'
    }
  });
  console.log('Vite Proxy Response Status:', res.status);
  console.log('Vite Proxy Response Data:', res.data);
} catch (err) {
  if (err.response) {
    console.error('Vite Proxy Response Status:', err.response.status);
    console.error('Vite Proxy Response Data:', err.response.data);
  } else {
    console.error('Vite Proxy Error:', err.message);
  }
}
