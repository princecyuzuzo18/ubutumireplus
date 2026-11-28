import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { notifyEventStakeholders } from '../utils/notifications.ts';
import { logActivity } from '../utils/audit.ts';
import { generateQrToken, generateReferenceCode } from '../utils/tokens.ts';

export const ticketsPublicRouter = Router();
export const ticketsRouter = Router();

class RouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function categoryPayload(row: any) {
  const capacity = row.capacity === null || row.capacity === undefined ? null : Number(row.capacity);
  const sold = Number(row.sold || 0);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    kind: row.kind,
    priceRwf: Number(row.price_rwf || 0),
    capacity,
    remaining: capacity === null ? null : Math.max(0, capacity - sold),
    sold,
    salesDeadline: row.sales_deadline,
    isActive: Boolean(row.is_active),
  };
}

async function publicEvent(eventId: number) {
  const event = await queryOne<any>(
    'SELECT id, organization_id, title, event_date, start_time, venue_name, status, privacy FROM events WHERE id = ?',
    [eventId],
  );
  if (!event || event.status !== 'published' || event.privacy !== 'public') return null;
  return event;
}

async function uniqueTicketCodes() {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const referenceCode = generateReferenceCode('TKT');
    const qrToken = generateQrToken();
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM ticket_registrations WHERE reference_code = ? OR qr_token = ?',
      [referenceCode, qrToken],
    );
    if (!existing) return { referenceCode, qrToken };
  }
  throw new Error('Could not allocate a unique ticket reference.');
}

async function eventIdForCategory(categoryId: number): Promise<number | null> {
  const row = await queryOne<{ event_id: number }>('SELECT event_id FROM ticket_categories WHERE id = ?', [categoryId]);
  return row ? Number(row.event_id) : null;
}

/* ------------------------------------------------------------------ */
/* Public ticket catalogue and registration                             */
/* ------------------------------------------------------------------ */

ticketsPublicRouter.get('/events/:eventId/tickets', publicRateLimiter, async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await publicEvent(eventId))) {
    res.status(404).json({ error: 'Tickets are not available for this event.' });
    return;
  }
  const rows = await query<any>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM ticket_registrations r
        WHERE r.category_id = c.id AND r.status IN ('confirmed', 'pending')) AS sold
     FROM ticket_categories c
     WHERE c.event_id = ? AND c.is_active = 1
     ORDER BY c.id ASC`,
    [eventId],
  );
  res.json({ categories: rows.map(categoryPayload) });
});

ticketsPublicRouter.post('/events/:eventId/tickets/register', publicRateLimiter, async (req, res) => {
  const eventId = Number(req.params.eventId);
  const event = await publicEvent(eventId);
  if (!event) {
    res.status(404).json({ error: 'Tickets are not available for this event.' });
    return;
  }
  const parsed = z
    .object({
      categoryId: z.number().int().positive(),
      guestName: z.string().trim().min(2).max(190),
      guestEmail: z.union([z.string().trim().email().max(190), z.literal('')]).default(''),
      guestPhone: z.string().trim().max(40).default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check your ticket details.' });
    return;
  }

  try {
    const created = await withTransaction(async () => {
      const category = await queryOne<any>(
        `SELECT c.*,
           (SELECT COUNT(*) FROM ticket_registrations r
            WHERE r.category_id = c.id AND r.status IN ('confirmed', 'pending')) AS sold
         FROM ticket_categories c
         WHERE c.id = ? AND c.event_id = ? AND c.is_active = 1`,
        [parsed.data.categoryId, eventId],
      );
      if (!category) throw new RouteError(404, 'Ticket category not found.');
      if (category.sales_deadline && new Date(`${category.sales_deadline}T23:59:59`) < new Date()) {
        throw new RouteError(400, 'Ticket sales deadline has passed.');
      }
      if (
        category.capacity !== null &&
        category.capacity !== undefined &&
        Number(category.sold) >= Number(category.capacity)
      ) {
        throw new RouteError(409, 'This ticket category is fully booked.');
      }

      const isFree = category.kind === 'free';
      const codes = await uniqueTicketCodes();
      const timestamp = nowSql();
      const inserted = await execute(
        `INSERT INTO ticket_registrations
          (category_id, event_id, organization_id, reference_code, qr_token, guest_name, guest_email, guest_phone,
           status, payment_status, provider_confirmed, confirmed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          category.id,
          eventId,
          event.organization_id,
          codes.referenceCode,
          codes.qrToken,
          parsed.data.guestName,
          parsed.data.guestEmail || null,
          parsed.data.guestPhone || null,
          isFree ? 'confirmed' : 'pending',
          isFree ? 'none' : 'pending',
          isFree ? timestamp : null,
          timestamp,
          timestamp,
        ],
      );
      return {
        id: inserted.insertId,
        ...codes,
        categoryName: category.name,
        status: isFree ? 'confirmed' : 'pending',
        paymentStatus: isFree ? 'none' : 'pending',
      };
    });

    const isFree = created.status === 'confirmed';
    await notifyEventStakeholders({
      eventId,
      organizationId: event.organization_id,
      type: 'ticket_registered',
      title: isFree ? 'New free ticket registered' : 'Paid ticket awaiting confirmation',
      message: `${parsed.data.guestName} registered for ${created.categoryName}${isFree ? '' : '. Payment confirmation is still pending.'}`,
      linkUrl: `/dashboard/tickets?eventId=${eventId}`,
    });

    res.status(201).json({
      registration: {
        id: created.id,
        referenceCode: created.referenceCode,
        qrToken: created.qrToken,
        status: created.status,
        paymentStatus: created.paymentStatus,
        qrDataUrl: isFree ? await QRCode.toDataURL(created.qrToken) : null,
      },
      message: isFree
        ? 'Your free ticket is confirmed. Show this QR pass at the entrance.'
        : 'Your ticket is reserved. It is confirmed only after the payment provider verifies your payment.',
    });
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
});

/* ------------------------------------------------------------------ */
/* Public ticket lookup                                                 */
/* ------------------------------------------------------------------ */

ticketsPublicRouter.get('/tickets/:code', publicRateLimiter, async (req, res) => {
  const code = String(req.params.code || '').trim();
  const row = await queryOne<any>(
    `SELECT r.*, c.name AS category_name, e.title AS event_title, e.event_date, e.start_time, e.venue_name
     FROM ticket_registrations r
     INNER JOIN ticket_categories c ON c.id = r.category_id
     INNER JOIN events e ON e.id = r.event_id
     WHERE r.reference_code = ? OR r.qr_token = ?
     LIMIT 1`,
    [code, code],
  );
  if (!row) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  res.json({
    ticket: {
      referenceCode: row.reference_code,
      guestName: row.guest_name,
      categoryName: row.category_name,
      eventTitle: row.event_title,
      eventDate: row.event_date,
      startTime: row.start_time,
      venueName: row.venue_name,
      status: row.status,
      paymentStatus: row.payment_status,
      checkedInAt: row.checked_in_at,
      // A QR pass is only issued for a confirmed ticket; paid pending tickets reveal nothing usable.
      qrDataUrl: row.status === 'confirmed' ? await QRCode.toDataURL(row.qr_token) : null,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Verified payment provider webhook                                    */
/* ------------------------------------------------------------------ */

ticketsPublicRouter.post('/tickets/webhook', async (req, res) => {
  if (!env.paymentWebhookSecret) {
    res.status(503).json({
      error: 'Payment webhook secret is not configured. Set PAYMENT_WEBHOOK_SECRET to verify live provider callbacks.',
    });
    return;
  }
  const signature = String(req.headers['x-webhook-signature'] || '');
  const hex = signature.startsWith('sha256=') ? signature.slice(7) : signature;
  if (!/^[a-fA-F0-9]{64}$/.test(hex)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }
  // Verify the exact bytes the provider signed; reserialising JSON can change
  // whitespace or key order and break legitimate callbacks.
  const expected = crypto
    .createHmac('sha256', env.paymentWebhookSecret)
    .update(((req as any).rawBody as Buffer | undefined) || Buffer.from(''))
    .digest();
  const provided = Buffer.from(hex, 'hex');
  if (!crypto.timingSafeEqual(provided, expected)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  const parsed = z
    .object({
      event: z.literal('payment.confirmed'),
      referenceCode: z.string().trim().min(4).max(40),
      providerTransactionId: z.string().trim().min(2).max(190).optional(),
      amountRwf: z.number().int().min(0).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid webhook payload.' });
    return;
  }

  const ticket = await queryOne<any>(
    `SELECT r.*, c.kind, c.price_rwf, c.name AS category_name
     FROM ticket_registrations r
     INNER JOIN ticket_categories c ON c.id = r.category_id
     WHERE r.reference_code = ?`,
    [parsed.data.referenceCode],
  );
  if (!ticket) {
    res.status(404).json({ error: 'Ticket reference not found.' });
    return;
  }
  if (ticket.kind !== 'paid') {
    res.status(400).json({ error: 'This webhook only confirms paid tickets.' });
    return;
  }
  if (parsed.data.amountRwf !== undefined && Number(parsed.data.amountRwf) !== Number(ticket.price_rwf)) {
    res.status(400).json({ error: 'Payment amount does not match the ticket price.' });
    return;
  }
  if (ticket.status === 'cancelled') {
    res.status(409).json({ error: 'This ticket was cancelled.' });
    return;
  }
  if (ticket.status === 'confirmed' && Number(ticket.provider_confirmed) === 1) {
    res.json({ ok: true, alreadyConfirmed: true });
    return;
  }

  const timestamp = nowSql();
  await execute(
    `UPDATE ticket_registrations
     SET status = 'confirmed', payment_status = 'paid', provider_confirmed = 1,
       provider_reference = ?, confirmed_at = ?, updated_at = ?
     WHERE id = ?`,
    [parsed.data.providerTransactionId || null, timestamp, timestamp, ticket.id],
  );
  await notifyEventStakeholders({
    eventId: Number(ticket.event_id),
    organizationId: Number(ticket.organization_id),
    type: 'ticket_registered',
    title: 'Paid ticket confirmed',
    message: `${ticket.guest_name}'s ${ticket.category_name} ticket was confirmed by the payment provider.`,
    linkUrl: `/dashboard/tickets?eventId=${ticket.event_id}`,
  });
  res.json({ ok: true, referenceCode: ticket.reference_code, status: 'confirmed' });
});

/* ------------------------------------------------------------------ */
/* Organizer ticket management                                          */
/* ------------------------------------------------------------------ */

// Mounted at /api: only guard this router's organizer routes so routers
// mounted later are not accidentally protected by this middleware.
ticketsRouter.use((req, res, next) => {
  const privatePrefixes = ['/events/', '/tickets/'];
  if (!privatePrefixes.some((prefix) => req.path.startsWith(prefix))) {
    next();
    return;
  }
  requireAuth(req, res, next);
});

ticketsRouter.get('/events/:eventId/tickets/admin', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'tickets.manage'))) return;

  const categoryRows = await query<any>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM ticket_registrations r
        WHERE r.category_id = c.id AND r.status IN ('confirmed', 'pending')) AS sold,
       (SELECT COUNT(*) FROM ticket_registrations r
        WHERE r.category_id = c.id AND r.status = 'confirmed') AS confirmed,
       (SELECT COUNT(*) FROM ticket_registrations r
        WHERE r.category_id = c.id AND r.checked_in_at IS NOT NULL) AS checked_in
     FROM ticket_categories c WHERE c.event_id = ? ORDER BY c.id ASC`,
    [eventId],
  );
  const rows = await query<any>(
    `SELECT r.*, c.name AS category_name, c.kind AS category_kind, c.price_rwf
     FROM ticket_registrations r
     INNER JOIN ticket_categories c ON c.id = r.category_id
     WHERE r.event_id = ? ORDER BY r.id DESC`,
    [eventId],
  );
  const registrations = rows.map((row) => ({
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryKind: row.category_kind,
    priceRwf: Number(row.price_rwf || 0),
    referenceCode: row.reference_code,
    qrToken: row.qr_token,
    guestName: row.guest_name,
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone,
    status: row.status,
    paymentStatus: row.payment_status,
    providerConfirmed: Boolean(row.provider_confirmed),
    providerReference: row.provider_reference,
    checkedInAt: row.checked_in_at,
    createdAt: row.created_at,
  }));
  const report = {
    registrations: registrations.length,
    confirmed: registrations.filter((r) => r.status === 'confirmed').length,
    pendingPayment: registrations.filter((r) => r.status === 'pending').length,
    checkedIn: registrations.filter((r) => Boolean(r.checkedInAt)).length,
    confirmedRevenueRwf: registrations
      .filter((r) => r.status === 'confirmed' && r.categoryKind === 'paid')
      .reduce((sum, r) => sum + Number(r.priceRwf || 0), 0),
    byCategory: categoryRows.map((row) => ({
      ...categoryPayload(row),
      confirmed: Number(row.confirmed || 0),
      checkedIn: Number(row.checked_in || 0),
    })),
  };

  res.json({ categories: categoryRows.map(categoryPayload), registrations, report });
});

ticketsRouter.post('/events/:eventId/tickets/categories', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'tickets.manage'))) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190),
      description: z.string().trim().max(1000).default(''),
      kind: z.enum(['free', 'paid']).default('free'),
      priceRwf: z.number().int().min(0).default(0),
      capacity: z.number().int().min(1).max(100000).nullable().default(null),
      salesDeadline: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for the sales deadline.')
        .nullable()
        .default(null),
      isActive: z.boolean().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket category.' });
    return;
  }
  if (parsed.data.kind === 'paid' && Number(parsed.data.priceRwf) <= 0) {
    res.status(400).json({ error: 'Paid ticket categories need a price greater than zero.' });
    return;
  }
  const event = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [eventId]);
  const timestamp = nowSql();
  const inserted = await execute(
    `INSERT INTO ticket_categories
      (event_id, organization_id, name, description, kind, price_rwf, capacity, sales_deadline, is_active, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eventId,
      event?.organization_id || req.authUser!.organizationId,
      parsed.data.name,
      parsed.data.description || null,
      parsed.data.kind,
      parsed.data.kind === 'free' ? 0 : parsed.data.priceRwf,
      parsed.data.capacity,
      parsed.data.salesDeadline,
      parsed.data.isActive ? 1 : 0,
      req.authUser!.id,
      timestamp,
      timestamp,
    ],
  );
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'ticket.category_created',
    entityType: 'ticket_category',
    entityId: inserted.insertId,
    ipAddress: req.ip,
  });
  res.status(201).json({ category: await queryOne('SELECT * FROM ticket_categories WHERE id = ?', [inserted.insertId]) });
});

ticketsRouter.patch('/tickets/categories/:id', async (req, res) => {
  const categoryId = Number(req.params.id);
  const eventId = await eventIdForCategory(categoryId);
  if (!eventId) {
    res.status(404).json({ error: 'Ticket category not found.' });
    return;
  }
  if (!(await assertEventPermission(req, res, eventId, 'tickets.manage'))) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190).optional(),
      description: z.string().trim().max(1000).optional(),
      kind: z.enum(['free', 'paid']).optional(),
      priceRwf: z.number().int().min(0).optional(),
      capacity: z.number().int().min(1).max(100000).nullable().optional(),
      salesDeadline: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for the sales deadline.')
        .nullable()
        .optional(),
      isActive: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category update.' });
    return;
  }
  if (parsed.data.kind === 'paid' && Number(parsed.data.priceRwf ?? 0) <= 0) {
    res.status(400).json({ error: 'Paid ticket categories need a price greater than zero.' });
    return;
  }
  const mapping: Record<string, string> = {
    name: 'name',
    description: 'description',
    kind: 'kind',
    priceRwf: 'price_rwf',
    capacity: 'capacity',
    salesDeadline: 'sales_deadline',
  };
  const updates: string[] = [];
  const values: any[] = [];
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined) continue;
    if (key === 'isActive') {
      updates.push('is_active = ?');
      values.push(value ? 1 : 0);
    } else {
      updates.push(`${mapping[key]} = ?`);
      values.push(value === '' ? null : value);
    }
  }
  if (!updates.length) {
    res.status(400).json({ error: 'No category fields to update.' });
    return;
  }
  await execute(`UPDATE ticket_categories SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`, [
    ...values,
    nowSql(),
    categoryId,
  ]);
  res.json({ ok: true });
});

ticketsRouter.post('/tickets/validate', async (req, res) => {
  const parsed = z
    .object({
      eventId: z.number().int().positive(),
      code: z.string().trim().min(4).max(120),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket code.' });
    return;
  }
  if (!(await assertEventPermission(req, res, parsed.data.eventId, 'tickets.validate'))) return;

  const ticket = await queryOne<any>(
    `SELECT r.*, c.name AS category_name
     FROM ticket_registrations r
     INNER JOIN ticket_categories c ON c.id = r.category_id
     WHERE r.event_id = ? AND (r.reference_code = ? OR r.qr_token = ?)
     LIMIT 1`,
    [parsed.data.eventId, parsed.data.code, parsed.data.code],
  );
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found for this event.' });
    return;
  }
  if (ticket.status !== 'confirmed') {
    res.status(409).json({ error: 'This ticket is not confirmed and cannot be checked in.' });
    return;
  }
  if (ticket.checked_in_at) {
    res.status(409).json({ error: 'This ticket was already checked in.' });
    return;
  }
  const timestamp = nowSql();
  const updated = await execute(
    'UPDATE ticket_registrations SET checked_in_at = ?, checked_in_by = ?, updated_at = ? WHERE id = ? AND checked_in_at IS NULL',
    [timestamp, req.authUser!.id, timestamp, ticket.id],
  );
  if (!updated.affectedRows) {
    res.status(409).json({ error: 'This ticket was already checked in.' });
    return;
  }
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'ticket.checked_in',
    entityType: 'ticket_registration',
    entityId: ticket.id,
    ipAddress: req.ip,
  });
  await notifyEventStakeholders({
    eventId: Number(ticket.event_id),
    organizationId: Number(ticket.organization_id),
    type: 'ticket_checked_in',
    title: 'Ticket checked in',
    message: `${ticket.guest_name}'s ${ticket.category_name} ticket was validated at the entrance.`,
    linkUrl: `/dashboard/tickets?eventId=${ticket.event_id}`,
    excludeUserId: req.authUser!.id,
  });
  res.json({
    ok: true,
    ticket: {
      referenceCode: ticket.reference_code,
      guestName: ticket.guest_name,
      categoryName: ticket.category_name,
      checkedInAt: timestamp,
    },
  });
});
