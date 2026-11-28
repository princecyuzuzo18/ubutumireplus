import { execute } from '../database/db.ts';

export async function logActivity(params: {
  userId?: number | null;
  organizationId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await execute(
      `INSERT INTO activity_logs (user_id, organization_id, action, entity_type, entity_id, details_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId ?? null,
        params.organizationId ?? null,
        params.action,
        params.entityType,
        params.entityId != null ? String(params.entityId) : null,
        params.details ? JSON.stringify(params.details) : null,
        params.ipAddress ?? null,
      ],
    );
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

export async function createNotification(params: {
  userId: number;
  organizationId?: number | null;
  type?: string;
  title: string;
  message: string;
  linkUrl?: string | null;
}): Promise<number | null> {
  try {
    const result = await execute(
      `INSERT INTO notifications (user_id, organization_id, type, title, message, link_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.userId,
        params.organizationId ?? null,
        params.type ?? 'info',
        params.title,
        params.message,
        params.linkUrl ?? null,
      ],
    );
    return result.insertId ?? null;
  } catch (err) {
    console.error('Failed to create notification:', err);
    return null;
  }
}
