# i-TEK PM Portal V7.3.2 — zero-cost operating profile

V7.3.2 accepts the fixed operating constraints: **near-zero/zero new spend, Google Sheets remains the system of record, Neon Free is limited to dashboard projections and durable sync outbox, Vercel Free hosts the portal/APIs, and field use must tolerate unreliable connectivity.**

This is a standalone source release based on V7.3.1. It does not update GitHub or deploy any cloud account.

## Architecture boundary
- **Google Sheets + Apps Script:** authoritative detailed stores/users/visits/devices/serial/IP/spares/feedback/approvals/audit records.
- **Neon Free:** compact dashboard projections, spare/device drilldown projections and encrypted durable outbox/sync metadata only. Pending outbox payloads are temporary encrypted retry data and are cleared after verified synchronization.
- **Vercel Free:** static portal and serverless API layer.
- **IndexedDB:** local drafts and offline visits on each engineer device; a device-local cache is not a shared cloud backup.
- **Google Drive:** private photos and dated spreadsheet backup copies.
- **GitHub Actions:** periodic retry/reconciliation and CI; schedules can be delayed and are not a real-time guarantee.

No new paid database, mail provider, SMS/WhatsApp gateway, monitoring vendor or object-storage vendor is required by this package.

## Included V7.3.1 functionality retained
- Existing HOD/RM/Engineer zone permissions, PM workflows, devices, spares, customer QR approval, PDF sign-off, Store Master filters and spare-level dashboard.
- IndexedDB-first saves, Push now, visible pending queue and retries on reconnect/login/while portal is open.
- Encrypted Neon outbox, service-authorized Apps Script retry, leases and backoff.
- Unique error IDs with category, code, reason and standard remark.
- Historical Excel importer and the supplied Rohit workbook format tests.
- Admin/RM sync failure alerts and Google Sheets backup functions.

## Validation
From the project root:

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```

## Read before deploying
- `V7.3-START-HERE.md` — exact upload, Apps Script, Neon, Vercel and backup steps.
- `ZERO-COST-OPERATING-MODE.md` — cost boundaries, concurrent usage, local recovery, outages and backup/restore cadence.

## Important reliability statement
The design provides **recoverable eventual consistency**, not a distributed atomic transaction. Google Sheets and Neon can temporarily disagree during an outage. Free tiers have quotas, execution/time limits, idle suspension and scheduled-job delays. Local IndexedDB is device-specific. No responsible implementation can promise absolute zero data loss or 100% uptime on free plans. Follow the backup, monitoring and recovery procedures before company-wide use.
