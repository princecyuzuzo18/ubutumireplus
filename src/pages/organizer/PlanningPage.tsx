import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { AlarmClock, CheckCircle2, Circle, Plus, Send, Trash2, Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

export function PlanningPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const eventId = Number(params.get('eventId') || 0);
  const [task, setTask] = useState({ title: '', description: '', dueDate: tomorrow(), priority: 'medium', status: 'todo' });
  const [expense, setExpense] = useState({ title: '', amount: 0, categoryId: '' });
  const [budget, setBudget] = useState({ name: '', allocatedAmount: 0 });
  const [templateName, setTemplateName] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];
  const selectedEventId = eventId || events[0]?.id || 0;

  const planningQuery = useQuery({
    queryKey: ['planning', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/events/${selectedEventId}/planning`),
    enabled: selectedEventId > 0,
  });
  const remindersQuery = useQuery({
    queryKey: ['planning-reminders'],
    queryFn: () => apiRequest<any>('/api/planning/reminders'),
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['planning', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['planning-reminders'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const addTask = async () => {
    if (!task.title.trim()) return;
    try {
      await apiRequest(`/api/events/${selectedEventId}/planning/tasks`, {
        method: 'POST',
        body: JSON.stringify({ ...task, description: task.description || '' }),
      });
      setTask({ title: '', description: '', dueDate: tomorrow(), priority: 'medium', status: 'todo' });
      showToast('Task added to the checklist.', 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const cycleStatus = async (item: any) => {
    const order = ['todo', 'in_progress', 'blocked', 'done'];
    const next = order[(order.indexOf(item.status) + 1) % order.length];
    try {
      await apiRequest(`/api/events/${selectedEventId}/planning/tasks/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const removeTask = async (id: number) => {
    try {
      await apiRequest(`/api/events/${selectedEventId}/planning/tasks/${id}`, { method: 'DELETE' });
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const addBudget = async () => {
    if (!budget.name.trim()) return;
    try {
      await apiRequest(`/api/events/${selectedEventId}/planning/budget-categories`, { method: 'POST', body: JSON.stringify(budget) });
      setBudget({ name: '', allocatedAmount: 0 });
      showToast('Budget category created.', 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const addExpense = async () => {
    if (!expense.title.trim() || expense.amount <= 0) return;
    try {
      await apiRequest(`/api/events/${selectedEventId}/planning/expenses`, {
        method: 'POST',
        body: JSON.stringify({ ...expense, categoryId: expense.categoryId ? Number(expense.categoryId) : null, expenseDate: tomorrow() }),
      });
      setExpense({ title: '', amount: 0, categoryId: '' });
      showToast('Expense recorded.', 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const saveTemplate = async () => {
    if (!templateName.trim()) return;
    try {
      await apiRequest('/api/planning/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: templateName,
          description: 'Saved from the planner workspace',
          tasks: planningQuery.data?.tasks?.slice(0, 8).map((t: any) => ({
            title: t.title, description: t.description || '', category: t.category,
            priority: t.priority, assignedRole: t.assigned_role, startTime: t.start_time || '', endTime: t.end_time || '',
          })) || [],
        }),
      });
      setTemplateName('');
      showToast('Planning template saved.', 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const applyTemplate = async (templateId: number) => {
    try {
      const res = await apiRequest<{ created: number }>(`/api/events/${selectedEventId}/planning/tasks/from-template`, {
        method: 'POST', body: JSON.stringify({ templateId }),
      });
      showToast(`${res.created} tasks added from template.`, 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  const sendReminders = async () => {
    try {
      const res = await apiRequest<{ sent: number }>('/api/planning/reminders/send', { method: 'POST', body: '{}' });
      showToast(res.sent ? `${res.sent} in-app reminders sent.` : 'No reminders due right now.', 'success');
      refresh();
    } catch (err: any) { showToast(err.message, 'error'); }
  };

  if (eventsQuery.isLoading) return <LoadingState message="Loading planning workspace..." />;

  const data = planningQuery.data;
  const summary = data?.summary || { totalTasks: 0, completedTasks: 0, overdueTasks: 0, allocated: 0, spent: 0 };

  return (
    <div className="space-y-6 max-w-7xl">
      <PageHeader
        eyebrow="Smart Event Planner"
        title="Planning Workspace"
        subtitle="One place for checklists, deadlines, team tasks, the event timeline, budgets and expenses."
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(e) => { setParams({ eventId: e.target.value }); }}
              aria-label="Select event"
              className="min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px] font-medium"
            >
              {events.length === 0 && <option value={0}>No events yet</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
            <Button size="sm" variant="secondary" leftIcon={<Send className="w-3.5 h-3.5" />} onClick={sendReminders}>
              Send reminders
            </Button>
          </>
        }
      />

      {selectedEventId === 0 ? (
        <EmptyState icon={<CheckCircle2 className="w-6 h-6 text-brand-gold-deep" />} title="Create an event first" description="Planning tools become available as soon as you have an event." />
      ) : planningQuery.isLoading ? (
        <LoadingState message="Loading event plan..." />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {[
              ['Tasks', summary.totalTasks], ['Completed', summary.completedTasks],
              ['Overdue', summary.overdueTasks], ['Spent (RWF)', Number(summary.spent).toLocaleString()],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white rounded-xl border border-brand-line p-4">
                <div className="text-[12px] text-brand-muted">{label}</div>
                <div className="mt-1 font-mono text-xl font-bold text-brand-navy tabular-nums">{String(value)}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <section className="xl:col-span-2 bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="type-card text-brand-navy">Task checklist</h2>
                <Badge tone="gold">{summary.completedTasks}/{summary.totalTasks} done</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Input className="sm:col-span-2" label="New task" value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} />
                <Input type="date" label="Deadline" value={task.dueDate} onChange={(e) => setTask({ ...task, dueDate: e.target.value })} />
                <div className="flex items-end gap-2">
                  <select
                    aria-label="Priority"
                    value={task.priority}
                    onChange={(e) => setTask({ ...task, priority: e.target.value })}
                    className="min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[14px] w-full"
                  >
                    <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                  </select>
                  <Button size="sm" variant="gold" onClick={addTask} aria-label="Add task"><Plus className="w-4 h-4" /></Button>
                </div>
              </div>
              <div className="divide-y divide-brand-line">
                {(data?.tasks || []).length === 0 && <p className="text-[13px] text-brand-muted py-3">No tasks yet. Add your first checklist item above.</p>}
                {(data?.tasks || []).map((item: any) => (
                  <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                    <button type="button" onClick={() => cycleStatus(item)} aria-label={`Change status of ${item.title}`} className="shrink-0 cursor-pointer">
                      {item.status === 'done'
                        ? <CheckCircle2 className="w-5 h-5 text-brand-emerald" />
                        : <Circle className={`w-5 h-5 ${item.status === 'blocked' ? 'text-red-500' : 'text-brand-gold-deep'}`} />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className={`text-[14px] font-medium ${item.status === 'done' ? 'line-through text-brand-muted' : 'text-brand-navy'}`}>{item.title}</div>
                      <div className="text-[12px] text-brand-muted">
                        {item.due_date || 'No deadline'} · {item.category} · assigned to {item.assignee_first_name || item.assigned_role || 'no one'}
                      </div>
                    </div>
                    <Badge tone={item.status === 'done' ? 'success' : item.status === 'blocked' ? 'danger' : 'neutral'}>{item.status.replace('_', ' ')}</Badge>
                    <button type="button" onClick={() => removeTask(item.id)} aria-label="Delete task" className="text-brand-muted hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <div className="space-y-5">
              <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
                <h2 className="type-card text-brand-navy flex items-center gap-2"><Wallet className="w-4 h-4 text-brand-gold-deep" /> Budget & expenses</h2>
                <div className="text-[12px] text-brand-muted">
                  Allocated: {Number(summary.allocated).toLocaleString()} RWF · Spent: {Number(summary.spent).toLocaleString()} RWF
                </div>
                <div className="flex gap-2">
                  <Input value={budget.name} placeholder="Budget category" onChange={(e) => setBudget({ ...budget, name: e.target.value })} />
                  <Input type="number" value={budget.allocatedAmount} onChange={(e) => setBudget({ ...budget, allocatedAmount: Number(e.target.value) })} className="w-28" />
                  <Button size="sm" variant="secondary" onClick={addBudget} aria-label="Add budget category"><Plus className="w-4 h-4" /></Button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input value={expense.title} placeholder="Expense title" onChange={(e) => setExpense({ ...expense, title: e.target.value })} />
                  <Input type="number" value={expense.amount} onChange={(e) => setExpense({ ...expense, amount: Number(e.target.value) })} className="sm:w-28" />
                  <select
                    value={expense.categoryId}
                    onChange={(e) => setExpense({ ...expense, categoryId: e.target.value })}
                    aria-label="Budget category"
                    className="min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
                  >
                    <option value="">No category</option>
                    {(data?.budgetCategories || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <Button size="sm" variant="gold" onClick={addExpense}>Record</Button>
                </div>
                <div className="divide-y divide-brand-line max-h-52 overflow-y-auto">
                  {(data?.expenses || []).map((e: any) => (
                    <div key={e.id} className="py-2 flex justify-between gap-2 text-[12px]">
                      <span className="truncate text-brand-navy">{e.title}</span>
                      <span className="font-mono tabular-nums">{Number(e.amount).toLocaleString()} RWF</span>
                    </div>
                  ))}
                  {(data?.expenses || []).length === 0 && <p className="text-[12px] text-brand-muted py-2">No expenses recorded.</p>}
                </div>
              </section>

              <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
                <h2 className="type-card text-brand-navy flex items-center gap-2"><AlarmClock className="w-4 h-4 text-brand-gold-deep" /> Reminders & templates</h2>
                <div className="text-[12px] text-brand-muted">{remindersQuery.data?.reminders?.length || 0} reminders due. In-app only until a messaging provider is configured.</div>
                <div className="flex gap-2">
                  <Input value={templateName} placeholder="Save current tasks as template" onChange={(e) => setTemplateName(e.target.value)} />
                  <Button size="sm" variant="secondary" onClick={saveTemplate}>Save</Button>
                </div>
                <div className="space-y-2">
                  {(data?.templates || []).map((tpl: any) => (
                    <div key={tpl.id} className="flex items-center justify-between gap-2 rounded-lg bg-brand-ivory p-2.5">
                      <div className="min-w-0"><div className="text-[13px] font-semibold text-brand-navy truncate">{tpl.name}</div><div className="text-[11px] text-brand-muted">{tpl.tasks?.length || 0} tasks</div></div>
                      <Button size="sm" variant="outline" onClick={() => applyTemplate(tpl.id)}>Apply</Button>
                    </div>
                  ))}
                  {(data?.templates || []).length === 0 && <p className="text-[12px] text-brand-muted">No saved templates yet.</p>}
                </div>
              </section>
            </div>
          </div>

          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6">
            <h2 className="type-card text-brand-navy">Event timeline</h2>
            <div className="mt-4 space-y-2">
              {(data?.timeline || []).length === 0 && <p className="text-[13px] text-brand-muted">Add deadlines or programme sessions to build your timeline.</p>}
              {(data?.timeline || []).map((item: any) => (
                <div key={`${item.kind}-${item.id}`} className="flex items-start gap-3 rounded-lg border border-brand-line px-3 py-2 text-[13px]">
                  <span className="font-mono text-brand-gold-deep w-20 shrink-0 tabular-nums">{item.date || 'Event day'} {item.time || ''}</span>
                  <span className="text-brand-navy font-medium">{item.title}</span>
                  <Badge tone={item.kind === 'task' ? 'gold' : 'neutral'}>{item.kind}</Badge>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
