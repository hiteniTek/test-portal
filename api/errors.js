import {randomUUID} from 'node:crypto';
const known=[
 [/timeout|abort/i,['NETWORK','UPSTREAM_TIMEOUT','Upstream request timed out']],
 [/fetch failed|network|ECONN|ENOTFOUND/i,['NETWORK','CONNECTION','Network connection failed']],
 [/non-JSON|HTML/i,['BACKEND','UPSTREAM_FORMAT','Unexpected upstream response']],
 [/APPS_SCRIPT_URL|Apps Script URL not configured/i,['CONFIGURATION','MISSING_APPS_SCRIPT_URL','Apps Script endpoint is not configured']],
 [/DATABASE_URL|database url not configured/i,['CONFIGURATION','MISSING_DATABASE_URL','Neon database connection is not configured']],
 [/SYNC_ENCRYPTION_KEY|encryption key/i,['CONFIGURATION','MISSING_ENCRYPTION_KEY','Synchronization encryption key is not configured']],
 [/quota|too many requests|HTTP 429/i,['QUOTA','PROVIDER_LIMIT','Google or database provider quota was reached']],
 [/permission|denied|unauthorized|session|sign in/i,['AUTH','ACCESS','Access or session validation failed']],
 [/database|postgres|neon|connection string/i,['DATABASE','QUERY','Database operation failed']],
 [/sheet|spreadsheet|apps script/i,['SHEETS','SYNC','Google Sheets operation failed']],
 [/invalid|missing|required/i,['VALIDATION','INPUT','Input validation failed']]
];
export function describeError(error,source='BACKEND'){const raw=String(error?.message||error||'Unknown error');const match=known.find(([re])=>re.test(raw));const [category,code,remark]=match?match[1]:[source,'UNEXPECTED','Unexpected operation failure'];return {errorId:`ITEK-${category}-${code}-${randomUUID().slice(0,8).toUpperCase()}`,category,code,remark,reason:raw.slice(0,350),timestamp:new Date().toISOString()};}
export function fail(res,error,status=503,source='BACKEND'){const info=describeError(error,source);console.error(JSON.stringify({event:'itek_error',...info}));return res.status(status).json({ok:false,...info,error:`${info.remark} [${info.errorId}]`});}
