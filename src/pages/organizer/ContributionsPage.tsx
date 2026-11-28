import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock3, HeartHandshake, Save } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatisticsCard } from '../../components/ui/StatisticsCard';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventItem } from '../../types';

export function ContributionsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [target, setTarget] = useState(0);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: eventsData } = useQuery({
    queryKey: ['events-list', 'all'],
    queryFn: () => apiRequest<{ events: EventItem[] }>('/api/events?status=all'),
  });
  const events = eventsData?.events || [];

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(String(events[0].id));
  }, [events, selectedEventId]);

  const { data } = useQuery({
    queryKey: ['event-contributions', selectedEventId],
    queryFn: () => apiRequest<any>(`/api/contributions/event/${selectedEventId}`),
    enabled: Boolean(selectedEventId),
  });

  useEffect(() => {
    if (data?.event) {
      setEnabled(Boolean(data.event.contributions_enabled));
      setTarget(Number(data.event.contribution_target_rwf || 0));
      setInstructions(data.event.contribution_instructions || '');
    }
  }, [data]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setSaving(true);
    try {
      await apiRequest(`/api/contributions/event/${selectedEventId}/settings`, {
        method: 'PUT',
        body: JSON.stringify({
          contributionsEnabled: enabled,
          contributionTargetRwf: Number(target),
          contributionInstructions: instructions,
        }),
      });
      showToast('Contribution settings updated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['event-contributions', selectedEventId] });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const totals = data?.totals || { verifiedTotal: 0, pendingTotal: 0 };
  const contributions = data?.contributions || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gift & Payment Tracking"
        title="Event Contributions"
        subtitle="Manage optional RWF gifts & contributions with modular payment gateway tracking."
        actions={
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            aria-label="Select event"
            className="min-h-[40px] px-3.5 py-2 text-[14px] rounded-lg border border-[#E5E7EB] bg-white font-medium text-[#1F2937] focus:outline-none focus:border-[#172554]"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatisticsCard
          label="Verified Contributions"
          value={`${Number(totals.verifiedTotal).toLocaleString()} RWF`}
          helper="Confirmed via MTN MoMo, Airtel Money, or card gateway"
          accent="emerald"
          icon={<HeartHandshake className="w-5 h-5 text-[#124B3A]" />}
        />
        <StatisticsCard
          label="Pending Provider Confirmation"
          value={`${Number(totals.pendingTotal).toLocaleString()} RWF`}
          helper="Awaiting settlement confirmation"
          accent="gold"
          icon={<Clock3 className="w-5 h-5 text-[#9A7B2C]" />}
        />
      </div>

      <form onSubmit={saveSettings} className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-[20px] font-semibold text-[#172554]">Contribution Settings</h2>
          <Badge tone={enabled ? 'success' : 'neutral'}>{enabled ? 'Enabled on Invitations' : 'Disabled'}</Badge>
        </div>

        <label className="flex items-center gap-2.5 text-[14px] text-[#1F2937] cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="rounded border-[#E5E7EB] text-[#172554] focus:ring-[#D4AF37]"
          />
          <span>Enable guest contributions on personal invitation pages</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[14px]">
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Target Amount (RWF)</label>
            <input
              type="number"
              min={0}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] font-mono tabular-nums focus:outline-none focus:border-[#172554]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#1F2937] mb-1.5">Instructions / MoMo Code</label>
            <input
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. MTN MoMo Pay Code 123456 (Jean & Aline)"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
            />
          </div>
        </div>

        <Button type="submit" loading={saving} leftIcon={<Save className="w-4 h-4" />}>
          Save Settings
        </Button>
      </form>

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        {contributions.length === 0 ? (
          <EmptyState
            icon={<HeartHandshake className="w-6 h-6 text-[#9A7B2C]" />}
            title="No contributions recorded yet"
            description="Once guests submit a gift or contribution from their personal invitation link, transactions will appear here."
          />
        ) : (
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead className="bg-[#FAF8F2] border-b border-[#E5E7EB] text-[#6B7280] font-semibold">
              <tr>
                <th className="py-3 px-4">Contributor</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]/60">
              {contributions.map((c: any) => (
                <tr key={c.id} className="hover:bg-[#FAF8F2]/60">
                  <td className="py-3 px-4 font-semibold text-[#172554]">{c.contributor_name}</td>
                  <td className="py-3 px-4 uppercase text-[#6B7280]">{c.provider || '—'}</td>
                  <td className="py-3 px-4 font-mono text-[#1F2937]">{c.reference || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#172554]">
                    {Number(c.amount).toLocaleString()} {c.currency}
                  </td>
                  <td className="py-3 px-4">
                    <Badge
                      tone={
                        c.status === 'successful' || c.status === 'verified'
                          ? 'success'
                          : c.status === 'pending'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      <span className="capitalize">{c.status}</span>
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
