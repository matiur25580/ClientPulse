# ClientPulse security test matrix

This matrix distinguishes automated evidence from security properties that still require dedicated coverage. A missing-token smoke test alone does not prove tenant isolation or valid-token authorization.

## Current automated evidence

| Area | Automated evidence | Remaining gap |
|---|---|---|
| HTTP authentication | Protected-route missing-token tests; database-backed login and existing-token membership checks | Expired/tampered token boundaries and multi-workspace account selection |
| Registration | Invalid registration payload is rejected before workspace creation; integration tests create real tenant/user/session fixtures | Duplicate-email race and transactional rollback when workspace or session creation fails |
| Tenant isolation | Two-tenant MongoDB integration test covers account list/detail, onboarding update, feedback creation, success-plan list/status, retention insights and audit history | Full read/write matrix for every route and foreign identifiers for every resource type |
| Role authorization | Viewer can read accounts and retention insights but cannot create accounts or read audit history | Full owner/admin/success_manager/analyst/viewer route matrix |
| Membership lifecycle | Suspending a membership invalidates an already-issued access token | Role-change invalidation and membership removal cases |
| Refresh sessions | MongoDB integration test verifies only one concurrent rotation succeeds, replay fails, and logout-revoked refresh tokens fail | Expiry boundary, malformed token and broader session revocation cases |
| Success plan lifecycle | Tenant isolation prevents another workspace from listing or changing a plan | Every allowed/denied transition, completed-plan immutability and milestone transitions |
| Retention risk | Unit tests verify deterministic scoring, factors and recommended action; integration test verifies tenant-scoped results | Threshold boundaries, empty portfolio and 500-account cap behavior |
| Operational middleware | Helmet, explicit CORS, 1 MB JSON limit and Pino request logging are configured | HTTP tests for headers/CORS/body limit and sensitive-log redaction |

## Protected route groups covered by missing-token smoke tests

- Current-user profile and dashboard
- Account list/detail/create
- Onboarding create/update
- Feedback capture
- Audit history
- Success-plan list/create/status/milestone update
- Retention insights

These checks assert 401 before protected handlers execute. They do not substitute for valid-credential authorization tests.

## Prioritized follow-up

### P0 — tenant and authorization boundaries
1. Expand the tenant matrix to all account, onboarding, feedback, success-plan and audit operations, including update/archive paths.
2. Exercise all five roles against every route and assert the intended allowed/denied behavior.
3. Verify role changes and membership removal invalidate existing access tokens.

### P1 — session and workflow integrity
1. Test refresh expiry boundaries, malformed tokens and session revocation cases.
2. Test every success-plan lifecycle and milestone transition, including completed-plan immutability.
3. Verify audit events preserve actor/tenant attribution and exclude secrets or unnecessary customer content.
4. Make registration and its organization/membership/session creation atomic, or add compensating cleanup and failure tests.

### P2 — platform hardening
1. Verify allowed/disallowed CORS origins, Helmet headers, JSON body limits and request-log redaction.
2. Add invalid-identifier, pagination-boundary and malformed-datetime tests.
3. Test retention-score thresholds, empty portfolios and the analysis cap.

## CI validation

The CI workflow provisions MongoDB 8 and runs:

```sh
npm run typecheck
npm test
npm audit --omit=dev --audit-level=high
npm run build
```

A security property is considered covered only when its corresponding automated test is committed and passing.
