# Architecture — Milestone 1

ClientPulse is a B2B customer success workspace. The monorepo contains a React/TypeScript/Vite web application and an Express/TypeScript API backed by MongoDB/Mongoose. Environment configuration is validated with Zod. The API applies Helmet, explicit CORS, bounded JSON parsing, structured Pino logging with redaction, consistent error responses and liveness/readiness endpoints.

Milestone 2 will introduce tenant-bound account data, membership-derived authorization, onboarding, provenance-aware health signals, feedback, renewal workflows and audit events. A health score must be explainable and backed by dated source signals; missing signals must never imply a healthy account.

## Customer health intelligence
Milestone 4 introduces deterministic `customer-health-v2` scoring from the last ten feedback sentiment signals, open and blocked onboarding workload, and renewal proximity. Score explanations are returned as factor strings. Explicit recalculations and feedback-driven score updates append health snapshots containing model version and input counts; history records are not overwritten. The QBR endpoint composes existing account, feedback, onboarding and success-plan records and does not invent customer outcomes.
