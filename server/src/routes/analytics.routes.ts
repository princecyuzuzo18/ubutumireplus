import { Router } from 'express';
import { query, queryOne } from '../database/db.ts';
import {
  assertEventPermission,
  getReadableEventIds,
  hasOrgWideAccess,
  idInClause,
  requireAuth,
} from '../middleware/rbac.ts';
import { todayInZone } from '../utils/timezone.ts';

const router = Router();
router.use(requireAuth);

function emptyOverview() {
  return {
    kpis: {
      totalEvents: 0,
      activeEvents: 0,
      draftEvents: 0,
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
      checkInPercentage: 0,
      checkedIn: 0,
    },
    rsvpDistribution: [],
    upcomingEvents: [],
    recentActivities: [],
    eventComparison: [],
  };
}

router.get('/overview', async (req, res) => {
  const orgId = req.authUser?.organizationId ?? undefined;

  // Organizers see the whole organization. Assigned staff only see their events.
  const readable = await getReadableEventIds(req.authUser!, orgId);
  if (readable.length === 0) {
    res.json(emptyOverview());
    return;
  }
  const scope = idInClause('e.id', readable);
  const p = () => [...scope.params];
  const today = todayInZone();

  const kpis = await queryOne<any>(
    `SELECT
      (SELECT COUNT(*) FROM events e WHERE ${scope.sql} AND e.status != 'archived') AS totalEvents,
      (SELECT COUNT(*) FROM events e WHERE ${scope.sql} AND e.status = 'published') AS activeEvents,
      (SELECT COUNT(*) FROM events e WHERE ${scope.sql} AND e.status = 'draft') AS draftEvents,
      (SELECT COUNT(*) FROM events e WHERE ${scope.sql} AND e.status = 'published' AND e.event_date = ?) AS todayEvents,
      (SELECT COUNT(*) FROM guests g INNER JOIN events e ON e.id = g.event_id WHERE ${scope.sql}) AS totalGuests,
      (SELECT COUNT(*) FROM invitations i INNER JOIN events e ON e.id = i.event_id WHERE ${scope.sql}) AS invitationsGenerated,
      (SELECT COUNT(*) FROM invitations i INNER JOIN events e ON e.id = i.event_id WHERE ${scope.sql} AND i.sent_at IS NOT NULL) AS invitationsSent,
      (SELECT COUNT(*) FROM invitation_deliveries idel INNER JOIN invitations i ON i.id = idel.invitation_id INNER JOIN events e ON e.id = i.event_id WHERE ${scope.sql} AND idel.status = 'delivered') AS deliveredInvitations,
      (SELECT COUNT(*) FROM invitations i INNER JOIN events e ON e.id = i.event_id WHERE ${scope.sql} AND i.opened_at IS NOT NULL) AS invitationsOpened,
      (SELECT COUNT(*) FROM rsvps r INNER JOIN events e ON e.id = r.event_id WHERE ${scope.sql} AND r.response = 'accepted') AS acceptedRsvps,
      (SELECT COUNT(*) FROM rsvps r INNER JOIN events e ON e.id = r.event_id WHERE ${scope.sql} AND r.response = 'declined') AS declinedRsvps,
      (SELECT COUNT(*) FROM rsvps r INNER JOIN events e ON e.id = r.event_id WHERE ${scope.sql} AND r.response = 'maybe') AS maybeRsvps,
      (SELECT COUNT(*) FROM invitations i INNER JOIN events e ON e.id = i.event_id LEFT JOIN rsvps r ON r.invitation_id = i.id WHERE ${scope.sql} AND r.id IS NULL) AS pendingRsvps,
      (SELECT COALESCE(SUM(r.attendee_count), 0) FROM rsvps r INNER JOIN events e ON e.id = r.event_id WHERE ${scope.sql} AND r.response = 'accepted') AS expectedAttendance,
      (SELECT COALESCE(SUM(latest_count), 0) FROM (
        SELECT MAX(ci.attendees_checked_in) AS latest_count
        FROM check_ins ci INNER JOIN events e ON e.id = ci.event_id
        WHERE ${scope.sql}
        GROUP BY ci.guest_id
      ) attendance) AS actualAttendance,
      (SELECT COUNT(DISTINCT ci.guest_id) FROM check_ins ci INNER JOIN events e ON e.id = ci.event_id WHERE ${scope.sql}) AS checkedIn`,
    [
      ...p(), ...p(), ...p(), ...p(), today,
      ...p(), ...p(), ...p(), ...p(), ...p(),
      ...p(), ...p(), ...p(), ...p(), ...p(),
      ...p(), ...p(),
    ],
  );
  const upcomingEvents = await query(
    `SELECT e.id, e.title, e.event_date, e.start_time, e.venue_name, e.status,
      (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id) AS guest_count,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'accepted') AS accepted_count
     FROM events e
     WHERE ${scope.sql} AND e.status != 'archived' AND e.event_date >= ?
     ORDER BY e.event_date ASC LIMIT 5`,
    [...p(), today],
  );

  const activityParams: unknown[] = orgId ? [orgId] : [];
  let activityWhere = orgId ? 'al.organization_id = ?' : '1=1';
  if (!hasOrgWideAccess(req.authUser!, orgId)) {
    // Staff activity feeds only include event-level logs for their assignments.
    activityWhere += ` AND al.entity_type = 'event' AND ${idInClause('al.entity_id', readable).sql}`;
    activityParams.push(...readable);
  }
  const recentActivities = await query(
    `SELECT id, action, entity_type, entity_id, details_json, created_at
     FROM activity_logs al WHERE ${activityWhere} ORDER BY id DESC LIMIT 12`,
    activityParams,
  );

  const eventComparison = await query(
    `SELECT e.id, e.title,
      (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id) AS guests,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'accepted') AS accepted,
      (SELECT COUNT(DISTINCT ci.guest_id) FROM check_ins ci WHERE ci.event_id = e.id) AS checkedIn
     FROM events e WHERE ${scope.sql} AND e.status != 'archived'
     ORDER BY e.event_date DESC LIMIT 6`,
    p(),
  );

  const expectedAttendance = Number(kpis?.expectedAttendance || 0);
  const actualAttendance = Number(kpis?.actualAttendance || 0);
  const checkInPercentage =
    expectedAttendance > 0 ? Math.min(100, Math.round((actualAttendance / expectedAttendance) * 100)) : 0;

  res.json({
    kpis: { ...(kpis || {}), checkInPercentage },
    rsvpDistribution: [
      { name: 'Accepted', value: Number(kpis?.acceptedRsvps || 0), color: '#16A34A' },
      { name: 'Declined', value: Number(kpis?.declinedRsvps || 0), color: '#DC2626' },
      { name: 'Maybe', value: Number(kpis?.maybeRsvps || 0), color: '#D4AF37' },
      { name: 'Pending', value: Number(kpis?.pendingRsvps || 0), color: '#94A3B8' },
    ],
    upcomingEvents,
    recentActivities,
    eventComparison,
  });
});

/**
 * Single-event command center. Every figure is computed from this event's own
 * rows and is scoped by the same per-event authorization used elsewhere.
 */
router.get('/events/:eventId/command-center', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    res.status(400).json({ error: 'Invalid event identifier.' });
    return;
  }
  if (!(await assertEventPermission(req, res, eventId, 'analytics.view'))) return;

  const event = await queryOne<any>(
    `SELECT id, title, slug, status, privacy, event_date, start_time, end_time, timezone,
       venue_name, full_address, organizer_name, rsvp_deadline, max_capacity,
       contributions_enabled, contribution_target_rwf
     FROM events WHERE id = ?`,
    [eventId],
  );
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const today = todayInZone();

  const invitationMetrics = await queryOne<any>(
    `SELECT
       (SELECT COUNT(*) FROM guests WHERE event_id = ?) AS totalInvitedGuests,
       (SELECT COUNT(*) FROM invitations WHERE event_id = ?) AS invitationsGenerated,
       (SELECT COUNT(*) FROM invitations WHERE event_id = ? AND sent_at IS NOT NULL) AS invitationsSent,
       (SELECT COUNT(*) FROM invitation_deliveries d
          INNER JOIN invitations i ON i.id = d.invitation_id
         WHERE i.event_id = ? AND d.status = 'delivered') AS deliveredInvitations,
       (SELECT COUNT(*) FROM invitations WHERE event_id = ? AND opened_at IS NOT NULL) AS openedInvitations,
       (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'accepted') AS confirmedInvitations,
       (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'declined') AS declinedInvitations,
       (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'maybe') AS maybeInvitations,
       (SELECT COUNT(*) FROM invitations i
          LEFT JOIN rsvps r ON r.invitation_id = i.id
         WHERE i.event_id = ? AND r.id IS NULL) AS pendingResponses,
       (SELECT COALESCE(SUM(attendee_count), 0) FROM rsvps
          WHERE event_id = ? AND response = 'accepted') AS expectedAttendees,
       (SELECT COUNT(DISTINCT guest_id) FROM check_ins WHERE event_id = ?) AS checkedInGuests,
       (SELECT COALESCE(SUM(latest_count), 0) FROM (
          SELECT MAX(attendees_checked_in) AS latest_count
          FROM check_ins WHERE event_id = ? GROUP BY guest_id
        ) attendance) AS checkedInAttendees`,
    [eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId],
  );

  const [groups, programme, taskSummary, deadlines, budget, budgetCurrencies, contributions, contributionCurrencies, deliveryStatus, recentDeliveries, team, activity, notifications] =
    await Promise.all([
      query<any>(
        `SELECT COALESCE(gg.name, 'Unassigned') AS name, COUNT(g.id) AS count
           FROM guests g LEFT JOIN guest_groups gg ON gg.id = g.group_id
          WHERE g.event_id = ?
          GROUP BY COALESCE(gg.name, 'Unassigned')
          ORDER BY count DESC, name ASC`,
        [eventId],
      ),
      query<any>(
        `SELECT id, title, start_time, end_time, location
           FROM event_schedules WHERE event_id = ?
          ORDER BY start_time ASC, id ASC LIMIT 8`,
        [eventId],
      ),
      queryOne<any>(
        `SELECT COUNT(*) AS totalTasks,
           COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS completedTasks,
           COALESCE(SUM(CASE WHEN due_date < ? AND status <> 'done' THEN 1 ELSE 0 END), 0) AS overdueTasks
          FROM event_tasks WHERE event_id = ?`,
        [today, eventId],
      ),
      query<any>(
        `SELECT id, title, due_date, status, priority
           FROM event_tasks
          WHERE event_id = ? AND due_date IS NOT NULL AND status <> 'done' AND due_date >= ?
          ORDER BY due_date ASC, id ASC LIMIT 5`,
        [eventId, today],
      ),
      queryOne<any>(
        `SELECT
           COALESCE((SELECT SUM(allocated_amount) FROM event_budget_categories WHERE event_id = ?), 0) AS allocated,
           COALESCE((SELECT SUM(amount) FROM event_expenses WHERE event_id = ?), 0) AS spent`,
        [eventId, eventId],
      ),
      query<{ currency: string }>(
        `SELECT currency FROM event_budget_categories WHERE event_id = ?
          UNION
         SELECT currency FROM event_expenses WHERE event_id = ?`,
        [eventId, eventId],
      ),
      queryOne<any>(
        `SELECT COUNT(*) AS contributionCount,
           COALESCE(SUM(CASE WHEN status = 'successful' THEN amount ELSE 0 END), 0) AS verifiedTotal,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingTotal
          FROM contributions WHERE event_id = ?`,
        [eventId],
      ),
      query<{ currency: string }>('SELECT DISTINCT currency FROM contributions WHERE event_id = ?', [eventId]),
      query<any>(
        `SELECT d.status, COUNT(*) AS count
           FROM invitation_deliveries d
           INNER JOIN invitations i ON i.id = d.invitation_id
          WHERE i.event_id = ?
          GROUP BY d.status ORDER BY count DESC`,
        [eventId],
      ),
      query<any>(
        `SELECT d.channel, d.status, d.created_at, g.first_name, g.last_name
           FROM invitation_deliveries d
           INNER JOIN invitations i ON i.id = d.invitation_id
           INNER JOIN guests g ON g.id = i.guest_id
          WHERE i.event_id = ?
          ORDER BY d.id DESC LIMIT 5`,
        [eventId],
      ),
      query<any>(
        `SELECT etm.id, etm.role, etm.status, etm.invited_email,
           u.first_name, u.last_name
          FROM event_team_members etm
          LEFT JOIN users u ON u.id = etm.user_id
         WHERE etm.event_id = ?
         ORDER BY etm.id ASC LIMIT 8`,
        [eventId],
      ),
      query<any>(
        `SELECT id, action, entity_type, entity_id, details_json, created_at
           FROM activity_logs
          WHERE organization_id = ?
            AND ( (entity_type = 'event' AND entity_id = ?)
                  OR details_json LIKE ? )
          ORDER BY id DESC LIMIT 8`,
        [event.organization_id, String(eventId), `%\"eventId\":${eventId}%`],
      ),
      query<any>(
        `SELECT id, type, title, message, link_url, is_read, created_at
           FROM notifications
          WHERE user_id = ?
            AND (link_url LIKE ? OR link_url LIKE ?)
          ORDER BY id DESC LIMIT 5`,
        [req.authUser!.id, `%eventId=${eventId}%`, `%/events/${eventId}%`],
      ),
    ]);

  res.json({
    event: {
      ...event,
      countdownTarget: `${event.event_date}T${event.start_time || '00:00'}`,
      contributionTarget: Number(event.contribution_target_rwf || 0),
    },
    invitation: invitationMetrics || {},
    capacity: {
      max: Number(event.max_capacity || 0),
      expected: Number(invitationMetrics?.expectedAttendees || 0),
      checkedIn: Number(invitationMetrics?.checkedInAttendees || 0),
    },
    groups,
    programme,
    tasks: taskSummary || { totalTasks: 0, completedTasks: 0, overdueTasks: 0 },
    deadlines,
    budget: {
      allocated: Number(budget?.allocated || 0),
      spent: Number(budget?.spent || 0),
      remaining: Number(budget?.allocated || 0) - Number(budget?.spent || 0),
      currencies: budgetCurrencies.map((row) => row.currency).filter(Boolean),
    },
    contributions: {
      ...(contributions || { contributionCount: 0, verifiedTotal: 0, pendingTotal: 0 }),
      currencies: contributionCurrencies.map((row) => row.currency).filter(Boolean),
    },
    delivery: { status: deliveryStatus, recent: recentDeliveries },
    team,
    activity,
    notifications,
    generatedAt: new Date().toISOString(),
  });
});

router.get('/events/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'analytics.view'))) return;

  const metrics = await queryOne<any>(
    `SELECT
      (SELECT COUNT(*) FROM guests WHERE event_id = ?) AS totalGuests,
      (SELECT COUNT(*) FROM invitations WHERE event_id = ?) AS invitationsGenerated,
      (SELECT COUNT(*) FROM invitations WHERE event_id = ? AND sent_at IS NOT NULL) AS invitationsSent,
      (SELECT COUNT(*) FROM invitation_deliveries idel INNER JOIN invitations i ON i.id = idel.invitation_id WHERE i.event_id = ? AND idel.status = 'delivered') AS deliveryConfirmations,
      (SELECT COUNT(*) FROM invitations WHERE event_id = ? AND opened_at IS NOT NULL) AS opened,
      (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'accepted') AS accepted,
      (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'declined') AS declined,
      (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'maybe') AS maybe,
      (SELECT COUNT(DISTINCT guest_id) FROM check_ins WHERE event_id = ?) AS checkedIn`,
    [eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId, eventId],
  );

  const pending = Math.max(
    0,
    Number(metrics?.totalGuests || 0) -
      Number(metrics?.accepted || 0) -
      Number(metrics?.declined || 0) -
      Number(metrics?.maybe || 0),
  );

  const groupDistribution = await query(
    `SELECT COALESCE(gg.name, 'Unassigned') AS name, COUNT(g.id) AS count
     FROM guests g
     LEFT JOIN guest_groups gg ON gg.id = g.group_id
     WHERE g.event_id = ?
     GROUP BY COALESCE(gg.name, 'Unassigned')`,
    [eventId],
  );

  const activityTimeline = await query(
    `SELECT DATE(responded_at) AS date, COUNT(*) AS rsvps
     FROM rsvps WHERE event_id = ?
     GROUP BY DATE(responded_at)
     ORDER BY DATE(responded_at) ASC`,
    [eventId],
  );

  const attendancePct =
    Number(metrics?.accepted || 0) > 0
      ? Math.round((Number(metrics?.checkedIn || 0) / Number(metrics?.accepted || 1)) * 100)
      : 0;

  res.json({
    metrics: { ...metrics, pending, attendancePercentage: attendancePct },
    groupDistribution,
    activityTimeline,
  });
});

export default router;
