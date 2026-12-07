# ClientPulse API reference

Base path: `/api`. JSON endpoints use JSON request/response bodies. Protected endpoints require `Authorization: Bearer <accessToken>`.

## Health

| Method | Path | Access | Behavior |
|---|---|---|---|
| GET | `/health/live` | Public | Process liveness |
| GET | `/health/ready` | Public | Database readiness; returns 503 when MongoDB is disconnected |

## Authentication and sessions

| Method | Path | Access | Contract |
|---|---|---|---|
| POST | `/auth/register` | Public | `{name,email,password,organizationName}`; creates user, organization, owner membership and session; password 12–128 characters |
| POST | `/auth/login` | Public | `{email,password}`; selects the user's first active membership and issues tokens |
| POST | `/auth/refresh` | Public, refresh token required | `{refreshToken}`; revokes the presented refresh session and issues a replacement |
| POST | `/auth/logout` | Public | `{refreshToken}`; revokes matching active session; returns 204 |
| GET | `/auth/me` | Bearer token | Current user, organization and membership role |

Passwords are scrypt-hashed with a random salt. Access tokens are HMAC-SHA256 signed and expire after 15 minutes. Refresh tokens are random opaque values stored as SHA-256 digests and expire after 30 days. Refresh tokens are single-use: a successful refresh revokes the old session before issuing a new one. Login currently selects the earliest-created active membership; there is no organization selector in the login request contract.

## Customer success workspace

All routes below require an authenticated user with an active membership in the organization encoded in the signed token. The API derives tenant scope from that principal; callers cannot set organization scope through request bodies.

| Method | Path | Roles | Behavior |
|---|---|---|---|
| GET | `/dashboard` | All active roles | Tenant dashboard counts, renewals in next 30 days, open onboarding count and recent accounts |
| GET | `/accounts` | All active roles | Paginated account list; optional `q`, `lifecycle`, `healthBand` filters |
| POST | `/accounts` | owner, admin, success_manager | Create account |
| GET | `/accounts/:id` | All active roles | Read tenant account detail |
| PATCH | `/accounts/:id` | owner, admin, success_manager | Update account fields |
| DELETE | `/accounts/:id` | owner, admin | Archive account (soft delete; 204) |
| POST | `/accounts/:id/onboarding` | owner, admin, success_manager | Create onboarding item |
| PATCH | `/onboarding/:id` | owner, admin, success_manager | Update onboarding status |
| POST | `/accounts/:id/feedback` | All active roles | Record feedback and recalculate account health |
| GET | `/audit` | owner, admin | Tenant audit events, 25 per page |
| GET | `/success-plans` | All active roles | List up to 100 tenant success plans |
| POST | `/accounts/:id/success-plans` | owner, admin, success_manager | Create account-linked plan with 1–30 milestones |
| PATCH | `/success-plans/:id/status` | owner, admin, success_manager | Validated plan lifecycle transition |
| PATCH | `/success-plans/:id/milestones/:milestoneId` | owner, admin, success_manager | Update milestone status |
| GET | `/retention-insights` | owner, admin, success_manager, analyst, viewer | Ranked deterministic retention risk insights for up to 500 tenant accounts |

Account creation accepts `name` (2–160 chars), optional `domain` (up to 160), optional `industry` (up to 100), `contractValue` (0–1,000,000,000; default 0), three-letter uppercase `currency` (default USD), optional ISO datetime `renewalDate`, and `notes` (up to 2,000 chars). The API assigns tenant and owner IDs from the authenticated principal.

Account list pagination defaults to page 1 and limit 20; limit is capped at 100. Supported lifecycle values are onboarding, adoption, renewal, at_risk and churned. Health bands are healthy, watch and at_risk.

Onboarding creation accepts a 2–160 character title and optional ISO datetime due date. Status values: not_started, in_progress, blocked and completed.

Feedback accepts source survey, call, support, email or other; sentiment positive, neutral or negative; optional integer score 1–10; and a 3–1,200 character summary. Feedback is stored with tenant/account/actor references. The account health score is recalculated from recent feedback signals and incomplete onboarding work.

Success plans accept title, objective, optional target date and 1–30 milestones. Plan states are draft, active, paused and completed. Allowed transitions: draft → active; active → paused or completed; paused → active or completed; completed is terminal. Milestone states are not_started, in_progress, blocked and completed. Each update records an audit event.

## Retention risk intelligence (Milestone 4)

The endpoint aggregates feedback from the prior 90 days and incomplete/blocked onboarding items, alongside account health and renewal proximity. It returns the methodology description, coverage count/cap, risk-band summary and up to 50 accounts ranked by risk score. The deterministic heuristic uses health (45%), negative feedback ratio (up to 20 points), blocked onboarding (12), open onboarding (up to 15) and renewal proximity (up to 12). Risk bands: low, watch, high and critical. The result includes contributing factors and a recommended next action.

This is a deterministic heuristic, not a trained AI model, external support-system integration or guaranteed churn prediction. Accounts are capped at 500 for analysis; results are capped at 50.

## Roles, tenant boundary and errors

Roles: owner, admin, success_manager, analyst and viewer. Route-level `allow` middleware enforces write and audit restrictions. Authentication verifies the HMAC signature and expiry, then rechecks active membership and current role in MongoDB. Domain queries include the principal's organization ID.

Common responses: 401 `UNAUTHORIZED` for missing/invalid/expired bearer token; 403 `MEMBERSHIP_REQUIRED` for inactive/missing membership and 403 `FORBIDDEN` for insufficient role; 400 `VALIDATION_ERROR` for invalid Zod input and 400 `INVALID_IDENTIFIER` for malformed Mongo identifiers; 404 `NOT_FOUND` or domain-specific not-found codes; 409 for duplicate email or invalid state conflicts; 500 `INTERNAL_ERROR` for unexpected failures. Health readiness returns 503 when the database is unavailable.

## Integration boundaries

No email/CRM/support-ticket connector, automatic renewal collection, customer-facing portal, SSO/MFA, or outbound notification delivery is implemented or claimed. Retention insights are computed from locally stored account, feedback and onboarding data only. Production must use HTTPS and a managed high-entropy JWT secret.
