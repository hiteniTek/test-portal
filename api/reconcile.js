import {sqlClient,sheetsService,projectVisits} from './_lib.js';
import {dueEvents,processEvent} from './_outbox.js';
import {fail} from './errors.js';
import {randomUUID} from 'node:crypto';
export default async function handler(req,res){
 if(req.method!=='GET'&&req.method!=='POST')return fail(res,Error('Method not allowed'),405,'VALIDATION');
 if(!process.env.CRON_SECRET||req.headers.authorization!==`Bearer ${process.env.CRON_SECRET}`)return fail(res,Error('Unauthorized reconciliation request'),401,'AUTH');
 try{
  const sql=sqlClient();let sheetsDone=0,sheetsRetried=0,legacyDone=0,legacyRetried=0;
  // Google Sheets owns the durable projection queue. This survives Neon outages and office-PC shutdown.
  const queued=await sheetsService('getProjectionQueueService',{limit:20});
  for(const job of queued||[]){
   try{
    const detail=await sheetsService('getVisitInternalService',{id:job.visitId});
    await projectVisits(sql,[detail]);
    await sheetsService('markProjectionSyncedService',{visitId:job.visitId});
    sheetsDone++;
   }catch(error){
    sheetsRetried++;
    const errorId='ITEK-PROJECTION-'+randomUUID().slice(0,8).toUpperCase();
    try{await sheetsService('markProjectionFailedService',{visitId:job.visitId,errorId,category:'DATABASE',reason:String(error.message||error).slice(0,250),remark:'Dashboard projection is pending; Google Sheets remains saved.'});}catch(markError){console.warn('Could not annotate projection queue row',String(markError.message||markError).slice(0,150));}
   }
  }
  // Continue processing older V7.3.2 Neon outbox jobs for backwards compatibility.
  const due=await dueEvents(sql,10);
  for(const row of due){try{await processEvent(sql,row.event_id);legacyDone++;}catch(e){legacyRetried++;}}
  return res.status(200).json({ok:true,sheetsProjectionProcessed:sheetsDone,sheetsProjectionRetried:sheetsRetried,legacyOutboxProcessed:legacyDone,legacyOutboxRetried:legacyRetried});
 }catch(e){return fail(res,e)}
}
