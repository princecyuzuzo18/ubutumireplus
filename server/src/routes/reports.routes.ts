import { Router } from 'express';
import { query } from '../database/db.ts';
import { getReadableEventIds, idInClause, requireAuth } from '../middleware/rbac.ts';
import { todayInZone } from '../utils/timezone.ts';

const router = Router();
router.use(requireAuth);

/**
 * Organization-wide reporting data.
 * Every value is derived from the organization's own rows; no display-only or seeded statistics are used.
 */
router.get('/summary', async (req, res) => {
  const orgId = req.authUser?.organizationId ?? undefined;
  const readable = await getReadableEventIds(req.authUser!, orgId);
  if (readable.length === 0) {
    res.json({
      totals: {
        totalEvents: 0,
        publishedEvents: 0,
        draftEvents: 0,
        completedEvents: 0,
        archivedEvents: 0,
        todayEvents: 0,
        totalGuests: 0,
        invitationsGenerated: 0,
        invitationsSent: 0,
        deliveredInvitations: 0,
        invitationsOpened: 0,
        acceptedRsvps: 0,
        declinedRsvps: 0,
        maybeRsvps: 0,
        pendingRsvps: 0,
        expectedAttendance: 0,
        actualAttendance: 0,
        checkedIn: 0,
        checkInPercentage: 0,
      },
      events: [],
    });
    return;
  }
  const scope = idInClause('e.id', readable);

  const rows = await query<any>(
    `SELECT e.id, e.title, e.slug, e.event_date, e.start_time, e.venue_name, e.status,
      (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id) AS guests,
      (SELECT COUNT(*) FROM invitations i WHERE i.event_id = e.id) AS invitationsGenerated,
      (SELECT COUNT(*) FROM invitations i WHERE i.event_id = e.id AND i.sent_at IS NOT NULL) AS invitationsSent,
      (SELECT COUNT(*) FROM invitation_deliveries idel
        INNER JOIN invitations i ON i.id = idel.invitation_id
        WHERE i.event_id = e.id AND idel.status = 'delivered') AS deliveredInvitations,
      (SELECT COUNT(*) FROM invitations i WHERE i.event_id = e.id AND i.opened_at IS NOT NULL) AS invitationsOpened,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'accepted') AS acceptedRsvps,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'declined') AS declinedRsvps,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'maybe') AS maybeRsvps,
      (SELECT COUNT(*) FROM invitations i LEFT JOIN rsvps r ON r.invitation_id = i.id
        WHERE i.event_id = e.id AND r.id IS NULL) AS pendingRsvps,
      (SELECT COALESCE(SUM(r.attendee_count), 0) FROM rsvps r
        WHERE r.event_id = e.id AND r.response = 'accepted') AS expectedAttendance,
      (SELECT COALESCE(SUM(latest_count), 0) FROM (
        SELECT MAX(ci.attendees_checked_in) AS latest_count
        FROM check_ins ci WHERE ci.event_id = e.id GROUP BY ci.guest_id
      ) attendance) AS actualAttendance,
      (SELECT COUNT(DISTINCT ci.guest_id) FROM check_ins ci WHERE ci.event_id = e.id) AS checkedIn
     FROM events e
     WHERE ${scope.sql}
     ORDER BY e.event_date DESC, e.id DESC`,
    scope.params,
  );

  const addPct = (row: any) => {
    const expected = Number(row.expectedAttendance || 0);
    const actual = Number(row.actualAttendance || 0);
    return {
      ...row,
      checkInPercentage: expected > 0 ? Math.min(100, Math.round((actual / expected) * 100)) : 0,
    };
  };

  const events = rows.map(addPct);
  const today = todayInZone();
  const total = (key: string) => events.reduce((sum, row) => sum + Number(row[key] || 0), 0);
  const totals = {
    totalEvents: events.length,
    publishedEvents: events.filter((e) => e.status === 'published').length,
    draftEvents: events.filter((e) => e.status === 'draft').length,
    completedEvents: events.filter((e) => e.status === 'completed').length,
    archivedEvents: events.filter((e) => e.status === 'archived').length,
    todayEvents: events.filter((e) => e.status === 'published' && e.event_date === today).length,
    totalGuests: total('guests'),
    invitationsGenerated: total('invitationsGenerated'),
    invitationsSent: total('invitationsSent'),
    deliveredInvitations: total('deliveredInvitations'),
    invitationsOpened: total('invitationsOpened'),
    acceptedRsvps: total('acceptedRsvps'),
    declinedRsvps: total('declinedRsvps'),
    maybeRsvps: total('maybeRsvps'),
    pendingRsvps: total('pendingRsvps'),
    expectedAttendance: total('expectedAttendance'),
    actualAttendance: total('actualAttendance'),
    checkedIn: total('checkedIn'),
  };

  const expected = totals.expectedAttendance;
  const actual = totals.actualAttendance;
  res.json({
    totals: {
      ...totals,
      checkInPercentage: expected > 0 ? Math.min(100, Math.round((actual / expected) * 100)) : 0,
    },
    events,
  });
});

export default router;
