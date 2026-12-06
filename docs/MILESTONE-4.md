# Milestone 4 — Customer Health & Retention Intelligence

## Capabilities
- Deterministic `customer-health-v2` score from the last ten feedback sentiment signals, open/blocked onboarding workload and renewal proximity.
- Explainable factor strings returned with portfolio health insights.
- Append-only health snapshots record score, band, factor explanations, model version and source counts.
- Explicit per-account health recalculation with audit events and paginated health history.
- Quarterly business review (QBR) preparation endpoint composes account value/lifecycle, recent feedback, onboarding progress and success-plan progress.

## API
- `GET /api/insights/health` — up to 100 active tenant accounts with computed score, band and factors.
- `POST /api/accounts/:id/health/recalculate` — owner/admin/success_manager only; recalculate, update the account's current health fields and append a snapshot.
- `GET /api/accounts/:id/health-history?page=1&limit=20` — tenant-scoped append-only score history.
- `GET /api/accounts/:id/qbr` — account review summary with recent feedback, onboarding totals and success-plan completion.

## Scoring model v2
Start at 65. Recent sentiment average contributes up to +12/-12. Missing feedback costs 10 points; each of up to five open onboarding items costs 4; each of up to three blocked items costs 8. Renewal within 30 days costs 12, within 31–60 days costs 6; feedback older than 90 days costs 8. Scores clamp to 0–100 and map to healthy (75+), watch (50–74), or at_risk (<50).

## Integrity boundaries
Scores are deterministic operational heuristics, not trained ML or validated churn probabilities. QBR summaries contain only stored account, feedback, onboarding and success-plan data. Snapshots are append-only and versioned; reads are tenant-scoped and do not fabricate missing signals.
