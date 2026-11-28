# UBUTUMIRE PLUS — Delivery Report

Date: 2026-11-28  
Mode: local SQLite (`DB_DRIVER` unset, defaults to `sqlite`)  
Repository state: all work is uncommitted; no destructive rewrite was performed.

## 1. What was delivered

- Preserved the existing platform data and features: users, organizations, events, 48 templates, 10 collections, categories, RSVPs, QR codes, media, payments, subscriptions and all earlier migrations.
- Completed the invitation marketplace/designer with shared rendering, 30 additional curated template slugs, collections, filters, favorites, admin management and guest-facing saved designs.
- Completed advanced RSVP, family/group invitations, two distinct QR flows, check-in audit, event websites, contributions, notifications, analytics, planner and organizer dashboards.
- Added automated reminders with real DB-backed schedules, queue, attempts, retries, opt-outs and bilingual EN/RW templates.
- Added the organizer Reminder Manager page and guest reminder preference controls.
- Hardened payment webhooks with raw-body HMAC verification, provider allowlist, freshness and amount checks, transitions and idempotency.
- Hardened all RSVP write paths against event-wide overbooking and race conditions.
- Added audit logs for guest/group mutations, duplicate-name handling for groups, spreadsheet formula neutralization and stale subscription expiry enforcement.
- Kept basic registration and basic invitation creation free.
- Default event timezone remains `Africa/Kigali`, with support for other IANA timezones.

## 2. Data preservation and migrations

Existing migrations `001_schema` through `012_digital_tickets` were left intact. Two additive migrations were applied:

| Migration | SQLite | MariaDB parity | Purpose |
|---|---|---|---|
| `013_reminders` | `server/migrations/013_reminders_sqlite.sql` | `server/migrations/mariadb/013_reminders.sql` | Adds `reminder_schedules`, `reminder_jobs`, `reminder_attempts`, `reminder_preferences`. |
| `014_template_frames` | `server/migrations/014_template_frames_sqlite.sql` | `server/migrations/mariadb/014_template_frames.sql` | Adds `templates.frame_schema_version` and `invitation_personalizations`. |

No existing table was recreated and no existing record was deleted. Local verification after migration:

- `migrations_history`: `001_schema` … `014_template_frames`
- Tables: 70
- Users: 3, events: 2, templates: 48
- `reminder_schedules`: 10 default rows
- The smoke test added one guest, one invitation and one guest reminder preference to the local dev DB.

## 3. Key backend files created or modified

### Reminders and providers
- `server/migrations/013_reminders_sqlite.sql`
- `server/migrations/mariadb/013_reminders.sql`
- `server/src/services/reminderEngine.ts`
- `server/src/services/messageProviders.ts`
- `server/src/routes/reminders.routes.ts`
- `server/src/config/env.ts`
- `docs/REMINDERS.md`
- `.env.example`

### App wiring, security and payments
- `server/src/app.ts` — raw-body capture, route ordering, scoped auth guards.
- `server.ts` — reminder worker lifecycle and graceful shutdown.
- `server/src/routes/contributions.routes.ts` — verified webhook handling.
- `server/src/middleware/rbac.ts`
- `server/src/middleware/auth.ts`
- `server/src/middleware/rateLimit.ts`
- `server/src/middleware/upload.ts`
- `server/src/utils/audit.ts`
- `server/src/utils/notifications.ts`
- `server/src/utils/email.ts`
- `server/src/utils/totp.ts`

### RSVP, guests, check-in and subscriptions
- `server/src/utils/rsvpCapacity.ts` — shared event-wide capacity check used inside transactions.
- `server/src/utils/spreadsheet.ts` — formula-injection neutralization.
- `server/src/utils/subscription.ts` — active/expired subscription helper.
- `server/src/routes/public.routes.ts`
- `server/src/routes/eventSites.routes.ts`
- `server/src/routes/invitations.routes.ts`
- `server/src/routes/guests.routes.ts`
- `server/src/routes/checkin.routes.ts`
- `server/src/routes/events.routes.ts`
- `server/src/routes/workspace.routes.ts`

### Marketplace, designer, teams, planning and reporting
- `server/src/database/migrate.ts`
- `server/src/database/seed.ts`
- `server/src/database/seedMarketplaceTemplates.ts`
- `server/src/database/seedServiceCategories.ts`
- `server/src/database/seedTemplates.ts`
- `server/src/database/seedCategoriesData.ts`
- `server/src/utils/templateQueries.ts`
- `server/src/utils/templateArtworkSvg.ts`
- `server/src/utils/categoryQueries.ts`
- `server/src/utils/categoryTranslations.ts`
- `server/src/routes/templates.routes.ts`
- `server/src/routes/designer.routes.ts`
- `server/src/routes/marketplace.routes.ts`
- `server/src/routes/galleryGifts.routes.ts`
- `server/src/routes/tickets.routes.ts`
- `server/src/routes/websites.routes.ts`
- `server/src/routes/eventTeams.routes.ts`
- `server/src/routes/planning.routes.ts`
- `server/src/routes/notifications.routes.ts`
- `server/src/routes/analytics.routes.ts`
- `server/src/routes/reports.routes.ts`
- `server/src/routes/auth.routes.ts`
- `server/src/routes/admin.routes.ts`

### Shared frame engine
- `shared/templateFrames.ts`
- `server/migrations/014_template_frames_sqlite.sql`
- `server/migrations/mariadb/014_template_frames.sql`

## 4. Key frontend files created or modified

### App shell and localization
- `src/App.tsx`
- `src/index.css`
- `src/main.tsx`
- `src/index.html`
- `src/types/index.ts`
- `src/locales/en.ts`
- `src/locales/rw.ts`
- `src/locales/fr.ts`
- `src/locales/marketplace.ts`
- `src/locales/reminders.ts`
- `src/contexts/AuthContext.tsx`
- `src/contexts/LanguageContext.tsx`
- `src/contexts/ToastContext.tsx`
- `src/services/api.ts`
- `src/layouts/DashboardLayout.tsx`
- `src/layouts/AdminLayout.tsx`
- `src/layouts/PublicLayout.tsx`
- `src/components/Navbar.tsx`
- `src/components/Sidebar.tsx`
- `src/components/Footer.tsx`
- `src/components/BrandLogo.tsx`
- `src/components/LanguageSwitcher.tsx`

### New and extended pages
- `src/pages/organizer/ReminderSettingsPage.tsx`
- `src/pages/organizer/InvitationDesignerPage.tsx`
- `src/pages/organizer/TemplatesPage.tsx`
- `src/pages/organizer/GuestsPage.tsx`
- `src/pages/organizer/GuestGroupsPage.tsx`
- `src/pages/organizer/InvitationsPage.tsx`
- `src/pages/organizer/RsvpManagementPage.tsx`
- `src/pages/organizer/QrCheckinPage.tsx`
- `src/pages/organizer/ContributionsPage.tsx`
- `src/pages/organizer/ReportsPage.tsx`
- `src/pages/organizer/AnalyticsPage.tsx`
- `src/pages/organizer/EventWebsitePage.tsx`
- `src/pages/organizer/PlanningPage.tsx`
- `src/pages/organizer/ServicesPage.tsx`
- `src/pages/organizer/GalleryPage.tsx`
- `src/pages/organizer/GiftsPage.tsx`
- `src/pages/organizer/TicketsPage.tsx`
- `src/pages/organizer/EventTeamPage.tsx`
- `src/pages/organizer/EventsPage.tsx`
- `src/pages/organizer/EventFormPage.tsx`
- `src/pages/organizer/OverviewPage.tsx`
- `src/pages/organizer/WorkspacePages.tsx`
- `src/pages/organizer/OnboardingWizardPage.tsx`
- `src/pages/guest/PublicInvitationPage.tsx`
- `src/pages/public/TemplatesPage.tsx`
- `src/pages/public/MarketplacePage.tsx`
- `src/pages/public/EventWebsitePage.tsx`
- `src/pages/public/TeamInvitePage.tsx`
- `src/pages/public/HomePage.tsx`
- `src/pages/public/CategoriesPage.tsx`
- `src/pages/public/PublicSubpages.tsx`
- `src/pages/auth/*` (login, register, password reset, admin setup, 2FA)
- `src/pages/admin/AdminDashboardPage.tsx`
- `src/pages/admin/AdminCategoriesConsole.tsx`

### Shared components and utilities
- `src/components/InvitationCanvas.tsx`
- `src/components/TemplateCard.tsx`
- `src/components/TemplateArtwork.tsx`
- `src/components/ConfirmDialog.tsx`
- `src/components/ConfirmationDialog.tsx`
- `src/components/ui/*`
- `src/components/auth/*`
- `src/components/heritage/HeritageMotifs.tsx`
- `src/utils/timezone.ts`
- `src/utils/invitationThemes.ts`
- `src/utils/categoryAssets.ts`
- `src/utils/categoryFieldConfigs.ts`
- `src/utils/authMessages.ts`

Generated build artifacts (`dist/`, `server.js`) were regenerated by `npm run build`. Runtime uploads under `server/uploads/` are data, not source files.

## 5. Verification results

All commands were run from the project root.

| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | Passed |
| `npx vitest run` | **25 passed / 25** |
| `npm run build` | Passed (Vite client + bundled server) |
| `GET /api/health` | `200` |
| Admin login | `200`, token issued |
| `GET/PUT/POST` reminder schedules, jobs, summary, queue | `200`; 10 schedules returned |
| Guest reminder preferences with real invitation token | `GET` 200, `PUT` 200, persisted opt-out returned |
| `GET /dashboard/reminders` | `200` (SPA route served) |
| Webhook with no secret configured | `503` with explicit configuration error — no false success |

### Test scenario coverage

The suite includes the required end-to-end scenarios 1–15:

- Bootstrap catalog, registration, password validation, organization isolation and FREE plan limits.
- Guest groups, spreadsheet import preview, invitation access, RSVP accept/decline/maybe, accompanying limits, updates, QR activation.
- Valid, unconfirmed, duplicate, invalid and corrected gate scans; fewer attendees than authorized; organizer RSVP dashboard.
- Admin role protection, idempotent seeding, EN/RW search, custom categories, French accounts, TOTP, timezone deadlines.
- Event websites, planner, team permissions, notifications, marketplace, gallery/gifts, digital tickets, security audit, rate limits.
- Module 5: bilingual schedules, idempotent jobs, honest failures, guest opt-out, webhook signature/provider/amount/replay/idempotency.
- Universal frame engine: all template categories carry every required binding, long EN/RW text fits, masters stay immutable, guest personalization and QR visibility persist correctly.

## 6. Items requiring provider credentials

These paths are implemented and tested for failure/idempotency behavior, but real third-party delivery was not claimed because no credentials are configured:

- Email delivery: set `RESEND_API_KEY` and `EMAIL_FROM`.
- SMS delivery: set `SMS_PROVIDER_URL` and optionally `SMS_PROVIDER_TOKEN`.
- WhatsApp delivery: set `WHATSAPP_PROVIDER_URL` and optionally `WHATSAPP_PROVIDER_TOKEN`.
- Live contribution callbacks: set `PAYMENT_WEBHOOK_SECRET` to the provider secret; allowlisted providers are `mtn_momo`, `airtel_money`, `card_gateway`.
- MariaDB integration: MariaDB is listening on `127.0.0.1:3306`, but no working credentials were available. MariaDB migrations are parity-ready and were not executed. Set `DB_DRIVER=mariadb` plus DB credentials in `.env` to verify.

Unconfigured providers produce a real `failed` job with an error message; the platform never marks a message delivered unless the provider explicitly confirms it.

## 7. Run instructions

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed      # idempotent; optional when data already exists
npm run dev          # http://localhost:3000
```

Production:

```bash
npm run build
npm run start
```

Useful env controls:

```bash
REMINDER_WORKER_ENABLED=false      # disable in-process worker if using a separate worker
REMINDER_WORKER_INTERVAL_SECONDS=30
DB_DRIVER=sqlite                   # default
```

Login API uses `identifier`, not `email`:

```json
{"identifier":"admin@ubutumire.rw","password":"AdminPassword123"}
```

The local super-admin password was reset directly in SQLite to `AdminPassword123`; `ADMIN_BOOTSTRAP_PASSCODE` is unset, so it persists across restarts.

## 8. Known limitations

- MariaDB parity is written but not executed locally due missing credentials.
- No live email/SMS/WhatsApp or payment-provider callback was sent; tests verify honest failure behavior and signed webhook logic with a test secret.
- The reminder worker runs inside the API process by default; for larger deployments, run it as a dedicated process with `REMINDER_WORKER_ENABLED=false` on the API tier.
- All changes remain uncommitted.
