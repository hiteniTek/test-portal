import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));
const schema = read('db/schema.sql');
const gs = read('apps-script/Code.gs');
const outbox = read('api/_outbox.js');
const lib = read('api/_lib.js');
const guide = read('ZERO-COST-OPERATING-MODE.md');

// No additional paid vendor dependency is introduced by the zero-cost release.
assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@neondatabase/serverless', 'pdf-lib'].sort());
assert.match(schema, /CREATE TABLE IF NOT EXISTS dashboard_visits/);
assert.match(schema, /CREATE TABLE IF NOT EXISTS dashboard_devices/);
assert.match(schema, /CREATE TABLE IF NOT EXISTS dashboard_spares/);
assert.match(schema, /CREATE TABLE IF NOT EXISTS sync_outbox/);
// Neon is restricted to dashboard projections and sync metadata, not full operational master tables.
for (const fullTable of ['CREATE TABLE IF NOT EXISTS stores', 'CREATE TABLE IF NOT EXISTS users', 'CREATE TABLE IF NOT EXISTS visits', 'CREATE TABLE IF NOT EXISTS devices']) {
  assert.doesNotMatch(schema.toLowerCase(), new RegExp(fullTable.toLowerCase()));
}
// Google Sheets remains the operational record and Apps Script backup mechanism.
assert.match(gs, /const TABS\s*=/);
assert.match(gs, /function createDailyBackup_/);
assert.match(gs, /function installDailyBackupTrigger/);
assert.match(gs, /function createBackup_/);
// Pending outbox data is encrypted and retried, and successful payloads are cleared.
assert.match(outbox, /function encrypt/);
assert.match(outbox, /state='retry'/);
assert.match(outbox, /state='done'/);
assert.match(outbox, /actor_token=NULL/);
assert.match(lib, /await sql\.transaction\(/);
assert.match(guide, /Google Sheets.*System of record/s);
assert.match(guide, /absolute zero data loss/);
console.log('Zero-cost architecture boundary checks passed.');
