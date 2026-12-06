# Milestone 3 — Customer Success Plans

## Capabilities
- Create an account-linked success plan with a title, measurable objective, optional target date and 1–30 milestones.
- Track each milestone through not started, in progress, blocked and completed states.
- Move plans through draft → active → paused/completed, with invalid transitions rejected using HTTP 409.
- Tenant-scope plan listing, creation and updates using the verified membership context; account ownership is checked server-side.
- Append audit events for plan creation, plan lifecycle changes and milestone updates.
- Limit plan listing to the latest 100 records for predictable response size.

## API
- `GET /api/success-plans`
- `POST /api/accounts/:id/success-plans`
- `PATCH /api/success-plans/:id/status` with `{ "status": "active" | "paused" | "completed" }`
- `PATCH /api/success-plans/:id/milestones/:milestoneId` with `{ "status": "not_started" | "in_progress" | "blocked" | "completed" }`

Plan creation requires title, objective and 1–30 milestone titles. Dates must be ISO 8601 datetimes. Organization identifiers are never accepted from request bodies. Plan and account lookups always include the authenticated organization ID.

## Scope and limitations
Plans are operational checklists, not automated playbook recommendations. This milestone does not include dependency graphs, task assignment, notifications, external project-management integrations or predictive recommendations. The existing audit model records actor, action, entity and bounded metadata; it is not a tamper-proof external ledger.
