# Changelog

## V7.3.3 — Sheets-first live sync and import recovery
- PM submission now writes to Google Sheets before attempting the Neon dashboard projection.
- Added the Google Sheets `Projection_Queue` as a durable recovery list for Neon projections. Apps Script creates the tab and header additively.
- Confirmed Sheets writes are marked synced independently of Neon; the UI distinguishes Sheets upload pending from dashboard projection pending.
- Direct customer approval and historical import preserve Google Sheets as the authoritative write destination.
- Background refresh and sync requests remain silent; removed duplicate Neon refreshes on the dashboard polling path and initial portal startup.
- Historical import compares imported device fields and spare names before skipping an existing history Visit ID; incomplete imports can be repaired.
- User Management global search and per-column filters retained and covered by a new smoke test.
- Added `sheets-first-live-sync-smoke.mjs` to the test pipeline.

## Operating note
If Apps Script/Google Sheets is unreachable, the engineer's visit remains in IndexedDB and is shown as needing a Sheets upload. The UI must not claim a confirmed Sheets write until Apps Script responds successfully. If Sheets is saved but Neon is down, the visit is still marked Sheets-synced and the separate projection queue is retried.

## V7.3.4 — Live Sheets dashboard and assignment views
- Dashboard store totals, completed-store counts and device inspection/device-type counts are calculated from Google Sheets, the system of record, rather than waiting for Neon projection refresh.
- Added a short 10-second cached stats response with revision-based invalidation after stores, assignments, visits, historical imports and customer decisions change.
- Added HOD/RM store assignment actions directly in Store Master.
- Added a searchable Assign Stores register with per-column filters and current assignment status.
- Added a role-scoped Completed Stores page, grouped by unique store with latest completion and completed visit count.
- Preserved the existing dashboard, PM workflow, customer QR and V7.3.3 Sheets-first submission behavior.
