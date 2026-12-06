# Milestone 2 — Customer Success Platform

## Capabilities
- Workspace registration and login; organization membership and role-aware API authorization.
- Scrypt password hashing, short-lived HMAC-SHA256 access tokens, opaque refresh tokens stored as SHA-256 digests, single-use refresh rotation and revocation.
- Tenant-scoped customer accounts with lifecycle, owner, industry, contract value, currency, renewal date and notes.
- Search, lifecycle/health filters, pagination, soft archive and account detail views.
- Onboarding work items with controlled status values and due dates.
- Feedback capture with deterministic health score recalculation from recent sentiment and open onboarding workload.
- Renewal radar, portfolio metrics and append-only audit records for key changes.
- React workspace for authentication, account creation/search, portfolio health and feedback capture.

## API
All routes are under `/api`. Public routes: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`. Authenticated routes: `GET /auth/me`, `GET /dashboard`, `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id`, `POST /accounts/:id/onboarding`, `PATCH /onboarding/:id`, `POST /accounts/:id/feedback`, and `GET /audit`.

Tenant identity is derived exclusively from the verified access token and active membership. Client-supplied organization IDs are ignored. Account and child-resource queries include the authenticated organization scope. Roles: owner/admin manage workspace records; success_manager manages accounts and onboarding; analyst/viewer are read-oriented. Audit access is owner/admin only.

## Health scoring
The initial score is 50. After a feedback event, the last ten feedback signals contribute +12 per positive and -18 per negative (averaged), while each open onboarding item contributes -4, capped at five items. The score is clamped to 0–100 and mapped to healthy (75+), watch (50–74), or at_risk (<50). This is a transparent heuristic, not a predictive model or an externally validated churn probability.

## Operational/security notes
Set a unique random `JWT_SECRET` of at least 32 characters in production. Access tokens expire after 15 minutes; refresh sessions expire after 30 days and are rotated on use. The web client keeps session tokens in sessionStorage for this milestone; a hardened production deployment should move refresh credentials to Secure, HttpOnly, SameSite cookies with CSRF protections and a restrictive Content Security Policy. Rate limiting, email verification, password reset, invitations, multi-workspace switching, provider integrations, automated support ingestion and predictive ML are not included. Configure a production MongoDB deployment with backups, monitoring and least-privilege credentials before handling real customer data.
