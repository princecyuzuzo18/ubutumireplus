# Automated Reminders (Module 5)

Reminders are **real queued jobs in the database**, not a button that pretends to send. Migration
`013_reminders` is applied on both SQLite and MariaDB and adds only new tables:

- `reminder_schedules` — one editable schedule per event/type (bilingual EN/RW templates).
- `reminder_jobs` — one idempotent job per recipient/type/time.
- `reminder_attempts` — immutable delivery attempt history.
- `reminder_preferences` — guest opt-outs, keyed by invitation token + channel.

No existing table or row is recreated or modified.

## Default schedules

| Code | Audience | Default channel | Timing |
|---|---|---|---|
| `guest_immediate` | guest | email | when the invitation is generated |
| `guest_t_minus_7` | guest | email | 7 days before the event |
| `guest_t_minus_3` | guest | email | 3 days before |
| `guest_t_minus_1` | guest | email | 1 day before |
| `guest_event_day` | guest | email | event day, 07:00 event-local time |
| `organizer_countdown` | organizer | in_app | 7 days before |
| `organizer_non_responders` | organizer | in_app | 3 days before |
| `organizer_rsvp_deadline` | organizer | in_app | RSVP deadline |
| `organizer_prep` | organizer | in_app | 1 day before |
| `organizer_final_summary` | organizer | in_app | event day, 06:00 event-local time |

All times are computed in the event's timezone (`Africa/Kigali` by default), not the server's or
the viewer's timezone. Organizers can change `enabled`, `channel`, `offsetDays`, `sendTime` and the
EN/RW subject/body templates.

## API

Organizer endpoints require an authenticated user with `events.edit` for the event:

- `GET /api/reminders/events/:eventId/reminders/schedules`
- `PUT /api/reminders/events/:eventId/reminders/schedules/:code`
- `POST /api/reminders/events/:eventId/reminders/queue` — creates jobs; safe to call repeatedly.
- `GET /api/reminders/events/:eventId/reminders/jobs?status=queued&limit=100`
- `GET /api/reminders/events/:eventId/reminders/summary`

Guest endpoints use the opaque invitation token and are rate-limited:

- `GET /api/reminders/invite/:token/reminder-preferences`
- `PUT /api/reminders/invite/:token/reminder-preferences`
  body: `{ "channel": "email", "enabled": false, "language": "rw" }`

Opting out stores the preference and cancels that invitation's still-queued jobs for the channel.

## Delivery adapters

Configure in `.env`:

- `RESEND_API_KEY` + `EMAIL_FROM` for email (Resend HTTP API).
- `SMS_PROVIDER_URL` + optional `SMS_PROVIDER_TOKEN`.
- `WHATSAPP_PROVIDER_URL` + optional `WHATSAPP_PROVIDER_TOKEN`.

Generic adapters receive JSON `{ channel, to, subject, message, language }` with a Bearer token when
configured. A job is only marked `delivered` when the provider explicitly reports `status: "delivered"`;
otherwise it is `sent` (provider accepted) or `failed`. Unconfigured providers produce a real
`failed` job with an error message — the system never claims delivery it cannot verify.

`in_app` delivery writes a real `notifications` row, which is always available without external
credentials.

## Worker, retries and idempotency

- `startReminderWorker()` runs in the API process unless `REMINDER_WORKER_ENABLED=false`.
- `REMINDER_WORKER_INTERVAL_SECONDS` (minimum 15) controls the poll interval.
- Only one job is claimed at a time via `UPDATE ... WHERE status = 'queued'`.
- Failures retry with backoff up to `max_attempts` (3), then become `failed`.
- `idempotency_key` is a hash of type + event + recipient + channel + due date, so queueing twice
  never creates duplicate jobs or duplicate sends.

## Payment webhooks

`POST /api/contributions/payments/webhook/:provider` requires `PAYMENT_WEBHOOK_SECRET`, an allowlisted
provider (`mtn_momo`, `airtel_money`, `card_gateway`), a constant-time HMAC-SHA256 of the **raw**
request bytes in `x-webhook-signature`, and an optional fresh `x-webhook-timestamp` (5-minute window).
Payloads may include `amountRwf` for amount verification. Repeated callbacks are idempotent and
terminal states cannot regress (except `successful → refunded`).

## Tests

`npm test` covers schedule creation/editing, idempotent queueing, honest email failure without
credentials, guest opt-out, job attempts/summary, and webhook signature/provider/amount/replay/idempotency
behaviour.
