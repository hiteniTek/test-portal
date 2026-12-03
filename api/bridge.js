import {sqlClient,sheets,scope,projectVisits} from './_lib.js';
import {queueVisit,queueCustomerDecision,processEvent} from './_outbox.js';
import {fail,describeError} from './errors.js';
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='POST')return fail(res,Error('Method not allowed'),405,'VALIDATION');const {action,token='',payload={}}=req.body||{};if(!/^[a-zA-Z]{2,40}$/.test(action||''))return fail(res,Error('Invalid action'),400,'VALIDATION');try{
 if(action==='saveVisit'){const actor=await scope(token);const sql=sqlClient();const eventId=await queueVisit(sql,payload,actor.email);try{const done=await processEvent(sql,eventId);if(done.state==='done')return res.status(200).json({ok:true,data:{...(done.result||{}),id:done.result?.id||payload.id||payload.syncId,cloudSynced:true,neonSynced:true}});const info=describeError(new Error('Synchronization worker is already processing this visit.'),'SYNC');return res.status(202).json({ok:true,data:{id:payload.id||payload.syncId,syncState:'queued',cloudSynced:false,neonSynced:false,errorId:info.errorId,category:info.category,remark:'Visit is queued for cloud synchronization. It will retry automatically.'}})}catch(e){const info=e.errorId?e:describeError(e,'SYNC');return res.status(202).json({ok:true,data:{id:payload.id||payload.syncId,syncState:'queued',cloudSynced:false,neonSynced:false,errorId:info.errorId,category:info.category,remark:'Visit is queued for cloud synchronization. It will retry automatically.'}})}}
 if(action==='importHistory'){const user=await scope(token);if(!['HOD','RM'].includes(user.role))return fail(res,Error('Manager access required'),403,'AUTH');const imported=await sheets(action,payload,token);const projections=Array.isArray(imported.projections)?imported.projections:[];let neonImported=0;try{if(projections.length){const sql=sqlClient();neonImported=await projectVisits(sql,projections);}return res.status(200).json({ok:true,data:{added:imported.added||0,repaired:imported.repaired||0,skipped:imported.skipped||0,importedIds:imported.importedIds||[],deviceRows:imported.deviceRows||0,neonImported,cloudSynced:true}})}catch(e){const info=describeError(e,'DATABASE');return res.status(202).json({ok:true,data:{added:imported.added||0,repaired:imported.repaired||0,skipped:imported.skipped||0,importedIds:imported.importedIds||[],deviceRows:imported.deviceRows||0,neonImported:0,cloudSynced:false,syncState:'queued',errorId:info.errorId,category:info.category,remark:'Google Sheets import is saved; Neon dashboard projection is pending. Re-upload the same workbook to reconcile safely.'}})}}
 if(action==='clientDecision'){
  const existing=await sheets('clientRead',{token:payload.token});
  const wanted=payload.decision==='approve'?'Completed':'Rejected';
  if(existing.status!=='Pending Client'){
   const same=existing.status===wanted&&String(existing.clientName||'')===String(payload.name||'').trim()&&String(existing.clientStars||'')===String(Math.max(1,Math.min(5,Number(payload.stars)||1)))&&String(existing.clientFeedback||'')===String(payload.feedback||'').trim();
   if(!same)throw Error('Customer decision has already been recorded');
  }
  const acceptedPayload={...payload,validatedAt:new Date().toISOString()};
  const sql=sqlClient(),eventId=await queueCustomerDecision(sql,acceptedPayload,{id:existing.id,storeCode:existing.storeCode,zone:existing.zone});
  try{const done=await processEvent(sql,eventId);if(done.state==='done')return res.status(200).json({ok:true,data:done.result||{id:existing.id,status:wanted,neonSynced:true}});}
  catch(e){const info=describeError(e,'SYNC');return res.status(202).json({ok:true,data:{id:existing.id,status:wanted,syncState:'queued',neonSynced:false,errorId:info.errorId,category:info.category,remark:'Customer decision accepted and queued; dashboard synchronization will retry.'}})}
  return res.status(202).json({ok:true,data:{id:existing.id,status:wanted,syncState:'queued',neonSynced:false,remark:'Customer decision is processing.'}});
 }
 const data=await sheets(action,payload,token);return res.status(200).json({ok:true,data});
 }catch(e){return fail(res,e)} }
