import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import { requireAuth, requirePermission } from '../middleware/rbac.ts';
import { env } from '../config/env.ts';
import { imageUpload, removeUploadedFile, verifyUploadedImage } from '../middleware/upload.ts';
import { logActivity } from '../utils/audit.ts';
import { generateReferenceCode } from '../utils/tokens.ts';
import { latestSubscription, subscriptionIsActive } from '../utils/subscription.ts';

const router = Router();
router.use(requireAuth);

// Media upload for Invitation Designer & Events
router.post('/media/upload', imageUpload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file provided.' });
    return;
  }
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    removeUploadedFile(req.file.path);
    res.status(400).json({ error: 'Organization required to upload media.' });
    return;
  }

  const invalidReason = verifyUploadedImage(req.file.path, req.file.mimetype);
  if (invalidReason) {
    removeUploadedFile(req.file.path);
    res.status(400).json({ error: invalidReason });
    return;
  }

  const usage = await queryOne<{ bytes: number }>(
    'SELECT COALESCE(SUM(size_bytes), 0) AS bytes FROM media WHERE organization_id = ?',
    [orgId],
  );
  if (Number(usage?.bytes || 0) + req.file.size > env.maxOrgUploadBytes) {
    removeUploadedFile(req.file.path);
    res.status(413).json({ error: 'Your organization has reached its image storage limit.' });
    return;
  }

  const url = `/uploads/${req.file.filename}`;
  const inserted = await execute(
    `INSERT INTO media (organization_id, uploaded_by, original_name, stored_name, mime_type, size_bytes, url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [orgId, req.authUser!.id, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size, url],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: 'media.uploaded',
    entityType: 'media',
    entityId: inserted.insertId,
    details: { originalName: req.file.originalname, sizeBytes: req.file.size, mimeType: req.file.mimetype },
    ipAddress: req.ip,
  });

  res.status(201).json({
    media: {
      id: inserted.insertId,
      url,
      originalName: req.file.originalname,
      sizeBytes: req.file.size,
    },
  });
});

router.get('/media', async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.json({ media: [] });
    return;
  }
  const media = await query('SELECT * FROM media WHERE organization_id = ? ORDER BY id DESC LIMIT 40', [orgId]);
  res.json({ media });
});

// Subscriptions & usage
router.get('/subscription', async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.json({ subscription: null, usage: {}, plans: [] });
    return;
  }

  const sub = await latestSubscription<any>(orgId);
  const usage = await queryOne<any>(
    `SELECT
      (SELECT COUNT(*) FROM events WHERE organization_id = ? AND status != 'archived') AS eventsUsed,
      (SELECT COUNT(*) FROM guests WHERE organization_id = ?) AS guestsUsed,
      (SELECT COUNT(*) FROM organization_members WHERE organization_id = ? AND status = 'active') AS membersUsed`,
    [orgId, orgId, orgId],
  );
  const plans = await query(
    'SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC',
  );
  const payments = await query(
    "SELECT * FROM payments WHERE organization_id = ? AND purpose = 'subscription' ORDER BY id DESC LIMIT 20",
    [orgId],
  );

  const subIsActive = subscriptionIsActive(sub);
  res.json({
    subscription: sub
      ? {
          ...sub,
          isActive: subIsActive,
          effectiveStatus: subIsActive ? 'active' : sub.status === 'active' ? 'expired' : sub.status,
          features: JSON.parse(sub.features_json || '[]'),
        }
      : null,
    usage: usage || { eventsUsed: 0, guestsUsed: 0, membersUsed: 0 },
    plans: plans.map((p: any) => ({ ...p, features: JSON.parse(p.features_json || '[]') })),
    payments,
  });
});

router.post('/subscription/request-upgrade', async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.status(400).json({ error: 'No active organization.' });
    return;
  }

  // Only the organization owner (or a platform admin) may change billing.
  // A staff account must never be able to cancel the organization's paid plan.
  if (!req.authUser!.roles.includes('super_admin')) {
    const org = await queryOne<{ owner_user_id: number }>('SELECT owner_user_id FROM organizations WHERE id = ?', [
      orgId,
    ]);
    if (!org || Number(org.owner_user_id) !== req.authUser!.id) {
      res.status(403).json({ error: 'Only the organization owner can change the subscription.' });
      return;
    }
  }

  const schema = z.object({
    planId: z.number().int().positive(),
    provider: z.enum(['mtn_momo', 'airtel_money', 'card_gateway']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upgrade request.' });
    return;
  }

  const plan = await queryOne<any>('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1', [
    parsed.data.planId,
  ]);
  if (!plan) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }

  if (plan.price_rwf === 0) {
    await execute("UPDATE subscriptions SET status = 'cancelled' WHERE organization_id = ? AND status = 'active'", [
      orgId,
    ]);
    await execute('INSERT INTO subscriptions (organization_id, plan_id, status, starts_at) VALUES (?, ?, ?, ?)', [
      orgId,
      plan.id,
      'active',
      nowSql(),
    ]);
    res.json({ ok: true, status: 'active', message: 'Switched to Free plan.' });
    return;
  }

  const subRes = await execute(
    "INSERT INTO subscriptions (organization_id, plan_id, status, starts_at) VALUES (?, ?, 'pending', ?)",
    [orgId, plan.id, nowSql()],
  );
  const reference = generateReferenceCode('SUB');
  await execute(
    `INSERT INTO payments (organization_id, user_id, subscription_id, purpose, provider, reference, amount, currency, status)
     VALUES (?, ?, ?, 'subscription', ?, ?, ?, 'RWF', 'pending')`,
    [orgId, req.authUser!.id, subRes.insertId, parsed.data.provider, reference, plan.price_rwf],
  );

  res.status(201).json({
    ok: true,
    status: 'pending',
    reference,
    message: `Upgrade request (${reference}) created for ${plan.price_rwf.toLocaleString()} RWF. Awaiting payment confirmation from ${parsed.data.provider.replace('_', ' ')} or administrator approval.`,
  });
});

// Team members
router.get('/team', async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.json({ members: [] });
    return;
  }
  const members = await query(
    `SELECT om.id, om.role_name, om.status, om.created_at,
      u.id AS user_id, u.first_name, u.last_name, u.email, u.phone
     FROM organization_members om
     INNER JOIN users u ON u.id = om.user_id
     WHERE om.organization_id = ?
     ORDER BY om.id ASC`,
    [orgId],
  );
  res.json({ members });
});

router.post('/team', requirePermission('team.manage'), async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.status(400).json({ error: 'No active organization.' });
    return;
  }
  const schema = z.object({
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
    phone: z.string().trim().max(40).optional().default(''),
    roleName: z.enum(['event_manager', 'invitation_designer', 'checkin_staff']),
    temporaryPassword: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member details' });
    return;
  }

  const d = parsed.data;
  const email = d.email.toLowerCase();
  const roleRow = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', [d.roleName]);
  if (!roleRow) {
    res.status(400).json({ error: 'Invalid role selected.' });
    return;
  }

  let user = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
  if (!user) {
    const hash = await bcrypt.hash(d.temporaryPassword, 12);
    const uRes = await execute(
      `INSERT INTO users (first_name, last_name, email, phone, country, preferred_language, password_hash, status, must_change_password)
       VALUES (?, ?, ?, ?, 'Rwanda', 'en', ?, 'active', 1)`,
      [d.firstName, d.lastName, email, d.phone || null, hash],
    );
    user = { id: uRes.insertId };
    await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [user.id, roleRow.id]);
  }

  const alreadyMember = await queryOne<{ id: number }>(
    'SELECT id FROM organization_members WHERE organization_id = ? AND user_id = ?',
    [orgId, user.id],
  );
  if (alreadyMember) {
    res.status(409).json({ error: 'This user is already a member of your organization.' });
    return;
  }

  await execute(
    'INSERT INTO organization_members (organization_id, user_id, role_name, status) VALUES (?, ?, ?, ?)',
    [orgId, user.id, d.roleName, 'active'],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: 'team.member_added',
    entityType: 'user',
    entityId: user.id,
    details: { roleName: d.roleName },
    ipAddress: req.ip,
  });

  res.status(201).json({ ok: true });
});

router.delete('/team/:memberId', requirePermission('team.manage'), async (req, res) => {
  const orgId = req.authUser?.organizationId;
  const memberId = Number(req.params.memberId);
  if (!orgId) {
    res.status(400).json({ error: 'No active organization.' });
    return;
  }
  const member = await queryOne<{ user_id: number; role_name: string }>(
    'SELECT user_id, role_name FROM organization_members WHERE id = ? AND organization_id = ?',
    [memberId, orgId],
  );
  if (!member) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  if (member.user_id === req.authUser!.id) {
    res.status(400).json({ error: 'You cannot remove yourself.' });
    return;
  }
  await execute('DELETE FROM organization_members WHERE id = ? AND organization_id = ?', [memberId, orgId]);
  res.json({ ok: true });
});

// Profile & Organization Settings
router.put('/profile', async (req, res) => {
  const schema = z.object({
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    phone: z.string().trim().max(40).optional().default(''),
    country: z.string().trim().min(2).max(80),
    preferredLanguage: z.enum(['en', 'rw', 'fr']),
    organizationName: z.string().trim().min(2).max(150).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    return;
  }

  const d = parsed.data;
  await execute(
    'UPDATE users SET first_name = ?, last_name = ?, phone = ?, country = ?, preferred_language = ?, updated_at = ? WHERE id = ?',
    [d.firstName, d.lastName, d.phone || null, d.country, d.preferredLanguage, nowSql(), req.authUser!.id],
  );

  if (d.organizationName && req.authUser!.organizationId) {
    await execute('UPDATE organizations SET name = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?', [
      d.organizationName,
      nowSql(),
      req.authUser!.organizationId,
      req.authUser!.id,
    ]);
  }

  res.json({ ok: true });
});

export default router;
