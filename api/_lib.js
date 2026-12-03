import {neon} from '@neondatabase/serverless';
export function sqlClient(){if(!process.env.DATABASE_URL)throw Error('DATABASE_URL not configured');return neon(process.env.DATABASE_URL);}
export async function sheets(action,payload={},token=''){
 const url=process.env.APPS_SCRIPT_URL;if(!url)throw Error('APPS_SCRIPT_URL not configured');
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
 try{const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,payload,token}),redirect:'follow',signal:controller.signal,cache:'no-store'});
 const raw=await response.text();let result;try{result=JSON.parse(raw)}catch{console.error('Upstream response metadata',{action,status:response.status,contentType:response.headers.get('content-type'),host:new URL(response.url).hostname});throw Error('Apps Script returned non-JSON HTML or unexpected content')}
 if(!response.ok)throw Error('Apps Script HTTP '+response.status);if(!result.ok)throw Error(result.error||'Google Sheets operation failed');return result.data;
 }finally{clearTimeout(timer)}
}
export async function scope(token){if(!token)throw Error('Sign in required');return sheets('dashboardScope',{},token)}
export async function projectVisit(sql,detail){return projectVisits(sql,[detail]);}

// Batch projection for historical imports: one Neon transaction for all visits/devices/spares in a chunk.
export async function projectVisits(sql,details){
 const list=Array.isArray(details)?details:[];if(!list.length)return 0;
 const parents=[],devices=[],spares=[];
 for(const v of list){const visitId=String(v.id||'');if(!visitId)continue;const ds=Array.isArray(v.devices)?v.devices:[];const ss=ds.flatMap((d,i)=>(d.spares||[]).map(s=>({visit_id:visitId,device_index:i,spare_name:String((String(s.name||'').toLowerCase()==='others'&&s.otherText)?'Others: '+s.otherText:(s.name||'')).slice(0,120)})).filter(s=>s.spare_name));parents.push({visit_id:visitId,store_code:String(v.storeCode||''),zone:String(v.zone||''),engineer_email:String(v.engineerEmail||''),engineer_name:String(v.engineerName||''),visit_type:String(v.visitType||''),status:String(v.status||'Completed'),created_at:v.createdAt||new Date().toISOString(),updated_at:v.updatedAt||new Date().toISOString(),rating:v.clientStars?Number(v.clientStars):null,damaged:v.damaged==='Yes',device_count:ds.length,spare_count:ss.length});ds.forEach((d,i)=>devices.push({visit_id:visitId,device_index:i,device_type:String(d.type||''),subtype:String(d.subtype||''),amc_status:String(d.amc||'Unknown')}));spares.push(...ss);}
 if(!parents.length)return 0;
 const ids=parents.map(x=>x.visit_id);
 const q1=sql`INSERT INTO dashboard_visits(visit_id,store_code,zone,engineer_email,engineer_name,visit_type,status,created_at,updated_at,rating,damaged,device_count,spare_count,sheets_synced_at)
  SELECT x.visit_id,x.store_code,x.zone,x.engineer_email,x.engineer_name,x.visit_type,x.status,x.created_at,x.updated_at,x.rating,x.damaged,x.device_count,x.spare_count,now()
  FROM jsonb_to_recordset(${JSON.stringify(parents)}::jsonb) AS x(visit_id text,store_code text,zone text,engineer_email text,engineer_name text,visit_type text,status text,created_at timestamptz,updated_at timestamptz,rating integer,damaged boolean,device_count integer,spare_count integer)
  ON CONFLICT(visit_id) DO UPDATE SET store_code=excluded.store_code,zone=excluded.zone,engineer_email=excluded.engineer_email,engineer_name=excluded.engineer_name,visit_type=excluded.visit_type,status=excluded.status,created_at=excluded.created_at,updated_at=excluded.updated_at,rating=excluded.rating,damaged=excluded.damaged,device_count=excluded.device_count,spare_count=excluded.spare_count,sheets_synced_at=now()`;
 const q2=sql`DELETE FROM dashboard_spares WHERE visit_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
 const q3=sql`DELETE FROM dashboard_devices WHERE visit_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
 const q4=devices.length?sql`INSERT INTO dashboard_devices(visit_id,device_index,device_type,subtype,amc_status)
  SELECT x.visit_id,x.device_index,x.device_type,x.subtype,x.amc_status FROM jsonb_to_recordset(${JSON.stringify(devices)}::jsonb) AS x(visit_id text,device_index integer,device_type text,subtype text,amc_status text) ON CONFLICT(visit_id,device_index) DO UPDATE SET device_type=excluded.device_type,subtype=excluded.subtype,amc_status=excluded.amc_status`:sql`SELECT 1`;
 const q5=spares.length?sql`INSERT INTO dashboard_spares(visit_id,device_index,spare_name)
  SELECT x.visit_id,x.device_index,x.spare_name FROM jsonb_to_recordset(${JSON.stringify(spares)}::jsonb) AS x(visit_id text,device_index integer,spare_name text) ON CONFLICT(visit_id,device_index,spare_name) DO NOTHING`:sql`SELECT 1`;
 await sql.transaction([q1,q2,q3,q4,q5]);return parents.length;
}

// Server-to-server Apps Script operations. The secret is never sent to browsers.
export async function sheetsService(action,payload={},actorEmail=''){
 const url=process.env.APPS_SCRIPT_URL,secret=process.env.SHEETS_SERVICE_SECRET;
 if(!url)throw Error('APPS_SCRIPT_URL not configured');
 if(!secret||secret.length<32)throw Error('SHEETS_SERVICE_SECRET must be configured (32+ characters)');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,payload,actorEmail,serviceSecret:secret}),redirect:'follow',signal:controller.signal,cache:'no-store'});
  const raw=await response.text();let result;try{result=JSON.parse(raw)}catch{console.error('Apps Script service response metadata',{action,status:response.status,contentType:response.headers.get('content-type'),host:new URL(response.url).hostname});throw Error('Apps Script service returned non-JSON content')}
  if(!response.ok)throw Error('Apps Script service HTTP '+response.status);if(!result.ok)throw Error(result.error||'Apps Script service operation failed');return result.data;
 }finally{clearTimeout(timer)}
}
