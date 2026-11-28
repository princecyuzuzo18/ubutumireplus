import type { NextFunction, Request, Response } from 'express';
import { query, queryOne } from '../database/db.ts';
import type { AuthUser } from './auth.ts';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const hasRole = req.authUser.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.authUser.roles.includes('super_admin')) {
      next();
      return;
    }
    const hasPerm = requiredPermissions.every((p) => req.authUser!.permissions.includes(p));
    if (!hasPerm) {
      res.status(403).json({ error: 'Permission denied' });
      return;
    }
    next();
  };
}

export const EVENT_TEAM_ROLES = [
  'event_manager',
  'photographer',
  'guest_manager',
  'decoration_coordinator',
  'finance_manager',
  'checkin_staff',
] as const;

export const EVENT_TEAM_ROLE_LABELS: Record<string, string> = {
  event_manager: 'Event Manager',
  photographer: 'Photographer',
  guest_manager: 'Guest Manager',
  decoration_coordinator: 'Decoration Coordinator',
  finance_manager: 'Finance Manager',
  checkin_staff: 'Check-in Staff',
};

export const EVENT_TEAM_ROLE_PERMISSIONS: Record<string, string[]> = {
  event_manager: [
    'events.edit',
    'designer.edit',
    'guests.manage',
    'invitations.send',
    'checkin.scan',
    'analytics.view',
    'team.manage',
    'websites.manage',
    'planning.manage',
    'gallery.manage',
    'gifts.manage',
    'tickets.manage',
    'rsvps.manage',
  ],
  photographer: ['gallery.manage', 'websites.manage'],
  guest_manager: ['rsvps.manage', 'gifts.manage', 'checkin.scan', 'tickets.validate'],
  decoration_coordinator: ['planning.manage', 'gallery.manage', 'websites.manage'],
  finance_manager: ['expenses.manage', 'tickets.manage', 'analytics.view'],
  checkin_staff: ['checkin.scan', 'tickets.validate'],
};

/**
 * Fine-grained event access. Organization owners/organizers may do everything.
 * Team members are checked against their per-event assignment (not just their
 * global account role), so removing an assignment immediately removes access.
 */
export async function userHasEventPermission(
  user: AuthUser,
  eventId: number,
  permission?: string,
): Promise<boolean> {
  const event = await queryOne<{ id: number; organization_id: number }>(
    'SELECT id, organization_id FROM events WHERE id = ?',
    [eventId],
  );
  if (!event) return false;
  if (user.roles.includes('super_admin')) return true;
  if (user.organizationId === event.organization_id && user.roles.includes('organizer')) return true;

  try {
    const assignment = await queryOne<{ role: string }>(
      `SELECT role FROM event_team_members
       WHERE event_id = ? AND user_id = ? AND status = 'active'`,
      [eventId, user.id],
    );
    return Boolean(assignment && (!permission || EVENT_TEAM_ROLE_PERMISSIONS[assignment.role]?.includes(permission)));
  } catch {
    // A database error must never turn into access. Event access is denied by default.
    return false;
  }
}

export async function assertEventPermission(
  req: Request,
  res: Response,
  eventId: number,
  permission?: string,
): Promise<boolean> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return false;
  }
  const exists = await queryOne<{ id: number }>('SELECT id FROM events WHERE id = ?', [eventId]);
  if (!exists) {
    res.status(404).json({ error: 'Event not found' });
    return false;
  }
  if (!(await userHasEventPermission(req.authUser, eventId, permission))) {
    res.status(403).json({ error: 'You do not have permission to manage this event.' });
    return false;
  }
  return true;
}

/** Managers may see every event in their organization; staff see only their assignments. */
export function hasOrgWideAccess(user: AuthUser, organizationId?: number | null): boolean {
  return (
    user.roles.includes('super_admin') ||
    Boolean(organizationId && user.organizationId === organizationId && user.roles.includes('organizer'))
  );
}

/**
 * Event IDs a user is allowed to read in organization-wide dashboards.
 * Assigned event staff may not have an organization membership, so assignments
 * are also checked without requiring one. Returns an empty list when there is
 * no assignment, so reports stay honest.
 */
export async function getReadableEventIds(user: AuthUser, organizationId?: number | null): Promise<number[]> {
  if (user.roles.includes('super_admin')) {
    const rows = await query<{ id: number }>('SELECT id FROM events');
    return rows.map((row) => Number(row.id));
  }

  const readable = new Set<number>();
  if (organizationId && user.organizationId === organizationId && user.roles.includes('organizer')) {
    const rows = await query<{ id: number }>('SELECT id FROM events WHERE organization_id = ?', [organizationId]);
    rows.forEach((row) => readable.add(Number(row.id)));
  }

  // Assignments are checked separately: a user may own one organization and
  // still be invited to help with an event in another one.
  try {
    const rows = await query<{ id: number }>(
      `SELECT DISTINCT e.id
       FROM event_team_members m
       INNER JOIN events e ON e.id = m.event_id
       WHERE m.user_id = ? AND m.status = 'active'`,
      [user.id],
    );
    rows.forEach((row) => readable.add(Number(row.id)));
  } catch {
    // Keep only the organization-scoped IDs if the assignment lookup fails.
  }
  return [...readable];
}

/** Builds a safe IN clause from server-derived IDs (never from user input). */
export function idInClause(column: string, ids: number[]): { sql: string; params: number[] } {
  if (ids.length === 0) return { sql: '1=0', params: [] };
  return { sql: `${column} IN (${ids.map(() => '?').join(',')})`, params: [...ids] };
}
