# UBUTUMIRE PLUS — Phase 2 Report: Smart Event Command Center

Date: 2026-11-28  
Mode: **additive only**. No existing table, row, endpoint or feature was removed or rewritten.  
Database: local SQLite development database (MariaDB credentials still unavailable).

## 1. What was delivered

### Backend
- **New endpoint:** `GET /api/analytics/events/:eventId/command-center`
  - Defined in `server/src/routes/analytics.routes.ts` **before** the existing `/events/:eventId` route so there is no path shadowing.
  - Protected by `requireAuth` (router-level) plus `assertEventPermission(req, res, eventId, 'analytics.view')` — the same event-scoped authorization used by all other analytics/report endpoints.
  - Invalid identifiers return `400`; unknown events return `404`; foreign-organization or under-permissioned users return `403`.
  - Every value is computed from the event's own rows:
    - event identity, status, date/time/timezone, venue, capacity, contribution target;
    - invitation funnel (guests, generated/sent/delivered/opened, accepted/declined/maybe/pending, expected attendees);
    - guest-group distribution;
    - programme items (first 8 by start time);
    - task totals/completion/overdue and the next 5 deadlines;
    - budget allocated/spent/remaining **with the actual currencies found** (never converted or invented);
    - contribution count/verified/pending with actual currencies;
    - invitation-delivery status distribution and 5 most recent delivery attempts;
    - assigned team members (first 8) and organization activity tied to the event;
    - current user's notifications linking to the event.
  - Returns `generatedAt` so the UI can be honest about freshness. No seed or display-only statistics.

### Frontend
- **New page:** `src/pages/organizer/CommandCenterPage.tsx`
  - Event selector with **working client-side search, status filter and from/to date filter** (no decorative controls).
  - URL-linked selection via `?eventId=` so a command view is shareable.
  - Live countdown computed from the event's own wall-clock date/time/timezone using the existing `zonedDateTimeToDate()` helper (no browser-timezone drift).
  - KPI cards, RSVP bar chart, delivery pie chart, capacity progress bars, guest-group chips, programme list, task/deadline panel, budget and contribution panels, team/activity and notification panels.
  - Empty states: no events at all, no programme, no tasks, no deadlines, no team, no activity, no notifications, no deliveries, no budget, no contributions.
  - "Duplicate event" reuses the existing `/api/events/:id/duplicate` endpoint and shows the honest hint that old attendance, QR tokens and payments are not copied.
  - Links to manage the event, open its public website (only when privacy is `public`), and open reports.
- **Routing:** `/dashboard/command-center` registered in `src/App.tsx`.
- **Navigation:** "Command Center" item added to `src/layouts/DashboardLayout.tsx` with a `Gauge` icon, placed directly after Overview.
- **i18n:** a complete `commandCenter` translation block added to `en`, `rw` and `fr` locale files. No hard-coded English strings remain on the page.

### Tests
- Added one end-to-end test to `tests/api.test.ts` covering:
  - unauthenticated request → `401`;
  - cross-organization read of another org's event → `403`;
  - invalid event identifier → `400`;
  - owner read returns real derived counts (guests, invitations, capacity, VIP group) and well-formed arrays/numbers;
  - a brand-new organization with a fresh empty event returns honest zeros in every section;
  - the new organization still cannot read the first organization's event → `403`.

## 2. Files changed

| File | Change |
|---|---|
| `server/src/routes/analytics.routes.ts` | Added the command-center route (before the existing event route). |
| `src/pages/organizer/CommandCenterPage.tsx` | **New** page. |
| `src/App.tsx` | Imported page and registered `/dashboard/command-center`. |
| `src/layouts/DashboardLayout.tsx` | Added navigation item. |
| `src/locales/en.ts`, `src/locales/rw.ts`, `src/locales/fr.ts` | Added `commandCenter` translation block. |
| `tests/api.test.ts` | Added Phase 2 test. |
| `docs/IMPLEMENTATION_AUDIT.md` | Phase 1 audit (created earlier in this session). |
| `docs/PHASE2_REPORT.md` | **New** — this report. |

No migration was added. No existing table or endpoint was modified in a breaking way.

## 3. Actual verification results

- `npm run lint` (`tsc --noEmit`) → **passed**, no type errors (run after all source and test edits).
- `npm test` (`vitest run`) → **26/26 tests passed** in 42.35 s (was 25/25 before Phase 2).
- All SQL references in the new endpoint were checked against the live SQLite schema (`check_ins.attendees_checked_in`, `event_budget_categories.currency`, `event_expenses.currency`, `contributions.currency`, `invitation_deliveries.status`, etc.).

## 4. Known limitations / deferred honestly

- MariaDB was not exercised: no working credentials are available in this workspace. The SQL used is standard parameterized SQL supported by both SQLite and MariaDB, but it has only been executed against SQLite here.
- The command center is a single-event view. Organization-wide filtering is provided by the existing Overview/Analytics/Reports pages.
- No external calendar sync, no real-time push: the page refetches through TanStack Query and stamps `generatedAt`.
- Date-range filters apply to event dates for event selection, not to historical activity inside the event.

## 5. Ready for next phase

Phase 3 (Event planning) can start once the owner confirms the database target (SQLite development vs. MariaDB credentials) and approves the phase. Phase 3 may introduce **Migration 021** for verified expense-payment corrections and receipts; it will not alter existing records.
