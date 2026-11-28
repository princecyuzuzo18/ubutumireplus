import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity,
  Bell,
  Calendar,
  CheckCircle2,
  Mail,
  Palette,
  PlusCircle,
  QrCode,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

type EventFilter = 'all' | 'upcoming' | 'ongoing' | 'completed' | 'draft' | 'archived';
const EVENT_FILTERS: EventFilter[] = ['all', 'upcoming', 'ongoing', 'completed', 'draft', 'archived'];

export function OverviewPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const h = t.dashboard.home;
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');

  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiRequest<any>('/api/analytics/overview'),
  });

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', eventFilter],
    queryFn: () => apiRequest<{ events: EventItem[] }>(`/api/events?status=${eventFilter}`),
  });

  const { data: notificationsData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ notifications: any[] }>('/api/notifications'),
  });

  const kpis = overview?.kpis || {};
  const events = eventsData?.events || [];
  const notifications = notificationsData?.notifications || [];
  const fmt = (value: unknown) => Number(value ?? 0).toLocaleString();

  const rsvpLabels: Record<string, string> = {
    Accepted: h.acceptedShort,
    Declined: h.declined,
    Maybe: h.maybeRsvps,
    Pending: h.pendingRsvps,
  };
  const rsvpDist = (overview?.rsvpDistribution || [])
    .filter((d: any) => Number(d.value) > 0)
    .map((d: any) => ({ ...d, name: rsvpLabels[d.name] || d.name }));
  const eventComparison = overview?.eventComparison || [];
  const recentActivities = overview?.recentActivities || [];

  const activityLabels = h.activityLabels as Record<string, string>;
  const activityLabel = (action: string) => activityLabels[action] || action.replace(/[._]/g, ' ');

  const filterLabels: Record<EventFilter, string> = {
    all: h.all,
    upcoming: h.upcoming,
    ongoing: h.ongoing,
    completed: h.completed,
    draft: h.draft,
    archived: h.archived,
  };

  const quickActions = [
    { to: '/dashboard/events/new', label: h.newEvent, hint: h.newEventHint, icon: Calendar },
    { to: '/dashboard/designer', label: h.designCard, hint: h.designHint, icon: Palette },
    { to: '/dashboard/guests', label: h.importGuests, hint: h.importHint, icon: Users },
    { to: '/dashboard/checkin', label: h.scanGate, hint: h.scanHint, icon: QrCode },
  ];

  const primaryCards = [
    {
      label: h.totalEvents,
      value: isLoading ? '—' : fmt(kpis.totalEvents),
      helper: `${fmt(kpis.activeEvents)} ${h.activePublished}`,
      icon: <Calendar className="w-4 h-4 text-[#172554]" />,
      accent: 'navy' as const,
    },
    {
      label: h.totalGuests,
      value: isLoading ? '—' : fmt(kpis.totalGuests),
      helper: `${fmt(kpis.invitationsGenerated)} ${h.invitationsGenerated}`,
      icon: <Users className="w-4 h-4 text-[#9A7B2C]" />,
      accent: 'gold' as const,
    },
    {
      label: h.acceptedRsvps,
      value: isLoading ? '—' : fmt(kpis.acceptedRsvps),
      helper: `${fmt(kpis.pendingRsvps)} ${h.pending} · ${fmt(kpis.declinedRsvps)} ${h.declined}`,
      icon: <CheckCircle2 className="w-4 h-4 text-[#124B3A]" />,
      accent: 'emerald' as const,
    },
    {
      label: h.checkedInAttendance,
      value: isLoading ? '—' : fmt(kpis.checkedIn),
      helper: `${fmt(kpis.invitationsOpened)} ${h.opened} · ${fmt(kpis.invitationsSent)} ${h.sent}`,
      icon: <QrCode className="w-4 h-4 text-[#172554]" />,
      accent: 'navy' as const,
    },
  ];

  const secondaryBreakdown = [
    { label: h.activeEvents, value: kpis.activeEvents },
    { label: h.draftEvents, value: kpis.draftEvents },
    { label: h.todayEvents, value: kpis.todayEvents },
    { label: h.invitationsGenerated, value: kpis.invitationsGenerated },
    { label: h.invitationsSent, value: kpis.invitationsSent },
    { label: h.deliveredInvitations, value: kpis.deliveredInvitations },
    { label: h.invitationsOpened, value: kpis.invitationsOpened },
    { label: h.acceptedShort, value: kpis.acceptedRsvps },
    { label: h.declinedRsvps, value: kpis.declinedRsvps },
    { label: h.maybeRsvps, value: kpis.maybeRsvps },
    { label: h.pendingRsvps, value: kpis.pendingRsvps },
    { label: h.expectedAttendance, value: kpis.expectedAttendance },
    { label: h.actualAttendance, value: kpis.actualAttendance },
    { label: h.checkInRate, value: kpis.checkInPercentage, suffix: '%' },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={h.eyebrow}
        title={`${h.welcomeBack}, ${user?.firstName || h.organizer}`}
        subtitle={h.subtitle}
        actions={
          <>
            <Link
              to="/dashboard/onboarding"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white text-[14px] font-semibold text-[#172554] hover:bg-[#FAF8F2] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
              {h.setupWizard}
            </Link>
            <Link
              to="/dashboard/events/new"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-[#172554] text-white text-[14px] font-semibold hover:bg-[#0F1B3D] transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              {h.createEvent}
            </Link>
          </>
        }
      />

      {/* Quick Actions */}
      <section aria-label={h.quickActions} className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {quickActions.map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.to}
              to={q.to}
              className="bg-white rounded-xl border border-[#E5E7EB] px-4 py-3.5 flex items-center gap-3 hover:border-[#D4AF37] hover:bg-[#FAF8F2]/50 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#FAF8F2] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[#172554]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#172554] truncate">{q.label}</div>
                <div className="text-[12px] text-[#6B7280] truncate">{q.hint}</div>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Primary Statistics Grid — every value comes from /api/analytics/overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryCards.map((card) => (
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

      {/* Detailed invitation, RSVP and attendance funnel */}
      <section className="bg-white rounded-xl border border-[#E5E7EB] p-4 sm:p-5">
        <h2 className="text-[16px] font-semibold text-[#172554]">{h.funnelTitle}</h2>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {secondaryBreakdown.map((item) => (
            <div key={item.label} className="border-l-2 border-[#E5E7EB] pl-3">
              <div className="text-[12px] text-[#6B7280]">{item.label}</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#172554] tabular-nums">
                {isLoading ? '—' : `${fmt(item.value)}${item.suffix || ''}`}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#172554]">{h.rsvpDistribution}</h2>
            <Send className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
          </div>
          <div className="h-60 mt-4">
            {rsvpDist.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={rsvpDist} dataKey="value" nameKey="name" innerRadius={48} outerRadius={82} paddingAngle={3}>
                    {rsvpDist.map((entry: any) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-[13px] text-[#6B7280] text-center px-4">
                {h.rsvpEmpty}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#172554]">{h.eventComparison}</h2>
            <Users className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
          </div>
          <div className="h-60 mt-4">
            {eventComparison.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventComparison}>
                  <XAxis dataKey="title" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip />
                  <Bar dataKey="guests" name={h.totalGuests} fill="#172554" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="accepted" name={h.acceptedShort} fill="#D4AF37" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="checkedIn" name={h.checkedInAttendance} fill="#124B3A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-[13px] text-[#6B7280] text-center px-4">
                {h.comparisonEmpty}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming events, notifications and recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
            <h2 className="text-[16px] font-semibold text-[#172554]">{h.upcomingEvents}</h2>
            <div className="flex items-center gap-1 bg-[#F5F6FA] p-1 rounded-lg overflow-x-auto border border-[#E5E7EB]">
              {EVENT_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEventFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors ${
                    eventFilter === st ? 'bg-[#172554] text-white' : 'text-[#6B7280] hover:text-[#172554]'
                  }`}
                >
                  {filterLabels[st]}
                </button>
              ))}
            </div>
          </div>

          {events.length === 0 ? (
            <div className="py-6">
              <EmptyState
                icon={<Mail className="w-5 h-5 text-[#9A7B2C]" />}
                title={h.noEvents}
                description={h.noEventsDesc}
                action={
                  <Link
                    to="/dashboard/events/new"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#172554] text-white text-[13px] font-semibold hover:bg-[#0F1B3D]"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {h.createFirstEvent}
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {events.map((ev) => (
                <div key={ev.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/dashboard/events/${ev.id}/edit`}
                        className="text-[15px] font-semibold text-[#172554] hover:underline truncate"
                      >
                        {ev.title}
                      </Link>
                      <Badge
                        tone={ev.status === 'published' ? 'success' : ev.status === 'archived' ? 'neutral' : 'warning'}
                        className="uppercase text-[11px]"
                      >
                        {ev.status}
                      </Badge>
                    </div>
                    <div className="text-[13px] text-[#6B7280] mt-0.5 tabular-nums">
                      {ev.event_date} · {ev.venue_name}
                    </div>
                  </div>
                  <div className="text-right text-[13px] tabular-nums shrink-0">
                    <div className="font-semibold text-[#172554]">
                      {fmt(ev.guest_count)} {h.guestsShort}
                    </div>
                    <div className="text-[#124B3A] font-medium">
                      {fmt(ev.accepted_count)} {h.acceptedShort}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Notifications Preview */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h2 className="text-[16px] font-semibold text-[#172554] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                {h.notifications}
              </h2>
              <Link to="/dashboard/notifications" className="text-[12px] font-semibold text-[#172554] hover:underline">
                {h.viewAll}
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="py-6 text-[13px] text-[#6B7280] text-center">{h.noNotifications}</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E5E7EB]">
                {notifications.slice(0, 4).map((n: any) => (
                  <li key={n.id} className="py-2.5 text-[13px]">
                    <div className="font-semibold text-[#172554]">{n.title}</div>
                    <p className="text-[#6B7280] text-[12px] mt-0.5 line-clamp-2">{n.message}</p>
                    <div className="text-[11px] text-[#6B7280] mt-1 tabular-nums">{n.created_at}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recent Activity */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h2 className="text-[16px] font-semibold text-[#172554] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                {h.recentActivity}
              </h2>
              <Link to="/dashboard/analytics" className="text-[12px] font-semibold text-[#172554] hover:underline">
                {h.analytics}
              </Link>
            </div>
            {recentActivities.length === 0 ? (
              <p className="py-6 text-[13px] text-[#6B7280] text-center">{h.noActivity}</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E5E7EB]">
                {recentActivities.slice(0, 5).map((act: any) => (
                  <li key={act.id} className="py-2.5 text-[13px] flex items-center justify-between gap-2">
                    <span className="font-medium text-[#172554] truncate">{activityLabel(act.action)}</span>
                    <span className="text-[11px] font-mono text-[#6B7280] tabular-nums shrink-0">{act.created_at}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
