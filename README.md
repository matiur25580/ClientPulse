# ClientPulse

B2B customer success workspace for account health, onboarding, feedback, support signals and renewal readiness.

Milestone 1 establishes the engineering foundation. Milestone 2 adds tenant-aware customer success workflows. Milestone 3 adds account-linked success plans with auditable milestone tracking and controlled lifecycle transitions.


Milestone 4 adds explainable, deterministic retention risk intelligence with portfolio ranking, transparent risk factors and rule-based next actions. See `docs/MILESTONE-3.md` and `docs/MILESTONE-4.md` for scope and methodology.


---

## API and security references
- [API reference](docs/API.md)
- [Security test matrix and prioritized coverage gaps](docs/security-test-matrix.md)

## Enterprise project guide

### Product positioning
Customer success teams coordinate onboarding, stakeholder relationships, health signals, engagement, renewals, risk escalation, success plans and feedback.

### Capability map
- Customer success command center
- Account and stakeholder map
- Onboarding milestone tracker
- Customer health signals
- Engagement timeline
- Renewal and expansion calendar
- Risk and escalation queue
- Success plan workspace
- Feedback and request themes
- Adoption review analytics
- Executive account brief
- Customer audit history

### Architecture and engineering approach
Build on the repository's existing React, TypeScript, Express and MongoDB/Mongoose foundation. Keep domain rules and authorization in the API, validate untrusted input at boundaries, and preserve tenant scope and auditable workflow decisions where implemented.

### Security and operational guidance
- Keep production secrets outside source control; use managed secret injection and HTTPS.
- Apply least privilege, bounded pagination, validated lifecycle transitions and server-side authorization.
- Treat the frontend as a user-experience layer, not a security boundary.
- The feature and integration boundaries documented in the milestone notes remain authoritative.

### Quality gates
Run the repository's documented typecheck, test, lint/format and build commands before release. Verify CI against the exact commit being reviewed.

### Industry-aligned roadmap candidates
Potential future investments include SSO/MFA, lifecycle-based provisioning, event-driven integrations with retry/idempotency contracts, richer observability and service objectives, accessibility verification, retention controls, recovery exercises and threat-model review. These are candidates, not claims of delivered functionality.

## Illustrative dashboard gallery
The 12 dashboard concepts below are arranged in a **single vertical column**. All records, counts and chart values are fictional sample data. These are illustrative mockups, not captured product screenshots, live metrics or proof that every pictured workflow is implemented.

![ClientPulse — 12 illustrative dashboard concepts](docs/assets/dashboard-gallery.svg)

1. **Customer success command center** — A concept view showing the workflow context, operational signals and review priorities for customer success command center.
2. **Account and stakeholder map** — A concept view showing the workflow context, operational signals and review priorities for account and stakeholder map.
3. **Onboarding milestone tracker** — A concept view showing the workflow context, operational signals and review priorities for onboarding milestone tracker.
4. **Customer health signals** — A concept view showing the workflow context, operational signals and review priorities for customer health signals.
5. **Engagement timeline** — A concept view showing the workflow context, operational signals and review priorities for engagement timeline.
6. **Renewal and expansion calendar** — A concept view showing the workflow context, operational signals and review priorities for renewal and expansion calendar.
7. **Risk and escalation queue** — A concept view showing the workflow context, operational signals and review priorities for risk and escalation queue.
8. **Success plan workspace** — A concept view showing the workflow context, operational signals and review priorities for success plan workspace.
9. **Feedback and request themes** — A concept view showing the workflow context, operational signals and review priorities for feedback and request themes.
10. **Adoption review analytics** — A concept view showing the workflow context, operational signals and review priorities for adoption review analytics.
11. **Executive account brief** — A concept view showing the workflow context, operational signals and review priorities for executive account brief.
12. **Customer audit history** — A concept view showing the workflow context, operational signals and review priorities for customer audit history.
