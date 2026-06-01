import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import handler from '../api/handler.ts'; // Import typescript handler

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const req = {
  method: 'POST',
  url: '/api/auth/pre-login-check',
  body: {
    email: '06srirani@gmail.com',
    deviceId: 'test-device-id'
  },
  headers: {
    'x-forwarded-for': '127.0.0.1',
    'origin': 'http://localhost:5173'
  },
  query: {}
};

const res = {
  status(code) {
    console.log('Status set to:', code);
    this.statusCode = code;
    return this;
  },
  json(data) {
    console.log('JSON returned:', data);
    return this;
  },
  setHeader(name, value) {
    console.log(`Header set: ${name} = ${value}`);
    return this;
  },
  end() {
    console.log('Response ended');
  }
};

try {
  await handler(req, res);
} catch (err) {
  console.error('Exception thrown in handler:', err);
}
