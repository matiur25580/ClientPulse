# Milestone 4 — Retention Risk Intelligence

## Capabilities
- Portfolio-level retention risk ranking for up to 500 recently updated, non-archived accounts.
- Explainable deterministic risk score and band for each account, with factor descriptions and a suggested next action.
- Uses current account health, negative feedback ratio over the previous 90 days, blocked/open onboarding workload and renewal proximity or overdue renewal dates.
- Aggregated feedback and onboarding queries avoid per-account query loops; response returns the top 50 ranked accounts plus band counts.
- Role-gated read access for owner, admin, success manager, analyst and viewer.
- React retention radar with portfolio band counts, risk reasons and recommended operational follow-up.
- Unit tests cover baseline and elevated-risk scoring.

## Scoring model
Risk is clamped to 0–100:
- Health deficit: (100 − health score) × 0.45.
- Negative feedback: up to 20 points, based on negative share of feedback recorded in the last 90 days.
- Blocked onboarding: 12 points when one or more items are blocked.
- Open onboarding: 3 points per item, capped at 15.
- Renewal proximity: 12 points when overdue or due within 30 days, 7 points within 31–60 days, and 3 points within 61–90 days.

Bands: critical (70+), high (50–69), watch (30–49), low (0–29). Suggested next actions follow a fixed priority order: unblock onboarding, renewal readiness review, executive check-in for predominantly negative feedback, health recovery plan, then maintain engagement cadence.

## API
- `GET /api/retention-insights`

The endpoint returns methodology, coverage, counts by risk band and up to 50 highest-risk accounts. Feedback signals are aggregated over 90 days. Account analysis is capped at 500 records; the response flags when the cap is reached.

## Limitations
This is a deterministic operational heuristic, not a trained machine-learning model, churn probability, financial forecast or guarantee of retention outcomes. It does not aggregate contract values across currencies. Recommendations are rule-based and require customer-success team judgment. No external CRM, support, product-usage or billing integrations are claimed.
