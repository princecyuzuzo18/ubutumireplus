import { queryOne } from '../database/db.ts';

/** Raised inside a write transaction when accepting would overbook the event. */
export class EventCapacityError extends Error {
  status = 409;
}

/**
 * Shared event-wide capacity check for all RSVP write paths.
 * `maxCapacity <= 0` means the organizer did not set a limit (unlimited).
 * A caller may exclude its own invitation when updating an existing RSVP so
 * the same people are not counted twice.
 */
export async function assertEventRsvpCapacity(options: {
  eventId: number;
  additionalAttendees: number;
  maxCapacity: number;
  excludeInvitationId?: number | null;
}): Promise<void> {
  const { eventId, additionalAttendees, maxCapacity, excludeInvitationId } = options;
  const limit = Number(maxCapacity || 0);
  if (additionalAttendees <= 0 || !Number.isFinite(limit) || limit <= 0) return;

  const excluded = Number(excludeInvitationId || 0);
  const capacity = await queryOne<{ used: number }>(
    `SELECT
       (SELECT COALESCE(SUM(attendee_count), 0) FROM rsvps
        WHERE event_id = ? AND response = 'accepted' ${excluded ? 'AND invitation_id <> ?' : ''}) +
       (SELECT COALESCE(SUM(attendee_count), 0) FROM event_website_rsvps
        WHERE event_id = ? AND response = 'confirmed') AS used`,
    excluded
      ? [eventId, excluded, eventId]
      : [eventId, eventId],
  );

  if (Number(capacity?.used || 0) + additionalAttendees > limit) {
    throw new EventCapacityError('This event has reached its attendance capacity.');
  }
}
