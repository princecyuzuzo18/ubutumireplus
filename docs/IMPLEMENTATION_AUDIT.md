# UBUTUMIRE PLUS — Phase 1 Implementation Audit & Phased Plan

Date: 2026-11-28  
Mode: **read-only audit**. No application code, database records, or existing feature was changed.  
Only new file created: this document.

---

## 0. How this audit was performed

- Inspected the full source tree (`src/`, `server/src/`, `server/migrations/`, `tests/`, `docs/`, `shared/`).
- Read `package.json`, `.env.example`, `README.md`, `server.ts`, `server/src/app.ts`, auth/RBAC middleware, and all route registration points.
- Enumerated **205 registered API route handlers** across 22 route modules.
- Inspected the live local database `server/data/ubutumire_plus.db` with `PRAGMA`/`COUNT(*)` (read-only): 71 tables, 14 applied migrations.
- Cross-checked the MariaDB schema in `server/migrations/mariadb/001_schema.sql` … `014_template_frames.sql`.
- Ran `npm run lint` (`tsc --noEmit`) and `npm test` (`vitest run`).

### Important database caveat

MariaDB **is listening** on `127.0.0.1:3306`, but no working credentials are present in this workspace:

- `mariadb -u root` → `Access denied` (socket auth)
- `mariadb -h 127.0.0.1 -u ubutumire_user` with no password → `Access denied`
- There is no `.env` in the project; `.env.example` defaults to `DB_DRIVER="sqlite"`.
- The running dev server (`npm exec tsx server.ts`) is therefore using **SQLite**, and the real data seen is the SQLite file.

**Conclusion:** the MariaDB migration definitions are parity-ready and were reviewed, but the actual `ubutumire_plus_db` contents could not be queried. Before any MariaDB migration or data operation, working credentials must be provided by the owner. Nothing in this audit assumes MariaDB data is identical to the local SQLite data.

---

## 1. Technology & architecture — verified current state

| Area | Current implementation |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, React Router v7, TanStack Query v5, React Hook Form + Zod, Recharts, Lucide, `html2canvas`, `jspdf`, `xlsx`, `html5-qrcode`. |
| Backend | Node.js, Express 4, TypeScript (`server.ts` + `server/src/`), JWT + cookie session, `bcryptjs`, Zod, `helmet`, `express-rate-limit`, `multer`, `qrcode`. |
| Database | Dual engine layer (`server/src/database/db.ts`): MariaDB via `mysql2/promise`, SQLite via `node:sqlite`. Parameterized queries and `withTransaction()` on both engines. |
| Security | Origin check for cookie mutations, rate limiters for auth/OTP/public endpoints, upload MIME + magic-byte validation, safe path resolution, audit log helper, raw-body HMAC webhook verification. Production requires `JWT_SECRET`. |
| Docs | `README.md`, `INSTALLATION.md`, `USER_GUIDE.md`, `API_DOCUMENTATION.md`, `DATABASE_SCHEMA.md`, `THEME_GUIDE.md`, `REMINDERS.md`, `DELIVERY_REPORT.md`. Some docs are still thin (schema/API) relative to the implemented surface. |

Quality gates currently pass: `tsc --noEmit` clean, **25/25 Vitest tests pass** in ~62 s.

---

## 2. What is already implemented

### Identity, tenancy & governance
- Registration/login/logout, password reset with token table, optional TOTP 2FA, optional OAuth only when configured, temporary-password enforcement.
- `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `organizations`, `organization_members`; 10 roles and 21 permissions seeded; Super Admin setup/bootstrap and admin console.
- Organization-scoped reads via `getReadableEventIds()` and per-event assignment checks via `userHasEventPermission()` / `assertEventPermission()`.

### Events, invitations & guests
- Event create/edit, categories/subcategories (10 main + 87 seeded subcategories), publish/archive/complete status transitions, duplicate event (new ID/slug, copies settings and schedules, no attendance/QR/payment copy).
- 48 templates, 10 collections, template sections/translations/favorites/usage, invitation designer with frames, snapshots, personalization and validation.
- Guest CRUD, groups, CSV/XLSX import with preview, personalized tokens, invitation generation/regeneration, share logs, RSVP dashboard, manual RSVP with history, accompanying-guest limits and event-wide capacity checks inside transactions.

### Check-in & reports
- QR code generation per invitation, camera scanner UI, backend `POST /api/checkin/verify` with event-scoped lookup, unconfirmed warnings, duplicate detection inside a write transaction, staff attribution, timestamp, override reason, corrections with audit trail, CSV export.
- **A scan alone does not record attendance**; `commitCheckIn` default is true in the staff verify endpoint, while guest-side QR display is informational. This matches the safety rule.
- Analytics overview + per-event analytics, organization report summary, PDF/Excel/CSV exports computed from real rows.

### Event websites & memories
- Event mini-website configuration, section visibility, theme, announcements, publish/unpublish, guest RSVP through site, public gallery albums/photos with approval workflow, gift registry/reservations.
- Digital tickets with categories, registration, QR passes, payment confirmation webhook and validation.

### Planning, operations & collaboration
- Programme schedules, task templates, tasks with assignee/deadline/priority/status, budget categories, expenses, reminder schedules/jobs/attempts/preferences and a worker with honest failure reporting.
- Per-event team invitations/acceptance with role-based permission map; notification center and preferences.
- Marketplace: 10 service categories, provider profiles, portfolios, enquiries/bookings, verified-only reviews (review requires a completed, provider-confirmed booking).
- Contributions with optional provider webhooks, signature verification and idempotency.

---

## 3. Live database audit

### Table inventory (SQLite, 71 tables, 14 migrations applied)

| Group | Tables |
|---|---|
| Identity/RBAC | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `password_reset_tokens`, `email_verification_tokens`, `user_two_factor` |
| Tenancy/governance | `organizations`, `organization_members`, `activity_logs`, `platform_settings`, `subscriptions`, `subscription_plans`, `payments`, `contact_inquiries` |
| Events/templates | `event_categories`, `event_subcategories`, `event_category_translations`, `events`, `event_schedules`, `templates`, `template_sections`, `template_favorites`, `template_collections`, `template_categories`, `template_translations`, `template_usage`, `invitation_designs`, `invitation_design_elements`, `invitation_design_snapshots`, `invitation_personalizations`, `media` |
| Guests/RSVP/check-in | `guest_groups`, `guests`, `accompanying_guests`, `invitations`, `invitation_deliveries`, `rsvps`, `rsvp_history`, `qr_codes`, `check_ins` |
| Websites/memories | `event_websites`, `event_announcements`, `event_website_rsvps`, `gallery_albums`, `gallery_photos`, `gift_registries`, `gift_items` |
| Planning/team | `event_task_templates`, `event_tasks`, `event_budget_categories`, `event_expenses`, `event_team_members` |
| Marketplace/tickets | `service_categories`, `service_providers`, `service_portfolios`, `service_bookings`, `provider_reviews`, `ticket_categories`, `ticket_registrations` |
| Reminders/notifications | `notification_preferences`, `notification_outbox`, `notifications`, `reminder_schedules`, `reminder_jobs`, `reminder_attempts`, `reminder_preferences` |
| Infrastructure | `migrations_history`, `sqlite_sequence` |

This is **more than the 32 tables named in the brief**: migrations `003`–`014` already added the additional modules listed above. No duplicate table creation is needed.

### Live data snapshot (non-sensitive fields only)

- Users: **3** (2 active organizers/admin users + 1 manual reviewer); organizations: **2**; events: **2** (both `draft`, `invite_only`, `max_capacity` 300).
- Guests: **1**; invitations: **1** (`opened`); QR codes: **1**; check-ins: **0**; RSVPs: **0**.
- Templates: **48**; categories: **26** (10 main + 87 subcategories + translations); event websites: **0**; budget/tasks/team/marketplace/gallery/tickets: **0** records each.
- Migration history confirms `001_schema` through `014_template_frames`.

**Implication:** most advanced modules are code-complete and tested but have almost no real production data. Statistics shown to these users are honest zeros. Any new statistics must remain DB-derived.

### Existing tables that can be reused (no new tables needed for many phases)

| Requirement | Reuse |
|---|---|
| Command center stats | `events`, `guests`, `invitations`, `invitation_deliveries`, `rsvps`, `qr_codes`, `check_ins`, `event_tasks`, `event_expenses`, `event_budget_categories`, `notifications`, `activity_logs` |
| Event history/duplication | `events` (status: draft/published/archived/completed), `event_schedules`, `activity_logs`; duplication already implemented in `events.routes.ts` |
| Event programme & budget | `event_schedules`, `event_tasks`, `event_budget_categories`, `event_expenses` |
| Team collaboration | `event_team_members`, `organization_members`, `event_tasks`, `notifications`, `activity_logs` |
| VIP guests/groups | `guest_groups`, `guests.family_name`, `guests.special_notes`, `invitations.authorized_guest_count` (VIP flag can be a lightweight column on `guests`) |
| RSVP/capacity | `events.max_capacity`, `invitations.authorized_guest_count`, `rsvps`, `accompanying_guests`, `rsvp_history` |
| Check-in | `qr_codes`, `check_ins`, `invitations`, `guests` |
| Mini-website | `event_websites`, `event_announcements`, `event_website_rsvps` (privacy/access-code handling needs new columns) |
| Gallery/gifts | `gallery_albums`, `gallery_photos`, `gift_registries`, `gift_items`, `media` |
| Marketplace | `service_categories`, `service_providers`, `service_portfolios`, `service_bookings`, `provider_reviews` (admin moderation needs status fields + admin endpoints) |
| Contributions/finance | `contributions`, `payments`, `event_expenses`, `event_budget_categories` |
| Reminders/notifications | `reminder_*`, `notifications`, `notification_*` |

---

## 4. What is incomplete

1. **Database engine verification:** MariaDB schema is parity-ready but unexecuted here; no working credentials. All live verification used SQLite.
2. **Command center:** overview/analytics exist and are DB-derived, but there is no single event-level "command center" view combining countdown, programme, tasks, budget, contributions, team activity, deadlines and delivery status; no date-range/dynamic search filters on the dashboard KPI query.
3. **Budget manager:** expenses and categories exist; there is no payment/outstanding-balance tracking per expense, receipt attachment, verified-payment correction workflow, or financial audit view beyond generic `activity_logs`.
4. **Team collaboration:** role map is hard-coded in `rbac.ts`; tasks lack comments and file attachments; no configurable per-event permission matrix.
5. **Marketplace:** provider registration/profile/portfolio/bookings/reviews work, but there is **no admin verification/approval/suspension/report-moderation endpoint**. `service_providers.is_verified` exists but is never set by any code path — no fake badge is displayed, but the verification process is missing.
6. **Mini-websites:** public endpoint only serves `privacy = 'public'` and `status = 'published'`; there is no unlisted or access-code-protected mode, no font selection, no section reordering, and no mobile/desktop preview toggle.
7. **Gallery:** photo approval/reporting exists; no guestbook messages/congratulations, comments toggle, video uploads, or gallery download-permission controls.
8. **Internationalization:** UI locales are `en`, `rw`, `fr` only; type `Language = 'en' | 'rw' | 'fr'`. Swahili is missing. Currencies are stored per organization/payment/expense/contribution, but there is no currency registry/selector for events and no locale-aware number formatting. Country selector is a free-text field with no country-code phone validation.
9. **Branding:** organization logo/name/country/currency exist; brand colors, fonts, dashboard identity, default invitation branding and email appearance are not configurable. Custom domains are absent (acceptable as a later phase, but must require verification when added).
10. **Calendar:** ICS generation exists for a guest invitation (`src/utils/timezone.ts` + `PublicInvitationPage.tsx`). There is no organizer calendar view (month/week/day), task-deadline ICS, Google Calendar link, or organizer download of calendar entries. No external sync is claimed.
11. **API documentation:** `docs/API_DOCUMENTATION.md` is a short file and does not yet cover the 205 implemented handlers.

---

## 5. What is missing (new capability required)

| # | Missing capability | Why a new table/field is genuinely needed |
|---|---|---|
| 1 | Smart seating planner | No table stores tables, seats, assignments or arrangement drafts. `guests`/`rsvps` cannot represent seat capacity or drafts safely. → **Migration 015**: `seating_tables`, `seating_assignments`, `seating_arrangements`. |
| 2 | Waitlist | No table stores queue order, offers, response deadlines or expiry history. Capacity protection exists only for accepted RSVPs. → **Migration 016**: `waitlist_entries`, `waitlist_offers`, `waitlist_history`. |
| 3 | VIP workflow | No explicit VIP flag/priority/instructions field on guests. → lightweight `guests.is_vip`, `guests.vip_notes` (can be part of Migration 016). |
| 4 | Offline check-in | No server-issued scoped guest-list snapshot, device queue, conflict table or sync cursor. Local-only storage would not be authoritative or safe. → **Migration 017**: `checkin_snapshots`, `checkin_sync_batches`, `checkin_sync_records`, `checkin_conflicts`. |
| 5 | Digital guestbook | No message/congratulation/comment table with moderation states. → **Migration 018**: `guestbook_messages`. |
| 6 | Marketplace moderation | No storage for verification evidence, suspension reason or content reports. → **Migration 019**: `provider_verification_records`, `content_reports`; fields on `service_providers`/`provider_reviews` for moderation state. |
| 7 | i18n / multi-currency / branding | Event currency and language are not stored on `events`; organization branding fields are limited. → **Migration 020**: event locale/currency fields, organization branding columns, supported-locale/currency reference data (seed, not hardcoded invented rates). |
| 8 | Calendar reminders/deadlines | ICS export can be built from existing `events`, `event_schedules` and `event_tasks` — **no migration needed**. |
| 9 | Financial payments/receipts | Expense payments, balances and verified corrections need dedicated records to preserve audit integrity. → **Migration 021** (only when Phase 3 budget work starts). |
| 10 | Backups | No backup/restore script. Operational tooling, not schema. |

**Rule applied:** no table is proposed where an existing table can safely carry the data. All proposed migrations are additive only (`CREATE TABLE IF NOT EXISTS`, guarded `ALTER TABLE`), with indexes and foreign keys, and will be provided for **both** SQLite and MariaDB.

---

## 6. Security review

### Verified controls
- Parameterized SQL everywhere observed; no string-concatenated user input into SQL.
- `bcryptjs` hashing; JWT with purpose separation (`session`, `2fa_challenge`, OAuth state) and expiry.
- Cookie-mutation Origin check, rate limiters, production `JWT_SECRET` enforcement.
- Upload allowlist + magic-byte verification + randomized filenames + safe path resolution.
- Backend authorization on protected endpoints: `requireAuth`, `requireRole`, `requirePermission`, `assertEventPermission` (event-scoped), `getReadableEventIds` for dashboards/reports.
- Webhook HMAC on raw body with provider allowlist, freshness, amount checks and idempotency.
- QR content uses opaque tokens; check-in verify is event-scoped and requires an authorized staff session.

### Items to fix during later phases
1. File uploads are capped at 5 MB images only; video uploads (Phase 6) need a separate, tightly restricted video pipeline with its own limits and scanning strategy.
2. `service_providers.is_verified` and review verification need an actual admin-controlled process before any badge is shown.
3. Access-code protected event websites must not reuse or expose invitation `public_token`/`qr_token`.
4. Offline check-in needs signed, expiring, event-scoped snapshots and server-side conflict resolution; device storage must never be treated as authoritative attendance.
5. Redis/DB-backed rate limiting would be preferable to in-process limiters for multi-instance deployments.
6. Database backup/restore procedure and documented restore drill are still missing.

---

## 7. Recommended implementation order (phased, one phase at a time)

### Phase 1 — Audit & foundation ✅ **complete with this document**
Outcome: this audit, verified quality gates, no destructive changes.

### Phase 2 — Smart Event Command Center ✅ **complete — see `PHASE2_REPORT.md`**
Additive work only:
- New backend `/api/events/:id/command-center` endpoint aggregating existing tables with the same `assertEventPermission` checks.
- Countdown, RSVP/invitation funnel, check-in, programme, task/deadline, budget/contribution, team activity, delivery status and recent notifications — all from real rows.
- Search/date-range filters and event status buckets; keep existing `/api/analytics/*` untouched.
- Frontend command-center page + navigation entry; reuse `StatisticsCard`, `PageHeader`, charts and existing UI components.
- Tests for cross-organization isolation and zero-data states.

### Phase 3 — Event planning
- Enhance planner with verified payment corrections, receipts, comments/attachments, configurable per-event permissions.
- Migration 021 only if record-keeping requires it.

### Phase 4 — Guest management
- VIP flag/instructions, waitlist order/offers/expiry with capacity enforcement inside transactions (Migration 016).
- Keep existing RSVP/capacity helper as the single source of truth.

### Phase 5 — Event operations
- Offline scoped snapshots, sync/conflict review (Migration 017).
- Organizer calendar (month/week/day), ICS for tasks and events, Google Calendar *links* only (no claimed sync).

### Phase 6 — Websites & memories
- Access-code/unlisted privacy, theme fonts, section reordering, preview modes.
- Guestbook with moderation (Migration 018), restricted video uploads, download permissions.

### Phase 7 — Marketplace
- Admin verification workflow, suspension, report moderation (Migration 019). No badges until verified.

### Phase 8 — Internationalization & branding
- Add Swahili, currency/country/timezone reference data, locale-aware formatting (Migration 020). Never invent exchange rates; keep original amounts/currencies.
- Organization branding settings; custom domains deferred with explicit verification requirement.

### Phase 9 — Final quality
- Security tests, performance/index review, responsive testing, full API docs, backup/restore drill, deployment checklist.

**Each phase will end with:** `npm run lint`, `npm test`, a short report of modified files, migrations, and actual test results. No phase will delete existing records, recreate tables, or duplicate endpoints.

---

## 8. Decisions required before implementation continues

1. **Database target:** should subsequent migrations/verification target the local SQLite development DB, or should the owner provide MariaDB credentials for `ubutumire_plus_db`? The brief requires MariaDB; the environment currently only permits SQLite verification.
2. **Phase approval:** Phase 2 is complete. Confirm that Phase 3 (Event planning enhancements) should begin next, or specify a different priority.

---

## 9. Phase 1 modified files & test results

**Modified/created:** `docs/IMPLEMENTATION_AUDIT.md` (new). No source, schema, or data changes.

**Actual results:**
- `npm run lint` → passed, no TypeScript errors.
- `npm test` → 1 test file, **25 tests passed**, 0 failed (62.21 s).
- Live DB read → 71 tables, 14 applied migrations, counts listed in §3.
- MariaDB connection attempts → access denied; no MariaDB data was read or written.
