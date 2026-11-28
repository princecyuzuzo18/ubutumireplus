# UBUTUMIRE PLUS — REST API Documentation

Base URL: `/api`

## Public & Auth Endpoints
- `GET /api/health` — Health and active database driver check
- `GET /api/public/bootstrap` — Categories, plans, featured templates, platform settings
- `GET /api/public/templates` — Filterable public template catalog
- `GET /api/public/invite/:token` — Personalized guest invitation, event details, schedule, QR pass, and RSVP/contribution config
- `POST /api/public/invite/:token/rsvp` — Submit or update guest RSVP (enforces deadline & guest allowance)
- `POST /api/public/invite/:token/contribute` — Initiate modular event contribution payment request
- `POST /api/auth/register` — Register organizer account + default organization + Free plan
- `POST /api/auth/login` — Authenticate with email or phone + password
- `POST /api/auth/logout` — Clear session cookie
- `GET /api/auth/me` — Current authenticated user profile, roles, permissions, and organization
- `POST /api/auth/forgot-password` — Generate password reset token
- `POST /api/auth/reset-password` — Reset password using token
- `POST /api/auth/change-password` — Change own password; clears the `must_change_password` gate for temporary accounts
- `GET /api/auth/admin-setup-status` & `POST /api/auth/admin-setup` — One-time first-run Super Admin setup (auto-locks once claimed)

## Organizer Endpoints (Protected + Organization Scoped)
- `GET/POST/PUT/DELETE /api/events` & `/api/events/:id/status`, `/api/events/:id/duplicate`, `/api/events/:id/schedules`
- `GET/POST /api/designer/:eventId` — Save, load, autosave, and publish JSON invitation design
- `GET/POST/PUT/DELETE /api/guests`, `/api/guests/import/preview`, `/api/guests/import/confirm`, `/api/guests/bulk-delete`, `/api/guest-groups`
- `GET/POST /api/invitations`, `/api/invitations/generate`, `/api/invitations/:id/regenerate`, `/api/invitations/:id/share-log`
- `GET /api/checkin/event/:eventId`, `GET /api/checkin/event/:eventId/export`, `POST /api/checkin/verify`, `PATCH /api/checkin/:checkinId`
- `GET /api/analytics/overview`, `/api/analytics/events/:eventId` — real database KPIs, RSVP distribution and event comparison
- `GET /api/reports/summary` — organization and per-event report rows derived from events, invitations, deliveries, RSVPs and check-ins
- `GET/PATCH/DELETE /api/events/:id/schedules/:scheduleId`, `PATCH /api/events/:id/status`, `POST /api/events/:id/duplicate` — schedule editing, validated status transitions and quota-checked duplication
- `GET/PUT /api/contributions/event/:eventId`, `/api/payments/webhook/:provider`
- `GET/POST /api/subscriptions`, `/api/team`, `/api/notifications`, `/api/media/upload`

## Advanced Ecosystem Endpoints
- `GET/PUT /api/events/:eventId/website`, `POST /api/events/:eventId/website/publish`, `GET /api/public/event-sites/:slug` — mini-website editor, publishing, and public payload with per-section visibility.
- `GET/POST/PATCH/DELETE /api/events/:eventId/planning/...`, `/api/planning/templates`, `/api/planning/reminders` — tasks, deadlines, budgets, expenses, templates and reminder dispatch.
- `GET/POST /api/events/:eventId/team`, `POST /api/public/team-invites/:token/accept` — event-scoped team invitations and role assignment.
- `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/mark-read`, `GET /api/notifications/summary`, `GET/PUT /api/notifications/preferences` — in-app notification center with opt-in external delivery.
- `GET/POST /api/public/marketplace/categories`, `/providers`, `POST /api/marketplace/providers/:id/contact`, `/reviews` — provider discovery, verified-only reviews, and contact gated by confirmed/completed bookings.
- `GET/POST /api/public/events/:eventId/gallery`, `/gifts`, `/api/events/:eventId/gallery/admin`, `/gifts/admin` — approved gallery photos, moderated guest uploads, and private gift reservations.
- `GET /api/public/events/:eventId/tickets`, `POST /api/public/events/:eventId/tickets/register`, `GET /api/public/tickets/:code`, `POST /api/public/tickets/webhook`, `POST /api/tickets/validate`, `GET /api/events/:eventId/tickets/admin` — digital tickets, QR passes, signed payment confirmation and attendance reports.
- `GET /api/templates/:id/frames`, `GET /api/public/templates/:slug` — universal frame definitions, allowed placeholder keys and editable-frame counts for every template category.
- `GET/POST /api/designer/:eventId/personalizations`, `POST /api/designer/:eventId/personalize`, `POST /api/designer/:eventId/validate` — guest/family overrides, disposable personalized copies and machine-checkable text-fit/overlap warnings. The stored design and master template are never mutated by guest personalization.

## Super Admin Endpoints (Protected: `super_admin`)
- `GET /api/admin/overview`
- `GET/PATCH /api/admin/users`, `/api/admin/users/:id/status`
- `GET /api/admin/organizers`, `GET /api/admin/events`
- `POST/PUT/DELETE /api/admin/templates`, `/api/admin/categories`, `/api/admin/plans`
- `GET /api/admin/payments`, `GET /api/admin/activity-logs`, `GET/PUT /api/admin/settings`

## Access and honesty rules
- Workspace event endpoints are checked per event: a super admin, an organizer in the event's organization, or an actively assigned event-team member with the matching permission may proceed. Organization membership alone is not enough for event staff.
- Designer, team roster, invitation lists, RSVP dashboards, QR passes and website RSVP rows are additionally gated by the matching event permission (`designer.edit`, `team.manage`, `guests.manage`, `rsvps.manage`, `checkin.scan`). For example, check-in staff can scan a pass but cannot read the full guest list or invitation designer.
- `GET /api/events`, `/api/analytics/overview`, `/api/reports/summary`, planning reminders and upcoming notification generation are scoped to the caller's readable event IDs. Organizers/admins see their organization; assigned staff see only their assignments. A database failure denies access instead of falling back to organization-wide access.
- `POST /api/subscription/request-upgrade` is owner-only. A non-owner staff account cannot cancel or downgrade the organization's paid subscription, even if it has other management permissions.
- Rate limits: authentication routes allow 60 requests per 15 minutes, sign-in checks 10 failures per IP+identifier per 15 minutes, TOTP/password-recovery checks 12 attempts per IP+hashed identifier per 15 minutes, and public routes 180 requests per 5 minutes.
- Uploaded images are accepted only when the file header matches JPG/PNG/WebP, and each organization has a 50 MB upload quota. Rejected files are removed and the outcome is audit logged.
- Accounts with `mustChangePassword: true` may only call `/api/auth/change-password`, `/api/auth/me`, `/api/auth/logout`, and public routes until they replace their temporary password.
- `/api/checkin/event/:eventId/export` returns a real CSV of check-ins for authorized event staff. It includes attendee counts, override status, the staff member's reason/notes, and timestamps.
- `POST /api/checkin/verify` accepts `forceOverride: true` only with `overrideReason` (at least 5 characters). The reason is stored in the check-in notes, audit log, and stakeholder notification. A duplicate is blocked by event plus QR code, invitation, or guest; an override records another check-in only when staff explicitly supplies a reason.
- Invitation share logs created by copy link, WhatsApp link, mailto, or download are recorded as `prepared`, never as `sent` or `delivered`. Delivery status changes only when a real provider or scan event confirms it.
