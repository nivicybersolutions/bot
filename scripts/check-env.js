import { execSync } from 'child_process';

console.log('[INFO] VERIFYING SYSTEM DEPENDENCIES...');

try {
  const nodeVersion = execSync('node -v').toString().trim();
  console.log(`[SUCCESS] NODE.JS DETECTED: ${nodeVersion}`);
  
  const majorVersion = parseInt(nodeVersion.replace('v', '').split('.')[0]);
  if (majorVersion < 18) {
    console.warn(`[WARNING] YOUR NODE.JS VERSION (${nodeVersion}) IS BELOW THE RECOMMENDED v18+`);
  }
} catch (error) {
  console.error('[ERROR] NODE.JS NOT FOUND IN PATH.');
  console.error('Please install Node.js from https://nodejs.org/ and ensure it is added to your environment variables.');
  process.exit(1);
}
