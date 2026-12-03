# Changelog

## V7.3.2 — Zero-cost operating profile

- Confirmed Google Sheets + Apps Script as the system of record for all detailed operational PM data.
- Documented Neon Free as dashboard projections plus durable encrypted sync outbox/metadata only.
- Documented Vercel Free and GitHub Actions as bounded free-tier services, not guaranteed always-on infrastructure.
- Added the zero-cost operating model, concurrent-use expectations, offline/device recovery, outage playbook and backup/restore cadence.
- Added architecture-boundary smoke tests to prevent accidental expansion of Neon into the full operational store or addition of paid service dependencies without an explicit review.
- Retained V7.3.1 application behavior, branding, dashboards, import, device identity, ECR/CCR suggestions, QR approval and PDF features.

No database records are modified by this source package. Schema migrations remain additive and must be reviewed/backed up before deployment.
