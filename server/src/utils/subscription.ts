import { queryOne } from '../database/db.ts';

function utcStamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function comparableDate(value: unknown): string {
  return String(value ?? '').replace('T', ' ').slice(0, 19);
}

/** A subscription is active only while its recorded expiry is in the future. */
export function subscriptionIsActive(subscription: any): boolean {
  if (!subscription || subscription.status !== 'active') return false;
  const expiresAt = comparableDate(subscription.expires_at);
  return !expiresAt || expiresAt > utcStamp();
}

export async function latestSubscription<T = any>(organizationId: number): Promise<T | null> {
  return queryOne<T>(
    `SELECT s.*, sp.code, sp.name_en, sp.name_rw, sp.price_rwf, sp.event_limit, sp.invitation_limit,
            sp.storage_limit_mb, sp.team_member_limit, sp.features_json
       FROM subscriptions s
       INNER JOIN subscription_plans sp ON sp.id = s.plan_id
      WHERE s.organization_id = ?
      ORDER BY s.id DESC LIMIT 1`,
    [organizationId],
  );
}

/** Returns the newest plan the organization may actually use today. */
export async function activeSubscription<T = any>(organizationId: number): Promise<T | null> {
  const subscription = await latestSubscription<T>(organizationId);
  return subscriptionIsActive(subscription) ? subscription : null;
}
