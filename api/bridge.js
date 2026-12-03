import {sqlClient,sheets,scope} from './_lib.js';
import {queueVisit,processEvent} from './_outbox.js';
import {fail,describeError} from './errors.js';

function isTransientSheetFailure(error){
 const m=String(error?.message||error||'');
 return /non-JSON|HTML|timed out|timeout|fetch failed|network|ECONN|ENOTFOUND|HTTP 5\d\d|HTTP 429|quota|temporarily unavailable/i.test(m);
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return fail(res,Error('Method not allowed'),405,'VALIDATION');
 const {action,token='',payload={}}=req.body||{};
 if(!/^[a-zA-Z]{2,40}$/.test(action||''))return fail(res,Error('Invalid action'),400,'VALIDATION');
 try{
  if(action==='saveVisit'){
   // Google Sheets is the system of record: write there first, independent of Neon availability.
   let saved;
   try{saved=await sheets('saveVisit',payload,token);}
   catch(sheetError){
    if(!isTransientSheetFailure(sheetError))throw sheetError;
    // If Sheets is unreachable, retain an encrypted retry job in Neon when Neon is available.
    try{
     const actor=await scope(token),sql=sqlClient(),eventId=await queueVisit(sql,payload,actor.email);
     try{await processEvent(sql,eventId);}catch(retryError){const info=describeError(retryError,'SHEETS');return res.status(202).json({ok:true,data:{id:payload.id||payload.syncId,sheetsSynced:false,cloudSynced:false,neonSynced:false,syncState:'pending',errorId:info.errorId,category:info.category,remark:'Google Sheets did not confirm this visit. The device copy is retained and a cloud retry is queued where available.'}});}
     saved=await sheets('getVisit',{id:payload.id||payload.syncId},token);
    }catch(queueError){
     const info=describeError(sheetError,'SHEETS');
     return res.status(202).json({ok:true,data:{id:payload.id||payload.syncId,sheetsSynced:false,cloudSynced:false,neonSynced:false,syncState:'pending',errorId:info.errorId,category:info.category,remark:'Google Sheets is unreachable. The visit remains saved on this device; use Push now when service returns.'}});
    }
   }
   const visitId=saved.id||payload.id||payload.syncId;
   // Return as soon as the system of record confirms the write. Neon projection is
   // drained from the durable Projection_Queue in Sheets by the reconciliation worker.
   return res.status(200).json({ok:true,data:{...saved,id:visitId,sheetsSynced:true,cloudSynced:true,neonSynced:false,syncState:'synced',dashboardSyncState:'pending',remark:'Saved to Google Sheets. Dashboard projection will update automatically.'}});
  }

  if(action==='importHistory'){
   // Apps Script authenticates the session and enforces HOD/RM permission inside importHistory_.
   // One request avoids a second full Apps Script round-trip before the import.
   const imported=await sheets(action,payload,token);
   return res.status(200).json({ok:true,data:{added:imported.added||0,repaired:imported.repaired||0,skipped:imported.skipped||0,importedIds:imported.importedIds||[],deviceRows:imported.deviceRows||0,sheetsSynced:true,cloudSynced:true,neonSynced:false,neonImported:0,projectionPending:(imported.importedIds||[]).length>0,remark:'Historical records are saved in Google Sheets. Dashboard projection will update automatically; do not re-import solely to refresh Neon.',warnings:imported.warnings||[]}});
  }

  if(action==='clientDecision'){
   // Customer approval is also committed to Sheets first, then projected to Neon.
   const saved=await sheets('clientDecision',payload,'');
   return res.status(200).json({ok:true,data:{...saved,sheetsSynced:true,neonSynced:false,syncState:'synced',dashboardSyncState:'pending',remark:'Customer decision saved to Google Sheets. Dashboard projection will update automatically.'}});
  }

  const data=await sheets(action,payload,token);return res.status(200).json({ok:true,data});
 }catch(e){return fail(res,e)}
}
