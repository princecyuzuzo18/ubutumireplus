import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import {
  assertEventPermission,
  getReadableEventIds,
  idInClause,
  requireAuth,
  requirePermission,
} from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';

const router = Router();
router.use(requireAuth);

const TASK_STATUSES = ['todo', 'in_progress', 'blocked', 'done'] as const;
const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
const ASSIGNED_ROLES = [
  'event_manager',
  'photographer',
  'guest_manager',
  'decoration_coordinator',
  'finance_manager',
  'checkin_staff',
] as const;

const taskSchema = z.object({
  title: z.string().trim().min(2).max(190),
  description: z.string().trim().max(2000).default(''),
  category: z.string().trim().max(80).default('general'),
  assignedTo: z.number().int().positive().nullable().default(null),
  assignedRole: z.enum(ASSIGNED_ROLES).nullable().default(null),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  startTime: z.string().trim().max(20).default(''),
  endTime: z.string().trim().max(20).default(''),
  status: z.enum(TASK_STATUSES).default('todo'),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  reminderAt: z.string().trim().max(30).nullable().default(null),
  templateId: z.number().int().positive().nullable().default(null),
});

const expenseSchema = z.object({
  title: z.string().trim().min(2).max(190),
  categoryId: z.number().int().positive().nullable().default(null),
  amount: z.number().int().min(0),
  currency: z.string().trim().min(3).max(10).default('RWF'),
  expenseDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  vendor: z.string().trim().max(190).default(''),
  notes: z.string().trim().max(1000).default(''),
});

function safeJson(value: string | null | undefined, fallback: any) {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}

function normalizeDatetime(value: string | null): string | null {
  if (!value) return null;
  return value.replace('T', ' ').slice(0, 19);
}

async function assertAssigneeAllowed(orgId: number, eventId: number, userId: number | null): Promise<boolean> {
  if (!userId) return true;
  const user = await queryOne<{ id: number }>(
    `SELECT u.id FROM users u
      LEFT JOIN organization_members om ON om.user_id = u.id AND om.organization_id = ?
      LEFT JOIN event_team_members etm ON etm.user_id = u.id AND etm.event_id = ? AND etm.status = 'active'
      WHERE u.id = ? AND (om.id IS NOT NULL OR etm.id IS NOT NULL) LIMIT 1`,
    [orgId, eventId, userId],
  ).catch(async () => queryOne<{ id: number }>(
    `SELECT u.id FROM users u
      INNER JOIN organization_members om ON om.user_id = u.id AND om.organization_id = ? AND om.status = 'active'
      WHERE u.id = ?`,
    [orgId, userId],
  ));
  return Boolean(user);
}

async function createTask(eventId: number, orgId: number, userId: number, d: z.infer<typeof taskSchema>) {
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO event_tasks
      (event_id, organization_id, title, description, category, assigned_to, assigned_role, due_date,
       start_time, end_time, status, priority, reminder_at, template_id, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eventId, orgId, d.title, d.description, d.category, d.assignedTo, d.assignedRole, d.dueDate,
      d.startTime, d.endTime, d.status, d.priority, normalizeDatetime(d.reminderAt), d.templateId, userId, timestamp, timestamp,
    ],
  );
  if (d.assignedTo) {
    await deliverNotification({
      userId: d.assignedTo,
      organizationId: orgId,
      type: 'task_assignment',
      title: 'New event task assigned',
      message: `${d.title} is assigned to you${d.dueDate ? ` with a deadline of ${d.dueDate}` : ''}.`,
      linkUrl: `/dashboard/planner?eventId=${eventId}`,
    });
  }
  return ins.insertId;
}

router.get('/events/:eventId/planning', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'planning.manage'))) return;
  const tasks = await query(
    `SELECT t.*, u.first_name AS assignee_first_name, u.last_name AS assignee_last_name
     FROM event_tasks t LEFT JOIN users u ON u.id = t.assigned_to
     WHERE t.event_id = ? ORDER BY CASE t.status WHEN 'done' THEN 1 ELSE 0 END, t.due_date ASC, t.id ASC`,
    [eventId],
  );
  const budgetCategories = await query(
    `SELECT bc.*,
       COALESCE((SELECT SUM(e.amount) FROM event_expenses e WHERE e.category_id = bc.id), 0) AS spent_amount
     FROM event_budget_categories bc WHERE bc.event_id = ? ORDER BY bc.id ASC`,
    [eventId],
  );
  const expenses = await query(
    `SELECT e.*, bc.name AS category_name FROM event_expenses e
     LEFT JOIN event_budget_categories bc ON bc.id = e.category_id
     WHERE e.event_id = ? ORDER BY e.expense_date DESC, e.id DESC`,
    [eventId],
  );
  const schedules = await query(
    'SELECT id, title, start_time, end_time, location, description FROM event_schedules WHERE event_id = ? ORDER BY sort_order ASC, id ASC',
    [eventId],
  );
  const templates = await query(
    'SELECT id, name, description, tasks_json, created_at FROM event_task_templates WHERE organization_id = ? AND is_active = 1 ORDER BY id DESC',
    [req.authUser!.organizationId || 0],
  );
  const today = new Date().toISOString().slice(0, 10);
  const summaryRow = {
    totalTasks: tasks.length,
    completedTasks: tasks.filter((t: any) => t.status === 'done').length,
    overdueTasks: tasks.filter((t: any) => t.due_date && t.due_date < today && t.status !== 'done').length,
    allocated: budgetCategories.reduce((sum: number, c: any) => sum + Number(c.allocated_amount || 0), 0),
    spent: expenses.reduce((sum: number, e: any) => sum + Number(e.amount || 0), 0),
  };
  res.json({
    tasks,
    budgetCategories,
    expenses,
    timeline: [
      ...tasks.filter((t: any) => t.due_date).map((t: any) => ({ kind: 'task', id: t.id, title: t.title, date: t.due_date, time: t.start_time, status: t.status })),
      ...schedules.map((s: any) => ({ kind: 'programme', id: s.id, title: s.title, date: null, time: s.start_time, location: s.location })),
    ],
    templates: templates.map((t: any) => ({ ...t, tasks: safeJson(t.tasks_json, []) })),
    summary: summaryRow,
  });
});

router.post('/events/:eventId/planning/tasks', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'planning.manage'))) return;
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task.' });
    return;
  }
  const orgId = req.authUser!.organizationId;
  if (!orgId || !(await assertAssigneeAllowed(orgId, eventId, parsed.data.assignedTo))) {
    res.status(400).json({ error: 'Assigned member is not part of this event team.' });
    return;
  }
  const id = await createTask(eventId, orgId, req.authUser!.id, parsed.data);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: 'planning.task_created',
    entityType: 'event_task',
    entityId: id,
    details: { eventId, title: parsed.data.title },
    ipAddress: req.ip,
  });
  res.status(201).json({ task: await queryOne('SELECT * FROM event_tasks WHERE id = ?', [id]) });
});

router.patch('/events/:eventId/planning/tasks/:taskId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'planning.manage'))) return;
  const existing = await queryOne<any>('SELECT * FROM event_tasks WHERE id = ? AND event_id = ?', [Number(req.params.taskId), eventId]);
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const partial = z.object({
    title: z.string().trim().min(2).max(190).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().max(80).optional(),
    assignedTo: z.number().int().positive().nullable().optional(),
    assignedRole: z.enum(ASSIGNED_ROLES).nullable().optional(),
    dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    startTime: z.string().trim().max(20).optional(),
    endTime: z.string().trim().max(20).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    reminderAt: z.string().trim().max(30).nullable().optional(),
  }).safeParse(req.body);
  if (!partial.success) {
    res.status(400).json({ error: partial.error.issues[0]?.message || 'Invalid task update.' });
    return;
  }
  const mapping: Record<string, string> = {
    title: 'title', description: 'description', category: 'category', assignedTo: 'assigned_to',
    assignedRole: 'assigned_role', dueDate: 'due_date', startTime: 'start_time', endTime: 'end_time',
    status: 'status', priority: 'priority', reminderAt: 'reminder_at',
  };
  const entries = Object.entries(partial.data).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    res.status(400).json({ error: 'No task fields to update.' });
    return;
  }
  const orgId = req.authUser!.organizationId;
  const nextAssignee = 'assignedTo' in partial.data ? partial.data.assignedTo : existing.assigned_to;
  if (orgId && !(await assertAssigneeAllowed(orgId, eventId, nextAssignee ? Number(nextAssignee) : null))) {
    res.status(400).json({ error: 'Assigned member is not part of this event team.' });
    return;
  }
  const sets = entries.map(([key]) => `${mapping[key]} = ?`);
  await execute(
    `UPDATE event_tasks SET ${sets.join(', ')}, updated_at = ? WHERE id = ? AND event_id = ?`,
    [...entries.map(([key, value]) => (key === 'reminderAt' ? normalizeDatetime(value as string | null) : value)), nowSql(), existing.id, eventId],
  );
  if (partial.data.assignedTo && Number(partial.data.assignedTo) !== Number(existing.assigned_to)) {
    await deliverNotification({
      userId: partial.data.assignedTo,
      organizationId: orgId,
      type: 'task_assignment',
      title: 'Task assigned to you',
      message: `${partial.data.title || existing.title} was assigned to you.`,
      linkUrl: `/dashboard/planner?eventId=${eventId}`,
    });
  }
  res.json({ task: await queryOne('SELECT * FROM event_tasks WHERE id = ?', [existing.id]) });
});

router.delete('/events/:eventId/planning/tasks/:taskId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'planning.manage'))) return;
  const result = await execute('DELETE FROM event_tasks WHERE id = ? AND event_id = ?', [Number(req.params.taskId), eventId]);
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ ok: true });
});

router.post('/events/:eventId/planning/tasks/from-template', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'planning.manage'))) return;
  const parsed = z.object({ templateId: z.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'templateId is required.' });
    return;
  }
  const template = await queryOne<any>(
    'SELECT * FROM event_task_templates WHERE id = ? AND organization_id = ? AND is_active = 1',
    [parsed.data.templateId, req.authUser!.organizationId || 0],
  );
  if (!template) {
    res.status(404).json({ error: 'Planning template not found.' });
    return;
  }
  const items = safeJson(template.tasks_json, []) as any[];
  const ids: number[] = [];
  for (const item of items) {
    if (!item?.title) continue;
    const task = taskSchema.safeParse({
      title: item.title,
      description: item.description || '',
      category: item.category || 'general',
      assignedTo: null,
      assignedRole: item.assignedRole || null,
      dueDate: null,
      startTime: item.startTime || '',
      endTime: item.endTime || '',
      status: 'todo',
      priority: item.priority || 'medium',
      reminderAt: null,
      templateId: template.id,
    });
    if (task.success) ids.push(await createTask(eventId, req.authUser!.organizationId!, req.authUser!.id, task.data));
  }
  res.status(201).json({ created: ids.length, taskIds: ids });
});

router.post('/events/:eventId/planning/budget-categories', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'expenses.manage'))) return;
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    allocatedAmount: z.number().int().min(0).default(0),
    currency: z.string().trim().min(3).max(10).default('RWF'),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget category.' });
    return;
  }
  const exists = await queryOne('SELECT id FROM event_budget_categories WHERE event_id = ? AND name = ?', [eventId, parsed.data.name]);
  if (exists) {
    res.status(409).json({ error: 'A budget category with this name already exists.' });
    return;
  }
  const ins = await execute(
    'INSERT INTO event_budget_categories (event_id, organization_id, name, allocated_amount, currency) VALUES (?, ?, ?, ?, ?)',
    [eventId, req.authUser!.organizationId, parsed.data.name, parsed.data.allocatedAmount, parsed.data.currency],
  );
  res.status(201).json({ category: await queryOne('SELECT * FROM event_budget_categories WHERE id = ?', [ins.insertId]) });
});

router.post('/events/:eventId/planning/expenses', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'expenses.manage'))) return;
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense.' });
    return;
  }
  const d = parsed.data;
  if (d.categoryId) {
    const category = await queryOne('SELECT id FROM event_budget_categories WHERE id = ? AND event_id = ?', [d.categoryId, eventId]);
    if (!category) {
      res.status(400).json({ error: 'Budget category does not belong to this event.' });
      return;
    }
  }
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO event_expenses
      (event_id, organization_id, category_id, title, amount, currency, expense_date, vendor, notes, recorded_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [eventId, req.authUser!.organizationId, d.categoryId, d.title, d.amount, d.currency, d.expenseDate, d.vendor || null, d.notes || null, req.authUser!.id, timestamp, timestamp],
  );
  res.status(201).json({ expense: await queryOne('SELECT * FROM event_expenses WHERE id = ?', [ins.insertId]) });
});

router.delete('/events/:eventId/planning/expenses/:expenseId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'expenses.manage'))) return;
  const result = await execute('DELETE FROM event_expenses WHERE id = ? AND event_id = ?', [Number(req.params.expenseId), eventId]);
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Expense not found.' });
    return;
  }
  res.json({ ok: true });
});

// Organizer-owned reusable planning templates
router.get('/planning/templates', async (_req, res) => {
  const rows = await query(
    'SELECT id, name, description, tasks_json, created_at FROM event_task_templates WHERE organization_id = ? AND is_active = 1 ORDER BY id DESC',
    [_req.authUser!.organizationId || 0],
  );
  res.json({ templates: rows.map((t: any) => ({ ...t, tasks: safeJson(t.tasks_json, []) })) });
});

router.post('/planning/templates', requirePermission('planning.manage'), async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000).default(''),
    tasks: z.array(z.object({
      title: z.string().trim().min(2).max(190),
      description: z.string().trim().max(2000).default(''),
      category: z.string().trim().max(80).default('general'),
      priority: z.enum(TASK_PRIORITIES).default('medium'),
      assignedRole: z.enum(ASSIGNED_ROLES).nullable().default(null),
      startTime: z.string().trim().max(20).default(''),
      endTime: z.string().trim().max(20).default(''),
    })).max(50).default([]),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template.' });
    return;
  }
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO event_task_templates (organization_id, created_by, name, description, tasks_json, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    [req.authUser!.organizationId, req.authUser!.id, parsed.data.name, parsed.data.description, JSON.stringify(parsed.data.tasks), timestamp, timestamp],
  );
  const created = await queryOne<any>('SELECT * FROM event_task_templates WHERE id = ?', [ins.insertId]);
  res.status(201).json({ template: { ...created, tasks: parsed.data.tasks } });
});

router.delete('/planning/templates/:templateId', requirePermission('planning.manage'), async (req, res) => {
  const result = await execute(
    'DELETE FROM event_task_templates WHERE id = ? AND organization_id = ?',
    [Number(req.params.templateId), req.authUser!.organizationId || 0],
  );
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  res.json({ ok: true });
});

// In-app reminders only. External messaging providers stay disabled until configured.
router.get('/planning/reminders', async (req, res) => {
  const windowDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const orgId = req.authUser!.organizationId;
  if (!orgId) {
    res.json({ reminders: [], externalMessagingConfigured: false });
    return;
  }
  const readable = await getReadableEventIds(req.authUser!, orgId);
  if (readable.length === 0) {
    res.json({ reminders: [], externalMessagingConfigured: false });
    return;
  }
  const scope = idInClause('t.event_id', readable);
  const rows = await query(
    `SELECT t.id, t.event_id, t.title, t.due_date, t.reminder_at, t.assigned_to, e.title AS event_title
     FROM event_tasks t INNER JOIN events e ON e.id = t.event_id
     WHERE t.organization_id = ? AND t.status != 'done'
       AND ((t.reminder_at IS NOT NULL AND t.reminder_at <= ?) OR (t.due_date IS NOT NULL AND t.due_date <= ?))
       AND t.reminder_sent_at IS NULL AND ${scope.sql}
     ORDER BY t.due_date ASC LIMIT 100`,
    [orgId, nowSql(), windowDate, ...scope.params],
  );
  res.json({ reminders: rows, externalMessagingConfigured: false });
});

router.post('/planning/reminders/send', requirePermission('planning.manage'), async (req, res) => {
  const windowDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const organizationId = req.authUser!.organizationId;
  if (!organizationId) {
    res.json({ sent: 0, externalMessagingConfigured: false });
    return;
  }
  const readable = await getReadableEventIds(req.authUser!, organizationId);
  if (readable.length === 0) {
    res.json({ sent: 0, externalMessagingConfigured: false });
    return;
  }
  const scope = idInClause('t.event_id', readable);
  const rows = await query<any>(
    `SELECT t.*, e.title AS event_title FROM event_tasks t INNER JOIN events e ON e.id = t.event_id
     WHERE t.organization_id = ? AND t.status != 'done' AND t.reminder_sent_at IS NULL
       AND ((t.reminder_at IS NOT NULL AND t.reminder_at <= ?) OR (t.due_date IS NOT NULL AND t.due_date <= ?))
       AND ${scope.sql}
     LIMIT 100`,
    [organizationId, nowSql(), windowDate, ...scope.params],
  );
  let sent = 0;
  for (const task of rows) {
    const recipients = new Set<number>([task.assigned_to, task.created_by].filter(Boolean).map(Number));
    if (organizationId) {
      const team = await query<{ user_id: number }>(
        "SELECT user_id FROM event_team_members WHERE event_id = ? AND status = 'active'",
        [task.event_id],
      ).catch(() => [] as { user_id: number }[]);
      team.forEach((m) => recipients.add(Number(m.user_id)));
    }
    for (const userId of recipients) {
      await deliverNotification({
        userId,
        organizationId,
        type: 'task_deadline',
        title: 'Task deadline reminder',
        message: `${task.title} for ${task.event_title} is due${task.due_date ? ` on ${task.due_date}` : ' soon'}.`,
        linkUrl: `/dashboard/planner?eventId=${task.event_id}`,
      });
      sent += 1;
    }
    await execute('UPDATE event_tasks SET reminder_sent_at = ?, updated_at = ? WHERE id = ?', [nowSql(), nowSql(), task.id]);
  }
  res.json({ sent, externalMessagingConfigured: false });
});

export default router;
