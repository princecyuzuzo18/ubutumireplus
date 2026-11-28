import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateTotpCode } from '../server/src/utils/totp.ts';
import {
  analyzeFrames,
  buildTokenValues,
  createFrame,
  fitFrameText,
  framesToElements,
  personalizeConfig,
  resolveFrameOverlaps,
  resolveTokens,
  viewportFrame,
  withUniversalFrames,
} from '../shared/templateFrames.ts';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ubutumire-test-'));
const tempDbPath = path.join(tempDir, 'test_ubutumire.db');
process.env.DB_DRIVER = 'sqlite';
process.env.SQLITE_PATH = tempDbPath;
process.env.JWT_SECRET = 'vitest_super_secret_key_for_ubutumire_plus_testing';
process.env.ADMIN_BOOTSTRAP_PASSCODE = '';
process.env.PAYMENT_WEBHOOK_SECRET = 'vitest_payment_webhook_secret';

let server: http.Server;
let baseUrl = '';
let closeDbFn: () => Promise<void>;

async function api(
  pathname: string,
  options: RequestInit & { token?: string } = {},
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

beforeAll(async () => {
  const { runMigrations } = await import('../server/src/database/migrate.ts');
  const { runSeed } = await import('../server/src/database/seed.ts');
  const { createApiApp } = await import('../server/src/app.ts');
  const { closeDb } = await import('../server/src/database/db.ts');
  closeDbFn = closeDb;

  await runMigrations();
  await runSeed();

  const app = createApiApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (closeDbFn) {
    await closeDbFn();
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('UBUTUMIRE PLUS Full-Stack API, RSVP, QR & Security Suite', () => {
  let orgAToken = '';
  let orgBToken = '';
  let adminToken = '';
  let eventAId = 0;

  let guestClaudeInvId = 0;
  let guestClaudeToken = '';
  let guestClaudeQr = '';

  let guestDianeInvId = 0;
  let guestDianeToken = '';

  let guestEricInvId = 0;
  let guestEricToken = '';
  let guestEricQr = '';

  it('1. Serves seeded bootstrap catalog (18 templates, 10 main categories, 87 subcategories, 4 RWF plans)', async () => {
    const res = await api('/api/public/bootstrap');
    expect(res.status).toBe(200);
    expect(res.data.templates.length).toBeGreaterThanOrEqual(18);
    expect(res.data.categories.length).toBe(10);
    const totalSubcategories = res.data.categories.reduce(
      (sum: number, c: any) => sum + (Array.isArray(c.subcategories) ? c.subcategories.length : 0),
      0,
    );
    expect(totalSubcategories).toBe(87);
    expect(res.data.plans.length).toBe(4);
  });

  it('2. Registers Organizer A & B, validates weak passwords, and prevents duplicate emails', async () => {
    const weak = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Weak',
        lastName: 'User',
        email: 'weak@example.rw',
        phone: '+250788000111',
        country: 'Rwanda',
        password: 'short',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(weak.status).toBe(400);

    const regA = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Aline',
        lastName: 'Uwimana',
        email: 'aline@example.rw',
        phone: '+250788100200',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'rw',
        organizationName: 'Uwimana Celebrations',
        acceptTerms: true,
      }),
    });
    expect(regA.status).toBe(201);
    expect(regA.data.token).toBeTruthy();
    expect(regA.data.user.roles).toContain('organizer');
    orgAToken = regA.data.token;

    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Aline',
        lastName: 'Duplicate',
        email: 'aline@example.rw',
        phone: '+250788100299',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(dup.status).toBe(409);

    const regB = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Jean',
        lastName: 'Mugisha',
        email: 'jean@example.rw',
        phone: '+250788300400',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Mugisha Events',
        acceptTerms: true,
      }),
    });
    expect(regB.status).toBe(201);
    orgBToken = regB.data.token;
  });

  it('3. Enforces FREE subscription event limit, saves §9 settings & enforces strict organization isolation', async () => {
    const payload = (title: string) => ({
      title,
      organizerName: 'Aline Uwimana',
      eventDate: '2027-07-18',
      startTime: '14:00',
      venueName: 'Kigali Convention Centre',
      contactName: 'Aline Coordinator',
      contactPhone: '+250788100200',
      contactEmail: 'aline@example.rw',
      privacy: 'invite_only',
      maxCapacity: 250,
      defaultMaxAttendees: 2,
      allowMaybeRsvp: true,
      showQrAfterConfirmation: true,
      enableProgramme: true,
      enableGallery: true,
      enableCountdown: true,
      enableDirections: true,
      enableDownloadableInvitation: true,
      enableCheckin: true,
    });

    const ev1 = await api('/api/events', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify(payload('Aline & Eric Wedding')),
    });
    expect(ev1.status).toBe(201);
    eventAId = ev1.data.event.id;
    expect(ev1.data.event.show_qr_after_confirmation).toBe(1);

    const ev2 = await api('/api/events', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify(payload('Aline Gusaba Ceremony')),
    });
    expect(ev2.status).toBe(201);

    const ev3 = await api('/api/events', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify(payload('Over Quota Event')),
    });
    expect(ev3.status).toBe(403);

    const readB = await api(`/api/events/${eventAId}`, { token: orgBToken });
    expect(readB.status).toBe(403);

    const delB = await api(`/api/events/${eventAId}`, { method: 'DELETE', token: orgBToken });
    expect(delB.status).toBe(403);
  });

  it('4. (§12 Scenarios 1-10) Guest groups, import preview, invitation access, RSVP accept/decline/maybe, accompanying limits, updates & QR activation', async () => {
    // Configure VIP group with capacity 4 & Individual group with capacity 1
    const vipGroup = await api('/api/guests/groups', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, name: 'VIP Guests', defaultMaxAttendees: 4 }),
    });
    expect(vipGroup.status).toBe(201);

    const indivGroup = await api('/api/guests/groups', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, name: 'Individual', defaultMaxAttendees: 1 }),
    });
    expect(indivGroup.status).toBe(201);

    // Import preview & duplicate check
    const preview = await api('/api/guests/import/preview', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        eventId: eventAId,
        rows: [
          { firstName: 'Claude', lastName: 'Ndayisaba', phone: '+250788555111', accompanying: 3, group: 'VIP Guests' },
          { firstName: 'Claude', lastName: 'Ndayisaba', phone: '+250788555111', accompanying: 3, group: 'VIP Guests' },
          { firstName: '', lastName: 'InvalidRow', phone: '+250788555222' },
        ],
      }),
    });
    expect(preview.status).toBe(200);
    expect(preview.data.validCount).toBe(1);
    expect(preview.data.duplicateCount).toBe(1);
    expect(preview.data.invalidCount).toBe(1);

    // Confirm import for Claude (VIP max 4), Diane (Individual max 1), and Eric (max 3)
    const confirm = await api('/api/guests/import/confirm', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        eventId: eventAId,
        rows: [
          {
            firstName: 'Claude',
            lastName: 'Ndayisaba',
            phone: '+250788555111',
            groupName: 'VIP Guests',
            accompanyingGuestsAllowed: 3,
          },
          {
            firstName: 'Diane',
            lastName: 'Uwase',
            phone: '+250788555333',
            groupName: 'Individual',
            accompanyingGuestsAllowed: 0,
          },
          {
            firstName: 'Eric',
            lastName: 'Habimana',
            phone: '+250788555444',
            groupName: 'VIP Guests',
            accompanyingGuestsAllowed: 2,
          },
        ],
      }),
    });
    expect(confirm.status).toBe(201);
    expect(confirm.data.imported).toBe(3);

    const genRes = await api('/api/invitations/generate', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId }),
    });
    expect(genRes.status).toBe(201);
    expect(genRes.data.generatedCount).toBe(3);

    const invList = await api(`/api/invitations/event/${eventAId}`, { token: orgAToken });
    expect(invList.status).toBe(200);
    const byName = (first: string) => invList.data.invitations.find((i: any) => i.first_name === first);
    guestClaudeInvId = byName('Claude').id;
    guestClaudeToken = byName('Claude').public_token;
    guestClaudeQr = byName('Claude').qr_token;

    guestDianeInvId = byName('Diane').id;
    guestDianeToken = byName('Diane').public_token;

    guestEricInvId = byName('Eric').id;
    guestEricToken = byName('Eric').public_token;
    guestEricQr = byName('Eric').qr_token;

    // Manual sharing only prepares a message; it must not claim real delivery.
    const shareLog = await api(`/api/invitations/${guestDianeInvId}/share-log`, {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ channel: 'copy_link' }),
    });
    expect(shareLog.status).toBe(200);
    expect(shareLog.data.deliveryStatus).toBe('prepared');
    const afterShare = await api(`/api/invitations/event/${eventAId}`, { token: orgAToken });
    const dianeAfterShare = afterShare.data.invitations.find((i: any) => i.id === guestDianeInvId);
    expect(dianeAfterShare.status).toBe('generated');
    expect(dianeAfterShare.sent_at).toBeNull();

    // Scenario 1 & 2: Guest opens valid invitation & views full details (QR withheld until accepted)
    const openClaude = await api(`/api/public/invite/${guestClaudeToken}`);
    expect(openClaude.status).toBe(200);
    expect(openClaude.data.invitation.status).toBe('opened');
    expect(openClaude.data.guest.maxAttendees).toBe(4);
    expect(openClaude.data.invitation.qrReady).toBe(false);
    expect(openClaude.data.invitation.qrCodeDataUrl).toBeNull();
    expect(openClaude.data.event.enableProgramme).toBe(true);
    expect(openClaude.data.event.enableDirections).toBe(true);

    // Scenario 7: Guest attempts to exceed authorized capacity (Claude max 4 -> tries 6)
    const overLimit = await api(`/api/public/invite/${guestClaudeToken}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ response: 'accepted', attendeeCount: 6 }),
    });
    expect(overLimit.status).toBe(400);
    expect(overLimit.data.error).toContain('4');

    // Scenario 3, 6, 9, 10: Claude accepts with 2 accompanying guests (total 3 <= 4), activates QR code
    const acceptClaude = await api(`/api/public/invite/${guestClaudeToken}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({
        response: 'accepted',
        attendeeCount: 3,
        accompanyingGuestNames: ['Marie Ndayisaba', 'Paul Kamanzi'],
        messageToOrganizer: 'See you at KCC!',
        guestPhone: '+250788555111',
      }),
    });
    expect(acceptClaude.status).toBe(200);
    expect(acceptClaude.data.rsvp.response).toBe('accepted');
    expect(acceptClaude.data.rsvp.attendee_count).toBe(3);
    expect(acceptClaude.data.rsvp.accompanying_count).toBe(2);
    expect(acceptClaude.data.rsvp.accompanyingGuests).toEqual(['Marie Ndayisaba', 'Paul Kamanzi']);
    expect(acceptClaude.data.qrReady).toBe(true);
    expect(acceptClaude.data.qrCodeDataUrl).toContain('data:image/png;base64,');
    // Ensure QR payload is strictly opaque token without guest PII
    expect(acceptClaude.data.qrToken).toBe(guestClaudeQr);
    expect(acceptClaude.data.qrToken).not.toContain('Claude');
    expect(acceptClaude.data.qrToken).not.toContain('250788');

    // Scenario 8: Claude updates RSVP before deadline (reduces to 2 attendees with 1 accompanying guest)
    const updateClaude = await api(`/api/public/invite/${guestClaudeToken}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({
        response: 'accepted',
        attendeeCount: 2,
        accompanyingGuestNames: ['Marie Ndayisaba'],
      }),
    });
    expect(updateClaude.status).toBe(200);
    expect(updateClaude.data.rsvp.attendee_count).toBe(2);
    expect(updateClaude.data.rsvp.accompanyingGuests).toEqual(['Marie Ndayisaba']);

    // Scenario 4: Diane declines
    const declineDiane = await api(`/api/public/invite/${guestDianeToken}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ response: 'declined', attendeeCount: 1, messageToOrganizer: 'Traveling abroad' }),
    });
    expect(declineDiane.status).toBe(200);
    expect(declineDiane.data.rsvp.response).toBe('declined');
    expect(declineDiane.data.rsvp.attendee_count).toBe(0);
    expect(declineDiane.data.qrReady).toBe(false);

    // Scenario 5: Eric selects maybe
    const maybeEric = await api(`/api/public/invite/${guestEricToken}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ response: 'maybe', attendeeCount: 2 }),
    });
    expect(maybeEric.status).toBe(200);
    expect(maybeEric.data.rsvp.response).toBe('maybe');

    // Regeneration invalidates the old link but preserves the real RSVP state.
    const regenerated = await api(`/api/invitations/${guestDianeInvId}/regenerate`, {
      method: 'POST',
      token: orgAToken,
    });
    expect(regenerated.status).toBe(200);
    expect(regenerated.data.publicToken).not.toBe(guestDianeToken);
    expect(regenerated.data.status).toBe('declined');
    expect(regenerated.data.qrStatus).toBe('inactive');
    const oldLink = await api(`/api/public/invite/${guestDianeToken}`);
    expect(oldLink.status).toBe(404);
  });

  it('5. (§12 Scenarios 11-15) Verifies QR gate scanning (valid, not_confirmed, already_used, invalid, fewer attendees, correction) & Organizer RSVP dashboard', async () => {
    // Scanning Eric's QR when RSVP is 'maybe' must return not_confirmed
    const notConfirmedScan = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: guestEricQr, commitCheckIn: false }),
    });
    expect(notConfirmedScan.status).toBe(200);
    expect(notConfirmedScan.data.status).toBe('not_confirmed');
    expect(notConfirmedScan.data.message).toBe('Attendance has not been confirmed. Please contact the event organizer.');

    // Organizer manually updates Eric to accepted (3 attendees) with audit trail
    const manualUpdate = await api(`/api/invitations/${guestEricInvId}/manual-rsvp`, {
      method: 'PUT',
      token: orgAToken,
      body: JSON.stringify({
        response: 'accepted',
        attendeeCount: 3,
        accompanyingGuestNames: ['Alice', 'Bob'],
        notes: 'Confirmed via phone call',
      }),
    });
    expect(manualUpdate.status).toBe(200);

    // Scenario 11: Staff previews valid QR for Claude
    const previewValid = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: guestClaudeQr, commitCheckIn: false }),
    });
    expect(previewValid.status).toBe(200);
    expect(previewValid.data.status).toBe('verified');
    expect(previewValid.data.message).toBe('Welcome! Your invitation is valid.');

    // Guest limit check at gate (Claude capacity 4 -> attempts 5)
    const gateOverLimit = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: guestClaudeQr, attendeesCount: 5, commitCheckIn: true }),
    });
    expect(gateOverLimit.status).toBe(400);
    expect(gateOverLimit.data.status).toBe('guest_limit_exceeded');

    // Scenario 14: Staff checks in FEWER people than authorized (Claude capacity 4, arrives with 1)
    const partialCheckin = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: guestClaudeQr, attendeesCount: 1, commitCheckIn: true }),
    });
    expect(partialCheckin.status).toBe(201);
    expect(partialCheckin.data.status).toBe('checked_in');
    expect(partialCheckin.data.message).toBe('Welcome! Your invitation is valid.');
    expect(partialCheckin.data.checkIn.attendeesCheckedIn).toBe(1);

    // Staff corrects Claude's check-in count from 1 to 2 with reason note
    const correctionRes = await api(`/api/checkin/${partialCheckin.data.checkIn.id}`, {
      method: 'PATCH',
      token: orgAToken,
      body: JSON.stringify({ attendeesCount: 2, notes: 'Spouse arrived later at gate' }),
    });
    expect(correctionRes.status).toBe(200);
    expect(correctionRes.data.attendeesCheckedIn).toBe(2);

    // Scenario 12: Staff scans an already-used QR
    const duplicateScan = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: guestClaudeQr }),
    });
    expect(duplicateScan.status).toBe(200);
    expect(duplicateScan.data.status).toBe('already_checked_in');
    expect(duplicateScan.data.message).toBe('This invitation has already been used.');

    // Scenario 13: Staff scans invalid QR
    const invalidScan = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: 'INVALID-TOKEN-XYZ' }),
    });
    expect(invalidScan.status).toBe(404);
    expect(invalidScan.data.status).toBe('invalid');
    expect(invalidScan.data.message).toBe('Sorry, this invitation could not be verified.');

    // Organizer adjusts Diane's capacity from 1 to 2
    const capRes = await api(`/api/invitations/${guestDianeInvId}/capacity`, {
      method: 'PATCH',
      token: orgAToken,
      body: JSON.stringify({ authorizedGuestCount: 2 }),
    });
    expect(capRes.status).toBe(200);
    expect(capRes.data.authorizedGuestCount).toBe(2);

    // Scenario 15: Organizer views updated RSVP & attendance dashboard statistics
    const dash = await api(`/api/invitations/event/${eventAId}/rsvp-dashboard`, { token: orgAToken });
    expect(dash.status).toBe(200);
    expect(dash.data.metrics.totalInvitations).toBe(3);
    expect(dash.data.metrics.totalInvitedGuests).toBe(9); // Claude 4 + Diane 2 + Eric 3
    expect(dash.data.metrics.confirmedInvitations).toBe(2); // Claude + Eric
    expect(dash.data.metrics.confirmedAttendees).toBe(5); // Claude 2 + Eric 3
    expect(dash.data.metrics.declinedInvitations).toBe(1); // Diane
    expect(dash.data.metrics.maybeResponses).toBe(0);
    expect(dash.data.metrics.pendingResponses).toBe(0);
    expect(dash.data.metrics.totalAccompanyingGuests).toBe(3); // Claude 1 + Eric 2
    expect(dash.data.metrics.expectedAttendance).toBe(5);
    expect(dash.data.metrics.actualCheckedInAttendance).toBe(2); // Claude corrected to 2

    // Organizer dashboard foundation uses the same real database metrics, not display data
    const overviewRes = await api('/api/analytics/overview', { token: orgAToken });
    expect(overviewRes.status).toBe(200);
    const overviewKpis = overviewRes.data.kpis;
    expect(overviewKpis.draftEvents).toBe(2);
    expect(overviewKpis.todayEvents).toBe(0);
    expect(overviewKpis.expectedAttendance).toBe(5);
    expect(overviewKpis.actualAttendance).toBe(2);
    expect(overviewKpis.checkInPercentage).toBe(40);
    expect(overviewKpis.maybeRsvps).toBe(0);
    expect(overviewKpis.deliveredInvitations).toBe(0);
    expect(overviewRes.data.rsvpDistribution.some((d: any) => d.name === 'Maybe')).toBe(true);

    const reportRes = await api('/api/reports/summary', { token: orgAToken });
    expect(reportRes.status).toBe(200);
    expect(reportRes.data.totals.totalEvents).toBe(2);
    expect(reportRes.data.totals.totalGuests).toBe(3);
    expect(reportRes.data.totals.invitationsGenerated).toBe(3);
    expect(reportRes.data.totals.acceptedRsvps).toBe(2);
    expect(reportRes.data.totals.expectedAttendance).toBe(5);
    expect(reportRes.data.totals.actualAttendance).toBe(2);
    expect(reportRes.data.totals.checkInPercentage).toBe(40);
    const eventReport = reportRes.data.events.find((e: any) => e.id === eventAId);
    expect(eventReport.acceptedRsvps).toBe(2);
    expect(eventReport.checkInPercentage).toBe(40);

    // Audit history shows Claude's initial accept + update
    const histRes = await api(`/api/invitations/${guestClaudeInvId}/history`, { token: orgAToken });
    expect(histRes.status).toBe(200);
    expect(histRes.data.history.length).toBe(2);

    // A regenerated pass is a new QR code for the SAME guest. It must not
    // bypass the one-arrival-per-invitation rule.
    const regeneratedClaude = await api(`/api/invitations/${guestClaudeInvId}/regenerate`, {
      method: 'POST',
      token: orgAToken,
    });
    expect(regeneratedClaude.status).toBe(200);
    const duplicateAfterRegeneration = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, code: regeneratedClaude.data.qrToken }),
    });
    expect(duplicateAfterRegeneration.status).toBe(200);
    expect(duplicateAfterRegeneration.data.status).toBe('already_checked_in');

    // Overrides require a real, auditable reason.
    const overrideWithoutReason = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        eventId: eventAId,
        code: regeneratedClaude.data.qrToken,
        attendeesCount: 2,
        commitCheckIn: true,
        forceOverride: true,
      }),
    });
    expect(overrideWithoutReason.status).toBe(400);
    expect(overrideWithoutReason.data.status).toBe('override_reason_required');

    const overrideWithReason = await api('/api/checkin/verify', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        eventId: eventAId,
        code: regeneratedClaude.data.qrToken,
        attendeesCount: 2,
        commitCheckIn: true,
        forceOverride: true,
        overrideReason: 'Gate camera showed spouse also present',
      }),
    });
    expect(overrideWithReason.status).toBe(201);
    expect(overrideWithReason.data.checkIn.isOverride).toBe(true);
    expect(overrideWithReason.data.checkIn.notes).toContain('Gate camera showed spouse also present');

    const exportRes = await api(`/api/checkin/event/${eventAId}/export`, { token: orgAToken });
    expect(exportRes.status).toBe(200);
    expect(exportRes.data.raw).toContain('Guest');
    expect(exportRes.data.raw).toContain('Claude');
    expect(exportRes.data.raw).toContain('Staff override reason');

    // A same-organization staff account with the global check-in permission
    // still cannot touch this event until it is assigned to that event.
    const staffCreate = await api('/api/team', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        firstName: 'Gate',
        lastName: 'Staff',
        email: 'gate-staff@example.rw',
        phone: '+250788900222',
        roleName: 'checkin_staff',
        temporaryPassword: 'StaffPass123',
      }),
    });
    expect(staffCreate.status).toBe(201);
    const staffLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'gate-staff@example.rw', password: 'StaffPass123' }),
    });
    expect(staffLogin.status).toBe(200);
    const gateStaffToken = staffLogin.data.token as string;

    // Temporary passwords must be replaced before workspace data is reachable.
    const blockedByPassword = await api('/api/analytics/overview', { token: gateStaffToken });
    expect(blockedByPassword.status).toBe(403);
    expect(blockedByPassword.data.code).toBe('PASSWORD_CHANGE_REQUIRED');
    const changedPassword = await api('/api/auth/change-password', {
      method: 'POST',
      token: gateStaffToken,
      body: JSON.stringify({ currentPassword: 'StaffPass123', newPassword: 'NewStaffPass123' }),
    });
    expect(changedPassword.status).toBe(200);
    expect((await api('/api/analytics/overview', { token: gateStaffToken })).status).toBe(200);

    expect((await api(`/api/checkin/event/${eventAId}`, { token: gateStaffToken })).status).toBe(403);
    const unassignedVerify = await api('/api/checkin/verify', {
      method: 'POST',
      token: gateStaffToken,
      body: JSON.stringify({ eventId: eventAId, code: regeneratedClaude.data.qrToken }),
    });
    expect(unassignedVerify.status).toBe(403);

    const gateAssignment = await api(`/api/events/${eventAId}/team`, {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ userId: staffLogin.data.user.id, role: 'checkin_staff' }),
    });
    expect(gateAssignment.status).toBe(201);
    const assignedVerify = await api('/api/checkin/verify', {
      method: 'POST',
      token: gateStaffToken,
      body: JSON.stringify({
        eventId: eventAId,
        code: regeneratedClaude.data.qrToken,
        commitCheckIn: false,
      }),
    });
    expect(assignedVerify.status).toBe(200);
    expect(assignedVerify.data.status).toBe('already_checked_in');
  });

  it('6. Enforces Super Admin role protection and locks one-time /admin-setup bootstrap', async () => {
    const orgAdminAttempt = await api('/api/admin/overview', { token: orgAToken });
    expect(orgAdminAttempt.status).toBe(403);

    const statusBefore = await api('/api/auth/admin-setup-status');
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.data.needsAdminSetup).toBe(true);

    const setupRes = await api('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Platform',
        lastName: 'Administrator',
        email: 'superadmin@ubutumire.rw',
        password: 'AdminPassword123',
      }),
    });
    expect(setupRes.status).toBe(201);
    expect(setupRes.data.user.roles).toContain('super_admin');
    adminToken = setupRes.data.token;

    const secondSetup = await api('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Attacker',
        lastName: 'Admin',
        email: 'attacker@ubutumire.rw',
        password: 'Password123',
      }),
    });
    expect(secondSetup.status).toBe(403);

    const statusAfter = await api('/api/auth/admin-setup-status');
    expect(statusAfter.data.needsAdminSetup).toBe(false);

    const overview = await api('/api/admin/overview', { token: adminToken });
    expect(overview.status).toBe(200);
    expect(overview.data.stats.totalUsers).toBeGreaterThanOrEqual(3);
    expect(overview.data.stats.totalEvents).toBeGreaterThanOrEqual(2);
  });

  it('7. Verifies idempotent seeding without duplicates, bilingual EN/RW search, and category-specific templates', async () => {
    const { runSeed } = await import('../server/src/database/seed.ts');
    const { queryOne } = await import('../server/src/database/db.ts');

    // Run seed a second time and verify zero duplicate categories, subcategories, or translations
    await runSeed();
    const catListRes = await api('/api/public/categories');
    expect(catListRes.status).toBe(200);
    expect(catListRes.data.categories.length).toBe(10);

    const subCount = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM event_subcategories WHERE is_active = 1');
    expect(Number(subCount?.cnt)).toBe(87);

    const transCount = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM event_category_translations');
    // 10 active + 16 retired starter categories = 26 categories (x2 langs = 52) + 87 subcategories (x2 langs = 174) = 226
    expect(Number(transCount?.cnt)).toBeGreaterThanOrEqual(194);

    // Search in Kinyarwanda ("Gusaba") and English ("Esports", "Kwibuka")
    const gusabaSearch = await api('/api/public/categories?q=Gusaba');
    expect(gusabaSearch.status).toBe(200);
    expect(gusabaSearch.data.categories.some((c: any) => c.slug === 'weddings-marriage-ceremonies')).toBe(true);

    const esportsSearch = await api('/api/public/categories?q=Esports');
    expect(esportsSearch.status).toBe(200);
    expect(esportsSearch.data.categories.length).toBe(1);
    expect(esportsSearch.data.categories[0].slug).toBe('sports-entertainment');

    const kwibukaSearch = await api('/api/public/categories?q=Kwibuka');
    expect(kwibukaSearch.status).toBe(200);
    expect(kwibukaSearch.data.categories.some((c: any) => c.slug === 'memorial-remembrance-events')).toBe(true);

    // Category-specific templates via canonical slug
    const weddingTemplates = await api('/api/public/templates?category=weddings-marriage-ceremonies');
    expect(weddingTemplates.status).toBe(200);
    expect(weddingTemplates.data.templates.length).toBeGreaterThanOrEqual(4);

    const culturalTemplates = await api('/api/public/templates?category=cultural-traditional-events');
    expect(culturalTemplates.status).toBe(200);
    expect(culturalTemplates.data.templates.length).toBeGreaterThanOrEqual(1);

    const memorialTemplates = await api('/api/public/templates?category=memorial-remembrance-events');
    expect(memorialTemplates.status).toBe(200);
    expect(memorialTemplates.data.templates.length).toBeGreaterThanOrEqual(1);
  });

  it('8. Validates category/subcategory IDs on backend and persists categoryDetails + multi-session schedules onto invitations', async () => {
    const catsRes = await api('/api/public/categories');
    const weddingCat = catsRes.data.categories.find((c: any) => c.slug === 'weddings-marriage-ceremonies');
    const gusabaSub = weddingCat.subcategories.find((s: any) => s.slug === 'traditional-introduction-gusaba-gukwa');
    const sportsCat = catsRes.data.categories.find((c: any) => c.slug === 'sports-entertainment');
    const esportsSub = sportsCat.subcategories.find((s: any) => s.slug === 'esports-competitions');

    // Invalid categoryId rejected
    const badCat = await api('/api/events', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        categoryId: 999999,
        title: 'Bad Category Event',
        organizerName: 'Jean Mugisha',
        eventDate: '2027-08-12',
        startTime: '10:00',
        venueName: 'Intare Conference Arena',
      }),
    });
    expect(badCat.status).toBe(400);

    // Mismatched subcategoryId under wrong categoryId rejected
    const mismatchSub = await api('/api/events', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        categoryId: weddingCat.id,
        subcategoryId: esportsSub.id,
        title: 'Mismatched Subcategory Event',
        organizerName: 'Jean Mugisha',
        eventDate: '2027-08-12',
        startTime: '10:00',
        venueName: 'Intare Conference Arena',
      }),
    });
    expect(mismatchSub.status).toBe(400);

    // Valid event with subcategory + categoryDetails + multi-session programme
    const validEv = await api('/api/events', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        categoryId: weddingCat.id,
        subcategoryId: gusabaSub.id,
        categoryDetails: {
          partner_names: 'Jean & Keza',
          dowry_or_family_spokesperson: 'Family of Habimana & Gasana',
        },
        title: 'Jean & Keza Gusaba no Gukwa',
        organizerName: 'Mugisha & Gasana Families',
        eventDate: '2027-09-04',
        startTime: '11:00',
        venueName: 'Heaven Retreat Gardens Kigali',
      }),
    });
    expect(validEv.status).toBe(201);
    const createdEventId = validEv.data.event.id;
    expect(validEv.data.event.subcategory_id).toBe(gusabaSub.id);
    expect(validEv.data.event.category_name_en).toBe('Weddings and Marriage Ceremonies');
    expect(validEv.data.event.subcategory_name_rw).toBe('Gusaba no Gukwa');

    // Add multiple programme sessions
    const s1 = await api(`/api/events/${createdEventId}/schedules`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ title: 'Welcoming Guests', startTime: '11:00', endTime: '12:00', location: 'Main Pavilion', sortOrder: 1 }),
    });
    expect(s1.status).toBe(201);
    const s2 = await api(`/api/events/${createdEventId}/schedules`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ title: 'Gusaba & Traditional Dance', startTime: '12:30', endTime: '15:00', location: 'Ceremony Lawn', sortOrder: 2 }),
    });
    expect(s2.status).toBe(201);

    // Add a guest, generate invitation, and inspect public invitation payload
    const addGuest = await api('/api/guests', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ eventId: createdEventId, firstName: 'Grace', lastName: 'Uwamahoro', accompanyingGuestsAllowed: 1 }),
    });
    expect(addGuest.status).toBe(201);

    await api('/api/invitations/generate', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ eventId: createdEventId }),
    });
    const invs = await api(`/api/invitations/event/${createdEventId}`, { token: orgBToken });
    const graceToken = invs.data.invitations[0].public_token;

    const pubInv = await api(`/api/public/invite/${graceToken}`);
    expect(pubInv.status).toBe(200);
    expect(pubInv.data.event.categoryNameEn).toBe('Weddings and Marriage Ceremonies');
    expect(pubInv.data.event.subcategoryNameRw).toBe('Gusaba no Gukwa');
    expect(pubInv.data.event.categoryDetails.partner_names).toBe('Jean & Keza');
    expect(pubInv.data.schedules.length).toBe(2);
  });

  it('9. Supports organizer custom categories, isolation while pending, and Super Admin approval', async () => {
    const proposeRes = await api('/api/events/custom-category', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        nameEn: 'Tech Hackathon & Demo Night',
        nameRw: 'Ihuriro ry’Ikoranabuhanga na Hackathon',
        descriptionEn: 'Annual Rwandan builders showcase.',
      }),
    });
    expect(proposeRes.status).toBe(201);
    const customCatId = proposeRes.data.category.id;
    expect(proposeRes.data.category.is_custom).toBe(1);
    expect(proposeRes.data.category.review_status).toBe('pending');

    // Public catalog hides pending custom categories
    const pubCats = await api('/api/public/categories');
    expect(pubCats.data.categories.some((c: any) => c.id === customCatId)).toBe(false);

    // Proposing organizer sees it in their workspace
    const orgBCats = await api('/api/events/categories', { token: orgBToken });
    expect(orgBCats.data.categories.some((c: any) => c.id === customCatId)).toBe(true);

    // Unrelated Organizer A cannot use Organizer B's pending custom category
    const orgAAttempt = await api('/api/events', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        categoryId: customCatId,
        title: 'Unauthorized Pending Category Use',
        organizerName: 'Aline',
        eventDate: '2027-10-01',
        startTime: '09:00',
        venueName: 'Norrsken Kigali',
      }),
    });
    expect(orgAAttempt.status).toBe(403);

    // Super Admin approves the custom category
    const approveRes = await api(`/api/admin/categories/${customCatId}`, {
      method: 'PUT',
      token: adminToken,
      body: JSON.stringify({ reviewStatus: 'approved', isActive: true }),
    });
    expect(approveRes.status).toBe(200);
    expect(approveRes.data.category.review_status).toBe('approved');

    // Now visible publicly
    const pubCatsAfter = await api('/api/public/categories');
    expect(pubCatsAfter.data.categories.some((c: any) => c.id === customCatId)).toBe(true);
  });

  it('10. Super Admin manages categories & subcategories (create, edit, reorder, safe delete guard, deactivate while preserving events)', async () => {
    // Create a brand new main category + subcategory
    const createdCatRes = await api('/api/admin/categories', {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({
        nameEn: 'Culinary & Wine Festivals',
        nameRw: 'Iserukiramuco ry’Ibifungurwa',
        descriptionEn: 'Food tastings and chef showcase evenings.',
        descriptionRw: 'Kwerekana amafunguro n’ibinyobwa byihariye.',
        iconName: 'Utensils',
      }),
    });
    expect(createdCatRes.status).toBe(201);
    const catId = createdCatRes.data.category.id;

    const sub1Res = await api(`/api/admin/categories/${catId}/subcategories`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ nameEn: 'Coffee Cupping Evening', nameRw: 'Umugoroba w’Ikawa ya Rwandan Coffee' }),
    });
    expect(sub1Res.status).toBe(201);
    const sub1Id = sub1Res.data.subcategory.id;

    const sub2Res = await api(`/api/admin/categories/${catId}/subcategories`, {
      method: 'POST',
      token: adminToken,
      body: JSON.stringify({ nameEn: 'Chef Tasting Table', nameRw: 'Gusangira n’Abatetsi' }),
    });
    expect(sub2Res.status).toBe(201);
    const sub2Id = sub2Res.data.subcategory.id;

    // Reorder subcategories
    const reorderSub = await api(`/api/admin/categories/${catId}/subcategories/reorder`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ orderedIds: [sub2Id, sub1Id] }),
    });
    expect(reorderSub.status).toBe(200);

    // Link an event under this category & subcategory
    const evRes = await api('/api/events', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        categoryId: catId,
        subcategoryId: sub1Id,
        title: 'Kigali Bourbon & Single Origin Cupping',
        organizerName: 'Mugisha Events',
        eventDate: '2027-11-15',
        startTime: '17:00',
        venueName: 'Inzora Rooftop',
      }),
    });
    expect(evRes.status).toBe(201);
    const linkedEventId = evRes.data.event.id;

    // Safe delete blocked when events exist (409)
    const blockedCatDel = await api(`/api/admin/categories/${catId}`, { method: 'DELETE', token: adminToken });
    expect(blockedCatDel.status).toBe(409);

    const blockedSubDel = await api(`/api/admin/subcategories/${sub1Id}`, { method: 'DELETE', token: adminToken });
    expect(blockedSubDel.status).toBe(409);

    // Deleting unlinked sub2 succeeds
    const cleanSubDel = await api(`/api/admin/subcategories/${sub2Id}`, { method: 'DELETE', token: adminToken });
    expect(cleanSubDel.status).toBe(200);

    // Deactivating category preserves existing event while preventing new events on that inactive category
    const deactRes = await api(`/api/admin/categories/${catId}`, {
      method: 'PUT',
      token: adminToken,
      body: JSON.stringify({ isActive: false }),
    });
    expect(deactRes.status).toBe(200);
    expect(deactRes.data.category.is_active).toBe(0);

    const preservedEv = await api(`/api/events/${linkedEventId}`, { token: orgBToken });
    expect(preservedEv.status).toBe(200);
    expect(preservedEv.data.event.category_id).toBe(catId);
    expect(preservedEv.data.event.category_name_en).toBe('Culinary & Wine Festivals');

    // Editing the preserved event while keeping its inactive category works cleanly
    const updatePreserved = await api(`/api/events/${linkedEventId}`, {
      method: 'PUT',
      token: orgBToken,
      body: JSON.stringify({
        categoryId: catId,
        subcategoryId: sub1Id,
        title: 'Kigali Coffee Tasting (Preserved Category)',
        organizerName: 'Mugisha Events',
        eventDate: '2027-11-15',
        startTime: '17:30',
        venueName: 'Inzora Rooftop',
      }),
    });
    expect(updatePreserved.status).toBe(200);

    // Reorder all admin categories
    const allAdminCats = await api('/api/admin/categories', { token: adminToken });
    expect(allAdminCats.status).toBe(200);
    const orderedIds = allAdminCats.data.categories.slice(0, 5).map((c: any) => c.id).reverse();
    const reorderCats = await api('/api/admin/categories/reorder', {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ orderedIds }),
    });
    expect(reorderCats.status).toBe(200);

    // Delete the linked event, then verify safe category deletion now succeeds
    await api(`/api/events/${linkedEventId}`, { method: 'DELETE', token: orgBToken });
    const nowCleanCatDel = await api(`/api/admin/categories/${catId}`, { method: 'DELETE', token: adminToken });
    expect(nowCleanCatDel.status).toBe(200);
  });

  it('Supports French accounts, real TOTP two-step verification, and safe recovery responses', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Claire',
        lastName: 'Niyonsaba',
        email: 'claire@example.rw',
        phone: '+250788555777',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'fr',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    expect(reg.data.user.preferredLanguage).toBe('fr');
    const token = reg.data.token as string;

    const before = await api('/api/auth/2fa/status', { token });
    expect(before.data.enabled).toBe(false);

    const setup = await api('/api/auth/2fa/setup', { method: 'POST', token });
    expect(setup.status).toBe(200);
    expect(setup.data.secret).toMatch(/^[A-Z2-7]+$/);
    expect(setup.data.otpauthUrl).toContain('otpauth://totp/');

    const invalidFormat = await api('/api/auth/2fa/enable', {
      method: 'POST',
      token,
      body: JSON.stringify({ code: '12345' }),
    });
    expect(invalidFormat.status).toBe(400);

    const enabled = await api('/api/auth/2fa/enable', {
      method: 'POST',
      token,
      body: JSON.stringify({ code: generateTotpCode(setup.data.secret) }),
    });
    expect(enabled.status).toBe(200);

    const challenge = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'claire@example.rw', password: 'Password123' }),
    });
    expect(challenge.status).toBe(200);
    expect(challenge.data.twoFactorRequired).toBe(true);
    expect(challenge.data.token).toBeUndefined();

    const rejected = await api('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challenge.data.challengeToken, code: '12345' }),
    });
    expect(rejected.status).toBe(400);

    const verified = await api('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({
        challengeToken: challenge.data.challengeToken,
        code: generateTotpCode(setup.data.secret),
      }),
    });
    expect(verified.status).toBe(200);
    expect(verified.data.token).toBeTruthy();

    const disabled = await api('/api/auth/2fa/disable', {
      method: 'POST',
      token: verified.data.token,
      body: JSON.stringify({ code: generateTotpCode(setup.data.secret) }),
    });
    expect(disabled.status).toBe(200);

    const directLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'claire@example.rw', password: 'Password123' }),
    });
    expect(directLogin.status).toBe(200);
    expect(directLogin.data.user).toBeTruthy();
    expect(directLogin.data.twoFactorRequired).toBeUndefined();

    const recovery = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'claire@example.rw' }),
    });
    expect(recovery.status).toBe(200);
    expect(recovery.data.emailDeliveryConfigured).toBe(false);
    expect(JSON.stringify(recovery.data)).not.toContain('token');

    const bogusReset = await api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'not-a-real-token', newPassword: 'NewPassword123' }),
    });
    expect(bogusReset.status).toBe(400);
  });

  it('Computes RSVP deadlines at end of day in the event timezone', async () => {
    const { deadlineInstant } = await import('../server/src/routes/public.routes.ts');
    // 23:59:59 in Kigali (UTC+2) is 21:59:59 UTC; in New York (UTC-4 in July)
    // it is 03:59:59 UTC the following day.
    expect(new Date(deadlineInstant('2027-07-18', 'Africa/Kigali')).toISOString()).toBe('2027-07-18T21:59:59.000Z');
    expect(new Date(deadlineInstant('2027-07-18', 'America/New_York')).toISOString()).toBe('2027-07-19T03:59:59.000Z');
  });

  it('Feature 1: organizers build, publish and control a public event mini-website with announcements and RSVP', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Website',
        lastName: 'Owner',
        email: 'website-owner@example.rw',
        phone: '+250788900111',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Website Studio',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token as string;

    const eventRes = await api('/api/events', {
      method: 'POST',
      token,
      body: JSON.stringify({
        title: 'Kigali Heritage Gala',
        organizerName: 'Website Studio',
        eventDate: '2027-12-12',
        startTime: '17:00',
        venueName: 'Intare Conference Arena',
        privacy: 'public',
        description: 'An elegant celebration of Rwandan heritage.',
        contactEmail: 'private-owner@example.rw',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;

    const initial = await api(`/api/events/${eventId}/website`, { token });
    expect(initial.status).toBe(200);
    expect(initial.data.website).toBeNull();
    expect(initial.data.defaults.customTitle).toBe('Kigali Heritage Gala');

    const save = await api(`/api/events/${eventId}/website`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        customTitle: 'Kigali Heritage Gala 2027',
        coverImageUrl: '/uploads/heritage.jpg',
        hostInfo: 'Hosted by the Website Studio family',
        description: 'Join us for an evening of culture, music and fine dining.',
        venueName: 'Intare Conference Arena, Kigali',
        directionsText: 'Take the Kigali ring road towards Kanombe.',
        programme: [{ title: 'Welcome reception', startTime: '17:00', endTime: '18:00', description: 'Drinks', location: 'Foyer' }],
        dressCode: 'Traditional elegant attire',
        contactName: 'Event Desk',
        contactPhone: '+250788900111',
        contactEmail: 'events@example.rw',
        sections: { hero: true, hosts: true, story: true, countdown: true, venue: true, programme: true, gallery: false, dressCode: true, rsvp: true, contact: false, announcements: true },
        theme: { primary: '#172554', accent: '#D4AF37' },
      }),
    });
    expect(save.status).toBe(200);
    expect(save.data.website.slug).toContain('kigali-heritage-gala-2027');
    expect(save.data.website.sections.gallery).toBe(false);
    const slug = save.data.website.slug;

    const earlyPublish = await api(`/api/events/${eventId}/website/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({ published: true }),
    });
    expect(earlyPublish.status).toBe(400);

    const publishEvent = await api(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status: 'published' }),
    });
    expect(publishEvent.status).toBe(200);

    const announcement = await api(`/api/events/${eventId}/website/announcements`, {
      method: 'POST',
      token,
      body: JSON.stringify({ title: 'Programme update', body: 'Doors open at 16:30.', isPinned: true }),
    });
    expect(announcement.status).toBe(201);

    const publish = await api(`/api/events/${eventId}/website/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({ published: true }),
    });
    expect(publish.status).toBe(200);
    expect(publish.data.website.isPublished).toBe(true);

    const publicSite = await api(`/api/public/event-sites/${slug}`);
    expect(publicSite.status).toBe(200);
    expect(publicSite.data.website.customTitle).toBe('Kigali Heritage Gala 2027');
    expect(publicSite.data.website.sections.gallery).toBe(false);
    expect(publicSite.data.website.contactEmail).toBeNull();
    expect(publicSite.data.announcements[0].title).toBe('Programme update');
    expect(publicSite.data.website.programme[0].title).toBe('Welcome reception');

    const rsvp = await api(`/api/public/event-sites/${slug}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ guestName: 'Diane Uwase', guestEmail: 'diane@example.rw', attendeeCount: 2, message: 'Looking forward!' }),
    });
    expect(rsvp.status).toBe(201);
    expect(rsvp.data.reference).toMatch(/^WRSVP-/);

    const rsvpList = await api(`/api/events/${eventId}/website/rsvps`, { token });
    expect(rsvpList.data.rsvps.length).toBe(1);
    expect(rsvpList.data.rsvps[0].guest_name).toBe('Diane Uwase');

    const notificationCheck = await api('/api/notifications', { token });
    expect(notificationCheck.data.notifications.some((n: any) => n.title === 'New website RSVP')).toBe(true);

    const foreignEdit = await api(`/api/events/${eventId}/website`, {
      method: 'PUT',
      token: orgAToken,
      body: JSON.stringify({ customTitle: 'Hijacked Website', sections: {}, theme: {}, programme: [] }),
    });
    expect(foreignEdit.status).toBe(403);

    const republishSave = await api(`/api/events/${eventId}/website`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ customTitle: 'Kigali Heritage Gala 2027', sections: {}, theme: {}, programme: [] }),
    });
    expect(republishSave.data.website.slug).toBe(slug);

    const unpublish = await api(`/api/events/${eventId}/website/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({ published: false }),
    });
    expect(unpublish.data.website.isPublished).toBe(false);
    const hidden = await api(`/api/public/event-sites/${slug}`);
    expect(hidden.status).toBe(404);
  });

  it('Feature 2: smart planner stores tasks, deadlines, templates, timeline, reminders, budgets and expenses', async () => {
    const eventRes = await api('/api/events', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        title: 'Planner readiness event',
        organizerName: 'Mugisha Events',
        eventDate: '2027-10-10',
        startTime: '09:00',
        venueName: 'Kigali Serena Hotel',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;
    const dueDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    const empty = await api(`/api/events/${eventId}/planning`, { token: orgBToken });
    expect(empty.status).toBe(200);
    expect(empty.data.tasks.length).toBe(0);

    const taskRes = await api(`/api/events/${eventId}/planning/tasks`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        title: 'Confirm floral centrepieces',
        description: 'Call the florist and approve the final design.',
        category: 'decoration',
        dueDate,
        startTime: '10:00',
        status: 'in_progress',
        priority: 'high',
      }),
    });
    expect(taskRes.status).toBe(201);
    expect(taskRes.data.task.status).toBe('in_progress');
    const taskId = taskRes.data.task.id;

    const templateRes = await api('/api/planning/templates', {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        name: 'Wedding week checklist',
        description: 'Reusable task list',
        tasks: [
          { title: 'Confirm seating plan', category: 'guest-management', priority: 'high' },
          { title: 'Collect final guest count', category: 'guest-management', priority: 'medium' },
        ],
      }),
    });
    expect(templateRes.status).toBe(201);
    const templateId = templateRes.data.template.id;
    expect(templateRes.data.template.tasks.length).toBe(2);

    const applied = await api(`/api/events/${eventId}/planning/tasks/from-template`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ templateId }),
    });
    expect(applied.status).toBe(201);
    expect(applied.data.created).toBe(2);

    const reminderTask = await api(`/api/events/${eventId}/planning/tasks`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        title: 'Send venue directions to team',
        dueDate,
        reminderAt: new Date().toISOString(),
        status: 'todo',
      }),
    });
    expect(reminderTask.status).toBe(201);

    const budget = await api(`/api/events/${eventId}/planning/budget-categories`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({ name: 'Decoration', allocatedAmount: 500000 }),
    });
    expect(budget.status).toBe(201);

    const expense = await api(`/api/events/${eventId}/planning/expenses`, {
      method: 'POST',
      token: orgBToken,
      body: JSON.stringify({
        title: 'Flower deposit',
        categoryId: budget.data.category.id,
        amount: 150000,
        expenseDate: new Date().toISOString().slice(0, 10),
        vendor: 'Local florist',
      }),
    });
    expect(expense.status).toBe(201);

    const complete = await api(`/api/events/${eventId}/planning/tasks/${taskId}`, {
      method: 'PATCH',
      token: orgBToken,
      body: JSON.stringify({ status: 'done' }),
    });
    expect(complete.data.task.status).toBe('done');

    const planning = await api(`/api/events/${eventId}/planning`, { token: orgBToken });
    expect(planning.data.tasks.length).toBe(4);
    expect(planning.data.summary.completedTasks).toBe(1);
    expect(planning.data.summary.allocated).toBe(500000);
    expect(planning.data.summary.spent).toBe(150000);
    expect(planning.data.budgetCategories[0].spent_amount).toBe(150000);
    expect(planning.data.timeline.some((x: any) => x.kind === 'task')).toBe(true);

    const reminders = await api('/api/planning/reminders', { token: orgBToken });
    expect(reminders.data.reminders.some((r: any) => r.event_id === eventId)).toBe(true);
    expect(reminders.data.externalMessagingConfigured).toBe(false);

    const sendReminders = await api('/api/planning/reminders/send', { method: 'POST', token: orgBToken, body: '{}' });
    expect(sendReminders.status).toBe(200);
    expect(sendReminders.data.sent).toBeGreaterThan(0);
    const afterSend = await api('/api/planning/reminders', { token: orgBToken });
    expect(afterSend.data.reminders.some((r: any) => r.event_id === eventId)).toBe(false);

    const foreign = await api(`/api/events/${eventId}/planning`, { token: orgAToken });
    expect(foreign.status).toBe(403);
    const foreignExpense = await api(`/api/events/${eventId}/planning/expenses`, {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ title: 'Intruder expense', amount: 1 }),
    });
    expect(foreignExpense.status).toBe(403);
  });

  it('Feature 3: event team invitations, role assignments and per-event permission checks', async () => {
    const ownerReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Team',
        lastName: 'Owner',
        email: 'team-owner@example.rw',
        phone: '+250788911001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Team Owner Events',
        acceptTerms: true,
      }),
    });
    expect(ownerReg.status).toBe(201);
    const ownerToken = ownerReg.data.token as string;

    const photographerReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Photo',
        lastName: 'Assistant',
        email: 'team-photographer@example.rw',
        phone: '+250788911002',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(photographerReg.status).toBe(201);
    const photographerToken = photographerReg.data.token as string;

    const decoratorReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Decor',
        lastName: 'Assistant',
        email: 'team-decorator@example.rw',
        phone: '+250788911003',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(decoratorReg.status).toBe(201);
    const decoratorToken = decoratorReg.data.token as string;

    const eventRes = await api('/api/events', {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({
        title: 'Team Coordination Gala',
        organizerName: 'Team Owner Events',
        eventDate: '2027-11-20',
        startTime: '16:00',
        venueName: 'Kigali Convention Centre',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;

    const catalog = await api(`/api/events/${eventId}/team`, { token: ownerToken });
    expect(catalog.status).toBe(200);
    expect(catalog.data.availableRoles.map((r: any) => r.role)).toEqual([
      'event_manager', 'photographer', 'guest_manager', 'decoration_coordinator', 'finance_manager', 'checkin_staff',
    ]);

    const assigned = await api(`/api/events/${eventId}/team`, {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({ userId: photographerReg.data.user.id, role: 'photographer' }),
    });
    expect(assigned.status).toBe(201);
    expect(assigned.data.member.status).toBe('active');
    expect(assigned.data.member.permissions).toContain('gallery.manage');
    expect(assigned.data.inviteUrl).toBeNull();

    const photographerWebsite = await api(`/api/events/${eventId}/website`, { token: photographerToken });
    expect(photographerWebsite.status).toBe(200);
    const photographerPlanner = await api(`/api/events/${eventId}/planning`, { token: photographerToken });
    expect(photographerPlanner.status).toBe(403);
    const photographerTeam = await api(`/api/events/${eventId}/team`, { token: photographerToken });
    expect(photographerTeam.status).toBe(403);

    const invited = await api(`/api/events/${eventId}/team`, {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({ email: 'team-decorator@example.rw', role: 'decoration_coordinator' }),
    });
    expect(invited.status).toBe(201);
    expect(invited.data.member.status).toBe('invited');
    const inviteToken = invited.data.inviteUrl.split('/').pop();

    const beforeAccept = await api(`/api/events/${eventId}/planning`, { token: decoratorToken });
    expect(beforeAccept.status).toBe(403);

    const inviteInfo = await api(`/api/public/team-invites/${inviteToken}`);
    expect(inviteInfo.status).toBe(200);
    expect(inviteInfo.data.invitation.roleLabel).toBe('Decoration Coordinator');

    const accepted = await api(`/api/public/team-invites/${inviteToken}/accept`, {
      method: 'POST',
      token: decoratorToken,
      body: '{}',
    });
    expect(accepted.status).toBe(200);
    const decoratorTask = await api(`/api/events/${eventId}/planning/tasks`, {
      method: 'POST',
      token: decoratorToken,
      body: JSON.stringify({ title: 'Set up the welcome arch', dueDate: '2027-11-19' }),
    });
    expect(decoratorTask.status).toBe(201);

    const memberId = invited.data.member.id;
    const roleChanged = await api(`/api/events/${eventId}/team/${memberId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: JSON.stringify({ role: 'checkin_staff' }),
    });
    expect(roleChanged.status).toBe(200);
    const lostPlanner = await api(`/api/events/${eventId}/planning`, { token: decoratorToken });
    expect(lostPlanner.status).toBe(403);

    const roleRestored = await api(`/api/events/${eventId}/team/${memberId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: JSON.stringify({ role: 'photographer' }),
    });
    expect(roleRestored.status).toBe(200);
    expect((await api(`/api/events/${eventId}/website`, { token: decoratorToken })).status).toBe(200);

    const removed = await api(`/api/events/${eventId}/team/${memberId}`, { method: 'DELETE', token: ownerToken });
    expect(removed.status).toBe(200);
    expect((await api(`/api/events/${eventId}/website`, { token: decoratorToken })).status).toBe(403);

    const mine = await api('/api/events/mine/assignments', { token: photographerToken });
    expect(mine.status).toBe(200);
    expect(mine.data.assignments.some((a: any) => a.eventId === eventId && a.role === 'photographer')).toBe(true);

    const foreignList = await api(`/api/events/${eventId}/team`, { token: orgAToken });
    expect(foreignList.status).toBe(403);
    const foreignAssign = await api(`/api/events/${eventId}/team`, {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ userId: photographerReg.data.user.id, role: 'event_manager' }),
    });
    expect(foreignAssign.status).toBe(403);
  });

  it('Feature 4: notification center filters, preferences, upcoming reminders and event-change alerts', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Notify',
        lastName: 'Owner',
        email: 'notify-owner@example.rw',
        phone: '+250788912001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Notify Owner Events',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const notifyToken = reg.data.token as string;
    const eventDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const eventRes = await api('/api/events', {
      method: 'POST',
      token: notifyToken,
      body: JSON.stringify({
        title: 'Tomorrow Community Dinner',
        organizerName: 'Mugisha Events',
        eventDate,
        startTime: '18:00',
        venueName: 'Kigali Serena Hotel',
        status: 'draft',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;

    const delivery = await api('/api/notifications/delivery-status', { token: notifyToken });
    expect(delivery.status).toBe(200);
    expect(delivery.data.externalConfigured).toBe(false);
    expect(delivery.data.note).toContain('In-app notifications only');

    const defaultPrefs = await api('/api/notifications/preferences', { token: notifyToken });
    expect(defaultPrefs.status).toBe(200);
    expect(defaultPrefs.data.preferences.inAppEnabled).toBe(true);
    expect(defaultPrefs.data.preferences.emailEnabled).toBe(false);

    const savedPrefs = await api('/api/notifications/preferences', {
      method: 'PUT',
      token: notifyToken,
      body: JSON.stringify({ emailEnabled: true, digestFrequency: 'daily', types: { rsvp: false } }),
    });
    expect(savedPrefs.status).toBe(200);
    const reloadedPrefs = await api('/api/notifications/preferences', { token: notifyToken });
    expect(reloadedPrefs.data.preferences.emailEnabled).toBe(true);
    expect(reloadedPrefs.data.preferences.digestFrequency).toBe('daily');
    expect(reloadedPrefs.data.preferences.types.rsvp).toBe(false);

    const statusChange = await api(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      token: notifyToken,
      body: JSON.stringify({ status: 'published' }),
    });
    expect(statusChange.status).toBe(200);

    const upcoming = await api('/api/notifications/generate-upcoming', {
      method: 'POST',
      token: notifyToken,
      body: JSON.stringify({ days: 7 }),
    });
    expect(upcoming.status).toBe(200);
    expect(upcoming.data.generated).toBeGreaterThan(0);

    const upcomingAgain = await api('/api/notifications/generate-upcoming', {
      method: 'POST',
      token: notifyToken,
      body: JSON.stringify({ days: 7 }),
    });
    expect(upcomingAgain.data.generated).toBe(0);

    const all = await api('/api/notifications?limit=100', { token: notifyToken });
    expect(all.status).toBe(200);
    expect(all.data.notifications.some((n: any) => n.type === 'event_upcoming' && n.link_url === `/dashboard/events/${eventId}`)).toBe(true);

    const filtered = await api('/api/notifications?type=event_upcoming', { token: notifyToken });
    expect(filtered.data.notifications.length).toBeGreaterThan(0);
    expect(filtered.data.notifications.every((n: any) => n.type === 'event_upcoming')).toBe(true);

    const summaryBefore = await api('/api/notifications/summary', { token: notifyToken });
    expect(summaryBefore.data.unread).toBeGreaterThan(0);
    const firstId = filtered.data.notifications[0].id;
    const markOne = await api(`/api/notifications/${firstId}/read`, { method: 'POST', token: notifyToken, body: '{}' });
    expect(markOne.status).toBe(200);
    const summaryAfter = await api('/api/notifications/summary', { token: notifyToken });
    expect(summaryAfter.data.unread).toBe(summaryBefore.data.unread - 1);

    const foreignNotification = await api(`/api/notifications/${firstId}/read`, {
      method: 'POST',
      token: orgAToken,
      body: '{}',
    });
    expect(foreignNotification.status).toBe(404);
  });

  it('Feature 5: service marketplace has ten seeded categories, real provider profiles and verified-only reviews', async () => {
    const categoriesRes = await api('/api/public/marketplace/categories');
    expect(categoriesRes.status).toBe(200);
    expect(categoriesRes.data.categories.length).toBe(10);
    const photography = categoriesRes.data.categories.find((c: any) => c.slug === 'photography');
    expect(photography).toBeTruthy();

    const initialProviders = await api('/api/public/marketplace/providers');
    expect(initialProviders.data.providers.length).toBe(0);

    const providerReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Photo',
        lastName: 'Vendor',
        email: 'vendor-photo@example.rw',
        phone: '+250788913001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(providerReg.status).toBe(201);
    const providerToken = providerReg.data.token as string;

    const organizerReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Market',
        lastName: 'Organizer',
        email: 'market-organizer@example.rw',
        phone: '+250788913002',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Market Organizer Events',
        acceptTerms: true,
      }),
    });
    expect(organizerReg.status).toBe(201);
    const marketToken = organizerReg.data.token as string;

    const createProvider = await api('/api/marketplace/providers', {
      method: 'POST',
      token: providerToken,
      body: JSON.stringify({
        categoryId: photography.id,
        businessName: 'Kigali Light Studio',
        descriptionEn: 'Wedding and celebration photography in Kigali.',
        descriptionRw: 'Gufotora ubukwe n’ibirori i Kigali.',
        location: 'Kigali',
        phone: '+250788999999',
        email: 'studio@example.rw',
        priceFromRwf: 250000,
      }),
    });
    expect(createProvider.status).toBe(201);
    const providerId = createProvider.data.provider.id;
    const slug = createProvider.data.provider.slug;

    const portfolio = await api(`/api/marketplace/providers/${providerId}/portfolio`, {
      method: 'POST',
      token: providerToken,
      body: JSON.stringify({ imageUrl: '/uploads/studio-work.jpg', caption: 'Reception detail' }),
    });
    expect(portfolio.status).toBe(201);

    const search = await api('/api/public/marketplace/providers?category=photography&q=Kigali');
    expect(search.status).toBe(200);
    expect(search.data.providers.length).toBe(1);
    expect(search.data.providers[0].businessName).toBe('Kigali Light Studio');
    expect(search.data.providers[0].phone).toBeUndefined();
    expect(search.data.providers[0].email).toBeUndefined();

    const detailBefore = await api(`/api/public/marketplace/providers/${slug}`);
    expect(detailBefore.status).toBe(200);
    expect(detailBefore.data.portfolio.length).toBe(1);
    expect(detailBefore.data.reviews.length).toBe(0);
    expect(detailBefore.data.provider.phone).toBeUndefined();

    const earlyReview = await api(`/api/marketplace/providers/${providerId}/reviews`, {
      method: 'POST',
      token: marketToken,
      body: JSON.stringify({ bookingId: 1, rating: 5, comment: 'Wonderful service' }),
    });
    expect(earlyReview.status).toBe(403);

    const contact = await api(`/api/marketplace/providers/${providerId}/contact`, {
      method: 'POST',
      token: marketToken,
      body: JSON.stringify({ message: 'Please send your availability for our December wedding.' }),
    });
    expect(contact.status).toBe(201);
    const bookingId = contact.data.booking.id;

    const beforeConfirm = await api('/api/marketplace/bookings', { token: marketToken });
    expect(beforeConfirm.data.bookings[0].contact).toBeNull();
    expect(beforeConfirm.data.bookings[0].canReview).toBe(false);

    const confirm = await api(`/api/marketplace/bookings/${bookingId}`, {
      method: 'POST',
      token: providerToken,
      body: '{}',
    });
    expect(confirm.status).toBe(404);

    const confirmed = await api(`/api/marketplace/bookings/${bookingId}`, {
      method: 'PATCH',
      token: providerToken,
      body: JSON.stringify({ status: 'confirmed' }),
    });
    expect(confirmed.status).toBe(200);
    const completed = await api(`/api/marketplace/bookings/${bookingId}`, {
      method: 'PATCH',
      token: providerToken,
      body: JSON.stringify({ status: 'completed' }),
    });
    expect(completed.status).toBe(200);

    const afterComplete = await api('/api/marketplace/bookings', { token: marketToken });
    expect(afterComplete.data.bookings[0].contact.phone).toBe('+250788999999');
    expect(afterComplete.data.bookings[0].canReview).toBe(true);

    const review = await api(`/api/marketplace/providers/${providerId}/reviews`, {
      method: 'POST',
      token: marketToken,
      body: JSON.stringify({ bookingId, rating: 5, comment: 'Beautiful photographs and calm professionalism.' }),
    });
    expect(review.status).toBe(201);
    expect(review.data.review.isVerifiedCustomer).toBe(true);

    const detailAfter = await api(`/api/public/marketplace/providers/${slug}`);
    expect(detailAfter.data.reviews.length).toBe(1);
    expect(detailAfter.data.reviews[0].rating).toBe(5);
    expect(detailAfter.data.provider.verifiedReviewCount).toBe(1);
    expect(detailAfter.data.reviews[0].email).toBeUndefined();

    const selfReview = await api(`/api/marketplace/providers/${providerId}/reviews`, {
      method: 'POST',
      token: providerToken,
      body: JSON.stringify({ bookingId, rating: 5, comment: 'My own service was excellent.' }),
    });
    expect(selfReview.status).toBe(403);

    const foreignUpdate = await api(`/api/marketplace/providers/${providerId}`, {
      method: 'PUT',
      token: marketToken,
      body: JSON.stringify({ businessName: 'Taken Over Studio' }),
    });
    expect(foreignUpdate.status).toBe(403);
  });

  it('Feature 6: live gallery approvals and gift registry reservations protect guest data', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Gallery',
        lastName: 'Owner',
        email: 'gallery-owner@example.rw',
        phone: '+250788914001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Gallery Owner Events',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token as string;
    const eventDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const eventRes = await api('/api/events', {
      method: 'POST',
      token,
      body: JSON.stringify({
        title: 'Gallery Launch celebration',
        organizerName: 'Gallery Owner Events',
        eventDate,
        startTime: '16:00',
        venueName: 'Kigali Convention Centre',
        privacy: 'public',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;
    const publish = await api(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status: 'published' }),
    });
    expect(publish.status).toBe(200);

    const albumRes = await api(`/api/events/${eventId}/gallery/albums`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        name: 'Arrival moments',
        description: 'Photos from the welcome table.',
        visibility: 'public',
        guestContributionsEnabled: true,
      }),
    });
    expect(albumRes.status).toBe(201);
    const albumId = albumRes.data.album.id;

    const approvedPhoto = await api(`/api/gallery/albums/${albumId}/photos`, {
      method: 'POST',
      token,
      body: JSON.stringify({ imageUrl: '/uploads/organizer-photo.jpg', caption: 'Venue setup' }),
    });
    expect(approvedPhoto.status).toBe(201);
    const pendingPhoto = await api(`/api/gallery/albums/${albumId}/photos`, {
      method: 'POST',
      token,
      body: JSON.stringify({ imageUrl: '/uploads/guest-photo.jpg', status: 'pending' }),
    });
    expect(pendingPhoto.status).toBe(201);

    const publicGalleryBefore = await api(`/api/public/events/${eventId}/gallery`);
    expect(publicGalleryBefore.status).toBe(200);
    expect(publicGalleryBefore.data.photos.length).toBe(1);
    expect(publicGalleryBefore.data.albums[0].guestContributionsEnabled).toBe(true);

    const invalidUpload = await fetch(`${baseUrl}/api/public/events/${eventId}/gallery/contribute`, {
      method: 'POST',
      body: (() => {
        const form = new FormData();
        form.set('albumId', String(albumId));
        form.set('contributorName', 'A Guest');
        form.set('file', new Blob(['not an image'], { type: 'text/plain' }), 'note.txt');
        return form;
      })(),
    });
    expect(invalidUpload.status).toBe(400);

    // A browser can lie about Content-Type; the file header must also be a real image.
    const forgedImage = await fetch(`${baseUrl}/api/public/events/${eventId}/gallery/contribute`, {
      method: 'POST',
      body: (() => {
        const form = new FormData();
        form.set('albumId', String(albumId));
        form.set('contributorName', 'A Guest');
        form.set('file', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
        return form;
      })(),
    });
    expect(forgedImage.status).toBe(400);
    expect((await forgedImage.json()).error).toMatch(/does not match/i);

    const validUpload = await fetch(`${baseUrl}/api/public/events/${eventId}/gallery/contribute`, {
      method: 'POST',
      body: (() => {
        const form = new FormData();
        form.set('albumId', String(albumId));
        form.set('contributorName', 'A Guest');
        form.set('caption', 'A lovely moment');
        const png = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
          'base64',
        );
        form.set('file', new Blob([png], { type: 'image/png' }), 'guest.png');
        return form;
      })(),
    });
    expect(validUpload.status).toBe(201);
    expect((await validUpload.json()).status).toBe('pending');
    expect((await api(`/api/public/events/${eventId}/gallery`)).data.photos.length).toBe(1);

    const approve = await api(`/api/gallery/photos/${pendingPhoto.data.photo.id}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status: 'approved' }),
    });
    expect(approve.status).toBe(200);
    expect((await api(`/api/public/events/${eventId}/gallery`)).data.photos.length).toBe(2);

    const foreignAlbum = await api(`/api/events/${eventId}/gallery/albums`, {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ name: 'Unauthorized album' }),
    });
    expect(foreignAlbum.status).toBe(403);

    const registryRes = await api(`/api/events/${eventId}/gifts`, {
      method: 'POST',
      token,
      body: JSON.stringify({ visibility: 'public', welcomeMessage: 'Thank you for celebrating with us.' }),
    });
    expect(registryRes.status).toBe(201);
    const registryId = registryRes.data.registry.id;

    const giftRes = await api(`/api/gifts/registries/${registryId}/items`, {
      method: 'POST',
      token,
      body: JSON.stringify({ name: 'Kitchen mixer', description: 'A useful gift for the newlyweds.', priceRwf: 120000 }),
    });
    expect(giftRes.status).toBe(201);
    const giftId = giftRes.data.item.id;

    const publicGifts = await api(`/api/public/events/${eventId}/gifts`);
    expect(publicGifts.status).toBe(200);
    expect(publicGifts.data.items.length).toBe(1);
    expect(publicGifts.data.items[0].status).toBe('available');
    expect(JSON.stringify(publicGifts.data)).not.toContain('reserved_by');
    expect(JSON.stringify(publicGifts.data)).not.toContain('@example.rw');

    const reserve = await api(`/api/public/events/${eventId}/gifts/${giftId}/reserve`, {
      method: 'POST',
      body: JSON.stringify({ guestName: 'Diane Uwimana' }),
    });
    expect(reserve.status).toBe(200);
    const duplicateReserve = await api(`/api/public/events/${eventId}/gifts/${giftId}/reserve`, {
      method: 'POST',
      body: JSON.stringify({ guestName: 'Eric Mugisha' }),
    });
    expect(duplicateReserve.status).toBe(409);

    const adminGifts = await api(`/api/events/${eventId}/gifts/admin`, { token });
    expect(adminGifts.data.items[0].status).toBe('reserved');
    expect(adminGifts.data.items[0].reserved_by_name).toBe('Diane Uwimana');
    expect(adminGifts.data.items[0].reserved_by_user_id).toBeNull();

    const privacy = await api(`/api/gifts/registries/${registryId}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ visibility: 'private' }),
    });
    expect(privacy.status).toBe(200);
    const hidden = await api(`/api/public/events/${eventId}/gifts`);
    expect(hidden.data.registry).toBeNull();
    expect(hidden.data.items.length).toBe(0);
  });

  it('Feature 7: digital tickets confirm free entries, verify paid payments and validate attendance', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Ticket',
        lastName: 'Owner',
        email: 'ticket-owner@example.rw',
        phone: '+250788914002',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Ticket Owner Events',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token as string;
    const eventDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const eventRes = await api('/api/events', {
      method: 'POST',
      token,
      body: JSON.stringify({
        title: 'Digital Ticket Summit',
        organizerName: 'Ticket Owner Events',
        eventDate,
        startTime: '17:00',
        venueName: 'Kigali Convention Centre',
        privacy: 'public',
      }),
    });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.data.event.id;
    const publish = await api(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status: 'published' }),
    });
    expect(publish.status).toBe(200);

    const websiteRes = await api(`/api/events/${eventId}/website`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        customTitle: 'Digital Ticket Summit',
        description: 'A celebration with separate public ticket registration.',
        sections: { rsvp: false, tickets: true },
      }),
    });
    expect(websiteRes.status).toBe(200);
    const slug = websiteRes.data.website.slug as string;
    const publishSite = await api(`/api/events/${eventId}/website/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({ published: true }),
    });
    expect(publishSite.status).toBe(200);

    const freeCat = await api(`/api/events/${eventId}/tickets/categories`, {
      method: 'POST',
      token,
      body: JSON.stringify({ name: 'General admission', kind: 'free', capacity: 2 }),
    });
    expect(freeCat.status).toBe(201);
    const freeCategoryId = freeCat.data.category.id;

    const paidCat = await api(`/api/events/${eventId}/tickets/categories`, {
      method: 'POST',
      token,
      body: JSON.stringify({ name: 'VIP pass', kind: 'paid', priceRwf: 25000, capacity: 1 }),
    });
    expect(paidCat.status).toBe(201);
    const paidCategoryId = paidCat.data.category.id;

    const catalogue = await api(`/api/public/events/${eventId}/tickets`);
    expect(catalogue.status).toBe(200);
    expect(catalogue.data.categories.length).toBe(2);
    expect(catalogue.data.categories.find((c: any) => c.kind === 'free').remaining).toBe(2);

    const freeReg = await api(`/api/public/events/${eventId}/tickets/register`, {
      method: 'POST',
      body: JSON.stringify({ categoryId: freeCategoryId, guestName: 'Aline Mukamana', guestEmail: 'aline@example.rw' }),
    });
    expect(freeReg.status).toBe(201);
    expect(freeReg.data.registration.status).toBe('confirmed');
    expect(freeReg.data.registration.referenceCode).toMatch(/^TKT-/);
    expect(freeReg.data.registration.qrDataUrl).toMatch(/^data:image\/png/);
    const freeReference = freeReg.data.registration.referenceCode as string;

    const paidReg = await api(`/api/public/events/${eventId}/tickets/register`, {
      method: 'POST',
      body: JSON.stringify({ categoryId: paidCategoryId, guestName: 'Brian Nzeyimana', guestPhone: '+250788000000' }),
    });
    expect(paidReg.status).toBe(201);
    expect(paidReg.data.registration.status).toBe('pending');
    expect(paidReg.data.registration.qrDataUrl).toBeNull();
    const paidReference = paidReg.data.registration.referenceCode as string;

    const secondPaid = await api(`/api/public/events/${eventId}/tickets/register`, {
      method: 'POST',
      body: JSON.stringify({ categoryId: paidCategoryId, guestName: 'Carine Uwera' }),
    });
    expect(secondPaid.status).toBe(409);

    const pendingLookup = await api(`/api/public/tickets/${paidReference}`);
    expect(pendingLookup.status).toBe(200);
    expect(pendingLookup.data.ticket.status).toBe('pending');
    expect(JSON.stringify(pendingLookup.data)).not.toContain('+250788000000');
    expect(JSON.stringify(pendingLookup.data)).not.toContain('guestEmail');

    const earlyValidation = await api('/api/tickets/validate', {
      method: 'POST',
      token,
      body: JSON.stringify({ eventId, code: paidReference }),
    });
    expect(earlyValidation.status).toBe(409);

    const payload = {
      event: 'payment.confirmed',
      referenceCode: paidReference,
      providerTransactionId: 'TXN-UBU-7788',
      amountRwf: 25000,
    };
    const badWebhook = await api('/api/public/tickets/webhook', {
      method: 'POST',
      headers: { 'x-webhook-signature': 'not-a-real-signature' },
      body: JSON.stringify(payload),
    });
    expect(badWebhook.status).toBe(401);

    const signature = crypto
      .createHmac('sha256', 'vitest_payment_webhook_secret')
      .update(JSON.stringify(payload))
      .digest('hex');
    const webhook = await api('/api/public/tickets/webhook', {
      method: 'POST',
      headers: { 'x-webhook-signature': signature },
      body: JSON.stringify(payload),
    });
    expect(webhook.status).toBe(200);
    expect(webhook.data.status).toBe('confirmed');

    const confirmedLookup = await api(`/api/public/tickets/${paidReference}`);
    expect(confirmedLookup.data.ticket.status).toBe('confirmed');
    expect(confirmedLookup.data.ticket.qrDataUrl).toMatch(/^data:image\/png/);

    const validate = await api('/api/tickets/validate', {
      method: 'POST',
      token,
      body: JSON.stringify({ eventId, code: paidReference }),
    });
    expect(validate.status).toBe(200);
    expect(validate.data.ticket.checkedInAt).toBeTruthy();
    const duplicateValidate = await api('/api/tickets/validate', {
      method: 'POST',
      token,
      body: JSON.stringify({ eventId, code: paidReference }),
    });
    expect(duplicateValidate.status).toBe(409);

    const foreignAdmin = await api(`/api/events/${eventId}/tickets/admin`, { token: orgAToken });
    expect(foreignAdmin.status).toBe(403);
    const admin = await api(`/api/events/${eventId}/tickets/admin`, { token });
    expect(admin.status).toBe(200);
    expect(admin.data.report.registrations).toBe(2);
    expect(admin.data.report.confirmed).toBe(2);
    expect(admin.data.report.checkedIn).toBe(1);
    expect(admin.data.report.confirmedRevenueRwf).toBe(25000);
    expect(admin.data.registrations.find((r: any) => r.referenceCode === paidReference).providerConfirmed).toBe(true);

    const site = await api(`/api/public/event-sites/${encodeURIComponent(slug)}`);
    expect(site.status).toBe(200);
    expect(site.data.tickets.categories.length).toBe(2);

    const hideSection = await api(`/api/events/${eventId}/website`, {
      method: 'PUT',
      token,
      body: JSON.stringify({
        customTitle: 'Digital Ticket Summit',
        description: 'A celebration with separate public ticket registration.',
        sections: { rsvp: false, tickets: false },
      }),
    });
    expect(hideSection.status).toBe(200);
    const hiddenSite = await api(`/api/public/event-sites/${encodeURIComponent(slug)}`);
    expect(hiddenSite.data.tickets).toBeNull();
  });

  it('Security audit: event-scoped access, owner-only billing and private invitation data', async () => {
    const ownerReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Audit',
        lastName: 'Owner',
        email: 'security-owner@example.rw',
        phone: '+250788920001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Security Audit Events',
        acceptTerms: true,
      }),
    });
    expect(ownerReg.status).toBe(201);
    const ownerToken = ownerReg.data.token as string;

    const eventPayload = (title: string) => ({
      title,
      organizerName: 'Security Audit Events',
      eventDate: '2027-12-12',
      startTime: '15:00',
      venueName: 'Kigali Convention Centre',
    });
    const first = await api('/api/events', {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify(eventPayload('Assigned Event')),
    });
    const second = await api('/api/events', {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify(eventPayload('Unassigned Event')),
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const assignedEventId = first.data.event.id;
    const unassignedEventId = second.data.event.id;

    const staffReg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Scan',
        lastName: 'Staff',
        email: 'security-scanner@example.rw',
        phone: '+250788920002',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(staffReg.status).toBe(201);
    const staffToken = staffReg.data.token as string;

    const assignment = await api(`/api/events/${assignedEventId}/team`, {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({ userId: staffReg.data.user.id, role: 'checkin_staff' }),
    });
    expect(assignment.status).toBe(201);

    const staffEvents = await api('/api/events', { token: staffToken });
    expect(staffEvents.status).toBe(200);
    expect(staffEvents.data.events.map((e: any) => e.id)).toEqual([assignedEventId]);

    const staffOverview = await api('/api/analytics/overview', { token: staffToken });
    expect(staffOverview.status).toBe(200);
    expect(staffOverview.data.kpis.totalEvents).toBe(1);
    expect(staffOverview.data.eventComparison.every((e: any) => e.id === assignedEventId)).toBe(true);

    const staffReport = await api('/api/reports/summary', { token: staffToken });
    expect(staffReport.status).toBe(200);
    expect(staffReport.data.events.map((e: any) => e.id)).toEqual([assignedEventId]);

    const ownerOverview = await api('/api/analytics/overview', { token: ownerToken });
    expect(ownerOverview.data.kpis.totalEvents).toBe(2);

    expect((await api(`/api/designer/${assignedEventId}`, { token: staffToken })).status).toBe(403);
    expect((await api(`/api/designer/${assignedEventId}`, { token: ownerToken })).status).toBe(200);
    expect((await api(`/api/events/${assignedEventId}/team`, { token: staffToken })).status).toBe(403);
    expect((await api(`/api/invitations/event/${assignedEventId}`, { token: staffToken })).status).toBe(403);
    expect((await api(`/api/invitations/event/${assignedEventId}/rsvp-dashboard`, { token: staffToken })).status).toBe(403);
    expect((await api(`/api/designer/${unassignedEventId}`, { token: staffToken })).status).toBe(403);

    const addManager = await api('/api/team', {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({
        firstName: 'Billing',
        lastName: 'Manager',
        email: 'security-manager@example.rw',
        phone: '+250788920003',
        roleName: 'event_manager',
        temporaryPassword: 'TempPass123',
      }),
    });
    expect(addManager.status).toBe(201);

    const managerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'security-manager@example.rw', password: 'TempPass123' }),
    });
    expect(managerLogin.status).toBe(200);
    expect(managerLogin.data.user.mustChangePassword).toBe(true);
    const managerToken = managerLogin.data.token as string;

    const boot = await api('/api/public/bootstrap');
    const freePlanId = boot.data.plans.find((p: any) => Number(p.price_rwf) === 0).id;
    const billingBody = JSON.stringify({ planId: freePlanId, provider: 'mtn_momo' });

    const gatedBilling = await api('/api/subscription/request-upgrade', {
      method: 'POST',
      token: managerToken,
      body: billingBody,
    });
    expect(gatedBilling.status).toBe(403);
    expect(gatedBilling.data.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const passwordChanged = await api('/api/auth/change-password', {
      method: 'POST',
      token: managerToken,
      body: JSON.stringify({ currentPassword: 'TempPass123', newPassword: 'NewPass456' }),
    });
    expect(passwordChanged.status).toBe(200);

    const managerRelogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'security-manager@example.rw', password: 'NewPass456' }),
    });
    const nonOwnerBilling = await api('/api/subscription/request-upgrade', {
      method: 'POST',
      token: managerRelogin.data.token,
      body: billingBody,
    });
    expect(nonOwnerBilling.status).toBe(403);
    expect(nonOwnerBilling.data.error).toContain('organization owner');

    const ownerBilling = await api('/api/subscription/request-upgrade', {
      method: 'POST',
      token: ownerToken,
      body: billingBody,
    });
    expect(ownerBilling.status).toBe(200);
  });

  it('Rate-limits repeated 2FA verification attempts', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Code',
        lastName: 'Guard',
        email: 'totp-rate@example.rw',
        phone: '+250788925001',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token as string;

    const setup = await api('/api/auth/2fa/setup', { method: 'POST', token });
    const validCode = generateTotpCode(setup.data.secret);
    const enabled = await api('/api/auth/2fa/enable', {
      method: 'POST',
      token,
      body: JSON.stringify({ code: validCode }),
    });
    expect(enabled.status).toBe(200);

    const login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'totp-rate@example.rw', password: 'Password123' }),
    });
    expect(login.data.twoFactorRequired).toBe(true);
    const wrongCode = validCode === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const failed = await api('/api/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ challengeToken: login.data.challengeToken, code: wrongCode }),
      });
      expect(failed.status).toBe(401);
    }
    const blocked = await api('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: login.data.challengeToken, code: wrongCode }),
    });
    expect(blocked.status).toBe(429);
  });

  it('Hides unconfigured social providers and rate-limits repeated failed sign-ins', async () => {
    const providers = await api('/api/auth/providers');
    expect(providers.status).toBe(200);
    expect(providers.data.google).toBe(false);
    expect(providers.data.microsoft).toBe(false);

    const start = await api('/api/auth/google/start');
    expect(start.status).toBe(404);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const failed = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: 'rate-limit@example.rw', password: 'WrongPassword123' }),
      });
      expect(failed.status).toBe(401);
    }
    const blocked = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'rate-limit@example.rw', password: 'WrongPassword123' }),
    });
    expect(blocked.status).toBe(429);
  });

  it('Module 5: automated reminders use bilingual schedules, idempotent jobs, honest failures and guest opt-out', async () => {
    const guest = await api('/api/guests', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({
        eventId: eventAId,
        firstName: 'Reminder',
        lastName: 'Tester',
        email: 'reminder.tester@example.rw',
        phone: '+250788555999',
        accompanyingGuestsAllowed: 0,
      }),
    });
    expect(guest.status).toBe(201);

    const generated = await api('/api/invitations/generate', {
      method: 'POST',
      token: orgAToken,
      body: JSON.stringify({ eventId: eventAId, guestIds: [guest.data.guest.id] }),
    });
    expect(generated.status).toBe(201);
    expect(generated.data.generatedCount).toBe(1);

    const schedules = await api(`/api/reminders/events/${eventAId}/reminders/schedules`, { token: orgAToken });
    expect(schedules.status).toBe(200);
    expect(schedules.data.schedules.length).toBe(10);
    const guest7 = schedules.data.schedules.find((s: any) => s.code === 'guest_t_minus_7');
    expect(guest7.offsetDays).toBe(-7);
    expect(guest7.subjectRw.length).toBeGreaterThan(0);

    const disabled = await api(`/api/reminders/events/${eventAId}/reminders/schedules/guest_t_minus_7`, {
      method: 'PUT',
      token: orgAToken,
      body: JSON.stringify({ enabled: false }),
    });
    expect(disabled.status).toBe(200);
    const afterDisable = await api(`/api/reminders/events/${eventAId}/reminders/schedules`, { token: orgAToken });
    expect(afterDisable.data.schedules.find((s: any) => s.code === 'guest_t_minus_7').enabled).toBe(false);

    const queuedFirst = await api(`/api/reminders/events/${eventAId}/reminders/queue`, {
      method: 'POST',
      token: orgAToken,
    });
    expect(queuedFirst.status).toBe(200);
    expect(queuedFirst.data.queued).toBeGreaterThan(0);
    const queuedAgain = await api(`/api/reminders/events/${eventAId}/reminders/queue`, {
      method: 'POST',
      token: orgAToken,
    });
    expect(queuedAgain.data.queued).toBe(0);

    const invitations = await api(`/api/invitations/event/${eventAId}`, { token: orgAToken });
    const invite = invitations.data.invitations.find((i: any) => i.guest_id === guest.data.guest.id);
    expect(invite).toBeTruthy();
    const inviteToken = invite.public_token;

    const { processReminderJobs } = await import('../server/src/services/reminderEngine.ts');
    const processed = await processReminderJobs(3);
    expect(processed.processed).toBeGreaterThan(0);
    // Email is intentionally NOT configured in tests: a failure must be
    // recorded as failed, never reported as delivered.
    const jobs = await api(`/api/reminders/events/${eventAId}/reminders/jobs?limit=200`, { token: orgAToken });
    expect(jobs.status).toBe(200);
    expect(jobs.data.jobs.some((j: any) => j.last_error?.includes('not configured'))).toBe(true);
    const summary = await api(`/api/reminders/events/${eventAId}/reminders/summary`, { token: orgAToken });
    expect(summary.status).toBe(200);
    expect(summary.data.attempts).toBeGreaterThan(0);

    const prefsBefore = await api(`/api/reminders/invite/${inviteToken}/reminder-preferences`);
    expect(prefsBefore.status).toBe(200);
    const optOut = await api(`/api/reminders/invite/${inviteToken}/reminder-preferences`, {
      method: 'PUT',
      body: JSON.stringify({ channel: 'email', enabled: false, language: 'rw' }),
    });
    expect(optOut.status).toBe(200);
    const prefsAfter = await api(`/api/reminders/invite/${inviteToken}/reminder-preferences`);
    expect(prefsAfter.data.preferences).toEqual(
      expect.arrayContaining([expect.objectContaining({ channel: 'email', enabled: 0, language: 'rw' })]),
    );
    const afterOptOut = await api(`/api/reminders/events/${eventAId}/reminders/jobs?status=cancelled`, { token: orgAToken });
    expect(afterOptOut.data.jobs.some((j: any) => j.invitation_id === invite.id)).toBe(true);
  });

  it('Module 5: contribution webhooks verify raw signatures, provider allowlist, amounts and idempotent transitions', async () => {
    const { execute, queryOne } = await import('../server/src/database/db.ts');
    const event = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [eventAId]);
    const reference = `WEBHOOK-CONTRIB-${Date.now()}`;
    const paymentInsert = await execute(
      `INSERT INTO payments (organization_id, event_id, purpose, provider, reference, amount, currency, status)
       VALUES (?, ?, 'contribution', 'mtn_momo', ?, 5000, 'RWF', 'pending')`,
      [event!.organization_id, eventAId, reference],
    );
    await execute(
      `INSERT INTO contributions (event_id, payment_id, contributor_name, amount, currency, status)
       VALUES (?, ?, 'Webhook Tester', 5000, 'RWF', 'pending')`,
      [eventAId, paymentInsert.insertId],
    );

    const payload = {
      reference,
      providerTransactionId: 'MTN-TEST-0001',
      status: 'successful',
      amountRwf: 5000,
    };
    const raw = JSON.stringify(payload);
    const sign = (body: string) =>
      crypto.createHmac('sha256', 'vitest_payment_webhook_secret').update(body).digest('hex');

    const badSignature = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: { 'x-webhook-signature': 'deadbeef' },
      body: raw,
    });
    expect(badSignature.status).toBe(401);

    const badProvider = await api('/api/contributions/payments/webhook/unknown_gateway', {
      method: 'POST',
      headers: { 'x-webhook-signature': sign(raw) },
      body: raw,
    });
    expect(badProvider.status).toBe(400);

    const wrongRaw = JSON.stringify({ ...payload, amountRwf: 9999 });
    const wrongAmount = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: { 'x-webhook-signature': sign(wrongRaw) },
      body: wrongRaw,
    });
    expect(wrongAmount.status).toBe(400);

    const accepted = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: { 'x-webhook-signature': sign(raw) },
      body: raw,
    });
    expect(accepted.status).toBe(200);
    expect(accepted.data.ok).toBe(true);

    const duplicate = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: { 'x-webhook-signature': sign(raw) },
      body: raw,
    });
    expect(duplicate.status).toBe(200);
    expect(duplicate.data.duplicate).toBe(true);

    const regressionRaw = JSON.stringify({ ...payload, status: 'failed' });
    const regression = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: { 'x-webhook-signature': sign(regressionRaw) },
      body: regressionRaw,
    });
    expect(regression.status).toBe(409);

    const stale = await api('/api/contributions/payments/webhook/mtn_momo', {
      method: 'POST',
      headers: {
        'x-webhook-signature': sign(raw),
        'x-webhook-timestamp': String(Math.floor(Date.now() / 1000) - 3600),
      },
      body: raw,
    });
    expect(stale.status).toBe(401);

    const payment = await queryOne<any>('SELECT status, provider_transaction_id FROM payments WHERE reference = ?', [reference]);
    expect(payment?.status).toBe('successful');
    expect(payment?.provider_transaction_id).toBe('MTN-TEST-0001');
  });

  it('Feature 8: universal frame engine covers every template category, fits long EN/RW text and personalizes without mutating masters', async () => {
    const bootstrap = await api('/api/public/bootstrap');
    expect(bootstrap.status).toBe(200);
    const templates = bootstrap.data.templates as Array<Record<string, any>>;
    const categories = new Set<string>(templates.map((template) => String(template.category_slug)));
    expect(categories.size).toBeGreaterThanOrEqual(10);

    const requiredBindings = [
      'event.title', 'event.category', 'event.celebrating_names', 'event.host_names',
      'guest.full_name', 'guest.family_name', 'invitation.heading', 'invitation.message',
      'event.date', 'event.start_time', 'event.end_time', 'event.venue', 'event.address',
      'event.programme', 'event.dress_code', 'event.rsvp_deadline', 'event.contact',
      'invitation.qr_code', 'event.logo', 'event.main_photo', 'event.gallery_images',
      'event.support_message', 'event.gift_info', 'event.footer_notes',
    ];
    for (const category of categories) {
      const template = templates.find((item) => item.category_slug === category)!;
      const frames = Array.isArray(template.layout_config?.frames) ? template.layout_config.frames : [];
      expect(frames.length, `frames for ${category}`).toBeGreaterThanOrEqual(requiredBindings.length);
      for (const binding of requiredBindings) {
        expect(frames.some((frame: any) => frame.bindingKey === binding), `${category} has ${binding}`).toBe(true);
      }
      expect(frames.every((frame: any) => typeof frame.id === 'string' && frame.id.length > 0)).toBe(true);
    }

    const master = templates[0].layout_config;
    const masterSnapshot = JSON.stringify(master);
    const longGuestName = 'Marie Uwase Mukamana Niyonsaba Ishimwe';
    const rwMessage = 'Murakoze kwakira ubutumire bwacu. Turabashishikariza kwitabira ibirori by’umuryango wacu i Kigali, tukazabona igihe cyiza cyo kuvugana, gusangira no kwizihiza hamwe n’abakunzi bacu bose.';
    const personalized = personalizeConfig(master, {
      guest: { full_name: longGuestName, family_name: 'Uwase' },
      event: { title: 'Ubutumire bwa Gusaba', date: '2027-09-18' },
      invitation: { message: rwMessage },
    }, 'mobile');
    expect(JSON.stringify(master)).toBe(masterSnapshot);
    expect(personalized.schemaVersion).toBe(3);
    const guestFrame = personalized.frames.find((frame: any) => frame.bindingKey === 'guest.full_name');
    expect(guestFrame.content).toBe(longGuestName);
    expect(personalized.elements.some((element: any) => element.id === guestFrame.id && element.type === 'text')).toBe(true);

    const missing = personalizeConfig(master, { guest: {}, event: {}, invitation: {} });
    expect(resolveTokens('{{guest.full_name}} · {{event.date}}', buildTokenValues({}))).toBe(' · ');
    expect(missing.frames.every((frame: any) => frame.personalized === true)).toBe(true);

    const messageFrame = createFrame('invitation_message', { content: '{{invitation.message}}' });
    const tokens = buildTokenValues({ invitation: { message: `${rwMessage} `.repeat(12) } });
    const fit = fitFrameText(messageFrame, tokens, 'mobile');
    expect(fit.lineCount).toBeGreaterThan(0);
    expect(fit.fontSize).toBeLessThanOrEqual(messageFrame.fontSize);
    expect(fit.overflow).toBe(true);
    const mobileFrame = viewportFrame(messageFrame, 'mobile');
    expect(mobileFrame.width).toBeGreaterThan(messageFrame.width);
    expect(mobileFrame.fontSize).toBeLessThan(messageFrame.fontSize);
    expect(Array.isArray(analyzeFrames([messageFrame], { invitation: { message: `${rwMessage} `.repeat(12) } }, 'mobile'))).toBe(true);

    const firstFrame = createFrame('event_title', { id: 'overlap-a', x: 10, y: 20, width: 60, height: 80, visible: true });
    const secondFrame = createFrame('invitation_message', { id: 'overlap-b', x: 10, y: 20, width: 60, height: 120, visible: true });
    const overlapValues = { invitation: { message: 'Short message' } };
    const overlapBefore = analyzeFrames([firstFrame, secondFrame], overlapValues, 'desktop').filter((warning) => warning.code === 'overlap');
    const arranged = resolveFrameOverlaps([firstFrame, secondFrame]);
    const overlapAfter = analyzeFrames(arranged, overlapValues, 'desktop').filter((warning) => warning.code === 'overlap');
    expect(overlapBefore.length).toBeGreaterThan(0);
    expect(overlapAfter.length).toBeLessThan(overlapBefore.length);
    expect(arranged[0].y).toBe(firstFrame.y);
    expect(arranged[1].y).toBeGreaterThan(firstFrame.y);
    expect(firstFrame.y).toBe(20);
    expect(arranged[1].width).toBe(secondFrame.width);

    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Frame',
        lastName: 'Tester',
        email: 'frame-tester@example.rw',
        phone: '+250788900901',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Frame Engine Test Org',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const frameToken = reg.data.token;

    const ev = await api('/api/events', {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({
        title: 'Frame Engine Wedding',
        organizerName: 'Frame Tester',
        eventDate: '2027-10-10',
        startTime: '14:00',
        venueName: 'Kigali Convention Centre',
        contactName: 'Frame Tester',
        contactPhone: '+250788900901',
        contactEmail: 'frame-tester@example.rw',
        showQrAfterConfirmation: true,
      }),
    });
    expect(ev.status).toBe(201);
    const frameEventId = ev.data.event.id;

    const imported = await api('/api/guests/import/confirm', {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({
        eventId: frameEventId,
        rows: [{ firstName: 'Aline', lastName: 'Uwimana', phone: '+250788900902' }],
      }),
    });
    expect(imported.status).toBe(201);
    const generated = await api('/api/invitations/generate', {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({ eventId: frameEventId }),
    });
    expect(generated.status).toBe(201);
    const invitations = await api(`/api/invitations/event/${frameEventId}`, { token: frameToken });
    const invitation = invitations.data.invitations[0];

    const qrFrame = createFrame('qr_code', { id: 'frame-qr', content: '{{invitation.qr_code}}' });
    const designConfig = withUniversalFrames({
      motif: 'none',
      frameStyle: 'none',
      alignment: 'center',
      headerKicker: 'INVITATION',
      defaultHeadline: 'Frame Engine Wedding',
      defaultSubheadline: '',
      defaultBody: 'Join us.',
      accentShape: 'none',
      elements: framesToElements([qrFrame]),
    }, '');
    const saved = await api(`/api/designer/${frameEventId}`, {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({ templateId: templates[0].id, config: designConfig, schemaVersion: 3 }),
    });
    expect(saved.status).toBe(200);

    await api(`/api/designer/${frameEventId}/personalizations`, {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({
        invitationId: invitation.id,
        guestName: 'Aline Uwimana',
        familyName: 'Uwimana',
        qrVisible: false,
        data: { 'guest.full_name': 'Aline Uwimana' },
      }),
    });

    const hiddenQr = await api(`/api/public/invite/${invitation.public_token}`);
    expect(hiddenQr.status).toBe(200);
    expect(hiddenQr.data.design.elements.find((el: any) => el.frameType === 'qr_code')?.hidden).toBe(true);
    expect(hiddenQr.data.design.frames.find((frame: any) => frame.type === 'qr_code')?.visible).toBe(false);

    const secondPersonalization = await api(`/api/designer/${frameEventId}/personalizations`, {
      method: 'POST',
      token: frameToken,
      body: JSON.stringify({ invitationId: invitation.id, guestName: 'Aline Uwimana', qrVisible: true }),
    });
    expect(secondPersonalization.status).toBe(201);
    const { queryOne } = await import('../server/src/database/db.ts');
    const storedPersonalization = await queryOne<{ qr_visible: number }>(
      'SELECT qr_visible FROM invitation_personalizations WHERE event_id = ? AND invitation_id = ? ORDER BY id DESC LIMIT 1',
      [frameEventId, invitation.id],
    );
    expect(Number(storedPersonalization?.qr_visible)).toBe(1);
    const visibleQr = await api(`/api/public/invite/${invitation.public_token}`);
    expect(visibleQr.status).toBe(200);
    expect(visibleQr.data.design.frames.find((frame: any) => frame.type === 'qr_code')?.visible).toBe(true);
    expect(visibleQr.data.design.elements.find((el: any) => el.frameType === 'qr_code')?.hidden).not.toBe(true);
  });

  it('Phase 2: command center uses real rows, blocks foreign organizations and supports zero-data events', async () => {
    const anonymous = await api(`/api/analytics/events/${eventAId}/command-center`);
    expect(anonymous.status).toBe(401);

    const foreign = await api(`/api/analytics/events/${eventAId}/command-center`, { token: orgBToken });
    expect(foreign.status).toBe(403);

    const invalid = await api('/api/analytics/events/not-a-number/command-center', { token: orgAToken });
    expect(invalid.status).toBe(400);

    const own = await api(`/api/analytics/events/${eventAId}/command-center`, { token: orgAToken });
    expect(own.status).toBe(200);
    expect(own.data.event.id).toBe(eventAId);
    expect(Number(own.data.invitation.totalInvitedGuests)).toBeGreaterThanOrEqual(3);
    expect(Number(own.data.invitation.invitationsGenerated)).toBeGreaterThanOrEqual(3);
    expect(Number(own.data.capacity.max)).toBe(250);
    const vipGroup = own.data.groups.find((group: any) => group.name === 'VIP Guests');
    expect(Number(vipGroup?.count)).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(own.data.programme)).toBe(true);
    expect(Number.isFinite(Number(own.data.tasks.totalTasks))).toBe(true);
    expect(Number.isFinite(Number(own.data.budget.allocated))).toBe(true);
    expect(Number.isFinite(Number(own.data.contributions.verifiedTotal))).toBe(true);
    expect(Array.isArray(own.data.delivery.status)).toBe(true);
    expect(Array.isArray(own.data.team)).toBe(true);
    expect(Array.isArray(own.data.activity)).toBe(true);
    expect(Date.parse(own.data.generatedAt)).toBeGreaterThan(0);

    // A brand-new organization has a FREE plan with a fresh, empty event.
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Command',
        lastName: 'Tester',
        email: 'command-tester@example.rw',
        phone: '+250788900900',
        country: 'Rwanda',
        password: 'Password123',
        preferredLanguage: 'en',
        organizationName: 'Command Test Events',
        acceptTerms: true,
      }),
    });
    expect(reg.status).toBe(201);
    const freshToken = reg.data.token;
    const created = await api('/api/events', {
      method: 'POST',
      token: freshToken,
      body: JSON.stringify({
        title: 'Empty Command Event',
        organizerName: 'Command Tester',
        eventDate: '2028-01-20',
        startTime: '10:00',
        venueName: 'Kigali',
        contactName: 'Command Tester',
        contactPhone: '+250788900900',
        contactEmail: 'command-tester@example.rw',
        privacy: 'invite_only',
        maxCapacity: 100,
      }),
    });
    expect(created.status).toBe(201);
    const zero = await api(`/api/analytics/events/${created.data.event.id}/command-center`, { token: freshToken });
    expect(zero.status).toBe(200);
    expect(Number(zero.data.invitation.totalInvitedGuests)).toBe(0);
    expect(Number(zero.data.invitation.confirmedInvitations)).toBe(0);
    expect(Number(zero.data.capacity.expected)).toBe(0);
    expect(Number(zero.data.capacity.checkedIn)).toBe(0);
    expect(zero.data.groups).toHaveLength(0);
    expect(zero.data.programme).toHaveLength(0);
    expect(Number(zero.data.tasks.totalTasks)).toBe(0);
    expect(Number(zero.data.budget.allocated)).toBe(0);
    expect(Number(zero.data.contributions.contributionCount)).toBe(0);
    expect(zero.data.delivery.status).toHaveLength(0);
    expect(zero.data.team).toHaveLength(0);

    // The new organization still cannot read the first organization's event.
    expect((await api(`/api/analytics/events/${eventAId}/command-center`, { token: freshToken })).status).toBe(403);
  });
});
