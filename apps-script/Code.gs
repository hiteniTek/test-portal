/** i-TEK Live PM Portal - Google Apps Script backend. Deploy as web app: execute as owner, access anyone. */
const TABS = {
 Users:['email','name','role','zone','active','createdAt','username','passwordSalt','passwordHash','mustChangePassword','failedAttempts','lockedUntil'],
 Stores:['code','name','zone','state','city','address','pincode','assignedEngineer','createdAt','createdBy'],
 Visits:['id','storeCode','zone','visitType','engineerEmail','engineerName','createdAt','updatedAt','status','remarks','damaged','damageNote','clientTokenHash','clientExpiresAt','clientName','clientStars','clientFeedback','clientDecidedAt','emails','phones','revision','syncId','ticketId','ticketStatus','syncPayloadHash'],
 Devices:['id','visitId','type','subtype','serial','ip','rposIp','mac','imei','amc','activity','remarks','imageIds','ecrNumber','ccrNumber','identityRefVisitId'],
 Spares:['id','visitId','deviceId','name','otherText'],
 Notifications:['id','createdAt','zone','recipient','kind','visitId','message','status'],
 Audit:['id','at','actor','action','recordId','detail'],
 Sessions:['sessionHash','username','expiresAt','createdAt'],
 AMC:['serial'],
 Reference_Master:['ecrNumber','ccrNumber','serial','storeCode','deviceType','subtype','active'],
 Projection_Queue:['visitId','createdAt','status','attempts','lastError','lastErrorId','processedAt'],
};
const ZONES=['North','South','East','West'];
const ROSTER={
 'North':{rm:'Pravin Patil',engineers:['Mrityunjay Srivastav','Nitesh Mishra','Asgar Ali','Afzal Ahmad','Priyanshu Mahawar','Balram','Diwakar Singh','Saurabh Singh','Shivam Tiwari']},
 'South':{rm:'Sachin Shinde',engineers:['Sarathy R','Anand Kumar','Sakthi S','Arun Kumar','Ganesh Merugu','Adarsh Shukla','Aravind Avula','Kartik Naikodi','Sarath Kumar']},
 'East':{rm:'Basudeb Roy',engineers:['Rabindranath Samanta','Kartik Barman','Romesh Bhattacharya','Subham Sarkar','Chaman Raj','Om Prakash','Sonu Shankar','Sk Abdul Rakib','Rohit Mondal']},
 'West':{rm:'Sandip Suryawanshi',engineers:['Sagar Bait','Swapnil Chaudhary','Vipin Mishra','Suyog Nagarare','Vijay Mandave','Amit Kumar']}
};
function cfg_(key){return PropertiesService.getScriptProperties().getProperty(key)||'';}
function ss_(){const id=cfg_('SPREADSHEET_ID');if(!id)throw Error('Set SPREADSHEET_ID in Script Properties');return SpreadsheetApp.openById(id);}
function sheet_(name){const s=ss_().getSheetByName(name);if(!s)throw Error('Missing sheet '+name+'; run setupDatabase');return s;}
function ensureHeaders_(sh,name){
 const expected=TABS[name];
 if(sh.getLastRow()===0){sh.getRange(1,1,1,expected.length).setValues([expected]);sh.setFrozenRows(1);sh.getRange(1,1,1,expected.length).setBackground('#171717').setFontColor('#F5A623').setFontWeight('bold');return;}
 const width=Math.max(sh.getLastColumn(),expected.length),existing=sh.getRange(1,1,1,width).getDisplayValues()[0].map(x=>String(x||'').trim());
 expected.forEach(h=>{if(!existing.includes(h)){const col=sh.getLastColumn()+1;sh.getRange(1,col).setValue(h).setBackground('#171717').setFontColor('#F5A623').setFontWeight('bold');existing[col-1]=h;}});
 sh.setFrozenRows(1);
}
function setupDatabase(){const ss=ss_();Object.keys(TABS).forEach(name=>{let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);ensureHeaders_(sh,name);});return 'Database schema checked and missing columns added. Existing records were preserved.';}
function all_(name){const s=sheet_(name),v=s.getDataRange().getDisplayValues();if(v.length<2)return [];const headers=TABS[name];return v.slice(1).filter(r=>r.some(x=>x!=='')).map((r,i)=>Object.assign({__row:i+2},Object.fromEntries(headers.map((h,j)=>[h,r[j]||'']))));}
function findBy_(name,column,value){const sh=sheet_(name),idx=TABS[name].indexOf(column);if(idx<0)throw Error('Unknown column '+column);if(sh.getLastRow()<2)return null;const cell=sh.getRange(2,idx+1,sh.getLastRow()-1,1).createTextFinder(String(value)).matchEntireCell(true).matchCase(false).findNext();if(!cell)return null;const row=cell.getRow(),values=sh.getRange(row,1,1,TABS[name].length).getDisplayValues()[0];return Object.assign({__row:row},Object.fromEntries(TABS[name].map((h,j)=>[h,values[j]||''])))}
function rowsBy_(name,column,value){const sh=sheet_(name),idx=TABS[name].indexOf(column);if(idx<0)throw Error('Unknown column '+column);if(sh.getLastRow()<2)return [];const hits=sh.getRange(2,idx+1,sh.getLastRow()-1,1).createTextFinder(String(value)).matchEntireCell(true).matchCase(false).findAll()||[];if(!hits.length)return [];const last=String.fromCharCode(64+TABS[name].length);return sh.getRangeList(hits.map(c=>'A'+c.getRow()+':'+last+c.getRow())).getRanges().map(r=>{const row=r.getRow(),values=r.getDisplayValues()[0];return Object.assign({__row:row},Object.fromEntries(TABS[name].map((h,j)=>[h,values[j]||''])));});}
function projectionQueueSheet_(){
 let sh=ss_().getSheetByName('Projection_Queue');
 if(!sh){sh=ss_().insertSheet('Projection_Queue');ensureHeaders_(sh,'Projection_Queue');}
 return sh;
}
function enqueueProjection_(visitId){
 const id=safe_(visitId,100);if(!id)return;
 projectionQueueSheet_();
 const existing=findBy_('Projection_Queue','visitId',id);
 if(existing){
  if(existing.status!=='Synced')return;
  existing.createdAt=now_();existing.status='Pending';existing.attempts='0';existing.lastError='';existing.lastErrorId='';existing.processedAt='';
  update_('Projection_Queue',existing.__row,existing);return;
 }
 append_('Projection_Queue',[{visitId:id,createdAt:now_(),status:'Pending',attempts:'0',lastError:'',lastErrorId:'',processedAt:''}]);
}
function getProjectionQueueService_(limit){
 projectionQueueSheet_();
 const max=Math.max(1,Math.min(25,Number(limit)||20));
 return all_('Projection_Queue').filter(x=>String(x.status||'Pending')!=='Synced').sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))).slice(0,max).map(({__row,...x})=>x);
}
function markProjectionSyncedService_(visitId){
 projectionQueueSheet_();const row=findBy_('Projection_Queue','visitId',String(visitId||''));if(!row)return {updated:false};
 row.status='Synced';row.processedAt=now_();row.lastError='';row.lastErrorId='';update_('Projection_Queue',row.__row,row);return {updated:true,visitId:row.visitId};
}
function markProjectionFailedService_(p){
 projectionQueueSheet_();const row=findBy_('Projection_Queue','visitId',String(p.visitId||''));if(!row)return {updated:false};
 row.status='Pending';row.attempts=String(Number(row.attempts||0)+1);row.lastError=safe_(p.reason||p.remark,500);row.lastErrorId=safe_(p.errorId,100);update_('Projection_Queue',row.__row,row);
 syncFailureNoticeService_(p);return {updated:true,visitId:row.visitId,attempts:row.attempts};
}
function markProjectionBatchService_(ids){const list=Array.isArray(ids)?ids:[];let updated=0;list.slice(0,100).forEach(id=>{if(markProjectionSyncedService_(id).updated)updated++;});return {updated};}
function amcLookup_(serial){return !!findBy_('AMC','serial',serial)}
function append_(name,rows){if(!rows.length)return;const s=sheet_(name);s.getRange(s.getLastRow()+1,1,rows.length,TABS[name].length).setValues(rows.map(o=>TABS[name].map(h=>{let v=o[h];return v==null?'':typeof v==='object'?JSON.stringify(v):String(v);})));}
function update_(name,row,obj){sheet_(name).getRange(row,1,1,TABS[name].length).setValues([TABS[name].map(h=>{const v=obj[h];return v==null?'':typeof v==='object'?JSON.stringify(v):String(v);})]);}
function uid_(){return Utilities.getUuid();}
function now_(){return new Date().toISOString();}
function safe_(s,max=5000){return String(s??'').trim().slice(0,max).replace(/^[=+@\-\t\r]/,'\u0027$&');}
function tokenHash_(t){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,t)).replace(/=+$/,'');}
function hashPassword_(password,salt){let bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,salt+'|'+password);for(let i=0;i<12000;i++)bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes);return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/,'');}
function randomSecret_(){return Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');}
function passwordOk_(password){if(typeof password!=='string'||password.length<12||password.length>128||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password))throw Error('Password must be 12–128 characters and include upper/lowercase letters, a number and a symbol.');}
function username_(name){return String(name||'').trim().toLowerCase().replace(/[^a-z0-9._-]/g,'');}
function authUser_(username){const u=findBy_('Users','username',username);return u&&u.active==='Yes'?u:null;}
function createSession_(user){const secret=randomSecret_(),record={sessionHash:tokenHash_(secret),username:user.username,expiresAt:new Date(Date.now()+8*3600000).toISOString(),createdAt:now_()};append_('Sessions',[record]);return secret;}
function login_(p){const username=username_(p.username),lock=LockService.getScriptLock();lock.waitLock(20000);try{const u=authUser_(username);if(!u||!u.passwordHash)throw Error('Invalid username or password');if(Date.parse(u.lockedUntil||'')>Date.now())throw Error('Account temporarily locked. Try again later or contact your manager.');const valid=hashPassword_(String(p.password||''),u.passwordSalt)===u.passwordHash;if(!valid){u.failedAttempts=String(Number(u.failedAttempts||0)+1);if(Number(u.failedAttempts)>=5){u.lockedUntil=new Date(Date.now()+15*60000).toISOString();u.failedAttempts='0';}update_('Users',u.__row,u);throw Error('Invalid username or password');}u.failedAttempts='0';u.lockedUntil='';update_('Users',u.__row,u);const session=createSession_(u);audit_(u.username,'LOGIN',u.username,{});return {session,mustChangePassword:u.mustChangePassword==='Yes'};}finally{lock.releaseLock();}}
function checkIdentity_(token){if(!token)throw Error('Sign in required');const h=tokenHash_(String(token)),session=findBy_('Sessions','sessionHash',h);if(!session||Date.parse(session.expiresAt)<Date.now())throw Error('Session expired. Sign in again.');const user=authUser_(session.username);if(!user)throw Error('Account disabled');return user;}
function changePassword_(token,p){const u=checkIdentity_(token);passwordOk_(p.newPassword);if(!u.mustChangePassword||u.mustChangePassword!=='Yes'){if(hashPassword_(String(p.oldPassword||''),u.passwordSalt)!==u.passwordHash)throw Error('Current password incorrect');}const salt=randomSecret_();u.passwordSalt=salt;u.passwordHash=hashPassword_(p.newPassword,salt);u.mustChangePassword='No';update_('Users',u.__row,u);audit_(u.username,'PASSWORD_CHANGED',u.username,{});return {ok:true};}
function logout_(token){const hash=tokenHash_(String(token||'')),session=findBy_('Sessions','sessionHash',hash);if(session)sheet_('Sessions').deleteRow(session.__row);return {ok:true};}
function provisionInitialHod(){const username=username_(cfg_('INITIAL_HOD_USERNAME')||'bhupesh.mistry'),email=String(cfg_('INITIAL_HOD_EMAIL')||'').toLowerCase(),pass=cfg_('INITIAL_HOD_TEMP_PASSWORD');if(!email||!pass)throw Error('Set INITIAL_HOD_EMAIL and INITIAL_HOD_TEMP_PASSWORD in Script Properties');passwordOk_(pass);const lock=LockService.getScriptLock();lock.waitLock(20000);try{if(all_('Users').some(x=>x.role==='HOD'&&x.passwordHash))throw Error('HOD already provisioned. Refusing to reset automatically.');let u=all_('Users').find(x=>x.username===username||x.email.toLowerCase()===email);const salt=randomSecret_();const record={email,name:'Bhupesh Mistry',role:'HOD',zone:'',active:'Yes',createdAt:u?.createdAt||now_(),username,passwordSalt:salt,passwordHash:hashPassword_(pass,salt),mustChangePassword:'Yes',failedAttempts:'0',lockedUntil:''};if(u)update_('Users',u.__row,record);else append_('Users',[record]);audit_('SYSTEM','INITIAL_HOD',username,{});return 'Initial HOD created. Remove INITIAL_HOD_TEMP_PASSWORD from Script Properties after first login.';}finally{lock.releaseLock();}}
function resetPassword_(actor,p){requireManager_(actor);const target=findBy_('Users','username',username_(p.username));if(!target)throw Error('User not found');if(target.role==='HOD')throw Error('HOD password reset requires separate owner recovery');if(actor.role==='RM'&&(target.role!=='Engineer'||target.zone!==actor.zone))throw Error('Not authorized');const password=randomSecret_().slice(0,14)+'aA1!';const salt=randomSecret_();target.passwordSalt=salt;target.passwordHash=hashPassword_(password,salt);target.mustChangePassword='Yes';target.failedAttempts='0';target.lockedUntil='';update_('Users',target.__row,target);audit_(actor.username,'PASSWORD_RESET',target.username,{});return {username:target.username,temporaryPassword:password};}
function authorize_(user,zone){if(user.role==='HOD')return;if(zone!==user.zone)throw Error('Access denied: different zone');}
function requireManager_(u){if(!['HOD','RM'].includes(u.role))throw Error('Manager access required');}
function audit_(actor,action,id,detail){append_('Audit',[{id:uid_(),at:now_(),actor,action,recordId:id,detail:JSON.stringify(detail||{}).slice(0,3000)}]);}

function backupFolder_(){
 const configured=cfg_('BACKUP_FOLDER_ID');if(configured)return DriveApp.getFolderById(configured);
 const folder=DriveApp.createFolder('i-TEK PM Portal Backups');PropertiesService.getScriptProperties().setProperty('BACKUP_FOLDER_ID',folder.getId());return folder;
}
function createSpreadsheetBackup_(actorLabel){
 const stamp=Utilities.formatDate(new Date(),Session.getScriptTimeZone()||'Asia/Kolkata','yyyy-MM-dd_HH-mm-ss');
 const name='i-TEK_PM_Database_Backup_'+stamp;const copy=DriveApp.getFileById(cfg_('SPREADSHEET_ID')).makeCopy(name,backupFolder_());
 audit_(actorLabel||'SYSTEM','GOOGLE_SHEETS_BACKUP_CREATED',copy.getId(),{name});return {id:copy.getId(),name,url:copy.getUrl(),createdAt:now_()};
}
function createBackup_(user){if(user.role!=='HOD')throw Error('Only HOD can create a full database backup');return createSpreadsheetBackup_(user.email);}
function createDailyBackup_(){try{return createSpreadsheetBackup_('SYSTEM_DAILY_BACKUP');}catch(e){const admin=String(cfg_('SYNC_ADMIN_EMAIL')||'').trim();if(admin){try{MailApp.sendEmail({to:admin,subject:'[i-TEK Action Required] Daily database backup failed',body:'The scheduled Google Sheets backup failed. Reason: '+String(e.message||e)});}catch(mailError){console.error('Backup failure alert email failed: '+mailError);}}throw e;}}
function installDailyBackupTrigger(){const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='createDailyBackup_');existing.forEach(t=>ScriptApp.deleteTrigger(t));ScriptApp.newTrigger('createDailyBackup_').timeBased().everyDays(1).atHour(2).create();return 'Daily Google Sheets backup trigger installed (approximately 02:00 in the Apps Script project time zone).';}

function notify_(zone,kind,visitId,message){const users=rowsBy_('Users','zone',zone).filter(u=>u.active==='Yes'&&u.role==='RM');append_('Notifications',users.map(u=>({id:uid_(),createdAt:now_(),zone,recipient:u.email,kind,visitId,message,status:'Queued'})));users.forEach(u=>{try{MailApp.sendEmail({to:u.email,subject:'[i-TEK] '+kind,body:message});}catch(e){console.warn('Email not sent: '+e);}});}
function doGet(e){const t=HtmlService.createTemplateFromFile('Index');t.appUrl=ScriptApp.getService().getUrl();return t.evaluate().setTitle('i-TEK | PM Sign-off Portal').addMetaTag('viewport','width=device-width,initial-scale=1');}
function include(name){return HtmlService.createHtmlOutputFromFile(name).getContent();}
function api(idToken,action,payload){payload=payload||{};if(action==='login')return login_(payload);if(action==='changePassword')return changePassword_(idToken,payload);if(action==='logout')return logout_(idToken);if(action==='clientRead')return clientRead_(payload.token);if(action==='clientDecision')return clientDecision_(payload);const user=checkIdentity_(idToken);if(user.mustChangePassword==='Yes')throw Error('Password change required');switch(action){
 case 'dashboardScope':return {email:user.email,role:user.role,zone:user.zone};
 case 'bootstrap':return bootstrap_(user);
 case 'list':return list_(user,payload);
 case 'saveVisit':return saveVisit_(user,payload);
 case 'registerStore':return registerStore_(user,payload);
 case 'assign':return assign_(user,payload);
 case 'createUser':return createUser_(user,payload);
 case 'importHistory':return importHistory_(user,payload);
 case 'suggestSerial':return suggestSerial_(user,payload);
 case 'suggestReference':return suggestReference_(user,payload);
 case 'checkDeviceIdentity':return checkDeviceIdentity_(user,payload);
 case 'syncFailureNotice':return syncFailureNotice_(user,payload);
 case 'createBackup':return createBackup_(user);
 case 'resetPassword':return resetPassword_(user,payload);
 case 'uploadImage':return uploadImage_(user,payload);
 case 'newApprovalLink':return newApprovalLink_(user,payload);
 case 'getVisit':return getVisit_(user,payload.id);
 case 'notifications':return all_('Notifications').filter(n=>n.recipient===user.email).slice(-60).reverse();
 default:throw Error('Unknown action');}}
function visibleStores_(u){if(u.role==='HOD')return all_('Stores');if(u.role==='RM')return rowsBy_('Stores','zone',u.zone);return rowsBy_('Stores','assignedEngineer',u.email);}
function visibleUsers_(u){if(u.role==='HOD')return all_('Users');if(u.role==='RM')return rowsBy_('Users','zone',u.zone);return [];}
function visibleVisits_(u){if(u.role==='HOD')return all_('Visits');if(u.role==='RM')return rowsBy_('Visits','zone',u.zone);return rowsBy_('Visits','engineerEmail',u.email);}
function summary_(v){const {clientTokenHash,__row,...data}=v;return data;}
function invalidateDashboardStats_(){const props=PropertiesService.getScriptProperties();props.setProperty('DASHBOARD_STATS_REV',String(Number(props.getProperty('DASHBOARD_STATS_REV')||'0')+1));}
function cachedDashboardDeviceIndex_(rev){
 const cache=CacheService.getScriptCache(),key=('itek:device-index:v1:'+rev).slice(0,240),cached=cache.get(key);
 if(cached){try{return JSON.parse(cached)}catch(e){}}
 const rows=all_('Devices').map(d=>({id:d.id,visitId:d.visitId,type:d.type,subtype:d.subtype,serial:d.serial}));
 try{cache.put(key,JSON.stringify(rows),10)}catch(e){}
 return rows;
}
function dashboardStats_(u,storeRows,visitRows){
 const rev=cfg_('DASHBOARD_STATS_REV')||'0',scopeKey=u.role==='HOD'?'ALL':u.role==='RM'?u.zone:String(u.email||'').toLowerCase();
 const cache=CacheService.getScriptCache(),cacheKey=('itek:dash:v2:'+u.role+':'+scopeKey+':'+rev).slice(0,240),cached=cache.get(cacheKey);
 if(cached){try{return JSON.parse(cached)}catch(e){}}
 const stores=storeRows||visibleStores_(u),visits=visitRows||visibleVisits_(u),visitMap=new Map(visits.map(v=>[v.id,v]));
 const zoneStats={},deviceBreakdownByZone={},deviceCountByVisit={},uniqueKeys=new Set();
 const allowedZones=u.role==='HOD'?ZONES:(u.zone?[u.zone]:[...new Set(stores.map(x=>x.zone))]);
 allowedZones.forEach(z=>{zoneStats[z]={stores:0,completedStores:0,devices:0,uniqueDevices:0};deviceBreakdownByZone[z]={android:0,dotnet:0,python:0,shell:0,keonn:0,vpay:0,pay:0,reader:0,tunnel:0,total:0};});
 stores.forEach(st=>{if(!zoneStats[st.zone]){zoneStats[st.zone]={stores:0,completedStores:0,devices:0,uniqueDevices:0};deviceBreakdownByZone[st.zone]={android:0,dotnet:0,python:0,shell:0,keonn:0,vpay:0,pay:0,reader:0,tunnel:0,total:0};}zoneStats[st.zone].stores++;});
 const completedByZone={};visits.filter(v=>v.status==='Completed'&&v.visitType!=='Regular Store Visit').forEach(v=>{if(!completedByZone[v.zone])completedByZone[v.zone]=new Set();completedByZone[v.zone].add(v.storeCode);});
 Object.keys(completedByZone).forEach(z=>{if(!zoneStats[z])zoneStats[z]={stores:0,completedStores:0,devices:0,uniqueDevices:0};zoneStats[z].completedStores=completedByZone[z].size;});
 const deviceRows=cachedDashboardDeviceIndex_(rev);
 deviceRows.forEach(d=>{const v=visitMap.get(d.visitId);if(!v)return;const z=v.zone||'Unknown';if(!deviceBreakdownByZone[z])deviceBreakdownByZone[z]={android:0,dotnet:0,python:0,shell:0,keonn:0,vpay:0,pay:0,reader:0,tunnel:0,total:0};if(!zoneStats[z])zoneStats[z]={stores:0,completedStores:0,devices:0,uniqueDevices:0};
  const b=deviceBreakdownByZone[z],type=String(d.type||'').toLowerCase(),sub=String(d.subtype||'').toLowerCase();b.total++;zoneStats[z].devices++;deviceCountByVisit[v.id]=(deviceCountByVisit[v.id]||0)+1;
  if(type.includes('shell')){b.shell++;if(sub.includes('android'))b.android++;else if(sub.includes('dot'))b.dotnet++;else if(sub.includes('python'))b.python++;}
  else if(type.includes('pay')){b.pay++;if(sub.includes('keonn')||sub.includes('pykn'))b.keonn++;if(sub.includes('vpay')||sub.includes('pykc'))b.vpay++;}
  else if(type.includes('reader'))b.reader++;else if(type.includes('tunnel'))b.tunnel++;
  const serial=String(d.serial||'').trim().toUpperCase(),assetKey=serial?(String(v.storeCode||'').toUpperCase()+'|'+serial):(String(v.storeCode||'').toUpperCase()+'|ROW|'+d.id);uniqueKeys.add(assetKey);
 });
 const zoneByStore=new Map(stores.map(st=>[String(st.code||'').toUpperCase(),st.zone]));visits.forEach(v=>{if(v.storeCode&&v.zone)zoneByStore.set(String(v.storeCode).toUpperCase(),v.zone);});const uniqueByZone={};uniqueKeys.forEach(key=>{const storeCode=key.split('|')[0],zone=zoneByStore.get(storeCode);if(zone)uniqueByZone[zone]=(uniqueByZone[zone]||0)+1;});
 Object.keys(zoneStats).forEach(z=>{zoneStats[z].uniqueDevices=uniqueByZone[z]||0;});
 const stats={source:'Google Sheets',asOf:now_(),totalStores:stores.length,totalDeviceInspections:deviceRows.filter(d=>visitMap.has(d.visitId)).length,totalUniqueDevices:uniqueKeys.size,zoneStats,deviceBreakdownByZone,deviceCountByVisit,completedStoresByEngineer:{}};
 const engineerStores={};visits.filter(v=>v.status==='Completed').forEach(v=>{const k=v.engineerName||v.engineerEmail||'Unknown';if(!engineerStores[k])engineerStores[k]=new Set();engineerStores[k].add(v.storeCode);});Object.keys(engineerStores).forEach(k=>stats.completedStoresByEngineer[k]=engineerStores[k].size);
 try{cache.put(cacheKey,JSON.stringify(stats),10)}catch(e){}
 return stats;
}
function bootstrap_(u){const stores=visibleStores_(u),visits=visibleVisits_(u);return {me:{email:u.email,username:u.username,name:u.name,role:u.role,zone:u.zone},zones:ZONES,roster:ROSTER,stores:stores.map(({__row,...s})=>s),users:visibleUsers_(u).map(({__row,...x})=>({email:x.email,username:x.username,name:x.name,role:x.role,zone:x.zone,active:x.active})),visits:visits.map(v=>summary_(v)),stats:dashboardStats_(u,stores,visits)};}
function list_(u,p){const visits=visibleVisits_(u),stores=visibleStores_(u);return {visits:visits.map(summary_),stores:stores.map(({__row,...s})=>s),stats:dashboardStats_(u,stores,visits)};}
function registerStore_(u,p){const code=safe_(p.code,40).toUpperCase(),zone=safe_(p.zone,12);if(!code||!ZONES.includes(zone))throw Error('Store code and valid zone required');authorize_(u,zone);const lock=LockService.getScriptLock();lock.waitLock(20000);try{const exists=findBy_('Stores','code',code);if(exists)throw Error('Store already exists');const record={code,name:safe_(p.name,100),zone,state:safe_(p.state,80),city:safe_(p.city,80),address:safe_(p.address,500),pincode:safe_(p.pincode,10),assignedEngineer:u.role==='Engineer'?u.email:'',createdAt:now_(),createdBy:u.email};append_('Stores',[record]);invalidateDashboardStats_();audit_(u.email,'STORE_CREATED',code,record);notify_(zone,'New Store Registered',code,`${u.name} registered new store ${code} (${zone}).`);return record;}finally{lock.releaseLock();}}
function assign_(u,p){requireManager_(u);const code=safe_(p.code,40).toUpperCase(),store=findBy_('Stores','code',code);if(!store)throw Error('Store not found');authorize_(u,store.zone);const eng=findBy_('Users','email',String(p.engineerEmail||'').toLowerCase());if(eng&&(eng.role!=='Engineer'||eng.active!=='Yes'||eng.zone!==store.zone))throw Error('Engineer not found in zone');if(!eng)throw Error('Engineer not found in zone');store.assignedEngineer=eng.email;update_('Stores',store.__row,store);invalidateDashboardStats_();audit_(u.email,'ASSIGNED',code,{engineer:eng.email});return {ok:true};}
function createUser_(u,p){requireManager_(u);const createLock=LockService.getScriptLock();createLock.waitLock(20000);try{const role=safe_(p.role,12),zone=safe_(p.zone,12),email=safe_(p.email,200).toLowerCase(),username=username_(p.username);if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||!['Engineer','RM'].includes(role))throw Error('Invalid email/role');if(!/^[a-z0-9][a-z0-9._-]{3,39}$/.test(username))throw Error('Username must be 4–40 lowercase characters');if(role==='RM'&&u.role!=='HOD')throw Error('Only HOD can create RMs');if(!ZONES.includes(zone))throw Error('Invalid zone');authorize_(u,zone);if(all_('Users').some(x=>String(x.email||'').trim().toLowerCase()===email||username_(x.username)===username||String(x.name||'').trim().toLowerCase()===safe_(p.name,120).trim().toLowerCase()))throw Error('An account with this email, username or full name already exists');const password=randomSecret_().slice(0,14)+'aA1!',salt=randomSecret_();append_('Users',[{email,name:safe_(p.name,120),role,zone,active:'Yes',createdAt:now_(),username,passwordSalt:salt,passwordHash:hashPassword_(password,salt),mustChangePassword:'Yes',failedAttempts:'0',lockedUntil:''}]);audit_(u.username,'USER_CREATED',username,{role,zone});return {username,temporaryPassword:password};}finally{createLock.releaseLock();}}
function importSpareNames_(value){return String(value||'').split(/[;,|]/).map(x=>x.trim().replace(/\s*[x×]\s*(?:undefined|null|nan|\d+)$/i,'').replace(/\s*\(qty\s*(?:undefined|null|nan|\d+)\)$/i,'').trim()).filter(x=>x&&x!=='-');}
function importDeviceSignature_(d){return [d.type,d.subtype,d.serial,d.ip,d.rposIp,d.activity,d.remarks,d.ecrNumber,d.ccrNumber].map(x=>String(x||'').trim().toLowerCase()).join('|');}
function importHistory_(u,p){
 requireManager_(u);
 const rows=p.rows;
 if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('Import 1–500 normalized detail rows per batch');
 const grouped={};
 rows.forEach((r,index)=>{
  const id=safe_(r.ID,100),code=safe_(r.StoreCode,40).toUpperCase(),zone=safe_(r.Zone,20);
  if(!id||!code||!ZONES.includes(zone))throw Error('Imported row '+(index+1)+' needs a valid generated Visit ID, Store Code and Zone');
  authorize_(u,zone);
  if(!grouped[id])grouped[id]={id,code,zone,rows:[]};
  if(grouped[id].code!==code||grouped[id].zone!==zone)throw Error('Visit ID '+id+' belongs to more than one store or zone');
  grouped[id].rows.push(r);
 });
 const lock=LockService.getScriptLock();lock.waitLock(25000);
 try{
  let added=0,repaired=0,skipped=0;const importedIds=[],projections=[];
  const visitMap=new Map(all_('Visits').map(v=>[v.id,v]));
  const storeMap=new Map(all_('Stores').map(st=>[st.code,st]));
  const initialDevices=all_('Devices'),initialSpares=all_('Spares');
  const deviceMap=new Map(),spareMap=new Map();
  initialDevices.forEach(d=>{if(!deviceMap.has(d.visitId))deviceMap.set(d.visitId,[]);deviceMap.get(d.visitId).push(d)});
  initialSpares.forEach(sp=>{if(!spareMap.has(sp.visitId))spareMap.set(sp.visitId,[]);spareMap.get(sp.visitId).push(sp)});
  const makeProjection=(v,ds,ss)=>({id:v.id,storeCode:v.storeCode,zone:v.zone,engineerEmail:v.engineerEmail,engineerName:v.engineerName,visitType:v.visitType,status:v.status,createdAt:v.createdAt,updatedAt:v.updatedAt,clientStars:v.clientStars,damaged:v.damaged,devices:ds.map(d=>({type:d.type,subtype:d.subtype,amc:d.amc,spares:ss.filter(sp=>sp.deviceId===d.id).map(sp=>({name:sp.name}))}))});
  Object.values(grouped).forEach(g=>{
   const r=g.rows[0],ts=now_(),old=visitMap.get(g.id);
   const isPriorImport=!!old&&String(old.syncId||'').startsWith('HISTORY-');
   if(old&&!isPriorImport){
    const existingDevices=deviceMap.get(g.id)||[],existingSpares=spareMap.get(g.id)||[];
    projections.push(makeProjection(old,existingDevices,existingSpares));importedIds.push(g.id);enqueueProjection_(g.id);skipped++;return;
   }
   let store=storeMap.get(g.code);
   if(!store){store={code:g.code,name:safe_(r.StoreName||r.Store||g.code,100),zone:g.zone,state:safe_(r.State,80),city:safe_(r.City,80),address:safe_(r.Address,500),pincode:safe_(r.Pincode,10),assignedEngineer:'',createdAt:ts,createdBy:u.email};append_('Stores',[store]);store.__row=sheet_('Stores').getLastRow();storeMap.set(g.code,store);}
   else if(store.zone!==g.zone)throw Error('Store '+g.code+' already exists in '+store.zone+' but import says '+g.zone);
   const deviceInput=g.rows.filter(x=>safe_(x.DeviceType,80)||safe_(x.Serial,120));
   const expectedSpareRows=deviceInput.flatMap((x,i)=>importSpareNames_(x.Spares).map(name=>i+'|'+name.toLowerCase())).sort();
   if(isPriorImport){
    const oldDevices=deviceMap.get(g.id)||[],oldSpares=spareMap.get(g.id)||[];
    const sameDevices=oldDevices.length===deviceInput.length&&oldDevices.map(importDeviceSignature_).sort().join('\n')===deviceInput.map(x=>importDeviceSignature_({type:safe_(x.DeviceType,80),subtype:safe_(x.SubType,80),serial:safe_(x.Serial,120),ip:safe_(x.IP,50),rposIp:safe_(x.RPOSIP,50),activity:safe_(x.Activity,3000),remarks:safe_(x.DeviceRemarks,3000),ecrNumber:safe_(x.ECR||x.ECRNumber||x.ECRNo,80),ccrNumber:safe_(x.CCR||x.CCRNumber||x.CCRNo,80)})).sort().join('\n');
    const oldDeviceIndex=new Map(oldDevices.map((d,i)=>[d.id,i]));
    const oldSpareRows=oldSpares.map(sp=>(oldDeviceIndex.get(sp.deviceId)??-1)+'|'+String(sp.name||'').trim().toLowerCase()).sort();
    if(sameDevices&&oldSpareRows.join('\n')===expectedSpareRows.join('\n')){
     projections.push(makeProjection(old,oldDevices,oldSpares));importedIds.push(g.id);enqueueProjection_(g.id);skipped++;return;
    }
   }
   const allowed=['Draft','Pending Client','Completed','Rejected'];const wanted=safe_(r.Status,40);
   const status=allowed.includes(wanted)?wanted:(p.defaultStatus==='Completed'?'Completed':'Draft');
   const engineerName=safe_(r.Engineer||r.EngineerName,120),assignedValue=safe_(r.AssignedEngineer,200).toLowerCase(),matchedEngineer=all_('Users').find(x=>x.role==='Engineer'&&(String(x.name||'').trim().toLowerCase()===engineerName.toLowerCase()||String(x.email||'').trim().toLowerCase()===assignedValue||String(x.username||'').trim().toLowerCase()===assignedValue)),engineerEmail=(safe_(r.EngineerEmail,200)||matchedEngineer?.email||(assignedValue.includes('@')?assignedValue:'')).toLowerCase();
   const v={id:g.id,storeCode:g.code,zone:g.zone,visitType:safe_(r.VisitType,50)||'PM Visit',engineerEmail,engineerName,createdAt:safe_(r.Created,50)||ts,updatedAt:safe_(r.Updated,50)||safe_(r.Created,50)||ts,status,remarks:safe_(r.OverallRemarks,5000),damaged:safe_(r.Damaged,10)==='Yes'?'Yes':'No',damageNote:safe_(r.DamageNote,3000),clientTokenHash:'',clientExpiresAt:'',clientName:safe_(r.ClientName,120),clientStars:(Number(r.ClientStars)>0?safe_(r.ClientStars,5):''),clientFeedback:safe_(r.ClientFeedback,2000),clientDecidedAt:safe_(r.ClientDecidedAt,50),emails:JSON.stringify(String(r.Emails||'').split(/[;,|]/).map(x=>x.trim()).filter(Boolean).slice(0,3)),phones:JSON.stringify(String(r.Phones||'').split(/[;,|]/).map(x=>x.trim()).filter(Boolean).slice(0,3)),revision:'1',syncId:'HISTORY-'+g.id,ticketId:'',ticketStatus:''};
   const devices=deviceInput.map(x=>({id:uid_(),visitId:g.id,type:safe_(x.DeviceType,80)||'Other',subtype:safe_(x.SubType,80),serial:safe_(x.Serial,120),ip:safe_(x.IP,50),rposIp:safe_(x.RPOSIP,50),mac:safe_(x.MAC,80),imei:safe_(x.IMEI,80),amc:/^(yes|under amc|covered)$/i.test(String(x.UnderAMC||x.AMC||''))?'Yes':'No',activity:safe_(x.Activity,3000),remarks:safe_(x.DeviceRemarks,3000),imageIds:'[]',ecrNumber:safe_(x.ECR||x.ECRNumber||x.ECRNo,80),ccrNumber:safe_(x.CCR||x.CCRNumber||x.CCRNo,80),identityRefVisitId:''}));
   const spareRows=[];deviceInput.forEach((x,i)=>{String(x.Spares||'').split(/[;,|]/).map(z=>z.trim()).filter(Boolean).forEach(z=>{const name=safe_(z.replace(/\s*[x×]\s*(?:undefined|null|nan|\d+)$/i,'').replace(/\s*\(qty\s*(?:undefined|null|nan|\d+)\)$/i,'').trim(),100);if(name)spareRows.push({id:uid_(),visitId:g.id,deviceId:devices[i].id,name,otherText:''});});});
   if(isPriorImport){const ds=rowsBy_('Devices','visitId',g.id);rowsBy_('Spares','visitId',g.id).sort((a,b)=>b.__row-a.__row).forEach(x=>sheet_('Spares').deleteRow(x.__row));ds.sort((a,b)=>b.__row-a.__row).forEach(d=>sheet_('Devices').deleteRow(d.__row));update_('Visits',old.__row,v);repaired++;}
   else{append_('Visits',[v]);added++;}
   append_('Devices',devices);append_('Spares',spareRows);enqueueProjection_(g.id);
   if(status==='Completed'&&!store.assignedEngineer&&engineerEmail){store.assignedEngineer=engineerEmail;update_('Stores',store.__row,store);}
   visitMap.set(g.id,v);importedIds.push(g.id);projections.push(makeProjection(v,devices,spareRows));
  });
  invalidateDashboardStats_();audit_(u.email,'HISTORY_IMPORT','batch',{added,repaired,skipped,projected:projections.length,deviceRows:projections.reduce((n,v)=>n+(v.devices||[]).length,0)});
  return {added,repaired,skipped,importedIds,projections,deviceRows:projections.reduce((n,v)=>n+(v.devices||[]).length,0)};
 }finally{lock.releaseLock();}
}
function findRowsContaining_(name,column,query,limit){
 const sh=sheet_(name),idx=TABS[name].indexOf(column);if(idx<0||sh.getLastRow()<2)return [];
 const hits=sh.getRange(2,idx+1,sh.getLastRow()-1,1).createTextFinder(String(query)).matchCase(false).findAll()||[];
 const selected=hits.slice(0,Math.max(1,limit||12));if(!selected.length)return [];
 const last=TABS[name].length;return sh.getRangeList(selected.map(c=>'A'+c.getRow()+':'+columnLetter_(last)+c.getRow())).getRanges().map(r=>{const row=r.getRow(),values=r.getDisplayValues()[0];return Object.assign({__row:row},Object.fromEntries(TABS[name].map((h,j)=>[h,values[j]||''])));});
}
function columnLetter_(n){let out='';while(n){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}return out;}
function suggestReference_(u,p){
 const kind=String(p.kind||'ecr').toLowerCase()==='ccr'?'ccrNumber':'ecrNumber';
 const q=safe_(p.query,50).replace(/[^a-z0-9_-]/gi,'').toUpperCase();if(!q)return [];
 const other=kind==='ecrNumber'?'ccrNumber':'ecrNumber',found=[];
 ['Reference_Master','Devices'].forEach(tab=>{if(!TABS[tab])return;findRowsContaining_(tab,kind,q,30).forEach(r=>{const value=String(r[kind]||'').toUpperCase();if(!value)return;found.push({ecrNumber:String(r.ecrNumber||''),ccrNumber:String(r.ccrNumber||''),serial:String(r.serial||''),storeCode:String(r.storeCode||''),deviceType:String(r.deviceType||r.type||''),subtype:String(r.subtype||''),matchField:kind,matchValue:value,starts:value.startsWith(q)});});});
 const unique=new Map();found.sort((a,b)=>Number(b.starts)-Number(a.starts));found.forEach(x=>{const key=(x.ecrNumber+'|'+x.ccrNumber+'|'+x.serial).toUpperCase();if(!unique.has(key))unique.set(key,x);});return [...unique.values()].slice(0,8);
}
function deviceIdentityLookup_(storeCode,serial,ip,excludeVisitId){
 const candidates=[];const add=(rows,field,value)=>rows.forEach(d=>{if(d.visitId===excludeVisitId)return;const v=findBy_('Visits','id',d.visitId);if(!v)return;candidates.push({field,value,visitId:v.id,storeCode:v.storeCode,zone:v.zone,engineerName:v.engineerName,createdAt:v.createdAt,deviceType:d.type,subtype:d.subtype,serial:d.serial,ip:d.ip,sameStore:String(v.storeCode||'').toUpperCase()===String(storeCode||'').toUpperCase()});});
 if(serial)add(rowsBy_('Devices','serial',String(serial).trim()),'serial',serial);
 if(ip)add(rowsBy_('Devices','ip',String(ip).trim()),'ip',ip);
 const seen=new Set();return candidates.filter(x=>{const k=[x.field,x.visitId,x.serial,x.ip].join('|');if(seen.has(k))return false;seen.add(k);return true;}).slice(0,12);
}
function checkDeviceIdentity_(u,p){const store=findBy_('Stores','code',safe_(p.storeCode,40).toUpperCase());if(!store)throw Error('Select a registered store before checking device identity');authorize_(u,store.zone);if(u.role==='Engineer'&&store.assignedEngineer&&store.assignedEngineer!==u.email)throw Error('Store assigned to another engineer');const matches=deviceIdentityLookup_(store.code,safe_(p.serial,120),safe_(p.ip,50),safe_(p.visitId,80));return {matches,knownAtSameStore:matches.some(x=>x.sameStore),foundAtOtherStore:matches.some(x=>!x.sameStore)};}
function syncFailureNotice_(u,p){
 const visitId=safe_(p.visitId,100),errorId=safe_(p.errorId,100),zone=safe_(p.zone,12);if(!visitId||!errorId)throw Error('Visit ID and error ID are required');
 let v=findBy_('Visits','id',visitId);if(v){authorize_(u,v.zone);if(u.role==='Engineer'&&v.engineerEmail!==u.email)throw Error('Not authorized for this visit');}
 else if(zone)authorize_(u,zone);
 const kind='Cloud Sync Pending';const recent=rowsBy_('Notifications','visitId',visitId).find(n=>n.kind===kind&&Date.now()-Date.parse(n.createdAt||0)<6*60*60*1000);if(recent)return {notified:false,duplicate:true};
 const message=`Visit ${visitId} for store ${safe_(p.storeCode,40)} is still waiting for cloud synchronization. Error: ${errorId}. Category: ${safe_(p.category,40)}. Reason: ${safe_(p.reason,300)}. The visit remains saved locally and must be pushed when connectivity is restored.`;
 if(v)notify_(v.zone,kind,visitId,message);
 const admin=String(cfg_('SYNC_ADMIN_EMAIL')||'').trim();if(admin){append_('Notifications',[{id:uid_(),createdAt:now_(),zone:v?.zone||zone,recipient:admin,kind,visitId,message,status:'Queued'}]);try{MailApp.sendEmail({to:admin,subject:'[i-TEK Action Required] PM cloud sync pending - '+visitId,body:message});}catch(e){console.warn('Admin sync alert email failed: '+e);}}
 audit_(u.email,'SYNC_FAILURE_REPORTED',visitId,{errorId,category:safe_(p.category,40)});return {notified:!!admin||!!v,adminConfigured:!!admin};
}
function suggestSerial_(u,p){const serial=safe_(p.serial,120).trim().toUpperCase();if(serial.length<5)return [];const prefix=serial.slice(0,Math.min(8,serial.length));const matches=[];all_('AMC').forEach(x=>{const value=String(x.serial||'').trim().toUpperCase();if(value!==serial&&value.startsWith(prefix)&&matches.length<6)matches.push(value)});return matches;}
function visitPayloadHash_(u,p){
 const normalized={id:safe_(p.id,80),syncId:safe_(p.syncId,100),engineerEmail:String(u.email||'').toLowerCase(),storeCode:safe_(p.storeCode,40).toUpperCase(),visitType:safe_(p.visitType,50),remarks:safe_(p.remarks,5000),damaged:p.damaged?'Yes':'No',damageNote:safe_(p.damageNote,3000),emails:(p.emails||[]).slice(0,3).map(x=>safe_(x,200)),phones:(p.phones||[]).slice(0,3).map(x=>safe_(x,30)),final:!!p.final,devices:(p.devices||[]).map(d=>({type:safe_(d.type,80),subtype:safe_(d.subtype,80),serial:safe_(d.serial,120),ip:safe_(d.ip,50),rposIp:safe_(d.rposIp,50),mac:safe_(d.mac,80),imei:safe_(d.imei,80),ecrNumber:safe_(d.ecrNumber,80),ccrNumber:safe_(d.ccrNumber,80),activity:safe_(d.activity,3000),remarks:safe_(d.remarks,3000),imageIds:(d.imageIds||[]).map(x=>String(x)),spares:(d.spares||[]).map(x=>({name:safe_(x.name,100),otherText:safe_(x.otherText,300)})).sort((a,b)=>(a.name+'|'+a.otherText).localeCompare(b.name+'|'+b.otherText))}))};
 return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(normalized))).replace(/=+$/,'');
}
function validateVisit_(u,p,excludeVisitId){
 const store=findBy_('Stores','code',String(p.storeCode||'').toUpperCase());if(!store)throw Error('Register store before visit');authorize_(u,store.zone);
 if(u.role==='Engineer'&&store.assignedEngineer&&store.assignedEngineer!==u.email)throw Error('Store assigned to another engineer');
 if(!['PM Visit','Regular Store Visit'].includes(p.visitType))throw Error('Visit type required');
 if(!Array.isArray(p.devices)||!p.devices.length)throw Error('Add at least one device');if((p.emails||[]).length>3||(p.phones||[]).length>3)throw Error('Maximum three contacts');
 const seenSerial=new Set(),seenIp=new Set();
 p.devices.forEach((d,i)=>{
  if(!['i-TEK Shell','i-TEK Pay device','i-TEK Reader','i-TEK Tunnel'].includes(d.type)||!d.subtype||!d.serial||!d.ip)throw Error('Device '+(i+1)+' missing mandatory fields');
  const serial=String(d.serial).trim().toUpperCase(),ip=String(d.ip).trim();if(!/^([0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ip)||ip.split('.').some(n=>Number(n)>255))throw Error('Invalid device IP');
  if(d.rposIp&&d.type!=='i-TEK Pay device')throw Error('RPOS IP only for Pay device');if(d.rposIp&&(!/^([0-9]{1,3}\.){3}[0-9]{1,3}$/.test(d.rposIp)||d.rposIp.split('.').some(n=>Number(n)>255)))throw Error('Invalid RPOS IP');
  if(seenSerial.has(serial))throw Error('Duplicate serial number within this visit: '+serial);seenSerial.add(serial);
  if(seenIp.has(ip))throw Error('Duplicate IP address within this visit: '+ip);seenIp.add(ip);
  if((d.imageIds||[]).length>2)throw Error('Maximum 2 images per device');
  const known=deviceIdentityLookup_(store.code,serial,ip,excludeVisitId);
  const otherStoreSerial=known.find(x=>x.field==='serial'&&!x.sameStore);if(otherStoreSerial)throw Error('Device serial number is already registered at another store ('+otherStoreSerial.storeCode+'). Resolve the device transfer before submitting.');
  const ipDifferentSerial=known.find(x=>x.field==='ip'&&x.sameStore&&String(x.serial||'').toUpperCase()!==serial);if(ipDifferentSerial)throw Error('IP address '+ip+' is already assigned to another serial number at this store.');
  const same=known.find(x=>x.sameStore&&x.field==='serial');d.identityRefVisitId=same?same.visitId:'';d.identityStatus=same?'Previously registered at this store':'New device identity';
 });return store;
}
function deviceSignature_(d,spares){
 const imgs=(()=>{try{return JSON.stringify(JSON.parse(d.imageIds||'[]'));}catch(e){return '[]';}})();
 const spareSig=(spares||[]).filter(x=>x.deviceId===d.id).map(x=>[x.name||'',x.otherText||''].join('|')).sort().join('~');
 return [d.type,d.subtype,d.serial,d.ip,d.rposIp,d.mac,d.imei,d.ecrNumber,d.ccrNumber,d.activity,d.remarks,imgs,spareSig].map(x=>String(x||'').trim()).join('¦');
}
function expectedDeviceSignature_(d){
 const spareSig=(d.spares||[]).map(x=>[safe_(x.name,100),safe_(x.otherText,300)].join('|')).sort().join('~');
 return [d.type,safe_(d.subtype,80),safe_(d.serial,120),safe_(d.ip,50),safe_(d.rposIp,50),safe_(d.mac,80),safe_(d.imei,80),safe_(d.ecrNumber,80),safe_(d.ccrNumber,80),safe_(d.activity,3000),safe_(d.remarks,3000),JSON.stringify(d.imageIds||[]),spareSig].map(x=>String(x||'').trim()).join('¦');
}
function replaceVisitDevices_(visit,p,allowPartialRepair){
 const existing=rowsBy_('Devices','visitId',visit.id).sort((a,b)=>a.__row-b.__row),oldIds=new Set(existing.map(d=>d.id)),oldSpares=rowsBy_('Spares','visitId',visit.id).filter(x=>oldIds.has(x.deviceId));
 const expected=(p.devices||[]).map(expectedDeviceSignature_),actual=existing.map(d=>deviceSignature_(d,oldSpares));
 if(expected.length===actual.length&&expected.every((x,i)=>x===actual[i]))return false;
 if(!allowPartialRepair)throw Error('Existing submitted visit details differ from the retry payload. Legacy records without a payload hash are protected from overwrite.');
 // For already-submitted/approved visits, only repair missing rows when every stored row
 // is an exact prefix/subset of the submitted payload. Never overwrite conflicting history.
 const expectedBySerial=new Map((p.devices||[]).map(d=>[String(d.serial||'').trim().toUpperCase(),d]));
 const existingIsSubset=existing.every(d=>{
  const exp=expectedBySerial.get(String(d.serial||'').trim().toUpperCase());if(!exp)return false;
  const expectedCore=[exp.type,safe_(exp.subtype,80),safe_(exp.serial,120),safe_(exp.ip,50),safe_(exp.rposIp,50),safe_(exp.mac,80),safe_(exp.imei,80),safe_(exp.ecrNumber,80),safe_(exp.ccrNumber,80),safe_(exp.activity,3000),safe_(exp.remarks,3000)].map(x=>String(x||'').trim()).join('¦');
  const actualCore=[d.type,d.subtype,d.serial,d.ip,d.rposIp,d.mac,d.imei,d.ecrNumber,d.ccrNumber,d.activity,d.remarks].map(x=>String(x||'').trim()).join('¦');
  if(expectedCore!==actualCore)return false;
  const saved=oldSpares.filter(x=>x.deviceId===d.id).map(x=>[x.name||'',x.otherText||''].join('|'));
  const wanted=(exp.spares||[]).map(x=>[safe_(x.name,100),safe_(x.otherText,300)].join('|'));
  return saved.every(x=>wanted.includes(x));
 });
 if(!existingIsSubset||existing.length>expected.length||oldSpares.length>(p.devices||[]).reduce((n,d)=>n+(d.spares||[]).length,0))throw Error('Submitted visit details differ from the original payload. Existing history was not overwritten.');
 oldSpares.sort((a,b)=>b.__row-a.__row).forEach(x=>sheet_('Spares').deleteRow(x.__row));
 existing.sort((a,b)=>b.__row-a.__row).forEach(d=>sheet_('Devices').deleteRow(d.__row));
 const devices=(p.devices||[]).map(d=>({id:uid_(),visitId:visit.id,type:d.type,subtype:safe_(d.subtype,80),serial:safe_(d.serial,120),ip:safe_(d.ip,50),rposIp:safe_(d.rposIp,50),mac:safe_(d.mac,80),imei:safe_(d.imei,80),amc:amcLookup_(d.serial)?'Yes':'No',activity:safe_(d.activity,3000),remarks:safe_(d.remarks,3000),imageIds:JSON.stringify(d.imageIds||[]),ecrNumber:safe_(d.ecrNumber,80),ccrNumber:safe_(d.ccrNumber,80),identityRefVisitId:safe_(d.identityRefVisitId,80)}));
 append_('Devices',devices);append_('Spares',devices.flatMap((d,i)=>(p.devices[i].spares||[]).map(sp=>({id:uid_(),visitId:visit.id,deviceId:d.id,name:safe_(sp.name,100),otherText:safe_(sp.otherText,300)}))));
 const refs=devices.filter(d=>d.ecrNumber||d.ccrNumber).map(d=>({ecrNumber:d.ecrNumber,ccrNumber:d.ccrNumber,serial:d.serial,storeCode:visit.storeCode,deviceType:d.type,subtype:d.subtype,active:'Yes'}));
 refs.forEach(r=>{const exists=(r.ecrNumber?findBy_('Reference_Master','ecrNumber',r.ecrNumber):null)||(r.ccrNumber?findBy_('Reference_Master','ccrNumber',r.ccrNumber):null);if(!exists)append_('Reference_Master',[r]);});
 return true;
}
function saveVisit_(u,p){
 if(u.role!=='Engineer'&&u.role!=='HOD')throw Error('Engineer access required');
 const lock=LockService.getScriptLock();lock.waitLock(25000);
 try{
  const id=safe_(p.id,80)||uid_(),syncId=safe_(p.syncId,100)||id,old=findBy_('Visits','id',id)||findBy_('Visits','syncId',syncId);
  if(old&&old.engineerEmail!==u.email)throw Error('Cannot modify another engineer visit');
  const store=validateVisit_(u,p,old?.id||''),payloadHash=visitPayloadHash_(u,p);
  if(old&&old.status!=='Draft'){
   if(old.syncId!==syncId||old.storeCode!==store.code)throw Error('Submitted visit identity does not match the saved record');
   if(old.syncPayloadHash&&old.syncPayloadHash!==payloadHash)throw Error('Submitted visit is immutable. The retry payload differs from the original submission.');
   const repaired=replaceVisitDevices_(old,p,!!old.syncPayloadHash);if(repaired){invalidateDashboardStats_();audit_(u.email,'VISIT_DETAIL_REPAIRED',old.id,{devices:(p.devices||[]).length});}
   enqueueProjection_(old.id);
   return {id:old.id,status:old.status,cloudSynced:true,duplicate:!repaired,detailsRepaired:repaired,deviceCount:(p.devices||[]).length};
  }
  const ts=now_(),status=p.final?'Pending Client':'Draft';
  const v={id:old?old.id:id,storeCode:store.code,zone:store.zone,visitType:p.visitType,engineerEmail:u.email,engineerName:u.name,createdAt:old?old.createdAt:ts,updatedAt:ts,status,remarks:safe_(p.remarks,5000),damaged:p.damaged?'Yes':'No',damageNote:safe_(p.damageNote,3000),clientTokenHash:old?old.clientTokenHash:'',clientExpiresAt:old?old.clientExpiresAt:'',clientName:'',clientStars:'',clientFeedback:'',clientDecidedAt:'',emails:JSON.stringify((p.emails||[]).slice(0,3)),phones:JSON.stringify((p.phones||[]).slice(0,3)),revision:String(Number(old?.revision||0)+1),syncId,ticketId:old?.ticketId||'',ticketStatus:old?.ticketStatus||'',syncPayloadHash:payloadHash};
  if(old)update_('Visits',old.__row,v);else append_('Visits',[v]);
  replaceVisitDevices_(v,p);
  enqueueProjection_(v.id);invalidateDashboardStats_();
  audit_(u.email,'VISIT_'+(p.final?'SUBMITTED':'DRAFT'),v.id,{devices:(p.devices||[]).length});
  if(p.final&&u.role==='Engineer'&&!store.assignedEngineer){store.assignedEngineer=u.email;update_('Stores',store.__row,store);}
  if(p.final)notify_(store.zone,'PM submitted for customer approval',v.id,`PM visit ${v.id} submitted at ${store.code} by ${u.name}.`);
  if(p.damaged){notify_(store.zone,'Device damaged / Pune HO',v.id,`Device damaged at ${store.code}. Engineer ${u.name}. ${v.damageNote}`);tryCreateVtiger_(v);}
  return {id:v.id,status,cloudSynced:true,deviceCount:(p.devices||[]).length};
 }finally{lock.releaseLock();}
}
function getVisit_(u,id){const v=findBy_('Visits','id',id);if(!v)throw Error('Visit not found');if(u.role==='Engineer'&&v.engineerEmail!==u.email)throw Error('Access denied');authorize_(u,v.zone);return detail_(v);}
function detail_(v){const d=rowsBy_('Devices','visitId',v.id);const sp=rowsBy_('Spares','visitId',v.id);return {...summary_(v),devices:d.map(({__row,...x})=>({...x,spares:sp.filter(s=>s.deviceId===x.id).map(({__row,...s})=>s)}))};}
function uploadImage_(u,p){if(!p.data||!/^image\/(jpeg|png|webp)$/.test(p.mime))throw Error('Only JPEG/PNG/WebP images');const raw=Utilities.base64Decode(p.data);if(raw.length>1200000)throw Error('Image exceeds 1.2MB compressed limit');const folderId=cfg_('DRIVE_FOLDER_ID');if(!folderId)throw Error('DRIVE_FOLDER_ID not configured');const f=DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(raw,p.mime,'PM-'+uid_()+'.jpg'));audit_(u.email,'IMAGE_UPLOADED',f.getId(),{});return {id:f.getId()};}
function newApprovalLink_(u,p){const v=findBy_('Visits','id',p.id);if(!v||v.status!=='Pending Client')throw Error('Visit not ready for approval');if(u.role==='Engineer'&&v.engineerEmail!==u.email)throw Error('Access denied');authorize_(u,v.zone);const token=Utilities.getUuid()+Utilities.getUuid(),expires=new Date(Date.now()+30*60*1000).toISOString();v.clientTokenHash=tokenHash_(token);v.clientExpiresAt=expires;update_('Visits',v.__row,v);const base=cfg_('PUBLIC_PORTAL_URL')||ScriptApp.getService().getUrl();return {url:base.replace(/\/$/,'')+'/approve/'+encodeURIComponent(token),expiresAt:expires};}
function clientFind_(token){if(!token||token.length>200)throw Error('Invalid approval link');const hash=tokenHash_(token);const v=findBy_('Visits','clientTokenHash',hash);if(!v||new Date(v.clientExpiresAt).getTime()<Date.now())throw Error('Approval link expired or invalid');return v;}
function clientRead_(token){const v=clientFind_(token);return detail_(v);}
function clientDecision_(p){const lock=LockService.getScriptLock();lock.waitLock(20000);try{const v=clientFind_(p.token);if(v.status!=='Pending Client')throw Error('Decision already recorded');if(!['approve','reject'].includes(p.decision))throw Error('Select approve/reject');v.status=p.decision==='approve'?'Completed':'Rejected';v.clientName=safe_(p.name,120);if(!v.clientName)throw Error('Customer name required');v.clientStars=String(Math.max(1,Math.min(5,Number(p.stars)||1)));v.clientFeedback=safe_(p.feedback,2000);v.clientDecidedAt=now_();v.updatedAt=v.clientDecidedAt;update_('Visits',v.__row,v);enqueueProjection_(v.id);invalidateDashboardStats_();audit_('Customer:'+v.clientName,'CLIENT_'+v.status.toUpperCase(),v.id,{stars:v.clientStars});if(v.status==='Rejected')notify_(v.zone,'Client rejected PM',v.id,`Client rejected PM ${v.id} at store ${v.storeCode}. ${v.clientFeedback}`);else notify_(v.zone,'PM completed and approved',v.id,`Customer ${v.clientName} approved PM ${v.id} for store ${v.storeCode}. Rating: ${v.clientStars}/5.`);return {id:v.id,status:v.status};}finally{lock.releaseLock();}}
function tryCreateVtiger_(v){const url=cfg_('VTIGER_WEBHOOK_URL'),secret=cfg_('VTIGER_WEBHOOK_SECRET');if(!url||!secret)return;try{const resp=UrlFetchApp.fetch(url,{method:'post',contentType:'application/json',headers:{'X-ITEK-Secret':secret},payload:JSON.stringify({event:'damage',visitId:v.id,subject:`${v.storeCode} PM Visit ${v.zone} on ${v.createdAt.slice(0,10)}`,note:v.damageNote}),muteHttpExceptions:true});if(resp.getResponseCode()>=300)throw Error('Vtiger connector HTTP '+resp.getResponseCode());}catch(e){console.error('Vtiger integration failed '+e);}}

function serviceActor_(email){const u=findBy_('Users','email',String(email||'').trim().toLowerCase());if(!u||u.active!=='Yes')throw Error('Service actor is missing or inactive');return u;}
function serviceClientDecision_(p){
 const token=String(p.token||''),hash=tokenHash_(token),v=findBy_('Visits','clientTokenHash',hash);if(!v)throw Error('Customer approval token not recognized');
 const decision=p.decision==='approve'?'Completed':p.decision==='reject'?'Rejected':'';if(!decision)throw Error('Select approve/reject');
 const name=safe_(p.name,120),stars=String(Math.max(1,Math.min(5,Number(p.stars)||1))),feedback=safe_(p.feedback,2000);if(!name)throw Error('Customer name required');
 if(v.status!=='Pending Client'){
  if(v.status===decision&&v.clientName===name&&String(v.clientStars)===stars&&v.clientFeedback===feedback)return {id:v.id,status:v.status,idempotent:true};
  throw Error('A different customer decision has already been recorded');
 }
 const accepted=Date.parse(p.validatedAt||''),expires=Date.parse(v.clientExpiresAt||'');
 if(!Number.isFinite(accepted)||!Number.isFinite(expires)||accepted>expires||accepted>Date.now()+60000)throw Error('Approval link was expired when the decision was accepted');
 const lock=LockService.getScriptLock();lock.waitLock(20000);try{
  const latest=findBy_('Visits','id',v.id);if(latest.status!=='Pending Client'){if(latest.status===decision&&latest.clientName===name&&String(latest.clientStars)===stars&&latest.clientFeedback===feedback)return {id:latest.id,status:latest.status,idempotent:true};throw Error('A different customer decision has already been recorded');}
  latest.status=decision;latest.clientName=name;latest.clientStars=stars;latest.clientFeedback=feedback;latest.clientDecidedAt=now_();latest.updatedAt=latest.clientDecidedAt;update_('Visits',latest.__row,latest);enqueueProjection_(latest.id);
  audit_('Customer:'+name,'CLIENT_'+decision.toUpperCase(),latest.id,{stars});
  if(decision==='Rejected')notify_(latest.zone,'Client rejected PM',latest.id,`Client rejected PM ${latest.id} at store ${latest.storeCode}. ${feedback}`);else notify_(latest.zone,'PM completed and approved',latest.id,`Customer ${name} approved PM ${latest.id} for store ${latest.storeCode}. Rating: ${stars}/5.`);
  return {id:latest.id,status:decision};
 }finally{lock.releaseLock();}
}
function syncFailureNoticeService_(p){
 const visitId=safe_(p.visitId,100),errorId=safe_(p.errorId,100),zone=safe_(p.zone,12);if(!visitId||!errorId)throw Error('Visit ID and error ID required');
 const v=findBy_('Visits','id',visitId),targetZone=v?v.zone:zone;if(!targetZone)throw Error('Zone required for sync alert');
 const kind='Cloud Sync Pending',recent=rowsBy_('Notifications','visitId',visitId).find(n=>n.kind===kind&&Date.now()-Date.parse(n.createdAt||0)<6*60*60*1000);if(recent)return {notified:false,duplicate:true};
 const message=`PM visit ${visitId} at ${safe_(p.storeCode||v?.storeCode,40)} is waiting for cloud synchronization. Error ${errorId}; category ${safe_(p.category,40)}; reason ${safe_(p.reason,300)}. Local data remains on the engineer device and will be retried.`;
 if(v)notify_(targetZone,kind,visitId,message);
 const admin=String(cfg_('SYNC_ADMIN_EMAIL')||'').trim();if(admin){append_('Notifications',[{id:uid_(),createdAt:now_(),zone:targetZone,recipient:admin,kind,visitId,message,status:'Queued'}]);try{MailApp.sendEmail({to:admin,subject:'[i-TEK Action Required] Cloud sync pending - '+visitId,body:message});}catch(e){console.warn('Admin alert delivery failed: '+e);}}
 audit_('SYSTEM','SYNC_FAILURE_ALERT',visitId,{errorId,category:p.category||'',adminConfigured:!!admin,rmNotified:!!v});return {notified:!!admin,adminConfigured:!!admin,rmNotified:!!v};
}
function serviceApi_(request){const expected=cfg_('SERVICE_API_SECRET');if(!expected||!request.serviceSecret||request.serviceSecret!==expected)throw Error('Service authorization failed');const p=request.payload||{};switch(request.action){case 'saveVisit':return saveVisit_(serviceActor_(request.actorEmail),p);case 'getVisitService':return getVisit_(serviceActor_(request.actorEmail),p.id);case 'getVisitInternalService':{const v=findBy_('Visits','id',p.id);if(!v)throw Error('Visit not found');return detail_(v);}case 'clientDecisionService':return serviceClientDecision_(p);case 'syncFailureNoticeService':return syncFailureNoticeService_(p);case 'getProjectionQueueService':return getProjectionQueueService_(p.limit);case 'markProjectionSyncedService':return markProjectionSyncedService_(p.visitId);case 'markProjectionBatchService':return markProjectionBatchService_(p.visitIds);case 'markProjectionFailedService':return markProjectionFailedService_(p);default:throw Error('Service action not allowed');}}
// Vercel bridge: API returns JSON; employee authorization remains in api().
function doPost(e){try{const request=JSON.parse(e.postData.contents||'{}');if(!/^[a-zA-Z]{2,50}$/.test(request.action||''))throw Error('Invalid action');const result=request.serviceSecret?serviceApi_(request):api(request.token||'',request.action,request.payload||{});return ContentService.createTextOutput(JSON.stringify({ok:true,data:result})).setMimeType(ContentService.MimeType.JSON);}catch(err){return ContentService.createTextOutput(JSON.stringify({ok:false,error:String(err.message||err),errorId:'ITEK-SHEETS-'+Utilities.getUuid().slice(0,8).toUpperCase(),category:'SHEETS',remark:'Google Sheets backend request failed'})).setMimeType(ContentService.MimeType.JSON);}}
