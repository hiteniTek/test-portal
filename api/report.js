import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {sheets} from './_lib.js';
import {fail} from './errors.js';
import {ITEK_LOGO_PNG,RELIANCE_LOGO_PNG} from './_report-assets.js';

const C={navy:rgb(.09,.15,.24),yellow:rgb(.96,.65,.14),ink:rgb(.12,.16,.22),muted:rgb(.38,.43,.49),line:rgb(.82,.85,.89),pale:rgb(.96,.97,.98),green:rgb(.10,.43,.29),red:rgb(.72,.17,.19),white:rgb(1,1,1)};
function safeFile(v){return String(v||'Store').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60)}
function fmtDate(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'})}
function text(v){return String(v??'').trim()||'—'}
export default async function handler(req,res){
 if(req.method!=='POST')return fail(res,Error('Method not allowed'),405,'VALIDATION');
 try{
  const {token,id}=req.body||{};if(!token||!id)throw Error('Sign in and visit ID required');
  const v=await sheets('getVisit',{id},token);const pdf=await PDFDocument.create();pdf.setTitle(`PM Sign-off - ${v.storeCode||''} - ${v.id||''}`);pdf.setAuthor('i-TEK | Infotek Software & Systems Pvt. Ltd.');pdf.setSubject('Preventive Maintenance Visit and Customer Sign-off');
  const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const iLogo=await pdf.embedPng(Buffer.from(ITEK_LOGO_PNG,'base64')),rLogo=await pdf.embedPng(Buffer.from(RELIANCE_LOGO_PNG,'base64'));
  const W=595.28,H=841.89,M=38,CW=W-M*2;let page,y,pageNo=0;
  function logo(img,x,top,maxW,maxH){const scale=Math.min(maxW/img.width,maxH/img.height);const w=img.width*scale,h=img.height*scale;page.drawImage(img,{x,y:top-h,width:w,height:h});}
  function newPage(){page=pdf.addPage([W,H]);pageNo++;y=H-45;page.drawRectangle({x:0,y:H-12,width:W,height:12,color:C.yellow});logo(iLogo,M,H-24,122,48);logo(rLogo,W-M-108,H-24,104,48);page.drawText('PREVENTIVE MAINTENANCE', {x:190,y:H-47,font:bold,size:10,color:C.navy});page.drawText('VISIT & CUSTOMER SIGN-OFF REPORT',{x:190,y:H-62,font:bold,size:10,color:C.navy});page.drawLine({start:{x:M,y:H-92},end:{x:W-M,y:H-92},thickness:1,color:C.line});y=H-115;}
  function checkSpace(h=25){if(y-h<68)newPage();}
  function section(title){checkSpace(34);page.drawRectangle({x:M,y:y-5,width:CW,height:21,color:C.navy});page.drawText(title.toUpperCase(),{x:M+9,y:y+2,font:bold,size:9,color:C.white});y-=25;}
  function field(label,value,x,w,opts={}){let lines=pdfLineWrap(String(value??'—'),font,opts.size||9,w-12);let first=true;while(lines.length){const chunk=lines.splice(0,9);const h=Math.max(31,chunk.length*11+17);checkSpace(h+4);page.drawRectangle({x,y:y-h,width:w,height:h,borderColor:C.line,borderWidth:.65,color:opts.shade?C.pale:C.white});page.drawText((first?label:label+' (continued)').toUpperCase(),{x:x+7,y:y-12,font:bold,size:6.5,color:C.muted});chunk.forEach((line,i)=>page.drawText(line,{x:x+7,y:y-24-i*11,font,size:opts.size||9,color:C.ink}));y-=h+6;first=false;}}
  function pair(a,b){const gap=9,w=(CW-gap)/2;const la=pdfLineWrap(String(a[1]??'—'),font,9,w-12),lb=pdfLineWrap(String(b[1]??'—'),font,9,w-12);const h=Math.max(31,Math.min(9,Math.max(la.length,lb.length))*11+17);checkSpace(h+4);[[a,la,M],[b,lb,M+w+gap]].forEach(([item,lines,x])=>{page.drawRectangle({x,y:y-h,width:w,height:h,borderColor:C.line,borderWidth:.65,color:C.white});page.drawText(String(item[0]).toUpperCase(),{x:x+7,y:y-12,font:bold,size:6.5,color:C.muted});lines.slice(0,9).forEach((line,i)=>page.drawText(line,{x:x+7,y:y-24-i*11,font,size:9,color:C.ink}));});y-=h+6;if(la.length>9)field(a[0],String(a[1]).split(' ').slice(la.slice(0,9).join(' ').split(' ').length).join(' '),M,w);if(lb.length>9)field(b[0],String(b[1]).split(' ').slice(lb.slice(0,9).join(' ').split(' ').length).join(' '),M+w+gap,w);}
  function table(headers,rows,widths){const headH=21;checkSpace(headH+26);let x=M;page.drawRectangle({x:M,y:y-headH,width:CW,height:headH,color:C.pale,borderColor:C.line,borderWidth:.6});headers.forEach((h,i)=>{page.drawText(String(h).toUpperCase(),{x:x+5,y:y-14,font:bold,size:6.5,color:C.navy});x+=widths[i]});y-=headH;for(const row of rows){const vals=row.map(v=>String(v??'—'));const wrapped=vals.map((v,i)=>pdfLineWrap(v,font,7,widths[i]-9));const lines=Math.max(1,...wrapped.map(a=>a.length));const rh=Math.max(20,lines*9+9);checkSpace(rh);x=M;page.drawRectangle({x:M,y:y-rh,width:CW,height:rh,color:(rows.indexOf(row)%2?C.white:C.pale),borderColor:C.line,borderWidth:.35});wrapped.forEach((arr,i)=>{arr.forEach((t,j)=>page.drawText(t,{x:x+5,y:y-11-j*9,font,size:7,color:C.ink}));x+=widths[i]});y-=rh;}y-=9;}
  function paragraph(label,value){const str=`${label}: ${text(value)}`;const lines=pdfLineWrap(str,font,8.5,CW-12);const h=lines.length*12+6;checkSpace(h);lines.forEach((line,i)=>page.drawText(line,{x:M+5,y:y-i*12,font,size:8.5,color:C.ink}));y-=h;}
  newPage();
  page.drawText('REPORT REFERENCE',{x:M,y,font:bold,size:7,color:C.muted});page.drawText(String(v.id||'—'),{x:M+108,y,font:bold,size:9,color:C.navy});page.drawText(`Generated ${fmtDate(new Date().toISOString())}`,{x:W-M-170,y,font,size:7,color:C.muted});y-=20;
  section('1. Store and visit information');
  pair(['Store / Site Code',v.storeCode],['Store Name',v.storeName]);
  pair(['Zone',v.zone],['Visit Type',v.visitType]);
  pair(['Store Address',v.storeAddress||v.address],['City / State / PIN',[v.storeCity||v.city,v.storeState||v.state,v.storePincode||v.pincode].filter(Boolean).join(' / ')]);
  pair(['Visit Date & Time',fmtDate(v.createdAt)],['Last Updated',fmtDate(v.updatedAt)]);
  pair(['Engineer',v.engineerName||v.engineer],['Engineer Email',v.engineerEmail]);
  paragraph('Customer contact emails',(Array.isArray(v.emails)?v.emails:parseList(v.emails)).join(', '));
  paragraph('Customer contact numbers',(Array.isArray(v.phones)?v.phones:parseList(v.phones)).join(', '));
  section(`2. Device inspection and maintenance (${(v.devices||[]).length} devices)`);
  const devices=v.devices||[];
  if(devices.length){const counts=new Map();devices.forEach(d=>{const k=[text(d.type),text(d.subtype)].join(' | ');counts.set(k,(counts.get(k)||0)+1)});table(['Device Type','Sub-type / Model','Count'],[...counts.entries()].map(([k,n])=>{const a=k.split(' | ');return [a[0],a[1],String(n)]}),[210,230,79]);}
  if(!devices.length)paragraph('Device detail','No device details were recorded for this visit.');
  for(let i=0;i<devices.length;i++){
   const d=devices[i];checkSpace(55);page.drawRectangle({x:M,y:y-21,width:CW,height:21,color:rgb(.95,.96,.97)});page.drawText(`DEVICE ${i+1}  |  ${text(d.type)}  |  ${text(d.subtype)}`,{x:M+8,y:y-14,font:bold,size:9,color:C.navy});y-=28;
   pair(['Serial Number',d.serial],['IP Address',d.ip]);
   if(d.rposIp)field('RPOS System IP Address',d.rposIp,M,CW);
   pair(['ECR Number',d.ecrNumber||'—'],['CCR Number',d.ccrNumber||'—']);
   pair(['AMC Coverage',d.amc||d.underAMC],['MAC / IMEI',[d.mac,d.imei].filter(Boolean).join(' / ')]);
   if(d.identityRefVisitId)paragraph('Asset continuity',`Previously recorded at this store under visit ${d.identityRefVisitId}`);
   field('Activity Performed',d.activity,M,CW,{shade:true});
   const spareText=(d.spares||[]).map(s=>s.name==='others'?(s.otherText||'Others'):s.name).filter(Boolean).join(', ')||'No spares replaced';
   field('Spares Replaced',spareText,M,CW);
   field('Device Remarks',d.remarks,M,CW);
   y-=3;
  }
  section('3. Visit summary and escalation');
  field('Overall Engineer Remarks',v.remarks,M,CW,{shade:true});
  pair(['Device Damaged / Sent to Pune HO',v.damaged==='Yes'?'YES':'NO'],['Escalation / Damage Details',v.damageNote]);
  section('4. Customer acknowledgement and service feedback');
  pair(['PM Sign-off Status',v.status],['Customer / Store Representative',v.clientName]);
  pair(['Service Rating',v.clientStars?`${v.clientStars} / 5`:'Not provided'],['Customer Decision Date',fmtDate(v.clientDecidedAt)]);
  field('Customer Feedback / Remarks',v.clientFeedback,M,CW,{shade:true});
  checkSpace(92);y-=12;
  const sigGap=30,sigW=(CW-sigGap)/2;
  page.drawLine({start:{x:M,y},end:{x:M+sigW,y},thickness:.8,color:C.muted});page.drawLine({start:{x:M+sigW+sigGap,y},end:{x:M+CW,y},thickness:.8,color:C.muted});
  page.drawText('i-TEK Engineer Signature',{x:M,y:y-14,font:bold,size:8,color:C.ink});page.drawText('Reliance Store Representative Signature',{x:M+sigW+sigGap,y:y-14,font:bold,size:8,color:C.ink});
  page.drawText('Name: ______________________________',{x:M,y:y-31,font,size:7,color:C.muted});page.drawText('Name: ______________________________',{x:M+sigW+sigGap,y:y-31,font,size:7,color:C.muted});
  page.drawText('Date: _______________________________',{x:M,y:y-45,font,size:7,color:C.muted});page.drawText('Date: _______________________________',{x:M+sigW+sigGap,y:y-45,font,size:7,color:C.muted});
  const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:M,y:42},end:{x:W-M,y:42},thickness:.55,color:C.line});p.drawText('i-TEK | Infotek Software & Systems Pvt. Ltd.  •  Confidential service record',{x:M,y:28,font,size:6.5,color:C.muted});p.drawText(`Page ${i+1} of ${pages.length}`,{x:W-M-65,y:28,font,size:6.5,color:C.muted});});
  const bytes=await pdf.save();res.setHeader('Content-Type','application/pdf');res.setHeader('Cache-Control','no-store');res.setHeader('Content-Disposition',`attachment; filename="iTEK_PM_Signoff_${safeFile(v.storeCode)}_${safeFile(v.id)}.pdf"`);return res.status(200).send(Buffer.from(bytes));
 }catch(e){return fail(res,e)}
}
function pdfLineWrap(value,font,size,maxWidth){const words=String(value||'—').replace(/\s+/g,' ').split(' '),out=[];let line='';for(const word of words){const test=line?line+' '+word:word;if(font.widthOfTextAtSize(test,size)>maxWidth&&line){out.push(line);line=word}else line=test;}if(line)out.push(line);return out.length?out:['—'];}
function parseList(value){try{const x=JSON.parse(value);return Array.isArray(x)?x:[]}catch(e){return String(value||'').split(/[;,]/).map(x=>x.trim()).filter(Boolean)}}
