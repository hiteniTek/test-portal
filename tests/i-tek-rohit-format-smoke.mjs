import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../public/client.js', import.meta.url), 'utf8');
const start = source.indexOf('const HISTORY_HEADER_ALIASES=');
const end = source.indexOf('async function importHistoryFile', start);
assert.ok(start >= 0 && end > start, 'History import helpers must exist');
const XLSX = { utils: { sheet_to_json: value => value.rows } };
const context = { XLSX, Map, Set, Date, Math, String, Number, RegExp, Array, Object };
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);

const visitHeaders = ['ID','Created','Updated','VisitType','Zone','CrossZone','StoreCode','Address','State','Pincode','Emails','Phones','Engineer','EngineerZone','AssignedEngineer','Status','OverallRemarks','ClientStars','ClientFeedback','DeviceType','SubType','Serial','IP','UnderAMC','Activity','Spares','DeviceRemarks'];
const rows = [visitHeaders];
const zones = ['East','South'];
const deviceTypes = ['i-TEK Pay device','i-TEK Shell'];
for (let i = 0; i < 100; i++) {
  const visitIndex = i < 35 ? (i % 5) : (5 + (i % 11));
  const id = `VISIT-${String(visitIndex + 1).padStart(2,'0')}`;
  const zone = visitIndex < 5 ? 'East' : 'South';
  const device = deviceTypes[i % 2 === 0 ? 0 : 1];
  const subtype = device === 'i-TEK Pay device' ? (i % 3 === 0 ? 'Vpay (PYKC)' : 'Keonn (PYKN)') : (i % 3 === 0 ? 'Android' : 'Python');
  const spare = i % 4 === 0 ? 'detacher set×undefined, pay device screws×undefined' : (i % 4 === 1 ? 'B-type Display×undefined, HDMI cable×undefined, Micro USB cable×undefined' : '');
  rows.push([
    id, '2026-10-26T07:56:59.743Z', '2026-10-26T07:56:59.748Z', 'PM Visit', zone, 'No', `STORE-${String(visitIndex+1).padStart(3,'0')}`,
    'Asansol', 'West Bengal', '713301', 'store@example.com', '9000000000', 'Rohit Mondal', zone, '', 'Pending Client',
    'All device working fine', 0, '', device, subtype, String(20220901010000 + i).padStart(14,'0'), `10.105.230.${i%250+1}`, i%9===0?'No':'Yes', 'Physical check', spare, 'Working'
  ]);
}
const storeHeaders = ['StoreCode','Zone','State','Engineer','Status','VisitDate','Devices','Stars','Feedback'];
const storeRows = [storeHeaders];
for (let i=0;i<16;i++) storeRows.push([`STORE-${String(i+1).padStart(3,'0')}`,i<5?'East':'South','West Bengal','Rohit Mondal','Pending Client','26 Oct 2026, 01:26 pm',6,'','']);
const summaryRows = [['Metric','Value'],['Latest stores in scope',16],['Visits in scope',16],['Completed latest stores',0],['Pending latest stores',16],['Device rows',100]];
const result = context.normalizeHistoryWorkbook({
  SheetNames:['Visit_Detail','Store_Status','Summary'],
  Sheets:{Visit_Detail:{rows},Store_Status:{rows:storeRows},Summary:{rows:summaryRows}}
},'Completed');

assert.equal(result.visitCount,16,'Expected 16 unique visits');
assert.equal(result.rows.length,100,'Expected 100 device detail rows');
assert.equal(result.rows.filter(r=>r.DeviceType||r.Serial).length,100,'All 100 rows should be device detail');
assert.equal(result.storeSummaryRows,16,'Store_Status must be metadata, not extra visits');
assert.deepEqual(result.ignoredSummarySheets,['Summary']);
assert.ok(result.sheets.some(s=>s.name==='Store_Status'&&s.metadataOnly));
assert.ok(result.rows.every(r=>r.Status==='Pending Client'),'Preserve the workbook status instead of overriding it with the default');
assert.ok(result.rows.every(r=>typeof r.Serial==='string'),'Serial numbers must remain strings');
assert.ok(result.rows.every(r=>!String(r.Spares).includes('undefined')),'Remove ×undefined from spare labels');
assert.ok(result.rows.some(r=>r.Zone==='East')&&result.rows.some(r=>r.Zone==='South'));
console.log('i-TEK Rohit workbook-format smoke test passed: 16 visits, 100 devices, 16 Store_Status metadata rows, Summary ignored.');
