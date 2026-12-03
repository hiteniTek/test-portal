# i-TEK PM Portal — Zero-Cost Operating Model

This is the operating contract for the V7.3.x release. Do not add paid infrastructure or move the operational system of record away from Google Sheets without an explicit business decision.

## 1. Non-negotiable architecture

| Component | Responsibility | What it must not become |
|---|---|---|
| Vercel Free | Static portal and API functions | A local-PC-dependent server or a paid add-on dependency |
| Google Sheets + Apps Script | **System of record** for full stores, users, visits, devices, serial/IP references, spares, feedback, approvals, audit and notifications | A dashboard cache only |
| Neon Free | Compact dashboard projections and durable encrypted sync outbox/metadata | The authoritative store for full operational PM records |
| IndexedDB | Per-engineer-device local drafts and pending visits when connectivity fails | A shared cloud backup |
| Google Drive | Uploaded images and dated Google Sheets backup copies | A public folder for customer data |
| GitHub Actions | Periodic reconciliation trigger and CI checks | A guaranteed real-time worker or a permanent availability promise |

The Neon dashboard tables intentionally contain only fields needed for manager analytics, device-type counts and spare-level drilldowns. The detailed PM data remains in Google Sheets. While a write is pending, the Neon outbox can hold an encrypted payload temporarily so that it can be retried; after successful Sheets read-back and Neon projection, the payload is cleared.

## 2. Zero-cost boundary

The package uses the existing Vercel, Neon, Google Apps Script, Google Sheets, Google Drive and GitHub Actions services. It does not require a paid messaging gateway, paid email API, external object-storage provider, paid database, or commercial monitoring service.

"Zero-cost" means no new paid service is required by this design. It does **not** mean free tiers provide unlimited storage, guaranteed uptime, guaranteed execution time, or zero provider quotas. Check each account's current plan and usage before rollout; limits can change.

## 3. Submission and source-of-truth rules

1. Create a stable Visit ID on the engineer device before attempting cloud submission.
2. Save the visit locally first. A local-only record must visibly remain `Pending cloud sync` until the server confirms both stores.
3. Vercel validates the employee session and queues a durable sync job in Neon.
4. The worker writes the full visit to Google Sheets, reads it back for verification, then updates the compact Neon projection.
5. Mark the record `Fully synced` only after both the Sheets write/read-back and Neon projection succeed.
6. Use the same Visit ID and an idempotent payload fingerprint for retries. Never create a new Visit ID just because a request timed out.
7. If Neon cannot accept the outbox job, the engineer's IndexedDB record remains local and offers **Push now** plus automatic retry while the portal is open/visible and on reconnect/login.
8. If Google Sheets fails after Neon accepted the outbox job, keep the encrypted outbox payload and retry it with a lease and backoff. Alert the configured support mailbox and the relevant RM when possible.
9. A failed alert delivery is itself an operational failure. It is logged; email delivery cannot be guaranteed while Google services are unavailable.

## 4. Concurrent field use

Every visit has a unique Visit ID. Neon uses primary keys, unique constraints and transactions for dashboard projections/outbox updates. Apps Script uses `LockService` around critical writes to the Sheets system of record. This prevents common double-write races, but Apps Script serializes some writes and remains subject to Google quotas and execution limits.

Test realistic simultaneous use with the actual expected team size. Do not infer capacity from a syntax test.

## 5. Local device recovery

- Local IndexedDB is device-specific and is not available to another engineer or another browser profile.
- Keep the portal installed/open on the field device and use **Local JSON backup** before clearing browser data, changing devices, or resetting the browser.
- A draft text snapshot can help restore form fields, but locally selected image files may need to be selected again unless their upload to Drive already completed.
- The visible cloud queue is the operational indicator. `Pending`, `Retrying` and `Synced` must not be represented as interchangeable statuses.
- Do not clear IndexedDB until every visit is confirmed synced and a backup has been exported.

## 6. Backup policy

### Google Sheets — primary operational backup

1. Run `installDailyBackupTrigger()` once from Apps Script using the spreadsheet owner's account.
2. Confirm the trigger is present in Apps Script → Triggers.
3. Confirm a dated copy appears in the private `i-TEK PM Portal Backups` Drive folder after the trigger runs.
4. HOD can also use the on-demand **Create cloud backup** action before an import, migration, or large operational change.
5. Periodically open a backup copy and verify its worksheets and row counts. A backup is not proven until restoration has been tested.
6. Protect the backup folder with restricted access. Do not publish it publicly.
7. Drive storage and Apps Script quotas still apply. Monitor backup failures and available storage; do not assume unlimited retention.

### Neon — rebuildable dashboard projection

Neon is not the source of truth. Before schema changes, use a Neon branch/export where available. If Neon dashboard rows are lost, rebuild projections from Google Sheets in bounded batches after verifying the Sheets backup. The sync outbox is operational metadata; investigate and preserve pending rows before any reset.

### Engineer devices

Export Local JSON backup before removing browser data. This is a secondary safety copy, not a substitute for cloud synchronization.

## 7. Outage playbook

| Symptom | Engineer action | Admin action |
|---|---|---|
| No internet | Continue using the local form; confirm the visit appears in the cloud queue as pending | No action until connectivity returns unless many devices are affected |
| Vercel API unavailable | Keep the local visit; use Push now after service returns | Inspect Vercel function logs and error ID |
| Neon unavailable | Do not delete local visit; push again after Neon recovers | Check Neon status/usage, then inspect pending local records and outbox |
| Google Apps Script/Sheets unavailable | Keep local visit; do not create a second visit to retry | Check Apps Script Executions, spreadsheet permissions and Google quotas; allow outbox retry |
| Email alert unavailable | Keep the error ID for support | Check Notifications/Audit and Apps Script email execution; do not assume mail was delivered |
| Device lost/browser data cleared | Use previously exported Local JSON backup if available | Restore/re-import with duplicate-safe Visit IDs; local-only records without a backup may be unrecoverable |

## 8. Operational cadence

- Every working day: HOD/RM review pending cloud sync and unresolved errors.
- Daily: verify that the Google Sheets backup trigger ran and a dated backup exists.
- Weekly: inspect `sync_outbox` for old `retry` or stuck `processing` jobs and review duplicate/error patterns.
- Monthly: test restoring a Sheets backup into a separate test spreadsheet and validate a Neon dashboard rebuild from Sheets data.
- Before each release: export Sheets, export local pending visits from test devices, create a Neon backup/branch where available, run `npm.cmd test` and `npm.cmd run build`, deploy Preview and complete acceptance checks.

## 9. Honest reliability statement

This design aims for recoverable eventual consistency under low/medium internal-team usage. Google Sheets and Neon do not share an atomic transaction. Provider quotas, free-tier suspension, scheduled workflow delays, network failures, device loss, browser data clearing, and expired/misconfigured secrets can interrupt synchronization. No free-tier architecture can honestly promise absolute zero data loss or uninterrupted service. The controls above reduce risk and make failed states visible and recoverable; operational backups and reconciliation remain mandatory.
