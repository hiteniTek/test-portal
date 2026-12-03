import {createCipheriv,createDecipheriv,randomBytes,createHash,randomUUID} from 'node:crypto';
import {sheets,sheetsService,projectVisits} from './_lib.js';
import {describeError} from './errors.js';
function key(){if(!process.env.SYNC_ENCRYPTION_KEY||process.env.SYNC_ENCRYPTION_KEY.length<32)throw Error('SYNC_ENCRYPTION_KEY must be configured (32+ characters)');return createHash('sha256').update(process.env.SYNC_ENCRYPTION_KEY).digest()}
function encrypt(token){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);const data=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64')}
function decrypt(encoded){const b=Buffer.from(encoded,'base64'),d=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8')}
export async function queueVisit(sql,payload,actorEmail){
 const id=String(payload.id||payload.syncId||randomUUID()),stable={...payload};
 ['syncState','savedAt','owner','cloudId','syncError','lastSyncAttempt','adminNotifiedFor'].forEach(k=>delete stable[k]);
 const fingerprint=createHash('sha256').update(JSON.stringify(stable)).digest('hex').slice(0,20),eventId='visit:'+id+':'+fingerprint,email=String(actorEmail||'').toLowerCase();
 const encrypted=encrypt(JSON.stringify({kind:'visit',payload:stable,actorEmail:email}));
 await sql`INSERT INTO sync_outbox(event_id,visit_id,action,payload,actor_token,actor_email,state,next_attempt_at)
  VALUES(${eventId},${id},'saveVisit','{}'::jsonb,${encrypted},${email},'pending',now())
  ON CONFLICT(event_id) DO UPDATE SET actor_token=excluded.actor_token,actor_email=excluded.actor_email,next_attempt_at=now(),state='pending',updated_at=now()
  WHERE sync_outbox.state IN ('pending','retry')`;
 return eventId;
}
export async function queueCustomerDecision(sql,payload,visitMeta={}){
 const token=String(payload.token||'');if(token.length<20||token.length>200)throw Error('Invalid customer approval token');
 const digest=createHash('sha256').update(token).digest('hex'),eventId='customer:'+digest,visitId=String(visitMeta.id||'');
 if(!visitId)throw Error('Customer decision requires a verified Visit ID');
 const durablePayload={...payload,storeCode:visitMeta.storeCode||'',zone:visitMeta.zone||''};
 await sql`INSERT INTO sync_outbox(event_id,visit_id,action,payload,actor_token,state,next_attempt_at)
  VALUES(${eventId},${visitId},'clientDecision','{}'::jsonb,${encrypt(JSON.stringify({kind:'customer',payload:durablePayload}))},'pending',now())
  ON CONFLICT(event_id) DO UPDATE SET actor_token=excluded.actor_token,next_attempt_at=now(),state='pending',updated_at=now()
  WHERE sync_outbox.state IN ('pending','retry')`;
 return eventId;
}
export async function processEvent(sql,eventId){
 const claimed=await sql`UPDATE sync_outbox SET state='processing',lease_until=now()+interval '90 seconds',attempts=attempts+1,updated_at=now()
  WHERE event_id=${eventId} AND state<>'done' AND (state<>'processing' OR lease_until IS NULL OR lease_until<now()) RETURNING *`;
 if(!claimed.length){const current=await sql`SELECT state FROM sync_outbox WHERE event_id=${eventId} LIMIT 1`;return {state:current[0]?.state||'missing'};}
 const job=claimed[0];let jobData=null,legacyToken='';
 try{
  const decoded=decrypt(job.actor_token);
  try{jobData=JSON.parse(decoded)}catch{legacyToken=decoded;}
  let result,detail;
  if(job.action==='clientDecision'&&jobData?.kind==='customer'){
    result=await sheetsService('clientDecisionService',jobData.payload,'');
    detail=await sheetsService('getVisitInternalService',{id:result.id},'');
  }else if(job.actor_email&&jobData?.kind==='visit'){
    result=await sheetsService(job.action,jobData.payload,job.actor_email);
    detail=await sheetsService('getVisitService',{id:result.id||job.visit_id},job.actor_email);
  }else{
    // Backward compatibility for V7.2 outbox rows that contain an encrypted short-lived session.
    const token=legacyToken||decoded;result=await sheets(job.action,job.payload,token);detail=await sheets('getVisit',{id:result.id||job.visit_id},token);
  }
  await projectVisits(sql,[detail]);
  try{await sheetsService('markProjectionSyncedService',{visitId:detail.id||job.visit_id});}catch(markError){console.warn('Projection queue mark will be retried',String(markError.message||markError).slice(0,160));}
  await sql`UPDATE sync_outbox SET state='done',actor_token=NULL,payload='{}'::jsonb,last_error=NULL,last_error_id=NULL,last_error_category=NULL,last_error_remark=NULL,lease_until=NULL,updated_at=now() WHERE event_id=${eventId}`;
  return {state:'done',result};
 }catch(e){
  const info=describeError(e,'SYNC'),message=[info.errorId,info.category,info.code,info.remark,info.reason].join(' | ').slice(0,500);
  await sql`UPDATE sync_outbox SET state='retry',last_error=${message},last_error_id=${info.errorId},last_error_category=${info.category},last_error_remark=${info.remark},lease_until=NULL,next_attempt_at=now()+LEAST(3600,POWER(2,LEAST(attempts,10))*15)*interval '1 second',updated_at=now() WHERE event_id=${eventId}`;
  // Alert RM + configured sync administrator through the server-to-server Apps Script route.
  try{const payload=jobData?.kind==='visit'?jobData.payload:jobData?.kind==='customer'?jobData.payload:{};await sheetsService('syncFailureNoticeService',{visitId:job.visit_id,storeCode:payload.storeCode||'',zone:payload.zone||'',errorId:info.errorId,category:info.category,reason:info.reason},job.actor_email||'');}catch(alertError){console.warn('Sync alert could not be delivered yet',String(alertError.message||alertError).slice(0,200));}
  Object.assign(e,{errorId:info.errorId,category:info.category,code:info.code,remark:info.remark,reason:info.reason});throw e;
 }
}
export async function dueEvents(sql,limit=20){return sql`SELECT event_id FROM sync_outbox WHERE ((state IN ('pending','retry') AND next_attempt_at<=now()) OR (state='processing' AND (lease_until IS NULL OR lease_until<now()))) ORDER BY created_at ASC LIMIT ${limit}`;}
