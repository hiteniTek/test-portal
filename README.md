# i-TEK PM Portal V7.3.4

Vercel-hosted internal PM portal with Google Sheets as the detailed operational system of record, Neon as dashboard projection/outbox storage, IndexedDB local drafts/queue, and Google Drive attachments/backups.

## V7.3.4 additions
- Live Google Sheets-derived zone-wise store and device statistics.
- Device inspection record totals, unique store/device serial counts and type breakdown.
- Store Master row-level engineer assignment for HOD/RM.
- Searchable Assign Stores register with per-column filters and current assignment list.
- Engineer/RM/HOD Completed Stores view with role-scoped visibility.

## Run locally

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```

Then follow [V7.3.4-START-HERE.md](V7.3.4-START-HERE.md) for safe deployment. Always back up Sheets and Neon before replacing Apps Script or deploying to production.
