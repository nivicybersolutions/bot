import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });

const transporter = nodemailer.createTransport({
  host: 'smtp.hostinger.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  timeout: 10000 // 10s timeout
});

console.log('--- SMTP DIAGNOSTIC START ---');
console.log('User:', process.env.SMTP_USER);
console.log('Target:', 'smtp.hostinger.com:465');

async function run() {
  try {
    console.log('Initiating handshake...');
    await transporter.verify();
    console.log('✅ SMTP HANDSHAKE SUCCESSFUL!');
    
    /*
    console.log('Sending test mail...');
    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: process.env.SMTP_USER, // Send to self
      subject: 'SMTP Test: Cyber Chitragupta',
      text: 'If you see this, SMTP is 100% operational.'
    });
    console.log('✅ TEST EMAIL DISPATCHED!');
    */
  } catch (err) {
    console.error('❌ SMTP FAILURE:', err.message);
    if (err.code === 'ETIMEDOUT') console.error('Suggestion: Your local network or ISP might be blocking Port 465.');
    if (err.code === 'EAUTH') console.error('Suggestion: Check your password again. Hostinger sometimes blocks fast repeated attempts.');
  }
}

run();
