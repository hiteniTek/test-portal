# i-TEK PM Portal V7.3.3 — Sheets-first live sync

V7.3.3 is a zero-cost, Sheets-first maintenance release based on V7.3.2.

## Fixed operating architecture
- **Google Sheets + Apps Script:** authoritative operational record for users, stores, PM visits, devices, serials/IPs, spares, customer approvals, feedback and audit.
- **Neon Free:** compact dashboard projections and legacy/recovery metadata only.
- **Vercel Free:** static portal and API layer.
- **IndexedDB:** engineer-device drafts, offline visits, local image blobs and retry state.
- **Google Drive:** private image storage and dated spreadsheet backups.

## V7.3.3 improvements
- PM submission writes directly to Google Sheets first; Neon is no longer a prerequisite for the authoritative write.
- Sheets maintains a `Projection_Queue` for Neon dashboard retries. A Neon failure does not label an already-saved Sheets visit as an upload pending item.
- Offline/unconfirmed writes remain in IndexedDB, display Push now, and retry on reconnect/login/while the portal is open.
- Background list/Neon refresh is silent and no longer repeatedly triggers the full-page loading overlay. Duplicate Neon refresh on the timer was removed.
- User Management has global and per-column filters.
- Historical workbook re-import compares device identity/activity/ECR/CCR and spare values, not only row counts, making retries safer and repairing incomplete previously imported visits.
- A Sheets-first live-sync smoke test is included.

## Start here
Read `V7.3.3-START-HERE.md` before deployment. It covers backup, GitHub upload, Apps Script replacement, Vercel variables, Preview deployment, historical imports, cloud retry and acceptance tests.

## Local validation
```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```

## Status semantics
`Sheets synced` means Apps Script confirmed the authoritative write. `Dashboard projection pending` means the record is already in Sheets and Neon will be reconciled later. `Sheets upload pending` means Google Sheets did not confirm the write; the engineer's IndexedDB copy must be retained until Push now succeeds.

The design cannot write to Google during a Google/network outage or after Apps Script quota exhaustion. It preserves local data for retry, but local IndexedDB is device-specific, so do not clear browser data while a Sheets upload remains pending. Free-tier service limits and scheduled-job delays mean this is recoverable eventual consistency, not a zero-downtime guarantee.
