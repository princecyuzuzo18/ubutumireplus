import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Copy,
  FileText,
  Globe2,
  Mail,
  QrCode,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Select } from '../../components/ui/Select';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';
import { formatEventDateTime, zonedDateTimeToDate } from '../../utils/timezone';

interface CommandData {
  event: any;
  invitation: Record<string, number>;
  capacity: { max: number; expected: number; checkedIn: number };
  groups: Array<{ name: string; count: number }>;
  programme: Array<{ id: number; title: string; start_time: string; end_time: string | null; location: string | null }>;
  tasks: { totalTasks: number; completedTasks: number; overdueTasks: number };
  deadlines: Array<{ id: number; title: string; due_date: string; status: string; priority: string }>;
  budget: { allocated: number; spent: number; remaining: number; currencies: string[] };
  contributions: { contributionCount: number; verifiedTotal: number; pendingTotal: number; currencies: string[] };
  delivery: {
    status: Array<{ status: string; count: number }>;
    recent: Array<{ channel: string; status: string; created_at: string; first_name: string; last_name: string }>;
  };
  team: Array<{ id: number; role: string; status: string; invited_email: string | null; first_name: string | null; last_name: string | null }>;
  activity: Array<{ id: number; action: string; created_at: string; entity_type: string }>;
  notifications: Array<{ id: number; title: string; message: string; created_at: string; is_read: number }>;
  generatedAt: string;
}

const STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'warning',
  published: 'success',
  completed: 'navy',
  archived: 'neutral',
};

const DELIVERY_COLORS: Record<string, string> = {
  sent: '#172554',
  delivered: '#124B3A',
  prepared: '#D4AF37',
  failed: '#A85D70',
};

interface Countdown {
  ended: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function useCountdown(date: string, time: string, zone: string): Countdown | null {
  const target = useMemo(() => zonedDateTimeToDate(date, time, zone), [date, time, zone]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!target) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  if (!target) return null;
  const remaining = target.getTime() - now;
  if (remaining <= 0) return { ended: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  const seconds = Math.floor(remaining / 1000);
  return {
    ended: false,
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
  };
}

function Panel({
  title,
  children,
  empty,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  empty?: string | null;
  aside?: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 min-w-0">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-[15px] font-semibold text-brand-navy">{title}</h2>
        {aside}
      </div>
      {empty ? <p className="text-[13px] text-brand-muted py-2">{empty}</p> : children}
    </section>
  );
}

function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between text-[12px] text-brand-muted">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{pct}%</span>
      </div>
      <div
        className="mt-1 h-2 rounded-full bg-brand-beige overflow-hidden"
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-brand-navy rounded-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CommandCenterPage() {
  const { t, lang } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const label = t.commandCenter;
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [duplicating, setDuplicating] = useState(false);

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];

  const filteredEvents = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return events.filter((event) => {
      if (status !== 'all' && event.status !== status) return false;
      if (fromDate && event.event_date < fromDate) return false;
      if (toDate && event.event_date > toDate) return false;
      if (needle && !`${event.title} ${event.venue_name} ${event.slug}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [events, search, status, fromDate, toDate]);

  const urlEventId = Number(searchParams.get('eventId'));
  const selected =
    events.find((event) => event.id === urlEventId) ||
    filteredEvents[0] ||
    events[0] ||
    null;
  const selectedId = selected?.id || 0;

  const commandQuery = useQuery({
    queryKey: ['command-center', selectedId],
    queryFn: () => apiRequest<CommandData>(`/api/analytics/events/${selectedId}/command-center`),
    enabled: selectedId > 0,
  });

  const data = commandQuery.data;
  const countdown = useCountdown(
    data?.event?.event_date || selected?.event_date || '',
    data?.event?.start_time || selected?.start_time || '12:00',
    data?.event?.timezone || selected?.timezone || 'Africa/Kigali',
  );

  const numberFormat = lang === 'rw' ? 'rw-RW' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  const fmt = (value: unknown) => Number(value || 0).toLocaleString(numberFormat);
  const money = (value: unknown, currencies: string[] = []) =>
    `${fmt(value)}${currencies.length ? ` ${currencies[0]}` : ''}`;

  const selectEvent = (id: number) => setSearchParams(id ? { eventId: String(id) } : {});

  const duplicate = async () => {
    if (!selectedId || duplicating) return;
    setDuplicating(true);
    try {
      await apiRequest(`/api/events/${selectedId}/duplicate`, { method: 'POST' });
      showToast(label.duplicatesHint, 'success');
      navigate('/dashboard/events');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDuplicating(false);
    }
  };

  if (eventsQuery.isLoading) return <LoadingState message={t.common.loading} />;
  if (eventsQuery.isError) {
    return (
      <ErrorState
        title={t.common.noData}
        message={(eventsQuery.error as Error)?.message}
        onRetry={() => eventsQuery.refetch()}
      />
    );
  }
  if (events.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={label.eyebrow} title={label.title} subtitle={label.subtitle} />
        <EmptyState
          icon={<Sparkles className="w-5 h-5 text-brand-gold-deep" />}
          title={label.noEventsTitle}
          description={label.noEventsDescription}
          action={
            <Link
              to="/dashboard/events/new"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-navy text-white text-[13px] font-semibold hover:bg-[#0F1B3D]"
            >
              <CalendarDays className="w-4 h-4" /> {label.createFirst}
            </Link>
          }
        />
      </div>
    );
  }

  const rsvpChart = [
    { name: label.confirmedInvitations, value: Number(data?.invitation?.confirmedInvitations || 0), color: '#124B3A' },
    { name: label.pendingResponses, value: Number(data?.invitation?.pendingResponses || 0), color: '#D4AF37' },
    { name: label.declinedInvitations, value: Number(data?.invitation?.declinedInvitations || 0), color: '#A85D70' },
    { name: label.maybeInvitations, value: Number(data?.invitation?.maybeInvitations || 0), color: '#94A3B8' },
  ].filter((entry) => entry.value > 0);

  const deliveryChart = (data?.delivery?.status || []).map((row) => ({
    name: row.status,
    value: Number(row.count || 0),
    color: DELIVERY_COLORS[row.status] || '#94A3B8',
  }));

  const kpis = [
    {
      label: label.invitedGuests,
      value: fmt(data?.invitation?.totalInvitedGuests),
      helper: label.guestHelper
        .replace('{generated}', fmt(data?.invitation?.invitationsGenerated))
        .replace('{sent}', fmt(data?.invitation?.invitationsSent)),
      icon: <Users className="w-4 h-4" />,
      accent: 'navy' as const,
    },
    {
      label: label.confirmedInvitations,
      value: fmt(data?.invitation?.confirmedInvitations),
      helper: `${fmt(data?.invitation?.openedInvitations)} ${label.openedInvitations}`,
      icon: <CheckCircle2 className="w-4 h-4" />,
      accent: 'emerald' as const,
    },
    {
      label: label.expectedAttendees,
      value: fmt(data?.invitation?.expectedAttendees),
      helper: label.expectedHelper,
      icon: <CalendarDays className="w-4 h-4" />,
      accent: 'gold' as const,
    },
    {
      label: label.pendingResponses,
      value: fmt(data?.invitation?.pendingResponses),
      helper: `${fmt(data?.invitation?.maybeInvitations || 0)} ${label.maybeInvitations.toLowerCase()}`,
      icon: <Clock3 className="w-4 h-4" />,
      accent: 'gold' as const,
    },
    {
      label: label.checkedInGuests,
      value: fmt(data?.invitation?.checkedInGuests),
      helper: label.checkedInHelper,
      icon: <QrCode className="w-4 h-4" />,
      accent: 'navy' as const,
    },
    {
      label: label.guestGroups,
      value: fmt((data?.groups || []).filter((group) => group.name !== 'Unassigned').length),
      helper: `${fmt(data?.invitation?.deliveredInvitations)} delivered`,
      icon: <Mail className="w-4 h-4" />,
      accent: 'emerald' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={label.eyebrow}
        title={label.title}
        subtitle={label.subtitle}
        actions={
          <>
            <Link
              to="/dashboard/reports"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg border border-brand-line bg-white text-[13px] font-semibold text-brand-navy hover:bg-brand-ivory"
            >
              <FileText className="w-4 h-4" /> {label.reports}
            </Link>
            <button
              type="button"
              onClick={() => void duplicate()}
              disabled={duplicating}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg border border-brand-gold/60 bg-brand-ivory text-[13px] font-semibold text-brand-navy hover:bg-brand-beige disabled:opacity-60"
            >
              <Copy className="w-4 h-4" /> {duplicating ? t.common.loading : label.duplicateEvent}
            </button>
          </>
        }
      />

      {/* Event selection with real search, status and date-range filtering */}
      <section className="bg-white rounded-xl border border-brand-line p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select label={label.chooseEvent} value={selectedId} onChange={(e) => selectEvent(Number(e.target.value))}>
            {filteredEvents.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </Select>
          <Input
            label={label.searchEvents}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={label.searchEvents}
          />
          <Select label={label.statusLabel} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">{label.allStatuses}</option>
            {['draft', 'published', 'completed', 'archived'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input label={label.fromLabel} type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input label={label.toLabel} type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
        {filteredEvents.length === 0 && <p className="text-[13px] text-brand-muted">{label.noEventsDescription}</p>}
      </section>

      {commandQuery.isLoading ? (
        <LoadingState message={t.common.loading} />
      ) : commandQuery.isError ? (
        <ErrorState
          title={label.noEventsTitle}
          message={(commandQuery.error as Error)?.message}
          onRetry={() => commandQuery.refetch()}
        />
      ) : data ? (
        <>
          {/* Event status strip */}
          <section className="bg-white rounded-xl border border-brand-line p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-brand-navy truncate">{data.event.title}</h2>
                <Badge tone={STATUS_TONES[data.event.status] || 'neutral'}>{data.event.status}</Badge>
              </div>
              <p className="mt-1 text-[13px] text-brand-muted tabular-nums">
                {formatEventDateTime(data.event.event_date, data.event.start_time, data.event.timezone, lang)} ·{' '}
                {data.event.venue_name}
              </p>
            </div>
            <div className="shrink-0 rounded-lg border border-brand-gold/40 bg-brand-ivory px-4 py-2.5 min-w-[220px]">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-brand-gold-ink">
                {label.countdownLabel}
              </div>
              {countdown ? (
                countdown.ended ? (
                  <div className="mt-1 text-[15px] font-semibold text-brand-navy">{label.ended}</div>
                ) : (
                  <div className="mt-1 grid grid-cols-4 gap-2 text-center tabular-nums">
                    {[
                      [countdown.days, label.days],
                      [countdown.hours, label.hours],
                      [countdown.minutes, label.minutes],
                      [countdown.seconds, label.seconds],
                    ].map(([value, unit]) => (
                      <div key={String(unit)}>
                        <div className="font-mono text-lg font-bold text-brand-navy">{String(value).padStart(2, '0')}</div>
                        <div className="text-[10px] text-brand-muted">{unit}</div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="mt-1 text-[13px] text-brand-muted">{label.noEventsDescription}</div>
              )}
            </div>
          </section>

          {/* Command KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpis.map((card) => (
              <StatisticsCard
                key={card.label}
                label={card.label}
                value={card.value}
                helper={card.helper}
                icon={card.icon}
                accent={card.accent}
              />
            ))}
          </div>

          {/* Funnel, delivery and capacity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Panel title={label.rsvpOverview} empty={rsvpChart.length ? null : t.common.noData}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rsvpChart}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {rsvpChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title={label.deliveryStatus} empty={deliveryChart.length ? null : label.noDelivery}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={deliveryChart} dataKey="value" nameKey="name" innerRadius={40} outerRadius={75}>
                      {deliveryChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title={label.capacityUsed}>
              <ProgressBar
                value={data.capacity.expected}
                max={data.capacity.max}
                label={label.capacityHelper
                  .replace('{expected}', fmt(data.capacity.expected))
                  .replace('{max}', fmt(data.capacity.max))}
              />
              <ProgressBar
                value={data.capacity.checkedIn}
                max={Math.max(1, data.capacity.expected)}
                label={`${label.checkedInGuests} / ${label.expectedAttendees}`}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {(data.groups.length ? data.groups : []).slice(0, 6).map((group) => (
                  <span key={group.name} className="rounded-md bg-brand-ivory border border-brand-line px-2 py-1 text-[11px] text-brand-navy">
                    {group.name}: {fmt(group.count)}
                  </span>
                ))}
              </div>
            </Panel>
          </div>

          {/* Programme and tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title={label.eventProgramme} empty={data.programme.length ? null : label.noProgramme}>
              <ul className="divide-y divide-brand-line">
                {data.programme.map((item) => (
                  <li key={item.id} className="py-2 flex items-center justify-between gap-3 text-[13px]">
                    <span className="font-medium text-brand-text truncate">{item.title}</span>
                    <span className="font-mono text-brand-muted shrink-0 tabular-nums">
                      {item.start_time}
                      {item.location ? ` · ${item.location}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel
              title={label.tasksAndDeadlines}
              empty={data.tasks.totalTasks ? null : label.noTasks}
              aside={
                <span className="text-[12px] text-brand-muted tabular-nums">
                  {fmt(data.tasks.completedTasks)}/{fmt(data.tasks.totalTasks)} · {fmt(data.tasks.overdueTasks)} {label.overdue}
                </span>
              }
            >
              <ProgressBar
                value={data.tasks.completedTasks}
                max={Math.max(1, data.tasks.totalTasks)}
                label={label.tasksAndDeadlines}
              />
              <ul className="mt-3 divide-y divide-brand-line">
                {data.deadlines.map((deadline) => (
                  <li key={deadline.id} className="py-2 flex items-center justify-between gap-3 text-[13px]">
                    <span className="truncate text-brand-text">{deadline.title}</span>
                    <span className="font-mono text-brand-muted shrink-0 tabular-nums">{deadline.due_date}</span>
                  </li>
                ))}
              </ul>
              {data.deadlines.length === 0 && <p className="mt-2 text-[12px] text-brand-muted">{label.noDeadlines}</p>}
            </Panel>
          </div>

          {/* Finance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title={label.budgetOverview} empty={data.budget.allocated || data.budget.spent ? null : label.noBudget}>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  [label.allocated, data.budget.allocated],
                  [label.spent, data.budget.spent],
                  [label.remaining, data.budget.remaining],
                ].map(([name, value]) => (
                  <div key={String(name)} className="rounded-lg bg-brand-ivory p-3">
                    <div className="text-[11px] text-brand-muted">{name}</div>
                    <div className="mt-1 font-mono text-[15px] font-bold text-brand-navy tabular-nums">
                      {money(value, data.budget.currencies)}
                    </div>
                  </div>
                ))}
              </div>
              <ProgressBar value={data.budget.spent} max={Math.max(1, data.budget.allocated)} label={label.spent} />
            </Panel>
            <Panel
              title={label.contributionsOverview}
              empty={data.contributions.contributionCount ? null : label.noContributions}
            >
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  [label.verified, data.contributions.verifiedTotal],
                  [label.pending, data.contributions.pendingTotal],
                  [label.target, data.event.contributionTarget],
                ].map(([name, value]) => (
                  <div key={String(name)} className="rounded-lg bg-brand-ivory p-3">
                    <div className="text-[11px] text-brand-muted">{name}</div>
                    <div className="mt-1 font-mono text-[15px] font-bold text-brand-navy tabular-nums">
                      {money(value, data.contributions.currencies)}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[12px] text-brand-muted">
                {fmt(data.contributions.contributionCount)} {label.records} · {label.pending}: {fmt(data.contributions.pendingTotal)}
              </p>
            </Panel>
          </div>

          {/* Team, activity, notifications and delivery details */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel title={label.teamActivity} empty={data.team.length || data.activity.length ? null : label.noTeam}>
              {data.team.length > 0 && (
                <ul className="divide-y divide-brand-line">
                  {data.team.map((member) => (
                    <li key={member.id} className="py-2 flex items-center justify-between gap-3 text-[13px]">
                      <span className="truncate text-brand-text">
                        {[member.first_name, member.last_name].filter(Boolean).join(' ') || member.invited_email}
                      </span>
                      <span className="text-[11px] text-brand-muted shrink-0">{member.role} · {member.status}</span>
                    </li>
                  ))}
                </ul>
              )}
              {data.activity.length > 0 && (
                <ul className="mt-3 divide-y divide-brand-line border-t border-brand-line pt-2">
                  {data.activity.slice(0, 5).map((row) => (
                    <li key={row.id} className="py-2 flex items-center justify-between gap-3 text-[12px]">
                      <span className="truncate text-brand-text">{row.action}</span>
                      <span className="font-mono text-brand-muted shrink-0 tabular-nums">{row.created_at}</span>
                    </li>
                  ))}
                </ul>
              )}
              {data.team.length === 0 && data.activity.length === 0 && (
                <p className="text-[12px] text-brand-muted">{label.noActivity}</p>
              )}
            </Panel>
            <Panel
              title={label.recentNotifications}
              empty={data.notifications.length || data.delivery.recent.length ? null : label.noNotifications}
            >
              {data.notifications.length > 0 && (
                <ul className="divide-y divide-brand-line">
                  {data.notifications.map((note) => (
                    <li key={note.id} className="py-2 text-[13px]">
                      <div className="font-medium text-brand-text">{note.title}</div>
                      <div className="text-[12px] text-brand-muted truncate">{note.message}</div>
                    </li>
                  ))}
                </ul>
              )}
              {data.delivery.recent.length > 0 && (
                <div className="mt-3 border-t border-brand-line pt-3">
                  <h3 className="text-[12px] font-semibold text-brand-navy">{label.invitationDelivery}</h3>
                  <ul className="mt-1 divide-y divide-brand-line">
                    {data.delivery.recent.map((row, index) => (
                      <li key={`${row.created_at}-${index}`} className="py-1.5 flex items-center justify-between gap-3 text-[12px]">
                        <span className="truncate text-brand-text">
                          {[row.first_name, row.last_name].filter(Boolean).join(' ')} · {row.channel}
                        </span>
                        <span className="text-brand-muted shrink-0">{row.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(!data.notifications.length && !data.delivery.recent.length) && (
                <p className="text-[12px] text-brand-muted">{label.noNotifications}</p>
              )}
            </Panel>
          </div>

          <div className="flex flex-wrap gap-3 text-[13px]">
            <Link
              to={`/dashboard/events/${selectedId}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line px-3 py-2 font-medium text-brand-navy hover:bg-brand-ivory"
            >
              <CalendarDays className="w-4 h-4" /> {label.manageEvent}
            </Link>
            {selected?.privacy === 'public' && (
              <Link
                to={`/event/${selected.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-gold/50 bg-brand-ivory px-3 py-2 font-medium text-brand-navy hover:bg-brand-beige"
              >
                <Globe2 className="w-4 h-4" /> {label.viewEvent}
              </Link>
            )}
            <Link
              to="/dashboard/reports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line px-3 py-2 font-medium text-brand-navy hover:bg-brand-ivory"
            >
              <Wallet className="w-4 h-4" /> {label.openingReport}
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
