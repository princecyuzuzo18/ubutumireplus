import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { reminderStrings } from '../../locales/reminders';
import { apiRequest } from '../../services/api';
import type { EventItem, Language } from '../../types';

type Channel = 'email' | 'sms' | 'whatsapp' | 'in_app';

interface Schedule {
  id: number;
  code: string;
  labelEn: string;
  labelRw: string;
  audience: 'guest' | 'organizer';
  channel: Channel;
  offsetDays: number;
  sendTime: string;
  enabled: boolean;
  subjectEn: string;
  subjectRw: string;
  bodyEn: string;
  bodyRw: string;
}

interface ReminderJob {
  id: number;
  invitation_id: number | null;
  type_code: string;
  audience: string;
  channel: Channel;
  recipient: string;
  language: string;
  status: string;
  attempts: number;
  max_attempts: number;
  provider: string | null;
  provider_reference: string | null;
  last_error: string | null;
  due_at: string;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

interface ReminderSummary {
  summary: Record<string, number>;
  attempts: number;
}

const CHANNELS: Channel[] = ['email', 'sms', 'whatsapp', 'in_app'];
const STATUS_TONES: Record<string, BadgeTone> = {
  queued: 'neutral', processing: 'warning', sent: 'navy',
  delivered: 'success', failed: 'danger', cancelled: 'neutral',
};
const SUMMARY_KEYS = ['queued', 'sent', 'delivered', 'failed', 'cancelled', 'attempts'] as const;

function formatDue(value: string, timeZone: string, lang: Language): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '-';
  const locale = lang === 'rw' ? 'rw-RW' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString(locale);
  }
}

export function ReminderSettingsPage() {
  const { lang } = useLanguage();
  const strings = reminderStrings(lang);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Schedule>>({});
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState('');
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [queueing, setQueueing] = useState(false);

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const eventsData = eventsQuery.data;
  const events = eventsData?.events || [];
  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const selectedEvent = events.find((event) => String(event.id) === selectedEventId);
  const timeZone = (selectedEvent as any)?.timezone || 'Africa/Kigali';

  const schedulesQuery = useQuery({
    queryKey: ['reminder-schedules', selectedEventId],
    queryFn: () => apiRequest<{ schedules: Schedule[] }>(
      `/api/reminders/events/${selectedEventId}/reminders/schedules`,
    ),
    enabled: Boolean(selectedEventId),
  });
  const summaryQuery = useQuery({
    queryKey: ['reminder-summary', selectedEventId],
    queryFn: () => apiRequest<ReminderSummary>(`/api/reminders/events/${selectedEventId}/reminders/summary`),
    enabled: Boolean(selectedEventId),
  });
  const jobsQuery = useQuery({
    queryKey: ['reminder-jobs', selectedEventId, jobStatus],
    queryFn: () => apiRequest<{ jobs: ReminderJob[] }>(
      `/api/reminders/events/${selectedEventId}/reminders/jobs?status=${encodeURIComponent(jobStatus)}&limit=100`,
    ),
    enabled: Boolean(selectedEventId),
  });

  useEffect(() => {
    if (schedulesQuery.data?.schedules) {
      setDrafts(Object.fromEntries(schedulesQuery.data.schedules.map((row) => [row.code, row])));
    }
  }, [schedulesQuery.data]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['reminder-schedules', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['reminder-summary', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['reminder-jobs', selectedEventId] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const updateDraft = (code: string, patch: Partial<Schedule>) => {
    setDrafts((current) => {
      const base = current[code] || schedulesQuery.data?.schedules.find((row) => row.code === code);
      if (!base) return current;
      return { ...current, [code]: { ...base, ...patch } };
    });
  };

  const saveSchedule = async (schedule: Schedule) => {
    const draft = drafts[schedule.code] || schedule;
    setSavingCode(schedule.code);
    try {
      await apiRequest(`/api/reminders/events/${selectedEventId}/reminders/schedules/${encodeURIComponent(schedule.code)}`, {
        method: 'PUT',
        body: JSON.stringify({
          enabled: Boolean(draft.enabled),
          channel: draft.channel,
          offsetDays: Number(draft.offsetDays),
          sendTime: draft.sendTime,
          subjectEn: draft.subjectEn,
          subjectRw: draft.subjectRw,
          bodyEn: draft.bodyEn,
          bodyRw: draft.bodyRw,
        }),
      });
      showToast(strings.savedToast, 'success');
      setExpandedCode(null);
      refresh();
    } catch (error: any) {
      showToast(error.message, 'error');
    } finally {
      setSavingCode(null);
    }
  };

  const queueJobs = async () => {
    if (!selectedEventId) return;
    setQueueing(true);
    try {
      await apiRequest(`/api/reminders/events/${selectedEventId}/reminders/queue`, {
        method: 'POST', body: '{}',
      });
      showToast(strings.queuedToast, 'success');
      refresh();
    } catch (error: any) {
      showToast(error.message, 'error');
    } finally {
      setQueueing(false);
    }
  };

  const schedules = schedulesQuery.data?.schedules || [];
  const jobs = jobsQuery.data?.jobs || [];
  const summary = summaryQuery.data?.summary || {};
  const attempts = Number(summaryQuery.data?.attempts || 0);
  const isLoading = events.length > 0 ? false : Boolean(eventsQuery.isLoading || schedulesQuery.isLoading);

  const timingLabel = (schedule: Schedule) => {
    if (schedule.offsetDays === 0) return strings.sameDay;
    if (schedule.offsetDays < 0) return `${Math.abs(schedule.offsetDays)} ${strings.daysBefore}`;
    return `${schedule.offsetDays} ${strings.daysAfter}`;
  };

  return (
    <div className="space-y-6 max-w-7xl">
      <PageHeader
        eyebrow={strings.eyebrow}
        title={strings.title}
        subtitle={strings.subtitle}
        actions={
          <>
            <select
              value={selectedEventId}
              onChange={(event) => { setSelectedEventId(event.target.value); setExpandedCode(null); }}
              aria-label={strings.selectEvent}
              className="min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px] font-medium"
            >
              {events.length === 0 && <option value="">{strings.noEvents}</option>}
              {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
            <Button size="sm" variant="gold" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={queueJobs} loading={queueing} disabled={!selectedEventId}>
              {queueing ? strings.queueing : strings.queueButton}
            </Button>
          </>
        }
      />

      {!selectedEventId ? (
        <EmptyState icon={<AlarmClock className="w-6 h-6 text-brand-gold-deep" />} title={strings.noEvents} description={strings.schedulesSubtitle} />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {SUMMARY_KEYS.map((key) => {
              const value = key === 'attempts' ? attempts : Number(summary[key] || 0);
              const label = key === 'attempts' ? strings.attempts : (strings as any)[key];
              return (
                <div key={key} className="bg-white rounded-xl border border-brand-line p-4">
                  <div className="text-[12px] text-brand-muted">{label}</div>
                  <div className="mt-1 font-mono text-xl font-bold text-brand-navy tabular-nums">{value}</div>
                </div>
              );
            })}
          </div>

          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-3">
            <div>
              <h2 className="type-card text-brand-navy">{strings.schedulesTitle}</h2>
              <p className="mt-1 text-[12px] text-brand-muted">{strings.schedulesSubtitle}</p>
            </div>
            {schedulesQuery.isError ? (
              <p className="text-[13px] text-red-700">{strings.loadError}</p>
            ) : isLoading ? (
              <LoadingState message={strings.loadError} compact />
            ) : schedules.length === 0 ? (
              <p className="text-[13px] text-brand-muted">{strings.noSchedules}</p>
            ) : schedules.map((schedule) => {
              const draft = drafts[schedule.code] || schedule;
              const expanded = expandedCode === schedule.code;
              const label = lang === 'rw' ? schedule.labelRw : schedule.labelEn;
              return (
                <div key={schedule.id} className="rounded-lg border border-brand-line overflow-hidden">
                  <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-brand-ivory/60">
                    <button
                      type="button"
                      onClick={() => setExpandedCode(expanded ? null : schedule.code)}
                      className="flex items-center gap-2 text-left font-semibold text-[14px] text-brand-navy cursor-pointer min-h-[36px]"
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      {label}
                    </button>
                    <Badge tone={schedule.audience === 'guest' ? 'gold' : 'navy'}>
                      {schedule.audience === 'guest' ? strings.guestAudience : strings.organizerAudience}
                    </Badge>
                    <Badge tone={schedule.enabled ? 'success' : 'neutral'}>
                      {schedule.enabled ? strings.enabled : strings.cancelled}
                    </Badge>
                    <span className="text-[12px] text-brand-muted">{draft.channel} · {timingLabel(draft)} · {draft.sendTime}</span>
                  </div>
                  {expanded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4">
                      <label className="flex items-center gap-2 text-[13px] cursor-pointer sm:col-span-2">
                        <input type="checkbox" checked={Boolean(draft.enabled)} onChange={(e) => updateDraft(schedule.code, { enabled: e.target.checked })} />
                        {strings.enabled}
                      </label>
                      <div>
                        <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.channel}</label>
                        <select
                          value={draft.channel}
                          onChange={(e) => updateDraft(schedule.code, { channel: e.target.value as Channel })}
                          className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
                        >
                          {CHANNELS.map((channel) => <option key={channel} value={channel}>{channel}</option>)}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.timing}</label>
                          <input
                            type="number"
                            min={-365}
                            max={365}
                            value={draft.offsetDays}
                            onChange={(e) => updateDraft(schedule.code, { offsetDays: Number(e.target.value) })}
                            className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.sendTime}</label>
                          <input
                            type="time"
                            value={draft.sendTime}
                            onChange={(e) => updateDraft(schedule.code, { sendTime: e.target.value })}
                            className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.subjectEn}</label>
                        <input value={draft.subjectEn} onChange={(e) => updateDraft(schedule.code, { subjectEn: e.target.value })} className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]" />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.subjectRw}</label>
                        <input value={draft.subjectRw} onChange={(e) => updateDraft(schedule.code, { subjectRw: e.target.value })} className="w-full min-h-[40px] px-3 rounded-lg border border-brand-line text-[13px]" />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.bodyEn}</label>
                        <textarea rows={3} value={draft.bodyEn} onChange={(e) => updateDraft(schedule.code, { bodyEn: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-brand-line text-[13px]" />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-brand-muted mb-1">{strings.bodyRw}</label>
                        <textarea rows={3} value={draft.bodyRw} onChange={(e) => updateDraft(schedule.code, { bodyRw: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-brand-line text-[13px]" />
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <Button size="sm" variant="primary" loading={savingCode === schedule.code} onClick={() => saveSchedule(schedule)}>
                          {savingCode === schedule.code ? strings.saving : strings.save}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setExpandedCode(null)}>{strings.close}</Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <section className="bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="type-card text-brand-navy">{strings.jobsTitle}</h2>
                <p className="mt-1 text-[12px] text-brand-muted">{strings.jobsSubtitle}</p>
              </div>
              <select
                value={jobStatus}
                onChange={(e) => setJobStatus(e.target.value)}
                aria-label={strings.status}
                className="min-h-[40px] px-3 rounded-lg border border-brand-line bg-white text-[13px]"
              >
                <option value="">{strings.allStatuses}</option>
                {Object.keys(STATUS_TONES).map((status) => (
                  <option key={status} value={status}>{(strings as any)[status] || status}</option>
                ))}
              </select>
            </div>
            <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">{strings.honestNote}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[12px]">
                <thead className="text-brand-muted uppercase tracking-wider">
                  <tr>
                    <th className="py-2 pr-3">{strings.recipient}</th>
                    <th className="py-2 pr-3">{strings.reminder}</th>
                    <th className="py-2 pr-3">{strings.channel}</th>
                    <th className="py-2 pr-3">{strings.status}</th>
                    <th className="py-2 pr-3">{strings.retryCount}</th>
                    <th className="py-2 pr-3">{strings.dueAt}</th>
                    <th className="py-2">{strings.lastError}</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id} className="border-t border-brand-line align-top">
                      <td className="py-2.5 pr-3 font-medium text-brand-navy">{job.recipient}</td>
                      <td className="py-2.5 pr-3">{job.type_code}</td>
                      <td className="py-2.5 pr-3">{job.channel}</td>
                      <td className="py-2.5 pr-3"><Badge tone={STATUS_TONES[job.status] || 'neutral'}>{(strings as any)[job.status] || job.status}</Badge></td>
                      <td className="py-2.5 pr-3 tabular-nums">{job.attempts}/{job.max_attempts}</td>
                      <td className="py-2.5 pr-3 tabular-nums">{formatDue(job.due_at, timeZone, lang)}</td>
                      <td className="py-2.5 text-red-700">{job.last_error || '-'}</td>
                    </tr>
                  ))}
                  {jobs.length === 0 && (
                    <tr><td colSpan={7} className="py-6 text-center text-brand-muted">{strings.noJobs}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
