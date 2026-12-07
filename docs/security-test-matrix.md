# ClientPulse security test matrix

This matrix separates the automated checks present in the repository from security properties that still need dedicated integration tests. A missing-token smoke test does not prove tenant isolation or valid-token role enforcement.

## Current automated evidence

| Area | Existing automated evidence | Remaining gap |
|---|---|---|
| HTTP authentication | Existing test verifies unauthenticated account list is rejected; this PR adds missing-token smoke coverage across protected route groups | Invalid/expired/tampered token and HTTP membership-status tests |
| Registration validation | Existing test verifies invalid email/short password returns 400 before workspace creation | Duplicate-email conflict and successful registration/session integration tests |
| Tenant isolation | Auth middleware resolves an active membership and data queries scope by principal organization ID | Two-tenant integration tests across accounts, onboarding, feedback, plans and audit |
| Role authorization | Route handlers apply owner/admin/success_manager restrictions; audit is owner/admin only | Authenticated role-by-route matrix including analyst/viewer denials |
| Refresh sessions | Refresh token digests, 30-day expiry and single-use revocation are implemented | HTTP replay, expiry, logout revocation and concurrent refresh tests |
| Success plan lifecycle | Unit/integration coverage for plan transition and milestone state is not established by the current app test file | Test every allowed/denied transition and audit actor attribution |
| Retention risk | Unit tests verify deterministic scoring, factors and recommended action | Boundary tests for every threshold and route-level aggregation/tenant cap behavior |
| Operational middleware | Helmet, explicit CORS, 1 MB JSON limit and redacted Pino request logging are configured | Header/CORS/body-limit and sensitive-log redaction HTTP tests |

## Protected route groups covered by missing-token smoke tests

- `GET /api/auth/me`
- Dashboard and account list/detail
- Account create/update/archive
- Onboarding create/update
- Feedback capture
- Audit history
- Success-plan list/create/status/milestone update
- Retention insights

These tests assert 401 before protected handlers execute. They do not prove cross-tenant isolation or role permissions with valid credentials.

## Prioritized follow-up

### P0 — tenant and authorization boundaries
1. Seed two organizations with separate memberships; test every account, onboarding, feedback, success-plan and audit read/write path against foreign-tenant identifiers.
2. Exercise owner/admin/success_manager/analyst/viewer against every route and assert the intended 403/allowed behavior.
3. Verify a suspended membership or changed role invalidates a previously issued access token immediately.

### P1 — session and workflow integrity
1. Test refresh-token replay, expiry, logout revocation and concurrent refresh over HTTP.
2. Test every success-plan lifecycle transition and ensure completed plans cannot be reopened.
3. Verify audit events record the authenticated actor and tenant and do not include secrets or unnecessary customer content.

### P2 — platform hardening
1. Verify allowed/disallowed CORS origins, Helmet headers, JSON body limit and rate limiting (if added).
2. Add invalid identifier, pagination-boundary and malformed datetime tests.
3. Test retention-score threshold boundaries and ensure missing signals do not silently imply healthy status.

## CI validation

```sh
npm run typecheck
npm test
npm run build
```

The current CI workflow is authoritative for required checks. Do not claim a security property as covered until a corresponding automated test is committed and passing.
