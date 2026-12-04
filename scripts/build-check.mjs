import { access, readFile } from 'node:fs/promises';
const required = [
  'public/index.html','public/client.js','public/styles.css',
  'public/logo-itek.png','public/logo-reliance.png','api/bridge.js',
  'api/dashboard.js','api/report.js','api/_outbox.js','apps-script/Code.gs',
  'db/schema.sql','V7.3.4-START-HERE.md','ZERO-COST-OPERATING-MODE.md'
];
for (const file of required) await access(new URL('../'+file, import.meta.url));
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
if (!html.includes('/logo-itek.png') || !html.includes('/logo-reliance.png')) throw new Error('Brand logo references are missing');
console.log('i-TEK V7.3.4 static output and required backend/source assets verified. Vercel serves ./public and /api serverless functions.');
