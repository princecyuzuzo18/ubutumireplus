import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, Mail, Plus, Trash2, UsersRound } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

export function EventTeamPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState({ email: '', role: 'event_manager' });
  const [copied, setCopied] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: any[] }>('/api/events?status=all'),
  });
  const events = eventsQuery.data?.events || [];
  const eventId = Number(params.get('eventId') || 0) || events[0]?.id || 0;

  const teamQuery = useQuery({
    queryKey: ['event-team', eventId],
    queryFn: () => apiRequest<any>(`/api/events/${eventId}/team`),
    enabled: eventId > 0,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['event-team', eventId] });

  const addMember = async () => {
    if (!form.email.trim()) {
      showToast('Enter the email address of the person you want to invite.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ inviteUrl: string | null }>(`/api/events/${eventId}/team`, {
        method: 'POST',
        body: JSON.stringify({ email: form.email.trim(), role: form.role }),
      });
      setForm({ email: '', role: form.role });
      showToast(
        res.inviteUrl ? 'Invitation created. Copy the link and share it privately.' : 'Team member added.',
        'success',
      );
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const changeRole = async (memberId: number, role: string) => {
    try {
      await apiRequest(`/api/events/${eventId}/team/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      showToast('Role updated. Permissions change immediately.', 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const removeMember = async (memberId: number) => {
    try {
      await apiRequest(`/api/events/${eventId}/team/${memberId}`, { method: 'DELETE' });
      showToast('Team member removed.', 'success');
      refresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const copyInvite = async (member: any) => {
    if (!member.invitationToken) return;
    const link = `${window.location.origin}/team-invite/${member.invitationToken}`;
    await navigator.clipboard.writeText(link);
    setCopied(String(member.id));
    showToast('Invitation link copied.', 'success');
  };

  if (eventsQuery.isLoading) return <LoadingState message="Loading event team..." />;

  return (
    <div className="space-y-6 max-w-6xl">
      <PageHeader
        eyebrow={t.advanced.teamWorkspace}
        title="Event Team Workspace"
        subtitle="Invite trusted helpers to one event. Each role can only perform the tasks connected to that role."
        actions={
          <select
            value={eventId}
            onChange={(e) => setParams({ eventId: e.target.value })}
            aria-label="Select event"
            className="w-full min-h-[44px] max-w-full px-3 rounded-lg border border-brand-line bg-white text-[13px] font-medium sm:w-auto"
          >
            {events.length === 0 && <option value={0}>No events yet</option>}
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
          </select>
        }
      />

      {eventId === 0 ? (
        <EmptyState icon={<UsersRound className="w-6 h-6 text-brand-gold-deep" />} title="Create an event first" description="Event helpers can be invited once an event exists." />
      ) : teamQuery.isLoading ? (
        <LoadingState message="Loading assignments..." />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <section className="xl:col-span-2 bg-white rounded-xl border border-brand-line p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="type-card text-brand-navy">Assigned helpers</h2>
              <Badge tone="gold">{teamQuery.data?.members?.length || 0} people</Badge>
            </div>

            {(teamQuery.data?.members || []).length === 0 && (
              <p className="text-[13px] text-brand-muted py-4">No one has been invited to this event yet.</p>
            )}

            <div className="divide-y divide-brand-line">
              {(teamQuery.data?.members || []).map((member: any) => (
                <div key={member.id} className="py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-semibold text-brand-navy">{member.name}</span>
                      <Badge tone={member.status === 'active' ? 'success' : 'warning'}>{member.status}</Badge>
                    </div>
                    <p className="text-[12px] text-brand-muted mt-0.5">{member.email}</p>
                    <p className="text-[11px] text-brand-muted mt-1">{member.permissions.join(' · ') || 'View only'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={member.role}
                      onChange={(e) => changeRole(member.id, e.target.value)}
                      aria-label={`Role for ${member.name}`}
                      className="min-h-[38px] px-2 rounded-lg border border-brand-line bg-white text-[13px]"
                    >
                      {(teamQuery.data?.availableRoles || []).map((role: any) => (
                        <option key={role.role} value={role.role}>{role.label}</option>
                      ))}
                    </select>
                    {member.status === 'invited' && (
                      <Button size="sm" variant="secondary" leftIcon={copied === String(member.id) ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} onClick={() => copyInvite(member)}>
                        Copy invite link
                      </Button>
                    )}
                    <button type="button" onClick={() => removeMember(member.id)} aria-label={`Remove ${member.name}`} className="p-2 rounded-lg text-brand-muted hover:text-red-600 hover:bg-red-50 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="space-y-5">
            <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
              <h2 className="type-card text-brand-navy flex items-center gap-2"><Mail className="w-4 h-4 text-brand-gold-deep" /> Invite a helper</h2>
              <p className="text-[12px] text-brand-muted">Use the email linked to their UBUTUMIRE PLUS account. You can copy the private invitation link after creating it.</p>
              <Input label="Email address" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="helper@example.rw" />
              <div>
                <label className="block text-[14px] font-medium text-brand-text mb-1.5">Event role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-brand-line bg-white text-[14px]"
                >
                  {(teamQuery.data?.availableRoles || []).map((role: any) => (
                    <option key={role.role} value={role.role}>{role.label}</option>
                  ))}
                </select>
              </div>
              <Button variant="gold" size="sm" className="w-full" leftIcon={<Plus className="w-4 h-4" />} onClick={addMember}>Create invitation</Button>
            </section>

            <section className="bg-white rounded-xl border border-brand-line p-5 space-y-3">
              <h2 className="type-card text-brand-navy">What each role can do</h2>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {(teamQuery.data?.availableRoles || []).map((role: any) => (
                  <div key={role.role} className="rounded-lg bg-brand-ivory p-3">
                    <div className="text-[13px] font-semibold text-brand-navy">{role.label}</div>
                    <div className="text-[11px] text-brand-muted mt-1">{role.permissions.join(' · ') || 'View only'}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
