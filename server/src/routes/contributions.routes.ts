import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';
import { queueOrganizerAlert } from '../services/reminderEngine.ts';

const router = Router();

/** Only providers this platform actually integrates with may call the webhook. */
const ALLOWED_WEBHOOK_PROVIDERS = new Set(['mtn_momo', 'airtel_money', 'card_gateway']);
/** A payment may move forward, but never silently regress from a terminal state. */
const TERMINAL_STATUSES = new Set(['successful', 'failed', 'cancelled', 'refunded']);

function signatureIsValid(rawBody: Buffer | undefined, signatureHeader: string): boolean {
  if (!env.paymentWebhookSecret || !signatureHeader) return false;
  const hex = signatureHeader.startsWith('sha256=') ? signatureHeader.slice(7) : signatureHeader;
  if (!/^[a-fA-F0-9]{64}$/.test(hex)) return false;
  const expected = crypto.createHmac('sha256', env.paymentWebhookSecret).update(rawBody || Buffer.from('')).digest();
  const provided = Buffer.from(hex, 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function timestampIsFresh(header: string | undefined): boolean {
  if (!header) return true; // Older providers may not send a timestamp.
  const raw = Number(header);
  if (!Number.isFinite(raw)) return false;
  const millis = raw < 10_000_000_000 ? raw * 1000 : raw;
  return Math.abs(Date.now() - millis) <= 5 * 60 * 1000;
}

/**
 * Verified provider callback. Signature is computed over the EXACT request
 * bytes (not a re-serialised object), compared in constant time, bounded by a
 * freshness window, provider-allowlisted, amount-checked and idempotent.
 */
router.post('/payments/webhook/:provider', async (req, res) => {
  const provider = String(req.params.provider || '');
  if (!env.paymentWebhookSecret) {
    return res.status(503).json({
      error: 'Payment webhook secret is not configured. Set PAYMENT_WEBHOOK_SECRET to verify live provider callbacks.',
    });
  }
  if (!ALLOWED_WEBHOOK_PROVIDERS.has(provider)) {
    return res.status(400).json({ error: 'Unsupported payment provider.' });
  }
  const signature = String(req.headers['x-webhook-signature'] || '');
  const timestamp = String(req.headers['x-webhook-timestamp'] || '');
  if (!signatureIsValid((req as any).rawBody as Buffer | undefined, signature)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }
  if (!timestampIsFresh(timestamp || undefined)) {
    return res.status(401).json({ error: 'Stale webhook timestamp.' });
  }

  const schema = z.object({
    reference: z.string().min(4),
    providerTransactionId: z.string().min(2),
    status: z.enum(['pending', 'successful', 'failed', 'cancelled', 'refunded']),
    amountRwf: z.number().int().nonnegative().optional(),
    nonce: z.string().max(128).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid webhook payload.' });
  }
  const { reference, providerTransactionId, status: incomingStatus, amountRwf } = parsed.data;

  const outcome = await withTransaction(async () => {
    const payment = await queryOne<any>('SELECT * FROM payments WHERE reference = ? AND provider = ?', [
      reference,
      provider,
    ]);
    if (!payment) return { kind: 'not_found' as const };
    if (typeof amountRwf === 'number' && Number(amountRwf) !== Number(payment.amount)) {
      return { kind: 'amount_mismatch' as const };
    }
    if (
      payment.status === incomingStatus &&
      payment.provider_transaction_id === providerTransactionId &&
      payment.verified_at
    ) {
      return { kind: 'duplicate' as const, payment };
    }
    if (
      TERMINAL_STATUSES.has(String(payment.status)) &&
      String(payment.status) !== incomingStatus &&
      !(payment.status === 'successful' && incomingStatus === 'refunded')
    ) {
      return { kind: 'invalid_transition' as const, payment };
    }

    const now = nowSql();
    await execute(
      'UPDATE payments SET status = ?, provider_transaction_id = ?, verified_at = ?, updated_at = ? WHERE id = ?',
      [incomingStatus, providerTransactionId, now, now, payment.id],
    );

    if (payment.purpose === 'contribution') {
      await execute('UPDATE contributions SET status = ?, updated_at = ? WHERE payment_id = ?', [
        incomingStatus,
        now,
        payment.id,
      ]);
    } else if (payment.purpose === 'subscription' && incomingStatus === 'successful' && payment.subscription_id) {
      await execute("UPDATE subscriptions SET status = 'active', updated_at = ? WHERE id = ?", [
        now,
        payment.subscription_id,
      ]);
    }
    await logActivity({
      organizationId: payment.organization_id,
      action: `payment.webhook_${incomingStatus}`,
      entityType: 'payment',
      entityId: payment.id,
      details: { provider, reference, providerTransactionId },
    });
    return { kind: 'ok' as const, payment };
  });

  if (outcome.kind === 'not_found') return res.status(404).json({ error: 'Payment reference not found.' });
  if (outcome.kind === 'amount_mismatch') return res.status(400).json({ error: 'Webhook amount does not match the payment.' });
  if (outcome.kind === 'invalid_transition') return res.status(409).json({ error: 'Payment has already reached a final state.' });
  if (outcome.kind === 'duplicate') return res.json({ ok: true, duplicate: true });

  const payment = outcome.payment;
  const label = incomingStatus === 'successful' ? 'Contribution received' : `Contribution ${incomingStatus}`;
  if (payment.event_id && payment.user_id) {
    await deliverNotification({
      userId: payment.user_id,
      organizationId: payment.organization_id,
      type: 'contribution',
      title: label,
      message: `A contribution of ${payment.amount} ${payment.currency || 'RWF'} was marked ${incomingStatus}.`,
      linkUrl: '/dashboard/contributions',
    }).catch(() => undefined);
  }
  if (payment.event_id && ['failed', 'cancelled', 'refunded'].includes(incomingStatus)) {
    await queueOrganizerAlert(
      payment.event_id,
      'organizer_delivery_failures',
      `Payment ${reference} was ${incomingStatus}.`,
    ).catch(() => undefined);
  }
  return res.json({ ok: true });
});

router.use(requireAuth);

router.get('/event/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const event = await queryOne<any>(
    'SELECT id, title, contributions_enabled, contribution_target_rwf, contribution_instructions FROM events WHERE id = ?',
    [eventId],
  );
  const contributions = await query(
    `SELECT c.*, p.reference, p.provider
     FROM contributions c
     LEFT JOIN payments p ON p.id = c.payment_id
     WHERE c.event_id = ?
     ORDER BY c.created_at DESC`,
    [eventId],
  );
  const totals = await queryOne<any>(
    `SELECT
      COALESCE(SUM(CASE WHEN status = 'successful' THEN amount ELSE 0 END), 0) AS verifiedTotal,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingTotal
     FROM contributions WHERE event_id = ?`,
    [eventId],
  );

  res.json({ event, contributions, totals });
});

router.put('/event/:eventId/settings', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const schema = z.object({
    contributionsEnabled: z.boolean(),
    contributionTargetRwf: z.number().int().min(0),
    contributionInstructions: z.string().trim().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid contribution settings' });
    return;
  }

  await execute(
    'UPDATE events SET contributions_enabled = ?, contribution_target_rwf = ?, contribution_instructions = ?, updated_at = ? WHERE id = ?',
    [
      parsed.data.contributionsEnabled ? 1 : 0,
      parsed.data.contributionTargetRwf,
      parsed.data.contributionInstructions,
      nowSql(),
      eventId,
    ],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'contributions.settings_updated',
    entityType: 'event',
    entityId: eventId,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

export default router;
