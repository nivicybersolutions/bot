import axios from 'axios';

try {
  const res = await axios.post('http://[::1]:3001/api/auth/pre-login-check', {
    email: '06srirani@gmail.com',
    deviceId: 'test-device-id'
  }, {
    headers: {
      'Content-Type': 'application/json'
    }
  });
  console.log('IPv6 Response Status:', res.status);
  console.log('IPv6 Response Data:', res.data);
} catch (err) {
  if (err.response) {
    console.error('IPv6 Response Status:', err.response.status);
    console.error('IPv6 Response Data:', err.response.data);
  } else {
    console.error('IPv6 Error:', err.message);
  }
}
